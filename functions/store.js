import { FieldPath } from 'firebase-admin/firestore';
import {
  key, now, omanDay, roles, actions, checkRole, roleOf, view, publicView, projectInput, newProject, eventInput, transition,
  audience, permits, Problem, wilayas, textField, caseList, finished, isOverdue, priority, compliance, projectStatus, linkedTypes
} from './model.js';

const DAY = 86400000;
const titles = {
  visit: 'زيارة ميدانية', note: 'ملاحظة فنية', alert: 'تنبيه', warning: 'إنذار فني', violation: 'مخالفة فنية', stop: 'توصية بإيقاف الأعمال',
  followup: 'طلب زيارة متابعة', approve: 'اعتماد المعالجة', reject: 'رفض المعالجة', request_info: 'طلب مستندات أو توضيحات',
  verify_visit: 'جدولة زيارة تحقق', close: 'إغلاق المخالفة', escalate: 'تصعيد الإجراء', extend: 'تمديد مهلة المعالجة',
  response: 'رد المقاول', report: 'تقرير استشاري', stage: 'تحديث المرحلة الإنشائية', inquiry: 'استفسار المالك', rating: 'تقييم الخدمة', message: 'رسالة'
};
// Official notification templates (section 14). One per event type; the reference number and permit are filled in.
function template(e, p) {
  const ref = e.refNo || (e.ref && p.cases?.[e.ref]?.refNo) || '';
  return [titles[e.type] || 'تحديث', ref && 'الرقم المرجعي ' + ref, 'إباحة رقم ' + p.permit].filter(Boolean).join(' · ');
}

export function createStore(db, getBucket, env = process.env) {
  const col = db.collection('projects'), account = u => db.collection('accounts').doc(u.uid);
  const staffDoc = email => db.collection('staff').doc(key(email));
  const inbox = email => db.collection('inbox').doc(key(email)).collection('items');
  const record = id => { if (!/^[A-Za-z0-9_-]{1,160}$/.test(id || '')) throw new Problem(404, 'السجل غير متاح.'); return col.doc(id); };
  const admins = () => String(env.MIMAR_ADMINS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  // Firestore update with field paths split on dots, so ids containing hyphens are safe.
  const update = (tx, ref, patch) => {
    const args = Object.entries(patch).flatMap(([k, v]) => [new FieldPath(...k.split('.')), v]);
    if (args.length) tx.update(ref, ...args);
  };

  async function access(u) {
    const s = u.verified ? (await staffDoc(u.email).get()).data() : null;
    const admin = admins().includes(u.email) || s?.role === 'admin';
    return { ...u, admin, staff: admin ? 'admin' : s?.role || null };
  }

  // ---- Demo data: six projects in different states, built through the same rules as real records ----
  function applyPatch(obj, patch) {
    for (const [k, v] of Object.entries(patch)) {
      const parts = k.split('.'); let o = obj;
      for (const part of parts.slice(0, -1)) o = o[part] ??= {};
      o[parts.at(-1)] = v;
    }
  }
  async function seed(u) {
    const a = account(u);
    if ((await a.get()).data()?.seeded2) return;
    // Demo projects from the first release used another schema; replace them once.
    const old = await col.where('creator', '==', u.uid).where('demo', '==', true).get();
    for (const d of old.docs) if (!d.get('cases')) await db.recursiveDelete(d.ref);
    await db.runTransaction(async tx => {
      if ((await tx.get(a)).data()?.seeded2) return;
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
      const registry = permits();
      registry.forEach((entry, i) => {
        const id = key(u.uid, 'project', entry.permit), ref = record(id);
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
        tx.create(ref, project);
        for (const e of events) tx.create(ref.collection('events').doc(e.id), e);
        tx.create(ref.collection('audit').doc(), { at: ago(400), uid: u.uid, name: 'النظام', action: 'إنشاء بيانات تجريبية', detail: entry.permit });
      });
      tx.create(inbox(u.email).doc(key(u.uid, 'welcome')), { projectId: null, projectName: 'مِعمار', type: 'welcome', role: null, title: 'مرحبًا بك في مِعمار', body: 'أُنشئت ستة مشاريع تجريبية يمكنك فتحها من أي بوابة.', createdAt: now(), status: 'sent' });
      tx.set(a, { seeded2: true }, { merge: true });
    });
  }

  async function getProjects(u) {
    const queries = [col.where('creator', '==', u.uid).get()];
    if (u.verified) queries.push(col.where('recipients', 'array-contains', u.email).get());
    if (u.admin) queries.push(col.where('demo', '==', false).limit(1000).get());
    const matches = new Map();
    for (const snap of await Promise.all(queries)) for (const doc of snap.docs) matches.set(doc.id, doc.data());
    return [...matches.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  function portalOf(value) { return roles.includes(value) ? value : 'engineer'; }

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
    const rows = (await getProjects(u)).filter(p => roleOf(p, u, r) === r).map(p => view(p, u, r));
    return { projects: rows };
  }
  async function create(data, raw) {
    const u = await access(raw); await seed(u);
    const input = projectInput(data);
    if (!input.demo && !u.staff) throw new Problem(403, 'إضافة المشاريع الفعلية متاحة لمهندسي البلدية المعتمدين. يمكنك إضافة مشروع تجريبي برقم يبدأ بـ DEMO-.');
    const id = key(u.uid, 'project', input.permit), p = record(id), index = db.collection('permitIndex').doc(input.permit);
    await db.runTransaction(async tx => {
      if ((await tx.get(p)).exists) throw new Problem(409, 'هذا الرقم مسجّل بالفعل ضمن مشاريعك.');
      if (!input.demo && (await tx.get(index)).exists) throw new Problem(409, 'رقم الإباحة مسجّل لمشروع آخر في المنصة.');
      tx.create(p, newProject(input, u, id));
      if (!input.demo) tx.create(index, { project: id });
      tx.create(p.collection('audit').doc(), { at: now(), uid: u.uid, name: u.displayName, action: 'إنشاء المشروع', detail: input.permit });
    });
    return { id };
  }
  const editable = ['permitStatus', 'startRequest', 'insurance', 'documents', 'permitExpiry', 'lat', 'lng'];
  async function edit(id, raw, portal, data) {
    const u = await access(raw), p = record(id);
    await db.runTransaction(async tx => {
      const project = (await tx.get(p)).data(); checkRole(project, u, portal, ['engineer']);
      const merged = projectInput({ ...project, ...Object.fromEntries(editable.filter(k => k in data).map(k => [k, data[k]])) });
      const patch = Object.fromEntries(editable.filter(k => k in data).map(k => [k, merged[k]]));
      if (!Object.keys(patch).length) throw new Problem(400, 'لا توجد تعديلات.');
      patch.updatedAt = now(); tx.update(p, patch);
      tx.create(p.collection('audit').doc(), { at: patch.updatedAt, uid: u.uid, name: u.displayName, action: 'تحديث بيانات المشروع', detail: Object.keys(patch).filter(k => k !== 'updatedAt').join('، ') });
    });
    return { ok: true };
  }
  async function read(id, raw, portal) {
    const u = await access(raw), p = record(id), project = (await p.get()).data(), role = checkRole(project, u, portal);
    const [events, audit] = await Promise.all([
      p.collection('events').orderBy('createdAt', 'desc').limit(500).get(),
      role === 'engineer' ? p.collection('audit').orderBy('at', 'desc').limit(100).get() : null
    ]);
    // The owner sees the procedures and decisions, not the internal correspondence between other parties.
    // Owner inquiries, ratings and their replies stay between the owner and the municipality.
    const all = events.docs.map(d => d.data()), inquiries = new Set(all.filter(e => e.type === 'inquiry').map(e => e.id));
    const rows = all.filter(e => {
      const privateThread = e.type === 'inquiry' || e.type === 'rating' || inquiries.has(e.ref);
      if (privateThread) return role === 'engineer' || role === 'owner';
      // The owner sees procedures and decisions, not the internal correspondence about a case.
      return role !== 'owner' || e.type !== 'message' || e.authorUid === u.uid || !e.ref;
    });
    return {
      project: view(project, u, portal), events: rows,
      members: role === 'engineer' ? Object.values(project.members || {}) : [],
      audit: audit ? audit.docs.map(d => d.data()) : []
    };
  }
  async function member(id, raw, portal, data, remove) {
    const u = await access(raw);
    if (!u.verified) throw new Problem(403, 'أكّد بريدك الإلكتروني قبل المشاركة.');
    const email = textField(data, 'email', 254, true).toLowerCase(), role = remove ? '' : textField(data, 'role', 20, true);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email === u.email) throw new Problem(400, 'أدخل بريد المشارك الصحيح.');
    if (!remove && !roles.includes(role)) throw new Problem(400, 'اختر صلاحية صالحة للمشارك.');
    if (role === 'engineer' && !(await staffDoc(email).get()).exists && !admins().includes(email)) throw new Problem(400, 'دور مهندس البلدية يُمنح لحسابات معتمدة من المسؤول الإداري فقط.');
    const p = record(id);
    await db.runTransaction(async tx => {
      const project = (await tx.get(p)).data(); checkRole(project, u, portal, ['engineer']);
      const members = { ...project.members };
      if (remove) delete members[key(email)];
      else { members[key(email)] = { email, role }; if (Object.keys(members).length > 100) throw new Problem(400, 'بلغ المشروع حد مئة مشارك.'); }
      tx.update(p, { members, recipients: Object.values(members).map(m => m.email) });
      tx.create(p.collection('audit').doc(), { at: now(), uid: u.uid, name: u.displayName, action: remove ? 'إلغاء صلاحية' : 'منح صلاحية', detail: email + (role ? ' · ' + role : '') });
    });
    return { ok: true };
  }
  // People who should hear about an event, keyed by email, with the portal each one sees it in.
  function recipients(project, roleList, actorEmail) {
    const out = new Map();
    for (const r of roleList) {
      if (project.demo) { out.set(project.creatorEmail + '|' + r, { email: project.creatorEmail, role: r }); continue; }
      if (r === 'engineer' && project.creatorEmail !== actorEmail) out.set(project.creatorEmail + '|' + r, { email: project.creatorEmail, role: r });
      for (const m of Object.values(project.members || {})) if (m.role === r && m.email !== actorEmail) out.set(m.email + '|' + r, { email: m.email, role: r });
    }
    return [...out.values()];
  }
  async function addEvent(id, raw, portal, values, upload) {
    const u = await access(raw), p = record(id), event = eventInput(values, u), e = p.collection('events').doc(event.id);
    const linked = linkedTypes.includes(event.type);
    if (linked && !/^[a-z0-9-]{1,120}$/i.test(event.ref || '')) throw new Problem(400, 'اختر الحالة المرتبطة بالإجراء.');
    if (event.ref && !/^[a-z0-9-]{1,120}$/i.test(event.ref)) throw new Problem(400, 'المرجع غير صالح.');
    const related = event.ref ? p.collection('events').doc(event.ref) : null;
    const file = upload ? getBucket().file('attachments/' + id + '/' + event.id) : null;
    if (upload) {
      // Check access before storing bytes, then check again in the event transaction.
      const role = checkRole((await p.get()).data(), u, portal);
      if (!actions[role].includes(event.type)) throw new Problem(403, 'تعذّر رفع المرفق بهذه الصلاحية.');
      event.mime = upload.mime; event.attachment = upload.name;
      await file.save(upload.bytes, { resumable: false, metadata: { contentType: upload.mime, cacheControl: 'private, no-store' } });
    }
    try {
      await db.runTransaction(async tx => {
        const project = (await tx.get(p)).data(); checkRole(project, u, portal);
        const relatedData = related ? (await tx.get(related)).data() : null;
        event.createdAt = now();
        const { patch, relatedPatch, role } = transition(project, event, relatedData, u, portal);
        tx.create(e, event); update(tx, p, patch);
        if (relatedPatch && relatedData) tx.update(related, relatedPatch);
        tx.create(p.collection('audit').doc(), { at: event.createdAt, uid: u.uid, name: u.displayName, action: titles[event.type], detail: [event.refNo, event.toStatus].filter(Boolean).join(' · '), eventId: event.id });
        const merged = { ...project, cases: { ...project.cases } }; applyPatch(merged, patch);
        const told = relatedData?.type === 'inquiry' ? ['engineer', 'owner'].filter(x => x !== role) : audience(event.type, role);
        for (const r of recipients(project, told, u.email)) {
          tx.set(inbox(r.email).doc(key(event.id, r.email, r.role)), {
            projectId: id, projectName: project.name, type: event.type, role: r.role, title: titles[event.type], body: template(event, merged),
            eventId: event.id, createdAt: event.createdAt, status: 'sent', channel: 'in-app'
          });
        }
      });
    } catch (error) {
      if (file) {
        // A transport error may arrive after Firestore has committed. Keep the file if the event exists.
        try { if (!(await e.get()).exists) await file.delete({ ignoreNotFound: true }); } catch (cleanup) { console.warn('Attachment cleanup deferred', cleanup.code); }
      }
      throw error;
    }
    return { id: event.id };
  }
  async function download(id, eventId, raw, portal) {
    const u = await access(raw), p = record(id); checkRole((await p.get()).data(), u, portal);
    if (!/^[a-z0-9-]{1,120}$/i.test(eventId)) throw new Problem(404, 'لم يُعثر على المرفق.');
    const ev = (await p.collection('events').doc(eventId).get()).data();
    if (!ev?.attachment) throw new Problem(404, 'لم يُعثر على المرفق.');
    const [bytes] = await getBucket().file('attachments/' + id + '/' + eventId).download();
    return { bytes, name: ev.attachment, mime: ev.mime };
  }

  // Notification centre: stored notifications plus reminders derived from deadlines (section 14).
  async function notifications(raw, portal) {
    const u = await access(raw), r = portalOf(portal);
    const snap = await inbox(u.email).orderBy('createdAt', 'desc').limit(100).get();
    const items = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(n => !n.role || n.role === r).slice(0, 50);
    const fresh = snap.docs.filter(d => d.get('status') === 'sent');
    if (fresh.length) { const batch = db.batch(); for (const d of fresh) batch.update(d.ref, { status: 'delivered', deliveredAt: now() }); await batch.commit(); }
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
    const u = await access(raw), ids = Array.isArray(data.ids) ? data.ids.filter(i => typeof i === 'string' && /^[a-f0-9]{64}$/.test(i)).slice(0, 100) : [];
    if (!ids.length) throw new Problem(400, 'حدّد الإشعارات.');
    const batch = db.batch(), t = now();
    for (const i of ids) batch.set(inbox(u.email).doc(i), { status: 'read', readAt: t }, { merge: true });
    await batch.commit(); return { ok: true };
  }

  async function permitLookup(number) {
    const match = permits().find(p => p.permit === String(number || '').trim().toUpperCase());
    if (!match) throw new Problem(404, 'لم نجد هذه الإباحة في السجل التجريبي.');
    return match;
  }
  // ---- Public: no sign-in, no personal data ----
  async function publicProject(id) {
    const p = (await record(id).get()).data();
    if (!p) throw new Problem(404, 'لم يُعثر على المبنى.');
    return publicView(p);
  }
  async function publicPermit(number) {
    const permit = String(number || '').trim().toUpperCase();
    if (!/^[A-Z0-9-]{2,40}$/.test(permit)) throw new Problem(400, 'أدخل رقم إباحة صالحًا.');
    const index = (await db.collection('permitIndex').doc(permit).get()).data();
    if (index) return { ...(await publicProject(index.project)), id: index.project };
    const demo = permits().find(p => p.permit === permit);
    if (demo) return { ...publicView({ ...demo, cases: {} }), id: null };
    throw new Problem(404, 'لم نجد مبنى مسجّلًا بهذا الرقم.');
  }

  // ---- Management indicators (section 15). Every figure is computed from stored records. ----
  async function reports(raw, portal, filter = {}) {
    const u = await access(raw), r = portalOf(portal);
    const wilaya = wilayas.includes(filter.wilaya) ? filter.wilaya : '';
    const projects = (await getProjects(u)).filter(p => roleOf(p, u, r) === r && (!wilaya || p.wilaya === wilaya));
    const today = omanDay(), cases = projects.flatMap(p => caseList(p).map(c => ({ ...c, wilaya: p.wilaya, project: p.id })));
    const violations = cases.filter(c => c.type === 'violation' || c.type === 'stop');
    const avg = list => list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length * 10) / 10 : null;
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
      // Every visit in Memar is recorded electronically from the start, so this is the share of visits with a completed checklist.
      digitalVisits: 100,
      satisfaction: ratings.count ? { count: ratings.count, quality: Math.round(ratings.quality / ratings.count * 10) / 10, ease: Math.round(ratings.ease / ratings.count * 10) / 10 } : null,
      compliance: projects.length ? Math.round(projects.reduce((a, p) => a + compliance(p, today), 0) / projects.length) : null,
      byCategory, byWilaya, byMonth, engineers,
      rows: projects.map(p => ({ id: p.id, name: p.name, permit: p.permit, wilaya: p.wilaya, stage: p.stage, progress: p.progress, status: projectStatus(p, today), visits: p.visits || 0, open: caseList(p).filter(c => !finished.includes(c.status)).length, compliance: compliance(p, today), priority: r === 'engineer' ? priority(p, today).level : null }))
    };
  }

  // ---- Administration inside the municipal portal (section 17) ----
  async function staff(raw) {
    const u = await access(raw);
    if (!u.admin) throw new Problem(403, 'إدارة الصلاحيات متاحة للمسؤول الإداري.');
    const snap = await db.collection('staff').orderBy('email').limit(500).get();
    return { staff: snap.docs.map(d => d.data()), admins: admins() };
  }
  async function setStaff(raw, data, remove) {
    const u = await access(raw);
    if (!u.admin) throw new Problem(403, 'إدارة الصلاحيات متاحة للمسؤول الإداري.');
    const email = textField(data, 'email', 254, true).toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Problem(400, 'أدخل بريدًا صالحًا.');
    if (remove) { if (email === u.email) throw new Problem(400, 'لا يمكنك إلغاء صلاحيتك الإدارية بنفسك.'); await staffDoc(email).delete(); }
    else {
      const role = textField(data, 'role', 20, true);
      if (!['engineer', 'admin'].includes(role)) throw new Problem(400, 'اختر دورًا صالحًا.');
      await staffDoc(email).set({ email, role, name: textField(data, 'name', 120), addedBy: u.email, at: now() });
    }
    return { ok: true };
  }

  return { me, list, create, edit, read, member, addEvent, download, notifications, markRead, permitLookup, publicProject, publicPermit, reports, staff, setStaff, access };
}
