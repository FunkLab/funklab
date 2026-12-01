/* FUNKLAB · the contact form ("let's make fun"): checks an enquiry and sends it by email through Resend.
   The form posts to /site/contact (vercel.json sends it here), because the site's cookie is kept to /site.
   - FUNKLAB_RESEND_API_KEY: the Resend key (Vercel, Sensitive). Never sent to the browser.
   - FUNKLAB_CONTACT_TO: where enquiries go. A variable, so the address is not in this public code.
   - FUNKLAB_CONTACT_FROM (optional): the sender. Until funklabtlv.com is verified in Resend it is Resend's own
     onboarding@resend.dev, which may only send to the Resend account's own address.
   - FUNKLAB_RESEND_API: only for local tests (a stand-in Resend, tools/mock_resend.mjs).
   While the new site is locked, only a visitor with the site's cookie (or the editor's) can send.
   Spam: a hidden field people never fill, a form filled faster than a person could, and at most 5 enquiries per
   10 minutes from one address get a calm "sent" answer and nothing is sent. Nothing personal goes to the logs. */
import { admin, readCookie, site } from './_lib/session.js';

const LIMITS = { names: 120, place: 160, contact: 160, msg: 2000 };
const MAX_BODY = 8 * 1024;
const recent = new Map();          // address -> times of its enquiries (per running instance: a best effort)

function json(status, data) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' }
  });
}
// one line: no control characters, spaces collapsed; the details keep their line breaks
const line = (v, max) => (typeof v === 'string' ? v : '').replace(/[\p{C}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const block = (v, max) => (typeof v === 'string' ? v : '').replace(/\r\n?/g, '\n').replace(/[^\P{C}\n]/gu, ' ')
  .split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const isPhone = (v) => /^[+\d\s().\-]+$/.test(v) && (v.match(/\d/g) || []).length >= 7;

function tooMany(ip) {
  const now = Date.now(), list = (recent.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  list.push(now);
  recent.set(ip, list);
  if (recent.size > 5000) recent.clear();
  return list.length > 5;
}

export async function POST(request) {
  const origin = request.headers.get('origin');
  let same = false;
  try { same = !!origin && new URL(origin).host === request.headers.get('host'); } catch { same = false; }
  if (!same) return json(403, { error: 'Forbidden.' });
  if (!(request.headers.get('content-type') || '').startsWith('application/json')) return json(415, { error: 'Expected JSON.' });
  const cookies = request.headers.get('cookie');
  if (!site.validToken(readCookie(cookies, site.COOKIE)) && !admin.validToken(readCookie(cookies, admin.COOKIE))) {
    return json(401, { error: 'Please sign in again.' });
  }
  const text = await request.text();
  if (text.length > MAX_BODY) return json(413, { error: 'Too much data.' });
  let d;
  try { d = JSON.parse(text || '{}'); } catch { return json(400, { error: 'Invalid request.' }); }
  if (d === null || typeof d !== 'object' || Array.isArray(d)) return json(400, { error: 'Invalid request.' });

  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  // spam: answered as if sent, so a robot learns nothing
  if (line(d.website, 200) || !(Number(d.t) >= 2500) || tooMany(ip)) return json(200, { ok: true });

  const f = { names: line(d.names, LIMITS.names), date: line(d.date, 10), place: line(d.place, LIMITS.place),
              contact: line(d.contact, LIMITS.contact), msg: block(d.msg, LIMITS.msg) };
  for (const k of ['names', 'date', 'place', 'contact']) if (!f[k]) return json(422, { error: 'Missing.', field: k });
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(f.date);
  const when = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
  const year = new Date().getUTCFullYear();
  if (!when || when.getUTCDate() !== +m[3] || +m[1] < year - 1 || +m[1] > year + 10) return json(422, { error: 'Invalid.', field: 'date' });
  const email = EMAIL.test(f.contact);
  if (!email && !isPhone(f.contact)) return json(422, { error: 'Invalid.', field: 'contact' });

  const key = process.env.FUNKLAB_RESEND_API_KEY || '', to = (process.env.FUNKLAB_CONTACT_TO || '').trim();
  if (key.length < 10 || !EMAIL.test(to)) {
    console.error('contact form: sending is not set up (FUNKLAB_RESEND_API_KEY / FUNKLAB_CONTACT_TO)');
    return json(503, { error: 'Not set up.' });
  }
  const from = (process.env.FUNKLAB_CONTACT_FROM || '').trim() || 'FUNKLAB <onboarding@resend.dev>';
  const day = `${m[3]}.${m[2]}.${m[1]}`;
  const he = d.lang === 'he';
  const body = [
    'פנייה חדשה מהטופס באתר FUNKLAB', '',
    `שם: ${f.names}`, `תאריך: ${day}`, `מקום: ${f.place}`, `טלפון או מייל: ${f.contact}`,
    ...(f.msg ? ['', 'פרטים:', f.msg] : []), '',
    `נשלח מהאתר funklabtlv.com${he ? ', מהגרסה בעברית' : ', מהגרסה באנגלית'}.`,
    email ? 'אפשר לענות ישר למייל הזה, והתשובה תגיע לפונה.' : 'הפונה השאיר/ה טלפון, אז חוזרים אליו/ה בטלפון או בוואטסאפ.'
  ].join('\n');
  const mail = { from, to: [to], subject: line(`פנייה מהאתר: ${f.names} · ${day} · ${f.place}`, 200), text: body };
  if (email) mail.reply_to = f.contact;

  try {
    const api = (process.env.FUNKLAB_RESEND_API || 'https://api.resend.com').replace(/\/+$/, '');
    const r = await fetch(`${api}/emails`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'User-Agent': 'funklab-contact-form' },
      body: JSON.stringify(mail)
    });
    if (!r.ok) {
      console.error(`contact form: Resend answered ${r.status}`);
      return json(502, { error: 'Not sent.' });
    }
  } catch (e) {
    console.error('contact form: Resend could not be reached');
    return json(502, { error: 'Not sent.' });
  }
  return json(200, { ok: true });
}
