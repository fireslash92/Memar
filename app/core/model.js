// Domain rules for Memar. Pure functions only: no Firestore or network access,
// so every rule here is covered by node --test.

export class Problem extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
// Document ids built from known parts. Firestore ids may not contain '/', so other characters are replaced.
export const key = (...parts) => parts.map(x => String(x).replace(/[^A-Za-z0-9-]/g, '_')).join('_').slice(0, 150);
export const now = () => new Date().toISOString();
// Oman time (UTC+4, no daylight saving) decides what "today" means for due dates.
export const omanDay = (t = Date.now()) => new Date(t + 4 * 3600000).toISOString().slice(0, 10);
const DAY = 86400000;

export const roles = ['engineer', 'contractor', 'consultant', 'owner'];
export const wilayas = ['البريمي', 'محضة', 'السنينة'];

// ---- Cases: notes, alerts, warnings, violations and stop-work recommendations ----
export const caseTypes = ['note', 'alert', 'warning', 'violation', 'stop'];
export const severities = ['منخفضة', 'متوسطة', 'مرتفعة'];
// Lifecycle from section 12 of the requirements. "overdue" is derived from the due date, never stored.
export const caseStatuses = ['new', 'notified', 'seen', 'in_progress', 'responded', 'under_review', 'needs_completion', 'resolved', 'closed', 'escalated'];
export const finished = ['resolved', 'closed'];
const answerable = ['new', 'notified', 'seen', 'in_progress', 'needs_completion', 'escalated'];
const reviewable = ['responded', 'under_review'];

// Contractor response options (section 9-د).
export const responseKinds = ['seen', 'in_progress', 'corrected', 'clarification', 'objection', 'extension'];
const responseNext = { seen: 'seen', in_progress: 'in_progress', corrected: 'responded', clarification: 'responded', objection: 'responded', extension: 'responded' };

export const stages = ['الشروع في البناء', 'أعمال الحفر', 'الأساسات', 'الهيكل الإنشائي', 'الأعمال المعمارية', 'التشطيبات', 'إتمام الأعمال'];
export const checklist = ['إجراءات الشروع في البناء', 'سداد مبلغ التأمين', 'الالتزام بالمخططات المعتمدة', 'الالتزام بالاشتراطات الفنية', 'سلامة الموقع والسياج', 'اللوحة التعريفية للمشروع'];
export const checkStates = ['مستوفى', 'غير مستوفى', 'لا ينطبق', 'تعذّر التحقق'];

// Who may record which action.
export const actions = {
  engineer: ['visit', 'note', 'alert', 'warning', 'violation', 'stop', 'followup', 'approve', 'reject', 'request_info', 'verify_visit', 'close', 'escalate', 'extend', 'message'],
  contractor: ['response', 'message'],
  consultant: ['report', 'stage', 'message'],
  owner: ['inquiry', 'rating', 'message']
};
// Actions that must point at an existing case, and the case states they accept.
const linkedRules = {
  response: { from: answerable },
  approve: { from: reviewable, next: 'resolved' },
  reject: { from: reviewable, next: 'needs_completion' },
  request_info: { from: [...reviewable, ...answerable], next: 'needs_completion' },
  verify_visit: { from: [...reviewable, 'resolved'], next: 'under_review' },
  close: { from: ['resolved', 'under_review', 'responded'], next: 'closed' },
  escalate: { from: [...answerable, ...reviewable].filter(s => s !== 'escalated'), next: 'escalated' },
  extend: { from: [...answerable, ...reviewable] }
};
export const linkedTypes = Object.keys(linkedRules);

export function textField(data, name, max, required = false) {
  const v = data[name];
  if (v != null && typeof v !== 'string' && typeof v !== 'number') throw new Problem(400, 'قيمة الحقل غير صالحة.');
  const s = v == null ? '' : String(v).trim();
  if (s.length > max || (required && !s)) throw new Problem(400, 'راجع الحقول المطلوبة وطول النص.');
  return s;
}
function choice(data, name, list, fallback) {
  const v = textField(data, name, 60);
  if (!v) return fallback;
  if (!list.includes(v)) throw new Problem(400, 'اختر قيمة صالحة من القائمة.');
  return v;
}
function dateField(data, name) {
  const v = textField(data, name, 10);
  if (!v) return null;
  if (!/^\d{4}-\d\d-\d\d$/.test(v) || Number.isNaN(Date.parse(v + 'T00:00:00Z')) || new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) !== v) throw new Problem(400, 'تاريخ غير صالح.');
  return v;
}
function numberField(data, name, min, max) {
  if (data[name] == null || data[name] === '') return null;
  const n = Number(data[name]);
  if (!Number.isFinite(n) || n < min || n > max) throw new Problem(400, 'قيمة رقمية غير صالحة.');
  return n;
}

export const permitStatuses = ['سارية', 'منتهية', 'موقوفة'];
export const yesNo = { startRequest: ['مقدم', 'غير مقدم'], startApproval: ['معتمد', 'قيد المراجعة', 'غير معتمد'], insurance: ['مسدد', 'غير مسدد'], documents: ['مكتملة', 'غير مكتملة'] };
export const permitTypes = ['إباحة بناء جديد', 'إباحة إضافة', 'إباحة تعديل', 'إباحة هدم وإعادة بناء'];
const textKeys = ['area', 'plot', 'square', 'surveyNo', 'permitType', 'owner', 'ownerPhone', 'contractor', 'contractorCR', 'contractorPhone', 'consultant', 'consultantLicense', 'consultantPhone', 'buildingType', 'use'];

export function projectInput(data) {
  const mandatory = k => textField(data, k, 150, true);
  const wilaya = mandatory('wilaya');
  if (!wilayas.includes(wilaya)) throw new Problem(400, 'اختر ولاية من محافظة البريمي.');
  const lat = numberField(data, 'lat', -90, 90), lng = numberField(data, 'lng', -180, 180);
  if ((lat === null) !== (lng === null)) throw new Problem(400, 'أدخل إحداثيي الموقع معًا.');
  const permit = mandatory('permit').toUpperCase();
  if (!/^[A-Z0-9-]{2,40}$/.test(permit)) throw new Problem(400, 'رقم الإباحة يتكون من حروف لاتينية وأرقام وشرطات.');
  const issued = dateField(data, 'permitIssued'), expiry = dateField(data, 'permitExpiry');
  if (issued && expiry && expiry < issued) throw new Problem(400, 'تاريخ انتهاء الإباحة يسبق تاريخ إصدارها.');
  return {
    name: mandatory('name'), permit, wilaya, lat, lng, demo: permit.startsWith('DEMO-'),
    ...Object.fromEntries(textKeys.map(k => [k, textField(data, k, 150)])),
    workDescription: textField(data, 'workDescription', 600),
    floors: numberField(data, 'floors', 0, 200), builtArea: numberField(data, 'builtArea', 0, 1e7),
    permitIssued: issued, permitExpiry: expiry,
    permitStatus: choice(data, 'permitStatus', permitStatuses, 'سارية'),
    startRequest: choice(data, 'startRequest', yesNo.startRequest, 'غير مقدم'),
    startApproval: choice(data, 'startApproval', yesNo.startApproval, 'غير معتمد'),
    insurance: choice(data, 'insurance', yesNo.insurance, 'غير مسدد'),
    documents: choice(data, 'documents', yesNo.documents, 'غير مكتملة'),
    stage: choice(data, 'stage', stages, stages[0]),
    progress: numberField(data, 'progress', 0, 100) ?? 0
  };
}

// ---- Access ----
// A member's role comes from the email the engineer shared the project with. Demo projects
// belong to their creator, who can open them through any of the four portals.
export function roleOf(p, u, portal) {
  if (!p) return null;
  if (p.creator === u.uid) return p.demo && roles.includes(portal) ? portal : 'engineer';
  const member = u.verified ? p.roles?.[u.email] || null : null;
  if (member) return member;
  if (u.admin && !p.demo) return 'engineer';
  return null;
}
export function checkRole(p, u, portal, allowed) {
  const role = roleOf(p, u, portal);
  if (!role) throw new Problem(404, 'لم يُعثر على المشروع ضمن صلاحيات حسابك.');
  if (allowed && !allowed.includes(role)) throw new Problem(403, 'هذا الإجراء خارج صلاحياتك في المشروع.');
  return role;
}

// ---- Derived indicators ----
export function isOverdue(c, today = omanDay()) {
  return !!c.due && c.due < today && !finished.includes(c.status);
}
export function caseList(p) { return Object.entries(p.cases || {}).map(([id, c]) => ({ id, ...c })); }
const isViolation = c => c.type === 'violation' || c.type === 'stop';
const permitValid = (p, today) => p.permitStatus === 'سارية' && !(p.permitExpiry && p.permitExpiry < today);

// Procedure tracking shown to owners and contractors (sections 9-ب and 11-ب).
export function procedures(p, today = omanDay()) {
  const open = caseList(p).filter(c => !finished.includes(c.status));
  const state = done => done ? 'مكتمل' : 'غير مكتمل';
  const review = list => list.some(c => c.status === 'responded' || c.status === 'under_review');
  const track = list => review(list) ? 'يحتاج إلى مراجعة' : list.length ? 'قيد الإجراء' : 'مكتمل';
  return [
    { key: 'permit', name: 'إصدار إباحة البناء', state: permitValid(p, today) ? 'مكتمل' : 'يحتاج إلى مراجعة' },
    { key: 'start', name: 'تقديم طلب الشروع في البناء', state: state(p.startRequest === 'مقدم') },
    { key: 'insurance', name: 'سداد مبلغ التأمين', state: state(p.insurance === 'مسدد') },
    { key: 'documents', name: 'استكمال المستندات المطلوبة', state: state(p.documents === 'مكتملة') },
    { key: 'notes', name: 'معالجة الملاحظات والإنذارات', state: track(open.filter(c => !isViolation(c))) },
    { key: 'violations', name: 'معالجة المخالفات الفنية', state: track(open.filter(isViolation)) },
    { key: 'completion', name: 'استكمال إجراءات إتمام الأعمال', state: p.stage === 'إتمام الأعمال' ? (p.progress >= 100 && !open.length ? 'مكتمل' : 'قيد الإجراء') : 'غير مكتمل' }
  ];
}

// Rule-based priority (section 13-د). Every point added comes with the reason shown to the engineer.
export function priority(p, today = omanDay()) {
  const reasons = [];
  let score = 0;
  const add = (points, reason) => { score += points; reasons.push(reason); };
  const all = caseList(p), open = all.filter(c => !finished.includes(c.status));
  const weight = { 'منخفضة': 1, 'متوسطة': 2, 'مرتفعة': 3 };
  const openViolations = open.filter(isViolation);
  if (openViolations.length) add(openViolations.reduce((s, c) => s + 3 * (weight[c.severity] || 2), 0), openViolations.length + ' مخالفة قائمة');
  if (open.some(c => c.type === 'stop')) add(6, 'توصية قائمة بإيقاف الأعمال');
  const overdue = open.filter(c => isOverdue(c, today)).length;
  if (overdue) add(overdue * 5, overdue + ' إجراء متأخر عن المعالجة');
  const past = all.filter(c => isViolation(c) && finished.includes(c.status)).length;
  if (past >= 2) add(3, 'تكرار مخالفات سابقة (' + past + ')');
  if (p.startRequest !== 'مقدم') add(3, 'لم يُقدَّم طلب الشروع في البناء');
  if (p.insurance !== 'مسدد') add(2, 'لم يُسدَّد مبلغ التأمين');
  if (!permitValid(p, today)) add(4, 'الإباحة غير سارية');
  else if (p.permitExpiry && Date.parse(p.permitExpiry) - Date.parse(today) <= 30 * DAY) add(1, 'الإباحة تنتهي خلال ٣٠ يومًا');
  if (!p.lastVisit) add(3, 'لم تُسجَّل زيارة ميدانية بعد');
  else {
    const days = Math.floor((Date.parse(today) - Date.parse(p.lastVisit.slice(0, 10))) / DAY);
    if (days > 30) add(2, 'مضى ' + days + ' يومًا على آخر زيارة');
  }
  const level = score >= 10 ? 'مرتفعة' : score >= 5 ? 'متوسطة' : 'منخفضة';
  return { score, level, reasons };
}

// Map colour (section 8-ز). Text labels accompany colour everywhere it is shown.
export function mapTone(p, today = omanDay()) {
  const open = caseList(p).filter(c => !finished.includes(c.status));
  if (!p.lastVisit || p.lat == null) return 'grey';
  if (priority(p, today).level === 'مرتفعة') return 'red';
  if (open.some(isViolation)) return 'orange';
  if (open.length) return 'yellow';
  return 'green';
}
// Compliance: share of recorded cases that were treated (60%) and of start-up procedures completed (40%).
export function compliance(p, today = omanDay()) {
  const all = caseList(p), steps = procedures(p, today).slice(1, 4);
  const treated = all.length ? all.filter(c => finished.includes(c.status)).length / all.length : 1;
  const done = steps.filter(s => s.state === 'مكتمل').length / steps.length;
  return Math.round((treated * 0.6 + done * 0.4) * 100);
}
export function projectStatus(p, today = omanDay()) {
  const open = caseList(p).filter(c => !finished.includes(c.status));
  if (open.some(isViolation)) return 'يتطلب معالجة';
  if (!open.length && procedures(p, today).slice(0, 4).every(s => s.state === 'مكتمل')) return 'مستوفٍ';
  return 'قيد المتابعة';
}

const hidden = ['creator', 'creatorEmail', 'roles', 'recipients', 'visitsBy', 'visitDates', 'counter'];
export function view(p, u, portal, today = omanDay()) {
  const role = checkRole(p, u, portal);
  const visible = Object.fromEntries(Object.entries(p).filter(([k]) => !hidden.includes(k)));
  const cases = caseList(p).map(c => ({ ...c, overdue: isOverdue(c, today) })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const open = cases.filter(c => !finished.includes(c.status));
  return {
    ...visible, cases, role, status: projectStatus(p, today), procedures: procedures(p, today),
    priority: role === 'engineer' ? priority(p, today) : null, tone: mapTone(p, today), compliance: compliance(p, today),
    open: open.length, overdue: open.filter(c => c.overdue).length
  };
}
// What anyone may see without signing in, for instance after scanning the site board (section 6).
// No personal data: the owner's name is masked and violations are counted, never described.
export function maskName(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '';
  return words.length === 1 ? words[0].slice(0, 1) + '***' : words[0] + ' ***';
}
export function publicView(p, today = omanDay()) {
  const open = caseList(p).filter(c => !finished.includes(c.status));
  const steps = Object.fromEntries(procedures(p, today).map(x => [x.key, x.state]));
  return {
    name: p.name, permit: p.permit, wilaya: p.wilaya, area: p.area || '', buildingType: p.buildingType || '',
    stage: p.stage, progress: p.progress ?? 0, permitValid: permitValid(p, today), status: projectStatus(p, today), demo: !!p.demo,
    sheet: {
      permitType: p.permitType || '', permitIssued: p.permitIssued || null, permitExpiry: p.permitExpiry || null, permitStatus: p.permitStatus || '',
      workDescription: p.workDescription || '', use: p.use || '', floors: p.floors ?? null, builtArea: p.builtArea ?? null,
      governorate: 'البريمي', plot: p.plot || '', square: p.square || '', surveyNo: p.surveyNo || '', lat: p.lat ?? null, lng: p.lng ?? null,
      owner: maskName(p.owner),
      contractor: p.contractor || '', contractorCR: p.contractorCR || '', contractorPhone: p.contractorPhone || '',
      consultant: p.consultant || '', consultantLicense: p.consultantLicense || '', consultantPhone: p.consultantPhone || '',
      startRequest: p.startRequest || '', startApproval: p.startApproval || '', insurance: p.insurance || '',
      openWarnings: open.filter(c => !isViolation(c) && c.type !== 'note').length, openViolations: open.filter(isViolation).length,
      treatment: steps.violations
    }
  };
}

export function newProject(input, u, id, updatedAt = now()) {
  return {
    ...input, id, updatedAt, createdAt: updatedAt, creator: u.uid, creatorEmail: u.email, roles: {}, recipients: [],
    cases: {}, visits: 0, lastVisit: null, visitsBy: {}, counter: 0, ratings: { count: 0, quality: 0, ease: 0 }
  };
}

// ---- Events ----
export function eventInput(data, u) {
  const type = textField(data, 'type', 20, true);
  if (!Object.values(actions).flat().includes(type)) throw new Problem(400, 'نوع الإجراء غير معروف.');
  const e = {
    id: crypto.randomUUID(), type, body: textField(data, 'body', 8000, type !== 'rating'), ref: textField(data, 'ref', 100) || null,
    author: u.displayName, authorUid: u.uid || null, createdAt: now(), attachment: null, mime: null
  };
  if (caseTypes.includes(type)) {
    Object.assign(e, {
      category: textField(data, 'category', 120, type !== 'note'), classification: textField(data, 'classification', 120),
      article: textField(data, 'article', 200), severity: choice(data, 'severity', severities, 'متوسطة'),
      remedy: textField(data, 'remedy', 1000, ['warning', 'violation', 'stop'].includes(type)),
      due: dateField(data, 'due'), status: 'notified'
    });
    if (['warning', 'violation', 'stop'].includes(type) && !e.due) throw new Problem(400, 'حدّد المدة المحددة للمعالجة.');
  }
  if (type === 'visit') {
    Object.assign(e, {
      visitNo: null, visitKind: textField(data, 'visitKind', 60, true), stage: choice(data, 'stage', stages, null),
      result: textField(data, 'result', 80, true), required: textField(data, 'required', 300),
      lat: numberField(data, 'lat', -90, 90), lng: numberField(data, 'lng', -180, 180),
      checks: Object.fromEntries(checklist.map((c, i) => [c, choice(data, 'check' + i, checkStates, 'تعذّر التحقق')]))
    });
    if (!e.stage) throw new Problem(400, 'اختر المرحلة الإنشائية الحالية.');
  }
  if (type === 'response') {
    e.kind = choice(data, 'kind', responseKinds, null);
    if (!e.kind) throw new Problem(400, 'اختر نوع الرد.');
  }
  if (type === 'stage') {
    e.stage = choice(data, 'stage', stages, null); e.progress = numberField(data, 'progress', 0, 100);
    if (!e.stage || e.progress == null) throw new Problem(400, 'اختر المرحلة ونسبة الإنجاز.');
  }
  if (type === 'rating') {
    e.quality = numberField(data, 'quality', 1, 5); e.ease = numberField(data, 'ease', 1, 5);
    if (!Number.isInteger(e.quality) || !Number.isInteger(e.ease)) throw new Problem(400, 'اختر تقييمًا من ١ إلى ٥.');
  }
  if (type === 'inquiry') e.status = 'open';
  if (type === 'followup' || type === 'verify_visit') e.scheduled = dateField(data, 'scheduled');
  if (type === 'extend') { e.due = dateField(data, 'due'); if (!e.due) throw new Problem(400, 'حدّد الموعد الجديد للمعالجة.'); }
  return e;
}

const caseRef = (p, n, t) => 'MIM-' + t.slice(0, 4) + '-' + String(p.permit).replace(/[^A-Z0-9]/g, '').slice(-6) + '-' + String(n).padStart(3, '0');

// Applies one event to the project. Returns the project patch (Firestore field paths) and the patch
// for the linked case or inquiry event. Throws Problem when the role or the case state forbids it.
export function transition(project, event, related, user, portal) {
  const role = checkRole(project, user, portal);
  if (!actions[role].includes(event.type)) throw new Problem(403, 'هذا الإجراء خارج صلاحياتك في المشروع.');
  const t = event.createdAt, type = event.type, patch = { updatedAt: t }, cases = project.cases || {};
  let relatedPatch = null;
  const setCase = (id, field, value) => { patch['cases.' + id + '.' + field] = value; };
  if (type === 'visit') {
    patch.visits = (project.visits || 0) + 1; patch.lastVisit = t; event.visitNo = patch.visits; patch.stage = event.stage;
    patch.visitDates = [...(project.visitDates || []), t].slice(-200);
    const by = { ...(project.visitsBy || {}) }, who = event.authorUid || 'unknown';
    by[who] = { name: event.author, count: (by[who]?.count || 0) + 1 }; patch.visitsBy = by;
  }
  if (caseTypes.includes(type)) {
    if (Object.keys(cases).length >= 300) throw new Problem(400, 'بلغ المشروع الحد الأقصى للحالات المسجلة.');
    patch.counter = (project.counter || 0) + 1; event.refNo = caseRef(project, patch.counter, t);
    patch['cases.' + event.id] = { type, refNo: event.refNo, category: event.category, severity: event.severity, due: event.due, status: event.status, createdAt: t, firstResponseAt: null, resolvedAt: null, closedAt: null };
  }
  if (type === 'stage') { patch.stage = event.stage; patch.progress = event.progress; }
  if (type === 'rating') {
    const r = project.ratings || { count: 0, quality: 0, ease: 0 };
    patch.ratings = { count: r.count + 1, quality: r.quality + event.quality, ease: r.ease + event.ease };
  }
  if (linkedTypes.includes(type)) {
    const c = cases[event.ref];
    if (!c) throw new Problem(400, 'اختر الحالة المرتبطة بالإجراء.');
    if (!linkedRules[type].from.includes(c.status)) throw new Problem(409, 'تغيّرت حالة هذا الإجراء. حدّث السجل وحاول مجددًا.');
    let next = linkedRules[type].next;
    if (type === 'response') {
      next = event.kind === 'seen' && !['new', 'notified'].includes(c.status) ? c.status : responseNext[event.kind];
      if (!c.firstResponseAt) setCase(event.ref, 'firstResponseAt', t);
    }
    if (type === 'extend') { if (c.due && event.due <= c.due) throw new Problem(400, 'اختر مهلة لاحقة للمهلة الحالية.'); next = c.status; setCase(event.ref, 'due', event.due); }
    if (next === 'resolved') setCase(event.ref, 'resolvedAt', t);
    if (next === 'closed') { setCase(event.ref, 'closedAt', t); if (!c.resolvedAt) setCase(event.ref, 'resolvedAt', t); }
    setCase(event.ref, 'status', next);
    relatedPatch = { status: next, ...(type === 'extend' ? { due: event.due } : {}) };
    event.fromStatus = c.status; event.toStatus = next;
  } else if (event.ref) {
    // Reports and messages may point at a case; engineer messages may answer an owner's inquiry.
    if (cases[event.ref]) {
      if (type === 'report' && cases[event.ref].status === 'responded') {
        // The consultant reviewed the contractor's treatment. Approval stays with the municipality.
        setCase(event.ref, 'status', 'under_review'); relatedPatch = { status: 'under_review' };
        event.fromStatus = 'responded'; event.toStatus = 'under_review';
      }
    } else if (related?.type === 'inquiry' && type === 'message') {
      if (role === 'engineer' && related.status === 'open') relatedPatch = { status: 'answered' };
    } else throw new Problem(400, 'المرجع المرتبط غير موجود.');
  }
  return { patch, relatedPatch, role };
}

// Who is told about an event (sections 8-هـ and 14).
export function audience(type, actorRole) {
  if (['note', 'alert', 'warning', 'violation', 'stop', 'approve', 'reject', 'request_info', 'verify_visit', 'close', 'escalate', 'extend', 'followup'].includes(type)) return ['contractor', 'consultant', 'owner'];
  if (type === 'response') return ['engineer', 'consultant', 'owner'];
  if (type === 'report') return ['engineer', 'contractor', 'owner'];
  if (type === 'inquiry' || type === 'rating') return ['engineer'];
  return roles.filter(r => r !== actorRole);
}

export function uploadedFile(bytes, filename) {
  let mime, ext;
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) { mime = 'image/jpeg'; ext = 'jpg'; }
  else if ([137, 80, 78, 71, 13, 10, 26, 10].every((n, i) => bytes[i] === n)) { mime = 'image/png'; ext = 'png'; }
  else if (bytes.subarray(0, 5).toString() === '%PDF-') { mime = 'application/pdf'; ext = 'pdf'; }
  else throw new Problem(400, 'المرفق يجب أن يكون صورة JPG أو PNG أو ملف PDF.');
  return { mime, name: (filename.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 85) || 'مرفق') + '.' + ext };
}

// Simulated unified technical-licensing registry (section 5). Clearly marked as demo data.
// Fields added later (permit type, approved works, survey drawing, commercial register, licence).
export function registryExtras(i, startRequest) {
  return {
    permitType: ['إباحة بناء جديد', 'إباحة بناء جديد', 'إباحة إضافة', 'إباحة بناء جديد', 'إباحة هدم وإعادة بناء', 'إباحة بناء جديد'][i],
    workDescription: [
      'إنشاء فيلا سكنية من طابقين مع ملحق خدمات وسور خارجي وفق المخططات المعتمدة.',
      'إنشاء مجلس عام من طابق واحد مع دورات مياه ومواقف للسيارات.',
      'إضافة غرفتين وحمام في الطابق الأرضي لمنزل قائم.',
      'إنشاء مجمع تجاري من ثلاثة طوابق يضم محلات في الأرضي ومكاتب في الطوابق العليا.',
      'هدم مستودع قائم وإعادة بنائه بهيكل معدني ومساحة تخزين مفتوحة.',
      'إنشاء عمارة سكنية من أربعة طوابق تضم اثنتي عشرة شقة ومواقف أرضية.'
    ][i],
    surveyNo: 'RS-' + (2024 + (i % 2)) + '-' + String(4410 + i * 37),
    contractorCR: String(1182000 + i * 4137), consultantLicense: 'ENG-BR-' + String(305 + i * 11),
    startApproval: startRequest !== 'مقدم' ? 'غير معتمد' : [0, 1, 3, 5].includes(i) ? 'معتمد' : 'قيد المراجعة'
  };
}
const ahead = d => omanDay(Date.now() + d * DAY);
export function permits() {
  return [
    ['DEMO-3101', 'مبنى سكني بالخضراء', 'البريمي', 'الخضراء', '١١٤', '٧', 24.248, 55.800, 'سكني', 'فيلا سكنية', 2, 420, -200, 530, 'مقدم', 'مسدد', 'مكتملة'],
    ['DEMO-3102', 'مجلس أهلي بمحضة', 'محضة', 'مركز الولاية', '٢١٦', '٣', 24.398, 55.974, 'اجتماعي', 'مجلس عام', 1, 610, -320, 410, 'مقدم', 'مسدد', 'مكتملة'],
    ['DEMO-3103', 'وحدة سكنية بالسنينة', 'السنينة', 'مركز الولاية', '٣١٥', '٢', 23.648, 55.914, 'سكني', 'منزل', 1, 280, -60, 20, 'غير مقدم', 'غير مسدد', 'غير مكتملة'],
    ['DEMO-3104', 'مجمع تجاري بالسعرة', 'البريمي', 'السعرة', '٤٠٢', '١١', 24.233, 55.763, 'تجاري', 'محلات ومكاتب', 3, 1850, -410, 320, 'مقدم', 'مسدد', 'مكتملة'],
    ['DEMO-3105', 'مستودع صناعي بالعقدة', 'البريمي', 'العقدة', '٥٠٩', '١٤', 24.205, 55.842, 'صناعي', 'مستودع', 1, 2400, -150, 580, 'مقدم', 'غير مسدد', 'غير مكتملة'],
    ['DEMO-3106', 'عمارة سكنية بمحضة', 'محضة', 'الروضة', '٦١٣', '٥', 24.412, 55.951, 'سكني', 'شقق سكنية', 4, 1320, -500, 230, 'مقدم', 'مسدد', 'مكتملة']
  ].map(([permit, name, wilaya, area, plot, square, lat, lng, buildingType, use, floors, builtArea, issued, expires, startRequest, insurance, documents], i) => ({
    permit, name, wilaya, area, plot, square, lat, lng, buildingType, use, floors, builtArea,
    permitIssued: ahead(issued), permitExpiry: ahead(expires), permitStatus: 'سارية', startRequest, insurance, documents, ...registryExtras(i, startRequest),
    owner: 'مالك تجريبي ' + (i + 1), ownerPhone: '+968 9000 00' + (10 + i),
    contractor: ['مؤسسة الواحة للمقاولات', 'شركة الجبل الأخضر للإنشاءات', 'مؤسسة السنينة للمقاولات'][i % 3] + ' (تجريبي)', contractorPhone: '+968 9100 00' + (10 + i),
    consultant: ['مكتب البريمي الهندسي', 'مكتب محضة للاستشارات'][i % 2] + ' (تجريبي)', consultantPhone: '+968 9200 00' + (10 + i),
    stage: stages[[3, 5, 0, 4, 2, 6][i]], progress: [45, 80, 5, 60, 25, 96][i], demo: true
  }));
}
