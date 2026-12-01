// A stand-in for the parts of the GitHub API the online editor uses (api/_lib/github.js), for local tests only:
// it keeps a real git-like history in memory (blob ids are real git ids), refuses a commit that isn't on the tip (422),
// and "publishes" every new tip by writing its changed files into the folder vercel dev serves, after a delay, the way
// Vercel would. Nothing here ever talks to the real GitHub.
// Run: node tools/mock_github.mjs <folder of the test copy> <port> <token> [publish delay ms] [publishes to drop]
// The last one makes "Vercel" miss that many new tips, to test the editor's automatic re-publish.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join, relative } from 'node:path';

const [ROOT, PORT = '5197', TOKEN = 'mock-token-0123456789abcdef', DELAY = '4000', DROP = '0'] = process.argv.slice(2);
let drops = Number(DROP);                              // new tips "Vercel" never hears about
const DEPLOY_DELAY = Number(DELAY);                     // how long "Vercel" takes to publish a new tip
const blobs = new Map();          // blob id -> Buffer
const trees = new Map();          // tree id -> Map(path -> blob id)
const commits = new Map();        // commit id -> { tree, parents, message, date }
let head = null, n = 0, published = null;
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const gitId = (buf) => createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex');
const fakeId = (kind) => createHash('sha1').update(`${kind}-${++n}-${Math.random()}`).digest('hex');
function addBlob(buf) { const id = gitId(buf); blobs.set(id, buf); return id; }

// the starting commit: data/content.json, the page, and the excerpts (names and real blob ids)
function walk(dir) { return readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)])); }
const start = new Map();
for (const f of [join(ROOT, 'data', 'content.json'), ...walk(join(ROOT, 'public'))]) {
  start.set(relative(ROOT, f).split('\\').join('/'), addBlob(readFileSync(f)));
}
const firstTree = fakeId('tree'); trees.set(firstTree, start);
head = fakeId('commit'); commits.set(head, { tree: firstTree, parents: [], message: 'start', date: new Date().toISOString() });
published = head;
log(`mock GitHub on :${PORT}, ${start.size} files, head ${head.slice(0, 7)}`);

function fileAt(ref, path) {
  const id = ref === 'main' ? head : ref;
  const c = commits.get(id);
  if (!c) return null;
  const blob = trees.get(c.tree).get(path);
  return blob ? blobs.get(blob) : null;
}
function changed(c, path) {
  const mine = trees.get(c.tree).get(path);
  const before = c.parents[0] ? trees.get(commits.get(c.parents[0]).tree).get(path) : undefined;
  return mine !== before;
}
// what Vercel does on a new tip: publish its files (here: write what changed into the test copy)
function publish(id) {
  setTimeout(() => {
    if (id !== head) return;                                       // a newer save came meanwhile
    const now = trees.get(commits.get(id).tree), was = trees.get(commits.get(published).tree);
    let k = 0;
    for (const [path, blob] of now) {
      if (was.get(path) === blob) continue;
      const out = join(ROOT, path);
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, blobs.get(blob)); k++;
    }
    published = id;
    log(`published ${id.slice(0, 7)} (${k} files written)`);
  }, DEPLOY_DELAY);
}

function send(res, status, data, type = 'application/json') {
  const body = Buffer.isBuffer(data) ? data : Buffer.from(typeof data === 'string' ? data : JSON.stringify(data));
  res.writeHead(status, { 'Content-Type': type, 'Content-Length': body.length });
  res.end(body);
}

createServer((req, res) => {
  let raw = '';
  req.on('data', (d) => { raw += d; });
  req.on('end', () => {
    const url = new URL(req.url, 'http://x');
    const m = /^\/repos\/[^/]+\/[^/]+(\/.*)$/.exec(url.pathname);
    log(req.method, url.pathname.replace(/^\/repos\/[^/]+\/[^/]+/, '') + url.search);
    if (req.headers.authorization !== `Bearer ${TOKEN}`) return send(res, 401, { message: 'Bad credentials' });
    if (!m) return send(res, 404, { message: 'Not Found' });
    const p = m[1], body = raw ? JSON.parse(raw) : {};
    let x;
    if (req.method === 'GET' && (x = /^\/git\/ref\/heads\/(.+)$/.exec(p))) return send(res, 200, { object: { sha: head } });
    if (req.method === 'GET' && (x = /^\/git\/commits\/([0-9a-f]{40})$/.exec(p))) {
      const c = commits.get(x[1]);
      return c ? send(res, 200, { sha: x[1], tree: { sha: c.tree }, message: c.message, committer: { date: c.date } }) : send(res, 404, { message: 'Not Found' });
    }
    if (req.method === 'POST' && p === '/git/trees') {
      const base = trees.get(body.base_tree);
      if (!base) return send(res, 422, { message: 'base tree' });
      const t = new Map(base);
      for (const e of body.tree) {
        if (e.content !== undefined) t.set(e.path, addBlob(Buffer.from(e.content, 'utf8')));
        else if (blobs.has(e.sha)) t.set(e.path, e.sha);
        else return send(res, 422, { message: `unknown blob ${e.sha}` });
      }
      const id = fakeId('tree'); trees.set(id, t);
      return send(res, 201, { sha: id });
    }
    if (req.method === 'POST' && p === '/git/commits') {
      const id = fakeId('commit');
      commits.set(id, { tree: body.tree, parents: body.parents, message: body.message, date: new Date().toISOString() });
      return send(res, 201, { sha: id });
    }
    if (req.method === 'PATCH' && (x = /^\/git\/refs\/heads\/(.+)$/.exec(p))) {
      const c = commits.get(body.sha);
      if (!c || c.parents[0] !== head) return send(res, 422, { message: 'Update is not a fast forward' });
      head = body.sha;
      log(`main -> ${head.slice(0, 7)} "${c.message}"`);
      if (drops > 0) { drops--; log(`publish of ${head.slice(0, 7)} dropped (as if Vercel never heard about it)`); }
      else publish(head);
      return send(res, 200, { object: { sha: head } });
    }
    if (req.method === 'GET' && (x = /^\/contents\/(.+)$/.exec(p))) {
      const path = decodeURIComponent(x[1]), ref = url.searchParams.get('ref') || 'main';
      const file = fileAt(ref, path);
      if (file) return send(res, 200, file, 'text/plain; charset=utf-8');
      const c = commits.get(ref === 'main' ? head : ref);
      if (!c) return send(res, 404, { message: 'Not Found' });
      const list = [...trees.get(c.tree)].filter(([k]) => dirname(k) === path).map(([k, sha]) => ({ name: k.split('/').pop(), type: 'file', sha }));
      return list.length ? send(res, 200, list) : send(res, 404, { message: 'Not Found' });
    }
    if (req.method === 'GET' && p === '/commits') {
      const path = url.searchParams.get('path'), out = [];
      for (let id = head; id; id = commits.get(id).parents[0]) {
        const c = commits.get(id);
        if (!path || changed(c, path)) out.push({ sha: id, commit: { message: c.message, committer: { date: c.date } } });
      }
      return send(res, 200, out.slice(0, Number(url.searchParams.get('per_page') || 30)));
    }
    send(res, 404, { message: 'Not Found' });
  });
}).listen(Number(PORT), '127.0.0.1');
