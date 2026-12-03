import { lazy, Suspense, useState } from "react";
import { Building2, Activity, ShieldCheck, ShieldAlert, ClipboardList, TriangleAlert, Gavel, CheckCircle2, CircleDot, Clock, Flame, ChevronLeft, Plus, FileText, Layers, Hourglass, Gauge, BellRing, CircleCheck, Circle, CircleAlert, CircleDashed, MapPinned } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { usePortal } from "../Portal";
import { caseStatusNames, caseTone, dateLabel, daysUntil, eventNames, finished, number, portalIntro, portalNames, procTone, shortDate, statusTone, type Case, type Procedure, type Project } from "../model";
import { Badge, Bar, Empty, Loading } from "../ui";
import NewProject from "./NewProject";

const MapView = lazy(() => import("./MapView"));
export type CaseRow = Case & { project: Project };
export const allCases = (projects: Project[]): CaseRow[] => projects.flatMap(p => p.cases.map(c => ({ ...c, project: p }))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
const isViolation = (c: Case) => c.type === "violation" || c.type === "stop";
const open = (c: Case) => !finished.includes(c.status);

type Tile = { label: string; value: number | string; icon: LucideIcon; tone?: string; sub?: string; onClick?: () => void };
export function Kpis({ tiles, label }: { tiles: Tile[]; label: string }) {
  return <section aria-label={label}><div className="kpis">{tiles.map(t => {
    const body = <><span className="label"><t.icon aria-hidden="true" />{t.label}</span><span className="value">{typeof t.value === "number" ? number(t.value) : t.value}</span>{t.sub && <span className="sub">{t.sub}</span>}</>;
    return t.onClick ? <button key={t.label} type="button" className={"kpi " + (t.tone || "")} onClick={t.onClick}>{body}</button> : <div key={t.label} className={"kpi " + (t.tone || "")}>{body}</div>;
  })}</div></section>;
}
export function ProjectLine({ p, extra }: { p: Project; extra?: React.ReactNode }) {
  const { open: openProject } = usePortal();
  return <li><button className="list-item" onClick={() => openProject(p.id)}>
    <span className="avatar"><Building2 aria-hidden="true" /></span>
    <span className="grow"><b>{p.name} {p.demo && <span className="tag">تجريبي</span>}</b><small><bdi>{p.permit}</bdi> · {p.wilaya} · {p.stage}</small>{extra}</span>
    <Badge tone={statusTone(p.status)}>{p.status}</Badge><ChevronLeft aria-hidden="true" />
  </button></li>;
}
function CaseLine({ c }: { c: CaseRow }) {
  const { open: openProject } = usePortal();
  const left = c.due && open(c) ? daysUntil(c.due) : null;
  return <li><button className="list-item" onClick={() => openProject(c.project.id, "cases")}>
    <span className={"avatar tone-" + caseTone(c)}><TriangleAlert aria-hidden="true" /></span>
    <span className="grow"><b>{eventNames[c.type]} · {c.category || "غير مصنفة"}</b><small><bdi>{c.refNo}</bdi> · {c.project.name}{left != null && (left < 0 ? " · متأخرة " + number(-left) + " يوم" : " · متبقٍ " + number(left) + " يوم")}</small></span>
    <Badge tone={caseTone(c)}>{c.overdue ? "متأخرة عن المعالجة" : caseStatusNames[c.status]}</Badge><ChevronLeft aria-hidden="true" />
  </button></li>;
}
function Header({ action }: { action?: React.ReactNode }) {
  const { role, me } = usePortal();
  const hour = Number(new Intl.DateTimeFormat("en", { hour: "numeric", hour12: false, timeZone: "Asia/Muscat" }).format(new Date()));
  return <section className="hero" aria-labelledby="dash-title">
    <span className="kicker">{portalNames[role]}</span>
    <h1 id="dash-title">{hour < 12 ? "صباح الخير" : "مساء الخير"}{me?.user.displayName ? "، " + me.user.displayName : ""}</h1>
    <p>{portalIntro[role]}</p>
    <p style={{ fontSize: ".9rem" }}>{new Intl.DateTimeFormat("ar-OM", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Muscat" }).format(new Date())}</p>
    {action && <div className="row">{action}</div>}
  </section>;
}

function Engineer() {
  const { projects, nav, me, reload, open: openProject } = usePortal();
  const [adding, setAdding] = useState(false);
  const cases = allCases(projects), v = cases.filter(isViolation);
  const compliant = projects.filter(p => p.status === "مستوفٍ").length;
  const priority = [...projects].filter(p => p.priority && p.priority.level !== "منخفضة").sort((a, b) => (b.priority?.score || 0) - (a.priority?.score || 0));
  const tiles: Tile[] = [
    { label: "إجمالي المباني قيد الإنشاء", value: projects.filter(p => p.progress < 100).length, icon: Building2, onClick: () => nav("projects") },
    { label: "المشاريع النشطة", value: projects.filter(p => p.open > 0 || p.progress < 100).length, icon: Activity, tone: "k-green" },
    { label: "المستوفية للإجراءات", value: compliant, icon: ShieldCheck, tone: "k-green" },
    { label: "غير المستوفية للإجراءات", value: projects.length - compliant, icon: ShieldAlert, tone: "k-gold" },
    { label: "الزيارات الميدانية", value: projects.reduce((a, p) => a + p.visits, 0), icon: ClipboardList, onClick: () => nav("plan") },
    { label: "الإنذارات الصادرة", value: cases.filter(c => c.type === "warning").length, icon: TriangleAlert, tone: "k-gold", onClick: () => nav("cases") },
    { label: "المخالفات الفنية", value: v.length, icon: Gavel, tone: "k-orange", onClick: () => nav("cases") },
    { label: "المخالفات المعالجة", value: v.filter(c => !open(c)).length, icon: CheckCircle2, tone: "k-green" },
    { label: "المخالفات القائمة", value: v.filter(open).length, icon: CircleDot, tone: "k-orange", onClick: () => nav("cases") },
    { label: "المتأخرة عن المعالجة", value: cases.filter(c => c.overdue).length, icon: Clock, tone: "k-red", onClick: () => nav("cases") },
    { label: "ذات الأولوية الرقابية", value: projects.filter(p => p.priority?.level === "مرتفعة").length, icon: Flame, tone: "k-red", onClick: () => nav("plan") }
  ];
  return <>
    <Header action={<><button className="btn btn-secondary" onClick={() => setAdding(true)}><Plus aria-hidden="true" />إضافة مشروع</button><button className="btn btn-ghost" onClick={() => nav("plan")}>خطة زيارات اليوم</button></>} />
    <Kpis tiles={tiles} label="مؤشرات الرقابة" />
    <div className="grid-2">
      <section className="card" aria-labelledby="pri-title"><div className="card-head"><h2 id="pri-title"><Flame aria-hidden="true" />المشاريع ذات الأولوية الرقابية</h2><button className="btn btn-ghost btn-sm" onClick={() => nav("plan")}>خطة الزيارات<ChevronLeft aria-hidden="true" /></button></div>
        {priority.length ? <ul className="list">{priority.slice(0, 6).map(p => <ProjectLine key={p.id} p={p} extra={<small>الأولوية {p.priority!.level}: {p.priority!.reasons.slice(0, 3).join("، ")}</small>} />)}</ul> : <Empty icon={ShieldCheck} title="لا توجد مشاريع ذات أولوية حاليًا" />}
      </section>
      <section className="card" aria-labelledby="late-title"><div className="card-head"><h2 id="late-title"><Clock aria-hidden="true" />إجراءات تحتاج متابعة</h2></div>
        {cases.filter(c => open(c) && (c.overdue || ["responded", "under_review"].includes(c.status))).length
          ? <ul className="list">{cases.filter(c => open(c) && (c.overdue || ["responded", "under_review"].includes(c.status))).slice(0, 6).map(c => <CaseLine key={c.id} c={c} />)}</ul>
          : <Empty icon={CheckCircle2} title="لا توجد ردود بانتظار المراجعة أو إجراءات متأخرة" />}
      </section>
    </div>
    <section className="card" aria-labelledby="map-title"><div className="card-head"><h2 id="map-title"><MapPinned aria-hidden="true" />الخريطة التفاعلية للمشاريع</h2><button className="btn btn-ghost btn-sm" onClick={() => nav("map")}>الخريطة الكاملة<ChevronLeft aria-hidden="true" /></button></div>
      <div className="card-body"><Suspense fallback={<Loading />}><MapView compact /></Suspense></div></section>
    {adding && <NewProject canCreate={!!me?.canCreate} onClose={() => setAdding(false)} onDone={async id => { setAdding(false); await reload(); openProject(id); }} />}
  </>;
}

function Contractor() {
  const { projects, nav } = usePortal();
  const cases = allCases(projects), active = cases.filter(open);
  const compliant = projects.filter(p => p.status === "مستوفٍ").length;
  const deadlines = active.filter(c => c.due).sort((a, b) => a.due!.localeCompare(b.due!));
  const avg = projects.length ? Math.round(projects.reduce((a, p) => a + p.compliance, 0) / projects.length) : 0;
  const tiles: Tile[] = [
    { label: "المشاريع المسجلة باسمك", value: projects.length, icon: Building2, onClick: () => nav("projects") },
    { label: "المشاريع النشطة", value: projects.filter(p => p.progress < 100).length, icon: Activity, tone: "k-green" },
    { label: "المستوفية للإجراءات", value: compliant, icon: ShieldCheck, tone: "k-green", sub: "غير المستوفية: " + number(projects.length - compliant) },
    { label: "إنذارات ومخالفات جديدة", value: active.filter(c => ["new", "notified"].includes(c.status)).length, icon: BellRing, tone: "k-red", onClick: () => nav("cases") },
    { label: "قيد المعالجة", value: active.length, icon: Hourglass, tone: "k-orange", onClick: () => nav("cases") },
    { label: "المغلقة", value: cases.filter(c => !open(c)).length, icon: CheckCircle2, tone: "k-green" },
    { label: "أقرب مهلة للمعالجة", value: deadlines[0] ? (daysUntil(deadlines[0].due!) < 0 ? "متأخرة" : number(daysUntil(deadlines[0].due!)) + " يوم") : "—", icon: Clock, tone: deadlines[0] && daysUntil(deadlines[0].due!) < 3 ? "k-red" : "k-gold" },
    { label: "مستوى الالتزام الفني", value: number(avg) + "٪", icon: Gauge, tone: "k-gold" }
  ];
  return <>
    <Header />
    <Kpis tiles={tiles} label="مؤشرات المقاول" />
    <div className="grid-2">
      <section className="card" aria-labelledby="todo-title"><div className="card-head"><h2 id="todo-title"><TriangleAlert aria-hidden="true" />مطلوب منك الآن</h2><button className="btn btn-ghost btn-sm" onClick={() => nav("cases")}>كل الحالات<ChevronLeft aria-hidden="true" /></button></div>
        {deadlines.filter(c => !["responded", "under_review"].includes(c.status)).length ? <ul className="list">{deadlines.filter(c => !["responded", "under_review"].includes(c.status)).slice(0, 6).map(c => <CaseLine key={c.id} c={c} />)}</ul> : <Empty icon={CheckCircle2} title="لا توجد إجراءات مطلوبة منك حاليًا" />}
      </section>
      <ProceduresCard />
    </div>
  </>;
}
function ProceduresCard() {
  const { projects, open: openProject } = usePortal();
  return <section className="card" aria-labelledby="proc-title"><div className="card-head"><h2 id="proc-title"><FileText aria-hidden="true" />متابعة الإجراءات</h2></div>
    <ul className="list">{projects.slice(0, 6).map(p => { const missing = p.procedures.filter(s => s.state !== "مكتمل"); return <li key={p.id}><button className="list-item" onClick={() => openProject(p.id, "passport")}><span className="grow"><b>{p.name}</b><small>{missing.length ? "غير مكتمل: " + missing.map(s => s.name).join("، ") : "اكتملت جميع الإجراءات"}</small></span><Badge tone={missing.length ? "yellow" : "green"}>{number(p.procedures.length - missing.length)}/{number(p.procedures.length)}</Badge></button></li>; })}</ul>
  </section>;
}

function Consultant() {
  const { projects, nav } = usePortal();
  const cases = allCases(projects), active = cases.filter(open);
  const reportsDue = active.filter(c => c.status === "responded");
  const byStage = projects.reduce<Record<string, number>>((a, p) => ({ ...a, [p.stage]: (a[p.stage] || 0) + 1 }), {});
  const tiles: Tile[] = [
    { label: "المشاريع المسندة للمكتب", value: projects.length, icon: Building2, onClick: () => nav("projects") },
    { label: "مراحل التنفيذ النشطة", value: Object.keys(byStage).length, icon: Layers, onClick: () => nav("stages") },
    { label: "المستوفية فنيًا", value: projects.filter(p => p.status === "مستوفٍ").length, icon: ShieldCheck, tone: "k-green" },
    { label: "ملاحظات ومخالفات قائمة", value: active.length, icon: TriangleAlert, tone: "k-orange", onClick: () => nav("cases") },
    { label: "تقارير مطلوب تقديمها", value: reportsDue.length, icon: FileText, tone: "k-red", sub: "ردود المقاول بانتظار تحقق الاستشاري" },
    { label: "مشاريع تحتاج متابعة", value: projects.filter(p => p.status !== "مستوفٍ").length, icon: Activity, tone: "k-gold" }
  ];
  return <>
    <Header />
    <Kpis tiles={tiles} label="مؤشرات الاستشاري" />
    <div className="grid-2">
      <section className="card" aria-labelledby="rep-title"><div className="card-head"><h2 id="rep-title"><FileText aria-hidden="true" />تقارير مطلوبة</h2></div>
        {reportsDue.length ? <ul className="list">{reportsDue.map(c => <CaseLine key={c.id} c={c} />)}</ul> : <Empty icon={CheckCircle2} title="لا توجد ردود بانتظار تقريرك" />}</section>
      <section className="card" aria-labelledby="stage-title"><div className="card-head"><h2 id="stage-title"><Layers aria-hidden="true" />المشاريع حسب مرحلة البناء</h2></div>
        <div className="card-body hbars">{Object.entries(byStage).map(([s, n]) => <div className="hbar" key={s}><span>{s}</span><Bar value={n / Math.max(projects.length, 1) * 100} brand label={s} /><b className="num">{number(n)}</b></div>)}</div></section>
    </div>
  </>;
}

const procIcon = (s: Procedure["state"]) => s === "مكتمل" ? CircleCheck : s === "قيد الإجراء" ? CircleDashed : s === "يحتاج إلى مراجعة" ? CircleAlert : Circle;
export function ProcedureSteps({ steps }: { steps: Procedure[] }) {
  return <ul className="steps">{steps.map(s => { const Icon = procIcon(s.state); return <li key={s.key}><span><Icon aria-hidden="true" className={"tone-" + procTone(s.state)} style={{ background: "none" }} />{s.name}</span><Badge tone={procTone(s.state)}>{s.state}</Badge></li>; })}</ul>;
}
function Owner() {
  const { projects, open: openProject } = usePortal();
  if (!projects.length) return <><Header /><Empty icon={Building2} title="لا توجد مشاريع مرتبطة ببريدك بعد">اطلب من مهندس البلدية منح بريدك صلاحية المالك على مشروعك.</Empty></>;
  return <>
    <Header />
    <div className="stack-lg">{projects.map(p => {
      const active = p.cases.filter(open);
      return <article className="card" key={p.id} aria-labelledby={"own-" + p.id}>
        <div className="card-head"><div><small className="muted"><bdi>{p.permit}</bdi> · {p.wilaya}{p.area ? "، " + p.area : ""} {p.demo && <span className="tag">تجريبي</span>}</small><h2 id={"own-" + p.id}>{p.name}</h2></div><Badge tone={statusTone(p.status)}>{p.status}</Badge></div>
        <div className="card-body stack">
          <div className="grid-2" style={{ gap: 24 }}>
            <div className="stack">
              <div><div className="row between"><span className="muted">المرحلة الإنشائية الحالية</span><b>{p.stage}</b></div></div>
              <div><div className="row between"><span className="muted">نسبة الإنجاز المسجلة</span><b className="num">{number(p.progress)}٪</b></div><Bar value={p.progress} label="نسبة الإنجاز" /></div>
              <div><div className="row between"><span className="muted">مستوى الالتزام بالإجراءات الفنية</span><b className="num">{number(p.compliance)}٪</b></div><Bar value={p.compliance} brand label="مستوى الالتزام" /></div>
              <dl className="dl">
                <div><dt>آخر زيارة ميدانية</dt><dd>{p.lastVisit ? dateLabel(p.lastVisit) : "لم تُسجَّل بعد"}</dd></div>
                <div><dt>صلاحية الإباحة حتى</dt><dd>{dateLabel(p.permitExpiry)}</dd></div>
                <div><dt>المقاول</dt><dd>{p.contractor || "غير مسجّل"}</dd></div>
                <div><dt>المكتب الاستشاري</dt><dd>{p.consultant || "غير مسجّل"}</dd></div>
              </dl>
              {active.length > 0 && <p className="notice warn" style={{ margin: 0 }}><TriangleAlert aria-hidden="true" /><span>توجد {number(active.length)} حالة قيد المعالجة على المشروع. آخر تحديث {shortDate(p.updatedAt)}.</span></p>}
            </div>
            <div className="stack"><h3>حالة الإجراءات المطلوبة</h3><ProcedureSteps steps={p.procedures} /></div>
          </div>
          <div className="form-actions"><button className="btn btn-primary" onClick={() => openProject(p.id)}>عرض الملف الرقمي للمبنى</button><button className="btn btn-secondary" onClick={() => openProject(p.id, "inquiries")}>استفسار أو تقييم</button></div>
        </div>
      </article>;
    })}</div>
  </>;
}

export default function Dashboard() {
  const { role } = usePortal();
  return role === "engineer" ? <Engineer /> : role === "contractor" ? <Contractor /> : role === "consultant" ? <Consultant /> : <Owner />;
}
