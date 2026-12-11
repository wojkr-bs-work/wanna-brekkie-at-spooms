/* Short version. Chapter 4: The Milk & the Tree. App mystery (Hannibal Sniff), the three-coffee run (Don't Spill It),
   digestion, Flashback 2 (Mission Impossible into the Christmas tree), the toilets, MOPED #2. */
(function (S) {
  'use strict';
  var f = function (k, v) { return function (s) { return s.flags[k] === v; }; };

  S.story.add([
    {
      id: 'c4_start',
      card: { title: 'Chapter 4', sub: 'The Milk & the Tree' },
      scene: 'table',
      cast: { geeza: 'neutral', pike: 'happy', plonka: 'smug' },
      lines: [
        { sfx: 'ding', s: 'staff', t: 'Pint of milk for table {table}? Ordered on the app.',
            anim: [ { do: 'look', when: 'bg', who: 'geeza', at: 'left', ms: 150 },
              { do: 'table', when: 'bg', item: 'mugR', how: 'pop', cue: 'milk' } ] },
        { sfx: 'ding', t: 'Then twelve Fruit Shoots. Nobody at the table ordered any of it.',
            anim: { do: 'clip', name: 'fruitShoots', when: 'bg', cue: 'twelve' } },
        { s: 'geeza', e: 'annoyed', t: 'Someone\'s trolling us.',
            anim: [ { do: 'look', when: 'bg', who: 'geeza', at: 'left', cue: 'Someone' },
              { do: 'look', when: 'bg', who: 'geeza', at: 'right', cue: 'Someone', delay: 350 } ] },
        { sfx: 'sniff', cast: { plonka: 'sniff' }, t: 'Plonka takes off his glasses and sniffs the air like Hannibal Lecter. *sniiiiff*',
            anim: [ { do: 'glasses', when: 'bg', who: 'plonka', how: 'off', ms: 700, cue: 'takes off' },
              { do: 'sniff', when: 'bg', who: 'plonka', cue: 'sniffs' },
              { do: 'light', when: 'bg', level: 'spot:plonka', ms: 400 } ] },
        { event: 'minigame', game: 'hannibalSniff' },
        { if: f('hannibalSniff', 'found'), cast: { plonka: 'smug' }, s: 'plonka', t: '*points* YOU.',
            anim: [ { do: 'light', when: 'bg', level: 'normal', ms: 300 },
              { do: 'point', when: 'bg', who: 'plonka', at: 'right', ms: 700, cue: 'points' },
              { do: 'cam', when: 'bg', keep: true, cmd: 'snap', on: 'plonka.head', cue: 'YOU' } ] },
        { if: function (s) { return s.flags.hannibalSniff !== 'found'; }, cast: { plonka: 'sad' }, s: 'geeza', e: 'deadpan', t: 'It\'s Naiara. I know everyone.',
            anim: [ { do: 'light', when: 'bg', level: 'normal', ms: 300 },
              { do: 'shrug', when: 'bg', who: 'geeza', cue: 'everyone' } ] },
        { s: 'naiara', t: '*waves her phone, grinning* Morning, boys! Hey, Tom Cruise Plonka... the milk\'s on me.',
            anim: [ { do: 'cam', cmd: 'reset', when: 'bg', keep: true },
              { do: 'look', when: 'bg', who: 'plonka', at: 'right', ms: 200 } ] },
        { s: 'naiara', t: '*winks* Well. I hoped it was your milk on me...',
            anim: [ { do: 'expr', when: 'bg', who: 'plonka', e: 'shocked', ms: 200, cue: 'winks' },
              { do: 'laugh', when: 'bg', who: 'pike', ms: 700, cue: 'milk on me' } ] },
        { s: 'plonka', e: 'shocked', t: '*adjusts orange glasses* ...Splendid.',
            anim: { seq: [ { do: 'glasses', when: 'bg', who: 'plonka', how: 'on', ms: 700 }, { do: 'glasses', when: 'bg', who: 'plonka', how: 'adjust', ms: 700 } ], when: 'bg', cue: 'adjusts' } },
        { s: 'pike', e: 'happy', t: 'Refill! I carry three coffees. No tray. I was waiter. I was DUCK.',
            anim: { do: 'jump', when: 'bg', who: 'pike', h: 0.6, cue: 'DUCK' } },
        { s: 'pike', e: 'laugh', t: 'Why coffee calls police? Because it got MUGGED! HA HA HA!',
            anim: [ { do: 'laugh', when: 'bg', who: 'pike', ms: 700, cue: 'MUGGED' },
              { do: 'nudge', when: 'bg', who: 'pike', at: 'geeza', cue: 'HA HA' } ] },
        { s: 'geeza', e: 'deadpan', t: 'Just go, Pike.',
            anim: { do: 'exit', who: 'pike', to: 'right', style: 'run', ms: 900, when: 'after' } },
        { event: 'minigame', game: 'dontSpill',
            anim: [ { do: 'enter', who: 'pike', spec: 'happy|cup', from: 'right', style: 'run', ms: 900, when: 'after', if: function (s) { return s.flags.dontSpill !== 'none'; } },
              { do: 'enter', who: 'pike', spec: 'sad|cup', from: 'right', style: 'run', ms: 900, when: 'after', if: function (s) { return s.flags.dontSpill === 'none'; } } ] },
        { if: f('dontSpill', 'perfect'), s: 'pike', e: 'laugh', t: 'PROFESSIONAL! HA HA HA!',
            anim: { do: 'laugh', when: 'bg', who: 'pike', ms: 700 } },
        { if: f('dontSpill', 'some'), s: 'pike', e: 'nervous', t: 'Is fine. Carpet was thirsty.',
            anim: { do: 'shrug', when: 'bg', who: 'pike', cue: 'thirsty' } },
        { if: f('dontSpill', 'none'), s: 'pike', e: 'sad', t: '...I go again?',
            anim: { do: 'sigh', when: 'bg', who: 'pike', ms: 700 } },
        { if: f('dontSpill', 'skipped'), s: 'geeza', e: 'happy', t: 'Three coffees. And a biscuit. Don\'t ask.' },
        { fx: { gut: 12 }, sfx: 'rumble', s: 'geeza', e: 'neutral', t: 'Coffee on top of beans. That\'s a starting pistol for the colon, that.',
            anim: [ { do: 'prop', when: 'bg', who: 'pike', prop: null, how: 'drop' },
              { do: 'table', when: 'bg', item: 'mugL', how: 'fill' },
              { do: 'table', when: 'bg', item: 'mugR', how: 'fill' },
              { do: 'tremble', when: 'bg', who: 'geeza', ms: 700, cue: 'pistol' },
              { do: 'fx', when: 'bg', kind: 'stink', at: 'geeza.chest', n: 3, cue: 'colon' } ] },
        { s: 'pike', e: 'laugh', t: 'Plonka! Tell {name} how you got the stick!',
            anim: { do: 'stickTap', when: 'bg', who: 'plonka', cue: 'stick' } },
        { s: 'plonka', e: 'annoyed', t: 'We don\'t talk about the Christmas party.',
            anim: { do: 'shake', when: 'bg', who: 'plonka', ms: 700, cue: 'talk' } }
      ],
      next: 'c4_xmas'
    },
    {
      id: 'c4_xmas',
      card: { title: 'Flashback', sub: 'The Seaview Royal staff Christmas do.' },
      scene: 'xmas',
      cast: { geeza: 'happy', pike: 'happy', plonka: 'smug' },
      lines: [
        { s: 'plonka', e: 'smug', t: 'Gentlemen. Watch this. Full Tom Cruise.',
            anim: { do: 'wave', when: 'bg', who: 'plonka', ms: 700, cue: 'Watch this' } }
      ],
      choices: [
        { t: '“DO IT!”', fx: { shock: 12 }, go: 'c4_flip' },
        { t: '“Plonka, NO.”', go: 'c4_flip' }
      ]
    },
    {
      id: 'c4_flip',
      lines: [
        { sfx: 'squeak', s: 'plonka', e: 'smug', t: 'He runs, leather squeaking, and launches into a front flip...',
            anim: { do: 'lean', when: 'bg', who: 'plonka', dir: 'right', ms: 700, cue: 'runs' } },
        { event: 'xmasFlip' },
        { cast: { geeza: 'laugh', pike: 'laugh' }, s: 'manager', t: 'THAT TREE WAS THE BONUS.',
            anim: { do: 'shake', when: 'bg', power: 'm', cue: 'BONUS' } },
        { s: 'plonka', t: '*from inside the tree* ...Did it look cool?',
            anim: { do: 'look', when: 'bg', who: 'geeza', at: 'right', ms: 150 } },
        { s: 'geeza', e: 'laugh', t: 'Like Tom Cruise. If Tom Cruise was a bauble.',
            anim: { do: 'laugh', when: 'bg', who: 'geeza', ms: 700, cue: 'bauble' } },
        { t: 'Six weeks on a walking stick. He kept the stick. It completes the look.' }
      ],
      next: 'c4_toilets'
    },
    {
      id: 'c4_toilets',
      scene: 'table',
      cast: { geeza: 'deadpan', pike: 'nervous', plonka: 'smug' },
      lines: [
        { sfx: 'rumble', t: 'Back in the present, the coffee arrives at its destination. The toilets are twenty-seven thousand steps away.',
            anim: [ { do: 'tremble', when: 'bg', who: 'pike', ms: 700 },
              { do: 'cam', when: 'bg', keep: true, cmd: 'pan', on: 'toilets', zoom: 1.2, ms: 700, cue: 'twenty-seven thousand steps' },
              { do: 'cam', when: 'bg', keep: true, cmd: 'reset', ms: 500, cue: 'end', delay: 800 } ] }
      ],
      choices: [
        { t: 'Race them there.', fx: { gut: -12, rant: 5 }, go: 'c4_moped' },
        { t: 'Hold it. Be British.', fx: { gut: 16 }, go: 'c4_moped' }
      ]
    },
    {
      id: 'c4_moped',
      lines: [
        { t: 'Everyone settles. A collective sigh. Peace.',
            anim: { stagger: 120, when: 'bg', all: [ { do: 'sigh', when: 'bg', who: 'geeza', ms: 700 }, { do: 'sigh', when: 'bg', who: 'pike', ms: 700 }, { do: 'sigh', when: 'bg', who: 'plonka', ms: 700 } ] } },
        { event: 'moped' },
        { s: 'plonka', e: 'smug', t: 'Gentlemen. I propose an adventure.',
            anim: [ { do: 'lean', when: 'bg', who: 'plonka', ms: 700 },
              { do: 'cam', cmd: 'push', zoom: 1.1, on: 'plonka', ms: 900, when: 'bg' } ] }
      ],
      next: 'c5_start'
    }
  ]);
})(window.Spooms);
