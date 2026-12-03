import { useEffect, useState } from "react";
import { Download, Printer, ChartNoAxesCombined, Lightbulb, Building2, ClipboardList, Gavel, CheckCircle2, Clock, Timer, Repeat, Smile, Gauge, ShieldCheck, Flame, MonitorCheck, TriangleAlert } from "lucide-react";
import { request } from "../firebase";
import { usePortal } from "../Portal";
import { number, statusTone, wilayas, dateLabel } from "../model";
import { Badge, Bar, Empty, Loading, Notice, downloadFile, toCsv } from "../ui";
import { Kpis } from "./Dashboard";

type Report = {
  generatedAt: string; projects: number; active: number; compliant: number; nonCompliant: number; visits: number; alerts: number; warnings: number; violations: number; violationsTreated: number; violationsOpen: number; overdue: number; highPriority: number | null;
  avgResponseDays: number | null; avgResolutionDays: number | null; repeatedShare: number; digitalVisits: number; satisfaction: { count: number; quality: number; ease: number } | null; compliance: number | null;
  byCategory: Record<string, number>; byWilaya: Record<string, number>; byMonth: Record<string, { cases: number; closed: number; visits: number }>; engineers: Record<string, number>;
  rows: { id: string; name: string; permit: string; wilaya: string; stage: string; progress: number; status: string; visits: number; open: number; compliance: number; priority: string | null }[];
};
const monthName = (m: string) => new Intl.DateTimeFormat("ar-OM", { month: "short", timeZone: "UTC" }).format(new Date(m + "-01T00:00:00Z"));
const pct = (a: number, b: number) => b ? Math.round(a / b * 100) : 0;

function HBars({ data, label }: { data: Record<string, number>; label: string }) {
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]), max = Math.max(1, ...entries.map(e => e[1]));
  if (!entries.length) return <Empty title="لا توجد بيانات بعد" />;
  return <figure className="hbars" aria-label={label}>{entries.map(([k, v]) => <div className="hbar" key={k}><span>{k}</span><Bar value={v / max * 100} brand label={k} /><b className="num">{number(v)}</b></div>)}</figure>;
}
// Monthly comparison chart with the same numbers in a table for screen readers.
function Months({ data }: { data: Report["byMonth"] }) {
  const entries = Object.entries(data), max = Math.max(1, ...entries.flatMap(([, v]) => [v.cases, v.closed, v.visits]));
  return <>
    <div className="legend" aria-hidden="true"><span><i className="swatch" style={{ background: "var(--brand)" }} />حالات مسجلة</span><span><i className="swatch" style={{ background: "var(--logo-green)" }} />حالات مغلقة</span><span><i className="swatch" style={{ background: "var(--gold)" }} />زيارات</span></div>
    <div className="vbars" aria-hidden="true">{entries.map(([m, v]) => <div className="col" key={m}><div className="pair"><i style={{ height: v.cases / max * 100 + "%" }} /><i className="b" style={{ height: v.closed / max * 100 + "%" }} /><i className="c" style={{ height: v.visits / max * 100 + "%" }} /></div>{monthName(m)}</div>)}</div>
    <table className="sr-only"><caption>مقارنة الأداء بين الأشهر</caption><thead><tr><th>الشهر</th><th>حالات مسجلة</th><th>حالات مغلقة</th><th>زيارات</th></tr></thead><tbody>{entries.map(([m, v]) => <tr key={m}><td>{monthName(m)}</td><td>{v.cases}</td><td>{v.closed}</td><td>{v.visits}</td></tr>)}</tbody></table>
  </>;
}
// Smart summary (section 13-و): sentences derived from the figures, no invented numbers.
function summary(r: Report) {
  const lines: string[] = [];
  const top = Object.entries(r.byCategory).sort((a, b) => b[1] - a[1]);
  const region = Object.entries(r.byWilaya).sort((a, b) => b[1] - a[1]);
  lines.push(`تتابع المنصة ${number(r.projects)} مشروعًا، منها ${number(r.compliant)} مستوفية للإجراءات (${number(pct(r.compliant, r.projects))}٪).`);
  if (r.violations) lines.push(`سُجّلت ${number(r.violations)} مخالفة فنية، عولج منها ${number(r.violationsTreated)} (${number(pct(r.violationsTreated, r.violations))}٪)، وما زال ${number(r.violationsOpen)} قائمًا.`);
  if (top[0]) lines.push(`أكثر أنواع المخالفات تكرارًا: ${top.slice(0, 2).map(([k, v]) => k + " (" + number(v) + ")").join("، ")}.`);
  if (region[0]) lines.push(`أعلى الولايات في عدد المخالفات: ${region[0][0]} (${number(region[0][1])}).`);
  if (r.avgResolutionDays != null) lines.push(`متوسط زمن معالجة الحالات ${number(r.avgResolutionDays, 1)} يوم، ومتوسط زمن الاستجابة الأولى ${number(r.avgResponseDays, 1)} يوم.`);
  const recs: string[] = [];
  if (r.overdue) recs.push(`متابعة ${number(r.overdue)} حالة متأخرة عن المعالجة وتصعيد ما يلزم.`);
  if (top[0]) recs.push(`توعية المقاولين بمتطلبات «${top[0][0]}» لأنها الأكثر تكرارًا.`);
  if (r.repeatedShare >= 20) recs.push(`زيادة تكرار الزيارات للمشاريع ذات المخالفات المتكررة (${number(r.repeatedShare)}٪ من المشاريع).`);
  if (r.satisfaction && r.satisfaction.ease < 4) recs.push("مراجعة سهولة متابعة المشروع لدى الملاك، إذ يقل تقييمها عن ٤ من ٥.");
  if (!recs.length) recs.push("لا توجد تحديات متكررة بارزة في البيانات الحالية.");
  return { lines, recs };
}

export default function Reports() {
  const { open } = usePortal();
  const [wilaya, setWilaya] = useState(""), [data, setData] = useState<Report | null>(null), [error, setError] = useState("");
  useEffect(() => { setData(null); setError(""); request<Report>("/api/reports" + (wilaya ? "?wilaya=" + encodeURIComponent(wilaya) : "")).then(setData, e => setError((e as Error).message)); }, [wilaya]);
  function exportCsv() {
    if (!data) return;
    downloadFile("mimar-report" + (wilaya ? "-" + wilaya : "") + ".csv", toCsv([
      ["المؤشر", "القيمة", "طريقة الاحتساب"], ...methods(data).map(m => [m[0], m[1], m[2]]), [],
      ["المشروع", "رقم الإباحة", "الولاية", "المرحلة", "نسبة الإنجاز", "الحالة", "الزيارات", "الإجراءات المفتوحة", "الالتزام الفني ٪", "الأولوية"],
      ...data.rows.map(r => [r.name, r.permit, r.wilaya, r.stage, r.progress, r.status, r.visits, r.open, r.compliance, r.priority])]), "text/csv;charset=utf-8");
  }
  return <>
    <div className="page-head"><div><h1>التقارير والمؤشرات الإدارية</h1><p>كل مؤشر محسوب من البيانات المسجلة فعليًا في المنصة، مع طريقة احتسابه.</p></div>
      <div className="row no-print"><button className="btn btn-secondary" onClick={exportCsv} disabled={!data}><Download aria-hidden="true" />تصدير Excel</button><button className="btn btn-secondary" onClick={() => window.print()} disabled={!data}><Printer aria-hidden="true" />طباعة / PDF</button></div></div>
    <section className="card card-pad no-print" aria-label="تصفية التقرير"><div className="form-grid"><label className="field"><span>الولاية</span><select value={wilaya} onChange={e => setWilaya(e.target.value)}><option value="">كل ولايات المحافظة</option>{wilayas.map(w => <option key={w}>{w}</option>)}</select></label></div></section>
    {error ? <Notice kind="error">{error}</Notice> : !data ? <Loading rows={6} /> : <>
      <p className="print-only">تقرير مِعمار · {wilaya || "كل الولايات"} · {dateLabel(data.generatedAt, true)}</p>
      <Kpis label="المؤشرات الإدارية" tiles={[
        { label: "إجمالي المباني", value: data.projects, icon: Building2, sub: "النشطة: " + number(data.active) },
        { label: "إجمالي الزيارات الميدانية", value: data.visits, icon: ClipboardList },
        { label: "الإنذارات والتنبيهات", value: data.warnings + data.alerts, icon: TriangleAlert, tone: "k-gold" },
        { label: "المخالفات الفنية", value: data.violations, icon: Gavel, tone: "k-orange" },
        { label: "نسبة المشاريع المستوفية", value: number(pct(data.compliant, data.projects)) + "٪", icon: ShieldCheck, tone: "k-green" },
        { label: "نسبة معالجة المخالفات", value: number(pct(data.violationsTreated, data.violations)) + "٪", icon: CheckCircle2, tone: "k-green" },
        { label: "متوسط زمن الاستجابة", value: data.avgResponseDays == null ? "—" : number(data.avgResponseDays, 1) + " يوم", icon: Timer },
        { label: "متوسط زمن المعالجة", value: data.avgResolutionDays == null ? "—" : number(data.avgResolutionDays, 1) + " يوم", icon: Clock },
        { label: "نسبة المخالفات المتكررة", value: number(data.repeatedShare) + "٪", icon: Repeat, tone: "k-red", sub: "مشاريع سُجّلت عليها مخالفتان فأكثر" },
        { label: "الزيارات المنجزة إلكترونيًا", value: number(data.digitalVisits) + "٪", icon: MonitorCheck, tone: "k-green" },
        { label: "رضا المستفيدين", value: data.satisfaction ? number(data.satisfaction.quality, 1) + " / ٥" : "—", icon: Smile, tone: "k-gold", sub: data.satisfaction ? number(data.satisfaction.count) + " تقييم" : "لا توجد تقييمات" },
        { label: "مستوى الالتزام الفني", value: data.compliance == null ? "—" : number(data.compliance) + "٪", icon: Gauge },
        ...(data.highPriority != null ? [{ label: "ذات أولوية رقابية مرتفعة", value: data.highPriority, icon: Flame, tone: "k-red" }] : [])
      ]} />
      <section className="card" aria-labelledby="ai-title"><div className="card-head"><h2 id="ai-title"><Lightbulb aria-hidden="true" />الملخص الذكي</h2><span className="tag">مولّد من البيانات</span></div>
        <div className="card-body stack">{(() => { const s = summary(data); return <><ul className="stack" style={{ paddingInlineStart: 20, gap: 6 }}>{s.lines.map(l => <li key={l}>{l}</li>)}</ul><h3>التوصيات التطويرية</h3><ul className="stack" style={{ paddingInlineStart: 20, gap: 6 }}>{s.recs.map(l => <li key={l}>{l}</li>)}</ul></>; })()}</div></section>
      <div className="grid-2">
        <section className="card" aria-labelledby="m-title"><div className="card-head"><h2 id="m-title"><ChartNoAxesCombined aria-hidden="true" />مقارنة الأداء خلال ستة أشهر</h2></div><div className="card-body"><Months data={data.byMonth} /></div></section>
        <section className="card" aria-labelledby="c-title"><div className="card-head"><h2 id="c-title">أكثر أنواع المخالفات تكرارًا</h2></div><div className="card-body"><HBars data={data.byCategory} label="المخالفات حسب النوع" /></div></section>
        <section className="card" aria-labelledby="w-title"><div className="card-head"><h2 id="w-title">التوزيع الجغرافي للمخالفات</h2></div><div className="card-body"><HBars data={data.byWilaya} label="المخالفات حسب الولاية" /></div></section>
        <section className="card" aria-labelledby="e-title"><div className="card-head"><h2 id="e-title">عدد الزيارات لكل مهندس</h2></div><div className="card-body"><HBars data={data.engineers} label="الزيارات لكل مهندس" /></div></section>
      </div>
      <section className="card" aria-labelledby="r-title"><div className="card-head"><h2 id="r-title">المشاريع</h2></div>
        <div className="table-wrap"><table className="table"><caption className="sr-only">جدول المشاريع في التقرير</caption><thead><tr><th scope="col">المشروع</th><th scope="col" className="hide-sm">الولاية</th><th scope="col">الحالة</th><th scope="col" className="hide-sm">الزيارات</th><th scope="col" className="hide-sm">مفتوحة</th><th scope="col">الالتزام</th></tr></thead>
          <tbody>{data.rows.map(r => <tr key={r.id}><td><button className="cell-title" onClick={() => open(r.id)}><span><b>{r.name}</b><small><bdi>{r.permit}</bdi> · {r.stage}</small></span></button></td><td className="hide-sm">{r.wilaya}</td><td><Badge tone={statusTone(r.status)}>{r.status}</Badge></td><td className="hide-sm num">{number(r.visits)}</td><td className="hide-sm num">{number(r.open)}</td><td className="num">{number(r.compliance)}٪</td></tr>)}</tbody></table></div></section>
      <section className="card" aria-labelledby="how-title"><details><summary className="card-head" style={{ cursor: "pointer", borderBottom: 0 }}><h2 id="how-title">طريقة احتساب المؤشرات</h2></summary>
        <div className="table-wrap"><table className="table"><thead><tr><th scope="col">المؤشر</th><th scope="col">القيمة</th><th scope="col">طريقة الاحتساب</th></tr></thead><tbody>{methods(data).map(m => <tr key={m[0]}><td>{m[0]}</td><td className="num">{m[1]}</td><td>{m[2]}</td></tr>)}</tbody></table></div></details></section>
    </>}
  </>;
}
function methods(d: Report): [string, string, string][] {
  return [
    ["إجمالي المباني", number(d.projects), "عدد المشاريع المتاحة لك في هذه البوابة ضمن الولاية المختارة."],
    ["المشاريع المستوفية", number(d.compliant), "مشاريع بلا حالات مفتوحة واكتملت فيها الإباحة والشروع والتأمين والمستندات."],
    ["المخالفات المعالجة", number(d.violationsTreated), "مخالفات وتوصيات إيقاف حالتها «تمت المعالجة» أو «مغلقة»."],
    ["متوسط زمن الاستجابة", d.avgResponseDays == null ? "—" : number(d.avgResponseDays, 1), "متوسط الأيام بين إصدار الحالة وأول رد من المقاول."],
    ["متوسط زمن المعالجة", d.avgResolutionDays == null ? "—" : number(d.avgResolutionDays, 1), "متوسط الأيام بين إصدار الحالة واعتماد معالجتها."],
    ["نسبة المخالفات المتكررة", number(d.repeatedShare) + "٪", "نسبة المشاريع التي سُجّلت عليها مخالفتان فنيتان أو أكثر."],
    ["الزيارات المنجزة إلكترونيًا", number(d.digitalVisits) + "٪", "تُسجَّل كل زيارة في مِعمار إلكترونيًا مع قائمة التحقق، لذا تساوي ١٠٠٪ من الزيارات المسجلة في المنصة."],
    ["رضا المستفيدين", d.satisfaction ? number(d.satisfaction.quality, 1) : "—", "متوسط تقييم الملاك لجودة الخدمة من ١ إلى ٥."],
    ["مستوى الالتزام الفني", d.compliance == null ? "—" : number(d.compliance) + "٪", "لكل مشروع: ٦٠٪ نسبة الحالات المعالجة + ٤٠٪ نسبة إجراءات الشروع والتأمين والمستندات المكتملة، ثم المتوسط."],
    ["متوسط زمن إصدار الإشعار", "فوري", "يُنشأ الإشعار داخل المنصة في المعاملة نفسها التي تُحفظ فيها الحالة."]
  ];
}
