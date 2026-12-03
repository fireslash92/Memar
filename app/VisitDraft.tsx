import { useState } from "react";
import type { RefObject } from "react";
type DraftFields = Record<string,string>;

function openDrafts(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("mimar-visit-drafts",1);
    req.onupgradeneeded = () => req.result.createObjectStore("drafts");
    req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
  });
}
async function draftStore<T>(mode: IDBTransactionMode, op: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await openDrafts();
  try {
    return await new Promise((resolve, reject) => {
      const tx = database.transaction("drafts", mode);
      const req = op(tx.objectStore("drafts"));
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error); tx.onerror = () => reject(tx.error);
    });
  } finally { database.close(); }
}
export async function removeVisitDraft(id: string) {
  await draftStore("readwrite",s => s.delete(id));
}
async function keyFrom(password: string, salt: Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:310000,hash:"SHA-256"}, material, {name:"AES-GCM",length:256}, false, ["encrypt","decrypt"]);
}
export default function VisitDraft({id,formRef,onNotes}:{id:string;formRef:RefObject<HTMLFormElement|null>;onNotes:(text:string)=>void}) {
  const [password,setPassword] = useState(""), [status,setStatus] = useState(""), [working,setWorking] = useState(false);
  async function run(restore: boolean) {
    const form = formRef.current;
    if (!form || working) return;
    if (password.length < 8) {setStatus("أدخل عبارة مرور لا تقل عن ٨ محارف لحماية المسودة."); return;}
    setWorking(true); setStatus("");
    try {
      if (restore) {
        const rec = await draftStore("readonly", s => s.get(id));
        if (!rec) {setStatus("لا توجد مسودة محفوظة لهذا المشروع على الجهاز.");return;}
        const key = await keyFrom(password,rec.salt);
        const clear = await crypto.subtle.decrypt({name:"AES-GCM",iv:rec.iv},key,rec.payload);
        const fields: DraftFields = JSON.parse(new TextDecoder().decode(clear));
        for (const [name,value] of Object.entries(fields)) {
          const input = form.elements.namedItem(name);
          if (name === "body") onNotes(value);
          else if (input instanceof HTMLInputElement || input instanceof HTMLSelectElement || input instanceof HTMLTextAreaElement) input.value=value;
        }
        setStatus("استُعيدت المسودة. راجعها وأرفق الملفات ثم احفظ الإجراء عند الاتصال.");
      } else {
        const salt=crypto.getRandomValues(new Uint8Array(16)), iv=crypto.getRandomValues(new Uint8Array(12));
        const key=await keyFrom(password,salt);
        const fields=Object.fromEntries([...new FormData(form)].filter(([name,value])=>name!=="file" && typeof value==="string"));
        const payload=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,new TextEncoder().encode(JSON.stringify(fields)));
        await draftStore("readwrite",s=>s.put({salt,iv,payload},id));
        setStatus("حُفظت المسودة مشفّرة على هذا الجهاز.");
      }
      setPassword("");
    } catch {setStatus(restore ? "تعذّرت استعادة المسودة. تحقّق من عبارة المرور وإتاحة التخزين." : "تعذّر حفظ المسودة على الجهاز.");}
    finally { setWorking(false); }
  }
  return <details className="card card-pad stack draft"><summary><b>مسودة الزيارة عند ضعف الاتصال</b></summary><p className="hint">احفظ الحقول على هذا الجهاز بعبارة مرور خاصة. عند عودة الاتصال استعد المسودة، ثم أرفق الصور واحفظ الزيارة في السجل.</p><label className="field"><span>عبارة مرور المسودة</span><input autoComplete="off" type="password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
  <div className="row"><button type="button" className="btn btn-secondary btn-sm" disabled={working} onClick={()=>run(false)}>حفظ مسودة مشفّرة</button><button type="button" className="btn btn-ghost btn-sm" disabled={working} onClick={()=>run(true)}>استعادة المسودة</button></div>
  <p role="status" className="hint">{status}</p></details>;
}
