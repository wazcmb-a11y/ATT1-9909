import { Hono } from "hono";
import { db } from "../database";
import * as schema from "../database/schema";
import { eq, lte, and } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";

export const dashboard = new Hono()
  .get("/stats", requireAuth, async (c) => {
    const today = new Date().toISOString().split("T")[0];

    const [customers, invoices, purchaseOrders, refunds, cheques, passports, ledger] = await Promise.all([
      db.select().from(schema.customers),
      db.select().from(schema.invoices),
      db.select().from(schema.purchaseOrders),
      db.select().from(schema.refundRequests),
      db.select().from(schema.chequeReminders).where(and(lte(schema.chequeReminders.reminderDate, today), eq(schema.chequeReminders.status, "pending"))),
      db.select().from(schema.passportRecords),
      db.select().from(schema.salesLedger),
    ]);

    // Revenue = sum of paid invoices
    const revenue = invoices.filter(i => i.status === "paid").reduce((sum, i) => sum + i.amount, 0);
    // Outstanding = sum of sent/overdue invoices
    const outstanding = invoices.filter(i => i.status === "sent" || i.status === "overdue").reduce((sum, i) => sum + i.amount, 0);
    // Pending refunds
    const pendingRefunds = refunds.filter(r => r.status === "pending").length;
    // Overdue invoices
    const overdueCount = invoices.filter(i => i.status === "overdue").length;
    // Passport expiry within 90 days
    const in90days = new Date();
    in90days.setDate(in90days.getDate() + 90);
    const expiringPassports = passports.filter(p => {
      const expiry = new Date(p.expiryDate);
      return expiry <= in90days && expiry >= new Date();
    }).length;
    // Recent ledger (last 5)
    const recentLedger = ledger.slice(-5).reverse();

    return c.json({
      stats: {
        totalCustomers: customers.length,
        totalRevenue: revenue,
        outstandingAmount: outstanding,
        pendingRefunds,
        overdueInvoices: overdueCount,
        dueChequesCount: cheques.length,
        expiringPassports,
        totalInvoices: invoices.length,
        totalPOs: purchaseOrders.length,
      },
      recentActivity: recentLedger,
      dueChequesAlerts: cheques.slice(0, 5),
      expiringPassportAlerts: passports.filter(p => {
        const expiry = new Date(p.expiryDate);
        const in90 = new Date();
        in90.setDate(in90.getDate() + 90);
        return expiry <= in90 && expiry >= new Date();
      }).slice(0, 5),
    }, 200);
  });
