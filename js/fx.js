/* S.fx: the particle / flying-thing library (ANIMATION_PLAN.md 9, Phase 5). Loads after js/stage.js.
   Everything here is a temporary DOM node in #fx (or #fx-back), adopted into a scope (so it is removed when the line / clip / run
   ends or is cancelled), positioned from stage space (S.stage marks, S.rig.anchor, DOM rects with the camera undone) and animated
   through S.anim (skippable, manual-clock testable). Each emitter spawns at most CAP (16) nodes. Reduced motion: nothing flies,
   things fade in place (the plan's "arcs become fades at the target").

   Every emitter but burst / trail / spit / tears also takes `host` (an element, e.g. #mg): nodes go into it instead of #fx and DOM / { sx, sy }
   positions are pixels relative to it (the mini-games).

   `at` / `from` / `to` accept: a DOM element, { x, y } in stage space (800x450), { sx, sy } in stage pixels, 'bin' | 'bin.mouth' |
   'bin.top', 'who.part' (geeza.head, pike.mouth, plonka.earL, waiter.crate ...), a character name, or a scene mark name.

   burst({ at, text, color })                      comic burst (CRASH! / CRUNCH!), scales in, fades out
   arcs({ from, to, n, stagger, ms, spin, item, slowLast, jitter, onLand }) -> handle with .impact (promise, first landing), .plan
   arc(o)                                          arcs with n = 1
   particles({ at, kind, n, color })               glass | sachet | bauble | needle | star | sparkle | crumb
   trail(el, { n, delays, opacity, keyframes, ms, ease })   -> { ghosts, handle, clear() }
   drip / steam / spit / tears / sparkle / stink / question / exclaim
   propFly(rig, propName, { how, to })             a held prop leaving the hand (drop / throw / pass:<who>)
   bind(scope)                                     the same API with `scope` pre-filled (what clips use as ctx.fx)
   and the `fx` step: { do: 'fx', kind: 'burst' | 'arcs' | 'particles' | ..., at, ... } */
window.Spooms = window.Spooms || {};
(function (S) {
  'use strict';

  var A = S.anim, CAP = 16;
  var ORDER = ['geeza', 'pike', 'plonka'];
  var BOTTLE_COLORS = ['#2e7d32', '#6d4c1f', '#1b5e20', '#8d6e63', '#2e7d32', '#bfa14a'];
  var BAUBLES = ['#e53935', '#1e88e5', '#fdd835', '#8e24aa', '#e53935', '#43a047', '#fdd835', '#1e88e5'];
  var BURST_STAR = '<polygon points="100,4 118,36 156,10 146,48 196,46 156,70 188,104 136,88 128,118 100,92 72,118 64,88 12,104 44,70 4,46 54,48 44,10 82,36" stroke="#2b1a12" stroke-width="4" stroke-linejoin="round"/>';

  /* ---------- small helpers ---------- */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function num(v) { return Math.round(v * 100) / 100; }
  function full() { return A.motion === 'full'; }
  function mk(tag, cls, html) {
    var d = document.createElement(tag);
    if (cls) d.className = cls;
    if (html != null) d.innerHTML = html;
    return d;
  }
  function layer(back, host) { return host || document.getElementById(back ? 'fx-back' : 'fx'); }
  function scopeOf(o) {
    if (o && o.scope) return o.scope;
    return S.engine && S.engine.scope ? S.engine.scope('fx') : A.scope('fx');
  }
  function gone(node, h) { h.finished.then(function (r) { if (!r || !r.cancelled) node.remove(); }); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- stage-pixel positions ---------- */
  function binPoint(part) {
    var el = document.getElementById('bin');
    if (!el || el.hidden) return null;
    var r = S.stage.rectOf(el);
    if (!(r.width > 0)) return null;
    var y = part === 'mouth' ? r.top + r.height * 0.2 : part === 'top' ? r.top : r.top + r.height * 0.55;
    return { x: r.left + r.width * 0.5, y: y };
  }
  /* px(at) -> { x, y } in stage pixels (the frame #fx lives in; the camera is undone). */
  function px(at, host) {
    var z = S.stage.size();
    if (at == null) return host ? { x: (host.clientWidth || z.w) / 2, y: (host.clientHeight || z.h) * 0.38 } : { x: z.w / 2, y: z.h * 0.38 };
    if (typeof at === 'object') {
      if (at.getBoundingClientRect && host) {                // a mini-game overlay: pixels relative to the host element
        var a = at.getBoundingClientRect(), b = host.getBoundingClientRect();
        return { x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2 };
      }
      if (at.getBoundingClientRect) { var r = S.stage.rectOf(at); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
      if (at.sx != null) return { x: +at.sx, y: +at.sy };
      if (at.x != null) return S.stage.toPx(at);
      return { x: z.w / 2, y: z.h * 0.38 };
    }
    var m = /^(\w+)\.(\w+)$/.exec(String(at)), who = m ? m[1] : String(at), part = m ? m[2] : null, p = null;
    if (who === 'bin') p = binPoint(part);
    if (!p && (ORDER.indexOf(who) >= 0 || who === 'waiter') && S.rig && S.rig.anchor) {
      var a = S.rig.anchor(who, part || 'chest');
      if (a) p = S.stage.toPx(a);
    }
    if (!p) { var mk2 = S.stage.markOf(who); if (mk2) p = S.stage.toPx(mk2); }
    return p || { x: z.w / 2, y: z.h * 0.38 };
  }

  /* ---------- flying nodes ---------- */
  /* One node on a three-key arc: out, up to the peak, down and fade. rise / fall are the extra px above / below the straight line. */
  function fly(o) {
    var sc = o.scope, d = mk('div', 'debris ' + (o.cls || ''), o.html), x = o.x, y = o.y, dx = o.dx, dy = o.dy;
    d.style.left = num(x) + 'px';
    d.style.top = num(y) + 'px';
    layer(o.back, o.host).appendChild(d);
    sc.adopt(d);
    var kf, ms = o.ms, delay = o.delay || 0;
    if (!full()) {
      d.style.left = num(x + dx * 0.15) + 'px';
      d.style.top = num(y + dy * 0.15) + 'px';
      kf = [{ transform: 'translate(-50%,-50%)', opacity: 0 }, { transform: 'translate(-50%,-50%)', opacity: 0.9, offset: 0.3 }, { transform: 'translate(-50%,-50%)', opacity: 0 }];
      ms = Math.min(ms, 500);
    } else {
      var rise = o.rise != null ? o.rise : 90, fall = o.fall != null ? o.fall : 140, sp = o.spin || 0;
      kf = [
        { transform: 'translate(-50%,-50%) translate(0,0) rotate(0deg)', opacity: 1 },
        { transform: 'translate(-50%,-50%) translate(' + num(dx * 0.55) + 'px,' + num(dy - rise) + 'px) rotate(' + num(sp * 0.6) + 'deg)', opacity: 1, offset: 0.45 },
        { transform: 'translate(-50%,-50%) translate(' + num(dx) + 'px,' + num(dy + fall) + 'px) rotate(' + num(sp) + 'deg)', opacity: o.keep ? 1 : 0 }
      ];
    }
    var h = A.tween(d, kf, { ms: ms, delay: delay, ease: o.ease || 'cubic-bezier(.2,.6,.6,1)', fill: 'forwards', scope: sc, bg: true, label: o.label || 'fx' });
    gone(d, h);
    return h;
  }
  function group(hs, sc, label) {
    var g = A.par(hs, sc, { bg: true, label: label });
    return g;
  }

  /* ---------- arc items ---------- */
  function bottleSvg(c) {
    return '<svg viewBox="0 0 14 34" width="14" height="34"><rect x="4" y="0" width="6" height="9" rx="1.5" fill="' + c + '"/>' +
      '<path d="M4 9 Q1 12 1 16 L1 32 Q1 34 3 34 L11 34 Q13 34 13 32 L13 16 Q13 12 10 9 Z" fill="' + c + '" stroke="#102010" stroke-width="1"/>' +
      '<rect x="3" y="18" width="8" height="8" fill="#f3e6c0" opacity=".85"/><rect x="2.5" y="12" width="2" height="18" fill="#fff" opacity=".3"/></svg>';
  }
  var ITEMS = {
    bottle: function (i) { return bottleSvg(BOTTLE_COLORS[i % BOTTLE_COLORS.length]); },
    bauble: function (i) { return '<span class="bauble" style="background:' + BAUBLES[i % BAUBLES.length] + '"></span>'; },
    toast: function () {
      return '<svg viewBox="0 0 30 30" width="26" height="26"><path d="M4 12 Q2 4 10 4 L20 4 Q28 4 26 12 L26 26 L4 26 Z" fill="#d9a441" stroke="#2b1a12" stroke-width="2"/><path d="M8 10 H22 V22 H8 Z" fill="#f2cf85"/></svg>';
    },
    cube: function () { return '<svg viewBox="0 0 10 10" width="9" height="9"><rect x="1" y="1" width="8" height="8" rx="2" fill="#fff" stroke="#9fd3c0" stroke-width="1" opacity=".9"/></svg>'; },
    sachet: function (i) { return '<svg viewBox="0 0 12 16" width="12" height="16"><rect x="1" y="1" width="10" height="14" rx="1.5" fill="' + (['#d32f2f', '#fff6d0', '#5d3415'][i % 3]) + '" stroke="#2b1a12" stroke-width="1.2"/></svg>'; },
    fruitshoot: function (i) {
      var c = ['#ff8a00', '#e53935', '#8e24aa', '#43a047'][i % 4];
      return '<svg viewBox="0 0 12 26" width="12" height="26"><rect x="3" y="0" width="6" height="5" fill="#eee" stroke="#2b1a12" stroke-width="1"/><rect x="1" y="5" width="10" height="20" rx="2" fill="' + c + '" stroke="#2b1a12" stroke-width="1.2"/></svg>';
    }
  };

  var API_LAST = {};
  /* ---------- arcs ---------- */
  /* arcs({ from, to, n, stagger, ms, spin: [mid, end], item: name | fn(i) -> html, slowLast, jitter, peak, onLand(i, {x,y}), scope, rand, bg })
     The handle finishes when the last item has landed; handle.impact resolves at the first landing (and when the handle ends any
     other way). handle.plan lists the per-item numbers (deterministic for a seeded generator). */
  function arcs(o) {
    o = o || {};
    var sc = scopeOf(o), rand = o.rand || A.rand, from = px(o.from, o.host), to = px(o.to, o.host), n = clamp(Math.round(o.n || 1), 1, CAP);
    var spin = o.spin || [200, 430], stag = o.stagger != null ? o.stagger : 75, ms = o.ms || 540, jit = o.jitter != null ? o.jitter : 14;
    var make = typeof o.item === 'function' ? o.item : (ITEMS[o.item] || ITEMS.bottle), reduced = !full();
    var tweens = [], plan = [], first = Infinity, lay = layer(o.back, o.host);
    if (reduced) n = Math.min(n, 1);
    for (var i = 0; i < n; i++) {
      var dx = to.x - from.x + (rand() * jit - jit / 2), dy = to.y - from.y, peak = -(o.peak != null ? o.peak : 70) - rand() * (o.peakVar != null ? o.peakVar : 50);
      var slow = !!o.slowLast && i === n - 1, dur = slow ? ms * 2.4 : ms, delay = i * stag;
      var pl = { i: i, dx: num(dx), dy: num(dy), peak: num(peak), delay: delay, ms: dur, spinMid: spin[0] + i * 30, spinEnd: spin[1] + i * 40, slow: slow };
      plan.push(pl);
      var d = mk('div', 'fx-item', make(i, o));
      d.style.left = num(from.x) + 'px';
      d.style.top = num(from.y) + 'px';
      lay.appendChild(d);
      sc.adopt(d);
      var kf;
      if (reduced) {
        d.style.left = num(to.x) + 'px';
        d.style.top = num(to.y) + 'px';
        pl.ms = dur = 400; pl.delay = delay = 0;
        kf = [{ transform: 'translate(-50%,-50%)', opacity: 0 }, { transform: 'translate(-50%,-50%)', opacity: 1, offset: 0.4 }, { transform: 'translate(-50%,-50%)', opacity: 0 }];
      } else {
        kf = [
          { transform: 'translate(-50%,-50%) translate(0,0) rotate(0deg)' },
          { transform: 'translate(-50%,-50%) translate(' + num(dx * 0.5) + 'px,' + num(Math.min(0, dy * 0.5) + peak) + 'px) rotate(' + pl.spinMid + 'deg)' },
          { transform: 'translate(-50%,-50%) translate(' + num(dx) + 'px,' + num(dy) + 'px) rotate(' + pl.spinEnd + 'deg)' }
        ];
      }
      first = Math.min(first, delay + (reduced ? 200 : dur));
      var h = A.tween(d, kf, { ms: dur, delay: delay, ease: reduced ? 'linear' : 'linear', fill: 'forwards', scope: sc, bg: !!o.bg, label: 'arc' + i });
      gone(d, h);
      tweens.push(h);
      if (o.onLand) (function (k, pt) { A.after(delay + (reduced ? 200 : dur), function (kind) { if (kind) o.onLand(k, pt); }, sc, { bg: true, label: 'arc-land' + k }); })(i, { x: from.x + dx, y: from.y + dy });
    }
    var g = A.par(tweens, sc, { bg: !!o.bg, label: o.label || 'arcs' });
    var resolveImpact, impacted = false;
    g.impact = new Promise(function (res) { resolveImpact = res; });
    function fire() { if (!impacted) { impacted = true; resolveImpact(); } }
    g.plan = plan;
    API_LAST.arcs = plan;
    (API_LAST.log = API_LAST.log || []).push(plan);
    if (API_LAST.log.length > 40) API_LAST.log.shift();
    g.firstLand = first;
    A.after(first, function (kind) { if (kind) fire(); }, sc, { bg: true, label: 'arc-impact' });
    if (g.done) fire(); else g._on.push(fire);
    return g;
  }
  function arc(o) { return arcs(Object.assign({}, o, { n: 1 })); }

  /* ---------- particles ---------- */
  function shard(i, rand) {
    var c = ['rgba(210,255,225,.95)', 'rgba(150,215,175,.95)', '#fff'][i % 3], w = 6 + rand() * 6, h = 7 + rand() * 7;
    return '<svg viewBox="0 0 12 14" width="' + num(w) + '" height="' + num(h) + '"><path d="M1 13 L6 0 L11 9 Z" fill="' + c + '" stroke="#5a9a7a" stroke-width="1"/></svg>';
  }
  var KINDS = {
    glass: { n: 14,
      html: function (i, o, rand) { return shard(i, rand); },
      move: function (i, n, rand) { return { dx: (rand() - 0.5) * 200, dy: -(10 + rand() * 40), ms: 600 + rand() * 300, delay: i * 8, spin: (rand() - 0.5) * 900, rise: 40 + rand() * 40, fall: 90 }; } },
    sachet: { n: 8,
      html: function (i) { return ITEMS.sachet(i); },
      move: function (i, n, rand) { return { dx: (rand() - 0.5) * 160, dy: -(10 + rand() * 30), ms: 700 + rand() * 200, delay: i * 30, spin: (rand() - 0.5) * 600, rise: 50, fall: 100 }; } },
    bauble: { n: 8,
      html: function (i, o) { return '<span class="bauble" style="background:' + (o.color || BAUBLES[i % BAUBLES.length]) + '"></span>'; },
      move: function (i, n, rand) { var ang = (i / n) * Math.PI * 2; return { dx: Math.cos(ang) * (90 + rand() * 80), dy: Math.sin(ang) * 60, ms: 900 + rand() * 300, delay: i * 20, spin: 360 }; } },
    needle: { n: 8,
      html: function () { return '<span class="needle"></span>'; },
      move: function (i, n, rand) { return { dx: (rand() - 0.5) * 260, dy: (rand() - 0.7) * 120, ms: 800, delay: i * 15, spin: 540 }; } },
    star: { n: 1,
      html: function () { return '<span class="star">⭐</span>'; },
      move: function () { return { dx: 160, dy: -80, ms: 1300, delay: 60, spin: 720 }; } },
    sparkle: { n: 6,
      html: function (i, o) { return '<span class="fx-sparkle" style="color:' + (o.color || '#fff3a0') + '">✦</span>'; },
      move: function (i, n, rand) { return { dx: (rand() - 0.5) * 70, dy: -(10 + rand() * 30), ms: 800, delay: i * 90, spin: (rand() - 0.5) * 120, rise: 14, fall: -6 }; } },
    crumb: { n: 8,
      html: function (i, o, rand) { return '<span class="fx-crumb" style="background:' + (o.color || '#d9a441') + '"></span>'; },
      move: function (i, n, rand) { return { dx: (rand() - 0.5) * 120, dy: -(5 + rand() * 20), ms: 600, delay: i * 20, spin: 300, rise: 30, fall: 60 }; } }
  };
  /* particles({ at, kind, n, color, back, scope, rand, dx, dy }): n <= 16 nodes flying out of `at` on three-key arcs. */
  function particles(o) {
    o = o || {};
    var sc = scopeOf(o), K = KINDS[o.kind] || KINDS.glass, rand = o.rand || A.rand, at = px(o.at, o.host);
    var n = clamp(Math.round(o.n != null ? o.n : K.n), 1, CAP);
    if (!full()) n = Math.min(n, 4);
    var hs = [];
    for (var i = 0; i < n; i++) {
      var html = K.html(i, o, rand), mv = K.move(i, n, rand);
      var y = o.kind === 'star' && o.y != null ? o.y : at.y;
      hs.push(fly({ scope: sc, back: o.back, host: o.host, html: html, x: at.x + (o.dx || 0), y: y + (o.dy || 0), dx: mv.dx, dy: mv.dy, ms: mv.ms, delay: mv.delay, spin: mv.spin, rise: mv.rise, fall: mv.fall, label: 'particle:' + (o.kind || 'glass') }));
    }
    return group(hs, sc, 'particles:' + (o.kind || 'glass'));
  }

  /* ---------- burst ---------- */
  /* burst({ at, text, color, ms, above, w, lift }): the comic starburst. Placed at `at` but kept inside the stage; `above: true` sits it
     (smaller) over the anchor, e.g. a head, with `lift` px between the anchor and its centre (default: clear of a head). */
  function burst(o) {
    o = o || {};
    var sc = scopeOf(o), z = S.stage.size(), b = mk('div', 'burst'), at = o.at != null ? px(o.at) : null;
    b.innerHTML = '<svg viewBox="0 0 200 120" fill="' + esc(o.color || '#ffd23f') + '">' + BURST_STAR + '</svg><span>' + esc(o.text || 'CRASH!') + '</span>';
    if (at && o.above) {
      /* above: sits over the anchor (a head), its lower edge just over the top of it, small, and always inside the stage. */
      var portraitA = z.w < 560 || z.h > z.w * 1.1;
      var aw = o.w || (portraitA ? Math.max(88, z.w * 0.23) : Math.min(200, z.w * 0.26)), ah = aw * 0.6;
      b.style.width = num(aw) + 'px';
      b.style.left = num(clamp(at.x, aw / 2 + 2, z.w - aw / 2 - 2)) + 'px';
      b.style.top = num(clamp(at.y - (o.lift != null ? o.lift : ah * 0.5 + z.h * 0.1), ah / 2 + 4, z.h - ah / 2 - 4)) + 'px';
    } else if (at) {
      /* Portrait phones: a smaller burst tucked up and to the left of the target (the bin sits at the right edge), so it reads
         beside the cast instead of covering Plonka's legs and the table. Wider stages keep the original size and spot. */
      var portrait = z.w < 560 || z.h > z.w * 1.1;
      var bw = portrait ? Math.max(110, z.w * 0.3) : Math.min(300, z.w * 0.46);
      b.style.width = num(bw) + 'px';
      var cx = portrait ? at.x - bw * 0.3 : at.x, cy = o.dy != null ? at.y + o.dy : portrait ? at.y - bw * 0.42 : at.y - 30;
      b.style.left = num(clamp(cx, bw / 2, z.w - bw / 2)) + 'px';
      b.style.top = num(clamp(cy, 60, z.h - 40)) + 'px';
    }
    layer(o.back).appendChild(b);
    sc.adopt(b);
    var h = A.after(o.ms || 1300, function () { b.remove(); }, sc, { bg: true, label: 'burst' });
    return h;
  }

  /* ---------- trail ---------- */
  /* trail(el, { n, delays, opacity, keyframes, ms, ease, delay, scope }) -> { ghosts, handle, clear() }. Faded copies of `el` (an svg or a
     wrapper) tweened with the SAME keyframes as the real thing, a little later each. No ids in the clones. */
  function trail(el, o) {
    o = o || {};
    var sc = scopeOf(o), out = { ghosts: [], handle: A.done('trail'), clear: function () {} };
    if (!el || !full()) return out;
    var n = clamp(o.n || 3, 1, CAP), delays = o.delays || [70, 140, 210], ops = o.opacity || [0.32, 0.24, 0.16], r = S.stage.rectOf(el), hs = [];
    var html = (el.outerHTML || '').replace(/\sid="[^"]*"/g, '');
    for (var i = 0; i < n; i++) {
      var g = mk('div', 'ghost');
      g.style.left = num(r.left) + 'px'; g.style.top = num(r.top) + 'px';
      g.style.width = num(r.width) + 'px'; g.style.height = num(r.height) + 'px';
      g.style.opacity = String(ops[i] != null ? ops[i] : 0.1);
      g.innerHTML = html;
      layer(o.back).appendChild(g);
      sc.adopt(g);
      var inner = g.firstElementChild || g.firstChild;
      if (inner && inner.style) inner.style.transformOrigin = o.origin || '50% 50%';
      if (o.keyframes && inner) hs.push(A.tween(inner, o.keyframes, { ms: o.ms || 1000, delay: (o.delay || 0) + (delays[i] != null ? delays[i] : 70 * (i + 1)), ease: o.ease || 'linear', fill: 'forwards', scope: sc, bg: true, label: 'ghost' + i }));
      out.ghosts.push(g);
    }
    out.handle = group(hs, sc, 'trail');
    out.clear = function () { out.ghosts.forEach(function (g) { g.remove(); }); out.ghosts = []; if (!out.handle.done) out.handle.cancel(); };
    return out;
  }

  /* ---------- small emitters ---------- */
  function spot(o, cls, html, kf, ms, extra) {
    var sc = scopeOf(o), at = px(o.at, o.host), d = mk('div', cls, html);
    d.style.left = num(at.x + (extra && extra.ox || 0)) + 'px';
    d.style.top = num(at.y + (extra && extra.oy || 0)) + 'px';
    layer(o.back, o.host).appendChild(d);
    sc.adopt(d);
    var h = A.tween(d, kf, { ms: ms, delay: extra && extra.delay || 0, ease: (extra && extra.ease) || 'out', fill: 'forwards', scope: sc, bg: true, label: 'fx:' + cls });
    gone(d, h);
    return h;
  }
  /* drip({ at, color, dist, ms }): one droplet runs down (condensation on a glass). */
  function drip(o) {
    o = o || {};
    var dist = o.dist != null ? o.dist : 26, c = o.color || '#cfeeff';
    var html = '<span class="fx-drop" style="background:' + c + '"></span>';
    var kf = full()
      ? [{ transform: 'translate(-50%,-50%) translateY(0) scaleY(.6)', opacity: 0 }, { transform: 'translate(-50%,-50%) translateY(' + num(dist * 0.25) + 'px) scaleY(1)', opacity: 1, offset: 0.2 },
         { transform: 'translate(-50%,-50%) translateY(' + dist + 'px) scaleY(1.5)', opacity: 0 }]
      : [{ transform: 'translate(-50%,-50%)', opacity: 0 }, { transform: 'translate(-50%,-50%)', opacity: 0.8, offset: 0.4 }, { transform: 'translate(-50%,-50%)', opacity: 0 }];
    return spot(o, 'fx-spot', html, kf, o.ms || 900, { ease: 'in' });
  }
  /* steam({ at, color, n, rise }): wisps rise and spread (cold vapour: pass a pale blue). rise scales the drift (default 1). */
  function steam(o) {
    o = o || {};
    var sc = scopeOf(o), n = clamp(o.n || 4, 1, 6), rand = o.rand || A.rand, hs = [], c = o.color || '#ffffff', rs = o.rise > 0 ? o.rise : 1;
    for (var i = 0; i < n; i++) {
      var ox = (rand() - 0.5) * 20;
      var kf = full()
        ? [{ transform: 'translate(-50%,-50%) translate(0,0) scale(.6)', opacity: 0 }, { transform: 'translate(-50%,-50%) translate(' + num(ox * 0.5) + 'px,' + num(-18 * rs) + 'px) scale(1)', opacity: 0.7, offset: 0.35 },
           { transform: 'translate(-50%,-50%) translate(' + num(ox) + 'px,' + num((-44 - rand() * 18) * rs) + 'px) scale(1.5)', opacity: 0 }]
        : [{ transform: 'translate(-50%,-50%)', opacity: 0 }, { transform: 'translate(-50%,-50%)', opacity: 0.5, offset: 0.4 }, { transform: 'translate(-50%,-50%)', opacity: 0 }];
      hs.push(spot(o, 'fx-spot', '<span class="fx-wisp" style="background:' + c + '"></span>', kf, o.ms || 1300, { ox: ox * 0.3, delay: i * 180, ease: 'out' }));
    }
    return group(hs, sc, 'steam');
  }
  /* spit({ at, dir, n }): droplets spat sideways (dir 1 = to the right). */
  function spit(o) {
    o = o || {};
    var sc = scopeOf(o), at = px(o.at), rand = o.rand || A.rand, n = clamp(o.n || 6, 1, 10), dir = o.dir === 'left' || o.dir === -1 ? -1 : 1, hs = [];
    if (!full()) n = Math.min(n, 3);
    for (var i = 0; i < n; i++) {
      hs.push(fly({ scope: sc, back: o.back, html: '<span class="fx-drop" style="background:' + (o.color || '#dff3ff') + '"></span>', x: at.x, y: at.y,
        dx: dir * (25 + rand() * 55), dy: (rand() - 0.5) * 16, ms: 420 + rand() * 160, delay: i * 25, spin: 0, rise: 8 + rand() * 10, fall: 26 + rand() * 20, label: 'spit' }));
    }
    return group(hs, sc, 'spit');
  }
  /* tears({ at, n }): a stream from each eye, arcing out and down. */
  function tears(o) {
    o = o || {};
    var sc = scopeOf(o), at = px(o.at), rand = o.rand || A.rand, n = clamp(o.n || 4, 1, 8), hs = [];
    if (!full()) n = Math.min(n, 2);
    for (var i = 0; i < n; i++) {
      [-1, 1].forEach(function (sd) {
        hs.push(fly({ scope: sc, back: o.back, html: '<span class="fx-drop" style="background:' + (o.color || '#7ec8ff') + '"></span>', x: at.x + sd * (o.spread || 9), y: at.y,
          dx: sd * (14 + rand() * 18), dy: 4, ms: 600 + rand() * 200, delay: i * 140, spin: 0, rise: 8, fall: 40, label: 'tear' }));
      });
    }
    return group(hs, sc, 'tears');
  }
  function sparkle(o) { return particles(Object.assign({ kind: 'sparkle' }, o)); }
  /* stink({ at }): three green wavy lines curl upward. */
  function stink(o) {
    o = o || {};
    var sc = scopeOf(o), hs = [];
    [-14, 0, 14].forEach(function (ox, i) {
      var html = '<svg viewBox="0 0 12 28" width="12" height="28"><path d="M6 27 q-6 -6 0 -12 q6 -6 0 -12" fill="none" stroke="' + (o.color || '#7bb661') + '" stroke-width="2.4" stroke-linecap="round"/></svg>';
      var kf = full()
        ? [{ transform: 'translate(-50%,-50%) translateY(0)', opacity: 0 }, { transform: 'translate(-50%,-50%) translateY(-12px)', opacity: 0.9, offset: 0.3 }, { transform: 'translate(-50%,-50%) translateY(-34px)', opacity: 0 }]
        : [{ transform: 'translate(-50%,-50%)', opacity: 0 }, { transform: 'translate(-50%,-50%)', opacity: 0.7, offset: 0.4 }, { transform: 'translate(-50%,-50%)', opacity: 0 }];
      hs.push(spot(o, 'fx-spot', html, kf, o.ms || 1200, { ox: ox, delay: i * 160, ease: 'out' }));
    });
    return group(hs, sc, 'stink');
  }
  function glyph(o, ch, color) {
    var kf = full()
      ? [{ transform: 'translate(-50%,-50%) scale(0)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.3)', opacity: 1, offset: 0.25 }, { transform: 'translate(-50%,-50%) translateY(-6px) scale(1)', opacity: 1, offset: 0.7 },
         { transform: 'translate(-50%,-50%) translateY(-14px) scale(1)', opacity: 0 }]
      : [{ transform: 'translate(-50%,-50%)', opacity: 0 }, { transform: 'translate(-50%,-50%)', opacity: 1, offset: 0.3 }, { transform: 'translate(-50%,-50%)', opacity: 0 }];
    return spot(o, 'fx-spot', '<span class="fx-glyph" style="color:' + (o.color || color) + '">' + ch + '</span>', kf, o.ms || 1000, { oy: o.dy || 0, ease: 'out' });
  }
  function question(o) { return glyph(o || {}, '?', '#2459b8'); }
  function exclaim(o) { return glyph(o || {}, '!', '#c0182b'); }

  /* ---------- a held prop leaving the hand ---------- */
  function propSvg(r, prop) {
    var k = S.rig.propMarkup ? S.rig.propMarkup(r, prop) : null;
    if (!k) return null;
    var g = S.stage.slotGeom ? S.rig.geom(r.name) : null, s = g ? g.k : 1;
    return '<svg viewBox="' + k.box.join(' ') + '" width="' + num(k.box[2] * s) + '" height="' + num(k.box[3] * s) + '" style="overflow:visible">' + k.html + '</svg>';
  }
  /* propFly(rig, oldProp, { how: 'drop' | 'throw' | 'pass', to: who | at, onLand }) -> handle. The rig has already lost the prop. */
  function propFly(r, prop, o) {
    o = o || {};
    var html = propSvg(r, prop);
    if (!html) return A.done('propFly');
    var from = px(r.name + '.' + (r.sp.menuAt && (prop === 'menu') ? 'chest' : 'handR'));
    var to, ms, sound = null;
    if (o.how === 'pass' && o.to) {
      to = px(o.to + '.chest'); ms = 360;
    } else if (o.how === 'throw') {
      var t = o.to ? px(o.to) : { x: from.x + 140, y: from.y + 70 };
      to = t; ms = 520; sound = 'thud';
    } else {
      var f = px(r.name + '.feet');
      to = { x: from.x + 8, y: f.y - 6 }; ms = 450; sound = prop === 'glass' || prop === 'cup' || prop === 'pint' ? 'clink' : 'thud';
    }
    var h = arcs({ from: { sx: from.x, sy: from.y }, to: { sx: to.x, sy: to.y }, n: 1, ms: ms, jitter: 0, peak: o.how === 'drop' ? 8 : 40, peakVar: 0, spin: [o.how === 'pass' ? 0 : 120, o.how === 'pass' ? 0 : 300],
      item: function () { return html; }, scope: o.scope || r.scope, bg: true, onLand: function () {
        if (sound && full()) { try { S.audio.play(sound); } catch (e) { /* ignore */ } }
        if (o.onLand) o.onLand();
      } });
    return h;
  }

  /* ---------- API, binding, step ---------- */
  var API = { burst: burst, arcs: arcs, arc: arc, particles: particles, trail: trail, drip: drip, steam: steam, spit: spit, tears: tears, sparkle: sparkle, stink: stink, question: question, exclaim: exclaim };
  function bind(scope) {
    var out = {};
    Object.keys(API).forEach(function (k) {
      out[k] = function (a, b) {
        if (k === 'trail') return API.trail(a, Object.assign({ scope: scope }, b));
        return API[k](Object.assign({ scope: scope }, a));
      };
    });
    out.px = px;
    return out;
  }

  S.fx = Object.assign({ last: API_LAST, CAP: CAP, px: px, bind: bind, propFly: propFly, items: ITEMS, kinds: Object.keys(KINDS), emitters: Object.keys(API) }, API);

  var ST = A.steps;
  ST.define('fx', function (st, ctx) {
    var kind = st.kind, o = Object.assign({}, st, { scope: ctx.scope, bg: false });
    delete o.do; delete o.kind;
    if (o.ms != null) o.ms = o.ms * ctx.scale;
    if (kind === 'trail') return null;                      // trails need an element: use S.fx.trail from a clip
    if (!API[kind]) {
      if (KINDS[kind]) { o.kind = kind; return particles(o); }
      return null;
    }
    if (kind === 'particles' && st.what) o.kind = st.what;
    var h = API[kind](o);
    return h && h.finished ? h : null;
  }, {
    when: 'with',
    check: function (st, report) {
      if (!st.kind) report('fx step needs a kind');
      else if (!API[st.kind] && !KINDS[st.kind]) report('unknown fx kind "' + st.kind + '"');
      if (st.kind === 'particles' && st.what && !KINDS[st.what]) report('unknown particle kind "' + st.what + '"');
    }
  });
})(window.Spooms);
