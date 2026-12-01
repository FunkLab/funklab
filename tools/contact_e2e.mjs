// End-to-end test of the contact form's sending (api/contact.js) against vercel dev and the stand-in Resend
// (tools/mock_resend.mjs), never the real one. Reads the local test password and settings from .env.
// Run: node tools/contact_e2e.mjs http://localhost:5191 http://127.0.0.1:5198 <folder with .env>
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const [BASE, MOCK, DIR] = process.argv.slice(2);
const env = Object.fromEntries(readFileSync(join(DIR, '.env'), 'utf8').split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l))
  .map((l) => l.split(/=(.*)/s).slice(0, 2)).map(([k, v]) => [k, v.replace(/^"|"$/g, '')]));
let n = 0, fails = 0;
async function check(what, fn) {
  try { await fn(); n++; console.log('PASS', what); } catch (e) { fails++; console.log('FAIL', what, '-', e.message); }
}
const sent = async () => (await fetch(MOCK + '/sent')).json();
async function post(body, { cookie, origin = BASE, type = 'application/json' } = {}) {
  const headers = { 'Content-Type': type };
  if (origin) headers.Origin = origin;
  if (cookie) headers.Cookie = cookie;
  const r = await fetch(BASE + '/site/contact', { method: 'POST', redirect: 'manual', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });
  let json = null; try { json = await r.json(); } catch { /* not JSON */ }
  return { status: r.status, json };
}
const good = (extra = {}) => ({ names: 'דנה ויואב', date: `${new Date().getFullYear() + 1}-06-12`, place: 'גני התערוכה, תל אביב',
                                contact: 'dana@example.com', msg: 'כ-150 אורחים\nאווירה של חתונה שמחה', website: '', t: 6000, lang: 'he', ...extra });

await fetch(MOCK + '/sent', { method: 'DELETE' });
const login = await fetch(BASE + '/api/login', { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: BASE },
                                                body: 'password=' + encodeURIComponent(env.FUNKLAB_SITE_PASSWORD) });
const m = /fl_site=([^;]*)/.exec(login.headers.get('set-cookie') || '');
const SITE = m ? `fl_site=${m[1]}` : null;

await check('signed in with the local test site password', async () => { assert.ok(SITE, `login answered ${login.status}`); });
await check('refused: another site (403), not JSON (415), without the site cookie (the lock sends to /login)', async () => {
  assert.equal((await post(good(), { cookie: SITE, origin: 'https://evil.example' })).status, 403);
  assert.equal((await post(good(), { cookie: SITE, origin: null })).status, 403);
  assert.equal((await post('names=x', { cookie: SITE, type: 'application/x-www-form-urlencoded' })).status, 415);
  assert.equal((await post(good())).status, 302);
  assert.equal((await post(good(), { cookie: 'fl_site=v1.9999999999.' + 'A'.repeat(43) })).status, 302);
  assert.equal((await sent()).length, 0);
});
await check('an enquiry with an email: sent once, to the duo, with every field and a reply-to', async () => {
  const r = await post(good(), { cookie: SITE });
  assert.equal(r.status, 200, JSON.stringify(r.json)); assert.equal(r.json.ok, true);
  const s = await sent();
  assert.equal(s.length, 1);
  const mail = s[0];
  assert.deepEqual(mail.to, [env.FUNKLAB_CONTACT_TO]);
  assert.equal(mail.from, 'FUNKLAB <onboarding@resend.dev>');
  assert.equal(mail.reply_to, 'dana@example.com');
  assert.match(mail.subject, /דנה ויואב/); assert.match(mail.subject, /12\.06\./);
  for (const part of ['שם: דנה ויואב', 'מקום: גני התערוכה, תל אביב', 'טלפון או מייל: dana@example.com', 'כ-150 אורחים\nאווירה של חתונה שמחה', 'מהגרסה בעברית']) {
    assert.ok(mail.text.includes(part), `missing: ${part}`);
  }
});
await check('an enquiry with a phone: sent, without a reply-to', async () => {
  const r = await post(good({ contact: '050-123 4567', msg: '', lang: 'en' }), { cookie: SITE });
  assert.equal(r.status, 200);
  const mail = (await sent())[1];
  assert.equal(mail.reply_to, undefined); assert.ok(!mail.text.includes('פרטים:')); assert.match(mail.text, /מהגרסה באנגלית/);
});
await check('control characters and line breaks are cleaned from one-line fields and the subject', async () => {
  const r = await post(good({ names: 'A\u0000B\r\nBcc: x@y.z', place: 'P‮Q' }), { cookie: SITE });
  assert.equal(r.status, 200);
  const mail = (await sent())[2];
  assert.ok(!/[\r\n]/.test(mail.subject)); assert.match(mail.text, /שם: A B Bcc: x@y\.z/); assert.ok(!mail.text.includes('‮'));
});
await check('missing or wrong fields are refused with the field (422), nothing sent', async () => {
  const before = (await sent()).length;
  let r = await post(good({ names: '   ' }), { cookie: SITE }); assert.equal(r.status, 422); assert.equal(r.json.field, 'names');
  r = await post(good({ date: '2020-02-30' }), { cookie: SITE }); assert.equal(r.status, 422); assert.equal(r.json.field, 'date');
  r = await post(good({ contact: 'call me' }), { cookie: SITE }); assert.equal(r.status, 422); assert.equal(r.json.field, 'contact');
  assert.equal((await sent()).length, before);
});
await check('robots: the hidden field filled, or the form sent too fast, answer "sent" and send nothing', async () => {
  const before = (await sent()).length;
  assert.equal((await post(good({ website: 'http://spam.example' }), { cookie: SITE })).status, 200);
  assert.equal((await post(good({ t: 400 }), { cookie: SITE })).status, 200);
  assert.equal((await post(good({ t: 'x' }), { cookie: SITE })).status, 200);
  assert.equal((await sent()).length, before);
});
await check('too big (413) and not an object (400)', async () => {
  assert.equal((await post(good({ msg: 'x'.repeat(9000) }), { cookie: SITE })).status, 413);
  assert.equal((await post('[1,2]', { cookie: SITE })).status, 400);
});
console.log(fails ? `\n${fails} of ${n + fails} FAILED` : `\nall ${n} checks passed`);
process.exit(fails ? 1 : 0);
