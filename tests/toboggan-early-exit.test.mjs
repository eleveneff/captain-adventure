/**
 * Pure-Node regression test for Toboggan early Exit, reward-burst cleanup,
 * InstancedMesh disposal (5 enter/exit cycles), touch controls, and FrontSide trims.
 * Does not launch a browser.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const THREE = await import(pathToFileURL(path.join(root, "vendor/three/three.module.js")).href);
const neon = await import(pathToFileURL(path.join(root, "neon-fx.js")).href);
const src = fs.readFileSync(path.join(root, "v82-toboggan.js"), "utf8");

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log("PASS " + name);
}

function makeClassList() {
  const set = new Set();
  return {
    add: (...xs) => xs.forEach((x) => set.add(x)),
    remove: (...xs) => xs.forEach((x) => set.delete(x)),
    contains: (x) => set.has(x),
  };
}

function makeEl(tag = "div", id = "") {
  const listeners = new Map();
  const byId = new Map();
  const el = {
    tagName: tag.toUpperCase(),
    id,
    innerHTML: "",
    textContent: "",
    style: {},
    dataset: {},
    classList: makeClassList(),
    children: [],
    parentNode: null,
    _byId: byId,
    _captured: [],
    _released: [],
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
      child.parentNode = el;
      el.children.push(child);
      if (child.id) byId.set(child.id, child);
      return child;
    },
    removeChild(child) {
      const i = el.children.indexOf(child);
      if (i >= 0) el.children.splice(i, 1);
      if (child.id) byId.delete(child.id);
      child.parentNode = null;
    },
    setPointerCapture(id) { el._captured.push(id); },
    releasePointerCapture(id) { el._released.push(id); },
    querySelector(sel) {
      if (sel.startsWith("#")) return byId.get(sel.slice(1)) || null;
      return null;
    },
  };
  return el;
}

function createHarness(renderer) {
  let now = 1000;
  const byId = new Map();
  const body = makeEl("body", "body");
  const head = makeEl("head", "head");
  const origAppend = body.appendChild.bind(body);
  body.appendChild = (child) => {
    const out = origAppend(child);
    if (child && child.id) byId.set(child.id, child);
    return out;
  };
  const origRemove = body.removeChild.bind(body);
  body.removeChild = (child) => {
    if (child && child.id) byId.delete(child.id);
    return origRemove(child);
  };
  const doc = {
    hidden: false,
    body,
    head,
    createElement(tag) {
      const el = makeEl(tag);
      if (tag === "div") {
        let html = "";
        Object.defineProperty(el, "innerHTML", {
          get: () => html,
          set: (v) => {
            html = String(v);
            const idRe = /id="([^"]+)"/g;
            let m;
            while ((m = idRe.exec(html))) {
              const child = makeEl("button", m[1]);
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

  // Seed a visible #ca-reward-burst element to verify stop() hides/clears it
  const burstEl = makeEl("div", "ca-reward-burst");
  burstEl.textContent = "BOOST!";
  burstEl.style.opacity = "1";
  burstEl.style.transform = "translateX(-50%) scale(1.06)";
  body.appendChild(burstEl);

  const instrumented = src
    .replace(/^import\s+.*$/gm, "")
    .replace(/\bexport\s+function\s+makeToboggan\b/, "function makeToboggan")
    .replace(/\bexport\s+function\s+installToboggan\b/, "function installToboggan")
    .replace(
      "function buildWorld() {",
      `function buildWorld() {
        if (scene) return;
        scene = new THREE.Scene();
        scene.fog = new THREE.Fog(0xcfe4f6, 280, 820);
        scene.background = new THREE.Color(0x7eb6ea);
        cam = new THREE.PerspectiveCamera(65, 1194 / 834, 0.1, 1300);
        scene.add(cam);
        return;
      } function _unusedBuildWorld() {`
    )
    .replace(
      "function askEntry() {",
      "function askEntry() { phase = 'ride'; running = true; return; } function _unusedAskEntry() {"
    )
    .replace(
      /return\s*\{\s*start,\s*stop,\s*dispose,/,
      `return {
        start, stop, dispose, prepare, enableNeonLook, disableNeonLook,
        ensureTouchPad, trackInstanced,
        _setPhase: (p) => { phase = p; },
        _getOwnedInstanced: () => ownedInstanced,`
    );

  const sandbox = {
    console, Math, Number, String, Boolean, Array, Object, Set, Map, Date, RegExp, Error,
    Float32Array, Uint16Array, Uint32Array,
    performance: { now: () => now },
    document: doc,
    window: {
      innerWidth: 1194,
      innerHeight: 834,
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
    createNeonFx: neon.createNeonFx,
    createNeonTheme: neon.createNeonTheme,
    Feel: { makeFeel: () => ({ hitStop: 0, tick() {} }), chasePose: () => {}, turnRoll: () => 0 },
    Ride: { makeSpring: () => ({ v: 0, step() { return 0; }, reset() {} }), makeSpeedLines: () => null },
    Clutter: { M: () => ({}), P: () => ({}) },
    buildGatewayArch: () => ({}),
  };
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;

  const ctx = vm.createContext(sandbox);
  vm.runInContext(instrumented, ctx, { filename: "v82-toboggan.js" });

  const api = sandbox.installToboggan(
    THREE,
    { renderer, state: () => ({ score: 0, v82: {} }) }
  );
  return { api, doc, burstEl };
}

check("early Exit restores renderer toneMapping, exposure, clearColor, and fog/background", () => {
  const renderer = {
    toneMapping: 4, // ACESFilmicToneMapping
    toneMappingExposure: 1.18,
    shadowMap: { enabled: true },
    getClearColor(c) { return c.setHex(0x0b5c9e); },
    getClearAlpha() { return 1; },
    setClearColor(hex, a) { this._hex = hex; this._a = a; },
  };
  const { api, burstEl } = createHarness(renderer);
  api.prepare();
  // Mutate renderer mid-ride to prove restore actually writes back saved values
  renderer.toneMapping = 1;
  renderer.toneMappingExposure = 0.72;
  assert.equal(api.world().fog.near, 88);

  // Early Exit via stop() before reaching finish()
  api.stop();

  assert.equal(renderer.toneMapping, 4, "toneMapping must restore on early exit");
  assert.equal(renderer.toneMappingExposure, 1.18, "toneMappingExposure must restore on early exit");
  assert.equal(renderer._hex, 0x0b5c9e, "clearColor must restore on early exit");
  assert.equal(renderer._a, 1, "clearAlpha must restore on early exit");
  assert.equal(renderer.shadowMap.enabled, true, "shadowMap.enabled must restore on early exit");
  assert.equal(api.world().fog.near, 280, "scene.fog must restore on early exit");
  assert.equal(api.world().background.getHex(), 0x7eb6ea, "scene.background must restore on early exit");

  // Reward burst hidden & cleared cleanly
  assert.equal(burstEl.style.opacity, "0", "#ca-reward-burst opacity must be 0 after stop()");
  assert.equal(burstEl.style.transform, "translateX(-50%)", "#ca-reward-burst transform must reset after stop()");
  assert.equal(burstEl.textContent, "", "#ca-reward-burst text must be cleared after stop()");
  api.dispose();
});

check("5 enter/exit/dispose cycles dispose tracked InstancedMeshes with no leaks", () => {
  const renderer = {
    toneMapping: 4,
    toneMappingExposure: 1.05,
    shadowMap: { enabled: true },
    getClearColor(c) { return c.setHex(0x0b5c9e); },
    getClearAlpha() { return 1; },
    setClearColor() {},
  };
  const { api } = createHarness(renderer);
  for (let cycle = 0; cycle < 5; cycle++) {
    api.prepare();
    let disposedCount = 0;
    const dummy = { dispose() { disposedCount += 1; } };
    api.trackInstanced(dummy);
    assert.equal(api._getOwnedInstanced().length, 1);
    api.stop();
    api.dispose();
    api.dispose(); // idempotent
    assert.equal(disposedCount, 1, `cycle ${cycle}: InstancedMesh.dispose must be called once`);
    assert.equal(api._getOwnedInstanced().length, 0, `cycle ${cycle}: ownedInstanced must be cleared`);
  }
  const instMatches = src.match(/new THREE\.InstancedMesh\(/g) || [];
  const trackedMatches = src.match(/trackInstanced\(new THREE\.InstancedMesh\(/g) || [];
  assert.equal(instMatches.length, 17, "expected 17 InstancedMesh instances in v82-toboggan.js");
  assert.equal(trackedMatches.length, 17, "all 17 InstancedMesh instances must be wrapped in trackInstanced()");
});

check("touch controls use setPointerCapture, split right steer, remove dead hintTimer, and trim DoubleSide", () => {
  const neonSrc = fs.readFileSync(path.join(root, "neon-fx.js"), "utf8");
  assert.match(neonSrc, /trailMat = fakeBloomMaterial\(\{[^}]*side: THREE\.FrontSide/);
  assert.match(src, /boostMat = trackMat\(new THREE\.MeshBasicMaterial\(\{[^}]*side: THREE\.FrontSide/);
  assert.match(src, /#v82-right\{right:24px\}/);
  assert.match(src, /#v82-boost\{position:fixed;right:100px;bottom:24px;/);
  assert.match(src, /setPointerCapture/);
  assert.match(src, /releasePointerCapture/);
  assert.doesNotMatch(src, /hintTimer/);
  assert.doesNotMatch(src, /KeyD/);

  const renderer = { toneMapping: 4, toneMappingExposure: 1.0, shadowMap: { enabled: true }, getClearColor: (c) => c.setHex(0), getClearAlpha: () => 1, setClearColor() {} };
  const { api, doc } = createHarness(renderer);
  api.ensureTouchPad();
  const rightBtn = doc.getElementById("v82-right");
  assert.ok(rightBtn, "#v82-right created");
  rightBtn.dispatch("pointerdown", { pointerId: 7, preventDefault() {} });
  assert.deepEqual(rightBtn._captured, [7], "pointerdown captures pointerId");
  rightBtn.dispatch("pointerup", { pointerId: 7, preventDefault() {} });
  assert.deepEqual(rightBtn._released, [7], "pointerup releases pointerId");
  api.dispose();
});

console.log("toboggan-early-exit.test.mjs: ALL " + passed + "/" + passed + " CHECKS PASSED");
