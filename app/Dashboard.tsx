"use client";
import { apiFetch, signOutCurrent } from "./firebase";
import AuthGate from "./Auth";
import { useCallback, useEffect, useRef, useState } from "react";
import { LayoutDashboard,Building2,ClipboardList,TriangleAlert,MapPinned,ChartNoAxesCombined,BookOpen,Menu,Plus,MapPin,ChevronLeft,House,Landmark,CalendarDays,Search,X,ShieldCheck,LogOut,Printer,BriefcaseBusiness,RefreshCw,Compass,UserRound } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Passport from "./Passport";
import Notifications from "./Notifications";
import PermitLookup from "./PermitLookup";
import "./dashboard.css";

type Project = {id:string; name:string;permit:string;wilaya:string;area:string;plot:string;owner:string;contractor:string;consultant:string;stage:string;status:string;lat:number|null;lng:number|null;demo:boolean;role:string;visits:number;issues:number;warnings:number;violations:number;closed:number;overdue:number;updatedAt:string};
type Tab="home"|"projects"|"visits"|"issues"|"map"|"reports"|"help";
const navigation: {id:Tab;name:string;icon:LucideIcon}[]=[
  {id:"home",name:"لوحة المتابعة",icon:LayoutDashboard},{id:"projects",name:"سجل المشاريع",icon:Building2},{id:"visits",name:"الزيارات الميدانية",icon:ClipboardList},{id:"issues",name:"الإنذارات والمخالفات",icon:TriangleAlert},{id:"map",name:"خريطة المشاريع",icon:MapPinned},{id:"reports",name:"التقارير والمؤشرات",icon:ChartNoAxesCombined}
];
const roles:Record<string,string>={engineer:"مهندس البلدية",contractor:"المقاول",consultant:"الاستشاري",owner:"المالك"};
const wilayas=["البريمي","محضة","السنينة"];
const statusNames=["مستوفٍ","قيد المتابعة","يتطلب معالجة"];
const shortDate=(s:string)=>new Intl.DateTimeFormat("ar-OM",{day:"numeric",month:"short",timeZone:"Asia/Muscat"}).format(new Date(s));
const number=(v:number)=>new Intl.NumberFormat("ar-OM").format(v);
function tone(status:string){return status===statusNames[0]?"green":status===statusNames[2]?"red":"amber"}
function Brand(){return <div className="m-brand"><svg aria-hidden="true" viewBox="0 0 56 60" width="49" height="55" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round"><path d="M5 48V26l14-9v23l9 5V10l12-7v35l11-7v15L28 59z"/><path d="m5 35 14 8m9 6 12-8M34 7v35M12 23v21"/></svg><div><b>مِعمار</b><span>M I M A R</span></div></div>}
function Badge({p}:{p:Project}) {return <span className={'m-badge '+tone(p.status)}><i/>{p.status}</span>}
function FormField({label,name,values,onChange,required=false,type="text"}: {label:string;name:string;values:Record<string,string>;onChange:(s:string,v:string)=>void;required?:boolean;type?:string}) {
 return <label>{label}{required?" *":""}<input name={name} required={required} maxLength={160} type={type} value={values[name]||""} onChange={e=>onChange(name,e.target.value)} /></label>
}
function NewProject({done,close}:{done:(id:string)=>void;close:()=>void}){
 const [values,setValues]=useState<Record<string,string>>({wilaya:wilayas[0],stage:"الأعمال التمهيدية",status:statusNames[1]});
 const [demo,setDemo]=useState(false),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=dialog.current;d?.showModal();return()=>d?.close()},[]);
 function change(name:string,value:string){setValues(v=>({...v,[name]:value}))}
 async function submit(e:React.FormEvent){e.preventDefault();setBusy(true);setError("");try{
 const res=await apiFetch("/api/projects",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...values,demo,lat:values.lat?Number(values.lat):null,lng:values.lng?Number(values.lng):null})});
 const data=await res.json() as {id:string;error?:string};if(!res.ok)throw Error(data.error||"تعذّر حفظ المشروع.");done(data.id)
 }catch(e){setError(e instanceof Error?e.message:"تعذّر الاتصال.")}finally{setBusy(false)}}
 return <dialog className="m-modal" ref={dialog} aria-labelledby="m-form-title" onCancel={close}><div className="m-modalhead"><div><small>سجل المشاريع</small><h2 id="m-form-title">إضافة مشروع</h2></div><button type="button" aria-label="إغلاق" onClick={close} className="m-icon"><X/></button></div>
 <PermitLookup onSelect={record=>{setValues(Object.fromEntries(Object.entries(record).map(([k,v])=>[k,String(v)])));setDemo(true)}}/>
 <form onSubmit={submit}><div className="m-fields"><FormField label="اسم المشروع" name="name" values={values} onChange={change} required/><FormField label="رقم إباحة البناء" name="permit" values={values} onChange={change} required/>
 <label>الولاية *<select value={values.wilaya} onChange={e=>change("wilaya",e.target.value)}>{wilayas.map(w=><option key={w}>{w}</option>)}</select></label><FormField label="المنطقة" name="area" values={values} onChange={change}/>
 <FormField label="رقم القطعة" name="plot" values={values} onChange={change}/><FormField label="المالك" name="owner" values={values} onChange={change}/><FormField label="المقاول" name="contractor" values={values} onChange={change}/><FormField label="المكتب الاستشاري" name="consultant" values={values} onChange={change}/>
 <FormField label="المرحلة الإنشائية" name="stage" values={values} onChange={change}/><label>حالة المشروع<select value={values.status} onChange={e=>change("status",e.target.value)}>{statusNames.map(s=><option key={s}>{s}</option>)}</select></label>
 <label>خط العرض<input type="number" step="any" min="-90" max="90" dir="ltr" required={!!values.lng} value={values.lat||""} onChange={e=>change("lat",e.target.value)}/></label><label>خط الطول<input type="number" step="any" min="-180" max="180" dir="ltr" required={!!values.lat} value={values.lng||""} onChange={e=>change("lng",e.target.value)}/></label></div>
 {error&&<p role="alert" className="m-error">{error}</p>}<div className="m-actions"><button disabled={busy} className="m-primary">{busy?"جارٍ الحفظ…":"حفظ المشروع"}</button><button type="button" className="m-secondary" onClick={close}>إلغاء</button></div></form></dialog>
}
function MapView({projects,open}:{projects:Project[];open:(id:string)=>void}){
 const mapped=projects.filter(p=>p.lat!=null&&p.lng!=null);
 const [key,setKey]=useState("");const p=mapped.find(v=>v.id===key)||mapped[0];
 if(!p)return <p className="m-empty">لا توجد مواقع مسجلة للمشاريع المتاحة.</p>;
 const lat=Number(p.lat),lng=Number(p.lng),pad=.024;
 const src="https://www.openstreetmap.org/export/embed.html?"+new URLSearchParams({bbox:[lng-pad,lat-pad,lng+pad,lat+pad].join(","),layer:"mapnik",marker:lat+","+lng});
 return <><div className="m-maplist">{mapped.map(item=><button className={item.id===p.id?"selected":""} key={item.id} onClick={()=>setKey(item.id)}><MapPin size={18}/>{item.name}</button>)}</div><iframe title={"موقع "+p.name} src={src} className="m-mapframe" loading="lazy" referrerPolicy="no-referrer"/><div className="m-mapfooter"><span><b>{p.name}</b> · {p.wilaya} · <bdi>{lat}, {lng}</bdi></span><button className="m-textbtn" onClick={()=>open(p.id)}>جواز المبنى <ChevronLeft size={16}/></button></div></>
}
function Help(){return <div className="m-help">{[
 ["كيف أبحث عن مبنى؟","افتح سجل المشاريع وأدخل رقم إباحة البناء أو اسم المشروع أو المالك. اضغط على اسم المشروع لفتح جواز المبنى الرقمي."],
 ["كيف أسجّل زيارة ميدانية؟","من جواز المبنى افتح نموذج تسجيل زيارة، ثم أكمل قائمة التحقق واكتب الملاحظات والنتيجة واحفظ الزيارة. تظهر هذه الخدمة لمهندس المشروع."],
 ["كيف أشارك مشروعًا مع الأطراف المعنية؟","من جواز المبنى افتح إدارة المشاركة وأدخل بريد المستخدم واختَر دوره. تعرض المنصة السجلات للمستخدمين المخوّلين بحسب صلاحياتهم بعد تسجيل الدخول."],
 ["ما مصدر بيانات الإباحات التجريبية؟","يتيح نموذج إضافة المشروع البحث في سجل إباحات تجريبي. تتميز السجلات التجريبية بعلامة «تجريبي» داخل المنصة."]
 ].map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>}
export default function Dashboard(){return <AuthGate><Workspace/></AuthGate>}
function Workspace(){
 const [projects,setProjects]=useState<Project[]>([]),[user,setUser]=useState({displayName:"",email:""}),[loading,setLoading]=useState(true),[error,setError]=useState(""),[auth,setAuth]=useState(false);
 const [tab,setTab]=useState<Tab>("home"),[id,setId]=useState(""),[mobile,setMobile]=useState(false),[newProject,setNewProject]=useState(false),[query,setQuery]=useState(""),[wilaya,setWilaya]=useState(""),[role,setRole]=useState("");
 const menuButton=useRef<HTMLButtonElement>(null),drawer=useRef<HTMLDialogElement>(null); const [today,setToday]=useState("");
 const load=useCallback(async()=>{try{setError("");const res=await apiFetch("/api/projects",{cache:"no-store"});if(res.status===401){setAuth(true);return}const data=await res.json() as {projects:Project[];user:{email:string;displayName:string};error?:string};if(!res.ok)throw Error(data.error||"تعذّر تحميل المشاريع.");setProjects(data.projects);setUser(data.user);setAuth(false)}catch(e){setError(e instanceof Error?e.message:"تعذّر الاتصال بقاعدة البيانات.")}finally{setLoading(false)}},[]);
 useEffect(()=>{load();function sync(){const url=new URL(location.href);setId(url.searchParams.get("project")||"");const v=url.searchParams.get("view");setTab(v&&(v==="help"||navigation.some(n=>n.id===v))?v as Tab:"home")}sync();setToday(new Intl.DateTimeFormat("ar-OM",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Muscat"}).format(new Date()));window.addEventListener("popstate",sync);return()=>window.removeEventListener("popstate",sync)},[load]);
 useEffect(()=>{if(mobile)drawer.current?.showModal();else drawer.current?.close()},[mobile]);
 function navigate(t:Tab,project=""){const url=new URL(location.href);url.search="";if(t!=="home")url.searchParams.set("view",t);if(project)url.searchParams.set("project",project);history.pushState({},'',url);setTab(t);setId(project);setMobile(false);window.scrollTo(0,0)}
 function open(p:string){navigate(tab,p)}
 const filtered=projects.filter(p=>(!role||p.role===role)&&(!wilaya||p.wilaya===wilaya)&&(!query||[p.name,p.permit,p.plot,p.area,p.owner,p.contractor,p.consultant,p.wilaya].some(s=>s?.toLowerCase().includes(query.trim().toLowerCase()))));
 const sum=(field:"visits"|"issues"|"closed"|"overdue")=>projects.reduce((a,p)=>a+(Number(p[field])||0),0);
 const needs=projects.filter(p=>p.issues>0||p.status===statusNames[2]).sort((a,b)=>b.issues-a.issues);
 const tiles=[{label:"إجمالي المشاريع",value:projects.length,icon:Building2,tone:"leaf",tab:"projects"},{label:"الزيارات الميدانية",value:sum("visits"),icon:ClipboardList,tone:"blue",tab:"visits"},{label:"الإجراءات المفتوحة",value:sum("issues"),icon:TriangleAlert,tone:"gold",tab:"issues"},{label:"المشاريع المستوفية",value:projects.filter(p=>p.status===statusNames[0]).length,icon:ShieldCheck,tone:"teal",tab:"reports"}] as const;
 const list=tab==="home"?projects.slice(0,5):filtered.filter(p=>tab==="issues"?p.issues>0:tab==="visits"?p.visits>0:true);
 const title=id?"جواز المبنى الرقمي":tab==="help"?"دليل الاستخدام":navigation.find(n=>n.id===tab)?.name||"لوحة المتابعة";
 function sidebar(){return <><div className="m-brandblock"><Brand/><span className="m-brandcaption">منصة الرقابة الإنشائية</span></div><nav aria-label="التنقل الرئيسي"><p className="m-navlabel">مساحة العمل</p>{navigation.map(({id:t,name,icon:Icon})=><button key={t} aria-current={tab===t?"page":undefined} onClick={()=>navigate(t)}><Icon/>{name}</button>)}<hr/><button onClick={()=>navigate("help")} aria-current={tab==="help"?"page":undefined}><BookOpen/>دليل الاستخدام</button></nav><div className="m-asidefoot"><div className="m-location"><Landmark/><div><b>محافظة البريمي</b><small>سلطنة عُمان</small></div></div></div></>}
 function filters(){return <div className="m-filters"><label className="m-search"><Search size={18}/><input aria-label="البحث في المشاريع" value={query} onChange={e=>setQuery(e.target.value)} placeholder="ابحث بالاسم أو رقم الإباحة…"/></label><label><span className="m-sr">الولاية</span><select value={wilaya} onChange={e=>setWilaya(e.target.value)}><option value="">كل الولايات</option>{wilayas.map(w=><option key={w}>{w}</option>)}</select></label><label><span className="m-sr">صلاحية المشروع</span><select value={role} onChange={e=>setRole(e.target.value)}><option value="">كل البوابات</option>{Object.entries(roles).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label></div>}
 function projectTable(){return <div className="m-card m-register"><div className="m-cardhead"><h2>{tab==="home"?"أحدث المشاريع":title}</h2>{tab==="home"&&<button className="m-textbtn" onClick={()=>navigate("projects")}>عرض السجل <ChevronLeft size={16}/></button>}</div>{tab!=="home"&&filters()}{list.length?<div className="m-tablewrap"><table><thead><tr><th>المشروع</th><th>الولاية</th><th>{tab==="visits"?"عدد الزيارات":tab==="issues"?"إجراءات مفتوحة":"حالة المشروع"}</th><th className="m-last">آخر تحديث</th></tr></thead><tbody>{list.map((p,i)=>{const Icon=[Building2,BriefcaseBusiness,House][i%3];return <tr key={p.id}><td><button className="m-projectbtn" onClick={()=>open(p.id)}><span className={'m-projecticon tint'+i%3}><Icon/></span><span><b>{p.name}</b><small><bdi>{p.permit}</bdi>{p.demo&&<em>تجريبي</em>}</small></span></button></td><td>{p.wilaya}</td><td>{tab==="visits"?number(p.visits):tab==="issues"?number(p.issues):<Badge p={p}/>}</td><td className="m-last">{p.updatedAt?shortDate(p.updatedAt):"—"}</td></tr>})}</tbody></table></div>:<p className="m-empty">{loading?"جارٍ تحميل السجل…":tab==="issues"?"لا توجد إجراءات مفتوحة ضمن النتائج.":tab==="visits"?"لا توجد زيارات مسجلة ضمن النتائج.":"لا توجد مشاريع مطابقة."}</p>}</div>}
 const stats=<div className="m-tiles">{tiles.map(t=><button className={'m-tile '+t.tone} key={t.label} onClick={()=>navigate(t.tab)}><div><span>{t.label}</span><b>{loading?"…":number(t.value)}</b></div><i><t.icon size={23}/></i></button>)}</div>;
 return <div dir="rtl" className="m-shell"><a className="m-skip" href="#m-main">تخطَّ إلى المحتوى</a><aside className="m-aside">{sidebar()}</aside>
 <dialog className="m-drawer" ref={drawer} onCancel={()=>setMobile(false)} onClose={()=>{setMobile(false);menuButton.current?.focus()}}><button className="m-drawerclose m-icon" aria-label="إغلاق القائمة" onClick={()=>setMobile(false)}><X/></button>{sidebar()}</dialog>
 <div className="m-work"><header className="m-top"><div className="m-crumb"><button className="m-icon m-hamb" ref={menuButton} aria-label="فتح القائمة" onClick={()=>setMobile(true)}><Menu/></button><span>مساحة العمل</span><ChevronLeft size={15}/><strong>{title}</strong></div><div className="m-account">{user.email&&<Notifications openProject={open}/>}<span className="m-avatar"><UserRound size={18}/></span><span className="m-accountname">{user.displayName||"حساب المستخدم"}</span>{user.email&&<button className="m-exit" title="تسجيل الخروج" aria-label="تسجيل الخروج" onClick={()=>void signOutCurrent().catch(()=>setError("تعذّر إنهاء الجلسة. أعد المحاولة."))}><LogOut size={17}/></button>}</div></header>
 <main className="m-main" id="m-main" tabIndex={-1}>
 {error&&<div role="alert" className="m-error">{error} <button onClick={load}><RefreshCw size={15}/> إعادة المحاولة</button></div>}
 {auth?<section className="m-card m-login"><Brand/><h1>تسجيل الدخول إلى مِعمار</h1><p>سجّل الدخول للوصول إلى مشاريعك ومتابعة سجل المبنى.</p><button className="m-primary" onClick={()=>void signOutCurrent().catch(()=>setError("تعذّر إنهاء الجلسة. أعد المحاولة."))}>إعادة تسجيل الدخول</button></section>:id?<Passport id={id} onBack={()=>navigate(tab)} onChange={load}/>:<>
 {tab==="home"?<><section className="m-hero"><div className="m-herocopy"><span className="m-herokicker"><span/>محافظة البريمي</span><h1>لوحة المتابعة الإنشائية</h1><p>تابع مشاريع البناء والزيارات الميدانية والإجراءات الفنية في مكان واحد.</p><button className="m-herobtn" onClick={()=>setNewProject(true)}><Plus size={18}/>إضافة مشروع</button></div></section>
 <div className="m-sectionhead"><h2>نظرة عامة</h2><span className="m-date"><CalendarDays size={16}/>{today}</span></div>{stats}
 <div className="m-homegrid">{projectTable()}<section className="m-card m-priority"><div className="m-cardhead"><h2>أولوية المتابعة</h2><Compass className="m-headingicon" size={21}/></div>{needs.length?needs.slice(0,3).map(p=><button className="m-priorityitem" key={p.id} onClick={()=>open(p.id)}><span className="m-warningicon"><TriangleAlert size={18}/></span><span><b>{p.name}</b><small>{number(p.issues)} إجراءات مفتوحة · {p.wilaya}</small></span><ChevronLeft size={16}/></button>):<p className="m-empty">{loading?"جارٍ التحميل…":"لا توجد مشاريع تتطلب متابعة حاليًا."}</p>}<button className="m-textbtn m-prioritylink" onClick={()=>navigate("issues")}>سجل الإنذارات والمخالفات <ChevronLeft size={16}/></button></section></div>
 </>:<><div className="m-pagehead"><div><small>مساحة العمل / مِعمار</small><h1>{title}</h1></div>{tab==="projects"&&<button className="m-primary" onClick={()=>setNewProject(true)}><Plus size={18}/>إضافة مشروع</button>}{tab==="reports"&&<button className="m-secondary" onClick={()=>window.print()}><Printer size={18}/>طباعة التقرير</button>}</div>
 {["projects","visits","issues"].includes(tab)?projectTable():tab==="map"?<section className="m-card m-pad"><MapView projects={projects} open={open}/></section>:tab==="reports"?<>{stats}<section className="m-card m-pad"><h2>حالة المشاريع حسب الولاية</h2>{wilayas.map(w=>{const items=projects.filter(p=>p.wilaya===w);return <div className="m-reportrow" key={w}><span>{w}</span><progress max={Math.max(projects.length,1)} value={items.length} aria-label={"عدد المشاريع في "+w}/><b>{number(items.length)}</b></div>})}<p>الإجراءات المغلقة: {number(sum("closed"))} · المتأخرة: {number(sum("overdue"))}</p></section></>:<section className="m-card m-pad"><Help/></section>}</>}
 </>}</main><footer className="m-footer"><span>مِعمار · الرقابة الإنشائية</span><span>محافظة البريمي</span></footer></div>
 {newProject&&<NewProject close={()=>setNewProject(false)} done={pid=>{setNewProject(false);void load();open(pid)}}/>}</div>
}
