import { Hono } from "hono";
import { db } from "../database";
import * as schema from "../database/schema";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";

function buildName(body: any): string {
  if (body.surname || body.otherName) {
    return [body.surname, body.otherName].filter(Boolean).join(" ").toUpperCase();
  }
  return body.name || "";
}

function customerValues(body: any) {
  return {
    name: buildName(body),
    surname: body.surname || null,
    otherName: body.otherName || null,
    dateOfBirth: body.dateOfBirth || null,
    email: body.email || null,
    phone: body.phone || null,
    bookingNames: body.bookingNames ? JSON.stringify(body.bookingNames) : null,
    passportNumber: body.passportNumber || null,
    nationality: body.nationality || null,
    passportIssueDate: body.passportIssueDate || null,
    passportExpiryDate: body.passportExpiryDate || null,
    passportEndorsement: body.passportEndorsement || null,
    previousPassportNumbers: body.previousPassportNumbers || null,
    passportCopy1: body.passportCopy1 || null,
    passportCopy2: body.passportCopy2 || null,
    visas: body.visas ? JSON.stringify(body.visas) : null,
    address: body.address || null,
    businessAddress: body.businessAddress || null,
    notes: body.notes || null,
    otherRequest: body.otherRequest || null,
    remark: body.remark || null,
  };
}

function parseCustomer(c: any) {
  let bookingNames: any[] = [];
  let visas: any[] = [];
  try { bookingNames = JSON.parse(c.bookingNames || "[]"); } catch {}
  try { visas = JSON.parse(c.visas || "[]"); } catch {}
  return { ...c, bookingNames, visas };
}

export const customers = new Hono()
  .get("/", requireAuth, async (c) => {
    const all = await db.select().from(schema.customers).orderBy(schema.customers.createdAt);
    return c.json({ customers: all.map(parseCustomer) }, 200);
  })
  .post("/", requireAuth, async (c) => {
    const body = await c.req.json();
    const [customer] = await db.insert(schema.customers).values(customerValues(body)).returning();
    return c.json({ customer: parseCustomer(customer) }, 201);
  })
  .get("/:id", requireAuth, async (c) => {
    const id = Number(c.req.param("id"));
    const [customer] = await db.select().from(schema.customers).where(eq(schema.customers.id, id));
    if (!customer) return c.json({ message: "Not found" }, 404);
    return c.json({ customer: parseCustomer(customer) }, 200);
  })
  .put("/:id", requireAuth, async (c) => {
    const id = Number(c.req.param("id"));
    const body = await c.req.json();
    const [customer] = await db.update(schema.customers)
      .set({ ...customerValues(body), updatedAt: new Date() })
      .where(eq(schema.customers.id, id))
      .returning();
    return c.json({ customer: parseCustomer(customer) }, 200);
  })
  .delete("/:id", requireAuth, async (c) => {
    const id = Number(c.req.param("id"));
    await db.delete(schema.customers).where(eq(schema.customers.id, id));
    return c.json({ success: true }, 200);
  })

  // ── Passport / Visa Scanner ───────────────────────────────────────────────
  .post("/scan-document", requireAuth, async (c) => {
    try {
      const body = await c.req.json();
      const { imageBase64, mimeType, docType } = body; // docType: "passport" | "visa"

      const prompt = docType === "visa"
        ? `You are an OCR scanner for travel visas. Extract all fields from this visa image/document.
Return a JSON object with these exact keys (use null for missing fields):
{
  "country": "country name for the visa",
  "surname": "surname/last name",
  "otherName": "given names/first name",
  "dateOfBirth": "DD-MMM-YY format e.g. 15-MAY-80",
  "nameOnVisa": "full name on visa e.g. SMITH/JOHN",
  "visaNumber": "visa number",
  "refNum": "reference number",
  "applicationId": "application ID",
  "visaNumber2": "secondary visa number if present",
  "issueDate": "DD-MMM-YY",
  "expiryDate": "DD-MMM-YY",
  "visaCategory": "category e.g. ETA for e-Business Visa",
  "visaType": "type of visa",
  "cost": "numeric cost amount",
  "sell": "sell amount",
  "invoiceAmount": "invoice amount",
  "date": "date field",
  "payment": "payment method"
}
Return ONLY the JSON, no explanation.`
        : `You are an OCR scanner for passports. Extract all fields from this passport image/document.
Return a JSON object with these exact keys (use null for missing fields):
{
  "surname": "surname/last name in uppercase",
  "otherName": "given names/first name in uppercase",
  "dateOfBirth": "DD-MMM-YY format e.g. 15-MAY-80",
  "passportNumber": "passport number",
  "nationality": "nationality e.g. Sri Lankan",
  "issueDate": "DD-MMM-YY",
  "expiryDate": "DD-MMM-YY",
  "passportEndorsement": "endorsement text if any",
  "phone": "phone if found",
  "email": "email if found"
}
Return ONLY the JSON, no explanation.`;

      const aiRes = await fetch(`${process.env.AI_GATEWAY_BASE_URL}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${process.env.AI_GATEWAY_API_KEY}`,
        },
        body: JSON.stringify({
          model: "google/gemini-2.0-flash-001",
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: prompt },
                { type: "image_url", image_url: { url: `data:${mimeType};base64,${imageBase64}` } },
              ],
            },
          ],
          max_tokens: 1000,
        }),
      });

      if (!aiRes.ok) {
        const err = await aiRes.text();
        return c.json({ error: "AI scan failed", detail: err }, 500);
      }

      const aiData: any = await aiRes.json();
      const text = aiData.choices?.[0]?.message?.content || "{}";

      // Extract JSON from response
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      const parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : {};

      return c.json({ data: parsed }, 200);
    } catch (e: any) {
      return c.json({ error: e.message }, 500);
    }
  });
