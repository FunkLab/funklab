/* FUNKLAB · POST /api/login, from the form on /login. A correct password sets the signed cookie and goes to the
   new site; a wrong one waits a moment (slows down guessing) and goes back to the form with ?e=1. */
import { COOKIE, MAX_AGE, checkPassword, configured, newToken } from './_lib/session.js';

const back = (query) => new Response(null, { status: 303, headers: { Location: '/login' + query, 'Cache-Control': 'no-store' } });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function sameSite(request) {
  const origin = request.headers.get('origin');
  if (!origin) return true;                         // some browsers leave it out on a same-site form post
  try { return new URL(origin).host === request.headers.get('host'); } catch { return false; }
}

export async function POST(request) {
  if (!sameSite(request)) return new Response('Forbidden', { status: 403, headers: { 'Cache-Control': 'no-store' } });
  if (!configured()) return back('?e=setup');
  let given = '';
  try {
    const form = await request.formData();
    given = String(form.get('password') || '');
  } catch { /* not a form: treated as a wrong password */ }
  if (given.length > 200 || !checkPassword(given)) {
    await wait(900 + Math.floor(Math.random() * 400));
    return back('?e=1');
  }
  const headers = new Headers({ Location: '/site/', 'Cache-Control': 'no-store' });
  headers.append('Set-Cookie', `${COOKIE}=${newToken()}; Path=/site; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Lax`);
  return new Response(null, { status: 303, headers });
}

// an address typed or followed by mistake goes to the form
export function GET() {
  return back('');
}
