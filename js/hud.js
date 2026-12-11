/* The "receipt" HUD: animated stat meters, table number, mute and restart. */
window.Spooms = window.Spooms || {};
(function (S) {
  'use strict';

  function fmt(meta, v) {
    if (meta.money) return '£' + v.toFixed(2);
    if (meta.count) return v + '/' + meta.max;
    return Math.round(v) + '%';
  }

  var A = S.anim, COUNT_MS = 400;
  function full() { return !!A && A.motion === 'full'; }

  /* Show stat `st`'s value v in `row`. animate: count from the number on screen to v over ~400 ms (reduced motion, hidden tab
     or no S.anim: instant). The text always ends exactly fmt(st, v); a newer call cancels the one still running. */
  function setVal(row, st, v, animate) {
    var el = row.querySelector('.val'), from = row._hv;
    if (row._hh && !row._hh.done) row._hh.cancel();
    row._hv = v;
    if (!animate || from == null || from === v || !full() || A.hidden) { el.textContent = fmt(st, v); return; }
    row._hh = A.js(function (p) { el.textContent = fmt(st, p >= 1 ? v : from + (v - from) * p); },
      { ms: COUNT_MS, ease: 'out', bg: true, ui: true, label: 'hud:count:' + st.key });
  }
  /* The MOPED counter stamps: the icon and the count slam in from large (reduced motion: a soft fade). */
  function stamp(row) {
    if (!A || !row.animate) return;
    var kf = full()
      ? [{ transform: 'scale(2.4) rotate(-14deg)', opacity: 0 }, { transform: 'scale(.9) rotate(3deg)', opacity: 1, offset: 0.6 }, { transform: 'scale(1) rotate(0)', opacity: 1 }]
      : [{ opacity: 0.2 }, { opacity: 1 }];
    ['.ic', '.val'].forEach(function (q) {
      var el = row.querySelector(q);
      if (el) A.tween(el, kf, { ms: full() ? 420 : 250, ease: 'snap', bg: true, ui: true, label: 'hud:stamp' });
    });
  }

  S.hud = {
    init: function () {
      var h = document.getElementById('hud');
      h.innerHTML =
        '<div class="hud-top">' +
          '<div class="brand"><span class="logo">🥄</span> WeatherSpooms <small>Table <b id="hud-table">–</b></small></div>' +
          '<div class="hud-btns">' +
            '<button id="btn-mute" type="button" aria-label="Mute sound"></button>' +
            '<button id="btn-restart" type="button" aria-label="Start again" title="Start again">⟲</button>' +
          '</div>' +
        '</div>' +
        '<div class="stats">' +
          S.STATS.map(function (st) {
            return '<div class="stat" data-k="' + st.key + '" title="' + st.label + '">' +
              '<span class="ic">' + st.icon + '</span>' +
              '<span class="lbl">' + st.label + '</span>' +
              '<span class="bar"><i></i></span>' +
              '<span class="val"></span></div>';
          }).join('') +
        '</div>';
      this.renderMute();
      document.getElementById('btn-mute').addEventListener('click', function () {
        S.audio.setMuted(!S.meta.muted);
        S.hud.renderMute();
        if (!S.meta.muted) S.audio.play('ding');
      });
      this.render();
    },

    renderMute: function () {
      var b = document.getElementById('btn-mute');
      if (b) { b.textContent = S.meta.muted ? '🔇' : '🔊'; b.setAttribute('aria-pressed', S.meta.muted ? 'true' : 'false'); }
    },

    /* render(changed): the numbers and bars follow S.state; keys in `changed` (from update) count up / down instead of jumping. */
    render: function (changed) {
      var t = document.getElementById('hud-table');
      if (t) t.textContent = (S.state.flags.table != null ? S.state.flags.table : '–') + (S.state.flags.name ? ' · ' + S.state.flags.name : '');
      S.STATS.forEach(function (st) {
        var row = document.querySelector('.stat[data-k="' + st.key + '"]');
        if (!row) return;
        var v = S.state.stats[st.key];
        var pct = Math.max(0, Math.min(100, (v / st.max) * 100));
        row.querySelector('.bar i').style.width = pct + '%';
        setVal(row, st, v, !!(changed && changed[st.key]));
        row.classList.toggle('hot', !st.money && !st.count && pct >= 75);
      });
    },

    update: function (changes) {
      this.render(changes);
      Object.keys(changes || {}).forEach(function (k) {
        var d = changes[k];
        if (!d) return;
        var st = S.statMeta(k);
        var row = document.querySelector('.stat[data-k="' + k + '"]');
        if (!row) return;
        var p = document.createElement('span');
        p.className = 'pop' + (d < 0 ? ' neg' : '');
        var abs = Math.abs(d);
        p.textContent = (d > 0 ? '+' : '−') + (st.money ? '£' + abs.toFixed(2) : abs);
        row.appendChild(p);
        if (k === 'moped' && d > 0) stamp(row);
        row.classList.remove('flash'); void row.offsetWidth; row.classList.add('flash');
        setTimeout(function () { p.remove(); }, 1300);
      });
    }
  };
})(window.Spooms);
