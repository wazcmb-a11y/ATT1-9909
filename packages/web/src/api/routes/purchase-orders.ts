import { Hono } from "hono";
import { db } from "../database";
import * as schema from "../database/schema";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";

function generatePoNumber() {
  const now = new Date();
  const yr = String(now.getFullYear()).slice(-2);
  const mo = now.getMonth() + 1;
  const rand = String(Math.floor(Math.random() * 900) + 100);
  return `AT-${yr}-${mo}-${rand}`;
}

function generateInvoiceNumber() {
  const now = new Date();
  const yr = String(now.getFullYear()).slice(-2);
  const mo = String(now.getMonth() + 1).padStart(2, "0");
  const rand = String(Math.floor(Math.random() * 9000) + 1000);
  return `INV-${yr}${mo}-${rand}`;
}

async function getFullPO(id: number) {
  const [po] = await db.select().from(schema.purchaseOrders).where(eq(schema.purchaseOrders.id, id));
  if (!po) return null;
  const passengers = await db.select().from(schema.poPassengers).where(eq(schema.poPassengers.poId, id));
  const taxLines = await db.select().from(schema.poTaxLines).where(eq(schema.poTaxLines.poId, id));
  const payments = await db.select().from(schema.poPayments).where(eq(schema.poPayments.poId, id));
  return { ...po, passengers, taxLines, payments };
}

function mapPassengers(passengers: any[], poId: number) {
  return passengers.map((p: any, i: number) => ({
    poId,
    type: p.type || "Adult",
    ticketNumber: p.ticketNumber,
    passengerName: p.passengerName,
    sector: p.sector,
    baseFare: p.baseFare || 0,
    commissionPct: p.commissionPct || 0,
    tax: p.tax || 0,
    voidFee: p.voidFee || 0,
    markup: p.markup || 0,
    sortOrder: i,
  }));
}

export const purchaseOrders = new Hono()
  // List all POs — includes passengers and payments for Total/Balance display
  .get("/", requireAuth, async (c) => {
    const all = await db.select().from(schema.purchaseOrders).orderBy(schema.purchaseOrders.createdAt);
    const enriched = await Promise.all(all.map(async (po) => {
      const [passengers, payments] = await Promise.all([
        db.select().from(schema.poPassengers).where(eq(schema.poPassengers.poId, po.id)),
        db.select().from(schema.poPayments).where(eq(schema.poPayments.poId, po.id)),
      ]);
      return { ...po, passengers, payments };
    }));
    return c.json({ purchaseOrders: enriched }, 200);
  })

  // Create PO with nested data
  .post("/", requireAuth, async (c) => {
    const body = await c.req.json();
    const user = c.get("user");

    const [po] = await db.insert(schema.purchaseOrders).values({
      poNumber: body.poNumber || generatePoNumber(),
      invoiceNumber: body.invoiceNumber,
      transactionId: body.transactionId,
      gds: body.gds,
      salesperson: body.salesperson,
      airlinePnr: body.airlinePnr,
      service: body.service,
      airline: body.airline,
      customerId: body.customerId,
      currency: body.currency || "LKR",
      status: body.status || "draft",
      issueDate: body.issueDate || new Date().toISOString().split("T")[0],
      dueDate: body.dueDate,
      notes: body.notes,
      createdBy: user?.email,
    }).returning();

    if (body.passengers?.length) {
      await db.insert(schema.poPassengers).values(mapPassengers(body.passengers, po.id));
    }
    if (body.taxLines?.length) {
      await db.insert(schema.poTaxLines).values(
        body.taxLines.map((t: any, i: number) => ({ poId: po.id, label: t.label, amount: t.amount || 0, sortOrder: i }))
      );
    }
    if (body.payments?.length) {
      await db.insert(schema.poPayments).values(
        body.payments.map((p: any) => ({
          poId: po.id, paymentDate: p.paymentDate, bank: p.bank,
          amount: p.amount || 0, reference: p.reference, formOfPayment: p.formOfPayment,
          chequeDepositDate: p.chequeDepositDate, notes: p.notes,
        }))
      );
    }

    const full = await getFullPO(po.id);
    return c.json({ purchaseOrder: full }, 201);
  })

  // Get single PO with all nested data
  .get("/:id", requireAuth, async (c) => {
    const id = Number(c.req.param("id"));
    const full = await getFullPO(id);
    if (!full) return c.json({ message: "Not found" }, 404);
    return c.json({ purchaseOrder: full }, 200);
  })

  // Issue PO → mark as issued + auto-create Invoice + insert Sales Ledger rows
  .post("/:id/issue", requireAuth, async (c) => {
    const id = Number(c.req.param("id"));
    const full = await getFullPO(id);
    if (!full) return c.json({ message: "Not found" }, 404);

    const invNumber = full.invoiceNumber || generateInvoiceNumber();

    // 1. Mark PO as issued
    await db.update(schema.purchaseOrders).set({
      status: "issued",
      invoiceNumber: invNumber,
      issuedAt: new Date().toISOString(),
      updatedAt: new Date(),
    }).where(eq(schema.purchaseOrders.id, id));

    // 2. Compute totals for invoice
    const passengers = full.passengers || [];
    let totalInvAmt = 0;
    for (const p of passengers) {
      const commission = (p.baseFare || 0) * ((p.commissionPct || 0) / 100);
      const netFare = (p.baseFare || 0) - commission;
      const invAmt = netFare + (p.tax || 0) + (p.voidFee || 0) + (p.markup || 0);
      totalInvAmt += invAmt;
    }

    // 3. Create invoice record (if not already exists)
    const existingInvoice = await db.select().from(schema.invoices)
      .where(eq(schema.invoices.invoiceNumber, invNumber));
    
    let invoiceId: number;
    if (existingInvoice.length === 0) {
      const issueDate = full.issueDate || new Date().toISOString().split("T")[0];
      const [inv] = await db.insert(schema.invoices).values({
        invoiceNumber: invNumber,
        poId: id,
        customerId: full.customerId!,
        description: `PO ${full.poNumber} — ${full.service || "Air Ticket"}`,
        amount: totalInvAmt,
        currency: full.currency || "USD",
        status: "sent",
        issueDate: issueDate,
        dueDate: full.dueDate ?? null,
        notes: full.notes ?? null,
        createdBy: "system",
      }).returning();
      invoiceId = inv.id;
    } else {
      invoiceId = existingInvoice[0].id;
    }

    // 4. Insert one Sales Ledger row per passenger
    if (passengers.length > 0) {
      // Remove existing ledger rows for this PO (idempotent re-issue)
      await db.delete(schema.salesLedger).where(eq(schema.salesLedger.poId, id));

      const issueDate = full.issueDate || new Date().toISOString().split("T")[0];
      const ledgerRows = passengers.map((p: any) => {
        const fare = p.baseFare || 0;
        const commissionPct = p.commissionPct || 0;
        const commission = fare * (commissionPct / 100);
        const netFare = fare - commission;
        const tax = p.tax || 0;
        const markup = p.markup || 0;
        const cost = netFare; // what agency pays
        const invAmt = netFare + tax + (p.voidFee || 0) + markup;
        return {
          poId: id,
          invoiceId,
          customerId: full.customerId ?? null,
          transactionDate: issueDate,
          gds: full.gds ?? null,
          airline: full.airline ?? null,
          invoiceNumber: invNumber,
          ticketNumber: p.ticketNumber ?? null,
          passengerName: p.passengerName ?? null,
          sector: p.sector ?? null,
          fare,
          commissionPct,
          commission,
          netFare,
          tax,
          cost,
          markup,
          invAmt,
          currency: full.currency || "USD",
          createdBy: "system",
        };
      });
      await db.insert(schema.salesLedger).values(ledgerRows);
    }

    const updated = await getFullPO(id);
    return c.json({ purchaseOrder: updated }, 200);
  })

  // Update PO (replaces nested data)
  .put("/:id", requireAuth, async (c) => {
    const id = Number(c.req.param("id"));
    const body = await c.req.json();

    await db.update(schema.purchaseOrders).set({
      invoiceNumber: body.invoiceNumber,
      transactionId: body.transactionId,
      gds: body.gds,
      salesperson: body.salesperson,
      airlinePnr: body.airlinePnr,
      service: body.service,
      airline: body.airline,
      customerId: body.customerId,
      currency: body.currency,
      status: body.status,
      issueDate: body.issueDate,
      dueDate: body.dueDate,
      notes: body.notes,
      updatedAt: new Date(),
    }).where(eq(schema.purchaseOrders.id, id));

    await db.delete(schema.poPassengers).where(eq(schema.poPassengers.poId, id));
    if (body.passengers?.length) {
      await db.insert(schema.poPassengers).values(mapPassengers(body.passengers, id));
    }

    await db.delete(schema.poTaxLines).where(eq(schema.poTaxLines.poId, id));
    if (body.taxLines?.length) {
      await db.insert(schema.poTaxLines).values(
        body.taxLines.map((t: any, i: number) => ({ poId: id, label: t.label, amount: t.amount || 0, sortOrder: i }))
      );
    }

    await db.delete(schema.poPayments).where(eq(schema.poPayments.poId, id));
    if (body.payments?.length) {
      await db.insert(schema.poPayments).values(
        body.payments.map((p: any) => ({
          poId: id, paymentDate: p.paymentDate, bank: p.bank,
          amount: p.amount || 0, reference: p.reference, formOfPayment: p.formOfPayment,
          chequeDepositDate: p.chequeDepositDate, notes: p.notes,
        }))
      );
    }

    const full = await getFullPO(id);
    return c.json({ purchaseOrder: full }, 200);
  })

  // Delete PO and all nested data
  .delete("/:id", requireAuth, async (c) => {
    const id = Number(c.req.param("id"));
    await db.delete(schema.poPassengers).where(eq(schema.poPassengers.poId, id));
    await db.delete(schema.poTaxLines).where(eq(schema.poTaxLines.poId, id));
    await db.delete(schema.poPayments).where(eq(schema.poPayments.poId, id));
    await db.delete(schema.purchaseOrders).where(eq(schema.purchaseOrders.id, id));
    return c.json({ success: true }, 200);
  });
