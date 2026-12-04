import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { createUserWithEmailAndPassword, onAuthStateChanged, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, updateProfile, reload, setPersistence, browserLocalPersistence, browserSessionPersistence, type User } from "firebase/auth";
import { ArrowRight, Eye, EyeOff, KeyRound, MailCheck, ShieldCheck, Building2 } from "lucide-react";
import { firebaseClient, installationError, signOutCurrent } from "./firebase";
import { portalIntro, portalNames, roles, type Role } from "./model";
import { portalIcons } from "./Home";
import { go } from "./route";
import { Brand, GovLogo, Notice } from "./ui";

type Screen = "login" | "register" | "reset";
function failure(e: unknown) {
  const code = (e as { code?: string })?.code;
  const messages: Record<string, string> = {
    "auth/invalid-credential": "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
    "auth/wrong-password": "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
    "auth/user-not-found": "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
    "auth/invalid-email": "أدخل بريدًا إلكترونيًا صالحًا، مثل name@example.com.",
    "auth/email-already-in-use": "تعذّر إنشاء الحساب بهذا البريد. جرّب تسجيل الدخول أو استعادة كلمة المرور.",
    "auth/weak-password": "اختر كلمة مرور من ٨ محارف على الأقل تجمع حروفًا وأرقامًا.",
    "auth/password-does-not-meet-requirements": "كلمة المرور لا تستوفي قواعد الأمان التي حددها مسؤول المنصة.",
    "auth/too-many-requests": "تكررت المحاولات خلال فترة قصيرة. انتظر قليلًا ثم أعد المحاولة.",
    "auth/network-request-failed": "تعذّر الاتصال. تحقّق من الشبكة وأعد المحاولة.",
    "auth/operation-not-allowed": "خدمة الدخول بالبريد تحتاج إلى تفعيل من مسؤول المنصة.",
    "auth/invalid-api-key": "إعدادات الاتصال غير صحيحة. راجع مسؤول المنصة.",
    "auth/unauthorized-domain": "يحتاج نطاق المنصة إلى اعتماد في إعدادات Firebase.",
    "auth/unauthorized-continue-uri": "يحتاج نطاق المنصة إلى اعتماد في إعدادات Firebase."
  };
  return messages[code || ""] || "تعذّر إكمال العملية. أعد المحاولة أو تواصل مع مسؤول المنصة.";
}

function Frame({ portal, children }: { portal: Role; children: ReactNode }) {
  const Icon = portalIcons[portal];
  return <main className="auth" id="main">
    <section className="auth-side" aria-label={portalNames[portal]}>
      <div className="row between"><Brand /><a className="btn btn-ghost btn-sm" href="./" style={{ color: "#fff" }}><ArrowRight aria-hidden="true" />الصفحة الرئيسية</a></div>
      <div className="stack" style={{ marginTop: "auto" }}>
        <span className="avatar" style={{ width: 56, height: 56, background: "rgb(255 255 255 / 14%)", color: "#fff" }}><Icon aria-hidden="true" /></span>
        <h2>{portalNames[portal]}</h2>
        <p>{portalIntro[portal]}</p>
        <p className="hide-sm" style={{ color: "#BFEBD8", fontWeight: 700 }}>نبني بثقة، ونراقب بذكاء</p>
      </div>
      <div className="hide-sm"><GovLogo height={56} /></div>
    </section>
    <section className="auth-main">{children}</section>
  </main>;
}
function PortalPicker({ portal }: { portal: Role }) {
  return <div className="stack" style={{ gap: 8 }}><span className="muted" id="pp-label">البوابة</span>
    <div className="portal-pick" role="group" aria-labelledby="pp-label">{roles.map(r => { const Icon = portalIcons[r]; return <button type="button" key={r} aria-pressed={r === portal} onClick={() => go({ portal: r }, true)}><Icon aria-hidden="true" />{portalNames[r].replace("بوابة ", "")}</button>; })}</div></div>;
}

export function AuthGate({ portal, children }: { portal: Role; children: (user: User) => ReactNode }) {
  const client = firebaseClient();
  const [pending, setPending] = useState(!!client), [user, setUser] = useState<User | null>(null), [verified, setVerified] = useState(false);
  const [screen, setScreen] = useState<Screen>("login"), [email, setEmail] = useState(""), [password, setPassword] = useState(""), [name, setName] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [message, setMessage] = useState(""), [show, setShow] = useState(false), [remember, setRemember] = useState(false);
  useEffect(() => {
    if (!client) return;
    return onAuthStateChanged(client.auth, u => { setUser(u); setVerified(!!u?.emailVerified); setPending(false); setPassword(""); setShow(false); }, () => { setPending(false); setError("تعذّر بدء جلسة الحساب. أعد تحميل الصفحة."); });
  }, [client]);
  useEffect(() => {
    // After the person opens the verification link in another tab, pick it up when they come back.
    if (!user || verified) return; let active = true;
    async function sync() { if (document.visibilityState !== "visible") return; try { await reload(user!); if (active && user!.emailVerified) { await user!.getIdToken(true); if (active) setVerified(true); } } catch { /* retried manually */ } }
    document.addEventListener("visibilitychange", sync); return () => { active = false; document.removeEventListener("visibilitychange", sync); };
  }, [user, verified]);
  function mode(next: Screen) { setScreen(next); setError(""); setMessage(""); setPassword(""); setShow(false); }
  async function action(run: () => Promise<void>) { if (busy) return; setError(""); setMessage(""); setBusy(true); try { await run(); } catch (e) { setError(failure(e)); } finally { setBusy(false); } }
  async function sendVerify(u: User) { await sendEmailVerification(u); setMessage("أُرسلت رسالة التحقق إلى بريدك. افتح الرابط ثم عُد إلى هذه الصفحة."); }
  function submit(e: FormEvent) {
    e.preventDefault(); if (!client) return;
    void action(async () => {
      if (screen === "reset") { try { await sendPasswordResetEmail(client.auth, email.trim()); } catch (err) { if ((err as { code?: string })?.code !== "auth/user-not-found") throw err; } setMessage("إذا كان البريد مرتبطًا بحساب، فستصلك رسالة لإعادة تعيين كلمة المرور."); return; }
      await setPersistence(client.auth, remember ? browserLocalPersistence : browserSessionPersistence);
      if (screen === "register") { const { user: u } = await createUserWithEmailAndPassword(client.auth, email.trim(), password); await updateProfile(u, { displayName: name.trim() }); await sendVerify(u); return; }
      await signInWithEmailAndPassword(client.auth, email.trim(), password);
    });
  }
  const feedback = <div aria-live="polite">{error && <Notice kind="error">{error}</Notice>}{message && <Notice kind="success">{message}</Notice>}</div>;
  if (!client) return <Frame portal={portal}><span className="avatar"><Building2 aria-hidden="true" /></span><h1>إعداد منصة مِعمار</h1><p>تحتاج هذه النسخة إلى ربطها بمشروع Firebase حتى يتمكن المستخدمون من الدخول وحفظ البيانات.</p>{installationError() && <Notice kind="error">{installationError()}</Notice>}<button className="btn btn-primary" onClick={() => window.location.reload()}>إعادة التحقق من الاتصال</button></Frame>;
  if (pending) return <Frame portal={portal}><p role="status">جارٍ التحقق من جلسة الدخول…</p></Frame>;
  if (user && verified) return <>{children(user)}</>;
  if (user) return <Frame portal={portal}>
    <span className="avatar"><MailCheck aria-hidden="true" /></span><h1>تأكيد البريد الإلكتروني</h1>
    <p>افتح رسالة التحقق المرسلة إلى <bdi>{user.email}</bdi> واتبع الرابط، ثم عُد إلى المنصة.</p>
    <p className="hint">قد تتأخر الرسالة بضع دقائق. إن لم تجدها فابحث في مجلد الرسائل غير المرغوب فيها (Junk أو Spam)، والمرسل هو <bdi dir="ltr">noreply@memar-b1359.firebaseapp.com</bdi>. وتأكد أن البريد أعلاه مكتوب صحيحًا، وإلا فاختر «استخدام حساب آخر» وسجّل من جديد.</p>{feedback}
    <button disabled={busy} className="btn btn-primary btn-block" onClick={() => action(async () => { await reload(user); if (!user.emailVerified) { setMessage("لم يصل تأكيد البريد بعد. افتح الرابط في رسالة التحقق ثم أعد المحاولة."); return; } await user.getIdToken(true); setVerified(true); })}>تحقّقت من بريدي</button>
    <button disabled={busy} className="btn btn-secondary btn-block" onClick={() => action(() => sendVerify(user))}>إعادة إرسال رسالة التحقق</button>
    <button disabled={busy} className="link" onClick={() => action(async () => { await signOutCurrent(); mode("login"); })}>استخدام حساب آخر</button>
  </Frame>;
  const heading = screen === "login" ? "تسجيل الدخول" : screen === "register" ? "إنشاء حساب" : "استعادة كلمة المرور";
  return <Frame portal={portal}>
    <PortalPicker portal={portal} />
    <div><span className="avatar">{screen === "reset" ? <KeyRound aria-hidden="true" /> : <ShieldCheck aria-hidden="true" />}</span>
      <h1 style={{ marginTop: 10 }}>{heading}</h1>
      <p className="muted">{screen === "login" ? "ادخل إلى " + portalNames[portal] + " لمتابعة مشاريعك." : screen === "register" ? "أنشئ حسابك ثم أكّد بريدك الإلكتروني. يمنحك مهندس البلدية الصلاحية على مشروعك بالبريد نفسه." : "أدخل بريد الحساب لتصلك تعليمات إعادة تعيين كلمة المرور."}</p></div>
    <form className="form" onSubmit={submit} noValidate={false}>
      {screen === "register" && <label className="field"><span className="req">الاسم الكامل</span><input name="name" autoComplete="name" required pattern=".*\S.*" maxLength={120} value={name} onChange={e => setName(e.target.value)} /></label>}
      <label className="field"><span className="req">البريد الإلكتروني</span><input name="email" type="email" inputMode="email" autoComplete="email" dir="ltr" required placeholder="name@example.com" value={email} onChange={e => setEmail(e.target.value)} /></label>
      {screen !== "reset" && <label className="field"><span className="req">كلمة المرور</span><span className="input-group"><input name="password" dir="ltr" autoComplete={screen === "register" ? "new-password" : "current-password"} type={show ? "text" : "password"} minLength={screen === "register" ? 8 : undefined} required value={password} onChange={e => setPassword(e.target.value)} aria-describedby={screen === "register" ? "pw-hint" : undefined} /><button type="button" className="icon-btn" aria-pressed={show} aria-label={show ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"} onClick={() => setShow(!show)}>{show ? <EyeOff /> : <Eye />}</button></span>{screen === "register" && <small id="pw-hint">٨ محارف على الأقل.</small>}</label>}
      {screen !== "reset" && <div className="row between"><label className="check"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} />تذكّرني على هذا الجهاز</label>{screen === "login" && <button type="button" className="link" onClick={() => mode("reset")}>نسيت كلمة المرور؟</button>}</div>}
      {feedback}
      <button className="btn btn-primary btn-block" disabled={busy}>{busy ? "جارٍ التنفيذ…" : screen === "login" ? "تسجيل الدخول" : screen === "register" ? "إنشاء الحساب" : "إرسال رابط الاستعادة"}</button>
    </form>
    <div className="row" style={{ justifyContent: "center", borderTop: "1px solid var(--line)", paddingTop: 14 }}>
      {screen === "login" ? <><span className="muted">مستخدم جديد؟</span><button disabled={busy} className="link" onClick={() => mode("register")}>أنشئ حسابًا</button></> : <button disabled={busy} className="link" onClick={() => mode("login")}>العودة إلى تسجيل الدخول</button>}
    </div>
  </Frame>;
}
