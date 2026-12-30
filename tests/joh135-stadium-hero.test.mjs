/**
 * JOH-135 Hero Round: pure-Node verification suite (zero browser).
 * Covers:
 *  - ?stadium=1 feature flag & default-off fallback
 *  - Zero-browser math framing check (1194x834 & 1440x900) across all 5 cameras
 *    with 8 corners + 12 subdivided edges verifying NO overhang in top 35%,
 *    NO sightline block, and clear lower-left dugout
 *  - Hollow annular-arc assertion: ZERO vertices inside r < rInner - 0.1 for
 *    homeBowl, leftAlleyTerrace, and rightAlleyTerrace
 *  - Real mesh-traversal draw & triangle budgets (<= 90 draws, <= 180k tris)
 *  - Quality ladder auto-degrade logging + Round 3 hooks
 *  - Explicit dispose() releasing geometries, materials, CanvasTextures, renderer
 *  - Legacy + core integration hooks and zero empty catch blocks
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const stadiumSrc = fs.readFileSync(path.join(ROOT, "sports-stadium.js"), "utf8");
const ballgameSrc = fs.readFileSync(path.join(ROOT, "ballgame.js"), "utf8");
const coreSrc = fs.readFileSync(path.join(ROOT, "sports-core.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log("PASS " + name);
}

function makeSandbox(opts = {}) {
  const ctx = {
    console: opts.console || { info: () => {}, warn: () => {} },
    Math,
    isFinite,
    Number,
    String,
    Array,
    Date,
    Object,
    Float32Array,
    performance: { now: () => opts.now ? opts.now() : 16 },
    location: { search: opts.search || "" },
    devicePixelRatio: opts.dpr || 2
  };
  if (opts.document) ctx.document = opts.document;
  if (opts.THREE) ctx.THREE = opts.THREE;
  ctx.globalThis = ctx;
  ctx.window = ctx;
  vm.runInNewContext(stadiumSrc, ctx, { filename: "sports-stadium.js" });
  return ctx;
}

function makeMockThree() {
  const counts = { geoDisposed: 0, matDisposed: 0, texDisposed: 0, rendererDisposed: 0, renders: 0 };
  class Disposable {
    constructor(kind) { this._kind = kind; this.disposed = false; }
    dispose() {
      if (this.disposed) return;
      this.disposed = true;
      counts[this._kind]++;
    }
  }
  class Vec3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  }
  class Obj3D {
    constructor() {
      this.position = new Vec3();
      this.rotation = new Vec3();
      this.children = [];
      this.visible = true;
      this.name = "";
      this.userData = {};
    }
    add(c) { this.children.push(c); }
    lookAt() {}
    traverse(fn) {
      fn(this);
      for (const c of this.children) if (c.traverse) c.traverse(fn);
    }
  }
  class BufferAttribute {
    constructor(arr, itemSize) {
      this.array = arr;
      this.itemSize = itemSize;
      this.count = Math.floor(arr.length / itemSize);
    }
  }
  class BufferGeometry extends Disposable {
    constructor(tris = 0) {
      super("geoDisposed");
      this.attributes = {};
      this.index = tris > 0 ? { count: tris * 3 } : null;
    }
    setAttribute(name, attr) { this.attributes[name] = attr; }
    setIndex(arr) { this.index = { array: arr, count: arr.length }; }
  }
  class Material extends Disposable {
    constructor(opts = {}) {
      super("matDisposed");
      Object.assign(this, opts);
      this.color = { set: () => {} };
    }
  }
  class CanvasTexture extends Disposable {
    constructor() { super("texDisposed"); this.wrapS = 0; this.wrapT = 0; this.repeat = { set: () => {} }; }
  }
  class Mesh extends Obj3D {
    constructor(g, m) { super(); this.isMesh = true; this.geometry = g; this.material = m; }
  }
  class Scene extends Obj3D { constructor() { super(); this.background = null; this.fog = null; } }
  class Camera extends Obj3D {
    constructor(fov, aspect) { super(); this.fov = fov; this.aspect = aspect; }
    updateProjectionMatrix() {}
  }
  class Light extends Obj3D {
    constructor() {
      super();
      this.castShadow = false;
      this.shadow = { mapSize: { set: () => {} }, camera: {}, bias: 0 };
    }
  }
  class WebGLRenderer {
    constructor() {
      this.shadowMap = { enabled: false, type: 0 };
      this.info = { render: { calls: 0, triangles: 0 } };
    }
    setPixelRatio() {}
    setSize() {}
    render() { counts.renders++; }
    dispose() { counts.rendererDisposed++; }
  }
  return {
    counts,
    THREE: {
      WebGLRenderer,
      Scene,
      PerspectiveCamera: Camera,
      Group: Obj3D,
      Mesh,
      DirectionalLight: Light,
      HemisphereLight: Light,
      Color: class {},
      FogExp2: class {},
      BufferGeometry,
      Float32BufferAttribute: BufferAttribute,
      SphereGeometry: class extends BufferGeometry { constructor(r, ws = 24, hs = 16) { super(ws * hs * 2); } },
      CircleGeometry: class extends BufferGeometry { constructor(r, segs = 20) { super(segs); } },
      RingGeometry: class extends BufferGeometry { constructor(i, o, segs = 32) { super(segs * 2); } },
      ConeGeometry: class extends BufferGeometry { constructor(r, h, segs = 20) { super(segs * 2); } },
      BoxGeometry: class extends BufferGeometry { constructor() { super(12); } },
      CylinderGeometry: class extends BufferGeometry { constructor(rt, rb, h, segs = 12) { super(segs * 4); } },
      PlaneGeometry: class extends BufferGeometry { constructor() { super(2); } },
      CapsuleGeometry: class extends BufferGeometry { constructor() { super(64); } },
      MeshBasicMaterial: Material,
      MeshStandardMaterial: Material,
      CanvasTexture,
      BackSide: 1,
      DoubleSide: 2,
      RepeatWrapping: 1000,
      SRGBColorSpace: "srgb",
      PCFSoftShadowMap: 2,
      ACESFilmicToneMapping: 4
    }
  };
}

function makeMockDocument() {
  const mk2d = () => ({
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "",
    textBaseline: "",
    fillRect() {},
    strokeRect() {},
    fillText() {},
    beginPath() {},
    arc() {},
    fill() {},
    drawImage() {},
    createLinearGradient() { return { addColorStop() {} }; }
  });
  return {
    createElement(tag) {
      assert.equal(tag, "canvas");
      return { width: 0, height: 0, getContext: () => mk2d() };
    }
  };
}

test("JOH-135 ?stadium=1 feature flag defaults off and enables cleanly", () => {
  const off = makeSandbox({ search: "" });
  assert.equal(off.CASportsStadium.enabled(), false);
  assert.equal(off.CASportsStadium.render({ phase: "pitch" }, null), false);

  const other = makeSandbox({ search: "?nocost=1&stadium=0" });
  assert.equal(other.CASportsStadium.enabled(), false);

  const on = makeSandbox({ search: "?stadium=1" });
  assert.equal(on.CASportsStadium.enabled(), true);

  const onMulti = makeSandbox({ search: "?nogate=1&stadium=1&debug=1" });
  assert.equal(onMulti.CASportsStadium.enabled(), true);
});

test("JOH-135 zero-browser framing math check passes at 1194x834 and 1440x900 (corners + edge subdivisions)", () => {
  const sb = makeSandbox({ search: "?stadium=1" });
  const presets = sb.CASportsStadium.getCameraPresets();
  assert.equal(presets.length, 5, "Expected 5 camera presets (batter, pitcher, follow, fielding, replay)");
  const res = sb.CASportsStadium.checkFraming([[1194, 834], [1440, 900]]);
  assert.equal(res.ok, true, "Framing check failed: " + JSON.stringify(res.issues));
  assert.equal(res.issues.length, 0);
  assert.ok(res.checks >= 160, "Expected >=160 checks, got " + res.checks);
});

test("JOH-135 hollow annular-arc stands have ZERO vertices inside r < rInner - 0.1", () => {
  const mock = makeMockThree();
  const doc = makeMockDocument();
  const sb = makeSandbox({ search: "?stadium=1", THREE: mock.THREE, document: doc });
  assert.equal(sb.CASportsStadium.render({ phase: "pitch" }, null), true);
  const meshes = sb.CASportsStadium.getSceneMeshes();
  const bowlMeshes = meshes.filter((m) => m.userData && ["home-bowl", "outfield-terrace-left", "outfield-terrace-right"].includes(m.userData.bowlId));
  assert.equal(bowlMeshes.length, 12, "Expected 4 homeBowl + 4 leftAlleyTerrace + 4 rightAlleyTerrace annular-arc meshes");
  let checkedVerts = 0;
  for (const m of bowlMeshes) {
    const pos = m.geometry.attributes.position;
    assert.ok(pos && pos.count > 0, m.name + " missing position attribute");
    const rMinAllowed = m.userData.rInner - 0.1;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.array[i * 3];
      const z = pos.array[i * 3 + 2];
      const r = Math.hypot(x, z);
      assert.ok(r >= rMinAllowed, `${m.name} vertex ${i} at r=${r.toFixed(2)} violates rInner=${m.userData.rInner}`);
      checkedVerts++;
    }
  }
  let checkedTris = 0;
  for (const m of bowlMeshes) {
    const pos = m.geometry.attributes.position.array;
    const nrm = m.geometry.attributes.normal.array;
    const idx = m.geometry.index.array;
    assert.ok(nrm && idx && idx.length % 3 === 0, m.name + " missing normal/index data");
    for (let t = 0; t < idx.length; t += 3) {
      const i0 = idx[t], i1 = idx[t + 1], i2 = idx[t + 2];
      const ax = pos[i0 * 3], ay = pos[i0 * 3 + 1], az = pos[i0 * 3 + 2];
      const bx = pos[i1 * 3], by = pos[i1 * 3 + 1], bz = pos[i1 * 3 + 2];
      const cx = pos[i2 * 3], cy = pos[i2 * 3 + 1], cz = pos[i2 * 3 + 2];
      const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
      const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
      const fnx = e1y * e2z - e1z * e2y;
      const fny = e1z * e2x - e1x * e2z;
      const fnz = e1x * e2y - e1y * e2x;
      const dot = fnx * nrm[i0 * 3] + fny * nrm[i0 * 3 + 1] + fnz * nrm[i0 * 3 + 2];
      assert.ok(dot > 0, `${m.name} tri ${t / 3} has inverted winding (dot=${dot.toFixed(6)})`);
      checkedTris++;
    }
  }
  console.log(`     verified ${checkedVerts} vertices and ${checkedTris} CCW triangles across ${bowlMeshes.length} hollow annular-arc stand meshes (0 center wedge, 0 inverted tris)`);
  sb.CASportsStadium.dispose();
});

test("JOH-135 real mesh-traversal draw & triangle budgets stay within <=90 draws and <=180k tris", () => {
  const mock = makeMockThree();
  const doc = makeMockDocument();
  const sb = makeSandbox({ search: "?stadium=1", THREE: mock.THREE, document: doc });
  const ok = sb.CASportsStadium.render({
    phase: "field",
    you: 0,
    fielders: [{ x: 0, y: 120 }, { x: 75, y: 140 }, { x: -75, y: 140 }]
  }, null);
  assert.equal(ok, true);
  const b = sb.CASportsStadium.estimateBudgets();
  assert.equal(b.built, true);
  assert.equal(b.ok, true);
  assert.ok(b.draws > 30 && b.draws <= 90, "Unexpected real draw count: " + b.draws);
  assert.ok(b.tris > 1000 && b.tris <= 180000, "Unexpected real tri count: " + b.tris);
  console.log(`     real built scene (3 fielders): draws=${b.draws}/90, tris=${b.tris}/180000`);
  sb.CASportsStadium.dispose();
});

test("JOH-135 quality ladder auto-degrades and logs tier transitions", () => {
  const logs = [];
  const sb = makeSandbox({
    search: "?stadium=1",
    console: { info: (m) => logs.push(m), warn: () => {} }
  });
  assert.equal(sb.CASportsStadium.getQualityState().tier, "high");
  for (let i = 0; i < 14; i++) sb.CASportsStadium.recordFrameTime(30);
  const qMed = sb.CASportsStadium.getQualityState();
  assert.equal(qMed.tier, "medium");
  assert.equal(qMed.bloomEnabled, false);
  assert.equal(qMed.crowdTier, "off");
  assert.ok(logs.some((m) => m.includes("tier=medium")));

  for (let i = 0; i < 30; i++) sb.CASportsStadium.recordFrameTime(50);
  const qLow = sb.CASportsStadium.getQualityState();
  assert.equal(qLow.tier, "low");
  assert.equal(qLow.shadowMap, false);
  assert.ok(logs.some((m) => m.includes("tier=low")));
});

test("JOH-135 build, render, and explicit dispose() cleanly release GPU resources", () => {
  const mock = makeMockThree();
  const doc = makeMockDocument();
  const sb = makeSandbox({ search: "?stadium=1", THREE: mock.THREE, document: doc });
  const ok = sb.CASportsStadium.render({ phase: "pitch", clubId: "gulls", oppId: "gladiators", home: 2, away: 1, inning: 2 }, null);
  assert.equal(ok, true);
  assert.equal(mock.counts.renders, 1);

  const released = sb.CASportsStadium.dispose();
  assert.ok(released.geometries >= 15, "Expected >=15 geometries disposed, got " + released.geometries);
  assert.ok(released.materials >= 8, "Expected >=8 materials disposed, got " + released.materials);
  assert.ok(released.textures >= 6, "Expected >=6 CanvasTextures disposed, got " + released.textures);
  assert.equal(mock.counts.geoDisposed, released.geometries);
  assert.equal(mock.counts.matDisposed, released.materials);
  assert.equal(mock.counts.texDisposed, released.textures);
  assert.equal(mock.counts.rendererDisposed, 1);
});

test("JOH-135 wired cleanly in index.html, ballgame.js (legacy), and sports-core.js (core)", () => {
  const bpIdx = indexHtml.indexOf('<script src="ballpark3d.js"></script>');
  const stIdx = indexHtml.indexOf('<script src="sports-stadium.js"></script>');
  const bgIdx = indexHtml.indexOf('<script src="ballgame.js"></script>');
  assert.ok(bpIdx > 0 && stIdx > bpIdx && bgIdx > stIdx, "index.html must load sports-stadium.js between ballpark3d.js and ballgame.js");
  assert.ok(ballgameSrc.includes("CASportsStadium"), "ballgame.js must reference CASportsStadium");
  assert.ok(ballgameSrc.includes("CASportsStadium.dispose()"), "ballgame.js must call CASportsStadium.dispose()");
  assert.ok(coreSrc.includes("CASportsStadium"), "sports-core.js must reference CASportsStadium");
  assert.ok(coreSrc.includes("CASportsStadium.dispose()"), "sports-core.js must call CASportsStadium.dispose()");
  assert.ok(!/catch\s*\([^)]*\)\s*\{\s*\}/.test(stadiumSrc), "sports-stadium.js must not have empty catch blocks");
});

console.log(`tests/joh135-stadium-hero.test.mjs: ALL ${passed}/7 TESTS PASSED`);
