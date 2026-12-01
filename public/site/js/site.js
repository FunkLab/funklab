/* FUNKLAB · התנהגות הדף: נצנצים, מצב מסיבה, סרטונים, טופס */
(function () {
  'use strict';
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var TAU = Math.PI * 2;
  var root = document.documentElement;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // no motion: the device asks for less motion, or "stop animation" is on in the accessibility menu
  function still() { return reduce || root.classList.contains('a11y-still'); }
  function announce(t) { if (window.FunklabA11y) window.FunklabA11y.announce(t); }

  /* ---------- נצנצי זהב אקראיים ברקע ---------- */
  // in another colour theme the sparkles take the theme's light metal (its --t-gold-hi, else mixed from --t-gold)
  function sparkleColor() {
    var th = root.getAttribute('data-theme');
    if (!th || th === 'gold') return null;
    var cs = getComputedStyle(root), hex = function (n) { var v = cs.getPropertyValue(n).trim(); return /^#[0-9a-f]{6}$/i.test(v) ? v : null; };
    var c = hex('--t-gold-hi'), g = hex('--t-gold');
    if (!c && !g) return null;
    var rgb = function (h) { return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16); }); };
    return c ? rgb(c) : rgb(g).map(function (v) { return Math.round(v + (255 - v) * 0.65); });
  }
  function glitter() {
    try {
      var gc = document.createElement('canvas'); gc.width = gc.height = 360;
      var gx = gc.getContext('2d'), tint = sparkleColor();
      for (var i = 0; i < 70; i++) {
        var x = Math.random() * 360, y = Math.random() * 360, r = Math.random() < 0.85 ? 0.7 + Math.random() * 0.9 : 1.6 + Math.random();
        var a = (0.12 + Math.random() * 0.35).toFixed(2);
        gx.fillStyle = tint ? 'rgba(' + tint[0] + ',' + Math.max(0, tint[1] - (Math.random() * 30 | 0)) + ',' + tint[2] + ',' + a + ')'
                            : 'rgba(255,' + (210 + Math.random() * 40 | 0) + ',140,' + a + ')';
        gx.beginPath(); gx.arc(x, y, r, 0, TAU); gx.fill();
      }
      root.style.setProperty('--glitter', 'url(' + gc.toDataURL() + ')');
    } catch (e) { /* בלי נצנצים, הכל עדיין עובד */ }
  }
  glitter();
  document.addEventListener('funklab:theme', glitter);

  /* ---------- כדורים ---------- */
  var heroBall = new MirrorBall($('#hero-ball-canvas'), { rings: 32, speed: 0.2 });
  new MirrorBall($('#sticker-ball'), { rings: 14, speed: 0.45, tilt: 0.3 });
  new MirrorBall($('#mini-ball'), { rings: 12, speed: 0.35, tilt: 0.3 });
  // the menu ball: four small menu icons painted around it (lines of three lengths)
  var menuBall = new MirrorBall($('#menu-ball'), { rings: 13, speed: 0.3, tilt: 0.12,
    marks: { rows: [0.195, 0, -0.195], widths: [0.76, 0.53, 0.32], thick: 0.082, sets: 4 } });
  new MirrorBall($('#party-ball'), { rings: 22, speed: 0.3 });

  /* ---------- טוסט ---------- */
  // long enough to read (longer messages stay longer), and it waits while the pointer rests on it
  var toastEl = $('#toast'), toastT, toastMs = 0;
  function hideToastLater() { clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('show'); }, toastMs); }
  function toast(msg) {
    toastEl.textContent = msg; toastEl.classList.add('show');
    toastMs = Math.max(4500, 1500 + msg.length * 75);
    hideToastLater();
  }
  toastEl.addEventListener('pointerenter', function () { clearTimeout(toastT); });
  toastEl.addEventListener('pointerleave', hideToastLater);
  $$('[data-todo]').forEach(function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); toast(a.getAttribute('data-todo')); });
  });

  /* ---------- language: English or Hebrew, switched by the flags ---------- */
  var LANG = 'en';
  var TXT = {
    en: { soundOn: 'Turn sound on', mute: 'Mute', noBeat: "This browser can't play the music", fill: 'Please fill in: ',
          demoSent: 'This is a demo, so nothing was sent. Here is how it will feel once the form is connected:',
          sending: 'Sending…', sent: "Sent! Thank you, we'll get back to you soon.",
          badDate: 'Please choose a real date.', badContact: 'Please enter a phone number or an email address.',
          failed: "It wasn't sent. Please try again in a minute, or message us on WhatsApp or Instagram." },
    he: { soundOn: 'להפעיל סאונד', mute: 'להשתיק', noBeat: 'הדפדפן הזה לא יכול לנגן את הקטע', fill: 'נא למלא: ',
          demoSent: 'זה דמו, אז שום דבר לא נשלח. ככה זה ירגיש כשהטופס יחובר:',
          sending: 'שולחים…', sent: 'נשלח! תודה, נחזור אליכם בקרוב.',
          badDate: 'נא לבחור תאריך אמיתי.', badContact: 'נא לכתוב מספר טלפון או כתובת מייל.',
          failed: 'הפנייה לא נשלחה. נסו שוב בעוד דקה, או כתבו לנו בוואטסאפ או באינסטגרם.' }
  };
  function tr(k) { return TXT[LANG][k]; }
  var ATTRS = [['data-he-aria', 'aria-label'], ['data-he-ph', 'placeholder'], ['data-he-alt', 'alt'], ['data-he-todo', 'data-todo']];
  function setLang(l, save) {
    LANG = l === 'he' ? 'he' : 'en';
    var root = document.documentElement;
    root.lang = LANG; root.dir = LANG === 'he' ? 'rtl' : 'ltr';
    $$('[data-he]').forEach(function (el) {
      if (el._en == null) el._en = el.innerHTML;
      el.innerHTML = LANG === 'he' ? el.getAttribute('data-he') : el._en;
    });
    ATTRS.forEach(function (pair) {
      $$('[' + pair[0] + ']').forEach(function (el) {
        var k = '_en_' + pair[1];
        if (el[k] == null) el[k] = el.getAttribute(pair[1]) || '';
        el.setAttribute(pair[1], LANG === 'he' ? el.getAttribute(pair[0]) : el[k]);
      });
    });
    $$('.clip').forEach(function (c) {
      var loud = c.classList.contains('loud');
      $('.snd', c).setAttribute('aria-label', loud ? tr('mute') : tr('soundOn'));
      captions($('video', c), loud);
    });
    $$('.lang-btn').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-lang') === LANG ? 'true' : 'false'); });
    // a text still waiting to be filled in keeps its ✎ look per language (the editor fills them in)
    $$('[data-placeholder]').forEach(function (el) { el.classList.toggle('todo', el.hasAttribute('data-todo-' + LANG)); });
    if (save) { try { localStorage.setItem('funklab-lang', LANG); } catch (e) { /* the choice just isn't remembered */ } }
    document.dispatchEvent(new CustomEvent('funklab:lang', { detail: LANG }));
  }
  // a clip with its sound on shows its captions in the page's language ("♪ Party music ♪")
  function captions(v, on) {
    if (!v || !v.textTracks) return;
    Array.prototype.forEach.call(v.textTracks, function (tt) { tt.mode = on && tt.language === LANG ? 'showing' : 'disabled'; });
  }
  // first visit: the device's language; after that, the visitor's own choice; a #he or #en link wins
  (function () {
    var first = /^(he|iw)\b/i.test(navigator.language || '') ? 'he' : 'en';
    try { var saved = localStorage.getItem('funklab-lang'); if (saved === 'he' || saved === 'en') first = saved; } catch (e) { /* no storage */ }
    if (/^#(he|en)$/.test(location.hash)) first = location.hash.slice(1);
    if (first === 'he') setLang('he', false);
  })();
  $$('.lang-btn').forEach(function (b) {
    b.addEventListener('click', function () { if (b.getAttribute('data-lang') !== LANG) setLang(b.getAttribute('data-lang'), true); });
  });

  /* ---------- מצב מסיבה ---------- */
  var Party = (function () {
    var body = document.body, cv = $('#party-lights'), ctx = cv.getContext('2d');
    var pWrap = $('#party-ball-wrap'), pCanvas = $('#party-ball'), heroBtn = $('#hero-ball');
    var on = false, fade = 0, t = 0, last = 0, raf = 0, timer = 0;
    var COLORS = ['#FF3D8B', '#35E0FF', '#B46BFF', '#FFD34D', '#5CFF9D', '#FFF4D6', '#FF6A3D', '#FFF4D6'];
    var sprites = COLORS.map(function (c) {
      var s = document.createElement('canvas'); s.width = s.height = 64;
      var g = s.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.18, c); gr.addColorStop(0.5, c + '55'); gr.addColorStop(1, c + '00');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return s;
    });
    var spots = [];
    for (var i = 0; i < 120; i++) spots.push({ L: Math.random() * TAU, B: (Math.random() * 2 - 1), s: 0.45 + Math.random(), c: (Math.random() * COLORS.length) | 0, ph: Math.random() * TAU });

    function size() {
      var w = window.innerWidth, h = window.innerHeight;
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    }
    function source() {
      var r = heroBtn.getBoundingClientRect();
      if (r.width && r.bottom > 60 && r.top < window.innerHeight * 0.75) return { x: r.left + r.width / 2, y: r.top + r.height / 2, hero: true };
      var p = pCanvas.getBoundingClientRect();
      return { x: p.left + p.width / 2, y: p.top + p.height / 2, hero: false };
    }
    function frame(now) {
      var dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; t += dt;
      fade += ((on ? 1 : 0) - fade) * Math.min(1, dt * (on ? 2.5 : 3.5));
      size();
      var W = cv.width, H = cv.height;
      ctx.clearRect(0, 0, W, H);
      var S = source();
      pWrap.classList.toggle('drop', on && !S.hero);
      ctx.globalCompositeOperation = 'lighter';
      // אלומות אור מהכדור
      var len = Math.hypot(W, H);
      for (var b = 0; b < 8; b++) {
        var ang = (b * TAU / 8) + t * 0.45 * (b % 2 ? 1 : -0.7);
        var spread = 0.035 + 0.02 * Math.sin(t + b);
        var col = COLORS[(b + Math.floor(t * 0.7)) % COLORS.length];
        var ex = S.x + Math.cos(ang) * len, ey = S.y + Math.sin(ang) * len;
        var gr = ctx.createLinearGradient(S.x, S.y, ex, ey);
        gr.addColorStop(0, col + '66'); gr.addColorStop(0.5, col + '18'); gr.addColorStop(1, col + '00');
        ctx.globalAlpha = fade * 0.85;
        ctx.fillStyle = gr;
        ctx.beginPath(); ctx.moveTo(S.x, S.y);
        ctx.lineTo(S.x + Math.cos(ang - spread) * len, S.y + Math.sin(ang - spread) * len);
        ctx.lineTo(S.x + Math.cos(ang + spread) * len, S.y + Math.sin(ang + spread) * len);
        ctx.closePath(); ctx.fill();
      }
      // נקודות האור של הכדור על "הקירות", זזות יחד כשהכדור מסתובב
      var rot = t * 0.55, unit = Math.min(W, H) / 900 + 0.45;
      for (var k = 0; k < spots.length; k++) {
        var sp = spots[k], a = sp.L + rot, c = Math.cos(a);
        if (c < 0.04) continue;
        var x = W / 2 + Math.sin(a) * W * 0.62;
        var y = H * 0.5 + sp.B * H * 0.52;
        var sz = (10 + 22 * sp.s) * (0.35 + 0.65 * c) * unit;
        var tw = 0.65 + 0.35 * Math.sin(t * 4 + sp.ph);
        ctx.globalAlpha = fade * Math.min(1, c * 4) * tw;
        ctx.drawImage(sprites[sp.c], x - sz, y - sz, sz * 2, sz * 2);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      if (!on && fade < 0.01) { ctx.clearRect(0, 0, W, H); raf = 0; last = 0; return; }
      raf = requestAnimationFrame(frame);
    }
    function setPressed(v) { $$('.party-trigger').forEach(function (b) { b.setAttribute('aria-pressed', v ? 'true' : 'false'); }); }
    var offBtn = $('#party-off'), opener = null;
    // e: the click that started it; from the keyboard (detail 0) focus goes to "Lights back on"
    function start(e) {
      if (on) return;
      on = true; body.classList.add('party'); setPressed(true);
      window.MirrorBall.setParty(true);
      clearTimeout(timer); timer = setTimeout(stop, 11000);
      announce($('#party-msg [data-edit="party.on"]').textContent.trim());
      opener = e && e.currentTarget && e.currentTarget.focus ? e.currentTarget : null;
      if (e && e.detail === 0) setTimeout(function () { offBtn.focus(); }, 60);
      if (still()) { fade = 1; t = 1; frame(performance.now()); cancelAnimationFrame(raf); raf = 0; return; }
      if (!raf) raf = requestAnimationFrame(frame);
    }
    function stop() {
      if (!on) return;
      on = false; body.classList.remove('party'); setPressed(false);
      window.MirrorBall.setParty(false); clearTimeout(timer);
      pWrap.classList.remove('drop');
      if (document.activeElement === offBtn) { (opener || $('#hero-ball')).focus(); }   // focus never stays on a hidden button
      if (still()) { ctx.clearRect(0, 0, cv.width, cv.height); return; }
      if (!raf) raf = requestAnimationFrame(frame);
    }
    return { start: start, stop: stop, toggle: function (e) { on ? stop() : start(e); }, get on() { return on; } };
  })();

  $$('.party-trigger').forEach(function (b) { b.addEventListener('click', Party.toggle); });
  $('#party-off').addEventListener('click', Party.stop);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && Party.on) Party.stop(); });

  /* ---------- סרטונים: מתנגנים רק כשרואים אותם, לחיצה מפעילה סאונד ---------- */
  var vids = $$('.clip video');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var v = en.target;
        v._seen = en.isIntersecting;
        if (en.isIntersecting && !still()) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
        else v.pause();
      });
    }, { threshold: 0.25 });
    vids.forEach(function (v) { io.observe(v); });
  }
  function muteClips() {
    $$('.clip').forEach(function (o) {
      var ov = $('video', o); ov.muted = true; o.classList.remove('loud'); captions(ov, false);
      var ob = $('.snd', o); ob.setAttribute('aria-pressed', 'false'); ob.setAttribute('aria-label', tr('soundOn'));
    });
  }
  $$('.clip').forEach(function (clip) {
    var v = $('video', clip), btn = $('.snd', clip);
    clip.addEventListener('click', function () {
      var makeLoud = v.muted;
      muteClips();
      if (makeLoud) {
        if (Beat) Beat.stop();
        v.muted = false; clip.classList.add('loud'); captions(v, true);
        btn.setAttribute('aria-pressed', 'true'); btn.setAttribute('aria-label', tr('mute'));
        var p = v.play(); if (p && p.catch) p.catch(function () {});
      }
    });
  });

  /* ---------- records: each plays its chosen excerpt, or a short piece made in the browser (js/tastes.js) ---------- */
  var Beat = window.Tastes || null;
  $$('.deck').forEach(function (d) {
    d.addEventListener('click', function () {
      if (!Beat) { toast(tr('noBeat')); return; }
      muteClips();
      Beat.toggle(d.getAttribute('data-beat'), d);
    });
  });

  /* ---------- the event: a background scene per section, a gold beam between them ---------- */
  (function () {
    var stage = $('#scene-stage'), layer = $('#beam-layer');
    if (!stage || !layer) return;
    var scenes = $$('.scene', stage), bg = scenes.map(function (s) { return $('video', s); });
    var secs = $$('[data-scene]'), beam = $('.beam', layer), flare = $('.flare', layer);
    var SKEW = Math.tan(18 * Math.PI / 180), D = 1300;
    var cur = -1, want = -1, wantT = 0, anim = null, raf = 0, lastSweep = -1e9;

    function play(i) {
      var v = bg[i]; if (!v || still()) return;
      v.preload = 'auto';
      var p = v.play(); if (p && p.catch) p.catch(function () {});
    }
    function warm(i) { [i + 1, i - 1].forEach(function (k) { if (bg[k]) bg[k].preload = 'auto'; }); }
    function show(i) {
      scenes.forEach(function (s, k) {
        s.classList.toggle('on', k === i); s.classList.remove('top');
        s.style.clipPath = ''; s.style.webkitClipPath = '';
        if (k !== i && bg[k]) bg[k].pause();
      });
    }
    function finish() {
      if (!anim) return;
      cancelAnimationFrame(raf); raf = 0;
      var to = anim.to; anim = null;
      show(to); layer.classList.remove('go');
    }
    function clip(s, x, off, dir) {
      var c = dir > 0
        ? 'polygon(-10% 0,' + (x + off) + 'px 0,' + (x - off) + 'px 100%,-10% 100%)'
        : 'polygon(' + (x + off) + 'px 0,110% 0,110% 100%,' + (x - off) + 'px 100%)';
      s.style.clipPath = c; s.style.webkitClipPath = c;
    }
    // sweep the beam across; when the scene changes, the new moment is revealed right behind it
    function go(to, dir) {
      finish();
      var from = cur; cur = to;
      play(to); warm(to);
      // at most one bright sweep a second, however fast you scroll (well under 3 flashes a second, WCAG 2.3.1)
      var now0 = performance.now();
      if (still() || now0 - lastSweep < 1000) { show(to); return; }
      lastSweep = now0;
      var change = from >= 0 && from !== to, s = scenes[to];
      if (from < 0) show(to);
      if (change) { s.classList.add('on', 'top'); }
      var W = window.innerWidth, H = window.innerHeight, off = SKEW * H / 2 * 1.4, bw = beam.offsetWidth;
      var x0 = dir > 0 ? -bw / 2 - off : W + bw / 2 + off, x1 = dir > 0 ? W + bw / 2 + off : -bw / 2 - off;
      var fy = H * 0.4, t0 = performance.now();
      anim = { to: to };
      layer.classList.add('go');
      stage.classList.remove('lit'); void stage.offsetWidth; stage.classList.add('lit');
      function frame(now) {
        var k = Math.min(1, (now - t0) / D);
        var e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        var x = x0 + (x1 - x0) * e;
        beam.style.transform = 'translate3d(' + x + 'px,0,0) skewX(-18deg)';
        flare.style.transform = 'translate3d(' + (x + (H / 2 - fy) * SKEW) + 'px,' + fy + 'px,0)';
        if (change) clip(s, x, off / 1.4, dir);
        if (k < 1) raf = requestAnimationFrame(frame); else finish();
      }
      if (change) clip(s, x0, off / 1.4, dir);
      raf = requestAnimationFrame(frame);
    }
    // which section is crossing the middle of the screen
    function pick() {
      var mid = window.innerHeight * 0.5, idx = -1;
      for (var i = 0; i < secs.length; i++) {
        var r = secs[i].getBoundingClientRect();
        if (r.top <= mid && r.bottom > mid) { idx = +secs[i].getAttribute('data-scene'); break; }
      }
      if (idx < 0 || idx === want || (idx === cur && want < 0)) return;
      want = idx; clearTimeout(wantT);
      // wait until scrolling settles on a section, so a fast jump makes one sweep, not five
      wantT = setTimeout(function () {
        var w = want; want = -1;
        if (w >= 0 && w !== cur) go(w, (w > cur ? 1 : -1) * (document.documentElement.dir === 'rtl' ? -1 : 1));
      }, 220);
    }
    var ticking = false;
    function onScrollScene() {
      if (ticking) return; ticking = true;
      requestAnimationFrame(function () { ticking = false; pick(); });
    }
    window.addEventListener('scroll', onScrollScene, { passive: true });
    window.addEventListener('resize', onScrollScene);
    // start on the scene of wherever the page opens, then one welcome sweep
    var first = 0;
    for (var i = 0; i < secs.length; i++) {
      var r = secs[i].getBoundingClientRect();
      if (r.top <= window.innerHeight * 0.5 && r.bottom > window.innerHeight * 0.5) { first = +secs[i].getAttribute('data-scene'); break; }
    }
    cur = -1; play(first); show(first); cur = first; warm(first);
    if (!still()) setTimeout(function () { if (!anim && cur === first) { cur = -1; go(first, document.documentElement.dir === 'rtl' ? -1 : 1); } }, 700);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) bg.forEach(function (v) { v.pause(); }); else play(cur);
    });
    // "stop animation" in the accessibility menu: the footage freezes on its current frame, and starts again when it's off
    document.addEventListener('funklab:a11y', function () {
      if (still()) { finish(); bg.forEach(function (v) { v.pause(); }); } else play(cur);
    });
  })();

  /* ---------- "stop animation": the clips pause too, and everything waiting to rise in is simply shown ---------- */
  document.addEventListener('funklab:a11y', function () {
    if (still()) {
      vids.forEach(function (v) { v.pause(); });
      $$('.rv').forEach(function (el) { el.classList.add('in'); });
      if (Party.on) Party.stop();
    } else {
      vids.forEach(function (v) { if (v._seen) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } });
    }
  });

  /* ---------- content rises in as each section arrives ---------- */
  (function () {
    if (still() || !('IntersectionObserver' in window)) return;
    var els = $$('.sec-head > *, .collage, .about-copy > *, .record, .reel-scroll, .gallery, form.card');
    document.documentElement.classList.add('rv-on');
    els.forEach(function (el) {
      el.classList.add('rv');
      var n = Array.prototype.indexOf.call(el.parentNode.children, el);
      el.style.transitionDelay = Math.min(n, 6) * 90 + 'ms';
    });
    var obs = new IntersectionObserver(function (en) {
      en.forEach(function (e) {
        if (!e.isIntersecting) return;
        var el = e.target; el.classList.add('in'); obs.unobserve(el);
        setTimeout(function () { el.style.transitionDelay = ''; }, 1800);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    els.forEach(function (el) { obs.observe(el); });
  })();

  /* ---------- כותרת ותפריט ---------- */
  var head = $('.site-head');
  function onScroll() { head.classList.toggle('scrolled', window.scrollY > 10); }
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  var nav = $('#nav'), menuBtn = $('#menu-btn');
  menuBtn.addEventListener('click', function (e) {
    var open = nav.classList.toggle('open');
    if (!still()) menuBall.kick(open ? 7 : -5);
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    // opened from the keyboard: the first item takes focus (the menu comes before this button in the page order)
    if (open && e.detail === 0) { var first = $('a', nav); if (first) first.focus(); }
  });
  function closeMenu() { nav.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); }
  // the open phone menu closes if the window grows into the desktop layout
  window.addEventListener('resize', function () { if (nav.classList.contains('open') && getComputedStyle(menuBtn).display === 'none') closeMenu(); });
  $$('a', nav).forEach(function (a) { a.addEventListener('click', closeMenu); });
  // a tap anywhere else, or Escape, closes the menu
  document.addEventListener('click', function (e) { if (nav.classList.contains('open') && !nav.contains(e.target) && !menuBtn.contains(e.target)) closeMenu(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains('open')) { closeMenu(); menuBtn.focus(); } });

  /* ---------- the menu marks the section on screen: gold, and aria-current="location" for screen readers ---------- */
  (function () {
    var map = {}, secs = [], cur = null, wait = 0;
    $$('a[href^="#"]', nav).forEach(function (a) {
      var s = document.getElementById(a.getAttribute('href').slice(1));
      if (s) { map[s.id] = a; secs.push(s); }
    });
    function mark() {
      wait = 0;
      var line = window.innerHeight * 0.38, hit = null;
      // only the sections on the page count (one switched off in the editor is hidden, and so is its link)
      var shown = secs.filter(function (s) { return s.getClientRects().length > 0; });
      shown.forEach(function (s) { var r = s.getBoundingClientRect(); if (r.top <= line && r.bottom > line) hit = s; });
      // at the very bottom the last section counts, even when it's shorter than the screen
      if (!hit && shown.length && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) hit = shown[shown.length - 1];
      var a = hit ? map[hit.id] : null;
      if (a === cur) return;
      if (cur) cur.removeAttribute('aria-current');
      if (a) a.setAttribute('aria-current', 'location');
      cur = a;
    }
    function soon() { if (!wait) wait = setTimeout(mark, 80); }
    window.addEventListener('scroll', soon, { passive: true });
    window.addEventListener('resize', soon);
    mark();
  })();

  /* ---------- טופס (בדמו לא נשלח לשום מקום) ---------- */
  var form = $('#lead-form'), msg = $('#form-msg');
  // each missing field gets its own message in words, tied to the field (aria-describedby), and the
  // summary names them all; focus goes to the first one (WCAG 3.3.1, 3.3.3)
  function markField(inp, bad) {
    var err = $('#err-' + inp.name);
    inp.setAttribute('aria-invalid', bad ? 'true' : 'false');
    if (!err) return;
    err.hidden = !bad;
    var ids = (inp.getAttribute('aria-describedby') || '').split(/\s+/).filter(function (x) { return x && x !== err.id; });
    if (bad) ids.push(err.id);
    if (ids.length) inp.setAttribute('aria-describedby', ids.join(' ')); else inp.removeAttribute('aria-describedby');
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var bad = [];
    $$('input[required]', form).forEach(function (inp) {
      var empty = !inp.value.trim();
      markField(inp, empty);
      if (empty) bad.push(inp);
    });
    if (bad.length) {
      msg.hidden = false;
      msg.textContent = tr('fill') + bad.map(function (inp) { return $('label[for="' + inp.id + '"]').textContent.trim(); }).join(', ');
      bad[0].focus();
      return;
    }
    send();
  });
  // the enquiry goes to "contact" next to the page (online /site/contact, which vercel.json hands to api/contact.js,
  // so the site's cookie, kept to /site, goes with it), and is emailed to the duo. The local copy (no such address,
  // 404) and the claude.ai link (window.FUNKLAB_DEMO) have no sending, so there it stays a demo, as before.
  var opened = Date.now(), sending = false;
  function demo() { msg.hidden = false; msg.textContent = tr('demoSent'); setTimeout(Party.start, 500); }
  function send() {
    if (window.FUNKLAB_DEMO) return demo();
    if (sending) return;
    var btn = $('button[type="submit"]', form), val = function (n) { var el = form.elements[n]; return el ? el.value : ''; };
    sending = true; btn.disabled = true;
    msg.hidden = false; msg.textContent = tr('sending');
    var done = function () { sending = false; btn.disabled = false; };
    fetch('contact', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', redirect: 'manual',
      body: JSON.stringify({ names: val('names'), date: val('date'), place: val('place'), contact: val('contact'), msg: val('msg'),
                             website: val('website'), t: Date.now() - opened, lang: LANG })
    }).then(function (r) {
      done();
      if (r.status === 404) return demo();
      return r.json().catch(function () { return {}; }).then(function (p) {
        if (r.ok) {
          msg.textContent = tr('sent');
          form.reset();
          $$('input', form).forEach(function (inp) { if (inp.hasAttribute('aria-invalid')) markField(inp, false); });
          setTimeout(Party.start, 500);
        } else if (r.status === 422 && p.field && form.elements[p.field]) {
          var inp = form.elements[p.field];
          markField(inp, true);
          msg.textContent = p.field === 'date' ? tr('badDate') : p.field === 'contact' ? tr('badContact')
                                               : tr('fill') + $('label[for="' + inp.id + '"]').textContent.trim();
          inp.focus();
        } else {
          msg.textContent = tr('failed');
        }
      });
    }).catch(function () { done(); msg.textContent = tr('failed'); });
  }
  $$('input', form).forEach(function (inp) {
    inp.addEventListener('input', function () { if (inp.value.trim() && inp.getAttribute('aria-invalid') === 'true') markField(inp, false); });
  });
})();
