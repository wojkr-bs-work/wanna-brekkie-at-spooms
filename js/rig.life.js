/* Rig life (ANIMATION_PLAN.md 7.7 and 7.9): the gesture catalogue, the personality idles and the character steps.
   Loads after js/rig.js and js/anim/steps.js.

   Gestures are GESTURES[name](rig, X, opts) -> Handle, run through S.rig.gesture(name, who, opts). They write to offset layers
   (one per gesture instance, see rig.js channels), so they add up with the walk cycle and each other and always restore the rest
   pose when they end, are skipped or are cancelled. Gestures that move an arm's base pose claim that arm: a walk holds both arms
   (the gesture waits for it), an idle gives way. Reduced motion: 'skip' gestures do nothing, 'min' ones keep only the small
   informative parts (face, head, arm), 'keep' ones run as they are.

   Idles are weighted personalities per character, scheduled on the rig scope with a seeded generator; they pause while the
   character talks or runs a story step (+600 ms), when the tab is hidden, when #mg / #title is showing and in reduced motion. */
window.Spooms = window.Spooms || {};
(function (S) {
  'use strict';

  var A = S.anim, R = S.rig, K = R.kit, C = S.chars;
  var n = K.n, clamp = K.clamp, lerp = K.lerp;
  var GEST = {};
  var gid = 0;

  /* ---------- helpers ---------- */
  function pw(p, pts) {                                   // smooth piecewise curve through [t, v] points
    if (p <= pts[0][0]) return pts[0][1];
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1];
      if (p <= b[0]) { var t = (p - a[0]) / ((b[0] - a[0]) || 1); t = t * t * (3 - 2 * t); return a[1] + (b[1] - a[1]) * t; }
    }
    return pts[pts.length - 1][1];
  }
  var HOLD = [[0, 0], [0.2, 1], [0.8, 1], [1, 0]];
  function sgn(v) { return v < 0 ? -1 : 1; }
  function tl(X, ms, f) { return A.js(function (p) { f(p); }, { ms: ms * X.T, ease: 'linear', scope: X.scope, bg: X.bg, label: 'g:' + X.name + ':' + X.r.name }); }
  function wait(X, ms) { return A.wait(ms * X.T, X.scope, { bg: X.bg }); }
  function seq(X, items) { return A.seq(items, X.scope, { bg: X.bg, label: 'g:' + X.name }); }
  function par(X, items) { return A.par(items, X.scope, { bg: X.bg, label: 'g:' + X.name }); }
  function poseTo(X, tgt, ms) { return K.poseTo(X.r, tgt, ms * X.T, { scope: X.scope, bg: X.bg }); }
  function back(X, sides) {
    var t = {};
    (sides || ['L', 'R']).forEach(function (sd) { t[sd] = X.saved[sd]; });
    return poseTo(X, t, 240);
  }
  function sfxAt(X, ms, name, o) {
    return A.after(ms * X.T, function (kind) { if (kind === 'done') K.playSfx(name, o); }, X.scope, { bg: true, label: 'g-sfx:' + name });
  }
  function freeSide(r, pref) {
    var o = pref === 'R' ? 'L' : 'R';
    if (r.state.arms[pref] === 'down') return pref;
    return r.state.arms[o] === 'down' ? o : pref;
  }
  function faceOver(r, f, ms) { var t = K.faceTarget(r, r.state.expr); f(t); return K.morph(r, t, ms); }
  function faceBack(r, ms) { return K.morph(r, K.faceTarget(r, r.state.expr), ms); }
  function ch(X, part, v) { K.chSet(X.r, X.layer, part, v); }
  function ao(X, side, v) { K.aoSet(X.r, X.layer, side, v); }
  function targetOf(at) {                                  // a stage point for a look / point target, or null
    if (at == null) return null;
    if (typeof at === 'object') return at.x != null ? at : null;
    if (!S.stage) return null;
    if (S.rig.ORDER.indexOf(at) >= 0) return S.stage.anchor(at + '.head');
    return S.stage.markOf(at);
  }

  function def(name, meta, fn) { GEST[name] = { name: name, ms: meta.ms || 600, uses: meta.uses || [], red: meta.red || 'keep', idle: !!meta.idle, fn: fn }; }

  /* S.rig.gesture(name, who, { at, times, h, dir, how, n, ms, scale, scope, bg, idle, inWalk }) -> Handle (done for an unknown name
     or a missing character). ms stretches the whole gesture; scale is the accelerated-cue factor. */
  function gesture(name, who, o) {
    var d = GEST[name], r = who && typeof who === 'object' ? who : R.get(who);
    o = o || {};
    if (!d || !r || r.exiting) return A.done('gesture');
    var red = A.motion === 'reduced';
    if (red && d.red === 'skip') return A.done('gesture:' + name);
    var uses = typeof d.uses === 'function' ? d.uses(r, o) : d.uses;
    if (o.inWalk) uses = [];
    var prio = d.idle ? 0 : 1, scope = o.scope || r.scope;
    function begin() {
      var X = { name: name, r: r, layer: 'g' + (++gid) + ':' + name, scope: scope, bg: !!o.bg, o: o, uses: uses,
        T: (o.ms && d.ms ? o.ms / d.ms : 1) * (o.scale || 1), v: red ? 0 : 1, k: red ? 0.4 : 1, side: null,
        saved: { L: K.clonePts(r.arm.L), R: K.clonePts(r.arm.R) } };
      var h = A.toHandle(d.fn(r, X, o)) || A.done('gesture:' + name);
      K.take(r, uses, h, prio, name);
      if (!d.idle) K.track(r, h);
      K.afterSettle(h, function (kind) {
        K.chDrop(r, X.layer);
        if (X.extra) X.extra.forEach(function (e) { K.chDrop(e, X.layer); });
        if (kind === 'cancelled' && r.scope.alive) {
          if (uses.indexOf('armL') >= 0 || uses.indexOf('armR') >= 0) K.poseTo(r, { L: X.saved.L, R: X.saved.R }, 0);
          if (d.face) faceBack(r, 0);
          if (d.cleanup) d.cleanup(r, X);
        } else if (d.cleanup) d.cleanup(r, X);
      });
      return h;
    }
    var bl = K.blocker(r, uses, prio);
    if (bl) return A.seq([function () { return A.toHandle(bl.h.finished); }, begin], scope, { bg: o.bg, label: 'gesture:' + name });
    return begin();
  }

  /* ---------- the catalogue (7.9) ---------- */
  def('nudge', { ms: 220, red: 'min', uses: function (r, o) { return [(R.kit.dirOf(r, o.at) || 1) > 0 ? 'armR' : 'armL']; } }, function (r, X, o) {
    var times = Math.max(1, o.times || 1), dir = K.dirOf(r, o.at) || 1, side = dir > 0 ? 'R' : 'L', other = o.at && R.get(o.at);
    var items = [function () { return poseTo(X, (function () { var t = {}; t[side] = r.sp.poses[side].elbowOut; return t; })(), 110); }];
    if (other && other !== r) { X.extra = [other]; }
    for (var i = 0; i < times; i++) {
      items.push(function () {
        sfxAt(X, 90, 'elbow');
        return tl(X, 220, function (p) {
          var b = Math.sin(Math.PI * p);
          if (X.v) {
            ch(X, 'slot', { x: 6 * dir * b });
            if (other && other !== r) K.chSet(other, X.layer, 'mover', { x: 3 * dir * b, rot: dir * b });
          }
        });
      });
    }
    items.push(function () { return back(X, [side]); });
    return seq(X, items);
  });

  def('sniff', { ms: 660, red: 'min' }, function (r, X) {
    sfxAt(X, 0, 'sniff');
    return tl(X, 660, function (p) {
      var b = Math.sin(Math.PI * ((p * 3) % 1));
      ch(X, 'head', { rot: -6 * b * X.k, y: -2 * b * X.k });
      ch(X, 'nose', { sx: 1 + 0.08 * b, sy: 1 + 0.08 * b });
      K.exSet(r, X.layer, { sniff: b > 0.3 ? 1 : 0 });
    });
  });

  function aimPose(r, at, preferred) {
    var sp = r.sp, side = preferred || 'R', hs = 1, T, ps = sp.pivots, L = C.armLens(r.name, 'R'), reach = (L[0] + L[1]) * 0.96;
    if (at === 'player' || at == null) {
      side = freeSide(r, side);
      var sh = ps['shoulder' + side];
      T = [sh[0] + (side === 'R' ? 14 : -14), sh[1] + reach * 0.62]; hs = 1.04;
    } else {
      var pt = at === 'left' ? { rx: -1, ry: 0 } : at === 'right' ? { rx: 1, ry: 0 } : at === 'up' ? { rx: 0, ry: -1 } : at === 'down' ? { rx: 0, ry: 1 } : null, tr;
      if (pt) { side = pt.rx < 0 ? 'L' : (pt.rx > 0 ? 'R' : freeSide(r, 'R')); tr = [ps['shoulder' + side][0] + pt.rx * 300, ps['shoulder' + side][1] + pt.ry * 300]; }
      else {
        var st = targetOf(at), rp = st ? R.fromStage(r.name, st) : null;
        tr = rp || [side === 'R' ? 200 : 0, 130];
        side = tr[0] < 100 ? 'L' : 'R';
      }
      side = freeSide(r, side);
      var s2 = ps['shoulder' + side], dx = tr[0] - s2[0], dy = tr[1] - s2[1], d = Math.max(1, Math.hypot(dx, dy));
      T = [s2[0] + dx / d * reach, s2[1] + dy / d * reach];
    }
    return { side: side, pose: C.ik(r.name, side, T), hs: hs };
  }
  R.aimPose = aimPose;

  def('point', { ms: 1040, uses: function (r, o) { return ['arm' + aimPose(r, o.at, o.side).side]; } }, function (r, X, o) {
    var a = aimPose(r, o.at, o.side), t = {};
    t[a.side] = a.pose;
    return seq(X, [
      function () { return poseTo(X, t, 200); },
      function () { if (a.hs !== 1) ao(X, a.side, { hs: a.hs }); return wait(X, 600); },
      function () { return back(X, [a.side]); }
    ]);
  });

  def('shrug', { ms: 500, red: 'min' }, function (r, X) {
    return tl(X, 500, function (p) {
      var b = pw(p, HOLD);
      if (X.v) { ao(X, 'L', { dy: -6 * b }); ao(X, 'R', { dy: -6 * b }); }
      ch(X, 'head', { rot: 6 * b * X.k, y: -2 * b * X.k });
      K.boSet(r, X.layer, { L: -0.1 * b, R: -0.1 * b });
    });
  });

  def('jump', { ms: 550, red: 'skip' }, function (r, X, o) {
    var h = o.h != null ? o.h : 1;
    return tl(X, 550, function (p) {
      var u = Math.min(1, p / 0.62), up = Math.sin(Math.PI * u) * (p < 0.62 ? 1 : 0);
      var sy = p < 0.62 ? 1 + 0.06 * up : 1 - 0.07 * Math.sin(Math.PI * clamp((p - 0.62) / 0.25, 0, 1));
      ch(X, 'mover', { y: -15 * h * up, sy: sy, sx: 2 - sy > 1 ? 1 + (sy - 1) * -0.5 : 1 });
    });
  });

  def('flinch', { ms: 300, red: 'min' }, function (r, X) {
    X.face = true;
    return seq(X, [
      function () { faceOver(r, function (t) { t.wide = 1; t.open = 1; t.closed = 0; }, 50); return tl(X, 250, function (p) {
        var b = pw(p, [[0, 0], [0.15, 1], [1, 0]]);
        if (X.v) ch(X, 'mover', { y: 2 * b, sx: 1 - 0.04 * b, sy: 1 - 0.04 * b });
      }); },
      function () { return wait(X, 50); },
      function () { return faceBack(r, 120); }
    ]);
  });
  GEST.flinch.face = true;

  def('laugh', { ms: 900, red: 'min' }, function (r, X) {
    return seq(X, [
      function () { return faceOver(r, function (t) { var l = K.faceTarget(r, 'laugh'); Object.keys(l).forEach(function (k) { t[k] = l[k]; }); t.look = r.gaze != null ? r.gaze : 0; }, 90); },
      function () { return tl(X, 700, function (p) {
        var s = Math.sin(2 * Math.PI * 9 * p * 0.7), e = Math.min(1, p * 8, (1 - p) * 8);
        if (X.v) { ch(X, 'head', { rot: 3 * s * e }); ch(X, 'mover', { rot: 1.2 * s * e }); }
      }); },
      function () { return faceBack(r, 160); }
    ]);
  });
  GEST.laugh.face = true;

  def('nod', { ms: 700 }, function (r, X) {
    var cyc = A.motion === 'reduced' ? 1 : 2;
    return tl(X, 350 * cyc, function (p) {
      var s = Math.sin(2 * Math.PI * cyc * p), e = (1 - Math.cos(2 * Math.PI * cyc * p)) / 2;
      ch(X, 'head', { y: 3.5 * e * X.k, rot: 2 * s * X.k });
    });
  });
  def('shake', { ms: 700, red: 'min' }, function (r, X) {
    var cyc = A.motion === 'reduced' ? 1 : 2;
    return tl(X, 350 * cyc, function (p) { ch(X, 'head', { rot: 6 * Math.sin(2 * Math.PI * cyc * p) * X.k }); });
  });

  def('facepalm', { ms: 1400, uses: function (r) { return ['arm' + freeSide(r, 'R')]; } }, function (r, X) {
    var side = freeSide(r, 'R'), t = {};
    t[side] = r.sp.poses[side].facepalm;
    return seq(X, [
      function () { return par(X, [poseTo(X, t, 260), tl(X, 260, function (p) { ch(X, 'head', { rot: 4 * p * X.k, y: 2 * p * X.k }); })]); },
      function () { ch(X, 'head', { rot: 4 * X.k, y: 2 * X.k }); return wait(X, 900); },
      function () { return par(X, [back(X, [side]), tl(X, 240, function (p) { ch(X, 'head', { rot: 4 * (1 - p) * X.k, y: 2 * (1 - p) * X.k }); })]); }
    ]);
  });

  def('stumble', { ms: 750, red: 'skip', uses: ['armL', 'armR'] }, function (r, X, o) {
    var dir = o.dir || 1, up = { L: r.sp.poses.L.up2, R: r.sp.poses.R.up2 };
    if (!o.quiet) sfxAt(X, 380, 'thud');          // quiet: the story's own sfx step lands the thud
    return par(X, [
      tl(X, 750, function (p) {
        var b = pw(p, [[0, 0], [0.25, 1], [0.6, 0.8], [1, 0]]);
        ch(X, 'mover', { rot: 10 * dir * b, x: 3 * dir * b, sx: 1 + 0.03 * b, sy: 1 + 0.03 * b });
      }),
      seq(X, [function () { return poseTo(X, up, 150); }, function () { return wait(X, 350); }, function () { return back(X); }])
    ]);
  });

  def('lean', { ms: 1100, red: 'skip' }, function (r, X, o) {
    var d = o.dir || 'camera', s = d === 'left' ? -1 : d === 'right' ? 1 : 0;
    return tl(X, 1100, function (p) {
      var b = pw(p, HOLD);
      ch(X, 'mover', s ? { rot: 4 * s * b, x: 3 * s * b } : { sx: 1 + 0.05 * b, sy: 1 + 0.05 * b, y: 1 * b });
    });
  });

  def('squash', { ms: 450, red: 'skip' }, function (r, X) {
    return tl(X, 450, function (p) {
      var b = pw(p, [[0, 0], [0.3, 1], [1, 0]]);
      ch(X, 'mover', { sy: 1 - 0.1 * b, sx: 1 + 0.03 * b });
      ao(X, 'L', { dy: 3 * b }); ao(X, 'R', { dy: 3 * b });
    });
  });

  /* The waiter's crate heave: wind up, then the whole crate tips toward the bin (dir 1 = to the right). */
  def('heave', { ms: 700, red: 'min', uses: ['armL', 'armR'] }, function (r, X, o) {
    var dir = o.dir || 1;
    sfxAt(X, 300, 'thud', { vol: 0.4 });
    return tl(X, 700, function (p) {
      var back = pw(p, [[0, 0], [0.28, 1], [0.42, 0], [1, 0]]), tip = pw(p, [[0.28, 0], [0.5, 1], [0.8, 1], [1, 0]]);
      if (X.v) {
        ch(X, 'propFront', { rot: dir * (-5 * back + 22 * tip), y: 4 * back - 16 * tip, x: dir * 8 * tip });
        ch(X, 'mover', { rot: dir * (-3 * back + 4 * tip), sy: 1 - 0.03 * back });
        ao(X, 'L', { sa: 18 * tip - 6 * back, dy: 2 * back }); ao(X, 'R', { sa: 18 * tip - 6 * back, dy: 2 * back });
      }
      ch(X, 'head', { rot: dir * 2 * tip * X.k });
    });
  });

  def('sigh', { ms: 2000, red: 'min' }, function (r, X) {
    var per = (R.PERIOD && { plonka: 4.2, geeza: 5, pike: 3.1 }[r.name]) || 4;
    if (r.breather && r.breather.style) r.breather.style.animationDuration = (per * 1.8) + 's';
    return tl(X, 2000, function (p) {
      var b = pw(p, [[0, 0], [0.3, 1], [0.7, 1], [1, 0]]);
      if (X.v) { ao(X, 'L', { dy: 4 * b }); ao(X, 'R', { dy: 4 * b }); }
      ch(X, 'head', { rot: 3 * b * X.k, y: 2 * b * X.k });
    });
  });
  GEST.sigh.cleanup = function (r) { if (r.breather && r.breather.style) r.breather.style.animationDuration = ''; };

  function browBuild(r, X, amt, ms) {
    return tl(X, ms, function (p) { K.boSet(r, X.layer, { R: -amt * pw(p, [[0, 0], [0.15, 1], [0.85, 1], [1, 0]]) }); });
  }
  def('brow', { ms: 900 }, function (r, X) { return browBuild(r, X, 0.12, 900); });

  /* Plonka's glasses: adjust (push up the bridge), off / on (they stay off until 'on'). */
  function glassGest(r, X, how) {
    if (!r.part('glasses')) return null;
    var side = freeSide(r, 'L'), h = r.sp.head, t = {}, off = !!r.glassesOff;
    t[side] = C.ik(r.name, side, [h.cx + (side === 'L' ? -1 : 1) * 0.1 * h.r, h.cy - 0.04 * h.r]);
    if ((how === 'off' && off) || (how === 'on' && !off)) return null;
    return seq(X, [
      function () { return poseTo(X, t, 220); },
      function () {
        if (how === 'adjust') return tl(X, 380, function (p) { ch(X, 'glasses', { y: -2 * pw(p, [[0, 0], [0.4, 1], [1, 0.2]]) }); });
        var from = how === 'off' ? 0 : 1, to = 1 - from;
        r.glassesOff = how === 'off';
        return tl(X, 350, function (p) { var b = lerp(from, to, p); K.chSet(r, 'keep', 'glasses', { y: -30 * b, o: 1 - b }); });
      },
      function () { return wait(X, 120); },
      function () { if (how === 'on') K.chDrop(r, 'keep'); return back(X, [side]); }
    ]);
  }
  def('glasses', { ms: 1000, uses: function (r) { return ['arm' + freeSide(r, 'L')]; } }, function (r, X, o) { return glassGest(r, X, o.how || 'adjust'); });

  def('stickTap', { ms: 380 }, function (r, X) {
    if (!r.part('stick') || r.prop === 'ebike') return null;
    sfxAt(X, 210, 'tick', { vol: 0.5 });
    return tl(X, 380, function (p) { ch(X, 'stick', { rot: -6 * pw(p, [[0, 0], [0.3, 1], [0.55, 0], [1, 0]]) }); });
  });

  def('bow', { ms: 1000, red: 'min' }, function (r, X) {
    return tl(X, 1000, function (p) {
      var b = pw(p, [[0, 0], [0.3, 1], [0.7, 1], [1, 0]]);
      ch(X, 'head', { rot: 12 * b * X.k, y: 6 * b * X.k });
      if (X.v) ch(X, 'mover', { sy: 1 - 0.05 * b });
    });
  });

  def('wave', { ms: 1400, uses: function (r) { return ['arm' + freeSide(r, 'R')]; } }, function (r, X) {
    var side = freeSide(r, 'R'), t = {};
    t[side] = r.sp.poses[side].raised;
    return seq(X, [
      function () { return poseTo(X, t, 220); },
      function () { return tl(X, 900, function (p) { ao(X, side, { ea: 18 * Math.sin(2 * Math.PI * 3 * p) * Math.min(1, p * 6, (1 - p) * 6) }); }); },
      function () { return back(X, [side]); }
    ]);
  });

  def('count', { ms: 1000, uses: function (r) { return ['arm' + freeSide(r, 'R')]; } }, function (r, X, o) {
    var side = freeSide(r, 'R'), t = {}, cnt = Math.max(1, o.n || 3), items;
    t[side] = r.sp.poses[side].raised;
    items = [function () { return poseTo(X, t, 200); }];
    for (var i = 0; i < cnt; i++) {
      (function (i) { items.push(function () {
        if (o.onPump) { try { o.onPump(i + 1); } catch (e) { /* ignore */ } }
        return tl(X, 380, function (p) { ao(X, side, { dy: -10 * Math.sin(Math.PI * p) }); });
      }); })(i);
    }
    items.push(function () { return back(X, [side]); });
    return seq(X, items);
  });

  def('tremble', { ms: 1200, red: 'skip' }, function (r, X) {
    var rnd = A.rand('tremble:' + r.name + ':' + gid), steps = 40, jit = [];
    for (var i = 0; i < steps; i++) jit.push([rnd() * 2 - 1, rnd() * 2 - 1]);
    return tl(X, 1200, function (p) {
      var j = jit[Math.min(steps - 1, Math.floor(p * steps))], e = Math.min(1, p * 6, (1 - p) * 6);
      ch(X, 'mover', { xp: j[0] * e, yp: j[1] * e * 0.7 });
    });
  });

  def('shiver', { ms: 900, red: 'skip' }, function (r, X) {
    return tl(X, 900, function (p) {
      var e = pw(p, [[0, 0], [0.15, 1], [0.85, 1], [1, 0]]);
      ch(X, 'mover', { rot: 1.2 * Math.sin(2 * Math.PI * 11 * p) * e });
      ao(X, 'L', { dx: 4 * e }); ao(X, 'R', { dx: -4 * e });
    });
  });

  /* ---------- personality idles (7.7) ---------- */
  var PERSONA = {
    plonka: { iv: [3500, 7000] },
    geeza:  { iv: [6000, 11000] },
    pike:   { iv: [1800, 4000] }
  };
  function armsDown(r, side) { return r.state.arms[side] === 'down'; }
  function lookRestore(r, g) { if (r.gaze === g) r.look(null, { ms: 160 }); }

  def('i:push', { idle: true, ms: 1000, uses: function (r) { return ['arm' + freeSide(r, 'L')]; } }, function (r, X) { return glassGest(r, X, 'adjust'); });
  def('i:smug', { idle: true, ms: 1200 }, function (r, X) {
    return tl(X, 1200, function (p) {
      var b = pw(p, HOLD);
      K.boSet(r, X.layer, { L: -0.08 * b, R: -0.08 * b });
      ch(X, 'head', { rot: -3 * b, y: -2 * b });
    });
  });
  def('i:lean', { idle: true, ms: 1800 }, function (r, X) {
    return tl(X, 1800, function (p) {
      var b = pw(p, [[0, 0], [0.25, 1], [0.75, 1], [1, 0]]);
      ch(X, 'mover', { rot: 2 * b }); ch(X, 'stick', { rot: 3 * b });
    });
  });
  /* condensation: one droplet runs down the glass (S.fx.drip) */
  function glassDrip(r, X, at) {
    return A.after(at * X.T, function (kind) {
      if (kind !== 'done' || !S.fx || !S.fx.drip || !r.scope.alive) return;
      var h = S.fx.px(r.name + '.handR');
      S.fx.drip({ at: { sx: h.x - 4, sy: h.y - 18 }, scope: r.scope, dist: 22 });
    }, X.scope, { bg: true, label: 'g-drip' });
  }
  def('i:roll', { idle: true, ms: 1700 }, function (r, X) {
    glassDrip(r, X, 450); glassDrip(r, X, 1500);
    return tl(X, 1700, function (p) {
      var b = pw(p, [[0, 0], [0.15, 1], [0.5, -1], [0.85, 1], [1, 0]]);
      ch(X, 'propR', { rot: 6 * b });
    });
  });
  GEST['i:roll'].cleanup = function (r) { if (r.part('propR') && r.parts.propR.removeAttribute) { r.parts.propR.removeAttribute('transform'); if (r.parts.propR._rv) delete r.parts.propR._rv.transform; } };
  def('i:sniff', { idle: true, ms: 700 }, function (r, X) {
    if (A.rand() < 0.15) sfxAt(X, 0, 'sniff', { vol: 0.25 });
    return tl(X, 700, function (p) { var b = Math.sin(Math.PI * ((p * 2) % 1)); ch(X, 'nose', { sx: 1 + 0.06 * b, sy: 1 + 0.06 * b }); });
  });
  def('i:bell', { idle: true, ms: 900, uses: ['armR'] }, function (r, X) {
    sfxAt(X, 250, 'bell', { vol: 0.5 });
    return tl(X, 900, function (p) { ao(X, 'R', { dy: -3 * Math.sin(Math.PI * ((p * 2) % 1)) * pw(p, HOLD) }); ch(X, 'propFront', { x: 1.5 * Math.sin(Math.PI * 4 * p) * pw(p, HOLD) }); });
  });

  def('i:bin', { idle: true, ms: 2000, red: 'skip' }, function (r, X) {
    var g = null;
    return seq(X, [
      function () { var h = r.look('bin', { ms: 400 }); g = r.gaze; return h; },
      function () { return wait(X, 1200); },
      function () { lookRestore(r, g); return wait(X, 350); }
    ]);
  });
  def('i:cross', { idle: true, ms: 4600, uses: ['armL', 'armR'] }, function (r, X) {
    var t = { L: r.sp.poses.L.crossed, R: r.sp.poses.R.crossed };
    return seq(X, [function () { return poseTo(X, t, 300); }, function () { return wait(X, 4000); }, function () { return back(X); }]);
  });
  def('i:blink', { idle: true, ms: 1600 }, function (r, X) {
    r.noBlink = true;
    return tl(X, 1600, function (p) { r.blink = 0.85 * pw(p, [[0, 0], [0.12, 1], [0.88, 1], [1, 0]]); K.renderEyes(r); });
  });
  GEST['i:blink'].cleanup = function (r) { r.noBlink = false; r.blink = 0; K.renderEyes(r); };
  def('i:sip', { idle: true, ms: 1900, uses: ['armR'] }, function (r, X) {
    var h = r.sp.head, lay = r.lay.L, t = { R: C.ik(r.name, 'R', [h.cx + 7, lay.mouthY + 12]) };
    return seq(X, [function () { return poseTo(X, t, 400); }, function () { return wait(X, 800); }, function () { return back(X, ['R']); }]);
  });

  def('i:shift', { idle: true, ms: 1400 }, function (r, X) {
    var s = A.rand() < 0.5 ? -1 : 1;
    return tl(X, 1400, function (p) { var b = pw(p, [[0, 0], [0.3, 1], [0.7, 1], [1, 0]]); ch(X, 'mover', { x: 2 * s * b, rot: 1.5 * s * b }); });
  });
  def('i:glances', { idle: true, ms: 1900 }, function (r, X) {
    var items = [], dirs = [1, -1, 1];
    dirs.forEach(function (d) { items.push(function () { r.look(d, { ms: 100 }); return wait(X, 520); }); });
    items.push(function () { r.look(null, { ms: 120 }); return wait(X, 100); });
    return seq(X, items);
  });
  GEST['i:glances'].cleanup = function (r) { if (r.gaze === 1 || r.gaze === -1) r.look(null, { ms: 0 }); };
  def('i:pocket', { idle: true, ms: 1700, uses: ['armR'] }, function (r, X) {
    var t = { R: r.sp.poses.R.pocket };
    return seq(X, [function () { return poseTo(X, t, 280); },
      function () { return tl(X, 700, function (p) { ao(X, 'R', { dy: 3 * Math.abs(Math.sin(Math.PI * 2 * p)) }); }); },
      function () { return back(X, ['R']); }]);
  });
  def('i:hop', { idle: true, ms: 380 }, function (r, X) {
    return tl(X, 380, function (p) { var b = Math.sin(Math.PI * p); ch(X, 'mover', { y: -6 * b, sy: 1 + 0.03 * b }); });
  });
  def('i:collar', { idle: true, ms: 1400, uses: ['armR'] }, function (r, X) {
    var h = r.sp.head, t = { R: C.ik(r.name, 'R', [h.cx + 14, h.cy + h.r * 1.15]) };
    return seq(X, [function () { return poseTo(X, t, 300); },
      function () { return tl(X, 500, function (p) { ao(X, 'R', { dy: -2 * Math.sin(Math.PI * p) }); }); },
      function () { return back(X, ['R']); }]);
  });
  def('i:tremble', { idle: true, ms: 1000, red: 'skip' }, function (r, X, o) { return GEST.tremble.fn(r, X, o); });

  var IDLES = {
    plonka: [
      { id: 'i:roll', w: 6, ok: function (r) { return r.prop === 'glass'; }, only: true },
      { id: 'i:push', w: 3, ok: function (r) { return armsDown(r, 'L') && r.prop !== 'menu' && r.prop !== 'ebike'; } },
      { id: 'i:smug', w: 3, ok: function () { return true; } },
      { id: 'i:lean', w: 2, ok: function (r) { return r.prop !== 'ebike' && !!r.part('stick'); } },
      { id: 'i:sniff', w: 1, ok: function () { return true; } },
      { id: 'i:bell', w: 2, ok: function (r) { return r.prop === 'ebike'; } }
    ],
    geeza: [
      { id: 'i:brow', w: 4, ok: function () { return true; } },
      { id: 'i:bin', w: 2, ok: function () { var m = S.stage && S.stage.marks && S.stage.marks(); return !!(m && m.bin); } },
      { id: 'i:cross', w: 1, ok: function (r) { return S.stage && S.stage.scene() === 'table' && !r.prop && armsDown(r, 'L') && armsDown(r, 'R'); } },
      { id: 'i:blink', w: 2, ok: function () { return true; } },
      { id: 'i:sip', w: 3, ok: function (r) { return r.prop === 'cup' && r.state.arms.R === 'hold'; } }
    ],
    pike: [
      { id: 'i:tremble', w: 10, ok: function (r) { return r.state.expr === 'nervous'; } },
      { id: 'i:shift', w: 4, ok: function () { return true; } },
      { id: 'i:glances', w: 3, ok: function () { return true; } },
      { id: 'i:pocket', w: 2, ok: function (r) { return armsDown(r, 'R') && !r.prop; } },
      { id: 'i:hop', w: 2, ok: function (r) { return r.state.expr === 'happy' || r.state.expr === 'laugh'; } },
      { id: 'i:collar', w: 2, ok: function (r) { return armsDown(r, 'R') && !r.prop; } }
    ]
  };
  def('i:brow', { idle: true, ms: 900 }, function (r, X) { return browBuild(r, X, 0.12, 900); });

  function idleReady(r) {
    var now = A.clock.now();
    return R.idleEnabled !== false && r.idleMode !== 'off' && !A.hidden && A.motion === 'full' && !K.covered() && !r.talker && !r.exiting && !r.walk && r.actN === 0 &&
      now - r.actEnd >= 600 && !Object.keys(r.claims).length && r.cur.closed < 0.5;
  }
  function pick(r) {
    var list = (IDLES[r.name] || []).filter(function (e) { return e.ok(r); });
    var only = list.filter(function (e) { return e.only; });
    if (only.length) list = only;
    var tot = 0;
    list.forEach(function (e) { tot += e.w; });
    if (!tot) return null;
    var v = r.irand() * tot;
    for (var i = 0; i < list.length; i++) { v -= list[i].w; if (v <= 0) return list[i]; }
    return list[list.length - 1];
  }
  function nextIdle(r, frac) {
    K.cancel(r.idleH); r.idleH = null;
    if (!r.scope.alive || !PERSONA[r.name]) return;
    var iv = PERSONA[r.name].iv, mult = r.idleMode === 'calm' ? 2 : (r.idleMode === 'busy' ? 0.5 : 1);
    var d = (iv[0] + r.irand() * (iv[1] - iv[0])) * mult * (frac || 1);
    r.idleH = A.after(d, function () {
      r.idleH = null;
      if (!r.scope.alive) return;
      if (idleReady(r)) {
        var e = pick(r);
        if (e) {
          var h = gesture(e.id, r.name, { idle: true, bg: true });
          r.stats.idles = (r.stats.idles || 0) + 1;
          r.idleG = h;
          r.lastIdle = e.id;
          if (h && !h.done) { K.afterSettle(h, function () { nextIdle(r); }); return; }
        }
        nextIdle(r);
      } else nextIdle(r, 0.35);
    }, r.scope, { real: true, bg: true, label: 'idle-wait:' + r.name });
  }
  R.hooks.create = function (r) {
    r.irand = A.rand('idle:' + r.name + ':' + (A.idleSeed || ''));
    nextIdle(r);
  };

  /* ---------- steps ---------- */
  var ST = A.steps;
  var AT_WORDS = ['player', 'bin', 'left', 'right', 'up', 'down', 'self', 'center', 'front', 'camera', 'none'];
  function knownAt(at) {
    if (at == null || typeof at === 'object' || typeof at === 'number') return true;
    if (AT_WORDS.indexOf(at) >= 0 || R.ORDER.indexOf(at) >= 0) return true;
    return Object.keys(S.scenes || {}).some(function (k) { var m = S.scenes[k] && S.scenes[k].marks; return !!(m && m[at]); });
  }
  function gopts(st, ctx) {
    var o = { at: st.at, quiet: st.quiet, times: st.times, h: st.h, dir: st.dir, how: st.how, n: st.n, side: st.side, ms: st.ms, scale: ctx.scale, scope: ctx.scope, bg: ctx.bg };
    return o;
  }
  Object.keys(GEST).forEach(function (name) {
    if (GEST[name].idle) return;
    var prev = ST.registry[name];
    ST.define(name, function (st, ctx) {
      if (name === 'shake' && !st.who && prev) return prev.fn(st, ctx);              // the stage shake keeps the name; with a who it is a head shake
      if (name === 'jump' && !st.who && prev) return prev.fn(st, ctx);
      return gesture(name, st.who, gopts(st, ctx));
    }, { when: 'with', check: function (st, report) {
      if (!st.who && name !== 'shake') report(name + ' needs a who');
      if (st.at != null && !knownAt(st.at)) report('unknown target "' + st.at + '"');
    } });
  });
  function touchWho(who) { var r = R.get(who); if (r) K.touch(r); return r; }
  ST.define('walk', function (st, ctx) {
    return R.walk(st.who, st.to, { style: st.style, ms: st.ms != null ? st.ms * ctx.scale : undefined, scope: ctx.scope, bg: ctx.bg });
  }, { when: 'before', check: function (st, report) {
    if (st.to == null) report('walk needs a target (to)');
    else if (typeof st.to === 'string' && !knownAt(st.to) && st.to !== 'home') report('unknown walk target "' + st.to + '"');
    if (st.style && !R.STYLES[st.style]) report('unknown walk style "' + st.style + '"');
  } });
  ST.define('enter', function (st, ctx) {
    var E = S.engine, cast = E.getCast();
    if (cast[st.who]) return null;
    E.setCast(Object.assign({}, (function () { var o = {}; o[st.who] = st.spec || 'neutral'; return o; })()), true, { ctx: 'instant' });
    return R.enter(st.who, { from: st.from || 'left', style: st.style, ms: st.ms != null ? st.ms * ctx.scale : undefined, scope: ctx.scope, bg: ctx.bg });
  }, { when: 'before', check: function (st, report) { if (st.from && ['left', 'right', 'door', 'fade', 'below'].indexOf(st.from) < 0) report('unknown enter side "' + st.from + '"'); } });
  ST.define('exit', function (st, ctx) {
    var E = S.engine, r = R.get(st.who);
    if (!r || !E.getCast()[st.who]) return null;
    var o = {}; o[st.who] = null;
    E.setCast(o, true, { ctx: 'line', exitTo: st.to, exitStyle: st.style, exitMs: st.ms != null ? st.ms * ctx.scale : undefined, exitScope: ctx.scope, exitBg: ctx.bg });
    return r.exiting || null;
  }, { when: 'before' });
  ST.define('expr', function (st, ctx) {
    var r = touchWho(st.who);
    if (!r) return null;
    if (S.engine && S.engine.getCast()[st.who]) S.engine.setExpr(st.who, st.e, st.ms != null ? st.ms * ctx.scale : undefined); else r.expr(st.e, { ms: st.ms });
    return r.faceH;
  }, { check: function (st, report) { if (S.EXPRESSIONS && S.EXPRESSIONS.indexOf(st.e) < 0) report('unknown expression "' + st.e + '"'); } });
  ST.define('look', function (st) {
    var r = touchWho(st.who);
    return r ? r.look(st.at === undefined ? null : st.at, { ms: st.ms, head: st.head }) : null;
  }, { check: function (st, report) { if (st.at != null && !knownAt(st.at)) report('unknown look target "' + st.at + '"'); } });
  ST.define('pose', function (st, ctx) {
    var r = touchWho(st.who);
    if (!r) return null;
    var a = st.arms, t = {};
    if (a === 'point' && st.at) { var ap = aimPose(r, st.at); t[ap.side] = ap.pose; }
    else if (typeof a === 'string') { t.L = r.sp.poses.L[a]; t.R = r.sp.poses.R[a]; }
    else if (a && typeof a === 'object') { t.L = a.L && (typeof a.L === 'string' ? r.sp.poses.L[a.L] : a.L); t.R = a.R && (typeof a.R === 'string' ? r.sp.poses.R[a.R] : a.R); }
    if (typeof a === 'string') { r.state.arms.L = a; r.state.arms.R = a; }
    return K.poseTo(r, t, (st.ms != null ? st.ms : 280) * ctx.scale, { scope: ctx.scope, bg: ctx.bg, keep: st.keep });
  }, { check: function (st, report) {
    if (typeof st.arms === 'string' && !SPEC_HAS(st.arms)) report('unknown arm pose "' + st.arms + '"');
  } });
  function SPEC_HAS(name) { return ['plonka', 'geeza', 'pike'].some(function (k) { return !!C.spec[k].poses.R[name]; }); }
  ST.define('prop', function (st) {
    var r = touchWho(st.who);
    if (!r) return null;
    var how = /^(pop|swap|none|drop|throw|pass:\w+)$/.test(st.how || '') ? st.how : (st.how ? 'pop' : undefined);
    if (S.engine && S.engine.getCast()[st.who]) S.engine.setProp(st.who, st.prop || '', how, st.ms); else r.apply(r.state.expr + (st.prop ? '|' + st.prop : ''), { how: how, ms: st.ms });
    return r.propH || null;
  });
  ST.define('idle', function (st) {
    R.setIdle(st.who, st.mode || 'on');
    return null;
  }, { check: function (st, report) { if (['on', 'off', 'calm', 'busy'].indexOf(st.mode || 'on') < 0) report('idle mode must be on, off, calm or busy'); } });

  /* ---------- public API ---------- */
  R.GESTURES = GEST;
  R.gesture = gesture;
  R.gestureNames = function () { return Object.keys(GEST).filter(function (k) { return !GEST[k].idle; }); };
  R.idleNames = function () { return Object.keys(GEST).filter(function (k) { return GEST[k].idle; }); };
  R.IDLES = IDLES;
  R.setIdle = function (who, mode) {
    (who ? [who] : R.names()).forEach(function (k) {
      var r = R.get(k);
      if (!r) return;
      r.idleMode = mode;
      if (mode === 'off') { K.cancel(r.idleH); r.idleH = null; } else nextIdle(r);
    });
  };
  R.resetIdle = function () { R.names().forEach(function (k) { var r = R.get(k); if (r && r.idleMode !== 'on') { r.idleMode = 'on'; nextIdle(r); } }); };
  R.idleTick = function (who) { var r = R.get(who); return r && idleReady(r); };
})(window.Spooms);
