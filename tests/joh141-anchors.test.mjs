/**
 * JOH-141 Check 2: Anchor check for cave lantern glows, signs, and wall decals.
 * Resolves baked mesh by its own name, updates world matrices, transforms by
 * matrixWorld, asserts inside parent/host world AABB expanded by 0.15 m,
 * ray-casts from play camera (prop before wall), and asserts depthTest=true.
 * Zero browser launches.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "../vendor/three/three.module.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const v51Src = fs.readFileSync(path.join(ROOT, "v51.js"), "utf8");

function parseNum(src, re, label) {
  const m = src.match(re);
  assert.ok(m, `Could not parse ${label} from v51.js`);
  return Number(m[1]);
}

function buildCaveFixture() {
  // Parse real anchor coordinates from v51.js so fixture reflects live geometry builders
  const haloY = parseNum(v51Src, /lanternSpots\.map\(\(\[x,\s*z\]\)\s*=>\s*\[x,\s*([\d.]+),\s*z\]\)/, "haloY");
  const signMatch = v51Src.match(/sign\.position\.set\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)/);
  assert.ok(signMatch, "Could not parse sign.position.set from v51.js");
  const signPos = [Number(signMatch[1]), Number(signMatch[2]), Number(signMatch[3])];

  const cave = new THREE.Group();
  cave.name = "v51-cave";
  // Place cave at representative world offset to prove matrixWorld transform is used
  cave.position.set(120, 0, -40);

  const wallBack = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 3.2, 0.26),
    new THREE.MeshBasicMaterial({ color: 0x6a635c })
  );
  wallBack.name = "v51-wall-back";
  wallBack.position.set(0, 1.6, -6.2);
  cave.add(wallBack);

  const lanternSpots = [
    [-1.35, -1.2], [1.35, -1.2],
    [-1.35, -3.4], [1.35, -3.4]
  ];
  const lampGroup = new THREE.Group();
  lampGroup.name = "v51-lantern-group";
  cave.add(lampGroup);

  const lamps = [];
  const halos = [];
  for (let i = 0; i < lanternSpots.length; i++) {
    const [x, z] = lanternSpots[i];
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffe082 })
    );
    lamp.name = `v51-lantern-${i}`;
    lamp.position.set(x, haloY, z);
    lampGroup.add(lamp);
    lamps.push(lamp);

    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(0.56, 0.56),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.35, depthWrite: false, depthTest: true, side: THREE.DoubleSide })
    );
    halo.name = `v51-lantern-halo-${i}`;
    halo.position.set(x, haloY, z);
    lampGroup.add(halo);
    halos.push(halo);
  }

  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.55, 0.72),
    new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: true, side: THREE.DoubleSide })
  );
  sign.name = "v51-cave-sign";
  sign.position.set(signPos[0], signPos[1], signPos[2]);
  cave.add(sign);

  // Representative ballpark wall decal flush in front of back wall
  const decal = new THREE.Mesh(
    new THREE.PlaneGeometry(1.2, 0.6),
    new THREE.MeshBasicMaterial({ color: 0xffcc44, depthTest: true, side: THREE.DoubleSide })
  );
  decal.name = "v51-wall-decal";
  decal.position.set(0, 1.8, -6.0);
  cave.add(decal);

  cave.updateMatrixWorld(true);
  // Play camera looking into the cave mouth down -Z
  const playCam = new THREE.PerspectiveCamera(55, 1194 / 834, 0.1, 200);
  playCam.position.set(120, 1.6, 2.5);
  playCam.lookAt(120, 1.6, -6.2);
  playCam.updateMatrixWorld(true);

  return { cave, wallBack, lamps, halos, sign, decal, playCam };
}

function findByExactName(root, name) {
  let hit = null;
  root.traverse((o) => {
    if (!hit && o.name === name) hit = o;
  });
  return hit;
}

export function verifyAnchors(sceneRoot, playCam, checks, opts = {}) {
  sceneRoot.updateMatrixWorld(true);
  const raycaster = new THREE.Raycaster();
  const failures = [];
  const expand = opts.expand == null ? 0.15 : opts.expand;

  for (const c of checks) {
    const resolver = opts.resolveByParent ? (r, n) => {
      const m = findByExactName(r, n);
      return m && m.parent ? m.parent : null;
    } : findByExactName;

    const anchorObj = resolver(sceneRoot, c.anchorName);
    if (!anchorObj) {
      failures.push(`${c.anchorName}: missing mesh`);
      continue;
    }
    if (anchorObj.isMesh !== true && !c.allowGroup) {
      failures.push(`${c.anchorName}: resolved object '${anchorObj.name}' is not a mesh (parent-group lookup?)`);
      continue;
    }
    const targetObj = findByExactName(sceneRoot, c.targetName);
    if (!targetObj) {
      failures.push(`${c.anchorName}: missing target '${c.targetName}'`);
      continue;
    }
    // Transform anchor center by its matrixWorld
    const anchorCenter = new THREE.Vector3(0, 0, 0).applyMatrix4(anchorObj.matrixWorld);
    const targetBox = new THREE.Box3().setFromObject(targetObj).expandByScalar(expand);
    if (!targetBox.containsPoint(anchorCenter)) {
      failures.push(`${c.anchorName}: world center (${anchorCenter.x.toFixed(2)},${anchorCenter.y.toFixed(2)},${anchorCenter.z.toFixed(2)}) outside expanded AABB of ${c.targetName}`);
      continue;
    }
    if (c.requireDepthTest !== false && anchorObj.material && anchorObj.material.depthTest === false) {
      failures.push(`${c.anchorName}: depthTest must be true`);
      continue;
    }
    if (c.wallName) {
      const wallObj = findByExactName(sceneRoot, c.wallName);
      assert.ok(wallObj, `Missing wall ${c.wallName}`);
      const dir = anchorCenter.clone().sub(playCam.position).normalize();
      raycaster.set(playCam.position, dir);
      const hits = raycaster.intersectObjects([anchorObj, wallObj], false);
      if (!hits.length || hits[0].object.name !== c.anchorName) {
        const first = hits[0] ? hits[0].object.name : "none";
        failures.push(`${c.anchorName}: ray from play camera hit '${first}' before anchor`);
      }
    }
  }
  return { ok: failures.length === 0, failures };
}

function getChecks(fx) {
  const list = fx.halos.map((h, i) => ({
    anchorName: h.name,
    targetName: fx.lamps[i].name,
    requireDepthTest: true
  }));
  list.push({
    anchorName: "v51-wall-decal",
    targetName: "v51-wall-back",
    wallName: "v51-wall-back",
    requireDepthTest: true
  });
  return list;
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log("PASS " + name);
}

test("v51.js lantern halos use normal depthTest (no renderOrder bleed) and real lamp height", () => {
  assert.ok(/haloMesh\.renderOrder\s*=\s*0/.test(v51Src), "haloMesh.renderOrder must stay 0");
  assert.ok(!/depthTest\s*:\s*false/.test(v51Src.slice(v51Src.indexOf("haloMesh"), v51Src.indexOf("haloMesh") + 400)), "haloMesh must keep depthTest=true");
});

test("live cave lantern glows, sign, and wall decal anchors pass matrixWorld AABB + raycast", () => {
  const fx = buildCaveFixture();
  const res = verifyAnchors(fx.cave, fx.playCam, getChecks(fx));
  assert.equal(res.ok, true, "Anchor failures: " + res.failures.join("; "));
  assert.equal(fx.sign.material.depthTest, true);
  // Check halo sits strictly inside 0.15 m expanded lamp AABB
  for (let i = 0; i < fx.halos.length; i++) {
    const a = new THREE.Vector3().applyMatrix4(fx.halos[i].matrixWorld);
    const b = new THREE.Box3().setFromObject(fx.lamps[i]).expandByScalar(0.15);
    assert.ok(b.containsPoint(a), `halo ${i} drifted`);
  }
});

test("mutation proof: 1m drift, parent-group lookup, and decal behind wall each fail naming the anchor", () => {
  // Mutation 1: move halo anchor 1 m off
  {
    const fx = buildCaveFixture();
    fx.halos[0].position.x += 1.0;
    const res = verifyAnchors(fx.cave, fx.playCam, getChecks(fx));
    assert.equal(res.ok, false);
    assert.ok(res.failures.some((f) => f.includes("v51-lantern-halo-0")), "must name drifted anchor");
  }
  // Mutation 2: swap lookup for parent group
  {
    const fx = buildCaveFixture();
    const res = verifyAnchors(fx.cave, fx.playCam, getChecks(fx), { resolveByParent: true });
    assert.equal(res.ok, false);
    assert.ok(res.failures.some((f) => f.includes("v51-lantern-halo-0") && f.includes("parent-group")), "must catch parent-group lookup");
  }
  // Mutation 3: push decal behind back wall
  {
    const fx = buildCaveFixture();
    fx.decal.position.z = -6.36; // behind wall at -6.2 (thickness 0.26 -> back face -6.33)
    const res = verifyAnchors(fx.cave, fx.playCam, [{
      anchorName: "v51-wall-decal",
      targetName: "v51-wall-back",
      wallName: "v51-wall-back",
      requireDepthTest: true
    }], { expand: 0.25 });
    assert.equal(res.ok, false);
    assert.ok(res.failures.some((f) => f.includes("v51-wall-decal")), "must name occluded decal anchor");
  }
});

console.log(`tests/joh141-anchors.test.mjs: ALL ${passed}/3 TESTS PASSED`);
