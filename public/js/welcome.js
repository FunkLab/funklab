/* FUNKLAB welcome · the language button, and the ball: a tap turns on the party lights for a few seconds.
   The lights drift slowly and never flash. With "reduce motion" on the device, the colours change without movement. */
(function () {
  'use strict';
  var root = document.documentElement;
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- language ---------- */
  $('lang').addEventListener('click', function () {
    var lang = root.lang === 'he' ? 'en' : 'he';
    root.lang = lang; root.dir = lang === 'he' ? 'rtl' : 'ltr';
    try { localStorage.setItem('funklab-lang', lang); } catch (e) { /* storage blocked: this visit only */ }
    if (location.hash === '#he' || location.hash === '#en') history.replaceState(null, '', location.pathname);
    document.dispatchEvent(new Event('funklab:lang'));
  });

  /* ---------- the ball ---------- */
  if (!window.MirrorBall) return;
  new window.MirrorBall($('ball-canvas'), { rings: 30, speed: 0.2 });

  var COLORS = ['#FF3D8B', '#35E0FF', '#B46BFF', '#FFD34D', '#5CFF9D', '#FF6A3D'];
  var spots = $('spots');
  for (var i = 0; i < 14; i++) {
    var s = document.createElement('span');
    s.className = 'spot';
    var size = 90 + Math.random() * 200;
    s.style.setProperty('--s', size + 'px');
    s.style.setProperty('--c', COLORS[i % COLORS.length]);
    s.style.setProperty('--d', (7 + Math.random() * 6).toFixed(1) + 's');
    s.style.setProperty('--dx', (Math.random() * 160 - 80).toFixed(0) + 'px');
    s.style.setProperty('--dy', (Math.random() * 140 - 70).toFixed(0) + 'px');
    s.style.left = (Math.random() * 100).toFixed(1) + '%';
    s.style.top = (Math.random() * 100).toFixed(1) + '%';
    s.style.marginLeft = s.style.marginTop = (-size / 2) + 'px';
    spots.appendChild(s);
  }

  var ball = $('ball'), note = $('party-note'), timer = 0, on = false, said = 0;
  var NOTE = { he: ['🪩 המסיבה התחילה!', 'האורות חזרו לזהב. לחצו שוב לעוד סיבוב.'], en: ['🪩 The party is on!', 'Lights back to gold. Tap again for another round.'] };
  function say(k) { said = k; note.textContent = NOTE[root.lang === 'he' ? 'he' : 'en'][k]; }
  // a message on screen follows a language switch
  document.addEventListener('funklab:lang', function () { if (note.textContent) say(said); });
  function party(state) {
    on = state;
    document.body.classList.toggle('party', on);
    ball.setAttribute('aria-pressed', on ? 'true' : 'false');
    window.MirrorBall.setParty(on);
    say(on ? 0 : 1);
    clearTimeout(timer);
    if (on) { timer = setTimeout(function () { party(false); }, 9000); }
    else { timer = setTimeout(function () { note.textContent = ''; }, 4000); }
  }
  ball.addEventListener('click', function () { party(!on); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && on) party(false); });
})();
