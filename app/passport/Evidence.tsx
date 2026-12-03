import { useEffect, useState } from "react";
import { apiFetch } from "../firebase";
import { dateLabel, type Entry } from "../model";
import { Attachment } from "./shared";

function EvidenceItem({ entry, label, endpoint }: { entry?: Entry; label: string; endpoint: string }) {
  const [url, setUrl] = useState(""), [error, setError] = useState(""), [attempt,setAttempt] = useState(0);
  const image = entry?.attachment && (/^image\/(jpeg|png)$/.test(entry.mime || "") || /\.(jpe?g|png)$/i.test(entry.attachment));
  useEffect(() => {
    if (!image || !entry) return;
    let active = true, objectUrl = "";
    async function load() {
      const result = await apiFetch(endpoint + "/files/" + encodeURIComponent(entry!.id));
      if (!result.ok) throw Error();
      const file = await result.blob();
      if (!["image/jpeg","image/png"].includes(file.type)) throw Error();
      if (active) { objectUrl = URL.createObjectURL(file); setUrl(objectUrl); }
    }
    setUrl(""); setError("");
    load().catch(() => { if (active) setError("تعذّر تحميل الصورة."); });
    return () => {active = false; if (objectUrl) URL.revokeObjectURL(objectUrl);};
  }, [endpoint,entry?.id,image,attempt]);
  return <section className="card card-pad stack"><h5>{label}</h5>
    {entry ? <><small>{entry.author} · <time dateTime={entry.createdAt}>{dateLabel(entry.createdAt,true)}</time></small>
    {image && (url ? <img className="evidence-photo" src={url} alt={label + " للحالة"}/> : error ? <div role="status">{error} <button className="btn btn-ghost btn-sm" onClick={()=>setAttempt(attempt+1)}>إعادة المحاولة</button></div> : <p role="status">جارٍ تحميل الصورة…</p>)}
    <p>{entry.body}</p>
    {entry.attachment ? <Attachment endpoint={endpoint} id={entry.id} name={entry.attachment}/> : <small>لم يُرفق ملف بهذا الإجراء.</small>}</> : <p>لم يُسجَّل رد بإتمام المعالجة بعد.</p>}
  </section>;
}

export default function Evidence({source,thread,endpoint}:{source?:Entry;thread:Entry[];endpoint:string}) {
  const [expanded,setExpanded] = useState(false), [selected,setSelected] = useState("");
  const replies=thread.filter(e=>e.type==="response" && e.kind==="corrected").sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  const reply=replies.find(r=>r.id===selected) || replies[0];
  if (!source) return null;
  return <section className="stack"><button type="button" className="btn btn-secondary" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>مقارنة الرصد والمعالجة</button>
    {expanded && <>{replies.length>1 && <label className="field">رد المعالجة المعروض<select value={reply.id} onChange={e=>setSelected(e.target.value)}>{replies.map(r=><option key={r.id} value={r.id}>{dateLabel(r.createdAt,true)} · {r.author}</option>)}</select></label>}
    <div className="evidence-pair"><EvidenceItem key={source.id} entry={source} label="قبل المعالجة · الرصد الميداني" endpoint={endpoint}/><EvidenceItem key={reply?.id || "pending"} entry={reply} label="بعد المعالجة · رد المقاول" endpoint={endpoint}/></div></>}
  </section>;
}
