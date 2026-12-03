import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode, type KeyboardEvent } from "react";
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X, Inbox } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Tone } from "./model";

export function BrandMark({ size = 42 }: { size?: number }) {
  return <svg className="brand-mark" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
    <rect width="64" height="64" rx="15" fill="#31499B" />
    <g fill="none" stroke="#fff" strokeWidth="3.6" strokeLinejoin="round"><path d="M11 52V30l12-8v22l9 5V14l12-7v32l9-6v15L32 62" /></g>
    <path d="M44 8a20 20 0 0 1 12 10" stroke="#4DBB92" strokeWidth="3.6" strokeLinecap="round" fill="none" />
  </svg>;
}
export function Brand({ caption = "منصة الرقابة الإنشائية الذكية" }: { caption?: string }) {
  return <span className="brand"><BrandMark /><span><b>مِعمار</b><small>{caption}</small></span></span>;
}
export function GovLogo({ height = 52 }: { height?: number }) {
  return <span className="gov-chip"><img src="./buraimi-mark.png" alt="شعار محافظة البريمي" height={height} width={Math.round(height * 563 / 324)} /></span>;
}

export function Badge({ tone, children, plain }: { tone: Tone | "blue"; children: ReactNode; plain?: boolean }) {
  return <span className={"badge tone-" + tone + (plain ? " plain" : "")}>{children}</span>;
}
const noticeIcons = { info: Info, error: AlertCircle, success: CheckCircle2, warn: TriangleAlert };
export function Notice({ kind = "info", children, action }: { kind?: keyof typeof noticeIcons; children: ReactNode; action?: ReactNode }) {
  const Icon = noticeIcons[kind];
  return <div className={"notice " + kind} role={kind === "error" ? "alert" : undefined}><Icon aria-hidden="true" /><div>{children}</div>{action}</div>;
}
export function Empty({ icon: Icon = Inbox, title, children }: { icon?: LucideIcon; title: string; children?: ReactNode }) {
  return <div className="empty"><Icon aria-hidden="true" /><b>{title}</b>{children && <span>{children}</span>}</div>;
}
export function Loading({ label = "جارٍ التحميل…", rows = 3 }: { label?: string; rows?: number }) {
  return <div role="status" aria-live="polite" className="stack"><span className="sr-only">{label}</span>{Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton" style={{ height: 22 + (i % 2) * 14 }} />)}</div>;
}
export function Bar({ value, brand, label }: { value: number; brand?: boolean; label: string }) {
  const v = Math.max(0, Math.min(100, value || 0));
  return <div className={"bar" + (brand ? " brand" : "")} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={v} aria-label={label}><i style={{ width: v + "%" }} /></div>;
}

// Modal dialog on the native <dialog>: focus is trapped and Esc closes it.
export function Dialog({ title, kicker, onClose, children, footer, wide }: { title: string; kicker?: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  const opener = useRef<Element | null>(null);
  useEffect(() => {
    opener.current = document.activeElement; const d = ref.current; d?.showModal();
    return () => { d?.close(); (opener.current as HTMLElement | null)?.focus?.(); };
  }, []);
  return <dialog ref={ref} className={"dialog" + (wide ? " wide" : "")} aria-labelledby={id} onCancel={e => { e.preventDefault(); onClose(); }}>
    <div className="dialog-head"><div>{kicker && <small className="muted">{kicker}</small>}<h2 id={id}>{title}</h2></div><button type="button" className="icon-btn" aria-label="إغلاق" onClick={onClose}><X /></button></div>
    <div className="dialog-body">{children}</div>
    {footer && <div className="dialog-foot">{footer}</div>}
  </dialog>;
}

// Accessible tabs (WAI-ARIA tabs pattern with arrow-key navigation).
export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { id: T; name: string; icon?: LucideIcon; count?: number }[]; value: T; onChange: (t: T) => void; label: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  function key(e: KeyboardEvent, i: number) {
    // In RTL, ArrowLeft moves to the next tab.
    const step = e.key === "ArrowLeft" ? 1 : e.key === "ArrowRight" ? -1 : 0;
    let next = step ? (i + step + tabs.length) % tabs.length : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : -1;
    if (next < 0) return; e.preventDefault(); onChange(tabs[next].id); refs.current[next]?.focus();
  }
  return <div className="tabs" role="tablist" aria-label={label}>{tabs.map((t, i) => {
    const Icon = t.icon;
    return <button key={t.id} ref={el => { refs.current[i] = el; }} role="tab" id={"tab-" + t.id} aria-controls={"panel-" + t.id} aria-selected={value === t.id} tabIndex={value === t.id ? 0 : -1} onKeyDown={e => key(e, i)} onClick={() => onChange(t.id)}>
      {Icon && <Icon aria-hidden="true" />}{t.name}{t.count != null && <span className="count">{t.count}</span>}
    </button>;
  })}</div>;
}

// Polite toasts for confirmations; errors stay inline next to the form that failed.
const ToastContext = createContext<(text: string) => void>(() => undefined);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; text: string }[]>([]);
  const show = useCallback((text: string) => {
    const id = Date.now() + Math.random(); setItems(v => [...v.slice(-2), { id, text }]);
    window.setTimeout(() => setItems(v => v.filter(i => i.id !== id)), 5000);
  }, []);
  return <ToastContext.Provider value={show}>{children}<div className="toast-region" role="status" aria-live="polite">{items.map(i => <div className="toast" key={i.id}>{i.text}</div>)}</div></ToastContext.Provider>;
}
export const useToast = () => useContext(ToastContext);

export function useTheme() {
  const [theme, setTheme] = useState<string>(() => { try { return localStorage.getItem("mimar-theme") || ""; } catch { return ""; } });
  useEffect(() => {
    if (theme) document.documentElement.dataset.theme = theme; else delete document.documentElement.dataset.theme;
    try { if (theme) localStorage.setItem("mimar-theme", theme); else localStorage.removeItem("mimar-theme"); } catch { /* storage may be blocked */ }
  }, [theme]);
  const dark = theme ? theme === "dark" : typeof matchMedia !== "undefined" && matchMedia("(prefers-color-scheme: dark)").matches;
  return { dark, toggle: () => setTheme(dark ? "light" : "dark") };
}

// Small helper to run an async action with busy and error state.
export function useAction() {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const run = useCallback(async (fn: () => Promise<void>) => {
    if (busy) return; setBusy(true); setError("");
    try { await fn(); } catch (e) { setError((e as Error).message || "تعذّر إتمام العملية."); } finally { setBusy(false); }
  }, [busy]);
  return { busy, error, setError, run };
}

export function downloadFile(name: string, content: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a"); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
// CSV with BOM opens with Arabic intact in Excel.
export function toCsv(rows: (string | number | null | undefined)[][]) {
  return "﻿" + rows.map(r => r.map(v => { const s = v == null ? "" : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(",")).join("\r\n");
}
