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
    clearRect() {},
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

// 7. v82.js bfcache pageshow restart doesn't double-schedule timers and respects pause state
await check("v82.js bfcache pageshow restarts timers cleanly without duplicates and respects pause", () => {
  const src = read("v82.js");
  const hookStart = src.indexOf("let _v82HookTimer = null;");
  const pollEnd = src.lastIndexOf("startV82Timers();");
  assert.ok(hookStart !== -1 && pollEnd > hookStart, "timer lifecycle block found in v82.js");
  const block = src.slice(hookStart, pollEnd + "startV82Timers();".length);

  // Run the lifecycle snippet in an isolated VM with fake timers/events
  let nextId = 1;
  const active = new Map();
  const listeners = new Map();
  const env = {
    CA: { paused: false, mode: "walk", renderer: { info: { render: { calls: 1, triangles: 100 } } }, camera: { position: { x: 0, z: 0 } } },
    window: {
      __videoPause: false,
      CAV82: { paused: false, disposeToboggan() {} },
      addEventListener(type, fn) { listeners.set(type, fn); },
    },
    document: { hidden: false },
    hook() {},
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

  // Strip the liberty/keydown block between pageshow and pollTick so we exercise the exact timer handlers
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

  // repeated pageshow does NOT duplicate intervals
  listeners.get("pageshow")({ persisted: true });
  assert.equal(active.size, 2, "repeated pageshow does not duplicate intervals");

  // pageshow while manually paused (__videoPause) does NOT restart timers
  listeners.get("pagehide")();
  assert.equal(active.size, 0);
  env.window.__videoPause = true;
  listeners.get("pageshow")({ persisted: true });
  assert.equal(active.size, 0, "pageshow does not restart timers while __videoPause is true");

  // pageshow while CA.paused does NOT restart timers
  env.window.__videoPause = false;
  env.CA.paused = true;
  listeners.get("pageshow")({ persisted: true });
  assert.equal(active.size, 0, "pageshow does not restart timers while CA.paused is true");

  // resuming unpaused restores exactly 2
  env.CA.paused = false;
  listeners.get("pageshow")({ persisted: true });
  assert.equal(active.size, 2, "pageshow after unpause restores both intervals");
});

console.log(`ALL ${passed}/${passed} CA-W8 PLUMBING CHECKS PASSED.`);
