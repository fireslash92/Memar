import { useMemo, useState } from "react";
import { TriangleAlert, CheckCircle2, Download } from "lucide-react";
import { usePortal } from "../Portal";
import { caseStatusNames, caseTone, caseTypes, dateLabel, daysUntil, eventNames, finished, number, type CaseStatus } from "../model";
import { Badge, Empty, downloadFile, toCsv } from "../ui";
import { allCases } from "./Dashboard";

type Scope = "open" | "overdue" | "review" | "closed" | "all";
const scopes: { id: Scope; name: string }[] = [{ id: "open", name: "قائمة" }, { id: "overdue", name: "متأخرة عن المعالجة" }, { id: "review", name: "بانتظار المراجعة" }, { id: "closed", name: "معالجة أو مغلقة" }, { id: "all", name: "الكل" }];

export default function Cases() {
  const { projects, open, role } = usePortal();
  const [scope, setScope] = useState<Scope>("open"), [type, setType] = useState(""), [status, setStatus] = useState("");
  const all = useMemo(() => allCases(projects), [projects]);
  const rows = all.filter(c => (scope === "all" || (scope === "open" && !finished.includes(c.status)) || (scope === "overdue" && c.overdue) || (scope === "review" && ["responded", "under_review"].includes(c.status)) || (scope === "closed" && finished.includes(c.status)))
    && (!type || c.type === type) && (!status || c.status === status));
  const count = (s: Scope) => all.filter(c => s === "all" || (s === "open" && !finished.includes(c.status)) || (s === "overdue" && c.overdue) || (s === "review" && ["responded", "under_review"].includes(c.status)) || (s === "closed" && finished.includes(c.status))).length;
  function exportCsv() {
    downloadFile("mimar-cases.csv", toCsv([["الرقم المرجعي", "النوع", "التصنيف", "الخطورة", "المشروع", "رقم الإباحة", "الولاية", "الحالة", "متأخرة", "تاريخ الإصدار", "مهلة المعالجة", "تاريخ الإغلاق"],
      ...rows.map(c => [c.refNo, eventNames[c.type], c.category, c.severity, c.project.name, c.project.permit, c.project.wilaya, caseStatusNames[c.status], c.overdue ? "نعم" : "لا", c.createdAt.slice(0, 10), c.due, c.closedAt?.slice(0, 10)])]), "text/csv;charset=utf-8");
  }
  return <>
    <div className="page-head"><div><h1>{role === "consultant" ? "الملاحظات والمخالفات" : "الإنذارات والمخالفات"}</h1><p>{role === "contractor" ? "افتح الحالة للاطلاع على التفاصيل والأدلة والمعالجة المطلوبة، ثم قدّم ردك." : "كل الملاحظات والتنبيهات والإنذارات والمخالفات وتوصيات الإيقاف ضمن مشاريعك، مع حالتها في دورة الحياة."}</p></div>
      <button className="btn btn-secondary" onClick={exportCsv} disabled={!rows.length}><Download aria-hidden="true" />تصدير Excel</button></div>
    <section className="card card-pad stack" aria-label="تصفية الحالات">
      <div className="chips" role="group" aria-label="نطاق الحالات">{scopes.map(s => <button key={s.id} type="button" className="chip" aria-pressed={scope === s.id} onClick={() => setScope(s.id)}>{s.name} ({number(count(s.id))})</button>)}</div>
      <div className="form-grid">
        <label className="field"><span>نوع الإجراء</span><select value={type} onChange={e => setType(e.target.value)}><option value="">الكل</option>{caseTypes.map(t => <option key={t} value={t}>{eventNames[t]}</option>)}</select></label>
        <label className="field"><span>الحالة</span><select value={status} onChange={e => setStatus(e.target.value)}><option value="">الكل</option>{(Object.keys(caseStatusNames) as CaseStatus[]).map(s => <option key={s} value={s}>{caseStatusNames[s]}</option>)}</select></label>
      </div>
    </section>
    <section className="card" aria-labelledby="cases-title">
      <div className="card-head"><h2 id="cases-title"><TriangleAlert aria-hidden="true" />الحالات</h2><span className="muted" role="status">{number(rows.length)} حالة</span></div>
      {rows.length ? <div className="table-wrap"><table className="table"><caption className="sr-only">قائمة الحالات</caption>
        <thead><tr><th scope="col">الحالة</th><th scope="col" className="hide-sm">المشروع</th><th scope="col" className="hide-sm">الخطورة</th><th scope="col">المرحلة</th><th scope="col" className="hide-sm">مهلة المعالجة</th></tr></thead>
        <tbody>{rows.map(c => { const left = c.due && !finished.includes(c.status) ? daysUntil(c.due) : null; return <tr key={c.id}>
          <td><button className="cell-title" onClick={() => open(c.project.id, "cases:" + c.id)}><span className={"avatar tone-" + caseTone(c)}><TriangleAlert aria-hidden="true" /></span><span><b>{eventNames[c.type]} · {c.category || "غير مصنفة"}</b><small><bdi>{c.refNo}</bdi> · {dateLabel(c.createdAt)}</small></span></button></td>
          <td className="hide-sm">{c.project.name}<small className="muted" style={{ display: "block" }}><bdi>{c.project.permit}</bdi></small></td>
          <td className="hide-sm">{c.severity}</td>
          <td><Badge tone={caseTone(c)}>{c.overdue ? "متأخرة عن المعالجة" : caseStatusNames[c.status]}</Badge></td>
          <td className="hide-sm">{c.due ? dateLabel(c.due) : "—"}{left != null && <small className="muted" style={{ display: "block" }}>{left < 0 ? "متأخرة " + number(-left) + " يوم" : "متبقٍ " + number(left) + " يوم"}</small>}</td>
        </tr>; })}</tbody></table></div> : <Empty icon={CheckCircle2} title="لا توجد حالات ضمن هذا النطاق" />}
    </section>
  </>;
}
