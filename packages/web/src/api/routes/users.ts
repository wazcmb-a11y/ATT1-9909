import { Hono } from "hono";
import { db } from "../database";
import * as schema from "../database/schema";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";

export const users = new Hono()
  .get("/me", requireAuth, async (c) => {
    const user = c.get("user");
    const [profile] = await db.select().from(schema.userProfiles).where(eq(schema.userProfiles.userId, user!.id));
    return c.json({ user, role: profile?.role ?? "viewer" }, 200);
  })
  .get("/", requireAuth, async (c) => {
    const profiles = await db.select().from(schema.userProfiles);
    return c.json({ profiles }, 200);
  })
  .post("/profile", requireAuth, async (c) => {
    const user = c.get("user");
    const body = await c.req.json();
    // Check if profile exists
    const existing = await db.select().from(schema.userProfiles).where(eq(schema.userProfiles.userId, user!.id));
    if (existing.length > 0) {
      const [profile] = await db.update(schema.userProfiles).set({ role: body.role }).where(eq(schema.userProfiles.userId, user!.id)).returning();
      return c.json({ profile }, 200);
    }
    const [profile] = await db.insert(schema.userProfiles).values({ userId: user!.id, role: body.role || "viewer" }).returning();
    return c.json({ profile }, 201);
  })
  .put("/role/:userId", requireAuth, async (c) => {
    const userId = c.req.param("userId");
    const body = await c.req.json();
    const existing = await db.select().from(schema.userProfiles).where(eq(schema.userProfiles.userId, userId));
    let profile;
    if (existing.length > 0) {
      [profile] = await db.update(schema.userProfiles).set({ role: body.role }).where(eq(schema.userProfiles.userId, userId)).returning();
    } else {
      [profile] = await db.insert(schema.userProfiles).values({ userId, role: body.role }).returning();
    }
    return c.json({ profile }, 200);
  });
