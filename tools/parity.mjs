// Checks the online content system (api/_lib/cms.js) against the local one (cms.py), using the cases and answers
// written by tools/parity_cases.py. Run from the repo root:  python tools/parity_cases.py && node tools/parity.mjs
import { readFileSync } from 'node:fs';
import { render, validate } from '../api/_lib/cms.js';

const cases = JSON.parse(readFileSync('C:/FunClub/_work/parity/cases.json', 'utf8'));
let fails = 0, n = 0;
for (const c of cases.renders) {
  n++;
  const html = render(c.content);
  if (html !== c.html) {
    fails++;
    let i = 0;
    while (i < html.length && html[i] === c.html[i]) i++;
    console.log(`FAIL render "${c.name}" differs at ${i}:\n  js: ${JSON.stringify(html.slice(i - 40, i + 60))}\n  py: ${JSON.stringify(c.html.slice(i - 40, i + 60))}`);
  }
}
for (const v of cases.validations) {
  n++;
  const [content, problem] = validate(structuredClone(v.incoming), structuredClone(cases.current));
  const got = JSON.stringify({ content, problem }), want = JSON.stringify({ content: v.content, problem: v.problem });
  if (got !== want) {
    fails++;
    let i = 0;
    while (i < got.length && got[i] === want[i]) i++;
    console.log(`FAIL validate ${JSON.stringify(v.incoming).slice(0, 120)}\n  js: ${got.slice(Math.max(0, i - 60), i + 80)}\n  py: ${want.slice(Math.max(0, i - 60), i + 80)}`);
  }
}
console.log(fails ? `\n${fails} of ${n} differ` : `\nall ${n} cases identical (renders byte for byte, validation results)`);
process.exit(fails ? 1 : 0);
