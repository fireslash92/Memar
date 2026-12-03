'use client';
import { apiFetch } from "./firebase";
import {useState} from 'react';
type Permit={permit:string;name:string;wilaya:string;area:string;plot:string;owner:string;contractor:string;consultant:string;stage:string;status:string;lat:number;lng:number;demo:true};
export default function PermitLookup({onSelect}:{onSelect:(p:Permit)=>void}){
 const [permit,setPermit]=useState('DEMO-3101'),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 async function lookup(){
   setBusy(true);setMessage('');
   try{const response=await apiFetch('/api/permits?permit='+encodeURIComponent(permit));if(!response.ok){const failure=await response.json() as {error?:string};throw new Error(failure.error||'تعذّر استيراد الإباحة.')}
   const data=await response.json() as Permit;onSelect(data);setMessage('استُرجعت بيانات الإباحة. راجعها قبل حفظ المشروع.');}
   catch(e){setMessage(e instanceof Error?e.message:'تعذّر الاتصال بسجل الإباحات.');}finally{setBusy(false);}
 }
 return <details className="permit-lookup" style={{border:'1px solid #b8cbc5',background:'#f0f6f3',borderRadius:12,padding:'12px 16px',marginBlock:'10px 16px'}}>
 <summary style={{cursor:'pointer',fontWeight:700}}>استيراد إباحة من السجل التجريبي</summary>
 <label style={{display:'block',marginBlock:8}}>الإباحة التجريبية <select value={permit} onChange={e=>setPermit(e.target.value)}>
 {['DEMO-3101','DEMO-3102','DEMO-3103'].map((p,i)=><option key={p} value={p}>{p} · {['البريمي','محضة','السنينة'][i]}</option>)}</select></label>
 <button type="button" disabled={busy} onClick={lookup}>{busy?'جارٍ الاستيراد…':'تعبئة بيانات المشروع'}</button><span role="status">{message}</span>
 </details>;
}
