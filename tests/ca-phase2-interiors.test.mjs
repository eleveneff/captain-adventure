// Pure-Node test suite for Captain Adventure Phase 2:
// Interiors Lifecycle Migration (CACore) & Visual Warmth.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const interiorRoomSrc = fs.readFileSync(path.join(rootDir, "interior-room.js"), "utf8");
const roomRuntimeSrc = fs.readFileSync(path.join(rootDir, "room-runtime.js"), "utf8");
const harborLodgeIntSrc = fs.readFileSync(path.join(rootDir, "harbor-lodge-interior.js"), "utf8");
const caCoreSrc = fs.readFileSync(path.join(rootDir, "ca-core.js"), "utf8");

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

function makeFakeElement(tag = "div") {
  const listeners = new Map();
  const children = [];
  const el = {
    tagName: tag.toUpperCase(),
    id: "",
    textContent: "",
    innerHTML: "",
    className: "",
    disabled: false,
    dataset: {},
    style: {
      display: "",
      cssText: "",
      setProperty(k, v) { this[k] = v; },
      removeProperty(k) { delete this[k]; }
    },
    parentNode: null,
    classList: {
      _set: new Set(),
      add(c) { this._set.add(c); },
      remove(c) { this._set.delete(c); },
      contains(c) { return this._set.has(c); }
    },
    setAttribute() {},
    appendChild(child) {
      child.parentNode = el;
      children.push(child);
      return child;
    },
    removeChild(child) {
      const idx = children.indexOf(child);
      if (idx >= 0) children.splice(idx, 1);
      child.parentNode = null;
      return child;
    },
    querySelectorAll() { return []; },
    addEventListener(type, fn, opts) {
      const list = listeners.get(type) || [];
      list.push({ fn, opts });
      listeners.set(type, list);
    },
    removeEventListener(type, fn, opts) {
      const list = listeners.get(type) || [];
      const idx = list.findIndex((r) => r.fn === fn && r.opts === opts);
      if (idx >= 0) list.splice(idx, 1);
      listeners.set(type, list);
    },
    _listenerCount(type) {
      return (listeners.get(type) || []).length;
    }
  };
  return el;
}

function makeVec3(x = 0, y = 0, z = 0) {
  return {
    x, y, z,
    set(nx, ny, nz) { this.x = nx; this.y = ny; this.z = nz; return this; },
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; },
    clone() { return makeVec3(this.x, this.y, this.z); },
    applyMatrix4() { return this; },
    distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
  };
}

function makeGroup(name = "") {
  const g = {
    name,
    visible: true,
    children: [],
    parent: null,
    userData: {},
    position: makeVec3(),
    rotation: makeVec3(),
    scale: { x: 1, y: 1, z: 1, setScalar(s) { this.x = this.y = this.z = s; } },
    matrix: { clone() { return { makeScale() {}, setPosition() {} }; } },
    add(ch) {
      if (ch.parent && ch.parent.children) {
        const i = ch.parent.children.indexOf(ch);
        if (i >= 0) ch.parent.children.splice(i, 1);
      }
      ch.parent = g;
      g.children.push(ch);
      return g;
    },
    remove(ch) {
      const i = g.children.indexOf(ch);
      if (i >= 0) g.children.splice(i, 1);
      ch.parent = null;
      return g;
    },
    traverse(fn) {
      fn(g);
      for (const ch of g.children.slice()) {
        if (ch.traverse) ch.traverse(fn);
        else fn(ch);
      }
    },
    getObjectByName(n) {
      if (g.name === n) return g;
      for (const ch of g.children) {
        if (ch.getObjectByName) {
          const hit = ch.getObjectByName(n);
          if (hit) return hit;
        } else if (ch.name === n) {
          return ch;
        }
      }
      return null;
    },
    updateWorldMatrix() {},
    getWorldPosition(out) { return out.copy(g.position); }
  };
  return g;
}

function makeMesh(geo, mat) {
  const m = makeGroup("mesh");
  m.isMesh = true;
  m.geometry = geo;
  m.material = mat;
  return m;
}

function makeColor(hex = 0xffffff) {
  return { hex, setHex(h) { this.hex = h; return this; } };
}

function makeTestEnv({ withCACore = true, reduceMotion = false, muted = false } = {}) {
  const timers = { nextId: 1, intervals: new Map(), timeouts: new Map(), rafs: new Map(), clearedIntervals: 0, clearedTimeouts: 0, cancelledRafs: 0 };
  const body = makeFakeElement("body");
  const head = makeFakeElement("head");
  const actBtn = makeFakeElement("button");
  actBtn.id = "act";
  const byId = new Map([["act", actBtn]]);
  const docListeners = new Map();

  const doc = {
    hidden: false,
    body,
    head,
    createElement(tag) { return makeFakeElement(tag); },
    getElementById(id) { return byId.get(id) || null; },
    addEventListener(type, fn, opts) {
      const list = docListeners.get(type) || [];
      list.push({ fn, opts });
      docListeners.set(type, list);
    },
    removeEventListener(type, fn, opts) {
      const list = docListeners.get(type) || [];
      const idx = list.findIndex((r) => r.fn === fn && r.opts === opts);
      if (idx >= 0) list.splice(idx, 1);
      docListeners.set(type, list);
    },
    _listenerCount(type) {
      return (docListeners.get(type) || []).length;
    }
  };

  const scene = makeGroup("scene");
  const doorMesh = makeGroup("monument-door-host");
  doorMesh.userData.monumentId = "test-mon";
  scene.add(doorMesh);

  const captain = makeGroup("captain");
  captain.position.set(0, 0, 1.6);

  const camera = {
    position: makeVec3(0, 5, 10),
    near: 0.12,
    fov: 55,
    lookAt() {},
    updateProjectionMatrix() {}
  };

  const renderer = {
    toneMapping: 0,
    toneMappingExposure: 1.0,
    outputColorSpace: "",
    render() {}
  };

  const CA = {
    scene,
    captain,
    camera,
    renderer,
    walkCircles: [],
    state() { return { v51: { notes: {} }, monuments: {} }; },
    save() {},
    setCam() {},
    snapCamera() {},
    sfx: { coin() {} },
    toast() {}
  };

  const K = {
    Group: class { constructor() { return makeGroup(); } },
    Vector3: class { constructor(x, y, z) { return makeVec3(x, y, z); } },
    Box: class { constructor() { this.disposeCount = 0; this.computeBoundingSphere = () => {}; this.dispose = () => { this.disposeCount++; }; } },
    Plane: class { constructor() { this.disposeCount = 0; this.dispose = () => { this.disposeCount++; }; } },
    Circle: class { constructor(r) { this.radius = r; this.disposeCount = 0; this.computeBoundingSphere = () => {}; this.dispose = () => { this.disposeCount++; }; } },
    Basic: class { constructor(p = {}) { Object.assign(this, p); this.color = makeColor(p.color); this.disposeCount = 0; this.dispose = () => { this.disposeCount++; }; } },
    Lambert: class { constructor(p = {}) { Object.assign(this, p); this.color = makeColor(p.color); this.disposeCount = 0; this.dispose = () => { this.disposeCount++; }; } },
    Mesh: class { constructor(g, m) { return makeMesh(g, m); } },
    Instanced: class { constructor(g, m, n) { const obj = makeMesh(g, m); obj.isInstancedMesh = true; obj.count = n; obj.instanceMatrix = { needsUpdate: false }; obj.setMatrixAt = () => {}; obj.dispose = () => {}; return obj; } },
    PointLight: class { constructor(c, i, d, decay) { this.isLight = true; this.color = c; this.intensity = i; this.distance = d; this.decay = decay; this.position = makeVec3(); } }
  };
  CA.gfxKit = K;

  const THREE = {
    HemisphereLight: class { constructor(s, g, i) { this.isLight = true; this.sky = s; this.ground = g; this.intensity = i; this.position = makeVec3(); } },
    DirectionalLight: class { constructor(c, i) { this.isLight = true; this.color = c; this.intensity = i; this.position = makeVec3(); this.target = makeGroup("target"); } },
    BufferGeometry: class { constructor() { this.attributes = {}; this.disposeCount = 0; } setAttribute(k, v) { this.attributes[k] = v; } dispose() { this.disposeCount++; } },
    Float32BufferAttribute: class { constructor(arr, itemSize) { this.array = arr; this.itemSize = itemSize; this.needsUpdate = false; } },
    PointsMaterial: class { constructor(p = {}) { Object.assign(this, p); this.disposeCount = 0; } dispose() { this.disposeCount++; } },
    Points: class { constructor(g, m) { const obj = makeGroup("points"); obj.isPoints = true; obj.geometry = g; obj.material = m; return obj; } }
  };

  const win = {
    CaptainAdventure: CA,
    THREE,
    document: doc,
    __videoPause: false,
    CAReduceMotion: reduceMotion,
    CASfx: { muted: () => muted },
    matchMedia: () => ({ matches: reduceMotion }),
    performance: { now: () => 1234.5 },
    setInterval(fn) {
      const id = timers.nextId++;
      timers.intervals.set(id, fn);
      return id;
    },
    clearInterval(id) {
      if (timers.intervals.delete(id)) timers.clearedIntervals++;
    },
    setTimeout(fn) {
      const id = timers.nextId++;
      timers.timeouts.set(id, fn);
      return id;
    },
    clearTimeout(id) {
      if (timers.timeouts.delete(id)) timers.clearedTimeouts++;
    },
    requestAnimationFrame(fn) {
      const id = timers.nextId++;
      timers.rafs.set(id, fn);
      return id;
    },
    cancelAnimationFrame(id) {
      if (timers.rafs.delete(id)) timers.cancelledRafs++;
    },
    _listeners: new Map(),
    addEventListener(type, fn) {
      if (!this._listeners.has(type)) this._listeners.set(type, []);
      this._listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = this._listeners.get(type);
      if (!list) return;
      this._listeners.set(type, list.filter((x) => x !== fn));
    },
    _listenerCount(type) {
      return (this._listeners.get(type) || []).length;
    },
    console
  };
  win.window = win;

  const ctx = vm.createContext(win);
  ctx.setInterval = win.setInterval;
  ctx.clearInterval = win.clearInterval;
  ctx.setTimeout = win.setTimeout;
  ctx.clearTimeout = win.clearTimeout;
  ctx.requestAnimationFrame = win.requestAnimationFrame;
  ctx.cancelAnimationFrame = win.cancelAnimationFrame;

  if (withCACore) {
    vm.runInContext(caCoreSrc, ctx, { filename: "ca-core.js" });
  }
  vm.runInContext(interiorRoomSrc, ctx, { filename: "interior-room.js" });
  vm.runInContext(roomRuntimeSrc, ctx, { filename: "room-runtime.js" });

  return { win, ctx, doc, actBtn, scene, captain, camera, renderer, K, THREE, timers };
}

test("Zero WebGPU APIs across migrated interior files", () => {
  for (const [name, src] of [
    ["interior-room.js", interiorRoomSrc],
    ["room-runtime.js", roomRuntimeSrc],
    ["harbor-lodge-interior.js", harborLodgeIntSrc]
  ]) {
    assert.ok(!/\bnavigator\.gpu\b/.test(src), `${name} references navigator.gpu`);
    assert.ok(!/\bWebGPURenderer\b/.test(src), `${name} references WebGPURenderer`);
    assert.ok(!/\bGPUBuffer\b/.test(src), `${name} references GPUBuffer`);
    assert.ok(!/\bWGSL\b/.test(src), `${name} references WGSL`);
  }
});

test("CA_LAYOUT and JOH-59 coords remain untouched in repo", () => {
  const layoutSrc = fs.readFileSync(path.join(rootDir, "layout.js"), "utf8");
  assert.ok(layoutSrc.includes("CA_LAYOUT") && layoutSrc.includes("ver: 5") && layoutSrc.includes("ringSpread = 1.28"), "CA_LAYOUT v5 constants missing in layout.js");
  const phSrc = fs.readFileSync(path.join(rootDir, "pearl-harbor-island.js"), "utf8");
  assert.ok(phSrc.includes("420") && phSrc.includes("210"), "Pearl Harbor JOH-59 coords missing in pearl-harbor-island.js");
  assert.ok(harborLodgeIntSrc.includes("ORIGIN"), "harbor-lodge-interior.js ORIGIN must stay intact");
});

test("disposeSharedChildren: true documented in interior migrations", () => {
  assert.ok(roomRuntimeSrc.includes("disposeSharedChildren: true"), "room-runtime.js missing disposeSharedChildren: true");
  assert.ok(harborLodgeIntSrc.includes("disposeSharedChildren: true"), "harbor-lodge-interior.js missing disposeSharedChildren: true");
});

test("interior-room.js: exit sightline polish, reduced-motion pulseMarker, holdTimer stop & dispose", () => {
  const env = makeTestEnv({ withCACore: true, reduceMotion: true });
  const IR = env.win.InteriorRoom;
  assert.equal(IR.usesCACore(), true);
  assert.equal(IR.isReducedMotion(), true);
  assert.equal(IR.isMotionPaused(), true);

  const parent = makeGroup("parent");
  const exitM = IR.marker(env.K, parent, 0, 0.06, 5, 0x7dff9b, { kind: "out" });
  const clueM = IR.marker(env.K, parent, 2, 0.06, 0, 0xffd23f);
  assert.equal(exitM.name, "room-marker-exit");
  assert.equal(exitM.geometry.radius, 0.94);
  assert.equal(exitM.material.opacity, 0.72);
  assert.equal(exitM.userData.isExitMarker, 1);
  assert.equal(clueM.geometry.radius, 0.85);
  assert.equal(clueM.material.opacity, 0.55);

  IR.pulseMarker(clueM, 1000, false);
  assert.equal(clueM.scale.x, 1.0, "reduced motion must freeze marker scale");
  assert.equal(clueM.material.opacity, 0.62);

  IR.hold({ name: "t", minX: -5, maxX: 5, minZ: -5, maxZ: 5 });
  assert.equal(env.timers.intervals.size, 1, "hold should start 1 interval");
  IR.rest();
  assert.equal(env.timers.intervals.size, 0, "rest() must stop holdTimer");

  IR.hold({ name: "t", minX: -5, maxX: 5, minZ: -5, maxZ: 5 });
  IR.dispose();
  assert.equal(env.timers.intervals.size, 0, "dispose() must clear holdTimer");
});

test("room-runtime.js: full CACore lifecycle, warmth lift, dust motes, pause/resume, double-dispose", () => {
  const env = makeTestEnv({ withCACore: true, reduceMotion: false, muted: true });
  let sharedChildGeoDisposed = 0;
  let sharedChildMatDisposed = 0;

  const mod = env.win.makeRoomModule(
    {
      id: "phase2test",
      monumentId: "test-mon",
      title: "Test Hall",
      guideName: "Guide",
      passage: "Test passage",
      ox: 5000, oz: 5000, width: 12, depth: 12, height: 6,
      questions: [],
      build({ room, addSpot }) {
        const sharedGrp = makeGroup("shared-exhibit");
        sharedGrp.userData.shared = true;
        const g = { computeBoundingSphere() {}, dispose() { sharedChildGeoDisposed++; } };
        const m = { dispose() { sharedChildMatDisposed++; } };
        sharedGrp.add(makeMesh(g, m));
        room.add(sharedGrp);
        addSpot("out", 0, 4, "E · Exit");
        addSpot("clue1", 2, 0, "E · Clue", () => {}, "c1");
        return null;
      }
    },
    { CA: env.win.CaptainAdventure, K: env.K, PAY_PERFECT: 10, PAY_RETRY: 5, state: env.win.CaptainAdventure.state, award() {}, esc: (s) => s }
  );

  assert.equal(mod.usesCACore(), true);
  assert.equal(mod.isMuted(), true);
  assert.equal(env.doc._listenerCount("keydown"), 1);
  assert.equal(env.actBtn._listenerCount("click"), 1);

  // Trigger hidden tab waitReady guard — should NOT boot while hidden
  env.doc.hidden = true;
  const waitFn = Array.from(env.timers.intervals.values())[0];
  assert.ok(waitFn, "waitReady interval should be registered");
  waitFn();
  assert.equal(mod.spots.length, 0, "waitReady must skip boot while document.hidden");

  // Unhide and boot
  env.doc.hidden = false;
  waitFn();
  assert.equal(mod.spots.length, 2, "boot should populate spots");

  // Enter room and verify warmth lift
  assert.equal(mod.enter(), true);
  assert.equal(mod.inside(), true);
  assert.equal(env.renderer.toneMappingExposure, 1.18);
  const hemi = env.scene.getObjectByName("phase2test-p4-hemi");
  const key = env.scene.getObjectByName("phase2test-p4-key");
  assert.equal(hemi.intensity, 0.95);
  assert.equal(key.intensity, 1.05);
  const motes = env.scene.getObjectByName("phase2test-warm-motes");
  assert.ok(motes && motes.isPoints, "warm dust motes Points created");

  // Update moves dust motes when not reduced-motion
  const yBefore = motes.geometry.attributes.position.array[1];
  mod.update(0.016);
  const yAfter = motes.geometry.attributes.position.array[1];
  assert.notEqual(yBefore, yAfter, "dust motes should gently drift when motion allowed");

  // Pause & resume cancel/restart rAF cleanly
  assert.equal(env.timers.rafs.size, 1);
  mod.pause();
  assert.equal(env.timers.rafs.size, 0, "pause must cancel active rAF");
  assert.equal(mod.resume(), true);
  assert.equal(env.timers.rafs.size, 1, "resume must restart rAF");

  // Dispose cleans everything including shared-group children and is idempotent
  assert.equal(mod.dispose(), true);
  assert.equal(sharedChildGeoDisposed, 1, "disposeSharedChildren: true must dispose child geometry");
  assert.equal(sharedChildMatDisposed, 1, "disposeSharedChildren: true must dispose child material");
  assert.equal(env.doc._listenerCount("keydown"), 0);
  assert.equal(env.actBtn._listenerCount("click"), 0);
  assert.equal(env.timers.rafs.size, 0);
  assert.equal(env.timers.intervals.size, 0);
  assert.equal(mod.dispose(), false, "second dispose must be idempotent no-op");
  assert.equal(mod.resume(), false, "resume after dispose must return false");
});

test("room-runtime.js: safe fallback WITHOUT CACore + reduced motion freezes motes", () => {
  const env = makeTestEnv({ withCACore: false, reduceMotion: true, muted: false });
  const mod = env.win.makeRoomModule(
    {
      id: "fallbacktest",
      monumentId: "test-mon",
      title: "Fallback Hall",
      guideName: "Guide",
      passage: "Test",
      ox: 6000, oz: 6000, width: 10, depth: 10, height: 6,
      questions: [],
      build({ addSpot }) {
        addSpot("out", 0, 3, "E · Exit");
        return null;
      }
    },
    { CA: env.win.CaptainAdventure, K: env.K, PAY_PERFECT: 10, PAY_RETRY: 5, state: env.win.CaptainAdventure.state, award() {}, esc: (s) => s }
  );

  assert.equal(mod.usesCACore(), false);
  assert.equal(mod.isReducedMotion(), true);
  assert.equal(mod.isMotionPaused(), true);
  assert.equal(mod.isMuted(), false);

  const waitFn = Array.from(env.timers.intervals.values())[0];
  waitFn();
  assert.equal(mod.enter(), true);
  const motes = env.scene.getObjectByName("fallbacktest-warm-motes");
  const yBefore = motes.geometry.attributes.position.array[1];
  mod.update(0.016);
  assert.equal(motes.geometry.attributes.position.array[1], yBefore, "reduced motion must freeze dust motes");

  assert.equal(mod.dispose(), true);
  assert.equal(mod.dispose(), false);
  assert.equal(env.doc._listenerCount("keydown"), 0);
  assert.equal(env.timers.intervals.size, 0);
  assert.equal(env.timers.rafs.size, 0);
});

test("harbor-lodge-interior.js: source-level CACore lifecycle, warmth lift, and idempotent dispose", () => {
  assert.ok(harborLodgeIntSrc.includes("core.createRegistry"), "must use CACore.createRegistry");
  assert.ok(harborLodgeIntSrc.includes("core.disposeObjectGpu"), "must use CACore.disposeObjectGpu");
  assert.ok(harborLodgeIntSrc.includes("clampDt(dt"), "must clamp dt");
  assert.ok(harborLodgeIntSrc.includes("isMotionPaused()"), "must check motionPaused");
  assert.ok(harborLodgeIntSrc.includes("if (!isMuted()) CA.sfx"), "must gate coin sfx with isMuted()");
  assert.ok(harborLodgeIntSrc.includes("2.95") && harborLodgeIntSrc.includes("1.35"), "warmth lift applied to roomLight and warmFill");
  assert.ok(harborLodgeIntSrc.includes("function pause()") && harborLodgeIntSrc.includes("function resume()") && harborLodgeIntSrc.includes("function dispose()"), "pause/resume/dispose API exported");
});

test("harbor-lodge-interior.js: Phase 1D portrait framing, >=44px wrapping bar, pagehide/pageshow, and fallback dispose", () => {
  assert.ok(harborLodgeIntSrc.includes("const MAX_DT = 0.05;"), "explicit MAX_DT constant defined");
  assert.ok(harborLodgeIntSrc.includes("clampDt(dt != null ? dt : 0.016, MAX_DT)"), "passes explicit MAX_DT to clampDt");
  assert.ok(harborLodgeIntSrc.includes("flex-wrap:wrap"), "bottom room bar wraps on narrow screens");
  assert.ok(harborLodgeIntSrc.includes("min-height:44px;min-width:44px"), "room bar buttons meet >=44x44 touch target");
  assert.ok(harborLodgeIntSrc.includes("isNarrowViewport()"), "compact narrow-phone room bar layout helper present");
  assert.ok(harborLodgeIntSrc.includes("Math.min(76, CAM_FOV + t * 18)"), "portrait framing adapts FOV smoothly for 390x844");
  assert.ok(harborLodgeIntSrc.includes("flameTime += stepDt"), "flame clock uses accumulated stepDt so pagehide freezes it cleanly");
  assert.ok(harborLodgeIntSrc.includes("pagehide") && harborLodgeIntSrc.includes("pageshow") && harborLodgeIntSrc.includes("pageHiddenPaused"), "pagehide/pageshow pause & resume guarded by pageHiddenPaused");
  assert.ok(harborLodgeIntSrc.includes("disposeObjectGpuFallback"), "deduped GPU dispose fallback when CACore is absent");
  assert.ok(harborLodgeIntSrc.includes("Temporary exit back to the outdoor dock"), "leave() vs dispose() contract documented");
});

test("room-runtime.js: pagehide/pageshow pauses & resumes motes without overriding manual pause or duplicating rAF", () => {
  const env = makeTestEnv({ withCACore: true, reduceMotion: false, muted: false });
  const mod = env.win.makeRoomModule(
    {
      id: "rushmoretest",
      monumentId: "test-mon",
      title: "Rushmore Hall",
      guideName: "Guide",
      passage: "Test",
      ox: 7000, oz: 7000, width: 10, depth: 10, height: 6,
      questions: [],
      build({ addSpot }) {
        addSpot("out", 0, 3, "E · Exit");
        return null;
      }
    },
    { CA: env.win.CaptainAdventure, K: env.K, PAY_PERFECT: 10, PAY_RETRY: 5, state: env.win.CaptainAdventure.state, award() {}, esc: (s) => s }
  );
  const waitFn = Array.from(env.timers.intervals.values())[0];
  waitFn();
  assert.equal(mod.enter(), true);
  assert.equal(env.timers.rafs.size, 1, "active rAF before pagehide");

  const pagehideHandlers = env.win._listeners.get("pagehide") || [];
  const pageshowHandlers = env.win._listeners.get("pageshow") || [];
  assert.equal(pagehideHandlers.length, 1, "room-runtime registers pagehide listener");
  assert.equal(pageshowHandlers.length, 1, "room-runtime registers pageshow listener");

  // pagehide pauses rAF
  pagehideHandlers[0]();
  assert.equal(env.timers.rafs.size, 0, "pagehide cancels rAF");
  // pageshow resumes with exactly 1 rAF
  pageshowHandlers[0]();
  pageshowHandlers[0]();
  assert.equal(env.timers.rafs.size, 1, "pageshow resumes without duplicate rAFs");

  // Manual pause is NOT overridden by pagehide/pageshow
  mod.pause();
  pagehideHandlers[0]();
  pageshowHandlers[0]();
  assert.equal(env.timers.rafs.size, 0, "pageshow must not resume a manually paused room");

  assert.equal(mod.dispose(), true);
  assert.equal(env.win._listenerCount("pagehide"), 0, "dispose removes pagehide listener");
  assert.equal(env.win._listenerCount("pageshow"), 0, "dispose removes pageshow listener");
});

test("monuments.js / liberty-interior.js / arch-interior.js: CACore migration, #fff3dc warmth, 1-draw motes & exit marker", () => {
  const monSrc = fs.readFileSync(path.join(rootDir, "monuments.js"), "utf8");
  const libSrc = fs.readFileSync(path.join(rootDir, "liberty-interior.js"), "utf8");
  const archSrc = fs.readFileSync(path.join(rootDir, "arch-interior.js"), "utf8");

  assert.ok(monSrc.includes("const MAX_DT = 0.1;"), "monuments.js defines explicit MAX_DT");
  assert.ok(monSrc.includes("core.createRegistry"), "monuments.js uses CACore.createRegistry");
  assert.ok(monSrc.includes("core.disposeObjectGpu"), "monuments.js uses CACore.disposeObjectGpu");
  assert.ok(monSrc.includes("usesCACore: () => !!core"), "monuments.js exports usesCACore()");
  assert.ok(monSrc.includes("mon-warm-motes"), "monuments.js adds 1-draw dust motes");
  assert.ok(monSrc.includes("mon-exit-marker"), "monuments.js polishes Exit marker readability");
  assert.ok(monSrc.includes("HemisphereLight(0xfff3dc"), "Washington hemi warmed to #fff3dc");
  assert.ok(libSrc.includes("HemisphereLight(0xfff3dc"), "Liberty hemi warmed to #fff3dc");
  assert.ok(archSrc.includes("HemisphereLight(0xfff3dc"), "Arch hemi warmed to #fff3dc");
});

test("Phase 2.2: Harbor Lodge max-content landscape guard (<1080px regression), room icons, active indicator & getDebugState", () => {
  // Landscape #lodge-room-bar must keep width:max-content; max-width:96vw (no fixed cap < 1080px)
  assert.ok(harborLodgeIntSrc.includes("width:max-content;max-width:96vw"), "initial bar CSS keeps max-content + 96vw");
  assert.ok(harborLodgeIntSrc.includes('narrow ? "calc(100vw - 12px)" : "max-content"'), "landscape renderBar keeps max-content");
  const fixedBarCap = harborLodgeIntSrc.match(/lodge-room-bar[\s\S]{0,400}(?:max-width|width)\s*:\s*(\d+)px/i);
  assert.ok(!fixedBarCap || Number(fixedBarCap[1]) >= 1080, "lodge-room-bar must not have a fixed pixel cap < 1080px");
  // Room icons + reduced-motion-safe active indicator
  assert.ok(harborLodgeIntSrc.includes("icon:") && harborLodgeIntSrc.includes("aria-pressed"), "room icons and aria-pressed active indicator present");
  assert.ok(harborLodgeIntSrc.includes("translateY(-2px)") && harborLodgeIntSrc.includes("isReducedMotion()"), "active-room bounce is gated by isReducedMotion()");
  // Unified accumulated clock debug getter
  assert.ok(harborLodgeIntSrc.includes("getDebugState:") && harborLodgeIntSrc.includes("flameUTime"), "HarborLodgeInterior exposes getDebugState() with flameTime/flameUTime");
});

test("Phase 2.2: Washington spawn ease, warmer motes, __monErr counter & Liberty lantern pool + motes", () => {
  const monSrc = fs.readFileSync(path.join(rootDir, "monuments.js"), "utf8");
  const libSrc = fs.readFileSync(path.join(rootDir, "liberty-interior.js"), "utf8");

  // Washington getDebugState, spawn camera ease, error counter, warmer/larger motes
  assert.ok(monSrc.includes("getDebugState:") && monSrc.includes("moteY0") && monSrc.includes("monErrCount"), "monuments.js exposes getDebugState() with moteY0 and monErrCount");
  assert.ok(monSrc.includes("spawnCamT") && monSrc.includes("stepDt / 0.8"), "Washington spawn camera eases over ~0.8s");
  assert.ok(monSrc.includes("spawnCamT = isMotionPaused() ? 1 : 0"), "Washington spawn camera skips straight to final under reduced motion");
  assert.ok(monSrc.includes("window.__monErrCount = monErrCount"), "monuments.js surfaces error count on window.__monErrCount");
  assert.ok(monSrc.includes('console.warn("monuments:frame", err)'), "monuments.js logs frame errors instead of swallowing silently");
  assert.ok(monSrc.includes("0xffd98a") && monSrc.includes("size: 0.14"), "Washington dust motes warmed and enlarged");

  // Liberty warm lantern pool + 1-draw dust motes
  assert.ok(libSrc.includes("lib-lantern-pool"), "Liberty lobby adds warm lantern accent pool");
  assert.ok(libSrc.includes("lib-warm-motes"), "Liberty lobby adds 1-draw warm dust motes");
  assert.ok(libSrc.includes("libDustTime += stepDt"), "Liberty motes driven by accumulated clock");
  assert.ok(libSrc.includes("getDebugState:") && libSrc.includes("libDustTime"), "LibertyInterior exposes getDebugState()");
});

test("room-runtime.js: Rushmore key light uses the actual Rushmore room configuration", () => {
  const landmarks = fs.readFileSync(path.join(rootDir, "landmarks-v2.js"), "utf8");
  const block = landmarks.slice(landmarks.indexOf("window.RushmoreInterior = makeRoomModule("));
  const id = block.match(/\bid: "([^"]+)"/)[1];
  const monumentId = block.match(/\bmonumentId: "([^"]+)"/)[1];
  assert.equal(id, "rush");
  assert.equal(monumentId, "rushmore");
  for (const [roomId, mon, expected] of [
    [id, monumentId, [10, 11, 5]],
    ["alias", "rushmore", [10, 11, 5]],
    ["rush", "test-mon", [10, 11, 5]],
    ["bell", "bell", [7, 13, 8]]
  ]) {
    const env = makeTestEnv({ withCACore: true, reduceMotion: true, muted: true });
    env.scene.getObjectByName("monument-door-host").userData.monumentId = mon;
    const mod = env.win.makeRoomModule(
      { id: roomId, monumentId: mon, title: "Test Hall", guideName: "Guide", passage: "Test",
        ox: 5000, oz: 5000, width: 12, depth: 12, height: 6, questions: [], build() { return null; } },
      { CA: env.win.CaptainAdventure, K: env.K, PAY_PERFECT: 10, PAY_RETRY: 5, state: env.win.CaptainAdventure.state, award() {}, esc: (s) => s }
    );
    for (const fn of env.timers.intervals.values()) fn();
    assert.equal(mod.enter(), true);
    const key = env.scene.getObjectByName(roomId + "-p4-key");
    assert.ok(key, roomId + " key light exists");
    assert.deepEqual([key.position.x, key.position.y, key.position.z], expected, roomId + " key light position");
    mod.exit();
    mod.dispose();
  }
});

console.log(`\nALL ${passed}/${passed} CA PHASE 2 INTERIORS CHECKS PASSED.`);
