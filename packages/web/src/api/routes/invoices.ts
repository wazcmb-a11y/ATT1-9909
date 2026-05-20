import { Hono } from "hono";
import { db } from "../database";
import * as schema from "../database/schema";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";

function generateInvoiceNumber() {
  const now = new Date();
  const yr = String(now.getFullYear()).slice(-2);
  const mo = String(now.getMonth() + 1).padStart(2, "0");
  const rand = String(Math.floor(Math.random() * 9000) + 1000);
  return `INV-${yr}${mo}-${rand}`;
}

async function getFullInvoice(id: number) {
  const [inv] = await db.select().from(schema.invoices).where(eq(schema.invoices.id, id));
  if (!inv) return null;
  // If linked to a PO, fetch PO + passengers for print
  if (inv.poId) {
    const [po] = await db.select().from(schema.purchaseOrders).where(eq(schema.purchaseOrders.id, inv.poId));
    if (po) {
      const passengers = await db.select().from(schema.poPassengers).where(eq(schema.poPassengers.poId, po.id));
      const payments = await db.select().from(schema.poPayments).where(eq(schema.poPayments.poId, po.id));
      return { ...inv, po: { ...po, passengers, payments } };
    }
  }
  return { ...inv, po: null };
}

export const invoices = new Hono()
  .get("/", requireAuth, async (c) => {
    const all = await db.select().from(schema.invoices).orderBy(schema.invoices.createdAt);
    return c.json({ invoices: all }, 200);
  })

  .post("/", requireAuth, async (c) => {
    const body = await c.req.json();
    const user = c.get("user");
    const [invoice] = await db.insert(schema.invoices).values({
      invoiceNumber: body.invoiceNumber || generateInvoiceNumber(),
      poId: body.poId ?? null,
      customerId: body.customerId,
      description: body.description,
      amount: body.amount,
      currency: body.currency || "USD",
      status: body.status || "draft",
      issueDate: body.issueDate,
      dueDate: body.dueDate,
      paidDate: body.paidDate,
      notes: body.notes,
      createdBy: user?.email,
    }).returning();
    return c.json({ invoice }, 201);
  })

  .get("/:id", requireAuth, async (c) => {
    const id = Number(c.req.param("id"));
    const invoice = await getFullInvoice(id);
    if (!invoice) return c.json({ message: "Not found" }, 404);
    return c.json({ invoice }, 200);
  })

  .put("/:id", requireAuth, async (c) => {
    const id = Number(c.req.param("id"));
    const body = await c.req.json();
    const [invoice] = await db.update(schema.invoices).set({
      customerId: body.customerId,
      description: body.description,
      amount: body.amount,
      currency: body.currency,
      status: body.status,
      issueDate: body.issueDate,
      dueDate: body.dueDate,
      paidDate: body.paidDate,
      notes: body.notes,
      updatedAt: new Date(),
    }).where(eq(schema.invoices.id, id)).returning();
    return c.json({ invoice }, 200);
  })

  .delete("/:id", requireAuth, async (c) => {
    const id = Number(c.req.param("id"));
    await db.delete(schema.invoices).where(eq(schema.invoices.id, id));
    return c.json({ success: true }, 200);
  });
