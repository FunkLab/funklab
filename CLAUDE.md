# FUNKLAB site (funklabtlv.com)

- Deploys follow [DEPLOY-PROTOCOL.md](DEPLOY-PROTOCOL.md) to the letter, and every deploy is logged in [DEPLOY-LOG.md](DEPLOY-LOG.md).
  - Deploy only when Gabriel asks in the current conversation.
  - Deploy only with `git push origin main`, never the Vercel CLI.
  - Use only Vercel team Mcontrol, project `funklab`.
- The repo is public: no secrets, no admin or data files. From the full site (`C:\FunClub\funklab-site`), only `public/` comes here.
- Only `public/` is served.
  - The new site is copied into `public/site/` with `python tools/sync_site.py` and is never edited there.
  - It is locked by `middleware.js` + `api/login.js`. The password is the Vercel variable `FUNKLAB_SITE_PASSWORD`; never ask Gabriel for it.
- Preview locally with `vercel dev`: launch config `funklab-vercel-dev`, port 5191. Its local test password is in `.env`, which is gitignored.
- The online editor (`/admin`) saves by committing to `main` through the GitHub API. Before any code push, run `git pull --rebase origin main`.
  - Its content (`data/content.json`) is the source of truth; never overwrite it from the local site.
  - The renderer (`api/_lib/cms.js`) must stay identical to `funklab-site/cms.py`. Run `tools/parity_cases.py` + `tools/parity.mjs` after any change to either.
- Test the editor only against the stand-in GitHub (`tools/mock_github.mjs`) and the test copy in `C:\FunClub\_work\web-test`, never the real repo.
- Write to Gabriel in Hebrew, simply, one idea at a time.
