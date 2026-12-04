// Browser data layer for Memar on the Firebase free plan (Spark): Firestore and Authentication only.
// Every write here is also checked by firestore.rules, which is the real security boundary.
import {
  collection, doc, documentId, FieldPath, getDoc, getDocs, limit, orderBy, query, runTransaction, where, writeBatch
} from 'firebase/firestore';
import {
  key, now, omanDay, roles, actions, checkRole, roleOf, view, publicView, projectInput, newProject, eventInput, transition,
  audience, permits, registryExtras, Problem, wilayas, textField, caseList, finished, isOverdue, priority, compliance, projectStatus, linkedTypes, uploadedFile
} from './model.js';

const DAY = 86400000;
const titles = {
  visit: 'زيارة ميدانية', note: 'ملاحظة فنية', alert: 'تنبيه', warning: 'إنذار فني', violation: 'مخالفة فنية', stop: 'توصية بإيقاف الأعمال',
  followup: 'طلب زيارة متابعة', approve: 'اعتماد المعالجة', reject: 'رفض المعالجة', request_info: 'طلب مستندات أو توضيحات',
  verify_visit: 'جدولة زيارة تحقق', close: 'إغلاق المخالفة', escalate: 'تصعيد الإجراء', extend: 'تمديد مهلة المعالجة',
  response: 'رد المقاول', report: 'تقرير استشاري', stage: 'تحديث المرحلة الإنشائية', inquiry: 'استفسار المالك', rating: 'تقييم الخدمة', message: 'رسالة'
};
function template(e, p) {
  const ref = e.refNo || (e.ref && p.cases?.[e.ref]?.refNo) || '';
  return [titles[e.type] || 'تحديث', ref && 'الرقم المرجعي ' + ref, 'إباحة رقم ' + p.permit].filter(Boolean).join(' · ');
}
// Owner inquiries, ratings and the replies to them live in a separate subcollection that only
// the owner and the municipality may read (enforced in firestore.rules).
const isPrivate = (e, related) => e.type === 'inquiry' || e.type === 'rating' || related?.type === 'inquiry';
// Firestore documents are limited to 1 MiB; attachments are stored inline after compression.
const MAX_FILE = 700 * 1024;

export function createStore(db) {
  const projectRef = id => { if (!/^[A-Za-z0-9_-]{1,160}$/.test(id || '')) throw new Problem(404, 'السجل غير متاح.'); return doc(db, 'projects', id); };
  const sub = (id, name) => collection(db, 'projects', id, name);
  const inbox = email => collection(db, 'inbox', email, 'items');
  const staffRef = email => doc(db, 'staff', email);
  const audit = (tx, id, entry) => tx.set(doc(sub(id, 'audit')), entry);
  const update = (tx, ref, patch) => {
    const args = Object.entries(patch).flatMap(([k, v]) => [new FieldPath(...k.split('.')), v]);
    if (args.length) tx.update(ref, ...args);
  };
  const cardOf = p => ({ ...publicView(p), updatedAt: now() });

  async function access(u) {
    let s = null;
    if (u.verified) { try { s = (await getDoc(staffRef(u.email))).data() || null; } catch { s = null; } }
    const admin = s?.role === 'admin';
    return { ...u, admin, staff: admin ? 'admin' : s?.role === 'engineer' ? 'engineer' : null };
  }

  // ---- Demo data: six projects in different states, built through the same rules as real records ----
  function applyPatch(obj, patch) {
    for (const [k, v] of Object.entries(patch)) {
      const parts = k.split('.'); let o = obj;
      for (const part of parts.slice(0, -1)) o = o[part] ??= {};
      o[parts.at(-1)] = v;
    }
  }
  // /me and /projects load in parallel on sign-in; both must wait for the same demo seeding.
  const seeding = new Map();
  function seed(u) {
    if (!seeding.has(u.uid)) seeding.set(u.uid, seedOnce(u).catch(e => { seeding.delete(u.uid); throw e; }));
    return seeding.get(u.uid);
  }
  async function seedOnce(u) {
    const a = doc(db, 'accounts', u.uid), account = (await getDoc(a)).data();
    if (account?.seeded) { if (!account.registry) await upgradeDemos(u, a); return; }
    const stamp = Date.now(), ago = n => new Date(stamp - n * DAY).toISOString(), day = n => omanDay(stamp + n * DAY);
    const actors = { engineer: 'مهندس البلدية · بيانات تجريبية', contractor: 'المقاول · بيانات تجريبية', consultant: 'الاستشاري · بيانات تجريبية', owner: 'المالك · بيانات تجريبية' };
    const scripts = [
      [['engineer', 40, { type: 'visit', visitKind: 'زيارة دورية', stage: 'الأساسات', result: 'مستوفٍ للاشتراطات', body: 'معاينة صب القواعد ومراجعة المخططات المعتمدة.' }],
       ['engineer', 30, { type: 'warning', category: 'سلامة الموقع', severity: 'منخفضة', remedy: 'تركيب لوحات إرشادية عند مدخل الموقع.', due: day(-25), body: 'غياب اللوحات الإرشادية عند المدخل.' }],
       ['contractor', 28, { type: 'response', kind: 'corrected', refTo: 1, body: 'رُكّبت اللوحات الإرشادية ومرفقة صور الموقع.' }],
       ['engineer', 27, { type: 'approve', refTo: 1, body: 'اعتُمدت المعالجة بعد مراجعة الصور.' }],
       ['engineer', 26, { type: 'close', refTo: 1, body: 'أُغلق الإنذار.' }],
       ['engineer', 12, { type: 'visit', visitKind: 'زيارة متابعة', stage: 'الهيكل الإنشائي', result: 'يتطلب إجراءً تصحيحيًا', body: 'معاينة مرحلة صب الأعمدة. السياج غير مكتمل في الجهة الشرقية.' }],
       ['engineer', 12, { type: 'violation', category: 'سلامة الموقع', classification: 'اشتراطات السلامة', article: 'اشتراط تسوير مواقع البناء', severity: 'مرتفعة', remedy: 'استكمال سياج الحماية حول حدود الموقع وتوثيق المعالجة بالصور.', due: day(-3), body: 'سياج الحماية غير مكتمل في الجهة الشرقية من الموقع.' }],
       ['contractor', 10, { type: 'response', kind: 'seen', refTo: 6, body: 'تم الاطلاع على المخالفة.' }]],
      [['engineer', 60, { type: 'visit', visitKind: 'زيارة دورية', stage: 'الأعمال المعمارية', result: 'مستوفٍ للاشتراطات', body: 'استُكملت معاينة الأعمال المعمارية وفق قائمة التحقق.' }],
       ['engineer', 55, { type: 'note', category: 'المخططات', severity: 'منخفضة', body: 'يلزم تحديث نسخة المخطط المعماري في الموقع.' }],
       ['contractor', 52, { type: 'response', kind: 'corrected', refTo: 1, body: 'حُدّثت نسخة المخطط في الموقع.' }],
       ['engineer', 50, { type: 'close', refTo: 1, body: 'أُغلقت الملاحظة.' }],
       ['consultant', 15, { type: 'stage', stage: 'التشطيبات', progress: 80, body: 'بدأت أعمال التشطيبات الداخلية بنسبة إنجاز ٨٠٪.' }],
       ['engineer', 9, { type: 'visit', visitKind: 'زيارة دورية', stage: 'التشطيبات', result: 'مستوفٍ للاشتراطات', body: 'استُكملت معاينة التشطيبات وفق قائمة التحقق.' }],
       ['owner', 7, { type: 'rating', quality: 5, ease: 4, body: 'متابعة واضحة وسريعة.' }]],
      [],
      [['engineer', 20, { type: 'visit', visitKind: 'زيارة دورية', stage: 'الأعمال المعمارية', result: 'يتطلب زيارة متابعة', body: 'معاينة أعمال البناء بالطابق الثالث.' }],
       ['engineer', 20, { type: 'alert', category: 'تنظيم الموقع', severity: 'منخفضة', remedy: 'إزالة مخلفات البناء من الممر العام.', due: day(4), body: 'وجود مخلفات إنشائية على الممر المحاذي للموقع.' }],
       ['consultant', 14, { type: 'stage', stage: 'الأعمال المعمارية', progress: 60, body: 'اكتمال الهيكل الإنشائي وبدء الأعمال المعمارية.' }],
       ['consultant', 13, { type: 'report', body: 'تقرير إشرافي: الأعمال مطابقة للمخططات المعتمدة، مع ملاحظة تنظيم تخزين المواد.' }],
       ['owner', 5, { type: 'inquiry', body: 'متى موعد الزيارة القادمة للمشروع؟' }]],
      [['engineer', 25, { type: 'visit', visitKind: 'زيارة بناءً على بلاغ', stage: 'الأساسات', result: 'يتطلب إجراءً تصحيحيًا', body: 'معاينة بناءً على بلاغ عن تجاوز حدود القطعة.' }],
       ['engineer', 25, { type: 'violation', category: 'الالتزام بالمخططات', classification: 'مخالفة تخطيطية', article: 'الالتزام بحدود القطعة المعتمدة', severity: 'متوسطة', remedy: 'إزالة الجزء المتجاوز لحدود القطعة وتقديم مخطط مساحي محدث.', due: day(6), body: 'تجاوز أعمال الأساسات لحدود القطعة بمقدار ٤٠ سم في الجهة الجنوبية.' }],
       ['contractor', 6, { type: 'response', kind: 'corrected', refTo: 1, body: 'أزيل الجزء المتجاوز ومرفق المخطط المساحي المحدث.' }],
       ['consultant', 4, { type: 'report', refTo: 1, body: 'تحقق المكتب الاستشاري من إزالة التجاوز ومطابقة الحدود للمخطط المساحي.' }]],
      [['engineer', 300, { type: 'visit', visitKind: 'زيارة دورية', stage: 'الهيكل الإنشائي', result: 'يتطلب إجراءً تصحيحيًا', body: 'ملاحظات على تسليح البلاطات.' }],
       ['engineer', 300, { type: 'violation', category: 'الاشتراطات الإنشائية', severity: 'مرتفعة', remedy: 'تصحيح تسليح البلاطة وفق المخطط الإنشائي.', due: day(-290), body: 'تسليح البلاطة لا يطابق المخطط الإنشائي.' }],
       ['contractor', 296, { type: 'response', kind: 'corrected', refTo: 1, body: 'صُحّح التسليح وفق المخطط.' }],
       ['engineer', 294, { type: 'close', refTo: 1, body: 'أُغلقت المخالفة بعد زيارة التحقق.' }],
       ['engineer', 120, { type: 'violation', category: 'سلامة الموقع', severity: 'متوسطة', remedy: 'توفير معدات السلامة للعاملين.', due: day(-110), body: 'عدم التزام العاملين بمعدات السلامة.' }],
       ['contractor', 115, { type: 'response', kind: 'corrected', refTo: 4, body: 'وُفّرت معدات السلامة.' }],
       ['engineer', 112, { type: 'close', refTo: 4, body: 'أُغلقت المخالفة.' }],
       ['consultant', 8, { type: 'stage', stage: 'إتمام الأعمال', progress: 96, body: 'اقتراب إتمام الأعمال.' }],
       ['engineer', 6, { type: 'visit', visitKind: 'زيارة دورية', stage: 'إتمام الأعمال', result: 'مستوفٍ للاشتراطات', body: 'معاينة نهائية قبل إتمام الأعمال.' }]]
    ];
    const batch = writeBatch(db);
    permits().forEach((entry, i) => {
      const id = key(u.uid, entry.permit), ref = projectRef(id);
      const project = newProject({ ...projectInput(entry), progress: entry.progress, demo: true }, u, id, ago(400));
      const events = [];
      for (const [role, daysAgo, data] of scripts[i]) {
        const { refTo, ...values } = data;
        const e = eventInput({ ...values, ref: refTo != null ? events[refTo].id : undefined }, { displayName: actors[role], uid: u.uid + ':' + role });
        e.createdAt = ago(daysAgo); e.demo = true;
        const related = refTo != null ? events[refTo] : null;
        const { patch, relatedPatch } = transition(project, e, related, { ...u, verified: true }, role);
        applyPatch(project, patch);
        if (relatedPatch) Object.assign(related, relatedPatch);
        events.push(e);
      }
      batch.set(ref, project);
      for (const e of events) batch.set(doc(sub(id, isPrivate(e) ? 'private' : 'events'), e.id), e);
      batch.set(doc(sub(id, 'audit')), { at: ago(400), uid: u.uid, name: 'النظام', action: 'إنشاء بيانات تجريبية', detail: entry.permit });
      batch.set(doc(db, 'publicCards', id), cardOf(project));
    });
    batch.set(doc(inbox(u.email), key('welcome', u.uid)), { projectId: null, projectName: 'مِعمار', type: 'welcome', role: null, title: 'مرحبًا بك في مِعمار', body: 'أُنشئت ستة مشاريع تجريبية يمكنك فتحها من أي بوابة.', createdAt: now(), status: 'sent' });
    batch.set(a, { seeded: true, registry: 2, at: now() }, { merge: true });
    await batch.commit();
  }

  // Demo projects seeded before the registry gained permit type, works, survey and licence fields.
  async function upgradeDemos(u, a) {
    const batch = writeBatch(db);
    const snaps = await Promise.all(permits().map(entry => getDoc(projectRef(key(u.uid, entry.permit)))));
    permits().forEach((entry, i) => {
      const snap = snaps[i], p = snap.data();
      if (!p || 'permitType' in p) return;
      const extra = registryExtras(i, p.startRequest), next = { ...p, ...extra };
      batch.update(snap.ref, extra);
      batch.set(doc(db, 'publicCards', snap.id), cardOf(next));
    });
    batch.set(a, { registry: 2 }, { merge: true });
    await batch.commit();
  }

  async function getProjects(u) {
    const col = collection(db, 'projects');
    const queries = [getDocs(query(col, where('creator', '==', u.uid)))];
    if (u.verified) queries.push(getDocs(query(col, where('recipients', 'array-contains', u.email))));
    if (u.admin) queries.push(getDocs(query(col, where('demo', '==', false), limit(1000))));
    const matches = new Map();
    for (const snap of await Promise.all(queries)) for (const d of snap.docs) matches.set(d.id, d.data());
    return [...matches.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  async function loadProject(id) {
    let snap;
    try { snap = await getDoc(projectRef(id)); } catch (e) { if (e?.code === 'permission-denied') throw new Problem(404, 'لم يُعثر على المشروع ضمن صلاحيات حسابك.'); throw e; }
    if (!snap.exists()) throw new Problem(404, 'لم يُعثر على المشروع ضمن صلاحيات حسابك.');
    return snap.data();
  }
  const portalOf = value => roles.includes(value) ? value : 'engineer';

  async function me(raw) {
    const u = await access(raw); await seed(u);
    const projects = await getProjects(u), counts = Object.fromEntries(roles.map(r => [r, 0]));
    for (const p of projects) {
      if (p.demo && p.creator === u.uid) { for (const r of roles) counts[r]++; continue; }
      const r = roleOf(p, u); if (r) counts[r]++;
    }
    return { user: { email: u.email, displayName: u.displayName }, staff: u.staff, admin: u.admin, portals: counts, canCreate: !!u.staff };
  }
  async function list(raw, portal) {
    const u = await access(raw), r = portalOf(portal); await seed(u);
    return { projects: (await getProjects(u)).filter(p => roleOf(p, u, r) === r).map(p => view(p, u, r)) };
  }
  async function create(data, raw) {
    const u = await access(raw);
    const input = projectInput(data);
    if (!input.demo && !u.staff) throw new Problem(403, 'إضافة المشاريع الفعلية متاحة لمهندسي البلدية المعتمدين. يمكنك إضافة مشروع تجريبي برقم يبدأ بـ DEMO-.');
    const id = key(u.uid, input.permit), p = projectRef(id), index = doc(db, 'permitIndex', input.permit);
    await runTransaction(db, async tx => {
      if ((await tx.get(p)).exists()) throw new Problem(409, 'هذا الرقم مسجّل بالفعل ضمن مشاريعك.');
      if (!input.demo) {
        let taken = false;
        try { taken = (await tx.get(index)).exists(); } catch { taken = false; }
        if (taken) throw new Problem(409, 'رقم الإباحة مسجّل لمشروع آخر في المنصة.');
        tx.set(index, { project: id });
      }
      const project = newProject(input, u, id);
      tx.set(p, project);
      tx.set(doc(db, 'publicCards', id), cardOf(project));
      audit(tx, id, { at: now(), uid: u.uid, name: u.displayName, action: 'إنشاء المشروع', detail: input.permit });
    });
    return { id };
  }
  const editable = ['permitStatus', 'startRequest', 'startApproval', 'insurance', 'documents', 'permitExpiry', 'lat', 'lng'];
  async function edit(id, raw, portal, data) {
    const u = await access(raw), p = projectRef(id);
    await runTransaction(db, async tx => {
      const project = (await tx.get(p)).data(); checkRole(project, u, portal, ['engineer']);
      const merged = projectInput({ ...project, ...Object.fromEntries(editable.filter(k => k in data).map(k => [k, data[k]])) });
      const patch = Object.fromEntries(editable.filter(k => k in data).map(k => [k, merged[k]]));
      if (!Object.keys(patch).length) throw new Problem(400, 'لا توجد تعديلات.');
      patch.updatedAt = now(); tx.update(p, patch);
      tx.set(doc(db, 'publicCards', id), cardOf({ ...project, ...patch }));
      audit(tx, id, { at: patch.updatedAt, uid: u.uid, name: u.displayName, action: 'تحديث بيانات المشروع', detail: Object.keys(patch).filter(k => k !== 'updatedAt').join('، ') });
    });
    return { ok: true };
  }
  async function read(id, raw, portal) {
    const u = await access(raw), project = await loadProject(id), role = checkRole(project, u, portal);
    const seesPrivate = role === 'engineer' || role === 'owner';
    const [events, priv, log] = await Promise.all([
      getDocs(query(sub(id, 'events'), orderBy('createdAt', 'desc'), limit(500))),
      seesPrivate ? getDocs(query(sub(id, 'private'), orderBy('createdAt', 'desc'), limit(200))) : null,
      role === 'engineer' ? getDocs(query(sub(id, 'audit'), orderBy('at', 'desc'), limit(100))) : null
    ]);
    // The owner sees procedures and decisions, not the internal correspondence about a case.
    const rows = events.docs.map(d => d.data()).filter(e => role !== 'owner' || e.type !== 'message' || e.authorUid === u.uid || !e.ref);
    const all = [...rows, ...(priv ? priv.docs.map(d => d.data()) : [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return {
      project: view(project, u, portal), events: all,
      members: role === 'engineer' ? Object.entries(project.roles || {}).map(([email, r]) => ({ email, role: r })) : [],
      audit: log ? log.docs.map(d => d.data()) : []
    };
  }
  const roleLabel = { engineer: 'مهندس البلدية', contractor: 'المقاول', consultant: 'الاستشاري', owner: 'المالك' };
  async function member(id, raw, portal, data, remove) {
    const u = await access(raw);
    if (!u.verified) throw new Problem(403, 'أكّد بريدك الإلكتروني قبل المشاركة.');
    const email = textField(data, 'email', 254, true).toLowerCase(), role = remove ? '' : textField(data, 'role', 20, true);
    if (!/^[^@\s/]+@[^@\s/]+\.[^@\s/]+$/.test(email) || email === u.email) throw new Problem(400, 'أدخل بريد المشارك الصحيح.');
    if (!remove && !roles.includes(role)) throw new Problem(400, 'اختر صلاحية صالحة للمشارك.');
    const p = projectRef(id);
    await runTransaction(db, async tx => {
      const project = (await tx.get(p)).data(); checkRole(project, u, portal, ['engineer']);
      const next = { ...(project.roles || {}) };
      if (remove) delete next[email];
      else { next[email] = role; if (Object.keys(next).length > 100) throw new Problem(400, 'بلغ المشروع حد مئة مشارك.'); }
      tx.update(p, { roles: next, recipients: Object.keys(next), updatedAt: now() });
      audit(tx, id, { at: now(), uid: u.uid, name: u.displayName, action: remove ? 'إلغاء صلاحية' : 'منح صلاحية', detail: email + (role ? ' · ' + roleLabel[role] : '') });
      if (!remove) tx.set(doc(inbox(email), key('share', id, role)), { projectId: id, projectName: project.name, type: 'share', role, title: 'مُنحت صلاحية على مشروع', body: 'أضافك ' + u.displayName + ' بدور ' + roleLabel[role] + ' على المشروع ' + project.name, createdAt: now(), status: 'sent', channel: 'in-app' });
    });
    return { ok: true };
  }
  function recipients(project, roleList, actorEmail) {
    const out = new Map();
    for (const r of roleList) {
      if (project.demo) { out.set(project.creatorEmail + '|' + r, { email: project.creatorEmail, role: r }); continue; }
      if (r === 'engineer' && project.creatorEmail !== actorEmail) out.set(project.creatorEmail + '|' + r, { email: project.creatorEmail, role: r });
      for (const [email, role] of Object.entries(project.roles || {})) if (role === r && email !== actorEmail) out.set(email + '|' + r, { email, role: r });
    }
    return [...out.values()];
  }
  async function findRelated(id, ref) {
    for (const name of ['events', 'private']) {
      const r = doc(sub(id, name), ref);
      try { if ((await getDoc(r)).exists()) return r; } catch { /* not readable for this role */ }
    }
    return null;
  }
  async function addEvent(id, raw, portal, values, upload) {
    const u = await access(raw), p = projectRef(id), event = eventInput(values, u);
    if (linkedTypes.includes(event.type) && !/^[a-z0-9-]{1,120}$/i.test(event.ref || '')) throw new Problem(400, 'اختر الحالة المرتبطة بالإجراء.');
    if (event.ref && !/^[a-z0-9-]{1,120}$/i.test(event.ref)) throw new Problem(400, 'المرجع غير صالح.');
    const relatedRef = event.ref ? await findRelated(id, event.ref) : null;
    if (event.ref && !relatedRef) throw new Problem(400, 'المرجع المرتبط غير موجود.');
    if (upload) { event.mime = upload.mime; event.attachment = upload.name; }
    await runTransaction(db, async tx => {
      const project = (await tx.get(p)).data(); checkRole(project, u, portal);
      const relatedData = relatedRef ? (await tx.get(relatedRef)).data() : null;
      event.createdAt = now();
      const { patch, relatedPatch, role } = transition(project, event, relatedData, u, portal);
      tx.set(doc(sub(id, isPrivate(event, relatedData) ? 'private' : 'events'), event.id), event);
      if (upload) tx.set(doc(sub(id, 'files'), event.id), { data: upload.data, mime: upload.mime, name: upload.name, at: event.createdAt });
      if (Object.keys(patch).some(field => field.startsWith('cases.'))) patch.lastCaseAction = event.id;
      update(tx, p, patch);
      if (relatedPatch && relatedRef) tx.update(relatedRef, relatedPatch);
      audit(tx, id, { at: event.createdAt, uid: u.uid, name: u.displayName, action: titles[event.type], detail: [event.refNo, event.toStatus].filter(Boolean).join(' · '), eventId: event.id });
      const merged = { ...project, cases: { ...project.cases } }; applyPatch(merged, patch);
      tx.set(doc(db, 'publicCards', id), cardOf(merged));
      const told = relatedData?.type === 'inquiry' ? ['engineer', 'owner'].filter(x => x !== role) : audience(event.type, role);
      for (const r of recipients(project, told, u.email)) {
        tx.set(doc(inbox(r.email), key(event.id, r.role)), {
          projectId: id, projectName: project.name, type: event.type, role: r.role, title: titles[event.type], body: template(event, merged),
          eventId: event.id, createdAt: event.createdAt, status: 'sent', channel: 'in-app'
        });
      }
    });
    return { id: event.id };
  }
  async function download(id, eventId, raw, portal) {
    const u = await access(raw); checkRole(await loadProject(id), u, portal);
    if (!/^[a-z0-9-]{1,120}$/i.test(eventId)) throw new Problem(404, 'لم يُعثر على المرفق.');
    const f = (await getDoc(doc(sub(id, 'files'), eventId))).data();
    if (!f) throw new Problem(404, 'لم يُعثر على المرفق.');
    const bin = atob(f.data), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { bytes, name: f.name, mime: f.mime };
  }

  async function notifications(raw, portal) {
    const u = await access(raw), r = portalOf(portal);
    const snap = await getDocs(query(inbox(u.email), orderBy('createdAt', 'desc'), limit(100)));
    // Older share notifications stored the role code ("owner"); show its Arabic name.
    const label = n => n.type === 'share' && typeof n.body === 'string' ? { ...n, body: n.body.replace(/ بدور (engineer|contractor|consultant|owner) /, (_, k) => ' بدور ' + roleLabel[k] + ' ') } : n;
    const items = snap.docs.map(d => label({ id: d.id, ...d.data() })).filter(n => !n.role || n.role === r).slice(0, 50);
    const fresh = snap.docs.filter(d => d.get('status') === 'sent');
    if (fresh.length) { const batch = writeBatch(db); for (const d of fresh) batch.update(d.ref, { status: 'delivered', deliveredAt: now() }); await batch.commit().catch(() => undefined); }
    const today = omanDay(), soon = omanDay(Date.now() + 3 * DAY), reminders = [];
    for (const p of await getProjects(u)) {
      if (roleOf(p, u, r) !== r) continue;
      for (const c of caseList(p)) {
        if (finished.includes(c.status) || !c.due) continue;
        if (isOverdue(c, today)) reminders.push({ id: 'o' + c.id, projectId: p.id, projectName: p.name, level: 'high', text: (c.refNo || '') + ' متأخر عن مهلة المعالجة منذ ' + c.due });
        else if (c.due <= soon && r !== 'engineer') reminders.push({ id: 'd' + c.id, projectId: p.id, projectName: p.name, level: 'medium', text: 'تقترب مهلة معالجة ' + (c.refNo || '') + ' (' + c.due + ')' });
      }
      if (r !== 'engineer' && r !== 'consultant' && p.permitExpiry && p.permitExpiry <= omanDay(Date.now() + 30 * DAY)) reminders.push({ id: 'p' + p.id, projectId: p.id, projectName: p.name, level: p.permitExpiry < today ? 'high' : 'medium', text: (p.permitExpiry < today ? 'انتهت' : 'تقترب نهاية') + ' صلاحية إباحة البناء (' + p.permitExpiry + ')' });
    }
    return { items, reminders: reminders.slice(0, 30) };
  }
  async function markRead(raw, data) {
    const u = await access(raw), ids = Array.isArray(data.ids) ? data.ids.filter(i => typeof i === 'string' && /^[A-Za-z0-9_-]{1,160}$/.test(i)).slice(0, 100) : [];
    if (!ids.length) throw new Problem(400, 'حدّد الإشعارات.');
    const batch = writeBatch(db), t = now();
    for (const i of ids) batch.update(doc(inbox(u.email), i), { status: 'read', readAt: t });
    await batch.commit(); return { ok: true };
  }

  async function permitLookup(number) {
    const match = permits().find(p => p.permit === String(number || '').trim().toUpperCase());
    if (!match) throw new Problem(404, 'لم نجد هذه الإباحة في السجل التجريبي.');
    return match;
  }
  // ---- Public: no sign-in, no personal data ----
  async function publicProject(id) {
    const card = (await getDoc(doc(db, 'publicCards', projectRef(id).id))).data();
    if (!card) throw new Problem(404, 'لم يُعثر على المبنى.');
    return card;
  }
  // After scanning the QR code: the owner's full name and phone, only for people who work on the project.
  async function sheet(id, raw) {
    const u = await access(raw);
    let p;
    try { p = (await getDoc(projectRef(id))).data(); } catch (e) { if (e?.code === 'permission-denied') return { role: null }; throw e; }
    const role = p ? roleOf(p, u, 'owner') : null;
    if (!role) return { role: null };
    return { role, owner: p.owner || '', ownerPhone: p.ownerPhone || '' };
  }
  async function publicPermit(number) {
    const permit = String(number || '').trim().toUpperCase();
    if (!/^[A-Z0-9-]{2,40}$/.test(permit)) throw new Problem(400, 'أدخل رقم إباحة صالحًا.');
    const index = (await getDoc(doc(db, 'permitIndex', permit))).data();
    if (index) return { ...(await publicProject(index.project)), id: index.project };
    const demo = permits().find(p => p.permit === permit);
    if (demo) return { ...publicView({ ...demo, cases: {} }), id: null };
    throw new Problem(404, 'لم نجد مبنى مسجّلًا بهذا الرقم.');
  }

  async function reports(raw, portal, filter = {}) {
    const u = await access(raw), r = portalOf(portal);
    const wilaya = wilayas.includes(filter.wilaya) ? filter.wilaya : '';
    const projects = (await getProjects(u)).filter(p => roleOf(p, u, r) === r && (!wilaya || p.wilaya === wilaya));
    const today = omanDay(), cases = projects.flatMap(p => caseList(p).map(c => ({ ...c, wilaya: p.wilaya, project: p.id })));
    const violations = cases.filter(c => c.type === 'violation' || c.type === 'stop');
    const avg = xs => xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length * 10) / 10 : null;
    const days = (a, b) => (Date.parse(b) - Date.parse(a)) / DAY;
    const byCategory = {}, byWilaya = {}, byMonth = {}, engineers = {};
    for (const c of violations) byCategory[c.category || 'غير مصنفة'] = (byCategory[c.category || 'غير مصنفة'] || 0) + 1;
    for (const c of violations) byWilaya[c.wilaya] = (byWilaya[c.wilaya] || 0) + 1;
    for (let i = 5; i >= 0; i--) { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - i); byMonth[d.toISOString().slice(0, 7)] = { cases: 0, closed: 0, visits: 0 }; }
    for (const c of cases) { const m = c.createdAt.slice(0, 7); if (byMonth[m]) byMonth[m].cases++; const cm = c.closedAt?.slice(0, 7); if (cm && byMonth[cm]) byMonth[cm].closed++; }
    for (const p of projects) {
      for (const d of p.visitDates || []) { const m = d.slice(0, 7); if (byMonth[m]) byMonth[m].visits++; }
      for (const v of Object.values(p.visitsBy || {})) engineers[v.name] = (engineers[v.name] || 0) + v.count;
    }
    const repeated = projects.filter(p => caseList(p).filter(c => c.type === 'violation' || c.type === 'stop').length >= 2).length;
    const ratings = projects.reduce((a, p) => ({ count: a.count + (p.ratings?.count || 0), quality: a.quality + (p.ratings?.quality || 0), ease: a.ease + (p.ratings?.ease || 0) }), { count: 0, quality: 0, ease: 0 });
    const compliant = projects.filter(p => projectStatus(p, today) === 'مستوفٍ').length;
    return {
      generatedAt: now(), projects: projects.length, active: projects.filter(p => p.stage !== 'إتمام الأعمال' || p.progress < 100).length,
      compliant, nonCompliant: projects.length - compliant, visits: projects.reduce((a, p) => a + (p.visits || 0), 0),
      alerts: cases.filter(c => c.type === 'alert' || c.type === 'note').length, warnings: cases.filter(c => c.type === 'warning').length,
      violations: violations.length, violationsTreated: violations.filter(c => finished.includes(c.status)).length,
      violationsOpen: violations.filter(c => !finished.includes(c.status)).length, overdue: cases.filter(c => isOverdue(c, today)).length,
      highPriority: r === 'engineer' ? projects.filter(p => priority(p, today).level === 'مرتفعة').length : null,
      avgResponseDays: avg(cases.filter(c => c.firstResponseAt).map(c => days(c.createdAt, c.firstResponseAt))),
      avgResolutionDays: avg(cases.filter(c => c.resolvedAt).map(c => days(c.createdAt, c.resolvedAt))),
      repeatedShare: projects.length ? Math.round(repeated / projects.length * 100) : 0,
      digitalVisits: 100,
      satisfaction: ratings.count ? { count: ratings.count, quality: Math.round(ratings.quality / ratings.count * 10) / 10, ease: Math.round(ratings.ease / ratings.count * 10) / 10 } : null,
      compliance: projects.length ? Math.round(projects.reduce((a, p) => a + compliance(p, today), 0) / projects.length) : null,
      byCategory, byWilaya, byMonth, engineers,
      rows: projects.map(p => ({ id: p.id, name: p.name, permit: p.permit, wilaya: p.wilaya, stage: p.stage, progress: p.progress, status: projectStatus(p, today), visits: p.visits || 0, open: caseList(p).filter(c => !finished.includes(c.status)).length, compliance: compliance(p, today), priority: r === 'engineer' ? priority(p, today).level : null }))
    };
  }

  async function staff(raw) {
    const u = await access(raw);
    if (!u.admin) throw new Problem(403, 'إدارة الصلاحيات متاحة للمسؤول الإداري.');
    const snap = await getDocs(query(collection(db, 'staff'), orderBy(documentId()), limit(500)));
    return { staff: snap.docs.map(d => ({ email: d.id, name: '', addedBy: '', at: '', ...d.data() })), admins: [] };
  }
  async function setStaff(raw, data, remove) {
    const u = await access(raw);
    if (!u.admin) throw new Problem(403, 'إدارة الصلاحيات متاحة للمسؤول الإداري.');
    const email = textField(data, 'email', 254, true).toLowerCase();
    if (!/^[^@\s/]+@[^@\s/]+\.[^@\s/]+$/.test(email)) throw new Problem(400, 'أدخل بريدًا صالحًا.');
    const batch = writeBatch(db);
    if (remove) { if (email === u.email) throw new Problem(400, 'لا يمكنك إلغاء صلاحيتك الإدارية بنفسك.'); batch.delete(staffRef(email)); }
    else {
      const role = textField(data, 'role', 20, true);
      if (!['engineer', 'admin'].includes(role)) throw new Problem(400, 'اختر دورًا صالحًا.');
      batch.set(staffRef(email), { email, role, name: textField(data, 'name', 120), addedBy: u.email, at: now() });
    }
    await batch.commit();
    return { ok: true };
  }

  return { me, list, create, edit, read, member, addEvent, download, notifications, markRead, permitLookup, publicProject, publicPermit, sheet, reports, staff, setStaff };
}

// Turns a browser File into an inline attachment: images are resized and re-encoded as JPEG,
// PDFs are kept as they are if small enough for a Firestore document.
export async function prepareUpload(file) {
  let bytes = new Uint8Array(await file.arrayBuffer());
  let info = uploadedFile(bytes, file.name);
  if (info.mime.startsWith('image/')) {
    const blob = await shrinkImage(file);
    bytes = new Uint8Array(await blob.arrayBuffer());
    info = { mime: 'image/jpeg', name: info.name.replace(/\.(png|jpe?g)$/i, '') + '.jpg' };
  }
  if (bytes.length > MAX_FILE) throw new Problem(413, info.mime === 'application/pdf' ? 'ملف PDF أكبر من ٧٠٠ كيلوبايت. صغّر حجمه أو أرفق صورًا.' : 'تعذّر تصغير الصورة بما يكفي. اختر صورة أصغر.');
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { ...info, data: btoa(bin) };
}
async function shrinkImage(file) {
  const bitmap = await createImageBitmap(file);
  for (const [edge, quality] of [[1600, 0.75], [1280, 0.65], [1024, 0.6], [800, 0.55]]) {
    const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', quality));
    if (blob && blob.size <= MAX_FILE) return blob;
  }
  throw new Problem(413, 'تعذّر تصغير الصورة بما يكفي. اختر صورة أصغر.');
}
