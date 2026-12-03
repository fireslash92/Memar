import Evidence from "./Evidence";
import { useState, type FormEvent } from "react";
import { Printer } from "lucide-react";
import { caseTone, caseStatusNames, dateLabel, daysUntil, eventNames, finished, responseKinds, type Case, type CaseStatus, type Entry, type Project, type Role } from "../model";
import { Badge, Notice, useAction, useToast } from "../ui";
import { Attachment, FileField, PrintSheet, SheetHead, fileOf, postEvent, str } from "./shared";

const answerable: CaseStatus[] = ["new", "notified", "seen", "in_progress", "needs_completion", "escalated"];
const reviewable: CaseStatus[] = ["responded", "under_review"];
const flow: CaseStatus[] = ["notified", "seen", "in_progress", "responded", "under_review", "resolved", "closed"];

type Act = "approve" | "reject" | "request_info" | "verify_visit" | "close" | "escalate" | "extend";
// Same state rules as functions/model.js, so only valid actions are offered.
const allowed: Record<Act, CaseStatus[]> = {
  approve: reviewable, reject: reviewable, request_info: [...reviewable, ...answerable], verify_visit: [...reviewable, "resolved"],
  close: ["resolved", "under_review", "responded"], escalate: [...answerable, ...reviewable].filter(s => s !== "escalated"), extend: [...answerable, ...reviewable]
};

export default function CaseCard({ c, source, thread, project, role, endpoint, open, onDone }: {
  c: Case; source?: Entry; thread: Entry[]; project: Project; role: Role; endpoint: string; open: boolean; onDone: () => Promise<void>;
}) {
  const [act, setAct] = useState<Act | "response" | "report" | "">(""), [printing, setPrinting] = useState(false);
  const action = useAction(), toast = useToast(), tone = caseTone(c), done = finished.includes(c.status);
  const left = c.due ? daysUntil(c.due) : null;
  const engineerActs = (Object.keys(allowed) as Act[]).filter(a => allowed[a].includes(c.status));
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const fields: Record<string, string> = { type: act, ref: c.id, body: str(f, "body") };
    for (const k of ["kind", "due", "scheduled"]) if (str(f, k)) fields[k] = str(f, k);
    void action.run(async () => { await postEvent(endpoint, fields, fileOf(f)); setAct(""); toast("سُجّل الإجراء: " + eventNames[act as Act]); await onDone(); });
  }
  const step = flow.indexOf(c.status);
  return <details className="case" data-tone={tone} open={open} id={"case-" + c.id}>
    <summary>
      <span className="grow"><b>{eventNames[c.type]} · {c.category || "دون تصنيف"}</b><small><bdi>{c.refNo}</bdi> · {dateLabel(c.createdAt)}{c.due && !done ? " · المهلة " + dateLabel(c.due) : ""}</small></span>
      <Badge tone={tone}>{c.overdue ? "متأخرة عن المعالجة" : caseStatusNames[c.status]}</Badge>
    </summary>
    <div className="case-body stack">
      {source?.body && <p>{source.body}</p>}
      <dl className="dl">
        <div><dt>رقم المرجع</dt><dd><bdi>{c.refNo}</bdi></dd></div>
        <div><dt>الشدة</dt><dd>{c.severity}</dd></div>
        {source?.classification && <div><dt>التصنيف</dt><dd>{source.classification}</dd></div>}
        {source?.article && <div><dt>المادة أو الاشتراط</dt><dd>{source.article}</dd></div>}
        {source?.remedy && <div><dt>الإجراء التصحيحي المطلوب</dt><dd>{source.remedy}</dd></div>}
        <div><dt>مهلة المعالجة</dt><dd>{c.due ? dateLabel(c.due) + (left != null && !done ? (left >= 0 ? " (متبقٍ " + left + " يوم)" : " (متأخرة " + -left + " يوم)") : "") : "—"}</dd></div>
        <div><dt>أصدرها</dt><dd>{source?.author || "—"}</dd></div>
      </dl>
      {source?.attachment && <Attachment endpoint={endpoint} id={c.id} name={source.attachment} />}
      <Evidence source={source} thread={thread} endpoint={endpoint}/>
      {c.status !== "escalated" && step >= 0 && <ol className="lifecycle" aria-label="مرحلة الحالة">{flow.map((s, i) => <li key={s} className={i < step ? "done" : undefined} aria-current={i === step ? "step" : undefined}>{caseStatusNames[s]}</li>)}</ol>}
      {thread.length > 0 && <section aria-label="الإجراءات المرتبطة"><h4>الإجراءات المرتبطة</h4><ol className="timeline">{thread.map(t => <li key={t.id}><span className="mark m-gold" aria-hidden="true" /><div><b>{eventNames[t.type]}{t.kind ? ": " + responseKinds[t.kind] : ""}</b><small>{t.author} · {dateLabel(t.createdAt, true)}{t.toStatus ? " · " + caseStatusNames[t.toStatus] : ""}</small>{t.body && <p>{t.body}</p>}{t.due && t.type === "extend" && <small>الموعد الجديد: {dateLabel(t.due)}</small>}{t.scheduled && <small>الموعد: {dateLabel(t.scheduled)}</small>}{t.attachment && <Attachment endpoint={endpoint} id={t.id} name={t.attachment} />}</div></li>)}</ol></section>}

      <div className="row">
        {role === "engineer" && engineerActs.map(a => <button key={a} type="button" className={"btn btn-sm " + (a === "approve" || a === "close" ? "btn-accent" : a === "escalate" || a === "reject" ? "btn-danger" : "btn-secondary")} aria-pressed={act === a} onClick={() => setAct(act === a ? "" : a)}>{eventNames[a]}</button>)}
        {role === "contractor" && answerable.includes(c.status) && <button type="button" className="btn btn-primary btn-sm" aria-pressed={act === "response"} onClick={() => setAct(act === "response" ? "" : "response")}>الرد على الحالة</button>}
        {role === "consultant" && !done && <button type="button" className="btn btn-secondary btn-sm" aria-pressed={act === "report"} onClick={() => setAct(act === "report" ? "" : "report")}>تقرير فني على الحالة</button>}
        {role === "engineer" && ["warning", "violation", "stop"].includes(c.type) && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPrinting(true)}><Printer aria-hidden="true" />طباعة الإشعار</button>}
      </div>
      {act && <form className="form card card-pad" onSubmit={submit} aria-label={act === "response" ? "الرد على الحالة" : act === "report" ? "تقرير استشاري" : eventNames[act]}>
        {act === "response" && <label className="field"><span className="req">نوع الرد</span><select name="kind" required defaultValue=""><option value="" disabled>اختر</option>{Object.entries(responseKinds).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>}
        {act === "extend" && <label className="field"><span className="req">الموعد الجديد للمعالجة</span><input type="date" name="due" required min={c.due || undefined} /></label>}
        {act === "verify_visit" && <label className="field"><span>موعد زيارة التحقق</span><input type="date" name="scheduled" /></label>}
        <label className="field"><span className="req">{act === "response" ? "تفاصيل الرد والإجراءات المنفذة" : act === "report" ? "نص التقرير" : "الملاحظات والمبررات"}</span><textarea name="body" required maxLength={8000} rows={3} /></label>
        {(act === "response" || act === "report" || act === "reject" || act === "request_info") && <FileField label={act === "response" ? "صور ما بعد المعالجة أو المستندات" : undefined} />}
        {act === "close" && <p className="hint">الإغلاق نهائي ويحفظ السجل التاريخي للحالة.</p>}
        {act === "report" && c.status === "responded" && <p className="hint">يحوّل التقرير الحالة إلى «قيد المراجعة» لدى مهندس البلدية، ويبقى الاعتماد للبلدية.</p>}
        <div aria-live="polite">{action.error && <Notice kind="error">{action.error}</Notice>}</div>
        <div className="form-actions"><button className="btn btn-primary" disabled={action.busy}>{action.busy ? "جارٍ الحفظ…" : "حفظ الإجراء"}</button><button type="button" className="btn btn-ghost" onClick={() => setAct("")}>إلغاء</button></div>
      </form>}
    </div>
    {printing && <PrintSheet onDone={() => setPrinting(false)}><div className="sheet">
      <SheetHead title={"إشعار " + eventNames[c.type]} subtitle={"رقم المرجع: " + c.refNo} />
      <dl className="dl">
        <div><dt>المشروع</dt><dd>{project.name}</dd></div><div><dt>رقم الإباحة</dt><dd>{project.permit}</dd></div>
        <div><dt>الموقع</dt><dd>{project.wilaya}{project.area ? "، " + project.area : ""}{project.plot ? " · قطعة " + project.plot : ""}</dd></div>
        <div><dt>المالك</dt><dd>{project.owner || "—"}</dd></div><div><dt>المقاول</dt><dd>{project.contractor || "—"}</dd></div>
        <div><dt>التاريخ</dt><dd>{dateLabel(c.createdAt)}</dd></div><div><dt>التصنيف</dt><dd>{c.category} {source?.classification ? "· " + source.classification : ""}</dd></div>
        <div><dt>المادة أو الاشتراط</dt><dd>{source?.article || "—"}</dd></div><div><dt>الشدة</dt><dd>{c.severity}</dd></div>
      </dl>
      <h3>وصف الحالة</h3><p>{source?.body}</p>
      <h3>الإجراء التصحيحي المطلوب</h3><p>{source?.remedy || "—"}</p>
      <p><b>المهلة المحددة للمعالجة: {dateLabel(c.due)}</b></p>
      <p>يرجى الرد عبر منصة مِعمار (بوابة المقاول) خلال المهلة المحددة، وإرفاق ما يثبت المعالجة.</p>
      <p style={{ marginTop: 40 }}>المهندس المختص: {source?.author} &nbsp; التوقيع: ................</p>
    </div></PrintSheet>}
  </details>;
}
