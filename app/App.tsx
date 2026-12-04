import { useEffect } from "react";
import Home from "./Home";
import BuildingSheet from "./BuildingSheet";
import { AuthGate } from "./Auth";
import Portal from "./Portal";
import { roles, type Role } from "./model";
import { useRoute } from "./route";
import { ToastProvider } from "./ui";

export default function App() {
  const route = useRoute();
  // Older QR codes linked to ?project=<id> without a portal.
  const building = route.building || (!route.portal && route.project) || "";
  const portal = roles.includes(route.portal as Role) ? route.portal as Role : null;
  useEffect(() => { if (!portal && !building) document.title = "مِعمار · المنظومة الذكية للحوكمة والرقابة الإنشائية"; }, [portal, building]);
  return <ToastProvider>
    {building ? <BuildingSheet id={building} /> : portal ? <AuthGate portal={portal}>{user => <Portal role={portal} user={user} />}</AuthGate> : <Home />}
  </ToastProvider>;
}
