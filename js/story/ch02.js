/* Short version. Chapter 2: The Hunt. £2 chicken rumour, Menu Hunt, beans->sausage at the bar, Monster ritual, MOPED #1. */
(function (S) {
  'use strict';
  var f = function (k, v) { return function (s) { return s.flags[k] === v; }; };
  var geezaOrdered = function (s) { return s.flags.menuHunt === 'timeout' || s.flags.menuHunt === 'skipped'; };

  S.story.add([
    {
      id: 'c2_start',
      card: { title: 'Chapter 2', sub: 'The Hunt' },
      lines: [
        { if: f('chickenEarly', true), s: 'plonka', e: 'shocked', t: 'Who told you about the £2 chicken?! Then you know: it\'s real.',
            anim: [ { do: 'jump', when: 'bg', who: 'plonka' },
              { do: 'cam', when: 'bg', keep: true, cmd: 'snap', on: 'plonka.head' } ] },
        { if: function (s) { return !s.flags.chickenEarly; }, s: 'plonka', e: 'smug', t: 'Rumour has it: a buttermilk chicken breast. Two pounds.' },
        { s: 'plonka', e: 'sad', t: 'But on the app it\'s only listed as a side. A *side*, Geeza!',
            anim: [ { do: 'cam', cmd: 'reset', when: 'bg', keep: true },
              { do: 'look', when: 'bg', who: 'plonka', at: 'up', ms: 200 },
              { do: 'lean', when: 'bg', who: 'plonka', ms: 700, cue: 'side' } ] },
        { s: 'geeza', e: 'grin', t: '*grinning, clinks his mug on Plonka\'s glass* Then go and sweet-talk the barman into adding it to your order, you insufferable oaf. Haha.',
            anim: [ { do: 'pose', who: 'geeza', arms: { R: 'clink' }, ms: 250, when: 'bg', keep: true, cue: 'clinks' },
              { do: 'fx', when: 'bg', kind: 'sparkle', at: 'plonka.handR', n: 4, cue: 'clinks' },
              { do: 'laugh', when: 'bg', who: 'geeza', ms: 700, cue: 'Haha' },
              { do: 'pose', who: 'geeza', arms: 'down', ms: 200, cue: 'end', when: 'bg', keep: true } ] },
        { s: 'plonka', e: 'happy', t: 'Rudeee, dude. Haha.',
            anim: [ { do: 'brow', when: 'bg', who: 'plonka', ms: 700, cue: 'Rudeee' },
              { do: 'laugh', when: 'bg', who: 'plonka', ms: 700, cue: 'Haha' } ] },
        { cast: { plonka: 'smug|menu' }, s: 'geeza', t: '*to you* He reads that menu for forty minutes. Every week. Hunting the cheapest deal.',
            anim: [ { do: 'look', when: 'bg', who: 'geeza', at: 'player', ms: 200 },
              { do: 'prop', when: 'bg', who: 'plonka', prop: 'menu', how: 'pop', cue: 'reads' } ] },
        { event: 'minigame', game: 'menuHunt' },
        { if: f('menuHunt', 'genius'), cast: { plonka: 'happy' }, s: 'plonka', t: 'Burger meal, hot choc, Monster. And the mayo... *fistful from the caddy* ...is FREE.',
            anim: [ { do: 'fx', when: 'bg', kind: 'particles', what: 'sachet', at: 'plonka.handR', n: 10, cue: 'fistful' },
              { do: 'jump', when: 'bg', who: 'plonka', h: 0.5, cue: 'FREE' } ] },
        { if: f('menuHunt', 'genius'), s: 'geeza', e: 'deadpan', t: 'That\'s not a loophole. That\'s a condiment.' },
        { if: f('menuHunt', 'decent'), cast: { plonka: 'neutral' }, s: 'geeza', e: 'deadpan', t: 'Overpaid, son. It\'s going in the book.',
            anim: { do: 'shake', when: 'bg', who: 'geeza', ms: 700, cue: 'book' } },
        { if: f('menuHunt', 'robbed'), cast: { plonka: 'sad' }, s: 'geeza', e: 'deadpan', t: 'That much, at 9:20am. Sit with that.',
            anim: { do: 'sigh', when: 'bg', who: 'plonka', ms: 700 } },
        { if: f('menuHunt', 'busted'), cast: { plonka: 'smug' }, fx: { shock: 10 }, s: 'plonka', t: 'The kids\' burger was a valid strategy. I identify as a growing boy.',
            anim: { do: 'squash', when: 'bg', who: 'plonka', cue: 'growing' } },
        { if: geezaOrdered, cast: { plonka: 'sad' }, s: 'geeza', e: 'deadpan', t: '*snatches the menu* Burger meal, hot choc, Monster. Four seconds.',
            anim: [ { do: 'nudge', when: 'bg', who: 'geeza', at: 'plonka', cue: 'snatches' },
              { do: 'squash', when: 'bg', who: 'plonka', cue: 'snatches' } ] }
      ],
      next: 'c2_bar'
    },
    {
      id: 'c2_bar',
      scene: 'bar',
      cast: { plonka: 'smug' },
      lines: [
        { s: 'plonka', e: 'smug', t: '*at the bar* The breakfast. But. Could the beans... become a sausage?',
            anim: { do: 'lean', when: 'bg', who: 'plonka', dir: 'right', ms: 700, cue: 'at the bar' } },
        { s: 'staff', t: 'Swap\'s fifty pence.',
            anim: { do: 'look', when: 'bg', who: 'plonka', at: 'left', ms: 150 } },
        { s: 'plonka', e: 'shocked', t: 'The beans are LEAVING. I\'m doing you a favour.',
            anim: { do: 'jump', when: 'bg', who: 'plonka', cue: 'LEAVING' } }
      ],
      choices: [
        { t: 'Back him up: “Bean-for-sausage. Standard market rate.”', fx: { shock: 8 }, set: { swap: 'won' }, go: 'c2_chicken' },
        { t: 'Bribe her with Pike\'s hot-chocolate sachet.', fx: { rant: 10 }, set: { swap: 'sachet' }, go: 'c2_chicken' },
        { t: '“Just pay the 50p.”', fx: { bill: 0.5 }, set: { swap: 'paid' }, go: 'c2_chicken' }
      ]
    },
    {
      id: 'c2_chicken',
      lines: [
        { if: f('swap', 'won'), s: 'staff', t: 'Fine. Free. Please go away.',
            anim: { do: 'nod', when: 'bg', who: 'plonka', ms: 700 } },
        { if: f('swap', 'sachet'), s: 'pike', t: '*from across the pub* NOT THE SACHET!',
            anim: [ { do: 'shake', when: 'bg', power: 's' },
              { do: 'fx', when: 'bg', kind: 'burst', at: { x: 110, y: 200 }, text: 'SACHET!', color: '#ff5a3d' } ] },
        { if: f('swap', 'paid'), s: 'plonka', e: 'sad', t: 'Tom Cruise will hear about this.',
            anim: { do: 'shake', when: 'bg', who: 'plonka', ms: 700, cue: 'hear' } },
        { s: 'plonka', e: 'smug', t: 'One more thing. The two-pound buttermilk chicken.',
            anim: { do: 'lean', when: 'bg', who: 'plonka', ms: 700, cue: 'chicken' } },
        { s: 'staff', t: '...Never heard of it.',
            anim: { do: 'look', when: 'bg', who: 'plonka', at: 'left', ms: 150 } },
        { s: 'plonka', e: 'shocked', t: '*She hasn\'t blinked in nine seconds.* So it\'s REAL.',
            anim: [ { do: 'idle', who: 'plonka', mode: 'off' },
              { do: 'cam', cmd: 'push', zoom: 1.15, on: 'plonka', ms: 2000, when: 'bg' } ] }
      ],
      next: 'c2_moped'
    },
    {
      id: 'c2_moped',
      scene: 'table',
      cast: { geeza: 'neutral', pike: 'happy', plonka: 'bliss|glass' },
      lines: [
        { sfx: 'fizz', fx: { gut: 6 }, t: 'Back at the table, Plonka presses the icy Monster glass to his forehead.',
            anim: { do: 'clip', name: 'monsterRitual' } },
        { s: 'plonka', e: 'bliss', t: 'Ahhh. The good cold.' },
        { s: 'pike', e: 'confused', t: 'Why you don\'t drink it?' },
        { s: 'plonka', e: 'bliss', t: 'Later, Pike. First, it drinks *me*.' },
        { t: 'Peace. Cutlery. Craig nattering away to an old lady.',
            anim: [ { do: 'light', when: 'bg', level: 'dim', ms: 400 },
              { do: 'ambient', when: 'bg', keep: true, actor: 'crowd', action: 'craig', cue: 'Craig' } ] },
        { event: 'moped' },
        { s: 'pike', e: 'rant', t: 'Why always OUR table?!',
            anim: [ { do: 'pose', who: 'pike', arms: 'up2', ms: 250, when: 'bg', keep: true },
              { do: 'shake', when: 'bg', power: 's' },
              { do: 'pose', who: 'pike', arms: 'down', ms: 200, cue: 'end', when: 'bg', keep: true } ] },
        { s: 'geeza', e: 'deadpan', t: 'Bin\'s by our table, Pike.',
            anim: [ { do: 'point', when: 'bg', who: 'geeza', at: 'bin', ms: 700, cue: 'Bin' },
              { do: 'brow', when: 'bg', who: 'geeza', ms: 700, cue: 'Pike' } ] }
      ],
      next: 'c3_start'
    }
  ]);
})(window.Spooms);
