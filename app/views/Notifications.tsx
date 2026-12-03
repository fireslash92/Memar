import { useCallback, useEffect, useState } from "react";
import { Bell, BellRing, CheckCheck, Clock, ChevronLeft } from "lucide-react";
import { request, send } from "../firebase";
import { dateLabel, number, type Role } from "../model";
import { usePortal } from "../Portal";
import { Badge, Empty, Notice } from "../ui";

export type Note = { id: string; projectId: string | null; projectName: string; type: string; title: string; body: string; createdAt: string; status: "sent" | "delivered" | "read"; readAt?: string };
export type Reminder = { id: string; projectId: string; projectName: string; level: "high" | "medium"; text: string };
export type Inbox = { items: Note[]; reminders: Reminder[]; unread: number; error: string; refresh: () => Promise<void>; markRead: (ids: string[]) => Promise<void> };

// Polls every 30 seconds while the tab is visible.
export function useInbox(role: Role): Inbox {
  const [items, setItems] = useState<Note[]>([]), [reminders, setReminders] = useState<Reminder[]>([]), [error, setError] = useState("");
  const refresh = useCallback(async () => {
    try { const r = await request<{ items: Note[]; reminders: Reminder[] }>("/api/notifications"); setItems(r.items); setReminders(r.reminders); setError(""); }
    catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => {
    setItems([]); void refresh();
    const t = setInterval(() => { if (document.visibilityState === "visible") void refresh(); }, 30000);
    return () => clearInterval(t);
  }, [refresh, role]);
  const markRead = useCallback(async (ids: string[]) => {
    if (!ids.length) return;
    setItems(v => v.map(n => ids.includes(n.id) ? { ...n, status: "read" } : n));
    try { await send("/api/notifications", "POST", { ids }); } catch (e) { setError((e as Error).message); void refresh(); }
  }, [refresh]);
  return { items, reminders, unread: items.filter(n => n.status !== "read").length, error, refresh, markRead };
}

const statusNames = { sent: "أُرسل", delivered: "سُلّم", read: "قُرئ" };
export default function NotificationsView({ inbox }: { inbox: Inbox }) {
  const { open } = usePortal();
  const [scope, setScope] = useState<"all" | "unread">("all");
  const rows = inbox.items.filter(n => scope === "all" || n.status !== "read");
  return <>
    <div className="page-head"><div><h1>مركز الإشعارات</h1><p>إشعارات فورية داخل المنصة، وتذكيرات آلية بالمهل وانتهاء الإباحات، وسجل الإشعارات السابقة.</p></div>
      {inbox.unread > 0 && <button className="btn btn-secondary" onClick={() => void inbox.markRead(inbox.items.filter(n => n.status !== "read").map(n => n.id))}><CheckCheck aria-hidden="true" />تحديد الكل كمقروء</button>}</div>
    {inbox.error && <Notice kind="error" action={<button className="btn btn-secondary btn-sm" onClick={() => void inbox.refresh()}>إعادة المحاولة</button>}>{inbox.error}</Notice>}
    {inbox.reminders.length > 0 && <section className="card" aria-labelledby="rem-title"><div className="card-head"><h2 id="rem-title"><Clock aria-hidden="true" />تذكيرات ومهل</h2></div>
      <ul className="list">{inbox.reminders.map(r => <li key={r.id}><button className="list-item" onClick={() => open(r.projectId, "cases")}><span className={"avatar tone-" + (r.level === "high" ? "red" : "yellow")}><BellRing aria-hidden="true" /></span><span className="grow"><b>{r.text}</b><small>{r.projectName}</small></span><ChevronLeft aria-hidden="true" /></button></li>)}</ul></section>}
    <section className="card" aria-labelledby="inbox-title">
      <div className="card-head"><h2 id="inbox-title"><Bell aria-hidden="true" />الإشعارات</h2>
        <div className="chips" role="group" aria-label="عرض"><button className="chip" aria-pressed={scope === "all"} onClick={() => setScope("all")}>الكل ({number(inbox.items.length)})</button><button className="chip" aria-pressed={scope === "unread"} onClick={() => setScope("unread")}>غير المقروءة ({number(inbox.unread)})</button></div></div>
      {rows.length ? <ul className="list">{rows.map(n => <li key={n.id}><button className="list-item" onClick={() => { void inbox.markRead(n.status === "read" ? [] : [n.id]); if (n.projectId) open(n.projectId, "timeline"); }}>
        <span className={"avatar" + (n.status !== "read" ? " tone-blue" : "")}><Bell aria-hidden="true" /></span>
        <span className="grow"><b>{n.status !== "read" && <span className="sr-only">غير مقروء: </span>}{n.title} · {n.projectName}</b><small>{n.body}</small><small>{dateLabel(n.createdAt, true)}</small></span>
        <Badge tone={n.status === "read" ? "grey" : "blue"}>{n.status === "read" ? "مقروء" : "جديد"}</Badge>
        <span className="sr-only">حالة الإشعار: {statusNames[n.status]}</span>
      </button></li>)}</ul> : <Empty icon={Bell} title={scope === "unread" ? "لا توجد إشعارات غير مقروءة" : "لا توجد إشعارات بعد"} />}
    </section>
    <p className="hint">رسائل SMS والبريد الإلكتروني تحتاج إلى ربط مع مزود الخدمة، ولم تُفعَّل في هذه النسخة. لا يُعدّ الإرسال وحده إثباتًا قانونيًا للاستلام.</p>
  </>;
}
