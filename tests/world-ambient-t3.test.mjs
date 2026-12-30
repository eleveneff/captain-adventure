import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const rootDir = path.resolve(process.cwd());
const modPath = path.join(rootDir, "world-ambient-t3.js");
const modSrc = fs.readFileSync(modPath, "utf8");
const trackSrc = fs.readFileSync(path.join(rootDir, "v82-track.js"), "utf8");
const sandbox = { window: {}, document: { hidden: false, body: { classList: { contains: () => false } } }, module: { exports: {} }, console };
vm.runInNewContext(modSrc, sandbox, { filename: "world-ambient-t3.js" });
const T3 = sandbox.window.CAWorldAmbientT3;

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log("  PASS ", name);
}

// Minimal WebGL2 Three.js mock for headless lifecycle, pause, and draw-count assertions.
function makeMockTHREE() {
  class Disposable {
    constructor() { this.disposed = false; }
    dispose() { this.disposed = true; }
  }
  class BufferAttribute {
    constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; }
  }
  class BufferGeometry extends Disposable {
    constructor() { super(); this.attributes = {}; this.type = "BufferGeometry"; }
    setAttribute(k, v) { this.attributes[k] = v; }
    computeVertexNormals() { this.normalsComputed = true; }
  }
  class BoxGeometry extends BufferGeometry {
    constructor(w, h, d) { super(); this.type = "BoxGeometry"; this.parameters = { width: w, height: h, depth: d }; }
  }
  class OctahedronGeometry extends BufferGeometry {
    constructor(r, d) { super(); this.type = "OctahedronGeometry"; this.parameters = { radius: r, detail: d }; }
  }
  class MeshBasicMaterial extends Disposable {
    constructor(opts) { super(); Object.assign(this, opts || {}); }
  }
  class MeshStandardMaterial extends Disposable {
    constructor(opts) { super(); Object.assign(this, opts || {}); }
  }
  class Color {
    constructor() { this.hex = 0; }
    setHex(h) { this.hex = h; return this; }
  }
  class Matrix4 {
    constructor() { this.m = [0, 0, 0]; }
    makeTranslation(x, y, z) { this.m = [x, y, z]; return this; }
    clone() { const c = new Matrix4(); c.m = [...this.m]; return c; }
  }
  class Object3D {
    constructor() {
      this.name = "";
      this.visible = true;
      this.children = [];
      this.parent = null;
      this.userData = {};
      this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
      this.rotation = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
      this.scale = { x: 1, y: 1, z: 1, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
      this.matrix = new Matrix4();
    }
    add(child) { child.parent = this; this.children.push(child); }
    remove(child) {
      const idx = this.children.indexOf(child);
      if (idx !== -1) this.children.splice(idx, 1);
      child.parent = null;
    }
    updateMatrix() {
      this.matrix.m = [this.position.x, this.position.y, this.position.z];
    }
    traverse(fn) {
      fn(this);
      for (const c of this.children) c.traverse(fn);
    }
  }
  class Group extends Object3D {
    constructor() { super(); this.isGroup = true; }
  }
  class Mesh extends Object3D {
    constructor(geo, mat) { super(); this.isMesh = true; this.geometry = geo; this.material = mat; }
  }
  class InstancedMesh extends Mesh {
    constructor(geo, mat, count) {
      super(geo, mat);
      this.isInstancedMesh = true;
      this.count = count;
      this.instanceMatrix = { needsUpdate: false, data: new Array(count).fill(null) };
      this.instanceColor = { needsUpdate: false, data: new Array(count).fill(null) };
    }
    setMatrixAt(i, m) { this.instanceMatrix.data[i] = [...m.m]; }
    setColorAt(i, c) { this.instanceColor.data[i] = c.hex; }
  }
  return {
    DoubleSide: 2,
    BufferAttribute, BufferGeometry, BoxGeometry, OctahedronGeometry,
    MeshBasicMaterial, MeshStandardMaterial, Color, Matrix4,
    Object3D, Group, Mesh, InstancedMesh
  };
}

function makeMockEnv({ hidden = false, videoPause = false, osReduced = false, gameReduced = false } = {}) {
  const listeners = { doc: [], mq: [] };
  const mq = {
    matches: osReduced,
    addEventListener(type, fn) { listeners.mq.push({ type, fn }); },
    removeEventListener(type, fn) { listeners.mq = listeners.mq.filter((l) => !(l.type === type && l.fn === fn)); }
  };
  const doc = {
    hidden,
    body: { classList: { contains: (cls) => cls === "ca-reduce-motion" && gameReduced } },
    addEventListener(type, fn) { listeners.doc.push({ type, fn }); },
    removeEventListener(type, fn) { listeners.doc = listeners.doc.filter((l) => !(l.type === type && l.fn === fn)); }
  };
  const win = {
    __videoPause: videoPause,
    CAReduceMotion: gameReduced,
    matchMedia: () => mq
  };
  return { win, doc, mq, listeners };
}

console.log("=== Captain Adventure Tier 3 (JOH-92) Test Suite ===");

test("1. Strictly WebGL2-only, zero CDN imports, zero setInterval, zero silent catches", () => {
  assert.doesNotMatch(modSrc, /\bWebGPURenderer\b|\bnavigator\.gpu\b/i);
  assert.doesNotMatch(modSrc, /https?:\/\/(cdn\.jsdelivr\.net|unpkg\.com)/i);
  assert.doesNotMatch(modSrc, /\bsetInterval\s*\(/);
  assert.doesNotMatch(modSrc, /catch\s*(\([^)]*\))?\s*\{\s*\}/);
});

test("2. Wayfinding target selection skips visited landmarks and hides when complete", () => {
  const origin = { x: 0, y: 1.5, z: 0 };
  const first = T3.selectNextTarget(origin, T3.DEFAULT_TARGETS, new Set());
  assert.equal(first.id, "cartographer");
  const second = T3.selectNextTarget(origin, T3.DEFAULT_TARGETS, new Set(["home", "cartographer", "chronicle"]));
  assert.equal(second.id, "harbor");
  const allVisited = new Set(T3.DEFAULT_TARGETS.map((t) => t.id));
  assert.equal(T3.selectNextTarget(origin, T3.DEFAULT_TARGETS, allVisited), null);
});

test("3. Wayfinding Bezier arc lifts cleanly above ocean horizon", () => {
  const p0 = T3.computeArcPoint({ x: 0, y: 1.5, z: 0 }, { x: 40, y: 2.0, z: -20 }, 0.0);
  const pm = T3.computeArcPoint({ x: 0, y: 1.5, z: 0 }, { x: 40, y: 2.0, z: -20 }, 0.5);
  const p1 = T3.computeArcPoint({ x: 0, y: 1.5, z: 0 }, { x: 40, y: 2.0, z: -20 }, 1.0);
  assert.ok(pm.y > p0.y && pm.y > p1.y, "midpoint should arch higher than endpoints");
  assert.ok(pm.y > 7.0, "arc should stay clearly above horizon");
});

test("4. Ambient pose math produces finite gull, butterfly, buoy, and spray transforms", () => {
  const g = T3.computeGullPose({ cx: 0, cz: 0, radius: 12, baseY: 10, speed: 0.2, flapRate: 5, phase: 0.4 }, 1.2);
  const b = T3.computeButterflyPose({ cx: 2, cz: 3, radius: 2, baseY: 1.5, speed: 1, flapRate: 12, phase: 0.1 }, 0.8);
  const l = T3.computeBuoyPose({ x: 10, z: -12, baseY: 1.05, phase: 0.5 }, 2.1);
  assert.ok(isFinite(g.x) && isFinite(g.y) && g.flap > 0.4 && g.flap <= 1.01);
  assert.ok(isFinite(b.x) && isFinite(b.y) && b.wingScale > 0.3 && b.wingScale <= 1.15);
  assert.ok(Math.abs(l.swayX) <= 0.09 && Math.abs(l.swayZ) <= 0.08);
  const scNear = T3.computeSprayScale(10, 0.8);
  const scFar = T3.computeSprayScale(60, 0.8);
  assert.ok(scFar > scNear, "sea spray scales up with camera distance");
});

test("5. Motion & pause guards freeze animation under OS reduce, game reduce, __videoPause, and document.hidden", () => {
  const cases = [
    { label: "OS prefers-reduced-motion", opts: { osReduced: true } },
    { label: "in-game CAReduceMotion", opts: { gameReduced: true } },
    { label: "window.__videoPause", opts: { videoPause: true } },
    { label: "document.hidden", opts: { hidden: true } }
  ];
  for (const c of cases) {
    const THREE = makeMockTHREE();
    const scene = new THREE.Group();
    const env = makeMockEnv(c.opts);
    const h = T3.create({ THREE, scene, window: env.win, document: env.doc });
    const gulls = h.root.children.find((x) => x.name === "ca-t3-gulls");
    const snap = JSON.stringify(gulls.instanceMatrix.data);
    const moved = h.step(0.016, { origin: { x: 0, y: 1.5, z: 0 } });
    assert.equal(moved, false, `${c.label} must pause step()`);
    assert.equal(JSON.stringify(gulls.instanceMatrix.data), snap, `${c.label} must not mutate instance matrices`);
    assert.equal(h.getStats().activeFrames, 0);
    assert.equal(h.getStats().pausedFrames, 1);
    h.dispose();
  }
});

test("6. Active step advances all 5 instanced layers cleanly (total 5 draw calls)", () => {
  const THREE = makeMockTHREE();
  const scene = new THREE.Group();
  const env = makeMockEnv();
  const h = T3.create({ THREE, scene, window: env.win, document: env.doc });
  assert.equal(h.getStats().drawCalls, 5);
  assert.equal(h.root.children.length, 5);
  for (const child of h.root.children) {
    assert.equal(child.isInstancedMesh, true);
    assert.equal(child.castShadow, false);
  }
  const gulls = h.root.children.find((x) => x.name === "ca-t3-gulls");
  const snap0 = JSON.stringify(gulls.instanceMatrix.data);
  const moved = h.step(0.032, { origin: { x: 0, y: 1.5, z: 0 }, visited: new Set(["home"]) });
  assert.equal(moved, true);
  assert.notEqual(JSON.stringify(gulls.instanceMatrix.data), snap0);
  assert.equal(h.getStats().lastTargetId, "cartographer");
  h.dispose();
});

test("7. Legacy PropKit upgrade swaps eligible static BoxGeometry and skips InstancedMesh/dynamic", () => {
  const THREE = makeMockTHREE();
  const root = new THREE.Group();
  const staticBox = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 1), new THREE.MeshStandardMaterial());
  staticBox.name = "dock-crate";
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial(), 4);
  inst.name = "dock-posts";
  const boat = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 4), new THREE.MeshStandardMaterial());
  boat.name = "harbor-boat";
  root.add(staticBox); root.add(inst); root.add(boat);

  let cBoxCalls = 0;
  const mockPropKit = {
    cBox(w, h, d, b) {
      cBoxCalls++;
      const g = new THREE.BufferGeometry();
      g.type = "ExtrudeGeometry";
      g.params = { w, h, d, b };
      return g;
    }
  };
  const summary = T3.upgradeLegacyBoxes(root, THREE, mockPropKit);
  assert.equal(summary.upgraded, 1);
  assert.equal(cBoxCalls, 1);
  assert.equal(staticBox.geometry.type, "ExtrudeGeometry");
  assert.equal(inst.geometry.type, "BoxGeometry");
  assert.equal(boat.geometry.type, "BoxGeometry");
});

test("8. Dispose cleans up root, geometries, materials, and event listeners", () => {
  const THREE = makeMockTHREE();
  const scene = new THREE.Group();
  const env = makeMockEnv();
  const h = T3.create({ THREE, scene, window: env.win, document: env.doc });
  assert.equal(env.listeners.doc.length, 1);
  assert.equal(env.listeners.mq.length, 1);
  const children = [...h.root.children];
  h.dispose();
  assert.equal(scene.children.length, 0);
  assert.equal(env.listeners.doc.length, 0);
  assert.equal(env.listeners.mq.length, 0);
  for (const c of children) {
    assert.equal(c.geometry.disposed, true);
    assert.equal(c.material.disposed, true);
  }
  assert.equal(h.step(0.016), false);
});

test("9. v82-track.js uses guarded PropKit.cBox helper for upgraded legacy trackside boxes", () => {
  assert.match(trackSrc, /function makeTrackBox\(THREE, w, h, d, bevel\)/);
  assert.match(trackSrc, /pk\.cBox\(w, h, d, b\)/);
  assert.match(trackSrc, /new THREE\.BoxGeometry\(w, h, d\)/);
});


test("10. P1 real prop-kit.js integration: buildLegacyDockCluster merges cleanly via createMerger", () => {
  class PKAttr {
    constructor(array, itemSize) {
      this.array = array;
      this.itemSize = itemSize;
      this.count = Math.floor(array.length / itemSize);
    }
    getX(i) { return this.array[i * this.itemSize]; }
    getY(i) { return this.array[i * this.itemSize + 1]; }
    getZ(i) { return this.array[i * this.itemSize + 2]; }
  }
  class PKGeo {
    constructor() { this.attributes = {}; this.type = "BufferGeometry"; this.disposed = false; }
    setAttribute(k, v) { this.attributes[k] = v; return this; }
    getAttribute(k) { return this.attributes[k] || null; }
    toNonIndexed() { return this.clone(); }
    clone() {
      const c = new PKGeo();
      for (const [k, v] of Object.entries(this.attributes)) {
        c.attributes[k] = new PKAttr(new Float32Array(v.array), v.itemSize);
      }
      return c;
    }
    applyMatrix4(m4) {
      const p = this.attributes.position;
      const e = m4.elements;
      if (p && e) {
        const arr = new Float32Array(p.array);
        for (let i = 0; i < arr.length; i += 3) {
          arr[i] += e[12]; arr[i + 1] += e[13]; arr[i + 2] += e[14];
        }
        this.attributes.position = new PKAttr(arr, 3);
      }
      return this;
    }
    scale(x, y, z) {
      const p = this.attributes.position;
      if (p) {
        const arr = new Float32Array(p.array);
        for (let i = 0; i < arr.length; i += 3) {
          arr[i] *= x; arr[i + 1] *= y; arr[i + 2] *= z;
        }
        this.attributes.position = new PKAttr(arr, 3);
      }
      return this;
    }
    translate(x, y, z) { return this.applyMatrix4({ elements: [1,0,0,0, 0,1,0,0, 0,0,1,0, x,y,z,1] }); }
    computeVertexNormals() {
      const p = this.attributes.position;
      if (!p) return;
      const n = new Float32Array(p.array.length);
      for (let i = 0; i < n.length; i += 3) n[i + 1] = 1;
      this.attributes.normal = new PKAttr(n, 3);
    }
    dispose() { this.disposed = true; }
  }
  class PKBox extends PKGeo {
    constructor(w, h, d) {
      super();
      this.type = "BoxGeometry";
      this.parameters = { width: w, height: h, depth: d };
      const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
      // Minimal valid 2-triangle top/side slab for merger tests (non-zero area)
      this.setAttribute("position", new PKAttr(new Float32Array([
        -hw, hh, hd,   hw, hh, hd,   hw, hh, -hd,
        -hw, hh, hd,   hw, hh, -hd, -hw, hh, -hd
      ]), 3));
      this.setAttribute("normal", new PKAttr(new Float32Array([
        0,1,0, 0,1,0, 0,1,0, 0,1,0, 0,1,0, 0,1,0
      ]), 3));
    }
  }
  class PKMat {
    constructor(opts) { Object.assign(this, opts || {}); this.disposed = false; }
    dispose() { this.disposed = true; }
  }
  class PKMatrix4 {
    constructor() { this.isMatrix4 = true; this.elements = [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]; }
    makeTranslation(x, y, z) { this.elements[12] = x; this.elements[13] = y; this.elements[14] = z; return this; }
  }
  class PKObj {
    constructor() { this.children = []; this.name = ""; }
    add(c) { this.children.push(c); }
  }
  class PKMesh extends PKObj {
    constructor(geo, mat) { super(); this.isMesh = true; this.geometry = geo; this.material = mat; }
  }
  const PKTHREE = {
    BufferGeometry: PKGeo,
    BufferAttribute: PKAttr,
    BoxGeometry: PKBox,
    MeshStandardMaterial: PKMat,
    Matrix4: PKMatrix4,
    Group: PKObj,
    Mesh: PKMesh
  };
  const pkSrc = fs.readFileSync(path.join(rootDir, "prop-kit.js"), "utf8");
  const pkSandbox = { window: { THREE: PKTHREE }, console };
  vm.runInNewContext(pkSrc, pkSandbox, { filename: "prop-kit.js" });
  const realPropKit = pkSandbox.window.PropKit;
  assert.ok(realPropKit && typeof realPropKit.createMerger === "function");

  const res = T3.buildLegacyDockCluster(PKTHREE, realPropKit, { name: "test-dock" });
  assert.ok(res.drawCount >= 1 && res.drawCount < 5, `expected merged drawCount < 5, got ${res.drawCount}`);
  assert.equal(res.group.children.length, res.drawCount);
  let totalVerts = 0;
  let totalColorVerts = 0;
  for (const m of res.group.children) {
    totalVerts += m.geometry.getAttribute("position").count;
    totalColorVerts += m.geometry.getAttribute("color").count;
  }
  assert.equal(totalVerts, 30);
  assert.equal(totalColorVerts, 30);
  assert.equal(res.disposables.length, 1 + res.drawCount); // [mat, ...mergedGeos]
});

test("11. P3 upgradeLegacyBoxes skips textured materials and refcounts shared BufferGeometry", () => {
  const THREE = makeMockTHREE();
  const root = new THREE.Group();
  const sharedGeo = new THREE.BoxGeometry(2, 1, 1);
  const plain = new THREE.Mesh(sharedGeo, new THREE.MeshStandardMaterial());
  plain.name = "crate-plain";
  const textured = new THREE.Mesh(sharedGeo, new THREE.MeshStandardMaterial({ map: { id: "tex1" } }));
  textured.name = "sign-tex";
  const matArrayTex = new THREE.Mesh(
    new THREE.BoxGeometry(2, 1, 1),
    [new THREE.MeshStandardMaterial(), new THREE.MeshStandardMaterial({ map: { id: "tex2" } })]
  );
  matArrayTex.name = "sign-multi";
  root.add(plain); root.add(textured); root.add(matArrayTex);

  const mockPropKit = {
    cBox(w, h, d, b) {
      const g = new THREE.BufferGeometry();
      g.type = "ExtrudeGeometry";
      g.params = { w, h, d, b };
      return g;
    }
  };
  const summary = T3.upgradeLegacyBoxes(root, THREE, mockPropKit);
  assert.equal(summary.upgraded, 1);
  assert.equal(summary.deferredDisposals, 1);
  assert.equal(sharedGeo.disposed, false, "shared geometry still used by textured mesh must NOT be disposed");
  assert.equal(plain.geometry.type, "ExtrudeGeometry");
  assert.equal(textured.geometry.type, "BoxGeometry");
  assert.equal(matArrayTex.geometry.type, "BoxGeometry");
});

test("12. P4 gull and butterfly wing triangles wind CCW with +Y normals", () => {
  const THREE = makeMockTHREE();
  const scene = new THREE.Group();
  const env = makeMockEnv();
  const h = T3.create({ THREE, scene, window: env.win, document: env.doc });
  function assertUpwardNormals(meshName) {
    const mesh = h.root.children.find((x) => x.name === meshName);
    const pos = mesh.geometry.attributes.position.array;
    for (let i = 0; i < pos.length; i += 9) {
      const ux = pos[i + 3] - pos[i], uy = pos[i + 4] - pos[i + 1], uz = pos[i + 5] - pos[i + 2];
      const vx = pos[i + 6] - pos[i], vy = pos[i + 7] - pos[i + 1], vz = pos[i + 8] - pos[i + 2];
      const ny = uz * vx - ux * vz;
      assert.ok(ny > 0, `${meshName} tri ${i / 9} normal ny=${ny} must be > 0`);
    }
  }
  assertUpwardNormals("ca-t3-gulls");
  assertUpwardNormals("ca-t3-butterflies");
  h.dispose();
});

test("13. P2 v82-track.js keeps BoxGeometry on 4 textured signs and makeTrackBox on 9 untextured boxes", () => {
  const makeTrackBoxCalls = (trackSrc.match(/(?<!function )\bmakeTrackBox\(THREE,/g) || []).length;
  assert.equal(makeTrackBoxCalls, 9, `expected 9 untextured makeTrackBox calls, got ${makeTrackBoxCalls}`);
  assert.match(trackSrc, /const chevGeo = new THREE\.BoxGeometry\(2\.2, 1\.5, 0\.14\);/);
  assert.match(trackSrc, /new THREE\.BoxGeometry\(9\.6, 1\.65, 0\.42\),/);
  assert.match(trackSrc, /new THREE\.BoxGeometry\(8\.8, 1\.15, 0\.28\),/);
  assert.match(trackSrc, /new THREE\.BoxGeometry\(1\.45, 0\.96, 0\.12\),/);
});

test("14. getCA resolves window.CaptainAdventure for live boat origin, visited state, and camera scaling", () => {
  const THREE = makeMockTHREE();
  const scene = new THREE.Group();
  const env = makeMockEnv();
  env.win.CaptainAdventure = {
    scene,
    getMode: () => "motorboat",
    VEH: { motorboat: { obj: { position: { x: 400, y: 0.5, z: 200 } } } },
    captain: { position: { x: 0, y: 1.5, z: 0 } },
    camera: { position: { x: 400, y: 10, z: 240 } },
    state: () => ({ v51: { landmarks: { home: true, cartographer: true } } })
  };
  const h = T3.create({ THREE, window: env.win, document: env.doc });
  const moved = h.step(0.032);
  assert.equal(moved, true);
  assert.equal(h.getStats().lastTargetId, "pearl_harbor");
  h.dispose();
});

test("15. Pearl Harbor target stays active while unfinished and clears once quest is completed", () => {
  const phTarget = T3.DEFAULT_TARGETS.find((t) => t.id === "pearl_harbor");
  assert.ok(phTarget, "DEFAULT_TARGETS must include pearl_harbor");
  assert.equal(phTarget.x, 420);
  assert.equal(phTarget.z, 210);

  const THREE = makeMockTHREE();
  const scene = new THREE.Group();
  const env = makeMockEnv();
  let phCompleted = false;
  env.win.__pearlHarbor = { getQuestState: () => ({ completed: phCompleted }) };
  const visitedBase = new Set(T3.DEFAULT_TARGETS.filter((t) => t.id !== "pearl_harbor").map((t) => t.id));
  const h = T3.create({ THREE, scene, window: env.win, document: env.doc });

  h.step(0.032, { origin: { x: 350, y: 1.5, z: 180 }, visited: visitedBase });
  assert.equal(h.getStats().lastTargetId, "pearl_harbor");

  phCompleted = true;
  h.step(0.032, { origin: { x: 350, y: 1.5, z: 180 }, visited: visitedBase });
  assert.equal(h.getStats().lastTargetId, null);
  h.dispose();
});

test("16. 5-cycle attach/step/dispose leaves 0 scene children, 0 listeners, and all GPU objects disposed", () => {
  const THREE = makeMockTHREE();
  const scene = new THREE.Group();
  const env = makeMockEnv();
  for (let cycle = 0; cycle < 5; cycle++) {
    const h1 = T3.attach({ THREE, scene, window: env.win, document: env.doc });
    const h2 = T3.attach({ THREE, scene, window: env.win, document: env.doc });
    assert.equal(h1, h2, "attach() must return existing live handle on duplicate call");
    assert.equal(scene.children.length, 1);
    assert.equal(env.listeners.doc.length, 1);
    assert.equal(env.listeners.mq.length, 1);
    const children = [...h1.root.children];
    assert.equal(h1.step(0.032, { origin: { x: 0, y: 1.5, z: 0 } }), true);
    h1.dispose();
    assert.equal(scene.children.length, 0, `cycle ${cycle + 1} must leave 0 scene children`);
    assert.equal(env.listeners.doc.length, 0, `cycle ${cycle + 1} must leave 0 doc listeners`);
    assert.equal(env.listeners.mq.length, 0, `cycle ${cycle + 1} must leave 0 matchMedia listeners`);
    for (const c of children) {
      assert.equal(c.geometry.disposed, true);
      assert.equal(c.material.disposed, true);
    }
  }
});

test("17. index.html pageshow guards against nulling live __ambientT3 and passes propKit", () => {
  const idxSrc = fs.readFileSync(path.join(rootDir, "index.html"), "utf8");
  assert.match(idxSrc, /CAWorldAmbientT3\.attach\(\{[^}]*propKit:\s*window\.PropKit/);
  assert.match(idxSrc, /var t3 = window\.__ambientT3;\s*if \(t3 && t3\.getStats && t3\.getStats\(\)\.disposed\) window\.__ambientT3 = null;/);
  assert.match(idxSrc, /var ph = window\.__pearlHarbor;\s*if \(ph && ph\.getStats && ph\.getStats\(\)\.disposed\) window\.__pearlHarbor = null;/);
});

test("18. live CaptainAdventure.mode tracks the boat when getMode is absent", () => {
  const THREE = makeMockTHREE();
  const scene = new THREE.Group();
  const env = makeMockEnv();
  env.win.CaptainAdventure = {
    scene,
    mode: "motorboat",
    VEH: { motorboat: { obj: { position: { x: 360, y: 0.5, z: 180 } } } },
    captain: { position: { x: 0, y: 1.5, z: 0 } },
    camera: { position: { x: 360, y: 8, z: 170 } },
    state: () => ({ v51: { landmarks: { home: true, cartographer: true, chronicle: true, harbor: true, liberty: true, rushmore: true, arch: true } } })
  };
  const h = T3.create({ THREE, window: env.win, document: env.doc });
  h.step(0.032);
  assert.equal(h.getStats().lastTargetId, "pearl_harbor");
  let arc = null;
  h.root.traverse((o) => { if (o.name === "ca-t3-wayfinding-arc") arc = o; });
  assert.ok(arc, "wayfinding arc exists");
  const first = arc.instanceMatrix.data[0];
  assert.ok(first, "arc bead matrix written");
  const x = first[0], z = first[2];
  assert.ok(Math.hypot(x - 360, z - 180) < 40, "arc should start near the boat, got " + x + "," + z);
  h.dispose();
});

test("19. ambient InstancedMeshes opt out of pack-draws.js origin culling and stay visible along boat route to Pearl Harbor", () => {
  const THREE = makeMockTHREE();
  const scene = new THREE.Group();
  const env = makeMockEnv();
  const boatPos = { x: 27, y: 0.5, z: 11 };
  const camPos = { x: 27, y: 8, z: 1 };
  const visited = { home: true, cartographer: true, chronicle: true, harbor: true, liberty: true, rushmore: true, arch: true };
  env.win.CaptainAdventure = {
    scene,
    mode: "motorboat",
    VEH: { motorboat: { obj: { position: boatPos } } },
    captain: { position: { x: 0, y: 1.5, z: 0 } },
    camera: { position: camPos },
    state: () => ({ v51: { landmarks: visited } })
  };
  const h = T3.create({ THREE, window: env.win, document: env.doc });

  // Every ambient InstancedMesh must carry pack-draws.js opt-out flags so
  // origin-centered farBits/farProps distance culling (>150m from 0,0) cannot hide it.
  assert.equal(h.root.children.length, 5);
  for (const child of h.root.children) {
    assert.equal(child.frustumCulled, false, `${child.name} must disable frustumCulled`);
    assert.equal(child.userData && child.userData.fxPart, true, `${child.name} must set userData.fxPart=true`);
    assert.equal(child.userData && child.userData.keepUnpacked, true, `${child.name} must set userData.keepUnpacked=true`);
    assert.equal(child.userData && child.userData.packKeep, true, `${child.name} must set userData.packKeep=true`);
    assert.equal(child.userData && child.userData.noTrim, true, `${child.name} must set userData.noTrim=true`);
  }

  let arc = null;
  h.root.traverse((o) => { if (o.name === "ca-t3-wayfinding-arc") arc = o; });
  assert.ok(arc, "wayfinding arc exists");
  assert.notEqual(arc.material.color, 0xffe066, "wayfinding bead color must not blend into pale yellow sand");
  assert.ok(arc.material.opacity >= 0.85, "wayfinding bead opacity must stay crisp over sand and water");
  assert.ok((arc.renderOrder || 0) >= 2, "wayfinding arc should composite after opaque water/terrain");

  // Simulate sailing across near, mid, and far positions toward Pearl Harbor (420, 3.5, 210)
  // including pack-draws.js farBits culling pass (>150m from world origin).
  const waypoints = [
    { name: "near-home-dock", x: 27, y: 0.5, z: 11 },
    { name: "mid-open-ocean", x: 200, y: 0.5, z: 100 },
    { name: "far-pearl-approach", x: 360, y: 0.5, z: 180 }
  ];
  for (const wp of waypoints) {
    boatPos.x = wp.x; boatPos.y = wp.y; boatPos.z = wp.z;
    camPos.x = wp.x; camPos.y = 8; camPos.z = wp.z - 10;
    assert.equal(h.step(0.032), true, `step should advance at ${wp.name}`);
    assert.equal(h.getStats().lastTargetId, "pearl_harbor", `target must be pearl_harbor at ${wp.name}`);
    // Simulate pack-draws.js farBits loop (line 607): skip meshes with userData.fxPart
    const camDistFromOrigin = Math.hypot(camPos.x, camPos.y, camPos.z);
    if (!(arc.userData && arc.userData.fxPart) && camDistFromOrigin >= 150) {
      arc.visible = false;
    }
    assert.equal(arc.visible, true, `wayfinding arc must stay visible at ${wp.name} (${camDistFromOrigin.toFixed(1)}m from origin)`);
    assert.equal(arc.instanceMatrix.data.length, h.getStats().counts.wayfindingBeads);
    for (let i = 0; i < arc.instanceMatrix.data.length; i++) {
      const m = arc.instanceMatrix.data[i];
      assert.ok(isFinite(m[0]) && isFinite(m[1]) && isFinite(m[2]), `bead ${i} finite at ${wp.name}`);
      assert.ok(m[1] > 0.5, `bead ${i} must sit above ocean surface at ${wp.name}, got y=${m[1]}`);
    }
  }
  h.dispose();
});

console.log(`ALL ${passed}/19 JOH-92 TIER 3 CHECKS PASSED.`);
