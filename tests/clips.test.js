/* Phase 5: S.fx, S.clips (MOPED, xmasFlip, set-pieces), the waiter actor, table items, flying props.
   Manual clock; saves and sounds are stubbed, the player's real save is never touched. Needs a real DOM for most of it (it is skipped
   in the Node stub, where only the API surface is checked). */
(function (S, T) {
  'use strict';
  var A = S.anim, E = S.engine, R = S.rig;
  var REAL = typeof document.createElementNS === 'function';
  var P = 'cl_';

  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }
  function text() { return document.getElementById('text').textContent; }
  function fxN() { return document.getElementById('fx').children.length; }
  function backN() { return document.getElementById('fx-back').children.length; }
  function fresh() { return { node: 'c0_start', scene: null, cast: {}, stats: { bill: 0, rant: 10, shock: 10, gut: 10, pint: 35, moped: 0 }, flags: {}, stage: { pos: {}, items: {}, light: 'normal' } }; }
  function nothingLeft() {
    T.equal(fxN(), 0, '#fx empty');
    T.equal(backN(), 0, '#fx-back empty');
    T.equal(A.debug.live().length, 0, 'no tracked handles: ' + A.debug.live().map(function (h) { return h.label; }).join(','));
    T.equal(A.debug.waapi().length, 0, 'no tracked WAAPI animations');
  }

  function withEngine(nodes, fn, o) {
    o = o || {};
    return async function () {
      var saved = { state: S.state, save: S.save, play: S.audio.play }, played = [];
      var title = document.getElementById('title'), titleWas = title.hidden;
      title.hidden = true;
      S.state = fresh();
      S.save = function () {};
      S.audio.play = function (n) { played.push(n); };
      E.stop();
      R.idleEnabled = false;
      S.story.add(nodes);
      A.clock.manual(true);
      var metaWas = S.meta.motion;
      A.motion = 'motion' in o ? o.motion : 'full';          // motion: null = no forced level (Calm mode Auto / S.meta.motion decide)
      S.meta.motion = o.meta || 'auto';
      if (o.osReduced != null) A.debug.forceOSReduced(o.osReduced);   // simulate the player's OS "reduce motion" setting
      A.debug.simulateHidden(false);
      A.seed('clips-tests');
      try { await fn(played); }
      finally {
        E.stop();
        title.hidden = titleWas;
        A.debug.simulateHidden(false);
        A.clock.manual(false);
        A.clock.rate = 1;
        A.motion = null; R.idleEnabled = true;
        A.debug.forceOSReduced(null); S.meta.motion = metaWas;
        nodes.forEach(function (n) { delete S.story.nodes[n.id]; });
        S.state = saved.state; S.save = saved.save; S.audio.play = saved.play;
      }
    };
  }
  /* The engine, a scene and a cast on the manual clock, no story node: for running a clip on its own. */
  function withStage(scene, cast, fn, o) {
    return withEngine([], async function (played) {
      E.setScene(scene, { trans: 'cut', force: true });
      E.setCast(cast, false, { ctx: 'instant', ms: 0 });
      await A.clock.advance(300);
      await fn(played);
    }, o);
  }
  var CAST = { geeza: 'neutral', pike: 'happy', plonka: 'bliss|glass' };
  function node(id, lines, extra) { return Object.assign({ id: P + id, scene: 'table', cast: CAST, lines: lines }, extra || {}); }

  if (!REAL) {
    T.describe('clips (skipped: needs a real DOM)', function () {
      T.it('skipped - run tests/index.html in a browser', function () { T.assert(true); });
      T.it('S.fx, S.clips, S.table and the steps exist', function () {
        ['burst', 'arcs', 'arc', 'particles', 'trail', 'drip', 'steam', 'spit', 'tears', 'sparkle', 'stink', 'question', 'exclaim', 'bind', 'px'].forEach(function (k) { T.assert(typeof S.fx[k] === 'function', 'S.fx.' + k); });
        ['moped', 'xmasFlip', 'ebikeIn', 'ebikeOut', 'duck', 'ramsay', 'monsterRitual', 'fruitShoots'].forEach(function (k) { T.assert(S.clips.registry[k], 'clip ' + k); });
        ['fx', 'clip', 'table'].forEach(function (k) { T.assert(A.steps.registry[k], 'step ' + k); });
        T.assert(typeof S.events.moped === 'function' && typeof S.events.xmasFlip === 'function');
        T.assert(typeof R.actor === 'function');
      });
    });
    return;
  }

  /* ------------------------------------------------------------------ S.fx */
  T.describe('S.fx: emitters', function () {
    T.it('every emitter respects the 16-node cap and leaves nothing behind', withStage('table', CAST, async function () {
      var big = 99;
      S.fx.arcs({ from: 'waiter.crate', to: 'bin.mouth', n: big });
      T.assert(fxN() <= 16, 'arcs spawned ' + fxN());
      ['glass', 'sachet', 'bauble', 'needle', 'star', 'sparkle', 'crumb'].forEach(function (k) {
        var before = fxN();
        S.fx.particles({ at: 'bin', kind: k, n: big });
        T.assert(fxN() - before <= 16, k + ' spawned ' + (fxN() - before));
      });
      var b = fxN();
      S.fx.steam({ at: 'plonka.handR', n: big }); T.assert(fxN() - b <= 6, 'steam');
      b = fxN(); S.fx.spit({ at: 'geeza.mouth', n: big }); T.assert(fxN() - b <= 10, 'spit');
      b = fxN(); S.fx.tears({ at: 'pike.face', n: big }); T.assert(fxN() - b <= 16, 'tears');
      S.fx.burst({ at: 'bin', text: 'X' }); S.fx.drip({ at: 'plonka.handR' }); S.fx.stink({ at: 'pike.head' }); S.fx.question({ at: 'pike.head' }); S.fx.exclaim({ at: 'geeza.head' });
      T.assert(fxN() > 0);
      await A.clock.advance(6000);
      nothingLeft0();
    }));
    T.it('the CRASH! burst stays inside the stage and is smaller and tucked up-left of the bin on a portrait phone', withStage('table', CAST, async function () {
      var real = S.stage.size, sc = A.scope('burst-test');
      try {
        S.stage.size = function () { return { w: 390, h: 420 }; };
        S.fx.burst({ at: { sx: 360, sy: 380 }, scope: sc });
        var b = document.querySelector('#fx .burst'), w = parseFloat(b.style.width), l = parseFloat(b.style.left), t = parseFloat(b.style.top);
        T.assert(w <= 390 * 0.31, 'portrait width ' + w);
        T.assert(l - w / 2 >= 0 && l + w / 2 <= 390, 'inside the stage horizontally');
        T.assert(t < 380 - 30 && t >= 60, 'higher than the target (' + t + ')');
        T.assert(l < 360, 'tucked left of the target (' + l + ')');
        sc.cancel();
        S.stage.size = function () { return { w: 900, h: 500 }; };
        var sc2 = A.scope('burst-test2');
        S.fx.burst({ at: { sx: 800, sy: 380 }, scope: sc2 });
        var b2 = document.querySelector('#fx .burst');
        T.assert(parseFloat(b2.style.width) > 250, 'wide stages keep the large burst');
        sc2.cancel();
      } finally { S.stage.size = real; }
    }));
    function nothingLeft0() { T.equal(fxN(), 0, '#fx empty after the emitters finished'); }

    T.it('the same seed gives the same arcs; a different seed does not', withStage('table', CAST, async function () {
      A.seed('same'); S.fx.arcs({ from: 'waiter.crate', to: 'bin.mouth', n: 6 }); var a = JSON.stringify(S.fx.last.arcs);
      A.seed('same'); S.fx.arcs({ from: 'waiter.crate', to: 'bin.mouth', n: 6 }); var b = JSON.stringify(S.fx.last.arcs);
      A.seed('other'); S.fx.arcs({ from: 'waiter.crate', to: 'bin.mouth', n: 6 }); var c = JSON.stringify(S.fx.last.arcs);
      T.equal(a, b); T.assert(a !== c);
    }));

    T.it('arcs: the impact promise resolves at the first landing; the last bottle can be slow', withStage('table', CAST, async function () {
      var h = S.fx.arcs({ from: 'waiter.crate', to: 'bin.mouth', n: 3, stagger: 75, ms: 500, slowLast: true }), hit = false;
      h.impact.then(function () { hit = true; });
      await A.clock.advance(300); await tick(); T.assert(!hit, 'not yet');
      await A.clock.advance(300); await tick(); T.assert(hit, 'landed at 500 ms');
      T.assert(h.plan[2].ms > h.plan[0].ms * 2, 'slow-mo last: ' + JSON.stringify(h.plan.map(function (p) { return p.ms; })));
      T.assert(!h.done, 'the slow one is still flying');
      await A.clock.advance(2000);
      T.assert(h.done); nothingLeft0();
    }));

    T.it('reduced motion: arcs become one fade at the target, particles are few and do not fly', withStage('table', CAST, async function () {
      A.motion = 'reduced';
      S.fx.arcs({ from: 'waiter.crate', to: 'bin.mouth', n: 6 });
      T.equal(fxN(), 1, 'one fading bottle');
      S.fx.particles({ at: 'bin', kind: 'glass', n: 14 });
      T.assert(fxN() <= 5, 'few particles: ' + fxN());
      await A.clock.advance(1500);
      nothingLeft0();
    }));

    T.it('emitters adopted into a scope vanish when it is cancelled', withStage('table', CAST, async function () {
      var sc = A.scope('t');
      S.fx.arcs({ from: 'waiter.crate', to: 'bin.mouth', n: 6, scope: sc }); S.fx.particles({ at: 'bin', kind: 'glass', scope: sc }); S.fx.burst({ at: 'bin', scope: sc });
      T.assert(fxN() > 6);
      sc.cancel();
      T.equal(fxN(), 0);
    }));

    T.it('the fx step runs an emitter by kind; a particle kind works as a shorthand; trail clones carry no ids', withStage('table', CAST, async function () {
      var h = A.steps.run({ do: 'fx', kind: 'burst', at: 'bin', text: 'POP' }, { scope: E.scope('t') });
      T.assert(h && fxN() === 1);
      A.steps.run({ do: 'fx', kind: 'glass', at: 'bin' }, { scope: E.scope('t') });
      T.assert(fxN() > 1);
      T.deepEqual(A.steps.validate({ id: 'x', anim: [{ do: 'fx', kind: 'burst' }, { do: 'fx', kind: 'nope' }, { do: 'table', item: 'zzz' }, { do: 'clip', name: 'nope' }] }).length, 3);
      var rig = R.get('pike'), tr = S.fx.trail(rig.svg, { n: 3, keyframes: [{ transform: 'translate(0,0)' }, { transform: 'translate(40px,0)' }], ms: 400 });
      T.equal(tr.ghosts.length, 3);
      tr.ghosts.forEach(function (g) { T.assert(!/\sid="/.test(g.innerHTML), 'no ids'); });
      tr.clear();
      T.equal(tr.ghosts.length, 0);
    }));
  });

  /* ------------------------------------------------------------------ waiter actor */
  T.describe('the waiter as a rig actor', function () {
    T.it('lives in #fx-back, shuffles in, hefts the crate, smiles, leaves; the saved stage is untouched', withStage('table', CAST, async function () {
      var w = R.actor('waiter');
      T.assert(w && R.get('waiter') === w, 'registered');
      T.equal(backN(), 1);
      T.assert(document.getElementById('fx-back').firstChild.classList.contains('actor'));
      var h = R.enter('waiter', { from: 'right', style: 'shuffle', ms: 900, bg: false });
      await A.clock.advance(450);
      T.assert(w.walk && w.walk.style === 'shuffle', 'a shuffle walk is running');
      await A.clock.advance(600);
      T.assert(h.done);
      T.deepEqual(S.state.stage.pos, {}, 'actors never touch the saved positions');
      var crate = w.part('propFront'), before = w.parts.mouthShape.getAttribute('d');
      var g = R.gesture('heave', 'waiter', { dir: 1 });
      await A.clock.advance(300);
      T.assert(/rotate/.test(crate.getAttribute('transform') || ''), 'the crate tips');
      await A.clock.advance(600);
      T.assert(g.done && !crate.getAttribute('transform'), 'the crate is back');
      w.expr('happy', { ms: 0 });
      T.assert(w.parts.mouthShape.getAttribute('d') !== before, 'the mouth morphs (smile)');
      var node = w.parts.mouthShape;
      w.expr('grim', { ms: 120 }); await A.clock.advance(200);
      T.assert(w.parts.mouthShape === node, 'same node: morphed, not re-rendered');
      var a = R.anchor('waiter', 'crate');
      T.assert(a && a.x > 400, 'the crate anchor is on the right of the stage: ' + JSON.stringify(a));
      R.exit('waiter', { to: 'right', style: 'shuffle', ms: 600, bg: true });
      await A.clock.advance(1200);
      T.equal(R.get('waiter'), null); T.equal(backN(), 0);
    }));

    T.it('clear() removes the actor and its node', withStage('table', CAST, async function () {
      R.actor('waiter');
      T.equal(backN(), 1);
      R.clear('waiter');
      T.equal(backN(), 0);
      T.equal(R.get('waiter'), null);
    }));
  });

  /* ------------------------------------------------------------------ MOPED */
  T.describe('clip: MOPED', function () {
    var N = [node('moped', [{ event: 'moped' }, { t: 'after' }]),
      node('finale', [{ event: 'moped', finale: true, look: 'Final look.' }, { t: 'after' }])];

    async function toLine(ms) { await A.clock.advance(ms || 9500); await tick(); }

    T.it('plays in full: the same flags and stat effects, the same final expressions, six bottles', withEngine(N, async function (played) {
      E.go(P + 'moped'); await tick();
      await toLine();
      T.assert(/waiter shuffles off/.test(text()), 'the look line: ' + text());
      T.equal(S.state.stats.moped, 0, 'the stat effect comes after the look line');
      T.deepEqual(S.fx.last.log.slice(-3).map(function (p) { return p.length; }), [6, 1, 1], 'six bottles, then the two slow drops');
      T.equal(played.filter(function (n) { return n === 'crash'; }).length, 1, 'crash once');
      T.equal(S.stage.state().light, 'dim');
      E.tap(); await tick(); await A.clock.advance(120);
      T.equal(S.state.stats.moped, 1, 'moped +1 before the big line is typed');
      T.assert(!('finalMoped' in S.state.flags), 'no finale flag in a normal MOPED');
      T.equal(S.stage.state().light, 'spot:geeza');
      await A.clock.advance(1500); E.tap(); await tick();
      T.equal(text(), 'a', 'then the node carries on');
      var c = E.getCast();
      T.equal(c.geeza.split('|')[0], 'deadpan'); T.equal(c.pike.split('|')[0], 'annoyed'); T.equal(c.plonka.split('|')[0], 'annoyed');
      T.equal(S.stage.state().light, 'normal');
      T.equal(S.state.stats.moped, 1, 'and still just one');
    }));

    T.it('the finale: nine bottles, the same four options, finalMoped set by the choice, the chosen line is the big one', withEngine(N, async function () {
      E.go(P + 'finale'); await tick();
      await toLine();
      T.deepEqual(S.fx.last.log.slice(-3).map(function (p) { return p.length; }), [9, 1, 1], 'nine bottles, then the two slow drops');
      T.assert(S.fx.last.log.slice(-3)[0][8].slow, 'the last one in slow motion');
      T.assert(/Final look\./.test(text()), 'custom look text: ' + text());
      E.tap(); await tick(); await A.clock.advance(100);
      var btns = document.getElementById('choices').querySelectorAll('button');
      T.equal(btns.length, 4, 'four options');
      T.assert(/MOPED\.\.\.\.\.\.\.\.\.\.\.\.\./.test(btns[2].textContent), btns[2].textContent);
      T.equal(S.state.stats.moped, 0, 'no stat effect before the choice');
      btns[2].click(); await tick(); await A.clock.advance(50);
      T.equal(S.state.flags.finalMoped, 2);
      T.equal(S.state.stats.moped, 1);
      await A.clock.advance(1500);
      T.equal(text(), 'MOPED.............');
    }));

    T.it('skip at every label lands on a consistent state', withEngine(N, async function (played) {
      var labels = ['enter', 'throw', 'impact', 'drops', 'look', 'line'];
      for (var i = 0; i < labels.length; i++) {
        played.length = 0;
        E.stop(); S.state = fresh(); A.clock.manual(true);
        E.setScene('table', { trans: 'cut', force: true }); E.setCast(CAST, false, { ctx: 'instant', ms: 0 });
        var run = S.clips.run('moped', {}, { scope: E.scope('t') });
        await A.clock.advance(100 + i * 200);
        await run.skipTo(labels[i]); await tick(); await A.clock.advance(20); await tick();
        var past = i >= 2;
        T.equal(played.filter(function (n) { return n === 'crash'; }).length, past ? 1 : 0, labels[i] + ': crash count');
        T.assert(run.ctx.reached(labels[i]), labels[i] + ' reached');
        T.equal(S.stage.state().light, 'dim', labels[i] + ': dim');
        if (i === 4) T.equal(E.getCast().pike.split('|')[0], 'lookL', 'look: pike is doing the look');
        if (i === 5) T.assert(text().length > 0 && 'The waiter shuffles off.'.indexOf(text()) === 0, 'line: ' + text());
        run.cancel();
        E.stop();
        nothingLeft();
      }
    }));

    T.it('frantic tapping never shortens it: every bottle, the crash and the look land at the same moment as with no taps', withEngine(N, async function (played) {
      async function watch(mash, id) {
        played.length = 0;
        E.stop(); S.state = fresh(); A.clock.manual(true);
        var seen = { crash: null, line: null, clinks: 0 };
        E.go(P + id); await tick();
        for (var t = 50; t <= 14000 && seen.line == null; t += 50) {
          if (mash) { E.tap(); E.tap(); }
          await A.clock.advance(50); await tick();
          if (seen.crash == null && played.indexOf('crash') >= 0) seen.crash = t;
          if (text()) seen.line = t;
        }
        seen.clinks = played.filter(function (n) { return n === 'clink'; }).length;
        seen.bottles = S.fx.last.log.slice(-3).map(function (p) { return p.length; });
        E.stop(); nothingLeft();
        return seen;
      }
      var ids = ['moped', 'finale'];
      for (var i = 0; i < ids.length; i++) {
        var calm = await watch(false, ids[i]), mashed = await watch(true, ids[i]);
        T.deepEqual(mashed, calm, ids[i] + ': same with and without taps');
        T.assert(calm.crash > 1000 && calm.line > calm.crash + 2000, ids[i] + ': really played: ' + JSON.stringify(calm));
        T.deepEqual(calm.bottles, [i ? 9 : 6, 1, 1], ids[i] + ': bottles');
        T.equal(calm.clinks, 2, ids[i] + ': both slow drops landed');
        console.log('[moped] ' + ids[i] + ' runs ' + calm.line + ' ms before the look line');
      }
    }));

    T.it('stop() at any moment leaves no nodes and no live handles', withEngine(N, async function () {
      var times = [0, 400, 1000, 1600, 2100, 3000, 4500, 5200, 6000, 8500];
      for (var i = 0; i < times.length; i++) {
        E.stop(); S.state = fresh(); A.clock.manual(true);
        E.go(P + 'moped'); await tick();
        await A.clock.advance(times[i]);
        E.stop();
        nothingLeft();
        await A.clock.advance(4000);
        nothingLeft();
        T.equal(S.stage.state().light, 'normal');
      }
    }));

    T.it('leaving the node mid-clip (go) puts the light and camera back', withEngine(N, async function () {
      E.go(P + 'moped'); await tick(); await A.clock.advance(2200);
      T.equal(S.stage.state().light, 'dim');
      S.story.add([{ id: P + 'next', scene: 'table', cast: CAST, lines: [{ t: 'Elsewhere' }] }]);
      E.go(P + 'next'); await tick(); await A.clock.advance(800);
      T.equal(S.stage.state().light, 'normal');
      T.equal(S.stage.state().zoom, 1);
      T.equal(backN(), 0);
      delete S.story.nodes[P + 'next'];
    }));

    function spyStage() {
      var calls = { shake: 0, flash: 0, cam: 0 }, real = { shake: S.stage.shake, flash: S.stage.flash, cam: S.stage.cam };
      S.stage.shake = function () { calls.shake++; return real.shake.apply(this, arguments); };
      S.stage.flash = function () { calls.flash++; return real.flash.apply(this, arguments); };
      S.stage.cam = function (a) { if (a !== 'reset') calls.cam++; return real.cam.apply(this, arguments); };
      return { calls: calls, restore: function () { S.stage.shake = real.shake; S.stage.flash = real.flash; S.stage.cam = real.cam; } };
    }
    function lens(n) { return S.fx.last.log.slice(-n).map(function (p) { return p.length; }); }

    T.it('set-piece policy: Calm Auto / Off play full whatever the OS says, Calm On is gentle, still mode is off', function () {
      var was = S.meta.motion;
      try {
        A.motion = null;
        [['auto', true, 'full'], ['auto', false, 'full'], ['full', true, 'full'], ['reduced', false, 'gentle'], ['reduced', true, 'gentle']].forEach(function (c) {
          S.meta.motion = c[0]; A.debug.forceOSReduced(c[1]);
          T.equal(A.setPieceMotion(), c[2], 'Calm ' + c[0] + ', OS reduced ' + c[1]);
        });
        S.meta.motion = 'auto'; A.debug.forceOSReduced(true);
        T.equal(A.motion, 'reduced', 'the global level still follows the OS under Calm Auto');
        A.motion = 'off'; T.equal(A.setPieceMotion(), 'off');
      } finally { A.motion = null; A.debug.forceOSReduced(null); S.meta.motion = was; }
    });

    T.it('OS reduce-motion on + Calm Auto: MOPED still plays in full (all bottles, shake, flash, camera), then the global level is back', withEngine(N, async function (played) {
      var spy = spyStage();
      try {
        T.equal(A.motion, 'reduced', 'before: the OS setting is on');
        E.go(P + 'moped'); await tick();
        await A.clock.advance(600);
        T.equal(A.motion, 'full', 'set-piece motion while it runs');
        T.equal(R.get('waiter').slot.classList.contains('exit'), false);
        await A.clock.advance(1250);
        T.assert(document.querySelectorAll('#fx .fx-item').length >= 2, 'several bottles in the air: ' + document.querySelectorAll('#fx .fx-item').length);
        await toLine();
        T.assert(/waiter shuffles off/.test(text()), text());
        T.deepEqual(lens(3), [6, 1, 1]);
        T.assert(spy.calls.shake >= 1 && spy.calls.flash >= 1 && spy.calls.cam >= 1, 'shake / flash / camera snap: ' + JSON.stringify(spy.calls));
        T.equal(played.filter(function (n) { return n === 'crash'; }).length, 1);
        E.tap(); await tick(); await A.clock.advance(2000); E.tap(); await tick();
        T.equal(S.state.stats.moped, 1);
        T.equal(text(), 'a');
        E.stop(); nothingLeft();
        T.equal(A.motion, 'reduced', 'after: the OS-reduced global level is back');
        T.assert(!document.documentElement.classList.contains('piece-full'));
      } finally { spy.restore(); }
    }, { motion: null, osReduced: true }));

    T.it('Calm mode On (gentle): all bottles and both drops still fly, but no shake, flash or camera; the look and the lines are the same', withEngine(N, async function (played) {
      var spy = spyStage();
      try {
        E.go(P + 'moped'); await tick();
        await toLine();
        T.assert(/waiter shuffles off/.test(text()), text());
        T.deepEqual(lens(3), [6, 1, 1], 'bottles still arc, one after another');
        T.deepEqual(spy.calls, { shake: 0, flash: 0, cam: 0 }, 'no shake / flash / camera');
        T.equal(S.stage.state().zoom, 1, 'no camera move');
        T.equal(played.filter(function (n) { return n === 'crash'; }).length, 1);
        E.tap(); await tick(); await A.clock.advance(2000); E.tap(); await tick();
        T.equal(S.state.stats.moped, 1);
        T.equal(text(), 'a');
      } finally { spy.restore(); }
    }, { motion: 'reduced' }));

    T.it('the CRASH! burst appears at the impact, small, above the waiter\'s head, inside the stage and clear of the cast', withEngine(N, async function () {
      E.setScene('table', { trans: 'cut', force: true }); E.setCast(CAST, false, { ctx: 'instant', ms: 0 });
      var run = S.clips.run('moped', {}, { scope: E.scope('t') }), b = null, seenBefore = false;
      for (var i = 0; i < 90 && !b; i++) {
        await A.clock.advance(50);
        b = document.querySelector('#fx .burst, #fx-back .burst');
        if (b && !run.ctx.reached('impact')) seenBefore = true;
      }
      T.assert(b, 'a burst appeared'); T.assert(!seenBefore, 'not before the impact'); T.assert(run.ctx.reached('throw'), 'after the throw began');
      T.assert(/CRASH!/.test(b.textContent));
      var z = S.stage.size(), w = parseFloat(b.style.width), h = w * 0.6, cx = parseFloat(b.style.left), cy = parseFloat(b.style.top);
      var head = S.stage.toPx(R.anchor('waiter', 'head'));
      T.assert(w <= z.w * 0.3, 'smaller than before: ' + w);
      T.assert(cx - w / 2 >= 0 && cx + w / 2 <= z.w && cy - h / 2 >= 0 && cy + h / 2 <= z.h, 'inside the stage');
      T.assert(cy + h / 2 <= head.y - 4, 'over the head: bottom ' + (cy + h / 2) + ' vs head ' + head.y);
      T.assert(Math.abs(cx - head.x) <= w, 'over the waiter: ' + cx + ' vs ' + head.x);
      ['geeza', 'pike', 'plonka'].forEach(function (n) {
        var r = S.stage.rectOf(R.get(n).svg);
        var hit = !(cx + w / 2 <= r.left || cx - w / 2 >= r.left + r.width || cy + h / 2 <= r.top || cy - h / 2 >= r.top + r.height);
        T.assert(!hit, 'the burst covers ' + n);
      });
      run.cancel(); E.stop();
    }));

    T.it('after the throw and the crash the waiter drops two more bottles, slowly, one by one, before the look; skippable', withEngine(N, async function (played) {
      E.setScene('table', { trans: 'cut', force: true }); E.setCast(CAST, false, { ctx: 'instant', ms: 0 });
      var run = S.clips.run('moped', {}, { scope: E.scope('t') });
      var clinks = function () { return played.filter(function (n) { return n === 'clink'; }).length; };
      await A.clock.advance(1500);
      T.assert(!run.ctx.reached('drops'), 'the throw comes first');
      while (!run.ctx.reached('drops')) await A.clock.advance(50);
      await tick();
      T.deepEqual(lens(2), [6, 1], 'the first drop starts after the 6-bottle throw');
      T.equal(run.ctx.drops.length, 1, 'bottle 1');
      var ms = run.ctx.drops[0].plan[0].ms;
      T.assert(ms >= 600 && ms <= 800, 'slow fall: ' + ms);
      await A.clock.advance(ms - 300); T.assert(!run.ctx.drops[0].done && clinks() === 0, 'still falling');
      await A.clock.advance(400); await tick(); T.assert(run.ctx.drops[0].done && clinks() === 1, 'landed with a clink');
      await A.clock.advance(250); T.equal(run.ctx.drops.length, 1, 'a pause before the next one');
      await A.clock.advance(400); await tick();
      T.equal(run.ctx.drops.length, 2, 'bottle 2'); T.assert(run.ctx.drops[0].done, 'one at a time');
      T.assert(!run.ctx.reached('look'), 'the look has not started');
      await A.clock.advance(900); await tick();
      T.equal(clinks(), 2); T.assert(run.ctx.drops[1].done);
      await A.clock.advance(1500); await tick();
      T.assert(run.ctx.reached('look'), 'then the look');
      run.cancel(); E.stop(); nothingLeft();
      // a tap-skip lands at the end state with both drops done and no drop sound
      S.state = fresh(); A.clock.manual(true); played.length = 0;
      E.setScene('table', { trans: 'cut', force: true }); E.setCast(CAST, false, { ctx: 'instant', ms: 0 });
      var run2 = S.clips.run('moped', {}, { scope: E.scope('t') });
      await A.clock.advance(300); await run2.skipTo('look'); await tick();
      T.assert(run2.ctx.reached('drops') && run2.ctx.drops.length === 2 && run2.ctx.drops.every(function (d) { return d.done; }), 'skip finished both drops');
      T.equal(clinks(), 0, 'skipped sounds are dropped');
      run2.cancel(); E.stop(); nothingLeft();
    }));

    T.it('the finale also drops the two slow bottles after the nine', withEngine(N, async function () {
      E.setScene('table', { trans: 'cut', force: true }); E.setCast(CAST, false, { ctx: 'instant', ms: 0 });
      var run = S.clips.run('moped', { finale: true, look: 'Final look.' }, { scope: E.scope('t') });
      await A.clock.advance(300); await run.skipTo('look'); await tick();
      T.deepEqual(lens(3), [9, 1, 1]);
      T.equal(run.ctx.drops.length, 2);
      run.cancel(); E.stop(); nothingLeft();
    }));
  });

  /* ------------------------------------------------------------------ xmasFlip */
  T.describe('clip: xmasFlip', function () {
    var N = [node('flip', [{ event: 'xmasFlip' }, { t: 'aftermath' }], { scene: 'xmas', cast: { geeza: 'deadpan', pike: 'nervous', plonka: 'smug' } })];

    T.it('runs up, flips, hits the tree and ends in xmasCrash without Plonka', withEngine(N, async function (played) {
      E.go(P + 'flip'); await tick();
      await A.clock.advance(300);
      T.assert(R.get('plonka'), 'Plonka is on stage');
      await A.clock.advance(1500);                          // mid-flip
      var legs = R.get('plonka') && R.get('plonka').part('legL');
      T.assert(legs && /rotate/.test(legs.getAttribute('transform') || ''), 'legs tucked in flight');
      T.assert(document.querySelectorAll('#fx .ghost').length === 3, 'motion trail');
      await A.clock.advance(3000);
      T.equal(S.stage.scene(), 'xmasCrash');
      T.assert(!E.getCast().plonka && !R.get('plonka'), 'Plonka removed');
      T.equal(played.filter(function (n) { return n === 'crash'; }).length, 1);
      T.equal(played.filter(function (n) { return n === 'thud'; }).length >= 1, true);
      T.equal(E.getCast().geeza.split('|')[0], 'shocked');
      await tick();
      T.equal(text(), 'aftermath');
    }));

    T.it('the cast is committed first: Plonka is already gone from the cast at the impact', withEngine(N, async function () {
      E.go(P + 'flip'); await tick();
      await A.clock.advance(2600);
      T.assert(S.stage.scene() === 'xmas', 'still the tree scene during the hold');
      T.assert(!E.getCast().plonka, 'cast committed at impact');
      T.assert(document.querySelectorAll('#fx .debris').length > 0, 'debris in the air');
    }));

    T.it('a tap skips the whole thing; crash and thud still sound once; the end state is the same', withEngine(N, async function (played) {
      E.go(P + 'flip'); await tick(); await A.clock.advance(200);
      E.tap(); await tick(); await tick(); await A.clock.advance(100); await tick();
      T.equal(S.stage.scene(), 'xmasCrash');
      T.assert(!E.getCast().plonka);
      T.deepEqual(played.filter(function (n) { return n === 'crash'; }), ['crash']);
      T.deepEqual(played.filter(function (n) { return n === 'thud'; }).length >= 1, true);
      T.equal(played.filter(function (n) { return n === 'whoosh'; }).length, 0, 'the whoosh was dropped by the skip');
      E.stop();
      nothingLeft();
    }));

    T.it('stop() at any moment is clean', withEngine(N, async function () {
      var times = [0, 200, 700, 1200, 1900, 2600, 3200];
      for (var i = 0; i < times.length; i++) {
        E.stop(); S.state = fresh(); A.clock.manual(true);
        E.go(P + 'flip'); await tick();
        await A.clock.advance(times[i]);
        E.stop();
        nothingLeft();
      }
    }));

    var XCAST = { geeza: 'deadpan', pike: 'nervous', plonka: 'smug' };

    T.it('Plonka spins into the tree first; the CRUNCH! burst only appears at the impact, after the spin (OS reduce-motion on, Calm Auto)', withEngine([], async function () {
      E.setScene('xmas', { trans: 'cut', force: true }); E.setCast(XCAST, false, { ctx: 'instant', ms: 0 }); await A.clock.advance(300);
      T.equal(A.motion, 'reduced');
      var run = S.clips.run('xmasFlip', {}, { scope: E.scope('t') }), burstAt = -1, spin = 0, tuck = 0, ghosts = 0, impactAt = -1, early = false;
      for (var t = 0; t < 6000 && burstAt < 0; t += 50) {
        await A.clock.advance(50);
        var r = R.get('plonka'), legs = r && r.part('legL'), imp = run.ctx.reached('impact');
        if (imp && impactAt < 0) impactAt = t;
        if (document.querySelector('.burst')) { burstAt = t; if (!imp) early = true; }
        if (!imp && run.ctx.reached('flip')) {
          spin++;
          if (legs && /rotate/.test(legs.getAttribute('transform') || '')) tuck++;
          ghosts = Math.max(ghosts, document.querySelectorAll('#fx .ghost').length);
        }
      }
      T.assert(spin >= 10, 'a visible spin: ' + spin + ' frames');
      T.assert(tuck > 5, 'legs tucked during the spin');
      T.equal(ghosts, 3, 'motion trail');
      T.assert(!early && burstAt >= 0 && impactAt >= 0, 'CRUNCH! only at the impact, never during the spin');
      T.assert(/CRUNCH!/.test(document.querySelector('.burst').textContent));
      run.cancel(); E.stop();
    }, { motion: null, osReduced: true }));

    T.it('flip, OS reduce-motion on + Calm Auto: shake and flash happen at the impact, same end state', withEngine(N, async function () {
      var calls = { shake: 0, flash: 0 }, rs = S.stage.shake, rf = S.stage.flash;
      S.stage.shake = function () { calls.shake++; return rs.apply(this, arguments); };
      S.stage.flash = function () { calls.flash++; return rf.apply(this, arguments); };
      try {
        E.go(P + 'flip'); await tick(); await A.clock.advance(4500);
        T.assert(calls.shake >= 1 && calls.flash >= 1, JSON.stringify(calls));
        T.equal(S.stage.scene(), 'xmasCrash'); T.assert(!E.getCast().plonka);
        await tick(); T.equal(text(), 'aftermath');
        E.stop();
        T.equal(A.motion, 'reduced', 'the global level is back');
      } finally { S.stage.shake = rs; S.stage.flash = rf; }
    }, { motion: null, osReduced: true }));

    T.it('Calm mode On (gentle): the run-up and the spin still happen, no trail / zoom / flash / shake, the same end state', withEngine(N, async function () {
      var calls = { shake: 0, flash: 0, cam: 0 }, rs = S.stage.shake, rf = S.stage.flash, rc = S.stage.cam;
      S.stage.shake = function () { calls.shake++; return rs.apply(this, arguments); };
      S.stage.flash = function () { calls.flash++; return rf.apply(this, arguments); };
      S.stage.cam = function (a) { if (a !== 'reset') calls.cam++; return rc.apply(this, arguments); };
      try {
        E.go(P + 'flip'); await tick();
        await A.clock.advance(1800);
        var legs = R.get('plonka') && R.get('plonka').part('legL');
        T.assert(legs && /rotate/.test(legs.getAttribute('transform') || ''), 'Plonka still flips');
        T.equal(document.querySelectorAll('#fx .ghost').length, 0, 'no trail');
        await A.clock.advance(2800);
        T.deepEqual(calls, { shake: 0, flash: 0, cam: 0 });
        T.equal(S.stage.scene(), 'xmasCrash');
        T.assert(!E.getCast().plonka);
        await tick(); T.equal(text(), 'aftermath');
      } finally { S.stage.shake = rs; S.stage.flash = rf; S.stage.cam = rc; }
    }, { motion: 'reduced' }));
  });

  /* ------------------------------------------------------------------ c1_start intro bursts */
  T.describe('story: c1_start intro bursts', function () {
    T.it('MORNING, GEEZA! first, then (after it has gone and a 1 s pause) HELLO, never together, never WOOF', withEngine([], async function () {
      S.state.flags.name = 'Alex';
      E.go('c1_start'); await tick();
      var seen = {}, together = false, t = 0;
      for (var i = 0; i < 300; i++) {
        await A.clock.advance(50); t += 50;
        if (!document.getElementById('card').hidden && i % 12 === 11) E.tap();
        var bs = Array.prototype.map.call(document.querySelectorAll('#fx .burst'), function (b) { return b.textContent; });
        bs.forEach(function (x) { if (!(x in seen)) seen[x] = t; });
        if (bs.length > 1) together = true;
        if ('HELLO' in seen && t > seen.HELLO + 1500) break;
      }
      T.assert(/9:02/.test(text()), 'the line is up: ' + text());
      T.assert('MORNING, GEEZA!' in seen && 'HELLO' in seen, JSON.stringify(seen));
      T.assert(!('WOOF' in seen), 'WOOF is gone');
      T.assert(!together, 'never two bursts at once');
      T.assert(seen.HELLO - seen['MORNING, GEEZA!'] >= 1300 + 1000 - 60, 'HELLO comes 1 s after the first has finished: ' + (seen.HELLO - seen['MORNING, GEEZA!']));
      E.stop();
    }));
  });

  /* ------------------------------------------------------------------ set-pieces */
  T.describe('set-pieces: e-bike, duck, ramsay, monster, table items, flying props', function () {
    T.it('e-bike ride-in: wheels spin, legs stay still, the bolt pulses, the bell rings once on arrival', withStage('outside', {}, async function (played) {
      var run = S.clips.run('ebikeIn', {}, { scope: E.scope('t') });
      await A.clock.advance(700);
      var r = R.get('plonka');
      T.assert(r && r.walk && r.walk.style === 'ride');
      T.assert(/rotate\(/.test(r.part('wheelF').getAttribute('transform')), 'front wheel turning');
      T.assert(/rotate\(/.test(r.part('wheelB').getAttribute('transform')), 'back wheel turning');
      T.assert(/scale\(/.test(r.part('battery').getAttribute('transform')), 'battery pulse');
      T.assert(!r.part('legL').getAttribute('transform'), 'legs still');
      T.equal(played.indexOf('bell'), -1, 'no bell yet');
      await A.clock.advance(1500);
      T.assert(run.done);
      T.deepEqual(played.filter(function (n) { return n === 'bell'; }), ['bell']);
      T.assert(!r.part('wheelF').getAttribute('transform'), 'wheels reset at rest');
      T.equal(r.dx, 0);
    }));

    T.it('e-bike ride-out: slow ride, bell at the start, Plonka removed', withStage('outside', { plonka: 'smug|ebike' }, async function (played) {
      var run = S.clips.run('ebikeOut', {}, { scope: E.scope('t') });
      await A.clock.advance(100);
      T.deepEqual(played.filter(function (n) { return n === 'bell'; }), ['bell']);
      T.assert(!E.getCast().plonka);
      await A.clock.advance(1500);
      T.assert(!run.done && R.get('plonka'), 'still riding at 1.6 s (2.6 s ride)');
      await A.clock.advance(1500);
      T.assert(run.done && !R.get('plonka'));
    }));

    T.it('duck: tongs pop, Pike waddles to the buffet and back, the beak snaps with quacks', withStage('hotel', { geeza: 'laugh', pike: 'happy', plonka: 'smug' }, async function (played) {
      var run = S.clips.run('duck', {}, { scope: E.scope('t') });
      await A.clock.advance(500);
      var r = R.get('pike');
      T.equal(E.getCast().pike, 'happy|tongs');
      T.assert(r.walk && r.walk.style === 'waddle', 'waddling');
      T.assert(/rotate/.test(r.part('tongsTop').getAttribute('transform') || ''), 'the beak is snapping');
      T.equal(S.state.stage.pos.pike, 'buffet', 'committed position');
      await A.clock.advance(3000);
      T.assert(run.done);
      T.assert(played.filter(function (n) { return n === 'quack'; }).length >= 3, 'quacks: ' + played.join());
      T.equal(S.state.stage.pos.pike, undefined, 'back home');
      T.equal(r.dx, 0);
    }));

    T.it('ramsay: toast at Plonka\'s ears, spit, snap on his head, the toast falls, Geeza walks back', withStage('table', CAST, async function () {
      var run = S.clips.run('ramsay', {}, { scope: E.scope('t') });
      await A.clock.advance(900);
      T.assert(fxN() > 0, 'spit');
      await A.clock.advance(1100);
      T.equal(document.querySelectorAll('#fx .fx-item').length, 2, 'two slices of toast');
      await A.clock.advance(2500);
      T.assert(run.done);
      T.equal(document.querySelectorAll('#fx .fx-item').length, 0, 'the toast fell');
      T.equal(E.getCast().plonka.split('|')[0], 'smug');
      T.equal(S.stage.state().zoom, 1);
      T.equal(S.state.stage.pos.geeza, undefined);
    }));

    T.it('monster ritual: the glass pops, the ice rattles, vapour, the roll', withStage('table', { geeza: 'neutral', pike: 'happy', plonka: 'smug' }, async function (played) {
      var run = S.clips.run('monsterRitual', {}, { scope: E.scope('t') });
      await A.clock.advance(100);
      T.equal(E.getCast().plonka, 'smug|glass');
      await A.clock.advance(500);
      T.assert(played.indexOf('fizz') >= 0 && played.filter(function (n) { return n === 'clink'; }).length >= 3, played.join());
      await A.clock.advance(5000);
      T.assert(run.done);
      T.equal(E.getCast().plonka, 'bliss|glass');
    }));

    T.it('glass-roll idle: a condensation drip runs down the glass', withStage('table', { geeza: 'neutral', pike: 'happy', plonka: 'bliss|glass' }, async function () {
      var h = R.gesture('i:roll', 'plonka', { idle: true });
      await A.clock.advance(600);
      T.assert(document.querySelectorAll('#fx .fx-spot').length >= 1, 'a drip');
      await A.clock.advance(3000);
      T.assert(h.done);
    }));

    T.it('table items: topple persists in stage.items and survives a scene refresh; rain, fill, pop, remove, slide', withStage('table', CAST, async function () {
      var tf = document.getElementById('table-front'), brown = function () { return tf.querySelector('[data-item="brown"]'); };
      T.assert(tf.querySelector('[data-item="monster"]') && tf.querySelector('[data-item="mugL"]') && tf.querySelector('[data-item="tableNo"]'), 'data-item groups');
      T.assert(!brown().getAttribute('transform'), 'upright to begin with');
      var sc = E.scope('t');
      A.steps.run({ do: 'table', item: 'brown', how: 'topple' }, { scope: sc });
      T.equal(S.state.stage.items.brown, 'toppled', 'committed first');
      await A.clock.advance(200);
      T.assert(/rotate\(/.test(brown().getAttribute('transform')), 'falling');
      await A.clock.advance(1000);
      T.equal(brown().getAttribute('transform'), 'rotate(90 300 62)');
      T.equal(tf.querySelector('[data-item="puddle"]').getAttribute('transform'), 'translate(326 80) scale(1 1)', 'puddle grown');
      E.refreshScene(); await A.clock.advance(300);
      T.equal(tf.querySelector('[data-item="brown"]').getAttribute('transform'), 'rotate(90 300 62)', 'the table keeps its state after a scene refresh');
      A.steps.run({ do: 'table', item: 'mugL', how: 'fill' }, { scope: sc });
      A.steps.run({ do: 'table', item: 'plate', how: 'slide' }, { scope: sc });
      A.steps.run({ do: 'table', item: 'ice', how: 'remove' }, { scope: sc });
      A.steps.run({ do: 'table', item: 'rain' }, { scope: sc });
      await A.clock.advance(2000);
      T.equal(tf.querySelector('[data-item="mugL"] [data-part="fill"]').getAttribute('opacity'), '1');
      T.equal(tf.querySelector('[data-item="plate"]').getAttribute('transform'), 'translate(36 0)');
      T.equal(tf.querySelector('[data-item="ice"]').getAttribute('display'), 'none');
      T.equal(tf.querySelector('[data-item="shoot11"]').getAttribute('opacity'), '1', 'twelve Fruit Shoots');
      A.steps.run({ do: 'table', item: 'ice', how: 'pop' }, { scope: sc });
      await A.clock.advance(500);
      T.assert(!tf.querySelector('[data-item="ice"]').getAttribute('display'), 'back');
      T.deepEqual(S.state.stage.items, { brown: 'toppled', mugL: 'full', plate: 'slid', rain: 'on' });
    }));

    T.it('table items: a skip lands on the final state', withStage('table', CAST, async function () {
      var sc = E.scope('t'), tf = document.getElementById('table-front');
      A.steps.run({ do: 'table', item: 'brown', how: 'topple' }, { scope: sc });
      A.steps.run({ do: 'table', item: 'rain' }, { scope: sc });
      sc.skip();
      T.equal(tf.querySelector('[data-item="brown"]').getAttribute('transform'), 'rotate(90 300 62)');
      T.equal(tf.querySelector('[data-item="shoot0"]').getAttribute('opacity'), '1');
    }));

    T.it('prop pass:geeza moves the menu to Geeza; drop and throw fly, clink / thud on landing', withStage('table', { geeza: 'neutral', pike: 'happy', plonka: 'smug|menu' }, async function (played) {
      E.setProp('plonka', '', 'pass:geeza');
      T.assert(fxN() > 0, 'the menu is in the air');
      await A.clock.advance(150);
      T.assert(!E.getCast().geeza.split('|')[1], 'not there yet');
      await A.clock.advance(500);
      T.equal(E.getCast().geeza, 'neutral|menu', 'Geeza has the menu');
      T.equal(E.getCast().plonka, 'smug');
      T.assert(R.get('geeza').prop === 'menu' && !R.get('plonka').prop);
      await A.clock.advance(900);
      T.equal(fxN(), 0, 'the flying copy is gone');
      E.setProp('geeza', '', 'drop');
      await A.clock.advance(700);
      T.assert(played.indexOf('thud') >= 0 || played.indexOf('clink') >= 0, 'landing sound: ' + played.join());
      await A.clock.advance(1200);
      T.equal(fxN(), 0);
      E.stop();
      nothingLeft();
    }));

    T.it('clip step and event adapters', withEngine([node('step', [{ anim: { do: 'clip', name: 'fruitShoots' }, t: 'rain!' }])], async function () {
      E.go(P + 'step'); await tick();
      await A.clock.advance(1800);
      T.equal(S.state.stage.items.rain, 'on');
      T.equal(text(), 'rain!');
      T.assert(S.events.moped && S.events.xmasFlip);
    }));
  });
})(window.Spooms, window.T);
