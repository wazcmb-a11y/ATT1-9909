const STATUS_COLORS: Record<string, { bg: string; color: string }> = {
  draft:     { bg: "rgba(138,155,191,0.15)", color: "#8A9BBF" },
  sent:      { bg: "rgba(59,130,246,0.15)",  color: "#60A5FA" },
  received:  { bg: "rgba(34,197,94,0.15)",   color: "#22C55E" },
  paid:      { bg: "rgba(34,197,94,0.15)",   color: "#22C55E" },
  overdue:   { bg: "rgba(239,68,68,0.15)",   color: "#EF4444" },
  cancelled: { bg: "rgba(239,68,68,0.15)",   color: "#EF4444" },
  pending:   { bg: "rgba(245,158,11,0.15)",  color: "#F59E0B" },
  approved:  { bg: "rgba(34,197,94,0.15)",   color: "#22C55E" },
  rejected:  { bg: "rgba(239,68,68,0.15)",   color: "#EF4444" },
  processed: { bg: "rgba(34,197,94,0.15)",   color: "#22C55E" },
  deposited: { bg: "rgba(34,197,94,0.15)",   color: "#22C55E" },
  bounced:   { bg: "rgba(239,68,68,0.15)",   color: "#EF4444" },
  admin:     { bg: "rgba(201,168,76,0.15)",  color: "#C9A84C" },
  accountant:{ bg: "rgba(59,130,246,0.15)",  color: "#60A5FA" },
  viewer:    { bg: "rgba(138,155,191,0.15)", color: "#8A9BBF" },
};

export function Badge({ status }: { status: string }) {
  const colors = STATUS_COLORS[status] ?? { bg: "rgba(138,155,191,0.15)", color: "#8A9BBF" };
  return (
    <span
      className="px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wide"
      style={{ background: colors.bg, color: colors.color }}
    >
      {status}
    </span>
  );
}
