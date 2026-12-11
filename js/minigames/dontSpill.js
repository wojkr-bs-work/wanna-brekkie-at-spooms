/* Mini-game: DON'T SPILL IT. Pike carries three coffees by hand (no tray) from the machine to the table.
   Hold left/right to keep the wobble in check. Result: 'perfect' | 'some' | 'none' | 'skipped'; flags.cupsLeft. */
window.Spooms = window.Spooms || {};
(function (S) {
  'use strict';

  var TIME = 16;
  var LIMIT = 42;
  var EVENTS = [
    { at: 3,  msg: '⚠️ Wet floor sign!', kick: 4 },
    { at: 7,  msg: '🐆 Pyjama Man stumbles past!', kick: -4.5 },
    { at: 10, msg: '🐕 Darren\'s dog wants a sniff!', kick: 4.5 },
    { at: 13, msg: '🍾 The waiter! With a crate!', kick: -5 }
  ];

  /* ---------- presentation (Phase 8): a live mini Pike carries three cups (S.chars prop cups3) on a scrolling carpet. It only READS the
     game's a / v / t / cups each tick (arms and cups tilt with a, the coffee sloshes with v, a spilled cup goes empty with a splash, the
     event hazards slide in when EVENTS fires). No state of its own that the game looks at. ---------- */
  var INK = '#2b1a12';
  var HAZ = [
    '<svg viewBox="0 0 64 84"><path d="M10 80 L32 6 L54 80 Z" fill="#ffd23f" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>' +
      '<circle cx="32" cy="34" r="4.5" fill="' + INK + '"/><path d="M32 40 L28 58 M31 46 L21 52 M31 46 L43 40 M28 58 L20 70 M28 58 L40 66" stroke="' + INK + '" stroke-width="3" stroke-linecap="round" fill="none"/>' +
      '<path d="M14 78 q6 -5 12 0 t12 0 t12 0" stroke="#3b82c4" stroke-width="3" fill="none" stroke-linecap="round"/></svg>',
    '<svg viewBox="0 0 64 100"><circle cx="32" cy="16" r="11" fill="#f0c3a6" stroke="' + INK + '" stroke-width="2.5"/><path d="M21 12 Q32 -3 43 12 L40 8 L32 6 L24 8 Z" fill="#6b4f3a" stroke="' + INK + '" stroke-width="1.5"/>' +
      '<rect x="17" y="28" width="30" height="38" rx="7" fill="#d9a441" stroke="' + INK + '" stroke-width="2.5"/>' +
      '<g fill="#5a3418"><circle cx="25" cy="36" r="3"/><circle cx="38" cy="40" r="3.4"/><circle cx="27" cy="50" r="3.2"/><circle cx="39" cy="57" r="3"/><circle cx="24" cy="61" r="2.4"/></g>' +
      '<rect x="19" y="64" width="11" height="26" fill="#d9a441" stroke="' + INK + '" stroke-width="2.5"/><rect x="34" y="64" width="11" height="26" fill="#d9a441" stroke="' + INK + '" stroke-width="2.5"/>' +
      '<ellipse cx="25" cy="94" rx="10" ry="5" fill="#f28fb0" stroke="' + INK + '" stroke-width="2"/><ellipse cx="40" cy="94" rx="10" ry="5" fill="#f28fb0" stroke="' + INK + '" stroke-width="2"/></svg>',
    '<svg viewBox="0 0 80 60"><ellipse cx="38" cy="32" rx="25" ry="13" fill="#a8743f" stroke="' + INK + '" stroke-width="2.5"/>' +
      '<circle cx="62" cy="22" r="11" fill="#a8743f" stroke="' + INK + '" stroke-width="2.5"/><path d="M56 12 q-6 -2 -6 8 q4 3 8 -2 Z" fill="#6b4524" stroke="' + INK + '" stroke-width="2"/>' +
      '<circle cx="66" cy="20" r="2" fill="' + INK + '"/><ellipse cx="73" cy="25" rx="3.5" ry="2.6" fill="' + INK + '"/><path d="M66 30 q2 8 5 2" fill="#f28fb0" stroke="' + INK + '" stroke-width="1.5"/>' +
      '<path d="M14 26 q-10 -8 -8 -16" stroke="#a8743f" stroke-width="5" fill="none" stroke-linecap="round"/>' +
      '<rect x="22" y="40" width="7" height="16" rx="3" fill="#a8743f" stroke="' + INK + '" stroke-width="2"/><rect x="50" y="40" width="7" height="16" rx="3" fill="#a8743f" stroke="' + INK + '" stroke-width="2"/></svg>',
    null                                                        // the waiter with his crate: the character art itself
  ];
  function spillView(P, mg) {
    var V = { rig: null, cups: null, cup: [], liq: [], L0: null, R0: null, pat: null, haz: null, danger: false };
    var K = S.rig && S.rig.kit;
    function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
    V.init = function () {
      var el = document.getElementById('ds-pike');
      V.pat = document.getElementById('ds-pat');
      V.haz = document.getElementById('ds-hazards');
      if (!el) return;
      var r = V.rig = P.rig('pike', el, { crop: [40, 70, 120, 330], spec: 'neutral|cups3' });
      if (!r) return;
      V.cups = r.part('cups3');
      for (var i = 0; i < 3; i++) { V.cup[i] = r.part('cup' + i); V.liq[i] = r.part('liq' + i); }
      V.L0 = r.arm.L[2].slice(); V.R0 = r.arm.R[2].slice();
    };
    /* one frame: arms and cups tilt with a, the coffee slops with v, the legs walk in place and the carpet scrolls (t) */
    V.frame = function (t, a, v, cupsLeft) {
      var r = V.rig, full = S.mgkit.full();
      if (!r || !K) return;
      var th = clamp(a * 0.6, -26, 26), i;
      K.aoSet(r, 'ds', 'L', { sa: th });
      K.aoSet(r, 'ds', 'R', { sa: -th });
      var hl = K.armPts(r, 'L')[2], hr = K.armPts(r, 'R')[2];
      var dx = ((hl[0] - V.L0[0]) + (hr[0] - V.R0[0])) / 2, dy = ((hl[1] - V.L0[1]) + (hr[1] - V.R0[1])) / 2;
      K.put(V.cups, 'transform', 'translate(' + K.n(dx) + ' ' + K.n(dy) + ') rotate(' + K.n(th) + ' 100 200)');
      var sk = full ? clamp(v * 5, -28, 28) : 0, lift = full ? Math.min(1.8, Math.abs(v) * 0.5) : 0;
      for (i = 0; i < 3; i++) {
        if (!V.liq[i]) continue;
        K.put(V.liq[i], 'transform', 'translate(0 -11) rotate(' + K.n(-th * 0.6) + ') skewX(' + K.n(sk) + ') translate(0 11)');
        K.put(V.liq[i], 'ry', K.n(2.3 + lift));
        K.put(V.liq[i], 'opacity', i < cupsLeft ? 1 : 0);
      }
      if (full) {
        var ph = 2 * Math.PI * t / 0.42, sn = Math.sin(ph), cs = Math.cos(ph);
        K.chSet(r, 'ds', 'legL', { rot: 12 * sn });
        K.chSet(r, 'ds', 'legR', { rot: -12 * sn });
        K.chSet(r, 'ds', 'shoeL', { y: -3 * Math.max(0, cs) });
        K.chSet(r, 'ds', 'shoeR', { y: -3 * Math.max(0, -cs) });
        K.chSet(r, 'ds', 'head', { y: 0.6 * (1 - Math.cos(2 * ph)) });
        if (V.pat) V.pat.setAttribute('patternTransform', 'translate(' + K.n(-((t * 90) % 40)) + ' 0)');
      }
      var danger = Math.abs(a) > LIMIT * 0.7;
      if (danger !== V.danger) { V.danger = danger; r.expr(danger ? 'nervous' : 'neutral', { ms: 160 }); }
    };
    /* a cup went over: it is empty, coffee splashes out of it, Pike flinches */
    V.spill = function (left) {
      var r = V.rig;
      if (!r) return;
      if (V.liq[left]) K.put(V.liq[left], 'opacity', 0);
      if (V.cup[left]) P.fx('particles', { scope: P.game, kind: 'crumb', color: '#6b3e1f', n: 10, at: V.cup[left] });
      P.gesture('flinch', r);
    };
    /* the hazard of EVENTS[i] slides in from the side the kick comes from, waits a beat and leaves again */
    V.event = function (ev) {
      var i = EVENTS.indexOf(ev);
      if (!V.haz || i < 0 || !V.haz.appendChild) return;
      var d = document.createElement('div'), left = ev.kick > 0, off = left ? '-220%' : '220%';
      d.className = 'ds-haz ' + (left ? 'l' : 'r') + ' h' + i;
      d.innerHTML = HAZ[i] || (S.chars && S.chars.waiter ? S.chars.waiter() : '');
      V.haz.appendChild(d);
      P.game.adopt(d);
      var kf = S.mgkit.full()
        ? [{ transform: 'translateX(' + off + ')' }, { transform: 'translateX(0)', offset: 0.22 }, { transform: 'translateX(0)', offset: 0.72 }, { transform: 'translateX(' + off + ')' }]
        : [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }];
      var h = P.tween(d, kf, { ms: 2200, ease: 'inOut', fill: 'both' });
      h.finished.then(function (res) { if (!res || !res.cancelled) d.remove(); });
    };
    return V;
  }

  S.minigames = S.minigames || {};
  S.minigames.dontSpill = {
    play: function () {
      return new Promise(function (resolve) {
        var mg = document.getElementById('mg');
        var cups = 3, a = 0, v = 0, input = 0, t = 0, done = false, loop = null, fired = {};
        mg.hidden = false;
        var P = S.mgkit.start('dontSpill'), V = spillView(P, mg);

        function intro() {
          mg.innerHTML =
            '<div class="mg-card">' +
              '<div class="mg-head"><span class="mg-tag">MINI-GAME</span><h2>Don\'t Spill It</h2></div>' +
              '<p class="mg-lead">Pike is carrying <b>three coffees</b>, by hand, no tray, from the machine to the table.</p>' +
              '<p><b>Tap or hold ◀ ▶</b> (or arrow keys) to push the cups back level. The <b>glowing</b> button is the one you need. Too far and the carpet gets a coffee. <b>' + TIME + ' seconds</b>.</p>' +
              '<div class="mg-actions"><button type="button" class="big-btn" id="ds-start">Walk, Pike, walk</button>' +
              '<button type="button" class="link-btn" id="ds-skip">Skip (Geeza goes instead)</button></div>' +
            '</div>';
          document.getElementById('ds-start').onclick = function () { S.audio.play('ding'); game(); };
          document.getElementById('ds-skip').onclick = function () { finish('skipped'); };
        }

        function key(e) {
          var dir = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
          if (!dir) return;
          e.preventDefault();
          if (e.type === 'keydown') { if (!e.repeat) nudge(dir); input = dir; }
          else if (input === dir) input = 0;
        }

        /* Every tap on the right button pulls the cups well back towards level and kills the swing,
           so frantic clicking works and doesn't overshoot. The wrong button gives a small shove. */
        function nudge(dir) {
          if (done) return;
          if (dir * a < 0) { a *= 0.4; v *= 0.1; }
          else { v += dir * 1.2; }
          S.audio.play('blip');
        }

        function game() {
          mg.innerHTML =
            '<div class="mg-card ds-card">' +
              '<div class="ds-track"><span>☕ machine</span><div class="ds-path"><i id="ds-walker">🚶</i></div><span>table {table}</span></div>'.replace('{table}', S.state.flags.table != null ? S.state.flags.table : '') +
              '<div class="ds-msg" id="ds-msg">Steady... steady...</div>' +
              '<div class="ds-scene" id="ds-scene">' +
                '<div class="ds-pike mini-rig" id="ds-pike" aria-hidden="true"></div>' +
                '<div class="ds-hazards" id="ds-hazards" aria-hidden="true"></div>' +
                '<svg class="ds-carpet" viewBox="0 0 400 36" preserveAspectRatio="none" aria-hidden="true"><defs>' +
                  '<pattern id="ds-pat" width="40" height="36" patternUnits="userSpaceOnUse"><rect width="40" height="36" fill="#8a1f2e"/>' +
                  '<path d="M20 4 L34 18 L20 32 L6 18 Z" fill="none" stroke="#d4a64a" stroke-width="2.5"/><circle cx="20" cy="18" r="3" fill="#d4a64a"/>' +
                  '<path d="M0 1.5 H40 M0 34.5 H40" stroke="#5f1420" stroke-width="3"/></pattern></defs><rect width="400" height="36" fill="url(#ds-pat)"/></svg>' +
              '</div>' +
              '<div class="ds-stage"><div class="ds-cups" id="ds-cups"></div><div class="ds-gauge"><i id="ds-needle"></i></div></div>' +
              '<div class="ds-controls">' +
                '<button type="button" class="ds-btn" id="ds-l">◀</button>' +
                '<button type="button" class="ds-btn" id="ds-r">▶</button>' +
              '</div>' +
            '</div>';
          [['ds-l', -1], ['ds-r', 1]].forEach(function (p) {
            var b = document.getElementById(p[0]);
            b.addEventListener('pointerdown', function (e) { e.preventDefault(); nudge(p[1]); input = p[1]; b.classList.add('on'); });
            ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { b.addEventListener(ev, function () { if (input === p[1]) input = 0; b.classList.remove('on'); }); });
          });
          document.addEventListener('keydown', key);
          document.addEventListener('keyup', key);
          V.init();
          renderCups();
          loop = setInterval(tick, 50);
        }

        function renderCups() {
          var el = document.getElementById('ds-cups');
          if (el) el.textContent = '☕'.repeat(cups) + '🫗'.repeat(3 - cups);
        }

        function tick() {
          t += 0.05;
          var diff = 1 + t / TIME * 1.3;
          v += (Math.random() - 0.5) * 0.7 * diff + a * 0.008;
          // holding the right button keeps easing the cups back to level
          if (input && input * a < 0) { a *= 0.92; v *= 0.8; }
          else if (input) { v += input * 0.3; }
          v *= 0.95;
          a += v;
          EVENTS.forEach(function (ev) {
            if (!fired[ev.at] && t >= ev.at) {
              fired[ev.at] = true;
              v += ev.kick;
              document.getElementById('ds-msg').textContent = ev.msg;
              S.audio.play('whoosh');
              V.event(ev);
            }
          });
          if (Math.abs(a) > LIMIT) {
            cups--;
            a = 0; v = 0;
            S.audio.play('thud');
            document.getElementById('ds-msg').textContent = 'SPLASH! The carpet drinks it. The carpet is thrilled.';
            renderCups();
            V.spill(cups);
            if (cups <= 0) { finish('none'); return; }
          }
          V.frame(t, a, v, cups);
          document.getElementById('ds-needle').style.left = (50 + a / LIMIT * 50) + '%';
          document.getElementById('ds-needle').classList.toggle('danger', Math.abs(a) > LIMIT * 0.7);
          // Light up the button that fixes the current lean.
          var lean = Math.abs(a) > LIMIT * 0.3;
          document.getElementById('ds-l').classList.toggle('hint', lean && a > 0);
          document.getElementById('ds-r').classList.toggle('hint', lean && a < 0);
          document.getElementById('ds-walker').style.left = Math.min(100, t / TIME * 100) + '%';
          if (t >= TIME) finish(cups === 3 ? 'perfect' : 'some');
        }

        function finish(result) {
          if (done) return;
          done = true;
          clearInterval(loop);
          document.removeEventListener('keydown', key);
          document.removeEventListener('keyup', key);
          P.endGame();
          S.state.flags.cupsLeft = result === 'skipped' ? 3 : cups;
          // More coffee drunk = more gut; more coffee spilt = more Pike stress.
          if (result === 'none') S.applyFx({ rant: 8 });
          if (result === 'some') S.applyFx({ rant: 4, gut: 3 });
          if (result === 'perfect' || result === 'skipped') S.applyFx({ gut: 6 });
          var R = {
            perfect: ['NOT A DROP.', 'Three full coffees, no tray. The barman nods slowly. That\'s a knighthood in here.', 'win'],
            some:    ['SOME SURVIVED.', 'Pike arrives with ' + cups + ' of 3. The carpet had the rest.', 'ding'],
            none:    ['ALL GONE.', 'Three empty cups and a coffee-coloured turtleneck.', 'lose'],
            skipped: ['GEEZA GOES.', 'Geeza comes back with three coffees and a biscuit nobody saw him get.', 'blip']
          }[result];
          S.audio.play(R[2]);
          mg.innerHTML =
            '<div class="mg-card">' +
              '<div class="mg-head"><span class="mg-tag">DON\'T SPILL IT</span><h2>' + R[0] + '</h2></div>' +
              '<p class="mg-lead">' + R[1] + '</p>' +
              '<div class="mg-actions"><button type="button" class="big-btn" id="ds-back">Back to the table</button></div>' +
            '</div>';
          P.stamp(mg.querySelector ? mg.querySelector('.mg-head h2') : null);
          document.getElementById('ds-back').onclick = function () {
            P.close();
            mg.hidden = true;
            mg.innerHTML = '';
            resolve(result);
          };
        }

        intro();
      });
    }
  };
})(window.Spooms);
