/* FUNKLAB · כדור מראות מצויר בקנבס, בלי ספריות.
   כל אריח מחשב השתקפות של "אורות האולם" לפי הזווית שלו, ולכן הכדור מנצנץ כשהוא מסתובב. */
(function () {
  'use strict';
  var TAU = Math.PI * 2;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function hexRgb(h) { return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }

  // אורות במצב רגיל: שמפניה, זהב ונגיעה של כחול לילה
  var CALM_DIRS = [
    { d: norm([-0.55, 0.62, 0.62]), k: 16, s: 1.25 },
    { d: norm([0.72, 0.28, 0.66]), k: 14, s: 1.05 },
    { d: norm([0.05, -0.68, 0.74]), k: 22, s: 0.6 },
    { d: norm([-0.85, -0.15, 0.5]), k: 20, s: 0.85 },
    { d: norm([0.2, 0.95, 0.25]), k: 10, s: 0.7 }
  ];
  // the gold design's colours: the lights, the ball's dark body, and the menu marks.
  // Another colour theme (data-theme on <html>, chosen in the editor) gives its own, read from the page's CSS.
  var GOLD = { calm: ['FFF6DE', 'F4C65E', '9DB2FF', 'E9B44C', 'FFF1C8'], body: ['#2a3456', '#04071a'],
               mark: ['#B8872A', '#FFF4C9', '#F6DE98', '#C99A3E'] };
  function cssHex(name) {
    var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return /^#[0-9a-f]{6}$/i.test(v) ? v.slice(1) : null;
  }
  function mix(a, b, t) {   // two colours as 'RRGGBB'; t is b's share
    var x = hexRgb(a), y = hexRgb(b);
    return x.map(function (v, i) { return ('0' + Math.round(v + (y[i] - v) * t).toString(16)).slice(-2); }).join('');
  }
  function themeColors() {
    var th = document.documentElement.getAttribute('data-theme');
    if (!th || th === 'gold') return GOLD;
    var gold = cssHex('--t-gold'), night = cssHex('--t-night'), text = cssHex('--t-text');
    if (!gold || !night || !text) return GOLD;
    // a ready theme names every shade; a custom one names four, so the rest is mixed here as the CSS does
    var hi = cssHex('--t-gold-hi') || mix(gold, 'ffffff', 0.65), lo = cssHex('--t-gold-lo') || mix(gold, '000000', 0.34);
    var night2 = cssHex('--t-night-2') || mix(night, 'ffffff', 0.08), glow = cssHex('--t-glow') || mix(text, gold, 0.25);
    return { calm: [mix(hi, 'ffffff', 0.4), gold, glow, mix(gold, lo, 0.3), hi],
             body: ['#' + mix(night2, text, 0.25), '#' + mix(night, '000000', 0.6)],
             mark: ['#' + lo, '#' + hi, '#' + mix(gold, hi, 0.5), '#' + mix(gold, lo, 0.3)] };
  }
  function makeCalm(hexes) {
    return CALM_DIRS.map(function (L, i) { return { d: L.d, c: hexRgb(hexes[i]), k: L.k, s: L.s }; });
  }
  var COL = themeColors(), CALM = makeCalm(COL.calm);
  // צבעי מסיבה
  var PARTY = ['FF3D8B', '35E0FF', 'B46BFF', 'FFD34D', '5CFF9D', 'FF6A3D'].map(hexRgb);

  function MirrorBall(canvas, opts) {
    opts = opts || {};
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.rings = opts.rings || 24;
    this.tilt = opts.tilt != null ? opts.tilt : 0.34;
    this.baseSpeed = opts.speed || 0.22;
    this.speed = this.baseSpeed;
    this.rot = Math.random() * TAU;
    this.party = 0;
    this.partyTarget = 0;
    this.t = Math.random() * 10;
    this.visible = true;
    // optional menu marks: short bars painted on the middle rows (the menu ball); they start facing the viewer
    this.marks = opts.marks || null;
    if (this.marks) this.rot = 0;
    this.build();
    this.resize();
    var self = this;
    if (window.ResizeObserver) new ResizeObserver(function () { self.resize(); self.draw(); }).observe(canvas);
    if (window.IntersectionObserver) {
      new IntersectionObserver(function (e) { self.visible = e[0].isIntersecting; }, { rootMargin: '80px' }).observe(canvas);
    }
    MirrorBall.all.push(this);
    this.draw();
  }
  MirrorBall.all = [];

  MirrorBall.prototype.build = function () {
    var R = this.rings, tiles = [];
    for (var i = 0; i < R; i++) {
      var t0 = -Math.PI / 2 + i * Math.PI / R, t1 = t0 + Math.PI / R, tm = (t0 + t1) / 2;
      var n = Math.max(4, Math.round(R * 2 * Math.cos(tm)));
      var off = (i % 2) * Math.PI / n;
      for (var j = 0; j < n; j++) {
        var p0 = off + j * TAU / n, p1 = p0 + TAU / n;
        var gt = (t1 - t0) * 0.08, gp = (p1 - p0) * 0.08;
        tiles.push({ t0: t0 + gt, t1: t1 - gt, p0: p0 + gp, p1: p1 - gp, tm: tm, pm: (p0 + p1) / 2, v: 0.55 + Math.random() * 0.75, ph: Math.random() * TAU });
      }
    }
    this.tiles = tiles;
  };

  MirrorBall.prototype.resize = function () {
    var r = this.c.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (this.c.width !== w || this.c.height !== h) { this.c.width = w; this.c.height = h; }
  };

  MirrorBall.prototype.lights = function () {
    if (this.party <= 0.001) return CALM;
    var t = this.t, p = this.party, out = [];
    for (var i = 0; i < 5; i++) {
      var a = t * (0.9 + i * 0.23) + i * 1.3;
      var d = norm([Math.cos(a) * 0.8, Math.sin(a * 0.7 + i) * 0.7, 0.55]);
      var c = PARTY[(i + Math.floor(t * 0.8)) % PARTY.length];
      out.push({ d: d, c: c, k: 24, s: 1.25 * p });
    }
    for (var k = 0; k < CALM.length; k++) out.push({ d: CALM[k].d, c: CALM[k].c, k: CALM[k].k, s: CALM[k].s * (1 - p * 0.75) });
    return out;
  };

  MirrorBall.prototype.draw = function () {
    var ctx = this.ctx, W = this.c.width, H = this.c.height;
    var R = Math.min(W, H) / 2 - 2, cx = W / 2, cy = H / 2;
    ctx.clearRect(0, 0, W, H);
    if (R <= 2) return;
    var ca = Math.cos(this.tilt), sa = Math.sin(this.tilt), rot = this.rot;
    var L = this.lights(), party = this.party, t = this.t;

    // הרובה: המרווחים הכהים בין המראות
    var g0 = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R);
    g0.addColorStop(0, COL.body[0]); g0.addColorStop(1, COL.body[1]);
    ctx.fillStyle = g0; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();

    function proj(th, ph) {
      var ct = Math.cos(th), x = ct * Math.sin(ph + rot), y = Math.sin(th), z = ct * Math.cos(ph + rot);
      var y2 = y * ca - z * sa, z2 = y * sa + z * ca;
      return [cx - x * R, cy - y2 * R, z2, x, y2];
    }

    var glints = [], tiles = this.tiles;
    for (var i = 0; i < tiles.length; i++) {
      var T = tiles[i];
      var m = proj(T.tm, T.pm), nz = m[2];
      if (nz <= 0.03) continue;
      var nx = -m[3], ny = m[4];
      // כיוון ההשתקפות של מבט הצופה
      var rx = 2 * nz * nx, ry = 2 * nz * ny, rz = 2 * nz * nz - 1;
      // סביבה: לילה כחול למטה, תקרה בהירה בצבע כסף־שמפניה למעלה
      var up = Math.pow((ry + 1) / 2, 1.6), keep = 1 - party * 0.8;
      var r = (34 + 214 * up * keep) * T.v;
      var g = (42 + 206 * up * keep) * T.v;
      var b = (78 + 178 * up * keep) * T.v;
      var spec = 0;
      for (var k = 0; k < L.length; k++) {
        var d = L[k].d, dot = rx * d[0] + ry * d[1] + rz * d[2];
        if (dot > 0) {
          var s = Math.pow(dot, L[k].k) * L[k].s;
          if (s > 0.004) { r += L[k].c[0] * s; g += L[k].c[1] * s; b += L[k].c[2] * s; if (s > spec) spec = s; }
        }
      }
      var tw = Math.sin(t * 3 + T.ph) * 0.5 + 0.5;
      var f = 0.45 + 0.55 * Math.sqrt(nz);
      r = Math.min(255, r * f + tw * 10); g = Math.min(255, g * f + tw * 8); b = Math.min(255, b * f + tw * 6);

      var a = proj(T.t0, T.p0), bq = proj(T.t0, T.p1), c = proj(T.t1, T.p1), dq = proj(T.t1, T.p0);
      ctx.fillStyle = 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(bq[0], bq[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(dq[0], dq[1]); ctx.closePath(); ctx.fill();
      if (spec > 0.7 && nz > 0.25) glints.push([m[0], m[1], spec]);
    }

    // menu marks: small menu icons painted around the ball (three lines of three lengths, round ends).
    // They turn with the ball; as one faces the viewer it lights up and a glint catches the top line.
    var markGlints = [];
    if (this.marks) {
      var M = this.marks, rtl = document.documentElement.dir === 'rtl';
      var lw = Math.max(1.5, R * M.thick), wmax = Math.max.apply(null, M.widths);
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (var si = 0; si < M.sets; si++) {
        var c0 = si * TAU / M.sets, face = Math.cos(c0 + rot);
        if (face <= 0.05) continue;
        var lit = Math.max(0, (face - 0.9) / 0.1);
        for (var ri = 0; ri < M.rows.length; ri++) {
          var lat = M.rows[ri], w = M.widths[ri];
          // lines share one edge: the right edge in English, the left edge in Hebrew
          var p0 = rtl ? c0 + wmax / 2 - w : c0 - wmax / 2, p1 = p0 + w;
          var pts = [], zs = 0;
          for (var q = 0; q <= 10; q++) {
            var P = proj(lat, p0 + (p1 - p0) * q / 10);
            if (P[2] > 0.02) { pts.push(P); zs += P[2]; }
          }
          if (pts.length < 2) continue;
          var al = Math.min(1, zs / pts.length * 2.2);
          ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
          for (var u = 1; u < pts.length; u++) ctx.lineTo(pts[u][0], pts[u][1]);
          ctx.shadowColor = 'rgba(3,6,20,' + (0.85 * al).toFixed(3) + ')'; ctx.shadowBlur = lw * 1.7;
          ctx.lineWidth = lw * (1 + 0.15 * lit);
          // bright gold, like the site's buttons, brightening as the icon faces the viewer
          var last = pts[pts.length - 1], gg = ctx.createLinearGradient(pts[0][0], pts[0][1] - lw, last[0], last[1] + lw);
          gg.addColorStop(0, COL.mark[0]); gg.addColorStop(0.45, lit > 0.5 ? COL.mark[1] : COL.mark[2]); gg.addColorStop(1, COL.mark[3]);
          ctx.strokeStyle = gg; ctx.globalAlpha = (0.88 + 0.12 * lit) * al;
          ctx.stroke();
          ctx.globalAlpha = 1;
          if (ri === 0 && lit > 0) markGlints.push([rtl ? pts[pts.length - 1] : pts[0], lit]);
        }
      }
      ctx.restore();
    }

    // הצללה כדורית ונקודת ברק
    var g1 = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.05, cx, cy, R * 1.02);
    g1.addColorStop(0, 'rgba(255,248,230,0.18)'); g1.addColorStop(0.55, 'rgba(0,0,0,0)'); g1.addColorStop(1, 'rgba(2,4,18,0.55)');
    ctx.fillStyle = g1; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();

    // כוכבי ניצוץ על האריחים הכי מבריקים
    glints.sort(function (p, q) { return q[2] - p[2]; });
    ctx.globalCompositeOperation = 'lighter';
    var max = Math.min(glints.length, party > 0.5 ? 6 : 3);
    for (var gi = 0; gi < max; gi++) {
      var G = glints[gi];
      var size = R * (0.2 + 0.12 * Math.min(1, G[2] - 0.7)) * (0.75 + 0.35 * Math.sin(t * 4 + gi * 1.7));
      star(ctx, G[0], G[1], size);
    }
    // the menu mark's own glint, at the end of its top line
    for (var mg = 0; mg < markGlints.length; mg++) {
      var MG = markGlints[mg];
      ctx.globalAlpha = MG[1];
      star(ctx, MG[0][0], MG[0][1], R * 0.42 * (0.85 + 0.15 * Math.sin(t * 9)));
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  };

  // a quick extra turn, e.g. when the menu ball is tapped; it eases back to its own speed
  MirrorBall.prototype.kick = function (v) { this.speed += v; };

  function star(ctx, x, y, s) {
    var g = ctx.createRadialGradient(x, y, 0, x, y, s * 0.5);
    g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.3, 'rgba(255,240,200,0.35)'); g.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, s * 0.5, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,252,240,0.9)';
    var w = Math.max(1, s * 0.05);
    ctx.beginPath(); ctx.moveTo(x - s, y); ctx.quadraticCurveTo(x, y - w, x + s, y); ctx.quadraticCurveTo(x, y + w, x - s, y); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x, y - s * 0.8); ctx.quadraticCurveTo(x + w, y, x, y + s * 0.8); ctx.quadraticCurveTo(x - w, y, x, y - s * 0.8); ctx.fill();
  }

  // לולאת ציור אחת לכל הכדורים בעמוד
  // "stop animation" (accessibility menu, html.a11y-still) halts the loop; the balls keep their last frame
  var last = 0, looping = false, still = document.documentElement.classList.contains('a11y-still');
  function loop() { if (!looping && !reduce && !still) { looping = true; last = 0; requestAnimationFrame(frame); } }
  function frame(now) {
    if (still) { looping = false; return; }
    var dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    for (var i = 0; i < MirrorBall.all.length; i++) {
      var b = MirrorBall.all[i];
      b.party += (b.partyTarget - b.party) * Math.min(1, dt * 3);
      var want = b.baseSpeed * (1 + b.party * 3.2);
      b.speed += (want - b.speed) * Math.min(1, dt * 2);
      b.t += dt;
      b.rot += b.speed * dt;
      if (b.visible) b.draw();
    }
    requestAnimationFrame(frame);
  }
  loop();

  MirrorBall.setParty = function (on) {
    MirrorBall.all.forEach(function (b) {
      b.partyTarget = on ? 1 : 0;
      if (reduce || still) { b.party = b.partyTarget; b.draw(); }
    });
  };
  // the editor changed the colour theme (it sends "funklab:theme"): take the new colours and redraw
  MirrorBall.retheme = function () {
    COL = themeColors(); CALM = makeCalm(COL.calm);
    MirrorBall.all.forEach(function (b) { b.draw(); });
  };
  document.addEventListener('funklab:theme', MirrorBall.retheme);
  MirrorBall.setStill = function (on) {
    still = !!on;
    if (still) MirrorBall.all.forEach(function (b) { b.draw(); }); else loop();
  };

  window.MirrorBall = MirrorBall;
})();
