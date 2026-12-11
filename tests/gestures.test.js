/* Phase 4: locomotion, arm poses, the gesture catalogue, personality idles and the rig steps (ANIMATION_PLAN.md 7.5 - 7.9).
   Manual clock; sounds and the save are stubbed. Needs a real DOM (SVG parts), so the Node stub only checks the API. */
(function (S, T) {
  'use strict';
  var A = S.anim, R = S.rig, E = S.engine, ST = A.steps, SPEC = S.chars.spec;
  var REAL = typeof document.createElementNS === 'function';
  var NAMES = ['plonka', 'geeza', 'pike'];

  if (!REAL) {
    T.describe('gestures (skipped: needs a real DOM)', function () {
      T.it('API is present', function () {
        ['walk', 'gesture', 'home', 'setIdle', 'gestureNames'].forEach(function (k) { T.assert(typeof R[k] === 'function', k); });
        ['walk', 'enter', 'exit', 'expr', 'look', 'pose', 'prop', 'idle', 'nudge', 'sniff', 'point', 'laugh', 'facepalm'].forEach(function (k) { T.assert(ST.registry[k], 'step ' + k); });
      });
      T.it('fresh state has stage; old saves without it load', function () {
        T.deepEqual(S.state.stage, { pos: {}, items: {}, light: 'normal' });
      });
    });
    return;
  }

  function withStage(fn) {
    return async function () {
      var title = document.getElementById('title'), titleWas = title.hidden, played = [];
      var saved = { state: S.state, save: S.save, play: S.audio.play };
      title.hidden = true;
      S.state = { node: 'c0_start', scene: null, cast: {}, stats: { bill: 0, rant: 10, shock: 10, gut: 10, pint: 35, moped: 0 }, flags: {}, stage: { pos: {}, items: {}, light: 'normal' } };
      S.save = function () {};
      S.audio.play = function (nm, o) { played.push(nm); };
      E.stop();
      R.clear();
      A.clock.manual(true);
      A.motion = 'full';
      A.debug.simulateHidden(false);
      A.seed('gesture-tests');
      A.idleSeed = 'gt';
      S.stage.setScene('table', { trans: 'cut' });
      try { await fn(played); }
      finally {
        title.hidden = titleWas;
        E.stop();
        R.clear();
        A.idleSeed = undefined;
        A.debug.simulateHidden(false);
        A.clock.manual(false);
        A.clock.rate = 1;
        A.motion = null;
        S.state = saved.state; S.save = saved.save; S.audio.play = saved.play;
      }
    };
  }
  function slot(nm) { return document.querySelector('.slot[data-c="' + nm + '"]'); }
  /* The rig as markup, minus things that legitimately differ without being a pose: lids (a random blink) and a leftover fill-opacity. */
  function snap(r) {
    return r.svg.outerHTML.replace(/<path data-part="(lid|lidLine)"[^>]*>/g, '').replace(/ fill-opacity="[^"]*"/g, '') + '|' + r.mover.style.cssText + '|' + r.slot.style.transform + '|' + r.breather.style.cssText;
  }
  function allRigs(spec) { NAMES.forEach(function (nm) { R.ensure(nm, spec || 'neutral'); }); R.setIdle(null, 'off'); }

  T.describe('poses: the new arm poses', function () {
    T.it('every character has every named pose on both arms as finite point triples starting at the shoulder', function () {
      var names = ['point', 'offer', 'crossed', 'up2', 'clink', 'toast', 'pocket', 'facepalm', 'elbowOut', 'tuck', 'flap', 'raised', 'down'];
      NAMES.forEach(function (nm) {
        var sp = SPEC[nm];
        ['L', 'R'].forEach(function (sd) {
          names.forEach(function (k) {
            var p = sp.poses[sd][k];
            T.assert(p && p.length === 3, nm + ' ' + sd + ' ' + k);
            p.forEach(function (q) { T.assert(isFinite(q[0]) && isFinite(q[1]) && q[1] > -40 && q[1] < 330 && q[0] > -60 && q[0] < 260, nm + ' ' + sd + ' ' + k + ' in range: ' + q); });
            T.deepEqual(p[0], sp.pivots['shoulder' + sd], nm + ' ' + sd + ' ' + k + ' starts at the shoulder');
          });
        });
        var h = sp.head, fp = sp.poses.R.facepalm[2];
        T.assert(Math.hypot(fp[0] - h.cx, fp[1] - h.cy) < h.r * 1.2, nm + ' facepalm hand on the head');
      });
    });
    T.it('ik() reaches a reachable target and keeps arm lengths', function () {
      var p = S.chars.ik('geeza', 'R', [150, 100]), L = S.chars.armLens('geeza', 'R');
      T.assert(Math.hypot(p[2][0] - 150, p[2][1] - 100) < 0.5, 'hand on target');
      T.assert(Math.abs(Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) - L[0]) < 0.5, 'upper arm length');
    });
  });

  T.describe('locomotion', function () {
    T.it('walk commits the position before animating, cycles the legs, lands and the offset persists', withStage(async function () {
      var r = R.ensure('geeza', 'neutral'); R.setIdle(null, 'off');
      var rest = r.toStage([100, 392]).x, h = R.walk('geeza', { x: rest + 200 });
      T.equal(S.state.stage.pos.geeza, rest + 200, 'committed into the model at once');
      T.assert(Math.abs(r.dx - 200) < 0.5, 'engine-side offset set');
      T.assert(!h.done);
      await A.clock.advance(300);
      T.assert(r.part('legL').getAttribute('transform') || r.part('legR').getAttribute('transform'), 'legs cycling');
      T.assert(/rotate|scale/.test(r.mover.style.transform), 'body tilt / squash on the mover: ' + r.mover.style.transform);
      var mid = R.anchor('geeza', 'feet').x;
      T.assert(mid > rest + 1 && mid < rest + 199, 'anchors follow the walk: ' + mid);
      await A.clock.advance(2500);
      T.assert(h.done, 'done');
      T.assert(Math.abs(R.anchor('geeza', 'feet').x - (rest + 200)) < 0.5, 'and land on the committed spot');
      T.equal(r.part('legL').getAttribute('transform'), null, 'legs back at rest');
      T.assert(/translateX/.test(slot('geeza').style.transform), 'slot offset kept: ' + slot('geeza').style.transform);
      T.equal(r.mover.style.transform, '', 'mover clean');
    }));

    T.it('every style walks and lands clean; skipping lands at the end', withStage(async function () {
      for (var i = 0; i < 6; i++) {
        var st = ['walk', 'run', 'waddle', 'shuffle', 'stumble', 'ride'][i], r = R.ensure('pike', 'neutral'); R.setIdle(null, 'off');
        var before = snap(r), sc = A.scope('w'), h = R.walk('pike', 'left', { style: st, scope: sc });
        await A.clock.advance(250);
        if (i % 2) { sc.skip(); } else await A.clock.advance(3000);
        T.assert(h.done, st + ' finished');
        T.equal(r.part('legL').getAttribute('transform'), null, st + ' legs at rest');
        T.equal(r.mover.style.transform, '', st + ' mover');
        T.equal(r.part('head').getAttribute('transform'), null, st + ' head');
        R.walk('pike', 'home', { scope: sc }); sc.skip();
        sc = null; R.home();
        void before;
      }
    }));

    T.it('waddle flaps the arms; the pose is restored after', withStage(async function () {
      var r = R.ensure('pike', 'neutral'); R.setIdle(null, 'off');
      var down = r.arm.R.map(function (p) { return p.slice(); });
      var h = R.walk('pike', { x: S.stage.markOf('pike').x + 150 }, { style: 'waddle' });
      await A.clock.advance(400);
      T.assert(r.arm.R[1][0] !== down[1][0], 'arm in flap pose');
      await A.clock.advance(3000);
      T.assert(h.done);
      T.deepEqual(r.arm.R, down, 'arms back');
    }));

    T.it('reduced motion: no leg cycle, a short fade between the two places', withStage(async function () {
      A.motion = 'reduced';
      var r = R.ensure('pike', 'neutral'); R.setIdle(null, 'off');
      var h = R.walk('pike', { x: S.stage.markOf('pike').x + 200 });
      T.assert(!A.debug.live().some(function (x) { return /cycle/.test(x.label); }), 'no cycle handle');
      var seen = false;
      for (var t = 0; t < 8; t++) { await A.clock.advance(50); if (r.part('legL').getAttribute('transform')) seen = true; }
      T.assert(!seen, 'legs never move');
      await A.clock.advance(400);
      T.assert(h.done, 'done within 400 ms');
      T.assert(/translateX/.test(slot('pike').style.transform));
    }));

    T.it('enter from the side walks in with a cycle and ends at home; exit walks off and removes the rig', withStage(async function () {
      var r = R.ensure('pike', 'neutral'); R.setIdle(null, 'off');
      var h = R.enter('pike', { from: 'left', scope: A.scope('e'), bg: false });
      await A.clock.advance(150);
      T.assert(r.walk, 'walking in');
      await A.clock.advance(1500);
      T.assert(h.done && Math.abs(r.dx) < 0.5, 'home');
      var x = R.exit('pike', { to: 'right', scope: A.scope('x') });
      await A.clock.advance(1100);
      T.assert(x.done && !R.get('pike') && slot('pike').children.length === 0, 'removed after walking off');
      T.equal(S.state.stage.pos.pike, undefined);
    }));

    T.it('a scene change sends everyone home and clears positions', withStage(async function () {
      var r = R.ensure('pike', 'neutral'); R.setIdle(null, 'off');
      R.walk('pike', { x: 600 }); await A.clock.advance(3000);
      T.assert(S.state.stage.pos.pike === 600);
      E.setScene('bar', { trans: 'cut' });
      T.assert(R.get('pike') === r && Math.abs(r.dx) < 0.01 && S.state.stage.pos.pike === undefined);
    }));

    T.it('resume() restores committed positions; old saves without stage load', withStage(async function () {
      var id = 'gt_res';
      S.story.add([{ id: id, cast: { pike: 'neutral' }, lines: [{ t: 'Back' }] }]);
      try {
        S.state.node = id; S.state.scene = 'table'; S.state.cast = { pike: 'neutral' };
        var rest = null;
        S.state.stage.pos = { pike: 600 };
        E.resume();
        await A.clock.advance(50);
        var r = R.get('pike');
        rest = r.toStage([100, 392]).x;
        T.assert(r && Math.abs(r.dx - (600 - (rest - r.dx))) < 0.5 && Math.abs(rest - 600) < 1, 'standing at the saved x: ' + rest);
        T.assert(!A.debug.live().some(function (h) { return /^(enter|settle|walk)/.test(h.label); }), 'no animation');
      } finally { delete S.story.nodes[id]; }
      if (typeof localStorage === 'undefined') return;
      var KEY = 'spooms.save.v1', was = null;
      try { was = localStorage.getItem(KEY); } catch (e) { return; }
      try {
        localStorage.setItem(KEY, JSON.stringify({ node: 'c0_start', scene: 'table', cast: { pike: 'happy' }, stats: { bill: 3 }, flags: { a: 1 } }));
        T.assert(S.load(), 'old save loads');
        T.deepEqual(S.state.stage, { pos: {}, items: {}, light: 'normal' });
        localStorage.setItem(KEY, JSON.stringify({ node: 'x', stage: { pos: { pike: 'door', bad: {} }, items: { a: 'b' }, light: 'dim' } }));
        S.load();
        T.deepEqual(S.state.stage, { pos: { pike: 'door' }, items: { a: 'b' }, light: 'dim' });
      } finally { if (was === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, was); }
    }));
  });

  T.describe('gestures', function () {
    var OPTS = { nudge: { at: 'geeza', times: 2 }, point: { at: 'geeza' }, jump: { h: 1 }, lean: { dir: 'left' }, count: { n: 2 }, glasses: { how: 'adjust' } };

    T.it('every gesture on every character runs to completion and restores the rest pose', withStage(async function (played) {
      var names = R.gestureNames();
      T.assert(names.length >= 22, 'catalogue: ' + names.join());
      ['nudge', 'sniff', 'point', 'shrug', 'jump', 'flinch', 'laugh', 'nod', 'shake', 'facepalm', 'stumble', 'lean', 'squash', 'sigh', 'brow', 'glasses', 'stickTap', 'bow', 'wave', 'count', 'tremble', 'shiver'].forEach(function (g) { T.assert(names.indexOf(g) >= 0, g); });
      allRigs('neutral');
      for (var i = 0; i < names.length; i++) {
        for (var j = 0; j < 3; j++) {
          var nm = NAMES[j], r = R.get(nm), before = snap(r), h = R.gesture(names[i], nm, Object.assign({}, OPTS[names[i]]));
          T.assert(h, names[i]);
          await A.clock.advance(80);
          await A.clock.advance(3500);
          T.assert(h.done, names[i] + '/' + nm + ' done');
          T.equal(snap(r), before, names[i] + '/' + nm + ' restores the rest pose');
          T.equal(Object.keys(r.claims).length, 0, names[i] + ' released its claims');
        }
      }
    }));

    T.it('skipping lands on the end state (same as the rest pose); the sniff sound is in sync, once', withStage(async function (played) {
      allRigs('neutral');
      var r = R.get('plonka'), before = snap(r);
      NAMES.forEach(function (nm) {});
      R.gestureNames().forEach(function (g) {
        var sc = A.scope('s:' + g), h = R.gesture(g, 'plonka', Object.assign({ scope: sc }, OPTS[g]));
        sc.skip();
        sc.cancel();
        T.assert(h.done, g + ' finished by skip');
      });
      T.equal(snap(r), before, 'after skipping everything');
      played.length = 0;
      var h = R.gesture('sniff', 'plonka', {});
      await A.clock.advance(800);
      T.equal(played.filter(function (p) { return p === 'sniff'; }).length, 1, 'one sniff sound');
      T.assert(h.done);
    }));

    T.it('cancelling through the scope leaves nothing behind', withStage(async function () {
      allRigs('neutral');
      var r = R.get('pike'), before = snap(r), sc = A.scope('c');
      R.gesture('facepalm', 'pike', { scope: sc }); R.gesture('laugh', 'pike', { scope: sc }); R.gesture('nudge', 'pike', { scope: sc, at: 'geeza' });
      await A.clock.advance(200);
      sc.cancel();
      await A.clock.advance(300);
      T.equal(snap(r), before);
    }));

    T.it('nudge jolts the target and plays the elbow sound on each contact', withStage(async function (played) {
      allRigs('neutral');
      var g = R.get('geeza');
      played.length = 0;
      var h = R.gesture('nudge', 'pike', { at: 'geeza', times: 2 });
      var jolted = false;
      for (var t = 0; t < 40; t++) { await A.clock.advance(25); if (g.mover.style.transform) jolted = true; }
      T.assert(jolted, 'target moved');
      await A.clock.advance(800);
      T.assert(h.done);
      T.equal(played.filter(function (p) { return p === 'elbow'; }).length, 2);
      T.equal(g.mover.style.transform, '');
    }));

    T.it('point aims the arm at a target and at the player; glasses off / on persist', withStage(async function () {
      allRigs('neutral');
      var r = R.get('pike'), h = R.gesture('point', 'pike', { at: 'plonka' });
      await A.clock.advance(400);
      var hand = r.arm.R[2], sh = r.arm.R[0];
      T.assert(hand[0] - sh[0] > 40, 'pointing right, toward plonka: ' + hand);
      await A.clock.advance(1200); T.assert(h.done);
      R.gesture('point', 'geeza', { at: 'player' }); await A.clock.advance(400);
      var g = R.get('geeza');
      T.assert(/scale\(1\.04\)/.test(g.parts.handR.getAttribute('transform') || g.parts.handL.getAttribute('transform')), 'hand scaled for the player');
      await A.clock.advance(1500);
      var p = R.get('plonka'), off = R.gesture('glasses', 'plonka', { how: 'off' });
      await A.clock.advance(1500);
      T.assert(off.done && p.part('glasses').getAttribute('opacity') === '0', 'glasses off');
      R.gesture('glasses', 'plonka', { how: 'on' }); await A.clock.advance(1500);
      T.equal(p.part('glasses').getAttribute('opacity'), null);
      T.equal(p.part('glasses').getAttribute('transform'), null);
    }));

    T.it('reduced motion: vestibular gestures vanish, small informative ones stay', withStage(async function () {
      allRigs('neutral');
      A.motion = 'reduced';
      T.assert(R.gesture('jump', 'pike', {}).done, 'jump skipped');
      T.assert(R.gesture('tremble', 'pike', {}).done && R.gesture('lean', 'pike', {}).done && R.gesture('stumble', 'pike', {}).done);
      var r = R.get('pike');
      var nod = R.gesture('nod', 'pike', {});
      T.assert(!nod.done, 'nod runs');
      await A.clock.advance(150);
      T.assert(r.part('head').getAttribute('transform'), 'head moves');
      await A.clock.advance(600);
      T.assert(nod.done);
      var lf = R.gesture('laugh', 'pike', {});
      for (var i = 0; i < 6; i++) { await A.clock.advance(80); T.equal(r.mover.style.transform, '', 'no body shake'); }
      await A.clock.advance(1000); T.assert(lf.done);
      var b = R.gesture('brow', 'geeza', {}); await A.clock.advance(300);
      T.assert(R.get('geeza').parts.browR.getAttribute('d') !== R.get('geeza').parts.browL.getAttribute('d'));
      await A.clock.advance(900); T.assert(b.done);
    }));

    T.it('a gesture during a walk does not break it; an arm gesture waits for the walk', withStage(async function () {
      allRigs('neutral');
      var r = R.get('geeza'), start = R.anchor('geeza', 'feet').x, w = R.walk('geeza', { x: start + 300 });
      await A.clock.advance(300);
      var nod = R.gesture('nod', 'geeza', {}), pt = R.gesture('point', 'geeza', { at: 'pike' });
      T.assert(!nod.done, 'channel gestures run alongside');
      T.assert(!pt.done && r.arm.R[2][0] === SPEC.geeza.poses.R.down[2][0], 'the arm gesture has not started');
      await A.clock.advance(3000);
      T.assert(w.done && Math.abs(R.anchor('geeza', 'feet').x - (start + 300)) < 0.5, 'the walk landed exactly');
      await A.clock.advance(3000);
      T.assert(pt.done && nod.done, 'then the gesture ran');
    }));
  });

  T.describe('idles', function () {
    function idles(r) { return r.stats.idles || 0; }
    T.it('each character idles on its own after a while; every idle restores the rest pose', withStage(async function () {
      NAMES.forEach(function (nm) { R.ensure(nm, 'neutral'); });
      var before = {};
      NAMES.forEach(function (nm) { before[nm] = snap(R.get(nm)); });
      await A.clock.advance(60000);
      NAMES.forEach(function (nm) { T.assert(idles(R.get(nm)) > 0, nm + ' idled: ' + idles(R.get(nm))); });
      NAMES.forEach(function (nm) { R.setIdle(nm, 'off'); });
      await A.clock.advance(4000);
      NAMES.forEach(function (nm) { T.equal(snap(R.get(nm)).replace(/ transform=""/g, ''), before[nm].replace(/ transform=""/g, ''), nm + ' at rest'); });
    }));

    T.it('every idle body runs and restores (including glass roll, sip, bell, cross)', withStage(async function () {
      var specs = { plonka: 'smug|glass', geeza: 'deadpan|cup', pike: 'nervous' };
      NAMES.forEach(function (nm) { R.ensure(nm, specs[nm]); });
      R.setIdle(null, 'off');
      var ids = R.idleNames();
      for (var i = 0; i < ids.length; i++) {
        var nm = ids[i] === 'i:brow' ? 'geeza' : ({ 'i:push': 'plonka', 'i:smug': 'plonka', 'i:lean': 'plonka', 'i:roll': 'plonka', 'i:sniff': 'plonka', 'i:bell': 'plonka' }[ids[i]] || (/bin|cross|blink|sip/.test(ids[i]) ? 'geeza' : 'pike'));
        var r = R.get(nm), before = snap(r), h = R.gesture(ids[i], nm, { idle: true, bg: true });
        await A.clock.advance(6000);
        T.assert(h.done, ids[i] + ' done');
        T.equal(snap(r), before, ids[i] + ' restores');
      }
    }));

    T.it('idles never run while the character talks, runs a story step, or in reduced motion / hidden / covered', withStage(async function () {
      NAMES.forEach(function (nm) { R.ensure(nm, 'neutral'); });
      var p = R.get('pike');
      var t = R.talk('pike', { big: true });
      await A.clock.advance(40000);
      T.equal(idles(p), 0, 'not while talking');
      R.silence();
      // a story step every 500 ms keeps the character "busy" (+600 ms)
      var n0 = idles(p);
      for (var i = 0; i < 60; i++) { R.gesture('nod', 'pike', {}); await A.clock.advance(500); }
      T.equal(idles(p), n0, 'not while story steps keep coming');
      A.motion = 'reduced';
      await A.clock.advance(30000);
      T.equal(idles(p), n0, 'not in reduced motion');
      A.motion = 'full';
      A.debug.simulateHidden(true);
      await A.clock.advance(30000);
      T.equal(idles(p), n0, 'not when hidden');
      A.debug.simulateHidden(false);
      var ti = document.getElementById('title'); ti.hidden = false;
      await A.clock.advance(30000);
      T.equal(idles(p), n0, 'not behind the title');
      ti.hidden = true;
      await A.clock.advance(30000);
      T.assert(idles(p) > n0, 'and again when free: ' + idles(p));
    }));

    T.it('an idle yields to a story gesture; idle modes off / calm / busy change the rate', withStage(async function () {
      NAMES.forEach(function (nm) { R.ensure(nm, 'neutral'); });
      var p = R.get('pike');
      R.setIdle('pike', 'off');
      await A.clock.advance(30000); T.equal(idles(p), 0, 'off');
      R.setIdle('pike', 'calm'); await A.clock.advance(60000); var calm = idles(p);
      R.setIdle('pike', 'busy'); await A.clock.advance(60000); var busy = idles(p) - calm;
      T.assert(busy > calm, 'busy ' + busy + ' > calm ' + calm);
      R.setIdle('pike', 'on');
      // force an idle, then a story gesture preempts it cleanly
      var h = R.gesture('i:pocket', 'pike', { idle: true, bg: true });
      await A.clock.advance(300);
      var g = R.gesture('facepalm', 'pike', {});
      T.assert(h.done, 'idle finished at once');
      await A.clock.advance(3000); T.assert(g.done);
    }));
  });

  T.describe('rig steps', function () {
    function node(lines, extra) { return Object.assign({ id: 'gt_step', cast: { pike: 'neutral', geeza: 'deadpan' }, lines: lines }, extra || {}); }

    T.it('every step and gesture name is registered; shorthand parses; the stage shake keeps its name', withStage(async function () {
      ['walk', 'enter', 'exit', 'expr', 'look', 'pose', 'prop', 'idle'].concat(R.gestureNames()).forEach(function (k) { T.assert(ST.registry[k], 'step ' + k); });
      T.deepEqual(ST.parse('pike:laugh'), { do: 'laugh', who: 'pike' });
      allRigs('neutral');
      var h = ST.run('pike:shake', { scope: A.scope('x') });
      T.assert(h && !h.done, 'head shake with a who');
      var sh = ST.run({ do: 'shake', power: 's' }, { scope: A.scope('y') });
      T.assert(sh && sh.label === 'shake', 'stage shake without');
      var bad = ST.validate({ id: 'v', lines: [{ t: 'x', anim: [{ do: 'walk', who: 'pike' }, { do: 'point', who: 'pike', at: 'nowhere' }, { do: 'idle', who: 'pike', mode: 'zzz' }, { do: 'walk', who: 'pike', to: 'bin', style: 'moonwalk' }] }] }).join('|');
      T.assert(/walk needs a target/.test(bad) && /unknown target "nowhere"/.test(bad) && /idle mode/.test(bad) && /walk style/.test(bad), bad);
    }));

    T.it('walk / look / pose / expr / prop / idle steps drive the rig and commit into the cast', withStage(async function () {
      var N = node([{ t: 'Hello there' }]);
      S.story.add([N]);
      try {
        E.go('gt_step'); await A.clock.advance(400);
        var p = R.get('pike');
        var w = ST.run({ do: 'walk', who: 'pike', to: { x: 500 } }, { scope: A.scope('w') });
        T.assert(w && !w.done && S.state.stage.pos.pike === 500);
        await A.clock.advance(3000);
        ST.run({ do: 'look', who: 'pike', at: 'player' }, { scope: A.scope('l') });
        T.assert(p.state.look === 0 && p.gazeY > 0, 'look player');
        ST.run({ do: 'pose', who: 'pike', arms: 'crossed' }, { scope: A.scope('p') }); await A.clock.advance(400);
        T.deepEqual(p.arm.R, SPEC.pike.poses.R.crossed);
        ST.run({ do: 'expr', who: 'pike', e: 'happy' }, { scope: A.scope('e') }); await A.clock.advance(300);
        T.equal(E.getCast().pike, 'happy');
        ST.run({ do: 'prop', who: 'pike', prop: 'cup' }, { scope: A.scope('q') }); await A.clock.advance(400);
        T.equal(E.getCast().pike, 'happy|cup');
        ST.run({ do: 'idle', who: 'pike', mode: 'off' }, { scope: A.scope('i') });
        T.equal(p.idleMode, 'off');
        // next node start resets the mode
        E.go('gt_step'); await A.clock.advance(400);
        T.equal(R.get('pike').idleMode, 'on');
      } finally { delete S.story.nodes.gt_step; }
    }));

    T.it('enter and exit steps add / remove cast members with a walk', withStage(async function () {
      var N = node([{ t: 'Hello' }]);
      S.story.add([N]);
      try {
        E.go('gt_step'); await A.clock.advance(400);
        var h = ST.run({ do: 'enter', who: 'plonka', spec: 'smug', from: 'right' }, { scope: A.scope('e') });
        T.assert(h && !h.done && E.getCast().plonka === 'smug', 'committed first');
        await A.clock.advance(1500); T.assert(h.done && R.get('plonka'));
        var x = ST.run({ do: 'exit', who: 'plonka', to: 'right' }, { scope: A.scope('x') });
        T.assert(!E.getCast().plonka, 'committed first');
        await A.clock.advance(1200); T.assert(x.done && !R.get('plonka'));
      } finally { delete S.story.nodes.gt_step; }
    }));

    T.it('a gesture step is cue-able and finishes the line scope when skipped', withStage(async function () {
      var N = node([{ s: 'pike', t: 'Elbow elbow', anim: [{ do: 'nudge', who: 'pike', at: 'geeza', times: 2, cue: 'Elbow' }] }]);
      S.story.add([N]);
      try {
        E.go('gt_step'); await A.clock.advance(100);
        var p = R.get('pike');
        T.assert(A.debug.live().some(function (h) { return /^g:nudge/.test(h.label); }), 'gesture started on the cue');
        E.tap(); await A.clock.advance(300); E.tap();
        await A.clock.advance(100);
        T.assert(!A.debug.live().some(function (h) { return /^g:nudge/.test(h.label) && !h.done; }), 'skipped');
        T.assert(p.part('legL').getAttribute('transform') === null);
      } finally { delete S.story.nodes.gt_step; }
    }));
  });
})(window.Spooms, window.T);
