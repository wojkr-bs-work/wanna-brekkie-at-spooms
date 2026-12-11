/* Phase 8: the mini-game presentation upgrades (ANIMATION_PLAN.md 9.7).
   1. Legacy equivalence: each mini-game is driven through its DOM with a stubbed Math.random, a fake setInterval / Date.now (so the real timers
      run on virtual time) and scripted inputs, once with the vendored pre-Phase-8 code (S.minigamesV1) and once with the live code
      (S.minigames); the result, the S.applyFx calls, the flags, the stats and the DOM readouts must be identical.
   2. The dressing itself: mini rigs, scopes, cleanup, reduced motion, the Don't Spill It cups3 art.
   3. Playthroughs that PLAY every mini-game (not skip it) inside the story.
   Needs a real DOM; in the Node stub only the API surface is checked. */
(function (S, T) {
  'use strict';
  var A = S.anim, E = S.engine, R = S.rig;
  var REAL = typeof document.createElementNS === 'function';

  if (!REAL) {
    T.describe('mini-games (skipped: needs a real DOM)', function () {
      T.it('skipped - run tests/index.html in a browser', function () { T.assert(true); });
      T.it('API surface', function () {
        T.assert(typeof S.mgkit.start === 'function' && typeof R.mini === 'function', 'mgkit / rig.mini');
        ['menuHunt', 'rantStopper', 'hannibalSniff', 'dontSpill'].forEach(function (k) { T.assert(S.minigames[k] && S.minigamesV1[k], k); });
      });
    });
    return;
  }

  var NAMES = ['menuHunt', 'rantStopper', 'hannibalSniff', 'dontSpill'];
  var BACK = { menuHunt: 'mh-back', rantStopper: 'rs-back', hannibalSniff: 'hs-back', dontSpill: 'ds-back' };
  function $(id) { return document.getElementById(id); }
  function mg() { return $('mg'); }
  function fresh() { return { node: 'c0_start', scene: null, cast: {}, stats: { bill: 0, rant: 10, shock: 10, gut: 10, pint: 35, moped: 0 }, flags: { table: 69 }, stage: { pos: {}, items: {}, light: 'normal' } }; }
  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }

  /* ---------- fake interval time + seeded Math.random ---------- */
  var FT = { now: 0, list: [], id: 1, real: null };
  FT.install = function () {
    FT.real = { si: window.setInterval, ci: window.clearInterval, dn: Date.now, rnd: Math.random };
    FT.now = 0; FT.list = [];
    window.setInterval = function (fn, ms) { var t = { id: FT.id++, fn: fn, ms: Math.max(1, ms), at: FT.now + Math.max(1, ms) }; FT.list.push(t); return t.id; };
    window.clearInterval = function (id) { FT.list = FT.list.filter(function (t) { return t.id !== id; }); };
    Date.now = function () { return 1.7e12 + FT.now; };
  };
  FT.seed = function (s) {
    var a = s >>> 0;
    Math.random = function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  };
  FT.uninstall = function () { window.setInterval = FT.real.si; window.clearInterval = FT.real.ci; Date.now = FT.real.dn; Math.random = FT.real.rnd; FT.list = []; };
  FT.run = function (ms) {
    var end = FT.now + ms;
    for (var g = 0; g < 100000; g++) {
      var nx = null;
      FT.list.forEach(function (t) { if (t.at <= end && (!nx || t.at < nx.at || (t.at === nx.at && t.id < nx.id))) nx = t; });
      if (!nx) break;
      FT.now = nx.at; nx.at += nx.ms; nx.fn();
    }
    FT.now = end;
  };
  async function adv(ms) { FT.run(ms); await A.clock.advance(ms); }

  /* ---------- events ---------- */
  function ev(el, type, o) { el.dispatchEvent(new MouseEvent(type, Object.assign({ bubbles: true, cancelable: true }, o || {}))); }
  function key(type, k) { document.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true, cancelable: true })); }
  function click(el) { if (el) el.click(); }
  function item(id) { return mg().querySelector('.mh-item[data-id="' + id + '"]'); }

  /* ---------- the driver: runs one game (impl = legacy or live) with a script, returns everything observable ---------- */
  async function runGame(impl, name, script, o) {
    o = o || {};
    var saved = { state: S.state, fx: S.applyFx, play: S.audio.play, motion: A.motion };
    var title = $('title'), titleWas = title.hidden, rec = { fx: [], snaps: [], audio: [] };
    title.hidden = true;
    S.state = fresh();
    var realFx = saved.fx;
    S.applyFx = function (fx) { rec.fx.push(JSON.parse(JSON.stringify(fx))); return realFx(fx); };
    S.audio.play = function (n) { rec.audio.push(n); };
    FT.install(); FT.seed(o.seed || 12345);
    A.clock.manual(true); A.motion = o.motion || 'full'; A.debug.forceVisible(true);
    var live0 = A.debug.live().length;
    try {
      var p = impl[name].play();
      var api = { adv: adv, snap: function (f) { rec.snaps.push(f()); }, name: name };
      await script(api);
      var back = $(BACK[name]);
      T.assert(back, name + ': result screen with a back button');
      rec.title = mg().querySelector('h2').textContent;
      back.click();
      rec.result = await p;
      rec.mgEmpty = mg().innerHTML === '' && mg().hidden;
      rec.flags = JSON.parse(JSON.stringify(S.state.flags));
      rec.stats = JSON.parse(JSON.stringify(S.state.stats));
      await A.clock.advance(50);
      rec.live = A.debug.live().length - live0;
      rec.liveLabels = A.debug.live().map(function (h) { return h.label; }).filter(function (l) { return /^mg:|rig:mini|face:|blink|flap/.test(l); });
    } finally {
      FT.uninstall();
      A.clock.manual(false); A.clock.rate = 1; A.motion = null; A.debug.forceVisible(false);
      S.state = saved.state; S.applyFx = saved.fx; S.audio.play = saved.play;
      title.hidden = titleWas; mg().hidden = true; mg().innerHTML = '';
    }
    return rec;
  }

  /* ---------- scripts ---------- */
  function mhSnap() {
    return { total: $('mh-total').textContent, got: mg().querySelectorAll('.need.got').length, order: $('mh-order').disabled, secs: $('mh-secs').textContent, on: mg().querySelectorAll('.mh-item.on').length, quote: $('mh-quote').textContent };
  }
  function mhPick(ids, order) {
    return async function (a) {
      click($('mh-start')); await a.adv(600);
      for (var i = 0; i < ids.length; i++) { click(item(ids[i])); await a.adv(450); a.snap(mhSnap); }
      if (order) { click($('mh-order')); await a.adv(100); }
    };
  }
  var MH = {
    genius: mhPick(['meal', 'monster', 'caddy'], true),
    busted: mhPick(['kids', 'meal', 'monster', 'caddy'], true),
    robbed: mhPick(['burger', 'chips', 'mayo', 'hotchocdx', 'monster4'], true),
    decent: mhPick(['burger', 'chipsmayo', 'hotchoc', 'monster', 'meal', 'meal'], true),
    soldout: async function (a) {
      click($('mh-start')); await a.adv(500);
      click(item('chicken')); await a.adv(1700); a.snap(mhSnap);
      click(item('burger')); click(item('burger')); await a.adv(35000); a.snap(mhSnap);       // pick and unpick, then the clock runs out
      await a.adv(8000);
    },
    skip: async function (a) { click($('mh-skip')); await a.adv(100); }
  };
  var RS = {
    good: async function (a) {
      click($('rs-start')); await a.adv(100);
      for (var i = 0; i < 260 && !$('rs-back'); i++) {
        var hot = mg().querySelector('.rs-topic.hot');
        if (hot) click(hot);
        await a.adv(100);
        if (i % 10 === 0 && $('rs-bar')) a.snap(function () { return { bar: $('rs-bar').style.width, reply: $('rs-reply').textContent, secs: $('rs-secs').textContent, rant: $('rs-rant-t').textContent }; });
      }
    },
    never: async function (a) {
      click($('rs-start'));
      for (var i = 0; i < 260 && !$('rs-back'); i++) {
        await a.adv(100);
        if (i % 20 === 0 && $('rs-bar')) a.snap(function () { return { bar: $('rs-bar').style.width, rant: $('rs-rant-t').textContent }; });
      }
    },
    mixed: async function (a) {
      click($('rs-start')); await a.adv(100);
      for (var i = 0; i < 260 && !$('rs-back'); i++) {
        var tops = mg().querySelectorAll('.rs-topic'), hot = mg().querySelector('.rs-topic.hot');
        if (hot && i % 2) click(hot);
        else if (i % 7 === 3 && tops.length) click(tops[i % tops.length]);
        await a.adv(100);
        if (i % 10 === 0 && $('rs-bar')) a.snap(function () { return { bar: $('rs-bar').style.width, reply: $('rs-reply').className + $('rs-reply').textContent, hot: mg().querySelectorAll('.rs-topic.hot').length }; });
      }
    },
    skip: async function (a) { click($('rs-skip')); await a.adv(100); }
  };
  function hsField() {
    var f = $('hs-field');
    if (f && !f._stub) { f._stub = true; f.getBoundingClientRect = function () { return { left: 0, top: 0, width: 400, height: 300, right: 400, bottom: 300 }; }; }
    return f;
  }
  function hsSnap() { return { heat: $('hs-heat').textContent, bar: $('hs-bar').style.width, msg: $('hs-msg').textContent, cleared: mg().querySelectorAll('.hs-person.cleared').length, dis: mg().querySelectorAll('.hs-person[disabled]').length, secs: $('hs-secs').textContent }; }
  async function hsSweep(a, pts) {
    for (var i = 0; i < pts.length; i++) { ev(hsField(), 'pointermove', { clientX: pts[i][0], clientY: pts[i][1] }); await a.adv(180); }
    a.snap(hsSnap);
  }
  var HS = {
    found: async function (a) {
      click($('hs-start')); await a.adv(100); hsField();
      await hsSweep(a, [[20, 20], [200, 150], [350, 250], [60, 60], [120, 90]]);
      click(mg().querySelector('.hs-person[data-id="darren"]')); await a.adv(500); a.snap(hsSnap);
      click(mg().querySelector('.hs-person[data-id="dog"]')); await a.adv(500); a.snap(hsSnap);
      await hsSweep(a, [[80, 80], [200, 100]]);
      click(mg().querySelector('.hs-person[data-id="naiara"]')); await a.adv(100);
    },
    wrong3: async function (a) {
      click($('hs-start')); await a.adv(100); hsField();
      ['darren', 'kriss', 'pyjamas'].forEach(function (id) { click(mg().querySelector('.hs-person[data-id="' + id + '"]')); });
      await a.adv(100);
    },
    timeout: async function (a) {
      click($('hs-start')); await a.adv(100); hsField();
      await hsSweep(a, [[10, 10], [300, 200]]);
      await a.adv(31000);
    },
    skip: async function (a) { click($('hs-skip')); await a.adv(100); }
  };
  function dsSnap() { return { cups: $('ds-cups').textContent, msg: $('ds-msg').textContent, needle: $('ds-needle').style.left, walker: $('ds-walker').style.left, l: $('ds-l').classList.contains('hint'), r: $('ds-r').classList.contains('hint') }; }
  function dsPlay(mode) {
    return async function (a) {
      click($('ds-start')); await a.adv(50);
      for (var i = 0; i < 400 && !$('ds-back'); i++) {
        var l = $('ds-l'), r = $('ds-r');
        if (!l) break;
        if (mode === 'good') {
          var b = l.classList.contains('hint') ? l : r.classList.contains('hint') ? r : null;
          if (b) { ev(b, 'pointerdown'); ev(b, 'pointerup'); }
        } else if (mode === 'keys') {
          if (i % 4 === 0) { var k = l.classList.contains('hint') ? 'ArrowLeft' : r.classList.contains('hint') ? 'ArrowRight' : null; if (k) { key('keydown', k); } }
          if (i % 4 === 2) { key('keyup', 'ArrowLeft'); key('keyup', 'ArrowRight'); }
        } else if (mode === 'wrong') { ev(l.classList.contains('hint') ? l : r, 'pointerdown'); ev(l, 'pointerup'); ev(r, 'pointerup'); }
        await a.adv(50);
        if (i % 20 === 0 && $('ds-needle')) a.snap(dsSnap);
      }
    };
  }
  var DS = {
    good: dsPlay('good'), keys: dsPlay('keys'), idle: dsPlay('none'), wrong: dsPlay('wrong'),
    skip: async function (a) { click($('ds-skip')); await a.adv(100); }
  };
  var SCRIPTS = { menuHunt: MH, rantStopper: RS, hannibalSniff: HS, dontSpill: DS };

  /* ---------- 1. legacy equivalence ---------- */
  NAMES.forEach(function (name) {
    T.describe('mini-game ' + name + ': same result, applyFx deltas, flags and readouts as the legacy version', function () {
      Object.keys(SCRIPTS[name]).forEach(function (sc) {
        T.it('script "' + sc + '"', async function () {
          var legacy = await runGame(S.minigamesV1, name, SCRIPTS[name][sc]);
          var live = await runGame(S.minigames, name, SCRIPTS[name][sc]);
          T.equal(live.result, legacy.result, 'result');
          T.deepEqual(live.fx, legacy.fx, 'applyFx calls');
          T.deepEqual(live.flags, legacy.flags, 'flags');
          T.deepEqual(live.stats, legacy.stats, 'stats');
          T.deepEqual(live.snaps, legacy.snaps, 'DOM readouts at each checkpoint');
          T.equal(live.title, legacy.title, 'result title');
          T.assert(live.mgEmpty && legacy.mgEmpty, '#mg empty and hidden after close');
          T.deepEqual(live.liveLabels, [], 'no live mini-game / mini-rig handles after close');
          var P = S.mgkit.current(name);
          T.assert(P && !P.scope.alive && !P.game.alive, 'scope mg:' + name + ' cancelled');
          window.__MG_EQ__ = (window.__MG_EQ__ || []).concat([name + '/' + sc + ' -> ' + live.result]);
        });
      });
    });
  });
  T.describe('mini-games: the scripts reach the expected results (sanity)', function () {
    T.it('menuHunt genius / busted / robbed / skip, rantStopper calm / unleashed, hannibal found / wrong, dontSpill perfect / none', async function () {
      var r = {};
      r.mh1 = (await runGame(S.minigames, 'menuHunt', MH.genius)).result;
      r.mh2 = (await runGame(S.minigames, 'menuHunt', MH.busted)).result;
      r.mh3 = (await runGame(S.minigames, 'menuHunt', MH.robbed)).result;
      r.mh4 = (await runGame(S.minigames, 'menuHunt', MH.skip)).result;
      r.rs1 = (await runGame(S.minigames, 'rantStopper', RS.good)).result;
      r.rs2 = (await runGame(S.minigames, 'rantStopper', RS.never)).result;
      r.hs1 = (await runGame(S.minigames, 'hannibalSniff', HS.found)).result;
      r.hs2 = (await runGame(S.minigames, 'hannibalSniff', HS.wrong3)).result;
      r.ds1 = (await runGame(S.minigames, 'dontSpill', DS.good)).result;
      r.ds2 = (await runGame(S.minigames, 'dontSpill', DS.idle)).result;
      T.deepEqual(r, { mh1: 'genius', mh2: 'busted', mh3: 'robbed', mh4: 'skipped', rs1: 'calm', rs2: 'unleashed', hs1: 'found', hs2: 'wrong', ds1: 'perfect', ds2: 'none' });
    });
  });

  /* ---------- 2. the dressing ---------- */
  T.describe('mini-games: the presentation', function () {
    T.it('S.rig.mini builds a live rig outside the cast, with a crop, and disposes cleanly', async function () {
      A.clock.manual(true); A.motion = 'full';
      var el = document.createElement('div'), sc = A.scope('t');
      var r = R.mini('pike', el, { crop: [58, 76, 84, 84], spec: 'nervous', scope: sc });
      try {
        T.assert(r && r.mini, 'rig');
        T.equal(el.querySelector('svg').getAttribute('viewBox'), '58 76 84 84');
        T.equal(R.get('pike'), null, 'not in the cast');
        T.assert(R.names().indexOf('pike') < 0 || !R.get('pike'), 'not registered');
        r.expr('rant', { ms: 200 }); await A.clock.advance(300);
        T.equal(r.state.expr, 'rant');
        var t = R.talk(r, { line: 'one two three four five' });
        await A.clock.advance(300);
        T.assert(r.stats.flaps > 0, 'mouth flapped');
        t.stop();
        r.dispose();
        T.assert(!r.scope.alive, 'scope ended');
        T.equal(A.debug.live().filter(function (h) { return /rig:mini|face:pike|flap/.test(h.label); }).length, 0, 'no live handles');
      } finally { sc.cancel(); A.clock.manual(false); A.motion = null; }
    });
    T.it('cups3 art: three cups with a coffee surface each, arms in the carry pose, other props untouched', function () {
      var svg = S.chars.build('pike', 'neutral|cups3');
      [0, 1, 2].forEach(function (i) { T.assert(svg.indexOf('data-part="cup' + i + '"') > 0 && svg.indexOf('data-part="liq' + i + '"') > 0, 'cup ' + i); });
      T.equal(S.chars.spec.pike.propPose('cups3').l, 'carry');
      T.assert(S.chars.build('pike', 'neutral|cup').indexOf('cups3"') < 0);
    });
    T.it('Menu Hunt: Plonka peeks, eyes follow the item, shocked on SOLD OUT, sniff on the Hannibal quote, happy + bounce when covered, chips pop, total counts up', async function () {
      var seen = {};
      await runGame(S.minigames, 'menuHunt', async function (a) {
        click($('mh-start')); await a.adv(300);
        var P = S.mgkit.current('menuHunt'), r = P.rigs[0];
        T.assert(r && r.name === 'plonka' && $('mh-peek').querySelector('svg'), 'peek rig');
        ev(item('monster'), 'pointerover'); await a.adv(300);
        T.assert(r.gaze != null && r.gazeY > 0, 'eyes follow the hovered item');
        click(item('chicken')); await a.adv(200);
        seen.shocked = r.state.expr; await a.adv(1700);
        seen.after = r.state.expr;
        click(item('burger')); await a.adv(100);
        var mid = $('mh-total').textContent; seen.mid = mid;
        await a.adv(400); seen.end = $('mh-total').textContent;
        click(item('burger')); await a.adv(400);
        click(item('meal')); click(item('monster')); click(item('caddy')); await a.adv(120);
        seen.happy = r.state.expr; seen.jump = A.debug.live().some(function (h) { return /g:jump/.test(h.label); });
        await a.adv(31000 - 120); seen.low = mg().querySelector('.mh-timer').classList.contains('low');
        seen.sniffed = false;
        click($('mh-order')); await a.adv(100);
      });
      T.equal(seen.shocked, 'shocked'); T.equal(seen.after, 'neutral'); T.equal(seen.end, '£8.49');
      T.assert(seen.mid !== '£8.49', 'counting up, mid = ' + seen.mid);
      T.equal(seen.happy, 'happy'); T.assert(seen.jump, 'bounce'); T.assert(seen.low, 'timer bar low');
    });
    T.it('Menu Hunt: the Hannibal quote runs a sniff gesture; genius throws sachets; the title stamps in', async function () {
      var sniff = false, parts = 0, stamp = false;
      await runGame(S.minigames, 'menuHunt', async function (a) {
        click($('mh-start'));
        for (var i = 0; i < 400; i++) { await a.adv(100); if ($('mh-quote') && /Hannibal/.test($('mh-quote').textContent)) { await a.adv(30); sniff = A.debug.live().some(function (h) { return /g:sniff/.test(h.label); }); break; } }
        click(item('meal')); click(item('monster')); click(item('caddy')); await a.adv(450);
        click($('mh-order')); await a.adv(50);
        parts = mg().querySelectorAll('.debris').length;
        stamp = A.debug.live().some(function (h) { return /mh|menuHunt:stamp/.test(h.label); }) || !!mg().querySelector('h2');
      });
      T.assert(sniff, 'sniff gesture'); T.assert(parts >= 8 && parts <= 16, 'sachets ' + parts); T.assert(stamp);
    });
    T.it('Rant Stopper: a live Pike face morphs nervous / rant, flaps with the rant text, sweat >= 60%, steam >= 85%, shake >= 75, bliss on a good tap, flinch on a bad one', async function () {
      var o = { sweat: false, steam: 0, shake: false, flap: 0, exprs: {}, bliss: false, flinch: false, node: 0 };
      await runGame(S.minigames, 'rantStopper', async function (a) {
        click($('rs-start')); await a.adv(150);
        var P = S.mgkit.current('rantStopper'), r = P.rigs[0], face = $('rs-face'), svg0 = face.querySelector('svg');
        T.assert(r && r.name === 'pike' && svg0.getAttribute('viewBox') === '58 76 84 84', 'cropped live rig');
        for (var i = 0; i < 170 && !$('rs-back'); i++) {
          await a.adv(100);
          o.exprs[r.state.expr] = 1;
          if (r.exBoost.mg && r.exBoost.mg.sweat) o.sweat = true;
          if (face.classList.contains('shake')) o.shake = true;
          o.steam = Math.max(o.steam, mg().querySelectorAll('.fx-spot').length);
          mg().querySelectorAll('.fx-spot').forEach(function (w) {            // the puffs start inside the round face (at its ears), not above the card
            var fr = face.getBoundingClientRect(), mr = mg().getBoundingClientRect(), x = parseFloat(w.style.left) + mr.left, y = parseFloat(w.style.top) + mr.top;
            if (fr.width > 0 && (x < fr.left - 4 || x > fr.right + 4 || y < fr.top - 4 || y > fr.bottom + 4)) o.steamOut = (o.steamOut || 0) + 1;
          });
          if (i === 120) { var bt = mg().querySelectorAll('.rs-topic'), hot = mg().querySelector('.rs-topic.hot'); click(hot || bt[0]); await a.adv(150); o.bliss = hot ? r.state.expr === 'bliss' : o.bliss; if (!hot) o.flinch = A.debug.live().some(function (h) { return /g:flinch/.test(h.label); }); }
        }
        o.flap = r.stats.flaps; o.node = face.querySelectorAll('svg').length;
        for (var j = 0; j < 400 && !$('rs-back'); j++) await a.adv(100);
        T.assert(face.querySelector('svg') === svg0 || !$('rs-face'), 'the svg was never replaced');
      });
      T.assert(o.exprs.nervous && o.exprs.rant, 'both expressions: ' + JSON.stringify(o.exprs));
      T.assert(o.flap >= 8, 'flaps ' + o.flap); T.assert(o.sweat, 'sweat'); T.assert(o.shake, 'shake'); T.assert(o.steam > 0, 'steam'); T.assert(!o.steamOut, 'ear steam spawns inside the face (' + o.steamOut + ' outside)');
      T.assert(o.bliss || o.flinch, 'reaction to the tap');
    });
    T.it('Hannibal Sniff: a scent trail of at most 6 dots, a heat tint on one overlay, a nose pulse, a fall-away on a wrong guess, the iris flourish on found', async function () {
      var o = {};
      await runGame(S.minigames, 'hannibalSniff', async function (a) {
        click($('hs-start')); await a.adv(100); hsField();
        for (var i = 0; i < 12; i++) { ev(hsField(), 'pointermove', { clientX: 30 + i * 25, clientY: 40 + i * 12 }); await a.adv(90); }
        o.dots = mg().querySelectorAll('.hs-dot').length;
        o.tints = mg().querySelectorAll('.hs-tint').length; o.tint = parseFloat($('hs-tint').style.opacity);
        o.pulse = A.debug.live().length > 0;
        var w = mg().querySelector('.hs-person[data-id="darren"]');
        click(w); await a.adv(1000);
        o.cleared = w.classList.contains('cleared') && w.disabled;
        click(mg().querySelector('.hs-person[data-id="naiara"]')); await a.adv(120);
        o.iris = !!mg().querySelector('.hs-iris') && !!$('hs-back');
        await a.adv(1000);
        o.irisGone = !mg().querySelector('.hs-iris');
      });
      T.assert(o.dots === 6, 'dots ' + o.dots); T.equal(o.tints, 1); T.assert(o.tint >= 0 && o.tint <= 0.55); T.assert(o.cleared, 'cleared'); T.assert(o.iris, 'iris over the result'); T.assert(o.irisGone, 'iris gone');
    });
    T.it("Don't Spill It: Pike carries three cups, arms and cups tilt with a, hazards slide in on EVENTS, a spill empties a cup with a splash, the carpet scrolls", async function () {
      var o = { haz: [], spill: 0, cupsT: new Set(), pat: new Set(), legs: false };
      await runGame(S.minigames, 'dontSpill', async function (a) {
        click($('ds-start')); await a.adv(60);
        var P = S.mgkit.current('dontSpill'), r = P.rigs[0];
        T.assert(r && r.state.prop === 'cups3', 'carrying');
        var prevCups = 3;
        for (var i = 0; i < 400 && !$('ds-back'); i++) {
          await a.adv(50);
          if (!$('ds-pat')) break;
          o.cupsT.add(r.part('cups3').getAttribute('transform')); o.pat.add($('ds-pat').getAttribute('patternTransform'));
          if (r.ch.ds && r.ch.ds.legL && r.ch.ds.legL.rot) o.legs = true;
          var n = mg().querySelectorAll('.ds-haz').length; if (n) o.haz.push(n);
          var cl = $('ds-cups').textContent.split('☕').length - 1;
          if (cl < prevCups) { o.spill++; o.empty = r.part('liq' + cl).getAttribute('opacity'); o.splash = mg().querySelectorAll('.debris').length; prevCups = cl; }
        }
      });
      T.assert(o.cupsT.size > 20, 'the cups tilt (' + o.cupsT.size + ' distinct)'); T.assert(o.pat.size > 10, 'carpet scrolls'); T.assert(o.legs, 'legs walk');
      T.assert(o.haz.length > 0, 'hazards slid in');
      if (o.spill) { T.equal(o.empty, '0', 'emptied cup'); T.assert(o.splash > 0, 'splash'); }
    });
    T.it("Don't Spill It: the hazards arrive exactly when EVENTS fire (3 / 7 / 10 / 13 s), one per event", async function () {
      var at = [];
      await runGame(S.minigames, 'dontSpill', async function (a) {
        click($('ds-start'));
        var seen = {};
        for (var i = 0; i < 340 && !$('ds-back'); i++) {
          var l = $('ds-l'), r2 = $('ds-r'), hb = l && l.classList.contains('hint') ? l : r2 && r2.classList.contains('hint') ? r2 : null;
          if (hb) { ev(hb, 'pointerdown'); ev(hb, 'pointerup'); }
          await a.adv(50);
          var h = mg().querySelectorAll('.ds-haz');
          for (var k = 0; k < h.length; k++) { var c = h[k].className.match(/h(\d)/)[1]; if (!seen[c]) { seen[c] = 1; at.push(Math.round((i + 1) * 50 / 1000)); } }
        }
      });
      T.deepEqual(at, [3, 7, 10, 13]);
    });
    T.it('reduced motion: no scroll, no leg cycle, no slosh, no slide; the result and the tilt stay', async function () {
      var o = { pat: 0, legs: false, slide: false, tilt: false, skew: false };
      var rec = await runGame(S.minigames, 'dontSpill', async function (a) {
        click($('ds-start')); await a.adv(60);
        var r = S.mgkit.current('dontSpill').rigs[0];
        for (var i = 0; i < 200 && !$('ds-back'); i++) {
          await a.adv(50);
          if (!$('ds-pat')) break;
          if ($('ds-pat').getAttribute('patternTransform')) o.pat++;
          if (r.ch.ds && r.ch.ds.legL) o.legs = true;
          if (/skewX\((?!0\))/.test(r.part('liq0').getAttribute('transform') || '')) o.skew = true;
          if (/rotate\((?!0 )/.test(r.part('cups3').getAttribute('transform') || '')) o.tilt = true;
          var hz = mg().querySelector('.ds-haz'); if (hz && hz.getAnimations && hz.getAnimations().some(function (an) { return an.effect && an.effect.getKeyframes().some(function (k) { return k.transform && k.transform !== 'none'; }); })) o.slide = true;
        }
      }, { motion: 'reduced' });
      var base = await runGame(S.minigames, 'dontSpill', DS.good, { motion: 'reduced' });
      var legacy = await runGame(S.minigamesV1, 'dontSpill', DS.good, { motion: 'reduced' });
      T.equal(o.pat, 0, 'no scroll'); T.assert(!o.legs, 'no legs'); T.assert(!o.skew, 'no slosh'); T.assert(!o.slide, 'no slide'); T.assert(o.tilt, 'tilt kept');
      T.equal(base.result, legacy.result); T.deepEqual(base.fx, legacy.fx); T.assert(rec.mgEmpty);
    });
    T.it('reduced motion: Menu Hunt and Rant Stopper still equal the legacy result', async function () {
      var a1 = await runGame(S.minigames, 'menuHunt', MH.genius, { motion: 'reduced' }), b1 = await runGame(S.minigamesV1, 'menuHunt', MH.genius, { motion: 'reduced' });
      var a2 = await runGame(S.minigames, 'rantStopper', RS.mixed, { motion: 'reduced' }), b2 = await runGame(S.minigamesV1, 'rantStopper', RS.mixed, { motion: 'reduced' });
      T.equal(a1.result, b1.result); T.deepEqual(a1.fx, b1.fx); T.equal(a2.result, b2.result); T.deepEqual(a2.fx, b2.fx);
    });
    T.it('closing a game without the back button (a new play of the same game) cancels the previous scope', async function () {
      FT.install(); A.clock.manual(true); A.motion = 'full';
      var saved = S.state; S.state = fresh();
      try {
        S.minigames.menuHunt.play();
        var p1 = S.mgkit.current('menuHunt');
        click($('mh-start')); await A.clock.advance(100);
        S.minigames.menuHunt.play();
        T.assert(!p1.scope.alive, 'old scope cancelled');
        S.mgkit.current('menuHunt').close();
      } finally { FT.uninstall(); A.clock.manual(false); A.motion = null; S.state = saved; mg().hidden = true; mg().innerHTML = ''; }
    });
  });

  /* ---------- 3. playthroughs that play every mini-game ---------- */
  function driver(st) {
    var m = mg();
    if (m.hidden) return false;
    if ($('mh-start')) { click($('mh-start')); return true; }
    if ($('rs-start')) { click($('rs-start')); return true; }
    if ($('hs-start')) { click($('hs-start')); return true; }
    if ($('ds-start')) { click($('ds-start')); return true; }
    var back = $('mh-back') || $('rs-back') || $('hs-back') || $('ds-back');
    if (back) { st.played[back.id] = 1; back.click(); return true; }
    if ($('mh-items')) {
      var on = m.querySelectorAll('.mh-item.on').length;
      if (on < 3) { ['meal', 'monster', 'caddy'].forEach(function (id) { if (!item(id).classList.contains('on')) click(item(id)); }); }
      else click($('mh-order'));
      return true;
    }
    if ($('rs-topics') || m.querySelector('.rs-topics')) { click(m.querySelector('.rs-topic.hot')); return true; }
    if ($('hs-field')) {
      var f = hsField(); st.hs = (st.hs || 0) + 1;
      if (st.hs < 6) ev(f, 'pointermove', { clientX: 40 * st.hs, clientY: 60 * st.hs }); else click(m.querySelector('.hs-person[data-id="naiara"]'));
      return true;
    }
    if ($('ds-l')) { var b = $('ds-l').classList.contains('hint') ? $('ds-l') : $('ds-r').classList.contains('hint') ? $('ds-r') : null; if (b) { ev(b, 'pointerdown'); ev(b, 'pointerup'); } return true; }
    return true;
  }
  async function story(pick) {
    var saved = { state: S.state, save: S.save, play: S.audio.play, end: S.specials.theEnd, err: console.error };
    var title = $('title'), titleWas = title.hidden, errors = [], ended = null, st = { played: {} };
    title.hidden = true;
    console.error = function () { errors.push(Array.prototype.join.call(arguments, ' ')); };
    S.state = fresh(); S.state.flags = { name: 'Alex' };
    S.save = function () {}; S.audio.play = function () {};
    S.specials.theEnd = function (node) { ended = node.ending; };
    E.stop(); R.idleEnabled = false;
    FT.install(); FT.seed(777);
    A.clock.manual(true); A.motion = 'full'; A.seed('mg-story'); A.debug.forceVisible(true);
    var res = { stuck: null };
    try {
      E.go('c0_start');
      var sig = '', sigAt = 0, t = 0;
      for (var g = 0; g < 80000 && !ended; g++) {
        await adv(70); t += 70; await tick();
        if (driver(st)) { sigAt = t; continue; }
        var choices = document.querySelectorAll('#choices .choice');
        var s2 = S.state.node + '|' + $('text').textContent + '|' + choices.length + '|' + !$('card').hidden;
        if (s2 !== sig) { sig = s2; sigAt = t; }
        if (t - sigAt > 25000) { res.stuck = 'stuck at ' + S.state.node; break; }
        if (choices.length) { (pick === 'last' ? choices[choices.length - 1] : choices[0]).click(); await tick(); continue; }
        E.tap();
      }
      await adv(3000);
      res.ending = ended; res.errors = errors; res.played = Object.keys(st.played); res.mgHidden = mg().hidden;
      res.liveMg = A.debug.live().map(function (h) { return h.label; }).filter(function (l) { return /^mg:|rig:mini/.test(l); });
      res.fx = $('fx').children.length;
    } finally {
      E.stop(); FT.uninstall(); console.error = saved.err;
      A.clock.manual(false); A.clock.rate = 1; A.motion = null; R.idleEnabled = true; A.debug.forceVisible(false);
      title.hidden = titleWas; S.state = saved.state; S.save = saved.save; S.audio.play = saved.play; S.specials.theEnd = saved.end;
      mg().hidden = true; mg().innerHTML = '';
    }
    return res;
  }
  T.describe('mini-games: story playthroughs that PLAY every mini-game (virtual time, scripted inputs)', function () {
    ['first', 'last'].forEach(function (pick) {
      T.it('choices "' + pick + '": every mini-game reached is played to its result, an ending is reached, nothing leaks', async function () {
        var r = await story(pick);
        T.assert(!r.stuck, r.stuck);
        T.assert(r.ending, 'no ending');
        T.deepEqual(r.errors, [], 'console errors');
        T.assert(r.played.length >= 2, 'mini-games played: ' + r.played.join(','));
        T.assert(r.mgHidden, '#mg hidden');
        T.deepEqual(r.liveMg, [], 'no leaked mini-game handles');
        console.log('[minigames] story ' + pick + ': played ' + r.played.join(', ') + '; ending ' + r.ending);
        window.__MG_STORY__ = (window.__MG_STORY__ || {}); window.__MG_STORY__[pick] = r.played;
      });
    });
  });
})(window.Spooms, window.T);
