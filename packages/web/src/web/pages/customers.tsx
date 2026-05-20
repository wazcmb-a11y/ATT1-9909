import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { Layout } from "../components/layout";
import { Input, Select, Textarea } from "../components/ui/input";
import { Button } from "../components/ui/button";
import {
  Plus, Pencil, Trash2, Users, Search, X, Mail, Phone,
  MapPin, Globe, FileText, User, TrendingUp, Star,
  ScanLine, Upload, ChevronDown, ChevronUp, Loader, Camera,
  CheckCircle, AlertCircle,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────
type BookingName = { bookingName: string; airlineCode: string; frequentFlyerNo: string };
type Visa = {
  country: string; co: string;
  surname: string; otherName: string;
  dateOfBirth: string; nameOnVisa: string;
  visaNumber: string; refNum: string;
  applicationId: string; visaNumber2: string;
  issueDate: string; expiryDate: string;
  visaCategory: string; visaType: string;
  cost: string; sell: string; invoiceAmount: string;
  date: string; payment: string;
};

const EMPTY_BOOKING = (): BookingName => ({ bookingName: "", airlineCode: "", frequentFlyerNo: "" });
const EMPTY_VISA = (): Visa => ({
  country: "", co: "", surname: "", otherName: "", dateOfBirth: "", nameOnVisa: "",
  visaNumber: "", refNum: "", applicationId: "", visaNumber2: "",
  issueDate: "", expiryDate: "", visaCategory: "", visaType: "",
  cost: "", sell: "", invoiceAmount: "", date: "", payment: "",
});

const NATIONALITIES = [
  "Sri Lankan", "Indian", "Pakistani", "Bangladeshi", "Maldivian",
  "British", "American", "Australian", "Canadian", "German",
  "French", "Italian", "Spanish", "Dutch", "Swiss",
  "UAE", "Saudi Arabian", "Qatari", "Kuwaiti", "Bahraini",
  "Singaporean", "Malaysian", "Chinese", "Japanese", "Korean",
  "South African", "Nigerian", "Kenyan", "Other",
].map(n => ({ value: n, label: n }));

const AIRLINE_CODES = ["Select...", "UL", "EK", "SQ", "QR", "EY", "AI", "BA", "LH", "TK", "MH", "CX", "AF", "KL", "MS", "ET"]
  .map(c => ({ value: c === "Select..." ? "" : c, label: c }));

function emptyForm() {
  return {
    surname: "", otherName: "", dateOfBirth: "", phone: "", email: "",
    bookingNames: [EMPTY_BOOKING()] as BookingName[],
    passportNumber: "", nationality: "", passportIssueDate: "", passportExpiryDate: "",
    passportEndorsement: "", previousPassportNumbers: "",
    passportCopy1: "", passportCopy2: "",
    visas: [] as Visa[],
    address: "", businessAddress: "",
    notes: "", otherRequest: "", remark: "",
  };
}
type FormType = ReturnType<typeof emptyForm>;

// ─── Helpers ──────────────────────────────────────────────────────────────────
function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const initials = name.split(" ").map(w => w[0]).slice(0, 2).join("").toUpperCase() || "?";
  const hue = name.split("").reduce((h, c) => (h + c.charCodeAt(0) * 7) % 360, 0);
  return (
    <div style={{
      width: size, height: size, borderRadius: "50%",
      background: `hsl(${hue},55%,88%)`, color: `hsl(${hue},55%,35%)`,
      display: "flex", alignItems: "center", justifyContent: "center",
      fontSize: size * 0.35, fontWeight: 700, flexShrink: 0,
    }}>{initials}</div>
  );
}

function StatPill({ icon: Icon, label, value, color }: any) {
  return (
    <div style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: "12px", padding: "14px 20px", display: "flex", alignItems: "center", gap: "14px", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
      <div style={{ width: 40, height: 40, borderRadius: "10px", background: `${color}18`, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Icon size={18} style={{ color }} />
      </div>
      <div>
        <div style={{ fontSize: 20, fontWeight: 700, color: "#1A2B4A", lineHeight: 1.2 }}>{value}</div>
        <div style={{ fontSize: 11, color: "#6B7A99", marginTop: 2 }}>{label}</div>
      </div>
    </div>
  );
}

function SectionHeader({ title }: { title: string }) {
  return (
    <div style={{ fontSize: 11, fontWeight: 700, color: "#C9A84C", textTransform: "uppercase", letterSpacing: "0.8px", marginBottom: 10, marginTop: 4, paddingBottom: 4, borderBottom: "1px solid #F0F2F5" }}>
      {title}
    </div>
  );
}

// ─── File → Base64 ────────────────────────────────────────────────────────────
async function fileToBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((res, rej) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.split(",")[1];
      res({ base64, mimeType: file.type || "image/jpeg" });
    };
    reader.onerror = rej;
    reader.readAsDataURL(file);
  });
}

// ─── Call OCR API ─────────────────────────────────────────────────────────────
async function callOcrApi(base64: string, mimeType: string, docType: "passport" | "visa"): Promise<{ data?: any; error?: string }> {
  try {
    const token = localStorage.getItem("bearer_token") || "";
    const res = await fetch("/api/customers/scan-document", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
      body: JSON.stringify({ imageBase64: base64, mimeType, docType }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.error || "OCR failed" };
    return { data: json.data };
  } catch (e: any) {
    return { error: e.message || "Network error" };
  }
}

// ─── OCR Scanner Modal ────────────────────────────────────────────────────────
type OcrModalProps = {
  title: string;
  docType: "passport" | "visa";
  onApply: (data: any) => void;
  onClose: () => void;
};

function OcrModal({ title, docType, onApply, onClose }: OcrModalProps) {
  const [tab, setTab] = useState<"upload" | "webcam">("upload");
  const [scanning, setScanning] = useState(false);
  const [extracted, setExtracted] = useState<any | null>(null);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Webcam
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [camCapture, setCamCapture] = useState<string | null>(null); // base64 dataURL

  // Start webcam when switching to webcam tab
  useEffect(() => {
    if (tab === "webcam" && !stream) {
      navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
        .then(s => {
          setStream(s);
          if (videoRef.current) videoRef.current.srcObject = s;
        })
        .catch(() => setError("Camera access denied. Please allow camera permissions."));
    }
    if (tab === "upload" && stream) {
      stream.getTracks().forEach(t => t.stop());
      setStream(null);
      setCamCapture(null);
    }
    return () => {};
  }, [tab]);

  // Cleanup stream on unmount
  useEffect(() => {
    return () => { stream?.getTracks().forEach(t => t.stop()); };
  }, [stream]);

  // Assign stream to video element when both ready
  useEffect(() => {
    if (stream && videoRef.current) videoRef.current.srcObject = stream;
  }, [stream]);

  async function processFile(file: File) {
    setError(""); setExtracted(null); setCamCapture(null);
    // Show preview
    const url = URL.createObjectURL(file);
    setPreview(url);
    const { base64, mimeType } = await fileToBase64(file);
    await runOcr(base64, mimeType);
  }

  async function runOcr(base64: string, mimeType: string) {
    setScanning(true); setError(""); setExtracted(null);
    const result = await callOcrApi(base64, mimeType, docType);
    setScanning(false);
    if (result.error) { setError(result.error); return; }
    setExtracted(result.data || {});
  }

  function captureWebcam() {
    if (!videoRef.current || !canvasRef.current) return;
    const v = videoRef.current;
    const c = canvasRef.current;
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    const dataUrl = c.toDataURL("image/jpeg", 0.95);
    setCamCapture(dataUrl);
    setPreview(dataUrl);
    const base64 = dataUrl.split(",")[1];
    runOcr(base64, "image/jpeg");
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault(); setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    e.target.value = "";
  }

  const passportFields = extracted ? [
    { label: "Surname", value: extracted.surname },
    { label: "Other Name", value: extracted.otherName },
    { label: "Date of Birth", value: extracted.dateOfBirth },
    { label: "Passport Number", value: extracted.passportNumber },
    { label: "Nationality", value: extracted.nationality },
    { label: "Issue Date", value: extracted.issueDate },
    { label: "Expiry Date", value: extracted.expiryDate },
    { label: "Endorsement", value: extracted.passportEndorsement },
    { label: "Phone", value: extracted.phone },
    { label: "Email", value: extracted.email },
  ].filter(f => f.value) : [];

  const visaFields = extracted ? [
    { label: "Country", value: extracted.country },
    { label: "Surname", value: extracted.surname },
    { label: "Other Name", value: extracted.otherName },
    { label: "Date of Birth", value: extracted.dateOfBirth },
    { label: "Name on Visa", value: extracted.nameOnVisa },
    { label: "Visa Number", value: extracted.visaNumber },
    { label: "Ref Number", value: extracted.refNum },
    { label: "Application ID", value: extracted.applicationId },
    { label: "Issue Date", value: extracted.issueDate },
    { label: "Expiry Date", value: extracted.expiryDate },
    { label: "Category", value: extracted.visaCategory },
    { label: "Visa Type", value: extracted.visaType },
  ].filter(f => f.value) : [];

  const fields = docType === "passport" ? passportFields : visaFields;

  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 1000,
      background: "rgba(0,0,0,0.7)",
      display: "flex", alignItems: "center", justifyContent: "center",
    }} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={{
        background: "#1a1f2e", borderRadius: 14, width: 860, maxWidth: "95vw", maxHeight: "90vh",
        display: "flex", flexDirection: "column", overflow: "hidden",
        boxShadow: "0 25px 60px rgba(0,0,0,0.5)",
      }}>
        {/* Modal Header */}
        <div style={{ padding: "18px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <ScanLine size={18} style={{ color: "#4ECDC4" }} />
            <span style={{ fontSize: 16, fontWeight: 700, color: "#fff" }}>{title}</span>
          </div>
          <button onClick={onClose} style={{ background: "rgba(255,255,255,0.1)", border: "none", borderRadius: 6, cursor: "pointer", color: "#aaa", padding: "4px 8px" }}>
            <X size={16} />
          </button>
        </div>

        {/* Tabs */}
        <div style={{ padding: "14px 24px 0", display: "flex", gap: 8 }}>
          {(["upload", "webcam"] as const).map(t => (
            <button key={t} type="button" onClick={() => { setTab(t); setError(""); }}
              style={{
                padding: "8px 16px", borderRadius: 8, border: "none", cursor: "pointer", fontSize: 13, fontWeight: 600,
                display: "flex", alignItems: "center", gap: 6,
                background: tab === t ? "#4ECDC4" : "rgba(255,255,255,0.08)",
                color: tab === t ? "#1a1f2e" : "#aaa",
                transition: "all 0.15s",
              }}>
              {t === "upload" ? <Upload size={13} /> : <Camera size={13} />}
              {t === "upload" ? "Upload Image" : "Webcam"}
            </button>
          ))}
        </div>

        {/* Body */}
        <div style={{ display: "flex", gap: 0, flex: 1, overflow: "hidden" }}>

          {/* Left: Upload / Camera */}
          <div style={{ flex: 1, padding: "16px 24px", display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
            {tab === "upload" ? (
              <>
                <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png" style={{ display: "none" }} onChange={handleFileChange} />
                <div
                  onClick={() => fileRef.current?.click()}
                  onDragOver={e => { e.preventDefault(); setDragging(true); }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={handleDrop}
                  style={{
                    flex: 1, minHeight: 200, border: `2px dashed ${dragging ? "#4ECDC4" : "rgba(255,255,255,0.15)"}`,
                    borderRadius: 10, cursor: "pointer", display: "flex", flexDirection: "column",
                    alignItems: "center", justifyContent: "center", gap: 10,
                    background: dragging ? "rgba(78,205,196,0.05)" : "rgba(255,255,255,0.03)",
                    transition: "all 0.15s", overflow: "hidden", position: "relative",
                  }}>
                  {preview && !scanning ? (
                    <img src={preview} alt="Preview" style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", borderRadius: 6 }} />
                  ) : (
                    <>
                      {scanning ? (
                        <>
                          <Loader size={28} style={{ color: "#4ECDC4" }} className="animate-spin" />
                          <span style={{ color: "#4ECDC4", fontSize: 13, fontWeight: 600 }}>Extracting data...</span>
                        </>
                      ) : (
                        <>
                          <div style={{ width: 48, height: 48, borderRadius: 10, background: "rgba(255,255,255,0.06)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                            <Upload size={22} style={{ color: "#6b7280" }} />
                          </div>
                          <span style={{ color: "#9ca3af", fontSize: 13 }}>Click to upload passport image</span>
                          <span style={{ color: "#4b5563", fontSize: 11 }}>JPG, PNG, PDF</span>
                        </>
                      )}
                    </>
                  )}
                </div>
                {/* Re-scan button if file already selected */}
                {preview && !scanning && (
                  <button type="button" onClick={() => fileRef.current?.click()}
                    style={{ padding: "7px 14px", border: "1px solid rgba(78,205,196,0.4)", borderRadius: 7, background: "rgba(78,205,196,0.08)", color: "#4ECDC4", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
                    Upload Different File
                  </button>
                )}
              </>
            ) : (
              // Webcam tab
              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ flex: 1, borderRadius: 10, overflow: "hidden", background: "#000", position: "relative", minHeight: 200 }}>
                  {camCapture ? (
                    <img src={camCapture} alt="Captured" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
                  ) : (
                    <video ref={videoRef} autoPlay playsInline muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  )}
                  {scanning && (
                    <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.6)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8 }}>
                      <Loader size={28} style={{ color: "#4ECDC4" }} className="animate-spin" />
                      <span style={{ color: "#4ECDC4", fontSize: 13 }}>Extracting data...</span>
                    </div>
                  )}
                  {/* Corner scan indicators */}
                  <div style={{ position: "absolute", top: 12, left: 12, width: 24, height: 24, borderTop: "2px solid #4ECDC4", borderLeft: "2px solid #4ECDC4", borderRadius: "2px 0 0 0" }} />
                  <div style={{ position: "absolute", top: 12, right: 12, width: 24, height: 24, borderTop: "2px solid #4ECDC4", borderRight: "2px solid #4ECDC4", borderRadius: "0 2px 0 0" }} />
                  <div style={{ position: "absolute", bottom: 12, left: 12, width: 24, height: 24, borderBottom: "2px solid #4ECDC4", borderLeft: "2px solid #4ECDC4", borderRadius: "0 0 0 2px" }} />
                  <div style={{ position: "absolute", bottom: 12, right: 12, width: 24, height: 24, borderBottom: "2px solid #4ECDC4", borderRight: "2px solid #4ECDC4", borderRadius: "0 0 2px 0" }} />
                </div>
                <canvas ref={canvasRef} style={{ display: "none" }} />
                <button type="button" onClick={camCapture ? () => { setCamCapture(null); setExtracted(null); setPreview(null); setError(""); } : captureWebcam}
                  disabled={scanning}
                  style={{ padding: "10px", border: "none", borderRadius: 8, background: "#4ECDC4", color: "#1a1f2e", fontSize: 13, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                  {scanning ? <Loader size={14} className="animate-spin" /> : <Camera size={14} />}
                  {camCapture ? "Retake Photo" : "Capture & Extract"}
                </button>
              </div>
            )}
          </div>

          {/* Right: Extracted Details */}
          <div style={{ width: 300, flexShrink: 0, padding: "16px 20px", borderLeft: "1px solid rgba(255,255,255,0.08)", display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.8px" }}>Extracted Details</div>

            {error && (
              <div style={{ padding: "10px 12px", borderRadius: 8, background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)", display: "flex", gap: 8, alignItems: "flex-start" }}>
                <AlertCircle size={14} style={{ color: "#ef4444", flexShrink: 0, marginTop: 1 }} />
                <span style={{ fontSize: 12, color: "#ef4444" }}>{error}</span>
              </div>
            )}

            {scanning && !extracted && (
              <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10 }}>
                <Loader size={22} style={{ color: "#4ECDC4" }} className="animate-spin" />
                <span style={{ fontSize: 12, color: "#6b7280" }}>Processing document...</span>
              </div>
            )}

            {!scanning && !extracted && !error && (
              <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, color: "#4b5563" }}>
                <div style={{ width: 40, height: 40, borderRadius: 8, border: "2px solid rgba(255,255,255,0.1)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <ScanLine size={18} style={{ color: "#4b5563" }} />
                </div>
                <span style={{ fontSize: 12, textAlign: "center" }}>Upload a {docType} image to extract details</span>
              </div>
            )}

            {extracted && fields.length > 0 && (
              <>
                <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
                    <CheckCircle size={13} style={{ color: "#22c55e" }} />
                    <span style={{ fontSize: 11, color: "#22c55e", fontWeight: 600 }}>{fields.length} fields extracted</span>
                  </div>
                  {fields.map(f => (
                    <div key={f.label} style={{ padding: "7px 10px", borderRadius: 7, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.07)" }}>
                      <div style={{ fontSize: 10, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 2 }}>{f.label}</div>
                      <div style={{ fontSize: 13, color: "#e5e7eb", fontWeight: 500 }}>{f.value}</div>
                    </div>
                  ))}
                </div>
                <button type="button" onClick={() => onApply(extracted)}
                  style={{ padding: "10px", border: "none", borderRadius: 8, background: "#4ECDC4", color: "#1a1f2e", fontSize: 13, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                  <CheckCircle size={14} /> Apply to Form
                </button>
              </>
            )}

            {extracted && fields.length === 0 && !error && (
              <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8 }}>
                <AlertCircle size={20} style={{ color: "#f59e0b" }} />
                <span style={{ fontSize: 12, color: "#9ca3af", textAlign: "center" }}>No fields could be extracted. Try a clearer image.</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Upload Button (file copy upload) ────────────────────────────────────────
function UploadButton({ label, onUpload }: { label: string; onUpload: (file: File) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={ref} type="file" accept=".pdf,.jpg,.jpeg,.png" style={{ display: "none" }}
        onChange={e => { const f = e.target.files?.[0]; if (f) onUpload(f); e.target.value = ""; }}
      />
      <button type="button" onClick={() => ref.current?.click()}
        style={{ display: "flex", alignItems: "center", gap: 5, padding: "6px 12px", border: "1px solid #6B7A99", borderRadius: 6, background: "rgba(107,122,153,0.06)", color: "#6B7A99", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
        <Upload size={13} /> {label}
      </button>
    </>
  );
}

// ─── Visa Sub-Form ────────────────────────────────────────────────────────────
function VisaForm({ visa, onChange, onRemove, onScanModalOpen }: {
  visa: Visa; onChange: (v: Visa) => void; onRemove: () => void;
  onScanModalOpen: () => void;
}) {
  const [open, setOpen] = useState(true);
  const s = (k: keyof Visa) => (e: React.ChangeEvent<any>) => onChange({ ...visa, [k]: e.target.value });
  return (
    <div style={{ border: "1px solid #E5E7EB", borderRadius: 8, overflow: "hidden", marginBottom: 10 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 12px", background: "#F8F9FA", cursor: "pointer" }} onClick={() => setOpen(o => !o)}>
        <div style={{ fontSize: 13, fontWeight: 600, color: "#1A2B4A" }}>
          {visa.country || "New Visa"}{visa.visaType ? ` — ${visa.visaType}` : ""}
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <div style={{ fontSize: 11, color: "#9AAABB" }}>Visa Details</div>
          <button type="button" onClick={e => { e.stopPropagation(); onRemove(); }} style={{ background: "none", border: "none", cursor: "pointer", color: "#DC2626", padding: 2 }}><X size={13} /></button>
          {open ? <ChevronUp size={14} style={{ color: "#9AAABB" }} /> : <ChevronDown size={14} style={{ color: "#9AAABB" }} />}
        </div>
      </div>
      {open && (
        <div style={{ padding: "12px", display: "flex", flexDirection: "column", gap: 10 }}>
          {/* Scan row */}
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button type="button" onClick={onScanModalOpen}
              style={{ display: "flex", alignItems: "center", gap: 5, padding: "6px 12px", border: "1px solid #C9A84C", borderRadius: 6, background: "rgba(201,168,76,0.08)", color: "#C9A84C", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
              <ScanLine size={13} /> Scan Visa (OCR)
            </button>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div>
              <div style={{ fontSize: 10, color: "#6B7A99", marginBottom: 3, textTransform: "uppercase", letterSpacing: "0.5px" }}>Country</div>
              <select value={visa.country} onChange={s("country")}
                style={{ width: "100%", padding: "8px 10px", border: "1px solid #E5E7EB", borderRadius: 6, fontSize: 13, color: "#1A2B4A", background: "#fff" }}>
                <option value="">Select Country</option>
                {["India","UAE","Saudi Arabia","Qatar","Kuwait","Bahrain","UK","USA","Australia","Canada","Germany","France","Singapore","Malaysia","China","Japan","Other"].map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <Input label="C/O" value={visa.co} onChange={s("co")} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <Input label="Surname" value={visa.surname} onChange={s("surname")} placeholder="SMITH" />
            <Input label="Other Name" value={visa.otherName} onChange={s("otherName")} placeholder="JOHN" />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <Input label="Date of Birth (DD-MMM-YY)" value={visa.dateOfBirth} onChange={s("dateOfBirth")} placeholder="15-MAY-80" />
            <Input label="Name on Visa" value={visa.nameOnVisa} onChange={s("nameOnVisa")} placeholder="SMITH/JOHN" />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <Input label="Visa Number" value={visa.visaNumber} onChange={s("visaNumber")} />
            <Input label="Ref Num" value={visa.refNum} onChange={s("refNum")} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <Input label="Application ID" value={visa.applicationId} onChange={s("applicationId")} />
            <Input label="Visa Number 2" value={visa.visaNumber2} onChange={s("visaNumber2")} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <Input label="Issue Date (DD-MMM-YY)" value={visa.issueDate} onChange={s("issueDate")} placeholder="01-JAN-24" />
            <Input label="Expiry Date (DD-MMM-YY)" value={visa.expiryDate} onChange={s("expiryDate")} placeholder="01-JAN-25" />
          </div>
          <Input label="Visa Category" value={visa.visaCategory} onChange={s("visaCategory")} placeholder="ETA for e-Business Visa" />
          <Input label="Visa Type" value={visa.visaType} onChange={s("visaType")} placeholder="ETA for e-Business Visa" />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
            <Input label="Cost" value={visa.cost} onChange={s("cost")} />
            <Input label="Sell" value={visa.sell} onChange={s("sell")} />
            <Input label="Invoice Amount" value={visa.invoiceAmount} onChange={s("invoiceAmount")} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <Input label="Date" value={visa.date} onChange={s("date")} />
            <Input label="Payment" value={visa.payment} onChange={s("payment")} />
          </div>
          <button type="button" onClick={onRemove}
            style={{ padding: "8px 32px", borderRadius: 6, background: "#1A6B6B", color: "#fff", border: "none", fontSize: 13, fontWeight: 600, cursor: "pointer", width: "100%" }}>
            Remove Visa
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Main Customer Form ───────────────────────────────────────────────────────
function CustomerForm({
  initial, onSubmit, onCancel, saving, title,
}: {
  initial: FormType; onSubmit: (f: FormType) => void;
  onCancel: () => void; saving: boolean; title: string;
}) {
  const [form, setForm] = useState<FormType>(initial);
  const [scanModal, setScanModal] = useState<{ type: "passport" | "visa"; visaIdx?: number } | null>(null);

  const s = (k: keyof FormType) => (e: React.ChangeEvent<any>) => setForm(f => ({ ...f, [k]: e.target.value }));
  const setBooking = (i: number, k: keyof BookingName, v: string) =>
    setForm(f => { const bns = [...f.bookingNames]; bns[i] = { ...bns[i], [k]: v }; return { ...f, bookingNames: bns }; });
  const addBooking = () => setForm(f => ({ ...f, bookingNames: [...f.bookingNames, EMPTY_BOOKING()] }));
  const removeBooking = (i: number) => setForm(f => ({ ...f, bookingNames: f.bookingNames.filter((_, idx) => idx !== i) }));
  const addVisa = () => setForm(f => ({ ...f, visas: [...f.visas, EMPTY_VISA()] }));
  const updateVisa = (i: number, v: Visa) => setForm(f => { const vs = [...f.visas]; vs[i] = v; return { ...f, visas: vs }; });
  const removeVisa = (i: number) => setForm(f => ({ ...f, visas: f.visas.filter((_, idx) => idx !== i) }));

  function applyPassportData(data: any) {
    setForm(f => ({
      ...f,
      surname: data.surname || f.surname,
      otherName: data.otherName || f.otherName,
      dateOfBirth: data.dateOfBirth || f.dateOfBirth,
      passportNumber: data.passportNumber || f.passportNumber,
      nationality: data.nationality || f.nationality,
      passportIssueDate: data.issueDate || f.passportIssueDate,
      passportExpiryDate: data.expiryDate || f.passportExpiryDate,
      passportEndorsement: data.passportEndorsement || f.passportEndorsement,
      phone: data.phone || f.phone,
      email: data.email || f.email,
    }));
    setScanModal(null);
  }

  function applyVisaData(data: any, idx: number) {
    updateVisa(idx, {
      ...form.visas[idx],
      country: data.country || form.visas[idx].country,
      surname: data.surname || form.visas[idx].surname,
      otherName: data.otherName || form.visas[idx].otherName,
      dateOfBirth: data.dateOfBirth || form.visas[idx].dateOfBirth,
      nameOnVisa: data.nameOnVisa || form.visas[idx].nameOnVisa,
      visaNumber: data.visaNumber || form.visas[idx].visaNumber,
      refNum: data.refNum || form.visas[idx].refNum,
      applicationId: data.applicationId || form.visas[idx].applicationId,
      visaNumber2: data.visaNumber2 || form.visas[idx].visaNumber2,
      issueDate: data.issueDate || form.visas[idx].issueDate,
      expiryDate: data.expiryDate || form.visas[idx].expiryDate,
      visaCategory: data.visaCategory || form.visas[idx].visaCategory,
      visaType: data.visaType || form.visas[idx].visaType,
      cost: data.cost || form.visas[idx].cost,
      sell: data.sell || form.visas[idx].sell,
      invoiceAmount: data.invoiceAmount || form.visas[idx].invoiceAmount,
      date: data.date || form.visas[idx].date,
      payment: data.payment || form.visas[idx].payment,
    });
    setScanModal(null);
  }

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: "0 24px 24px" }}>
      {/* OCR Modal */}
      {scanModal && (
        <OcrModal
          title={scanModal.type === "passport" ? "Passport OCR Scanner" : "Visa OCR Scanner"}
          docType={scanModal.type}
          onApply={data => {
            if (scanModal.type === "passport") applyPassportData(data);
            else if (scanModal.visaIdx !== undefined) applyVisaData(data, scanModal.visaIdx);
          }}
          onClose={() => setScanModal(null)}
        />
      )}

      {/* Title row */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "18px 0 14px", position: "sticky", top: 0, background: "#fff", zIndex: 10, borderBottom: "1px solid #F0F2F5", marginBottom: 16 }}>
        <div>
          <h2 style={{ fontSize: 16, fontWeight: 700, color: "#1A2B4A", margin: 0 }}>{title}</h2>
          <p style={{ fontSize: 12, color: "#9AAABB", margin: "2px 0 0" }}>Fill in all required details</p>
        </div>
        <button type="button" onClick={onCancel} style={{ background: "none", border: "none", cursor: "pointer", color: "#9AAABB" }}><X size={18} /></button>
      </div>

      <form onSubmit={e => { e.preventDefault(); onSubmit(form); }} style={{ display: "flex", flexDirection: "column", gap: 20 }}>

        {/* ── Basic Info ── */}
        <div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <Input label="Surname" value={form.surname} onChange={s("surname")} placeholder="SMITH" />
            <Input label="Other Name" value={form.otherName} onChange={s("otherName")} placeholder="JOHN" />
            <Input label="Date of Birth (DD-MMM-YY)" value={form.dateOfBirth} onChange={s("dateOfBirth")} placeholder="15-MAY-80" />
            <Input label="Contact Number" value={form.phone} onChange={s("phone")} placeholder="+94771234567" />
          </div>
          <div style={{ marginTop: 10 }}>
            <Input label="Email" type="email" value={form.email} onChange={s("email")} placeholder="john@example.com" />
          </div>
        </div>

        {/* ── Booking Names ── */}
        <div>
          <SectionHeader title="Booking Names" />
          {form.bookingNames.map((bn, i) => (
            <div key={i} style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr auto", gap: 8, marginBottom: 8, alignItems: "flex-end" }}>
              <Input label={i === 0 ? "Booking Name (UL)" : ""} value={bn.bookingName} onChange={e => setBooking(i, "bookingName", e.target.value)} placeholder="SMITH/JOHN MR" />
              <Select label={i === 0 ? "Airline Code" : ""} value={bn.airlineCode} onChange={e => setBooking(i, "airlineCode", e.target.value)} options={AIRLINE_CODES} />
              <Input label={i === 0 ? "Frequent Flyer No." : ""} value={bn.frequentFlyerNo} onChange={e => setBooking(i, "frequentFlyerNo", e.target.value)} placeholder="UU123456" />
              {i > 0 && (
                <button type="button" onClick={() => removeBooking(i)} style={{ background: "none", border: "none", cursor: "pointer", color: "#9AAABB", padding: "0 4px", alignSelf: "center" }}><X size={14} /></button>
              )}
            </div>
          ))}
          <button type="button" onClick={addBooking}
            style={{ fontSize: 12, color: "#C9A84C", background: "none", border: "none", cursor: "pointer", fontWeight: 600, padding: "2px 0" }}>
            + Add Another Airline
          </button>
        </div>

        {/* ── Passport Details ── */}
        <div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
            <SectionHeader title="Passport Details" />
            <button type="button" onClick={() => setScanModal({ type: "passport" })}
              style={{ display: "flex", alignItems: "center", gap: 5, padding: "6px 12px", border: "1px solid #C9A84C", borderRadius: 6, background: "rgba(201,168,76,0.08)", color: "#C9A84C", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
              <ScanLine size={13} /> Scan Passport (OCR)
            </button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <Input label="Passport Number" value={form.passportNumber} onChange={s("passportNumber")} placeholder="N77723023923" />
            <Select label="Nationality" value={form.nationality} onChange={s("nationality")}
              options={[{ value: "", label: "Select..." }, ...NATIONALITIES]} />
            <Input label="Issue Date (DD-MMM-YY)" value={form.passportIssueDate} onChange={s("passportIssueDate")} placeholder="01-JAN-20" />
            <Input label="Expiry Date (DD-MMM-YY)" value={form.passportExpiryDate} onChange={s("passportExpiryDate")} placeholder="01-JAN-30" />
          </div>
          <div style={{ marginTop: 10 }}>
            <Textarea label="Passport Endorsement" value={form.passportEndorsement} onChange={s("passportEndorsement")} rows={2} />
          </div>
          <div style={{ marginTop: 10 }}>
            <Input label="Previous Passport Numbers" value={form.previousPassportNumbers} onChange={s("previousPassportNumbers")} placeholder="Old passport numbers" />
          </div>
        </div>

        {/* ── Visa Details ── */}
        <div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
            <SectionHeader title="Visa Details" />
            <button type="button" onClick={addVisa}
              style={{ fontSize: 12, color: "#fff", background: "#1A6B6B", border: "none", borderRadius: 6, cursor: "pointer", fontWeight: 600, padding: "5px 12px", display: "flex", alignItems: "center", gap: 4 }}>
              <Plus size={12} /> Add Visa
            </button>
          </div>
          {form.visas.length === 0 && (
            <div style={{ padding: "16px", textAlign: "center", border: "1px dashed #E5E7EB", borderRadius: 8, color: "#9AAABB", fontSize: 13 }}>
              No visas added. Click "Add Visa" to begin.
            </div>
          )}
          {form.visas.map((visa, i) => (
            <VisaForm key={i} visa={visa} onChange={v => updateVisa(i, v)} onRemove={() => removeVisa(i)}
              onScanModalOpen={() => setScanModal({ type: "visa", visaIdx: i })} />
          ))}
        </div>

        {/* ── Passport Copies ── */}
        <div>
          <SectionHeader title="Passport Copies" />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div>
              <div style={{ fontSize: 10, color: "#6B7A99", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.5px" }}>Passport Copy 1</div>
              {form.passportCopy1 ? (
                <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", border: "1px solid #E5E7EB", borderRadius: 6, background: "#F8F9FA" }}>
                  <FileText size={14} style={{ color: "#1A6B6B" }} />
                  <span style={{ fontSize: 12, color: "#1A2B4A", flex: 1, overflow: "hidden", textOverflow: "ellipsis" }}>{form.passportCopy1.split("/").pop()}</span>
                  <button type="button" onClick={() => setForm(f => ({ ...f, passportCopy1: "" }))} style={{ background: "none", border: "none", cursor: "pointer", color: "#9AAABB" }}><X size={12} /></button>
                </div>
              ) : (
                <UploadButton label="Upload" onUpload={file => setForm(f => ({ ...f, passportCopy1: file.name }))} />
              )}
            </div>
            <div>
              <div style={{ fontSize: 10, color: "#6B7A99", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.5px" }}>Passport Copy 2</div>
              {form.passportCopy2 ? (
                <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", border: "1px solid #E5E7EB", borderRadius: 6, background: "#F8F9FA" }}>
                  <FileText size={14} style={{ color: "#1A6B6B" }} />
                  <span style={{ fontSize: 12, color: "#1A2B4A", flex: 1, overflow: "hidden", textOverflow: "ellipsis" }}>{form.passportCopy2.split("/").pop()}</span>
                  <button type="button" onClick={() => setForm(f => ({ ...f, passportCopy2: "" }))} style={{ background: "none", border: "none", cursor: "pointer", color: "#9AAABB" }}><X size={12} /></button>
                </div>
              ) : (
                <UploadButton label="Upload" onUpload={file => setForm(f => ({ ...f, passportCopy2: file.name }))} />
              )}
            </div>
          </div>
        </div>

        {/* ── Addresses ── */}
        <div>
          <SectionHeader title="Addresses" />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <Textarea label="Home Address" value={form.address} onChange={s("address")} rows={3} />
            <Textarea label="Business Address" value={form.businessAddress} onChange={s("businessAddress")} rows={3} />
          </div>
        </div>

        {/* ── Remarks ── */}
        <div>
          <SectionHeader title="Remarks" />
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <Textarea label="Special Remarks" value={form.notes} onChange={s("notes")} rows={3} />
            <Textarea label="Other Request" value={form.otherRequest} onChange={s("otherRequest")} rows={2} />
            <Textarea label="Remark" value={form.remark} onChange={s("remark")} rows={2} />
          </div>
        </div>

        {/* Buttons */}
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", paddingTop: 8, position: "sticky", bottom: 0, background: "#fff", paddingBottom: 8 }}>
          <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button type="submit" loading={saving}>
            {title.includes("Edit") ? "Save Changes" : "Create Customer"}
          </Button>
        </div>
      </form>
    </div>
  );
}

// ─── Detail View ──────────────────────────────────────────────────────────────
function Field({ icon: Icon, label, value }: { icon: any; label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "7px 0", borderBottom: "1px solid #F0F2F5" }}>
      <Icon size={13} style={{ color: "#9AAABB", marginTop: 2, flexShrink: 0 }} />
      <div>
        <div style={{ fontSize: 9, color: "#9AAABB", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 1 }}>{label}</div>
        <div style={{ fontSize: 13, color: "#1A2B4A", fontWeight: 500 }}>{value}</div>
      </div>
    </div>
  );
}

function formFromCustomer(c: any): FormType {
  return {
    surname: c.surname || "",
    otherName: c.otherName || "",
    dateOfBirth: c.dateOfBirth || "",
    phone: c.phone || "",
    email: c.email || "",
    bookingNames: Array.isArray(c.bookingNames) && c.bookingNames.length > 0 ? c.bookingNames : [EMPTY_BOOKING()],
    passportNumber: c.passportNumber || "",
    nationality: c.nationality || "",
    passportIssueDate: c.passportIssueDate || "",
    passportExpiryDate: c.passportExpiryDate || "",
    passportEndorsement: c.passportEndorsement || "",
    previousPassportNumbers: c.previousPassportNumbers || "",
    passportCopy1: c.passportCopy1 || "",
    passportCopy2: c.passportCopy2 || "",
    visas: Array.isArray(c.visas) ? c.visas : [],
    address: c.address || "",
    businessAddress: c.businessAddress || "",
    notes: c.notes || "",
    otherRequest: c.otherRequest || "",
    remark: c.remark || "",
  };
}

// ─── Customer Detail Drawer ───────────────────────────────────────────────────
function CustomerDrawer({ customer, onClose, onEdit, onDelete }: {
  customer: any; onClose: () => void;
  onEdit: () => void; onDelete: () => void;
}) {
  return (
    <>
      {/* Backdrop */}
      <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.4)", zIndex: 200, backdropFilter: "blur(2px)" }} />
      {/* Drawer */}
      <div style={{
        position: "fixed", top: 0, right: 0, bottom: 0, width: 420, zIndex: 201,
        background: "#fff", boxShadow: "-4px 0 32px rgba(0,0,0,0.12)",
        display: "flex", flexDirection: "column", overflowY: "auto",
      }}>
        {/* Top bar */}
        <div style={{ padding: "20px 22px 16px", borderBottom: "1px solid #F0F2F5", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
          <span style={{ fontSize: 15, fontWeight: 700, color: "#1A2B4A" }}>Customer Profile</span>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#9AAABB", padding: 4 }}><X size={18} /></button>
        </div>

        {/* Profile hero */}
        <div style={{ padding: "24px 22px 20px", borderBottom: "1px solid #F0F2F5", display: "flex", flexDirection: "column", alignItems: "center", gap: 12, background: "linear-gradient(160deg,#F8F9FA 0%,#fff 100%)" }}>
          <Avatar name={customer.name || "?"} size={72} />
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 18, fontWeight: 700, color: "#1A2B4A" }}>{customer.name}</div>
            {customer.nationality && (
              <div style={{ fontSize: 12, color: "#6B7A99", marginTop: 3, display: "flex", alignItems: "center", gap: 4, justifyContent: "center" }}>
                <Globe size={11} /> {customer.nationality}
              </div>
            )}
          </div>
          {customer.passportNumber && (
            <div style={{ background: "#EFF6FF", border: "1px solid #BFDBFE", borderRadius: 20, padding: "3px 12px", fontSize: 11, fontWeight: 600, color: "#2563EB", display: "flex", alignItems: "center", gap: 5 }}>
              🛂 {customer.passportNumber}
            </div>
          )}
          <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
            <button onClick={onEdit} style={{ display: "flex", alignItems: "center", gap: 5, padding: "8px 18px", borderRadius: 8, background: "#C9A84C", color: "#fff", border: "none", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
              <Pencil size={12} /> Edit
            </button>
            <button onClick={onDelete} style={{ display: "flex", alignItems: "center", gap: 5, padding: "8px 18px", borderRadius: 8, background: "#FEF2F2", border: "1px solid #FCA5A5", color: "#DC2626", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
              <Trash2 size={12} /> Delete
            </button>
          </div>
        </div>

        {/* Detail body */}
        <div style={{ flex: 1, padding: "18px 22px", overflowY: "auto" }}>
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: "#C9A84C", textTransform: "uppercase", letterSpacing: "0.8px", marginBottom: 10 }}>Contact</div>
            <Field icon={Mail} label="Email" value={customer.email} />
            <Field icon={Phone} label="Phone" value={customer.phone} />
            <Field icon={User} label="Date of Birth" value={customer.dateOfBirth} />
            <Field icon={Globe} label="Nationality" value={customer.nationality} />
          </div>

          {(customer.passportNumber || customer.passportExpiryDate) && (
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: "#C9A84C", textTransform: "uppercase", letterSpacing: "0.8px", marginBottom: 10 }}>Passport</div>
              <Field icon={FileText} label="Passport Number" value={customer.passportNumber} />
              <Field icon={FileText} label="Issue Date" value={customer.passportIssueDate} />
              <Field icon={FileText} label="Expiry Date" value={customer.passportExpiryDate} />
              {customer.passportEndorsement && <Field icon={FileText} label="Endorsement" value={customer.passportEndorsement} />}
              {customer.previousPassportNumbers && <Field icon={FileText} label="Previous Passports" value={customer.previousPassportNumbers} />}
            </div>
          )}

          {Array.isArray(customer.visas) && customer.visas.length > 0 && (
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: "#C9A84C", textTransform: "uppercase", letterSpacing: "0.8px", marginBottom: 10 }}>
                Visas ({customer.visas.length})
              </div>
              {customer.visas.map((v: Visa, i: number) => (
                <div key={i} style={{ padding: "10px 12px", border: "1px solid #E5E7EB", borderRadius: 10, marginBottom: 8, background: "#F8F9FA" }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "#1A2B4A", marginBottom: 6 }}>{v.country}{v.visaType ? ` — ${v.visaType}` : ""}</div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "3px 10px", fontSize: 11, color: "#6B7A99" }}>
                    {v.visaNumber && <span>No: <b style={{ color: "#1A2B4A" }}>{v.visaNumber}</b></span>}
                    {v.nameOnVisa && <span>Name: <b style={{ color: "#1A2B4A" }}>{v.nameOnVisa}</b></span>}
                    {v.issueDate && <span>Issued: {v.issueDate}</span>}
                    {v.expiryDate && <span>Expires: {v.expiryDate}</span>}
                    {v.visaCategory && <span style={{ gridColumn: "span 2" }}>Category: {v.visaCategory}</span>}
                  </div>
                </div>
              ))}
            </div>
          )}

          {Array.isArray(customer.bookingNames) && customer.bookingNames.some((b: BookingName) => b.bookingName) && (
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: "#C9A84C", textTransform: "uppercase", letterSpacing: "0.8px", marginBottom: 10 }}>Booking Names</div>
              {customer.bookingNames.filter((b: BookingName) => b.bookingName).map((b: BookingName, i: number) => (
                <div key={i} style={{ fontSize: 13, color: "#1A2B4A", padding: "5px 0", borderBottom: "1px solid #F0F2F5", display: "flex", gap: 8 }}>
                  <span style={{ fontWeight: 600 }}>{b.bookingName}</span>
                  {b.airlineCode && <span style={{ color: "#9AAABB" }}>{b.airlineCode}</span>}
                  {b.frequentFlyerNo && <span style={{ color: "#9AAABB" }}>FF: {b.frequentFlyerNo}</span>}
                </div>
              ))}
            </div>
          )}

          {(customer.address || customer.businessAddress) && (
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: "#C9A84C", textTransform: "uppercase", letterSpacing: "0.8px", marginBottom: 10 }}>Addresses</div>
              <Field icon={MapPin} label="Home Address" value={customer.address} />
              <Field icon={MapPin} label="Business Address" value={customer.businessAddress} />
            </div>
          )}

          {(customer.notes || customer.otherRequest || customer.remark) && (
            <div>
              <div style={{ fontSize: 10, fontWeight: 700, color: "#C9A84C", textTransform: "uppercase", letterSpacing: "0.8px", marginBottom: 10 }}>Remarks</div>
              {customer.notes && <Field icon={FileText} label="Special Remarks" value={customer.notes} />}
              {customer.otherRequest && <Field icon={FileText} label="Other Request" value={customer.otherRequest} />}
              {customer.remark && <Field icon={FileText} label="Remark" value={customer.remark} />}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

// ─── Customer Card ────────────────────────────────────────────────────────────
function CustomerCard({ customer, onView }: { customer: any; onView: () => void }) {
  const visaCount = Array.isArray(customer.visas) ? customer.visas.length : 0;
  const hasPassport = !!customer.passportNumber;

  return (
    <div style={{
      background: "#fff", borderRadius: 16, border: "1px solid #E8ECF2",
      boxShadow: "0 2px 8px rgba(0,0,0,0.05)", padding: "22px 22px 18px",
      display: "flex", flexDirection: "column", gap: 0,
      transition: "box-shadow 0.15s, transform 0.15s",
    }}
      onMouseEnter={e => { (e.currentTarget as HTMLDivElement).style.boxShadow = "0 6px 24px rgba(0,0,0,0.10)"; (e.currentTarget as HTMLDivElement).style.transform = "translateY(-2px)"; }}
      onMouseLeave={e => { (e.currentTarget as HTMLDivElement).style.boxShadow = "0 2px 8px rgba(0,0,0,0.05)"; (e.currentTarget as HTMLDivElement).style.transform = "translateY(0)"; }}
    >
      {/* Top: Avatar + Name + nationality */}
      <div style={{ display: "flex", alignItems: "flex-start", gap: 14, marginBottom: 14 }}>
        <Avatar name={customer.name || "?"} size={54} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: "#1A2B4A", marginBottom: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {customer.name || "—"}
          </div>
          {customer.nationality && (
            <div style={{ fontSize: 12, color: "#6B7A99", display: "flex", alignItems: "center", gap: 4, marginBottom: 6 }}>
              <Globe size={11} /> {customer.nationality}
            </div>
          )}
          {/* Status badge */}
          <div style={{
            display: "inline-flex", alignItems: "center", gap: 4,
            padding: "2px 10px", borderRadius: 20, fontSize: 10, fontWeight: 700,
            background: hasPassport ? "#DCFCE7" : "#FEF9EC",
            color: hasPassport ? "#16A34A" : "#B45309",
            border: `1px solid ${hasPassport ? "#BBF7D0" : "#FDE68A"}`,
          }}>
            <span style={{ width: 5, height: 5, borderRadius: "50%", background: hasPassport ? "#16A34A" : "#D97706", display: "inline-block" }} />
            {hasPassport ? "PASSPORT ON FILE" : "NO PASSPORT"}
          </div>
        </div>
      </div>

      {/* Divider */}
      <div style={{ height: 1, background: "#F0F2F5", margin: "0 0 14px" }} />

      {/* Info section label */}
      <div style={{ fontSize: 9, fontWeight: 700, color: "#9AAABB", textTransform: "uppercase", letterSpacing: "0.7px", marginBottom: 8 }}>Details</div>

      {/* Info rows */}
      <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 14 }}>
        {customer.dateOfBirth && (
          <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, color: "#4B5563" }}>
            <User size={12} style={{ color: "#9AAABB", flexShrink: 0 }} />
            <span style={{ color: "#9AAABB" }}>DOB:</span>
            <span style={{ fontWeight: 600, color: "#1A2B4A" }}>{customer.dateOfBirth}</span>
          </div>
        )}
        {customer.phone && (
          <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, color: "#4B5563" }}>
            <Phone size={12} style={{ color: "#9AAABB", flexShrink: 0 }} />
            <span style={{ fontWeight: 500, color: "#1A2B4A" }}>{customer.phone}</span>
          </div>
        )}
        {customer.email && (
          <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, color: "#4B5563", overflow: "hidden" }}>
            <Mail size={12} style={{ color: "#9AAABB", flexShrink: 0 }} />
            <span style={{ fontWeight: 500, color: "#1A2B4A", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{customer.email}</span>
          </div>
        )}
      </div>

      {/* Tags: passport + visas */}
      <div style={{ fontSize: 9, fontWeight: 700, color: "#9AAABB", textTransform: "uppercase", letterSpacing: "0.7px", marginBottom: 8 }}>Focus Area</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 18 }}>
        {hasPassport && (
          <span style={{ padding: "3px 10px", borderRadius: 6, background: "#EFF6FF", color: "#2563EB", fontSize: 11, fontWeight: 600, border: "1px solid #DBEAFE" }}>
            🛂 {customer.passportNumber}
          </span>
        )}
        {customer.passportExpiryDate && (
          <span style={{ padding: "3px 10px", borderRadius: 6, background: "#F0FDF4", color: "#16A34A", fontSize: 11, fontWeight: 600, border: "1px solid #BBF7D0" }}>
            Exp: {customer.passportExpiryDate}
          </span>
        )}
        {visaCount > 0 && (
          <span style={{ padding: "3px 10px", borderRadius: 6, background: "#FDF4FF", color: "#9333EA", fontSize: 11, fontWeight: 600, border: "1px solid #E9D5FF" }}>
            {visaCount} Visa{visaCount > 1 ? "s" : ""}
          </span>
        )}
        {!hasPassport && visaCount === 0 && (
          <span style={{ padding: "3px 10px", borderRadius: 6, background: "#F9FAFB", color: "#9AAABB", fontSize: 11, border: "1px solid #E5E7EB" }}>
            No documents
          </span>
        )}
      </div>

      {/* Footer stats */}
      <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 16, fontSize: 12, color: "#6B7A99" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
          <FileText size={13} style={{ color: "#9AAABB" }} />
          <span style={{ fontWeight: 600, color: "#1A2B4A" }}>{visaCount}</span> Visa{visaCount !== 1 ? "s" : ""}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
          <Globe size={13} style={{ color: "#9AAABB" }} />
          <span style={{ fontWeight: 600, color: "#1A2B4A" }}>{customer.nationality || "—"}</span>
        </div>
      </div>

      {/* View Details button */}
      <button onClick={onView} style={{
        width: "100%", padding: "10px", border: "none", borderRadius: 10,
        background: "linear-gradient(135deg, #1A2B4A 0%, #2C3E6B 100%)",
        color: "#fff", fontSize: 13, fontWeight: 600, cursor: "pointer",
        display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
        transition: "opacity 0.15s",
      }}
        onMouseEnter={e => (e.currentTarget.style.opacity = "0.85")}
        onMouseLeave={e => (e.currentTarget.style.opacity = "1")}
      >
        View Details
      </button>
    </div>
  );
}

// ─── Form Modal (overlay) ─────────────────────────────────────────────────────
function FormModal({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.4)", zIndex: 300, backdropFilter: "blur(2px)" }} />
      <div style={{
        position: "fixed", top: 0, right: 0, bottom: 0, width: 560, zIndex: 301,
        background: "#fff", boxShadow: "-4px 0 32px rgba(0,0,0,0.14)",
        display: "flex", flexDirection: "column", overflow: "hidden",
      }}>
        {children}
      </div>
    </>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function CustomersPage() {
  const qc = useQueryClient();
  const [selected, setSelected] = useState<any | null>(null);
  const [mode, setMode] = useState<"grid" | "add" | "edit">("grid");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [filterNationality, setFilterNationality] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["customers"],
    queryFn: async () => (await api.customers.$get()).json(),
  });

  const create = useMutation({
    mutationFn: async (body: FormType) => (await api.customers.$post({ json: body as any })).json(),
    onSuccess: (res: any) => {
      qc.invalidateQueries({ queryKey: ["customers"] });
      setMode("grid");
      if (res.customer) { setSelected(res.customer); setDrawerOpen(true); }
    },
  });

  const update = useMutation({
    mutationFn: async ({ id, body }: { id: number; body: FormType }) =>
      (await api.customers[":id"].$put({ param: { id: String(id) }, json: body as any })).json(),
    onSuccess: (res: any) => {
      qc.invalidateQueries({ queryKey: ["customers"] });
      setMode("grid");
      if (res.customer) { setSelected(res.customer); setDrawerOpen(true); }
    },
  });

  const remove = useMutation({
    mutationFn: async (id: number) => (await api.customers[":id"].$delete({ param: { id: String(id) } })).json(),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["customers"] }); setSelected(null); setDrawerOpen(false); setMode("grid"); },
  });

  const customers: any[] = (data as any)?.customers ?? [];

  const filtered = customers.filter((c: any) => {
    const q = search.toLowerCase();
    const matchSearch = !q ||
      c.name?.toLowerCase().includes(q) ||
      (c.email ?? "").toLowerCase().includes(q) ||
      (c.phone ?? "").includes(q) ||
      (c.passportNumber ?? "").toLowerCase().includes(q) ||
      (c.nationality ?? "").toLowerCase().includes(q);
    const matchNat = !filterNationality || c.nationality === filterNationality;
    return matchSearch && matchNat;
  });

  const selectedCurrent = selected ? (customers.find((c: any) => c.id === selected.id) ?? selected) : null;
  const nationalities = [...new Set(customers.map((c: any) => c.nationality).filter(Boolean))];

  return (
    <Layout>
      <div style={{ minHeight: "100%", background: "#F4F6F9" }}>

        {/* ── Top header bar ── */}
        <div style={{ background: "#fff", borderBottom: "1px solid #E8ECF2", padding: "0 28px", display: "flex", alignItems: "center", justifyContent: "space-between", height: 64, flexShrink: 0 }}>
          {/* Search */}
          <div style={{ position: "relative", width: 280 }}>
            <Search size={14} style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", color: "#9AAABB" }} />
            <input
              placeholder="Search customers..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ width: "100%", padding: "9px 12px 9px 34px", border: "1px solid #E5E7EB", borderRadius: 10, fontSize: 13, color: "#1A2B4A", outline: "none", background: "#F8F9FA", boxSizing: "border-box" }}
            />
          </div>

          {/* Right: filters + button */}
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <select value={filterNationality} onChange={e => setFilterNationality(e.target.value)}
              style={{ padding: "8px 12px", border: "1px solid #E5E7EB", borderRadius: 10, fontSize: 13, color: "#1A2B4A", background: "#F8F9FA", cursor: "pointer", outline: "none" }}>
              <option value="">All Nationalities</option>
              {nationalities.map(n => <option key={n} value={n}>{n}</option>)}
            </select>
            <button onClick={() => { setMode("add"); setDrawerOpen(false); }}
              style={{ display: "flex", alignItems: "center", gap: 6, padding: "9px 20px", borderRadius: 10, background: "#C9A84C", color: "#fff", border: "none", fontSize: 13, fontWeight: 700, cursor: "pointer", boxShadow: "0 2px 8px rgba(201,168,76,0.35)", whiteSpace: "nowrap" }}>
              <Plus size={14} /> Add Customer
            </button>
          </div>
        </div>

        {/* ── Page body ── */}
        <div style={{ padding: "24px 28px" }}>

          {/* Page title + stats row */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 22 }}>
            <div>
              <h1 style={{ fontSize: 22, fontWeight: 800, color: "#1A2B4A", margin: 0 }}>Customers</h1>
              <p style={{ fontSize: 13, color: "#6B7A99", margin: "3px 0 0" }}>Manage your client database</p>
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <StatPill icon={Users} label="Total" value={customers.length} color="#2563EB" />
              <StatPill icon={FileText} label="With Passport" value={customers.filter((c: any) => c.passportNumber).length} color="#16A34A" />
              <StatPill icon={Globe} label="Nationalities" value={nationalities.length} color="#C9A84C" />
            </div>
          </div>

          {/* Card grid */}
          {isLoading ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 18 }}>
              {[...Array(6)].map((_, i) => (
                <div key={i} style={{ background: "#fff", borderRadius: 16, border: "1px solid #E8ECF2", padding: 22, height: 280 }}>
                  <div style={{ display: "flex", gap: 12, marginBottom: 16 }}>
                    <div style={{ width: 54, height: 54, borderRadius: "50%", background: "#F0F2F5" }} />
                    <div style={{ flex: 1 }}>
                      <div style={{ height: 14, width: "60%", background: "#F0F2F5", borderRadius: 4, marginBottom: 8 }} />
                      <div style={{ height: 10, width: "40%", background: "#F0F2F5", borderRadius: 4 }} />
                    </div>
                  </div>
                  <div style={{ height: 1, background: "#F0F2F5", marginBottom: 14 }} />
                  <div style={{ height: 10, width: "80%", background: "#F0F2F5", borderRadius: 4, marginBottom: 8 }} />
                  <div style={{ height: 10, width: "65%", background: "#F0F2F5", borderRadius: 4, marginBottom: 8 }} />
                  <div style={{ height: 10, width: "70%", background: "#F0F2F5", borderRadius: 4 }} />
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "80px 0", color: "#9AAABB" }}>
              <div style={{ width: 64, height: 64, borderRadius: "50%", background: "#F4F6F9", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 16 }}>
                <Users size={28} style={{ color: "#D1D5DB" }} />
              </div>
              <div style={{ fontSize: 15, fontWeight: 600, color: "#6B7A99", marginBottom: 4 }}>
                {search || filterNationality ? "No customers match your search" : "No customers yet"}
              </div>
              <div style={{ fontSize: 13 }}>
                {search || filterNationality ? "Try adjusting your filters" : "Click \"Add Customer\" to get started"}
              </div>
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 18 }}>
              {filtered.map((c: any) => (
                <CustomerCard key={c.id} customer={c} onView={() => { setSelected(c); setDrawerOpen(true); }} />
              ))}
            </div>
          )}
        </div>

        {/* ── Detail Drawer ── */}
        {drawerOpen && selectedCurrent && mode === "grid" && (
          <CustomerDrawer
            customer={selectedCurrent}
            onClose={() => setDrawerOpen(false)}
            onEdit={() => { setMode("edit"); setDrawerOpen(false); }}
            onDelete={() => { if (confirm(`Delete ${selectedCurrent.name}?`)) remove.mutate(selectedCurrent.id); }}
          />
        )}

        {/* ── Add Form Modal ── */}
        {mode === "add" && (
          <FormModal>
            <CustomerForm initial={emptyForm()} title="Add New Customer"
              onSubmit={f => create.mutate(f)} onCancel={() => setMode("grid")} saving={create.isPending} />
          </FormModal>
        )}

        {/* ── Edit Form Modal ── */}
        {mode === "edit" && selectedCurrent && (
          <FormModal>
            <CustomerForm initial={formFromCustomer(selectedCurrent)} title={`Edit — ${selectedCurrent.name}`}
              onSubmit={f => update.mutate({ id: selectedCurrent.id, body: f })}
              onCancel={() => { setMode("grid"); setDrawerOpen(true); }} saving={update.isPending} />
          </FormModal>
        )}
      </div>
    </Layout>
  );
}
