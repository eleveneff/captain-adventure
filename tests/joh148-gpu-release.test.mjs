/* JOH-148: Zero-browser Node pre-check for stadium GPU resource release,
 * test end-card 48x48 tap targets, and iPad 1194x834 2-column test menu layout.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const STADIUM_SRC = fs.readFileSync(path.join(ROOT, "sports-stadium.js"), "utf8");
const MENU_SRC = fs.readFileSync(path.join(ROOT, "minigames-test-menu.js"), "utf8");
const INDEX_SRC = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log("PASS " + name);
}

test("1 sports-stadium.js disposes InstancedMesh buffers and tracks/releases raw GL handles before forceContextLoss", () => {
  assert.match(STADIUM_SRC, /function createGlTracker\(canvas\)/, "createGlTracker helper defined");
  for (const [c, d] of [
    ["createBuffer", "deleteBuffer"],
    ["createTexture", "deleteTexture"],
    ["createFramebuffer", "deleteFramebuffer"],
    ["createRenderbuffer", "deleteRenderbuffer"]
  ]) {
    assert.ok(STADIUM_SRC.includes(`"${c}"`) && STADIUM_SRC.includes(`"${d}"`), `tracks ${c}/${d}`);
  }
  assert.match(STADIUM_SRC, /isInstancedMesh/, "dispose traverses InstancedMesh objects");
  assert.match(STADIUM_SRC, /if \(_state\.sphInst\) disposeInst\(_state\.sphInst\)/, "explicitly disposes sphInst");
  assert.match(STADIUM_SRC, /if \(_state\.boxInst\) disposeInst\(_state\.boxInst\)/, "explicitly disposes boxInst");
  assert.match(STADIUM_SRC, /restoreGetContext\(\)/, "restores canvas.getContext after renderer init");

  const relIdx = STADIUM_SRC.indexOf("releaseRemaining()");
  const lossIdx = STADIUM_SRC.indexOf("forceContextLoss()", relIdx);
  assert.ok(relIdx > 0 && lossIdx > relIdx, "releaseRemaining() runs before forceContextLoss()");
});

test("2 5-cycle mock WebGL2 mount/dispose releases all buffers, textures, framebuffers, and contexts", () => {
  // Simulate Three.js r186 leak: 2 InstancedMesh (4 buffers), 4 fallback textures, 3 internal framebuffers
  const live = { buffers: 0, textures: 0, framebuffers: 0, renderbuffers: 0, contexts: 0 };
  const allCreated = { buffers: 0, textures: 0, framebuffers: 0, renderbuffers: 0, contexts: 0 };
  const allDeleted = { buffers: 0, textures: 0, framebuffers: 0, renderbuffers: 0, contexts: 0 };

  function makeFakeGL() {
    const sets = {
      buffers: new Set(),
      textures: new Set(),
      framebuffers: new Set(),
      renderbuffers: new Set()
    };
    const makePair = (key) => [
      () => {
        const o = { key, id: ++allCreated[key] };
        sets[key].add(o);
        live[key]++;
        return o;
      },
      (o) => {
        if (o && sets[key].delete(o)) {
          allDeleted[key]++;
          live[key]--;
        }
      }
    ];
    const [createBuffer, deleteBuffer] = makePair("buffers");
    const [createTexture, deleteTexture] = makePair("textures");
    const [createFramebuffer, deleteFramebuffer] = makePair("framebuffers");
    const [createRenderbuffer, deleteRenderbuffer] = makePair("renderbuffers");
    return { createBuffer, deleteBuffer, createTexture, deleteTexture, createFramebuffer, deleteFramebuffer, createRenderbuffer, deleteRenderbuffer };
  }

  function makeVec3() { return { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }, copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; } }; }
  function makeMat() { return { dispose() {} }; }
  function makeGeo() { return { dispose() {}, setAttribute() {}, setIndex() {}, computeVertexNormals() {} }; }
  function makeObj() {
    const o = {
      position: makeVec3(), rotation: { x: 0, y: 0, z: 0, order: "XYZ" }, scale: makeVec3(),
      children: [], isMesh: false, isInstancedMesh: false, frustumCulled: true, visible: true, count: 0,
      add(c) { this.children.push(c); return this; },
      traverse(fn) { fn(this); for (const c of this.children) if (c.traverse) c.traverse(fn); },
      dispose() {}
    };
    return o;
  }

  let instDisposed = 0;
  let glCtxsLost = 0;

  function FakeWebGLRenderer({ canvas }) {
    const gl = canvas.getContext("webgl2");
    live.contexts++;
    allCreated.contexts++;
    // Three.js r186 allocates 4 default fallback textures + 3 internal framebuffers not deleted by dispose()
    const leakedTex = [gl.createTexture(), gl.createTexture(), gl.createTexture(), gl.createTexture()];
    const leakedFbs = [gl.createFramebuffer(), gl.createFramebuffer(), gl.createFramebuffer()];
    void leakedTex; void leakedFbs;
    this.shadowMap = { enabled: false, autoUpdate: false };
    this.renderLists = { dispose() {} };
    this.setPixelRatio = () => {};
    this.setSize = () => {};
    this.render = () => {};
    this.dispose = () => {
      // Intentionally does NOT delete the 4 fallback textures or 3 framebuffers, mimicking Three.js r186!
    };
    this.forceContextLoss = () => {
      live.contexts--;
      allDeleted.contexts++;
      glCtxsLost++;
    };
  }

  function FakeInstancedMesh(geo, mat, count) {
    const m = makeObj();
    m.isMesh = true;
    m.isInstancedMesh = true;
    m.geometry = geo;
    m.material = mat;
    m.count = count;
    m.instanceMatrix = { needsUpdate: false };
    m.instanceColor = { needsUpdate: false };
    m.setMatrixAt = () => {};
    m.setColorAt = () => {};
    m._buffers = null;
    m.ensureUploaded = (gl) => {
      if (!m._buffers) m._buffers = [gl.createBuffer(), gl.createBuffer()];
    };
    m.dispose = () => {
      instDisposed++;
      if (m._buffers && lastGL) {
        lastGL.deleteBuffer(m._buffers[0]);
        lastGL.deleteBuffer(m._buffers[1]);
        m._buffers = null;
      }
    };
    if (lastGL) m.ensureUploaded(lastGL);
    return m;
  }

  let lastGL = null;
  function makeCanvas() {
    const c = {
      width: 0, height: 0, style: {}, parentNode: null,
      getContext(type) {
        if (type === "2d") return { fillStyle: "", strokeStyle: "", lineWidth: 1, font: "", textAlign: "", textBaseline: "", fillRect() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, fill() {}, stroke() {}, fillText() {}, clearRect() {}, save() {}, restore() {}, translate() {}, rotate() {}, createLinearGradient: () => ({ addColorStop() {} }) };
        if (type === "webgl2") {
          if (!lastGL) lastGL = makeFakeGL();
          return lastGL;
        }
        return null;
      }
    };
    return c;
  }

  const fakeDoc = {
    createElement(tag) {
      if (tag === "canvas") {
        lastGL = null;
        return makeCanvas();
      }
      return { style: {}, textContent: "", appendChild() {}, removeChild() {}, parentNode: null };
    },
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => []
  };

  const sandbox = {
    location: { search: "?stadium=1" },
    document: fakeDoc,
    console: { warn() {}, info() {} },
    Math, Object, Array, String, Number, Boolean, Date, JSON, Set,
    THREE: {
      WebGLRenderer: FakeWebGLRenderer,
      Scene: function () { const s = makeObj(); s.background = null; s.fog = null; s.environment = null; return s; },
      PerspectiveCamera: function () { const c = makeObj(); c.fov = 32; c.aspect = 1.6; c.near = 0.4; c.far = 1200; c.lookAt = () => {}; c.updateProjectionMatrix = () => {}; return c; },
      Color: function () { this.set = () => this; this.setHex = () => this; },
      HemisphereLight: function () { return makeObj(); },
      DirectionalLight: function () { const l = makeObj(); l.shadow = { map: null }; return l; },
      Mesh: function (g, m) { const o = makeObj(); o.isMesh = true; o.geometry = g; o.material = m; return o; },
      Group: function () { return makeObj(); },
      InstancedMesh: FakeInstancedMesh,
      MeshBasicMaterial: makeMat,
      MeshLambertMaterial: makeMat,
      MeshStandardMaterial: makeMat,
      CircleGeometry: makeGeo,
      RingGeometry: makeGeo,
      ConeGeometry: makeGeo,
      BoxGeometry: makeGeo,
      PlaneGeometry: makeGeo,
      CylinderGeometry: makeGeo,
      SphereGeometry: makeGeo,
      BufferGeometry: makeGeo,
      BufferAttribute: function () {},
      CanvasTexture: function () { this.dispose = () => {}; this.needsUpdate = false; },
      Object3D: function () { const o = makeObj(); o.matrix = {}; o.updateMatrix = () => {}; return o; },
      Vector3: function (x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; this.set = (a, b, c) => { this.x = a; this.y = b; this.z = c; return this; }; this.project = () => this; },
      NoToneMapping: 0,
      DoubleSide: 2,
      FrontSide: 0,
      BackSide: 1,
      RepeatWrapping: 1000,
      LinearFilter: 1006,
      SRGBColorSpace: "srgb"
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(STADIUM_SRC, sandbox, { filename: "sports-stadium.js" });

  // Verify the source creates 2 InstancedMesh objects (sphInst + boxInst) and test dispose() across 5 cycles
  assert.equal((STADIUM_SRC.match(/new THREE\.InstancedMesh\(/g) || []).length, 2, "2 InstancedMesh allocations in sports-stadium.js");

  // Run 5 full createGlTracker + FakeWebGLRenderer + 2 FakeInstancedMesh + dispose cycles
  const trackerFnMatch = STADIUM_SRC.match(/function createGlTracker\(canvas\)\s*\{[\s\S]*?\n  \}/);
  assert.ok(trackerFnMatch, "extracted createGlTracker cleanly");
  const ctx = { warn() {}, Set, Object };
  vm.runInNewContext(trackerFnMatch[0] + ";this.createGlTracker=createGlTracker;", ctx);

  for (let i = 0; i < 5; i++) {
    lastGL = null;
    const canvas = makeCanvas();
    const origGetContext = canvas.getContext;
    const tracker = ctx.createGlTracker(canvas);
    const renderer = new sandbox.THREE.WebGLRenderer({ canvas });
    tracker.restoreGetContext();
    assert.equal(canvas.getContext, origGetContext, `cycle ${i + 1} getContext restored`);
    const inst1 = new FakeInstancedMesh(makeGeo(), makeMat(), 720);
    const inst2 = new FakeInstancedMesh(makeGeo(), makeMat(), 280);
    assert.equal(live.buffers, 4, `cycle ${i + 1} live buffers during play = 4`);
    assert.equal(live.textures, 4, `cycle ${i + 1} live textures during play = 4`);
    assert.equal(live.framebuffers, 3, `cycle ${i + 1} live framebuffers during play = 3`);

    inst1.dispose();
    inst2.dispose();
    renderer.dispose();
    const freed = tracker.releaseRemaining();
    assert.equal(freed.buffers, 0, `cycle ${i + 1} InstancedMesh.dispose already freed all 4 buffers`);
    assert.equal(freed.textures, 4, `cycle ${i + 1} tracker freed 4 leaked WebGLState textures`);
    assert.equal(freed.framebuffers, 3, `cycle ${i + 1} tracker freed 3 leaked WebGLRenderer framebuffers`);
    renderer.forceContextLoss();
  }

  assert.equal(instDisposed, 10, "all 10 InstancedMesh instances disposed across 5 cycles");
  assert.equal(glCtxsLost, 5, "all 5 WebGL contexts lost cleanly");
  assert.deepEqual(live, { buffers: 0, textures: 0, framebuffers: 0, renderbuffers: 0, contexts: 0 }, "zero leaked GPU resources after 5 cycles");
});

test("3 test end-card buttons (XFree customEnd) enforce >= 48x48 px tap targets", () => {
  const xfStart = INDEX_SRC.indexOf("function XFree(){");
  const xfEnd = INDEX_SRC.indexOf("function X(){", xfStart);
  assert.ok(xfStart > 0 && xfEnd > xfStart, "XFree() located in index.html");
  const xfBody = INDEX_SRC.slice(xfStart, xfEnd);
  assert.match(xfBody, /class="mg-again"[^>]*min-width:48px;min-height:48px/, "XFree Play again >= 48x48 px");
  assert.match(xfBody, /class="ghost mg-back"[^>]*min-width:48px;min-height:48px/, "XFree Back >= 48x48 px");
});

test("4 test menu uses 2-column grid for 10 items on iPad 1194x834 and preserves JOH-147 snapshot/restore", () => {
  assert.match(MENU_SRC, /\.ca-mg-test-list\{[^}]*display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/, "2-column grid layout");
  assert.match(MENU_SRC, /@media \(max-width:560px\)\{\.ca-mg-test-list\{grid-template-columns:1fr\}\}/, "narrow phone 1-column fallback");
  assert.match(MENU_SRC, /\.ca-mg-test-item\{[^}]*min-width:48px;min-height:52px/, "touch targets >= 48x52 px");
  assert.ok(MENU_SRC.includes("captureSnapshot"), "JOH-147 captureSnapshot preserved");
  assert.ok(MENU_SRC.includes("restoreSave"), "JOH-147 restoreSave preserved");
});

console.log(`tests/joh148-gpu-release.test.mjs: ALL ${passed}/4 TESTS PASSED`);
