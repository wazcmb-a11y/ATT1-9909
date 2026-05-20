import { Hono } from "hono";
import { db } from "../database";
import * as schema from "../database/schema";
import { eq, desc } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";

export const salesLedger = new Hono()
  .get("/", requireAuth, async (c) => {
    const entries = await db
      .select()
      .from(schema.salesLedger)
      .orderBy(desc(schema.salesLedger.transactionDate));
    return c.json({ entries }, 200);
  })
  .delete("/:id", requireAuth, async (c) => {
    const id = Number(c.req.param("id"));
    await db.delete(schema.salesLedger).where(eq(schema.salesLedger.id, id));
    return c.json({ success: true }, 200);
  });
