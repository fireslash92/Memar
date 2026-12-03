import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { User } from "firebase/auth";
import { LayoutDashboard, Building2, TriangleAlert, MapPinned, ChartNoAxesCombined, BookOpen, Bell, Menu, LogOut, Moon, Sun, Route as RouteIcon, ShieldCheck, Layers, X, Repeat } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { request, setPortal, signOutCurrent } from "./firebase";
import { portalNames, roleNames, roles, type Me, type Project, type Role } from "./model";
import { go, useRoute } from "./route";
import { Assistant } from "./Assistant";
import { portalIcons } from "./Home";
import { Brand, GovLogo, Loading, Notice, useTheme } from "./ui";
import Dashboard from "./views/Dashboard";
import Projects from "./views/Projects";
import Cases from "./views/Cases";
import NotificationsView, { useInbox } from "./views/Notifications";
import Help from "./views/Help";
import Passport from "./Passport";

const MapView = lazy(() => import("./views/MapView"));
const Plan = lazy(() => import("./views/Plan"));
const Reports = lazy(() => import("./views/Reports"));
const Admin = lazy(() => import("./views/Admin"));

type View = "home" | "projects" | "cases" | "stages" | "plan" | "map" | "reports" | "notifications" | "admin" | "help";
type NavItem = { id: View; name: string; icon: LucideIcon };
function navigation(role: Role, me: Me | null): NavItem[] {
  const home: NavItem = { id: "home", name: role === "owner" ? "مشاريعي" : "لوحة التحكم", icon: LayoutDashboard };
  const note: NavItem = { id: "notifications", name: "الإشعارات", icon: Bell };
  const help: NavItem = { id: "help", name: "دليل الاستخدام", icon: BookOpen };
  if (role === "engineer") return [home, { id: "projects", name: "البحث عن المشاريع", icon: Building2 }, { id: "cases", name: "الإنذارات والمخالفات", icon: TriangleAlert }, { id: "plan", name: "خطة الزيارات", icon: RouteIcon }, { id: "map", name: "الخريطة الذكية", icon: MapPinned }, { id: "reports", name: "التقارير والمؤشرات", icon: ChartNoAxesCombined }, note, ...(me?.admin ? [{ id: "admin" as View, name: "الإدارة والصلاحيات", icon: ShieldCheck }] : []), help];
  if (role === "contractor") return [home, { id: "projects", name: "المشاريع المسندة", icon: Building2 }, { id: "cases", name: "الإنذارات والمخالفات", icon: TriangleAlert }, note, help];
  if (role === "consultant") return [home, { id: "projects", name: "المشاريع", icon: Building2 }, { id: "stages", name: "مراحل البناء", icon: Layers }, { id: "cases", name: "الملاحظات والمخالفات", icon: TriangleAlert }, note, help];
  return [home, note, help];
}

type Ctx = { role: Role; me: Me | null; projects: Project[]; loading: boolean; error: string; reload: () => Promise<void>; open: (id: string, tab?: string) => void; nav: (v: View) => void };
const PortalContext = createContext<Ctx | null>(null);
export const usePortal = () => useContext(PortalContext)!;

export default function Portal({ role, user }: { role: Role; user: User }) {
  const route = useRoute(), { dark, toggle } = useTheme();
  const [me, setMe] = useState<Me | null>(null), [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true), [error, setError] = useState(""), [drawer, setDrawer] = useState(false);
  const drawerRef = useRef<HTMLDialogElement>(null), menuBtn = useRef<HTMLButtonElement>(null), main = useRef<HTMLElement>(null);
  setPortal(role);
  useEffect(() => { try { localStorage.setItem("mimar-portal", role); } catch { /* optional */ } }, [role]);
  const reload = useCallback(async () => {
    setError("");
    try {
      const [m, list] = await Promise.all([request<Me>("/api/me"), request<{ projects: Project[] }>("/api/projects")]);
      setMe(m); setProjects(list.projects);
    } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  }, []);
  useEffect(() => { setLoading(true); setProjects([]); void reload(); }, [role, reload]);
  useEffect(() => { const d = drawerRef.current; if (drawer) d?.showModal(); else if (d?.open) d.close(); }, [drawer]);
  const inbox = useInbox(role);
  const items = navigation(role, me);
  const view = (items.some(i => i.id === route.view) ? route.view : "home") as View;
  const nav = useCallback((v: View) => { setDrawer(false); go({ portal: role, view: v === "home" ? "" : v }); requestAnimationFrame(() => main.current?.focus()); }, [role]);
  const open = useCallback((id: string, tab?: string) => { go({ portal: role, view: route.view, project: id, tab: tab || "" }); requestAnimationFrame(() => main.current?.focus()); }, [role, route.view]);
  const current = route.project ? "جواز السفر الرقمي للمبنى" : items.find(i => i.id === view)?.name || "";
  useEffect(() => { document.title = current + " · " + portalNames[role] + " · مِعمار"; }, [current, role]);
  const badge = (id: View) => id === "notifications" ? inbox.unread : id === "cases" ? projects.reduce((a, p) => a + p.open, 0) : 0;

  const sidebar = <aside className="sidebar" aria-label="الشريط الجانبي">
    <a className="brand" href="./" aria-label="مِعمار، الصفحة الرئيسية"><Brand caption={portalNames[role]} /></a>
    <nav aria-label="قائمة البوابة"><p className="nav-label">{portalNames[role]}</p><div className="nav">{items.map(({ id, name, icon: Icon }) => {
      const n = badge(id);
      return <a key={id} href={"?portal=" + role + (id === "home" ? "" : "&view=" + id)} aria-current={!route.project && view === id ? "page" : undefined} onClick={e => { e.preventDefault(); nav(id); }}><Icon aria-hidden="true" />{name}{n > 0 && <span className="count" aria-label={n + (id === "notifications" ? " غير مقروءة" : " مفتوحة")}>{n}</span>}</a>;
    })}</div></nav>
    <nav aria-label="بوابة أخرى"><p className="nav-label">بوابة أخرى</p>
    <div className="nav">{roles.filter(r => r !== role).map(r => { const Icon = portalIcons[r]; const count = me?.portals[r] ?? 0; return <a key={r} href={"?portal=" + r} onClick={e => { e.preventDefault(); setDrawer(false); go({ portal: r }); }}><Icon aria-hidden="true" />{portalNames[r]}{me && <span className="count" aria-label={count + " مشروع"}>{count}</span>}</a>; })}</div></nav>
    <div className="side-foot"><GovLogo height={50} /><small className="muted" style={{ textAlign: "center" }}>محافظة البريمي · سلطنة عُمان</small></div>
  </aside>;

  const ctx: Ctx = { role, me, projects, loading, error, reload, open, nav };
  const mobileItems = items.filter(i => i.id !== "help").slice(0, 4);
  return <PortalContext.Provider value={ctx}>
    <a className="skip" href="#content">تخطَّ إلى المحتوى</a>
    <div className="shell">
      {sidebar}
      <dialog className="drawer" ref={drawerRef} aria-label="القائمة" onClose={() => { setDrawer(false); menuBtn.current?.focus(); }} onCancel={() => setDrawer(false)}>
        <button className="icon-btn" style={{ position: "absolute", insetInlineEnd: 8, top: 10, zIndex: 2 }} aria-label="إغلاق القائمة" onClick={() => setDrawer(false)}><X /></button>{sidebar}
      </dialog>
      <div className="main">
        <header className="topbar">
          <button ref={menuBtn} className="icon-btn menu-btn" aria-label="فتح القائمة" aria-haspopup="dialog" onClick={() => setDrawer(true)}><Menu /></button>
          <div className="title"><small>{portalNames[role]}</small><b>{current}</b></div>
          <button className="icon-btn" onClick={() => nav("notifications")} aria-label={inbox.unread ? "الإشعارات، " + inbox.unread + " غير مقروءة" : "الإشعارات"}><Bell />{inbox.unread > 0 && <span className="dot" aria-hidden="true">{inbox.unread > 9 ? "+9" : inbox.unread}</span>}</button>
          <button className="icon-btn" onClick={toggle} aria-label={dark ? "تفعيل الوضع الفاتح" : "تفعيل الوضع الداكن"}>{dark ? <Sun /> : <Moon />}</button>
          <span className="hide-sm muted" style={{ maxWidth: 190, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: 700 }} title={user.email || ""}>{me?.user.displayName || user.displayName || user.email}{me?.admin ? " · مسؤول إداري" : me?.staff === "engineer" ? " · مهندس معتمد" : ""}</span>
          <button className="icon-btn" aria-label="تسجيل الخروج" title="تسجيل الخروج" onClick={() => void signOutCurrent().then(() => go({ portal: role }))}><LogOut /></button>
        </header>
        <main className="content" id="content" ref={main} tabIndex={-1}>
          {error && <Notice kind="error" action={<button className="btn btn-secondary btn-sm" onClick={() => void reload()}>إعادة المحاولة</button>}>{error}</Notice>}
          {route.project ? <Passport id={route.project} tab={route.tab} onBack={() => go({ portal: role, view: route.view })} />
            : loading ? <Loading rows={5} />
            : <Suspense fallback={<Loading />}>
              {view === "home" && <Dashboard />}
              {view === "projects" && <Projects />}
              {view === "stages" && <Projects stages />}
              {view === "cases" && <Cases />}
              {view === "plan" && <Plan />}
              {view === "map" && <MapView />}
              {view === "reports" && <Reports />}
              {view === "notifications" && <NotificationsView inbox={inbox} />}
              {view === "admin" && <Admin />}
              {view === "help" && <Help />}
            </Suspense>}
        </main>
        <footer className="footer"><span>مِعمار · نبني بثقة، ونراقب بذكاء</span><span>{roleNames[role]} · محافظة البريمي</span></footer>
        <nav className="bottombar" aria-label="التنقل السريع">{mobileItems.map(({ id, name, icon: Icon }) => <a key={id} href={"?portal=" + role + (id === "home" ? "" : "&view=" + id)} aria-current={!route.project && view === id ? "page" : undefined} onClick={e => { e.preventDefault(); nav(id); }}><Icon aria-hidden="true" />{name.split(" ")[0] === "البحث" ? "المشاريع" : name.split(" ").slice(0, 2).join(" ")}</a>)}
          <button onClick={() => setDrawer(true)} aria-haspopup="dialog"><Repeat aria-hidden="true" />المزيد</button></nav>
      </div>
    </div>
    <Assistant role={role} />
  </PortalContext.Provider>;
}
