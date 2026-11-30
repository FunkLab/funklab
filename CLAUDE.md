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
- Write to Gabriel in Hebrew, simply, one idea at a time.
