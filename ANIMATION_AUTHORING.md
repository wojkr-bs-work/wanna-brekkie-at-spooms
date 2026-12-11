# Animation authoring guide

How to make things move in *Wanna Brekkie at Spooms?* without breaking it. This is the practical companion to
[`ANIMATION_PLAN.md`](ANIMATION_PLAN.md) (the design and the reasons); where the two disagree, the code and this guide win.
The step catalogue below was generated from the live registries (`S.anim.steps.registry`, `S.rig.gestureNames()`, `S.fx`,
`S.table`, `S.ambient`, `S.scenes`), so it matches what the validator accepts.

## 1. Ground rules

- **Classic scripts, one global.** Everything hangs off `window.Spooms` (`S`). No modules, no build, no imports; the game must keep
  working by double-clicking `index.html` (`file://`). Do not use `fetch`, ES modules, `import()` or anything that needs a server.
  A new file is a `<script>` tag in `index.html` **and** in `tests/index.html` (same order; the Node runner reads the test page).
- **Everything animated goes through `S.anim`** (tween / js / after / seq / par / stagger / race) with a **scope**. That is what makes
  a tap skip it, a node change cancel it, reduced motion soften it, a hidden tab fast-forward it, and the manual clock drive it in
  tests. Never use bare `setTimeout`, `requestAnimationFrame` or `element.animate` for anything that belongs to a run.
- **Content is locked.** Story files may only gain presentational fields (`anim`, `cue`). No edits to `t`, `s`, `e`, `if`, `fx`, `set`,
  `choices`, `go` / `next`, card text, mini-game scoring, timers or results. The one thing that may move is a line-level `sfx` (it may be
  retimed into that line's `anim`). `node tests/tools/check-lock.js` and `tests/content.lock.test.js` enforce this. If you change
  content on purpose, regenerate the goldens (section 10) and say so in the commit.
- **Only `transform` and `opacity`** on HTML wrappers (`#camera`, `#shake`, `.slot`, `.mover`, `.breather`, fx sprites). SVG insides
  animate by writing attributes from the ticker. No layout reads inside animation code; positions come from stage space. No
  permanent `will-change`.

## 2. Adding `anim` to a story line

Any line, choice or node may carry `anim`: one step or an array (an array is a `seq`). Steps are objects (or shorthand strings).

```js
{ s: 'pike', e: 'laugh', t: 'I always go for British muffin! HA HA HA!',
  anim: [ { do: 'nudge', who: 'pike', at: 'geeza', times: 2, cue: 'HA HA' } ] }
```

### Fields every step understands

| Field | Meaning |
|---|---|
| `do` | The step name (see the catalogue). Required for the object form. |
| `who` | `'geeza' \| 'pike' \| 'plonka'` (or a speaker key the engine knows). |
| `when` | `'before'` runs and is awaited before the text types (tap skips it); `'with'` starts with the typewriter and holds the line until it ends or is skipped; `'after'` runs after the player taps past the text; `'bg'` never blocks and ends with the line. Defaults come from the step (`walk`, `enter`, `exit`, `scene`: before; `legacy`: bg; the rest: with). |
| `cue` | Ties the step to the typed text, see below. With a cue, `when` is only `'with'` or `'bg'`. |
| `delay` | ms to wait before the step starts (scaled with cue acceleration). |
| `ms` | Duration for steps that take one (gestures scale themselves to it). |
| `keep` | The handle survives the end of the line (and, for `sfx`, still fires once when skipped). |
| `if` | `function (state) -> bool`: skipped when false. |
| `motion: 'full'` | Run only at full motion (skipped in Calm / reduced). |

### Cues

`cue: 'word'` fires when the typewriter has typed the first occurrence of that substring (matched against the rendered text, after
`{name}` templating and with `*emphasis*` stripped); `cue: 0.5` at 50% of the line; `cue: 'end'` when typing finishes. A tap that
finishes the text fires every pending cue at once, in order, each at 35% of its `ms`. Typing speed is never changed (9 ms/char, 90 for
`big`), so cues on short lines land close together; use `{ do: 'wait', when: 'before' }` for a beat. A cue word that is not in the
line is a dev-mode warning (`#dev=`) and the step never runs.

### Shorthand strings

`'wait:300'`, `'sfx:crash'`, `'cam:shake'`, `'cam:reset'`, `'shake:m'`, `'flash:#fff'`, `'light:dim'`, `'scene:bar'`,
`'pike:laugh'` (= `{ do: 'laugh', who: 'pike' }`). Anything fancier needs the object form. A bare function is a `call` step.

### Real examples (from `js/story/`)

```js
// ch01 c1_pike: a gesture on a cue word, and a retimed thud that must survive fast taps (keep)
{ cast: { pike: 'nervous' }, t: '9:06. Pike arrives, trips over nothing, and apologises to it.',
  anim: [ { do: 'stumble', when: 'bg', who: 'pike', quiet: true, ms: 700, cue: 'trips' },
          { do: 'sfx', when: 'bg', sfx: 'thud', keep: true, cue: 'trips', delay: 1290 },
          { do: 'bow', when: 'bg', who: 'pike', ms: 700, cue: 'apologises' } ] }
// ch01 c1_plonka: a whole set-piece as one clip step, played before the text
{ scene: 'outside', cast: { geeza: null, pike: null, plonka: 'smug|ebike' }, t: '9:17. ...',
  anim: { do: 'clip', name: 'ebikeIn', when: 'before' } }
// ch00 c0_start: a node-level slow camera drift, and a sparkle on a cue word
anim: { do: 'cam', cmd: 'drift', on: 'sign', when: 'bg' }
{ do: 'fx', when: 'bg', kind: 'sparkle', at: 'sign', n: 5, cue: 'WeatherSpooms' }
// an arbitrary function, with a guard for reduced motion
{ do: 'call', when: 'bg', cue: 'glass bin', fn: function (ctx) { if (S.anim.motion !== 'full') return null; /* ... */ } }
```

Check yourself: `S.anim.steps.validate(S.story.nodes.c1_pike)` returns a list of problems (and `tests/story.anim.test.js` runs it for every node).

## 3. Step catalogue

`when` shows the default lane. All steps accept the common fields above.

**Structure and timing**

| `do` | Fields | Notes |
|---|---|---|
| `seq` / `par` | `all: [steps]` (array form of `anim` is a `seq`) | in order / together |
| `stagger` | `stagger: ms`, `all: [steps]` | each child starts `stagger` ms after the previous |
| `wait` | `ms` | a beat (`skippable: false` to hold) |
| `sfx` | `sfx: name`, `delay`, `keep` | non-`keep` sfx are dropped when skipped or when the tab is hidden; `keep` fires once |
| `call` | `fn(ctx) -> Handle \| Promise \| undefined` | escape hatch; `ctx = { scope, scale, bg }`, put work on `ctx.scope` |
| `jump` | `who` | the character hops (engine `jump`) |
| `legacy` | `who`, `cls`, `ms` | the old "toggle a CSS class on the slot" shape; bg |

**Stage** (`S.stage`)

| `do` | Fields | Notes |
|---|---|---|
| `cam` | `cmd: 'push' \| 'snap' \| 'drift' \| 'pan' \| 'shake' \| 'reset'`, `on` (a who, a part like `geeza.head`, or a scene mark), `zoom` 1..2, `ms`, `ease`, `keep` | `push` 1.12 over 900 ms; `snap` 1.25 / 120 ms; `drift` 1.03 / 4 s (use `bg`); `pan` 1.2 to a mark. Zoom is clamped to 1.35 portrait / 1.5 landscape. Reduced: no camera moves. |
| `shake` | `power: 's' \| 'm' \| 'l' \| px`, `ms` | vestibular: nothing in reduced motion. (With a `who`, `shake` is a head shake gesture.) |
| `flash` | `color`, `ms` | full-screen flash (reduced: a soft opacity pulse) |
| `light` | `level: 'normal' \| 'dim' \| 'night' \| 'spot:<who>'`, `ms` | persists in the saved stage state |
| `scene` | `scene`, `trans: 'cut' \| 'fade' \| 'wipe' \| 'iris' \| 'flashIn' \| 'flashOut'`, `ms`, `on` | a mid-line scene change; before |

Scenes: `table`, `bar`, `outside`, `hotel`, `xmas`, `xmasCrash`, `kitchen4am`, `train`, `town`. Each has named **marks** in stage space (an
800x450 box; `x` outside 0..800 is off-stage) usable as `at` / `to` / `on`: table `seatG seatK seatP bin door entry exit coffee kitchen
toilets lamp`; bar `counter dave taps pyjamas`; outside `door kerb sign bin pigeon`; hotel `buffet domes palm sign`; xmas `tree treeTop
banner buffet`; xmasCrash `tree legs crunch`; kitchen4am `microwave window counter shoe`; train `window board seats`; town `sign kerb
clock lamp ferry`. Every scene also has `door entry exit`.

**Characters** (`S.rig`)

| `do` | Fields | Notes |
|---|---|---|
| `walk` | `who`, `to` (mark / `home` / x), `style`, `ms` | before. Styles: `walk run shuffle waddle stumble ride` |
| `enter` / `exit` | `who`, `from` / `to` (`left right door fade below`), `style`, `ms`, `spec` (enter: `'smug\|ebike'`) | before. Reduced: a fade plus a 4% slide |
| `expr` | `who`, `e`, `ms` | morphs the face (never re-renders). Expressions: `neutral happy laugh grin shocked annoyed smug sniff nervous rant deadpan bliss sad confused lookL lookR grim` |
| `look` | `who`, `at` (who / mark / `null` to clear), `ms`, `head` | pupils (and head) toward a target |
| `pose` | `who`, `arms` (`'point'` + `at`, a pose name, or `{ L, R }`), `ms`, `keep` | arm pose; use `keep: true` for a pose that must hold past the line |
| `prop` | `who`, `prop`, `how: 'pop' \| 'swap' \| 'none' \| 'drop' \| 'throw' \| 'pass:<who>'`, `ms` | hand-held prop |
| `idle` | `who`, `mode: 'on' \| 'off' \| 'calm' \| 'busy'` | the personality idle scheduler |

**Gestures** (`do: '<name>', who, ...`; each also accepts `at`, `quiet`, `times`, `h`, `dir`, `how`, `n`, `side`, `ms`): `nudge`, `sniff`,
`point`, `shrug`, `jump`, `flinch`, `laugh`, `nod`, `shake` (head), `facepalm`, `stumble`, `lean`, `squash`, `heave`, `sigh`, `brow`,
`glasses`, `stickTap`, `bow`, `wave`, `count`, `tremble`, `shiver`. `at` takes `'player' \| 'bin' \| 'left' \| 'right' \| 'up' \| 'down' \|
'self' \| 'center' \| 'front' \| 'camera' \| 'none'`, a who, or a scene mark. `quiet: true` drops the gesture's own sound (use when the
story line's `sfx` already supplies it). Default lengths are in the `GESTURES` table in `js/rig.life.js` (`S.rig.GESTURES[name].ms`);
`ms` rescales a gesture to fit.

**Effects, items, ambient, clips**

| `do` | Fields | Notes |
|---|---|---|
| `fx` | `kind`, `at`, plus the emitter's options | `kind` is an emitter (`burst arcs arc particles trail drip steam spit tears sparkle stink question exclaim`) or a particle kind (`glass sachet bauble needle star sparkle crumb`). `at` is a who, `who.part` (`head face chest mouth handL handR feet earL earR`), `bin`, `bin.mouth`, `waiter.crate`, a mark or `{ x, y }`. Emitters are capped at 16 nodes. |
| `table` | `item` (`mugL mugR plate ketchup brown mayo tableNo monster ice rain`), `how: 'pop' \| 'topple' \| 'slide' \| 'rain' \| 'fill' \| 'remove'` | the table items on the front layer; item state is saved |
| `ambient` | `actor` (`dave pigeon crowd pensioners microwave door`), `action` | scene actors: dave `pour stop freeze drink brow wipe`, pyjamas `sip`, pigeon `peck walk look flutter return`, door `open close swing`, crowd `wave heads tail craig`, pensioners `enter wave leave`, microwave `ping check` |
| `clip` | `name`, plus the clip's own options | runs an async set-piece, see section 5. Clips: `moped xmasFlip ebikeIn ebikeOut duck ramsay monsterRitual fruitShoots waiterBeat` |

## 4. Gestures and the rig

A gesture is `def(name, { ms, red, uses }, function (rig, X, opts) -> Handle)` in `js/rig.life.js`. It writes to **offset layers** (one per
instance), so it adds to the walk cycle and to other gestures, and always restores the rest pose when it ends, is skipped or cancelled.
`uses` lists the channels it needs (`armL`, `armR`); a gesture waits for a walk that holds an arm, and an idle gives way to a gesture.
`red` is the reduced-motion class: `'skip'` (does nothing), `'min'` (keeps only the small informative parts) or `'keep'`. Helpers inside:
`tl(X, ms, fn(p))` (a timeline tween), `poseTo`, `wait`, `seq`, `par`, `sfxAt(X, ms, name, opts)`; always multiply durations by `X.T`.
To add one: write the `def(...)`, add it to a test in `tests/gestures.test.js` (rest pose restored after finish, skip and cancel), and
it becomes a step automatically (no registration needed).

Characters are built once as part trees (`data-part` nodes); nothing is ever re-rendered, so expression changes, blinks, mouth flaps
(driven by the typewriter), breathing and idles are all attribute writes. Idles are weighted per character (`IDLES` / `PERSONA`), run on
a seeded generator (`S.anim.seed(key)` for tests) and pause while the character talks, during `#mg` / `#title`, and in reduced motion.

## 5. Clips (set-pieces)

A clip is an async function on top of `S.anim`, registered in a file under `js/clips/` (add the script tag):

```js
S.clips.define('ebikeIn', async function (ctx, o) {
  ctx.label('start');
  await ctx.await(S.rig.enter('plonka', { from: o.from || 'right', style: 'ride', ms: o.ms || 1600, scope: ctx.scope, bg: false }));
  ctx.label('end');
}, { prepare: function () { /* optional: runs when the line's cast is placed under a scene wipe */ } });
```

Use it from a line as `{ do: 'clip', name: 'ebikeIn', when: 'before', ...opts }`, or make it an event so the story keeps writing
`{ event: 'moped' }`: `S.events.moped = S.clips.asEvent('moped')`. Tests and the console run it with `S.clips.run(name, opts, { scope })`
(returns `{ promise, skipTo(label), skip(), cancel(), at(label), done }`).

`ctx` API: `scope`, `opts`, `alive()`, `skipping()`, `reduced()`, `rand`, `stage`, `fx` (S.fx bound to the clip scope); timing: `wait(ms)` /
`sleep(ms)` (a handle / a promise), `seq par stagger call`, `run(step)`, `await(handle)`; labels: `label(name)`, `at(name)`, `reached`, `skipTo(name)`;
`cleanup(fn)` (runs only if the clip is cancelled); stage and cast: `sfx(name, { keep, delay })`, `cam`, `light`, `shake`, `flash`, `expr`,
`look`, `gesture(who, name, o)`, `jump`, `rig(who)`, `actor(name)` (the waiter: `enter exit walk gesture expr look`), `cast()`;
dialogue: `say({ s, e, t, big })` and `choose(options, cb)` (both return promises).

Rules for a clip:

1. **Check `ctx.alive()` after every `await`** (the node may have changed) and `return` if false.
2. **Everything lives on `ctx.scope`.** A tap skips, unless the clip is defined with `{ unskippable: true }` like `moped`, which ignores taps until it shows a line (a skip means everything running finishes, later waits are instant until something blocks);
   leaving the node cancels the scope, so nodes, handles and WAAPI animations all go.
3. **Skip semantics:** a non-`keep` `ctx.sfx` not yet fired is dropped on skip; mark the beat that matters (`crash`, `thud`) `keep: true`.
4. **Label the consistent states** (`start`, `impact`, `look`, `end`); the tests skip to every label and assert nothing is left behind.
5. **Follow the set-piece policy**: define the clip with `{ setPiece: true }` (`S.clips.define(name, fn, { setPiece: true })`) and read `ctx.gentle()`
   (true only for Calm mode On); in `'gentle'` keep the core motion (bottles still fly, Plonka still spins) and leave out shake, camera zoom,
   flash and trails. Do not mark the core tweens `vestibular`. See section 7.
6. A clip that has to hide something between a scene wipe and its own start does it with `meta.prepare` (see `ebikeIn`: it adds
   `.await-enter` to the slot; `S.rig.enter` lifts it; `S.engine.go/stop` clear any leftovers).

## 6. Effects, table items and ambient actors

- **`S.fx`**: `S.fx.burst({ at, text, color })` (the CRASH! star; smaller and tucked up-left of its target on portrait phones),
  `arcs({ from, to, n, stagger, ms, spin, item, onLand })` (flying bottles, baubles, toast, cubes, sachets), `particles({ at, kind, n })`,
  `trail`, `drip`, `steam({ at, color, n, rise })`, `spit`, `tears`, `sparkle`, `stink`, `question`, `exclaim`. Pass `scope` (clips use
  `ctx.fx`, which is pre-bound) so every node is adopted and cleaned up. Mini-game overlays pass `host` (the `#mg` element) and pixel
  `at: { sx, sy }`.
- **Table items** live in `#table-front`, are redrawn from `S.state.stage.items`, and change with the `table` step (`S.table.run(item, how, { scope })`).
  To add one: draw it in `S.scenes` `tableItems` with a `data-item` group, add its name to `ITEM_NAMES`, give it a `how` in `js/clips/setpieces.js`.
- **Ambient** is per scene: `ambient: [{ id, css: '.a-lamp', vest, when, sched, every, ... }]` in `js/scenes.js`, priority-ordered; `js/ambient.js` starts as
  many as the device budget allows (12 phone, 20 desktop, 8 low-end), dropping from the tail. The keyframes live in `css/style.css` under
  `.amb-on`; looping vestibular ones carry `vest: true` and are dropped in reduced motion. Scene actors (Dave, the pigeon, the crowd ...)
  are `ACTORS.<name>` objects with methods returning handles; reach them with `S.ambient.actor(name).do(action, opts)` or the `ambient` step.
  At rest (no ambient, no stylesheet) every scene must draw exactly as the vendored v1 (`tests/ambient.test.js` compares pixels).

## 7. Motion levels: reduced motion and Calm mode

`S.anim.motion` is `'full'`, `'reduced'` or (tests and `#dev={"still":true}` only) `'off'`. The player's setting is `S.meta.motion`:
`'auto'` follows the OS `prefers-reduced-motion`, `'reduced'` is **Calm mode On**, `'full'` is **Off** (forces full motion even if the OS asks for
less). The title screen has the three-way "Calm mode" control (Auto / On / Off) and a "Voices" checkbox; changes are saved with
`S.saveMeta()` and applied live through `S.anim.refreshMotion()` (it toggles `html.motion-reduced`). To override in code or tests:
`S.anim.motion = 'reduced'` (set `null` to hand control back).

**Set-pieces ignore the OS setting.** The big gags (MOPED, the Christmas-tree flip) follow `S.anim.setPieceMotion()` instead of the global level:
`'full'` when Calm mode is Auto or Off (even if the OS asks for reduced motion, as the game always played them before), `'gentle'` only when the
player chose Calm mode **On**, `'off'` in still mode (instant). A clip defined with `{ setPiece: true }` runs inside `S.anim.piece(mode)`, so
`S.anim.motion` reads `'full'` for its whole lifetime (walks, arcs, particles, sounds, the burst CSS) and goes back to the global level when the
clip ends; `ctx.gentle()` tells it to drop shake, zoom, flash and trails. Ambient loops, idles and everything else keep following the global
level. Tests simulate the OS setting with `S.anim.debug.forceOSReduced(true)` (with `S.anim.motion = null` and `S.meta.motion = 'auto'`).

What reduced means (everything except set-pieces): **off** are camera moves, shakes, flashes (beyond a soft opacity pulse of at most 0.35), parallax and sways, walk cycles
(enter / exit become fades plus a 4% slide), flips, arcs (fades at the target), confetti, looping ambient. **Kept** are blinks, mouth flaps,
expression morphs, `look`, opacity fades, HUD pops, the HUD count and stamp (a fade), and a one-cycle `nod`. Concretely, when you write
something new: (a) read `S.anim.motion` (or `ctx.reduced()`) and branch, (b) mark vestibular tweens `vestibular: true` (they complete
instantly in reduced), (c) give looping CSS the `.ambient-loop` or `.vestibular` class (the scoped rule
`html.motion-reduced .ambient-loop, html.motion-reduced .vestibular { animation: none }` handles them).

## 8. Pacing rules (R8)

The five-minute cut must stay five minutes. `with` gestures <= 700 ms; `before` steps <= 1200 ms except set-pieces; no line gets a
two-second dance; prefer `bg` for anything subtle; use cues rather than stacking steps at the start of a line. Typing speed is never
changed. `tests/story.anim.test.js` asserts the gesture and `before` limits above, that every `anim` validates and every cue finds its word, and
plays the story at fast-tap speed, requiring the playthrough time to stay within +10% of the unchoreographed one.

## 9. Audio

`S.audio.play(name, { vol, rate, when })`: `vol` and `rate` multiply level and pitch, `when` is a start offset in seconds (use it to schedule a
burst sample-accurately; the old callers are unchanged). Sfx steps are timeline items: on skip, non-`keep` ones are dropped and `keep` ones fire
once; in a hidden tab only `keep` ones play. Optional **voice blips**: when `S.meta.voices` is true (default false; the "Voices" checkbox on the title),
`S.audio.voice(who)` plays a quiet per-speaker blip (Pike 520 Hz, Plonka 300, Geeza 220) on each open-mouth flap, rate-limited to one per 90 ms.

## 10. Testing

- **Manual clock**: `S.anim.clock.manual(true)`, then `await S.anim.clock.advance(ms)` runs timers, tweens and WAAPI deterministically.
  Pair it with `S.anim.debug.forceVisible(true)` (a hidden pane makes the core think the tab is hidden and fast-forward everything),
  `S.anim.motion = 'full'`, `S.anim.seed('name')` (seeded randomness) and `S.rig.idleEnabled = false` to silence idles. `S.anim.debug.live()`
  lists unsettled handles, `.waapi()` the tracked WAAPI animations, `.ticker()` the JS tweens (HUD handles are marked `ui` and left out).
- **Tests page**: open `tests/index.html` (or serve the repo and visit `/tests/`). `window.__TESTS__ = { passed, failed, done, failures }`;
  it takes about a minute. The harness forces full motion and a visible tab around each test. Add `tests/<name>.test.js` and a script tag.
- **Node runner**: `node tests/tools/run-node.js` runs the same suite on a stub DOM (no WAAPI, no layout); suites that need a real DOM
  guard on `typeof document.createElementNS` and skip. **Lock**: `node tests/tools/check-lock.js` (must pass); to change goldens on purpose:
  `node tests/tools/snapshot-story.js` and `node tests/tools/minigame-consts.js`.
- **`#dev` hash** (`index.html#dev={...}`, valid JSON): `node` (jump to a story node, default `c1_table`), `flags`, `scene`, `cast`, `moped: true`
  (play the MOPED clip), `event` (any `S.events` name), `still: true` (motion `off`, CSS animations disabled: static screenshots), `perf: true`
  (overlay: frame p50 / p90 / max, `document.getAnimations()`, ticker tweens, SVG node count, ambient counts and budget).
- **Shots**: `tests/shots/mg-shot.html?g=menu|menuGenius|rant|sniff|spill` renders a mini-game at a frozen frame on the manual clock; the `.jpg`
  and `.png` files next to it are the reference frames. For story frames, jump with `#dev`, set the manual clock, advance, screenshot.
  `dev/rig.html` is the character playground. `tests/PERF.md` explains the perf overlay and records counts.
- **The browser pane caches scripts aggressively**: before trusting a run, `fetch(url, { cache: 'reload' })` for every script and CSS in the page, then reload.
- Cheap regression assertions to copy: no handles or nodes left after `E.stop()` (`A.debug.live().length === 0`, `#fx` empty), skip lands on
  a label state, cues find their words, reduced motion produces no `vestibular` tweens.

## 11. Checklist before you commit

1. `node --check` on every JS file you touched; `node tests/tools/run-node.js`; `node tests/tools/check-lock.js`.
2. `tests/index.html` all green in a real browser.
3. Skim your change at 390 px wide (a phone) and with Calm mode On.
4. Nothing under `js/story/` changed except `anim` / `cue`.
5. `index.html` still opens from `file://` (no new network or module use).
