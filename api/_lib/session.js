/* FUNKLAB · the two locks on funklabtlv.com, shared by middleware.js and the functions in /api:
   - site:  the password for viewing the new site (/site/). Variable FUNKLAB_SITE_PASSWORD, at least 8 characters.
            Cookie fl_site for /site only, 30 days, SameSite=Lax (opens from a link in WhatsApp too).
   - admin: the password for the online editor. Variable FUNKLAB_ADMIN_PASSWORD, at least 12 characters.
            Cookie fl_admin for the whole site, 14 days, SameSite=Strict.
   The passwords live only in the Vercel environment variables, never in the code or the repo. While one is missing
   or too short, its lock lets nobody in. Each signed cookie's key is derived from its password (PBKDF2), so changing a
   password in Vercel (and redeploying) logs everybody out of that lock.
   Files whose name starts with "_" inside /api are not turned into functions. */
import { createHmac, pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto';

function makeLock({ variable, minLength, salt, label, prefix, cookie, maxAge }) {
  let cached = null;                                    // { pw, key }: the slow key derivation runs once per instance
  const password = () => {
    const p = process.env[variable] || '';
    return p.length >= minLength ? p : null;
  };
  const signingKey = () => {
    const pw = password();
    if (!pw) return null;
    if (!cached || cached.pw !== pw) cached = { pw, key: pbkdf2Sync(pw, salt, 210000, 32, 'sha256') };
    return cached.key;
  };
  const sign = (key, exp) => createHmac('sha256', key).update(`${label}|${prefix}|${exp}`).digest('base64url');
  const shape = new RegExp(`^${prefix}\\.(\\d{10})\\.([A-Za-z0-9_-]{43})$`);
  return {
    COOKIE: cookie,
    MAX_AGE: maxAge,
    MIN_LENGTH: minLength,
    configured: () => password() !== null,
    /* compares in constant time: both sides are hashed to the same length with a one-off key first */
    checkPassword(given) {
      const pw = password();
      if (!pw || typeof given !== 'string') return false;
      const k = randomBytes(32);
      return timingSafeEqual(createHmac('sha256', k).update(given).digest(), createHmac('sha256', k).update(pw).digest());
    },
    newToken(now = Date.now()) {
      const key = signingKey();
      if (!key) return null;
      const exp = Math.floor(now / 1000) + maxAge;
      return `${prefix}.${exp}.${sign(key, exp)}`;
    },
    validToken(token, now = Date.now()) {
      const m = typeof token === 'string' ? shape.exec(token) : null;  // no cookie: no key work at all
      if (!m || Number(m[1]) < Math.floor(now / 1000)) return false;
      const key = signingKey();
      if (!key) return false;
      const want = Buffer.from(sign(key, m[1])), got = Buffer.from(m[2]);
      return want.length === got.length && timingSafeEqual(want, got);
    }
  };
}

export const site = makeLock({ variable: 'FUNKLAB_SITE_PASSWORD', minLength: 8, salt: 'funklab-site-cookie-v1', label: 'funklab-site', prefix: 'v1',
                               cookie: 'fl_site', maxAge: 30 * 24 * 3600 });
export const admin = makeLock({ variable: 'FUNKLAB_ADMIN_PASSWORD', minLength: 12, salt: 'funklab-admin-cookie-v1', label: 'funklab-admin', prefix: 'a1',
                                cookie: 'fl_admin', maxAge: 14 * 24 * 3600 });

export function readCookie(header, name) {
  for (const part of (header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}
