/* FUNKLAB · the new site, as the signed-in editor sees it: the page rendered from the latest saved content (straight
   from the repo, so it shows the last save even before Vercel has published it), with the editor added.
   middleware.js sends /site/ here for a signed-in editor; everybody else gets the published page. */
import { admin, readCookie } from './_lib/session.js';
import * as cms from './_lib/cms.js';
import * as gh from './_lib/github.js';
import * as store from './_lib/store.js';

const CSP = "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' https://fonts.googleapis.com; " +
            "style-src-attr 'unsafe-inline'; font-src 'self' https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; " +
            "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

export async function GET(request) {
  if (!admin.validToken(readCookie(request.headers.get('cookie'), admin.COOKIE))) {
    return new Response(null, { status: 302, headers: { Location: '/admin', 'Cache-Control': 'no-store' } });
  }
  let content;
  try {
    content = gh.configured() ? (await store.current()).content : store.bundled();
  } catch (e) {
    console.error('online editor page: reading the content failed:', e && e.message);
    content = store.bundled();
  }
  let page = cms.render(content);
  const tags = '<link rel="stylesheet" href="/admin/editor.css">\n<script src="/admin/editor.js"></script>\n';
  const i = page.lastIndexOf('</body>');
  page = i >= 0 ? page.slice(0, i) + tags + page.slice(i) : page + tags;
  return new Response(page, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow',
               'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY',
               'Referrer-Policy': 'strict-origin-when-cross-origin' }
  });
}
