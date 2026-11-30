/* FUNKLAB · "Tastes": the three records play a short original piece each, made in the browser with
   Web Audio (no sound files). Eight bars and a happy ending, about 15-20 seconds.
   - Happy:   a fast, clapping circle-dance party in D major. Four-on-the-floor, oom-pah bass and offbeat
              brass stabs, tambourine, and a clarinet tune with little klezmer "sobs".
   - Hafla:   a darbuka maqsum groove at 100 BPM in Hijaz on D, with an oud-like pluck and a string lead
              that slides into its long notes.
   - Israeli: a sing-along pop anthem in A major (F#m-D-A-E), strummed guitars, a warm pad and a hooky lead.
   A record whose button has data-audio (an excerpt of the duo's own music, picked in the editor) plays that
   file instead, in the browser's own audio player: it loads wherever the site's videos load, and phones play
   it inside the tap. If the file will not play, the piece made in the browser stands in.
   window.Tastes = { toggle(name, button), stop(), playing, render(name) }. render() plays a piece into an
   OfflineAudioContext, so its levels can be checked without speakers. */
(function () {
  'use strict';
  var AC = window.AudioContext || window.webkitAudioContext;
  var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  var mtof = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };

  /* ---------- the room: compressor, a little reverb and an echo, one per audio context ---------- */
  function makeRoom(ctx, dest) {
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.22;
    var master = ctx.createGain();
    master.gain.value = 0.6;
    master.connect(comp); comp.connect(dest);

    var len = Math.floor(ctx.sampleRate * 2), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (var c = 0; c < 2; c++) {
      var d = ir.getChannelData(c);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    var verb = ctx.createConvolver();
    verb.buffer = ir; verb.connect(master);

    var echo = ctx.createDelay(1.5), fb = ctx.createGain(), tone = ctx.createBiquadFilter();
    fb.gain.value = 0.3; tone.type = 'lowpass'; tone.frequency.value = 2400;
    echo.connect(tone); tone.connect(fb); fb.connect(echo); tone.connect(master);

    var noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), nd = noise.getChannelData(0);
    for (var j = 0; j < nd.length; j++) nd[j] = Math.random() * 2 - 1;
    return { ctx: ctx, master: master, verb: verb, echo: echo, noise: noise };
  }

  /* ---------- one performance: its own output (so it can fade out) and its instruments ---------- */
  function makeTake(room, volume) {
    var ctx = room.ctx, bus = ctx.createGain(), sendVerb = ctx.createGain(), sendEcho = ctx.createGain();
    bus.gain.value = sendVerb.gain.value = sendEcho.gain.value = volume || 1;   // evens out the pieces' loudness
    bus.connect(room.master); sendVerb.connect(room.verb); sendEcho.connect(room.echo);

    function out(g, verb, echo) {
      g.connect(bus);
      if (verb) { var a = ctx.createGain(); a.gain.value = verb; g.connect(a); a.connect(sendVerb); }
      if (echo) { var b = ctx.createGain(); b.gain.value = echo; g.connect(b); b.connect(sendEcho); }
    }
    function envelope(g, t, v, attack, hold, release) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + attack);
      g.gain.setValueAtTime(v, t + Math.max(attack, hold));
      g.gain.exponentialRampToValueAtTime(0.0008, t + Math.max(attack, hold) + release);
    }
    function noiseHit(t, v, decay, type, freq, q, verb) {
      var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = room.noise; f.type = type; f.frequency.value = freq;
      if (q) f.Q.value = q;
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + decay);
      s.connect(f); f.connect(g); out(g, verb);
      s.start(t, Math.random() * 0.3); s.stop(t + decay + 0.03);
    }
    function tone(t, f0, f1, v, decay, type, verb) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + decay * 0.5);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + decay);
      o.connect(g); out(g, verb); o.start(t); o.stop(t + decay + 0.02);
    }

    var kit = {
      kick: function (t, v) { tone(t, 160, 46, v, 0.42); noiseHit(t, v * 0.18, 0.012, 'highpass', 2500); },
      snare: function (t, v) { noiseHit(t, v * 0.7, 0.2, 'highpass', 1600, 0, 0.25); tone(t, 200, 150, v * 0.45, 0.11, 'triangle'); },
      clap: function (t, v) {
        [0, 0.011, 0.022].forEach(function (d) { noiseHit(t + d, v * 0.55, 0.03, 'bandpass', 1400, 0.9); });
        noiseHit(t + 0.03, v * 0.6, 0.18, 'bandpass', 1300, 0.8, 0.3);
      },
      hat: function (t, v, open) { noiseHit(t, v * 0.28, open ? 0.25 : 0.045, 'highpass', 8200); },
      shaker: function (t, v) { noiseHit(t, v * 0.16, 0.055, 'bandpass', 6800, 1.1); },
      tamb: function (t, v) { noiseHit(t, v * 0.2, 0.09, 'highpass', 9500); noiseHit(t + 0.006, v * 0.12, 0.05, 'bandpass', 12000, 4); },
      dum: function (t, v) { tone(t, 118, 66, v * 0.9, 0.32); noiseHit(t, v * 0.12, 0.03, 'lowpass', 500); },
      tak: function (t, v) { noiseHit(t, v * 0.5, 0.045, 'bandpass', 3300, 1.5, 0.15); tone(t, 540, 500, v * 0.22, 0.05, 'triangle'); },
      crash: function (t, v) { noiseHit(t, v * 0.3, 1.5, 'highpass', 5000, 0, 0.5); },

      bass: function (t, m, len, v, round) {
        var f = mtof(m), o = ctx.createOscillator(), sub = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
        o.type = round ? 'triangle' : 'sawtooth'; o.frequency.value = f;
        sub.type = 'sine'; sub.frequency.value = f;
        lp.type = 'lowpass'; lp.Q.value = 5;
        lp.frequency.setValueAtTime(round ? 700 : 1500, t); lp.frequency.exponentialRampToValueAtTime(240, t + 0.2);
        envelope(g, t, v, 0.006, len * 0.85, 0.06);
        o.connect(lp); lp.connect(g); sub.connect(g); out(g);
        o.start(t); sub.start(t); o.stop(t + len + 0.1); sub.stop(t + len + 0.1);
      },
      stab: function (t, notes, len, v, bright) {          // brass / piano chord stabs
        notes.forEach(function (m) {
          [-7, 7].forEach(function (cents) {
            var o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
            o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = cents;
            lp.type = 'lowpass';
            lp.frequency.setValueAtTime(bright || 2800, t); lp.frequency.exponentialRampToValueAtTime(800, t + len);
            envelope(g, t, v, 0.008, len * 0.5, len * 0.5);
            o.connect(lp); lp.connect(g); out(g, 0.18);
            o.start(t); o.stop(t + len + 0.05);
          });
        });
      },
      pluck: function (t, m, v, len, bright, echo) {     // oud / bouzouki / guitar string
        var f = mtof(m), o = ctx.createOscillator(), o2 = ctx.createOscillator(), g2 = ctx.createGain(),
            lp = ctx.createBiquadFilter(), g = ctx.createGain();
        o.type = 'sawtooth'; o2.type = 'triangle'; g2.gain.value = 0.35;
        o.frequency.setValueAtTime(f * 0.988, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
        o2.frequency.setValueAtTime(f * 2, t);
        lp.type = 'lowpass'; lp.Q.value = 2;
        lp.frequency.setValueAtTime(bright || 3200, t); lp.frequency.exponentialRampToValueAtTime(600, t + len);
        g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
        o.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); out(g, 0.2, echo || 0);
        o.start(t); o2.start(t); o.stop(t + len + 0.03); o2.stop(t + len + 0.03);
      },
      strum: function (t, notes, up, v) {                 // an up-stroke catches the top three strings
        var list = up ? notes.slice().reverse().slice(0, 3) : notes;
        list.forEach(function (m, k) { kit.pluck(t + k * 0.012, m, v, 0.42, 2600); });
      },
      pad: function (t, notes, len, v) {
        notes.forEach(function (m) {
          [-9, 9].forEach(function (cents) {
            var o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
            o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = cents;
            lp.type = 'lowpass'; lp.frequency.value = 1100;
            envelope(g, t, v, 0.3, len - 0.3, 0.4);
            o.connect(lp); lp.connect(g); out(g, 0.5);
            o.start(t); o.stop(t + len + 0.45);
          });
        });
      },
      lead: function (t, m, len, v, kind, grace) {        // the tune; a grace note slides into the main note
        var k = LEADS[kind], f = mtof(m);
        var o = ctx.createOscillator(), o2 = ctx.createOscillator(), g2 = ctx.createGain(), lp = ctx.createBiquadFilter(),
            g = ctx.createGain(), vib = ctx.createOscillator(), depth = ctx.createGain();
        o.type = k.wave; o2.type = k.wave2; g2.gain.value = k.mix;
        o.detune.value = -k.spread; o2.detune.value = k.spread;
        [o, o2].forEach(function (osc) {
          if (grace) { osc.frequency.setValueAtTime(mtof(grace), t); osc.frequency.exponentialRampToValueAtTime(f, t + 0.05); }
          else osc.frequency.setValueAtTime(f, t);
        });
        vib.frequency.value = k.rate;
        depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(k.depth, t + Math.min(0.3, len * 0.7));
        vib.connect(depth); depth.connect(o.detune); depth.connect(o2.detune);
        lp.type = 'lowpass'; lp.frequency.value = k.cutoff; lp.Q.value = 0.8;
        envelope(g, t, v, k.attack, len - 0.02, k.release);
        o.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); out(g, k.verb, k.echo);
        var end = t + len + k.release + 0.05;
        o.start(t); o2.start(t); vib.start(t); o.stop(end); o2.stop(end); vib.stop(end);
      }
    };
    return { ctx: ctx, kit: kit, outs: [bus, sendVerb, sendEcho] };
  }

  var LEADS = {
    clarinet: { wave: 'square', wave2: 'square', mix: 0.35, spread: 4, rate: 5.6, depth: 10, cutoff: 2300, attack: 0.012, release: 0.07, verb: 0.3, echo: 0.12 },
    strings:  { wave: 'sawtooth', wave2: 'sawtooth', mix: 0.8, spread: 6, rate: 6.3, depth: 20, cutoff: 3400, attack: 0.05, release: 0.14, verb: 0.5, echo: 0.1 },
    pop:      { wave: 'sawtooth', wave2: 'square', mix: 0.5, spread: 5, rate: 5, depth: 8, cutoff: 2800, attack: 0.012, release: 0.08, verb: 0.3, echo: 0.28 }
  };

  /* ---------- the pieces. A tune is one list per bar of [step (0-15), midi note, length in 16ths] ---------- */
  function tuneIndex(bars) {
    var map = {};
    bars.forEach(function (notes, b) { notes.forEach(function (n) { map[b * 16 + n[0]] = n; }); });
    return map;
  }
  var HIJAZ = [0, 2, 3, 6, 7, 9, 10];                  // D Eb F# G A Bb C
  function hijazUp(m) {                                 // the next note up in the scale, for the string slides
    for (var d = 1; d <= 4; d++) if (HIJAZ.indexOf((m + d) % 12) >= 0) return m + d;
    return m + 1;
  }

  var HAPPY_CH = {
    D: { stab: [62, 66, 69], root: 38, fifth: 33 },
    G: { stab: [62, 67, 71], root: 43, fifth: 38 },
    A: { stab: [61, 64, 69], root: 45, fifth: 40 }
  };
  var HAFLA_CH = {
    D: { root: 38, arp: [62, 66, 69, 74] },
    Cm: { root: 36, arp: [60, 63, 67, 72] },
    Gm: { root: 43, arp: [62, 67, 70, 74] },
    Eb: { root: 39, arp: [63, 67, 70, 75] }
  };
  var ISRAELI_CH = {
    'F#m': { root: 42, strum: [61, 66, 69, 73], pad: [57, 61, 66] },
    D: { root: 38, strum: [62, 66, 69, 74], pad: [57, 62, 66] },
    A: { root: 45, strum: [61, 64, 69, 73], pad: [57, 61, 64] },
    E: { root: 40, strum: [59, 64, 68, 71], pad: [56, 59, 64] }
  };

  var PIECES = {
    happy: {
      bpm: 132, bars: 8, swing: 0, echo: 0.75, lead: 'clarinet', leadVol: 0.07, volume: 1.3,
      grace: function (m, len) { return len >= 4 ? m - 1 : 0; },          // a little klezmer sob into long notes
      tune: tuneIndex([
        [[0, 69, 2], [2, 74, 2], [4, 78, 2], [6, 76, 1], [7, 74, 1], [8, 76, 2], [10, 78, 2], [12, 81, 4]],
        [[0, 79, 1], [1, 78, 1], [2, 76, 2], [4, 74, 2], [6, 76, 2], [8, 78, 4], [12, 74, 4]],
        [[0, 71, 2], [2, 74, 2], [4, 79, 2], [6, 78, 1], [7, 76, 1], [8, 74, 2], [10, 76, 2], [12, 79, 4]],
        [[0, 81, 2], [2, 79, 1], [3, 78, 1], [4, 76, 2], [6, 73, 2], [8, 76, 2], [10, 69, 2], [12, 73, 2], [14, 76, 2]],
        [[0, 78, 2], [2, 81, 2], [4, 86, 2], [6, 85, 1], [7, 83, 1], [8, 81, 2], [10, 78, 2], [12, 81, 4]],
        [[0, 79, 1], [1, 78, 1], [2, 76, 2], [4, 78, 2], [6, 74, 2], [8, 76, 2], [10, 78, 2], [12, 69, 4]],
        [[0, 71, 2], [2, 74, 2], [4, 79, 2], [6, 83, 2], [8, 81, 2], [10, 79, 1], [11, 78, 1], [12, 76, 2], [14, 73, 2]],
        [[0, 74, 4], [4, 78, 2], [6, 81, 2], [8, 86, 8]]
      ]),
      play: function (k, bar, s, t, u) {
        var c = HAPPY_CH[bar === 6 ? (s < 8 ? 'G' : 'A') : ['D', 'D', 'G', 'A', 'D', 'D', 'G', 'D'][bar]];
        if (s % 4 === 0) { k.kick(t, 0.95); k.bass(t, s % 8 === 0 ? c.root : c.fifth, u * 1.7, 0.26); }   // oom...
        if (s % 4 === 2) k.stab(t, c.stab, u * 1.3, 0.045, 3000);                                        // ...pah
        if (bar < 4 ? (s === 4 || s === 12) : s % 4 === 0) k.clap(t, bar < 4 ? 0.75 : 0.55);              // then everyone claps
        k.tamb(t, s % 4 === 2 ? 0.9 : 0.35);
        if (s === 0 && (bar === 0 || bar === 4)) k.crash(t, 0.55);
      },
      end: function (k, t) {
        k.kick(t, 1); k.crash(t, 0.8); k.bass(t, 38, 1.3, 0.3);
        k.stab(t, [62, 66, 69, 74], 1.3, 0.05, 3400);
        k.lead(t, 74, 0.5, 0.07, 'clarinet');
      }
    },

    hafla: {
      bpm: 100, bars: 8, swing: 0.1, echo: 0.5, lead: 'strings', leadVol: 0.065,
      grace: function (m, len) { return len >= 3 ? hijazUp(m) : 0; },      // strings slide down into long notes
      tune: tuneIndex([
        [[0, 69, 3], [3, 70, 1], [4, 69, 2], [6, 67, 1], [7, 66, 1], [8, 67, 2], [10, 69, 2], [12, 74, 4]],
        [[0, 75, 1], [1, 74, 1], [2, 72, 1], [3, 74, 1], [4, 70, 2], [6, 69, 2], [8, 67, 1], [9, 69, 1], [10, 70, 1], [11, 67, 1], [12, 69, 4]],
        [[0, 72, 2], [2, 70, 1], [3, 69, 1], [4, 67, 2], [6, 63, 2], [8, 67, 1], [9, 69, 1], [10, 70, 2], [12, 72, 2], [14, 70, 1], [15, 69, 1]],
        [[0, 69, 3], [3, 67, 1], [4, 66, 2], [6, 63, 1], [7, 66, 1], [8, 62, 6], [14, 69, 1], [15, 70, 1]],
        [[0, 74, 2], [2, 72, 1], [3, 70, 1], [4, 74, 2], [6, 79, 2], [8, 78, 1], [9, 79, 1], [10, 81, 1], [11, 79, 1], [12, 78, 2], [14, 75, 1], [15, 74, 1]],
        [[0, 70, 2], [2, 72, 1], [3, 74, 1], [4, 75, 2], [6, 74, 1], [7, 72, 1], [8, 70, 2], [10, 69, 2], [12, 67, 4]],
        [[0, 67, 1], [1, 70, 1], [2, 75, 2], [4, 74, 1], [5, 75, 1], [6, 74, 1], [7, 72, 1], [8, 70, 2], [10, 69, 1], [11, 70, 1], [12, 67, 2], [14, 66, 1], [15, 63, 1]],
        [[0, 62, 2], [2, 66, 1], [3, 67, 1], [4, 69, 4], [8, 74, 8]]
      ]),
      play: function (k, bar, s, t, u) {
        var c = HAFLA_CH[['D', 'D', 'Cm', 'D', 'Gm', 'Gm', 'Eb', 'D'][bar]];
        var maqsum = 'D.T...T.D...T...', ka = '.....k....kk..kk';                     // dum-tak, -tak, dum, -tak
        if (maqsum.charAt(s) === 'D') { k.dum(t, 0.95); k.kick(t, 0.6); }
        if (maqsum.charAt(s) === 'T') k.tak(t, 0.85);
        else if ((bar === 3 || bar === 7) && s >= 13) k.tak(t, 0.6);                    // a little roll into the next phrase
        else if (ka.charAt(s) === 'k') k.tak(t, 0.3);
        if (s === 4 || s === 12) k.clap(t, 0.4);
        k.shaker(t, s % 2 ? 0.35 : 0.6);
        var line = { 0: [0, 3], 3: [0, 1], 6: [7, 2], 8: [0, 2], 11: [12, 1], 12: [7, 2], 14: [12, 1] };
        if (line[s]) k.bass(t, c.root + line[s][0], u * line[s][1], 0.26, true);
        var arp = { 0: 0, 2: 1, 3: 2, 4: 3, 6: 2, 8: 0, 10: 1, 11: 2, 12: 3, 14: 1 };
        if (s in arp) k.pluck(t, c.arp[arp[s]], 0.07, 0.3, 3400, 0.08);
        if (s === 0 && (bar === 0 || bar === 4)) k.crash(t, 0.4);
      },
      end: function (k, t) {
        k.dum(t, 1); k.kick(t, 0.8); k.crash(t, 0.7); k.bass(t, 38, 1.2, 0.28, true);
        [62, 66, 69, 74].forEach(function (m, i) { k.pluck(t + i * 0.03, m, 0.08, 0.9, 3000); });
        k.lead(t, 74, 0.9, 0.06, 'strings');
      }
    },

    israeli: {
      bpm: 120, bars: 8, swing: 0, echo: 0.75, lead: 'pop', leadVol: 0.07,
      grace: function (m, len) { return len >= 4 ? m - 2 : 0; },          // a singer's scoop into long notes
      tune: tuneIndex([
        [[0, 73, 2], [2, 73, 2], [4, 73, 2], [6, 71, 2], [8, 69, 2], [10, 71, 2], [12, 73, 4]],
        [[0, 74, 2], [2, 73, 2], [4, 71, 2], [6, 69, 2], [8, 66, 4], [12, 69, 4]],
        [[0, 76, 2], [2, 76, 2], [4, 76, 2], [6, 74, 2], [8, 73, 2], [10, 74, 2], [12, 76, 4]],
        [[0, 78, 2], [2, 76, 2], [4, 74, 2], [6, 73, 2], [8, 71, 8]],
        [[0, 73, 2], [2, 73, 2], [4, 76, 2], [6, 73, 2], [8, 78, 4], [12, 76, 4]],
        [[0, 74, 2], [2, 76, 2], [4, 78, 2], [6, 81, 2], [8, 78, 4], [12, 76, 2], [14, 74, 2]],
        [[0, 73, 2], [2, 76, 2], [4, 81, 4], [8, 80, 2], [10, 78, 2], [12, 76, 4]],
        [[0, 76, 2], [2, 78, 2], [4, 80, 4], [8, 83, 8]]
      ]),
      play: function (k, bar, s, t, u) {
        var c = ISRAELI_CH[['F#m', 'D', 'A', 'E', 'F#m', 'D', 'A', 'E'][bar]];
        if (s === 0 || s === 6 || s === 8 || (s === 14 && bar % 2)) k.kick(t, 0.9);
        if (s === 4 || s === 12) { k.snare(t, 0.75); k.clap(t, 0.35); }
        if (s % 2 === 0) k.hat(t, 0.45, s === 14);
        k.shaker(t, 0.3);
        if (s % 2 === 0) k.bass(t, c.root + (s === 14 ? 12 : 0), u * 1.7, 0.24, true);
        var strokes = { 0: 0, 3: 1, 6: 0, 8: 0, 10: 1, 14: 0 };                           // down, up, down, down, up, down
        if (s in strokes) k.strum(t, c.strum, strokes[s] === 1, strokes[s] ? 0.04 : 0.06);
        if (s === 0 && bar >= 4) k.pad(t, c.pad, 16 * u, 0.03);
        if (s === 0 && (bar === 0 || bar === 4)) k.crash(t, 0.5);
      },
      end: function (k, t) {
        k.kick(t, 1); k.snare(t, 0.6); k.crash(t, 0.8); k.bass(t, 45, 1.2, 0.26, true);
        k.strum(t, [61, 64, 69, 73], false, 0.07); k.pad(t, [57, 61, 64], 1.4, 0.035);
        k.lead(t, 81, 1, 0.07, 'pop', 79);
      }
    }
  };

  /* ---------- playing ---------- */
  function scheduleStep(p, take, step, t0, u) {
    var bar = Math.floor(step / 16), s = step % 16, t = t0 + step * u + (s % 2 ? p.swing * u : 0);
    p.play(take.kit, bar, s, t, u);
    var n = p.tune[step];
    if (n) take.kit.lead(t, n[1], n[2] * u * 0.95, p.leadVol, p.lead, p.grace(n[1], n[2]));
  }

  var room = null, live = null;
  function ensureRoom() {
    if (!room) { var ctx = new AC(); room = makeRoom(ctx, ctx.destination); }
    if (room.ctx.state === 'suspended') room.ctx.resume();
    return room.ctx;
  }
  function fadeOut(a) {                                // phones with a fixed volume just stop when the fade ends
    var v = a.volume, i = 0;
    var t = setInterval(function () {
      i++;
      try { a.volume = Math.max(0, v * (1 - i / 6)); } catch (e) { /* volume is fixed here */ }
      if (i >= 6) { clearInterval(t); a.pause(); a.removeAttribute('src'); a.load(); }
    }, 25);
  }
  function stop() {
    var L = live;
    if (!L) return;
    live = null;
    clearInterval(L.tick);
    var now = room.ctx.currentTime;
    L.outs.forEach(function (g) {
      g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(Math.max(g.gain.value, 0.0001), now); g.gain.linearRampToValueAtTime(0, now + 0.15);
    });
    if (L.audio) { L.audio.onended = L.audio.onerror = null; fadeOut(L.audio); }
    setTimeout(function () { L.outs.forEach(function (g) { g.disconnect(); }); }, 500);
    L.el.classList.remove('playing'); L.el.setAttribute('aria-pressed', 'false');
  }
  function pump() {
    var L = live;
    if (!L || !L.p) return;
    var horizon = room.ctx.currentTime + 0.15;
    while (L.step < L.total && L.t0 + L.step * L.u <= horizon) { scheduleStep(L.p, L.take, L.step, L.t0, L.u); L.step++; }
    if (!L.ended && L.step >= L.total && L.end <= horizon) { L.ended = true; L.p.end(L.take.kit, L.end, L.u); }
    if (L.ended && room.ctx.currentTime > L.end + 1.9) stop();
  }
  function begin(name, el) {
    stop();
    live = { name: name, el: el, outs: [] };
    el.classList.add('playing'); el.setAttribute('aria-pressed', 'true');
    return live;
  }
  function playPiece(name, el) {                       // the piece made in the browser
    var p = PIECES[name];
    if (!p) return false;
    var ctx = ensureRoom(), L = begin(name, el), take = makeTake(room, p.volume);
    var u = 60 / p.bpm / 4, t0 = ctx.currentTime + 0.08;
    room.echo.delayTime.setValueAtTime(60 / p.bpm * p.echo, ctx.currentTime);
    L.p = p; L.take = take; L.outs = take.outs; L.u = u; L.t0 = t0; L.step = 0; L.total = p.bars * 16;
    L.end = t0 + p.bars * 16 * u; L.ended = false;
    L.tick = setInterval(pump, 25);
    pump();
    return true;
  }
  function playClip(name, el, src) {                   // a chosen excerpt of their own music
    ensureRoom();                                      // woken inside the tap, so the piece made here can stand in
    var L = begin(name, el), a = new Audio();
    L.audio = a;
    function instead() {                               // the file will not play: the piece made in the browser
      if (live !== L) return;                          // already stopped or switched
      live = null; a.onended = a.onerror = null; a.pause();
      playPiece(name, el);
    }
    a.onended = function () { if (live === L) stop(); };
    a.onerror = instead;
    a.preload = 'auto';
    a.src = src;
    var p = a.play();                                  // inside the tap, so phones allow it
    if (p && p.catch) p.catch(instead);
    return true;
  }
  function play(name, el) {
    var src = el.getAttribute('data-audio');
    return src ? playClip(name, el, src) : playPiece(name, el);
  }
  function render(name) {
    var p = PIECES[name], u = 60 / p.bpm / 4, length = p.bars * 16 * u + 2.2;
    var ctx = new OAC(2, Math.ceil(length * 44100), 44100), r = makeRoom(ctx, ctx.destination), take = makeTake(r, p.volume);
    r.echo.delayTime.value = 60 / p.bpm * p.echo;
    for (var i = 0; i < p.bars * 16; i++) scheduleStep(p, take, i, 0.05, u);
    p.end(take.kit, 0.05 + p.bars * 16 * u, u);
    return ctx.startRendering();
  }

  window.Tastes = AC ? {
    toggle: function (name, el) {
      if (live && live.el === el) { stop(); return true; }
      return play(name, el);
    },
    stop: stop,
    get playing() { return live ? live.name : null; },
    render: OAC ? render : null,
    pieces: Object.keys(PIECES)
  } : null;
})();
