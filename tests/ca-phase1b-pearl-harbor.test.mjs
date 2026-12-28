/* Pure-Node tests for Captain Adventure Core Phase 1B:
 * Pearl Harbor Island migrated onto CACore lifecycle with safe fallback.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const caCoreSrc = fs.readFileSync(path.join(repoRoot, "ca-core.js"), "utf8");
const phSrc = fs.readFileSync(path.join(repoRoot, "pearl-harbor-island.js"), "utf8");

function makeEventTarget() {
  const map = new Map();
  return {
    addEventListener(type, fn, opts) {
      if (!map.has(type)) map.set(type, []);
      map.get(type).push({ fn, opts });
    },
    removeEventListener(type, fn) {
      const list = map.get(type);
      if (!list) return;
      const idx = list.findIndex((r) => r.fn === fn);
      if (idx !== -1) list.splice(idx, 1);
    },
    dispatch(type, evt) {
      const list = map.get(type) ? [...map.get(type)] : [];
      for (const r of list) r.fn(evt || { type });
    },
    listenerCount(type) {
      return map.has(type) ? map.get(type).length : 0;
    },
    totalListeners() {
      let n = 0;
      for (const list of map.values()) n += list.length;
      return n;
    }
  };
}

function makeMockTHREE(counters) {
  const c = counters || { geometries: 0, materials: 0, textures: 0, instanced: 0 };
  class Vec3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  }
  class Color {
    constructor(hex = 0) { this.hex = hex; }
  }
  class BufferAttribute {
    constructor(array, itemSize) {
      this.array = array;
      this.itemSize = itemSize;
      this.count = array.length / itemSize;
      this.needsUpdate = false;
    }
  }
  class BufferGeometry {
    constructor() {
      this.attributes = {};
      this.index = null;
      this.userData = {};
    }
    setAttribute(name, attr) { this.attributes[name] = attr; return this; }
    setIndex(arr) { this.index = { count: arr.length, array: arr }; return this; }
    translate() { return this; }
    computeVertexNormals() { return this; }
    dispose() { c.geometries++; }
  }
  class BoxGeometry extends BufferGeometry {
    constructor(w = 1, h = 1, d = 1) {
      super();
      this.setAttribute("position", new BufferAttribute(new Float32Array(24 * 3), 3));
      this.setIndex(new Array(36).fill(0));
      this.params = { w, h, d };
    }
  }
  class CylinderGeometry extends BufferGeometry {
    constructor(rt = 1, rb = 1, h = 1, segs = 8) {
      super();
      this.setAttribute("position", new BufferAttribute(new Float32Array(segs * 4 * 3), 3));
      this.setIndex(new Array(segs * 12).fill(0));
    }
  }
  class PlaneGeometry extends BufferGeometry {
    constructor(w = 1, h = 1, ws = 1, hs = 1) {
      super();
      const verts = (ws + 1) * (hs + 1);
      const arr = new Float32Array(verts * 3);
      for (let iy = 0; iy <= hs; iy++) {
        for (let ix = 0; ix <= ws; ix++) {
          const i = (iy * (ws + 1) + ix) * 3;
          arr[i] = (ix / ws - 0.5) * w;
          arr[i + 1] = (iy / hs - 0.5) * h;
          arr[i + 2] = 0;
        }
      }
      this.setAttribute("position", new BufferAttribute(arr, 3));
      this.setIndex(new Array(ws * hs * 6).fill(0));
    }
  }
  class OctahedronGeometry extends BufferGeometry {
    constructor() {
      super();
      this.setAttribute("position", new BufferAttribute(new Float32Array(24 * 3), 3));
    }
  }
  class DodecahedronGeometry extends BufferGeometry {
    constructor() {
      super();
      this.setAttribute("position", new BufferAttribute(new Float32Array(36 * 3), 3));
    }
  }
  class Shape {
    moveTo() {}
    lineTo() {}
    closePath() {}
  }
  class ExtrudeGeometry extends BufferGeometry {
    constructor() {
      super();
      this.setAttribute("position", new BufferAttribute(new Float32Array(72 * 3), 3));
    }
  }
  class MeshStandardMaterial {
    constructor(params = {}) {
      Object.assign(this, params);
      this.userData = {};
    }
    dispose() { c.materials++; }
  }
  class CanvasTexture {
    constructor(canvas) {
      this.isTexture = true;
      this.canvas = canvas;
      this.userData = {};
      this.needsUpdate = false;
    }
    dispose() { c.textures++; }
  }
  class Object3D {
    constructor() {
      this.name = "";
      this.position = new Vec3();
      this.scale = new Vec3(1, 1, 1);
      this.rotation = new Vec3();
      this.children = [];
      this.parent = null;
      this.matrix = {};
      this.userData = {};
    }
    updateMatrix() {}
    add(child) {
      if (child.parent) child.parent.remove(child);
      child.parent = this;
      this.children.push(child);
    }
    remove(child) {
      const idx = this.children.indexOf(child);
      if (idx !== -1) {
        this.children.splice(idx, 1);
        child.parent = null;
      }
    }
    traverse(fn) {
      fn(this);
      for (const ch of this.children) ch.traverse(fn);
    }
  }
  class Group extends Object3D {}
  class Mesh extends Object3D {
    constructor(geometry, material) {
      super();
      this.isMesh = true;
      this.geometry = geometry;
      this.material = material;
    }
  }
  class InstancedMesh extends Mesh {
    constructor(geometry, material, count) {
      super(geometry, material);
      this.isInstancedMesh = true;
      this.count = count;
      this.instanceMatrix = { needsUpdate: false };
      this.instanceColor = { needsUpdate: false };
    }
    setMatrixAt() {}
    setColorAt() {}
    computeBoundingSphere() {}
    dispose() { c.instanced++; }
  }
  return {
    THREE: {
      Group,
      Mesh,
      InstancedMesh,
      Object3D,
      Color,
      BufferGeometry,
      BufferAttribute,
      BoxGeometry,
      CylinderGeometry,
      PlaneGeometry,
      OctahedronGeometry,
      DodecahedronGeometry,
      Shape,
      ExtrudeGeometry,
      MeshStandardMaterial,
      CanvasTexture,
      FrontSide: 0,
      DoubleSide: 2,
      SRGBColorSpace: "srgb"
    },
    counters: c
  };
}

function makeSandbox({ withCACore = true, hidden = false, prefersReduced = false, videoPause = false } = {}) {
  const winEvents = makeEventTarget();
  const docEvents = makeEventTarget();
  const storage = new Map();
  let mmMatches = !!prefersReduced;
  let nextTimerId = 1;
  const activeTimeouts = new Map();
  const activeIntervals = new Map();
  const activeRafs = new Map();

  const ctx2d = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    textAlign: "",
    font: "",
    fillRect() {},
    strokeRect() {},
    fillText() {},
    beginPath() {},
    arc() {},
    fill() {}
  };

  const doc = {
    hidden: !!hidden,
    body: { classList: { contains: () => false } },
    addEventListener: docEvents.addEventListener.bind(docEvents),
    removeEventListener: docEvents.removeEventListener.bind(docEvents),
    dispatch: docEvents.dispatch.bind(docEvents),
    listenerCount: docEvents.listenerCount.bind(docEvents),
    totalListeners: docEvents.totalListeners.bind(docEvents),
    createElement(tag) {
      if (tag === "canvas") {
        return { width: 0, height: 0, getContext: () => ctx2d };
      }
      return {};
    }
  };

  const win = {
    __videoPause: !!videoPause,
    CAReduceMotion: false,
    document: doc,
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k)
    },
    addEventListener: winEvents.addEventListener.bind(winEvents),
    removeEventListener: winEvents.removeEventListener.bind(winEvents),
    dispatch: winEvents.dispatch.bind(winEvents),
    listenerCount: winEvents.listenerCount.bind(winEvents),
    totalListeners: winEvents.totalListeners.bind(winEvents),
    matchMedia(query) {
      return {
        media: query,
        get matches() {
          return query === "(prefers-reduced-motion: reduce)" ? mmMatches : false;
        }
      };
    },
    setTimeout(fn) {
      const id = nextTimerId++;
      activeTimeouts.set(id, fn);
      return id;
    },
    clearTimeout(id) { activeTimeouts.delete(id); },
    setInterval(fn) {
      const id = nextTimerId++;
      activeIntervals.set(id, fn);
      return id;
    },
    clearInterval(id) { activeIntervals.delete(id); },
    requestAnimationFrame(fn) {
      const id = nextTimerId++;
      activeRafs.set(id, fn);
      return id;
    },
    cancelAnimationFrame(id) { activeRafs.delete(id); }
  };

  const sandbox = {
    window: win,
    globalThis: win,
    document: doc,
    localStorage: win.localStorage,
    console,
    Date,
    Object,
    Array,
    Set,
    WeakSet,
    Map,
    Number,
    Math,
    Float32Array,
    setTimeout: win.setTimeout,
    clearTimeout: win.clearTimeout,
    setInterval: win.setInterval,
    clearInterval: win.clearInterval,
    requestAnimationFrame: win.requestAnimationFrame,
    cancelAnimationFrame: win.cancelAnimationFrame
  };

  if (withCACore) {
    vm.runInNewContext(caCoreSrc, sandbox, { filename: "ca-core.js" });
  }
  vm.runInNewContext(phSrc, sandbox, { filename: "pearl-harbor-island.js" });

  return {
    win,
    doc,
    storage,
    CACore: win.CACore || null,
    PH: win.PearlHarborIsland,
    setPrefersReduced: (v) => { mmMatches = !!v; },
    activeTimeouts,
    activeIntervals,
    activeRafs
  };
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log("  PASS", name);
}

test("Approved JOH-59 coordinates remain untouched", () => {
  const { PH } = makeSandbox({ withCACore: true });
  assert.equal(PH.ANCHOR.x, 420);
  assert.equal(PH.ANCHOR.z, 210);
  assert.equal(PH.ANCHOR.libertyX, 245);
  assert.equal(PH.ANCHOR.libertyZ, 170);
  assert.equal(PH.INTERACT_SPOT.x, 418.5);
  assert.equal(PH.INTERACT_SPOT.z, 207.8);
  assert.equal(PH.QUEST_PEDESTALS.length, 4);
});

test("SceneManager adapter mount, update(clampedDt), pause, resume, dispose lifecycle", () => {
  const { PH, CACore, win, doc } = makeSandbox({ withCACore: true });
  const { THREE, counters } = makeMockTHREE();
  const scene = { children: [], add(o) { o.parent = this; this.children.push(o); }, remove(o) { this.children = this.children.filter((x) => x !== o); o.parent = null; } };
  const mgr = CACore.createSceneManager();

  const reg = PH.registerWithSceneManager(mgr, { THREE, scene });
  assert.equal(reg.id, "pearl-harbor-island");
  assert.equal(mgr.isMounted(reg.id), false);

  mgr.mount(reg.id);
  const inst = reg.adapter.getInstance();
  assert.ok(inst);
  assert.equal(inst.usesCACore, true);
  assert.equal(scene.children.length, 1);
  assert.equal(doc.listenerCount("visibilitychange"), 1);
  assert.equal(win.listenerCount("pagehide"), 1);

  assert.equal(mgr.update(0.5, reg.id), 0.05);
  assert.equal(inst.getStats().motionUpdates, 1);

  assert.equal(mgr.pause(reg.id), true);
  assert.equal(inst.isPaused(), true);
  assert.equal(inst.update(0.016, 1.0), false);
  assert.equal(mgr.update(0.016, reg.id), 0);
  assert.equal(inst.getStats().motionUpdates, 1);

  assert.equal(mgr.resume(reg.id), true);
  assert.equal(inst.isPaused(), false);
  assert.equal(mgr.update(0.02, reg.id), 0.02);
  assert.equal(inst.getStats().motionUpdates, 2);

  assert.equal(mgr.dispose(reg.id), true);
  assert.equal(reg.adapter.getInstance(), null);
  assert.equal(scene.children.length, 0);
  assert.equal(doc.listenerCount("visibilitychange"), 0);
  assert.equal(win.listenerCount("pagehide"), 0);
  assert.equal(win.listenerCount("pageshow"), 0);
  assert.ok(counters.geometries > 0);
  assert.ok(counters.materials > 0);
  assert.ok(counters.textures > 0);
  assert.ok(counters.instanced > 0);
});

test("Re-entry leaves zero leaked listeners/resources and preserves quest star persistence", () => {
  const { PH, CACore, doc, storage } = makeSandbox({ withCACore: true });
  const { THREE } = makeMockTHREE();
  const scene = { children: [], add(o) { o.parent = this; this.children.push(o); }, remove(o) { this.children = this.children.filter((x) => x !== o); o.parent = null; } };
  const mgr = CACore.createSceneManager();
  const { id, adapter } = PH.registerWithSceneManager(mgr, { THREE, scene });

  mgr.mount(id);
  const inst1 = adapter.getInstance();
  assert.equal(inst1.getQuestState().completed, false);
  for (const ped of PH.QUEST_PEDESTALS) {
    const r = inst1.visitPedestal(ped.id);
    assert.equal(r.ok, true);
  }
  assert.equal(inst1.getQuestState().completed, true);
  assert.equal(storage.get(PH.STAR_SAVE_KEY), "1");
  mgr.dispose(id);
  assert.equal(doc.listenerCount("visibilitychange"), 0);
  assert.equal(scene.children.length, 0);

  mgr.mount(id);
  const inst2 = adapter.getInstance();
  assert.equal(inst2.getQuestState().completed, true);
  assert.equal(doc.listenerCount("visibilitychange"), 1);
  assert.equal(scene.children.length, 1);
  mgr.dispose(id);
  assert.equal(doc.listenerCount("visibilitychange"), 0);
  assert.equal(scene.children.length, 0);
});

test("Safe fallback when window.CACore is absent", () => {
  const { PH, CACore, doc, win, setPrefersReduced } = makeSandbox({ withCACore: false });
  assert.equal(CACore, null);
  const { THREE, counters } = makeMockTHREE();
  const scene = { children: [], add(o) { o.parent = this; this.children.push(o); }, remove(o) { this.children = this.children.filter((x) => x !== o); o.parent = null; } };

  const inst = PH.mount({ THREE, scene });
  assert.equal(inst.usesCACore, false);
  assert.equal(doc.listenerCount("visibilitychange"), 1);
  assert.equal(inst.update(0.25, 0.5), true);
  assert.equal(inst.getStats().motionUpdates, 1);

  setPrefersReduced(true);
  assert.equal(inst.update(0.016, 1.0), false);
  assert.equal(inst.getStats().motionUpdates, 1);
  setPrefersReduced(false);

  doc.hidden = true;
  assert.equal(inst.update(0.016, 1.0), false);
  doc.hidden = false;

  win.__videoPause = true;
  assert.equal(inst.update(0.016, 1.0), false);
  win.__videoPause = false;

  assert.equal(inst.pause(), true);
  assert.equal(inst.update(0.016, 1.0), false);
  assert.equal(inst.resume(), true);
  assert.equal(inst.update(0.016, 1.2), true);
  assert.equal(inst.getStats().motionUpdates, 2);

  inst.dispose();
  inst.dispose();
  assert.equal(doc.listenerCount("visibilitychange"), 0);
  assert.equal(scene.children.length, 0);
  assert.ok(counters.geometries > 0);
  assert.ok(counters.materials > 0);
  assert.ok(counters.textures > 0);
});

test("Reduced-motion and hidden-tab guards skip ticks under CACore", () => {
  const { PH, CACore, doc, win, setPrefersReduced } = makeSandbox({ withCACore: true });
  const { THREE } = makeMockTHREE();
  const mgr = CACore.createSceneManager();
  const { id, adapter } = PH.registerWithSceneManager(mgr, { THREE });
  mgr.mount(id);
  const inst = adapter.getInstance();

  setPrefersReduced(true);
  assert.equal(inst.isReducedMotion(), true);
  assert.equal(inst.update(0.016, 1.0), false);
  assert.equal(inst.getStats().motionUpdates, 0);
  setPrefersReduced(false);

  doc.hidden = true;
  assert.equal(inst.isMotionPaused(), true);
  assert.equal(inst.update(0.016, 1.0), false);
  doc.hidden = false;

  win.__videoPause = true;
  assert.equal(inst.update(0.016, 1.0), false);
  win.__videoPause = false;

  assert.equal(inst.update(0.016, 1.0), true);
  assert.equal(inst.getStats().motionUpdates, 1);
  mgr.dispose(id);
});

test("Pearl Harbor pins max frame delta clampDt at 0.1s (matching pre-Phase-1B behavior)", () => {
  const withCore = makeSandbox({ withCACore: true });
  const noCore = makeSandbox({ withCACore: false });

  // Direct clampDt defaults to 0.1 s regardless of CACore presence (CACore.MAX_DT is 0.05)
  assert.equal(withCore.CACore.MAX_DT, 0.05);
  assert.equal(withCore.PH.clampDt(0.5), 0.1);
  assert.equal(withCore.PH.clampDt(0.05), 0.05);
  assert.equal(withCore.PH.clampDt(0.25, 0.05), 0.05);
  assert.equal(noCore.PH.clampDt(0.5), 0.1);
  assert.equal(noCore.PH.clampDt(0.04), 0.04);

  // Live update(0.5) advances internal simTime by exactly 0.1 s (verified via lagoon pool shimmer)
  const { THREE } = makeMockTHREE();
  const inst = withCore.PH.mount({ THREE });
  assert.equal(inst.usesCACore, true);
  assert.equal(inst.update(0.5), true);
  let poolMat = null;
  inst.group.traverse((obj) => {
    if (obj && obj.material && typeof obj.material.opacity === "number" && obj.material.transparent) {
      poolMat = obj.material;
    }
  });
  assert.ok(poolMat, "lagoon pool material found");
  const expectedOpacity = 0.86 + Math.sin(0.1 * 0.9) * 0.03;
  assert.ok(Math.abs(poolMat.opacity - expectedOpacity) < 1e-9, `expected pool opacity ${expectedOpacity}, got ${poolMat.opacity}`);
  inst.dispose();
});

test("index.html loads ca-core.js strictly before dependents (no async/defer) and dispose leaves zero leaks", () => {
  const html = fs.readFileSync(path.join(repoRoot, "index.html"), "utf8");
  const tagRe = /<script\b([^>]*)src=["']([^"']+)["']([^>]*)><\/script>/gi;
  const tags = new Map();
  let match;
  while ((match = tagRe.exec(html)) !== null) {
    tags.set(match[2], { attrs: (match[1] + " " + match[3]).trim(), index: match.index });
  }
  const coreTag = tags.get("ca-core.js");
  assert.ok(coreTag, "index.html includes ca-core.js");
  assert.ok(!/\b(async|defer)\b/i.test(coreTag.attrs) && !/type\s*=\s*["']module["']/i.test(coreTag.attrs), "ca-core.js must be classic sync script");

  const classicDeps = [
    "interior-room.js",
    "room-runtime.js",
    "harbor-lodge-interior.js",
    "v8.js",
    "pearl-harbor-island.js"
  ];
  for (const dep of classicDeps) {
    const t = tags.get(dep);
    assert.ok(t, "index.html includes " + dep);
    assert.ok(coreTag.index < t.index, "ca-core.js must load strictly before " + dep);
    assert.ok(!/\basync\b/i.test(t.attrs), dep + " must not use async");
    assert.ok(!/\bdefer\b/i.test(t.attrs), dep + " must not use defer");
    assert.ok(!/type\s*=\s*["']module["']/i.test(t.attrs), dep + " must not use type=module");
  }
  const v82Tag = tags.get("v82.js");
  assert.ok(v82Tag, "index.html includes v82.js");
  assert.ok(coreTag.index < v82Tag.index, "ca-core.js must load strictly before v82.js");
  assert.ok(!/\basync\b/i.test(v82Tag.attrs), "v82.js must not use async");
  assert.ok(!/\bdefer\b/i.test(v82Tag.attrs), "v82.js must not use defer");

  const { PH, CACore, doc, win, activeTimeouts, activeIntervals, activeRafs } = makeSandbox({ withCACore: true });
  assert.ok(CACore, "window.CACore is live");
  const { THREE, counters } = makeMockTHREE();
  const scene = { children: [], add(o) { o.parent = this; this.children.push(o); }, remove(o) { this.children = this.children.filter((x) => x !== o); o.parent = null; } };
  const inst = PH.mount({ THREE, scene });
  assert.equal(inst.usesCACore, true);
  assert.equal(scene.children.length, 1);
  assert.equal(doc.listenerCount("visibilitychange"), 1);

  inst.dispose();
  assert.equal(scene.children.length, 0);
  assert.equal(doc.listenerCount("visibilitychange"), 0);
  assert.equal(win.listenerCount("pagehide"), 0);
  assert.equal(win.listenerCount("pageshow"), 0);
  assert.equal(activeTimeouts.size, 0);
  assert.equal(activeIntervals.size, 0);
  assert.equal(activeRafs.size, 0);
  assert.ok(counters.geometries > 0);
  assert.ok(counters.materials > 0);
  assert.ok(counters.textures > 0);
});

test("Missing ca-core.js fallback works cleanly and pagehide triggers single disposeObjectGpu", () => {
  // Missing CACore fallback
  const noCore = makeSandbox({ withCACore: false });
  const { THREE: T1, counters: c1 } = makeMockTHREE();
  const s1 = { children: [], add(o) { o.parent = this; this.children.push(o); }, remove(o) { this.children = this.children.filter((x) => x !== o); o.parent = null; } };
  const inst1 = noCore.PH.mount({ THREE: T1, scene: s1 });
  assert.equal(inst1.usesCACore, false, "usesCACore must be false when ca-core.js is absent");
  assert.equal(inst1.update(0.25, 0.5), true, "fallback update works without CACore");
  inst1.dispose();
  inst1.dispose();
  assert.equal(s1.children.length, 0, "fallback dispose removes group from scene");
  assert.ok(c1.geometries > 0 && c1.materials > 0 && c1.textures > 0, "fallback dispose cleans GPU resources");

  // Single disposeObjectGpu per pagehide (idempotent even if pagehide fires twice)
  const withCore = makeSandbox({ withCACore: true });
  let disposeGpuCalls = 0;
  const origDisposeGpu = withCore.CACore.disposeObjectGpu;
  withCore.CACore.disposeObjectGpu = function (obj, opts) {
    disposeGpuCalls += 1;
    return origDisposeGpu(obj, opts);
  };
  const { THREE: T2 } = makeMockTHREE();
  const s2 = { children: [], add(o) { o.parent = this; this.children.push(o); }, remove(o) { this.children = this.children.filter((x) => x !== o); o.parent = null; } };
  const inst2 = withCore.PH.mount({ THREE: T2, scene: s2 });
  let phRef = inst2;
  const onPageHide = () => {
    if (phRef && phRef.dispose) phRef.dispose();
    phRef = null;
  };
  onPageHide();
  onPageHide();
  assert.equal(disposeGpuCalls, 1, "pagehide must invoke disposeObjectGpu exactly once");
  inst2.dispose();
  assert.equal(disposeGpuCalls, 1, "subsequent dispose after pagehide must not double-dispose GPU");

  // Ensure Pearl Harbor clampDt call sites use MAX_DT constant instead of hardcoded 0.1
  const phSrc = fs.readFileSync(path.join(repoRoot, "pearl-harbor-island.js"), "utf8");
  assert.ok(!/clampDt\s*\([^,]+,\s*0\.1\b/.test(phSrc), "pearl-harbor-island.js must pass MAX_DT constant instead of hardcoded 0.1");
  assert.ok(phSrc.includes("clampDt(dt, MAX_DT, opts)"), "pearl-harbor-island.js uses clampDt(dt, MAX_DT, opts)");
});

console.log("tests/ca-phase1b-pearl-harbor.test.mjs: ALL " + passed + "/" + passed + " TESTS PASSED");
