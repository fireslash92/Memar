import {useEffect,useState,type FormEvent,type ReactNode} from "react";
import {createUserWithEmailAndPassword,onAuthStateChanged,sendEmailVerification,sendPasswordResetEmail,signInWithEmailAndPassword,updateProfile,reload,type User} from "firebase/auth";
import {Building2,Compass,Eye,EyeOff,KeyRound,MailCheck,MapPin,ShieldCheck} from "lucide-react";
import {firebaseClient,installationError,signOutCurrent} from "./firebase";
import "./auth.css";

type Screen = "login"|"register"|"reset";
function failure(e:unknown){
 const code=(e as {code?:string})?.code;
 const messages:Record<string,string>={
 "auth/invalid-credential":"تحقّق من البريد الإلكتروني وكلمة المرور.",
 "auth/wrong-password":"تحقّق من البريد الإلكتروني وكلمة المرور.",
 "auth/user-not-found":"تحقّق من البريد الإلكتروني وكلمة المرور.",
 "auth/invalid-email":"أدخل بريدًا إلكترونيًا صالحًا.",
 "auth/email-already-in-use":"تعذّر إنشاء الحساب بهذا البريد. جرّب تسجيل الدخول أو استعادة كلمة المرور.",
 "auth/weak-password":"اختر كلمة مرور أقوى ثم أعد المحاولة.",
 "auth/password-does-not-meet-requirements":"كلمة المرور لا تستوفي قواعد الأمان التي حددها مسؤول المنصة.",
 "auth/too-many-requests":"تكررت المحاولات خلال فترة قصيرة. انتظر قليلًا ثم أعد المحاولة.",
 "auth/network-request-failed":"تعذّر الاتصال. تحقّق من الشبكة وأعد المحاولة.",
 "auth/operation-not-allowed":"خدمة الدخول بالبريد تحتاج إلى تفعيل من مسؤول المنصة.",
 "auth/invalid-api-key":"إعدادات الاتصال غير صحيحة. راجع مسؤول المنصة.",
 "auth/unauthorized-domain":"يحتاج نطاق المنصة إلى اعتماد في إعدادات Firebase.",
 "auth/unauthorized-continue-uri":"يحتاج نطاق المنصة إلى اعتماد في إعدادات Firebase."
 };
 return messages[code||""]||"تعذّر إكمال العملية. أعد المحاولة أو تواصل مع مسؤول المنصة.";
}
function frame(content:ReactNode){
 return <main className="au-page" lang="ar" dir="rtl"><div className="au-frame"><section className="au-story" aria-label="منصة مِعمار">
 <div className="au-brand"><svg aria-hidden="true" viewBox="0 0 56 60" width="39" height="45" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round"><path d="M5 48V26l14-9v23l9 5V10l12-7v35l11-7v15L28 59z"/><path d="m5 35 14 8m9 6 12-8M34 7v35M12 23v21"/></svg><div><strong>مِعمار</strong><span>M I M A R</span></div></div>
 <div className="au-intro"><div className="au-local"><MapPin size={16}/>محافظة البريمي</div><h2>الرقابة الإنشائية</h2><p>ملف واحد لكل مبنى، من أول زيارة ميدانية حتى إغلاق آخر إجراء.</p></div>
 <div className="au-landscape" aria-hidden="true" style={{backgroundImage:"url(./hero.svg)"}}/><div className="au-storyfoot"><Compass size={16}/><span>سلطنة عُمان</span></div></section>
 <section className="au-formpanel">{content}</section></div></main>
}
export function AuthGate({children}:{children:ReactNode}){
 const client=firebaseClient();
 const [pending,setPending]=useState(!!client),[user,setUser]=useState<User|null>(null),[verified,setVerified]=useState(false);
 const [screen,setScreen]=useState<Screen>("login"),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[name,setName]=useState("");
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState(""),[show,setShow]=useState(false);
 useEffect(()=>{if(!client)return;return onAuthStateChanged(client.auth,u=>{setUser(u);setVerified(!!u?.emailVerified);setPending(false);setPassword("");setShow(false);},()=>{setPending(false);setError("تعذّر بدء جلسة الحساب. أعد تحميل الصفحة للتحقق من الاتصال.")})},[client]);
 useEffect(()=>{if(!user||verified)return;let active=true;async function sync(){if(document.visibilityState!=="visible")return;try{await reload(user!);if(active&&user!.emailVerified){await user!.getIdToken(true);if(active)setVerified(true)}}catch{/* Verification can also be retried manually. */}}document.addEventListener("visibilitychange",sync);return()=>{active=false;document.removeEventListener("visibilitychange",sync)}},[user,verified]);
 function mode(next:Screen){setScreen(next);setError("");setMessage("");setPassword("");setShow(false)}
 async function action(run:()=>Promise<void>){if(busy)return;setError("");setMessage("");setBusy(true);try{await run()}catch(e){setError(failure(e))}finally{setBusy(false)}}
 async function sendVerify(u:User){await sendEmailVerification(u);setMessage("أُرسلت رسالة التحقق. افحص البريد الوارد ومجلد الرسائل غير المرغوبة.")}
 function submit(e:FormEvent){e.preventDefault();if(!client)return;void action(async()=>{
  if(screen==="reset"){try{await sendPasswordResetEmail(client.auth,email.trim())}catch(e){if((e as {code?:string})?.code!=="auth/user-not-found")throw e}setMessage("إذا كان البريد مرتبطًا بحساب، فستصلك رسالة لإعادة تعيين كلمة المرور.");return}
  if(screen==="register"){const {user:u}=await createUserWithEmailAndPassword(client.auth,email.trim(),password);await updateProfile(u,{displayName:name.trim()});await sendVerify(u);return}
  const {user:u}=await signInWithEmailAndPassword(client.auth,email.trim(),password);if(!u.emailVerified)setMessage("يحتاج هذا الحساب إلى تأكيد البريد الإلكتروني.");
 })}
 const feedback=<>{error&&<p className="au-error" role="alert">{error}</p>}{message&&<p className="au-message" role="status">{message}</p>}</>;
 if(!client)return frame(<><span className="au-icon"><Building2/></span><h1>إعداد منصة مِعمار</h1><p>تحتاج هذه النسخة إلى ربطها بمشروع Firebase حتى يتمكن المستخدمون من الدخول وحفظ المشاريع.</p>{installationError()&&<p role="alert">{installationError()}</p>}<details className="au-details"><summary>إرشادات مسؤول المنصة</summary><ol><li>فعّل تسجيل الدخول بالبريد وكلمة المرور في Firebase Authentication.</li><li>أضف نطاق الموقع إلى النطاقات المصرّح بها، ثم انشر وظائف المنصة وقواعد Firestore والتخزين.</li><li>أدخل إعدادات تطبيق الويب في ملف <bdi>public/firebase-config.js</bdi> وأعد نشر الموقع.</li></ol></details><button className="au-main" onClick={()=>window.location.reload()}>إعادة التحقق من الاتصال</button></>);
 if(pending)return frame(<p role="status">جارٍ التحقق من جلسة الدخول…</p>);
 if(user&&verified)return <>{children}</>;
 if(user)return frame(<><span className="au-icon"><MailCheck/></span><h1>تأكيد البريد الإلكتروني</h1><p>افتح رسالة التحقق المرسلة إلى <bdi>{user.email}</bdi>، واتبع الرابط ثم عُد إلى المنصة.</p>{feedback}<button disabled={busy} className="au-main" onClick={()=>action(async()=>{await reload(user);if(!user.emailVerified){setMessage("لم يصل تأكيد البريد بعد. افتح الرابط في رسالة التحقق ثم أعد المحاولة.");return}await user.getIdToken(true);setVerified(true)})}>تحقّق من التأكيد</button><button disabled={busy} className="au-sub" onClick={()=>action(()=>sendVerify(user))}>إعادة إرسال رسالة التحقق</button><button disabled={busy} className="au-link" onClick={()=>action(async()=>{await signOutCurrent();mode("login")})}>استخدام حساب آخر</button></>);
 return frame(<><span className="au-icon">{screen==="reset"?<KeyRound/>:<ShieldCheck/>}</span><h1>{screen==="login"?"تسجيل الدخول":screen==="register"?"إنشاء حساب":"استعادة كلمة المرور"}</h1><p>{screen==="login"?"ادخل إلى مساحة عملك لمتابعة المشاريع والزيارات الميدانية.":screen==="register"?"أدخل بياناتك لإنشاء حساب، ثم أكّد بريدك الإلكتروني.":"أدخل بريد الحساب لتصلك تعليمات إعادة تعيين كلمة المرور."}</p>
 <form onSubmit={submit}>
 {screen==="register"&&<label>الاسم الكامل<input name="name" autoComplete="name" required pattern=".*\S.*" title="أدخل اسمًا يحتوي على أحرف" maxLength={120} value={name} onChange={e=>setName(e.target.value)}/></label>}
 <label>البريد الإلكتروني<input name="email" type="email" inputMode="email" autoComplete="email" dir="ltr" required placeholder="name@example.com" value={email} onChange={e=>setEmail(e.target.value)}/></label>
 {screen!=="reset"&&<label>كلمة المرور<span className="au-password"><input name="password" dir="ltr" autoComplete={screen==="register"?"new-password":"current-password"} type={show?"text":"password"} minLength={screen==="register"?6:undefined} required value={password} onChange={e=>setPassword(e.target.value)}/><button type="button" aria-pressed={show} aria-label={show?"إخفاء كلمة المرور":"إظهار كلمة المرور"} onClick={()=>setShow(!show)}>{show?<EyeOff size={19}/>:<Eye size={19}/>}</button></span></label>}
 {screen==="login"&&<button type="button" className="au-link au-forgot" onClick={()=>mode("reset")}>نسيت كلمة المرور؟</button>}
 {feedback}<button className="au-main" disabled={busy}>{busy?"جارٍ التنفيذ…":screen==="login"?"تسجيل الدخول":screen==="register"?"إنشاء الحساب":"إرسال رابط الاستعادة"}</button>
 </form><div className="au-switch">{screen==="login"?<><span>مستخدم جديد؟</span><button disabled={busy} className="au-link" onClick={()=>mode("register")}>أنشئ حسابًا</button></>:<button disabled={busy} className="au-link" onClick={()=>mode("login")}>العودة إلى تسجيل الدخول</button>}</div></>)
}
export default AuthGate;
