import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

const v82Cars = fs.readFileSync('v82-cars.js', 'utf8');
const v82Track = fs.readFileSync('v82-track.js', 'utf8');
const v51 = fs.readFileSync('v51.js', 'utf8');

// 1. Exhaust outerMat depthWrite: false + renderOrder / AdditiveBlending
check('outerMat has depthWrite: false and AdditiveBlending', () => {
  const m = v82Cars.match(/const outerMat = new THREE\.MeshBasicMaterial\(\{([^}]+)\}\)/);
  assert.ok(m, 'outerMat definition found');
  assert.match(m[1], /depthWrite:\s*false/);
  assert.match(m[1], /AdditiveBlending/);
  assert.match(v82Cars, /o\.renderOrder\s*=\s*4/);
  assert.match(v82Cars, /inn\.renderOrder\s*=\s*5/);
});

// 2. Both boostMat definitions have depthWrite: false + polygonOffset: true
check('both boostMat instances have depthWrite: false and polygonOffset: true', () => {
  const matches = [...v82Track.matchAll(/const boostMat = new THREE\.MeshBasicMaterial\(\{([^}]+)\}\)/g)];
  assert.equal(matches.length, 2, 'expected 2 boostMat definitions');
  for (const m of matches) {
    assert.match(m[1], /depthWrite:\s*false/);
    assert.match(m[1], /polygonOffset:\s*true/);
    assert.match(m[1], /polygonOffsetFactor:\s*-2/);
    assert.match(m[1], /polygonOffsetUnits:\s*-2/);
  }
});

// 3. Space triggers Rally nitro & calls preventDefault during racing
check('Space triggers Rally nitro and prevents default scrolling', () => {
  assert.match(v51, /const boost = !!\(raceKeys\.Space \|\| raceKeys\.ShiftLeft \|\| raceKeys\.ShiftRight \|\| touch\.boost\);/);
  assert.match(v51, /\/Arrow\|KeyW\|KeyA\|KeyS\|KeyD\|KeyZ\|Shift\|Space\/\.test\(e\.code\)/);
});

// 4. Touch boost button handles pointercancel & lostpointercapture
check('touch buttons clean up on pointercancel and lostpointercapture', () => {
  assert.match(v51, /btn\.addEventListener\("pointercancel"/);
  assert.match(v51, /btn\.addEventListener\("lostpointercapture"/);
});

// 5. boostBlend ramps smoothly over frames (no frame-0 1.85x / +8 deg snap)
check('boostBlend exponential ease ramps smoothly without frame-0 snap', () => {
  assert.match(v51, /race\.boostBlend = \(race\.boostBlend \|\| 0\) \+ \(targetBoost - \(race\.boostBlend \|\| 0\)\) \* \(1 - Math\.exp\(-boostK \* dt\)\)/);
  assert.match(v51, /rate \*= 1 \+ 0\.85 \* race\.boostBlend/);
  const dt = 0.016;
  let b = 0;
  b = b + (1 - b) * (1 - Math.exp(-10 * dt));
  assert.ok(b > 0.1 && b < 0.2, `frame-1 boostBlend should ease (~0.148), got ${b}`);
  const f1Mult = 1 + 0.85 * b;
  const f1FovDelta = b * 8;
  assert.ok(f1Mult < 1.25, `frame-1 speed mult should be <1.25x, got ${f1Mult}`);
  assert.ok(f1FovDelta < 2.0, `frame-1 FOV kick should be <2 deg, got ${f1FovDelta}`);
  for (let i = 0; i < 60; i++) b = b + (1 - b) * (1 - Math.exp(-10 * dt));
  assert.ok(b > 0.99, `boostBlend should converge near 1.0, got ${b}`);
});

// 6. brakePool scale resets on boost exit + tailMat eases smoothly (VM probe)
check('updateCarVisuals resets brakePool scale on boost exit and eases tailMat', () => {
  // Strip `export ` to evaluate updateCarVisuals in isolated VM
  const fnStart = v82Cars.indexOf('export function updateCarVisuals(');
  assert.ok(fnStart >= 0, 'updateCarVisuals found');
  const fnSrc = v82Cars.slice(fnStart).replace(/^export /, '');
  const sandbox = { Math, performance: { now: () => 1000 } };
  vm.createContext(sandbox);
  vm.runInContext(fnSrc, sandbox);

  const mkScale = () => ({ x: 1, y: 1, z: 1, set(x, y, z) { this.x = x; this.y = y; this.z = z; } });
  const car = {
    userData: {
      v82Car: {
        bodyTilt: { rotation: { x: 0, z: 0 } },
        wheels: [],
        tailMat: { color: { r: 1, g: 0.176, b: 0.176 } },
        brakePool: { material: { opacity: 0, color: { setHex() {} } }, scale: mkScale() },
        driftSparks: null,
        flameGroup: { visible: false, scale: mkScale() },
      },
    },
  };
  // Enter boost
  for (let i = 0; i < 30; i++) {
    sandbox.updateCarVisuals(car, { speed: 95, maxSpeed: 102, boosting: true, boostBlend: 1, dt: 0.016 });
  }
  assert.ok(car.userData.v82Car.brakePool.scale.z > 1.5, 'brakePool stretched during boost');
  assert.ok(car.userData.v82Car.tailMat.color.b > 0.9, 'tailMat eased toward cyan');
  // Exit boost (neither braking nor boosting)
  for (let i = 0; i < 60; i++) {
    sandbox.updateCarVisuals(car, { speed: 40, maxSpeed: 102, boosting: false, boostBlend: 0, braking: false, dt: 0.016 });
  }
  assert.ok(Math.abs(car.userData.v82Car.brakePool.scale.z - 1.0) < 0.02, `brakePool.scale.z should reset to 1.0, got ${car.userData.v82Car.brakePool.scale.z}`);
  assert.ok(car.userData.v82Car.tailMat.color.r > 0.95, 'tailMat eased back toward red');
});

// 7. restoreRaceFov restores baseFov instead of hardcoded 55
check('restoreRaceFov restores cam.userData.baseFov when present', () => {
  const fnMatch = v51.match(/function restoreRaceFov\(cam\)\s*\{[\s\S]*?\n  \}/);
  assert.ok(fnMatch, 'restoreRaceFov found');
  let updated = 0;
  const cam = { fov: 63, userData: { baseFov: 52 }, rotation: { z: 0.04 }, updateProjectionMatrix() { updated++; } };
  const sandbox = { CA: { camera: cam }, rallyFovActive: true, Math };
  vm.createContext(sandbox);
  vm.runInContext(fnMatch[0] + '; restoreRaceFov(CA.camera);', sandbox);
  assert.equal(cam.fov, 52);
  assert.equal(cam.rotation.z, 0);
  assert.equal(updated, 1);
  assert.equal(sandbox.rallyFovActive, false);
});

// 8. paintRaceHud throttles DOM writes via _hudCache
check('paintRaceHud caches integer/string HUD values to throttle DOM writes', () => {
  assert.match(v51, /race\._hudCache/);
  assert.match(v51, /if \(hc\.mph !== mph\)/);
  assert.match(v51, /if \(hc\.nitroPct !== nitroPct\)/);
  assert.match(v51, /if \(hc\.dashOff !== dashOff \|\| hc\.arcCol !== arcCol\)/);
});

console.log(`ALL ${passed}/8 RALLY NITRO TIER-1 CHECKS PASSED.`);
