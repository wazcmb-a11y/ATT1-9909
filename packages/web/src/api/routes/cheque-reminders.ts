import { Hono } from "hono";
import { db } from "../database";
import * as schema from "../database/schema";
import { eq, lte, and } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";

function chequeBody(body: any, userEmail?: string) {
  return {
    chequeNumber: body.chequeNumber,
    chequeCollectedDate: body.chequeCollectedDate || null,
    chequeDepositDate: body.chequeDepositDate || null,
    bank: body.bank,
    bankCode: body.bankCode || null,
    bankBranchCode: body.bankBranchCode || null,
    accountName: body.accountName || null,
    amount: body.amount,
    amountInWords: body.amountInWords || null,
    currency: body.currency || "LKR",
    payerType: body.payerType || "personal",
    chequePayFor: body.chequePayFor ? JSON.stringify(body.chequePayFor) : null,
    status: body.status || "pending",
    bearerName: body.bearerName || null,
    bearerContact: body.bearerContact || null,
    bearerEmail: body.bearerEmail || null,
    bearerAddress: body.bearerAddress || null,
    otherContactDetail: body.otherContactDetail || null,
    ticketNumber: body.ticketNumber || null,
    invoiceDetail1: body.invoiceDetail1 || null,
    invoiceDetail2: body.invoiceDetail2 || null,
    invoiceDetail3: body.invoiceDetail3 || null,
    invoiceDetail4: body.invoiceDetail4 || null,
    payee: body.payee || body.bearerName || "",
    depositDate: body.depositDate || body.chequeDepositDate || "",
    reminderDate: body.reminderDate || body.chequeDepositDate || "",
    notes: body.notes || null,
    autoReminder: body.autoReminder !== undefined ? body.autoReminder : true,
    attachments: body.attachments ? JSON.stringify(body.attachments) : null,
    ...(userEmail ? { createdBy: userEmail } : {}),
  };
}

function parseRow(c: any) {
  let chequePayFor: string[] = [];
  let attachments: any[] = [];
  try { chequePayFor = JSON.parse(c.chequePayFor || "[]"); } catch {}
  try { attachments = JSON.parse(c.attachments || "[]"); } catch {}
  return { ...c, chequePayFor, attachments };
}

export const chequeReminders = new Hono()
  .get("/", requireAuth, async (c) => {
    const all = await db.select().from(schema.chequeReminders).orderBy(schema.chequeReminders.chequeDepositDate);
    return c.json({ cheques: all.map(parseRow) }, 200);
  })
  .get("/due", requireAuth, async (c) => {
    const today = new Date().toISOString().split("T")[0];
    const due = await db.select().from(schema.chequeReminders)
      .where(and(lte(schema.chequeReminders.depositDate, today), eq(schema.chequeReminders.status, "pending")));
    return c.json({ cheques: due.map(parseRow) }, 200);
  })
  .post("/", requireAuth, async (c) => {
    const body = await c.req.json();
    const user = c.get("user");
    const [cheque] = await db.insert(schema.chequeReminders).values(chequeBody(body, user?.email)).returning();
    return c.json({ cheque: parseRow(cheque) }, 201);
  })
  .get("/:id", requireAuth, async (c) => {
    const id = Number(c.req.param("id"));
    const [cheque] = await db.select().from(schema.chequeReminders).where(eq(schema.chequeReminders.id, id));
    if (!cheque) return c.json({ message: "Not found" }, 404);
    return c.json({ cheque: parseRow(cheque) }, 200);
  })
  .put("/:id", requireAuth, async (c) => {
    const id = Number(c.req.param("id"));
    const body = await c.req.json();
    const [cheque] = await db.update(schema.chequeReminders).set({
      ...chequeBody(body),
      updatedAt: new Date(),
    }).where(eq(schema.chequeReminders.id, id)).returning();
    return c.json({ cheque: parseRow(cheque) }, 200);
  })
  .delete("/:id", requireAuth, async (c) => {
    const id = Number(c.req.param("id"));
    await db.delete(schema.chequeReminders).where(eq(schema.chequeReminders.id, id));
    return c.json({ success: true }, 200);
  });
