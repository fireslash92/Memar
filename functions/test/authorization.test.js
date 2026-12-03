import test from 'node:test';
import assert from 'node:assert/strict';
import {transition,roleOf,key,view,uploadedFile,projectInput} from '../model.js';
const owner={uid:'u1',email:'engineer@example.org',verified:true};
const builder={uid:'u2',email:'builder@example.org',verified:true};
const p={creator:owner.uid,demo:false,members:{[key(builder.email)]:{role:'contractor',email:builder.email}},recipients:[builder.email],issues:1,closed:0,status:'قيد المتابعة'};
test('only verified invited identities inherit a participant role',()=>{
  assert.equal(roleOf(p,builder),'contractor');
  assert.equal(roleOf(p,{...builder,verified:false}),null);
  assert.equal(roleOf(p,{...builder,email:'someone@example.org'}),null);
  assert.equal(roleOf({...p,demoRole:'owner'},owner),'engineer');
  assert.equal(roleOf({...p,demo:true,demoRole:'owner'},owner),'owner');
});
test('a contractor can submit exactly one correction for an open issue and cannot approve it',()=>{
  assert.equal(transition(p,{type:'correction'},{type:'violation',status:'open'},builder).next,'pending');
  assert.throws(()=>transition(p,{type:'correction'},{type:'violation',status:'pending'},builder));
  assert.throws(()=>transition(p,{type:'approve'},{type:'violation',status:'pending'},builder));
  assert.equal(transition(p,{type:'approve'},{type:'violation',status:'pending'},owner).patch.issues,0);
});
test('project responses conceal unrelated member identities and preserve manual status',()=>{
  const actual=view({...p,issues:0,status:'يتطلب معالجة'},builder,0);
  assert.equal(actual.status,'يتطلب معالجة');
  for(const k of ['creator','recipients','members','demoRole'])assert.equal(k in actual,false);
});
test('parse location pairs and attachment content before persisting',()=>{
  assert.throws(()=>projectInput({permit:'01',name:'مشروع',wilaya:'محضة',lat:25}));
  assert.throws(()=>uploadedFile(Buffer.from('<html>'),'report.pdf'));
  assert.equal(uploadedFile(Buffer.from('%PDF-1.4'),'report.pdf').mime,'application/pdf');
});
