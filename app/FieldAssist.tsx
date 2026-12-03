'use client';
import {useState,useEffect,useRef} from 'react';
interface Speech {
 lang:string;
 onresult:((e:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void)|null;
 onerror:(()=>void)|null;onend:(()=>void)|null;
 start:()=>void;abort:()=>void;
}
type VoiceWindow=Window & {SpeechRecognition?:new()=>Speech;webkitSpeechRecognition?:new()=>Speech};
export default function FieldAssist({body,onText}:{body:string;onText:(s:string)=>void}){
 const [canSpeak,setCanSpeak]=useState(false),[listening,setListening]=useState(false),[alert,setAlert]=useState('');
 const speech=useRef<Speech|null>(null);
 useEffect(()=>{const w=window as VoiceWindow;setCanSpeak(!!(w.SpeechRecognition||w.webkitSpeechRecognition));return ()=>speech.current?.abort()},[]);
 const suggest=/شقوق|تشققات|تصدع|هبوط|تسليح/.test(body)?'ملاحظة إنشائية':/سياج|حاجز|خوذة|سلامة/.test(body)?'سلامة الموقع':/مخطط|إباحة|ترخيص/.test(body)?'المخططات والتراخيص':'';
 function dictate(){if(listening){speech.current?.abort();return}const w=window as VoiceWindow,C=w.SpeechRecognition||w.webkitSpeechRecognition;if(!C)return;
 const s=new C();speech.current=s;s.lang='ar-OM';s.onresult=e=>onText([body,e.results[0][0].transcript].filter(Boolean).join(' '));s.onend=()=>setListening(false);s.onerror=()=>{setListening(false);setAlert('تعذّر الإملاء. تحقّق من إذن الميكروفون أو اكتب الملاحظة.')};
 try{s.start();setListening(true);setAlert('')}catch{setAlert('تعذّر تشغيل الميكروفون.')} }
 return <div>{canSpeak&&<button type="button" onClick={dictate} aria-pressed={listening}>{listening?'إنهاء الإملاء':'إملاء الملاحظة صوتيًا'}</button>}
 <span role="status">{alert|| (suggest?'تصنيف مقترح بحسب كلمات الملاحظة: '+suggest:'')}</span></div>;
}
