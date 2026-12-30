/**
 * JOH-135 Hero Round (Round 2): pure-Node verification suite (zero browser).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const stadiumSrc = fs.readFileSync(path.join(ROOT, "sports-stadium.js"), "utf8");
const ballparkSrc = fs.readFileSync(path.join(ROOT, "ballpark3d.js"), "utf8");
const teamSrc = fs.readFileSync(path.join(ROOT, "arcade/teamColors.js"), "utf8");
const ballgameSrc = fs.readFileSync(path.join(ROOT, "ballgame.js"), "utf8");
const homerunSrc = fs.readFileSync(path.join(ROOT, "homerun.js"), "utf8");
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
    Math, isFinite, Number, String, Array, Date, Object, Float32Array,
    performance: { now: () => (opts.now ? opts.now() : 16) },
    location: { search: opts.search || "" },
    devicePixelRatio: opts.dpr || 2
  };
  if (opts.document) ctx.document = opts.document;
  if (opts.THREE) ctx.THREE = opts.THREE;
  ctx.globalThis = ctx;
  ctx.window = ctx;
  vm.runInNewContext(teamSrc, ctx, { filename: "arcade/teamColors.js" });
  vm.runInNewContext(ballparkSrc, ctx, { filename: "ballpark3d.js" });
  vm.runInNewContext(stadiumSrc, ctx, { filename: "sports-stadium.js" });
  return ctx;
}

function makeMockThree() {
  const counts = {
    geoDisposed: 0, matDisposed: 0, texDisposed: 0,
    shadowMapDisposed: 0, renderListsDisposed: 0,
    rendererDisposed: 0, contextLost: 0, renders: 0,
    lastPixelRatio: 0
  };
  class Disposable {
    constructor(kind) { this._kind = kind; this.disposed = false; }
    dispose() { if (this.disposed) return; this.disposed = true; counts[this._kind]++; }
  }
  class Vec3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  }
  class Col {
    set() { return this; }
    setRGB() { return this; }
  }
  class Obj3D {
    constructor() {
      this.position = new Vec3();
      this.rotation = new Vec3();
      this.scale = new Vec3(1, 1, 1);
      this.matrix = [];
      this.children = [];
      this.visible = true;
      this.name = "";
      this.userData = {};
    }
    add(c) { this.children.push(c); }
    lookAt() {}
    updateMatrix() {}
    traverse(fn) { fn(this); for (const c of this.children) if (c.traverse) c.traverse(fn); }
  }
  class BufferAttribute {
    constructor(arr, itemSize) { this.array = arr; this.itemSize = itemSize; this.count = Math.floor(arr.length / itemSize); }
  }
  class BufferGeometry extends Disposable {
    constructor(tris = 0) { super("geoDisposed"); this.attributes = {}; this.index = tris > 0 ? { count: tris * 3 } : null; }
    setAttribute(name, attr) { this.attributes[name] = attr; }
    setIndex(arr) { this.index = Array.isArray(arr) ? { array: arr, count: arr.length } : arr; }
  }
  class Material extends Disposable {
    constructor(opts = {}) { super("matDisposed"); Object.assign(this, opts); this.color = { set: () => {} }; }
  }
  class CanvasTexture extends Disposable {
    constructor() { super("texDisposed"); this.wrapS = 0; this.wrapT = 0; this.repeat = { set: () => {} }; }
  }
  class Mesh extends Obj3D {
    constructor(g, m) { super(); this.isMesh = true; this.geometry = g; this.material = m; }
  }
  class InstancedMesh extends Mesh {
    constructor(g, m, maxCount) {
      super(g, m);
      this.isInstancedMesh = true;
      this.count = maxCount;
      this.maxCount = maxCount;
      this.instanceMatrix = { needsUpdate: false };
      this.instanceColor = { needsUpdate: false };
    }
    setMatrixAt() {}
    setColorAt() {}
  }
  class Light extends Obj3D {
    constructor() {
      super();
      this.castShadow = false;
      this.shadow = {
        mapSize: { set: () => {} },
        camera: {},
        bias: 0,
        map: { dispose() { counts.shadowMapDisposed++; } }
      };
    }
  }
  class WebGLRenderer {
    constructor() {
      this.shadowMap = { enabled: false, type: 0 };
      this.info = { render: { calls: 0, triangles: 0 } };
      this.renderLists = { dispose() { counts.renderListsDisposed++; } };
    }
    setPixelRatio(r) { counts.lastPixelRatio = r; }
    setSize() {}
    render() { counts.renders++; }
    dispose() { counts.rendererDisposed++; }
    forceContextLoss() { counts.contextLost++; }
  }
  return {
    counts,
    THREE: {
      WebGLRenderer,
      Scene: class extends Obj3D { constructor() { super(); this.background = null; this.fog = null; this.environment = null; } },
      PerspectiveCamera: class extends Obj3D { constructor(fov, aspect) { super(); this.fov = fov; this.aspect = aspect; } updateProjectionMatrix() {} },
      Object3D: Obj3D,
      Group: Obj3D,
      Mesh,
      InstancedMesh,
      DirectionalLight: Light,
      HemisphereLight: Light,
      Color: Col,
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
      MeshBasicMaterial: Material,
      MeshStandardMaterial: Material,
      MeshLambertMaterial: Material,
      NoToneMapping: 0,
      CanvasTexture,
      BackSide: 1, DoubleSide: 2, RepeatWrapping: 1000, SRGBColorSpace: "srgb", PCFSoftShadowMap: 2, ACESFilmicToneMapping: 4
    }
  };
}

function makeMockDocument() {
  const mk2d = () => ({
    fillStyle: "", strokeStyle: "", lineWidth: 1, font: "", textAlign: "", textBaseline: "",
    fillRect() {}, strokeRect() {}, fillText() {}, clearRect() {}, beginPath() {}, arc() {}, fill() {}, drawImage() {},
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; }
  });
  return {
    createElement(tag) {
      assert.equal(tag, "canvas");
      return { width: 0, height: 0, parentNode: { removeChild() {} }, getContext: () => mk2d() };
    }
  };
}

test("JOH-135 ?stadium=1 feature flag defaults off and enables cleanly", () => {
  assert.equal(makeSandbox({ search: "" }).CASportsStadium.enabled(), false);
  assert.equal(makeSandbox({ search: "?stadium=0" }).CASportsStadium.enabled(), false);
  assert.equal(makeSandbox({ search: "?stadium=1" }).CASportsStadium.enabled(), true);
  assert.equal(makeSandbox({ search: "?nogate=1&stadium=1" }).CASportsStadium.enabled(), true);
});

test("JOH-135 Round 2 framing, field-clearance (fair+foul), and batter CF sightline check", () => {
  const sb = makeSandbox({ search: "?stadium=1" });
  const presets = sb.CASportsStadium.getCameraPresets();
  assert.equal(presets.length, 5);
  const res = sb.CASportsStadium.checkFraming([[1194, 834], [1440, 900]]);
  assert.equal(res.ok, true, "Framing failed: " + JSON.stringify(res.issues));
  assert.equal(res.batterSeesCF, true, "Batter camera must see pitcher mound and center-field videoboard");
  assert.equal(res.fieldClearance.ok, true, "Stands/dugouts must stay outside fair & foul territory");
  for (const c of presets) {
    console.log(`     cam ${c.name}: pos=[${c.eye.join(",")}] lookAt=[${c.at.join(",")}] fov=${c.fov}`);
  }
});

test("JOH-135 hollow annular-arc stands: 0 center vertices and 0 inverted triangles", () => {
  const mock = makeMockThree();
  const sb = makeSandbox({ search: "?stadium=1", THREE: mock.THREE, document: makeMockDocument() });
  assert.equal(sb.CASportsStadium.render({ phase: "bat" }, null), true);
  const specs = [
    { id: "home-bowl", r0: 42, step: 2.2, rows: 5, ang0: Math.PI - 0.72, ang1: Math.PI + 0.72, segs: 16 },
    { id: "outfield-terrace-left", r0: 338, step: 3.6, rows: 4, ang0: -0.74, ang1: -0.26, segs: 10 },
    { id: "outfield-terrace-right", r0: 338, step: 3.6, rows: 4, ang0: 0.26, ang1: 0.74, segs: 10 }
  ];
  const bowlMeshes = [];
  for (const sp of specs) {
    for (let r = 0; r < sp.rows; r++) {
      const rIn = sp.r0 + r * sp.step;
      const geo = sb.CASportsStadium.buildAnnularArcGeometry(mock.THREE, rIn, rIn + sp.step, 0, 1, sp.ang0, sp.ang1, sp.segs);
      bowlMeshes.push({ name: sp.id + "-row-" + r, geometry: geo, userData: { rInner: rIn } });
    }
  }
  assert.equal(bowlMeshes.length, 13, "Expected 5 homeBowl + 4 left + 4 right annular-arc meshes");
  let verts = 0, tris = 0;
  for (const m of bowlMeshes) {
    const pos = m.geometry.attributes.position.array;
    const nrm = m.geometry.attributes.normal.array;
    const idx = m.geometry.index.array;
    const rMin = m.userData.rInner - 0.1;
    for (let i = 0; i < pos.length / 3; i++) {
      const r = Math.hypot(pos[i * 3], pos[i * 3 + 2]);
      assert.ok(r >= rMin, `${m.name} v${i} inside rInner: r=${r.toFixed(2)}`);
      verts++;
    }
    for (let t = 0; t < idx.length; t += 3) {
      const i0 = idx[t], i1 = idx[t + 1], i2 = idx[t + 2];
      const e1x = pos[i1 * 3] - pos[i0 * 3], e1y = pos[i1 * 3 + 1] - pos[i0 * 3 + 1], e1z = pos[i1 * 3 + 2] - pos[i0 * 3 + 2];
      const e2x = pos[i2 * 3] - pos[i0 * 3], e2y = pos[i2 * 3 + 1] - pos[i0 * 3 + 1], e2z = pos[i2 * 3 + 2] - pos[i0 * 3 + 2];
      const fnx = e1y * e2z - e1z * e2y, fny = e1z * e2x - e1x * e2z, fnz = e1x * e2y - e1y * e2x;
      const dot = fnx * nrm[i0 * 3] + fny * nrm[i0 * 3 + 1] + fnz * nrm[i0 * 3 + 2];
      assert.ok(dot > 0, `${m.name} tri ${t / 3} inverted dot=${dot}`);
      tris++;
    }
  }
  console.log(`     verified ${verts} vertices & ${tris} CCW tris across ${bowlMeshes.length} hollow bowl meshes`);
  sb.CASportsStadium.dispose();
});

test("JOH-135 articulated instanced players, real budgets, and dirty-flag textures", () => {
  const mock = makeMockThree();
  const sb = makeSandbox({ search: "?stadium=1", THREE: mock.THREE, document: makeMockDocument(), dpr: 3 });
  const st = { phase: "field", you: 0, fielders: [{ x: 0, y: 120 }, { x: 75, y: 140 }, { x: -75, y: 140 }], clubId: "gulls", oppId: "gladiators", home: 1, away: 0, inning: 2 };
  for (let i = 0; i < 10; i++) assert.equal(sb.CASportsStadium.render(st, null), true);
  assert.ok(mock.counts.lastPixelRatio <= 1.5, "iPad pixel ratio must be capped at <= 1.5, got " + mock.counts.lastPixelRatio);
  const inst = sb.CASportsStadium.getSceneMeshes().filter((m) => m.isInstancedMesh);
  assert.equal(inst.length, 2, "Expected 2 InstancedMeshes (legacy sph + box figure parts)");
  assert.ok(inst.every((m) => m.count > 0), "Legacy figure InstancedMeshes must be populated");
  assert.equal(typeof sb.CABallpark3D.emitFigure, "function", "Stadium figures must come from CABallpark3D.emitFigure");
  assert.ok(inst.some((m) => m.count >= 20), "A 3-fielder frame must emit the legacy part count, not a capsule stub");
  const q = sb.CASportsStadium.getQualityState();
  assert.equal(q.boardDraws, 2, "Videoboard must redraw only on dirty state (initial + live), not per-frame");
  assert.equal(q.ribbonDraws, 2, "Ribbon must redraw only on dirty state (initial + live), not per-frame");
  const b = sb.CASportsStadium.estimateBudgets();
  assert.equal(b.built, true);
  assert.ok(b.draws <= 90 && b.tris <= 180000, `Budget exceeded: draws=${b.draws} tris=${b.tris}`);
  console.log(`     real built scene (3 articulated fielders): draws=${b.draws}/90, tris=${b.tris}/180000, dprCap=${mock.counts.lastPixelRatio}`);
  sb.CASportsStadium.dispose();
});

test("JOH-135 quality ladder steps down high -> medium -> low and logs", () => {
  const logs = [];
  const sb = makeSandbox({ search: "?stadium=1", console: { info: (m) => logs.push(m), warn: () => {} } });
  assert.equal(sb.CASportsStadium.getQualityState().tier, "high");
  for (let i = 0; i < 14; i++) sb.CASportsStadium.recordFrameTime(30);
  assert.equal(sb.CASportsStadium.getQualityState().tier, "medium");
  assert.ok(logs.some((m) => m.includes("[stadium-quality] medium")));
  for (let i = 0; i < 30; i++) sb.CASportsStadium.recordFrameTime(50);
  assert.equal(sb.CASportsStadium.getQualityState().tier, "low");
  assert.ok(logs.some((m) => m.includes("[stadium-quality] low")));
});

test("JOH-135 3-cycle enter/exit disposal returns 0 retained GPU/context/canvas resources", () => {
  const mock = makeMockThree();
  const sb = makeSandbox({ search: "?stadium=1", THREE: mock.THREE, document: makeMockDocument() });
  for (let cycle = 0; cycle < 3; cycle++) {
    assert.equal(sb.CASportsStadium.render({ phase: "bat", clubId: "gulls", oppId: "gladiators", home: cycle, away: 0, inning: 1 }, null), true);
    const active = sb.CASportsStadium.getResourceCounts();
    assert.ok(active.geometries > 0 && active.materials > 0 && active.textures > 0 && active.canvases === 1);
    sb.CASportsStadium.dispose();
    const after = sb.CASportsStadium.getResourceCounts();
    assert.deepEqual(Object.assign({}, after), { geometries: 0, materials: 0, textures: 0, renderTargets: 0, shadowMaps: 0, canvases: 0 });
  }
  assert.equal(mock.counts.contextLost, 3, "forceContextLoss must run on every dispose cycle");
  assert.equal(mock.counts.shadowMapDisposed, 3, "shadow.map must be disposed on every cycle");
  assert.equal(mock.counts.renderListsDisposed, 3, "renderLists must be disposed on every cycle");
  assert.equal(mock.counts.rendererDisposed, 3, "renderer must be disposed on every cycle");
});

test("JOH-135 wired in index.html, ballgame.js, homerun.js, and sports-core.js (no empty catch)", () => {
  const bpIdx = indexHtml.indexOf('<script src="ballpark3d.js"></script>');
  const stIdx = indexHtml.indexOf('<script src="sports-stadium.js"></script>');
  const bgIdx = indexHtml.indexOf('<script src="ballgame.js"></script>');
  assert.ok(bpIdx > 0 && stIdx > bpIdx && bgIdx > stIdx);
  for (const [label, src] of [["ballgame.js", ballgameSrc], ["homerun.js", homerunSrc], ["sports-core.js", coreSrc]]) {
    assert.ok(src.includes("CASportsStadium.render(") || src.includes("_pk.render("), label + " missing stadium render hook");
    assert.ok(src.includes("CASportsStadium.dispose()"), label + " missing stadium dispose hook");
  }
  assert.ok(!/catch\s*\([^)]*\)\s*\{\s*\}/.test(stadiumSrc), "sports-stadium.js must have zero empty catch blocks");
  assert.ok(!/navigator\.gpu|requestAdapter/.test(stadiumSrc), "sports-stadium.js must stay WebGL2 only (no WebGPU)");
});

console.log(`tests/joh135-stadium-hero.test.mjs: ALL ${passed}/7 TESTS PASSED`);
