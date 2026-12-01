/* FUNKLAB · the online editor's server, one function for all its requests (/api/admin/<action>). It answers the same
   requests as the local editor's server (funklab-site/serve.py), so the same editor script runs in both places.
     GET  state     signed in? set up? (open to all, tells nothing secret)
     POST login     the editor password → the fl_admin cookie          POST logout
     GET  content   the content + the editable texts                  PUT  content   save a copy
     GET  history   earlier saves                                     POST restore   bring one back
     GET  pool      the excerpts to pick music from                   POST tastes    save the picks
     POST republish the published site is still behind the last save (the editor saw it): publish main again
   Every request except state and login needs the signed cookie; every POST and PUT must come from this site as JSON. */
import { admin, readCookie } from '../_lib/session.js';
import * as cms from '../_lib/cms.js';
import * as gh from '../_lib/github.js';
import * as store from '../_lib/store.js';

const MAX_BODY = 256 * 1024;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function json(status, data, cookie) {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
                                'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' });
  if (cookie !== undefined) headers.append('Set-Cookie', cookie);
  return new Response(JSON.stringify(data), { status, headers });
}
const adminCookie = (token, age) => `${admin.COOKIE}=${token}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;
const action = (request) => new URL(request.url).pathname.split('/').filter(Boolean).pop();
const signedIn = (request) => admin.validToken(readCookie(request.headers.get('cookie'), admin.COOKIE));

/* the JSON body of a POST or PUT, or a ready error answer */
async function body(request) {
  const origin = request.headers.get('origin');
  let same = false;
  try { same = !!origin && new URL(origin).host === request.headers.get('host'); } catch { same = false; }
  if (!same) return { error: json(403, { error: 'Forbidden.' }) };
  if (!(request.headers.get('content-type') || '').startsWith('application/json')) return { error: json(415, { error: 'Expected JSON.' }) };
  const text = await request.text();
  if (text.length > MAX_BODY) return { error: json(413, { error: 'Too much data.' }) };
  try {
    const data = JSON.parse(text || '{}');
    return { data: data !== null && typeof data === 'object' && !Array.isArray(data) ? data : {} };
  } catch { return { error: json(400, { error: 'Invalid request.' }) }; }
}

/* GitHub trouble becomes a calm message; the details go to the function log only */
function failed(e, what) {
  console.error(`online editor: ${what} failed:`, e && e.message);
  if (!gh.configured()) return json(503, { error: 'Saving is not set up yet.' });
  return json(502, { error: 'The changes could not be saved. Please try again.' });
}
const notSetUp = () => json(503, { error: 'Saving is not set up yet.' });

export async function GET(request) {
  const act = action(request);
  if (act === 'state') {
    return json(200, { configured: admin.configured(), saving: gh.configured(), signedIn: signedIn(request), files: cms.selfCheck() });
  }
  if (!signedIn(request)) return json(401, { error: 'Please sign in again.' });
  if (!gh.configured()) return notSetUp();
  try {
    if (act === 'content') {
      const { content } = await store.current();
      return json(200, { content, fields: cms.template().fields });
    }
    if (act === 'history') return json(200, { versions: await gh.history(store.CONTENT) });
    if (act === 'pool') {
      const { content } = await store.current();
      const names = Object.fromEntries(cms.RECORDS.map((r) => [r, content.texts[`music.${r}.name`].he]));
      return json(200, { pool: cms.pool(), picks: content.tastes, names });
    }
  } catch (e) { return failed(e, act); }
  return json(404, { error: 'Not found.' });
}

export async function POST(request) {
  const act = action(request);
  if (!['login', 'logout', 'restore', 'tastes', 'republish'].includes(act)) return json(404, { error: 'Not found.' });
  const { data, error } = await body(request);
  if (error) return error;

  if (act === 'login') {
    if (!admin.configured()) return json(503, { error: 'Editing is not set up yet.' });
    const given = typeof data.password === 'string' ? data.password : '';
    if (given.length > 200 || !admin.checkPassword(given)) {
      await wait(1000 + Math.floor(Math.random() * 500));     // slows down guessing
      return json(401, { error: 'Wrong password.' });
    }
    return json(200, { ok: true }, adminCookie(admin.newToken(), admin.MAX_AGE));
  }
  if (act === 'logout') return json(200, { ok: true }, adminCookie('', 0));

  if (!signedIn(request)) return json(401, { error: 'Please sign in again.' });
  if (!gh.configured()) return notSetUp();
  try {
    if (act === 'republish') {
      // only for the save main holds now: an older one is followed by a newer save, which is a push of its own
      const { content: cur, head } = await store.current();
      if (typeof data.version !== 'string' || data.version !== cur.version) return json(200, { ok: true, sent: false, reason: 'newer' });
      const sha = await gh.republish(head);
      return json(200, { ok: true, sent: !!sha, reason: sha ? undefined : 'recent' });
    }
    if (act === 'tastes') {
      const picks = data.picks !== null && typeof data.picks === 'object' && !Array.isArray(data.picks) ? data.picks : {};
      const { content: cur } = await store.current();
      const incoming = { ...cur, tastes: Object.fromEntries(cms.RECORDS.map((r) => [r, Object.hasOwn(picks, r) ? picks[r] : cur.tastes[r]])) };
      const [content, problem] = cms.validate(incoming, cur);
      if (problem) return json(422, { error: problem[0], field: problem[1] });
      const saved = await store.save(content, 'Content: music picks (online editor)');
      return json(200, { ok: true, picks: saved.content.tastes, version: saved.version });
    }
    if (act === 'restore') {
      const id = String(data.id || '');
      if (!/^[0-9a-f]{40}$/.test(id)) return json(404, { error: 'That version could not be found.' });
      let old;
      try { old = JSON.parse(await gh.readText(store.CONTENT, id)); } catch { return json(404, { error: 'That version could not be found.' }); }
      const { content: cur } = await store.current();
      const [content, problem] = cms.validate(old, cur);
      if (problem) return json(404, { error: 'That version could not be found.' });
      const saved = await store.save(content, `Content: restored the version of ${id.slice(0, 7)} (online editor)`);
      return json(200, { ok: true, version: saved.version });
    }
  } catch (e) { return failed(e, act); }
  return json(404, { error: 'Not found.' });
}

export async function PUT(request) {
  if (action(request) !== 'content') return json(404, { error: 'Not found.' });
  const { data, error } = await body(request);
  if (error) return error;
  if (!signedIn(request)) return json(401, { error: 'Please sign in again.' });
  if (!gh.configured()) return notSetUp();
  let incoming = data.content;
  if (incoming !== null && typeof incoming === 'object' && !Array.isArray(incoming)) {
    incoming = Object.fromEntries(Object.entries(incoming).filter(([k]) => k !== 'tastes'));   // the music has its own page,
  }                                                                                             // so an older tab keeps it
  try {
    const { content: cur } = await store.current();
    const [content, problem] = cms.validate(incoming, cur);
    if (problem) return json(422, { error: problem[0], field: problem[1] });
    const saved = await store.save(content, 'Content: texts and settings (online editor)');
    return json(200, { ok: true, content: { ...saved.content }, version: saved.version });
  } catch (e) { return failed(e, 'save'); }
}
