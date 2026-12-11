/* Runs the browser test suite headlessly in Node with a tiny stub DOM (no Web Animations API, so the
   no-WAAPI fallback paths are what get exercised). The script order is read from tests/index.html itself.
   Usage: node tests/tools/run-node.js          (exit 1 on any failure)
   This is a convenience check; the real suite is tests/index.html in a browser. */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var ROOT = path.resolve(__dirname, '..', '..');

/* ---------- stub DOM ---------- */
function Cls(owner) { this.set = {}; this.owner = owner; }
Cls.prototype = {
  add: function () { for (var i = 0; i < arguments.length; i++) this.set[arguments[i]] = 1; },
  remove: function () { for (var i = 0; i < arguments.length; i++) delete this.set[arguments[i]]; },
  contains: function (c) { return !!this.set[c]; },
  toggle: function (c, force) { var on = force === undefined ? !this.set[c] : !!force; if (on) this.set[c] = 1; else delete this.set[c]; return on; }
};
function El(tag) {
  this.tagName = String(tag).toUpperCase(); this.children = []; this.parentNode = null; this.style = {};
  this.classList = new Cls(this); this.attrs = {}; this.listeners = {}; this._text = ''; this.hidden = false; this.offsetWidth = 0; this.scrollTop = 0; this.scrollHeight = 0;
}
El.prototype = {
  get className() { return Object.keys(this.classList.set).join(' '); },
  set className(v) { this.classList.set = {}; String(v).split(/\s+/).forEach(function (c) { if (c) this.classList.set[c] = 1; }, this); },
  get firstChild() { return this.children[0] || null; },
  get textContent() { return this.children.length ? this.children.map(function (c) { return c.textContent; }).join('') : this._text; },
  set textContent(v) { this.children = []; this._text = String(v); },
  get innerHTML() { return this._html || ''; },
  set innerHTML(v) { this.children = []; this._text = ''; this._html = String(v); if (v) { var c = new El('svg'); c.parentNode = this; this.children.push(c); } },
  get id() { return this.attrs.id || ''; }, set id(v) { this.attrs.id = v; },
  appendChild: function (c) { if (c.parentNode) c.remove(); c.parentNode = this; this.children.push(c); return c; },
  insertBefore: function (c, ref) { if (c.parentNode) c.remove(); c.parentNode = this; var i = ref ? this.children.indexOf(ref) : -1; if (i < 0) this.children.push(c); else this.children.splice(i, 0, c); return c; },
  removeChild: function (c) { var i = this.children.indexOf(c); if (i >= 0) { this.children.splice(i, 1); c.parentNode = null; } return c; },
  remove: function () { if (this.parentNode) this.parentNode.removeChild(this); },
  setAttribute: function (k, v) { this.attrs[k] = v; },
  getAttribute: function (k) { return this.attrs[k] == null ? null : this.attrs[k]; },
  addEventListener: function (t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); },
  click: function () { (this.listeners.click || []).slice().forEach(function (f) { f({}); }); if (this.onclick) this.onclick({}); },
  focus: function () {}, getBoundingClientRect: function () { return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }; },
  matches: function (sel) {
    var m, ok = true;
    sel = sel.replace(/\[([\w-]+)="([^"]*)"\]/g, function (x, k, v) { if (this.attrs[k] !== v) ok = false; return ''; }.bind(this));
    if (!ok) return false;
    if ((m = /^([a-z0-9]+)/i.exec(sel))) { if (this.tagName !== m[1].toUpperCase()) return false; sel = sel.slice(m[1].length); }
    var re = /([.#])([\w-]+)/g;
    while ((m = re.exec(sel))) { if (m[1] === '.' ? !this.classList.contains(m[2]) : this.attrs.id !== m[2]) return false; }
    return true;
  },
  querySelector: function (sel) { return this.querySelectorAll(sel)[0] || null; },
  querySelectorAll: function (sel) {
    var out = [];
    (function walk(n) { n.children.forEach(function (c) { if (c.matches(sel)) out.push(c); walk(c); }); })(this);
    return out;
  }
};

function buildDom() {
  var byId = {}, body = new El('body'), html = new El('html');
  function mk(tag, id, parent, cls) {
    var e = new El(tag); if (id) { e.id = id; byId[id] = e; } if (cls) e.className = cls; (parent || body).appendChild(e); return e;
  }
  var stage = mk('main', 'stage');
  var camera = mk('div', 'camera', stage), shake = mk('div', 'shake', camera);
  mk('div', 'scene', shake); mk('div', 'fx-back', shake);
  var cast = mk('div', 'cast', shake);
  ['geeza', 'pike', 'plonka'].forEach(function (n) { var s = mk('div', null, cast, 'slot'); s.attrs['data-c'] = n; });
  var tf = mk('div', 'table-front', shake); mk('div', null, tf, 'tf-items');
  ['bin', 'fx'].forEach(function (id) { mk('div', id, shake); });
  ['grade', 'transition', 'card'].forEach(function (id) { mk('div', id, stage); });
  var panel = mk('section', 'panel');
  var dlg = mk('div', 'dialog', panel);
  ['speaker', 'text', 'cont'].forEach(function (id) { mk('div', id, dlg); });
  mk('div', 'choices', panel); mk('div', 'hud'); mk('div', 'mg').hidden = true; mk('div', 'title').hidden = true;
  var doc = {
    body: body, head: new El('head'), documentElement: html, hidden: false, listeners: {},
    getElementById: function (id) { return byId[id] || (byId[id] = mk('div', id, new El('div'))); },
    createElement: function (t) { return new El(t); },
    querySelector: function (s) { return body.querySelector(s); },
    querySelectorAll: function (s) { return body.querySelectorAll(s); },
    addEventListener: function (t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); },
    getAnimations: undefined
  };
  return doc;
}

/* ---------- load ---------- */
var doc = buildDom();
var logs = [];
var sandbox = {
  document: doc, location: { hash: '' }, performance: { now: function () { return Date.now(); } },
  setTimeout: setTimeout, clearTimeout: clearTimeout, setInterval: setInterval, clearInterval: clearInterval,
  console: console, Date: Date, matchMedia: function () { return { matches: false, addEventListener: function () {} }; }
};
sandbox.window = sandbox;
vm.createContext(sandbox);

var page = fs.readFileSync(path.join(ROOT, 'tests', 'index.html'), 'utf8');
var re = /<script src="([^"]+)"><\/script>/g, m, files = [];
while ((m = re.exec(page))) files.push(m[1]);
files.forEach(function (rel) {
  var file = path.resolve(ROOT, 'tests', rel);
  vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: path.relative(ROOT, file) });
});

var done = vm.runInContext('window.T.run()', sandbox);
Promise.resolve(done).then(function (r) {
  var res = sandbox.__TESTS__ || r;
  (res.failures || []).forEach(function (f) { console.error('FAIL [' + f.suite + '] ' + f.test + ' :: ' + f.message); });
  console.log('node run: ' + res.passed + ' passed, ' + res.failed + ' failed');
  process.exit(res.failed ? 1 : 0);
});
