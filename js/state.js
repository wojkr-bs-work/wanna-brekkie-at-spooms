/* Game state: stats, flags, save/load. Saved as a snapshot at the start of every story node. */
window.Spooms = window.Spooms || {};
(function (S) {
  'use strict';

  var SAVE_KEY = 'spooms.save.v1';
  var META_KEY = 'spooms.meta.v1';

  S.STATS = [
    { key: 'bill',  icon: '💷', label: 'Bill',         max: 40, money: true },
    { key: 'rant',  icon: '🤯', label: 'Pike Rant',    max: 100 },
    { key: 'shock', icon: '😈', label: 'Plonka Shock', max: 100 },
    { key: 'gut',   icon: '💩', label: 'Gut Rumble',   max: 100 },
    { key: 'pint',  icon: '🍺', label: 'Geeza Pint',   max: 100 },
    { key: 'moped', icon: '🛵', label: 'MOPED',        max: 3, count: true }
  ];

  function fresh() {
    return {
      node: 'c0_start',
      scene: null,
      cast: {},
      stats: { bill: 0, rant: 10, shock: 10, gut: 10, pint: 35, moped: 0 },
      flags: {},
      /* Lasting stage state (ANIMATION_PLAN.md 11.5): where characters stand (a mark name or an x per character, when not at
         their default slot position), table-item states and the persistent light. Additive: old saves load without it. */
      stage: { pos: {}, items: {}, light: 'normal' }
    };
  }

  function store() {
    try { return window.localStorage; } catch (e) { return null; }
  }

  S.state = fresh();

  S.save = function () {
    var ls = store();
    if (!ls) return;
    try { ls.setItem(SAVE_KEY, JSON.stringify(S.state)); } catch (e) { /* private mode etc. */ }
  };

  S.hasSave = function () {
    var ls = store();
    try { return !!(ls && ls.getItem(SAVE_KEY)); } catch (e) { return false; }
  };

  S.load = function () {
    var ls = store();
    if (!ls) return false;
    try {
      var raw = ls.getItem(SAVE_KEY);
      if (!raw) return false;
      var data = JSON.parse(raw);
      var base = fresh();
      base.node = data.node || base.node;
      base.scene = data.scene || null;
      base.cast = data.cast || {};
      base.flags = data.flags || {};
      if (data.stage && typeof data.stage === 'object') {
        var ds = data.stage;
        if (ds.pos && typeof ds.pos === 'object') Object.keys(ds.pos).forEach(function (k) {
          if (typeof ds.pos[k] === 'string' || typeof ds.pos[k] === 'number') base.stage.pos[k] = ds.pos[k];
        });
        if (ds.items && typeof ds.items === 'object') base.stage.items = ds.items;
        if (typeof ds.light === 'string') base.stage.light = ds.light;
      }
      Object.keys(base.stats).forEach(function (k) {
        if (data.stats && typeof data.stats[k] === 'number') base.stats[k] = data.stats[k];
      });
      S.state = base;
      return true;
    } catch (e) { return false; }
  };

  S.reset = function () {
    S.state = fresh();
    var ls = store();
    try { if (ls) ls.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
  };

  /* Meta survives restarts: mute setting, unlocked endings, name, motion ('auto' | 'full' | 'reduced'), voice blips. */
  S.meta = { muted: false, endings: [], motion: 'auto', voices: false };
  (function loadMeta() {
    var ls = store();
    try {
      var raw = ls && ls.getItem(META_KEY);
      if (raw) {
        var m = JSON.parse(raw);
        S.meta.muted = !!m.muted;
        S.meta.endings = Array.isArray(m.endings) ? m.endings : [];
        S.meta.name = typeof m.name === 'string' ? m.name : '';
        S.meta.motion = (m.motion === 'full' || m.motion === 'reduced') ? m.motion : 'auto';
        S.meta.voices = m.voices === true;
      }
    } catch (e) { /* ignore */ }
  })();
  S.saveMeta = function () {
    var ls = store();
    try { if (ls) ls.setItem(META_KEY, JSON.stringify(S.meta)); } catch (e) { /* ignore */ }
  };

  S.statMeta = function (key) {
    for (var i = 0; i < S.STATS.length; i++) if (S.STATS[i].key === key) return S.STATS[i];
    return null;
  };

  /* Apply stat changes, e.g. { rant: +10, bill: 3.49 }. Returns the actual deltas. */
  S.applyFx = function (fx) {
    var changes = {};
    Object.keys(fx || {}).forEach(function (k) {
      if (!(k in S.state.stats)) return;
      var meta = S.statMeta(k);
      var old = S.state.stats[k];
      var v = old + fx[k];
      if (meta.money) v = Math.max(0, Math.round(v * 100) / 100);
      else v = Math.max(0, Math.min(meta.max, v));
      S.state.stats[k] = v;
      changes[k] = Math.round((v - old) * 100) / 100;
    });
    if (S.hud) S.hud.update(changes);
    return changes;
  };

  S.setFlags = function (obj) {
    Object.keys(obj || {}).forEach(function (k) { S.state.flags[k] = obj[k]; });
    if (S.hud) S.hud.render();
  };
})(window.Spooms);
