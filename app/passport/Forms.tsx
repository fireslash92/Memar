import { useRef, useState, type FormEvent } from "react";
import { LocateFixed, Sparkles } from "lucide-react";
import { checkStates, checklist, eventNames, severities, stages, today, type Kind, type Project, type Role } from "../model";
import { classify } from "../guide";
import { Notice, useAction, useToast } from "../ui";
import FieldAssist from "../FieldAssist";
import VisitDraft, { removeVisitDraft } from "../VisitDraft";
import { FileField, fileOf, postEvent } from "./shared";

const choices: Record<Role, Kind[]> = {
  engineer: ["visit", "violation", "warning", "alert", "note", "stop", "followup", "message"],
  contractor: ["message"], consultant: ["stage", "report", "message"], owner: ["inquiry", "rating", "message"]
};
const hints: Partial<Record<Kind, string>> = {
  visit: "سجّل نتيجة الزيارة وقائمة التحقق. يُحدّث ذلك مرحلة البناء وتاريخ آخر زيارة.",
  violation: "تُرسل المخالفة فورًا إلى المقاول والاستشاري والمالك مع رقم مرجعي ومهلة معالجة.",
  warning: "يُمنح المقاول مهلة للمعالجة قبل اتخاذ إجراء أشد.",
  stop: "توصية بإيقاف الأعمال تُرفع وفق الأنظمة المعتمدة، ويُشعر بها جميع الأطراف.",
  followup: "حدّد موعد زيارة المتابعة؛ يُذكَّر الأطراف قبل الموعد.",
  stage: "يحدّث المرحلة الحالية ونسبة الإنجاز المعروضة لجميع الأطراف.",
  report: "تقرير إشرافي عام. للتقرير على حالة محددة استخدم زر «تقرير فني على الحالة» في تبويب الحالات.",
  inquiry: "يصل الاستفسار إلى مهندس البلدية ويظهر رده في هذا التبويب.",
  message: "رسالة موثقة في سجل المشروع لبقية الأطراف."
};

export default function ActionForms({ project, role, endpoint, onDone, only }: { project: Project; role: Role; endpoint: string; onDone: () => Promise<void>; only?: Kind[] }) {
  const list = only || choices[role];
  const [type, setType] = useState<Kind>(list[0]), [body, setBody] = useState(""), [geo, setGeo] = useState(""), [suggest, setSuggest] = useState("");
  const form = useRef<HTMLFormElement>(null), action = useAction(), toast = useToast();
  const isCase = ["note", "alert", "warning", "violation", "stop"].includes(type), strict = ["warning", "violation", "stop"].includes(type);
  function locate() {
    if (!navigator.geolocation) { setGeo("المتصفح لا يدعم تحديد الموقع."); return; }
    setGeo("جارٍ تحديد الموقع…");
    navigator.geolocation.getCurrentPosition(p => {
      const f = form.current; if (!f) return;
      (f.elements.namedItem("lat") as HTMLInputElement).value = p.coords.latitude.toFixed(6);
      (f.elements.namedItem("lng") as HTMLInputElement).value = p.coords.longitude.toFixed(6);
      setGeo("سُجّل موقع الزيارة بدقة " + Math.round(p.coords.accuracy) + " م تقريبًا.");
    }, () => setGeo("تعذّر تحديد الموقع. تحقّق من الإذن."), { enableHighAccuracy: true, timeout: 15000 });
  }
  function classifyNote() {
    const r = classify(body), f = form.current;
    if (!r || !f) { setSuggest("لم يُعثر على تصنيف مقترح لهذا الوصف. اختر التصنيف يدويًا."); return; }
    const set = (n: string, v: string) => { const el = f.elements.namedItem(n) as HTMLInputElement | HTMLSelectElement | null; if (el && !el.value) el.value = v; };
    set("category", r.category); set("classification", r.classification); set("article", r.requirement); set("remedy", r.remedies.join("، "));
    (f.elements.namedItem("severity") as HTMLSelectElement).value = r.severity;
    setSuggest("اقتراح آلي: " + r.category + " · " + r.classification + " · شدة " + r.severity + ". المستندات المقترحة: " + r.docs.join("، ") + ". راجع الحقول قبل الإصدار، فالقرار للمهندس.");
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const el = e.currentTarget, f = new FormData(el);
    const fields: Record<string, string> = { type };
    for (const [k, v] of f) if (k !== "file" && typeof v === "string" && v.trim()) fields[k] = v.trim();
    fields.body = body.trim();
    void action.run(async () => {
      await postEvent(endpoint, fields, fileOf(f));
      if (type === "visit") await removeVisitDraft(project.id).catch(() => undefined);
      el.reset(); setBody(""); setSuggest(""); setGeo(""); toast("سُجّل: " + eventNames[type]); await onDone();
    });
  }
  return <div className="stack">
    {list.length > 1 && <div className="chips" role="group" aria-label="نوع الإجراء">{list.map(k => <button key={k} type="button" className="chip" aria-pressed={type === k} onClick={() => { setType(k); action.setError(""); setSuggest(""); }}>{eventNames[k]}</button>)}</div>}
    <form ref={form} className="form card card-pad" onSubmit={submit} aria-labelledby="action-title" key={type}>
      <h2 id="action-title">{eventNames[type]}</h2>
      {hints[type] && <p className="hint">{hints[type]}</p>}
      {type === "visit" && <fieldset className="stack"><legend>بيانات الزيارة</legend><div className="form-grid">
        <label className="field"><span className="req">نوع الزيارة</span><select name="visitKind" required defaultValue="دورية"><option>دورية</option><option>متابعة</option><option>تحقق من معالجة</option><option>بناءً على بلاغ</option></select></label>
        <label className="field"><span className="req">المرحلة الإنشائية الحالية</span><select name="stage" required defaultValue={project.stage}>{stages.map(s => <option key={s}>{s}</option>)}</select></label>
        <label className="field"><span className="req">نتيجة الزيارة</span><select name="result" required defaultValue="مستوفٍ"><option>مستوفٍ</option><option>ملاحظات بسيطة</option><option>يتطلب معالجة</option><option>تعذّر الدخول إلى الموقع</option></select></label>
        <label className="field"><span>الإجراء المطلوب</span><input name="required" maxLength={300} /></label>
      </div></fieldset>}
      {type === "visit" && <fieldset><legend>قائمة التحقق الميداني</legend><div className="form-grid">{checklist.map((c, i) => <label className="field" key={c}><span>{c}</span><select name={"check" + i} defaultValue="تعذّر التحقق">{checkStates.map(s => <option key={s}>{s}</option>)}</select></label>)}</div></fieldset>}
      {isCase && <div className="form-grid">
        <label className="field"><span className={type !== "note" ? "req" : ""}>التصنيف الرئيسي</span><input name="category" required={type !== "note"} maxLength={120} list="case-categories" /></label>
        <label className="field"><span>التصنيف الفرعي</span><input name="classification" maxLength={120} /></label>
        <label className="field"><span>المادة أو الاشتراط المخالف</span><input name="article" maxLength={200} /></label>
        <label className="field"><span>درجة الشدة</span><select name="severity" defaultValue="متوسطة">{severities.map(s => <option key={s}>{s}</option>)}</select></label>
        <label className="field"><span className={strict ? "req" : ""}>المهلة المحددة للمعالجة</span><input type="date" name="due" required={strict} min={today()} /></label>
        <datalist id="case-categories"><option value="سلامة الموقع" /><option value="الاشتراطات الإنشائية" /><option value="الالتزام بالمخططات" /><option value="التراخيص والإجراءات" /><option value="تنظيم الموقع" /><option value="اللوحة التعريفية" /></datalist>
      </div>}
      {(type === "stage") && <div className="form-grid">
        <label className="field"><span className="req">المرحلة الحالية</span><select name="stage" required defaultValue={project.stage}>{stages.map(s => <option key={s}>{s}</option>)}</select></label>
        <label className="field"><span className="req">نسبة الإنجاز (٪)</span><input type="number" name="progress" min={0} max={100} step={1} required defaultValue={project.progress} inputMode="numeric" /></label>
      </div>}
      {type === "followup" && <label className="field"><span className="req">موعد زيارة المتابعة</span><input type="date" name="scheduled" required min={today()} /></label>}
      {type === "rating" && <div className="form-grid">{([["quality", "جودة الخدمة"], ["ease", "سهولة استخدام المنصة"]] as const).map(([n, label]) => <fieldset key={n}><legend className="req">{label}</legend><div className="rating">{[1, 2, 3, 4, 5].map(v => <label key={v}><input type="radio" name={n} value={v} required /><span>{v}</span><span className="sr-only"> من ٥</span></label>)}</div></fieldset>)}</div>}

      <label className="field"><span className={type === "rating" ? "" : "req"}>{type === "visit" ? "ملاحظات الزيارة" : isCase ? "وصف الحالة" : type === "rating" ? "ملاحظاتك (اختياري)" : "النص"}</span>
        <textarea name="body" rows={4} maxLength={8000} required={type !== "rating"} value={body} onChange={e => setBody(e.target.value)} /></label>
      {role === "engineer" && (type === "visit" || isCase) && <FieldAssist body={body} onText={setBody} />}
      {isCase && <div className="stack"><button type="button" className="btn btn-secondary btn-sm" onClick={classifyNote} disabled={body.trim().length < 3} style={{ alignSelf: "start" }}><Sparkles aria-hidden="true" />اقتراح تصنيف من الوصف</button><p role="status" className="hint">{suggest}</p></div>}
      {isCase && <label className="field"><span className={strict ? "req" : ""}>الإجراء التصحيحي المطلوب</span><textarea name="remedy" rows={2} maxLength={1000} required={strict} /></label>}
      {type === "visit" && <div className="stack"><input type="hidden" name="lat" /><input type="hidden" name="lng" /><button type="button" className="btn btn-secondary btn-sm" onClick={locate} style={{ alignSelf: "start" }}><LocateFixed aria-hidden="true" />تسجيل موقع الزيارة الحالي</button><p role="status" className="hint">{geo}</p></div>}
      {type !== "rating" && type !== "stage" && type !== "followup" && <FileField />}
      {type === "visit" && <VisitDraft id={project.id} formRef={form} onNotes={setBody} />}
      <div aria-live="polite">{action.error && <Notice kind="error">{action.error}</Notice>}</div>
      <div className="form-actions"><button className="btn btn-primary" disabled={action.busy}>{action.busy ? "جارٍ الحفظ…" : type === "visit" ? "حفظ الزيارة" : isCase ? "إصدار وإشعار الأطراف" : "إرسال"}</button></div>
    </form>
  </div>;
}
