/* FUNKLAB · accessibility (נגישות): the accessibility menu, the windows (statement, policy, cookie settings)
   and small helpers for the whole page. Built to Israeli Standard IS 5568 / WCAG 2.2 AA.
   - The menu: text size in six steps, high contrast, light background, greyscale, highlighted links and
     headings, a readable font, text spacing, stop animation, a big pointer, a reading guide and a strong
     focus outline. Each option is a toggle button (aria-pressed). The choice stays on this device
     (localStorage "funklab-a11y"); js/a11y-early.js applies it before the page is drawn.
   - Windows are native <dialog>s opened with showModal(): the page behind becomes inert, Escape closes
     them, and focus goes back to the button that opened them.
   - Links that open a new tab tell screen readers so (aria-describedby="sr-newtab").
   window.FunklabA11y = { open(id, opener), close(id), announce(text), still() } */
(function () {
  'use strict';
  var root = document.documentElement;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var KEY = 'funklab-a11y';
  var SIZES = [1, 1.15, 1.3, 1.5, 1.75, 2];
  var OPTS = ['contrast', 'light', 'gray', 'links', 'headings', 'font', 'spacing', 'still', 'cursor', 'guide', 'focus'];
  var TXT = {
    en: { size: 'Text size', reset: 'All accessibility settings are back to normal' },
    he: { size: 'גודל טקסט', reset: 'כל הגדרות הנגישות חזרו לרגיל' }
  };
  function tr(k) { return TXT[root.lang === 'he' ? 'he' : 'en'][k]; }
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  function still() { return root.classList.contains('a11y-still') || !!(reduceMotion && reduceMotion.matches); }

  /* ---------- short announcements for screen readers ---------- */
  var live = $('#sr-live'), liveT;
  function announce(text) {
    if (!live || !text) return;
    clearTimeout(liveT);
    live.textContent = '';
    liveT = setTimeout(function () { live.textContent = text; }, 80);
  }

  /* ---------- windows ---------- */
  function isOpen(d) { return !!d && (d.open || d.hasAttribute('open')); }
  function shown(el) { return !!el && document.contains(el) && el.getClientRects().length > 0; }
  function open(id, opener) {
    var d = document.getElementById(id);
    if (!d || isOpen(d)) return d;
    d._opener = opener || document.activeElement;
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    root.classList.add('has-dialog');
    var first = $('[data-autofocus]', d) || $('.dlg-x', d);
    if (first) first.focus();
    return d;
  }
  function close(d) {
    if (typeof d === 'string') d = document.getElementById(d);
    if (!isOpen(d)) return;
    if (typeof d.close === 'function') d.close();
    else { d.removeAttribute('open'); afterClose(d); }
  }
  function afterClose(d) {
    if (!$$('dialog').some(isOpen)) root.classList.remove('has-dialog');
    var o = d._opener; d._opener = null;
    // back to whatever opened it; if that is gone (the cookie bar after a choice), to the logo at the top
    if (shown(o)) o.focus();
    else { var top = $('.site-head .logo'); if (top) top.focus(); }
  }
  $$('dialog').forEach(function (d) {
    d.addEventListener('close', function () { afterClose(d); });
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('[data-close]')) close(d);   // the dimmed backdrop, or the ✕
    });
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-open]');
    if (b) { e.preventDefault(); open(b.getAttribute('data-open'), b); }
  });
  // old browsers without <dialog>: Escape still closes the window on top
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var openOnes = $$('dialog').filter(isOpen);
    var top = openOnes[openOnes.length - 1];
    if (top && typeof top.showModal !== 'function') close(top);
  });

  /* ---------- the accessibility menu ---------- */
  var panel = $('#a11y-panel'), fab = $('#a11y-open'), state = read(), guideEl = null;
  function read() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* kept for this visit only */ } }
  function sizeIndex() { return Math.max(0, Math.min(SIZES.length - 1, state.size | 0)); }
  function apply() {
    OPTS.forEach(function (k) { root.classList.toggle('a11y-' + k, !!state[k]); });
    var i = sizeIndex();
    if (i) root.style.setProperty('--fs', SIZES[i]); else root.style.removeProperty('--fs');
    root.classList.toggle('a11y-big', i >= 2);
    if (panel) {
      $$('.a11y-opt', panel).forEach(function (b) { b.setAttribute('aria-pressed', state[b.getAttribute('data-opt')] ? 'true' : 'false'); });
      var out = $('#a11y-size-val', panel); if (out) out.textContent = Math.round(SIZES[i] * 100) + '%';
      var less = $('[data-size="-1"]', panel), more = $('[data-size="1"]', panel);
      if (less) less.setAttribute('aria-disabled', i === 0 ? 'true' : 'false');
      if (more) more.setAttribute('aria-disabled', i === SIZES.length - 1 ? 'true' : 'false');
    }
    guide(!!state.guide);
    if (window.MirrorBall && window.MirrorBall.setStill) window.MirrorBall.setStill(still());
    document.dispatchEvent(new CustomEvent('funklab:a11y', { detail: { still: still() } }));
  }
  if (panel) panel.addEventListener('click', function (e) {
    var b = e.target.closest('.a11y-opt');
    if (b) {
      var k = b.getAttribute('data-opt');
      state[k] = !state[k];
      if (state[k] && k === 'contrast') state.light = false;      // the two colour modes exclude each other
      if (state[k] && k === 'light') state.contrast = false;
      apply(); save();
      return;                                                      // aria-pressed tells screen readers the new state
    }
    var s = e.target.closest('[data-size]');
    if (s) {
      if (s.getAttribute('aria-disabled') === 'true') return;
      state.size = Math.max(0, Math.min(SIZES.length - 1, sizeIndex() + Number(s.getAttribute('data-size'))));
      apply(); save();
      announce(tr('size') + ' ' + Math.round(SIZES[sizeIndex()] * 100) + '%');
      return;
    }
    if (e.target.closest('[data-a11y-reset]')) { state = {}; apply(); save(); announce(tr('reset')); }
  });
  if (fab) fab.addEventListener('click', function () { open('a11y-panel', fab); });

  /* reading guide: the page dims above and below a band that follows the pointer */
  function guide(on) {
    if (on && !guideEl) {
      guideEl = document.createElement('div');
      guideEl.className = 'a11y-guide';
      guideEl.setAttribute('aria-hidden', 'true');
      guideEl.innerHTML = '<i class="g-top"></i><i class="g-bot"></i>';
      document.body.appendChild(guideEl);
    }
    if (guideEl) guideEl.hidden = !on;
  }
  document.addEventListener('pointermove', function (e) {
    if (guideEl && !guideEl.hidden) guideEl.style.setProperty('--gy', e.clientY + 'px');
  }, { passive: true });

  /* ---------- links that open a new tab say so ---------- */
  $$('a[target="_blank"]').forEach(function (a) {
    var ids = (a.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
    if (ids.indexOf('sr-newtab') < 0) { ids.push('sr-newtab'); a.setAttribute('aria-describedby', ids.join(' ')); }
  });

  apply();      // the buttons match what js/a11y-early.js already applied
  window.FunklabA11y = { open: open, close: close, announce: announce, still: still };
})();
