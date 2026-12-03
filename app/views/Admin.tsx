import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ShieldCheck, UserPlus, UserMinus } from "lucide-react";
import { request, send } from "../firebase";
import { Badge, Empty, Loading, Notice, useAction, useToast } from "../ui";

type Staff = { email: string; role: "engineer" | "admin"; name: string; addedBy: string; at: string };
// Section 17: the administrative officer manages permissions inside the municipal portal.
export default function Admin() {
  const [data, setData] = useState<{ staff: Staff[]; admins: string[] } | null>(null), [error, setError] = useState("");
  const [confirm, setConfirm] = useState(""), action = useAction(), toast = useToast();
  const load = useCallback(() => request<{ staff: Staff[]; admins: string[] }>("/api/staff").then(setData, e => setError((e as Error).message)), []);
  useEffect(() => { void load(); }, [load]);
  function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget, f = new FormData(form);
    void action.run(async () => { await send("/api/staff", "POST", Object.fromEntries(f)); form.reset(); toast("حُفظت الصلاحية."); await load(); });
  }
  function remove(email: string) { void action.run(async () => { await send("/api/staff", "DELETE", { email }); setConfirm(""); toast("أُلغيت الصلاحية."); await load(); }); }
  return <>
    <div className="page-head"><div><h1>الإدارة والصلاحيات</h1><p>اعتماد حسابات مهندسي البلدية والمسؤولين الإداريين. لا يستطيع إضافة المشاريع الفعلية إلا حساب معتمد.</p></div></div>
    {error ? <Notice kind="error">{error}</Notice> : !data ? <Loading /> : <>
      <section className="card" aria-labelledby="add-title"><div className="card-head"><h2 id="add-title"><UserPlus aria-hidden="true" />اعتماد حساب</h2></div>
        <form className="card-body form" onSubmit={add}><div className="form-grid">
          <label className="field"><span className="req">البريد الإلكتروني</span><input name="email" type="email" dir="ltr" required autoComplete="off" maxLength={254} /></label>
          <label className="field"><span>الاسم</span><input name="name" maxLength={120} /></label>
          <label className="field"><span>الدور</span><select name="role"><option value="engineer">مهندس بلدية معتمد</option><option value="admin">مسؤول إداري</option></select></label>
        </div><div aria-live="polite">{action.error && <Notice kind="error">{action.error}</Notice>}</div><div className="form-actions"><button className="btn btn-primary" disabled={action.busy}>حفظ الصلاحية</button></div></form></section>
      <section className="card" aria-labelledby="staff-title"><div className="card-head"><h2 id="staff-title"><ShieldCheck aria-hidden="true" />الحسابات المعتمدة</h2></div>
        {data.admins.length > 0 && <div className="card-body"><p className="hint">مسؤولون إداريون محددون في إعدادات الخادم (MIMAR_ADMINS): {data.admins.map(a => <bdi key={a} style={{ marginInlineEnd: 8 }}>{a}</bdi>)}</p></div>}
        {data.staff.length ? <ul className="list">{data.staff.map(s => <li key={s.email} className="list-item"><span className="grow"><b>{s.name || s.email}</b><small><bdi>{s.email}</bdi> · أضافه <bdi>{s.addedBy}</bdi></small></span><Badge tone={s.role === "admin" ? "blue" : "green"}>{s.role === "admin" ? "مسؤول إداري" : "مهندس معتمد"}</Badge>
          {confirm === s.email ? <><button className="btn btn-danger btn-sm" disabled={action.busy} onClick={() => remove(s.email)}>تأكيد الإلغاء</button><button className="btn btn-secondary btn-sm" onClick={() => setConfirm("")}>تراجع</button></> : <button className="btn btn-ghost btn-sm" onClick={() => setConfirm(s.email)} aria-label={"إلغاء صلاحية " + s.email}><UserMinus aria-hidden="true" />إلغاء</button>}</li>)}</ul> : <Empty title="لم تُعتمد حسابات بعد" />}
      </section></>}
  </>;
}
