'use client';
import { apiFetch } from "./firebase";
import {useState,useRef,useEffect,useCallback} from 'react';
import {Bell,X} from 'lucide-react';
const titles:Record<string,string>={visit:'زيارة ميدانية',violation:'مخالفة فنية',warning:'إنذار فني',correction:'رد ومعالجة',approve:'اعتماد معالجة',reject:'طلب استكمال',report:'تقرير استشاري',message:'رسالة جديدة'};
type Inbox={rows:{id:string;projectId:string;type:string;createdAt:string;name:string}[];seen:string;stamp:string};
export default function Notifications({openProject}:{openProject:(id:string)=>void}){
 const ref=useRef<HTMLDialogElement>(null), [box,setBox]=useState<Inbox>({rows:[],seen:'',stamp:''}),[error,setError]=useState('');
 const refresh=useCallback(async()=>{try{const res=await apiFetch('/api/notifications',{cache:'no-store'});if(!res.ok)throw Error();setBox(await res.json() as Inbox);setError('')}catch{setError('تعذّر تحديث الإشعارات.')}},[]);
 useEffect(()=>{void refresh();const tick=setInterval(()=>{if(document.visibilityState==='visible')void refresh()},30000);return()=>clearInterval(tick)},[refresh]);
 const unread=box.rows.filter(r=>r.createdAt>box.seen).length;
 async function mark(){try{const r=await apiFetch('/api/notifications',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({stamp:box.stamp})});if(!r.ok)throw Error();await refresh()}catch{setError('تعذّر حفظ حالة القراءة.')} }
 return <><button className="m-icon mi-bell" onClick={()=>{ref.current?.showModal();void refresh()}} aria-label={unread?'الإشعارات، '+unread+' جديدة':'الإشعارات'}><Bell size={20}/>{unread>0&&<i/>}</button>
 <dialog className="mi-dialog" ref={ref} aria-labelledby="mi-title"><div className="mi-head"><h2 id="mi-title">إشعارات المشاريع</h2><button type="button" className="m-icon" aria-label="إغلاق الإشعارات" onClick={()=>ref.current?.close()}><X/></button></div>
 {error&&<p role="alert">{error} <button onClick={refresh}>إعادة المحاولة</button></p>}
 {unread>0&&<button className="mi-read" onClick={mark}>تحديد الكل كمقروء</button>}
 {box.rows.length===0&&!error&&<p>لا توجد تحديثات على مشاريعك بعد.</p>}
 {box.rows.map(r=><button key={r.id} className="mi-item" onClick={()=>{ref.current?.close();openProject(r.projectId)}}><b>{titles[r.type]||'تحديث'} · {r.name}</b><small>{r.createdAt>box.seen?'جديد · ':''}{new Date(r.createdAt).toLocaleDateString('ar-OM',{timeZone:'Asia/Muscat'})}</small></button>)}
 </dialog></>
}
