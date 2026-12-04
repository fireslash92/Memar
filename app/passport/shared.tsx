import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FileText } from "lucide-react";
import QRCode from "../../lib/passport-qr";
import { apiFetch, request } from "../firebase";
import { Notice } from "../ui";

export function qrDataUrl(value: string) {
  const code = new QRCode(-1, 1); code.addData(value); code.make();
  const size = code.modules.length + 8;
  const path = code.modules.flatMap((row, y) => row.map((dark, x) => dark ? "M" + (x + 4) + " " + (y + 4) + "h1v1h-1z" : "")).join("");
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 ' + size + " " + size + '" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="' + path + '" fill="#000"/></svg>');
}

// PNG for print shops: the SVG code drawn on a canvas at 1200 px, with a white quiet zone.
export async function downloadQrPng(svgUrl: string, name: string) {
  const img = new Image(); img.src = svgUrl; await img.decode();
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = 1200;
  const g = canvas.getContext("2d"); if (!g) throw new Error("تعذّر إنشاء الصورة.");
  g.imageSmoothingEnabled = false; g.fillStyle = "#fff"; g.fillRect(0, 0, 1200, 1200); g.drawImage(img, 0, 0, 1200, 1200);
  const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, "image/png"));
  if (!blob) throw new Error("تعذّر إنشاء الصورة.");
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// Prints one sheet (violation notice or site board) without the rest of the page.
export function PrintSheet({ children, onDone }: { children: ReactNode; onDone: () => void }) {
  useEffect(() => {
    document.body.classList.add("printing-sheet");
    const done = () => { document.body.classList.remove("printing-sheet"); onDone(); };
    window.addEventListener("afterprint", done, { once: true });
    const t = setTimeout(() => window.print(), 150);
    return () => { clearTimeout(t); window.removeEventListener("afterprint", done); document.body.classList.remove("printing-sheet"); };
  }, [onDone]);
  return createPortal(<div className="print-sheet-host" dir="rtl">{children}</div>, document.body);
}
export function SheetHead({ title, subtitle }: { title: string; subtitle?: string }) {
  return <div className="sheet-head"><img src="./buraimi-logo.png" alt="محافظة البريمي" style={{ height: 70 }} /><div style={{ textAlign: "start" }}><h2 style={{ color: "#000" }}>{title}</h2>{subtitle && <p>{subtitle}</p>}<p>منصة مِعمار للرقابة الإنشائية</p></div></div>;
}

export function Attachment({ endpoint, id, name }: { endpoint: string; id: string; name: string }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function download() {
    if (busy) return; setBusy(true); setError("");
    try {
      const res = await apiFetch(endpoint + "/files/" + encodeURIComponent(id), { cache: "no-store" });
      if (!res.ok) { const d = await res.json().catch(() => null) as { error?: string } | null; throw new Error(d?.error || "تعذّر تنزيل المرفق."); }
      const url = URL.createObjectURL(await res.blob()), a = document.createElement("a");
      a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) { setError(e instanceof TypeError ? "تعذّر الاتصال لتنزيل المرفق." : (e as Error).message); } finally { setBusy(false); }
  }
  return <span><button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={download}><FileText aria-hidden="true" />{busy ? "جارٍ التنزيل…" : name}<span className="sr-only"> (تنزيل المرفق)</span></button>{error && <Notice kind="error">{error}</Notice>}</span>;
}

// Sends an event as multipart form data so an attachment can travel with it.
export async function postEvent(endpoint: string, fields: Record<string, string | null | undefined>, file?: File | null) {
  if (file && file.size > 5 * 1024 * 1024) throw new Error("الحد الأقصى لحجم المرفق ٥ ميغابايت.");
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) if (v != null && v !== "") body.set(k, v);
  if (file && file.size) body.set("file", file);
  return request<{ id: string }>(endpoint + "/events", { method: "POST", body });
}
export function FileField({ label = "إرفاق صور أو مستندات (اختياري)" }: { label?: string }) {
  return <label className="field"><span>{label}</span><input name="file" type="file" accept="application/pdf,image/jpeg,image/png" /><small>صورة JPG أو PNG أو ملف PDF حتى ٥ ميغابايت.</small></label>;
}
export const fileOf = (f: FormData) => { const v = f.get("file"); return v instanceof File && v.size ? v : null; };
export const str = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" ? v.trim() : ""; };
