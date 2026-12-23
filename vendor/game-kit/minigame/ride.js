// game-kit minigame/ride.js 0.2.0. Moved from American Beginnings RPG world/minigames/ride.js (kit v1.1/1.2, ABRPG v4.0-v4.1).
// Generic "ride feel" pieces for sleds, canoes, boats and carts, cut down from the three-vehicle-ride-feel and three-water-and-sky
// lessons so they stay cheap on iPad. Needs three.js as the bare import 'three' (an import map in the page; no build step).
// The kit argument is any object with basic(opts) -> a tracked MeshBasicMaterial and puff(pos, colour, n, opts) -> pooled sprites
// (the ABRPG mini-game kit from lib.js makeKit(ctx) has both). Game-specific models (the ABRPG toboggan) stay in the game.
import * as THREE from 'three';
const lerp = (a, b, t) => a + (b - a) * t;

// damped spring for body roll / pitch: const r = makeSpring(); r.step(dt, target) -> value
export function makeSpring(k = 40, c = 10.5) { const s = { x: 0, v: 0, step(dt, target) { const total = Math.max(0, Math.min(dt, 0.15)); const n = Math.max(1, Math.ceil(total / 0.016 - 1e-6)); const h = total / n; for (let i = 0; i < n; i++) { s.v += ((target - s.x) * k - s.v * c) * h; s.x += s.v * h; } return s.x; } }; return s; }

// speed streaks: n thin boxes in a lane around the player that stream past (z decreases relative to the player). update(px, py, pz, k, t)
export function makeSpeedLines(kit, root, { n = 36, spread = 5, reach = 14 } = {}) {
  const geo = new THREE.BoxGeometry(0.025, 0.025, 1.4), mat = kit.basic({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false });
  const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.userData.noMerge = true; root.add(m);
  const seed = []; for (let i = 0; i < n; i++) { const a = (i * 0.618034) % 1; seed.push({ x: (a - 0.5) * 2 * spread, y: 0.25 + ((i * 7) % 11) / 11 * 2.2, ph: ((i * 0.381966) % 1) * reach }); }
  const o = new THREE.Object3D();
  return { mesh: m, update(px, py, pz, k, t) {
    const on = k > 0.6; mat.opacity = on ? Math.min(0.5, (k - 0.6) * 1.6) : 0; m.visible = on; if (!on) return;
    for (let i = 0; i < n; i++) { const s = seed[i]; const dz = ((s.ph - t * (6 + 10 * k)) % reach + reach) % reach;
      o.position.set(px + s.x, py + s.y, pz - 2 + dz); o.scale.set(1, 1, 0.6 + k); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }
    m.instanceMatrix.needsUpdate = true; } };
}

// snow / water spray off the back of a runner or hull: call every frame; it emits a small burst every gap seconds
export function makeSpray(kit, { color = '#ffffff', gap = 0.07, n = 2 } = {}) {
  let tt = 0; const v = new THREE.Vector3();
  return { step(dt, x, y, z, speed) { tt += dt; if (tt < gap || speed < 1) return; tt = 0; v.set(x, y, z); kit.puff(v, color, n, { spread: 0.35, up: 0.8, life: 0.5, size: 0.28, grav: 2.5 }); } };
}

// swell roll for boats, canoes and ship decks: two slow sines, about +-1.3 degrees at amp 0.022 rad. Add it to a turn roll and pass the
// sum to the camera roll. A pure function of time, so a frozen QC frame stays still.
export const swellRoll = (t, amp = 0.022, f = 0.7) => Math.sin(t * f) * amp + Math.sin(t * f * 1.83 + 1.3) * amp * 0.4;

// pooled water ripples (paddle strokes, wakes, splashes): ONE InstancedMesh of flat rings, additive, depthWrite off.
// spawn(x, y, z, size) reuses the oldest ring; step(dt, dz) grows each ring from 0.3 to its size over life seconds and fades it by
// darkening its instance colour (additive, so dark = invisible; never a per-ring material). dz drifts rings with a scrolling world.
export function makeRipples(kit, root, { n = 12, color = '#dff6ff', life = 1.3, opacity = 0.55 } = {}) {
  const geo = new THREE.RingGeometry(0.78, 1, 20); geo.rotateX(-Math.PI / 2);
  const mat = kit.basic({ color: '#ffffff', transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
  const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.renderOrder = 2; m.userData.noMerge = true; root.add(m);
  const o = new THREE.Object3D(), c0 = new THREE.Color(color), c = new THREE.Color(), pool = [];
  for (let i = 0; i < n; i++) { pool.push({ t: 1e9, x: 0, y: -100, z: 0, s: 1 }); o.position.set(0, -100, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.setRGB(0, 0, 0)); }
  let next = 0;
  return { mesh: m,
    spawn(x, y, z, size = 1.4) { const p = pool[next]; next = (next + 1) % n; p.t = 0; p.x = x; p.y = y; p.z = z; p.s = size; },
    step(dt, dz = 0) { for (let i = 0; i < n; i++) { const p = pool[i]; if (p.t > life) { if (p.y !== -100) { p.y = -100; o.position.set(0, -100, 0); o.scale.setScalar(1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } continue; }
        p.t += dt; p.z += dz; const k = Math.min(1, p.t / life); o.position.set(p.x, p.y, p.z); o.scale.setScalar(lerp(0.3, p.s, Math.sqrt(k))); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
        m.setColorAt(i, c.copy(c0).multiplyScalar((1 - k) * (1 - k))); }
      m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } };
}
