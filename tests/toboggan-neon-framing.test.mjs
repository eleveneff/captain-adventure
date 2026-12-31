/**
 * Node framing math for the neon toboggan chase camera.
 * Projects sled, trail, coins, and quiz-gate samples at iPad and desktop.
 * Fails if the sled is cropped or a near occluder sits under the camera.
 */
import assert from "node:assert/strict";

const LEN = 1150;
const LANE = 4.2;
const TRAIL_HALF = 7.6;

function centerX(z) {
  return Math.sin(z * 0.0055) * 20 + Math.sin(z * 0.0135) * 8;
}
function trackY(z) {
  const u = Math.max(0, Math.min(1.08, z / LEN));
  const baseDrop = 148 * (1 - u);
  const launchBowl = Math.max(0, 1 - Math.abs(z - 8) / 80);
  const finishBowl = z > LEN - 95 ? Math.min(1, (z - (LEN - 95)) / 115) : 0;
  const undulFade = z < 35 ? 0 : 1;
  const hills = (Math.sin(z * 0.0145) * 3.6 + Math.cos(z * 0.031) * 1.45) * undulFade * (z > LEN - 130 ? 0.2 : 1);
  return baseDrop + hills + launchBowl * 2.2 - finishBowl * 1.0;
}
function trailYaw(z) {
  return Math.atan2(centerX(z + 5) - centerX(z), 5);
}

function chaseCam(z, lat) {
  const x = centerX(z) + lat * LANE;
  const y = trackY(z);
  const yaw = trailYaw(z);
  const behind = 8.4;
  const height = 4.15;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  return {
    pos: [x - fx * behind, y + height, z - fz * behind],
    look: [centerX(z + 13) + lat * LANE * 0.55, trackY(z + 13) + 1.55, z + 13],
    fov: 65,
    sled: [x, y + 0.16, z]
  };
}

function project(cam, aspect, fov, p) {
  const eye = cam.pos;
  const look = cam.look;
  const fwd = [look[0] - eye[0], look[1] - eye[1], look[2] - eye[2]];
  const fl = Math.hypot(fwd[0], fwd[1], fwd[2]) || 1;
  fwd[0] /= fl; fwd[1] /= fl; fwd[2] /= fl;
  let rx = fwd[2];
  let ry = 0;
  let rz = -fwd[0];
  const rl = Math.hypot(rx, ry, rz) || 1;
  rx /= rl; rz /= rl;
  const ux = ry * fwd[2] - rz * fwd[1];
  const uy = rz * fwd[0] - rx * fwd[2];
  const uz = rx * fwd[1] - ry * fwd[0];
  const dx = p[0] - eye[0];
  const dy = p[1] - eye[1];
  const dz = p[2] - eye[2];
  const cz = dx * fwd[0] + dy * fwd[1] + dz * fwd[2];
  const cx = dx * rx + dy * ry + dz * rz;
  const cy = dx * ux + dy * uy + dz * uz;
  const f = 1 / Math.tan((fov * Math.PI) / 360);
  const ndcX = (cx * f) / (cz * aspect);
  const ndcY = (cy * f) / cz;
  return { ndcX, ndcY, cz };
}

const views = [
  { w: 1194, h: 834, name: "ipad" },
  { w: 1440, h: 900, name: "desktop" }
];
const samplesZ = [12, 80, 250, 478, 620, 960, 1100];
const edges = [0.25, 0.5, 0.75];

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log("PASS " + name);
}

check("sled stays in frame at iPad and desktop chase samples", () => {
  for (const v of views) {
    const aspect = v.w / v.h;
    for (const z of samplesZ) {
      for (const lat of [-1, 0, 1]) {
        const cam = chaseCam(z, lat);
        const p = project(cam, aspect, cam.fov, cam.sled);
        assert.ok(p.cz > 0.6, v.name + " sled behind camera at z=" + z);
        assert.ok(Math.abs(p.ndcX) < 0.92, v.name + " sled cropped X at z=" + z + " lat=" + lat + " ndc=" + p.ndcX);
        assert.ok(p.ndcY > -0.92 && p.ndcY < 0.85, v.name + " sled cropped Y at z=" + z + " ndc=" + p.ndcY);
      }
    }
  }
});

check("track edges and gate samples stay ahead of the near plane", () => {
  for (const v of views) {
    const aspect = v.w / v.h;
    for (const z of samplesZ) {
      const cam = chaseCam(z, 0);
      for (const t of edges) {
        const zz = z + 8 + t * 18;
        for (const side of [-TRAIL_HALF, 0, TRAIL_HALF]) {
          const p = project(cam, aspect, cam.fov, [centerX(zz) + side, trackY(zz), zz]);
          assert.ok(p.cz > 0.1, v.name + " track sample behind near plane z=" + zz);
        }
      }
      // Camera sits above the track; underside of a roof/stand is not this ride's camera.
      assert.ok(cam.pos[1] > trackY(z) + 2.2, "camera dropped into the chute at z=" + z);
    }
  }
});

check("cyan trail origin sits behind the sled and in front of the camera", () => {
  const cam = chaseCam(80, 0);
  const yaw = trailYaw(80);
  const trail = [cam.sled[0] - Math.sin(yaw) * 1.15, cam.sled[1], cam.sled[2] - Math.cos(yaw) * 1.15];
  for (const v of views) {
    const p = project(cam, v.w / v.h, cam.fov, trail);
    assert.ok(p.cz > 0.4, v.name + " trail origin clipped");
    assert.ok(Math.abs(p.ndcX) < 0.95, v.name + " trail origin off-screen");
  }
});

console.log("toboggan-neon-framing.test.mjs: ALL " + passed + "/" + passed + " CHECKS PASSED");
