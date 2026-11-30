# FUNKLAB · funklabtlv.com

FUNKLAB is Dikla & Idan's DJ duo from Tel Aviv. This repository holds two things:

- **The welcome page.** It is public.
- **The new site, behind a password.** It lives at `/site/` while it is being built.

## What is where
- `public/` is the only folder Vercel serves.
  - `index.html`: the welcome page, in Hebrew and English. The device language picks one, and the button at the top switches.
  - `login.html` (`/login`): the password form, linked quietly from the welcome page's footer.
  - `site/`: the new site. It is a copy of `C:\FunClub\funklab-site\public`, made by `python tools/sync_site.py`. Never edit it here.
  - `css/`, `js/`, `media/`, and the icons belong to the welcome and login pages.
- `middleware.js` locks everything under `/site`. Without the signed cookie a visitor is sent to `/login`.
- `api/login.js` handles the form. It checks the password and sets the cookie for 30 days. `api/_lib/session.js` holds the shared token logic.
- `vercel.json` sets the security headers.
  - Everywhere outside `/site`, only the site's own files may load.
  - The new site may also load its Google font.
  - `/site` and `/login` are never indexed.
- `tools/check_deploy.py` checks a live deployment from the outside.

## The password
- The password lives only in the Vercel environment variable **`FUNKLAB_SITE_PASSWORD`** (Production, Sensitive). It is never in the code.
- Changing the variable needs a redeploy before it takes effect, and the change logs everyone out.
- While the variable is missing, nobody gets in.

## Deploys
Follow [DEPLOY-PROTOCOL.md](DEPLOY-PROTOCOL.md). Deploy only with `git push origin main`, which Vercel builds automatically, and log each deploy in [DEPLOY-LOG.md](DEPLOY-LOG.md).
