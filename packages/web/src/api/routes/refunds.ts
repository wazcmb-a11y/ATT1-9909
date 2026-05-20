import { Hono } from "hono";
import { db } from "../database";
import * as schema from "../database/schema";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";

function generateRefundNumber() {
  return `REF-${Date.now().toString().slice(-8)}`;
}

function refundBody(body: any) {
  return {
    customerName: body.customerName,
    contactNumber: body.contactNumber,
    address: body.address,
    email: body.email,
    airlineCode: body.airlineCode,
    bookingReference: body.bookingReference,
    airlineName: body.airlineName,
    airlineReference: body.airlineReference,
    ticketNumber: body.ticketNumber,
    sector: body.sector,
    classOfService: body.classOfService,
    originalIssueDate: body.originalIssueDate,
    reissueDate: body.reissueDate,
    refundReleaseDate: body.refundReleaseDate,
    flightDetails: body.flightDetails,
    waiverCode: body.waiverCode,
    coupons: body.coupons ? JSON.stringify(body.coupons) : null,
    partialRefund: body.partialRefund ?? false,
    originalBaseFare: body.originalBaseFare ?? 0,
    originalTaxBreakdown: body.originalTaxBreakdown ? JSON.stringify(body.originalTaxBreakdown) : null,
    usedBaseFare: body.usedBaseFare ?? 0,
    usedTaxBreakdown: body.usedTaxBreakdown ? JSON.stringify(body.usedTaxBreakdown) : null,
    fareUtilizationStatus: body.fareUtilizationStatus,
    emdNum: body.emdNum,
    noShowEmd: body.noShowEmd,
    raNum: body.raNum,
    cancellationFee: body.cancellationFee ?? 0,
    serviceFee: body.serviceFee ?? 0,
    otherCharges: body.otherCharges ?? 0,
    handlingShipping: body.handlingShipping ?? 0,
    lessServiceCharge: body.lessServiceCharge ?? 0,
    commission: body.commission ?? 0,
    remarks: body.remarks,
    internalRemarks: body.internalRemarks,
    refundType: body.refundType ?? "voluntary",
    waivePenalty: body.waivePenalty ?? false,
    paymentType: body.paymentType ?? "BSP",
    payTo: body.payTo,
    customerId: body.customerId,
    invoiceId: body.invoiceId,
    reason: body.reason ?? "",
    amount: body.amount ?? 0,
    currency: body.currency ?? "LKR",
    status: body.status ?? "pending",
    requestDate: body.requestDate ?? new Date().toISOString().split("T")[0],
    processedDate: body.processedDate,
    notes: body.notes,
  };
}

export const refunds = new Hono()
  .get("/", requireAuth, async (c) => {
    const all = await db.select().from(schema.refundRequests).orderBy(schema.refundRequests.createdAt);
    return c.json({ refunds: all }, 200);
  })
  .post("/", requireAuth, async (c) => {
    const body = await c.req.json();
    const user = c.get("user");
    const [refund] = await db.insert(schema.refundRequests).values({
      refundNumber: body.refundNumber || generateRefundNumber(),
      createdBy: user?.email,
      ...refundBody(body),
    }).returning();
    return c.json({ refund }, 201);
  })
  .get("/:id", requireAuth, async (c) => {
    const id = Number(c.req.param("id"));
    const [refund] = await db.select().from(schema.refundRequests).where(eq(schema.refundRequests.id, id));
    if (!refund) return c.json({ message: "Not found" }, 404);
    return c.json({ refund }, 200);
  })
  .put("/:id", requireAuth, async (c) => {
    const id = Number(c.req.param("id"));
    const body = await c.req.json();
    const user = c.get("user");
    const [refund] = await db.update(schema.refundRequests).set({
      ...refundBody(body),
      updatedAt: new Date(),
    }).where(eq(schema.refundRequests.id, id)).returning();
    // If approved/processed, add credit to ledger
    if (body.status === "approved" || body.status === "processed") {
      await db.insert(schema.salesLedger).values({
        type: "refund",
        referenceId: refund.id,
        referenceType: "refund",
        customerId: refund.customerId,
        description: `Refund ${refund.refundNumber}`,
        debit: 0,
        credit: refund.amount,
        currency: refund.currency,
        balance: -refund.amount,
        transactionDate: new Date().toISOString().split("T")[0],
        createdBy: user?.email,
      });
    }
    return c.json({ refund }, 200);
  })
  .delete("/:id", requireAuth, async (c) => {
    const id = Number(c.req.param("id"));
    await db.delete(schema.refundRequests).where(eq(schema.refundRequests.id, id));
    return c.json({ success: true }, 200);
  });
