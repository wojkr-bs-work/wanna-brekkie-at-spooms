/* S.ambient: scene life (ANIMATION_PLAN.md 8.2, 11.2, 11.3, 11.6). Loads after js/fx.js (it registers the `ambient` step).

   Scenes carry `ambient: [...]` (or a function(state) -> [...]), a priority-ordered list of items (js/scenes.js):
     { id, css: '.a-lamp', root?, vest?, show?, hide?, keep?, when?(state, node), cost? }    CSS keyframe loops: the matched nodes get
                                                                                             class "amb-on" (css/style.css holds the keyframes)
     { id, add: 'a-sway', root: 'cast' }                                                     a class on a wrapper (#cast)
     { id, sched: 'glint', every: [min, max], sel?, root? }                                  a scheduled one-shot (WAAPI / ticker) every min..max ms
     { id, kind: 'rain', cost: 3 }                                                           special builders (the rain overlay)
   root: 'layer' (default) | 'items' (#table-front) | 'cast' (#cast).   vest: vestibular, off in reduced motion.
   show / hide: selectors revealed / hidden while the item runs (hidden actors, the static art a moving version replaces); `keep`
   shows them even when the loop is off (the static crowd in reduced motion).

   Ownership: S.stage calls sync(layer, name) when a scene change has landed (the old scene's instance stops, the new one starts) and
   hold(true / false) around transitions; engine.stop() calls stopAll(). Each instance owns a scope (scheduled work, fx nodes, the
   rain overlay), so stopping leaves nothing behind. It pauses while the tab is hidden (S.anim.hidden), while #mg or #title is open
   (the title screen's own instance excepted) and while a transition runs.

   Budget: at most 12 running animations per scene on phones, 20 on desktop; the list is filled in priority order and the tail is
   dropped (partial items allowed). Low-end (hardwareConcurrency <= 4, or a p90 frame time over 20 ms in the first 2 s) caps at 8.

   Actors (story-driven, budget-free): S.ambient.actor('dave' | 'pigeon' | 'crowd' | 'pensioners' | 'microwave' | 'door').do(action, opts)
   -> Handle (a finished Handle when the actor is not on stage; never throws). Also the step { do: 'ambient', actor, action, ... }.
     dave        pour {ms, from, to} | stop | freeze | drink {ms, to} | brow {ms} | wipe {ms}
     pigeon      flutter {ms} | return | look {ms} | peck | walk {to, ms}                (id: 'outside' | 'posh1' | 'posh2')
     crowd       wave {n, ms} | heads {ms} | tail {ms} | craig {ms}
     pensioners  enter {ms} | wave {who, ms} | leave {ms}
     microwave   ping {n, ms}
     door        open {ms} | close {ms} | swing {hold, ms}
   opts.scope (the line's scope: skipping finishes the action on its end state) and opts.bg are honoured. */
window.Spooms = window.Spooms || {};
(function (S) {
  'use strict';

  var A = S.anim;
  var HAS_DOC = typeof document !== 'undefined';
  var insts = [];             // live instances
  var holdN = 0;              // transitions in flight
  var lowEnd = false, budgetFix = null, perfStarted = false;
  try { if (typeof navigator !== 'undefined' && navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) lowEnd = true; } catch (e) { /* ignore */ }

  /* ---------- helpers ---------- */
  function rm(arr, x) { var i = arr.indexOf(x); if (i >= 0) arr.splice(i, 1); }
  function warn(what, e) { if (typeof console !== 'undefined') console.warn('[ambient] ' + what + ':', e && e.message ? e.message : e); }
  function num(v) { return Math.round(v * 100) / 100; }
  function q(root, sel) {
    try { return root && root.querySelectorAll ? Array.prototype.slice.call(root.querySelectorAll(sel)) : []; } catch (e) { return []; }
  }
  function byId(id) { return HAS_DOC ? document.getElementById(id) : null; }
  function reduced() { return A.motion !== 'full'; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function seg(p, a, b) { return clamp01((p - a) / (b - a)); }       // 0..1 progress of p within [a, b]
  function sm(t) { return t * t * (3 - 2 * t); }                      // smoothstep
  function setA(node, k, v) { if (node && node.setAttribute) node.setAttribute(k, v); }
  function isOpen(id) { var n = byId(id); return !!(n && !n.hidden); }
  function mgOpen() { return isOpen('mg'); }
  function titleOpen() { return isOpen('title'); }

  /* ---------- budget ---------- */
  function isPhone() {
    try { if (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) return true; } catch (e) { /* ignore */ }
    var w = (typeof window !== 'undefined' && window.innerWidth) || (HAS_DOC && document.documentElement && document.documentElement.clientWidth) || 1024;
    return w < 700;
  }
  function budget() {
    if (budgetFix != null) return budgetFix;
    var cap = isPhone() ? 12 : 20;
    return lowEnd ? Math.min(cap, 8) : cap;
  }

  /* After the first scene starts, watch real frame times for 2 s; a slow device (p90 > 20 ms) drops to the low-end cap. */
  function sampleFrames() {
    if (perfStarted || lowEnd || typeof requestAnimationFrame !== 'function' || A.clock.isManual) return;
    perfStarted = true;
    var dts = [], last = 0, t0 = 0;
    requestAnimationFrame(function f(t) {
      if (!t0) t0 = t;
      if (last && !A.hidden && t - last < 250) dts.push(t - last);
      last = t;
      if (t - t0 < 2000) { requestAnimationFrame(f); return; }
      if (dts.length >= 30) {
        dts.sort(function (a, b) { return a - b; });
        if (dts[Math.floor(dts.length * 0.9)] > 20) { lowEnd = true; insts.slice().forEach(rebuild); }
      }
    });
  }

  /* ---------- scheduling ---------- */
  function isScope(x) { return x && x.child && x.track; }
  function runScope(inst, o) { return o && isScope(o.scope) ? o.scope : inst.scope; }

  /* every(min, max) loop: fn runs (unless paused) at random gaps, until the item / instance is stopped. */
  function loop(inst, item, range, fn) {
    var sc = item.scope, rand = inst.rand;
    (function next() {
      if (!sc.alive || A.motion === 'off') return;
      var d = range[0] + rand() * (range[1] - range[0]);
      A.after(d, function () {
        if (!sc.alive) return;
        if (!inst.paused && !A.hidden) { try { fn(); } catch (e) { warn('sched ' + item.id, e); } }
        next();
      }, sc, { bg: true, skippable: false, label: 'amb:' + item.id });
    })();
  }

  /* ---------- scheduled behaviours ---------- */
  var SCHED = {};

  function pick(inst, list) { return list[Math.floor(inst.rand() * list.length)]; }
  /* a one-shot sparkle on a hidden glint path (opacity 0 at rest): pops and fades; `slide` also sweeps it across */
  function glintOnce(inst, node, slide) {
    var kf = reduced()
      ? [{ opacity: 0 }, { opacity: 0.9, offset: 0.4 }, { opacity: 0 }]
      : [{ opacity: 0, transform: 'scale(.3) translateX(0px)' }, { opacity: 1, transform: 'scale(1.1) translateX(' + (slide ? 3 : 0) + 'px)', offset: 0.45 }, { opacity: 0, transform: 'scale(.3) translateX(' + (slide ? 7 : 0) + 'px)' }];
    A.tween(node, kf, { ms: 720, ease: 'inOut', scope: inst.scope, bg: true, label: 'glint' });
  }
  SCHED.glint = function (inst, item) {
    var nodes = item.nodes;
    if (!nodes.length) return;
    loop(inst, item, item.spec.every, function () { glintOnce(inst, pick(inst, nodes), false); });
  };
  SCHED.tapGlint = function (inst, item) {
    var nodes = q(inst.el, '.a-tglint'), i = 0;
    item.nodes = nodes.slice();
    if (!nodes.length) return;
    nodes.forEach(function (n) { n.classList.add('amb-on'); });
    loop(inst, item, item.spec.every, function () { glintOnce(inst, nodes[i++ % nodes.length], true); });
  };
  SCHED.dome = function (inst, item) {
    var nodes = q(inst.el, '.a-dglint'), i = 0;
    item.nodes = nodes.slice();
    if (!nodes.length) return;
    nodes.forEach(function (n) { n.classList.add('amb-on'); });
    loop(inst, item, item.spec.every, function () { glintOnce(inst, nodes[i++ % nodes.length], false); });
  };
  SCHED.sip = function (inst, item) {
    loop(inst, item, item.spec.every, function () { ACTORS.pyjamas.sip(inst, { bg: true }); });
  };
  SCHED.daveWipe = function (inst, item) {
    loop(inst, item, item.spec.every, function () { if (!inst.st.busy) ACTORS.dave.wipe(inst, { bg: true }); });
  };
  SCHED.strut = function (inst, item) {
    loop(inst, item, item.spec.every, function () {
      var pg = pick(inst, q(inst.el, '.pigeon').filter(function (n) { return !pgSt(n).gone && !pgSt(n).busy; }));
      if (!pg) return;
      var st = pgSt(pg), to = st.home + (inst.rand() * 2 - 1) * 70;
      pgWalk(inst, pg, to, { bg: true });
    });
  };
  SCHED.peck = function (inst, item) {
    loop(inst, item, item.spec.every, function () {
      var pg = pick(inst, q(inst.el, '.pigeon').filter(function (n) { return !pgSt(n).gone && !pgSt(n).busy; }));
      if (pg) pgPeck(inst, pg, { bg: true });
    });
  };
  /* Plonka's legs kick in bursts with random pauses ("...Did it look cool?") */
  SCHED.legs = function (inst, item) {
    var legs = q(inst.el, '.a-legs')[0];
    item.nodes = legs ? [legs] : [];
    if (!legs) return;
    legs.classList.add('amb-on');
    loop(inst, item, item.spec.every, function () {
      var a = 5 + inst.rand() * 3, n = 3 + Math.floor(inst.rand() * 3), kf = [{ transform: 'rotate(0deg)' }], i;
      for (i = 0; i < n * 2; i++) kf.push({ transform: 'rotate(' + num((i % 2 ? 1 : -1) * a) + 'deg)' });
      kf.push({ transform: 'rotate(0deg)' });
      A.tween(legs, kf, { ms: n * 330, ease: 'inOut', scope: inst.scope, bg: true, label: 'legs' });
    });
  };
  /* a needle shakes loose from the crashed tree now and then and floats down */
  SCHED.needles = function (inst, item) {
    var back = byId('fx-back');
    item.nodes = [];
    if (!back || !S.fx || !S.fx.px) return;
    loop(inst, item, item.spec.every, function () {
      var live = q(back, '.amb-needle');
      if (live.length >= 3) return;
      var x = 520 + inst.rand() * 130, y0 = 40 + inst.rand() * 60, dy = 170 + inst.rand() * 90, p = S.fx.px({ x: x, y: y0 });
      var d = document.createElement('div');
      d.className = 'fx-item amb-needle';
      d.innerHTML = '<span class="needle"></span>';
      d.style.left = num(p.x) + 'px'; d.style.top = num(p.y) + 'px'; d.style.opacity = '0';
      back.appendChild(d);
      inst.scope.adopt(d);
      var sway = (inst.rand() - 0.5) * 40, ms = 1900 + inst.rand() * 800;
      var h = A.tween(d, [
        { transform: 'translate(-50%,-50%) translate(0px,0px) rotate(0deg)', opacity: 0 },
        { transform: 'translate(-50%,-50%) translate(' + num(sway * 0.5) + 'px,' + num(dy * 0.3) + 'px) rotate(140deg)', opacity: 1, offset: 0.15 },
        { transform: 'translate(-50%,-50%) translate(' + num(-sway * 0.3) + 'px,' + num(dy * 0.7) + 'px) rotate(300deg)', opacity: 1, offset: 0.7 },
        { transform: 'translate(-50%,-50%) translate(' + num(sway) + 'px,' + num(dy) + 'px) rotate(420deg)', opacity: 0 }
      ], { ms: ms, ease: 'linear', scope: inst.scope, bg: true, label: 'needle' });
      h.finished.then(function (r) { if (!r || !r.cancelled) d.remove(); });
    });
  };

  /* ---------- actors: shared tween helper ---------- */
  var ACTORS = {};
  function tw(inst, o, ms, fn, ease, label) {
    var rd = reduced();
    return A.js(fn, { ms: rd && o && o.reducedMs != null ? o.reducedMs : ms, ease: ease || 'inOut', scope: runScope(inst, o), bg: !!(o && o.bg), keep: !!(o && o.keep), label: label || 'ambient' });
  }
  function done(label) { return A.done(label || 'ambient'); }

  /* ----- The Barman (bar; internal actor id 'dave') ----- */
  function dv(inst) {
    if (!inst.dave) {
      inst.dave = {
        glass: q(inst.el, '.dv-glass')[0], full: q(inst.el, '.dv-full')[0], live: q(inst.el, '.dv-live')[0], beer: q(inst.el, '.dv-beer')[0],
        foam: q(inst.el, '.dv-foam')[0], arm: q(inst.el, '.dv-arm')[0], spout: q(inst.el, '.dv-spout')[0], stream: q(inst.el, '.dv-stream')[0],
        rag: q(inst.el, '.dv-rag')[0], brow: q(inst.el, '.dv-brow')[0], browR: q(inst.el, '.dv-browR')[0], level: 1, pourH: null
      };
    }
    return inst.dave;
  }
  function dvLive(d) { if (d.full) setA(d.full, 'display', 'none'); if (d.live) d.live.removeAttribute('display'); }
  function dvLevel(d, L) {
    d.level = L;
    var top = 222 - 32 * L;
    setA(d.beer, 'y', num(top)); setA(d.beer, 'height', num(226 - top));
    setA(d.foam, 'y', num(top)); setA(d.foam, 'opacity', L > 0.03 ? '1' : '0');
  }
  function dvGlass(d, dx, dy, rot) {
    if (!d.glass) return;
    if (!dx && !dy && !rot) d.glass.removeAttribute('transform');
    else d.glass.setAttribute('transform', 'translate(' + num(dx) + ' ' + num(dy) + ') rotate(' + num(rot) + ' 699 222)');
  }
  function dvArm(d, x, y) { setA(d.arm, 'd', 'M668 200 L' + num(x) + ' ' + num(y)); }
  function dvSpout(d, on, L) {
    if (!d.spout) return;
    if (on) { d.spout.removeAttribute('display'); setA(d.stream, 'd', 'M699 152 L699 ' + num(222 - 32 * L)); } else setA(d.spout, 'display', 'none');
  }
  /* a story action takes over from the idle wipe */
  function dvFree(inst, d) {
    if (d.wipeH && !d.wipeH.done) d.wipeH.cancel();
    d.wipeH = null; inst.st.busy = false;
    if (d.rag) setA(d.rag, 'display', 'none');
  }
  function dvRest(d) { dvGlass(d, 0, 0, 0); dvArm(d, 692, 206); dvSpout(d, false, 0); if (d.rag) setA(d.rag, 'display', 'none'); }

  ACTORS.dave = {
    scene: 'bar',
    pour: function (inst, o) {
      o = o || {};
      var d = dv(inst);
      if (!d.beer) return done('dave:pour');
      if (d.pourH && !d.pourH.done) d.pourH.cancel();
      dvFree(inst, d);
      dvLive(d);
      var from = o.from != null ? o.from : (d.level >= 0.98 ? 0 : d.level), to = o.to != null ? o.to : 1;
      dvGlass(d, 0, 0, 0); dvArm(d, 692, 206);
      dvLevel(d, from);
      dvSpout(d, true, from);
      var h = tw(inst, o, o.ms || 2400, function (p) {
        var L = lerp(from, to, p);
        dvLevel(d, L);
        dvSpout(d, p < 1, L);
      }, 'linear', 'dave:pour');
      d.pourH = h;
      return h;
    },
    stop: function (inst) {
      var d = dv(inst);
      if (d.pourH && !d.pourH.done) d.pourH.cancel();
      d.pourH = null;
      dvSpout(d, false, d.level);
      return done('dave:stop');
    },
    freeze: function (inst, o) { return ACTORS.dave.stop(inst, o); },
    drink: function (inst, o) {
      o = o || {};
      var d = dv(inst);
      if (!d.beer) return done('dave:drink');
      if (d.pourH && !d.pourH.done) d.pourH.cancel();
      dvFree(inst, d);
      dvLive(d); dvSpout(d, false, 0);
      var from = d.level, to = o.to != null ? o.to : 0;
      var h = tw(inst, o, o.ms || 2200, function (p) {
        var lift = sm(seg(p, 0, 0.28)) - sm(seg(p, 0.74, 1));            // up, hold, down
        var dx = -50 * lift, dy = -38 * lift, rot = -26 * lift;
        dvGlass(d, dx, dy, rot);
        dvArm(d, 692 + dx, 206 + dy);
        dvLevel(d, lerp(from, to, sm(seg(p, 0.3, 0.7))));
        if (p >= 1) dvRest(d);
      }, 'inOut', 'dave:drink');
      inst.st.busy = true;
      h.finished.then(function () { inst.st.busy = false; });
      return h;
    },
    brow: function (inst, o) {
      o = o || {};
      var d = dv(inst);
      if (!d.brow) return done('dave:brow');
      d.brow.setAttribute('opacity', '1');
      return tw(inst, o, o.ms || 1100, function (p) {
        var up = sm(seg(p, 0, 0.25)) - sm(seg(p, 0.7, 1));
        setA(d.browR, 'transform', 'translate(0 ' + num(-5 * up) + ') rotate(' + num(-16 * up) + ' 650 152)');
        if (p >= 1) { d.brow.setAttribute('opacity', '0'); d.browR.removeAttribute('transform'); }
      }, 'linear', 'dave:brow');
    },
    wipe: function (inst, o) {
      o = o || {};
      var d = dv(inst);
      if (!d.arm || inst.st.busy) return done('dave:wipe');
      if (d.pourH && !d.pourH.done) return done('dave:wipe');
      dvLive(d);
      inst.st.busy = true;
      if (d.rag) d.rag.removeAttribute('display');
      var h = tw(inst, o, o.ms || 2600, function (p) {
        var away = sm(seg(p, 0, 0.14)) - sm(seg(p, 0.86, 1));              // glass down onto the bar, arm over to the rag
        dvGlass(d, 24 * away, 14 * away, 0);
        var sweep = Math.sin(seg(p, 0.14, 0.86) * Math.PI * 4), ex = lerp(692, 640 + 30 * sweep, away), ey = lerp(206, 231, away);
        dvArm(d, ex, ey);
        if (d.rag) setA(d.rag, 'transform', 'translate(' + num(ex) + ' ' + num(ey) + ')');
        if (p >= 1) { dvRest(d); inst.st.busy = false; }
      }, 'linear', 'dave:wipe');
      d.wipeH = h;
      h.finished.then(function () { if (d.wipeH === h) { d.wipeH = null; inst.st.busy = false; if (d.rag) setA(d.rag, 'display', 'none'); } });
      return h;
    }
  };

  /* ----- Pyjama Man's sip (bar) ----- */
  ACTORS.pyjamas = {
    scene: 'bar',
    sip: function (inst, o) {
      o = o || {};
      var head = q(inst.el, '.pj-head')[0], pint = q(inst.el, '.pj-pint')[0], armG = q(inst.el, '.pj-sip')[0],
        a1 = q(inst.el, '.pj-arm')[0], a2 = q(inst.el, '.pj-arm-o')[0];
      if (!pint || inst.st.sipping) return done('pj:sip');
      inst.st.sipping = true;
      var h = tw(inst, o, o.ms || 2400, function (p) {
        var lift = sm(seg(p, 0, 0.3)) - sm(seg(p, 0.72, 1)), dx = -34 * lift, dy = -56 * lift;
        setA(pint, 'transform', lift ? 'translate(' + num(dx) + ' ' + num(dy) + ')' : '');
        if (!lift) pint.removeAttribute('transform');
        var d = 'M116 204 L' + num(148 + dx) + ' ' + num(240 + dy);
        setA(a1, 'd', d); setA(a2, 'd', d);
        setA(armG, 'opacity', lift > 0.02 ? '1' : '0');
        setA(head, 'transform', 'rotate(' + num(-9 * sm(seg(p, 0.28, 0.5)) * (1 - sm(seg(p, 0.55, 0.75)))) + ' 101 184)');
        if (p >= 1) { pint.removeAttribute('transform'); head.removeAttribute('transform'); setA(armG, 'opacity', '0'); }
      }, 'linear', 'pj:sip');
      h.finished.then(function () { inst.st.sipping = false; });
      return h;
    }
  };

  /* ----- pigeons (outside, the title screen, Chester) ----- */
  function pgSt(node) {
    if (!node.__pg) {
      var m = /translate\(\s*([-\d.]+)[ ,]+([-\d.]+)\s*\)/.exec(node.getAttribute('transform') || '') || [0, 640, 418];
      node.__pg = { x: +m[1], y: +m[2], d: 1, home: +m[1], gone: false, busy: false };
    }
    return node.__pg;
  }
  function pgPlace(node, st, dy, extra) {
    setA(node, 'transform', 'translate(' + num(st.x) + ' ' + num(st.y + (dy || 0)) + ')' + (st.d < 0 ? ' scale(-1 1)' : '') + (extra || ''));
  }
  function pgFind(inst, o) {
    var id = (o && o.id) || 'outside';
    var n = q(inst.el, '[data-pigeon="' + id + '"]')[0] || q(inst.el, '.pigeon')[0];
    return n || null;
  }
  function pgWalk(inst, node, to, o) {
    var st = pgSt(node);
    if (st.gone || st.busy) return done('pigeon:walk');
    to = Math.max(st.home - 90, Math.min(st.home + 90, to));
    var from = st.x, dist = Math.abs(to - from);
    if (dist < 4) return done('pigeon:walk');
    st.d = to > from ? 1 : -1; st.busy = true;
    var h = tw(inst, Object.assign({ reducedMs: 1 }, o), Math.max(500, dist * 34), function (p) {
      st.x = lerp(from, to, p);
      pgPlace(node, st, -Math.abs(Math.sin(p * dist / 9 * Math.PI)) * 1.6);
      if (p >= 1) { pgPlace(node, st, 0); }
    }, 'linear', 'pigeon:walk');
    h.finished.then(function () { st.busy = false; });
    return h;
  }
  function pgPeck(inst, node, o) {
    var st = pgSt(node), pk = q(node, '.pg-peck')[0];
    if (!pk || st.gone || st.busy) return done('pigeon:peck');
    st.busy = true;
    var h = tw(inst, Object.assign({ reducedMs: 1 }, o), 900, function (p) {
      var k = Math.max(0, Math.sin(p * Math.PI * 4)) * (p < 1 ? 1 : 0);
      setA(pk, 'transform', k ? 'rotate(' + num(34 * k) + ' 9 -2) translate(' + num(2 * k) + ' ' + num(3 * k) + ')' : '');
      if (!k) pk.removeAttribute('transform');
    }, 'linear', 'pigeon:peck');
    h.finished.then(function () { st.busy = false; });
    return h;
  }
  ACTORS.pigeon = {
    scene: 'outside',
    peck: function (inst, o) { var n = pgFind(inst, o); return n ? pgPeck(inst, n, o) : done('pigeon'); },
    walk: function (inst, o) { var n = pgFind(inst, o); return n ? pgWalk(inst, n, o && o.to != null ? +o.to : pgSt(n).x + 40, o) : done('pigeon'); },
    look: function (inst, o) {
      var n = pgFind(inst, o), pk = n && q(n, '.pg-peck')[0], st = n && pgSt(n);
      if (!pk || st.gone) return done('pigeon:look');
      return tw(inst, Object.assign({ reducedMs: 1 }, o), (o && o.ms) || 1400, function (p) {
        var k = sm(seg(p, 0, 0.2)) - sm(seg(p, 0.75, 1));
        setA(pk, 'transform', k ? 'rotate(' + num(-38 * k) + ' 9 -2)' : '');
        if (!k) pk.removeAttribute('transform');
      }, 'linear', 'pigeon:look');
    },
    /* the e-bike arrives: wings out, up and away (reduced motion: a fade), then it is gone */
    flutter: function (inst, o) {
      var n = pgFind(inst, o);
      if (!n) return done('pigeon:flutter');
      var st = pgSt(n), wing = q(n, '.pg-wing')[0];
      if (st.gone) return done('pigeon:flutter');
      st.busy = true; st.gone = true;
      var rd = reduced(), x0 = st.x, y0 = st.y, dir = st.d;
      if (wing) wing.setAttribute('opacity', rd ? '0' : '1');
      var h = tw(inst, o, rd ? 250 : (o && o.ms) || 1100, function (p) {
        if (rd) { setA(n, 'opacity', num(1 - p)); }
        else {
          var up = sm(p), dx = -150 * up * dir, dy = -130 * up * up - Math.sin(p * 18) * 3;
          if (wing) setA(wing, 'transform', 'scale(1 ' + num(Math.cos(p * 40)) + ')');
          st.x = x0 + dx;
          setA(n, 'transform', 'translate(' + num(st.x) + ' ' + num(y0 + dy) + ')' + (dir < 0 ? ' scale(-1 1)' : '') + ' rotate(' + num(-18 * dir * up) + ')');
          setA(n, 'opacity', num(1 - sm(seg(p, 0.55, 1))));
        }
        if (p >= 1) { setA(n, 'display', 'none'); setA(n, 'opacity', '1'); if (wing) wing.setAttribute('opacity', '0'); st.x = x0; st.busy = false; }
      }, 'linear', 'pigeon:flutter');
      return h;
    },
    return: function (inst, o) {
      var n = pgFind(inst, o);
      if (!n) return done('pigeon:return');
      var st = pgSt(n);
      if (!st.gone) return done('pigeon:return');
      st.gone = false; st.x = st.home; st.d = 1; st.busy = false;
      pgPlace(n, st, 0);
      n.removeAttribute('display');
      return tw(inst, o, 300, function (p) { setA(n, 'opacity', num(p)); if (p >= 1) n.removeAttribute('opacity'); }, 'linear', 'pigeon:return');
    }
  };

  /* ----- the door (outside) ----- */
  function doorK(inst, k) {
    var leaf = q(inst.el, '.door-leaf')[0], gap = q(inst.el, '.door-gap')[0], lit = q(inst.el, '.door-lit')[0];
    if (!leaf) return;
    if (k >= 0.999) { leaf.removeAttribute('transform'); if (gap) setA(gap, 'display', 'none'); if (lit) setA(lit, 'display', 'none'); return; }
    leaf.setAttribute('transform', 'translate(350 0) scale(' + num(k) + ' 1) translate(-350 0)');
    if (gap) gap.removeAttribute('display');
    if (lit) lit.removeAttribute('display');
  }
  ACTORS.door = {
    scene: 'outside',
    open: function (inst, o) {
      return tw(inst, o, (o && o.ms) || 600, function (p) { doorK(inst, lerp(1, 0.16, sm(p))); }, 'linear', 'door:open');
    },
    close: function (inst, o) {
      return tw(inst, o, (o && o.ms) || 500, function (p) { doorK(inst, lerp(0.16, 1, sm(p))); }, 'linear', 'door:close');
    },
    swing: function (inst, o) {
      var hold = (o && o.hold) != null ? o.hold : 900;
      return A.seq([function () { return ACTORS.door.open(inst, o); }, function () { return A.wait(hold, runScope(inst, o), { bg: !!(o && o.bg) }); }, function () { return ACTORS.door.close(inst, o); }], runScope(inst, o), { bg: !!(o && o.bg), label: 'door:swing' });
    }
  };

  /* ----- the background crowd (table) ----- */
  ACTORS.crowd = {
    scene: 'table',
    /* three hands wave */
    wave: function (inst, o) {
      o = o || {};
      var hands = q(inst.el, '.p-hand'), n = Math.min(o.n || 3, hands.length), order = hands.map(function (h, i) { return i; }), pick3 = [], i;
      for (i = 0; i < n; i++) pick3.push(order.splice(Math.floor(inst.rand() * order.length), 1)[0]);
      pick3.forEach(function (k) { hands[k].setAttribute('opacity', '1'); });
      return tw(inst, o, o.ms || 1600, function (p) {
        pick3.forEach(function (k, j) {
          var g = hands[k], sw = Math.sin(p * Math.PI * 6 + j) * 26 * (p < 1 ? 1 : 0), pth = q(g, 'path')[0], m = /M(-?[\d.]+)/.exec((pth && pth.getAttribute('d')) || '');
          var sx = m ? +m[1] : 0;
          setA(g, 'transform', 'rotate(' + num(sw) + ' ' + num(sx) + ' 208)');
          if (p >= 1) { g.setAttribute('opacity', '0'); g.removeAttribute('transform'); }
        });
      }, 'linear', 'crowd:wave');
    },
    /* every head turns (toward the door) and back */
    heads: function (inst, o) {
      o = o || {};
      var busts = q(inst.el, '.p-bust'), xs = busts.map(function (b) { var e = q(b, 'ellipse')[0]; return (e && +e.getAttribute('cx')) || 0; });
      return tw(inst, o, o.ms || 1400, function (p) {
        busts.forEach(function (b, i) {
          var t = clamp01((p * 1.3) - i * 0.06), k = sm(seg(t, 0, 0.3)) - sm(seg(t, 0.65, 1));
          setA(b, 'transform', k ? 'rotate(' + num(-9 * k) + ' ' + xs[i] + ' 220) translate(' + num(-3 * k) + ' 0)' : '');
          if (!k) b.removeAttribute('transform');
        });
      }, 'linear', 'crowd:heads');
    },
    /* the dog's tail wags faster */
    tail: function (inst, o) {
      o = o || {};
      var t = q(inst.el, '.a-tail')[0];
      if (!t) return done('crowd:tail');
      var css = t.classList.contains('amb-on'), ms = o.ms || 2200;
      if (css) {
        t.style.animationDuration = '.11s';
        var h = A.wait(ms, runScope(inst, o), { bg: true, label: 'crowd:tail' });
        h.finished.then(function () { t.style.animationDuration = ''; });
        return h;
      }
      return tw(inst, o, ms, function (p) { setA(t, 'transform', p < 1 ? 'rotate(' + num(Math.sin(p * ms / 55) * 24) + ' 621 205)' : ''); if (p >= 1) t.removeAttribute('transform'); }, 'linear', 'crowd:tail');
    },
    /* Craig really gets going, chatting to the old lady */
    craig: function (inst, o) {
      o = o || {};
      var t = q(inst.el, '.a-craig')[0];
      if (!t) return done('crowd:craig');
      var css = t.classList.contains('amb-on'), ms = o.ms || 2400, x = 392 - 14;
      if (css) {
        t.style.animationDuration = '.7s';
        var h = A.wait(ms, runScope(inst, o), { bg: true, label: 'crowd:craig' });
        h.finished.then(function () { t.style.animationDuration = ''; });
        return h;
      }
      return tw(inst, o, ms, function (p) { setA(t, 'transform', p < 1 ? 'rotate(' + num(Math.sin(p * ms / 130) * 26) + ' ' + x + ' 208)' : ''); if (p >= 1) t.removeAttribute('transform'); }, 'linear', 'crowd:craig');
    }
  };

  /* ----- the hotel's pensioners ----- */
  ACTORS.pensioners = {
    scene: 'hotel',
    enter: function (inst, o) {
      var g = q(inst.el, '.pens')[0], inn = q(inst.el, '.pens-in')[0];
      if (!g || !inn) return done('pensioners:enter');
      var pens = q(g, '.pen'), base = pens.map(function (p) { var m = /translate\(([-\d.]+) ([-\d.]+)\) scale\(([-\d.]+)\)/.exec(p.getAttribute('transform') || ''); return m ? { x: +m[1], y: +m[2], k: +m[3] } : { x: 0, y: 0, k: 1 }; });
      g.removeAttribute('display'); g.setAttribute('opacity', '1');
      var rd = reduced();
      return tw(inst, o, rd ? 250 : (o && o.ms) || 2400, function (p) {
        if (rd) { g.setAttribute('opacity', String(num(p))); return; }
        var k = 1 - Math.pow(1 - p, 2.2);
        inn.setAttribute('transform', 'translate(' + num(-760 * (1 - k)) + ' 0)');
        pens.forEach(function (pe, i) {
          var b = base[i], bob = p < 1 ? -Math.abs(Math.sin(p * 17 + i * 0.7)) * 3 * (1 - p) : 0;
          pe.setAttribute('transform', 'translate(' + num(b.x) + ' ' + num(b.y + bob) + ') scale(' + b.k + ')');
        });
        if (p >= 1) inn.removeAttribute('transform');
      }, 'linear', 'pensioners:enter');
    },
    wave: function (inst, o) {
      var pens = q(inst.el, '.pen'), i = o && o.who != null ? +o.who : 16, pe = pens[i] || pens[pens.length - 1];
      if (!pe) return done('pensioners:wave');
      var arm = q(pe, '.pen-arm')[0], path = arm && q(arm, 'path')[0];
      if (!path) return done('pensioners:wave');
      path.setAttribute('opacity', '1');
      return tw(inst, o, (o && o.ms) || 1500, function (p) {
        setA(arm, 'transform', 'rotate(' + num(Math.sin(p * Math.PI * 6) * 24 * (p < 1 ? 1 : 0) - 18) + ' -9 -36)');
        if (p >= 1) { path.setAttribute('opacity', '0'); arm.removeAttribute('transform'); }
      }, 'linear', 'pensioners:wave');
    },
    leave: function (inst, o) {
      var g = q(inst.el, '.pens')[0], inn = q(inst.el, '.pens-in')[0];
      if (!g || !inn) return done('pensioners:leave');
      return tw(inst, o, reduced() ? 250 : (o && o.ms) || 1800, function (p) {
        if (reduced()) g.setAttribute('opacity', String(num(1 - p)));
        else inn.setAttribute('transform', 'translate(' + num(760 * p * p) + ' 0)');
        if (p >= 1) { g.setAttribute('display', 'none'); g.setAttribute('opacity', '0'); inn.removeAttribute('transform'); }
      }, 'linear', 'pensioners:leave');
    }
  };

  /* ----- the microwave (kitchen4am) ----- */
  ACTORS.microwave = {
    scene: 'kitchen4am',
    ping: function (inst, o) {
      o = o || {};
      var digits = q(inst.el, '.mw-digits')[0], glow = q(inst.el, '.mw-glow')[0], n = o.n || 3;
      var hs = [];
      if (glow) hs.push(A.tween(glow, [{ opacity: 0.45 }, { opacity: 0.95, offset: 0.2 }, { opacity: 0.45 }], { ms: o.ms || 1500, ease: 'out', scope: runScope(inst, o), bg: !!o.bg, label: 'mw:glow' }));
      hs.push(tw(inst, o, o.ms || 1500, function (p) {
        setA(digits, 'opacity', p >= 1 ? '1' : (Math.floor(p * n * 2) % 2 ? '1' : '0'));
      }, 'linear', 'mw:digits'));
      return A.par(hs, runScope(inst, o), { bg: !!o.bg, label: 'microwave:ping' });
    }
  };

  /* ---------- instances ---------- */
  function listFor(inst) {
    var d = inst.def, a = d && d.ambient;
    try { return typeof a === 'function' ? a(S.state) : (a || []); } catch (e) { warn('ambient list', e); return []; }
  }
  function rootOf(inst, spec) {
    var r = spec.root || 'layer';
    if (r === 'items') { var t = byId('table-front'); return t && !t.hidden ? t : null; }
    if (r === 'cast') return byId('cast');
    return inst.el;
  }

  /* plan(): which nodes each item animates, within the budget (priority order, partial items allowed). */
  function plan(inst) {
    var cap = budget(), used = 0, rd = reduced(), items = [];
    listFor(inst).forEach(function (spec) {
      var it = { id: spec.id, spec: spec, nodes: [], count: 0, shown: [], hid: [], overlay: null, scope: null, kept: false };
      var root = rootOf(inst, spec);
      if (!root) return;
      var vestOff = rd && spec.vest;
      if (spec.css) {
        var all = q(root, spec.css).filter(function (n) { try { return !spec.when || spec.when(S.state, n); } catch (e) { return false; } });
        it.nodes = vestOff ? [] : all.slice(0, Math.max(0, cap - used));
        it.count = it.nodes.length;
      } else if (spec.add) {
        if (!vestOff && used + 1 <= cap) { it.nodes = [root]; it.count = 1; }
      } else if (spec.sched) {
        var ok = true;
        try { ok = !spec.when || spec.when(S.state); } catch (e) { ok = false; }
        if (!vestOff && ok && used + 1 <= cap) {
          it.count = 1;
          if (spec.sel) it.nodes = q(root, spec.sel);
        }
      } else if (spec.kind === 'rain') {
        if (!vestOff && used + (spec.cost || 3) <= cap) it.count = spec.cost || 3;
      }
      var active = it.count > 0;
      it.kept = !!spec.keep;
      it.visible = active || (spec.keep && !!(spec.show));
      it.root = root;
      if (active || spec.keep) items.push(it);
      used += it.count;
    });
    inst.used = used;
    return items;
  }

  function on(inst, it) {
    var spec = it.spec;
    it.nodes.forEach(function (n) {
      n.classList.add('amb-on');
      if (spec.add) spec.add.split(' ').forEach(function (c) { n.classList.add(c); });
    });
    if (it.visible && spec.show) q(it.root, spec.show).forEach(function (n) { if (n.getAttribute('display') === 'none') { n.removeAttribute('display'); it.shown.push(n); } });
    if (it.count > 0 && spec.hide) q(it.root, spec.hide).forEach(function (n) { if (n.getAttribute('display') !== 'none') { n.setAttribute('display', 'none'); it.hid.push(n); } });
    if (it.count > 0) {
      it.scope = inst.scope.child('item:' + it.id);
      if (spec.sched && SCHED[spec.sched]) { try { SCHED[spec.sched](inst, it); } catch (e) { warn('sched ' + spec.sched, e); } }
      if (spec.kind === 'rain') buildRain(inst, it);
    }
  }
  function off(inst, it) {
    var spec = it.spec;
    if (it.scope) { it.scope.cancel(); it.scope = null; }
    it.nodes.forEach(function (n) {
      n.classList.remove('amb-on');
      if (spec.add) spec.add.split(' ').forEach(function (c) { n.classList.remove(c); });
      if (n.style) { n.style.animationDuration = ''; }
    });
    it.shown.forEach(function (n) { n.setAttribute('display', 'none'); });
    it.hid.forEach(function (n) { n.removeAttribute('display'); });
    it.shown = []; it.hid = [];
    if (it.overlay) { if (it.overlay.remove) it.overlay.remove(); it.overlay = null; }
  }

  function buildRain(inst, it) {
    var host = byId('fx');
    if (!host) return;
    var d = document.createElement('div');
    d.className = 'amb-rain';
    d.innerHTML = '<i class="r1"></i><i class="r2"></i><i class="r3"></i>';
    host.appendChild(d);
    it.overlay = d;
    it.nodes = q(d, 'i');
    inst.scope.adopt(d);
  }

  /* CSS animations are paused / resumed through the Web Animations API (the manual test clock steps them itself: the core skips
     animations marked __held, and a resume under the manual clock stays frozen until the next advance). */
  function freezeNode(n, p) {
    try {
      var as = n.getAnimations ? n.getAnimations() : [];
      as.forEach(function (a) {
        if (a.__spooms) return;
        if (p) { a.pause(); a.__held = true; } else { a.__held = false; if (!A.clock.isManual) a.play(); }
      });
    } catch (e) { /* ignore */ }
  }
  function freeze(inst, p) {
    inst.items.forEach(function (it) { it.nodes.forEach(function (n) { freezeNode(n, p); }); });
  }

  function wantRun(inst) {
    if (!inst.alive || inst.held || A.hidden || A.motion === 'off') return false;
    if (inst.title) return titleOpen();
    return holdN === 0 && !mgOpen() && !titleOpen();
  }
  function evaluate(inst) {
    if (!inst.alive) return;
    if (inst.title && !titleOpen()) { stopInst(inst); return; }
    var want = wantRun(inst);
    if (want && !inst.on) {
      inst.on = true; inst.paused = false;
      inst.items = plan(inst);
      inst.items.forEach(function (it) { on(inst, it); });
    } else if (inst.on && want === inst.paused) {
      inst.paused = !want;
      freeze(inst, inst.paused);
    }
  }
  function rebuild(inst) {
    if (!inst.alive || !inst.on) return;
    var was = inst.paused;
    inst.items.forEach(function (it) { off(inst, it); });
    inst.items = plan(inst);
    inst.items.forEach(function (it) { on(inst, it); });
    if (was) freeze(inst, true);
  }
  function refreshAll() { insts.slice().forEach(evaluate); }

  function stopInst(inst) {
    if (!inst.alive) return;
    inst.alive = false;
    (inst.items || []).forEach(function (it) { off(inst, it); });
    inst.items = [];
    inst.scope.cancel();
    rm(insts, inst);
  }

  /* start(layerEl, def, { name, title, paused }) -> instance. Does nothing (null) when motion is 'off'. */
  function start(el, def, o) {
    o = o || {};
    if (!el || !def || A.motion === 'off') return null;
    var have = insts.filter(function (i) { return i.el === el; })[0];
    if (have) { evaluate(have); return have; }
    if (o.title) insts.filter(function (i) { return i.title; }).forEach(stopInst);
    var name = o.name || (el.getAttribute && el.getAttribute('data-scene')) || '';
    var inst = {
      name: name, el: el, def: def, title: !!o.title, alive: true, on: false, paused: true, held: !!o.paused, items: [], used: 0,
      scope: A.scope('ambient:' + name), rand: A.rand('ambient:' + name), st: {}
    };
    insts.push(inst);
    evaluate(inst);
    if (inst.title) refreshAll();                  // the screen over the scene pauses it
    sampleFrames();
    return inst;
  }
  function stop(x) {
    if (x && x.scope) { stopInst(x); return; }
    insts.slice().forEach(function (i) { if (x ? i.el === x : !i.title) stopInst(i); });
  }
  function stopAll() { insts.slice().forEach(stopInst); }

  /* The stage's hook: the scene `layer` is now the current one. Everything else stops; it starts (if new). */
  function sync(layer, name) {
    insts.slice().forEach(function (i) { if (!i.title && i.el !== layer) stopInst(i); });
    if (layer && S.scenes && S.scenes[name]) {
      var inst = start(layer, S.scenes[name], { name: name });
      if (inst) { inst.held = false; evaluate(inst); }
    }
  }
  function hold(b) {
    holdN = Math.max(0, holdN + (b ? 1 : -1));
    refreshAll();
  }

  /* ---------- the actor API and the step ---------- */
  function instFor(sceneName) {
    return insts.filter(function (i) { return i.name === sceneName && i.alive && !i.title; })[0] || insts.filter(function (i) { return i.name === sceneName && i.alive; })[0] || null;
  }
  var NAMES = { dave: 'dave', pigeon: 'pigeon', crowd: 'crowd', pensioners: 'pensioners', microwave: 'microwave', door: 'door' };
  function actor(name) {
    var def = ACTORS[name];
    var api = {
      name: name,
      present: function () { return !!(def && instFor(def.scene)); },
      actions: function () { return def ? Object.keys(def).filter(function (k) { return typeof def[k] === 'function'; }) : []; },
      do: function (action, o) {
        try {
          if (!def || typeof def[action] !== 'function' || action === 'scene') return done('ambient:' + name);
          var inst = instFor(def.scene);
          if (!inst) return done('ambient:' + name + ':absent');
          var h = def[action](inst, o || {});
          return h && h.finished ? h : done('ambient:' + name);
        } catch (e) { warn(name + '.' + action, e); return done('ambient:' + name); }
      }
    };
    return api;
  }

  A.steps.define('ambient', function (st, ctx) {
    return actor(st.actor).do(st.action, Object.assign({}, st, { scope: ctx.scope, bg: !!ctx.bg }));
  }, {
    when: 'with',
    check: function (st, report) {
      if (!st.actor || !NAMES[st.actor]) report('ambient step needs an actor: ' + Object.keys(NAMES).join(' | '));
      else if (!st.action || typeof ACTORS[st.actor][st.action] !== 'function' || st.action === 'scene') report('unknown ' + st.actor + ' action "' + st.action + '"');
    }
  });

  /* ---------- covered / hidden: pause and resume ---------- */
  A.onVisibility(function () { refreshAll(); });
  try {
    if (HAS_DOC && typeof MutationObserver !== 'undefined') {
      var mo = new MutationObserver(function () { refreshAll(); });
      ['mg', 'title'].forEach(function (id) { var n = byId(id); if (n) mo.observe(n, { attributes: true, attributeFilter: ['hidden'] }); });
    }
  } catch (e) { /* ignore */ }

  /* ---------- state, for tests and the perf overlay ---------- */
  function info(inst) {
    return {
      name: inst.name, title: inst.title, on: inst.on, paused: inst.paused, running: inst.on && !inst.paused, count: inst.on ? inst.items.reduce(function (s, it) { return s + it.count; }, 0) : 0,
      items: inst.items.map(function (it) { return { id: it.id, count: it.count }; })
    };
  }
  function state() { return insts.map(info); }
  function count(name) {
    return insts.filter(function (i) { return !name || i.name === name; }).reduce(function (s, i) { return s + info(i).count; }, 0);
  }

  S.ambient = {
    start: start, stop: stop, stopAll: stopAll, sync: sync, hold: hold, refresh: function () { insts.slice().forEach(rebuild); refreshAll(); },
    actor: actor, actors: Object.keys(NAMES), budget: budget, state: state, count: count, instances: function () { return insts.slice(); },
    setBudget: function (n) { budgetFix = n == null ? null : n; insts.slice().forEach(rebuild); },
    setLowEnd: function (b) { lowEnd = !!b; insts.slice().forEach(rebuild); },
    isLowEnd: function () { return lowEnd; }
  };
})(window.Spooms);
