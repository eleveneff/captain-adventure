import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

let passed = 0;
async function check(name, fn) {
  await fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

const read = (f) => fs.readFileSync(f, "utf8");

function makeMockDocument() {
  const classes = new Set();
  const mg = {
    id: "mg",
    isConnected: true,
    classList: {
      add(c) { classes.add(c); },
      remove(c) { classes.delete(c); },
      contains(c) { return classes.has(c); },
    },
  };
  let styleEl = null;
  let getByIdCalls = 0;
  let appendCalls = 0;
  const doc = {
    head: {
      appendChild(el) {
        appendCalls += 1;
        el.isConnected = true;
        styleEl = el;
      },
    },
    documentElement: null,
    getElementById(id) {
      getByIdCalls += 1;
      if (id === "mg") return mg.isConnected ? mg : null;
      if (id === "ca-sports-phone-hud") return styleEl && styleEl.isConnected ? styleEl : null;
      return null;
    },
    createElement(tag) {
      return { tag, id: "", textContent: "", isConnected: false };
    },
  };
  return {
    doc,
    mg,
    classes,
    getStyleEl: () => styleEl,
    getCounts: () => ({ getByIdCalls, appendCalls }),
    resetCounts: () => { getByIdCalls = 0; appendCalls = 0; },
  };
}

function makeFakeCanvas() {
  const ctx = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "",
    textBaseline: "",
    lineJoin: "",
    fillRect() {},
    strokeRect() {},
    clearRect() {},
    closePath() {},
    translate() {},
    rotate() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    fill() {},
    arc() {},
    save() {},
    restore() {},
    scale() {},
    fillText() {},
    createLinearGradient() { return { addColorStop() {} }; },
  };
  return { width: 0, height: 0, getContext() { return ctx; } };
}

function makeFakeThree() {
  let geoCount = 0;
  let matCount = 0;
  let texCount = 0;
  const stats = {
    geoDisposed: 0,
    matDisposed: 0,
    texDisposed: 0,
  };
  class BoxGeometry {
    constructor(w, h, d) { this.id = ++geoCount; this.w = w; this.h = h; this.d = d; this.disposed = 0; }
    dispose() { this.disposed += 1; stats.geoDisposed += 1; }
  }
  class MeshLambertMaterial {
    constructor(opts = {}) { Object.assign(this, opts); this.id = ++matCount; this.disposed = 0; }
    dispose() { this.disposed += 1; stats.matDisposed += 1; }
  }
  class CanvasTexture {
    constructor(canvas) {
      this.id = ++texCount;
      this.canvas = canvas;
      this.userData = {};
      this.repeat = { set() {} };
      this.anisotropy = 1;
      this.disposed = 0;
    }
    dispose() { this.disposed += 1; stats.texDisposed += 1; }
  }
  class Object3D {
    constructor() {
      this.position = { set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
      this.rotation = { set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
      this.scale = { set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
      this.matrix = {};
    }
    updateMatrix() {}
  }
  class InstancedMesh {
    constructor(geometry, material, count) {
      this.geometry = geometry;
      this.material = material;
      this.count = count;
      this.name = "";
      this.parent = null;
      this.instanceMatrix = { needsUpdate: false };
    }
    setMatrixAt() {}
  }
  return {
    THREE: {
      BoxGeometry,
      MeshLambertMaterial,
      CanvasTexture,
      Object3D,
      InstancedMesh,
      SRGBColorSpace: "srgb",
    },
    stats,
  };
}

function makeFakeScene() {
  const children = [];
  return {
    children,
    add(obj) { obj.parent = this; children.push(obj); },
    remove(obj) {
      const idx = children.indexOf(obj);
      if (idx >= 0) children.splice(idx, 1);
      obj.parent = null;
    },
    getObjectByName(name) { return children.find((c) => c.name === name) || null; },
  };
}

// 1. Leave button re() calls def.dispose(g) before g = null, and sports dispose removes .ca-sports-hud
await check("index.html re() calls y.dispose(g) before g = null", () => {
  const html = read("index.html");
  const idx = html.indexOf("function re(){");
  assert.ok(idx !== -1, "function re() found in index.html");
  const slice = html.slice(idx, idx + 450);
  const disposePos = slice.indexOf("y&&y.dispose&&y.dispose(g)");
  const nullPos = slice.indexOf("g=null", disposePos);
  assert.ok(disposePos !== -1, "re() invokes y.dispose(g)");
  assert.ok(nullPos > disposePos, "g = null occurs after y.dispose(g)");
});

// 2. Portrait .mg-x Leave button CSS is >= 44x44
await check("index.html portrait .mg-x tap target is >= 44x44", () => {
  const html = read("index.html");
  const m = html.match(/@media \(max-width:640px\)\{([\s\S]*?)\n\s*\}/);
  assert.ok(m, "@media (max-width:640px) block found");
  const rule = m[1].match(/#mg \.mg-x\{([^}]+)\}/);
  assert.ok(rule, "#mg .mg-x rule found inside portrait media query");
  const body = rule[1];
  const w = Number((body.match(/(?:^|;)width:(\d+)px/) || [])[1]);
  const h = Number((body.match(/(?:^|;)height:(\d+)px/) || [])[1]);
  const mw = Number((body.match(/min-width:(\d+)px/) || [])[1]);
  const mh = Number((body.match(/min-height:(\d+)px/) || [])[1]);
  assert.ok(w >= 44, `width should be >=44, got ${w}`);
  assert.ok(h >= 44, `height should be >=44, got ${h}`);
  assert.ok(mw >= 44, `min-width should be >=44, got ${mw}`);
  assert.ok(mh >= 44, `min-height should be >=44, got ${mh}`);
});

// 3. installPhoneHud() caches DOM lookups and sports update() loops do not call it per frame
await check("sports-feel.js installPhoneHud() avoids per-frame getElementById and recovers on removal", () => {
  const mock = makeMockDocument();
  const sandbox = { window: null, document: mock.doc };
  sandbox.window = sandbox;
  vm.runInNewContext(read("sports-feel.js"), sandbox, { filename: "sports-feel.js" });
  const S = sandbox.CASports;
  assert.ok(S && typeof S.installPhoneHud === "function" && typeof S.removePhoneHud === "function");

  assert.equal(S.installPhoneHud(), true);
  assert.equal(mock.classes.has("ca-sports-hud"), true);
  assert.equal(mock.getCounts().getByIdCalls, 2);
  assert.equal(mock.getCounts().appendCalls, 1);

  mock.resetCounts();
  for (let i = 0; i < 60; i++) assert.equal(S.installPhoneHud(), true);
  assert.equal(mock.getCounts().getByIdCalls, 0, "no getElementById polling when installed");
  assert.equal(mock.getCounts().appendCalls, 0, "style not appended twice");

  // Re-check if class was removed externally
  mock.classes.delete("ca-sports-hud");
  mock.resetCounts();
  assert.equal(S.installPhoneHud(), true);
  assert.equal(mock.classes.has("ca-sports-hud"), true);
  assert.ok(mock.getCounts().getByIdCalls >= 1, "re-checked DOM after class removal");

  // removePhoneHud removes #mg.ca-sports-hud
  assert.equal(S.removePhoneHud(), true);
  assert.equal(mock.classes.has("ca-sports-hud"), false);
});

await check("sports update() loops do not call installPhoneHud() every frame", () => {
  for (const file of ["ballgame.js", "fieldgoal.js", "gridiron.js", "homerun.js"]) {
    const src = read(file);
    const updateIdx = src.indexOf("update: function");
    assert.ok(updateIdx !== -1, `${file} has update: function`);
    const updateBlock = src.slice(updateIdx, updateIdx + 500);
    assert.doesNotMatch(updateBlock, /installPhoneHud/, `${file} update() must not call installPhoneHud()`);
    assert.match(src, /init:\s*function[\s\S]{0,400}installPhoneHud/, `${file} init() calls installPhoneHud()`);
  }
});

// 4. clampAniso respects opts.CA without implicit globals + v82-track.js threading
await check("clampAniso reads opts.CA renderer capability cleanly", async () => {
  const track = await import("../v82-track.js");
  assert.equal(typeof track.clampAniso, "function");
  assert.equal(track.clampAniso(16, { renderer: { capabilities: { getMaxAnisotropy: () => 8 } } }), 8);
  assert.equal(track.clampAniso(2, { renderer: { capabilities: { getMaxAnisotropy: () => 8 } } }), 2);
  assert.equal(track.clampAniso(16, { renderer: { capabilities: { getMaxAnisotropy: () => 2 } } }), 2);
  assert.equal(track.clampAniso(8, null), 4);
  assert.equal(track.clampAniso(0, { renderer: { capabilities: { getMaxAnisotropy: () => 8 } } }), 4);

  const src = read("v82-track.js");
  const anisoLines = src.split("\n").filter((l) => /anisotropy:\s*\d/.test(l));
  assert.ok(anisoLines.length >= 5, "found anisotropy texture options");
  for (const line of anisoLines) {
    assert.match(line, /\bCA\b/, `anisotropy option should pass CA: ${line.trim()}`);
  }
});

// 5. fixV8Posts releases prior stripe texture on rebuild + disposeRallyObject is idempotent per root
await check("fixV8Posts releases prior post-stripe texture on rebuild and disposeRallyObject is idempotent", async () => {
  const prevDoc = globalThis.document;
  globalThis.document = { createElement: makeFakeCanvas };
  try {
    const track = await import("../v82-track.js");
    const { THREE, stats } = makeFakeThree();
    const scene = makeFakeScene();
    const CA = { scene, TRACK_MID: 30, TRACK_IN: 22, TRACK_OUT: 38 };

    const first = track.fixV8Posts(THREE, CA);
    assert.ok(first, "first posts mesh created");
    const tex1 = first.material.map;
    assert.ok(tex1);

    // Calling without rebuild reuses existing mesh without acquiring a second texture
    const same = track.fixV8Posts(THREE, CA);
    assert.equal(same, first);

    // Rebuilding releases prior post-stripe texture and replaces mesh
    const second = track.fixV8Posts(THREE, CA, { rebuild: true });
    assert.notEqual(second, first);
    assert.equal(tex1.disposed, 1, "prior post-stripe texture disposed on rebuild");
    assert.equal(first.geometry.disposed, 1);
    assert.equal(first.material.disposed, 1);

    // disposeRallyObject is idempotent per root
    const tex2 = second.material.map;
    const root = {
      userData: {},
      traverse(fn) { fn(second); },
    };
    const beforeTex = stats.texDisposed;
    const beforeMat = stats.matDisposed;
    const beforeGeo = stats.geoDisposed;
    track.disposeRallyObject(root);
    assert.equal(root.userData.__v82RallyDisposed, true);
    assert.equal(tex2.disposed, 1);
    assert.equal(stats.texDisposed, beforeTex + 1);
    assert.equal(stats.matDisposed, beforeMat + 1);
    assert.equal(stats.geoDisposed, beforeGeo + 1);

    // Second call is a no-op for the same root
    track.disposeRallyObject(root);
    assert.equal(tex2.disposed, 1);
    assert.equal(stats.texDisposed, beforeTex + 1);
    assert.equal(stats.matDisposed, beforeMat + 1);
    assert.equal(stats.geoDisposed, beforeGeo + 1);
    assert.equal(track.getTrackTexRefCount("post-stripe"), 0, "post-stripe refcount returned to baseline 0 after dispose");
  } finally {
    globalThis.document = prevDoc;
  }
});

// 6. v82-toboggan.js keeps dt clamp (0.001..0.05) in frame()
await check("v82-toboggan.js keeps dt clamp (0.001..0.05) in frame()", () => {
  const src = read("v82-toboggan.js");
  const idx = src.indexOf("function frame()");
  assert.ok(idx !== -1, "frame() found in v82-toboggan.js");
  const slice = src.slice(idx, idx + 450);
  assert.match(slice, /Math\.max\(0\.001,\s*Math\.min\(0\.05,\s*\(now - last\) \/ 1000\)\)/);
});

// 7. v82.js bfcache pageshow restart handles paused restore & unpause cleanly without duplicates
await check("v82.js bfcache pageshow restarts timers cleanly, no-ops while paused, and resumes on unpause", () => {
  const src = read("v82.js");
  const hookStart = src.indexOf("let _v82HookTimer = null;");
  const pollEnd = src.lastIndexOf("startV82Timers();");
  assert.ok(hookStart !== -1 && pollEnd > hookStart, "timer lifecycle block found in v82.js");
  const block = src.slice(hookStart, pollEnd + "startV82Timers();".length);

  let nextId = 1;
  let hookCalls = 0;
  const active = new Map();
  const listeners = new Map();
  const env = {
    CA: { paused: false, mode: "walk", renderer: { info: { render: { calls: 1, triangles: 100 } } }, camera: { position: { x: 0, z: 0 } } },
    window: {
      __videoPause: false,
      __v82Ride: false,
      __v82scenery: { setRaceActive() {} },
      CAV82: { paused: false, disposeToboggan() {} },
      addEventListener(type, fn) { listeners.set(type, fn); },
    },
    document: { hidden: false },
    hook() { hookCalls += 1; },
    camReady: false,
    stats: {},
    console,
    setInterval(fn, ms) {
      const id = nextId++;
      active.set(id, { fn, ms });
      return id;
    },
    clearInterval(id) { active.delete(id); },
  };
  const tickAll = () => { for (const entry of active.values()) entry.fn(); };

  const cleaned = block
    .replace(/const liberty = window\.CaptainLiberty;[\s\S]*?let mode = CA\.mode;/, "let mode = CA.mode;");
  vm.runInNewContext(cleaned, env, { filename: "v82-timers-slice.js" });

  assert.equal(active.size, 2, "boot schedules exactly 2 intervals (hook + poll)");

  // pagehide clears both
  listeners.get("pagehide")();
  assert.equal(active.size, 0, "pagehide clears both intervals");

  // pageshow with persisted=true restarts both cleanly
  listeners.get("pageshow")({ persisted: true });
  assert.equal(active.size, 2, "pageshow restarts both intervals");
  assert.equal(hookCalls, 1, "unpaused pageshow invokes hook immediately");

  // repeated pageshow does NOT duplicate intervals
  listeners.get("pageshow")({ persisted: true });
  assert.equal(active.size, 2, "repeated pageshow does not duplicate intervals");

  // pageshow while manually paused (__videoPause) restarts timers but callbacks safely no-op
  listeners.get("pagehide")();
  assert.equal(active.size, 0);
  hookCalls = 0;
  env.stats = {};
  env.window.__videoPause = true;
  listeners.get("pageshow")({ persisted: true });
  assert.equal(active.size, 2, "pageshow while paused keeps timers armed for unpause");
  assert.equal(hookCalls, 0, "paused pageshow does not run hook immediately");
  tickAll();
  assert.equal(hookCalls, 0, "hook timer no-ops while __videoPause is true");
  assert.equal(env.stats.home, undefined, "pollTick no-ops while __videoPause is true");

  // CA.paused also blocks timer work
  env.window.__videoPause = false;
  env.CA.paused = true;
  tickAll();
  assert.equal(hookCalls, 0, "hook timer no-ops while CA.paused is true");
  assert.equal(env.stats.home, undefined, "pollTick no-ops while CA.paused is true");

  // unpausing WITHOUT another pageshow resumes both hook and pollTick automatically
  env.CA.paused = false;
  tickAll();
  assert.equal(hookCalls, 1, "hook timer resumes after unpause without another pageshow");
  assert.equal(env.stats.home.draws, 1, "pollTick draws resumed after unpause");
  assert.equal(env.stats.home.tris, 100, "pollTick tris resumed after unpause");
});

// 8. fixV8Posts double-rebuild returns post-stripe texture refcount cleanly to baseline
await check("fixV8Posts double-rebuild returns stripe texture refcount cleanly to baseline", async () => {
  const prevDoc = globalThis.document;
  globalThis.document = { createElement: makeFakeCanvas };
  try {
    const track = await import("../v82-track.js");
    const { THREE } = makeFakeThree();
    const scene = makeFakeScene();
    const CA = { scene, TRACK_MID: 30, TRACK_IN: 22, TRACK_OUT: 38 };

    assert.equal(track.getTrackTexRefCount("post-stripe"), 0, "baseline refcount is 0");
    const p1 = track.fixV8Posts(THREE, CA);
    const t1 = p1.material.map;
    assert.equal(track.getTrackTexRefCount("post-stripe"), 1, "initial build refcount is 1");

    const p2 = track.fixV8Posts(THREE, CA, { rebuild: true });
    const t2 = p2.material.map;
    assert.notEqual(p2, p1);
    assert.equal(t1.disposed, 1, "first texture disposed on rebuild #1");
    assert.equal(track.getTrackTexRefCount("post-stripe"), 1, "refcount after rebuild #1 is 1");

    const p3 = track.fixV8Posts(THREE, CA, { rebuild: true });
    const t3 = p3.material.map;
    assert.notEqual(p3, p2);
    assert.equal(t2.disposed, 1, "second texture disposed on rebuild #2");
    assert.equal(track.getTrackTexRefCount("post-stripe"), 1, "refcount after rebuild #2 is 1");

    const root = { userData: {}, traverse(fn) { fn(p3); } };
    track.disposeRallyObject(root);
    assert.equal(t3.disposed, 1, "final texture disposed");
    assert.equal(track.getTrackTexRefCount("post-stripe"), 0, "refcount returns cleanly to baseline 0");
  } finally {
    globalThis.document = prevDoc;
  }
});

// 9. v8.js rescue timer bfcache restart is idempotent and wired in index.html pageshow
await check("v8.js rescue timer restarts on persisted pageshow without duplicates", () => {
  const v8Src = read("v8.js");
  const html = read("index.html");
  assert.match(html, /window\.addEventListener\("pageshow"[\s\S]{0,300}window\.__v8\s*&&\s*window\.__v8\.start/, "index.html persisted pageshow invokes window.__v8.start()");

  const startIdx = v8Src.indexOf("function startV8Timer()");
  const endIdx = v8Src.indexOf("  function rideFx(CA)");
  assert.ok(startIdx !== -1 && endIdx > startIdx, "v8 timer block found");
  const block = v8Src.slice(startIdx, endIdx).replace("rideFx(CA);", "").replace("auditPass(CA);", "").replace(/\}\s*$/, "");

  let nextId = 1;
  const active = new Map();
  const listeners = new Map();
  const root = {
    document: { hidden: false },
    __v8Timer: 0,
    __v8PageHide: 0,
    setInterval(fn, ms) { const id = nextId++; active.set(id, { fn, ms }); return id; },
    clearInterval(id) { active.delete(id); },
    addEventListener(type, fn) { listeners.set(type, fn); },
  };
  const env = { root, CA: { mat() {} }, rescue() {}, tint() {}, posts: 1, hemi: true };
  vm.runInNewContext(block, env, { filename: "v8-timer-slice.js" });

  assert.equal(active.size, 1, "boot schedules exactly 1 v8 rescue timer");
  listeners.get("pagehide")();
  assert.equal(active.size, 0, "pagehide clears v8 rescue timer");
  assert.equal(root.__v8Timer, 0);

  // non-persisted pageshow does not restart
  listeners.get("pageshow")({ persisted: false });
  assert.equal(active.size, 0, "non-persisted pageshow does not restart v8 rescue timer");

  // persisted pageshow restarts exactly 1 timer
  listeners.get("pageshow")({ persisted: true });
  assert.equal(active.size, 1, "persisted pageshow restarts v8 rescue timer");

  // repeated persisted pageshow / manual start() never double-schedules
  listeners.get("pageshow")({ persisted: true });
  root.__v8.start();
  assert.equal(active.size, 1, "repeated start/pageshow never double-schedules v8 rescue timer");
});

// 10. disposeRallyObject works again after root is rebuilt by upgradeRallyScenery (real invocation)
await check("disposeRallyObject clears disposal flag on upgradeRallyScenery rebuild", async () => {
  const prevDoc = globalThis.document;
  globalThis.document = { createElement: makeFakeCanvas };
  try {
    const track = await import("../v82-track.js");
    const { THREE: baseThree, stats } = makeFakeThree();
    class BaseGeo {
      constructor() { this.attrs = {}; this.index = null; this.disposed = 0; }
      setAttribute(name, attr) { this.attrs[name] = attr; return this; }
      setIndex(idx) { this.index = idx; return this; }
      computeVertexNormals() { return this; }
      dispose() { this.disposed += 1; stats.geoDisposed += 1; }
    }
    class BaseMat {
      constructor(opts = {}) { Object.assign(this, opts); this.disposed = 0; }
      dispose() { this.disposed += 1; stats.matDisposed += 1; }
    }
    class Node3D {
      constructor() {
        this.name = "";
        this.parent = null;
        this.children = [];
        this.userData = {};
        this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
        this.rotation = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
        this.scale = { x: 1, y: 1, z: 1, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
        this.matrix = {};
      }
      add(child) {
        if (!child) return this;
        if (child.parent && typeof child.parent.remove === "function") child.parent.remove(child);
        child.parent = this;
        this.children.push(child);
        return this;
      }
      remove(child) {
        const i = this.children.indexOf(child);
        if (i >= 0) this.children.splice(i, 1);
        if (child) child.parent = null;
        return this;
      }
      getObjectByName(name) {
        if (this.name === name) return this;
        for (const c of this.children) {
          const hit = c.getObjectByName ? c.getObjectByName(name) : (c.name === name ? c : null);
          if (hit) return hit;
        }
        return null;
      }
      traverse(fn) {
        fn(this);
        for (const c of this.children) {
          if (c.traverse) c.traverse(fn);
          else fn(c);
        }
      }
      updateMatrix() {}
    }
    class Mesh extends Node3D {
      constructor(geometry, material) { super(); this.isMesh = true; this.geometry = geometry; this.material = material; }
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
    }
    const THREE = {
      ...baseThree,
      Group: Node3D,
      Object3D: Node3D,
      Mesh,
      InstancedMesh,
      BufferGeometry: BaseGeo,
      BoxGeometry: BaseGeo,
      CylinderGeometry: BaseGeo,
      CircleGeometry: BaseGeo,
      PlaneGeometry: BaseGeo,
      SphereGeometry: BaseGeo,
      ConeGeometry: BaseGeo,
      Float32BufferAttribute: class { constructor(arr, size) { this.array = arr; this.itemSize = size; } },
      MeshStandardMaterial: BaseMat,
      MeshBasicMaterial: BaseMat,
      MeshLambertMaterial: BaseMat,
      Color: class { constructor(hex) { this.r = ((hex >> 16) & 255) / 255; this.g = ((hex >> 8) & 255) / 255; this.b = (hex & 255) / 255; } },
      DoubleSide: 2,
      RepeatWrapping: 1000,
    };

    const N = 16;
    const course = Array.from({ length: N }, (_, i) => {
      const a = (i / N) * Math.PI * 2;
      return { x: Math.cos(a) * 20, y: 1, z: Math.sin(a) * 20, hx: -Math.sin(a), hz: Math.cos(a) };
    });
    const rallyPad = { course, checks: [{ idx: 4, name: "STAGE 1" }] };
    const trackTexKeys = ["asphalt:rally", "checker-line", "gantry:TURTLE COVE RALLY", "boost-pad", "chevron"];
    for (const k of trackTexKeys) assert.equal(track.getTrackTexRefCount(k), 0, `baseline refcount 0 for ${k}`);

    const rallyGroup = new THREE.Group();
    const scenery1 = track.upgradeRallyScenery(THREE, rallyGroup, rallyPad, null);
    assert.ok(scenery1, "first upgradeRallyScenery built scenery group");
    assert.equal(rallyGroup.getObjectByName("v82-rally-scenery"), scenery1);
    for (const k of trackTexKeys) assert.equal(track.getTrackTexRefCount(k), 1, `refcount 1 after build #1 for ${k}`);

    // Dispose built rally group and confirm refcounts return to baseline 0
    const beforeDispose1 = { ...stats };
    track.disposeRallyObject(rallyGroup);
    assert.equal(rallyGroup.userData.__v82RallyDisposed, true);
    assert.ok(stats.geoDisposed > beforeDispose1.geoDisposed, "build #1 geometries disposed");
    assert.ok(stats.matDisposed > beforeDispose1.matDisposed, "build #1 materials disposed");
    assert.ok(stats.texDisposed > beforeDispose1.texDisposed, "build #1 textures disposed");
    for (const k of trackTexKeys) assert.equal(track.getTrackTexRefCount(k), 0, `refcount 0 after dispose #1 for ${k}`);

    // Second dispose on already-disposed root is a no-op
    const afterDispose1 = { ...stats };
    track.disposeRallyObject(rallyGroup);
    assert.deepEqual(stats, afterDispose1, "repeat dispose is a no-op");

    // Remove scenery child and rebuild via real upgradeRallyScenery (no manual flag delete)
    rallyGroup.remove(scenery1);
    const scenery2 = track.upgradeRallyScenery(THREE, rallyGroup, rallyPad, null);
    assert.ok(scenery2 && scenery2 !== scenery1, "upgradeRallyScenery rebuilt scenery group");
    assert.equal(rallyGroup.userData.__v82RallyDisposed, undefined, "upgradeRallyScenery cleared __v82RallyDisposed");
    for (const k of trackTexKeys) assert.equal(track.getTrackTexRefCount(k), 1, `refcount 1 after rebuild #2 for ${k}`);

    // Rebuilt root disposes cleanly a second time and returns refcounts to baseline 0
    track.disposeRallyObject(rallyGroup);
    assert.equal(rallyGroup.userData.__v82RallyDisposed, true);
    assert.ok(stats.geoDisposed > afterDispose1.geoDisposed, "build #2 geometries disposed");
    assert.ok(stats.matDisposed > afterDispose1.matDisposed, "build #2 materials disposed");
    assert.ok(stats.texDisposed > afterDispose1.texDisposed, "build #2 textures disposed");
    for (const k of trackTexKeys) assert.equal(track.getTrackTexRefCount(k), 0, `refcount 0 after dispose #2 for ${k}`);
  } finally {
    globalThis.document = prevDoc;
  }
});

// 11. sports update() loops cache #mg lookup for "uniform" class toggling
await check("fieldgoal/gridiron/homerun cache #mg element lookup for uniform class", () => {
  for (const file of ["fieldgoal.js", "gridiron.js", "homerun.js"]) {
    const src = read(file);
    assert.doesNotMatch(src, /root\.document\.getElementById\("mg"\)\)\s*root\.document\.getElementById\("mg"\)/, `${file} no longer double-queries #mg per frame`);
    assert.match(src, /n\._mgEl/, `${file} caches #mg on n._mgEl`);
  }
});

console.log(`ALL ${passed}/${passed} CA-W8 PLUMBING CHECKS PASSED.`);
