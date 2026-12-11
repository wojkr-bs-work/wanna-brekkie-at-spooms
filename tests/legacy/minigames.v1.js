/* LEGACY COPY of js/minigames/*.js (pre-Phase 8, logic and DOM ids identical), test-only. Registers as S.minigamesV1. Do not edit. */

/* Mini-game: MENU HUNT. Help Plonka find the cheapest way to a burger, chips, mayo and hot chocolate.
   Result: 'genius' | 'decent' | 'robbed' | 'busted' | 'timeout' | 'skipped'. Adds the spend to the Bill. */
window.Spooms = window.Spooms || {};
(function (S) {
  'use strict';

  var TIME = 40;
  var BEST = 11.69; // burger meal 9.20 + Monster 2.49 + free caddy mayo
  var NEED = [
    { k: 'burger', ic: '🍔', t: 'Burger' },
    { k: 'chips', ic: '🍟', t: 'Chips' },
    { k: 'mayo', ic: '🥫', t: 'Mayo' },
    { k: 'hotchoc', ic: '☕', t: 'Hot choc' },
    { k: 'monster', ic: '⚡', t: 'Monster' }
  ];
  var ITEMS = [
    { id: 'burger', name: 'Classic Beef Burger', price: 8.49, gives: ['burger'], small: 'Bun, beef, lettuce, quiet regret.' },
    { id: 'kids', name: "Kids' Burger", price: 3.49, gives: ['burger'], small: 'Under 12s only. Staff WILL check.', decoy: true },
    { id: 'chicken', name: 'Buttermilk Chicken Breast', price: 2.00, gives: [], small: '*Tuesdays, 1997 only. While stocks last. Stocks did not last.', sold: true },
    { id: 'chips', name: 'Chips', price: 2.99, gives: ['chips'], small: "It's chips. What did you expect, a TED talk?" },
    { id: 'chipsmayo', name: 'Chips & Mayo Combo', price: 3.39, gives: ['chips', 'mayo'], small: 'Chips plus a ramekin of mayo, for people who hate money.' },
    { id: 'meal', name: 'Classic Burger Meal', price: 9.20, gives: ['burger', 'chips', 'hotchoc'], small: 'Burger, chips + soft drink, tea, coffee OR hot chocolate. (Not Monster. He asked. Twice.)' },
    { id: 'mayo', name: 'Side of Mayo (ramekin)', price: 0.60, gives: ['mayo'], small: '60p for a thimble of mayo. Bold.' },
    { id: 'hotchoc', name: 'Hot Chocolate', price: 1.99, gives: ['hotchoc'], small: 'Free refills. Pike will want the sachet.' },
    { id: 'hotchocdx', name: 'Hot Chocolate Deluxe', price: 2.79, gives: ['hotchoc'], small: 'Cream & marshmallows. 80p of fluff.' },
    { id: 'muffin', name: 'Breakfast Muffin Deal', price: 3.49, gives: ['hotchoc'], small: 'Muffin + hot drink. “I always go for British muffin!”' },
    { id: 'monster', name: 'Monster Energy + glass of ice', price: 2.49, gives: ['monster'], small: 'Non-negotiable. He has ordered one every visit since 2016.' },
    { id: 'monster4', name: 'Monster 4-pack (to take home)', price: 6.50, gives: ['monster'], small: 'For the e-bike ride home. And the e-bike ride to the next pub.' },
    { id: 'caddy', name: 'Mayo sachets from the condiment caddy', price: 0, gives: ['mayo'], small: 'Take a handful. Nobody is counting. Nobody has EVER counted.' }
  ];
  var QUOTES = [
    'Ooh. Small print. I love small print.',
    'Hey, so... if you HAD to eat the menu itself...',
    'Is a ramekin a kind of sheep?',
    'Never pay for a condiment. My father taught me that. Then he left.',
    'The £2 chicken is in here somewhere. I can SMELL it.',
    '*sniffs the menu like Hannibal Lecter*',
    'Geeza, stop looking at me like that.',
    'Tom Cruise would have found it by now.'
  ];

  function money(v) { return '£' + v.toFixed(2); }

  S.minigamesV1 = S.minigamesV1 || {};
  S.minigamesV1.menuHunt = {
    play: function () {
      return new Promise(function (resolve) {
        var mg = document.getElementById('mg');
        var picked = {}, timer = null, quoteTimer = null, left = TIME, done = false;
        mg.hidden = false;

        function close(result, spend) {
          if (done) return;
          done = true;
          clearInterval(timer); clearInterval(quoteTimer);
          S.applyFx({ bill: spend });
          S.state.flags.menuTotal = spend;
          showResult(result, spend);
        }

        function intro() {
          mg.innerHTML =
            '<div class="mg-card menu-card">' +
              '<div class="mg-head"><span class="mg-tag">MINI-GAME</span><h2>Menu Hunt</h2></div>' +
              '<p class="mg-lead">Plonka wants <b>🍔 burger</b>, <b>🍟 chips</b>, <b>🥫 mayo</b>, <b>☕ hot chocolate</b> and, always, a <b>⚡ Monster</b>. At 9:20am.</p>' +
              '<p>Find the <b>cheapest</b> combo. Mind the small print. <b>' + TIME + ' seconds.</b></p>' +
              '<div class="mg-actions"><button type="button" class="big-btn" id="mh-start">Start the hunt</button>' +
              '<button type="button" class="link-btn" id="mh-skip">Skip (let Geeza order)</button></div>' +
            '</div>';
          document.getElementById('mh-start').onclick = function () { S.audio.play('ding'); game(); };
          document.getElementById('mh-skip').onclick = function () { close('skipped', BEST); };
        }

        function covered() {
          var have = {};
          Object.keys(picked).forEach(function (id) {
            ITEMS.filter(function (i) { return i.id === id; })[0].gives.forEach(function (g) { have[g] = true; });
          });
          return have;
        }
        function total() {
          return Object.keys(picked).reduce(function (sum, id) {
            return sum + ITEMS.filter(function (i) { return i.id === id; })[0].price;
          }, 0);
        }

        function game() {
          mg.innerHTML =
            '<div class="mg-card menu-card">' +
              '<div class="mh-top">' +
                '<div class="mh-needs" id="mh-needs"></div>' +
                '<div class="mh-timer"><i id="mh-bar"></i><span id="mh-secs">' + TIME + 's</span></div>' +
              '</div>' +
              '<div class="mh-quote"><b>Plonka:</b> <span id="mh-quote">Shh. Nobody speak. I\'m going in.</span></div>' +
              '<div class="mh-items" id="mh-items">' +
                ITEMS.map(function (it) {
                  return '<button type="button" class="mh-item' + (it.sold ? ' sold' : '') + '" data-id="' + it.id + '">' +
                    '<span class="mh-name">' + it.name + '</span><span class="mh-price">' + (it.price === 0 ? 'FREE' : money(it.price)) + '</span>' +
                    '<span class="mh-small">' + it.small + '</span></button>';
                }).join('') +
              '</div>' +
              '<div class="mh-foot"><div>Total: <b id="mh-total">£0.00</b></div>' +
                '<button type="button" class="big-btn" id="mh-order" disabled>Order it!</button></div>' +
            '</div>';
          var items = document.getElementById('mh-items');
          items.addEventListener('click', function (e) {
            var btn = e.target.closest('.mh-item');
            if (!btn || done) return;
            var id = btn.getAttribute('data-id');
            var it = ITEMS.filter(function (i) { return i.id === id; })[0];
            if (it.sold) {
              S.audio.play('buzz');
              btn.classList.remove('nope'); void btn.offsetWidth; btn.classList.add('nope');
              document.getElementById('mh-quote').textContent = 'SOLD OUT?! Since 1997?! This is a cover-up, Geeza.';
              S.state.flags.sawChicken = true;
              return;
            }
            if (picked[id]) delete picked[id]; else picked[id] = true;
            btn.classList.toggle('on', !!picked[id]);
            S.audio.play('blip');
            refresh();
          });
          document.getElementById('mh-order').onclick = function () {
            var t = Math.round(total() * 100) / 100;
            var result = picked.kids ? 'busted' : t <= BEST + 0.001 ? 'genius' : t <= 14 ? 'decent' : 'robbed';
            close(result, result === 'busted' ? BEST : t);
          };
          refresh();
          var qi = 0;
          quoteTimer = setInterval(function () {
            var q = document.getElementById('mh-quote');
            if (q) q.innerHTML = S.engine.fmtHTML(QUOTES[qi++ % QUOTES.length]);
          }, 6500);
          timer = setInterval(function () {
            left--;
            var bar = document.getElementById('mh-bar'), secs = document.getElementById('mh-secs');
            if (bar) bar.style.width = (left / TIME * 100) + '%';
            if (secs) secs.textContent = left + 's';
            if (left <= 10 && left > 0) S.audio.play('tick');
            if (left <= 0) close('timeout', BEST);
          }, 1000);
        }

        function refresh() {
          var have = covered();
          document.getElementById('mh-needs').innerHTML = NEED.map(function (n) {
            return '<span class="need' + (have[n.k] ? ' got' : '') + '">' + n.ic + ' ' + n.t + (have[n.k] ? ' ✓' : '') + '</span>';
          }).join('');
          document.getElementById('mh-total').textContent = money(total());
          document.getElementById('mh-order').disabled = !NEED.every(function (n) { return have[n.k]; });
        }

        function showResult(result, spend) {
          var R = {
            genius:  ['LOOPHOLE LEGEND!', 'The cheapest possible order: ' + money(spend) + '. Plonka has a single tear behind the orange glasses.', 'win'],
            decent:  ['NOT BAD.', money(spend) + '. You overpaid by ' + money(spend - BEST) + '. It\'s going in the book.', 'ding'],
            robbed:  ['ROBBED.', money(spend) + ' for a burger and a Monster at 9:20am. The cheapest was ' + money(BEST) + '. Geeza needs a little lie down.', 'lose'],
            busted:  ['BUSTED.', "The kids' burger. He's thirty-odd with a beard and a walking stick. Geeza orders the meal instead (" + money(BEST) + ').', 'lose'],
            timeout: ["TIME'S UP.", 'Plonka is still reading. Geeza snatches the menu and orders for him (' + money(BEST) + ').', 'lose'],
            skipped: ['GEEZA STEPS IN.', 'Geeza orders in four seconds flat (' + money(BEST) + '). Plonka is devastated.', 'blip']
          }[result];
          S.audio.play(R[2]);
          mg.innerHTML =
            '<div class="mg-card menu-card result-' + result + '">' +
              '<div class="mg-head"><span class="mg-tag">MENU HUNT</span><h2>' + R[0] + '</h2></div>' +
              '<p class="mg-lead">' + R[1] + '</p>' +
              '<div class="mg-actions"><button type="button" class="big-btn" id="mh-back">Back to the table</button></div>' +
            '</div>';
          document.getElementById('mh-back').onclick = function () {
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

  function face(expr) {
    return S.chars.draw('pike', expr).replace('viewBox="0 0 200 400"', 'viewBox="58 76 84 84"');
  }

  S.minigamesV1 = S.minigamesV1 || {};
  S.minigamesV1.rantStopper = {
    play: function () {
      return new Promise(function (resolve) {
        var mg = document.getElementById('mg');
        var bar = 30, left = DURATION, hot = -1, hotUntil = 0, nextHot = 0, done = false;
        var loop = null, clock = null, rantTimer = null, lastExpr = '';
        mg.hidden = false;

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
                '<div class="rs-face" id="rs-face">' + face('nervous') + '</div>' +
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
            } else {
              bar = Math.min(100, bar + 8);
              S.audio.play('buzz');
              reply.className = 'rs-reply bad';
              reply.textContent = 'Pike: AND ANOTHER THING—';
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
            if (el) el.textContent = RANTS[ri++ % RANTS.length];
          }, 2300);
          document.getElementById('rs-rant-t').textContent = RANTS[ri++];
        }

        function render() {
          var b = document.getElementById('rs-bar');
          if (!b) return;
          b.style.width = bar + '%';
          b.parentNode.classList.toggle('danger', bar >= 75);
          var expr = bar < 40 ? 'nervous' : 'rant';
          if (expr !== lastExpr) { document.getElementById('rs-face').innerHTML = face(expr); lastExpr = expr; }
          document.getElementById('rs-face').classList.toggle('shake', bar >= 75);
          mg.querySelectorAll('.rs-topic').forEach(function (btn, i) { btn.classList.toggle('hot', i === hot); });
        }

        function finish(result) {
          if (done) return;
          done = true;
          clearInterval(loop); clearInterval(clock); clearInterval(rantTimer);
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
          document.getElementById('rs-back').onclick = function () {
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

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  S.minigamesV1 = S.minigamesV1 || {};
  S.minigamesV1.hannibalSniff = {
    play: function () {
      return new Promise(function (resolve) {
        var mg = document.getElementById('mg');
        var left = TIME, wrong = 0, done = false, clock = null, lastSniff = 0, target = null;
        mg.hidden = false;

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
                  return '<button type="button" class="hs-person" data-id="' + p.id + '" style="left:' + spots[i][0] + '%;top:' + spots[i][1] + '%">' +
                    '<span class="hs-em">' + p.em + '</span><span class="hs-name">' + p.name + '</span></button>';
                }).join('') +
                '<div class="hs-nose" id="hs-nose">👃</div>' +
              '</div>' +
              '<div class="hs-msg" id="hs-msg">Guesses left: 3</div>' +
            '</div>';
          var idx = SUSPECTS.map(function (p) { return p.id; }).indexOf(CULPRIT);
          target = spots[idx];
          var field = document.getElementById('hs-field');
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
          document.getElementById('hs-heat').textContent = heat > 0.85 ? 'SCORCHING' : heat > 0.65 ? 'Hot!' : heat > 0.4 ? 'Warm' : 'Cold';
          var now = Date.now();
          if (now - lastSniff > 650) { lastSniff = now; S.audio.play('sniff'); }
        }

        function accuse(b) {
          var id = b.getAttribute('data-id');
          var p = SUSPECTS.filter(function (s) { return s.id === id; })[0];
          if (id === CULPRIT) { finish('found'); return; }
          wrong++;
          if (!S.state.flags.sniffWrong) S.state.flags.sniffWrong = p.name;
          b.classList.add('cleared');
          b.disabled = true;
          S.audio.play('buzz');
          document.getElementById('hs-msg').textContent = p.name + '? Innocent. Smells of ' + ['toast', 'wet dog', 'Lynx Africa', 'regret', 'Wotsits'][wrong % 5] + '. Guesses left: ' + (3 - wrong);
          if (wrong >= 3) finish('wrong');
        }

        function finish(result) {
          if (done) return;
          done = true;
          clearInterval(clock);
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
          document.getElementById('hs-back').onclick = function () {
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

  S.minigamesV1 = S.minigamesV1 || {};
  S.minigamesV1.dontSpill = {
    play: function () {
      return new Promise(function (resolve) {
        var mg = document.getElementById('mg');
        var cups = 3, a = 0, v = 0, input = 0, t = 0, done = false, loop = null, fired = {};
        mg.hidden = false;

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
            }
          });
          if (Math.abs(a) > LIMIT) {
            cups--;
            a = 0; v = 0;
            S.audio.play('thud');
            document.getElementById('ds-msg').textContent = 'SPLASH! The carpet drinks it. The carpet is thrilled.';
            renderCups();
            if (cups <= 0) { finish('none'); return; }
          }
          document.getElementById('ds-cups').style.transform = 'rotate(' + a + 'deg)';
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
          document.getElementById('ds-back').onclick = function () {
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
