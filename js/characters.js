/* Code-drawn cartoon characters. Each draws into a 200x400 viewBox, feet at ~y390.
   Spec string: "expression" or "expression|prop" (props: glass, cup, muffin, carton, pint, menu, ebike, tongs, cups3 (Pike, the Don't Spill It mini-game)).

   Built from part builders (ANIMATION_PLAN.md 7.1): every character is a tree of <g data-part="..."> groups (no ids, so
   the SVG can be cloned or drawn twice). The geometry that makes expressions morphable (unified mouth/brow/eye shapes,
   arm poses, pivots, colours) is exported on S.chars.geom and S.chars.spec for the rig (Phase 3b).
   Legacy API: S.chars.draw(name, spec) and S.chars.waiter() return a full static SVG string, as before. */
window.Spooms = window.Spooms || {};
(function (S) {
  'use strict';

  var INK = '#2b1a12';
  function n(v) { return Math.round(v * 100) / 100; }

  var EX = {
    neutral:  { eye: 'open',   brow: 'flat',    mouth: 'line' },
    happy:    { eye: 'open',   brow: 'up',      mouth: 'smile' },
    laugh:    { eye: 'closed', brow: 'up',      mouth: 'laugh' },
    grin:     { eye: 'open',   brow: 'up',      mouth: 'grin' },
    shocked:  { eye: 'wide',   brow: 'high',    mouth: 'o' },
    annoyed:  { eye: 'lid',    brow: 'angry',   mouth: 'flatdown' },
    smug:     { eye: 'lid',    brow: 'smug',    mouth: 'smirk' },
    sniff:    { eye: 'closed', brow: 'up',      mouth: 'small', extra: 'sniff' },
    nervous:  { eye: 'open',   brow: 'worried', mouth: 'wavy', extra: 'sweat' },
    rant:     { eye: 'wide',   brow: 'angry',   mouth: 'shout', extra: 'red' },
    deadpan:  { eye: 'lid',    brow: 'flat',    mouth: 'line' },
    bliss:    { eye: 'closed', brow: 'up',      mouth: 'smile' },
    sad:      { eye: 'open',   brow: 'worried', mouth: 'frown' },
    confused: { eye: 'open',   brow: 'smug',    mouth: 'wavy', extra: 'q' },
    lookL:    { eye: 'lid',    brow: 'angry',   mouth: 'flatdown', look: -1 },
    lookR:    { eye: 'lid',    brow: 'angry',   mouth: 'flatdown', look: 1 },
    grim:     { eye: 'lid',    brow: 'flat',    mouth: 'frown', extra: 'bags' }
  };
  S.EXPRESSIONS = Object.keys(EX);

  /* =====================================================================
     GEOMETRY (shared by the static builders here and by the rig's morphs)
     ===================================================================== */

  /* ---------- eyes ---------- */
  /* State: open 1 = lid raised (no lid shown), 0.5 = half lid (today's "lid" look), 0 = fully down;
     wide 0|1; closedArc 0|1 (today's "closed": upward arc, the white and pupil are hidden); look -1..1. */
  var EYE = {
    open:   { open: 1,   wide: 0, closedArc: 0 },
    wide:   { open: 1,   wide: 1, closedArc: 0 },
    lid:    { open: 0.5, wide: 0, closedArc: 0 },
    closed: { open: 0,   wide: 0, closedArc: 1 }
  };
  function eyeState(type, look) {
    var b = EYE[type] || EYE.open;
    return { open: b.open, wide: b.wide, closedArc: b.closedArc, look: look || 0 };
  }
  /* The lid is the part of the (slightly enlarged) eye ellipse above a chord at height yb:
     open 1 -> chord at the top (nothing), 0.5 -> through the centre, 0 -> at the bottom. */
  function lidGeom(x, y, r, open) {
    var rx = r * 0.15 * 1.15, ry = r * 0.17 * 1.15;
    open = Math.max(0, Math.min(1, open));
    var yb = y + (1 - 2 * open) * ry, t = (yb - y) / ry;
    var hw = rx * Math.sqrt(Math.max(0, 1 - t * t));
    return {
      d: 'M' + n(x - hw) + ' ' + n(yb) + ' A' + n(rx) + ' ' + n(ry) + ' 0 ' + (yb > y ? 1 : 0) + ' 1 ' + n(x + hw) + ' ' + n(yb) + ' Z',
      lineD: 'M' + n(x - hw) + ' ' + n(yb) + ' L' + n(x + hw) + ' ' + n(yb),
      sw: n(r * 0.05)
    };
  }
  function eyeGeom(x, y, r, st) {
    var rx = r * 0.15, ry = r * 0.17;
    var wrx = st.wide ? r * 0.18 : rx, wry = st.wide ? r * 0.22 : ry, pr = st.wide ? r * 0.065 : r * 0.085;
    var lid = lidGeom(x, y, r, st.open);
    var closed = st.closedArc ? 1 : 0;
    return {
      white: { cx: n(x), cy: n(y), rx: n(wrx), ry: n(wry), sw: n(r * 0.03), opacity: closed ? 0 : 1 },
      pupil: { dx: n(st.look * wrx * 0.45), cx: n(x), cy: n(y + r * 0.02), r: n(pr),
               gx: n(x + pr * 0.35), gy: n(y - pr * 0.25), gr: n(pr * 0.32), opacity: closed ? 0 : 1 },
      lid: { d: lid.d, lineD: lid.lineD, sw: lid.sw, opacity: (!closed && st.open < 1) ? 1 : 0 },
      closedArc: { d: 'M' + n(x - rx) + ' ' + n(y + r * 0.03) + ' Q' + n(x) + ' ' + n(y - ry * 1.2) + ' ' + n(x + rx) + ' ' + n(y + r * 0.03),
                   sw: n(r * 0.06), opacity: closed }
    };
  }

  /* ---------- brows: always "M ox oy L ix iy" ---------- */
  var BROW = {
    flat: [0, 0], up: [-0.05, -0.06], high: [-0.15, -0.13], angry: [0.09, -0.05], worried: [-0.09, 0.04]
  };
  /* side -1 = left brow, +1 = right; x = eye centre x; by = brow base y. */
  function browShape(type, side, x, by, r) {
    var d;
    if (type === 'smug') d = side < 0 ? [0.04, 0.04] : [-0.12, -0.1];
    else d = BROW[type] || BROW.flat;
    var ix = x - side * r * 0.06, ox = x + side * r * 0.21;
    var nums = [n(ox), n(by + d[1] * r), n(ix), n(by + d[0] * r)];
    return { nums: nums, d: browD(nums), sw: n(r * 0.08) };
  }
  function browD(nums) { return 'M' + nums[0] + ' ' + nums[1] + ' L' + nums[2] + ' ' + nums[3]; }

  /* ---------- mouth: ONE closed path, M + 4 cubic segments + Z = 26 numbers ---------- */
  var KAPPA = 0.5523;
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  function lineSeg(a, b) { return [mix(a, b, 1 / 3), mix(a, b, 2 / 3), b]; }
  function quadSeg(p0, q, p1) { return [mix(p0, q, 2 / 3), mix(p1, q, 2 / 3), p1]; }
  function quadHalves(p0, q, p1) {   // a quad split at t = .5 into two cubic segments
    var a = mix(p0, q, 0.5), b = mix(q, p1, 0.5), m = mix(a, b, 0.5);
    return [quadSeg(p0, a, m), quadSeg(m, b, p1)];
  }
  function lineHalves(a, b) { var m = mix(a, b, 0.5); return [lineSeg(a, m), lineSeg(m, b)]; }
  function rev(seg, from) { return [seg[1], seg[0], from]; }
  /* upper lip = two segments p0 -> p1 -> p2; the lower lip is the next two, back to p0. */
  function closed2(p0, up, lowSegs) {
    var low = lowSegs || [rev(up[1], up[0][2]), rev(up[0], p0)];
    return { p0: p0, segs: [up[0], up[1], low[0], low[1]] };
  }
  function ellipseSegs(cx, cy, rx, ry) {
    var kx = KAPPA * rx, ky = KAPPA * ry, p0 = [cx - rx, cy];
    return { p0: p0, segs: [
      [[cx - rx, cy - ky], [cx - kx, cy - ry], [cx, cy - ry]],
      [[cx + kx, cy - ry], [cx + rx, cy - ky], [cx + rx, cy]],
      [[cx + rx, cy + ky], [cx + kx, cy + ry], [cx, cy + ry]],
      [[cx - kx, cy + ry], [cx - rx, cy + ky], p0]
    ] };
  }
  function flatten(m) {
    var out = [m.p0[0], m.p0[1]];
    m.segs.forEach(function (s) { out.push(s[0][0], s[0][1], s[1][0], s[1][1], s[2][0], s[2][1]); });
    return out.map(n);
  }
  function mouthD(nums) {
    var s = 'M' + nums[0] + ' ' + nums[1];
    for (var i = 2; i < 26; i += 6) {
      s += ' C' + nums[i] + ' ' + nums[i + 1] + ' ' + nums[i + 2] + ' ' + nums[i + 3] + ' ' + nums[i + 4] + ' ' + nums[i + 5];
    }
    return s + ' Z';
  }
  /* -> { nums: [26], fill, stroke, sw, teeth: 0|1, tongue: 0|1 } ; (cx, my) = mouth centre, r = head radius */
  function mouthShape(type, cx, my, r) {
    var w = r * 0.3;
    function P(dx, dy) { return [cx + dx, my + dy]; }
    var m, fill = 'none', sw = r * 0.06, teeth = 0, tongue = 0, a, b, q;
    switch (type) {
      case 'smile':    m = closed2(a = P(-w, -r * 0.04), quadHalves(a, P(0, r * 0.24), P(w, -r * 0.04))); break;
      case 'frown':    m = closed2(a = P(-w * 0.8, r * 0.08), quadHalves(a, P(0, -r * 0.1), P(w * 0.8, r * 0.08))); break;
      case 'flatdown': m = closed2(a = P(-w * 0.6, r * 0.02), quadHalves(a, P(0, -r * 0.03), P(w * 0.6, r * 0.05))); break;
      case 'smirk':    m = closed2(a = P(-w * 0.5, r * 0.04), quadHalves(a, P(r * 0.05, r * 0.1), P(w * 0.85, -r * 0.08))); break;
      case 'wavy':
        a = P(-w * 0.7, 0); b = P(0, 0);
        m = closed2(a, [quadSeg(a, P(-w * 0.35, -r * 0.07), b), quadSeg(b, P(w * 0.35, r * 0.07), P(w * 0.7, 0))]);
        break;
      case 'laugh':
      case 'grin':
        a = P(-w, type === 'laugh' ? -r * 0.05 : -r * 0.03); b = P(w, type === 'laugh' ? -r * 0.05 : -r * 0.03);
        q = P(0, type === 'laugh' ? r * 0.42 : r * 0.3);
        var h = quadHalves(a, q, b);
        m = closed2(a, lineHalves(a, b), [rev(h[1], h[0][2]), rev(h[0], a)]);
        fill = type === 'laugh' ? '#7a1f1f' : '#fff'; sw = r * 0.05;
        if (type === 'laugh') tongue = 1; else teeth = 1;
        break;
      case 'o':
        m = ellipseSegs(cx, my + r * 0.04, r * 0.1, r * 0.14); fill = '#5a1515'; sw = r * 0.04; break;
      case 'small':
        m = ellipseSegs(cx, my, r * 0.06, r * 0.05); fill = '#5a1515'; sw = 0; break;
      case 'shout':
        var TL = P(-w * 0.8, -r * 0.06), TR = P(w * 0.8, -r * 0.06), BR = P(w * 0.5, r * 0.28), BL = P(-w * 0.5, r * 0.28);
        m = { p0: TL, segs: [lineSeg(TL, TR), lineSeg(TR, BR), lineSeg(BR, BL), lineSeg(BL, TL)] };
        fill = '#7a1f1f'; sw = r * 0.05; break;
      default:         m = closed2(a = P(-w * 0.6, 0), lineHalves(a, P(w * 0.6, 0)));
    }
    return { nums: flatten(m), fill: fill, stroke: INK, sw: n(sw), teeth: teeth, tongue: tongue };
  }
  /* Geometry of the two optional mouth children (always built, shown through opacity). */
  function mouthExtras(cx, my, r) {
    var w = r * 0.3;
    return {
      teeth: { d: 'M' + n(cx - w * 0.9) + ' ' + n(my + r * 0.04) + ' L' + n(cx + w * 0.9) + ' ' + n(my + r * 0.04), sw: n(r * 0.03) },
      tongue: { cx: n(cx), cy: n(my + r * 0.2), rx: n(w * 0.45), ry: n(r * 0.07), fill: '#e8737a' }
    };
  }

  /* ---------- face layout ---------- */
  function layout(head, mouthK) {
    var cx = head.cx, cy = head.cy, r = head.r, ey = cy - r * 0.06;
    return {
      eyeDX: r * 0.36, eyeY: ey, browY: ey - r * 0.3,
      mouthY: cy + r * (mouthK == null ? 0.5 : mouthK),
      noseD: 'M' + n(cx - r * 0.02) + ' ' + n(cy + r * 0.04) + ' Q' + n(cx + r * 0.15) + ' ' + n(cy + r * 0.21) + ' ' + n(cx - r * 0.03) + ' ' + n(cy + r * 0.25),
      noseSw: n(r * 0.06)
    };
  }

  /* ---------- extras (all present, opacity 0 unless active) ---------- */
  function extraParts(cx, cy, r, active) {
    function o(k) { return active === k ? 1 : 0; }
    function g(k, inner) { return '<g data-part="' + k + '" opacity="' + o(k) + '">' + inner + '</g>'; }
    return '<g data-part="extras">' +
      g('sweat', '<path d="M' + n(cx + r * 0.82) + ' ' + n(cy - r * 0.5) + ' q' + n(r * 0.12) + ' ' + n(r * 0.2) + ' 0 ' + n(r * 0.28) + ' q' + n(-r * 0.12) + ' ' + n(-r * 0.08) + ' 0 ' + n(-r * 0.28) + 'z" fill="#8fd3ff" stroke="#3a87b8" stroke-width="1.2"/>') +
      g('red', '<ellipse cx="' + n(cx - r * 0.55) + '" cy="' + n(cy + r * 0.25) + '" rx="' + n(r * 0.18) + '" ry="' + n(r * 0.1) + '" fill="#ff3b3b" opacity=".45"/>' +
        '<ellipse cx="' + n(cx + r * 0.55) + '" cy="' + n(cy + r * 0.25) + '" rx="' + n(r * 0.18) + '" ry="' + n(r * 0.1) + '" fill="#ff3b3b" opacity=".45"/>' +
        '<path d="M' + n(cx + r * 0.6) + ' ' + n(cy - r * 0.95) + ' l' + n(r * 0.12) + ' ' + n(r * 0.12) + ' m' + n(-r * 0.12) + ' 0 l' + n(r * 0.12) + ' ' + n(-r * 0.12) + '" fill="none" stroke="#d11" stroke-width="' + n(r * 0.06) + '" stroke-linecap="round"/>') +
      g('sniff', '<path d="M' + n(cx + r * 0.22) + ' ' + n(cy + r * 0.05) + ' q' + n(r * 0.1) + ' ' + n(-r * 0.05) + ' ' + n(r * 0.08) + ' ' + n(-r * 0.15) + '" stroke="#b9805e" stroke-width="' + n(r * 0.04) + '" fill="none"/>' +
        '<path d="M' + n(cx + r * 1.15) + ' ' + n(cy - r * 0.1) + ' q' + n(r * 0.15) + ' ' + n(r * 0.1) + ' 0 ' + n(r * 0.2) + ' M' + n(cx + r * 1.35) + ' ' + n(cy - r * 0.2) + ' q' + n(r * 0.2) + ' ' + n(r * 0.2) + ' 0 ' + n(r * 0.4) + '" stroke="#fff" stroke-width="' + n(r * 0.07) + '" fill="none" stroke-linecap="round" opacity=".9"/>') +
      g('q', '<text x="' + n(cx + r * 0.9) + '" y="' + n(cy - r * 0.9) + '" font-family="Bangers, Impact, sans-serif" font-size="' + n(r * 0.8) + '" fill="#fff" stroke="' + INK + '" stroke-width="1.5">?</text>') +
      g('bags', '<path d="M' + n(cx - r * 0.5) + ' ' + n(cy + r * 0.08) + ' q' + n(r * 0.14) + ' ' + n(r * 0.1) + ' ' + n(r * 0.28) + ' 0 M' + n(cx + r * 0.22) + ' ' + n(cy + r * 0.08) + ' q' + n(r * 0.14) + ' ' + n(r * 0.1) + ' ' + n(r * 0.28) + ' 0" stroke="#8a6b9a" stroke-width="' + n(r * 0.05) + '" fill="none"/>') +
      '</g>';
  }

  /* =====================================================================
     PER-CHARACTER CONSTANTS (S.chars.spec). Pivots follow ANIMATION_PLAN.md 7.3.
     ===================================================================== */
  function poseFor(prop) {
    if (prop === 'glass') return { l: 'down', r: 'raised' };
    if (prop === 'menu') return { l: 'menu', r: 'menu' };
    if (prop) return { l: 'down', r: 'hold' };
    return { l: 'down', r: 'down' };
  }

  var SPEC = {
    plonka: {
      name: 'plonka', skin: '#ecb995', head: { cx: 100, cy: 62, r: 34, jaw: 1.08 }, mouthK: 0.62, browColor: '#2e1c12', noseColor: '#b9805e',
      pivots: { head: [100, 104], shoulderL: [54, 128], shoulderR: [146, 128], hipL: [76, 240], hipR: [124, 240] },
      hipY: 236, feetY: 384, armW: 22, handR: 10, armColor: 'url(#flamingo)', menuAt: [100, 172],
      poses: {
        L: { down: [[54, 128], [42, 182], [48, 232]], menu: [[54, 128], [42, 180], [66, 174]] },
        R: { down: [[146, 128], [160, 182], [150, 228]], raised: [[146, 128], [182, 116], [140, 46]],
             hold: [[146, 128], [162, 188], [130, 182]], menu: [[146, 128], [158, 180], [134, 170]], bike: [[146, 128], [162, 184], [150, 232]] }
      },
      propPose: function (prop) { return prop === 'ebike' ? { l: 'down', r: 'bike' } : poseFor(prop); },
      ebike: { wheelB: [46, 352], wheelF: [160, 352], wheelR: 36, bell: [158, 246] }
    },
    geeza: {
      name: 'geeza', skin: '#f0c3a6', head: { cx: 100, cy: 90, r: 31, jaw: 1.08 }, mouthK: 0.5, browColor: '#9a978d', noseColor: '#c88f70',
      pivots: { head: [100, 128], shoulderL: [62, 146], shoulderR: [138, 146], hipL: [80, 256], hipR: [120, 256] },
      hipY: 252, feetY: 386, armW: 20, handR: 9, armColor: '#2459b8', menuAt: [100, 194],
      poses: {
        L: { down: [[62, 146], [50, 200], [56, 250]], menu: [[62, 146], [52, 196], [74, 190]] },
        R: { down: [[138, 146], [150, 200], [144, 250]], hold: [[138, 146], [154, 204], [126, 198]],
             raised: [[138, 146], [168, 132], [132, 74]], menu: [[138, 146], [150, 196], [126, 190]] }
      },
      propPose: poseFor
    },
    pike: {
      name: 'pike', skin: '#f6d6c0', head: { cx: 100, cy: 116, r: 29, jaw: 1.06 }, mouthK: 0.5, browColor: '#c9a440', noseColor: '#d29b7e',
      pivots: { head: [100, 150], shoulderL: [76, 168], shoulderR: [124, 168], hipL: [86, 268], hipR: [114, 268] },
      hipY: 266, feetY: 384, armW: 15, handR: 7.5, armColor: '#1e1e1e', menuAt: [100, 212],
      poses: {
        L: { down: [[76, 168], [66, 216], [70, 264]], menu: [[76, 168], [66, 214], [80, 210]], flap: [[76, 168], [46, 176], [62, 200]], carry: [[76, 168], [62, 214], [88, 206]] },
        R: { down: [[124, 168], [134, 216], [130, 264]], hold: [[124, 168], [138, 220], [114, 212]],
             raised: [[124, 168], [148, 150], [120, 100]], menu: [[124, 168], [134, 214], [120, 210]], beak: [[124, 168], [158, 166], [150, 134]], carry: [[124, 168], [138, 214], [112, 206]] }
      },
      propPose: function (prop) { return prop === 'tongs' ? { l: 'flap', r: 'beak' } : prop === 'cups3' ? { l: 'carry', r: 'carry' } : poseFor(prop); },
      tongs: { hinge: [98, 130.5], tipTop: [152, 120.5], tipBottom: [152, 139.5] }
    },
    waiter: {
      name: 'waiter', skin: '#e3d7cc', head: { cx: 100, cy: 80, r: 30, jaw: 1.1 }, mouthK: 0.5, browColor: '#444', noseColor: '#b9805e',
      pivots: { head: [100, 126], shoulderL: [64, 138], shoulderR: [136, 138], hipL: [82, 252], hipR: [118, 252] },
      hipY: 250, feetY: 385, armW: 16, handR: 8, armColor: '#222', menuAt: null,
      poses: {
        L: { crate: [[64, 138], [52, 170], [62, 186]] },
        R: { crate: [[136, 138], [148, 170], [138, 186]] }
      },
      propPose: function () { return { l: 'crate', r: 'crate' }; }
    }
  };

  /* ---------- extra arm poses (ANIMATION_PLAN.md 7.5) ----------
     Authored as bone angles on the right arm (0 deg = straight out, 90 = down, -90 = up) from each character's own shoulder
     and arm lengths, mirrored for the left arm, so every pose is a plain [shoulder, elbow, hand] point triple like the
     originals: elbowOut, tuck, offer, crossed, up2, clink, toast, pocket, facepalm, point (static, level), flap.
     Poses an arm lacks are mirrored from the other arm (raised / hold / flap / beak ...). ik() is also used at runtime
     for computed poses (pointing at a target, sip, collar). */
  function mirrorPts(p) { return p.map(function (q) { return [n(200 - q[0]), q[1]]; }); }
  function armLens(sp, side) {
    var d = sp.poses[side].down;
    return [Math.hypot(d[1][0] - d[0][0], d[1][1] - d[0][1]), Math.hypot(d[2][0] - d[1][0], d[2][1] - d[1][1])];
  }
  /* Two-bone IK: shoulder S, target T (the hand lands on it, or as far as it reaches); the elbow bends outward and down. */
  function ik(sp, side, T) {
    var S = sp.pivots['shoulder' + side], L = armLens(sp, side), L1 = L[0], L2 = L[1], dir = side === 'R' ? 1 : -1;
    var dx = T[0] - S[0], dy = T[1] - S[1], d = Math.max(0.001, Math.hypot(dx, dy));
    var max = (L1 + L2) * 0.985, min = Math.abs(L1 - L2) + 1, dd = Math.max(min, Math.min(max, d));
    var a = (L1 * L1 - L2 * L2 + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    var ux = dx / d, uy = dy / d, mx = S[0] + ux * a, my = S[1] + uy * a;
    var c1 = [mx - uy * h, my + ux * h], c2 = [mx + uy * h, my - ux * h];
    function score(c) { return dir * (c[0] - S[0]) + 0.6 * (c[1] - S[1]); }
    var e = score(c1) >= score(c2) ? c1 : c2;
    return [[S[0], S[1]], [n(e[0]), n(e[1])], [n(S[0] + ux * dd), n(S[1] + uy * dd)]];
  }
  function addPoses(sp) {
    var R = sp.poses.R, L = sp.poses.L, SR = sp.pivots.shoulderR, SL = sp.pivots.shoulderL, len = armLens(sp, 'R'), h = sp.head;
    function chain(a1, a2) {
      var r1 = a1 * Math.PI / 180, r2 = a2 * Math.PI / 180;
      var e = [SR[0] + len[0] * Math.cos(r1), SR[1] + len[0] * Math.sin(r1)];
      return [[SR[0], SR[1]], [n(e[0]), n(e[1])], [n(e[0] + len[1] * Math.cos(r2)), n(e[1] + len[1] * Math.sin(r2))]];
    }
    var def = {
      elbowOut: chain(8, 105), tuck: chain(98, 108), offer: chain(55, -35), crossed: chain(108, 188), up2: chain(-35, -75),
      clink: chain(62, -125), toast: chain(22, -100), pocket: chain(70, 108), point: chain(8, 4), flap: chain(12, 118),
      facepalm: ik(sp, 'R', [h.cx + h.r * 0.25, h.cy - h.r * 0.55])
    };
    Object.keys(def).forEach(function (k) {
      if (!R[k]) R[k] = def[k];
      if (!L[k]) L[k] = mirrorPts(R[k]);
    });
    Object.keys(R).forEach(function (k) { if (!L[k]) L[k] = mirrorPts(R[k]); });
    Object.keys(L).forEach(function (k) { if (!R[k]) R[k] = mirrorPts(L[k]); });
  }
  ['plonka', 'geeza', 'pike'].forEach(function (k) { addPoses(SPEC[k]); });

  /* =====================================================================
     PART BUILDERS
     ===================================================================== */
  function G(part, inner, attrs) { return '<g data-part="' + part + '"' + (attrs || '') + '>' + inner + '</g>'; }

  function eyeSvg(part, x, y, r, st, skin) {
    var e = eyeGeom(x, y, r, st);
    return G(part,
      '<ellipse data-part="white" cx="' + e.white.cx + '" cy="' + e.white.cy + '" rx="' + e.white.rx + '" ry="' + e.white.ry + '" fill="#fff" stroke="' + INK + '" stroke-width="' + e.white.sw + '" opacity="' + e.white.opacity + '"/>' +
      G('pupil',
        '<circle data-part="iris" cx="' + e.pupil.cx + '" cy="' + e.pupil.cy + '" r="' + e.pupil.r + '" fill="' + INK + '"/>' +
        '<circle data-part="glint" cx="' + e.pupil.gx + '" cy="' + e.pupil.gy + '" r="' + e.pupil.gr + '" fill="#fff"/>',
        ' transform="translate(' + e.pupil.dx + ' 0)" opacity="' + e.pupil.opacity + '"') +
      '<path data-part="lid" d="' + e.lid.d + '" fill="' + skin + '" opacity="' + e.lid.opacity + '"/>' +
      '<path data-part="lidLine" d="' + e.lid.lineD + '" fill="none" stroke="' + INK + '" stroke-width="' + e.lid.sw + '" stroke-linecap="round" opacity="' + e.lid.opacity + '"/>' +
      '<path data-part="closedArc" d="' + e.closedArc.d + '" fill="none" stroke="' + INK + '" stroke-width="' + e.closedArc.sw + '" stroke-linecap="round" opacity="' + e.closedArc.opacity + '"/>');
  }
  function browSvg(part, side, x, by, r, type, col) {
    var b = browShape(type, side, x, by, r);
    return '<path data-part="' + part + '" d="' + b.d + '" fill="none" stroke="' + col + '" stroke-width="' + b.sw + '" stroke-linecap="round"/>';
  }
  function mouthSvg(cx, my, r, type) {
    var m = mouthShape(type, cx, my, r), x = mouthExtras(cx, my, r);
    return G('mouth',
      '<path data-part="mouth-shape" d="' + mouthD(m.nums) + '" fill="' + m.fill + '" stroke="' + m.stroke + '" stroke-width="' + m.sw + '" stroke-linecap="round" stroke-linejoin="round"/>' +
      G('teeth', '<path d="' + x.teeth.d + '" fill="none" stroke="' + INK + '" stroke-width="' + x.teeth.sw + '"/>', ' opacity="' + m.teeth + '"') +
      G('tongue', '<ellipse cx="' + x.tongue.cx + '" cy="' + x.tongue.cy + '" rx="' + x.tongue.rx + '" ry="' + x.tongue.ry + '" fill="' + x.tongue.fill + '"/>', ' opacity="' + m.tongue + '"'));
  }

  /* The shared face: returns the parts a head builder arranges (they are layered differently per character). */
  function faceParts(sp, expr) {
    var c = EX[expr] || EX.neutral, h = sp.head, L = layout(h, sp.mouthK), st = eyeState(c.eye, c.look);
    var r = h.r, cx = h.cx;
    return {
      eyes: eyeSvg('eyeL', cx - L.eyeDX, L.eyeY, r, st, sp.skin) + eyeSvg('eyeR', cx + L.eyeDX, L.eyeY, r, st, sp.skin),
      brows: browSvg('browL', -1, cx - L.eyeDX, L.browY, r, c.brow, sp.browColor) + browSvg('browR', 1, cx + L.eyeDX, L.browY, r, c.brow, sp.browColor),
      nose: '<path data-part="nose" d="' + L.noseD + '" fill="none" stroke="' + sp.noseColor + '" stroke-width="' + L.noseSw + '" stroke-linecap="round"/>',
      mouth: mouthSvg(cx, L.mouthY, r, c.mouth),
      extras: extraParts(cx, h.cy, r, c.extra)
    };
  }
  function earsSkull(sp) {
    var h = sp.head, cx = h.cx, cy = h.cy, r = h.r, sk = sp.skin;
    return G('ears',
      '<circle cx="' + n(cx - r * 0.97) + '" cy="' + n(cy + r * 0.05) + '" r="' + n(r * 0.18) + '" fill="' + sk + '" stroke="' + INK + '" stroke-width="2"/>' +
      '<circle cx="' + n(cx + r * 0.97) + '" cy="' + n(cy + r * 0.05) + '" r="' + n(r * 0.18) + '" fill="' + sk + '" stroke="' + INK + '" stroke-width="2"/>') +
      '<ellipse data-part="skull" cx="' + cx + '" cy="' + cy + '" rx="' + r + '" ry="' + n(r * h.jaw) + '" fill="' + sk + '" stroke="' + INK + '" stroke-width="2.5"/>';
  }
  /* head = ears, skull, [beard], eyes, brows, nose, mouth, [moustache, glasses, crows], hair, extras */
  function headSvg(sp, expr, o) {
    var F = faceParts(sp, expr);
    return G('head', earsSkull(sp) + (o.beard || '') + F.eyes + F.brows + F.nose + F.mouth + (o.afterMouth || '') + (o.hair || '') + F.extras);
  }

  function armSvg(side, pts, color, w) {
    var d = 'M' + pts[0][0] + ' ' + pts[0][1] + ' L' + pts[1][0] + ' ' + pts[1][1] + ' L' + pts[2][0] + ' ' + pts[2][1];
    return G('arm' + side,
      '<path data-part="arm' + side + '-ink" d="' + d + '" fill="none" stroke="' + INK + '" stroke-width="' + (w + 4) + '" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path data-part="arm' + side + '-fill" d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"/>');
  }
  /* A hand: translated to the hand point, holds its prop (drawn relative to the hand) under the skin circle.
     Hands sit in a layer above the head (a raised hand overlaps the face), arms stay below it. */
  function handSvg(side, p, r, skin, prop) {
    return G('hand' + side,
      G('prop' + side, prop || '') +
      '<circle data-part="hand' + side + '-skin" cx="0" cy="0" r="' + r + '" fill="' + skin + '" stroke="' + INK + '" stroke-width="2"/>',
      ' transform="translate(' + p[0] + ' ' + p[1] + ')"');
  }
  function arms(sp, pose, expr) {
    var P = sp.poses;
    return armSvg('L', P.L[pose.l], sp.armColor, sp.armW) + armSvg('R', P.R[pose.r], sp.armColor, sp.armW);
  }
  function hands(sp, pose, propR) {
    var P = sp.poses;
    return handSvg('L', P.L[pose.l][2], sp.handR, sp.skin, '') + handSvg('R', P.R[pose.r][2], sp.handR, sp.skin, propR);
  }

  /* Hand-held props, drawn relative to the hand (origin = hand centre). */
  function heldProp(prop) {
    switch (prop) {
      case 'glass': // Monster with ice, pressed to the forehead
        return '<g transform="translate(-8 -6) rotate(-12)">' +
          '<rect x="-11" y="-30" width="22" height="44" rx="3" fill="rgba(220,255,235,.4)" stroke="#7fbf9f" stroke-width="2"/>' +
          '<rect x="-9" y="-16" width="18" height="28" rx="2" fill="#a6e22e" opacity=".85"/>' +
          '<rect x="-7" y="-22" width="7" height="7" rx="1.5" fill="#fff" opacity=".85"/><rect x="1" y="-18" width="6" height="6" rx="1.5" fill="#fff" opacity=".8"/>' +
          '<circle cx="-5" cy="2" r="1.2" fill="#fff"/><circle cx="4" cy="-4" r="1" fill="#fff"/><circle cx="6" cy="6" r="1.2" fill="#fff"/></g>';
      case 'cup':
        return '<g transform="translate(0 -6)">' +
          '<path d="M10 -6 q8 0 8 7 q0 7 -8 7" fill="none" stroke="' + INK + '" stroke-width="3"/>' +
          '<rect x="-11" y="-14" width="22" height="22" rx="3" fill="#fff" stroke="' + INK + '" stroke-width="2"/>' +
          '<rect x="-11" y="-6" width="22" height="5" fill="#7c1f2c"/>' +
          '<path d="M-4 -18 q-4 -6 0 -12 M4 -18 q-4 -6 0 -12" stroke="#ccc" stroke-width="2" fill="none" stroke-linecap="round"/></g>';
      case 'muffin':
        return '<g transform="translate(0 -14)">' +
          '<path d="M-12 0 L-9 14 L9 14 L12 0 Z" fill="#d9b070" stroke="' + INK + '" stroke-width="2"/>' +
          '<path d="M-14 1 Q-14 -14 0 -14 Q14 -14 14 1 Z" fill="#8a5326" stroke="' + INK + '" stroke-width="2"/>' +
          '<circle cx="-5" cy="-6" r="1.6" fill="#3b1d0c"/><circle cx="4" cy="-9" r="1.6" fill="#3b1d0c"/><circle cx="6" cy="-3" r="1.4" fill="#3b1d0c"/></g>';
      case 'carton': // 4am Chinese takeaway, eaten with a fish slice
        return '<g transform="translate(0 -12)">' +
          '<path d="M-14 -12 L14 -12 L10 14 L-10 14 Z" fill="#fff" stroke="' + INK + '" stroke-width="2"/>' +
          '<rect x="-9" y="-4" width="18" height="8" fill="#c62828"/>' +
          '<path d="M-6 -14 q6 -10 12 0" stroke="#d9a441" stroke-width="3" fill="none"/>' +
          '<path d="M8 -12 L30 -38" stroke="#555" stroke-width="3"/><rect x="24" y="-50" width="12" height="16" rx="2" fill="#888" transform="rotate(40 30 -42)"/></g>';
      case 'pint':
        return '<g transform="translate(0 -14)">' +
          '<path d="M-12 -22 L12 -22 L9 18 L-9 18 Z" fill="#f2b632" stroke="' + INK + '" stroke-width="2"/>' +
          '<path d="M-12 -22 L12 -22 L11.5 -15 L-11.5 -15 Z" fill="#fffbe9"/>' +
          '<path d="M-7 -10 L-5 12" stroke="#fff" stroke-width="2" opacity=".6"/></g>';
      default: return '';
    }
  }
  function menuSvg(x, y) {
    return '<g data-part="menu" transform="translate(' + x + ' ' + y + ') rotate(-4)">' +
      '<rect x="-40" y="-44" width="80" height="78" rx="4" fill="#fbf1d8" stroke="#7c1f2c" stroke-width="3"/>' +
      '<text x="0" y="-26" text-anchor="middle" font-family="Bangers, Impact, sans-serif" font-size="15" fill="#7c1f2c">MENU</text>' +
      '<path d="M-30 -14 H30 M-30 -4 H18 M-30 6 H26 M-30 16 H10 M-30 24 H22" stroke="#8a6a4a" stroke-width="2.5" stroke-linecap="round"/>' +
      '<text x="26" y="20" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="800" font-size="9" fill="#c0392b">£2?!</text></g>';
  }

  /* Plonka's electric bicycle, parked in front of him. Green. Wheels are separate groups. */
  function ebikeSvg() {
    var frame = '#2fb84a', s = '';
    function tube(d, w, c) {
      return '<path d="' + d + '" fill="none" stroke="' + INK + '" stroke-width="' + (w + 3) + '" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"/>';
    }
    function wheel(part, x, y) {
      var w = '<circle cx="' + x + '" cy="' + y + '" r="36" fill="none" stroke="' + INK + '" stroke-width="8"/>' +
        '<circle cx="' + x + '" cy="' + y + '" r="31" fill="none" stroke="#555" stroke-width="2"/>';
      for (var a = 0; a < 180; a += 30) {
        var rad = a * Math.PI / 180, dx = n(Math.cos(rad) * 31), dy = n(Math.sin(rad) * 31);
        w += '<path d="M' + n(x - dx) + ' ' + n(y - dy) + ' L' + n(x + dx) + ' ' + n(y + dy) + '" stroke="#999" stroke-width="1"/>';
      }
      return G(part, w + '<circle cx="' + x + '" cy="' + y + '" r="5" fill="#ccc" stroke="' + INK + '" stroke-width="1.5"/>');
    }
    s += wheel('wheelB', 46, 352) + wheel('wheelF', 160, 352);
    s += tube('M46 352 L92 274 L100 344 Z', 6, frame);
    s += tube('M92 282 L150 258 M150 252 L160 352 M150 262 L100 344', 7, frame);
    // battery on the down tube, the bit doing all the work
    s += G('battery', '<g transform="translate(126 300) rotate(-59)"><rect x="-26" y="-8" width="52" height="16" rx="5" fill="#222" stroke="' + INK + '" stroke-width="2"/>' +
         '<path d="M-3 -6 L-8 1 L-1 1 L-5 7 L5 -2 L-2 -2 Z" fill="#ffe14a"/></g>');
    s += '<circle cx="100" cy="344" r="9" fill="#888" stroke="' + INK + '" stroke-width="2"/>';
    s += tube('M78 268 L104 266', 6, '#111');
    s += tube('M150 252 L146 234 M134 234 L162 232', 5, '#333');
    s += '<circle cx="158" cy="246" r="5" fill="#fff6a0" stroke="' + INK + '" stroke-width="1.5"/>';
    // walking stick hooked over the handlebars
    s += tube('M138 232 Q134 220 144 218 M140 234 L124 330', 4, '#7a4b26');
    return G('ebike', s);
  }

  /* Pike's three coffees, carried by hand (the Don't Spill It mini-game): three mugs side by side on his forearms, in front of the body
     and under the hands. Each mug is its own part (cup0..cup2) with a coffee surface (liq0..liq2) the mini-game sloshes and empties. */
  function cups3Svg() {
    function mug(i, x) {
      return G('cup' + i,
        '<path d="M10 -3 q9 0 9 7 q0 7 -9 7" fill="none" stroke="' + INK + '" stroke-width="3"/>' +
        '<path d="M-11 -11 L11 -11 L9 11 L-9 11 Z" fill="#fff" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/>' +
        '<path d="M-10.4 -2 L10.4 -2 L9.8 4 L-9.8 4 Z" fill="#7c1f2c"/>' +
        '<ellipse cx="0" cy="-11" rx="11" ry="3.2" fill="#f2ece0" stroke="' + INK + '" stroke-width="1.6"/>' +
        '<ellipse data-part="liq' + i + '" cx="0" cy="-11" rx="8.6" ry="2.3" fill="#5a3418"/>',
        ' transform="translate(' + x + ' 196)"');
    }
    return G('cups3', mug(0, 76) + mug(1, 100) + mug(2, 124));
  }

  /* Pike's kitchen tongs, in the mouth as a duck's beak. Two jaws. */
  function tongsSvg(sp) {
    var cx = sp.head.cx, my = sp.head.cy + sp.head.r * 0.5;
    function jaw(part, d, tip) {
      return G(part,
        '<path d="' + d + '" fill="none" stroke="' + INK + '" stroke-width="7" stroke-linecap="round"/>' +
        '<path d="' + d + '" fill="none" stroke="#d9dde0" stroke-width="4" stroke-linecap="round"/>' +
        '<path d="' + tip + '" fill="none" stroke="#9aa0a4" stroke-width="3" stroke-linecap="round"/>');
    }
    return G('tongs',
      jaw('tongsTop', 'M' + (cx - 2) + ' ' + n(my - 2) + ' L' + (cx + 52) + ' ' + n(my - 10), 'M' + (cx + 48) + ' ' + n(my - 12) + ' l6 -3') +
      jaw('tongsBottom', 'M' + (cx - 2) + ' ' + n(my + 2) + ' L' + (cx + 52) + ' ' + n(my + 9), 'M' + (cx + 48) + ' ' + n(my + 11) + ' l6 3'));
  }

  /* ---------- PLONKA ---------- */
  function plonka(expr, prop) {
    var sp = SPEC.plonka, skin = sp.skin, h = sp.head, cx = h.cx, cy = h.cy, r = h.r, shirt = sp.armColor;
    var pose = sp.propPose(prop), ebike = prop === 'ebike';
    var s = '';
    // walking stick (on the e-bike it hangs off the handlebars instead)
    var stick = 'M176 392 L166 238 Q163 220 147 226';
    s += G('stick',
      '<path d="' + stick + '" fill="none" stroke="' + INK + '" stroke-width="9" stroke-linecap="round"/>' +
      '<path d="' + stick + '" fill="none" stroke="#7a4b26" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M175 376 L177 392" stroke="#c9a24a" stroke-width="5" stroke-linecap="round"/>', ebike ? ' opacity="0"' : '');
    // leather trousers + shoes
    s += G('legL',
      '<path d="M52 236 L99 236 L96 378 L60 378 Z" fill="#1d1513" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path d="M67 252 Q73 310 70 370" stroke="#fff" stroke-opacity=".3" stroke-width="4" fill="none" stroke-linecap="round"/>' +
      '<path d="M80 300 q7 5 12 0 M76 340 q6 4 11 0" stroke="#fff" stroke-opacity=".2" stroke-width="2" fill="none"/>' +
      G('shoeL', '<ellipse cx="76" cy="384" rx="25" ry="9" fill="#141010" stroke="' + INK + '" stroke-width="2"/>'));
    s += G('legR',
      '<path d="M101 236 L148 236 L140 378 L104 378 Z" fill="#1d1513" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path d="M118 252 Q123 310 120 370" stroke="#fff" stroke-opacity=".3" stroke-width="4" fill="none" stroke-linecap="round"/>' +
      '<path d="M112 322 q6 5 11 0" stroke="#fff" stroke-opacity=".2" stroke-width="2" fill="none"/>' +
      G('shoeR', '<ellipse cx="124" cy="384" rx="25" ry="9" fill="#141010" stroke="' + INK + '" stroke-width="2"/>'));
    // neck + flamingo shirt
    s += G('torso',
      '<rect x="87" y="86" width="26" height="26" fill="' + skin + '" stroke="' + INK + '" stroke-width="2"/>' +
      '<path d="M46 122 Q100 100 154 122 L160 240 Q100 252 40 240 Z" fill="' + shirt + '" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path d="M88 106 L100 134 L112 106 Z" fill="' + skin + '"/>' +
      '<path d="M96 122 q2 -4 4 0 q2 -4 4 0" stroke="#3a2417" stroke-width="1.6" fill="none"/>' +
      '<path d="M84 104 L100 121 L92 134 L79 112 Z M116 104 L100 121 L108 134 L121 112 Z" fill="#6f2d93" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/>' +
      [152, 176, 200].map(function (y) { return '<circle cx="100" cy="' + y + '" r="2.3" fill="#f5e6c8" stroke="' + INK + '" stroke-width="1"/>'; }).join('') +
      '<rect x="42" y="228" width="116" height="12" fill="#3b2416" stroke="' + INK + '" stroke-width="2"/>' +
      '<rect x="92" y="227" width="16" height="14" rx="2" fill="#e1b84a" stroke="' + INK + '" stroke-width="1.5"/>');
    s += arms(sp, pose);
    // head: beard, moustache, orange glasses, swept dark hair + sideburns
    var beard = G('beard',
      '<path d="M' + n(cx - r * 0.99) + ' ' + n(cy + r * 0.02) + ' Q' + n(cx - r * 0.98) + ' ' + n(cy + r * 1.2) + ' ' + cx + ' ' + n(cy + r * 1.28) +
      ' Q' + n(cx + r * 0.98) + ' ' + n(cy + r * 1.2) + ' ' + n(cx + r * 0.99) + ' ' + n(cy + r * 0.02) +
      ' Q' + n(cx + r * 0.75) + ' ' + n(cy + r * 0.4) + ' ' + cx + ' ' + n(cy + r * 0.34) +
      ' Q' + n(cx - r * 0.75) + ' ' + n(cy + r * 0.4) + ' ' + n(cx - r * 0.99) + ' ' + n(cy + r * 0.02) + ' Z" fill="#3b2618" stroke="' + INK + '" stroke-width="2"/>' +
      '<ellipse cx="' + cx + '" cy="' + n(cy + r * 0.66) + '" rx="' + n(r * 0.34) + '" ry="' + n(r * 0.2) + '" fill="' + skin + '"/>');
    var mous = G('moustache',
      '<path d="M' + n(cx - r * 0.4) + ' ' + n(cy + r * 0.54) + ' Q' + n(cx - r * 0.15) + ' ' + n(cy + r * 0.36) + ' ' + cx + ' ' + n(cy + r * 0.46) +
      ' Q' + n(cx + r * 0.15) + ' ' + n(cy + r * 0.36) + ' ' + n(cx + r * 0.4) + ' ' + n(cy + r * 0.54) +
      ' Q' + cx + ' ' + n(cy + r * 0.5) + ' ' + n(cx - r * 0.4) + ' ' + n(cy + r * 0.54) + ' Z" fill="#3b2618"/>');
    var ey = cy - r * 0.06, gl = '';
    [-1, 1].forEach(function (side) {
      var x = cx + side * r * 0.36;
      gl += '<rect x="' + n(x - r * 0.25) + '" y="' + n(ey - r * 0.2) + '" width="' + n(r * 0.5) + '" height="' + n(r * 0.4) + '" rx="' + n(r * 0.13) +
        '" fill="rgba(255,150,40,.22)" stroke="#ff7a00" stroke-width="' + n(r * 0.08) + '"/>';
    });
    gl += '<path d="M' + n(cx - r * 0.11) + ' ' + n(ey) + ' Q' + cx + ' ' + n(ey - r * 0.07) + ' ' + n(cx + r * 0.11) + ' ' + n(ey) + '" stroke="#ff7a00" stroke-width="' + n(r * 0.07) + '" fill="none"/>' +
      '<path d="M' + n(cx - r * 0.61) + ' ' + n(ey - r * 0.05) + ' L' + n(cx - r * 0.95) + ' ' + n(ey) + ' M' + n(cx + r * 0.61) + ' ' + n(ey - r * 0.05) + ' L' + n(cx + r * 0.95) + ' ' + n(ey) + '" stroke="#ff7a00" stroke-width="' + n(r * 0.06) + '"/>';
    var hair = G('hair',
      '<path d="M' + n(cx - r * 1.0) + ' ' + n(cy - r * 0.02) + ' Q' + n(cx - r * 1.14) + ' ' + n(cy - r * 1.05) + ' ' + n(cx - r * 0.2) + ' ' + n(cy - r * 1.22) +
      ' Q' + n(cx + r * 0.85) + ' ' + n(cy - r * 1.32) + ' ' + n(cx + r * 1.06) + ' ' + n(cy - r * 0.45) + ' L' + n(cx + r * 1.0) + ' ' + n(cy - r * 0.05) +
      ' Q' + n(cx + r * 0.88) + ' ' + n(cy - r * 0.6) + ' ' + n(cx + r * 0.3) + ' ' + n(cy - r * 0.74) +
      ' Q' + n(cx - r * 0.3) + ' ' + n(cy - r * 0.58) + ' ' + n(cx - r * 0.55) + ' ' + n(cy - r * 0.86) +
      ' Q' + n(cx - r * 0.82) + ' ' + n(cy - r * 0.5) + ' ' + n(cx - r * 1.0) + ' ' + n(cy - r * 0.02) + ' Z" fill="#3a2417" stroke="' + INK + '" stroke-width="2"/>' +
      '<path d="M' + n(cx - r * 0.3) + ' ' + n(cy - r * 1.05) + ' Q' + n(cx + r * 0.3) + ' ' + n(cy - r * 1.18) + ' ' + n(cx + r * 0.8) + ' ' + n(cy - r * 0.7) + '" stroke="#6b4a33" stroke-width="2" fill="none"/>');
    s += headSvg(sp, expr, { beard: beard, afterMouth: mous + G('glasses', gl), hair: hair });
    // props + hands
    var front = prop === 'menu' ? menuSvg(sp.menuAt[0], sp.menuAt[1]) : ebike ? ebikeSvg() : '';
    s += G('propFront', front);
    s += hands(sp, pose, ebike || prop === 'menu' ? '' : heldProp(prop));
    return s;
  }

  /* ---------- GEEZA ---------- */
  function geeza(expr, prop) {
    var sp = SPEC.geeza, skin = sp.skin, h = sp.head, cx = h.cx, cy = h.cy, r = h.r, jacket = sp.armColor, jDark = '#1b4594';
    var pose = sp.propPose(prop), s = '';
    // jeans + white sneakers
    s += G('legL',
      '<path d="M60 252 L99 252 L97 376 L63 376 Z" fill="#4470a6" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path d="M82 262 L81 372" stroke="#6d95c7" stroke-width="2" stroke-dasharray="4 3"/>' +
      '<path d="M63 366 H97" stroke="#2f5585" stroke-width="3"/>' +
      G('shoeL',
        '<path d="M56 371 L99 371 L101 388 Q78 394 52 388 Q50 378 56 371 Z" fill="#fff" stroke="' + INK + '" stroke-width="2"/>' +
        '<path d="M53 385 Q78 391 101 385" stroke="#bbb" stroke-width="3" fill="none"/>' +
        '<path d="M66 376 l8 0 M70 380 l8 0" stroke="#aaa" stroke-width="1.5"/>'));
    s += G('legR',
      '<path d="M101 252 L140 252 L137 376 L103 376 Z" fill="#4470a6" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path d="M120 262 L121 372" stroke="#6d95c7" stroke-width="2" stroke-dasharray="4 3"/>' +
      '<path d="M103 366 H137" stroke="#2f5585" stroke-width="3"/>' +
      G('shoeR',
        '<path d="M101 371 L144 371 Q150 378 148 388 Q122 394 99 388 Z" fill="#fff" stroke="' + INK + '" stroke-width="2"/>' +
        '<path d="M99 385 Q122 391 147 385" stroke="#bbb" stroke-width="3" fill="none"/>' +
        '<path d="M114 376 l8 0 M118 380 l8 0" stroke="#aaa" stroke-width="1.5"/>'));
    // neck + Regatta-style jacket
    s += G('torso',
      '<rect x="88" y="112" width="24" height="22" fill="' + skin + '" stroke="' + INK + '" stroke-width="2"/>' +
      '<path d="M58 140 Q100 122 142 140 L148 256 Q100 264 52 256 Z" fill="' + jacket + '" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path d="M53 244 Q100 252 147 244 L148 256 Q100 264 52 256 Z" fill="' + jDark + '"/>' +
      '<path d="M78 124 L122 124 L127 142 Q100 150 73 142 Z" fill="' + jDark + '" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M100 142 L100 258" stroke="#d8e2f5" stroke-width="2.5"/><rect x="97" y="150" width="6" height="10" rx="1.5" fill="#d8e2f5" stroke="' + INK + '" stroke-width="1"/>' +
      '<path d="M66 196 L80 214 M134 196 L120 214" stroke="#173a7d" stroke-width="3" stroke-linecap="round"/>' +
      '<rect x="116" y="158" width="14" height="5" rx="1" fill="#f2f2f2" opacity=".9"/>');
    s += arms(sp, pose);
    // crow's feet: experience; neat white hair
    var crows = G('crows', '<path d="M' + n(cx - r * 0.66) + ' ' + n(cy - r * 0.02) + ' l' + n(-r * 0.12) + ' ' + n(r * 0.05) + ' M' + n(cx + r * 0.66) + ' ' + n(cy - r * 0.02) + ' l' + n(r * 0.12) + ' ' + n(r * 0.05) +
      '" stroke="#c88f70" stroke-width="1.5"/>');
    var hair = G('hair',
      '<path d="M' + n(cx - r * 1.03) + ' ' + n(cy - r * 0.02) + ' Q' + n(cx - r * 1.16) + ' ' + n(cy - r * 0.8) + ' ' + n(cx - r * 0.6) + ' ' + n(cy - r * 1.06) +
      ' Q' + n(cx - r * 0.3) + ' ' + n(cy - r * 1.3) + ' ' + cx + ' ' + n(cy - r * 1.14) + ' Q' + n(cx + r * 0.35) + ' ' + n(cy - r * 1.32) + ' ' + n(cx + r * 0.66) + ' ' + n(cy - r * 1.06) +
      ' Q' + n(cx + r * 1.16) + ' ' + n(cy - r * 0.8) + ' ' + n(cx + r * 1.03) + ' ' + n(cy - r * 0.02) +
      ' Q' + n(cx + r * 0.95) + ' ' + n(cy - r * 0.55) + ' ' + n(cx + r * 0.58) + ' ' + n(cy - r * 0.7) +
      ' Q' + cx + ' ' + n(cy - r * 0.56) + ' ' + n(cx - r * 0.58) + ' ' + n(cy - r * 0.7) +
      ' Q' + n(cx - r * 0.95) + ' ' + n(cy - r * 0.55) + ' ' + n(cx - r * 1.03) + ' ' + n(cy - r * 0.02) + ' Z" fill="#f4f3ee" stroke="#8f8d85" stroke-width="2"/>' +
      '<path d="M' + n(cx - r * 0.5) + ' ' + n(cy - r * 0.95) + ' Q' + cx + ' ' + n(cy - r * 1.05) + ' ' + n(cx + r * 0.4) + ' ' + n(cy - r * 0.9) + '" stroke="#d6d4cb" stroke-width="2" fill="none"/>');
    s += headSvg(sp, expr, { afterMouth: crows, hair: hair });
    s += G('propFront', prop === 'menu' ? menuSvg(sp.menuAt[0], sp.menuAt[1]) : '');
    s += hands(sp, pose, prop === 'menu' ? '' : heldProp(prop));
    return s;
  }

  /* ---------- PIKE ---------- */
  function pike(expr, prop) {
    var sp = SPEC.pike, skin = sp.skin, h = sp.head, cx = h.cx, cy = h.cy, r = h.r, black = sp.armColor;
    var pose = sp.propPose(prop), s = '';
    // black trousers + shoes
    s += G('legL',
      '<path d="M73 266 L99 266 L98 378 L77 378 Z" fill="#121212" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path d="M87 272 L87 374" stroke="#333" stroke-width="1.5"/>' +
      G('shoeL', '<ellipse cx="86" cy="384" rx="16" ry="7" fill="#6b4226" stroke="' + INK + '" stroke-width="2"/>'));
    s += G('legR',
      '<path d="M101 266 L127 266 L123 378 L102 378 Z" fill="#121212" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path d="M113 272 L112 374" stroke="#333" stroke-width="1.5"/>' +
      G('shoeR', '<ellipse cx="114" cy="384" rx="16" ry="7" fill="#6b4226" stroke="' + INK + '" stroke-width="2"/>'));
    // black turtleneck
    s += G('torso',
      '<path d="M72 164 Q100 152 128 164 L131 270 Q100 276 69 270 Z" fill="' + black + '" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<rect x="85" y="136" width="30" height="28" rx="7" fill="' + black + '" stroke="' + INK + '" stroke-width="2"/>' +
      [91, 97, 103, 109].map(function (x) { return '<path d="M' + x + ' 140 L' + x + ' 160" stroke="#3a3a3a" stroke-width="1.5"/>'; }).join(''));
    s += arms(sp, pose);
    // the beard that never grew: three brave hairs; messy blonde fringe
    var beard = G('beard', '<path d="M' + n(cx - 4) + ' ' + n(cy + r * 0.97) + ' l-1 4 M' + cx + ' ' + n(cy + r * 1.01) + ' l0 4.5 M' + n(cx + 4) + ' ' + n(cy + r * 0.97) + ' l1 4" stroke="#c9a440" stroke-width="1.3" stroke-linecap="round"/>');
    var hair = G('hair',
      '<path d="M' + n(cx - r * 1.02) + ' ' + n(cy - r * 0.08) + ' Q' + n(cx - r * 1.08) + ' ' + n(cy - r * 1.02) + ' ' + n(cx - r * 0.2) + ' ' + n(cy - r * 1.16) +
      ' Q' + n(cx + r * 0.75) + ' ' + n(cy - r * 1.22) + ' ' + n(cx + r * 1.04) + ' ' + n(cy - r * 0.3) +
      ' L' + n(cx + r * 0.9) + ' ' + n(cy - r * 0.36) + ' L' + n(cx + r * 0.76) + ' ' + n(cy - r * 0.62) + ' L' + n(cx + r * 0.55) + ' ' + n(cy - r * 0.46) +
      ' L' + n(cx + r * 0.36) + ' ' + n(cy - r * 0.72) + ' L' + n(cx + r * 0.14) + ' ' + n(cy - r * 0.5) + ' L' + n(cx - r * 0.1) + ' ' + n(cy - r * 0.76) +
      ' L' + n(cx - r * 0.3) + ' ' + n(cy - r * 0.5) + ' L' + n(cx - r * 0.56) + ' ' + n(cy - r * 0.72) + ' L' + n(cx - r * 0.72) + ' ' + n(cy - r * 0.44) +
      ' L' + n(cx - r * 0.96) + ' ' + n(cy - r * 0.42) + ' Z" fill="#f2cf63" stroke="#a8862a" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M' + n(cx - r * 0.6) + ' ' + n(cy - r * 1.0) + ' Q' + cx + ' ' + n(cy - r * 1.1) + ' ' + n(cx + r * 0.6) + ' ' + n(cy - r * 0.9) + '" stroke="#fbe7a2" stroke-width="2" fill="none"/>');
    s += headSvg(sp, expr, { beard: beard, hair: hair });
    s += G('propFront', prop === 'menu' ? menuSvg(sp.menuAt[0], sp.menuAt[1]) : prop === 'tongs' ? tongsSvg(sp) : prop === 'cups3' ? cups3Svg() : '');
    s += hands(sp, pose, (prop === 'menu' || prop === 'tongs') ? '' : heldProp(prop));
    return s;
  }

  /* ---------- THE GRIM WAITER ---------- */
  function waiter() {
    var sp = SPEC.waiter, skin = sp.skin, h = sp.head, cx = h.cx, cy = h.cy, r = h.r, pose = { l: 'crate', r: 'crate' };
    var s = '';
    s += G('legL', '<path d="M66 250 L98 250 L96 380 L70 380 Z" fill="#161616" stroke="' + INK + '" stroke-width="2.5"/>' +
      G('shoeL', '<ellipse cx="82" cy="385" rx="17" ry="7" fill="#111"/>'));
    s += G('legR', '<path d="M102 250 L134 250 L130 380 L104 380 Z" fill="#161616" stroke="' + INK + '" stroke-width="2.5"/>' +
      G('shoeR', '<ellipse cx="118" cy="385" rx="17" ry="7" fill="#111"/>'));
    s += G('torso',
      '<rect x="88" y="104" width="24" height="22" fill="' + skin + '" stroke="' + INK + '" stroke-width="2"/>' +
      '<path d="M60 130 Q100 114 140 130 L144 254 Q100 262 56 254 Z" fill="#222" stroke="' + INK + '" stroke-width="2.5"/>' +
      '<path d="M70 160 L130 160 L136 262 L64 262 Z" fill="#23392f" stroke="' + INK + '" stroke-width="2"/>' +
      '<rect x="112" y="136" width="22" height="10" rx="2" fill="#f2e6c8" stroke="' + INK + '" stroke-width="1"/>' +
      '<text x="123" y="143.5" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="800" font-size="5" fill="#7c1f2c">HAPPY TO HELP</text>');
    var hat = G('hair', '<path d="M' + n(cx - r) + ' ' + n(cy - r * 0.2) + ' Q' + n(cx - r) + ' ' + n(cy - r * 1.15) + ' ' + cx + ' ' + n(cy - r * 1.14) + ' Q' + n(cx + r) + ' ' + n(cy - r * 1.15) + ' ' + n(cx + r) + ' ' + n(cy - r * 0.2) +
      ' L' + n(cx + r * 0.8) + ' ' + n(cy - r * 0.55) + ' L' + n(cx - r * 0.8) + ' ' + n(cy - r * 0.55) + ' Z" fill="#55524d" stroke="' + INK + '" stroke-width="2"/>');
    s += headSvg(sp, 'grim', { hair: hat });
    // crate of empties, held in both arms
    s += arms(sp, pose);
    var crate = '';
    ['#2e7d32', '#6d4c1f', '#1b5e20', '#8d6e63', '#2e7d32'].forEach(function (c, i) {
      crate += '<rect x="' + (66 + i * 17) + '" y="150" width="7" height="24" rx="2" fill="' + c + '" stroke="' + INK + '" stroke-width="1"/>';
    });
    crate += '<rect x="54" y="168" width="92" height="40" rx="3" fill="#8a5a2b" stroke="' + INK + '" stroke-width="2.5"/>' +
      '<path d="M54 182 H146 M54 195 H146" stroke="#5e3b1a" stroke-width="2"/>';
    s += G('propFront', crate);
    s += hands(sp, pose, '');
    return s;
  }

  var BODY = { plonka: plonka, geeza: geeza, pike: pike };

  /* Full part tree as an SVG string; `spec` is "expression" or "expression|prop". */
  function build(name, spec) {
    var parts = String(spec || 'neutral').split('|');
    var fn = name === 'waiter' ? waiter : BODY[name];
    if (!fn) return '';
    return '<svg viewBox="0 0 200 400" preserveAspectRatio="xMidYMax meet" class="ch ch-' + name + ' rig" data-rig="' + name + '" role="img" aria-label="' + name + '">' +
      '<g data-part="root">' + fn(parts[0] || 'neutral', parts[1] || '') + '</g></svg>';
  }

  S.chars = {
    names: ['plonka', 'geeza', 'pike'],
    build: build,
    draw: function (name, spec) { return BODY[name] ? build(name, spec) : ''; },
    waiter: function () { return build('waiter', 'grim'); },
    spec: SPEC, ik: function (name, side, target) { return SPEC[name] ? ik(SPEC[name], side, target) : null; }, armLens: function (name, side) { return armLens(SPEC[name], side); },
    geom: {
      EX: EX, INK: INK, KAPPA: KAPPA, BROW: BROW, EYE: EYE,
      eyeState: eyeState, eyeGeom: eyeGeom, lidGeom: lidGeom,
      browShape: browShape, browD: browD,
      mouthShape: mouthShape, mouthD: mouthD, mouthExtras: mouthExtras,
      layout: layout, extraParts: extraParts, poseFor: poseFor
    }
  };
})(window.Spooms);
