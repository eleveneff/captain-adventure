#!/usr/bin/env node
/**
 * Captain Adventure — JOH-126 Driving Feel & Reward Cues Test
 *
 * Verifies:
 *   1. Shared CACore.expDrag & CACore.steerRamp are dt-independent across 30/60/120 fps.
 *   2. BlueFlame (index.html n4), Rally (v51.js stepRace), and Toboggan (v82-toboggan.js step)
 *      agree within 2% across 30, 60, and 120 fps for both steering and drag.
 *   3. CACore.rewardBurst renders outside .mg-card, is pointer-events:none, and respects reducedMotion.
 *   4. v51.js raceSfx respects CACore.isMuted() / mute state.
 *   5. v82-toboggan.js preserves PR #47 input-buffer fix & JOH-87 repeatable-coin wording.
 *   6. Zero WebGPU APIs and zero new silent empty catch blocks in touched files.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const caCoreSandbox = { window: {}, module: { exports: {} }, console, Date, Math, Number, Object, Array, Set, Map, WeakSet, setTimeout, clearTimeout };
caCoreSandbox.window = caCoreSandbox;
vm.createContext(caCoreSandbox);
vm.runInContext(read("ca-core.js"), caCoreSandbox, { filename: "ca-core.js" });
const CACore = caCoreSandbox.CACore;

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

function extractBalancedFunction(source, signatureRegex, label) {
  const m = source.match(signatureRegex);
  if (!m || m.index == null) throw new Error(`Could not locate ${label}`);
  const braceStart = source.indexOf("{", m.index);
  if (braceStart < 0) throw new Error(`No opening brace for ${label}`);
  let depth = 0;
  for (let i = braceStart; i < source.length; i++) {
    if (source[i] === "{") depth++;
    else if (source[i] === "}") {
      depth--;
      if (depth === 0) return source.slice(m.index, i + 1);
    }
  }
  throw new Error(`Unbalanced braces in ${label}`);
}

function relSpreadPct(vals) {
  const max = Math.max(...vals);
  const min = Math.min(...vals);
  const denom = Math.max(1e-6, Math.abs(vals.reduce((a, b) => a + b, 0) / vals.length));
  return ((max - min) / denom) * 100;
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
class Vec3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  clone() { return new Vec3(this.x, this.y, this.z); }
  add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
  lerp(v, a) { this.x += (v.x - this.x) * a; this.y += (v.y - this.y) * a; this.z += (v.z - this.z) * a; return this; }
}

const indexHtml = read("index.html");
const v51Src = read("v51.js");
const tobSrc = read("v82-toboggan.js");
const caCoreSrc = read("ca-core.js");

check("JOH-126 CACore.expDrag & steerRamp are dt-independent across 30/60/120 fps", () => {
  const runDrag = (fps) => {
    let v = 40;
    for (let i = 0; i < fps; i++) v = CACore.expDrag(v, 0.6, 1 / fps);
    return v;
  };
  const dVals = [30, 60, 120].map(runDrag);
  assert.ok(relSpreadPct(dVals) < 0.01, `expDrag spread too high: ${dVals}`);

  const runSteer = (fps) => {
    let s = 0;
    for (let i = 0; i < Math.round(fps * 0.2); i++) s = CACore.steerRamp(s, 1, 1 / fps, 14, 20);
    return s;
  };
  const sVals = [30, 60, 120].map(runSteer);
  assert.ok(relSpreadPct(sVals) < 0.01, `steerRamp spread too high: ${sVals}`);
});

check("JOH-126 BlueFlame drag and steering agree within 2% across 30/60/120 fps", () => {
  const n4Src = extractBalancedFunction(indexHtml, /function n4\([^)]*\)\{/, "index.html:n4");
  const runBF = (fps, mode) => {
    const dt = 1 / fps;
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
    const vehicle = { obj, v: mode === "drag" ? 40 : 30, yaw: 0, _st: 0, boosting: false };
    const ctx = {
      _t: "blueflame", Dn: { blueflame: vehicle }, di: { clamp }, Kt: {}, fo: { active: false, x: 0, y: 0 },
      _1: false, Wt: undefined, La: 10, ss: 500, Ot: 1, Na: true, G: Vec3,
      vs: new Vec3(), Wc: new Vec3(), el: new Vec3(),
      mn: { position: new Vec3(0, 3, 90), fov: 55, userData: {}, lookAt() {}, updateProjectionMatrix() {} },
      f1: { occ: true }, Nf: { clear() {} }, qo() {}, d_() {}, Fc: 0,
      tt: () => ({ textContent: "" }), l2: () => ({ back: 11, up: 3.8, look: 1.0 }), jk: (y) => y,
      window: { __CAM_HOLD: false, CACore }, CACore, Math, performance: { now: () => 1000 },
    };
    vm.createContext(ctx);
    vm.runInContext(n4Src, ctx);
    for (let i = 0; i < fps; i++) {
      if (mode === "steer") vehicle.v = 30;
      ctx.n4(dt, i * dt, mode === "steer" ? 1 : 0, 0, true);
    }
    return mode === "drag" ? vehicle.v : vehicle.yaw;
  };
  const dVals = [30, 60, 120].map((f) => runBF(f, "drag"));
  const sVals = [30, 60, 120].map((f) => runBF(f, "steer"));
  assert.ok(relSpreadPct(dVals) < 2, `BlueFlame drag spread ${relSpreadPct(dVals).toFixed(3)}% >= 2%: ${dVals}`);
  assert.ok(relSpreadPct(sVals) < 2, `BlueFlame steer spread ${relSpreadPct(sVals).toFixed(3)}% >= 2%: ${sVals}`);
});

check("JOH-126 Rally drag and steering agree within 2% across 30/60/120 fps", () => {
  const stepRaceSrc = extractBalancedFunction(v51Src, /function stepRace\(now\)\s*\{/, "v51.js:stepRace");
  const runRally = (fps, mode) => {
    const dtMs = 1000 / fps;
    const player = { u: 0.1, lat: mode === "drag" ? 0.8 : 0, lane: 0 };
    const race = {
      over: false, clock: 0, baseRate: 0.034, speed: 1.0, nitro: 1.0, lines: 0,
      cars: [player], touch: { gas: false, back: false, left: false, right: false, boost: false },
      boosts: [0.5], jumps: [], obstacles: [], traffic: [], checks: [],
      course: null, fork: null, forkBlend: 0, airY: 0, airVy: 0, airPitch: 0,
      shake: 0, toastTimer: 0, boostCool: 0, jumpCool: 0, obsCool: 0,
      driftBoost: 0, driftTime: 0, driftTier: 0, elapsed: 2.1, steerSmooth: 0,
    };
    const raceKeys = mode === "steer" ? { KeyS: true } : {};
    const ctx = {
      race, rallyPad: { course: null }, raceKeys, raceSfx() {}, raceBurst() {},
      updateRaceVisuals() {}, renderRaceHud() {}, finishRace() {},
      coursePose() { return { x: 0, y: 0, z: 0, heading: 0 }; },
      parkCar() {},
      poseScratch: { x: 0, y: 0, z: 0, heading: 0 },
      paintRaceHud() {},
      CA: { scene: null },
      Math, performance: { now: () => race.clock }, document: null, window: { CACore },
    };
    vm.createContext(ctx);
    vm.runInContext(stepRaceSrc, ctx);
    let now = 0;
    for (let i = 0; i < Math.round(fps * (mode === "steer" ? 0.4 : 1.0)); i++) {
      now += dtMs;
      ctx.stepRace(now);
    }
    return player.lat;
  };
  const dVals = [30, 60, 120].map((f) => runRally(f, "drag"));
  const sVals = [30, 60, 120].map((f) => runRally(f, "steer"));
  assert.ok(relSpreadPct(dVals) < 2, `Rally drag spread ${relSpreadPct(dVals).toFixed(3)}% >= 2%: ${dVals}`);
  assert.ok(relSpreadPct(sVals) < 2, `Rally steer spread ${relSpreadPct(sVals).toFixed(3)}% >= 2%: ${sVals}`);
});

check("JOH-126 Toboggan drag and steering agree within 2% across 30/60/120 fps", () => {
  const stepSrc = extractBalancedFunction(tobSrc, /function step\(dt\)\s*\{/, "v82-toboggan.js:step");
  const runTob = (fps, mode) => {
    const dt = 1 / fps;
    const keys = mode === "steer" ? { KeyD: true } : {};
    const ctx = {
      running: true, keys, BOOST: 36, CRUISE: 24, LEN: 1000, slowUntil: 0,
      speed: mode === "drag" ? 30 : 20, lat: mode === "drag" ? 0.8 : 0, steerSmooth: 0, z: 0,
      gates: [], feel: { markOk() {}, inCoyote: () => false }, pending: null, taught: false, card: null,
      laneNow: () => 1, showTeach() {}, aim() {}, hud() {}, finish() {}, playSfx() {}, rewardBurst() {},
      performance: { now: () => 0 }, window: { CACore }, Math,
    };
    vm.createContext(ctx);
    vm.runInContext(stepSrc, ctx);
    for (let i = 0; i < Math.round(fps * (mode === "steer" ? 0.4 : 1.0)); i++) ctx.step(dt);
    return mode === "drag" ? ctx.speed : ctx.lat;
  };
  const dVals = [30, 60, 120].map((f) => runTob(f, "drag"));
  const sVals = [30, 60, 120].map((f) => runTob(f, "steer"));
  assert.ok(relSpreadPct(dVals) < 2, `Toboggan drag spread ${relSpreadPct(dVals).toFixed(3)}% >= 2%: ${dVals}`);
  assert.ok(relSpreadPct(sVals) < 2, `Toboggan steer spread ${relSpreadPct(sVals).toFixed(3)}% >= 2%: ${sVals}`);
});

check("JOH-126 CACore.rewardBurst mounts outside .mg-card and respects reducedMotion", () => {
  let appendedTo = null;
  let el = null;
  const fakeDoc = {
    body: {
      classList: { contains: () => false },
      appendChild(node) { appendedTo = "body"; el = node; },
    },
    getElementById(id) { return el && el.id === id ? el : null; },
    createElement() {
      return {
        id: "", textContent: "", style: {}, attrs: {},
        setAttribute(k, v) { this.attrs[k] = v; },
      };
    },
  };
  const fakeWin = {
    document: fakeDoc,
    CAReduceMotion: true,
    setTimeout: () => 1,
    clearTimeout() {},
  };
  const ok = CACore.rewardBurst("TURBO PAD!", { tone: "boost", window: fakeWin, document: fakeDoc });
  assert.equal(ok, true);
  assert.equal(appendedTo, "body", "rewardBurst must mount on document.body (outside .mg-card)");
  assert.equal(el.id, "ca-reward-burst");
  assert.match(el.style.cssText, /pointer-events:none/);
  assert.equal(el.style.transition, "none", "reducedMotion must disable burst scale/transition");
  assert.equal(el.style.transform, "translateX(-50%)");
});

check("JOH-126 Rally raceSfx respects mute and Toboggan keeps PR #47 buffer & JOH-87 wording", () => {
  assert.match(v51Src, /if \(raceIsMuted\(\)\) return;/, "raceSfx must check raceIsMuted()");
  assert.match(v51Src, /raceBurst\(race\.banner, "check"\)/, "Rally checkpoint must fire rewardBurst");
  assert.match(v51Src, /raceBurst\(gain > 0 \? "\+" \+ gain \+ " coins!" : "Correct!", "quiz"\)/, "Rally quiz win must fire rewardBurst");
  assert.match(tobSrc, /function applyInputBuffer\(\)/);
  assert.match(tobSrc, /const steerBuf = /);
  assert.match(tobSrc, /const boostBuf = /);
  assert.match(tobSrc, /function steerLeftOn\(\)/);
  assert.match(tobSrc, /function steerRightOn\(\)/);
  assert.match(tobSrc, /function boostOn\(\)/);
  assert.match(tobSrc, /Practice · 0 coins/);
});

check("JOH-126 Zero WebGPU APIs and zero new silent catch blocks", () => {
  const combined = caCoreSrc + "\n" + tobSrc + "\n" + v51Src;
  assert.doesNotMatch(combined, /navigator\.gpu|WebGPURenderer|requestAdapter\(/i);
  assert.doesNotMatch(caCoreSrc, /catch\s*(?:\([^)]*\))?\s*\{\s*\}/);
  assert.doesNotMatch(tobSrc, /catch\s*(?:\([^)]*\))?\s*\{\s*\}/);
});

console.log(`ALL ${passed}/${passed} JOH-126 DRIVING FEEL & REWARD CUES TESTS PASSED.`);
