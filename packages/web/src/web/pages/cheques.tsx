import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { Layout } from "../components/layout";
import { Modal } from "../components/ui/modal";
import { Input, Select, Textarea } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { Plus, Pencil, Trash2, CreditCard, Bell, Download, Upload } from "lucide-react";

// ─── Constants ───────────────────────────────────────────────────────────────
const BANKS = [
  "BOC (Bank of Ceylon)",
  "NSB (National Savings Bank)",
  "NTB (Nations Trust Bank)",
  "Sampath Bank",
  "HNB (Hatton National Bank)",
  "Commercial Bank",
  "DFCC Bank",
  "Seylan Bank",
  "Pan Asia Bank",
  "Union Bank",
  "SCB (Standard Chartered)",
  "HSBC",
  "Citi Bank",
  "Other",
].map(b => ({ value: b, label: b }));

const STATUSES = [
  { value: "pending", label: "Pending" },
  { value: "deposited", label: "Deposited" },
  { value: "bounced", label: "Bounced" },
  { value: "cancelled", label: "Cancelled" },
];

const PAY_FOR_OPTIONS = ["Air Ticket", "Visa", "Hotel", "Tour", "Other"];

const PAYER_TYPES = [
  { value: "personal", label: "Personal" },
  { value: "company", label: "Company" },
  { value: "other", label: "Other" },
];

const EMPTY = (): any => ({
  chequeNumber: "",
  chequeCollectedDate: "",
  chequeDepositDate: "",
  bank: "",
  bankCode: "",
  bankBranchCode: "",
  accountName: "",
  amount: "",
  amountInWords: "",
  currency: "LKR",
  payerType: "personal",
  chequePayFor: [] as string[],
  status: "pending",
  bearerName: "",
  bearerContact: "",
  bearerEmail: "",
  bearerAddress: "",
  otherContactDetail: "",
  ticketNumber: "",
  invoiceDetail1: "",
  invoiceDetail2: "",
  invoiceDetail3: "",
  invoiceDetail4: "",
  notes: "",
  autoReminder: true,
});

// ─── Amount in Words ─────────────────────────────────────────────────────────
function numberToWords(num: number): string {
  if (!num || isNaN(num)) return "";
  const ones = ["","One","Two","Three","Four","Five","Six","Seven","Eight","Nine",
    "Ten","Eleven","Twelve","Thirteen","Fourteen","Fifteen","Sixteen","Seventeen","Eighteen","Nineteen"];
  const tens = ["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"];
  function convert(n: number): string {
    if (n < 20) return ones[n];
    if (n < 100) return tens[Math.floor(n/10)] + (n%10 ? " " + ones[n%10] : "");
    if (n < 1000) return ones[Math.floor(n/100)] + " Hundred" + (n%100 ? " " + convert(n%100) : "");
    if (n < 100000) return convert(Math.floor(n/1000)) + " Thousand" + (n%1000 ? " " + convert(n%1000) : "");
    if (n < 10000000) return convert(Math.floor(n/100000)) + " Lakh" + (n%100000 ? " " + convert(n%100000) : "");
    return convert(Math.floor(n/10000000)) + " Crore" + (n%10000000 ? " " + convert(n%10000000) : "");
  }
  const [intPart, decPart] = String(num).split(".");
  let result = convert(parseInt(intPart)) + " Rupees";
  if (decPart && parseInt(decPart) > 0) {
    result += " and " + convert(parseInt(decPart.padEnd(2,"0").slice(0,2))) + " Cents";
  }
  return result + " Only";
}

// ─── Excel Export ─────────────────────────────────────────────────────────────
function exportToExcel(cheques: any[]) {
  // Build CSV (can be opened in Excel)
  const headers = [
    "ID","Cheque #","Collected Date","Deposit Date","Bank","Bank Code","Branch Code",
    "Account Name","Amount","Currency","Amount in Words","Payer Type","Pay For",
    "Status","Bearer Name","Contact","Email","Address","Ticket #",
    "Invoice Detail 1","Invoice Detail 2","Invoice Detail 3","Invoice Detail 4","Notes","Created At"
  ];
  const rows = cheques.map(c => [
    c.id, c.chequeNumber, c.chequeCollectedDate||"", c.chequeDepositDate||c.depositDate||"",
    c.bank, c.bankCode||"", c.bankBranchCode||"", c.accountName||"",
    c.amount, c.currency, c.amountInWords||"",
    c.payerType||"", Array.isArray(c.chequePayFor) ? c.chequePayFor.join(", ") : "",
    c.status, c.bearerName||"", c.bearerContact||"", c.bearerEmail||"", c.bearerAddress||"",
    c.ticketNumber||"", c.invoiceDetail1||"", c.invoiceDetail2||"",
    c.invoiceDetail3||"", c.invoiceDetail4||"", c.notes||"",
    c.createdAt ? new Date(c.createdAt).toLocaleDateString() : ""
  ]);

  const csvContent = [headers, ...rows]
    .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\n");

  const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `cheque-deposit-reminders-${new Date().toISOString().split("T")[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function ChequesPage() {
  const qc = useQueryClient();
  const [modal, setModal] = useState<{ open: boolean; editing: any | null }>({ open: false, editing: null });
  const [form, setForm] = useState<any>(EMPTY());

  const { data, isLoading } = useQuery({
    queryKey: ["cheques"],
    queryFn: async () => (await api["cheque-reminders"].$get()).json(),
  });
  const { data: dueData } = useQuery({
    queryKey: ["cheques-due"],
    queryFn: async () => (await api["cheque-reminders"].due.$get()).json(),
  });

  const create = useMutation({
    mutationFn: async (body: any) => (await api["cheque-reminders"].$post({ json: body })).json(),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["cheques"] }); qc.invalidateQueries({ queryKey: ["cheques-due"] }); closeModal(); },
  });
  const update = useMutation({
    mutationFn: async ({ id, body }: { id: number; body: any }) =>
      (await api["cheque-reminders"][":id"].$put({ param: { id: String(id) }, json: body })).json(),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["cheques"] }); qc.invalidateQueries({ queryKey: ["cheques-due"] }); closeModal(); },
  });
  const remove = useMutation({
    mutationFn: async (id: number) => (await api["cheque-reminders"][":id"].$delete({ param: { id: String(id) } })).json(),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["cheques"] }); qc.invalidateQueries({ queryKey: ["cheques-due"] }); },
  });

  const openCreate = () => { setForm(EMPTY()); setModal({ open: true, editing: null }); };
  const openEdit = (c: any) => {
    setForm({
      chequeNumber: c.chequeNumber || "",
      chequeCollectedDate: c.chequeCollectedDate || "",
      chequeDepositDate: c.chequeDepositDate || c.depositDate || "",
      bank: c.bank || "",
      bankCode: c.bankCode || "",
      bankBranchCode: c.bankBranchCode || "",
      accountName: c.accountName || "",
      amount: String(c.amount || ""),
      amountInWords: c.amountInWords || "",
      currency: c.currency || "LKR",
      payerType: c.payerType || "personal",
      chequePayFor: Array.isArray(c.chequePayFor) ? c.chequePayFor : [],
      status: c.status || "pending",
      bearerName: c.bearerName || "",
      bearerContact: c.bearerContact || "",
      bearerEmail: c.bearerEmail || "",
      bearerAddress: c.bearerAddress || "",
      otherContactDetail: c.otherContactDetail || "",
      ticketNumber: c.ticketNumber || "",
      invoiceDetail1: c.invoiceDetail1 || "",
      invoiceDetail2: c.invoiceDetail2 || "",
      invoiceDetail3: c.invoiceDetail3 || "",
      invoiceDetail4: c.invoiceDetail4 || "",
      notes: c.notes || "",
      autoReminder: c.autoReminder !== false,
    });
    setModal({ open: true, editing: c });
  };
  const closeModal = () => setModal({ open: false, editing: null });

  const set = (k: string) => (e: React.ChangeEvent<any>) => {
    const val = e.target.value;
    setForm((f: any) => {
      const updated = { ...f, [k]: val };
      if (k === "amount") {
        const num = parseFloat(val) || 0;
        updated.amountInWords = numberToWords(num);
      }
      return updated;
    });
  };

  const togglePayFor = (opt: string) => {
    setForm((f: any) => ({
      ...f,
      chequePayFor: f.chequePayFor.includes(opt)
        ? f.chequePayFor.filter((x: string) => x !== opt)
        : [...f.chequePayFor, opt],
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const body = { ...form, amount: parseFloat(form.amount) || 0 };
    modal.editing ? update.mutate({ id: modal.editing.id, body }) : create.mutate(body);
  };

  const cheques = (data as any)?.cheques ?? [];
  const due = (dueData as any)?.cheques ?? [];

  const todayLabel = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "2-digit" });

  return (
    <Layout>
      <div className="p-6 max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <CreditCard size={20} style={{ color: "var(--color-gold)" }} />
            <h1 className="text-xl font-bold" style={{ color: "var(--color-text)" }}>Cheque Deposit Reminders</h1>
            <span className="text-xs px-2 py-0.5 rounded-full ml-1" style={{ background: "rgba(255,255,255,0.08)", color: "var(--color-text-muted)" }}>
              Bank Cheque Deposit Tracker
            </span>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => exportToExcel(cheques)}>
              <Download size={14} /> Export Excel
            </Button>
            <Button onClick={openCreate} size="sm">
              <Plus size={14} /> Save Reminder
            </Button>
          </div>
        </div>

        {/* Due Alert */}
        {due.length > 0 && (
          <div className="mb-6 p-4 rounded-xl flex items-start gap-3" style={{ background: "rgba(245,158,11,0.08)", border: "1px solid rgba(245,158,11,0.25)" }}>
            <Bell size={18} style={{ color: "var(--color-warning)", flexShrink: 0, marginTop: "2px" }} />
            <div>
              <div className="text-sm font-semibold mb-1" style={{ color: "var(--color-warning)" }}>
                ⚠ {due.length} cheque{due.length > 1 ? "s" : ""} due for deposit
              </div>
              <div className="flex flex-wrap gap-2">
                {due.map((c: any) => (
                  <span key={c.id} className="text-xs px-2 py-0.5 rounded-full" style={{ background: "rgba(245,158,11,0.15)", color: "var(--color-warning)" }}>
                    {c.chequeNumber} · {c.bearerName || c.payee}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Table */}
        <div className="rounded-xl overflow-hidden" style={{ border: "1px solid var(--color-border)" }}>
          <table className="w-full text-sm">
            <thead>
              <tr style={{ background: "var(--color-surface-2)" }}>
                {["Cheque #","Bank","Bearer","Amount","Pay For","Collect Date","Deposit Date","Status","Actions"].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--color-gold)", borderBottom: "1px solid var(--color-border)" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isLoading
                ? [...Array(3)].map((_, i) => (
                    <tr key={i}><td colSpan={9} className="px-4 py-3"><div className="h-4 rounded animate-pulse" style={{ background: "var(--color-surface-2)" }} /></td></tr>
                  ))
                : cheques.length === 0
                  ? <tr><td colSpan={9} className="text-center py-12 text-sm" style={{ color: "var(--color-text-muted)" }}>No cheques added</td></tr>
                  : cheques.map((c: any, i: number) => (
                      <tr key={c.id} style={{ background: i % 2 === 0 ? "var(--color-surface)" : "var(--color-navy-light)", borderBottom: "1px solid var(--color-border)" }}>
                        <td className="px-4 py-3 font-mono text-xs" style={{ color: "var(--color-gold)" }}>{c.chequeNumber}</td>
                        <td className="px-4 py-3 text-xs" style={{ color: "var(--color-text-muted)" }}>
                          <div>{c.bank}</div>
                          {c.bankCode && <div className="text-xs opacity-60">{c.bankCode}{c.bankBranchCode ? ` / ${c.bankBranchCode}` : ""}</div>}
                        </td>
                        <td className="px-4 py-3 font-medium" style={{ color: "var(--color-text)" }}>
                          <div>{c.bearerName || c.payee || "—"}</div>
                          {c.accountName && <div className="text-xs opacity-60">A/C: {c.accountName}</div>}
                        </td>
                        <td className="px-4 py-3 font-semibold" style={{ color: "var(--color-text)" }}>
                          {c.currency} {Number(c.amount).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {(Array.isArray(c.chequePayFor) ? c.chequePayFor : []).map((f: string) => (
                              <span key={f} className="text-xs px-1.5 py-0.5 rounded" style={{ background: "rgba(201,168,76,0.15)", color: "var(--color-gold)" }}>{f}</span>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs" style={{ color: "var(--color-text-muted)" }}>{c.chequeCollectedDate || "—"}</td>
                        <td className="px-4 py-3 text-xs" style={{ color: "var(--color-text-muted)" }}>{c.chequeDepositDate || c.depositDate || "—"}</td>
                        <td className="px-4 py-3"><Badge status={c.status} /></td>
                        <td className="px-4 py-3">
                          <div className="flex gap-2">
                            <button onClick={() => openEdit(c)} className="p-1.5 rounded hover:bg-white/10" style={{ color: "var(--color-gold)" }}><Pencil size={14} /></button>
                            <button onClick={() => remove.mutate(c.id)} className="p-1.5 rounded hover:bg-white/10" style={{ color: "var(--color-danger)" }}><Trash2 size={14} /></button>
                          </div>
                        </td>
                      </tr>
                    ))
              }
            </tbody>
          </table>
        </div>

        {/* Modal */}
        <Modal open={modal.open} onClose={closeModal} title={modal.editing ? "Edit Cheque Reminder" : "New Cheque Deposit Reminder"} size="xl">
          <form onSubmit={handleSubmit} className="flex flex-col gap-6">

            {/* Section: Cheque Information */}
            <div>
              <div className="text-sm font-bold mb-3 pb-1" style={{ color: "var(--color-gold)", borderBottom: "1px solid var(--color-border)" }}>
                Cheque Information
              </div>
              <div className="grid grid-cols-3 gap-3">
                <Input
                  label={`Date (${todayLabel})`}
                  type="date"
                  value={form.chequeCollectedDate || new Date().toISOString().split("T")[0]}
                  placeholder={`e.g. ${todayLabel}`}
                  onChange={set("chequeCollectedDate")}
                />
                <Input label="Cheque Collected Date" type="date" value={form.chequeCollectedDate} onChange={set("chequeCollectedDate")} placeholder="e.g. 15th May 26" />
                <Input label="Cheque Deposit Date" type="date" value={form.chequeDepositDate} onChange={set("chequeDepositDate")} placeholder="e.g. 25th May 26" />
                <Input label="Cheque Number" required value={form.chequeNumber} onChange={set("chequeNumber")} placeholder="e.g. 4323232" />
                <Select label="Bank Name" required value={form.bank} onChange={set("bank")} options={[{ value: "", label: "Select Bank" }, ...BANKS]} />
                <Input label="C/o (Account Name)" value={form.accountName} onChange={set("accountName")} placeholder="e.g. Noor Mohamed" />
                <Input label="Bank Code" value={form.bankCode} onChange={set("bankCode")} placeholder="e.g. 7128" />
                <Input label="Bank Branch Code" value={form.bankBranchCode} onChange={set("bankBranchCode")} placeholder="e.g. 001" />
              </div>

              <div className="grid grid-cols-2 gap-3 mt-3">
                <Input label="Amount (LKR)" type="number" min="0" step="0.01" required value={form.amount} onChange={set("amount")} placeholder="229000.00" />
                <Input label="Amount in Words (Auto)" value={form.amountInWords} readOnly placeholder="Auto-generated from amount" style={{ background: "rgba(255,255,255,0.04)", cursor: "default" }} />
              </div>

              {/* Payer Type */}
              <div className="grid grid-cols-2 gap-6 mt-3">
                <div>
                  <div className="text-xs font-semibold mb-2" style={{ color: "var(--color-text-muted)" }}>Payer Type</div>
                  <div className="flex gap-4">
                    {PAYER_TYPES.map(pt => (
                      <label key={pt.value} className="flex items-center gap-1.5 text-sm cursor-pointer" style={{ color: "var(--color-text)" }}>
                        <input
                          type="radio"
                          name="payerType"
                          value={pt.value}
                          checked={form.payerType === pt.value}
                          onChange={set("payerType")}
                          style={{ accentColor: "var(--color-gold)" }}
                        />
                        {pt.label}
                      </label>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold mb-2" style={{ color: "var(--color-text-muted)" }}>Cheque Pay For</div>
                  <div className="flex flex-wrap gap-3">
                    {PAY_FOR_OPTIONS.map(opt => (
                      <label key={opt} className="flex items-center gap-1.5 text-sm cursor-pointer" style={{ color: "var(--color-text)" }}>
                        <input
                          type="checkbox"
                          checked={form.chequePayFor.includes(opt)}
                          onChange={() => togglePayFor(opt)}
                          style={{ accentColor: "var(--color-gold)" }}
                        />
                        {opt}
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              {/* Status */}
              <div className="mt-3 w-48">
                <Select label="Status" value={form.status} onChange={set("status")} options={STATUSES} />
              </div>
            </div>

            {/* Section: Bearer Contact Details */}
            <div>
              <div className="text-sm font-bold mb-3 pb-1" style={{ color: "var(--color-gold)", borderBottom: "1px solid var(--color-border)" }}>
                Bearer Contact Details
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input label="Bearer Name" value={form.bearerName} onChange={set("bearerName")} placeholder="Full Name" />
                <Input label="Contact Number" value={form.bearerContact} onChange={set("bearerContact")} placeholder="+94xxxxxxxxx" />
                <Input label="Email" type="email" value={form.bearerEmail} onChange={set("bearerEmail")} placeholder="email@example.com" />
                <Input label="Address" value={form.bearerAddress} onChange={set("bearerAddress")} placeholder="Address" />
              </div>
              <div className="mt-3">
                <Input label="Other Contact Detail" value={form.otherContactDetail} onChange={set("otherContactDetail")} placeholder="Additional contact information" />
              </div>
            </div>

            {/* Section: Other Invoice Details */}
            <div>
              <div className="text-sm font-bold mb-3 pb-1" style={{ color: "var(--color-gold)", borderBottom: "1px solid var(--color-border)" }}>
                Other Invoice Details
              </div>
              <div className="grid grid-cols-3 gap-3">
                <Input label="Ticket Number" value={form.ticketNumber} onChange={set("ticketNumber")} placeholder="Ticket Number" />
                <Input label="Invoice Detail 1" value={form.invoiceDetail1} onChange={set("invoiceDetail1")} placeholder="Invoice field 1" />
                <Input label="Invoice Detail 2" value={form.invoiceDetail2} onChange={set("invoiceDetail2")} placeholder="Invoice field 2" />
                <Input label="Invoice Detail 3" value={form.invoiceDetail3} onChange={set("invoiceDetail3")} placeholder="Invoice field 3" />
                <Input label="Invoice Detail 4" value={form.invoiceDetail4} onChange={set("invoiceDetail4")} placeholder="Invoice field 4" />
              </div>
            </div>

            {/* Section: File Attachments */}
            <div>
              <div className="text-sm font-bold mb-3 pb-1" style={{ color: "var(--color-gold)", borderBottom: "1px solid var(--color-border)" }}>
                File Attachments
              </div>
              <div className="grid grid-cols-4 gap-3">
                {["1. Cheque Copy", "2. Invoice", "3. Ticket Copy", "4. Other Files"].map((label, i) => (
                  <div key={i} className="flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed py-4 px-2 cursor-pointer hover:opacity-80 transition-opacity"
                    style={{ borderColor: "var(--color-border)", background: "var(--color-surface-2)" }}>
                    <Upload size={18} style={{ color: "var(--color-text-muted)" }} />
                    <div className="text-xs text-center" style={{ color: "var(--color-text-muted)" }}>{label}</div>
                    <div className="text-xs opacity-50" style={{ color: "var(--color-text-muted)" }}>Click to upload (JPG/PNG/PDF)</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Section: Remarks */}
            <div>
              <div className="text-sm font-bold mb-3 pb-1" style={{ color: "var(--color-gold)", borderBottom: "1px solid var(--color-border)" }}>
                Remarks
              </div>
              <Textarea label="" value={form.notes} onChange={set("notes")} placeholder="Additional remarks..." rows={3} />
            </div>

            {/* Auto reminder toggle */}
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                id="autoReminder"
                checked={form.autoReminder}
                onChange={e => setForm((f: any) => ({ ...f, autoReminder: e.target.checked }))}
                className="w-4 h-4 rounded"
                style={{ accentColor: "var(--color-gold)" }}
              />
              <label htmlFor="autoReminder" className="text-sm" style={{ color: "var(--color-text)" }}>
                Auto reminder by due date
              </label>
            </div>

            {/* Buttons */}
            <div className="flex gap-3 justify-end pt-2 border-t" style={{ borderColor: "var(--color-border)" }}>
              <Button type="button" variant="ghost" onClick={closeModal}>Cancel</Button>
              <Button type="submit" loading={create.isPending || update.isPending}>
                {modal.editing ? "Save Changes" : "Save Reminder"}
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </Layout>
  );
}
