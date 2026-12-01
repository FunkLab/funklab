/* FUNKLAB · the locks, checked on Vercel before anything is served (and before the cache):
   - /site/...  the new site: needs the site cookie (the password on /login) or the editor's cookie.
                For a signed-in editor, the page itself comes from api/admin-page.js, with the editor added.
   - /admin/... the online editor's files and pages: only for a signed-in editor. The sign-in page (/admin) and
                its own two files are open; anything else answers "not found", and the music page goes to sign-in. */
import { next, rewrite } from '@vercel/functions';
import { admin, readCookie, site } from './api/_lib/session.js';

export const config = { matcher: ['/site', '/site/:path*', '/admin', '/admin/:path*'] };

const OPEN = new Set(['/admin', '/admin/', '/admin/admin.css', '/admin/login.js']);
const noStore = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
const goTo = (request, path) => new Response(null, { status: 302, headers: { Location: new URL(path, request.url).toString(), ...noStore } });

export default function middleware(request) {
  const path = new URL(request.url).pathname;
  const cookies = request.headers.get('cookie');
  const isEditor = admin.validToken(readCookie(cookies, admin.COOKIE));

  if (path === '/admin' || path.startsWith('/admin/')) {
    if (OPEN.has(path) || isEditor) return next();
    if (path === '/admin/tastes' || path === '/admin/tastes.html') return goTo(request, '/admin');
    return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', ...noStore } });
  }

  if (isEditor && (path === '/site/' || path === '/site/index.html')) return rewrite(new URL('/api/admin-page', request.url));
  if (isEditor || site.validToken(readCookie(cookies, site.COOKIE))) return next();
  return goTo(request, '/login');
}
