/**
 * Phase 3 WebGL2 QA Gate (JOH-40 — base 4607c36)
 *
 * Host-run browser gate covering both pinned iPad viewports:
 *   - 2732x2048 @ deviceScaleFactor 1.5
 *   - 1194x834  @ deviceScaleFactor 0.75
 *
 * Checks per room:
 *   1. Forces each door visible & places captain at door via shared runRoomEnterFlow; asserts enter() === true && inside() === true
 *   2. Real THREE.Box3 collider-overhang check against actual room prop colliders:
 *        - Washington: interior.userData.propColliders (7 AABBs) vs real world Box3 of prop meshes
 *        - Arch: CA.obstacles (4 archBench stops) vs real per-instance THREE.Box3 of InstancedMesh arch-bench
 *        - Liberty / Rushmore / Bell: explicitly verified 0 per-prop colliders in source (bounded by InteriorRoom.hold)
 *   3. Real THREE.Raycaster + WebGL gl.readPixels recess check on dark #2c2219 recess/alcove meshes (Washington mon-chamfer-recess)
 *      plus actual visibility check on any alcove water meshes (excluding Missouri Canoe arch-water & deck sea discs)
 *   4. Exit -> wait fade settle (650 ms) -> re-enter via runRoomEnterFlow -> wait re-entry fade settle + 2 frames ->
 *      assert real fade overlays (#arch-fade, #v8-fade) clear and tracked opaque meshes (> 0) restored to opacity === 1 && transparent === false
 *      (tracking by uuid for persistent rooms and stable name#index key for Arch's disposed/rebuilt lobby)
 *   5. Rushmore mid-fade RushmoreInterior.exit() -> re-enter() (asserting enter()===true && inside()===true) -> GLB tris & opacity/transparent check
 *   6. Locked entry camera position & look direction, renderer.getPixelRatio() === pinned DPR, renderer.info.render.calls > 0
 *      (<= 400 draws / <= 300k tris), HTTP >= 400 & requestfailed listeners (filtering /favicon.ico)
 *   7. Shared collection-path fault injection (--selftest / --fault-inject) exercising the exact same collectors & evaluators
 *
 * Diagnostic failure format:
 *   [FAIL] room=<label> viewport=<WxH@dpr> pose=<pos->dir> mesh=<name> detail=<reason>
 *
 * Usage:
 *   node tests/qa-gate-phase3.mjs
 *   node tests/qa-gate-phase3.mjs --selftest
 *   node tests/qa-gate-phase3.mjs --fault-inject
 *   node tests/qa-gate-phase3.mjs --room RushmoreInterior
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

const args = process.argv.slice(2);
const SELF_TEST = args.includes("--selftest") || args.includes("--fault-inject");
const roomIdx = args.indexOf("--room");
const ONLY_ROOM = roomIdx !== -1 ? args[roomIdx + 1] : null;

const BUDGET = { draws: 400, tris: 300000 };
const OVERHANG_TOL = 0.05;
const ALCOVE_OVERHANG_TOL = 0.15;
const CIRCLE_OVERHANG_TOL = 0.20;
const RECESS_MAT_MAX_LUM = 0.08;
const RECESS_PIXEL_MAX_LUM = 0.35;
const CAM_POS_TOL = 1.5;
const CAM_DIR_MIN_DOT = 0.85;
const RUSH_TRIS_TARGET = 17985;
const RUSH_TRIS_TOL = 0.15;
const EXIT_FADE_WAIT_MS = 650; // clears Arch's 500 ms exit fade and v8-fade
// DPR: index.html auto-graphics steps renderer DPR down by 0.25 to a floor of 0.75 under slow frames;
// v82.js caps it at min(1.25, baseRatio). So renderer DPR legitimately lives in [0.75, min(vpDpr, 1.25)].
const GAME_DPR_FLOOR = 0.75;
const GAME_DPR_CAP = 1.25;
const GEO_LEAK_MAX_DELTA = 2;
const GEO_SETTLE_TIMEOUT_MS = 8000;
// Rushmore: follow-cam offset Bf lerps toward the room offset (index.html), so the camera leaves the
// locked pose briefly ~0.5-1.8 s after entry and returns. Poll until it is back and steady.
const RUSH_SETTLE_MIN_MS = 2000;
const RUSH_SETTLE_MAX_MS = 4000;
const CAM_STEADY_EPS = 0.03;
const RECESS_FRONT_MIN_DOT = 0.25;

const VIEWPORTS = [
  { width: 2732, height: 2048, deviceScaleFactor: 1.5, tag: "2732x2048@1.5" },
  { width: 1194, height: 834, deviceScaleFactor: 0.75, tag: "1194x834@0.75" },
];

const ROOMS = [
  {
    mod: "Monuments",
    label: "Washington",
    rootName: "mon-interior",
    rebuildsOnEnter: false,
    reEnterFadeWaitMs: 260,
    expectColliders: true,
    allowZeroRecess: false,
    expectedCam: { pos: [9200, 7.4, 9219], look: [9200, 1.6, 9209] },
  },
  {
    mod: "LibertyInterior",
    label: "Liberty",
    rootName: "lib-interior",
    rebuildsOnEnter: false,
    reEnterFadeWaitMs: 260,
    expectColliders: true,
    allowZeroRecess: true,
    recessJustification: "no #2c2219 recess or alcove water meshes defined in liberty-interior.js",
    expectedCam: { pos: [14000, 1.85, 14016.4], look: [14000, 1.35, 14008.2] },
  },
  {
    mod: "ArchInterior",
    label: "Arch",
    rootName: "arch-interior",
    rebuildsOnEnter: true,
    reEnterFadeWaitMs: 1200,
    expectColliders: true,
    allowZeroRecess: true,
    recessJustification: "no #2c2219 recess or alcove water meshes in Arch lobby (arch-water is Missouri Canoe river)",
    expectedCam: { pos: [16000.9, 1.95, 16005.55], look: [15999.65, 1.6, 16000.85] },
  },
  {
    mod: "RushmoreInterior",
    label: "Rushmore studio",
    rootName: "rush-room",
    rebuildsOnEnter: false,
    reEnterFadeWaitMs: 260,
    expectColliders: true,
    allowZeroRecess: true,
    recessJustification: "open-studio maquette table (no recessed dark wall alcove in landmarks-v2.js)",
    expectedCam: { pos: [18498.95, 2.55, 18514.7], look: [18500.25, 2.35, 18500.2] },
  },
  {
    mod: "BellInterior",
    label: "Bell",
    rootName: "bell-room",
    rebuildsOnEnter: false,
    reEnterFadeWaitMs: 260,
    expectColliders: true,
    allowZeroRecess: true,
    recessJustification: "open Independence Hall chamber (no recessed dark wall alcove in landmarks-v2.js)",
    expectedCam: { pos: [22998.85, 2.55, 23014.5], look: [23000.05, 2.25, 23001.8] },
  },
];

const BATCH_BASELINES = [
  { prefix: "v50-rock", maxCount: 4, note: "29 -> 4 (JOH-14 R3)" },
  { prefix: "v50-grass", maxCount: 4, note: "35 -> 4 (JOH-14 R3)" },
  { prefix: "v50-frost", maxCount: 4, note: "9 -> 4 clusters (JOH-14 R3)" },
  { prefix: "v51-palm", maxCount: 4, note: "30 -> 4 (JOH-14 R3)" },
  { prefix: "deep-buoys", maxSegs: 8, maxTris: 112, note: "radial segs 12 -> 8, tris 168 -> 112 (JOH-14 R3)" },
];

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
};

const failures = [];
function fail(room, viewport, pose, mesh, detail) {
  const line = `[FAIL] room=${room} viewport=${viewport} pose=${pose} mesh=${mesh} detail=${detail}`;
  failures.push(line);
  console.error(line);
}
function pass(room, viewport, detail) {
  console.log(`[PASS] room=${room} viewport=${viewport} ${detail}`);
}

/* ============================================================================
 * Shared pure evaluators invoked identically by BOTH live browser path & --selftest
 * ========================================================================== */

export function evaluateRoomEntry(entryResult) {
  const bad = [];
  if (!entryResult || entryResult.missing) {
    bad.push({ mesh: "module", detail: "room module or enter()/door() missing" });
    return bad;
  }
  if (entryResult.entered !== true) {
    bad.push({ mesh: entryResult.doorName || "door", detail: `enter() returned ${String(entryResult.entered)} (expected true)` });
  }
  if (entryResult.inside !== true) {
    bad.push({ mesh: entryResult.doorName || "door", detail: `inside() returned ${String(entryResult.inside)} after enter()` });
  }
  return bad;
}

export function evaluateColliderOverhang(pairs, opts = {}) {
  const defaultTol = opts.tol != null ? opts.tol : OVERHANG_TOL;
  const expectColliders = opts.expectColliders !== false;
  const bad = [];
  if (!Array.isArray(pairs) || pairs.length === 0) {
    if (expectColliders) {
      bad.push({ mesh: "colliders", detail: "0 real Box3 collider/prop pairs collected (must be > 0)" });
    }
    return bad;
  }
  for (const p of pairs) {
    const tol = p.tol != null ? p.tol : defaultTol;
    if (p.unmatched) {
      bad.push({ mesh: p.name, detail: "prop collider has no matching visible geometry Box3" });
      continue;
    }
    let overhang = 0;
    if (p.kind === "circle") {
      const circum = p.plinthCircumRadius != null
        ? p.plinthCircumRadius
        : Math.hypot((p.plinthMaxX - p.plinthMinX) * 0.5, (p.plinthMaxZ - p.plinthMinZ) * 0.5);
      overhang = Math.max(0, (p.colRadius || 0) - circum);
    } else {
      overhang = Math.max(
        p.plinthMinX - p.colMinX,
        p.colMaxX - p.plinthMaxX,
        p.plinthMinZ - p.colMinZ,
        p.colMaxZ - p.plinthMaxZ,
        0
      );
    }
    if (overhang > tol) {
      bad.push({ mesh: p.name, detail: `collider overhang ${overhang.toFixed(3)}m > ${tol}m (${p.kind || "aabb"})` });
    }
  }
  return bad;
}

export function evaluateRecessRays(samples, opts = {}) {
  const maxMatLum = opts.maxLum != null ? opts.maxLum : RECESS_MAT_MAX_LUM;
  const maxPixelLum = opts.maxPixelLum != null ? opts.maxPixelLum : RECESS_PIXEL_MAX_LUM;
  const allowZero = !!opts.allowZero;
  const bad = [];
  if (!Array.isArray(samples) || samples.length === 0) {
    if (!allowZero) bad.push({ mesh: "recess", detail: "0 THREE.Raycaster recess/alcove samples collected" });
    return bad;
  }
  for (const s of samples) {
    if (s.kind === "water") {
      if (!s.visible || !(s.opacity > 0)) {
        bad.push({ mesh: s.name, detail: `alcove water not visible (visible=${s.visible}, opacity=${s.opacity})` });
      }
      continue;
    }
    const matLum = 0.2126 * s.r + 0.7152 * s.g + 0.0722 * s.b;
    if (matLum > maxMatLum) {
      bad.push({ mesh: s.name, detail: `recess material luminance ${matLum.toFixed(3)} > ${maxMatLum}` });
    }
    if (s.occludedByBrightPlane) {
      bad.push({
        mesh: s.name,
        detail: `recess occluded by bright plane (${s.occluderName || "unknown"}, lum=${(s.occluderLum ?? -1).toFixed(3)})`,
      });
    } else if (s.blockedByForeground) {
      bad.push({
        mesh: s.name,
        detail: `visible recess blocked by foreground mesh (${s.occluderName || "unknown"}, lum=${(s.occluderLum ?? -1).toFixed(3)})`,
      });
    }
    if (s.pixelLum != null && Number.isFinite(s.pixelLum) && s.pixelLum > maxPixelLum) {
      bad.push({
        mesh: s.name,
        detail: `recess rendered pixel luminance ${s.pixelLum.toFixed(3)} > ${maxPixelLum} (washed out / occluded)`,
      });
    }
  }
  return bad;
}

export function evaluateOpaqueRestore(afterMeshes, stuckFadeFlags = [], opts = {}) {
  const minTracked = opts.minTracked != null ? opts.minTracked : 1;
  const bad = [];
  if (!Array.isArray(afterMeshes) || afterMeshes.length < minTracked) {
    bad.push({
      mesh: "opaque-restore",
      detail: `tracked opaque meshes after re-enter = ${Array.isArray(afterMeshes) ? afterMeshes.length : 0} (must be >= ${minTracked})`,
    });
  } else {
    for (const m of afterMeshes) {
      if (m.originallyOpaque && (m.opacity !== 1 || m.transparent !== false)) {
        bad.push({
          mesh: m.label || m.stableKey || m.uuid || "(unnamed)",
          detail: `opacity=${m.opacity} transparent=${m.transparent} after exit->fade->re-enter`,
        });
      }
    }
  }
  for (const f of stuckFadeFlags) {
    bad.push({ mesh: f, detail: "stuck fade overlay active after fade settle window" });
  }
  return bad;
}

export function evaluateRushmoreReveal(rush) {
  const bad = [];
  if (!rush || rush.reEntered !== true || rush.reInside !== true) {
    bad.push({
      mesh: "RushmoreInterior",
      detail: `mid-fade re-enter failed (entered=${rush ? rush.reEntered : "null"}, inside=${rush ? rush.reInside : "null"})`,
    });
  }
  if (!rush || rush.loaded !== true) {
    bad.push({ mesh: "rush-maquette", detail: `GLB not loaded (err=${rush ? rush.err : "null"})` });
  }
  const minT = Math.floor(RUSH_TRIS_TARGET * (1 - RUSH_TRIS_TOL));
  const maxT = Math.ceil(RUSH_TRIS_TARGET * (1 + RUSH_TRIS_TOL));
  const tris = rush ? rush.tris || 0 : 0;
  if (tris < minT || tris > maxT) {
    bad.push({ mesh: "rush-maquette", detail: `tris=${tris} outside ${minT}..${maxT} (~${RUSH_TRIS_TARGET})` });
  }
  if (!rush || !rush.maqVisible) {
    bad.push({ mesh: "rush-maquette", detail: "rush-maquette not visible after mid-fade exit()->re-enter()" });
  }
  if (rush && Array.isArray(rush.stuck) && rush.stuck.length > 0) {
    for (const s of rush.stuck) {
      bad.push({ mesh: s.name || "rush-maquette-child", detail: `stuck reveal state opacity=${s.opacity} transparent=${s.transparent}` });
    }
  }
  return bad;
}

export function evaluateRenderBudgetAndDpr(info, expectedDpr, expectedCam = null) {
  const bad = [];
  // window.devicePixelRatio must be the pinned viewport DPR (catches a viewport/DSF mismatch)
  if (!info || !Number.isFinite(info.windowDpr) || Math.abs(info.windowDpr - expectedDpr) > 0.01) {
    bad.push({ mesh: "window.devicePixelRatio", detail: `devicePixelRatio=${info && info.windowDpr != null ? info.windowDpr : "missing"} expected=${expectedDpr}` });
  }
  // renderer DPR must be > 0 and within the game's own range [0.75 floor, min(vp DPR, 1.25 cap)]
  const dprMax = Math.min(expectedDpr, GAME_DPR_CAP);
  const dprMin = Math.min(GAME_DPR_FLOOR, dprMax);
  if (!info || !Number.isFinite(info.dpr) || !(info.dpr > 0) || info.dpr < dprMin - 0.01 || info.dpr > dprMax + 0.01) {
    bad.push({ mesh: "renderer", detail: `pixelRatio=${info ? info.dpr : "missing"} outside game range [${dprMin}, ${dprMax}] (viewport DPR ${expectedDpr})` });
  }
  if (!info || !(info.draws > 0)) {
    bad.push({ mesh: "renderer.info", detail: `draws=${info ? info.draws : 0} (must be > 0 inside entered room)` });
  }
  if (info && info.draws > BUDGET.draws) {
    bad.push({ mesh: "renderer.info", detail: `draws=${info.draws} > budget ${BUDGET.draws}` });
  }
  if (info && info.tris > BUDGET.tris) {
    bad.push({ mesh: "renderer.info", detail: `tris=${info.tris} > budget ${BUDGET.tris}` });
  }
  if (!info || !info.poseFinite) {
    bad.push({ mesh: "camera", detail: "camera pose contains non-finite values" });
  } else if (expectedCam && info.camPos && info.camDir) {
    const [ex, ey, ez] = expectedCam.pos;
    const [lx, ly, lz] = expectedCam.look;
    const posDist = Math.hypot(info.camPos.x - ex, info.camPos.y - ey, info.camPos.z - ez);
    if (posDist > CAM_POS_TOL) {
      bad.push({
        mesh: "camera",
        detail: `camera pos (${info.camPos.x.toFixed(2)},${info.camPos.y.toFixed(2)},${info.camPos.z.toFixed(2)}) drifted ${posDist.toFixed(2)}m from locked (${ex},${ey},${ez})`,
      });
    }
    const dx = lx - ex, dy = ly - ey, dz = lz - ez;
    const len = Math.hypot(dx, dy, dz) || 1;
    const dot = (info.camDir.x * dx + info.camDir.y * dy + info.camDir.z * dz) / len;
    if (dot < CAM_DIR_MIN_DOT) {
      bad.push({
        mesh: "camera",
        detail: `camera look dir dot=${dot.toFixed(3)} < ${CAM_DIR_MIN_DOT} vs locked target (${lx},${ly},${lz})`,
      });
    }
  }
  return bad;
}

// Leak = growth of renderer.info.memory.geometries between the 1st exit (after settle) and the
// 2nd exit (after settle), i.e. across a repeated enter/exit cycle AFTER the one-time room cache fill.
export function evaluateGeometryLeak(gExit1, gExit2, opts = {}) {
  const maxDelta = opts.maxDelta != null ? opts.maxDelta : GEO_LEAK_MAX_DELTA;
  const bad = [];
  if (!Number.isFinite(gExit1) || !Number.isFinite(gExit2)) {
    bad.push({ mesh: "renderer.info.memory.geometries", detail: `geometry counts missing (exit1=${gExit1}, exit2=${gExit2})` });
    return bad;
  }
  const delta = gExit2 - gExit1;
  if (delta > maxDelta) {
    bad.push({ mesh: "renderer.info.memory.geometries", detail: `leak delta=+${delta} > ${maxDelta} (exit1=${gExit1}, exit2=${gExit2}, repeated cycle after first entry/exit)` });
  }
  return bad;
}

/* ============================================================================
 * Shared collector functions executed BOTH inside page.evaluate() AND --selftest
 * (Serialized via .toString() into page.evaluate so live & selftest share one path)
 * ========================================================================== */

export function runRoomEnterFlow(mod, captain, doorObj) {
  if (!mod || typeof mod.enter !== "function" || typeof mod.inside !== "function") {
    return { missing: true, entered: false, inside: false, doorName: "module" };
  }
  const d = doorObj || (typeof mod.door === "function" ? mod.door() : null);
  if (d && d.mesh) d.mesh.visible = true;
  if (d && captain && captain.position && d.x != null) {
    captain.position.set(d.x, (d.y || 0) + 0.2, (d.z || 0) + 2.2);
  }
  const entered = mod.enter();
  const inside = mod.inside();
  return { missing: false, entered, inside, doorName: (d && d.mesh && d.mesh.name) || "door" };
}

export function collectColliderOverhangPairs(THREE, roomRoot, obstacles, opts = {}) {
  const defaultTol = opts.defaultTol != null ? opts.defaultTol : 0.05;
  const alcoveTol = opts.alcoveTol != null ? opts.alcoveTol : 0.15;
  const circleTol = opts.circleTol != null ? opts.circleTol : 0.20;
  const pairs = [];
  if (!THREE || !roomRoot) return pairs;

  const isVis = (o) => { let q = o; while (q) { if (!q.visible) return false; q = q.parent; } return true; };
  roomRoot.updateMatrixWorld(true);

  // 1) Room-defined AABB propColliders (e.g. Washington mon-interior.userData.propColliders)
  const propCols = roomRoot.userData && Array.isArray(roomRoot.userData.propColliders)
    ? roomRoot.userData.propColliders
    : [];
  if (propCols.length > 0) {
    const propMeshes = [];
    roomRoot.traverse((o) => {
      if (!o.isMesh || !o.geometry || !isVis(o)) return;
      const nm = (o.name || "").toLowerCase();
      if (/chamfer|bell|map|plinth|case|table|bench|rail|pedestal/.test(nm)) {
        o.updateWorldMatrix(true, false);
        propMeshes.push(o);
      }
    });

    const tmpV = new THREE.Vector3();
    for (const col of propCols) {
      if (!col || !Array.isArray(col.min) || !Array.isArray(col.max)) continue;
      const colMin = new THREE.Vector3(col.min[0], col.min[1], col.min[2]).applyMatrix4(roomRoot.matrixWorld);
      const colMax = new THREE.Vector3(col.max[0], col.max[1], col.max[2]).applyMatrix4(roomRoot.matrixWorld);
      const colBox = new THREE.Box3(
        new THREE.Vector3(Math.min(colMin.x, colMax.x), Math.min(colMin.y, colMax.y), Math.min(colMin.z, colMax.z)),
        new THREE.Vector3(Math.max(colMin.x, colMax.x), Math.max(colMin.y, colMax.y), Math.max(colMin.z, colMax.z))
      );

      let plinthBox = new THREE.Box3();
      const instM = new THREE.Matrix4();
      const instWorld = new THREE.Matrix4();
      // Expand plinthBox by a mesh's world-space vertices; InstancedMesh instances use
      // getMatrixAt(i) x matrixWorld (raw local vertices ignore instance transforms).
      // Optional clip keeps only vertices inside the padded collider search box.
      const expandMeshVertices = (m, clip) => {
        const pos = m.geometry && m.geometry.getAttribute && m.geometry.getAttribute("position");
        if (!pos) return;
        m.updateWorldMatrix(true, false);
        const inst = !!m.isInstancedMesh;
        const n = inst ? (m.count || 0) : 1;
        for (let k = 0; k < n; k++) {
          let mat = m.matrixWorld;
          if (inst) {
            m.getMatrixAt(k, instM);
            instWorld.multiplyMatrices(m.matrixWorld, instM);
            mat = instWorld;
          }
          for (let i = 0; i < pos.count; i++) {
            tmpV.fromBufferAttribute(pos, i).applyMatrix4(mat);
            if (clip && !(tmpV.x >= clip[0] && tmpV.x <= clip[1] && tmpV.y >= clip[2] && tmpV.y <= clip[3] && tmpV.z >= clip[4] && tmpV.z <= clip[5])) continue;
            plinthBox.expandByPoint(tmpV);
          }
        }
      };
      // Direct named match: honor col.matchName (Liberty / Rushmore / Bell prop groups),
      // keeping the liberty-bell -> mon-bell fallback (Washington).
      const matchName = col.matchName || (col.id === "liberty-bell" ? "mon-bell" : null);
      if (matchName && roomRoot.getObjectByName) {
        const namedObj = roomRoot.getObjectByName(matchName);
        if (namedObj && isVis(namedObj)) {
          namedObj.traverse((o) => {
            if (!o.isMesh || !o.geometry || !isVis(o)) return;
            expandMeshVertices(o, null);
          });
        }
      }
      if (plinthBox.isEmpty()) {
        const pad = 0.35;
        const clip = [colBox.min.x - pad, colBox.max.x + pad, colBox.min.y - pad, colBox.max.y + pad, colBox.min.z - pad, colBox.max.z + pad];
        for (const m of propMeshes) {
          expandMeshVertices(m, clip);
        }
      }

      const tol = /alcove/i.test(col.id || "") ? alcoveTol : defaultTol;
      if (plinthBox.isEmpty()) {
        pairs.push({ name: col.id || "prop-collider", kind: "aabb", tol, unmatched: true });
      } else {
        pairs.push({
          name: col.id || "prop-collider",
          kind: "aabb",
          tol,
          colMinX: colBox.min.x, colMaxX: colBox.max.x, colMinZ: colBox.min.z, colMaxZ: colBox.max.z,
          plinthMinX: plinthBox.min.x, plinthMaxX: plinthBox.max.x, plinthMinZ: plinthBox.min.z, plinthMaxZ: plinthBox.max.z,
        });
      }
    }
  }

  // 2) Circular CA.obstacles stops paired against per-instance THREE.Box3 of InstancedMesh props (e.g. Arch arch-bench)
  const roomOrigin = new THREE.Vector3();
  roomRoot.getWorldPosition(roomOrigin);
  const roomObstacles = (obstacles || []).filter((ob) => {
    if (!ob || !Number.isFinite(ob.x) || !Number.isFinite(ob.z) || !Number.isFinite(ob.r)) return false;
    return Math.hypot(ob.x - roomOrigin.x, ob.z - roomOrigin.z) < 40;
  });

  if (roomObstacles.length > 0) {
    const instBoxes = [];
    const tmpM = new THREE.Matrix4();
    const worldM = new THREE.Matrix4();
    roomRoot.traverse((o) => {
      if (!o.isInstancedMesh || !o.geometry || !isVis(o)) return;
      const nm = (o.name || "").toLowerCase();
      if (!/bench|plinth|case|table|rail|pedestal/.test(nm)) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const baseBB = o.geometry.boundingBox;
      if (!baseBB) return;
      o.updateWorldMatrix(true, false);
      const count = o.count || 0;
      for (let i = 0; i < count; i++) {
        o.getMatrixAt(i, tmpM);
        worldM.multiplyMatrices(o.matrixWorld, tmpM);
        const bb = baseBB.clone().applyMatrix4(worldM);
        instBoxes.push({
          name: `${o.name || "inst"}[${i}]`,
          box: bb,
          cx: (bb.min.x + bb.max.x) * 0.5,
          cz: (bb.min.z + bb.max.z) * 0.5,
        });
      }
    });

    for (let oi = 0; oi < roomObstacles.length; oi++) {
      const ob = roomObstacles[oi];
      let best = null;
      let bestD = Infinity;
      for (const ib of instBoxes) {
        const d = Math.hypot(ib.cx - ob.x, ib.cz - ob.z);
        if (d < bestD && d <= 1.25) {
          bestD = d;
          best = ib;
        }
      }
      if (!best) {
        pairs.push({ name: `obstacle[${oi}]`, kind: "circle", tol: circleTol, unmatched: true });
      } else {
        const halfW = (best.box.max.x - best.box.min.x) * 0.5;
        const halfD = (best.box.max.z - best.box.min.z) * 0.5;
        pairs.push({
          name: best.name,
          kind: "circle",
          tol: circleTol,
          colRadius: ob.r,
          plinthHalfW: halfW,
          plinthHalfD: halfD,
          plinthCircumRadius: Math.hypot(halfW, halfD),
          colMinX: ob.x - ob.r, colMaxX: ob.x + ob.r, colMinZ: ob.z - ob.r, colMaxZ: ob.z + ob.r,
          plinthMinX: best.box.min.x, plinthMaxX: best.box.max.x, plinthMinZ: best.box.min.z, plinthMaxZ: best.box.max.z,
        });
      }
    }
  }

  return pairs;
}

export function collectRecessRaySamples(THREE, renderer, scene, camera, roomRoot) {
  const samples = [];
  if (!THREE || !camera || !roomRoot) return samples;
  const isVis = (o) => { let q = o; while (q) { if (!q.visible) return false; q = q.parent; } return true; };

  camera.updateMatrixWorld(true);
  if (camera.updateProjectionMatrix) camera.updateProjectionMatrix();
  roomRoot.updateMatrixWorld(true);

  const recessMeshes = [];
  roomRoot.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m) return;
    const nm = (o.name || "").toLowerCase();
    // Alcove water check (exclude Missouri Canoe river arch-water and exterior deck sea discs)
    const isAlcoveWater = (/alcove.*water|water.*alcove|\bpool\b/.test(nm)) && nm !== "arch-water" && nm !== "mon-deck-sea" && nm !== "lib-sea";
    if (isAlcoveWater) {
      samples.push({
        kind: "water",
        name: o.name || "alcove-water",
        visible: Boolean(o.visible && isVis(o)),
        opacity: m.opacity != null ? m.opacity : 1,
      });
      return;
    }
    if (!isVis(o)) return;
    const hex = m.color && m.color.getHex ? m.color.getHex() : -1;
    if (hex === 0x2c2219 || /recess|liner|alcove/.test(nm)) {
      recessMeshes.push({ mesh: o, mat: m });
    }
  });

  if (recessMeshes.length === 0) return samples;

  // Render a fresh frame once before WebGL readPixels so the drawing buffer matches current camera pose
  const gl = renderer && renderer.getContext ? renderer.getContext() : null;
  if (renderer && renderer.render && scene) {
    renderer.render(scene, camera);
  }
  const dw = gl ? gl.drawingBufferWidth : 0;
  const dh = gl ? gl.drawingBufferHeight : 0;
  const readPixelLum = (worldPt) => {
    if (!gl || dw <= 0 || dh <= 0) return null;
    const ndc = worldPt.clone().project(camera);
    if (ndc.z < -1 || ndc.z > 1 || Math.abs(ndc.x) > 0.98 || Math.abs(ndc.y) > 0.98) return null;
    const px = Math.max(1, Math.min(dw - 2, Math.round((ndc.x * 0.5 + 0.5) * (dw - 1))));
    const py = Math.max(1, Math.min(dh - 2, Math.round((ndc.y * 0.5 + 0.5) * (dh - 1))));
    const buf = new Uint8Array(3 * 3 * 4);
    gl.readPixels(px - 1, py - 1, 3, 3, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    let rSum = 0, gSum = 0, bSum = 0;
    for (let i = 0; i < 9; i++) {
      rSum += buf[i * 4] / 255;
      gSum += buf[i * 4 + 1] / 255;
      bSum += buf[i * 4 + 2] / 255;
    }
    return (0.2126 * rSum + 0.7152 * gSum + 0.0722 * bSum) / 9;
  };

  const raycaster = new THREE.Raycaster();
  const camPos = new THREE.Vector3();
  camera.getWorldPosition(camPos);
  const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
  const centroid = new THREE.Vector3();

  const frustum = new THREE.Frustum();
  const projScreen = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  frustum.setFromProjectionMatrix(projScreen);
  const triBox = new THREE.Box3();
  const faceN = new THREE.Vector3();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const toCam = new THREE.Vector3();
  const FAR_CLUSTER_M = 3.0; // main arch back recess sits on the far wall; nearer recess parts are portrait/case backings

  for (const { mesh, mat } of recessMeshes) {
    const pos = mesh.geometry && mesh.geometry.getAttribute && mesh.geometry.getAttribute("position");
    const idx = mesh.geometry && mesh.geometry.index;
    // candidates: front-facing, in-frustum triangles of this recess mesh (world space)
    const cands = [];
    const seenBuckets = new Set();

    if (pos) {
      const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
      for (let t = 0; t < triCount; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3;
        const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        v0.fromBufferAttribute(pos, i0).applyMatrix4(mesh.matrixWorld);
        v1.fromBufferAttribute(pos, i1).applyMatrix4(mesh.matrixWorld);
        v2.fromBufferAttribute(pos, i2).applyMatrix4(mesh.matrixWorld);
        centroid.copy(v0).add(v1).add(v2).multiplyScalar(1 / 3);
        // geometric face normal in world space; skip back-facing / grazing triangles
        faceN.crossVectors(e1.copy(v1).sub(v0), e2.copy(v2).sub(v0));
        if (faceN.lengthSq() < 1e-12) continue;
        faceN.normalize();
        toCam.copy(camPos).sub(centroid);
        const camDist = toCam.length();
        if (camDist < 1e-4) continue;
        toCam.divideScalar(camDist);
        if (faceN.dot(toCam) <= 0.25 /* RECESS_FRONT_MIN_DOT */) continue;
        // frustum + near/far clip: centroid inside NDC cube and triangle box intersects frustum
        const ndc = centroid.clone().project(camera);
        if (ndc.z < -1 || ndc.z > 1 || Math.abs(ndc.x) > 0.95 || Math.abs(ndc.y) > 0.95) continue;
        triBox.makeEmpty().expandByPoint(v0).expandByPoint(v1).expandByPoint(v2);
        if (!frustum.intersectsBox(triBox)) continue;
        const bk = `${Math.round(centroid.x * 0.5)},${Math.round(centroid.y * 0.5)},${Math.round(centroid.z * 0.5)}`;
        if (seenBuckets.has(bk)) continue;
        seenBuckets.add(bk);
        cands.push({ pt: centroid.clone(), camDist, tri: t });
      }
    }

    // Raycast each candidate; classify by what is drawn first along the camera ray
    const visible = [];
    const blocked = [];
    for (const c of cands) {
      const dir = c.pt.clone().sub(camPos).normalize();
      raycaster.set(camPos, dir);
      const hits = raycaster.intersectObject(roomRoot, true).filter((h) => {
        if (!h.object || !isVis(h.object)) return false;
        if (h.object.name === "room-marker") return false;
        return true;
      });
      if (hits.length === 0) continue;
      const first = hits[0];
      if (first.object === mesh) {
        visible.push({ c, first });
        continue;
      }
      // Something is drawn in front of this recess triangle. Only a blocker in front of a recess
      // surface that is otherwise visible from this camera counts; recess parts hidden behind
      // walls / portrait planes / display cases are simply not visible recess.
      const selfHit = hits.find((h) => h.object === mesh);
      if (!selfHit) continue; // occluded part whose own surface is never reached (behind walls)
      if (selfHit.distance - first.distance > 3.0) continue; // far behind the occluder: hidden part, not a foreground blocker
      const fm = Array.isArray(first.object.material) ? first.object.material[0] : first.object.material;
      if (fm && fm.transparent && fm.opacity != null && fm.opacity < 0.8) continue; // glass etc.
      blocked.push({ c, first, fm });
    }

    // "Main" visible recess = the farthest cluster of visible recess hits (Washington main arch back
    // recess at FAR + 0.34). Foreground blockers are judged against that cluster's distance.
    let farVisible = -Infinity;
    for (const v of visible) farVisible = Math.max(farVisible, v.first.distance);
    let ti = 0;
    for (const v of visible) {
      const pixelLum = readPixelLum(v.first.point);
      samples.push({
        kind: "recess",
        name: `${mesh.name || "recess"}#${ti++}`,
        tri: v.c.tri,
        visible: true,
        r: mat.color ? mat.color.r : 0,
        g: mat.color ? mat.color.g : 0,
        b: mat.color ? mat.color.b : 0,
        occludedByBrightPlane: false,
        blockedByForeground: false,
        occluderName: null,
        occluderLum: -1,
        pixelLum,
      });
    }
    for (const b of blocked) {
      const ref = Number.isFinite(farVisible) ? farVisible : b.c.camDist;
      const inMainCluster = b.c.camDist >= ref - FAR_CLUSTER_M || b.first.distance >= ref - FAR_CLUSTER_M;
      if (!inMainCluster) continue;
      const fLum = b.fm && b.fm.color ? (0.2126 * b.fm.color.r + 0.7152 * b.fm.color.g + 0.0722 * b.fm.color.b) : 0;
      const bright = fLum > 0.55;
      samples.push({
        kind: "recess",
        name: `${mesh.name || "recess"}#blocked${ti++}`,
        tri: b.c.tri,
        visible: false,
        r: mat.color ? mat.color.r : 0,
        g: mat.color ? mat.color.g : 0,
        b: mat.color ? mat.color.b : 0,
        occludedByBrightPlane: bright,
        blockedByForeground: !bright,
        occluderName: b.first.object.name || b.first.object.uuid,
        occluderLum: fLum,
        pixelLum: bright ? null : readPixelLum(b.first.point),
      });
    }
  }

  return samples;
}

export function collectTrackedOpaqueMeshes(roomRoot) {
  const tracked = [];
  if (!roomRoot) return tracked;
  const isVis = (o) => { let q = o; while (q) { if (!q.visible) return false; q = q.parent; } return true; };
  const nameCounts = Object.create(null);
  roomRoot.traverse((o) => {
    if (!o.isMesh || !isVis(o) || !o.material) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m) return;
    const baseName = o.name || "(unnamed)";
    const idx = nameCounts[baseName] || 0;
    nameCounts[baseName] = idx + 1;
    if (m.transparent === false && m.opacity === 1) {
      tracked.push({
        uuid: o.uuid,
        stableKey: `${baseName}#${idx}`,
        label: o.name ? `${o.name}#${idx}` : `unnamed:${(o.uuid || "").slice(0, 8)}`,
      });
    }
  });
  return tracked;
}

export function collectOpaqueRestoreAfter(roomRoot, tracked, rebuildsOnEnter, doc) {
  const stuckFade = [];
  if (doc) {
    for (const id of ["arch-fade", "v8-fade"]) {
      const el = doc.getElementById(id);
      if (!el) continue;
      const cs = typeof getComputedStyle === "function" ? getComputedStyle(el) : el.style;
      const op = parseFloat((cs && cs.opacity) || "0");
      if (op > 0.05 && cs.display !== "none" && cs.visibility !== "hidden") {
        stuckFade.push(id);
      }
    }
  }

  const byUuid = new Map();
  const byStableKey = new Map();
  if (roomRoot) {
    const nameCounts = Object.create(null);
    roomRoot.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const baseName = o.name || "(unnamed)";
      const idx = nameCounts[baseName] || 0;
      nameCounts[baseName] = idx + 1;
      byUuid.set(o.uuid, o);
      byStableKey.set(`${baseName}#${idx}`, o);
    });
  }

  const meshes = [];
  for (const item of tracked || []) {
    const o = byUuid.get(item.uuid) || (rebuildsOnEnter ? byStableKey.get(item.stableKey) : null);
    if (!o || !o.material) continue;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m) continue;
    meshes.push({
      uuid: o.uuid,
      stableKey: item.stableKey,
      label: item.label,
      originallyOpaque: true,
      opacity: m.opacity,
      transparent: m.transparent,
    });
  }
  return { stuckFade, meshes };
}

/* ============================================================================
 * Real collection-path fault injection (--selftest / --fault-inject)
 * Runs the EXACT collectors & evaluators above on real bundled THREE r186 objects
 * ========================================================================== */

if (SELF_TEST) {
  const THREE = await import(path.join(repoRoot, "vendor/three/three.module.js"));

  // 1. Blocked enter() through real runRoomEnterFlow + evaluateRoomEntry
  const blockedEntry = runRoomEnterFlow(
    { enter: () => false, inside: () => false, door: () => ({ x: 1, y: 0, z: 2, mesh: { name: "test-door", visible: false } }) },
    { position: { set() {} } },
    null
  );
  if (evaluateRoomEntry(blockedEntry).length < 1) { console.error("selftest failed: blocked enter() not caught"); process.exit(1); }

  // 2. Real THREE.Box3 collider overhang through collectColliderOverhangPairs + evaluateColliderOverhang
  //    (a) 0-pair rejection when expectColliders=true
  const emptyRoom = new THREE.Group();
  const zeroPairs = collectColliderOverhangPairs(THREE, emptyRoom, []);
  if (evaluateColliderOverhang(zeroPairs, { expectColliders: true }).length !== 1) {
    console.error("selftest failed: 0 collider pairs not caught");
    process.exit(1);
  }
  //    (b) Washington-style AABB overhang (collider 0.20m wider than chamfer mesh)
  const washMock = new THREE.Group();
  washMock.position.set(9200, 0, 9200);
  const caseMesh = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.56, 0.82), new THREE.MeshStandardMaterial({ color: 0x6a4328 }));
  caseMesh.name = "mon-chamfer-wood";
  caseMesh.position.set(0, 0.28, 0);
  washMock.add(caseMesh);
  washMock.userData.propColliders = [
    { id: "case-bad", min: [-0.95, 0, -0.41], max: [0.95, 0.56, 0.41] }, // 0.21m overhang > 0.05m
  ];
  const aabbBadPairs = collectColliderOverhangPairs(THREE, washMock, []);
  if (evaluateColliderOverhang(aabbBadPairs, { expectColliders: true }).length !== 1) {
    console.error("selftest failed: real Box3 AABB collider overhang not caught");
    process.exit(1);
  }
  //    (c) Arch-style InstancedMesh bench + inflated circular CA.obstacles stop
  const archMock = new THREE.Group();
  archMock.position.set(16000, 0, 16000);
  const instBench = new THREE.InstancedMesh(new THREE.BoxGeometry(1.35, 0.5, 0.42), new THREE.MeshStandardMaterial({ color: 0x6a4328 }), 1);
  instBench.name = "arch-bench";
  const bm = new THREE.Matrix4().makeTranslation(-2.55, 0.25, -1.55);
  instBench.setMatrixAt(0, bm);
  instBench.instanceMatrix.needsUpdate = true;
  archMock.add(instBench);
  const badObs = [{ x: 16000 - 2.55, z: 16000 - 1.55, r: 1.25, archBench: 1 }]; // 1.25 - 0.707 = 0.543m > 0.20m
  const circBadPairs = collectColliderOverhangPairs(THREE, archMock, badObs);
  if (evaluateColliderOverhang(circBadPairs, { expectColliders: true }).length !== 1) {
    console.error("selftest failed: InstancedMesh circular obstacle overhang not caught");
    process.exit(1);
  }

  // 3. Real THREE.Raycaster recess occlusion + bright backing + hidden alcove water through collectRecessRaySamples + evaluateRecessRays
  const recScene = new THREE.Scene();
  const recCam = new THREE.PerspectiveCamera(55, 1.33, 0.1, 100);
  recCam.position.set(0, 2, 6);
  recCam.lookAt(0, 2, 0);
  const recRoom = new THREE.Group();
  const darkRecess = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 0.1), new THREE.MeshStandardMaterial({ color: 0x2c2219 }));
  darkRecess.name = "mon-chamfer-recess";
  darkRecess.position.set(0, 2, 0);
  recRoom.add(darkRecess);
  const whiteBlocker = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  whiteBlocker.name = "bright-occluder";
  whiteBlocker.position.set(0, 2, 2);
  recRoom.add(whiteBlocker);
  const hiddenWater = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0x2266aa, transparent: true, opacity: 0.8 }));
  hiddenWater.name = "alcove-water";
  hiddenWater.visible = false;
  recRoom.add(hiddenWater);
  recScene.add(recRoom);
  const occSamples = collectRecessRaySamples(THREE, null, recScene, recCam, recRoom);
  const occBad = evaluateRecessRays(occSamples, { allowZero: false });
  if (occBad.length < 2) {
    console.error("selftest failed: real THREE.Raycaster bright occluder + hidden alcove water not caught", occBad);
    process.exit(1);
  }
  if (!occBad.some((b) => /occluded by bright plane \(bright-occluder/.test(b.detail))) {
    console.error("selftest failed: foreground bright blocker in front of the visible recess not reported as occluder", occBad);
    process.exit(1);
  }
  //    (b) Washington-like merged recess: visible front-facing main arch back recess at the far wall PLUS
  //        back-facing far-wall parts, a portrait backing hidden behind mon-portrait and a case-top liner.
  //        Hidden / back-facing parts must NOT be sampled; the visible arch recess must be sampled.
  const mkMerged = () => {
    const parts = [];
    const addBox = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); parts.push(g.index ? g.toNonIndexed() : g); };
    addBox(4.0, 4.0, 0.14, 0, 2.0, -25.66);      // main arch back recess (front face +z toward camera)
    addBox(2.2, 3.0, 0.04, 7.2, 2.55, 7.35);      // portrait backing
    addBox(1.3, 0.03, 0.65, -3.7, 0.59, 5.4);     // display-case liner
    let total = 0;
    for (const g of parts) total += g.getAttribute("position").count;
    const arr = new Float32Array(total * 3);
    let off = 0;
    for (const g of parts) { arr.set(g.getAttribute("position").array, off); off += g.getAttribute("position").array.length; }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute("position", new THREE.BufferAttribute(arr, 3));
    merged.computeVertexNormals();
    return merged;
  };
  const washScene = new THREE.Scene();
  const washCam = new THREE.PerspectiveCamera(55, 2732 / 2048, 0.1, 820);
  washCam.position.set(9200, 7.4, 9219);
  washCam.lookAt(9200, 1.6, 9209);
  const washRoom = new THREE.Group();
  washRoom.position.set(9200, 0, 9200);
  const mergedRecess = new THREE.Mesh(mkMerged(), new THREE.MeshStandardMaterial({ color: 0x2c2219 }));
  mergedRecess.name = "mon-chamfer-recess";
  washRoom.add(mergedRecess);
  const farWall = new THREE.Mesh(new THREE.BoxGeometry(32, 16, 0.45), new THREE.MeshStandardMaterial({ color: 0xe8e0d0 }));
  farWall.name = "mon-solid";
  farWall.position.set(0, 8, -26.3); // behind the arch recess: hides its back faces
  washRoom.add(farWall);
  const portrait = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 3.3), new THREE.MeshStandardMaterial({ color: 0xf2ead8 }));
  portrait.name = "mon-portrait";
  portrait.position.set(7.2, 2.55, 7.40);
  washRoom.add(portrait);
  const caseGlass = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.55, 0.7), new THREE.MeshStandardMaterial({ color: 0xdfefff }));
  caseGlass.name = "mon-cases";
  caseGlass.position.set(-3.7, 0.85, 5.4);
  washRoom.add(caseGlass);
  washScene.add(washRoom);
  const washSamples = collectRecessRaySamples(THREE, null, washScene, washCam, washRoom);
  const washRec = washSamples.filter((x) => x.kind === "recess");
  if (washRec.length === 0 || washRec.some((x) => x.occludedByBrightPlane || x.blockedByForeground) || evaluateRecessRays(washSamples, { allowZero: false }).length !== 0) {
    console.error("selftest failed: hidden/back-facing merged recess parts falsely flagged or visible arch recess not sampled", washSamples, evaluateRecessRays(washSamples, { allowZero: false }));
    process.exit(1);
  }
  //    (c) Real foreground blocker placed right in front of that visible main arch recess must FAIL
  const archBlocker = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  archBlocker.name = "arch-foreground-blocker";
  archBlocker.position.set(0, 2.0, -24.2);
  washRoom.add(archBlocker);
  const washBlocked = evaluateRecessRays(collectRecessRaySamples(THREE, null, washScene, washCam, washRoom), { allowZero: false });
  if (!washBlocked.some((b) => /occluded by bright plane \(arch-foreground-blocker|blocked by foreground mesh \(arch-foreground-blocker/.test(b.detail))) {
    console.error("selftest failed: foreground blocker in front of visible main arch recess not caught", washBlocked);
    process.exit(1);
  }
  washRoom.remove(archBlocker);
  //    (d) Dark foreground blocker (non-bright) right in front of the visible arch recess must FAIL too
  const darkBlocker = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshStandardMaterial({ color: 0x202020 }));
  darkBlocker.name = "arch-dark-blocker";
  darkBlocker.position.set(0, 2.0, -24.2);
  washRoom.add(darkBlocker);
  const washDarkBlocked = evaluateRecessRays(collectRecessRaySamples(THREE, null, washScene, washCam, washRoom), { allowZero: false });
  if (!washDarkBlocked.some((b) => /arch-dark-blocker/.test(b.detail))) {
    console.error("selftest failed: dark foreground blocker in front of visible main arch recess not caught", washDarkBlocked);
    process.exit(1);
  }
  washRoom.remove(darkBlocker);
  //    (e) Washed-out visible recess material must FAIL
  mergedRecess.material.color.set(0xd8d0c0);
  const washWashed = evaluateRecessRays(collectRecessRaySamples(THREE, null, washScene, washCam, washRoom), { allowZero: false });
  if (!washWashed.some((b) => /recess material luminance/.test(b.detail))) {
    console.error("selftest failed: washed-out visible recess not caught", washWashed);
    process.exit(1);
  }
  mergedRecess.material.color.set(0x2c2219);
  //    (f) Arch recess hidden entirely (removed) -> 0 visible recess samples must FAIL
  washRoom.remove(mergedRecess);
  if (evaluateRecessRays(collectRecessRaySamples(THREE, null, washScene, washCam, washRoom), { allowZero: false }).length < 1) {
    console.error("selftest failed: missing visible recess (0 samples) not caught");
    process.exit(1);
  }
  washRoom.add(mergedRecess);
  if (evaluateRecessRays([], { allowZero: false }).length !== 1) {
    console.error("selftest failed: 0 recess samples not caught");
    process.exit(1);
  }
  if (evaluateRecessRays([{ kind: "recess", name: "washed-out", r: 0.02, g: 0.015, b: 0.01, occludedByBrightPlane: false, pixelLum: 0.72 }]).length !== 1) {
    console.error("selftest failed: bright rendered pixel luminance not caught");
    process.exit(1);
  }

  // 4. Real opaque restore (persistent uuid + Arch rebuilt stableKey + empty list + stuck #arch-fade)
  const opRoom = new THREE.Group();
  const opWall = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xcccccc, transparent: false, opacity: 1 }));
  opWall.name = "arch-prop";
  opRoom.add(opWall);
  const trackedOp = collectTrackedOpaqueMeshes(opRoom);
  // Simulate Arch rebuild with new UUID & stuck opacity/transparent + stuck #arch-fade
  const rebuiltRoom = new THREE.Group();
  const rebuiltWall = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xcccccc, transparent: true, opacity: 0.45 }));
  rebuiltWall.name = "arch-prop";
  rebuiltRoom.add(rebuiltWall);
  const fakeDoc = {
    getElementById(id) {
      if (id === "arch-fade") return { id, style: { opacity: "0.8", display: "block", visibility: "visible" } };
      return null;
    },
  };
  const opAfterBad = collectOpaqueRestoreAfter(rebuiltRoom, trackedOp, true, fakeDoc);
  if (evaluateOpaqueRestore(opAfterBad.meshes, opAfterBad.stuckFade).length !== 2) {
    console.error("selftest failed: rebuilt Arch stuck opacity + #arch-fade not caught");
    process.exit(1);
  }
  if (evaluateOpaqueRestore([], []).length !== 1) {
    console.error("selftest failed: empty afterMeshes list not caught");
    process.exit(1);
  }

  // 5. Rushmore mid-fade exit() + re-enter failure + stuck transparent/opacity
  let rushExited = false;
  const fakeRush = { exit: () => { rushExited = true; } };
  fakeRush.exit();
  if (!rushExited) { console.error("selftest failed: Rushmore .exit() not called"); process.exit(1); }
  const rushBad = evaluateRushmoreReveal({
    reEntered: false,
    reInside: false,
    loaded: true,
    tris: 17985,
    maqVisible: true,
    stuck: [{ name: "maq-face", opacity: 0.7, transparent: true }],
  });
  if (rushBad.length !== 2) {
    console.error("selftest failed: Rushmore re-enter failure / stuck reveal not caught");
    process.exit(1);
  }

  // 6. Locked camera drift + DPR broken (below game floor 0.75) + 0 draws
  const camBudBad = evaluateRenderBudgetAndDpr(
    { dpr: 0.5, windowDpr: 1.5, draws: 0, tris: 0, poseFinite: true, camPos: { x: 0, y: 0, z: 0 }, camDir: { x: 0, y: 0, z: 1 } },
    1.5,
    { pos: [9200, 7.4, 9219], look: [9200, 1.6, 9209] }
  );
  if (camBudBad.length < 4) {
    console.error("selftest failed: DPR / 0 draws / camera pos / camera look drift not caught", camBudBad);
    process.exit(1);
  }
  const budBase = { draws: 120, tris: 45000, poseFinite: true, camPos: { x: 9200, y: 7.4, z: 9219 }, camDir: { x: 0, y: -0.502, z: -0.865 } };
  const washCamExp = { pos: [9200, 7.4, 9219], look: [9200, 1.6, 9209] };
  //    DPR above the game cap / above viewport DPR, zero, and window DPR mismatch must FAIL
  for (const [d, w, why] of [[1.5, 1.5, "renderer DPR above 1.25 cap"], [0, 1.5, "renderer DPR zero"], [0.5, 0.75, "renderer DPR below floor at 0.75 viewport"], [1.0, 1.0, "window DPR != pinned 1.5"], [1.25, undefined, "window DPR missing"]]) {
    if (evaluateRenderBudgetAndDpr({ ...budBase, dpr: d, windowDpr: w }, d === 0.5 ? 0.75 : 1.5, washCamExp).length < 1) {
      console.error(`selftest failed: ${why} not caught`);
      process.exit(1);
    }
  }
  //    Legit auto-stepped DPR values (1.25 / 1.0 / 0.75 at 2732x2048@1.5, 0.75 at 1194x834@0.75) must PASS
  for (const [d, w] of [[1.25, 1.5], [1.0, 1.5], [0.75, 1.5], [0.75, 0.75]]) {
    const ok = evaluateRenderBudgetAndDpr({ ...budBase, dpr: d, windowDpr: w }, w, washCamExp);
    if (ok.length !== 0) {
      console.error(`selftest failed: legitimate DPR ${d} (window ${w}) falsely flagged`, ok);
      process.exit(1);
    }
  }
  //    Geometry leak across repeated cycles: +3 fails, +2 / 0 pass, missing fails
  if (evaluateGeometryLeak(592, 619).length !== 1 || evaluateGeometryLeak(559, 559).length !== 0 || evaluateGeometryLeak(559, 561).length !== 0 || evaluateGeometryLeak(undefined, 5).length !== 1) {
    console.error("selftest failed: geometry leak evaluator wrong");
    process.exit(1);
  }

  // 7. Clean inputs through the EXACT same collectors & evaluators pass
  washMock.userData.propColliders = [{ id: "case-ok", min: [-0.74, 0, -0.41], max: [0.74, 0.56, 0.41] }];
  const aabbOkPairs = collectColliderOverhangPairs(THREE, washMock, []);
  const circOkPairs = collectColliderOverhangPairs(THREE, archMock, [{ x: 16000 - 2.55, z: 16000 - 1.55, r: 0.85, archBench: 1 }]);
  recRoom.remove(whiteBlocker);
  hiddenWater.visible = true;
  const cleanRecSamples = collectRecessRaySamples(THREE, null, recScene, recCam, recRoom);
  rebuiltWall.material.opacity = 1;
  rebuiltWall.material.transparent = false;
  const cleanOpAfter = collectOpaqueRestoreAfter(rebuiltRoom, trackedOp, true, { getElementById: () => null });
  const okEntry = runRoomEnterFlow(
    { enter: () => true, inside: () => true, door: () => ({ x: 1, y: 0, z: 2, mesh: { name: "ok-door", visible: false } }) },
    { position: { set() {} } },
    null
  );
  const allClean =
    evaluateRoomEntry(okEntry).length === 0 &&
    evaluateColliderOverhang(aabbOkPairs, { expectColliders: true }).length === 0 &&
    evaluateColliderOverhang(circOkPairs, { expectColliders: true }).length === 0 &&
    evaluateColliderOverhang([], { expectColliders: false }).length === 0 &&
    evaluateRecessRays(cleanRecSamples, { allowZero: false }).length === 0 &&
    evaluateOpaqueRestore(cleanOpAfter.meshes, cleanOpAfter.stuckFade).length === 0 &&
    evaluateRushmoreReveal({ reEntered: true, reInside: true, loaded: true, tris: 17985, maqVisible: true, stuck: [] }).length === 0 &&
    evaluateRenderBudgetAndDpr(
      { dpr: 1.25, windowDpr: 1.5, draws: 120, tris: 45000, poseFinite: true, camPos: { x: 9200, y: 7.4, z: 9219 }, camDir: { x: 0, y: -0.502, z: -0.865 } },
      1.5,
      { pos: [9200, 7.4, 9219], look: [9200, 1.6, 9209] }
    ).length === 0 &&
    evaluateGeometryLeak(667, 667).length === 0;
  if (!allClean) { console.error("selftest failed: clean inputs falsely flagged"); process.exit(1); }

  console.log("tests/qa-gate-phase3.mjs --selftest: ALL REAL COLLECTION-PATH FAULT INJECTIONS CAUGHT + CLEAN INPUTS PASSED");
  process.exit(0);
}

/* ============================================================================
 * Host-run Puppeteer WebGL2 browser execution
 * ========================================================================== */

function findPuppeteer() {
  const cands = [
    process.env.PUPPETEER_CORE,
    path.join(repoRoot, "node_modules/puppeteer-core"),
    "/tmp/cap-tools/node_modules/puppeteer-core",
    "/workspace/abrpg-pptr/node_modules/puppeteer-core",
  ].filter(Boolean);
  for (const c of cands) {
    if (fs.existsSync(path.join(c, "package.json"))) return c;
  }
  try {
    return path.dirname(createRequire(import.meta.url).resolve("puppeteer-core/package.json"));
  } catch {
    return null;
  }
}

const PPT = findPuppeteer();
const CHROME = process.env.CHROME_PATH || "/usr/bin/google-chrome";
if (!PPT) {
  console.error("puppeteer-core not found (set PUPPETEER_CORE or run npm i --no-save puppeteer-core@24)");
  process.exit(2);
}
const puppeteer = createRequire(import.meta.url)(PPT);

function startServer(root) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      const safe = path.normalize(urlPath === "/" ? "/index.html" : urlPath).replace(/^(\.\.[/\\])+/, "");
      const full = path.join(root, safe);
      if (!full.startsWith(root) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404);
        res.end("not found");
        return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      fs.createReadStream(full).pipe(res);
    });
    srv.listen(0, "127.0.0.1", () => resolve({ server: srv, port: srv.address().port }));
  });
}

// Bundle shared collectors so the browser page runs the exact same functions as --selftest
const BROWSER_COLLECTORS_SRC = [
  runRoomEnterFlow,
  collectColliderOverhangPairs,
  collectRecessRaySamples,
  collectTrackedOpaqueMeshes,
  collectOpaqueRestoreAfter,
].map((fn) => fn.toString().replace(/^export\s+/, "")).join("\n");

// Poll renderer.info.memory.geometries until it is unchanged across 3 reads 250 ms apart (or timeout).
async function waitGeometriesSteady(page, timeoutMs = GEO_SETTLE_TIMEOUT_MS) {
  const start = Date.now();
  let last = await page.evaluate(() => window.CaptainAdventure.renderer.info.memory.geometries);
  let same = 0;
  while (Date.now() - start < timeoutMs) {
    await new Promise((r) => setTimeout(r, 250));
    const cur = await page.evaluate(() => window.CaptainAdventure.renderer.info.memory.geometries);
    if (cur === last) {
      same++;
      if (same >= 3) return cur;
    } else {
      same = 0;
      last = cur;
    }
  }
  return last;
}

// Poll the camera until >= minMs elapsed AND it is within CAM_POS_TOL of the locked pose AND steady
// between consecutive polls; give up at maxMs (the strict pose evaluator then judges the final pose).
async function settleLockedCamera(page, expectedPos) {
  const start = Date.now();
  let prev = null;
  let last = null;
  while (true) {
    const p = await page.evaluate(() => {
      const c = window.CaptainAdventure.camera;
      return { x: c.position.x, y: c.position.y, z: c.position.z };
    });
    const elapsed = Date.now() - start;
    const dist = Math.hypot(p.x - expectedPos[0], p.y - expectedPos[1], p.z - expectedPos[2]);
    const moved = prev ? Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z) : Infinity;
    prev = p;
    last = { elapsedMs: elapsed, dist: +dist.toFixed(3), moved: Number.isFinite(moved) ? +moved.toFixed(3) : null };
    if (elapsed >= RUSH_SETTLE_MIN_MS && dist <= CAM_POS_TOL && moved <= CAM_STEADY_EPS) return { ...last, settled: true };
    if (elapsed >= RUSH_SETTLE_MAX_MS) return { ...last, settled: false };
    await new Promise((r) => setTimeout(r, 150));
  }
}

const { server, port } = await startServer(repoRoot);
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-webgl",
    "--ignore-gpu-blocklist",
    "--no-sandbox",
    "--disable-dev-shm-usage",
  ],
});

try {
  const targetRooms = ONLY_ROOM ? ROOMS.filter((r) => r.mod === ONLY_ROOM || r.label === ONLY_ROOM) : ROOMS;

  for (const vp of VIEWPORTS) {
    const page = await browser.newPage();
    await page.setViewport({ width: vp.width, height: vp.height, deviceScaleFactor: vp.deviceScaleFactor });
    const errors = [];
    const httpErrors = [];
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    page.on("console", (m) => {
      if (m.type() !== "error") return;
      const locUrl = (m.location && m.location().url) || "";
      if (/favicon/i.test(m.text()) || /favicon/i.test(locUrl)) return;
      errors.push(`console: ${m.text()}`);
    });
    page.on("response", (res) => {
      if (res.status() >= 400 && !/favicon/i.test(res.url())) {
        httpErrors.push(`${res.status()} ${res.url()}`);
      }
    });
    page.on("requestfailed", (req) => {
      if (!/favicon/i.test(req.url())) {
        httpErrors.push(`FAILED ${req.url()} (${req.failure()?.errorText || "unknown"})`);
      }
    });

    await page.goto(`http://127.0.0.1:${port}/index.html?debug=nogate,nofuel`, { waitUntil: "networkidle0", timeout: 60000 });
    await page.waitForFunction(() => window.CaptainAdventure && window.CaptainAdventure.scene && window.CaptainAdventure.renderer && window.THREE, { timeout: 30000 });
    await page.evaluate((src) => {
      const intro = document.getElementById("intro");
      if (intro) { intro.classList.add("hidden"); intro.style.display = "none"; }
      window.__qaPhase3 = new Function(`${src}\nreturn { runRoomEnterFlow, collectColliderOverhangPairs, collectRecessRaySamples, collectTrackedOpaqueMeshes, collectOpaqueRestoreAfter };`)();
    }, BROWSER_COLLECTORS_SRC);

    // Wait 2 rendered frames for runtime stability self-check
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

    // Report 5 clean-tip-check.mjs Phase 2 batching mesh-count baselines (JOH-14 R3)
    const batchCheck = await page.evaluate((baselines) => {
      const C = window.CaptainAdventure;
      const counts = {};
      for (const b of baselines) counts[b.prefix] = 0;
      let maxBuoyTris = 0;
      C.scene.traverse((o) => {
        if (!o.isMesh || !o.name) return;
        for (const b of baselines) {
          if (o.name.startsWith(b.prefix)) {
            counts[b.prefix]++;
            if (b.prefix === "deep-buoys" && o.geometry) {
              const idx = o.geometry.index;
              const pos = o.geometry.getAttribute("position");
              const tris = idx ? idx.count / 3 : (pos ? pos.count / 3 : 0);
              maxBuoyTris = Math.max(maxBuoyTris, tris);
            }
          }
        }
      });
      return { counts, maxBuoyTris };
    }, BATCH_BASELINES);

    for (const b of BATCH_BASELINES) {
      const cnt = batchCheck.counts[b.prefix] || 0;
      if (cnt === 0) {
        console.log(`[INFO] batch-baseline ${b.prefix} not present in start scene (deferred/zone-local; expected ${b.note})`);
      } else if (b.maxCount != null && cnt > b.maxCount) {
        fail("outdoor", vp.tag, "start", b.prefix, `mesh count ${cnt} > baseline ${b.maxCount} (${b.note})`);
      } else if (b.maxTris != null && batchCheck.maxBuoyTris > b.maxTris) {
        fail("outdoor", vp.tag, "start", b.prefix, `buoy tris ${batchCheck.maxBuoyTris} > baseline ${b.maxTris} (${b.note})`);
      } else {
        pass("outdoor", vp.tag, `batch-baseline ${b.prefix} count=${cnt} OK`);
      }
    }

    // Let boot-time outdoor packing settle (pack-draws.js repacks at ~2.5 s and ~5 s after Liberty is ready)
    // so late-created outdoor chunk geometries are not mistaken for room leaks.
    const packSettled = await page.waitForFunction(
      () => window.__packDraws && (window.__packDraws.settled === true || window.__packDraws.error),
      { timeout: GEO_SETTLE_TIMEOUT_MS + 4000 }
    ).then(() => true, () => false);
    console.log(`[INFO] viewport=${vp.tag} outdoor pack-draws settled=${packSettled} before room loop`);

    for (const room of targetRooms) {
      const modReady = await page.waitForFunction((n) => window[n] && window[n].door && window[n].door(), { timeout: 25000 }, room.mod).then(() => true, () => false);
      if (!modReady) {
        fail(room.label, vp.tag, "n/a", room.mod, "module or door() timed out");
        continue;
      }

      // 1) Enter room through shared runRoomEnterFlow
      const entryRes = await page.evaluate((modName) => {
        const C = window.CaptainAdventure;
        return window.__qaPhase3.runRoomEnterFlow(window[modName], C.captain, null);
      }, room.mod);

      const entryBad = evaluateRoomEntry(entryRes);
      for (const b of entryBad) fail(room.label, vp.tag, "door", b.mesh, b.detail);
      if (entryBad.length > 0) continue;
      pass(room.label, vp.tag, `room entered (enter()===true, inside()===true via ${entryRes.doorName})`);

      // Wait for entry fade settle (Arch 500 ms fade / v8-fade) before pixel readback
      await new Promise((r) => setTimeout(r, room.reEnterFadeWaitMs));

      // Rushmore: wait for the follow-cam to come back to the locked pose and hold steady (poll up to ~4 s)
      if (room.mod === "RushmoreInterior") {
        const settled = await settleLockedCamera(page, room.expectedCam.pos);
        console.log(`[INFO] room=${room.label} viewport=${vp.tag} camera settle ${JSON.stringify(settled)}`);
      }

      // Render 2 frames & run shared collectors (Box3 colliders, THREE.Raycaster + readPixels recess, opaque tracking)
      const collected = await page.evaluate((rootName, opts) => new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => {
          const C = window.CaptainAdventure;
          const THREE = window.THREE;
          const Q = window.__qaPhase3;
          const roomRoot = C.scene.getObjectByName(rootName);
          const cam = C.camera;
          cam.updateMatrixWorld(true);
          const p = cam.position;
          const dir = new THREE.Vector3();
          cam.getWorldDirection(dir);
          const poseFinite = Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z) &&
            Number.isFinite(dir.x) && Number.isFinite(dir.y) && Number.isFinite(dir.z);
          const pose = `pos(${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)})->dir(${dir.x.toFixed(2)},${dir.y.toFixed(2)},${dir.z.toFixed(2)})`;

          const pairs = Q.collectColliderOverhangPairs(THREE, roomRoot, C.obstacles || [], opts);
          const recessSamples = Q.collectRecessRaySamples(THREE, C.renderer, C.scene, cam, roomRoot);
          const opaque = Q.collectTrackedOpaqueMeshes(roomRoot);

          const r = C.renderer.info;
          resolve({
            rootFound: !!roomRoot,
            dpr: C.renderer.getPixelRatio(),
            windowDpr: window.devicePixelRatio,
            draws: r.render.calls,
            tris: r.render.triangles,
            geometries: r.memory.geometries,
            pose,
            poseFinite,
            camPos: { x: p.x, y: p.y, z: p.z },
            camDir: { x: dir.x, y: dir.y, z: dir.z },
            opaque,
            pairs,
            recessSamples,
          });
        }));
      }), room.rootName, { defaultTol: OVERHANG_TOL, alcoveTol: ALCOVE_OVERHANG_TOL, circleTol: CIRCLE_OVERHANG_TOL });

      if (!collected.rootFound) {
        fail(room.label, vp.tag, collected.pose, room.rootName, "room root group not found in scene after enter()");
      }

      // (a) Real Box3 collider overhang
      const overBad = evaluateColliderOverhang(collected.pairs, { expectColliders: room.expectColliders });
      for (const b of overBad) fail(room.label, vp.tag, collected.pose, b.mesh, b.detail);
      if (overBad.length === 0) {
        const note = !room.expectColliders ? ` (${room.colliderJustification})` : "";
        pass(room.label, vp.tag, `colliders OK (${collected.pairs.length} real Box3 pairs)${note}`);
      }

      // (b) Real THREE.Raycaster + gl.readPixels recess & alcove water check
      const recBad = evaluateRecessRays(collected.recessSamples, { allowZero: room.allowZeroRecess });
      for (const b of recBad) fail(room.label, vp.tag, collected.pose, b.mesh, b.detail);
      if (recBad.length === 0) {
        const note = collected.recessSamples.length === 0 && room.allowZeroRecess ? ` (${room.recessJustification})` : "";
        pass(room.label, vp.tag, `recess/alcove rays OK (${collected.recessSamples.length} samples)${note}`);
      }

      // (d) DPR + locked camera pose + real WebGL2 budget guard
      const budBad = evaluateRenderBudgetAndDpr(collected, vp.deviceScaleFactor, room.expectedCam);
      for (const b of budBad) fail(room.label, vp.tag, collected.pose, b.mesh, b.detail);
      if (budBad.length === 0) {
        pass(room.label, vp.tag, `budget+DPR+pose OK dpr=${collected.dpr} draws=${collected.draws} tris=${collected.tris} pose=${collected.pose}`);
      }

      // Rushmore-specific mid-fade exit() -> re-enter() check (JOH-23 GLB + JOH-34 300 ms reveal)
      if (room.mod === "RushmoreInterior") {
        await new Promise((r) => setTimeout(r, 120));
        await page.evaluate(() => { window.RushmoreInterior.exit(); });
        await new Promise((r) => setTimeout(r, 100));
        const rushReEntry = await page.evaluate(() => {
          const C = window.CaptainAdventure;
          return window.__qaPhase3.runRoomEnterFlow(window.RushmoreInterior, C.captain, null);
        });
        await new Promise((r) => setTimeout(r, 450));
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

        const rush = await page.evaluate((reEntry) => {
          const C = window.CaptainAdventure;
          const maq = C.scene.getObjectByName("rush-maquette");
          const stuck = [];
          if (maq) {
            maq.traverse((o) => {
              if (o.isMesh && o.material && !Array.isArray(o.material)) {
                if (o.material.opacity < 1 || o.material.transparent === true) {
                  stuck.push({ name: o.name || "rush-maquette-child", opacity: o.material.opacity, transparent: o.material.transparent });
                }
              }
            });
          }
          return {
            reEntered: reEntry.entered,
            reInside: reEntry.inside,
            loaded: window.__rushMaqLoaded === true,
            err: window.__rushMaqErr || null,
            tris: window.__rushMaqTris || 0,
            maqVisible: !!maq && maq.visible,
            stuck,
          };
        }, rushReEntry);
        const rushBad = evaluateRushmoreReveal(rush);
        for (const b of rushBad) fail(room.label, vp.tag, collected.pose, b.mesh, b.detail);
        if (rushBad.length === 0) pass(room.label, vp.tag, `Rushmore GLB + mid-fade exit()/re-enter() OK (tris=${rush.tris})`);
      }

      // (c) Exit -> wait fade settle -> re-enter -> wait re-entry fade settle + 2 frames -> assert opaque restore & fade overlays clear
      // Geometry leak: gExit1 = after 1st exit + settle; gExit2 = after 2nd enter + 2nd exit + settle.
      await page.evaluate((modName) => { window[modName].exit(); }, room.mod);
      await new Promise((r) => setTimeout(r, EXIT_FADE_WAIT_MS));
      const gExit1 = await waitGeometriesSteady(page);

      const reEnterRes = await page.evaluate((modName) => {
        const C = window.CaptainAdventure;
        return window.__qaPhase3.runRoomEnterFlow(window[modName], C.captain, null);
      }, room.mod);

      const reEntryBad = evaluateRoomEntry(reEnterRes);
      for (const b of reEntryBad) fail(room.label, vp.tag, collected.pose, b.mesh, `re-enter: ${b.detail}`);

      await new Promise((r) => setTimeout(r, room.reEnterFadeWaitMs));
      const reEnter = await page.evaluate((rootName, trackedOpaque, rebuildsOnEnter) => new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => {
          const C = window.CaptainAdventure;
          const roomRoot = C.scene.getObjectByName(rootName);
          const after = window.__qaPhase3.collectOpaqueRestoreAfter(roomRoot, trackedOpaque, rebuildsOnEnter, document);
          resolve({
            stuckFade: after.stuckFade,
            meshes: after.meshes,
          });
        }));
      }), room.rootName, collected.opaque, room.rebuildsOnEnter);

      const opBad = evaluateOpaqueRestore(reEnter.meshes, reEnter.stuckFade, { minTracked: Math.min(1, collected.opaque.length) });
      for (const b of opBad) fail(room.label, vp.tag, collected.pose, b.mesh, b.detail);
      if (opBad.length === 0) {
        const mode = room.rebuildsOnEnter ? "stableKey (rebuilt lobby)" : "uuid";
        pass(room.label, vp.tag, `exit->${EXIT_FADE_WAIT_MS}ms->re-enter opaque restore OK (${reEnter.meshes.length}/${collected.opaque.length} tracked by ${mode})`);
      }

      await page.evaluate((modName) => { window[modName].exit(); }, room.mod);
      await new Promise((r) => setTimeout(r, EXIT_FADE_WAIT_MS));
      const gExit2 = await waitGeometriesSteady(page);

      const geoBad = evaluateGeometryLeak(gExit1, gExit2);
      for (const b of geoBad) fail(room.label, vp.tag, collected.pose, b.mesh, b.detail);
      if (geoBad.length === 0) {
        const geoDelta = gExit2 - gExit1;
        pass(room.label, vp.tag, `geometries repeated-cycle OK (exit1=${gExit1}, exit2=${gExit2}, delta=${geoDelta >= 0 ? "+" : ""}${geoDelta})`);
      }
    }

    for (const err of errors) fail("runtime", vp.tag, "n/a", "console/pageerror", err);
    for (const h of httpErrors) fail("network", vp.tag, "n/a", "http", h);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}

if (failures.length > 0) {
  console.error(`\ntests/qa-gate-phase3.mjs: FAILED (${failures.length} failure(s))`);
  process.exit(1);
}
console.log("\ntests/qa-gate-phase3.mjs: ALL PHASE 3 CHECKS PASSED");
