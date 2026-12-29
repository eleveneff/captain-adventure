# Sports parity harness

Locks the current Captain Adventure sports mini-games before a `CASportsCore` rewrite.
Zero browser. Plain Node. Default path is **legacy**.

```bash
node tests/sports-parity/run.mjs
CA_SPORTS_IMPL=legacy node tests/sports-parity/run.mjs
CA_SPORTS_IMPL=core CA_SPORTS_CORE=sports-core.js node tests/sports-parity/run.mjs
RECORD=1 node tests/sports-parity/run.mjs   # rewrite goldens; do not use this to hide a feel or coin change
```

`npm run precheck` runs this suite. Keep it well under 10 seconds.

## What a rewrite must satisfy

The same tests run against `legacy` and `core`. A rewrite passes only when every golden fixture still matches.

### Adapter

`tests/sports-parity/adapter.mjs` loads one implementation:

| `CA_SPORTS_IMPL` | What loads |
| --- | --- |
| `legacy` (default) | `arcade/teamColors.js`, `sports-feel.js`, `gridiron.js`, `homerun.js`, `ballpark3d.js`, `ballgame.js`, `fieldgoal.js` |
| `core` | `arcade/teamColors.js` plus `sports-core.js` (or `CA_SPORTS_CORE`) |

Core must install the same globals the tests call:

- `CASports` (`clampDt`, `rng`, `reducedMotion`, `motionPaused`, `isMuted`, `audio`, `installPhoneHud`, `removePhoneHud`, `awardCup`, `ensureArcade`, clubs, skill)
- `CAGridiron` (`game`, `create`, `step`, `select`, `hike`, `DIFF`, `QUARTER`, `HALF`, `answerHalf`, `playList`, `SCHEMES`, `dispose`)
- `CAHomeRun` (`game`, `create`, `step`, `WINDOWS`, `DURS`, `KINDS`, `dispose`)
- `CAFieldGoal` (`game`, `create`, `step`, `DIFF`, `freshWind`, `dispose`)
- `CABallgame` (`create`, `step`, `INNINGS`, `RATINGS`, `dispose`)

Host wiring in `index.html` still swaps `defs.football`, `defs.tecmo`, and `defs.baseball` onto those `game` objects. Leave (`re()`) still calls `dispose(g)` and then sets `g = null`.

### 1. Outcomes and economy (coin values must not change)

For each game the suite scripts four sessions: a strong/perfect run, all misses, mixed, and quit-early.

Recorded and asserted:

- host score
- stars / result tier (`endTitle` / `great` bands)
- **exact** host bonus coins from the live formula in `index.html`:

```text
H = round(bonus(score)); if score > 0 then H = max(1, H)
award = min(perPlayCap=10, H, dailyCap=30 − todayUsed)
```

- ticket cost: field goal **8**, Gridiron **22**, baseball (derby or 3-inning) **22**
- replay award after the first award is added to `todayUsed`
- Gridiron halftime: clean set pays **20** only when the math gate has not already paid; otherwise **0**
- Gridiron cup: first win of the day pays **20**; same-day replay pays **0**
- 3-inning baseball: `paid` stays **0**; runs must not enter host score
- 3-inning all-miss (takes/whiffs): current legacy can stall because `freshPA` zeros the count; goldens record that stall
- quit-early: Leave does not run the end-card award (ticket was already spent at start)

Bonus functions that must stay:

- Gridiron `min(10, floor(score/3))`
- Field goal `score/3`
- Derby `score/2.5`

Do not “fix” legacy scoring quirks in the rewrite without updating the fixture on purpose. Known quirks are listed in `fixtures/known-legacy.json`.

### 2. Lifecycle

Start → play → Leave or finish.

- `dispose()` runs once and is safe to call twice
- music `setTimeout` is cleared (`CASports.audio.stopMusic`)
- `#mg.ca-sports-hud` is removed
- Gridiron turf/sprite caches are dropped
- three start/stop rounds leave no pending sports timeouts and no HUD class
- sports modules themselves add no window listeners (the host owns those)
- THREE geometry/material/texture counts stay 0/0 (these games are canvas/WebGL, not THREE)
- `ballpark3d.js` today only nulls `gl` on dispose; a rewrite that allocates GPU buffers must delete them, and the fixture records the legacy leak

### 3. Guards

- `clampDt`: cap `0.05`, reject negative and `NaN` as `0`
- `CAReduceMotion` / `state.reduceMotion` / `prefers-reduced-motion`
- mute: `state.sound === false` (and `CASfx.muted`)
- `__videoPause` pauses motion FX (`motionPaused`)
- **Legacy:** `CaptainAdventure.paused` is not read by the sports modules

### 4. Input mapping

Host key map (from `index.html`):

- arrows and `W`/`Z`/`A`/`S` → directions (`D` unused)
- Space / Enter / J → `action`
- X / K → `b`
- C / F → `dive`
- 1–6 → `n1`–`n6`

Each game’s `pad` and `keys` strings are golden. Effects locked by play: field-goal action locks aim then power; Gridiron dash/steer; derby aim and Power; baseball club-pick action.

### 5. Feel envelope

Golden numbers, exact unless noted:

- Field goal `DIFF` aim/power/window/wind, start 20 yards, +5 per make, cap 55, flight 1.15s, replay 2s, hit-stop 0.07, last-second under 8s or kick 10
- Derby `WINDOWS`, `DURS`, four pitch kinds, wind-up 0.9s
- Gridiron `QUARTER` 90, `SCALE` 1.17, `DIFF` react/speed/intercept, eight plays, four schemes
- Shared skill tables

A rewrite may change internals. It may not silently change these observable numbers.

## Known legacy (do not “fix” in the rewrite PR unless asked)

See `fixtures/known-legacy.json`. The harness records them so a rewrite that accidentally changes them is visible, and so a rewrite that copies them stays honest.

## Files

- `adapter.mjs` — impl switch
- `harness.mjs` — DOM/audio/timer/WebGL stubs, host payout math
- `run.mjs` — suite
- `fixtures/*.json` — goldens recorded from legacy `main` at the parity commit
