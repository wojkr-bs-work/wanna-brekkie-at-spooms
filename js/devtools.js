/* Dev perf overlay. A no-op unless the URL hash is #dev={...} and the JSON has "perf": true.
   Shows rolling 2 s frame-time p50/p90/max, document.getAnimations().length and the SVG node count under #stage. */
(function () {
  'use strict';

  var cfg = null;
  try {
    var m = /(?:^#|&)dev=(.+)$/.exec(location.hash || '');
    if (m) cfg = JSON.parse(decodeURIComponent(m[1]));
  } catch (e) { cfg = null; }
  if (!cfg || cfg.perf !== true) return;

  var box = document.createElement('div');
  box.id = 'dev-perf';
  box.style.cssText = 'position:fixed;left:4px;bottom:4px;z-index:99999;padding:4px 6px;border-radius:4px;' +
    'background:rgba(0,0,0,.75);color:#9f9;font:11px/1.3 ui-monospace,Menlo,Consolas,monospace;' +
    'white-space:pre;pointer-events:none';
  box.textContent = 'perf...';
  (document.body || document.documentElement).appendChild(box);

  var frames = []; // {t, dt}
  var last = 0;

  function S_ambient() {
    try {
      var a = window.Spooms && window.Spooms.ambient;
      if (!a) return '';
      var st = a.state().filter(function (i) { return i.on; });
      return st.map(function (i) { return (i.title ? 'title:' : '') + i.name + '=' + i.count + (i.paused ? '(paused)' : ''); }).join(' ') + '  budget ' + a.budget();
    } catch (e) { return ''; }
  }

  function pct(sorted, p) {
    if (!sorted.length) return 0;
    return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
  }

  function tick(now) {
    if (last) frames.push({ t: now, dt: now - last });
    last = now;
    var cutoff = now - 2000;
    while (frames.length && frames[0].t < cutoff) frames.shift();
    requestAnimationFrame(tick);
  }

  function update() {
    try {
      var dts = frames.map(function (f) { return f.dt; }).sort(function (a, b) { return a - b; });
      var anims = '?';
      try { if (document.getAnimations) anims = document.getAnimations().length; } catch (e) {}
      var tk = '?';
      try { var A = window.Spooms && window.Spooms.anim; if (A && A.debug && A.debug.ticker) tk = A.debug.ticker(); } catch (e) {}
      var nodes = '?';
      try {
        var st = document.getElementById('stage');
        if (st) nodes = st.querySelectorAll('svg *').length;
      } catch (e) {}
      box.textContent =
        'frame ms p50 ' + pct(dts, 0.5).toFixed(1) + '  p90 ' + pct(dts, 0.9).toFixed(1) +
        '  max ' + (dts.length ? dts[dts.length - 1] : 0).toFixed(1) + '\n' +
        'anims ' + anims + '  ticker ' + tk + '  svg nodes ' + nodes + (S_ambient() ? '\nambient ' + S_ambient() : '');
    } catch (e) { /* never break the game */ }
  }

  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(tick);
  setInterval(update, 500);
})();
