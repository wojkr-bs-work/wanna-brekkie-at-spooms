/* The running gag: the grim waiter hurls bottles into the glass bin by the table. "MOPED...."
   Phase 5 timeline (ANIMATION_PLAN.md 9.1): the light dims, the waiter (a rig actor with a shuffle walk and a crate heave) shuffles in,
   the cast glance at him, he heaves, the bottles arc into the bin (6; the finale throws 9 with a slow-motion last one), and at the
   first landing everything happens at once (crash, shake, flash, CRASH! burst, glass, staggered flinches, a small camera snap to the
   bin). Then THE LOOK (pupils and brows morph in place), the waiter leaves in the background, the camera resets, the look line, the
   finale choice, the same stat effect at the same moment (before the big MOPED line), the big line with a push on Geeza under a spot,
   and the final expressions.

   Same as the Phase 1 version: the lines, the four finale options, flags.finalMoped, S.applyFx({ moped: 1 }) before the big line,
   the final expressions (geeza deadpan, the others annoyed), the crash sound (keep: plays once even when skipped).
   The player can't skip it: taps do nothing until the look line (unskippable below). Labels tests can skip to: enter, throw, impact, drops, look, line, end.
   Set-piece motion (S.anim.setPieceMotion(), not the OS setting): 'full' plays all of it; 'gentle' (Calm mode On) keeps the waiter, the
   bottles, the burst and the drops but drops the shake, flash, camera snap and flinches; the look stays.
   The CRASH! burst is small and sits over the waiter's head (not over the cast or the bottles). After the throw and the crash the
   waiter drops two more bottles slowly, one by one, into the bin (label 'drops'), then the look. */
window.Spooms = window.Spooms || {};
(function (S) {
  'use strict';

  var A = S.anim;
  var DEFAULT_LOOK = 'The waiter shuffles off. No remorse. Three heads turn. Deep, profound disapproval.';
  var FINALE = ['MOPED.', 'MOPED....', 'MOPED.............', 'M. O. P. E. D.'];
  var CAST = ['geeza', 'pike', 'plonka'];
  var DROP_MS = 720, DROP_PAUSE = 500;

  S.clips.define('moped', moped, { setPiece: true, unskippable: true });   // the joke needs the bottles: taps can't skip it
  async function moped(ctx, line) {
    var E = S.engine, big = !!line.finale, gentle = ctx.gentle();
    ctx.drops = [];
    function ok() { return ctx.alive(); }
    function present() { var c = E.getCast(); return CAST.filter(function (n) { return !!c[n]; }); }
    ctx.cleanup(function () { S.stage.light('normal', { ms: 0 }); S.stage.cam('reset', { ms: 0 }); });

    // ---- enter: the light dims, the waiter shuffles in, the cast glance at him
    ctx.label('enter');
    ctx.light('dim', { ms: 300 });
    var w = ctx.actor('waiter');
    if (w) await ctx.await(w.enter({ from: 'right', style: 'shuffle', ms: 900 })); else await ctx.sleep(900);
    if (!ok()) return;
    present().forEach(function (n, i) {
      A.after(i * 90, function () { ctx.look(n, 'right', { ms: 120 }); }, ctx.scope, { bg: true, label: 'glance-at-waiter' });
    });
    await ctx.sleep(300);
    if (!ok()) return;

    // ---- throw: he heaves the crate, the bottles go up and over
    ctx.label('throw');
    if (w) w.gesture('heave', { bg: true });
    await ctx.sleep(240);
    if (!ok()) return;
    var flights = ctx.fx.arcs({
      from: 'waiter.crate', to: 'bin.mouth', n: big ? 9 : 6, stagger: 75, ms: 540, spin: [200, 430], item: 'bottle', slowLast: big,
      onLand: function (i) { if (i > 0 && ctx.alive()) ctx.fx.particles({ at: 'bin.mouth', kind: 'glass', n: i === (big ? 8 : 5) && big ? 6 : 2 }); }
    });
    ctx.last = flights;

    // ---- impact: the first bottle lands
    await flights.impact;
    if (!ok()) return;
    ctx.label('impact');
    ctx.sfx('crash', { keep: true });
    if (!gentle) { ctx.shake('m'); ctx.flash({ color: '#fff8d0', ms: 200 }); }
    ctx.fx.burst({ at: 'waiter.head', above: true, text: 'CRASH!', color: '#ffd23f' });
    ctx.fx.particles({ at: 'bin.mouth', kind: 'glass', n: 12 });
    if (!gentle) {
      ctx.stagger(70, present().map(function (n) { return function () { return ctx.gesture(n, 'flinch'); }; }), { bg: true });
      ctx.cam({ zoom: 1.06, on: 'bin', ms: 160, ease: 'snap', keep: true });
    }
    await ctx.await(flights);
    await ctx.sleep(450);
    if (!ok()) return;

    // ---- drops: two more bottles, slowly, one at a time, from the crate into the bin
    ctx.label('drops');
    for (var d = 0; d < 2; d++) {
      var drop = ctx.fx.arcs({
        from: 'waiter.crate', to: 'bin.mouth', n: 1, ms: DROP_MS, jitter: 0, peak: 34, peakVar: 0, spin: [40, 90], item: 'bottle',
        onLand: function () { if (ctx.alive()) { ctx.sfx('clink'); ctx.fx.particles({ at: 'bin.mouth', kind: 'glass', n: 3 }); } }
      });
      ctx.drops.push(drop);
      await ctx.await(drop);
      if (!ok()) return;
      await ctx.sleep(DROP_PAUSE);
      if (!ok()) return;
    }

    // ---- the look: pupils and brows only, nothing re-rendered
    ctx.label('look');
    ctx.expr('geeza', 'lookR', 120); ctx.expr('plonka', 'lookL', 120); ctx.expr('pike', 'lookL', 120);
    await ctx.sleep(450);
    if (!ok()) return;
    ctx.expr('pike', 'lookR', 120);
    await ctx.sleep(450);
    if (!ok()) return;
    ctx.expr('pike', 'lookL', 120);
    if (w) w.exit({ ms: 1400, style: 'shuffle' });                // carries on in the background after the line, removed however it ends
    ctx.cam('reset', { keep: true });

    // ---- the look line, the finale choice, the stat effect, the big line
    ctx.label('line');
    await ctx.say({ t: line.look || DEFAULT_LOOK });
    if (!ok()) return;
    var say = 'MOPED....';
    if (line.finale) {
      var idx = await ctx.choose(FINALE.map(function (t) { return 'Geeza says: “' + t + '”'; }), function (i) { S.state.flags.finalMoped = i; });
      if (!ok()) return;
      say = FINALE[idx];
    }
    S.applyFx({ moped: 1 });
    ctx.cam({ zoom: 1.18, on: 'geeza.head', ms: 900, ease: 'inOut', keep: true });
    ctx.light('spot:geeza', { ms: 400 });
    await ctx.say({ s: 'geeza', e: 'deadpan', t: say, big: true });
    if (!ok()) return;
    ctx.cam('reset', { keep: true });
    ctx.light('normal', { ms: 300 });
    present().forEach(function (n) { ctx.expr(n, n === 'geeza' ? 'deadpan' : 'annoyed'); });
    ctx.label('end');
  }

  S.events.moped = S.clips.asEvent('moped');
})(window.Spooms);
