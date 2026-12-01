"""Writes test cases with the answers of the local content system (funklab-site/cms.py), so tools/parity.mjs can
check that the online one (api/_lib/cms.js) gives exactly the same: rendered pages byte for byte, and the same
cleaning, accepting and refusing of what the editor sends. Run from the repo root:
    python tools/parity_cases.py  &&  node tools/parity.mjs"""
import copy
import json
import random
import sys
from pathlib import Path

sys.path.insert(0, r"C:\FunClub\funklab-site")
import cms  # noqa: E402

OUT = Path(r"C:\FunClub\_work\parity\cases.json")
random.seed(7)
current = cms.load()
TRICKY = ['<b>"bold" & \'quote\'</b>', "שלום עולם 🪩 ✦", "a\u200fb\u200ec", "tab\there\nnew line", "  spaces   inside  ",
          "e\u0301 (combining)", "\u202eRTL override\u202c", "zero\u200bwidth", "\x00\x07control", "x" * 700, "🇮🇱" * 320,
          "", "   ", "&amp; already", "1 < 2 > 0", "סוף."]

renders = []
d = cms.defaults()
renders.append(("defaults", d))
renders.append(("current", current))
c = copy.deepcopy(current); c["sections"] = {k: False for k in c["sections"]}; renders.append(("all sections off", c))
c = copy.deepcopy(current); c["sections"]["about"] = False; c["sections"]["contact"] = False; renders.append(("about+contact off", c))
c = copy.deepcopy(current)
c["links"].update({"whatsapp": "050-123-4567", "instagram": "funk.lab_2", "set-happy": "https://soundcloud.com/x?a=1&b='2'",
                   "set-hafla": "", "set-israeli": "http://a.b/\"q\""})
c["meta"] = {"title": 'FUNK "LAB" <&> \'x\'', "description": 'desc "with" <tags> & \'quotes\''}
renders.append(("links and meta", c))
c = copy.deepcopy(current)
for i, k in enumerate(c["texts"]):
    t = TRICKY[i % len(TRICKY)]
    c["texts"][k] = {"en": cms._clean_line(t, 600), "he": cms._clean_line(TRICKY[(i + 3) % len(TRICKY)], 600)}
renders.append(("tricky texts", c))
c = copy.deepcopy(current)
f = cms.fields()
for k, v in f.items():                                    # placeholders: some still the default, some filled
    if v["placeholder"]:
        c["texts"][k] = {"en": v["en"], "he": "מולא"} if random.random() < .5 else {"en": "Filled", "he": v["he"] or v["en"]}
c["tastes"] = {"happy": "t34", "hafla": "", "israeli": "t07"}
renders.append(("placeholders + tastes", c))
for n in range(6):
    c = copy.deepcopy(current)
    for k in c["texts"]:
        if random.random() < .6:
            c["texts"][k] = {"en": cms._clean_line(random.choice(TRICKY), 600), "he": cms._clean_line(random.choice(TRICKY), 600)}
    c["sections"] = {k: random.random() < .6 for k in c["sections"]}
    c["tastes"] = {r: random.choice(["", "t01", "t52", "t29"]) for r in cms.RECORDS}
    c["links"]["whatsapp"] = random.choice(["", "+972 50 123 4567", "0521112222"])
    renders.append((f"random {n}", c))
for p in cms.THEMES:                                       # every colour theme on <html>
    c = copy.deepcopy(current)
    c["theme"] = {"preset": p, "custom": {"night": "#1A0B2E", "gold": "#C0C0C8", "light": "#EEEAF4", "text": "#F4F1FA"}}
    renders.append((f"theme {p}", c))
c = copy.deepcopy(current); c["theme"] = {"preset": "custom", "custom": {"night": '#000" x="', "gold": 5}}
renders.append(("theme custom with bad colours (render keeps the defaults)", c))
c = copy.deepcopy(current); c["theme"] = "silver"
renders.append(("theme not an object", c))

validations = [None, [], {}, {"texts": []}, {"texts": {"nav.about": "plain string"}},
               {"texts": {"nav.about": {"en": 5, "he": None}}}, {"texts": {"__proto__": {"en": "x"}, "constructor": {"en": "y"}}}]
for t in TRICKY:
    validations.append({"texts": {"nav.about": {"en": t, "he": t}}, "meta": {"title": t or "T", "description": t}})
for w in ["050-123-4567", "+972 50 123 4567", "12345", "abc", "٠٥٠١٢٣٤٥٦٧", "0501234567890123456", " 050 1234567 ", "(050)1234567", "00972501234567"]:
    validations.append({"links": {"whatsapp": w}})
for i in ["@funk", "https://www.instagram.com/funk.lab/", "instagram.com/abc?x=1", "bad name!", "", "@@a//", "a" * 31]:
    validations.append({"links": {"instagram": i}})
for s in ["soundcloud.com/x", "http://a.b", "ftp://x.y", "https://nodot", "https://a.b c", "javascript:alert(1)", "HTTPS://A.B/C",
          "https://", "//a.b", "mixcloud.com/x/y?z=1#h"]:
    validations.append({"links": {"set-happy": s}})
validations += [{"meta": {"title": ""}}, {"meta": {"title": "   "}}, {"meta": {"title": "x" * 200, "description": "y" * 400}},
                {"tastes": {"happy": "t34"}}, {"tastes": {"happy": "t99"}}, {"tastes": {"happy": "x"}}, {"tastes": {"happy": 5}},
                {"tastes": {"hafla": ""}}, {"sections": {"about": "yes", "music": False}}, {"sections": []},
                {"links": {"whatsapp": 12345, "instagram": None}}, {"extra": 1, "version": "v", "saved": "s"},
                {"theme": {"preset": "silver"}}, {"theme": {"preset": "pink"}}, {"theme": {"preset": None}}, {"theme": {"preset": []}},
                {"theme": "neon"}, {"theme": []}, {"theme": {"custom": {"night": "#abcdef"}}},
                {"theme": {"preset": "custom", "custom": {"night": "#1a0b2e", "gold": "#C0C0C8", "light": "#eeeaf4", "text": "#F4F1FA"}}},
                {"theme": {"preset": "custom", "custom": {"night": "red"}}}, {"theme": {"preset": "custom", "custom": {"gold": "#12345"}}},
                {"theme": {"preset": "custom", "custom": {"text": None}}}, {"theme": {"preset": "custom", "custom": {"light": "#1234567"}}},
                {"theme": {"preset": "custom", "custom": {"night": "#ABCDEF\n"}}}, {"theme": {"preset": "custom", "custom": []}},
                {"theme": {"preset": "gold", "custom": {"extra": "#000000", "__proto__": "#111111"}}}]

expected_v = []
for inc in validations:
    content, problem = cms.validate(copy.deepcopy(inc))
    expected_v.append({"incoming": inc, "content": content, "problem": list(problem) if problem else None})

OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(json.dumps({"current": current,
                           "renders": [{"name": n, "content": c, "html": cms.render(c)} for n, c in renders],
                           "validations": expected_v}, ensure_ascii=False), encoding="utf-8")
print(f"{len(renders)} render cases, {len(expected_v)} validation cases -> {OUT}")
