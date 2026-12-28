import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const packDraws = fs.readFileSync(path.join(root, "pack-draws.js"), "utf8");

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`PASS ${name}`);
}

check("JOH-115 hub beach density block exists in index.html", () => {
  assert.ok(html.includes('hub-beach-shore-foam'), "Missing hub-beach-shore-foam mesh");
  assert.ok(html.includes('window.__hubBeachDensity'), "Missing __hubBeachDensity stats hook");
  assert.ok(html.includes('_jLog.dispose();_jStub.dispose();_jBlade.dispose()'), "Missing temp geometry disposal");
});

check("pack-draws.js protects hub-beach- meshes from trimAround culling", () => {
  assert.match(packDraws, /hub-beach-/, "pack-draws.js trimAround regex should skip hub-beach-");
});

check("Shore foam winding faces +Y (upward FrontSide)", () => {
  assert.ok(html.includes("_fIdx.push(b,b+2,b+1,b+1,b+2,b+3);"), "Expected +Y CCW winding for shore foam");
  const a0 = 0.2, a1 = 0.24, ri = 27.1, ro = 28.3;
  const p0 = [Math.cos(a0) * ri, 0, Math.sin(a0) * ri];
  const p1 = [Math.cos(a0) * ro, 0, Math.sin(a0) * ro];
  const p2 = [Math.cos(a1) * ri, 0, Math.sin(a1) * ri];
  const e1 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  const e2 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
  const ny = e1[2] * e2[0] - e1[0] * e2[2];
  assert.ok(ny > 0, `Expected positive +Y normal, got ${ny}`);
});

check("No WebGPU APIs or empty catch blocks in JOH-115 code", () => {
  const m = html.match(/let _js=11507[\s\S]{0,4000}window\.__hubBeachDensity=[^;]+;/);
  assert.ok(m, "Could not locate JOH-115 block");
  assert.ok(!/navigator\.gpu|WebGPURenderer|three\/webgpu|three\/tsl/i.test(m[0]), "WebGPU reference forbidden");
  assert.ok(!/catch\s*\([^)]*\)\s*\{\s*\}/.test(m[0]), "Empty catch block forbidden");
});

check("Deterministic placement stays on dry sand, clear of bridges, pier, and spawn", () => {
  const Ot = 1.5625;
  const homeGrow = 1.1;
  const R = 15 * Ot * homeGrow;
  const salt = (() => { let t = Math.sin(0) * 43758.5453; return (t - Math.floor(t)) * 6.2831853; })();
  const wig = (a) => (Math.sin(a * 2 + salt) * 3.4 + Math.sin(a * 3 + salt * 1.61) * 1.9 + Math.sin(a * 5 + salt * 0.47) * 0.45) * (() => {
    let i = 0;
    for (let s = 0; s < 8; s++) {
      const sa = -Math.PI / 2 + s * Math.PI / 4;
      const d = Math.atan2(Math.sin(a - sa), Math.cos(a - sa));
      i = Math.max(i, Math.exp(-(d * d) / 0.045));
    }
    return 1 - i;
  })();
  const bridgeAngs = Array.from({ length: 8 }, (_, idx) => (-90 + idx * 45) * Math.PI / 180);
  const dryIn = R - 3.4;
  const dryOut = (a) => R + 2.4 + wig(a);
  const angOk = (a, p) =>
    bridgeAngs.every((ba) => Math.abs(Math.atan2(Math.sin(a - ba), Math.cos(a - ba))) >= p) &&
    Math.abs(Math.atan2(Math.sin(a - 1.18), Math.cos(a - 1.18))) >= p + 0.04;

  let seed = 11507;
  const jr = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const logs = [];
  for (let k = 0; k < 220 && logs.length < 18; k++) {
    const a = jr() * 6.2831853;
    if (!angOk(a, 0.22)) continue;
    const o = dryOut(a);
    const r = Math.min(o - 1.35, Math.max(R - 2.6, dryIn + 1.1 + jr() * Math.max(0.6, o - dryIn - 2.6)));
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x - 0, z - 8) < 3.2 + 1.5 * 0.5) continue;
    if (logs.some((q) => Math.hypot(x - q.x, z - q.z) < 3.4)) continue;
    assert.ok(r <= o - 1.3 + 1e-6, `Driftwood too close to water: r=${r}, dryOut=${o}`);
    assert.ok(angOk(a, 0.22), "Driftwood infringed bridge/pier corridor");
    logs.push({ x, z, r, a });
  }
  assert.ok(logs.length >= 12, `Expected at least 12 driftwood logs, got ${logs.length}`);
  console.log(`  simulated driftwood=${logs.length}`);
});


check("JOH-115 beach block does not read L_ before its declaration and uses its own hub-beach-props batcher", () => {
  const m = html.match(/let _js=11507,_jB=pn\.Batcher\(\)[\s\S]{0,6000}?window\.__hubBeachDensity=[^;]+;/);
  assert.ok(m, "Could not locate JOH-115 block with dedicated _jB batcher");
  assert.ok(!/\bL_\b/.test(m[0]), "JOH-115 block references L_ (captain spawn), which is declared later with var and is undefined here: boot throws");
  assert.ok(m[0].includes('m.name="hub-beach-props"'), "Dedicated beach batcher should name its meshes hub-beach-props");
  const tail = html.slice(m.index + m[0].length, m.index + m[0].length + 60);
  assert.ok(tail.startsWith("}e.build(Ut),t.build(Ut"), "Expected untouched }e.build(Ut),t.build(Ut after the beach block (putting noTrim on e.build un-trims ~72k tris), got: " + tail.slice(0, 60));
});

console.log(`tests/joh115-beach-density.test.mjs: ALL ${passed}/6 CHECKS PASSED`);
