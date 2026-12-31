#!/usr/bin/env node
/**
 * Captain Adventure — Driving & Steering Feel Unit Test Suite (JOH-72 R2)
 *
 * Runs REAL production code from the repository (no copied physics formulas):
 *   - vendor/game-kit/minigame/ride.js      -> makeSpring() via ESM data: URL + minimal 'three' stub
 *   - vendor/game-kit/minigame/feel.js      -> chasePose() via real ESM import
 *   - v82-cars.js                           -> updateCarVisuals() via real ESM import (or data: URL under --fault)
 *   - v82.js                                -> chase() extracted & executed in vm context
 *   - v51.js                                -> stepRace() extracted & executed in vm context
 *   - v82-toboggan.js                       -> step() extracted & executed in vm context
 *   - index.html                            -> n4() + main-loop keyboard block extracted & executed in vm context
 *
 * Modes:
 *   node tests/driving-steering.test.mjs            -> run all behavioral invariants + print [TUNE] diagnostics
 *   node tests/driving-steering.test.mjs --fault    -> inject all 14 real-code faults (P1-P14); exit 0 iff 14/14 fail
 *   node tests/driving-steering.test.mjs --selftest -> alias for --fault
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

// Minimal 'three' stub for vendor/game-kit/minigame/ride.js (only makeSpring is exercised).
const THREE_STUB_URL =
  'data:text/javascript;base64,' +
  Buffer.from(
    [
      'export class BoxGeometry {}',
      'export class RingGeometry { rotateX() {} }',
      'export class MeshBasicMaterial {}',
      'export class InstancedMesh { constructor() { this.instanceMatrix = {}; } setMatrixAt() {} setColorAt() {} }',
      'export class Object3D { constructor() { this.position = { set() {} }; this.scale = { set() {} }; this.matrix = {}; } updateMatrix() {} }',
      'export class Vector3 { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} set(x,y,z){this.x=x;this.y=y;this.z=z;return this;} }',
      'export class Color { constructor(){} setRGB(){return this;} }',
      'export const AdditiveBlending = 2;',
    ].join('\n'),
    'utf8'
  ).toString('base64');

function extractBalancedFunction(source, signatureRegex, label) {
  const m = source.match(signatureRegex);
  if (!m || m.index == null) {
    throw new Error(`Could not locate production function ${label}`);
  }
  const start = m.index;
  const braceStart = source.indexOf('{', start);
  if (braceStart < 0) {
    throw new Error(`Could not locate opening brace for ${label}`);
  }
  let depth = 0;
  for (let i = braceStart; i < source.length; i++) {
    const ch = source[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  throw new Error(`Unbalanced braces while extracting ${label}`);
}

function extractMainLoopInputExpr(indexHtml) {
  const marker = 'if(h&&((Kt.KeyW||Kt.ArrowUp)';
  const start = indexHtml.indexOf(marker);
  if (start < 0) throw new Error('Could not locate index.html main-loop keyboard input block');
  const endMarker = 'fo.active&&(d+=fo.x,f+=fo.y)),';
  const endIdx = indexHtml.indexOf(endMarker, start);
  if (endIdx < 0) throw new Error('Could not locate end of index.html keyboard input block');
  // Return the statement body inside `if(h&&(...))` without the trailing comma.
  return indexHtml.slice(start, endIdx + endMarker.length - 1) + ')';
}

function loadRawSources() {
  return {
    ride: fs.readFileSync(path.join(ROOT, 'vendor/game-kit/minigame/ride.js'), 'utf8'),
    feel: fs.readFileSync(path.join(ROOT, 'vendor/game-kit/minigame/feel.js'), 'utf8'),
    cars: fs.readFileSync(path.join(ROOT, 'v82-cars.js'), 'utf8'),
    v82: fs.readFileSync(path.join(ROOT, 'v82.js'), 'utf8'),
    v51: fs.readFileSync(path.join(ROOT, 'v51.js'), 'utf8'),
    toboggan: fs.readFileSync(path.join(ROOT, 'v82-toboggan.js'), 'utf8'),
    indexHtml: fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'),
  };
}

class Vec3 {
  constructor(x = 0, y = 0, z = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
  }
  set(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }
  copy(v) {
    this.x = v.x;
    this.y = v.y;
    this.z = v.z;
    return this;
  }
  clone() {
    return new Vec3(this.x, this.y, this.z);
  }
  add(v) {
    this.x += v.x;
    this.y += v.y;
    this.z += v.z;
    return this;
  }
  addScaledVector(v, s) {
    this.x += v.x * s;
    this.y += v.y * s;
    this.z += v.z * s;
    return this;
  }
  distanceTo(v) {
    return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z);
  }
  lerp(v, a) {
    this.x += (v.x - this.x) * a;
    this.y += (v.y - this.y) * a;
    this.z += (v.z - this.z) * a;
    return this;
  }
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

async function loadModulesFromSources(sources, useDataUrls = false) {
  // ride.js always needs 'three' rewritten to our minimal stub.
  const ridePatched = sources.ride.replace(
    /from\s+['"]three['"]/,
    `from '${THREE_STUB_URL}'`
  );
  const rideUrl =
    'data:text/javascript;base64,' + Buffer.from(ridePatched, 'utf8').toString('base64');
  const rideMod = await import(rideUrl);

  const feelUrl = useDataUrls
    ? 'data:text/javascript;base64,' + Buffer.from(sources.feel, 'utf8').toString('base64')
    : pathToFileURL(path.join(ROOT, 'vendor/game-kit/minigame/feel.js')).href;
  const feelMod = await import(feelUrl);

  const carsUrl = useDataUrls
    ? 'data:text/javascript;base64,' + Buffer.from(sources.cars, 'utf8').toString('base64')
    : pathToFileURL(path.join(ROOT, 'v82-cars.js')).href;
  const carsMod = await import(carsUrl);

  return {
    makeSpring: rideMod.makeSpring,
    chasePose: feelMod.chasePose,
    updateCarVisuals: carsMod.updateCarVisuals,
  };
}

function buildBlueFlameHarness(indexHtml) {
  const n4Src = extractBalancedFunction(indexHtml, /function n4\([^)]*\)\{/, 'index.html:n4');
  const inputExpr = extractMainLoopInputExpr(indexHtml);

  const makeState = (overrides = {}) => {
    const obj = {
      position: new Vec3(0, 0.06, 100),
      rotation: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
      userData: {
        wheels: [{ rotation: { x: 0 } }, { rotation: { x: 0 } }, { rotation: { x: 0 } }, { rotation: { x: 0 } }],
        flame: { getWorldPosition: () => new Vec3(0, 0.5, 0), scale: { set() {} } },
        fo: { material: { color: { set() {} } } },
        fl: { intensity: 0, color: { set() {} } },
      },
    };
    const vehicle = { obj, v: 0, yaw: 0, boosting: false, ...overrides };
    const cam = {
      position: new Vec3(0, 3, 90),
      fov: 55,
      userData: {},
      lookAt() {},
      updateProjectionMatrix() {},
    };
    const keys = {};
    const touch = { active: false, x: 0, y: 0 };
    const ctx = {
      _t: 'blueflame',
      Dn: { blueflame: vehicle },
      di: { clamp },
      Kt: keys,
      fo: touch,
      _1: false,
      Wt: undefined,
      La: 10,
      ss: 500,
      Ot: 1,
      Na: true,
      G: Vec3,
      vs: new Vec3(),
      Wc: new Vec3(),
      el: new Vec3(),
      mn: cam,
      f1: { occ: true },
      Nf: { clear() {} },
      qo() {},
      d_() {},
      Fc: 0,
      tt: () => ({ textContent: '' }),
      l2: () => ({ back: 11, up: 3.8, look: 1.0 }),
      jk: (y) => y,
      window: { __CAM_HOLD: false },
      Math,
      performance: { now: () => 1000 },
      _camCfg: { blueflame: { back: 11, up: 3.8, look: 1.0 } },
      __h: { back: 11, up: 3.8, look: 1.0 },
    };
    // Match n4's camera lookup if present
    ctx.ha = { blueflame: { back: 11, up: 3.8, look: 1.0 } };
    ctx.fa = { blueflame: { back: 11, up: 3.8, look: 1.0 } };
    vm.createContext(ctx);
    vm.runInContext(
      `${n4Src}\nfunction __readInput(h){ let d=0,f=0; ${inputExpr}; return { d, f }; }`,
      ctx
    );
    return { ctx, vehicle, keys, touch, cam };
  };

  return {
    step(overrides, steps, dt, inputFn) {
      const { ctx, vehicle, keys, touch, cam } = makeState(overrides);
      for (let i = 0; i < steps; i++) {
        // Clear keys each tick before applying inputFn
        for (const k of Object.keys(keys)) delete keys[k];
        touch.active = false;
        touch.x = 0;
        touch.y = 0;
        const inp = inputFn(i, i * dt, vehicle, keys, touch) || {};
        if (inp.keys) Object.assign(keys, inp.keys);
        if (inp.touch) Object.assign(touch, inp.touch);
        const { d, f } = ctx.__readInput(inp.ctl !== false);
        const steer = inp.steer !== undefined ? inp.steer : d;
        const throttle = inp.throttle !== undefined ? inp.throttle : f;
        ctx.n4(dt, i * dt, steer, throttle, inp.ctl !== false);
      }
      return { vehicle, cam };
    },
    readInput(keysObj, touchObj = null) {
      const { ctx, keys, touch } = makeState();
      Object.assign(keys, keysObj);
      if (touchObj) Object.assign(touch, touchObj);
      return ctx.__readInput(true);
    },
  };
}

function buildV82ChaseHarness(v82Src, chasePose) {
  const chaseSrc = extractBalancedFunction(v82Src, /function chase\([^)]*\)\s*\{/, 'v82.js:chase');
  const makeHarness = () => {
    const ctx = {
      Feel: { chasePose },
      camGoal: new Vec3(),
      lookGoal: new Vec3(),
      lookCur: new Vec3(),
      camReady: false,
      Math,
    };
    vm.createContext(ctx);
    vm.runInContext(chaseSrc, ctx);
    const cam = {
      position: new Vec3(0, 3.8, -11),
      fov: 52,
      lookAt() {},
      updateProjectionMatrix() {},
    };
    return { ctx, cam };
  };
  return {
    run({ yawSteps, dt, speed = 45, top = 95, o = { behind0: 11, behind1: 13, height0: 3.8, height1: 4.4, look: 4.5, lookY: 0.7, fov0: 52, fovKick: 10 } }) {
      const { ctx, cam } = makeHarness();
      const pos = new Vec3(0, 0, 0);
      ctx.chase(cam, pos, 0, speed, top, o, dt);
      for (const yaw of yawSteps) {
        ctx.chase(cam, pos, yaw, speed, top, o, dt);
      }
      return { cam, camGoal: ctx.camGoal, lookCur: ctx.lookCur };
    },
  };
}

function buildRallyHarness(v51Src) {
  const stepRaceSrc = extractBalancedFunction(v51Src, /function stepRace\(now\)\s*\{/, 'v51.js:stepRace');
  const makeState = (lat = 0) => {
    const player = { u: 0.1, lat, lane: 0 };
    const race = {
      over: false,
      clock: 0,
      baseRate: 0.034,
      speed: 1.0,
      nitro: 1.0,
      lines: 0,
      cars: [player],
      touch: { gas: false, back: false, left: false, right: false, boost: false },
      boosts: [0.5],
      jumps: [],
      obstacles: [],
      traffic: [],
      checks: [],
      course: null,
      fork: null,
      forkBlend: 0,
      airY: 0,
      airVy: 0,
      airPitch: 0,
      shake: 0,
      toastTimer: 0,
      boostCool: 0,
      jumpCool: 0,
      obsCool: 0,
      driftBoost: 0,
      driftTime: 0,
      driftTier: 0,
      elapsed: 2.1,
    };
    const raceKeys = {};
    const ctx = {
      race,
      rallyPad: { course: null },
      raceKeys,
      raceSfx() {},
      updateRaceVisuals() {},
      renderRaceHud() {},
      finishRace() {},
      Math,
      performance: { now: () => race.clock },
      // Optional helpers referenced later in stepRace (past steering)
      document: null,
      window: {},
    };
    vm.createContext(ctx);
    // Run only up to the end of steering/jump block safely by wrapping unknown trailing calls
    // Actually compile real stepRace; stop cleanly if trailing non-physics DOM helper is hit.
    vm.runInContext(stepRaceSrc, ctx);
    return { ctx, race, player, raceKeys };
  };

  return {
    step(steps, dtMs, inputFn, initialLat = 0) {
      const { ctx, race, player, raceKeys } = makeState(initialLat);
      let now = 0;
      for (let i = 0; i < steps; i++) {
        now += dtMs;
        for (const k of Object.keys(raceKeys)) delete raceKeys[k];
        race.touch.gas = false;
        race.touch.back = false;
        race.touch.left = false;
        race.touch.right = false;
        race.touch.boost = false;
        const inp = inputFn(i, now, race, player) || {};
        if (inp.keys) Object.assign(raceKeys, inp.keys);
        if (inp.touch) Object.assign(race.touch, inp.touch);
        try {
          ctx.stepRace(now);
        } catch (err) {
          // Only tolerate errors from trailing HUD/DOM/rendering helpers after steering already ran.
          const msg = String(err && err.message || err);
          if (!/(is not defined|Cannot read properties of null)/.test(msg)) throw err;
        }
      }
      return { race, player };
    },
  };
}

function buildTobogganHarness(tobSrc) {
  const stepSrc = extractBalancedFunction(tobSrc, /function step\(dt\)\s*\{/, 'v82-toboggan.js:step');
  const makeState = (initialLat = 0, initialSpeed = 20) => {
    const keys = {};
    const ctx = {
      running: true,
      keys,
      BOOST: 36,
      CRUISE: 24,
      LEN: 1000,
      slowUntil: 0,
      speed: initialSpeed,
      lat: initialLat,
      steerSmooth: 0,
      z: 0,
      playSfx() {},
      rewardBurst() {},
      gates: [],
      feel: { markOk() {}, inCoyote: () => false },
      pending: null,
      taught: false,
      card: null,
      laneNow: () => 1,
      showTeach() {},
      aim() {},
      hud() {},
      finish() {},
      performance: { now: () => 0 },
      Math,
    };
    vm.createContext(ctx);
    vm.runInContext(stepSrc, ctx);
    return { ctx, keys };
  };

  return {
    step(steps, dt, inputFn, initialLat = 0, initialSpeed = 20) {
      const { ctx, keys } = makeState(initialLat, initialSpeed);
      for (let i = 0; i < steps; i++) {
        for (const k of Object.keys(keys)) delete keys[k];
        const inp = inputFn(i, i * dt, ctx) || {};
        if (inp.keys) Object.assign(keys, inp.keys);
        ctx.step(dt);
      }
      return { lat: ctx.lat, speed: ctx.speed, z: ctx.z };
    },
  };
}

function makeFakeCarGroup() {
  return {
    userData: {
      v82Car: {
        bodyTilt: { rotation: { x: 0, y: 0, z: 0 } },
        wheels: [
          { front: true, pivot: { rotation: { y: 0 } }, spin: { rotation: { x: 0 } } },
          { front: true, pivot: { rotation: { y: 0 } }, spin: { rotation: { x: 0 } } },
          { front: false, pivot: { rotation: { y: 0 } }, spin: { rotation: { x: 0 } } },
          { front: false, pivot: { rotation: { y: 0 } }, spin: { rotation: { x: 0 } } },
        ],
        tailMat: null,
        brakePool: null,
        driftSparks: null,
        flameGroup: null,
      },
    },
  };
}

async function runSuite(sources, { useDataUrls = false, verbose = true } = {}) {
  const { makeSpring, chasePose, updateCarVisuals } = await loadModulesFromSources(sources, useDataUrls);
  const bf = buildBlueFlameHarness(sources.indexHtml);
  const v82Chase = buildV82ChaseHarness(sources.v82, chasePose);
  const rally = buildRallyHarness(sources.v51);
  const tob = buildTobogganHarness(sources.toboggan);

  const results = [];
  const tunes = [];

  const check = (id, name, fn) => {
    try {
      const detail = fn();
      results.push({ id, name, ok: true, detail });
      if (verbose) console.log(`  PASS  ${id} ${name}${detail ? ' — ' + detail : ''}`);
    } catch (err) {
      results.push({ id, name, ok: false, error: err.message });
      if (verbose) console.log(`  FAIL  ${id} ${name} — ${err.message}`);
    }
  };

  if (verbose) console.log('=== Captain Adventure Driving & Steering Test Suite (JOH-72 R2) ===\n');

  // --- BlueFlame (index.html n4 + main-loop keyboard) ---
  check('BF-1', 'BlueFlame neutral has zero drift', () => {
    const r = bf.step({ v: 0, yaw: 0 }, 60, 1 / 60, () => ({ keys: {} }));
    assert.equal(r.vehicle.v, 0, `expected v=0, got ${r.vehicle.v}`);
    assert.equal(r.vehicle.yaw, 0, `expected yaw=0, got ${r.vehicle.yaw}`);
    return `v=${r.vehicle.v.toFixed(4)}, yaw=${r.vehicle.yaw.toFixed(4)}`;
  });

  check('BF-2', 'BlueFlame right-turn key (KeyS / ArrowRight) produces positive steer input', () => {
    const sRes = bf.readInput({ KeyS: true });
    const aRes = bf.readInput({ ArrowRight: true });
    assert.equal(sRes.d, 1, `KeyS should produce d=1, got ${sRes.d}`);
    assert.equal(aRes.d, 1, `ArrowRight should produce d=1, got ${aRes.d}`);
    return `KeyS->d=${sRes.d}, ArrowRight->d=${aRes.d}`;
  });

  check('BF-3', 'BlueFlame steering sign & left/right symmetry', () => {
    const right = bf.step({ v: 30, yaw: 0 }, 60, 1 / 60, () => ({ keys: { KeyS: true } }));
    const left = bf.step({ v: 30, yaw: 0 }, 60, 1 / 60, () => ({ keys: { KeyA: true } }));
    // n4 negates steer input (c = clamp(-t, -1, 1)): right turn decreases yaw (clockwise from above).
    assert.ok(right.vehicle.yaw < -0.5, `right steer should decrease yaw < -0.5 rad, got ${right.vehicle.yaw}`);
    assert.ok(left.vehicle.yaw > 0.5, `left steer should increase yaw > 0.5 rad, got ${left.vehicle.yaw}`);
    const diff = Math.abs(Math.abs(right.vehicle.yaw) - Math.abs(left.vehicle.yaw));
    assert.ok(diff < 1e-9, `left/right asymmetry ${diff}`);
    return `yawR=${right.vehicle.yaw.toFixed(4)}, yawL=${left.vehicle.yaw.toFixed(4)}, symDiff=${diff.toExponential(1)}`;
  });

  check('BF-4', 'BlueFlame low-speed yaw scaling uses 7.5 m/s anchor', () => {
    // Measure after steer smoothing settles (60 frames holding right steer) with speed reset to 3.75 each tick.
    const dt = 1 / 60;
    let lastYaw = 0;
    const settled = bf.step({ v: 3.75, yaw: 0, _st: -1 }, 60, dt, (_i, _t, vehicle) => {
      lastYaw = vehicle.yaw;
      vehicle.v = 3.75;
      return { keys: { KeyS: true } };
    });
    const dyaw = settled.vehicle.yaw - lastYaw;
    const vEff = 3.75 * Math.exp(-0.6 * dt);
    const expected = -1.7 * dt * (vEff / 7.5) / (1 + vEff / 70);
    const err = Math.abs(dyaw - expected);
    assert.ok(err < 1e-5, `expected yaw delta ${expected.toFixed(6)} at v=3.75, got ${dyaw.toFixed(6)}`);
    return `v=3.75 settled dyaw=${dyaw.toFixed(6)} (expected ${expected.toFixed(6)})`;
  });

  check('BF-5', 'BlueFlame throttle acceleration reaches cruising speed', () => {
    const r2 = bf.step({ v: 0, yaw: 0 }, 120, 1 / 60, () => ({ keys: { KeyW: true } }));
    const r10 = bf.step({ v: 0, yaw: 0 }, 600, 1 / 60, (_i, _t, vehicle) => {
      // Keep car inside the test ring (ss=500) so we measure open-road top speed, not wall bounce damping.
      vehicle.obj.position.set(0, 0.06, 100);
      return { keys: { KeyW: true } };
    });
    // At accel=22.5, drag=0.15, after 2s v ~= 38.8; steady-state unboosted held-W top speed ~= 52.1 m/s.
    assert.ok(r2.vehicle.v > 32 && r2.vehicle.v <= 52.5, `expected v@2s in (32, 52.5], got ${r2.vehicle.v.toFixed(2)}`);
    assert.ok(r10.vehicle.v >= 50.0 && r10.vehicle.v <= 53.0, `expected unboosted top speed in [50, 53], got ${r10.vehicle.v.toFixed(2)}`);
    return `v@2s=${r2.vehicle.v.toFixed(2)} m/s, topW=${r10.vehicle.v.toFixed(2)} m/s`;
  });

  check('BF-6', 'BlueFlame coast drag decays speed significantly over 2s', () => {
    const r = bf.step({ v: 40, yaw: 0 }, 120, 1 / 60, () => ({ keys: {} }));
    // At drag=0.6, 40 * (1 - 0.6/60)^120 ~= 11.98; at drag=0.1, ~= 32.7.
    assert.ok(r.vehicle.v < 18, `coast drag too weak: v@2s=${r.vehicle.v.toFixed(2)} (expected < 18)`);
    return `v0=40 -> v@2s=${r.vehicle.v.toFixed(2)} m/s`;
  });

  check('BF-7', 'BlueFlame reverse speed limit allows reversing near -12.5 m/s', () => {
    const r = bf.step({ v: 0, yaw: 0 }, 180, 1 / 60, () => ({ keys: { KeyZ: true } }));
    // Clamp is -12.5; if changed to -2, fails immediately.
    assert.ok(r.vehicle.v < -10 && r.vehicle.v >= -12.501, `expected reverse v in [-12.5, -10), got ${r.vehicle.v.toFixed(2)}`);
    return `vReverse=${r.vehicle.v.toFixed(2)} m/s`;
  });

  // --- v82.js chase() (REAL production chase camera, NOT dead index.html jk()) ---
  check('CAM-1', 'v82.js chase() exponential smoothing is dt-independent (30/60/120 fps)', () => {
    const runAt = (fps) => {
      const steps = fps;
      return v82Chase.run({ yawSteps: Array(steps).fill(Math.PI / 4), dt: 1 / fps }).cam.position;
    };
    const p30 = runAt(30);
    const p60 = runAt(60);
    const p120 = runAt(120);
    const p0 = v82Chase.run({ yawSteps: [0], dt: 1 / 60 }).cam.position;
    const moved = p60.distanceTo(p0);
    assert.ok(moved > 0.1, `chase() appears frozen/uncalled (moved=${moved.toFixed(4)}m)`);
    const spread = Math.max(p30.distanceTo(p60), p60.distanceTo(p120), p30.distanceTo(p120));
    assert.ok(spread < 0.05, `chase() dt-variance too high: ${spread.toFixed(4)}m`);
    return `moved=${moved.toFixed(3)}m, spread=${spread.toFixed(5)}m across 30/60/120 fps`;
  });

  // --- Rally (v51.js stepRace) ---
  check('RAL-1', 'Rally steering right/left signs and symmetry', () => {
    const r = rally.step(30, 1000 / 60, () => ({ keys: { KeyS: true } }));
    const l = rally.step(30, 1000 / 60, () => ({ keys: { KeyA: true } }));
    assert.ok(r.player.lat > 0.5, `Rally right steer should increase lat > 0.5, got ${r.player.lat}`);
    assert.ok(l.player.lat < -0.5, `Rally left steer should decrease lat < -0.5, got ${l.player.lat}`);
    const diff = Math.abs(Math.abs(r.player.lat) - Math.abs(l.player.lat));
    assert.ok(diff < 1e-9, `Rally asymmetry ${diff}`);
    return `latR=${r.player.lat.toFixed(4)}, latL=${l.player.lat.toFixed(4)}`;
  });

  check('RAL-2', 'Rally auto-centering decays lat toward 0 when neutral', () => {
    const r = rally.step(60, 1000 / 60, () => ({ keys: {} }), 0.8);
    // Math.pow(0.35, 1) * 0.8 = 0.28
    assert.ok(r.player.lat < 0.45 && r.player.lat > 0.1, `expected lat decay to ~0.28, got ${r.player.lat.toFixed(4)}`);
    return `lat0=0.8 -> lat@1s=${r.player.lat.toFixed(4)}`;
  });

  check('RAL-3', 'Rally lateral edge clamp enforces ±1.15 bounds', () => {
    const r = rally.step(1, 1000 / 60, () => ({ keys: { KeyS: true } }), 1.5);
    const l = rally.step(1, 1000 / 60, () => ({ keys: { KeyA: true } }), -1.5);
    assert.ok(r.player.lat <= 1.15 + 1e-9 && r.player.lat >= 1.14, `expected right clamp 1.15, got ${r.player.lat}`);
    assert.ok(l.player.lat >= -1.15 - 1e-9 && l.player.lat <= -1.14, `expected left clamp -1.15, got ${l.player.lat}`);
    return `maxR=${r.player.lat.toFixed(4)}, maxL=${l.player.lat.toFixed(4)}`;
  });

  // --- Toboggan (v82-toboggan.js step) ---
  check('TOB-1', 'Toboggan steering right/left signs, symmetry, and full ±1.05 carving range', () => {
    const r = tob.step(30, 1 / 60, () => ({ keys: { KeyS: true } }));
    const l = tob.step(30, 1 / 60, () => ({ keys: { KeyA: true } }));
    assert.ok(r.lat > 0.25, `Toboggan right steer should increase lat > 0.25, got ${r.lat}`);
    assert.ok(l.lat < -0.25, `Toboggan left steer should decrease lat < -0.25, got ${l.lat}`);
    const diff = Math.abs(Math.abs(r.lat) - Math.abs(l.lat));
    assert.ok(diff < 1e-9, `Toboggan asymmetry ${diff}`);
    const fullR = tob.step(180, 1 / 60, () => ({ keys: { KeyS: true } }));
    const fullL = tob.step(180, 1 / 60, () => ({ keys: { KeyA: true } }));
    assert.ok(Math.abs(fullR.lat - 1.05) < 1e-6, `Toboggan right carve should reach 1.05 edge, got ${fullR.lat.toFixed(4)}`);
    assert.ok(Math.abs(fullL.lat + 1.05) < 1e-6, `Toboggan left carve should reach -1.05 edge, got ${fullL.lat.toFixed(4)}`);
    return `latR=${r.lat.toFixed(4)}, latL=${l.lat.toFixed(4)}, fullRange=±${fullR.lat.toFixed(4)}`;
  });

  check('TOB-2', 'Toboggan auto-centering decays lat toward 0 when neutral', () => {
    const r = tob.step(60, 1 / 60, () => ({ keys: {} }), 0.8);
    // Math.pow(0.28, 1) * 0.8 = 0.224
    assert.ok(r.lat < 0.35 && r.lat > 0.15, `expected lat decay to ~0.224, got ${r.lat.toFixed(4)}`);
    return `lat0=0.8 -> lat@1s=${r.lat.toFixed(4)}`;
  });

  check('TOB-3', 'Toboggan onKey records KeyS (keydown+keyup) so holding S turns right to +1.05 and ignores KeyD', () => {
    const onKeySrc = extractBalancedFunction(sources.toboggan, /function onKey\(e\)\s*\{/, 'v82-toboggan.js:onKey');
    const stepSrc = extractBalancedFunction(sources.toboggan, /function step\(dt\)\s*\{/, 'v82-toboggan.js:step');
    const keys = {};
    let prevented = 0;
    const ctx = {
      running: true,
      phase: 'ride',
      keys,
      BOOST: 36,
      CRUISE: 24,
      LEN: 1000,
      slowUntil: 0,
      speed: 20,
      lat: 0,
      steerSmooth: 0,
      z: 0,
      playSfx() {},
      rewardBurst() {},
      gates: [],
      feel: { markOk() {}, inCoyote: () => false },
      pending: null,
      laneNow: () => 1,
      taught: false,
      card: null,
      showTeach() {},
      aim() {},
      hud() {},
      finish() {},
      performance: { now: () => 0 },
      Math,
    };
    vm.createContext(ctx);
    vm.runInContext(onKeySrc + '\n' + stepSrc, ctx);
    const ev = (type, code) => ({ type, code, preventDefault() { prevented++; } });
    ctx.onKey(ev('keydown', 'KeyD'));
    assert.equal(keys.KeyD, undefined, `keydown KeyD must stay unused (W/Z/A/S + arrows), got ${keys.KeyD}`);
    ctx.onKey(ev('keydown', 'KeyS'));
    assert.equal(keys.KeyS, true, `keydown KeyS should be recorded by onKey whitelist, got ${keys.KeyS}`);
    assert.ok(prevented >= 1, 'keydown KeyS should be preventDefault-ed while riding');
    for (let i = 0; i < 180; i++) ctx.step(1 / 60);
    const held = ctx.lat;
    assert.ok(Math.abs(held - 1.05) < 1e-6, `holding S should carve right to +1.05, got ${held.toFixed(4)}`);
    ctx.onKey(ev('keyup', 'KeyS'));
    assert.equal(keys.KeyS, false, `keyup KeyS should release the key, got ${keys.KeyS}`);
    for (let i = 0; i < 60; i++) ctx.step(1 / 60);
    assert.ok(ctx.lat < held - 0.3, `after releasing S the sled should re-center, lat=${ctx.lat.toFixed(4)}`);
    return `KeyS held -> lat=${held.toFixed(4)}, released -> lat@1s=${ctx.lat.toFixed(4)}`;
  });

  // --- Ride.makeSpring (vendor/game-kit/minigame/ride.js) ---
  check('SPR-1', 'Ride.makeSpring(40, 8) is stable and converges to target', () => {
    const sp = makeSpring(40, 8);
    let maxX = 0;
    for (let i = 0; i < 180; i++) {
      const x = sp.step(1 / 60, 1.0);
      assert.ok(Number.isFinite(x) && Math.abs(x) < 3.0, `spring unstable at step ${i}: x=${x}`);
      if (x > maxX) maxX = x;
    }
    const finalX = sp.x;
    assert.ok(Math.abs(finalX - 1.0) < 0.02, `spring did not converge: finalX=${finalX}`);
    const overshootPct = Math.max(0, (maxX - 1.0) * 100);
    tunes.push(`makeSpring(40, 8) step overshoot=${overshootPct.toFixed(1)}% (underdamped; zeta=0.63)`);
    return `finalX=${finalX.toFixed(4)}, overshoot=${overshootPct.toFixed(1)}%`;
  });

  // --- v82-cars.js updateCarVisuals() ---
  check('CAR-1', 'updateCarVisuals steers front wheels and leaves rear wheels straight', () => {
    const car = makeFakeCarGroup();
    for (let i = 0; i < 30; i++) {
      updateCarVisuals(car, { speed: 40, maxSpeed: 60, steer: 1, dt: 1 / 60 });
    }
    const wheels = car.userData.v82Car.wheels;
    assert.ok(wheels[0].pivot.rotation.y > 0.3, `front wheel L did not steer: ${wheels[0].pivot.rotation.y}`);
    assert.ok(wheels[1].pivot.rotation.y > 0.3, `front wheel R did not steer: ${wheels[1].pivot.rotation.y}`);
    assert.equal(wheels[2].pivot.rotation.y, 0, 'rear wheel L should not steer');
    assert.equal(wheels[3].pivot.rotation.y, 0, 'rear wheel R should not steer');
    return `frontPivot=${wheels[0].pivot.rotation.y.toFixed(4)} rad, bodyRoll=${car.userData.v82Car.bodyTilt.rotation.z.toFixed(4)} rad`;
  });

  // --- [TUNE] diagnostics (JOH-126 resolved KeyD alias, BlueFlame/Rally/Toboggan steerRamp & expDrag) ---

  if (verbose) {
    console.log('\n=== Tuning Recommendations [TUNE] ===');
    for (const t of tunes) console.log(`  [TUNE] ${t}`);
  }

  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok);
  return { results, passed, failed, tunes };
}

function mutateOnce(src, target, replacement, faultId) {
  if (!src.includes(target)) {
    throw new Error(`[${faultId}] mutation anchor not found: ${target}`);
  }
  return src.replace(target, replacement);
}

const FAULTS = [
  {
    id: 'P1',
    file: 'indexHtml',
    desc: 'BlueFlame yaw steering sign inverted',
    apply: (s) => mutateOnce(s.indexHtml, 'a.yaw+=a._st*1.7*n*', 'a.yaw-=a._st*1.7*n*', 'P1'),
    expectedTest: 'BF-3',
  },
  {
    id: 'P2',
    file: 'indexHtml',
    desc: 'BlueFlame yaw gain speed anchor 7.5 -> 2.0',
    apply: (s) => mutateOnce(s.indexHtml, 'di.clamp(Math.abs(a.v)/7.5,0,1)', 'di.clamp(Math.abs(a.v)/2.0,0,1)', 'P2'),
    expectedTest: 'BF-4',
  },
  {
    id: 'P3',
    file: 'indexHtml',
    desc: 'BlueFlame coast drag 0.6 -> 0.1',
    apply: (s) => mutateOnce(s.indexHtml, 'r||l?.15:.6,n):a.v*Math.exp(-(r||l?.15:.6)*n)', 'r||l?.15:.1,n):a.v*Math.exp(-(r||l?.15:.1)*n)', 'P3'),
    expectedTest: 'BF-6',
  },
  {
    id: 'P4',
    file: 'v51',
    desc: 'Rally steering inverted',
    apply: (s) => mutateOnce(s.v51, 'player.lat += race.steerSmooth * dt * 1.7;', 'player.lat -= race.steerSmooth * dt * 1.7;', 'P4'),
    expectedTest: 'RAL-1',
  },
  {
    id: 'P5',
    file: 'v51',
    desc: 'Rally centering removed',
    apply: (s) => mutateOnce(s.v51, 'player.lat = core && core.expDrag ? core.expDrag(player.lat, -Math.log(0.22), dt) : player.lat * Math.exp(Math.log(0.22) * dt);', 'player.lat *= 1;', 'P5'),
    expectedTest: 'RAL-2',
  },
  {
    id: 'P6',
    file: 'v51',
    desc: 'Rally +-1.15 edge clamp removed',
    apply: (s) => mutateOnce(s.v51, 'player.lat = Math.max(-1.15, Math.min(1.15, player.lat));', '/* clamp removed */', 'P6'),
    expectedTest: 'RAL-3',
  },
  {
    id: 'P7',
    file: 'toboggan',
    desc: 'Toboggan steering inverted',
    apply: (s) => mutateOnce(s.toboggan, 'lat += steer * dt * 1.8;', 'lat -= steer * dt * 1.8;', 'P7'),
    expectedTest: 'TOB-1',
  },
  {
    id: 'P8',
    file: 'ride',
    desc: 'Ride.makeSpring damping sign flipped',
    apply: (s) => mutateOnce(s.ride, '- s.v * c', '+ s.v * c', 'P8'),
    expectedTest: 'SPR-1',
  },
  {
    id: 'P9',
    file: 'cars',
    desc: 'Car front-wheel steering frozen',
    apply: (s) => mutateOnce(s.cars, 'w.pivot.rotation.y += (steerAngle - w.pivot.rotation.y) * (1 - Math.exp(-14 * safeDt));', '/* frozen */', 'P9'),
    expectedTest: 'CAR-1',
  },
  {
    id: 'P10',
    file: 'indexHtml',
    desc: 'BlueFlame right-turn key disabled',
    apply: (s) => mutateOnce(s.indexHtml, '(Kt.KeyS||Kt.KeyD||Kt.ArrowRight)&&(d+=1)', 'false&&(d+=1)', 'P10'),
    expectedTest: 'BF-2',
  },
  {
    id: 'P11',
    file: 'indexHtml',
    desc: 'BlueFlame reverse limit -12.5 -> -2',
    apply: (s) => mutateOnce(s.indexHtml, 'di.clamp(a.v,-12.5,106.25)', 'di.clamp(a.v,-2,106.25)', 'P11'),
    expectedTest: 'BF-7',
  },
  {
    id: 'P12',
    file: 'indexHtml',
    desc: 'BlueFlame throttle accel 22.5 -> 5',
    apply: (s) => mutateOnce(s.indexHtml, 'l?52.5:22.5', 'l?52.5:5', 'P12'),
    expectedTest: 'BF-5',
  },
  {
    id: 'P13',
    file: 'toboggan',
    desc: 'Toboggan centering removed',
    apply: (s) => mutateOnce(s.toboggan, 'lat = core && core.expDrag ? core.expDrag(lat, -Math.log(0.28), dt) : lat * Math.exp(Math.log(0.28) * dt);', 'lat *= 1;', 'P13'),
    expectedTest: 'TOB-2',
  },
  {
    id: 'P14',
    file: 'toboggan',
    desc: 'Toboggan onKey whitelist drops KeyS (right-steer regression)',
    apply: (s) => {
      const o = '/KeyW|KeyZ|KeyA|KeyS|Arrow|Space|Shift/';
      const n = s.toboggan.split(o).length - 1;
      if (n !== 2) throw new Error(`[P14] expected 2 onKey regexes with KeyS, found ${n}`);
      return s.toboggan.split(o).join('/KeyW|KeyZ|KeyA|Arrow|Space|Shift/');
    },
    expectedTest: 'TOB-3',
  },
];

async function runFaultSuite() {
  const base = loadRawSources();
  console.log('=== Driving & Steering Fault-Injection Selftest (14 real-code mutations) ===\n');
  let caught = 0;
  for (const fault of FAULTS) {
    const mutated = { ...base, [fault.file]: fault.apply(base) };
    const { failed } = await runSuite(mutated, { useDataUrls: true, verbose: false });
    const hit = failed.find((f) => f.id === fault.expectedTest);
    if (hit) {
      caught++;
      console.log(`  CAUGHT  ${fault.id} [${fault.expectedTest}] ${fault.desc} — ${hit.error}`);
    } else if (failed.length > 0) {
      caught++;
      console.log(`  CAUGHT  ${fault.id} [${failed.map((f) => f.id).join(',')}] ${fault.desc} — ${failed[0].error}`);
    } else {
      console.log(`  MISSED  ${fault.id} ${fault.desc} — suite unexpectedly passed!`);
    }
  }
  console.log(`\nFaults caught: ${caught}/${FAULTS.length}`);
  if (caught !== FAULTS.length) process.exit(1);
}

const args = process.argv.slice(2);
if (args.includes('--fault') || args.includes('--selftest')) {
  await runFaultSuite();
} else {
  const base = loadRawSources();
  const { passed, failed, results } = await runSuite(base, { useDataUrls: false, verbose: true });
  console.log(`\nSummary: ${passed}/${results.length} passed, ${failed.length} failed.`);
  if (failed.length > 0) process.exit(1);
}
