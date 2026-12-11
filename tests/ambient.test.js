/* Phase 6: S.ambient (scene life), the scene hooks, the actors and the `ambient` step.
   1. Art at rest (frame 0) is unchanged: every scene draws like the vendored v1 (tests/legacy/scenes.v1.js, S.scenesV1) within an
      anti-aliasing tolerance (canvas only; skipped cleanly elsewhere).
   2. Behaviour (needs a real DOM; in the Node stub only the API surface and the draw strings are checked): every scene starts
      >= 2 ambient elements, the budget holds, stop / scene change / engine.stop leave nothing behind, hidden / #mg / #title /
      transitions pause it, reduced motion drops the vestibular loops, the actors resolve and are skippable.
   Manual clock; saves and sounds are stubbed. The tests page has no stylesheet, so CSS keyframes are not observable here: the
   tests look at classes ("amb-on"), handles and DOM state. */
(function (S, T) {
  'use strict';
  var A = S.anim, G = S.stage, AM = S.ambient;
  var REAL = (function () { try { var d = document.createElement('div'); d.innerHTML = '<i class="x"></i>'; return !!d.querySelector('.x'); } catch (e) { return false; } })();

  function fresh() { return { node: 'c0_start', scene: null, cast: {}, stats: { bill: 0, rant: 10, shock: 10, gut: 10, pint: 35, moped: 0 }, flags: {}, stage: { pos: {}, items: {}, light: 'normal' } }; }
  function byId(id) { return document.getElementById(id); }
  function ambOn() { return document.querySelectorAll('.amb-on').length; }
  function layer() { var l = byId('scene').querySelectorAll('.scene-layer'); return l[l.length - 1]; }
  function q(sel) { return layer().querySelector(sel); }
  function ambHandles() { return A.debug.live().filter(function (h) { return /^amb:|^glint|^legs|^needle|^dave|^pj|^pigeon|^door|^crowd|^pensioners|^mw|^microwave/.test(h.label); }); }

  var SCENES = [['table', {}], ['bar', {}], ['outside', {}], ['hotel', {}], ['xmas', {}], ['xmasCrash', {}], ['kitchen4am', {}],
    ['train', { dest: 'chester' }], ['town', { dest: 'manchester' }], ['town', { dest: 'liverpool' }], ['town', { dest: 'chester' }]];

  function withAmbient(scene, flags, fn) {
    return async function () {
      var saved = { state: S.state, save: S.save, play: S.audio.play }, mg = byId('mg'), title = byId('title'), wasMg = mg.hidden, wasTitle = title.hidden;
      S.state = fresh(); S.state.flags = Object.assign({}, flags || {});
      S.save = function () {}; S.audio.play = function () {};
      mg.hidden = true; title.hidden = true;
      S.engine.stop();
      G.reset({ scene: true });
      AM.stopAll();
      AM.setBudget(null); AM.setLowEnd(false);
      A.clock.manual(true);
      A.motion = 'full';
      A.debug.simulateHidden(false);
      A.seed('ambient-tests');
      try {
        if (scene) G.setScene(scene, { trans: 'cut' });
        await fn();
      } finally {
        S.engine.stop();
        G.reset({ scene: true });
        AM.stopAll();
        AM.setBudget(null); AM.setLowEnd(false);
        mg.hidden = wasMg; title.hidden = wasTitle;
        A.debug.simulateHidden(false);
        A.clock.manual(false);
        A.clock.rate = 1;
        A.motion = null;
        S.state = saved.state; S.save = saved.save; S.audio.play = saved.play;
      }
    };
  }

  /* ------------------------------------------------------------ API + draw strings (every environment) */
  T.describe('ambient: API and scene hooks', function () {
    T.it('S.ambient exposes the API and the `ambient` step is registered', function () {
      ['start', 'stop', 'stopAll', 'sync', 'hold', 'refresh', 'actor', 'budget', 'state', 'count'].forEach(function (k) { T.assert(typeof AM[k] === 'function', 'S.ambient.' + k); });
      T.assert(A.steps.registry.ambient, 'ambient step');
      T.deepEqual(AM.actors.slice().sort(), ['crowd', 'dave', 'door', 'microwave', 'pensioners', 'pigeon']);
    });
    T.it('every scene carries an ambient list (the town one depends on the destination)', function () {
      ['table', 'bar', 'outside', 'hotel', 'xmas', 'xmasCrash', 'kitchen4am', 'train', 'town'].forEach(function (n) {
        var a = S.scenes[n].ambient, list = typeof a === 'function' ? a({ flags: { dest: 'manchester' } }) : a;
        T.assert(Array.isArray(list) && list.length >= 2, n + ' ambient list');
        list.forEach(function (it) { T.assert(it.id && (it.css || it.add || it.sched || it.kind), n + ':' + it.id + ' has a technique'); });
      });
    });
    T.it('hotel tiles and the checkerboard floor are patterns now (about 320 fewer nodes), same look', function () {
      var svg = S.scenes.hotel.draw(fresh());
      T.assert(svg.indexOf('url(#hotelTile)') > 0 && svg.indexOf('url(#hotelFloor)') > 0, 'patterns used');
      T.assert((svg.match(/<rect/g) || []).length < 90, 'rect count ' + (svg.match(/<rect/g) || []).length);
      T.assert(S.scenes.defs.indexOf('id="hotelTile"') > 0 && S.scenes.defs.indexOf('id="hotelFloor"') > 0, 'defs');
      var old = S.scenesV1.hotel.draw(fresh());
      T.assert((old.match(/<rect/g) || []).length > 300, 'the legacy copy still draws the tiles one by one');
    });
    T.it('hooks are classed groups; the hidden actors start hidden; the art has no new ids', function () {
      var t = S.scenes.table.draw(fresh()), b = S.scenes.bar.draw(fresh()), o = S.scenes.outside.draw(fresh());
      T.assert(/class="crowd" display="none"/.test(t) && /class="toilets-sign" display="none"/.test(t), 'crowd + toilets sign hidden');
      T.assert(/class="actor-dave"/.test(b) && /class="dv-beer"/.test(b) && /class="dv-live" display="none"/.test(b), 'Dave actor');
      T.assert(/data-pigeon="outside"/.test(o) && /class="door-gap"[^>]*display="none"/.test(o), 'pigeon + door');
      T.assert(/class="pens" display="none"/.test(S.scenes.hotel.draw(fresh())), 'pensioners hidden');
      T.assert(/class="posh-pair" display="none"/.test(S.scenes.town.draw({ flags: { dest: 'chester' } })), 'posh pigeons hidden');
      T.assert(/class="tr-scroll" display="none"/.test(S.scenes.train.draw({ flags: { dest: 'chester' } })), 'parallax layers hidden');
      [t, b, o].forEach(function (s) { T.assert(!/\sid="(?!flamingo|carpet|leopard)/.test(s), 'no ids in scene markup'); });
    });
    T.it('stage space: the toilets sign and the crowd stay on the stage (the sign is far right, the crowd inside SAFE)', function () {
      var t = S.scenes.table.draw(fresh()), xs = [], m, re = /class="a-person[^"]*" data-p="\d+"/g;
      T.assert(re.test(t), 'persons exist');
      var persons = t.slice(t.indexOf('class="crowd"'), t.indexOf('class="dog"'));
      var cx = /cx="(\d+)"/g;
      while ((m = cx.exec(persons))) xs.push(+m[1]);
      T.assert(xs.length >= 10, 'person shapes');
      xs.forEach(function (x) { T.assert(x >= G.SAFE.x0 && x <= G.SAFE.x1, 'crowd x ' + x + ' inside SAFE'); });
      T.assert(/TOILETS/.test(t));
    });
  });

  /* ------------------------------------------------------------ frame 0 pixels vs v1 (canvas) */
  var canvasOk = (function () {
    try {
      if (typeof Image === 'undefined' || typeof document === 'undefined') return false;
      var c = document.createElement('canvas');
      return typeof c.getContext === 'function' && !!c.getContext('2d') && typeof encodeURIComponent === 'function';
    } catch (e) { return false; }
  })();

  if (!canvasOk) {
    T.describe('ambient: frame 0 vs v1 (skipped: no canvas in this environment)', function () {
      T.it('skipped - run tests/index.html in a browser for the pixel comparison', function () { T.assert(true); });
    });
  } else {
    var CHANNEL_TOL = 8, MAX_PCT = 0.5;
    var DEFS_INNER = (function () { var m = /<defs>[\s\S]*<\/defs>/.exec(S.scenes.defs || ''); return m ? m[0] : ''; })();
    var toImage = function (svg, w, h) {
      var s = svg.replace(/^<svg /, '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" ').replace(/(<svg[^>]*>)/, '$1' + DEFS_INNER);
      return new Promise(function (res, rej) {
        var im = new Image();
        im.onload = function () { res(im); };
        im.onerror = function () { rej(new Error('SVG failed to rasterise')); };
        im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
      });
    };
    var pixels = function (im, w, h) {
      var c = document.createElement('canvas');
      c.width = w; c.height = h;
      var x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
      x.drawImage(im, 0, 0, w, h);
      return x.getImageData(0, 0, w, h);
    };
    var diffPct = function (a, b) {
      var n = 0, d = a.data, e = b.data;
      for (var i = 0; i < d.length; i += 4) {
        if (Math.abs(d[i] - e[i]) > CHANNEL_TOL || Math.abs(d[i + 1] - e[i + 1]) > CHANNEL_TOL || Math.abs(d[i + 2] - e[i + 2]) > CHANNEL_TOL) n++;
      }
      return n * 100 / (d.length / 4);
    };
    var results = window.__AMBIENT_PIXEL__ = { max: 0, worst: [] };
    var compare = async function (id, svgNew, svgOld, w, h) {
      var ims = await Promise.all([toImage(svgOld, w, h), toImage(svgNew, w, h)]);
      var pct = diffPct(pixels(ims[0], w, h), pixels(ims[1], w, h));
      results.worst.push({ id: id, pct: pct }); results.worst.sort(function (x, y) { return y.pct - x.pct; }); results.worst.length = Math.min(results.worst.length, 6);
      if (pct > results.max) results.max = pct;
      T.assert(pct <= MAX_PCT, id + ' differs from v1 by ' + pct.toFixed(3) + '% of pixels (limit ' + MAX_PCT + '%)');
    };

    T.describe('ambient: frame 0 matches the v1 art (<= ' + MAX_PCT + '% of pixels off by > ' + CHANNEL_TOL + '/255)', function () {
      T.it('S.scenesV1 is vendored', function () { T.assert(S.scenesV1 && S.scenesV1.table && S.scenesV1.town, 'S.scenesV1'); });
      SCENES.forEach(function (sc) {
        var id = sc[0] + (sc[1].dest ? ':' + sc[1].dest : '');
        T.it(id + ' draws as it did', async function () {
          var st = fresh(); st.flags = Object.assign({}, sc[1]);
          await compare(id, S.scenes[sc[0]].draw(st), S.scenesV1[sc[0]].draw(st), 800, 450);
        });
      });
      T.it('table items (the foreground svg) draw as they did, with and without state', async function () {
        var st = fresh(); st.flags.table = 12;
        await compare('tableItems', S.scenes.tableItems(st), S.scenesV1.tableItems(st), 600, 80);
        st.stage.items = { mugL: 'full', brown: 'toppled', monster: 'off', rain: 'on' };
        await compare('tableItems+state', S.scenes.tableItems(st), S.scenesV1.tableItems(st), 600, 80);
      });
    });
  }

  if (!REAL) {
    T.describe('ambient: behaviour (skipped: needs a real DOM)', function () {
      T.it('skipped - run tests/index.html in a browser', function () { T.assert(true); });
    });
    return;
  }

  /* ------------------------------------------------------------ behaviour */
  T.describe('ambient: every scene lives', function () {
    SCENES.forEach(function (sc) {
      var id = sc[0] + (sc[1].dest ? ':' + sc[1].dest : '');
      T.it(id + ' starts at least 2 ambient elements in full motion and stays inside the budget', withAmbient(sc[0], sc[1], async function () {
        var st = AM.state();
        T.equal(st.length, 1, 'one instance');
        T.equal(st[0].name, sc[0]);
        T.assert(st[0].running, 'running');
        T.assert(st[0].count >= 2, 'at least 2 running (' + st[0].count + '): ' + st[0].items.map(function (i) { return i.id + i.count; }).join(','));
        T.assert(st[0].count <= AM.budget(), 'within the budget ' + AM.budget());
        T.assert(ambOn() + (byId('fx').querySelector('.amb-rain') ? 1 : 0) >= 1, 'something is switched on in the DOM');
        await A.clock.advance(1500);                                   // loops and scheduled one-shots run without errors
        T.assert(AM.count() >= 2);
      }));
    });

    T.it('the budget never exceeds 12 (phone) / 20 (desktop): every scene at both caps, and the tail drops in priority order', withAmbient('table', {}, async function () {
      var all = SCENES.concat([]);
      for (var cap of [12, 20, 8, 5, 2]) {
        AM.setBudget(cap);
        for (var i = 0; i < all.length; i++) {
          S.state.flags = Object.assign({}, all[i][1]);
          G.setScene(all[i][0], { trans: 'cut', force: true });
          T.assert(AM.count() <= cap, all[i][0] + ' ' + AM.count() + ' > ' + cap);
        }
      }
      AM.setBudget(12);
      G.setScene('table', { trans: 'cut', force: true });
      var ids = AM.state()[0].items.map(function (i) { return i.id; });
      T.deepEqual(ids.slice(0, 3), ['lamps', 'steam', 'crowd'], 'priority order, lamps first');
      T.equal(AM.count(), 12, 'the phone budget is filled by the first three items');
      AM.setBudget(4);
      G.setScene('table', { trans: 'cut', force: true });
      var st = AM.state()[0];
      T.equal(st.items[0].id, 'lamps'); T.equal(st.items[0].count, 3);
      T.assert(st.count === 4 && st.items.every(function (i) { return i.id !== 'wlight'; }), 'the tail is gone: ' + JSON.stringify(st.items));
      AM.setBudget(null);
      T.assert(AM.budget() === 12 || AM.budget() === 20 || AM.budget() === 8, 'budget() is one of the device caps');
    }));

    T.it('low-end devices cap at 8', withAmbient('table', {}, async function () {
      AM.setLowEnd(true);
      T.assert(AM.budget() <= 8, 'budget ' + AM.budget());
      G.setScene('table', { trans: 'cut', force: true });
      T.assert(AM.count() <= 8 && AM.count() >= 5, 'count ' + AM.count());
      AM.setLowEnd(false);
    }));

    T.it('scheduled one-shots really fire over time (bar: tap glints, Dave wipes, Pyjama Man sips)', withAmbient('bar', {}, async function () {
      var tweens = 0, orig = A.tween;
      A.tween = function (el, kf, o) { if (o && o.label === 'glint') tweens++; return orig.apply(this, arguments); };
      try { await A.clock.advance(30000); } finally { A.tween = orig; }
      T.assert(tweens >= 3, 'tap glints fired ' + tweens + ' times');
      var pj = q('.pj-pint');
      T.assert(!pj.getAttribute('transform') || /translate/.test(pj.getAttribute('transform')), 'the pint is either down or mid-sip');
    }));
  });

  T.describe('ambient: ownership (scene change, engine.stop, no leaks)', function () {
    T.it('a scene change stops the old instance and starts the new one; the old nodes are off', withAmbient('table', {}, async function () {
      var before = ambOn(), steam = byId('table-front').querySelector('.a-steam');
      T.assert(before >= 8 && steam.classList.contains('amb-on'), 'table running: ' + before);
      G.setScene('bar', { trans: 'cut' });
      T.deepEqual(AM.state().map(function (i) { return i.name; }), ['bar']);
      T.assert(!steam.classList.contains('amb-on'), 'the old table nodes are off');
      T.equal(layer().getAttribute('data-scene'), 'bar');
      T.equal(layer().querySelectorAll('.amb-on').length, ambOn(), 'everything switched on lives in the new layer');
    }));

    T.it('engine.stop() stops everything: no instances, no handles, no switched-on nodes, no overlay, no needles', withAmbient('town', { dest: 'manchester' }, async function () {
      T.assert(byId('fx').querySelector('.amb-rain'), 'rain overlay up');
      S.engine.stop();
      T.equal(AM.instances().length, 0, 'no instances');
      T.equal(ambOn(), 0, 'no switched-on nodes');
      T.equal(byId('fx').querySelectorAll('.amb-rain').length, 0, 'overlay removed');
      T.equal(A.debug.live().length, 0, 'no tracked handles: ' + A.debug.live().map(function (h) { return h.label; }).join(','));
      T.equal(A.debug.waapi().length, 0, 'no tracked WAAPI animations');
    }));

    T.it('every scene leaves no handles, nodes or fx behind when the next scene replaces it', withAmbient('table', {}, async function () {
      for (var i = 0; i < SCENES.length; i++) {
        S.state.flags = Object.assign({}, SCENES[i][1]);
        G.setScene(SCENES[i][0], { trans: 'cut', force: true });
        await A.clock.advance(4200);                                   // long enough for the one-shots (needles, glints, legs) to be in flight
      }
      G.setScene('table', { trans: 'cut', force: true });
      S.engine.stop();
      T.equal(A.debug.live().length, 0, 'no tracked handles: ' + A.debug.live().map(function (h) { return h.label; }).join(','));
      T.equal(byId('fx-back').children.length, 0, '#fx-back empty');
      T.equal(byId('fx').children.length, 0, '#fx empty');
      T.assert(!byId('cast').classList.contains('a-sway') && !byId('cast').classList.contains('amb-on'), 'the carriage sway left #cast');
    }));

    T.it('reset({scene:true}) clears the instance too', withAmbient('xmas', {}, async function () {
      T.assert(AM.instances().length === 1);
      G.reset({ scene: true });
      T.equal(AM.instances().length, 0);
      T.equal(ambOn(), 0);
    }));

    T.it('a wipe holds the ambient (nothing new starts until it lands), then the new scene runs', withAmbient('table', {}, async function () {
      var h = G.setScene('bar', { trans: 'wipe', ms: 300 });
      await A.clock.advance(100);
      T.assert(AM.state().every(function (i) { return i.paused; }), 'paused during the transition: ' + JSON.stringify(AM.state().map(function (i) { return i.name + ':' + i.paused; })));
      await A.clock.advance(800);
      T.assert(h.done, 'wipe landed');
      var st = AM.state();
      T.equal(st.length, 1); T.equal(st[0].name, 'bar'); T.assert(st[0].running, 'running after the wipe');
    }));

    T.it('skipping or cancelling a transition still ends on one running instance', withAmbient('table', {}, async function () {
      var sc = A.scope('t');
      G.setScene('hotel', { trans: 'flashIn', scope: sc });
      await A.clock.advance(100);
      sc.cancel();
      await A.clock.advance(50);
      var st = AM.state();
      T.equal(st.length, 1); T.equal(st[0].name, 'hotel'); T.assert(st[0].running, 'running');
    }));
  });

  T.describe('ambient: pausing (hidden tab, mini-games, title) and motion levels', function () {
    T.it('pauses when the tab is hidden and resumes when it is visible again', withAmbient('table', {}, async function () {
      T.assert(AM.state()[0].running);
      A.debug.simulateHidden(true);
      T.assert(AM.state()[0].paused && !AM.state()[0].running, 'paused when hidden');
      await A.clock.advance(20000);                                   // the scheduled one-shots do not fire while paused
      A.debug.simulateHidden(false);
      T.assert(AM.state()[0].running, 'running again');
    }));

    T.it('pauses while a mini-game (#mg) is open', withAmbient('bar', {}, async function () {
      byId('mg').hidden = false; AM.refresh();
      T.assert(AM.state()[0].paused, 'paused under #mg');
      byId('mg').hidden = true; AM.refresh();
      T.assert(AM.state()[0].running, 'resumed');
    }));

    T.it('the title screen keeps its own ambient running, pauses the scene underneath, and stops when the game starts', withAmbient('table', {}, async function () {
      var t = byId('title');
      t.hidden = false;
      t.innerHTML = '<div class="title-bg">' + S.scenes.outside.draw(S.state) + '</div>';
      var inst = AM.start(t.querySelector('.title-bg'), S.scenes.outside, { name: 'outside', title: true });
      T.assert(inst && inst.on && !inst.paused, 'title ambient runs');
      T.assert(inst.items.reduce(function (s, i) { return s + i.count; }, 0) >= 2, 'clouds and a pigeon');
      var scene = AM.state().filter(function (i) { return !i.title; })[0];
      T.assert(scene && scene.paused, 'the table underneath is paused');
      t.hidden = true; AM.refresh();
      T.equal(AM.state().filter(function (i) { return i.title; }).length, 0, 'title ambient gone');
      T.assert(AM.state()[0].running, 'the scene runs again');
      t.innerHTML = '';
    }));

    T.it('reduced motion: vestibular loops are off, subtle twinkles / steam stay, the static art shows', withAmbient(null, {}, async function () {
      A.motion = 'reduced';
      G.setScene('table', { trans: 'cut', force: true });
      var st = AM.state()[0], ids = st.items.map(function (i) { return i.id; });
      T.assert(ids.indexOf('lamps') < 0 && ids.indexOf('crowd') < 0 || st.items.filter(function (i) { return i.id === 'crowd'; })[0].count === 0, 'no sway / bob loops: ' + ids);
      T.assert(ids.indexOf('steam') >= 0, 'steam stays');
      T.equal(layer().querySelectorAll('.amb-on.vest').length, 0, 'no vestibular node is on');
      T.assert(q('.crowd').getAttribute('display') !== 'none', 'the crowd silhouettes still show, static');
      G.setScene('xmas', { trans: 'cut', force: true });
      T.assert(layer().querySelectorAll('.a-twinkle.amb-on').length === 8 && layer().querySelectorAll('.a-chain.amb-on').length === 0, 'lights twinkle, chains do not sway');
      G.setScene('train', { trans: 'cut', force: true });
      T.assert(q('.tr-scroll').getAttribute('display') === 'none' && q('.tr-static').getAttribute('display') !== 'none', 'no parallax: the static hills stay');
      T.equal(byId('cast').classList.contains('a-sway'), false, 'no carriage sway');
      S.state.flags.dest = 'manchester';
      G.setScene('town', { trans: 'cut', force: true });
      T.assert(!byId('fx').querySelector('.amb-rain') && q('.t-streaks').getAttribute('display') !== 'none', 'rain is static streaks, as before');
      G.setScene('kitchen4am', { trans: 'cut', force: true });
      T.assert(AM.count() >= 2, 'the microwave glow and stars still pulse');
    }));

    T.it('motion off: nothing starts; switching to off while running stops the scheduled loops without a hang', withAmbient('bar', {}, async function () {
      A.motion = 'off';
      await A.clock.advance(12000);
      G.setScene('table', { trans: 'cut', force: true });
      T.equal(AM.instances().length, 0, 'no instance when motion is off');
      T.equal(ambOn(), 0);
    }));
  });

  T.describe('ambient: table steam follows the table', function () {
    T.it('a removed mug stops steaming; the coffee being gone (cupsLeft 0) stops all steam', withAmbient('table', {}, async function () {
      var tf = byId('table-front');
      T.equal(tf.querySelectorAll('.a-steam.amb-on').length, 4, 'both mugs steam');
      var h = S.table.run('mugL', 'remove', { scope: A.scope('t') });
      await A.clock.advance(400);
      T.equal(tf.querySelectorAll('.a-steam.amb-on').length, 2, 'one mug left');
      S.state.flags.cupsLeft = 0;
      AM.refresh();
      T.equal(tf.querySelectorAll('.a-steam.amb-on').length, 0, 'no steam without coffee');
    }));
  });

  /* ------------------------------------------------------------ actors */
  T.describe('ambient: actors and the `ambient` step', function () {
    function actorReady(scene, flags) { return function (fn) { return withAmbient(scene, flags, fn); }; }

    T.it('an actor that is not on stage resolves at once, never throws, and unknown actions are harmless', withAmbient('table', {}, async function () {
      var h = AM.actor('dave').do('pour');
      T.assert(h.done, 'done handle');
      T.assert(AM.actor('nobody').do('x').done && AM.actor('crowd').do('nonsense').done);
      T.equal(AM.actor('dave').present(), false);
      T.equal(AM.actor('crowd').present(), true);
    }));

    T.it('Dave pours (the level rises, the stream shows), stops mid-pour, drinks, raises a brow and wipes the bar', actorReady('bar', {})(async function () {
      var d = AM.actor('dave'), beer = q('.dv-beer'), spout = q('.dv-spout');
      var h = d.do('pour', { ms: 2000 });
      T.assert(!h.done && spout.getAttribute('display') !== 'none', 'pouring, the stream shows');
      T.assert(q('.dv-full').getAttribute('display') === 'none' && q('.dv-live').getAttribute('display') !== 'none', 'the live glass took over');
      await A.clock.advance(1000);
      var y1 = +beer.getAttribute('y');
      T.assert(y1 < 222 && y1 > 190, 'half full: y ' + y1);
      d.do('stop');
      T.assert(h.done && h.kind === 'cancelled', 'stop cancels the pour');
      T.equal(spout.getAttribute('display'), 'none', 'the stream stops');
      await A.clock.advance(1000);
      T.equal(+beer.getAttribute('y'), y1, 'level frozen');
      var h2 = d.do('pour', { ms: 600, from: 0.2, to: 1 });
      await A.clock.advance(700);
      T.assert(h2.done && +beer.getAttribute('y') === 190, 'full pint');
      var dr = d.do('drink', { ms: 1200 });
      await A.clock.advance(500);
      T.assert(/translate\(/.test(q('.dv-glass').getAttribute('transform') || ''), 'the glass is up at his mouth');
      await A.clock.advance(800);
      T.assert(dr.done && !q('.dv-glass').getAttribute('transform') && +beer.getAttribute('y') >= 220, 'drunk: glass back, level drained');
      var br = d.do('brow', { ms: 600 });
      T.equal(q('.dv-brow').getAttribute('opacity'), '1');
      await A.clock.advance(700);
      T.assert(br.done && q('.dv-brow').getAttribute('opacity') === '0', 'brow back down');
      var wp = d.do('wipe', { ms: 1200 });
      await A.clock.advance(400);
      T.assert(q('.dv-rag').getAttribute('display') !== 'none', 'rag out');
      await A.clock.advance(1000);
      T.assert(wp.done && q('.dv-rag').getAttribute('display') === 'none' && q('.dv-arm').getAttribute('d') === 'M668 200 L692 206', 'arm back at rest');
    }));

    T.it('actions are skippable: skipping the line scope lands every actor on its end state', actorReady('bar', {})(async function () {
      var sc = A.scope('line');
      var h = AM.actor('dave').do('pour', { scope: sc, ms: 5000 });
      var h2 = AM.actor('dave').do('brow', { scope: sc, ms: 5000 });
      T.assert(!h.done && !h2.done);
      sc.skip();
      T.assert(h.done && h.kind === 'skipped' && h2.done, 'skipped');
      T.equal(+q('.dv-beer').getAttribute('y'), 190, 'full pint on skip');
      T.equal(q('.dv-brow').getAttribute('opacity'), '0');
      T.equal(q('.dv-spout').getAttribute('display'), 'none');
      sc.cancel();
    }));

    T.it('the pigeon: peck, look, walk, flutter off (the e-bike arrival does this), and come back', actorReady('outside', {})(async function () {
      var p = AM.actor('pigeon'), n = q('[data-pigeon="outside"]');
      T.assert(p.present());
      var h = p.do('peck');
      await A.clock.advance(1000);
      T.assert(h.done && !q('.pg-peck').getAttribute('transform'), 'peck over');
      var l = p.do('look', { ms: 500 });
      await A.clock.advance(600);
      T.assert(l.done);
      var w = p.do('walk', { to: 700 });
      await A.clock.advance(3000);
      T.assert(w.done && /translate\(7\d\d/.test(n.getAttribute('transform')) || /translate\(6[89]\d/.test(n.getAttribute('transform')), 'walked right: ' + n.getAttribute('transform'));
      var f = p.do('flutter', { ms: 800 });
      await A.clock.advance(200);
      T.equal(q('.pg-wing').getAttribute('opacity'), '1', 'wings out');
      await A.clock.advance(900);
      T.assert(f.done && n.getAttribute('display') === 'none', 'gone');
      T.assert(p.do('flutter').done, 'a second flutter is harmless');
      var r = p.do('return');
      await A.clock.advance(400);
      T.assert(r.done && n.getAttribute('display') !== 'none', 'back on the pavement');
    }));

    T.it('the e-bike arrival makes the outside pigeon flutter off', withAmbient('outside', {}, async function () {
      S.audio.play = function () {};
      var pg = q('[data-pigeon="outside"]');
      T.assert(pg.getAttribute('display') !== 'none');
      var run = S.clips.run('ebikeIn', {}, { scope: S.engine.scope('t') });
      await A.clock.advance(1500);
      T.equal(pg.getAttribute('display'), 'none', 'the pigeon left');
      await A.clock.advance(1500);
      T.assert(run.done);
    }));

    T.it('the door swings open and shut', actorReady('outside', {})(async function () {
      var leaf = q('.door-leaf'), gap = q('.door-gap');
      var h = AM.actor('door').do('swing', { hold: 300, ms: 400 });
      await A.clock.advance(450);
      T.assert(/scale\(0\.16/.test(leaf.getAttribute('transform') || '') && gap.getAttribute('display') !== 'none', 'open: ' + leaf.getAttribute('transform'));
      await A.clock.advance(1000);
      T.assert(h.done && !leaf.getAttribute('transform') && gap.getAttribute('display') === 'none', 'shut again');
    }));

    T.it('the crowd: hands wave, heads turn, the dog tail and Craig speed up', actorReady('table', {})(async function () {
      var c = AM.actor('crowd'), h = c.do('wave', { n: 3, ms: 600 });
      T.equal(layer().querySelectorAll('.p-hand[opacity="1"]').length, 3, 'three hands up');
      await A.clock.advance(700);
      T.assert(h.done && layer().querySelectorAll('.p-hand[opacity="1"]').length === 0, 'hands down');
      var hd = c.do('heads', { ms: 500 });
      await A.clock.advance(300);
      T.assert(layer().querySelectorAll('.p-bust[transform]').length >= 1, 'heads turning');
      await A.clock.advance(800);
      T.assert(hd.done && layer().querySelectorAll('.p-bust[transform]').length === 0, 'heads back');
      var tl = c.do('tail', { ms: 400 }), cr = c.do('craig', { ms: 400 });
      await A.clock.advance(500);
      T.assert(tl.done && cr.done);
      T.equal(q('.a-tail').style.animationDuration || '', '', 'tail speed restored');
    }));

    T.it('the pensioners slide in on the hotel background, one waves, and they leave', actorReady('hotel', {})(async function () {
      var p = AM.actor('pensioners'), g = q('.pens');
      T.equal(g.getAttribute('display'), 'none');
      var h = p.do('enter', { ms: 1000 });
      T.assert(g.getAttribute('display') === null && g.getAttribute('opacity') === '1', 'on stage');
      await A.clock.advance(500);
      T.assert(/translate\(-/.test(q('.pens-in').getAttribute('transform')), 'sliding: ' + q('.pens-in').getAttribute('transform'));
      await A.clock.advance(700);
      T.assert(h.done && !q('.pens-in').getAttribute('transform'), 'arrived');
      var w = p.do('wave', { who: 3, ms: 500 });
      await A.clock.advance(600);
      T.assert(w.done);
      var l = p.do('leave', { ms: 500 });
      await A.clock.advance(600);
      T.assert(l.done && g.getAttribute('display') === 'none', 'gone');
    }));

    T.it('reduced motion: the pensioners fade in place and the pigeon fades instead of fluttering', withAmbient(null, {}, async function () {
      A.motion = 'reduced';
      G.setScene('hotel', { trans: 'cut', force: true });
      var h = AM.actor('pensioners').do('enter');
      await A.clock.advance(400);
      T.assert(h.done && !q('.pens-in').getAttribute('transform') && q('.pens').getAttribute('opacity') === '1', 'faded in, no slide');
      G.setScene('outside', { trans: 'cut', force: true });
      var f = AM.actor('pigeon').do('flutter');
      await A.clock.advance(400);
      T.assert(f.done && q('[data-pigeon="outside"]').getAttribute('display') === 'none');
    }));

    T.it('the microwave pings: the 4:00 blinks and the glow flashes', actorReady('kitchen4am', {})(async function () {
      var h = AM.actor('microwave').do('ping', { n: 3, ms: 900 }), seen = {};
      for (var i = 0; i < 9; i++) { await A.clock.advance(100); seen[q('.mw-digits').getAttribute('opacity')] = 1; }
      await A.clock.advance(300);
      T.assert(h.done && seen['0'] && seen['1'], 'blinked');
      T.equal(q('.mw-digits').getAttribute('opacity'), '1');
    }));

    T.it('the `ambient` step runs an actor action with the line scope, validates its names, and is skipped with the line', actorReady('bar', {})(async function () {
      var sc = A.scope('line'), h = A.steps.run({ do: 'ambient', actor: 'dave', action: 'pour', ms: 4000 }, { scope: sc });
      T.assert(h && !h.done, 'a handle');
      sc.skip();
      T.assert(h.done && +q('.dv-beer').getAttribute('y') === 190);
      sc.cancel();
      T.deepEqual(A.steps.validate({ id: 'x', anim: { do: 'ambient', actor: 'dave', action: 'brow' } }), []);
      T.assert(A.steps.validate({ id: 'x', anim: { do: 'ambient', actor: 'dave', action: 'nope' } }).length === 1, 'unknown action reported');
      T.assert(A.steps.validate({ id: 'x', anim: { do: 'ambient', actor: 'nobody', action: 'pour' } }).length === 1, 'unknown actor reported');
      T.assert(A.steps.validate({ id: 'x', anim: { do: 'ambient', actor: 'dave', action: 'pour' } }).length === 0, 'with when default');
      var step = A.steps.registry.ambient;
      T.equal(step.when, 'with', 'default when: with');
    }));

    T.it('every actor action runs on its scene without throwing and leaves no handle behind', withAmbient('table', {}, async function () {
      var plan = { table: [['crowd', ['wave', 'heads', 'tail', 'craig']]], bar: [['dave', ['pour', 'stop', 'freeze', 'drink', 'brow', 'wipe']]],
        outside: [['pigeon', ['peck', 'look', 'walk', 'flutter', 'return']], ['door', ['open', 'close', 'swing']]], hotel: [['pensioners', ['enter', 'wave', 'leave']]], kitchen4am: [['microwave', ['ping']]] };
      for (var sceneName of Object.keys(plan)) {
        G.setScene(sceneName, { trans: 'cut', force: true });
        for (var pair of plan[sceneName]) for (var act of pair[1]) {
          var h = AM.actor(pair[0]).do(act, { ms: 300 });
          T.assert(h && h.finished, pair[0] + '.' + act + ' returns a Handle');
          await A.clock.advance(2200);
          T.assert(h.done, pair[0] + '.' + act + ' resolves');
        }
      }
      S.engine.stop();
      T.equal(A.debug.live().length, 0, 'no handles: ' + A.debug.live().map(function (x) { return x.label; }).join(','));
    }));
  });
})(window.Spooms, window.T);
