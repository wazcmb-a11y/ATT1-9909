interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "danger" | "ghost";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
}

export function Button({ variant = "primary", size = "md", loading, children, disabled, style, ...props }: ButtonProps) {
  const base: React.CSSProperties = {
    display: "inline-flex", alignItems: "center", gap: "8px",
    fontFamily: "Poppins, sans-serif", fontWeight: 600,
    borderRadius: "8px", cursor: "pointer", border: "none",
    transition: "all 0.15s",
    opacity: disabled || loading ? 0.6 : 1,
    ...(size === "sm" ? { padding: "6px 14px", fontSize: "12px" } :
        size === "lg" ? { padding: "12px 24px", fontSize: "15px" } :
                        { padding: "8px 18px", fontSize: "13px" }),
    ...(variant === "primary" ? {
      background: "linear-gradient(135deg, var(--color-gold), var(--color-gold-muted))",
      color: "#0A1628",
    } : variant === "secondary" ? {
      background: "transparent",
      color: "var(--color-gold)",
      border: "1px solid var(--color-gold)",
    } : variant === "danger" ? {
      background: "rgba(239,68,68,0.15)",
      color: "var(--color-danger)",
      border: "1px solid rgba(239,68,68,0.3)",
    } : {
      background: "transparent",
      color: "var(--color-text-muted)",
    }),
    ...style,
  };

  return (
    <button style={base} disabled={disabled || loading} {...props}>
      {loading && (
        <span className="w-3.5 h-3.5 border-2 rounded-full animate-spin flex-shrink-0"
          style={{ borderColor: variant === "primary" ? "#0A1628" : "currentColor", borderTopColor: "transparent" }} />
      )}
      {children}
    </button>
  );
}
