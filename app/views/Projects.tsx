import { useMemo, useState } from "react";
import { Building2, QrCode, Search, Plus, SearchX } from "lucide-react";
import { usePortal } from "../Portal";
import { dateLabel, number, shortDate, statusTone, stages, toneNames, wilayas, type Project, type Tone } from "../model";
import { QrScanner } from "../QrScanner";
import { Badge, Bar, Empty, Notice } from "../ui";
import NewProject from "./NewProject";

export type Filter = { q: string; wilaya: string; area: string; status: string; stage: string; contractor: string; consultant: string; severity: string; visitedBefore: string; tone: string };
export const blankFilter: Filter = { q: "", wilaya: "", area: "", status: "", stage: "", contractor: "", consultant: "", severity: "", visitedBefore: "", tone: "" };
const norm = (s: string) => (s || "").toLowerCase().replace(/[إأآ]/g, "ا").replace(/ة/g, "ه").replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
export function applyFilter(projects: Project[], f: Filter) {
  const q = norm(f.q.trim());
  return projects.filter(p =>
    (!q || [p.name, p.permit, p.plot, p.square, p.plot && p.square ? p.plot + "/" + p.square : "", p.area, p.owner, p.contractor, p.consultant, p.wilaya].some(s => norm(s).includes(q))) &&
    (!f.wilaya || p.wilaya === f.wilaya) && (!f.area || p.area === f.area) && (!f.status || p.status === f.status) && (!f.stage || p.stage === f.stage) &&
    (!f.contractor || p.contractor === f.contractor) && (!f.consultant || p.consultant === f.consultant) && (!f.tone || p.tone === f.tone) &&
    (!f.severity || p.cases.some(c => !["resolved", "closed"].includes(c.status) && c.severity === f.severity)) &&
    (!f.visitedBefore || !p.lastVisit || p.lastVisit.slice(0, 10) <= f.visitedBefore));
}
export function Filters({ value, onChange, projects, extended }: { value: Filter; onChange: (f: Filter) => void; projects: Project[]; extended?: boolean }) {
  const set = (k: keyof Filter, v: string) => onChange({ ...value, [k]: v });
  const unique = (k: keyof Project) => [...new Set(projects.map(p => String(p[k] || "")).filter(Boolean))].sort();
  const sel = (k: keyof Filter, label: string, options: string[], names?: Record<string, string>) => <label className="field"><span>{label}</span><select value={value[k]} onChange={e => set(k, e.target.value)}><option value="">الكل</option>{options.map(o => <option key={o} value={o}>{names?.[o] || o}</option>)}</select></label>;
  const active = Object.entries(value).filter(([k, v]) => k !== "q" && v).length;
  return <div className="stack">
    <div className="form-grid">
      {sel("wilaya", "الولاية", wilayas)}{sel("area", "المنطقة", unique("area"))}{sel("status", "حالة المشروع", ["مستوفٍ", "قيد المتابعة", "يتطلب معالجة"])}
      {extended && <>{sel("contractor", "المقاول", unique("contractor"))}{sel("consultant", "المكتب الاستشاري", unique("consultant"))}{sel("severity", "درجة الخطورة", ["مرتفعة", "متوسطة", "منخفضة"])}
        {sel("tone", "مؤشر الخريطة", Object.keys(toneNames), toneNames)}
        <label className="field"><span>آخر زيارة قبل</span><input type="date" value={value.visitedBefore} onChange={e => set("visitedBefore", e.target.value)} /></label></>}
      {!extended && sel("stage", "المرحلة", stages)}
    </div>
    {active > 0 && <div><button type="button" className="link" onClick={() => onChange({ ...blankFilter, q: value.q })}>مسح عوامل التصفية ({number(active)})</button></div>}
  </div>;
}

export default function Projects({ stages: stageMode }: { stages?: boolean }) {
  const { projects, role, open, me, reload } = usePortal();
  const [filter, setFilter] = useState<Filter>(blankFilter), [scan, setScan] = useState(false), [adding, setAdding] = useState(false), [scanError, setScanError] = useState("");
  const rows = useMemo(() => applyFilter(projects, filter), [projects, filter]);
  const engineer = role === "engineer";
  const title = stageMode ? "مراحل البناء" : engineer ? "البحث عن المشاريع" : role === "contractor" ? "المشاريع المسندة إليك" : "المشاريع";
  return <>
    <div className="page-head"><div><h1>{title}</h1><p>{stageMode ? "سجّل المرحلة الإنشائية ونسبة الإنجاز لكل مشروع وأرفق الصور والتقارير." : "ابحث برقم إباحة البناء أو القطعة والمربع أو اسم المالك أو المقاول أو المكتب الاستشاري أو الموقع."}</p></div>
      {engineer && <button className="btn btn-primary" onClick={() => setAdding(true)}><Plus aria-hidden="true" />إضافة مشروع</button>}</div>
    <section className="card card-pad stack" aria-label="البحث والتصفية">
      <div className="search-row" role="search">
        <label className="field" style={{ flex: 1 }}><span className="sr-only">البحث في المشاريع</span><span className="input-group"><input type="search" value={filter.q} onChange={e => setFilter({ ...filter, q: e.target.value })} placeholder="رقم الإباحة، القطعة/المربع، المالك، المقاول، الاستشاري، الموقع…" /><span className="icon-btn" aria-hidden="true"><Search /></span></span></label>
        <button type="button" className="btn btn-secondary" onClick={() => { setScanError(""); setScan(true); }}><QrCode aria-hidden="true" />مسح رمز QR</button>
      </div>
      {scanError && <Notice kind="error">{scanError}</Notice>}
      <details><summary className="link" style={{ cursor: "pointer", display: "inline-flex", alignItems: "center", minHeight: 44 }}>تصفية متقدمة</summary><div style={{ marginTop: 10 }}><Filters value={filter} onChange={setFilter} projects={projects} extended={engineer} /></div></details>
    </section>
    <section className="card" aria-labelledby="list-title">
      <div className="card-head"><h2 id="list-title"><Building2 aria-hidden="true" />النتائج</h2><span className="muted" role="status">{number(rows.length)} من {number(projects.length)} مشروع</span></div>
      {rows.length ? <div className="table-wrap"><table className="table">
        <caption className="sr-only">{title}</caption>
        <thead><tr><th scope="col">المشروع</th><th scope="col" className="hide-sm">الموقع</th>{stageMode ? <><th scope="col">المرحلة</th><th scope="col">نسبة الإنجاز</th></> : <><th scope="col">الحالة</th><th scope="col" className="hide-sm">إجراءات مفتوحة</th>{engineer && <th scope="col" className="hide-sm">الأولوية</th>}<th scope="col" className="hide-sm">آخر زيارة</th></>}</tr></thead>
        <tbody>{rows.map(p => <tr key={p.id}>
          <td><button className="cell-title" onClick={() => open(p.id, stageMode ? "actions" : undefined)}><span className="avatar"><Building2 aria-hidden="true" /></span><span><b>{p.name} {p.demo && <span className="tag">تجريبي</span>}</b><small><bdi>{p.permit}</bdi>{p.plot && " · قطعة " + p.plot}{p.square && " مربع " + p.square}{role !== "owner" && p.owner && " · " + p.owner}</small></span></button></td>
          <td className="hide-sm">{p.wilaya}{p.area && <small className="muted" style={{ display: "block" }}>{p.area}</small>}</td>
          {stageMode ? <><td>{p.stage}</td><td style={{ minWidth: 120 }}><div className="row" style={{ flexWrap: "nowrap" }}><Bar value={p.progress} label={"نسبة إنجاز " + p.name} /><span className="num">{number(p.progress)}٪</span></div></td></>
            : <><td><Badge tone={statusTone(p.status)}>{p.status}</Badge></td><td className="hide-sm num">{number(p.open)}{p.overdue > 0 && <small style={{ color: "var(--danger)", display: "block" }}>{number(p.overdue)} متأخرة</small>}</td>
              {engineer && <td className="hide-sm"><Badge tone={(p.priority?.level === "مرتفعة" ? "red" : p.priority?.level === "متوسطة" ? "yellow" : "green") as Tone}>{p.priority?.level}</Badge></td>}
              <td className="hide-sm" title={p.lastVisit ? dateLabel(p.lastVisit) : ""}>{p.lastVisit ? shortDate(p.lastVisit) : "لم يُزر"}</td></>}
        </tr>)}</tbody></table></div> : <Empty icon={SearchX} title="لا توجد مشاريع مطابقة">جرّب كلمة بحث أخرى أو امسح عوامل التصفية.</Empty>}
    </section>
    {scan && <QrScanner onClose={() => setScan(false)} onResult={id => { setScan(false); if (projects.some(p => p.id === id)) open(id); else setScanError("المبنى في الرمز غير متاح ضمن مشاريع هذه البوابة."); }} />}
    {adding && <NewProject canCreate={!!me?.canCreate} onClose={() => setAdding(false)} onDone={async id => { setAdding(false); await reload(); open(id); }} />}
  </>;
}
