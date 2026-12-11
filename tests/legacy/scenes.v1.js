/* LEGACY COPY of js/scenes.js (Phase 5), test-only. Registers as S.scenesV1 (no pattern injection). Do not edit. */
/* SVG backgrounds (800x450) plus shared patterns: flamingo shirt, THE carpet, leopard pyjamas. */
window.Spooms = window.Spooms || {};
(function (S) {
  'use strict';

  var DEFS =
    '<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>' +
    '<pattern id="flamingo" width="36" height="36" patternUnits="userSpaceOnUse">' +
      '<rect width="36" height="36" fill="#8b3fb3"/>' +
      '<path d="M1 31 q6 -9 12 -2 q-6 3 -12 2z" fill="#36b37e"/>' +
      '<g transform="translate(15 3)">' +
        '<ellipse cx="7" cy="12" rx="6" ry="3.6" fill="#ff7eb9"/>' +
        '<path d="M11 11 Q14 4 11 1.5 Q8.5 0 9 3" fill="none" stroke="#ff7eb9" stroke-width="2.2" stroke-linecap="round"/>' +
        '<path d="M9 3 l-2.6 1.4" stroke="#2b1a12" stroke-width="1.4" stroke-linecap="round"/>' +
        '<path d="M7 15 L7 24 M7 19 L10 21" stroke="#ffb0d4" stroke-width="1.2" fill="none"/>' +
      '</g>' +
    '</pattern>' +
    '<pattern id="carpet" width="80" height="80" patternUnits="userSpaceOnUse">' +
      '<rect width="80" height="80" fill="#6b1b2a"/>' +
      '<circle cx="40" cy="40" r="22" fill="none" stroke="#d1a243" stroke-width="5"/>' +
      '<circle cx="40" cy="40" r="10" fill="#1f6f6b"/>' +
      '<path d="M0 0 Q20 20 0 40 M80 0 Q60 20 80 40 M0 80 Q20 60 0 40 M80 80 Q60 60 80 40" fill="none" stroke="#2b8a7e" stroke-width="5"/>' +
      '<circle cx="0" cy="0" r="8" fill="#e0b24f"/><circle cx="80" cy="0" r="8" fill="#e0b24f"/><circle cx="0" cy="80" r="8" fill="#e0b24f"/><circle cx="80" cy="80" r="8" fill="#e0b24f"/>' +
      '<path d="M40 8 l4 8 -4 4 -4 -4z M40 72 l4 -8 -4 -4 -4 4z M8 40 l8 4 4 -4 -4 -4z M72 40 l-8 4 -4 -4 4 -4z" fill="#f2d27a"/>' +
    '</pattern>' +
    '<pattern id="leopard" width="24" height="24" patternUnits="userSpaceOnUse">' +
      '<rect width="24" height="24" fill="#e7b64a"/>' +
      '<path d="M4 5 q3 -3 6 0 q-1 4 -6 0z M15 14 q4 -2 6 2 q-3 3 -6 -2z M5 17 q2 -2 4 1 q-2 2 -4 -1z" fill="#5a3412"/>' +
    '</pattern>' +
    '<pattern id="bricks" width="40" height="20" patternUnits="userSpaceOnUse">' +
      '<rect width="40" height="20" fill="#9b4a32"/>' +
      '<path d="M0 0.5 H40 M0 10 H40 M10 0 V10 M30 10 V20" stroke="#6e2f1f" stroke-width="1.6"/>' +
    '</pattern>' +
    '<pattern id="wallpaper" width="30" height="30" patternUnits="userSpaceOnUse">' +
      '<rect width="30" height="30" fill="#e9dcbc"/>' +
      '<path d="M15 5 q4 6 0 11 q-4 -5 0 -11z" fill="#d8c598"/>' +
      '<rect x="0" width="2" height="30" fill="#dccb9f"/>' +
    '</pattern>' +
    '<linearGradient id="floorShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".5"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>' +
    '<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ec9e8"/><stop offset="1" stop-color="#f6e3c4"/></linearGradient>' +
    '<radialGradient id="glow"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".85"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient>' +
    '<linearGradient id="windowG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe3f5"/><stop offset="1" stop-color="#f0f8fb"/></linearGradient>' +
    '<linearGradient id="warmWin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe3a0"/><stop offset="1" stop-color="#f0a94a"/></linearGradient>' +
    '<linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a4426"/><stop offset="1" stop-color="#4a2414"/></linearGradient>' +
    '</defs></svg>';

  function wrap(inner) {
    return '<svg viewBox="0 0 800 450" preserveAspectRatio="xMidYMax slice" aria-hidden="true">' + inner + '</svg>';
  }
  function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }

  function archWindow(x) {
    return '<g transform="translate(' + x + ' 36)">' +
      '<path d="M0 150 V50 Q0 0 50 0 Q100 0 100 50 V150 Z" fill="url(#windowG)" stroke="#3a1d10" stroke-width="8"/>' +
      '<path d="M50 0 V150 M0 78 H100" stroke="#3a1d10" stroke-width="5"/></g>';
  }
  function lamp(x) {
    return '<line x1="' + x + '" y1="0" x2="' + x + '" y2="44" stroke="#2a1a10" stroke-width="2"/>' +
      '<circle cx="' + x + '" cy="64" r="50" fill="url(#glow)"/>' +
      '<path d="M' + (x - 18) + ' 62 Q' + x + ' 36 ' + (x + 18) + ' 62 Z" fill="#c9a24a" stroke="#6b4a1a" stroke-width="2"/>';
  }
  function poster(x, y, w, h, lines, size) {
    var s = '<g transform="translate(' + x + ' ' + y + ')">' +
      '<rect width="' + w + '" height="' + h + '" fill="#3b2416"/>' +
      '<rect x="6" y="6" width="' + (w - 12) + '" height="' + (h - 12) + '" fill="#ead9b0"/>';
    var fs = size || 12, lh = fs * 1.25, y0 = h / 2 - ((lines.length - 1) * lh) / 2 + fs * 0.35;
    lines.forEach(function (t, i) {
      s += '<text x="' + w / 2 + '" y="' + (y0 + i * lh) + '" text-anchor="middle" font-family="Georgia, serif" font-size="' + fs + '" fill="#4a2f1d"' + (i === 0 ? ' font-weight="700"' : '') + '>' + esc(t) + '</text>';
    });
    return s + '</g>';
  }

  function interior() {
    var s = '<rect width="800" height="450" fill="#e9dcbc"/><rect width="800" height="214" fill="url(#wallpaper)"/>';
    s += archWindow(36) + archWindow(664);
    s += poster(300, 46, 200, 112, ['THIS BUILDING WAS', 'ONCE A BANK (1887).', 'IT STILL TAKES', 'YOUR MONEY.'], 13);
    s += poster(166, 70, 104, 84, ['LOCAL HERO', 'Ate 40 pasties', 'in one sitting', '(1911)'], 10);
    s += poster(530, 70, 104, 84, ['NO MUSIC', 'PLAYED HERE', 'SINCE', 'FOREVER'], 10);
    s += lamp(232) + lamp(400) + lamp(568);
    s += '<rect y="214" width="800" height="12" fill="#3a1d10"/><rect y="226" width="800" height="98" fill="url(#wood)"/>';
    for (var x = 0; x < 800; x += 100) s += '<rect x="' + (x + 10) + '" y="236" width="80" height="76" fill="none" stroke="#3e1d0e" stroke-width="4"/>';
    s += '<rect y="322" width="800" height="128" fill="url(#carpet)"/><rect y="322" width="800" height="128" fill="url(#floorShade)"/>';
    return s;
  }

  function table() {
    return wrap(interior());
  }

  /* Things standing on the foreground table (600x80, bottoms on y=80). Each thing is a data-item group so the table-item step
     (js/clips/setpieces.js: pop / topple / slide / rain / fill / remove) can move it; their lasting states live in
     S.state.stage.items (presentational only, never read by game logic) and are drawn straight into the markup here, so a scene
     change or a resume shows the table as it was left. The default look is unchanged: the puddle, the coffee and the Fruit Shoots
     start invisible. */
  var ITEM_NAMES = ['mugL', 'mugR', 'plate', 'ketchup', 'brown', 'mayo', 'tableNo', 'monster', 'ice'];
  var ITEM_BASE = { mugL: [81, 80], mugR: [201, 80], plate: [130, 80], ketchup: [275, 62], brown: [293, 62], mayo: [311, 54], tableNo: [397, 80], monster: [481, 80], ice: [522, 80] };
  var TOPPLE_AT = [300, 62];     // brown sauce falls over about its bottom right corner
  var SHOOTS = 12;
  function shootAt(i) { return { x: 538 + (i % 6) * 10, y: 80 - (i < 6 ? 0 : 7), r: ((i * 37) % 21) - 10 }; }
  function tableItems(state) {
    var n = state.flags.table != null ? state.flags.table : '?';
    var ink = '#2b1a12', s = '', items = (state.stage && state.stage.items) || {};
    function g(name, inner) {
      var v = items[name], attr = '';
      if (v === 'off') attr = ' display="none"';
      else if (v === 'toppled') attr = ' transform="rotate(90 ' + TOPPLE_AT[0] + ' ' + TOPPLE_AT[1] + ')"';
      else if (v === 'slid') attr = ' transform="translate(36 0)"';
      return '<g data-item="' + name + '"' + attr + '>' + inner + '</g>';
    }
    function mug(x, name) {
      return g(name, '<path d="M' + (x + 20) + ' 60 q9 0 9 8 q0 8 -9 8" fill="none" stroke="' + ink + '" stroke-width="3"/>' +
        '<rect x="' + x + '" y="54" width="22" height="26" rx="3" fill="#fff" stroke="' + ink + '" stroke-width="2"/>' +
        '<rect x="' + x + '" y="62" width="22" height="5" fill="#7c1f2c"/>' +
        '<rect data-part="fill" x="' + (x + 2) + '" y="58" width="18" height="20" rx="2" fill="#4a2a14" opacity="' + (items[name] === 'full' ? 1 : 0) + '"/>');
    }
    s += mug(70, 'mugL') + mug(190, 'mugR');
    // a plate with the remains of something beige
    s += g('plate', '<ellipse cx="130" cy="77" rx="34" ry="6" fill="#fff" stroke="' + ink + '" stroke-width="2"/><ellipse cx="128" cy="74" rx="14" ry="4" fill="#d9a441"/>');
    // condiment caddy: ketchup, brown sauce, mayo sachets (and the puddle the brown sauce leaves)
    s += '<rect x="262" y="58" width="64" height="22" rx="3" fill="' + ink + '"/>';
    s += '<g data-item="puddle" transform="translate(326 80) scale(' + (items.brown === 'toppled' ? 1 : 0) + ' 1)"><path d="M0 0 Q-2 -7 10 -7 Q28 -9 34 -2 Q40 0 30 1 Z" fill="#5d3415" stroke="' + ink + '" stroke-width="1.5"/></g>';
    s += g('ketchup', '<rect x="268" y="28" width="14" height="34" rx="4" fill="#d32f2f" stroke="' + ink + '" stroke-width="1.5"/>');
    s += g('brown', '<rect x="286" y="32" width="14" height="30" rx="3" fill="#5d3415" stroke="' + ink + '" stroke-width="1.5"/>');
    s += g('mayo', '<rect x="304" y="44" width="15" height="10" fill="#fff6d0" stroke="' + ink + '" stroke-width="1"/><rect x="305" y="36" width="14" height="9" fill="#fff6d0" stroke="' + ink + '" stroke-width="1"/>');
    // table number
    s += g('tableNo', '<g transform="translate(372 30)"><rect width="50" height="50" rx="4" fill="#fff" stroke="#3a1d10" stroke-width="2.5"/>' +
      '<text x="25" y="17" font-size="11" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="800" fill="#7c1f2c">TABLE</text>' +
      '<text x="25" y="42" font-size="21" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="800" fill="' + ink + '">' + esc(n) + '</text></g>');
    // Plonka's energy drink can. He ALWAYS orders one.
    s += g('monster', '<g transform="translate(470 30)"><rect width="22" height="50" rx="4" fill="#1b1b1b" stroke="' + ink + '" stroke-width="2"/>' +
      '<path d="M5 12 l4 22 M11 10 l1 26 M17 12 l-4 22" stroke="#7CFC00" stroke-width="3" stroke-linecap="round"/>' +
      '<rect x="2" y="1" width="18" height="4" rx="2" fill="#aaa"/></g>');
    // tall glass of ice
    s += g('ice', '<rect x="510" y="36" width="24" height="44" rx="3" fill="rgba(220,255,235,.45)" stroke="#7fbf9f" stroke-width="2"/>' +
      '<rect x="514" y="44" width="8" height="8" rx="2" fill="#fff"/><rect x="520" y="56" width="8" height="8" rx="2" fill="#fff"/><rect x="513" y="66" width="8" height="8" rx="2" fill="#fff"/>');
    // twelve Fruit Shoots (invisible until the "rain" table step)
    var cols = ['#ff8a00', '#e53935', '#8e24aa', '#43a047'];
    for (var i = 0; i < SHOOTS; i++) {
      var p = shootAt(i);
      s += '<g data-item="shoot' + i + '" opacity="' + (items.rain === 'on' ? 1 : 0) + '" transform="translate(' + p.x + ' ' + p.y + ') rotate(' + p.r + ')">' +
        '<rect x="-3" y="-26" width="6" height="5" fill="#eee" stroke="' + ink + '" stroke-width="1"/><rect x="-5" y="-21" width="10" height="20" rx="2" fill="' + cols[i % 4] + '" stroke="' + ink + '" stroke-width="1.2"/></g>';
    }
    return '<svg viewBox="0 0 600 80" preserveAspectRatio="xMidYMax meet" aria-hidden="true">' + s + '</svg>';
  }

  function bar() {
    var s = '<rect width="800" height="450" fill="#e9dcbc"/><rect width="800" height="214" fill="url(#wallpaper)"/>';
    s += archWindow(30);
    // back bar with shelves
    s += '<rect x="250" y="40" width="560" height="200" fill="#3a1d10"/>' +
         '<rect x="268" y="56" width="524" height="40" fill="#1d4d3a" stroke="#c9a24a" stroke-width="3"/>' +
         '<text x="530" y="86" text-anchor="middle" font-family="Bangers, Impact, sans-serif" font-size="30" letter-spacing="2" fill="#e6c15a">WeatherSpooms</text>' +
         '<rect x="262" y="140" width="536" height="6" fill="#c9a24a"/><rect x="262" y="196" width="536" height="6" fill="#c9a24a"/>';
    var cols = ['#2e7d32', '#8d1c1c', '#c9a24a', '#1b5e20', '#5d3415', '#d9d9d9', '#6a1b9a', '#bf360c'];
    for (var i = 0; i < 26; i++) {
      var x = 272 + i * 20;
      s += '<rect x="' + x + '" y="' + (108 + (i % 3) * 4) + '" width="10" height="' + (32 - (i % 3) * 4) + '" rx="2" fill="' + cols[i % cols.length] + '"/>';
      s += '<rect x="' + (x + 2) + '" y="' + (164 + (i % 2) * 4) + '" width="10" height="' + (32 - (i % 2) * 4) + '" rx="2" fill="' + cols[(i + 3) % cols.length] + '"/>';
    }
    // Dave the barman, pouring
    s += '<rect x="612" y="178" width="60" height="70" rx="10" fill="#1f5e5a" stroke="#2b1a12" stroke-width="2.5"/>' +
         '<circle cx="642" cy="160" r="22" fill="#eab894" stroke="#2b1a12" stroke-width="2.5"/>' +
         '<path d="M620 156 Q622 134 642 136 Q662 134 664 156 Q654 146 642 148 Q630 146 620 156 Z" fill="#5a3a22"/>' +
         '<circle cx="634" cy="160" r="2.5" fill="#2b1a12"/><circle cx="650" cy="160" r="2.5" fill="#2b1a12"/>' +
         '<path d="M634 170 Q642 175 650 170" stroke="#2b1a12" stroke-width="2" fill="none"/>' +
         '<rect x="652" y="196" width="16" height="7" rx="1" fill="#f2e6c8"/><text x="660" y="201.5" text-anchor="middle" font-size="5" font-family="Nunito" font-weight="800" fill="#7c1f2c">DAVE</text>' +
         '<path d="M690 190 L708 190 L706 222 L692 222 Z" fill="#f2b632" stroke="#2b1a12" stroke-width="2"/><path d="M690 190 L708 190 L707.5 196 L690.5 196 Z" fill="#fffbe9"/>' +
         '<path d="M668 200 L692 206" stroke="#1f5e5a" stroke-width="10" stroke-linecap="round"/>';
    // Pyjama Man at the end of the bar, second pint of the morning
    s += '<rect x="96" y="250" width="10" height="70" fill="#3a1d10"/><ellipse cx="101" cy="250" rx="22" ry="6" fill="#7a4426" stroke="#2b1a12" stroke-width="2"/>' +
         '<path d="M78 248 L82 186 Q100 172 120 186 L124 248 Z" fill="url(#leopard)" stroke="#2b1a12" stroke-width="2.5"/>' +
         '<circle cx="101" cy="164" r="20" fill="#f0c3a6" stroke="#2b1a12" stroke-width="2.5"/>' +
         '<path d="M83 160 Q86 140 101 142 Q118 140 120 158 Q110 150 101 152 Q90 150 83 160 Z" fill="#7a6a5a"/>' +
         '<path d="M93 163 l5 0 M106 163 l5 0" stroke="#2b1a12" stroke-width="2.5" stroke-linecap="round"/>' +
         '<path d="M95 174 Q101 171 107 174" stroke="#2b1a12" stroke-width="2" fill="none"/>' +
         '<path d="M140 226 L156 226 L154 254 L142 254 Z" fill="#f2b632" stroke="#2b1a12" stroke-width="2"/>';
    // lager taps
    [430, 470, 510, 550].forEach(function (x, i) {
      s += '<rect x="' + (x - 4) + '" y="204" width="8" height="40" fill="#c9a24a" stroke="#2b1a12" stroke-width="1.5"/>' +
           '<rect x="' + (x - 9) + '" y="186" width="18" height="22" rx="3" fill="' + ['#c62828', '#1565c0', '#f9a825', '#2e7d32'][i] + '" stroke="#2b1a12" stroke-width="1.5"/>';
    });
    // counter
    s += '<rect x="0" y="236" width="800" height="14" fill="#8a4f2b" stroke="#2b1a12" stroke-width="2"/>' +
         '<rect x="0" y="250" width="800" height="84" fill="url(#wood)"/>' +
         '<rect x="0" y="312" width="800" height="5" fill="#c9a24a"/>';
    for (var k = 0; k < 800; k += 120) s += '<rect x="' + (k + 12) + '" y="258" width="96" height="48" fill="none" stroke="#3e1d0e" stroke-width="4"/>';
    s += '<rect y="334" width="800" height="116" fill="url(#carpet)"/><rect y="334" width="800" height="116" fill="url(#floorShade)"/>';
    s += lamp(330) + lamp(720);
    return wrap(s);
  }

  function outside() {
    var s = '<rect width="800" height="450" fill="url(#sky)"/>';
    s += '<ellipse cx="160" cy="70" rx="70" ry="18" fill="#fff" opacity=".7"/><ellipse cx="640" cy="50" rx="90" ry="20" fill="#fff" opacity=".6"/>';
    s += '<rect x="40" y="96" width="720" height="354" fill="url(#bricks)" stroke="#5b2a1c" stroke-width="4"/>';
    s += '<rect x="30" y="84" width="740" height="20" fill="#d9ccb0" stroke="#7a6a52" stroke-width="3"/>' +
         '<rect x="40" y="244" width="720" height="12" fill="#d9ccb0"/>';
    [80, 210, 520, 650].forEach(function (x) {
      s += '<path d="M' + x + ' 230 V150 Q' + x + ' 116 ' + (x + 35) + ' 116 Q' + (x + 70) + ' 116 ' + (x + 70) + ' 150 V230 Z" fill="url(#warmWin)" stroke="#3a1d10" stroke-width="6"/>' +
           '<path d="M' + (x + 35) + ' 116 V230" stroke="#3a1d10" stroke-width="4"/>';
      s += '<rect x="' + x + '" y="290" width="70" height="90" fill="url(#warmWin)" stroke="#3a1d10" stroke-width="6"/>';
    });
    // sign
    s += '<rect x="230" y="136" width="340" height="70" rx="6" fill="#1d4d3a" stroke="#c9a24a" stroke-width="5"/>' +
         '<text x="400" y="186" text-anchor="middle" font-family="Bangers, Impact, sans-serif" font-size="46" letter-spacing="3" fill="#e6c15a" stroke="#2b1a12" stroke-width="1.5">WeatherSpooms</text>' +
         '<path d="M258 150 a14 14 0 1 0 14 22 a11 11 0 1 1 -14 -22z" fill="#e6c15a"/>';
    // door
    s += '<rect x="350" y="270" width="100" height="166" fill="#1d4d3a" stroke="#2b1a12" stroke-width="5"/>' +
         '<rect x="364" y="286" width="72" height="70" fill="url(#warmWin)" stroke="#2b1a12" stroke-width="3"/>' +
         '<circle cx="436" cy="380" r="5" fill="#c9a24a"/>' +
         '<rect x="370" y="364" width="60" height="18" rx="3" fill="#fff" stroke="#2b1a12" stroke-width="2"/>' +
         '<text x="400" y="377" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="800" font-size="10" fill="#7c1f2c">OPEN 8AM</text>';
    s += '<rect x="0" y="436" width="800" height="14" fill="#9a958c"/><rect x="330" y="430" width="140" height="8" fill="#b3aea5"/>';
    // glass bin, outside too. It follows you.
    s += '<g transform="translate(486 380) scale(.55)">' + binInner() + '</g>';
    // pigeon
    s += '<g transform="translate(640 418)"><ellipse cx="0" cy="0" rx="16" ry="10" fill="#8b8f99"/><circle cx="14" cy="-8" r="6" fill="#8b8f99"/><path d="M19 -8 l5 1 -5 1z" fill="#e0a040"/><circle cx="15" cy="-9" r="1.2" fill="#000"/><path d="M-2 9 l0 6 M4 9 l0 6" stroke="#e07a5a" stroke-width="2"/></g>';
    return wrap(s);
  }

  /* The Seaview Royal Hotel breakfast room, some years ago. Shown in sepia as a flashback. */
  function hotel() { return wrap(hotelInner()); }

  function xmasTree(x, y, tilt) {
    var s = '<g transform="translate(' + x + ' ' + y + ') rotate(' + (tilt || 0) + ')">' +
      '<rect x="-12" y="-20" width="24" height="26" fill="#6b3f1f"/>' +
      '<rect x="-30" y="0" width="60" height="22" rx="3" fill="#a83232" stroke="#2b1a12" stroke-width="2"/>';
    [[-90, -60], [-75, -130], [-58, -195], [-40, -250]].forEach(function (lv, i) {
      s += '<path d="M' + lv[0] + ' ' + (lv[1] + 40) + ' L0 ' + (lv[1] - 45) + ' L' + (-lv[0]) + ' ' + (lv[1] + 40) + ' Z" fill="' + (i % 2 ? '#1f7a3a' : '#2a8f47') + '" stroke="#1a4d2a" stroke-width="2"/>';
    });
    s += '<path d="M0 -318 l7 15 16 2 -12 11 3 16 -14 -8 -14 8 3 -16 -12 -11 16 -2z" fill="#ffd23f" stroke="#a07800" stroke-width="1.5"/>';
    [[-40, -40, '#e53935'], [30, -70, '#1e88e5'], [-20, -120, '#fdd835'], [25, -150, '#e53935'], [-15, -200, '#8e24aa'], [12, -240, '#1e88e5'], [-55, -10, '#fdd835'], [50, -20, '#8e24aa']].forEach(function (b) {
      s += '<circle cx="' + b[0] + '" cy="' + b[1] + '" r="8" fill="' + b[2] + '" stroke="#2b1a12" stroke-width="1.5"/>';
    });
    s += '<path d="M-70 -50 Q0 -20 70 -60 M-50 -150 Q0 -120 50 -160" stroke="#f2f2f2" stroke-width="3" stroke-dasharray="2 6" fill="none"/>';
    return s + '</g>';
  }

  function hotelXmas(crashed) {
    var s = hotelInner();
    // paper chains and a banner
    s += '<path d="M0 150 Q200 190 400 150 T800 150" stroke="#e53935" stroke-width="6" stroke-dasharray="14 8" fill="none"/>' +
         '<path d="M0 170 Q200 210 400 170 T800 170" stroke="#2e7d32" stroke-width="6" stroke-dasharray="14 8" fill="none"/>' +
         '<rect x="250" y="96" width="300" height="40" fill="#a83232" stroke="#f1d58a" stroke-width="3"/>' +
         '<text x="400" y="124" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="20" fill="#f1d58a">STAFF CHRISTMAS DO</text>';
    // Kept inside x≈130–670 so it survives the crop on phone-shaped screens.
    if (!crashed) {
      // wrapped so the flip animation can find (and shake) the tree
      s += '<g id="xtree">' + xmasTree(580, 326) + '</g>';
    } else {
      s += '<g transform="translate(-120 0)">';
      s += xmasTree(700, 330, 24);
      // Plonka's legs, sticking out of the tree
      s += '<path d="M640 210 L590 120 L606 112 L656 200 Z M660 200 L630 104 L648 100 L676 190 Z" fill="#1d1513" stroke="#2b1a12" stroke-width="2.5"/>' +
           '<ellipse cx="594" cy="112" rx="16" ry="8" fill="#141010" transform="rotate(-60 594 112)"/>' +
           '<ellipse cx="636" cy="98" rx="16" ry="8" fill="#141010" transform="rotate(-72 636 98)"/>' +
           '<path d="M600 140 l6 -6 M640 130 l6 -4" stroke="#fff" stroke-opacity=".35" stroke-width="3"/>';
      s += '<path d="M520 330 L610 318" stroke="#7a4b26" stroke-width="6" stroke-linecap="round"/>';
      s += '<text x="540" y="80" font-family="Bangers, Impact, sans-serif" font-size="34" fill="#ffd23f" stroke="#2b1a12" stroke-width="1.5">CRUNCH!</text>';
      s += '</g>';
    }
    return wrap(s);
  }

  function kitchen4am() {
    var s = '<rect width="800" height="450" fill="#1b2340"/>';
    s += '<rect x="560" y="40" width="170" height="130" fill="#0c1230" stroke="#3a4570" stroke-width="8"/>' +
         '<circle cx="690" cy="80" r="22" fill="#f3efc4"/><circle cx="680" cy="74" r="20" fill="#0c1230"/>' +
         '<circle cx="600" cy="70" r="2" fill="#fff"/><circle cx="630" cy="130" r="1.5" fill="#fff"/><circle cx="710" cy="140" r="2" fill="#fff"/>';
    s += '<rect x="0" y="250" width="800" height="18" fill="#7a7f8f"/><rect x="0" y="268" width="800" height="70" fill="#2e3550"/>';
    for (var x = 20; x < 800; x += 120) s += '<rect x="' + x + '" y="276" width="100" height="54" fill="none" stroke="#1d2238" stroke-width="3"/>';
    // the microwave, glowing
    s += '<rect x="420" y="168" width="150" height="84" rx="6" fill="#d9dbe0" stroke="#2b1a12" stroke-width="3"/>' +
         '<rect x="432" y="180" width="92" height="60" fill="#ffd877"/>' +
         '<ellipse cx="478" cy="226" rx="30" ry="6" fill="#c89b3c"/><path d="M462 226 q16 -22 32 0" fill="#fff" stroke="#999"/>' +
         '<rect x="532" y="182" width="30" height="14" fill="#111"/><text x="547" y="193" text-anchor="middle" font-family="monospace" font-size="11" fill="#4cff6a">4:00</text>' +
         '<circle cx="547" cy="216" r="6" fill="#999"/><circle cx="547" cy="236" r="6" fill="#999"/>' +
         '<circle cx="478" cy="210" r="120" fill="url(#glow)" opacity=".45"/>';
    // takeaway cartons and a lone shoe
    s += '<path d="M610 250 L618 218 L652 218 L660 250 Z" fill="#fff" stroke="#2b1a12" stroke-width="2"/><rect x="622" y="228" width="26" height="10" fill="#c62828"/>' +
         '<path d="M670 250 L676 226 L700 226 L706 250 Z" fill="#fff" stroke="#2b1a12" stroke-width="2"/>' +
         '<path d="M120 420 q0 -20 30 -20 l40 4 q10 16 -6 20 Z" fill="#fff" stroke="#2b1a12" stroke-width="2"/>';
    s += '<rect y="338" width="800" height="112" fill="#3a3f55"/><rect y="338" width="800" height="112" fill="url(#floorShade)"/>';
    return wrap(s);
  }

  var DEST = { chester: 'Chester', liverpool: 'Liverpool Lime St', manchester: 'Manchester Piccadilly' };

  function train(state) {
    var s = '<rect width="800" height="450" fill="#d7dde3"/>';
    // windows with countryside
    [40, 300, 560].forEach(function (x) {
      s += '<rect x="' + x + '" y="60" width="200" height="140" rx="18" fill="#9fd1f0" stroke="#5a6470" stroke-width="8"/>' +
           '<path d="M' + (x + 4) + ' 170 q50 -40 100 -10 t96 -20 L' + (x + 196) + ' 196 L' + (x + 4) + ' 196 Z" fill="#5fa04a"/>' +
           '<path d="M' + (x + 4) + ' 186 q60 -20 120 0 t76 -6 L' + (x + 196) + ' 196 L' + (x + 4) + ' 196 Z" fill="#3e7d33"/>' +
           '<circle cx="' + (x + 150) + '" cy="150" r="5" fill="#fff"/><circle cx="' + (x + 160) + '" cy="152" r="5" fill="#fff"/>';
    });
    s += '<rect x="290" y="14" width="220" height="34" rx="4" fill="#111"/>' +
         '<text x="400" y="37" text-anchor="middle" font-family="monospace" font-weight="700" font-size="15" fill="#ffb000">NEXT: ' + esc(DEST[state.flags.dest] || 'SOMEWHERE') + '</text>';
    // seats
    s += '<rect y="220" width="800" height="12" fill="#9aa3ad"/>';
    for (var x2 = 10; x2 < 800; x2 += 160) {
      s += '<rect x="' + x2 + '" y="232" width="140" height="110" rx="14" fill="#2b4f8a" stroke="#1b2f55" stroke-width="4"/>' +
           '<path d="M' + (x2 + 10) + ' 250 h120 M' + (x2 + 10) + ' 280 h120" stroke="#e0a43a" stroke-width="3" stroke-dasharray="6 6"/>';
    }
    s += '<rect y="338" width="800" height="112" fill="#56606b"/><rect y="338" width="800" height="112" fill="url(#floorShade)"/>';
    return wrap(s);
  }

  function town(state) {
    var d = state.flags.dest || 'chester', s = '';
    if (d === 'manchester') {
      s += '<rect width="800" height="450" fill="#8b929b"/>';
      s += '<rect x="40" y="90" width="300" height="300" fill="url(#bricks)" stroke="#5b2a1c" stroke-width="4"/>' +
           '<rect x="250" y="20" width="40" height="80" fill="#7a3b28"/>';
      for (var r = 0; r < 4; r++) for (var c = 0; c < 5; c++) s += '<rect x="' + (60 + c * 55) + '" y="' + (110 + r * 65) + '" width="34" height="40" fill="#cfd8dc"/>';
      s += '<g transform="translate(560 250)"><rect x="-4" y="0" width="8" height="140" fill="#333"/><ellipse cx="0" cy="-6" rx="18" ry="12" fill="#ffd23f" stroke="#2b1a12" stroke-width="2"/><path d="M-12 -8 h24 M-12 -2 h24" stroke="#2b1a12" stroke-width="3"/><ellipse cx="-10" cy="-16" rx="9" ry="6" fill="#fff" opacity=".8"/><ellipse cx="10" cy="-16" rx="9" ry="6" fill="#fff" opacity=".8"/></g>';
      for (var i = 0; i < 70; i++) { var rx = (i * 97) % 800, ry = (i * 53) % 400; s += '<path d="M' + rx + ' ' + ry + ' l-6 18" stroke="#c9d4e0" stroke-width="2" opacity=".7"/>'; }
    } else if (d === 'liverpool') {
      s += '<rect width="800" height="450" fill="url(#sky)"/>';
      s += '<rect x="420" y="120" width="260" height="230" fill="#c9c2b0" stroke="#7a6a52" stroke-width="3"/>' +
           '<rect x="450" y="60" width="50" height="70" fill="#c9c2b0" stroke="#7a6a52" stroke-width="3"/><rect x="600" y="60" width="50" height="70" fill="#c9c2b0" stroke="#7a6a52" stroke-width="3"/>' +
           '<path d="M450 60 Q475 20 500 60 M600 60 Q625 20 650 60" fill="#4f7f6a" stroke="#2f5040" stroke-width="3"/>' +
           '<path d="M465 26 q10 -10 20 0 l-6 4 q4 6 -4 6z M615 26 q10 -10 20 0 l-6 4 q4 6 -4 6z" fill="#2f5040"/>';
      for (var w = 0; w < 4; w++) for (var h = 0; h < 4; h++) s += '<rect x="' + (440 + w * 60) + '" y="' + (150 + h * 46) + '" width="30" height="28" fill="#7f8a94"/>';
      s += '<rect y="350" width="800" height="100" fill="#2f78b0"/><path d="M0 370 q40 -10 80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0" stroke="#bfe3f5" stroke-width="3" fill="none"/>' +
           '<path d="M80 340 L250 340 L230 370 L100 370 Z" fill="#fff" stroke="#2b1a12" stroke-width="2"/><rect x="130" y="318" width="60" height="22" fill="#e53935"/>';
    } else {
      s += '<rect width="800" height="450" fill="url(#sky)"/>';
      [20, 220, 420, 620].forEach(function (x, i) {
        s += '<rect x="' + x + '" y="' + (100 + i % 2 * 20) + '" width="170" height="260" fill="#f6f1e4" stroke="#1a1a1a" stroke-width="5"/>' +
             '<path d="M' + x + ' ' + (100 + i % 2 * 20) + ' L' + (x + 85) + ' ' + (40 + i % 2 * 20) + ' L' + (x + 170) + ' ' + (100 + i % 2 * 20) + ' Z" fill="#5a3a2a" stroke="#1a1a1a" stroke-width="4"/>' +
             '<path d="M' + x + ' 200 h170 M' + (x + 57) + ' ' + (100 + i % 2 * 20) + ' v260 M' + (x + 113) + ' ' + (100 + i % 2 * 20) + ' v260 M' + x + ' ' + (100 + i % 2 * 20) + ' L' + (x + 57) + ' 200 M' + (x + 170) + ' ' + (100 + i % 2 * 20) + ' L' + (x + 113) + ' 200" stroke="#1a1a1a" stroke-width="6"/>';
      });
      s += '<g transform="translate(400 170)"><circle r="34" fill="#fff" stroke="#b08d3c" stroke-width="8"/><path d="M0 0 V-24 M0 0 L16 8" stroke="#1a1a1a" stroke-width="4" stroke-linecap="round"/></g>';
    }
    s += '<rect x="440" y="372" width="230" height="40" rx="5" fill="#1d4d3a" stroke="#c9a24a" stroke-width="4"/>' +
         '<text x="555" y="400" text-anchor="middle" font-family="Bangers, Impact, sans-serif" font-size="24" fill="#e6c15a">WeatherSpooms</text>';
    s += '<rect y="420" width="800" height="30" fill="#8a857c"/>';
    return wrap(s);
  }

  function hotelInner() {
    var s = '<rect width="800" height="450" fill="#cfe3dc"/>';
    // tiled wall
    for (var y = 0; y < 330; y += 30) for (var x = 0; x < 800; x += 30)
      s += '<rect x="' + x + '" y="' + y + '" width="29" height="29" fill="' + ((x + y) % 60 ? '#d8ebe5' : '#c4dcd4') + '"/>';
    // portholes with a (very small) sea view
    [70, 690].forEach(function (cx) {
      s += '<circle cx="' + cx + '" cy="110" r="46" fill="#8cc8e8" stroke="#b08d3c" stroke-width="10"/>' +
           '<path d="M' + (cx - 40) + ' 122 q10 -8 20 0 t20 0 t20 0 t20 0 L' + (cx + 40) + ' 150 L' + (cx - 40) + ' 150 Z" fill="#2f78b0"/>' +
           '<path d="M' + (cx - 10) + ' 92 q5 -5 10 0 q5 -5 10 0" stroke="#fff" stroke-width="2.5" fill="none"/>';
    });
    // sign
    s += '<rect x="230" y="26" width="340" height="64" rx="8" fill="#1d3557" stroke="#b08d3c" stroke-width="5"/>' +
         '<text x="400" y="58" text-anchor="middle" font-family="Georgia, serif" font-size="24" font-weight="700" fill="#f1d58a">THE SEAVIEW ROYAL</text>' +
         '<text x="400" y="79" text-anchor="middle" font-family="Georgia, serif" font-size="12" fill="#f1d58a">HOTEL · SEA VIEW NOT GUARANTEED</text>';
    s += '<rect x="300" y="104" width="200" height="34" rx="4" fill="#fff" stroke="#1d3557" stroke-width="2"/>' +
         '<text x="400" y="126" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="800" font-size="14" fill="#a83232">BREAKFAST 7–10. STRICTLY.</text>';
    // buffet counter with silver domes and a tray of eggs
    s += '<rect x="150" y="214" width="500" height="18" fill="#e8e8e8" stroke="#555" stroke-width="2"/>' +
         '<rect x="160" y="232" width="480" height="96" fill="#fff8ec" stroke="#555" stroke-width="2"/>';
    [210, 320, 430, 540].forEach(function (x, i) {
      s += '<path d="M' + (x - 38) + ' 214 Q' + x + ' ' + (150 + i % 2 * 8) + ' ' + (x + 38) + ' 214 Z" fill="#cfd3d6" stroke="#555" stroke-width="2"/>' +
           '<circle cx="' + x + '" cy="' + (166 + i % 2 * 8) + '" r="5" fill="#8a8f93"/>';
    });
    s += '<ellipse cx="600" cy="208" rx="30" ry="8" fill="#f6d64a" stroke="#555" stroke-width="2"/>';
    // potted palm
    s += '<rect x="22" y="268" width="44" height="58" fill="#8a5a2b" stroke="#2b1a12" stroke-width="2"/>' +
         '<path d="M44 268 q-40 -40 -30 -80 M44 268 q-5 -60 10 -100 M44 268 q30 -50 50 -70 M44 268 q-30 -20 -40 -30" stroke="#2e7d32" stroke-width="8" fill="none" stroke-linecap="round"/>';
    // checkerboard floor
    s += '<rect y="326" width="800" height="124" fill="#f3efe6"/>';
    for (var fx = 0; fx < 800; fx += 50) for (var fy = 326; fy < 450; fy += 50)
      if (((fx + fy) / 50) % 2 < 1) s += '<rect x="' + fx + '" y="' + fy + '" width="50" height="50" fill="#2b2b2b"/>';
    s += '<rect y="326" width="800" height="124" fill="url(#floorShade)"/>';
    return s;
  }

  function binInner() {
    return '<path d="M10 22 L80 22 L72 104 L18 104 Z" fill="#2f7d3a" stroke="#2b1a12" stroke-width="3" stroke-linejoin="round"/>' +
      '<rect x="4" y="10" width="82" height="14" rx="4" fill="#256830" stroke="#2b1a12" stroke-width="3"/>' +
      '<ellipse cx="45" cy="17" rx="18" ry="3" fill="#123d19"/>' +
      '<rect x="24" y="46" width="42" height="18" rx="3" fill="#fff"/>' +
      '<text x="45" y="60" text-anchor="middle" font-family="Bangers, Impact, sans-serif" font-size="15" fill="#2f7d3a">GLASS</text>' +
      '<circle cx="24" cy="104" r="6" fill="#222"/><circle cx="66" cy="104" r="6" fill="#222"/>';
  }

  /* Marks (ANIMATION_PLAN.md 8.1): named points in stage space (the 800x450 viewBox; x outside 0..800 is off-stage).
     Positions read off each scene's art; the three seat marks are the slots' resting centres at 16:9, for reference
     (S.stage.markOf(who) is authoritative at runtime). Marks used for visible action stay inside S.stage.SAFE (x 130..670). */
  S.scenesV1 = {
    table:   { draw: table, bin: true, table: true,
      marks: { seatG: { x: 101, y: 400 }, seatK: { x: 304, y: 400 }, seatP: { x: 507, y: 400 }, bin: { x: 740, y: 420 },
               door: { x: -80, y: 400 }, entry: 'left', exit: 'left', coffee: { x: -120, y: 380 },
               kitchen: { x: 880, y: 400 }, toilets: { x: 1400, y: 400 }, lamp: { x: 400, y: 64 } } },
    defs: DEFS,
    tableItems: tableItems,
    itemNames: ITEM_NAMES, itemBase: ITEM_BASE, toppleAt: TOPPLE_AT, shoots: SHOOTS, shootAt: shootAt,
    bar:     { draw: bar,
      marks: { counter: { x: 400, y: 243 }, dave: { x: 642, y: 200 }, taps: { x: 490, y: 220 }, pyjamas: { x: 101, y: 250 },
               door: { x: -80, y: 400 }, entry: 'left', exit: 'left' } },
    outside: { draw: outside,
      marks: { door: { x: 400, y: 420 }, kerb: { x: 400, y: 441 }, sign: { x: 400, y: 170 }, bin: { x: 520, y: 420 },
               pigeon: { x: 640, y: 418 }, entry: 'right', exit: 'door' } },
    hotel:   { draw: hotel, flashback: true,
      marks: { buffet: { x: 400, y: 214 }, domes: { x: 320, y: 170 }, palm: { x: 44, y: 268 }, sign: { x: 400, y: 58 },
               door: { x: -80, y: 400 }, entry: 'left', exit: 'left' } },
    xmas:    { draw: function () { return hotelXmas(false); }, flashback: true,
      marks: { tree: { x: 580, y: 326 }, treeTop: { x: 580, y: 8 }, banner: { x: 400, y: 116 }, buffet: { x: 400, y: 214 },
               door: { x: -80, y: 400 }, entry: 'left', exit: 'left' } },
    xmasCrash: { draw: function () { return hotelXmas(true); }, flashback: true,
      marks: { tree: { x: 580, y: 330 }, legs: { x: 500, y: 150 }, crunch: { x: 420, y: 80 },
               door: { x: -80, y: 400 }, entry: 'left', exit: 'left' } },
    kitchen4am: { draw: kitchen4am, flashback: true,
      marks: { microwave: { x: 495, y: 210 }, window: { x: 645, y: 105 }, counter: { x: 400, y: 250 }, shoe: { x: 155, y: 410 },
               door: { x: -80, y: 400 }, entry: 'left', exit: 'left' } },
    train:   { draw: train,
      marks: { window: { x: 400, y: 130 }, board: { x: 400, y: 31 }, seats: { x: 400, y: 290 },
               door: { x: -80, y: 400 }, entry: 'left', exit: 'left' } },
    town:    { draw: town,
      marks: { sign: { x: 555, y: 392 }, kerb: { x: 400, y: 435 }, clock: { x: 400, y: 170 }, lamp: { x: 560, y: 250 },
               ferry: { x: 165, y: 350 }, entry: 'left', exit: 'right' } },
    binSvg: function () { return '<svg viewBox="0 0 90 112" aria-hidden="true">' + binInner() + '</svg>'; }
  };

})(window.Spooms);
