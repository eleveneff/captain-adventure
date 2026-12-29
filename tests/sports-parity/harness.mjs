/**
 * Zero-browser stubs for the sports parity suite.
 * Tracks timers, rAF, listeners, canvases, and WebGL/THREE resource lifetimes.
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const DT = 1 / 60;
export const SEED = 7;

export function mulberry32(seed) {
  let s = seed >>> 0 || 1;
  return function () {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function classList(el) {
  const set = new Set(String(el.className || "").split(/\s+/).filter(Boolean));
  const sync = () => { el.className = [...set].join(" "); };
  return {
    add(...xs) { xs.forEach((x) => set.add(x)); sync(); },
    remove(...xs) { xs.forEach((x) => set.delete(x)); sync(); },
    toggle(x, on) { if (on === true) set.add(x); else if (on === false) set.delete(x); else if (set.has(x)) set.delete(x); else set.add(x); sync(); },
    contains(x) { return set.has(x); }
  };
}

function makeEl(tag, doc) {
  const el = {
    tagName: String(tag || "div").toUpperCase(),
    id: "",
    className: "",
    style: {},
    children: [],
    parentNode: null,
    isConnected: true,
    textContent: "",
    innerHTML: "",
    width: 960,
    height: 600,
    dataset: {},
    attributes: {},
    onclick: null,
    setAttribute(k, v) { this.attributes[k] = String(v); if (k === "id") this.id = String(v); },
    getAttribute(k) { return this.attributes[k]; },
    appendChild(child) { child.parentNode = this; this.children.push(child); child.isConnected = true; return child; },
    remove() { this.isConnected = false; if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((c) => c !== this); },
    querySelector(sel) { return queryAll(this, sel)[0] || null; },
    querySelectorAll(sel) { return queryAll(this, sel); },
    addEventListener() { doc._listeners.push({ target: this, type: arguments[0] }); },
    removeEventListener() {},
    getBoundingClientRect() { return { left: 0, top: 0, width: 960, height: 600 }; },
    getContext(kind) {
      if (kind === "webgl" || kind === "webgl2" || kind === "experimental-webgl") return doc._gl;
      return makeCtx2d(this);
    }
  };
  el.classList = classList(el);
  return el;
}

function queryAll(root, sel) {
  const out = [];
  const walk = (n) => {
    if (!n) return;
    if (sel.startsWith("#") && n.id === sel.slice(1)) out.push(n);
    else if (sel.startsWith(".") && n.classList && n.classList.contains(sel.slice(1))) out.push(n);
    else if (sel.includes(" ") || sel.includes(".")) {
      if (sel === "#mg .mg-pad" && n.className && String(n.className).includes("mg-pad")) out.push(n);
      if (sel === "#mg .mg-title" && n.className && String(n.className).includes("mg-title")) out.push(n);
    } else if (n.tagName === String(sel).toUpperCase()) out.push(n);
    (n.children || []).forEach(walk);
  };
  walk(root);
  return out;
}

function makeCtx2d(canvas) {
  const noop = () => {};
  const ctx = {
    canvas,
    fillStyle: "#000",
    strokeStyle: "#000",
    lineWidth: 1,
    font: "10px sans-serif",
    textAlign: "left",
    textBaseline: "alphabetic",
    globalAlpha: 1,
    shadowBlur: 0,
    imageSmoothingEnabled: true,
    save: noop, restore: noop, translate: noop, rotate: noop, scale: noop,
    setTransform: noop, transform: noop, beginPath: noop, closePath: noop,
    moveTo: noop, lineTo: noop, quadraticCurveTo: noop, bezierCurveTo: noop,
    arc: noop, arcTo: noop, ellipse: noop, rect: noop, clip: noop,
    fill: noop, stroke: noop, fillRect: noop, strokeRect: noop, clearRect: noop,
    fillText: noop, strokeText: noop, drawImage: noop, setLineDash: noop,
    createLinearGradient() { return { addColorStop: noop }; },
    createRadialGradient() { return { addColorStop: noop }; },
    measureText(t) { return { width: String(t || "").length * 8 }; },
    getImageData() { return { data: new Uint8ClampedArray(4), width: 1, height: 1 }; }
  };
  return ctx;
}

function makeGl(stats) {
  const bufs = new Set();
  const texs = new Set();
  const shaders = new Set();
  const programs = new Set();
  const gl = {
    VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4,
    ARRAY_BUFFER: 5, ELEMENT_ARRAY_BUFFER: 6, STATIC_DRAW: 7, DYNAMIC_DRAW: 8,
    FLOAT: 9, UNSIGNED_SHORT: 10, TRIANGLES: 11, TEXTURE_2D: 12, RGBA: 13,
    UNSIGNED_BYTE: 14, TEXTURE_MIN_FILTER: 15, TEXTURE_MAG_FILTER: 16,
    LINEAR: 17, CLAMP_TO_EDGE: 18, TEXTURE_WRAP_S: 19, TEXTURE_WRAP_T: 20,
    COLOR_BUFFER_BIT: 21, DEPTH_BUFFER_BIT: 22, DEPTH_TEST: 23, BLEND: 24,
    SRC_ALPHA: 25, ONE_MINUS_SRC_ALPHA: 26, CULL_FACE: 27,
    createBuffer() { const b = { id: bufs.size + 1 }; bufs.add(b); stats.glCreate.buffers++; return b; },
    deleteBuffer(b) { if (b && bufs.delete(b)) stats.glDispose.buffers++; },
    createTexture() { const t = { id: texs.size + 1 }; texs.add(t); stats.glCreate.textures++; return t; },
    deleteTexture(t) { if (t && texs.delete(t)) stats.glDispose.textures++; },
    createShader() { const s = { id: shaders.size + 1 }; shaders.add(s); stats.glCreate.shaders++; return s; },
    deleteShader(s) { if (s && shaders.delete(s)) stats.glDispose.shaders++; },
    createProgram() { const p = { id: programs.size + 1 }; programs.add(p); stats.glCreate.programs++; return p; },
    deleteProgram(p) { if (p && programs.delete(p)) stats.glDispose.programs++; },
    shaderSource() {}, compileShader() {}, getShaderParameter() { return true; },
    getShaderInfoLog() { return ""; }, attachShader() {}, linkProgram() {},
    getProgramParameter() { return true; }, getProgramInfoLog() { return ""; },
    useProgram() {}, bindBuffer() {}, bufferData() {}, bufferSubData() {},
    enableVertexAttribArray() {}, vertexAttribPointer() {},
    getAttribLocation() { return 0; }, getUniformLocation() { return {}; },
    uniform1f() {}, uniform1i() {}, uniform2f() {}, uniform3f() {}, uniform3fv() {},
    uniformMatrix4fv() {}, viewport() {}, clearColor() {}, clear() {},
    enable() {}, disable() {}, blendFunc() {}, depthFunc() {},
    bindTexture() {}, texImage2D() {}, texParameteri() {}, activeTexture() {},
    drawArrays() {}, drawElements() {}, getExtension() { return { vertexAttribDivisorANGLE() {}, drawArraysInstancedANGLE() {}, drawElementsInstancedANGLE() {} }; },
    getParameter() { return 0; }, pixelStorei() {},
    live() { return { buffers: bufs.size, textures: texs.size, shaders: shaders.size, programs: programs.size }; }
  };
  return gl;
}

export function createWorld(opts = {}) {
  const stats = {
    timeouts: new Map(),
    intervals: new Map(),
    rafs: new Map(),
    nextTimer: 1,
    listeners: [],
    canvases: 0,
    threeCreate: { geometries: 0, materials: 0, textures: 0 },
    threeDispose: { geometries: 0, materials: 0, textures: 0 },
    glCreate: { buffers: 0, textures: 0, shaders: 0, programs: 0 },
    glDispose: { buffers: 0, textures: 0, shaders: 0, programs: 0 },
    audioStarts: 0,
    audioStops: 0
  };
  const rng = mulberry32(opts.seed == null ? SEED : opts.seed);
  const math = Object.create(Math);
  math.random = rng;

  const document = {
    _listeners: stats.listeners,
    _gl: null,
    head: null,
    documentElement: null,
    body: null,
    createElement(tag) {
      if (String(tag).toLowerCase() === "canvas") stats.canvases++;
      const el = makeEl(tag, document);
      if (String(tag).toLowerCase() === "canvas") {
        el.width = 960;
        el.height = 600;
      }
      return el;
    },
    getElementById(id) {
      const all = [];
      const walk = (n) => { if (!n) return; if (n.id === id) all.push(n); (n.children || []).forEach(walk); };
      walk(document.documentElement);
      walk(document.body);
      walk(document.head);
      return all[0] || document._ids[id] || null;
    },
    querySelector(sel) {
      if (sel === "#mg") return document._ids.mg;
      if (sel === "#mg .mg-pad") return document._ids.mg && document._ids.mg.querySelector(".mg-pad");
      if (sel === "#mg .mg-title") return document._ids.mg && document._ids.mg.querySelector(".mg-title");
      if (sel.startsWith("#") && !sel.includes(" ")) return document.getElementById(sel.slice(1));
      return document.body.querySelector(sel) || document.head.querySelector(sel);
    },
    querySelectorAll(sel) { return document.body.querySelectorAll(sel); },
    addEventListener(type, fn) { stats.listeners.push({ target: "document", type, fn }); },
    removeEventListener() {},
    _ids: {}
  };
  document.documentElement = makeEl("html", document);
  document.head = makeEl("head", document);
  document.body = makeEl("body", document);
  document.documentElement.appendChild(document.head);
  document.documentElement.appendChild(document.body);
  const mg = makeEl("div", document);
  mg.id = "mg";
  mg.className = "hidden";
  const pad = makeEl("div", document);
  pad.className = "mg-pad";
  const title = makeEl("span", document);
  title.className = "mg-title";
  const stage = makeEl("div", document);
  stage.className = "mg-stage";
  const canvas = document.createElement("canvas");
  stage.appendChild(canvas);
  mg.appendChild(title);
  mg.appendChild(stage);
  mg.appendChild(pad);
  document.body.appendChild(mg);
  document._ids.mg = mg;
  document.body.classList = classList(document.body);

  document._gl = makeGl(stats);

  const save = {
    score: opts.score == null ? 200 : opts.score,
    sound: opts.sound !== false,
    reduceMotion: !!opts.reduceMotion,
    badges: {},
    prizes: [],
    fuel: {},
    mg: { best: {}, plays: {}, today: {} }
  };

  const timeouts = stats.timeouts;
  function setTimeout_(fn, ms) {
    const id = stats.nextTimer++;
    timeouts.set(id, { fn, ms: ms || 0 });
    return id;
  }
  function clearTimeout_(id) { timeouts.delete(id); }
  function setInterval_(fn, ms) {
    const id = stats.nextTimer++;
    stats.intervals.set(id, { fn, ms: ms || 0 });
    return id;
  }
  function clearInterval_(id) { stats.intervals.delete(id); }
  function raf(fn) {
    const id = stats.nextTimer++;
    stats.rafs.set(id, fn);
    return id;
  }
  function caf(id) { stats.rafs.delete(id); }

  function AudioContext() {
    this.currentTime = 0;
    this.destination = {};
    this.state = "running";
    this.resume = () => Promise.resolve();
    this.createOscillator = () => {
      stats.audioStarts++;
      return {
        type: "square",
        frequency: { value: 0, setValueAtTime() {} },
        connect() {},
        start() {},
        stop() { stats.audioStops++; },
        disconnect() {},
        onended: null
      };
    };
    this.createGain = () => ({
      connect() {},
      disconnect() {},
      gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, value: 0 }
    });
  }

  const windowObj = {
    document,
    Math: math,
    Date,
    console,
    performance: { now: () => 0 },
    setTimeout: setTimeout_,
    clearTimeout: clearTimeout_,
    setInterval: setInterval_,
    clearInterval: clearInterval_,
    requestAnimationFrame: raf,
    cancelAnimationFrame: caf,
    addEventListener(type, fn, opts_) { stats.listeners.push({ target: "window", type, fn, opts: opts_ }); },
    removeEventListener(type, fn) {
      stats.listeners = stats.listeners.filter((l) => !(l.target === "window" && l.type === type && l.fn === fn));
    },
    matchMedia() { return { matches: !!opts.prefersReducedMotion, addListener() {}, addEventListener() {} }; },
    AudioContext,
    webkitAudioContext: AudioContext,
    CAReduceMotion: !!opts.CAReduceMotion,
    __videoPause: !!opts.videoPause,
    innerWidth: 1024,
    innerHeight: 768
  };
  windowObj.window = windowObj;
  windowObj.globalThis = windowObj;
  windowObj.self = windowObj;

  const CA = {
    paused: !!opts.CAPaused,
    state: () => save,
    setScore(n) { save.score = n; },
    save() {},
    mg: { defs: {} }
  };
  windowObj.CaptainAdventure = CA;

  const context = vm.createContext(windowObj);

  function load(file) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, file), "utf8"), context, { filename: file });
  }

  function pending() {
    return {
      timeouts: timeouts.size,
      intervals: stats.intervals.size,
      rafs: stats.rafs.size,
      listeners: stats.listeners.length
    };
  }

  function flushTimeouts(limit = 8) {
    for (let i = 0; i < limit && timeouts.size; i++) {
      const [id, job] = timeouts.entries().next().value;
      timeouts.delete(id);
      try { job.fn(); } catch { /* ignore stub timer errors */ }
    }
  }

  return {
    stats, save, document, mg, pad, canvas, context, window: windowObj, CA, load, pending, flushTimeouts, math, rng
  };
}

export function makeHostGame(world) {
  const g = {
    W: 960, H: 600, t: 0, left: 60, score: 0, over: false, shake: 0,
    fl: [], pt: [], best: 0, holdCount: false, count: 0,
    add(se) { g.score = Math.max(0, g.score + se); },
    pop() {}, burst() {},
    rnd: (a, b) => a + world.math.random() * (b - a),
    sfx: { win() {}, good() {}, bad() {}, click() {} }
  };
  return g;
}

/**
 * Real host payout extracted and evaluated directly from index.html (Uv/X).
 * Coin values, caps, and bonus curves are read from live source, never duplicated.
 */
function loadHostContract() {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const capsMatch = html.match(/perPlayCap\s*:\s*(\d+)\s*,\s*dailyCap\s*:\s*(\d+)/);
  if (!capsMatch) throw new Error("Could not extract perPlayCap/dailyCap from index.html");
  const perPlayCap = Number(capsMatch[1]);
  const dailyCap = Number(capsMatch[2]);

  const ticketDefMatch = html.match(/\bZ_\s*=\s*(\d+)\s*,\s*J_\s*=\s*(\{[^}]+\})/);
  if (!ticketDefMatch) throw new Error("Could not extract ticket prices (Z_/J_) from index.html");
  const defaultTicket = Number(ticketDefMatch[1]);
  const ticketMap = vm.runInNewContext("(" + ticketDefMatch[2] + ")");
  const tickets = {
    football: ticketMap.football != null ? ticketMap.football : defaultTicket,
    baseball: ticketMap.baseball != null ? ticketMap.baseball : defaultTicket,
    tecmo: ticketMap.tecmo != null ? ticketMap.tecmo : defaultTicket
  };

  const uvIdx = html.indexOf("function Uv(");
  if (uvIdx < 0) throw new Error("Could not locate function Uv( in index.html");
  const xMatch = html.slice(uvIdx, uvIdx + 30000).match(
    /function X\(\)\{[^}]*?(let H=Math\.max\(0,Math\.round\(y\.bonus\?y\.bonus\(ye\):ye\/5\)\);ye>0&&\(H=Math\.max\(1,H\)\);let Te=Math\.max\(0,s-\(q\.today\[se\]\|\|0\)\),Le=Math\.min\(i,H,Te\);q\.today\[se\]=\(q\.today\[se\]\|\|0\)\+Le,n\.save\(\),Le>0&&n\.award\(Le,se\))/
  );
  if (!xMatch) throw new Error("Could not extract payout formula from Uv/X in index.html");
  const payoutScript = new vm.Script(
    "(function(ye, y, q, se, i, s, n){" + xMatch[1] + ";return Le;})"
  );
  const runHostPayout = payoutScript.runInNewContext({ Math });

  return { perPlayCap, dailyCap, tickets, runHostPayout };
}

const HOST_CONTRACT = loadHostContract();
const _cachedBonusByImpl = new Map();

function activeSportsImpl() {
  const raw = String(process.env.CA_SPORTS_IMPL || "legacy").toLowerCase();
  if (raw !== "legacy" && raw !== "core") {
    throw new Error("CA_SPORTS_IMPL must be legacy or core, got " + raw);
  }
  return raw;
}

function realBonusMap(implOverride) {
  const impl = implOverride || activeSportsImpl();
  if (_cachedBonusByImpl.has(impl)) return _cachedBonusByImpl.get(impl);
  const world = createWorld({ seed: SEED });
  world.window.CA_SPORTS_IMPL = impl;
  world.load("arcade/teamColors.js");
  world.load("sports-feel.js");
  if (impl === "core") world.load(process.env.CA_SPORTS_CORE || "sports-core.js");
  world.load("gridiron.js");
  world.load("homerun.js");
  world.load("fieldgoal.js");
  const map = {
    football: world.window.CAFieldGoal.game.bonus,
    baseball: world.window.CAHomeRun.game.bonus,
    tecmo: world.window.CAGridiron.game.bonus
  };
  _cachedBonusByImpl.set(impl, map);
  return map;
}

export const HOST = {
  perPlayCap: HOST_CONTRACT.perPlayCap,
  dailyCap: HOST_CONTRACT.dailyCap,
  tickets: HOST_CONTRACT.tickets,
  get bonus() { return realBonusMap(); }
};

export function hostAward(gameId, score, todayUsed, bonusFn) {
  const ye = Math.floor(score);
  const fn = bonusFn !== undefined ? bonusFn : realBonusMap()[gameId];
  const q = { today: { [gameId]: todayUsed || 0 } };
  let awarded = 0;
  const n = { save() {}, award(amount) { awarded = amount; } };
  const le = HOST_CONTRACT.runHostPayout(ye, { bonus: fn }, q, gameId, HOST_CONTRACT.perPlayCap, HOST_CONTRACT.dailyCap, n);
  return le > 0 ? awarded : 0;
}

export function resultTier(gameId, score) {
  if (gameId === "tecmo") return score >= 21 ? "legend" : score >= 7 ? "touchdown" : "hustle";
  if (gameId === "baseball") return score >= 10 ? "king" : "swings";
  if (gameId === "football") return score >= 25 ? "allpro" : "kicker";
  return score > 0 ? "played" : "none";
}

export function starsFor(gameId, score) {
  if (gameId === "tecmo") return score >= 21 ? 3 : score >= 7 ? 2 : score > 0 ? 1 : 0;
  if (gameId === "baseball") return score >= 10 ? 3 : score >= 4 ? 2 : score > 0 ? 1 : 0;
  if (gameId === "football") return score >= 25 ? 3 : score >= 12 ? 2 : score > 0 ? 1 : 0;
  return 0;
}

export function read(file) {
  return fs.readFileSync(path.join(ROOT, file), "utf8");
}

export function fixturePath(name) {
  return path.join(ROOT, "tests/sports-parity/fixtures", name);
}

export function loadFixture(name) {
  return JSON.parse(fs.readFileSync(fixturePath(name), "utf8"));
}

export function writeFixture(name, data) {
  fs.mkdirSync(path.dirname(fixturePath(name)), { recursive: true });
  fs.writeFileSync(fixturePath(name), JSON.stringify(data, null, 2) + "\n");
}

export function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function near(a, b, tol) {
  return Math.abs(Number(a) - Number(b)) <= (tol == null ? 1e-9 : tol);
}
