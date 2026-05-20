interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}
interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  options: { value: string; label: string }[];
}
interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
}

const inputBase = {
  background: "#F8F9FA",
  border: "1px solid var(--color-border)",
  color: "var(--color-text)",
  borderRadius: "8px",
  padding: "8px 12px",
  width: "100%",
  fontSize: "14px",
  outline: "none",
  fontFamily: "Poppins, sans-serif",
};

export function Input({ label, error, style, ...props }: InputProps) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && <label className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--color-text-muted)" }}>{label}</label>}
      <input style={{ ...inputBase, ...(error ? { borderColor: "var(--color-danger)" } : {}), ...style }} {...props} />
      {error && <span className="text-xs" style={{ color: "var(--color-danger)" }}>{error}</span>}
    </div>
  );
}

export function Select({ label, options, style, ...props }: SelectProps) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && <label className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--color-text-muted)" }}>{label}</label>}
      <select style={{ ...inputBase, ...style }} {...props}>
        {options.map(o => <option key={o.value} value={o.value} style={{ background: "#fff" }}>{o.label}</option>)}
      </select>
    </div>
  );
}

export function Textarea({ label, style, ...props }: TextareaProps) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && <label className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--color-text-muted)" }}>{label}</label>}
      <textarea style={{ ...inputBase, resize: "vertical", minHeight: "80px", ...style }} {...props} />
    </div>
  );
}
