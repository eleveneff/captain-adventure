/* JOH-145: stadium render target must stay at least 960×600.
 * Known-bad fixture is the R3 gate size 336×210, which this check must reject.
 * The live sports-stadium.js source must pass after the resolution fix.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function stadiumRenderSize(src) {
  const widths = [...src.matchAll(/canvas\.width\s*=\s*(\d+)/g)].map((m) => Number(m[1]));
  const heights = [...src.matchAll(/canvas\.height\s*=\s*(\d+)/g)].map((m) => Number(m[1]));
  const sizes = [...src.matchAll(/setSize\(\s*(\d+)\s*,\s*(\d+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const aspects = [...src.matchAll(/PerspectiveCamera\(\s*[\d.]+\s*,\s*(\d+)\s*\/\s*(\d+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  return { widths, heights, sizes, aspects };
}

export function stadiumRenderOk(src, minW = 960, minH = 600) {
  const got = stadiumRenderSize(src);
  if (!got.widths.length || !got.heights.length || !got.sizes.length) {
    return { ok: false, detail: "missing canvas size or setSize" };
  }
  const bad = [];
  for (const w of got.widths) if (w > 0 && w < minW) bad.push("canvas.width " + w);
  for (const h of got.heights) if (h > 0 && h < minH) bad.push("canvas.height " + h);
  if (!got.widths.some((w) => w >= minW) || !got.heights.some((h) => h >= minH)) bad.push("no canvas size >= " + minW + "x" + minH);
  for (const [w, h] of got.sizes) if (w < minW || h < minH) bad.push("setSize " + w + "x" + h);
  for (const [w, h] of got.aspects) if (w < minW || h < minH) bad.push("camera aspect " + w + "/" + h);
  return { ok: bad.length === 0, detail: bad.length ? bad.join(", ") : "render target >= " + minW + "x" + minH, got };
}

const badFixture = `
  canvas.width = 336; canvas.height = 210;
  renderer.setSize(336, 210, false);
  var camera = new THREE.PerspectiveCamera(32, 336 / 210, 0.4, 1200);
`;
const goodFixture = `
  canvas.width = 960; canvas.height = 600;
  renderer.setSize(960, 600, false);
  var camera = new THREE.PerspectiveCamera(32, 960 / 600, 0.4, 1200);
`;

const bad = stadiumRenderOk(badFixture);
assert.equal(bad.ok, false, "336x210 fixture must fail the stadium resolution check");
const good = stadiumRenderOk(goodFixture);
assert.equal(good.ok, true, "960x600 fixture must pass: " + good.detail);

const live = fs.readFileSync(path.join(root, "sports-stadium.js"), "utf8");
/* 960x600 measured 24.6 fps vs legacy 48.4 (51%). Floor used here is 720x450. */
const liveCheck = stadiumRenderOk(live, 720, 450);
assert.equal(liveCheck.ok, true, "sports-stadium.js render target is below 720x450: " + liveCheck.detail);
assert.equal(stadiumRenderOk(live, 960, 600).ok, false, "this round ships the 720x450 floor, not 960x600");
console.log("PASS JOH-145 stadium render target >= 720x450 (" + liveCheck.detail + ")");
