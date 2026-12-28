/* Pure-Node unit tests for ca-core.js (Phase 1A — Standalone SceneManager Lifecycle Core). */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const src = fs.readFileSync(path.join(repoRoot, "ca-core.js"), "utf8");

function makeEventTarget() {
  const map = new Map();
  return {
    addEventListener(type, fn, opts) {
      if (!map.has(type)) map.set(type, []);
      map.get(type).push({ fn, opts });
    },
    removeEventListener(type, fn) {
      const list = map.get(type);
      if (!list) return;
      const idx = list.findIndex((r) => r.fn === fn);
      if (idx !== -1) list.splice(idx, 1);
    },
    dispatch(type, evt) {
      const list = map.get(type) ? [...map.get(type)] : [];
      for (const r of list) r.fn(evt || { type });
    },
    listenerCount(type) {
      return map.has(type) ? map.get(type).length : 0;
    },
    totalListeners() {
      let n = 0;
      for (const list of map.values()) n += list.length;
      return n;
    }
  };
}

function makeEnv(opts = {}) {
  const winEvents = makeEventTarget();
  let nextTimerId = 1;
  const activeTimeouts = new Map();
  const activeIntervals = new Map();
  const activeRafs = new Map();

  const classes = new Set(opts.bodyClasses || []);
  let mmMatches = !!opts.prefersReduced;

  const win = {
    CAReduceMotion: !!opts.caReduceMotion,
    __videoPause: !!opts.videoPause,
    CaptainAdventure: opts.caState ? { state: () => opts.caState } : undefined,
    CASfx: opts.casfx || undefined,
    addEventListener: winEvents.addEventListener.bind(winEvents),
    removeEventListener: winEvents.removeEventListener.bind(winEvents),
    dispatch: winEvents.dispatch.bind(winEvents),
    listenerCount: winEvents.listenerCount.bind(winEvents),
    totalListeners: winEvents.totalListeners.bind(winEvents),
    matchMedia(query) {
      return {
        media: query,
        get matches() {
          return query === "(prefers-reduced-motion: reduce)" ? mmMatches : false;
        },
        addEventListener() {},
        removeEventListener() {}
      };
    },
    setTimeout(fn) {
      const id = nextTimerId++;
      activeTimeouts.set(id, fn);
      return id;
    },
    clearTimeout(id) {
      activeTimeouts.delete(id);
    },
    setInterval(fn) {
      const id = nextTimerId++;
      activeIntervals.set(id, fn);
      return id;
    },
    clearInterval(id) {
      activeIntervals.delete(id);
    },
    requestAnimationFrame(fn) {
      const id = nextTimerId++;
      activeRafs.set(id, fn);
      return id;
    },
    cancelAnimationFrame(id) {
      activeRafs.delete(id);
    }
  };

  const doc = {
    hidden: !!opts.hidden,
    body: {
      classList: {
        contains: (c) => classes.has(c),
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c)
      }
    }
  };

  win.document = doc;
  const mod = { exports: {} };
  const sandbox = {
    window: win,
    document: doc,
    module: mod,
    console,
    Date,
    Object,
    Array,
    Set,
    Map,
    Number,
    Math,
    setTimeout: win.setTimeout,
    clearTimeout: win.clearTimeout,
    setInterval: win.setInterval,
    clearInterval: win.clearInterval,
    requestAnimationFrame: win.requestAnimationFrame,
    cancelAnimationFrame: win.cancelAnimationFrame
  };

  vm.runInNewContext(src, sandbox, { filename: "ca-core.js" });

  return {
    CACore: win.CACore,
    exported: mod.exports,
    win,
    doc,
    setPrefersReduced: (v) => { mmMatches = !!v; },
    activeTimeouts,
    activeIntervals,
    activeRafs
  };
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log("  PASS", name);
}

test("UMD exports both window.CACore and module.exports", () => {
  const { CACore, exported } = makeEnv();
  assert.ok(CACore);
  assert.equal(CACore, exported);
  assert.equal(CACore.MAX_DT, 0.05);
  assert.equal(typeof CACore.SceneManager, "function");
  assert.equal(typeof CACore.createSceneManager, "function");
  assert.equal(typeof CACore.createRegistry, "function");
  assert.equal(typeof CACore.clampDt, "function");
  assert.equal(typeof CACore.reducedMotion, "function");
  assert.equal(typeof CACore.motionPaused, "function");
  assert.equal(typeof CACore.isMuted, "function");
  assert.equal(typeof CACore.disposeObjectGpu, "function");
});

test("clampDt clamps to [0, 0.05] and rejects non-finite values", () => {
  const { CACore } = makeEnv();
  assert.equal(CACore.clampDt(-1), 0);
  assert.equal(CACore.clampDt(0), 0);
  assert.equal(CACore.clampDt(0.016), 0.016);
  assert.equal(CACore.clampDt(0.05), 0.05);
  assert.equal(CACore.clampDt(0.5), 0.05);
  assert.equal(CACore.clampDt(NaN), 0);
  assert.equal(CACore.clampDt(Infinity), 0);
  assert.equal(CACore.clampDt(-Infinity), 0);
  assert.equal(CACore.clampDt("0.02"), 0);
  assert.equal(CACore.clampDt(0.2, 0.1), 0.1);
});

test("SceneManager full lifecycle: register, mount, pause, resume, update(clampedDt), dispose", () => {
  const { CACore } = makeEnv();
  const mgr = CACore.createSceneManager();
  const log = [];
  const dts = [];

  mgr.register("island", {
    mount(ctx) {
      assert.equal(ctx.id, "island");
      assert.equal(ctx.tag, "ph");
      assert.ok(ctx.registry);
      log.push("mount");
    },
    onPause() { log.push("pause"); },
    onResume() { log.push("resume"); },
    update(dt) { dts.push(dt); },
    dispose() { log.push("dispose"); }
  });

  assert.equal(mgr.isMounted("island"), false);
  mgr.mount("island", { tag: "ph" });
  assert.equal(mgr.isMounted("island"), true);
  assert.equal(mgr.getActiveId(), "island");

  assert.equal(mgr.update(0.25), 0.05);
  assert.equal(mgr.update(-0.1), 0);
  assert.equal(mgr.update(0.016), 0.016);

  assert.equal(mgr.pause(), true);
  assert.equal(mgr.isPaused("island"), true);
  assert.equal(mgr.update(0.016), 0);

  assert.equal(mgr.resume(), true);
  assert.equal(mgr.isPaused("island"), false);
  assert.equal(mgr.update(0.03), 0.03);

  assert.equal(mgr.dispose(), true);
  assert.equal(mgr.isMounted("island"), false);
  assert.equal(mgr.isDisposed("island"), true);
  assert.equal(mgr.getActiveId(), null);

  assert.deepEqual(log, ["mount", "pause", "resume", "dispose"]);
  assert.deepEqual(dts, [0.05, 0, 0.016, 0.03]);
});

test("Double dispose() and disposeAll() are safe and idempotent", () => {
  const { CACore } = makeEnv();
  const mgr = CACore.createSceneManager();
  let disposeCount = 0;

  mgr.register("s1", { dispose() { disposeCount++; } });
  mgr.register("s2", { dispose() { disposeCount++; } });
  mgr.mount("s1");
  mgr.mount("s2");

  assert.equal(mgr.dispose("s1"), true);
  assert.equal(mgr.dispose("s1"), false);
  assert.equal(disposeCount, 1);

  assert.equal(mgr.disposeAll(), 1);
  assert.equal(mgr.disposeAll(), 0);
  assert.equal(disposeCount, 2);
});

test("bfcache pagehide/pageshow hooks pause/resume only non-manually-paused scenes and detach on disposeAll", () => {
  const { CACore, win } = makeEnv();
  const mgr = CACore.createSceneManager();
  const eventsA = [];
  const eventsB = [];

  mgr.register("activeScene", {
    onPause() { eventsA.push("pause"); },
    onResume() { eventsA.push("resume"); }
  });
  mgr.register("manualPaused", {
    onPause() { eventsB.push("pause"); },
    onResume() { eventsB.push("resume"); }
  });

  mgr.mount("activeScene");
  mgr.mount("manualPaused");
  assert.equal(mgr.hasBfcacheHooks(), true);
  assert.equal(win.listenerCount("pagehide"), 1);
  assert.equal(win.listenerCount("pageshow"), 1);

  mgr.pause("manualPaused");
  assert.deepEqual(eventsB, ["pause"]);

  win.dispatch("pagehide", { persisted: true });
  assert.deepEqual(eventsA, ["pause"]);
  assert.deepEqual(eventsB, ["pause"]);

  win.dispatch("pageshow", { persisted: true });
  assert.deepEqual(eventsA, ["pause", "resume"]);
  assert.deepEqual(eventsB, ["pause"]);
  assert.equal(mgr.isPaused("activeScene"), false);
  assert.equal(mgr.isPaused("manualPaused"), true);

  mgr.disposeAll();
  assert.equal(mgr.hasBfcacheHooks(), false);
  assert.equal(win.listenerCount("pagehide"), 0);
  assert.equal(win.listenerCount("pageshow"), 0);
});

test("Centralized registry tears down listeners, timeouts, intervals, rAFs, objects, and cleanups symmetrically", () => {
  const { CACore, activeTimeouts, activeIntervals, activeRafs } = makeEnv();
  const mgr = CACore.createSceneManager();
  const target = makeEventTarget();
  const cleanupOrder = [];
  let geoDisposed = 0;

  mgr.register("regScene", {
    mount({ registry }) {
      registry.addEventListener(target, "click", () => {});
      registry.on(target, "keydown", () => {});
      registry.setTimeout(() => {}, 1000);
      registry.setInterval(() => {}, 250);
      registry.requestAnimationFrame(() => {});
      registry.trackObject({
        geometry: { dispose() { geoDisposed++; } }
      });
      registry.track(() => cleanupOrder.push("first"));
      registry.track(() => cleanupOrder.push("second"));

      const st = registry.stats();
      assert.equal(st.listeners, 2);
      assert.equal(st.timeouts, 1);
      assert.equal(st.intervals, 1);
      assert.equal(st.rafs, 1);
      assert.equal(st.objects, 1);
      assert.equal(st.cleanups, 2);
    }
  });

  mgr.mount("regScene");
  assert.equal(target.totalListeners(), 2);
  assert.equal(activeTimeouts.size, 1);
  assert.equal(activeIntervals.size, 1);
  assert.equal(activeRafs.size, 1);

  mgr.dispose("regScene");
  assert.equal(target.totalListeners(), 0);
  assert.equal(activeTimeouts.size, 0);
  assert.equal(activeIntervals.size, 0);
  assert.equal(activeRafs.size, 0);
  assert.equal(geoDisposed, 1);
  assert.deepEqual(cleanupOrder, ["second", "first"]);
});

test("reducedMotion(), motionPaused(), and REDUCED_MOTION_MQ cover all flags", () => {
  const e0 = makeEnv();
  assert.ok(e0.CACore.REDUCED_MOTION_MQ);
  assert.equal(e0.CACore.reducedMotion(), false);
  assert.equal(e0.CACore.motionPaused(), false);

  const e1 = makeEnv({ caReduceMotion: true });
  assert.equal(e1.CACore.reducedMotion(), true);
  assert.equal(e1.CACore.motionPaused(), true);

  const e2 = makeEnv({ caState: { reduceMotion: true } });
  assert.equal(e2.CACore.reducedMotion(), true);
  assert.equal(e2.CACore.motionPaused(), true);

  const e3 = makeEnv({ bodyClasses: ["ca-reduce-motion"] });
  assert.equal(e3.CACore.reducedMotion(), true);
  assert.equal(e3.CACore.motionPaused(), true);

  const e4 = makeEnv({ prefersReduced: true });
  assert.equal(e4.CACore.REDUCED_MOTION_MQ.matches, true);
  assert.equal(e4.CACore.reducedMotion(), true);
  assert.equal(e4.CACore.motionPaused(), true);
  e4.setPrefersReduced(false);
  assert.equal(e4.CACore.reducedMotion(), false);

  const e5 = makeEnv({ videoPause: true });
  assert.equal(e5.CACore.reducedMotion(), false);
  assert.equal(e5.CACore.motionPaused(), true);

  const e6 = makeEnv({ hidden: true });
  assert.equal(e6.CACore.reducedMotion(), false);
  assert.equal(e6.CACore.motionPaused(), true);
});

test("isMuted() checks CASfx.muted() and state().sound === false", () => {
  const e0 = makeEnv();
  assert.equal(e0.CACore.isMuted(), false);

  const e1 = makeEnv({ casfx: { muted: () => true } });
  assert.equal(e1.CACore.isMuted(), true);

  const e2 = makeEnv({ casfx: { muted: () => false }, caState: { sound: false } });
  assert.equal(e2.CACore.isMuted(), false);

  const e3 = makeEnv({ caState: { sound: false } });
  assert.equal(e3.CACore.isMuted(), true);

  const e4 = makeEnv({ caState: { sound: true } });
  assert.equal(e4.CACore.isMuted(), false);
});

test("disposeObjectGpu respects userData.shared, __caDisposed guard, arrays, texture slots, and uniforms", () => {
  const { CACore } = makeEnv();
  const count = { geo: 0, sharedGeo: 0, mat: 0, sharedMat: 0, tex: 0, uTex: 0, sharedTex: 0 };

  const sharedTex = { userData: { shared: true }, isTexture: true, dispose() { count.sharedTex++; } };
  const albedoTex = { isTexture: true, dispose() { count.tex++; } };
  const normalTex = { isTexture: true, dispose() { count.tex++; } };
  const uniformTex = { isTexture: true, dispose() { count.uTex++; } };

  const sharedMat = { userData: { shared: true }, map: sharedTex, dispose() { count.sharedMat++; } };
  const matA = { map: albedoTex, normalMap: normalTex, dispose() { count.mat++; } };
  const matB = { uniforms: { uTex: { value: uniformTex } }, dispose() { count.mat++; } };

  const ownedGeo = { dispose() { count.geo++; } };
  const sharedGeo = { userData: { shared: true }, dispose() { count.sharedGeo++; } };

  const rootObj = {
    children: [
      { isMesh: true, geometry: ownedGeo, material: [matA, matB] },
      { isMesh: true, userData: { shared: true }, geometry: sharedGeo, material: sharedMat },
      { isMesh: true, geometry: sharedGeo, material: matA }
    ]
  };
  rootObj.children.push(rootObj);

  const r1 = CACore.disposeObjectGpu(rootObj);
  assert.equal(r1.geometries, 1);
  assert.equal(r1.materials, 2);
  assert.equal(r1.textures, 3);
  assert.ok(r1.skippedShared >= 1);
  assert.deepEqual(count, {
    geo: 1,
    sharedGeo: 0,
    mat: 2,
    sharedMat: 0,
    tex: 2,
    uTex: 1,
    sharedTex: 0
  });
  assert.equal(ownedGeo.userData.__caDisposed, true);
  assert.equal(matA.userData.__caDisposed, true);
  assert.equal(matB.userData.__caDisposed, true);
  assert.equal(albedoTex.userData.__caDisposed, true);
  assert.equal(normalTex.userData.__caDisposed, true);
  assert.equal(uniformTex.userData.__caDisposed, true);

  const r2 = CACore.disposeObjectGpu(rootObj);
  assert.equal(r2.geometries, 0);
  assert.equal(r2.materials, 0);
  assert.equal(r2.textures, 0);
  assert.ok(r2.skippedDisposed >= 1);
  assert.equal(count.geo, 1);
  assert.equal(count.mat, 2);
  assert.equal(count.tex, 2);
  assert.equal(count.uTex, 1);
});

console.log("tests/ca-core.test.mjs: ALL " + passed + "/" + passed + " TESTS PASSED");
