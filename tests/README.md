# Tests

No build step, no dependencies. Everything works from `file://`.

## Browser tests

- Double-click `tests/index.html`, or
- serve the repo and open `/tests/`:

  ```
  python -m http.server 8417 --bind 127.0.0.1
  # then open http://127.0.0.1:8417/tests/
  ```

The page prints a pass/fail list and sets `window.__TESTS__ = { passed, failed, done, failures }`
(handy for automation: wait for `done`). The game's scripts are loaded exactly as in `index.html`; the DOM
skeleton is in a hidden container so `js/main.js` boots harmlessly.

Suites:

- `content.lock.test.js` - story nodes (with `anim`/`cue` stripped), line-level `sfx`, `S.LIMITS`, `S.ENDINGS`,
  `S.STATS` against `golden/story.golden.js`.
- `rig.golden.test.js` - "rig golden (string equality, v1)": `S.chars.draw` equals the vendored
  `legacy/characters.v1.js` (`S.charsV1`) for every character x expression x prop. Phase 3 relaxes this to a pixel comparison.
- `anim.core.test.js` - S.anim: seq/par/stagger/race ordering, skip, cancel, manual clock, rate, hidden policy, WAAPI fallback.
- `steps.test.js` - shorthand, `when` lanes, legacy shape, unknown steps, sfx skip rule, cues, validator.
- `stage.test.js` - S.stage: stage-space mapping round trips, marks for every scene, camera clamp / reset / skip / cancel, shake, light, flash, every scene transition (one layer, flashback state, skip, cancel), reduced motion.
- `story.anim.test.js` - the story choreography (Phase 7): every `anim` validates, cues find their words, pacing (R8), and automated playthroughs on the manual clock (fast taps / normal pace / anim stripped) that report the before and after playthrough time.
- `ambient.test.js` - S.ambient (Phase 6): frame 0 of every scene against the vendored `legacy/scenes.v1.js` (pixels, canvas only), every scene
  starts >= 2 ambient elements inside the 12 / 20 budget, the tail drops in priority order, stop / scene change / `engine.stop()` leave no handles
  or nodes, hidden / `#mg` / `#title` / transitions pause it, reduced motion drops the vestibular loops, the actors (Dave, pigeon, door, crowd,
  pensioners, microwave) resolve and are skippable, and the `ambient` step. The tests page has no stylesheet, so keyframes are not observable:
  the tests read classes, handles and DOM state.
- `engine.test.js` - clock-based typewriter, tap skip/advance + swallow window, cues, stop() cleanup (MOPED, flip), hidden tabs, resume, card-then-scene ordering, wipes on line-level scene changes, camera reset at node start.

The harness forces `A.motion = 'full'` and `S.anim.debug.forceVisible(true)` around every test, so results do not depend on the machine's reduced-motion setting or on the test pane being a background tab.

## Node checks

```
node tests/tools/run-node.js
```

Runs the whole browser suite headlessly against a stub DOM (no Web Animations API, so it exercises the
no-WAAPI fallbacks). The browser page remains the real check.

```
node tests/tools/check-lock.js
```

Re-extracts the story and the mini-game constants (`TIME`, `DURATION`, `LIMIT`, `BEST`, `ITEMS`, `EVENTS`,
`TOPICS`, `SUSPECTS`, `CULPRIT`, ...) from the source and compares them with `golden/story.golden.js` and
`golden/minigames.golden.json`. Exits 1 on any difference.

To change the goldens on purpose (i.e. when story content or balance is deliberately changed):

```
node tests/tools/snapshot-story.js
node tests/tools/minigame-consts.js
```

Review the diff of `tests/golden/` before committing. Diffs under `js/story/` that only touch `anim`/`cue` must not need this.
