/* S.anim core: composition order, skip, cancel, manual clock, rate, hidden policy, motion levels, WAAPI fallback. */
(function (S, T) {
  'use strict';
  var A = S.anim;
  var HAS_WAAPI = typeof Element !== 'undefined' && !!(Element.prototype && Element.prototype.animate);

  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }
  /* Runs fn on the manual clock and always restores real time / defaults, so suites don't interfere. */
  function manual(fn) {
    return async function () {
      A.clock.manual(true);
      try { await fn(); }
      finally {
        A.debug.simulateHidden(false);
        A.clock.manual(false);
        A.clock.rate = 1;
        A.motion = null;
      }
    };
  }
  function box() {
    var d = document.createElement('div');
    document.body.appendChild(d);
    return d;
  }

  T.describe('anim core: composition', function () {
    T.it('seq runs in order on the manual clock', manual(async function () {
      var sc = A.scope('t'), log = [];
      function step(name, ms) { return function (s) { return A.after(ms, function () { log.push(name); }, s); }; }
      var g = A.seq([step('a', 100), step('b', 100), step('c', 100)], sc);
      await A.clock.advance(99); T.deepEqual(log, []);
      await A.clock.advance(1); T.deepEqual(log, ['a']);
      await A.clock.advance(100); T.deepEqual(log, ['a', 'b']);
      await A.clock.advance(100); T.deepEqual(log, ['a', 'b', 'c']);
      T.assert(g.done, 'seq should be done');
      sc.cancel();
    }));

    T.it('par finishes when the slowest does; callbacks fire by their own time', manual(async function () {
      var sc = A.scope('t'), log = [];
      function step(name, ms) { return function (s) { return A.after(ms, function () { log.push(name); }, s); }; }
      var g = A.par([step('slow', 100), step('fast', 40)], sc);
      await A.clock.advance(50); T.deepEqual(log, ['fast']); T.assert(!g.done);
      await A.clock.advance(50); T.deepEqual(log, ['fast', 'slow']); T.assert(g.done);
      sc.cancel();
    }));

    T.it('stagger offsets each item', manual(async function () {
      var sc = A.scope('t'), log = [];
      function mark(n) { return function () { log.push(n + '@' + A.clock.now()); }; }
      var t0 = A.clock.now();
      A.stagger(50, [mark('a'), mark('b'), mark('c')], sc);
      await A.clock.advance(120);
      T.deepEqual(log, ['a@' + t0, 'b@' + (t0 + 50), 'c@' + (t0 + 100)]);
      sc.cancel();
    }));

    T.it('race resolves on the first and finishes the rest', manual(async function () {
      var sc = A.scope('t'), log = [];
      var g = A.race([
        function (s) { return A.after(30, function (k) { log.push('fast:' + k); }, s); },
        function (s) { return A.after(300, function (k) { log.push('slow:' + k); }, s); }
      ], sc);
      await A.clock.advance(30);
      T.assert(g.done, 'race done');
      T.deepEqual(log, ['fast:done', 'slow:skipped']);
      sc.cancel();
    }));

    T.it('labels resolve seq.at(name)', manual(async function () {
      var sc = A.scope('t'), reached = false;
      var g = A.seq([function (s) { return A.wait(100, s); }, A.label('impact'), function (s) { return A.wait(100, s); }], sc);
      g.at('impact').then(function () { reached = true; });
      await A.clock.advance(50); T.assert(!reached);
      await A.clock.advance(60); T.assert(reached, 'label reached after first wait');
      T.assert(!g.done);
      sc.cancel();
    }));

    T.it('a throwing step cannot break a seq (safe)', manual(async function () {
      var sc = A.scope('t'), log = [];
      var g = A.seq([function () { throw new Error('boom'); }, function () { log.push('after'); }], sc);
      await tick();
      T.deepEqual(log, ['after']); T.assert(g.done);
      var h = A.safe(function () { throw new Error('x'); }, 'test-safe')();
      T.assert(h.done, 'safe returns a finished handle');
    }));
  });

  T.describe('anim core: skip and cancel', function () {
    T.it('skip jumps to the end: callbacks fire, promise resolves {skipped}', manual(async function () {
      var sc = A.scope('t'), log = [];
      function step(name, ms) { return function (s) { return A.after(ms, function () { log.push(name); }, s); }; }
      var g = A.seq([step('a', 500), step('b', 500), step('c', 500)], sc);
      var r = null;
      g.finished.then(function (x) { r = x; });
      sc.skip();
      await tick();
      T.deepEqual(log, ['a', 'b', 'c']);
      T.assert(g.done && r && r.skipped === true, 'resolved {skipped:true}');
      sc.cancel();
    }));

    T.it('skippable:false handles survive a skip', manual(async function () {
      var sc = A.scope('t');
      var h = A.wait(100, sc, { skippable: false });
      sc.skip();
      T.assert(!h.done, 'still running');
      await A.clock.advance(100);
      T.assert(h.done);
      sc.cancel();
    }));

    T.it('cancel removes adopted DOM and resolves {cancelled:true}', manual(async function () {
      var sc = A.scope('t'), d = box(), kept = box();
      sc.adopt(d);
      sc.adopt(kept, { transient: false });
      var h = A.wait(1000, sc), r = null;
      h.finished.then(function (x) { r = x; });
      sc.cancel();
      await tick();
      T.assert(!d.parentNode && !kept.parentNode, 'adopted nodes removed');
      T.assert(r && r.cancelled === true, 'resolved {cancelled:true}');
      T.assert(!sc.alive);
      kept.remove();
    }));

    T.it('cancel propagates to child scopes; new work on a dead scope is cancelled at once', manual(async function () {
      var root = A.scope('r'), kid = root.child('k'), h = A.wait(1000, kid);
      root.cancel();
      T.assert(!kid.alive && h.done && h.kind === 'cancelled');
      var late = A.wait(10, kid);
      T.assert(late.done && late.kind === 'cancelled');
    }));

    T.it('end() removes transient nodes, hands keep handles and non-transient nodes to the parent', manual(async function () {
      var root = A.scope('r'), line = root.child('line'), t = box(), p = box();
      line.adopt(t); line.adopt(p, { transient: false });
      var kept = A.wait(100, line, { keep: true }), dropped = A.wait(100, line);
      line.end();
      T.assert(!t.parentNode, 'transient removed');
      T.assert(p.parentNode, 'non-transient survives end');
      T.assert(dropped.kind === 'cancelled', 'plain handle cancelled');
      T.assert(!kept.done, 'keep handle still running');
      root.cancel();
      T.assert(kept.kind === 'cancelled' && !p.parentNode, 'root cancel reaches what was handed up');
    }));

    T.it('busy() ignores bg handles; sticky scopes make later work instant after skip', manual(async function () {
      var sc = A.scope('t', { sticky: true });
      A.wait(100, sc, { bg: true });
      T.assert(!sc.busy(), 'bg only is not busy');
      A.wait(100, sc);
      T.assert(sc.busy());
      sc.skip();
      var h = A.wait(5000, sc);
      T.assert(h.done, 'sticky skipping scope completes new waits instantly');
      sc.cancel();
    }));
  });

  T.describe('anim core: clock', function () {
    T.it('manual clock is deterministic regardless of how time is sliced', manual(async function () {
      async function trial(slices) {
        var sc = A.scope('t'), log = [], t0 = A.clock.now();
        A.seq([
          function (s) { return A.after(70, function () { log.push('a@' + (A.clock.now() - t0)); }, s); },
          function (s) { return A.after(130, function () { log.push('b@' + (A.clock.now() - t0)); }, s); }
        ], sc);
        for (var i = 0; i < slices.length; i++) await A.clock.advance(slices[i]);
        sc.cancel();
        return log.join(',');
      }
      var one = await trial([300]);
      var many = await trial([7, 13, 50, 100, 130]);
      T.equal(one, 'a@70,b@200');
      T.equal(many, one);
    }));

    T.it('rate scales durations (2 = twice as fast, 0.5 = slow-mo)', manual(async function () {
      var sc = A.scope('t');
      A.clock.rate = 2;
      var fast = A.wait(100, sc);
      A.clock.rate = 0.5;
      var slow = A.wait(100, sc);
      A.clock.rate = 1;
      await A.clock.advance(50); T.assert(fast.done && !slow.done);
      await A.clock.advance(149); T.assert(!slow.done);
      await A.clock.advance(1); T.assert(slow.done);
      sc.cancel();
    }));

    T.it('JS tweens follow the clock', manual(async function () {
      var sc = A.scope('t'), vals = [];
      var h = A.js(function (p) { vals.push(p); }, { ms: 100, ease: 'linear', scope: sc });
      await A.clock.advance(50);
      T.assert(Math.abs(vals[vals.length - 1] - 0.5) < 1e-9, 'half way: ' + vals[vals.length - 1]);
      await A.clock.advance(60);
      T.equal(vals[vals.length - 1], 1);
      T.assert(h.done);
      sc.cancel();
    }));

    T.it('named eases: monotone ends, overshoot exceeds 1', function () {
      ['linear', 'in', 'out', 'inOut', 'back', 'overshoot', 'snap', 'spring'].forEach(function (n) {
        var f = A.ease(n).fn;
        T.assert(Math.abs(f(0)) < 1e-6 && Math.abs(f(1) - 1) < 1e-6, n + ' ends at 0 and 1');
      });
      var peak = 0;
      for (var i = 1; i < 100; i++) peak = Math.max(peak, A.ease('overshoot').fn(i / 100));
      T.assert(peak > 1, 'overshoot peaks above 1');
    });

    T.it('seeded rand is repeatable', function () {
      A.seed('k'); var a = [A.rand(), A.rand(), A.rand()];
      A.seed('k'); var b = [A.rand(), A.rand(), A.rand()];
      T.deepEqual(a, b);
      T.assert(A.rand('x')() === A.rand('x')(), 'keyed generators repeat');
    });
  });

  T.describe('anim core: tween', function () {
    T.it('no Element.animate: end state applied instantly, handle already done', manual(async function () {
      var fake = { style: {} };   // has no animate()
      var h = A.tween(fake, [{ transform: 'translateX(0)' }, { transform: 'translateX(40px)', opacity: 0.5 }], { ms: 500, fill: 'forwards' });
      T.assert(h.done, 'done at once');
      T.equal(fake.style.transform, 'translateX(40px)');
      T.equal(fake.style.opacity, 0.5);
      var plain = { style: {} };   // no lasting fill, so nothing is written
      A.tween(plain, [{ opacity: 0 }, { opacity: 1 }], { ms: 100 });
      T.assert(plain.style.opacity === undefined, 'non-lasting tween leaves no style');
      var c = { style: {} };
      A.tween(c, [{ opacity: 0 }, { opacity: 1 }], { ms: 100, commit: true });
      T.equal(c.style.opacity, 1);
    }));

    T.it('motion off: tween, wait and js finish instantly', manual(async function () {
      A.motion = 'off';
      var fake = { style: {}, animate: function () { throw new Error('must not animate'); } };
      var h = A.tween(fake, [{ opacity: 0 }, { opacity: 1 }], { ms: 500, fill: 'forwards' });
      T.assert(h.done && fake.style.opacity === 1);
      T.assert(A.wait(500).done);
      var last = -1; T.assert(A.js(function (p) { last = p; }, { ms: 500 }).done && last === 1);
    }));

    T.it('reduced motion: vestibular tweens are instant, others keep running', manual(async function () {
      A.motion = 'reduced';
      T.assert(A.tween({ style: {}, animate: function () { throw new Error('x'); } }, [{ opacity: 1 }], { ms: 500, vestibular: true }).done);
      var sc = A.scope('t');
      T.assert(!A.wait(500, sc).done, 'ordinary waits still take time');
      sc.cancel();
    }));

    if (HAS_WAAPI) {
      T.it('WAAPI: paused and seeked by advance(); commit writes the end state inline', manual(async function () {
        var d = box(), sc = A.scope('t');
        var h = A.tween(d, [{ opacity: 1 }, { opacity: 0.25 }], { ms: 100, ease: 'linear', commit: true, scope: sc });
        var a = A.debug.waapi()[0];
        T.assert(a && a.playState === 'paused', 'created paused in manual mode');
        await A.clock.advance(50);
        T.assert(Math.abs(a.currentTime - 50) < 1, 'seeked to 50: ' + a.currentTime);
        await A.clock.advance(60);
        T.assert(h.done, 'done');
        T.equal(d.style.opacity, '0.25');
        T.equal(A.debug.waapi().length, 0);
        sc.cancel(); d.remove();
      }));

      T.it('WAAPI: cancel drops the animation and the fill', manual(async function () {
        var d = box(), sc = A.scope('t');
        A.tween(d, [{ opacity: 0.1 }, { opacity: 0.1 }], { ms: 100, fill: 'forwards', scope: sc });
        sc.cancel();
        T.equal(A.debug.waapi().length, 0);
        T.assert(d.getAnimations().length === 0, 'no animation left on the element');
        d.remove();
      }));
    }
  });

  T.describe('anim core: hidden tab policy', function () {
    T.it('simulateHidden finishes blocking handles; bg handles keep going; new blocking work is instant', manual(async function () {
      var sc = A.scope('t'), seen = null;
      var w = A.wait(10000, sc), j = A.js(function (p) { seen = p; }, { ms: 10000, scope: sc }), bg = A.wait(10000, sc, { bg: true });
      var r = null; w.finished.then(function (x) { r = x; });
      A.debug.simulateHidden(true);
      await tick();
      T.assert(w.done && j.done && seen === 1, 'blocking handles finished');
      T.assert(r && r.skipped === true);
      T.assert(!bg.done, 'bg handle untouched');
      T.assert(A.wait(5000, sc).done, 'new blocking wait is instant while hidden');
      T.assert(!A.wait(5000, sc, { bg: true }).done);
      T.assert(A.hidden === true);
      A.debug.simulateHidden(false);
      T.assert(A.hidden === false);
      sc.cancel();
    }));

    T.it('visibility subscribers are told', manual(async function () {
      var seen = [], off = A.onVisibility(function (h) { seen.push(h); });
      A.debug.simulateHidden(true); A.debug.simulateHidden(false); off(); A.debug.simulateHidden(true); A.debug.simulateHidden(false);
      T.deepEqual(seen, [true, false]);
    }));
  });
})(window.Spooms, window.T);
