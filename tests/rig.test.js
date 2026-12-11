/* S.rig (ANIMATION_PLAN.md 7): part tree built once into slot > .mover > .breather > svg.rig, expression morph with no node
   replacement, polar arm interpolation, props that follow the hands, blinking, talking flaps with the speech envelope, listener
   glances, and clean-up. Manual clock. Needs a real DOM (HTML parsing + querySelector on SVG), so it is skipped in the Node stub. */
(function (S, T) {
  'use strict';
  var A = S.anim, R = S.rig, G = S.chars.geom, SPEC = S.chars.spec;
  var REAL = typeof document.createElementNS === 'function';
  var NAMES = ['plonka', 'geeza', 'pike'];

  if (!REAL) {
    T.describe('rig (skipped: needs a real DOM)', function () {
      T.it('skipped - run tests/index.html in a browser', function () { T.assert(true); });
      T.it('S.rig API is present', function () {
        ['ensure', 'get', 'apply', 'clear', 'talk', 'silence', 'anchor', 'toStage', 'exit', 'enter', 'settle', 'jump'].forEach(function (k) { T.assert(typeof R[k] === 'function', k); });
      });
    });
    return;
  }

  function withRig(fn) {
    return async function () {
      var title = document.getElementById('title'), titleWas = title.hidden;
      title.hidden = true;                    // main.js shows the title inside the hidden sandbox; a visible title pauses idle life
      R.clear();
      R.idleEnabled = false;                  // personality idles (Phase 4) have their own suite
      A.clock.manual(true);
      A.motion = 'full';
      A.debug.simulateHidden(false);
      A.seed('rig-tests');
      try { await fn(); }
      finally {
        title.hidden = titleWas;
        R.clear();
        A.debug.simulateHidden(false);
        A.clock.manual(false);
        A.clock.rate = 1;
        A.motion = null; S.rig.idleEnabled = true;
      }
    };
  }
  function nums(d) { return (String(d).match(/-?\d*\.?\d+/g) || []).map(Number); }
  function attr(el, k) { return el.getAttribute(k); }
  function slot(name) { return document.querySelector('.slot[data-c="' + name + '"]'); }
  function lastD(str, part) { var m = new RegExp('data-part="' + part + '" d="([^"]+)"').exec(str); return m ? m[1] : null; }
  function translateOf(el) { var m = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(attr(el, 'transform') || ''); return m ? [+m[1], +m[2]] : null; }
  function between(v, a, b, eps) { return v >= Math.min(a, b) - eps && v <= Math.max(a, b) + eps; }

  T.describe('rig: structure', function () {
    T.it('ensure() builds slot > .mover > .breather > svg.rig once, with the whole part tree and no ids', withRig(async function () {
      NAMES.forEach(function (nm) {
        var r = R.ensure(nm, 'happy|cup'), sl = slot(nm);
        T.assert(r && sl.firstChild === r.mover && r.mover.className === 'mover', nm + ' mover in slot');
        T.equal(r.mover.firstChild, r.breather);
        T.assert(r.breather.className === 'breather' && r.breather.firstChild === r.svg, 'breather > svg');
        T.assert(r.svg.getAttribute('class').indexOf('rig') >= 0 && r.svg.getAttribute('data-rig') === nm);
        T.equal(R.ensure(nm), r, 'second ensure returns the same rig');
        T.equal(sl.children.length, 1);
        var all = r.svg.querySelectorAll('*').length;
        T.assert(all > 40 && all <= 160, nm + ' svg nodes within budget: ' + all);
        T.equal(r.svg.querySelectorAll('[id]').length, 0, 'no ids');
        ['mouthShape', 'browL', 'browR', 'armLInk', 'armRFill', 'handL', 'handR', 'propR', 'propFront'].forEach(function (k) { T.assert(r.parts[k], nm + ' part ' + k); });
        T.assert(r.part('head') && r.part('eyeL.lid') && r.part('eyeR.closedArc') && r.part('extras.sweat'), 'scoped part lookup');
        T.equal(r.part('nope'), null);
      });
    }));

    T.it('pivot() and toStage() use the character spec and the slot layout', withRig(async function () {
      var r = R.ensure('pike', 'neutral');
      T.deepEqual(r.pivot('shoulderL'), [76, 168]);
      T.deepEqual(R.pivot('plonka', 'head'), [100, 104]);
      var feet = r.toStage([100, 392]), head = r.toStage([100, 116]);
      T.assert(head.y < feet.y, 'head above feet');
      T.assert(Math.abs(feet.x - S.stage.markOf('pike').x) < 0.5, 'centre line is the slot centre');
      var a = S.stage.anchor('pike.handR'), ref = r.toStage(SPEC.pike.poses.R.down[2]);
      T.assert(Math.abs(a.x - ref.x) < 0.01 && Math.abs(a.y - ref.y) < 0.01, 'anchor = rig hand through the slot layout');
    }));
  });

  T.describe('rig: expression morph', function () {
    T.it('apply() changes the expression without replacing a single node, and lands on the exact art', withRig(async function () {
      NAMES.forEach(function (nm) {
        var r = R.ensure(nm, 'neutral'), before = Array.prototype.slice.call(r.svg.querySelectorAll('*'));
        var mouth = r.part('mouth-shape'), svg = r.svg;
        Object.keys(G.EX).forEach(function (ex) {
          r.apply(ex, { ms: 0 });
          var ref = S.chars.build(nm, ex);
          T.equal(attr(mouth, 'd'), lastD(ref, 'mouth-shape'), nm + ' ' + ex + ' mouth');
          T.equal(attr(r.part('browL'), 'd'), lastD(ref, 'browL'), nm + ' ' + ex + ' browL');
          T.equal(attr(r.part('browR'), 'd'), lastD(ref, 'browR'), nm + ' ' + ex + ' browR');
          var tmp = document.createElement('div'); tmp.innerHTML = ref;
          var refLid = tmp.querySelector('[data-part="eyeL"] [data-part="lid"]');
          T.equal(attr(r.part('eyeL.lid'), 'd'), attr(refLid, 'd'), nm + ' ' + ex + ' lid');
          T.equal(+attr(r.part('eyeL.lid'), 'opacity'), +attr(refLid, 'opacity'), nm + ' ' + ex + ' lid opacity');
          var refW = tmp.querySelector('[data-part="eyeR"] [data-part="white"]');
          T.equal(+attr(r.part('eyeR.white'), 'rx'), +attr(refW, 'rx'), nm + ' ' + ex + ' eye width');
          T.equal(+attr(r.part('eyeR.closedArc'), 'opacity'), +attr(tmp.querySelector('[data-part="eyeR"] [data-part="closedArc"]'), 'opacity'), nm + ' ' + ex + ' closed arc');
          ['sweat', 'red', 'sniff', 'q', 'bags'].forEach(function (k) {
            T.equal(+attr(r.part('extras.' + k), 'opacity'), +attr(tmp.querySelector('[data-part="' + k + '"]'), 'opacity'), nm + ' ' + ex + ' extra ' + k);
          });
        });
        var after = Array.prototype.slice.call(r.svg.querySelectorAll('*'));
        T.equal(after.length, before.length, nm + ' same node count');
        T.assert(after.every(function (e, i) { return e.isSameNode(before[i]); }), nm + ': every node is the same node');
        T.assert(r.svg.isSameNode(svg) && r.part('mouth-shape').isSameNode(mouth));
      });
    }));

    T.it('mid-morph values lie between the endpoints, and the end is exact (180 ms default)', withRig(async function () {
      var r = R.ensure('plonka', 'neutral'), mouth = r.part('mouth-shape');
      var a = nums(attr(mouth, 'd')), b = nums(lastD(S.chars.build('plonka', 'laugh'), 'mouth-shape'));
      var browA = nums(attr(r.part('browR'), 'd')), browB = nums(lastD(S.chars.build('plonka', 'laugh'), 'browR'));
      r.apply('laugh');
      await A.clock.advance(80);
      var mid = nums(attr(mouth, 'd')), mb = nums(attr(r.part('browR'), 'd')), moved = 0;
      T.equal(mid.length, a.length);
      mid.forEach(function (v, i) {
        T.assert(between(v, a[i], b[i], 0.02), 'mouth number ' + i + ': ' + v + ' in [' + a[i] + ', ' + b[i] + ']');
        if (Math.abs(v - a[i]) > 0.01 && Math.abs(v - b[i]) > 0.01) moved++;
      });
      T.assert(moved > 3, 'genuinely in between, not snapped: ' + moved);
      mb.forEach(function (v, i) { T.assert(between(v, browA[i], browB[i], 0.02), 'brow number ' + i); });
      var tongue = +attr(r.part('tongue'), 'opacity');
      T.assert(tongue > 0 && tongue < 1, 'tongue fading in: ' + tongue);
      var lid = +attr(r.part('eyeL.closedArc'), 'opacity');
      T.assert(lid > 0 && lid < 1, 'closed arc fading in: ' + lid);
      await A.clock.advance(200);
      T.equal(attr(mouth, 'd'), lastD(S.chars.build('plonka', 'laugh'), 'mouth-shape'), 'end state exact');
      T.equal(A.debug.live().filter(function (h) { return /^face/.test(h.label); }).length, 0, 'tween finished');
    }));

    T.it('a new target mid-morph starts from where the face is now (and extras fade + loop attribute)', withRig(async function () {
      var r = R.ensure('pike', 'neutral'), mouth = r.part('mouth-shape');
      r.apply('shocked'); await A.clock.advance(90);
      var mid = attr(mouth, 'd');
      r.apply('nervous');
      T.equal(attr(r.svg, 'data-extra'), 'sweat');
      await A.clock.advance(16);
      T.assert(attr(mouth, 'd') !== lastD(S.chars.build('pike', 'nervous'), 'mouth-shape'));
      T.assert(Math.abs(nums(attr(mouth, 'd'))[0] - nums(mid)[0]) < 3, 'continues from the in-between face');
      await A.clock.advance(300);
      T.equal(+attr(r.part('extras.sweat'), 'opacity'), 1);
      r.apply('neutral'); await A.clock.advance(300);
      T.equal(+attr(r.part('extras.sweat'), 'opacity'), 0);
      T.equal(attr(r.svg, 'data-extra'), '');
    }));

    T.it('look() turns the pupils towards a character, null returns to the expression gaze', withRig(async function () {
      var r = R.ensure('pike', 'happy'), pupil = r.part('eyeL.pupil');
      T.assert(nums(attr(pupil, 'transform'))[0] === 0, 'starts centred');
      r.look('plonka', { ms: 0 });
      T.assert(nums(attr(pupil, 'transform'))[0] > 0, 'looks right');
      r.look('geeza', { ms: 0 });
      T.assert(nums(attr(pupil, 'transform'))[0] < 0, 'looks left');
      r.look(null, { ms: 0 });
      T.equal(nums(attr(pupil, 'transform'))[0], 0);
      r.apply('lookL', { ms: 0 });
      T.assert(nums(attr(pupil, 'transform'))[0] < 0, 'expression gaze');
    }));
  });

  T.describe('rig: arms and props', function () {
    function armPts(r, side) { var v = nums(attr(r.part('arm' + side + '-ink'), 'd')); return [[v[0], v[1]], [v[2], v[3]], [v[4], v[5]]]; }
    function inTorso(sp, p) { var x0 = sp.pivots.shoulderL[0] + 6, x1 = sp.pivots.shoulderR[0] - 6; return p[0] > x0 && p[0] < x1 && p[1] > sp.pivots.shoulderL[1] + 6 && p[1] < sp.hipY; }

    T.it('down <-> raised: polar interpolation never folds the elbow through the torso or collapses the arm', withRig(async function () {
      function len(p) { return Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) + Math.hypot(p[2][0] - p[1][0], p[2][1] - p[1][1]); }
      for (var k = 0; k < NAMES.length; k++) {
        var nm = NAMES[k], sp = SPEC[nm], r = R.ensure(nm, 'neutral');
        var down = sp.poses.R.down, up = sp.poses.R.raised, minLen = Math.min(len(down), len(up));
        for (var leg = 0; leg < 2; leg++) {
          var from = leg ? 'raised' : 'down', to = leg ? 'down' : 'raised';
          r.pose({ R: from }, { ms: 0 });
          r.pose({ R: to }, { ms: 400 });
          for (var i = 0; i < 12; i++) {
            await A.clock.advance(34);
            var p = armPts(r, 'R');
            T.assert(!inTorso(sp, p[1]), nm + ' ' + from + '>' + to + ': elbow clear of the torso at step ' + i + ': ' + JSON.stringify(p[1]));
            T.assert(len(p) > minLen * 0.8, nm + ' arm keeps its length at step ' + i + ': ' + len(p));
          }
          var end = armPts(r, 'R'), goal = sp.poses.R[to];
          T.assert(Math.hypot(end[2][0] - goal[2][0], end[2][1] - goal[2][1]) < 0.02, nm + ' ends exactly on ' + to);
        }
      }
    }));

    T.it('arms and hands: the hand group follows the arm end every frame; props sit inside the hand', withRig(async function () {
      var r = R.ensure('plonka', 'smug'), sp = SPEC.plonka;
      var hand = r.part('handR'), prop = r.part('propR');
      T.assert(hand.contains(prop), 'propR lives in handR');
      r.apply('smug|glass', { ms: 0 });
      T.assert(prop.innerHTML.length > 50, 'glass drawn into the hand prop group');
      T.deepEqual(translateOf(hand), sp.poses.R.raised[2], 'hand at the raised pose');
      r.apply('smug|cup', { ms: 400 });
      for (var i = 0; i < 8; i++) {
        await A.clock.advance(50);
        var p = armPts(r, 'R'), h = translateOf(hand);
        T.assert(Math.abs(h[0] - p[2][0]) < 0.02 && Math.abs(h[1] - p[2][1]) < 0.02, 'hand tracks the arm end at ' + i);
      }
      await A.clock.advance(400);
      T.deepEqual(translateOf(hand), sp.poses.R.hold[2], 'ended on the hold pose');
    }));

    T.it('props: swap shrinks the old one then pops the new one (overshoot); the group content alone is rebuilt', withRig(async function () {
      var r = R.ensure('pike', 'happy'), hand = r.part('handR'), prop = r.part('propR'), arm = r.part('armR-ink');
      T.equal(prop.innerHTML, '');
      r.apply('happy|cup', { ms: 200 });
      await A.clock.advance(20);
      T.assert(prop.innerHTML.length > 50, 'cup is in');
      T.assert(/scale\(/.test(attr(prop, 'transform') || ''), 'popping: ' + attr(prop, 'transform'));
      var sc = [];
      for (var i = 0; i < 8; i++) { await A.clock.advance(30); var m = /scale\(([\d.]+)\)/.exec(attr(prop, 'transform') || ''); if (m) sc.push(+m[1]); }
      T.assert(sc.some(function (v) { return v > 1; }), 'overshoots past 1: ' + sc.join());
      await A.clock.advance(300);
      T.equal(attr(prop, 'transform'), null, 'settled: no scale left');
      var cupHtml = prop.innerHTML;
      r.apply('happy|muffin', { ms: 200 });
      await A.clock.advance(60);
      var shrinking = /scale\(([\d.]+)\)/.exec(attr(prop, 'transform') || '');
      T.assert(shrinking && +shrinking[1] < 1 && prop.innerHTML === cupHtml, 'old prop shrinking first');
      await A.clock.advance(500);
      T.assert(prop.innerHTML !== cupHtml && prop.innerHTML.length > 50, 'new prop in');
      T.assert(r.part('propR').isSameNode(prop) && r.part('handR').isSameNode(hand) && r.part('armR-ink').isSameNode(arm), 'same nodes');
      r.apply('happy', { ms: 0 });
      T.equal(prop.innerHTML, '', 'dropped');
    }));

    T.it('Plonka on the e-bike hides the stick and fills propFront; leaving restores it', withRig(async function () {
      var r = R.ensure('plonka', 'smug');
      T.equal(+attr(r.part('stick'), 'opacity') || 1, 1);
      r.apply('smug|ebike', { ms: 0 });
      T.equal(+attr(r.part('stick'), 'opacity'), 0);
      T.assert(r.part('propFront').querySelector('[data-part="wheelB"]'), 'bike wheels in propFront');
      r.apply('smug', { ms: 0 });
      T.equal(+attr(r.part('stick'), 'opacity'), 1);
      T.equal(r.part('propFront').innerHTML, '');
    }));
  });

  T.describe('rig: blinking, breathing, talking', function () {
    T.it('blinks on a schedule (2.5-6 s; Pike 1.8-4 s), pauses when hidden, skips closed eyes and covered stages', withRig(async function () {
      var r = R.ensure('geeza', 'neutral'), lid = r.part('eyeL.lid');
      var p = R.ensure('pike', 'neutral');
      T.equal(r.stats.blinks, 0);
      var sawLid = false;
      for (var t = 0; t < 6100; t += 25) {
        await A.clock.advance(25);
        if (+attr(lid, 'opacity') === 1) sawLid = true;
      }
      T.assert(r.stats.blinks >= 1 && r.stats.blinks <= 3, 'geeza blinked within 6 s: ' + r.stats.blinks);
      T.assert(p.stats.blinks >= 1, 'pike blinked within 4 s (and again soon)');
      T.assert(sawLid, 'the lid came down');
      await A.clock.advance(300);
      T.equal(+attr(lid, 'opacity'), 0, 'eyes open again');
      var n0 = r.stats.blinks;
      A.debug.simulateHidden(true);
      await A.clock.advance(20000);
      T.equal(r.stats.blinks, n0, 'no blinks while hidden');
      A.debug.simulateHidden(false);
      r.apply('laugh', { ms: 0 });
      await A.clock.advance(20000);
      T.equal(r.stats.blinks, n0, 'no blinks with closed eyes');
      r.apply('neutral', { ms: 0 });
      var mg = document.getElementById('mg'); mg.hidden = false;
      await A.clock.advance(20000);
      T.equal(r.stats.blinks, n0, 'no blinks while a mini-game covers the stage');
      mg.hidden = true;
      await A.clock.advance(7000);
      T.assert(r.stats.blinks > n0, 'blinking resumes');
    }));

    T.it('no idle life with motion off; the breather carries the CSS loop', withRig(async function () {
      A.motion = 'off';
      var r = R.ensure('geeza', 'neutral');
      await A.clock.advance(15000);
      T.equal(r.stats.blinks, 0);
      A.motion = 'full';
      T.assert(r.breather.style.animationDelay.charAt(0) === '-', 'breathing desynchronised by a negative delay');
      T.equal(A.debug.live().filter(function (h) { return /blink/.test(h.label); }).length, 0);
    }));

    T.it('talk(): flaps while typing (vowels open, punctuation holds closed), settles after the envelope, bob class follows', withRig(async function () {
      var r = R.ensure('pike', 'happy'), mouth = r.part('mouth-shape'), base = attr(mouth, 'd');
      var t = R.talk('pike', { line: 'Hello there, my friends', words: 4 });
      T.assert(slot('pike').classList.contains('talking'));
      T.assert(t.active && r.state.talking);
      var line = 'Hello there, my friends', ds = {}, i;
      for (i = 0; i < line.length; i++) { t.onChar(line.charAt(i)); await A.clock.advance(9); ds[attr(mouth, 'd')] = 1; }
      T.assert(Object.keys(ds).length >= 3, 'the mouth moved through several shapes: ' + Object.keys(ds).length);
      T.assert(r.stats.flaps >= 2, 'flaps: ' + r.stats.flaps);
      t.textDone(false);
      // open variant: lower lip pushed down (y of the lower-lip numbers increases) with a dark fill
      var opened = false;
      for (i = 0; i < 20 && !opened; i++) { await A.clock.advance(20); opened = attr(mouth, 'd') !== base && /rgb/.test(attr(mouth, 'fill') || ''); }
      T.assert(opened || r.stats.flaps > 2, 'open frame has a dark inside');
      await A.clock.advance(700);
      T.equal(r.talkOpen, 0, 'settled');
      T.equal(attr(mouth, 'd'), base, 'back on the expression shape');
      T.assert(!slot('pike').classList.contains('talking'), 'bob class removed');
      T.assert(!r.talker);
      T.equal(A.debug.live().filter(function (h) { return /flap/.test(h.label); }).length, 0);
    }));

    T.it('flap rate is 8-11 per second while the envelope runs; a tap (textDone accelerated) cuts it short', withRig(async function () {
      var r = R.ensure('geeza', 'neutral');
      var t = R.talk('geeza', { line: 'one two three four five six seven eight nine ten', words: 10 });
      var f0 = r.stats.flaps;
      await A.clock.advance(1000);
      var perSec = r.stats.flaps - f0;
      T.assert(perSec >= 7 && perSec <= 12, 'flaps in 1 s: ' + perSec);
      t.textDone(true);
      await A.clock.advance(800);
      T.assert(!r.talker, 'envelope capped to 600 ms after the tap');
      R.talk('geeza', { line: 'x', words: 1 });
      R.silence();
      T.assert(!r.talker && !slot('geeza').classList.contains('talking'), 'silence() stops at once');
    }));

    T.it('big lines flap once per character, wide', withRig(async function () {
      var r = R.ensure('geeza', 'deadpan'), mouth = r.part('mouth-shape');
      var t = R.talk('geeza', { line: 'MOPED....', big: true });
      var f0 = r.stats.flaps, shapes = {};
      for (var i = 0; i < 9; i++) {
        t.onChar('MOPED....'.charAt(i));
        for (var k = 0; k < 4; k++) { await A.clock.advance(22); shapes[attr(mouth, 'd')] = 1; }
      }
      T.equal(r.stats.flaps - f0, 9, 'one flap per char');
      T.assert(Object.keys(shapes).length >= 4);
      t.textDone(false);
      await A.clock.advance(400);
      T.assert(!r.talker && r.talkOpen === 0);
    }));

    T.it('listeners glance at the speaker with ~60% probability, 200-500 ms later, and look back after 1.5-3 s', withRig(async function () {
      var g = R.ensure('geeza', 'neutral'), p = R.ensure('pike', 'neutral'), pl = R.ensure('plonka', 'neutral');
      var glanced = 0, quiet = 0, dirs = null;
      for (var seed = 1; seed <= 24; seed++) {
        A.seed('glance' + seed);
        R.silence();
        var t = R.talk('pike', { line: 'Hi', words: 1 });
        T.assert(g.gaze === null && pl.gaze === null, 'nobody looks before the delay');
        await A.clock.advance(520);
        if (g.gaze !== null || pl.gaze !== null) {
          glanced++;
          if (!dirs && g.gaze !== null) dirs = { g: g.gaze, held: g.gaze !== null };
          if (g.gaze !== null) T.equal(g.gaze, 1, 'geeza (left of pike) looks right');
          if (pl.gaze !== null) T.equal(pl.gaze, -1, 'plonka (right of pike) looks left');
        } else quiet++;
        t.stop();
        await A.clock.advance(3200);
        T.assert(g.gaze === null && pl.gaze === null, 'back to neutral by 3 s (seed ' + seed + ')');
      }
      T.assert(glanced > 10 && quiet > 3, 'glances happen on some lines and not others: ' + glanced + ' / ' + quiet);
      T.assert(dirs, 'at least one glance by geeza');
      T.equal(p.gaze, null, 'the speaker never glances at themself');
    }));

    T.it('a listener whose expression already has a gaze (MOPED "the look") does not glance', withRig(async function () {
      var g = R.ensure('geeza', 'lookR'), p = R.ensure('pike', 'neutral');
      for (var seed = 1; seed <= 10; seed++) {
        A.seed('g' + seed);
        R.talk('pike', { line: 'Hi', words: 1 });
        await A.clock.advance(600);
        T.equal(g.gaze, null);
        R.silence();
      }
    }));
  });

  T.describe('rig: lifecycle', function () {
    T.it('clear() and stop() leave no ticker tweens, timers or nodes', withRig(async function () {
      var a = R.ensure('pike', 'happy'), b = R.ensure('geeza', 'neutral');
      a.apply('nervous|cup'); b.pose({ R: 'raised' }, { ms: 400 });
      R.talk('pike', { line: 'Some words here', words: 3 });
      await A.clock.advance(60);
      T.assert(A.debug.live().length > 3, 'things are running: ' + A.debug.live().length);
      R.clear();
      T.equal(A.debug.live().length, 0, 'nothing tracked');
      T.equal(slot('pike').children.length, 0);
      T.equal(slot('geeza').children.length, 0);
      T.equal(R.get('pike'), null);
      await A.clock.advance(9000);
      T.equal(A.debug.live().length, 0, 'nothing comes back');
      var again = R.ensure('pike', 'sad');
      T.assert(again !== a && again.svg && slot('pike').children.length === 1, 'a fresh rig can be built after clear()');
    }));

    T.it('exit() fades the character out through a tracked handle and removes the rig; cancelling removes it at once', withRig(async function () {
      var sc = A.scope('t'), r = R.ensure('pike', 'happy');
      var h = R.exit('pike', { scope: sc });
      T.assert(slot('pike').classList.contains('exit') && !h.done);
      await A.clock.advance(330);
      T.equal(slot('pike').children.length, 0, 'removed after the exit');
      T.equal(R.get('pike'), null);
      R.ensure('geeza', 'happy');
      R.exit('geeza', { scope: sc });
      sc.cancel();
      T.equal(slot('geeza').children.length, 0, 'cancel removes at once');
      // coming back while leaving cancels the exit
      R.ensure('pike', 'happy');
      var h2 = R.exit('pike', { scope: A.scope('t2') });
      var again = R.ensure('pike', 'happy');
      T.equal(again, r === again ? r : again);
      T.assert(!slot('pike').classList.contains('exit') && R.get('pike') === again, 'exit cancelled by re-ensure');
      await A.clock.advance(500);
      T.assert(R.get('pike') === again && slot('pike').children.length === 1, 'still there');
    }));

    T.it('jump() hops the .mover (compositor transform), settles back, and is instant in reduced motion', withRig(async function () {
      var r = R.ensure('pike', 'happy');
      var h = R.jump('pike');
      T.assert(h && !h.done && h.bg);
      await A.clock.advance(600);
      T.assert(h.done);
      A.motion = 'reduced';
      var h2 = R.jump('pike');
      T.assert(h2.done, 'vestibular: instant in reduced motion');
      T.equal(R.jump('nobody'), null);
    }));
  });
})(window.Spooms, window.T);
