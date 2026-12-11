/* LEGACY COPY of js/characters.js (Phase 0), test-only. Registers as S.charsV1. Do not edit. */
/* Code-drawn cartoon characters. Each draws into a 200x400 viewBox, feet at ~y390.
   Spec string: "expression" or "expression|prop" (props: glass, cup, muffin, pint, menu). */
window.Spooms = window.Spooms || {};
(function (S) {
  'use strict';

  var INK = '#2b1a12';
  function f(v) { return Math.round(v * 10) / 10; }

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
  /* v1 copy: S.EXPRESSIONS is not redefined here; the live renderer owns it. */

  /* ---------- face parts ---------- */
  function eye(x, y, r, type, look, skin) {
    var rx = r * 0.15, ry = r * 0.17;
    if (type === 'closed') {
      return '<path d="M' + f(x - rx) + ' ' + f(y + r * 0.03) + ' Q' + f(x) + ' ' + f(y - ry * 1.2) + ' ' + f(x + rx) + ' ' + f(y + r * 0.03) +
        '" fill="none" stroke="' + INK + '" stroke-width="' + f(r * 0.06) + '" stroke-linecap="round"/>';
    }
    if (type === 'wide') { rx = r * 0.18; ry = r * 0.22; }
    var pr = type === 'wide' ? r * 0.065 : r * 0.085;
    var px = x + look * rx * 0.45;
    var s = '<ellipse cx="' + f(x) + '" cy="' + f(y) + '" rx="' + f(rx) + '" ry="' + f(ry) + '" fill="#fff" stroke="' + INK + '" stroke-width="' + f(r * 0.03) + '"/>' +
      '<circle cx="' + f(px) + '" cy="' + f(y + r * 0.02) + '" r="' + f(pr) + '" fill="' + INK + '"/>' +
      '<circle cx="' + f(px + pr * 0.35) + '" cy="' + f(y - pr * 0.25) + '" r="' + f(pr * 0.32) + '" fill="#fff"/>';
    if (type === 'lid') {
      var lx = rx * 1.15, ly = ry * 1.15;
      s += '<path d="M' + f(x - lx) + ' ' + f(y) + ' A' + f(lx) + ' ' + f(ly) + ' 0 0 1 ' + f(x + lx) + ' ' + f(y) + ' Z" fill="' + skin + '"/>' +
        '<path d="M' + f(x - lx) + ' ' + f(y) + ' L' + f(x + lx) + ' ' + f(y) + '" stroke="' + INK + '" stroke-width="' + f(r * 0.05) + '" stroke-linecap="round"/>';
    }
    return s;
  }

  var BROW = {
    flat: [0, 0], up: [-0.05, -0.06], high: [-0.15, -0.13], angry: [0.09, -0.05], worried: [-0.09, 0.04]
  };
  function brow(x, by, r, type, side, col) {
    var d;
    if (type === 'smug') d = side < 0 ? [0.04, 0.04] : [-0.12, -0.1];
    else d = BROW[type] || BROW.flat;
    var ix = x - side * r * 0.06, ox = x + side * r * 0.21;
    return '<path d="M' + f(ox) + ' ' + f(by + d[1] * r) + ' L' + f(ix) + ' ' + f(by + d[0] * r) +
      '" stroke="' + col + '" stroke-width="' + f(r * 0.08) + '" stroke-linecap="round"/>';
  }

  function mouth(cx, my, r, type) {
    var w = r * 0.3;
    var st = ' fill="none" stroke="' + INK + '" stroke-width="' + f(r * 0.06) + '" stroke-linecap="round" stroke-linejoin="round"';
    function P(d, extra) { return '<path d="' + d + '"' + (extra || st) + '/>'; }
    switch (type) {
      case 'smile': return P('M' + f(cx - w) + ' ' + f(my - r * 0.04) + ' Q' + f(cx) + ' ' + f(my + r * 0.24) + ' ' + f(cx + w) + ' ' + f(my - r * 0.04));
      case 'frown': return P('M' + f(cx - w * 0.8) + ' ' + f(my + r * 0.08) + ' Q' + f(cx) + ' ' + f(my - r * 0.1) + ' ' + f(cx + w * 0.8) + ' ' + f(my + r * 0.08));
      case 'flatdown': return P('M' + f(cx - w * 0.6) + ' ' + f(my + r * 0.02) + ' Q' + f(cx) + ' ' + f(my - r * 0.03) + ' ' + f(cx + w * 0.6) + ' ' + f(my + r * 0.05));
      case 'laugh':
        return P('M' + f(cx - w) + ' ' + f(my - r * 0.05) + ' Q' + f(cx) + ' ' + f(my + r * 0.42) + ' ' + f(cx + w) + ' ' + f(my - r * 0.05) + ' Z',
            ' fill="#7a1f1f" stroke="' + INK + '" stroke-width="' + f(r * 0.05) + '" stroke-linejoin="round"') +
          '<ellipse cx="' + f(cx) + '" cy="' + f(my + r * 0.2) + '" rx="' + f(w * 0.45) + '" ry="' + f(r * 0.07) + '" fill="#e8737a"/>';
      case 'grin':
        return P('M' + f(cx - w) + ' ' + f(my - r * 0.03) + ' Q' + f(cx) + ' ' + f(my + r * 0.3) + ' ' + f(cx + w) + ' ' + f(my - r * 0.03) + ' Z',
            ' fill="#fff" stroke="' + INK + '" stroke-width="' + f(r * 0.05) + '" stroke-linejoin="round"') +
          P('M' + f(cx - w * 0.9) + ' ' + f(my + r * 0.04) + ' L' + f(cx + w * 0.9) + ' ' + f(my + r * 0.04), ' stroke="' + INK + '" stroke-width="' + f(r * 0.03) + '"');
      case 'o': return '<ellipse cx="' + f(cx) + '" cy="' + f(my + r * 0.04) + '" rx="' + f(r * 0.1) + '" ry="' + f(r * 0.14) + '" fill="#5a1515" stroke="' + INK + '" stroke-width="' + f(r * 0.04) + '"/>';
      case 'small': return '<ellipse cx="' + f(cx) + '" cy="' + f(my) + '" rx="' + f(r * 0.06) + '" ry="' + f(r * 0.05) + '" fill="#5a1515"/>';
      case 'smirk': return P('M' + f(cx - w * 0.5) + ' ' + f(my + r * 0.04) + ' Q' + f(cx + r * 0.05) + ' ' + f(my + r * 0.1) + ' ' + f(cx + w * 0.85) + ' ' + f(my - r * 0.08));
      case 'wavy': return P('M' + f(cx - w * 0.7) + ' ' + f(my) + ' Q' + f(cx - w * 0.35) + ' ' + f(my - r * 0.07) + ' ' + f(cx) + ' ' + f(my) + ' Q' + f(cx + w * 0.35) + ' ' + f(my + r * 0.07) + ' ' + f(cx + w * 0.7) + ' ' + f(my));
      case 'shout':
        return P('M' + f(cx - w * 0.8) + ' ' + f(my - r * 0.06) + ' L' + f(cx + w * 0.8) + ' ' + f(my - r * 0.06) + ' L' + f(cx + w * 0.5) + ' ' + f(my + r * 0.28) + ' L' + f(cx - w * 0.5) + ' ' + f(my + r * 0.28) + ' Z',
          ' fill="#7a1f1f" stroke="' + INK + '" stroke-width="' + f(r * 0.05) + '" stroke-linejoin="round"');
      default: return P('M' + f(cx - w * 0.6) + ' ' + f(my) + ' L' + f(cx + w * 0.6) + ' ' + f(my));
    }
  }

  function extras(cx, cy, r, type) {
    switch (type) {
      case 'sweat':
        return '<path d="M' + f(cx + r * 0.82) + ' ' + f(cy - r * 0.5) + ' q' + f(r * 0.12) + ' ' + f(r * 0.2) + ' 0 ' + f(r * 0.28) + ' q' + f(-r * 0.12) + ' ' + f(-r * 0.08) + ' 0 ' + f(-r * 0.28) + 'z" fill="#8fd3ff" stroke="#3a87b8" stroke-width="1.2"/>';
      case 'red':
        return '<ellipse cx="' + f(cx - r * 0.55) + '" cy="' + f(cy + r * 0.25) + '" rx="' + f(r * 0.18) + '" ry="' + f(r * 0.1) + '" fill="#ff3b3b" opacity=".45"/>' +
          '<ellipse cx="' + f(cx + r * 0.55) + '" cy="' + f(cy + r * 0.25) + '" rx="' + f(r * 0.18) + '" ry="' + f(r * 0.1) + '" fill="#ff3b3b" opacity=".45"/>' +
          '<path d="M' + f(cx + r * 0.6) + ' ' + f(cy - r * 0.95) + ' l' + f(r * 0.12) + ' ' + f(r * 0.12) + ' m' + f(-r * 0.12) + ' 0 l' + f(r * 0.12) + ' ' + f(-r * 0.12) + '" stroke="#d11" stroke-width="' + f(r * 0.06) + '" stroke-linecap="round"/>';
      case 'sniff':
        return '<path d="M' + f(cx + r * 0.22) + ' ' + f(cy + r * 0.05) + ' q' + f(r * 0.1) + ' ' + f(-r * 0.05) + ' ' + f(r * 0.08) + ' ' + f(-r * 0.15) + '" stroke="#b9805e" stroke-width="' + f(r * 0.04) + '" fill="none"/>' +
          '<path d="M' + f(cx + r * 1.15) + ' ' + f(cy - r * 0.1) + ' q' + f(r * 0.15) + ' ' + f(r * 0.1) + ' 0 ' + f(r * 0.2) + ' M' + f(cx + r * 1.35) + ' ' + f(cy - r * 0.2) + ' q' + f(r * 0.2) + ' ' + f(r * 0.2) + ' 0 ' + f(r * 0.4) + '" stroke="#fff" stroke-width="' + f(r * 0.07) + '" fill="none" stroke-linecap="round" opacity=".9"/>';
      case 'q':
        return '<text x="' + f(cx + r * 0.9) + '" y="' + f(cy - r * 0.9) + '" font-family="Bangers, Impact, sans-serif" font-size="' + f(r * 0.8) + '" fill="#fff" stroke="' + INK + '" stroke-width="1.5">?</text>';
      case 'bags':
        return '<path d="M' + f(cx - r * 0.5) + ' ' + f(cy + r * 0.08) + ' q' + f(r * 0.14) + ' ' + f(r * 0.1) + ' ' + f(r * 0.28) + ' 0 M' + f(cx + r * 0.22) + ' ' + f(cy + r * 0.08) + ' q' + f(r * 0.14) + ' ' + f(r * 0.1) + ' ' + f(r * 0.28) + ' 0" stroke="#8a6b9a" stroke-width="' + f(r * 0.05) + '" fill="none"/>';
      default: return '';
    }
  }

  /* Returns { top, mouth } so callers can layer beards/moustaches between them. */
  function face(cx, cy, r, expr, o) {
    var c = EX[expr] || EX.neutral;
    var look = c.look || 0;
    var ex = r * 0.36, ey = cy - r * 0.06;
    var top = '';
    [-1, 1].forEach(function (side) {
      var x = cx + side * ex;
      top += eye(x, ey, r, c.eye, look, o.skin);
      top += brow(x, ey - r * 0.3, r, c.brow, side, o.brow || INK);
    });
    top += '<path d="M' + f(cx - r * 0.02) + ' ' + f(cy + r * 0.04) + ' Q' + f(cx + r * 0.15) + ' ' + f(cy + r * 0.21) + ' ' + f(cx - r * 0.03) + ' ' + f(cy + r * 0.25) +
      '" fill="none" stroke="' + (o.nose || '#b9805e') + '" stroke-width="' + f(r * 0.06) + '" stroke-linecap="round"/>';
    var my = o.mouthY != null ? o.mouthY : cy + r * 0.5;
    return { top: top, mouth: mouth(cx, my, r, c.mouth), extra: extras(cx, cy, r, c.extra) };
  }

  /* ---------- body helpers ---------- */
  function arm(pts, color, w) {
    var d = 'M' + pts[0][0] + ' ' + pts[0][1] + ' L' + pts[1][0] + ' ' + pts[1][1] + ' L' + pts[2][0] + ' ' + pts[2][1];
    return '<path d="' + d + '" fill="none" stroke="' + INK + '" stroke-width="' + (w + 4) + '" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"/>';
  }
  function hand(p, r, skin) {
    return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + r + '" fill="' + skin + '" stroke="' + INK + '" stroke-width="2"/>';
  }
  function headShape(cx, cy, r, skin, jaw) {
    return '<circle cx="' + f(cx - r * 0.97) + '" cy="' + f(cy + r * 0.05) + '" r="' + f(r * 0.18) + '" fill="' + skin + '" stroke="' + INK + '" stroke-width="2"/>' +
      '<circle cx="' + f(cx + r * 0.97) + '" cy="' + f(cy + r * 0.05) + '" r="' + f(r * 0.18) + '" fill="' + skin + '" stroke="' + INK + '" stroke-width="2"/>' +
      '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + r + '" ry="' + f(r * (jaw || 1.05)) + '" fill="' + skin + '" stroke="' + INK + '" stroke-width="2.5"/>';
  }

  /* Props, drawn at a hand position (hands are drawn on top afterwards). */
  function propSvg(prop, h) {
    var x = h[0], y = h[1];
    switch (prop) {
      case 'glass': // Monster with ice, pressed to the forehead
        return '<g transform="translate(' + (x - 8) + ' ' + (y - 6) + ') rotate(-12)">' +
          '<rect x="-11" y="-30" width="22" height="44" rx="3" fill="rgba(220,255,235,.4)" stroke="#7fbf9f" stroke-width="2"/>' +
          '<rect x="-9" y="-16" width="18" height="28" rx="2" fill="#a6e22e" opacity=".85"/>' +
          '<rect x="-7" y="-22" width="7" height="7" rx="1.5" fill="#fff" opacity=".85"/><rect x="1" y="-18" width="6" height="6" rx="1.5" fill="#fff" opacity=".8"/>' +
          '<circle cx="-5" cy="2" r="1.2" fill="#fff"/><circle cx="4" cy="-4" r="1" fill="#fff"/><circle cx="6" cy="6" r="1.2" fill="#fff"/></g>';
      case 'cup':
        return '<g transform="translate(' + x + ' ' + (y - 6) + ')">' +
          '<path d="M10 -6 q8 0 8 7 q0 7 -8 7" fill="none" stroke="' + INK + '" stroke-width="3"/>' +
          '<rect x="-11" y="-14" width="22" height="22" rx="3" fill="#fff" stroke="' + INK + '" stroke-width="2"/>' +
          '<rect x="-11" y="-6" width="22" height="5" fill="#7c1f2c"/>' +
          '<path d="M-4 -18 q-4 -6 0 -12 M4 -18 q-4 -6 0 -12" stroke="#ccc" stroke-width="2" fill="none" stroke-linecap="round"/></g>';
      case 'muffin':
        return '<g transform="translate(' + x + ' ' + (y - 14) + ')">' +
          '<path d="M-12 0 L-9 14 L9 14 L12 0 Z" fill="#d9b070" stroke="' + INK + '" stroke-width="2"/>' +
          '<path d="M-14 1 Q-14 -14 0 -14 Q14 -14 14 1 Z" fill="#8a5326" stroke="' + INK + '" stroke-width="2"/>' +
          '<circle cx="-5" cy="-6" r="1.6" fill="#3b1d0c"/><circle cx="4" cy="-9" r="1.6" fill="#3b1d0c"/><circle cx="6" cy="-3" r="1.4" fill="#3b1d0c"/></g>';
      case 'carton': // 4am Chinese takeaway, eaten with a fish slice
        return '<g transform="translate(' + x + ' ' + (y - 12) + ')">' +
          '<path d="M-14 -12 L14 -12 L10 14 L-10 14 Z" fill="#fff" stroke="' + INK + '" stroke-width="2"/>' +
          '<rect x="-9" y="-4" width="18" height="8" fill="#c62828"/>' +
          '<path d="M-6 -14 q6 -10 12 0" stroke="#d9a441" stroke-width="3" fill="none"/>' +
          '<path d="M8 -12 L30 -38" stroke="#555" stroke-width="3"/><rect x="24" y="-50" width="12" height="16" rx="2" fill="#888" transform="rotate(40 30 -42)"/></g>';
      case 'pint':
        return '<g transform="translate(' + x + ' ' + (y - 14) + ')">' +
          '<path d="M-12 -22 L12 -22 L9 18 L-9 18 Z" fill="#f2b632" stroke="' + INK + '" stroke-width="2"/>' +
          '<path d="M-12 -22 L12 -22 L11.5 -15 L-11.5 -15 Z" fill="#fffbe9"/>' +
          '<path d="M-7 -10 L-5 12" stroke="#fff" stroke-width="2" opacity=".6"/></g>';
      default: return '';
    }
  }
  function menuSvg(x, y) {
    return '<g transform="translate(' + x + ' ' + y + ') rotate(-4)">' +
      '<rect x="-40" y="-44" width="80" height="78" rx="4" fill="#fbf1d8" stroke="#7c1f2c" stroke-width="3"/>' +
      '<text x="0" y="-26" text-anchor="middle" font-family="Bangers, Impact, sans-serif" font-size="15" fill="#7c1f2c">MENU</text>' +
      '<path d="M-30 -14 H30 M-30 -4 H18 M-30 6 H26 M-30 16 H10 M-30 24 H22" stroke="#8a6a4a" stroke-width="2.5" stroke-linecap="round"/>' +
      '<text x="26" y="20" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="800" font-size="9" fill="#c0392b">£2?!</text></g>';
  }

  function poseFor(prop) {
    if (prop === 'glass') return { l: 'down', r: 'raised' };
    if (prop === 'menu') return { l: 'menu', r: 'menu' };
    if (prop) return { l: 'down', r: 'hold' };
    return { l: 'down', r: 'down' };
  }

  /* ---------- PLONKA ---------- */
  function plonka(expr, prop) {
    var skin = '#ecb995', cx = 100, cy = 62, r = 34, shirt = 'url(#flamingo)';
    var L = { down: [[54, 128], [42, 182], [48, 232]], menu: [[54, 128], [42, 180], [66, 174]] };
    var R = { down: [[146, 128], [160, 182], [150, 228]], raised: [[146, 128], [182, 116], [140, 46]],
              hold: [[146, 128], [162, 188], [130, 182]], menu: [[146, 128], [158, 180], [134, 170]] };
    R.bike = [[146, 128], [162, 184], [150, 232]];
    var pose = prop === 'ebike' ? { l: 'down', r: 'bike' } : poseFor(prop);
    var s = '';
    // walking stick (on the e-bike it hangs off the handlebars instead)
    if (prop !== 'ebike') {
      var stick = 'M176 392 L166 238 Q163 220 147 226';
      s += '<path d="' + stick + '" fill="none" stroke="' + INK + '" stroke-width="9" stroke-linecap="round"/>' +
           '<path d="' + stick + '" fill="none" stroke="#7a4b26" stroke-width="5" stroke-linecap="round"/>' +
           '<path d="M175 376 L177 392" stroke="#c9a24a" stroke-width="5" stroke-linecap="round"/>';
    }
    // leather trousers
    s += '<path d="M52 236 L99 236 L96 378 L60 378 Z" fill="#1d1513" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>' +
         '<path d="M101 236 L148 236 L140 378 L104 378 Z" fill="#1d1513" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>' +
         '<path d="M67 252 Q73 310 70 370 M118 252 Q123 310 120 370" stroke="#fff" stroke-opacity=".3" stroke-width="4" fill="none" stroke-linecap="round"/>' +
         '<path d="M80 300 q7 5 12 0 M112 322 q6 5 11 0 M76 340 q6 4 11 0" stroke="#fff" stroke-opacity=".2" stroke-width="2" fill="none"/>';
    s += '<ellipse cx="76" cy="384" rx="25" ry="9" fill="#141010" stroke="' + INK + '" stroke-width="2"/>' +
         '<ellipse cx="124" cy="384" rx="25" ry="9" fill="#141010" stroke="' + INK + '" stroke-width="2"/>';
    // neck + flamingo shirt
    s += '<rect x="87" y="86" width="26" height="26" fill="' + skin + '" stroke="' + INK + '" stroke-width="2"/>';
    s += '<path d="M46 122 Q100 100 154 122 L160 240 Q100 252 40 240 Z" fill="' + shirt + '" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>';
    s += '<path d="M88 106 L100 134 L112 106 Z" fill="' + skin + '"/>' +
         '<path d="M96 122 q2 -4 4 0 q2 -4 4 0" stroke="#3a2417" stroke-width="1.6" fill="none"/>' +
         '<path d="M84 104 L100 121 L92 134 L79 112 Z M116 104 L100 121 L108 134 L121 112 Z" fill="#6f2d93" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/>';
    [152, 176, 200].forEach(function (y) { s += '<circle cx="100" cy="' + y + '" r="2.3" fill="#f5e6c8" stroke="' + INK + '" stroke-width="1"/>'; });
    s += '<rect x="42" y="228" width="116" height="12" fill="#3b2416" stroke="' + INK + '" stroke-width="2"/>' +
         '<rect x="92" y="227" width="16" height="14" rx="2" fill="#e1b84a" stroke="' + INK + '" stroke-width="1.5"/>';
    // arms
    s += arm(L[pose.l], shirt, 22) + arm(R[pose.r], shirt, 22);
    // head + beard
    s += headShape(cx, cy, r, skin, 1.08);
    var F = face(cx, cy, r, expr, { skin: skin, mouthY: cy + r * 0.62, brow: '#2e1c12' });
    s += '<path d="M' + f(cx - r * 0.99) + ' ' + f(cy + r * 0.02) + ' Q' + f(cx - r * 0.98) + ' ' + f(cy + r * 1.2) + ' ' + f(cx) + ' ' + f(cy + r * 1.28) +
         ' Q' + f(cx + r * 0.98) + ' ' + f(cy + r * 1.2) + ' ' + f(cx + r * 0.99) + ' ' + f(cy + r * 0.02) +
         ' Q' + f(cx + r * 0.75) + ' ' + f(cy + r * 0.4) + ' ' + f(cx) + ' ' + f(cy + r * 0.34) +
         ' Q' + f(cx - r * 0.75) + ' ' + f(cy + r * 0.4) + ' ' + f(cx - r * 0.99) + ' ' + f(cy + r * 0.02) + ' Z" fill="#3b2618" stroke="' + INK + '" stroke-width="2"/>';
    s += '<ellipse cx="' + cx + '" cy="' + f(cy + r * 0.66) + '" rx="' + f(r * 0.34) + '" ry="' + f(r * 0.2) + '" fill="' + skin + '"/>';
    s += F.top + F.mouth;
    s += '<path d="M' + f(cx - r * 0.4) + ' ' + f(cy + r * 0.54) + ' Q' + f(cx - r * 0.15) + ' ' + f(cy + r * 0.36) + ' ' + f(cx) + ' ' + f(cy + r * 0.46) +
         ' Q' + f(cx + r * 0.15) + ' ' + f(cy + r * 0.36) + ' ' + f(cx + r * 0.4) + ' ' + f(cy + r * 0.54) +
         ' Q' + f(cx) + ' ' + f(cy + r * 0.5) + ' ' + f(cx - r * 0.4) + ' ' + f(cy + r * 0.54) + ' Z" fill="#3b2618"/>';
    // orange glasses
    var ey = cy - r * 0.06;
    [-1, 1].forEach(function (side) {
      var x = cx + side * r * 0.36;
      s += '<rect x="' + f(x - r * 0.25) + '" y="' + f(ey - r * 0.2) + '" width="' + f(r * 0.5) + '" height="' + f(r * 0.4) + '" rx="' + f(r * 0.13) +
           '" fill="rgba(255,150,40,.22)" stroke="#ff7a00" stroke-width="' + f(r * 0.08) + '"/>';
    });
    s += '<path d="M' + f(cx - r * 0.11) + ' ' + f(ey) + ' Q' + cx + ' ' + f(ey - r * 0.07) + ' ' + f(cx + r * 0.11) + ' ' + f(ey) + '" stroke="#ff7a00" stroke-width="' + f(r * 0.07) + '" fill="none"/>' +
         '<path d="M' + f(cx - r * 0.61) + ' ' + f(ey - r * 0.05) + ' L' + f(cx - r * 0.95) + ' ' + f(ey) + ' M' + f(cx + r * 0.61) + ' ' + f(ey - r * 0.05) + ' L' + f(cx + r * 0.95) + ' ' + f(ey) + '" stroke="#ff7a00" stroke-width="' + f(r * 0.06) + '"/>';
    // swept dark hair + sideburns
    s += '<path d="M' + f(cx - r * 1.0) + ' ' + f(cy - r * 0.02) + ' Q' + f(cx - r * 1.14) + ' ' + f(cy - r * 1.05) + ' ' + f(cx - r * 0.2) + ' ' + f(cy - r * 1.22) +
         ' Q' + f(cx + r * 0.85) + ' ' + f(cy - r * 1.32) + ' ' + f(cx + r * 1.06) + ' ' + f(cy - r * 0.45) + ' L' + f(cx + r * 1.0) + ' ' + f(cy - r * 0.05) +
         ' Q' + f(cx + r * 0.88) + ' ' + f(cy - r * 0.6) + ' ' + f(cx + r * 0.3) + ' ' + f(cy - r * 0.74) +
         ' Q' + f(cx - r * 0.3) + ' ' + f(cy - r * 0.58) + ' ' + f(cx - r * 0.55) + ' ' + f(cy - r * 0.86) +
         ' Q' + f(cx - r * 0.82) + ' ' + f(cy - r * 0.5) + ' ' + f(cx - r * 1.0) + ' ' + f(cy - r * 0.02) + ' Z" fill="#3a2417" stroke="' + INK + '" stroke-width="2"/>' +
         '<path d="M' + f(cx - r * 0.3) + ' ' + f(cy - r * 1.05) + ' Q' + f(cx + r * 0.3) + ' ' + f(cy - r * 1.18) + ' ' + f(cx + r * 0.8) + ' ' + f(cy - r * 0.7) + '" stroke="#6b4a33" stroke-width="2" fill="none"/>';
    s += F.extra;
    // props + hands
    if (prop === 'menu') s += menuSvg(100, 172);
    else if (prop === 'ebike') s += ebikeSvg();
    else s += propSvg(prop, R[pose.r][2]);
    s += hand(L[pose.l][2], 10, skin) + hand(R[pose.r][2], 10, skin);
    return s;
  }

  /* Plonka's electric bicycle, parked in front of him. Green. */
  function ebikeSvg() {
    var frame = '#2fb84a', s = '';
    function tube(d, w, c) {
      return '<path d="' + d + '" fill="none" stroke="' + INK + '" stroke-width="' + (w + 3) + '" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"/>';
    }
    function wheel(x, y) {
      var w = '<circle cx="' + x + '" cy="' + y + '" r="36" fill="none" stroke="' + INK + '" stroke-width="8"/>' +
        '<circle cx="' + x + '" cy="' + y + '" r="31" fill="none" stroke="#555" stroke-width="2"/>';
      for (var a = 0; a < 180; a += 30) {
        var rad = a * Math.PI / 180, dx = f(Math.cos(rad) * 31), dy = f(Math.sin(rad) * 31);
        w += '<path d="M' + f(x - dx) + ' ' + f(y - dy) + ' L' + f(x + dx) + ' ' + f(y + dy) + '" stroke="#999" stroke-width="1"/>';
      }
      return w + '<circle cx="' + x + '" cy="' + y + '" r="5" fill="#ccc" stroke="' + INK + '" stroke-width="1.5"/>';
    }
    s += wheel(46, 352) + wheel(160, 352);
    s += tube('M46 352 L92 274 L100 344 Z', 6, frame);
    s += tube('M92 282 L150 258 M150 252 L160 352 M150 262 L100 344', 7, frame);
    // battery on the down tube, the bit doing all the work
    s += '<g transform="translate(126 300) rotate(-59)"><rect x="-26" y="-8" width="52" height="16" rx="5" fill="#222" stroke="' + INK + '" stroke-width="2"/>' +
         '<path d="M-3 -6 L-8 1 L-1 1 L-5 7 L5 -2 L-2 -2 Z" fill="#ffe14a"/></g>';
    s += '<circle cx="100" cy="344" r="9" fill="#888" stroke="' + INK + '" stroke-width="2"/>';
    s += tube('M78 268 L104 266', 6, '#111');
    s += tube('M150 252 L146 234 M134 234 L162 232', 5, '#333');
    s += '<circle cx="158" cy="246" r="5" fill="#fff6a0" stroke="' + INK + '" stroke-width="1.5"/>';
    // walking stick hooked over the handlebars
    s += tube('M138 232 Q134 220 144 218 M140 234 L124 330', 4, '#7a4b26');
    return s;
  }

  /* ---------- GEEZA ---------- */
  function geeza(expr, prop) {
    var skin = '#f0c3a6', cx = 100, cy = 90, r = 31, jacket = '#2459b8', jDark = '#1b4594';
    var L = { down: [[62, 146], [50, 200], [56, 250]], menu: [[62, 146], [52, 196], [74, 190]] };
    var R = { down: [[138, 146], [150, 200], [144, 250]], hold: [[138, 146], [154, 204], [126, 198]],
              raised: [[138, 146], [168, 132], [132, 74]], menu: [[138, 146], [150, 196], [126, 190]] };
    var pose = poseFor(prop);
    var s = '';
    // jeans
    s += '<path d="M60 252 L99 252 L97 376 L63 376 Z" fill="#4470a6" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>' +
         '<path d="M101 252 L140 252 L137 376 L103 376 Z" fill="#4470a6" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>' +
         '<path d="M82 262 L81 372 M120 262 L121 372" stroke="#6d95c7" stroke-width="2" stroke-dasharray="4 3"/>' +
         '<path d="M63 366 H97 M103 366 H137" stroke="#2f5585" stroke-width="3"/>';
    // white sneakers
    s += '<path d="M56 371 L99 371 L101 388 Q78 394 52 388 Q50 378 56 371 Z" fill="#fff" stroke="' + INK + '" stroke-width="2"/>' +
         '<path d="M101 371 L144 371 Q150 378 148 388 Q122 394 99 388 Z" fill="#fff" stroke="' + INK + '" stroke-width="2"/>' +
         '<path d="M53 385 Q78 391 101 385 M99 385 Q122 391 147 385" stroke="#bbb" stroke-width="3" fill="none"/>' +
         '<path d="M66 376 l8 0 M70 380 l8 0 M114 376 l8 0 M118 380 l8 0" stroke="#aaa" stroke-width="1.5"/>';
    // neck + Regatta-style jacket
    s += '<rect x="88" y="112" width="24" height="22" fill="' + skin + '" stroke="' + INK + '" stroke-width="2"/>';
    s += '<path d="M58 140 Q100 122 142 140 L148 256 Q100 264 52 256 Z" fill="' + jacket + '" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>';
    s += '<path d="M53 244 Q100 252 147 244 L148 256 Q100 264 52 256 Z" fill="' + jDark + '"/>';
    s += '<path d="M78 124 L122 124 L127 142 Q100 150 73 142 Z" fill="' + jDark + '" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/>';
    s += '<path d="M100 142 L100 258" stroke="#d8e2f5" stroke-width="2.5"/><rect x="97" y="150" width="6" height="10" rx="1.5" fill="#d8e2f5" stroke="' + INK + '" stroke-width="1"/>';
    s += '<path d="M66 196 L80 214 M134 196 L120 214" stroke="#173a7d" stroke-width="3" stroke-linecap="round"/>';
    s += '<rect x="116" y="158" width="14" height="5" rx="1" fill="#f2f2f2" opacity=".9"/>';
    // arms
    s += arm(L[pose.l], jacket, 20) + arm(R[pose.r], jacket, 20);
    // head
    s += headShape(cx, cy, r, skin, 1.08);
    var F = face(cx, cy, r, expr, { skin: skin, brow: '#9a978d', nose: '#c88f70' });
    s += F.top + F.mouth;
    // crow's feet: experience
    s += '<path d="M' + f(cx - r * 0.66) + ' ' + f(cy - r * 0.02) + ' l' + f(-r * 0.12) + ' ' + f(r * 0.05) + ' M' + f(cx + r * 0.66) + ' ' + f(cy - r * 0.02) + ' l' + f(r * 0.12) + ' ' + f(r * 0.05) +
         '" stroke="#c88f70" stroke-width="1.5"/>';
    // neat white hair
    s += '<path d="M' + f(cx - r * 1.03) + ' ' + f(cy - r * 0.02) + ' Q' + f(cx - r * 1.16) + ' ' + f(cy - r * 0.8) + ' ' + f(cx - r * 0.6) + ' ' + f(cy - r * 1.06) +
         ' Q' + f(cx - r * 0.3) + ' ' + f(cy - r * 1.3) + ' ' + f(cx) + ' ' + f(cy - r * 1.14) + ' Q' + f(cx + r * 0.35) + ' ' + f(cy - r * 1.32) + ' ' + f(cx + r * 0.66) + ' ' + f(cy - r * 1.06) +
         ' Q' + f(cx + r * 1.16) + ' ' + f(cy - r * 0.8) + ' ' + f(cx + r * 1.03) + ' ' + f(cy - r * 0.02) +
         ' Q' + f(cx + r * 0.95) + ' ' + f(cy - r * 0.55) + ' ' + f(cx + r * 0.58) + ' ' + f(cy - r * 0.7) +
         ' Q' + f(cx) + ' ' + f(cy - r * 0.56) + ' ' + f(cx - r * 0.58) + ' ' + f(cy - r * 0.7) +
         ' Q' + f(cx - r * 0.95) + ' ' + f(cy - r * 0.55) + ' ' + f(cx - r * 1.03) + ' ' + f(cy - r * 0.02) + ' Z" fill="#f4f3ee" stroke="#8f8d85" stroke-width="2"/>' +
         '<path d="M' + f(cx - r * 0.5) + ' ' + f(cy - r * 0.95) + ' Q' + f(cx) + ' ' + f(cy - r * 1.05) + ' ' + f(cx + r * 0.4) + ' ' + f(cy - r * 0.9) + '" stroke="#d6d4cb" stroke-width="2" fill="none"/>';
    s += F.extra;
    if (prop === 'menu') s += menuSvg(100, 194);
    else s += propSvg(prop, R[pose.r][2]);
    s += hand(L[pose.l][2], 9, skin) + hand(R[pose.r][2], 9, skin);
    return s;
  }

  /* ---------- PIKE ---------- */
  function pike(expr, prop) {
    var skin = '#f6d6c0', cx = 100, cy = 116, r = 29, black = '#1e1e1e';
    var L = { down: [[76, 168], [66, 216], [70, 264]], menu: [[76, 168], [66, 214], [80, 210]] };
    var R = { down: [[124, 168], [134, 216], [130, 264]], hold: [[124, 168], [138, 220], [114, 212]],
              raised: [[124, 168], [148, 150], [120, 100]], menu: [[124, 168], [134, 214], [120, 210]],
              beak: [[124, 168], [158, 166], [150, 134]] };
    L.flap = [[76, 168], [46, 176], [62, 200]];
    var pose = prop === 'tongs' ? { l: 'flap', r: 'beak' } : poseFor(prop);
    var s = '';
    // black trousers
    s += '<path d="M73 266 L99 266 L98 378 L77 378 Z" fill="#121212" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>' +
         '<path d="M101 266 L127 266 L123 378 L102 378 Z" fill="#121212" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>' +
         '<path d="M87 272 L87 374 M113 272 L112 374" stroke="#333" stroke-width="1.5"/>';
    s += '<ellipse cx="86" cy="384" rx="16" ry="7" fill="#6b4226" stroke="' + INK + '" stroke-width="2"/>' +
         '<ellipse cx="114" cy="384" rx="16" ry="7" fill="#6b4226" stroke="' + INK + '" stroke-width="2"/>';
    // black turtleneck
    s += '<path d="M72 164 Q100 152 128 164 L131 270 Q100 276 69 270 Z" fill="' + black + '" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>';
    s += '<rect x="85" y="136" width="30" height="28" rx="7" fill="' + black + '" stroke="' + INK + '" stroke-width="2"/>';
    [91, 97, 103, 109].forEach(function (x) { s += '<path d="M' + x + ' 140 L' + x + ' 160" stroke="#3a3a3a" stroke-width="1.5"/>'; });
    // arms
    s += arm(L[pose.l], black, 15) + arm(R[pose.r], black, 15);
    // head
    s += headShape(cx, cy, r, skin, 1.06);
    var F = face(cx, cy, r, expr, { skin: skin, brow: '#c9a440', nose: '#d29b7e' });
    s += F.top + F.mouth;
    // the beard that never grew: three brave hairs
    s += '<path d="M' + f(cx - 4) + ' ' + f(cy + r * 0.97) + ' l-1 4 M' + cx + ' ' + f(cy + r * 1.01) + ' l0 4.5 M' + f(cx + 4) + ' ' + f(cy + r * 0.97) + ' l1 4" stroke="#c9a440" stroke-width="1.3" stroke-linecap="round"/>';
    // messy blonde fringe
    s += '<path d="M' + f(cx - r * 1.02) + ' ' + f(cy - r * 0.08) + ' Q' + f(cx - r * 1.08) + ' ' + f(cy - r * 1.02) + ' ' + f(cx - r * 0.2) + ' ' + f(cy - r * 1.16) +
         ' Q' + f(cx + r * 0.75) + ' ' + f(cy - r * 1.22) + ' ' + f(cx + r * 1.04) + ' ' + f(cy - r * 0.3) +
         ' L' + f(cx + r * 0.9) + ' ' + f(cy - r * 0.36) + ' L' + f(cx + r * 0.76) + ' ' + f(cy - r * 0.62) + ' L' + f(cx + r * 0.55) + ' ' + f(cy - r * 0.46) +
         ' L' + f(cx + r * 0.36) + ' ' + f(cy - r * 0.72) + ' L' + f(cx + r * 0.14) + ' ' + f(cy - r * 0.5) + ' L' + f(cx - r * 0.1) + ' ' + f(cy - r * 0.76) +
         ' L' + f(cx - r * 0.3) + ' ' + f(cy - r * 0.5) + ' L' + f(cx - r * 0.56) + ' ' + f(cy - r * 0.72) + ' L' + f(cx - r * 0.72) + ' ' + f(cy - r * 0.44) +
         ' L' + f(cx - r * 0.96) + ' ' + f(cy - r * 0.42) + ' Z" fill="#f2cf63" stroke="#a8862a" stroke-width="2" stroke-linejoin="round"/>' +
         '<path d="M' + f(cx - r * 0.6) + ' ' + f(cy - r * 1.0) + ' Q' + f(cx) + ' ' + f(cy - r * 1.1) + ' ' + f(cx + r * 0.6) + ' ' + f(cy - r * 0.9) + '" stroke="#fbe7a2" stroke-width="2" fill="none"/>';
    s += F.extra;
    if (prop === 'menu') s += menuSvg(100, 212);
    else if (prop === 'tongs') {
      // kitchen tongs in the mouth, as a duck's beak
      var my = cy + r * 0.5;
      s += '<path d="M' + (cx - 2) + ' ' + f(my - 2) + ' L' + (cx + 52) + ' ' + f(my - 10) + ' M' + (cx - 2) + ' ' + f(my + 2) + ' L' + (cx + 52) + ' ' + f(my + 9) +
           '" stroke="' + INK + '" stroke-width="7" stroke-linecap="round"/>' +
           '<path d="M' + (cx - 2) + ' ' + f(my - 2) + ' L' + (cx + 52) + ' ' + f(my - 10) + ' M' + (cx - 2) + ' ' + f(my + 2) + ' L' + (cx + 52) + ' ' + f(my + 9) +
           '" stroke="#d9dde0" stroke-width="4" stroke-linecap="round"/>' +
           '<path d="M' + (cx + 48) + ' ' + f(my - 12) + ' l6 -3 M' + (cx + 48) + ' ' + f(my + 11) + ' l6 3" stroke="#9aa0a4" stroke-width="3" stroke-linecap="round"/>';
    }
    else s += propSvg(prop, R[pose.r][2]);
    s += hand(L[pose.l][2], 7.5, skin) + hand(R[pose.r][2], 7.5, skin);
    return s;
  }

  /* ---------- THE GRIM WAITER ---------- */
  function waiter() {
    var skin = '#e3d7cc', cx = 100, cy = 80, r = 30;
    var s = '';
    s += '<path d="M66 250 L98 250 L96 380 L70 380 Z M102 250 L134 250 L130 380 L104 380 Z" fill="#161616" stroke="' + INK + '" stroke-width="2.5"/>';
    s += '<ellipse cx="82" cy="385" rx="17" ry="7" fill="#111"/><ellipse cx="118" cy="385" rx="17" ry="7" fill="#111"/>';
    s += '<rect x="88" y="104" width="24" height="22" fill="' + skin + '" stroke="' + INK + '" stroke-width="2"/>';
    s += '<path d="M60 130 Q100 114 140 130 L144 254 Q100 262 56 254 Z" fill="#222" stroke="' + INK + '" stroke-width="2.5"/>';
    s += '<path d="M70 160 L130 160 L136 262 L64 262 Z" fill="#23392f" stroke="' + INK + '" stroke-width="2"/>';
    s += '<rect x="112" y="136" width="22" height="10" rx="2" fill="#f2e6c8" stroke="' + INK + '" stroke-width="1"/>' +
         '<text x="123" y="143.5" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="800" font-size="5" fill="#7c1f2c">HAPPY TO HELP</text>';
    s += headShape(cx, cy, r, skin, 1.1);
    var F = face(cx, cy, r, 'grim', { skin: skin, brow: '#444' });
    s += F.top + F.mouth + F.extra;
    s += '<path d="M' + f(cx - r) + ' ' + f(cy - r * 0.2) + ' Q' + f(cx - r) + ' ' + f(cy - r * 1.15) + ' ' + cx + ' ' + f(cy - r * 1.14) + ' Q' + f(cx + r) + ' ' + f(cy - r * 1.15) + ' ' + f(cx + r) + ' ' + f(cy - r * 0.2) +
         ' L' + f(cx + r * 0.8) + ' ' + f(cy - r * 0.55) + ' L' + f(cx - r * 0.8) + ' ' + f(cy - r * 0.55) + ' Z" fill="#55524d" stroke="' + INK + '" stroke-width="2"/>';
    // crate of empties
    s += arm([[64, 138], [52, 170], [62, 186]], '#222', 16) + arm([[136, 138], [148, 170], [138, 186]], '#222', 16);
    ['#2e7d32', '#6d4c1f', '#1b5e20', '#8d6e63', '#2e7d32'].forEach(function (c, i) {
      var x = 66 + i * 17;
      s += '<rect x="' + x + '" y="150" width="7" height="24" rx="2" fill="' + c + '" stroke="' + INK + '" stroke-width="1"/>';
    });
    s += '<rect x="54" y="168" width="92" height="40" rx="3" fill="#8a5a2b" stroke="' + INK + '" stroke-width="2.5"/>' +
         '<path d="M54 182 H146 M54 195 H146" stroke="#5e3b1a" stroke-width="2"/>';
    s += hand([62, 186], 8, skin) + hand([138, 186], 8, skin);
    return '<svg viewBox="0 0 200 400" preserveAspectRatio="xMidYMax meet">' + s + '</svg>';
  }

  var BODY = { plonka: plonka, geeza: geeza, pike: pike };

  S.charsV1 = {
    draw: function (name, spec) {
      var parts = String(spec || 'neutral').split('|');
      var fn = BODY[name];
      if (!fn) return '';
      return '<svg viewBox="0 0 200 400" preserveAspectRatio="xMidYMax meet" class="ch ch-' + name + '" role="img" aria-label="' + name + '">' +
        fn(parts[0] || 'neutral', parts[1] || '') + '</svg>';
    },
    waiter: waiter
  };
})(window.Spooms);
