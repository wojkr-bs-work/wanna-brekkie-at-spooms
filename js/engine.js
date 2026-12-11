/* Story engine: runs nodes of lines -> choices, manages cast, scene, dialog and cards.
   Phase 1: every run owns an S.anim Scope tree (root per token -> node -> line), the typewriter is clock-based,
   and tap = skip / advance as described in ANIMATION_PLAN.md 4.5 and 6.
   Phase 3b: the cast is a view of S.rig (part trees built once per character, morphed in place), never re-rendered. */
window.Spooms = window.Spooms || {};
(function (S) {
  'use strict';

  var A = S.anim;
  var nodes = {};
  var token = 0;          // bumps on every go/stop; stale async flows check it and bail
  var rootScope = A.scope('root');   // replaced (and the old one cancelled) on go / resume / stop
  var curLine = null;     // scope of the line (or choice) being run
  var swallowUntil = 0;   // taps before this clock time are ignored (double-tap guard after a skip)
  var el = {};
  var cast = {};          // { geeza: 'deadpan', plonka: 'bliss|glass' }
  var currentScene = null;
  var advance = null;     // tap handler for the current line/card/animation
  var choose = null;      // keyboard choice handler
  var CAST_ORDER = ['geeza', 'pike', 'plonka'];
  var SWALLOW_MS = 250;
  var CUE_ACCEL = 0.35;

  var SPEAKERS = {
    plonka:  { name: 'Plonka',          color: '#9b2f8f' },
    geeza:   { name: 'Geeza',           color: '#2459b8' },
    pike:    { name: 'Pike',            color: '#1e1e1e' },
    barman:  { name: 'The Barman',      color: '#8a5a22' },
    pyjamas: { name: 'Pyjama Man',      color: '#b07d00' },
    waiter:  { name: 'The Waiter',      color: '#5b5b5b' },
    staff:   { name: 'Bar Staff',       color: '#1f6f6b' },
    manager: { name: 'von Marcus',      color: '#4b5d23' },
    pensioner: { name: 'Pensioner',     color: '#7a5a8a' },
    aneta:   { name: 'Aneta',           color: '#7a5a8a' },
    naiara:  { name: 'Naiara',          color: '#a0527a' },
    stranger: { name: 'Stranger on the train', color: '#55606b' }
  };

  /* Clock-aware sleep, cancelled with the current run. */
  function sleep(ms) { return A.wait(ms, rootScope).finished; }

  /* The scope new work should hang off: the running line if there is one, else the root. */
  function curScope() { return curLine && curLine.alive ? curLine : rootScope; }

  function newRoot() {
    rootScope.cancel();
    rootScope = A.scope('root');
    curLine = null;
    swallowUntil = 0;
    if (S.rig) S.rig.silence();
  }

  S.story = {
    nodes: nodes,
    add: function (list) {
      (Array.isArray(list) ? list : [list]).forEach(function (n) {
        if (nodes[n.id]) console.warn('Duplicate story node:', n.id);
        nodes[n.id] = n;
      });
    }
  };
  S.specials = S.specials || {};
  S.events = S.events || {};

  /* ---------- text helpers ---------- */
  function tpl(t) {
    if (typeof t === 'function') t = t(S.state);
    return String(t).replace(/\{(\w+)\}/g, function (m, k) {
      var v = S.state.flags[k];
      return v == null ? m : String(v);
    });
  }
  function esc(s) {
    return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }
  function segments(t) {
    var out = [], re = /\*([^*]+)\*/g, last = 0, m;
    while ((m = re.exec(t))) {
      if (m.index > last) out.push({ t: t.slice(last, m.index) });
      out.push({ t: m[1], em: true });
      last = re.lastIndex;
    }
    if (last < t.length) out.push({ t: t.slice(last) });
    return out;
  }
  function fmtHTML(t) {
    return segments(tpl(t)).map(function (s) { return s.em ? '<em>' + esc(s.t) + '</em>' : esc(s.t); }).join('');
  }

  /* ---------- scene & cast ---------- */
  function isFb(name) { var d = name && S.scenes[name]; return !!(d && d.flashback); }
  /* Default transition (ANIMATION_PLAN.md 8.5): wipe between locations, flashIn / flashOut around flashbacks, cut otherwise. */
  function defaultTrans(from, to) {
    if (!from) return 'cut';
    var a = isFb(from), b = isFb(to);
    if (b && !a) return 'flashIn';
    if (a && !b) return 'flashOut';
    return a && b ? 'cut' : 'wipe';
  }
  /* setScene(name, { trans, ms, scope, swap, on, force }) -> the transition Handle (done for a cut), or null when the scene
     is already showing. `currentScene` changes at once (it is what gets saved); the picture follows the transition. */
  function setScene(name, o) {
    if (!name) return null;
    o = o || {};
    if (name === currentScene && !o.force) return null;
    var from = currentScene;
    currentScene = name;
    var swap = o.swap;
    return S.stage.setScene(name, {
      trans: o.trans || defaultTrans(from, name), ms: o.ms, on: o.on,
      swap: function () { if (S.rig && S.rig.home) S.rig.home(); if (swap) swap(); },     // a new place: everyone back at their seat
      force: o.force || from === null, scope: o.scope || curScope()
    });
  }
  function refreshScene() { var n = currentScene; if (n) S.stage.setScene(n, { trans: 'cut', force: true }); }

  /* Where a newcomer slides in from: the scene's entry mark ('left' | 'right'), the right side by default. */
  function entrySide() {
    var m = S.stage && S.stage.marks ? S.stage.marks() : null;
    return m && (m.entry === 'left' || m.entry === 'right') ? m.entry : 'right';
  }

  /* Where leavers walk off to: the scene's exit mark ('left' | 'right' | 'door'), else the entry side. */
  function exitSide() {
    var m = S.stage && S.stage.marks ? S.stage.marks() : null;
    return m && (m.exit === 'left' || m.exit === 'right' || m.exit === 'door') ? m.exit : entrySide();
  }

  /* setCast(spec, merge, { ctx, ms }): ctx 'line' (default) = newcomers slide in; 'node' = scene set-up, the characters were already
     there (quick settle); 'instant' = no entrance at all (resume). Changed specs morph in place (ms, default 180). Leavers exit
     through a tracked handle on the run's root scope (cancelled with the run, which removes them at once). */
  function setCast(spec, merge, o) {
    o = o || {};
    var ctx = o.ctx || 'line';
    var next = merge ? Object.assign({}, cast) : {};
    var exits = [];
    Object.keys(spec || {}).forEach(function (k) {
      if (spec[k] == null) delete next[k]; else next[k] = spec[k];
    });
    CAST_ORDER.forEach(function (name) {
      var was = cast[name], now = next[name];
      if (!now) { if (was) exits.push(name); return; }
      var fresh = !S.rig.get(name), r = S.rig.ensure(name, now);
      if (!r) return;
      if (!was || fresh) {
        if (!fresh) r.apply(now, { ms: 0 });
        if (ctx === 'node') S.rig.settle(name);
        else if (ctx === 'line') S.rig.enter(name, { from: o.enterFrom || entrySide(), style: o.enterStyle, scope: o.enterScope, bg: o.enterBg });
      } else if (now !== was) {
        r.apply(now, { ms: o.ms });
      }
    });
    cast = next;
    exits.forEach(function (name) { S.rig.exit(name, { scope: o.exitScope || rootScope, to: o.exitTo || exitSide(), style: o.exitStyle, bg: o.exitBg, instant: o.exitInstant, ms: o.exitMs }); });
  }

  /* Change expression, keeping the current prop unless expr includes '|'. ms: morph time (default 180). */
  function setExpr(name, expr, ms) {
    if (!cast[name] || !expr) return;
    var v = expr;
    if (expr.indexOf('|') < 0) {
      var prop = cast[name].split('|')[1];
      if (prop) v = expr + '|' + prop;
    }
    cast = Object.assign({}, cast);
    cast[name] = v;
    S.rig.apply(name, v, { ms: ms });
  }

  /* Change (or remove, prop null) the held prop, committing it into the cast spec first; how: pop | swap | none. */
  function setProp(name, prop, how, ms) {
    if (!cast[name]) return;
    var v = cast[name].split('|')[0] + (prop ? '|' + prop : '');
    cast = Object.assign({}, cast);
    cast[name] = v;
    S.rig.apply(name, v, { ms: ms, how: how });
  }

  /* Returns the (background) Handle of the hop on .mover so steps can wait on it. */
  function jump(name) {
    if (!cast[name]) return null;
    return S.rig.jump(name, { scope: rootScope });
  }

  /* ---------- tap handling ---------- */
  function markSkip() { swallowUntil = A.clock.now() + SWALLOW_MS; }
  function tap() {
    if (!advance) return;
    if (A.clock.now() < swallowUntil) return;
    advance();
  }
  /* While animations block the flow, a tap skips them (and swallows the next 250 ms of taps). */
  function skipper(sc) {
    return function () { if (sc.busy()) { sc.skip(); markSkip(); } };
  }
  /* Await a Handle from a plan lane with tap = skip. */
  async function blocking(h, sc) {
    if (!h || h.done) return;
    var prev = advance, mine = skipper(sc);
    advance = mine;
    await h.finished;
    if (advance === mine) advance = prev;
  }
  /* Run fn() (an event) with tap = skip; an event that shows a line takes over `advance` itself.
     hold: the event can't be skipped (MOPED): taps and keys do nothing, and the "tap me" arrow hides, until it shows a line. */
  async function guarded(fn, sc, hold) {
    var prev = advance, mine = hold ? function () {} : skipper(sc);
    advance = mine;
    if (hold) el.cont.style.visibility = 'hidden';
    try { await fn(); }
    catch (e) { console.error('Event failed:', e); }
    finally { if (advance === mine) advance = prev; }
  }

  /* ---------- dialog ---------- */
  /* showLine(line, plan?): plan comes from S.anim.steps.plan(); its `with` lane starts with the typewriter and its
     cues fire as the typed text reaches them. */
  function showLine(line, plan) {
    var my = token, scope = curScope();
    return new Promise(function (resolve) {
      var who = line.s ? SPEAKERS[line.s] : null;
      if (line.s && line.e) setExpr(line.s, line.e);

      el.speaker.hidden = !who;
      if (who) { el.speaker.textContent = who.name; el.speaker.style.background = who.color; }
      el.dialog.className = (who ? 'said' : 'narr') + (line.big ? ' big' : '');
      el.text.innerHTML = '';
      el.cont.style.visibility = 'hidden';

      var segs = segments(tpl(line.t));
      var parts = segs.map(function (sg) {
        var span = document.createElement(sg.em ? 'em' : 'span');
        el.text.appendChild(span);
        return { span: span, text: sg.t, shown: 0 };
      });
      var rendered = segs.map(function (sg) { return sg.t; }).join('');
      var total = rendered.length;
      var speed = line.big ? 90 : 9;
      var typing = true, th = null, shown = 0, unsub = null;
      var start = A.clock.now();
      // the speaker's mouth flaps as the text types (S.rig.talk); everyone else glances at them. Unrigged speakers just talk.
      var talker = line.s && cast[line.s] ? S.rig.talk(line.s, { line: rendered, big: !!line.big }) : (S.rig.silence(), null);

      // cues: a position in the typed text -> a step (substring, fraction 0..1, or 'end')
      function cueAt(cue) {
        if (typeof cue === 'number') return Math.max(0, Math.min(total, Math.ceil(cue * total)));
        if (cue === 'end') return total;
        var i = rendered.indexOf(String(cue));
        if (i < 0) {
          if (A.steps.isDev()) console.warn('[anim] cue not found in line: ' + cue);
          return total;
        }
        return i + String(cue).length;
      }
      var pending = (plan && plan.cues ? plan.cues : []).map(function (c, i) { return { c: c, at: cueAt(c.cue), i: i }; })
        .sort(function (a, b) { return a.at - b.at || a.i - b.i; });
      function fireCues(n, scale) {
        while (pending.length && pending[0].at <= n) {
          var it = pending.shift();
          try { it.c.fire(scale); } catch (e) { console.warn('[anim] cue failed:', e); }
        }
      }
      function render(n) {
        var left = n;
        parts.forEach(function (p) {
          var k = Math.max(0, Math.min(p.text.length, left));
          if (k !== p.shown) { p.span.textContent = p.text.slice(0, k); p.shown = k; }
          left -= p.text.length;
        });
      }

      // Everything shown; remaining cues fire now (accelerated when the player tapped).
      function finishText(accel) {
        if (!typing) return;
        typing = false;
        if (th) { th.cancel(); th = null; }
        if (unsub) { unsub(); unsub = null; }
        render(total); shown = total;
        if (talker) talker.textDone(accel);
        fireCues(total, accel ? CUE_ACCEL : 1);
        el.cont.style.visibility = 'visible';
      }
      // Throttling-proof: progress comes from the clock, so a late timer renders the right number of characters.
      function frame() {
        th = null;
        if (!typing || my !== token || !scope.alive) return;
        if (A.hidden) { finishText(false); return; }
        var n = Math.min(total, Math.floor((A.clock.now() - start) / speed) + 1);
        if (n !== shown) {
          render(n);
          if (talker) for (var ci = shown; ci < n; ci++) talker.onChar(rendered.charAt(ci));
          fireCues(n, 1); shown = n;
        }
        if (n >= total) finishText(false);
        else th = A.after(Math.max(speed, 16), frame, scope, { real: true, bg: true, skippable: false, label: 'type' });
      }

      advance = function () {
        if (typing) {
          // finish the text and any `with` animation of this line; cues still pending fire accelerated
          if (scope.busy()) { scope.skip(); markSkip(); }
          finishText(true);
          return;
        }
        if (scope.busy()) { scope.skip(); markSkip(); return; }
        advance = null;
        S.rig.silence();
        resolve();
      };
      unsub = A.onVisibility(function (h) {
        if (my !== token || !scope.alive) { if (unsub) { unsub(); unsub = null; } return; }   // stale line
        if (h && typing) finishText(false);
      });
      if (plan && plan['with']) plan['with']();
      frame();
    });
  }

  function showChoices(list) {
    return new Promise(function (resolve) {
      el.choices.innerHTML = '';
      el.cont.style.visibility = 'hidden';
      list.forEach(function (c, i) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'choice';
        b.innerHTML = '<span class="k">' + (i + 1) + '</span><span>' + fmtHTML(c.t) + '</span>';
        b.addEventListener('click', function () {
          S.audio.play('blip');
          el.choices.innerHTML = '';
          choose = null;
          resolve(c);
        });
        el.choices.appendChild(b);
      });
      choose = function (n) { var b = el.choices.children[n]; if (b) b.click(); };
      var first = el.choices.querySelector('button');
      if (first && window.matchMedia && window.matchMedia('(hover: hover)').matches) first.focus({ preventScroll: true });
      el.panel.scrollTop = el.panel.scrollHeight;
    });
  }

  /* A card fades in over the old scene; hooks.under() runs once the fade-in is done (or at dismissal, whichever is first) so a
     scene change can swap invisibly under it; dismissing fades it out over the new scene (the flow does not wait for that). */
  var cardFade = null;
  function showCard(card, hooks) {
    return new Promise(function (resolve) {
      var scope = curScope(), underDone = false;
      function under() {
        if (underDone) return;
        underDone = true;
        if (hooks && hooks.under) { try { hooks.under(); } catch (e) { console.error('Card hook failed:', e); } }
      }
      if (cardFade) { cardFade.cancel(); cardFade = null; }
      el.text.innerHTML = '';
      el.speaker.hidden = true;
      el.dialog.className = 'narr';
      el.cont.style.visibility = 'hidden';
      el.card.innerHTML = '<h2>' + esc(card.title) + '</h2>' +
        (card.sub ? '<p>' + fmtHTML(card.sub) + '</p>' : '') +
        '<div class="tap">tap to continue ▸</div>';
      el.card.style.opacity = '';
      el.card.hidden = false;
      S.audio.play('whoosh');
      if (hooks && hooks.under) {
        A.wait(380, scope, { bg: true, label: 'card-in' }).finished.then(function (r) { if (!r || !r.cancelled) under(); });
      }
      advance = function () {
        advance = null;
        under();
        var h = A.tween(el.card, [{ opacity: 1 }, { opacity: 0 }], { ms: 250, ease: 'out', commit: true, scope: rootScope, bg: true, label: 'card-out' });
        var hide = function (r) { if (!r || !r.cancelled) { el.card.hidden = true; el.card.style.opacity = ''; } if (cardFade === h) cardFade = null; };
        if (h.done) hide(); else { cardFade = h; h.finished.then(hide); }
        resolve();
      };
    });
  }

  /* ---------- runner ---------- */
  /* Applies the instant parts of a node/line/choice; returns an animation plan when it has `anim`. */
  function applyCommon(o, scope, sceneDone) {
    if (!sceneDone) {
      if (o.scene) setScene(o.scene);
      if (o.cast) setCast(o.cast, true);
    }
    if (o.set) S.setFlags(o.set);
    if (o.fx) S.applyFx(o.fx);
    if (o.sfx) S.audio.play(o.sfx);
    if (o.anim) return A.steps.plan(o.anim, scope);
    return null;
  }

  /* A plan with no text to type (node or choice anim): before, then with (+ every cue at once), then after. */
  async function runPlan(plan, sc) {
    plan.bg();
    await blocking(plan.before(), sc);
    if (!sc.alive) return;
    plan.cues.forEach(function (c) { try { c.fire(1); } catch (e) { console.warn('[anim] cue failed:', e); } });
    await blocking(plan['with'](), sc);
    if (!sc.alive) return;
    await blocking(plan.after(), sc);
  }

  /* Does this anim field (or a group inside it) move the camera? Then the node-start camera reset is skipped. */
  function setsCam(field) {
    var list = Array.isArray(field) ? field : (field == null ? [] : [field]);
    return list.some(function (raw) {
      var st = A.steps.normalize(raw);
      return !!st && (st.do === 'cam' || (Array.isArray(st.all) && setsCam(st.all)));
    });
  }
  function camExempt(node) { return setsCam(node.anim) || !!(node.lines && node.lines[0] && setsCam(node.lines[0].anim)); }

  /* Card + scene change (8.5): the card shows over the old scene and the new one swaps in under it (cut). Entering a
     flashback instead plays flashIn once the card is dismissed, so the effect is seen. Returns { hooks, after } for showCard. */
  function cardPlan(o, sc, castFn) {
    var name = o.scene;
    if (!name || name === currentScene) return null;
    if (isFb(name) && !isFb(currentScene)) {
      return { hooks: null, after: async function () {
        var h = setScene(name, { scope: sc, swap: castFn });
        if (h && !h.done) await blocking(h, sc);
      } };
    }
    return { hooks: { under: function () { setScene(name, { trans: 'cut', scope: sc, swap: castFn }); } }, after: null };
  }

  async function run(id, my) {
    var node = nodes[id];
    if (!node) {
      console.error('Missing story node:', id);
      await showLine({ t: '[Missing scene: ' + id + ' — Plonka has eaten it.]' });
      return;
    }
    var ns = rootScope.child('node:' + id);
    curLine = null;
    // Snapshot for save/resume: everything inside a node is replayable from here.
    S.state.node = id;
    S.state.scene = currentScene;
    S.state.cast = Object.assign({}, cast);
    if (S.rig && S.rig.resetIdle) S.rig.resetIdle();      // idle modes last for one node
    S.save();
    el.choices.innerHTML = '';
    if (A.steps.isDev()) A.steps.validate(node);

    if (!camExempt(node)) S.stage.cam('reset', { scope: ns, keep: true, bg: true });   // a skipped push never leaks into this node

    var nodeCast = node.cast ? function () { setCast(node.cast, false, { ctx: 'node' }); } : null;
    var castDone = false, cp = null;
    if (node.scene && node.scene !== currentScene) {
      if (node.card && currentScene) cp = cardPlan(node, ns, nodeCast);   // with nothing on stage yet the scene simply cuts in
      else {
        var sh = setScene(node.scene, { scope: ns, swap: nodeCast });
        castDone = !!nodeCast;
        if (sh && !sh.done) { await blocking(sh, ns); if (my !== token) return; }
      }
    }
    if (nodeCast && !castDone && !cp) nodeCast();
    if (node.set) S.setFlags(node.set);
    if (node.fx) S.applyFx(node.fx);
    if (node.anim) {
      await runPlan(A.steps.plan(node.anim, ns), ns);
      if (my !== token) return;
    }
    if (node.card) {
      await showCard(node.card, cp && cp.hooks);
      if (my !== token) return;
      if (cp && cp.after) { await cp.after(); if (my !== token) return; }
    }
    if (node.special) { ns.end(); S.specials[node.special](node); return; }

    var lines = node.lines || [];
    for (var i = 0; i < lines.length; i++) {
      var L = lines[i];
      if (L.if && !L.if(S.state)) continue;
      var ls = ns.child('line:' + i);
      curLine = ls;
      // A scene change on a line plays its transition (wipe by default) before anything else of the line, tap = skip.
      var sceneDone = false, lcp = null;
      if (L.scene && L.scene !== currentScene) {
        var lineCast = L.cast ? function () { setCast(L.cast, true, { ctx: 'node' }); if (L.anim && S.clips && S.clips.prepare) S.clips.prepare(L.anim); } : null;
        sceneDone = true;
        if (L.card && currentScene) lcp = cardPlan(L, ls, lineCast);
        else {
          var lh = setScene(L.scene, { scope: ls, swap: lineCast });
          if (lh && !lh.done) { await blocking(lh, ls); if (my !== token) return; }
        }
      }
      var plan = applyCommon(L, ls, sceneDone);
      if (plan) {
        plan.bg();
        var bh = plan.before();
        if (bh) { await blocking(bh, ls); if (my !== token) return; }
      }
      if (L.event) {
        var ev = S.events[L.event];
        await guarded(function () { return ev(L, ls); }, ls, !!(ev && ev.unskippable));
        if (my !== token) return;
      }
      if (L.card) {
        await showCard(L.card, lcp && lcp.hooks);
        if (my !== token) return;
        if (lcp && lcp.after) { await lcp.after(); if (my !== token) return; }
      }
      if (L.t != null) {
        await showLine(L, plan);
        if (my !== token) return;
      } else if (plan && !L.event) {
        plan.cues.forEach(function (c) { try { c.fire(1); } catch (e) { console.warn('[anim] cue failed:', e); } });
        await blocking(plan['with'](), ls);
        if (my !== token) return;
      }
      if (plan) {
        var ah = plan.after();
        if (ah) { await blocking(ah, ls); if (my !== token) return; }
      }
      ls.end();
      curLine = null;
    }

    var next = node.next;
    if (node.choices) {
      var list = node.choices.filter(function (c) { return !c.if || c.if(S.state); });
      var c = await showChoices(list);
      if (my !== token) return;
      var cs = ns.child('choice');
      curLine = cs;
      var cp = applyCommon(c, cs);
      if (cp) { await runPlan(cp, cs); if (my !== token) return; }
      cs.end();
      curLine = null;
      next = c.go;
    }
    if (typeof next === 'function') next = next(S.state);
    ns.end();
    if (next) run(next, my);
  }

  /* Mini-game event: { event: 'minigame', game: 'menuHunt' } -> flags.menuHunt = result */
  S.events.minigame = async function (line) {
    var result = await S.minigames[line.game].play();
    S.state.flags[line.game] = result;
  };

  S.engine = {
    init: function () {
      el.stage = document.getElementById('stage');
      el.camera = document.getElementById('camera');
      el.shake = document.getElementById('shake');
      el.scene = document.getElementById('scene');
      el.grade = document.getElementById('grade');
      el.transition = document.getElementById('transition');
      el.fxBack = document.getElementById('fx-back');
      el.fx = document.getElementById('fx');
      el.bin = document.getElementById('bin');
      el.tableFront = document.getElementById('table-front');
      el.tableItems = el.tableFront.querySelector('.tf-items');
      el.card = document.getElementById('card');
      el.panel = document.getElementById('panel');
      el.dialog = document.getElementById('dialog');
      el.speaker = document.getElementById('speaker');
      el.text = document.getElementById('text');
      el.cont = document.getElementById('cont');
      el.choices = document.getElementById('choices');
      el.slots = {};
      CAST_ORDER.forEach(function (n) { el.slots[n] = document.querySelector('.slot[data-c="' + n + '"]'); });
      el.bin.innerHTML = S.scenes.binSvg();
      S.stage.init();

      el.stage.addEventListener('click', tap);
      el.dialog.addEventListener('click', tap);
      document.addEventListener('keydown', function (e) {
        if (!document.getElementById('mg').hidden || !document.getElementById('title').hidden) return;
        if (e.key === ' ' || e.key === 'Enter') {
          if (advance) { e.preventDefault(); tap(); }
        } else if (/^[1-9]$/.test(e.key) && choose) {
          choose(+e.key - 1);
        }
      });
    },
    go: function (id) { token++; newRoot(); advance = null; if (S.clips && S.clips.unprepare) S.clips.unprepare(); run(id, token); },
    resume: function () {
      token++;
      newRoot();
      advance = null;
      currentScene = null;
      var savedPos = Object.assign({}, S.state.stage && S.state.stage.pos);
      setScene(S.state.scene || 'table', { trans: 'cut' });
      if (!S.state.stage) S.state.stage = { pos: {}, items: {}, light: 'normal' };
      S.state.stage.pos = savedPos;                          // the scene cut sent everyone home; the save knows better
      cast = {};
      S.rig.clear();
      CAST_ORDER.forEach(function (n) { el.slots[n].innerHTML = ''; });
      setCast(S.state.cast || {}, false, { ctx: 'instant', ms: 0 });
      run(S.state.node, token);
    },
    stop: function () {
      token++;
      if (S.clips && S.clips.unprepare) S.clips.unprepare();
      newRoot();                    // cancels every timer, tween and temporary node of the run
      S.stage.reset();              // camera, shake, light, flash and transition layers back to defaults
      if (S.ambient) S.ambient.stopAll();   // scene life (and the title's) stops with the run
      advance = null; choose = null;
      el.choices.innerHTML = '';
      el.text.innerHTML = '';
      el.speaker.hidden = true;
      el.card.hidden = true; el.card.style.opacity = '';
      el.fx.innerHTML = ''; el.fxBack.innerHTML = '';
      el.bin.hidden = true; el.tableFront.hidden = true;
      cast = {}; currentScene = null;
      S.rig.clear();
      CAST_ORDER.forEach(function (n) { el.slots[n].innerHTML = ''; el.slots[n].className = 'slot'; });
    },
    el: el,
    speakers: SPEAKERS,
    getCast: function () { return cast; },
    setCast: setCast,
    setProp: setProp,
    setExpr: setExpr,
    setScene: setScene,
    refreshScene: refreshScene,
    camExempt: camExempt,
    showLine: showLine,
    showChoices: showChoices,
    showCard: showCard,
    jump: jump,
    sleep: sleep,
    tap: tap,
    /* Scopes for events / clips: engine.scope('moped') is a child of the running line (or the root). */
    scope: function (label, o) { return curScope().child(label || 'ext', o); },
    rootScope: function () { return rootScope; },
    token: function () { return token; },
    tpl: tpl,
    fmtHTML: fmtHTML
  };
})(window.Spooms);
