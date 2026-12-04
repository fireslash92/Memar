import { useEffect, useState, type ReactNode } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { ArrowRight, CircleCheck, Clock3, CircleX, LogIn, MapPin, ShieldCheck } from "lucide-react";
import { firebaseClient, publicRequest, request } from "./firebase";
import { roles, roleNames, dateLabel, number, type Role } from "./model";
import { go } from "./route";
import { GovLogo, Loading, Notice } from "./ui";

// What the public card stores for the scanned page (see publicView in app/core/model.js).
export type Sheet = {
  permitType: string; permitIssued: string | null; permitExpiry: string | null; permitStatus: string; workDescription: string;
  use: string; floors: number | null; builtArea: number | null;
  governorate: string; plot: string; square: string; surveyNo: string; lat: number | null; lng: number | null;
  owner: string; contractor: string; contractorCR: string; contractorPhone: string;
  consultant: string; consultantLicense: string; consultantPhone: string;
  startRequest: string; startApproval: string; insurance: string; openWarnings: number; openViolations: number; treatment: string;
};
export type ScannedBuilding = {
  name: string; permit: string; wilaya: string; area: string; buildingType: string; stage: string; progress: number;
  permitValid: boolean; status: string; demo: boolean; updatedAt?: string; sheet?: Partial<Sheet>;
};
type Private = { role: Role | null; owner?: string; ownerPhone?: string };

const en: Record<string, string> = {
  "سارية": "Valid", "منتهية": "Expired", "موقوفة": "Suspended", "قيد التجديد": "Under renewal",
  "مقدم": "Submitted", "غير مقدم": "Not submitted", "معتمد": "Approved", "قيد المراجعة": "Under review", "غير معتمد": "Not approved",
  "مسدد": "Paid", "غير مسدد": "Not paid",
  "إباحة بناء جديد": "New building permit", "إباحة إضافة": "Extension permit", "إباحة تعديل": "Modification permit", "إباحة هدم وإعادة بناء": "Demolition and rebuild permit",
  "البريمي": "Al Buraimi", "محضة": "Mahdah", "السنينة": "As Sunaynah",
  "مستوفٍ": "Compliant", "قيد المتابعة": "Under follow-up", "يتطلب معالجة": "Action required",
  "الشروع في البناء": "Construction start", "أعمال الحفر": "Excavation", "الأساسات": "Foundations", "الهيكل الإنشائي": "Structure",
  "الأعمال المعمارية": "Architectural works", "التشطيبات": "Finishing", "إتمام الأعمال": "Completion"
};
type State = "done" | "review" | "todo";
const stateText: Record<State, [string, string]> = { done: ["مكتمل", "Completed"], review: ["قيد المراجعة", "Under review"], todo: ["غير مكتمل", "Incomplete"] };
const stateIcon = { done: CircleCheck, review: Clock3, todo: CircleX };

function Status({ state, ar, enText }: { state: State; ar?: string; enText?: string }) {
  const Icon = stateIcon[state];
  return <span className={"bs-status bs-" + state}><Icon aria-hidden="true" /><span>{ar || stateText[state][0]}<small lang="en" dir="ltr">{enText || stateText[state][1]}</small></span></span>;
}
const blank = (v: unknown) => v == null || v === "";
function Value({ ar, enValue, ltr }: { ar: ReactNode; enValue?: string; ltr?: boolean }) {
  if (blank(ar)) return <span className="muted">—</span>;
  return <>{ltr ? <bdi dir="ltr">{ar}</bdi> : ar}{enValue && <small lang="en" dir="ltr">{enValue}</small>}</>;
}
function Row({ ar, label, children }: { ar: string; label: string; children: ReactNode }) {
  return <tr><th scope="row">{ar}<small lang="en" dir="ltr">{label}</small></th><td>{children}</td></tr>;
}
function Section({ n, ar, label, children }: { n: string; ar: string; label: string; children: ReactNode }) {
  const id = "bs-" + n;
  return <section className="bs-section" aria-labelledby={id}>
    <h2 id={id}><span className="bs-num" aria-hidden="true">{n}</span><span>{ar}<small lang="en" dir="ltr">{label}</small></span></h2>
    <table className="bs-table"><tbody>{children}</tbody></table>
  </section>;
}

// Page opened by scanning the QR code on the site board. The code holds only the project id,
// so what it shows always follows the project's current records.
export default function BuildingSheet({ id }: { id: string }) {
  const [b, setB] = useState<ScannedBuilding | null>(null), [error, setError] = useState("");
  const [priv, setPriv] = useState<Private | null>(null);
  const [portal, setPortal] = useState<Role>(() => { try { const v = localStorage.getItem("mimar-portal"); return roles.includes(v as Role) ? v as Role : "owner"; } catch { return "owner"; } });
  useEffect(() => {
    document.title = "بطاقة بيانات المبنى · Building Information Card · مِعمار";
    publicRequest<ScannedBuilding>("/api/public/projects/" + encodeURIComponent(id)).then(setB, e => setError((e as Error).message));
  }, [id]);
  useEffect(() => {
    const client = firebaseClient(); if (!client) return;
    return onAuthStateChanged(client.auth, user => {
      if (!user || !user.emailVerified) { setPriv(null); return; }
      request<Private>("/api/sheet/" + encodeURIComponent(id)).then(setPriv, () => setPriv(null));
    });
  }, [id]);

  const s: Partial<Sheet> = b?.sheet || {};
  const today = new Date(Date.now() + 4 * 3600000).toISOString().slice(0, 10);
  const expired = !!s.permitExpiry && s.permitExpiry < today;
  const permitState: State = expired ? "todo" : s.permitStatus === "سارية" ? "done" : s.permitStatus === "قيد التجديد" ? "review" : s.permitStatus ? "todo" : (b?.permitValid ? "done" : "todo");
  const yes = (v: string | undefined, ok: string): State => v === ok ? "done" : "todo";
  const approval: State = s.startApproval === "معتمد" ? "done" : s.startApproval === "قيد المراجعة" ? "review" : "todo";
  const openCases = (s.openWarnings ?? 0) + (s.openViolations ?? 0);
  const treatment: State = s.treatment === "مكتمل" ? "done" : s.treatment === "يحتاج إلى مراجعة" ? "review" : "todo";
  const known = s.treatment != null;
  const place = [s.governorate || "البريمي", b?.wilaya, b?.area].filter(Boolean).join(" · ");
  const placeEn = [en[s.governorate || "البريمي"] ? en[s.governorate || "البريمي"] + " Governorate" : "", en[b?.wilaya || ""] || ""].filter(Boolean).join(" · ");
  const overall: State = b?.status === "مستوفٍ" ? "done" : b?.status === "يتطلب معالجة" ? "todo" : "review";

  return <main className="bs-page" id="main" dir="rtl">
    <nav className="bs-nav" aria-label="التنقل"><a href="./" className="btn btn-ghost btn-sm"><ArrowRight aria-hidden="true" />الصفحة الرئيسية<span lang="en" dir="ltr" className="bs-en-inline"> · Home</span></a></nav>
    {error ? <Notice kind="error">{error}</Notice> : !b ? <Loading /> : <article className="bs-doc">
      <header className="bs-head">
        <GovLogo height={58} />
        <div className="bs-title">
          <p className="bs-kicker">منصة مِعمار للرقابة الإنشائية <span lang="en" dir="ltr">Memar Construction Oversight Platform</span></p>
          <h1>بطاقة بيانات المبنى<small lang="en" dir="ltr">Building Information Card</small></h1>
        </div>
      </header>
      <div className="bs-summary">
        <div><span className="bs-label">رقم الإباحة <small lang="en" dir="ltr">Permit No.</small></span><b className="bs-permit" dir="ltr">{b.permit}</b></div>
        <div><span className="bs-label">المشروع <small lang="en" dir="ltr">Project</small></span><b>{b.name}</b></div>
        <div><span className="bs-label">الحالة العامة <small lang="en" dir="ltr">Overall status</small></span><Status state={overall} ar={b.status} enText={en[b.status]} /></div>
      </div>
      {b.demo && <Notice kind="warn">بيانات تجريبية تحاكي نظام التراخيص الفنية الموحد. <span lang="en" dir="ltr">Demo data simulating the unified technical licensing system.</span></Notice>}

      <Section n="١" ar="بيانات إباحة البناء" label="Building permit">
        <Row ar="رقم الإباحة" label="Permit number"><Value ar={b.permit} ltr /></Row>
        <Row ar="نوع الإباحة" label="Permit type"><Value ar={s.permitType} enValue={en[s.permitType || ""]} /></Row>
        <Row ar="تاريخ الإصدار" label="Issue date"><Value ar={s.permitIssued ? dateLabel(s.permitIssued) : ""} enValue={s.permitIssued || undefined} /></Row>
        <Row ar="تاريخ الانتهاء" label="Expiry date"><Value ar={s.permitExpiry ? dateLabel(s.permitExpiry) : ""} enValue={s.permitExpiry || undefined} /></Row>
        <Row ar="حالة الإباحة" label="Permit status"><Status state={permitState} ar={expired ? "منتهية" : s.permitStatus || (b.permitValid ? "سارية" : "غير سارية")} enText={expired ? "Expired" : en[s.permitStatus || ""] || (b.permitValid ? "Valid" : "Not valid")} /></Row>
        <Row ar="وصف الأعمال المعتمدة" label="Approved works"><Value ar={s.workDescription} /></Row>
        <Row ar="نوع المبنى واستخدامه" label="Building type and use"><Value ar={[b.buildingType, s.use].filter(Boolean).join(" · ")} /></Row>
        <Row ar="عدد الطوابق · المساحة البنائية" label="Floors · built-up area"><Value ar={s.floors == null && s.builtArea == null ? "" : number(s.floors) + " · " + (s.builtArea == null ? "—" : number(s.builtArea) + " م²")} /></Row>
        <Row ar="المرحلة الإنشائية · الإنجاز" label="Stage · progress"><Value ar={b.stage + " · " + number(b.progress) + "٪"} enValue={(en[b.stage] || "") + " · " + b.progress + "%"} /></Row>
      </Section>

      <Section n="٢" ar="بيانات الأرض" label="Land">
        <Row ar="المحافظة · الولاية · المنطقة" label="Governorate · Wilayat · Area"><Value ar={place} enValue={placeEn} /></Row>
        <Row ar="رقم القطعة · المربع" label="Plot · Block"><Value ar={[s.plot, s.square].some(Boolean) ? (s.plot || "—") + " · " + (s.square || "—") : ""} /></Row>
        <Row ar="رقم الرسم المساحي" label="Survey drawing no."><Value ar={s.surveyNo} ltr /></Row>
        <Row ar="الموقع الجغرافي" label="Location">{s.lat != null && s.lng != null
          ? <span className="bs-loc"><bdi dir="ltr">{s.lat.toFixed(5)}, {s.lng.toFixed(5)}</bdi><a className="btn btn-secondary btn-sm" href={"https://www.google.com/maps/search/?api=1&query=" + s.lat + "," + s.lng} target="_blank" rel="noopener noreferrer"><MapPin aria-hidden="true" />الخريطة<span lang="en" dir="ltr"> · Map</span><span className="sr-only"> (تفتح في نافذة جديدة)</span></a></span>
          : <span className="muted">—</span>}</Row>
      </Section>

      <Section n="٣" ar="بيانات المالك" label="Owner">
        <Row ar="اسم المالك" label="Owner name"><Value ar={priv?.role ? priv.owner : s.owner} /></Row>
        {priv?.role ? <Row ar="هاتف المالك" label="Owner phone"><Value ar={priv.ownerPhone} ltr /></Row>
          : <tr><td colSpan={2} className="bs-note"><ShieldCheck aria-hidden="true" />تظهر بيانات المالك كاملة لأطراف المشروع بعد تسجيل الدخول.<small lang="en" dir="ltr">Full owner details are shown to project parties after sign-in.</small></td></tr>}
        {priv?.role && <tr><td colSpan={2} className="bs-note"><ShieldCheck aria-hidden="true" />تطّلع على هذه البيانات بصفتك {roleNames[priv.role]}.<small lang="en" dir="ltr">You are viewing as a project party.</small></td></tr>}
      </Section>

      <Section n="٤" ar="بيانات المقاول" label="Contractor">
        <Row ar="اسم الشركة أو المؤسسة" label="Company name"><Value ar={s.contractor} /></Row>
        <Row ar="رقم السجل التجاري" label="Commercial registration no."><Value ar={s.contractorCR} ltr /></Row>
        <Row ar="رقم الهاتف المسجل" label="Registered phone"><Value ar={s.contractorPhone} ltr /></Row>
      </Section>

      <Section n="٥" ar="بيانات الاستشاري" label="Consultant">
        <Row ar="اسم المكتب الاستشاري" label="Consultancy office"><Value ar={s.consultant} /></Row>
        <Row ar="رقم الترخيص" label="Licence no."><Value ar={s.consultantLicense} ltr /></Row>
        <Row ar="رقم الهاتف المسجل" label="Registered phone"><Value ar={s.consultantPhone} ltr /></Row>
      </Section>

      <Section n="٦" ar="حالة الإجراءات البلدية" label="Municipal procedures">
        <Row ar="تقديم طلب الشروع في البناء" label="Construction start request">{s.startRequest ? <Status state={yes(s.startRequest, "مقدم")} ar={s.startRequest} enText={en[s.startRequest]} /> : <span className="muted">—</span>}</Row>
        <Row ar="اعتماد الشروع في البناء" label="Construction start approval">{s.startApproval ? <Status state={approval} ar={s.startApproval} enText={en[s.startApproval]} /> : <span className="muted">—</span>}</Row>
        <Row ar="سداد مبلغ التأمين" label="Insurance deposit">{s.insurance ? <Status state={yes(s.insurance, "مسدد")} ar={s.insurance} enText={en[s.insurance]} /> : <span className="muted">—</span>}</Row>
        <Row ar="الإنذارات والمخالفات الفنية" label="Warnings and technical violations">{!known ? <span className="muted">—</span> : openCases
          ? <Status state="todo" ar={"قائمة: " + number(s.openWarnings ?? 0) + " إنذار، " + number(s.openViolations ?? 0) + " مخالفة"} enText={"Open: " + (s.openWarnings ?? 0) + " warning(s), " + (s.openViolations ?? 0) + " violation(s)"} />
          : <Status state="done" ar="لا توجد حالات قائمة" enText="None open" />}</Row>
        <Row ar="معالجة المخالفات" label="Violation remediation">{!known ? <span className="muted">—</span> : <Status state={treatment} ar={treatment === "todo" ? "غير مكتملة" : treatment === "review" ? "قيد المراجعة" : "مكتملة"} enText={stateText[treatment][1]} />}</Row>
      </Section>

      <ul className="bs-legend" aria-label="دلالة الألوان · Colour key">
        <li><Status state="done" /></li><li><Status state="review" /></li><li><Status state="todo" /></li>
      </ul>
      <p className="bs-foot">لا تعرض هذه البطاقة تفاصيل المخالفات ولا البيانات الشخصية. {b.updatedAt && <>آخر تحديث: {dateLabel(b.updatedAt, true)}.</>}
        <small lang="en" dir="ltr">This card shows no violation details or personal data.{b.updatedAt ? " Last updated: " + b.updatedAt.slice(0, 16).replace("T", " ") + " UTC." : ""}</small></p>

      {!priv?.role && <section className="card card-pad stack bs-login" aria-labelledby="open-title"><h2 id="open-title">عرض الملف الكامل حسب صلاحيتك<small lang="en" dir="ltr">Open the full file with your access</small></h2>
        <label className="field"><span>دورك في المشروع · Your role</span><select value={portal} onChange={e => setPortal(e.target.value as Role)}>{roles.map(r => <option key={r} value={r}>{roleNames[r]}</option>)}</select></label>
        <button className="btn btn-primary" onClick={() => go({ portal, project: id })}><LogIn aria-hidden="true" />تسجيل الدخول وفتح الملف<span lang="en" dir="ltr"> · Sign in</span></button>
      </section>}
      {priv?.role && <button className="btn btn-primary" onClick={() => go({ portal: priv.role!, project: id })}><LogIn aria-hidden="true" />فتح الملف الرقمي للمبنى<span lang="en" dir="ltr"> · Open building file</span></button>}
    </article>}
  </main>;
}
