import test from 'node:test';
import assert from 'node:assert/strict';
import { transition, roleOf, key, view, publicView, uploadedFile, projectInput, eventInput, newProject, priority, mapTone, procedures, permits, audience, omanDay } from '../model.js';

const engineer = { uid: 'u1', email: 'engineer@example.org', verified: true, displayName: 'م. سالم' };
const builder = { uid: 'u2', email: 'builder@example.org', verified: true, displayName: 'المقاول' };
const owner = { uid: 'u3', email: 'owner@example.org', verified: true, displayName: 'المالك' };
const stranger = { uid: 'u4', email: 'someone@example.org', verified: true, displayName: 'زائر' };

function project(extra = {}) {
  const p = newProject(projectInput({ name: 'مبنى', permit: 'BR-1', wilaya: 'البريمي', startRequest: 'مقدم', insurance: 'مسدد', documents: 'مكتملة' }), engineer, 'p1', '2026-01-01T00:00:00.000Z');
  p.members = { [key(builder.email)]: { role: 'contractor', email: builder.email }, [key(owner.email)]: { role: 'owner', email: owner.email } };
  return { ...p, ...extra };
}
// Applies a transition in memory, like the store does inside a transaction.
function apply(p, e, u, portal) {
  const { patch, relatedPatch } = transition(p, e, null, u, portal);
  for (const [k, v] of Object.entries(patch)) {
    const parts = k.split('.'); let o = p;
    for (const part of parts.slice(0, -1)) o = o[part] ??= {};
    o[parts.at(-1)] = v;
  }
  return relatedPatch;
}
const ev = (data, u) => eventInput(data, u);
const violation = { type: 'violation', category: 'سلامة الموقع', severity: 'مرتفعة', remedy: 'استكمال السياج', due: '2030-01-01', body: 'السياج غير مكتمل' };

test('roles come from the invited verified email; demo projects follow the chosen portal', () => {
  const p = project();
  assert.equal(roleOf(p, builder), 'contractor');
  assert.equal(roleOf(p, { ...builder, verified: false }), null);
  assert.equal(roleOf(p, stranger), null);
  assert.equal(roleOf(p, engineer, 'owner'), 'engineer');
  assert.equal(roleOf({ ...p, demo: true }, engineer, 'owner'), 'owner');
  assert.equal(roleOf(p, { ...stranger, admin: true }), 'engineer');
  assert.equal(roleOf({ ...p, demo: true }, { ...stranger, admin: true }), null);
});

test('a violation follows the lifecycle: notified, seen, responded, resolved, closed', () => {
  const p = project();
  const v = ev(violation, engineer); apply(p, v, engineer);
  assert.equal(p.cases[v.id].status, 'notified');
  assert.match(p.cases[v.id].refNo, /^MIM-\d{4}-BR1-001$/);
  apply(p, ev({ type: 'response', kind: 'seen', ref: v.id, body: 'اطلعت' }, builder), builder);
  assert.equal(p.cases[v.id].status, 'seen');
  apply(p, ev({ type: 'response', kind: 'corrected', ref: v.id, body: 'صححت' }, builder), builder);
  assert.equal(p.cases[v.id].status, 'responded');
  assert.ok(p.cases[v.id].firstResponseAt);
  // The contractor cannot approve their own treatment, and cannot answer twice before the review.
  assert.throws(() => transition(p, ev({ type: 'approve', ref: v.id, body: 'x' }, builder), null, builder), /صلاحياتك/);
  assert.throws(() => transition(p, ev({ type: 'response', kind: 'corrected', ref: v.id, body: 'x' }, builder), null, builder), /تغيّرت/);
  apply(p, ev({ type: 'approve', ref: v.id, body: 'اعتماد' }, engineer), engineer);
  assert.equal(p.cases[v.id].status, 'resolved');
  apply(p, ev({ type: 'close', ref: v.id, body: 'إغلاق' }, engineer), engineer);
  assert.equal(p.cases[v.id].status, 'closed');
  assert.ok(p.cases[v.id].closedAt);
});

test('rejection asks for completion and the contractor can answer again; escalation stays open', () => {
  const p = project(), v = ev(violation, engineer); apply(p, v, engineer);
  apply(p, ev({ type: 'response', kind: 'objection', ref: v.id, body: 'اعتراض' }, builder), builder);
  apply(p, ev({ type: 'reject', ref: v.id, body: 'غير كافٍ' }, engineer), engineer);
  assert.equal(p.cases[v.id].status, 'needs_completion');
  apply(p, ev({ type: 'escalate', ref: v.id, body: 'تصعيد' }, engineer), engineer);
  assert.equal(p.cases[v.id].status, 'escalated');
  apply(p, ev({ type: 'response', kind: 'in_progress', ref: v.id, body: 'جارٍ' }, builder), builder);
  assert.equal(p.cases[v.id].status, 'in_progress');
});

test('only the engineer issues violations; the owner rates and asks', () => {
  const p = project();
  assert.throws(() => transition(p, ev(violation, builder), null, builder), /صلاحياتك/);
  assert.throws(() => transition(p, ev(violation, owner), null, owner), /صلاحياتك/);
  apply(p, ev({ type: 'rating', quality: 4, ease: 5 }, owner), owner);
  assert.deepEqual(p.ratings, { count: 1, quality: 4, ease: 5 });
  assert.throws(() => ev({ type: 'rating', quality: 9, ease: 1 }, owner));
  assert.throws(() => transition(p, ev(violation, stranger), null, stranger), /لم يُعثر/);
});

test('warnings and violations need a deadline and a remedy', () => {
  assert.throws(() => ev({ ...violation, due: '' }, engineer), /المدة/);
  assert.throws(() => ev({ ...violation, remedy: '' }, engineer));
  assert.throws(() => ev({ ...violation, due: '2026-02-30' }, engineer), /تاريخ/);
});

test('priority explains itself and the map colour follows the case state', () => {
  const today = '2026-06-01';
  const p = project({ lastVisit: '2026-05-25T08:00:00.000Z', lat: 24.2, lng: 55.8 });
  assert.equal(mapTone(p, today), 'green');
  assert.equal(mapTone({ ...p, lastVisit: null }, today), 'grey');
  const v = ev({ ...violation, severity: 'متوسطة', due: '2026-07-01' }, engineer); apply(p, v, engineer);
  assert.equal(mapTone(p, today), 'orange');
  p.cases[v.id].due = '2026-05-01';
  const pr = priority(p, today);
  assert.equal(pr.level, 'مرتفعة');
  assert.ok(pr.reasons.some(r => r.includes('متأخر')));
  assert.equal(mapTone(p, today), 'red');
});

test('procedures show what the owner must still complete', () => {
  const p = project({ insurance: 'غير مسدد' });
  const steps = Object.fromEntries(procedures(p, '2026-06-01').map(s => [s.key, s.state]));
  assert.equal(steps.insurance, 'غير مكتمل');
  assert.equal(steps.start, 'مكتمل');
  assert.equal(steps.violations, 'مكتمل');
});

test('views hide member identities; the public card hides people and violations', () => {
  const p = project();
  const v = ev(violation, engineer); apply(p, v, engineer);
  const actual = view(p, builder);
  for (const k of ['creator', 'creatorEmail', 'recipients', 'members', 'visitsBy']) assert.equal(k in actual, false);
  assert.equal(actual.priority, null);
  assert.ok(view(p, engineer).priority);
  const card = publicView(p);
  assert.equal('owner' in card || 'cases' in card || 'contractor' in card, false);
  assert.equal(card.status, 'يتطلب معالجة');
});

test('audiences: the contractor hears about violations, the engineer about responses', () => {
  assert.ok(audience('violation', 'engineer').includes('contractor'));
  assert.ok(audience('response', 'contractor').includes('engineer'));
  assert.deepEqual(audience('inquiry', 'owner'), ['engineer']);
});

test('input checks: coordinates in pairs, permit format, attachments by content', () => {
  assert.throws(() => projectInput({ permit: '01', name: 'مشروع', wilaya: 'محضة', lat: 25 }));
  assert.throws(() => projectInput({ permit: 'رقم', name: 'مشروع', wilaya: 'محضة' }));
  assert.throws(() => projectInput({ permit: 'X-1', name: 'مشروع', wilaya: 'دبي' }));
  assert.throws(() => uploadedFile(Buffer.from('<html>'), 'report.pdf'));
  assert.equal(uploadedFile(Buffer.from('%PDF-1.4'), 'report.pdf').mime, 'application/pdf');
  assert.equal(permits().length, 6);
  assert.match(omanDay(), /^\d{4}-\d\d-\d\d$/);
});
