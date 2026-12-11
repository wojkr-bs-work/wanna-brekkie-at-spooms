/* Mini-game: RANT STOPPER. Pike's rant meter fills; you're Geeza. Tap the lit-up distraction in time.
   Survive 30 seconds. Result: 'calm' | 'unleashed' | 'skipped'. */
window.Spooms = window.Spooms || {};
(function (S) {
  'use strict';

  var DURATION = 20;
  var TOPICS = [
    { t: '“Pike. Muffin?”',          reply: '...oh. Yes. British muffin. HA HA.' },
    { t: '“Is that a new turtleneck?”', reply: '...you noticed? Is merino. Rant is over.' },
    { t: '“Look! A dog!”',           reply: 'Where?! ...oh, he is lovely. Sorry. Rant over.' },
    { t: '“Free refill?”',           reply: 'Bottomless coffee! Yes! ...what was I saying?' }
  ];
  var RANTS = [
    'New requirement on Saturday! They want it QUICKER! Quicker than QUICK!',
    'Three onions for one pound! Now TWO! Where is my third onion?!',
    'Self-checkout! “Unexpected item in bagging area!” I KNOW what is in my bagging area!',
    'Meal deal is now four pound! Is not a deal! Is just a MEAL!',
    'Parking is six pound! For a SQUARE! I am renting a SQUARE!',
    'The printer at work! “Paper jam!” There is NO JAM! I CHECKED!',
    'Energy bill! I turn off everything! I sit in dark like a potato!',
    'Meeting that could be email! Then email about the meeting!',
    'Reply all! WHO is pressing reply all?!'
  ];

  /* ---------- presentation (Phase 8): the face is a live mini Pike rig cropped to the head; nothing here touches the game's logic ---------- */
  function rantView(P, mg) {
    var V = { rig: null, want: 'nervous', hold: null, lit: -1, red: -1, sweat: -1, nextSteam: 0, face: null };
    var K = S.rig && S.rig.kit;
    V.init = function () {
      V.face = document.getElementById('rs-face');
      if (V.face) V.rig = P.rig('pike', V.face, { crop: [58, 76, 84, 84], spec: 'nervous' });
    };
    /* the mouth flaps for the whole rant (the talk envelope, re-triggered with every new rant) */
    V.say = function (text) { P.talk(V.rig, text, 17); };
    /* nervous <-> rant: a morph, never a re-render */
    V.expr = function (e) {
      V.want = e;
      if (V.rig && !(V.hold && !V.hold.done)) V.rig.expr(e, { ms: 220 });
    };
    /* The two ears, in #mg pixels: the rig's ear anchors (rig coordinates) mapped through the face crop, nudged inward so the puffs
       start inside the round face. Falls back to the face's mid-left / mid-right when the rig is not there. */
    V.ears = function () {
      var f = V.face.getBoundingClientRect(), m = mg.getBoundingClientRect(), W = V.face.clientWidth || f.width, H = V.face.clientHeight || f.height;
      var bx = f.left - m.left + (V.face.clientLeft || 0), by = f.top - m.top + (V.face.clientTop || 0), CROP = [58, 76, 84, 84], out = [];
      ['earL', 'earR'].forEach(function (nm, i) {
        var a = S.rig && S.rig.anchorRig ? S.rig.anchorRig('pike', nm) : null, inset = (i ? -1 : 1) * W * 0.1;
        out.push(a ? { sx: bx + (a[0] - CROP[0]) / CROP[2] * W + inset, sy: by + (a[1] - CROP[1]) / CROP[3] * H }
                   : { sx: bx + (i ? W * 0.88 : W * 0.12), sy: by + H * 0.5 });
      });
      return out;
    };
    V.meter = function (bar) {
      var r = V.rig;
      if (!r || !K) return;
      var red = Math.round(Math.max(0, Math.min(1, (bar - 30) / 60)) * 10) / 10, sweat = bar >= 60 ? 1 : 0;
      if (red !== V.red || sweat !== V.sweat) { V.red = red; V.sweat = sweat; K.exSet(r, 'mg', { red: red, sweat: sweat }); }
      if (bar >= 85 && V.face && mg.getBoundingClientRect) {                       // steam puffs out of the ears
        var now = S.anim.clock.now();
        if (now >= V.nextSteam) {
          V.nextSteam = now + 1100;
          V.ears().forEach(function (e) { P.fx('steam', { scope: P.game, at: e, n: 2, color: '#aebccb', rise: 0.5 }); });
        }
      }
    };
    V.hot = function (hot) {
      if (hot === V.lit) return;
      V.lit = hot;
      if (hot >= 0 && mg.querySelectorAll) P.popIn(mg.querySelectorAll('.rs-topic')[hot], 1.04);
    };
    /* a correct tap: a delighted blink-and-smile (closed eyes, big smile), then back to the meter's face */
    V.right = function () {
      if (!V.rig) return;
      if (V.hold && !V.hold.done) V.hold.cancel();
      V.rig.expr('bliss', { ms: 120 });
      V.hold = P.after(750, function () { V.rig.expr(V.want, { ms: 200 }); });
    };
    V.wrong = function () { P.gesture('flinch', V.rig); };
    V.result = function () {
      var h = mg.querySelector ? mg.querySelector('.mg-head h2') : null;
      P.stamp(h);
    };
    return V;
  }

  S.minigames = S.minigames || {};
  S.minigames.rantStopper = {
    play: function () {
      return new Promise(function (resolve) {
        var mg = document.getElementById('mg');
        var bar = 30, left = DURATION, hot = -1, hotUntil = 0, nextHot = 0, done = false;
        var loop = null, clock = null, rantTimer = null, lastExpr = '';
        mg.hidden = false;
        var P = S.mgkit.start('rantStopper'), V = rantView(P, mg);

        function intro() {
          mg.innerHTML =
            '<div class="mg-card">' +
              '<div class="mg-head"><span class="mg-tag">MINI-GAME</span><h2>Rant Stopper</h2></div>' +
              '<p class="mg-lead">You\'re <b>Geeza</b>. Pike\'s rant is building. When a distraction <b>lights up</b>, tap it.</p>' +
              '<p>Wrong one and he gets worse. Survive <b>' + DURATION + ' seconds</b> before the meter hits red.</p>' +
              '<div class="mg-actions"><button type="button" class="big-btn" id="rs-start">Calm him down</button>' +
              '<button type="button" class="link-btn" id="rs-skip">Skip (just say “Muffin?”)</button></div>' +
            '</div>';
          document.getElementById('rs-start').onclick = function () { S.audio.play('ding'); game(); };
          document.getElementById('rs-skip').onclick = function () { finish('skipped'); };
        }

        function game() {
          mg.innerHTML =
            '<div class="mg-card rs-card">' +
              '<div class="rs-top">' +
                '<div class="rs-face mini-rig" id="rs-face"></div>' +
                '<div class="rs-meter-wrap">' +
                  '<div class="rs-label"><span>🤯 Rant-o-Meter</span><span id="rs-secs">' + DURATION + 's</span></div>' +
                  '<div class="rs-meter"><i id="rs-bar"></i></div>' +
                '</div>' +
              '</div>' +
              '<div class="rs-rant" id="rs-rant"><b>Pike:</b> <span id="rs-rant-t">You know what else?</span></div>' +
              '<div class="rs-reply" id="rs-reply">&nbsp;</div>' +
              '<div class="rs-topics">' +
                TOPICS.map(function (tp, i) { return '<button type="button" class="rs-topic" data-i="' + i + '">' + tp.t + '</button>'; }).join('') +
              '</div>' +
            '</div>';
          V.init();
          mg.querySelector('.rs-topics').addEventListener('click', function (e) {
            var b = e.target.closest('.rs-topic');
            if (!b || done) return;
            var i = +b.getAttribute('data-i');
            var reply = document.getElementById('rs-reply');
            if (i === hot) {
              bar = Math.max(0, bar - 26);
              hot = -1;
              S.audio.play('ding');
              reply.className = 'rs-reply good';
              reply.textContent = 'Pike: ' + TOPICS[i].reply;
              V.right();
            } else {
              bar = Math.min(100, bar + 8);
              S.audio.play('buzz');
              reply.className = 'rs-reply bad';
              reply.textContent = 'Pike: AND ANOTHER THING—';
              V.wrong();
            }
            render();
          });

          var t0 = Date.now(), ri = 0;
          loop = setInterval(function () {
            var now = Date.now(), elapsed = (now - t0) / 1000;
            bar += (3.4 + elapsed / DURATION * 4.2) * 0.1;
            if (hot >= 0 && now > hotUntil) hot = -1;
            if (hot < 0 && now > nextHot) {
              var n; do { n = Math.floor(Math.random() * TOPICS.length); } while (n === hot);
              hot = n;
              hotUntil = now + 1300 - Math.min(450, elapsed * 15);
              nextHot = hotUntil + 350 + Math.random() * 500;
            }
            if (bar >= 100) { bar = 100; render(); finish('unleashed'); return; }
            render();
          }, 100);
          clock = setInterval(function () {
            left--;
            var secs = document.getElementById('rs-secs');
            if (secs) secs.textContent = left + 's';
            if (left <= 5 && left > 0) S.audio.play('tick');
            if (left <= 0) finish('calm');
          }, 1000);
          rantTimer = setInterval(function () {
            var el = document.getElementById('rs-rant-t');
            if (el) { el.textContent = RANTS[ri++ % RANTS.length]; V.say(el.textContent); }
          }, 2300);
          document.getElementById('rs-rant-t').textContent = RANTS[ri++];
          V.say(RANTS[ri - 1]);
        }

        function render() {
          var b = document.getElementById('rs-bar');
          if (!b) return;
          b.style.width = bar + '%';
          b.parentNode.classList.toggle('danger', bar >= 75);
          var expr = bar < 40 ? 'nervous' : 'rant';
          if (expr !== lastExpr) { V.expr(expr); lastExpr = expr; }
          document.getElementById('rs-face').classList.toggle('shake', bar >= 75);
          mg.querySelectorAll('.rs-topic').forEach(function (btn, i) { btn.classList.toggle('hot', i === hot); });
          V.hot(hot);
          V.meter(bar);
        }

        function finish(result) {
          if (done) return;
          done = true;
          clearInterval(loop); clearInterval(clock); clearInterval(rantTimer);
          P.endGame();
          if (result === 'calm') S.applyFx({ rant: -15 });
          if (result === 'unleashed') S.applyFx({ rant: 20 });
          var R = {
            calm:      ['RANT IS OVER.', 'Thirty seconds without a meltdown. Geeza nods. That\'s basically a medal.', 'win'],
            unleashed: ['RANT UNLEASHED.', 'The meter hit red. Pike is now ranting about self-checkouts to the whole pub.', 'lose'],
            skipped:   ['“MUFFIN?”', 'Geeza says the magic word. Pike forgets everything. Works every time.', 'blip']
          }[result];
          S.audio.play(R[2]);
          mg.innerHTML =
            '<div class="mg-card">' +
              '<div class="mg-head"><span class="mg-tag">RANT STOPPER</span><h2>' + R[0] + '</h2></div>' +
              '<p class="mg-lead">' + R[1] + '</p>' +
              '<div class="mg-actions"><button type="button" class="big-btn" id="rs-back">Back to the table</button></div>' +
            '</div>';
          V.result();
          document.getElementById('rs-back').onclick = function () {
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
