/* FUNKLAB · applies the visitor's saved accessibility settings before the page is drawn, so someone who
   needs high contrast or no motion never sees a flash of the colourful, moving page first.
   The menu itself is js/a11y.js; settings live on this device only (localStorage "funklab-a11y"). */
(function () {
  try {
    var s = JSON.parse(localStorage.getItem('funklab-a11y') || '{}') || {};
    var root = document.documentElement, SIZES = [1, 1.15, 1.3, 1.5, 1.75, 2];
    ['contrast', 'light', 'gray', 'links', 'headings', 'font', 'spacing', 'still', 'cursor', 'guide', 'focus'].forEach(function (k) {
      if (s[k]) root.classList.add('a11y-' + k);
    });
    var i = Math.max(0, Math.min(SIZES.length - 1, s.size | 0));
    if (i) { root.style.setProperty('--fs', SIZES[i]); if (i >= 2) root.classList.add('a11y-big'); }
  } catch (e) { /* no storage here: the page starts with the default look */ }
})();
