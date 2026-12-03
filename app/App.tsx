import { useEffect, useState } from "react";
import { ArrowRight, LogIn } from "lucide-react";
import { publicRequest } from "./firebase";
import Home, { BuildingCard, type PublicBuilding } from "./Home";
import { AuthGate } from "./Auth";
import Portal from "./Portal";
import { roles, roleNames, type Role } from "./model";
import { go, useRoute } from "./route";
import { Brand, Loading, Notice, ToastProvider } from "./ui";

function lastPortal(): Role { try { const v = localStorage.getItem("mimar-portal"); return roles.includes(v as Role) ? v as Role : "owner"; } catch { return "owner"; } }

// Opened from the QR code on the site board: public card first, details after sign-in.
function Building({ id }: { id: string }) {
  const [b, setB] = useState<PublicBuilding | null>(null), [error, setError] = useState("");
  const [portal, setPortal] = useState<Role>(lastPortal);
  useEffect(() => { document.title = "البطاقة العامة للمبنى · مِعمار"; publicRequest<PublicBuilding>("/api/public/projects/" + encodeURIComponent(id)).then(v => setB({ ...v, id }), e => setError((e as Error).message)); }, [id]);
  return <main className="public-card" id="main">
    <div className="row between"><a href="./" className="brand"><Brand /></a><a href="./" className="btn btn-ghost btn-sm"><ArrowRight aria-hidden="true" />الصفحة الرئيسية</a></div>
    {error ? <Notice kind="error">{error}</Notice> : !b ? <Loading /> : <>
      <BuildingCard b={b} level={1} />
      <section className="card card-pad stack" aria-labelledby="open-title"><h2 id="open-title">عرض التفاصيل حسب صلاحيتك</h2>
        <label className="field"><span>دورك في المشروع</span><select value={portal} onChange={e => setPortal(e.target.value as Role)}>{roles.map(r => <option key={r} value={r}>{roleNames[r]}</option>)}</select></label>
        <button className="btn btn-primary" onClick={() => go({ portal, project: id })}><LogIn aria-hidden="true" />تسجيل الدخول وفتح الملف</button>
      </section></>}
  </main>;
}

export default function App() {
  const route = useRoute();
  // Older QR codes linked to ?project=<id> without a portal.
  const building = route.building || (!route.portal && route.project) || "";
  const portal = roles.includes(route.portal as Role) ? route.portal as Role : null;
  useEffect(() => { if (!portal && !building) document.title = "مِعمار · المنظومة الذكية للحوكمة والرقابة الإنشائية"; }, [portal, building]);
  return <ToastProvider>
    {building ? <Building id={building} /> : portal ? <AuthGate portal={portal}>{user => <Portal role={portal} user={user} />}</AuthGate> : <Home />}
  </ToastProvider>;
}
