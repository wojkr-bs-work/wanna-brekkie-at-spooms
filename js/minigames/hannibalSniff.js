/* Mini-game: HANNIBAL SNIFF. Move Plonka's nose around the pub; the sniff meter says hot/cold.
   Tap the person who's been sending stuff to your table. Result: 'found' | 'wrong' | 'skipped'. */
window.Spooms = window.Spooms || {};
(function (S) {
  'use strict';

  var TIME = 30;
  var SUSPECTS = [
    { id: 'naiara',      em: '👩', name: 'Naiara' },
    { id: 'darren',      em: '🧔', name: 'Darren' },
    { id: 'kriss',       em: '👦', name: 'Kriss' },
    { id: 'dog',         em: '🐕', name: 'Darren\'s dog' },
    { id: 'pyjamas',     em: '🐆', name: 'Pyjama Man' },
    { id: 'craig',       em: '🧑', name: 'Craig' }
  ];
  var CULPRIT = 'naiara';
  var SPOTS = [[16, 26], [50, 20], [82, 28], [20, 72], [52, 78], [84, 70]];

  /* ---------- presentation (Phase 8): scent trail, heat tint, nose pulses, wrong-guess fall-away, the culprit's jump and iris.
     Nothing here touches the game's logic or timing. ---------- */
  function sniffView(P, mg) {
    var V = { dots: [], k: 0, lastDot: -1e9, tint: null, nose: null, field: null, pre: null };
    function irisJs(fn, ms) { return S.anim.js(fn, { ms: ms, ease: 'inOut', scope: P.scope, bg: true, label: 'mg:hannibalSniff:iris' }); }
    function foundTw(el, kf, ms) { return S.anim.tween(el, kf, { ms: ms, ease: 'out', fill: 'forwards', scope: P.scope, bg: true, label: 'mg:hannibalSniff:found' }); }
    V.init = function () {
      V.field = document.getElementById('hs-field');
      V.nose = document.getElementById('hs-nose');
      V.tint = document.getElementById('hs-tint');
      if (!V.field) return;
      for (var i = 0; i < 6; i++) {                                // the scent trail: a pool of six dots, reused
        var d = document.createElement('i');
        d.className = 'hs-dot';
        V.field.insertBefore(d, V.nose);
        V.dots.push(d);
      }
    };
    /* the nose moved to (x%, y%): drop a dot there (at most one every 70 ms); it fades out over 0.9 s */
    V.trail = function (x, y) {
      if (!V.dots.length || !S.anim) return;
      var now = S.anim.clock.now();
      if (now - V.lastDot < 70) return;
      V.lastDot = now;
      var d = V.dots[V.k++ % V.dots.length];
      if (d._h && !d._h.done) d._h.cancel();
      d.style.left = x + '%'; d.style.top = y + '%';
      d._h = P.tween(d, [{ opacity: 0.6, transform: 'translate(-50%,-50%) scale(1)' }, { opacity: 0, transform: 'translate(-50%,-50%) scale(.4)' }], { ms: 900, ease: 'out', fill: 'both' });
    };
    V.heat = function (heat) { if (V.tint) V.tint.style.opacity = String(Math.round(heat * 55) / 100); };
    V.sniff = function () {
      if (V.nose && V.nose.animate) P.tween(V.nose, [{ transform: 'translate(-50%,-50%) scale(1)' }, { transform: 'translate(-50%,-50%) scale(1.45)', offset: 0.35 }, { transform: 'translate(-50%,-50%) scale(1)' }], { ms: 320, ease: 'out' });
    };
    /* wrong accusation: the suspect shakes, then falls away (grey and tipped over; the .cleared class is the game's own) */
    V.wrong = function (b) {
      if (!b || !b.animate || !S.mgkit.full()) return;
      var c = 'translate(-50%,-50%)';
      var shake = P.tween(b, [{ transform: c }, { transform: c + ' translateX(-7px)', offset: 0.2 }, { transform: c + ' translateX(7px)', offset: 0.4 }, { transform: c + ' translateX(-5px)', offset: 0.6 }, { transform: c + ' translateX(4px)', offset: 0.8 }, { transform: c }], { ms: 380, ease: 'linear' });
      shake.finished.then(function (r) {
        if (r && r.cancelled) return;
        P.tween(b, [{ transform: c }, { transform: c + ' translateY(6px) rotate(16deg)' }], { ms: 420, ease: 'in', commit: true });
      });
    };
    /* found: remember where the culprit is before the result screen replaces the field */
    V.foundStart = function () {
      var el = V.field && V.field.querySelector ? V.field.querySelector('.hs-person[data-id="' + CULPRIT + '"]') : null;
      if (!el || !mg.getBoundingClientRect) return;
      var a = el.getBoundingClientRect(), m = mg.getBoundingClientRect();
      V.pre = { x: a.left - m.left + a.width / 2, y: a.top - m.top + a.height / 2, html: el.innerHTML };
    };
    /* a 650 ms flourish ON TOP of the result screen (which is already there, so finish() and the result flow are not delayed):
       the culprit jumps and a spotlight iris closes on them, then it clears away */
    V.found = function () {
      var p = V.pre;
      if (!p || !S.mgkit.full() || !S.anim) return;
      var o = document.createElement('div'), c = document.createElement('div');
      o.className = 'hs-iris'; c.className = 'hs-star';
      c.innerHTML = p.html;
      c.style.left = p.x + 'px'; c.style.top = p.y + 'px';
      mg.appendChild(o); mg.appendChild(c);
      P.scope.adopt(o); P.scope.adopt(c);
      var R0 = Math.max(mg.clientWidth || 400, mg.clientHeight || 600);
      function paint(r) { o.style.background = 'radial-gradient(circle at ' + Math.round(p.x) + 'px ' + Math.round(p.y) + 'px, rgba(0,0,0,0) ' + Math.round(r) + 'px, rgba(8,4,2,.88) ' + Math.round(r + 3) + 'px)'; }
      paint(R0);
      irisJs(function (q) { paint(R0 + (46 - R0) * q); }, 380);
      foundTw(c, [{ transform: 'translate(-50%,-50%) translateY(0) scale(1)' }, { transform: 'translate(-50%,-50%) translateY(-26px) scale(1.25)', offset: 0.4 }, { transform: 'translate(-50%,-50%) translateY(0) scale(1.1)', offset: 0.7 }, { transform: 'translate(-50%,-50%) translateY(-8px) scale(1.1)' }], 650);
      foundTw(o, [{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], 650);
      P.scope.alive && S.anim.after(660, function () { o.remove(); c.remove(); }, P.scope, { bg: true, label: 'mg:hannibalSniff:found-end' });
    };
    return V;
  }

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  S.minigames = S.minigames || {};
  S.minigames.hannibalSniff = {
    play: function () {
      return new Promise(function (resolve) {
        var mg = document.getElementById('mg');
        var left = TIME, wrong = 0, done = false, clock = null, lastSniff = 0, target = null;
        mg.hidden = false;
        var P = S.mgkit.start('hannibalSniff'), V = sniffView(P, mg);

        function intro() {
          mg.innerHTML =
            '<div class="mg-card">' +
              '<div class="mg-head"><span class="mg-tag">MINI-GAME</span><h2>Hannibal Sniff</h2></div>' +
              '<p class="mg-lead">Someone keeps sending things to your table on the app. Plonka will <b>smell them out</b>.</p>' +
              '<p>Move (or tap around) the pub. The sniff meter gets hotter near the culprit. <b>Tap a person</b> to accuse them. Three guesses, <b>' + TIME + ' seconds</b>.</p>' +
              '<div class="mg-actions"><button type="button" class="big-btn" id="hs-start">*sniiiiff*</button>' +
              '<button type="button" class="link-btn" id="hs-skip">Skip (Geeza already knows)</button></div>' +
            '</div>';
          document.getElementById('hs-start').onclick = function () { S.audio.play('sniff'); game(); };
          document.getElementById('hs-skip').onclick = function () { finish('skipped'); };
        }

        function game() {
          var spots = shuffle(SPOTS.slice());
          mg.innerHTML =
            '<div class="mg-card hs-card">' +
              '<div class="hs-top"><div class="hs-meter"><i id="hs-bar"></i></div><span id="hs-heat">Cold</span><span id="hs-secs">' + TIME + 's</span></div>' +
              '<div class="hs-field" id="hs-field">' +
                SUSPECTS.map(function (p, i) {
                  return '<button type="button" class="hs-person" data-id="' + p.id + '" style="left:' + spots[i][0] + '%;top:' + spots[i][1] + '%;--d:-' + (i * 0.43).toFixed(2) + 's">' +
                    '<span class="hs-em vest">' + p.em + '</span><span class="hs-name">' + p.name + '</span></button>';
                }).join('') +
                '<div class="hs-tint" id="hs-tint"></div>' +
                '<div class="hs-nose" id="hs-nose">👃</div>' +
              '</div>' +
              '<div class="hs-msg" id="hs-msg">Guesses left: 3</div>' +
            '</div>';
          var idx = SUSPECTS.map(function (p) { return p.id; }).indexOf(CULPRIT);
          target = spots[idx];
          var field = document.getElementById('hs-field');
          V.init();
          field.addEventListener('pointermove', sniffAt);
          field.addEventListener('pointerdown', sniffAt);
          field.addEventListener('click', function (e) {
            var b = e.target.closest('.hs-person');
            if (!b || done) return;
            accuse(b);
          });
          clock = setInterval(function () {
            left--;
            var s = document.getElementById('hs-secs');
            if (s) s.textContent = left + 's';
            if (left <= 5 && left > 0) S.audio.play('tick');
            if (left <= 0) finish('wrong');
          }, 1000);
        }

        function sniffAt(e) {
          if (done) return;
          var field = document.getElementById('hs-field');
          var r = field.getBoundingClientRect();
          var x = (e.clientX - r.left) / r.width * 100, y = (e.clientY - r.top) / r.height * 100;
          var nose = document.getElementById('hs-nose');
          nose.style.left = x + '%'; nose.style.top = y + '%';
          var d = Math.sqrt(Math.pow(x - target[0], 2) + Math.pow((y - target[1]) * 0.75, 2));
          var heat = Math.max(0, Math.min(1, 1 - d / 70));
          document.getElementById('hs-bar').style.width = (heat * 100) + '%';
          V.heat(heat);
          V.trail(x, y);
          document.getElementById('hs-heat').textContent = heat > 0.85 ? 'SCORCHING' : heat > 0.65 ? 'Hot!' : heat > 0.4 ? 'Warm' : 'Cold';
          var now = Date.now();
          if (now - lastSniff > 650) { lastSniff = now; S.audio.play('sniff'); V.sniff(); }
        }

        function accuse(b) {
          var id = b.getAttribute('data-id');
          var p = SUSPECTS.filter(function (s) { return s.id === id; })[0];
          if (id === CULPRIT) { finish('found'); return; }
          wrong++;
          if (!S.state.flags.sniffWrong) S.state.flags.sniffWrong = p.name;
          b.classList.add('cleared');
          b.disabled = true;
          V.wrong(b);
          S.audio.play('buzz');
          document.getElementById('hs-msg').textContent = p.name + '? Innocent. Smells of ' + ['toast', 'wet dog', 'Lynx Africa', 'regret', 'Wotsits'][wrong % 5] + '. Guesses left: ' + (3 - wrong);
          if (wrong >= 3) finish('wrong');
        }

        function finish(result) {
          if (done) return;
          done = true;
          clearInterval(clock);
          if (result === 'found') V.foundStart();
          P.endGame();
          if (result === 'found') S.applyFx({ shock: 4 });
          var R = {
            found:   ['GOT HER.', 'Plonka\'s nose points straight at Naiara. She lowers her phone, grinning.', 'win'],
            wrong:   ['NOSE BLOCKED.', 'Plonka has accused half the pub. Geeza sighs and points at the real culprit.', 'lose'],
            skipped: ['GEEZA KNOWS.', 'Geeza doesn\'t need a nose. He knows everyone.', 'blip']
          }[result];
          S.audio.play(R[2]);
          mg.innerHTML =
            '<div class="mg-card">' +
              '<div class="mg-head"><span class="mg-tag">HANNIBAL SNIFF</span><h2>' + R[0] + '</h2></div>' +
              '<p class="mg-lead">' + R[1] + '</p>' +
              '<div class="mg-actions"><button type="button" class="big-btn" id="hs-back">Back to the table</button></div>' +
            '</div>';
          P.stamp(mg.querySelector ? mg.querySelector('.mg-head h2') : null);
          if (result === 'found') V.found();
          document.getElementById('hs-back').onclick = function () {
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
