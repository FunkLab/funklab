/* FUNKLAB · the content system of the online editor: a faithful port of funklab-site/cms.py (load, validate, render).
   The template is read once by Python (tools/sync_site.py → site-src/template.json): the page itself, and every element
   the content system touches with its exact position, counted in UTF-16 units as JavaScript counts. So this file never
   parses HTML, and tools/parity.mjs checks that it renders, byte for byte, what cms.py renders. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const RECORDS = ['happy', 'hafla', 'israeli'];
export const LIMITS = { text: 600, title: 120, description: 300, url: 500 };
// the colour themes (css/style.css): gold is the design itself, the others set data-theme on <html>, and "custom"
// also carries its four colours in the style attribute of <html> (--c-night, --c-gold, --c-light, --c-text)
export const THEMES = ['gold', 'silver', 'rose', 'neon', 'sunset', 'custom'];
export const THEME_COLOURS = { night: '#0A1230', gold: '#D9B45A', light: '#F4EAD6', text: '#F5EEDF' };
const COLOUR = /^#[0-9A-Fa-f]{6}$/;

const own = (o, k) => o !== null && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);
const isObj = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);

let T = null;
export function template() {
  if (!T) T = JSON.parse(readFileSync(join(process.cwd(), 'site-src', 'template.json'), 'utf8'));
  return T;
}
let P = null;
export function pool() {
  if (!P) {
    try { P = JSON.parse(readFileSync(join(process.cwd(), 'public', 'admin', 'pool', 'pool.json'), 'utf8')); } catch { P = []; }
  }
  return P;
}
export function useTemplate(t, p) { T = t; if (p) P = p; }      // for the tools and tests

/* whether this deployment carries the files the editor needs (shown by /api/admin/state; nothing secret) */
export function selfCheck() {
  const out = { template: false, pool: 0 };
  try { out.template = template().found.length > 0; } catch { /* missing from the bundle */ }
  try { out.pool = pool().length; } catch { /* missing */ }
  return out;
}

/* ---------------------------------------------------------------- the saved copy */

/* the template's defaults with the saved values laid over them (cms.load) */
export function load(saved) {
  const base = structuredClone(template().defaults);
  if (!isObj(saved)) return base;
  if (isObj(saved.texts)) {
    for (const [key, val] of Object.entries(saved.texts)) {
      if (own(base.texts, key) && isObj(val)) {
        for (const lang of ['en', 'he']) if (typeof val[lang] === 'string') base.texts[key][lang] = val[lang];
      }
    }
  }
  for (const part of ['links', 'meta', 'tastes']) {
    if (!isObj(saved[part])) continue;
    for (const [key, val] of Object.entries(saved[part])) if (own(base[part], key) && typeof val === 'string') base[part][key] = val;
  }
  if (isObj(saved.sections)) {
    for (const [key, val] of Object.entries(saved.sections)) if (own(base.sections, key) && typeof val === 'boolean') base.sections[key] = val;
  }
  if (!isObj(base.theme)) base.theme = { preset: 'gold', custom: { ...THEME_COLOURS } };     // a template from before the themes
  const theme = isObj(saved.theme) ? saved.theme : {};
  if (THEMES.includes(theme.preset)) base.theme.preset = theme.preset;
  if (isObj(theme.custom)) {
    for (const [key, val] of Object.entries(theme.custom)) {
      if (own(base.theme.custom, key) && typeof val === 'string' && COLOUR.test(val)) base.theme.custom[key] = val.toUpperCase();
    }
  }
  return base;
}

const CONTROL = /\p{C}/u;
export function cleanLine(value, limit) {
  value = value.normalize('NFC');
  let out = '';
  for (const ch of value) {
    if (ch === '\t' || ch === '\n' || ch === '‎' || ch === '‏' || !CONTROL.test(ch)) out += ch;
  }
  out = out.replace(/\s+/gu, ' ').trim();
  return Array.from(out).slice(0, limit).join('');      // by characters, as Python slices
}

/* the number for wa.me: digits with the country code (an Israeli 05x number gets 972) */
export function whatsappDigits(number) {
  let digits = (number || '').replace(/\P{Nd}/gu, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('0')) digits = '972' + digits.slice(1);
  return digits;
}

/* checks a whole copy sent by the editor against the current one. Returns [content, null] or [null, [message, field]] */
export function validate(incoming, current) {
  if (!isObj(incoming)) return [null, ['The copy is missing.', null]];
  const out = { texts: {}, links: {}, meta: {} };

  const texts = isObj(incoming.texts) ? incoming.texts : {};
  for (const [key, cur] of Object.entries(current.texts)) {
    let val = own(texts, key) ? texts[key] : cur;
    if (!isObj(val)) val = cur;
    out.texts[key] = {};
    for (const lang of ['en', 'he']) {
      out.texts[key][lang] = cleanLine(typeof val[lang] === 'string' ? val[lang] : cur[lang], LIMITS.text);
    }
  }

  const links = isObj(incoming.links) ? incoming.links : {};
  for (const [key, cur] of Object.entries(current.links)) {
    let val = own(links, key) ? links[key] : cur;
    val = cleanLine(typeof val === 'string' ? val : cur, LIMITS.url);
    if (key === 'whatsapp' && val) {
      const n = whatsappDigits(val).length;
      if (!/^[+\p{Nd}\s()\-]{7,25}$/u.test(val) || n < 9 || n > 15) {
        return [null, ["This doesn't look like a phone number. Example: 050-123-4567", 'links.whatsapp']];
      }
    } else if (key.startsWith('instagram')) {
      const m = /instagram\.com\/([^/?#\s]+)/u.exec(val);
      val = (m ? m[1] : val).replace(/^@+/, '').replace(/^\/+|\/+$/g, '');
      if (!/^[A-Za-z0-9._]{1,30}$/.test(val)) {
        return [null, ['An Instagram name may hold only English letters, digits, dots and underscores.', `links.${key}`]];
      }
    } else if (key.startsWith('set-') && val) {
      if (!/^https?:\/\//i.test(val)) val = 'https://' + val;
      const m = /^([A-Za-z][A-Za-z0-9+.-]*):\/\/([^/?#]*)/.exec(val);
      const scheme = m ? m[1].toLowerCase() : '';
      if (!m || (scheme !== 'http' && scheme !== 'https') || !m[2].includes('.') || val.includes(' ')) {
        return [null, ["This doesn't look like a web link. It should start with https://", `links.${key}`]];
      }
    }
    out.links[key] = val;
  }

  const meta = isObj(incoming.meta) ? incoming.meta : {};
  for (const [key, cur] of Object.entries(current.meta)) {
    const val = own(meta, key) ? meta[key] : cur;
    out.meta[key] = cleanLine(typeof val === 'string' ? val : cur, LIMITS[key]);
  }
  if (!out.meta.title) return [null, ["The page title can't be empty.", 'meta.title']];

  const tastes = isObj(incoming.tastes) ? incoming.tastes : {};
  const ids = new Set(pool().map((p) => p.id));
  out.tastes = {};
  for (const [key, cur] of Object.entries(current.tastes)) {
    let val = own(tastes, key) ? tastes[key] : cur;
    if (typeof val !== 'string') val = cur;
    if (val && !(/^t[0-9]{2,3}$/.test(val) && ids.has(val))) return [null, ['That piece of music could not be found.', `tastes.${key}`]];
    out.tastes[key] = val;
  }

  // which parts of the page are shown (true) or switched off (false)
  const shown = isObj(incoming.sections) ? incoming.sections : {};
  out.sections = {};
  for (const [key, cur] of Object.entries(current.sections)) out.sections[key] = typeof shown[key] === 'boolean' && own(shown, key) ? shown[key] : cur;

  // the colour theme: one of the ready ones or "custom", whose four colours are #RRGGBB
  const theme = isObj(incoming.theme) ? incoming.theme : {};
  const curTheme = isObj(current.theme) ? current.theme : { preset: 'gold', custom: { ...THEME_COLOURS } };
  const preset = own(theme, 'preset') ? theme.preset : curTheme.preset;
  if (!THEMES.includes(preset)) return [null, ["That colour theme doesn't exist.", 'theme.preset']];
  const custom = isObj(theme.custom) ? theme.custom : {};
  out.theme = { preset, custom: {} };
  for (const [key, cur] of Object.entries(curTheme.custom)) {
    const val = own(custom, key) ? custom[key] : cur;
    if (typeof val !== 'string' || !COLOUR.test(val)) return [null, ['A colour must look like #1A2B3C.', `theme.custom.${key}`]];
    out.theme.custom[key] = val.toUpperCase();
  }
  return [out, null];
}

/* ---------------------------------------------------------------- rendering the page */

function esc(s, quote) {           // Python's html.escape
  s = s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return quote ? s.replace(/"/g, '&quot;').replace(/'/g, '&#x27;') : s;
}
function tag(name, attrs) {
  return '<' + [name, ...attrs.map(([k, v]) => (v === null ? k : `${k}="${esc(v, true)}"`))].join(' ') + '>';
}
/* value: a string, null for a bare attribute, or false to remove it. Keeps the attribute's place. */
function set(attrs, name, value) {
  for (let i = 0; i < attrs.length; i++) {
    if (attrs[i][0] === name) {
      if (value === false) attrs.splice(i, 1); else attrs[i] = [name, value];
      return;
    }
  }
  if (value !== false) attrs.push([name, value]);
}

export function render(content) {
  const t = template(), src = t.template, base = t.fields;
  const texts = content.texts, links = content.links;
  const wa = whatsappDigits(links.whatsapp);
  const edits = [];
  // a part switched off is left out of the page (hidden), and so is every link to it
  const off = new Set(Object.entries(content.sections || {}).filter(([, on]) => on === false).map(([name]) => name));
  const offIds = new Set(Object.entries(t.sections).filter(([name, id]) => off.has(name) && id).map(([, id]) => '#' + id));

  for (const it of t.found) {
    const attrs = it.attrs.map(([k, v]) => [k, v]);
    const a = {};
    for (const [k, v] of it.attrs) a[k] = v;                    // like dict(attrs): the last one wins
    const has = (k) => own(a, k);
    let inner = null;

    if (has('data-edit')) {
      const key = a['data-edit'], val = texts[key];
      inner = esc(val.en, false);
      if (has('data-he')) set(attrs, 'data-he', esc(val.he, false));
      if (has('data-placeholder')) {
        const stillEn = val.en === base[key].en;
        const stillHe = val.he === (base[key].he !== null ? base[key].he : base[key].en);
        set(attrs, 'data-todo-en', stillEn ? null : false);
        set(attrs, 'data-todo-he', stillHe ? null : false);
        const classes = (a.class || '').split(/\s+/).filter((c) => c && c !== 'todo');
        if (stillEn) classes.unshift('todo');
        set(attrs, 'class', classes.length ? classes.join(' ') : false);
      }
    }
    if (has('data-mirror')) {
      const val = texts[a['data-mirror']];
      inner = esc(val.en, false);
      if (has('data-he')) set(attrs, 'data-he', esc(val.he, false));
    }
    if (has('data-edit-ph')) {
      const val = texts[a['data-edit-ph']];
      set(attrs, 'placeholder', val.en);
      if (has('data-he-ph')) set(attrs, 'data-he-ph', val.he);
    }

    const show = has('data-show') ? a['data-show'] : null;
    if (show === 'whatsapp-number' && links.whatsapp) {
      inner = esc(links.whatsapp, false);
      set(attrs, 'data-he', esc(links.whatsapp, false));
    } else if (show && show.startsWith('instagram')) {
      inner = '@' + esc(links[show], false);
    }

    const link = has('data-link') ? a['data-link'] : null;
    if (link === 'whatsapp' && wa) {
      set(attrs, 'href', `https://wa.me/${wa}`);
      set(attrs, 'target', '_blank');
      set(attrs, 'rel', 'noopener');
      set(attrs, 'data-todo', false);
      set(attrs, 'data-he-todo', false);
    } else if (link && link.startsWith('instagram')) {
      set(attrs, 'href', `https://www.instagram.com/${links[link]}/`);
    }

    if (has('data-beat')) {
      const pick = (content.tastes || {})[a['data-beat']] || '';
      set(attrs, 'data-audio', pick ? `media/taste-${a['data-beat']}.m4a?v=${pick}` : false);
    }
    if (has('data-set-todo')) set(attrs, 'hidden', links['set-' + a['data-set-todo']] ? null : false);
    if (has('data-set-link')) {
      const url = links['set-' + a['data-set-link']];
      set(attrs, 'href', url || '#');
      set(attrs, 'hidden', url ? false : null);
    }
    if (has('data-section')) set(attrs, 'hidden', off.has(a['data-section']) ? null : false);
    if (has('href') && offIds.has(a.href)) set(attrs, 'hidden', null);

    if (JSON.stringify(attrs) !== JSON.stringify(it.attrs)) edits.push([it.start, it.open_end, tag(it.tag, attrs)]);
    if (inner !== null && src.slice(it.inner[0], it.inner[1]) !== inner) edits.push([it.inner[0], it.inner[1], inner]);
  }

  let out = src;
  edits.sort((x, y) => y[0] - x[0]);
  for (const [start, end, text] of edits) out = out.slice(0, start) + text + out.slice(end);

  // the colour theme, on <html>: nothing for gold (the design itself)
  const theme = isObj(content.theme) ? content.theme : {};
  const preset = THEMES.includes(theme.preset) ? theme.preset : 'gold';
  if (preset !== 'gold') {
    let extra = ` data-theme="${preset}"`;
    if (preset === 'custom') {
      const given = isObj(theme.custom) ? theme.custom : {};
      const colours = Object.fromEntries(Object.entries(THEME_COLOURS).map(([k, v]) =>
        [k, own(given, k) && typeof given[k] === 'string' && COLOUR.test(given[k]) ? given[k] : v]));
      extra += ' style="' + Object.keys(THEME_COLOURS).map((k) => `--c-${k}:${colours[k]}`).join(';') + '"';
    }
    out = out.replace(/<html\b([^>]*)>/, (m, a) => `<html${a}${extra}>`);
  }

  const meta = content.meta, was = t.meta;
  if (meta.title !== was.title) {
    out = out.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(meta.title, false)}</title>`);
  }
  if (meta.description !== was.description) {
    out = out.replace(/<meta name="description" content="[^"]*">/, () => `<meta name="description" content="${esc(meta.description, true)}">`);
  }
  return out;
}
