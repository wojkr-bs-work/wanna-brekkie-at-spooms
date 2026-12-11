# Animation Engine Upgrade: Implementation Plan

*Wanna Brekkie at Spooms?* · branch cut from `5min_branch` @ `59a14cb` · plan only, no game code changed

> **Goal:** make the game feel alive. Characters breathe, blink, glance, fidget and talk with moving mouths. Expressions morph instead of popping. People walk on and off. The camera pushes in on a punchline and shakes on a crash. Scenes have weather, steam, swaying lamps and pub-goers. Set-pieces (MOPED, the Christmas-tree flip, the duck) are authored as timelines, not hand-coded one-offs. All of it skippable with a tap, cancellable with the engine's `token`, deterministic under test, kind to phones, and still opened by double-clicking `index.html`.

## Implementation status

All ten phases are implemented on this branch. The rest of this document is the original plan and is kept as written; where code and plan
differ, the code and [`ANIMATION_AUTHORING.md`](ANIMATION_AUTHORING.md) are the reference.

| Phase | Shipped |
|---|---|
| 0 | Test harness (`tests/`), content lock with goldens, the vendored v1 renderer, the `#dev` perf overlay |
| 1 | `S.anim` (clock, scopes, handles, tweens, ticker, motion level, hidden-tab policy), the step registry and validator, the engine on scopes; MOPED and the flip ported |
| 2 | `S.stage`: stage space and marks, camera, shake, light, flash, scene transitions |
| 3 | `S.chars` part builders and `S.rig`: morphing expressions, blink, breathing, mouth flaps driven by the typewriter, glances |
| 4 | Locomotion (walk, run, waddle, shuffle, stumble, ride), 23 gestures, personality idles, the character steps |
| 5 | `S.fx` and `S.clips`: MOPED, the Christmas-tree flip, e-bike in and out, duck, Ramsay, Monster ritual, Fruit Shoots, waiter beat; the waiter actor; table items |
| 6 | `S.ambient`: budgeted scene loops, scheduled one-shots, scene actors (Dave, pigeon, crowd, pensioners, microwave, door), hotel tiles as patterns |
| 7 | The story choreography pass over every chapter and ending (`anim` / `cue` only; the content lock passes) |
| 8 | Mini-game presentation: live mini rigs, Pike's face in Rant Stopper, the Hannibal Sniff trail and tint, Don't Spill It's walking Pike, the shared `S.mgkit` |
| 9 | `S.audio.play(name, { when })` and optional voice blips (`S.meta.voices`); Calm mode (Auto / On / Off) and Voices on the title screen; HUD count-ups and the MOPED stamp; polish fixes (ear steam anchored to the face, smaller CRASH! burst on phones, `c1_pike` thud is a `keep` sfx, no flash of Plonka at rest before the e-bike); the perf pass (`tests/PERF.md`); `ANIMATION_AUTHORING.md` |

**Set-piece motion policy (post-Phase 9 fix).** The OS "reduce motion" setting used to turn MOPED and the Christmas-tree flip into their reduced
variants (one fading bottle, a fading Plonka). The set-pieces now follow `S.anim.setPieceMotion()`: `'full'` for Calm mode Auto / Off whatever the OS
says, `'gentle'` only for Calm mode On (bottles still arc, Plonka still spins, but no shake, zoom, flash or trail), `'off'` in still mode.
MOPED also got a small CRASH! burst over the waiter's head and two slow single-bottle drops after the throw; the flip shows the comic text only
after the spin; the `c1_start` intro bursts play one by one ("MORNING, GEEZA!", a 1 s pause, "HELLO"). See `ANIMATION_AUTHORING.md` section 7.

**Known deviations and leftovers**

- Dave (the bar scene) is cropped on portrait phones: the stage uses `xMidYMax slice`, so a narrow viewport crops the sides of the 800x450 scene.
- Props the plan asked for that are only approximated in Phase 7: Plonka's phone, the toast drop and the tongs drop.
- The `clink` sfx was left out of the story choreography.
- The pub crowd (and its ambient) exists only in the table scene; other scenes have their own, smaller loops.
- Real-phone frame times are **not measured** (`tests/PERF.md`: pending, owner to measure); animation counts were measured on the manual clock and are inside the section 11.3 budgets.
- Mini-games keep their own `setInterval` timers (unchanged logic, C5), so a hidden tab still distorts them as before.
- The Rant Stopper header comment ("30 seconds") versus `DURATION` 20 mismatch (section 16) is deliberately left alone.
- `will-change` is not used anywhere (no permanent layers); add it only if a real phone shows a first-frame hitch.

The user asked for no questions in the planning session, so every open decision is made here and logged in **§14 Decision log** with the reasoning and the rejected alternatives. Anything an implementer disagrees with should be changed there first, so the log stays the source of truth.

---

## Contents

1. [Constraints (non-negotiable)](#1-constraints-non-negotiable)
2. [Current-state audit](#2-current-state-audit)
3. [Target architecture](#3-target-architecture)
4. [Animation core: `S.anim`](#4-animation-core-sanim)
5. [Declarative step format (story lines)](#5-declarative-step-format-story-lines)
6. [Engine integration](#6-engine-integration)
7. [Character rig](#7-character-rig)
8. [Scene life, camera, lighting and transitions](#8-scene-life-camera-lighting-and-transitions)
9. [Converting the set-pieces and mini-games](#9-converting-the-set-pieces-and-mini-games)
10. [Story choreography pass (per chapter)](#10-story-choreography-pass-per-chapter)
11. [Cross-cutting: audio, reduced motion, performance, save/resume, hidden tabs](#11-cross-cutting-concerns)
12. [Testing strategy](#12-testing-strategy)
13. [Phased rollout, file-by-file changes and effort](#13-phased-rollout)
14. [Decision log](#14-decision-log)
15. [Risks and mitigations](#15-risks-and-mitigations)
16. [Appendix: observations found while auditing (not fixed)](#16-appendix-observations-found-while-auditing-not-fixed)

---

## 1. Constraints (non-negotiable)

| # | Constraint | What it means for this plan |
|---|---|---|
| C1 | Plain HTML/CSS/JS, no build step, no ES modules | Every new file is a classic `<script>` that does `window.Spooms = window.Spooms || {}; (function (S) { 'use strict'; ... })(window.Spooms);`. No `import`, no bundler, no npm runtime dependency. `async/await` is fine: `engine.js` already uses it. |
| C2 | Works from `file://` by double-click | No `fetch()` of local JSON/SVG, no workers loaded from files, no `<link rel=modulepreload>`. All art stays as JS-built SVG strings. Fonts may keep loading from Google Fonts with the existing fallbacks. |
| C3 | Everything on `window.Spooms` | New namespaces: `S.anim`, `S.rig`, `S.stage`, `S.ambient`, `S.fx`, `S.clips`. No other globals. |
| C4 | Mobile-first | Portrait phone (360–430 px wide, stage about 46dvh tall) is the primary target. Landscape and desktop must still look right; the `#app` max-width stays 760 px. |
| C5 | Story content and stat balance unchanged | No edits to any line's `t`, `s`, `e`, `if`, `fx`, `set`, `choices`, `go`/`next`, card text, mini-game scoring, timers or result effects. Story files only *gain* presentational fields (`anim`, `cue`). The one presentational field that may *move* is a line-level `sfx`: it can be retimed into that line's `anim` timeline (same sound, same line). This is enforced by a test (§12.4). |
| C6 | Saves keep working | `spooms.save.v1` saves made before the upgrade must load. New snapshot fields are optional. |
| C7 | Never break the game for an animation | Same rule as `S.audio.play`: every animation call is wrapped so a thrown error logs once and the step resolves. A missing part, clip or mark degrades to "no animation", never a stuck line. |

---

## 2. Current-state audit

### 2.1 What animates today

| Thing | Where | Technique | Notes |
|---|---|---|---|
| Character enter / exit | `.slot.enter svg`, `.slot.exit svg` (`style.css`) toggled by `setCast` | CSS keyframes, class toggle with `void offsetWidth` reflow restart | Enter always slides from the right (`translateX(70%)`), whatever the story says. The exit uses an untracked `setTimeout(320)`. |
| Talking bob | `.slot.talking svg` | Infinite CSS keyframe `bob` (0.3 s alternate) | The whole body bobs. The mouth never moves. |
| Jump | `.slot.jump svg` via `engine.jump()` | CSS keyframe + `setTimeout(650)` | Only used by the MOPED and flip events. |
| Flip class | `.slot.flip svg` keyframes | CSS | **Dead code**: nothing adds `flip` now that `xmasFlip.js` exists. |
| Line `anim` field | `applyCommon` in `engine.js` | `{ who, cls, ms }` class toggle | Not used by any story file on this branch. |
| Stat meters | `hud.js`, `.stat .bar i` width transition, `.pop`, `.flash` | CSS transition and keyframes | Width transition triggers layout (not compositor-only), but it is tiny. |
| Choice buttons | `.choice` `rise` keyframe, staggered with `nth-child` delays | CSS | Fine. |
| Card | `#card` `fade` | CSS | Fine. |
| MOPED bottle crash | `js/moped.js` | WAAPI (`element.animate`) + `sleep()` + `getBoundingClientRect` | Hand-sequenced with sleeps (250, 470, 550, 450, 450 ms). Waiter is a static SVG sliding in. Six bottles on random arcs. Stage shake. Re-renders all three characters twice (`setExpr` to shocked, then to "the look"). |
| Christmas-tree flip | `js/xmasFlip.js` | WAAPI keyframes on the slot's `<svg>`, three "ghost" clones via `svg.outerHTML`, debris `div`s, impact flash, tree shake | Hand-built 117-line event. Works well, but nothing in it can be reused. |
| Mini-games | `js/minigames/*.js` | `setInterval` loops writing `style.width` / `transform` / `textContent`. The Rant Stopper face re-renders the full Pike SVG into an 84×84 viewBox. | Visual feedback is mostly emoji (`☕🫗`, `👃`, `🚶`). |
| Flashback look | `#stage.flashback` | CSS `filter: sepia() saturate() brightness()` on `#scene` and `#cast`, plus an inset `box-shadow` vignette | Static. Switches instantly. |
| Title screen | `main.js` | `.title-box` `rise` | The outside scene is static. |

### 2.2 What is static

- **Faces.** Expressions are `EX[expr]` lookups that produce a whole new SVG string. No blinking, no glances, no mouth movement while talking.
- **Bodies.** Arm poses (`down`, `raised`, `hold`, `menu`, `bike`, `beak`, `flap`) are fixed 3-point polylines chosen at draw time. Nothing moves between poses.
- **Scenes.** All seven backgrounds (`table`, `bar`, `outside`, `hotel`, `xmas`/`xmasCrash`, `kitchen4am`, `train`, `town`×3) are single static SVG strings. Lamps, Dave the barman, Pyjama Man, the pigeon, the Manchester rain streaks, the microwave glow and the train windows are all painted on.
- **Scene changes.** `setScene` swaps `innerHTML` with a hard cut. Flashback in and out is a hard cut plus an instant filter.
- **Table items.** `tableItems()` is drawn once per scene. The Monster can, mugs and sauces never move, even when the story says Pike knocks the brown sauce over.
- **Camera.** None. The stage never zooms or pans; only the MOPED and flip shake it.

### 2.3 Pain points

1. **A full re-render on every expression change kills transitions.** `setCast` → `slot.innerHTML = S.chars.draw(name, spec)` replaces about 60–90 SVG nodes per character on every `e:` field. Any running animation on the old nodes dies, the new face pops in, and there is nothing to tween between. The MOPED event alone does this about a dozen times (11 `setExpr` calls). This is the root blocker for idle life and morphing.
2. **Set-pieces are one-off event files.** `moped.js` and `xmasFlip.js` each reinvent the same things: arc flights, bursts, shakes, cleanup, token checks and coordinate measuring. None of it is reusable for the e-bike arrival, the duck or the Ramsay rant.
3. **No timeline.** Sequencing is `await sleep(ms)` and `setTimeout`. You can't skip to the end, seek, scale time, test deterministically or know what is still running. Some timers (`setCast` exit, `jump`, the burst removal, the flip's `squeak` `setTimeout`) are not tied to the token at all.
4. **A mix of CSS and WAAPI with no rule.** The same `<svg>` element's `transform` is fought over by CSS classes (`enter`, `talking`, `jump`) and WAAPI (the flip). Whichever wins last overwrites the others. `xmasFlip` has to `classList.remove('talking','enter','jump')` defensively.
5. **Layout reads in the middle of animations.** `getBoundingClientRect()` on the stage, slots, bin and tree at runtime (MOPED, flip). It works, but it depends on layout and window size, which makes positions non-deterministic in tests.
6. **Hidden-pane throttling.** The typewriter is `setTimeout(step, 9)` per character. In a background tab (and in the Claude desktop preview pane when hidden), timers are clamped to ≥1 s, so a 100-character line takes over a minute and `sleep()`-sequenced events stall. WAAPI `finished` promises also wait for the next rendering opportunity. Today a hidden tab makes the game look frozen.
7. **Reduced motion is a blunt global kill.** `@media (prefers-reduced-motion: reduce) { * { animation-duration: .01ms !important ... } }` affects CSS only. The WAAPI-driven MOPED and flip still fly at full motion.
8. **Cloning with `outerHTML`.** The flip ghosts duplicate the slot's SVG. That is harmless today, but once the rig has ids or `<clipPath id>`s, clones would create duplicate ids.
9. **No save story for animation state.** That's fine today because nothing persists. Once characters can walk to marks or hold props mid-scene, the snapshot needs a rule (§11.5).
10. **Dev still mode is CSS-only.** `#dev={"still":true}` disables CSS animations, but WAAPI ones keep running, so screenshots of the MOPED cannot be frozen.

### 2.4 What is good and must be kept

- The **node snapshot** model (`S.state.node/scene/cast` saved at the start of each node; "everything inside a node is replayable from here").
- The **token** cancellation idea. It just needs to reach every timer and animation.
- **Spec strings** `"expr|prop"` as the cast's persisted truth. They are compact, human-readable and already saved.
- **Code-drawn SVG**, which scales crisply, needs no assets and works on `file://`.
- **Synth SFX**, which can be fired at exact timeline moments.

---

## 3. Target architecture

### 3.1 Layers

```
 story/*.js  ── lines with  t / s / e / cast / scene / fx / sfx / event  +  NEW: anim, cue
     │
 engine.js   ── runs nodes; owns token → NEW: owns a Scope per run; typewriter is clock-based
     │             emits talk start/stop + text cues; resolves `anim` steps through S.anim.steps
     │
 anim/steps.js ── step registry: walk, enter, exit, gesture, look, expr, prop, cam, shake,
     │             flash, fx, sfx, wait, scene, clip, par, seq, stagger ...
     │
 ┌───┴──────────────┬──────────────────┬─────────────────┬─────────────────┐
 rig.js            stage.js           ambient.js         fx.js            clips/*.js
 characters as     camera/shake       scene loops        bursts, arcs,    set-pieces as
 part trees,       wrappers, marks,   (CSS keyframes)    debris, trails,  timelines
 morph, idles,     transitions,                          particles        (moped, xmasFlip,
 talk, walk        stage space                                            ebike, duck, ...)
 └───┬──────────────┴──────────────────┴─────────────────┴─────────────────┘
     │
 anim/core.js ── S.anim: clock, Scope, tween (WAAPI wrapper + JS ticker), seq/par,
                 skip/finish, cancel, wait, motion level, visibility policy, seeded rand
     │
 Web Animations API (HTML wrappers, compositor)  +  one rAF ticker (SVG attributes / path morphs)
```

### 3.2 Script load order (index.html)

```html
<script src="js/state.js"></script>
<script src="js/audio.js"></script>
<script src="js/anim/core.js"></script>      <!-- NEW: S.anim -->
<script src="js/characters.js"></script>     <!-- refactored: part builders + legacy S.chars.draw -->
<script src="js/rig.js"></script>            <!-- NEW: S.rig -->
<script src="js/scenes.js"></script>         <!-- gains layers, marks, ambient specs -->
<script src="js/stage.js"></script>          <!-- NEW: S.stage (camera, marks, transitions) -->
<script src="js/ambient.js"></script>        <!-- NEW: S.ambient -->
<script src="js/fx.js"></script>             <!-- NEW: S.fx -->
<script src="js/hud.js"></script>
<script src="js/anim/steps.js"></script>     <!-- NEW: step registry (needs rig/stage/fx) -->
<script src="js/engine.js"></script>
<script src="js/clips/moped.js"></script>    <!-- moved + rewritten from js/moped.js -->
<script src="js/clips/xmasFlip.js"></script> <!-- moved + rewritten from js/xmasFlip.js -->
<script src="js/clips/setpieces.js"></script><!-- NEW: ebike, duck, ramsay, monster, fruitShoots ... -->
<script src="js/minigames/menuHunt.js"></script>
... (rest unchanged) ...
<script src="js/main.js"></script>
```

Rule: a file may only call into files loaded **before** it at load time; calls into later files happen only inside functions run after `main.js` boots (as today with `S.hud`/`S.engine`).

### 3.3 Stage DOM (new wrappers)

```html
<main id="stage" aria-label="Scene">
  <div id="camera">                <!-- zoom / pan (WAAPI on transform) -->
    <div id="shake">               <!-- shake only (WAAPI, composite-free) -->
      <div id="scene"></div>       <!-- current scene; during transitions, a second .scene-layer sits here -->
      <div id="fx-back"></div>
      <div id="cast">
        <div class="slot" data-c="geeza"><div class="mover"><div class="breather"><svg class="rig">…</svg></div></div></div>
        …
      </div>
      <div id="table-front" hidden>…</div>
      <div id="bin" hidden></div>
      <div id="fx"></div>
    </div>
  </div>
  <div id="grade"></div>           <!-- lighting: flash, dim, sepia tint, vignette (outside the camera, so it doesn't zoom) -->
  <div id="transition"></div>      <!-- wipe / iris masks -->
  <div id="card" hidden></div>     <!-- stays outside the camera so cards never zoom or shake -->
</main>
```

**Ownership rule (fixes pain point 4):** every animated property has exactly one owner element.

| Element | Property | Owner |
|---|---|---|
| `#camera` | `transform` | `S.stage.cam` |
| `#shake` | `transform` | `S.stage.shake` |
| `.slot` | `transform` (x position on stage), `z-index` | `S.rig.walk / enter / exit` |
| `.mover` | `transform` (jump, flinch, lean, squash, waddle sway) | gesture steps |
| `.breather` | `transform` (breathing, talk bob) | idle loop (CSS) and talk bob (CSS class) |
| `svg.rig` inner parts | SVG `transform` / `d` attributes | the rig's JS ticker |
| `#grade` | `opacity`, `background`, `backdrop-filter` (none by default) | lighting steps |

---

## 4. Animation core: `S.anim`

File: `js/anim/core.js` (estimated 450–550 lines). No dependencies except `S.meta`.

### 4.1 Clock

```js
S.anim.clock = {
  now(),            // ms; real mode: performance.now(); manual mode: virtual time
  manual(on),       // test mode: freezes real time; WAAPI animations created through S.anim are paused and seeked
  advance(ms),      // manual mode only: moves virtual time, seeks every live animation, fires due timers, runs ticker once
  rate              // global time scale (1 = normal). Debug: 0.25 for slow-mo inspection. Applied to every duration.
};
```

- **Real mode:** durations are wall-clock. Timers use `setTimeout` but **check elapsed time with `clock.now()`**, so throttling only delays and never distorts. Late timers fire immediately with correct state.
- **Manual mode:** `S.anim.tween()` creates WAAPI animations and immediately `.pause()`s them. `advance(ms)` sets `currentTime` on each one. `S.anim.wait()` registers on the virtual timer queue. The ticker runs once per `advance` step (advance splits into ≤16 ms sub-steps so JS tweens and timers interleave correctly).
- CSS ambient loops are reached via `document.getAnimations()` in manual mode (pause plus seek), so screenshots are fully frozen (fixes pain point 10).

### 4.2 Scope (cancellation tied to the engine token)

```js
var scope = S.anim.scope(label);   // e.g. 'node:c2_moped#17'
scope.alive                         // false after cancel()
scope.track(handle)                 // registers an animation/timer/tween handle
scope.adopt(domNode)                // temporary DOM (bottles, bursts, ghosts) removed on cancel/end
scope.child(label)                  // nested scope (one per line, one per clip); cancel propagates down
scope.skip()                        // finish every skippable tracked handle NOW (jump to end state)
scope.cancel()                      // stop everything, remove adopted nodes, resolve pending promises with {cancelled:true}
scope.end()                         // normal completion: remove adopted nodes that are flagged `transient`
```

- The engine creates **one root scope per `run()` token** (`go`, `resume`, `stop` cancel the previous root). Each line gets a child scope, and each clip invoked from a line gets a grandchild.
- **Promises never reject on cancel.** They resolve with `{ cancelled: true }`. That removes the `try { await a.finished } catch (e) {}` noise in today's events. Callers keep the existing pattern `if (!ctx.alive) return;` (the scope equivalent of `my !== E.token()`).
- Ambient loops are owned by a **scene scope** (lives until the scene changes), and idles by a **rig scope** (lives as long as the character is on stage). Neither is cancelled by line changes.

### 4.3 Handles: one shape for everything

Every running thing (WAAPI animation, JS tween, timer, group) is a **Handle**:

```js
{ finished: Promise<{cancelled?:true, skipped?:true}>, finish(), cancel(), skippable: true, label: 'pike.walk' }
```

`S.anim.tween(target, keyframes, opts)` is the WAAPI path:

```js
S.anim.tween(el, [{ transform: 'translateX(0)' }, { transform: 'translateX(40%)' }],
  { ms: 600, ease: 'out', delay: 0, fill: 'forwards', commit: true, scope: ctx, label: 'walk' });
```

- `ease` accepts names from a small table (`linear`, `in`, `out`, `inOut`, `back`, `overshoot`, `snap`, `spring`), mapped to cubic-beziers. `spring` is precomputed into a `linear()` easing string where supported (`CSS.supports('animation-timing-function', 'linear(0, 1)')`), else falls back to `overshoot`.
- **`commit: true`** (the default for anything that changes lasting state) calls `animation.commitStyles()` then `cancel()` on finish, so the end state is an inline style and no "forwards" fills pile up. That avoids the fill-mode memory leak and composite-order surprises.
- `ms` is multiplied by `clock.rate` and by the motion factor (§11.2).

`S.anim.js(fn, opts)` is the JS-ticker path for SVG attributes and path morphs:

```js
S.anim.js(function (p /* eased 0..1 */) { mouthPath.setAttribute('d', lerpPath(a, b, p)); }, { ms: 180, ease: 'out', scope: ctx });
```

- **One `requestAnimationFrame` loop** for the whole game, and only while at least one JS tween is active (it sleeps when idle, so it costs no battery during a still scene).
- Writes only, no layout reads inside the ticker.
- Progress is computed from `clock.now()`, so a delayed frame jumps to the correct state.

### 4.4 Composition

```js
S.anim.seq([a, b, c])               // run in order; each item is a step, a function(ctx)->Handle|Promise, or a Handle factory
S.anim.par([a, b, c])               // run together; finishes when all finish
S.anim.stagger(80, [a, b, c])       // par with incremental delays
S.anim.race([a, b])                 // first to finish wins, the rest are finished (skipped to their end)
S.anim.wait(ms, ctx)                // clock-aware sleep; skippable (skip resolves it at once)
S.anim.label(name)                  // inside seq: marks a point; `S.anim.seq(...).at('impact')` resolves when reached
```

Groups return Handles too, so `finish()` on a group finishes every child in order. Timers fire their callbacks on finish, so **a skipped sequence still lands in its correct end state** (sfx are the exception, see §11.1).

### 4.5 Skip and fast-forward semantics

- **Tap while a blocking animation is running** → `lineScope.skip()`: every skippable handle jumps to its end state, pending waits resolve, and the queued step results apply. The tap is consumed and the text does **not** advance.
- **Tap while the typewriter types** → finish the text (as today) **and** finish any `with`-timed animations of that line.
- **Tap when everything is done** → advance (as today).
- **Swallow window:** taps within 250 ms after a skip are ignored, so a double-tap doesn't skip an animation *and* the line behind it.
- A step can opt out with `skippable: false` (reserved for tiny beats under 200 ms where a skip would look like a glitch). Nothing longer than 400 ms may be non-skippable.
- Ambient and idle handles are never touched by skip.

### 4.6 Motion level, seeded randomness, error safety

```js
S.anim.motion            // 'full' | 'reduced' | 'off'  (see §11.2)
S.anim.rand(seedKey)     // mulberry32 PRNG; seeded per node id in tests so bottle arcs/idles are deterministic
S.anim.safe(fn)          // wraps a step; on throw: console.warn once per label, return a finished Handle
```

---

## 5. Declarative step format (story lines)

### 5.1 Where steps go

Any line (and any choice, because `applyCommon` handles both) may carry:

```js
{ s: 'pike', e: 'laugh', t: 'I always go for British muffin! HA HA HA! *elbow, elbow*',
  anim: [ 'pike:laugh', { do: 'nudge', who: 'pike', at: 'geeza', times: 2, cue: 'elbow' } ] }
```

- `anim` is a single step or an array (an array means `seq`).
- **Backwards compatible:** the legacy shape `{ who, cls, ms }` is detected (it has `cls` and no `do`) and run exactly as today.
- A node may also have `anim` (runs after the node's `scene`/`cast` setup, before the card or first line). Same for `enter` (see §5.5).

### 5.2 Timing relative to the text

Each step (or the whole `anim` array) has `when`:

| `when` | Behaviour | Default for |
|---|---|---|
| `'before'` | Runs and is awaited **before** the text starts typing. Tap skips it. | `walk`, `enter`, `exit`, `scene`, `clip` |
| `'with'` | Starts together with the typewriter. The line can't be advanced until it finishes or is skipped. | gestures, `look`, `expr`, `cam`, `shake`, `flash`, `fx`, `sfx` |
| `'after'` | Runs after the player taps past the text, awaited before the next line. | rarely used; e.g. a reaction to a punchline |
| `'bg'` | Fire-and-forget within the line scope; never blocks. Cancelled when the line ends (or `keep: true` lets it run into the next line). | long subtle moves, e.g. a slow camera drift |

### 5.3 Text cues: animations triggered mid-sentence

`cue` ties a step to a position in the typed text, so gestures land on the right word:

```js
{ s: 'geeza', e: 'deadpan', t: 'You\'re Clarkson. Pike\'s Hammond. I\'m May. Done.',
  anim: [ { do: 'point', who: 'geeza', at: 'plonka', cue: 'Clarkson' },
          { do: 'point', who: 'geeza', at: 'pike',   cue: 'Hammond' },
          { do: 'point', who: 'geeza', at: 'self',   cue: 'May' } ] }
```

- `cue: 'word'` means "when the typewriter has typed the first occurrence of this substring" (matched against the *rendered* text, after `{name}` templating and with `*emphasis*` markers stripped).
- `cue: 0.5` means at 50% of the line. `cue: 'end'` means when typing finishes.
- If the player taps to finish the text, every pending cue fires at once, in order, at accelerated speed (each cue step gets `ms × 0.35`) so the gesture still reads.
- Typing speed doesn't change (9 ms/char, 90 for `big`), so cues on short lines will fire close together. That's intended: the content constraint keeps typing speed as is. Authors who want a beat use `{ do: 'wait' }` with `when: 'before'`.

### 5.4 Step catalogue

Shorthand strings: `'who:gesture'`, `'cam:shake'`, `'cam:reset'`, `'wait:300'`, `'sfx:crash'`.

| Step | Fields | Effect |
|---|---|---|
| `walk` | `who, to` (mark or `{x}`), `ms?`, `style?` (`walk`, `run`, `waddle`, `shuffle`, `ride`) | Moves the slot to a stage mark with a walk cycle. Commits the new position (§11.5). |
| `enter` | `who, spec?, from?` (`left`, `right`, `door`, `below`, `fade`), `style?` | Adds the character (commits the cast spec first), then walks in from `from`. |
| `exit` | `who, to?` (`left`, `right`, `door`, `fade`), `style?` | Walks off, then removes from the cast. |
| `expr` | `who, e, ms?` | Morph to an expression (the same as the `e` field, but schedulable or cue-able). |
| `look` | `who, at` (`pike`, `geeza`, `plonka`, `player`, `bin`, `left`, `right`, `up`, `down`, `none`), `head?` | Pupils (and optionally the head tilt) turn toward the target. Persists until the next `look` or an expression change. |
| `pose` | `who, arms?` (`down`, `raised`, `hold`, `menu`, `bike`, `beak`, `flap`, `point`, `offer`, `crossed`, `up2`, `clink`, `toast`), `ms?` | Arm pose tween (polar interpolation, §7.4). |
| `prop` | `who, prop` (or `null`), `how?` (`pop`, `swap`, `drop`, `throw`, `pass:<who>`) | Prop change with motion. Commits into the cast spec. |
| gestures | `who` + per-gesture fields | `nudge(at, times)`, `sniff`, `point(at)`, `shrug`, `jump(h)`, `flinch`, `laugh`, `nod`, `shake` (head no), `facepalm`, `stumble`, `lean(dir)`, `squash`, `sigh`, `brow` (Geeza's eyebrow), `glasses` (adjust/remove), `stickTap`, `bow`, `wave`, `count(n)`, `tremble`, `shiver` |
| `cam` | `zoom?` (1 = none), `on?` (`who` / mark / `{x,y}`), `ms?`, `ease?`, `hold?` | Camera push or pan. `cam:reset` returns to the default framing. |
| `shake` | `power?` (`s`, `m`, `l`), `ms?` | Screen shake on `#shake`. |
| `flash` | `color?` (`#fff`), `ms?` | Full-stage flash on `#grade`. |
| `light` | `level` (`normal`, `dim`, `spot:<who>`, `night`), `ms?` | Lighting change on `#grade` (§8.4). |
| `fx` | `kind` (`burst`, `particles`, `arc`, `drip`, `steam`, `sparkle`, `tears`, `spit`, `zzz`, `musicNotes`, `stink`, `question`, `exclaim`), `at` (who / part / mark), `text?`, `n?`, `color?` | One-shot effect via `S.fx`. |
| `sfx` | `sfx`, `keep?` | Plays a sound at that point of the timeline (see the skip rule in §11.1). |
| `wait` | `ms` | Clock-aware wait, skippable. |
| `scene` | `name, trans?` (`cut`, `fade`, `wipe`, `iris`, `flashIn`, `flashOut`, `whip`), `ms?` | Scene change with a transition (§8.5). |
| `table` | `item, how` (`pop`, `topple`, `slide`, `rain`, `fill`, `remove`) | Animate a foreground table item (§8.3). |
| `clip` | `name, ...opts` | Run a named set-piece from `S.clips` (§9). |
| `par` / `seq` / `stagger` | `[steps]`, `stagger: ms` | Grouping. `{ par: [...] }`, `{ seq: [...] }`, `{ stagger: 80, all: [...] }`. |
| `idle` | `who, mode` (`on`, `off`, `calm`, `busy`) | Override a character's idle behaviour for the rest of the node. |

Common fields on every step: `when`, `cue`, `delay`, `ms`, `ease`, `skippable`, `motion` (`'full'` = skip this step entirely in reduced motion; `'any'` = always run, the default), `if` (a predicate on state, like line `if`).

### 5.5 Formal shape (for the validator)

```
Step      := string                                    // shorthand
           | { do: StepName, ...fields, ...Common }
           | { par: Step[] } | { seq: Step[] } | { stagger: number, all: Step[] }
           | { who, cls, ms? }                          // legacy, unchanged behaviour
AnimField := Step | Step[]
Common    := { when?, cue?, delay?, ms?, ease?, skippable?, motion?, if?, keep? }
```

`js/anim/steps.js` exports `S.anim.steps.validate(node)` that warns (dev only, via `#dev`) on unknown step names, unknown `who`, unknown marks and unknown clips, so typos show up when a node runs instead of silently doing nothing.

### 5.6 Clips vs inline steps

- **Inline steps** are for choreography that belongs to a line (a nudge, a look, a camera push).
- **Clips** (`S.clips.name = function (ctx, opts) { ... }`) are for set-pieces with their own internal logic, randomness or choices (MOPED, the flip). Clips receive a `ctx` with `ctx.run(step)`, `ctx.wait`, `ctx.scope`, `ctx.alive`, `ctx.rig(who)`, `ctx.stage`, `ctx.fx`, `ctx.sfx`, `ctx.rand`, plus the engine's `showLine`/`showChoices` for clips that talk (the MOPED finale).
- `event: 'moped'` keeps working: `S.events.moped = S.clips.asEvent('moped')`. Story files don't have to change to get the new set-pieces.

---

## 6. Engine integration

Changes to `js/engine.js`, in order.

### 6.1 Scopes replace raw token checks (internally)

- `token` stays (the public `S.engine.token()` is used by mini-games and clips). Alongside it: `rootScope`. `go()`, `resume()` and `stop()` call `rootScope.cancel()` and create a new one.
- `run(id, my)` creates `nodeScope = rootScope.child('node:' + id)`. Each line gets `lineScope = nodeScope.child('line:' + i)`.
- `stop()` additionally: `S.ambient.stopAll()`, `S.rig.clear()`, `S.stage.reset()` (camera, shake, grade, transition layers back to defaults).

### 6.2 `applyCommon(o)` gains `anim`

```js
function applyCommon(o, scope) {
  if (o.scene) /* unchanged, but goes through S.stage.setScene(name, {trans:'cut'}) unless anim has a scene step */;
  if (o.cast) setCast(o.cast, true, { scope: scope, context: 'line' });   // see 6.4
  if (o.set) S.setFlags(o.set);
  if (o.fx) S.applyFx(o.fx);
  if (o.sfx) S.audio.play(o.sfx);
  if (o.anim) return S.anim.steps.plan(o.anim, scope);   // returns {before, with, after, bg, cues}
}
```

`run()` then does, per line:

1. `plan = applyCommon(L, lineScope)`
2. `await plan.before()` (skippable)
3. `if (L.event) await S.events[L.event](L)` (unchanged)
4. `if (L.card) await showCard(L.card)`
5. `if (L.t != null) await showLine(L, plan)`: starts `plan.with`, registers `plan.cues` with the typewriter, and the advance handler implements §4.5
6. `await plan.after()`
7. `lineScope.end()`

Order note: `fx`/`set` still apply at the same moment as today, so the stat timing and HUD pops are unchanged.

### 6.3 Clock-based typewriter with hooks

Replace `setTimeout(step, speed)` per char with:

```js
var start = S.anim.clock.now();
function frame() {
  if (!lineScope.alive) return;
  var n = Math.min(total, Math.floor((S.anim.clock.now() - start) / speed) + 1);
  if (n !== shown) { renderUpTo(n); fireCuesUpTo(n); talk.chars(n); shown = n; }
  if (n >= total) finish(); else S.anim.wait(Math.max(speed, 16), lineScope).finished.then(frame);
}
```

- **Throttling-proof:** after a 1 s throttled timer it renders the correct number of characters instead of one.
- **Talk hooks:** `S.rig.talk(who, { line, onChar })` starts the mouth flaps. See §7.6 for the envelope.
- `finish()` (tap) renders everything, fires the remaining cues accelerated, and tells the rig the text is complete. Flapping continues to its own envelope end (≤ 600 ms) unless the player advances.

### 6.4 `setCast` / `setExpr` become rig operations

| Today | New |
|---|---|
| `slot.innerHTML = S.chars.draw(name, now)` when the spec changes | `S.rig.ensure(name)` builds once per character per stage. Then `S.rig.apply(name, spec, {ms})` morphs expression, pose and prop. |
| `.enter` class (slide from right) | `context: 'node'` (scene setup) → quick settle (fade plus 4% rise, 250 ms); the characters were already there. `context: 'line'` (someone arrives mid-scene) → `enter` with walk-in from the default side for that scene (scene `marks.entry`). |
| `.exit` class + `setTimeout(320)` | `S.rig.exit(name, {to})` → Handle tracked on the scope. On cancel, the character is removed instantly. |
| `setTalking(name)` toggles `.talking` | `S.rig.talk(name, …)` / `S.rig.silence(name)`. The `.talking` class stays on the slot as a CSS hook for the bob (now on `.breather`). |
| `jump(name)` | Becomes `S.anim.steps.run({ do: 'jump', who: name })`; the `S.engine.jump` API stays as a shim. |

`cast` (the in-memory spec map) stays the source of truth and is still what's snapshotted. The rig is a view of it.

### 6.5 `resume()`

As today, plus: restore `S.state.stage.pos` (character positions), build rigs without enter animations, start the scene's ambient, then `run(node)`. Animations inside the node replay from its start (§11.5).

### 6.6 `refreshScene()`

Kept for compatibility. It now rebuilds the scene SVG through `S.stage.setScene(name, {trans: 'cut', force: true})` and restarts ambient.

---

## 7. Character rig

File: `js/rig.js` (new, about 600–800 lines), plus a refactor of `js/characters.js`.

### 7.1 From "string per spec" to "part tree, built once"

`characters.js` is refactored from monolithic `plonka(expr, prop)` string functions into **part builders** that emit groups with stable part names:

```
<svg class="rig rig-pike" viewBox="0 0 200 400" data-rig="pike">
  <g data-part="root">
    <g data-part="stick"/>                       (Plonka only; behind everything)
    <g data-part="legL"><g data-part="shoeL"/></g>
    <g data-part="legR"><g data-part="shoeR"/></g>
    <g data-part="torso"> neck, shirt/jacket/turtleneck, belt, buttons, collar </g>
    <g data-part="armL"><path data-part="armL-ink"/><path data-part="armL-fill"/>
         <g data-part="handL"><g data-part="propL"/><circle data-part="handL-skin"/></g></g>
    <g data-part="armR"> … same … <g data-part="handR"><g data-part="propR"/>…</g></g>
    <g data-part="head">                          (pivot: chin/neck point)
      <g data-part="ears"/><ellipse data-part="skull"/>
      <g data-part="beard"/>                       (Plonka)
      <g data-part="eyeL"><ellipse data-part="white"/><g data-part="pupil"/><path data-part="lid"/></g>
      <g data-part="eyeR"> … </g>
      <path data-part="browL"/><path data-part="browR"/>
      <path data-part="nose"/>
      <g data-part="mouth"><path data-part="mouth-shape"/><g data-part="teeth"/><g data-part="tongue"/></g>
      <g data-part="moustache"/>                   (Plonka, drawn over the mouth)
      <g data-part="glasses"/>                     (Plonka)
      <g data-part="hair"/>
      <g data-part="extras"> sweat, red, sniff, q, bags: all present, opacity 0 unless active </g>
    </g>
    <g data-part="propFront"/>                    (menu, e-bike, cups: drawn in front of the body)
  </g>
</svg>
```

**Why `data-part` and not ids (D10):** the flip's motion trail clones the SVG, and Rant Stopper draws a second Pike face. Global ids would collide. Parts are looked up as `rigEl.querySelector('[data-part="mouth-shape"]')` once at build time and cached in the rig object. Gradients and patterns stay in the shared `DEFS` (already global and unique). Any per-rig `<clipPath>` uses an instance suffix (`clip-pike-1`), and the trail clone helper strips or renames ids.

**Legacy API kept:** `S.chars.draw(name, spec)` still returns a full static SVG string, built from the same part builders with the expression applied. Rant Stopper's `face()` crop and any tooling keep working. `S.chars.waiter()` likewise.

**Golden test:** for every `character × expression × prop` (3 × 17 × 9: eight props plus none, plus the waiter), the new static `draw()` output, rasterised, must match today's render within a small pixel tolerance (§12.3). That proves the refactor didn't change the art.

### 7.2 Rig object

```js
var r = S.rig.ensure('pike');   // builds the svg into the slot if missing
r.spec                          // 'happy|tongs' (mirrors engine cast)
r.state                         // { expr, prop, arms: {L, R}, look: {x, y}, headTilt, talking, pos }
r.apply(spec, {ms})             // morph to a spec: expression + arm pose + prop
r.expr(name, {ms})              // face only
r.pose({L, R}, {ms})            // arms only
r.look(target, {ms})
r.part(name)                    // cached element
r.pivot(name)                   // [x, y] in rig viewBox units
r.toStage([x, y])               // rig coordinates → stage space (for fx anchors: 'pike.handR', 'plonka.head')
r.scope                         // rig scope (idles live here)
```

### 7.3 Pivots and geometry (from the current art)

Taken from `characters.js` so nothing is re-authored:

| Part | Plonka | Geeza | Pike |
|---|---|---|---|
| Head centre / r | (100, 62) r34 | (100, 90) r31 | (100, 116) r29 |
| Head pivot (neck) | (100, 104) | (100, 128) | (100, 150) |
| Shoulder L / R | (54,128) / (146,128) | (62,146) / (138,146) | (76,168) / (124,168) |
| Hip line (y) | 236 | 252 | 266 |
| Hip pivots L / R | (76, 240) / (124, 240) | (80, 256) / (120, 256) | (86, 268) / (114, 268) |
| Feet (y) | 384 | ~386 | 384 |
| Arm stroke width | 22 | 20 | 15 |
| Hand radius | 10 | 9 | 7.5 |

### 7.4 Expression morphing (no re-render)

The expression table `EX` is unchanged (`eye`, `brow`, `mouth`, `extra`, `look`). What changes is how each feature is drawn, so that every variant of a feature shares **one geometric representation** and can be lerped.

**Mouth: a unified closed path.** Every mouth type becomes the same command structure: `M p0 C c c p1 C c c p2 C c c p3 C c c p0 Z`, i.e. 4 cubic segments (upper lip left→centre→right, lower lip right→centre→left). That's 26 numbers.

- Line mouths (`line`, `smile`, `frown`, `flatdown`, `smirk`, `wavy`): lower lip = upper lip (zero area), fill `none`, stroke ink. Drawn identically to today because a zero-area closed path with a round-cap stroke looks like the open path.
- Open mouths (`laugh`, `grin`, `shout`, `o`, `small`): distinct lips, fill `#7a1f1f` / `#5a1515` / `#fff`.
- `o` and `small` (ellipses today) are approximated by 4 cubics (κ = 0.5523).
- Fill colour is lerped in RGB, and stroke width too. Teeth (`grin`) and tongue (`laugh`) are child groups whose **opacity** fades (0↔1) during the morph.
- Morph = per-number lerp over 160–220 ms, `ease: 'out'`. A table `MOUTH_SHAPES[type](cx, my, r)` returns the 26 numbers plus style; it is ported 1:1 from today's `mouth()` coordinates.

**Brows:** always `M ox oy L ix iy`, so 4 numbers lerped. `smug` (asymmetric) is just different numbers per side.

**Eyes:** state is `{ open: 0..1, wide: 0|1, look: -1..1 }`.

- `white` ellipse `rx`/`ry` attributes lerp between the normal and `wide` radii.
- `pupil` group translate for `look`, pupil radius for `wide`.
- `lid`: a single path `M x-l y-top A … Z` whose bottom edge `y` lerps from the top of the eye (open) through the eye centre (today's `lid` look, `open: 0.5`) to the bottom (closed). Fill = skin. The lid line (ink stroke) follows the bottom edge.
- `closed` (today an upward arc with no white): `open: 0` plus white `opacity → 0` plus an arc path `opacity → 1`. The blink uses the lid only (`open` 1 → 0 → 1 over 110 ms) and never touches the white.

**Extras:** all five are always in the DOM inside `extras` at opacity 0 and become visible with a 150 ms fade plus a tiny animation: sweat slides 3 units down and repeats every 1.6 s while active; `red` cheeks pulse opacity 0.35↔0.55; `sniff` lines draw on with `stroke-dashoffset`; `q` pops with a scale overshoot; `bags` just fade.

**Nose, ears, skull, hair, beard and glasses** never change with expression. They only move with the head group.

**Plonka's moustache/beard layering** (`F.top` / `F.mouth` split today) is preserved by the part order: beard, mouth, moustache.

**Speed policy:** expression change on a line's `e` field = 180 ms. MOPED "the look" glances = 120 ms. The secret-ending waiter smile = 1500 ms (comedic weight).

### 7.5 Arms: polar interpolation of the existing 3-point poses

Today's poses are point triples `[shoulder, elbow, hand]`. Re-authoring them as bone angles would change the art, and lerping raw points makes arms collapse through the body. Decision (D3b):

- Store poses as today (the point triples, copied unchanged).
- To tween pose A → B, convert each to polar form relative to the parent joint: elbow = (angle₁, len₁) from shoulder; hand = (angle₂, len₂) from elbow. Lerp angles along the shortest arc, plus lengths. Convert back.
- Each frame, write `d` for `armX-ink` and `armX-fill` (two paths per arm), plus `transform="translate(hx hy)"` on `handX` (which contains the prop and the hand circle, so **props follow the hand**).
- New poses are added the same way (point triples): `point` (at a target, computed: hand towards the target's head in stage space, clamped), `offer` (palm toward the player), `crossed`, `up2` (both arms up, for "Why always OUR table?!"), `clink` (mug forward), `toast` (Geeza holding toast to Plonka's ears), `pocket` (Pike's sachet pat), `cups3` (Pike carrying three coffees), `facepalm`.

### 7.6 Talking: mouth flaps synced to the typewriter

- While a character talks, the mouth alternates between its expression shape and an **open variant** of it: `smile → smile-open`, `line → small`, `rant → shout` (bigger), `laugh → laugh` (jaw bounce only). The open variant is the same 26-number structure with the lower lip pushed down by `0.12–0.22 r`.
- **Rate:** 8–11 flaps per second, jittered by `S.anim.rand`. Vowel characters reached by the typewriter (`aeiouy`) force an open frame, punctuation (`.,!?—…`) forces a 120 ms closed hold, and spaces have no effect. So typing drives the rhythm.
- **Envelope:** typing at 9 ms/char is much faster than speech. Flapping continues after typing finishes until `speechMs = clamp(words × 140, 500, 2600)` from the line start, then the mouth settles to the expression shape. Advancing the line silences it at once.
- `big` lines (`MOPED....` at 90 ms/char) flap once per character, slowly and wide. That's the money shot.
- **Body:** the `.breather` bob (today's `bob` keyframe, moved off the `<svg>`) runs while talking. Personality amplitude: Pike 1.6%, Plonka 1.2%, Geeza 0.6% (deadpan barely moves).
- **Listeners:** when someone else talks, the others glance at the speaker (`look` with 60% probability per line, 200–500 ms delayed, returning to neutral after 1.5–3 s). This one rule makes the table feel like a conversation.
- Off-stage or unrigged speakers (barman, staff, manager, naiara, pensioner, aneta, stranger, waiter-in-dialog) don't flap. Where they are scene actors (Dave in `bar`), the scene's actor API may flap them (§8.2).

### 7.7 Idle life (per-character personality)

An **idle scheduler** per rig runs in the rig scope: a priority-aware loop that picks a weighted random idle every `[min, max]` ms. It pauses while that character is executing a story step or talking (except breathing and blinking) and resumes 600 ms after. Seeded RNG → deterministic tests.

Layers that always run:

| Layer | Mechanism | Detail |
|---|---|---|
| Breathing | CSS infinite keyframe on `.breather` (`scaleY 1 → 1.008`, `transform-origin: 50% 100%`) | Period: Plonka 4.2 s, Geeza 5 s, Pike 3.1 s. Desynchronised by a negative `animation-delay`. Compositor-only. |
| Blinking | JS tween on lids | Every 2.5–6 s (Pike 1.8–4 s, he's nervous). 12% chance of a double blink. Skipped when the eyes are `closed`. |

Personality idles (weights in brackets):

| Plonka (smug showman) | Geeza (deadpan) | Pike (fidget) |
|---|---|---|
| Push up the orange glasses with a finger (3) | **The eyebrow**: one brow rises 0.12 r for 900 ms, nothing else moves (4) | Weight shift left/right on `.mover` (4) |
| Smug brow lift plus a tiny chin-up (3) | Slow glance at the bin, then back (2) | Quick glances (pupils only), 3 in a row (3) |
| Lean on the stick (stick and torso tilt 2°) (2) | Arms-crossed pose for 4 s (1, table scene only) | Pat the trouser pocket: the sachet (2) |
| With `glass`: roll the Monster glass across his forehead, ±6° rotate about the hand, plus a condensation drip fx (6, replaces the others) | Long blink (eyes half-closed for 1.2 s) (2) | Tiny hop when expression is `happy` / `laugh` (2) |
| Sniff twitch: the nose part scales 1.06, with a 15% chance of the `sniff` sfx at low volume (1) | Sip from the mug (with `cup`): arm to mouth and back (3) | Adjust the turtleneck collar (2) |
| With `ebike`: ring an imaginary bell, wheel nudge (2) | | Nervous expression: sweat drop plus a tremble (auto while `nervous`) |
| Interval 3.5–7 s | Interval 6–11 s (rare = funny) | Interval 1.8–4 s |

Idle modes per node via `{ do: 'idle', who, mode }`: `calm` (half rate), `busy` (double), `off`.

### 7.8 Locomotion: walk, run, waddle, ride, enter, exit

- **Stage marks** (§8.1) give x positions in stage space. A slot's resting x is its flex position (as today). `walk` animates the **slot's** `transform: translateX(px)` (WAAPI, compositor) from the current offset to `mark.x − restX`.
- **Walk cycle** on the rig: legs rotate about the hip pivots ±14° in antiphase; shoes lift 4 units at mid-swing; arms swing ±10° (polar offset on the shoulder angle); the head bobs 2 units at 2× step frequency; the torso tilts 2° in the direction of travel. Step length → cycle period: Plonka 520 ms (long legs, stick taps on every other step plus a `squeak` sfx on every leather step, at a low random pitch), Geeza 480 ms (purposeful), Pike 380 ms (scurry).
- **Facing:** characters face the camera (the art is frontal). Walking sideways adds a 6% squash in x and the pupils look in the direction of travel. No sprite flip is needed for this art style, and that keeps Plonka's stick on the correct side.
- **Styles:** `run` (period ×0.6, tilt 6°, arms bigger), `waddle` (Pike's duck: no leg swing, whole-body rotate ±8° on `.mover`, arms in the `flap` pose flapping 4 Hz, the beak opens on each `quack`), `shuffle` (tiny steps, the waiter), `ride` (the e-bike: legs still, wheels spin, see §9.3), `stumble` (one-off: lurch, flail, recover).
- **Enter / exit:** `from: 'left' | 'right'` starts off-stage (stage width + slot width); `door` is a scene mark with a 20% scale-up from 0.85 (coming through the door into the depth); `fade` is the reduced-motion and fallback version.

### 7.9 Gestures (catalogue)

Every gesture is a small timeline built from part tweens, defined in `rig.js` as `GESTURES[name] = function (r, opts) -> Handle`.

| Gesture | Choreography (approximate ms) | Used for |
|---|---|---|
| `nudge(at, times)` | Slot slides 6% toward the target; the nearer arm takes the `elbowOut` pose; the target's `.mover` jolts 3% away plus a 1° rotate; `elbow` sfx on each contact; return. 220 ms per nudge. | Pike's "*elbow, elbow*" |
| `sniff` | Head tilts up 8° in 3 pulses with the nose scaling 1.08, sniff-line extras flash, `sniff` sfx in sync (3 × 220 ms, matching the sfx timing in `audio.js`) | Plonka's Hannibal sniff |
| `point(at)` | Arm to the `point` pose aimed at the target (hand vector toward the target's head mark), hold 600 ms, return. `at: 'player'` points down-forward with a 1.04 scale on the hand. | Top Gear assignments, "YOU." |
| `shrug` | Both shoulders up 6 units (arm roots translate), head tilt 6°, brows up, 500 ms | |
| `jump(h)` | `.mover` translateY −15% with squash/stretch (0.92 → 1.06 → 1), 550 ms, `overshoot` ease | Shock reactions (today's `jump`) |
| `flinch` | `.mover` snaps back 4% and down 2%, eyes go `wide` for 300 ms, 250 ms | Bottle crash |
| `laugh` | Head and torso shake ±3° at 9 Hz for 700 ms, the mouth is forced `laugh`, eyes `closed` | "HA HA HA!" |
| `nod` / `shake` | Head rotate ±6° (nod: y-translate 3), 2 cycles | |
| `facepalm` | Arm to `facepalm` (hand on forehead), the head drops 4°, hold 900 ms | Geeza, on demand |
| `stumble` | Lurch forward 8%, both arms `up2`, rotate 10°, recover. `thud` sfx on cue. | Pike "trips over nothing" |
| `lean(dir)` | `.mover` rotate 4° plus translateX 3% toward the camera or a side | Plonka's "Hey, so..." |
| `squash` | scaleY 0.9 → 1, shrink-down, the shoulders drop | "Sorry. Again I rant." |
| `sigh` | Shoulders drop 4, head down 3°, the breath period slows for 2 s | "Everyone settles" |
| `brow` | Geeza's signature: one brow (`R`) rises 0.12 r, 900 ms hold | Deadpan replies |
| `glasses(how)` | `adjust`: hand to the bridge, the glasses group nudges up 2 units. `off` / `on`: the glasses group translates up 30 and fades, the hand carries them. | Plonka |
| `stickTap` | Stick rotate −6° and back, `tick` sfx at low volume | Plonka annoyed |
| `count(n)` | Raised arm pumps n times on cues | "THREE ONIONS" |
| `wave` | Hand oscillates ±18° about the elbow ×3 | Endings |
| `tremble` | `.mover` jitter ±1 px at 30 Hz (seeded) | Fear, longing at the taps |
| `bow` | Torso and head rotate forward 12° | Pike apologising to the floor |

### 7.10 Props with motion

- Props live inside `handL/handR` (follow the hand), or in `propFront` for the menu, e-bike and cups.
- `how: 'pop'`: scale 0 → 1.15 → 1 (overshoot, 260 ms) at the hand anchor.
- `swap`: the old prop shrinks (120 ms), then the new one pops.
- `drop`: the prop is re-parented to `#fx` at its stage position, falls with gravity (arc helper, 450 ms), `clink`/`thud` on landing, then fades.
- `pass:<who>`: the prop is re-parented to `#fx` and flies on an arc to the other character's hand anchor (360 ms), then is adopted into their rig. Used when Geeza snatches the menu.
- New props (additive art in `characters.js`): `phone` (Pike's boss email), `toast` (×2, Geeza → Plonka's ears), `cups3` (Don't Spill It, front prop), `sachet`, `mug` (if needed beyond `cup`), `fishslice` (already part of `carton`).

---

## 8. Scene life, camera, lighting and transitions

### 8.1 Stage space and marks (fixes pain point 5)

- **Stage space** = the 800 × 450 viewBox already used by every scene, with `preserveAspectRatio="xMidYMax slice"`. `S.stage` computes, on init and on `ResizeObserver`, the mapping between stage space and stage pixels (one scale and one x/y offset, accounting for the slice crop). One measurement per resize replaces all per-animation `getBoundingClientRect` calls.
- **Marks** are named points in stage space, per scene (`scenes.js`):

```js
table: { draw: table, bin: true, table: true,
  marks: { seatG: {x:120}, seatK: {x:235}, seatP: {x:350},     // the three slots' resting centres (derived at runtime, listed for reference)
           bin: {x:740, y:420}, door: {x:-80}, entry: 'left', exit: 'left',
           kitchen: {x:880}, coffee: {x:-120}, toilets: {x:1400} } }
```

- `S.stage.toPx(mark)` / `S.stage.markOf(who)` / `S.stage.anchor('pike.handR')` give positions to fx and camera. The `fx` layers stay in pixels, but every computation starts from stage space, so tests can assert positions deterministically.
- **Safe area:** the existing comment "kept inside x≈130–670 so it survives the crop on phone-shaped screens" becomes a constant, `SAFE = {x0:130, x1:670}`. The camera never frames outside it on portrait phones, and marks used for visible action live inside it.

### 8.2 Ambient loops (per scene)

Each scene definition gets `ambient: [...]`. `S.ambient.start(sceneEl, def)` runs on scene change, inside a scene scope. Scene SVGs gain classes and groups for the pieces that move (art unchanged, just wrapped).

**Rule (D4): infinite loops are CSS keyframes; anything awaited, seeked or one-off is WAAPI or the JS ticker.** CSS loops are free to schedule, auto-throttle in hidden tabs, and can be paused globally (`#stage.paused *` plus `document.getAnimations()` in tests).

| Scene | Ambient element | Technique | Notes |
|---|---|---|---|
| `table` | Pendant lamps sway | `.lamp` groups: `rotate(±1.5deg)`, 5–7 s period, `transform-box: view-box` with a pixel origin at the lamp's ceiling point; the glow ellipse pulses opacity 0.8–0.9 | 3 lamps, desynchronised |
| | Mug steam | 2 `steam` paths per mug in `tableItems`: rise 10 units, fade, `stroke-dashoffset` wiggle, 2.4 s, staggered | Stops when the table flag says the coffee is gone (cupsLeft) |
| | Monster can glint | A sparkle on the can every 4–8 s (WAAPI one-shot, scheduled) | |
| | Background pub-goers | New `.crowd` layer between the wallpaper and the wood panelling: 4–6 silhouette heads with bodies (cheap: ellipse + rounded rect, dark wallpaper tones at 35% opacity) that bob, turn and lift pints on 6–14 s cycles | Craig (crypto) gestures at a laptop; a dog's tail wags. Only within `SAFE`. |
| | Window light | The arch windows' gradient brightness drifts ±4% (clouds passing), 20 s | Very cheap |
| `bar` | Dave the barman | Becomes a **scene actor** (`<g class="actor-dave">`) with an arm group and a pint glass whose beer level is a `scaleY` rect: `pour` loop (on cue), wipe-the-bar idle, eyebrow | Actor API: `S.ambient.actor('dave').do('pour')` from story steps |
| | Pyjama Man | Sway ±2° (he's on his second pint), sip every 8 s | |
| | Tap handles | A glint sweep every 6 s | |
| `outside` | Clouds drift | translateX over 60–90 s, wrapping | Also on the title screen |
| | Pigeon | Head-bob walk left and right along the pavement, a peck every 3–5 s, occasional flutter (wings shape) | Also the title screen |
| | Door | Swings open when someone enters or exits via the `door` mark | Story-driven |
| | Warm windows | Flicker ±3% | |
| `hotel` (flashback) | Sea in portholes | Wave path translateX loop, 3 s | |
| | Silver domes | Glint sweep | |
| | Pensioners | Hidden crowd layer, slides in on the "forty pensioners" cue | Story-driven |
| `xmas` | Paper chains sway | Path `d` morph between 2 sag curves, 3 s (JS ticker, 2 paths, low cost); or rotate the chain groups ±1° as the cheap alternative | |
| | Tree lights | 8 baubles twinkle (opacity) on staggered 1.2–2 s loops; the star rotates ±4° | |
| `xmasCrash` | Plonka's legs kick | The legs group rotates ±6° in a 0.8 s loop, pausing randomly | "...Did it look cool?" |
| | Settling needles | Occasional falling needle particle | |
| `kitchen4am` | Microwave | Turntable plate rotates (scaleX squash to fake rotation), the glow pulses, the `4:00` digits blink when it pings | |
| | Moon/stars | Stars twinkle | |
| `train` | Window parallax | Each window's countryside becomes a `<pattern>` of hills and sheep with `patternTransform` translateX. Two layers (near hills fast at 4 s per tile, far hills slow at 12 s): **parallax** | JS ticker writes `patternTransform` (2 attributes per frame). Fallback: CSS translate of clipped groups. |
| | Carriage sway | Whole `#shake`-sibling bob: the cast and scene translateY ±1 px at 1.6 Hz; telegraph-pole shadows sweep across every 2.5 s | |
| | Destination board | `NEXT:` text scrolls (marquee) | |
| `town` Manchester | Rain | Replace the 70 static streaks with an **animated rain overlay**: 2 layers of a repeating streak pattern translating diagonally (CSS on an HTML overlay div with an SVG background, compositor-only), plus splash ticks on the pavement | Stays visible in front of the cast (Pike: "Is like home!") |
| | Bee lamp | Wings flutter (scaleY) | |
| `town` Liverpool | Mersey | Wave lines translateX; the ferry bobs ±2 units and rocks | |
| | Liver birds | Wing flap every 5 s | |
| `town` Chester | Clock | The minute hand ticks every second (fast gag clock) | |
| | Posh pigeons | Two pigeons with tiny top hats strut (reuse the pigeon from `outside`) | "posh pigeons!" |

**Budget:** at most 12 simultaneously running ambient animations per scene on phones, 20 on desktop (§11.3). Each scene's list is ordered by priority. `S.ambient` drops the tail on low-end devices (heuristic: `navigator.hardwareConcurrency <= 4` or a measured frame-time p90 above 20 ms during the first 2 s of play).

### 8.3 Table items come alive

`tableItems()` gains `data-item` groups (`mugL`, `mugR`, `plate`, `ketchup`, `brown`, `mayo`, `tableNo`, `monster`, `ice`) and the `{ do: 'table', item, how }` step:

- `topple` (brown sauce in Ch3): rotate 90° about the bottom-right corner with a bounce, then a small brown puddle path grows (scaleX).
- `pop` (Dave puts out the Monster and glass "unasked"): items scale in with overshoot and a `clink`.
- `rain` (twelve Fruit Shoots): 12 small bottles drop in staggered (60 ms) onto the table with `clink`s, cramming the right side.
- `fill` / `remove` for the milk and the coffees.

The table items persist per node via `S.state.flags` that already exist (`table`, `cupsLeft`), plus a new presentational map `S.state.stage.items`, which is optional and never read by game logic.

### 8.4 Camera and lighting

- **Camera** (`#camera`): `S.stage.cam({ zoom, on, ms, ease })` animates `transform: translate(tx, ty) scale(z)` with `transform-origin: 0 0`, computed so the target point lands at the stage centre (clamped so no black edges show, and so the zoom never exceeds 1.35 on portrait and 1.5 on landscape). Default framing = identity.
- **Camera vocabulary** used by story steps:
  - `push`: zoom 1.08–1.15 on the speaker over 600–1200 ms, `inOut`. Used for punchlines.
  - `snap`: zoom 1.25 over 120 ms, `snap` ease. Used for comic shock ("Dave has a MONSTER?!").
  - `drift`: zoom 1.03, slow, over a whole line, `bg`.
  - `pan`: translate to a mark (the toilets gag).
  - `reset`: back to identity over 400 ms. **Automatic `reset` at every node start** unless the node's first line sets the camera, so a skipped or interrupted push never leaks into the next node.
- **Shake** (`#shake`): seeded noise keyframes generated per power: `s` = 3 px / 300 ms, `m` = 8 px / 520 ms (today's MOPED), `l` = 12 px / 650 ms (today's flip), with decay. It is independent of the camera.
- **Lighting** (`#grade`, above the cast, below the card):
  - `flash`: white (or a colour) at opacity 0.85 → 0 over 350 ms (today's `.impact-flash`).
  - `dim`: `rgba(10,5,2,.35)` for "Peace. Cutlery."; `night` for kitchen4am (multiply-coloured overlay).
  - `spot:<who>`: a radial-gradient overlay with a transparent hole at the character's head, 500 ms fade. Used for dramatic moments (the Hannibal sniff, MOPED).
  - Only `opacity` and `background` on one layer, no filters.
- **Flashback grade:** today's `filter: sepia(.7) saturate(1.3) brightness(1.02)` on `#scene` and `#cast` is re-filtered every frame once characters animate. That is a real phone perf risk (R2). Plan: keep the filter on `#scene` only (static, rasterised once) and colour the cast with a **sepia tint overlay** on `#grade` using `mix-blend-mode: color` at 0.55, which is cheap on the compositor in Chromium and WebKit. Verify visually against the old look in Phase 2. Fallback ladder if it's still slow on a phone: (1) drop `mix-blend-mode` and use a plain warm overlay at 0.25; (2) apply the sepia filter to the cast but reduce the flashback idles to blink only. The `FLASHBACK` label and vignette move to `#grade::after` and fade in.

### 8.5 Scene transitions

`S.stage.setScene(name, { trans, ms })`: the new scene SVG is built into a second `.scene-layer` under the current one (ambient started paused), then a transition runs, then the old layer is removed and the new ambient unpaused. All are WAAPI on HTML layers.

| `trans` | Visual | Duration | Default use |
|---|---|---|---|
| `cut` | Instant (today) | 0 | Node setup when the previous node was a card |
| `fade` | Old layer opacity 1 → 0 | 300 ms | Same-location changes |
| `wipe` | `#transition` panel (burgundy with the WeatherSpooms spoon logo) slides across, the scene swaps under it, then it slides out | 2 × 260 ms | Location changes within the present (bar ↔ table, outside ↔ table) |
| `iris` | `clip-path: circle()` closes on a target point (e.g. Plonka's head), opens on the new scene | 2 × 300 ms | Comic exits, endings |
| `flashIn` | Ripple-dissolve: the old scene blurs (on a snapshot layer, a one-shot filter of 400 ms is acceptable) and fades to white, the grade turns sepia, the new scene fades in, and the `FLASHBACK` label types on | 700 ms | Into flashbacks |
| `flashOut` | Reverse: the sepia drains out over 500 ms | 600 ms | Back to the present |
| `whip` | Camera whip-pan: `#camera` translateX ±30% with motion blur faked by 3 stacked low-opacity copies… **rejected for the first pass** (cost); `wipe` is used instead | – | – |

**Cards and transitions:** a node with `card` + `scene` today shows the card over the *old* scene and then cuts. New order: card fades in → scene swaps under the card (`cut`, invisible) → card fades out to the new scene. Flashback nodes play `flashIn` after the card dismisses, so the effect is visible.

---

## 9. Converting the set-pieces and mini-games

All set-pieces move into `js/clips/` and register `S.clips.<name>`. `S.events.<name>` stays as a thin `asEvent` adapter, so story files keep `event: 'moped'` and `event: 'xmasFlip'`.

### 9.1 MOPED (`js/clips/moped.js`)

**Before (97 lines):** a static waiter `div` slides in via WAAPI; `sleep(250)`; `getBoundingClientRect` ×3; 6 bottles on random arcs; `sleep(470)`; crash sfx, stage shake, burst; `setExpr` ×3 to shocked plus `jump` ×3; `sleep(550)`; "the look" via 4 more `setExpr` calls with sleeps; the waiter slides out; `showLine` the look text; finale choice; `applyFx({moped:1})`; big `MOPED....` line; expressions reset.

**After (timeline):**

```js
S.clips.moped = function (ctx, line) {
  var big = !!line.finale;
  return ctx.seq([
    ctx.light('dim', { ms: 300, when: 'bg' }),
    ctx.label('enter'),
    ctx.actor('waiter').enter({ from: 'right', to: 'binSide', style: 'shuffle', ms: 900 }),   // waiter is a rig now (shuffle walk, crate)
    ctx.par([ ctx.look(['geeza','pike','plonka'], 'waiter', { stagger: 90 }), ctx.wait(300) ]),
    ctx.label('throw'),
    ctx.actor('waiter').gesture('heave'),                                                     // crate tips toward the bin
    ctx.fx.arcs({ from: 'waiter.crate', to: 'bin.mouth', n: big ? 9 : 6, stagger: 75, ms: 540,
                  spin: [200, 470], item: 'bottle', slowLast: big }),                          // finale: last bottle in slow-mo
    ctx.label('impact'),                                                                      // arcs resolve 'impact' at first landing
    ctx.par([
      ctx.sfx('crash', { keep: true }),
      ctx.shake('m'), ctx.flash({ color: '#fff8d0', ms: 200 }),
      ctx.fx.burst({ at: 'bin', text: 'CRASH!', color: '#ffd23f' }),
      ctx.fx.particles({ at: 'bin.mouth', kind: 'glass', n: 14 }),
      ctx.stagger(70, ['geeza','pike','plonka'].map(function (w) { return ctx.gesture(w, 'flinch'); })),
      ctx.cam({ zoom: 1.06, on: 'bin', ms: 160, ease: 'snap' })
    ]),
    ctx.wait(450),
    ctx.label('look'),                                         // THE LOOK: pupils + brows only, no re-render
    ctx.par([ ctx.look('geeza', 'pike'), ctx.look('plonka', 'geeza'), ctx.look('pike', 'geeza'),
              ctx.expr(['geeza','pike','plonka'], 'annoyed', { ms: 160 }) ]),
    ctx.wait(450), ctx.look('pike', 'plonka', { ms: 90 }), ctx.wait(450), ctx.look('pike', 'geeza', { ms: 90 }),
    ctx.actor('waiter').exit({ to: 'right', style: 'shuffle', ms: 1400, when: 'bg' }),
    ctx.cam('reset'),
    ctx.say({ t: line.look || DEFAULT_LOOK }),                 // engine.showLine via ctx (skippable as a normal line)
    big ? ctx.choose(FINALE_OPTS, function (i) { S.state.flags.finalMoped = i; }) : null,
    ctx.call(function () { S.applyFx({ moped: 1 }); }),        // SAME stat effect, SAME moment (before the MOPED line)
    ctx.par([ ctx.cam({ zoom: 1.18, on: 'geeza.head', ms: 900, ease: 'inOut' }),
              ctx.light('spot:geeza', { ms: 400 }),
              ctx.say({ s: 'geeza', e: 'deadpan', t: say, big: true }) ]),   // slow big-text flaps, eyebrow on the last dot
    ctx.par([ ctx.cam('reset'), ctx.light('normal'),
              ctx.expr({ geeza: 'deadpan', pike: 'annoyed', plonka: 'annoyed' }) ])
  ]);
};
```

- **Behaviour preserved:** same lines, same choice options and flag (`finalMoped`), same `applyFx({moped:1})` ordering, same final expressions, same sfx. Bottle count (6) unchanged for MOPED #1 and #2; the finale gets 9 bottles plus slow-mo as a presentation-only escalation.
- **The waiter** becomes a rig (`S.rig.actor('waiter')`) built from the refactored `waiter()` part builders: legs for the shuffle walk, arms holding the crate, and a mouth that can morph (for the secret ending's first smile).
- **Reduced motion:** the waiter fades in at the bin; one bottle drops straight down; the burst fades (no scale bounce); no shake, no camera; "the look" stays (it's eye movement).
- **Skip:** a tap during `enter` → `impact` jumps straight to the `impact` state (`crash` sfx still plays because it is `keep: true`). A tap during `look` jumps to the look's end. The lines are normal lines.

### 9.2 Christmas-tree flip (`js/clips/xmasFlip.js`)

**Before (117 lines):** shocked expression; bounding rects; WAAPI keyframes on the slot's `<svg>` (one arc, 1250 ms); 3 ghost clones via `outerHTML`; whoosh plus a squeak via `setTimeout`; on finish, hide the svg, crash + thud, white flash, stage shake, tree shake, 8 baubles, 8 needles, the star, a CRUNCH! burst; geeza/pike shocked and jump; `sleep(1000)`; cut to `xmasCrash`, remove Plonka.

**After:**

1. **Run-up (new):** `walk` style `run` from Plonka's seat 18% toward the tree, with a leather `squeak` on each footfall (3 steps, 160 ms apart), the stick flung off (prop `drop`, it clatters), and the camera drifting 1.05 toward the tree.
2. **Anticipation (new):** crouch: `.mover` squash scaleY 0.88 for 140 ms, arms `up2`.
3. **Flip:** the slot translates along a 4-key arc toward the `tree` mark (the same key positions and timing as today's frames, converted to stage space), while **inside** the rig the legs tuck (hips rotate 70°, so the knees come up) and the body rotates 400° about its centre. The arms go into a `tuck` pose. `whoosh` at the start, `squeak` at +120 ms (now a timeline cue, so it's skippable and cancellable).
4. **Motion trail:** `S.fx.trail(rigEl, { n: 3, delays: [70,140,210], opacity: [.32,.24,.16] })`: clones with `data-part` only (no ids), driven by the **same keyframe objects** as the real flight (today's approach, made reusable).
5. **Impact** (label `impact`): `crash` + `thud` (keep), `flash`, `shake('l')`, the tree's `wobble` (a spring rotate about the base: ±8° decaying, replacing today's translate shake), debris via `S.fx.burstOf({ items: baubles(8) + needles(8) + star })` with the same velocities as today, and a `CRUNCH!` burst in lime. Geeza and Pike: `jump` + `expr shocked` (morph).
6. **Hold** 1000 ms (skippable), then `scene xmasCrash` with `trans: 'cut'` plus a 120 ms white flash so the cut reads as an impact, Plonka removed from the cast (committed first, §11.5), and the crash scene's legs-kick ambient starts.

- Reduced motion (as planned; superseded, see Implementation status): Calm mode On now plays the run-up and spin without trail, zoom, flash and shake.
- Done = the same scene and cast end state as today (`xmasCrash`, no Plonka).

### 9.3 E-bike arrival (`c1_plonka`)

**Before:** the line sets `scene: 'outside'`, removes Geeza and Pike, adds `plonka: 'smug|ebike'`, and the generic slide-in plays. The whir sfx plays as the line starts.

**After:** `scene` with `trans: 'wipe'`; `enter` with `from: 'right'`, `style: 'ride'`, `ms: 1600`: wheel groups spin (`rotate` on the two wheel `<g>`s, JS ticker, speed easing to 0), the bike's slot glides with `out` easing and a 2% overshoot plus a settle (a brake). Plonka's legs stay still ("He has never pedalled": the joke is the visible stillness), the battery's lightning bolt pulses, and a `bell` sfx plays when it stops. The pigeon flutters off (ambient actor reaction). `whir` stays at the line start (same `sfx` field). The ebike prop needs wheel groups (`data-part="wheelF"`/`"wheelB"`) in `ebikeSvg()`. Next line: `scene table` with `trans: 'wipe'`, then Plonka `enter` from the door with leather `squeak` steps, and Dave's Monster appears on the table (`table monster pop`, `ice pop`, `clink`).

**Barred ending:** `exit` `style: 'ride'` at a deliberately slow 2.6 s ("fifteen and a half miles an hour"), `bell` at the start.

### 9.4 Duck waddle (`c3_duck`)

**Before:** the cast spec changes to `happy|tongs` (re-render with the beak and `flap` arm), `sfx: 'quack'`.

**After:** prop `tongs` with `how: 'pop'` at the mouth; `walk` `style: 'waddle'` from Pike's seat to the buffet mark and back (2 × 1200 ms), with **the beak snapping open and closed** (the tongs' two jaw paths rotate ±7° about the mouth point) synced to two `quack` cues, the `flap` arm flapping at 4 Hz, and the head bobbing forward on each step. Geeza `laugh` gesture on his line. "Von Marcus walks in. With forty pensioners.": the hotel's hidden pensioner crowd slides in on the background layer (`S.ambient.actor('pensioners').do('enter')`), the camera pushes to Pike (1.12), and every idle freezes (`idle off` for all) for the "Why are you a duck." line: a comic freeze-frame. "Do it again, love.": one pensioner waves. Final line: Pike's tongs `drop` with a `clink`, `squash`.

### 9.5 Ramsay rant (`c3_ramsay`)

Geeza: `expr rant` (morph), `cam push` on Geeza 1.12, `shake('s')` on the cue "CRYING", spittle `fx spit` from Geeza's mouth on "soggy" and "CRYING". "He holds two slices of toast to Plonka's ears.": `walk` Geeza 8% toward Plonka, `pose toast` (both arms up and out), `prop toast` pops at Plonka's ear anchors (owned by Geeza's hands via the anchor helper: the prop is in `#fx` positioned at `plonka.earL/earR`). "What are you?!": `cam snap` 1.25 on Plonka's head between the toast. "A man of taste.": Plonka `smug`, a slow `brow`, then `cam reset`, the toast falls (`drop`), and Geeza walks back.

### 9.6 Monster forehead ritual (`c2_moped`, `glass` prop)

- On the `fizz` line: the glass `pop`s into Plonka's raised hand, ice cubes rattle (3 small rects jitter for 400 ms), and a `fizz` sparkle `fx` rises.
- "Ahhh. The good cold.": shoulders drop (`sigh`), eyes closed (`bliss`, morph), a cold-vapour `fx steam` in pale blue from the glass, a condensation `drip` running down the glass every 2.5 s while held (part of Plonka's `glass` idle, §7.7).
- "First, it drinks *me*.": the glass rolls across the forehead (the idle, forced once on a cue).

### 9.7 Mini-games

Mini-games stay self-contained overlays (`#mg`), and their **logic, timers, scoring, results and `applyFx` calls are untouched** (C5). Upgrades are presentation-only and use `S.anim` and `S.rig` with their own scope (`S.anim.scope('mg:menuHunt')`, cancelled on `close`/`finish`).

| Mini-game | Before | After |
|---|---|---|
| **Menu Hunt** | A grid of buttons, a quote box, a timer bar. Selection toggles `.on`; sold-out shake. | A mini Plonka rig (head and hands only, using the crop trick from Rant Stopper but **live**) peeks over a drawn menu at the top of the card: the eyes follow the last-hovered/tapped item (`look` from the item's x/y), the mouth flaps when the quote changes (talk envelope driven by the quote text), shocked on SOLD OUT, a `sniff` gesture when the Hannibal quote rotates in, and he bounces when all 5 needs are covered. Needs chips `pop` when covered. The total counts up (JS tween on the number, 300 ms). Timer under 10 s: the bar pulses red (CSS). Result screen: the title stamps in (scale 2 → 1, `snap`), `genius` throws a confetti of mayo sachets (`S.fx.particles`). |
| **Rant Stopper** | `face(expr)` re-renders the full Pike SVG into the crop on every expression change; `.shake` CSS when ≥75. | The face is a **live rig** (`S.rig.mini('pike', el, { crop: [58,76,84,84] })`), so expressions morph between `nervous` and `rant`, the mouth flaps continuously in sync with the rotating rant text (the talk envelope re-triggered every 2.3 s), red cheeks pulse with the meter, sweat appears at 60%, and steam puffs from the ears above 85%. The lit topic button gets a bouncy `pop` in. A correct tap: Pike's face does a delighted blink-and-smile morph; wrong: a flinch. The meter is unchanged (width, logic). |
| **Hannibal Sniff** | Emoji suspects, a 👃 cursor, heat bar and text. | Suspects idle-bob at staggered phases (CSS), the nose leaves a fading **scent trail** (`S.fx.trail` of 6 dots, cheap), the field gets a warm vignette tint proportional to heat (one overlay, opacity only), and sniff sfx pulses visibly scale the nose. A wrong accusation: the suspect `shake`s, then greys out with a fall-away rotate. Found: the culprit `jump`s, a spotlight iris closes on them, then the result. |
| **Don't Spill It** | Emoji cups rotated by `transform`, an emoji walker on a track. | A **mini Pike rig carrying `cups3`** walks in place on a scrolling carpet strip (the carpet pattern's `patternTransform` translateX, the same technique as the train), his arms and cups tilting with `a` (the physics value already computed: just render it), coffee **sloshing** in each cup (the liquid ellipse skews with `v`), a splash `fx` on a spill with a cup turning into an empty cup, event hazards sliding in from the side as small illustrations (wet-floor sign, Pyjama Man, Darren's dog, the waiter with his crate) at the moments `EVENTS` already fires. The ◀ ▶ buttons and hint glow are unchanged. Rendering reads `a`/`v`/`t`/`cups` each `tick`; no new state. |

---

## 10. Story choreography pass (per chapter)

These are **presentational additions only** (`anim` and `cue` fields). No `t`, `s`, `e`, `fx`, `set`, `if`, `choices` or routing changes. The table is the brief for Phase 7: the implementer can tune timings, but every row should land.

### Chapter 0 (`ch00.js`)

| Node / line | Choreography |
|---|---|
| `c0_start` node | Outside ambient (clouds, pigeon). Node `anim`: slow `cam drift` 1.03 toward the sign (`bg`). |
| "Birmingham. Saturday, 9am." | The sign's spoon logo glints on cue `WeatherSpooms`. |
| Choice "Table 69" | The pigeon looks up at the camera (ambient actor reaction, `bg`). |
| `c0_table` "*Nice.*" | `fx sparkle` on the table number. |
| "next to the glass bin" | The bin (outside scene) wobbles on cue `glass bin`. |

### Chapter 1 (`ch01.js`)

| Node / line | Choreography |
|---|---|
| `c1_start` "Geeza walks in" | Geeza `enter from door`; on cue `Morning, Geeza`, crowd heads turn and three hands wave; on cue `dog`, the crowd dog's tail wags faster. |
| "Dave… starts pouring a lager" | Dave actor `pour` (the beer level rises in his glass, stream path). |
| "Dave. DAVE. Stop." | Geeza `point at dave` on cue `DAVE`; Dave freezes mid-pour (the stream stops) on cue `Stop`. |
| "Since when?" | Dave actor `brow`. |
| "Tuesday." | Geeza `brow`. |
| "Dave drinks the pint himself" | Dave actor `drink` (arm up, level drains), Geeza `sigh`. The `fx: {pint}` HUD pop is unchanged. |
| `c1_pike` node | Scene `table`, `trans: 'wipe'`. |
| "Sit anywhere. They're all sticky." | Geeza `pose offer` toward the player. |
| "Pike arrives, trips over nothing" | Pike `enter from left style run`, then `stumble`. The line's `sfx: 'thud'` moves into the timeline at the stumble's impact (the one retiming C5 allows). Then `bow` to the floor on cue `apologises`. |
| "Like a king." | Pike `pose pocket` (pat) on cue `pocket`, chin up. |
| "That's cheeky, innit?" | Geeza `nod`. |
| "Big chocolate on the yacht" | Pike `expr rant` (morph), `cam push` 1.08, `shake s` on cue `AIR`, `fx spit`. |
| "...Sorry. Again I rant." | `cam reset`, Pike `squash`. |
| `c1_onions` rant | Pike `count(3)` on cues `THREE`, `TWO`, `third`; `shake s` on `third onion`. |
| "Pint is culture." | Pike `lean` toward the camera. |
| `c1_muffin` "British muffin! HA HA HA!" | Pike `laugh`, then `nudge at geeza times 2` on cue `elbow`. |
| "Every week since 2020." | Geeza `brow`, a slow `look player`. |
| "City, Pike. City centre." | Geeza `look pike` with a head turn. |
| "Is what I said." | The `q` extra pops (already part of `confused`), Pike `shrug`. |
| `c1_plonka` e-bike | §9.3. |
| "He squeaks in" | Plonka `enter from door` with squeak steps; on cue `Monster`: `table monster pop`, `table ice pop`. |
| "Dave has a MONSTER?!" | `cam snap` on Plonka, `jump`. |
| "Your trousers make the fart!" | Pike `point at plonka`, `laugh`. |
| "Tom Cruise wears leather." | Plonka `glasses adjust`. |
| "Name one film." | Geeza `brow`. |
| "Hey, so... hey if you..." | Plonka `lean` toward the camera, `cam push` 1.1 on Plonka (`bg`), reset on choice. |
| `c1_fruitshoot` "Ha! ...That's good, that." | Geeza `laugh` (rare, so the full shake), the others `look geeza` in surprise. |

### Chapter 2 (`ch02.js`)

| Node / line | Choreography |
|---|---|
| `c2_start` (chickenEarly) "Who told you" | `jump`, `cam snap`. |
| "Some say it's on the app at 9:41." | Plonka `look up`, conspiratorial `lean`. |
| Geeza clinks his mug | Geeza `pose clink` toward Plonka with a `clink` sfx step on cue `clinks`, then `laugh` on `Love you, mate`. |
| "Love you too, Geeza." | Plonka `expr` stays, plus a `brow` soften. |
| `cast: plonka smug|menu` "He reads that menu" | `prop menu how pop` (the menu unfolds: scaleX 0 → 1). |
| Menu Hunt results | `genius`: `fx particles` of mayo sachets from the caddy, Plonka `bounce`. `geezaOrdered`: `prop menu how pass:geeza` (the snatch), Plonka `squash`. `robbed`: Plonka `sigh`. |
| `c2_bar` node | `scene bar`, `trans: 'wipe'`. Plonka leans on the bar (`lean`). |
| "The beans are LEAVING." | `jump`. |
| `c2_chicken` "NOT THE SACHET!" (off-stage Pike) | `shake s`, a burst-style speech-shout `fx` from the left edge. |
| "She hasn't blinked in nine seconds." | `cam push` 1.15 over 2 s (`bg`, `slow`), Plonka's `idle off` (no blinks: the joke). |
| `c2_moped` | Monster ritual (§9.6), "Peace. Cutlery. Craig..." → `light dim`, the crowd's Craig gestures, then the MOPED clip (§9.1). |
| "Why always OUR table?!" | Pike `pose up2`, `shake s`. |
| "Bin's by our table, Pike." | Geeza `point at bin`, `brow`. |

### Chapter 3 (`ch03.js`)

| Node / line | Choreography |
|---|---|
| `c3_start` "pokes the hash brown" | Geeza `point at table` (a poke), hash-brown steam `fx` puff on cue `Lava`. |
| `c3_ramsay` | §9.5. |
| "my stomach is washing machine" | Pike's torso wobbles (a `.mover` scaleX pulse ×3) on cue `washing`, plus `fx` swirl lines. |
| "You're the venue." | Geeza `brow`. |
| "if we were Top Gear presenters—" | Plonka `lean`. |
| "You're Clarkson. Pike's Hammond. I'm May." | Geeza `point` ×3 on the cues (§5.3 example). |
| "I am NOT Hammo— *knocks over the brown sauce*" | `table brown how topple` on cue `knocks`, Pike `flinch`. |
| "if you HAD to sleep with one breakfast item" | Plonka `lean`, `cam push`, `brow`. |
| Choice reactions | `c3_sausage`: Geeza `brow`. `c3_pudding`: Plonka `glasses adjust`. `c3_noanswer`: Geeza `nod`. |
| `c3_work` "Email from boss." | `prop phone how pop` for Pike, phone buzz (a `tremble` on the phone), `expr nervous` sweat; Rant Stopper; afterwards `prop null`. |
| "We do not talk about the duck." | Pike `shake` (head no). |
| "Picture it..." | Geeza leans in, `cam push` 1.06, then the `flashIn` transition into `c3_duck`. |
| `c3_duck` | §9.4. |

### Chapter 4 (`ch04.js`)

| Node / line | Choreography |
|---|---|
| "Pint of milk for table {table}?" | `table milk pop` on cue `milk`. |
| "Then twelve Fruit Shoots." | `table fruitShoots rain` (12, staggered `clink`s) on cue `twelve`. |
| "Someone's trolling us." | Geeza `look left`, then `look right`. |
| "sniffs the air like Hannibal Lecter" | Plonka `glasses off`, `sniff`, `light spot:plonka`; Hannibal Sniff; afterwards `light normal`. |
| "*points* YOU." | Plonka `point at right-edge` (Naiara off-stage), `cam snap`. |
| Naiara's lines | Plonka's eyes go `wide` on cue `winks`, Pike `laugh` silently (a shake without a mouth change). |
| "*adjusts orange glasses* ...Splendid." | `glasses on`, then `adjust`. |
| "I carry three coffees. No tray." | Pike `bounce`. |
| "Because it got MUGGED!" | Pike `laugh`, `nudge at geeza`. |
| "Just go, Pike." | Pike `exit to right style scurry` (towards the coffee machine) **before** Don't Spill It. |
| After Don't Spill It | Pike `enter from right` carrying `cups3` (with as many full cups as `cupsLeft`); `none` → a coffee-stain extra on the turtleneck, `sad`; then `prop null`, and the cups appear on the table (`table mugs`). |
| "starting pistol for the colon" | Geeza's belly `fx` rumble lines, a `.mover` judder. |
| "how you got the stick!" | Plonka `stickTap`. |
| `c4_xmas` | `flashIn`; Plonka warm-up stretch gesture (arm circles) on "Watch this." |
| `c4_flip` | §9.2; the manager's "THAT TREE WAS THE BONUS." → `shake m`; "Did it look cool?" → legs-kick ambient bursts; Geeza `laugh` on "bauble". |
| `c4_toilets` | `flashOut`; on cue `twenty-seven thousand steps`: `cam pan` to the `toilets` mark far right (a tiny "TOILETS →" sign on the scene's far wall), hold, then `cam reset`. |
| `c4_moped` "Everyone settles." | All three `sigh` (staggered 120 ms), then the MOPED clip. |
| "I propose an adventure." | Plonka `lean`, `cam push`. |

### Chapter 5 (`ch05.js`)

| Node / line | Choreography |
|---|---|
| `c5_start` "ADVENTURE!" | Pike `jump`, `pose up2`. |
| "someone didn't come back." | Geeza `brow`, `look player`. |
| "Then {name} chooses." | Plonka `pose offer`. |
| `c5_train` | `scene train trans wipe`; train ambient (parallax, sway). "Just one pint." → Geeza `sigh`. "THE CHINESE!" → Pike `laugh`, `nudge at geeza`. |
| `c5_4am` | `flashIn` to a `night` grade; the microwave `ding` → the glow flashes and the 4:00 blinks; Geeza's drunk sway idle (`busy`, a slow ±3° sway); "You're beautiful." → Geeza `look microwave` + `laugh`. |
| `c5_arrive` | `flashOut` into `town`, the destination's ambient (rain, river, clock, posh pigeons). "Geeza's Pint Craving spikes." → Geeza `look sign` with a head snap, a `sparkle` in his eyes (pupil glint). |
| `c5_pint` | `prop pint how pop` with the beer level filling (`fill`) during the `pour` sfx; "Hello, old friend." → Geeza holds the pint to his cheek (`pose hold` close in). |
| `c5_coffee` | Geeza `look taps`, `tremble`. |
| `c5_inside` | `scene table trans wipe`. "Is the SAME waiter?!" → Pike `jump`, `cam snap`. The MOPED finale (§9.1, `big`). |

### Endings (`endings.js`)

| Ending | Choreography |
|---|---|
| Golden Spoon | A plate slides in on the table, `light spot:plonka`, `fx tears` from Plonka's eyes, Geeza `wave` to the player on "Same time next week". |
| Barred | Plonka exits on the e-bike, slowly (§9.3), `bell`. |
| Code Brown | Pike `exit to left style run` on cue `twenty-six thousand`, `shake s`, `fx stink`. |
| Rant Unleashed | The train scene; Pike in a continuous `rant` loop gesture, the stranger (an ambient silhouette) nods on cue `right`. |
| Geeza Clocks Off | The bar; Dave actor `pour` already done, Geeza `bliss|pint` with a warm `light` glow. |
| The Waiter Smiles | The waiter rig enters, stops, looks at Geeza; on "**...MOPED....**" his mouth flaps once per char; "he smiles": a **1500 ms mouth morph** `grim → smile`, `light spot:waiter`, a single `ding`, everyone `jump`. |

The end receipt (`theEnd`): rows print in one by one (staggered 60 ms, `rise`), and the endings-found list stamps.

---

## 11. Cross-cutting concerns

### 11.1 Audio sync

- `sfx` steps are timeline items: they fire when the timeline reaches them, with the same `S.audio.play(name)`.
- **Skip rule:** when a group is skipped, `sfx` steps not yet fired are **dropped**, except those marked `keep: true` (e.g. MOPED `crash`, flip `crash`/`thud`), which fire once. So skipping never produces a cacophony, and the important beat is never lost.
- `S.audio.play(name, { when })` gains an optional `when` (seconds) offset, passed through to the existing `when` in `noise`/`tone`, for sample-accurate scheduling inside a short burst (e.g. squeak steps). Back-compatible.
- **Mute interaction:** none needed (`play` already no-ops when muted).
- **Lip-sync voice (optional, Phase 9, default off):** a per-speaker "blah" blip (`tone` at a per-character pitch: Pike 520 Hz, Plonka 300, Geeza 220) on each open mouth frame at low gain. Behind `S.meta.voices` (default `false`), with a toggle on the title screen. This is an extra, not a requirement.
- **Hidden-tab audio:** audio is not throttled like timers, but timeline sfx are, so in hidden "instant mode" (§11.6) non-`keep` sfx are dropped and `keep` sfx still play once.

### 11.2 `prefers-reduced-motion` and the in-game setting

- `S.anim.motion` = `'reduced'` if `matchMedia('(prefers-reduced-motion: reduce)').matches`, otherwise `'full'`. It listens for changes.
- **In-game override:** a "Calm mode" checkbox on the title screen (stored in `S.meta.motion`: `'auto' | 'full' | 'reduced'`). This doesn't touch the HUD layout. Decision D12: the player can force full motion for the friends' showing, or reduce it on a motion-sick evening.
- **What reduced means:**
  - Off: camera moves, shakes, flashes (except as a short opacity change ≤ 0.35), parallax, sways, walk cycles (enter/exit become fades plus a 4% slide), flips, arcs (become fades at the target), confetti, rain movement (rain becomes static streaks, as today).
  - Kept: blinking, mouth flaps, expression morphs, eye `look`s, opacity fades, the HUD pops, a 1-cycle `nod`. These are small, informative and non-vestibular.
  - Set-pieces provide explicit `reduced` variants (§9).
- **Replace the CSS kill rule** (`* { animation-duration: .01ms !important }`) with a scoped one: `html.motion-reduced .ambient-loop, html.motion-reduced .vestibular { animation: none !important; }`, so meaningful small animations (`#cont` blink, choice `rise`) remain. `S.anim` sets the `html` class.
- `motion: 'off'` exists only for the test harness and `#dev={"still":true}`: every duration is 0 and every loop paused.

### 11.3 Performance budget (phones)

**Target:** 60 fps (16.7 ms/frame) on a mid-range 2020-era Android phone (e.g. Snapdragon 6xx-class, Chrome) and an iPhone SE 2 (Safari). The floor is "no frame over 50 ms during a set-piece".

| Budget | Limit |
|---|---|
| Main-thread script per frame (ticker + timers) | ≤ 4 ms p90 during set-pieces, ≤ 1 ms idle |
| JS-ticker tweens active at once | ≤ 8 (typically: a mouth morph, 1–2 arms, a blink, wheel spin) |
| WAAPI animations at once | ≤ 30 during set-pieces (bottles, debris), ≤ 12 ambient + idle |
| SVG nodes per character rig | ≤ 160 (today about 60–90; the extras and teeth/tongue add about 20) |
| SVG nodes per scene | ≤ 1,500. `hotelInner` today draws 297 wall tiles + 24 dark floor squares as individual rects: convert them to `<pattern>`s in Phase 6 (identical look, about 320 fewer nodes) |
| Layers with `will-change` | Only `#camera`, `#shake` and `.slot` **while they animate** (added at start, removed on finish by `S.anim`). Never permanently on everything. |
| Filters | No animated `filter` except the one-shot `flashIn` blur (≤ 400 ms). The drop-shadow on `.slot svg` moves to the `.slot` wrapper (rasterised once per slot, not per inner change) or is replaced by an ellipse shadow `<ellipse>` under the feet inside the SVG, which is cheaper and looks the same. |

**Rules:**

1. HTML wrappers (`#camera`, `#shake`, `.slot`, `.mover`, `.breather`, fx sprites, transition and grade layers) animate only **`transform` and `opacity`** (compositor).
2. SVG internals animate via attributes from the ticker. Each write invalidates paint for that SVG only, which is small (one character).
3. No layout reads inside animation code. Positions come from stage space (§8.1). The only reads happen on `ResizeObserver`.
4. Particles are HTML `div`s with tiny inline SVG or CSS shapes (as today's baubles), capped per emitter (≤ 16) and adopted by the scope, so they're always cleaned up.
5. Idle schedulers are paused when `document.hidden` and while `#mg` or `#title` is open (characters are covered anyway).
6. Typewriter render: append to a text node instead of `textContent = slice(...)` per frame (avoids re-layout of the whole line on long lines). Minor, but free.

**Measurement:** a `#dev={"perf":true}` overlay shows the frame-time p50/p90/max over a rolling 2 s window, active animation counts (WAAPI, ticker, ambient) and the node count. Phase 0 records a baseline on real phones; each phase's acceptance includes "the perf overlay stays within budget on the MOPED and the flip".

### 11.4 Device and browser support

- WAAPI `element.animate`, `finished`, `commitStyles`: Chrome 84+, Safari 13.1+ (`commitStyles` 14+), Firefox 75+. Feature-detect `commitStyles`; fall back to writing the final keyframe's styles manually.
- `linear()` easing: feature-detected; falls back to cubic.
- `clip-path: circle()` animation (iris): Safari 13.1+ with `-webkit-` prefix.
- `mix-blend-mode`: universal.
- No `composite: 'add'` dependence (wrappers make it unnecessary).
- If `Element.prototype.animate` is missing entirely, `S.anim.tween` applies end states instantly (the game still works, just without motion).

### 11.5 Save and resume

The principle stays: **the node is the unit of replay.** A save is still taken at node start. New rules:

1. **Commit first.** Any step that changes lasting state (cast spec, prop, character position, table items, scene) writes the new value into the engine model (`cast`, `S.state.stage`) **at the moment it starts**, then animates the view toward it. If the tab closes mid-walk, the next node snapshot (or the current one, which was taken before the walk) is consistent. Animations never hold state that exists only in the DOM.
2. **Snapshot additions** (all optional, defaulted when missing, so old `v1` saves load; C6):

```js
S.state.stage = {
  pos:   { pike: 'seat' },          // mark name per character if not at its default slot position
  items: { brown: 'toppled' },      // presentational table-item states
  light: 'normal'                   // persistent lighting (rarely non-normal at node boundaries)
};
```

   `fresh()` adds `stage: { pos: {}, items: {}, light: 'normal' }`. `load()` copies it if it's an object. The save key stays `spooms.save.v1`, because the change is additive.
3. **Transient state is never saved:** camera, shake, flashes, idles, mid-morph faces, ambient phase, particles, the talk state.
4. **Resume:** restore scene → `stage.pos` → cast (rigs built in place, no enter animation, expression applied instantly) → ambient start → `run(node)`. Lines replay with their animations (exactly what the player saw when entering the node).
5. **Clips that change state mid-node** (the flip removes Plonka and changes the scene) commit at their `impact` label. A reload after the flip but before the next node replays the node from its start, which replays the flip: correct, because the node snapshot predates it.
6. `#dev` hash gains `"pos"` and `"items"` for screenshot setups.

### 11.6 Hidden tabs and throttled panes

**Facts this design relies on:** in background tabs (and the desktop app's hidden preview pane), `requestAnimationFrame` stops, `setTimeout` is clamped to ≥1 s (and to about 1 minute under Chrome's intensive throttling after 5 minutes hidden), CSS and WAAPI animations keep their timeline time but don't render, and `finished` promises resolve late.

**Policy (D13):**

1. On `visibilitychange → hidden`: `S.anim.hidden = true`. Ambient loops and idle schedulers pause (saves battery). The engine keeps the *current* step running.
2. **Instant mode while hidden:** any blocking step that starts while hidden, or is still running when the page becomes hidden, is **finished immediately** (end state applied, `keep` sfx played once, the others dropped). The flow advances to the next line and then waits for the player's tap, exactly like a fast player skipping. Typewriter lines finish instantly when hidden (clock-based anyway).
3. On `visible`: resume ambient and idles, re-sync the stage mapping (a resize may have happened), and **do not replay** what was finished while hidden.
4. Mini-games keep their own `setInterval` timing (unchanged logic, C5). Note it in the Phase 8 docs: a hidden tab already distorts their timers today. Out of scope to change.
5. **Test hook:** `S.anim.debug.simulateHidden(bool)` drives the same code path without changing real visibility (§12.2).

---

## 12. Testing strategy

There is no test infrastructure in the repo today. Keep the no-build spirit: **tests are plain HTML pages** that load the game scripts, plus an *optional* Playwright script for automation. Nothing becomes a runtime dependency.

### 12.1 In-browser test pages (`tests/`)

- `tests/index.html`: loads `js/state.js` … `js/engine.js` and the clips in the same order as the game, then `tests/harness.js` (a 60-line assert/describe/it runner that prints to the page and to `console`, ending with `window.__TESTS__ = { passed, failed }`).
- Open by double-click like the game. Suites:
  - `anim.core.test.js`: seq/par/stagger ordering, skip semantics (end state reached, callbacks fired, non-`keep` sfx dropped), cancel (no orphan DOM, promises resolve `{cancelled}`), manual clock determinism, `commitStyles` end states, rate scaling.
  - `rig.test.js`: building a rig yields every `data-part`; `apply()` changes expression **without replacing nodes** (`isSameNode` before and after); mouth path command structure is constant across all 17 expressions; arm polar lerp never passes through the torso box for the `down ↔ raised` pair.
  - `steps.test.js`: the validator catches unknown steps, whos, marks and clips; the legacy `{who, cls}` shape still works; cues fire in order and accelerate on finish.
  - `engine.test.js`: running a node with `anim` blocks and advances correctly with simulated taps; `stop()` mid-clip leaves `#fx`/`#fx-back` empty and no running WAAPI animations (`document.getAnimations().length` equals the ambient count); resume restores `stage.pos`.
  - `content.lock.test.js`: see §12.4.

### 12.2 Deterministic time and headless runs

- `S.anim.clock.manual(true)` before booting the engine; tests call `clock.advance(ms)` and `S.engine.tap()` (a new tiny public wrapper around the internal `tap`).
- Seeded RNG: `S.anim.seed('test')`, so bottle arcs, idle choices and flap jitter are reproducible.
- **Mid-animation screenshots:** `#dev={"node":"c2_moped","t":2140,"freeze":true}`: boots to the node, runs in manual clock, advances to `t` ms, pauses everything (including CSS ambient via `document.getAnimations()`), and exposes `window.__FROZEN__ = true` for the screenshotter to wait on. Combined with a `"seed"` field for repeatability.
- **Hidden-tab simulation:**
  - Logic level: `S.anim.debug.simulateHidden(true)` → asserts that a running clip finishes instantly and the engine waits for a tap; `false` → ambient resumes.
  - Browser level (Playwright, Chromium): `page.evaluate(() => { Object.defineProperty(document, 'visibilityState', {value: 'hidden', configurable: true}); Object.defineProperty(document, 'hidden', {value: true, configurable: true}); document.dispatchEvent(new Event('visibilitychange')); })`. For real throttling, use a CDP session: `Page.setWebLifecycleState({ state: 'frozen' })` then `'active'`, and `Emulation.setFocusEmulationEnabled`. A scenario test: freeze during the MOPED, unfreeze, assert the game is on the "The waiter shuffles off" line (or later) and not stuck.
- **Optional automation:** `tests/run.py` (Python Playwright, matching the repo's Python `http.server` launch config): serves the repo via `http.server`, opens `tests/index.html`, waits for `__TESTS__`, exits non-zero on failure, and also runs the screenshot set (§12.3). It's documented as optional: the tests also run by opening the page by hand.

### 12.3 Visual regression

- **Rig golden set:** `tests/rig-gallery.html` renders every `character × expression × prop` both with the **old** `S.chars.draw` (vendored copy of today's `characters.js` as `tests/legacy/characters.v1.js`, test-only) and the new one, side by side. `run.py` screenshots both grids and compares with a pixel tolerance (≤ 0.5% pixels differing by more than 8/255, which allows anti-aliasing differences from the unified mouth path). Phase 3 cannot be accepted until this passes.
- **Key frames:** the frozen-time screenshots for each set-piece at labels (`moped@impact`, `moped@look`, `xmasFlip@apex`, `xmasFlip@impact`, `ebike@stop`, `duck@quack1`) at a 390 × 844 phone viewport and 1280 × 800 desktop. They're stored in `tests/shots/` and reviewed by eye when they change (they're not pixel-asserted, because animation art is expected to be tuned).
- **Manual QA playground:** `dev/rig.html` (not linked from the game): pick a character, click any expression, pose, prop, gesture or walk style, and scrub the time slider (manual clock). This is the main tool for tuning feel quickly, and is how the friends' look gets signed off.

### 12.4 Content lock (enforces C5)

`content.lock.test.js` walks every node in `S.story.nodes`, **deep-strips `anim` and `cue` keys** (and compares line-level `sfx` separately: each sound must still occur in the same line, either as `sfx` or inside its `anim`), serialises the remaining structure (functions via `.toString()`), and compares it to `tests/golden/story.json`, which is generated **once from the current `5min_branch` tip before Phase 1** and committed. Any change to text, branching, `fx`, `set` or `if` fails the test. Mini-game constants (`TIME`, `DURATION`, `LIMIT`, `BEST`, `ITEMS` prices, `EVENTS`, `S.LIMITS`) are snapshotted the same way. It's simple and blunt, and it makes it impossible to rebalance the game by accident while adding choreography.

---

## 13. Phased rollout

Each phase is a self-contained, shippable commit series on the animation branch. The game is fully playable at the end of every phase. Estimates are **focused engineering days** for one developer who knows the codebase (ranges reflect art-tuning uncertainty).

### Phase 0: Groundwork and baseline (0.5–1 d)

- Add `tests/` harness, `tests/golden/story.json` (generated from the current tip), the content-lock test and `tests/legacy/characters.v1.js`.
- Add the `#dev` perf overlay (a tiny, self-contained `js/devtools.js`, loaded only when the hash has `dev=`… keep it a normal script tag that no-ops otherwise).
- Record a perf baseline on one real Android phone and one iPhone (the MOPED and the flip).
- **Accept:** the tests page runs green; the baseline is recorded in `tests/PERF.md`; no game behaviour has changed.

### Phase 1: Animation core + engine plumbing (2–3 d)

- `js/anim/core.js` (clock, Scope, tween, js ticker, seq/par/stagger/race/wait/label, skip/cancel, motion level, visibility policy, seeded rand, safe).
- `js/anim/steps.js` with the grouping steps, `wait`, `sfx`, legacy `{who, cls}`, and the validator.
- `engine.js`: root, node and line scopes; `applyCommon` → plan; `when` handling; clock-based typewriter with cue hooks; skip/advance semantics; `stop()` cancels everything; `S.engine.tap()` for tests.
- Port `moped.js` and `xmasFlip.js` **minimally**: replace `sleep` with `S.anim.wait`, `el.animate` with `S.anim.tween`, adopt temporary nodes into the scope. The choreography is unchanged.
- Replace the global reduced-motion CSS rule (§11.2).
- **Accept:** a full playthrough feels the same as before; tapping during the MOPED skips cleanly to the look; `stop()` (restart button) mid-MOPED leaves no bottles or waiter; a hidden tab mid-line doesn't stall (the line is complete on return); core and engine tests pass; content lock is green.

### Phase 2: Stage, camera, lighting, transitions (1.5–2 d)

- New stage wrappers (`#camera`, `#shake`, `#grade`, `#transition`) in `index.html` and `style.css`; `js/stage.js` (stage space + ResizeObserver, marks, cam, shake, flash, light, setScene with transitions); scenes get `marks`.
- Card-then-scene ordering (§8.5); `flashIn`/`flashOut` with the tint-overlay approach and visual comparison against the old sepia.
- Move the MOPED and flip shakes to `#shake`.
- **Accept:** every scene change in the 5-chapter story uses a sensible default transition (`wipe` between locations, `flashIn/Out` for flashbacks, `cut` under cards); the camera resets at node start; the flashback look is judged equivalent; phone perf stays within budget in the flashbacks.

### Phase 3: Character rig, morphing, blink, breath, talk (4–6 d) — the big one

- Refactor `characters.js` into part builders (legacy `draw()` preserved), unified mouth paths, the eye lid model, extras always present.
- `js/rig.js`: build, apply, expr morph, arm polar tweening, prop attach/pop/swap, wrappers (`.mover`, `.breather`), blink, breathing, talk flaps with the envelope, listener glances.
- `engine.setCast/setExpr/setTalking/jump` go through the rig.
- **Accept:** the rig golden set matches (§12.3); expression changes visibly morph (about 180 ms) with no node replacement; every line's speaker flaps; listeners glance; blinking and breathing are visible but subtle; Rant Stopper's face still renders; perf idle cost ≤ 1 ms/frame.

### Phase 4: Locomotion, gestures, personality idles (3–4 d)

- Walk cycles (walk, run, waddle, shuffle, stumble), enter/exit from marks and sides, the gesture catalogue (§7.9), new arm poses, `look` targets, personality idle tables (§7.7), and `idle` mode steps.
- `dev/rig.html` playground.
- **Accept:** every gesture in §7.9 plays in the playground in full and reduced motion; Plonka, Geeza and Pike are recognisable by idle behaviour alone with the dialog hidden (the "squint test", judged by the user and friends); idles never fight story steps (priority test).

### Phase 5: Set-pieces as clips (3–4 d)

- `js/clips/moped.js` (full rewrite to the timeline, waiter rig, finale escalation), `js/clips/xmasFlip.js` (run-up, tuck, trail helper, spring tree, debris), `js/clips/setpieces.js` (ebike, duck, ramsay, monster ritual, fruitShoots rain, table-item steps); `js/fx.js` (burst, arcs, particles, trail, drip, steam, spit, tears, sparkle, question/exclaim); `S.events.*` adapters.
- **Accept:** every set-piece has a working reduced variant, skips to a correct end state at every label, plays back identically under the same seed (frozen-frame screenshots stable), and keeps the same stat effects and flags (content lock plus a clip-specific flag test).

### Phase 6: Scene ambient life (2–3 d)

- `js/ambient.js`; scene SVG hooks and classes; the crowd layer; Dave and Pyjama Man as actors; the pigeon; train parallax; rain overlay; Mersey and ferry; Chester clock and posh pigeons; kitchen microwave; hotel sea, domes and pensioners; xmas lights and chains; crash-scene legs; the hotel tiles as patterns; title-screen ambient.
- **Accept:** ≤ 12 ambient animations per scene on phones; every scene has at least 2 moving elements; ambient pauses when hidden, under mini-games and in reduced motion (where vestibular); perf within budget.

### Phase 7: Story choreography pass (2–3 d)

- Add `anim`/`cue` to `ch00`–`ch05` and `endings.js` per §10.
- **Accept:** the content lock is green (no text or logic changed); every node has at least one non-default animation beat; a full playthrough at normal speed has no "dead" line where nothing moves except text; a full playthrough by fast tapping never gets stuck, double-skips, or leaves the camera zoomed.

### Phase 8: Mini-game presentation upgrades (3–4 d)

- Menu Hunt peeking Plonka, live-rig Rant Stopper face, Hannibal Sniff trail and tint, Don't Spill It walking Pike with sloshing cups (§9.7).
- **Accept:** mini-game constants unchanged (content lock); results identical for scripted inputs (each mini-game gets a test that drives inputs through its DOM under the manual clock where its timers allow, or a fixed `Math.random` stub, asserting the same result and `applyFx` deltas as the legacy version); each mini-game scope is cleaned up on finish.

### Phase 9: Polish, audio, accessibility, perf (1.5–2 d)

- `S.audio.play(name, {when})`; the sfx skip rule review; optional voice blips (off by default); the "Calm mode" title toggle; HUD count-ups and the MOPED counter stamp; the receipt print-in; a final phone perf pass; README/PLAN notes for authoring steps.
- **Accept:** the perf budget is met on both reference phones; reduced motion is reviewed end to end; authoring docs exist (`ANIMATION_AUTHORING.md`, a short "how to add a gesture/step/clip" guide).

**Total:** about **21–32 focused days**. Phases 2 and 3 are independent after Phase 1 and could run in parallel (different files: `stage.js`/scene CSS vs `characters.js`/`rig.js`). Phase 6 depends only on Phase 2. Phases 5 and 7 need 3 and 4. A minimal "feels alive" cut is **Phases 0–4 + MOPED from Phase 5 (≈ 12–17 d)**: blinking, breathing, talking, morphing, walking characters and a proper MOPED.

### 13.1 File-by-file change list

| File | Change | Phase |
|---|---|---|
| `index.html` | New stage wrappers (`#camera`, `#shake`, `#grade`, `#transition`), slot inner wrappers created by the rig (not hard-coded), new script tags in the order of §3.2, removal of `js/moped.js` and `js/xmasFlip.js` tags in favour of `js/clips/*` | 1, 2, 5 |
| `css/style.css` | Wrapper layout (`#camera`/`#shake` fill the stage); move `bob` to `.breather`; delete the dead `.slot.flip` keyframes; remove the `.slot.enter/exit/jump svg` keyframes once the rig owns them; ambient keyframes (lamps, steam, crowd, rain, waves, twinkle, legs); `#grade` / `#transition` styles; flashback tint and vignette on `#grade`; the scoped reduced-motion rules; `.slot` drop-shadow moved off the `svg` | 1–6 |
| `js/state.js` | `fresh().stage`; tolerant `load()` of `stage`; `S.meta.motion`, `S.meta.voices` | 1, 9 |
| `js/audio.js` | `play(name, {when})` | 9 |
| `js/anim/core.js` | **New.** §4 | 1 |
| `js/anim/steps.js` | **New.** Step registry, planner (`when`/cue split), validator, shorthand parser | 1, 3–5 |
| `js/characters.js` | Refactor into part builders with `data-part`; unified mouth and brow geometry tables; lid-model eyes; extras always present; new props (`phone`, `toast`, `cups3`, `sachet`) and new arm poses; e-bike wheel groups; waiter as parts; legacy `S.chars.draw/waiter` kept | 3, 4 |
| `js/rig.js` | **New.** §7 | 3, 4 |
| `js/scenes.js` | `marks` per scene; classed or grouped animatable pieces (lamps, steam hooks, Dave/Pyjama actors, pigeon, windows, crowd layer, rain overlay hooks, sea, chains, lights, legs, microwave, train window patterns, clock hands, toilets sign); `tableItems` `data-item` groups; hotel tiles to patterns; `ambient` lists | 2, 6 |
| `js/stage.js` | **New.** §8.1, §8.4, §8.5 | 2 |
| `js/ambient.js` | **New.** §8.2 (+ scene actors) | 6 |
| `js/fx.js` | **New.** Burst, arcs, particles, trail, drip, steam, spit, tears, sparkle, stink, question/exclaim. Extracted from `moped.js`/`xmasFlip.js` | 5 |
| `js/engine.js` | Scopes, `anim` planning, `when`, cues, clock-based typewriter, rig-backed cast, skip semantics, `stop()` cleanup, `resume()` with `stage.pos`, `S.engine.tap()` | 1, 3 |
| `js/hud.js` | Count-up values, MOPED stamp (via `S.anim`, reduced-motion aware) | 9 |
| `js/moped.js` → `js/clips/moped.js` | Minimal port (Phase 1), full timeline rewrite (Phase 5) | 1, 5 |
| `js/xmasFlip.js` → `js/clips/xmasFlip.js` | Same | 1, 5 |
| `js/clips/setpieces.js` | **New.** ebike, duck, ramsay, monster, fruitShoots, endings helpers | 5 |
| `js/minigames/*.js` | Presentation-only upgrades with their own scopes (§9.7). No logic changes | 8 |
| `js/story/ch00–ch05.js`, `endings.js` | Add `anim`/`cue` fields only | 7 |
| `js/main.js` | Title-screen ambient, "Calm mode" toggle, `#dev` extensions (`t`, `freeze`, `seed`, `perf`, `pos`, `items`, `motion`); `still` → `S.anim.motion = 'off'` | 2, 6, 9 |
| `js/devtools.js` | **New**, dev-only perf overlay | 0 |
| `dev/rig.html` | **New**, the rig playground | 4 |
| `tests/*` | **New.** §12 | 0+ |
| `PLAN.md` | A short pointer to this plan and the authoring guide | 9 |

---

## 14. Decision log

| # | Decision | Why | Alternatives rejected |
|---|---|---|---|
| D1 | **Own small animation layer on WAAPI plus one rAF ticker** | Needs token-scoped cancel, skip-to-end, a deterministic manual clock and the "never break the game" safety, which libraries don't give together. WAAPI is already used and is compositor-backed for HTML. About 500 lines is cheaper to own than to adapt. | **GSAP** (free now; it could be vendored as a classic script and works on `file://`): excellent timelines, but the scope/token, manual-clock and skip semantics would still have to be built on top; that's kept as the fallback if path morphing becomes a time sink (vendor `gsap.min.js` into `js/vendor/`). **anime.js / Motion One**: the same issue, and more ESM-first. **CSS-only**: can't await, seek or skip reliably. |
| D2 | **Keep SVG characters, refactor into a part tree** | Keeps the art, crisp scaling and `file://`; parts allow morphing and FK. | **Canvas sprites/spritesheets** (needs re-drawn art, loses crispness, more memory). **Lottie** (needs After Effects art and a player library). **Rive** (a runtime plus an authoring tool; overkill for three cartoon blokes). |
| D3a | **Path morph by numeric lerp of a unified command structure** | Works in every browser and with the manual clock; the mouth set is small and parametric already. | **CSS `d: path()` transitions** (no Safari support for animating `d`). **SMIL `<animate>`** (works, even in Safari, but per-SVG-root timing is hard to integrate with skip/seek/scope). **Flubber-style shape interpolation** (a library, and unnecessary when we control the geometry). |
| D3b | **Arms: polar interpolation of the existing 3-point poses** | Zero re-authoring of today's poses; no arms passing through bodies; handles pose-length differences. | **Fixed-length 2-bone IK** (would subtly change today's poses). **Raw point lerp** (arms collapse through the torso). |
| D4 | **Infinite loops = CSS keyframes; awaited, one-off or seeked = WAAPI or ticker** | Clear rule (fixes the "mix" pain point). CSS loops cost no JS and throttle themselves. Everything that matters for flow goes through `S.anim`. | All WAAPI (more bookkeeping for loops nobody awaits). All CSS (can't sequence). |
| D5 | **Nested wrapper elements, one owner per animated property** | Robust composition (walk + jump + breath + talk bob all at once), no `composite` support needed. | WAAPI `composite: 'add'` (newer; Safari support is late, and harder to reason about). Matrix composition in JS (main-thread cost, breaks compositor-only). |
| D6 | **Two authoring levels: inline `anim` steps on lines, named JS clips for set-pieces** | Lines stay readable data; complex set-pieces get code. `event:` keeps working through adapters. | Everything as data (set-pieces like MOPED need choices, randomness and computed targets: a data DSL would grow into a programming language). Everything as code (loses the at-a-glance choreography in the story files). |
| D7 | **Default `when` by step type (movement `before`, gestures `with`)** | Authors rarely need to think about timing; walking while text types looks wrong, gestures while talking look right. | A single global default (forces `when` on most lines). |
| D8 | **Tap = skip the animation (consumed); the next tap advances; 250 ms swallow** | Respects impatient players without losing lines to double-taps. | Tap skips *and* advances (players miss punchlines). Animations unskippable (frustrating on a replay). |
| D9 | **Commit-first state; never save mid-animation state** | Makes save/resume trivially consistent and keeps "node is the unit of replay". | Saving animation progress (complex, brittle, with no player value in a 7-minute game). |
| D10 | **`data-part` names, not global ids, inside rigs** | Clones (motion trail) and second instances (mini-game faces) would collide on ids. | Ids with per-instance prefixes everywhere (noisy; easy to forget in clones). |
| D11 | **Stage space (800 × 450) with named marks, one measurement per resize** | Deterministic positions for tests, no layout thrash, and the authoring vocabulary ("walk to the bar") matches the scenes. | Per-animation `getBoundingClientRect` (today; non-deterministic, layout reads mid-animation). |
| D12 | **Respect the OS reduced-motion setting, plus an in-game "Calm mode" override** | Accessibility by default; the friends' showing can force full motion; motion-sick players get a switch without OS settings. | OS only (no way to opt in or out per game). In-game only (ignores an accessibility preference). |
| D13 | **Hidden tab: finish blocking steps instantly; pause ambient** | The flow never stalls behind throttled timers (the observed preview-pane issue); returning shows a consistent state waiting for a tap. | Pause the whole game while hidden (WAAPI and timers can't be reliably paused mid-flight across browsers without extra bookkeeping, and it adds nothing). Ignore (today: looks frozen). |
| D14 | **Tests as plain HTML pages plus optional Python Playwright** | Matches the no-build ethos; the repo already uses Python for its dev server. | npm + Jest/Vitest with jsdom (jsdom has no WAAPI or layout, and it adds a toolchain). |
| D15 | **Characters stay front-facing; sideways walking via squash and pupils, no mirrored sprites** | The art is frontal; mirroring would put Plonka's stick on the wrong side and needs asymmetric fixes. | Mirror `scaleX(-1)` on walk direction. |
| D16 | **Off-stage speakers (staff, manager, Naiara…) are not added as full rigs** | Keeps the scope sane and content unchanged. Background actors (Dave, crowd, pensioners) give life without new main characters. | Full rigs for all speakers (a big art cost, and would change staging). |
| D17 | **Flashback sepia: filter on the static scene only, blend-mode tint on the cast** | Avoids re-filtering animated characters every frame on phones. | Keep `filter` on `#cast` (a perf risk once characters animate); bake sepia palettes into every flashback scene and character (a large art cost). |
| D18 | **No change to typing speed** | C5 (feel and length of the 5-minute cut); flap envelopes and cue acceleration solve sync instead. | Slower typing to match the mouths (changes pacing). |

---

## 15. Risks and mitigations

| # | Risk | Likelihood / impact | Mitigation |
|---|---|---|---|
| R1 | The characters refactor subtly changes the art the friends know | M / H | Golden-set visual diff against the vendored v1 renderer (§12.3); Phase 3 is gated on it; the unified mouth geometry is ported coordinate by coordinate. |
| R2 | Phone perf collapses with animated rigs, ambient and filters | M / H | Phase 0 baseline; a budget per phase; compositor-only wrappers; the ticker sleeps when idle; the ambient priority list with auto-drop; the D17 flashback approach with its fallback ladder; hotel tiles to patterns; the drop-shadow moved off inner SVGs. |
| R3 | Safari quirks (SVG transform origins, `commitStyles`, `clip-path`) | M / M | Inner SVG motion uses JS-written `transform` *attributes* with explicit pivots (no CSS `transform-origin` on SVG children); feature-detect `commitStyles` with a manual fallback; `-webkit-clip-path` for iris, with fallback to `fade`. Test on an iPhone in Phases 2, 3 and 5. |
| R4 | Skip or cancel bugs leave the game stuck or with orphan DOM | M / H | All handles owned by scopes; promises never reject; `stop()` asserts zero non-ambient animations in dev; engine tests for tap storms and restart mid-clip; `S.anim.safe` around every step; the validator. |
| R5 | Choreography accidentally changes story content or balance | L / H | Content-lock test (§12.4) from Phase 0; mini-game constant snapshots; review rule: diffs in `js/story/` may only touch `anim`/`cue`. |
| R6 | Old saves break | L / M | Additive snapshot fields, tolerant `load()`, same save key; a test loading a v1 save fixture. |
| R7 | Talk flaps look robotic at 9 ms/char typing | M / L | Speech envelope plus jitter plus vowel/punctuation shaping (§7.6); tune in the playground; it's cheap to adjust. |
| R8 | Scope creep (every line gets a 2-second dance) slows the 5-minute cut | M / M | Rule of thumb in the authoring guide: `with`-timed gestures ≤ 700 ms, `before` steps ≤ 1200 ms except set-pieces; Phase 7 acceptance includes a fast-tap playthrough time within +10% of today's. |
| R9 | Hidden-tab policy surprises (e.g. returning mid-MOPED to see it already done) | L / L | Intended and consistent; the line after waits for a tap. Documented. |
| R10 | Path morph code becomes a time sink | L / M | The geometry is controlled; fallback is to cross-fade between two stacked mouth paths (opacity) for the problematic pairs, or vendor GSAP (D1 note). |
| R11 | `file://` restrictions bite (e.g. a future dev wants to load JSON) | L / M | Constraint C2 is stated in the authoring guide; the test pages also work from `file://`. |

---

## 16. Appendix: observations found while auditing (not fixed)

These were noticed while reading the code. They are **not** part of this plan's changes (this session changes no game code) and are listed for the owner to triage:

1. `css/style.css` keeps `.slot.flip svg` and `@keyframes flip`, which nothing uses since `js/xmasFlip.js` took over (dead code). The plan deletes them in Phase 1/3.
2. `js/minigames/rantStopper.js`: the header comment says "Survive 30 seconds", `DURATION` is 20, and the `calm` result text says "Thirty seconds without a meltdown". That's a content inconsistency, so it's deliberately left alone under C5. It's the owner's call.
3. `PLAN.md`'s branch summary calls chapter 4 "Doris & the Tree", but `ch04.js`'s card says "The Milk & the Tree" (a recent rename). That's docs only.
4. `engine.js` `setCast` exit uses `setTimeout(…, 320)` and `jump()` uses `setTimeout(…, 650)` without token checks. They're harmless today because they check `cast[name]`/remove classes, but they're the kind of untracked timer Phase 1 removes.
5. `#dev={"still":true}` freezes CSS animations but not WAAPI ones (MOPED, flip). Phase 1's `motion: 'off'` fixes this for screenshots.
6. `moped.js` and `xmasFlip.js` measure layout with `getBoundingClientRect` mid-sequence. That's fine at runtime, but makes positions depend on window size (addressed by stage space in Phase 2).
