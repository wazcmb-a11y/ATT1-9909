import { Redirect } from "wouter";
import { authClient } from "../lib/auth";

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { data: session, isPending } = authClient.useSession();
  if (isPending) return (
    <div className="flex items-center justify-center h-screen" style={{ background: "var(--color-navy)" }}>
      <div className="text-center">
        <div className="w-12 h-12 border-2 rounded-full mx-auto mb-4 animate-spin"
          style={{ borderColor: "var(--color-gold)", borderTopColor: "transparent" }} />
        <p style={{ color: "var(--color-text-muted)" }}>Loading...</p>
      </div>
    </div>
  );
  if (!session) return <Redirect to="/sign-in" />;
  return <>{children}</>;
}
