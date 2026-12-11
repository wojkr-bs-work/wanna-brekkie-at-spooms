/* Tiny test runner: describe / it / assert. Classic script, no deps. Supports async tests.
   Results go to the page (#test-results), the console and window.__TESTS__. */
(function () {
  'use strict';

  var suites = [], current = null;

  function describe(name, fn) {
    var s = { name: name, tests: [] };
    suites.push(s);
    current = s;
    try { fn(); } catch (e) { s.tests.push({ name: '(suite setup)', fn: function () { throw e; } }); }
    current = null;
  }
  function it(name, fn) {
    if (!current) throw new Error('it() outside describe()');
    current.tests.push({ name: name, fn: fn });
  }

  /* Every test starts in a known environment: full motion (not the OS reduced-motion setting) and a visible tab
     (not a background test pane). Restored afterwards. */
  function envSetup() {
    var A = window.Spooms && window.Spooms.anim;
    if (!A) return;
    A.motion = 'full';
    if (A.debug && A.debug.forceVisible) A.debug.forceVisible(true);
  }
  function envRestore() {
    var A = window.Spooms && window.Spooms.anim;
    if (!A) return;
    A.motion = null;
    if (A.debug && A.debug.forceVisible) A.debug.forceVisible(false);
  }

  function fmt(v) { try { return JSON.stringify(v); } catch (e) { return String(v); } }
  function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
  assert.equal = function (a, b, msg) {
    if (a !== b) throw new Error((msg ? msg + ': ' : '') + 'expected ' + fmt(b) + ' but got ' + fmt(a));
  };
  assert.deepEqual = function (a, b, msg) {
    var x = fmt(a), y = fmt(b);
    if (x !== y) throw new Error((msg ? msg + ': ' : '') + 'expected ' + y + ' but got ' + x);
  };
  assert.throws = function (fn, msg) {
    var threw = false;
    try { fn(); } catch (e) { threw = true; }
    if (!threw) throw new Error(msg || 'expected a throw');
  };

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  async function run() {
    var out = document.getElementById('test-results');
    if (!out) { out = el('div'); out.id = 'test-results'; document.body.appendChild(out); }
    var summary = el('h2', 'summary', 'Running...');
    out.appendChild(summary);
    var passed = 0, failed = 0, failures = [];
    for (var i = 0; i < suites.length; i++) {
      var s = suites[i];
      var box = el('div', 'suite');
      box.appendChild(el('h3', null, s.name));
      out.appendChild(box);
      for (var j = 0; j < s.tests.length; j++) {
        var t = s.tests[j], row;
        try {
          envSetup();
          await t.fn();
          passed++;
          row = el('div', 'pass', 'PASS ' + t.name);
        } catch (e) {
          failed++;
          var msg = (e && e.message) || String(e);
          failures.push({ suite: s.name, test: t.name, message: msg });
          row = el('div', 'fail', 'FAIL ' + t.name + ' :: ' + msg);
          console.error('FAIL', s.name, '>', t.name, msg);
        }
        envRestore();
        box.appendChild(row);
      }
    }
    summary.textContent = (failed ? 'FAILED: ' : 'ALL PASSED: ') + passed + ' passed, ' + failed + ' failed';
    summary.className = 'summary ' + (failed ? 'fail' : 'pass');
    console.log('[tests] ' + passed + ' passed, ' + failed + ' failed');
    window.__TESTS__ = { passed: passed, failed: failed, done: true, failures: failures };
    return window.__TESTS__;
  }

  window.T = { describe: describe, it: it, assert: assert, equal: assert.equal, deepEqual: assert.deepEqual, throws: assert.throws, run: run };
})();
