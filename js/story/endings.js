/* Short version: the six endings, picked from the stats. */
(function (S) {
  'use strict';

  S.ENDINGS = [
    { id: 'end_secret', name: 'The Waiter Smiles', icon: '🤫' },
    { id: 'end_barred', name: 'Barred from WeatherSpooms', icon: '🚫' },
    { id: 'end_brown',  name: 'Code Brown', icon: '💩' },
    { id: 'end_rant',   name: 'Rant Unleashed', icon: '🤯' },
    { id: 'end_geeza',  name: 'Geeza Clocks Off', icon: '🍺' },
    { id: 'end_golden', name: 'The Golden Spoon', icon: '🏆' }
  ];
  /* Per-stat limits, tuned (by simulation) to the shorter story so every ending is reachable. */
  S.LIMITS = { shock: 55, gut: 59, rant: 70, pint: 61 };

  /* Priority: secret, barred, code brown, rant, Geeza, golden. */
  S.pickEnding = function (s) {
    var st = s.stats, L = S.LIMITS;
    var calm = st.shock < L.shock && st.gut < L.gut && st.rant < L.rant && st.pint < L.pint;
    if (calm && s.flags.finalMoped === 1) return 'end_secret';
    if (st.shock >= L.shock) return 'end_barred';
    if (st.gut >= L.gut) return 'end_brown';
    if (st.rant >= L.rant) return 'end_rant';
    if (st.pint >= L.pint) return 'end_geeza';
    return 'end_golden';
  };

  function ending(id, sub, cast, scene, lines) {
    return [
      { id: id, card: { title: 'The End', sub: sub }, scene: scene || 'table', cast: cast, lines: lines, next: id + '_x' },
      { id: id + '_x', special: 'theEnd', ending: id }
    ];
  }

  S.story.add([].concat(
    ending('end_golden', '🏆 The Golden Spoon', { geeza: 'happy', pike: 'happy', plonka: 'smug' }, 'table', [
      { s: 'staff', t: '*slides over a plate* One buttermilk chicken breast. Two pounds. Don\'t tell anyone.',
          anim: [ { do: 'table', when: 'bg', item: 'plate', how: 'slide', cue: 'slides' },
            { do: 'light', when: 'bg', level: 'spot:plonka', ms: 500 } ] },
      { s: 'plonka', e: 'bliss', t: 'It EXISTS. *weeps into his Monster*',
          anim: { do: 'fx', when: 'bg', kind: 'tears', at: 'plonka.head', cue: 'weeps' } },
      { s: 'geeza', e: 'happy', t: 'Same time next week, {name}?',
          anim: [ { do: 'wave', when: 'bg', who: 'geeza', ms: 700, cue: 'Same time' },
            { do: 'look', when: 'bg', who: 'geeza', at: 'player', ms: 200 },
            { do: 'light', when: 'bg', level: 'normal', ms: 300, cue: 'end' } ] }
    ]),
    ending('end_barred', '🚫 Barred from WeatherSpooms', { geeza: 'deadpan', pike: 'nervous', plonka: 'shocked' }, 'table', [
      { s: 'staff', t: 'Sir. You\'re barred. The questions. The nipple. The tree story. Pick one.',
          anim: { do: 'flinch', when: 'bg', who: 'plonka', cue: 'barred' } },
      { cast: { plonka: 'smug|ebike' }, sfx: 'bell', t: 'Plonka leaves with dignity, on his green e-bike, at fifteen and a half miles an hour.',
          anim: { do: 'clip', name: 'ebikeOut' } }
    ]),
    ending('end_brown', '💩 Code Brown', { geeza: 'deadpan', pike: 'shocked', plonka: 'nervous' }, 'table', [
      { sfx: 'rumble', t: 'Twenty-seven thousand steps to the toilets. Plonka makes it to twenty-six thousand.',
          anim: [ { do: 'shake', when: 'bg', power: 's', cue: 'twenty-six thousand' },
            { do: 'fx', when: 'bg', kind: 'stink', at: 'plonka.chest', n: 4, cue: 'twenty-six thousand' },
            { do: 'exit', who: 'plonka', to: 'left', style: 'run', ms: 900, cue: 'twenty-six thousand' } ] },
      { s: 'geeza', e: 'deadpan', t: 'Frozen egg sandwiches, coffee, Fruit Shoots. I did warn you.',
          anim: { do: 'brow', when: 'bg', who: 'geeza', ms: 700, cue: 'warn' } }
    ]),
    ending('end_rant', '🤯 Rant Unleashed', { geeza: 'deadpan', pike: 'rant', plonka: 'smug' }, 'train', [
      { t: 'On the train home, Pike rants for forty minutes. Self-checkouts. Deadlines. ASDA onions.',
          anim: [ { do: 'shake', when: 'bg', power: 's', cue: 'Deadlines' },
            { do: 'jump', when: 'bg', who: 'pike', h: 0.5, cue: 'ASDA' } ] },
      { s: 'stranger', t: '...You\'re right, you know.',
          anim: [ { do: 'look', when: 'bg', who: 'pike', at: 'right', ms: 200 },
            { do: 'nod', when: 'bg', who: 'geeza', ms: 700, cue: 'right' } ] },
      { s: 'pike', e: 'laugh', t: 'Rant is NOT over. I have new friend!',
          anim: { do: 'laugh', when: 'bg', who: 'pike', ms: 700 } }
    ]),
    ending('end_geeza', '🍺 Geeza Clocks Off', { geeza: 'bliss|pint', pike: 'happy', plonka: 'smug' }, 'bar', [
      { t: '11:15am. The pint was poured before Geeza walked in. The barman saw him coming from Birmingham.',
          anim: { do: 'ambient', when: 'bg', keep: true, actor: 'dave', action: 'brow', ms: 900, cue: 'barman' } },
      { s: 'geeza', e: 'bliss', t: 'Behaving starts Tuesday.',
          anim: [ { do: 'light', when: 'bg', level: 'spot:geeza', ms: 500 },
            { do: 'sigh', when: 'bg', who: 'geeza', ms: 700 },
            { do: 'light', when: 'bg', level: 'normal', ms: 400, cue: 'end' } ] }
    ]),
    ending('end_secret', '🤫 The Waiter Smiles', { geeza: 'deadpan', pike: 'shocked', plonka: 'shocked' }, 'table', [
      { s: 'waiter', t: '*stops, looks at Geeza* ...MOPED....',
          anim: [ { do: 'clip', name: 'waiterBeat', beat: 'enter', when: 'before' },
            { do: 'clip', name: 'waiterBeat', beat: 'talk', cue: 'MOPED' } ] },
      { t: 'And, for the first time in recorded history, he smiles.',
          anim: { do: 'clip', name: 'waiterBeat', beat: 'smile', cue: 'he smiles' } },
      { s: 'geeza', e: 'grin', t: 'Respect.',
          anim: [ { do: 'clip', name: 'waiterBeat', beat: 'leave' },
            { do: 'light', when: 'bg', level: 'normal', ms: 400 } ] }
    ])
  ));
})(window.Spooms);
