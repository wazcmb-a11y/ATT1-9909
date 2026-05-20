import { useState, useMemo, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { Layout } from "../components/layout";
import { Input, Select, Textarea } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import {
  Plus, Pencil, Trash2, RotateCcw, Download, FileText, CreditCard,
  ChevronLeft, Search, X, Save, Printer
} from "lucide-react";

// ─── Constants ───────────────────────────────────────────────────────────────
const AIRLINE_CODES = ["UL","EK","SQ","QR","EY","AI","BA","LH","TK","MH","CX","AF","KL","MS","ET"].map(c=>({value:c,label:c}));
const CLASS_OPTIONS = ["Economy","Business","First","Premium Economy"].map(v=>({value:v,label:v}));
const UTIL_STATUS = [{value:"",label:"— Select —"},{value:"used",label:"Used"},{value:"partially_used",label:"Partially Used"},{value:"unused",label:"Unused"},{value:"exchanged",label:"Exchanged"}];
const PAYMENT_TYPES = ["BSP","Cash","Cheque","Bank Transfer"];
const STATUSES = [{value:"pending",label:"Pending"},{value:"approved",label:"Approved"},{value:"rejected",label:"Rejected"},{value:"processed",label:"Processed"}];
const TODAY = new Date().toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"2-digit"}).replace(/ /g,"-");

const EMPTY_TAX = () => ([{ code: "LK", amount: "" }, { code: "YR", amount: "" }]);

const EMPTY_FORM = () => ({
  // Tab 1
  customerId: "", customerName: "", contactNumber: "", address: "", email: "",
  airlineCode: "", bookingReference: "", airlineName: "", airlineReference: "",
  ticketNumber: "", sector: "", classOfService: "Economy",
  originalIssueDate: "", reissueDate: "", requestDate: new Date().toISOString().split("T")[0],
  refundReleaseDate: new Date().toISOString().split("T")[0],
  flightDetails: "", waiverCode: "",
  coupons: [] as number[], partialRefund: false, reason: "",
  // Tab 2
  originalBaseFare: "0", originalTaxBreakdown: EMPTY_TAX(),
  usedBaseFare: "0", usedTaxBreakdown: EMPTY_TAX(),
  fareUtilizationStatus: "", emdNum: "", noShowEmd: "", raNum: "",
  cancellationFee: "0", serviceFee: "0", otherCharges: "0", handlingShipping: "0",
  lessServiceCharge: "0", commission: "0",
  remarks: "", internalRemarks: "",
  // Tab 3
  refundType: "voluntary", waivePenalty: false,
  paymentType: "BSP", payTo: "",
  processedDate: "", status: "pending",
  // misc
  invoiceId: "", currency: "LKR", notes: "",
});

type TaxRow = { code: string; amount: string };
type FormType = ReturnType<typeof EMPTY_FORM>;

// ─── Helpers ─────────────────────────────────────────────────────────────────
const n = (v: any) => parseFloat(v) || 0;

function calcRefund(form: FormType) {
  const origTax = form.originalTaxBreakdown.reduce((s, r) => s + n(r.amount), 0);
  const usedTax = form.usedTaxBreakdown.reduce((s, r) => s + n(r.amount), 0);
  const refundBase = n(form.originalBaseFare) - n(form.usedBaseFare);
  const refundTax = origTax - usedTax;
  const totalDeductions = n(form.cancellationFee) + n(form.serviceFee) + n(form.otherCharges)
    + n(form.handlingShipping) + n(form.lessServiceCharge) + n(form.commission);
  const totalRefund = refundBase + refundTax - totalDeductions;
  return { refundBase, refundTax, totalDeductions, totalRefund, origTax, usedTax };
}

function fmtLKR(v: number) {
  return `LKR ${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function parseRefund(r: any): FormType {
  let origTax = EMPTY_TAX(), usedTax = EMPTY_TAX();
  try { origTax = JSON.parse(r.originalTaxBreakdown || "null") || EMPTY_TAX(); } catch {}
  try { usedTax = JSON.parse(r.usedTaxBreakdown || "null") || EMPTY_TAX(); } catch {}
  let coupons: number[] = [];
  try { coupons = JSON.parse(r.coupons || "[]"); } catch {}
  return {
    customerId: String(r.customerId ?? ""),
    customerName: r.customerName ?? "",
    contactNumber: r.contactNumber ?? "",
    address: r.address ?? "",
    email: r.email ?? "",
    airlineCode: r.airlineCode ?? "",
    bookingReference: r.bookingReference ?? "",
    airlineName: r.airlineName ?? "",
    airlineReference: r.airlineReference ?? "",
    ticketNumber: r.ticketNumber ?? "",
    sector: r.sector ?? "",
    classOfService: r.classOfService ?? "Economy",
    originalIssueDate: r.originalIssueDate ?? "",
    reissueDate: r.reissueDate ?? "",
    requestDate: r.requestDate ?? "",
    refundReleaseDate: r.refundReleaseDate ?? "",
    flightDetails: r.flightDetails ?? "",
    waiverCode: r.waiverCode ?? "",
    coupons,
    partialRefund: r.partialRefund ?? false,
    reason: r.reason ?? "",
    originalBaseFare: String(r.originalBaseFare ?? "0"),
    originalTaxBreakdown: origTax,
    usedBaseFare: String(r.usedBaseFare ?? "0"),
    usedTaxBreakdown: usedTax,
    fareUtilizationStatus: r.fareUtilizationStatus ?? "",
    emdNum: r.emdNum ?? "",
    noShowEmd: r.noShowEmd ?? "",
    raNum: r.raNum ?? "",
    cancellationFee: String(r.cancellationFee ?? "0"),
    serviceFee: String(r.serviceFee ?? "0"),
    otherCharges: String(r.otherCharges ?? "0"),
    handlingShipping: String(r.handlingShipping ?? "0"),
    lessServiceCharge: String(r.lessServiceCharge ?? "0"),
    commission: String(r.commission ?? "0"),
    remarks: r.remarks ?? "",
    internalRemarks: r.internalRemarks ?? "",
    refundType: r.refundType ?? "voluntary",
    waivePenalty: r.waivePenalty ?? false,
    paymentType: r.paymentType ?? "BSP",
    payTo: r.payTo ?? "",
    processedDate: r.processedDate ?? "",
    status: r.status ?? "pending",
    invoiceId: String(r.invoiceId ?? ""),
    currency: r.currency ?? "LKR",
    notes: r.notes ?? "",
  };
}

// ─── Export to Excel ──────────────────────────────────────────────────────────
function exportExcel(refunds: any[]) {
  const headers = [
    "Ref #","Customer","Contact","Email","Airline","Booking Ref","Ticket #","Sector","Class",
    "Flight","Original Fare","Used Fare","Cancellation Fee","Service Fee","Other Charges",
    "Handling","Less SC","Commission","Total Deductions","Refund Base","Refund Tax","Total Refund",
    "Currency","Payment Type","Refund Type","Status","Request Date","Release Date","Remarks"
  ];
  const rows = refunds.map(r => {
    let origTax = 0, usedTax = 0;
    try { origTax = (JSON.parse(r.originalTaxBreakdown||"[]")||[]).reduce((s:number,x:any)=>s+parseFloat(x.amount||0),0); } catch {}
    try { usedTax = (JSON.parse(r.usedTaxBreakdown||"[]")||[]).reduce((s:number,x:any)=>s+parseFloat(x.amount||0),0); } catch {}
    const base = (r.originalBaseFare||0)-(r.usedBaseFare||0);
    const tax = origTax - usedTax;
    const ded = (r.cancellationFee||0)+(r.serviceFee||0)+(r.otherCharges||0)+(r.handlingShipping||0)+(r.lessServiceCharge||0)+(r.commission||0);
    return [
      r.refundNumber, r.customerName||"", r.contactNumber||"", r.email||"",
      r.airlineCode||"", r.bookingReference||"", r.ticketNumber||"", r.sector||"", r.classOfService||"",
      r.flightDetails||"", r.originalBaseFare||0, r.usedBaseFare||0,
      r.cancellationFee||0, r.serviceFee||0, r.otherCharges||0,
      r.handlingShipping||0, r.lessServiceCharge||0, r.commission||0,
      ded, base, tax, base+tax-ded,
      r.currency||"LKR", r.paymentType||"", r.refundType||"", r.status||"",
      r.requestDate||"", r.refundReleaseDate||"", r.remarks||""
    ];
  });
  const csv = [headers, ...rows].map(row =>
    row.map((v:any) => `"${String(v).replace(/"/g,'""')}"`).join(",")
  ).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `refunds_${new Date().toISOString().split("T")[0]}.csv`;
  a.click(); URL.revokeObjectURL(url);
}

// ─── Print Document ───────────────────────────────────────────────────────────
function printDocument(refund: any, type: "refund_note" | "credit_note") {
  let origTax: TaxRow[] = [], usedTax: TaxRow[] = [];
  try { origTax = JSON.parse(refund.originalTaxBreakdown || "[]") || []; } catch {}
  try { usedTax = JSON.parse(refund.usedTaxBreakdown || "[]") || []; } catch {}
  const origTaxTotal = origTax.reduce((s, r) => s + parseFloat(r.amount as any || "0"), 0);
  const usedTaxTotal = usedTax.reduce((s, r) => s + parseFloat(r.amount as any || "0"), 0);
  const refundBase = (refund.originalBaseFare || 0) - (refund.usedBaseFare || 0);
  const refundTax = origTaxTotal - usedTaxTotal;
  const totalDed = (refund.cancellationFee||0)+(refund.serviceFee||0)+(refund.otherCharges||0)+(refund.handlingShipping||0)+(refund.lessServiceCharge||0)+(refund.commission||0);
  const totalRefund = refundBase + refundTax - totalDed;
  const isCN = type === "credit_note";
  const title = isCN ? "CREDIT NOTE" : "REFUND NOTE";
  const docNum = isCN ? `CN-${refund.refundNumber}` : refund.refundNumber;
  const issueDate = new Date().toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"});

  // ── Image-1 style: dark teal header band, left title, right number pill, white body ──
  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>${title} - ${docNum}</title>
<style>
  *{margin:0;padding:0;box-sizing:border-box;}
  body{font-family:'Helvetica Neue',Arial,sans-serif;background:#fff;color:#1a1a1a;}
  @page{size:A4 portrait;margin:0;}
  @media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact;}}

  .page{width:210mm;min-height:297mm;margin:0 auto;background:#fff;display:flex;flex-direction:column;}

  /* ── Dark teal top band ── */
  .top-band{background:#1a6b6b;padding:28px 32px 24px;display:flex;justify-content:space-between;align-items:flex-start;}
  .top-band .doc-type{color:#fff;}
  .top-band .doc-type h1{font-size:34pt;font-weight:900;letter-spacing:1px;text-transform:uppercase;line-height:1;}
  .top-band .doc-type .date-line{display:flex;align-items:center;gap:10px;margin-top:6px;}
  .top-band .doc-type .date-line span{font-size:9pt;color:rgba(255,255,255,0.75);}
  .top-band .doc-type .date-line hr{border:none;border-top:1px solid rgba(255,255,255,0.4);width:40px;}
  .top-band .right-block{text-align:right;}
  .doc-num-pill{display:inline-block;background:#1a8a8a;border:1.5px solid rgba(255,255,255,0.35);color:#fff;font-size:9pt;font-weight:700;padding:5px 16px;letter-spacing:0.5px;text-transform:uppercase;}
  .top-band .company-name{color:#fff;font-size:16pt;font-weight:900;letter-spacing:0.5px;margin-top:12px;text-transform:uppercase;}
  .top-band .company-sub{font-size:7.5pt;color:rgba(255,255,255,0.6);margin-top:2px;text-align:right;}

  /* ── Address band (medium teal) ── */
  .addr-band{background:#1a8a8a;padding:14px 32px;display:flex;justify-content:space-between;align-items:flex-start;}
  .addr-band .client-block .client-name{font-size:13pt;font-weight:900;color:#fff;text-transform:uppercase;letter-spacing:0.3px;}
  .addr-band .client-block p{font-size:8pt;color:rgba(255,255,255,0.8);margin-top:3px;line-height:1.5;}
  .addr-band .company-block{text-align:right;}
  .addr-band .company-block p{font-size:8pt;color:rgba(255,255,255,0.8);line-height:1.6;}

  /* ── White body ── */
  .body{flex:1;padding:24px 32px;}

  /* ── Info strip ── */
  .info-strip{display:grid;grid-template-columns:repeat(4,1fr);gap:0;margin-bottom:22px;border:1px solid #e5e7eb;}
  .info-cell{padding:8px 12px;border-right:1px solid #e5e7eb;}
  .info-cell:last-child{border-right:none;}
  .info-cell .lbl{font-size:7pt;color:#999;text-transform:uppercase;letter-spacing:0.5px;font-weight:600;}
  .info-cell .val{font-size:9.5pt;font-weight:700;color:#1a1a1a;margin-top:2px;}

  /* ── Table ── */
  table{width:100%;border-collapse:collapse;margin-bottom:2px;}
  thead tr{background:#e8f5f5;}
  thead th{padding:8px 10px;font-size:7.5pt;font-weight:700;color:#1a1a1a;text-transform:uppercase;letter-spacing:0.5px;border-bottom:2px solid #1a8a8a;}
  thead th:not(:first-child){text-align:right;}
  tbody tr{border-bottom:1px solid #f0f0f0;}
  tbody tr:nth-child(even){background:#fafafa;}
  tbody td{padding:8px 10px;font-size:9pt;color:#333;vertical-align:top;}
  tbody td:not(:first-child){text-align:right;}
  tbody td.desc-main{font-weight:600;color:#1a1a1a;}
  tbody td.desc-sub{font-size:8pt;color:#888;}

  /* ── Subtotals ── */
  .sub-totals{display:flex;justify-content:flex-end;margin-top:4px;margin-bottom:18px;}
  .sub-totals table{width:240px;}
  .sub-totals td{padding:4px 10px;font-size:8.5pt;color:#555;border:none;}
  .sub-totals td:last-child{text-align:right;font-weight:600;color:#1a1a1a;}
  .sub-totals .divider td{border-top:1px solid #e5e7eb;padding-top:6px;}
  .total-row td{font-size:13pt;font-weight:900;color:#1a1a1a;padding:6px 10px!important;}
  .total-row td:last-child{color:#1a1a1a;}

  /* ── Bottom section ── */
  .bottom-section{display:flex;justify-content:space-between;align-items:flex-end;margin-top:20px;padding-top:16px;border-top:1px solid #e5e7eb;}
  .payment-block .heading{font-size:8pt;font-weight:900;color:#1a1a1a;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:8px;}
  .payment-block .pay-method{font-size:8pt;font-weight:700;color:#1a1a1a;margin-bottom:2px;}
  .payment-block .pay-detail{font-size:7.5pt;color:#888;}

  /* ── Logo box ── */
  .logo-box{border:2px solid #1a8a8a;width:52px;height:52px;display:flex;align-items:center;justify-content:center;margin-top:16px;}
  .logo-box span{font-size:22pt;font-weight:900;color:#1a8a8a;}

  /* ── Signature ── */
  .sig-block{text-align:right;}
  .sig-line-draw{height:1px;background:#1a1a1a;width:140px;margin-left:auto;margin-top:40px;margin-bottom:4px;}
  .sig-name{font-size:9.5pt;font-weight:700;color:#1a1a1a;text-align:right;text-transform:uppercase;}
  .terms-block{margin-top:10px;text-align:right;}
  .terms-block .terms-title{font-size:7.5pt;font-weight:900;color:#1a1a1a;text-transform:uppercase;letter-spacing:0.3px;}
  .terms-block .terms-text{font-size:7pt;color:#888;max-width:200px;margin-left:auto;margin-top:3px;line-height:1.5;}

  /* ── Footer band ── */
  .footer-band{background:#1a6b6b;padding:9px 32px;text-align:center;}
  .footer-band span{font-size:9pt;font-weight:700;color:#fff;letter-spacing:1px;text-transform:uppercase;}

  /* CN-specific accent */
  .cn-accent{color:#C9A84C!important;}
  .cn-band{background:#0D1B2A!important;}
  .cn-addr{background:#1a2b4a!important;}
  .cn-pill{background:#C9A84C!important;border-color:#C9A84C!important;}
  .cn-footer{background:#0D1B2A!important;}
  .cn-table-head tr{background:#FFF8E7!important;}
  .cn-table-head th{border-bottom-color:#C9A84C!important;}
</style>
</head>
<body>
<div class="page">

  <!-- Top dark band -->
  <div class="top-band ${isCN?"cn-band":""}">
    <div class="doc-type">
      <h1 class="${isCN?"cn-accent":""}">${title}</h1>
      <div class="date-line">
        <span>${issueDate}</span>
        <hr/>
      </div>
    </div>
    <div class="right-block">
      <div class="doc-num-pill ${isCN?"cn-pill":""}">${isCN?"CN NO":"REF NO"} : ${docNum}</div>
      <div class="company-name">AERONAUT TRAVELS</div>
      <div class="company-sub">PVT LTD &nbsp;·&nbsp; Agent: 0730492</div>
    </div>
  </div>

  <!-- Medium teal address band -->
  <div class="addr-band ${isCN?"cn-addr":""}">
    <div class="client-block">
      <div class="client-name">${refund.customerName || "— CUSTOMER —"}</div>
      <p>${refund.address || ""}</p>
      <p>${refund.contactNumber || ""}</p>
      <p>${refund.email || ""}</p>
    </div>
    <div class="company-block">
      <p>${refund.airlineCode ? refund.airlineCode + (refund.airlineName ? " — " + refund.airlineName : "") : ""}</p>
      <p>${refund.bookingReference ? "Booking Ref: " + refund.bookingReference : ""}</p>
      <p>${refund.ticketNumber ? "Ticket: " + refund.ticketNumber : ""}</p>
      <p>${refund.sector ? "Sector: " + refund.sector : ""}</p>
    </div>
  </div>

  <!-- Body -->
  <div class="body">

    <!-- Info strip: 4 cells -->
    <div class="info-strip">
      <div class="info-cell"><div class="lbl">Request Date</div><div class="val">${refund.requestDate || "—"}</div></div>
      <div class="info-cell"><div class="lbl">Release Date</div><div class="val">${refund.refundReleaseDate || "—"}</div></div>
      <div class="info-cell"><div class="lbl">Refund Type</div><div class="val">${(refund.refundType||"Voluntary").charAt(0).toUpperCase()+(refund.refundType||"voluntary").slice(1)}</div></div>
      <div class="info-cell"><div class="lbl">Payment Type</div><div class="val">${refund.paymentType || "BSP"}</div></div>
    </div>

    <!-- Fare breakdown table -->
    <table>
      <thead class="${isCN?"cn-table-head":""}">
        <tr>
          <th style="width:40%;text-align:left">Description</th>
          <th>Original (${refund.currency||"LKR"})</th>
          <th>Used (${refund.currency||"LKR"})</th>
          <th>Refund (${refund.currency||"LKR"})</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><span class="desc-main">Base Fare</span></td>
          <td>${n(refund.originalBaseFare).toFixed(2)}</td>
          <td>${n(refund.usedBaseFare).toFixed(2)}</td>
          <td>${refundBase.toFixed(2)}</td>
        </tr>
        ${origTax.map((t: TaxRow, i: number) => {
          const u = usedTax[i] || { amount: "0" };
          const diff = n(t.amount) - n(u.amount);
          return `<tr><td><span class="desc-main">Tax — ${t.code}</span></td><td>${n(t.amount).toFixed(2)}</td><td>${n(u.amount).toFixed(2)}</td><td>${diff.toFixed(2)}</td></tr>`;
        }).join("")}
        ${[
          ["Cancellation Fee", refund.cancellationFee||0, "", "", ""],
          ["Service Fee", refund.serviceFee||0, "", "", ""],
          ["Other Charges", refund.otherCharges||0, "", "", ""],
          ["Handling & Shipping", refund.handlingShipping||0, "", "", ""],
          ["Less: Service Charge", refund.lessServiceCharge||0, "", "", ""],
          ["Commission", refund.commission||0, "", "", ""],
        ].filter(([,v]) => n(v as any)>0).map(([l,v]) =>
          `<tr style="background:#fff8f8"><td><span class="desc-main">${l}</span><br/><span class="desc-sub">Deduction</span></td><td>—</td><td>—</td><td style="color:#dc2626">−${n(v as any).toFixed(2)}</td></tr>`
        ).join("")}
      </tbody>
    </table>

    <!-- Subtotals -->
    <div class="sub-totals">
      <table>
        <tbody>
          <tr><td>Refund Base Fare</td><td>${(refund.currency||"LKR")} ${refundBase.toFixed(2)}</td></tr>
          <tr><td>Refund Tax</td><td>${(refund.currency||"LKR")} ${refundTax.toFixed(2)}</td></tr>
          <tr class="divider"><td>Total Deductions</td><td style="color:#dc2626">− ${(refund.currency||"LKR")} ${totalDed.toFixed(2)}</td></tr>
          <tr class="total-row divider">
            <td style="font-weight:900;font-size:11pt">TOTAL REFUND</td>
            <td style="font-size:18pt;font-weight:900;color:${isCN?"#C9A84C":"#1a6b6b"}">${(refund.currency||"LKR")} ${totalRefund.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Bottom: payment + sig -->
    <div class="bottom-section">
      <div>
        <div class="payment-block">
          <div class="heading">Payment Method</div>
          <div class="pay-method">${refund.paymentType || "BSP"}</div>
          ${refund.payTo ? `<div class="pay-detail">${refund.payTo}</div>` : ""}
        </div>
        <!-- Logo box -->
        <div class="logo-box" style="${isCN?"border-color:#C9A84C":""}">
          <span style="${isCN?"color:#C9A84C":""}">A</span>
        </div>
        ${refund.remarks ? `<div style="margin-top:12px;max-width:200px"><div style="font-size:7pt;color:#888;text-transform:uppercase;font-weight:700;letter-spacing:0.5px">Remarks</div><div style="font-size:8pt;color:#555;margin-top:3px;line-height:1.5">${refund.remarks}</div></div>` : ""}
      </div>
      <div class="sig-block">
        <div class="sig-line-draw"></div>
        <div class="sig-name">AERONAUT TRAVELS</div>
        <div class="terms-block">
          <div class="terms-title">Terms and Conditions :</div>
          <div class="terms-text">This ${title.toLowerCase()} is issued subject to the terms and conditions of Aeronaut Travels PVT Ltd. For queries call +94 11 234 5678.</div>
        </div>
      </div>
    </div>

  </div><!-- /body -->

  <!-- Footer band -->
  <div class="footer-band ${isCN?"cn-footer":""}">
    <span>AERONAUT TRAVELS PVT LTD &nbsp;·&nbsp; Agent: 0730492 &nbsp;·&nbsp; Sri Lanka</span>
  </div>

</div>
<script>window.onload=()=>setTimeout(()=>window.print(),400);</script>
</body>
</html>`;

  const win = window.open("", "_blank");
  if (!win) return;
  win.document.write(html);
  win.document.close();
}

// ─── TaxBreakdown Component ───────────────────────────────────────────────────
function TaxBreakdown({ label, rows, onChange }: {
  label: string; rows: TaxRow[];
  onChange: (rows: TaxRow[]) => void;
}) {
  const total = rows.reduce((s, r) => s + n(r.amount), 0);
  const addRow = () => onChange([...rows, { code: "", amount: "" }]);
  const removeRow = (i: number) => onChange(rows.filter((_, idx) => idx !== i));
  const updateRow = (i: number, key: keyof TaxRow, val: string) => {
    const next = [...rows]; next[i] = { ...next[i], [key]: val }; onChange(next);
  };
  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <label className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--color-text-muted)" }}>{label}</label>
        <button type="button" onClick={addRow} className="text-xs font-semibold" style={{ color: "var(--color-gold)" }}>+ Add Tax</button>
      </div>
      <div className="flex flex-col gap-2">
        {rows.map((r, i) => (
          <div key={i} className="flex gap-2 items-center">
            <input value={r.code} onChange={e => updateRow(i, "code", e.target.value)}
              placeholder="Code" style={{ width: 64, background: "#F8F9FA", border: "1px solid var(--color-border)", borderRadius: 6, padding: "6px 8px", fontSize: 13, color: "var(--color-text)", fontFamily: "Poppins,sans-serif" }} />
            <input value={r.amount} onChange={e => updateRow(i, "amount", e.target.value)}
              type="number" min="0" step="0.01" placeholder="Amount"
              style={{ flex: 1, background: "#F8F9FA", border: "1px solid var(--color-border)", borderRadius: 6, padding: "6px 8px", fontSize: 13, color: "var(--color-text)", fontFamily: "Poppins,sans-serif" }} />
            <button type="button" onClick={() => removeRow(i)} className="p-1 rounded" style={{ color: "#ef4444" }}><X size={14} /></button>
          </div>
        ))}
      </div>
      <div className="flex justify-between text-xs font-bold mt-2" style={{ color: "var(--color-text-muted)" }}>
        <span>Total {label.split(" ")[0]} Tax:</span>
        <span style={{ color: "var(--color-text)" }}>LKR {total.toFixed(2)}</span>
      </div>
    </div>
  );
}

// ─── RefundForm (3-tab) ───────────────────────────────────────────────────────
function RefundForm({ form, setForm, customers, onCancel, onSubmit, isPending, isEdit }: {
  form: FormType; setForm: React.Dispatch<React.SetStateAction<FormType>>;
  customers: any[]; onCancel: () => void;
  onSubmit: (e: React.FormEvent) => void; isPending: boolean; isEdit: boolean;
}) {
  const [tab, setTab] = useState(0);
  const calc = calcRefund(form);
  const set = (k: keyof FormType) => (e: React.ChangeEvent<any>) =>
    setForm(f => ({ ...f, [k]: e.target.value }));
  const setB = (k: keyof FormType) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm(f => ({ ...f, [k]: e.target.checked }));

  const toggleCoupon = (n: number) => {
    setForm(f => ({
      ...f,
      coupons: f.coupons.includes(n) ? f.coupons.filter(c => c !== n) : [...f.coupons, n]
    }));
  };

  const tabs = ["Basic Info", "Fare & Calculation", "Payment & Refund Type"];

  return (
    <form onSubmit={onSubmit} className="flex flex-col h-full" style={{ minHeight: 0 }}>
      {/* Tabs */}
      <div className="flex gap-1 border-b mb-5" style={{ borderColor: "var(--color-border)" }}>
        {tabs.map((t, i) => (
          <button key={i} type="button" onClick={() => setTab(i)}
            className="px-4 py-2 text-sm font-semibold transition-colors"
            style={{
              borderBottom: tab === i ? "2px solid #0D1B2A" : "2px solid transparent",
              color: tab === i ? "#0D1B2A" : "var(--color-text-muted)",
              background: tab === i ? "#EEF0F4" : "transparent",
              borderRadius: "6px 6px 0 0"
            }}>
            {t}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto" style={{ maxHeight: "65vh" }}>

        {/* ── Tab 0: Basic Info ── */}
        {tab === 0 && (
          <div className="flex flex-col gap-4">
            {/* Customer Info */}
            <div className="rounded-xl p-4" style={{ border: "1px solid var(--color-border)", background: "#fff" }}>
              <h3 className="text-sm font-bold mb-3" style={{ color: "var(--color-gold)" }}>Customer Information</h3>
              <div className="grid grid-cols-2 gap-3">
                <Select label="Customer (Link)" value={form.customerId} onChange={e => {
                  const id = e.target.value;
                  const cust = customers.find((c: any) => String(c.id) === id);
                  setForm(f => ({
                    ...f, customerId: id,
                    customerName: cust?.name ?? f.customerName,
                    email: cust?.email ?? f.email,
                    contactNumber: cust?.phone ?? f.contactNumber,
                    address: cust?.address ?? f.address,
                  }));
                }} options={[{ value: "", label: "— Select Customer —" }, ...customers.map((c: any) => ({ value: String(c.id), label: c.name }))]} />
                <Input label="Customer Name" value={form.customerName} onChange={set("customerName")} placeholder="Full name" />
                <Input label="Contact Number" value={form.contactNumber} onChange={set("contactNumber")} placeholder="+94 77..." />
                <Input label="Email" type="email" value={form.email} onChange={set("email")} placeholder="customer@email.com" />
                <Input label="Address" value={form.address} onChange={set("address")} placeholder="Street, City" />
              </div>
            </div>

            {/* Airline Info */}
            <div className="rounded-xl p-4" style={{ border: "1px solid var(--color-border)", background: "#fff" }}>
              <h3 className="text-sm font-bold mb-3" style={{ color: "var(--color-gold)" }}>Airline Information</h3>
              <div className="grid grid-cols-2 gap-3">
                <Select label="Airline Code" value={form.airlineCode} onChange={set("airlineCode")}
                  options={[{ value: "", label: "Select Airline Code" }, ...AIRLINE_CODES]} />
                <Input label="Booking Reference" value={form.bookingReference} onChange={set("bookingReference")} placeholder="PNR / Booking Ref" />
                <Input label="Airline Name" value={form.airlineName} onChange={set("airlineName")} placeholder="e.g. SRILANKAN AIRLINES LIMITED" />
                <Input label="Airline Reference" value={form.airlineReference} onChange={set("airlineReference")} />
              </div>
            </div>

            {/* Ticket Details */}
            <div className="rounded-xl p-4" style={{ border: "1px solid var(--color-border)", background: "#fff" }}>
              <h3 className="text-sm font-bold mb-3" style={{ color: "var(--color-gold)" }}>Ticket Details</h3>
              <div className="grid grid-cols-3 gap-3">
                <Input label="Ticket Number" value={form.ticketNumber} onChange={set("ticketNumber")} placeholder="e.g. 603-4343434343" />
                <div>
                  <Input label="Sector (CMB-LHR-YYZ)" value={form.sector} onChange={set("sector")} placeholder="CMB-LHR-YYZ" />
                  <p className="text-xs mt-1" style={{ color: "var(--color-text-muted)" }}>3 letters - 3 letters - 3 letters</p>
                </div>
                <Select label="Class of Service" value={form.classOfService} onChange={set("classOfService")} options={CLASS_OPTIONS} />
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wide block mb-1.5" style={{ color: "var(--color-text-muted)" }}>Original Issue Date</label>
                  <input type="date" value={form.originalIssueDate} onChange={set("originalIssueDate")}
                    style={{ width: "100%", background: "#F8F9FA", border: "1px solid var(--color-border)", borderRadius: 8, padding: "8px 12px", fontSize: 14, color: "var(--color-text)", fontFamily: "Poppins,sans-serif" }} />
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wide block mb-1.5" style={{ color: "var(--color-text-muted)" }}>Reissue Date</label>
                  <input type="date" value={form.reissueDate} onChange={set("reissueDate")}
                    style={{ width: "100%", background: "#F8F9FA", border: "1px solid var(--color-border)", borderRadius: 8, padding: "8px 12px", fontSize: 14, color: "var(--color-text)", fontFamily: "Poppins,sans-serif" }} />
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wide block mb-1.5" style={{ color: "var(--color-text-muted)" }}>Refund Request Date</label>
                  <input type="date" value={form.requestDate} onChange={set("requestDate")}
                    style={{ width: "100%", background: "#F8F9FA", border: "1px solid var(--color-border)", borderRadius: 8, padding: "8px 12px", fontSize: 14, color: "var(--color-text)", fontFamily: "Poppins,sans-serif" }} />
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wide block mb-1.5" style={{ color: "var(--color-text-muted)" }}>Refund Release Date</label>
                  <input type="date" value={form.refundReleaseDate} onChange={set("refundReleaseDate")}
                    style={{ width: "100%", background: "#F8F9FA", border: "1px solid var(--color-border)", borderRadius: 8, padding: "8px 12px", fontSize: 14, color: "var(--color-text)", fontFamily: "Poppins,sans-serif" }} />
                </div>
                <Input label="Flight Details" value={form.flightDetails} onChange={set("flightDetails")} placeholder="e.g. UL225 CMB-LHR" />
                <Input label="Waiver Code" value={form.waiverCode} onChange={set("waiverCode")} />
              </div>
              {/* Coupons */}
              <div className="mt-3">
                <label className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--color-text-muted)" }}>Coupons</label>
                <div className="flex gap-3 mt-2">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map(n => (
                    <label key={n} className="flex items-center gap-1 text-sm cursor-pointer" style={{ color: "var(--color-text)" }}>
                      <input type="checkbox" checked={form.coupons.includes(n)} onChange={() => toggleCoupon(n)} />
                      {n}
                    </label>
                  ))}
                </div>
              </div>
              {/* Partial Refund */}
              <label className="flex items-center gap-2 mt-3 text-sm cursor-pointer" style={{ color: "var(--color-text)" }}>
                <input type="checkbox" checked={form.partialRefund} onChange={setB("partialRefund")} />
                Partial Refund
              </label>
              {/* Reason */}
              <div className="mt-3">
                <Textarea label="Refund Reason" value={form.reason} onChange={set("reason")} placeholder="Enter refund reason..." />
              </div>
            </div>
          </div>
        )}

        {/* ── Tab 1: Fare & Calculation ── */}
        {tab === 1 && (
          <div className="flex flex-col gap-4">
            {/* Original & Used Fare */}
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-xl p-4" style={{ border: "1px solid var(--color-border)", background: "#fff" }}>
                <h3 className="text-sm font-bold mb-3" style={{ color: "var(--color-gold)" }}>Original Fare (from Ticket)</h3>
                <Input label="Original Base Fare (LKR)" type="number" min="0" step="0.01"
                  value={form.originalBaseFare} onChange={set("originalBaseFare")} />
                <div className="mt-3">
                  <TaxBreakdown label="Original Tax Breakdown"
                    rows={form.originalTaxBreakdown}
                    onChange={rows => setForm(f => ({ ...f, originalTaxBreakdown: rows }))} />
                </div>
              </div>
              <div className="rounded-xl p-4" style={{ border: "1px solid var(--color-border)", background: "#fff" }}>
                <h3 className="text-sm font-bold mb-3" style={{ color: "var(--color-gold)" }}>Used Amount</h3>
                <Input label="Used Base Fare (LKR)" type="number" min="0" step="0.01"
                  value={form.usedBaseFare} onChange={set("usedBaseFare")} />
                <div className="mt-3">
                  <TaxBreakdown label="Used Tax Breakdown"
                    rows={form.usedTaxBreakdown}
                    onChange={rows => setForm(f => ({ ...f, usedTaxBreakdown: rows }))} />
                </div>
              </div>
            </div>

            {/* Utilization & Document Numbers */}
            <div className="rounded-xl p-4" style={{ border: "1px solid var(--color-border)", background: "#fff" }}>
              <h3 className="text-sm font-bold mb-3" style={{ color: "var(--color-gold)" }}>Utilization & Document Numbers</h3>
              <div className="grid grid-cols-4 gap-3">
                <Select label="Fare Utilization Status" value={form.fareUtilizationStatus} onChange={set("fareUtilizationStatus")} options={UTIL_STATUS} />
                <Input label="EMD NUM" value={form.emdNum} onChange={set("emdNum")} placeholder="e.g. 6081234567890" />
                <Input label="NO SHOW EMD" value={form.noShowEmd} onChange={set("noShowEmd")} placeholder="e.g. 6081234567891" />
                <Input label="RA NUM" value={form.raNum} onChange={set("raNum")} placeholder="e.g. RA12345" />
              </div>
            </div>

            {/* Fees & Charges */}
            <div className="rounded-xl p-4" style={{ border: "1px solid var(--color-border)", background: "#fff" }}>
              <h3 className="text-sm font-bold mb-3" style={{ color: "var(--color-gold)" }}>Fees & Charges (Deductions)</h3>
              <div className="grid grid-cols-4 gap-3">
                <Input label="Cancellation Fee (LKR)" type="number" min="0" step="0.01" value={form.cancellationFee} onChange={set("cancellationFee")} />
                <Input label="Service Fee (LKR)" type="number" min="0" step="0.01" value={form.serviceFee} onChange={set("serviceFee")} />
                <Input label="Other Charges (LKR)" type="number" min="0" step="0.01" value={form.otherCharges} onChange={set("otherCharges")} />
                <Input label="Handling & Shipping (LKR)" type="number" min="0" step="0.01" value={form.handlingShipping} onChange={set("handlingShipping")} />
                <Input label="Less: Service Charge (LKR)" type="number" min="0" step="0.01" value={form.lessServiceCharge} onChange={set("lessServiceCharge")} />
                <Input label="Commission (LKR)" type="number" min="0" step="0.01" value={form.commission} onChange={set("commission")} />
              </div>
            </div>

            {/* Auto-Calculated Summary */}
            <div className="rounded-xl p-4" style={{ background: "#0D1B2A", border: "none" }}>
              <h3 className="text-sm font-bold mb-3 text-white">Refund Calculation (Auto-Calculated)</h3>
              <div className="grid grid-cols-4 gap-3">
                {[
                  { label: "Refund Base Fare", value: fmtLKR(calc.refundBase), sub: "Original − Used" },
                  { label: "Refund Tax", value: fmtLKR(calc.refundTax), sub: "Orig Tax − Used Tax" },
                  { label: "Total Deductions", value: fmtLKR(calc.totalDeductions), sub: "All fees combined", red: true },
                  { label: "TOTAL REFUND (LKR)", value: calc.totalRefund.toFixed(2), sub: "Base + Tax − Fees", gold: true },
                ].map((item, i) => (
                  <div key={i} className="rounded-lg p-3" style={{ background: item.gold ? "#C9A84C" : "rgba(255,255,255,0.08)" }}>
                    <div className="text-xs mb-1" style={{ color: item.gold ? "#fff" : "#aaa" }}>{item.label}</div>
                    <div className="text-lg font-bold" style={{ color: item.gold ? "#fff" : item.red ? "#ef4444" : "#fff" }}>{item.value}</div>
                    <div className="text-xs mt-0.5" style={{ color: item.gold ? "rgba(255,255,255,0.7)" : "#666" }}>{item.sub}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Remarks */}
            <div className="rounded-xl p-4" style={{ border: "1px solid var(--color-border)", background: "#fff" }}>
              <Textarea label="Remarks" value={form.remarks} onChange={set("remarks")} />
            </div>
            <div className="rounded-xl p-4" style={{ border: "1px solid #f9e57a", background: "#fffde7" }}>
              <Textarea label="Internal Remarks (not shown on documents)" value={form.internalRemarks} onChange={set("internalRemarks")} placeholder="Internal use only..." />
            </div>
          </div>
        )}

        {/* ── Tab 2: Payment & Refund Type ── */}
        {tab === 2 && (
          <div className="flex flex-col gap-4">
            {/* Refund Type */}
            <div className="rounded-xl p-4" style={{ border: "1px solid var(--color-border)", background: "#fff" }}>
              <h3 className="text-sm font-bold mb-4" style={{ color: "var(--color-gold)" }}>Refund Type</h3>
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wide block mb-2" style={{ color: "var(--color-text-muted)" }}>Refund Type</label>
                  <div className="flex gap-4">
                    {["voluntary", "involuntary"].map(rt => (
                      <label key={rt} className="flex items-center gap-2 text-sm cursor-pointer capitalize" style={{ color: "var(--color-text)" }}>
                        <input type="radio" name="refundType" value={rt} checked={form.refundType === rt}
                          onChange={() => setForm(f => ({ ...f, refundType: rt }))} />
                        {rt.charAt(0).toUpperCase() + rt.slice(1)}
                      </label>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wide block mb-2" style={{ color: "var(--color-text-muted)" }}>Waive Penalty?</label>
                  <label className="flex items-center gap-2 text-sm cursor-pointer" style={{ color: "var(--color-text)" }}>
                    <input type="checkbox" checked={form.waivePenalty} onChange={setB("waivePenalty")} />
                    Yes, waive cancellation penalty
                  </label>
                </div>
              </div>
            </div>

            {/* Payment Details */}
            <div className="rounded-xl p-4" style={{ border: "1px solid var(--color-border)", background: "#fff" }}>
              <h3 className="text-sm font-bold mb-4" style={{ color: "var(--color-gold)" }}>Payment Details</h3>
              <div className="grid grid-cols-2 gap-6 mb-4">
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wide block mb-2" style={{ color: "var(--color-text-muted)" }}>Payment Type</label>
                  <div className="flex gap-4 flex-wrap">
                    {PAYMENT_TYPES.map(pt => (
                      <label key={pt} className="flex items-center gap-2 text-sm cursor-pointer" style={{ color: "var(--color-text)" }}>
                        <input type="radio" name="paymentType" value={pt} checked={form.paymentType === pt}
                          onChange={() => setForm(f => ({ ...f, paymentType: pt }))} />
                        {pt}
                      </label>
                    ))}
                  </div>
                </div>
                <Input label="Pay To (Other)" value={form.payTo} onChange={set("payTo")} placeholder="Pay to other party..." />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wide block mb-1.5" style={{ color: "var(--color-text-muted)" }}>Refund Release Date</label>
                  <input type="date" value={form.refundReleaseDate} onChange={set("refundReleaseDate")}
                    style={{ width: "100%", background: "#F8F9FA", border: "1px solid var(--color-border)", borderRadius: 8, padding: "8px 12px", fontSize: 14, color: "var(--color-text)", fontFamily: "Poppins,sans-serif" }} />
                </div>
                <Select label="Status" value={form.status} onChange={set("status")} options={STATUSES} />
              </div>
            </div>

            {/* Internal Remarks */}
            <div className="rounded-xl p-4" style={{ border: "1px solid #f9e57a", background: "#fffde7" }}>
              <Textarea label="Internal Remarks (not shown on documents)" value={form.internalRemarks} onChange={set("internalRemarks")} placeholder="Internal remarks (not shown on documents)..." />
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="flex justify-between items-center pt-4 mt-4" style={{ borderTop: "1px solid var(--color-border)" }}>
        <div className="flex gap-2">
          {tab > 0 && (
            <Button type="button" variant="ghost" onClick={() => setTab(t => t - 1)}>
              <ChevronLeft size={14} /> Back
            </Button>
          )}
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
          {tab < 2 ? (
            <Button type="button" onClick={() => setTab(t => t + 1)}>
              Next →
            </Button>
          ) : (
            <Button type="submit" loading={isPending}>
              <Save size={14} /> {isEdit ? "Save Changes" : "Create Refund"}
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function RefundsPage() {
  const qc = useQueryClient();
  const [view, setView] = useState<"list" | "form">("list");
  const [editing, setEditing] = useState<any | null>(null);
  const [form, setForm] = useState<FormType>(EMPTY_FORM());
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["refunds"],
    queryFn: async () => (await api.refunds.$get()).json(),
  });
  const { data: custData } = useQuery({
    queryKey: ["customers"],
    queryFn: async () => (await api.customers.$get()).json(),
  });
  const customers = (custData as any)?.customers ?? [];

  const create = useMutation({
    mutationFn: async (body: any) => (await api.refunds.$post({ json: body })).json(),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["refunds"] }); setView("list"); },
  });
  const update = useMutation({
    mutationFn: async ({ id, body }: { id: number; body: any }) =>
      (await api.refunds[":id"].$put({ param: { id: String(id) }, json: body })).json(),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["refunds"] }); qc.invalidateQueries({ queryKey: ["sales-ledger"] }); setView("list"); },
  });
  const remove = useMutation({
    mutationFn: async (id: number) => (await api.refunds[":id"].$delete({ param: { id: String(id) } })).json(),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["refunds"] }),
  });

  const refunds: any[] = (data as any)?.refunds ?? [];

  const filtered = useMemo(() => refunds.filter(r => {
    const q = search.toLowerCase();
    const matchSearch = !q || r.refundNumber?.toLowerCase().includes(q) ||
      r.customerName?.toLowerCase().includes(q) || r.ticketNumber?.toLowerCase().includes(q) ||
      r.bookingReference?.toLowerCase().includes(q);
    const matchStatus = !filterStatus || r.status === filterStatus;
    return matchSearch && matchStatus;
  }), [refunds, search, filterStatus]);

  // Stats
  const stats = useMemo(() => {
    const total = refunds.length;
    const pending = refunds.filter(r => r.status === "pending").length;
    const processed = refunds.filter(r => r.status === "processed").length;
    const totalAmt = refunds.filter(r => r.status !== "rejected").reduce((s, r) => s + (r.amount || 0), 0);
    return { total, pending, processed, totalAmt };
  }, [refunds]);

  const openCreate = () => { setForm(EMPTY_FORM()); setEditing(null); setView("form"); };
  const openEdit = (r: any) => { setForm(parseRefund(r)); setEditing(r); setView("form"); };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const calc = calcRefund(form);
    const body = {
      ...form,
      customerId: parseInt(form.customerId) || 0,
      invoiceId: form.invoiceId ? parseInt(form.invoiceId) : undefined,
      originalBaseFare: n(form.originalBaseFare),
      usedBaseFare: n(form.usedBaseFare),
      cancellationFee: n(form.cancellationFee),
      serviceFee: n(form.serviceFee),
      otherCharges: n(form.otherCharges),
      handlingShipping: n(form.handlingShipping),
      lessServiceCharge: n(form.lessServiceCharge),
      commission: n(form.commission),
      amount: calc.totalRefund,
    };
    if (editing) update.mutate({ id: editing.id, body });
    else create.mutate(body);
  };

  const statusColor: Record<string, string> = {
    pending: "#f59e0b", approved: "#10b981", rejected: "#ef4444", processed: "#3b82f6"
  };

  // ── Form View ──
  if (view === "form") {
    return (
      <Layout>
        <div className="p-6 max-w-5xl mx-auto">
          {/* Header */}
          <div className="flex items-center justify-between mb-5">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <button onClick={() => setView("list")} className="p-1 rounded hover:bg-gray-100">
                  <ChevronLeft size={18} style={{ color: "var(--color-text-muted)" }} />
                </button>
                <h1 className="text-xl font-bold" style={{ color: "var(--color-text)" }}>
                  {editing ? `Edit Refund — ${editing.refundNumber}` : "New Refund Request"}
                </h1>
              </div>
              <p className="text-xs ml-7" style={{ color: "var(--color-text-muted)" }}>
                Aeronaut Travels PVT Ltd · Agent: 0730492
              </p>
            </div>
            <div className="flex gap-2">
              {editing && (
                <>
                  <button onClick={() => printDocument(editing, "refund_note")}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold"
                    style={{ background: "#0D1B2A", color: "#fff" }}>
                    <Printer size={14} /> Refund Note
                  </button>
                  <button onClick={() => printDocument(editing, "credit_note")}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold"
                    style={{ background: "#C9A84C", color: "#fff" }}>
                    <CreditCard size={14} /> Credit Note
                  </button>
                </>
              )}
              <Button onClick={() => handleSubmit({ preventDefault: () => {} } as any)} loading={create.isPending || update.isPending}>
                <Save size={14} /> Save Refund
              </Button>
            </div>
          </div>

          <div className="rounded-2xl p-6" style={{ background: "#fff", border: "1px solid var(--color-border)", boxShadow: "0 2px 12px rgba(0,0,0,0.06)" }}>
            <RefundForm
              form={form} setForm={setForm} customers={customers}
              onCancel={() => setView("list")}
              onSubmit={handleSubmit}
              isPending={create.isPending || update.isPending}
              isEdit={!!editing}
            />
          </div>
        </div>
      </Layout>
    );
  }

  // ── List View ──
  return (
    <Layout>
      <div className="p-6 max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <RotateCcw size={20} style={{ color: "var(--color-gold)" }} />
            <h1 className="text-xl font-bold" style={{ color: "var(--color-text)" }}>Refund Requests</h1>
          </div>
          <div className="flex gap-2">
            <button onClick={() => exportExcel(refunds)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold"
              style={{ background: "#166534", color: "#fff" }}>
              <Download size={14} /> Export Excel
            </button>
            <Button onClick={openCreate} size="sm"><Plus size={14} /> New Refund</Button>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-4 gap-4 mb-5">
          {[
            { label: "Total Requests", value: stats.total, color: "#3b82f6", bg: "#eff6ff" },
            { label: "Pending", value: stats.pending, color: "#f59e0b", bg: "#fffbeb" },
            { label: "Processed", value: stats.processed, color: "#10b981", bg: "#f0fdf4" },
            { label: "Total Refund Value", value: `LKR ${stats.totalAmt.toLocaleString()}`, color: "#C9A84C", bg: "#fffbf0", big: true },
          ].map((s, i) => (
            <div key={i} className="rounded-xl p-4" style={{ background: "#fff", border: "1px solid var(--color-border)", boxShadow: "0 1px 4px rgba(0,0,0,0.05)" }}>
              <div className="text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: "var(--color-text-muted)" }}>{s.label}</div>
              <div className="text-2xl font-bold" style={{ color: s.color }}>{s.value}</div>
            </div>
          ))}
        </div>

        {/* Filters */}
        <div className="flex gap-3 mb-4">
          <div className="relative flex-1 max-w-xs">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--color-text-muted)" }} />
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search by ref, customer, ticket..."
              style={{ width: "100%", paddingLeft: 32, background: "#F8F9FA", border: "1px solid var(--color-border)", borderRadius: 8, padding: "8px 12px 8px 32px", fontSize: 13, color: "var(--color-text)", fontFamily: "Poppins,sans-serif" }} />
          </div>
          <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
            style={{ background: "#F8F9FA", border: "1px solid var(--color-border)", borderRadius: 8, padding: "8px 12px", fontSize: 13, color: "var(--color-text)", fontFamily: "Poppins,sans-serif" }}>
            <option value="">All Statuses</option>
            {STATUSES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>

        {/* Table */}
        <div className="rounded-xl overflow-hidden" style={{ border: "1px solid var(--color-border)", boxShadow: "0 1px 4px rgba(0,0,0,0.04)" }}>
          <table className="w-full text-sm">
            <thead>
              <tr style={{ background: "#F4F6F9" }}>
                {["Ref #", "Customer", "Ticket #", "Sector", "Airline", "Booking Ref", "Total Refund", "Payment", "Status", "Date", "Actions"].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-wide"
                    style={{ color: "var(--color-text-muted)", borderBottom: "1px solid var(--color-border)" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isLoading ? [...Array(4)].map((_, i) => (
                <tr key={i}><td colSpan={11} className="px-4 py-3"><div className="h-4 rounded animate-pulse" style={{ background: "#F4F6F9" }} /></td></tr>
              )) : filtered.length === 0 ? (
                <tr><td colSpan={11} className="text-center py-16 text-sm" style={{ color: "var(--color-text-muted)" }}>
                  No refund requests found
                </td></tr>
              ) : filtered.map((r, i) => {
                let origTax = 0, usedTax = 0;
                try { origTax = (JSON.parse(r.originalTaxBreakdown || "[]") || []).reduce((s: number, x: any) => s + parseFloat(x.amount || 0), 0); } catch {}
                try { usedTax = (JSON.parse(r.usedTaxBreakdown || "[]") || []).reduce((s: number, x: any) => s + parseFloat(x.amount || 0), 0); } catch {}
                const refBase = (r.originalBaseFare || 0) - (r.usedBaseFare || 0);
                const refTax = origTax - usedTax;
                const ded = (r.cancellationFee || 0) + (r.serviceFee || 0) + (r.otherCharges || 0) + (r.handlingShipping || 0) + (r.lessServiceCharge || 0) + (r.commission || 0);
                const total = refBase + refTax - ded;

                return (
                  <tr key={r.id} style={{ background: i % 2 === 0 ? "#fff" : "#FAFBFC", borderBottom: "1px solid var(--color-border)" }}>
                    <td className="px-4 py-3 font-mono text-xs font-semibold" style={{ color: "var(--color-gold)" }}>{r.refundNumber}</td>
                    <td className="px-4 py-3 font-medium" style={{ color: "var(--color-text)" }}>{r.customerName || `#${r.customerId}`}</td>
                    <td className="px-4 py-3 text-xs font-mono" style={{ color: "var(--color-text-muted)" }}>{r.ticketNumber || "—"}</td>
                    <td className="px-4 py-3 text-xs font-semibold" style={{ color: "var(--color-text)" }}>{r.sector || "—"}</td>
                    <td className="px-4 py-3 text-xs" style={{ color: "var(--color-text-muted)" }}>{r.airlineCode || "—"}</td>
                    <td className="px-4 py-3 text-xs font-mono" style={{ color: "var(--color-text-muted)" }}>{r.bookingReference || "—"}</td>
                    <td className="px-4 py-3 font-semibold text-sm" style={{ color: "#0D1B2A" }}>
                      {(r.currency || "LKR")} {total.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="px-4 py-3 text-xs" style={{ color: "var(--color-text-muted)" }}>{r.paymentType || "BSP"}</td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-full text-xs font-semibold capitalize"
                        style={{ background: (statusColor[r.status] || "#888") + "22", color: statusColor[r.status] || "#888" }}>
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs" style={{ color: "var(--color-text-muted)" }}>{r.requestDate}</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1">
                        <button onClick={() => openEdit(r)} title="Edit"
                          className="p-1.5 rounded hover:bg-blue-50" style={{ color: "#3b82f6" }}><Pencil size={13} /></button>
                        <button onClick={() => printDocument(r, "refund_note")} title="Print Refund Note"
                          className="p-1.5 rounded hover:bg-gray-100" style={{ color: "#0D1B2A" }}><FileText size={13} /></button>
                        <button onClick={() => printDocument(r, "credit_note")} title="Print Credit Note"
                          className="p-1.5 rounded hover:bg-yellow-50" style={{ color: "#C9A84C" }}><CreditCard size={13} /></button>
                        <button onClick={() => remove.mutate(r.id)} title="Delete"
                          className="p-1.5 rounded hover:bg-red-50" style={{ color: "#ef4444" }}><Trash2 size={13} /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </Layout>
  );
}
