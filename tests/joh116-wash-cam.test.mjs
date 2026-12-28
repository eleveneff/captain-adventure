import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = fs.readFileSync(path.join(ROOT, "monuments.js"), "utf8");

function extractHallCamShot() {
  const m = src.match(/function hallCamShot\(tx, ty, tz, easeK\) \{[\s\S]*?\n  \}/);
  assert.ok(m, "hallCamShot definition exists in monuments.js");
  return new Function("IZ", `return (${m[0]});`)(0);
}

function project(pos, look, p, fovDeg, w, h) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
  const f = norm(sub(look, pos));
  const r = norm(cross(f, [0, 1, 0]));
  const u = cross(r, f);
  const tv = Math.tan((fovDeg * Math.PI / 180) / 2);
  const th = tv * (w / h);
  const d = sub(p, pos);
  const z = dot(d, f);
  return { z, ndcX: dot(d, r) / (z * th), ndcY: dot(d, u) / (z * tv) };
}

function boxCorners(x0, x1, y0, y1, z0, z1) {
  const out = [];
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) out.push([x, y, z]);
  return out;
}

const hallCamShot = extractHallCamShot();
const rest = hallCamShot(0, 0, 9, 0);
const spawn = hallCamShot(0, 0, 9, 1);

assert.equal(rest.spawn, 0, "rest shot has spawn=0");
assert.equal(rest.hall, 1, "rest shot has hall=1");
assert.equal(spawn.spawn, 1, "spawn shot has spawn=1");
assert.equal(spawn.hall, 1, "spawn shot has hall=1");
assert.equal(rest.lz, -5.4, "preserves lz = IZ - 5.4 for JOH-102 compatibility");

// Lower and closer than dcbcd7b (restY=5.15, restZ=tz+11.2=20.2, ly=1.28)
assert.ok(rest.y < 5.15, `rest.y (${rest.y}) is lower than 5.15`);
assert.ok(rest.z < 20.2, `rest.z (${rest.z}) is closer than 20.2`);
assert.ok(spawn.y < 6.0, `spawn.y (${spawn.y}) clears coffer beams at y=5.95`);
assert.ok(spawn.z < 24.2, `spawn.z (${spawn.z}) stays inside south wall clamp (24.2)`);
assert.ok(rest.z <= 24.2, `rest.z (${rest.z}) stays inside south wall clamp (24.2)`);

// Check clamp behavior near south wall
const clamped = hallCamShot(0, 0, 22, 0);
assert.equal(clamped.z, 24.2, "restZ clamps at IZ + 24.2 near south wall");

// Verify mon-map and map-table framing gains on iPad (1194x834) and desktop (1440x900)
const fov = 55;
const mapBox = boxCorners(-3.9, 3.9, 0.96, 0.96, -18.25, -13.75);
const tblBox = boxCorners(-4.42, 4.42, 0, 0.975, -18.72, -13.28);
const capBox = boxCorners(-0.45, 0.45, 0, 1.9, 8.6, 9.4);

for (const [label, w, h] of [["1194x834", 1194, 834], ["1440x900", 1440, 900]]) {
  const before = mapBox.map((p) => project([0, 5.15, 20.2], [0, 1.28, -5.4], p, fov, w, h));
  const after = mapBox.map((p) => project([rest.x, rest.y, rest.z], [rest.lx, rest.ly, rest.lz], p, fov, w, h));
  const beforeW = Math.max(...before.map((p) => p.ndcX)) - Math.min(...before.map((p) => p.ndcX));
  const afterW = Math.max(...after.map((p) => p.ndcX)) - Math.min(...after.map((p) => p.ndcX));
  assert.ok(afterW > beforeW * 1.08, `${label} mon-map width grows by >8%`);

  const beforeTbl = tblBox.map((p) => project([0, 5.15, 20.2], [0, 1.28, -5.4], p, fov, w, h));
  const afterTbl = tblBox.map((p) => project([rest.x, rest.y, rest.z], [rest.lx, rest.ly, rest.lz], p, fov, w, h));
  const bArea = (Math.max(...beforeTbl.map((p) => p.ndcX)) - Math.min(...beforeTbl.map((p) => p.ndcX))) *
    (Math.max(...beforeTbl.map((p) => p.ndcY)) - Math.min(...beforeTbl.map((p) => p.ndcY)));
  const aArea = (Math.max(...afterTbl.map((p) => p.ndcX)) - Math.min(...afterTbl.map((p) => p.ndcX))) *
    (Math.max(...afterTbl.map((p) => p.ndcY)) - Math.min(...afterTbl.map((p) => p.ndcY)));
  assert.ok(aArea > bArea * 1.12, `${label} map-table screen area grows by >12%`);

  const cap = capBox.map((p) => project([rest.x, rest.y, rest.z], [rest.lx, rest.ly, rest.lz], p, fov, w, h));
  const capTopPct = (0.5 - Math.max(...cap.map((p) => p.ndcY)) * 0.5) * 100;
  const capBotPct = (0.5 - Math.min(...cap.map((p) => p.ndcY)) * 0.5) * 100;
  assert.ok(capTopPct > 55 && capBotPct < 92, `${label} captain stays clearly framed (${capTopPct.toFixed(1)}–${capBotPct.toFixed(1)}%)`);
  assert.ok(cap.every((p) => p.z > 0), `${label} captain is strictly in front of camera`);
}

// Guardrails: no WebGPU, no empty catch
assert.doesNotMatch(src, /navigator\.gpu|requestAdapter|WebGPURenderer/, "no WebGPU APIs in monuments.js");
assert.doesNotMatch(src, /catch\s*\([^)]*\)\s*\{\s*\}/, "no empty catch blocks in monuments.js");

console.log("PASS JOH-116 Washington hall camera framing & clearance checks");
