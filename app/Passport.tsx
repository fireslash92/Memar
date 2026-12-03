"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { ArrowRight, Building2, ClipboardCheck, FileText, MapPin, Printer, ShieldCheck, Users } from "lucide-react";
import QRCode from "../lib/passport-qr";
import VisitDraft, { removeVisitDraft } from "./VisitDraft";
import FieldAssist from "./FieldAssist";
import { apiFetch } from "./firebase";
import "./passport.css";

const roleNames = { engineer: "مهندس البلدية", contractor: "المقاول", consultant: "الاستشاري", owner: "المالك" };
const eventNames = { visit: "زيارة ميدانية", violation: "مخالفة فنية", warning: "إنذار فني", correction: "تقديم معالجة", approve: "اعتماد المعالجة", reject: "إعادة المعالجة", report: "تقرير استشاري", message: "رسالة" };
const statusNames: Record<string, string> = { open: "قائمة", pending: "بانتظار مراجعة المهندس", closed: "مغلقة" };
type Role = keyof typeof roleNames;
type Kind = keyof typeof eventNames;
type Project = {
  id: string; name: string; permit: string; wilaya: string; area: string; plot: string;
  owner: string; contractor: string; consultant: string; stage: string; status: string;
  lat: number | null; lng: number | null; demo: boolean; canSimulate: boolean; role: Role; visits: number; issues: number;
};
type Entry = { id: string; type: Kind; body: string; author: string; createdAt: string; due?: string; ref?: string; status?: string; attachment?: string };
type Member = { email: string; role: Role };
type RecordData = { project: Project; events: Entry[]; members: Member[] };
type Props = { id: string; onBack: () => void; onChange: () => void };
type Tab = "timeline" | "passport" | "share";
const taskChoices: Record<Role, Kind[]> = {
  engineer: ["visit", "warning", "violation", "approve", "reject", "message"],
  owner: ["message"], consultant: ["report", "message"], contractor: ["correction", "message"]
};
const auditPoints = ["إجراءات الشروع في البناء", "سداد مبلغ التأمين", "الالتزام بالمخططات المعتمدة", "الاشتراطات الفنية"];

function dateLabel(value: string, withTime = true) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : new Intl.DateTimeFormat("ar-OM", {
    day: "numeric", month: "long", year: "numeric", ...(withTime ? { hour: "2-digit", minute: "2-digit" } as const : {}), timeZone: "Asia/Muscat"
  }).format(d);
}
async function request<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  const response = await apiFetch(url, { cache: "no-store", ...init });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = result && typeof result === "object" && "error" in result ? result.error : "";
    throw new Error(typeof error === "string" && error ? error : "تعذّر إتمام الطلب. تحقق من الاتصال وأعد المحاولة.");
  }
  return result as T;
}
function makeQr(value: string) {
  const code = new QRCode(-1, 0);
  code.addData(value);
  code.make();
  const size = code.modules.length + 8;
  const path = code.modules.flatMap((row, y) => row.map((dark, x) => dark ? 'M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z' : "")).join("");
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 '+size+' '+size+'" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="'+path+'" fill="black"/></svg>';
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}
function Header({ onBack }: Pick<Props, "onBack">) {
  return <button className="pp-back" type="button" onClick={onBack}><ArrowRight size={18} aria-hidden="true"/>العودة إلى المشاريع</button>;
}
function ErrorNote({ children }: {children: string}) { return children ? <p className="pp-error" role="alert">{children}</p> : null; }
function PassportCode({ id, permit }: { id: string; permit: string }) {
  const [url, setUrl] = useState("");
  const [copyMessage, setCopyMessage] = useState("");
  useEffect(() => { const u = new URL(window.location.href); u.search = ""; u.hash = ""; u.searchParams.set("project", id); setUrl(u.href); }, [id]);
  const data = useMemo(() => url ? makeQr(url) : "", [url]);
  return <div className="pp-code"><div>{data && <img width="136" height="136" alt="رمز الاستجابة السريعة لجواز المبنى" src={data}/>}</div>
    <section><h3>رمز جواز المبنى</h3><p>يفتح الرمز سجل المشروع للمستخدمين المخوّلين بعد تسجيل الدخول.</p>
      <div className="pp-actions">{data && <a download={'Mimar-'+permit+'.svg'} href={data}>تنزيل الرمز</a>}
        <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopyMessage("نُسخ رابط الجواز."); } catch { setCopyMessage(url); } }}>نسخ الرابط</button>
      </div><p dir="auto" role="status">{copyMessage}</p>
    </section></div>;
}
function Attachment({ endpoint, id, filename }: { endpoint: string; id: string; filename: string }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function download() {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const res = await apiFetch(endpoint + "/files/" + encodeURIComponent(id), { cache: "no-store" });
      if (!res.ok) {
        const details = await res.json().catch(() => null);
        throw new Error(details && typeof details === "object" && "error" in details && typeof details.error === "string" ? details.error : "تعذّر تنزيل المرفق.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url; link.download = filename;
      document.body.append(link); link.click(); link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      setError(err instanceof TypeError ? "تعذّر الاتصال لتنزيل المرفق." : (err as Error).message);
    } finally { setBusy(false); }
  }
  return <><button type="button" className="pp-file" disabled={busy} aria-label={"تنزيل المرفق "+filename} onClick={download}><FileText size={16} aria-hidden="true"/>{busy ? "جارٍ التنزيل…" : filename}</button><ErrorNote>{error}</ErrorNote></>;
}
function NewEvent({ value, endpoint, done }: { value: RecordData; endpoint: string; done: () => Promise<void> }) {
  const p = value.project;
  const open = value.events.filter(e => (e.type === "violation" || e.type === "warning") && e.status === "open");
  const pending = value.events.filter(e => (e.type === "violation" || e.type === "warning") && e.status === "pending");
  const choices = taskChoices[p.role].filter(k => k === "correction" ? !!open.length : k === "approve" || k === "reject" ? !!pending.length : true);
  const [kind, setKind] = useState<Kind>(choices[0]);
  const selected = choices.includes(kind) ? kind : choices[0];
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [notesText, setNotesText] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const isIssue = selected === "violation" || selected === "warning";
  const references = selected === "correction" ? open : selected === "approve" || selected === "reject" ? pending : null;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (busy) return;
    const form = e.currentTarget;
    const f = new FormData(form); const file = f.get("file");
    if (file instanceof File && file.size > 5 * 1024 * 1024) { setError("الحد الأقصى لحجم المرفق ٥ ميغابايت."); return; }
    const notes = String(f.get("body") || "").trim();
    if (!notes) { setError("أدخل تفاصيل الإجراء."); return; }
    const body: string[] = [];
    if (selected === "visit") {
      body.push("نوع الزيارة: " + f.get("visitKind"), "المرحلة: " + f.get("stage"));
      auditPoints.forEach((label, i) => body.push(label + ": " + f.get("check"+i)));
      body.push("نتيجة الزيارة: " + f.get("result"));
    }
    if (isIssue) body.push("درجة الخطورة: " + f.get("severity"), "المعالجة المطلوبة: " + String(f.get("remedy")).trim());
    body.push(notes);
    const payload = new FormData();
    payload.set("type", selected); payload.set("body", body.join("\n"));
    for (const field of ["due", "ref"]) { const v = f.get(field); if (v) payload.set(field, v); }
    if (file instanceof File && file.size) payload.set("file", file);
    setBusy(true); setError("");
    try {
      await request(endpoint + "/events", { method: "POST", body: payload });
      if (selected === "visit") await removeVisitDraft(p.id).catch(() => undefined);
      form.reset(); setNotesText(""); await done();
    } catch (err) { setError(err instanceof TypeError ? "تعذّر الاتصال. تفاصيل الإجراء ما زالت في النموذج. أعد المحاولة عند عودة الاتصال." : (err as Error).message); }
    finally { setBusy(false); }
  }
  return <form className="pp-form" ref={formRef} onSubmit={submit}>
    <label>الإجراء<select value={selected} onChange={e => {setKind(e.target.value as Kind); setError(""); setNotesText("");}}>{choices.map(k => <option key={k} value={k}>{eventNames[k]}</option>)}</select></label>
    <div key={selected} className="pp-fields">
      {selected === "visit" && <><div className="pp-input-row"><label>نوع الزيارة<select name="visitKind"><option>زيارة دورية</option><option>زيارة متابعة</option><option>زيارة بناءً على بلاغ</option></select></label>
      <label>المرحلة الإنشائية<input name="stage" defaultValue={p.stage} required maxLength={100}/></label></div>
      <fieldset><legend>قائمة التحقق الميدانية</legend><div className="pp-checks">{auditPoints.map((point, i) => <label key={point}>{point}<select name={"check"+i} defaultValue="" required><option value="" disabled>اختر الحالة</option><option>مستوفى</option><option>غير مستوفى</option><option>لا ينطبق</option><option>تعذّر التحقق</option></select></label>)}</div></fieldset>
      <label>نتيجة الزيارة<select name="result" defaultValue="" required><option value="" disabled>اختر النتيجة</option><option>مستوفٍ للاشتراطات</option><option>يتطلب إجراءً تصحيحيًا</option><option>يتطلب زيارة متابعة</option></select></label></>}
      {isIssue && <><div className="pp-input-row"><label>درجة الخطورة<select name="severity"><option>متوسطة</option><option>منخفضة</option><option>مرتفعة</option></select></label>
      <label>آخر موعد للمعالجة<input name="due" required type="date"/></label></div>
      <label>المعالجة المطلوبة<input name="remedy" maxLength={300} required/></label></>}
      {references && <label>الإنذار أو المخالفة المرتبطة<select name="ref" required defaultValue=""><option value="" disabled>اختر الإجراء المرجعي</option>{references.map(entry => <option key={entry.id} value={entry.id}>{eventNames[entry.type]} · {dateLabel(entry.createdAt, false)} · {entry.body.slice(-60)}</option>)}</select></label>}
      <label>{selected === "report" ? "نص التقرير الاستشاري" : selected === "message" ? "نص الرسالة" : "التفاصيل والملاحظات"}<textarea name="body" value={notesText} onChange={e => setNotesText(e.target.value)} maxLength={2500} rows={3} required/></label>
      {selected === "visit" && <FieldAssist body={notesText} onText={text => setNotesText(text.slice(0,2500))}/>}
      <label>مرفق اختياري<input name="file" type="file" accept="application/pdf,image/jpeg,image/png"/><small>صورة JPG أو PNG أو مستند PDF حتى ٥ ميغابايت.</small></label>
    </div>{selected === "visit" && <VisitDraft id={p.id} formRef={formRef} onNotes={setNotesText}/>}<ErrorNote>{error}</ErrorNote><button className="pp-primary" disabled={busy}>{busy ? "جارٍ الحفظ…" : "حفظ الإجراء"}</button>
  </form>;
}
function Share({ members, endpoint, done }: { members: Member[]; endpoint: string; done: () => Promise<void> }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [confirm, setConfirm] = useState("");
  async function change(method: string, email: string, role?: string, form?: HTMLFormElement) {
    if (busy) return; setBusy(true); setError("");
    try { await request(endpoint + "/members", {method, headers: {"Content-Type":"application/json"}, body: JSON.stringify({email, role})}); form?.reset(); setConfirm(""); await done(); }
    catch (err) {setError((err as Error).message);} finally { setBusy(false); }
  }
  return <section className="pp-box"><h2><Users aria-hidden="true"/>مشاركة المشروع</h2><p>امنح أحد أطراف المشروع صلاحية الوصول باستخدام البريد المرتبط بحسابه، ثم أرسل إليه رابط الجواز. يسجّل المشارك الدخول بالبريد الذي منحته الصلاحية.</p>
    <form className="pp-form" onSubmit={e => {e.preventDefault(); const f = new FormData(e.currentTarget); void change("POST", String(f.get("email")).trim(), String(f.get("role")), e.currentTarget);}}>
      <div className="pp-input-row"><label>البريد الإلكتروني<input type="email" dir="ltr" name="email" required autoComplete="email" maxLength={254}/></label><label>دور المستخدم<select name="role"><option value="contractor">المقاول</option><option value="consultant">الاستشاري</option><option value="owner">المالك</option></select></label></div>
      <button className="pp-primary" disabled={busy}>حفظ الصلاحية</button>
    </form><ErrorNote>{error}</ErrorNote>
    <h3>المستخدمون المخوّلون</h3>{members.length === 0 ? <p>لم تُمنح صلاحيات إضافية لهذا المشروع بعد.</p> : <ul className="pp-members">{members.map(m => <li key={m.email}><span><bdi>{m.email}</bdi><small>{roleNames[m.role]}</small></span>{confirm === m.email ? <div className="pp-actions"><button disabled={busy} onClick={() => change("DELETE", m.email)}>تأكيد الإلغاء</button><button onClick={() => setConfirm("")}>تراجع</button></div> : <button disabled={busy} onClick={() => setConfirm(m.email)} aria-label={"إلغاء صلاحية " + m.email}>إلغاء الصلاحية</button>}</li>)}</ul>}
  </section>;
}
export default function Passport({ id, onBack, onChange }: Props) {
  const [value, setValue] = useState<RecordData | null>(null), [failure, setFailure] = useState(""), [notice, setNotice] = useState("");
  const [tab, setTab] = useState<Tab>("timeline"), [editing, setEditing] = useState(false);
  const [switching, setSwitching] = useState(false);
  const sectionId = useId(); const endpoint = "/api/projects/" + encodeURIComponent(id);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const abort = new AbortController(); setValue(null); setNotice(""); setFailure(""); setTab("timeline"); setEditing(false);
    request<RecordData>(endpoint, { signal: abort.signal }).then(res => { if (!abort.signal.aborted) setValue(res); }).catch(e => { if (!abort.signal.aborted) setFailure(e.message); });
    return () => abort.abort();
  }, [endpoint, attempt]);
  const reload = useCallback(async () => {
    setNotice("تم الحفظ.");
    try { const fresh = await request<RecordData>(endpoint); setValue(fresh); setEditing(false); onChange(); }
    catch {setNotice("تم حفظ التغيير. أعد تحميل الصفحة لتحديث السجل.");}
  }, [endpoint, onChange]);
  if (!value) return <section className="pp" dir="rtl"><Header onBack={onBack}/>{failure ? <><ErrorNote>{failure}</ErrorNote><button onClick={() => setAttempt(v => v+1)}>إعادة المحاولة</button></> : <p role="status">جارٍ تحميل جواز المبنى…</p>}</section>;
  const {project:p, events, members} = value;
  const coords = Number.isFinite(p.lat) && Number.isFinite(p.lng);
  return <article className="pp" dir="rtl" aria-labelledby={sectionId}>
    <Header onBack={onBack}/>
    <header className="pp-title"><div><div className="pp-kicker"><Building2 size={18} aria-hidden="true"/>جواز السفر الرقمي للمبنى{p.demo ? <em>تجريبي</em> : null}</div><h1 id={sectionId}>{p.name}</h1><div className="pp-metadata"><span><MapPin size={15} aria-hidden="true"/>{[p.wilaya,p.area].filter(Boolean).join("، ")}</span><span>رقم الإباحة <bdi>{p.permit}</bdi></span></div></div><button className="pp-print" onClick={() => window.print()}><Printer size={18} aria-hidden="true"/>طباعة الجواز</button></header>
    <dl className="pp-summary">{[["حالة المشروع", p.status], ["المرحلة الإنشائية",p.stage], ["دورك في المشروع",roleNames[p.role]], ["الزيارات الميدانية",p.visits]].map(([key,v]) => <div key={key}><dt>{key}</dt><dd>{v ?? "—"}</dd></div>)}</dl>
    {p.canSimulate && <label className="pp-demo"><span>تجربة البوابات على هذا المشروع</span><select value={p.role} disabled={switching} onChange={async e => {
      setSwitching(true); setNotice("");
      try {await request(endpoint+"/demo-role",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({role:e.target.value})});setTab("timeline");await reload();}
      catch(err){setNotice((err as Error).message);}finally{setSwitching(false);}
    }}>{(Object.keys(roleNames) as Role[]).map(role => <option key={role} value={role}>{roleNames[role]}</option>)}</select></label>}
    <div className="pp-tabs" aria-label="أقسام جواز المبنى">{([["timeline","سجل الإجراءات"],["passport","بيانات الجواز"],...(p.role === "engineer" ? [["share","الصلاحيات"]] : [])] as [Tab,string][]).map(([key,text]) => <button type="button" key={key} aria-pressed={tab === key} onClick={() => {setTab(key); setNotice("");}}>{text}</button>)}</div>
    <div role="status" className="pp-notice">{notice}</div>
    <div className={"pp-printable " + (tab !== "passport" ? "pp-for-print" : "")}><section className="pp-box"><h2><ShieldCheck aria-hidden="true"/>بيانات الإباحة والمشروع</h2><dl className="pp-details">{[["رقم الإباحة",p.permit],["رقم القطعة",p.plot],["الولاية",p.wilaya],["المنطقة",p.area],["المالك",p.owner],["المقاول",p.contractor],["المكتب الاستشاري",p.consultant]].map(([k,v]) => <div key={k}><dt>{k}</dt><dd>{v || "غير مسجّل"}</dd></div>)}</dl>
      {coords && <a className="pp-map" href={'https://www.openstreetmap.org/?mlat='+p.lat+'&mlon='+p.lng+'#map=17/'+p.lat+'/'+p.lng} target="_blank" rel="noreferrer">عرض موقع المبنى على الخريطة</a>}
      <PassportCode id={id} permit={p.permit}/></section></div>
    {tab === "share" && p.role === "engineer" && <Share members={members} endpoint={endpoint} done={reload}/>}
    <section className={"pp-box pp-printable " + (tab !== "timeline" ? "pp-for-print" : "")}><div className="pp-box-header"><h2><ClipboardCheck aria-hidden="true"/>سجل الإجراءات</h2><button className="pp-primary" type="button" aria-expanded={editing} onClick={() => {setEditing(!editing); setNotice("");}}>{editing ? "إغلاق النموذج" : "تسجيل إجراء"}</button></div>
      {editing && <NewEvent value={value} endpoint={endpoint} done={reload}/>}
      {events.length === 0 ? <p>لا توجد إجراءات مسجّلة لهذا المبنى حتى الآن.</p> : <ol className="pp-history">{events.map(entry => <li key={entry.id}><div className="pp-event-head"><strong>{eventNames[entry.type]}</strong>{entry.status && statusNames[entry.status] && <span className="pp-tag">{statusNames[entry.status]}</span>}</div>
        <div className="pp-meta"><time dateTime={entry.createdAt}>{dateLabel(entry.createdAt)}</time> · <bdi>{entry.author}</bdi></div><p>{entry.body}</p>
        {entry.ref && <small>مرتبط بالإجراء <bdi>{entry.ref}</bdi></small>}{entry.due && <small>مهلة المعالجة حتى {dateLabel(entry.due,false)}</small>}
        {entry.attachment && <Attachment endpoint={endpoint} id={entry.id} filename={entry.attachment}/>}</li>)}</ol>}
    </section>
  </article>;
}
