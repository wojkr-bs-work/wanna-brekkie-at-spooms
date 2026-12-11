/* S.anim.steps: shorthand, `when` split, legacy shape, unknown steps, sfx skip rule, cues, groups, validator. */
(function (S, T) {
  'use strict';
  var A = S.anim, ST = S.anim.steps;

  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }
  function manual(fn) {
    return async function () {
      var realPlay = S.audio.play, played = [];
      S.audio.play = function (n) { played.push(n); };
      A.clock.manual(true);
      try { await fn(played); }
      finally {
        S.audio.play = realPlay;
        A.debug.simulateHidden(false);
        A.clock.manual(false);
        A.motion = null;
      }
    };
  }

  T.describe('steps: shorthand and normalisation', function () {
    T.it('parses wait / sfx / who:gesture / cam / bare names', function () {
      T.deepEqual(ST.parse('wait:300'), { do: 'wait', ms: 300 });
      T.deepEqual(ST.parse('sfx:crash'), { do: 'sfx', sfx: 'crash' });
      T.deepEqual(ST.parse('pike:laugh'), { do: 'laugh', who: 'pike' });
      T.deepEqual(ST.parse('cam:shake'), { do: 'cam', cmd: 'shake' });
      T.deepEqual(ST.parse('shake'), { do: 'shake' });
    });
    T.it('normalises groups and the legacy shape', function () {
      T.equal(ST.normalize({ par: ['wait:1'] }).do, 'par');
      T.equal(ST.normalize({ seq: ['wait:1'] }).do, 'seq');
      T.equal(ST.normalize({ stagger: 80, all: ['wait:1'] }).do, 'stagger');
      T.equal(ST.normalize(['wait:1']).do, 'seq');
      T.equal(ST.normalize({ who: 'pike', cls: 'jump', ms: 500 }).do, 'legacy');
      T.equal(ST.normalize(null), null);
    });
  });

  T.describe('steps: plan() lanes and cues', function () {
    T.it('splits by when; cue steps are held back; defaults come from the registry', function () {
      var sc = A.scope('p');
      var p = ST.plan([
        'wait:10',
        { do: 'wait', ms: 10, when: 'before' },
        { do: 'wait', ms: 10, when: 'after' },
        { do: 'wait', ms: 10, when: 'bg' },
        { do: 'wait', ms: 10, cue: 'word' },
        { who: 'pike', cls: 'zzz', ms: 5 }
      ], sc);
      T.equal(p.cues.length, 1);
      T.equal(p.cues[0].cue, 'word');
      T.assert(!p.empty);
      T.assert(p.before() && p.before().label === 'lane:before', 'before lane');
      T.assert(p['with']() && p.after(), 'with / after lanes');
      T.equal(p.bg(), null, 'bg lane is fire-and-forget');
      sc.cancel();
    });
    T.it('an empty / missing anim gives an empty plan whose lanes return null', function () {
      var sc = A.scope('p'), p = ST.plan(undefined, sc);
      T.assert(p.empty && p.before() === null && p['with']() === null && p.after() === null && p.cues.length === 0);
      sc.cancel();
    });
    T.it('lanes run their steps in order', manual(async function () {
      var sc = A.scope('p'), log = [];
      var p = ST.plan([
        { do: 'call', fn: function () { log.push('one'); return A.wait(100, sc); } },
        { do: 'call', fn: function () { log.push('two'); } }
      ], sc);
      p['with']();
      T.deepEqual(log, ['one']);
      await A.clock.advance(100);
      T.deepEqual(log, ['one', 'two']);
      sc.cancel();
    }));
    T.it('cue fire(scale) passes the accelerated scale to the step', manual(async function () {
      var sc = A.scope('p'), seen = [];
      var p = ST.plan([
        { do: 'call', cue: 'b', fn: function (ctx) { seen.push('b' + ctx.scale); } },
        { do: 'call', cue: 'a', fn: function (ctx) { seen.push('a' + ctx.scale); } }
      ], sc);
      T.deepEqual(p.cues.map(function (c) { return c.cue; }), ['b', 'a'], 'authoring order kept');
      p.cues[0].fire(0.35); p.cues[1].fire();
      T.deepEqual(seen, ['b0.35', 'a1']);
      sc.cancel();
    }));
  });

  T.describe('steps: built-in steps', function () {
    T.it('unknown step names resolve as no-ops', manual(async function () {
      var sc = A.scope('s');
      T.equal(ST.run({ do: 'definitelyNotAStep' }, { scope: sc }), null);
      var p = ST.plan([{ do: 'nope1', when: 'before' }, 'nope2:thing'], sc);
      var h = p.before();
      T.assert(h && h.done, 'lane with only unknown steps completes immediately');
      sc.cancel();
    }));

    T.it('legacy { who, cls, ms } toggles a class on the slot and removes it after ms', manual(async function () {
      var slot = S.engine.el.slots.pike;
      T.assert(slot, 'engine initialised with slots');
      var sc = A.scope('s');
      ST.plan({ who: 'pike', cls: 'legacy-test', ms: 200 }, sc).bg();
      T.assert(slot.classList.contains('legacy-test'), 'class added');
      await A.clock.advance(199); await tick();
      T.assert(slot.classList.contains('legacy-test'), 'still there at 199 ms');
      await A.clock.advance(2); await tick();
      T.assert(!slot.classList.contains('legacy-test'), 'removed after ms');
      ST.plan({ who: 'pike', cls: 'legacy-test' }, sc).bg();           // default 1500
      await A.clock.advance(1400); T.assert(slot.classList.contains('legacy-test'));
      sc.cancel(); await tick();
      T.assert(!slot.classList.contains('legacy-test'), 'removed when the scope is cancelled');
      T.assert(ST.run({ who: 'nobody', cls: 'x' }, { scope: A.scope('x') }) === null, 'unknown slot is a no-op');
    }));

    T.it('sfx: immediate plays at once; delayed plays at its time', manual(async function (played) {
      var sc = A.scope('s');
      ST.run('sfx:blip', { scope: sc });
      T.deepEqual(played, ['blip']);
      ST.run({ do: 'sfx', sfx: 'tick', delay: 100 }, { scope: sc });
      await A.clock.advance(99); T.deepEqual(played, ['blip']);
      await A.clock.advance(1); T.deepEqual(played, ['blip', 'tick']);
      sc.cancel();
    }));

    T.it('sfx skip rule: unfired non-keep sounds are dropped on skip; keep sounds fire once', manual(async function (played) {
      var sc = A.scope('s');
      ST.run({ seq: ['wait:500', 'sfx:thud', { do: 'sfx', sfx: 'crash', keep: true }, { do: 'sfx', sfx: 'squeak', delay: 300 }, { do: 'sfx', sfx: 'ding', delay: 300, keep: true }] }, { scope: sc });
      sc.skip();
      await tick();
      T.deepEqual(played.slice().sort(), ['crash', 'ding']);
      sc.cancel();
    }));

    T.it('sfx while hidden: dropped unless keep', manual(async function (played) {
      var sc = A.scope('s');
      A.debug.simulateHidden(true);
      ST.run('sfx:thud', { scope: sc });
      ST.run({ do: 'sfx', sfx: 'crash', keep: true }, { scope: sc });
      T.deepEqual(played, ['crash']);
      sc.cancel();
    }));

    T.it('delay is applied to any step; scale shortens it', manual(async function () {
      var sc = A.scope('s'), log = [];
      ST.run({ do: 'call', delay: 100, fn: function () { log.push('x'); } }, { scope: sc });
      ST.run({ do: 'call', delay: 100, fn: function () { log.push('y'); } }, { scope: sc, scale: 0.5 });
      await A.clock.advance(50); T.deepEqual(log, ['y']);
      await A.clock.advance(50); T.deepEqual(log, ['y', 'x']);
      sc.cancel();
    }));

    T.it('seq / par / stagger step shapes', manual(async function () {
      var sc = A.scope('s'), log = [];
      function c(n) { return { do: 'call', fn: function () { log.push(n); } }; }
      ST.run({ seq: ['wait:50', c('s1'), 'wait:50', c('s2')] }, { scope: sc });
      ST.run({ par: [c('p1'), c('p2')] }, { scope: sc });
      ST.run({ stagger: 40, all: [c('g1'), c('g2'), c('g3')] }, { scope: sc });
      await A.clock.advance(1);
      T.deepEqual(log, ['p1', 'p2', 'g1']);
      await A.clock.advance(90);
      T.deepEqual(log, ['p1', 'p2', 'g1', 'g2', 's1', 'g3']);
      await A.clock.advance(20);
      T.deepEqual(log.slice(-1), ['s2']);
      sc.cancel();
    }));

    T.it('`if` and `motion:"full"` gate a step', manual(async function () {
      var sc = A.scope('s'), log = [];
      ST.run({ do: 'call', if: function () { return false; }, fn: function () { log.push('no'); } }, { scope: sc });
      ST.run({ do: 'call', if: function () { return true; }, fn: function () { log.push('yes'); } }, { scope: sc });
      A.motion = 'reduced';
      ST.run({ do: 'call', motion: 'full', fn: function () { log.push('vestibular'); } }, { scope: sc });
      ST.run({ do: 'call', fn: function () { log.push('always'); } }, { scope: sc });
      T.deepEqual(log, ['yes', 'always']);
      sc.cancel();
    }));

    T.it('define() adds steps; a throwing step resolves as a finished handle', manual(async function () {
      var sc = A.scope('s'), got = null;
      ST.define('t_custom', function (st) { got = st.value; });
      ST.define('t_throws', function () { throw new Error('boom'); });
      ST.run({ do: 't_custom', value: 7 }, { scope: sc });
      T.equal(got, 7);
      var h = ST.run({ do: 't_throws' }, { scope: sc });
      T.assert(h && h.done, 'finished handle');
      delete ST.registry.t_custom; delete ST.registry.t_throws;
      sc.cancel();
    }));
  });

  T.describe('steps: validate()', function () {
    T.it('flags unknown steps, unknown who, bad when/cue; accepts valid nodes', function () {
      var bad = ST.validate({ id: 'v', lines: [
        { t: 'x', anim: ['pike:zonk', { do: 'wait', ms: 5, who: 'zorbo' }, { do: 'wait', when: 'sometimes' }, { do: 'wait', cue: true }, { do: 'wait', cue: 'x', when: 'before' }] },
        { t: 'y', anim: { who: 'pike', cls: 5 } }
      ], choices: [{ t: 'c', anim: 'nope:what' }] });
      var text = bad.join('\n');
      T.assert(/unknown step "zonk"/.test(text), 'unknown step: ' + text);
      T.assert(/unknown who "zorbo"/.test(text), 'unknown who');
      T.assert(/bad when "sometimes"/.test(text), 'bad when');
      T.assert(/cue must be/.test(text), 'bad cue');
      T.assert(/cue ignores when/.test(text), 'cue + when');
      T.assert(/legacy step needs a string cls/.test(text), 'legacy cls');
      T.assert(/choice 0/.test(text), 'choices are checked');
      var ok = ST.validate({ id: 'v2', anim: ['wait:10', { do: 'sfx', sfx: 'x' }], lines: [{ t: 'ok', anim: { who: 'pike', cls: 'jump', ms: 300 } }] });
      T.deepEqual(ok, []);
    });
    T.it('no anim anywhere means no problems', function () {
      T.deepEqual(ST.validate({ id: 'plain', lines: [{ t: 'hi' }] }), []);
    });
  });
})(window.Spooms, window.T);
