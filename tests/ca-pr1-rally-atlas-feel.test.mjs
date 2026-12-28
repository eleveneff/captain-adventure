import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

let passed = 0;
async function check(name, fn) {
  await fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

function makeFakeCanvas() {
  const ctx = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "",
    textBaseline: "",
    lineCap: "",
    lineJoin: "",
    save() {},
    restore() {},
    translate() {},
    scale() {},
    beginPath() {},
    closePath() {},
    rect() {},
    clip() {},
    moveTo() {},
    lineTo() {},
    ellipse() {},
    fill() {},
    stroke() {},
    fillRect() {},
    clearRect() {},
    strokeRect() {},
    fillText() {},
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
  };
  return {
    width: 0,
    height: 0,
    getContext() { return ctx; },
  };
}

function makeFakeThree() {
  const stats = { canvasTextures: 0, texDisposed: 0, geoDisposed: 0, matDisposed: 0 };
  class FakeObj {
    constructor() {
      this.name = "";
      this.children = [];
      this.parent = null;
      this.visible = true;
      this.userData = {};
      this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
      this.rotation = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
      this.scale = { x: 1, y: 1, z: 1, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
      this.matrix = {};
      this.matrixWorld = { elements: new Array(16).fill(0) };
    }
    add(...items) {
      for (const it of items) {
        if (!it) continue;
        it.parent = this;
        this.children.push(it);
      }
    }
    remove(it) {
      const i = this.children.indexOf(it);
      if (i >= 0) this.children.splice(i, 1);
      if (it) it.parent = null;
    }
    traverse(fn) {
      fn(this);
      for (const ch of this.children) ch.traverse(fn);
    }
    getObjectByName(n) {
      if (this.name === n) return this;
      for (const ch of this.children) {
        const hit = ch.getObjectByName(n);
        if (hit) return hit;
      }
      return null;
    }
    lookAt() {}
    updateMatrix() {}
    updateWorldMatrix() {}
  }
  class FakeGeo {
    constructor() {
      this.attributes = {
        uv: {
          count: 4,
          array: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
          needsUpdate: false,
          getX(i) { return this.array[i * 2]; },
          getY(i) { return this.array[i * 2 + 1]; },
          setXY(i, u, v) { this.array[i * 2] = u; this.array[i * 2 + 1] = v; },
        },
        position: {
          count: 4,
          array: new Float32Array(12),
          getX() { return 0; },
          getY() { return 0; },
          getZ() { return 0; },
        },
        normal: {
          count: 4,
          array: new Float32Array(12),
        },
      };
    }
    setAttribute(k, v) { this.attributes[k] = v; }
    setIndex() {}
    rotateX() { return this; }
    rotateY() { return this; }
    rotateZ() { return this; }
    scale() { return this; }
    translate() { return this; }
    clone() { return new FakeGeo(); }
    computeVertexNormals() {}
    computeBoundingSphere() {}
    dispose() { stats.geoDisposed += 1; }
  }
  class FakeMat {
    constructor(opts = {}) {
      Object.assign(this, opts);
      this.userData = {};
      if (!this.color) this.color = { r: 1, g: 1, b: 1, setHex() {}, set() {} };
    }
    dispose() { stats.matDisposed += 1; }
  }
  class FakeCanvasTexture {
    constructor(canvas) {
      stats.canvasTextures += 1;
      this.canvas = canvas;
      this.userData = {};
      this.offset = { x: 0, y: 0 };
      this.repeat = { x: 1, y: 1, set(x, y) { this.x = x; this.y = y; } };
      this.needsUpdate = false;
      this.disposed = 0;
    }
    dispose() {
      this.disposed += 1;
      stats.texDisposed += 1;
    }
  }
  class FakeInstancedMesh extends FakeObj {
    constructor(geo, mat, count) {
      super();
      this.isMesh = true;
      this.geometry = geo;
      this.material = mat;
      this.count = count;
      this.instanceMatrix = { needsUpdate: false };
      this.instanceColor = { needsUpdate: false };
    }
    setMatrixAt() {}
    setColorAt() {}
  }
  class FakeMesh extends FakeObj {
    constructor(geo, mat) {
      super();
      this.isMesh = true;
      this.geometry = geo;
      this.material = mat;
    }
  }
  const THREE = {
    SRGBColorSpace: "srgb",
    RepeatWrapping: 1000,
    ClampToEdgeWrapping: 1001,
    DoubleSide: 2,
    BackSide: 1,
    AdditiveBlending: 2,
    Group: FakeObj,
    Scene: FakeObj,
    Object3D: FakeObj,
    Mesh: FakeMesh,
    InstancedMesh: FakeInstancedMesh,
    BufferGeometry: FakeGeo,
    Float32BufferAttribute: class { constructor(arr, size) { this.array = new Float32Array(arr); this.count = arr.length / size; } },
    BufferAttribute: class { constructor(arr, size) { this.array = arr; this.count = arr.length / size; } },
    BoxGeometry: FakeGeo,
    PlaneGeometry: FakeGeo,
    CylinderGeometry: FakeGeo,
    SphereGeometry: FakeGeo,
    CircleGeometry: FakeGeo,
    RingGeometry: FakeGeo,
    ConeGeometry: FakeGeo,
    TorusGeometry: FakeGeo,
    DodecahedronGeometry: FakeGeo,
    MeshBasicMaterial: FakeMat,
    MeshLambertMaterial: FakeMat,
    MeshStandardMaterial: FakeMat,
    HemisphereLight: FakeObj,
    DirectionalLight: FakeObj,
    CanvasTexture: FakeCanvasTexture,
    Color: class { constructor() { this.r = 1; this.g = 1; this.b = 1; } set() {} setHex() {} },
    Fog: class { constructor() { this.color = { set() {} }; } },
  };
  return { THREE, stats };
}

await check("Standalone Rally consolidates signage/decal CanvasTextures into 1 shared atlas and cleans up on dispose", async () => {
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const docListeners = new Map();
  const winListeners = new Map();
  globalThis.document = {
    hidden: false,
    createElement: makeFakeCanvas,
    addEventListener(type, fn) { docListeners.set(type, fn); },
    removeEventListener(type, fn) { if (docListeners.get(type) === fn) docListeners.delete(type); },
  };
  globalThis.window = {
    CAReduceMotion: false,
    __videoPause: false,
    addEventListener(type, fn) { winListeners.set(type, fn); },
    removeEventListener(type, fn) { if (winListeners.get(type) === fn) winListeners.delete(type); },
  };
  try {
    const track = await import("../v82-track.js");
    const { THREE, stats } = makeFakeThree();
    const world = track.buildStandaloneRallyWorld(THREE, "neon", { weather: true });
    const atlasStats = track.getTrackAtlasStats();

    assert.equal(atlasStats.atlasCount, 2, "expected 2 shared atlas pages for neon rally (one sRGB page + one linear page, so each slot keeps its baseline colour space)");
    assert.ok(atlasStats.slotCount >= 10, `expected >=10 packed atlas slots, got ${atlasStats.slotCount}`);
    assert.ok(atlasStats.activeCanvasTextures <= 6, `expected <=6 active CanvasTextures (vs 18 separate; sRGB + linear atlas pages), got ${atlasStats.activeCanvasTextures}`);
    assert.equal(stats.canvasTextures, atlasStats.activeCanvasTextures, "actual THREE.CanvasTexture allocations match atlas stats");

    // Verify lifecycle listeners registered
    assert.ok(docListeners.has("visibilitychange"), "visibilitychange registered");
    assert.ok(winListeners.has("pagehide"), "pagehide registered");
    assert.ok(winListeners.has("pageshow"), "pageshow registered");

    // Verify dispose removes all listeners and frees atlas + standalone textures cleanly
    world.dispose();
    const after = track.getTrackAtlasStats();
    assert.equal(after.atlasCount, 0, "atlas disposed to 0");
    assert.equal(after.slotCount, 0, "slots cleared to 0");
    assert.equal(after.standaloneTexCount, 0, "standalone textures disposed to 0");
    assert.equal(docListeners.size, 0, "visibilitychange listener removed");
    assert.equal(winListeners.size, 0, "pagehide/pageshow listeners removed");
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
  }
});

await check("Rally car builder shares 1 decal CanvasTexture across 5 cars", async () => {
  const prevDoc = globalThis.document;
  globalThis.document = { createElement: makeFakeCanvas };
  try {
    const cars = await import("../v82-cars.js");
    const { THREE, stats } = makeFakeThree();
    cars.buildRallyCar(THREE, 0xc62828, 0xffe082, "player");
    cars.buildRallyCar(THREE, 0x2563eb, 0xffffff, "rival");
    cars.buildRallyCar(THREE, 0x16a34a, 0xffffff, "rival");
    cars.buildRallyCar(THREE, 0x9333ea, 0xffffff, "rival");
    cars.buildRallyCar(THREE, 0x64748b, 0x94a3b8, "traffic");
    assert.equal(stats.canvasTextures, 1, `5 cars should share exactly 1 decal CanvasTexture, got ${stats.canvasTextures}`);
  } finally {
    globalThis.document = prevDoc;
  }
});

await check("dt <= 0.05 clamping, reducedMotion, and CASfx.muted() guards work cleanly", async () => {
  const prevWin = globalThis.window;
  let played = 0;
  globalThis.window = {
    CAReduceMotion: false,
    __videoPause: false,
    CASfx: {
      muted: () => true,
      play: () => { played += 1; return true; },
    },
  };
  try {
    const track = await import("../v82-track.js");
    assert.equal(track.clampTrackDt(10), 0.05);
    assert.equal(track.clampTrackDt(-1), 0);
    assert.equal(track.clampTrackDt(NaN), 0);
    assert.equal(track.clampTrackDt(0.016), 0.016);

    assert.equal(track.isTrackMuted(), true);
    assert.equal(track.playRallySfx("coin"), false);
    assert.equal(played, 0, "SFX must not play when CASfx.muted() is true");

    // Unmute -> plays
    globalThis.window.CASfx.muted = () => false;
    assert.equal(track.playRallySfx("coin"), true);
    assert.equal(played, 1);

    // Reduced motion via CAReduceMotion
    globalThis.window.CAReduceMotion = true;
    assert.equal(track.isTrackReducedMotion(), true);
  } finally {
    globalThis.window = prevWin;
  }
});

await check("Drift-exit boost burst feedback respects reducedMotion and CASfx.muted()", async () => {
  const prevWin = globalThis.window;
  let sfxCalls = 0;
  globalThis.window = {
    CAReduceMotion: true,
    CASfx: { muted: () => true, play: () => { sfxCalls += 1; return true; } },
  };
  try {
    const track = await import("../v82-track.js");
    const t0 = track.computeDriftExitBoost(0, 0.2);
    assert.equal(t0.active, false);
    assert.equal(t0.speedBoost, 1.0);

    const t1 = track.triggerDriftExitFeedback(1, 0.7);
    assert.equal(t1.active, true);
    assert.equal(t1.tier, 1);
    assert.ok(t1.speedBoost > 1.1);
    assert.equal(t1.visualPulse, 0, "reducedMotion disables visual flash pulse");
    assert.equal(t1.sfxPlayed, false, "muted prevents SFX playback");
    assert.equal(sfxCalls, 0);

    globalThis.window.CAReduceMotion = false;
    globalThis.window.CASfx.muted = () => false;
    const t2 = track.triggerDriftExitFeedback(2, 1.5);
    assert.equal(t2.active, true);
    assert.equal(t2.tier, 2);
    assert.ok(t2.speedBoost > t1.speedBoost, "Tier 2 boost stronger than Tier 1");
    assert.equal(t2.visualPulse, 1.0);
    assert.equal(t2.sfxPlayed, true);
    assert.equal(sfxCalls, 1);
  } finally {
    globalThis.window = prevWin;
  }
});

await check("Skill-first rubber-banding protects clean leaders and gently assists trailing players", async () => {
  const track = await import("../v82-track.js");
  const neutral = track.computeSkillRubberBand(2, { cleanDriftExits: 3, apexHits: 2 });
  assert.equal(neutral.rivalMult, 1.0);
  assert.equal(neutral.playerAssistMult, 1.0);
  assert.equal(neutral.reason, "neutral");

  const unskilledLead = track.computeSkillRubberBand(40, { cleanDriftExits: 0, apexHits: 0 });
  const skilledLead = track.computeSkillRubberBand(40, { cleanDriftExits: 5, apexHits: 4 });
  assert.ok(skilledLead.rivalMult < unskilledLead.rivalMult, "clean driving softens AI catch-up against leaders");
  assert.equal(skilledLead.reason, "leader-protected");
  assert.ok(unskilledLead.rivalMult <= 1.06, "AI catch-up strictly capped");

  const trailing = track.computeSkillRubberBand(-40);
  assert.ok(trailing.playerAssistMult > 1.0 && trailing.playerAssistMult <= 1.08, "trailing assist is gentle and capped");
  assert.equal(trailing.reason, "trailing-assist");
});

await check("updateCarVisuals clamps dt, calms motion under reducedMotion, and pulses driftBoostBurst", async () => {
  const prevWin = globalThis.window;
  globalThis.window = { CAReduceMotion: true };
  try {
    const cars = await import("../v82-cars.js");
    const mkScale = () => ({ x: 1, y: 1, z: 1, set(x, y, z) { this.x = x; this.y = y; this.z = z; } });
    const car = {
      userData: {
        v82Car: {
          bodyTilt: { rotation: { x: 0, z: 0 } },
          wheels: [{ front: true, pivot: { rotation: { y: 0 } }, spin: { rotation: { x: 0 } } }],
          tailMat: { color: { r: 1, g: 0.2, b: 0.2 } },
          brakePool: { material: { opacity: 0, color: { setHex() {} } }, scale: mkScale() },
          driftSparks: { visible: false, scale: mkScale(), userData: { mat: { color: { setHex() {} } } } },
          flameGroup: { visible: false, scale: mkScale() },
        },
      },
    };
    // Huge dt=5.0 must be clamped to 0.05 -> wheel spin = 20 * 0.05 * 1.4 = 1.4
    cars.updateCarVisuals(car, { speed: 20, maxSpeed: 60, steer: 1, driftTier: 2, driftBoostBurst: 0.8, dt: 5.0 });
    assert.ok(Math.abs(car.userData.v82Car.wheels[0].spin.rotation.x - 1.4) < 1e-6, "dt clamped to 0.05");
    assert.equal(car.userData.v82Car.flameGroup.visible, true, "driftBoostBurst activates existing flameGroup");
    assert.ok(Math.abs(car.userData.v82Car.driftSparks.scale.x - 1.35) < 1e-6, "reducedMotion removes spark flicker");
  } finally {
    globalThis.window = prevWin;
  }
});

await check("No WebGPU APIs or empty catch blocks in modified JS files", () => {
  for (const file of ["v82-track.js", "v82-cars.js"]) {
    const src = read(file);
    assert.doesNotMatch(src, /navigator\.gpu|WebGPURenderer|THREE\.WebGPU|GPUBuffer/, `${file} must remain WebGL2-only`);
    assert.doesNotMatch(src, /catch\s*(?:\([^)]*\))?\s*\{\s*\}/, `${file} must have zero silent empty catch blocks`);
  }
});

console.log(`ALL ${passed}/${passed} CA PR 1 RALLY ATLAS & FEEL CHECKS PASSED.`);
