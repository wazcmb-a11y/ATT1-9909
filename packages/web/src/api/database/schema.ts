import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";

// ── Users (extended by Better Auth auth-schema) ──────────────────────────────
export const userProfiles = sqliteTable("user_profiles", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: text("user_id").notNull().unique(),
  role: text("role", { enum: ["admin", "accountant", "viewer"] }).notNull().default("viewer"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

// ── Customers ─────────────────────────────────────────────────────────────────
export const customers = sqliteTable("customers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  // Basic
  name: text("name").notNull(),          // derived: surname + otherName for backward compat
  surname: text("surname"),
  otherName: text("other_name"),
  dateOfBirth: text("date_of_birth"),
  email: text("email"),
  phone: text("phone"),
  // Booking names (JSON array of {bookingName, airlineCode, frequentFlyerNo})
  bookingNames: text("booking_names"),
  // Passport
  passportNumber: text("passport_number"),
  nationality: text("nationality"),
  passportIssueDate: text("passport_issue_date"),
  passportExpiryDate: text("passport_expiry_date"),
  passportEndorsement: text("passport_endorsement"),
  previousPassportNumbers: text("previous_passport_numbers"),
  passportCopy1: text("passport_copy_1"),   // URL/path
  passportCopy2: text("passport_copy_2"),
  // Visas (JSON array)
  visas: text("visas"),
  // Addresses
  address: text("address"),       // home address
  businessAddress: text("business_address"),
  // Remarks
  notes: text("notes"),           // special remarks
  otherRequest: text("other_request"),
  remark: text("remark"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

// ── Passport Records ──────────────────────────────────────────────────────────
export const passportRecords = sqliteTable("passport_records", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  customerId: integer("customer_id").notNull(),
  passportNumber: text("passport_number").notNull(),
  nationality: text("nationality"),
  expiryDate: text("expiry_date").notNull(), // ISO date string
  notes: text("notes"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

// ── Purchase Orders ───────────────────────────────────────────────────────────
export const purchaseOrders = sqliteTable("purchase_orders", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  poNumber: text("po_number").notNull().unique(),
  invoiceNumber: text("invoice_number"),
  transactionId: text("transaction_id"),
  gds: text("gds"),
  salesperson: text("salesperson"),
  airlinePnr: text("airline_pnr"),
  service: text("service"),
  airline: text("airline"),
  customerId: integer("customer_id"),
  currency: text("currency").notNull().default("LKR"),
  status: text("status", { enum: ["draft", "confirmed", "issued", "paid", "cancelled"] }).notNull().default("draft"),
  issuedAt: text("issued_at"),
  issueDate: text("issue_date").notNull(),
  dueDate: text("due_date"),
  notes: text("notes"),
  createdBy: text("created_by"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

// ── PO Passengers (Ticket Items) ──────────────────────────────────────────────
export const poPassengers = sqliteTable("po_passengers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  poId: integer("po_id").notNull(),
  type: text("type", { enum: ["Adult", "Child", "Infant"] }).notNull().default("Adult"),
  ticketNumber: text("ticket_number"),
  passengerName: text("passenger_name").notNull(),
  sector: text("sector"),
  baseFare: real("base_fare").notNull().default(0),
  commissionPct: real("commission_pct").notNull().default(0),
  tax: real("tax").notNull().default(0),
  voidFee: real("void_fee").notNull().default(0),
  markup: real("markup").notNull().default(0),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

// ── PO Tax Lines ──────────────────────────────────────────────────────────────
export const poTaxLines = sqliteTable("po_tax_lines", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  poId: integer("po_id").notNull(),
  label: text("label").notNull(),
  amount: real("amount").notNull().default(0),
  sortOrder: integer("sort_order").notNull().default(0),
});

// ── PO Payments ───────────────────────────────────────────────────────────────
export const poPayments = sqliteTable("po_payments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  poId: integer("po_id").notNull(),
  paymentDate: text("payment_date").notNull(),
  bank: text("bank"),
  amount: real("amount").notNull().default(0),
  reference: text("reference"),
  formOfPayment: text("form_of_payment"),
  chequeDepositDate: text("cheque_deposit_date"),
  notes: text("notes"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

// ── Invoices ──────────────────────────────────────────────────────────────────
export const invoices = sqliteTable("invoices", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  invoiceNumber: text("invoice_number").notNull().unique(),
  poId: integer("po_id"),                          // link back to source PO
  customerId: integer("customer_id").notNull(),
  description: text("description"),
  amount: real("amount").notNull().default(0),
  currency: text("currency").notNull().default("USD"),
  status: text("status", { enum: ["draft", "sent", "paid", "overdue", "cancelled"] }).notNull().default("draft"),
  issueDate: text("issue_date").notNull(),
  dueDate: text("due_date"),
  paidDate: text("paid_date"),
  notes: text("notes"),
  createdBy: text("created_by"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

// ── Sales Ledger ──────────────────────────────────────────────────────────────
export const salesLedger = sqliteTable("sales_ledger", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  poId: integer("po_id"),
  invoiceId: integer("invoice_id"),
  customerId: integer("customer_id"),
  transactionDate: text("transaction_date").notNull(),
  gds: text("gds"),
  airline: text("airline"),
  invoiceNumber: text("invoice_number"),
  ticketNumber: text("ticket_number"),
  passengerName: text("passenger_name"),
  sector: text("sector"),
  fare: real("fare").notNull().default(0),
  commissionPct: real("commission_pct").notNull().default(0),
  commission: real("commission").notNull().default(0),
  netFare: real("net_fare").notNull().default(0),
  tax: real("tax").notNull().default(0),
  cost: real("cost").notNull().default(0),
  markup: real("markup").notNull().default(0),
  invAmt: real("inv_amt").notNull().default(0),
  currency: text("currency").notNull().default("USD"),
  createdBy: text("created_by"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

// ── Refund Requests ───────────────────────────────────────────────────────────
export const refundRequests = sqliteTable("refund_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  refundNumber: text("refund_number").notNull().unique(),
  // Customer Info
  customerId: integer("customer_id").notNull(),
  customerName: text("customer_name"),
  contactNumber: text("contact_number"),
  address: text("address"),
  email: text("email"),
  // Airline Info
  airlineCode: text("airline_code"),
  bookingReference: text("booking_reference"),
  airlineName: text("airline_name"),
  airlineReference: text("airline_reference"),
  // Ticket Details
  ticketNumber: text("ticket_number"),
  sector: text("sector"),
  classOfService: text("class_of_service").default("Economy"),
  originalIssueDate: text("original_issue_date"),
  reissueDate: text("reissue_date"),
  refundReleaseDate: text("refund_release_date"),
  flightDetails: text("flight_details"),
  waiverCode: text("waiver_code"),
  coupons: text("coupons"), // JSON array e.g. [1,3,5]
  partialRefund: integer("partial_refund", { mode: "boolean" }).default(false),
  // Fare & Calculation
  originalBaseFare: real("original_base_fare").default(0),
  originalTaxBreakdown: text("original_tax_breakdown"), // JSON [{code,amount}]
  usedBaseFare: real("used_base_fare").default(0),
  usedTaxBreakdown: text("used_tax_breakdown"), // JSON [{code,amount}]
  fareUtilizationStatus: text("fare_utilization_status"),
  emdNum: text("emd_num"),
  noShowEmd: text("no_show_emd"),
  raNum: text("ra_num"),
  cancellationFee: real("cancellation_fee").default(0),
  serviceFee: real("service_fee").default(0),
  otherCharges: real("other_charges").default(0),
  handlingShipping: real("handling_shipping").default(0),
  lessServiceCharge: real("less_service_charge").default(0),
  commission: real("commission").default(0),
  remarks: text("remarks"),
  internalRemarks: text("internal_remarks"),
  // Payment & Refund Type
  refundType: text("refund_type").default("voluntary"), // voluntary | involuntary
  waivePenalty: integer("waive_penalty", { mode: "boolean" }).default(false),
  paymentType: text("payment_type").default("BSP"), // BSP | Cash | Cheque | Bank Transfer
  payTo: text("pay_to"),
  // Legacy / Computed
  invoiceId: integer("invoice_id"),
  reason: text("reason").notNull().default(""),
  amount: real("amount").notNull().default(0),
  currency: text("currency").notNull().default("LKR"),
  status: text("status", { enum: ["pending", "approved", "rejected", "processed"] }).notNull().default("pending"),
  requestDate: text("request_date").notNull().default(""),
  processedDate: text("processed_date"),
  notes: text("notes"),
  createdBy: text("created_by"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

// ── Cheque Deposit Reminders ──────────────────────────────────────────────────
export const chequeReminders = sqliteTable("cheque_reminders", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  // Cheque Information
  chequeNumber: text("cheque_number").notNull(),
  chequeCollectedDate: text("cheque_collected_date"),
  chequeDepositDate: text("cheque_deposit_date"),
  bank: text("bank").notNull(),
  bankCode: text("bank_code"),
  bankBranchCode: text("bank_branch_code"),
  accountName: text("account_name"),
  amount: real("amount").notNull().default(0),
  amountInWords: text("amount_in_words"),
  currency: text("currency").notNull().default("LKR"),
  payerType: text("payer_type", { enum: ["personal", "company", "other"] }).notNull().default("personal"),
  chequePayFor: text("cheque_pay_for"), // JSON array: ["Air Ticket", "Visa", ...]
  status: text("status", { enum: ["pending", "deposited", "bounced", "cancelled"] }).notNull().default("pending"),
  // Bearer Contact Details
  bearerName: text("bearer_name"),
  bearerContact: text("bearer_contact"),
  bearerEmail: text("bearer_email"),
  bearerAddress: text("bearer_address"),
  otherContactDetail: text("other_contact_detail"),
  // Other Invoice Details
  ticketNumber: text("ticket_number"),
  invoiceDetail1: text("invoice_detail_1"),
  invoiceDetail2: text("invoice_detail_2"),
  invoiceDetail3: text("invoice_detail_3"),
  invoiceDetail4: text("invoice_detail_4"),
  // Legacy fields
  payee: text("payee").notNull().default(""),
  depositDate: text("deposit_date").notNull().default(""),
  reminderDate: text("reminder_date").notNull().default(""),
  notes: text("notes"),
  autoReminder: integer("auto_reminder", { mode: "boolean" }).notNull().default(true),
  // File attachments stored as JSON paths/URLs
  attachments: text("attachments"),
  createdBy: text("created_by"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export * from "./auth-schema";
