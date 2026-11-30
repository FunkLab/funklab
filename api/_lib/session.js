/* FUNKLAB · the password lock on the new site (/site/), shared by middleware.js and api/login.js.
   - The password lives only in the Vercel environment variable FUNKLAB_SITE_PASSWORD (never in the code or the repo).
     While it is missing or shorter than 8 characters, nobody gets in.
   - A correct password gets a signed cookie for /site, valid for 30 days. The signing key is derived from the
     password (PBKDF2), so changing the password in Vercel (and redeploying) logs everybody out.
   - Files whose name starts with "_" inside /api are not turned into functions. */
import { createHmac, pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto';

export const COOKIE = 'fl_site';
export const MAX_AGE = 30 * 24 * 3600;            // seconds
const SALT = 'funklab-site-cookie-v1';

function password() {
  const p = process.env.FUNKLAB_SITE_PASSWORD || '';
  return p.length >= 8 ? p : null;
}

let cached = null;                                  // { pw, key }: the slow key derivation runs once per instance
function signingKey() {
  const pw = password();
  if (!pw) return null;
  if (!cached || cached.pw !== pw) cached = { pw, key: pbkdf2Sync(pw, SALT, 210000, 32, 'sha256') };
  return cached.key;
}

function sign(key, exp) {
  return createHmac('sha256', key).update('funklab-site|v1|' + exp).digest('base64url');
}

export function configured() {
  return password() !== null;
}

/* compares in constant time: both sides are hashed to the same length with a one-off key first */
export function checkPassword(given) {
  const pw = password();
  if (!pw || typeof given !== 'string') return false;
  const k = randomBytes(32);
  return timingSafeEqual(createHmac('sha256', k).update(given).digest(), createHmac('sha256', k).update(pw).digest());
}

export function newToken(now = Date.now()) {
  const key = signingKey();
  if (!key) return null;
  const exp = Math.floor(now / 1000) + MAX_AGE;
  return `v1.${exp}.${sign(key, exp)}`;
}

export function validToken(token, now = Date.now()) {
  const key = signingKey();
  if (!key || typeof token !== 'string') return false;
  const m = /^v1\.(\d{10})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!m || Number(m[1]) < Math.floor(now / 1000)) return false;
  const want = Buffer.from(sign(key, m[1])), got = Buffer.from(m[2]);
  return want.length === got.length && timingSafeEqual(want, got);
}

export function readCookie(header, name = COOKIE) {
  for (const part of (header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}
