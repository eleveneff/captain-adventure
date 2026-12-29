/**
 * Pure-Node regression test for PR #47 toboggan input-buffer latch fix.
 * Executes the real v82-toboggan.js functions inside a vm sandbox with a
 * deterministic clock and minimal DOM stubs (does NOT modify v82-toboggan.js).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";


const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = fs.readFileSync(path.join(root, "v82-toboggan.js"), "utf8");

function makeClassList(initial = []) {
  const set = new Set(initial);
  return {
    add: (...xs) => xs.forEach((x) => set.add(x)),
    remove: (...xs) => xs.forEach((x) => set.delete(x)),
    contains: (x) => set.has(x),
  };
}

function makeElement(tag = "div", id = "") {
  const listeners = new Map();
  const el = {
    tagName: tag.toUpperCase(),
    id,
    innerHTML: "",
    textContent: "",
    style: {},
    dataset: {},
    classList: makeClassList(),
    children: [],
    _listeners: listeners,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = listeners.get(type);
      if (!list) return;
      const i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    },
    dispatch(type, evt = {}) {
      for (const fn of listeners.get(type) || []) fn(evt);
    },
    appendChild(child) {
      el.children.push(child);
      if (child.id) el._byId.set(child.id, child);
      return child;
    },
    remove() {},
    setPointerCapture() {},
    querySelector(sel) {
      if (sel.startsWith("#")) return el._byId.get(sel.slice(1)) || null;
      return null;
    },
    _byId: new Map(),
  };
  return el;
}

function createHarness() {
  let now = 1000;
  const byId = new Map();
  const body = makeElement("body", "body");
  const head = makeElement("head", "head");
  const origAppend = body.appendChild.bind(body);
  body.appendChild = (child) => {
    const out = origAppend(child);
    if (child && child.id) byId.set(child.id, child);
    return out;
  };
  const doc = {
    hidden: false,
    body,
    head,
    createElement(tag) {
      const el = makeElement(tag);
      if (tag === "div") {
        let html = "";
        Object.defineProperty(el, "innerHTML", {
          get: () => html,
          set: (v) => {
            html = String(v);
            const idRe = /id="([^"]+)"/g;
            let m;
            while ((m = idRe.exec(html))) {
              const child = makeElement("button", m[1]);
              el._byId.set(m[1], child);
              byId.set(m[1], child);
            }
          },
        });
      }
      return el;
    },
    getElementById: (id) => byId.get(id) || null,
    addEventListener() {},
    removeEventListener() {},
  };

  // Strip ES module imports/exports and expose internal input-buffer & lifecycle hooks for testing
  const BUILD_WORLD_SIG = "function buildWorld() {";
  const ASK_ENTRY_SIG = "function askEntry() {";
  assert.ok(src.includes(BUILD_WORLD_SIG), "v82-toboggan.js stub target missing: " + BUILD_WORLD_SIG);
  assert.ok(src.includes(ASK_ENTRY_SIG), "v82-toboggan.js stub target missing: " + ASK_ENTRY_SIG);
  const instrumented = src
    .replace(/^import\s+.*$/gm, "")
    .replace(/\bexport\s+function\s+makeToboggan\b/, "function makeToboggan")
    .replace(/\bexport\s+function\s+installToboggan\b/, "function installToboggan")
    .replace(BUILD_WORLD_SIG, "function buildWorld() { return; } function _unusedBuildWorld() {")
    .replace(ASK_ENTRY_SIG, "function askEntry() { phase = 'ride'; running = true; return; } function _unusedAskEntry() {")
    .replace(
      /return\s*\{\s*start,\s*stop,\s*dispose,/,
      `return {
        start, stop, dispose, finish,
        applyInputBuffer, steerLeftOn, steerRightOn, boostOn,
        ensureTouchPad, showTouchPad, onKey,
        _setPhase: (p) => { phase = p; },
        _getKeys: () => keys,
        _getSteerBuf: () => steerBuf,
        _getBoostBuf: () => boostBuf,
        _getTouchEl: () => touchEl,`
    );

  assert.ok(instrumented.includes("function _unusedBuildWorld() {"), "buildWorld() stub failed to apply");
  assert.ok(instrumented.includes("function _unusedAskEntry() {"), "askEntry() stub failed to apply");

  // Also neutralize browser-only calls inside start()/buildWorld()/finish() for pure Node
  const sandbox = {
    console,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    Date,
    RegExp,
    Error,
    Float32Array,
    Uint16Array,
    Uint32Array,
    performance: { now: () => now },
    document: doc,
    window: {
      innerWidth: 1024,
      innerHeight: 768,
      matchMedia: () => ({ matches: true }),
      addEventListener() {},
      removeEventListener() {},
      CAReduceMotion: false,
      __videoPause: false,
    },
    navigator: { maxTouchPoints: 5 },
    setTimeout: () => 1,
    clearTimeout: () => {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    Feel: { makeFeel: () => ({ hitStop: 0, tick() {} }), chasePose: () => {}, turnRoll: () => 0 },
    Ride: { makeSpring: () => ({ v: 0, step() { return 0; }, reset() {} }), makeSpeedLines: () => null },
    Clutter: { M: () => ({}), P: () => ({}) },
    buildGatewayArch: () => ({}),
  };
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;

  const ctx = vm.createContext(sandbox);
  vm.runInContext(instrumented, ctx, { filename: "v82-toboggan.js" });

  const THREEStub = {
    Object3D: class { constructor() { this.position = { set() {} }; this.rotation = { set() {} }; this.scale = { set() {} }; } },
    Color: class {},
    Matrix4: class {},
    Vector3: class { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } },
  };
  const api = sandbox.installToboggan(
    THREEStub,
    { renderer: null, state: () => ({ score: 0, v82: {} }) },
    {}
  );

  // Minimal stub so start() doesn't need Three.js WebGL context
  api.ensureTouchPad();
  api._setPhase("ride");
  api.showTouchPad(true);

  return {
    api,
    doc,
    advance(ms) {
      now += ms;
    },
    now: () => now,
  };
}

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log("PASS " + name);
}

// 1. Tap & release left, right, and boost via keyboard and touch pad
check("tap & release via keyboard clears after buffer window without mutating keys.*", () => {
  const h = createHarness();
  const { api } = h;
  const keys = api._getKeys();

  for (const [code, readFn] of [
    ["KeyA", () => api.steerLeftOn()],
    ["KeyS", () => api.steerRightOn()],
    ["Space", () => api.boostOn()],
  ]) {
    // Press
    api.onKey({ type: "keydown", code, preventDefault() {} });
    api.applyInputBuffer();
    assert.equal(keys[code], true, `${code} should be true while pressed`);
    assert.equal(readFn(), true, `${code} helper should be true while pressed`);

    // Release
    api.onKey({ type: "keyup", code, preventDefault() {} });
    assert.equal(keys[code], false, `${code} should be false immediately on keyup`);

    // Still inside 130 ms buffer window
    h.advance(60);
    api.applyInputBuffer();
    assert.equal(keys[code], false, `applyInputBuffer must NOT re-set keys.${code}`);
    assert.equal(readFn(), true, `${code} buffer should still be active at +60ms`);

    // Advance past 130 ms buffer window
    h.advance(100);
    api.applyInputBuffer();
    assert.equal(keys[code], false, `keys.${code} must stay false past buffer window`);
    assert.equal(api.steerLeftOn(), false, "left steering must be off past buffer window");
    assert.equal(api.steerRightOn(), false, "right steering must be off past buffer window");
    assert.equal(api.boostOn(), false, "boost must be off past buffer window");
  }
});

check("tap & release via touch pad clears after buffer window without mutating keys.*", () => {
  const h = createHarness();
  const { api, doc } = h;
  const keys = api._getKeys();

  for (const [id, keyName, readFn] of [
    ["v82-left", "KeyA", () => api.steerLeftOn()],
    ["v82-right", "KeyS", () => api.steerRightOn()],
    ["v82-boost", "Space", () => api.boostOn()],
  ]) {
    const btn = doc.getElementById(id);
    assert.ok(btn, `touch button #${id} must exist`);
    btn.dispatch("pointerdown", { pointerId: 1, preventDefault() {} });
    api.applyInputBuffer();
    assert.equal(keys[keyName], true, `#${id} down sets keys.${keyName}`);
    assert.equal(readFn(), true, `#${id} down activates helper`);

    btn.dispatch("pointerup", { pointerId: 1, preventDefault() {} });
    assert.equal(keys[keyName], false, `#${id} up clears keys.${keyName}`);

    h.advance(50);
    api.applyInputBuffer();
    assert.equal(keys[keyName], false, `applyInputBuffer must NOT write back keys.${keyName} after #${id} release`);

    h.advance(120);
    api.applyInputBuffer();
    assert.equal(api.steerLeftOn(), false, "left off after touch release + buffer");
    assert.equal(api.steerRightOn(), false, "right off after touch release + buffer");
    assert.equal(api.boostOn(), false, "boost off after touch release + buffer");
  }
});

// 2. Hold then release
check("hold stays on while held and turns off within buffer window after release", () => {
  const h = createHarness();
  const { api } = h;

  api.onKey({ type: "keydown", code: "KeyA", preventDefault() {} });
  for (let i = 0; i < 20; i++) {
    h.advance(16);
    api.applyInputBuffer();
    assert.equal(api.steerLeftOn(), true, "left must stay on throughout hold");
  }
  api.onKey({ type: "keyup", code: "KeyA", preventDefault() {} });
  assert.equal(api._getKeys().KeyA, false, "keys.KeyA false on release");

  h.advance(100);
  api.applyInputBuffer();
  assert.equal(api.steerLeftOn(), true, "still within 130ms buffer window");

  h.advance(35);
  api.applyInputBuffer();
  assert.equal(api.steerLeftOn(), false, "turns off once past 130ms buffer window");
});

// 3. stop() clears steerBuf/boostBuf with no carried-over input
check("stop() clears steerBuf, boostBuf, and keys with no carry-over", () => {
  const h = createHarness();
  const { api } = h;

  api.onKey({ type: "keydown", code: "KeyA", preventDefault() {} });
  api.onKey({ type: "keydown", code: "Space", preventDefault() {} });
  api.applyInputBuffer();
  assert.equal(api.steerLeftOn(), true);
  assert.equal(api.boostOn(), true);

  api.stop();

  const sb = api._getSteerBuf();
  const bb = api._getBoostBuf();
  const keys = api._getKeys();
  assert.equal(sb.dir, 0, "steerBuf.dir cleared on stop()");
  assert.equal(sb.until, 0, "steerBuf.until cleared on stop()");
  assert.equal(bb.until, 0, "boostBuf.until cleared on stop()");
  assert.equal(keys.KeyA, false, "keys.KeyA cleared on stop()");
  assert.equal(keys.KeyS, false, "keys.KeyS cleared on stop()");
  assert.equal(keys.Space, false, "keys.Space cleared on stop()");
  assert.equal(api.steerLeftOn(), false, "no carried-over left after stop()");
  assert.equal(api.steerRightOn(), false, "no carried-over right after stop()");
  assert.equal(api.boostOn(), false, "no carried-over boost after stop()");
});

// 3b. stop() -> start() carries no queued steer or boost into the new ride
check("stop() then start() carries no steer or boost into the new ride", () => {
  const h = createHarness();
  const { api } = h;

  // Queue both a steer and a boost on the first ride
  api.onKey({ type: "keydown", code: "KeyA", preventDefault() {} });
  api.onKey({ type: "keydown", code: "Space", preventDefault() {} });
  api.applyInputBuffer();
  assert.equal(api.steerLeftOn(), true, "left steer active before stop()");
  assert.equal(api.boostOn(), true, "boost active before stop()");

  // End ride and immediately start a new ride inside the 130ms buffer window
  api.stop();
  h.advance(16);
  const res = api.start();
  assert.equal(res.ok, true, "start() should succeed after stop()");

  // Simulate the first few frames of the new ride
  for (let i = 0; i < 3; i++) {
    h.advance(16);
    api.applyInputBuffer();
    const sb = api._getSteerBuf();
    const bb = api._getBoostBuf();
    const keys = api._getKeys();
    assert.equal(sb.dir, 0, `steerBuf.dir must be 0 on frame ${i + 1}`);
    assert.equal(sb.until, 0, `steerBuf.until must be 0 on frame ${i + 1}`);
    assert.equal(bb.until, 0, `boostBuf.until must be 0 on frame ${i + 1}`);
    assert.equal(keys.KeyA, false, `keys.KeyA must be false on frame ${i + 1}`);
    assert.equal(keys.KeyS, false, `keys.KeyS must be false on frame ${i + 1}`);
    assert.equal(keys.Space, false, `keys.Space must be false on frame ${i + 1}`);
    assert.equal(api.steerLeftOn(), false, `steerLeftOn() must be false on frame ${i + 1}`);
    assert.equal(api.steerRightOn(), false, `steerRightOn() must be false on frame ${i + 1}`);
    assert.equal(api.boostOn(), false, `boostOn() must be false on frame ${i + 1}`);
  }
});

// 4. finish() hides #v82-touch
check("finish() hides #v82-touch", () => {
  const h = createHarness();
  const { api, doc } = h;
  const touchEl = doc.getElementById("v82-touch");
  assert.ok(touchEl, "#v82-touch must exist");
  assert.equal(touchEl.classList.contains("on"), true, "#v82-touch is visible while riding");

  api.finish();
  assert.equal(touchEl.classList.contains("on"), false, "finish() must remove .on from #v82-touch");
  assert.equal(api.phase(), "done", "phase transitions to done on finish()");
});

console.log("toboggan-input-buffer.test.mjs: ALL " + passed + "/" + passed + " CHECKS PASSED");
