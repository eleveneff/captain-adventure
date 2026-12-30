# JOH-145 round 3

Head after this commit. Base `51509d7`. Stadium renders straight to a visible 720×450 canvas, CSS-scaled under the 960×600 HUD overlay. No offscreen `drawImage` blit.

## FPS (live HUD compositing)

| Pair | Stadium | Legacy | Ratio |
|---|---|---|---|
| 720×450 pair 1 | 43.71 | 48.94 | **89.3%** |
| 720×450 pair 2 | 47.93 | 50.13 | **95.6%** |
| 960×600 pair | 38.86 | 51.30 | **75.8%** |

Both 720×450 pairs clear 80%. 960×600 misses, so the shipped size stays 720×450.

## Other gates

- Crowd target 7: iPad bat band y=204..246, **43 px**, 2087 distinct RGB colors in a 100×40 crop.
- Wall `BackSide` visible on batter, follow, fielding, replay. Pitcher looks toward home.
- No stand/roof underside in the top 35%.
- Worst settled draws/tris: fly/follow **19 / 11664**.
- 5-cycle dispose: geometries/materials/textures/canvases 0; stadium WebGL contexts 0.
- Locked duplication: **17.34% (216/1246)**.
- Precheck 8/8. `joh145-stadium-res` fails r2's blit path.
- Tap mapping: HUD canvas stays the hit target; iPad and desktop teams-card taps moved cursor 0 → 1.
