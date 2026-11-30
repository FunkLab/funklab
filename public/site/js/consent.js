/* FUNKLAB · cookies (הסכמה לעוגיות): asks before anything that is not essential, and keeps the answer.
   Built to the strictest rules (EU GDPR and ePrivacy, the EDPB cookie-banner guidance, Israel's privacy law):
   - "Accept all" and "Reject all" sit side by side and look exactly alike; "Settings" chooses per category.
     Nothing is pre-ticked, and the page works fully whatever you choose (no cookie wall).
   - Essential storage (language, accessibility settings, this choice) needs no consent and is always on.
   - Statistics and marketing code runs only after consent. Add it as a script element with
     type="text/plain", data-consent="stats" and data-src="https://..." (or with the code inside it),
     or call FunklabConsent.on('stats', function () { ... }) - the same for 'marketing'.
   - The choice is kept for 180 days (cookie "funklab_consent"; local storage where cookies are blocked) and
     asked again after that, or when VERSION changes. "Cookie settings" in the footer reopens it at any time;
     withdrawing a category deletes its cookies and reloads the page so its code stops.
   window.FunklabConsent = { has(cat), on(cat, fn), open(opener), choice } */
(function () {
  'use strict';
  var VERSION = 1, DAYS = 180, NAME = 'funklab_consent';
  var CATS = ['stats', 'marketing'];
  // cookies the usual tools set, by category (deleted when that consent is withdrawn)
  var COOKIES = {
    stats: [/^_ga/, /^_gid$/, /^_gat/, /^_clck$/, /^_clsk$/, /^_hj/],
    marketing: [/^_fbp$/, /^_fbc$/, /^_gcl_/, /^_ttp$/, /^_tt_/, /^_uet/]
  };
  var root = document.documentElement;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var TXT = {
    en: { saved: 'Your cookie choice was saved.', reload: 'Your cookie choice was saved. The page reloads to apply it.' },
    he: { saved: 'בחירת העוגיות נשמרה.', reload: 'בחירת העוגיות נשמרה. העמוד נטען מחדש כדי להחיל אותה.' }
  };
  function tr(k) { return TXT[root.lang === 'he' ? 'he' : 'en'][k]; }
  function say(text) { if (window.FunklabA11y) window.FunklabA11y.announce(text); }

  var bar = $('#cookie-bar');
  var waiting = { stats: [], marketing: [] };
  var state = read();

  /* ---------- the saved choice ---------- */
  function read() {
    var raw = null;
    try { var m = document.cookie.match(/(?:^|;\s*)funklab_consent=([^;]*)/); if (m) raw = decodeURIComponent(m[1]); } catch (e) { /* no cookies here */ }
    if (!raw) { try { raw = localStorage.getItem(NAME); } catch (e) { /* no storage either */ } }
    if (!raw) return null;
    try {
      var s = JSON.parse(raw);
      if (!s || s.v !== VERSION || !s.ts || Date.now() - s.ts > DAYS * 864e5) return null;   // too old: ask again
      return s;
    } catch (e) { return null; }
  }
  function write(s) {
    var raw = JSON.stringify(s), inCookie = false;
    try {
      document.cookie = NAME + '=' + encodeURIComponent(raw) + ';max-age=' + DAYS * 86400 + ';path=/;samesite=lax' +
                        (location.protocol === 'https:' ? ';secure' : '');
      inCookie = document.cookie.indexOf(NAME + '=') >= 0;
    } catch (e) { /* cookies blocked */ }
    try { if (inCookie) localStorage.removeItem(NAME); else localStorage.setItem(NAME, raw); } catch (e) { /* this visit only */ }
  }
  function rid() {
    var a = new Uint8Array(8);
    (window.crypto || window.msCrypto).getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function has(cat) { return !!(state && state[cat]); }

  /* ---------- deciding ---------- */
  function decide(choice) {
    var before = state;
    state = { v: VERSION, ts: Date.now(), id: (before && before.id) || rid(),
              stats: !!choice.stats, marketing: !!choice.marketing };
    write(state);
    hideBar();
    var withdrawn = CATS.filter(function (c) { return before && before[c] && !state[c]; });
    if (withdrawn.length) {
      withdrawn.forEach(wipe);
      say(tr('reload'));
      setTimeout(function () { location.reload(); }, 700);    // stop code that already ran
      return;
    }
    run();
    say(tr('saved'));
  }
  function run() {
    CATS.forEach(function (c) {
      if (!has(c)) return;
      $$('script[type="text/plain"][data-consent="' + c + '"]').forEach(activate);
      var fns = waiting[c]; waiting[c] = [];
      fns.forEach(function (fn) { try { fn(); } catch (e) { /* one tool failing doesn't stop the others */ } });
    });
  }
  function activate(old) {
    var s = document.createElement('script');
    Array.prototype.forEach.call(old.attributes, function (a) {
      if (a.name !== 'type' && a.name !== 'data-src') s.setAttribute(a.name, a.value);
    });
    if (old.getAttribute('data-src')) s.src = old.getAttribute('data-src'); else s.text = old.text;
    old.parentNode.replaceChild(s, old);
  }
  function wipe(cat) {
    var parts = location.hostname.split('.'), scopes = [''];
    for (var i = 0; i < parts.length - 1; i++) scopes.push(';domain=.' + parts.slice(i).join('.'));
    try {
      document.cookie.split(';').forEach(function (c) {
        var name = c.split('=')[0].trim();
        if (!COOKIES[cat].some(function (re) { return re.test(name); })) return;
        scopes.forEach(function (d) { document.cookie = name + '=;max-age=0;path=/' + d; });
      });
    } catch (e) { /* no cookies here */ }
  }

  /* ---------- the bar and the settings window ---------- */
  // how much of the bottom of the screen the bar covers: focused fields scroll clear of it (scroll-padding)
  function sizeBar() { root.style.setProperty('--cookie-h', Math.max(0, Math.round(window.innerHeight - bar.getBoundingClientRect().top + 8)) + 'px'); }
  function showBar() {
    if (!bar) return;
    bar.hidden = false; root.classList.add('cookie-open'); sizeBar();
  }
  function hideBar() {
    if (!bar || bar.hidden) return;
    var hadFocus = bar.contains(document.activeElement);
    bar.hidden = true; root.classList.remove('cookie-open'); root.style.removeProperty('--cookie-h');
    if (hadFocus) { var top = $('.site-head .logo'); if (top) top.focus(); }   // focus doesn't fall off the page
  }
  window.addEventListener('resize', function () { if (bar && !bar.hidden) sizeBar(); });
  function openSettings(opener) {
    var s = $('#cc-stats'), m = $('#cc-marketing');
    if (s) s.checked = has('stats');
    if (m) m.checked = has('marketing');
    if (window.FunklabA11y) window.FunklabA11y.open('cookie-settings', opener);
  }
  function closeSettings() { if (window.FunklabA11y) window.FunklabA11y.close('cookie-settings'); }
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (t.closest('[data-consent-all]')) { decide({ stats: true, marketing: true }); closeSettings(); }
    else if (t.closest('[data-consent-none]')) { decide({}); closeSettings(); }
    else if (t.closest('[data-consent-save]')) {
      decide({ stats: $('#cc-stats').checked, marketing: $('#cc-marketing').checked }); closeSettings();
    }
    else if (t.closest('[data-consent-settings]')) openSettings(t.closest('[data-consent-settings]'));
  });

  if (state) run(); else showBar();
  document.addEventListener('funklab:lang', function () { if (bar && !bar.hidden) sizeBar(); });

  window.FunklabConsent = {
    has: has,
    on: function (cat, fn) { if (has(cat)) fn(); else if (waiting[cat]) waiting[cat].push(fn); },
    open: openSettings,
    get choice() { return state ? { stats: state.stats, marketing: state.marketing, date: new Date(state.ts) } : null; }
  };
})();
