/* Node unit tests for prop-kit.js hardening (JOH-68).
   Runs directly against the repo's bundled Three.js r186 (no mocks). */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import * as THREE from "../vendor/three/three.module.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

const warnings = [];
const sandbox = {
  window: { THREE },
  THREE,
  Float32Array,
  Uint16Array,
  Uint32Array,
  Math,
  Object,
  Array,
  String,
  Number,
  Boolean,
  Map,
  Set,
  RangeError,
  TypeError,
  Error,
  isFinite,
  parseInt,
  console: {
    warn: (m) => warnings.push(String(m)),
    error: () => {},
    log: () => {}
  }
};
vm.createContext(sandbox);
const src = fs.readFileSync(path.join(repoRoot, "prop-kit.js"), "utf8");
vm.runInContext(src, sandbox);
const PK = sandbox.window.PropKit;

function countWinding(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.getAttribute("position");
  g.computeBoundingBox();
  const center = new THREE.Vector3();
  g.boundingBox.getCenter(center);
  let outward = 0, inward = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const ab = new THREE.Vector3(), ac = new THREE.Vector3(), n = new THREE.Vector3();
  const triCenter = new THREE.Vector3(), toTri = new THREE.Vector3();
  for (let i = 0; i + 2 < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    n.crossVectors(ab, ac);
    if (n.lengthSq() <= 1e-18) continue;
    triCenter.copy(a).add(b).add(c).multiplyScalar(1 / 3);
    toTri.subVectors(triCenter, center);
    if (n.dot(toTri) >= 0) outward++;
    else inward++;
  }
  return { outward, inward };
}

// 0. Frozen exports
assert.equal(Object.isFrozen(PK), true, "PropKit must be frozen");
assert.equal(Object.isFrozen(PK.PALETTE), true, "PropKit.PALETTE must be frozen");
assert.deepEqual(
  Object.keys(PK).sort(),
  ["PALETTE", "boxProjectUV", "cBox", "createLinerGeo", "createLinerMesh", "createMerger", "mergeGeometries", "paintVertexColor"].sort()
);

// 1. Negative-determinant winding flip (sx = -1)
const negMerger = PK.createMerger();
negMerger.add(PK.cBox(2, 1, 0.5, 0.04), { sx: -1, sy: 1, sz: 1 }, PK.PALETTE.woodWarm, "neg");
const negBuilt = negMerger.build();
assert.equal(negBuilt.meshes.length, 1);
const negWinding = countWinding(negBuilt.meshes[0].geometry);
assert.equal(negWinding.outward, 28, "sx=-1 cBox should have 28 outward tris");
assert.equal(negWinding.inward, 0, "sx=-1 cBox should have 0 inward tris");
negMerger.dispose(true);

// 2. Object3D matrixWorld preserves parent group transform
const parent = new THREE.Group();
parent.position.set(10, 2, -3);
const child = new THREE.Mesh(PK.cBox(1, 1, 1), new THREE.MeshBasicMaterial());
child.position.set(1, 0, 0);
parent.add(child);
const objMerger = PK.createMerger();
objMerger.add(child.geometry, child, PK.PALETTE.stoneCream, "obj");
const objBuilt = objMerger.build();
objBuilt.meshes[0].geometry.computeBoundingBox();
const objCenter = new THREE.Vector3();
objBuilt.meshes[0].geometry.boundingBox.getCenter(objCenter);
assert.ok(Math.abs(objCenter.x - 11) < 1e-4, `expected world x=11, got ${objCenter.x}`);
assert.ok(Math.abs(objCenter.y - 2) < 1e-4, `expected world y=2, got ${objCenter.y}`);
assert.ok(Math.abs(objCenter.z + 3) < 1e-4, `expected world z=-3, got ${objCenter.z}`);
objMerger.dispose(true);

// 3. mergeGeometries fills missing vertex colors with white; InstancedMesh skipped; materialFactory validated
const colored = PK.paintVertexColor(PK.cBox(1, 1, 1), PK.PALETTE.woodWarm, { gradient: false });
const uncolored = PK.cBox(1, 1, 1);
uncolored.deleteAttribute("color");
const mixed = PK.mergeGeometries([colored, uncolored]);
const colAttr = mixed.getAttribute("color");
assert.ok(colAttr, "color attribute must be preserved when at least one geometry has colors");
const offset = colored.getAttribute("position").count;
assert.equal(colAttr.getX(offset), 1, "missing color R filled with white");
assert.equal(colAttr.getY(offset), 1, "missing color G filled with white");
assert.equal(colAttr.getZ(offset), 1, "missing color B filled with white");

const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 2);
const instMerger = PK.createMerger();
instMerger.add(inst, null, PK.PALETTE.brass, "inst");
assert.equal(instMerger.getState().inputParts, 0, "InstancedMesh must be skipped");

const mfMerger = PK.createMerger();
mfMerger.add(PK.cBox(1, 1, 1), null, PK.PALETTE.brass, "mf");
assert.throws(() => mfMerger.build("not-a-fn"), TypeError);
assert.throws(() => mfMerger.build(() => [new THREE.MeshBasicMaterial()]), TypeError);
mfMerger.dispose(true);

// 4. Thickness-scaled default bevel + NaN/undefined/negative validation
const thin = PK.cBox(0.04, 1, 0.04); // minDim=0.04 -> default 0.15 * 0.04 = 0.006
assert.ok(Math.abs(thin.userData.bevel - 0.006) < 1e-6, `expected thin bevel 0.006, got ${thin.userData.bevel}`);
const thick = PK.cBox(2, 2, 2); // minDim=2 -> clamped to 0.012
assert.ok(Math.abs(thick.userData.bevel - 0.012) < 1e-6, `expected thick bevel 0.012, got ${thick.userData.bevel}`);
assert.throws(() => PK.cBox(NaN, 1, 1), RangeError);
assert.throws(() => PK.cBox(undefined, 1, 1), RangeError);
assert.throws(() => PK.cBox(1, -2, 1), RangeError);
assert.throws(() => PK.cBox(1, 0, 1), RangeError);
assert.throws(() => PK.cBox(1, 1, 1, -0.1), RangeError);

// 5. #2c2219 liner inset + polygonOffset
const liner = PK.createLinerMesh(1.5, 2.2, 0.08);
assert.equal(liner.material.color.getHex(), 0x2c2219);
assert.equal(liner.material.polygonOffset, true);
assert.equal(liner.material.polygonOffsetFactor, 1);
assert.equal(liner.material.polygonOffsetUnits, 1);
assert.equal(liner.geometry.userData.inset, 0.002);
liner.geometry.computeBoundingBox();
const linerW = liner.geometry.boundingBox.max.x - liner.geometry.boundingBox.min.x;
assert.ok(Math.abs(linerW - 1.496) < 1e-4, `expected inset width 1.496, got ${linerW}`);
assert.throws(() => PK.createLinerMesh(1, 1, 0.08, { material: [new THREE.MeshBasicMaterial()] }), TypeError);

// 7. boxProjectUV helper
const uvGeo = PK.cBox(2, 1, 0.5, 0.04);
uvGeo.deleteAttribute("uv");
PK.boxProjectUV(uvGeo, 0.5);
const uvAttr = uvGeo.getAttribute("uv");
assert.ok(uvAttr && uvAttr.count === uvGeo.getAttribute("position").count, "boxProjectUV must emit uv attribute");

// 8. Empty-input & zero-area guards
assert.equal(PK.mergeGeometries([]), null);
assert.equal(PK.mergeGeometries(null), null);
const emptyMerger = PK.createMerger();
const emptyBuilt = emptyMerger.build();
assert.equal(emptyBuilt.meshes.length, 0);
assert.equal(emptyBuilt.stats.inputParts, 0);

const degenGeo = new THREE.BufferGeometry();
degenGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([
  0, 0, 0,  0, 0, 0,  0, 0, 0, // zero-area tri
  0, 0, 0,  1, 0, 0,  0, 1, 0  // valid tri
]), 3));
const degenMerger = PK.createMerger();
degenMerger.add(degenGeo, null, PK.PALETTE.stoneWarm, "dg");
const degenBuilt = degenMerger.build();
assert.equal(degenBuilt.stats.skippedZeroArea, 1);
assert.equal(degenBuilt.stats.totalTris, 1);
degenMerger.dispose(true);

// 9. Verified dispose() clears all internal caches & built refs
const dispMerger = PK.createMerger({ cellSize: 20 });
for (let i = 0; i < 4; i++) dispMerger.add(PK.cBox(0.5, 0.5, 0.5), { x: i * 10, y: 0, z: 0 }, PK.PALETTE.woodWarm, "d");
dispMerger.build();
assert.equal(dispMerger.getState().inputParts, 4);
assert.equal(dispMerger.getState().builtRefs, 2);
dispMerger.dispose(true);
assert.equal(JSON.stringify(dispMerger.getState()), JSON.stringify({ inputParts: 0, buckets: 0, builtRefs: 0, skippedZeroArea: 0 }));

assert.ok(warnings.length >= 3, "expected warnings for empty inputs and skipped InstancedMesh");

// 10. boxProjectUV actually runs and differs from unprojected UVs across mirrored/scaled Object3D (JOH-40 R2)
const mParent = new THREE.Group();
mParent.scale.set(-1, 2, 1);
const mChild = new THREE.Mesh(PK.cBox(1, 0.5, 0.5, 0.02), new THREE.MeshBasicMaterial());
mChild.position.set(2, 1, -1);
mParent.add(mChild);

const uvMerger = PK.createMerger({ boxUVScale: 0.5 });
uvMerger.add(mChild.geometry, mChild, PK.PALETTE.woodWarm, "uv");
const uvBuilt = uvMerger.build();
const mUv = uvBuilt.meshes[0].geometry.getAttribute("uv");

const rawMerger = PK.createMerger();
rawMerger.add(mChild.geometry, mChild, PK.PALETTE.woodWarm, "uv");
const rawBuilt = rawMerger.build();
const rUv = rawBuilt.meshes[0].geometry.getAttribute("uv");

assert.ok(mUv && mUv.count > 0, "mirrored Object3D must emit uv attribute");
assert.equal(uvBuilt.stats.skippedZeroArea, 0, "mirrored cBox should have 0 zero-area triangles");
let uvDiffs = 0;
for (let i = 0; i < mUv.count; i++) {
  assert.equal(Number.isFinite(mUv.getX(i)), true, "UV X must be finite");
  assert.equal(Number.isFinite(mUv.getY(i)), true, "UV Y must be finite");
  if (Math.abs(mUv.getX(i) - rUv.getX(i)) > 1e-4 || Math.abs(mUv.getY(i) - rUv.getY(i)) > 1e-4) uvDiffs++;
}
assert.ok(uvDiffs > 0, "boxProjectUV with boxUVScale=0.5 must produce UVs differing from unprojected cBox UVs");
rawMerger.dispose(true);

const mw = countWinding(uvBuilt.meshes[0].geometry);
assert.equal(mw.outward, 28, "mirrored Object3D cBox should have 28 outward tris");
assert.equal(mw.inward, 0, "mirrored Object3D cBox should have 0 inward tris");

// 11. Dispose spy verifies every built geometry returns to baseline (JOH-40)
let disposedGeos = 0;
const origDispose = uvBuilt.meshes[0].geometry.dispose.bind(uvBuilt.meshes[0].geometry);
uvBuilt.meshes[0].geometry.dispose = () => { disposedGeos++; origDispose(); };
uvMerger.dispose(true);
assert.equal(disposedGeos, 1, "dispose(true) must dispose built merged geometry");

// 12. Single-box merger output sanity (real room renderer.info budget enforced in tests/qa-gate-phase3.mjs)
assert.equal(uvBuilt.stats.buckets, 1, "single mirrored cBox should merge into 1 bucket");
assert.equal(uvBuilt.stats.totalTris, 28, "single mirrored cBox should have 28 triangles");

// 13. materialFactory throw leak guard disposes earlier geometries/materials and keeps builtRefs clean (JOH-40 R2)
const leakMerger = PK.createMerger({ cellSize: 10 });
leakMerger.add(PK.cBox(1, 1, 1), { x: 0, y: 0, z: 0 }, PK.PALETTE.woodWarm, "b1");
leakMerger.add(PK.cBox(1, 1, 1), { x: 25, y: 0, z: 0 }, PK.PALETTE.stoneWarm, "b2");
let geoDisposed = 0;
let matDisposed = 0;
const origGeoDispose = THREE.BufferGeometry.prototype.dispose;
THREE.BufferGeometry.prototype.dispose = function () { geoDisposed++; return origGeoDispose.apply(this, arguments); };
try {
  let callCount = 0;
  assert.throws(() => leakMerger.build(() => {
    callCount++;
    if (callCount === 2) throw new Error("boom-bucket-2");
    const m = new THREE.MeshBasicMaterial();
    const origMatDispose = m.dispose.bind(m);
    m.dispose = () => { matDisposed++; origMatDispose(); };
    return m;
  }), /boom-bucket-2/);
} finally {
  THREE.BufferGeometry.prototype.dispose = origGeoDispose;
}
assert.equal(geoDisposed, 2, "materialFactory throw on bucket 2 must dispose both merged geometries");
assert.equal(matDisposed, 1, "materialFactory throw on bucket 2 must dispose bucket 1 material");
assert.equal(leakMerger.getState().builtRefs, 0, "builtRefs must remain 0 after failed build");
leakMerger.dispose(true);

console.log("tests/prop-kit.test.mjs: ALL 13 HARDENING & QA CHECKS PASSED (" + warnings.length + " guarded warnings)");
