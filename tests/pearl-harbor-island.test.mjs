/* Standalone pure-Node unit & QA test for pearl-harbor-island.js (JOH-58 / JOH-59).
 * Verifies placement clearance, WebGL2 hygiene, pause/reduce-motion guards,
 * draw-call & triangle budgets, symmetric dispose(), speech mute guard,
 * and edu-quiz-integrity-qa compliance.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

const moduleSrc = fs.readFileSync(path.join(repoRoot, "pearl-harbor-island.js"), "utf8");
const monumentSrc = fs.readFileSync(path.join(repoRoot, "monument-data.js"), "utf8");

// ---------- 1. Static WebGL2 & Hygiene Checks ----------
assert.equal(/\bwebgpu\b/i.test(moduleSrc), false, "Must not reference WebGPU");
assert.equal(/\bthree\/tsl\b/i.test(moduleSrc), false, "Must not import TSL");
assert.equal(/https?:\/\/(?:cdn|unpkg|jsdelivr)/i.test(moduleSrc), false, "Must not import external CDNs");
assert.equal(/setInterval\s*\(/.test(moduleSrc), false, "Must not create unguarded setInterval pollers");
assert.equal(/catch\s*(?:\([^)]*\))?\s*\{\s*\}/.test(moduleSrc), false, "Must not contain silent empty catch{} blocks");

// ---------- 2. Load Module in Isolated VM Context ----------
function makeListenerHost() {
  const listeners = new Map();
  return {
    hidden: false,
    _listeners: listeners,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      if (listeners.has(type)) listeners.get(type).delete(fn);
    },
    createElement(tag) {
      if (tag !== "canvas") return {};
      const ctx = {
        fillStyle: "", strokeStyle: "", lineWidth: 1, textAlign: "", font: "",
        fillRect() {}, strokeRect() {}, fillText() {}, beginPath() {}, arc() {}, fill() {}
      };
      return { width: 0, height: 0, getContext: () => ctx };
    }
  };
}

let mockReducedMotion = false;
let mockMuted = false;
const spoken = [];
let canceledCount = 0;

const docMock = makeListenerHost();
const winMock = {
  __videoPause: false,
  CAReduceMotion: false,
  CASfx: { muted: () => mockMuted },
  matchMedia: (q) => ({ matches: q.includes("prefers-reduced-motion") ? mockReducedMotion : false }),
  speechSynthesis: {
    speak: (u) => spoken.push(u),
    cancel: () => { canceledCount += 1; }
  },
  AudioContext: class {
    constructor() { this.currentTime = 0; this.destination = {}; this.closed = false; this.oscCount = 0; }
    createGain() {
      return {
        gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {}, disconnect() {}
      };
    }
    createOscillator() {
      this.oscCount += 1;
      return {
        type: "sine",
        frequency: { value: 440, setValueAtTime() {} },
        connect() {}, disconnect() {}, start() {}, stop() {}, onended: null
      };
    }
    close() { this.closed = true; }
  },
  SpeechSynthesisUtterance: class {
    constructor(text) { this.text = text; this.rate = 1; this.pitch = 1; this.lang = ""; }
  }
};

const sandbox = {
  window: winMock,
  document: docMock,
  console,
  Object, Array, String, Number, Math, Set, Map, Float32Array, Date, isFinite,
  Error
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(monumentSrc, sandbox);
vm.runInContext(moduleSrc, sandbox);

const PH = sandbox.window.PearlHarborIsland;
const MD = sandbox.window.MonumentData;
assert.ok(PH, "window.PearlHarborIsland must be defined");
assert.equal(Object.isFrozen(PH), true, "API must be frozen");
assert.equal(PH.engine, "webgl2", "Engine must explicitly declare webgl2");

// ---------- 3. Placement & JOH-59 Clearance Checks ----------
assert.equal(PH.ANCHOR.x, 420, "Anchor X must match JOH-59 (420)");
assert.equal(PH.ANCHOR.z, 210, "Anchor Z must match JOH-59 (210)");
assert.ok(PH.ANCHOR.homeDistanceM > 460 && PH.ANCHOR.homeDistanceM < 475, "Home distance should be ~469.6 m");
assert.ok(PH.ANCHOR.homeDistanceM > 80, "Must sit well clear of Home Harbor racetrack (<80 m)");

const libertyClear = PH.computeClearance(245, 170, 41.9);
assert.equal(libertyClear.clearWater, 115.6, "Must keep 115.6 m clear water from approved Liberty (245, 170)");
assert.equal(libertyClear.passesMinChannel, true, "Liberty channel must be >= 110 m");

const neighbors = [
  { name: "Turtle Cove", x: 147.6, z: 281.3, r: 20.9 },
  { name: "Pirate Point", x: -265.3, z: 164.1, r: 22.0 },
  { name: "Parrot Palms", x: -193.6, z: -259.1, r: 19.8 },
  { name: "Heartland Isle", x: 330, z: -140, r: 22.0 },
  { name: "Bay Headland (proposed)", x: 240, z: 175, r: 24.0 }
];
for (const n of neighbors) {
  const res = PH.computeClearance(n.x, n.z, n.r);
  assert.equal(res.passesMinChannel, true, `${n.name} clearance (${res.clearWater} m) must be >= 110 m`);
}

// Normalized map markers
assert.equal(PH.MAP_MARKERS.length, 5, "Must expose 5 interactive map markers");
for (const m of PH.MAP_MARKERS) {
  assert.ok(m.x >= 0 && m.x <= 1 && m.y >= 0 && m.y <= 1, `Marker ${m.id} must be normalized [0,1]`);
}

// ---------- 4. Speech Guard (CASfx.muted()) ----------
mockMuted = true;
assert.equal(PH.speakText("Pearl Harbor"), false, "Speech must be blocked when CASfx.muted() is true");
assert.equal(spoken.length, 0, "No utterance should fire while muted");

mockMuted = false;
assert.equal(PH.speakText("Pearl Harbor"), true, "Speech should play when unmuted");
assert.equal(spoken.length, 1, "One utterance should fire when unmuted");
assert.equal(PH.stopSpeech(), true, "stopSpeech should cancel active speech");
assert.ok(canceledCount >= 1, "speechSynthesis.cancel must be called");

// ---------- 5. Minimal Three.js WebGL2 Mock + Budget & Dispose Test ----------
const disposedResources = { geometries: 0, materials: 0, textures: 0 };

class MockBufferGeometry {
  constructor() {
    this.attributes = {};
    this.index = null;
    this.disposed = false;
  }
  setAttribute(name, attr) { this.attributes[name] = attr; }
  setIndex(arr) { this.index = { count: arr.length, array: arr }; }
  translate() {}
  computeVertexNormals() {}
  dispose() {
    if (!this.disposed) {
      this.disposed = true;
      disposedResources.geometries += 1;
    }
  }
}

class MockBufferAttribute {
  constructor(array, itemSize) {
    this.array = array;
    this.itemSize = itemSize;
    this.count = array.length / itemSize;
    this.needsUpdate = false;
  }
}

class MockObj {
  constructor() {
    this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
    this.rotation = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
    this.scale = { x: 1, y: 1, z: 1, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
    this.matrix = {};
    this.children = [];
    this.parent = null;
    this.name = "";
  }
  add(child) {
    child.parent = this;
    this.children.push(child);
  }
  remove(child) {
    this.children = this.children.filter((c) => c !== child);
    if (child.parent === this) child.parent = null;
  }
  updateMatrix() {}
  traverse(fn) {
    fn(this);
    for (const c of this.children) c.traverse(fn);
  }
}

class MockMesh extends MockObj {
  constructor(geometry, material) {
    super();
    this.isMesh = true;
    this.geometry = geometry;
    this.material = material;
  }
}

class MockInstancedMesh extends MockMesh {
  constructor(geometry, material, count) {
    super(geometry, material);
    this.isInstancedMesh = true;
    this.count = count;
    this.instanceMatrix = { needsUpdate: false };
    this.boundingSphereComputed = false;
  }
  setMatrixAt() {}
  computeBoundingSphere() { this.boundingSphereComputed = true; }
}

class MockMaterial {
  constructor(params) {
    Object.assign(this, params);
    this.disposed = false;
  }
  dispose() {
    if (!this.disposed) {
      this.disposed = true;
      disposedResources.materials += 1;
    }
  }
}

class MockTexture {
  constructor(canvas) {
    this.canvas = canvas;
    this.needsUpdate = false;
    this.disposed = false;
  }
  dispose() {
    if (!this.disposed) {
      this.disposed = true;
      disposedResources.textures += 1;
    }
  }
}

const MockTHREE = {
  FrontSide: 0,
  DoubleSide: 2,
  SRGBColorSpace: "srgb",
  Group: class extends MockObj {},
  Object3D: MockObj,
  Mesh: MockMesh,
  InstancedMesh: MockInstancedMesh,
  BufferGeometry: MockBufferGeometry,
  BufferAttribute: MockBufferAttribute,
  MeshStandardMaterial: MockMaterial,
  CanvasTexture: MockTexture,
  BoxGeometry: class extends MockBufferGeometry {
    constructor() { super(); this.setAttribute("position", new MockBufferAttribute(new Float32Array(24 * 3), 3)); this.setIndex(new Array(36).fill(0)); }
  },
  CylinderGeometry: class extends MockBufferGeometry {
    constructor(rt, rb, h, seg) { super(); const n = (seg || 8) * 4; this.setAttribute("position", new MockBufferAttribute(new Float32Array(n * 3), 3)); this.setIndex(new Array(seg * 12).fill(0)); }
  },
  OctahedronGeometry: class extends MockBufferGeometry {
    constructor() { super(); this.setAttribute("position", new MockBufferAttribute(new Float32Array(24 * 3), 3)); }
  },
  DodecahedronGeometry: class extends MockBufferGeometry {
    constructor() { super(); this.setAttribute("position", new MockBufferAttribute(new Float32Array(108 * 3), 3)); }
  },
  PlaneGeometry: class extends MockBufferGeometry {
    constructor(w, h, ws = 1, hs = 1) {
      super();
      this.parameters = { width: w, height: h, widthSegments: ws, heightSegments: hs };
      const cols = ws + 1, rows = hs + 1;
      const arr = new Float32Array(cols * rows * 3);
      let k = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          arr[k++] = -w / 2 + (c / ws) * w;
          arr[k++] = -h / 2 + (r / hs) * h;
          arr[k++] = 0;
        }
      }
      this.setAttribute("position", new MockBufferAttribute(arr, 3));
      this.setIndex(new Array(ws * hs * 6).fill(0));
    }
  },
  Shape: class {
    moveTo() {} lineTo() {} closePath() {}
  },
  ExtrudeGeometry: class extends MockBufferGeometry {
    constructor() { super(); this.setAttribute("position", new MockBufferAttribute(new Float32Array(240 * 3), 3)); this.setIndex(new Array(480).fill(0)); }
  }
};

const sceneMock = new MockObj();
const instance = PH.mount({ THREE: MockTHREE, scene: sceneMock });
assert.equal(sceneMock.children.length, 1, "Mounted group must be attached to scene");
assert.equal(instance.group.position.x, 420, "Mounted X must be 420");
assert.equal(instance.group.position.z, 210, "Mounted Z must be 210");

// Verify QC r2 fixes on live mounted scene graph
const byName = new Map();
instance.group.traverse((o) => { if (o && o.name) byName.set(o.name, o); });

const plaqueFaceObj = byName.get("ph-plaque-face");
assert.ok(plaqueFaceObj, "ph-plaque-face must exist");
assert.equal(plaqueFaceObj.geometry.parameters?.width, 4.4, "ph-plaque-face must be PlaneGeometry(4.4, 2.2)");
assert.equal(plaqueFaceObj.geometry.parameters?.height, 2.2, "ph-plaque-face must be PlaneGeometry(4.4, 2.2)");
assert.equal(plaqueFaceObj.material.side, MockTHREE.FrontSide, "ph-plaque-face must use FrontSide");
assert.equal(plaqueFaceObj.rotation.y, -Math.PI / 2, "ph-plaque-face must rotate -PI/2 to face -X");
assert.equal(plaqueFaceObj.position.x, 10.33, "ph-plaque-face x must be 10.33");
assert.equal(plaqueFaceObj.position.y, 3.65, "ph-plaque-face y must be 3.65");
assert.equal(plaqueFaceObj.position.z, 0, "ph-plaque-face z must be 0");

const poleObj = byName.get("ph-flagpole");
const finialObj = byName.get("ph-flag-finial");
const flagObj = byName.get("ph-flag");
assert.ok(poleObj && finialObj && flagObj, "flagpole, finial, and flag must exist");
assert.equal(poleObj.position.x, -12.1, "flagpole x must clear roof overhang at -12.1");
assert.equal(poleObj.position.z, -4.2, "flagpole z must clear roof overhang at -4.2");
assert.equal(finialObj.position.x, -12.1, "finial x must match flagpole at -12.1");
assert.equal(finialObj.position.z, -4.2, "finial z must match flagpole at -4.2");
assert.equal(flagObj.position.x, -10.5, "flag x must align with flagpole at -10.5");
assert.equal(flagObj.position.z, -4.2, "flag z must align with flagpole at -4.2");

const stats0 = instance.getStats();
assert.equal(stats0.withinBudget, true, `Must stay within budget (draws=${stats0.drawCalls}, tris=${stats0.triangles})`);
assert.ok(stats0.drawCalls <= PH.BUDGET.maxDrawCalls, `Expected <= ${PH.BUDGET.maxDrawCalls} draw calls, got ${stats0.drawCalls}`);
assert.ok(stats0.instancedGroups >= 4, "Should batch bays, pilings, bollards, and shrubs via InstancedMesh");
assert.equal(docMock._listeners.get("visibilitychange")?.size, 1, "Must register visibility listener");

// Pause / Reduce Motion Guards
winMock.__videoPause = true;
assert.equal(instance.update(0.016, 1.0), false, "Must skip animation when __videoPause is true");
winMock.__videoPause = false;

winMock.CAReduceMotion = true;
assert.equal(instance.update(0.016, 1.0), false, "Must skip animation when CAReduceMotion is true");
winMock.CAReduceMotion = false;

mockReducedMotion = true;
assert.equal(instance.update(0.016, 1.0), false, "Must skip animation when OS prefers-reduced-motion is active");
mockReducedMotion = false;

docMock.hidden = true;
assert.equal(instance.update(0.016, 1.0), false, "Must skip animation when document.hidden is true");
docMock.hidden = false;

// Active update moves flag gently
assert.equal(instance.update(0.016, 1.25), true, "Must animate when unpaused and visible");
const stats1 = instance.getStats();
assert.equal(stats1.motionUpdates, 1, "motionUpdates should increment once");
assert.equal(stats1.lastWavePhase, 1.25, "wave phase should sync with ocean waveTime");

// Double-dispose symmetry
const expectedGeos = stats1.geometries;
const expectedMats = stats1.materials;
const expectedTex = stats1.textures;
instance.dispose();
instance.dispose(); // idempotent check
assert.equal(sceneMock.children.length, 0, "dispose() must detach group from scene");
assert.equal(docMock._listeners.get("visibilitychange")?.size, 0, "dispose() must remove visibility listener");
assert.equal(disposedResources.geometries, expectedGeos, "dispose() must dispose every tracked geometry once");
assert.equal(disposedResources.materials, expectedMats, "dispose() must dispose every tracked material once");
assert.equal(disposedResources.textures, expectedTex, "dispose() must dispose every tracked texture once");
assert.equal(instance.update(0.016, 2.0), false, "update() after dispose() must return false");
assert.doesNotThrow(() => instance.applyFlagRestPose(), "applyFlagRestPose() after dispose() must safely no-op");
assert.equal(instance.getStats().lastWavePhase, 1.25, "applyFlagRestPose() after dispose() must not mutate state");

// ---------- 6. edu-quiz-integrity-qa Checks ----------
const corpus = [
  PH.PASSAGE,
  ...PH.TIMELINE.map((t) => `${t.year} ${t.title} ${t.detail}`),
  ...PH.FACTS.map((f) => `${f.title} ${f.text}`)
].join(" ").toLowerCase();

const norm = (s) => s.toLowerCase().replace(/[^a-z0-9\s]/g, "").split(/\s+/).filter(Boolean);
const mdSet = new Set(MD.QUESTIONS.map((q) => norm(q.question).join(" ")));

const seenAnswers = new Set();
for (const [i, q] of PH.QUESTIONS.entries()) {
  assert.equal(Object.isFrozen(q), true, `QUESTIONS[${i}] must be frozen`);
  assert.equal(q.choices.length, 4, `QUESTIONS[${i}] must have 4 choices`);
  assert.equal(mdSet.has(norm(q.question).join(" ")), false, `QUESTIONS[${i}] must not duplicate MonumentData`);
  assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4, `QUESTIONS[${i}].answer out of range`);
  seenAnswers.add(q.answer);

  // Length giveaway check: correct answer must not be > 1.45x longest distractor
  const correctLen = q.choices[q.answer].length;
  const distractorLens = q.choices.filter((_, idx) => idx !== q.answer).map((c) => c.length);
  const maxDistractor = Math.max(...distractorLens);
  assert.ok(correctLen <= maxDistractor * 1.45, `QUESTIONS[${i}] correct choice length giveaway (${correctLen} vs ${maxDistractor})`);
}
assert.equal(seenAnswers.size, 4, "Answer indices should be balanced across 0, 1, 2, 3 (no clustering)");
assert.ok(corpus.includes("december 7, 1941"), "Passage/timeline must ground December 7, 1941");
assert.ok(corpus.includes("1962"), "Passage/timeline must ground 1962 memorial dedication");
assert.ok(corpus.includes("wai momi"), "Passage must ground Native Hawaiian name Wai Momi");
assert.ok(corpus.includes("oʻahu"), "Passage must ground island of Oʻahu");
assert.equal(
  PH.QUESTIONS[3].fact,
  "Pearl Harbor is a sheltered deep-water bay on the island of Oʻahu in Hawaiʻi.",
  "ph-q4 fact must match the Oʻahu Island question"
);

// Real handler test: payout, duplicate=0, missed retry noStreak
const quizState = { paid: {}, missed: {}, streak: 0 };
const r1 = PH.evaluateQuizAnswer(quizState, 0, 0);
assert.equal(r1.correct, true);
assert.equal(r1.coins, 20);
assert.equal(r1.streak, 1);

const r1Dup = PH.evaluateQuizAnswer(quizState, 0, 0);
assert.equal(r1Dup.coins, 0, "Already-paid question must pay 0");

const r2Wrong = PH.evaluateQuizAnswer(quizState, 1, 0);
assert.equal(r2Wrong.correct, false);
assert.equal(r2Wrong.coins, 0);
assert.equal(r2Wrong.streak, 0, "Wrong answer must reset streak");
assert.equal(r2Wrong.noStreak, true);

const r2Retry = PH.evaluateQuizAnswer(quizState, 1, 1);
assert.equal(r2Retry.correct, true);
assert.equal(r2Retry.coins, 10, "Missed retry must pay retry amount (10)");
assert.equal(r2Retry.noStreak, true, "Missed retry must not increment streak");
assert.equal(r2Retry.streak, 0);

assert.equal(PH.badgeCapFor(10), 80, "Badge cap must clamp to maxPerSitting * payFirstTry");
assert.equal(PH.badgeCapFor(2), 40, "Badge cap must reflect remaining questions when below maxPerSitting");

console.log(
  `tests/pearl-harbor-island.test.mjs: ALL CHECKS PASSED ` +
  `(anchor=(420,210), libertyClear=${libertyClear.clearWater}m, draws=${stats0.drawCalls}, tris=${stats0.triangles}, Q=${PH.QUESTIONS.length})`
);

// ---------- Wave 5: 4-Pedestal Chronological Quest & Spatial Pier Audio ----------
const qMount = PH.mount({ THREE: MockTHREE, scene: { add() {}, remove() {} } });
assert.equal(qMount.questPedestals.length, 4, "Must expose 4 chronological timeline pedestals");
assert.equal(qMount.getQuestState().progressText, "Timeline 0/4 · Next: 1887");

// Out-of-order tap rejected without losing progress
const wrong = qMount.visitPedestal("ped-1962");
assert.equal(wrong.ok, false, "Out-of-order pedestal must fail");
assert.equal(wrong.wrongOrder, true, "Must flag wrongOrder");
assert.equal(wrong.stepIndex, 0, "Progress must stay at 0");
assert.equal(wrong.mistakes, 1, "Mistake count should increment");

// Muted audio check
mockMuted = true;
assert.equal(qMount.playFoghorn({ x: PH.PIER_AUDIO_ORIGIN.x, z: PH.PIER_AUDIO_ORIGIN.z }).played, false, "Foghorn must respect CASfx.muted()");
assert.equal(qMount.playHarborBell({ x: PH.PIER_AUDIO_ORIGIN.x, z: PH.PIER_AUDIO_ORIGIN.z }).played, false, "Bell must respect CASfx.muted()");

// Unmuted spatial attenuation check
mockMuted = false;
const nearBell = qMount.playHarborBell({ x: PH.PIER_AUDIO_ORIGIN.x, z: PH.PIER_AUDIO_ORIGIN.z });
assert.equal(nearBell.played, true, "Bell should play at pier when unmuted");
assert.equal(nearBell.gain, 1, "Full gain at pier origin");
const farHorn = qMount.playFoghorn({ x: PH.PIER_AUDIO_ORIGIN.x + 200, z: PH.PIER_AUDIO_ORIGIN.z });
assert.equal(farHorn.played, false, "Foghorn beyond maxDist must not play");
assert.equal(farHorn.reason, "out-of-range");

// Complete all 4 pedestals in chronological order -> earn a star
assert.equal(qMount.visitPedestal(0, { x: PH.PIER_AUDIO_ORIGIN.x, z: PH.PIER_AUDIO_ORIGIN.z }).stepIndex, 1);
assert.equal(qMount.visitPedestal("ped-1941a", { x: PH.PIER_AUDIO_ORIGIN.x, z: PH.PIER_AUDIO_ORIGIN.z }).stepIndex, 2);
assert.equal(qMount.visitPedestal("Dec 8, 1941", { x: PH.PIER_AUDIO_ORIGIN.x, z: PH.PIER_AUDIO_ORIGIN.z }).stepIndex, 3);
const done = qMount.visitPedestal("ped-1962", { x: PH.PIER_AUDIO_ORIGIN.x, z: PH.PIER_AUDIO_ORIGIN.z });
assert.equal(done.ok, true);
assert.equal(done.completed, true);
assert.equal(done.starEarned, true);
assert.equal(done.progressText, "★ Star earned! 4/4");

// Reset & dispose cleanup
const reset = qMount.resetQuest();
assert.equal(reset.stepIndex, 0);
assert.equal(reset.starEarned, false);
qMount.dispose();
assert.equal(qMount.getAudioState().closed, true, "Audio engine must close cleanly on dispose()");
assert.equal(qMount.getAudioState().activeNodes, 0, "No active audio nodes should remain after dispose()");
console.log("WAVE 5 QUEST & SPATIAL AUDIO CHECKS PASSED");
