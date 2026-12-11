/* Animation core: S.anim. Clock (real + manual), Scope (cancellation), uniform Handles, WAAPI tweens,
   one rAF ticker for JS tweens, seq/par/stagger/race/wait, skip semantics, motion level, hidden-tab policy.
   See ANIMATION_PLAN.md section 4. Promises NEVER reject: they resolve {} | {skipped:true} | {cancelled:true}. */
window.Spooms = window.Spooms || {};
(function (S) {
  'use strict';

  var A = S.anim = {};
  var HAS_DOC = typeof document !== 'undefined';

  /* ---------- helpers ---------- */
  var warned = {};
  function warnOnce(label, e) {
    if (warned[label]) return;
    warned[label] = 1;
    if (typeof console !== 'undefined') console.warn('[anim] ' + label + ':', e && e.message ? e.message : e);
  }
  function rm(arr, x) { var i = arr.indexOf(x); if (i >= 0) arr.splice(i, 1); }
  function removeNode(n) { try { if (n && n.remove) n.remove(); else if (n && n.parentNode) n.parentNode.removeChild(n); } catch (e) { /* ignore */ } }
  function scopeOf(x) { return x && x.child && x.track ? x : (x && x.scope && x.scope.track ? x.scope : null); }
  function realNow() { return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now(); }

  /* ---------- clock + timer queue ---------- */
  var manual = false, vnow = 0, timers = [], tseq = 0, tmr = 0, tmrAt = Infinity;
  var liveTw = [];          // { a, t0, total } WAAPI animations made by tween()
  var jsList = [];          // running JS tweens
  var raf = 0;
  var frozenCss = [];

  function now() { return manual ? vnow : realNow(); }
  A.clock = {
    now: now,
    rate: 1,                              // time scale: 0.25 = slow-mo, 2 = double speed (durations are divided by it)
    get isManual() { return manual; },
    manual: setManual,
    advance: advance
  };
  function eff(ms) { var r = A.clock.rate > 0 ? A.clock.rate : 1; return (ms > 0 ? ms : 0) / r; }

  function schedule(ms, fn) {
    var t = { at: now() + ms, fn: fn, n: tseq++, dead: false };
    timers.push(t);
    arm();
    return t;
  }
  function unschedule(t) { if (t) { t.dead = true; rm(timers, t); } }
  function nextDue() { var m = null; for (var i = 0; i < timers.length; i++) if (m === null || timers[i].at < m) m = timers[i].at; return m; }
  function arm() {
    if (manual || !timers.length) return;
    var at = nextDue();
    if (tmr && tmrAt <= at) return;
    if (tmr) clearTimeout(tmr);
    tmrAt = at;
    tmr = setTimeout(pump, Math.max(0, at - now()));
  }
  function pump() { tmr = 0; tmrAt = Infinity; runDue(); arm(); }
  function runDue() {
    for (var guard = 0; guard < 100000; guard++) {
      var n = now(), due = null;
      for (var i = 0; i < timers.length; i++) {
        var t = timers[i];
        if (t.at <= n && (!due || t.at < due.at || (t.at === due.at && t.n < due.n))) due = t;
      }
      if (!due) return;
      rm(timers, due);
      try { due.fn(); } catch (e) { warnOnce('timer', e); }
    }
  }

  function setManual(on) {
    on = !!on;
    if (on === manual) return;
    var old = now();
    var rem = timers.map(function (t) { return t.at - old; });
    var tw = liveTw.map(function (r) { return old - r.t0; });
    var js = jsList.map(function (e) { return old - e.t0; });
    manual = on;
    if (on) vnow = realNow();
    var n = now();
    timers.forEach(function (t, i) { t.at = n + rem[i]; });
    liveTw.forEach(function (r, i) {
      r.t0 = n - tw[i];
      try { if (on) { r.a.pause(); r.a.currentTime = tw[i]; } else { r.a.currentTime = tw[i]; r.a.play(); } } catch (e) { /* ignore */ }
    });
    jsList.forEach(function (e, i) { e.t0 = n - js[i]; });
    if (on) { if (tmr) { clearTimeout(tmr); tmr = 0; tmrAt = Infinity; } freezeCss(0); }
    else { unfreezeCss(); arm(); if (jsList.length) startTicker(); }
  }

  /* CSS animations (ambient loops, enter/exit, pops) are frozen and stepped in manual mode too. */
  function cssAnims() {
    var out = [];
    try { if (HAS_DOC && document.getAnimations) document.getAnimations().forEach(function (a) { if (!a.__spooms && !a.__held) out.push(a); }); } catch (e) { /* ignore */ }
    return out;
  }
  function freezeCss(dt) {
    cssAnims().forEach(function (a) {
      try {
        if (frozenCss.indexOf(a) < 0) { a.pause(); frozenCss.push(a); }
        else if (dt) a.currentTime = (a.currentTime || 0) + dt;
      } catch (e) { /* ignore */ }
    });
  }
  function unfreezeCss() {
    frozenCss.forEach(function (a) { try { a.play(); } catch (e) { /* ignore */ } });
    frozenCss = [];
  }

  async function flush() { for (var i = 0; i < 8; i++) await null; }

  /* Manual mode: move virtual time by ms, stopping exactly at every due timer so chains of waits stay exact. */
  async function advance(ms) {
    if (!manual) return;
    var end = vnow + Math.max(0, ms || 0);
    for (var guard = 0; guard < 200000; guard++) {
      var nxt = Math.min(vnow + 16, end), e = nextDue();
      if (e !== null && e < nxt) nxt = Math.max(e, vnow);
      var dt = nxt - vnow;
      vnow = nxt;
      liveTw.slice().forEach(function (r) { try { r.a.currentTime = Math.min(vnow - r.t0, r.total); } catch (x) { /* ignore */ } });
      freezeCss(dt);
      runDue();
      await flush();
      tickJs();
      await flush();
      var d2 = nextDue();
      if (vnow >= end && !(d2 !== null && d2 <= vnow)) break;
    }
  }

  /* ---------- seeded randomness ---------- */
  function hash(s) {
    var h = 1779033703 ^ s.length;
    for (var i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var globalRand = mulberry32((Math.random() * 4294967296) >>> 0);
  A.seed = function (key) { globalRand = mulberry32(hash(String(key))); };
  /* rand() -> next number from the global generator; rand('key') -> a new independent generator seeded by key. */
  A.rand = function (key) { return key === undefined ? globalRand() : mulberry32(hash(String(key))); };

  /* ---------- easing ---------- */
  var BEZ = {
    in: [0.4, 0, 1, 1], out: [0, 0, 0.2, 1], inOut: [0.45, 0, 0.55, 1], back: [0.34, 1.56, 0.64, 1],
    overshoot: [0.2, 0.8, 0.3, 1.15], snap: [0.1, 0.9, 0.2, 1],
    ease: [0.25, 0.1, 0.25, 1], 'ease-in': [0.42, 0, 1, 1], 'ease-out': [0, 0, 0.58, 1], 'ease-in-out': [0.42, 0, 0.58, 1]
  };
  function bezierFn(x1, y1, x2, y2) {
    var cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    var cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    return function (x) {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      var t = x, i, v;
      for (i = 0; i < 8; i++) {
        v = ((ax * t + bx) * t + cx) * t - x;
        var d = (3 * ax * t + 2 * bx) * t + cx;
        if (Math.abs(v) < 1e-5 || Math.abs(d) < 1e-6) break;
        t -= v / d;
      }
      t = Math.max(0, Math.min(1, t));
      return ((ay * t + by) * t + cy) * t;
    };
  }
  function springFn(t) { return t >= 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(9 * t); }
  function springCss() {
    var pts = [];
    for (var i = 0; i <= 24; i++) pts.push((springFn(i / 24)).toFixed(4));
    return 'linear(' + pts.join(', ') + ')';
  }
  var HAS_LINEAR = (function () { try { return !!(typeof CSS !== 'undefined' && CSS.supports && CSS.supports('animation-timing-function', 'linear(0, 1)')); } catch (e) { return false; } })();
  var easeCache = {};
  /* ease(name | 'cubic-bezier(..)' | css string) -> { css, fn }. Unknown strings pass through to WAAPI and are linear in JS. */
  A.ease = function (name) {
    name = name || 'linear';
    if (easeCache[name]) return easeCache[name];
    var r, m;
    if (name === 'linear') r = { css: 'linear', fn: function (x) { return x; } };
    else if (name === 'spring') r = HAS_LINEAR ? { css: springCss(), fn: springFn } : { css: 'cubic-bezier(.2,.8,.3,1.15)', fn: bezierFn.apply(null, BEZ.overshoot) };
    else if (BEZ[name]) r = { css: 'cubic-bezier(' + BEZ[name].join(',') + ')', fn: bezierFn.apply(null, BEZ[name]) };
    else if ((m = /^cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)$/.exec(name))) r = { css: name, fn: bezierFn(+m[1], +m[2], +m[3], +m[4]) };
    else r = { css: name, fn: function (x) { return x; } };
    return (easeCache[name] = r);
  };

  /* ---------- motion level ---------- */
  var forced = null, mql = null;
  try { if (typeof window !== 'undefined' && window.matchMedia) mql = window.matchMedia('(prefers-reduced-motion: reduce)'); } catch (e) { mql = null; }
  var osForced = null, pieces = 0, fullPieces = 0;
  function osReduced() { return osForced !== null ? osForced : !!(mql && mql.matches); }
  /* The player's own choice, without any set-piece override: A.motion = 'off' | 'full' | 'reduced' (forced, tests / dev), else Calm mode
     On / Off (S.meta.motion), else the OS "reduce motion" setting (Calm mode Auto). */
  function baseLevel() {
    if (forced) return forced;
    var m = S.meta && S.meta.motion;
    if (m === 'full' || m === 'reduced') return m;
    return osReduced() ? 'reduced' : 'full';
  }
  /* The global level. While a set-piece clip runs (A.piece()) it reads 'full' (unless motion is 'off'): the set-pieces follow
     setPieceMotion() instead, and decide themselves what a 'gentle' play leaves out. */
  function level() {
    var b = baseLevel();
    return b !== 'off' && pieces > 0 ? 'full' : b;
  }
  /* Set-piece policy: 'full' (Calm mode Auto or Off, whatever the OS says), 'gentle' (Calm mode On only: the core motion plays, no
     shake / zoom / flash / trail) or 'off' (tests / dev still mode: instant). */
  A.setPieceMotion = function () {
    var b = forced || (S.meta && S.meta.motion === 'reduced' ? 'reduced' : S.meta && S.meta.motion === 'full' ? 'full' : 'auto');
    return b === 'off' ? 'off' : b === 'reduced' ? 'gentle' : 'full';
  };
  /* A.piece() -> release(): the clip's lifetime counts as "set-piece motion"; call release() when it ends (idempotent). */
  A.piece = function (mode) {
    var done = false, fullMode = mode !== 'gentle';
    pieces++; if (fullMode) fullPieces++;
    applyMotionClass();
    return function () {
      if (done) return; done = true;
      pieces = Math.max(0, pieces - 1); if (fullMode) fullPieces = Math.max(0, fullPieces - 1);
      applyMotionClass();
    };
  };
  function applyMotionClass() {
    if (!HAS_DOC || !document.documentElement) return;
    var l = baseLevel(), cl = document.documentElement.classList;
    cl.toggle('motion-reduced', l !== 'full');
    cl.toggle('piece-full', l !== 'off' && fullPieces > 0);      // a full-motion set-piece is running: its bursts / flashes are not softened
    cl.toggle('motion-off', l === 'off');
  }
  Object.defineProperty(A, 'motion', {
    enumerable: true,
    get: level,
    set: function (v) { forced = (v === 'full' || v === 'reduced' || v === 'off') ? v : null; applyMotionClass(); }
  });
  A.refreshMotion = applyMotionClass;
  try { if (mql) { if (mql.addEventListener) mql.addEventListener('change', applyMotionClass); else if (mql.addListener) mql.addListener(applyMotionClass); } } catch (e) { /* ignore */ }
  applyMotionClass();

  /* ---------- handles ---------- */
  var live = [];            // every unsettled handle
  var skipDepth = 0;        // > 0 while a skip is being applied (non-keep sfx are dropped then)
  A.skipping = function () { return skipDepth > 0; };

  function mk(label, o) {
    o = o || {};
    var h = { label: label || 'anim', done: false, kind: null, skippable: o.skippable !== false, bg: !!o.bg, keep: !!o.keep, ui: !!o.ui, _on: [] };
    h.finished = new Promise(function (res) { h._res = res; });
    h.finish = function () { settle(h, 'skipped'); };      // jump to the end state now
    h.cancel = function () { settle(h, 'cancelled'); };    // stop where it is
    h._complete = function () { settle(h, 'done'); };
    live.push(h);
    return h;
  }
  function settle(h, kind) {
    if (h.done) return;
    h.done = true; h.kind = kind;
    rm(live, h);
    var skipped = kind === 'skipped';
    if (skipped) skipDepth++;
    try { if (kind === 'cancelled') { if (h._onCancel) h._onCancel(); } else if (h._onFinish) h._onFinish(kind); } catch (e) { warnOnce(h.label, e); }
    if (skipped) skipDepth--;
    h._on.forEach(function (f) { try { f(); } catch (e) { /* ignore */ } });
    h._res(kind === 'cancelled' ? { cancelled: true } : skipped ? { skipped: true } : {});
  }
  function doneHandle(label) { var h = mk(label); h._complete(); return h; }
  A.done = doneHandle;

  /* Should this new handle complete instantly? (motion off, skipping scope, hidden tab, vestibular in reduced) */
  function instant(o, scope) {
    if (o && o.real) return false;
    if (level() === 'off') return true;
    for (var s = scope; s; s = s.parent) if (s.skipping) return true;
    if (A.hidden && !(o && o.bg)) return true;
    return !!(o && o.vestibular && level() === 'reduced');
  }

  /* ---------- scope ---------- */
  function Scope(label, parent, o) {
    this.label = label; this.parent = parent || null; this.alive = true;
    this.sticky = !!(o && o.sticky);   // sticky scopes stay in "skipping" mode after skip(): later steps run instantly
    this.skipping = false;
    this._h = []; this._n = []; this._c = [];
  }
  Scope.prototype = {
    child: function (label, o) {
      var c = new Scope(label, this, o);
      if (this.alive) this._c.push(c); else c.alive = false;
      return c;
    },
    track: function (h) {
      var self = this;
      if (!this.alive) { h.cancel(); return h; }
      if (!h.done) { this._h.push(h); h._on.push(function () { rm(self._h, h); }); }
      return h;
    },
    adopt: function (node, o) {
      if (!this.alive) { removeNode(node); return node; }
      this._n.push({ node: node, transient: !(o && o.transient === false) });
      return node;
    },
    busy: function () {
      return this._h.some(function (h) { return !h.done && !h.bg; }) || this._c.some(function (c) { return c.busy(); });
    },
    skip: function () {
      if (!this.alive) return;
      if (this.sticky) this.skipping = true;
      this._c.slice().forEach(function (c) { c.skip(); });
      this._h.slice().forEach(function (h) { if (h.skippable) h.finish(); });
    },
    cancel: function () {
      if (!this.alive) return;
      this.alive = false;
      this._c.slice().forEach(function (c) { c.cancel(); });
      this._h.slice().forEach(function (h) { h.cancel(); });
      this._n.forEach(function (x) { removeNode(x.node); });
      this._h = []; this._n = []; this._c = [];
      if (this.parent) rm(this.parent._c, this);
    },
    /* Normal completion: transient nodes go; `keep` handles and non-transient nodes pass to the parent; the rest is cancelled. */
    end: function () {
      if (!this.alive) return;
      this._c.slice().forEach(function (c) { c.end(); });
      var p = this.parent && this.parent.alive ? this.parent : null;
      this._h.slice().forEach(function (h) { if (h.keep && p) { rm(this._h, h); p.track(h); } else h.cancel(); }, this);
      this._n.forEach(function (x) { if (x.transient || !p) { if (x.transient) removeNode(x.node); } else p.adopt(x.node, { transient: false }); });
      this.alive = false;
      this._h = []; this._n = []; this._c = [];
      if (this.parent) rm(this.parent._c, this);
    }
  };
  A.scope = function (label, o) { return new Scope(label, null, o); };
  A.Scope = Scope;

  /* ---------- timers: wait / after ---------- */
  /* after(ms, fn, scope, opts): fn(kind) runs on natural completion or skip ('done' | 'skipped'), never on cancel. */
  A.after = function (ms, fn, scope, o) {
    o = o || {};
    var sc = scopeOf(scope), h = mk(o.label || 'wait', o);
    if (fn) h._onFinish = function (kind) { fn(kind); };
    if (sc) sc.track(h);
    if (h.done) return h;
    var d = o.real ? (ms > 0 ? ms : 0) : eff(ms);
    if (!(d > 0) || instant(o, sc)) { h._complete(); return h; }
    var t = schedule(d, function () { h._complete(); });
    h._on.push(function () { unschedule(t); });
    return h;
  };
  A.wait = function (ms, scope, o) { return A.after(ms, null, scope, o); };

  /* ---------- WAAPI tween ---------- */
  function applyEnd(el, kf) {
    var last = kf && (Array.isArray(kf) ? kf[kf.length - 1] : null);
    if (!last || !el || !el.style) return;
    Object.keys(last).forEach(function (k) { if (k !== 'offset' && k !== 'easing' && k !== 'composite') el.style[k] = last[k]; });
  }
  /* tween(el, keyframes, { ms, ease, delay, fill, commit, scope, label, bg, keep, vestibular, skippable }) -> Handle.
     commit:true writes the end state inline (commitStyles, with a manual fallback) and drops the animation.
     Without Element.prototype.animate the end state is applied instantly. */
  A.tween = function (el, kf, o) {
    o = o || {};
    var sc = scopeOf(o.scope), h = mk(o.label || 'tween', o);
    if (sc) sc.track(h);
    if (h.done) return h;
    var lasting = !!o.commit || o.fill === 'forwards' || o.fill === 'both';
    if (!el || !el.animate || instant(o, sc)) {
      if (lasting) applyEnd(el, kf);
      h._complete();
      return h;
    }
    var delay = eff(o.delay), dur = eff(o.ms), a;
    try {
      a = el.animate(kf, { duration: dur, delay: delay, easing: A.ease(o.ease).css, fill: o.commit ? 'forwards' : (o.fill || 'none'), iterations: o.iterations || 1 });
    } catch (e) { warnOnce(h.label, e); if (lasting) applyEnd(el, kf); h._complete(); return h; }
    a.__spooms = true;
    var reg = { a: a, t0: now(), total: delay + dur, ui: !!o.ui };
    liveTw.push(reg);
    if (manual) { try { a.pause(); a.currentTime = 0; } catch (e) { /* ignore */ } }
    function wrap() {
      rm(liveTw, reg);
      if (!o.commit) return;
      var ok = false;
      if (typeof a.commitStyles === 'function') { try { a.commitStyles(); ok = true; } catch (e) { ok = false; } }
      if (!ok) applyEnd(el, kf);
      try { a.cancel(); } catch (e) { /* ignore */ }
    }
    h._onFinish = function () { try { a.finish(); } catch (e) { /* ignore */ } wrap(); };
    h._onCancel = function () { rm(liveTw, reg); try { a.cancel(); } catch (e) { /* ignore */ } };
    var t = schedule(delay + dur, function () { h._complete(); });
    h._on.push(function () { unschedule(t); });
    return h;
  };

  /* ---------- JS ticker tween (SVG attributes, path morphs) ---------- */
  function tickJs() {
    if (!jsList.length) return;
    var n = now();
    jsList.slice().forEach(function (e) {
      if (e.h.done) return;
      var p = e.dur > 0 ? (n - e.t0 - e.delay) / e.dur : 1;
      if (p < 0) return;
      p = Math.min(1, p);
      try { e.fn(p >= 1 ? 1 : e.ease(p)); } catch (x) { warnOnce(e.h.label, x); p = 1; }
      if (p >= 1) e.h._complete();
    });
  }
  function startTicker() {
    if (manual || raf) return;
    var req = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : function (f) { return setTimeout(f, 16); };
    raf = req(function loop() {
      raf = 0;
      tickJs();
      if (jsList.length && !manual) raf = req(loop);
    });
  }
  /* js(fn(p eased 0..1), { ms, ease, delay, scope, ... }): one rAF loop for the whole game; sleeps when idle. */
  A.js = function (fn, o) {
    o = o || {};
    var sc = scopeOf(o.scope), h = mk(o.label || 'js', o);
    if (sc) sc.track(h);
    if (h.done) return h;
    if (instant(o, sc)) { try { fn(1); } catch (e) { warnOnce(h.label, e); } h._complete(); return h; }
    var e = { fn: fn, h: h, t0: now(), delay: eff(o.delay), dur: eff(o.ms), ease: A.ease(o.ease).fn };
    jsList.push(e);
    h._onFinish = function () { try { fn(1); } catch (x) { warnOnce(h.label, x); } };
    h._on.push(function () { rm(jsList, e); });
    startTicker();
    return h;
  };

  /* ---------- composition ---------- */
  A.label = function (name) { return { __label: name }; };
  function isHandle(x) { return !!(x && x.finished && x.finish && x.cancel); }
  function toHandle(x) {
    if (isHandle(x)) return x;
    if (x && typeof x.then === 'function') {       // a bare promise: skipping resolves our wrapper, it cannot stop the promise
      var h = mk('promise');
      x.then(function () { h._complete(); }, function () { h._complete(); });
      return h;
    }
    return null;
  }
  A.toHandle = toHandle;
  /* item: Handle | function(scope)->Handle|Promise|undefined | Promise | array (= seq). Failures never propagate. */
  function start(item, scope) {
    try {
      if (!item) return null;
      if (Array.isArray(item)) return A.seq(item, scope);
      if (typeof item === 'function') item = item(scope);
      return toHandle(item);
    } catch (e) { warnOnce('step', e); return null; }
  }

  A.seq = function (items, scope, o) {
    var sc = scopeOf(scope), g = mk((o && o.label) || 'seq', o), i = 0, cur = null, waiters = {}, reached = {};
    function hit(name) { reached[name] = 1; (waiters[name] || []).forEach(function (r) { r(); }); delete waiters[name]; }
    function flushLabels() { Object.keys(waiters).forEach(function (n) { waiters[n].forEach(function (r) { r(); }); }); waiters = {}; }
    g.at = function (name) {
      return new Promise(function (res) {
        if (reached[name] || g.done) res(); else (waiters[name] = waiters[name] || []).push(res);
      });
    };
    function next() {
      while (!g.done) {
        if (i >= items.length) { g._complete(); return; }
        var it = items[i++];
        if (it && it.__label) { hit(it.__label); continue; }
        var h = start(it, sc);
        cur = h;
        if (!h || h.done) continue;
        h.finished.then(function (r) { if (g.done) return; if (r && r.cancelled) g.cancel(); else next(); });
        return;
      }
    }
    g._onFinish = function () {
      if (cur && !cur.done) cur.finish();
      while (i < items.length) {
        var it = items[i++];
        if (it && it.__label) { hit(it.__label); continue; }
        var h = start(it, sc);
        if (h && !h.done) h.finish();
      }
    };
    g._onCancel = function () { if (cur) cur.cancel(); };
    g._on.push(flushLabels);
    if (sc) sc.track(g);
    if (!g.done) next();
    return g;
  };

  A.par = function (items, scope, o) {
    var sc = scopeOf(scope), g = mk((o && o.label) || 'par', o), hs = [];
    g._onFinish = function () { hs.slice().forEach(function (h) { h.finish(); }); };
    g._onCancel = function () { hs.slice().forEach(function (h) { h.cancel(); }); };
    if (sc) sc.track(g);
    if (g.done) return g;
    items.forEach(function (it) { var h = start(it, sc); if (h && !h.done) hs.push(h); });
    var left = hs.length;
    if (!left) { g._complete(); return g; }
    hs.forEach(function (h) { h.finished.then(function () { if (!g.done && --left === 0) g._complete(); }); });
    return g;
  };

  A.stagger = function (ms, items, scope, o) {
    return A.par(items.map(function (it, i) {
      if (!i) return it;
      return function (sc) { return A.seq([function (s) { return A.wait(ms * i, s); }, it], sc); };
    }), scope, o);
  };

  /* First to finish wins; the rest are finished (skipped to their end state). */
  A.race = function (items, scope, o) {
    var sc = scopeOf(scope), g = mk('race', o), hs = [];
    g._onFinish = g._onCancel = function () { hs.slice().forEach(function (h) { if (!h.done) h.finish(); }); };
    if (sc) sc.track(g);
    if (g.done) return g;
    items.forEach(function (it) { var h = start(it, sc); if (h) hs.push(h); });
    if (!hs.length || hs.some(function (h) { return h.done; })) { g._complete(); return g; }
    hs.forEach(function (h) { h.finished.then(function () { if (!g.done) g._complete(); }); });
    return g;
  };

  /* safe(fn, label): a thrown error logs once per label and the step resolves as a finished Handle. */
  A.safe = function (fn, label) {
    return function () {
      try { return fn.apply(this, arguments); } catch (e) { warnOnce(label || fn.name || 'step', e); return doneHandle(label); }
    };
  };

  /* ---------- visibility policy (11.6) ---------- */
  A.hidden = false;
  var visCbs = [];
  A.onVisibility = function (fn) { visCbs.push(fn); return function () { rm(visCbs, fn); }; };
  function setHidden(b) {
    b = !!b;
    if (b === A.hidden) return;
    A.hidden = b;
    if (b) live.slice().forEach(function (h) { if (!h.bg && !h.done) settle(h, 'skipped'); });   // blocking handles finish now
    visCbs.slice().forEach(function (f) { try { f(b); } catch (e) { warnOnce('visibility', e); } });
  }
  var forceVisible = false;   // test hook: ignore document.hidden (a background test tab must not change behaviour)
  function docHidden() { return !forceVisible && HAS_DOC && !!document.hidden; }
  if (HAS_DOC && document.addEventListener) {
    document.addEventListener('visibilitychange', function () { setHidden(docHidden()); });
    if (document.hidden) A.hidden = true;
  }
  A.debug = {
    simulateHidden: setHidden,
    forceOSReduced: function (b) { osForced = b === null || b === undefined ? null : !!b; applyMotionClass(); },   // test hook: pretend the OS reduce-motion setting is on / off
    osReduced: osReduced,
    forceVisible: function (b) { forceVisible = !!b; setHidden(docHidden()); },
    /* Handles and WAAPI animations of the running game. `ui: true` ones (the HUD count-ups and stamp: they belong to the page, not to a
       run, so a node ending or engine.stop() does not cancel them) are left out, so leak checks stay about the run. */
    live: function () { return live.filter(function (h) { return !h.ui; }); },
    ticker: function () { return jsList.length; },               // JS-ticker tweens running right now (budget: <= 8)
    waapi: function () { return liveTw.filter(function (r) { return !r.ui; }).map(function (r) { return r.a; }); }
  };
})(window.Spooms);
