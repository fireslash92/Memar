// Types and Arabic labels shared by every screen. Mirrors functions/model.js.
export type Role = "engineer" | "contractor" | "consultant" | "owner";
export const roles: Role[] = ["engineer", "contractor", "consultant", "owner"];
export const roleNames: Record<Role, string> = { engineer: "مهندس البلدية", contractor: "المقاول", consultant: "الاستشاري", owner: "المالك" };
export const portalNames: Record<Role, string> = { engineer: "بوابة مهندس البلدية", contractor: "بوابة المقاول", consultant: "بوابة الاستشاري", owner: "بوابة المالك" };
export const portalIntro: Record<Role, string> = {
  engineer: "الرقابة الفنية والزيارات الميدانية وإصدار الإنذارات والمخالفات ومراجعة المعالجات.",
  contractor: "متابعة المشاريع المسندة إليك والرد على الإنذارات والمخالفات ورفع الإجراءات التصحيحية.",
  consultant: "الإشراف على المشاريع وتسجيل مراحل التنفيذ وتقديم التقارير الفنية.",
  owner: "متابعة حالة مشروعك والإجراءات المطلوبة والمستجدات دون مراجعة البلدية."
};

export const wilayas = ["البريمي", "محضة", "السنينة"];
export const stages = ["الشروع في البناء", "أعمال الحفر", "الأساسات", "الهيكل الإنشائي", "الأعمال المعمارية", "التشطيبات", "إتمام الأعمال"];
export const severities = ["منخفضة", "متوسطة", "مرتفعة"];
export const checklist = ["إجراءات الشروع في البناء", "سداد مبلغ التأمين", "الالتزام بالمخططات المعتمدة", "الالتزام بالاشتراطات الفنية", "سلامة الموقع والسياج", "اللوحة التعريفية للمشروع"];
export const checkStates = ["مستوفى", "غير مستوفى", "لا ينطبق", "تعذّر التحقق"];

export type CaseType = "note" | "alert" | "warning" | "violation" | "stop";
export const caseTypes: CaseType[] = ["note", "alert", "warning", "violation", "stop"];
export type Kind = CaseType | "visit" | "followup" | "approve" | "reject" | "request_info" | "verify_visit" | "close" | "escalate" | "extend" | "response" | "report" | "stage" | "inquiry" | "rating" | "message";
export const eventNames: Record<Kind, string> = {
  visit: "زيارة ميدانية", note: "ملاحظة فنية", alert: "تنبيه", warning: "إنذار فني", violation: "مخالفة فنية", stop: "توصية بإيقاف الأعمال",
  followup: "طلب زيارة متابعة", approve: "قبول المعالجة", reject: "رفض المعالجة", request_info: "طلب مستندات أو توضيحات",
  verify_visit: "جدولة زيارة تحقق", close: "إغلاق بعد التحقق", escalate: "تصعيد الإجراء", extend: "تمديد مهلة المعالجة",
  response: "رد المقاول", report: "تقرير استشاري", stage: "تحديث مرحلة البناء", inquiry: "استفسار", rating: "تقييم الخدمة", message: "رسالة"
};
export type CaseStatus = "new" | "notified" | "seen" | "in_progress" | "responded" | "under_review" | "needs_completion" | "resolved" | "closed" | "escalated";
export const caseStatusNames: Record<CaseStatus, string> = {
  new: "جديدة", notified: "تم إرسال الإشعار", seen: "تم الاطلاع", in_progress: "قيد المعالجة", responded: "تم تقديم الرد",
  under_review: "قيد المراجعة", needs_completion: "تحتاج إلى استكمال", resolved: "تمت المعالجة", closed: "مغلقة", escalated: "مصعّدة"
};
export const finished: CaseStatus[] = ["resolved", "closed"];
export const responseKinds = { seen: "تم الاطلاع على الإنذار أو المخالفة", in_progress: "جارٍ تنفيذ الإجراءات التصحيحية", corrected: "تم تصحيح المخالفة", clarification: "طلب توضيح إضافي", objection: "تقديم مبررات أو اعتراض للمراجعة", extension: "طلب تمديد مهلة المعالجة" } as const;
export type ResponseKind = keyof typeof responseKinds;

export type Tone = "green" | "yellow" | "orange" | "red" | "grey";
export const toneNames: Record<Tone, string> = { green: "مستوفٍ ولا مخالفات قائمة", yellow: "ملاحظات أو إنذارات قيد المعالجة", orange: "مخالفات فنية قائمة", red: "أولوية رقابية مرتفعة", grey: "لم تتم زيارته أو بياناته غير مكتملة" };

export type Case = { id: string; type: CaseType; refNo: string; category: string; severity: string; due: string | null; status: CaseStatus; createdAt: string; firstResponseAt: string | null; resolvedAt: string | null; closedAt: string | null; overdue: boolean };
export type Procedure = { key: string; name: string; state: "مكتمل" | "قيد الإجراء" | "غير مكتمل" | "يحتاج إلى مراجعة" };
export type Project = {
  id: string; name: string; permit: string; wilaya: string; area: string; plot: string; square: string; lat: number | null; lng: number | null;
  owner: string; ownerPhone: string; contractor: string; contractorPhone: string; consultant: string; consultantPhone: string;
  permitType?: string; workDescription?: string; surveyNo?: string; contractorCR?: string; consultantLicense?: string; startApproval?: string;
  buildingType: string; use: string; floors: number | null; builtArea: number | null; permitIssued: string | null; permitExpiry: string | null;
  permitStatus: string; startRequest: string; insurance: string; documents: string; stage: string; progress: number; status: string;
  demo: boolean; role: Role; visits: number; lastVisit: string | null; updatedAt: string; createdAt: string;
  cases: Case[]; procedures: Procedure[]; priority: { score: number; level: string; reasons: string[] } | null; tone: Tone; compliance: number; open: number; overdue: number;
  ratings?: { count: number; quality: number; ease: number };
};
export type Entry = {
  id: string; type: Kind; body: string; author: string; authorUid?: string; createdAt: string; ref?: string | null; refNo?: string; status?: string;
  mime?: string | null; attachment?: string | null; category?: string; classification?: string; article?: string; severity?: string; remedy?: string; due?: string | null;
  visitNo?: number; visitKind?: string; stage?: string; result?: string; required?: string; checks?: Record<string, string>; lat?: number | null; lng?: number | null;
  kind?: ResponseKind; progress?: number; quality?: number; ease?: number; scheduled?: string | null; fromStatus?: CaseStatus; toStatus?: CaseStatus;
};
export type Member = { email: string; role: Role };
export type Audit = { at: string; name: string; action: string; detail: string };
export type Me = { user: { email: string; displayName: string }; staff: "engineer" | "admin" | null; admin: boolean; portals: Record<Role, number>; canCreate: boolean };

const dateFormat = new Intl.DateTimeFormat("ar-OM", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Muscat" });
const timeFormat = new Intl.DateTimeFormat("ar-OM", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Muscat" });
const shortFormat = new Intl.DateTimeFormat("ar-OM", { day: "numeric", month: "short", timeZone: "Asia/Muscat" });
export function dateLabel(value: string | null | undefined, withTime = false) {
  if (!value) return "—";
  const d = new Date(value.length === 10 ? value + "T00:00:00+04:00" : value);
  return Number.isNaN(d.getTime()) ? value : (withTime ? timeFormat : dateFormat).format(d);
}
export const shortDate = (value: string | null | undefined) => value ? shortFormat.format(new Date(value)) : "—";
export const number = (v: number | null | undefined, digits = 0) => v == null ? "—" : new Intl.NumberFormat("ar-OM", { maximumFractionDigits: digits }).format(v);
export const today = () => new Date(Date.now() + 4 * 3600000).toISOString().slice(0, 10);
export const daysUntil = (day: string) => Math.round((Date.parse(day) - Date.parse(today())) / 86400000);
export const statusTone = (s: string): Tone => s === "مستوفٍ" ? "green" : s === "يتطلب معالجة" ? "red" : "yellow";
export const caseTone = (c: Pick<Case, "status" | "overdue">): Tone => c.overdue ? "red" : finished.includes(c.status) ? "green" : c.status === "escalated" ? "red" : ["responded", "under_review"].includes(c.status) ? "yellow" : "orange";
export const procTone = (s: Procedure["state"]): Tone => s === "مكتمل" ? "green" : s === "قيد الإجراء" ? "yellow" : s === "يحتاج إلى مراجعة" ? "orange" : "grey";
