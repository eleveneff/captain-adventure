import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log("PASS:", name);
}

function loadClassicScript(filename, extraGlobals = {}) {
  const src = fs.readFileSync(path.join(ROOT, filename), "utf8");
  const sandbox = Object.assign({
    console,
    Math,
    Date,
    Object,
    Array,
    Set,
    Number,
    String,
    JSON,
    Error,
  }, extraGlobals);
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox, { filename });
  return sandbox;
}

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    dump: () => Object.fromEntries(map.entries()),
  };
}

function makeSeededRng(seed = 1234567) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

const banksCtx = loadClassicScript("explorer-banks.js");
const EB = banksCtx.ExplorerBanks;

const outpostsCtx = loadClassicScript("explorer-outposts.js", { ExplorerBanks: EB });
const EO = outpostsCtx.ExplorerOutposts;

test("question bank counts >= 30 each (32 Geo, 32 Hist)", () => {
  assert.ok(EB.GEO_QUESTIONS.length >= 30, `Expected >= 30 Geo, got ${EB.GEO_QUESTIONS.length}`);
  assert.ok(EB.HIST_QUESTIONS.length >= 30, `Expected >= 30 Hist, got ${EB.HIST_QUESTIONS.length}`);
});

test("question bank schema, 4-choice validity, and uniqueness", () => {
  const seenIds = new Set();
  const seenPrompts = new Set();
  for (const [bankName, list] of Object.entries(EB.BANKS)) {
    for (const q of list) {
      assert.equal(typeof q.id, "string");
      assert.ok(!seenIds.has(q.id), `Duplicate ID: ${q.id}`);
      seenIds.add(q.id);
      assert.equal(q.bank, bankName);
      assert.equal(typeof q.category, "string");
      assert.ok(q.prompt.trim().length > 10, `Short prompt on ${q.id}`);
      assert.ok(!seenPrompts.has(q.prompt), `Duplicate prompt: ${q.prompt}`);
      seenPrompts.add(q.prompt);
      assert.equal(q.choices.length, 4, `Expected 4 choices on ${q.id}`);
      assert.equal(new Set(q.choices).size, 4, `Duplicate choice text on ${q.id}`);
      assert.ok(Number.isInteger(q.answer_index) && q.answer_index >= 0 && q.answer_index < 4, `Bad answer_index on ${q.id}`);
      assert.ok(q.explanation.trim().length > 10, `Short explanation on ${q.id}`);
    }
  }
});

test("deck rotation serves non-repeating questions until exhaustion then recycles cleanly", () => {
  const store = makeMemoryStorage();
  const rng = makeSeededRng(42);
  const engine = EB.createDeckEngine(store);
  const totalGeo = EB.GEO_QUESTIONS.length;
  const seenAcrossVisits = new Set();

  // First 6 visits of 5 questions = 30 unique questions
  for (let v = 1; v <= 6; v++) {
    const r = engine.drawRound("geography", 5, rng);
    assert.equal(r.visit, v);
    assert.equal(r.questions.length, 5);
    assert.equal(r.recycled, false, `Should not recycle on visit ${v}`);
    for (const q of r.questions) {
      assert.ok(!seenAcrossVisits.has(q.id), `Repeated question ${q.id} before deck exhaustion`);
      seenAcrossVisits.add(q.id);
    }
  }
  assert.equal(seenAcrossVisits.size, 30);

  // Visit 7 draws remaining 2 unseen + recycles for 3 more (all 5 unique within the round)
  const r7 = engine.drawRound("geography", 5, rng);
  assert.equal(r7.recycled, true);
  assert.equal(r7.cycle, 1);
  assert.equal(new Set(r7.questions.map((q) => q.id)).size, 5, "No duplicates within recycled round");
  assert.equal(totalGeo, 32);
});

test("deck rotation persists across simulated reloads", () => {
  const store = makeMemoryStorage();
  const rng = makeSeededRng(99);
  const e1 = EB.createDeckEngine(store);
  const r1 = e1.drawRound("history", 5, rng);
  const firstIds = new Set(r1.questions.map((q) => q.id));

  // Simulate full page reload with a fresh script context reading same storage
  const reloadedCtx = loadClassicScript("explorer-banks.js");
  const e2 = reloadedCtx.ExplorerBanks.createDeckEngine(store);
  const status = e2.getStatus("history");
  assert.equal(status.visits, 1);
  assert.equal(status.seenCount, 5);

  const r2 = e2.drawRound("history", 5, rng);
  assert.equal(r2.visit, 2);
  for (const q of r2.questions) {
    assert.ok(!firstIds.has(q.id), `Reloaded engine repeated ${q.id}`);
  }
});

test("corrupt localStorage JSON resets cleanly without throwing", () => {
  const store = makeMemoryStorage();
  store.setItem(EB.DECK_KEY, "{not-valid-json");
  const origWarn = console.warn;
  let warned = false;
  console.warn = () => { warned = true; };
  try {
    const engine = EB.createDeckEngine(store);
    const st = engine.getStatus("geography");
    assert.equal(st.visits, 0);
    assert.equal(st.seenCount, 0);
    assert.equal(warned, true, "Should log warning instead of silently swallowing");
  } finally {
    console.warn = origWarn;
  }
});

test("mixed bonus round combines geography and history questions", () => {
  const store = makeMemoryStorage();
  const engine = EB.createDeckEngine(store);
  const mixed = engine.drawMixedRound(6, makeSeededRng(7));
  assert.equal(mixed.questions.length, 6);
  assert.equal(mixed.questions.filter((q) => q.bank === "geography").length, 3);
  assert.equal(mixed.questions.filter((q) => q.bank === "history").length, 3);
});

test("answer-choice shuffling preserves exact correctness", () => {
  const rng = makeSeededRng(2026);
  const all = EB.GEO_QUESTIONS.concat(EB.HIST_QUESTIONS);
  let movedCount = 0;
  for (const q of all) {
    const expectedText = q.choices[q.answer_index];
    const sh = EB.shuffleChoices(q, rng);
    assert.equal(sh.choices.length, 4);
    assert.equal(sh.choices[sh.answer_index], expectedText, `Answer mismatch on ${q.id}`);
    if (sh.answer_index !== q.answer_index) movedCount += 1;
  }
  assert.ok(movedCount > 20, `Expected answer indices to shuffle across questions, moved=${movedCount}`);
});

test("new outposts award repeatable bonus coins on revisits", () => {
  const first = EO.calcRoundPayout({ firstRound: true, questionCoins: 50 });
  const repeat = EO.calcRoundPayout({ firstRound: false, questionCoins: 50 });
  assert.equal(first.bonus, EO.BONUS_FIRST_SET);
  assert.equal(first.total, 70);
  assert.equal(repeat.bonus, EO.BONUS_REPEAT_SET);
  assert.equal(repeat.total, 60);
  assert.ok(repeat.total > 0 && repeat.bonus > 0);
});

test("all 5 existing locked-out quiz modules keep first-clear pay and replay at 0", () => {
  const modules = [
    "arch-interior.js",
    "liberty-interior.js",
    "monuments.js",
    "room-runtime.js",
    "outlying.js",
  ];
  for (const file of modules) {
    const src = fs.readFileSync(path.join(ROOT, file), "utf8");
    assert.ok(!src.includes("did not pay again"), `${file} still contains lockout message`);
    assert.ok(src.includes("Replay pays 0 coins"), `${file} missing replay-pays-0 prompt`);
    assert.ok(!src.includes("bonus coins!"), `${file} still pays replay bonus coins`);
    assert.ok(!/Math\.floor\(PAY_PERFECT \/ 2\)/.test(src) && !/Math\.floor\(SET_PERFECT \/ 2\)/.test(src), `${file} still halves replay payout`);
  }
});

test("Chronicle Post & Cartographer Lookout are cleanly separated from Garage prompt radius", () => {
  const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const mOt = indexHtml.match(/(?:var\s+|,)Ot\s*=\s*([0-9.]+)/);
  assert.ok(mOt, "Could not find Ot scale in index.html");
  const Ot = Number(mOt[1]);
  const garage = { x: -7 * Ot, z: -6.5 * Ot + 4.3 };
  const GARAGE_RADIUS = 3.2;

  const chron = EO.OUTPOSTS.chronicle;
  const carto = EO.OUTPOSTS.cartographer;
  const dChronSpot = Math.hypot(chron.spot.x - garage.x, chron.spot.z - garage.z);
  const dChronPos = Math.hypot(chron.pos.x - garage.x, chron.pos.z - garage.z);
  const dCartoSpot = Math.hypot(carto.spot.x - garage.x, carto.spot.z - garage.z);
  assert.ok(
    dChronSpot > GARAGE_RADIUS + EO.SPOT_DIST,
    `Chronicle spot (${dChronSpot.toFixed(2)}m) must clear Garage (${GARAGE_RADIUS}m) + Outpost (${EO.SPOT_DIST}m) radii`
  );
  assert.ok(dChronPos > 8, `Chronicle pos too close to Garage (${dChronPos.toFixed(2)}m)`);
  assert.ok(dCartoSpot > GARAGE_RADIUS + EO.SPOT_DIST, `Cartographer spot too close to Garage (${dCartoSpot.toFixed(2)}m)`);

  // Ensure index.html compares fishing/garage by distance (d<h) instead of blindly overwriting l
  assert.ok(
    indexHtml.includes('{let d=Math.hypot(o.x-Ff.x,o.z-Ff.z);d<Bk&&d<h&&(h=d,l="fishing")}'),
    "index.html must compare fishing distance against closest prompt distance h"
  );
  assert.ok(
    indexHtml.includes('{let d=Math.hypot(o.x-nl.x,o.z-nl.z);d<3.2&&d<h&&(h=d,l="garage")}'),
    "index.html must compare garage distance against closest prompt distance h"
  );
});

test("ExplorerOutposts.isOpen() locks movement & action keys and Escape closes card", () => {
  const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  assert.ok(
    indexHtml.includes("window.ExplorerOutposts&&ExplorerOutposts.isOpen()"),
    "index.html $c() and keydown must check ExplorerOutposts.isOpen()"
  );
  assert.ok(
    indexHtml.includes('if(window.ExplorerOutposts&&ExplorerOutposts.isOpen()){if(n.key==="Escape"||n.code==="Escape"){n.preventDefault();ExplorerOutposts.close()}return}'),
    "index.html keydown must short-circuit E/Enter/Space/movement while outpost card is open"
  );

  // Runtime check of Escape-to-close key listener in explorer-outposts.js
  const eoSrc = fs.readFileSync(path.join(ROOT, "explorer-outposts.js"), "utf8");
  assert.ok(eoSrc.includes('addEventListener("keydown"'), "explorer-outposts.js must register a keydown listener");
  assert.ok(eoSrc.includes('e.key === "Escape"'), "explorer-outposts.js must handle Escape to close");

  const listeners = {};
  const createdEl = { id: "", style: {}, innerHTML: "", querySelectorAll: () => [] };
  const byId = {
    "eo-close": { onclick: null },
    "eo-start": { onclick: null },
    "eo-mixed": { onclick: null },
  };
  const noop = function () {};
  function FakeObj() {
    this.position = { set: noop, x: 0, y: 0, z: 0 };
    this.rotation = { set: noop, x: 0, y: 0, z: 0 };
    this.scale = { set: noop };
    this.add = noop;
  }
  const fakeTHREE = {
    Group: FakeObj,
    Mesh: FakeObj,
    Sprite: FakeObj,
    Color: function () { this.r = 1; this.g = 1; this.b = 1; },
    Matrix4: function () { this.makeRotationFromEuler = () => this; },
    Euler: FakeObj,
    BufferAttribute: function () {},
    BoxGeometry: function () { return { attributes: { position: { count: 8 } }, translate: noop, applyMatrix4: noop, setAttribute: noop }; },
    CylinderGeometry: function () { return { attributes: { position: { count: 8 } }, translate: noop, applyMatrix4: noop, setAttribute: noop }; },
    ConeGeometry: function () { return { attributes: { position: { count: 8 } }, translate: noop, applyMatrix4: noop, setAttribute: noop }; },
    TorusGeometry: function () { return { attributes: { position: { count: 8 } }, translate: noop, applyMatrix4: noop, setAttribute: noop }; },
    SphereGeometry: function () { return { attributes: { position: { count: 8 } }, translate: noop, applyMatrix4: noop, setAttribute: noop }; },
    OctahedronGeometry: function () { return { attributes: { position: { count: 8 } }, translate: noop, applyMatrix4: noop, setAttribute: noop }; },
    RingGeometry: function () { return {}; },
    MeshStandardMaterial: function () {},
    MeshBasicMaterial: function () {},
    SpriteMaterial: function () {},
    CanvasTexture: function () {},
    DoubleSide: 2,
    SRGBColorSpace: "srgb",
  };
  const keys = { KeyW: true, KeyE: true };
  const fakeCA = {
    THREE: fakeTHREE,
    gfxKit: {},
    scene: new FakeObj(),
    obstacles: [],
    walkCircles: [],
    keys,
    state: () => ({ explorerOutposts: {}, score: 0 }),
    groundAt: () => 0,
  };
  const fakeDoc = {
    createElement: (tag) => {
      if (tag === "canvas") {
        return {
          width: 0,
          height: 0,
          getContext: () => ({
            fillStyle: "", strokeStyle: "", lineWidth: 0, font: "", textAlign: "",
            beginPath: noop, roundRect: noop, rect: noop, fill: noop, stroke: noop, fillText: noop,
          }),
        };
      }
      return createdEl;
    },
    body: { appendChild: noop },
    getElementById: (id) => byId[id] || null,
  };
  const runtimeCtx = loadClassicScript("explorer-outposts.js", {
    ExplorerBanks: EB,
    CaptainAdventure: fakeCA,
    document: fakeDoc,
    addEventListener: (type, fn) => { listeners[type] = listeners[type] || []; listeners[type].push(fn); },
  });
  const liveEO = runtimeCtx.ExplorerOutposts;
  assert.equal(liveEO.isOpen(), false);
  liveEO.open("chronicle");
  assert.equal(liveEO.isOpen(), true);
  assert.equal(keys.KeyW, false, "Opening outpost card should clear held movement keys");
  assert.equal(keys.KeyE, false, "Opening outpost card should clear held E key");

  let prevented = false;
  (listeners.keydown || []).forEach((fn) => fn({ key: "Escape", code: "Escape", preventDefault: () => { prevented = true; } }));
  assert.equal(prevented, true, "Escape handler should preventDefault when closing outpost card");
  assert.equal(liveEO.isOpen(), false, "Escape key must close open outpost card");
});

test("quiz answer lengths are balanced on polished questions and hist-26 has no Astronauts distractor", () => {
  for (const [bankName, list] of Object.entries(EB.BANKS)) {
    const dist = [0, 0, 0, 0];
    for (const q of list) dist[q.answer_index] += 1;
    assert.deepEqual(dist, [8, 8, 8, 8], `Expected balanced [8,8,8,8] answer_index distribution in ${bankName}, got ${dist}`);
  }
  const byId = new Map(EB.GEO_QUESTIONS.concat(EB.HIST_QUESTIONS).map((q) => [q.id, q]));
  const polishedIds = ["geo-07", "hist-09", "hist-10", "hist-17", "hist-18", "hist-20", "hist-21", "hist-26"];
  for (const id of polishedIds) {
    const q = byId.get(id);
    assert.ok(q, `Missing question ${id}`);
    const ansLen = q.choices[q.answer_index].length;
    const otherLens = q.choices.filter((_, i) => i !== q.answer_index).map((c) => c.length);
    const avgOther = otherLens.reduce((a, b) => a + b, 0) / otherLens.length;
    const ratio = ansLen / avgOther;
    assert.ok(ratio <= 1.45, `${id} answer length tell still too high: ratio=${ratio.toFixed(2)} (ans=${ansLen}, avgOther=${avgOther.toFixed(1)})`);
  }
  const hist26 = byId.get("hist-26");
  assert.ok(!hist26.choices.some((c) => /astronaut/i.test(c)), "hist-26 must not contain Astronauts distractor");
});


// Test 13: JOH-87 R2 load-stub smoke check — explorer-outposts.js must load when CA lacks THREE
test("explorer-outposts.js loads safely when CaptainAdventure lacks THREE (uses window.THREE)", () => {
  const src = fs.readFileSync(path.join(ROOT, "explorer-outposts.js"), "utf8");
  function makeStubEnv(source) {
    class StubObj {
      constructor() { this.position = { set() {}, copy() {}, x: 0, y: 0, z: 0 }; this.rotation = { set() {}, x: 0, y: 0, z: 0 }; this.scale = { set() {}, setScalar() {} }; this.userData = {}; this.children = []; this.material = { opacity: 1, emissiveIntensity: 0 }; }
      add(c) { this.children.push(c); return this; }
    }
    function stubGeo() { const pos = { count: 3, getX: () => 0, getY: () => 0, getZ: () => 0, setXYZ() {} }; return { attributes: { position: pos }, getAttribute() { return pos; }, setAttribute() {}, clone() { return stubGeo(); }, applyMatrix4() { return this; }, translate() { return this; }, rotateX() { return this; }, rotateY() { return this; }, rotateZ() { return this; }, scale() { return this; }, computeVertexNormals() {}, dispose() {} }; }
    const THREEStub = {
      Group: StubObj,
      Mesh: StubObj,
      CanvasTexture: function () { this.colorSpace = ""; this.needsUpdate = false; },
      MeshStandardMaterial: function (o) { Object.assign(this, o); },
      MeshBasicMaterial: function (o) { Object.assign(this, o); },
      RingGeometry: stubGeo,
      CircleGeometry: stubGeo,
      PlaneGeometry: stubGeo,
      BoxGeometry: stubGeo,
      CylinderGeometry: stubGeo,
      ConeGeometry: stubGeo,
      SphereGeometry: stubGeo,
      TorusGeometry: stubGeo,
      OctahedronGeometry: stubGeo,
      IcosahedronGeometry: stubGeo,
      DodecahedronGeometry: stubGeo,
      ExtrudeGeometry: stubGeo,
      Matrix4: function () { this.makeRotationFromEuler = () => this; this.setPosition = () => this; this.multiply = () => this; },
      Euler: function () {},
      Color: function () { this.r = 1; this.g = 1; this.b = 1; },
      BufferAttribute: function (arr, n) { this.array = arr; this.itemSize = n; },
      Sprite: StubObj,
      SpriteMaterial: function (o) { Object.assign(this, o); },
      DoubleSide: 2,
      SRGBColorSpace: "srgb",
    };
    const stubGfxKit = {
      G: { box: stubGeo(), cyl: stubGeo(), cone: stubGeo(), sph: stubGeo(), torus: stubGeo(), ring: stubGeo() },
      Batcher() {
        return {
          add() { return this; },
          build(parent) { if (parent && parent.add) parent.add(new StubObj()); return []; },
        };
      },
      cBox: stubGeo,
      chamferedBox: stubGeo,
      mergeStatic() {},
      addAO() {},
    };
    const stubScene = new StubObj();
    const win = {
      THREE: THREEStub,
      CaptainAdventure: { scene: stubScene, gfxKit: stubGfxKit, obstacles: [], walkCircles: [] }, // intentionally NO .THREE
      ExplorerBanks: { ensureDeck() {}, pickRound() { return []; }, getDeckStats() { return { unseen: 32, total: 32 }; } },
      addEventListener() {},
      removeEventListener() {},
    };
    const noopCtx = { fillRect() {}, fillText() {}, strokeRect() {}, beginPath() {}, arc() {}, stroke() {}, fill() {}, clearRect() {}, moveTo() {}, lineTo() {}, closePath() {}, save() {}, restore() {}, translate() {}, rotate() {}, createLinearGradient() { return { addColorStop() {} }; }, roundRect() {}, arcTo() {}, setLineDash() {} };
    const ctx = {
      window: win,
      document: {
        createElement() { return { width: 0, height: 0, style: {}, classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {}, getContext() { return noopCtx; }, appendChild() {}, remove() {}, setAttribute() {} }; },
        getElementById() { return null; },
        body: { appendChild() {}, classList: { contains() { return false; } } },
      },
      console,
      Math,
      Object,
      Array,
      Number,
      String,
      Boolean,
      JSON,
      Date,
      setTimeout,
      clearTimeout,
    };
    vm.runInNewContext(source, ctx, { filename: "explorer-outposts.js" });
    return { win, scene: stubScene };
  }

  // Positive check: current code loads cleanly and builds both outposts
  const { win, scene } = makeStubEnv(src);
  assert(win.ExplorerOutposts, "window.ExplorerOutposts should be defined");
  assert.strictEqual(typeof win.ExplorerOutposts.near, "function", "near() must be exposed");
  assert.strictEqual(typeof win.ExplorerOutposts.act, "function", "act() must be exposed");
  assert.strictEqual(typeof win.ExplorerOutposts.isOpen, "function", "isOpen() must be exposed");
  assert(scene.children.some((c) => c.name === "outpost-cartographer"), "outpost-cartographer must be added to scene");
  assert(scene.children.some((c) => c.name === "outpost-chronicle"), "outpost-chronicle must be added to scene");

  // Negative check: regressing to bare `const THREE = CA.THREE;` MUST throw at load
  const brokenSrc = src.replace(
    /const\s+THREE\s*=\s*CA\.THREE\s*\|\|[^;]+;/,
    "const THREE = CA.THREE;"
  );
  assert.notStrictEqual(brokenSrc, src, "fallback guard pattern must exist in explorer-outposts.js");
  assert.throws(() => makeStubEnv(brokenSrc), /MeshStandardMaterial|undefined/);
});

console.log(`\nALL ${passed} EXPLORER FEATURE TESTS PASSED.`);
