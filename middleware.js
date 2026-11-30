/* FUNKLAB · the lock on the new site. Every request under /site (pages, pictures, videos, scripts) needs the signed
   cookie that api/login.js gives for the right password; without it the visitor is sent to /login.
   Runs on Vercel before the cache, so locked files are never served from it to anyone without the cookie. */
import { next } from '@vercel/functions';
import { readCookie, validToken } from './api/_lib/session.js';

export const config = { matcher: ['/site', '/site/:path*'] };

export default function middleware(request) {
  if (validToken(readCookie(request.headers.get('cookie')))) return next();
  return new Response(null, {
    status: 302,
    headers: { Location: new URL('/login', request.url).toString(), 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }
  });
}
