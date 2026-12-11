/* S.stage: stage space mapping, marks, camera clamp / reset, shake, light, flash, scene transitions (state machine: one layer,
   flashback state, skip, cancel), reduced motion. Manual clock; the sandbox is hidden so the stage measures 800x450 unless a
   test forces a size with S.stage.measure(w, h). */
(function (S, T) {
  'use strict';
  var A = S.anim, G = S.stage;

  function fresh() { return { node: 'c0_start', scene: null, cast: {}, stats: { bill: 0, rant: 10, shock: 10, gut: 10, pint: 35, moped: 0 }, flags: {} }; }
  function byId(id) { return document.getElementById(id); }
  function layers() { return Array.prototype.filter.call(byId('scene').children, function (c) { return c.classList && c.classList.contains('scene-layer'); }); }
  function shown() { var l = layers(); return l.length ? l[l.length - 1].getAttribute('data-scene') : null; }
  function panel() { return byId('transition').querySelector('.tr-panel'); }
  function tint() { return byId('grade').querySelector('.g-tint'); }
  function lightEl() { return byId('grade').querySelector('.g-light'); }
  function isFlashback() { return byId('stage').classList.contains('flashback'); }
  function near(a, b, eps, msg) { T.assert(Math.abs(a - b) <= (eps || 0.01), (msg || 'near') + ': ' + a + ' vs ' + b); }

  function withStage(fn) {
    return async function () {
      var saved = { state: S.state, save: S.save, play: S.audio.play };
      S.state = fresh(); S.save = function () {}; S.audio.play = function () {};
      S.engine.stop();
      G.reset({ scene: true });
      A.clock.manual(true);
      A.motion = 'full';                      // independent of the machine's reduced-motion setting
      A.debug.simulateHidden(false);          // ...and of the test pane being a background tab
      try { G.setScene('table', { trans: 'cut' }); await fn(); }
      finally {
        G.reset({ scene: true });
        A.debug.simulateHidden(false);
        A.clock.manual(false);
        A.clock.rate = 1;
        A.motion = null;
        G.measure(null);
        S.state = saved.state; S.save = saved.save; S.audio.play = saved.play;
      }
    };
  }

  T.describe('stage: stage space', function () {
    T.it('maps xMidYMax slice: cover scale, centred in x, bottom-aligned', function () {
      G.measure(760, 350);
      var s = G.size();
      near(s.s, 0.95); near(s.ox, 0); near(s.oy, 350 - 450 * 0.95);
      near(G.toPx({ x: 0, y: 450 }).y, 350, 0.001, 'bottom edge');
      near(G.toPx({ x: 400, y: 0 }).x, 380, 0.001, 'centre column');
      G.measure(390, 388);                                  // phone: the sides are cropped
      s = G.size();
      near(s.s, 388 / 450); near(s.oy, 0);
      near(G.toPx({ x: 400, y: 100 }).x, 195, 0.001);
      T.assert(G.toPx({ x: 0, y: 100 }).x < 0, 'the left edge of the art is off-stage on a phone');
      G.measure(null);
    });

    T.it('toStage inverts toPx at several viewport sizes', function () {
      [[800, 450], [760, 350], [390, 388], [1200, 600], [320, 230]].forEach(function (sz) {
        G.measure(sz[0], sz[1]);
        [{ x: 0, y: 0 }, { x: 130, y: 300 }, { x: 400, y: 225 }, { x: 670, y: 450 }, { x: 812, y: 99 }].forEach(function (p) {
          var back = G.toStage(G.toPx(p));
          near(back.x, p.x, 1e-6, sz + ' x'); near(back.y, p.y, 1e-6, sz + ' y');
        });
      });
      G.measure(null);
    });

    T.it('SAFE is the documented crop-proof band', function () {
      T.deepEqual(G.SAFE, { x0: 130, x1: 670 });
    });

    T.it('every scene has marks (numbers in stage space) and the xmas tree mark matches the art', function () {
      var names = Object.keys(S.scenes).filter(function (k) { return S.scenes[k] && typeof S.scenes[k].draw === 'function'; });
      T.assert(names.length >= 9, 'scenes found: ' + names.length);
      names.forEach(function (n) {
        var m = S.scenes[n].marks;
        T.assert(m && Object.keys(m).length >= 3, n + ' has marks');
        Object.keys(m).forEach(function (k) {
          var v = m[k];
          T.assert(typeof v === 'string' || (typeof v.x === 'number' && isFinite(v.x)), n + '.' + k + ' is a point or a side name');
        });
      });
      T.deepEqual(S.scenes.xmas.marks.tree, { x: 580, y: 326 });
      T.assert(S.scenes.table.marks.bin && S.scenes.table.marks.toilets && S.scenes.bar.marks.dave && S.scenes.hotel.marks.buffet);
    });

    T.it('markOf / anchor: cast slots left to right, head above chest above feet, scene marks by name, unknown is null', withStage(async function () {
      var g = G.markOf('geeza'), p = G.markOf('pike'), pl = G.markOf('plonka');
      T.assert(g.x < p.x && p.x < pl.x, 'order');
      near(p.x, 304, 2, 'pike centre at 16:9');
      var head = G.anchor('pike.head'), chest = G.anchor('pike.chest'), feet = G.anchor('pike.feet');
      T.assert(head.y < chest.y && chest.y < feet.y, 'head < chest < feet');
      T.assert(G.anchor('pike.handL').x < G.anchor('pike.handR').x, 'hands either side');
      T.deepEqual(G.anchor('bin'), { x: 740, y: 420 }, 'table scene mark');
      T.equal(G.anchor('pike.nonsense'), null);
      T.equal(G.markOf('nowhere'), null);
      G.setScene('xmas', { trans: 'cut' });
      T.deepEqual(G.markOf('tree'), { x: 580, y: 326 });
    }));
  });

  T.describe('stage: camera', function () {
    T.it('clamps zoom (1.5 landscape, 1.35 portrait) and never shows black edges', function () {
      G.measure(760, 350);
      var c = G.camFor({ zoom: 3, on: 'pike' });
      T.equal(c.zoom, 1.5);
      T.assert(c.tx <= 0 && c.tx >= 760 * (1 - 1.5) && c.ty <= 0 && c.ty >= 350 * (1 - 1.5), 'translation inside the overhang');
      G.measure(390, 388);
      T.equal(G.camFor({ zoom: 3, on: 'pike' }).zoom, 1.35);
      T.equal(G.isPortrait(), true);
      G.measure(760, 350);
      var one = G.camFor({ zoom: 1, on: 'plonka' });
      T.assert(one.tx === 0 && one.ty === 0, 'no pan at zoom 1 (there is nothing to reveal)');
      var mid = G.camFor({ zoom: 1.2, on: { x: 400, y: 225 } });
      near(mid.tx, -76, 1e-6); near(mid.ty, 0, 1e-6);       // target at the centre horizontally; vertical clamped to the overhang
      T.equal(G.camFor({ zoom: 0.5 }).zoom, 1, 'never zooms out');
      G.measure(null);
    });

    T.it('on portrait the target x stays inside SAFE', function () {
      G.measure(390, 388);
      var far = G.camFor({ zoom: 1.3, on: { x: 780, y: 200 } }), safe = G.camFor({ zoom: 1.3, on: { x: 670, y: 200 } });
      near(far.tx, safe.tx, 1e-6);
      G.measure(null);
    });

    T.it('cam() moves by the clock, lands on the target and writes the transform on #camera', withStage(async function () {
      G.measure(760, 350);
      var h = G.cam({ zoom: 1.2, on: 'pike', ms: 400 });
      T.assert(!h.done);
      await A.clock.advance(200);
      T.assert(!h.done, 'mid-move');
      await A.clock.advance(300);
      T.assert(h.done);
      T.equal(G.state().zoom, 1.2);
      T.assert(/scale\(1\.2\)/.test(byId('camera').style.transform), 'transform: ' + byId('camera').style.transform);
    }));

    T.it('skip lands on the target; cancel leaves the camera where it was', withStage(async function () {
      var h = G.cam({ zoom: 1.25, on: 'plonka', ms: 800 });
      await A.clock.advance(100);
      h.finish();
      T.equal(G.state().zoom, 1.25);
      var sc = A.scope('t');
      G.cam('reset', { scope: sc, ms: 800 });
      await A.clock.advance(100);
      sc.cancel();
      T.equal(G.state().zoom, 1.25, 'a cancelled move never commits');
      G.reset();
      T.equal(G.state().zoom, 1);
      T.assert(!byId('camera').style.transform, 'reset clears the transform');
    }));

    T.it('cam reset animates back to identity and clears the transform', withStage(async function () {
      G.cam({ zoom: 1.3, on: 'geeza', ms: 0 });
      T.equal(G.state().zoom, 1.3);
      var h = G.cam('reset');
      await A.clock.advance(450);
      T.assert(h.done);
      T.equal(G.state().zoom, 1);
      T.assert(!byId('camera').style.transform);
      T.assert(G.cam('reset').done, 'already at rest: nothing to do');
    }));

    T.it('reduced motion: no camera transform at all', withStage(async function () {
      A.motion = 'reduced';
      var h = G.cam({ zoom: 1.3, on: 'pike', ms: 400 });
      T.assert(h.done);
      T.equal(G.state().zoom, 1);
      T.assert(!byId('camera').style.transform, 'no transform');
      G.shake('l');
      await A.clock.advance(700);
      T.assert(!byId('shake').style.transform, 'no shake transform either');
    }));

    T.it('rectOf undoes the camera so fx maths stays in stage pixels', withStage(async function () {
      var box = byId('bin'), real = box.getBoundingClientRect, stage = byId('stage'), realS = stage.getBoundingClientRect;
      stage.getBoundingClientRect = function () { return { left: 10, top: 20, width: 760, height: 350 }; };
      box.getBoundingClientRect = function () { return { left: 10 + 100, top: 20 + 50, width: 60, height: 40 }; };
      try {
        var r = G.rectOf(box);
        T.deepEqual([r.left, r.top, r.width, r.height], [100, 50, 60, 40]);
        G.measure(760, 350);
        G.cam({ zoom: 1.5, on: { x: 400, y: 225 }, ms: 0 });
        var st = G.state();
        box.getBoundingClientRect = function () { return { left: 10 + st.tx + 1.5 * 100, top: 20 + st.ty + 1.5 * 50, width: 90, height: 60 }; };
        var z = G.rectOf(box);
        near(z.left, 100, 1e-6); near(z.top, 50, 1e-6); near(z.width, 60, 1e-6);
      } finally { box.getBoundingClientRect = real; stage.getBoundingClientRect = realS; }
    }));
  });

  T.describe('stage: shake, flash and light', function () {
    T.it('shake frames are seeded, decay, and start and end at rest', function () {
      ['s', 'm', 'l'].forEach(function (p) {
        var a = G.shakeSpec(p), b = G.shakeSpec(p);
        T.deepEqual(a.frames, b.frames, p + ' is deterministic');
        T.equal(a.frames[0].transform, 'translate(0px, 0px)');
        T.equal(a.frames[a.frames.length - 1].transform, 'translate(0px, 0px)');
        var mags = a.frames.map(function (f) { var m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(f.transform); return Math.max(Math.abs(+m[1]), Math.abs(+m[2])); });
        T.assert(Math.max.apply(null, mags) <= a.px + 0.01, p + ' stays within its power');
        var half = Math.floor(mags.length / 2);
        T.assert(Math.max.apply(null, mags.slice(half)) <= Math.max.apply(null, mags.slice(0, half)), p + ' decays');
      });
      T.deepEqual([G.shakeSpec('s').ms, G.shakeSpec('m').ms, G.shakeSpec('l').ms], [300, 520, 650]);
      T.deepEqual([G.shakeSpec('s').px, G.shakeSpec('m').px, G.shakeSpec('l').px], [3, 8, 12]);
    });

    T.it('shake runs for its duration then leaves #shake at rest; reset cancels it', withStage(async function () {
      var h = G.shake('m');
      T.assert(!h.done);
      await A.clock.advance(300);
      T.assert(!h.done);
      await A.clock.advance(300);
      T.assert(h.done);
      var h2 = G.shake('l');
      G.reset();
      T.assert(h2.done, 'reset cancels a running shake');
      T.assert(!byId('shake').style.transform);
    }));

    T.it('flash pulses the grade layer and cleans up', withStage(async function () {
      var h = G.flash({ color: '#fff0aa' });
      T.assert(/fff0aa|255, 240, 170/.test(byId('grade').querySelector('.g-flash').style.background), 'colour applied');
      T.assert(!h.done);
      await A.clock.advance(400);
      T.assert(h.done);
      T.equal(byId('grade').querySelector('.g-flash').style.background, '');
    }));

    T.it('light: normal, dim, night, spot:<who>, and back', withStage(async function () {
      G.light('dim', { ms: 400 });
      await A.clock.advance(500);
      T.equal(G.state().light, 'dim');
      T.assert(/lt-dim/.test(lightEl().className) && lightEl().style.opacity === '1');
      G.light('spot:pike', { ms: 400 });
      await A.clock.advance(500);
      T.assert(/lt-spot/.test(lightEl().className) && /radial-gradient/.test(lightEl().style.background), 'spot has a hole at the head');
      G.light('night', { ms: 400 });
      await A.clock.advance(500);
      T.assert(/lt-night/.test(lightEl().className));
      G.light('normal', { ms: 400 });
      await A.clock.advance(500);
      T.equal(G.state().light, 'normal');
      T.equal(lightEl().style.opacity, '0');
      T.equal(lightEl().className, 'g-light');
    }));
  });

  T.describe('stage: scene transitions', function () {
    var KINDS = ['cut', 'fade', 'wipe', 'iris', 'flashIn', 'flashOut'];
    function plan(kind) { return kind === 'flashIn' ? { from: 'table', to: 'hotel' } : kind === 'flashOut' ? { from: 'hotel', to: 'table' } : { from: 'table', to: 'bar' }; }
    function expectSettled(to, why) {
      var fb = !!S.scenes[to].flashback;
      T.equal(layers().length, 1, why + ': exactly one scene layer');
      T.equal(shown(), to, why + ': the new scene');
      T.equal(isFlashback(), fb, why + ': flashback class');
      T.equal(tint().style.opacity, fb ? String(G.TINT) : '0', why + ': tint');
      T.assert(!panel().style.transform, why + ': wipe panel parked');
      T.equal(G.state().transitioning, false, why + ': nothing running');
    }

    KINDS.forEach(function (kind) {
      T.it(kind + ': plays out to exactly one layer with the right flashback state', withStage(async function () {
        var p = plan(kind);
        G.setScene(p.from, { trans: 'cut', force: true });
        var h = G.setScene(p.to, { trans: kind });
        if (kind !== 'cut') { T.assert(!h.done, 'takes time'); T.equal(G.scene(), p.to, 'the current scene changes at once'); }
        await A.clock.advance(1500);
        T.assert(h.done);
        expectSettled(p.to, kind);
      }));

      T.it(kind + ': skipping mid-transition lands on the new scene', withStage(async function () {
        var p = plan(kind), sc = A.scope('t');
        G.setScene(p.from, { trans: 'cut', force: true });
        var h = G.setScene(p.to, { trans: kind, scope: sc });
        await A.clock.advance(120);
        sc.skip();
        T.assert(h.done, 'skip settles the transition');
        expectSettled(p.to, kind + ' skipped');
      }));

      T.it(kind + ': cancelling mid-transition leaves one valid scene', withStage(async function () {
        var p = plan(kind), sc = A.scope('t');
        G.setScene(p.from, { trans: 'cut', force: true });
        G.setScene(p.to, { trans: kind, scope: sc });
        await A.clock.advance(150);
        sc.cancel();
        expectSettled(p.to, kind + ' cancelled');
        await A.clock.advance(2000);
        expectSettled(p.to, kind + ' cancelled, later');
      }));
    });

    T.it('wipe: the old scene stays under the panel until the swap point, then the new one', withStage(async function () {
      var h = G.setScene('bar', { trans: 'wipe' });
      await A.clock.advance(130);
      T.equal(shown(), 'table', 'still the old scene while the panel slides in');
      await A.clock.advance(200);
      T.equal(shown(), 'bar', 'swapped under the panel');
      T.assert(!h.done, 'the panel is still sliding out');
      await A.clock.advance(400);
      T.assert(h.done);
    }));

    T.it('wipe runs a swap callback at the swap point (cast changes happen out of sight)', withStage(async function () {
      var at = null;
      G.setScene('bar', { trans: 'wipe', swap: function () { at = shown(); } });
      await A.clock.advance(1000);
      T.equal(at, 'bar', 'the new layer was in place when swap ran');
    }));

    T.it('fade: the new scene sits under the old one while it fades', withStage(async function () {
      G.setScene('bar', { trans: 'fade' });
      await A.clock.advance(100);
      T.equal(layers().length, 2);
      T.equal(layers()[0].getAttribute('data-scene'), 'bar');
      await A.clock.advance(300);
      T.equal(layers().length, 1);
    }));

    T.it('a second change while one is running lands the first, then starts the next', withStage(async function () {
      G.setScene('bar', { trans: 'wipe' });
      await A.clock.advance(100);
      G.setScene('outside', { trans: 'wipe' });
      T.equal(layers().length, 1);
      await A.clock.advance(1000);
      expectSettled('outside', 'chained');
    }));

    T.it('same scene is a no-op unless forced; force redraws', withStage(async function () {
      var before = layers()[0];
      T.assert(G.setScene('table', { trans: 'wipe' }).done);
      T.assert(layers()[0] === before, 'untouched');
      G.setScene('table', { trans: 'cut', force: true });
      T.assert(layers()[0] !== before, 'redrawn');
      T.equal(layers().length, 1);
    }));

    T.it('reduced motion: every transition becomes a short fade (no wipe panel, no iris)', withStage(async function () {
      A.motion = 'reduced';
      var h = G.setScene('bar', { trans: 'wipe' });
      await A.clock.advance(60);
      T.equal(layers().length, 2, 'cross-fade');
      T.assert(!panel().style.transform, 'the panel never moves');
      await A.clock.advance(250);
      T.assert(h.done);
      expectSettled('bar', 'reduced wipe');
      G.setScene('hotel', { trans: 'flashIn' });
      await A.clock.advance(400);
      expectSettled('hotel', 'reduced flashIn');
    }));

    T.it('hidden tab: transitions land at once', withStage(async function () {
      A.debug.simulateHidden(true);
      var h = G.setScene('hotel', { trans: 'flashIn' });
      T.assert(h.done);
      expectSettled('hotel', 'hidden');
    }));

    T.it('reset() lands a running change and clears camera, light and shake', withStage(async function () {
      G.setScene('hotel', { trans: 'flashIn' });
      G.cam({ zoom: 1.3, on: 'pike', ms: 0 });
      G.light('dim', { ms: 400 });
      G.shake('l');
      await A.clock.advance(100);
      G.reset();
      expectSettled('hotel', 'after reset');
      T.equal(G.state().zoom, 1);
      T.equal(G.state().light, 'normal');
      T.assert(A.debug.live().length === 0, 'nothing left running');
    }));

    T.it('bin and the foreground table follow the scene', withStage(async function () {
      T.equal(byId('bin').hidden, false);
      T.equal(byId('table-front').hidden, false);
      G.setScene('bar', { trans: 'cut' });
      T.equal(byId('bin').hidden, true);
      T.equal(byId('table-front').hidden, true);
    }));
  });
})(window.Spooms, window.T);
