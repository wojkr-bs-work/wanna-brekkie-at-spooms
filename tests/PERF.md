# Performance baseline

## The dev overlay

`js/devtools.js` is a no-op unless the URL hash contains `dev=` with JSON that has `"perf": true`. It then shows,
bottom-left, updated about twice a second:

- frame time p50 / p90 / max over a rolling 2 s window (via `requestAnimationFrame`),
- `document.getAnimations().length`,
- the JS-ticker tween count (`S.anim.debug.ticker()`),
- the number of SVG nodes under `#stage`,
- the running ambient animations per scene (`S.ambient`, Phase 6) and the device budget (12 on phones, 20 on desktop, 8 on low-end).

Ambient counts per scene at full motion (budget 20 desktop / 12 phone): table 19 / 12, bar 7, outside 6, hotel 4, xmas 11,
xmasCrash 12, kitchen4am 5, train 6, town Manchester 5 / Liverpool 3 / Chester 5.

Examples (the `#dev` hash is also read by `js/main.js`, so these jump straight to a node):

```
index.html#dev={"node":"c2_moped","perf":true}
index.html#dev={"node":"c1_table","perf":true}
```

For the Christmas-tree flip, jump to the node that triggers it (search `js/story/` for `xmasFlip`) with `"perf":true`.
Note the hash must be valid JSON; on a phone, type it in the address bar or serve over LAN.

## How to measure

Open the URL, let the sequence play, and note the worst p90 and max shown during it (take a screenshot).
Repeat 3 times and record the median.

## Baselines

Pending: to be measured on a real Android phone and iPhone by the owner.

| Device | Browser | Scene | p50 (ms) | p90 (ms) | max (ms) | anims | SVG nodes |
|---|---|---|---|---|---|---|---|
| Android phone (model: ) | Chrome | MOPED (`c2_moped`) | | | | | |
| Android phone (model: ) | Chrome | Christmas-tree flip | | | | | |
| iPhone (model: ) | Safari | MOPED (`c2_moped`) | | | | | |
| iPhone (model: ) | Safari | Christmas-tree flip | | | | | |
| Desktop (optional) | | MOPED (`c2_moped`) | | | | | |

No numbers have been recorded yet; none were measured in Phase 0.


## Phase 9 animation-count pass (measured, not frame times)

Method: the manual clock (`S.anim.clock.manual(true)`), `S.anim.debug.forceVisible(true)`, full motion, a 390 px wide viewport (phone
ambient budget 12), the real scenes and clips. Every 50 ms of clock time the counts below were sampled and the maximum kept.
"anims" is `document.getAnimations().length` (CSS ambient loops, breathing, blinks and tweens together); "WAAPI" is
`S.anim.debug.waapi().length` (tweens made by `S.anim`, ambient CSS loops not included); "ticker" is `S.anim.debug.ticker()` (JS
tweens on the single rAF loop). Budgets (ANIMATION_PLAN.md 11.3): ticker <= 8, WAAPI <= 30 in set-pieces, ambient <= 12 on phones.

| Scenario (390 px) | anims | WAAPI | ticker | ambient | Budget |
|---|---|---|---|---|---|
| Table scene idle for 30 s (ambient + all three idle schedulers) | 16 | 0 | 3 | 12 | ok |
| MOPED (`moped` clip, normal) | 41 | 23 | 4 | 12 | ok |
| MOPED finale (`finale: true`, 9 bottles) | 45 | 27 | 4 | 12 | ok (was 36 WAAPI, see below) |
| `c2_moped` node, 25 s | 29 | 12 | 3 | 12 | ok |
| Christmas-tree flip (`xmasFlip`, xmas scene) | 25 | 21 | 4 | - | ok |
| Don't Spill It (frozen-frame run, 6 s of clock) | 3 | 1 | 1 | 0 (covered) | ok |

Findings and fixes:

- The MOPED finale peaked at **36** tracked WAAPI animations (the normal one at 30), almost all of them glass shards: the impact burst
  (14), the last landing (8) and a few 3-shard landings overlapped. Shard counts were trimmed (impact 14 -> 12, landings 3 -> 2, last
  big landing 8 -> 6); peaks are now 23 / 27. `tests/polish.test.js` asserts WAAPI <= 30 and ticker <= 8 for the finale.
- Ticker tweens never went above 4 in any scenario (the budget is 8).
- `will-change`: nothing in the CSS or the JS sets it, and computed `will-change` was `auto` on every element in every scenario above.
  WAAPI transform / opacity animations get their own compositor layer while they run, so the "only while animating" rule holds
  trivially (no permanent layers). Add it only if a real phone shows a first-frame hitch.
- The ambient budget held: 12 on a phone in every scene sampled (the table scene sits exactly at the cap; the tail drops by priority).
- HUD count-ups and the MOPED stamp are tracked as `ui` handles: at most 6 short tweens (<= 420 ms), never during a set-piece's peak.
- Hidden panes: the counts above were taken with `forceVisible`, as the browser pane is often hidden; frame times were not read.

Real-phone frame times (p50 / p90 / max from the overlay) remain **pending: owner to measure** with the table above.
