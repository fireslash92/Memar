import { useMemo, useState } from "react";
import { Route as RouteIcon, LocateFixed, Printer, ExternalLink, Flame } from "lucide-react";
import { usePortal } from "../Portal";
import { number, shortDate, type Project } from "../model";
import { Badge, Empty, Notice } from "../ui";

const OFFICE: [number, number] = [24.2496, 55.7931]; // Buraimi municipality area, the default starting point
function km(a: [number, number], b: [number, number]) {
  const r = (d: number) => d * Math.PI / 180, R = 6371;
  const x = Math.sin(r(b[0] - a[0]) / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(r(b[1] - a[1]) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
// Suggests the day's visits (section 13-هـ): highest inspection priority first, then a nearest-neighbour
// route from the starting point to reduce driving time. The engineer stays free to change it.
export function planVisits(projects: Project[], count: number, start: [number, number]) {
  const scored = projects.filter(p => p.progress < 100 || p.open > 0).map(p => {
    const review = p.cases.filter(c => c.status === "under_review" || c.status === "responded").length;
    const reasons = [...(p.priority?.reasons || [])]; if (review) reasons.unshift(review + " معالجة بانتظار زيارة تحقق");
    return { p, score: (p.priority?.score || 0) + review * 4, reasons };
  }).filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, count);
  const located = scored.filter(x => x.p.lat != null), rest = scored.filter(x => x.p.lat == null);
  const route: (typeof scored[number] & { leg: number | null })[] = [];
  let here = start;
  while (located.length) {
    let best = 0, bestD = Infinity;
    located.forEach((x, i) => { const d = km(here, [x.p.lat!, x.p.lng!]); if (d < bestD) { bestD = d; best = i; } });
    const [next] = located.splice(best, 1); route.push({ ...next, leg: bestD }); here = [next.p.lat!, next.p.lng!];
  }
  return [...route, ...rest.map(x => ({ ...x, leg: null }))];
}

export default function Plan() {
  const { projects, open } = usePortal();
  const [count, setCount] = useState(6), [start, setStart] = useState<[number, number]>(OFFICE), [where, setWhere] = useState("مقر البلدية بالبريمي"), [geoError, setGeoError] = useState("");
  const plan = useMemo(() => planVisits(projects, count, start), [projects, count, start]);
  const total = plan.reduce((a, x) => a + (x.leg || 0), 0);
  const points = plan.filter(x => x.p.lat != null).map(x => x.p.lat + "," + x.p.lng);
  const directions = points.length ? "https://www.google.com/maps/dir/" + [start.join(","), ...points].join("/") : "";
  function locate() {
    setGeoError("");
    if (!navigator.geolocation) { setGeoError("المتصفح لا يتيح تحديد الموقع."); return; }
    navigator.geolocation.getCurrentPosition(pos => { setStart([pos.coords.latitude, pos.coords.longitude]); setWhere("موقعك الحالي"); }, () => setGeoError("تعذّر تحديد موقعك. اسمح للمتصفح بالوصول إلى الموقع."), { enableHighAccuracy: true, timeout: 10000 });
  }
  return <>
    <div className="page-head"><div><h1>خطة الزيارات الميدانية</h1><p>جدول مقترح للزيارات حسب الأولوية الرقابية والزيارات المستحقة والموقع الجغرافي، لتقليل وقت التنقل.</p></div>
      <div className="row no-print"><button className="btn btn-secondary" onClick={() => window.print()}><Printer aria-hidden="true" />طباعة الخطة</button>{directions && <a className="btn btn-primary" href={directions} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" />فتح المسار في الخرائط<span className="sr-only"> (يفتح في نافذة جديدة)</span></a>}</div></div>
    <section className="card card-pad no-print" aria-label="إعدادات الخطة"><div className="form-grid">
      <label className="field"><span>عدد الزيارات في اليوم</span><select value={count} onChange={e => setCount(Number(e.target.value))}>{[3, 4, 5, 6, 8, 10].map(n => <option key={n} value={n}>{number(n)}</option>)}</select></label>
      <div className="field"><span>نقطة الانطلاق</span><div className="row"><b>{where}</b><button type="button" className="btn btn-secondary btn-sm" onClick={locate}><LocateFixed aria-hidden="true" />استخدام موقعي</button>{where !== "مقر البلدية بالبريمي" && <button type="button" className="link" onClick={() => { setStart(OFFICE); setWhere("مقر البلدية بالبريمي"); }}>مقر البلدية</button>}</div></div>
    </div>{geoError && <Notice kind="error">{geoError}</Notice>}</section>
    <section className="card" aria-labelledby="plan-title">
      <div className="card-head"><h2 id="plan-title"><RouteIcon aria-hidden="true" />الترتيب المقترح</h2><span className="muted">{number(plan.length)} زيارات · نحو {number(total, 1)} كم</span></div>
      {plan.length ? <ol className="list">{plan.map((x, i) => <li key={x.p.id}><button className="list-item" onClick={() => open(x.p.id)}>
        <span className="avatar num">{number(i + 1)}</span>
        <span className="grow"><b>{x.p.name}</b><small><bdi>{x.p.permit}</bdi> · {x.p.wilaya}{x.p.area ? "، " + x.p.area : ""} · آخر زيارة: {x.p.lastVisit ? shortDate(x.p.lastVisit) : "لم يُزر"}</small><small><Flame aria-hidden="true" size={14} style={{ verticalAlign: "-2px" }} /> {x.reasons.slice(0, 3).join("، ")}</small></span>
        <span style={{ display: "grid", gap: 4, justifyItems: "end" }}><Badge tone={x.p.priority?.level === "مرتفعة" ? "red" : x.p.priority?.level === "متوسطة" ? "yellow" : "green"}>{x.p.priority?.level}</Badge><small className="muted">{x.leg != null ? number(x.leg, 1) + " كم" : "بلا إحداثيات"}</small></span>
      </button></li>)}</ol> : <Empty icon={RouteIcon} title="لا توجد زيارات مستحقة حاليًا" />}
    </section>
    <p className="hint">يعتمد الاقتراح على قواعد الأولوية المعروضة بجانب كل مشروع ومسافة خط مستقيم بين المواقع. القرار النهائي لمهندس البلدية.</p>
  </>;
}
