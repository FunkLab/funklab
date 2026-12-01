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

## Keeping browsers up to date
Three things make every browser show the latest version:
- **The page is never stored.** The new site's page (`/site/`) and `/site/version.json` are sent with `Cache-Control: no-store` (`vercel.json`), so every visit fetches them fresh.
- **File links carry stamps.** Every style and script link carries a stamp taken from the file's content, for example `css/style.css?v=ce8e5fce30`.
  - A changed file gets a new address, so it is never mixed with an old copy.
  - `tools/sync_site.py` runs the local `tools/stamp_assets.py` first, so the stamps are always current.
- **An open tab checks for a newer page.** `public/site/js/fresh.js` handles a tab left open or restored from memory.
  - When the visitor comes back to it, the script asks the server for the page's ETag with a HEAD request, no download.
  - If the tag differs from when the page was opened, the tab reloads. It asks at most every 30 seconds.
  - It never acts in the editor, or while the contact form has text in it.
- `tools/check_deploy.py` checks a live deployment from the outside.

## The online editor (/admin)
The online editor is the same editor as the local one (`C:\FunClub\funklab-site`, http://localhost:5180/admin).
- **What it edits:** every text in place, in both languages; the details panel; turning sections on and off; earlier versions with restore; and the music page (`/admin/tastes`).
- **How a save works:**
  - It becomes one commit on `main`, made through the GitHub API with `FUNKLAB_GITHUB_TOKEN`. The commit holds `data/content.json`, the rendered `public/site/index.html`, `public/site/version.json` and the picked music.
  - Vercel publishes it in about half a minute. The editor bar says when the site visitors see has caught up.
  - **If the site is still behind after about a minute and a half:** Vercel very rarely never hears about a save. In that case the editor (and the music page) calls `POST /api/admin/republish`.
    - The server adds an empty commit, "Republish: …", on top of main, which makes Vercel build again.
    - It does this only for the save main holds now. If the tip is already a republish from the last 2 minutes, it skips.
    - It does this at most twice per watch.
    - For a save older than 3 minutes, the editor asks at once when it opens.
    - Test it with the stand-in: launch config `github-mock-drop` makes it drop the next publish.
  - The editor itself always shows the latest save, because `api/admin-page.js` renders it from the repo.
- **History:** the git history of `data/content.json` is the list of earlier versions.
- **Code:**
  - `api/admin/[action].js` is the server.
  - `api/_lib/cms.js` renders and checks the content. It is a byte-for-byte port of `cms.py`; check it with `python tools/parity_cases.py && node tools/parity.mjs`.
  - `api/_lib/github.js` and `api/_lib/store.js` hold the content in the repo.
  - `public/admin.html` and `public/admin/` are the sign-in page, the music page and the editor files. `middleware.js` closes everything except the sign-in page to anyone not signed in.
- **Design changes** still come from the local project with `python tools/sync_site.py`, which never overwrites `data/content.json`.
- **Tests** never touch the real repo:
  - `tools/mock_github.mjs` is a stand-in GitHub.
  - `tools/admin_e2e.mjs` runs end to end against a test copy.

## The password
- The password lives only in the Vercel environment variable **`FUNKLAB_SITE_PASSWORD`** (Production, Sensitive). It is never in the code.
- The editor needs two more variables: **`FUNKLAB_ADMIN_PASSWORD`** (at least 12 characters) and **`FUNKLAB_GITHUB_TOKEN`**. Both are Production and Sensitive. Until they are set, the editor's sign-in page says so, and nothing can be saved.
- Changing the variable needs a redeploy before it takes effect, and the change logs everyone out.
- While the variable is missing, nobody gets in.

## Deploys
Follow [DEPLOY-PROTOCOL.md](DEPLOY-PROTOCOL.md). Deploy only with `git push origin main`, which Vercel builds automatically, and log each deploy in [DEPLOY-LOG.md](DEPLOY-LOG.md).
