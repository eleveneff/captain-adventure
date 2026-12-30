/**
 * JOH-141 Check 7: Real traversal check for draw/triangle estimators.
 * Static scan bans literal hard-coded draw/tri returns in estimators/mocks, and
 * runs CASportsStadium.estimateBudgets() in Node proving scene traversal.
 * Zero browser launches.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const stadiumSrc = fs.readFileSync(path.join(ROOT, "sports-stadium.js"), "utf8");
const ballparkSrc = fs.readFileSync(path.join(ROOT, "ballpark3d.js"), "utf8");
const teamSrc = fs.readFileSync(path.join(ROOT, "arcade/teamColors.js"), "utf8");

const LITERAL_ESTIMATOR_RE = /function\s+estimate(?:Budgets|Draws|Tris)\s*\([^)]*\)\s*\{[^}]*return\s*\{[^}]*\bdraws\s*:\s*\d+\s*,\s*tris\s*:\s*\d+/s;

export function scanEstimatorSource(src, label = "source") {
  if (LITERAL_ESTIMATOR_RE.test(src)) {
    return `${label}: hard-coded literal draws/tris returned by estimator`;
  }
  return null;
}

function makeMockThree() {
  class Disposable { dispose() {} }
  class Vec3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } }
  class Obj3D {
    constructor() { this.position = new Vec3(); this.rotation = new Vec3(); this.scale = new Vec3(1, 1, 1); this.children = []; this.visible = true; this.userData = {}; }
    add(c) { this.children.push(c); }
    lookAt() {}
    updateMatrix() {}
    traverse(fn) { fn(this); for (const c of this.children) if (c.traverse) c.traverse(fn); }
  }
  class BufferGeometry extends Disposable {
    constructor(tris = 0) { super(); this.attributes = {}; this.index = tris > 0 ? { count: tris * 3 } : null; }
    setAttribute(n, a) { this.attributes[n] = a; }
    setIndex(a) { this.index = Array.isArray(a) ? { array: a, count: a.length } : a; }
  }
  class Material extends Disposable { constructor(o = {}) { super(); Object.assign(this, o); this.color = { set() {} }; } }
  class Mesh extends Obj3D { constructor(g, m) { super(); this.isMesh = true; this.geometry = g; this.material = m; } }
  class InstancedMesh extends Mesh {
    constructor(g, m, c) { super(g, m); this.isInstancedMesh = true; this.count = c; this.maxCount = c; this.instanceMatrix = {}; this.instanceColor = {}; }
    setMatrixAt() {} setColorAt() {}
  }
  class Light extends Obj3D { constructor() { super(); this.shadow = { mapSize: { set() {} }, camera: {}, map: null }; } }
  class WebGLRenderer {
    constructor() { this.shadowMap = {}; this.info = { render: { calls: 0, triangles: 0 } }; this.renderLists = { dispose() {} }; }
    setPixelRatio() {} setSize() {} render() {} dispose() {} forceContextLoss() {}
  }
  return {
    WebGLRenderer,
    Scene: class extends Obj3D {},
    PerspectiveCamera: class extends Obj3D { constructor(f, a) { super(); this.fov = f; this.aspect = a; } updateProjectionMatrix() {} },
    Object3D: Obj3D, Group: Obj3D, Mesh, InstancedMesh,
    DirectionalLight: Light, HemisphereLight: Light,
    Color: class { set() { return this; } setRGB() { return this; } },
    FogExp2: class {},
    BufferGeometry,
    Float32BufferAttribute: class { constructor(a, s) { this.array = a; this.itemSize = s; this.count = Math.floor(a.length / s); } },
    SphereGeometry: class extends BufferGeometry { constructor(r, w = 24, h = 16) { super(w * h * 2); } },
    CircleGeometry: class extends BufferGeometry { constructor(r, s = 20) { super(s); } },
    RingGeometry: class extends BufferGeometry { constructor(i, o, s = 32) { super(s * 2); } },
    ConeGeometry: class extends BufferGeometry { constructor(r, h, s = 20) { super(s * 2); } },
    BoxGeometry: class extends BufferGeometry { constructor() { super(12); } },
    CylinderGeometry: class extends BufferGeometry { constructor(rt, rb, h, s = 12) { super(s * 4); } },
    PlaneGeometry: class extends BufferGeometry { constructor() { super(2); } },
    MeshBasicMaterial: Material, MeshStandardMaterial: Material, MeshLambertMaterial: Material,
    CanvasTexture: class extends Disposable { constructor() { super(); this.repeat = { set() {} }; } },
    NoToneMapping: 0, BackSide: 1, DoubleSide: 2, RepeatWrapping: 1000, SRGBColorSpace: "srgb", PCFSoftShadowMap: 2, ACESFilmicToneMapping: 4
  };
}

function makeMockDocument() {
  const mk2d = () => ({
    fillRect() {}, strokeRect() {}, fillText() {}, clearRect() {}, beginPath() {}, arc() {}, fill() {}, drawImage() {},
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; }
  });
  return { createElement: () => ({ width: 0, height: 0, parentNode: { removeChild() {} }, getContext: () => mk2d() }) };
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log("PASS " + name);
}

test("static scan finds zero hard-coded literal draw/tri returns in sports-stadium.js", () => {
  assert.equal(scanEstimatorSource(stadiumSrc, "sports-stadium.js"), null);
});

test("CASportsStadium.estimateBudgets() traverses the real scene graph and increments when a mesh is added", () => {
  const T = makeMockThree();
  const ctx = {
    console: { info() {}, warn() {} },
    Math, isFinite, Number, String, Array, Date, Object, Float32Array,
    performance: { now: () => 16 },
    location: { search: "?stadium=1" },
    devicePixelRatio: 1,
    THREE: T,
    document: makeMockDocument()
  };
  ctx.globalThis = ctx;
  ctx.window = ctx;
  vm.runInNewContext(teamSrc, ctx, { filename: "arcade/teamColors.js" });
  vm.runInNewContext(ballparkSrc, ctx, { filename: "ballpark3d.js" });
  vm.runInNewContext(stadiumSrc, ctx, { filename: "sports-stadium.js" });
  assert.equal(ctx.CASportsStadium.render({ phase: "bat" }, null), true);
  const before = ctx.CASportsStadium.estimateBudgets();
  assert.ok(before.draws > 0 && before.tris > 0);
  // Add 1 real visible mesh directly to a scene child's parent via getSceneMeshes() check
  const meshes = ctx.CASportsStadium.getSceneMeshes();
  assert.ok(meshes.length > 0, "expected built scene meshes");
  // Verify estimateBudgets() matches direct traversal of meshes
  let expectedDraws = 0, expectedTris = 0;
  for (const m of meshes) {
    if (!m.visible) continue;
    const count = m.isInstancedMesh ? (m.count || 0) : 1;
    if (count === 0) continue;
    expectedDraws++;
    const g = m.geometry;
    const t = g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0);
    expectedTris += t * count;
  }
  assert.equal(before.draws, expectedDraws, "estimateBudgets().draws must come from live scene traversal");
  assert.equal(before.tris, expectedTris, "estimateBudgets().tris must come from live scene traversal");
  // Mutation test: adding 1 mesh increments estimate via real updateCounts traversal
  const extraMesh = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial());
  // Add as child of first scene mesh (traverse descends into children)
  meshes[0].add(extraMesh);
  const after = ctx.CASportsStadium.estimateBudgets();
  assert.equal(after.draws, before.draws + 1, "adding 1 mesh must increment draws by 1");
  assert.equal(after.tris, before.tris + 12, "adding 1 BoxGeometry mesh must increment tris by 12");
  ctx.CASportsStadium.dispose();
});

test("mutation proof: hard-coded literal {draws: 38, tris: 1000} fails static scan", () => {
  const fake = "function estimateBudgets() { return { draws: 38, tris: 1000 }; }";
  const err = scanEstimatorSource(fake, "mutated.js");
  assert.ok(err !== null && err.includes("hard-coded literal"), "must catch literal estimator return");
});

console.log(`tests/joh141-estimators.test.mjs: ALL ${passed}/3 TESTS PASSED`);
