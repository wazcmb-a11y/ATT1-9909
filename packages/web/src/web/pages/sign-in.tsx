import { useState } from "react";
import { useLocation } from "wouter";
import { authClient, captureToken } from "../lib/auth";
import { api } from "../lib/api";
import { Plane } from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";

export default function SignInPage() {
  const [, navigate] = useLocation();
  const [tab, setTab] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (tab === "signup") {
        await authClient.signUp.email(
          { name, email, password },
          {
            onSuccess: async (ctx) => {
              captureToken(ctx);
              await api.users.profile.$post({ json: { role: "viewer" } });
              navigate("/");
            },
            onError: (ctx) => setError(ctx.error.message),
          }
        );
      } else {
        await authClient.signIn.email(
          { email, password },
          {
            onSuccess: (ctx) => { captureToken(ctx); navigate("/"); },
            onError: (ctx) => setError(ctx.error.message),
          }
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", background: "#F4F6F9" }}>
      {/* Left panel */}
      <div style={{
        display: "none",
        background: "linear-gradient(160deg, #0D1B2A 0%, #162640 100%)",
        width: "420px", flexShrink: 0,
        padding: "48px",
        flexDirection: "column",
        justifyContent: "space-between",
      }} className="lg:flex flex-col">
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div style={{
            width: "40px", height: "40px", borderRadius: "10px",
            background: "linear-gradient(135deg, #C9A84C, #E8C97A)",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <Plane size={20} color="#0D1B2A" />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: "15px", color: "#C9A84C" }}>Aeronaut Travels</div>
            <div style={{ fontSize: "11px", color: "#60748A" }}>Your International Travel Partner</div>
          </div>
        </div>
        <div>
          <h1 style={{ fontSize: "32px", fontWeight: 800, color: "#F0F4FF", lineHeight: 1.3, marginBottom: "14px" }}>
            Manage your <span style={{ color: "#C9A84C" }}>finances</span> with confidence
          </h1>
          <p style={{ fontSize: "13px", color: "#8A9EC0", lineHeight: 1.7 }}>
            Complete accounting suite for travel professionals. Invoices, purchase orders, ledger, refunds, and more.
          </p>
        </div>
        <div style={{ display: "flex", gap: "32px" }}>
          {[["8", "Modules"], ["∞", "Multi-Currency"], ["3", "Roles"]].map(([num, label]) => (
            <div key={label}>
              <div style={{ fontSize: "24px", fontWeight: 800, color: "#C9A84C" }}>{num}</div>
              <div style={{ fontSize: "11px", color: "#60748A" }}>{label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Right panel */}
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "40px 24px" }}>
        <div style={{ width: "100%", maxWidth: "400px" }}>
          {/* Logo (mobile) */}
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "32px" }}>
            <div style={{
              width: "36px", height: "36px", borderRadius: "9px",
              background: "linear-gradient(135deg, #C9A84C, #E8C97A)",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              <Plane size={17} color="#0D1B2A" />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: "14px", color: "#1A2B4A" }}>Aeronaut Travels</div>
              <div style={{ fontSize: "11px", color: "#6B7A99" }}>Management Suite</div>
            </div>
          </div>

          <h2 style={{ fontSize: "22px", fontWeight: 700, color: "#1A2B4A", margin: "0 0 4px" }}>
            {tab === "signin" ? "Welcome back" : "Create account"}
          </h2>
          <p style={{ fontSize: "13px", color: "#6B7A99", marginBottom: "28px" }}>
            {tab === "signin" ? "Sign in to your account to continue" : "Set up your staff account"}
          </p>

          {/* Tabs */}
          <div style={{ display: "flex", background: "#EAECF0", borderRadius: "10px", padding: "3px", marginBottom: "24px" }}>
            {(["signin", "signup"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                style={{
                  flex: 1, padding: "8px", borderRadius: "8px", fontSize: "13px",
                  fontWeight: 600, border: "none", cursor: "pointer", transition: "all 0.15s",
                  background: tab === t ? "#fff" : "transparent",
                  color: tab === t ? "#1A2B4A" : "#6B7A99",
                  boxShadow: tab === t ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                }}
              >
                {t === "signin" ? "Sign In" : "Sign Up"}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            {tab === "signup" && (
              <Input label="Full Name" type="text" value={name} onChange={e => setName(e.target.value)} required placeholder="John Smith" />
            )}
            <Input label="Email" type="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder="you@company.com" />
            <Input label="Password" type="password" value={password} onChange={e => setPassword(e.target.value)} required placeholder="••••••••" />

            {error && (
              <div style={{
                fontSize: "13px", padding: "10px 12px", borderRadius: "8px",
                background: "#FEF2F2", color: "#DC2626", border: "1px solid #FCA5A5",
              }}>
                {error}
              </div>
            )}

            <Button type="submit" loading={loading} size="lg" style={{ marginTop: "8px" }}>
              {tab === "signin" ? "Sign In" : "Create Account"}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
