import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

check("JOH-100 replay payout is 0 and first-clear 20/10 stay unchanged", () => {
  const files = ["monuments.js", "liberty-interior.js", "arch-interior.js", "room-runtime.js", "outlying.js"];
  for (const file of files) {
    const src = read(file);
    assert.ok(/gain = 0/.test(src) || /:\s*0;/.test(src), `${file} sets replay gain to 0`);
    assert.doesNotMatch(src, /Math\.floor\(\s*(PAY_PERFECT|PAY_RETRY|SET_PERFECT|SET_RETRY)\s*\/\s*2\s*\)/, `${file} no longer halves replay pay`);
    assert.match(src, /Replay pays 0 coins/, `${file} tells the player replay pays 0`);
  }
  assert.match(read("monument-data.js"), /PAY_PERFECT = 20/);
  assert.match(read("monument-data.js"), /PAY_RETRY = 10/);
  assert.match(read("liberty-interior.js"), /const PAY_PERFECT = 20/);
  assert.match(read("liberty-interior.js"), /const PAY_RETRY = 10/);
  assert.match(read("arch-interior.js"), /const PAY_PERFECT = 20/);
  assert.match(read("arch-interior.js"), /const PAY_RETRY = 10/);
  assert.match(read("landmarks-v2.js"), /const PAY_PERFECT = 20/);
  assert.match(read("landmarks-v2.js"), /const PAY_RETRY = 10/);
  assert.match(read("outlying.js"), /const SET_PERFECT = 20/);
  assert.match(read("outlying.js"), /const SET_RETRY = 10/);
  assert.match(read("monuments.js"), /gain = perfect \? PAY_PERFECT : PAY_RETRY/);
  assert.match(read("liberty-interior.js"), /gain = perfect \? PAY_PERFECT : PAY_RETRY/);
  assert.match(read("arch-interior.js"), /gain = perfect \? PAY_PERFECT : PAY_RETRY/);
  assert.match(read("room-runtime.js"), /gain = perfect \? PAY_PERFECT : PAY_RETRY/);
});

check("JOH-101 ride.js hash matches HASHES and shared-assets", () => {
  const ride = fs.readFileSync(path.join(ROOT, "vendor/game-kit/minigame/ride.js"));
  const full = crypto.createHash("sha256").update(ride).digest("hex");
  assert.equal(full, "9824871ee700bbf78c6ed73ba030091cb4f1bc003d2cfd1046bc16400ebf3174");
  const hashes = read("vendor/game-kit/HASHES");
  assert.match(hashes, new RegExp(full + "\\s+minigame/ride\\.js"));
  const base = JSON.parse(read("tests/baselines/shared-assets.json"));
  assert.equal(base["vendor/game-kit/minigame/ride.js"].sha, full.slice(0, 16));
  const hashesSha = crypto.createHash("sha256").update(fs.readFileSync(path.join(ROOT, "vendor/game-kit/HASHES"))).digest("hex").slice(0, 16);
  assert.equal(base["vendor/game-kit/HASHES"].sha, hashesSha);
  const pre = read("scripts/precheck.mjs");
  assert.match(pre, /function hashesCheck/);
  assert.match(pre, /vendor\/game-kit\/HASHES/);
});

check("JOH-102 Washington hall camera looks toward mon-map and Liberty frames lib-torch", () => {
  const mon = read("monuments.js");
  assert.match(mon, /function hallCamShot/);
  assert.match(mon, /lz: IZ - 5\.4/);
  assert.match(mon, /hall: 1/);
  assert.doesNotMatch(mon, /z: tz - 10 - k \* 1\.20/);
  const lib = read("liberty-interior.js");
  assert.match(lib, /look toward the museum torch/);
  assert.match(lib, /lz: LZ \+ 6\.15/);
  const comfort = read("comfort.js");
  assert.match(comfort, /window\.__archHold/);
  assert.match(comfort, /liberty-open/);
  const html = read("index.html");
  assert.match(html, /CAWorldCovered&&CAWorldCovered\(\)/);
});

check("JOH-103 Rally keeps aimRally look-ahead, applies shake, freezes countdown, wires track helpers", () => {
  const v51 = read("v51.js");
  assert.match(v51, /const aimed = !!\(window\.CAV82 && window\.CAV82\.aimRally && window\.CAV82\.aimRally\(cam, race\)\)/);
  assert.doesNotMatch(v51, /cam\.position\.set\(p\.x - hx \* 8\.6, Math\.max\(cam\.position\.y \+ 1\.25, p\.y \+ 4\.35\), p\.z - hz \* 8\.6\);\s*\n\s*\}\s*\n\s*cam\.lookAt\(p\.x \+ hx \* 6\.5/);
  assert.match(v51, /if \(!reduceShake && race\.shake\)/);
  assert.match(v51, /const countingDown = \(race\.elapsed \|\| 0\) < 2\.0/);
  assert.match(v51, /if \(countingDown\)/);
  assert.match(v51, /triggerDriftExitFeedback/);
  assert.match(v51, /computeSkillRubberBand/);
  assert.match(v51, /driftBoostBurst: race\.driftBoostBurst/);
});

check("JOH-104 Rally hides walk stick and E/boost; iPad targets are at least 48px", () => {
  const html = read("index.html");
  const v51 = read("v51.js");
  assert.match(html, /body\.v51-racing #joy/);
  assert.match(html, /body\.v51-racing #act/);
  assert.match(html, /body\.v51-racing #boost/);
  assert.match(html, /body\.v51-racing #hint/);
  assert.match(v51, /body\.v51-racing #joy/);
  assert.match(html, /#mg \.mg-x\{[^}]*width:48px;height:48px/);
  assert.match(html, /classList\.contains\("liberty-open"\)/);
  assert.match(read("explorer-outposts.js"), /min-height:48px/);
  assert.match(read("monuments.js"), /#mon-card button\{[^}]*min-height:48px/);
  assert.match(read("liberty-interior.js"), /#lib-card button\{[^}]*min-height:48px/);
  assert.match(v51, /#liberty-card button\{[^}]*min-height:48px/);
});

console.log(`ALL ${passed}/${passed} JOH-100–104 AUDIT FIX CHECKS PASSED.`);
