/* FUNKLAB login page · shows why the last try didn't get in (the server sends ?e=...), in the page's language,
   and puts the cursor in the password field. The check itself happens on the server (api/login.js). */
(function () {
  'use strict';
  var root = document.documentElement;
  var field = document.getElementById('password'), box = document.getElementById('login-err');
  var MSG = {
    he: { '1': 'הסיסמה לא נכונה. נסו שוב.', setup: 'הכניסה עוד לא הוגדרה. פנו למנהל האתר.' },
    en: { '1': 'That password is not right. Please try again.', setup: 'Log in is not set up yet. Please contact the site manager.' }
  };
  var code = (location.search.match(/[?&]e=([a-z0-9]+)/) || [])[1];
  function show() {
    var text = code && MSG[root.lang === 'he' ? 'he' : 'en'][code];
    box.textContent = text || '';
    field.setAttribute('aria-invalid', text ? 'true' : 'false');
  }
  show();
  document.addEventListener('funklab:lang', show);
  field.addEventListener('input', function () { field.setAttribute('aria-invalid', 'false'); });
  field.focus();
})();
