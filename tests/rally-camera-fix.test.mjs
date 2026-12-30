import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const indexHtml = fs.readFileSync(path.join(root, "index.html"), "utf8");
const v51Src = fs.readFileSync(path.join(root, "v51.js"), "utf8");
const v82Src = fs.readFileSync(path.join(root, "v82.js"), "utf8");
const comfortSrc = fs.readFileSync(path.join(root, "comfort.js"), "utf8");
const lodgeSrc = fs.readFileSync(path.join(root, "harbor-lodge-interior.js"), "utf8");

// 1. index.html: walk-camera follow/lookAt guarded against Rally, Harbor Lodge, Arch, Washington Monument, and Liberty
const walkGuard =
  'if(!(window.HarborLodgeInterior&&HarborLodgeInterior.active&&HarborLodgeInterior.active())&&!document.body.classList.contains("v51-racing")&&!(window.ArchInterior&&ArchInterior.inside&&ArchInterior.inside())&&!(window.Monuments&&Monuments.inside&&Monuments.inside())&&!(window.LibertyInterior&&LibertyInterior.inside&&LibertyInterior.inside()))jo||';
assert.ok(
  indexHtml.includes(walkGuard),
  "index.html Zk() must guard walk-camera follow/lookAt against v51-racing, Harbor Lodge, Arch, Washington Monument, and Liberty"
);

// 2. index.html: dynamic mn.near held at 0.1 across all flagged modes, projection updated only on change
const nearGuard =
  'let o=mn.position.distanceTo(qs?qs.l:a),__camHoldNear=document.body.classList.contains("v51-racing")||(_t==="blueflame"&&!!window.__v82OwnsBlueFlameCam)||!!(window.HarborLodgeInterior&&HarborLodgeInterior.active&&HarborLodgeInterior.active())||!!(window.ArchInterior&&ArchInterior.inside&&ArchInterior.inside())||!!(window.Monuments&&Monuments.inside&&Monuments.inside())||!!(window.LibertyInterior&&LibertyInterior.inside&&LibertyInterior.inside())||!!(Fn&&Fn.active)||!!(window.Lair&&Lair.scoping&&Lair.scoping()),r=__camHoldNear?.1:di.clamp(o*.02,.1,1.2);Math.abs(r-mn.near)>.01&&(mn.near=r,mn.updateProjectionMatrix()),';
assert.ok(
  indexHtml.includes(nearGuard),
  "index.html Kk() must hold mn.near=0.1 across Rally, BlueFlame, Harbor Lodge, Arch, Washington Monument, Liberty, Lighthouse, and Pirate Lair spyglass"
);

// 3. v51.js: no hard cam.fov = targetFov override in aimCamera()
assert.ok(
  !v51Src.includes("const targetFov = baseFov + boostFrac * 8;") &&
    !v51Src.includes("cam.fov = targetFov;"),
  "v51.js aimCamera() must not hard-override cam.fov with targetFov"
);
assert.ok(
  v51Src.includes("rallyFovActive = true;"),
  "v51.js aimCamera() must keep rallyFovActive=true so restoreRaceFov resets FOV on exit"
);

// 4. v82.js: single smoothed FOV owner preserved
assert.ok(
  /if\s*\(\s*Math\.abs\(cam\.fov\s*-\s*pose\.fov\)\s*>\s*0\.05\s*\)\s*\{\s*cam\.fov\s*\+=\s*\(pose\.fov\s*-\s*cam\.fov\)\s*\*\s*a;\s*cam\.updateProjectionMatrix\(\);\s*\}/.test(
    v82Src
  ),
  "v82.js chase() must remain the smoothed FOV owner"
);
assert.ok(
  v82Src.includes("fov0: 52, fovKick: 8"),
  "v82.js aimRally() must preserve smooth 52-60 degree FOV range"
);

// 5. v51.js: prepView() called only in hookRender(), not double-called in frame()
const prepViewCalls = [...v51Src.matchAll(/(?<!function\s)\bprepView\s*\(\s*\)/g)].map((m) => m.index);
assert.equal(
  prepViewCalls.length,
  1,
  `v51.js must call prepView() exactly once (inside hookRender), found ${prepViewCalls.length}`
);
const hookIdx = v51Src.indexOf("function hookRender()");
assert.ok(
  hookIdx > 0 && prepViewCalls[0] > hookIdx,
  "The single prepView() call must live inside hookRender()"
);

// 6. v51.js: shake offset is cleared before chase() and restored post-render so it never feeds back into lerp()
assert.ok(
  v51Src.includes("function clearRallyShake(cam)"),
  "v51.js must define clearRallyShake(cam)"
);
assert.ok(
  v51Src.includes("finally { clearRallyShake(CA.camera); }"),
  "v51.js hookRender() must restore unshaken camera position in finally"
);
assert.ok(
  v51Src.indexOf("clearRallyShake(cam);") < v51Src.indexOf("window.CAV82.aimRally(cam, race)"),
  "v51.js aimCamera() must clear previous shake offset before calling CAV82.aimRally()"
);

// 7. Behavioral simulation: extract clearRallyShake from v51.js and run 60 shaken frames
const clearMatch = v51Src.match(/function clearRallyShake\(cam\)\s*\{[\s\S]*?\n  \}/);
assert.ok(clearMatch, "Could not extract clearRallyShake function body");
const sandbox = {};
vm.runInNewContext(`${clearMatch[0]}\nthis.clearRallyShake = clearRallyShake;`, sandbox);
const { clearRallyShake } = sandbox;

const cam = { position: { x: 10, y: 3, z: -20 }, userData: {} };
const goal = { x: 10, y: 3, z: -20 };
const a = 1 - Math.exp(-8 * (1 / 60));

for (let i = 0; i < 60; i++) {
  clearRallyShake(cam);
  assert.ok(Math.abs(cam.position.x - goal.x) < 1e-12, `frame ${i}: x drifted ${cam.position.x}`);
  assert.ok(Math.abs(cam.position.y - goal.y) < 1e-12, `frame ${i}: y drifted ${cam.position.y}`);
  assert.ok(Math.abs(cam.position.z - goal.z) < 1e-12, `frame ${i}: z drifted ${cam.position.z}`);

  cam.position.x += (goal.x - cam.position.x) * a;
  cam.position.y += (goal.y - cam.position.y) * a;
  cam.position.z += (goal.z - cam.position.z) * a;

  const t = i * 0.016;
  const s = 1.0;
  const sx = Math.sin(t * 37.1) * s * 0.18;
  const sy = Math.cos(t * 29.4) * s * 0.12;
  const sz = Math.sin(t * 23.7) * s * 0.18;
  cam.position.x += sx;
  cam.position.y += sy;
  cam.position.z += sz;
  cam.userData.__rallyShakeOffset = { x: sx, y: sy, z: sz, active: true };

  clearRallyShake(cam);
  assert.ok(Math.abs(cam.position.x - goal.x) < 1e-12, `frame ${i}: post-render x drift`);
  assert.ok(Math.abs(cam.position.y - goal.y) < 1e-12, `frame ${i}: post-render y drift`);
  assert.ok(Math.abs(cam.position.z - goal.z) < 1e-12, `frame ${i}: post-render z drift`);
  assert.equal(cam.userData.__rallyShakeOffset.active, false);
}

// 8. BlueFlame: v82.js publishes __v82OwnsBlueFlameCam and index.html n4() skips duplicate aim/FOV when owned
assert.ok(
  v82Src.includes("window.__v82OwnsBlueFlameCam = true;") &&
    v82Src.includes("window.__v82OwnsBlueFlameCam = false;"),
  "v82.js beforeRender() must toggle window.__v82OwnsBlueFlameCam"
);
assert.ok(
  indexHtml.includes('let __v82Bf=_t==="blueflame"&&!!window.__v82OwnsBlueFlameCam;!window.__CAM_HOLD&&!__v82Bf&&('),
  "index.html n4() must skip BlueFlame camera aim/FOV when v82.js owns it"
);

// 9. Harbor Lodge Interior: NOT added to CAWorldCovered() (keeps f2() rendering), and single applyInteriorCamera() per call
assert.ok(
  !comfortSrc.includes("HarborLodgeInterior"),
  "comfort.js CAWorldCovered() must NOT include HarborLodgeInterior (f2() renders it)"
);
const switchMatch = lodgeSrc.match(/function switchRoom\(roomId\)\s*\{[\s\S]*?\n    \}/);
assert.ok(switchMatch, "switchRoom() found in harbor-lodge-interior.js");
assert.equal(
  (switchMatch[0].match(/\bapplyInteriorCamera\(\)/g) || []).length,
  1,
  "switchRoom() must call applyInteriorCamera() exactly once"
);
const frameMatch = lodgeSrc.match(/function frame\(dt\)\s*\{[\s\S]*?\n    \}/);
assert.ok(frameMatch, "frame(dt) found in harbor-lodge-interior.js");
assert.equal(
  (frameMatch[0].match(/\bapplyInteriorCamera\(\)/g) || []).length,
  1,
  "frame(dt) must call applyInteriorCamera() exactly once"
);

console.log("rally-camera-fix.test.mjs: ALL 9 CHECKS PASSED");
