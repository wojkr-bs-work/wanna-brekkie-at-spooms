/* Rig golden set (ANIMATION_PLAN.md 7.1 / 12.3).
   1. Structure (runs everywhere, incl. Node): every built SVG has the full part tree, no ids, one mouth command structure.
   2. Pixels (browser only): the part-tree art must match the vendored v1 renderer (S.charsV1) within an anti-aliasing
      tolerance, for every character x expression x prop, plus the waiter. Skipped cleanly where there is no canvas. */
(function (S, T) {
  'use strict';
  var PROPS = ['', 'glass', 'cup', 'muffin', 'carton', 'pint', 'menu', 'ebike', 'tongs'];
  var NAMES = ['plonka', 'geeza', 'pike'];
  var W = 200, H = 400, CHANNEL_TOL = 8, MAX_PCT = 0.5;

  var COMMON = ['root', 'legL', 'legR', 'shoeL', 'shoeR', 'torso', 'armL', 'armR', 'armL-ink', 'armL-fill', 'armR-ink', 'armR-fill',
    'handL', 'handR', 'handL-skin', 'handR-skin', 'propL', 'propR', 'propFront', 'head', 'ears', 'skull',
    'eyeL', 'eyeR', 'white', 'pupil', 'lid', 'closedArc', 'browL', 'browR', 'nose', 'mouth', 'mouth-shape', 'teeth', 'tongue',
    'hair', 'extras', 'sweat', 'red', 'sniff', 'q', 'bags'];
  var EXTRA = { plonka: ['stick', 'beard', 'moustache', 'glasses'], pike: ['beard'], geeza: [], waiter: [] };

  function parts(svg) {
    var out = {}, re = /data-part="([^"]+)"/g, m;
    while ((m = re.exec(svg))) out[m[1]] = (out[m[1]] || 0) + 1;
    return out;
  }
  function mouthCommands(svg) {
    var m = /data-part="mouth-shape" d="([^"]+)"/.exec(svg);
    return m ? m[1].replace(/[^A-Za-z]/g, '') : null;
  }
  function mouthNumbers(svg) {
    var m = /data-part="mouth-shape" d="([^"]+)"/.exec(svg);
    return m ? m[1].match(/-?\d*\.?\d+/g).length : 0;
  }

  T.describe('rig golden: structure', function () {
    T.it('S.chars exposes build/draw/waiter/spec/geom and S.EXPRESSIONS', function () {
      T.assert(S.chars && S.chars.draw && S.chars.build && S.chars.waiter, 'S.chars API missing');
      T.assert(S.chars.spec && S.chars.geom, 'S.chars.spec / S.chars.geom missing');
      T.assert(S.EXPRESSIONS && S.EXPRESSIONS.length === 17, 'S.EXPRESSIONS');
      T.assert(S.charsV1 && S.charsV1.draw, 'S.charsV1 missing');
    });
    if (!S.chars || !S.chars.build) return;

    NAMES.concat(['waiter']).forEach(function (name) {
      T.it(name + ': every expression x prop has the whole part tree, no ids, a 26-number mouth with fixed commands', function () {
        var bad = [], cmds = null, specs = name === 'waiter' ? ['grim'] : [];
        if (name !== 'waiter') S.EXPRESSIONS.forEach(function (ex) { PROPS.forEach(function (p) { specs.push(p ? ex + '|' + p : ex); }); });
        specs.forEach(function (spec) {
          var svg = S.chars.build(name, spec), p = parts(svg), miss = [];
          COMMON.concat(EXTRA[name]).forEach(function (k) { if (!p[k]) miss.push(k); });
          if (miss.length) bad.push(spec + ' missing ' + miss.join('/'));
          if (/\sid=/.test(svg)) bad.push(spec + ' has an id attribute');
          var c = mouthCommands(svg);
          if (cmds === null) cmds = c;
          if (c !== cmds) bad.push(spec + ' mouth commands ' + c);
          if (mouthNumbers(svg) !== 26) bad.push(spec + ' mouth has ' + mouthNumbers(svg) + ' numbers');
          if (p.eyeL !== 1 || p.eyeR !== 1 || p['mouth-shape'] !== 1 || p.root !== 1) bad.push(spec + ' duplicated parts');
        });
        T.assert(bad.length === 0, bad.slice(0, 8).join('; '));
        T.equal(cmds, 'MCCCCZ');
      });
    });

    T.it('the e-bike has wheel groups, the tongs have two jaws, the stick hides on the e-bike', function () {
      var b = S.chars.build('plonka', 'happy|ebike'), t = S.chars.build('pike', 'happy|tongs');
      T.assert(/data-part="wheelF"/.test(b) && /data-part="wheelB"/.test(b), 'wheels');
      T.assert(/data-part="tongsTop"/.test(t) && /data-part="tongsBottom"/.test(t), 'tongs');
      T.assert(/data-part="stick" opacity="0"/.test(b), 'stick hidden with the e-bike');
      T.assert(/data-part="stick" opacity="1"|data-part="stick"(?! opacity="0")/.test(S.chars.build('plonka', 'happy')), 'stick shown');
    });

    T.it('legacy API: draw() and waiter() are full SVG strings with the original outer viewBox', function () {
      NAMES.forEach(function (n) {
        var s = S.chars.draw(n, 'happy|cup');
        T.assert(s.indexOf('<svg viewBox="0 0 200 400" preserveAspectRatio="xMidYMax meet" class="ch ch-' + n) === 0, n + ' outer tag');
        T.assert(s.replace('viewBox="0 0 200 400"', 'viewBox="58 76 84 84"') !== s, 'rantStopper crop still works');
      });
      T.equal(S.chars.draw('nobody', 'happy'), '');
      T.assert(S.chars.waiter().indexOf('<svg viewBox="0 0 200 400"') === 0);
    });

    T.it('extras: all five are present; only the active one is visible', function () {
      var svg = S.chars.build('pike', 'nervous');
      ['sweat', 'red', 'sniff', 'q', 'bags'].forEach(function (k) {
        var on = k === 'sweat';
        T.assert(new RegExp('data-part="' + k + '" opacity="' + (on ? 1 : 0) + '"').test(svg), k + (on ? ' visible' : ' hidden'));
      });
    });

    T.it('geometry API for the rig is exposed (mouth, brow, eye, spec)', function () {
      var g = S.chars.geom, sh = g.mouthShape('laugh', 100, 130, 30);
      T.equal(sh.nums.length, 26);
      T.equal(sh.tongue, 1);
      T.equal(g.mouthShape('grin', 100, 130, 30).teeth, 1);
      T.equal(g.browShape('angry', -1, 90, 100, 30).nums.length, 4);
      T.equal(g.eyeState('lid').open, 0.5);
      T.equal(g.eyeState('closed').closedArc, 1);
      var sp = S.chars.spec.pike;
      T.deepEqual(sp.pivots.head, [100, 150]);
      T.equal(sp.poses.R.beak[2][0], 150);
      T.equal(sp.handR, 7.5);
    });
  });

  /* ---------- pixel comparison (browser) ---------- */
  var canvasOk = (function () {
    try {
      if (typeof Image === 'undefined' || typeof document === 'undefined') return false;
      var c = document.createElement('canvas');
      return typeof c.getContext === 'function' && !!c.getContext('2d') && typeof encodeURIComponent === 'function';
    } catch (e) { return false; }
  })();

  if (!canvasOk) {
    T.describe('rig golden: pixels vs v1 (skipped: no canvas in this environment)', function () {
      T.it('skipped - run tests/index.html in a browser for the pixel comparison', function () { T.assert(true); });
    });
    return;
  }

  var DEFS_INNER = (function () {
    var m = /<defs>[\s\S]*<\/defs>/.exec(S.scenes && S.scenes.defs || '');
    return m ? m[0] : '';
  })();

  function toImage(svg) {
    var s = svg.replace(/^<svg /, '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" ')
      .replace(/(<svg[^>]*>)/, '$1' + DEFS_INNER);
    return new Promise(function (res, rej) {
      var im = new Image();
      im.onload = function () { res(im); };
      im.onerror = function () { rej(new Error('SVG failed to rasterise')); };
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
    });
  }
  function pixels(im) {
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    x.drawImage(im, 0, 0, W, H);
    return x.getImageData(0, 0, W, H);
  }
  function compare(a, b) {
    var n = 0, d = a.data, e = b.data, out = new Uint8ClampedArray(d.length);
    for (var i = 0; i < d.length; i += 4) {
      var bad = Math.abs(d[i] - e[i]) > CHANNEL_TOL || Math.abs(d[i + 1] - e[i + 1]) > CHANNEL_TOL || Math.abs(d[i + 2] - e[i + 2]) > CHANNEL_TOL;
      if (bad) { n++; out[i] = 255; out[i + 3] = 255; } else { out[i] = out[i + 1] = out[i + 2] = 235; out[i + 3] = 255; }
    }
    return { pct: n * 100 / (W * H), count: n, diff: new ImageData(out, W, H) };
  }
  function show(label, pct, a, b, diff) {
    var host = document.getElementById('test-results') || document.body, box = document.createElement('div');
    box.style.cssText = 'display:inline-block;margin:6px;font-size:11px;vertical-align:top';
    box.appendChild(document.createTextNode(label + '  ' + pct.toFixed(2) + '%'));
    box.appendChild(document.createElement('br'));
    [a, b, diff].forEach(function (img) {
      var c = document.createElement('canvas');
      c.width = W; c.height = H; c.style.cssText = 'width:100px;height:200px;border:1px solid #999;margin-right:2px';
      c.getContext('2d').putImageData(img, 0, 0);
      box.appendChild(c);
    });
    host.appendChild(box);
  }

  var results = window.__RIG_PIXEL__ = { max: 0, worst: [], combos: 0 };

  function runCombos(label, list) {
    return async function () {
      var failed = [], i, CH = 6;
      for (i = 0; i < list.length; i += CH) {
        var chunk = list.slice(i, i + CH);
        await Promise.all(chunk.map(async function (c) {
          var ims = await Promise.all([toImage(c.v1), toImage(c.v2)]);
          var a = pixels(ims[0]), b = pixels(ims[1]), r = compare(a, b);
          results.combos++;
          if (r.pct > results.max) results.max = r.pct;
          results.worst.push({ id: c.id, pct: r.pct });
          results.worst.sort(function (x, y) { return y.pct - x.pct; });
          results.worst.length = Math.min(results.worst.length, 8);
          if (r.pct > MAX_PCT) { failed.push({ id: c.id, pct: r.pct }); if (failed.length <= 6) show(c.id, r.pct, a, b, r.diff); }
        }));
      }
      failed.sort(function (x, y) { return y.pct - x.pct; });
      T.assert(failed.length === 0, failed.length + ' of ' + list.length + ' over ' + MAX_PCT + '%. Worst: ' +
        failed.slice(0, 8).map(function (f) { return f.id + ' ' + f.pct.toFixed(2) + '%'; }).join(', '));
    };
  }

  T.describe('rig golden: pixels vs v1 (<= ' + MAX_PCT + '% of pixels off by > ' + CHANNEL_TOL + '/255)', function () {
    NAMES.forEach(function (name) {
      var list = [];
      S.EXPRESSIONS.forEach(function (ex) {
        PROPS.forEach(function (p) {
          var spec = p ? ex + '|' + p : ex;
          list.push({ id: name + ' ' + spec, v1: S.charsV1.draw(name, spec), v2: S.chars.draw(name, spec) });
        });
      });
      T.it(name + ': ' + list.length + ' expression x prop combos match', runCombos(name, list));
    });
    T.it('waiter matches', runCombos('waiter', [{ id: 'waiter', v1: S.charsV1.waiter(), v2: S.chars.waiter() }]));
  });
})(window.Spooms, window.T);
