// Check 3 (JOH-156): Same-Frame Multi-Writer Camera Ownership Check
// Pure-Node (Node 18/20/22 compatible, zero npm install, shallow-clone safe).
// Verifies that Rally (v51-racing), BlueFlame, Harbor Lodge, Arch, Washington Monument,
// Liberty, Lighthouse, and Pirate Lair spyglass each maintain single-writer camera
// ownership for position, lookAt, fov, and mn.near without same-frame fights or
// shake-to-lerp feedback drift.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const t0 = performance.now();
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

function readSource(relPath) {
  const full = path.join(root, relPath);
  assert.ok(fs.existsSync(full), `Missing required source file: ${relPath}`);
  return fs.readFileSync(full, "utf8");
}

function extractBalancedBlock(src, startIdx) {
  let depth = 0;
  let started = false;
  for (let i = startIdx; i < src.length; i++) {
    const ch = src[i];
    if (ch === "{") {
      depth++;
      started = true;
    } else if (ch === "}") {
      depth--;
      if (started && depth === 0) return src.slice(startIdx, i + 1);
    }
  }
  return null;
}

function createSpyCamera(initial = {}) {
  const counts = {
    posX: 0,
    posY: 0,
    posZ: 0,
    fov: 0,
    near: 0,
    lookAt: 0,
    updateProjectionMatrix: 0,
  };
  let _x = initial.x ?? 0;
  let _y = initial.y ?? 3;
  let _z = initial.z ?? -10;
  let _fov = initial.fov ?? 55;
  let _near = initial.near ?? 0.1;

  const position = {
    get x() { return _x; },
    set x(v) { _x = v; counts.posX++; },
    get y() { return _y; },
    set y(v) { _y = v; counts.posY++; },
    get z() { return _z; },
    set z(v) { _z = v; counts.posZ++; },
    set(x, y, z) { this.x = x; this.y = y; this.z = z; },
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; },
    lerp(v, a) {
      this.x = _x + (v.x - _x) * a;
      this.y = _y + (v.y - _y) * a;
      this.z = _z + (v.z - _z) * a;
    },
    distanceTo(v) {
      return Math.hypot(_x - v.x, _y - v.y, _z - v.z);
    },
  };

  return {
    position,
    rotation: { x: 0, y: 0, z: 0 },
    userData: {},
    counts,
    lastLookAt: null,
    get fov() { return _fov; },
    set fov(v) { _fov = v; counts.fov++; },
    get near() { return _near; },
    set near(v) { _near = v; counts.near++; },
    lookAt(x, y, z) {
      counts.lookAt++;
      this.lastLookAt = typeof x === "object" ? { x: x.x, y: x.y, z: x.z } : { x, y, z };
    },
    updateProjectionMatrix() {
      counts.updateProjectionMatrix++;
    },
    resetCounts() {
      for (const k of Object.keys(counts)) counts[k] = 0;
    },
  };
}

function makeVec3(x = 0, y = 0, z = 0) {
  return {
    x,
    y,
    z,
    set(nx, ny, nz) { this.x = nx; this.y = ny; this.z = nz; return this; },
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; },
    lerp(v, a) {
      this.x += (v.x - this.x) * a;
      this.y += (v.y - this.y) * a;
      this.z += (v.z - this.z) * a;
      return this;
    },
  };
}

const indexHtml = readSource("index.html");
const v51Src = readSource("v51.js");
const v82Src = readSource("v82.js");
const comfortSrc = readSource("comfort.js");
const lodgeSrc = readSource("harbor-lodge-interior.js");
const archSrc = readSource("arch-interior.js");
const monumentsSrc = readSource("monuments.js");
const libertySrc = readSource("liberty-interior.js");
const lairSrc = readSource("pirate-lair.js");

let passed = 0;
function check(label, fn) {
  fn();
  passed++;
}

// =========================================================================
// 1. Rally (v51-racing) single-writer invariants
// =========================================================================
const walkGuardMatch = indexHtml.match(
  /if\(([^)]*HarborLodgeInterior\.active[^;]*?)\)jo\|\|\(/
);
check("index.html Zk() walk-camera guard exists and blocks v51-racing", () => {
  assert.ok(walkGuardMatch, "Could not locate Zk() walk-camera guard in index.html");
  const cond = walkGuardMatch[1];
  assert.ok(
    cond.includes('!document.body.classList.contains("v51-racing")'),
    'Zk() walk-camera guard must exclude !document.body.classList.contains("v51-racing")'
  );
  for (const api of [
    "HarborLodgeInterior.active()",
    "ArchInterior.inside()",
    "Monuments.inside()",
    "LibertyInterior.inside()",
  ]) {
    assert.ok(cond.includes(api), `Zk() walk-camera guard must include ${api}`);
  }
});

const nearGuardMatch = indexHtml.match(
  /__camHoldNear=([^,]+),r=__camHoldNear\?\.1:di\.clamp\(o\*\.02,\.1,1\.2\);Math\.abs\(r-mn\.near\)>\.01&&\(mn\.near=r,mn\.updateProjectionMatrix\(\)\)/
);
check("index.html Kk() __camHoldNear guard holds mn.near=0.1 across all modes", () => {
  assert.ok(nearGuardMatch, "Could not locate Kk() __camHoldNear guard in index.html");
  const cond = nearGuardMatch[1];
  assert.ok(
    cond.includes('document.body.classList.contains("v51-racing")'),
    "Kk() __camHoldNear must guard v51-racing"
  );
  assert.ok(
    cond.includes('_t==="blueflame"&&!!window.__v82OwnsBlueFlameCam'),
    "Kk() __camHoldNear must guard BlueFlame when window.__v82OwnsBlueFlameCam is true"
  );
  for (const api of [
    "HarborLodgeInterior.active()",
    "ArchInterior.inside()",
    "Monuments.inside()",
    "LibertyInterior.inside()",
    "Fn&&Fn.active",
    "Lair.scoping()",
  ]) {
    assert.ok(cond.includes(api), `Kk() __camHoldNear must include ${api}`);
  }
});

check("v51.js aimCamera() does not hard-override cam.fov", () => {
  const aimIdx = v51Src.indexOf("function aimCamera(");
  assert.ok(aimIdx > 0, "Could not locate function aimCamera( in v51.js");
  const braceIdx = v51Src.indexOf("{", aimIdx);
  const aimBody = extractBalancedBlock(v51Src, braceIdx);
  assert.ok(aimBody, "Could not extract aimCamera() body from v51.js");

  const fovWrites = [...aimBody.matchAll(/\bcam\.fov\s*=/g)];
  assert.equal(
    fovWrites.length,
    0,
    `v51.js aimCamera() must have 0 direct cam.fov= writes (v82.js owns Rally FOV), found ${fovWrites.length}`
  );
  assert.ok(
    aimBody.includes("rallyFovActive = true;"),
    "v51.js aimCamera() must keep rallyFovActive = true for restoreRaceFov on exit"
  );
});

check("v51.js prepView() called exactly once inside hookRender()", () => {
  const calls = [...v51Src.matchAll(/(?<!function\s)\bprepView\s*\(\s*\)/g)].map((m) => m.index);
  assert.equal(
    calls.length,
    1,
    `v51.js must call prepView() exactly once (inside hookRender), found ${calls.length}`
  );
  const hookIdx = v51Src.indexOf("function hookRender()");
  assert.ok(hookIdx > 0, "Could not locate function hookRender() in v51.js");
  const hookBody = extractBalancedBlock(v51Src, v51Src.indexOf("{", hookIdx));
  assert.ok(
    hookBody && /\bprepView\s*\(\s*\)/.test(hookBody),
    "The single prepView() call must live inside hookRender()"
  );
});

check("v51.js clears rally shake before aimRally() and in hookRender() finally", () => {
  assert.ok(
    v51Src.includes("function clearRallyShake(cam)"),
    "v51.js must define clearRallyShake(cam)"
  );
  assert.ok(
    v51Src.includes("finally { clearRallyShake(CA.camera); }"),
    "v51.js hookRender() must clear rally shake in finally"
  );
  const clearIdx = v51Src.indexOf("clearRallyShake(cam);");
  const aimRallyIdx = v51Src.indexOf("window.CAV82.aimRally(cam, race)");
  assert.ok(
    clearIdx > 0 && aimRallyIdx > 0 && clearIdx < aimRallyIdx,
    "v51.js aimCamera() must clear rally shake before calling CAV82.aimRally()"
  );
});

check("v82.js remains sole smoothed FOV owner for Rally", () => {
  assert.ok(
    /if\s*\(\s*Math\.abs\(cam\.fov\s*-\s*pose\.fov\)\s*>\s*0\.05\s*\)\s*\{\s*cam\.fov\s*\+=\s*\(pose\.fov\s*-\s*cam\.fov\)\s*\*\s*a;\s*cam\.updateProjectionMatrix\(\);\s*\}/.test(
      v82Src
    ),
    "v82.js chase() must keep smoothed FOV update"
  );
  assert.ok(
    v82Src.includes("fov0: 52, fovKick: 8"),
    "v82.js aimRally() must preserve fov0: 52, fovKick: 8"
  );
});

// =========================================================================
// 2. BlueFlame single-writer invariants
// =========================================================================
check("v82.js beforeRender() gates window.__v82OwnsBlueFlameCam cleanly", () => {
  const brIdx = v82Src.indexOf("function beforeRender(CA, cam)");
  assert.ok(brIdx > 0, "Could not locate beforeRender(CA, cam) in v82.js");
  const brBody = extractBalancedBlock(v82Src, v82Src.indexOf("{", brIdx));
  assert.ok(brBody, "Could not extract beforeRender body");

  const setTrueCount = (brBody.match(/window\.__v82OwnsBlueFlameCam\s*=\s*true\s*;/g) || []).length;
  const setFalseCount = (brBody.match(/window\.__v82OwnsBlueFlameCam\s*=\s*false\s*;/g) || []).length;
  assert.equal(setTrueCount, 1, `Expected 1 true assignment for __v82OwnsBlueFlameCam, found ${setTrueCount}`);
  assert.ok(
    setFalseCount >= 4,
    `Expected >=4 false resets for __v82OwnsBlueFlameCam (early returns + else branches), found ${setFalseCount}`
  );
});

check("index.html n4() skips BlueFlame aim and FOV when v82 owns camera", () => {
  assert.ok(
    indexHtml.includes('let __v82Bf=_t==="blueflame"&&!!window.__v82OwnsBlueFlameCam;!window.__CAM_HOLD&&!__v82Bf&&('),
    "index.html n4() must gate mn.position.lerp/lookAt with !__v82Bf"
  );
  assert.ok(
    indexHtml.includes('if(_t==="blueflame"){if(!__v82Bf){if(mn.userData.baseFov==null)'),
    "index.html n4() must gate BlueFlame mn.fov write with !__v82Bf"
  );
});

// =========================================================================
// 3. Harbor Lodge & comfort.js invariants
// =========================================================================
check("Harbor Lodge calls applyInteriorCamera() once per switchRoom() and frame(dt)", () => {
  assert.ok(
    !comfortSrc.includes("HarborLodgeInterior"),
    "comfort.js CAWorldCovered() must NOT include HarborLodgeInterior"
  );
  const swIdx = lodgeSrc.indexOf("function switchRoom(roomId)");
  assert.ok(swIdx > 0, "Could not locate switchRoom(roomId) in harbor-lodge-interior.js");
  const swBody = extractBalancedBlock(lodgeSrc, lodgeSrc.indexOf("{", swIdx));
  assert.equal(
    (swBody.match(/\bapplyInteriorCamera\(\)/g) || []).length,
    1,
    "switchRoom() must call applyInteriorCamera() exactly once"
  );

  const frIdx = lodgeSrc.indexOf("function frame(dt)");
  assert.ok(frIdx > 0, "Could not locate frame(dt) in harbor-lodge-interior.js");
  const frBody = extractBalancedBlock(lodgeSrc, lodgeSrc.indexOf("{", frIdx));
  assert.equal(
    (frBody.match(/\bapplyInteriorCamera\(\)/g) || []).length,
    1,
    "frame(dt) must call applyInteriorCamera() exactly once"
  );
});

// =========================================================================
// 4. All 6 referenced APIs exist with matching names/signatures
// =========================================================================
const apiContracts = [
  {
    name: "HarborLodgeInterior.active()",
    file: "harbor-lodge-interior.js",
    src: lodgeSrc,
    re: /\bactive\s*\(\s*\)\s*\{\s*return\s+inside\s*;\s*\}/,
  },
  {
    name: "ArchInterior.inside()",
    file: "arch-interior.js",
    src: archSrc,
    re: /\binside\s*:\s*\(\s*\)\s*=>\s*inside\b/,
  },
  {
    name: "Monuments.inside()",
    file: "monuments.js",
    src: monumentsSrc,
    re: /\binside\s*:\s*\(\s*\)\s*=>\s*inside\b/,
  },
  {
    name: "LibertyInterior.inside()",
    file: "liberty-interior.js",
    src: libertySrc,
    re: /\binside\s*:\s*\(\s*\)\s*=>\s*inside\b/,
  },
  {
    name: "Fn.active (Lighthouse getter)",
    file: "index.html",
    src: indexHtml,
    re: /\bget\s+active\s*\(\s*\)\s*\{\s*return\s+ce\s*!==\s*"off"\s*\}/,
  },
  {
    name: "Lair.scoping()",
    file: "pirate-lair.js",
    src: lairSrc,
    re: /\bscoping\s*:\s*\(\s*\)\s*=>\s*scoping\b/,
  },
];

for (const api of apiContracts) {
  check(`API contract exists: ${api.name} in ${api.file}`, () => {
    assert.ok(api.re.test(api.src), `Missing or changed API signature for ${api.name} in ${api.file}`);
  });
}

// =========================================================================
// 5. Behavioral multi-frame camera-writer spy test
// =========================================================================
const clearMatch = v51Src.match(/function clearRallyShake\(cam\)\s*\{[\s\S]*?\n  \}/);
const chaseIdx = v82Src.indexOf("function chase(cam, pos, yaw, speed, top, o, dt)");
const chaseBody = chaseIdx >= 0 ? extractBalancedBlock(v82Src, v82Src.indexOf("{", chaseIdx)) : null;

check("Behavioral spy: extract clearRallyShake + v82 chase() + index.html guards", () => {
  assert.ok(clearMatch, "Could not extract clearRallyShake(cam) from v51.js");
  assert.ok(chaseBody, "Could not extract chase() from v82.js");
});

const walkCondSrc = walkGuardMatch[1];
const nearCondSrc = nearGuardMatch[1];

const harnessCode = `
  const di = { clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)) };
  const Feel = {
    chasePose: (o) => {
      const k = Math.max(0, Math.min(1, o.speed / Math.max(0.01, o.top)));
      return {
        x: o.x || 0,
        y: Math.max(o.minY || 1.7, (o.y || 0) + o.height),
        z: -o.behind,
        ly: (o.y || 0) + (o.lookY || 1.05),
        lz: o.look || 9,
        fov: o.fov0 + o.fovKick * k,
      };
    },
  };
  let camReady = false;
  const camGoal = makeVec3();
  const lookGoal = makeVec3();
  const lookCur = makeVec3();
  ${clearMatch[0]}
  function chase(cam, pos, yaw, speed, top, o, dt) ${chaseBody}
  function evalWalkOwnsCamera() { return (${walkCondSrc}); }
  function evalNearHold() { return (${nearCondSrc}); }
  this.clearRallyShake = clearRallyShake;
  this.chase = chase;
  this.resetChase = () => { camReady = false; };
  this.evalWalkOwnsCamera = evalWalkOwnsCamera;
  this.evalNearHold = evalNearHold;
  this.clampNear = (o) => evalNearHold() ? 0.1 : di.clamp(o * 0.02, 0.1, 1.2);
`;

function buildRuntime(overrides = {}) {
  const classes = new Set(overrides.bodyClasses || []);
  const ctx = {
    makeVec3,
    document: { body: { classList: { contains: (c) => classes.has(c) } } },
    window: {
      __v82OwnsBlueFlameCam: false,
      HarborLodgeInterior: { active: () => false },
      ArchInterior: { inside: () => false },
      Monuments: { inside: () => false },
      LibertyInterior: { inside: () => false },
      Lair: { scoping: () => false },
    },
    Fn: { active: false },
    _t: overrides.mode || "walk",
    Math,
  };
  Object.assign(ctx.window, overrides.window || {});
  if (overrides.Fn) ctx.Fn = overrides.Fn;
  // Mirror bare global aliases used in index.html
  ctx.HarborLodgeInterior = ctx.window.HarborLodgeInterior;
  ctx.ArchInterior = ctx.window.ArchInterior;
  ctx.Monuments = ctx.window.Monuments;
  ctx.LibertyInterior = ctx.window.LibertyInterior;
  ctx.Lair = ctx.window.Lair;
  vm.runInNewContext(harnessCode, ctx);
  return ctx;
}

// Scenario A: 60 simulated Rally frames comparing shaken vs unshaken baseline
check("Behavioral spy A: Rally (60 frames) single-writer + zero shake feedback drift", () => {
  const rt = buildRuntime({ bodyClasses: ["v51-racing"], mode: "walk" });
  const baseCam = createSpyCamera({ x: 0, y: 3, z: -7, fov: 52, near: 0.1 });
  const shakenCam = createSpyCamera({ x: 0, y: 3, z: -7, fov: 52, near: 0.1 });
  const rtBase = buildRuntime({ bodyClasses: ["v51-racing"], mode: "walk" });
  const rallyOpts = { behind0: 6.4, behind1: 7.6, height0: 2.8, height1: 3.3, look: 3.2, lookY: 0.6, fov0: 52, fovKick: 8 };
  const dt = 1 / 60;

  for (let i = 0; i < 60; i++) {
    baseCam.resetCounts();
    shakenCam.resetCounts();

    const pose = { x: 0, y: 0, z: i * 0.6, heading: 0 };
    const speed = 0.8 + (i / 60) * 1.0;

    // 1. Kk() near-plane guard check
    const r = rt.clampNear(55);
    assert.equal(r, 0.1, `Rally frame ${i}: mn.near must hold 0.1`);
    if (Math.abs(r - shakenCam.near) > 0.01) {
      shakenCam.near = r;
      shakenCam.updateProjectionMatrix();
    }

    // 2. Zk() walk-camera guard check (must NOT write position or lookAt)
    if (rt.evalWalkOwnsCamera()) {
      shakenCam.position.lerp({ x: 0, y: 7.4, z: -10 }, 0.05);
      shakenCam.lookAt(0, 1.6, 0);
    }
    assert.equal(shakenCam.counts.posX, 0, `Rally frame ${i}: Zk() must not write cam.position`);
    assert.equal(shakenCam.counts.lookAt, 0, `Rally frame ${i}: Zk() must not call lookAt`);

    // 3. Unshaken baseline frame
    rtBase.chase(baseCam, pose, pose.heading, speed, 1.85, rallyOpts, dt);

    // 4. Shaken frame matching v51.js aimCamera() + hookRender() finally
    rt.clearRallyShake(shakenCam);
    rt.chase(shakenCam, pose, pose.heading, speed, 1.85, rallyOpts, dt);
    const fovWritesAfterChase = shakenCam.counts.fov;
    assert.ok(fovWritesAfterChase <= 1, `Rally frame ${i}: expected <=1 fov write per frame, got ${fovWritesAfterChase}`);
    assert.equal(shakenCam.counts.lookAt, 1, `Rally frame ${i}: expected exactly 1 lookAt per frame, got ${shakenCam.counts.lookAt}`);
    assert.equal(shakenCam.counts.near, 0, `Rally frame ${i}: near must not flip during Rally`);

    const t = i * 0.016;
    const s = 1.0;
    const sx = Math.sin(t * 37.1) * s * 0.18;
    const sy = Math.cos(t * 29.4) * s * 0.12;
    const sz = Math.sin(t * 23.7) * s * 0.18;
    shakenCam.position.x += sx;
    shakenCam.position.y += sy;
    shakenCam.position.z += sz;
    shakenCam.userData.__rallyShakeOffset = { x: sx, y: sy, z: sz, active: true };

    // Post-render finally clears shake before next frame's lerp
    rt.clearRallyShake(shakenCam);
    assert.equal(shakenCam.userData.__rallyShakeOffset.active, false);
    assert.ok(Math.abs(shakenCam.position.x - baseCam.position.x) < 1e-12, `Rally frame ${i}: X shake feedback drift`);
    assert.ok(Math.abs(shakenCam.position.y - baseCam.position.y) < 1e-12, `Rally frame ${i}: Y shake feedback drift`);
    assert.ok(Math.abs(shakenCam.position.z - baseCam.position.z) < 1e-12, `Rally frame ${i}: Z shake feedback drift`);
    assert.ok(Math.abs(shakenCam.fov - baseCam.fov) < 1e-12, `Rally frame ${i}: FOV drift`);
  }
});

// Scenario B: 30 simulated BlueFlame frames verifying __v82OwnsBlueFlameCam gating
check("Behavioral spy B: BlueFlame (30 frames) single-writer ownership & fallback", () => {
  const rt = buildRuntime({ mode: "blueflame", window: { __v82OwnsBlueFlameCam: true } });
  const cam = createSpyCamera({ x: 0, y: 4, z: -12, fov: 52, near: 0.1 });
  const bfOpts = { behind0: 11, behind1: 13, height0: 3.8, height1: 4.4, look: 4.5, lookY: 0.7, fov0: 52, fovKick: 10 };
  const dt = 1 / 60;

  for (let i = 0; i < 30; i++) {
    cam.resetCounts();
    const pos = { x: 0, y: 0, z: i * 1.1 };
    const speed = 20 + i * 2;

    // v82.js owns camera
    rt.chase(cam, pos, 0, speed, 95, bfOpts, dt);

    // index.html n4() guard
    const __v82Bf = rt._t === "blueflame" && !!rt.window.__v82OwnsBlueFlameCam;
    if (!__v82Bf) {
      cam.position.lerp({ x: 0, y: 2.6, z: pos.z - 9.2 }, 0.1);
      cam.lookAt(0, 1.1, pos.z + 6);
      cam.fov = 55 + Math.min(12, speed * 0.3);
      cam.updateProjectionMatrix();
    }

    // index.html Kk() near guard
    const r = rt.clampNear(60);
    assert.equal(r, 0.1, `BlueFlame frame ${i}: mn.near must hold 0.1`);
    if (Math.abs(r - cam.near) > 0.01) {
      cam.near = r;
      cam.updateProjectionMatrix();
    }

    assert.equal(cam.counts.lookAt, 1, `BlueFlame frame ${i}: expected 1 lookAt, got ${cam.counts.lookAt}`);
    assert.ok(cam.counts.fov <= 1, `BlueFlame frame ${i}: expected <=1 fov write, got ${cam.counts.fov}`);
    assert.equal(cam.counts.near, 0, `BlueFlame frame ${i}: near must not flip`);
  }

  // Fallback check: when v82 releases ownership, n4() takes over cleanly
  rt.window.__v82OwnsBlueFlameCam = false;
  assert.equal(rt.clampNear(60), 1.2, "Unguarded BlueFlame fallback should resume distance-scaled near");
});

// Scenario C: All 6 interior & spyglass APIs individually hold near=0.1 and guard walk cam
check("Behavioral spy C: All 6 interior & spyglass APIs hold near=0.1 and guard Zk()", () => {
  const cases = [
    { name: "HarborLodgeInterior.active()", overrides: { window: { HarborLodgeInterior: { active: () => true } } }, blocksWalk: true },
    { name: "ArchInterior.inside()", overrides: { window: { ArchInterior: { inside: () => true } } }, blocksWalk: true },
    { name: "Monuments.inside()", overrides: { window: { Monuments: { inside: () => true } } }, blocksWalk: true },
    { name: "LibertyInterior.inside()", overrides: { window: { LibertyInterior: { inside: () => true } } }, blocksWalk: true },
    { name: "Fn.active", overrides: { Fn: { active: true } }, blocksWalk: false },
    { name: "Lair.scoping()", overrides: { window: { Lair: { scoping: () => true } } }, blocksWalk: false },
  ];
  for (const c of cases) {
    const rt = buildRuntime(c.overrides);
    assert.equal(rt.clampNear(50), 0.1, `${c.name}: must hold mn.near=0.1 at distance 50`);
    if (c.blocksWalk) {
      assert.equal(rt.evalWalkOwnsCamera(), false, `${c.name}: Zk() must not own walk camera`);
    }
  }
  const idle = buildRuntime();
  assert.equal(idle.clampNear(50), 1.0, "Idle outdoor walk mode must allow dynamic mn.near scaling");
  assert.equal(idle.evalWalkOwnsCamera(), true, "Idle outdoor walk mode must allow Zk() camera");
});

const ms = Math.round(performance.now() - t0);
console.log(`camera-ownership-check.mjs: ${passed} checks PASSED (${ms} ms)`);
