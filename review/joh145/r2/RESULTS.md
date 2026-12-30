# JOH-145 round 2 review

Head `8e42cd5125d350ce41b597dc09aa97a1a4a862d7` on `build/joh145-stadium-res-crowd`. Base `51509d7`. Measured 2026-12-30. Same method as round 1: paired fresh-page SwiftShader, iPad 1194×834 dsf 1, bat pose, settle 12, 2 s rAF, sequential stadium then legacy, no concurrent Chrome.

## Verdict

**FAIL the fps gate.** Gemini's r2 perf pass did not lift shipped 720×450 SwiftShader fps to 80% of legacy. Crowd, wall, budgets, dispose, and locked duplication still pass. Do not merge.

## 1. FPS (shipped 720×450 + drawImage blit)

| Pair | Stadium | Legacy | Ratio |
|---|---|---|---|
| Primary (same method as r1) | 26.90 | 48.12 | **55.9%** |
| Confirmation | 32.82 | 48.39 | **67.8%** |
| Round 1 floor | 29.90 | 47.38 | 63.1% |

Both pairs miss ≥80%. 960×600 was not remeasured on the shipped blit path because 720×450 already missed.

## 2. Dispose (5 live WebGL cycles)

PASS. After each `mg.close()`, geometries/materials/textures/canvases returned to 0. Live counts stayed 80 / 18 / 9 / 1. Renderer: WebGL 2.0 SwiftShader.

## 3. Settled draws / tris (≤90 / ≤180k)

PASS. Worst settled view: fly/follow **19 draws / 11664 tris**. Bat 24 / 6788. Park and derby 22 / 6608. Pitcher 18 / 5580. Replay 18 / 3508.

## 4. Visual

Canvas bitmaps, dsf 1, internal render 720×450 stretched to 960×600:

- iPad 1194×834: `ipad-bat.png`, `ipad-fly.png`, `ipad-park.png`, `ipad-derby.png`, `ipad-legacy-bat.png`
- Desktop 1440×900: `desktop-bat.png`, `desktop-fly.png`, `desktop-park.png`, `desktop-derby.png`, `desktop-legacy-bat.png`
- Five camera presets: `ipad-preset-batter.png`, `ipad-preset-pitcher.png`, `ipad-preset-follow.png`, `ipad-preset-fielding.png`, `ipad-preset-replay.png`

Crowd target 7: **PASS**. iPad bat band y=204..246, **43 px**, 100×40 crop has 2094 distinct RGB colors.

Outfield wall `BackSide`: **PASS** on batter, follow, fielding, replay, bat, fly, park, and derby. Pitcher camera looks toward home, so the CF wall is behind the camera; the home-bowl crowd is visible and upright.

No stand or roof underside in the top 35% of those views.

12 visual targets: 1–11 hold on the bitmaps. Target 12 budgets pass; target 12 fps fails.

## 5. Duplication (locked formula vs merge-base `51509d7:ballpark3d.js`)

**17.34% (211/1217).** Gemini's 18.98% is the unlocked count that does not consume merge-base lines (231/1217). Locked formula keeps 1-to-1 unused-line matching. Round 1 was 17.41% (207/1189).

## 6. Throwaway direct-canvas experiment (not shipped, not pushed)

Removed the offscreen 720×450 buffer and `drawImage` blit. Stadium rendered straight to a visible canvas, CSS-scaled.

| Path | Stadium | Legacy | Ratio |
|---|---|---|---|
| Direct 720×450 | 48.00 | 49.27 | **97.4%** |
| Direct 960×600 | 37.47 | 50.91 | **73.6%** |

Direct 720×450 clears 80%. Direct 960×600 still misses. HUD stayed on the hidden 2D canvas in this probe.

## Precheck

`npm run precheck` 8/8. `tests/joh145-stadium-res.test.mjs` and `tests/joh135-stadium-hero.test.mjs` pass. Hollow-arc test still reads 21 live bowl meshes.
