/**
 * Dedicated Node checks for the toboggan alpine-coaster redesign.
 * Does not launch a browser. Steering contracts stay in driving-steering.test.mjs.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = fs.readFileSync(path.join(root, "v82-toboggan.js"), "utf8");

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log("PASS " + name);
}

check("syntax-level contracts stay intact", () => {
  assert.match(src, /function step\(dt\)/);
  assert.match(src, /function onKey\(e\)/);
  assert.match(src, /lat \+= steer \* dt \* 1\.8;/);
  assert.match(src, /expDrag\(lat,\s*-Math\.log\(0\.28\),\s*dt\)|lat \*= Math\.pow\(0\.28, dt\);/);
  assert.equal(src.split("/KeyW|KeyZ|KeyA|KeyS|Arrow|Space|Shift/").length - 1, 2);
  assert.doesNotMatch(src, /KeyD/);
  assert.match(src, /Math\.max\(0\.001,\s*Math\.min\(0\.05,\s*\(now - last\) \/ 1000\)\)/);
});

check("payouts stay 20 / 10 / 0", () => {
  assert.match(src, /gain = entryPractice \? 10 : 20/);
  assert.match(src, /b\.sledPaid = 1/);
  assert.doesNotMatch(src, /gain = 30/);
});

check("alpine dressing and readable hazards exist", () => {
  assert.match(src, /v82-lodge-arches/);
  assert.match(src, /v82-pennants/);
  assert.match(src, /v82-guardrails/);
  assert.match(src, /v82-sled-bumpers/);
  assert.match(src, /v82-speed-gates/);
  assert.match(src, /v82-ice-ramps/);
  assert.match(src, /v82-hazard-warn/);
  assert.match(src, /InstancedMesh/);
});

check("camera, dt physics, mute, reduce-motion, and lifecycle guards", () => {
  assert.match(src, /fov0: 65/);
  assert.match(src, /fovKick: quiet \? 0 : 10/);
  assert.match(src, /Math\.exp\(-0\.18 \* dt\)/);
  assert.match(src, /CASfx\.muted/);
  assert.match(src, /CAReduceMotion/);
  assert.match(src, /pagehide/);
  assert.match(src, /pageshow/);
  assert.match(src, /visibilitychange/);
  assert.match(src, /function dispose\(/);
});

check("touch pad and desktop hint copy", () => {
  assert.match(src, /v82-touch/);
  assert.match(src, /W gas · A left · S right · Space boost/);
  assert.match(src, /#v82-left\{left:24px\}/);
  assert.match(src, /width:64px;height:64px/);
  assert.match(src, /performance\.now\(\) < hintUntil\) hud\(controlsHint\(\)\)/);
  assert.doesNotMatch(src, /if \(!card\) hud\(pending && performance\.now\(\) < slowUntil \? pending\.fact : ""\)/);
});

check("no WebGPU APIs", () => {
  assert.doesNotMatch(src, /WebGPU|GPUDevice|navigator\.gpu/);
});

console.log("toboggan-redesign.test.mjs: ALL " + passed + "/" + passed + " CHECKS PASSED");
