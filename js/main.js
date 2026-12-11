/* Boot: title screen, new game / continue, restart, the end-of-slice receipt. */
(function (S) {
  'use strict';

  var titleEl = document.getElementById('title');

  function showTitle() {
    S.engine.stop();
    titleEl.hidden = false;
    var canContinue = S.hasSave();
    titleEl.innerHTML =
      '<div class="title-bg">' + S.scenes.outside.draw(S.state) + '</div>' +
      '<div class="title-box">' +
        '<h1>Wanna Brekkie<br>at Spooms?</h1>' +
        '<p class="tag">MOPED....</p>' +
        '<p class="blurb">One Saturday. Three old mates. One glass bin.</p>' +
        '<button type="button" class="big-btn" id="t-new">Pull up a chair</button>' +
        (canContinue ? '<button type="button" class="big-btn alt" id="t-cont">Carry on</button>' : '') +
        '<div class="opts" role="group" aria-label="Comfort settings">' +
          '<span class="opt-l" id="opt-calm-l">Calm mode</span>' +
          '<span class="seg" role="radiogroup" aria-labelledby="opt-calm-l">' +
            [['auto', 'Auto'], ['reduced', 'On'], ['full', 'Off']].map(function (m) {
              var on = (S.meta.motion || 'auto') === m[0];
              return '<button type="button" class="seg-btn' + (on ? ' on' : '') + '" role="radio" aria-checked="' + on + '" data-m="' + m[0] + '">' + m[1] + '</button>';
            }).join('') +
          '</span>' +
          '<label class="opt-chk"><input type="checkbox" id="t-voices"' + (S.meta.voices ? ' checked' : '') + '> Voices</label>' +
        '</div>' +
        '<p class="small">Contains: innuendo, beans, Tom Cruise, filth. Best with sound on 🔊</p>' +
      '</div>';
    /* Calm mode: S.meta.motion 'auto' (follow the OS) | 'reduced' (On) | 'full' (Off), applied live through S.anim. Voices: S.meta.voices. */
    Array.prototype.forEach.call(titleEl.querySelectorAll('.seg-btn'), function (b) {
      b.onclick = function () {
        S.meta.motion = b.getAttribute('data-m');
        S.saveMeta();
        if (S.anim && S.anim.refreshMotion) S.anim.refreshMotion();
        Array.prototype.forEach.call(titleEl.querySelectorAll('.seg-btn'), function (o) {
          var on = o === b;
          o.classList.toggle('on', on);
          o.setAttribute('aria-checked', on ? 'true' : 'false');
        });
      };
    });
    var tv = document.getElementById('t-voices');
    if (tv) tv.onchange = function () {
      S.meta.voices = this.checked;
      S.saveMeta();
      if (S.meta.voices) { S.audio.unlock(); S.audio.voice('pike'); }
    };
    if (S.ambient) S.ambient.start(titleEl.querySelector('.title-bg'), S.scenes.outside, { name: 'outside', title: true });   // clouds, the pigeon, a flickering window
    document.getElementById('t-new').onclick = function () {
      S.audio.unlock();
      S.audio.play('ding');
      showNameScreen();
    };
    if (canContinue) {
      document.getElementById('t-cont').onclick = function () {
        S.audio.unlock();
        S.audio.play('ding');
        if (!S.load()) { S.reset(); }
        S.hud.render();
        titleEl.hidden = true;
        if (S.ambient) S.ambient.refresh();
        S.engine.resume();
      };
    }
  }

  /* Second screen: who's joining the lads today? */
  function showNameScreen() {
    var box = titleEl.querySelector('.title-box');
    var last = S.meta.name || '';
    box.innerHTML =
      '<h1 class="small-h">Pull up a chair</h1>' +
      '<p class="blurb">Three old mates. One spare seat. What do they call you?</p>' +
      '<form id="name-form" autocomplete="off">' +
        '<input id="name-input" class="name-input" type="text" maxlength="16" placeholder="Your name" aria-label="Your name" value="' + last.replace(/[&<>"]/g, '') + '">' +
        '<button type="submit" class="big-btn">That\'s me</button>' +
      '</form>' +
      '<button type="button" class="link-btn" id="name-back">Back</button>';
    var input = document.getElementById('name-input');
    input.focus();
    document.getElementById('name-back').onclick = showTitle;
    document.getElementById('name-form').onsubmit = function (e) {
      e.preventDefault();
      var name = input.value.replace(/\s+/g, ' ').trim().slice(0, 16) || 'Mystery Guest';
      S.meta.name = name;
      S.saveMeta();
      S.audio.play('ding');
      S.reset();
      S.setFlags({ name: name });
      S.hud.render();
      titleEl.hidden = true;
      if (S.ambient) S.ambient.refresh();
      S.engine.go('c0_start');
    };
  }

  /* The end: record the ending, show the final receipt and how many endings you've found. */
  S.specials.theEnd = function (node) {
    var E = S.engine;
    var end = S.ENDINGS.filter(function (e) { return e.id === node.ending; })[0];
    if (S.meta.endings.indexOf(end.id) < 0) { S.meta.endings.push(end.id); S.saveMeta(); }
    S.audio.play('win');
    var ri = 0;                                       // the receipt prints row by row (css: --i x 60 ms)
    var rows = S.STATS.map(function (st) {
      var v = S.state.stats[st.key];
      var val = st.money ? '£' + v.toFixed(2) : st.count ? v + '/' + st.max : Math.round(v) + '%';
      return '<div class="r-row" style="--i:' + (ri++) + '"><span>' + st.icon + ' ' + st.label + '</span><span class="dots"></span><b>' + val + '</b></div>';
    }).join('');
    var found = S.ENDINGS.map(function (e) {
      var got = S.meta.endings.indexOf(e.id) >= 0;
      return '<div class="r-end' + (got ? ' got' : '') + '" style="--i:' + (ri++) + '">' + (got ? e.icon + ' ' + e.name : '❓ ???') + '</div>';
    }).join('');
    E.el.speaker.hidden = true;
    E.el.dialog.className = 'narr';
    E.el.text.innerHTML = 'Ending: <b>' + end.icon + ' ' + end.name + '</b>. Here\'s your receipt.';
    E.el.cont.style.visibility = 'hidden';
    E.el.choices.innerHTML =
      '<div class="receipt">' +
        '<div class="r-head">WEATHERSPOOMS · BIRMINGHAM<br>TABLE ' + (S.state.flags.table != null ? S.state.flags.table : '?') + '</div>' +
        rows +
        '<div class="r-head r-mid">ENDINGS FOUND ' + S.meta.endings.length + '/' + S.ENDINGS.length + '</div>' +
        found +
        '<div class="r-foot">Thank you for dining with us.<br>Please do not ask about the £2 chicken.</div>' +
      '</div>' +
      '<button type="button" class="choice" id="tbc-again"><span class="k">⟲</span><span>Same time next week? (Play again)</span></button>';
    document.getElementById('tbc-again').onclick = function () { S.reset(); S.hud.render(); showTitle(); };
  };

  S.showTitle = showTitle;     // used by tests
  S.hud.init();
  S.engine.init();
  document.getElementById('btn-restart').addEventListener('click', function () {
    if (window.confirm('Start again from the very beginning?')) {
      S.reset();
      S.hud.render();
      showTitle();
    }
  });
  /* Developer shortcut for screenshots/testing: index.html#dev={"node":"c1_table","flags":{"table":42},"cast":{...},"moped":true} */
  var dev = /^#dev=(.+)$/.exec(location.hash);
  if (dev) {
    try {
      var d = JSON.parse(decodeURIComponent(dev[1]));
      S.reset();
      S.setFlags(d.flags || {});
      titleEl.hidden = true;
      if (S.ambient) S.ambient.refresh();
      if (d.still) {
        var st = document.createElement('style');
        st.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}';
        document.head.appendChild(st);
        if (S.anim) S.anim.motion = 'off';   // WAAPI + JS tweens finish instantly too, so screenshots are static
      }
      S.engine.go(d.node || 'c1_table');
      if (d.scene) S.engine.setScene(d.scene, { trans: 'cut' });
      if (d.cast) S.engine.setCast(d.cast, false);
      if (d.moped) setTimeout(function () { S.events.moped({}); }, 300);
      if (d.event) setTimeout(function () { S.events[d.event]({}); }, 300);
      return;
    } catch (e) { console.warn('Bad #dev hash', e); }
  }
  showTitle();
})(window.Spooms);
