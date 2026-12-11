/* Re-extracts story + mini-game constants from the source and compares them with the goldens.
   Usage: node tests/tools/check-lock.js   (exit 1 on any difference)
   Regenerate deliberately with:
     node tests/tools/snapshot-story.js && node tests/tools/minigame-consts.js */
'use strict';
var fs = require('fs'), vm = require('vm');
var story = require('./snapshot-story.js');
var mg = require('./minigame-consts.js');
var problems = [];

/* The story golden is a JS file (so it loads from file://); evaluate it with a stub window. */
var w = {};
vm.runInNewContext(fs.readFileSync(story.GOLDEN, 'utf8'), { window: w });
var gold = w.__STORY_GOLDEN__, now = story.build();

function diffMap(label, a, b) {
  Object.keys(b).forEach(function (k) { if (!(k in a)) problems.push(label + ': missing ' + k); });
  Object.keys(a).forEach(function (k) {
    if (!(k in b)) problems.push(label + ': unexpected ' + k);
    else if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) problems.push(label + ': changed ' + k);
  });
}
diffMap('story node', now.nodes, gold.nodes);
diffMap('story sfx', now.sfx, gold.sfx);
diffMap('const', now.consts, gold.consts);
var mgGold = JSON.parse(fs.readFileSync(mg.GOLDEN, 'utf8')), mgNow = mg.build();
Object.keys(mgGold).concat(Object.keys(mgNow)).forEach(function (f) {
  diffMap('minigame ' + f, mgNow[f] || {}, mgGold[f] || {});
});

if (problems.length) {
  console.error('CONTENT LOCK FAILED:\n  ' + problems.join('\n  '));
  process.exit(1);
}
console.log('content lock OK (' + Object.keys(now.nodes).length + ' story nodes)');
