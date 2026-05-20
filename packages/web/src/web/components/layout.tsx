import { useState } from "react";
import { Link, useLocation } from "wouter";
import { clearToken } from "../lib/auth";
import {
  LayoutDashboard, ShoppingCart, FileText, BookOpen,
  RotateCcw, CreditCard, Users, LogOut, Plane, Settings, HelpCircle,
  FileCheck, ChevronLeft, ChevronRight,
} from "lucide-react";

// ── Nav config ─────────────────────────────────────────────────────────────────
const NAV_GROUPS = [
  {
    label: "Overview",
    items: [
      { path: "/", icon: LayoutDashboard, label: "Dashboard" },
      { path: "/customers", icon: Users, label: "Customers" },
    ],
  },
  {
    label: "Operations",
    items: [
      { path: "/purchase-orders", icon: ShoppingCart, label: "Purchase Orders" },
      { path: "/invoices", icon: FileText, label: "Invoices" },
      { path: "/refunds", icon: RotateCcw, label: "Refund Requests" },
    ],
  },
  {
    label: "Finance",
    items: [
      { path: "/sales-ledger", icon: BookOpen, label: "Sales Ledger" },
      { path: "/cheques", icon: CreditCard, label: "Cheque Reminders" },
    ],
  },
  {
    label: "Records",
    items: [
      { path: "/passports", icon: FileCheck, label: "Passport Records" },
    ],
  },
];

// flat list for icon rail
const ALL_NAV = NAV_GROUPS.flatMap(g => g.items);

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const [expanded, setExpanded] = useState(true);

  const handleSignOut = () => {
    clearToken();
    window.location.href = "/sign-in";
  };

  return (
    <div style={{ display: "flex", height: "100vh", overflow: "hidden", fontFamily: "Poppins, sans-serif" }}>

      {/* ── ICON RAIL ── */}
      <div style={{
        width: "60px",
        flexShrink: 0,
        background: "#0D1B2A",
        borderRight: "1px solid #1E3358",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        zIndex: 40,
      }}>
        {/* Logo */}
        <div style={{
          width: "36px", height: "36px",
          margin: "14px auto 20px",
          background: "linear-gradient(135deg, #C9A84C, #E8C97A)",
          borderRadius: "10px",
          display: "flex", alignItems: "center", justifyContent: "center",
          flexShrink: 0,
          boxShadow: "0 2px 8px rgba(201,168,76,0.3)",
        }}>
          <Plane size={16} color="#0D1B2A" />
        </div>

        {/* Nav icons */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: "2px", width: "100%", overflowY: "auto", padding: "0 10px" }}>
          {ALL_NAV.map(({ path, icon: Icon, label }) => {
            const active = location === path;
            return (
              <Link key={path} to={path}>
                <div
                  title={!expanded ? label : undefined}
                  style={{
                    width: "40px", height: "40px",
                    borderRadius: "10px",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    cursor: "pointer",
                    background: active ? "rgba(201,168,76,0.18)" : "transparent",
                    color: active ? "#C9A84C" : "#60748A",
                    transition: "all 0.15s",
                    position: "relative",
                  }}
                  onMouseEnter={e => {
                    if (!active) {
                      (e.currentTarget as HTMLElement).style.background = "rgba(255,255,255,0.07)";
                      (e.currentTarget as HTMLElement).style.color = "#94A3B8";
                    }
                  }}
                  onMouseLeave={e => {
                    if (!active) {
                      (e.currentTarget as HTMLElement).style.background = "transparent";
                      (e.currentTarget as HTMLElement).style.color = "#60748A";
                    }
                  }}
                >
                  <Icon size={17} />
                  {active && (
                    <div style={{
                      position: "absolute",
                      left: "-10px",
                      top: "50%",
                      transform: "translateY(-50%)",
                      width: "3px",
                      height: "22px",
                      background: "#C9A84C",
                      borderRadius: "0 3px 3px 0",
                    }} />
                  )}
                </div>
              </Link>
            );
          })}
        </div>

        {/* Bottom icons */}
        <div style={{
          display: "flex", flexDirection: "column", alignItems: "center",
          gap: "2px", padding: "8px 10px 14px",
          borderTop: "1px solid #1E3358",
          width: "100%",
        }}>
          <RailBtn icon={Settings} title="Settings" />
          <RailBtn icon={HelpCircle} title="Help" />
          <RailBtn icon={LogOut} title="Sign Out" onClick={handleSignOut} danger />
        </div>
      </div>

      {/* ── LABEL PANEL ── */}
      {expanded && (
        <div style={{
          width: "200px",
          flexShrink: 0,
          background: "#0D1B2A",
          borderRight: "1px solid #1E3358",
          display: "flex",
          flexDirection: "column",
          overflowY: "auto",
          zIndex: 30,
        }}>
          {/* Brand name */}
          <div style={{ padding: "16px 16px 12px" }}>
            <div style={{ fontSize: "13px", fontWeight: 700, color: "#C9A84C", letterSpacing: "0.5px" }}>AERONAUT</div>
            <div style={{ fontSize: "10px", color: "#60748A", marginTop: "1px", letterSpacing: "0.3px" }}>Travels Management</div>
          </div>

          {/* Groups */}
          <div style={{ flex: 1, padding: "4px 10px" }}>
            {NAV_GROUPS.map(group => (
              <div key={group.label} style={{ marginBottom: "20px" }}>
                <div style={{
                  fontSize: "9px",
                  fontWeight: 700,
                  color: "#3A5070",
                  letterSpacing: "1px",
                  textTransform: "uppercase",
                  padding: "0 8px",
                  marginBottom: "4px",
                }}>
                  {group.label}
                </div>
                {group.items.map(({ path, icon: Icon, label }) => {
                  const active = location === path;
                  return (
                    <Link key={path} to={path}>
                      <div style={{
                        display: "flex", alignItems: "center", gap: "10px",
                        padding: "8px 10px",
                        borderRadius: "8px",
                        cursor: "pointer",
                        background: active ? "rgba(201,168,76,0.12)" : "transparent",
                        color: active ? "#C9A84C" : "#8A9EC0",
                        fontSize: "13px",
                        fontWeight: active ? 600 : 400,
                        transition: "all 0.15s",
                        marginBottom: "1px",
                      }}
                        onMouseEnter={e => {
                          if (!active) {
                            (e.currentTarget as HTMLElement).style.background = "rgba(255,255,255,0.05)";
                            (e.currentTarget as HTMLElement).style.color = "#B8C8E0";
                          }
                        }}
                        onMouseLeave={e => {
                          if (!active) {
                            (e.currentTarget as HTMLElement).style.background = "transparent";
                            (e.currentTarget as HTMLElement).style.color = "#8A9EC0";
                          }
                        }}
                      >
                        <Icon size={15} />
                        <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{label}</span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ))}
          </div>

          {/* Collapse btn */}
          <div style={{ padding: "10px 16px 16px" }}>
            <button
              onClick={() => setExpanded(false)}
              style={{
                width: "100%", padding: "7px", borderRadius: "8px",
                background: "rgba(255,255,255,0.04)", border: "1px solid #1E3358",
                color: "#60748A", cursor: "pointer", fontSize: "12px",
                display: "flex", alignItems: "center", justifyContent: "center", gap: "4px",
                transition: "all 0.15s",
              }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = "rgba(255,255,255,0.08)"; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = "rgba(255,255,255,0.04)"; }}
            >
              <ChevronLeft size={14} /> Collapse
            </button>
          </div>
        </div>
      )}

      {/* ── EXPAND TOGGLE (when collapsed) ── */}
      {!expanded && (
        <button
          onClick={() => setExpanded(true)}
          title="Expand sidebar"
          style={{
            position: "absolute",
            left: "68px",
            top: "50%",
            transform: "translateY(-50%)",
            zIndex: 50,
            width: "22px", height: "44px",
            background: "#0D1B2A",
            border: "1px solid #1E3358",
            borderRadius: "0 8px 8px 0",
            display: "flex", alignItems: "center", justifyContent: "center",
            cursor: "pointer", color: "#60748A",
          }}
          onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = "#C9A84C"; }}
          onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = "#60748A"; }}
        >
          <ChevronRight size={13} />
        </button>
      )}

      {/* ── MAIN CONTENT ── */}
      <main style={{ flex: 1, overflowY: "auto", background: "#F4F6F9" }}>
        {children}
      </main>
    </div>
  );
}

// ── Rail button helper ─────────────────────────────────────────────────────────
function RailBtn({ icon: Icon, title, onClick, danger }: { icon: any; title: string; onClick?: () => void; danger?: boolean }) {
  return (
    <div
      title={title}
      onClick={onClick}
      style={{
        width: "40px", height: "40px",
        borderRadius: "10px",
        display: "flex", alignItems: "center", justifyContent: "center",
        color: "#60748A", background: "transparent",
        transition: "all 0.15s",
        cursor: onClick ? "pointer" : "default",
      }}
      onMouseEnter={e => {
        (e.currentTarget as HTMLElement).style.background = danger ? "rgba(220,38,38,0.12)" : "rgba(255,255,255,0.07)";
        (e.currentTarget as HTMLElement).style.color = danger ? "#F87171" : "#94A3B8";
      }}
      onMouseLeave={e => {
        (e.currentTarget as HTMLElement).style.background = "transparent";
        (e.currentTarget as HTMLElement).style.color = "#60748A";
      }}
    >
      <Icon size={16} />
    </div>
  );
}
