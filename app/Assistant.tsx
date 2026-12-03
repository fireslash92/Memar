import { useEffect, useRef, useState, type FormEvent } from "react";
import { Bot, Send } from "lucide-react";
import { answer, articles } from "./guide";
import type { Role } from "./model";
import { Dialog } from "./ui";

type Message = { me: boolean; text: string; source?: string };
const greeting = "مرحبًا، أنا المساعد الإرشادي لمِعمار. أجيب من دليل استخدام المنصة فقط، وأذكر مصدر كل إجابة. اسألني عن البوابات أو الزيارات أو المخالفات أو الإشعارات.";

export function Assistant({ role = "public" }: { role?: Role | "public" }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="btn btn-primary assistant-fab no-print" onClick={() => setOpen(true)} aria-haspopup="dialog"><Bot aria-hidden="true" /><span className="label">المساعد الذكي</span><span className="sr-only">افتح المساعد الذكي</span></button>
    {open && <Chat role={role} onClose={() => setOpen(false)} />}
  </>;
}
function Chat({ role, onClose }: { role: Role | "public"; onClose: () => void }) {
  const [messages, setMessages] = useState<Message[]>([{ me: false, text: greeting }]);
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [messages]);
  const suggestions = articles.filter(a => a.roles.includes(role)).slice(0, 4);
  function ask(q: string) {
    const found = answer(q, role);
    const reply: Message[] = found.length
      ? [{ me: false, text: found[0].a, source: "المصدر: " + found[0].source }, ...(found.length > 1 ? [{ me: false, text: "مواضيع قريبة: " + found.slice(1).map(a => a.q).join(" · ") }] : [])]
      : [{ me: false, text: "لم أجد إجابة لهذا السؤال في دليل المنصة، ولا أقدّم إجابات من خارجه حتى لا أنسب اشتراطات أو مواد غير موجودة. تواصل مع الدعم الفني أو مهندس البلدية المختص." }];
    setMessages(m => [...m, { me: true, text: q }, ...reply]);
  }
  function submit(e: FormEvent) { e.preventDefault(); const q = text.trim(); if (!q) return; setText(""); ask(q); }
  return <Dialog title="المساعد الفني الذكي" kicker="يعتمد على دليل استخدام مِعمار" onClose={onClose}>
    <div className="chat" aria-live="polite">{messages.map((m, i) => <div key={i} className={"bubble " + (m.me ? "me" : "bot")}>{m.text}{m.source && <span className="source">{m.source}</span>}</div>)}<div ref={end} /></div>
    <div className="chips" aria-label="أسئلة مقترحة">{suggestions.map(s => <button type="button" className="chip" key={s.id} onClick={() => ask(s.q)}>{s.q}</button>)}</div>
    <form onSubmit={submit} className="search-row"><label className="field" style={{ flex: 1 }}><span className="sr-only">سؤالك</span><input value={text} onChange={e => setText(e.target.value)} placeholder="اكتب سؤالك…" maxLength={300} /></label><button className="btn btn-primary"><Send aria-hidden="true" />إرسال</button></form>
  </Dialog>;
}
