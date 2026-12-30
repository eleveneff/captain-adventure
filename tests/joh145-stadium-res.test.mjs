/* JOH-145: stadium internal size stays >= 720x450, and the live path must not
 * blit an offscreen stadium buffer onto the 960x600 HUD canvas.
 * Known-bad fixtures: R3 336x210, and R2's 720x450 offscreen drawImage upscale.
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
  const pixelRatios = [...src.matchAll(/setPixelRatio\(\s*(\d+(?:\.\d+)?)\s*\)/g)].map((m) => Number(m[1]));
  return { widths, heights, sizes, aspects, pixelRatios };
}

export function stadiumBlitPath(src) {
  const hits = [];
  if (/drawImage\s*\(/.test(src)) hits.push("drawImage");
  if (/drawImage\s*\([^)]*960\s*,\s*600/.test(src)) hits.push("drawImage-upscale-960x600");
  if (/0\s*,\s*0\s*,\s*960\s*,\s*600/.test(src) && /drawImage/.test(src)) hits.push("blit-to-960x600");
  return hits;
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

export function stadiumDirectOk(src) {
  const size = stadiumRenderOk(src, 720, 450);
  const blit = stadiumBlitPath(src);
  const bad = [];
  if (!size.ok) bad.push(size.detail);
  if (blit.length) bad.push("offscreen blit path: " + blit.join(", "));
  if (!/setSize\(\s*720\s*,\s*450\s*,\s*false\s*\)/.test(src)) bad.push("missing setSize(720, 450, false)");
  if (!/setPixelRatio\(\s*1\s*\)/.test(src)) bad.push("missing setPixelRatio(1)");
  if (!/clearRect\(\s*0\s*,\s*0\s*,\s*960\s*,\s*600\s*\)/.test(src)) bad.push("missing HUD clearRect overlay");
  return { ok: bad.length === 0, detail: bad.length ? bad.join("; ") : "direct 720x450 visible canvas, no blit", size, blit };
}

const badFixture = `
  canvas.width = 336; canvas.height = 210;
  renderer.setSize(336, 210, false);
  var camera = new THREE.PerspectiveCamera(32, 336 / 210, 0.4, 1200);
`;
const r2BlitFixture = `
  canvas.width = 720; canvas.height = 450;
  renderer.setPixelRatio(1);
  renderer.setSize(720, 450, false);
  var camera = new THREE.PerspectiveCamera(32, 720 / 450, 0.4, 1200);
  if (ctx) ctx.drawImage(_state.canvas, 0, 0, _state.canvas.width, _state.canvas.height, 0, 0, 960, 600);
`;
const goodFixture = `
  canvas.width = 720; canvas.height = 450;
  renderer.setPixelRatio(1);
  renderer.setSize(720, 450, false);
  var camera = new THREE.PerspectiveCamera(32, 720 / 450, 0.4, 1200);
  if (ctx && typeof ctx.clearRect === "function") ctx.clearRect(0, 0, 960, 600);
`;

assert.equal(stadiumRenderOk(badFixture, 720, 450).ok, false, "336x210 fixture must fail the stadium resolution check");
assert.equal(stadiumDirectOk(r2BlitFixture).ok, false, "R2 offscreen drawImage blit must fail the direct-canvas check");
assert.equal(stadiumDirectOk(goodFixture).ok, true, "direct 720x450 fixture must pass: " + stadiumDirectOk(goodFixture).detail);

const live = fs.readFileSync(path.join(root, "sports-stadium.js"), "utf8");
const liveCheck = stadiumDirectOk(live);
assert.equal(liveCheck.ok, true, "sports-stadium.js is not a direct 720x450 visible canvas: " + liveCheck.detail);
assert.equal(stadiumRenderOk(live, 960, 600).ok, false, "this round ships the 720x450 floor, not 960x600");
console.log("PASS JOH-145 stadium direct 720x450 canvas, no offscreen blit (" + liveCheck.detail + ")");
