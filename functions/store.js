import {key,now,actions,checkRole,view,projectInput,newProject,eventInput,transition,permits,Problem,textField} from './model.js';

export function createStore(db,getBucket){
  const col=db.collection('projects'),account=u=>db.collection('accounts').doc(u.uid);
  const record=(id)=>{if(!/^[A-Za-z0-9_-]{1,160}$/.test(id))throw new Problem(404,'السجل غير متاح.');return col.doc(id);};
  async function seed(u){
    const a=account(u);
    await db.runTransaction(async tx=>{
      if((await tx.get(a)).data()?.seeded)return;
      const stamp=Date.now(),ago=n=>new Date(stamp-n*86400000).toISOString();
      const rows=[
        ['مجمّع الخضراء السكني','BR-2026-101','الهيكل الإنشائي','قيد المتابعة'],
        ['مبنى المكاتب في محضة','MH-2026-102','التشطيبات','مستوفٍ'],
        ['منزل السنينة','SN-2026-103','الأساسات','قيد المتابعة']
      ];
      rows.forEach(([name,permit,stage,status],i)=>{
        const id=key(u.uid,'project',permit),p=record(id),t=ago(i+1);
        const project=newProject({...permits[i],name,permit,stage,status,demo:true},u,id,t);
        tx.create(p,{...project,visits:1,issues:i===0?1:0,violations:i===0?1:0});
        const sample=(type,body,date,fields={})=>{
          const ev={...eventInput({type,body},{displayName:'مهندس البلدية · بيانات تجريبية'}),createdAt:date,...fields};
          tx.create(p.collection('events').doc(ev.id),ev);
        };
        sample('visit',['معاينة مرحلة صب الأعمدة ومراجعة المخططات المعتمدة.','استُكملت معاينة التشطيبات وفق قائمة التحقق.','زيارة بدء الأعمال ومراجعة مستندات الموقع.'][i],i===0?ago(4):t);
        if(i===0)sample('violation','يلزم استكمال سياج الحماية حول حدود الموقع وتوثيق المعالجة.',t,{due:ago(-5).slice(0,10)});
      });
      tx.set(a,{seeded:true},{merge:true});
    });
  }
  async function getProjects(u){
    const queries=[col.where('creator','==',u.uid).get()];
    if(u.verified)queries.push(col.where('recipients','array-contains',u.email).get());
    const matches=new Map();
    for(const snap of await Promise.all(queries))for(const doc of snap.docs)matches.set(doc.id,doc.data());
    return [...matches.values()].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
  }
  async function show(p,u){
    let overdue=0;
    if(p.issues>0){
      const day=new Date(Date.now()+4*3600000).toISOString().slice(0,10);
      const active=await record(p.id).collection('events').where('status','in',['open','pending']).select('due').get();
      overdue=active.docs.filter(d=>d.get('due')&&d.get('due')<day).length;
    }
    return view(p,u,overdue);
  }
  async function list(u){
    await seed(u);
    return {user:{email:u.email,displayName:u.displayName},projects:await Promise.all((await getProjects(u)).map(p=>show(p,u)))};
  }
  async function create(data,u){
    await seed(u);
    const input=projectInput(data),id=key(u.uid,'project',input.permit),p=record(id);
    await db.runTransaction(async tx=>{
      if((await tx.get(p)).exists)throw new Problem(409,'هذا الرقم مسجّل بالفعل ضمن مشاريعك.');
      tx.create(p,newProject(input,u,id));
    });
    return {id};
  }
  async function read(id,u){
    const p=record(id),project=(await p.get()).data(),role=checkRole(project,u);
    const result=await p.collection('events').orderBy('createdAt','desc').get();
    return {project:await show(project,u),events:result.docs.map(d=>d.data()),members:role==='engineer'?Object.values(project.members):[]};
  }
  async function member(id,u,data,remove){
    if(!u.verified)throw new Problem(403,'أكّد بريدك الإلكتروني قبل المشاركة.');
    const email=textField(data,'email',254,true).toLowerCase(),role=remove?'':textField(data,'role',20,true);
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)||email===u.email)throw new Problem(400,'أدخل بريد المشارك الصحيح.');
    if(!remove&&!['contractor','owner','consultant'].includes(role))throw new Problem(400,'اختر صلاحية صالحة للمشارك.');
    const p=record(id);await db.runTransaction(async tx=>{
      const project=(await tx.get(p)).data();checkRole(project,u,['engineer']);
      const members={...project.members};
      if(remove)delete members[key(email)];
      else {members[key(email)]={email,role};if(Object.keys(members).length>100)throw new Problem(400,'بلغ المشروع حد مئة مشارك.');}
      tx.update(p,{members,recipients:Object.values(members).map(m=>m.email)});
    });return {ok:true};
  }
  async function changeRole(id,u,data){
    const p=record(id),role=textField(data,'role',20,true);
    if(!['engineer','contractor','consultant','owner'].includes(role))throw new Problem(400,'اختر دورًا صحيحًا.');
    await db.runTransaction(async tx=>{
      const project=(await tx.get(p)).data();
      if(!project?.demo||project.creator!==u.uid)throw new Problem(404,'تبديل الدور متاح في مشروعك التجريبي فقط.');
      tx.update(p,{demoRole:role});
    });return {ok:true};
  }
  async function addEvent(id,u,values,upload){
    const p=record(id),event=eventInput(values,u),e=p.collection('events').doc(event.id);
    const linked=['correction','approve','reject'].includes(event.type);
    if(linked&&!/^[a-z0-9-]{1,120}$/i.test(event.ref||''))throw new Problem(400,'اختر الإنذار أو المخالفة المرتبطة.');
    const related=linked?p.collection('events').doc(event.ref):null;
    if(!linked)event.ref=null;
    const file=upload?getBucket().file('attachments/'+id+'/'+event.id):null;
    if(upload){
      // Check access before storing bytes, then check again in the event transaction.
      const initial=(await p.get()).data();const role=checkRole(initial,u);
      if(!actions[role].includes(event.type))throw new Problem(403,'تعذّر رفع المرفق بهذه الصلاحية.');
      event.mime=upload.mime;event.attachment=upload.name;
      await file.save(upload.bytes,{resumable:false,metadata:{contentType:upload.mime,cacheControl:'private, no-store'}});
    }
    try{
      await db.runTransaction(async tx=>{
        const project=(await tx.get(p)).data();checkRole(project,u);
        const issue=related?(await tx.get(related)).data():null;
        event.createdAt=now();
        const {patch,next}=transition(project,event,issue,u);
        tx.create(e,event);tx.update(p,patch);if(next)tx.update(related,{status:next});
      });
    }catch(error){
      if(file){
        // A transport error may arrive after Firestore has committed. Keep the file if the event exists.
        try{if(!(await e.get()).exists)await file.delete({ignoreNotFound:true});}catch(cleanup){console.warn('Attachment cleanup deferred',cleanup.code);}
      }
      throw error;
    }
    return {id:event.id};
  }
  async function download(id,eventId,u){
    const p=record(id);checkRole((await p.get()).data(),u);
    if(!/^[a-z0-9-]{1,120}$/i.test(eventId))throw new Problem(404,'لم يُعثر على المرفق.');
    const e=(await p.collection('events').doc(eventId).get()).data();
    if(!e?.attachment)throw new Problem(404,'لم يُعثر على المرفق.');
    const file=getBucket().file('attachments/'+id+'/'+eventId);
    const [bytes]=await file.download();return {bytes,name:e.attachment,mime:e.mime};
  }
  async function inbox(u){
    const stamp=now(),projects=await getProjects(u);
    const [lists,a]=await Promise.all([Promise.all(projects.map(async p=>{
      const snapshot=await record(p.id).collection('events').where('createdAt','<=',stamp).orderBy('createdAt','desc').limit(25).get();
      return snapshot.docs.map(d=>({id:d.id,projectId:p.id,name:p.name,type:d.get('type'),createdAt:d.get('createdAt')}));
    })),account(u).get()]);
    return {stamp,seen:a.data()?.seen||'',rows:lists.flat().sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||b.id.localeCompare(a.id)).slice(0,25)};
  }
  async function mark(u,{stamp}){
    if(typeof stamp!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(stamp)||stamp>now())throw new Problem(400,'وقت القراءة غير صالح.');
    const a=account(u);
    await db.runTransaction(async tx=>{const old=(await tx.get(a)).data()?.seen||'';if(stamp>old)tx.set(a,{seen:stamp},{merge:true});});return {ok:true};
  }
  async function permit(number){
    const match=permits.find(p=>p.permit===String(number||'').trim().toUpperCase());
    if(!match)throw new Problem(404,'لم نجد هذه الإباحة في السجل التجريبي.');
    const doc=db.collection('simulatedPermits').doc(match.permit);
    return db.runTransaction(async tx=>{const data=(await tx.get(doc)).data();if(data)return data;tx.create(doc,match);return match;});
  }
  return {list,create,read,member,changeRole,addEvent,download,inbox,mark,permit};
}
