/* FUNKLAB · keeps an open tab up to date.
   A tab left open, or brought back from the browser's memory, still shows the page as it was when it was opened.
   When the visitor comes back to it, this asks the server (a HEAD request, no download) whether the page changed
   since then, and reloads it if so. It does nothing in the editor, while the contact form has text in it, or where
   the server gives no version tag. */
(function () {
  'use strict';
  var url = location.pathname + location.search;
  var mine = null;          // the page's tag (ETag, else Last-Modified) when it was opened
  var last = 0;             // when we last asked
  var WAIT = 30000;         // ask at most once every 30 seconds

  function editing() { return !!document.querySelector('script[src*="/admin/editor.js"]'); }
  function typing() {
    return Array.prototype.some.call(document.querySelectorAll('form input, form textarea'), function (el) {
      return el.type !== 'hidden' && el.type !== 'checkbox' && el.type !== 'radio' && el.value.trim() !== '';
    });
  }
  function tag() {
    return fetch(url, { method: 'HEAD', cache: 'no-store', credentials: 'same-origin', redirect: 'manual' })
      .then(function (r) { return r.ok ? (r.headers.get('ETag') || r.headers.get('Last-Modified')) : null; })
      .catch(function () { return null; });
  }
  function check(now) {
    if (!mine || document.visibilityState !== 'visible' || editing() || typing()) return;
    if (!now && Date.now() - last < WAIT) return;
    last = Date.now();
    tag().then(function (t) { if (t && t !== mine && !typing()) location.reload(); });
  }

  window.addEventListener('load', function () {
    if (editing() || !window.fetch) return;
    last = Date.now();
    tag().then(function (t) { mine = t; });
  });
  document.addEventListener('visibilitychange', function () { check(false); });
  window.addEventListener('pageshow', function (e) { if (e.persisted) check(true); });
})();
