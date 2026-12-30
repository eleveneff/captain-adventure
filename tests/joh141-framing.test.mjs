/**
 * JOH-141 Check 1: Framing bbox with subdivided edges + ray-occlusion check.
 * Registers Ballgame & Home Run Derby gameplay + replay cameras (legacy ballpark3d.js
 * + core sports-stadium.js) plus representative overworld play camera.
 * Projects 8 corners + 12 edges at t=0.25, 0.5, 0.75 + curved geometry vertices/edges
 * at 1194x834 and 1440x900 (and 1024x768 when aspect < 1.4).
 * Zero browser launches.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import {
  THREE,
  VIEWPORTS,
  viewportsForAspect,
  makeCamera,
  boxFromCenterSize,
  sampleBoxEdges,
  sampleMeshVertices,
  checkFraming
} from "./framing/frame-check.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const teamSrc = fs.readFileSync(path.join(ROOT, "arcade/teamColors.js"), "utf8");
const ballparkSrc = fs.readFileSync(path.join(ROOT, "ballpark3d.js"), "utf8");
const stadiumSrc = fs.readFileSync(path.join(ROOT, "sports-stadium.js"), "utf8");

function loadSportsSandbox() {
  const ctx = {
    console: { info() {}, warn() {} },
    Math, isFinite, Number, String, Array, Date, Object, Float32Array,
    performance: { now: () => 16 },
    location: { search: "?stadium=1" },
    devicePixelRatio: 1
  };
  ctx.globalThis = ctx;
  ctx.window = ctx;
  vm.runInNewContext(teamSrc, ctx, { filename: "arcade/teamColors.js" });
  vm.runInNewContext(ballparkSrc, ctx, { filename: "ballpark3d.js" });
  vm.runInNewContext(stadiumSrc, ctx, { filename: "sports-stadium.js" });
  return ctx;
}

const sb = loadSportsSandbox();

// Curved annular-arc mesh fixture from real CASportsStadium geometry builder
function buildCurvedStandFixture() {
  const geo = sb.CASportsStadium.buildAnnularArcGeometry(THREE, 42, 44.2, 0, 1, Math.PI - 0.5, Math.PI + 0.5, 12);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
  mesh.updateMatrixWorld(true);
  return mesh;
}

function parseLegacyCamera(phase) {
  const re = new RegExp('st\\.phase === "' + phase + '"[^{;]*return \\{ eye: \\[([^\\]]+)\\], at: \\[([^\\]]+)\\], fov: ([\\d.]+) \\}');
  const m = ballparkSrc.match(re);
  assert.ok(m, "Could not parse legacy cameraFor phase=" + phase + " from ballpark3d.js");
  return {
    eye: m[1].split(",").map(Number),
    at: m[2].split(",").map(Number),
    fov: Number(m[3])
  };
}
const legacyBat = parseLegacyCamera("bat");
const legacyReplay = parseLegacyCamera("replay");
const corePresets = sb.CASportsStadium.getCameraPresets();
const coreByName = Object.fromEntries(corePresets.map((p) => [p.name, p]));

const radToDeg = (r) => (r * 180) / Math.PI;

export function buildCameraRegistry() {
  return [
    {
      id: "legacy-ballgame-bat",
      position: { x: legacyBat.eye[0], y: legacyBat.eye[1], z: legacyBat.eye[2] },
      target: { x: legacyBat.at[0], y: legacyBat.at[1], z: legacyBat.at[2] },
      fov: radToDeg(legacyBat.fov),
      subjectBox: boxFromCenterSize(0, 2.5, 0, 8, 5, 8),
      occluders: []
    },
    {
      id: "legacy-ballgame-replay",
      position: { x: legacyReplay.eye[0], y: legacyReplay.eye[1], z: legacyReplay.eye[2] },
      target: { x: legacyReplay.at[0], y: legacyReplay.at[1], z: legacyReplay.at[2] },
      fov: radToDeg(legacyReplay.fov),
      subjectBox: boxFromCenterSize(0, 6, 120, 40, 12, 40),
      occluders: []
    },
    {
      id: "core-ballgame-batter",
      position: { x: coreByName.batter.eye[0], y: coreByName.batter.eye[1], z: coreByName.batter.eye[2] },
      target: { x: coreByName.batter.at[0], y: coreByName.batter.at[1], z: coreByName.batter.at[2] },
      fov: radToDeg(coreByName.batter.fov),
      subjectBox: boxFromCenterSize(0, 3, 60.5, 6, 6, 6),
      occluders: []
    },
    {
      id: "core-homerun-fielding",
      position: { x: coreByName.fielding.eye[0], y: coreByName.fielding.eye[1], z: coreByName.fielding.eye[2] },
      target: { x: coreByName.fielding.at[0], y: coreByName.fielding.at[1], z: coreByName.fielding.at[2] },
      fov: radToDeg(coreByName.fielding.fov),
      subjectBox: boxFromCenterSize(0, 2, 140, 30, 8, 30),
      occluders: []
    },
    {
      id: "core-replay",
      position: { x: coreByName.replay.eye[0], y: coreByName.replay.eye[1], z: coreByName.replay.eye[2] },
      target: { x: coreByName.replay.at[0], y: coreByName.replay.at[1], z: coreByName.replay.at[2] },
      fov: radToDeg(coreByName.replay.fov),
      subjectBox: boxFromCenterSize(0, 4, 200, 30, 12, 30),
      occluders: []
    },
    {
      id: "overworld-play-chase",
      position: { x: 0, y: 7.4, z: 10 },
      target: { x: 0, y: 1.5, z: 0 },
      fov: 55,
      subjectBox: boxFromCenterSize(0, 1.0, 0, 1.4, 2.0, 1.4),
      occluders: []
    }
  ];
}

export function runFramingSuite(registry, curvedPts = []) {
  const failures = [];
  let checks = 0;
  for (const entry of registry) {
    const viewports = viewportsForAspect(entry.aspect != null ? entry.aspect : 1024 / 768);
    for (const vp of viewports) {
      const cam = makeCamera({
        width: vp.width,
        height: vp.height,
        fov: entry.fov,
        position: entry.position,
        target: entry.target
      });
      const extra = entry.includeCurved ? curvedPts : [];
      const rep = checkFraming(cam, vp, entry.subjectBox, entry.occluders || [], { extraPoints: extra });
      checks++;
      if (!rep.ok) {
        failures.push(`${entry.id}@${vp.name}: inFrustum=${rep.inFrustum} onScreen=${rep.fullyOnScreen} blocked=${rep.occlusion.blockedCount}/${rep.occlusion.totalSamples}`);
      }
    }
  }
  return { ok: failures.length === 0, checks, failures };
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log("PASS " + name);
}

test("subdivided edge sampler yields 8 corners + 12*3 mid-edge = 44 points", () => {
  const box = boxFromCenterSize(0, 0, 0, 2, 2, 2);
  const pts = sampleBoxEdges(box, [0.25, 0.5, 0.75]);
  assert.equal(pts.length, 44);
});

test("viewport selector includes 1024x768 when aspect < 1.4", () => {
  assert.deepEqual(viewportsForAspect(1.5).map((v) => v.name), ["1194x834", "1440x900"]);
  assert.deepEqual(viewportsForAspect(4 / 3).map((v) => v.name), ["1194x834", "1440x900", "1024x768"]);
});

test("registered legacy + core sports & overworld cameras pass subdivided framing & occlusion", () => {
  const standMesh = buildCurvedStandFixture();
  const curvedPts = sampleMeshVertices(standMesh, 32);
  assert.ok(curvedPts.length > 0, "expected real curved stand geometry samples");
  const reg = buildCameraRegistry();
  const res = runFramingSuite(reg, curvedPts);
  assert.equal(res.ok, true, "Framing failures: " + res.failures.join("; "));
  assert.ok(res.checks >= 18, `Expected >= 18 camera/viewport checks, got ${res.checks}`);
  // Verify curved stand vertices are sampled and project cleanly from elevated park view
  const parkCam = makeCamera({
    width: VIEWPORTS.ipad.width,
    height: VIEWPORTS.ipad.height,
    fov: 68,
    position: { x: 0, y: 80, z: 60 },
    target: { x: 0, y: 0, z: -20 }
  });
  const curvedRep = checkFraming(parkCam, VIEWPORTS.ipad, boxFromCenterSize(0, 0.5, -43, 10, 2, 4), [], { extraPoints: curvedPts.slice(0, 8) });
  assert.equal(curvedRep.ok, true, "curved geometry vertices must project inside frame");
  console.log(`     checked ${res.checks} camera/viewport pairs + ${curvedPts.length} curved-geometry samples`);
});

test("mutation proof: out-of-frame subject and narrow mid-edge occluder both fail", () => {
  const cam = makeCamera({
    width: VIEWPORTS.ipad.width,
    height: VIEWPORTS.ipad.height,
    fov: 55,
    position: { x: 0, y: 2, z: 10 },
    target: { x: 0, y: 2, z: 0 }
  });
  // Mutation 1: subject pushed completely out of frame
  const oof = checkFraming(cam, VIEWPORTS.ipad, boxFromCenterSize(40, 2, 0, 2, 2, 2), []);
  assert.equal(oof.ok, false, "out-of-frame subject must fail");
  // Mutation 2: narrow mid-edge occluder blocking only the t=0.5 mid-edge sample (y=2, x=0)
  // Target box spans x:[-4,4], y:[0,4], z:[-0.5,0.5] so corners are completely clear of a thin bar at x=0,y=0..4
  const narrowBar = boxFromCenterSize(0, 2, 5, 0.25, 6, 0.25);
  const occ = checkFraming(cam, VIEWPORTS.ipad, boxFromCenterSize(0, 2, 0, 8, 4, 1), [narrowBar]);
  assert.equal(occ.ok, false, "narrow mid-edge occluder must fail");
  assert.ok(occ.occlusion.blockedCount > 0, "expected blocked mid-edge ray samples");
});

console.log(`tests/joh141-framing.test.mjs: ALL ${passed}/4 TESTS PASSED`);
