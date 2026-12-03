import { useState, type FormEvent } from "react";
import { Building2, HardHat, Compass, House, QrCode, Search, ChevronLeft, Moon, Sun, LogIn, Mail, Phone, Clock, MessageSquare, FileCheck2, Gauge, Eye, Zap, BellRing, MapPinned, ShieldCheck, Smile, ScanLine, Layers } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { publicRequest } from "./firebase";
import { articles } from "./guide";
import { portalIntro, portalNames, roles, type Role, number, statusTone } from "./model";
import { go } from "./route";
import { QrScanner } from "./QrScanner";
import { Assistant } from "./Assistant";
import { Badge, Bar, Brand, GovLogo, Notice, useTheme } from "./ui";

export const portalIcons: Record<Role, LucideIcon> = { engineer: Building2, contractor: HardHat, consultant: Compass, owner: House };
const portalColors: Record<Role, string> = { engineer: "#31499B", contractor: "#CC2026", consultant: "#4DBB92", owner: "#C5A46D" };
export type PublicBuilding = { id?: string | null; name: string; permit: string; wilaya: string; area: string; buildingType: string; stage: string; progress: number; permitValid: boolean; status: string; demo: boolean };

export function BuildingCard({ b, onOpen, level = 2 }: { b: PublicBuilding; onOpen?: () => void; level?: 1 | 2 }) {
  const H = level === 1 ? "h1" : "h2";
  return <article className="card" aria-labelledby="pb-title">
    <div className="card-head"><div><small className="muted">البطاقة العامة للمبنى {b.demo && <span className="tag">تجريبي</span>}</small><H id="pb-title">{b.name}</H></div><Badge tone={statusTone(b.status)}>{b.status}</Badge></div>
    <div className="card-body stack">
      <dl className="dl">
        <div><dt>رقم الإباحة</dt><dd><bdi>{b.permit}</bdi></dd></div>
        <div><dt>الموقع</dt><dd>{[b.wilaya, b.area].filter(Boolean).join("، ")}</dd></div>
        {b.buildingType && <div><dt>نوع المبنى</dt><dd>{b.buildingType}</dd></div>}
        <div><dt>حالة الإباحة</dt><dd>{b.permitValid ? "سارية" : "غير سارية"}</dd></div>
        <div><dt>المرحلة الإنشائية</dt><dd>{b.stage}</dd></div>
      </dl>
      <div><div className="row between"><span className="muted">نسبة الإنجاز المسجلة</span><b className="num">{number(b.progress)}٪</b></div><Bar value={b.progress} label="نسبة الإنجاز" /></div>
      <p className="hint">لا تعرض البطاقة العامة البيانات الشخصية أو تفاصيل المخالفات. سجّل الدخول لعرض التفاصيل حسب صلاحيتك.</p>
      {onOpen && b.id && <div className="form-actions"><button className="btn btn-primary" onClick={onOpen}><LogIn aria-hidden="true" />عرض الملف الرقمي الكامل</button></div>}
    </div>
  </article>;
}

const goals: [LucideIcon, string][] = [
  [FileCheck2, "الاستغناء عن الإجراءات الورقية في الرقابة والمتابعة الفنية"], [Layers, "توحيد بيانات المباني والمشاريع الإنشائية في ملف واحد"],
  [Zap, "تسريع رصد المخالفات وإبلاغ الأطراف المعنية"], [Gauge, "رفع كفاءة الزيارات الميدانية لمهندسي البلدية"],
  [Eye, "تعزيز الشفافية بين أطراف العملية الإنشائية"], [ShieldCheck, "رفع التزام المقاولين والاستشاريين بالاشتراطات الفنية"],
  [House, "تمكين المالك من متابعة مشروعه إلكترونيًا"], [MapPinned, "الانتقال إلى الرقابة الذكية والاستباقية"],
  [BellRing, "دعم القرار بالبيانات ومؤشرات الأداء"], [Smile, "رفع رضا المستفيدين عن الخدمات البلدية"]
];

export default function Home() {
  const { dark, toggle } = useTheme();
  const [permit, setPermit] = useState(""), [result, setResult] = useState<PublicBuilding | null>(null);
  const [error, setError] = useState(""), [busy, setBusy] = useState(false), [scan, setScan] = useState(false);
  const support = window.MIMAR_SUPPORT || {};
  async function search(e: FormEvent) {
    e.preventDefault(); const value = permit.trim(); if (!value || busy) return;
    setBusy(true); setError(""); setResult(null);
    try { setResult(await publicRequest<PublicBuilding>("/api/public/permits/" + encodeURIComponent(value))); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return <>
    <a className="skip" href="#main">تخطَّ إلى المحتوى</a>
    <header className="site-header"><div className="inner">
      <a href="./" className="brand" aria-label="مِعمار، الصفحة الرئيسية"><Brand /></a>
      <nav className="site-nav" aria-label="أقسام الصفحة"><a href="#about">عن المنصة</a><a href="#portals">البوابات</a><a href="#guide">دليل الاستخدام</a><a href="#faq">الأسئلة الشائعة</a><a href="#support">الدعم الفني</a></nav>
      <button className="icon-btn" onClick={toggle} aria-label={dark ? "تفعيل الوضع الفاتح" : "تفعيل الوضع الداكن"}>{dark ? <Sun /> : <Moon />}</button>
      <a className="btn btn-primary" href="#portals"><LogIn aria-hidden="true" />تسجيل الدخول</a>
    </div></header>
    <main id="main" tabIndex={-1}>
      <section className="landing-hero" aria-labelledby="hero-title"><div className="section">
        <div>
          <p className="row" style={{ color: "#BFEBD8", fontWeight: 800 }}>محافظة البريمي · سلطنة عُمان</p>
          <h1 id="hero-title">مِعمار: المنظومة الذكية للحوكمة والرقابة الإنشائية</h1>
          <p className="slogan">نبني بثقة، ونراقب بذكاء</p>
          <p className="lead">منصة رقمية متكاملة تربط مهندس البلدية والمقاول والاستشاري والمالك في ملف رقمي واحد لكل مبنى قيد الإنشاء، من أول زيارة ميدانية حتى إغلاق آخر إجراء.</p>
          <div className="row" style={{ marginTop: 22 }}><a className="btn btn-secondary" href="#portals" style={{ background: "#fff", color: "#263B82", borderColor: "#fff" }}>اختر بوابتك<ChevronLeft aria-hidden="true" /></a><a className="btn btn-ghost" href="#guide" style={{ color: "#fff", border: "1px solid rgb(255 255 255 / 50%)" }}>كيف تعمل المنصة</a></div>
        </div>
        <div className="search-card">
          <h2>ابحث عن مبنى</h2>
          <p className="muted">أدخل رقم إباحة البناء، أو امسح رمز QR الموجود على اللوحة التعريفية للمشروع.</p>
          <form onSubmit={search} className="search-row" role="search">
            <label className="field" style={{ flex: 1 }}><span className="sr-only">رقم إباحة البناء</span><input value={permit} onChange={e => setPermit(e.target.value)} dir="ltr" placeholder="DEMO-3102" autoComplete="off" required maxLength={40} /></label>
            <button className="btn btn-primary" disabled={busy}><Search aria-hidden="true" />{busy ? "جارٍ البحث…" : "بحث"}</button>
          </form>
          <button type="button" className="btn btn-secondary" onClick={() => setScan(true)}><QrCode aria-hidden="true" />مسح رمز QR بالكاميرا</button>
          <p className="hint">للتجربة: DEMO-3101 حتى DEMO-3106.</p>
          <div aria-live="polite">{error && <Notice kind="error">{error}</Notice>}</div>
        </div>
      </div></section>
      {result && <section className="section" aria-label="نتيجة البحث" style={{ paddingBottom: 0 }}><BuildingCard b={result} onOpen={result.id ? () => go({ building: result.id! }) : undefined} /></section>}

      <section id="about" className="section" aria-labelledby="about-title">
        <div className="section-head"><span className="eyebrow">عن المنصة</span><h2 id="about-title">رقابة فنية واضحة وسريعة لكل مبنى قيد الإنشاء</h2>
          <p>تواجه الرقابة الإنشائية تشتت البيانات بين سجلات متعددة والاعتماد على الإجراءات الورقية وتأخر إيصال الإنذارات. يجمع مِعمار البيانات والزيارات والملاحظات والإنذارات والمخالفات والإجراءات التصحيحية في جواز سفر رقمي لكل مبنى، ويرسل الإشعارات فورًا، ويرتب أولويات الرقابة بقواعد واضحة.</p></div>
        <div className="goals">{goals.map(([Icon, text]) => <div className="goal" key={text}><Icon aria-hidden="true" /><span>{text}</span></div>)}</div>
      </section>

      <section id="portals" className="alt" aria-labelledby="portals-title"><div className="section">
        <div className="section-head"><span className="eyebrow">البوابات</span><h2 id="portals-title">أربع بوابات، لكل طرف ما يحتاجه</h2><p>اختر بوابتك ثم سجّل الدخول. يتحقق الخادم من هويتك وصلاحياتك في كل مشروع قبل عرض أي بيانات.</p></div>
        <div className="portal-cards">{roles.map(r => { const Icon = portalIcons[r]; return <a key={r} className="portal-card" href={"?portal=" + r} onClick={e => { e.preventDefault(); go({ portal: r }); }} style={{ ["--pc" as string]: portalColors[r] }}>
          <span className="avatar"><Icon aria-hidden="true" /></span><h3>{portalNames[r]}</h3><p>{portalIntro[r]}</p><span className="go">الدخول إلى البوابة<ChevronLeft size={18} aria-hidden="true" /></span></a>; })}</div>
      </div></section>

      <section id="guide" className="section" aria-labelledby="guide-title">
        <div className="section-head"><span className="eyebrow">دليل الاستخدام</span><h2 id="guide-title">دورة الإجراء في مِعمار</h2><p>من الزيارة الميدانية إلى إغلاق المخالفة، يرى كل طرف حالة الإجراء في الوقت نفسه.</p></div>
        <ol className="howto">
          <li><h3>الزيارة الميدانية</h3><p className="muted">يفتح مهندس البلدية جواز المبنى من الهاتف، ويكمل قائمة التحقق ويوثّق بالصور والموقع.</p></li>
          <li><h3>رصد المخالفة</h3><p className="muted">يحدد المهندس الإجراء المناسب ودرجة الخطورة والمعالجة المطلوبة والمهلة، فيُنشأ رقم مرجعي.</p></li>
          <li><h3>الإشعار الفوري</h3><p className="muted">يصل إشعار للمقاول والاستشاري والمالك حسب الصلاحيات، مع رابط آمن للتفاصيل.</p></li>
          <li><h3>الرد والمعالجة</h3><p className="muted">يقدّم المقاول رده وصور قبل المعالجة وبعدها، ويراجع الاستشاري عند الحاجة.</p></li>
          <li><h3>الاعتماد والإغلاق</h3><p className="muted">يراجع المهندس الرد ويعتمد المعالجة أو يطلب استكمالها، ثم يغلق المخالفة بعد التحقق.</p></li>
        </ol>
      </section>

      <section id="faq" className="alt" aria-labelledby="faq-title"><div className="section">
        <div className="section-head"><span className="eyebrow">الأسئلة الشائعة</span><h2 id="faq-title">إجابات سريعة</h2></div>
        <div className="faq card card-pad">{articles.filter(a => a.roles.includes("public")).map(a => <details key={a.id}><summary>{a.q}</summary><p>{a.a}</p></details>)}</div>
      </div></section>

      <section id="support" className="section" aria-labelledby="support-title">
        <div className="section-head"><span className="eyebrow">الدعم الفني</span><h2 id="support-title">قنوات الدعم الفني</h2><p>استخدم المساعد الذكي للإجابة عن أسئلة الاستخدام، أو تواصل مع فريق الدعم.</p></div>
        <div className="grid-cards">
          <div className="goal"><MessageSquare aria-hidden="true" /><div><b>المساعد الذكي</b><p className="muted">زر «المساعد الذكي» أسفل الصفحة، متاح في كل البوابات.</p></div></div>
          <div className="goal"><House aria-hidden="true" /><div><b>استفسار مرتبط بمشروعك</b><p className="muted">من بوابة المالك أرسل استفسارًا يصل إلى مهندس المشروع وتابع الرد عليه.</p></div></div>
          {support.email ? <div className="goal"><Mail aria-hidden="true" /><div><b>البريد الإلكتروني</b><p><a href={"mailto:" + support.email}><bdi>{support.email}</bdi></a></p></div></div> : null}
          {support.phone ? <div className="goal"><Phone aria-hidden="true" /><div><b>الهاتف</b><p><a href={"tel:" + support.phone.replace(/\s/g, "")}><bdi>{support.phone}</bdi></a></p></div></div> : null}
          {support.hours ? <div className="goal"><Clock aria-hidden="true" /><div><b>ساعات العمل</b><p className="muted">{support.hours}</p></div></div> : null}
          {!support.email && !support.phone && <div className="goal"><ScanLine aria-hidden="true" /><div><b>بريد الدعم وهاتفه</b><p className="muted">يُحدّدهما مسؤول المنصة في ملف الإعدادات قبل الإطلاق.</p></div></div>}
        </div>
      </section>
    </main>
    <footer className="site-footer"><div className="section">
      <div><Brand caption="المنظومة الذكية للحوكمة والرقابة الإنشائية" /><p style={{ marginTop: 10 }}>نبني بثقة، ونراقب بذكاء.</p></div>
      <div><h3>البوابات</h3><ul className="list" style={{ display: "grid", gap: 4 }}>{roles.map(r => <li key={r} style={{ border: 0 }}><a href={"?portal=" + r}>{portalNames[r]}</a></li>)}</ul></div>
      <div><h3>محافظة البريمي</h3><p>سلطنة عُمان</p><div style={{ marginTop: 10 }}><GovLogo height={58} /></div></div>
    </div></footer>
    <Assistant role="public" />
    {scan && <QrScanner onClose={() => setScan(false)} onResult={id => { setScan(false); go({ building: id }); }} />}
  </>;
}
