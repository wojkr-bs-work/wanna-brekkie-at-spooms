/* Synthesised sound effects (WebAudio). No music, because WeatherSpooms doesn't play any. */
window.Spooms = window.Spooms || {};
(function (S) {
  'use strict';

  var ctx = null, master = null, noiseBuf = null;
  var cur = { vol: 1, rate: 1, when: 0 };   // per-call options of play(name, { vol, rate, when }): level and pitch multipliers, start offset (s)
  var VOLUME = 0.55;
  var VOICE_HZ = { pike: 520, plonka: 300, geeza: 220 }, VOICE_GAP = 90, lastVoice = -1e9;

  function ensure() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = S.meta.muted ? 0 : VOLUME;
      master.connect(ctx.destination);
      var len = ctx.sampleRate * 2;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function env(g, t0, attack, peak, dur) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  }

  function noise(o) {
    var t0 = ctx.currentTime + (o.when || 0) + cur.when;
    var src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    var f = ctx.createBiquadFilter();
    f.type = o.type || 'bandpass';
    f.frequency.setValueAtTime(o.freq || 1000, t0);
    if (o.freqEnd) f.frequency.exponentialRampToValueAtTime(o.freqEnd, t0 + o.dur);
    f.Q.value = o.q || 1;
    var g = ctx.createGain();
    env(g, t0, o.attack || 0.005, (o.gain || 0.5) * cur.vol, o.dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0, Math.random());
    src.stop(t0 + o.dur + 0.05);
    return g;
  }

  function tone(o) {
    var t0 = ctx.currentTime + (o.when || 0) + cur.when;
    var osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.freq * cur.rate, t0);
    if (o.freqEnd) osc.frequency.exponentialRampToValueAtTime(o.freqEnd * cur.rate, t0 + o.dur);
    var g = ctx.createGain();
    env(g, t0, o.attack || 0.005, (o.gain || 0.3) * cur.vol, o.dur);
    osc.connect(g);
    var last = g;
    if (o.lp) {
      var f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = o.lp;
      g.connect(f); last = f;
    }
    last.connect(master);
    osc.start(t0);
    osc.stop(t0 + o.dur + 0.05);
    return osc;
  }

  var SFX = {
    crash: function () {
      noise({ type: 'highpass', freq: 1800, gain: 0.9, dur: 0.8, attack: 0.002 });
      noise({ type: 'lowpass', freq: 450, gain: 0.8, dur: 0.25, attack: 0.002 });
      noise({ type: 'highpass', freq: 3000, gain: 0.55, dur: 0.55, when: 0.2, attack: 0.002 });
      for (var i = 0; i < 26; i++) {
        tone({ freq: 2200 + Math.random() * 5200, type: 'triangle', gain: 0.1 + Math.random() * 0.12,
               dur: 0.08 + Math.random() * 0.4, when: Math.random() * 0.8, attack: 0.002 });
      }
    },
    clink: function () { tone({ freq: 2600 + Math.random() * 1500, type: 'triangle', gain: 0.15, dur: 0.18 }); },
    fizz: function () {
      noise({ type: 'bandpass', freq: 2500, q: 0.8, gain: 0.6, dur: 0.07, attack: 0.002 });
      noise({ type: 'highpass', freq: 4500, gain: 0.22, dur: 1.5, attack: 0.03, when: 0.05 });
    },
    pour: function () {
      var g = noise({ type: 'bandpass', freq: 650, q: 3, gain: 0.35, dur: 2.4, attack: 0.15 });
      var lfo = ctx.createOscillator();
      lfo.frequency.value = 9;
      var lg = ctx.createGain();
      lg.gain.value = 0.12;
      lfo.connect(lg); lg.connect(g.gain);
      lfo.start(ctx.currentTime + cur.when); lfo.stop(ctx.currentTime + cur.when + 2.5);
    },
    sniff: function () {
      [0, 0.22, 0.44].forEach(function (w) {
        noise({ type: 'bandpass', freq: 1100, freqEnd: 3400, q: 2, gain: 0.4, dur: 0.17, when: w, attack: 0.03 });
      });
    },
    rumble: function () {
      tone({ freq: 70, freqEnd: 38, type: 'sawtooth', gain: 0.4, dur: 1.3, lp: 180, attack: 0.08 });
      tone({ freq: 55, freqEnd: 44, type: 'square', gain: 0.14, dur: 0.9, lp: 120, when: 0.45 });
    },
    ding: function () {
      tone({ freq: 1318, gain: 0.16, dur: 0.35 });
      tone({ freq: 1760, gain: 0.12, dur: 0.4, when: 0.07 });
    },
    blip: function () { tone({ freq: 660, type: 'triangle', gain: 0.07, dur: 0.06 }); },
    thud: function () {
      tone({ freq: 140, freqEnd: 45, gain: 0.7, dur: 0.28 });
      noise({ type: 'lowpass', freq: 300, gain: 0.3, dur: 0.12 });
    },
    elbow: function () { tone({ freq: 210, freqEnd: 80, gain: 0.5, dur: 0.12 }); },
    squeak: function () {
      var o = tone({ freq: 700, type: 'sine', gain: 0.2, dur: 0.5 });
      var t = ctx.currentTime + cur.when;
      o.frequency.cancelScheduledValues(t);
      o.frequency.setValueAtTime(650 * cur.rate, t);
      o.frequency.linearRampToValueAtTime(1500 * cur.rate, t + 0.18);
      o.frequency.linearRampToValueAtTime(820 * cur.rate, t + 0.48);
    },
    buzz: function () { tone({ freq: 110, type: 'square', gain: 0.2, dur: 0.35, lp: 900 }); },
    tick: function () { tone({ freq: 1000, type: 'square', gain: 0.04, dur: 0.03 }); },
    win: function () {
      [523, 659, 784, 1047].forEach(function (f, i) { tone({ freq: f, type: 'triangle', gain: 0.18, dur: 0.3, when: i * 0.1 }); });
    },
    lose: function () {
      [392, 330, 262].forEach(function (f, i) { tone({ freq: f, type: 'sawtooth', gain: 0.12, dur: 0.35, when: i * 0.16, lp: 1200 }); });
    },
    whir: function () {
      tone({ freq: 160, freqEnd: 560, type: 'sawtooth', gain: 0.12, dur: 1.6, lp: 1100, attack: 0.25 });
      tone({ freq: 320, freqEnd: 1120, type: 'sine', gain: 0.05, dur: 1.6, attack: 0.25 });
    },
    bell: function () {
      [0, 0.2].forEach(function (w) {
        tone({ freq: 2100, type: 'triangle', gain: 0.18, dur: 0.35, when: w });
        tone({ freq: 2650, type: 'sine', gain: 0.08, dur: 0.3, when: w });
      });
    },
    quack: function () {
      [0, 0.26].forEach(function (w) {
        tone({ freq: 560, freqEnd: 360, type: 'sawtooth', gain: 0.22, dur: 0.2, when: w, lp: 1400, attack: 0.01 });
        noise({ type: 'bandpass', freq: 900, q: 4, gain: 0.12, dur: 0.18, when: w });
      });
    },
    whoosh: function () { noise({ type: 'bandpass', freq: 350, freqEnd: 2200, q: 1.2, gain: 0.25, dur: 0.45, attack: 0.15 }); }
  };

  S.audio = {
    unlock: ensure,
    /* play(name, { vol, rate, when }): optional level and pitch multipliers (footsteps, idle noises; default 1 / 1) and a start
       offset in seconds (default 0) added to every `when` inside the sound, for sample-accurate scheduling in a short burst. */
    play: function (name, opts) {
      if (S.meta.muted) return;
      if (!ensure()) return;
      cur.vol = opts && opts.vol > 0 ? opts.vol : 1;
      cur.rate = opts && opts.rate > 0 ? opts.rate : 1;
      cur.when = opts && opts.when > 0 ? Math.min(opts.when, 30) : 0;
      try { if (SFX[name]) SFX[name](); } catch (e) { /* never break the game for a sound */ }
      cur.vol = 1; cur.rate = 1; cur.when = 0;
    },
    /* Optional lip-sync voice (S.meta.voices, default false): a quiet per-speaker blip on an open-mouth flap, rate-limited. */
    voice: function (who) {
      if (!S.meta.voices || S.meta.muted || !VOICE_HZ[who]) return false;
      var now = (window.performance && performance.now) ? performance.now() : Date.now();
      if (now - lastVoice < VOICE_GAP) return false;
      if (!ensure()) return false;
      lastVoice = now;
      cur.vol = 1; cur.rate = 1; cur.when = 0;
      try { tone({ freq: VOICE_HZ[who] * (0.96 + Math.random() * 0.08), type: 'triangle', gain: 0.035, dur: 0.07, attack: 0.008, lp: 1800 }); } catch (e) { /* ignore */ }
      return true;
    },
    setMuted: function (m) {
      S.meta.muted = !!m;
      S.saveMeta();
      if (master) master.gain.value = m ? 0 : VOLUME;
    }
  };
})(window.Spooms);
