/* Phase 9: audio `when` / voices, Calm mode (S.meta.motion), the HUD count-up and MOPED stamp, the e-bike hidden-until-ride fix, the
   c1_pike thud being a keep sfx. Manual clock; saves and sounds are stubbed. Most of it needs a real DOM (skipped in the Node stub). */
(function (S, T) {
  'use strict';
  var A = S.anim, E = S.engine, R = S.rig;
  var REAL = typeof document.createElementNS === 'function';

  function $(id) { return document.getElementById(id); }
  function fresh() { return { node: 'c0_start', scene: null, cast: {}, stats: { bill: 0, rant: 10, shock: 10, gut: 10, pint: 35, moped: 0 }, flags: {}, stage: { pos: {}, items: {}, light: 'normal' } }; }
  function withEnv(fn, o) {
    o = o || {};
    return async function () {
      var saved = { state: S.state, save: S.save, play: S.audio.play, saveMeta: S.saveMeta, meta: JSON.stringify(S.meta) };
      var title = $('title'), titleWas = title.hidden;
      title.hidden = true;
      S.state = fresh(); S.save = function () {}; S.saveMeta = function () {};
      S.audio.play = function () {};
      E.stop(); R.idleEnabled = false;
      A.clock.manual(true); A.motion = o.motion || 'full'; A.debug.simulateHidden(false); A.seed('polish');
      try { await fn(); }
      finally {
        E.stop(); title.hidden = titleWas;
        A.clock.manual(false); A.motion = null; R.idleEnabled = true;
        S.state = saved.state; S.save = saved.save; S.audio.play = saved.play; S.saveMeta = saved.saveMeta;
        S.meta = Object.assign(S.meta, JSON.parse(saved.meta)); A.refreshMotion();
        if (S.hud) S.hud.render();
      }
    };
  }

  T.describe('Phase 9: audio and settings', function () {
    T.it('S.meta defaults: motion is auto / full / reduced, voices is a boolean', function () {
      var m = JSON.parse(JSON.stringify(S.meta));
      T.assert(m.motion === 'auto' || m.motion === 'full' || m.motion === 'reduced', 'motion ' + m.motion);
      T.assert(typeof m.voices === 'boolean');
    });
    T.it('audio: play accepts { vol, rate, when } and voice() is gated by S.meta.voices and rate-limited', function () {
      var was = S.meta.voices, mut = S.meta.muted;
      S.meta.muted = false;
      try {
        S.audio.play('ding', { when: 0.2 }); S.audio.play('squeak', { when: 0.1, rate: 1.2, vol: 0.5 }); S.audio.play('pour', { when: 0.05 });
        S.meta.voices = false;
        T.equal(S.audio.voice('pike'), false, 'off by default');
        S.meta.voices = true;
        T.equal(S.audio.voice('nobody'), false, 'unknown speaker');
        var a = S.audio.voice('pike'), b = S.audio.voice('pike');
        T.assert(b === false, 'rate limited');
        T.assert(a === true || a === false);
      } finally { S.meta.voices = was; S.meta.muted = mut; }
    });
  });

  if (!REAL) return;

  T.describe('Phase 9: Calm mode, HUD, polish', function () {
    T.it('Calm mode: S.meta.motion drives the html class live (reduced / full), auto follows the OS', withEnv(async function () {
      A.motion = null;
      var cl = document.documentElement.classList;
      S.meta.motion = 'reduced'; A.refreshMotion();
      T.equal(A.motion, 'reduced'); T.assert(cl.contains('motion-reduced'), 'class on');
      S.meta.motion = 'full'; A.refreshMotion();
      T.equal(A.motion, 'full'); T.assert(!cl.contains('motion-reduced'), 'class off');
      S.meta.motion = 'auto'; A.refreshMotion();
      T.assert(A.motion === 'full' || A.motion === 'reduced');
    }));

    T.it('title screen: the Calm mode control and Voices toggle write S.meta and do not touch the HUD', withEnv(async function () {
      var hud = $('hud').innerHTML;
      T.assert(typeof S.showTitle === 'function', 'S.showTitle');
      S.showTitle();
      var btns = $('title').querySelectorAll('.seg-btn');
      T.equal(btns.length, 3);
      var on = $('title').querySelector('.seg-btn[data-m="reduced"]');
      on.click();
      T.equal(S.meta.motion, 'reduced'); T.assert(on.classList.contains('on'));
      T.equal($('title').querySelectorAll('.seg-btn.on').length, 1);
      var v = $('t-voices'); v.checked = true; v.onchange();
      T.equal(S.meta.voices, true);
      T.equal($('hud').innerHTML, hud, 'HUD markup unchanged');
      E.stop(); $('title').hidden = true;
    }));

    T.it('HUD: stat values count to the new number (~400 ms), reduced motion is instant, render() is instant', withEnv(async function () {
      S.hud.render();
      var val = document.querySelector('.stat[data-k="rant"] .val');
      T.equal(val.textContent, '10%');
      S.applyFx({ rant: 40 });
      await A.clock.advance(150);
      var mid = parseInt(val.textContent, 10);
      T.assert(mid > 10 && mid < 50, 'counting: ' + val.textContent);
      await A.clock.advance(400);
      T.equal(val.textContent, '50%', 'ends exactly on the value');
      S.applyFx({ bill: 3.49 });
      var bill = document.querySelector('.stat[data-k="bill"] .val');
      await A.clock.advance(500);
      T.equal(bill.textContent, '£3.49');
      S.applyFx({ rant: -20 });
      await A.clock.advance(100);
      S.applyFx({ rant: -10 });                                 // a newer change replaces the running count
      await A.clock.advance(500);
      T.equal(val.textContent, '20%');
      S.state.stats.rant = 77; S.hud.render();
      T.equal(val.textContent, '77%', 'render() jumps');
    }));

    T.it('HUD: reduced motion shows the number at once', withEnv(async function () {
      S.hud.render();
      S.applyFx({ shock: 30 });
      T.equal(document.querySelector('.stat[data-k="shock"] .val').textContent, '40%');
    }, { motion: 'reduced' }));

    T.it('HUD: the MOPED counter stamps when it goes up, and only then', withEnv(async function () {
      S.hud.render();
      var ic = function (k) { return document.querySelector('.stat[data-k="' + k + '"] .ic'); };
      var n = function (k) { return ic(k).getAnimations ? ic(k).getAnimations().length : 0; };
      S.applyFx({ moped: 1 });
      T.assert(n('moped') > 0, 'stamp animation on the icon');
      await A.clock.advance(600);
      T.equal(document.querySelector('.stat[data-k="moped"] .val').textContent, '1/3');
      T.equal(n('moped'), 0, 'stamp finished');
      S.applyFx({ rant: 5 });
      T.equal(n('rant'), 0, 'other stats do not stamp');
    }));

    T.it('e-bike arrival: Plonka is held hidden between the wipe and the ride, then released', withEnv(async function () {
      S.setFlags({ name: 'T', table: 7 });
      E.setScene('table', { trans: 'cut', force: true });
      E.setCast({ geeza: 'neutral', pike: 'happy' }, false, { ctx: 'instant', ms: 0 });
      await A.clock.advance(300);
      E.go('c1_plonka');
      var sawHidden = false, visibleAtRest = 0;
      for (var i = 0; i < 90; i++) {
        await A.clock.advance(25);
        var sl = E.el.slots.plonka;
        if (!sl || !R.get('plonka')) continue;
        if (sl.classList.contains('await-enter')) sawHidden = true;
        else if (!sl.style.transform && !R.get('plonka').walk && i < 40) visibleAtRest++;
      }
      T.assert(sawHidden, 'held back until the clip started');
      T.assert(!E.el.slots.plonka.classList.contains('await-enter'), 'released');
      T.equal(visibleAtRest, 0, 'never shown at rest before the ride');
    }));

    T.it('perf budget (11.3): the MOPED finale stays within 30 tracked WAAPI animations and 8 ticker tweens', withEnv(async function () {
      E.setScene('table', { trans: 'cut', force: true });
      E.setCast({ geeza: 'neutral', pike: 'happy', plonka: 'bliss|glass' }, false, { ctx: 'instant', ms: 0 });
      await A.clock.advance(300);
      var run = S.clips.run('moped', { t: 'x', finale: true }, { scope: E.scope('t') }), w = 0, tk = 0;
      for (var i = 0; i < 180 && !run.done; i++) { await A.clock.advance(50); w = Math.max(w, A.debug.waapi().length); tk = Math.max(tk, A.debug.ticker()); }
      T.assert(w <= 30, 'WAAPI peak ' + w);
      T.assert(tk <= 8, 'ticker peak ' + tk);
      T.assert(!document.querySelector('[style*="will-change"]'), 'no inline will-change');
      run.cancel();
    }));

    T.it('c1_pike: the stumble thud is a keep sfx (fires even when the line is advanced quickly)', function () {
      var n = S.story.nodes.c1_pike, found = null;
      n.lines.forEach(function (l) { [].concat(l.anim || []).forEach(function (st) { if (st && st.do === 'sfx' && st.sfx === 'thud') found = st; }); });
      T.assert(found && found.keep === true, 'thud has keep: true');
    });
  });
})(window.Spooms, window.T);
