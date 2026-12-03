import { BookOpen } from "lucide-react";
import { articles } from "../guide";
import { caseStatusNames, portalNames, type CaseStatus } from "../model";
import { usePortal } from "../Portal";

const flow: CaseStatus[] = ["new", "notified", "seen", "in_progress", "responded", "under_review", "needs_completion", "resolved", "closed"];
export default function Help() {
  const { role } = usePortal();
  const mine = articles.filter(a => a.roles.includes(role)), others = articles.filter(a => !a.roles.includes(role));
  return <>
    <div className="page-head"><div><h1>دليل الاستخدام</h1><p>{portalNames[role]}: الخطوات والإجابات الأكثر صلة بدورك، ثم بقية الدليل.</p></div></div>
    <section className="card card-pad stack" aria-labelledby="flow-title"><h2 id="flow-title">دورة حياة المخالفة الفنية</h2>
      <ol className="lifecycle" aria-label="مراحل المخالفة">{flow.map(s => <li key={s}>{caseStatusNames[s]}</li>)}</ol>
      <p className="muted">قد تصبح الحالة «متأخرة عن المعالجة» إذا تجاوزت المهلة، أو «مصعّدة» عند عدم المعالجة وفق الأنظمة المعتمدة. يبقى السجل التاريخي محفوظًا بعد الإغلاق.</p></section>
    <section className="card card-pad faq" aria-labelledby="mine-title"><h2 id="mine-title" className="row"><BookOpen aria-hidden="true" />لدورك</h2>{mine.map(a => <details key={a.id}><summary>{a.q}</summary><p>{a.a}</p></details>)}</section>
    <section className="card card-pad faq" aria-labelledby="all-title"><h2 id="all-title">بقية الدليل</h2>{others.map(a => <details key={a.id}><summary>{a.q}</summary><p>{a.a}</p></details>)}</section>
  </>;
}
