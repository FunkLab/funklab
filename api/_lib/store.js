/* FUNKLAB · reading and saving the site's content for the online editor (on top of github.js and cms.js). */
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as cms from './cms.js';
import * as gh from './github.js';

export const CONTENT = 'data/content.json';

/* the current content, straight from the repo (fresh even before Vercel has published the last save).
   Keeps the version and the time of the save, which the editor uses to tell when the site is updated. */
export async function current() {
  const head = await gh.headSha();
  const saved = JSON.parse(await gh.readText(CONTENT, head));
  return { content: withStamp(cms.load(saved), saved), head };
}

/* the content this deployment was built with: the fallback when GitHub can't be reached */
export function bundled() {
  const saved = JSON.parse(readFileSync(join(process.cwd(), CONTENT), 'utf8'));
  return withStamp(cms.load(saved), saved);
}

function withStamp(content, saved) {
  if (typeof saved.version === 'string') content.version = saved.version;
  if (typeof saved.saved === 'string') content.saved = saved.saved;
  return content;
}

/* saves a validated copy as one commit: the content, the page rendered from it, the version stamp the editor waits
   for, and the picked music (copies of the chosen excerpts, by their id in the repo, so nothing is uploaded) */
export async function save(content, message) {
  const now = new Date();
  const version = now.toISOString().replace(/[-:]/g, '').slice(0, 15) + '-' + randomBytes(3).toString('hex');
  const copy = { ...content, saved: now.toISOString(), version };
  const files = [
    { path: CONTENT, content: JSON.stringify(copy, null, 2) + '\n' },
    { path: 'public/site/index.html', content: cms.render(copy) },
    { path: 'public/site/version.json', content: JSON.stringify({ version }) + '\n' }
  ];
  const picks = Object.entries(copy.tastes || {}).filter(([, id]) => id);
  if (picks.length) {
    const excerpts = await gh.folder('public/admin/pool');
    for (const [record, id] of picks) {
      if (!excerpts[`${id}.m4a`]) throw Object.assign(new Error(`excerpt ${id} is not in the repo`), { status: 422 });
      files.push({ path: `public/site/media/taste-${record}.m4a`, sha: excerpts[`${id}.m4a`] });
    }
  }
  const commit = await gh.commit(files, message);
  return { content: copy, version, commit };
}
