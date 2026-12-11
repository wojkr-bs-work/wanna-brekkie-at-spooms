/* Short version. Chapter 0: the table number. */
(function (S) {
  'use strict';
  S.story.add([
    {
      id: 'c0_start',
      scene: 'outside',
      cast: {},
      anim: { do: 'cam', cmd: 'drift', on: 'sign', when: 'bg' },
      lines: [
        { t: 'Birmingham. Saturday, 9am. WeatherSpooms.',
            anim: { do: 'fx', when: 'bg', kind: 'sparkle', at: 'sign', n: 5, cue: 'WeatherSpooms' } },
        { t: 'Every Saturday, three old Seaview Royal Hotel colleagues meet here for breakfast. Today, {name} joins them. The app wants a table number.',
            anim: { do: 'ambient', actor: 'pigeon', action: 'look', when: 'bg', keep: true } }
      ],
      choices: [
        { t: 'Table 7.', set: { table: 7 }, go: 'c0_table' },
        { t: 'Table 42.', set: { table: 42 }, go: 'c0_table' },
        { t: 'Table 69. Obviously.', set: { table: 69 }, fx: { shock: 8 }, go: 'c0_table' }
      ]
    },
    {
      id: 'c0_table',
      lines: [
        { if: function (s) { return s.flags.table === 69; }, t: '*Nice.* Plonka is going to love you.',
            anim: { do: 'fx', when: 'bg', kind: 'sparkle', at: 'sign', n: 6, color: '#ffd23f', cue: 'Nice' } },
        { t: 'Table {table}: next to the glass bin. It\'s *always* next to the glass bin.',
            anim: { do: 'call', when: 'bg', cue: 'glass bin', fn: function (ctx) {
              var A = S.anim, g = document.querySelector('#scene g[transform^="translate(486 380)"]');
              if (!g || A.motion !== 'full') return null;
              return A.js(function (p) {
                var r = 7 * Math.sin(p * Math.PI * 4) * (1 - p);
                g.setAttribute('transform', 'translate(486 380) scale(.55)' + (p < 1 ? ' rotate(' + r.toFixed(2) + ' 45 112)' : ''));
              }, { ms: 600, ease: 'linear', scope: ctx.scope, bg: true, label: 'bin-wobble' });
            } } }
      ],
      next: 'c1_start'
    }
  ]);
})(window.Spooms);
