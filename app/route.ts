import { useEffect, useState } from "react";

// All state that should survive a reload or be shareable lives in the query string,
// so links and QR codes work under the GitHub Pages sub-path.
export type Route = { portal: string; view: string; project: string; building: string; tab: string };
function read(): Route {
  const q = new URL(window.location.href).searchParams;
  return { portal: q.get("portal") || "", view: q.get("view") || "", project: q.get("project") || "", building: q.get("building") || "", tab: q.get("tab") || "" };
}
export function go(next: Partial<Route>, replace = false) {
  const url = new URL(window.location.href); url.search = ""; url.hash = "";
  for (const [k, v] of Object.entries(next)) if (v) url.searchParams.set(k, v);
  history[replace ? "replaceState" : "pushState"]({}, "", url);
  window.dispatchEvent(new Event("mimar:route"));
  if (!replace) window.scrollTo({ top: 0 });
}
export function useRoute() {
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const sync = () => setRoute(read());
    window.addEventListener("popstate", sync); window.addEventListener("mimar:route", sync);
    return () => { window.removeEventListener("popstate", sync); window.removeEventListener("mimar:route", sync); };
  }, []);
  return route;
}
export function buildingUrl(id: string) {
  const u = new URL(window.location.href); u.search = ""; u.hash = ""; u.searchParams.set("building", id); return u.href;
}
