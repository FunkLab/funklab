"""Copies the new site into public/site/ (behind the password on funklabtlv.com/site/).
Only C:\\FunClub\\funklab-site\\public goes in: never the editor, the password, the saved texts or the server.
Before copying it checks that the page is exactly what the saved texts render (cms), and that every file the page
needs is there. Run from the repo root:  python tools/sync_site.py"""
import filecmp
import shutil
import subprocess
import sys
from pathlib import Path

SRC_ROOT = Path(r"C:\FunClub\funklab-site")
SRC = SRC_ROOT / "public"
DST = Path(__file__).resolve().parent.parent / "public" / "site"
FORBIDDEN = {"admin.json", "content.json", "serve.py", "cms.py", "editor.js", "editor.css", "tastes.html", ".env", ".env.local"}

sys.path.insert(0, str(SRC_ROOT))
import cms  # noqa: E402

page = (SRC / "index.html").read_text(encoding="utf-8")
if page != cms.render(cms.load()):
    sys.exit("STOP: public/index.html is not what the saved texts render. Start the local site once (it re-renders), then retry.")
check = subprocess.run([sys.executable, str(SRC_ROOT / "tools" / "check_files.py")], capture_output=True, text=True, cwd=SRC_ROOT)
if "missing: none" not in check.stdout:
    sys.exit("STOP: check_files found missing files:\n" + check.stdout)
bad = [p for p in SRC.rglob("*") if p.name in FORBIDDEN or p.suffix in (".py", ".json") and p.name != "manifest.json"]
if bad:
    sys.exit("STOP: private or server files inside public/: " + ", ".join(str(p) for p in bad))

if DST.exists():
    shutil.rmtree(DST)
shutil.copytree(SRC, DST)
same = filecmp.dircmp(SRC, DST)
files = [p for p in DST.rglob("*") if p.is_file()]
print(f"copied {len(files)} files, {sum(p.stat().st_size for p in files) / 1e6:.1f} MB -> {DST}")
print("identical top level:", not (same.left_only or same.right_only or same.diff_files))
