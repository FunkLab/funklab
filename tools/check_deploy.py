"""Checks a FUNKLAB deployment from the outside, read-only: the page and every file it uses, www, http -> https,
the security headers, and that no private or work file is served. Prints PASS/FAIL per check; the exit code is
the number of failures (0 = all good).
Run: python tools/check_deploy.py https://funklabtlv.com [--marker "text that the new version must contain"]"""
import json
import re
import sys
import urllib.error
import urllib.request
from urllib.parse import urljoin, urlsplit

args = sys.argv[1:]
BASE = (args[0] if args and not args[0].startswith("--") else "https://funklabtlv.com").rstrip("/") + "/"
MARKER = args[args.index("--marker") + 1] if "--marker" in args else None
fails = 0


def report(ok, what):
    global fails
    fails += 0 if ok else 1
    print(("PASS  " if ok else "FAIL  ") + what)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


def get(url, follow=True):
    opener = urllib.request.build_opener() if follow else urllib.request.build_opener(NoRedirect)
    req = urllib.request.Request(url, headers={"User-Agent": "funklab-check-deploy", "Cache-Control": "no-cache"})
    try:
        with opener.open(req, timeout=20) as r:
            return r.status, dict((k.lower(), v) for k, v in r.headers.items()), r.read(), r.geturl()
    except urllib.error.HTTPError as e:
        return e.code, dict((k.lower(), v) for k, v in e.headers.items()), e.read(), url
    except Exception as e:  # network trouble is a failure too
        return 0, {}, str(e).encode(), url


# the page
status, headers, body, _ = get(BASE)
html = body.decode("utf-8", "replace")
report(status == 200, f"{BASE} answers 200 (got {status})")
if MARKER:
    report(MARKER in html, f"the new version is live (contains {MARKER!r})")

# security headers
csp = headers.get("content-security-policy", "")
report("default-src 'self'" in csp and "unsafe-inline" not in csp and "unsafe-eval" not in csp,
       "Content-Security-Policy: self only, no unsafe-inline/eval")
report(headers.get("x-content-type-options", "").lower() == "nosniff", "X-Content-Type-Options: nosniff")
report(headers.get("x-frame-options", "").upper() == "DENY", "X-Frame-Options: DENY")
report(bool(headers.get("referrer-policy")), "Referrer-Policy present")
report(bool(headers.get("permissions-policy")), "Permissions-Policy present")
report("max-age=" in headers.get("strict-transport-security", ""), "Strict-Transport-Security present")

# every file the page uses (local src/href), and nothing loaded from another site
refs = set(re.findall(r'(?:src|href)="([^"#]+)"', html))
outside = sorted(r for r in refs if urlsplit(r).netloc and urlsplit(urljoin(BASE, r)).netloc != urlsplit(BASE).netloc
                 and not r.startswith("https://www.instagram.com/") and not r.startswith(BASE.rstrip("/")))
local = sorted(r for r in refs if not urlsplit(r).netloc)
report(not [r for r in outside if not re.search(r'<a\b[^>]*href="' + re.escape(r), html)],
       "nothing is loaded from another site (outside addresses are only links)")
for r in local:
    s, _, b, _ = get(urljoin(BASE, r))
    report(s == 200 and len(b) > 0, f"file {r} -> {s}")

# www, and http -> https
s, _, _, final = get(BASE.replace("://", "://www.", 1))
report(s == 200, f"www answers (got {s}, ends at {final})")
s, h, _, _ = get(BASE.replace("https://", "http://", 1), follow=False)
report(s in (301, 302, 307, 308) and h.get("location", "").startswith("https://"), f"http redirects to https (got {s})")

# the login page, and the lock on the new site (checked without a cookie: everything under /site goes to /login)
s, h, _, _ = get(urljoin(BASE, "login"))
report(s == 200 and "noindex" in h.get("x-robots-tag", ""), f"/login answers 200 with noindex (got {s})")
for p in ("site", "site/", "site/index.html", "site/css/style.css", "site/js/site.js", "site/media/logo-gold-256.webp"):
    s, h, b, _ = get(urljoin(BASE, p), follow=False)                 # the first answer: a redirect, no content
    fs, _, _, final = get(urljoin(BASE, p))                           # and wherever the redirects lead: the login form
    report(s in (301, 302, 303, 307, 308) and len(b) < 2000 and fs == 200 and urlsplit(final).path == "/login",
           f"locked /{p} -> {s} {h.get('location', '')} ... ends at {urlsplit(final).path} (no content without the password)")
s, h, _, _ = get(urljoin(BASE, "site/"), follow=False)
report(h.get("location", "").endswith("/login"), "/site/ without the password goes to /login")
s, h, _, _ = get(urljoin(BASE, "api/login"), follow=False)
report(s == 303 and h.get("location", "").endswith("/login"), f"GET /api/login goes back to the form (got {s})")
req = urllib.request.Request(urljoin(BASE, "api/login"), data=b"password=x", method="POST",
                             headers={"Origin": "https://evil.example", "Content-Type": "application/x-www-form-urlencoded"})
try:
    with urllib.request.build_opener(NoRedirect).open(req, timeout=20) as r:
        code = r.status
except urllib.error.HTTPError as e:
    code = e.code
report(code == 403, f"a login posted from another site is refused (got {code})")

# the online editor, checked from outside (no cookie): its sign-in page is open, everything else is closed
s, h, b, _ = get(urljoin(BASE, "admin"))
report(s == 200 and "noindex" in h.get("x-robots-tag", "") and "fonts.googleapis.com" in h.get("content-security-policy", ""),
       f"/admin (editor sign-in) answers 200, noindex, its own CSP (got {s})")
for p in ("admin/admin.css", "admin/login.js"):
    s, _, _, _ = get(urljoin(BASE, p))
    report(s == 200, f"/{p} (sign-in page file) -> {s}")
for p in ("admin/editor.js", "admin/editor.css", "admin/tastes.js", "admin/tastes.html", "admin/pool/pool.json", "admin/pool/t01.m4a", "admin/pool/t01.jpg"):
    s, _, _, final = get(urljoin(BASE, p))
    at_login = urlsplit(final).path == "/admin"
    report(s == 404 or at_login, f"editor file /{p} closed without signing in -> {s}{' (ends at /admin)' if at_login else ''}")
s, h, _, _ = get(urljoin(BASE, "admin/tastes"), follow=False)
report(s == 302 and h.get("location", "").endswith("/admin"), f"/admin/tastes without signing in goes to /admin (got {s})")
s, h, b, _ = get(urljoin(BASE, "api/admin/state"))
try:
    state = json.loads(b)
except ValueError:
    state = {}
report(s == 200 and state.get("signedIn") is False and set(state) == {"configured", "saving", "signedIn", "files"},
       f"/api/admin/state answers, tells nothing secret: {state}")
files = state.get("files") or {}
report(files.get("template") is True and files.get("pool", 0) >= 50,
       f"the editor's files are in the deployment (template, {files.get('pool')} excerpts)")
for p in ("api/admin/content", "api/admin/history", "api/admin/pool"):
    s, _, _, _ = get(urljoin(BASE, p))
    report(s == 401, f"/{p} without signing in -> {s} (must be 401)")
s, h, _, _ = get(urljoin(BASE, "api/admin-page"), follow=False)
report(s == 302 and h.get("location", "").endswith("/admin"), f"/api/admin-page without signing in goes to /admin (got {s})")
req = urllib.request.Request(urljoin(BASE, "api/admin/login"), data=b'{"password":"x"}', method="POST",
                             headers={"Origin": "https://evil.example", "Content-Type": "application/json"})
try:
    with urllib.request.build_opener(NoRedirect).open(req, timeout=20) as r:
        code = r.status
except urllib.error.HTTPError as e:
    code = e.code
report(code == 403, f"an editor sign-in posted from another site is refused (got {code})")

# private and work files must not be served
for p in (".env", ".env.local", ".vercel/project.json", ".git/config", "vercel.json", ".vercelignore", ".gitignore",
          "README.md", "DEPLOY-PROTOCOL.md", "DEPLOY-LOG.md", "CLAUDE.md", "tools/check_deploy.py", "tools/sync_site.py",
          "package.json", "package-lock.json", "middleware.js", "api/_lib/session.js", "api/_lib/session", "api/login.js",
          "node_modules/@vercel/functions/package.json",
          "admin.json", "data/admin.json", "data/content.json", "serve.py", "cms.py", "admin/editor.js",
          "site/admin/editor.js", "site/data/content.json", "site-src/template.json", "api/_lib/github.js", "api/_lib/store.js",
          "api/_lib/cms.js", "tools/mock_github.mjs", "tools/admin_e2e.mjs"):
    s, _, _, final = get(urljoin(BASE, p))
    at_login = urlsplit(final).path == "/login"         # sent to the login form: the file itself was not served
    report(s == 404 or at_login, f"private /{p} -> {s}{' (ends at /login)' if at_login else ''} (must be 404 or the login form)")

s, _, _, _ = get(urljoin(BASE, "no-such-page-xyz"))
report(s == 404, f"a missing page answers 404 (got {s})")

print(f"\n{fails} FAIL" if fails else "\nall PASS")
sys.exit(fails)
