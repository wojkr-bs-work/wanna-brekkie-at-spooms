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

  /* ---------- presentation (Phase 8): a live mini Plonka peeks over a drawn menu; nothing here touches the game's logic ---------- */
  var MENU_ART =
    '<g>' +
      '<path d="M34 134 L34 110 Q34 104 40 104 L160 104 Q166 104 166 110 L166 134 Z" fill="#fbf1d8" stroke="#7c1f2c" stroke-width="3" stroke-linejoin="round"/>' +
      '<text x="100" y="120" text-anchor="middle" font-family="Bangers, Impact, sans-serif" font-size="13" fill="#7c1f2c" letter-spacing="2">M E N U</text>' +
      '<path d="M44 127 H92 M108 127 H156" stroke="#8a6a4a" stroke-width="2.5" stroke-linecap="round"/>' +
      '<text x="150" y="132" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="800" font-size="8" fill="#c0392b">£2?!</text>' +
    '</g>';
  function menuView(P, mg) {
    var V = { rig: null, had: {}, all: false, mood: 'neutral', gaze: null, peek: null, moodH: null };
    function setMood(name) {
      var r = V.rig;
      V.mood = name;
      if (!r) return;
      r.expr(name, { ms: 160 });
      if (V.gaze) r.lookXY(V.gaze[0], V.gaze[1], { ms: 0 });          // an expression change ends a look: put the eyes back on the item
    }
    V.init = function () {
      V.peek = document.getElementById('mh-peek');
      if (!V.peek) return;
      var r = V.rig = P.rig('plonka', V.peek, { crop: [26, 22, 148, 112], spec: 'neutral' });
      if (!r) return;
      if (r.parts.propFront) r.parts.propFront.innerHTML = MENU_ART;
      r.pose({ L: [[54, 128], [34, 118], [50, 108]], R: [[146, 128], [166, 118], [150, 108]] }, { ms: 0 });
    };
    /* the eyes follow the last hovered / tapped item */
    V.look = function (btn) {
      var r = V.rig;
      if (!r || !V.peek || !btn || !btn.getBoundingClientRect) return;
      var a = btn.getBoundingClientRect(), b = V.peek.getBoundingClientRect();
      var x = Math.max(-1, Math.min(1, (a.left + a.width / 2 - (b.left + b.width / 2)) / 150));
      var y = Math.max(0.25, Math.min(1, 0.3 + (a.top + a.height / 2 - (b.top + b.height)) / 600));
      V.gaze = [x, y];
      r.lookXY(x, y, { ms: 140 });
    };
    V.quote = function (text) {
      P.talk(V.rig, text);
      if (/Hannibal/.test(text)) P.gesture('sniff', V.rig);
    };
    V.sold = function (text) {
      if (!V.rig) return;
      setMood('shocked');
      P.talk(V.rig, text);
      if (V.moodH && !V.moodH.done) V.moodH.cancel();
      V.moodH = P.after(1500, function () { setMood(V.all ? 'happy' : 'neutral'); });
    };
    V.total = function (v) { P.count(document.getElementById('mh-total'), v, money); };
    V.chips = function (have) {
      var box = document.getElementById('mh-needs'), kids = box ? box.children : [];
      NEED.forEach(function (n, i) {
        if (have[n.k] && !V.had[n.k] && kids[i]) P.pop(kids[i]);
        V.had[n.k] = !!have[n.k];
      });
      var all = NEED.every(function (n) { return have[n.k]; });
      if (all && !V.all) { P.gesture('jump', V.rig); setMood('happy'); }
      else if (!all && V.all) setMood('neutral');
      V.all = all;
    };
    V.time = function (left) {
      var t = mg.querySelector ? mg.querySelector('.mh-timer') : null;
      if (t) t.classList.toggle('low', left <= 10);
    };
    V.result = function (result) {
      var h = mg.querySelector ? mg.querySelector('.mg-head h2') : null;
      P.stamp(h);
      if (result === 'genius' && h) P.fx('particles', { kind: 'sachet', n: 16, at: h });
    };
    return V;
  }

  S.minigames = S.minigames || {};
  S.minigames.menuHunt = {
    play: function () {
      return new Promise(function (resolve) {
        var mg = document.getElementById('mg');
        var picked = {}, timer = null, quoteTimer = null, left = TIME, done = false;
        mg.hidden = false;
        var P = S.mgkit.start('menuHunt'), V = menuView(P, mg);

        function close(result, spend) {
          if (done) return;
          done = true;
          clearInterval(timer); clearInterval(quoteTimer);
          P.endGame();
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
              '<div class="mh-peek mini-rig" id="mh-peek" aria-hidden="true"></div>' +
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
            V.look(btn);
            var id = btn.getAttribute('data-id');
            var it = ITEMS.filter(function (i) { return i.id === id; })[0];
            if (it.sold) {
              S.audio.play('buzz');
              btn.classList.remove('nope'); void btn.offsetWidth; btn.classList.add('nope');
              document.getElementById('mh-quote').textContent = 'SOLD OUT?! Since 1997?! This is a cover-up, Geeza.';
              S.state.flags.sawChicken = true;
              V.sold(document.getElementById('mh-quote').textContent);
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
          items.addEventListener('pointerover', function (e) {
            var btn = e.target && e.target.closest ? e.target.closest('.mh-item') : null;
            if (btn && !done) V.look(btn);
          });
          V.init();
          refresh();
          V.quote(document.getElementById('mh-quote').textContent);
          var qi = 0;
          quoteTimer = setInterval(function () {
            var q = document.getElementById('mh-quote');
            var qt = QUOTES[qi++ % QUOTES.length];
            if (q) q.innerHTML = S.engine.fmtHTML(qt);
            if (q) V.quote(qt);
          }, 6500);
          timer = setInterval(function () {
            left--;
            var bar = document.getElementById('mh-bar'), secs = document.getElementById('mh-secs');
            if (bar) bar.style.width = (left / TIME * 100) + '%';
            if (secs) secs.textContent = left + 's';
            V.time(left);
            if (left <= 10 && left > 0) S.audio.play('tick');
            if (left <= 0) close('timeout', BEST);
          }, 1000);
        }

        function refresh() {
          var have = covered();
          document.getElementById('mh-needs').innerHTML = NEED.map(function (n) {
            return '<span class="need' + (have[n.k] ? ' got' : '') + '">' + n.ic + ' ' + n.t + (have[n.k] ? ' ✓' : '') + '</span>';
          }).join('');
          V.total(total());
          V.chips(have);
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
          V.result(result);
          document.getElementById('mh-back').onclick = function () {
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
