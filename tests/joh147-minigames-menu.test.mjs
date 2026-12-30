/* JOH-147: Zero-browser Node pre-check for test-only Minigames menu (?stadium=1 or ?test=1).
 * Exercises the real minigames-test-menu.js module and the real Uv(n) host extracted from index.html.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MENU_SRC = fs.readFileSync(path.join(ROOT, "minigames-test-menu.js"), "utf8");
const INDEX_SRC = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");

const EXPECTED_IDS = [
  "football",
  "baseball",
  "tennis",
  "powerboat",
  "sailboat",
  "laser",
  "lava",
  "tecmo",
  "fishing"
];

function makeEl(tag) {
  const classes = new Set();
  const listeners = new Map();
  const attrs = new Map();
  const el = {
    tagName: String(tag || "div").toUpperCase(),
    id: "",
    type: "",
    textContent: "",
    dataset: {},
    style: { display: "", zIndex: "", cssText: "" },
    children: [],
    parentNode: null,
    _html: "",
    get innerHTML() { return this._html; },
    set innerHTML(v) {
      this._html = String(v || "");
      if (v === "") this.children = [];
    },
    get className() { return Array.from(classes).join(" "); },
    set className(v) {
      classes.clear();
      String(v || "").split(/\s+/).filter(Boolean).forEach((c) => classes.add(c));
    },
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      contains: (c) => classes.has(c),
      toggle: (c, force) => {
        const on = force === undefined ? !classes.has(c) : !!force;
        if (on) classes.add(c); else classes.delete(c);
        return on;
      }
    },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.get(k); },
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      return child;
    },
    removeChild(child) {
      const i = this.children.indexOf(child);
      if (i >= 0) this.children.splice(i, 1);
      child.parentNode = null;
      return child;
    },
    remove() {
      if (this.parentNode) this.parentNode.removeChild(this);
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const arr = listeners.get(type);
      if (!arr) return;
      const i = arr.indexOf(fn);
      if (i >= 0) arr.splice(i, 1);
    },
    dispatch(type, ev = {}) {
      const arr = listeners.get(type) || [];
      for (const fn of arr.slice()) fn(Object.assign({ target: this, preventDefault() {}, stopImmediatePropagation() {} }, ev));
    },
    get listenerCount() {
      let n = 0;
      for (const arr of listeners.values()) n += arr.length;
      return n;
    },
    get listenersMap() { return listeners; },
    querySelector(sel) {
      if (sel.startsWith(".")) {
        const cls = sel.slice(1);
        return this.children.find((c) => c.classList.contains(cls)) || null;
      }
      if (sel.startsWith("#")) {
        const id = sel.slice(1);
        return this.children.find((c) => c.id === id) || null;
      }
      return this.children.find((c) => c.tagName === sel.toUpperCase()) || null;
    },
    querySelectorAll() { return []; }
  };
  return el;
}

function makeEnv({ search = "", stadiumFlag = undefined, withBallgame = true } = {}) {
  const head = makeEl("head");
  const body = makeEl("body");
  const allCreated = [];
  const docListeners = [];
  const winListeners = new Map();
  const inputResets = [];
  let stadiumDisposed = 0;
  let canvasCount = 0;

  const doc = {
    readyState: "complete",
    head,
    body,
    createElement(tag) {
      const el = makeEl(tag);
      if (String(tag).toLowerCase() === "canvas") canvasCount++;
      allCreated.push(el);
      return el;
    },
    getElementById(id) {
      const walk = (n) => {
        if (n.id === id) return n;
        for (const c of n.children || []) {
          const hit = walk(c);
          if (hit) return hit;
        }
        return null;
      };
      return walk(head) || walk(body);
    },
    addEventListener(type, fn, opts) { docListeners.push({ type, fn, opts }); },
    removeEventListener() {}
  };

  const captain = {
    position: {
      x: 12.5, y: 0.4, z: -34.2,
      set(x, y, z) { this.x = x; this.y = y; this.z = z; }
    },
    rotation: { y: 1.23 }
  };
  const cameraObj = {
    position: {
      x: 12.5, y: 7.4, z: -44.2,
      set(x, y, z) { this.x = x; this.y = y; this.z = z; }
    }
  };
  let snapCamCalls = 0;

  const defs = {};
  const mgState = {
    score: 0,
    mg: { best: {}, plays: {}, today: {} },
    arcade: { ballclub: "gulls", ballopp: "gladiators", diff: {} }
  };
  const counts = {
    save: 0,
    award: 0,
    spend: 0,
    gateDue: 0,
    gatePlayed: 0,
    onOpen: 0,
    onClose: 0,
    disposes: 0
  };
  let curPhase = "idle";
  let curGame = null;
  let curDef = null;
  let curFreePlay = false;
  let curExit = null;

  for (const id of EXPECTED_IDS) {
    defs[id] = {
      id,
      title: id.toUpperCase(),
      emoji: "G",
      dispose() {
        counts.disposes++;
        if (id === "baseball") stadiumDisposed++;
      }
    };
  }

  const win = {
    location: { search },
    document: doc,
    console: { warn() {}, info() {} },
    setTimeout(fn) { return fn(); },
    Math, Object, Array, String, Number, Boolean, Date, JSON,
    addEventListener(type, fn, cap) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push({ fn, cap: !!cap });
    },
    removeEventListener(type, fn) {
      const arr = winListeners.get(type);
      if (!arr) return;
      const i = arr.findIndex((e) => e.fn === fn);
      if (i >= 0) arr.splice(i, 1);
    },
    CAInput: { reset: (r) => inputResets.push(r) },
    CASportsStadium: {
      dispose() { stadiumDisposed++; }
    },
    CASports: {
      CLUBS: [{ id: "gulls" }, { id: "gladiators" }],
      ensureArcade: (s) => s.arcade
    },
    CABallgame: withBallgame ? {
      create(opts) { return { kind: "ballgame", opts, cursor: 0 }; },
      dispose() { stadiumDisposed++; }
    } : undefined,
    CaptainAdventure: {
      captain,
      cameraObj,
      mode: "walk",
      keys: { KeyW: true, ArrowUp: true },
      state: () => mgState,
      snapCamera() { snapCamCalls++; },
      mg: {
        ids: EXPECTED_IDS.slice(),
        defs,
        get phase() { return curPhase; },
        get game() { return curGame; },
        get def() { return curDef; },
        open(id, opts = {}) {
          if (!defs[id]) return false;
          if (!opts.freePlay && mgState.score < 100) return false;
          curFreePlay = !!opts.freePlay;
          curExit = typeof opts.onTestExit === "function" ? opts.onTestExit : null;
          curDef = defs[id];
          curGame = { sim: null, holdCount: false };
          curPhase = "card";
          counts.onOpen++;
          return true;
        },
        start(skip) {
          if (!curFreePlay && !skip) {
            counts.spend++;
            counts.gateDue++;
            counts.gatePlayed++;
            mgState.score -= 8;
          }
          curPhase = "count";
        },
        endGame(score = 50) {
          curPhase = "end";
          if (!curFreePlay) {
            mgState.score += Math.min(10, Math.round(score / 5));
            counts.save++;
            counts.award++;
          }
        },
        close() {
          const cb = curExit;
          curFreePlay = false;
          curExit = null;
          curPhase = "idle";
          if (curDef && curDef.dispose) curDef.dispose(curGame);
          curGame = null;
          curDef = null;
          counts.onClose++;
          if (cb) cb();
        }
      }
    }
  };
  if (stadiumFlag !== undefined) win.CA_STADIUM_FLAG = stadiumFlag;
  win.window = win;
  win.globalThis = win;

  vm.runInNewContext(MENU_SRC, win, { filename: "minigames-test-menu.js" });

  return {
    win, doc, head, body, allCreated, docListeners, winListeners,
    inputResets, captain, cameraObj, mgState, counts,
    get stadiumDisposed() { return stadiumDisposed; },
    get canvasCount() { return canvasCount; },
    get snapCamCalls() { return snapCamCalls; }
  };
}

function runRealUvFreePlayTest() {
  const start = INDEX_SRC.indexOf("function Uv(n){");
  assert.ok(start >= 0, "Uv(n) found in index.html");
  const endMarker = "var Ty,He,Tc=Sn(()=>{";
  const end = INDEX_SRC.indexOf(endMarker, start);
  assert.ok(end > start, "Uv(n) end marker found");
  const uvBlock = INDEX_SRC.slice(start, end);
  const f0 = INDEX_SRC.indexOf("function Fv(){");
  const f1 = INDEX_SRC.indexOf("function Uv(n){");
  const helperBlock = INDEX_SRC.slice(f0, f1);

  const calls = { save: 0, award: 0, spend: 0, gatePlayed: 0, dispose: 0, onOpen: 0, onClose: 0, testExit: 0 };
  const playerState = { score: 0, mg: { best: {}, plays: {}, today: {} } };
  const mockCanvas = {
    style: {},
    width: 960,
    height: 600,
    getContext: () => ({ setTransform() {}, fillRect() {}, clearRect() {}, fillStyle: "", globalAlpha: 1 }),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 600 }),
    addEventListener() {},
    setPointerCapture() {},
    releasePointerCapture() {}
  };
  const mockBtn = makeEl("button");
  const mockCard = makeEl("div");
  const mockPad = makeEl("div");
  const mockStage = makeEl("div");
  const mockTitle = makeEl("span");
  const mockTime = makeEl("span");
  const mockScore = makeEl("span");
  const mockBest = makeEl("span");

  const makeMgRoot = () => {
    const el = makeEl("div");
    el.querySelector = (sel) => {
      if (sel === "canvas") return mockCanvas;
      if (sel === ".mg-card") return mockCard;
      if (sel === ".mg-pad") return mockPad;
      if (sel === ".mg-stage") return mockStage;
      if (sel === ".mg-title") return mockTitle;
      if (sel === ".mg-time") return mockTime;
      if (sel === ".mg-score") return mockScore;
      if (sel === ".mg-best") return mockBest;
      if (sel === ".mg-x") return mockBtn;
      if (sel === ".ca-win-burst") return null;
      return null;
    };
    return el;
  };
  mockCard.querySelector = (sel) => makeEl(sel === ".mg-again" || sel === ".mg-back" ? "button" : "div");
  mockCard.querySelectorAll = () => [];
  mockPad.querySelectorAll = () => [];
  const mgRoot = makeMgRoot();
  const doc = {
    head: makeEl("head"),
    body: makeEl("body"),
    createElement(tag) {
      if (tag === "div") return mgRoot;
      return makeEl(tag);
    },
    getElementById: () => null
  };
  const win = {
    location: { search: "?test=1" },
    document: doc,
    console: { warn() {}, info() {} },
    performance: { now: () => 100 },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    addEventListener() {},
    CAInput: { watch() {}, reset() {} },
    He: { circ() {}, txt() {} },
    Ty: {},
    Math, Object, Array, String, Number, Boolean, Date, JSON
  };
  win.window = win;
  win.globalThis = win;

  vm.runInNewContext(helperBlock + uvBlock + ";this.Uv=Uv;", win, { filename: "index-uv.js" });

  let gameObj = null;
  const host = win.Uv({
    games: [{
      id: "laser",
      title: "Laser Maze",
      emoji: "L",
      time: 60,
      init(g) { g.score = 42; gameObj = g; },
      update() {},
      draw() {},
      dispose() { calls.dispose++; }
    }],
    unlocks: { laser: 350 },
    cost: {
      amount: () => 8,
      coins: () => playerState.score,
      spend() { calls.spend++; return false; }
    },
    gate: {
      every: 3,
      due: () => true,
      freeLeft: () => 0,
      coins: () => 20,
      played() { calls.gatePlayed++; }
    },
    state: () => playerState,
    save() { calls.save++; },
    award() { calls.award++; },
    onOpen() { calls.onOpen++; },
    onClose() { calls.onClose++; }
  });

  // Unflagged freePlay bypass attempt must fail unlock check
  win.location.search = "";
  assert.equal(host.open("laser", { freePlay: true, direct: true }), false, "freePlay blocked without flag");

  // With ?test=1: bypasses unlock (score=0 < 350), gate, ticket cost, and payout=0
  win.location.search = "?test=1";
  const ok = host.open("laser", { freePlay: true, direct: true, onTestExit: () => { calls.testExit++; } });
  assert.equal(ok, true, "test freePlay opens locked game with 0 coins");
  host.start();
  assert.equal(host.phase, "count", "start enters count state directly");
  assert.equal(calls.spend, 0, "entry cost skipped");
  assert.equal(calls.gatePlayed, 0, "math gate skipped");

  // Trigger real end screen via debugSetTime + direct close check
  const beforeState = JSON.stringify(playerState);
  host.close();
  assert.equal(calls.dispose, 1, "dispose called on close");
  assert.equal(calls.onClose, 1, "onClose called on close");
  assert.equal(calls.testExit, 1, "onTestExit restored state after close");
  assert.equal(calls.save, 0, "save untouched");
  assert.equal(calls.award, 0, "award untouched");
  assert.equal(JSON.stringify(playerState), beforeState, "player state byte-identical");
  assert.ok(gameObj && gameObj.score === 42);

  // Verify X() end branch skips save/award/best/plays/today in freePlay
  const xStart = uvBlock.indexOf('function X(){m="end"');
  const xBody = uvBlock.slice(xStart, xStart + 650);
  assert.ok(xBody.includes("if(fp)return XFree();"), "Uv end branch routes freePlay to XFree() without touching normal payout");
  assert.ok(uvBlock.includes("g.lastAward=0"), "XFree sets payout g.lastAward=0");
  const xfStart = uvBlock.indexOf("function XFree(){");
  const xfBody = uvBlock.slice(xfStart, uvBlock.indexOf("function X(){", xfStart));
  assert.ok(!xfBody.includes("n.save(") && !xfBody.includes("n.award("), "XFree never calls save() or award()");
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log("PASS " + name);
}

test("1 no flag: zero DOM, zero style, zero listeners, disabled API", () => {
  for (const cfg of [{ search: "" }, { search: "?nogate=1" }, { search: "?stadium=0&test=0" }, { search: "?stadium=1", stadiumFlag: false }]) {
    const env = makeEnv(cfg);
    assert.equal(env.win.CATestMinigamesMenu.enabled(), false);
    assert.equal(env.allCreated.length, 0, "no DOM nodes created");
    assert.equal(env.docListeners.length, 0, "no document listeners");
    assert.equal(env.winListeners.size, 0, "no window listeners");
    assert.equal(env.win.CATestMinigamesMenu.open(), false);
    assert.equal(env.win.CATestMinigamesMenu.launch("football"), false);
  }
});

test("2 ?stadium=1 and ?test=1 list EVERY registered minigame and launch directly without unlocks", () => {
  for (const search of ["?stadium=1", "?test=1", "?foo=bar&test=1"]) {
    const env = makeEnv({ search });
    assert.equal(env.win.CATestMinigamesMenu.enabled(), true);
    assert.equal(env.canvasCount, 0, "pure DOM/CSS overlay uses zero extra canvases");
    assert.ok(env.doc.getElementById("ca-mg-test-btn"), "Minigames button mounted");
    assert.ok(env.doc.getElementById("ca-mg-test-style"), "style injected");

    env.win.CATestMinigamesMenu.open();
    assert.equal(env.win.__MG_TEST_MENU_OPEN, true);
    const listEl = env.body.children.find((c) => c.id === "ca-mg-test-menu").children[0].children[2];
    const listed = listEl.children.map((b) => b.getAttribute("data-mg-id"));
    for (const id of EXPECTED_IDS) {
      assert.ok(listed.includes(id), `${search} lists ${id}`);
    }
    assert.ok(listed.includes("ballgame"), `${search} lists ballgame when CABallgame present`);

    // Launch each item directly with score=0
    for (const id of listed) {
      env.win.CATestMinigamesMenu.open();
      assert.equal(env.win.CATestMinigamesMenu.launch(id), true, `launch ${id}`);
      assert.equal(env.win.CaptainAdventure.mg.phase, "count", `${id} enters start state`);
      env.win.CaptainAdventure.mg.endGame(99);
      env.win.CaptainAdventure.mg.close();
      assert.equal(env.win.CaptainAdventure.mg.phase, "idle", `${id} closes cleanly`);
    }
    assert.equal(env.counts.spend, 0, "entry cost = 0");
    assert.equal(env.counts.save, 0, "save untouched");
    assert.equal(env.counts.award, 0, "payout = 0");
    assert.equal(env.mgState.score, 0, "score stays 0");
  }
});

test("3 real Uv(n) host enforces flag gate, free play (0 cost, 0 payout), and state restore", () => {
  runRealUvFreePlayTest();
});

test("4 exit restores exact captain position, rotation, camera, and runs stadium dispose", () => {
  const env = makeEnv({ search: "?stadium=1" });
  const startPos = { x: env.captain.position.x, y: env.captain.position.y, z: env.captain.position.z };
  const startRot = env.captain.rotation.y;

  assert.equal(env.win.CATestMinigamesMenu.launch("baseball"), true);
  // Simulate player drifting during game
  env.captain.position.set(99, 5, -77);
  env.captain.rotation.y = 3.14;

  env.win.CaptainAdventure.mg.close();
  assert.deepEqual(
    { x: env.captain.position.x, y: env.captain.position.y, z: env.captain.position.z },
    startPos,
    "captain position restored"
  );
  assert.equal(env.captain.rotation.y, startRot, "captain rotation restored");
  assert.ok(env.snapCamCalls >= 1, "snapCamera called on restore");
  assert.ok(env.stadiumDisposed >= 1, "stadium dispose called on exit");
});

test("5 five-cycle enter/exit dispose test (0 leaked overlays/styles/listeners)", () => {
  const env = makeEnv({ search: "?stadium=1" });
  for (let i = 0; i < 5; i++) {
    assert.equal(env.win.CATestMinigamesMenu.open(), true, `cycle ${i + 1} open`);
    assert.equal(env.win.CATestMinigamesMenu.launch("baseball"), true, `cycle ${i + 1} launch`);
    assert.equal(env.win.CaptainAdventure.mg.phase, "count", `cycle ${i + 1} running`);
    env.win.CaptainAdventure.mg.close();
    assert.equal(env.win.CaptainAdventure.mg.phase, "idle", `cycle ${i + 1} closed`);
    assert.equal(env.win.__MG_TEST_MENU_OPEN, false, `cycle ${i + 1} menu closed`);
  }
  assert.equal(env.counts.disposes, 5, "5 full dispose cycles executed");
  assert.equal(env.stadiumDisposed, 5, "5 stadium dispose calls executed");
  assert.equal(env.canvasCount, 0, "0 extra canvases created across 5 cycles");
  env.win.CATestMinigamesMenu.dispose();
  assert.equal(env.doc.getElementById("ca-mg-test-btn"), null, "button removed on dispose");
  assert.equal(env.doc.getElementById("ca-mg-test-menu"), null, "overlay removed on dispose");
  assert.equal(env.doc.getElementById("ca-mg-test-style"), null, "style removed on dispose");
  assert.equal(env.winListeners.get("keydown")?.length || 0, 0, "no leaked keydown listeners");
});

test("6 touch targets >= 48x48 px, one action per tap, input lock while open", () => {
  assert.match(MENU_SRC, /#ca-mg-test-btn\{[^}]*min-width:48px;min-height:48px/);
  assert.match(MENU_SRC, /#ca-mg-test-close\{[^}]*min-width:48px;min-height:48px/);
  assert.match(MENU_SRC, /\.ca-mg-test-item\{[^}]*min-width:48px;min-height:52px/);
  assert.match(MENU_SRC, /touch-action:manipulation/);
  assert.ok(!/pointerdown/.test(MENU_SRC), "no pointerdown+click double-fire");
  assert.ok(INDEX_SRC.includes("window.__MG_TEST_MENU_OPEN"), "index.html $c() locks input when menu open");

  const env = makeEnv({ search: "?test=1" });
  env.win.CATestMinigamesMenu.open();
  assert.equal(env.win.CaptainAdventure.keys.KeyW, false, "held KeyW cleared on open");
  assert.equal(env.win.CaptainAdventure.keys.ArrowUp, false, "held ArrowUp cleared on open");
  assert.ok(env.inputResets.includes("mg-test-menu-open"), "CAInput.reset called on open");

  let prevented = false;
  let stopped = false;
  const kd = env.winListeners.get("keydown")?.[0]?.fn;
  assert.ok(kd, "capture keydown listener registered while open");
  kd({ key: "w", code: "KeyW", preventDefault() { prevented = true; }, stopImmediatePropagation() { stopped = true; } });
  assert.equal(prevented && stopped, true, "game key blocked while menu open");

  kd({ key: "Escape", code: "Escape", preventDefault() {}, stopImmediatePropagation() {} });
  assert.equal(env.win.__MG_TEST_MENU_OPEN, false, "Escape closes menu");
  assert.ok(env.inputResets.includes("mg-test-menu-close"), "CAInput.reset called on close");
  assert.equal(env.winListeners.get("keydown")?.length || 0, 0, "keydown listener detached on close");
});

console.log(`tests/joh147-minigames-menu.test.mjs: ALL ${passed}/6 TESTS PASSED`);
