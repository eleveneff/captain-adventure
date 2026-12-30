import assert from 'node:assert/strict';
import fs from 'node:fs';

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

const read = (f) => fs.readFileSync(f, 'utf8');

// 1. harbor-lodge.js lodge-foam-ring flattened & lowered to prevent boat-deck clipping
check('harbor-lodge.js lodge-foam-ring is flattened, lowered, soft-alpha, depthWrite: false', () => {
  const src = read('harbor-lodge.js');
  const m = src.match(/const foamMat = new K\.Basic\(\{([\s\S]*?)\}\);\s*const foamRing = new K\.Mesh\(([\s\S]*?)foamRing\.userData\.packKeep/);
  assert.ok(m, 'foamMat/foamRing block found');
  assert.match(m[1], /depthWrite:\s*false/);
  assert.match(m[1], /polygonOffset:\s*true/);
  assert.match(m[1], /opacity:\s*0\.42/);
  assert.match(m[2], /foamRing\.scale\.set\(1,\s*1,\s*0\.08\)/);
  assert.match(m[2], /CA\.waterY\s*\+\s*0\.06/);
  assert.match(m[2], /foamRing\.renderOrder\s*=\s*1/);
});

// 2. v51-cave-dark stays depthWrite = false in both states
check('v51.js keeps v51-cave-dark depthWrite = false in both states', () => {
  const src = read('v51.js');
  const m = src.match(/const dark = CA\.scene\.getObjectByName\("v51-cave-dark"\);([\s\S]*?)\n    \}/);
  assert.ok(m, 'v51-cave-dark update block found');
  assert.match(m[1], /dark\.material\.depthWrite\s*=\s*false;/);
  assert.doesNotMatch(m[1], /depthWrite\s*=\s*!through/);
});

// 3. fadeBetween preserves original depthWrite instead of assuming !transparent
check('v51.js fadeBetween saves/restores original depthWrite', () => {
  const src = read('v51.js');
  assert.match(src, /o\.userData\.v51dw\s*=\s*o\.material\.depthWrite\s*!==\s*false;/);
  assert.match(src, /o\.material\.depthWrite\s*=\s*o\.userData\.v51dw;/);
  assert.doesNotMatch(src, /o\.material\.depthWrite\s*=\s*!o\.userData\.v51trans;/);
});

// 4. Rally empty-nitro refill hysteresis eliminates single-frame FOV flicker
check('v51.js Rally nitro refill hysteresis prevents flicker at empty nitro', () => {
  const src = read('v51.js');
  assert.match(src, /race\.nitroLocked/);
  assert.match(src, /if \(isBoosting && !wasBoosting && boostPressed && !onPad && !\(race\.driftBoost > 0\)\)/);
  assert.match(src, /Hold Space, Shift, or Boost for nitro\./);

  // Simulate 60 frames holding boost starting from nearly empty nitro
  const dt = 0.016;
  const race = { nitro: 0.01, nitroLocked: false, isBoosting: false, driftBoost: 0 };
  const transitions = [];
  const boost = true;
  const rate = 0.034;
  const onPad = false;
  for (let i = 0; i < 60; i++) {
    if (onPad || race.driftBoost > 0 || race.nitro >= 0.20 || (!boost && race.nitro >= 0.08)) {
      race.nitroLocked = false;
    }
    const isBoosting = !!(rate > 0 && ((boost && race.nitro > 0 && !race.nitroLocked) || onPad || race.driftBoost > 0));
    if (isBoosting !== race.isBoosting) transitions.push({ frame: i, isBoosting, nitro: race.nitro });
    race.isBoosting = isBoosting;
    if (isBoosting) {
      race.nitro = Math.max(0, race.nitro - dt);
      if (race.nitro <= 0 && !onPad && !(race.driftBoost > 0)) race.nitroLocked = true;
    } else {
      race.nitro = Math.min(1.2, race.nitro + dt * 0.28);
    }
  }
  // Frame 0 turns on, frame 1 empties & locks, then stays smoothly off until nitro >= 0.20 (~frame 46)
  assert.ok(transitions.length <= 4, `expected smooth hysteresis without frame-by-frame flicker, got ${transitions.length} transitions: ${JSON.stringify(transitions)}`);
});

// 5. Readable _warnOnce tags (no bare file:N numeric tags in touched files)
check('touched JS files use readable _warnOnce tags instead of bare numeric tags', () => {
  for (const f of ['harbor-lodge.js', 'v51.js', 'v50.js', 'sports-core.js', 'monument-video.js']) {
    const src = read(f);
    const numeric = src.match(/_warnOnce\("[a-z0-9-]+:\d+"/g) || [];
    assert.deepEqual(numeric, [], `found terse numeric _warnOnce tags in ${f}: ${numeric.join(', ')}`);
  }
});

// 6. index.html preserves index:save-load and logs warnings for the 10 converted catches
check('index.html preserves HA() index:save-load and adds readable warning tags', () => {
  const html = read('index.html');
  for (const tag of [
    'index:save-load',
    'index:save-write',
    'index:mg-preview',
    'index:mg-release-cap',
    'index:mg-btn-cap',
    'index:mg-pad-cap',
    'index:jacket-color',
    'index:gfx-load',
    'index:gfx-save',
    'index:w35-ground',
    'index:sfx-tone',
  ]) {
    assert.ok(html.includes(tag), `missing warning tag ${tag}`);
  }
});

// 7. Boost cue fires only on the player's boost-press rising edge (not on nitroLocked auto-unlock while boost stays held)
check('v51.js Rally boost cue fires only on player boost press; holding boost 400 frames from near-empty fires it at most once', () => {
  const src = read('v51.js');
  assert.match(src, /const boostPressed = !!boost && !race\.boostWasHeld;/);
  assert.match(src, /race\.boostWasHeld = !!boost;/);
  assert.match(src, /if \(isBoosting && !wasBoosting && boostPressed && !onPad && !\(race\.driftBoost > 0\)\)/);
  const dt = 0.016;
  const race = { nitro: 0.01, nitroLocked: false, isBoosting: false, driftBoost: 0, boostWasHeld: false };
  const boost = true;
  const rate = 0.034;
  const onPad = false;
  let cues = 0;
  let restarts = 0;
  for (let i = 0; i < 400; i++) {
    if (onPad || race.driftBoost > 0 || race.nitro >= 0.20 || (!boost && race.nitro >= 0.08)) race.nitroLocked = false;
    const isBoosting = !!(rate > 0 && ((boost && race.nitro > 0 && !race.nitroLocked) || onPad || race.driftBoost > 0));
    const wasBoosting = !!race.isBoosting;
    race.isBoosting = isBoosting;
    const boostPressed = !!boost && !race.boostWasHeld;
    race.boostWasHeld = !!boost;
    if (isBoosting && !wasBoosting) restarts += 1;
    if (isBoosting && !wasBoosting && boostPressed && !onPad && !(race.driftBoost > 0)) cues += 1;
    if (isBoosting) {
      race.nitro = Math.max(0, race.nitro - dt);
      if (race.nitro <= 0 && !onPad && !(race.driftBoost > 0)) race.nitroLocked = true;
    } else {
      race.nitro = Math.min(1.2, race.nitro + dt * 0.28);
    }
  }
  assert.ok(restarts > 1, 'simulation should exercise hysteresis auto-unlock restarts');
  assert.ok(cues <= 1, `boost cue fired ${cues} times while boost stayed held (expected at most 1)`);
  console.log(`   held-boost 400 frames: hysteresis restarts=${restarts}, boost cues=${cues}`);
});

console.log(`ALL ${passed}/7 JOH-85 CLEANUPS & POLISH CHECKS PASSED.`);
