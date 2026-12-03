import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapPinned, ExternalLink } from "lucide-react";
import { usePortal } from "../Portal";
import { number, toneNames, type Tone } from "../model";
import { Badge, Empty } from "../ui";
import { applyFilter, blankFilter, Filters, type Filter } from "./Projects";

const symbols: Record<Tone, string> = { green: "✓", yellow: "!", orange: "×", red: "‼", grey: "?" };
const escape = (s: string) => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const BURAIMI: [number, number] = [24.25, 55.8];

export function Legend() {
  return <div className="legend" aria-label="مفتاح الألوان">{(Object.keys(toneNames) as Tone[]).map(t => <span key={t}><span className={"pin p-" + t} style={{ width: 20, height: 20, borderWidth: 2 }}><span style={{ fontSize: 10 }}>{symbols[t]}</span></span>{toneNames[t]}</span>)}</div>;
}
export default function MapView({ compact }: { compact?: boolean }) {
  const { projects, open } = usePortal();
  const [filter, setFilter] = useState<Filter>(blankFilter);
  const rows = useMemo(() => applyFilter(projects, filter), [projects, filter]);
  const mapped = rows.filter(p => p.lat != null && p.lng != null);
  const el = useRef<HTMLDivElement>(null), map = useRef<L.Map | null>(null), layer = useRef<L.LayerGroup | null>(null);
  const openRef = useRef(open); openRef.current = open;
  useEffect(() => {
    if (!el.current || map.current) return;
    map.current = L.map(el.current, { center: BURAIMI, zoom: 10, scrollWheelZoom: !compact, attributionControl: true });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    return () => { map.current?.remove(); map.current = null; };
  }, [compact]);
  useEffect(() => {
    const m = map.current, g = layer.current; if (!m || !g) return;
    g.clearLayers();
    for (const p of mapped) {
      const icon = L.divIcon({ className: "", html: `<span class="pin p-${p.tone}"><span>${symbols[p.tone]}</span></span>`, iconSize: [30, 30], iconAnchor: [15, 30], popupAnchor: [0, -28] });
      const marker = L.marker([p.lat!, p.lng!], { icon, title: p.name + " · " + toneNames[p.tone], alt: p.name, keyboard: true }).addTo(g);
      const pop = document.createElement("div");
      pop.innerHTML = `<b>${escape(p.name)}</b><br>${escape(p.permit)} · ${escape(p.wilaya)}<br>${escape(toneNames[p.tone])}<br>`;
      const btn = document.createElement("button"); btn.className = "btn btn-primary btn-sm"; btn.textContent = "فتح جواز المبنى"; btn.style.marginTop = "6px";
      btn.onclick = () => openRef.current(p.id); pop.append(btn);
      marker.bindPopup(pop);
    }
    if (mapped.length) m.fitBounds(L.latLngBounds(mapped.map(p => [p.lat!, p.lng!] as [number, number])).pad(0.25), { maxZoom: 13 });
    setTimeout(() => m.invalidateSize(), 50);
  }, [mapped]);
  const counts = (Object.keys(toneNames) as Tone[]).map(t => [t, rows.filter(p => p.tone === t).length] as const);
  return <>
    {!compact && <div className="page-head"><div><h1>الخريطة الجغرافية الذكية</h1><p>كل المباني قيد الإنشاء على خريطة تفاعلية بمؤشرات لونية، مع تصفية حسب المنطقة والمقاول والاستشاري والحالة وتاريخ آخر زيارة ودرجة الخطورة.</p></div></div>}
    {!compact && <section className="card card-pad" aria-label="تصفية الخريطة"><Filters value={filter} onChange={setFilter} projects={projects} extended /></section>}
    <div className="stack">
      <Legend />
      <div ref={el} className="map" role="region" aria-label={"خريطة المشاريع، " + number(mapped.length) + " موقع"} />
      {mapped.length < rows.length && <p className="hint">{number(rows.length - mapped.length)} مشروع بلا إحداثيات لا يظهر على الخريطة.</p>}
    </div>
    {!compact && <section className="card" aria-labelledby="map-list"><div className="card-head"><h2 id="map-list"><MapPinned aria-hidden="true" />المشاريع على الخريطة</h2><div className="row">{counts.filter(([, n]) => n).map(([t, n]) => <Badge key={t} tone={t}>{number(n)}</Badge>)}</div></div>
      {rows.length ? <ul className="list">{rows.map(p => <li key={p.id} className="row" style={{ flexWrap: "nowrap", paddingInlineEnd: 12 }}><button className="list-item" onClick={() => open(p.id)}><span className={"pin p-" + p.tone} style={{ width: 26, height: 26 }}><span>{symbols[p.tone]}</span></span><span className="grow"><b>{p.name}</b><small>{toneNames[p.tone]} · {p.wilaya}{p.lat != null ? "" : " · بلا إحداثيات"}</small></span></button>
        {p.lat != null && <a className="btn btn-ghost btn-sm" href={`https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=17/${p.lat}/${p.lng}`} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" />الموقع<span className="sr-only"> لمشروع {p.name} (يفتح في نافذة جديدة)</span></a>}</li>)}</ul> : <Empty title="لا توجد مشاريع مطابقة" />}
    </section>}
  </>;
}
