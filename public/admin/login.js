/* FUNKLAB online editor · the sign-in page (/admin). The password is checked on the server (api/admin/[action].js),
   against the Vercel variable FUNKLAB_ADMIN_PASSWORD. A signed-in editor goes straight to the site. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var msg = $('#msg'), form = $('#login'), pw = $('#pw');
  var NO_SERVER = 'אין חיבור לאתר. בדקו את החיבור לאינטרנט ונסו שוב.';
  var ERRORS = {
    'Wrong password.': 'הסיסמה לא נכונה.',
    'Editing is not set up yet.': 'העריכה עוד לא הוגדרה: בוורסל חסר המשתנה FUNKLAB_ADMIN_PASSWORD (לפחות 12 תווים).',
    'Forbidden.': 'הבקשה נחסמה. רעננו את הדף ונסו שוב.'
  };

  fetch('/api/admin/state', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (s) {
    if (s.signedIn) { location.replace('/site/'); return; }
    if (!s.configured) { msg.textContent = ERRORS['Editing is not set up yet.']; return; }
    form.hidden = false;
    pw.focus();
  }).catch(function () { msg.textContent = NO_SERVER; });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!pw.value) { msg.textContent = 'כתבו את הסיסמה.'; pw.focus(); return; }
    var button = form.querySelector('button');
    button.disabled = true;
    msg.textContent = '';
    fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pw.value }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (x) {
        if (x.ok) { location.replace('/site/'); return; }
        msg.textContent = ERRORS[x.d.error] || 'הכניסה לא הצליחה. נסו שוב.';
        button.disabled = false;
        pw.select();
      })
      .catch(function () { msg.textContent = NO_SERVER; button.disabled = false; });
  });
})();
