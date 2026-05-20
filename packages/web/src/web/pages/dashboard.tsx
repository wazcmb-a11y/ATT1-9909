import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { Layout } from "../components/layout";
import { Badge } from "../components/ui/badge";
import {
  Users, FileText, ShoppingCart, RotateCcw, CreditCard,
  TrendingUp, AlertCircle, Plane,
} from "lucide-react";

// ── Stat card ─────────────────────────────────────────────────────────────────
function StatCard({ icon: Icon, label, value, sub, color = "#C9A84C" }: {
  icon: any; label: string; value: string | number; sub?: string; color?: string;
}) {
  return (
    <div style={{
      background: "#fff",
      border: "1px solid #E5E7EB",
      borderRadius: "14px",
      padding: "18px 20px",
      boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
      display: "flex", flexDirection: "column", gap: "10px",
    }}>
      <div style={{
        width: "40px", height: "40px", borderRadius: "10px",
        background: `${color}18`,
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>
        <Icon size={18} style={{ color }} />
      </div>
      <div>
        <div style={{ fontSize: "24px", fontWeight: 700, color: "#1A2B4A", lineHeight: 1.1 }}>{value}</div>
        <div style={{ fontSize: "12px", color: "#6B7A99", marginTop: "3px" }}>{label}</div>
        {sub && (
          <div style={{ fontSize: "11px", color, marginTop: "4px", fontWeight: 500 }}>{sub}</div>
        )}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["dashboard"],
    queryFn: async () => (await api.dashboard.stats.$get()).json(),
    refetchInterval: 30000,
  });

  const fmt = (n: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0 }).format(n);

  return (
    <Layout>
      <div style={{ padding: "24px", maxWidth: "1200px", margin: "0 auto" }}>
        {/* Header */}
        <div style={{ marginBottom: "28px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
            <div style={{ width: "32px", height: "32px", borderRadius: "8px", background: "linear-gradient(135deg, #C9A84C, #E8C97A)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Plane size={15} color="#fff" />
            </div>
            <h1 style={{ fontSize: "20px", fontWeight: 700, color: "#1A2B4A", margin: 0 }}>Dashboard</h1>
          </div>
          <p style={{ fontSize: "13px", color: "#6B7A99", margin: "0 0 0 40px" }}>Aeronaut Travels — Accounting Overview</p>
        </div>

        {isLoading ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "14px" }}>
            {[...Array(8)].map((_, i) => (
              <div key={i} style={{ height: "110px", borderRadius: "14px", background: "#fff", border: "1px solid #E5E7EB" }} />
            ))}
          </div>
        ) : data ? (
          <>
            {/* Stats grid */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "14px", marginBottom: "24px" }}>
              <StatCard icon={TrendingUp} label="Total Revenue" value={fmt(data.stats.totalRevenue)} color="#16A34A" />
              <StatCard icon={AlertCircle} label="Outstanding" value={fmt(data.stats.outstandingAmount)} color="#D97706" />
              <StatCard icon={Users} label="Customers" value={data.stats.totalCustomers} color="#2563EB" />
              <StatCard
                icon={FileText}
                label="Invoices"
                value={data.stats.totalInvoices}
                sub={data.stats.overdueInvoices > 0 ? `${data.stats.overdueInvoices} overdue` : undefined}
                color={data.stats.overdueInvoices > 0 ? "#DC2626" : "#C9A84C"}
              />
              <StatCard icon={ShoppingCart} label="Purchase Orders" value={data.stats.totalPOs} color="#7C3AED" />
              <StatCard icon={RotateCcw} label="Pending Refunds" value={data.stats.pendingRefunds} color="#D97706" />
              <StatCard
                icon={CreditCard}
                label="Cheques Due"
                value={data.stats.dueChequesCount}
                color={data.stats.dueChequesCount > 0 ? "#DC2626" : "#16A34A"}
              />
              <StatCard
                icon={Plane}
                label="Expiring Passports"
                value={data.stats.expiringPassports}
                sub="Next 90 days"
                color={data.stats.expiringPassports > 0 ? "#D97706" : "#16A34A"}
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
              {/* Alerts */}
              {(data.dueChequesAlerts.length > 0 || data.expiringPassportAlerts.length > 0) && (
                <div style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: "14px", padding: "20px", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
                  <h3 style={{ fontSize: "14px", fontWeight: 700, color: "#1A2B4A", margin: "0 0 14px", display: "flex", alignItems: "center", gap: "8px" }}>
                    <AlertCircle size={15} style={{ color: "#D97706" }} />
                    Alerts
                  </h3>
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {data.dueChequesAlerts.map((c: any) => (
                      <div key={c.id} style={{
                        display: "flex", alignItems: "center", justifyContent: "space-between",
                        padding: "10px 12px", borderRadius: "8px",
                        background: "#FFFBEB", border: "1px solid #FDE68A",
                      }}>
                        <div>
                          <div style={{ fontSize: "13px", fontWeight: 600, color: "#1A2B4A" }}>Cheque #{c.chequeNumber}</div>
                          <div style={{ fontSize: "11px", color: "#6B7A99", marginTop: "1px" }}>{c.payee} · Due {c.depositDate}</div>
                        </div>
                        <span style={{ fontSize: "12px", fontWeight: 700, color: "#D97706" }}>{c.currency} {c.amount?.toLocaleString()}</span>
                      </div>
                    ))}
                    {data.expiringPassportAlerts.map((p: any) => (
                      <div key={p.id} style={{
                        display: "flex", alignItems: "center", justifyContent: "space-between",
                        padding: "10px 12px", borderRadius: "8px",
                        background: "#FEF2F2", border: "1px solid #FCA5A5",
                      }}>
                        <div>
                          <div style={{ fontSize: "13px", fontWeight: 600, color: "#1A2B4A" }}>Passport {p.passportNumber}</div>
                          <div style={{ fontSize: "11px", color: "#6B7A99", marginTop: "1px" }}>Expires {p.expiryDate}</div>
                        </div>
                        <Badge status="overdue" />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Recent Transactions */}
              <div style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: "14px", padding: "20px", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
                <h3 style={{ fontSize: "14px", fontWeight: 700, color: "#1A2B4A", margin: "0 0 14px" }}>Recent Transactions</h3>
                {data.recentActivity.length === 0 ? (
                  <p style={{ fontSize: "13px", textAlign: "center", padding: "30px 0", color: "#9AAABB" }}>No transactions yet</p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                    {data.recentActivity.map((entry: any) => (
                      <div key={entry.id} style={{
                        display: "flex", alignItems: "center", justifyContent: "space-between",
                        padding: "10px 0", borderBottom: "1px solid #F0F2F5",
                      }}>
                        <div>
                          <div style={{ fontSize: "13px", fontWeight: 600, color: "#1A2B4A" }}>
                            {entry.passengerName || entry.invoiceNumber || `Ledger #${entry.id}`}
                          </div>
                          <div style={{ fontSize: "11px", color: "#6B7A99", marginTop: "1px" }}>
                            {entry.invoiceNumber ? `INV ${entry.invoiceNumber} · ` : ""}{entry.transactionDate}
                          </div>
                        </div>
                        <div style={{ textAlign: "right" }}>
                          {entry.invAmt != null && entry.invAmt > 0 && (
                            <div style={{ fontSize: "13px", fontWeight: 700, color: "#16A34A" }}>
                              +{entry.currency} {Number(entry.invAmt).toLocaleString()}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        ) : null}
      </div>
    </Layout>
  );
}
