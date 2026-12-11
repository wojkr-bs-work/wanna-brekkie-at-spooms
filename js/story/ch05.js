/* Short version. Chapter 5: An Adventure. Train to Chester / Liverpool / Manchester, Pike's "just one pint",
   Flashback 3 (Geeza, 4am, Chinese food), same carpet, same waiter, MOPED finale. */
(function (S) {
  'use strict';
  var f = function (k, v) { return function (s) { return s.flags[k] === v; }; };

  S.story.add([
    {
      id: 'c5_start',
      card: { title: 'Chapter 5', sub: 'An Adventure' },
      lines: [
        { s: 'pike', e: 'laugh', t: 'ADVENTURE! Train, new town, eat, drink. Like old times!',
            anim: [ { do: 'jump', when: 'bg', who: 'pike', cue: 'ADVENTURE' },
              { do: 'pose', who: 'pike', arms: 'up2', ms: 250, when: 'bg', keep: true, cue: 'ADVENTURE' },
              { do: 'pose', who: 'pike', arms: 'down', ms: 200, cue: 'end', when: 'bg', keep: true } ] },
        { s: 'geeza', e: 'deadpan', t: 'Last time you two had an adventure, someone didn\'t come back.',
            anim: [ { do: 'brow', when: 'bg', who: 'geeza', ms: 700 },
              { do: 'look', when: 'bg', who: 'geeza', at: 'player', ms: 200, cue: 'someone' } ] },
        { s: 'plonka', e: 'happy', t: 'Then {name} chooses. Where to?',
            anim: { do: 'point', when: 'bg', who: 'plonka', at: 'player', ms: 700, cue: 'chooses' } }
      ],
      choices: [
        { t: 'Chester.', set: { dest: 'chester' }, fx: { bill: 14.6 }, go: 'c5_train' },
        { t: 'Liverpool.', set: { dest: 'liverpool' }, fx: { bill: 19.8 }, go: 'c5_train' },
        { t: 'Manchester.', set: { dest: 'manchester' }, fx: { bill: 17.2 }, go: 'c5_train' }
      ]
    },
    {
      id: 'c5_train',
      scene: 'train',
      cast: { geeza: 'deadpan', pike: 'happy', plonka: 'smug' },
      lines: [
        { s: 'pike', e: 'happy', t: 'New town, we go just for one pint, yes? Just one.',
            anim: { do: 'nod', when: 'bg', who: 'pike', ms: 700, cue: 'yes' } },
        { s: 'geeza', e: 'sad', t: '...Just one pint.',
            anim: { do: 'sigh', when: 'bg', who: 'geeza', ms: 700 } },
        { s: 'pike', e: 'laugh', t: 'Like last time! THE CHINESE! HA HA!',
            anim: [ { do: 'laugh', when: 'bg', who: 'pike', ms: 700, cue: 'HA' },
              { do: 'nudge', when: 'bg', who: 'pike', at: 'geeza', cue: 'CHINESE' } ] }
      ],
      next: 'c5_4am'
    },
    {
      id: 'c5_4am',
      card: { title: 'Flashback', sub: 'Geeza\'s party years. 4:00am.' },
      scene: 'kitchen4am',
      cast: { geeza: 'happy|carton' },
      lines: [
        { sfx: 'ding', t: 'Geeza went out at 7pm for “just one pint”. It is 4am. The microwave pings.',
            anim: [ { do: 'light', when: 'bg', level: 'night', ms: 300 },
              { do: 'ambient', when: 'bg', keep: true, actor: 'microwave', action: 'ping', ms: 1000, cue: 'pings' },
              { do: 'idle', who: 'geeza', mode: 'busy' } ] },
        { s: 'geeza', e: 'laugh', t: '*to the microwave* You\'re beautiful. You know that?',
            anim: [ { do: 'look', when: 'bg', who: 'geeza', at: 'microwave', ms: 200 },
              { do: 'laugh', when: 'bg', who: 'geeza', ms: 700, cue: 'beautiful' } ] },
        { t: 'One shoe on. The other\'s in Dudley. Chow mein, eaten with a fish slice. Every weekend for eleven years.',
            anim: { do: 'light', when: 'bg', level: 'normal', ms: 300, cue: 'end' } }
      ],
      next: 'c5_arrive'
    },
    {
      id: 'c5_arrive',
      scene: 'town',
      cast: { geeza: 'neutral', pike: 'happy', plonka: 'smug' },
      lines: [
        { if: f('dest', 'chester'), s: 'pike', e: 'happy', t: 'Chester! Tudor houses and posh pigeons!',
            anim: { do: 'jump', when: 'bg', who: 'pike', h: 0.6, cue: 'Chester' } },
        { if: f('dest', 'liverpool'), t: 'Liverpool. Someone calls Geeza “la”. Everyone knows him here too.',
            anim: { do: 'look', when: 'bg', who: 'geeza', at: 'right', ms: 200, cue: 'la' } },
        { if: f('dest', 'manchester'), s: 'pike', e: 'happy', t: 'Manchester! Is raining. Is like home!',
            anim: { do: 'shiver', when: 'bg', who: 'pike', ms: 700, cue: 'raining' } },
        { fx: { pint: 10 }, t: 'A WeatherSpooms. Geeza\'s Pint Craving spikes.',
            anim: [ { do: 'look', when: 'bg', who: 'geeza', at: 'sign', head: true, ms: 100, cue: 'WeatherSpooms' },
              { do: 'fx', when: 'bg', kind: 'sparkle', at: 'geeza.head', n: 4, cue: 'Craving' } ] }
      ],
      choices: [
        { t: '“Go on, Geeza. Just one.”', fx: { pint: -45, gut: 5 }, set: { geezaPint: true }, go: 'c5_pint' },
        { t: '“Coffee, Geeza. You\'re behaving.”', fx: { pint: 5 }, go: 'c5_coffee' }
      ]
    },
    {
      id: 'c5_pint',
      lines: [
        { cast: { geeza: 'bliss|pint' }, sfx: 'pour', t: 'The barman starts pouring before Geeza reaches the bar. They all have the gene.',
            anim: { do: 'prop', when: 'bg', who: 'geeza', prop: 'pint', how: 'pop', cue: 'pouring' } },
        { s: 'geeza', e: 'bliss', t: 'Oh. Hello, old friend.',
            anim: [ { do: 'sigh', when: 'bg', who: 'geeza', ms: 700 },
              { do: 'lean', when: 'bg', who: 'geeza', ms: 700, cue: 'friend' } ] }
      ],
      next: 'c5_inside'
    },
    {
      id: 'c5_coffee',
      lines: [
        { s: 'geeza', e: 'annoyed', t: 'Coffee. I\'m behaving. *stares at the taps like a dog at a sausage*',
            anim: [ { do: 'look', when: 'bg', who: 'geeza', at: 'sign', ms: 150 },
              { do: 'tremble', when: 'bg', who: 'geeza', ms: 700, cue: 'stares' } ] }
      ],
      next: 'c5_inside'
    },
    {
      id: 'c5_inside',
      scene: 'table',
      lines: [
        { t: 'Inside: the SAME carpet. A table by the glass bin. And by the bin...',
            anim: { do: 'look', when: 'bg', who: 'pike', at: 'bin', ms: 200, cue: 'bin' } },
        { s: 'pike', e: 'shocked', t: 'Is the SAME waiter?!',
            anim: [ { do: 'jump', when: 'bg', who: 'pike' },
              { do: 'cam', when: 'bg', keep: true, cmd: 'snap', on: 'pike.head' } ] },
        { s: 'geeza', e: 'deadpan', t: 'He\'s got a season ticket.',
            anim: [ { do: 'cam', cmd: 'reset', when: 'bg', keep: true }, { do: 'shrug', when: 'bg', who: 'geeza', cue: 'ticket' } ] },
        { event: 'moped', finale: true, look: 'Different city. Same crate. Three heads turn, for the last time today.' }
      ],
      next: function (s) { return S.pickEnding(s); }
    }
  ]);
})(window.Spooms);
