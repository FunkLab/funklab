// Renders public/site/index.html from data/content.json with the online renderer (api/_lib/cms.js), and writes
// public/site/version.json with the content's version. Run from the repo root: node tools/render.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { load, render } from '../api/_lib/cms.js';

const saved = JSON.parse(readFileSync('data/content.json', 'utf8'));
const page = render(load(saved));
writeFileSync('public/site/index.html', page, 'utf8');
writeFileSync('public/site/version.json', JSON.stringify({ version: saved.version || 'seed' }) + '\n', 'utf8');
console.log(`public/site/index.html rendered (${page.length} characters), version ${saved.version || 'seed'}`);
