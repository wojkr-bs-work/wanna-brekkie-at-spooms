/* Shared by the browser content-lock test and the Node tools (snapshot-story.js / check-lock.js).
   Classic script; also usable via require() under Node. */
(function () {
  'use strict';

  var STRIP = { anim: 1, cue: 1 };

  /* Deterministic, JSON-safe copy: anim/cue removed, functions -> source text, keys sorted. */
  function norm(v) {
    if (typeof v === 'function') return '[fn] ' + v.toString().replace(/\r\n/g, '\n');
    if (v === undefined) return '[undefined]';
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(norm);
    var out = {};
    Object.keys(v).sort().forEach(function (k) {
      if (STRIP[k]) return;
      out[k] = norm(v[k]);
    });
    return out;
  }

  /* Every string value stored under an `sfx` key anywhere inside v. */
  function collectSfx(v, acc) {
    if (v && typeof v === 'object') {
      if (Array.isArray(v)) v.forEach(function (x) { collectSfx(x, acc); });
      else Object.keys(v).forEach(function (k) {
        if (k === 'sfx' && typeof v[k] === 'string') acc[v[k]] = 1;
        else collectSfx(v[k], acc);
      });
    }
    return acc;
  }

  /* A node with the line-level sfx removed (compared separately, so it may later move into anim). */
  function nodeForLock(node) {
    var copy = {};
    Object.keys(node).forEach(function (k) {
      if (k === 'lines' && Array.isArray(node.lines)) {
        copy.lines = node.lines.map(function (ln) {
          var l = {};
          Object.keys(ln).forEach(function (lk) { if (lk !== 'sfx') l[lk] = ln[lk]; });
          return l;
        });
      } else copy[k] = node[k];
    });
    return copy;
  }

  function lineSfx(line) {
    var acc = {};
    if (typeof line.sfx === 'string') acc[line.sfx] = 1;
    if (line.anim) collectSfx(line.anim, acc);
    return Object.keys(acc).sort();
  }

  function snapshot(S) {
    var nodes = {}, sfx = {};
    Object.keys(S.story.nodes).sort().forEach(function (id) {
      var n = S.story.nodes[id];
      nodes[id] = JSON.stringify(norm(nodeForLock(n)));
      if (Array.isArray(n.lines)) sfx[id] = n.lines.map(lineSfx);
    });
    return {
      nodes: nodes,
      sfx: sfx,
      consts: { LIMITS: norm(S.LIMITS), ENDINGS: norm(S.ENDINGS), STATS: norm(S.STATS) }
    };
  }

  var api = { norm: norm, snapshot: snapshot, lineSfx: lineSfx };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { window.Spooms = window.Spooms || {}; window.Spooms.lockNormalize = api; }
})();
