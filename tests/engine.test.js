/* Engine on the hidden sandbox: clock-based typewriter, tap skip/advance, cues, stop() cleanup, hidden tabs, resume.
   Runs on the manual clock; saves, sounds and S.state are stubbed/restored so the player's real save is never touched. */
(function (S, T) {
  'use strict';
  var A = S.anim, E = S.engine, ST = A.steps;
  var NODE_PREFIX = 'tt_';

  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }
  function text() { return document.getElementById('text').textContent; }
  function contShown() { return document.getElementById('cont').style.visibility === 'visible'; }
  function fresh() { return { node: 'c0_start', scene: null, cast: {}, stats: { bill: 0, rant: 10, shock: 10, gut: 10, pint: 35, moped: 0 }, flags: {} }; }

  function withEngine(nodes, fn) {
    return async function () {
      var saved = { state: S.state, save: S.save, play: S.audio.play }, played = [];
      S.state = fresh();
      S.save = function () {};
      S.audio.play = function (n) { played.push(n); };
      E.stop();
      S.rig.idleEnabled = false;
      S.story.add(nodes);
      A.clock.manual(true);
      A.motion = 'full';                      // independent of the machine's reduced-motion setting
      A.debug.simulateHidden(false);          // ...and of the test pane being a background tab
      try { await fn(played); }
      finally {
        E.stop();
        A.debug.simulateHidden(false);
        A.clock.manual(false);
        A.clock.rate = 1;
        A.motion = null; S.rig.idleEnabled = true;
        nodes.forEach(function (n) { delete S.story.nodes[n.id]; });
        S.state = saved.state; S.save = saved.save; S.audio.play = saved.play;
      }
    };
  }
  function node(id, lines, extra) { return Object.assign({ id: NODE_PREFIX + id, cast: { pike: 'deadpan' }, lines: lines }, extra || {}); }
  function go(id) { E.go(NODE_PREFIX + id); }

  T.describe('engine: typewriter', function () {
    var N = [node('type', [{ s: 'pike', t: 'Hello *there* world' }, { t: 'Second line' }])];

    T.it('types by the clock: 9 ms per char, any slicing gives the same text', withEngine(N, async function () {
      go('type');
      T.equal(text(), 'H', 'first char immediately');
      T.assert(!contShown());
      await A.clock.advance(40);
      var partial = text();
      T.assert(partial.length > 1 && partial.length < 17, 'partial: ' + partial);
      await A.clock.advance(200);
      T.equal(text(), 'Hello there world');
      T.assert(contShown(), 'continue marker shown');
      T.equal(document.getElementById('text').children[1].tagName, 'EM', 'emphasis span kept');
    }));

    T.it('a late (throttled) timer still renders the right number of chars', withEngine(N, async function () {
      go('type');
      await A.clock.advance(1000);   // a single jump, as a throttled tab would give
      T.equal(text(), 'Hello there world');
    }));

    T.it('big lines type at 90 ms per char', withEngine([node('big', [{ t: 'MOPED', big: true }])], async function () {
      go('big');
      await A.clock.advance(180); T.equal(text(), 'MOP');
      await A.clock.advance(300); T.equal(text(), 'MOPED');
    }));
  });

  T.describe('engine: tap semantics', function () {
    var LONG = 'Typed after the wait, and then some more words to type out here';
    var N = [
      node('taps', [{ s: 'pike', t: 'First line here' }, { t: 'Second line here' }]),
      node('before', [{ t: LONG, anim: [{ do: 'wait', ms: 1000, when: 'before' }] }, { t: 'Next' }]),
      node('with', [{ t: 'Short', anim: [{ do: 'wait', ms: 2000 }] }, { t: 'Following' }])
    ];

    T.it('tap while typing completes the text; tap again advances', withEngine(N, async function () {
      go('taps');
      await A.clock.advance(30);
      E.tap();
      T.equal(text(), 'First line here');
      T.assert(contShown());
      E.tap(); await tick();
      T.equal(text().charAt(0), 'S', 'advanced to the second line: ' + text());
    }));

    T.it('tap during a `before` animation skips it (no advance), and the next tap within 250 ms is swallowed', withEngine(N, async function () {
      go('before');
      await tick();
      T.equal(text(), '', 'nothing typed while the before-lane runs');
      await A.clock.advance(500);
      T.equal(text(), '');
      E.tap(); await tick();
      T.assert(text().length > 0, 'typing began after the skip: "' + text() + '"');
      E.tap();                                   // inside the swallow window: ignored
      T.assert(text() !== LONG, 'double tap did not finish the text');
      await A.clock.advance(300);
      T.assert(text() !== LONG, 'still typing');
      E.tap();                                   // finishes the text
      T.equal(text(), LONG);
      E.tap(); await tick();
      T.equal(text(), 'N', 'now it advances');
    }));

    T.it('tap after the text while a `with` animation runs skips it instead of advancing', withEngine(N, async function () {
      go('with');
      await A.clock.advance(100);
      T.equal(text(), 'Short');
      E.tap(); await tick();
      T.equal(text(), 'Short', 'still on the same line');
      await A.clock.advance(300);                // past the swallow window
      E.tap(); await tick();
      T.equal(text().charAt(0), 'F', 'advanced: ' + text());
    }));

    T.it('a tap with no line running does nothing', withEngine(N, async function () {
      E.tap();
      T.equal(text(), '');
    }));
  });

  T.describe('engine: cues', function () {
    var seen = [];
    function rec(name) { return function (ctx) { seen.push(name + '@' + ctx.scale + ':' + text().length); }; }
    var N = [node('cues', [{
      t: 'One *two* three',
      anim: [
        { do: 'call', cue: 'end', fn: rec('end') },
        { do: 'call', cue: 'two', fn: rec('two') },
        { do: 'call', cue: 0.5, fn: rec('half') },
        { do: 'call', cue: 'zzz-missing', fn: rec('missing') },
        { do: 'call', fn: rec('with') }
      ]
    }])];

    T.it('cues fire when the (marker-stripped) text reaches them, in text order', withEngine(N, async function () {
      seen.length = 0;
      go('cues');
      T.deepEqual(seen, ['with@1:0'], 'the with-lane starts together with the typewriter');
      await A.clock.advance(30);
      T.equal(seen.length, 1, 'no cue yet');
      await A.clock.advance(300);
      T.equal(seen.map(function (s) { return s.split('@')[0]; }).join(','), 'with,two,half,end,missing');
      T.assert(/^two@1:(7|8|9|10)$/.test(seen[1]), 'two fired just after "One two": ' + seen[1]);
    }));

    T.it('tapping to finish fires pending cues at once, accelerated', withEngine(N, async function () {
      seen.length = 0;
      go('cues');
      await A.clock.advance(20);
      E.tap();
      var rest = seen.slice(1);
      T.equal(rest.length, 4);
      T.assert(rest.every(function (s) { return /@0\.35:/.test(s); }), 'accelerated: ' + rest.join(' '));
      T.assert(/^two/.test(rest[0]), 'still in text order');
    }));
  });

  T.describe('engine: stop(), events, hidden, resume', function () {
    var CAST = { geeza: 'deadpan', pike: 'happy', plonka: 'smug' };
    var N = [
      node('moped', [{ event: 'moped' }, { t: 'after' }], { cast: CAST }),
      node('hid', [{ t: 'Hello hidden world', anim: [{ do: 'wait', ms: 5000, when: 'before' }, { do: 'wait', ms: 5000 }] }]),
      node('res', [{ t: 'Resumed text' }], { cast: undefined }),
      node('choice', [{ t: 'Pick' }], { choices: [{ t: 'Left', go: NODE_PREFIX + 'left' }, { t: 'Right', go: NODE_PREFIX + 'left' }] }),
      node('left', [{ t: 'Went left' }]),
      node('flip', [{ event: 'xmasFlip' }], { scene: 'xmas', cast: CAST })
    ];

    function nothingLeft() {
      T.equal(document.getElementById('fx').children.length, 0, '#fx empty');
      T.equal(document.getElementById('fx-back').children.length, 0, '#fx-back empty');
      T.equal(A.debug.live().length, 0, 'no tracked handles');
      T.equal(A.debug.waapi().length, 0, 'no tracked WAAPI animations');
    }

    T.it('stop() mid-MOPED leaves no bottles, waiter, bursts or tracked animations', withEngine(N, async function () {
      go('moped');
      await tick();
      await A.clock.advance(1500);
      T.assert(document.getElementById('fx').children.length + document.getElementById('fx-back').children.length > 0, 'the set-piece is on stage');
      E.stop();
      nothingLeft();
      await A.clock.advance(5000);   // nothing may come back to life
      nothingLeft();
    }));

    T.it('stop() right at the start of MOPED is clean too', withEngine(N, async function () {
      go('moped'); await tick();
      E.stop();
      nothingLeft();
    }));

    T.it('taps during MOPED do nothing: it takes as long as with no taps, then the look line reads as usual', withEngine(N, async function (played) {
      var cont = document.getElementById('cont');
      async function untilLine(mash) {
        E.stop(); played.length = 0;
        go('moped'); await tick();
        for (var t = 0; t < 14000; t += 50) {
          if (text()) return t;
          T.equal(cont.style.visibility, 'hidden', 'no "tap me" arrow while it plays');
          if (mash) { E.tap(); E.tap(); E.tap(); }
          await A.clock.advance(50); await tick();
        }
        return -1;
      }
      var calm = await untilLine(false), mashed = await untilLine(true);
      T.assert(calm > 2000, 'it really plays: ' + calm + ' ms');
      T.equal(mashed, calm, 'tapping does not shorten it');
      await A.clock.advance(1500);
      T.assert(text().indexOf('waiter shuffles off') >= 0, 'the look line: "' + text() + '"');
      T.equal(cont.style.visibility, 'visible', 'the arrow is back');
      T.deepEqual(played.filter(function (n) { return n === 'crash'; }), ['crash'], 'one crash');
      E.tap(); await tick();
      T.equal(text(), 'M', 'taps work again');
    }));

    T.it('the Christmas flip can still be skipped', withEngine(N, async function () {
      T.assert(S.events.moped.unskippable, 'MOPED is unskippable');
      T.assert(!S.events.xmasFlip.unskippable, 'the flip is not');
    }));

    T.it('MOPED played out in full: look line, then the MOPED line, then the next line', withEngine(N, async function (played) {
      go('moped');
      await tick();
      await A.clock.advance(9500);
      T.assert(text().indexOf('waiter shuffles off') >= 0, 'look line: ' + text());
      T.equal(played.filter(function (n) { return n === 'crash'; }).length, 1);
      E.tap(); await tick();                 // past the look line (already fully typed)
      T.equal(text(), 'M', 'the big MOPED line starts typing');
      await A.clock.advance(1000);
      T.equal(text(), 'MOPED....');
      E.tap(); await tick();
      T.equal(text(), 'a', 'then the node carries on with its next line');
    }));

    T.it('xmasFlip event runs and stop() mid-flip is clean', withEngine(N, async function () {
      go('flip'); await tick();
      await A.clock.advance(600);
      E.stop();
      nothingLeft();
    }));

    T.it('a line typed while hidden completes instantly, and a before-animation does not stall it', withEngine(N, async function () {
      A.debug.simulateHidden(true);
      go('hid'); await tick();
      T.equal(text(), 'Hello hidden world');
      T.assert(contShown());
      E.tap(); await tick();
    }));

    T.it('going hidden mid-line completes the typing and finishes blocking animations', withEngine(N, async function () {
      go('hid'); await tick();
      T.equal(text(), '');
      A.debug.simulateHidden(true);
      await tick(); await tick();
      T.equal(text(), 'Hello hidden world');
    }));

    T.it('choices appear after the lines and clicking one runs its node', withEngine(N, async function (played) {
      go('choice');
      await A.clock.advance(300);
      E.tap(); await tick();
      var btns = document.getElementById('choices').querySelectorAll('button');
      T.equal(btns.length, 2);
      btns[0].click(); await tick();
      T.assert(played.indexOf('blip') >= 0);
      await A.clock.advance(300);
      T.equal(text(), 'Went left');
    }));

    T.it('resume() rebuilds scene and cast from the save and runs the node', withEngine(N, async function () {
      S.state.node = NODE_PREFIX + 'res'; S.state.scene = 'table'; S.state.cast = { pike: 'happy', geeza: 'deadpan' };
      E.resume(); await tick();
      T.assert(E.el.slots.pike.firstChild && E.el.slots.geeza.firstChild, 'cast drawn');
      T.assert(!E.el.slots.plonka.firstChild, 'absent cast member stays out');
      await A.clock.advance(300);
      T.equal(text(), 'Resumed text');
    }));

    T.it('an exiting character is cleared by a scope timer (and a cancelled run does not leak it)', withEngine(N, async function () {
      go('res'); await tick();
      E.setCast({ pike: 'happy' }, true);
      await A.clock.advance(1200);                        // walked in
      E.setCast({ pike: null }, true);
      if (typeof document.createElement('div').animate === 'function') T.assert(E.el.slots.pike.classList.contains('exit'), 'walking off');   // no WAAPI: it is gone at once
      await A.clock.advance(1100); await tick();
      T.assert(!E.el.slots.pike.firstChild, 'slot emptied after the exit');
      E.setCast({ geeza: 'happy' }, true);
      E.setCast({ geeza: null }, true);
      E.stop();
      T.equal(A.debug.live().length, 0);
    }));
  });
  T.describe('engine: cast through the rig (Phase 3b)', function () {
    var N = [
      node('rig', [{ s: 'pike', e: 'happy', t: 'Hello there my friends' }, { t: 'Second' }], { cast: { pike: 'deadpan', geeza: 'neutral' } }),
      node('rig2', [{ cast: { plonka: 'smug|glass' }, t: 'Plonka joins' }], { cast: { pike: 'deadpan' } }),
      node('rig3', [{ t: 'Resumed' }], { cast: undefined })
    ];
    var REAL = typeof document.createElementNS === 'function';

    T.it('setCast builds each rig once; a new spec morphs in place (same nodes), props pop, getCast mirrors it', withEngine(N, async function () {
      go('rig'); await tick();
      var r = S.rig.get('pike');
      T.assert(r && E.el.slots.pike.firstChild === r.mover, 'pike rig in its slot');
      T.assert(!S.rig.get('plonka'), 'absent member has no rig');
      var svg = r.svg, mouth = r.part('mouth-shape');
      E.setExpr('pike', 'shocked');
      T.equal(E.getCast().pike, 'shocked');
      E.setCast({ pike: 'annoyed|cup' }, true);
      T.equal(S.rig.get('pike'), r, 'same rig');
      T.assert(r.svg === svg && r.part('mouth-shape') === mouth, 'same svg and nodes');
      E.setExpr('pike', 'happy');
      T.equal(E.getCast().pike, 'happy|cup', 'setExpr keeps the prop');
      T.equal(r.state.prop, 'cup');
      await A.clock.advance(400);
    }));

    T.it('the speaker flaps as the line types, listeners may glance, and everything settles after the line', withEngine(N, async function () {
      go('rig'); await tick();
      A.seed('engine-flap');
      var r = S.rig.get('pike');
      await A.clock.advance(60);
      if (REAL) T.assert(E.el.slots.pike.classList.contains('talking'), 'talking class on the speaker');
      T.assert(r.state.talking, 'rig is talking');
      await A.clock.advance(1500);
      if (REAL) T.assert(r.stats.flaps >= 3, 'flaps: ' + r.stats.flaps);
      E.tap(); await tick();
      T.assert(!r.state.talking && !E.el.slots.pike.classList.contains('talking'), 'silenced on advance');
    }));

    T.it('node-start cast settles (no slide); a line-level addition enters; stop() removes every rig', withEngine(N, async function () {
      go('rig2'); await tick();
      var p = S.rig.get('pike');
      T.assert(p, 'pike built at node start');
      var tweens = A.debug.live().filter(function (h) { return /^settle:/.test(h.label); });
      if (REAL) T.assert(tweens.length === 1, 'settle running for the node-start cast: ' + tweens.length);
      await A.clock.advance(400);
      var pl = S.rig.get('plonka');
      T.assert(pl && pl.state.prop === 'glass', 'plonka added by the line, with the prop');
      if (REAL) T.assert(A.debug.live().some(function (h) { return /^enter:plonka/.test(h.label); }), 'entering');
      E.stop();
      T.equal(S.rig.names().length, 0, 'no rigs left');
      T.equal(A.debug.live().length, 0);
      T.assert(!E.el.slots.pike.firstChild && !E.el.slots.plonka.firstChild);
    }));

    T.it('jump() hops the mover and returns a background handle', withEngine(N, async function () {
      go('rig'); await tick();
      var h = E.jump('pike');
      T.assert(h && h.bg, 'handle');
      T.equal(E.jump('plonka'), null, 'nobody there');
      await A.clock.advance(700);
      T.assert(h.done);
    }));

    T.it('resume() builds rigs instantly with the saved specs applied, no entrance animation', withEngine(N, async function () {
      S.state.node = NODE_PREFIX + 'rig3'; S.state.scene = 'table'; S.state.cast = { pike: 'sad|cup', geeza: 'smug' };
      E.resume(); await tick();
      var p = S.rig.get('pike');
      T.assert(p && S.rig.get('geeza'), 'rigs exist');
      T.equal(p.state.prop, 'cup');
      T.equal(A.debug.live().filter(function (h) { return /^(enter|settle):/.test(h.label); }).length, 0, 'no entrance animation');
    }));
  });
  T.describe('engine: scenes, cards and the camera (Phase 2)', function () {
    var G = S.stage;
    function card() { return document.getElementById('card'); }
    function shownScene() {
      var ls = Array.prototype.filter.call(document.getElementById('scene').children, function (c) { return c.classList && c.classList.contains('scene-layer'); });
      return ls.length ? ls[ls.length - 1].getAttribute('data-scene') : null;
    }
    var N = [
      node('card', [{ t: 'After the card' }], { card: { title: 'Chapter' }, scene: 'bar' }),
      node('cardfb', [{ t: 'Flash line' }], { card: { title: 'Flashback' }, scene: 'hotel', cast: { geeza: 'neutral' } }),
      node('plain', [{ t: 'Plain' }]),
      node('exempt', [{ t: 'Camera node', anim: [{ do: 'cam', cmd: 'shake' }] }]),
      node('wipeline', [{ scene: 'bar', cast: { geeza: 'neutral' }, t: 'Typed after the wipe' }, { t: 'Next' }]),
      node('wipenode', [{ t: 'In the bar' }], { scene: 'bar' }),
      node('rawcard', [{ t: 'x' }], { card: { title: 'Same scene card' } })
    ];

    T.it('card + scene: the card shows over the old scene, the new one swaps in under it, then the card dismisses', withEngine(N, async function () {
      E.setScene('table', { trans: 'cut' });
      go('card'); await tick();
      T.equal(card().hidden, false, 'the card is up');
      T.equal(G.scene(), 'table', 'still the old scene under the card');
      T.equal(text(), '');
      await A.clock.advance(450);
      T.equal(G.scene(), 'bar', 'swapped under the card');
      T.equal(shownScene(), 'bar');
      T.equal(G.state().transitioning, false, 'a cut, invisible under the card');
      T.equal(card().hidden, false, 'the card is still showing');
      T.equal(text(), '', 'no text while the card is up');
      E.tap(); await tick();
      await A.clock.advance(300);
      T.equal(card().hidden, true, 'dismissed');
      await A.clock.advance(100);
      T.equal(text(), 'After the card');
    }));

    T.it('card + scene: tapping the card early still swaps the scene (under the fading card)', withEngine(N, async function () {
      E.setScene('table', { trans: 'cut' });
      go('card'); await tick();
      E.tap(); await tick();
      T.equal(G.scene(), 'bar');
      await A.clock.advance(400);
      T.equal(card().hidden, true);
    }));

    T.it('card + flashback: the card dismisses over the old scene, then flashIn plays before any text', withEngine(N, async function () {
      E.setScene('table', { trans: 'cut' });
      go('cardfb'); await tick();
      await A.clock.advance(1000);
      T.equal(G.scene(), 'table', 'no swap while the card is up');
      T.equal(E.getCast().geeza, undefined, 'the flashback cast has not arrived yet');
      E.tap(); await tick();
      T.equal(G.scene(), 'hotel', 'flashIn started');
      T.equal(G.state().transitioning, true);
      T.equal(text(), '', 'the line waits for the transition');
      await A.clock.advance(300);
      T.equal(text(), '');
      await A.clock.advance(600);
      T.equal(G.state().transitioning, false);
      T.equal(G.state().flashback, true);
      T.equal(E.getCast().geeza, 'neutral', 'the cast arrived at the swap point');
      await A.clock.advance(200);
      T.equal(text(), 'Flash line');
    }));

    T.it('a card on the same scene just shows and dismisses', withEngine(N, async function () {
      E.setScene('table', { trans: 'cut' });
      go('rawcard'); await tick();
      T.equal(card().hidden, false);
      await A.clock.advance(500);
      T.equal(G.scene(), 'table');
      E.tap(); await tick();
      await A.clock.advance(300);
      T.equal(card().hidden, true);
    }));

    T.it('the camera resets at every node start', withEngine(N, async function () {
      G.cam({ zoom: 1.3, on: 'pike', ms: 0 });
      T.equal(G.state().zoom, 1.3);
      go('plain'); await tick();
      await A.clock.advance(500);
      T.equal(G.state().zoom, 1, 'back to identity');
      T.assert(!document.getElementById('camera').style.transform);
    }));

    T.it('a node whose first line sets the camera keeps it (camExempt)', withEngine(N, async function () {
      T.equal(E.camExempt(S.story.nodes[NODE_PREFIX + 'exempt']), true);
      T.equal(E.camExempt(S.story.nodes[NODE_PREFIX + 'plain']), false);
      G.cam({ zoom: 1.3, on: 'pike', ms: 0 });
      go('exempt'); await tick();
      await A.clock.advance(500);
      T.equal(G.state().zoom, 1.3, 'not reset');
    }));

    T.it('a line-level scene change wipes first; the text types after it, and the cast changes under the panel', withEngine(N, async function () {
      E.setScene('table', { trans: 'cut' });
      go('wipeline'); await tick();
      T.equal(E.getCast().geeza, undefined);
      T.equal(G.scene(), 'bar');
      await A.clock.advance(100);
      T.equal(text(), '');
      T.equal(shownScene(), 'table', 'old scene under the panel');
      await A.clock.advance(200);
      T.equal(shownScene(), 'bar', 'swapped');
      T.equal(E.getCast().geeza, 'neutral', 'cast changed at the swap');
      T.equal(text(), '', 'still wiping');
      await A.clock.advance(400);
      T.equal(text().length > 0, true, 'text typing after the wipe: "' + text() + '"');
    }));

    T.it('tapping during the wipe skips it (lands on the new scene) and the text starts', withEngine(N, async function () {
      E.setScene('table', { trans: 'cut' });
      go('wipeline'); await tick();
      await A.clock.advance(100);
      E.tap(); await tick(); await tick();
      T.equal(shownScene(), 'bar');
      T.equal(G.state().layers, 1);
      T.equal(G.state().transitioning, false);
      T.assert(text().length > 0, 'typing began: "' + text() + '"');
    }));

    T.it('a node-level scene change (no card) wipes before its lines', withEngine(N, async function () {
      E.setScene('table', { trans: 'cut' });
      go('wipenode'); await tick();
      await A.clock.advance(200);
      T.equal(text(), '');
      await A.clock.advance(600);
      T.equal(text().length > 0, true);
      T.equal(shownScene(), 'bar');
    }));

    T.it('default transitions: wipe between locations, flashIn / flashOut around flashbacks, cut from nothing', withEngine(N, async function () {
      var seen = [], real = G.setScene;
      G.setScene = function (n, o) { seen.push(o.trans); return real.call(G, n, o); };
      try {
        E.setScene('table');                       // from nothing
        E.setScene('outside');
        E.setScene('hotel');
        E.setScene('xmas');                        // flashback to flashback
        E.setScene('kitchen4am');
        E.setScene('train');
      } finally { G.setScene = real; }
      T.deepEqual(seen, ['cut', 'wipe', 'flashIn', 'cut', 'cut', 'flashOut']);
    }));

    T.it('stop() resets camera, light and any transition; resume() restores the scene with a cut', withEngine(N, async function () {
      E.setScene('table', { trans: 'cut' });
      go('plain'); await tick();
      G.cam({ zoom: 1.2, on: 'plonka', ms: 0 });
      G.light('dim', { ms: 400 });
      E.setScene('hotel');
      await A.clock.advance(100);
      E.stop();
      T.equal(G.state().zoom, 1);
      T.equal(G.state().light, 'normal');
      T.equal(G.state().transitioning, false);
      T.equal(G.state().layers, 1);
      T.equal(A.debug.live().length, 0);
      S.state.node = NODE_PREFIX + 'plain'; S.state.scene = 'hotel'; S.state.cast = {};
      E.resume(); await tick();
      T.equal(G.scene(), 'hotel');
      T.equal(G.state().transitioning, false, 'cut');
      T.equal(G.state().flashback, true);
    }));

    T.it('MOPED and the flip shake the stage wrapper (#shake), never #stage, and the flash is the grade layer', withEngine(N, async function () {
      var calls = [], realShake = G.shake, realFlash = G.flash;
      G.shake = function (p, o) { calls.push('shake:' + p); return realShake.call(G, p, o); };
      G.flash = function (o) { calls.push('flash'); return realFlash.call(G, o); };
      try {
        var CAST = { geeza: 'deadpan', pike: 'happy', plonka: 'smug' };
        S.story.add([node('m2', [{ event: 'moped' }], { cast: CAST }), node('f2', [{ event: 'xmasFlip' }], { scene: 'xmas', cast: CAST })]);
        go('m2'); await tick();
        await A.clock.advance(2500);
        E.stop();
        go('f2'); await tick();
        await A.clock.advance(2800);
        E.stop();
      } finally { G.shake = realShake; G.flash = realFlash; delete S.story.nodes[NODE_PREFIX + 'm2']; delete S.story.nodes[NODE_PREFIX + 'f2']; }
      T.assert(calls.indexOf('shake:m') >= 0, 'MOPED: medium shake: ' + calls.join());
      if (typeof document.createElement('div').animate === 'function') {   // the flip needs the Web Animations API
        T.assert(calls.indexOf('shake:l') >= 0 && calls.indexOf('flash') >= 0, 'flip: large shake and flash: ' + calls.join());
      }
      T.assert(!document.getElementById('stage').style.transform, '#stage itself is never transformed');
    }));
  });
})(window.Spooms, window.T);
