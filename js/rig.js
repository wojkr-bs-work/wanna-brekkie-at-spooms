/* S.rig: the character rig (ANIMATION_PLAN.md 7). Builds each character's part tree once into its slot as
     .slot > .mover > .breather > svg.rig
   and animates it in place: expression morphs (mouth / brows / eyes / extras by numeric lerp of the unified geometry from
   S.chars.geom), arms (polar interpolation of the 3-point poses), props (pop / swap), blinking, breathing (CSS), talking
   (mouth flaps driven by the typewriter) and listener glances. Nothing is re-rendered: expression changes never replace a node.

   Ownership (3.3): .slot = enter / exit / (later) walk, .mover = jump and gestures, .breather = breathing + talk bob (CSS),
   svg parts = attributes written by S.anim.js ticker tweens (path d, opacity, transform attribute with explicit pivots).
   Every handle lives on the rig's own scope, so clear() / stop() leave nothing running.

   Reduced motion: breathing, talk bob and the extras' loops are switched off in CSS; flaps, blinks and morphs stay (informative,
   not vestibular). Motion 'off' (screenshots) does no idle life at all.

   Phase 4: locomotion (walk / run / waddle / shuffle / stumble / ride, enter and exit as walks, positions committed into
   S.state.stage.pos first) and the layered offset channels the gestures and idles of js/rig.life.js write to: several layers
   (walk, gesture instances) add up per part / per arm / per brow, so a nod can happen during a walk and nothing fights. */
window.Spooms = window.Spooms || {};
(function (S) {
  'use strict';

  var A = S.anim, C = S.chars, G = C.geom, SPEC = C.spec;
  var ORDER = ['geeza', 'pike', 'plonka'];            // left to right on stage
  var EXTRAS = ['sweat', 'red', 'sniff', 'q', 'bags'];
  var OPEN_FILL = [90, 21, 21];
  var PERSONA = {
    plonka: { blink: [2500, 6000] },
    geeza:  { blink: [2500, 6000] },
    pike:   { blink: [1800, 4000] },
    waiter: { blink: [3000, 7000] }
  };
  var rigs = {};
  /* Actors are rigs that live outside the three cast slots (the waiter, in #fx-back). They bring their own geometry, a slot-like
     { cx, top, k } box in stage pixels, so walks, anchors and the stage mapping work for them too. */
  var actorGeom = {
    waiter: function () { var z = S.stage.size(), h = z.h * 0.76; return { cx: z.w * 1.02 - h * 0.25, top: z.h * 0.21, k: h / 400 }; }   // = .slot.actor in css
  };
  function geomOf(name) { var f = actorGeom[name]; return f ? f() : (S.stage && S.stage.slotGeom ? S.stage.slotGeom(ORDER.indexOf(name)) : null); }
  var hooks = { create: null };                 // js/rig.life.js starts the personality idles from here

  /* ---------- small helpers ---------- */
  function n(v) { return Math.round(v * 100) / 100; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function warn(what, e) { if (typeof console !== 'undefined') console.warn('[rig] ' + what + ':', e && e.message ? e.message : e); }
  function cancel(h) { if (h && !h.done) h.cancel(); }
  function copyArr(a) { return a.slice(); }
  function lerpArr(out, a, b, t) { for (var i = 0; i < out.length; i++) out[i] = a[i] + (b[i] - a[i]) * t; }
  function clonePts(p) { return [p[0].slice(), p[1].slice(), p[2].slice()]; }
  /* Attribute write with a per-element cache, so a frame only touches what changed. */
  function put(el, k, v) {
    if (!el) return;
    var c = el._rv || (el._rv = {});
    if (c[k] === v) return;
    c[k] = v;
    el.setAttribute(k, v);
  }
  function q(root, part) { return root && root.querySelector ? root.querySelector('[data-part="' + part + '"]') : null; }
  function rgb(s) {
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s || '');
    if (!m) return null;
    var h = m[1];
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function fillOf(s) { var c = rgb(s); return c ? [c[0], c[1], c[2], 1] : [OPEN_FILL[0], OPEN_FILL[1], OPEN_FILL[2], 0]; }
  function tri(p, peak) { return p < peak ? p / peak : (1 - p) / (1 - peak); }
  function slotEl(name) { return typeof document !== 'undefined' ? document.querySelector('.slot[data-c="' + name + '"]') : null; }
  function dur(ms) { return A.hidden ? 0 : ms; }
  function wrapSkipping(sc) { for (; sc; sc = sc.parent) if (sc.skipping) return true; return false; }

  /* ---------- geometry -> face target ---------- */
  function layoutOf(sp) {
    var h = sp.head, L = G.layout(h, sp.mouthK), eg = [];
    [-1, 1].forEach(function (side) {
      var x = h.cx + side * L.eyeDX;
      eg.push({ x: x, a: G.eyeGeom(x, L.eyeY, h.r, { open: 1, wide: 0, closedArc: 0, look: 0 }), b: G.eyeGeom(x, L.eyeY, h.r, { open: 1, wide: 1, closedArc: 0, look: 0 }) });
    });
    return { L: L, eg: eg };
  }
  function faceTarget(r, expr) {
    var c = G.EX[expr] || G.EX.neutral, h = r.sp.head, L = r.lay.L;
    var m = G.mouthShape(c.mouth, h.cx, L.mouthY, h.r), es = G.eyeState(c.eye, c.look), ex = {};
    EXTRAS.forEach(function (k) { ex[k] = c.extra === k ? 1 : 0; });
    return {
      type: c.mouth, mouth: m.nums, fill: fillOf(m.fill), sw: m.sw, teeth: m.teeth, tongue: m.tongue,
      brL: G.browShape(c.brow, -1, h.cx - L.eyeDX, L.browY, h.r).nums,
      brR: G.browShape(c.brow, 1, h.cx + L.eyeDX, L.browY, h.r).nums,
      open: es.open, wide: es.wide, closed: es.closedArc, look: r.gaze != null ? r.gaze : es.look, lookY: r.gazeY || 0, exprLook: es.look,
      extra: c.extra || null, ex: ex
    };
  }
  function cloneFace(f) {
    return {
      type: f.type, mouth: copyArr(f.mouth), fill: copyArr(f.fill), sw: f.sw, teeth: f.teeth, tongue: f.tongue,
      brL: copyArr(f.brL), brR: copyArr(f.brR), open: f.open, wide: f.wide, closed: f.closed, look: f.look, lookY: f.lookY || 0, exprLook: f.exprLook,
      extra: f.extra, ex: Object.assign({}, f.ex)
    };
  }
  function lerpFace(out, a, b, t) {
    lerpArr(out.mouth, a.mouth, b.mouth, t);
    var fa = a.fill, fb = b.fill, i;
    var ca = fa[3] === 0 ? fb : fa, cb = fb[3] === 0 ? fa : fb;       // an invisible fill takes the colour of the other end
    for (i = 0; i < 3; i++) out.fill[i] = Math.round(lerp(ca[i], cb[i], t));
    out.fill[3] = lerp(fa[3], fb[3], t);
    out.sw = lerp(a.sw, b.sw, t); out.teeth = lerp(a.teeth, b.teeth, t); out.tongue = lerp(a.tongue, b.tongue, t);
    lerpArr(out.brL, a.brL, b.brL, t); lerpArr(out.brR, a.brR, b.brR, t);
    out.open = lerp(a.open, b.open, t); out.wide = lerp(a.wide, b.wide, t); out.closed = lerp(a.closed, b.closed, t); out.look = lerp(a.look, b.look, t); out.lookY = lerp(a.lookY || 0, b.lookY || 0, t);
    EXTRAS.forEach(function (k) { out.ex[k] = lerp(a.ex[k], b.ex[k], t); });
  }
  function setFace(out, f) {
    var g = cloneFace(f);
    Object.keys(g).forEach(function (k) { out[k] = g[k]; });
  }

  /* ---------- face rendering (attribute writes) ---------- */
  var PUSH = { smile: 0.16, shout: 0.2, line: 0.12, flatdown: 0.12 };
  var LOWER_Y = [15, 17, 19, 21, 23];        // y numbers of the lower lip (not the corners) in the 26-number mouth
  function renderMouth(r) {
    var P = r.parts, c = r.cur, m = P.mouthShape;
    if (!m) return;
    var dy = r.talkOpen > 0 ? r.talkOpen * r.push * r.sp.head.r : 0, v = c.mouth, d = 'M' + n(v[0]) + ' ' + n(v[1]);
    function y(i) { return n(v[i] + (dy && LOWER_Y.indexOf(i) >= 0 ? dy : 0)); }
    for (var i = 2; i < 26; i += 6) {
      d += ' C' + n(v[i]) + ' ' + y(i + 1) + ' ' + n(v[i + 2]) + ' ' + y(i + 3) + ' ' + n(v[i + 4]) + ' ' + y(i + 5);
    }
    put(m, 'd', d + ' Z');
    var f = c.fill, a = f[3], col = f;
    if (r.talkOpen > a) { col = OPEN_FILL; a = r.talkOpen; }          // an opened line mouth gets a dark inside
    if (a < 0.004) put(m, 'fill', 'none');
    else { put(m, 'fill', 'rgb(' + Math.round(col[0]) + ',' + Math.round(col[1]) + ',' + Math.round(col[2]) + ')'); put(m, 'fill-opacity', n(a)); }
    put(m, 'stroke-width', n(c.sw));
    put(P.teeth, 'opacity', n(c.teeth));
    put(P.tongue, 'opacity', n(c.tongue));
  }
  function boTotal(r) {
    var t = { L: 0, R: 0 }, k, v;
    for (k in r.bo) { v = r.bo[k]; if (v) { t.L += v.L || 0; t.R += v.R || 0; } }
    return t;
  }
  function renderBrows(r) {
    var P = r.parts, c = r.cur, b = boTotal(r), R = r.sp.head.r;
    function shift(a, dy) { if (!dy) return a.map(n); var o = a.map(n); o[1] = n(o[1] + dy * R); o[3] = n(o[3] + dy * R); return o; }
    put(P.browL, 'd', G.browD(shift(c.brL, b.L)));
    put(P.browR, 'd', G.browD(shift(c.brR, b.R)));
  }
  function renderEyes(r) {
    var c = r.cur, R = r.sp.head.r, o = c.open * (1 - r.blink), w = c.wide, cl = c.closed, y = r.lay.L.eyeY;
    for (var i = 0; i < 2; i++) {
      var E = r.parts.eyes[i], g = r.lay.eg[i];
      if (!E) continue;
      var rx = lerp(g.a.white.rx, g.b.white.rx, w), ry = lerp(g.a.white.ry, g.b.white.ry, w);
      put(E.white, 'rx', n(rx)); put(E.white, 'ry', n(ry)); put(E.white, 'opacity', n(1 - cl));
      put(E.pupil, 'transform', 'translate(' + n(c.look * rx * 0.45) + ' ' + n((c.lookY || 0) * ry * 0.45) + ')'); put(E.pupil, 'opacity', n(1 - cl));
      put(E.iris, 'r', n(lerp(g.a.pupil.r, g.b.pupil.r, w)));
      put(E.glint, 'cx', n(lerp(g.a.pupil.gx, g.b.pupil.gx, w))); put(E.glint, 'cy', n(lerp(g.a.pupil.gy, g.b.pupil.gy, w))); put(E.glint, 'r', n(lerp(g.a.pupil.gr, g.b.pupil.gr, w)));
      var lg = G.lidGeom(g.x, y, R, o), lo = n((1 - cl) * (o < 0.999 ? 1 : 0));
      put(E.lid, 'd', lg.d); put(E.lid, 'opacity', lo);
      put(E.lidLine, 'd', lg.lineD); put(E.lidLine, 'stroke-width', lg.sw); put(E.lidLine, 'opacity', lo);
      put(E.closedArc, 'opacity', n(cl));
    }
  }
  function renderExtras(r) {
    EXTRAS.forEach(function (k) {
      var v = r.cur.ex[k], L = r.exBoost, l;
      for (l in L) if (L[l] && L[l][k] > v) v = L[l][k];
      put(r.parts.extras[k], 'opacity', n(v));
    });
  }
  function renderFace(r) { renderMouth(r); renderBrows(r); renderEyes(r); renderExtras(r); }

  /* ---------- expression morph ---------- */
  function popQ(r) {
    var g = r.parts.extras.q, h = r.sp.head;
    if (!g) return;
    var px = h.cx + h.r * 0.9, py = h.cy - h.r * 0.9;
    A.js(function (p) {
      var s = p >= 1 ? 1 : (p < 0.6 ? 1.35 * (p / 0.6) : 1.35 - 0.35 * ((p - 0.6) / 0.4));
      if (s === 1) { g.removeAttribute('transform'); if (g._rv) delete g._rv.transform; } else put(g, 'transform', 'translate(' + n(px) + ' ' + n(py) + ') scale(' + n(s) + ') translate(' + n(-px) + ' ' + n(-py) + ')');
    }, { ms: 260, ease: 'out', scope: r.scope, bg: true, label: 'qpop:' + r.name });
  }
  /* Morph the live face to tgt over ms. One face tween per rig: a new target starts from wherever the face is now. */
  function morph(r, tgt, ms) {
    cancel(r.faceH); r.faceH = null;
    var prevExtra = r.cur.extra;
    r.target = tgt;
    r.cur.extra = tgt.extra; r.cur.type = tgt.type; r.cur.exprLook = tgt.exprLook;
    if (r.svg && r.svg.setAttribute) put(r.svg, 'data-extra', tgt.extra || '');
    if (tgt.extra === 'q' && prevExtra !== 'q' && ms > 0) popQ(r);
    if (!(ms > 0)) { setFace(r.cur, tgt); r.push = pushFor(r, tgt.type); renderFace(r); return A.done('face'); }
    var from = cloneFace(r.cur);
    // fills: when the end fill is invisible keep the start colour (handled by lerpFace), and the target type sets the flap size at once
    r.push = pushFor(r, tgt.type);
    r.faceH = A.js(function (p) {
      if (p >= 1) setFace(r.cur, tgt); else lerpFace(r.cur, from, tgt, p);
      renderFace(r);
    }, { ms: ms, ease: 'out', scope: r.scope, bg: true, label: 'face:' + r.name });
    return r.faceH;
  }
  function pushFor(r, type) {
    var base = r.big ? 0.22 : (PUSH[type] || 0.14);
    return clamp(base, 0.12, 0.22);
  }

  /* ---------- arms: polar interpolation of [shoulder, elbow, hand] ---------- */
  function wrapAng(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }
  function polar(from, to) { var dx = to[0] - from[0], dy = to[1] - from[1]; return { a: Math.atan2(dy, dx), l: Math.sqrt(dx * dx + dy * dy) }; }
  function polarLerp(a, b, t) {
    var s = [lerp(a[0][0], b[0][0], t), lerp(a[0][1], b[0][1], t)];
    var ea = polar(a[0], a[1]), eb = polar(b[0], b[1]);
    var ang = ea.a + wrapAng(eb.a - ea.a) * t, len = lerp(ea.l, eb.l, t);
    var e = [s[0] + Math.cos(ang) * len, s[1] + Math.sin(ang) * len];
    var ha = polar(a[1], a[2]), hb = polar(b[1], b[2]);
    var ang2 = ha.a + wrapAng(hb.a - ha.a) * t, len2 = lerp(ha.l, hb.l, t);
    return [s, e, [e[0] + Math.cos(ang2) * len2, e[1] + Math.sin(ang2) * len2]];
  }
  function armD(p) { return 'M' + n(p[0][0]) + ' ' + n(p[0][1]) + ' L' + n(p[1][0]) + ' ' + n(p[1][1]) + ' L' + n(p[2][0]) + ' ' + n(p[2][1]); }
  /* Arm offset layers: r.ao[layer][side] = { sa (shoulder swing, deg, + lifts), ea (forearm swing about the elbow), dx, dy, hs (hand scale) }. */
  function aoTotal(r, side) {
    var t = { sa: 0, ea: 0, dx: 0, dy: 0, hs: 1, has: false }, k, v;
    for (k in r.ao) {
      v = r.ao[k] && r.ao[k][side];
      if (!v) continue;
      t.has = true; t.sa += v.sa || 0; t.ea += v.ea || 0; t.dx += v.dx || 0; t.dy += v.dy || 0;
      if (v.hs != null) t.hs *= v.hs;
    }
    return t;
  }
  function rotAbout(p, c, rad) {
    var dx = p[0] - c[0], dy = p[1] - c[1], co = Math.cos(rad), si = Math.sin(rad);
    return [c[0] + dx * co - dy * si, c[1] + dx * si + dy * co];
  }
  function armPts(r, side, tot) {
    var p = r.arm[side], t = tot || aoTotal(r, side);
    if (!t.has) return p;
    var sg = side === 'L' ? 1 : -1;                         // a positive swing lifts the arm: clockwise on the left, anticlockwise on the right
    var S0 = [p[0][0] + t.dx, p[0][1] + t.dy], E = [p[1][0] + t.dx, p[1][1] + t.dy], H = [p[2][0] + t.dx, p[2][1] + t.dy];
    if (t.sa) { var a = sg * t.sa * Math.PI / 180; E = rotAbout(E, S0, a); H = rotAbout(H, S0, a); }
    if (t.ea) H = rotAbout(H, E, sg * t.ea * Math.PI / 180);
    return [S0, E, H];
  }
  function renderArm(r, side) {
    var P = r.parts, t = aoTotal(r, side), p = armPts(r, side, t), d = armD(p);
    put(P['arm' + side + 'Ink'], 'd', d); put(P['arm' + side + 'Fill'], 'd', d);
    put(P['hand' + side], 'transform', 'translate(' + n(p[2][0]) + ' ' + n(p[2][1]) + ')' + (t.hs !== 1 ? ' scale(' + n(t.hs) + ')' : ''));
  }
  function resolvePose(r, side, v) {
    if (!v) return null;
    if (typeof v === 'string') return r.sp.poses[side][v] ? clonePts(r.sp.poses[side][v]) : null;
    return Array.isArray(v) && v.length === 3 ? clonePts(v) : null;
  }
  function poseTo(r, tgt, ms, o) {
    var last = null, sc = (o && o.scope) || r.scope, bg = o && o.bg != null ? o.bg : true;
    ['L', 'R'].forEach(function (side) {
      var to = tgt[side];
      if (!to) return;
      cancel(r.armH[side]); r.armH[side] = null;
      var from = clonePts(r.arm[side]);
      if (!(ms > 0)) { r.arm[side] = clonePts(to); renderArm(r, side); return; }
      last = r.armH[side] = A.js(function (p) {
        r.arm[side] = p >= 1 ? clonePts(to) : polarLerp(from, to, p);
        renderArm(r, side);
      }, { ms: ms, ease: (o && o.ease) || 'inOut', scope: sc, bg: bg, keep: !!(o && o.keep), label: 'arm' + side + ':' + r.name });
    });
    return last || A.done('pose');
  }

  /* ---------- props: they follow the hand (propR inside handR); menu / e-bike / tongs live in propFront ---------- */
  var propCache = {};
  function propParts(name, prop) {
    var k = name + '|' + prop;
    if (propCache[k]) return propCache[k];
    var out = { R: '', front: '', stick: 1 };
    try {
      var t = document.createElement('div');
      t.innerHTML = C.build(name, 'neutral|' + prop);
      var pr = q(t, 'propR'), pf = q(t, 'propFront'), st = q(t, 'stick');
      if (pr) out.R = pr.innerHTML;
      if (pf) out.front = pf.innerHTML;
      if (st) out.stick = st.getAttribute('opacity') === '0' ? 0 : 1;
    } catch (e) { warn('prop parts', e); }
    return (propCache[k] = out);
  }
  function scaleAbout(el, s, px, py) {
    if (!el) return;
    if (s === 1) { if (el.removeAttribute) el.removeAttribute('transform'); if (el._rv) delete el._rv.transform; }
    else put(el, 'transform', px || py ? 'translate(' + n(px) + ' ' + n(py) + ') scale(' + n(s) + ') translate(' + n(-px) + ' ' + n(-py) + ')' : 'scale(' + n(s) + ')');
  }
  function propPivot(r) { var m = r.sp.menuAt; return m ? m : [100, r.sp.feetY]; }
  function setPropContent(r, prop) {
    var pp = propParts(r.name, prop), P = r.parts;
    if (P.propR) P.propR.innerHTML = pp.R;
    if (P.propFront) P.propFront.innerHTML = pp.front;
    if (P.stick) put(P.stick, 'opacity', pp.stick);
    r._pc = null;                                              // parts inside the prop (wheels, jaws) were replaced
    scaleAbout(P.propR, 1); scaleAbout(P.propFront, 1);
    if (P.propFront) put(P.propFront, 'opacity', 1);
  }
  /* pop = scale 0 -> 1.15 -> 1 at the hand (260 ms); a front prop pops about its own anchor. */
  function popProp(r) {
    var P = r.parts, pv = propPivot(r);
    return A.js(function (p) {
      var s = p >= 1 ? 1 : (p < 0.6 ? 1.15 * (p / 0.6) : 1.15 - 0.15 * ((p - 0.6) / 0.4));
      scaleAbout(P.propR, s);
      if (P.propFront) { put(P.propFront, 'opacity', n(Math.min(1, p * 2))); scaleAbout(P.propFront, p >= 1 ? 1 : Math.max(0.01, s), pv[0], pv[1]); }
    }, { ms: 260, ease: 'out', scope: r.scope, bg: true, label: 'prop-pop:' + r.name });
  }
  function shrinkProp(r) {
    var P = r.parts, pv = propPivot(r);
    return A.js(function (p) {
      var s = Math.max(0.01, 1 - p);
      scaleAbout(P.propR, s);
      if (P.propFront) scaleAbout(P.propFront, s, pv[0], pv[1]);
    }, { ms: 120, ease: 'in', scope: r.scope, bg: true, label: 'prop-shrink:' + r.name });
  }
  /* A held prop leaves the hand (how: drop | throw | pass:<who>): it flies as an S.fx item from where the hand is now. */
  function propMarkup(r, prop) {
    if (!prop) return null;
    var pp = propParts(r.name, prop), m = r.sp.menuAt;
    if (pp.R) return { html: pp.R, box: [-40, -55, 80, 80] };
    if (!pp.front) return null;
    if (prop === 'ebike') return { html: pp.front, box: [0, 200, 200, 200] };
    if (prop === 'tongs') return { html: pp.front, box: [60, 90, 120, 70] };
    return { html: pp.front, box: [(m ? m[0] : 100) - 48, (m ? m[1] : 200) - 52, 96, 96] };
  }
  function launchProp(r, old, how) {
    if (!S.fx || !S.fx.propFly) return null;
    var pass = /^pass:(\w+)$/.exec(how), kind = pass ? 'pass' : how, to = pass ? pass[1] : null;
    return S.fx.propFly(r, old, { how: kind, to: to, scope: r.scope, onLand: function () {
      if (!pass) return;
      var E = S.engine, o = rigs[to];
      if (E && E.getCast()[to]) E.setProp(to, old, 'pop');
      else if (o) o.apply(o.state.expr + '|' + old, { how: 'pop' });
    } });
  }
  function changeProp(r, prop, how, ms) {
    var old = r.prop;
    cancel(r.propH); r.propH = null;
    if (old && prop !== old && /^(drop|throw|pass:\w+)$/.test(how || '') && r.scope.alive && !A.hidden) launchProp(r, old, how);
    r.prop = prop;
    r.state.prop = prop;
    var pose = r.sp.propPose(prop);
    var armMs = ms > 0 ? Math.max(ms, 260) : 0;
    var h = poseTo(r, { L: resolvePose(r, 'L', pose.l), R: resolvePose(r, 'R', pose.r) }, armMs);
    if (!(ms > 0) || how === 'none') { setPropContent(r, prop); return h; }
    if (old && (how === 'swap' || !how)) {
      r.propH = shrinkProp(r);
      r.propH.finished.then(function (res) {
        if (res && res.cancelled) return;
        if (r.prop !== prop) return;
        setPropContent(r, prop);
        if (prop) r.propH = popProp(r);
      });
    } else {
      setPropContent(r, prop);
      if (prop) r.propH = popProp(r);
    }
    return h;
  }

  /* ---------- channels: layered offsets on parts (transform / opacity), arms and brows ----------
     r.ch[layer][part] = { x, y, rot, sx, sy, o, xp, yp }; the layers add up (positions and angles sum, scales multiply), so the
     walk cycle, a laugh and an idle can run together. 'mover' (x / y in %, xp / yp in px) and 'slot' (x in %) are the two wrappers. */
  function chTotal(r, part) {
    var t = { x: 0, y: 0, xp: 0, yp: 0, rot: 0, sx: 1, sy: 1, o: 1, has: false }, k, v;
    for (k in r.ch) {
      v = r.ch[k][part];
      if (!v) continue;
      t.has = true; t.x += v.x || 0; t.y += v.y || 0; t.xp += v.xp || 0; t.yp += v.yp || 0; t.rot += v.rot || 0;
      if (v.sx != null) t.sx *= v.sx;
      if (v.sy != null) t.sy *= v.sy;
      if (v.o != null) t.o *= v.o;
    }
    return t;
  }
  function partPivot(r, part) {
    var sp = r.sp, pv = sp.pivots, h = sp.head;
    switch (part) {
      case 'head': return pv.head;
      case 'legL': return pv.hipL;
      case 'legR': return pv.hipR;
      case 'torso': return [100, sp.hipY];
      case 'nose': return [h.cx, h.cy + h.r * 0.28];
      case 'glasses': return [h.cx, h.cy];
      case 'stick': return [148, 228];
      case 'propR': case 'propL': return [0, 0];
      case 'propFront': return sp.name === 'waiter' ? [100, 190] : [100, sp.hipY];
      case 'wheelF': case 'wheelB': return sp.ebike ? sp.ebike[part] : [100, 350];
      case 'battery': return [126, 300];
      case 'tongsTop': case 'tongsBottom': return sp.tongs ? sp.tongs.hinge : [100, 130];
      default: return [100, sp.hipY];
    }
  }
  function slotPx(r) { return r.dx * (S.stage && S.stage.size ? S.stage.size().s : 1); }
  function renderSlot(r) {
    if (!r.slot || !r.slot.style) return;
    var t = chTotal(r, 'slot'), px = slotPx(r), tx = '';
    if (Math.abs(px) > 0.01) tx = 'translateX(' + n(px) + 'px)';
    if (t.x) tx += (tx ? ' ' : '') + 'translateX(' + n(t.x) + '%)';
    r.slot.style.transform = tx;
  }
  function renderMover(r) {
    if (!r.mover || !r.mover.style) return;
    var t = chTotal(r, 'mover'), tx = '';
    if (t.x || t.y) tx += 'translate(' + n(t.x) + '%, ' + n(t.y) + '%) ';
    if (t.xp || t.yp) tx += 'translate(' + n(t.xp) + 'px, ' + n(t.yp) + 'px) ';
    if (t.rot) tx += 'rotate(' + n(t.rot) + 'deg) ';
    if (n(t.sx) !== 1 || n(t.sy) !== 1) tx += 'scale(' + n(t.sx) + ', ' + n(t.sy) + ')';
    r.mover.style.transform = tx.trim();
  }
  function chRender(r, part) {
    if (part === 'mover') return renderMover(r);
    if (part === 'slot') return renderSlot(r);
    var el = r.part(part);
    if (!el) return;
    var t = chTotal(r, part), tx = '', x = n(t.x), y = n(t.y), rot = n(t.rot), sx = n(t.sx), sy = n(t.sy);
    if (x || y || rot || sx !== 1 || sy !== 1) {
      var pv = partPivot(r, part);
      tx = 'translate(' + x + ' ' + y + ')';
      if (rot || sx !== 1 || sy !== 1) {
        tx += ' translate(' + n(pv[0]) + ' ' + n(pv[1]) + ')' + (rot ? ' rotate(' + rot + ')' : '') + (sx !== 1 || sy !== 1 ? ' scale(' + sx + ' ' + sy + ')' : '') +
          ' translate(' + n(-pv[0]) + ' ' + n(-pv[1]) + ')';
      }
    }
    if (tx) put(el, 'transform', tx);
    else if (el._chT) { el.removeAttribute('transform'); if (el._rv) delete el._rv.transform; }
    el._chT = !!tx;
    var o = n(t.o);
    if (o !== 1) { put(el, 'opacity', o); el._chO = true; }
    else if (el._chO) { el.removeAttribute('opacity'); if (el._rv) delete el._rv.opacity; el._chO = false; }
  }
  /* chSet(r, layer, part, values | null): set one part's offsets in a layer and redraw that part. */
  function chSet(r, layer, part, v) {
    var L = r.ch[layer] || (r.ch[layer] = {});
    if (v) L[part] = v; else delete L[part];
    chRender(r, part);
  }
  function aoSet(r, layer, side, v) {
    var L = r.ao[layer] || (r.ao[layer] = {});
    if (v) L[side] = v; else delete L[side];
    renderArm(r, side);
  }
  function boSet(r, layer, v) { if (v) r.bo[layer] = v; else delete r.bo[layer]; renderBrows(r); }
  function exSet(r, layer, v) { if (v) r.exBoost[layer] = v; else delete r.exBoost[layer]; renderExtras(r); }
  /* Remove every offset a layer has (all parts, arms, brows, extras) and redraw what it touched. */
  function chDrop(r, layer) {
    var parts = r.ch[layer] ? Object.keys(r.ch[layer]) : [], arms = r.ao[layer] ? Object.keys(r.ao[layer]) : [];
    delete r.ch[layer];
    parts.forEach(function (pt) { chRender(r, pt); });
    delete r.ao[layer];
    arms.forEach(function (sd) { renderArm(r, sd); });
    if (r.bo[layer]) { delete r.bo[layer]; renderBrows(r); }
    if (r.exBoost[layer]) { delete r.exBoost[layer]; renderExtras(r); }
  }

  /* ---------- claims and activity: who owns an arm right now (walk 3 > story gesture 1 > idle 0) ---------- */
  function blocker(r, list, prio) {
    for (var i = 0; i < list.length; i++) { var c = r.claims[list[i]]; if (c && !c.h.done && c.prio > prio) return c; }
    return null;
  }
  function take(r, list, h, prio, tag) {
    list.forEach(function (res) {
      var c = r.claims[res];
      if (c && c.h !== h && !c.h.done) c.h.finish();          // a weaker or equal holder lands on its end state first
      r.claims[res] = { h: h, prio: prio, tag: tag };
    });
    function rel() { list.forEach(function (res) { var c = r.claims[res]; if (c && c.h === h) delete r.claims[res]; }); }
    if (h.done) rel(); else h._on.push(rel);
  }
  /* A story-level activity (walk, gesture, expression / look / pose / prop step): idles wait until 600 ms after it ends. */
  function yieldIdle(r) { if (r.idleG && !r.idleG.done) r.idleG.finish(); }      // an idle lands on its rest pose when a story step arrives
  function track(r, h) {
    yieldIdle(r);
    r.actN++;
    function end() { r.actN = Math.max(0, r.actN - 1); r.actEnd = A.clock.now(); }
    if (h.done) end(); else h._on.push(end);
  }
  function touch(r) { yieldIdle(r); r.actEnd = A.clock.now(); }
  function afterSettle(h, fn) { if (h.done) fn(h.kind); else h._on.push(function () { fn(h.kind); }); }

  /* ---------- breathing / blinking ---------- */
  function covered() {
    var mg = document.getElementById('mg'), t = document.getElementById('title');
    return !!((mg && !mg.hidden) || (t && !t.hidden));
  }
  function canBlink(r) {
    return !A.hidden && A.motion !== 'off' && !r.exiting && !r.noBlink && r.cur.closed < 0.5 && r.cur.open > 0.05 && (r.mini || !covered());
  }
  function blinkOnce(r, done) {
    r.stats.blinks++;
    return A.js(function (p) { r.blink = p >= 1 ? 0 : tri(p, 0.45); renderEyes(r); }, { ms: 110, ease: 'linear', scope: r.scope, bg: true, label: 'blink:' + r.name });
  }
  function scheduleBlink(r) {
    cancel(r.blinkH); r.blinkH = null;
    if (!r.scope.alive || A.motion === 'off') return;
    var rg = PERSONA[r.name].blink, d = rg[0] + A.rand() * (rg[1] - rg[0]);
    r.blinkH = A.after(d, function () {
      r.blinkH = null;
      if (!r.scope.alive) return;
      if (canBlink(r)) {
        blinkOnce(r);
        if (A.rand() < 0.12) {       // double blink
          A.after(200, function () { if (canBlink(r)) blinkOnce(r); }, r.scope, { real: true, bg: true, label: 'blink2:' + r.name });
        }
      }
      scheduleBlink(r);
    }, r.scope, { real: true, bg: true, label: 'blink-wait:' + r.name });
  }

  /* ---------- the Rig ---------- */
  function Rig(name, slot, spec, opt) {
    var sp = SPEC[name], parts = String(spec || 'neutral').split('|');
    this.name = name; this.sp = sp; this.slot = slot;
    this.spec = spec || 'neutral';
    this.mini = !!opt;                                                      // a mini rig lives in a mini-game, outside the cast
    this.scope = opt && opt.scope ? opt.scope.child('rig:mini:' + name) : A.scope('rig:' + name);
    this.lay = layoutOf(sp);
    this.faceH = null; this.armH = { L: null, R: null }; this.propH = null; this.blinkH = null; this.exiting = null;
    this.blink = 0; this.talkOpen = 0; this.gaze = null; this.gazeY = 0; this.push = 0.14; this.big = false;
    this.dx = 0; this.walk = null; this.walkH = null;                       // slot offset in stage units (committed), the walk in flight
    this.ch = {}; this.ao = {}; this.bo = {}; this.exBoost = {};            // offset layers (see channels)
    this.claims = {}; this.actN = 0; this.actEnd = -1e9; this.idleMode = 'on'; this.idleH = null; this.noBlink = false;
    this.talker = null; this.glance = [];
    this.stats = { blinks: 0, flaps: 0 };
    this.prop = parts[1] || '';
    this.state = { expr: parts[0] || 'neutral', prop: this.prop, arms: { L: null, R: null }, look: null, talking: false };

    var mover = document.createElement('div'), breather = document.createElement('div');
    mover.className = 'mover'; breather.className = 'breather';
    breather.style.animationDelay = '-' + (A.rand() * 4).toFixed(2) + 's';     // desynchronised breathing
    breather.innerHTML = C.build(name, this.spec);
    mover.appendChild(breather);
    slot.innerHTML = '';
    slot.appendChild(mover);
    this.mover = mover; this.breather = breather;
    this.svg = breather.firstChild;

    var svg = this.svg, P = this.parts = { eyes: [], extras: {} };
    ['mouthShape:mouth-shape', 'teeth', 'tongue', 'browL', 'browR', 'armLInk:armL-ink', 'armLFill:armL-fill', 'armRInk:armR-ink', 'armRFill:armR-fill',
      'handL', 'handR', 'propL', 'propR', 'propFront', 'stick'].forEach(function (k) {
      var p = k.split(':');
      P[p[0]] = q(svg, p[1] || p[0]);
    });
    ['eyeL', 'eyeR'].forEach(function (en) {
      var e = q(svg, en);
      P.eyes.push(e ? { white: q(e, 'white'), pupil: q(e, 'pupil'), iris: q(e, 'iris'), glint: q(e, 'glint'), lid: q(e, 'lid'), lidLine: q(e, 'lidLine'), closedArc: q(e, 'closedArc') } : {});
    });
    var ex = q(svg, 'extras');
    EXTRAS.forEach(function (k) { P.extras[k] = q(ex, k); });
    var pose = sp.propPose(this.prop);
    this.arm = { L: clonePts(sp.poses.L[pose.l]), R: clonePts(sp.poses.R[pose.r]) };
    this.state.arms = { L: pose.l, R: pose.r };
    this.cur = cloneFace(faceTarget(this, this.state.expr));
    this.target = this.cur;
    this.push = pushFor(this, this.cur.type);
    if (svg && svg.setAttribute) put(svg, 'data-extra', this.cur.extra || '');
    scheduleBlink(this);
    if (hooks.create && !this.mini) { try { hooks.create(this); } catch (e) { warn('idle start', e); } }
  }
  var proto = Rig.prototype;
  /* apply('happy|glass', { ms, how }): expression + arm pose + prop. ms 0 = instant, default 180. Returns the face handle. */
  proto.apply = function (spec, o) {
    o = o || {};
    var p = String(spec || 'neutral').split('|'), expr = p[0] || 'neutral', prop = p[1] || '';
    var ms = dur(o.ms == null ? 180 : o.ms);
    this.spec = spec || 'neutral';
    if (expr !== this.state.expr && (this.gaze != null || this.gazeY)) { this.gaze = null; this.gazeY = 0; this.state.look = null; chDrop(this, 'look'); }   // an expression change ends a look
    this.state.expr = expr;
    var h = morph(this, faceTarget(this, expr), ms);
    if (prop !== this.prop) changeProp(this, prop, o.how, ms);
    return h;
  };
  proto.expr = function (name, o) {
    var prop = this.prop;
    return this.apply(name + (prop ? '|' + prop : ''), o);
  };
  /* pose({ L: 'raised' | [[x,y],[x,y],[x,y]], R: ... }, { ms }) */
  proto.pose = function (p, o) {
    p = p || {};
    var ms = dur(o && o.ms != null ? o.ms : 280), tgt = { L: resolvePose(this, 'L', p.L), R: resolvePose(this, 'R', p.R) };
    if (typeof p.L === 'string') this.state.arms.L = p.L;
    if (typeof p.R === 'string') this.state.arms.R = p.R;
    return poseTo(this, tgt, ms);
  };
  function dirOf(r, target) {
    if (target == null) return null;
    if (typeof target === 'number') return clamp(target, -1, 1);
    if (target === 'left') return -1;
    if (target === 'right') return 1;
    if (target === 'center' || target === 'front') return 0;
    var i = ORDER.indexOf(target), me = ORDER.indexOf(r.name);
    return i < 0 || i === me ? 0 : (i < me ? -1 : 1);
  }
  /* A gaze for a look target: { x, y } (pupil offsets -1..1) or null (back to the expression's own). Targets: a character, 'player',
     'bin' / any scene mark, left / right / up / down / center, a number (x), or a stage point { x, y }. */
  function gazeOf(r, target) {
    if (target == null || target === 'none') return null;
    if (typeof target === 'number') return { x: clamp(target, -1, 1), y: 0 };
    if (target === 'up') return { x: 0, y: -1 };
    if (target === 'down') return { x: 0, y: 1 };
    if (target === 'player') return { x: 0, y: 0.3 };
    if (target === 'self') return { x: 0, y: 0.8 };
    if (target === 'left' || target === 'right' || target === 'center' || target === 'front' || ORDER.indexOf(target) >= 0) return { x: dirOf(r, target), y: 0 };
    var pt = typeof target === 'object' && target.x != null ? target : (S.stage && S.stage.markOf ? S.stage.markOf(target) : null);
    if (!pt) return { x: 0, y: 0 };
    var me = toStageFor(r.name, [100, r.sp.feetY]), dx = pt.x - (me ? me.x : 400);
    return { x: Math.abs(dx) < 40 ? 0 : (dx < 0 ? -1 : 1), y: 0 };
  }
  /* look('pike' | 'player' | 'bin' | 'left' | 'up' | -1..1 | null, { ms, head }): pupils (and optionally the head tilt) turn toward the
     target. Persists until the next look or an expression change; null returns to the expression's own gaze. */
  proto.look = function (target, o) {
    o = o || {};
    var g = gazeOf(this, target);
    this.gaze = g ? g.x : null; this.gazeY = g ? g.y : 0;
    this.state.look = this.gaze;
    if (o.head && g) chSet(this, 'look', 'head', { rot: g.x * 5, y: g.y * 1.5 }); else chDrop(this, 'look');
    return morph(this, faceTarget(this, this.state.expr), dur(o.ms != null ? o.ms : 160));
  };
  /* lookXY(x, y, { ms }): raw pupil offsets (-1..1 each), for a mini rig that follows a pointer or a DOM item. Persists like look(). */
  proto.lookXY = function (x, y, o) {
    this.gaze = clamp(x, -1, 1); this.gazeY = clamp(y || 0, -1, 1);
    this.state.look = this.gaze;
    return morph(this, faceTarget(this, this.state.expr), dur(o && o.ms != null ? o.ms : 160));
  };
  proto.part = function (name) {
    this._pc = this._pc || {};
    if (this._pc[name]) return this._pc[name];
    var seg = String(name).split('.'), el = this.svg;
    for (var i = 0; i < seg.length && el; i++) el = q(el, seg[i]);
    if (el) this._pc[name] = el;
    return el || null;
  };
  proto.pivot = function (name) {
    var p = this.sp.pivots[name];
    return p ? p.slice() : null;
  };
  proto.toStage = function (p) { return toStageFor(this.name, p); };

  /* ---------- stage mapping ---------- */
  function toStageFor(name, p) {
    var g = geomOf(name);
    if (!g || !p) return null;
    var r = rigs[name], dxPx = r ? curDx(r) * S.stage.size().s : 0;           // where the character stands now (the committed walk target while it walks)
    return S.stage.toStage({ x: g.cx + dxPx + (p[0] - 100) * g.k, y: g.top + p[1] * g.k });
  }
  /* The inverse: a stage-space point in this character's rig coordinates (the art box, 200 x 400). */
  function fromStageFor(name, pt) {
    var g = geomOf(name), r = rigs[name];
    if (!g || !pt) return null;
    var px = S.stage.toPx({ x: pt.x, y: pt.y == null ? S.stage.H : pt.y }), dxPx = r ? curDx(r) * S.stage.size().s : 0;
    return [100 + (px.x - g.cx - dxPx) / g.k, (px.y - g.top) / g.k];
  }
  /* Where a part is in rig (viewBox) coordinates: head, face, chest, handL, handR, feet, or a pivot name. */
  function anchorRig(name, part) {
    var sp = SPEC[name], r = rigs[name];
    if (!sp) return null;
    var h = sp.head, pv = sp.pivots;
    switch (part) {
      case 'head': return [h.cx, h.cy];
      case 'face': return [h.cx, h.cy + h.r * 0.2];
      case 'chest': return [100, pv.shoulderL[1] + (sp.hipY - pv.shoulderL[1]) * 0.25];
      case 'feet': return [100, sp.feetY + 8];
      case 'mouth': return [h.cx, h.cy + h.r * 0.5];
      case 'earL': return [h.cx - h.r * 1.02, h.cy + h.r * 0.05];
      case 'earR': return [h.cx + h.r * 1.02, h.cy + h.r * 0.05];
      case 'crate': return [90, 168];
      case 'handL': return (r ? armPts(r, 'L') : sp.poses.L[sp.propPose('').l])[2].slice();
      case 'handR': return (r ? armPts(r, 'R') : sp.poses.R[sp.propPose('').r])[2].slice();
      default: return pv[part] ? pv[part].slice() : null;
    }
  }
  function anchor(name, part) { var p = anchorRig(name, part); return p ? toStageFor(name, p) : null; }

  /* ---------- lifecycle ---------- */
  function dispose(r) {
    r.scope.cancel();
    cancel(r.walkH); r.walkH = null; r.walk = null;
    stopTalk(r);
    if (r.mover && r.mover.parentNode === r.slot) r.slot.removeChild(r.mover);
    if (r.actor && r.slot.parentNode) r.slot.parentNode.removeChild(r.slot);
    if (r.slot.classList) r.slot.classList.remove('talking', 'exit');
    if (r.slot.style) { r.slot.style.opacity = ''; r.slot.style.transform = ''; }
    r.ch = {}; r.ao = {}; r.bo = {}; r.exBoost = {}; r.claims = {};
    if (rigs[r.name] === r) delete rigs[r.name];
  }
  /* Build the rig into its slot once (with `spec` when given); an existing one is returned as is (a pending exit is cancelled). */
  function ensure(name, spec) {
    if (!SPEC[name] || name === 'waiter') return null;
    var r = rigs[name];
    if (r && r.slot.firstChild === r.mover && r.scope.alive) {
      if (r.exiting) { var h = r.exiting; r.exiting = null; cancel(h); r.slot.classList.remove('exit'); r.slot.style.opacity = ''; r.dx = 0; renderSlot(r); }
      return r;
    }
    var slot = slotEl(name);
    if (!slot) return null;
    if (r) dispose(r);
    r = rigs[name] = new Rig(name, slot, spec);
    var key = stState().pos[name];                                    // a saved / committed position (resume): stand there from the start
    if (key != null && S.stage) { var x = resolveX(r, key); if (x != null) { r.dx = x - restX(name); renderSlot(r); } }
    return r;
  }
  /* actor('waiter', { spec }): a rig outside the cast, living in #fx-back (the waiter, near the bin). Same part tree, walk, gestures, face
     morphs and anchors as a cast rig; it never touches the saved stage. exit() / clear() remove it and its node. */
  function actor(name, o) {
    o = o || {};
    if (!actorGeom[name] || !SPEC[name] || typeof document === 'undefined') return null;
    var r = rigs[name];
    if (r && r.slot.firstChild === r.mover && r.scope.alive) {
      if (r.exiting) { var h = r.exiting; r.exiting = null; cancel(h); r.slot.style.opacity = ''; r.dx = 0; renderSlot(r); }
      return r;
    }
    if (r) dispose(r);
    var host = document.getElementById('fx-back');
    if (!host) return null;
    var slot = document.createElement('div');
    slot.className = 'slot actor';
    slot.setAttribute('data-c', name);
    host.appendChild(slot);
    r = rigs[name] = new Rig(name, slot, o.spec || 'grim');
    r.actor = true;
    return r;
  }
  /* mini('pike', el, { crop: [x, y, w, h], spec, scope }) -> Rig. A live rig (same part tree, face morphs, arms, props, blinks, talk flaps and
     gestures as a cast rig) built into any container: it is not part of the cast (never in S.rig.get / the saved stage), its scope is a child
     of `scope` when given, and r.dispose() removes it. `crop` is the SVG viewBox to show (a face, a head and hands ...). Gestures and talk
     take the Rig itself in place of the name: S.rig.gesture('sniff', r), S.rig.talk(r, { line }). */
  function mini(name, el, o) {
    o = o || {};
    if (!SPEC[name] || name === 'waiter' || !el || typeof document === 'undefined') return null;
    var r = new Rig(name, el, o.spec || 'neutral', { scope: o.scope || null });
    if (o.crop && r.svg && r.svg.setAttribute) {
      r.svg.setAttribute('viewBox', o.crop.join(' '));
      r.svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    }
    r.dispose = function () { dispose(r); };
    return r;
  }
  function get(name) {
    var r = rigs[name];
    return r && r.slot.firstChild === r.mover ? r : null;
  }
  function clear(name) {
    var names = name ? [name] : Object.keys(rigs);
    names.forEach(function (k) { if (rigs[k]) dispose(rigs[k]); });
  }
  function apply(name, spec, o) {
    var r = ensure(name, spec);
    return r ? r.apply(spec, o) : A.done('rig');
  }

  /* ---------- entrances, exits, jump ---------- */
  /* ---------- locomotion (7.8): walk, run, waddle, shuffle, stumble, ride; enter and exit are walks ---------- */
  var PER = { plonka: 520, geeza: 480, pike: 380 };           // walk cycle period (ms): long legs, purposeful, scurry
  var STYLES = {
    walk:    { sp: 1,    per: 1,    leg: 14, lift: 4,   arm: 10, bob: 2,   tilt: 2, sq: 0.06 },
    run:     { sp: 1.7,  per: 0.6,  leg: 22, lift: 7,   arm: 20, bob: 3,   tilt: 6, sq: 0.08 },
    shuffle: { sp: 0.45, per: 0.55, leg: 6,  lift: 1.5, arm: 2,  bob: 0.5, tilt: 0, sq: 0.03 },
    waddle:  { sp: 0.55, per: 1.3,  leg: 0,  lift: 0,   arm: 0,  bob: 1,   tilt: 0, sq: 0.04, rock: 8, flap: true },
    stumble: { sp: 1,    per: 1,    leg: 14, lift: 4,   arm: 10, bob: 2,   tilt: 2, sq: 0.06, stumble: true },
    ride:    { sp: 1.6,  per: 1,    leg: 0,  lift: 0,   arm: 0,  bob: 0.6, tilt: 2, sq: 0.02 }
  };
  var SPEED = 0.26;                                           // stage units per ms at style speed 1

  function vscale() { return S.stage && S.stage.size ? S.stage.size().s : 1; }
  function stState() {
    var st = S.state;
    if (!st.stage || typeof st.stage !== 'object') st.stage = { pos: {}, items: {}, light: 'normal' };
    if (!st.stage.pos || typeof st.stage.pos !== 'object') st.stage.pos = {};
    return st.stage;
  }
  function restX(name) { var g = geomOf(name); return S.stage.toStage({ x: g.cx, y: 0 }).x; }
  /* Off-stage x (stage units) just beyond the visible edge, a full character width out; 'left' or 'right'. */
  function edgeX(name, side) {
    var g = geomOf(name), sz = S.stage.size(), half = 110 * g.k / sz.s + 8;
    return side === 'left' ? S.stage.toStage({ x: 0, y: 0 }).x - half : S.stage.toStage({ x: sz.w, y: 0 }).x + half;
  }
  function doorX(name) {
    var m = S.stage.marks && S.stage.marks(), d = m && m.door;
    return d && d.x != null ? +d.x : edgeX(name, 'left');
  }
  /* Where (stage x) a walk target is: a number, { x }, 'home', 'left' / 'right' (off-stage), a mark of the scene, another character. */
  function resolveX(r, to) {
    if (typeof to === 'number') return to;
    if (to && typeof to === 'object') return to.x != null ? +to.x : null;
    if (typeof to !== 'string') return null;
    if (to === 'home' || to === 'seat' || to === 'rest') return restX(r.name);
    if (to === 'left' || to === 'right') return edgeX(r.name, to);
    if (to === 'center' || to === 'player') return S.stage.W / 2;
    if (ORDER.indexOf(to) >= 0) {
      if (to === r.name) return restX(r.name);
      var o = toStageFor(to, [100, SPEC[to].feetY]), me = toStageFor(r.name, [100, r.sp.feetY]);
      return o ? o.x + (me && me.x < o.x ? -70 : 70) : null;
    }
    var m = S.stage.marks && S.stage.marks(), v = m && m[to];
    return v && typeof v === 'object' && v.x != null ? +v.x : null;
  }
  /* The slot offset right now (stage units): the committed one, or the position along a walk in flight. */
  function curDx(r) {
    var w = r.walk;
    if (!w) return r.dx;
    var e = w.ms > 0 ? (A.clock.now() - w.t0) / w.ms : 1;
    return w.from + (w.to - w.from) * w.ease(clamp(e, 0, 1));
  }
  function setDx(r, dx, key) {
    r.dx = dx;
    if (r.actor) return;                                      // actors are never part of the saved stage
    var pos = stState().pos;
    if (key == null || key === 'home' || Math.abs(dx) < 0.5) delete pos[r.name]; else pos[r.name] = key;
  }
  function playSfx(name, o) { if (A.hidden || A.motion !== 'full' || A.skipping()) return; try { S.audio.play(name, o); } catch (e) { /* never break the game for a sound */ } }

  function rideProg(t) { return t < 0.9 ? 1.02 * A.ease('out').fn(t / 0.9) : 1.02 - 0.02 * ((t - 0.9) / 0.1); }
  function walkFrame(r, W, q) {
    var st = W.st, a = Math.max(0, Math.min(1, q / 0.08, (1 - q) / 0.08)), L = 'walk';
    var ph = 2 * Math.PI * W.ncyc * q, sn = Math.sin(ph), cs = Math.cos(ph);
    if (st.leg || st.lift) {
      chSet(r, L, 'legL', { rot: st.leg * a * sn });
      chSet(r, L, 'legR', { rot: -st.leg * a * sn });
      chSet(r, L, 'shoeL', { y: -st.lift * a * Math.max(0, cs) });
      chSet(r, L, 'shoeR', { y: -st.lift * a * Math.max(0, -cs) });
    }
    chSet(r, L, 'head', { y: st.bob * a * 0.5 * (1 - Math.cos(2 * ph)) });
    if (W.ride) {                                             // wheels roll with the distance covered; the battery bolt pulses
      var deg = rideProg(q) * W.artDist / 36 * 57.2958, snap = Math.round(deg / 30) * 30, bl = clamp((q - 0.88) / 0.12, 0, 1);
      deg += (snap - deg) * bl * bl;                          // the spokes repeat every 30 degrees: land on one so the reset is invisible
      chSet(r, L, 'wheelF', { rot: deg }); chSet(r, L, 'wheelB', { rot: deg });
      var pu = 1 + 0.09 * Math.sin((A.clock.now() - W.t0) / 90);
      chSet(r, L, 'battery', { sx: pu, sy: pu });
    }
    var sc = W.scaleFrom != null ? lerp(W.scaleFrom, 1, clamp(q * 1.4, 0, 1)) : (W.scaleTo != null ? lerp(1, W.scaleTo, clamp((q - 0.4) / 0.6, 0, 1)) : 1);
    chSet(r, L, 'mover', { sx: (1 - st.sq * a) * sc, sy: sc, rot: st.rock ? st.rock * a * sn : st.tilt * W.dir * a });
    var el = (A.clock.now() - W.t0) / 1000;
    ['L', 'R'].forEach(function (sd) {
      var v = null;
      if (st.flap) { v = { sa: a * (6 + 14 * Math.sin(2 * Math.PI * 4 * el)) }; }
      else if (st.arm && r.state.arms[sd] === 'down') v = { sa: (sd === 'L' ? 1 : -1) * st.arm * a * sn };
      aoSet(r, L, sd, v);
    });
    if (r.name === 'plonka' && st.leg && r.parts.stick) {
      var tp = W.tapAt >= 0 ? Math.max(0, 1 - Math.abs(A.clock.now() - W.tapAt - 70) / 70) : 0;
      chSet(r, L, 'stick', tp ? { rot: -6 * tp } : null);
    }
    if (ph > Math.PI / 2) {                                   // a foot lands at every quarter-turn of the cycle
      var idx = Math.floor((ph - Math.PI / 2) / Math.PI) + 1;
      if (idx > W.step) {
        var fresh = idx - W.step === 1;
        W.step = idx;
        if (fresh && q < 1) {
          if (r.name === 'plonka' && st.leg) {
            playSfx('squeak', { vol: 0.3, rate: 0.85 + A.rand() * 0.35 });
            if (idx % 2 === 1) { W.tapAt = A.clock.now(); playSfx('tick', { vol: 0.6 }); }
          }
        }
      }
    }
    if (st.stumble && q >= 0.55 && !W.stumbled) {
      W.stumbled = true;
      if (S.rig.gesture) S.rig.gesture('stumble', r.name, { inWalk: true, scope: W.scope, bg: true });
    }
  }

  /* walk('pike', 'seatK' | 'left' | 'home' | 'geeza' | { x }, { style, ms, scope, bg, from }) -> Handle.
     The new position is committed first (r.dx and S.state.stage.pos), then the view travels there: a slot translateX tween on
     the compositor plus the cycle (legs about the hips, shoes, arms, head bob, tilt, squash, look direction) on the ticker. Reduced
     motion: no cycle, a short fade between the two places. */
  function walk(name, to, o) {
    var r = get(name);
    o = o || {};
    if (!r || !S.stage || (r.exiting && !o._exit)) return A.done('walk');
    var toX = resolveX(r, to);
    if (toX == null) { warn('walk', 'unknown target ' + JSON.stringify(to)); return A.done('walk'); }
    var toDx = toX - restX(name), fromDx = o.fromDx != null ? o.fromDx : curDx(r);
    if (r.walkH && !r.walkH.done) { var old = r.walkH; old.preempted = true; old.cancel(); }
    var key = typeof to === 'string' || typeof to === 'number' ? to : (to && to.x != null ? to.x : null);
    setDx(r, toDx, o._exit ? null : key);
    var dist = Math.abs(toDx - fromDx), style = STYLES[o.style] ? o.style : 'walk', st = STYLES[style];
    var scope = o.scope || r.scope, bg = !!o.bg, label = o.label || 'walk:' + name;
    if (dist < 1) { renderSlot(r); return A.done(label); }
    var sc = vscale(), fromPx = fromDx * sc, toPx = toDx * sc, T = function (px) { return 'translateX(' + n(px) + 'px)'; };
    var g;
    if (reducedMove()) {
      g = A.tween(r.slot, [{ opacity: 1, transform: T(fromPx) }, { opacity: 0, transform: T(fromPx), offset: 0.45 }, { opacity: 0, transform: T(toPx), offset: 0.55 }, { opacity: 1, transform: T(toPx) }],
        { ms: 300, ease: 'linear', commit: true, scope: scope, bg: bg, keep: o.keep, label: label });
      r.walkH = g;
      afterSettle(g, function () { if (r.walkH === g) r.walkH = null; if (!g.preempted) { r.slot.style.opacity = ''; renderSlot(r); } });
      return g;
    }
    var ms = o.ms != null ? o.ms : clamp(dist / (SPEED * st.sp), o.min || 450, o.max || 2400);
    var rate = A.clock.rate > 0 ? A.clock.rate : 1;
    var dir = toDx >= fromDx ? 1 : -1, per = (PER[name] || 480) * st.per, ride = style === 'ride', gm = geomOf(name);
    var W = { from: fromDx, to: toDx, t0: A.clock.now(), ms: ms / rate, ease: A.ease('inOut').fn, st: st, style: style, dir: dir,
      ncyc: Math.max(1, Math.round(ms / per)), step: 0, tapAt: -1, stumbled: false, scope: scope, scaleFrom: o.scaleFrom, scaleTo: o.scaleTo,
      ride: ride, artDist: Math.abs(toPx - fromPx) / (gm ? gm.k : 1) };
    r.walk = W;
    var prevGaze = r.gaze, flapSaved = null;
    if (style !== 'ride' && !A.hidden && A.motion === 'full') r.look(dir, { ms: 140 });
    if (st.flap) { flapSaved = { L: clonePts(r.arm.L), R: clonePts(r.arm.R) }; poseTo(r, { L: resolvePose(r, 'L', 'flap'), R: resolvePose(r, 'R', 'flap') }, 160, { scope: scope, bg: true }); }
    var kf = [{ transform: T(fromPx) }, { transform: T(toPx) }];
    if (ride) {                                                // a glide that brakes late: out-easing, 2% overshoot, a settle
      kf = [];
      for (var j = 0; j <= 14; j++) kf.push({ transform: T(fromPx + (toPx - fromPx) * rideProg(j / 14)) });
    }
    var tw = A.tween(r.slot, kf, { ms: ms, ease: ride ? 'linear' : 'inOut', commit: true, scope: scope, bg: bg, keep: o.keep, label: label + ':slide' });
    var cyc = A.js(function (q) { walkFrame(r, W, q); }, { ms: ms, ease: ride ? 'linear' : 'inOut', scope: scope, bg: bg, keep: o.keep, label: label + ':cycle' });
    g = A.par([tw, cyc], scope, { bg: bg, keep: o.keep, label: label });
    r.walkH = g;
    function fin(kind) {
      if (r.walk === W) r.walk = null;
      if (r.walkH === g) r.walkH = null;
      chDrop(r, 'walk');
      if (g.preempted) return;
      r.slot.style.opacity = r.slot.style.opacity === '1' ? '' : r.slot.style.opacity;
      renderSlot(r);
      if (style !== 'ride' && r.scope.alive && !r.exiting) r.look(prevGaze, { ms: kind === 'done' ? 160 : 0 });
      if (flapSaved && r.scope.alive) poseTo(r, flapSaved, kind === 'done' ? 160 : 0);
    }
    afterSettle(g, fin);
    if (ride) { if (o._exit) playSfx('bell'); else afterSettle(g, function (kind) { if (kind === 'done') playSfx('bell'); }); }
    take(r, ['armL', 'armR'], g, 3, 'walk');
    if (!o._exit) track(r, g);
    return g;
  }

  function reducedMove() { return A.motion === 'reduced'; }
  /* Node-start cast: the characters were "already there": fade + 4% rise, no slide (250 ms). */
  function settle(name, o) {
    var r = get(name);
    if (!r) return A.done('settle');
    var base = slotPx(r) ? 'translateX(' + n(slotPx(r)) + 'px) ' : '';
    var kf = reducedMove() ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: base + 'translateY(4%)' }, { opacity: 1, transform: base + 'translateY(0)' }];
    return A.tween(r.slot, kf, { ms: 250, ease: 'out', scope: (o && o.scope) || r.scope, bg: true, label: 'settle:' + name });
  }
  /* Someone arrives mid-scene: walks in from the entry side ('left' | 'right'), through the 'door' mark (scaling up from .85),
     or fades in place ('fade'; also the reduced-motion version: a fade plus a 4% slide). */
  function enter(name, o) {
    var r = get(name);
    if (!r) return A.done('enter');
    o = o || {};
    var from = o.from || 'right', scope = o.scope || r.scope, bg = o.bg != null ? o.bg : true, label = 'enter:' + name;
    if (r.slot.classList) r.slot.classList.remove('await-enter');                      // hidden by a clip's prepare (ebikeIn) until now
    var pos = stState().pos[name], toKey = pos != null ? pos : 'home';
    if (from === 'fade' || reducedMove() || A.motion === 'off' || !S.stage) {
      var base = 'translateX(' + n(slotPx(r)) + 'px)', off = reducedMove() && from !== 'fade' ? (from === 'left' ? '-4%' : '4%') : '0%';
      return A.tween(r.slot, [{ opacity: 0, transform: base + ' translateX(' + off + ')' }, { opacity: 1, transform: base }], { ms: 250, ease: 'out', scope: scope, bg: bg, label: label });
    }
    var rest = restX(name), startX = from === 'door' ? doorX(name) : edgeX(name, from === 'left' ? 'left' : 'right'), startDx = startX - rest;
    r.slot.style.transform = 'translateX(' + n(startDx * vscale()) + 'px)';           // already off-stage before the first frame
    var h = walk(name, toKey, { fromDx: startDx, scope: scope, bg: bg, keep: o.keep, label: label, style: o.style, ms: o.ms, min: 450, max: 1100, scaleFrom: from === 'door' ? 0.85 : null });
    if (from === 'door') A.tween(r.slot, [{ opacity: 0 }, { opacity: 1 }], { ms: 260, ease: 'out', scope: scope, bg: true, label: label + ':fade' });
    return h;
  }
  /* Leave: walks off ('left' | 'right' | 'door', default: fade + sink, which is also the reduced-motion version), then the rig is
     removed. Tracked on `scope` (the engine's root): cancelling it removes the character at once. */
  function exit(name, o) {
    var r = get(name);
    if (!r) return A.done('exit');
    if (r.exiting) return r.exiting;
    o = o || {};
    if (A.hidden || o.instant) { dispose(r); return A.done('exit'); }       // a hidden tab never waits for a walk or a fade (11.6)
    stopTalk(r);
    delete stState().pos[name];
    r.slot.classList.add('exit');
    var to = o.to, scope = o.scope || r.scope, h;
    if ((to === 'left' || to === 'right' || to === 'door') && !reducedMove() && A.motion !== 'off' && S.stage) {
      h = walk(name, to === 'door' ? { x: doorX(name) } : to, { _exit: true, scope: scope, bg: o.bg != null ? o.bg : true, keep: o.keep, label: 'exit:' + name, style: o.style, ms: o.ms, min: 450, max: 1000, scaleTo: to === 'door' ? 0.85 : null });
    } else {
      var kf = [{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: reducedMove() ? 'translateY(0)' : 'translateY(8%)' }];
      h = A.tween(r.slot, kf, { ms: reducedMove() ? 250 : 320, ease: 'in', commit: true, scope: scope, bg: true, keep: o.keep, label: 'exit:' + name });
    }
    r.exiting = h;
    function finish() { if (r.exiting === h) { r.exiting = null; dispose(r); } }
    if (h.done) finish(); else if (h._on) h._on.push(finish); else h.finished.then(finish);
    return h;
  }
  /* Everyone back at their default slot position (a scene change): the committed positions are cleared. */
  function home() {
    Object.keys(rigs).forEach(function (k) {
      var r = rigs[k];
      if (r.walkH && !r.walkH.done && !r.exiting) { r.walkH.preempted = true; r.walkH.cancel(); }
      if (!r.exiting) { r.dx = 0; renderSlot(r); }
    });
    stState().pos = {};
  }
  function relayout() { Object.keys(rigs).forEach(function (k) { if (!rigs[k].walk) renderSlot(rigs[k]); }); }
  var JUMP_EASE = 'cubic-bezier(.2,1.6,.4,1)';
  /* Shock hop on .mover (the old jump: up 15% with a stretch, back down), 550 ms. */
  function jump(name, o) {
    var r = name && typeof name === 'object' ? name : get(name);
    if (!r) return null;
    o = o || {};
    return A.tween(r.mover, [
      { transform: 'translateY(0)', easing: JUMP_EASE },
      { transform: 'translateY(-15%) scaleY(1.05)', offset: 0.3, easing: JUMP_EASE },
      { transform: 'translateY(0)' }
    ], { ms: 550, ease: 'linear', vestibular: true, scope: o.scope || r.scope, bg: true, label: 'jump:' + name });
  }

  /* ---------- talking (7.6) ---------- */
  var NOOP = { onChar: function () {}, textDone: function () {}, stop: function () {}, active: false };
  function startFlap(t, ms, peak) {
    var r = t.r;
    cancel(r.flapH);
    r.stats.flaps++;
    if (S.meta && S.meta.voices && !A.hidden && !A.skipping() && A.motion !== 'off' && S.audio && S.audio.voice) S.audio.voice(r.name);
    r.flapH = A.js(function (p) { r.talkOpen = p >= 1 ? 0 : peak * tri(p, 0.4); renderMouth(r); },
      { ms: ms, ease: 'linear', scope: r.scope, bg: true, label: 'flap:' + r.name });
  }
  function stopTalk(r) {
    var t = r.talker;
    r.talker = null;
    if (t) { t.active = false; cancel(t.timer); cancel(t.endH); t.timer = t.endH = null; }
    cancel(r.flapH); r.flapH = null;
    r.state.talking = false;
    if (r.slot && r.slot.classList) r.slot.classList.remove('talking');
    if (r.talkOpen !== 0 || r.big) { r.talkOpen = 0; r.big = false; r.push = pushFor(r, r.cur.type); if (r.scope.alive) renderMouth(r); }
  }
  function cycle(t) {
    var r = t.r;
    if (!t.active || r.talker !== t) return;
    var now = A.clock.now();
    if (now >= t.end || A.hidden) { stopTalk(r); return; }
    var rate = 8 + A.rand() * 3, period = (1000 / rate) * (0.85 + A.rand() * 0.3);
    if (now >= t.holdUntil) startFlap(t, period * 0.9, 1);
    t.timer = A.after(Math.min(period, Math.max(1, t.end - now)), function () { cycle(t); }, r.scope, { real: true, bg: true, label: 'flap-cycle:' + r.name });
  }
  function glances(speaker) {
    ORDER.forEach(function (nm) {
      var o = get(nm);
      if (!o || nm === speaker || o.exiting) return;
      o.glance.forEach(cancel); o.glance = [];
      if (A.rand() >= 0.6) return;
      if (o.cur.exprLook !== 0) return;                        // already looking somewhere (MOPED "the look")
      var delay = 200 + A.rand() * 300, hold = 1500 + A.rand() * 1500;
      o.glance.push(A.after(delay, function () {
        o.look(speaker);
        o.glance.push(A.after(hold, function () { o.look(null); }, o.scope, { real: true, bg: true, label: 'glance-back:' + nm }));
      }, o.scope, { real: true, bg: true, label: 'glance:' + nm }));
    });
  }
  /* talk('pike', { line, words, big }) -> { onChar(ch), textDone(accel), stop() }. The typewriter feeds onChar; the mouth keeps
     flapping until the speech envelope (words x 140 ms, 500..2600) has passed, then settles. */
  function talk(who, o) {
    o = o || {};
    silence();
    var r = who && typeof who === 'object' ? who : get(who);
    if (!r || A.hidden || A.motion === 'off' || r.exiting) return NOOP;
    var now = A.clock.now(), big = !!o.big;
    var words = o.words != null ? o.words : (o.line ? String(o.line).trim().split(/\s+/).length : 3);
    var t = { r: r, active: true, start: now, big: big, holdUntil: 0, timer: null, endH: null,
      end: big ? Infinity : now + clamp(words * 140, 500, 2600) };
    r.talker = t; r.big = big;
    r.push = pushFor(r, r.cur.type);
    r.state.talking = true;
    r.slot.classList.add('talking');
    if (!r.mini) glances(who);
    t.onChar = function (ch) {
      if (!t.active || r.talker !== t || A.hidden) return;
      if (big) { startFlap(t, 100, 1); return; }
      if (/[.,!?;:—…]/.test(ch)) {
        cancel(r.flapH); r.flapH = null; r.talkOpen = 0; renderMouth(r);
        t.holdUntil = A.clock.now() + 120;
      } else if (/[aeiouyAEIOUY]/.test(ch)) {
        if (!r.flapH || r.flapH.done) startFlap(t, 95, 1);
      }
    };
    t.textDone = function (accel) {
      if (!t.active || r.talker !== t) return;
      var nw = A.clock.now();
      if (big) t.endH = A.after(260, function () { if (r.talker === t) stopTalk(r); }, r.scope, { real: true, bg: true, label: 'flap-end:' + r.name });
      else if (accel) t.end = Math.min(t.end, nw + 600);
    };
    t.stop = function () { if (r.talker === t) stopTalk(r); };
    if (!big) cycle(t);
    return t;
  }
  function silence(who) {
    (who ? [who] : Object.keys(rigs)).forEach(function (k) { var r = rigs[k]; if (r && r.talker) stopTalk(r); else if (r && r.slot.classList) r.slot.classList.remove('talking'); });
  }

  S.rig = {
    ORDER: ORDER,
    ensure: ensure, mini: mini, get: get, apply: apply, clear: clear, actor: actor, geom: geomOf, propMarkup: propMarkup,
    expr: function (name, e, o) { var r = get(name); return r ? r.expr(e, o) : null; },
    pose: function (name, p, o) { var r = get(name); return r ? r.pose(p, o) : null; },
    look: function (name, t, o) { var r = get(name); return r ? r.look(t, o) : null; },
    part: function (name, part) { var r = get(name); return r ? r.part(part) : null; },
    pivot: function (name, p) { return SPEC[name] && SPEC[name].pivots[p] ? SPEC[name].pivots[p].slice() : null; },
    toStage: toStageFor, fromStage: fromStageFor, anchor: anchor, anchorRig: anchorRig,
    settle: settle, enter: enter, exit: exit, jump: jump, walk: walk, home: home, relayout: relayout, gazeOf: gazeOf,
    hooks: hooks, STYLES: STYLES, PERIOD: PER,
    kit: {
      put: put, n: n, clamp: clamp, lerp: lerp, q: q, warn: warn, cancel: cancel, clonePts: clonePts, poseTo: poseTo, resolvePose: resolvePose,
      faceTarget: faceTarget, morph: morph, renderEyes: renderEyes, renderMouth: renderMouth, renderBrows: renderBrows, renderArm: renderArm, armPts: armPts,
      chSet: chSet, chDrop: chDrop, aoSet: aoSet, boSet: boSet, exSet: exSet, chRender: chRender,
      blocker: blocker, take: take, track: track, touch: touch, afterSettle: afterSettle, covered: covered,
      curDx: curDx, restX: restX, stState: stState, playSfx: playSfx, reducedMove: reducedMove, dirOf: dirOf
    },
    talk: talk, silence: silence,
    names: function () { return Object.keys(rigs); }
  };
})(window.Spooms);
