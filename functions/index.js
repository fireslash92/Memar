import { onRequest } from 'firebase-functions/v2/https';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { createStore } from './store.js';
import { Problem, uploadedFile } from './model.js';

if (!getApps().length) initializeApp();
const store = createStore(getFirestore(), () => getStorage().bucket());
const maxFile = 5 * 1024 * 1024;

async function parse(req) {
  const content = req.get('Content-Type') || '';
  if (content.includes('multipart/form-data')) {
    if (!req.rawBody?.length || req.rawBody.length > maxFile + 32768) throw new Problem(413, 'الحد الأقصى للمرفق ٥ ميغابايت.');
    let form;
    try { form = await new Response(req.rawBody, { headers: { 'Content-Type': content } }).formData(); } catch { throw new Problem(400, 'تعذّرت قراءة المرفق.'); }
    const file = form.get('file'), values = Object.fromEntries([...form].filter(([k, v]) => k !== 'file' && typeof v === 'string'));
    if (file && typeof file !== 'string' && file.size) {
      if (file.size > maxFile) throw new Problem(413, 'الحد الأقصى للمرفق ٥ ميغابايت.');
      const bytes = Buffer.from(await file.arrayBuffer());
      return { values, upload: { bytes, ...uploadedFile(bytes, file.name) } };
    }
    return { values, upload: null };
  }
  if (!content.includes('application/json')) throw new Problem(415, 'نوع البيانات غير مدعوم.');
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) throw new Problem(400, 'الطلب غير صالح.');
  return { values: req.body, upload: null };
}
async function identity(req) {
  const match = /^Bearer (\S+)$/i.exec(req.get('Authorization') || '');
  if (!match) throw new Problem(401, 'سجّل الدخول لفتح مساحة العمل.');
  let token;
  try { token = await getAuth().verifyIdToken(match[1], true); } catch { throw new Problem(401, 'انتهت جلسة الدخول أو تعذّر التحقق منها.'); }
  if (!token.email || !token.email_verified) throw new Problem(403, 'أكّد بريدك الإلكتروني ثم سجّل الدخول مجددًا.');
  return { uid: token.uid, email: token.email.toLowerCase().trim(), verified: true, displayName: token.name || token.email };
}

export const api = onRequest({
  region: 'us-central1', memory: '256MiB', maxInstances: 10, timeoutSeconds: 60,
  cors: ['https://fireslash92.github.io', /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/],
  invoker: 'public'
}, async (req, res) => {
  res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  try {
    const parts = req.path.split('/').filter(Boolean);
    // Emulator and production both strip the function name. The optional api prefix also supports a same-origin proxy.
    if (parts[0] === 'api') parts.shift();
    const [group, id, section, eventId] = parts, m = req.method;
    let result, status = 200;
    // Public routes: building card after a QR scan or a permit search. No personal data.
    if (group === 'public' && m === 'GET') {
      if (id === 'projects' && section) result = await store.publicProject(section);
      else if (id === 'permits' && section) result = await store.publicPermit(decodeURIComponent(section));
      else throw new Problem(404, 'المسار غير متاح.');
      return res.status(200).json(result);
    }
    const u = await identity(req), portal = String(req.get('X-Mimar-Portal') || req.query.portal || '');
    if (group === 'me' && parts.length === 1 && m === 'GET') result = await store.me(u);
    else if (group === 'projects' && parts.length === 1 && m === 'GET') result = await store.list(u, portal);
    else if (group === 'projects' && parts.length === 1 && m === 'POST') { result = await store.create((await parse(req)).values, u); status = 201; }
    else if (group === 'projects' && parts.length === 2 && m === 'GET') result = await store.read(id, u, portal);
    else if (group === 'projects' && parts.length === 2 && m === 'PATCH') result = await store.edit(id, u, portal, (await parse(req)).values);
    else if (group === 'projects' && parts.length === 3 && section === 'members' && ['POST', 'DELETE'].includes(m)) result = await store.member(id, u, portal, (await parse(req)).values, m === 'DELETE');
    else if (group === 'projects' && parts.length === 3 && section === 'events' && m === 'POST') { const { values, upload } = await parse(req); result = await store.addEvent(id, u, portal, values, upload); status = 201; }
    else if (group === 'projects' && parts.length === 4 && section === 'files' && m === 'GET') {
      const { bytes, mime, name } = await store.download(id, eventId, u, portal);
      res.set({ 'Content-Type': mime, 'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(name) });
      return res.status(200).send(bytes);
    }
    else if (group === 'notifications' && parts.length === 1 && m === 'GET') result = await store.notifications(u, portal);
    else if (group === 'notifications' && parts.length === 1 && m === 'POST') result = await store.markRead(u, (await parse(req)).values);
    else if (group === 'permits' && parts.length === 1 && m === 'GET') result = await store.permitLookup(req.query.permit);
    else if (group === 'reports' && parts.length === 1 && m === 'GET') result = await store.reports(u, portal, { wilaya: String(req.query.wilaya || '') });
    else if (group === 'staff' && parts.length === 1 && m === 'GET') result = await store.staff(u);
    else if (group === 'staff' && parts.length === 1 && ['POST', 'DELETE'].includes(m)) result = await store.setStaff(u, (await parse(req)).values, m === 'DELETE');
    else throw new Problem(404, 'المسار غير متاح.');
    return res.status(status).json(result);
  } catch (error) {
    if (error instanceof Problem) return res.status(error.status).json({ error: error.message });
    console.error('Mimar server request failed', error.code || error.name, error.message);
    return res.status(500).json({ error: 'تعذّر إتمام الطلب. حاول مرة أخرى.' });
  }
});
