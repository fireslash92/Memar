import { createHash, randomUUID } from 'node:crypto';

export class Problem extends Error {
  constructor(status,message){super(message);this.status=status;}
}
export const key=(...parts)=>createHash('sha256').update(JSON.stringify(parts)).digest('hex');
export const now=()=>new Date().toISOString();
export const actions={
  engineer:['visit','violation','warning','approve','reject','message'],
  contractor:['correction','message'],consultant:['report','message'],owner:['message']
};
export const wilayas=['البريمي','محضة','السنينة'];
export const blankMetrics=()=>({visits:0,issues:0,warnings:0,violations:0,closed:0});
export function textField(data,key,max,required=false){
  const v=data[key];if(v!=null&&typeof v!=='string')throw new Problem(400,'قيمة الحقل غير صالحة.');
  const s=typeof v==='string'?v.trim():'';
  if(s.length>max||(required&&!s))throw new Problem(400,'راجع الحقول المطلوبة وطول النص.');
  return s;
}
export function projectInput(data){
  const mandatory=k=>textField(data,k,150,true),wilaya=mandatory('wilaya');
  if(!wilayas.includes(wilaya))throw new Problem(400,'اختر ولاية من محافظة البريمي.');
  const coord=(k,max)=>{
    if(data[k]==null||data[k]==='')return null;
    const n=Number(data[k]);if(!Number.isFinite(n)||Math.abs(n)>max)throw new Problem(400,'إحداثيات الموقع غير صالحة.');return n;
  };
  const lat=coord('lat',90),lng=coord('lng',180);
  if((lat===null)!==(lng===null))throw new Problem(400,'أدخل إحداثيي الموقع معًا.');
  const permit=mandatory('permit').toUpperCase();
  return {name:mandatory('name'),permit,wilaya,lat,lng,demo:permit.startsWith('DEMO-'),
    ...Object.fromEntries(['plot','area','owner','contractor','consultant'].map(k=>[k,textField(data,k,150)])),
    status:textField(data,'status',80)||'قيد المتابعة',stage:textField(data,'stage',80)||'بدء الإنشاء'};
}
export function roleOf(p,u){
  if(!p)return null;
  if(p.creator===u.uid)return p.demo?p.demoRole:'engineer';
  return u.verified?p.members[key(u.email)]?.role||null:null;
}
export function checkRole(p,u,allowed){
  const role=roleOf(p,u);if(!role)throw new Problem(404,'لم يُعثر على المشروع ضمن صلاحيات حسابك.');
  if(allowed&&!allowed.includes(role))throw new Problem(403,'هذا الإجراء خارج صلاحياتك في المشروع.');return role;
}
export function view(p,u,overdue){
  const {creator,members,recipients,demoRole,...visible}=p;
  return {...visible,status:p.issues>0?'يتطلب معالجة':p.status,role:checkRole(p,u),canSimulate:p.demo&&creator===u.uid,overdue};
}
export function newProject(input,u,id,updatedAt=now()){
  return {...input,id,updatedAt,creator:u.uid,members:{},recipients:[],demoRole:'engineer',...blankMetrics()};
}
export function eventInput(data,u){
  let due=textField(data,'due',10)||null;
  if(due&&(!/^\d{4}-\d\d-\d\d$/.test(due)||!Number.isFinite(Date.parse(due))||new Date(due).toISOString().slice(0,10)!==due))throw new Problem(400,'تاريخ المعالجة غير صالح.');
  const type=textField(data,'type',20,true);
  return {id:randomUUID(),type,body:textField(data,'body',8000,true),due,ref:textField(data,'ref',100)||null,
    author:u.displayName,createdAt:now(),status:['violation','warning'].includes(type)?'open':null,attachment:null,mime:null};
}
export function transition(project,event,related,user){
  const role=checkRole(project,user);
  if(!actions[role].includes(event.type))throw new Problem(403,'هذا الإجراء خارج صلاحياتك في المشروع.');
  const patch={updatedAt:event.createdAt},type=event.type;
  if(type==='visit')patch.visits=project.visits+1;
  if(type==='violation'||type==='warning'){
    const kind=type==='violation'?'violations':'warnings';patch[kind]=project[kind]+1;patch.issues=project.issues+1;
  }
  let next=null;
  if(['correction','approve','reject'].includes(type)){
    const expected=type==='correction'?'open':'pending';
    if(!related||!['violation','warning'].includes(related.type)||related.status!==expected)throw new Problem(409,'تغيّرت حالة الإجراء. حدّث السجل وحاول مجددًا.');
    next=type==='correction'?'pending':type==='approve'?'closed':'open';
    if(next==='closed'){patch.issues=project.issues-1;patch.closed=project.closed+1;}
  }
  return {patch,next};
}
export function uploadedFile(bytes,filename){
  let mime,ext;
  if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255){mime='image/jpeg';ext='jpg';}
  else if([137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n)){mime='image/png';ext='png';}
  else if(bytes.subarray(0,5).toString()==='%PDF-'){mime='application/pdf';ext='pdf';}
  else throw new Problem(400,'المرفق يجب أن يكون صورة JPG أو PNG أو ملف PDF.');
  return {mime,name:(filename.replace(/\.[^.]+$/,'').replace(/[^\p{L}\p{N} _-]/gu,'').trim().slice(0,85)||'مرفق')+'.'+ext};
}
export const permits=[
 {permit:'DEMO-3101',name:'مبنى سكني بالخضراء',wilaya:'البريمي',area:'الخضراء',plot:'١١٤',lat:24.248,lng:55.8},
 {permit:'DEMO-3102',name:'مجلس أهلي بمحضة',wilaya:'محضة',area:'مركز الولاية',plot:'٢١٦',lat:24.398,lng:55.974},
 {permit:'DEMO-3103',name:'وحدة سكنية بالسنينة',wilaya:'السنينة',area:'مركز الولاية',plot:'٣١٥',lat:23.648,lng:55.914}
].map((r,i)=>({...r,owner:'مالك تجريبي '+(i+1),contractor:'مقاول تجريبي '+(i+1),consultant:'مكتب استشاري تجريبي '+(i+1),stage:'الأساسات',status:'قيد الإنشاء',demo:true}));
