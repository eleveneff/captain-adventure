// game-kit minigame/feel.js 0.2.0. Moved from American Beginnings RPG world/minigames/feel.js (kit v1.2, ABRPG v4.1.0).
// No dependencies (not even three.js). Shared arcade feel for the 3D mini-games (ABRPG v3.6). Numbers follow the shared
// arcade-sports-and-racing-mini-game-builder skill: input buffer 80–150 ms,
// coyote 100–200 ms, hit-stop 2–6 frames, short shake 50–150 ms, chase camera,
// and bounded rubber-banding. Feel only — no third-party art, audio or names.
export const BUFFER_S = 0.12;
export const COYOTE_S = 0.15;
export const HITSTOP_S = 3 / 60;
export const SHAKE_S = 0.09;

export function makeFeel() {
  return {
    pressAt: -1e9,
    coyoteUntil: -1e9,
    hitStop: 0,
    shakeT: 0,
    shakeAmp: 0,
    press() { this.pressAt = performance.now() / 1000; },
    age() { return performance.now() / 1000 - this.pressAt; },
    pressedWithin(s = BUFFER_S) { return this.age() <= s; },
    consume(s = BUFFER_S) { const ok = this.pressedWithin(s); if (ok) this.pressAt = -1e9; return ok; },
    markOk(s = COYOTE_S) { this.coyoteUntil = performance.now() / 1000 + s; },
    inCoyote() { return performance.now() / 1000 < this.coyoteUntil; },
    startHitStop(s = HITSTOP_S) { this.hitStop = Math.max(this.hitStop, s); },
    startShake(s = SHAKE_S, amp = 0.07) { this.shakeT = s; this.shakeAmp = amp; },
    // returns the dt a game should use this frame (0 while frozen)
    tick(dt) {
      if (this.hitStop > 0) { this.hitStop = Math.max(0, this.hitStop - dt); return 0; }
      if (this.shakeT > 0) this.shakeT = Math.max(0, this.shakeT - dt);
      return dt;
    },
    offset() {
      if (this.shakeT <= 0) return null;
      const a = this.shakeAmp * (this.shakeT / SHAKE_S);
      return { x: (Math.random() - 0.5) * 2 * a, y: (Math.random() - 0.5) * 1.2 * a, z: (Math.random() - 0.5) * 2 * a };
    }
  };
}

// Chase camera for the travel games. Local space: player near z=0, world scrolls toward -z,
// camera sits behind (negative z) and looks ahead along +z. Damping is applied in index.js.
// Kit v1.1 (ABRPG v4.0): chasePose returns the pose without touching the camera, so a game that owns its camera can add its own
// roll or sway (Captain Adventure's Missouri canoe does). chaseCam applies it, and passes `roll` (radians, damped in index.js).
// Kit v1.2 (ABRPG v4.1): `minY` is a floor for the camera height (boats and canoes: water level + a margin, so the lens never dips under).
export function chasePose({ x = 0, y = 0, speed = 0, top = 10, behind = 7.2, height = 3.3, look = 10, lookY = 1.15, fov0 = 58, fovKick = 10, minY = -1e9 } = {}) {
  const k = Math.max(0, Math.min(1, speed / Math.max(0.01, top)));
  return { k, x: x * 0.15, y: Math.max(minY, y + height), z: -behind, lx: x * 0.35, ly: y + lookY, lz: look, fov: fov0 + fovKick * k * k };
}
// camera-roll target for a turn: steer in -1..1 (right positive) and speed 0..1 -> a small lean into the corner (max ~4 degrees)
export const turnRoll = (steer, k = 1, max = 0.07) => -Math.max(-1, Math.min(1, steer)) * Math.max(0, Math.min(1, k)) * max;
export function chaseCam(ctx, o = {}) {
  const p = chasePose(o);
  ctx.cam(p.x, p.y, p.z, p.lx, p.ly, p.lz);
  if (ctx.setFov) ctx.setFov(p.fov);
  if (o.roll != null && ctx.roll) ctx.roll(o.roll);
  return p.k;
}

// Bounded rubber-band: dead zone around the player, then a capped skill/speed nudge.
// offset > 0 means the rival is behind (should speed up a little). Never more than `cap`.
// Disabled at the start (t < start) and at low speed.
export function rubber(offset, t, speed, { dead = 8, maxGap = 20, cap = 0.28, start = 2.5, minSpeed = 2 } = {}) {
  if (t < start || speed < minSpeed) return 0;
  const a = Math.abs(offset);
  if (a < dead) return 0;
  const sign = offset > 0 ? 1 : -1;
  const k = Math.min(1, (a - dead) / Math.max(0.01, maxGap - dead));
  return sign * cap * k;
}
