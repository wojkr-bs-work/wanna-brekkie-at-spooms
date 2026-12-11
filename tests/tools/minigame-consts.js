/* Textually extracts the mini-game constants from js/minigames/*.js (they live inside closures).
   Usage: node tests/tools/minigame-consts.js   (writes tests/golden/minigames.golden.json) */
'use strict';
var fs = require('fs'), path = require('path');
var ROOT = path.resolve(__dirname, '..', '..');
var WANT = {
  'menuHunt.js': ['TIME', 'BEST', 'NEED', 'ITEMS'],
  'rantStopper.js': ['DURATION', 'TOPICS', 'RANTS'],
  'hannibalSniff.js': ['TIME', 'SUSPECTS', 'CULPRIT', 'SPOTS'],
  'dontSpill.js': ['TIME', 'LIMIT', 'EVENTS']
};

/* Return the text of `var NAME = ...;` (string-aware, bracket-balanced). */
function extract(src, name) {
  var m = new RegExp('^[ \\t]*var ' + name + ' *=', 'm').exec(src);
  if (!m) throw new Error('declaration not found: ' + name);
  var i = m.index + m[0].length, depth = 0, q = null, start = m.index;
  for (; i < src.length; i++) {
    var c = src[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === '`') { q = c; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; i--; continue; }
    if (c === '[' || c === '{' || c === '(') depth++;
    else if (c === ']' || c === '}' || c === ')') depth--;
    else if (c === ';' && depth === 0) break;
  }
  if (i >= src.length) throw new Error('unterminated declaration: ' + name);
  /* keep the code, ignore trailing whitespace; comments inside are part of the text (harmless to lock) */
  return src.slice(start, i + 1).replace(/[ \t]+$/gm, '').trim();
}

function build() {
  var out = {};
  Object.keys(WANT).forEach(function (file) {
    var src = fs.readFileSync(path.join(ROOT, 'js', 'minigames', file), 'utf8').replace(/\r\n/g, '\n');
    out[file] = {};
    WANT[file].forEach(function (n) { out[file][n] = extract(src, n); });
  });
  return out;
}

module.exports = { build: build, GOLDEN: path.join(ROOT, 'tests', 'golden', 'minigames.golden.json') };

if (require.main === module) {
  fs.writeFileSync(module.exports.GOLDEN, JSON.stringify(build(), null, 1) + '\n');
  console.log('wrote ' + module.exports.GOLDEN);
}
