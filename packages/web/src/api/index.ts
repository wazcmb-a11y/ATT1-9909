import { Hono } from "hono";
import { cors } from "hono/cors";
import { auth } from "./auth";
import { authMiddleware } from "./middleware/auth";
import { customers } from "./routes/customers";
import { passports } from "./routes/passports";
import { purchaseOrders } from "./routes/purchase-orders";
import { invoices } from "./routes/invoices";
import { salesLedger } from "./routes/sales-ledger";
import { refunds } from "./routes/refunds";
import { chequeReminders } from "./routes/cheque-reminders";
import { dashboard } from "./routes/dashboard";
import { users } from "./routes/users";

const app = new Hono()
  .use(cors({ origin: (origin) => origin ?? "*", credentials: true, exposeHeaders: ["set-auth-token"] }))
  .on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw))
  .basePath("api")
  .use("*", authMiddleware)
  .get("/health", (c) => c.json({ status: "ok" }, 200))
  .route("/dashboard", dashboard)
  .route("/customers", customers)
  .route("/passports", passports)
  .route("/purchase-orders", purchaseOrders)
  .route("/invoices", invoices)
  .route("/sales-ledger", salesLedger)
  .route("/refunds", refunds)
  .route("/cheque-reminders", chequeReminders)
  .route("/users", users);

export type AppType = typeof app;
export default app;
