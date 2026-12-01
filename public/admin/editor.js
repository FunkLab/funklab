/* FUNKLAB page editor (like Play Oboe's): every outlined text on the page can be changed in place,
   in the language the flags show. "Details & links" holds the WhatsApp number, Instagram names,
   set links, a few texts that are not always on screen, and earlier versions. Every part of the page
   (data-section) has a switch at its top: a part switched off is left out of the page, with its links.
   Save sends the whole copy to /api/admin/content; the server checks it, keeps a dated copy and
   rebuilds the page. This file is sent only to a signed-in browser (see serve.py).
   The same file runs in the online editor on funklabtlv.com (funklab-web/api/admin), where a save becomes a commit that
   Vercel publishes in about half a minute: there the content carries a version, and the bar shows when the site
   visitors see has caught up with it (/site/version.json). Locally there is no version, and nothing changes. */
(function () {
  'use strict';

  var root = document.documentElement;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var inPlace = function () { return $$('[data-edit]:not([data-edit-panel])'); };
  var lang = function () { return root.lang === 'he' ? 'he' : 'en'; };
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  var escapeHTML = function (t) { var d = document.createElement('div'); d.textContent = t; return d.innerHTML; };

  var ERRORS = {
    'Please sign in again.': 'החיבור הסתיים. צריך להיכנס שוב.',
    'Forbidden.': 'הבקשה נחסמה. רעננו את הדף ונסו שוב.',
    "This doesn't look like a phone number. Example: 050-123-4567": 'זה לא נראה כמו מספר טלפון. לדוגמה: 050-123-4567',
    'An Instagram name may hold only English letters, digits, dots and underscores.': 'שם באינסטגרם יכול להכיל רק אותיות באנגלית, ספרות, נקודות וקווים תחתונים.',
    "This doesn't look like a web link. It should start with https://": 'זה לא נראה כמו קישור. קישור מתחיל ב־https://',
    "The page title can't be empty.": 'כותרת הדף לא יכולה להיות ריקה.',
    'The changes could not be saved. Please try again.': 'השינויים לא נשמרו. נסו שוב.',
    'Saving is not set up yet.': 'השמירה באינטרנט עוד לא הוגדרה: בוורסל חסר המשתנה FUNKLAB_GITHUB_TOKEN.',
    'Too much data.': 'יש יותר מדי תוכן לשמירה אחת.',
    'Expected JSON.': 'הבקשה נחסמה. רעננו את הדף ונסו שוב.',
    'That piece of music could not be found.': 'אחד הקטעים שנבחרו לא נמצא.'
  };
  var PANEL_LABELS = {
    'form.send': 'כפתור שליחת הטופס',
    'form.placeHint': 'הרמז בתוך השדה "מקום"',
    'form.detailsHint': 'הרמז בתוך השדה "פרטים"',
    'float.whatsapp': 'הכפתור הצף של וואטסאפ (במחשב)',
    'party.on': 'ההודעה במצב מסיבה',
    'party.off': 'הכפתור שמכבה את המסיבה'
  };

  var base = null, draft = null, fields = {};
  var editing = false, saving = false, leaving = false;
  var bar, statusEl, langEl, liveEl, saveBtn, discardBtn, toggleBtn, panel;

  /* ---------- online: has the published site caught up with the last save? ----------
     Vercel publishes a save in about half a minute. Once in a while it never hears about the save, so when the
     site is still behind after about a minute and a half (or at once, for a save older than 3 minutes), the
     editor asks the server to publish it again (/api/admin/republish), at most twice. */
  function republish(version) {
    fetch('/api/admin/republish', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ version: version }) }).catch(function () {});
  }
  function watchLive(version, savedAt) {
    var tries = 0, sent = 0;
    var old = !!savedAt && Date.now() - Date.parse(savedAt) > 180000;
    (function check() {
      fetch('/site/version.json?t=' + Date.now(), { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .catch(function () { return null; })
        .then(function (d) {
          if (!d || !d.version) return;
          if (d.version === version) {
            liveEl.textContent = tries ? 'האתר באינטרנט עודכן ✓ כך הגולשים רואים אותו עכשיו.' : '';
            liveEl.className = 'fl-live' + (tries ? ' fl-ok' : '');
            return;
          }
          tries++;
          if (tries > 100) { liveEl.textContent = 'נשמר, אבל העדכון באתר מתעכב. כדאי לבדוק שוב בעוד כמה דקות.'; liveEl.className = 'fl-live fl-err'; return; }
          if (sent < 2 && ((old && tries === 1) || tries === 30 || tries === 60)) { sent++; republish(version); }
          liveEl.textContent = sent ? 'נשמר ✓ העדכון באתר התעכב, אז שלחנו אותו שוב. האתר מתעדכן…'
                                    : 'נשמר ✓ האתר שהגולשים רואים מתעדכן, זה לוקח בערך חצי דקה…';
          liveEl.className = 'fl-live';
          setTimeout(check, 3000);
        });
    })();
  }

  /* ---------- reading what was typed ---------- */
  // Text as typed, not innerText (that applies CSS and would save the capitals of the labels).
  function readText(node) {
    var text = '';
    node.childNodes.forEach(function (c) {
      if (c.nodeType === 3) text += c.textContent;
      else if (c.nodeName === 'BR') text += ' ';
      else text += readText(c);
    });
    return text;
  }
  var clean = function (t) { return t.replace(/ /g, ' ').replace(/\s+/g, ' ').trim(); };

  /* ---------- status ---------- */
  function say(text, kind) {
    statusEl.textContent = text;
    statusEl.className = 'fl-status' + (kind ? ' fl-' + kind : '');
    var copy = panel && $('.fl-panel-msg', panel);      // the panel covers the bar, so it repeats the message
    if (copy) { copy.textContent = text; copy.className = 'fl-panel-msg fl-status' + (kind ? ' fl-' + kind : ''); }
  }
  function dirty() { return draft && base && JSON.stringify(draft) !== JSON.stringify(base); }
  function refresh(message) {
    var d = dirty();
    saveBtn.disabled = !d || saving;
    discardBtn.hidden = !d;
    toggleBtn.textContent = editing ? 'תצוגה מקדימה' : 'חזרה לעריכה';
    langEl.innerHTML = 'עורכים עכשיו: <b>' + (lang() === 'he' ? 'עברית' : 'אנגלית') + '</b> · להחלפת שפה – הדגלים בראש הדף';
    if (message) return;
    if (saving) say('שומרים…');
    else if (d) say('יש שינויים שלא נשמרו.');
    else if (editing) say('לחצו על כל טקסט מסומן כדי לשנות אותו.');
    else say('כך המבקרים רואים את הדף.');
  }

  /* ---------- the page's texts ---------- */
  function defaultOf(key, l) {
    var f = fields[key];
    return l === 'he' ? (f.he == null ? f.en : f.he) : f.en;
  }
  // keeps both languages of a text in the places site.js swaps them from, so the flags show the draft
  function storeBothLanguages(el) {
    var key = el.getAttribute('data-edit'), t = draft.texts[key];
    if (!t) return;
    el._en = escapeHTML(t.en);
    if (el.hasAttribute('data-he')) el.setAttribute('data-he', escapeHTML(t.he));
    if (el.hasAttribute('data-placeholder')) {
      ['en', 'he'].forEach(function (l) { el.toggleAttribute('data-todo-' + l, t[l] === defaultOf(key, l)); });
      el.classList.toggle('todo', el.hasAttribute('data-todo-' + lang()));
    }
  }
  function onInput(e) {
    var el = e.currentTarget, key = el.getAttribute('data-edit');
    el.removeAttribute('data-invalid');
    draft.texts[key][lang()] = clean(readText(el));
    if (el.hasAttribute('data-placeholder')) {
      var still = draft.texts[key][lang()] === defaultOf(key, lang());
      el.toggleAttribute('data-todo-' + lang(), still);
      el.classList.toggle('todo', still);
    }
    refresh();
  }
  function onKey(e) {
    if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.currentTarget.blur(); }
  }
  function onPaste(e) {   // a pasted text comes in plain, without the formatting of where it came from
    e.preventDefault();
    var text = (e.clipboardData && e.clipboardData.getData('text/plain')) || '';
    document.execCommand('insertText', false, text.replace(/\s+/g, ' '));
  }
  // a text still waiting to be filled in is selected whole, so typing replaces it
  function selectIfPlaceholder(el) {
    if (!el.classList.contains('todo')) return;
    var r = document.createRange(); r.selectNodeContents(el);
    var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
  }
  function onFocus(e) {    // by keyboard (Tab); a mouse click is handled in the click listener below
    var el = e.currentTarget;
    setTimeout(function () { if (document.activeElement === el) selectIfPlaceholder(el); }, 0);
  }
  // and whatever the caret position, the first key typed into a placeholder replaces it whole
  function onBeforeInput(e) {
    var el = e.currentTarget, type = e.inputType || '';
    if (!el.classList.contains('todo') || !/^(insert|delete)/.test(type)) return;
    e.preventDefault();
    el.textContent = type.indexOf('insert') === 0 ? (e.data || '') : '';
    var r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
    var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function onBlur(e) {     // tidy spaces once the text is left
    var el = e.currentTarget, key = el.getAttribute('data-edit');
    if (readText(el) !== draft.texts[key][lang()]) el.textContent = draft.texts[key][lang()];
  }

  /* ---------- parts of the page: each can be switched off, and every link to it goes with it ---------- */
  // a part is named after its menu item (nav.<name>), so a renamed menu item renames it here too
  function sectionName(name) {
    var t = draft && draft.texts['nav.' + name];
    return (t && t.he) || ({ hero: 'פתיחה (הכדור)' })[name] || name;
  }
  function sectionLinks(el) { return el.id ? $$('a[href="#' + el.id + '"]') : []; }
  function applySections() {
    if (!draft || !draft.sections) return;
    $$('[data-section]').forEach(function (el) {
      var name = el.getAttribute('data-section'), on = draft.sections[name] !== false;
      // while editing, a part that is off stays on screen, faded, so it can be switched back on;
      // the preview shows the page exactly as visitors will get it
      el.hidden = !on && !editing;
      el.classList.toggle('fl-off', !on);
      sectionLinks(el).forEach(function (a) { a.hidden = !on && !editing; a.classList.toggle('fl-off-link', !on); });
      var tool = el._flTool;
      if (tool) {
        $('button', tool).setAttribute('aria-checked', on ? 'true' : 'false');
        $('button', tool).setAttribute('aria-label', 'להציג באתר את החלק ' + sectionName(name));   // a screen reader adds on/off
        $('.fl-sec-name', tool).textContent = sectionName(name);
        $('.fl-sec-state', tool).textContent = on ? 'מוצג באתר' : 'מוסתר מהאתר';
      }
    });
    window.dispatchEvent(new Event('resize'));     // the menu's gold mark and the background scenes look again
  }
  function setSection(name, on) {
    draft.sections[name] = on;
    applySections();
    refresh();
  }
  function buildSectionTools() {
    $$('[data-section]').forEach(function (el) {
      var tool = document.createElement('div');
      tool.className = 'fl-sec-tool'; tool.setAttribute('dir', 'rtl'); tool.setAttribute('lang', 'he');
      tool.innerHTML = '<button type="button" role="switch" class="fl-sec-switch" aria-checked="true">' +
        '<span class="fl-track" aria-hidden="true"><span class="fl-knob"></span></span>' +
        '<span class="fl-sec-name"></span><span class="fl-sec-state"></span></button>';
      el.insertBefore(tool, el.firstChild);
      el._flTool = tool;
      $('button', tool).addEventListener('click', function () {
        var name = el.getAttribute('data-section');
        setSection(name, draft.sections[name] === false);
      });
    });
  }

  function setEditing(on) {
    editing = on;
    root.toggleAttribute('data-editing', on);
    applySections();
    inPlace().forEach(function (el) {
      if (on) {
        try { el.contentEditable = 'plaintext-only'; } catch (x) { el.contentEditable = 'true'; }
        if (el.contentEditable !== 'plaintext-only') el.contentEditable = 'true';
        el.spellcheck = false;
        el.addEventListener('beforeinput', onBeforeInput);
        el.addEventListener('input', onInput);
        el.addEventListener('keydown', onKey);
        el.addEventListener('paste', onPaste);
        el.addEventListener('focus', onFocus);
        el.addEventListener('blur', onBlur);
      } else {
        el.removeAttribute('contenteditable');
        el.removeEventListener('beforeinput', onBeforeInput);
        el.removeEventListener('input', onInput);
        el.removeEventListener('keydown', onKey);
        el.removeEventListener('paste', onPaste);
        el.removeEventListener('focus', onFocus);
        el.removeEventListener('blur', onBlur);
      }
    });
    refresh();
  }

  // while editing, a click on a text edits it (instead of following its link or pressing its button),
  // and links don't take you away from the page
  document.addEventListener('click', function (e) {
    if (!editing || e.target.closest('.fl-editor, .fl-panel, .fl-sec-tool')) return;
    var ed = e.target.closest('[data-edit]:not([data-edit-panel])');
    if (ed) {
      e.preventDefault(); e.stopPropagation();
      selectIfPlaceholder(ed);
      setTimeout(function () { if (document.activeElement === ed) selectIfPlaceholder(ed); }, 0);
      return;
    }
    var a = e.target.closest('a[href]');
    if (a && a.getAttribute('href').charAt(0) !== '#') e.preventDefault();
  }, true);

  // before the flags switch language, both languages of every text are put where site.js reads them
  document.addEventListener('click', function (e) {
    if (!draft || !e.target.closest('.lang-btn')) return;
    if (document.activeElement && document.activeElement.isContentEditable) document.activeElement.blur();
    $$('[data-edit]').forEach(storeBothLanguages);
    setTimeout(function () { refresh(); }, 0);
  }, true);

  /* ---------- saving ---------- */
  function errorText(payload, fallback) { return ERRORS[payload && payload.error] || fallback; }
  function signedOut() {
    leaving = true;
    setEditing(false);
    say('החיבור הסתיים.', 'err');
    $('.fl-actions', bar).innerHTML = '<a class="fl-btn fl-primary" href="/admin" style="display:inline-grid;place-items:center;text-decoration:none">כניסה מחדש</a>';
  }
  function save() {
    if (saving || !dirty()) return;
    if (document.activeElement && document.activeElement.isContentEditable) document.activeElement.blur();
    saving = true; refresh();
    fetch('/api/admin/content', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: draft })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (p) { return { r: r, p: p }; });
    }).then(function (x) {
      saving = false;
      if (x.r.status === 401) return signedOut();
      if (!x.r.ok) {
        refresh(true);
        say(errorText(x.p, 'השינויים לא נשמרו. נסו שוב.'), 'err');
        if (x.p.field) markField(x.p.field);
        return;
      }
      base = x.p.content; draft = clone(base);
      say('נשמר ✓ האתר עודכן.', 'ok');
      saveBtn.disabled = true; discardBtn.hidden = true;
      leaving = true;
      setTimeout(function () { location.reload(); }, 700);   // show exactly what visitors now get
    }).catch(function () {
      saving = false; refresh(true);
      say('אין חיבור לאתר. השינויים עדיין כאן – נסו לשמור שוב.', 'err');
    });
  }
  function markField(field) {
    var text = statusEl.textContent;
    openPanel();
    say(text, 'err');
    var input = $('[data-path="' + field + '"]', panel);
    if (!input) return;
    input.setAttribute('data-invalid', '');
    input.focus();
    input.select();
  }
  function discard() {
    if (dirty() && !window.confirm('לבטל את כל השינויים שלא נשמרו?')) return;
    leaving = true;
    location.reload();
  }
  function logout() {
    if (dirty() && !window.confirm('לצאת בלי לשמור את השינויים?')) return;
    leaving = true;
    fetch('/api/admin/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      .catch(function () {}).then(function () { location.assign('/'); });
  }
  window.addEventListener('beforeunload', function (e) {
    if (!leaving && dirty()) { e.preventDefault(); e.returnValue = ''; }
  });

  /* ---------- the details panel ---------- */
  function row(label, inner, help) {
    return '<label class="fl-row"><span>' + label + '</span>' + inner + (help ? '<small>' + help + '</small>' : '') + '</label>';
  }
  function input(path, value, extra) {
    return '<input class="fl-input" data-path="' + path + '" value="' + escapeHTML(value).replace(/"/g, '&quot;') + '" ' + (extra || '') + '>';
  }
  function buildPanel() {
    var L = draft.links, h = '';
    h += '<div class="fl-panel-box"><header><h2 id="fl-panel-title">פרטים וקישורים</h2>' +
         '<button type="button" class="fl-x" data-act="close" aria-label="סגירה">×</button></header>' +
         '<p class="fl-note">השינויים כאן נשמרים יחד עם שאר הדף, בכפתור "שמירה" שבסרגל.</p>';
    h += '<h3>חלקי האתר</h3><p class="fl-note">חלק מכובה לא מופיע באתר, וגם הקישורים אליו נעלמים: בתפריט, בכפתורים ובתחתית הדף. ' +
         'אפשר לכבות ולהדליק גם במתג שבראש כל חלק.</p><div class="fl-checks">';
    $$('[data-section]').forEach(function (el) {
      var name = el.getAttribute('data-section');
      h += '<label class="fl-check"><input type="checkbox" data-sec="' + name + '"' + (draft.sections[name] !== false ? ' checked' : '') + '>' +
           '<span>' + escapeHTML(sectionName(name)) + '</span></label>';
    });
    h += '</div>';
    h += '<h3>וואטסאפ</h3>' + row('מספר הוואטסאפ', input('links.whatsapp', L.whatsapp, 'dir="ltr" inputmode="tel" placeholder="050-123-4567"'),
         'כשיש מספר, כל כפתורי הוואטסאפ באתר פותחים שיחה איתו, והמספר מופיע ליד "וואטסאפ" בחלק של יצירת הקשר.');
    h += '<h3>אינסטגרם</h3>';
    [['instagram', 'FUNKLAB'], ['instagram-dikla', 'דקלה'], ['instagram-idan', 'עידן']].forEach(function (x) {
      h += row(x[1], '<span class="fl-at">' + input('links.' + x[0], L[x[0]], 'dir="ltr" spellcheck="false" autocapitalize="none"') + '</span>');
    });
    h += '<h3>קישורים לסטים</h3>';
    [['set-happy', 'שמח'], ['set-hafla', 'חפלה'], ['set-israeli', 'ישראלי']].forEach(function (x, i) {
      h += row(x[1], input('links.' + x[0], L[x[0]], 'dir="ltr" inputmode="url" spellcheck="false" placeholder="https://soundcloud.com/…"'),
               i === 2 ? 'כשמוסיפים קישור, מתחת לתקליט מופיע "להאזנה לסט" במקום הסימון ✎.' : '');
    });
    h += '<h3>טקסטים שלא רואים כל הזמן</h3>';
    Object.keys(PANEL_LABELS).forEach(function (key) {
      if (!draft.texts[key]) return;
      h += row(PANEL_LABELS[key], '<span class="fl-pair">' +
               input('texts.' + key + '.en', draft.texts[key].en, 'dir="ltr" aria-label="English"') +
               input('texts.' + key + '.he', draft.texts[key].he, 'dir="rtl" aria-label="עברית"') + '</span>');
    });
    // the accessibility statement and the privacy policy need real contact details; until they are
    // filled in, the windows show the ✎ placeholder (an emptied field goes back to it)
    h += '<h3>נגישות ופרטיות</h3><p class="fl-note">הפרטים מופיעים ב״הצהרת נגישות״ וב״מדיניות פרטיות ועוגיות״ שבתחתית האתר. ' +
         'לפי החוק, בהצהרת הנגישות צריכים להופיע שם, טלפון ודוא״ל של רכז/ת הנגישות.</p>';
    var nm = draft.texts['a11y.coordName'];
    if (nm) h += row('רכז/ת הנגישות: שם', '<span class="fl-pair">' +
                     input('texts.a11y.coordName.en', shown('a11y.coordName', 'en'), 'dir="ltr" aria-label="English" placeholder="Name"') +
                     input('texts.a11y.coordName.he', shown('a11y.coordName', 'he'), 'dir="rtl" aria-label="עברית" placeholder="שם"') + '</span>');
    [['a11y.coordPhone', 'רכז/ת הנגישות: טלפון', 'inputmode="tel" placeholder="050-123-4567"'],
     ['a11y.coordEmail', 'רכז/ת הנגישות: דוא״ל', 'inputmode="email" placeholder="name@example.com"'],
     ['privacy.email', 'דוא״ל לפניות בנושא פרטיות', 'inputmode="email" placeholder="name@example.com"']].forEach(function (x) {
      if (draft.texts[x[0]]) h += row(x[1], input('texts.' + x[0] + '.both', shown(x[0], 'en'), 'dir="ltr" spellcheck="false" autocapitalize="none" ' + x[2]));
    });
    h += '<h3>גוגל ולשונית הדפדפן</h3>' +
         row('כותרת הדף', input('meta.title', draft.meta.title, 'dir="auto"')) +
         row('תיאור קצר (מופיע בתוצאות החיפוש)', input('meta.description', draft.meta.description, 'dir="auto"'));
    h += '<h3>גרסאות קודמות</h3><p class="fl-note">כל שמירה נשמרת כאן. שחזור מחזיר את האתר לגרסה שנבחרה.</p>' +
         '<ul class="fl-versions" id="fl-versions"><li class="fl-empty">טוענים…</li></ul>' +
         '<div class="fl-panel-foot"><p class="fl-panel-msg fl-status" role="status" aria-live="polite"></p>' +
         '<button type="button" class="fl-btn fl-primary" data-act="panel-save">שמירה</button>' +
         '<button type="button" class="fl-btn" data-act="close">סגירה</button></div></div>';
    panel.innerHTML = h;
  }
  // contact details shown as ✎ placeholders until filled in: [English, Hebrew] of each placeholder
  var FILL_IN = {
    'a11y.coordName': ['Name of the accessibility coordinator', 'שם רכז/ת הנגישות'],
    'a11y.coordPhone': ['Phone number', 'מספר טלפון'],
    'a11y.coordEmail': ['Email address', 'כתובת דוא״ל'],
    'privacy.email': ['Email address', 'כתובת דוא״ל']
  };
  // what a panel field shows: empty while the text is still its placeholder
  function shown(key, lang) {
    var v = draft.texts[key][lang], d = FILL_IN[key];
    return d && v === d[lang === 'he' ? 1 : 0] ? '' : v;
  }
  function setPath(path, value) {
    var parts = path.split('.'), node = draft;
    if (parts[0] === 'texts') {
      var key = parts.slice(1, -1).join('.'), lang = parts[parts.length - 1], d = FILL_IN[key], empty = !value.trim();
      node = draft.texts[key];
      if (lang === 'both') {                     // one field for both languages (a phone number, an email)
        node.en = empty && d ? d[0] : value;
        node.he = empty && d ? d[1] : value;
        return;
      }
      node[lang] = empty && d ? d[lang === 'he' ? 1 : 0] : value;
      return;
    }
    node = draft[parts[0]]; parts = parts.slice(1);
    node[parts[0]] = value;
  }
  function openPanel() {
    if (!panel.hidden) return;              // already open: keep what is being typed there
    buildPanel();
    panel.hidden = false;
    loadVersions();
    var first = $('.fl-input', panel);
    if (first) first.focus();
  }
  function closePanel() { panel.hidden = true; refresh(); }
  function loadVersions() {
    fetch('/api/admin/history', { cache: 'no-store' }).then(function (r) {
      if (r.status === 401) { signedOut(); return null; }
      return r.json();
    }).then(function (d) {
      if (!d) return;
      var list = $('#fl-versions', panel);
      if (!d.versions.length) { list.innerHTML = '<li class="fl-empty">עוד אין שמירות. אחרי השמירה הראשונה הן יופיעו כאן.</li>'; return; }
      list.innerHTML = d.versions.map(function (v, i) {
        var when = new Date(v.saved);
        var label = isNaN(when) ? v.id : when.toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' });
        return '<li><span>' + label + (i === 0 ? ' · <b>הגרסה הנוכחית</b>' : '') + '</span>' +
               (i === 0 ? '' : '<button type="button" class="fl-btn" data-restore="' + v.id + '">שחזור</button>') + '</li>';
      }).join('');
    }).catch(function () {});
  }
  function restore(id) {
    if (!window.confirm('לשחזר את האתר לגרסה הזאת?' + (dirty() ? '\nהשינויים שלא נשמרו יימחקו.' : ''))) return;
    fetch('/api/admin/restore', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: id }) })
      .then(function (r) {
        if (r.status === 401) return signedOut();
        if (!r.ok) {
          return r.json().catch(function () { return {}; }).then(function (p) { say(errorText(p, 'השחזור לא הצליח. נסו שוב.'), 'err'); });
        }
        leaving = true; location.reload();
      }).catch(function () { say('אין חיבור לאתר. נסו שוב.', 'err'); });
  }

  /* ---------- the bar ---------- */
  function build() {
    bar = document.createElement('div');
    bar.className = 'fl-editor';
    bar.setAttribute('dir', 'rtl'); bar.setAttribute('lang', 'he');
    bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'עריכת הדף');
    bar.innerHTML =
      '<p class="fl-text"><span class="fl-status" role="status" aria-live="polite"></span><span class="fl-lang"></span>' +
        '<span class="fl-live" role="status" aria-live="polite"></span></p>' +
      '<div class="fl-actions">' +
        '<button type="button" class="fl-btn" data-act="panel">פרטים וקישורים</button>' +
        '<button type="button" class="fl-btn" data-act="tastes">המוזיקה בתקליטים</button>' +
        '<button type="button" class="fl-btn" data-act="toggle"></button>' +
        '<button type="button" class="fl-btn" data-act="discard" hidden>ביטול השינויים</button>' +
        '<button type="button" class="fl-btn fl-primary" data-act="save" disabled>שמירה</button>' +
        '<button type="button" class="fl-link" data-act="logout">יציאה</button>' +
      '</div>';
    document.body.appendChild(bar);
    statusEl = $('.fl-status', bar); langEl = $('.fl-lang', bar); liveEl = $('.fl-live', bar);
    saveBtn = $('[data-act="save"]', bar); discardBtn = $('[data-act="discard"]', bar); toggleBtn = $('[data-act="toggle"]', bar);
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var act = b.getAttribute('data-act');
      if (act === 'save') save();
      else if (act === 'toggle') setEditing(!editing);
      else if (act === 'discard') discard();
      else if (act === 'logout') logout();
      else if (act === 'panel') openPanel();
      else if (act === 'tastes') location.assign('/admin/tastes');
    });

    panel = document.createElement('div');
    panel.className = 'fl-panel'; panel.hidden = true;
    panel.setAttribute('dir', 'rtl'); panel.setAttribute('lang', 'he');
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-labelledby', 'fl-panel-title');
    document.body.appendChild(panel);
    panel.addEventListener('input', function (e) {
      var sec = e.target.getAttribute('data-sec');
      if (sec) return setSection(sec, e.target.checked);
      var path = e.target.getAttribute('data-path');
      if (!path) return;
      e.target.removeAttribute('data-invalid');
      setPath(path, e.target.value);
      refresh();
    });
    panel.addEventListener('click', function (e) {
      if (e.target === panel || e.target.closest('[data-act="close"]')) return closePanel();
      if (e.target.closest('[data-act="panel-save"]')) return save();
      var r = e.target.closest('[data-restore]');
      if (r) restore(r.getAttribute('data-restore'));
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !panel.hidden) closePanel();
      if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S' || e.code === 'KeyS')) { e.preventDefault(); save(); }
    });
  }

  /* ---------- start ---------- */
  root.setAttribute('data-editor', '');
  build();
  say('טוענים את העורך…');
  fetch('/api/admin/content', { cache: 'no-store' }).then(function (r) {
    if (r.status === 401) { signedOut(); return null; }
    return r.json().catch(function () { return {}; }).then(function (d) {
      if (!r.ok) { say(errorText(d, 'לא הצלחנו לטעון את העורך. רעננו את הדף.'), 'err'); return null; }
      return d;
    });
  }).then(function (d) {
    if (!d) return;
    base = d.content; fields = d.fields; draft = clone(base);
    buildSectionTools();
    setEditing(true);
    if (base.version) watchLive(base.version, base.saved);
  }).catch(function () { say('לא הצלחנו לטעון את העורך. רעננו את הדף.', 'err'); });
})();
