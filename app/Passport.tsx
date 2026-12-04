import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowRight, Building2, ClipboardList, Copy, Download, FolderOpen, History, MapPin, MessageSquare, Printer, QrCode, Share2, ShieldCheck, TriangleAlert, UserMinus } from "lucide-react";
import { request, send } from "./firebase";
import { caseStatusNames, dateLabel, eventNames, number, portalNames, responseKinds, roleNames, statusTone, toneNames, type Audit, type Entry, type Member, type Project, type Role } from "./model";
import { buildingUrl, go } from "./route";
import { usePortal } from "./Portal";
import { Badge, Bar, Empty, Loading, Notice, Tabs, downloadFile, useAction, useToast } from "./ui";
import { ProcedureSteps } from "./views/Dashboard";
import CaseCard from "./passport/CaseCard";
import ActionForms from "./passport/Forms";
import { Attachment, PrintSheet, SheetHead, downloadQrPng, qrDataUrl } from "./passport/shared";

type Data = { project: Project; events: Entry[]; members: Member[]; audit: Audit[] };
type TabId = "passport" | "cases" | "timeline" | "actions" | "inquiries" | "share" | "audit";
const markOf = (t: Entry["type"]) => ["violation", "stop", "warning", "escalate", "reject"].includes(t) ? "m-red" : ["approve", "close", "visit"].includes(t) ? "m-green" : "m-gold";

export default function Passport({ id, tab, onBack }: { id: string; tab: string; onBack: () => void }) {
  const { role, reload: reloadPortal } = usePortal();
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState("");
  const endpoint = "/api/projects/" + encodeURIComponent(id);
  const load = useCallback(async () => {
    try { setData(await request<Data>(endpoint)); setError(""); } catch (e) { setError((e as Error).message); }
  }, [endpoint]);
  useEffect(() => { setData(null); void load(); }, [load, role]);
  const done = useCallback(async () => { await Promise.all([load(), reloadPortal()]); }, [load, reloadPortal]);
  const [focusCase, initialTab] = tab.startsWith("cases:") ? [tab.slice(6), "cases"] : ["", tab];
  const tabs = useMemo(() => {
    const list: { id: TabId; name: string; icon: typeof Building2; count?: number }[] = [
      { id: "passport", name: "بيانات المبنى", icon: Building2 },
      { id: "cases", name: "الحالات", icon: TriangleAlert, count: data?.project.open },
      { id: "timeline", name: "السجل الزمني", icon: History },
    ];
    if (role === "owner") list.push({ id: "inquiries", name: "الاستفسارات والتقييم", icon: MessageSquare });
    else list.push({ id: "actions", name: role === "engineer" ? "إجراء جديد" : "تحديث وتقارير", icon: ClipboardList });
    if (role === "engineer") list.push({ id: "inquiries", name: "استفسارات المالك", icon: MessageSquare }, { id: "share", name: "المشاركة", icon: Share2 }, { id: "audit", name: "سجل التدقيق", icon: ShieldCheck });
    return list;
  }, [role, data?.project.open]);
  const [current, setCurrent] = useState<TabId>("passport");
  // Only the route or the role picks the tab; reloading data (new counts) must not move the user.
  const tabIds = tabs.map(t => t.id).join(",");
  useEffect(() => { setCurrent(tabIds.split(",").includes(initialTab) ? initialTab as TabId : "passport"); }, [initialTab, tabIds]);
  useEffect(() => {
    if (!focusCase || !data) return;
    requestAnimationFrame(() => { const el = document.getElementById("case-" + focusCase); el?.scrollIntoView({ block: "center" }); el?.querySelector("summary")?.focus(); });
  }, [focusCase, data]);

  if (error && !data) return <><button className="btn btn-ghost" onClick={onBack}><ArrowRight aria-hidden="true" />رجوع</button><Notice kind="error" action={<button className="btn btn-secondary btn-sm" onClick={() => void load()}>إعادة المحاولة</button>}>{error}</Notice></>;
  if (!data) return <Loading label="جارٍ تحميل الملف الرقمي للمبنى…" rows={5} />;
  const p = data.project, events = data.events;
  const sources = new Map(events.map(e => [e.id, e]));
  const wrongPortal = p.role !== role;
  return <>
    <div className="page-head">
      <div className="stack" style={{ gap: 6 }}>
        <button className="btn btn-ghost btn-sm" onClick={onBack} style={{ alignSelf: "start" }}><ArrowRight aria-hidden="true" />رجوع إلى القائمة</button>
        <small className="eyebrow">جواز السفر الرقمي للمبنى</small>
        <h1>{p.name}</h1>
        <p><bdi>{p.permit}</bdi> · {p.wilaya}{p.area ? "، " + p.area : ""}{p.plot ? " · قطعة " + p.plot : ""} {p.demo && <span className="tag">بيانات تجريبية</span>}</p>
      </div>
      <div className="row"><Badge tone={statusTone(p.status)}>{p.status}</Badge><Badge tone={p.tone}>{toneNames[p.tone]}</Badge></div>
    </div>
    {wrongPortal && <Notice kind="warn" action={<button className="btn btn-secondary btn-sm" onClick={() => go({ portal: p.role, project: p.id })}>فتح في {portalNames[p.role]}</button>}>صلاحيتك على هذا المشروع هي «{roleNames[p.role]}». الإجراءات المتاحة هنا هي إجراءات هذا الدور.</Notice>}
    <section className="kpis" aria-label="ملخص المشروع">
      <div className="kpi"><span>المرحلة الحالية</span><b style={{ fontSize: "1.05rem" }}>{p.stage}</b><Bar value={p.progress} label="نسبة الإنجاز" /><small>{number(p.progress)}٪ إنجاز</small></div>
      <div className="kpi k-green"><span>مستوى الالتزام</span><b className="num">{number(p.compliance)}٪</b><Bar value={p.compliance} brand label="مستوى الالتزام" /></div>
      <div className="kpi k-orange"><span>حالات قائمة</span><b className="num">{number(p.open)}</b><small>{number(p.overdue)} متأخرة</small></div>
      <div className="kpi k-grey"><span>الزيارات الميدانية</span><b className="num">{number(p.visits)}</b><small>آخرها {p.lastVisit ? dateLabel(p.lastVisit) : "—"}</small></div>
      {p.priority && role === "engineer" && <div className="kpi k-red"><span>الأولوية الرقابية</span><b>{p.priority.level}</b><small>{p.priority.reasons.slice(0, 2).join("، ") || "—"}</small></div>}
    </section>
    <Tabs tabs={tabs} value={current} onChange={setCurrent} label="أقسام الملف الرقمي" />
    <div role="tabpanel" id={"panel-" + current} aria-labelledby={"tab-" + current} tabIndex={0} className="stack">
      {current === "passport" && <Overview data={data} endpoint={endpoint} onDone={done} />}
      {current === "cases" && (p.cases.length ? <div className="stack">{[...p.cases].sort((a, b) => Number(["resolved", "closed"].includes(a.status)) - Number(["resolved", "closed"].includes(b.status)) || b.createdAt.localeCompare(a.createdAt)).map(c =>
        <CaseCard key={c.id} c={c} source={sources.get(c.id)} thread={events.filter(e => e.ref === c.id).reverse()} project={p} role={role} endpoint={endpoint} open={c.id === focusCase} onDone={done} />)}</div>
        : <Empty icon={ShieldCheck} title="لا توجد ملاحظات أو مخالفات مسجلة">سجل المبنى خالٍ من الحالات حتى الآن.</Empty>)}
      {current === "timeline" && <Timeline events={events} endpoint={endpoint} />}
      {current === "actions" && <ActionForms project={p} role={role} endpoint={endpoint} onDone={done} />}
      {current === "inquiries" && <Inquiries data={data} role={role} endpoint={endpoint} onDone={done} />}
      {current === "share" && <Share data={data} endpoint={endpoint} onDone={done} />}
      {current === "audit" && (data.audit.length ? <div className="table-wrap card"><table className="table"><caption className="sr-only">سجل التدقيق</caption><thead><tr><th scope="col">الوقت</th><th scope="col">المستخدم</th><th scope="col">الإجراء</th><th scope="col">التفاصيل</th></tr></thead>
        <tbody>{data.audit.map((a, i) => <tr key={i}><td>{dateLabel(a.at, true)}</td><td>{a.name}</td><td>{a.action}</td><td>{a.detail}</td></tr>)}</tbody></table></div> : <Empty title="لا توجد عمليات في سجل التدقيق" />)}
    </div>
  </>;
}

function Overview({ data, endpoint, onDone }: { data: Data; endpoint: string; onDone: () => Promise<void> }) {
  const p = data.project, { role } = usePortal(), toast = useToast(), action = useAction();
  const [board, setBoard] = useState(false), [editing, setEditing] = useState(false);
  const link = buildingUrl(p.id), qr = useMemo(() => qrDataUrl(link), [link]);
  async function copy() { try { await navigator.clipboard.writeText(link); toast("نُسخ رابط المبنى."); } catch { toast("تعذّر النسخ. انسخ الرابط يدويًا."); } }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const body: Record<string, unknown> = { ...f, lat: f.lat ? Number(f.lat) : null, lng: f.lng ? Number(f.lng) : null, permitExpiry: f.permitExpiry || null };
    void action.run(async () => { await send(endpoint, "PATCH", body); setEditing(false); toast("حُدّثت بيانات الإجراءات."); await onDone(); });
  }
  const row = (k: string, v: string | number | null | undefined) => <div><dt>{k}</dt><dd>{v === "" || v == null ? "—" : v}</dd></div>;
  return <div className="grid-2">
    <div className="stack">
      <section className="card" aria-labelledby="permit-title"><div className="card-head"><h2 id="permit-title"><FolderOpen aria-hidden="true" />بيانات الإباحة والمبنى</h2></div>
        <dl className="dl card-body">{row("رقم إباحة البناء", p.permit)}{row("نوع الإباحة", p.permitType)}{row("حالة الإباحة", p.permitStatus)}{row("تاريخ الإصدار", dateLabel(p.permitIssued))}{row("تاريخ الانتهاء", dateLabel(p.permitExpiry))}
          {row("نوع المبنى", p.buildingType)}{row("الاستخدام", p.use)}{row("عدد الطوابق", p.floors == null ? null : number(p.floors))}{row("المساحة البنائية", p.builtArea == null ? null : number(p.builtArea) + " م²")}
          {row("الولاية", p.wilaya)}{row("المنطقة", p.area)}{row("رقم القطعة", p.plot)}{row("المربع", p.square)}{row("رقم الرسم المساحي", p.surveyNo)}
          {p.workDescription && <div style={{ gridColumn: "1 / -1" }}><dt>وصف الأعمال المعتمدة</dt><dd style={{ fontWeight: 500 }}>{p.workDescription}</dd></div>}</dl></section>
      <section className="card" aria-labelledby="parties-title"><div className="card-head"><h2 id="parties-title">الأطراف</h2></div>
        <dl className="dl card-body">{row("المالك", p.owner)}{row("هاتف المالك", p.ownerPhone)}{row("المقاول", p.contractor)}{row("السجل التجاري للمقاول", p.contractorCR)}{row("هاتف المقاول", p.contractorPhone)}{row("المكتب الاستشاري", p.consultant)}{row("ترخيص المكتب الاستشاري", p.consultantLicense)}{row("هاتف الاستشاري", p.consultantPhone)}{row("اعتماد الشروع في البناء", p.startApproval)}</dl></section>
      <section className="card" aria-labelledby="proc-title"><div className="card-head"><h2 id="proc-title">الإجراءات المطلوبة</h2>{role === "engineer" && !editing && <button className="btn btn-secondary btn-sm" onClick={() => setEditing(true)}>تحديث الإجراءات</button>}</div>
        <div className="card-body stack"><ProcedureSteps steps={p.procedures} />
          {editing && <form className="form" onSubmit={save} aria-label="تحديث الإجراءات"><div className="form-grid">
            <label className="field"><span>حالة الإباحة</span><select name="permitStatus" defaultValue={p.permitStatus}>{["سارية", "منتهية", "موقوفة", "قيد التجديد"].map(s => <option key={s}>{s}</option>)}</select></label>
            <label className="field"><span>تاريخ انتهاء الإباحة</span><input type="date" name="permitExpiry" defaultValue={p.permitExpiry || ""} /></label>
            <label className="field"><span>طلب الشروع في البناء</span><select name="startRequest" defaultValue={p.startRequest}><option>مقدم</option><option>غير مقدم</option></select></label>
            <label className="field"><span>اعتماد الشروع في البناء</span><select name="startApproval" defaultValue={p.startApproval || "غير معتمد"}><option>معتمد</option><option>قيد المراجعة</option><option>غير معتمد</option></select></label>
            <label className="field"><span>مبلغ التأمين</span><select name="insurance" defaultValue={p.insurance}><option>مسدد</option><option>غير مسدد</option></select></label>
            <label className="field"><span>المستندات</span><select name="documents" defaultValue={p.documents}><option>مكتملة</option><option>غير مكتملة</option></select></label>
            <label className="field"><span>خط العرض</span><input name="lat" inputMode="decimal" dir="ltr" defaultValue={p.lat ?? ""} /></label>
            <label className="field"><span>خط الطول</span><input name="lng" inputMode="decimal" dir="ltr" defaultValue={p.lng ?? ""} /></label>
          </div><div aria-live="polite">{action.error && <Notice kind="error">{action.error}</Notice>}</div>
            <div className="form-actions"><button className="btn btn-primary" disabled={action.busy}>حفظ</button><button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>إلغاء</button></div></form>}
        </div></section>
    </div>
    <div className="stack">
      <section className="card" aria-labelledby="qr-title"><div className="card-head"><h2 id="qr-title"><QrCode aria-hidden="true" />رمز QR للمبنى</h2></div>
        <div className="card-body stack" style={{ alignItems: "center", textAlign: "center" }}>
          <img src={qr} alt={"رمز QR يفتح الملف العام لمبنى " + p.name} width={180} height={180} style={{ background: "#fff", borderRadius: 12, padding: 6 }} />
          <p className="hint">رمز ثابت خاص بهذا المبنى، يُثبَّت على اللوحة التعريفية. يفتح بطاقة بيانات المبنى بالعربية والإنجليزية، وتتحدث بياناتها تلقائيًا مع كل تحديث في المنصة دون تغيير الرمز. اسم المالك يظهر مختصرًا للعامة وكاملًا لأطراف المشروع.</p>
          <div className="row" style={{ justifyContent: "center" }}>
            <button className="btn btn-secondary btn-sm" onClick={() => void copy()}><Copy aria-hidden="true" />نسخ الرابط</button>
            <button className="btn btn-secondary btn-sm" onClick={() => void downloadQrPng(qr, "qr-" + p.permit + ".png").catch(() => toast("تعذّر إنشاء الصورة. نزّل نسخة SVG."))}><Download aria-hidden="true" />تنزيل PNG</button>
            <button className="btn btn-secondary btn-sm" onClick={() => downloadFile("qr-" + p.permit + ".svg", decodeURIComponent(qr.split(",")[1]), "image/svg+xml")}><Download aria-hidden="true" />تنزيل SVG</button>
            <a className="btn btn-secondary btn-sm" href={link} target="_blank" rel="noopener noreferrer">معاينة البطاقة<span className="sr-only"> (تفتح في نافذة جديدة)</span></a>
            <button className="btn btn-secondary btn-sm" onClick={() => setBoard(true)}><Printer aria-hidden="true" />طباعة اللوحة</button>
          </div></div></section>
      <section className="card card-pad stack" aria-labelledby="loc-title"><h2 id="loc-title"><MapPin aria-hidden="true" />الموقع</h2>
        {p.lat != null && p.lng != null ? <><p className="num" dir="ltr" style={{ textAlign: "start" }}>{p.lat.toFixed(5)}, {p.lng.toFixed(5)}</p>
          <div className="row"><a className="btn btn-secondary btn-sm" href={"https://www.google.com/maps/dir/?api=1&destination=" + p.lat + "," + p.lng} target="_blank" rel="noopener noreferrer">الاتجاهات إلى الموقع<span className="sr-only"> (تفتح في نافذة جديدة)</span></a></div></> : <p className="muted">لم تُسجَّل إحداثيات الموقع بعد.</p>}</section>
      {p.ratings && p.ratings.count > 0 && role === "engineer" && <section className="card card-pad"><h2>تقييم المالك</h2><p>جودة الخدمة {number(p.ratings.quality / p.ratings.count, 1)} من ٥ · سهولة الاستخدام {number(p.ratings.ease / p.ratings.count, 1)} من ٥ ({number(p.ratings.count)} تقييم)</p></section>}
    </div>
    {board && <PrintSheet onDone={() => setBoard(false)}><div className="sheet" style={{ textAlign: "center" }}>
      <SheetHead title="اللوحة التعريفية للمشروع · Project Site Board" subtitle={p.name} />
      <img src={qr} alt="" width={300} height={300} />
      <p style={{ fontWeight: 700 }}>امسح الرمز للاطلاع على بيانات المبنى وحالة الإباحة<br /><span dir="ltr">Scan for building and permit information</span></p>
      <table className="board-table"><tbody>
        <tr><th>رقم الإباحة<small>Permit No.</small></th><td dir="ltr">{p.permit}</td></tr>
        <tr><th>نوع الإباحة<small>Permit type</small></th><td>{p.permitType || "—"}</td></tr>
        <tr><th>الموقع<small>Location</small></th><td>محافظة البريمي، {p.wilaya}{p.area ? "، " + p.area : ""}</td></tr>
        <tr><th>المقاول<small>Contractor</small></th><td>{p.contractor || "—"}</td></tr>
        <tr><th>الاستشاري<small>Consultant</small></th><td>{p.consultant || "—"}</td></tr>
        <tr><th>صلاحية الإباحة<small>Permit expiry</small></th><td>{dateLabel(p.permitExpiry)}</td></tr>
      </tbody></table>
    </div></PrintSheet>}
  </div>;
}

function Timeline({ events, endpoint }: { events: Entry[]; endpoint: string }) {
  const [filter, setFilter] = useState<"all" | "visits" | "cases" | "replies">("all");
  const rows = events.filter(e => filter === "all" || (filter === "visits" ? e.type === "visit" : filter === "cases" ? ["note", "alert", "warning", "violation", "stop"].includes(e.type) : ["response", "report", "message", "inquiry"].includes(e.type)));
  return <section className="card card-pad stack" aria-label="السجل الزمني">
    <div className="chips" role="group" aria-label="تصفية السجل">{([["all", "الكل"], ["visits", "الزيارات"], ["cases", "الحالات"], ["replies", "الردود والتقارير"]] as const).map(([k, n]) => <button key={k} className="chip" aria-pressed={filter === k} onClick={() => setFilter(k)}>{n}</button>)}</div>
    {rows.length ? <ol className="timeline">{rows.map(e => <li key={e.id}><span className={"mark " + markOf(e.type)} aria-hidden="true" /><div className="stack" style={{ gap: 4 }}>
      <b>{eventNames[e.type]}{e.refNo ? " · " : ""}{e.refNo && <bdi>{e.refNo}</bdi>}{e.visitNo ? " رقم " + number(e.visitNo) : ""}{e.kind ? ": " + responseKinds[e.kind] : ""}</b>
      <small>{e.author} · {dateLabel(e.createdAt, true)}{e.toStatus ? " · الحالة: " + caseStatusNames[e.toStatus] : ""}</small>
      {e.type === "visit" && <small>{e.visitKind} · {e.stage} · النتيجة: {e.result}{e.required ? " · المطلوب: " + e.required : ""}</small>}
      {e.type === "stage" && <small>{e.stage} · {number(e.progress)}٪</small>}
      {e.type === "rating" && <small>جودة الخدمة {e.quality} / ٥ · سهولة الاستخدام {e.ease} / ٥</small>}
      {e.scheduled && <small>الموعد: {dateLabel(e.scheduled)}</small>}
      {e.body && <p>{e.body}</p>}
      {e.checks && <details><summary>قائمة التحقق</summary><ul className="steps">{Object.entries(e.checks).map(([k, v]) => <li key={k}><span>{k}</span><Badge tone={v === "مستوفى" ? "green" : v === "غير مستوفى" ? "red" : "grey"}>{v}</Badge></li>)}</ul></details>}
      {e.attachment && <Attachment endpoint={endpoint} id={e.id} name={e.attachment} />}
    </div></li>)}</ol> : <Empty icon={History} title="لا توجد إدخالات في هذا العرض" />}
  </section>;
}

function Inquiries({ data, role, endpoint, onDone }: { data: Data; role: Role; endpoint: string; onDone: () => Promise<void> }) {
  const inquiries = data.events.filter(e => e.type === "inquiry"), action = useAction(), toast = useToast();
  function reply(e: FormEvent<HTMLFormElement>, ref: string) {
    e.preventDefault(); const el = e.currentTarget, body = String(new FormData(el).get("body") || "").trim();
    void action.run(async () => { await send(endpoint + "/events", "POST", { type: "message", ref, body }); el.reset(); toast("أُرسل الرد إلى المالك."); await onDone(); });
  }
  return <div className="stack">
    {role === "owner" && <ActionForms project={data.project} role="owner" endpoint={endpoint} onDone={onDone} only={["inquiry", "rating"]} />}
    <section className="card card-pad stack" aria-labelledby="inq-title"><h2 id="inq-title">{role === "owner" ? "استفساراتك السابقة" : "استفسارات المالك"}</h2>
      {inquiries.length ? <ul className="stack" style={{ listStyle: "none", padding: 0 }}>{inquiries.map(q => {
        const answers = data.events.filter(e => e.ref === q.id).reverse();
        return <li key={q.id} className="card card-pad stack"><div className="row between"><b>{q.author}</b><Badge tone={q.status === "answered" ? "green" : "yellow"}>{q.status === "answered" ? "تم الرد" : "بانتظار الرد"}</Badge></div>
          <small className="muted">{dateLabel(q.createdAt, true)}</small><p>{q.body}</p>
          {answers.map(a => <div key={a.id} className="bubble"><b>{a.author}</b><p>{a.body}</p><small>{dateLabel(a.createdAt, true)}</small></div>)}
          {role === "engineer" && <form className="form" onSubmit={e => reply(e, q.id)}><label className="field"><span>الرد على المالك</span><textarea name="body" required rows={2} maxLength={8000} /></label><div className="form-actions"><button className="btn btn-primary btn-sm" disabled={action.busy}>إرسال الرد</button></div></form>}
        </li>;
      })}</ul> : <Empty icon={MessageSquare} title="لا توجد استفسارات" />}
      <div aria-live="polite">{action.error && <Notice kind="error">{action.error}</Notice>}</div>
    </section>
  </div>;
}

function Share({ data, endpoint, onDone }: { data: Data; endpoint: string; onDone: () => Promise<void> }) {
  const action = useAction(), toast = useToast(), [confirm, setConfirm] = useState("");
  function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const el = e.currentTarget, f = Object.fromEntries(new FormData(el));
    void action.run(async () => { await send(endpoint + "/members", "POST", f); el.reset(); toast("مُنحت الصلاحية وأُشعر المشارك."); await onDone(); });
  }
  function remove(email: string) { void action.run(async () => { await send(endpoint + "/members", "DELETE", { email }); setConfirm(""); toast("أُلغيت الصلاحية."); await onDone(); }); }
  return <div className="grid-2">
    <section className="card" aria-labelledby="share-title"><div className="card-head"><h2 id="share-title"><Share2 aria-hidden="true" />منح صلاحية</h2></div>
      <form className="card-body form" onSubmit={add}>
        <p className="hint">يرى كل طرف الملف الرقمي من بوابته ووفق دوره فقط. يُشترط أن يسجّل المشارك بالبريد نفسه.</p>
        <label className="field"><span className="req">البريد الإلكتروني</span><input type="email" name="email" required dir="ltr" autoComplete="off" maxLength={254} /></label>
        <label className="field"><span className="req">الدور</span><select name="role" required defaultValue="contractor">{(["contractor", "consultant", "owner", "engineer"] as Role[]).map(r => <option key={r} value={r}>{roleNames[r]}</option>)}</select></label>
        <div aria-live="polite">{action.error && <Notice kind="error">{action.error}</Notice>}</div>
        <div className="form-actions"><button className="btn btn-primary" disabled={action.busy}>منح الصلاحية</button></div>
      </form></section>
    <section className="card" aria-labelledby="members-title"><div className="card-head"><h2 id="members-title">أصحاب الصلاحية</h2></div>
      {data.members.length ? <ul className="list">{data.members.map(m => <li key={m.email} className="list-item"><span className="grow"><b><bdi>{m.email}</bdi></b><small>{roleNames[m.role]}</small></span>
        {confirm === m.email ? <><button className="btn btn-danger btn-sm" disabled={action.busy} onClick={() => remove(m.email)}>تأكيد الإلغاء</button><button className="btn btn-secondary btn-sm" onClick={() => setConfirm("")}>تراجع</button></>
          : <button className="btn btn-ghost btn-sm" onClick={() => setConfirm(m.email)} aria-label={"إلغاء صلاحية " + m.email}><UserMinus aria-hidden="true" />إلغاء</button>}</li>)}</ul> : <Empty title="لم تُمنح صلاحيات بعد" />}
    </section>
  </div>;
}
