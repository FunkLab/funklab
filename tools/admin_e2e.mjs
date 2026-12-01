// End-to-end test of the online editor against a local test copy (vercel dev + tools/mock_github.mjs), never the real site.
// Run: node tools/admin_e2e.mjs http://localhost:5192 <test copy folder>
// It reads the throwaway passwords from the test copy's .env.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const [BASE, DIR] = process.argv.slice(2);
const env = Object.fromEntries(readFileSync(join(DIR, '.env'), 'utf8').split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => l.split(/=(.*)/s).slice(0, 2)));
let n = 0, fails = 0;
async function check(what, fn) {
  try { await fn(); n++; console.log('PASS', what); } catch (e) { fails++; console.log('FAIL', what, '-', e.message); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function req(path, { method = 'GET', cookie, body, origin = BASE, type = 'application/json', redirect = 'manual' } = {}) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) { headers['Content-Type'] = type; if (origin) headers.Origin = origin; }
  const r = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)), redirect });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: r.status, headers: r.headers, text, json };
}
const cookieOf = (r, name) => { const m = new RegExp(`${name}=([^;]*)`).exec(r.headers.get('set-cookie') || ''); return m ? `${name}=${m[1]}` : null; };
async function waitPublished(version, cookie) {
  for (let i = 0; i < 40; i++) {
    const r = await req('/site/version.json?t=' + Date.now(), { cookie });
    if (r.json && r.json.version === version) return true;
    await sleep(1500);
  }
  throw new Error('not published in time');
}

let ADMIN = null, firstVersion = null, savedVersion = null;

await check('sign-in page /admin is open, with its own security policy', async () => {
  const r = await req('/admin');
  assert.equal(r.status, 200); assert.match(r.text, /סיסמת העריכה/);
  assert.match(r.headers.get('content-security-policy') || '', /fonts\.googleapis\.com/);
  assert.match(r.headers.get('x-robots-tag') || '', /noindex/);
});
await check('its two files are open', async () => {
  assert.equal((await req('/admin/admin.css')).status, 200);
  assert.equal((await req('/admin/login.js')).status, 200);
});
await check('editor files, excerpts and the music page are closed without signing in', async () => {
  for (const p of ['/admin/editor.js', '/admin/editor.css', '/admin/tastes.js', '/admin/pool/t01.m4a', '/admin/pool/pool.json']) {
    assert.equal((await req(p)).status, 404, p);
  }
  const t = await req('/admin/tastes');
  assert.equal(t.status, 302); assert.match(t.headers.get('location'), /\/admin$/);
});
await check('state: set up, saving set up, not signed in', async () => {
  const r = await req('/api/admin/state');
  assert.deepEqual(r.json, { configured: true, saving: true, signedIn: false, files: { template: true, pool: 52 } });
});
await check('every editor request needs signing in (401)', async () => {
  for (const p of ['/api/admin/content', '/api/admin/history', '/api/admin/pool']) assert.equal((await req(p)).status, 401, p);
  assert.equal((await req('/api/admin/content', { method: 'PUT', body: { content: {} } })).status, 401);
  assert.equal((await req('/api/admin/tastes', { method: 'POST', body: { picks: {} } })).status, 401);
  assert.equal((await req('/api/admin/restore', { method: 'POST', body: { id: 'a'.repeat(40) } })).status, 401);
});
await check('sign-in refuses: another site (403), not JSON (415), wrong password (401, slowly)', async () => {
  assert.equal((await req('/api/admin/login', { method: 'POST', body: { password: env.FUNKLAB_ADMIN_PASSWORD }, origin: 'https://evil.example' })).status, 403);
  assert.equal((await req('/api/admin/login', { method: 'POST', body: 'password=x', type: 'application/x-www-form-urlencoded' })).status, 415);
  const t0 = Date.now();
  const r = await req('/api/admin/login', { method: 'POST', body: { password: env.FUNKLAB_ADMIN_PASSWORD + 'x' } });
  assert.equal(r.status, 401); assert.ok(Date.now() - t0 >= 1000, 'answered too fast');
  assert.equal(cookieOf(r, 'fl_admin'), null);
});
await check('the site password does not open the editor', async () => {
  assert.equal((await req('/api/admin/login', { method: 'POST', body: { password: env.FUNKLAB_SITE_PASSWORD } })).status, 401);
});
await check('right password: signed in, with a secure cookie', async () => {
  const r = await req('/api/admin/login', { method: 'POST', body: { password: env.FUNKLAB_ADMIN_PASSWORD } });
  assert.equal(r.status, 200);
  const sc = r.headers.get('set-cookie');
  assert.match(sc, /fl_admin=a1\./); assert.match(sc, /HttpOnly/); assert.match(sc, /Secure/); assert.match(sc, /SameSite=Strict/); assert.match(sc, /Path=\//);
  ADMIN = cookieOf(r, 'fl_admin');
  assert.equal((await req('/api/admin/state', { cookie: ADMIN })).json.signedIn, true);
});
await check('content and the editable texts load', async () => {
  const r = await req('/api/admin/content', { cookie: ADMIN });
  assert.equal(r.status, 200);
  assert.ok(Object.keys(r.json.fields).length > 80); assert.equal(typeof r.json.content.version, 'string');
  assert.equal(r.json.content.texts['nav.music'].he, 'טעימות');
  firstVersion = r.json.content;
});
await check('/site/ for the editor: the page with the editor added; for others: the published page or the login', async () => {
  const e = await req('/site/', { cookie: ADMIN });
  assert.equal(e.status, 200); assert.match(e.text, /\/admin\/editor\.js/); assert.match(e.headers.get('cache-control') || '', /no-store/);
  const v = await req('/site/');
  assert.equal(v.status, 302); assert.match(v.headers.get('location'), /\/login$/);
});
await check('a bad phone number is refused with its field (422), nothing saved', async () => {
  const c = structuredClone(firstVersion); c.links.whatsapp = 'abc';
  const r = await req('/api/admin/content', { method: 'PUT', cookie: ADMIN, body: { content: c } });
  assert.equal(r.status, 422); assert.equal(r.json.field, 'links.whatsapp');
});
await check('save from another site (403) or too big (413) is refused', async () => {
  assert.equal((await req('/api/admin/content', { method: 'PUT', cookie: ADMIN, body: { content: firstVersion }, origin: 'https://evil.example' })).status, 403);
  assert.equal((await req('/api/admin/content', { method: 'PUT', cookie: ADMIN, body: { content: { x: 'y'.repeat(300000) } } })).status, 413);
});
await check('save: texts, a link, a section off → one commit, published, the page shows it', async () => {
  const c = structuredClone(firstVersion);
  c.texts['hero.lede'] = { en: 'Disco, funk & house <tested>.', he: 'דיסקו, פאנק והאוס – נבדק.' };
  c.links.whatsapp = '050-123-4567';
  c.sections.moments = false;
  const r = await req('/api/admin/content', { method: 'PUT', cookie: ADMIN, body: { content: c } });
  assert.equal(r.status, 200, r.text); assert.ok(r.json.version);
  savedVersion = r.json.version;
  const fresh = await req('/api/admin/content', { cookie: ADMIN });           // fresh at once, before publishing
  assert.equal(fresh.json.content.texts['hero.lede'].en, 'Disco, funk & house <tested>.');
  assert.equal(fresh.json.content.version, savedVersion);
  await waitPublished(savedVersion, ADMIN);
  const page = readFileSync(join(DIR, 'public', 'site', 'index.html'), 'utf8');
  assert.match(page, /Disco, funk &amp; house &lt;tested&gt;\./);
  assert.match(page, /https:\/\/wa\.me\/972501234567/);
  assert.match(page, /id="moments"[^>]*hidden/);
  assert.match(page, /href="#moments"[^>]*hidden/);
});
await check('the tastes are kept by a text save (an older tab cannot wipe them)', async () => {
  const c = structuredClone(firstVersion); c.tastes = { happy: '', hafla: '', israeli: '' };
  const r = await req('/api/admin/content', { method: 'PUT', cookie: ADMIN, body: { content: { ...c, texts: (await req('/api/admin/content', { cookie: ADMIN })).json.content.texts } } });
  assert.equal(r.status, 200);
  assert.equal((await req('/api/admin/content', { cookie: ADMIN })).json.content.tastes.happy, firstVersion.tastes.happy);
  await waitPublished(r.json.version, ADMIN);
});
let history = [];
await check('history lists the saves, newest first', async () => {
  const r = await req('/api/admin/history', { cookie: ADMIN });
  assert.equal(r.status, 200); history = r.json.versions;
  assert.ok(history.length >= 3, `only ${history.length}`);
  assert.ok(/^[0-9a-f]{40}$/.test(history[0].id) && !Number.isNaN(Date.parse(history[0].saved)));
});
await check('restore the first version: back to the original text, published', async () => {
  const r = await req('/api/admin/restore', { method: 'POST', cookie: ADMIN, body: { id: history[history.length - 1].id } });
  assert.equal(r.status, 200, r.text);
  const c = (await req('/api/admin/content', { cookie: ADMIN })).json.content;
  assert.equal(c.texts['hero.lede'].en, firstVersion.texts['hero.lede'].en);
  assert.equal(c.sections.moments, true); assert.equal(c.links.whatsapp, firstVersion.links.whatsapp);
  await waitPublished(r.json.version, ADMIN);
});
await check('restore refuses a made-up version (404)', async () => {
  assert.equal((await req('/api/admin/restore', { method: 'POST', cookie: ADMIN, body: { id: 'f'.repeat(40) } })).status, 404);
  assert.equal((await req('/api/admin/restore', { method: 'POST', cookie: ADMIN, body: { id: '../../etc' } })).status, 404);
});
await check('music page: the excerpts, picks and record names; files open for the editor', async () => {
  const r = await req('/api/admin/pool', { cookie: ADMIN });
  assert.equal(r.status, 200); assert.equal(r.json.pool.length, 52); assert.equal(r.json.names.hafla, 'חפלה');
  assert.equal((await req('/admin/tastes', { cookie: ADMIN })).status, 200);
  assert.equal((await req('/admin/pool/t01.jpg', { cookie: ADMIN })).status, 200);
});
await check('music: a pick that is not an excerpt is refused (422)', async () => {
  const r = await req('/api/admin/tastes', { method: 'POST', cookie: ADMIN, body: { picks: { happy: 't99' } } });
  assert.equal(r.status, 422);
});
await check('music: pick t01 for "happy" → published, the record plays exactly that excerpt', async () => {
  const r = await req('/api/admin/tastes', { method: 'POST', cookie: ADMIN, body: { picks: { happy: 't01' } } });
  assert.equal(r.status, 200, r.text); assert.equal(r.json.picks.happy, 't01');
  await waitPublished(r.json.version, ADMIN);
  const a = readFileSync(join(DIR, 'public', 'site', 'media', 'taste-happy.m4a'));
  const b = readFileSync(join(DIR, 'public', 'admin', 'pool', 't01.m4a'));
  assert.ok(a.equals(b), 'the file differs');
  assert.match(readFileSync(join(DIR, 'public', 'site', 'index.html'), 'utf8'), /media\/taste-happy\.m4a\?v=t01/);
});
await check('music: back to the original pick', async () => {
  const r = await req('/api/admin/tastes', { method: 'POST', cookie: ADMIN, body: { picks: { happy: firstVersion.tastes.happy } } });
  assert.equal(r.status, 200); await waitPublished(r.json.version, ADMIN);
});
await check('republish: needs signing in (401) and this site (403)', async () => {
  assert.equal((await req('/api/admin/republish', { method: 'POST', body: { version: 'x' } })).status, 401);
  assert.equal((await req('/api/admin/republish', { method: 'POST', cookie: ADMIN, body: { version: 'x' }, origin: 'https://evil.example' })).status, 403);
});
await check('republish: an older version is not sent; the current one is, once, without a new saved version', async () => {
  const cur = (await req('/api/admin/content', { cookie: ADMIN })).json.content;
  const before = (await req('/api/admin/history', { cookie: ADMIN })).json.versions.length;
  let r = await req('/api/admin/republish', { method: 'POST', cookie: ADMIN, body: { version: 'older-one' } });
  assert.equal(r.status, 200); assert.equal(r.json.sent, false); assert.equal(r.json.reason, 'newer');
  r = await req('/api/admin/republish', { method: 'POST', cookie: ADMIN, body: { version: cur.version } });
  assert.equal(r.status, 200, r.text); assert.equal(r.json.sent, true);
  r = await req('/api/admin/republish', { method: 'POST', cookie: ADMIN, body: { version: cur.version } });
  assert.equal(r.json.sent, false); assert.equal(r.json.reason, 'recent');
  assert.equal((await req('/api/admin/history', { cookie: ADMIN })).json.versions.length, before, 'it added a saved version');
  assert.equal((await req('/api/admin/content', { cookie: ADMIN })).json.content.version, cur.version);
  await waitPublished(cur.version, ADMIN);
});
await check('a forged editor cookie opens nothing', async () => {
  const forged = 'fl_admin=a1.9999999999.' + 'A'.repeat(43);
  assert.equal((await req('/api/admin/content', { cookie: forged })).status, 401);
  assert.equal((await req('/admin/editor.js', { cookie: forged })).status, 404);
});
await check('sign out clears the cookie', async () => {
  const r = await req('/api/admin/logout', { method: 'POST', cookie: ADMIN, body: {} });
  assert.equal(r.status, 200); assert.match(r.headers.get('set-cookie'), /fl_admin=;.*Max-Age=0/);
});
console.log(fails ? `\n${fails} of ${n + fails} FAILED` : `\nall ${n} checks passed`);
process.exit(fails ? 1 : 0);
