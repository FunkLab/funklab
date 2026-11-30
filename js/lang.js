/* FUNKLAB welcome · the language, set before the page is drawn so nothing flips:
   a link ending in #he or #en first, then the visitor's own earlier choice, then the device language. */
(function () {
  var lang = null;
  var hash = location.hash.slice(1);
  if (hash === 'he' || hash === 'en') lang = hash;
  if (!lang) { try { lang = localStorage.getItem('funklab-lang'); } catch (e) { /* storage blocked */ } }
  if (lang !== 'he' && lang !== 'en') {
    var langs = navigator.languages || [navigator.language || ''];
    lang = langs.some(function (l) { return /^(he|iw)\b/i.test(l); }) ? 'he' : 'en';
  }
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr';
})();
