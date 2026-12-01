/* FUNKLAB · where the online editor keeps the site's content: in this repo on GitHub (data/content.json), one commit
   per save. Vercel publishes every commit on main, so a save goes live by itself, and every earlier version stays in
   the history (and can be restored).
   - FUNKLAB_GITHUB_TOKEN: a fine-grained token with Contents read and write on this repo only. Never sent to the browser.
   - FUNKLAB_GITHUB_API / _REPO / _BRANCH: only for local tests (a stand-in GitHub); production uses the defaults. */
const RAW = 'application/vnd.github.raw+json';
const api = () => (process.env.FUNKLAB_GITHUB_API || 'https://api.github.com').replace(/\/+$/, '');
const repo = () => process.env.FUNKLAB_GITHUB_REPO || 'FunkLab/funklab';
const branch = () => process.env.FUNKLAB_GITHUB_BRANCH || 'main';

export const configured = () => (process.env.FUNKLAB_GITHUB_TOKEN || '').length >= 20;

async function call(method, path, body, accept) {
  const headers = {
    Authorization: `Bearer ${process.env.FUNKLAB_GITHUB_TOKEN}`,
    Accept: accept || 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'funklab-online-editor'
  };
  if (body) headers['Content-Type'] = 'application/json';
  const r = await fetch(`${api()}/repos/${repo()}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) {
    const e = new Error(`GitHub ${method} ${path.split('?')[0]} answered ${r.status}`);
    e.status = r.status;
    throw e;
  }
  return accept === RAW ? r.text() : r.json();
}

export async function headSha() {
  return (await call('GET', `/git/ref/heads/${branch()}`)).object.sha;
}

/* a file's text at a commit (by its id, so it is exactly that version) */
export function readText(path, ref) {
  return call('GET', `/contents/${path}?ref=${encodeURIComponent(ref)}`, null, RAW);
}

/* the files in a folder: { name: blob id } */
export async function folder(path, ref) {
  const list = await call('GET', `/contents/${path}?ref=${encodeURIComponent(ref || branch())}`);
  return Object.fromEntries(list.filter((f) => f.type === 'file').map((f) => [f.name, f.sha]));
}

/* the saves of a file, newest first: [{ id, saved, message }] */
export async function history(path, count = 40) {
  const list = await call('GET', `/commits?sha=${encodeURIComponent(branch())}&path=${encodeURIComponent(path)}&per_page=${count}`);
  return list.map((c) => ({ id: c.sha, saved: c.commit.committer.date, message: c.commit.message }));
}

/* publishes main again: an empty commit (the same files as the tip) is a new push, which makes Vercel build again,
   for the rare time it never heard about a save. Skipped when the tip is already such a commit from the last 2
   minutes, or when main moved meanwhile (that push publishes anyway). Returns the new commit id, or null. */
export const REPUBLISH = 'Republish: the last save had not reached the site (online editor)';
export async function republish(head) {
  const base = await call('GET', `/git/commits/${head}`);
  const when = Date.parse((base.committer && base.committer.date) || '');
  if ((base.message || '').startsWith('Republish:') && Date.now() - when < 120000) return null;
  const made = await call('POST', '/git/commits', { message: REPUBLISH, tree: base.tree.sha, parents: [head] });
  try {
    await call('PATCH', `/git/refs/heads/${branch()}`, { sha: made.sha, force: false });
    return made.sha;
  } catch (e) {
    if (e.status === 422) return null;
    throw e;
  }
}

/* one commit with all the files: { path, content } for text, { path, sha } to reuse a file already in the repo.
   If main moves meanwhile (another save, or a code push), it is built again on the new tip. Returns the commit id. */
export async function commit(files, message) {
  for (let attempt = 1; ; attempt++) {
    const head = await headSha();
    const base = await call('GET', `/git/commits/${head}`);
    const tree = await call('POST', '/git/trees', {
      base_tree: base.tree.sha,
      tree: files.map((f) => (f.sha ? { path: f.path, mode: '100644', type: 'blob', sha: f.sha }
                                     : { path: f.path, mode: '100644', type: 'blob', content: f.content }))
    });
    const made = await call('POST', '/git/commits', { message, tree: tree.sha, parents: [head] });
    try {
      await call('PATCH', `/git/refs/heads/${branch()}`, { sha: made.sha, force: false });
      return made.sha;
    } catch (e) {
      if (e.status !== 422 || attempt >= 3) throw e;
    }
  }
}
