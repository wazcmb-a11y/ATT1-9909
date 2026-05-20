import { useState, useEffect, useCallback, useRef } from "react";

const API = "/api";
const token = () => localStorage.getItem("bearer_token") || "";

// ── Date helpers ──────────────────────────────────────────────────────────────
const MONTHS = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
function toDisplayDate(iso: string): string {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    const day = String(d.getDate()).padStart(2, "0");
    const mon = MONTHS[d.getMonth()];
    const yr = String(d.getFullYear()).slice(-2);
    return `${day}${mon}${yr}`;
  } catch { return iso; }
}
function fromDisplayDate(display: string): string {
  // accepts both 12JAN26 and ISO
  if (!display) return "";
  if (display.includes("-")) return display;
  const match = display.match(/^(\d{2})([A-Za-z]{3})(\d{2})$/);
  if (match) {
    const [, day, mon, yr] = match;
    const monthIndex = MONTHS.indexOf(mon.toUpperCase());
    if (monthIndex === -1) return display;
    return `20${yr}-${String(monthIndex + 1).padStart(2, "0")}-${day}`;
  }
  return display;
}
function todayISO() { return new Date().toISOString().split("T")[0]; }

// ── Types ─────────────────────────────────────────────────────────────────────
interface Passenger {
  id?: number;
  type: "Adult" | "Child" | "Infant";
  ticketNumber: string;
  passengerName: string;
  sector: string;
  baseFare: number;
  commissionPct: number;
  tax: number;
  voidFee: number;
  markup: number;
}
interface TaxLine { id?: number; label: string; amount: number; }
interface Payment {
  id?: number;
  paymentDate: string;
  bank: string;
  amount: number;
  reference: string;
  formOfPayment: string;
  chequeDepositDate: string;
  notes: string;
}
interface PO {
  id: number;
  poNumber: string;
  invoiceNumber?: string;
  transactionId?: string;
  gds?: string;
  salesperson?: string;
  airlinePnr?: string;
  service?: string;
  airline?: string;
  customerId?: number;
  currency: string;
  status: string;
  issueDate: string;
  dueDate?: string;
  issuedAt?: string;
  notes?: string;
  passengers?: Passenger[];
  taxLines?: TaxLine[];
  payments?: Payment[];
}
interface Customer { id: number; name: string; }

// ── Constants ─────────────────────────────────────────────────────────────────
const SERVICES = ["AIR TICKET","HOTEL","VISA","TRAVEL INSURANCE","TOUR PACKAGE","AIRPORT TRANSFER"];
const AIRLINES = ["SriLankan Airlines","Emirates","Qatar Airways","Flydubai","Air Arabia","IndiGo","SpiceJet","Singapore Airlines","Malaysia Airlines","Thai Airways","British Airways","Lufthansa","Air India","Maldivian"];
const CURRENCIES = ["LKR","USD","EUR","GBP","AED","SGD","MYR","INR"];
const STATUSES = ["draft","confirmed","issued","paid","cancelled"];
const FOP = ["Cash","Credit Card","Debit Card","Cheque","Bank Transfer","Online Payment"];
const PAX_TYPES: Array<"Adult"|"Child"|"Infant"> = ["Adult","Child","Infant"];
const GDS_OPTIONS = ["Amadeus","Galileo","Sabre","Worldspan","Manual"];
const TAX_LABELS = ["Airport Tax","Fuel Surcharge","YQ","YR","AY","XA","JN","IN","Security Fee","Service Fee"];

const emptyPassenger = (): Passenger => ({
  type: "Adult", ticketNumber: "", passengerName: "", sector: "",
  baseFare: 0, commissionPct: 0, tax: 0, voidFee: 0, markup: 0,
});
const emptyPayment = (): Payment => ({
  paymentDate: todayISO(), bank: "", amount: 0, reference: "",
  formOfPayment: "Cash", chequeDepositDate: "", notes: "",
});
const emptyTaxLine = (): TaxLine => ({ label: "", amount: 0 });
const emptyTaxGroup = () => ({ lines: [emptyTaxLine()] });

const fmt = (n: number) => n.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function calcRow(p: Passenger) {
  const commission = p.baseFare * (p.commissionPct / 100);
  const netFare = p.baseFare - commission;
  const total = netFare + p.tax + p.voidFee + p.markup;
  return { commission, netFare, total };
}
function calcSummary(passengers: Passenger[], payments: Payment[]) {
  let totalBase = 0, totalCommission = 0, totalNetFare = 0, totalTax = 0, totalMarkup = 0, totalVoidFee = 0;
  passengers.forEach((p) => {
    const c = calcRow(p);
    totalBase += p.baseFare;
    totalCommission += c.commission;
    totalNetFare += c.netFare;
    totalTax += p.tax;
    totalVoidFee += p.voidFee;
    totalMarkup += p.markup;
  });
  const grandTotal = totalNetFare + totalTax + totalVoidFee + totalMarkup;
  const totalPaid = payments.reduce((s, p) => s + p.amount, 0);
  const balance = grandTotal - totalPaid;
  return { totalBase, totalCommission, totalNetFare, totalTax, totalVoidFee, totalMarkup, grandTotal, totalPaid, balance };
}

// ── Status badge ──────────────────────────────────────────────────────────────
function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { bg: string; color: string; label: string }> = {
    draft:     { bg: "#F1F5F9", color: "#64748B", label: "DRAFT" },
    confirmed: { bg: "#EFF6FF", color: "#2563EB", label: "CONFIRMED" },
    issued:    { bg: "#FFFBEB", color: "#D97706", label: "ISSUED" },
    paid:      { bg: "#F0FDF4", color: "#16A34A", label: "PAID" },
    cancelled: { bg: "#FEF2F2", color: "#DC2626", label: "CANCELLED" },
  };
  const s = map[status] || map.draft;
  return (
    <span style={{ background: s.bg, color: s.color, border: `1px solid ${s.color}44`, borderRadius: "999px", padding: "0.15rem 0.6rem", fontSize: "0.65rem", fontWeight: 700, letterSpacing: "0.06em" }}>
      {s.label}
    </span>
  );
}

// ── Print / PDF ───────────────────────────────────────────────────────────────
function printPO(po: PO, customers: Customer[]) {
  const cust = customers.find(c => c.id === po.customerId)?.name || "—";
  const summary = calcSummary(po.passengers || [], po.payments || []);

  const typeColor: Record<string, string> = { Adult: "#C9A84C", Child: "#60A5FA", Infant: "#A78BFA" };

  const rows = (po.passengers || []).map((p, i) => {
    const { commission, netFare, total } = calcRow(p);
    return `
      <tr>
        <td>${i + 1}</td>
        <td><span style="background:${typeColor[p.type]}22;color:${typeColor[p.type]};border-radius:4px;padding:1px 6px;font-size:10px;font-weight:700">${p.type}</span></td>
        <td>${p.ticketNumber || "—"}</td>
        <td>${p.passengerName}</td>
        <td>${p.sector || "—"}</td>
        <td class="num">${fmt(p.baseFare)}</td>
        <td class="num">${p.commissionPct}%</td>
        <td class="num">${fmt(commission)}</td>
        <td class="num">${fmt(netFare)}</td>
        <td class="num">${fmt(p.tax)}</td>
        <td class="num">${fmt(p.voidFee)}</td>
        <td class="num">${fmt(p.markup)}</td>
        <td class="num bold">${fmt(total)}</td>
      </tr>`;
  }).join("");

  const payRows = (po.payments || []).map(p => `
    <tr>
      <td>${toDisplayDate(p.paymentDate)}</td>
      <td>${p.bank || "—"}</td>
      <td class="num">${fmt(p.amount)}</td>
      <td>${p.reference || "—"}</td>
      <td>${p.formOfPayment || "—"}</td>
      <td>${p.chequeDepositDate ? toDisplayDate(p.chequeDepositDate) : "—"}</td>
      <td>${p.notes || "—"}</td>
    </tr>`).join("");

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8"/>
<title>Purchase Order - ${po.poNumber}</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&display=swap');
  *{margin:0;padding:0;box-sizing:border-box}
  body{font-family:Poppins,sans-serif;background:#fff;color:#1a1a2e;font-size:11px}
  .page{max-width:1100px;margin:0 auto;padding:30px 40px}
  
  /* Header */
  .header{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:28px;padding-bottom:20px;border-bottom:3px solid #0A1628}
  .brand{display:flex;align-items:center;gap:12px}
  .brand-logo{width:48px;height:48px;background:linear-gradient(135deg,#0A1628,#1E3A5F);border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:800;color:#C9A84C}
  .brand-name{font-size:22px;font-weight:800;color:#0A1628}
  .brand-sub{font-size:10px;color:#666;letter-spacing:0.1em;text-transform:uppercase}
  .po-info{text-align:right}
  .po-number{font-size:20px;font-weight:800;color:#0A1628}
  .po-label{font-size:9px;color:#999;letter-spacing:0.12em;text-transform:uppercase;margin-bottom:2px}
  .badge{display:inline-block;padding:3px 10px;border-radius:20px;font-size:9px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;margin-top:6px}
  .badge-issued{background:#fff3cd;color:#856404;border:1px solid #ffc107}
  .badge-draft{background:#e2e8f0;color:#64748b;border:1px solid #cbd5e1}
  .badge-confirmed{background:#dcfce7;color:#166534;border:1px solid #22c55e}
  .badge-paid{background:#d1fae5;color:#065f46;border:1px solid #10b981}
  .badge-cancelled{background:#fee2e2;color:#991b1b;border:1px solid #ef4444}

  /* Details grid */
  .details-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:20px;background:#f8fafc;border-radius:10px;padding:16px;border:1px solid #e2e8f0}
  .detail-item .label{font-size:8px;color:#94a3b8;text-transform:uppercase;letter-spacing:0.1em;margin-bottom:3px;font-weight:600}
  .detail-item .value{font-size:11px;color:#1a1a2e;font-weight:600}

  /* Section header */
  .section-head{display:flex;align-items:center;gap:8px;margin:20px 0 10px;padding-bottom:8px;border-bottom:2px solid #0A1628}
  .section-head .dot{width:8px;height:8px;background:#C9A84C;border-radius:50%}
  .section-head h3{font-size:12px;font-weight:700;color:#0A1628;text-transform:uppercase;letter-spacing:0.08em}

  /* Tables */
  table{width:100%;border-collapse:collapse;margin-bottom:16px}
  th{background:#0A1628;color:#C9A84C;font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;padding:8px 6px;text-align:left}
  th.num,td.num{text-align:right}
  td{padding:7px 6px;color:#374151;font-size:10px;border-bottom:1px solid #f1f5f9}
  tr:hover td{background:#f8fafc}
  .bold{font-weight:700;color:#0A1628}
  .totals-row td{background:#f1f5f9;font-weight:700;font-size:10px;color:#0A1628;border-top:2px solid #0A1628}

  /* Summary */
  .summary-grid{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:20px}
  .summary-box{background:#f8fafc;border-radius:10px;padding:16px;border:1px solid #e2e8f0}
  .summary-box h4{font-size:10px;font-weight:700;color:#0A1628;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid #e2e8f0}
  .sum-row{display:flex;justify-content:space-between;padding:3px 0;font-size:11px}
  .sum-row .lbl{color:#64748b}
  .sum-row .val{font-weight:600;color:#1a1a2e}
  .sum-row.grand{border-top:2px solid #0A1628;margin-top:8px;padding-top:8px}
  .sum-row.grand .lbl{font-size:13px;font-weight:700;color:#0A1628}
  .sum-row.grand .val{font-size:15px;font-weight:800;color:#C9A84C}
  .balance-row{display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-top:1px solid #e2e8f0;margin-top:6px}
  .balance-label{color:#64748b;font-size:11px}
  .balance-val{font-weight:700;font-size:12px}
  .unpaid{background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;padding:2px 8px;border-radius:20px;font-size:9px;font-weight:700}
  .paid-badge{background:#d1fae5;color:#065f46;border:1px solid #6ee7b7;padding:2px 8px;border-radius:20px;font-size:9px;font-weight:700}

  /* Notes */
  .notes-box{background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:12px;margin-top:16px}
  .notes-box h4{font-size:10px;font-weight:700;color:#92400e;margin-bottom:6px}
  .notes-box p{font-size:11px;color:#78350f;line-height:1.5}

  /* Footer */
  .footer{margin-top:32px;padding-top:16px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center}
  .footer p{font-size:9px;color:#94a3b8}

  @media print{
    body{-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .no-print{display:none}
    @page{margin:10mm 12mm}
  }
</style>
</head>
<body>
<div class="page">
  <!-- Header -->
  <div class="header">
    <div class="brand">
      <div class="brand-logo">AT</div>
      <div>
        <div class="brand-name">Aeronaut Travels</div>
        <div class="brand-sub">Travel Agency Management</div>
      </div>
    </div>
    <div class="po-info">
      <div class="po-label">Purchase Order</div>
      <div class="po-number">${po.poNumber}</div>
      ${po.invoiceNumber ? `<div style="font-size:10px;color:#666;margin-top:2px">Invoice: ${po.invoiceNumber}</div>` : ""}
      <div><span class="badge badge-${po.status}">${po.status.toUpperCase()}</span></div>
    </div>
  </div>

  <!-- Details grid -->
  <div class="details-grid">
    <div class="detail-item"><div class="label">Customer</div><div class="value">${cust}</div></div>
    <div class="detail-item"><div class="label">Service</div><div class="value">${po.service || "—"}</div></div>
    <div class="detail-item"><div class="label">Airline</div><div class="value">${po.airline || "—"}</div></div>
    <div class="detail-item"><div class="label">Airline PNR</div><div class="value">${po.airlinePnr || "—"}</div></div>
    <div class="detail-item"><div class="label">Issue Date</div><div class="value">${toDisplayDate(po.issueDate)}</div></div>
    <div class="detail-item"><div class="label">Due Date</div><div class="value">${po.dueDate ? toDisplayDate(po.dueDate) : "—"}</div></div>
    <div class="detail-item"><div class="label">GDS</div><div class="value">${po.gds || "—"}</div></div>
    <div class="detail-item"><div class="label">Salesperson</div><div class="value">${po.salesperson || "—"}</div></div>
    ${po.transactionId ? `<div class="detail-item"><div class="label">Transaction ID</div><div class="value">${po.transactionId}</div></div>` : ""}
    <div class="detail-item"><div class="label">Currency</div><div class="value">${po.currency}</div></div>
  </div>

  <!-- Ticket Items -->
  <div class="section-head"><div class="dot"></div><h3>Ticket Items</h3></div>
  <table>
    <thead>
      <tr>
        <th>#</th><th>Type</th><th>Ticket No.</th><th>Passenger Name</th><th>Sector</th>
        <th class="num">Base Fare</th><th class="num">COM%</th><th class="num">Commission</th>
        <th class="num">Net Fare</th><th class="num">Tax</th><th class="num">Void Fee</th>
        <th class="num">Markup</th><th class="num">Total</th>
      </tr>
    </thead>
    <tbody>
      ${rows}
      <tr class="totals-row">
        <td colspan="5" class="bold">TOTALS</td>
        <td class="num">${po.currency} ${fmt(calcSummary(po.passengers||[],po.payments||[]).totalBase)}</td>
        <td></td>
        <td class="num">${po.currency} ${fmt(calcSummary(po.passengers||[],po.payments||[]).totalCommission)}</td>
        <td class="num">${po.currency} ${fmt(calcSummary(po.passengers||[],po.payments||[]).totalNetFare)}</td>
        <td class="num">${po.currency} ${fmt(calcSummary(po.passengers||[],po.payments||[]).totalTax)}</td>
        <td class="num">${po.currency} ${fmt(calcSummary(po.passengers||[],po.payments||[]).totalVoidFee)}</td>
        <td class="num">${po.currency} ${fmt(calcSummary(po.passengers||[],po.payments||[]).totalMarkup)}</td>
        <td class="num bold">${po.currency} ${fmt(calcSummary(po.passengers||[],po.payments||[]).grandTotal)}</td>
      </tr>
    </tbody>
  </table>

  ${(po.payments||[]).length ? `
  <!-- Payments -->
  <div class="section-head"><div class="dot"></div><h3>Payments</h3></div>
  <table>
    <thead>
      <tr><th>Date</th><th>Bank</th><th class="num">Amount (${po.currency})</th><th>Reference</th><th>Form of Payment</th><th>Cheque Deposit</th><th>Notes</th></tr>
    </thead>
    <tbody>
      ${payRows}
      <tr class="totals-row">
        <td colspan="2" class="bold">TOTAL PAID</td>
        <td class="num">${po.currency} ${fmt(calcSummary(po.passengers||[],po.payments||[]).totalPaid)}</td>
        <td colspan="4"></td>
      </tr>
    </tbody>
  </table>` : ""}

  <!-- Summary -->
  <div class="summary-grid">
    <div class="summary-box">
      <h4>Financial Summary</h4>
      <div class="sum-row"><span class="lbl">Base Fare</span><span class="val">${po.currency} ${fmt(summary.totalBase)}</span></div>
      <div class="sum-row"><span class="lbl">Commission</span><span class="val" style="color:#16a34a">— ${po.currency} ${fmt(summary.totalCommission)}</span></div>
      <div class="sum-row"><span class="lbl">Net Fare</span><span class="val">${po.currency} ${fmt(summary.totalNetFare)}</span></div>
      <div class="sum-row"><span class="lbl">Tax</span><span class="val">${po.currency} ${fmt(summary.totalTax)}</span></div>
      <div class="sum-row"><span class="lbl">Void Fee</span><span class="val">${po.currency} ${fmt(summary.totalVoidFee)}</span></div>
      <div class="sum-row"><span class="lbl">Markup</span><span class="val">${po.currency} ${fmt(summary.totalMarkup)}</span></div>
      <div class="sum-row grand"><span class="lbl">Grand Total</span><span class="val">${po.currency} ${fmt(summary.grandTotal)}</span></div>
    </div>
    <div class="summary-box">
      <h4>Payment Summary</h4>
      <div class="sum-row"><span class="lbl">Invoice Total</span><span class="val">${po.currency} ${fmt(summary.grandTotal)}</span></div>
      <div class="sum-row"><span class="lbl">Total Paid</span><span class="val" style="color:#16a34a">${po.currency} ${fmt(summary.totalPaid)}</span></div>
      <div class="balance-row">
        <span class="balance-label">Balance Due</span>
        <div style="display:flex;align-items:center;gap:8px">
          <span class="balance-val" style="color:${summary.balance > 0 ? "#dc2626" : "#16a34a"}">${po.currency} ${fmt(Math.abs(summary.balance))}</span>
          ${summary.balance > 0 ? '<span class="unpaid">UNPAID</span>' : '<span class="paid-badge">PAID</span>'}
        </div>
      </div>
    </div>
  </div>

  ${po.notes ? `<div class="notes-box"><h4>Notes</h4><p>${po.notes}</p></div>` : ""}

  <!-- Footer -->
  <div class="footer">
    <p>Generated by Aeronaut Travels Management System</p>
    <p>Printed: ${new Date().toLocaleString()}</p>
  </div>
</div>
<script>window.onload=()=>window.print();</script>
</body>
</html>`;

  const win = window.open("", "_blank");
  if (win) { win.document.write(html); win.document.close(); }
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function PurchaseOrdersPage() {
  const [poList, setPoList] = useState<PO[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [po, setPo] = useState<PO>({
    id: 0, poNumber: "", currency: "LKR", status: "draft",
    issueDate: todayISO(), passengers: [emptyPassenger()],
    taxLines: [], payments: [],
  });
  const [saving, setSaving] = useState(false);
  const [issuing, setIssuing] = useState(false);
  const [taxOpen, setTaxOpen] = useState(false);
  const [activeTaxPax, setActiveTaxPax] = useState(0); // which pax tab is active (0-indexed, -1 = all)
  const [showList, setShowList] = useState(true);
  const [search, setSearch] = useState("");
  const [airlineInput, setAirlineInput] = useState("");
  const [showAirlineDropdown, setShowAirlineDropdown] = useState(false);
  const airlineRef = useRef<HTMLDivElement>(null);

  // Load list + customers
  const loadList = useCallback(async () => {
    const [r1, r2] = await Promise.all([
      fetch(`${API}/purchase-orders`, { headers: { Authorization: `Bearer ${token()}` } }),
      fetch(`${API}/customers`, { headers: { Authorization: `Bearer ${token()}` } }),
    ]);
    const d1 = await r1.json();
    const d2 = await r2.json();
    setPoList(d1.purchaseOrders || []);
    setCustomers(d2.customers || []);
  }, []);

  useEffect(() => { loadList(); }, [loadList]);

  const openNew = () => {
    const yr = String(new Date().getFullYear()).slice(-2);
    const mo = new Date().getMonth() + 1;
    const rand = String(Math.floor(Math.random() * 900) + 100);
    setPo({
      id: 0, poNumber: `AT-${yr}-${mo}-${rand}`, currency: "LKR", status: "draft",
      issueDate: todayISO(), passengers: [emptyPassenger()], taxLines: [], payments: [],
    });
    setAirlineInput("");
    setActiveId(null);
    setShowList(false);
  };

  const openEdit = async (id: number) => {
    const r = await fetch(`${API}/purchase-orders/${id}`, { headers: { Authorization: `Bearer ${token()}` } });
    const d = await r.json();
    const p = d.purchaseOrder;
    setPo({
      ...p,
      passengers: (p.passengers || []).map((x: any) => ({ ...x, type: x.type || "Adult", voidFee: x.voidFee || 0 })),
      taxLines: p.taxLines || [],
      payments: p.payments || [],
    });
    setAirlineInput(p.airline || "");
    setActiveId(id);
    setShowList(false);
  };

  const save = async () => {
    setSaving(true);
    try {
      const body = { ...po };
      const method = activeId ? "PUT" : "POST";
      const url = activeId ? `${API}/purchase-orders/${activeId}` : `${API}/purchase-orders`;
      const r = await fetch(url, {
        method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}` },
        body: JSON.stringify(body),
      });
      const d = await r.json();
      const saved = d.purchaseOrder;
      setPo({ ...saved, passengers: saved.passengers || [], taxLines: saved.taxLines || [], payments: saved.payments || [] });
      setActiveId(saved.id);
      await loadList();
    } finally { setSaving(false); }
  };

  const issuePO = async () => {
    if (!activeId) { await save(); return; }
    setIssuing(true);
    try {
      const r = await fetch(`${API}/purchase-orders/${activeId}/issue`, {
        method: "POST", headers: { Authorization: `Bearer ${token()}` },
      });
      const d = await r.json();
      const issued = d.purchaseOrder;
      setPo({ ...issued, passengers: issued.passengers || [], taxLines: issued.taxLines || [], payments: issued.payments || [] });
      await loadList();
    } finally { setIssuing(false); }
  };

  const deletePO = async (id: number) => {
    if (!confirm("Delete this purchase order?")) return;
    await fetch(`${API}/purchase-orders/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token()}` } });
    await loadList();
    if (activeId === id) { setShowList(true); setActiveId(null); }
  };

  // Passenger helpers
  const setPax = (i: number, key: keyof Passenger, val: any) => {
    setPo(p => ({ ...p, passengers: p.passengers!.map((r, j) => j === i ? { ...r, [key]: val } : r) }));
  };
  const addPax = () => setPo(p => ({ ...p, passengers: [...(p.passengers || []), emptyPassenger()] }));
  const removePax = (i: number) => setPo(p => ({ ...p, passengers: p.passengers!.filter((_, j) => j !== i) }));

  // Tax helpers
  const setTax = (i: number, key: keyof TaxLine, val: any) => {
    setPo(p => ({ ...p, taxLines: p.taxLines!.map((r, j) => j === i ? { ...r, [key]: val } : r) }));
  };
  const addTax = () => setPo(p => ({ ...p, taxLines: [...(p.taxLines || []), emptyTaxLine()] }));
  const removeTax = (i: number) => setPo(p => ({ ...p, taxLines: p.taxLines!.filter((_, j) => j !== i) }));

  // Payment helpers
  const setPay = (i: number, key: keyof Payment, val: any) => {
    setPo(p => ({ ...p, payments: p.payments!.map((r, j) => j === i ? { ...r, [key]: val } : r) }));
  };
  const addPay = () => setPo(p => ({ ...p, payments: [...(p.payments || []), emptyPayment()] }));
  const removePay = (i: number) => setPo(p => ({ ...p, payments: p.payments!.filter((_, j) => j !== i) }));

  const summary = calcSummary(po.passengers || [], po.payments || []);
  const custName = customers.find(c => c.id === po.customerId)?.name || "";
  const filtered = poList.filter(p =>
    p.poNumber.toLowerCase().includes(search.toLowerCase()) ||
    (p.airline || "").toLowerCase().includes(search.toLowerCase()) ||
    (p.status || "").toLowerCase().includes(search.toLowerCase())
  );

  // ── List view ─────────────────────────────────────────────────────────────
  if (showList) return (
    <div style={{ padding: "1.5rem", fontFamily: "Poppins, sans-serif", background: "#F4F6F9", minHeight: "100%" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
        <div>
          <h1 style={{ color: "#1A2B4A", fontWeight: 800, fontSize: "1.4rem", margin: 0 }}>Purchase Orders</h1>
          <p style={{ color: "#6B7A99", fontSize: "0.8rem", margin: "0.2rem 0 0" }}>{poList.length} orders total</p>
        </div>
        <button onClick={openNew} style={btnGold}>+ New Purchase Order</button>
      </div>

      {/* Search */}
      <div style={{ marginBottom: "1rem" }}>
        <input
          placeholder="Search by PO number, airline, status..."
          value={search} onChange={e => setSearch(e.target.value)}
          style={{ ...inp, maxWidth: "380px", padding: "0.5rem 0.75rem" }}
        />
      </div>

      {/* Table */}
      <div style={{ ...card, padding: 0, overflow: "hidden" }}>
        <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: "900px" }}>
          <thead>
            <tr style={{ background: "#F8F9FA" }}>
              {["Date","PO Number","Customer","Service","Airline","Due Date","Status","Total","Due Amt",""].map(h => (
                <th key={h} style={{ padding: "0.75rem 0.9rem", color: "#C9A84C", fontSize: "0.7rem", fontWeight: 700, textAlign: h === "Total" || h === "Due Amt" ? "right" : "left", textTransform: "uppercase", letterSpacing: "0.05em", borderBottom: "2px solid #E5E7EB", whiteSpace: "nowrap" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr><td colSpan={10} style={{ padding: "2rem", textAlign: "center", color: "#8B9BB4" }}>No purchase orders yet. Create your first one!</td></tr>
            )}
            {filtered.map((p, idx) => {
              const cust = customers.find(c => c.id === p.customerId)?.name || "—";
              const summary = calcSummary(p.passengers || [], p.payments || []);
              return (
                <tr key={p.id}
                  style={{ borderBottom: "1px solid #F0F2F5", cursor: "pointer", background: idx % 2 === 0 ? "#fff" : "#FAFBFC" }}
                  onMouseEnter={e => (e.currentTarget.style.background = "#FDF8EE")}
                  onMouseLeave={e => (e.currentTarget.style.background = idx % 2 === 0 ? "#fff" : "#FAFBFC")}
                  onClick={() => openEdit(p.id)}>
                  <td style={{ ...td, whiteSpace: "nowrap" }}>{toDisplayDate(p.issueDate)}</td>
                  <td style={td}><span style={{ color: "#C9A84C", fontWeight: 700, whiteSpace: "nowrap" }}>{p.poNumber}</span></td>
                  <td style={{ ...td, maxWidth: "140px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{cust}</td>
                  <td style={td}>{p.service || "—"}</td>
                  <td style={td}>{p.airline || "—"}</td>
                  <td style={{ ...td, whiteSpace: "nowrap", color: p.dueDate ? "#D97706" : "#9AAABB" }}>
                    {p.dueDate ? toDisplayDate(p.dueDate) : "—"}
                  </td>
                  <td style={td}><StatusBadge status={p.status} /></td>
                  <td style={{ ...td, textAlign: "right", color: "#C9A84C", fontWeight: 700, whiteSpace: "nowrap" }}>
                    {p.currency} {summary.grandTotal.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                  </td>
                  <td style={{ ...td, textAlign: "right", fontWeight: 700, whiteSpace: "nowrap", color: summary.balance > 0 ? "#DC2626" : "#16A34A" }}>
                    {p.currency} {summary.balance.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                  </td>
                  <td style={{ ...td, whiteSpace: "nowrap" }}>
                    <button onClick={e => { e.stopPropagation(); deletePO(p.id); }}
                      style={{ background: "transparent", border: "1px solid #EF444444", color: "#EF4444", borderRadius: "0.35rem", padding: "0.2rem 0.6rem", cursor: "pointer", fontSize: "0.72rem" }}>
                      Delete
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>
      </div>
    </div>
  );

  // ── Form view ─────────────────────────────────────────────────────────────
  return (
    <div style={{ padding: "1.5rem", fontFamily: "Poppins, sans-serif" }}>
      {/* Top bar */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          <button onClick={() => setShowList(true)} style={{ ...btnOutline, padding: "0.4rem 0.8rem", fontSize: "0.78rem" }}>← Back</button>
          <div>
            <h1 style={{ color: "#CBD5E1", fontWeight: 800, fontSize: "1.25rem", margin: 0 }}>
              {activeId ? `Edit: ${po.poNumber}` : "New Purchase Order"}
            </h1>
            {po.invoiceNumber && <p style={{ color: "#C9A84C", fontSize: "0.75rem", margin: 0 }}>Invoice: {po.invoiceNumber}</p>}
          </div>
          <StatusBadge status={po.status} />
        </div>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
          {activeId && (
            <button onClick={() => printPO(po, customers)} style={{ ...btnOutline, padding: "0.45rem 1rem", fontSize: "0.82rem" }}>
              🖨 Print / PDF
            </button>
          )}
          {po.status !== "issued" && po.status !== "paid" && (
            <button onClick={issuePO} disabled={issuing} style={{ ...btnOutline, borderColor: "#C9A84C44", color: "#C9A84C", padding: "0.45rem 1rem", fontSize: "0.82rem" }}>
              {issuing ? "Issuing…" : "📋 Issue PO"}
            </button>
          )}
          <button onClick={save} disabled={saving} style={{ ...btnGold, padding: "0.5rem 1.2rem" }}>
            {saving ? "Saving…" : "💾 Save"}
          </button>
        </div>
      </div>

      {/* Main layout: left form + right summary */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 300px", gap: "1.25rem", alignItems: "start" }}>

        {/* ── LEFT COLUMN ── */}
        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>

          {/* Order Details */}
          <div style={card}>
            <div style={cardHeader}>Order Details</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "0.75rem" }}>
              <Field label="PO Number" required>
                <input style={inp} value={po.poNumber} onChange={e => setPo(p => ({ ...p, poNumber: e.target.value }))} />
              </Field>
              <Field label="Invoice Number">
                <input style={inp} value={po.invoiceNumber || ""} onChange={e => setPo(p => ({ ...p, invoiceNumber: e.target.value }))} placeholder="Auto on issue" />
              </Field>
              <Field label="Transaction ID">
                <input style={inp} value={po.transactionId || ""} onChange={e => setPo(p => ({ ...p, transactionId: e.target.value }))} />
              </Field>
              <Field label="GDS">
                <select style={inp} value={po.gds || ""} onChange={e => setPo(p => ({ ...p, gds: e.target.value }))}>
                  <option value="">— Select —</option>
                  {GDS_OPTIONS.map(g => <option key={g}>{g}</option>)}
                </select>
              </Field>
              <Field label="Issue Date" required>
                <DateInput value={po.issueDate} onChange={v => setPo(p => ({ ...p, issueDate: v }))} />
              </Field>
              <Field label="Due Date">
                <DateInput value={po.dueDate || ""} onChange={v => setPo(p => ({ ...p, dueDate: v }))} />
              </Field>
              <Field label="Salesperson">
                <input style={inp} value={po.salesperson || ""} onChange={e => setPo(p => ({ ...p, salesperson: e.target.value }))} />
              </Field>
              <Field label="Airline PNR">
                <input style={inp} value={po.airlinePnr || ""} onChange={e => setPo(p => ({ ...p, airlinePnr: e.target.value }))} placeholder="e.g. ABCDEF" />
              </Field>
              <Field label="Service">
                <select style={inp} value={po.service || ""} onChange={e => setPo(p => ({ ...p, service: e.target.value }))}>
                  <option value="">— Select —</option>
                  {SERVICES.map(s => <option key={s}>{s}</option>)}
                </select>
              </Field>
              <Field label="Airline">
                <div ref={airlineRef} style={{ position: "relative" }}>
                  <input
                    style={inp}
                    value={airlineInput}
                    placeholder="Type or select airline..."
                    onChange={e => {
                      setAirlineInput(e.target.value);
                      setPo(p => ({ ...p, airline: e.target.value }));
                      setShowAirlineDropdown(true);
                    }}
                    onFocus={() => setShowAirlineDropdown(true)}
                    onBlur={() => setTimeout(() => setShowAirlineDropdown(false), 150)}
                  />
                  {showAirlineDropdown && (
                    <div style={{ position: "absolute", top: "100%", left: 0, right: 0, zIndex: 50, background: "#0D1F3C", border: "1px solid #1E3A5F", borderRadius: "0.4rem", maxHeight: "180px", overflowY: "auto", marginTop: "2px" }}>
                      {AIRLINES.filter(a => a.toLowerCase().includes(airlineInput.toLowerCase())).map(a => (
                        <div key={a} onMouseDown={() => { setAirlineInput(a); setPo(p => ({ ...p, airline: a })); setShowAirlineDropdown(false); }}
                          style={{ padding: "0.4rem 0.7rem", color: "#CBD5E1", fontSize: "0.8rem", cursor: "pointer" }}
                          onMouseEnter={e => (e.currentTarget.style.background = "#1E3A5F")}
                          onMouseLeave={e => (e.currentTarget.style.background = "transparent")}>
                          {a}
                        </div>
                      ))}
                      {AIRLINES.filter(a => a.toLowerCase().includes(airlineInput.toLowerCase())).length === 0 && (
                        <div style={{ padding: "0.4rem 0.7rem", color: "#8B9BB4", fontSize: "0.78rem" }}>No match — will use typed value</div>
                      )}
                    </div>
                  )}
                </div>
              </Field>
              <Field label="Customer">
                <select style={inp} value={po.customerId || ""} onChange={e => setPo(p => ({ ...p, customerId: Number(e.target.value) }))}>
                  <option value="">— Select —</option>
                  {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
              <Field label="Status">
                <select style={inp} value={po.status} onChange={e => setPo(p => ({ ...p, status: e.target.value }))}>
                  {STATUSES.map(s => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
                </select>
              </Field>
            </div>
          </div>

          {/* Ticket Items */}
          <div style={card}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem", paddingBottom: "0.75rem", borderBottom: "1px solid #1E3A5F" }}>
              <span style={{ color: "#C9A84C", fontWeight: 700, fontSize: "0.95rem" }}>Ticket Items</span>
              <button onClick={addPax} style={{ ...btnOutline, padding: "0.35rem 0.85rem", fontSize: "0.78rem", color: "#CBD5E1", borderColor: "#2A4570" }}>+ Add Passenger</button>
            </div>

            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: "1100px" }}>
                <thead>
                  <tr style={{ background: "#071020" }}>
                    {["#","Type","Ticket Number","Passenger Name","Sector","Base Fare","COM%","Commission","Net Fare","Tax","Void Fee","Markup","Total",""].map(h => (
                      <th key={h} style={{ padding: "0.6rem 0.5rem", color: "#FFFFFF", fontSize: "0.68rem", fontWeight: 700, textAlign: h === "#" || h === "" ? "center" : "left", textTransform: "uppercase", letterSpacing: "0.04em", whiteSpace: "nowrap", borderBottom: "1px solid #1E3A5F" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(po.passengers || []).map((pax, i) => {
                    const { commission, netFare, total } = calcRow(pax);
                    const typeColor: Record<string,string> = { Adult: "#C9A84C", Child: "#60A5FA", Infant: "#A78BFA" };
                    return (
                      <tr key={i} style={{ borderBottom: "1px solid #0F2444" }}>
                        <td style={{ ...tdc, width: "28px", color: "#8B9BB4", fontSize: "0.72rem", textAlign: "center" }}>{i + 1}</td>
                        <td style={{ ...tdc, width: "90px" }}>
                          <select style={{ ...cellInp, color: typeColor[pax.type] || "#CBD5E1", fontWeight: 700 }}
                            value={pax.type} onChange={e => setPax(i, "type", e.target.value)}>
                            {PAX_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                          </select>
                        </td>
                        <td style={{ ...tdc, width: "110px" }}><input style={cellInp} value={pax.ticketNumber} onChange={e => setPax(i, "ticketNumber", e.target.value)} placeholder="Ticket #" /></td>
                        <td style={{ ...tdc, minWidth: "130px" }}><input style={cellInp} value={pax.passengerName} onChange={e => setPax(i, "passengerName", e.target.value)} placeholder="Full Name" /></td>
                        <td style={{ ...tdc, width: "100px" }}><input style={cellInp} value={pax.sector} onChange={e => setPax(i, "sector", e.target.value)} placeholder="CMB-DXB" /></td>
                        <td style={{ ...tdc, width: "85px" }}><input style={{ ...cellInp, textAlign: "right" }} type="number" value={pax.baseFare || ""} onChange={e => setPax(i, "baseFare", parseFloat(e.target.value) || 0)} /></td>
                        <td style={{ ...tdc, width: "55px" }}><input style={{ ...cellInp, textAlign: "right" }} type="number" value={pax.commissionPct || ""} onChange={e => setPax(i, "commissionPct", parseFloat(e.target.value) || 0)} /></td>
                        <td style={{ ...tdc, width: "80px", color: "#22C55E", fontSize: "0.75rem", textAlign: "right", fontWeight: 600 }}>{fmt(commission)}</td>
                        <td style={{ ...tdc, width: "80px", color: "#60A5FA", fontSize: "0.75rem", textAlign: "right", fontWeight: 600 }}>{fmt(netFare)}</td>
                        <td style={{ ...tdc, width: "75px" }}><input style={{ ...cellInp, textAlign: "right" }} type="number" value={pax.tax || ""} onChange={e => setPax(i, "tax", parseFloat(e.target.value) || 0)} /></td>
                        <td style={{ ...tdc, width: "75px" }}><input style={{ ...cellInp, textAlign: "right" }} type="number" value={pax.voidFee || ""} onChange={e => setPax(i, "voidFee", parseFloat(e.target.value) || 0)} /></td>
                        <td style={{ ...tdc, width: "75px" }}><input style={{ ...cellInp, textAlign: "right" }} type="number" value={pax.markup || ""} onChange={e => setPax(i, "markup", parseFloat(e.target.value) || 0)} /></td>
                        <td style={{ ...tdc, width: "90px", color: "#C9A84C", fontSize: "0.78rem", textAlign: "right", fontWeight: 700 }}>{fmt(total)}</td>
                        <td style={{ ...tdc, width: "30px", textAlign: "center" }}>
                          {(po.passengers || []).length > 1 && (
                            <button onClick={() => removePax(i)} style={{ background: "transparent", border: "none", color: "#EF4444", cursor: "pointer", fontSize: "0.9rem", padding: "0 0.2rem" }}>×</button>
                          )}
                        </td>
                      </tr>
                    );
                  })}

                  {/* Totals row */}
                  <tr style={{ background: "#071020", borderTop: "2px solid #1E3A5F" }}>
                    <td colSpan={5} style={{ ...tdc, color: "#C9A84C", fontWeight: 700, fontSize: "0.78rem" }}>TOTALS</td>
                    <td style={{ ...tdc, color: "#CBD5E1", fontWeight: 700, textAlign: "right", fontSize: "0.78rem" }}>{fmt(summary.totalBase)}</td>
                    <td></td>
                    <td style={{ ...tdc, color: "#22C55E", fontWeight: 700, textAlign: "right", fontSize: "0.78rem" }}>{fmt(summary.totalCommission)}</td>
                    <td style={{ ...tdc, color: "#60A5FA", fontWeight: 700, textAlign: "right", fontSize: "0.78rem" }}>{fmt(summary.totalNetFare)}</td>
                    <td style={{ ...tdc, color: "#CBD5E1", fontWeight: 700, textAlign: "right", fontSize: "0.78rem" }}>{fmt(summary.totalTax)}</td>
                    <td style={{ ...tdc, color: "#CBD5E1", fontWeight: 700, textAlign: "right", fontSize: "0.78rem" }}>{fmt(summary.totalVoidFee)}</td>
                    <td style={{ ...tdc, color: "#CBD5E1", fontWeight: 700, textAlign: "right", fontSize: "0.78rem" }}>{fmt(summary.totalMarkup)}</td>
                    <td style={{ ...tdc, color: "#C9A84C", fontWeight: 800, textAlign: "right", fontSize: "0.85rem" }}>{fmt(summary.grandTotal)}</td>
                    <td></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Tax Breakdown */}
          <div style={{ ...card, padding: 0, overflow: "hidden" }}>
            {/* Header row — always visible */}
            <div style={{ display: "flex", alignItems: "center", padding: "0.75rem 1.25rem", borderBottom: taxOpen ? "1px solid #1E3A5F" : "none", gap: "0.75rem" }}>
              <button onClick={() => setTaxOpen(o => !o)}
                style={{ display: "flex", alignItems: "center", gap: "0.4rem", background: "transparent", border: "none", cursor: "pointer", padding: 0, color: "#C9A84C", fontWeight: 700, fontSize: "0.9rem" }}>
                <span style={{ fontSize: "0.65rem", color: "#8B9BB4" }}>{taxOpen ? "▼" : "▶"}</span>
                Tax Breakdown
              </button>
              <span style={{ fontSize: "0.72rem", color: "#8B9BB4" }}>{(po.taxLines || []).length} lines</span>
              <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: "#1E3A5F", display: "inline-block" }}></span>
              <span style={{ background: "#1E3A5F", color: "#CBD5E1", borderRadius: "50%", width: "20px", height: "20px", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: "0.7rem", fontWeight: 700 }}>
                {(po.taxLines || []).reduce((s, t) => s + t.amount, 0) > 0 ? fmt((po.taxLines || []).reduce((s, t) => s + t.amount, 0)) : "0"}
              </span>
              {/* Pax tabs + Add Tax — pushed to right */}
              <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: "0.35rem" }}>
                {(po.passengers || []).map((_, i) => (
                  <button key={i} onClick={() => setActiveTaxPax(i)}
                    style={{ ...tabBtn, padding: "0.2rem 0.55rem", fontSize: "0.72rem", ...(activeTaxPax === i ? { background: "#1E6BEB", border: "1px solid #1E6BEB", color: "#fff" } : { border: "1px solid #2A4570", color: "#8B9BB4" }) }}>
                    #{i + 1}
                  </button>
                ))}
                <button onClick={addTax}
                  style={{ ...btnOutline, padding: "0.2rem 0.65rem", fontSize: "0.72rem", borderColor: "#2A4570", color: "#CBD5E1" }}>
                  + Add Tax
                </button>
              </div>
            </div>

            {taxOpen && (
              <div style={{ padding: "1rem 1.25rem" }}>
                {/* Tax Breakdown sub-header */}
                <div style={{ fontSize: "0.88rem", fontWeight: 700, color: "#CBD5E1", marginBottom: "0.75rem" }}>Tax Breakdown</div>

                {/* Column headers */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 160px 40px", gap: "0.5rem", marginBottom: "0.4rem" }}>
                  <div style={{ fontSize: "0.68rem", color: "#8B9BB4", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>CODE</div>
                  <div style={{ fontSize: "0.68rem", color: "#8B9BB4", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>AMOUNT</div>
                  <div></div>
                </div>

                {/* Tax lines */}
                {(po.taxLines || []).length === 0 && (
                  <div style={{ color: "#8B9BB4", fontSize: "0.78rem", padding: "0.75rem 0" }}>No tax lines yet — click + Add Tax</div>
                )}
                {(po.taxLines || []).map((t, i) => (
                  <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr 160px 40px", gap: "0.5rem", marginBottom: "0.5rem", alignItems: "center" }}>
                    <input
                      style={{ ...cellInp, border: "1px solid #1E3A5F", padding: "0.4rem 0.6rem" }}
                      value={t.label}
                      placeholder="CODE"
                      onChange={e => setTax(i, "label", e.target.value)}
                      list={`tax-codes-${i}`}
                    />
                    <datalist id={`tax-codes-${i}`}>
                      {TAX_LABELS.map(l => <option key={l} value={l} />)}
                    </datalist>
                    <input
                      style={{ ...cellInp, border: "1px solid #1E3A5F", padding: "0.4rem 0.6rem", textAlign: "right" }}
                      type="number" value={t.amount || ""} placeholder="0"
                      onChange={e => setTax(i, "amount", parseFloat(e.target.value) || 0)}
                    />
                    <button onClick={() => removeTax(i)}
                      style={{ background: "#EF444422", border: "1px solid #EF444444", color: "#EF4444", cursor: "pointer", borderRadius: "0.3rem", width: "30px", height: "30px", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "0.85rem", flexShrink: 0 }}>
                      🗑
                    </button>
                  </div>
                ))}

                {/* Total Tax row */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #1E3A5F", paddingTop: "0.65rem", marginTop: "0.5rem" }}>
                  <span style={{ color: "#CBD5E1", fontSize: "0.82rem", fontWeight: 600 }}>Total Tax</span>
                  <span style={{ color: "#CBD5E1", fontSize: "0.88rem", fontWeight: 700 }}>
                    {fmt((po.taxLines || []).reduce((s, t) => s + t.amount, 0))}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Payments */}
          <div style={card}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem", paddingBottom: "0.75rem", borderBottom: "1px solid #1E3A5F" }}>
              <span style={{ color: "#C9A84C", fontWeight: 700, fontSize: "0.95rem" }}>Payments</span>
              <button onClick={addPay} style={{ ...btnOutline, padding: "0.35rem 0.85rem", fontSize: "0.78rem", color: "#CBD5E1", borderColor: "#2A4570" }}>+ Add Payment</button>
            </div>

            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: "900px" }}>
                <thead>
                  <tr style={{ background: "#071020" }}>
                    {["Payment Date","Bank","Amount (LKR)","Reference","Form of Payment","Cheque Deposit Date","Notes",""].map(h => (
                      <th key={h} style={thStyle}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(po.payments || []).length === 0 && (
                    <tr><td colSpan={8} style={{ padding: "1rem", color: "#8B9BB4", textAlign: "center", fontSize: "0.8rem" }}>No payments recorded</td></tr>
                  )}
                  {(po.payments || []).map((pay, i) => (
                    <tr key={i} style={{ borderBottom: "1px solid #0F2444" }}>
                      <td style={{ ...tdc, width: "110px" }}>
                        <DateInput value={pay.paymentDate} onChange={v => setPay(i, "paymentDate", v)} />
                      </td>
                      <td style={{ ...tdc, minWidth: "100px" }}><input style={cellInp} value={pay.bank} onChange={e => setPay(i, "bank", e.target.value)} placeholder="Bank name" /></td>
                      <td style={{ ...tdc, width: "100px" }}><input style={{ ...cellInp, textAlign: "right" }} type="number" value={pay.amount || ""} onChange={e => setPay(i, "amount", parseFloat(e.target.value) || 0)} /></td>
                      <td style={{ ...tdc, minWidth: "100px" }}><input style={cellInp} value={pay.reference} onChange={e => setPay(i, "reference", e.target.value)} placeholder="Ref #" /></td>
                      <td style={{ ...tdc, width: "120px" }}>
                        <select style={cellInp} value={pay.formOfPayment} onChange={e => setPay(i, "formOfPayment", e.target.value)}>
                          {FOP.map(f => <option key={f}>{f}</option>)}
                        </select>
                      </td>
                      <td style={{ ...tdc, width: "110px" }}>
                        <DateInput value={pay.chequeDepositDate} onChange={v => setPay(i, "chequeDepositDate", v)} />
                      </td>
                      <td style={{ ...tdc, minWidth: "100px" }}><input style={cellInp} value={pay.notes} onChange={e => setPay(i, "notes", e.target.value)} placeholder="Notes" /></td>
                      <td style={{ ...tdc, width: "30px", textAlign: "center" }}>
                        <button onClick={() => removePay(i)} style={{ background: "transparent", border: "none", color: "#EF4444", cursor: "pointer", fontSize: "0.9rem" }}>×</button>
                      </td>
                    </tr>
                  ))}
                  {(po.payments || []).length > 0 && (
                    <tr style={{ background: "#071020", borderTop: "2px solid #1E3A5F" }}>
                      <td colSpan={2} style={{ ...tdc, color: "#C9A84C", fontWeight: 700, fontSize: "0.78rem" }}>TOTAL PAID</td>
                      <td style={{ ...tdc, color: "#22C55E", fontWeight: 800, textAlign: "right", fontSize: "0.85rem" }}>{fmt(summary.totalPaid)}</td>
                      <td colSpan={5}></td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Notes + Internal Remark */}
          <div style={card}>
            <div style={cardHeader}>Notes</div>
            <textarea
              value={po.notes || ""}
              onChange={e => setPo(p => ({ ...p, notes: e.target.value }))}
              placeholder="Add any additional notes, remarks, or special instructions..."
              rows={3}
              style={{ ...inp, resize: "vertical", marginBottom: "1rem" }}
            />
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.5rem" }}>
              <span style={{ background: "#1E3A5F", color: "#8B9BB4", fontSize: "0.65rem", fontWeight: 700, padding: "0.15rem 0.55rem", borderRadius: "999px", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                🔒 Internal Only
              </span>
              <span style={{ color: "#8B9BB4", fontSize: "0.72rem" }}>Not visible on invoice or print</span>
            </div>
            <textarea
              value={(po as any).internalRemark || ""}
              onChange={e => setPo(p => ({ ...p, internalRemark: e.target.value } as any))}
              placeholder="Internal remarks — staff only, not printed on documents..."
              rows={3}
              style={{ ...inp, resize: "vertical", borderColor: "#1E3A5F88", background: "#071020", color: "#8B9BB4" }}
            />
          </div>
        </div>

        {/* ── RIGHT COLUMN: Summary ── */}
        <div style={{ position: "sticky", top: "1rem" }}>
          {/* PO identity card */}
          <div style={{ ...card, marginBottom: "1rem", background: "linear-gradient(145deg, #0D1F3C, #071020)", borderColor: "#C9A84C44" }}>
            <div style={{ textAlign: "center", paddingBottom: "0.75rem", borderBottom: "1px solid #1E3A5F" }}>
              <div style={{ fontSize: "0.65rem", color: "#8B9BB4", letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: "0.3rem" }}>Purchase Order</div>
              <div style={{ fontSize: "1.2rem", color: "#C9A84C", fontWeight: 800 }}>{po.poNumber}</div>
              {po.invoiceNumber && <div style={{ fontSize: "0.75rem", color: "#8B9BB4", marginTop: "0.25rem" }}>Invoice: {po.invoiceNumber}</div>}
              <div style={{ marginTop: "0.5rem" }}><StatusBadge status={po.status} /></div>
            </div>
            {custName && (
              <div style={{ paddingTop: "0.75rem", fontSize: "0.8rem", color: "#CBD5E1", fontWeight: 600, textAlign: "center" }}>
                <div style={{ fontSize: "0.65rem", color: "#8B9BB4", marginBottom: "0.2rem" }}>CUSTOMER</div>
                {custName}
              </div>
            )}
          </div>

          {/* Financial summary */}
          <div style={card}>
            <div style={{ color: "#C9A84C", fontWeight: 700, fontSize: "0.85rem", marginBottom: "1rem", paddingBottom: "0.6rem", borderBottom: "1px solid #1E3A5F", textTransform: "uppercase", letterSpacing: "0.06em" }}>Summary</div>

            <SummaryRow label="Base Fare" value={`${po.currency} ${fmt(summary.totalBase)}`} />
            <SummaryRow label="Commission" value={`— ${po.currency} ${fmt(summary.totalCommission)}`} valueColor="#22C55E" />
            <SummaryRow label="Net Fare" value={`${po.currency} ${fmt(summary.totalNetFare)}`} valueColor="#60A5FA" />
            <SummaryRow label="Tax" value={`${po.currency} ${fmt(summary.totalTax)}`} />
            <SummaryRow label="Void Fee" value={`${po.currency} ${fmt(summary.totalVoidFee)}`} />
            <SummaryRow label="Markup" value={`${po.currency} ${fmt(summary.totalMarkup)}`} />

            <div style={{ borderTop: "1px solid #1E3A5F", marginTop: "0.75rem", paddingTop: "0.75rem", marginBottom: "0.75rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ color: "#CBD5E1", fontSize: "0.8rem", fontWeight: 600 }}>Grand Total</span>
                <span style={{ color: "#C9A84C", fontWeight: 800, fontSize: "1.05rem" }}>{po.currency} {fmt(summary.grandTotal)}</span>
              </div>
            </div>

            <div style={{ borderTop: "1px solid #1E3A5F", paddingTop: "0.75rem" }}>
              <SummaryRow label="Invoice Total" value={`${po.currency} ${fmt(summary.grandTotal)}`} />
              <SummaryRow label="Total Paid" value={`${po.currency} ${fmt(summary.totalPaid)}`} valueColor="#22C55E" />
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "0.5rem" }}>
                <span style={{ color: "#CBD5E1", fontSize: "0.82rem" }}>Balance Due</span>
                <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                  <span style={{ color: summary.balance > 0 ? "#EF4444" : "#22C55E", fontWeight: 700, fontSize: "0.9rem" }}>
                    {po.currency} {fmt(Math.abs(summary.balance))}
                  </span>
                  {summary.balance > 0 && (
                    <span style={{ background: "#EF444422", color: "#EF4444", border: "1px solid #EF444444", borderRadius: "999px", padding: "0.1rem 0.45rem", fontSize: "0.62rem", fontWeight: 700 }}>UNPAID</span>
                  )}
                  {summary.balance <= 0 && summary.totalPaid > 0 && (
                    <span style={{ background: "#22C55E22", color: "#22C55E", border: "1px solid #22C55E44", borderRadius: "999px", padding: "0.1rem 0.45rem", fontSize: "0.62rem", fontWeight: 700 }}>PAID</span>
                  )}
                </div>
              </div>
            </div>

            {/* Currency */}
            <div style={{ borderTop: "1px solid #1E3A5F", marginTop: "1rem", paddingTop: "0.75rem" }}>
              <label style={{ color: "#8B9BB4", fontSize: "0.72rem", display: "block", marginBottom: "0.4rem", textTransform: "uppercase", letterSpacing: "0.06em" }}>Currency</label>
              <select style={inp} value={po.currency} onChange={e => setPo(p => ({ ...p, currency: e.target.value }))}>
                {CURRENCIES.map(c => <option key={c}>{c}</option>)}
              </select>
            </div>

            {/* Pax breakdown */}
            {(po.passengers || []).length > 0 && (
              <div style={{ borderTop: "1px solid #1E3A5F", marginTop: "1rem", paddingTop: "0.75rem" }}>
                <div style={{ fontSize: "0.7rem", color: "#8B9BB4", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "0.5rem" }}>Passengers</div>
                {(() => {
                  const counts = { Adult: 0, Child: 0, Infant: 0 };
                  (po.passengers || []).forEach(p => { counts[p.type] = (counts[p.type] || 0) + 1; });
                  const typeColor: Record<string,string> = { Adult: "#C9A84C", Child: "#60A5FA", Infant: "#A78BFA" };
                  return Object.entries(counts).filter(([,v]) => v > 0).map(([type, count]) => (
                    <div key={type} style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.3rem" }}>
                      <span style={{ color: typeColor[type], fontSize: "0.78rem" }}>{type}</span>
                      <span style={{ color: "#CBD5E1", fontSize: "0.78rem", fontWeight: 600 }}>{count}</span>
                    </div>
                  ));
                })()}
              </div>
            )}
          </div>

          {/* Issue PO CTA (if not issued) */}
          {po.status === "draft" || po.status === "confirmed" ? (
            <button onClick={issuePO} disabled={issuing} style={{ ...btnGold, width: "100%", padding: "0.75rem", fontSize: "0.88rem", marginTop: "0.75rem", borderRadius: "0.5rem" }}>
              {issuing ? "Issuing…" : "📋 Issue Purchase Order"}
            </button>
          ) : null}

          {po.status === "issued" && (
            <div style={{ marginTop: "0.75rem", background: "#2A1F0066", border: "1px solid #C9A84C44", borderRadius: "0.5rem", padding: "0.75rem", textAlign: "center" }}>
              <div style={{ color: "#C9A84C", fontWeight: 700, fontSize: "0.82rem" }}>✓ PO Issued</div>
              {po.issuedAt && <div style={{ color: "#8B9BB4", fontSize: "0.7rem", marginTop: "0.2rem" }}>{toDisplayDate(po.issuedAt.split("T")[0])}</div>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Date Input component (12JAN26 format display, ISO internally) ──────────────
function DateInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [display, setDisplay] = useState(toDisplayDate(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDisplay(toDisplayDate(value));
  }, [value, focused]);

  return (
    <input
      style={cellInp}
      value={focused ? display : (value ? toDisplayDate(value) : "")}
      placeholder="12JAN26"
      onFocus={() => { setFocused(true); setDisplay(toDisplayDate(value)); }}
      onChange={e => setDisplay(e.target.value)}
      onBlur={() => {
        setFocused(false);
        const iso = fromDisplayDate(display);
        if (iso) onChange(iso);
        setDisplay(toDisplayDate(iso || display));
      }}
    />
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────
function Field({ label, children, required }: { label: string; children: React.ReactNode; required?: boolean }) {
  return (
    <div>
      <label style={{ color: "#8B9BB4", fontSize: "0.72rem", display: "block", marginBottom: "0.3rem", textTransform: "uppercase", letterSpacing: "0.04em" }}>
        {label}{required && <span style={{ color: "#EF4444", marginLeft: "0.2rem" }}>*</span>}
      </label>
      {children}
    </div>
  );
}

function SummaryRow({ label, value, valueColor }: { label: string; value: string; valueColor?: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.4rem" }}>
      <span style={{ color: "#8B9BB4", fontSize: "0.8rem" }}>{label}</span>
      <span style={{ color: valueColor || "#CBD5E1", fontSize: "0.8rem", fontWeight: 500 }}>{value}</span>
    </div>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const card: React.CSSProperties = {
  background: "#fff", border: "1px solid #E5E7EB", borderRadius: "0.75rem", padding: "1.25rem",
  boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
};
const cardHeader: React.CSSProperties = {
  color: "#C9A84C", fontWeight: 700, fontSize: "0.95rem", marginBottom: "1rem",
  paddingBottom: "0.75rem", borderBottom: "1px solid #1E3A5F",
};
const inp: React.CSSProperties = {
  width: "100%", background: "#0A1628", border: "1px solid #1E3A5F", borderRadius: "0.4rem",
  color: "#CBD5E1", padding: "0.45rem 0.6rem", fontSize: "0.82rem", outline: "none",
  fontFamily: "Poppins, sans-serif", boxSizing: "border-box",
};
const cellInp: React.CSSProperties = {
  background: "#0A1628", border: "1px solid #1E3A5F22", borderRadius: "0.3rem",
  color: "#CBD5E1", padding: "0.3rem 0.4rem", fontSize: "0.75rem", outline: "none",
  fontFamily: "Poppins, sans-serif", width: "100%",
};
const tdc: React.CSSProperties = { padding: "0.5rem 0.4rem" };
const td: React.CSSProperties = { padding: "0.75rem 1rem", color: "#1A2B4A", fontSize: "0.85rem" };
const thStyle: React.CSSProperties = {
  padding: "0.6rem 0.5rem", color: "#C9A84C", fontSize: "0.68rem", fontWeight: 700,
  textAlign: "left", textTransform: "uppercase", letterSpacing: "0.04em",
  whiteSpace: "nowrap", borderBottom: "1px solid #1E3A5F",
};
const btnGold: React.CSSProperties = {
  background: "linear-gradient(135deg, #C9A84C, #E8C97A)", color: "#0A1628",
  border: "none", borderRadius: "0.5rem", padding: "0.55rem 1.2rem",
  fontWeight: 700, cursor: "pointer", fontSize: "0.85rem", fontFamily: "Poppins, sans-serif",
};
const btnOutline: React.CSSProperties = {
  background: "transparent", border: "1px solid #1E3A5F", color: "#8B9BB4",
  borderRadius: "0.5rem", padding: "0.55rem 1.2rem", cursor: "pointer",
  fontSize: "0.85rem", fontFamily: "Poppins, sans-serif",
};
const tabBtn: React.CSSProperties = {
  background: "transparent", border: "1px solid #1E3A5F", color: "#8B9BB4",
  borderRadius: "0.4rem", padding: "0.25rem 0.65rem", cursor: "pointer",
  fontSize: "0.75rem", fontFamily: "Poppins, sans-serif",
};
const tabActive: React.CSSProperties = {
  background: "#C9A84C22", border: "1px solid #C9A84C", color: "#C9A84C",
};
