/* S.stage: stage space, marks, camera, shake, lighting (grade), scene changes and transitions.
   ANIMATION_PLAN.md 3.3 (DOM + ownership), 8.1 (stage space and marks), 8.4 (camera, shake, lighting, D17), 8.5 (transitions).

   DOM it drives:  #camera > #shake > (#scene, #fx-back, #cast, #table-front, #bin, #fx), then #grade, #transition, #card.
   Ownership: #camera.transform = cam(), #shake.transform = shake(), #grade children (tint / wash / light / flash / vignette)
   = opacity + background only, #transition .tr-panel = wipes, #scene > .scene-layer = the current (and, during a
   transition, the outgoing) scene.

   Everything animated goes through S.anim (tween / seq / par / wait), so it is skippable, cancellable with its scope,
   reduced-motion aware and testable on the manual clock. Stage space = the 800x450 viewBox every scene uses, mapped to
   pixels with preserveAspectRatio "xMidYMax slice"; positions given in stage space are resolved by toPx(). */
window.Spooms = window.Spooms || {};
(function (S) {
  'use strict';

  var A = S.anim;
  var W = 800, H = 450, FLOOR = 400;
  var SAFE = { x0: 130, x1: 670 };
  var TINT = 0.55;                                  // flashback tint opacity (D17)
  var CAST = ['geeza', 'pike', 'plonka'];
  var SHAKE = { s: { px: 3, ms: 300 }, m: { px: 8, ms: 520 }, l: { px: 12, ms: 650 } };
  var MAXZ = { portrait: 1.35, landscape: 1.5 };

  var el = null;                                     // element refs, built by init()
  var view = { w: W, h: H, s: 1, ox: 0, oy: 0 };     // stage space -> stage pixels
  var forced = null;                                 // test override of the measured size
  var camSt = { zoom: 1, tx: 0, ty: 0, on: null };   // committed camera state
  var camH = null;                                   // the running camera move
  var cur = null, curFb = false;                     // current scene name / flashback flag (set when a change starts)
  var gradeFb = false;                               // is the flashback tint currently (fully) shown
  var lightLevel = 'normal';
  var trans = null;                                  // the running scene transition handle
  var own = [];                                      // handles made without a scope: cancelled by reset()

  /* ---------- small helpers ---------- */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rm(arr, x) { var i = arr.indexOf(x); if (i >= 0) arr.splice(i, 1); }
  function num(v) { return Math.round(v * 100) / 100; }
  function warn(what, e) { if (typeof console !== 'undefined') console.warn('[stage] ' + what + ':', e && e.message ? e.message : e); }
  function pt(p) { return { x: +p.x, y: p.y == null ? FLOOR : +p.y }; }
  function isCast(n) { return CAST.indexOf(n) >= 0; }

  /* Run fn(kind) when a handle settles (synchronously, so state is consistent right after finish() / cancel()). */
  function onSettle(h, fn) {
    if (!h) return;
    if (h.done) { fn(h.kind); return; }
    if (h._on) h._on.push(function () { fn(h.kind); });
    else h.finished.then(function () { fn(h.kind); });
  }
  function ownTrack(h) {
    if (h && !h.done) { own.push(h); onSettle(h, function () { rm(own, h); }); }
    return h;
  }
  function applyEnd(elm, kf) {
    var last = kf[kf.length - 1];
    Object.keys(last).forEach(function (k) { if (k !== 'offset' && k !== 'easing') elm.style[k] = last[k]; });
  }

  /* tween + (when the browser has no Web Animations) a timer, so timing logic holds everywhere. ms <= 0 applies at once. */
  function motion(elm, kf, o) {
    if (!(o.ms > 0)) {
      if (o.commit || o.fill === 'forwards') applyEnd(elm, kf);
      return A.done(o.label);
    }
    var tw = A.tween(elm, kf, o);
    if (elm && elm.animate) return tw;
    return A.par([tw, A.wait(o.ms, o.scope, { bg: o.bg, keep: o.keep, vestibular: o.vestibular })], o.scope, { bg: o.bg, keep: o.keep, label: o.label });
  }

  /* ---------- init, measuring, stage space ---------- */
  function child(parent, tag, cls) {
    var c = parent.querySelector('.' + cls);
    if (!c) { c = document.createElement(tag); c.className = cls; parent.appendChild(c); }
    return c;
  }

  function init() {
    if (el) return el;
    function id(n) { return document.getElementById(n); }
    el = {
      stage: id('stage'), camera: id('camera'), shake: id('shake'), scene: id('scene'), bin: id('bin'),
      tableFront: id('table-front'), grade: id('grade'), transition: id('transition')
    };
    el.tableItems = el.tableFront.querySelector('.tf-items');
    el.tint = child(el.grade, 'i', 'g-tint');
    el.wash = child(el.grade, 'i', 'g-wash');
    el.light = child(el.grade, 'i', 'g-light');
    el.flash = child(el.grade, 'i', 'g-flash');
    el.vig = child(el.grade, 'i', 'g-fb');
    if (!el.vig.querySelector('span')) { var lab = document.createElement('span'); lab.textContent = 'FLASHBACK'; lab.setAttribute('aria-hidden', 'true'); el.vig.appendChild(lab); }
    el.panel = child(el.transition, 'div', 'tr-panel');
    if (!el.panel.querySelector('.tr-logo')) {
      var lg = document.createElement('span'); lg.className = 'tr-logo'; lg.textContent = '🥄'; el.panel.appendChild(lg);
      var nm = document.createElement('span'); nm.className = 'tr-name'; nm.textContent = 'WeatherSpooms'; el.panel.appendChild(nm);
    }
    measure();
    try {
      if (typeof ResizeObserver !== 'undefined') new ResizeObserver(onResize).observe(el.stage);
      else if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') window.addEventListener('resize', onResize);
    } catch (e) { /* ignore */ }
    return el;
  }

  /* measure(): re-read the stage size. measure(w, h) forces a size (tests); measure(null) clears the override. */
  function measure(w, h) {
    if (w === null) forced = null;
    else if (w > 0 && h > 0) forced = { w: w, h: h };
    var cw = forced ? forced.w : (el && el.stage && el.stage.clientWidth) || 0;
    var ch = forced ? forced.h : (el && el.stage && el.stage.clientHeight) || 0;
    if (!(cw > 0 && ch > 0)) { cw = W; ch = H; }          // hidden sandbox / no layout: 1:1
    var s = Math.max(cw / W, ch / H);                      // "slice": cover
    view = { w: cw, h: ch, s: s, ox: (cw - W * s) / 2, oy: ch - H * s };   // xMidYMax: centred in x, bottom-aligned
    return view;
  }
  function onResize() {
    measure();
    if (S.rig && S.rig.relayout) S.rig.relayout();           // walk offsets are stored in stage units; rewrite them in the new px scale
    if (!camH && (camSt.zoom !== 1) && camSt.on) {          // keep the framing (and its clamps) valid after a resize
      var c = camFor({ zoom: camSt.zoom, on: camSt.on });
      camSt = c; el.camera.style.transform = camStr(c);
    }
  }
  function size() { return { w: view.w, h: view.h, s: view.s, ox: view.ox, oy: view.oy }; }
  function toPx(p) { var q = pt(p); return { x: view.ox + q.x * view.s, y: view.oy + q.y * view.s }; }
  function toStage(p) { return { x: (p.x - view.ox) / view.s, y: (p.y - view.oy) / view.s }; }
  function isPortrait() { return view.w / view.h < 1.3; }
  function maxZoom() { return isPortrait() ? MAXZ.portrait : MAXZ.landscape; }

  /* ---------- marks and anchors (stage space) ---------- */
  function sceneMarks(name) { var d = S.scenes[name == null ? cur : name]; return (d && d.marks) || null; }

  /* Where a cast slot's character stands, in stage px: centre x, feet y, and a px-per-art-unit scale (art is 200x400). */
  function slotGeom(i) {
    var castW = view.w * 0.76, slotW = castW * 0.333, castH = view.h * 0.94;
    var k = Math.min(1.4 * slotW / 200, castH / 400);
    return { cx: (castW - slotW * 3) / 2 + slotW * (i + 0.5), top: view.h - 400 * k, k: k };
  }
  var PARTS = { head: 60, face: 100, chest: 190, hands: 250, feet: 392 };
  function castPoint(who, part) {
    var rp = S.rig && S.rig.anchor ? S.rig.anchor(who, part || 'feet') : null;     // the rig knows its real geometry (Phase 3b)
    if (rp) return rp;
    var g = slotGeom(CAST.indexOf(who)), a = PARTS[part || 'feet'], dx = 0;
    if (part === 'handL') { a = PARTS.hands; dx = -58; }
    else if (part === 'handR') { a = PARTS.hands; dx = 58; }
    else if (a == null) a = PARTS.feet;
    return toStage({ x: g.cx + dx * g.k, y: g.top + a * g.k });
  }
  /* markOf('pike') -> where he stands (feet, stage space); markOf('bin') -> that mark in the current scene; null if unknown. */
  function markOf(name) {
    if (isCast(name)) return castPoint(name, 'feet');
    var m = sceneMarks(), v = m && m[name];
    return v && typeof v === 'object' ? pt(v) : null;
  }
  /* anchor('pike.head' | 'pike.face' | 'pike.chest' | 'pike.handL' | 'pike.feet' | 'bin') -> stage point or null.
     Cast parts come from S.rig.anchor (real pivots / live hand positions); the 200x400 box approximations are the fallback. */
  function anchor(name) {
    var m = /^(\w+)\.(\w+)$/.exec(String(name));
    if (m && isCast(m[1])) {
      var rp = S.rig && S.rig.anchor ? S.rig.anchor(m[1], m[2]) : null;
      if (rp) return rp;
      return PARTS[m[2]] != null || m[2] === 'handL' || m[2] === 'handR' ? castPoint(m[1], m[2]) : null;
    }
    return markOf(name);
  }
  /* A camera / iris target: a who, a mark, 'who.part', an {x,y} in stage space, or nothing. Returns a stage point or null. */
  function resolve(on) {
    if (on == null) return null;
    if (typeof on === 'object') return on.x == null ? null : pt(on);
    if (isCast(on)) return castPoint(on, 'face');
    return anchor(on);
  }
  /* A DOM element's rect in unzoomed stage pixels (undoes the camera), so fx maths stays right while the camera is moved. */
  function rectOf(elm) {
    init();
    var r = elm.getBoundingClientRect(), sr = el.stage.getBoundingClientRect(), z = camSt.zoom || 1;
    return { left: (r.left - sr.left - camSt.tx) / z, top: (r.top - sr.top - camSt.ty) / z, width: r.width / z, height: r.height / z };
  }

  /* ---------- camera ---------- */
  function camStr(c) { return 'translate(' + num(c.tx) + 'px, ' + num(c.ty) + 'px) scale(' + Math.round(c.zoom * 1000) / 1000 + ')'; }
  function isIdent(c) { return Math.abs(c.zoom - 1) < 1e-6 && Math.abs(c.tx) < 1e-6 && Math.abs(c.ty) < 1e-6; }
  var IDENT = { zoom: 1, tx: 0, ty: 0, on: null };

  /* Pure: the clamped camera for { zoom, on }. The target lands at the stage centre; no black edges (translation is
     clamped to the zoomed overhang); zoom <= 1.35 portrait / 1.5 landscape; on portrait the target x stays inside SAFE. */
  function camFor(o) {
    init();
    var z = clamp(+o.zoom || 1, 1, maxZoom());
    var P = resolve(o.on), c;
    if (P) {
      if (isPortrait()) P = { x: clamp(P.x, SAFE.x0, SAFE.x1), y: P.y };
      c = toPx(P);
    } else c = { x: view.w / 2, y: view.h / 2 };
    return {
      zoom: z,
      tx: clamp(view.w / 2 - z * c.x, view.w * (1 - z), 0),
      ty: clamp(view.h / 2 - z * c.y, view.h * (1 - z), 0),
      on: P
    };
  }

  /* cam({ zoom, on, ms, ease, scope, bg }) or cam('reset', { ms }). Returns a Handle. Reduced motion: no camera moves. */
  function cam(arg, o) {
    init();
    var reset = arg === 'reset';
    var p = Object.assign({}, typeof arg === 'object' && arg ? arg : {}, o || {});
    if (A.motion === 'reduced') return A.done('cam');
    if (camH && !camH.done) camH.finish();                 // land the previous move, then start from there
    var to = reset ? IDENT : camFor(p);
    var from = { zoom: camSt.zoom, tx: camSt.tx, ty: camSt.ty };
    if (Math.abs(from.zoom - to.zoom) < 1e-6 && Math.abs(from.tx - to.tx) < 1e-6 && Math.abs(from.ty - to.ty) < 1e-6) return A.done('cam');
    function land() { camSt = to; el.camera.style.transform = isIdent(to) ? '' : camStr(to); }
    var ms = p.ms != null ? p.ms : (reset ? 400 : 600);
    if (!(ms > 0)) { land(); return A.done('cam'); }
    var h = motion(el.camera, [{ transform: camStr(from) }, { transform: camStr(to) }],
      { ms: ms, ease: p.ease || 'inOut', commit: true, scope: p.scope, bg: p.bg, keep: p.keep, label: 'cam' });
    camH = h;
    if (!p.scope) ownTrack(h);
    onSettle(h, function (kind) { if (camH === h) camH = null; if (kind !== 'cancelled') land(); });
    return h;
  }

  /* ---------- shake ---------- */
  function shakeSpec(power) {
    var base = SHAKE[power] || (typeof power === 'number' ? { px: power, ms: 520 } : SHAKE.m);
    var rnd = A.rand('shake:' + (SHAKE[power] ? power : 'n' + base.px));      // seeded: the same power always shakes the same way
    var n = Math.max(4, Math.round(base.ms / 65)), frames = [{ transform: 'translate(0px, 0px)' }], sgn = rnd() < 0.5 ? -1 : 1;
    for (var i = 1; i < n; i++) {
      var amp = base.px * (1 - (i - 1) / n);                                    // decays to nothing
      frames.push({ transform: 'translate(' + num(sgn * amp * (0.55 + 0.45 * rnd())) + 'px, ' + num((rnd() * 2 - 1) * amp * 0.55) + 'px)' });
      sgn = -sgn;
    }
    frames.push({ transform: 'translate(0px, 0px)' });
    return { px: base.px, ms: base.ms, frames: frames };
  }
  /* shake('s' | 'm' | 'l' | px, { scope, bg, ms }). Vestibular: nothing happens when motion is reduced. */
  function shake(power, o) {
    init();
    o = o || {};
    var sp = shakeSpec(power);
    var h = motion(el.shake, sp.frames, { ms: o.ms != null ? o.ms : sp.ms, ease: 'linear', scope: o.scope, bg: o.bg, vestibular: true, label: 'shake' });
    if (!o.scope) ownTrack(h);
    return h;
  }

  /* ---------- flash and lighting (#grade: opacity + background only) ---------- */
  function flash(o) {
    init();
    o = o || {};
    var peak = A.motion === 'full' ? (o.peak != null ? o.peak : 0.85) : 0.3;     // reduced: a short soft pulse
    el.flash.style.background = o.color || '';
    var h = motion(el.flash, [{ opacity: peak }, { opacity: 0 }], { ms: o.ms != null ? o.ms : 350, ease: 'ease-out', scope: o.scope, bg: o.bg, label: 'flash' });
    if (!o.scope) ownTrack(h);
    onSettle(h, function () { el.flash.style.background = ''; });
    return h;
  }

  function spotBg(who) {
    var P = resolve(who) || { x: W / 2, y: H / 2 }, c = toPx(P), k = view.s;
    return 'radial-gradient(circle at ' + num(c.x) + 'px ' + num(c.y) + 'px, rgba(10,5,2,0) 0, rgba(10,5,2,0) ' + num(55 * k) + 'px, rgba(10,5,2,.72) ' + num(190 * k) + 'px)';
  }
  function lightLook(level) {
    if (level === 'dim') return { cls: 'lt-dim' };
    if (level === 'night') return { cls: 'lt-night' };
    var m = /^spot:(.+)$/.exec(level);
    return m ? { cls: 'lt-spot', bg: spotBg(m[1]) } : null;
  }
  function paintLight(level) {
    var lk = lightLook(level);
    el.light.className = 'g-light' + (lk ? ' ' + lk.cls : '');
    el.light.style.background = lk && lk.bg ? lk.bg : '';
  }
  function settleLight() { paintLight(lightLevel); el.light.style.opacity = lightLevel === 'normal' ? '0' : '1'; }

  /* light('normal' | 'dim' | 'night' | 'spot:<who>', { ms }). A cross-fade through dark when switching between two looks. */
  function light(level, o) {
    init();
    o = o || {};
    level = lightLook(level || 'normal') ? level : 'normal';
    if (level === lightLevel) return A.done('light');
    var prev = lightLevel, ms = o.ms != null ? o.ms : 500, steps;
    lightLevel = level;
    function fade(a, b, t) {
      return function () { return motion(el.light, [{ opacity: a }, { opacity: b }], { ms: t, ease: 'inOut', commit: true, scope: o.scope, bg: o.bg, label: 'light' }); };
    }
    function paint() { paintLight(level); el.light.style.opacity = '0'; }
    if (level === 'normal') steps = [fade(1, 0, ms)];
    else if (prev === 'normal') steps = [paint, fade(0, 1, ms)];
    else steps = [fade(1, 0, ms / 2), paint, fade(0, 1, ms / 2)];
    var h = A.seq(steps, o.scope, { bg: o.bg, label: 'light' });
    if (!o.scope) ownTrack(h);
    onSettle(h, settleLight);
    return h;
  }

  /* ---------- grade: the flashback tint + vignette + label ---------- */
  function gradeNow(fb) {
    el.tint.style.opacity = fb ? String(TINT) : '0';
    el.vig.style.opacity = fb ? '1' : '0';
    gradeFb = fb;
  }
  /* Fade the tint and vignette between states; null when nothing changes. */
  function gradeMotion(from, to, ms, scope) {
    if (from === to) return null;
    function pair(elm, a, b) { return motion(elm, [{ opacity: a }, { opacity: b }], { ms: ms, ease: 'inOut', commit: true, scope: scope, label: 'grade' }); }
    var h = A.par([pair(el.tint, from ? TINT : 0, to ? TINT : 0), pair(el.vig, from ? 1 : 0, to ? 1 : 0)], scope, { label: 'grade' });
    onSettle(h, function (kind) { if (kind !== 'cancelled') gradeFb = to; });
    return h;
  }

  /* ---------- scenes and transitions ---------- */
  function layerEls() {
    return Array.prototype.filter.call(el.scene.children, function (c) { return c.classList && c.classList.contains('scene-layer'); });
  }
  function makeLayer(name, def) {
    var d = document.createElement('div');
    d.className = 'scene-layer' + (def && def.flashback ? ' fb' : '');
    d.setAttribute('data-scene', name || '');
    d.innerHTML = def ? def.draw(S.state) : '';
    return d;
  }
  function irisProp() {
    try {
      if (typeof CSS === 'undefined' || !CSS.supports) return null;
      if (CSS.supports('clip-path', 'circle(10px at 0px 0px)')) return 'clipPath';
      if (CSS.supports('-webkit-clip-path', 'circle(10px at 0px 0px)')) return 'webkitClipPath';
    } catch (e) { /* ignore */ }
    return null;
  }
  function clearIris() { el.camera.style.clipPath = ''; el.camera.style.webkitClipPath = ''; }

  /* setScene(name, { trans, ms, force, scope, swap, on }) -> Handle that settles when the new scene is fully in.
     trans: cut | fade | wipe | iris | flashIn | flashOut (default cut). `swap` runs at the moment the new scene replaces the
     old one (under the wipe panel), so cast changes can happen out of sight. Reduced motion turns every non-cut into a
     short fade. Skipping lands on the new scene; cancelling (scope) leaves exactly one valid layer, the new scene. */
  function setScene(name, o) {
    init();
    o = o || {};
    if (!o.force && name === cur) return trans && !trans.done ? trans : A.done('scene');
    try { return changeScene(name, o); }
    catch (e) { warn('setScene', e); try { hardCut(name, o); } catch (e2) { warn('hardCut', e2); } return A.done('scene'); }
  }

  function sceneSide(name, def, fb, o) {
    el.bin.hidden = !(def && def.bin);
    el.tableFront.hidden = !(def && def.table);
    el.stage.classList.toggle('flashback', fb);
    if (def && def.table) el.tableItems.innerHTML = S.scenes.tableItems(S.state);
    if (o.swap) { try { o.swap(); } catch (e) { warn('swap', e); } }
  }
  /* Ambient life (js/ambient.js) belongs to the current scene layer: it (re)starts once a change has landed, stops with the old
     layer, and is held while a transition runs. */
  function ambSync(layer, name) { if (S.ambient) { try { S.ambient.sync(layer, name); } catch (e) { warn('ambient', e); } } }
  function ambHold(b) { if (S.ambient) { try { S.ambient.hold(b); } catch (e) { warn('ambient', e); } } }

  function hardCut(name, o) {
    var def = S.scenes[name], fb = !!(def && def.flashback);
    layerEls().forEach(function (l) { l.remove(); });
    var layer = makeLayer(name, def);
    el.scene.appendChild(layer);
    sceneSide(name, def, fb, o || {});
    cur = name; curFb = fb;
    gradeNow(fb);
    ambSync(layer, name);
  }

  function changeScene(name, o) {
    if (trans && !trans.done) trans.finish();               // land the previous change before starting another
    var def = S.scenes[name], fb = !!(def && def.flashback), kind = o.trans || 'cut', ms = o.ms, scope = o.scope;
    var olds = layerEls();
    if (!olds.length) kind = 'cut';
    if (kind === 'iris' && !irisProp()) kind = 'fade';
    if (kind !== 'cut' && A.motion === 'reduced') { kind = 'fade'; ms = 180; }
    var layer = makeLayer(name, def), wasFb = curFb, st = { swapped: false, fin: false, held: false }, g = null;
    cur = name; curFb = fb;

    function swapNow() {                                    // the new scene replaces the old (hidden by a wipe / flash)
      if (st.swapped) return;
      st.swapped = true;
      olds.forEach(function (l) { l.remove(); });
      if (!layer.parentNode) el.scene.appendChild(layer);
      sceneSide(name, def, fb, o);
    }
    function swapUnder() {                                  // the new scene goes below the old one, which fades away
      if (st.swapped) return;
      st.swapped = true;
      if (!layer.parentNode) el.scene.insertBefore(layer, olds[0] || null);
      sceneSide(name, def, fb, o);
    }
    var under = kind === 'fade' || kind === 'flashOut';
    function finalize() {                                   // idempotent: runs however the transition ends
      if (st.fin) return;
      st.fin = true;
      (under ? swapUnder : swapNow)();
      layerEls().forEach(function (l) { if (l !== layer) l.remove(); });
      el.panel.style.transform = '';
      el.wash.style.opacity = '';
      clearIris();
      gradeNow(fb);
      if (trans === g) trans = null;
      if (st.held) { st.held = false; ambHold(false); }
      ambSync(layer, name);
    }
    function launch(h) {
      g = h; trans = h;
      if (!h.done && !st.held) { st.held = true; ambHold(true); }
      if (h.done) finalize(); else h._on.push(finalize);
      return h;
    }

    if (kind === 'cut') {
      swapNow();
      finalize();
      return A.done('scene:cut');
    }

    var half = ms != null ? ms : 260, tweenOpts = function (extra) { return Object.assign({ scope: scope, label: 'scene:' + kind }, extra); };

    if (kind === 'fade' || kind === 'flashOut') {
      var total = ms != null ? ms : (kind === 'flashOut' ? 600 : 300);
      swapUnder();
      var parts = olds.map(function (l) { return motion(l, [{ opacity: 1 }, { opacity: 0 }], tweenOpts({ ms: total, ease: 'linear', fill: 'forwards' })); });
      var gm = gradeMotion(wasFb, fb, ms != null ? ms : (kind === 'flashOut' ? 500 : 300), scope);
      if (gm) parts.push(gm);
      return launch(A.par(parts, scope, { label: 'scene:' + kind }));
    }

    if (kind === 'wipe') {
      return launch(A.seq([
        function () { return motion(el.panel, [{ transform: 'translateX(-110%)' }, { transform: 'translateX(0%)' }], tweenOpts({ ms: half, ease: 'inOut', commit: true })); },
        function () { swapNow(); gradeNow(fb); return null; },
        function () { return motion(el.panel, [{ transform: 'translateX(0%)' }, { transform: 'translateX(110%)' }], tweenOpts({ ms: half, ease: 'inOut', commit: true })); }
      ], scope, { label: 'scene:wipe' }));
    }

    if (kind === 'iris') {
      var prop = irisProp(), P = resolve(o.on), c = P ? toPx(P) : { x: view.w / 2, y: view.h / 2 };
      var R = Math.ceil(Math.hypot(view.w, view.h));
      var circ = function (r) { var f = {}; f[prop] = 'circle(' + r + 'px at ' + num(c.x) + 'px ' + num(c.y) + 'px)'; return f; };
      var irisMs = ms != null ? ms : 300;
      return launch(A.seq([
        function () { return motion(el.camera, [circ(R), circ(0)], tweenOpts({ ms: irisMs, ease: 'in', commit: true })); },
        function () { swapNow(); gradeNow(fb); return null; },
        function () { return motion(el.camera, [circ(0), circ(R)], tweenOpts({ ms: irisMs, ease: 'out', commit: true })); }
      ], scope, { label: 'scene:iris' }));
    }

    // flashIn: the old scene blurs and whitens, the new (sepia) scene arrives, the white drains and the tint + label come up.
    var total2 = ms != null ? ms : 700, a = Math.round(total2 * 0.43), b = total2 - a;
    return launch(A.seq([
      function () {
        return A.par(olds.map(function (l) { return motion(l, [{ filter: 'blur(0px)' }, { filter: 'blur(6px)' }], tweenOpts({ ms: a, ease: 'in', fill: 'forwards' })); })
          .concat([motion(el.wash, [{ opacity: 0 }, { opacity: 0.95 }], tweenOpts({ ms: a, ease: 'in', commit: true }))]), scope, { label: 'scene:flashIn' });
      },
      function () { swapNow(); gradeNow(false); el.wash.style.opacity = '0.95'; return null; },
      function () {
        var parts2 = [motion(el.wash, [{ opacity: 0.95 }, { opacity: 0 }], tweenOpts({ ms: b, ease: 'out', commit: true }))];
        var gm2 = gradeMotion(false, fb, b, scope);
        if (gm2) parts2.push(gm2);
        return A.par(parts2, scope, { label: 'scene:flashIn' });
      }
    ], scope, { label: 'scene:flashIn' }));
  }

  /* ---------- reset ---------- */
  /* reset(): camera, shake, light, flash and the transition layers back to defaults; any running scene change lands.
     reset({ scene: true }) also empties the stage (tests, a new game). */
  function reset(o) {
    init();
    own.slice().forEach(function (h) { h.cancel(); });
    own = [];
    if (camH && !camH.done) camH.cancel();
    camH = null;
    if (trans && !trans.done) trans.finish();
    trans = null;
    camSt = { zoom: 1, tx: 0, ty: 0, on: null };
    el.camera.style.transform = '';
    clearIris();
    el.shake.style.transform = '';
    lightLevel = 'normal';
    paintLight('normal');
    el.light.style.opacity = '';
    el.flash.style.opacity = ''; el.flash.style.background = '';
    el.wash.style.opacity = '';
    el.panel.style.transform = '';
    if (o && o.scene) {
      layerEls().forEach(function (l) { l.remove(); });
      cur = null; curFb = false;
      el.stage.classList.remove('flashback');
      el.bin.hidden = true; el.tableFront.hidden = true;
      if (S.ambient) S.ambient.stop();
    }
    gradeNow(curFb);
  }

  S.stage = {
    W: W, H: H, SAFE: SAFE, TINT: TINT,
    init: init, measure: measure, size: size, toPx: toPx, toStage: toStage, isPortrait: isPortrait, maxZoom: maxZoom,
    markOf: markOf, anchor: anchor, marks: sceneMarks, rectOf: rectOf, slotGeom: slotGeom,
    camFor: camFor, cam: cam, shake: shake, shakeSpec: shakeSpec, flash: flash, light: light,
    setScene: setScene, reset: reset,
    scene: function () { return cur; },
    state: function () {
      init();
      return { zoom: camSt.zoom, tx: camSt.tx, ty: camSt.ty, scene: cur, flashback: curFb, light: lightLevel, layers: layerEls().length, transitioning: !!(trans && !trans.done) };
    }
  };
})(window.Spooms);
