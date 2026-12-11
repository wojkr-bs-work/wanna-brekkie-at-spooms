/* Flashback 2 set-piece: Plonka's "Full Tom Cruise" front flip, straight into the Christmas tree (ANIMATION_PLAN.md 9.2).
   Run-up (run style, a squeak per footfall, the stick flung off and clattering), a crouch, then the flip along the same arc as the
   Phase 1 version (same key positions and timing) with the legs tucked and 400 degrees of rotation, a motion trail (S.fx.trail),
   and the impact: crash + thud (keep), flash, shake('l'), the tree's spring wobble, baubles / needles / the star, a lime CRUNCH!,
   Geeza and Pike jump shocked. A 1000 ms hold (a tap skips it), then the cut to `xmasCrash` with a short white flash.
   End state is identical to before: scene xmasCrash, Plonka gone from the cast (committed at the impact).
   Labels: start, runup, flip, apex, impact, hold, end.
   Order: Plonka runs up, crouches and visibly spins along the arc into the tree FIRST; only at the impact (after the spin) do the
   debris and the lime CRUNCH! burst appear.
   Set-piece motion (S.anim.setPieceMotion(), not the OS setting): 'full' plays all of it; 'gentle' (Calm mode On) keeps the run-up,
   the crouch and the spin but drops the camera push, the motion trail, the flashes, the shake and the tree's wobble. */
window.Spooms = window.Spooms || {};
(function (S) {
  'use strict';

  var A = S.anim;
  var EASE = 'cubic-bezier(.45,.05,.55,.95)';
  var FLIP_MS = 1250;

  function smooth(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }

  S.clips.define('xmasFlip', xmasFlip, { setPiece: true });
  async function xmasFlip(ctx) {
    var E = S.engine, K = S.rig.kit, el = E.el;
    function ok() { return ctx.alive(); }
    ctx.cleanup(function () { S.stage.cam('reset', { ms: 0 }); });
    ctx.label('start');
    E.setExpr('plonka', 'shocked');
    var r = S.rig.get('plonka'), mover = r && r.mover, svg = r && r.svg;
    var tree = el.scene.querySelector('#xtree');
    if (!r || !svg || !tree || !mover.animate) {          // nothing to animate (no rig / no tree / no Web Animations): go straight to the aftermath
      E.setScene('xmasCrash');
      E.setCast({ plonka: null }, true);
      return;
    }
    S.rig.silence('plonka');
    var gentle = ctx.gentle();
    var treeAt = (S.stage.marks() || {}).tree || { x: 580, y: 326 };

    {
      // ---- run-up: a short dash at the tree (leather squeaks come with the run walk), the stick flung off
      ctx.label('runup');
      if (!gentle) ctx.cam({ zoom: 1.05, on: 'tree', ms: 700, keep: true });
      var rest = K.restX('plonka'), toX = rest + (treeAt.x - rest) * 0.4;
      var stickEl = r.parts && r.parts.stick, g = S.rig.geom('plonka');
      var run = S.rig.walk('plonka', { x: toX }, { style: 'run', ms: 480, scope: ctx.scope });
      if (stickEl && g) {
        A.after(260, function () {
          if (!ctx.alive() || !stickEl.parentNode) return;
          K.put(stickEl, 'opacity', 0);
          var from = S.rig.toStage('plonka', [160, 306]), to = S.rig.toStage('plonka', [245, 380]);
          if (from && to) {
            ctx.fx.arc({
              from: from, to: to, ms: 520, jitter: 0, peak: 50, peakVar: 0, spin: [200, 560],
              item: function () { return '<svg viewBox="140 216 44 182" width="' + Math.round(44 * g.k) + '" height="' + Math.round(182 * g.k) + '" style="overflow:visible">' + stickEl.innerHTML + '</svg>'; },
              onLand: function () { ctx.sfx('thud'); ctx.sfx('tick', { delay: 90 }); }
            });
          }
        }, ctx.scope, { bg: true, label: 'stick-fling' });
      }
      await ctx.await(run);
      if (!ok()) return;
    }

    // rects in unzoomed stage pixels (S.stage.rectOf undoes the camera); measured now, at rest, before the crouch
    var sr = { left: 0, top: 0, height: S.stage.size().h }, pr = S.stage.rectOf(svg), tr = S.stage.rectOf(tree);
    var ix = tr.left - sr.left + tr.width * 0.5, iy = tr.top - sr.top + tr.height * 0.5;
    var dx = (tr.left + tr.width * 0.5) - (pr.left + pr.width / 2), dy = (tr.top + tr.height * 0.5) - (pr.top + pr.height / 2), up = -sr.height * 0.42;
    var trailRun = null;

    {
      // ---- anticipation: crouch, arms up
      r.pose({ L: 'up2', R: 'up2' }, { ms: 140 });
      await ctx.await(A.js(function (p) { K.chSet(r, 'flipPre', 'mover', { sy: 1 - 0.12 * p, sx: 1 + 0.04 * p }); }, { ms: 140, ease: 'out', scope: ctx.scope, label: 'crouch' }));
      await ctx.sleep(60);
      K.chDrop(r, 'flipPre');
      if (!ok()) return;

      // ---- the flip: the mover travels the arc (same keys as before), the legs tuck, the body turns 400 degrees
      ctx.label('flip');
      var frames = [
        { transform: 'translate(0,0) rotate(0deg) scale(1)', offset: 0 },
        { transform: 'translate(' + dx * 0.08 + 'px,6px) rotate(0deg) scale(1.02,.9)', offset: 0.14 },
        { transform: 'translate(' + dx * 0.35 + 'px,' + up + 'px) rotate(150deg) scale(.95)', offset: 0.45 },
        { transform: 'translate(' + dx * 0.7 + 'px,' + (up * 0.7) + 'px) rotate(300deg) scale(.85)', offset: 0.7 },
        { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(400deg) scale(.55)', offset: 1 }
      ];
      mover.style.transformOrigin = '50% 50%';
      if (!gentle) trailRun = ctx.fx.trail(svg, { n: 3, delays: [70, 140, 210], opacity: [0.32, 0.24, 0.16], keyframes: frames, ms: FLIP_MS, ease: EASE });
      r.pose({ L: 'tuck', R: 'tuck' }, { ms: 150 });
      A.js(function (p) {
        var t = smooth(Math.min(p / 0.22, (1 - p) / 0.25));
        K.chSet(r, 'flip', 'legL', { rot: 68 * t }); K.chSet(r, 'flip', 'legR', { rot: 68 * t });
      }, { ms: FLIP_MS, ease: 'linear', scope: ctx.scope, bg: true, label: 'tuck' });
      ctx.sfx('whoosh');
      ctx.sfx('squeak', { delay: 120 });
      A.after(FLIP_MS * 0.45, function () { ctx.label('apex'); }, ctx.scope, { bg: true, label: 'apex' });
      await ctx.await(A.tween(mover, frames, { ms: FLIP_MS, ease: EASE, fill: 'forwards', scope: ctx.scope, label: 'flip' }));
      if (!ok()) return;
      ctx.label('apex');
    }

    // ---- IMPACT: Plonka is gone for good (committed to the cast first), the tree takes it
    ctx.label('impact');
    mover.style.opacity = '0';
    if (trailRun) trailRun.clear();
    K.chDrop(r, 'flip');
    E.setCast({ plonka: null }, true, { exitInstant: true });
    ctx.sfx('crash', { keep: true });
    ctx.sfx('thud', { keep: true });
    if (!gentle) { ctx.flash({}); ctx.shake('l'); }
    // the tree springs back about its base: +-8 degrees decaying over 700 ms
    if (!gentle) A.js(function (p) {
      var a = p >= 1 ? 0 : 8 * Math.exp(-4.5 * p) * Math.cos(p * 14);
      tree.setAttribute('transform', a ? 'rotate(' + a.toFixed(2) + ' ' + treeAt.x + ' ' + (treeAt.y + 22) + ')' : '');
    }, { ms: 700, ease: 'linear', scope: ctx.scope, bg: true, vestibular: true, label: 'tree-wobble' });
    var at = { sx: ix, sy: iy };
    ctx.fx.particles({ at: at, kind: 'bauble', n: 8 });
    ctx.fx.particles({ at: at, kind: 'needle', n: 8 });
    ctx.fx.particles({ at: at, kind: 'star', n: 1, y: tr.top - sr.top + 10 });
    ctx.fx.burst({ at: at, text: 'CRUNCH!', color: '#7CFC00' });
    E.setExpr('geeza', 'shocked'); E.setExpr('pike', 'shocked');
    E.jump('geeza'); E.jump('pike');

    // ---- hold, then the cut to the aftermath
    ctx.label('hold');
    await ctx.sleep(1000);
    if (!ok()) return;
    var cut = E.setScene('xmasCrash', { trans: 'cut', scope: ctx.scope });
    if (cut) await ctx.await(cut);
    if (!gentle) ctx.flash({ ms: 120 });
    ctx.cam('reset', { keep: true });
    ctx.label('end');
  }

  S.events.xmasFlip = S.clips.asEvent('xmasFlip');
})(window.Spooms);
