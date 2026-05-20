import { useState, useEffect, useCallback } from "react";
import { getToken } from "../lib/auth";
import { Layout } from "../components/layout";

// ── Types ─────────────────────────────────────────────────────────────────────
interface LedgerRow {
  id: number;
  poId: number | null;
  invoiceId: number | null;
  customerId: number | null;
  transactionDate: string;
  gds: string | null;
  airline: string | null;
  invoiceNumber: string | null;
  ticketNumber: string | null;
  passengerName: string | null;
  sector: string | null;
  fare: number;
  commissionPct: number;
  commission: number;
  netFare: number;
  tax: number;
  cost: number;
  markup: number;
  invAmt: number;
  currency: string;
}

interface Customer {
  id: number;
  name: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function formatDate(d: string) {
  if (!d) return "—";
  const date = new Date(d);
  if (isNaN(date.getTime())) return d;
  const months = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
  const yr = String(date.getFullYear()).slice(-2);
  return `${String(date.getDate()).padStart(2,"0")}${months[date.getMonth()]}${yr}`;
}

function fmtNum(n: number) {
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const NUM_COLS = ["fare","commissionPct","commission","netFare","tax","cost","markup","invAmt"] as const;

function calcSubtotals(rows: LedgerRow[]) {
  return rows.reduce((acc, r) => {
    for (const col of NUM_COLS) {
      acc[col] = (acc[col] || 0) + r[col];
    }
    return acc;
  }, {} as Record<string, number>);
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function SalesLedger() {
  const [rows, setRows] = useState<LedgerRow[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterDate, setFilterDate] = useState("");
  const [filterCustomer, setFilterCustomer] = useState("");
  const [filterAirline, setFilterAirline] = useState("");

  const fetchData = useCallback(async () => {
    setLoading(true);
    const token = getToken();
    const headers = { Authorization: `Bearer ${token}` };
    const [ledgerRes, custRes] = await Promise.all([
      fetch("/api/sales-ledger", { headers }),
      fetch("/api/customers", { headers }),
    ]);
    const ledgerData = await ledgerRes.json();
    const custData = await custRes.json();
    setRows(ledgerData.entries || []);
    setCustomers(custData.customers || []);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Customer name lookup
  const custMap = Object.fromEntries(customers.map(c => [c.id, c.name]));

  // Filter
  let filtered = rows;
  if (filterDate) filtered = filtered.filter(r => r.transactionDate?.includes(filterDate));
  if (filterCustomer) filtered = filtered.filter(r =>
    (custMap[r.customerId ?? -1] || "").toLowerCase().includes(filterCustomer.toLowerCase())
  );
  if (filterAirline) filtered = filtered.filter(r =>
    (r.airline || "").toLowerCase().includes(filterAirline.toLowerCase())
  );

  // Group by date
  const byDate = new Map<string, LedgerRow[]>();
  for (const r of filtered) {
    const key = r.transactionDate || "Unknown";
    if (!byDate.has(key)) byDate.set(key, []);
    byDate.get(key)!.push(r);
  }
  const sortedDates = [...byDate.keys()].sort((a, b) => a > b ? -1 : 1); // newest first

  // Grand totals
  const grandTotals = calcSubtotals(filtered);

  return (
    <Layout>
    <div style={{ padding: "24px", fontFamily: "Poppins, sans-serif", background: "#F4F6F9", minHeight: "100%" }}>

      {/* ── Header ── */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "20px" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 700, color: "#1A2B4A" }}>Sales Ledger</h1>
          <p style={{ margin: "2px 0 0", fontSize: "0.8rem", color: "#6B7A99" }}>All issued tickets and revenue entries</p>
        </div>
        <button
          onClick={fetchData}
          style={{ background: "#fff", border: "1px solid #E5E7EB", color: "#1A2B4A", borderRadius: "8px", padding: "8px 16px", cursor: "pointer", fontSize: "0.8rem", fontFamily: "Poppins, sans-serif", boxShadow: "0 1px 2px rgba(0,0,0,0.05)" }}
        >
          Refresh
        </button>
      </div>

      {/* ── Filters ── */}
      <div style={{ display: "flex", gap: "12px", marginBottom: "18px", flexWrap: "wrap" }}>
        {[
          { placeholder: "Filter by date (YYYY-MM-DD)", value: filterDate, onChange: setFilterDate },
          { placeholder: "Filter by customer", value: filterCustomer, onChange: setFilterCustomer },
          { placeholder: "Filter by airline", value: filterAirline, onChange: setFilterAirline },
        ].map((f, i) => (
          <input key={i}
            placeholder={f.placeholder}
            value={f.value}
            onChange={e => f.onChange(e.target.value)}
            style={{
              background: "#fff", border: "1px solid #E5E7EB", borderRadius: "8px",
              color: "#1A2B4A", padding: "8px 12px", fontSize: "0.78rem",
              fontFamily: "Poppins, sans-serif", outline: "none", minWidth: "200px",
            }}
          />
        ))}
      </div>

      {/* ── Table ── */}
      {loading ? (
        <div style={{ textAlign: "center", padding: "60px", color: "#6B7A99" }}>Loading…</div>
      ) : filtered.length === 0 ? (
        <div style={{ textAlign: "center", padding: "60px", color: "#6B7A99" }}>
          No entries yet. Issue a Purchase Order to populate the ledger.
        </div>
      ) : (
        <div style={{ overflowX: "auto", borderRadius: "12px", border: "1px solid #E5E7EB", background: "#fff", boxShadow: "0 1px 4px rgba(0,0,0,0.05)" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.75rem" }}>
            <thead>
              <tr style={{ background: "#F8F9FA", borderBottom: "2px solid #E5E7EB" }}>
                {["#","Date","GDS","Airline","Customer","Invoice #","Ticket #","Passenger","Sector",
                  "Fare","COM%","Com","Net","Tax","Cost","Markup","Inv Amt"].map(h => (
                  <th key={h} style={{
                    padding: "10px 10px", textAlign: "left", fontWeight: 700,
                    color: "#C9A84C", fontSize: "0.68rem", whiteSpace: "nowrap",
                    textTransform: "uppercase", letterSpacing: "0.06em",
                    borderRight: "1px solid #F0F2F5",
                  }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sortedDates.map(date => {
                const dateRows = byDate.get(date)!;
                const sub = calcSubtotals(dateRows);
                return (
                  <>
                    {/* Date group separator */}
                    <tr key={`hdr-${date}`} style={{ background: "#F4F6F9" }}>
                      <td colSpan={17} style={{
                        padding: "6px 12px",
                        fontSize: "0.72rem",
                        fontWeight: 600,
                        color: "#C9A84C",
                        borderTop: "1px solid #E5E7EB",
                        letterSpacing: "0.04em",
                      }}>
                        {formatDate(date)} — {dateRows.length} entr{dateRows.length !== 1 ? "ies" : "y"}
                      </td>
                    </tr>

                    {/* Rows for this date */}
                    {dateRows.map((r, idx) => (
                      <tr key={r.id}
                        style={{ borderBottom: "1px solid #F0F2F5", background: idx % 2 === 0 ? "#fff" : "#FAFBFC" }}
                        onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = "#FDF8EE"}
                        onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = idx % 2 === 0 ? "#fff" : "#FAFBFC"}
                      >
                        <td style={td}>{idx + 1}</td>
                        <td style={{ ...td, whiteSpace: "nowrap" }}>{formatDate(r.transactionDate)}</td>
                        <td style={td}>{r.gds || "—"}</td>
                        <td style={td}>{r.airline || "—"}</td>
                        <td style={{ ...td, maxWidth: "130px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {custMap[r.customerId ?? -1] || "—"}
                        </td>
                        <td style={{ ...td, color: "#2563EB", whiteSpace: "nowrap" }}>{r.invoiceNumber || "—"}</td>
                        <td style={{ ...td, whiteSpace: "nowrap" }}>{r.ticketNumber || "—"}</td>
                        <td style={{ ...td, maxWidth: "140px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {r.passengerName || "—"}
                        </td>
                        <td style={{ ...td, whiteSpace: "nowrap" }}>{r.sector || "—"}</td>
                        <td style={{ ...td, textAlign: "right" }}>{fmtNum(r.fare)}</td>
                        <td style={{ ...td, textAlign: "right" }}>{r.commissionPct}%</td>
                        <td style={{ ...td, textAlign: "right" }}>{fmtNum(r.commission)}</td>
                        <td style={{ ...td, textAlign: "right" }}>{fmtNum(r.netFare)}</td>
                        <td style={{ ...td, textAlign: "right" }}>{fmtNum(r.tax)}</td>
                        <td style={{ ...td, textAlign: "right" }}>{fmtNum(r.cost)}</td>
                        <td style={{ ...td, textAlign: "right" }}>{fmtNum(r.markup)}</td>
                        <td style={{ ...td, textAlign: "right", color: "#16A34A", fontWeight: 600 }}>{fmtNum(r.invAmt)}</td>
                      </tr>
                    ))}

                    {/* Date subtotal row */}
                    <tr key={`sub-${date}`} style={{ background: "#F8F9FA", borderTop: "1px solid #E5E7EB", borderBottom: "2px solid #E5E7EB" }}>
                      <td colSpan={9} style={{ ...td, fontWeight: 600, color: "#6B7A99", fontSize: "0.72rem", paddingLeft: "12px" }}>
                        Subtotal ({formatDate(date)})
                      </td>
                      <td style={{ ...td, textAlign: "right", fontWeight: 700, color: "#1A2B4A" }}>{fmtNum(sub.fare || 0)}</td>
                      <td style={td}></td>
                      <td style={{ ...td, textAlign: "right", fontWeight: 700, color: "#1A2B4A" }}>{fmtNum(sub.commission || 0)}</td>
                      <td style={{ ...td, textAlign: "right", fontWeight: 700, color: "#1A2B4A" }}>{fmtNum(sub.netFare || 0)}</td>
                      <td style={{ ...td, textAlign: "right", fontWeight: 700, color: "#1A2B4A" }}>{fmtNum(sub.tax || 0)}</td>
                      <td style={{ ...td, textAlign: "right", fontWeight: 700, color: "#1A2B4A" }}>{fmtNum(sub.cost || 0)}</td>
                      <td style={{ ...td, textAlign: "right", fontWeight: 700, color: "#1A2B4A" }}>{fmtNum(sub.markup || 0)}</td>
                      <td style={{ ...td, textAlign: "right", fontWeight: 700, color: "#16A34A" }}>{fmtNum(sub.invAmt || 0)}</td>
                    </tr>
                  </>
                );
              })}

              {/* Grand totals */}
              <tr style={{ background: "#0D1B2A", borderTop: "2px solid #C9A84C44" }}>
                <td colSpan={9} style={{ ...td, fontWeight: 700, color: "#C9A84C", fontSize: "0.78rem", paddingLeft: "12px" }}>
                  GRAND TOTAL
                </td>
                <td style={{ ...td, textAlign: "right", fontWeight: 700, color: "#C9A84C" }}>{fmtNum(grandTotals.fare || 0)}</td>
                <td style={td}></td>
                <td style={{ ...td, textAlign: "right", fontWeight: 700, color: "#C9A84C" }}>{fmtNum(grandTotals.commission || 0)}</td>
                <td style={{ ...td, textAlign: "right", fontWeight: 700, color: "#C9A84C" }}>{fmtNum(grandTotals.netFare || 0)}</td>
                <td style={{ ...td, textAlign: "right", fontWeight: 700, color: "#C9A84C" }}>{fmtNum(grandTotals.tax || 0)}</td>
                <td style={{ ...td, textAlign: "right", fontWeight: 700, color: "#C9A84C" }}>{fmtNum(grandTotals.cost || 0)}</td>
                <td style={{ ...td, textAlign: "right", fontWeight: 700, color: "#C9A84C" }}>{fmtNum(grandTotals.markup || 0)}</td>
                <td style={{ ...td, textAlign: "right", fontWeight: 700, color: "#C9A84C", fontSize: "0.82rem" }}>{fmtNum(grandTotals.invAmt || 0)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
    </Layout>
  );
}

const td: React.CSSProperties = {
  padding: "8px 10px",
  color: "#1A2B4A",
  borderRight: "1px solid #F0F2F5",
};
