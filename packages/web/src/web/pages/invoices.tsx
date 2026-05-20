import { useState, useEffect } from "react";
import { Layout } from "../components/layout";
import { FileText, Plus, Pencil, Trash2, Printer, Eye, ExternalLink } from "lucide-react";

const API = "/api";
const token = () => localStorage.getItem("bearer_token") || "";

// ── Date helpers ──────────────────────────────────────────────────────────────
const MONTHS = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
function toDisplayDate(iso: string): string {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    const day = String(d.getDate()).padStart(2, "0");
    return `${day}${MONTHS[d.getMonth()]}${String(d.getFullYear()).slice(-2)}`;
  } catch { return iso; }
}

function fmt(n: number | null | undefined, currency = "LKR") {
  if (n == null) return "—";
  return `${currency} ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// ── STATUS badge ──────────────────────────────────────────────────────────────
const STATUS_STYLES: Record<string, { bg: string; color: string; label: string }> = {
  draft:     { bg: "#F1F5F9", color: "#64748B", label: "DRAFT" },
  sent:      { bg: "#EFF6FF", color: "#2563EB", label: "SENT" },
  paid:      { bg: "#F0FDF4", color: "#16A34A", label: "PAID" },
  overdue:   { bg: "#FEF2F2", color: "#DC2626", label: "OVERDUE" },
  cancelled: { bg: "#F9FAFB", color: "#9CA3AF", label: "CANCELLED" },
};
function StatusBadge({ status }: { status: string }) {
  const s = STATUS_STYLES[status] || STATUS_STYLES.draft;
  return (
    <span style={{ background: s.bg, color: s.color, padding: "2px 10px", borderRadius: 99, fontSize: "0.7rem", fontWeight: 700, letterSpacing: "0.08em", border: `1px solid ${s.color}44` }}>
      {s.label}
    </span>
  );
}

// ── Print Invoice A4 ──────────────────────────────────────────────────────────
function printInvoice(inv: any, customers: any[]) {
  const cust = customers.find((c: any) => c.id === inv.customerId);
  const custName = cust?.name || `Customer #${inv.customerId}`;
  const po = inv.po;
  const passengers = po?.passengers || [];
  const payments = po?.payments || [];

  // Compute row totals
  let subtotal = 0;
  const rows = passengers.map((p: any) => {
    const unitPrice = (p.baseFare || 0) + (p.tax || 0) + (p.markup || 0);
    const qty = 1;
    const total = unitPrice * qty;
    subtotal += total;
    return { ...p, unitPrice, qty, total };
  });

  const totalPaid = payments.reduce((s: number, p: any) => s + (p.amount || 0), 0);
  const currency = po?.currency || inv.currency || "LKR";
  const invTotal = passengers.length > 0 ? subtotal : (inv.amount || 0);
  const vat = 0;
  const discount = totalPaid > 0 ? totalPaid : 0;
  const totalDue = invTotal + vat - discount;

  const fmtAmt = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8"/>
  <title>Invoice ${inv.invoiceNumber}</title>
  <style>
    *{margin:0;padding:0;box-sizing:border-box;}
    body{font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;background:#fff;color:#222;}
    @page{size:A4 portrait;margin:0;}
    @media print{body{print-color-adjust:exact;-webkit-print-color-adjust:exact;}}
    .page{width:210mm;min-height:297mm;margin:0 auto;padding:14mm 14mm 0 14mm;background:#fff;position:relative;overflow:hidden;}

    /* ── TOP HEADER ── */
    .top-header{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:10mm;}
    .inv-word{font-size:42pt;font-weight:900;color:#1a1a1a;font-family:Georgia,'Times New Roman',serif;letter-spacing:-1px;line-height:1;}
    .inv-to-block{margin-top:6px;}
    .inv-to-label{font-size:8pt;color:#888;font-weight:400;margin-bottom:3px;}
    .inv-to-name{font-size:13pt;font-weight:800;color:#1a1a1a;margin-bottom:2px;}
    .inv-to-detail{font-size:7.5pt;color:#666;line-height:1.5;}
    .company-block{text-align:right;display:flex;flex-direction:column;align-items:flex-end;gap:8px;}
    .logo-hex{width:52px;height:52px;background:linear-gradient(135deg,#4e54c8,#1a8a8a);clip-path:polygon(50% 0%,100% 25%,100% 75%,50% 100%,0% 75%,0% 25%);display:flex;align-items:center;justify-content:center;}
    .logo-hex span{color:#fff;font-size:9pt;font-weight:900;letter-spacing:0.5px;}
    .company-name{font-size:11pt;font-weight:800;color:#1a1a1a;}
    .company-detail{font-size:7pt;color:#888;line-height:1.6;}

    /* ── META BAR ── */
    .meta-bar{display:grid;grid-template-columns:1fr 1fr 1fr 1fr;margin-bottom:8mm;border:1px solid #e0e0e0;border-radius:6px;overflow:hidden;}
    .meta-cell{padding:8px 12px;background:#f5f6f8;border-right:1px solid #e0e0e0;}
    .meta-cell:last-child{border-right:none;}
    .meta-lbl{font-size:6.5pt;text-transform:uppercase;letter-spacing:0.8px;color:#888;font-weight:600;margin-bottom:4px;}
    .meta-val{font-size:9pt;font-weight:700;color:#1a1a1a;}

    /* ── TABLE ── */
    table{width:100%;border-collapse:collapse;margin-bottom:6px;}
    thead tr{background:linear-gradient(90deg,#4e54c8,#8f94fb);}
    thead th{padding:9px 10px;font-size:8pt;font-weight:700;color:#fff;text-align:left;text-transform:uppercase;letter-spacing:0.5px;}
    thead th:last-child,thead th.right{text-align:right;}
    tbody tr:nth-child(odd){background:#fff;}
    tbody tr:nth-child(even){background:#f9f9fb;}
    tbody td{padding:7px 10px;font-size:8.5pt;color:#333;border-bottom:1px solid #f0f0f3;}
    tbody td.right{text-align:right;}
    tbody td.teal{text-align:right;color:#1a8a8a;font-weight:700;}
    tbody td.mono{font-family:monospace;font-size:8pt;}

    /* ── TOTALS ── */
    .totals-wrap{display:flex;justify-content:flex-end;margin-bottom:8mm;}
    .totals-inner{width:220px;}
    .tot-row{display:flex;justify-content:space-between;padding:4px 0;font-size:8.5pt;color:#444;border-bottom:1px solid #f0f0f3;}
    .tot-row:last-of-type{border-bottom:none;}
    .tot-row .lbl{color:#666;}
    .tot-row .val{font-weight:600;}
    .total-due-pill{display:flex;justify-content:space-between;align-items:center;background:#1a8a8a;border-radius:20px;padding:8px 16px;margin-top:8px;}
    .total-due-pill .lbl{color:#fff;font-size:9.5pt;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;}
    .total-due-pill .val{color:#fff;font-size:11pt;font-weight:800;}

    /* ── BOTTOM SECTION ── */
    .bottom-section{display:flex;justify-content:space-between;align-items:flex-end;padding:0 0 6mm 0;position:relative;z-index:2;}
    .payment-terms{max-width:260px;}
    .payment-terms .pt-title{font-size:8.5pt;font-weight:800;color:#1a1a1a;margin-bottom:4px;}
    .payment-terms .pt-text{font-size:7.5pt;color:#666;line-height:1.6;}
    .thank-you{font-size:18pt;font-style:italic;color:#1a8a8a;font-family:Georgia,'Times New Roman',serif;font-weight:400;margin-bottom:4px;}
    .sig-block{text-align:right;}
    .sig-line{border-top:1.5px solid #ccc;width:140px;margin:0 0 4px auto;}
    .sig-name{font-size:9pt;font-weight:700;color:#1a1a1a;}
    .sig-title{font-size:7.5pt;color:#888;}

    /* ── WAVE SVG ── */
    .wave-wrap{position:relative;margin:0 -14mm;width:calc(100% + 28mm);overflow:hidden;height:70px;margin-top:auto;}

    /* ── FOOTER NOTE ── */
    .footer-note{background:#f0f4f8;margin:0 -14mm;padding:6px 14mm;font-size:6.5pt;color:#888;}
    .footer-note strong{color:#555;}

    /* ── PO INFO ── */
    .po-chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6mm;}
    .po-chip{background:#f0f4ff;border:1px solid #c7d0ff;border-radius:4px;padding:3px 8px;}
    .po-chip .cl{font-size:6pt;text-transform:uppercase;letter-spacing:0.7px;color:#7880c0;font-weight:600;}
    .po-chip .cv{font-size:8pt;font-weight:700;color:#2a2d7c;}
  </style>
</head>
<body>
<div class="page">

  <!-- TOP HEADER -->
  <div class="top-header">
    <div>
      <div class="inv-word">INVOICE</div>
      <div class="inv-to-block">
        <div class="inv-to-label">Invoice to:</div>
        <div class="inv-to-name">${custName}</div>
        <div class="inv-to-detail">
          ${cust?.email ? `${cust.email}<br/>` : ""}
          ${cust?.phone ? `${cust.phone}<br/>` : ""}
          ${cust?.address ? `${cust.address}` : ""}
        </div>
      </div>
    </div>
    <div class="company-block">
      <div class="logo-hex"><span>AT</span></div>
      <div>
        <div class="company-name">AERONAUT TRAVELS</div>
        <div class="company-detail">
          123 Airport Road, Colombo 03<br/>
          Sri Lanka<br/>
          Tel: +94 11 234 5678<br/>
          info@aeronaut.lk
        </div>
      </div>
    </div>
  </div>

  <!-- META BAR -->
  <div class="meta-bar">
    <div class="meta-cell">
      <div class="meta-lbl">Date</div>
      <div class="meta-val">${toDisplayDate(inv.issueDate)}</div>
    </div>
    <div class="meta-cell">
      <div class="meta-lbl">Service No.</div>
      <div class="meta-val">${po?.poNumber || inv.invoiceNumber}</div>
    </div>
    <div class="meta-cell">
      <div class="meta-lbl">Account No.</div>
      <div class="meta-val">${inv.invoiceNumber}</div>
    </div>
    <div class="meta-cell">
      <div class="meta-lbl">Due Amount</div>
      <div class="meta-val" style="color:#1a8a8a">${currency} ${fmtAmt(totalDue)}</div>
    </div>
  </div>

  ${po ? `
  <!-- PO CHIPS -->
  <div class="po-chips">
    ${po.airline ? `<div class="po-chip"><div class="cl">Airline</div><div class="cv">${po.airline}</div></div>` : ""}
    ${po.airlinePnr ? `<div class="po-chip"><div class="cl">PNR</div><div class="cv">${po.airlinePnr}</div></div>` : ""}
    ${po.service ? `<div class="po-chip"><div class="cl">Service</div><div class="cv">${po.service}</div></div>` : ""}
    ${po.gds ? `<div class="po-chip"><div class="cl">GDS</div><div class="cv">${po.gds}</div></div>` : ""}
    ${po.salesperson ? `<div class="po-chip"><div class="cl">Salesperson</div><div class="cv">${po.salesperson}</div></div>` : ""}
  </div>
  ` : ""}

  <!-- ITEMS TABLE -->
  ${passengers.length > 0 ? `
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>Item Description</th>
        <th>Ticket No.</th>
        <th class="right">Unit Price</th>
        <th class="right">Qty</th>
        <th class="right">Price</th>
      </tr>
    </thead>
    <tbody>
      ${rows.map((p: any, i: number) => `
      <tr>
        <td>${i + 1}</td>
        <td>
          <span style="font-weight:700">${p.passengerName || "—"}</span>
          <span style="font-size:7.5pt;color:#888;margin-left:6px">${p.type || "Adult"} · ${p.sector || ""}</span>
        </td>
        <td class="mono">${p.ticketNumber || "—"}</td>
        <td class="right">${fmtAmt(p.unitPrice)}</td>
        <td class="right">${p.qty}</td>
        <td class="teal">${fmtAmt(p.total)}</td>
      </tr>`).join("")}
    </tbody>
  </table>
  ` : `
  <table>
    <thead>
      <tr><th>Item Description</th><th class="right">Unit Price</th><th class="right">Qty</th><th class="right">Price</th></tr>
    </thead>
    <tbody>
      <tr>
        <td>${inv.description || "Services rendered"}</td>
        <td class="right">${fmtAmt(inv.amount || 0)}</td>
        <td class="right">1</td>
        <td class="teal">${fmtAmt(inv.amount || 0)}</td>
      </tr>
    </tbody>
  </table>
  `}

  <!-- TOTALS -->
  <div class="totals-wrap">
    <div class="totals-inner">
      <div class="tot-row"><span class="lbl">Subtotal</span><span class="val">${currency} ${fmtAmt(invTotal)}</span></div>
      <div class="tot-row"><span class="lbl">VAT / Tax (0%)</span><span class="val">${currency} ${fmtAmt(vat)}</span></div>
      <div class="tot-row"><span class="lbl">Amount Paid</span><span class="val" style="color:#16a34a">(${currency} ${fmtAmt(totalPaid)})</span></div>
      <div class="total-due-pill">
        <span class="lbl">Total Due</span>
        <span class="val">${currency} ${fmtAmt(totalDue < 0 ? 0 : totalDue)}</span>
      </div>
    </div>
  </div>

  <!-- BOTTOM SECTION -->
  <div class="bottom-section">
    <div>
      <div class="thank-you">Thank you.</div>
      <div class="payment-terms">
        <div class="pt-title">Payment Terms:</div>
        <div class="pt-text">
          Payment is due within 30 days of invoice date.<br/>
          Bank transfers to Aeronaut Travels (Pvt) Ltd.<br/>
          ${inv.notes ? `<br/>${inv.notes}` : ""}
        </div>
      </div>
    </div>
    <div class="sig-block">
      <div style="height:36px;display:flex;align-items:flex-end;justify-content:flex-end;padding-bottom:4px;">
        <span style="font-family:Georgia,serif;font-size:16pt;color:#444;font-style:italic;">Aeronaut</span>
      </div>
      <div class="sig-line"></div>
      <div class="sig-name">Authorized Signatory</div>
      <div class="sig-title">Aeronaut Travels (Pvt) Ltd</div>
    </div>
  </div>

  <!-- WAVE SVG -->
  <div class="wave-wrap">
    <svg viewBox="0 0 900 70" preserveAspectRatio="none" width="100%" height="70" xmlns="http://www.w3.org/2000/svg">
      <path d="M0,35 C150,65 300,5 450,35 C600,65 750,5 900,35 L900,70 L0,70 Z" fill="#e8edf5" opacity="0.7"/>
      <path d="M0,45 C120,25 280,65 450,45 C620,25 780,65 900,45 L900,70 L0,70 Z" fill="#d0daf0" opacity="0.6"/>
    </svg>
  </div>

  <!-- FOOTER NOTE -->
  <div class="footer-note">
    <strong>NOTE for this Invoice:</strong> This is a computer-generated invoice and is valid without a signature unless otherwise stated. For queries contact info@aeronaut.lk | +94 11 234 5678
  </div>

</div>
<script>window.onload=()=>setTimeout(()=>window.print(),400);</script>
</body>
</html>`;

  const w = window.open("", "_blank", "width=900,height=1200");
  if (w) { w.document.write(html); w.document.close(); }
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<{ open: boolean; editing: any | null }>({ open: false, editing: null });
  const [form, setForm] = useState({ customerId: "", description: "", amount: "", currency: "LKR", status: "draft", issueDate: new Date().toISOString().split("T")[0], dueDate: "", notes: "" });
  const [saving, setSaving] = useState(false);
  const [printLoading, setPrintLoading] = useState<number | null>(null);

  const load = async () => {
    setLoading(true);
    const [ir, cr] = await Promise.all([
      fetch(`${API}/invoices`, { headers: { Authorization: `Bearer ${token()}` } }),
      fetch(`${API}/customers`, { headers: { Authorization: `Bearer ${token()}` } }),
    ]);
    const id = await ir.json();
    const cd = await cr.json();
    setInvoices(id.invoices || []);
    setCustomers(cd.customers || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const handlePrint = async (inv: any) => {
    setPrintLoading(inv.id);
    try {
      // Fetch full invoice with PO data
      const r = await fetch(`${API}/invoices/${inv.id}`, { headers: { Authorization: `Bearer ${token()}` } });
      const d = await r.json();
      printInvoice(d.invoice, customers);
    } finally {
      setPrintLoading(null);
    }
  };

  const openCreate = () => {
    setForm({ customerId: "", description: "", amount: "", currency: "LKR", status: "draft", issueDate: new Date().toISOString().split("T")[0], dueDate: "", notes: "" });
    setModal({ open: true, editing: null });
  };
  const openEdit = (inv: any) => {
    setForm({ customerId: String(inv.customerId), description: inv.description || "", amount: String(inv.amount), currency: inv.currency, status: inv.status, issueDate: inv.issueDate, dueDate: inv.dueDate || "", notes: inv.notes || "" });
    setModal({ open: true, editing: inv });
  };
  const closeModal = () => setModal({ open: false, editing: null });
  const set = (k: string) => (e: React.ChangeEvent<any>) => setForm(f => ({ ...f, [k]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const body = { ...form, amount: parseFloat(form.amount) || 0, customerId: parseInt(form.customerId) || 0 };
    const url = modal.editing ? `${API}/invoices/${modal.editing.id}` : `${API}/invoices`;
    const method = modal.editing ? "PUT" : "POST";
    await fetch(url, { method, headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    setSaving(false);
    closeModal();
    load();
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Delete this invoice?")) return;
    await fetch(`${API}/invoices/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token()}` } });
    load();
  };

  const custName = (id: number) => customers.find(c => c.id === id)?.name || `#${id}`;
  const filtered = invoices.filter(inv =>
    inv.invoiceNumber?.toLowerCase().includes(search.toLowerCase()) ||
    custName(inv.customerId).toLowerCase().includes(search.toLowerCase())
  );

  // ── Styles ──────────────────────────────────────────────────────────────────
  const surface: React.CSSProperties = { background: "var(--color-surface)", border: "1px solid var(--color-border)", borderRadius: 12 };
  const th: React.CSSProperties = { padding: "10px 14px", textAlign: "left" as const, fontSize: "0.7rem", fontWeight: 700, textTransform: "uppercase" as const, letterSpacing: "0.07em", color: "var(--color-gold)", background: "var(--color-surface-2)", whiteSpace: "nowrap" as const };
  const td: React.CSSProperties = { padding: "10px 14px", fontSize: "0.82rem", color: "var(--color-text)", borderBottom: "1px solid var(--color-border)", whiteSpace: "nowrap" as const };
  const inp: React.CSSProperties = { width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid var(--color-border)", background: "var(--color-surface)", color: "var(--color-text)", fontSize: "0.85rem", outline: "none" };
  const lbl: React.CSSProperties = { fontSize: "0.72rem", color: "var(--color-text-muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4, display: "block" };
  const btnGold: React.CSSProperties = { display: "flex", alignItems: "center", gap: 6, padding: "7px 16px", borderRadius: 8, background: "var(--color-gold)", color: "#fff", fontWeight: 700, fontSize: "0.82rem", cursor: "pointer", border: "none", boxShadow: "0 2px 6px rgba(201,168,76,0.3)" };
  const btnOutline: React.CSSProperties = { display: "flex", alignItems: "center", gap: 6, padding: "6px 14px", borderRadius: 8, background: "transparent", border: "1px solid var(--color-border)", color: "var(--color-text)", fontWeight: 600, fontSize: "0.82rem", cursor: "pointer" };
  const iconBtn = (color = "var(--color-gold)"): React.CSSProperties => ({ background: "transparent", border: "none", cursor: "pointer", color, padding: "5px 7px", borderRadius: 6, display: "flex", alignItems: "center" });

  const CURRENCIES = ["LKR","USD","EUR","GBP","AED","SGD","AUD","CAD","JPY","INR"];
  const STATUSES = ["draft","sent","paid","overdue","cancelled"];

  return (
    <Layout>
      <div style={{ padding: "24px 28px", maxWidth: 1200, margin: "0 auto" }}>
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <FileText size={20} style={{ color: "var(--color-gold)" }} />
            <h1 style={{ fontSize: "1.2rem", fontWeight: 800, color: "var(--color-text)" }}>Invoices</h1>
            <span style={{ background: "var(--color-gold)22", color: "var(--color-gold)", fontSize: "0.72rem", fontWeight: 700, padding: "2px 10px", borderRadius: 99 }}>{invoices.length}</span>
          </div>
          <button onClick={openCreate} style={btnGold}><Plus size={14} /> New Invoice</button>
        </div>

        {/* Search */}
        <input
          placeholder="Search invoice # or customer…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{ ...inp, maxWidth: 320, marginBottom: 16 }}
        />

        {/* Table */}
        <div style={{ ...surface, overflow: "hidden" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                {["Invoice #", "PO #", "Customer", "Amount", "Currency", "Status", "Issue Date", "Due Date", "Actions"].map(h => (
                  <th key={h} style={th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading
                ? [...Array(5)].map((_, i) => (
                  <tr key={i}><td colSpan={9} style={{ ...td, textAlign: "center" }}>
                    <div style={{ height: 14, background: "var(--color-surface-2)", borderRadius: 4, margin: "0 auto", width: "80%", animation: "pulse 1.5s infinite" }} />
                  </td></tr>
                ))
                : filtered.length === 0
                  ? <tr><td colSpan={9} style={{ ...td, textAlign: "center", color: "var(--color-text-muted)", padding: "40px 14px" }}>No invoices found</td></tr>
                  : filtered.map((inv, i) => (
                    <tr key={inv.id} style={{ background: i % 2 === 0 ? "var(--color-surface)" : "var(--color-navy-light)" }}>
                      <td style={{ ...td, fontFamily: "monospace", color: "var(--color-gold)", fontWeight: 700 }}>{inv.invoiceNumber}</td>
                      <td style={{ ...td, fontFamily: "monospace", fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
                        {inv.poId ? <span style={{ color: "var(--color-gold)", opacity: 0.8 }}>PO linked</span> : "—"}
                      </td>
                      <td style={{ ...td, fontWeight: 600 }}>{custName(inv.customerId)}</td>
                      <td style={{ ...td, fontWeight: 700 }}>{(inv.amount || 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}</td>
                      <td style={{ ...td, color: "var(--color-text-muted)" }}>{inv.currency}</td>
                      <td style={td}><StatusBadge status={inv.status} /></td>
                      <td style={{ ...td, color: "var(--color-text-muted)" }}>{toDisplayDate(inv.issueDate)}</td>
                      <td style={{ ...td, color: "var(--color-text-muted)" }}>{inv.dueDate ? toDisplayDate(inv.dueDate) : "—"}</td>
                      <td style={td}>
                        <div style={{ display: "flex", gap: 2, alignItems: "center" }}>
                          <button
                            onClick={() => handlePrint(inv)}
                            disabled={printLoading === inv.id}
                            style={iconBtn("var(--color-gold)")}
                            title="Print Invoice"
                          >
                            {printLoading === inv.id ? <span style={{ fontSize: "0.7rem" }}>…</span> : <Printer size={14} />}
                          </button>
                          <button onClick={() => openEdit(inv)} style={iconBtn()} title="Edit"><Pencil size={14} /></button>
                          <button onClick={() => handleDelete(inv.id)} style={iconBtn("#F87171")} title="Delete"><Trash2 size={14} /></button>
                        </div>
                      </td>
                    </tr>
                  ))
              }
            </tbody>
          </table>
        </div>

        {/* Modal */}
        {modal.open && (
          <div style={{ position: "fixed", inset: 0, background: "#00000088", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }} onClick={closeModal}>
            <div style={{ background: "var(--color-surface)", borderRadius: 16, padding: 28, width: "100%", maxWidth: 600, border: "1px solid var(--color-border)", boxShadow: "0 24px 64px #000a" }} onClick={e => e.stopPropagation()}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
                <h2 style={{ fontSize: "1rem", fontWeight: 800, color: "var(--color-text)" }}>{modal.editing ? "Edit Invoice" : "New Invoice"}</h2>
                <button onClick={closeModal} style={{ background: "none", border: "none", color: "var(--color-text-muted)", cursor: "pointer", fontSize: "1.2rem" }}>✕</button>
              </div>
              <form onSubmit={handleSubmit}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                  <div style={{ gridColumn: "1/-1" }}>
                    <label style={lbl}>Customer *</label>
                    <select style={inp} required value={form.customerId} onChange={set("customerId")}>
                      <option value="">Select customer…</option>
                      {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={lbl}>Amount *</label>
                    <input style={inp} type="number" min="0" step="0.01" required value={form.amount} onChange={set("amount")} placeholder="0.00" />
                  </div>
                  <div>
                    <label style={lbl}>Currency</label>
                    <select style={inp} value={form.currency} onChange={set("currency")}>
                      {CURRENCIES.map(c => <option key={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={lbl}>Status</label>
                    <select style={inp} value={form.status} onChange={set("status")}>
                      {STATUSES.map(s => <option key={s}>{s}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={lbl}>Issue Date *</label>
                    <input style={inp} type="date" required value={form.issueDate} onChange={set("issueDate")} />
                  </div>
                  <div>
                    <label style={lbl}>Due Date</label>
                    <input style={inp} type="date" value={form.dueDate} onChange={set("dueDate")} />
                  </div>
                  <div style={{ gridColumn: "1/-1" }}>
                    <label style={lbl}>Description</label>
                    <textarea style={{ ...inp, height: 72, resize: "none" } as React.CSSProperties} value={form.description} onChange={set("description")} placeholder="Optional description…" />
                  </div>
                  <div style={{ gridColumn: "1/-1" }}>
                    <label style={lbl}>Notes</label>
                    <textarea style={{ ...inp, height: 56, resize: "none" } as React.CSSProperties} value={form.notes} onChange={set("notes")} placeholder="Optional notes…" />
                  </div>
                </div>
                <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 20 }}>
                  <button type="button" onClick={closeModal} style={btnOutline}>Cancel</button>
                  <button type="submit" disabled={saving} style={btnGold}>{saving ? "Saving…" : modal.editing ? "Save Changes" : "Create Invoice"}</button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
