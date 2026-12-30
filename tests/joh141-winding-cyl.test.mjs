/**
 * JOH-141 Check 6: Partial-cylinder radius & per-triangle winding check.
 * Generalizes stadium assertions (r >= rInner - 0.1) and checks custom FrontSide
 * meshes (indexed & non-indexed) for ((b - a) x (c - a)) . n > 0 while keeping
 * DoubleSide exemptions. Zero browser launches.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import * as THREE from "../vendor/three/three.module.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const teamSrc = fs.readFileSync(path.join(ROOT, "arcade/teamColors.js"), "utf8");
const ballparkSrc = fs.readFileSync(path.join(ROOT, "ballpark3d.js"), "utf8");
const stadiumSrc = fs.readFileSync(path.join(ROOT, "sports-stadium.js"), "utf8");

function makeSandbox() {
  const ctx = {
    console: { info() {}, warn() {} },
    Math, isFinite, Number, String, Array, Date, Object, Float32Array,
    performance: { now: () => 16 },
    location: { search: "?stadium=1" },
    devicePixelRatio: 1
  };
  ctx.globalThis = ctx;
  ctx.window = ctx;
  vm.runInNewContext(teamSrc, ctx, { filename: "arcade/teamColors.js" });
  vm.runInNewContext(ballparkSrc, ctx, { filename: "ballpark3d.js" });
  vm.runInNewContext(stadiumSrc, ctx, { filename: "sports-stadium.js" });
  return ctx;
}

export function checkAnnularRadius(geo, rInner, name = "mesh") {
  const pos = geo.attributes.position.array;
  const minR = rInner - 0.1;
  const bad = [];
  for (let i = 0; i < pos.length / 3; i++) {
    const r = Math.hypot(pos[i * 3], pos[i * 3 + 2]);
    if (r < minR) bad.push(`${name} v${i} r=${r.toFixed(3)} < ${minR.toFixed(3)}`);
  }
  return { ok: bad.length === 0, bad };
}

export function checkTriangleWinding(geo, opts = {}) {
  const name = opts.name || "mesh";
  if (opts.side === THREE.DoubleSide || opts.side === 2) return { ok: true, exempt: true, bad: [] };
  const pos = geo.attributes.position.array;
  const nrm = geo.attributes.normal.array;
  const idx = geo.index ? geo.index.array : null;
  const triCount = idx ? Math.floor(idx.length / 3) : Math.floor(pos.length / 9);
  const bad = [];
  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx[t * 3] : t * 3;
    const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
    const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
    const e1x = pos[i1 * 3] - pos[i0 * 3], e1y = pos[i1 * 3 + 1] - pos[i0 * 3 + 1], e1z = pos[i1 * 3 + 2] - pos[i0 * 3 + 2];
    const e2x = pos[i2 * 3] - pos[i0 * 3], e2y = pos[i2 * 3 + 1] - pos[i0 * 3 + 1], e2z = pos[i2 * 3 + 2] - pos[i0 * 3 + 2];
    const fnx = e1y * e2z - e1z * e2y;
    const fny = e1z * e2x - e1x * e2z;
    const fnz = e1x * e2y - e1y * e2x;
    const dot = fnx * nrm[i0 * 3] + fny * nrm[i0 * 3 + 1] + fnz * nrm[i0 * 3 + 2];
    if (!(dot > 0)) bad.push(`${name} tri ${t} dot=${dot.toFixed(4)}`);
  }
  return { ok: bad.length === 0, exempt: false, bad };
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log("PASS " + name);
}

test("stadium annular-arc stand meshes pass r >= rInner - 0.1 and per-triangle winding", () => {
  const sb = makeSandbox();
  const specs = [
    { id: "home-bowl", r0: 42, step: 2.2, rows: 5, ang0: Math.PI - 0.72, ang1: Math.PI + 0.72, segs: 16 },
    { id: "outfield-terrace-left", r0: 338, step: 3.6, rows: 8, ang0: -0.74, ang1: -0.26, segs: 10 },
    { id: "outfield-terrace-right", r0: 338, step: 3.6, rows: 8, ang0: 0.26, ang1: 0.74, segs: 10 }
  ];
  let meshes = 0;
  for (const sp of specs) {
    for (let r = 0; r < sp.rows; r++) {
      const rIn = sp.r0 + r * sp.step;
      const geo = sb.CASportsStadium.buildAnnularArcGeometry(THREE, rIn, rIn + sp.step, 0, 1, sp.ang0, sp.ang1, sp.segs);
      const rad = checkAnnularRadius(geo, rIn, `${sp.id}-row-${r}`);
      assert.equal(rad.ok, true, rad.bad.join("; "));
      const win = checkTriangleWinding(geo, { name: `${sp.id}-row-${r}`, side: THREE.FrontSide });
      assert.equal(win.ok, true, win.bad.join("; "));
      meshes++;
    }
  }
  assert.equal(meshes, 21);
});

test("non-indexed FrontSide quad passes and DoubleSide reversed quad stays exempt", () => {
  const gGood = new THREE.BufferGeometry();
  gGood.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0], 3));
  gGood.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  assert.equal(checkTriangleWinding(gGood, { name: "non-indexed-good", side: THREE.FrontSide }).ok, true);

  const gRev = new THREE.BufferGeometry();
  gRev.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 0, 1, 0, 0], 3));
  gRev.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  assert.equal(checkTriangleWinding(gRev, { name: "doubleside-exempt", side: THREE.DoubleSide }).exempt, true);
});

test("mutation proofs: capped partial cylinder fails radius and 1 reversed vertical tri fails winding", () => {
  // Mutation 1: capped partial cylinder has center vertices at r = 0
  const cap = new THREE.CylinderGeometry(44, 44, 1, 8, 1, false, 0, Math.PI);
  const rad = checkAnnularRadius(cap, 42, "capped-cylinder");
  assert.equal(rad.ok, false, "capped partial cylinder must fail r >= rInner - 0.1");

  // Mutation 2: 1 reversed vertical triangle fails FrontSide winding
  const gBad = new THREE.BufferGeometry();
  gBad.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 0, 1, 0, 0], 3));
  gBad.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  const win = checkTriangleWinding(gBad, { name: "reversed-vert", side: THREE.FrontSide });
  assert.equal(win.ok, false, "reversed vertical triangle must fail FrontSide winding");
});

console.log(`tests/joh141-winding-cyl.test.mjs: ALL ${passed}/3 TESTS PASSED`);
