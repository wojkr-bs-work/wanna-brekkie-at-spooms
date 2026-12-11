/* Phase 7: the story choreography (ANIMATION_PLAN.md section 10). Every `anim` in every node validates, pacing rules hold (R8), every cue
   finds its words, and automated playthroughs on the manual clock (fast taps, normal-pace taps, with and without the anim fields) reach
   an ending with no errors, no stuck lines, the camera and light back to normal at each node start, and nothing left in #fx / #fx-back.
   The mini-games are stubbed (they are covered by their own checks), the player's real save and the sounds are never touched.
   The playthrough part needs a real DOM (it is skipped in the Node stub, where only the data checks run). */
(function (S, T) {
  'use strict';
  var A = S.anim, E = S.engine, R = S.rig;
  var REAL = typeof document.createElementNS === 'function';

  /* ---------- data checks ---------- */
  function ids() { return Object.keys(S.story.nodes).filter(function (id) { return !S.story.nodes[id].special; }); }
  function eachStep(field, fn) {
    (Array.isArray(field) ? field : (field == null ? [] : [field])).forEach(function (raw) {
      var st = A.steps.normalize(raw);
      if (!st) return;
      fn(st);
      if (Array.isArray(st.all)) eachStep(st.all, fn);
    });
  }
  function eachAnim(node, fn) {
    if (node.anim) fn(node.anim, 'node', null);
    (node.lines || []).forEach(function (L, i) { if (L.anim) fn(L.anim, 'line ' + i, L); });
    (node.choices || []).forEach(function (c, i) { if (c.anim) fn(c.anim, 'choice ' + i, c); });
  }
  function rendered(t) { return String(t).replace(/\{name\}/g, 'Alex').replace(/\{table\}/g, '69').replace(/\*/g, ''); }

  T.describe('story choreography: data', function () {
    T.it('the anim fields exist (every chapter and the endings)', function () {
      var n = 0;
      ids().forEach(function (id) { eachAnim(S.story.nodes[id], function () { n++; }); });
      T.assert(n >= 140, 'only ' + n + ' anim fields');
    });
    T.it('every anim in every node validates with zero problems', function () {
      var bad = [];
      Object.keys(S.story.nodes).forEach(function (id) { A.steps.validate(S.story.nodes[id]).forEach(function (p) { bad.push(id + ' ' + p); }); });
      T.deepEqual(bad, []);
    });
    T.it('every text cue finds its words in the rendered line', function () {
      var bad = [];
      ids().forEach(function (id) {
        (S.story.nodes[id].lines || []).forEach(function (L, i) {
          if (!L.anim) return;
          eachStep(L.anim, function (st) {
            if (typeof st.cue === 'string' && st.cue !== 'end' && rendered(L.t || '').indexOf(st.cue) < 0) bad.push(id + ' line ' + i + ': "' + st.cue + '"');
          });
        });
      });
      T.deepEqual(bad, []);
    });
    T.it('every node has at least one non-default animation beat', function () {
      var none = [];
      ids().forEach(function (id) {
        var n = S.story.nodes[id], has = false;
        eachAnim(n, function () { has = true; });
        if (!has) (n.lines || []).forEach(function (L) { if (L.event === 'moped' || L.event === 'xmasFlip') has = true; });
        if (!has) none.push(id);
      });
      T.deepEqual(none, []);
    });
    T.it('pacing (R8): with / cue gestures run 700 ms or less, before steps 1200 ms or less (clips are set-pieces)', function () {
      var GEST = R.GESTURES, bad = [];
      ids().forEach(function (id) {
        eachAnim(S.story.nodes[id], function (field, where) {
          eachStep(field, function (st) {
            var def = A.steps.registry[st.do], when = st.when || (def && def.when) || 'with';
            if (st.cue != null) when = 'with';
            if (st.all) return;
            if (GEST[st.do] && !GEST[st.do].idle && st.who && when !== 'bg') {
              var ms = st.ms != null ? st.ms : GEST[st.do].ms;
              if (st.do === 'nudge') ms = (st.ms != null ? st.ms : 220) * 1;           // a nudge is a short pump per elbow
              if (ms > 700) bad.push(id + ' ' + where + ': ' + st.do + ' ' + ms + ' ms');
            }
            if (when === 'before' && st.do !== 'clip' && st.do !== 'scene') {
              var ms2 = st.ms != null ? st.ms : 0;
              if (ms2 > 1200) bad.push(id + ' ' + where + ': before ' + st.do + ' ' + ms2 + ' ms');
            }
          });
        });
      });
      T.deepEqual(bad, []);
    });
    T.it('the thud moved into the timeline (Pike\'s stumble); no other sfx key was added', function () {
      var th = S.story.nodes.c1_pike.lines[1], found = 0;
      T.assert(!th.sfx, 'line sfx moved');
      eachStep(th.anim, function (st) { if (st.do === 'sfx' && st.sfx === 'thud') found++; });
      T.equal(found, 1);
    });
  });

  if (!REAL) return;

  /* ---------- playthroughs ---------- */
  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }
  function fresh() { return { node: 'c0_start', scene: null, cast: {}, stats: { bill: 0, rant: 10, shock: 10, gut: 10, pint: 35, moped: 0 }, flags: { name: 'Alex' }, stage: { pos: {}, items: {}, light: 'normal' } }; }
  function strip() {
    var saved = [];
    Object.keys(S.story.nodes).forEach(function (id) {
      var n = S.story.nodes[id];
      if (n.anim) { saved.push([n, 'anim', n.anim]); delete n.anim; }
      (n.lines || []).concat(n.choices || []).forEach(function (o) { if (o.anim) { saved.push([o, 'anim', o.anim]); delete o.anim; } });
    });
    return function () { saved.forEach(function (s) { s[0][s[1]] = s[2]; }); };
  }

  /* Plays the story from the start; returns { ms, ending, nodes, errors, checks, stuck }. o: { pick: 'first'|'last', fast: bool, strip: bool } */
  async function playthrough(o) {
    var saved = { state: S.state, save: S.save, play: S.audio.play, end: S.specials.theEnd, mg: {}, err: console.error };
    var title = document.getElementById('title'), titleWas = title.hidden;
    var errors = [], ended = null, restore = o.strip ? strip() : null, checks = 0, problems = [], visited = [];
    title.hidden = true;
    console.error = function () { errors.push(Array.prototype.join.call(arguments, ' ')); };
    S.state = fresh();
    S.save = function () {};
    S.audio.play = function () {};
    S.specials.theEnd = function (node) { ended = node.ending; };
    Object.keys(S.minigames).forEach(function (k) { saved.mg[k] = S.minigames[k].play; S.minigames[k].play = function () { return Promise.resolve('skipped'); }; });
    E.stop();
    R.idleEnabled = false;
    A.clock.manual(true);
    A.motion = 'full';
    A.seed('story-anim');
    var t0 = A.clock.now(), res = { ms: 0, ending: null, errors: errors, checks: 0, problems: problems, visited: visited, nodeAt: {} };
    try {
      E.go('c0_start');
      var step = o.fast ? 70 : 100, lastNode = null, nodeAt = 0, contAt = null, cardAt = null, sig = '', sigAt = A.clock.now(), checkAt = null;
      for (var guard = 0; guard < 60000 && !ended; guard++) {
        await A.clock.advance(step);
        await tick();
        var now = A.clock.now(), node = S.state.node;
        if (node !== lastNode) {
          lastNode = node; nodeAt = now; visited.push(node); res.nodeAt[node] = now - t0;
          if (o.fast) {                                          // fast taps skip through the lines: only what the last node left behind
            if (visited.length > 1) { checks++; if (S.stage.state().light !== 'normal') problems.push(node + ': light ' + S.stage.state().light + ' left by the previous node'); }
          } else checkAt = E.camExempt(S.story.nodes[node] || {}) ? null : { id: node, at: now + 520 };
        }
        if (checkAt && now >= checkAt.at) {
          var st = S.stage.state();
          if (node === checkAt.id) {
            checks++;
            if (Math.abs(st.zoom - 1) > 0.001) problems.push(node + ': camera zoom ' + st.zoom + ' at node start');
            if (st.light !== 'normal') problems.push(node + ': light ' + st.light + ' at node start');
          }
          checkAt = null;
        }
        var choices = document.querySelectorAll('#choices .choice');
        var cont = document.getElementById('cont').style.visibility === 'visible';
        var cardUp = !document.getElementById('card').hidden;
        var s2 = node + '|' + document.getElementById('text').textContent + '|' + choices.length + '|' + cardUp;
        if (s2 !== sig) { sig = s2; sigAt = now; }
        if (now - sigAt > 25000) { res.stuck = 'stuck at ' + node + ': "' + document.getElementById('text').textContent.slice(0, 50) + '"'; break; }
        if (choices.length) {
          if (o.fast || now - sigAt >= 700) { (o.pick === 'last' ? choices[choices.length - 1] : choices[0]).click(); await tick(); }
          continue;
        }
        if (cont) { if (contAt == null) contAt = now; } else contAt = null;
        if (cardUp) { if (cardAt == null) cardAt = now; } else cardAt = null;
        if (o.fast) E.tap();
        else if ((contAt != null && now - contAt >= 700) || (cardAt != null && now - cardAt >= 700)) { E.tap(); contAt = null; cardAt = null; }
      }
      res.ms = A.clock.now() - t0;
      res.ending = ended;
      await A.clock.advance(3000);                               // let the last bg work (a waiter leaving, a fade) land
      await tick();
      res.fx = document.getElementById('fx').children.length;
      res.fxBack = document.getElementById('fx-back').children.length;
      res.cam = S.stage.state().zoom;
      res.light = S.stage.state().light;
    } finally {
      E.stop();
      if (restore) restore();
      console.error = saved.err;
      Object.keys(saved.mg).forEach(function (k) { S.minigames[k].play = saved.mg[k]; });
      title.hidden = titleWas;
      A.clock.manual(false); A.clock.rate = 1; A.motion = null; R.idleEnabled = true;
      S.state = saved.state; S.save = saved.save; S.audio.play = saved.play; S.specials.theEnd = saved.end;
    }
    res.checks = checks;
    return res;
  }

  var TIMES = {};
  function verify(r, name) {
    T.assert(!r.stuck, r.stuck);
    T.assert(r.ending, name + ': no ending reached (last node ' + r.visited[r.visited.length - 1] + ')');
    T.deepEqual(r.errors, [], name + ': console errors');
    T.deepEqual(r.problems, [], name + ': node-start camera / light');
    T.equal(r.fx, 0, name + ': #fx empty at the end');
    T.equal(r.fxBack, 0, name + ': #fx-back empty at the end');
    T.equal(r.light, 'normal', name + ': light normal at the end');
  }

  T.describe('story choreography: playthroughs (manual clock, mini-games skipped)', function () {
    T.it('fast taps (70 ms), first choice: reaches an ending, nothing stuck, camera and light normal, #fx empty', async function () {
      var r = await playthrough({ fast: true, pick: 'first' });
      verify(r, 'fast/first');
      TIMES.fastAfter = r.ms; TIMES.fastEnding = r.ending;
    });
    T.it('fast taps (70 ms), last choice: reaches an ending', async function () {
      var r = await playthrough({ fast: true, pick: 'last' });
      verify(r, 'fast/last');
      TIMES.fastLast = r.ending;
    });
    T.it('fast taps, anim fields stripped (the "before" run): reaches an ending', async function () {
      var r = await playthrough({ fast: true, pick: 'first', strip: true });
      T.assert(!r.stuck && r.ending, 'stripped run: ' + (r.stuck || 'no ending'));
      TIMES.fastBefore = r.ms;
    });
    T.it('normal-pace taps (700 ms after each line), first choice: camera and light normal at every node start', async function () {
      var r = await playthrough({ fast: false, pick: 'first' });
      verify(r, 'normal/first');
      T.assert(r.checks >= 25, 'only ' + r.checks + ' node-start checks');
      TIMES.normalAfter = r.ms;
    });
    T.it('normal-pace taps, last choice: camera and light normal at every node start', async function () {
      var r = await playthrough({ fast: false, pick: 'last' });
      verify(r, 'normal/last');
      T.assert(r.checks >= 20, 'only ' + r.checks + ' node-start checks');
    });
    T.it('normal-pace taps, anim fields stripped (the "before" run)', async function () {
      var r = await playthrough({ fast: false, pick: 'first', strip: true });
      T.assert(!r.stuck && r.ending, 'stripped run: ' + (r.stuck || 'no ending'));
      TIMES.normalBefore = r.ms;
    });
    T.it('timing report: fast-tap time within +10% of before; normal-pace before / after logged', function () {
      var msg = 'playthrough (manual clock): fast taps before ' + Math.round(TIMES.fastBefore) + ' ms, after ' + Math.round(TIMES.fastAfter) +
        ' ms (' + (100 * (TIMES.fastAfter / TIMES.fastBefore - 1)).toFixed(1) + '%); normal pace before ' + Math.round(TIMES.normalBefore) + ' ms, after ' +
        Math.round(TIMES.normalAfter) + ' ms (' + (100 * (TIMES.normalAfter / TIMES.normalBefore - 1)).toFixed(1) + '%)';
      console.log('[story.anim] ' + msg);
      window.__STORY_ANIM_TIMES__ = TIMES;
      T.assert(TIMES.fastAfter <= TIMES.fastBefore * 1.10, msg);
    });
  });
})(window.Spooms, window.T);
