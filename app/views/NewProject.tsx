import { useState, type FormEvent } from "react";
import { Download, Save } from "lucide-react";
import { request, send } from "../firebase";
import { stages, wilayas } from "../model";
import { Dialog, Notice, useAction } from "../ui";

type Values = Record<string, string>;
const text: [string, string, boolean?][] = [["name", "اسم المشروع", true], ["area", "المنطقة"], ["plot", "رقم القطعة"], ["square", "المربع"], ["surveyNo", "رقم الرسم المساحي"], ["buildingType", "نوع المبنى"], ["use", "استخدام المبنى"], ["owner", "اسم المالك"], ["ownerPhone", "هاتف المالك"], ["contractor", "اسم المقاول"], ["contractorCR", "رقم السجل التجاري للمقاول"], ["contractorPhone", "هاتف المقاول"], ["consultant", "اسم المكتب الاستشاري"], ["consultantLicense", "رقم ترخيص المكتب الاستشاري"], ["consultantPhone", "هاتف المكتب الاستشاري"]];
const permitTypes = ["إباحة بناء جديد", "إباحة إضافة", "إباحة تعديل", "إباحة هدم وإعادة بناء"];

export default function NewProject({ canCreate, onClose, onDone }: { canCreate: boolean; onClose: () => void; onDone: (id: string) => void }) {
  const [values, setValues] = useState<Values>({ wilaya: wilayas[0], stage: stages[0], permitType: permitTypes[0], permitStatus: "سارية", startRequest: "غير مقدم", startApproval: "غير معتمد", insurance: "غير مسدد", documents: "غير مكتملة", progress: "0" });
  const [fetched, setFetched] = useState(""), lookup = useAction(), save = useAction();
  const set = (k: string, v: string) => setValues(x => ({ ...x, [k]: v }));
  function retrieve() {
    void lookup.run(async () => {
      const record = await request<Record<string, string | number | null>>("/api/permits?permit=" + encodeURIComponent(values.permit || ""));
      setValues(x => ({ ...x, ...Object.fromEntries(Object.entries(record).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)])) }));
      setFetched("استُرجعت بيانات الإباحة من السجل التجريبي. راجعها ثم احفظ المشروع.");
    });
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    void save.run(async () => { const r = await send<{ id: string }>("/api/projects", "POST", values); onDone(r.id); });
  }
  const demo = (values.permit || "").toUpperCase().startsWith("DEMO-");
  const field = (k: string, label: string, required = false, type = "text") => <label className="field" key={k}><span className={required ? "req" : ""}>{label}</span><input name={k} type={type} required={required} maxLength={150} value={values[k] || ""} onChange={e => set(k, e.target.value)} dir={k.endsWith("Phone") || k === "surveyNo" || k.endsWith("CR") || k.endsWith("License") ? "ltr" : undefined} inputMode={k.endsWith("Phone") ? "tel" : undefined} /></label>;
  return <Dialog wide title="إضافة مشروع" kicker="جواز السفر الرقمي للمبنى" onClose={onClose} footer={<><button form="np-form" className="btn btn-primary" disabled={save.busy}><Save aria-hidden="true" />{save.busy ? "جارٍ الحفظ…" : "حفظ المشروع"}</button><button type="button" className="btn btn-secondary" onClick={onClose}>إلغاء</button></>}>
    {!canCreate && <Notice kind="warn">حسابك غير معتمد بعد كمهندس بلدية، لذا يمكنك إضافة مشاريع تجريبية فقط (أرقام تبدأ بـ DEMO-). يعتمد المسؤول الإداري حسابات المهندسين من «الإدارة والصلاحيات».</Notice>}
    <form id="np-form" className="form" onSubmit={submit}>
      <fieldset><legend>رقم إباحة البناء</legend>
        <div className="search-row"><label className="field" style={{ flex: 1 }}><span className="req">رقم الإباحة</span><input name="permit" dir="ltr" required maxLength={40} pattern="[A-Za-z0-9\-]{2,40}" title="حروف لاتينية وأرقام وشرطات" value={values.permit || ""} onChange={e => set("permit", e.target.value)} aria-describedby="permit-hint" /></label>
          <button type="button" className="btn btn-secondary" style={{ alignSelf: "end" }} disabled={lookup.busy || !values.permit} onClick={retrieve}><Download aria-hidden="true" />{lookup.busy ? "جارٍ الاسترجاع…" : "استرجاع بيانات الإباحة"}</button></div>
        <small id="permit-hint" className="hint">يحاكي الاسترجاع نظام التراخيص الفنية الموحد (DEMO-3101 حتى DEMO-3106). الربط الفعلي يحتاج واجهة برمجية معتمدة، وحتى ذلك الحين تُدخل بيانات الإباحات الفعلية يدويًا.</small>
        <div aria-live="polite">{lookup.error && <Notice kind="error">{lookup.error}</Notice>}{fetched && <Notice kind="success">{fetched}</Notice>}</div>
      </fieldset>
      <fieldset><legend>بيانات المبنى والموقع</legend><div className="form-grid">
        {text.slice(0, 1).map(([k, l, r]) => field(k, l, r))}
        <label className="field"><span className="req">الولاية</span><select value={values.wilaya} onChange={e => set("wilaya", e.target.value)}>{wilayas.map(w => <option key={w}>{w}</option>)}</select></label>
        {text.slice(1, 7).map(([k, l]) => field(k, l))}
        {field("floors", "عدد الطوابق", false, "number")}{field("builtArea", "المساحة الإنشائية (م²)", false, "number")}
        <label className="field"><span>خط العرض</span><input type="number" step="any" min="-90" max="90" dir="ltr" required={!!values.lng} value={values.lat || ""} onChange={e => set("lat", e.target.value)} /></label>
        <label className="field"><span>خط الطول</span><input type="number" step="any" min="-180" max="180" dir="ltr" required={!!values.lat} value={values.lng || ""} onChange={e => set("lng", e.target.value)} /></label>
      </div></fieldset>
      <fieldset><legend>الإباحة والإجراءات</legend><div className="form-grid">
        <label className="field"><span>نوع الإباحة</span><select value={values.permitType} onChange={e => set("permitType", e.target.value)}>{permitTypes.map(o => <option key={o}>{o}</option>)}</select></label>
        {field("permitIssued", "تاريخ إصدار الإباحة", false, "date")}{field("permitExpiry", "تاريخ انتهاء الإباحة", false, "date")}
        <label className="field"><span>حالة الإباحة</span><select value={values.permitStatus} onChange={e => set("permitStatus", e.target.value)}>{["سارية", "منتهية", "موقوفة"].map(o => <option key={o}>{o}</option>)}</select></label>
        <label className="field"><span>طلب الشروع في البناء</span><select value={values.startRequest} onChange={e => set("startRequest", e.target.value)}>{["مقدم", "غير مقدم"].map(o => <option key={o}>{o}</option>)}</select></label>
        <label className="field"><span>اعتماد الشروع في البناء</span><select value={values.startApproval} onChange={e => set("startApproval", e.target.value)}>{["معتمد", "قيد المراجعة", "غير معتمد"].map(o => <option key={o}>{o}</option>)}</select></label>
        <label className="field"><span>مبلغ التأمين</span><select value={values.insurance} onChange={e => set("insurance", e.target.value)}>{["مسدد", "غير مسدد"].map(o => <option key={o}>{o}</option>)}</select></label>
        <label className="field"><span>المستندات المطلوبة</span><select value={values.documents} onChange={e => set("documents", e.target.value)}>{["مكتملة", "غير مكتملة"].map(o => <option key={o}>{o}</option>)}</select></label>
        <label className="field"><span>المرحلة الإنشائية</span><select value={values.stage} onChange={e => set("stage", e.target.value)}>{stages.map(o => <option key={o}>{o}</option>)}</select></label>
        {field("progress", "نسبة الإنجاز (٪)", false, "number")}
      </div>
        <label className="field"><span>وصف الأعمال المعتمدة</span><textarea maxLength={600} value={values.workDescription || ""} onChange={e => set("workDescription", e.target.value)} /></label>
      </fieldset>
      <fieldset><legend>أطراف المشروع</legend><div className="form-grid">{text.slice(7).map(([k, l]) => field(k, l))}</div>
        <small className="hint">بعد الحفظ يُنشأ رمز QR خاص بالمبنى تلقائيًا في «بيانات المبنى». امنح كل طرف صلاحية الوصول ببريده من تبويب «المشاركة».</small></fieldset>
      {!canCreate && values.permit && !demo && <Notice kind="error">رقم الإباحة الفعلي يتطلب حساب مهندس معتمد.</Notice>}
      <div aria-live="polite">{save.error && <Notice kind="error">{save.error}</Notice>}</div>
    </form>
  </Dialog>;
}
