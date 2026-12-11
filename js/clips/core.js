/* S.clips: set-pieces with their own timeline logic (ANIMATION_PLAN.md 5.6, 9). Loads after js/engine.js and js/fx.js.

   A clip is  S.clips.define(name, async function (ctx, opts) { ... })  and runs through S.clips.run(name, opts, { scope }) or,
   from a story line, as an event:  S.events.moped = S.clips.asEvent('moped')  (the story keeps writing { event: 'moped' }), or as
   a step: { do: 'clip', name: 'moped', ...opts }.

   Clips are written in async style on top of S.anim: every wait / tween / step is a Handle on the clip's own sticky scope, so
   - a tap (engine skip) finishes everything running and later waits are instant until the clip reaches something that blocks
     (a line to read, a choice): sticky "skipping" fast-forward, exactly like the Phase 1 events;
   - sfx steps not yet fired are dropped when skipped unless marked keep (the crash still sounds once);
   - leaving the node / stop() cancels the scope: temporary nodes go, handles stop, ctx.cleanup() callbacks run.
   Labels (ctx.label('impact')) mark states a skip can stop at: run.skipTo('impact') fast-forwards to that label and then plays on
   normally, so "skip lands on a consistent state at every label" is testable.

   ctx: scope, opts, alive(), skipping(), reduced(), rand, stage, fx (S.fx bound to the clip scope),
        run(step) -> Handle|null, await(h) -> Promise, wait(ms) -> Handle, sleep(ms) -> Promise, seq/par/stagger(items), call(fn),
        label(name) / at(name) / reached(name) / skipTo(name), cleanup(fn) (runs only if the clip is cancelled),
        sfx(name, { keep, delay }), cam(spec | 'reset', o), light(level, o), shake(power), flash(o), expr(who | [who], e, ms),
        look(who, at, o), gesture(who, name, o), jump(who), rig(who), actor(name) -> { rig, enter, exit, walk, gesture, expr, look },
        cast() (names on stage), say(line) -> Promise (engine.showLine), choose(options, cb) -> Promise<index>. */
window.Spooms = window.Spooms || {};
(function (S) {
  'use strict';

  var A = S.anim;
  var registry = {};
  var FOREVER = 2000000000;           // < 2^31 ms, so setTimeout never fires it at once

  function warn(what, e) { if (typeof console !== 'undefined') console.warn('[clips] ' + what + ':', e && e.message ? e.message : e); }

  function makeCtx(name, scope, opts) {
    var E = S.engine, my = E ? E.token() : 0;
    var reached = {}, waiters = {}, skipTarget = null;
    var ctx = { name: name, opts: opts || {}, scope: scope, stage: S.stage, rand: A.rand, fx: S.fx.bind(scope) };

    ctx.alive = function () { return scope.alive && (!E || my === E.token()); };
    ctx.skipping = function () { for (var s = scope; s; s = s.parent) if (s.skipping) return true; return A.skipping(); };
    /* Set-piece clips (define(name, fn, { setPiece: true })) follow A.setPieceMotion() instead of the global level: 'full' | 'gentle' | 'off'. */
    ctx.piece = A.setPieceMotion();
    ctx.gentle = function () { return ctx.piece === 'gentle'; };
    ctx.reduced = function () { return registry[name] && registry[name].meta.setPiece ? ctx.piece !== 'full' : A.motion !== 'full'; };
    ctx.run = function (step) { return A.steps.run(step, { scope: scope }); };
    ctx.await = function (h) { return h && h.finished ? h.finished : Promise.resolve({}); };
    ctx.wait = function (ms, o) { return A.wait(ms, scope, o); };
    ctx.sleep = function (ms, o) { return A.wait(ms, scope, o).finished; };
    ctx.seq = function (items, o) { return A.seq(items, scope, o); };
    ctx.par = function (items, o) { return A.par(items, scope, o); };
    ctx.stagger = function (ms, items, o) { return A.stagger(ms, items, scope, o); };
    ctx.call = function (fn) { return function () { return fn(ctx); }; };

    /* labels */
    ctx.label = function (lb) {
      reached[lb] = true;
      (waiters[lb] || []).forEach(function (res) { res(); });
      delete waiters[lb];
      if (skipTarget === lb) { skipTarget = null; scope.skipping = false; }
    };
    ctx.reached = function (lb) { return !!reached[lb]; };
    ctx.at = function (lb) { return new Promise(function (res) { if (reached[lb]) res(); else (waiters[lb] = waiters[lb] || []).push(res); }); };
    ctx.skipTo = function (lb) {
      if (reached[lb]) return ctx.at(lb);
      skipTarget = lb;
      scope.skip();
      return ctx.at(lb);
    };

    /* run fn only when the clip is cancelled (the node was left, stop()); a normal end leaves the state as the clip set it */
    ctx.cleanup = function (fn) {
      var h = A.after(FOREVER, null, scope, { real: true, bg: true, skippable: false, label: 'cleanup' });
      h._on.push(function () { if (!scope.alive) { try { fn(); } catch (e) { warn('cleanup', e); } } });
      return h;
    };

    ctx.sfx = function (n, o) { o = o || {}; return A.steps.run({ do: 'sfx', sfx: n, keep: !!o.keep, delay: o.delay || 0 }, { scope: scope }); };
    ctx.cam = function (arg, o) {
      if (!S.stage) return null;
      if (arg === 'reset') return S.stage.cam('reset', Object.assign({ scope: scope, bg: true }, o));
      return S.stage.cam(Object.assign({ scope: scope, bg: true }, arg, o));
    };
    ctx.light = function (level, o) { return S.stage ? S.stage.light(level, Object.assign({ scope: scope, bg: true }, o)) : null; };
    ctx.shake = function (p, o) { return S.stage ? S.stage.shake(p || 'm', Object.assign({ scope: scope, bg: true }, o)) : null; };
    ctx.flash = function (o) { return S.stage ? S.stage.flash(Object.assign({ scope: scope, bg: true }, o)) : null; };
    ctx.cast = function () { return E ? Object.keys(E.getCast()) : []; };
    ctx.rig = function (who) { return S.rig.get(who); };
    ctx.expr = function (who, e, ms) {
      (Array.isArray(who) ? who : [who]).forEach(function (n) {
        if (E && E.getCast()[n]) E.setExpr(n, e, ms);
        else { var r = S.rig.get(n); if (r) r.expr(e, { ms: ms }); }
      });
    };
    ctx.look = function (who, at, o) { var r = S.rig.get(who); return r ? r.look(at, o) : null; };
    ctx.gesture = function (who, g, o) { return S.rig.gesture ? S.rig.gesture(g, who, Object.assign({ scope: scope, bg: true }, o)) : null; };
    ctx.jump = function (who) { return S.rig.jump(who, { scope: scope }); };

    /* actors: rigs outside the cast (the waiter). They are removed if the clip is cancelled; their own exit() removes them otherwise. */
    ctx.actor = function (nm, o) {
      var r = S.rig.actor ? S.rig.actor(nm, o) : null;
      if (!r) return null;
      if (!r._cleanup || r._cleanup.done) r._cleanup = ctx.cleanup(function () { S.rig.clear(nm); });
      var side = (o && o.exitSide) || 'right';
      var a = {
        rig: r, name: nm,
        enter: function (eo) { return S.rig.enter(nm, Object.assign({ from: side, scope: scope, bg: false }, eo)); },
        /* exit: walks off on the clip scope as a `keep` handle (it carries on after the clip's line ends); instant while skipping */
        exit: function (eo) { return S.rig.exit(nm, Object.assign({ to: side, scope: scope, bg: true, keep: true, instant: ctx.skipping() }, eo)); },
        walk: function (to, wo) { return S.rig.walk(nm, to, Object.assign({ scope: scope }, wo)); },
        gesture: function (g, go) { return S.rig.gesture(g, nm, Object.assign({ scope: scope, bg: false }, go)); },
        expr: function (e, eo) { return r.expr(e === 'smile' ? 'happy' : e, eo); },
        look: function (at, lo) { return r.look(at, lo); },
        part: function (p) { return r.part(p); }
      };
      return a;
    };

    /* talking: the engine's line and choice UI */
    ctx.say = function (line) {
      if (!E) return Promise.resolve();
      return E.showLine(typeof line === 'string' ? { t: line } : line);
    };
    ctx.choose = async function (options, cb) {
      if (!E) return -1;
      var list = options.map(function (o, i) { return { t: typeof o === 'string' ? o : o.t, i: i }; });
      var c = await E.showChoices(list);
      if (cb && ctx.alive()) cb(c.i, c);
      return c.i;
    };
    return ctx;
  }

  /* S.clips.run(name, opts, { scope }) -> { name, ctx, scope, promise, skipTo(label), skip(), cancel(), at(label), done } or null.
     With a parent scope (an event's line scope) the clip scope is its sticky child and the parent ends it; without one the run
     owns a scope and ends it when the clip finishes. */
  function run(name, opts, o) {
    o = o || {};
    var def = registry[name];
    if (!def) { warn('unknown clip', name); return null; }
    var E = S.engine, own = !(o.scope && o.scope.child), parent = own ? null : o.scope;
    var scope = (parent || (own && o.root ? o.root : null) || (E && E.scope && !o.standalone ? E.scope() : A.scope('clips'))).child('clip:' + name, { sticky: true });
    var ctx = makeCtx(name, scope, opts);
    var release = null;
    if (def.meta.setPiece && ctx.piece !== 'off') {            // the clip's lifetime reads as full motion (until its scope ends or is cancelled)
      release = A.piece(ctx.piece);
      var rh = A.after(FOREVER, null, scope, { real: true, bg: true, skippable: false, label: 'piece' });
      rh._on.push(release);
      ctx.release = release;
    }
    var r = { name: name, ctx: ctx, scope: scope, done: false };
    r.promise = (async function () {
      try { return await def.fn(ctx, opts || {}); }
      catch (e) { console.error('Clip failed (' + name + '):', e); }
      finally {
        r.done = true;
        if (release) release();
        if (own) scope.end();
      }
    })();
    r.skipTo = function (lb) { return ctx.skipTo(lb); };
    r.skip = function () { scope.skip(); };
    r.cancel = function () { scope.cancel(); };
    r.at = function (lb) { return ctx.at(lb); };
    return r;
  }

  function define(name, fn, meta) { registry[name] = { name: name, fn: fn, meta: meta || {} }; }

  S.clips = {
    define: define, run: run, registry: registry,
    names: function () { return Object.keys(registry); },
    /* prepare(anim): run meta.prepare of every clip step in a line's `anim` (the engine calls it when the line's cast is placed under a
       scene wipe), so a clip that walks a character in can keep him hidden until it starts instead of flashing him at rest. */
    prepare: function (anim) {
      (Array.isArray(anim) ? anim : anim ? [anim] : []).forEach(function (st) {
        var c = st && st.do === 'clip' ? registry[st.name] : null;
        try { if (c && c.meta.prepare) c.meta.prepare(st); } catch (e) { console.warn('[clips] prepare failed:', e); }
      });
    },
    /* undo every prepare (node start / stop): nobody stays hidden */
    unprepare: function () {
      var l = typeof document !== 'undefined' ? document.querySelectorAll('.slot.await-enter') : [];
      Array.prototype.forEach.call(l, function (n) { n.classList.remove('await-enter'); });
    },
    /* S.events[name] = S.clips.asEvent(name): the (line, lineScope) signature the engine calls events with.
       A clip defined with { unskippable: true } ignores taps until it shows a line or a choice. */
    asEvent: function (name) {
      var ev = function (line, scope) {
        var r = run(name, line, { scope: scope });
        return r ? r.promise : Promise.resolve();
      };
      ev.unskippable = !!(registry[name] && registry[name].meta.unskippable);
      return ev;
    }
  };

  A.steps.define('clip', function (st, ctx) {
    var opts = Object.assign({}, st);
    delete opts.do; delete opts.name;
    var r = run(st.name, opts, { scope: ctx.scope });
    return r ? A.toHandle(r.promise) : null;
  }, {
    when: 'with',
    check: function (st, report) { if (!st.name) report('clip step needs a name'); else if (!registry[st.name]) report('unknown clip "' + st.name + '"'); }
  });
})(window.Spooms);
