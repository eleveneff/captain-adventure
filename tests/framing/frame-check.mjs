/**
 * Zero-browser camera framing & ray-occlusion math for Captain Adventure.
 * Adapted from Princess Explorer tests/framing/frame-check.mjs, using the
 * bundled vendor/three/three.module.js (r186) directly.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "../../vendor/three/three.module.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, "..", "..");
export { THREE };

export const VIEWPORTS = Object.freeze({
  ipad: Object.freeze({ name: "1194x834", width: 1194, height: 834 }),
  desktop: Object.freeze({ name: "1440x900", width: 1440, height: 900 }),
  ipad4x3: Object.freeze({ name: "1024x768", width: 1024, height: 768 })
});

export function viewportsForAspect(aspect) {
  const list = [VIEWPORTS.ipad, VIEWPORTS.desktop];
  if (typeof aspect === "number" && aspect < 1.4) list.push(VIEWPORTS.ipad4x3);
  return list;
}

export function makeCamera(opts, T = THREE) {
  const width = opts.width;
  const height = opts.height;
  const fov = opts.fov == null ? 55 : opts.fov;
  const near = opts.near == null ? 0.1 : opts.near;
  const far = opts.far == null ? 1000 : opts.far;
  const cam = new T.PerspectiveCamera(fov, width / height, near, far);
  const pos = opts.position;
  const target = opts.target;
  cam.position.set(pos.x, pos.y, pos.z);
  cam.up.set(0, 1, 0);
  cam.lookAt(target.x, target.y, target.z);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
  return cam;
}

export function boxFromCenterSize(cx, cy, cz, sx, sy, sz, T = THREE) {
  const hx = sx / 2, hy = sy / 2, hz = sz / 2;
  return new T.Box3(
    new T.Vector3(cx - hx, cy - hy, cz - hz),
    new T.Vector3(cx + hx, cy + hy, cz + hz)
  );
}

function ndcToScreen(ndcX, ndcY, width, height) {
  return {
    x: (ndcX * 0.5 + 0.5) * width,
    y: (1 - (ndcY * 0.5 + 0.5)) * height
  };
}

function boxCorners(box, T = THREE) {
  const { min, max } = box;
  const pts = [];
  for (const x of [min.x, max.x]) {
    for (const y of [min.y, max.y]) {
      for (const z of [min.z, max.z]) pts.push(new T.Vector3(x, y, z));
    }
  }
  return pts;
}

/**
 * 8 corners + 12 edges subdivided at t = 0.25, 0.5, 0.75.
 */
export function sampleBoxEdges(box, ts = [0.25, 0.5, 0.75], T = THREE) {
  const { min, max } = box;
  const corners = [
    [min.x, min.y, min.z], [max.x, min.y, min.z],
    [min.x, max.y, min.z], [max.x, max.y, min.z],
    [min.x, min.y, max.z], [max.x, min.y, max.z],
    [min.x, max.y, max.z], [max.x, max.y, max.z]
  ];
  const edges = [
    [0, 1], [2, 3], [4, 5], [6, 7],
    [0, 2], [1, 3], [4, 6], [5, 7],
    [0, 4], [1, 5], [2, 6], [3, 7]
  ];
  const pts = corners.map((c) => new T.Vector3(c[0], c[1], c[2]));
  for (const [ia, ib] of edges) {
    const a = corners[ia], b = corners[ib];
    for (const t of ts) {
      pts.push(new T.Vector3(
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t
      ));
    }
  }
  return pts;
}

/**
 * Sample real vertices and edge midpoints from a curved mesh geometry in world space.
 */
export function sampleMeshVertices(mesh, maxSamples = 64, T = THREE) {
  if (!mesh || !mesh.geometry || !mesh.geometry.attributes || !mesh.geometry.attributes.position) return [];
  mesh.updateMatrixWorld(true);
  const pos = mesh.geometry.attributes.position;
  const count = pos.count || 0;
  if (count <= 0) return [];
  const step = Math.max(1, Math.floor(count / maxSamples));
  const out = [];
  for (let i = 0; i < count; i += step) {
    const v = new T.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i));
    if (mesh.matrixWorld) v.applyMatrix4(mesh.matrixWorld);
    out.push(v);
  }
  // Sample midpoints of a subset of indexed edges if available
  const idx = mesh.geometry.index;
  if (idx && idx.count >= 3) {
    const triCount = Math.floor(idx.count / 3);
    const triStep = Math.max(1, Math.floor(triCount / 16));
    for (let t = 0; t < triCount; t += triStep) {
      const i0 = idx.getX(t * 3), i1 = idx.getX(t * 3 + 1);
      const a = new T.Vector3(pos.getX(i0), pos.getY(i0), pos.getZ(i0));
      const b = new T.Vector3(pos.getX(i1), pos.getY(i1), pos.getZ(i1));
      const mid = a.add(b).multiplyScalar(0.5);
      if (mesh.matrixWorld) mid.applyMatrix4(mesh.matrixWorld);
      out.push(mid);
    }
  }
  return out;
}

function cameraSpaceZ(camera, point) {
  return point.clone().applyMatrix4(camera.matrixWorldInverse).z;
}

export function projectPoints(points, camera, viewport) {
  const { width, height } = viewport;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  let anyInFront = false;
  let allInFront = true;
  const projected = [];
  for (const pt of points) {
    const camZ = cameraSpaceZ(camera, pt);
    const ndc = pt.clone().project(camera);
    const screen = ndcToScreen(ndc.x, ndc.y, width, height);
    projected.push({ ndc, screen, camZ });
    if (camZ < -camera.near) {
      anyInFront = true;
      minX = Math.min(minX, screen.x);
      minY = Math.min(minY, screen.y);
      maxX = Math.max(maxX, screen.x);
      maxY = Math.max(maxY, screen.y);
    } else {
      allInFront = false;
    }
  }
  const rect = anyInFront
    ? { x: minX, y: minY, w: Math.max(0, maxX - minX), h: Math.max(0, maxY - minY), maxX, maxY }
    : { x: 0, y: 0, w: 0, h: 0, maxX: 0, maxY: 0 };
  return { rect, projected, behind: !anyInFront, allInFront };
}

export function projectBox(box, camera, viewport, T = THREE) {
  const corners = boxCorners(box, T);
  const edgePts = sampleBoxEdges(box, [0.25, 0.5, 0.75], T);
  const cornerProj = projectPoints(corners, camera, viewport);
  const edgeProj = projectPoints(edgePts, camera, viewport);
  const frustum = new T.Frustum();
  const projScreen = new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  frustum.setFromProjectionMatrix(projScreen);
  return {
    rect: cornerProj.rect,
    projected: cornerProj.projected,
    edgePoints: edgeProj.projected,
    behind: cornerProj.behind,
    inFrustum: frustum.intersectsBox(box)
  };
}

export function fullyOnScreen(projection, viewport, marginPx = 8) {
  if (!projection || projection.behind) return false;
  const { width, height } = viewport;
  const list = projection.edgePoints || projection.projected;
  for (const p of list) {
    if (p.camZ >= -0.1) return false;
    if (p.screen.x < marginPx || p.screen.x > width - marginPx) return false;
    if (p.screen.y < marginPx || p.screen.y > height - marginPx) return false;
  }
  return true;
}

function rayAABB(orig, dir, box) {
  const o = [orig.x, orig.y, orig.z];
  const d = [dir.x, dir.y, dir.z];
  const lo = [box.min.x, box.min.y, box.min.z];
  const hi = [box.max.x, box.max.y, box.max.z];
  let tmin = -Infinity, tmax = Infinity;
  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]) < 1e-9) {
      if (o[a] < lo[a] || o[a] > hi[a]) return null;
    } else {
      let t1 = (lo[a] - o[a]) / d[a];
      let t2 = (hi[a] - o[a]) / d[a];
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }
  return tmax >= 0 ? Math.max(0, tmin) : null;
}

export function checkRayOcclusion(camera, targetBox, occluderBoxes = [], opts = {}, T = THREE) {
  const pts = sampleBoxEdges(targetBox, opts.ts || [0.25, 0.5, 0.75], T);
  if (Array.isArray(opts.extraPoints)) pts.push(...opts.extraPoints);
  const blocked = [];
  for (let i = 0; i < pts.length; i++) {
    const pt = pts[i];
    const dir = pt.clone().sub(camera.position);
    const dist = dir.length();
    if (dist < 1e-6) continue;
    dir.divideScalar(dist);
    for (let j = 0; j < occluderBoxes.length; j++) {
      const tHit = rayAABB(camera.position, dir, occluderBoxes[j]);
      if (tHit !== null && tHit < dist - 1e-3) {
        blocked.push({ sampleIndex: i, occluderIndex: j, tHit, dist });
        break;
      }
    }
  }
  return {
    ok: blocked.length === 0,
    totalSamples: pts.length,
    blockedCount: blocked.length,
    blocked
  };
}

export function checkFraming(camera, viewport, targetBox, occluderBoxes = [], opts = {}, T = THREE) {
  const marginPx = opts.marginPx == null ? Math.round(Math.min(viewport.width, viewport.height) * 0.015) : opts.marginPx;
  const target = projectBox(targetBox, camera, viewport, T);
  const extraPoints = Array.isArray(opts.extraPoints) ? opts.extraPoints : [];
  const extraProj = extraPoints.length ? projectPoints(extraPoints, camera, viewport) : null;
  const extraOk = !extraProj || (!extraProj.behind && extraProj.projected.every((p) => (
    p.camZ < -0.1 &&
    p.screen.x >= marginPx && p.screen.x <= viewport.width - marginPx &&
    p.screen.y >= marginPx && p.screen.y <= viewport.height - marginPx
  )));
  const occlusion = checkRayOcclusion(camera, targetBox, occluderBoxes, { ts: [0.25, 0.5, 0.75], extraPoints }, T);
  return {
    viewport: viewport.name || `${viewport.width}x${viewport.height}`,
    marginPx,
    inFrustum: target.inFrustum,
    fullyOnScreen: fullyOnScreen(target, viewport, marginPx) && extraOk,
    occlusion,
    ok: target.inFrustum && fullyOnScreen(target, viewport, marginPx) && extraOk && occlusion.ok
  };
}
