/* S.mgkit: the little presentation kit the four mini-games share (ANIMATION_PLAN.md 9.7, Phase 8). Presentation only: nothing here
   touches a mini-game's state, timers, scoring or results.

   S.mgkit.start('menuHunt') -> Presenter P:
     P.scope  = S.anim.scope('mg:menuHunt'), alive from play() to the "Back to the table" click (the result screen's stamp / confetti live here)
     P.game   = P.scope.child('game'), alive while the game itself is on screen; P.endGame() ends it (mini rigs, tweens, fx all go with it)
     P.rig(name, el, opts) -> a live mini rig (S.rig.mini) adopted by P.game
     P.after / P.tween / P.pop / P.count / P.stamp / P.talk / P.gesture / P.fx(kind, opts) small helpers, all on P.game (stamp on P.scope)
     P.close() ends everything: scope cancelled, rigs disposed, every node and handle adopted by the scope removed.
   Every helper is a no-op when the animation core or the rig is missing, so a mini-game can never break because of its dressing. */
window.Spooms = window.Spooms || {};
(function (S) {
  'use strict';

  var A = S.anim, live = {};

  function full() { return !!A && A.motion === 'full'; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function Presenter(name) {
    this.name = name;
    this.scope = A.scope('mg:' + name);
    this.game = this.scope.child('game');
    this.rigs = [];
    this.host = typeof document !== 'undefined' ? document.getElementById('mg') : null;
  }
  Presenter.prototype = {
    rig: function (who, el, o) {
      var r = null;
      try { r = S.rig && S.rig.mini ? S.rig.mini(who, el, Object.assign({ scope: this.game }, o || {})) : null; } catch (e) { r = null; }
      if (r) this.rigs.push(r);
      return r;
    },
    after: function (ms, fn) { return A.after(ms, fn, this.game, { bg: true, label: 'mg:' + this.name + ':after' }); },
    tween: function (el, kf, o) { return A.tween(el, kf, Object.assign({ scope: this.game, bg: true, label: 'mg:' + this.name + ':tween' }, o || {})); },
    js: function (fn, o) { return A.js(fn, Object.assign({ scope: this.game, bg: true, label: 'mg:' + this.name + ':js' }, o || {})); },
    /* a small scale pop (chips, buttons): 1 -> peak -> 1 */
    pop: function (el, peak, ms) {
      if (!el || !el.animate) return null;
      var k = peak || 1.28;
      return this.tween(el, [{ transform: 'scale(1)' }, { transform: 'scale(' + k + ')', offset: 0.4 }, { transform: 'scale(1)' }], { ms: ms || 300, ease: 'out' });
    },
    /* a bouncy pop-in for a lit button: it settles on its own CSS transform afterwards */
    popIn: function (el, to) {
      if (!el || !el.animate) return null;
      var s = to || 1;
      return this.tween(el, [{ transform: 'scale(' + (s * 0.88) + ')' }, { transform: 'scale(' + (s * 1.14) + ')', offset: 0.55 }, { transform: 'scale(' + s + ')' }], { ms: 260, ease: 'overshoot' });
    },
    /* count the number in `el` up (or down) to `to` over 300 ms; the text always ends exactly fmt(to) */
    count: function (el, to, fmt, ms) {
      if (!el) return null;
      var from = el._mgv != null ? el._mgv : 0;
      if (el._mgh && !el._mgh.done) el._mgh.cancel();
      el._mgv = to;
      if (from === to || !A) { el.textContent = fmt(to); return null; }
      var h = A.js(function (p) { el.textContent = fmt(p >= 1 ? to : from + (to - from) * p); }, { ms: ms || 300, ease: 'out', scope: this.game, bg: true, label: 'mg:' + this.name + ':count' });
      el._mgh = h;
      return h;
    },
    /* the result title stamps in: scale 2 -> 1 with a snap (reduced motion: a fade) */
    stamp: function (el) {
      if (!el || !el.animate) return null;
      var kf = full() ? [{ transform: 'scale(2)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }] : [{ opacity: 0 }, { opacity: 1 }];
      return A.tween(el, kf, { ms: 380, ease: 'snap', fill: 'backwards', scope: this.scope, bg: true, label: 'mg:' + this.name + ':stamp' });
    },
    /* S.rig.talk for a mini rig (the mouth flaps while the line "plays") */
    talk: function (r, line, words) {
      if (!r || !S.rig || !S.rig.talk) return null;
      try { return S.rig.talk(r, { line: line, words: words }); } catch (e) { return null; }
    },
    gesture: function (name, r, o) {
      if (!r || !S.rig || !S.rig.gesture) return null;
      try { return S.rig.gesture(name, r, Object.assign({ scope: this.game, bg: true }, o || {})); } catch (e) { return null; }
    },
    /* S.fx emitter into the #mg overlay: P.fx('particles', { kind: 'sachet', at: el }) */
    fx: function (kind, o) {
      if (!S.fx || !S.fx[kind] || !this.host) return null;
      try { return S.fx[kind](Object.assign({ host: this.host, scope: this.scope }, o || {})); } catch (e) { return null; }
    },
    endGame: function () {
      this.rigs.forEach(function (r) { try { r.dispose(); } catch (e) { /* ignore */ } });
      this.rigs = [];
      this.game.cancel();
    },
    close: function () {
      this.endGame();
      this.scope.cancel();
    }
  };

  S.mgkit = {
    start: function (name) {
      if (live[name]) live[name].close();                 // a game that was never closed does not leak into the next
      return (live[name] = new Presenter(name));
    },
    current: function (name) { return live[name] || null; },
    full: full, clamp: clamp
  };
})(window.Spooms);
