/* Declarative animation steps for story lines (ANIMATION_PLAN.md section 5).
   S.anim.steps: registry (define), plan(animField, scope), run(step, ctx), parse(shorthand), validate(node).
   Phase 1 steps: seq, par, stagger, wait, sfx, call, jump and the legacy { who, cls, ms } shape.
   Later phases register walk / gestures / cam / ... with steps.define(). */
window.Spooms = window.Spooms || {};
(function (S) {
  'use strict';

  var A = S.anim;
  var registry = {};
  var WHEN = ['before', 'with', 'after', 'bg'];
  var WHOS = ['geeza', 'pike', 'plonka'];
  var unknownWarned = {};

  function isDev() { return typeof location !== 'undefined' && /(^#|&)dev=/.test(location.hash || ''); }
  function scopeSkipping(s) { for (; s; s = s.parent) if (s.skipping) return true; return false; }

  /* define(name, fn(step, ctx) -> Handle|Promise|undefined, { when, ownDelay, check(step, report) })
     ctx = { scope, scale (ms multiplier, 0.35 for accelerated cues), bg }. */
  function define(name, fn, meta) {
    meta = meta || {};
    registry[name] = { fn: fn, when: meta.when || 'with', ownDelay: !!meta.ownDelay, check: meta.check || null };
  }

  /* 'wait:300' | 'sfx:crash' | 'cam:shake' | 'cam:reset' | 'shake:m' | 'flash:#fff' | 'light:dim' | 'scene:bar' | 'who:gesture' | 'name' */
  function parse(str) {
    var m = /^\s*([\w-]+)\s*:\s*(.+?)\s*$/.exec(str);
    if (!m) return { do: String(str).trim() };
    var head = m[1], tail = m[2];
    if (head === 'wait') return { do: 'wait', ms: parseFloat(tail) || 0 };
    if (head === 'sfx') return { do: 'sfx', sfx: tail };
    if (head === 'cam') return { do: 'cam', cmd: tail };
    if (head === 'shake') return { do: 'shake', power: tail };
    if (head === 'flash') return { do: 'flash', color: tail };
    if (head === 'light') return { do: 'light', level: tail };
    if (head === 'scene') return { do: 'scene', scene: tail };
    return { do: tail, who: head };
  }

  function normalize(raw) {
    if (raw == null) return null;
    if (typeof raw === 'string') raw = parse(raw);
    else if (typeof raw === 'function') raw = { do: 'call', fn: raw };
    else if (Array.isArray(raw)) raw = { do: 'seq', all: raw };
    if (!raw || typeof raw !== 'object') return null;
    if (raw.do) return raw;
    var st = Object.assign({}, raw);
    if (raw.seq) { st.do = 'seq'; st.all = raw.seq; }
    else if (raw.par) { st.do = 'par'; st.all = raw.par; }
    else if (raw.stagger != null && raw.all) st.do = 'stagger';
    else if (raw.cls != null) st.do = 'legacy';
    return st.do ? st : null;
  }
  function toList(field) { return field == null ? [] : (Array.isArray(field) ? field : [field]); }

  function warnUnknown(name) {
    if (unknownWarned[name] || !isDev()) return;
    unknownWarned[name] = 1;
    console.warn('[anim] unknown step "' + name + '" (ignored)');
  }

  /* Run one step now. Returns a Handle (or null when there is nothing to wait for). Never throws. */
  function run(raw, ctx) {
    ctx = ctx || {};
    if (ctx.scale == null) ctx.scale = 1;
    var st = normalize(raw);
    if (!st) return null;
    try { if (st.if && !st.if(S.state)) return null; } catch (e) { return null; }
    if (st.motion === 'full' && A.motion !== 'full') return null;
    var def = registry[st.do];
    if (!def) { warnUnknown(st.do); return null; }
    var go = A.safe(def.fn, 'step:' + st.do);
    var d = (st.delay || 0) * ctx.scale;
    if (d > 0 && !def.ownDelay) {
      return A.seq([function () { return A.wait(d, ctx.scope, { bg: ctx.bg }); }, function () { return go(st, ctx); }], ctx.scope, { bg: ctx.bg });
    }
    return A.toHandle(go(st, ctx));
  }

  /* A child scope that never counts as busy: whatever runs in it (even handles that are not marked bg) cannot hold a tap. */
  function quiet(scope) {
    var c = scope.child('quiet');
    c.busy = function () { return false; };
    return c;
  }

  /* plan(animField, scope) -> { before, with, after, bg, cues, empty }. Each lane is a function returning a Handle or null.
     Steps carrying `cue` are held back for the typewriter: cues[i].fire(scale) runs them. */
  function plan(field, scope) {
    var lanes = { before: [], with: [], after: [], bg: [] }, cues = [];
    toList(field).forEach(function (raw) {
      var st = normalize(raw);
      if (!st) return;
      if (st.cue != null) {
        // a cue with when:'bg' never holds the line: it runs in a quiet child scope (ends / cancels with the line; keep:true outlives it)
        var quietCue = st.when === 'bg';
        cues.push({ cue: st.cue, step: st, fire: function (scale) {
          return run(st, quietCue ? { scope: quiet(scope), scale: scale || 1, bg: true } : { scope: scope, scale: scale || 1 });
        } });
        return;
      }
      var def = registry[st.do], when = st.when || (def ? def.when : 'with');
      lanes[WHEN.indexOf(when) >= 0 ? when : 'with'].push(st);
    });
    function lane(name) {
      return function () {
        var items = lanes[name];
        if (!items.length) return null;
        if (name === 'bg') { var q = quiet(scope); items.forEach(function (st) { run(st, { scope: q, bg: true }); }); return null; }
        return A.seq(items.map(function (st) { return function () { return run(st, { scope: scope }); }; }), scope, { label: 'lane:' + name });
      };
    }
    return {
      before: lane('before'), 'with': lane('with'), after: lane('after'), bg: lane('bg'), cues: cues,
      empty: !cues.length && !lanes.before.length && !lanes.with.length && !lanes.after.length && !lanes.bg.length
    };
  }

  /* validate(node) -> [problem strings]; also warns in dev mode (#dev hash). Checks node, line and choice `anim` fields. */
  function validate(node) {
    var problems = [];
    function knownWho(w) { return WHOS.indexOf(w) >= 0 || !!(S.engine && S.engine.speakers && S.engine.speakers[w]); }
    function checkStep(raw, where) {
      var st = normalize(raw);
      if (!st) { problems.push(where + ': not a step: ' + JSON.stringify(raw)); return; }
      var def = registry[st.do];
      if (!def) problems.push(where + ': unknown step "' + st.do + '"');
      if (st.who && !knownWho(st.who)) problems.push(where + ': unknown who "' + st.who + '"');
      if (st.do === 'legacy' && typeof st.cls !== 'string') problems.push(where + ': legacy step needs a string cls');
      if (st.when && WHEN.indexOf(st.when) < 0) problems.push(where + ': bad when "' + st.when + '"');
      if (st.cue != null && typeof st.cue !== 'string' && typeof st.cue !== 'number') problems.push(where + ': cue must be a string or number');
      if (st.cue != null && st.when && st.when !== 'with' && st.when !== 'bg') problems.push(where + ': cue ignores when "' + st.when + '"');
      if (st.all && Array.isArray(st.all)) st.all.forEach(function (c) { checkStep(c, where); });
      if (def && def.check) def.check(st, function (m) { problems.push(where + ': ' + m); });
    }
    function checkField(f, where) { toList(f).forEach(function (r) { checkStep(r, where); }); }
    if (node) {
      checkField(node.anim, 'node');
      (node.lines || []).forEach(function (L, i) { if (L && L.anim) checkField(L.anim, 'line ' + i); });
      (node.choices || []).forEach(function (c, i) { if (c && c.anim) checkField(c.anim, 'choice ' + i); });
    }
    if (problems.length && isDev()) console.warn('[anim] node ' + (node && node.id) + ': ' + problems.join('; '));
    return problems;
  }

  /* ---------- built-in steps ---------- */
  function children(st, ctx) {
    return toList(st.all).map(function (item) { return function () { return run(item, ctx); }; });
  }
  define('seq', function (st, ctx) { return A.seq(children(st, ctx), ctx.scope, { bg: ctx.bg }); });
  define('par', function (st, ctx) { return A.par(children(st, ctx), ctx.scope, { bg: ctx.bg }); });
  define('stagger', function (st, ctx) { return A.stagger((st.stagger || 0) * ctx.scale, children(st, ctx), ctx.scope, { bg: ctx.bg }); });

  define('wait', function (st, ctx) {
    return A.wait((st.ms || 0) * ctx.scale, ctx.scope, { bg: ctx.bg, skippable: st.skippable !== false });
  });

  /* Skip rule (11.1): an sfx not yet fired when its group is skipped (or the tab is hidden) is dropped unless keep:true. */
  define('sfx', function (st, ctx) {
    var keep = !!st.keep;
    function play() { S.audio.play(st.sfx); }
    if (!keep && (A.skipping() || A.hidden || scopeSkipping(ctx.scope))) return null;
    var d = (st.delay || 0) * ctx.scale;
    if (!(d > 0)) { play(); return null; }
    return A.after(d, function (kind) { if (kind === 'skipped' && !keep) return; play(); }, ctx.scope, { bg: ctx.bg, keep: keep, label: 'sfx:' + st.sfx });
  }, { ownDelay: true });

  define('call', function (st, ctx) { return typeof st.fn === 'function' ? st.fn(ctx) : null; });

  define('jump', function (st) { return S.engine && S.engine.jump ? S.engine.jump(st.who) : null; });

  /* Legacy { who, cls, ms }: toggle a CSS class on the slot, remove it after ms (default 1500). Same as the old applyCommon. */
  define('legacy', function (st, ctx) {
    var slots = S.engine && S.engine.el && S.engine.el.slots, sl = slots && slots[st.who];
    if (!sl) return null;
    sl.classList.remove(st.cls); void sl.offsetWidth; sl.classList.add(st.cls);
    var h = A.wait(st.ms || 1500, ctx.scope, { bg: true, keep: true, label: 'legacy:' + st.cls });
    h.finished.then(function () { sl.classList.remove(st.cls); });
    return h;
  }, { when: 'bg' });

  /* ---------- stage steps (Phase 2): cam, shake, flash, light, scene ---------- */
  var CAM = {
    push:  { zoom: 1.12, ms: 900,  ease: 'inOut' },    // punchlines
    snap:  { zoom: 1.25, ms: 120,  ease: 'snap' },     // comic shock
    drift: { zoom: 1.03, ms: 4000, ease: 'inOut' },    // slow creep over a line (use when: 'bg')
    pan:   { zoom: 1.2,  ms: 700,  ease: 'inOut' }     // to a mark: { do: 'cam', cmd: 'pan', on: 'toilets' }
  };
  var LIGHTS = /^(normal|dim|night|spot:\w+)$/;
  var TRANS = ['cut', 'fade', 'wipe', 'iris', 'flashIn', 'flashOut'];

  define('cam', function (st, ctx) {
    var G = S.stage;
    if (!G) return null;
    if (st.cmd === 'shake') return G.shake(st.power || 'm', { scope: ctx.scope, bg: ctx.bg });
    if (st.cmd === 'reset') return G.cam('reset', { scope: ctx.scope, bg: ctx.bg, keep: st.keep, ms: st.ms != null ? st.ms * ctx.scale : undefined, ease: st.ease });
    var p = Object.assign({}, CAM[st.cmd] || {});
    ['zoom', 'on', 'ms', 'ease', 'keep'].forEach(function (k) { if (st[k] != null) p[k] = st[k]; });
    if (p.on == null && st.who) p.on = st.who;
    if (p.zoom == null) p.zoom = 1.15;
    if (p.ms != null) p.ms *= ctx.scale;
    p.scope = ctx.scope; p.bg = ctx.bg;
    return G.cam(p);
  }, {
    check: function (st, report) {
      if (st.cmd && st.cmd !== 'shake' && st.cmd !== 'reset' && !CAM[st.cmd]) report('unknown cam command "' + st.cmd + '"');
      if (st.zoom != null && !(st.zoom >= 1 && st.zoom <= 2)) report('cam zoom must be 1..2 (it is clamped to 1.35 / 1.5)');
    }
  });

  define('shake', function (st, ctx) {
    return S.stage ? S.stage.shake(st.power || 'm', { scope: ctx.scope, bg: ctx.bg, ms: st.ms != null ? st.ms * ctx.scale : undefined }) : null;
  }, { check: function (st, report) { if (st.power != null && ['s', 'm', 'l'].indexOf(st.power) < 0 && typeof st.power !== 'number') report('shake power must be s, m or l'); } });

  define('flash', function (st, ctx) {
    return S.stage ? S.stage.flash({ color: st.color, ms: st.ms != null ? st.ms * ctx.scale : undefined, scope: ctx.scope, bg: ctx.bg }) : null;
  });

  define('light', function (st, ctx) {
    return S.stage ? S.stage.light(st.level || 'normal', { ms: st.ms != null ? st.ms * ctx.scale : undefined, scope: ctx.scope, bg: ctx.bg }) : null;
  }, { check: function (st, report) { if (st.level != null && !LIGHTS.test(st.level)) report('light must be normal, dim, night or spot:<who>'); } });

  /* { do: 'scene', scene: 'bar', trans: 'wipe', ms }: a mid-line scene change; plays before the text by default. */
  define('scene', function (st, ctx) {
    if (!st.scene) return null;
    var o = { trans: st.trans, ms: st.ms, on: st.on, scope: ctx.scope };
    return S.engine && S.engine.setScene ? S.engine.setScene(st.scene, o) : (S.stage ? S.stage.setScene(st.scene, o) : null);
  }, {
    when: 'before',
    check: function (st, report) {
      if (!st.scene) report('scene step needs a scene name');
      else if (S.scenes && !S.scenes[st.scene]) report('unknown scene "' + st.scene + '"');
      if (st.trans && TRANS.indexOf(st.trans) < 0) report('unknown transition "' + st.trans + '"');
    }
  });

  S.anim.steps = { define: define, registry: registry, parse: parse, normalize: normalize, plan: plan, run: run, validate: validate, isDev: isDev };
})(window.Spooms);
