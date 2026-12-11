/* Short version. Chapter 3: Hash Brown Down. Ramsay, Plonka's egg-sandwich stomach, the Yorkshire pudding question, a naughty question,
   Pike's work rant (Rant Stopper), Flashback 1: the duck with tongs. */
(function (S) {
  'use strict';
  var f = function (k, v) { return function (s) { return s.flags[k] === v; }; };

  S.story.add([
    {
      id: 'c3_start',
      card: { title: 'Chapter 3', sub: 'Hash Brown Down' },
      scene: 'table',
      cast: { geeza: 'grin', pike: 'laugh|muffin', plonka: 'smug' },
      lines: [
        { s: 'geeza', e: 'grin', t: '*pokes the hash brown* Microwaved. Lava outside, swimming pool in the middle. Lovely.',
            anim: [ { do: 'point', when: 'bg', who: 'geeza', at: 'down', ms: 600, cue: 'pokes' },
              { do: 'fx', when: 'bg', kind: 'steam', at: 'geeza.handR', n: 5, cue: 'Lava' } ] },
        { s: 'geeza', e: 'happy', t: 'Still. For that price you can\'t complain.',
            anim: { do: 'shrug', when: 'bg', who: 'geeza', cue: 'complain' } }
      ],
      choices: [
        { t: '“Go on. Do the Gordon Ramsay!”', go: 'c3_ramsay' },
        { t: '“Pass it here then, Geeza.”', fx: { pint: 5 }, go: 'c3_ramsay' }
      ]
    },
    {
      id: 'c3_ramsay',
      lines: [
        { s: 'geeza', e: 'rant', t: '*straight face, full Ramsay* It\'s so soggy it\'s applying for a swimming badge! The potato is CRYING!',
            anim: [ { do: 'fx', when: 'bg', kind: 'spit', at: 'geeza.mouth', cue: 'soggy' },
              { do: 'shake', when: 'bg', power: 's', cue: 'CRYING' },
              { do: 'fx', when: 'bg', kind: 'spit', at: 'geeza.mouth', cue: 'CRYING' } ] },
        { t: 'He holds two slices of toast to Plonka\'s ears.',
            anim: { do: 'clip', name: 'ramsay' } },
        { s: 'geeza', e: 'rant', t: 'What are you?!' },
        { s: 'plonka', e: 'smug', t: 'A man of taste. Between two bits of toast.' },
        { sfx: 'rumble', fx: { gut: 8 }, s: 'plonka', e: 'nervous', t: 'Geeza. My stomach is making a noise like a washing machine.',
            anim: { do: 'tremble', when: 'bg', who: 'plonka', ms: 700, cue: 'washing' } },
        { s: 'geeza', e: 'laugh', t: '*laughing* That\'ll be the whole trolley of reduced egg sandwiches you bought at Morrisons and froze, mate!',
            anim: [ { do: 'laugh', when: 'bg', who: 'geeza', ms: 700, cue: 'laughing' },
              { do: 'point', when: 'bg', who: 'geeza', at: 'plonka', ms: 500, cue: 'trolley' } ] },
        { s: 'plonka', e: 'smug', t: 'So if you... so if... if you put the egg AND the fish pie inside a Yorkshire pudding... is that breakfast or dinner?',
            anim: [ { do: 'lean', when: 'bg', who: 'plonka', ms: 700 },
              { do: 'brow', when: 'bg', who: 'plonka', ms: 700, cue: 'Yorkshire' } ] },
        { s: 'geeza', e: 'grin', t: '*to Pike* He\'s a silly boy, hah.',
            anim: [ { do: 'look', when: 'bg', who: 'geeza', at: 'pike', ms: 200 },
              { do: 'laugh', when: 'bg', who: 'geeza', ms: 700, cue: 'hah' },
              { do: 'laugh', when: 'bg', who: 'pike', ms: 700, cue: 'hah' } ] },
        { s: 'plonka', e: 'smug', t: 'Hey, so... hey if you... if you HAD to sleep with one breakfast item. Which?',
            anim: [ { do: 'lean', when: 'bg', who: 'plonka', ms: 700 },
              { do: 'cam', cmd: 'push', zoom: 1.1, on: 'plonka', ms: 900, when: 'bg' },
              { do: 'brow', when: 'bg', who: 'plonka', ms: 700, cue: 'sleep' } ] }
      ],
      choices: [
        { t: '“The sausage. Obviously.”', fx: { shock: 12 }, go: 'c3_sausage' },
        { t: '“The black pudding. Dark. Mysterious.”', fx: { shock: 6 }, go: 'c3_pudding' },
        { t: '“Not answering that.”', fx: { shock: -5 }, go: 'c3_noanswer' }
      ]
    },
    {
      id: 'c3_sausage',
      lines: [{ s: 'geeza', e: 'deadpan', t: 'Says the man who just traded his beans for one.',
          anim: { do: 'brow', when: 'bg', who: 'geeza', ms: 700 } }],
      next: 'c3_work'
    },
    {
      id: 'c3_pudding',
      lines: [
        { s: 'geeza', e: 'deadpan', t: 'You don\'t want to know what\'s in it.',
            anim: { do: 'shrug', when: 'bg', who: 'geeza', cue: 'know' } },
        { s: 'plonka', e: 'smug', t: 'That\'s the appeal.',
            anim: { do: 'glasses', when: 'bg', who: 'plonka', how: 'adjust', ms: 700, cue: 'appeal' } }
      ],
      next: 'c3_work'
    },
    {
      id: 'c3_noanswer',
      lines: [{ s: 'geeza', e: 'grin', t: 'Good. Never feed him.',
          anim: { do: 'nod', when: 'bg', who: 'geeza', ms: 700 } }],
      next: 'c3_work'
    },
    {
      id: 'c3_work',
      lines: [
        { sfx: 'ding', fx: { rant: 10 }, s: 'pike', e: 'nervous', t: 'Email from boss. On Saturday. New project requirement: they want it QUICKER. Quicker than the last quicker!',
            anim: [ { do: 'tremble', when: 'bg', who: 'pike', ms: 700, cue: 'Email' },
              { do: 'fx', when: 'bg', kind: 'exclaim', at: 'pike.head', cue: 'Email' } ] },
        { s: 'geeza', e: 'deadpan', t: '*to you* Help me stop this.',
            anim: { do: 'look', when: 'bg', who: 'geeza', at: 'player', ms: 200 } },
        { event: 'minigame', game: 'rantStopper' },
        { if: f('rantStopper', 'calm'), s: 'pike', e: 'neutral', t: '...Sorry. Rant is over. Actually over.',
            anim: { do: 'sigh', when: 'bg', who: 'pike', ms: 700 } },
        { if: f('rantStopper', 'unleashed'), s: 'pike', e: 'rant', t: '—AND I KNOW WHAT IS IN MY BAGGING AREA! ...Rant is over.',
            anim: { do: 'shake', when: 'bg', power: 's', cue: 'BAGGING' } },
        { if: f('rantStopper', 'skipped'), s: 'pike', e: 'happy', t: 'Muffin? ...Oh yes. What was I saying?',
            anim: { do: 'shrug', when: 'bg', who: 'pike', cue: 'saying' } },
        { s: 'geeza', e: 'grin', t: 'Work\'s never been the same since the Seaview Royal, eh Pike? Middle of breakfast service. The duck.',
            anim: { do: 'nudge', when: 'bg', who: 'geeza', at: 'pike', cue: 'Pike' } },
        { s: 'pike', e: 'nervous', t: 'Geeza, no. We do not talk about the duck.',
            anim: { do: 'shake', when: 'bg', who: 'pike', ms: 700, cue: 'no' } },
        { s: 'geeza', e: 'happy', t: '{name} hasn\'t heard it. Picture it...',
            anim: [ { do: 'lean', when: 'bg', who: 'geeza', ms: 700 },
              { do: 'cam', cmd: 'push', zoom: 1.06, on: 'geeza', ms: 900, when: 'bg' } ] }
      ],
      next: 'c3_duck'
    },
    {
      id: 'c3_duck',
      card: { title: 'Flashback', sub: 'The Seaview Royal Hotel. Middle of breakfast service.' },
      scene: 'hotel',
      cast: { geeza: 'neutral', pike: 'happy', plonka: 'smug' },
      lines: [
        { s: 'manager', t: 'Pike! Tongs for the eggs! Where are the TONGS?',
            anim: { do: 'flinch', when: 'bg', who: 'pike', cue: 'TONGS' } },
        { sfx: 'quack', cast: { pike: 'happy|tongs' }, t: 'Pike puts the tongs in his mouth and waddles along the buffet. Quacking.',
            anim: { do: 'clip', name: 'duck' } },
        { s: 'geeza', e: 'laugh', t: 'He\'s doing the duck!',
            anim: { do: 'laugh', when: 'bg', who: 'geeza', ms: 700 } },
        { t: 'Von Marcus walks in. With forty pensioners.',
            anim: [ { do: 'ambient', when: 'bg', keep: true, actor: 'pensioners', action: 'enter', ms: 1400 },
              { do: 'cam', when: 'bg', keep: true, cmd: 'push', zoom: 1.12, on: 'pike', ms: 700 },
              { do: 'idle', mode: 'off' } ] },
        { s: 'manager', t: '...Pike. Why are you a duck.' },
        { s: 'aneta', t: 'Do it again, love.',
            anim: { do: 'ambient', when: 'bg', keep: true, actor: 'pensioners', action: 'wave', ms: 1400 } },
        { cast: { pike: 'nervous' }, t: 'He never did. It happened once. Only once. Aneta still asks.',
            anim: [ { do: 'cam', cmd: 'reset', when: 'bg', keep: true },
              { do: 'squash', when: 'bg', who: 'pike' },
              { do: 'ambient', when: 'bg', keep: true, actor: 'pensioners', action: 'leave', ms: 1400 } ] }
      ],
      next: 'c4_start'
    }
  ]);
})(window.Spooms);
