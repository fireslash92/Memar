// Run with firebase emulators:exec --only firestore --project demo-memar "node tests/case-permissions.mjs".
import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase/app';
import {getFirestore,connectFirestoreEmulator,doc,getDoc,updateDoc} from 'firebase/firestore';
import {createStore} from '../app/core/store.js';
import {randomUUID} from 'node:crypto';
const projectId=process.env.GCLOUD_PROJECT,host=process.env.FIRESTORE_EMULATOR_HOST;
if(!projectId?.startsWith('demo-')||!/^127\.0\.0\.1:\d+$/.test(host||''))throw Error('Local demo Firestore emulator required');
const run=randomUUID(), apps=[];
function actor(role) {
  const uid=role+run,email=uid+'@example.test',app=initializeApp({projectId,apiKey:'emulator',appId:uid},uid);
  apps.push(app);const db=getFirestore(app);
  connectFirestoreEmulator(db,'127.0.0.1',Number(host.split(':')[1]),{mockUserToken:{sub:uid,email,email_verified:true}});
  return {db,store:createStore(db),user:{uid,email,verified:true,displayName:role}};
}
try {
  const engineer=actor('engineer'),contractor=actor('contractor');
  const staff=await fetch('http://'+host+'/v1/projects/'+projectId+'/databases/(default)/documents/staff/'+engineer.user.email,{method:'PATCH',headers:{Authorization:'Bearer owner','content-type':'application/json'},body:JSON.stringify({fields:{role:{stringValue:'engineer'},email:{stringValue:engineer.user.email}}})});
  assert.equal(staff.ok,true);
  const {id}=await engineer.store.create({name:'اختبار',permit:'BR-'+Date.now(),wilaya:'البريمي'},engineer.user);
  await engineer.store.member(id,engineer.user,'engineer',{email:contractor.user.email,role:'contractor'},false);
  const add=(a,role,values,file=null)=>a.store.addEvent(id,a.user,role,{body:'سجل اختبار',...values},file);
  const {id:ref}=await add(engineer,'engineer',{type:'violation',category:'السلامة',remedy:'تصحيح',due:'2030-01-01'});
  const c=doc(contractor.db,'projects',id),s=doc(contractor.db,'projects',id,'events',ref);
  const deny=async p=>assert.rejects(p,e=>e.code==='permission-denied');
  await deny(updateDoc(c,{['cases.'+ref+'.status']:'closed'}));
  await deny(updateDoc(s,{due:'2031-04-01'}));
  await add(engineer,'engineer',{type:'extend',due:'2030-05-01',ref});
  const file={data:'iVBORw0KGgo=',mime:'image/png',name:'دليل.png'};
  const reply=await add(contractor,'contractor',{type:'response',kind:'corrected',ref},file);
  const evidence=await engineer.store.download(id,reply.id,engineer.user,'engineer');
  assert.equal(evidence.mime,file.mime);
  assert.equal(Buffer.from(evidence.bytes).toString('base64'),file.data);
  await add(engineer,'engineer',{type:'approve',ref});
  await add(engineer,'engineer',{type:'close',ref});
  assert.equal((await getDoc(c)).data().cases[ref].status,'closed');
  assert.equal((await getDoc(s)).data().due,'2030-05-01');
  console.log('Verified engineer and contractor case lifecycle, deadline and permission boundaries.');
} finally { await Promise.all(apps.map(deleteApp)); }
