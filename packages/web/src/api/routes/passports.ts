import { Hono } from "hono";
import { db } from "../database";
import * as schema from "../database/schema";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";

export const passports = new Hono()
  .get("/", requireAuth, async (c) => {
    const all = await db.select().from(schema.passportRecords).orderBy(schema.passportRecords.expiryDate);
    return c.json({ passports: all }, 200);
  })
  .post("/", requireAuth, async (c) => {
    const body = await c.req.json();
    const [record] = await db.insert(schema.passportRecords).values({
      customerId: body.customerId,
      passportNumber: body.passportNumber,
      nationality: body.nationality,
      expiryDate: body.expiryDate,
      notes: body.notes,
    }).returning();
    return c.json({ passport: record }, 201);
  })
  .get("/:id", requireAuth, async (c) => {
    const id = Number(c.req.param("id"));
    const [record] = await db.select().from(schema.passportRecords).where(eq(schema.passportRecords.id, id));
    if (!record) return c.json({ message: "Not found" }, 404);
    return c.json({ passport: record }, 200);
  })
  .put("/:id", requireAuth, async (c) => {
    const id = Number(c.req.param("id"));
    const body = await c.req.json();
    const [record] = await db.update(schema.passportRecords).set({
      customerId: body.customerId,
      passportNumber: body.passportNumber,
      nationality: body.nationality,
      expiryDate: body.expiryDate,
      notes: body.notes,
      updatedAt: new Date(),
    }).where(eq(schema.passportRecords.id, id)).returning();
    return c.json({ passport: record }, 200);
  })
  .delete("/:id", requireAuth, async (c) => {
    const id = Number(c.req.param("id"));
    await db.delete(schema.passportRecords).where(eq(schema.passportRecords.id, id));
    return c.json({ success: true }, 200);
  });
