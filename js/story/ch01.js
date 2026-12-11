/* Short version. Chapter 1: Coffee, Please. Geeza first, Pike shortly after, Plonka 15 minutes late. */
(function (S) {
  'use strict';

  S.story.add([
    {
      id: 'c1_start',
      card: { title: 'Chapter 1', sub: 'Coffee, Please' },
      scene: 'bar',
      cast: {},
      lines: [
        { cast: { geeza: 'neutral' }, t: '9:02. Geeza walks in. Eleven people say “Morning, Geeza!” Even the dog barks, like it wants to say hello.',
            anim: [ { do: 'seq', when: 'bg', cue: 'Morning, Geeza', all: [
                { do: 'fx', kind: 'burst', at: { x: 400, y: 150 }, text: 'MORNING, GEEZA!', color: '#ffd23f' },
                { do: 'wait', ms: 1000 },
                { do: 'fx', kind: 'burst', at: { x: 560, y: 250 }, text: 'HELLO', color: '#ffd23f' } ] } ] },
        { sfx: 'pour', t: 'The barman spots him from forty feet and starts pouring a lager. Unasked.',
            anim: [ { do: 'cam', when: 'bg', keep: true, cmd: 'pan', on: 'dave', zoom: 1.15, ms: 600, if: function () { return !S.stage.isPortrait(); } },
              { do: 'ambient', actor: 'dave', action: 'pour', ms: 2400, when: 'bg' } ] },
        { s: 'geeza', e: 'annoyed', t: 'Mate. MATE. Stop. ...Coffee, please. I\'m behaving now.',
            anim: [ { do: 'point', when: 'bg', who: 'geeza', at: 'dave', ms: 600, cue: 'MATE' },
              { do: 'ambient', actor: 'dave', action: 'stop', cue: 'Stop' } ] },
        { s: 'barman', t: 'Since when?',
            anim: { do: 'ambient', when: 'bg', keep: true, actor: 'dave', action: 'brow', ms: 900 } },
        { s: 'geeza', e: 'deadpan', t: 'Tuesday.',
            anim: [ { do: 'cam', cmd: 'reset', when: 'bg', keep: true }, { do: 'brow', when: 'bg', who: 'geeza', ms: 700 } ] },
        { fx: { pint: 10 }, s: 'geeza', e: 'sad', t: '*The barman drinks the pint himself, out of respect. Geeza\'s 🍺 Pint Craving goes up.*',
            anim: [ { do: 'cam', when: 'bg', keep: true, cmd: 'pan', on: 'dave', zoom: 1.15, ms: 600, if: function () { return !S.stage.isPortrait(); } },
              { do: 'ambient', actor: 'dave', action: 'drink', ms: 1500 },
              { do: 'sigh', when: 'bg', who: 'geeza', ms: 700, cue: 'respect' } ] }
      ],
      next: 'c1_pike'
    },
    {
      id: 'c1_pike',
      scene: 'table',
      cast: { geeza: 'neutral' },
      lines: [
        { s: 'geeza', e: 'deadpan', t: 'You must be {name}. Sit anywhere. They\'re all sticky.',
            anim: { do: 'point', when: 'bg', who: 'geeza', at: 'player', ms: 700, cue: 'Sit anywhere' } },
        { cast: { pike: 'nervous' }, t: '9:06. Pike arrives, trips over nothing, and apologises to it.',
            anim: [ { do: 'stumble', when: 'bg', who: 'pike', quiet: true, ms: 700, cue: 'trips' },
              { do: 'sfx', when: 'bg', sfx: 'thud', keep: true, cue: 'trips', delay: 1290 },
              { do: 'bow', when: 'bg', who: 'pike', ms: 700, cue: 'apologises' } ] },
        { s: 'pike', e: 'nervous', t: 'Sorry! I am late! No... early? Is fine. Hello {name}!',
            anim: { do: 'wave', when: 'bg', who: 'pike', ms: 700, cue: 'Hello' } },
        { s: 'pike', e: 'smug', t: 'I order hot chocolate. But I drink bottomless coffee. The sachet goes in pocket, for work. Like a king.',
            anim: [ { do: 'pose', who: 'pike', arms: 'pocket', ms: 250, when: 'bg', keep: true, cue: 'pocket' },
              { do: 'lean', when: 'bg', who: 'pike', ms: 700, cue: 'king' },
              { do: 'pose', who: 'pike', arms: 'down', ms: 200, cue: 'end', when: 'bg', keep: true } ] },
        { s: 'geeza', e: 'grin', t: 'That\'s cheeky, innit?',
            anim: { do: 'nod', when: 'bg', who: 'geeza', ms: 700 } },
        { s: 'pike', e: 'smug', t: 'Same price, more product! Spooms probably thinks: there is no need to gate a horse when doors is bolted. Or something like this. Aye, Marra!',
            anim: { do: 'shrug', when: 'bg', who: 'pike', cue: 'Or something' } },
        { fx: { rant: 12 }, s: 'pike', e: 'rant', t: 'Box of hot chocolate in the shop is four pound, and half is AIR! Big chocolate on the yacht, laughing at—',
            anim: [ { do: 'cam', when: 'bg', keep: true, cmd: 'push', zoom: 1.08, on: 'pike', ms: 700 },
              { do: 'shake', when: 'bg', power: 's', cue: 'AIR' },
              { do: 'fx', when: 'bg', kind: 'spit', at: 'pike.mouth', cue: 'AIR' } ] },
        { s: 'pike', e: 'nervous', t: '...Sorry. Again I rant. Rant is over.',
            anim: [ { do: 'cam', cmd: 'reset', when: 'bg', keep: true }, { do: 'squash', when: 'bg', who: 'pike' } ] }
      ],
      choices: [
        { t: '“Like the ASDA onions?”', fx: { rant: 15 }, go: 'c1_onions' },
        { t: '“What are you eating, Pike?”', go: 'c1_muffin' }
      ]
    },
    {
      id: 'c1_onions',
      lines: [
        { s: 'pike', e: 'rant', t: 'THREE ONIONS, ONE POUND! In ASDA! Now is TWO onions, same pound! Where is my third onion?! ...Rant is over.',
            anim: [ { do: 'count', when: 'bg', who: 'pike', n: 3, ms: 700, cue: 'THREE' },
              { do: 'shake', when: 'bg', power: 's', cue: 'third onion' },
              { do: 'fx', when: 'bg', kind: 'question', at: 'pike.head', cue: 'third onion' } ] },
        { s: 'geeza', e: 'grin', t: 'Funny how you\'ll spend four quid on a pint, but a pound for an onion\'s a no-no.' },
        { s: 'pike', e: 'smug', t: 'Pint is culture. Onion is principle.',
            anim: { do: 'lean', when: 'bg', who: 'pike', ms: 700, cue: 'culture' } }
      ],
      next: 'c1_muffin'
    },
    {
      id: 'c1_muffin',
      lines: [
        { s: 'pike', e: 'laugh', t: 'I always go for British muffin! HA HA HA! *elbow, elbow*',
            anim: [ { do: 'laugh', when: 'bg', who: 'pike', ms: 700 },
              { do: 'nudge', when: 'bg', who: 'pike', at: 'geeza', times: 2, cue: 'elbow' } ] },
        { s: 'geeza', e: 'deadpan', t: 'Every week since 2020.',
            anim: [ { do: 'brow', when: 'bg', who: 'geeza', ms: 700 },
              { do: 'look', when: 'bg', who: 'geeza', at: 'player', cue: '2020' } ] },
        { s: 'pike', e: 'happy', t: 'After, I go to the shitty centre. To ASDA, for discounts.' },
        { s: 'geeza', e: 'deadpan', t: 'City, Pike. City centre.',
            anim: { do: 'look', when: 'bg', who: 'geeza', at: 'pike', head: true } },
        { s: 'pike', e: 'confused', t: 'Is what I said.',
            anim: { do: 'shrug', when: 'bg', who: 'pike', cue: 'said' } }
      ],
      next: 'c1_plonka'
    },
    {
      id: 'c1_plonka',
      lines: [
        { sfx: 'whir', scene: 'outside', cast: { geeza: null, pike: null, plonka: 'smug|ebike' }, t: '9:17. Fifteen minutes late, Plonka glides up on a green e-bike, walking stick on the handlebars. He has never pedalled.',
            anim: { do: 'clip', name: 'ebikeIn', when: 'before' } },
        { scene: 'table', cast: { geeza: 'neutral', pike: 'happy', plonka: 'smug' }, sfx: 'squeak', t: 'He squeaks in: leather trousers, purple flamingo shirt, orange glasses. The barman puts out a Monster and a glass of ice. Unasked.',
            anim: [ { do: 'table', when: 'bg', item: 'monster', how: 'pop', cue: 'Monster' },
              { do: 'table', when: 'bg', item: 'ice', how: 'pop', cue: 'Monster', delay: 150 } ] },
        { s: 'geeza', e: 'deadpan', t: 'The barman\'s got your Monster out.',
            anim: { do: 'point', when: 'bg', who: 'geeza', at: 'plonka', ms: 700, cue: 'Monster' } },
        { s: 'plonka', e: 'shocked', t: 'The barman has a MONSTER?!',
            anim: [ { do: 'cam', when: 'bg', keep: true, cmd: 'snap', on: 'plonka.head' },
              { do: 'jump', when: 'bg', who: 'plonka' } ] },
        { s: 'pike', e: 'laugh', t: 'HA! Your trousers make the fart!',
            anim: [ { do: 'cam', cmd: 'reset', when: 'bg', keep: true },
              { do: 'point', when: 'bg', who: 'pike', at: 'plonka', ms: 700, cue: 'trousers' },
              { do: 'laugh', when: 'bg', who: 'pike', ms: 700, cue: 'fart' } ] },
        { s: 'plonka', e: 'neutral', t: 'They make *music*, Pike. Tom Cruise wears leather.',
            anim: { do: 'glasses', when: 'bg', who: 'plonka', how: 'adjust', ms: 700, cue: 'Tom Cruise' } },
        { s: 'geeza', e: 'deadpan', t: 'Name one film.',
            anim: { do: 'brow', when: 'bg', who: 'geeza', ms: 700 } },
        { s: 'plonka', e: 'smug', t: 'All of them. Spiritually. Now. Hey, so... hey if you... if you HAD to be a WeatherSpooms menu item forever. Which? And why the chicken wings?',
            anim: [ { do: 'lean', when: 'bg', who: 'plonka', ms: 700 },
              { do: 'cam', cmd: 'push', zoom: 1.1, on: 'plonka', ms: 900, when: 'bg' } ] }
      ],
      choices: [
        { t: '“The chicken wings. Best in the whole world.”', fx: { shock: 8 }, go: 'c1_wings' },
        { t: '“A Fruit Shoot. Small, overpriced, nobody ordered me.”', fx: { pint: -5 }, go: 'c1_fruitshoot' },
        { t: '“The £2 buttermilk chicken breast.”', set: { chickenEarly: true }, go: 'c2_start' }
      ]
    },
    {
      id: 'c1_wings',
      lines: [
        { s: 'plonka', e: 'happy', t: 'Correct. Best in the whole world. Sticky, spicy, eaten with your hands. Respect.',
            anim: { do: 'nod', when: 'bg', who: 'plonka', ms: 700, cue: 'Respect' } },
        { s: 'geeza', e: 'deadpan', t: 'Sticky, spicy and messy. That\'s you on holiday.',
            anim: { do: 'shrug', when: 'bg', who: 'geeza', cue: 'holiday' } }
      ],
      next: 'c2_start'
    },
    {
      id: 'c1_fruitshoot',
      lines: [
        { s: 'geeza', e: 'grin', t: 'Ha! ...That\'s good, that.',
            anim: [ { do: 'laugh', when: 'bg', who: 'geeza', ms: 700 },
              { do: 'shake', when: 'bg', power: 's', cue: 'Ha!' },
              { do: 'look', when: 'bg', who: 'pike', at: 'geeza', cue: 'Ha!' },
              { do: 'look', when: 'bg', who: 'plonka', at: 'geeza', cue: 'Ha!' } ] }
      ],
      next: 'c2_start'
    }
  ]);
})(window.Spooms);
