import { initializeApp, getApps, getApp, type FirebaseOptions } from "firebase/app";
import { initializeAuth, getAuth, connectAuthEmulator, browserLocalPersistence, browserSessionPersistence, signOut, type Auth } from "firebase/auth";

declare global {
  interface Window {
    MIMAR_FIREBASE?: FirebaseOptions;
    MIMAR_API_URL?: string;
    MIMAR_SUPPORT?: { email?: string; phone?: string; hours?: string };
  }
}
type Client = { auth: Auth; api: string };
let client: Client | null = null;
let error = "";
let portal = "";

export function firebaseClient(): Client | null {
  if (client || typeof window === "undefined") return client;
  const emulate = import.meta.env.DEV && import.meta.env.MODE === "emulator" &&
    ["localhost", "127.0.0.1"].includes(window.location.hostname);
  const config = emulate ? {
    apiKey: "demo-mimar-key", projectId: "demo-mimar", authDomain: "localhost",
    appId: "1:123456789:web:demomimar", storageBucket: "demo-mimar.appspot.com"
  } : window.MIMAR_FIREBASE;
  if (!config || ![config.apiKey, config.projectId, config.appId, config.authDomain].every(v => typeof v === "string" && !!v.trim() && !/[<>]|YOUR_|REPLACE_|CHANGE_ME/i.test(v))) return null;
  try {
    const api = new URL(emulate ? "http://127.0.0.1:5001/demo-mimar/us-central1/api" : window.MIMAR_API_URL || `https://us-central1-${config.projectId}.cloudfunctions.net/api`);
    const local = ["127.0.0.1", "localhost", "[::1]"].includes(api.hostname);
    if (api.protocol !== "https:" && !(api.protocol === "http:" && local)) throw new Error();
    if (api.username || api.password || api.search || api.hash) throw new Error();
    const app = getApps().length ? getApp() : initializeApp(config);
    let auth: Auth;
    try {
      // Session storage by default; "remember me" switches the sign-in to local storage.
      auth = initializeAuth(app, { persistence: [browserSessionPersistence, browserLocalPersistence] });
    } catch (e) {
      if ((e as { code?: string }).code !== "auth/already-initialized") throw e;
      auth = getAuth(app);
    }
    if (emulate) connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    auth.languageCode = "ar";
    client = { auth, api: api.href.replace(/\/+$/, "") };
  } catch {
    error = "تعذّر تهيئة الخدمة. يرجى مراجعة إعدادات Firebase وعنوان واجهة البيانات.";
  }
  return client;
}

export function installationError() { return error; }
export function setPortal(value: string) { portal = value; }

export async function signOutCurrent() {
  const app = firebaseClient();
  if (app) await signOut(app.auth);
}

function endpoint(path: string) {
  if (!path.startsWith("/api/")) throw Error("مسار الخدمة غير صالح.");
  const service = firebaseClient();
  if (!service) throw Error("لم يكتمل إعداد الاتصال بخدمة البيانات.");
  const url = new URL(service.api + path.slice(4));
  const base = new URL(service.api + "/");
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) throw Error("مسار الخدمة غير صالح.");
  return { service, url };
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const { service, url } = endpoint(path);
  const user = service.auth.currentUser;
  if (!user) return Response.json({ error: "للوصول إلى البيانات، سجّل الدخول مجددًا." }, { status: 401 });
  if (!user.emailVerified) return Response.json({ error: "أكّد بريدك الإلكتروني أولًا." }, { status: 403 });
  const headers = new Headers(init.headers);
  headers.set("Authorization", "Bearer " + await user.getIdToken());
  if (portal) headers.set("X-Mimar-Portal", portal);
  return fetch(url, { ...init, headers, credentials: "omit", redirect: "error" });
}

// Throws an Error carrying the server's Arabic message.
export async function request<T = unknown>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try { response = await apiFetch(path, { cache: "no-store", ...init }); }
  catch (e) { if ((e as Error).name === "AbortError") throw e; throw new Error(e instanceof TypeError ? "تعذّر الاتصال. تحقّق من الشبكة وأعد المحاولة." : (e as Error).message); }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = result && typeof result === "object" && "error" in result ? (result as { error: unknown }).error : "";
    throw Object.assign(new Error(typeof message === "string" && message ? message : "تعذّر إتمام الطلب. أعد المحاولة."), { status: response.status });
  }
  return result as T;
}
export const send = <T = unknown>(path: string, method: string, body?: unknown) =>
  request<T>(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });

// Public routes need no sign-in.
export async function publicRequest<T>(path: string): Promise<T> {
  const { url } = endpoint(path);
  let response: Response;
  try { response = await fetch(url, { credentials: "omit", cache: "no-store" }); }
  catch { throw new Error("تعذّر الاتصال. تحقّق من الشبكة وأعد المحاولة."); }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((result as { error?: string }).error || "تعذّر إتمام الطلب.");
  return result as T;
}
