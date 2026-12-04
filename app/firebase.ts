import { initializeApp, getApps, getApp, type FirebaseOptions } from "firebase/app";
import { initializeAuth, getAuth, connectAuthEmulator, browserLocalPersistence, browserSessionPersistence, signOut, type Auth } from "firebase/auth";
import { initializeFirestore, getFirestore, connectFirestoreEmulator, memoryLocalCache, type Firestore } from "firebase/firestore";
import { createStore, prepareUpload } from "./core/store.js";

declare global {
  interface Window {
    MIMAR_FIREBASE?: FirebaseOptions;
    MIMAR_SUPPORT?: { email?: string; phone?: string; hours?: string };
  }
}
type Client = { auth: Auth; db: Firestore };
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
    const app = getApps().length ? getApp() : initializeApp(config);
    let auth: Auth;
    try {
      // Session storage by default; "remember me" switches the sign-in to local storage.
      auth = initializeAuth(app, { persistence: [browserSessionPersistence, browserLocalPersistence] });
    } catch (e) {
      if ((e as { code?: string }).code !== "auth/already-initialized") throw e;
      auth = getAuth(app);
    }
    let db: Firestore;
    try {
      // Memory cache: the IndexedDB cache fails on iPhone Safari and every read then reports "unavailable".
      // Field drafts are kept separately, encrypted on the device, for weak site connections.
      db = initializeFirestore(app, { localCache: memoryLocalCache() });
    } catch { db = getFirestore(app); }
    if (emulate) { connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true }); connectFirestoreEmulator(db, "127.0.0.1", 8080); }
    auth.languageCode = "ar";
    client = { auth, db };
  } catch {
    error = "تعذّر تهيئة الخدمة. يرجى مراجعة إعدادات Firebase.";
  }
  return client;
}

export function installationError() { return error; }
export function setPortal(value: string) { portal = value; }

export async function signOutCurrent() {
  const app = firebaseClient();
  if (app) await signOut(app.auth);
}

// The platform runs on the Firebase free plan: there is no server, so the former API routes are
// served in the browser by app/core/store.js, and firestore.rules enforces who may read and write.
type Store = ReturnType<typeof createStore>;
let store: Store | null = null;
function dataStore(): { service: Client; store: Store } {
  const service = firebaseClient();
  if (!service) throw new Error("لم يكتمل إعداد الاتصال بخدمة البيانات.");
  store ??= createStore(service.db);
  return { service, store };
}
type User = { uid: string; email: string; verified: boolean; displayName: string };
function currentUser(service: Client): User {
  const user = service.auth.currentUser;
  if (!user) throw Object.assign(new Error("للوصول إلى البيانات، سجّل الدخول مجددًا."), { status: 401 });
  if (!user.emailVerified || !user.email) throw Object.assign(new Error("أكّد بريدك الإلكتروني أولًا."), { status: 403 });
  return { uid: user.uid, email: user.email.toLowerCase().trim(), verified: true, displayName: user.displayName || user.email };
}
async function readBody(body: BodyInit | null | undefined): Promise<{ values: Record<string, unknown>; upload: unknown }> {
  if (body instanceof FormData) {
    const values: Record<string, unknown> = {};
    let upload: unknown = null;
    for (const [k, v] of body) {
      if (typeof v === "string") values[k] = v;
      else if (k === "file" && v.size) upload = await prepareUpload(v);
    }
    return { values, upload };
  }
  if (typeof body === "string" && body) { const v = JSON.parse(body); return { values: v && typeof v === "object" ? v : {}, upload: null }; }
  return { values: {}, upload: null };
}
function friendly(e: unknown): Error {
  const err = (e ?? {}) as { code?: string; status?: number; message?: string };
  if (e instanceof Error && typeof err.status === "number") return e;
  if (err?.code === "permission-denied") return Object.assign(new Error("هذا الإجراء خارج صلاحياتك أو تغيّرت صلاحياتك. حدّث الصفحة."), { status: 403 });
  if (err?.code === "unavailable" || err?.code === "deadline-exceeded" || e instanceof TypeError) {
    console.error("Mimar connection error", err?.code || err?.message);
    return new Error("تعذّر الاتصال. تحقّق من الشبكة وأعد المحاولة." + (err?.code ? " (" + err.code + ")" : ""));
  }
  if (err?.code === "aborted") return new Error("تغيّرت البيانات أثناء الحفظ. أعد المحاولة.");
  console.error("Mimar data error", err?.code || err?.message);
  return new Error("تعذّر إتمام الطلب. أعد المحاولة." + (err?.code ? " (" + err.code + ")" : ""));
}
async function route(path: string, init: RequestInit = {}, signedIn = true): Promise<unknown> {
  if (!path.startsWith("/api/")) throw Error("مسار الخدمة غير صالح.");
  const { service, store: s } = dataStore();
  const url = new URL(path, "http://local"), parts = url.pathname.split("/").filter(Boolean).slice(1).map(decodeURIComponent);
  const [group, id, section, eventId] = parts, m = (init.method || "GET").toUpperCase(), q = url.searchParams;
  if (group === "public" && m === "GET") {
    if (id === "projects" && section) return s.publicProject(section);
    if (id === "permits" && section) return s.publicPermit(section);
    throw new Error("المسار غير متاح.");
  }
  if (!signedIn) throw new Error("المسار غير متاح.");
  const u = currentUser(service), body = () => readBody(init.body);
  if (group === "me" && parts.length === 1) return s.me(u);
  if (group === "projects" && parts.length === 1 && m === "GET") return s.list(u, portal);
  if (group === "projects" && parts.length === 1 && m === "POST") return s.create((await body()).values, u);
  if (group === "projects" && parts.length === 2 && m === "GET") return s.read(id, u, portal);
  if (group === "projects" && parts.length === 2 && m === "PATCH") return s.edit(id, u, portal, (await body()).values);
  if (group === "projects" && section === "members" && (m === "POST" || m === "DELETE")) return s.member(id, u, portal, (await body()).values, m === "DELETE");
  if (group === "projects" && section === "events" && m === "POST") { const { values, upload } = await body(); return s.addEvent(id, u, portal, values, upload); }
  if (group === "projects" && section === "files") return s.download(id, eventId, u, portal);
  if (group === "notifications" && m === "GET") return s.notifications(u, portal);
  if (group === "notifications" && m === "POST") return s.markRead(u, (await body()).values);
  if (group === "permits") return s.permitLookup(q.get("permit"));
  if (group === "sheet" && id && m === "GET") return s.sheet(id, u);
  if (group === "reports") return s.reports(u, portal, { wilaya: q.get("wilaya") || "" });
  if (group === "staff" && m === "GET") return s.staff(u);
  if (group === "staff" && (m === "POST" || m === "DELETE")) return s.setStaff(u, (await body()).values, m === "DELETE");
  throw new Error("المسار غير متاح.");
}

// Same contract as the former HTTP API: resolves with the data or throws an Error with an Arabic message.
export async function request<T = unknown>(path: string, init?: RequestInit): Promise<T> {
  try { return await route(path, init) as T; } catch (e) { throw friendly(e); }
}
export const send = <T = unknown>(path: string, method: string, body?: unknown) =>
  request<T>(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
export async function publicRequest<T>(path: string): Promise<T> {
  try { return await route(path, {}, false) as T; } catch (e) { throw friendly(e); }
}
// Attachment downloads keep a Response-shaped result for the existing callers.
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  try {
    const f = await route(path, init) as { bytes: Uint8Array<ArrayBuffer>; mime: string; name: string };
    return new Response(new Blob([f.bytes], { type: f.mime }), { status: 200 });
  } catch (e) { const err = friendly(e) as Error & { status?: number }; return Response.json({ error: err.message }, { status: err.status || 500 }); }
}
