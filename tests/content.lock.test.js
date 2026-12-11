/* Content lock (ANIMATION_PLAN.md 12.4): story text, branching, fx, set, if, and line sfx must not change
   while choreography (anim / cue) is added. Golden: tests/golden/story.golden.js. */
(function (S, T) {
  'use strict';
  var G = window.__STORY_GOLDEN__;
  var N = S.lockNormalize;

  T.describe('content lock: story nodes', function () {
    T.it('golden and normaliser are loaded', function () {
      T.assert(G && G.nodes, 'window.__STORY_GOLDEN__ missing');
      T.assert(N && N.snapshot, 'S.lockNormalize missing');
    });
    if (!G || !N) return;
    var now = N.snapshot(S);

    T.it('same set of node ids', function () {
      T.deepEqual(Object.keys(now.nodes).sort(), Object.keys(G.nodes).sort());
    });
    Object.keys(G.nodes).forEach(function (id) {
      T.it('node ' + id + ' (anim/cue stripped) unchanged', function () {
        T.assert(id in now.nodes, 'node missing: ' + id);
        T.equal(now.nodes[id], G.nodes[id]);
      });
      T.it('node ' + id + ' line sfx unchanged (as sfx or inside anim)', function () {
        T.deepEqual(now.sfx[id] || null, G.sfx[id] || null);
      });
    });
  });

  T.describe('content lock: shared constants', function () {
    if (!G || !N) return;
    var now = N.snapshot(S).consts;
    ['LIMITS', 'ENDINGS', 'STATS'].forEach(function (k) {
      T.it('S.' + k + ' unchanged', function () { T.deepEqual(now[k], G.consts[k]); });
    });
    /* Mini-game constants live in closures; they are locked by: node tests/tools/check-lock.js */
  });
})(window.Spooms, window.T);
