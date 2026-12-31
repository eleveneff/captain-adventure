#!/usr/bin/env node
/* Captain Adventure — Check 2: Far-Spot Render / Culling Check (JOH-156)
 *
 * Purpose:
 *   Catch cross-module render-wrapper clobbering (like the JOH-92 Pearl Harbor bug
 *   where pack-draws.js silently distance-culled all 5 ambient InstancedMeshes at
 *   150 m from (0, 0, 0) — or locked mesh.visible to false via Object.defineProperty —
 *   after world-ambient-t3.js made them visible).
 *
 * Design:
 *   - Runs the REAL world-ambient-t3.js, REAL PearlHarborIsland, and REAL pack-draws.js
 *     render wrapper against the REAL vendored Three.js r186 (vendor/three/three.module.js).
 *   - Moves player & camera through near, mid, far, and return waypoints — including
 *     Pearl Harbor boat approach (360, 0.5, 180) and Memorial (420, 3.5, 210).
 *   - Asserts expected ambient InstancedMeshes and Pearl Harbor landmark meshes stay
 *     visible === true, unculled, and unlocked after pack() AND wrapped renderer.render().
 *   - Pure Node (zero npm install, zero network, Node 18/20/22 compatible, shallow-clone safe).
 *
 * Usage:
 *   node tests/far-spot-render-check.mjs
 *   node tests/far-spot-render-check.mjs --root /path/to/repo-copy
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT = path.resolve(__dirname, "..");

function parseArgs(argv) {
  let root = DEFAULT_ROOT;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--root" && argv[i + 1]) {
      root = path.resolve(argv[++i]);
    }
  }
  return { root };
}

const AMBIENT_MESH_NAMES = Object.freeze([
  "ca-t3-gulls",
  "ca-t3-butterflies",
  "ca-t3-buoy-lanterns",
  "ca-t3-sea-spray",
  "ca-t3-wayfinding-arc"
]);

const WAYPOINTS = Object.freeze([
  {
    name: "near-home-dock",
    player: { x: 27, y: 0.5, z: 11 },
    cam: { x: 27, y: 8, z: 1 },
    expectArcTarget: "pearl_harbor",
    expectPearlVisible: false
  },
  {
    name: "mid-open-ocean",
    player: { x: 200, y: 0.5, z: 100 },
    cam: { x: 200, y: 8, z: 90 },
    expectArcTarget: "pearl_harbor",
    expectPearlVisible: false
  },
  {
    name: "far-south-ocean",
    player: { x: 0, y: 0.5, z: 240 },
    cam: { x: 0, y: 8, z: 230 },
    expectArcTarget: "pearl_harbor",
    expectPearlVisible: false
  },
  {
    name: "far-pearl-approach",
    player: { x: 360, y: 0.5, z: 180 },
    cam: { x: 360, y: 8, z: 170 },
    expectArcTarget: "pearl_harbor",
    expectPearlVisible: true
  },
  {
    name: "far-pearl-memorial",
    player: { x: 420, y: 3.5, z: 210 },
    cam: { x: 420, y: 10, z: 198 },
    expectArcTarget: null,
    expectPearlVisible: true
  },
  {
    name: "return-near-home",
    player: { x: 27, y: 0.5, z: 11 },
    cam: { x: 27, y: 8, z: 1 },
    expectArcTarget: "pearl_harbor",
    expectPearlVisible: false
  },
  {
    name: "return-far-pearl",
    player: { x: 360, y: 0.5, z: 180 },
    cam: { x: 360, y: 8, z: 170 },
    expectArcTarget: "pearl_harbor",
    expectPearlVisible: true
  }
]);

function isVisibleLockedFalse(mesh) {
  const desc = Object.getOwnPropertyDescriptor(mesh, "visible");
  if (!desc || typeof desc.get !== "function") return false;
  return desc.get.call(mesh) === false;
}

function makeCanvas2DStub() {
  const ctx = {
    fillStyle: "",
    strokeStyle: "",
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    lineWidth: 1,
    fillRect() {},
    strokeRect() {},
    clearRect() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    arc() {},
    fill() {},
    stroke() {},
    fillText() {},
    measureText(s) { return { width: String(s || "").length * 8 }; },
    save() {},
    restore() {}
  };
  return {
    width: 256,
    height: 128,
    style: {},
    getContext() { return ctx; }
  };
}

function createSandbox(THREE) {
  const timers = [];
  let nextTimerId = 1;
  const doc = {
    hidden: false,
    body: {
      classList: { contains: () => false }
    },
    createElement(tag) {
      if (String(tag).toLowerCase() === "canvas") return makeCanvas2DStub();
      return { style: {}, classList: { contains: () => false }, appendChild() {} };
    },
    addEventListener() {},
    removeEventListener() {}
  };
  const win = {
    THREE,
    document: doc,
    location: { search: "", hash: "", pathname: "/" },
    navigator: { userAgent: "node-far-spot-check" },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    addEventListener() {},
    removeEventListener() {},
    devicePixelRatio: 1
  };
  const sandbox = {
    window: win,
    globalThis: win,
    document: doc,
    console,
    Math,
    Object,
    Array,
    Map,
    Set,
    WeakMap,
    Promise,
    Number,
    String,
    Boolean,
    Float32Array,
    Int32Array,
    Uint16Array,
    Uint32Array,
    Date,
    isFinite,
    isNaN,
    setTimeout(fn, delay) {
      const id = nextTimerId++;
      timers.push({ id, fn, delay: Number(delay) || 0, ran: false });
      return id;
    },
    clearTimeout(id) {
      const t = timers.find((x) => x.id === id);
      if (t) t.ran = true;
    }
  };

  function flushTimers() {
    // Run queued pack-draws.js timers in delay order (pack @800ms, repack @2500ms, final @5000ms).
    let safety = 0;
    while (safety < 20) {
      const pending = timers.filter((t) => !t.ran).sort((a, b) => a.delay - b.delay);
      if (!pending.length) break;
      const next = pending[0];
      next.ran = true;
      next.fn();
      safety++;
    }
  }

  return { sandbox, win, doc, flushTimers };
}

async function runNodeCheck(root) {
  const t0 = performance.now();
  const threePath = path.join(root, "vendor/three/three.module.js");
  if (!fs.existsSync(threePath)) {
    throw new Error(`Missing vendored Three.js at ${threePath}`);
  }
  const THREE = await import(pathToFileURL(threePath).href);

  const t3Path = path.join(root, "world-ambient-t3.js");
  const packPath = path.join(root, "pack-draws.js");
  const pearlPath = path.join(root, "pearl-harbor-island.js");
  const t3Src = fs.readFileSync(t3Path, "utf8");
  const packSrc = fs.readFileSync(packPath, "utf8");
  const pearlSrc = fs.existsSync(pearlPath) ? fs.readFileSync(pearlPath, "utf8") : null;

  const { sandbox, win, doc, flushTimers } = createSandbox(THREE);
  const ctx = vm.createContext(sandbox);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, 1194 / 834, 0.25, 1600);
  camera.position.set(27, 8, 1);

  const motorboatObj = new THREE.Group();
  motorboatObj.name = "motorboat";
  motorboatObj.position.set(27, 0.5, 11);
  scene.add(motorboatObj);
  const boatPos = motorboatObj.position;
  const visited = {
    home: true,
    cartographer: true,
    chronicle: true,
    harbor: true,
    liberty: true,
    rushmore: true,
    arch: true
  };

  let rawRenderCalls = 0;
  const renderer = {
    render(sc, cam) {
      rawRenderCalls++;
      void sc;
      void cam;
    }
  };
  const origRender = renderer.render;

  // Provide gfxKit constructors used by pack-draws.js (coarsenMesh / collectHome).
  win.CaptainAdventure = {
    scene,
    camera,
    renderer,
    mode: "motorboat",
    VEH: { motorboat: { obj: motorboatObj } },
    captain: { position: { x: 0, y: 1.5, z: 0 } },
    state: () => ({ v51: { landmarks: visited } }),
    gfxKit: {
      Vector3: THREE.Vector3,
      Sphere: THREE.SphereGeometry,
      Cyl: THREE.CylinderGeometry,
      Torus: THREE.TorusGeometry
    }
  };
  win.CaptainLiberty = {
    ready: Promise.resolve()
  };

  // 1. Load & attach real world-ambient-t3.js
  vm.runInContext(t3Src, ctx, { filename: "world-ambient-t3.js" });
  const T3 = win.CAWorldAmbientT3;
  assert.ok(T3 && typeof T3.create === "function", "world-ambient-t3.js must expose CAWorldAmbientT3.create");
  const t3Handle = T3.create({ THREE, window: win, document: doc, scene, origin: boatPos, visited });
  assert.ok(t3Handle && t3Handle.root, "T3.create must return handle with root Group");

  // 2. Load & mount real PearlHarborIsland at (420, 210) if present
  let pearlHandle = null;
  let pearlMeshes = [];
  if (pearlSrc) {
    vm.runInContext(pearlSrc, ctx, { filename: "pearl-harbor-island.js" });
    const PH = win.PearlHarborIsland;
    assert.ok(PH && typeof PH.mount === "function", "pearl-harbor-island.js must expose PearlHarborIsland.mount");
    pearlHandle = PH.mount({ THREE, window: win, document: doc, scene });
    assert.ok(pearlHandle && pearlHandle.group, "PearlHarborIsland.mount must return group");
    scene.add(pearlHandle.group);
    pearlHandle.group.traverse((o) => {
      if (o && o.isMesh && o.visible) pearlMeshes.push(o);
    });
  }

  // 3. Load & execute real pack-draws.js (must hook CA.renderer.render!)
  vm.runInContext(packSrc, ctx, { filename: "pack-draws.js" });
  // Allow liberty.ready.then(startPack) microtask to enqueue setTimeout callbacks.
  await Promise.resolve();
  await Promise.resolve();
  flushTimers();

  const packStats = win.__packDraws || {};
  if (packStats.error) {
    throw new Error(`pack-draws.js threw during packNow(): ${packStats.error}`);
  }
  assert.notEqual(
    win.CaptainAdventure.renderer.render,
    origRender,
    "pack-draws.js must wrap CaptainAdventure.renderer.render"
  );

  // 4. Verify none of the 5 ambient InstancedMeshes were locked hidden by pack-draws.js
  const ambientByName = new Map();
  t3Handle.root.traverse((o) => {
    if (o && o.isInstancedMesh && o.name) ambientByName.set(o.name, o);
  });
  for (const name of AMBIENT_MESH_NAMES) {
    const mesh = ambientByName.get(name);
    assert.ok(mesh, `Missing ambient InstancedMesh: ${name}`);
    assert.equal(
      isVisibleLockedFalse(mesh),
      false,
      `pack-draws.js locked ${name}.visible to false (fxPart without keepUnpacked/joh96Outline)`
    );
  }

  // 5. Walk through every near/mid/far/return waypoint through the REAL wrapped render()
  const failures = [];
  const waypointSummaries = [];
  for (const wp of WAYPOINTS) {
    boatPos.x = wp.player.x;
    boatPos.y = wp.player.y;
    boatPos.z = wp.player.z;
    camera.position.set(wp.cam.x, wp.cam.y, wp.cam.z);
    scene.updateMatrixWorld(true);

    const stepped = t3Handle.step(0.032);
    assert.equal(stepped, true, `t3.step() must advance at ${wp.name}`);

    const camDist = Math.hypot(wp.cam.x, wp.cam.y, wp.cam.z);
    const stats = t3Handle.getStats();

    // Run 2 consecutive frames through the real pack-draws.js render wrapper:
    // frame 1 immediately after step(), frame 2 without calling step() (static/paused frame).
    win.CaptainAdventure.renderer.render(scene, camera);
    win.CaptainAdventure.renderer.render(scene, camera);

    const hiddenAmbient = [];
    const expectedAmbient = wp.expectArcTarget === null
      ? AMBIENT_MESH_NAMES.filter((n) => n !== "ca-t3-wayfinding-arc")
      : AMBIENT_MESH_NAMES;
    for (const name of expectedAmbient) {
      const mesh = ambientByName.get(name);
      if (isVisibleLockedFalse(mesh)) {
        failures.push(`[${wp.name}] ${name}.visible is locked false by pack-draws.js`);
        hiddenAmbient.push(`${name}(locked)`);
      } else if (mesh.visible !== true) {
        failures.push(
          `[${wp.name}] ${name}.visible === false after pack-draws.js render() ` +
          `(camDist=${camDist.toFixed(1)}m, fxPart=${!!(mesh.userData && mesh.userData.fxPart)}, ` +
          `keepUnpacked=${!!(mesh.userData && mesh.userData.keepUnpacked)}, ` +
          `v82bit=${mesh.userData && mesh.userData.v82bit})`
        );
        hiddenAmbient.push(name);
      }
    }

    if (wp.expectArcTarget) {
      if (stats.lastTargetId !== wp.expectArcTarget) {
        failures.push(`[${wp.name}] expected wayfinding target=${wp.expectArcTarget}, got ${stats.lastTargetId}`);
      }
      const arc = ambientByName.get("ca-t3-wayfinding-arc");
      if (arc && arc.visible === true) {
        const m4 = new THREE.Matrix4();
        for (let i = 0; i < arc.count; i++) {
          arc.getMatrixAt(i, m4);
          const e = m4.elements;
          const bx = e[12], by = e[13], bz = e[14];
          if (!isFinite(bx) || !isFinite(by) || !isFinite(bz)) {
            failures.push(`[${wp.name}] wayfinding bead ${i} has non-finite position (${bx},${by},${bz})`);
          } else if (by <= 0.5) {
            failures.push(`[${wp.name}] wayfinding bead ${i} below water surface (y=${by.toFixed(2)})`);
          }
        }
      }
    }

    let pearlHidden = 0;
    let pearlPacked = 0;
    if (wp.expectPearlVisible && pearlMeshes.length > 0) {
      let hasVisiblePearlChunk = false;
      scene.traverse((o) => {
        if (o && o.name === "pack-static" && o.visible && o.userData && o.userData.packCenter) {
          const pc = o.userData.packCenter;
          if (Math.hypot(pc.x - 420, pc.z - 210) < 120) hasVisiblePearlChunk = true;
        }
      });
      for (const pm of pearlMeshes) {
        if (pm.userData && pm.userData.v83packed === 1) {
          pearlPacked++;
          if (!hasVisiblePearlChunk) pearlHidden++;
        } else if (!pm.visible) {
          pearlHidden++;
        }
      }
      if (pearlHidden > 0) {
        failures.push(
          `[${wp.name}] ${pearlHidden}/${pearlMeshes.length} PearlHarborIsland mesh(es) hidden/unbacked after pack-draws.js render() at (${wp.cam.x},${wp.cam.y},${wp.cam.z}) (packed=${pearlPacked}, hasVisiblePearlChunk=${hasVisiblePearlChunk})`
        );
      }
    }

    waypointSummaries.push({
      name: wp.name,
      camDistM: Number(camDist.toFixed(1)),
      ambientVisible: expectedAmbient.length - hiddenAmbient.length,
      ambientTotal: expectedAmbient.length,
      pearlHidden,
      pearlPacked,
      pearlTotal: pearlMeshes.length
    });
  }

  // Cleanup
  t3Handle.dispose();
  if (pearlHandle && typeof pearlHandle.dispose === "function") {
    pearlHandle.dispose();
  }

  const elapsedMs = Math.round(performance.now() - t0);
  console.log(`=== Far-Spot Render / Culling Check (Check 2, JOH-156) ===`);
  console.log(`  THREE r${THREE.REVISION} | pack-draws wrapper hooked: yes | render() calls: ${rawRenderCalls} | settled: ${!!packStats.settled} | merged: ${packStats.merged || 0} | runtime: ${elapsedMs} ms`);
  console.log(`  Ambient meshes checked (${AMBIENT_MESH_NAMES.length}): ${AMBIENT_MESH_NAMES.join(", ")}`);
  console.log(`  PearlHarborIsland meshes checked: ${pearlMeshes.length}`);
  for (const s of waypointSummaries) {
    const phInfo = s.pearlTotal > 0 ? ` | pearlHidden=${s.pearlHidden}/${s.pearlTotal} (packed=${s.pearlPacked})` : "";
    console.log(`    - ${s.name.padEnd(20)} camDist=${String(s.camDistM).padStart(5)}m | ambient=${s.ambientVisible}/${s.ambientTotal}${phInfo}`);
  }

  if (failures.length > 0) {
    console.error(`FAIL (${failures.length} issue(s)):`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exitCode = 1;
    return false;
  }
  console.log(`PASS far-spot-render-check: ${WAYPOINTS.length}/${WAYPOINTS.length} waypoints passed in ${elapsedMs} ms`);
  return true;
}

async function main() {
  const { root } = parseArgs(process.argv.slice(2));
  await runNodeCheck(root);
}

main().catch((err) => {
  console.error("FAIL far-spot-render-check:", err && err.stack ? err.stack : err);
  process.exit(1);
});
