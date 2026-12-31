# Neon FX (`neon-fx.js`)

Portable neon ride look for three.js r186. The module has **no game globals**. Pass `THREE`, `scene`, `camera`, and `renderer`. Captain Adventure uses it only on the Lewis & Clark toboggan. Princess Explorer and American Beginnings RPG can import the same file.

## API

```js
import {
  NEON_PALETTE,
  createNeonTheme,
  createNeonFx,
  makeNeonTrackTexture
} from "./neon-fx.js";

const theme = createNeonTheme(); // palette, fog, exposure, pool sizes
const fx = createNeonFx({ THREE, scene, camera, renderer, theme, streaks: true });

fx.enter();                       // save fog/background/renderer, apply neon look
fx.glossyFloorMaterial({ map });  // Phong glass floor
fx.emissiveMaterial({ color });   // neon props
fx.fakeBloomMaterial();           // additive sprite/ribbon glow
fx.holoMaterial();                // translucent emissive gate/arch
fx.makeNeonEdges(spots);          // additive halo edge lights
fx.makeGlowField({ count, color, size }); // coin/prop halo cards
fx.burst(x, y, z, "boost");       // pooled sparks: boost | coin | near
fx.update(dt, { x, y, z, yaw, speed, speed01, time, quiet });
fx.exit();                        // restore saved scene + renderer state
fx.dispose();                     // exit + dispose owned geo/mat/tex only
```

Helpers:

| Export | Role |
|---|---|
| `NEON_PALETTE` | cyan / magenta / gold / glass hex |
| `createNeonTheme()` | theme object other games can retint |
| `makeNeonTrackTexture(THREE)` | dark-glass canvas with cyan/magenta streaks |
| `makeNeonEnvMap(THREE)` | cheap equirect reflection for Phong glass |
| `createNeonFx(...)` | trail ribbon, spark pool, glow cards, speed streaks, dispose |

## Captain Adventure

`v82-toboggan.js` builds its own scene, then calls `createNeonFx`. Entering the ride turns the look on. `stop()` / `dispose()` call `fx.exit()` so outdoor fog, background, tone mapping, and exposure return to the saved values. Outdoor Captain Adventure stays warm chamfered low-poly.

## Princess Explorer

Copy `neon-fx.js` next to the ride that should glow (for example a night rink or a crystal cave). After that ride builds its scene:

```js
import { createNeonFx, createNeonTheme } from "./neon-fx.js";

const fx = createNeonFx({
  THREE,
  scene: rideScene,
  camera: rideCamera,
  renderer: hostRenderer,
  theme: createNeonTheme({ fogNear: 70, fogFar: 420 })
});
fx.enter();
floor.material = fx.glossyFloorMaterial({ color: 0x102038 });
fx.makeNeonEdges(railSpots, { color: fx.palette.magenta });

function frame(dt) {
  fx.update(dt, { x: hero.x, y: hero.y, z: hero.z, yaw: hero.yaw, speed, speed01: speed / top, time, quiet: reduceMotion });
  renderer.render(rideScene, rideCamera);
}

function leaveRide() {
  fx.exit();
  fx.dispose();
}
```

Keep PE outdoor palettes unchanged. Call `exit()` on every leave path, including a failed start.

## American Beginnings RPG

AB already has a kit trail/spray. Use `neon-fx` only for a declared neon set-piece (museum night, future lab). Pass the kit scene and camera:

```js
import { createNeonFx, createNeonTheme, makeNeonTrackTexture } from "./neon-fx.js";

const fx = createNeonFx({ THREE, scene, camera, renderer, theme: createNeonTheme() });
fx.enter();
track.material = fx.glossyFloorMaterial({ map: makeNeonTrackTexture(THREE), vertexColors: true });
fx.burst(coin.x, coin.y, coin.z, "coin");
fx.exit();
fx.dispose();
```

Do not change AB coin values, saves, or the locked `v54.js` ride. Dispose only what `neon-fx` owns.

## Budget notes

- One trail mesh, one spark InstancedMesh, one streak InstancedMesh, optional one edge InstancedMesh.
- Fake bloom is additive halo cards + emissive. No EffectComposer. CA toboggan bloom cost is +1 draw (`v82-coin-glow`); edge halos reuse the existing edge InstancedMesh.
- A half-res fullscreen bloom would hide the live scene draw count, so this round stays on halo cards and keeps quiz signs / HUD crisp.
- No extra shadow-casting light.
- `dispose()` must run on exit; prove flat `renderer.info.memory` over 5 enter/exit cycles.
