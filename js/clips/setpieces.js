/* Set-piece building blocks (ANIMATION_PLAN.md 8.3, 9.3 to 9.6). Nothing here changes the story by itself: js/story/* does not call
   these yet (Phase 7 does). Loads after js/clips/core.js.

   Clips (S.clips.run(name, opts) or { do: 'clip', name }):
     ebikeIn   { from, ms }      (the outside pigeon flutters off first) Plonka rides in on the e-bike: wheels spin, a glide that brakes late with a small overshoot, legs
                                 still, the battery pulses, `bell` when he stops (that is the `ride` walk style in js/rig.js)
     ebikeOut  { to, ms }        and rides off (default 2600 ms, `bell` at the start): "fifteen and a half miles an hour"
     duck      { hold, drop }    Pike's duck: tongs pop into his mouth, he waddles to the buffet mark and back, the beak snaps with a
                                 quack each time (tongsTop / tongsBottom swing about the hinge)
     ramsay    { hold }          Geeza's rant: push in, spit, the walk to Plonka, two slices of toast at his ears, the snap on his
                                 head, then "A man of taste": smug, the toast falls, Geeza walks back
     monsterRitual { }           the Monster glass pops into Plonka's hand, the ice rattles, fizz sparkles, "the good cold": a sigh,
                                 bliss, cold vapour, a condensation drip, then the glass rolls across his forehead once
     fruitShoots { }             twelve Fruit Shoots rain onto the table (table item `rain`)
   Step:  { do: 'table', item, how }  item: mugL | mugR | plate | ketchup | brown | mayo | tableNo | monster | ice | rain
                                      how:  pop | topple | slide | rain | fill | remove
     The new state is committed to S.state.stage.items first (presentational only), then animated; S.scenes.tableItems draws the
     committed states, so a scene change or a resume shows the table as it was left.
   S.table.run(item, how, { scope, ms }) is the same thing as a function; S.setpieces holds the helpers (jaws, toastPair). */
window.Spooms = window.Spooms || {};
(function (S) {
  'use strict';

  var A = S.anim;
  var HOWS = ['pop', 'topple', 'slide', 'rain', 'fill', 'remove'];
  function n2(v) { return Math.round(v * 100) / 100; }
  function ok(ctx) { return ctx.alive(); }
  function K() { return S.rig.kit; }

  /* ---------- table items ---------- */
  function itemsState() {
    var st = S.state;
    if (!st.stage || typeof st.stage !== 'object') st.stage = { pos: {}, items: {}, light: 'normal' };
    if (!st.stage.items || typeof st.stage.items !== 'object') st.stage.items = {};
    return st.stage.items;
  }
  function root() { return typeof document !== 'undefined' ? document.getElementById('table-front') : null; }
  function grp(name) { var r = root(); return r && r.querySelector ? r.querySelector('[data-item="' + name + '"]') : null; }
  function setT(g, t) { if (!g) return; if (t) g.setAttribute('transform', t); else g.removeAttribute('transform'); }
  function bounce(t) {                                   // ease-out bounce 0..1
    if (t < 1 / 2.75) return 7.5625 * t * t;
    if (t < 2 / 2.75) { t -= 1.5 / 2.75; return 7.5625 * t * t + 0.75; }
    if (t < 2.5 / 2.75) { t -= 2.25 / 2.75; return 7.5625 * t * t + 0.9375; }
    t -= 2.625 / 2.75; return 7.5625 * t * t + 0.984375;
  }
  /* js tween that also lands on its end state when cancelled (the table must never be left half-moved) */
  function tw(fn, o) {
    var h = A.js(fn, o);
    if (!h.done) h._on.push(function () { if (h.kind === 'cancelled') { try { fn(1); } catch (e) { /* ignore */ } } });
    return h;
  }

  function runItem(item, how, o) {
    o = o || {};
    var sc = o.scope || (S.engine && S.engine.scope ? S.engine.scope('table') : A.scope('table'));
    var items = itemsState(), reduced = A.motion !== 'full', bg = !!o.bg, sfx = function (nm, opt) { if (!reduced) K().playSfx(nm, opt); };
    var base = S.scenes.itemBase[item];
    function T(fn, ms, ease, extra) { return tw(fn, Object.assign({ ms: ms, ease: ease || 'out', scope: sc, bg: bg, label: 'table:' + item + ':' + how }, extra)); }

    if (how === 'rain') {
      items.rain = 'on';
      var gs = []; for (var i = 0; i < S.scenes.shoots; i++) gs.push(grp('shoot' + i));
      var hs = gs.map(function (g, i) {
        var p = S.scenes.shootAt(i);
        return A.seq([function () { return A.wait(i * 60, sc, { bg: bg }); }, function () {
          if (g) g.setAttribute('opacity', reduced ? '0' : '1');
          sfx('clink', { vol: 0.3, rate: 0.8 + (i % 5) * 0.12 });
          return T(function (q) {
            if (!g) return;
            if (reduced) { g.setAttribute('opacity', String(n2(q))); return; }
            var y = q >= 1 ? 0 : -150 * (1 - bounce(q));
            g.setAttribute('transform', 'translate(' + p.x + ' ' + n2(p.y + y) + ') rotate(' + p.r + ')');
          }, reduced ? 200 : 380, 'linear');
        }], sc, { bg: bg });
      });
      return A.par(hs, sc, { bg: bg, label: 'table:rain' });
    }

    if (!base) return A.done('table');
    var g = grp(item);
    if (how === 'remove') {
      items[item] = 'off';
      if (S.ambient) S.ambient.refresh();                // a removed mug stops steaming
      return T(function (q) {
        if (!g) return;
        if (q >= 1) { g.setAttribute('display', 'none'); g.removeAttribute('transform'); g.removeAttribute('opacity'); return; }
        if (reduced) g.setAttribute('opacity', String(n2(1 - q)));
        else setT(g, 'translate(' + base[0] + ' ' + base[1] + ') scale(' + n2(1 - q) + ') translate(' + (-base[0]) + ' ' + (-base[1]) + ')');
      }, 120, 'in');
    }
    if (how === 'pop') {
      delete items[item];
      if (g) { g.removeAttribute('display'); }
      sfx('clink');
      return T(function (q) {
        if (!g) return;
        if (q >= 1) { g.removeAttribute('transform'); g.removeAttribute('opacity'); return; }
        if (reduced) { g.setAttribute('opacity', String(n2(q))); return; }
        var s = q < 0.6 ? 1.15 * (q / 0.6) : 1.15 - 0.15 * ((q - 0.6) / 0.4);
        setT(g, 'translate(' + base[0] + ' ' + base[1] + ') scale(' + n2(Math.max(0.01, s)) + ') translate(' + (-base[0]) + ' ' + (-base[1]) + ')');
      }, 260, 'linear');
    }
    if (how === 'topple') {
      items[item] = 'toppled';
      var pv = item === 'brown' ? S.scenes.toppleAt : [base[0] + 7, base[1]], pd = item === 'brown' ? grp('puddle') : null;
      sfx('thud');
      var hh = [T(function (q) {
        if (!g) return;
        if (q >= 1 || reduced) { g.setAttribute('transform', 'rotate(90 ' + pv[0] + ' ' + pv[1] + ')'); return; }
        g.setAttribute('transform', 'rotate(' + n2(90 * bounce(q)) + ' ' + pv[0] + ' ' + pv[1] + ')');
      }, reduced ? 1 : 450, 'linear')];
      if (pd) {
        hh.push(A.seq([function () { return A.wait(reduced ? 0 : 300, sc, { bg: bg }); }, function () {
          return T(function (q) { pd.setAttribute('transform', 'translate(326 80) scale(' + n2(q) + ' 1)'); }, reduced ? 250 : 700, 'out');
        }], sc, { bg: bg }));
      }
      return A.par(hh, sc, { bg: bg, label: 'table:topple' });
    }
    if (how === 'slide') {
      items[item] = 'slid';
      return T(function (q) { setT(g, 'translate(' + n2(36 * q) + ' 0)'); if (q >= 1) setT(g, 'translate(36 0)'); }, reduced ? 1 : 350, 'out');
    }
    if (how === 'fill') {
      items[item] = 'full';
      var f = g && g.querySelector ? g.querySelector('[data-part="fill"]') : null;
      return T(function (q) { if (f) f.setAttribute('opacity', String(n2(q))); }, reduced ? 200 : 450, 'out');
    }
    return A.done('table');
  }

  S.table = { run: runItem, HOWS: HOWS, items: itemsState };
  A.steps.define('table', function (st, ctx) {
    var how = st.how || 'pop';
    return runItem(st.item, st.item === 'rain' ? 'rain' : how, { scope: ctx.scope, bg: ctx.bg });
  }, {
    when: 'with',
    check: function (st, report) {
      var names = S.scenes.itemNames.concat(['rain']);
      if (!st.item || names.indexOf(st.item) < 0) report('table step needs an item: ' + names.join(' | '));
      if (st.how && HOWS.indexOf(st.how) < 0) report('table how must be ' + HOWS.join(' | '));
    }
  });

  /* ---------- helpers ---------- */
  /* Snap the tongs: the two jaws swing +-7 degrees about the hinge, with a quack at each opening. */
  function jaws(ctx, r, times, per) {
    var items = [];
    per = per || 260;
    for (var i = 0; i < times; i++) {
      items.push(function () {
        K().playSfx('quack');
        return A.js(function (p) {
          var b = Math.sin(Math.PI * p);
          K().chSet(r, 'jaws', 'tongsTop', { rot: -7 * b }); K().chSet(r, 'jaws', 'tongsBottom', { rot: 7 * b });
          if (p >= 1) K().chDrop(r, 'jaws');
        }, { ms: per, ease: 'linear', scope: ctx.scope, bg: true, label: 'jaws' });
      });
      items.push(function () { return A.wait(per * 0.5, ctx.scope, { bg: true }); });
    }
    return A.seq(items, ctx.scope, { bg: true, label: 'quacks' });
  }
  /* Two slices of toast held at Plonka's ears: pop in, and later fall. */
  function toastPair(ctx) {
    var nodes = [], lay = document.getElementById('fx');
    ['earL', 'earR'].forEach(function (part, i) {
      var p = S.fx.px('plonka.' + part), d = document.createElement('div');
      d.className = 'fx-item';
      d.innerHTML = S.fx.items.toast();
      d.style.left = n2(p.x + (i ? 12 : -12)) + 'px'; d.style.top = n2(p.y) + 'px';
      lay.appendChild(d);
      ctx.scope.adopt(d);
      nodes.push(d);
      A.tween(d, [{ transform: 'translate(-50%,-50%) scale(0)' }, { transform: 'translate(-50%,-50%) scale(1.2)', offset: 0.6 }, { transform: 'translate(-50%,-50%) scale(1)' }],
        { ms: 220, ease: 'out', fill: 'forwards', scope: ctx.scope, bg: true, label: 'toast-pop' });
    });
    return {
      nodes: nodes,
      drop: function () {
        nodes.forEach(function (d, i) {
          var h = A.tween(d, [{ transform: 'translate(-50%,-50%) rotate(0deg)', opacity: 1 }, { transform: 'translate(-50%,-50%) translate(' + (i ? 20 : -20) + 'px,140px) rotate(' + (i ? 200 : -200) + 'deg)', opacity: 0 }],
            { ms: 500, ease: 'in', fill: 'forwards', scope: ctx.scope, bg: true, label: 'toast-fall' });
          h.finished.then(function (r) { if (!r || !r.cancelled) d.remove(); });
        });
        ctx.sfx('thud');
      }
    };
  }
  S.setpieces = { jaws: jaws, toastPair: toastPair };

  /* ---------- clips ---------- */
  S.clips.define('ebikeIn', async function (ctx, o) {
    var E = S.engine;
    ctx.label('start');
    if (!E.getCast().plonka) E.setCast({ plonka: 'smug|ebike' }, true, { ctx: 'instant' });
    if (S.ambient) S.ambient.actor('pigeon').do('flutter', { bg: true });          // the pigeon flutters off (if there is one)
    await ctx.await(S.rig.enter('plonka', { from: o.from || 'right', style: 'ride', ms: o.ms || 1600, scope: ctx.scope, bg: false }));
    ctx.label('end');
  }, {
    /* the scene wipe places Plonka at rest; he stays hidden until the ride starts (S.rig.enter lifts .await-enter) */
    prepare: function () { var r = S.rig.get('plonka'); if (r && r.slot) r.slot.classList.add('await-enter'); }
  });
  S.clips.define('ebikeOut', async function (ctx, o) {
    var E = S.engine, r = S.rig.get('plonka');
    ctx.label('start');
    if (!r || !E.getCast().plonka) return;
    var c = {}; c.plonka = null;
    E.setCast(c, true, { exitTo: o.to || 'right', exitStyle: 'ride', exitScope: ctx.scope, exitBg: false, exitMs: o.ms || 2600 });
    await ctx.await(r.exiting);
    ctx.label('end');
  });

  S.clips.define('duck', async function (ctx, o) {
    var E = S.engine, r = S.rig.get('pike');
    if (!r) return;
    ctx.label('start');
    E.setProp('pike', 'tongs', 'pop');
    await ctx.sleep(320);
    if (!ok(ctx)) return;
    ctx.label('out');
    jaws(ctx, r, 2);
    await ctx.await(S.rig.walk('pike', 'buffet', { style: 'waddle', ms: 1200, scope: ctx.scope }));
    if (!ok(ctx)) return;
    ctx.label('buffet');
    await ctx.sleep(o.hold != null ? o.hold : 400);
    if (!ok(ctx)) return;
    ctx.label('back');
    jaws(ctx, r, 1);
    await ctx.await(S.rig.walk('pike', 'home', { style: 'waddle', ms: 1200, scope: ctx.scope }));
    if (!ok(ctx)) return;
    if (o.drop) E.setProp('pike', '', 'drop');
    ctx.label('end');
  });

  S.clips.define('ramsay', async function (ctx, o) {
    var E = S.engine, g = S.rig.get('geeza'), p = S.rig.get('plonka');
    if (!g || !p) return;
    ctx.cleanup(function () { S.stage.cam('reset', { ms: 0 }); });
    ctx.label('start');
    E.setExpr('geeza', 'rant');
    ctx.cam({ zoom: 1.12, on: 'geeza.head', ms: 700, keep: true });
    await ctx.sleep(500);
    if (!ok(ctx)) return;
    ctx.label('rant');
    ctx.shake('s');
    ctx.fx.spit({ at: 'geeza.mouth', dir: 1 });
    await ctx.sleep(260);
    ctx.fx.spit({ at: 'geeza.mouth', dir: 1 });
    await ctx.sleep(300);
    if (!ok(ctx)) return;
    ctx.label('toast');
    var rest = K().restX('geeza'), pr = K().restX('plonka');
    var walkIn = S.rig.walk('geeza', { x: rest + (pr - rest) * 0.08 }, { ms: 500, scope: ctx.scope });
    g.pose({ L: 'toast', R: 'toast' }, { ms: 250 });
    await ctx.await(walkIn);
    var toast = toastPair(ctx);
    ctx.cam({ zoom: 1.25, on: 'plonka.head', ms: 120, ease: 'snap', keep: true });
    await ctx.sleep(o.hold != null ? o.hold : 900);
    if (!ok(ctx)) return;
    ctx.label('taste');
    E.setExpr('plonka', 'smug');
    p.look(null);
    await ctx.sleep(500);
    ctx.cam('reset', { keep: true });
    toast.drop();
    g.pose({ L: 'down', R: 'down' }, { ms: 250 });
    await ctx.await(S.rig.walk('geeza', 'home', { ms: 500, scope: ctx.scope }));
    E.setExpr('geeza', 'deadpan');
    ctx.label('end');
  });

  S.clips.define('monsterRitual', async function (ctx) {
    var E = S.engine, r = S.rig.get('plonka'), k = K();
    if (!r) return;
    ctx.label('pop');
    E.setProp('plonka', 'glass', 'pop');
    await ctx.sleep(300);
    if (!ok(ctx)) return;
    // ice rattle, fizz
    ctx.sfx('clink', { delay: 0 }); ctx.sfx('clink', { delay: 130 }); ctx.sfx('clink', { delay: 260 });
    ctx.await(A.js(function (p) { k.chSet(r, 'rattle', 'propR', p >= 1 ? null : { x: 1.4 * Math.sin(p * 44) * (1 - p), y: 0.8 * Math.cos(p * 37) * (1 - p) }); }, { ms: 400, ease: 'linear', scope: ctx.scope, bg: true, label: 'ice-rattle' }));
    ctx.sfx('fizz');
    ctx.fx.sparkle({ at: 'plonka.handR', n: 6, color: '#caff7a' });
    await ctx.sleep(600);
    if (!ok(ctx)) return;
    ctx.label('ahh');
    ctx.gesture('plonka', 'sigh');
    E.setExpr('plonka', 'bliss');
    ctx.fx.steam({ at: 'plonka.handR', color: '#cfe8ff', n: 5 });
    var h = k.chSet ? S.fx.px('plonka.handR') : null;
    if (h) ctx.fx.drip({ at: { sx: h.x - 4, sy: h.y - 18 }, dist: 22 });
    await ctx.sleep(1500);
    if (!ok(ctx)) return;
    ctx.label('roll');
    await ctx.await(ctx.gesture('plonka', 'i:roll', { bg: false }));
    ctx.label('end');
  });

  S.clips.define('fruitShoots', async function (ctx) {
    ctx.label('start');
    await ctx.await(runItem('rain', 'rain', { scope: ctx.scope }));
    ctx.label('end');
  });
  /* The secret ending's waiter (Phase 7): the same grim rig as the MOPED waiter, kept on stage across the three lines.
     beat: enter (shuffles in, stops, looks at Geeza) | talk (the mouth opens once per character of "...MOPED....") |
           smile (a slow 1500 ms morph grim -> smile, a spotlight, a single ding, everyone jumps) | leave. */
  S.clips.define('waiterBeat', async function (ctx, o) {
    var beat = o.beat || 'enter', E = S.engine, w = ctx.actor('waiter'), CAST = ['geeza', 'pike', 'plonka'];
    if (!w) return;
    var r = w.rig, k = K();
    ctx.label('start');
    if (beat === 'enter') {
      ctx.light('dim', { ms: 300 });
      await ctx.await(w.enter({ from: 'right', style: 'shuffle', ms: 900 }));
      if (!ok(ctx)) return;
      w.look('left', { ms: 200 });
    } else if (beat === 'talk') {
      var chars = '...MOPED....'.split('');
      r.push = r.push || 0.16;
      for (var i = 0; i < chars.length; i++) {
        var dot = chars[i] === '.';
        await ctx.await(A.js(function (p) { r.talkOpen = p >= 1 ? 0 : Math.sin(Math.PI * p) * (dot ? 0.45 : 1); k.renderMouth(r); },
          { ms: 85, ease: 'linear', scope: ctx.scope, bg: true, label: 'waiter-mouth' }));
        if (!ok(ctx)) return;
      }
      r.talkOpen = 0; k.renderMouth(r);
    } else if (beat === 'smile') {
      ctx.label('smile');
      r.expr('happy', { ms: ctx.skipping() ? 0 : 1500 });                 // the actor's smile is the rig's happy mouth, morphed slowly
      ctx.light('spot:waiter', { ms: 500 });
      await ctx.sleep(900);
      if (!ok(ctx)) return;
      ctx.sfx('ding', { keep: true });
      CAST.forEach(function (n) { if (E.getCast()[n]) ctx.jump(n); });
      await ctx.sleep(700);
    } else if (beat === 'leave') {
      w.exit({ ms: 1200, style: 'shuffle' });
    }
    ctx.label('end');
  });
})(window.Spooms);
