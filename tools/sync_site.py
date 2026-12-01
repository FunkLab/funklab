"""Brings the design of the new site from the local project (C:\\FunClub\\funklab-site) into this repo.
The texts, links, sections and music are NOT taken from there: since the online editor, they live in
data/content.json here, which the editor commits. This script never overwrites them.

What it does, in order (it stops at the first problem):
0. Runs the local tools/stamp_assets.py: every style and script link in the page gets a ?v= stamp from the file's content.
1. Checks the local project: its page is what its saved texts render, and every file the page needs is there.
2. site-src/template.json: the page template and every element the content system touches, with exact positions
   (in UTF-16 units, as JavaScript counts), read by cms.py. The online editor (api/_lib/cms.js) renders from it.
3. public/site/: the site's files (styles, scripts, pictures, videos), but not index.html and not the picked music
   (media/taste-*.m4a), which belong to the content.
4. public/admin/: the editor's script and styles (shared with the local editor), and the music excerpts to pick from.
5. data/content.json: created once from the local saved texts if it doesn't exist yet (--seed replaces it on purpose).
6. public/site/index.html: rendered from data/content.json by the online renderer (node tools/render.mjs).

Run from the repo root:  python tools/sync_site.py   [--seed]"""
import filecmp
import json
import shutil
import subprocess
import sys
from pathlib import Path

LOCAL = Path(r"C:\FunClub\funklab-site")
REPO = Path(__file__).resolve().parent.parent
SITE = REPO / "public" / "site"
ADMIN = REPO / "public" / "admin"
POOL = ADMIN / "pool"
CONTENT = REPO / "data" / "content.json"
FORBIDDEN = {"admin.json", "content.json", "serve.py", "cms.py", ".env", ".env.local"}

sys.path.insert(0, str(LOCAL))
import cms  # noqa: E402


def stop(message):
    sys.exit("STOP: " + message)


# 0. version stamps on the page's own style and script files (a changed file gets a new address, so no browser
#    keeps an old copy); this re-renders the local page too
r = subprocess.run([sys.executable, str(LOCAL / "tools" / "stamp_assets.py")], capture_output=True, text=True, cwd=LOCAL)
if r.returncode:
    stop("stamping the style and script files failed:\n" + r.stdout + r.stderr)
print(r.stdout.strip())

# 1. the local project is consistent
if (LOCAL / "public" / "index.html").read_text(encoding="utf-8") != cms.render(cms.load()):
    stop("the local public/index.html is not what its saved texts render. Start the local site once (it re-renders), then retry.")
check = subprocess.run([sys.executable, str(LOCAL / "tools" / "check_files.py")], capture_output=True, text=True, cwd=LOCAL)
if "missing: none" not in check.stdout:
    stop("check_files found missing files:\n" + check.stdout)
tpl = cms._template()
if cms.render(cms.defaults(), tpl) != tpl:
    stop("the template no longer round-trips (render of its own defaults != the template)")

# 2. the template for the online renderer
units = [0]                                    # UTF-16 position of every Python (code point) position
for ch in tpl:
    units.append(units[-1] + (2 if ord(ch) > 0xFFFF else 1))
found = []
for it in cms._scan(tpl):
    found.append({"tag": it["tag"], "attrs": [[k, v] for k, v in it["attrs"]],
                  "start": units[it["start"]], "open_end": units[it["open_end"]],
                  "inner": [units[it["inner"][0]], units[it["inner"][1]]] if "inner" in it else None})
out = {"note": "Made by tools/sync_site.py from funklab-site/src/index.html. Do not edit.",
       "template": tpl, "found": found, "fields": cms.fields(tpl), "defaults": cms.defaults(tpl),
       "meta": cms._meta(tpl), "sections": cms.sections(tpl)}
(REPO / "site-src").mkdir(exist_ok=True)
(REPO / "site-src" / "template.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
print(f"template.json: {len(found)} elements, {len(out['fields'])} editable texts, {len(out['sections'])} sections")

# 3. the site's files, without the content-managed ones
src_public = LOCAL / "public"
bad = [p for p in src_public.rglob("*") if p.name in FORBIDDEN or p.suffix == ".py"]
if bad:
    stop("private or server files inside the local public/: " + ", ".join(map(str, bad)))
keep = {SITE / "index.html", SITE / "version.json"} | set(SITE.glob("media/taste-*.m4a"))
for p in sorted(SITE.rglob("*"), reverse=True):          # remove files the local site no longer has
    rel = p.relative_to(SITE)
    if p in keep or (src_public / rel).exists():
        continue
    p.unlink() if p.is_file() else p.rmdir()
copied = 0
for p in src_public.rglob("*"):
    rel = p.relative_to(src_public)
    if p.is_dir() or rel.as_posix() == "index.html" or (rel.parent.as_posix() == "media" and p.name.startswith("taste-")):
        continue
    dst = SITE / rel
    if not dst.exists() or not filecmp.cmp(p, dst, shallow=False):
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(p, dst)
        copied += 1
print(f"public/site: {copied} files updated")

# 4. the editor and the excerpts
ADMIN.mkdir(parents=True, exist_ok=True)
for name in ("editor.js", "editor.css"):
    shutil.copy2(LOCAL / "admin" / name, ADMIN / name)
POOL.mkdir(exist_ok=True)
pool_src = LOCAL / "data" / "taste-pool"
n = 0
for p in pool_src.iterdir():
    if p.suffix in (".m4a", ".jpg") or p.name == "pool.json":
        dst = POOL / p.name
        if not dst.exists() or not filecmp.cmp(p, dst, shallow=False):
            shutil.copy2(p, dst)
            n += 1
print(f"public/admin: editor files copied, {n} excerpt files updated")

# 5. the content (only created here once)
if "--seed" in sys.argv or not CONTENT.exists():
    seed = cms.load()
    seed["version"] = "seed"
    CONTENT.parent.mkdir(exist_ok=True)
    CONTENT.write_text(json.dumps(seed, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print("data/content.json: created from the local saved texts")

# 6. the page, from the online content
r = subprocess.run(["node", str(REPO / "tools" / "render.mjs")], capture_output=True, text=True, cwd=REPO)
if r.returncode:
    stop("rendering failed:\n" + r.stdout + r.stderr)
print(r.stdout.strip())
