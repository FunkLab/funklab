/* FUNKLAB online editor · the music page (/admin/tastes): pick an excerpt for each record and save.
   The same page as the local one (funklab-site/admin/tastes.html), with its script in this file (the site's security
   rules allow no code inside a page). A save becomes a commit that Vercel publishes in about half a minute; the page
   says when the site has caught up (/site/version.json). */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var RECORDS = [['happy', 'var(--happy)'], ['hafla', 'var(--hafla)'], ['israeli', 'var(--israeli)']];
  var PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
  var PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
  var CLEAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var ERRORS = {
    'Saving is not set up yet.': 'השמירה באינטרנט עוד לא הוגדרה: בוורסל חסר המשתנה FUNKLAB_GITHUB_TOKEN.',
    'That piece of music could not be found.': 'אחד הקטעים שנבחרו לא נמצא.',
    'Forbidden.': 'הבקשה נחסמה. רעננו את הדף ונסו שוב.'
  };
  var pool = [], names = {}, saved = {}, picks = {}, playingId = null, leaving = false, waiting = null;
  var player = $('#player'), statusEl = $('#status'), saveBtn = $('#save');
  var esc = function (t) { var d = document.createElement('div'); d.textContent = t == null ? '' : String(t); return d.innerHTML; };

  function numberOf(id) { return pool.findIndex(function (c) { return c.id === id; }) + 1; }
  function dirty() { return RECORDS.some(function (r) { return (picks[r[0]] || '') !== (saved[r[0]] || ''); }); }
  function say(html, kind) { statusEl.innerHTML = html; statusEl.className = 'status' + (kind ? ' ' + kind : ''); }
  function refreshStatus() {
    saveBtn.disabled = !dirty();
    if (waiting) return;
    if (dirty()) say('יש בחירות שלא נשמרו.');
    else say('בוחרים קטע לכל תקליט. בלי בחירה, התקליט מנגן את הקטע שנוצר במחשב.');
  }

  function drawSlots() {
    $('#slots').innerHTML = RECORDS.map(function (r) {
      var id = picks[r[0]];
      return '<article class="slot' + (id && id === playingId ? ' on' : '') + '" style="--c:' + r[1] + '">' +
        '<span class="disc" aria-hidden="true"></span><div><h2>' + esc(names[r[0]]) + '</h2>' +
        '<p>' + (id ? 'קטע ' + numberOf(id) : 'עוד לא נבחר קטע') + '</p></div>' +
        (id ? '<div class="acts"><button type="button" class="icon-btn" data-listen="' + esc(id) + '" aria-label="להאזנה">' +
              (id === playingId ? PAUSE : PLAY) + '</button>' +
              '<button type="button" class="icon-btn" data-clear="' + r[0] + '" aria-label="ביטול הבחירה">' + CLEAR + '</button></div>' : '') +
        '</article>';
    }).join('');
  }
  function drawGrid() {
    $('#empty').hidden = pool.length > 0;
    $('#grid').innerHTML = pool.map(function (c, i) {
      var chosen = RECORDS.some(function (r) { return picks[r[0]] === c.id; });
      return '<li class="card' + (chosen ? ' picked' : '') + (c.id === playingId ? ' playing' : '') + '" data-id="' + esc(c.id) + '">' +
        '<button type="button" class="listen" data-listen="' + esc(c.id) + '" aria-label="להאזנה לקטע ' + (i + 1) + '" ' +
        'style="background-image:url(/admin/pool/' + esc(c.id) + '.jpg)">' +
        '<span class="play">' + (c.id === playingId ? PAUSE : PLAY) + '</span>' +
        '<span class="num">קטע ' + (i + 1) + ' · ' + Math.round(c.seconds) + ' שניות</span>' +
        '<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span></button>' +
        '<div class="picks">' + RECORDS.map(function (r) {
          return '<button type="button" class="pick" style="--c:' + r[1] + '" data-pick="' + r[0] + '" data-id="' + esc(c.id) + '" ' +
                 'aria-pressed="' + (picks[r[0]] === c.id) + '">' + esc(names[r[0]]) + '</button>';
        }).join('') + '</div></li>';
    }).join('');
  }
  function draw() { drawSlots(); drawGrid(); refreshStatus(); }

  function listen(id) {
    if (playingId === id) { player.pause(); playingId = null; draw(); return; }
    playingId = id;
    player.src = '/admin/pool/' + id + '.m4a';
    var p = player.play();
    if (p && p.catch) p.catch(function () { playingId = null; draw(); say('הקטע לא התנגן. נסו שוב.', 'err'); });
    draw();
  }
  player.addEventListener('ended', function () { playingId = null; draw(); });

  document.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-listen')) return listen(b.getAttribute('data-listen'));
    if (b.hasAttribute('data-clear')) { picks[b.getAttribute('data-clear')] = ''; return draw(); }
    if (b.hasAttribute('data-pick')) {
      var rec = b.getAttribute('data-pick'), id = b.getAttribute('data-id');
      picks[rec] = picks[rec] === id ? '' : id;
      return draw();
    }
    if (b === saveBtn) save();
  });

  // after a save: tell when the site visitors see plays the new picks. If the site is still behind after about a
  // minute and a half, ask the server to publish it again (Vercel very rarely misses a save), at most twice.
  function republish(version) {
    fetch('/api/admin/republish', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ version: version }) }).catch(function () {});
  }
  function watchLive(version) {
    waiting = version;
    var tries = 0, sent = 0;
    (function check() {
      fetch('/site/version.json?t=' + Date.now(), { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
        .then(function (d) {
          if (waiting !== version) return;
          if (d && d.version === version) {
            waiting = null;
            say('נשמר ✓ התקליטים באתר מנגנים עכשיו את מה שבחרתם. <a href="/site/#music">לשמוע באתר</a>', 'ok');
            return;
          }
          if (++tries > 100) { waiting = null; say('נשמר, אבל העדכון באתר מתעכב. כדאי לבדוק שוב בעוד כמה דקות.', 'err'); return; }
          if (sent < 2 && (tries === 30 || tries === 60)) { sent++; republish(version); }
          say(sent ? 'נשמר ✓ העדכון באתר התעכב, אז שלחנו אותו שוב. האתר מתעדכן…' : 'נשמר ✓ האתר מתעדכן, זה לוקח בערך חצי דקה…', 'ok');
          setTimeout(check, 3000);
        });
    })();
  }

  function save() {
    saveBtn.disabled = true;
    say('שומרים…');
    fetch('/api/admin/tastes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ picks: picks }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { r: r, d: d }; }); })
      .then(function (x) {
        if (x.r.status === 401) { leaving = true; location.assign('/admin'); return; }
        if (!x.r.ok) { say(ERRORS[x.d.error] || 'השמירה לא הצליחה. נסו שוב.', 'err'); saveBtn.disabled = false; return; }
        saved = Object.assign({}, x.d.picks); picks = Object.assign({}, x.d.picks);
        draw();
        if (x.d.version) watchLive(x.d.version);
        else say('נשמר ✓ <a href="/site/#music">לשמוע באתר</a>', 'ok');
      })
      .catch(function () { say('אין חיבור לאתר. בדקו את החיבור לאינטרנט ונסו שוב.', 'err'); saveBtn.disabled = false; });
  }
  window.addEventListener('beforeunload', function (e) { if (!leaving && dirty()) { e.preventDefault(); e.returnValue = ''; } });

  fetch('/api/admin/pool', { cache: 'no-store' }).then(function (r) {
    if (r.status === 401) { leaving = true; location.assign('/admin'); return null; }
    return r.json().catch(function () { return {}; }).then(function (d) {
      if (!r.ok) { say(ERRORS[d.error] || 'לא הצלחנו לטעון את הקטעים. רעננו את הדף.', 'err'); return null; }
      return d;
    });
  }).then(function (d) {
    if (!d) return;
    pool = d.pool; names = d.names; saved = Object.assign({}, d.picks); picks = Object.assign({}, d.picks);
    draw();
  }).catch(function () { say('לא הצלחנו לטעון את הקטעים. רעננו את הדף.', 'err'); });
})();
