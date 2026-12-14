// game-kit minigame/clutter.js (0.3.0) — vertex-coloured toon prop helpers and instanced ground clutter, moved from American
// Beginnings RPG v4.1.0 (world/minigames/lib.js, mini-game kit v1.1/v1.2). Plain ES module, no build; 'three' and
// 'three/addons/' come from the page's import map. Games vendor a read-only copy.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/BufferGeometryUtils.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

// colour every vertex of geo (non-indexed so faces get their own shade) with a little jitter for the hand-painted look
export function vc(geo, color, jitter = 0.06, rnd = Math.random) {
  const g = geo.index ? geo.toNonIndexed() : geo; if (g !== geo) geo.dispose();
  const n = g.attributes.position.count, col = new Float32Array(n * 3), c = new THREE.Color(color), t = new THREE.Color();
  for (let i = 0; i < n; i += 3) { const j = 1 + (rnd() - 0.5) * 2 * jitter; t.setRGB(clamp(c.r * j, 0, 1), clamp(c.g * j, 0, 1), clamp(c.b * j, 0, 1)); for (let k = 0; k < 3 && i + k < n; k++) col.set([t.r, t.g, t.b], (i + k) * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); if (g.attributes.uv) g.deleteAttribute('uv'); return g;
}
// P(geo, colour, position, rotation, scale) → a coloured, transformed geometry ready to merge
export function P(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, jitter = 0.06) {
  const g = vc(geo, color, jitter); const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  g.applyMatrix4(m); return g;
}
// merge a list of coloured geometries into one (the parts are disposed)
export function M(list) { const g = mergeGeometries(list.map(x => x.index ? x.toNonIndexed() : x), false); for (const x of list) x.dispose(); g.computeVertexNormals(); return g; }

// Instanced ground clutter (grass tufts, flowers, pebbles). One draw call per call; every instance gets +-jitter brightness via
// setColorAt; unused slots are parked at y=-100 (never scaled to 0). ok(x, z) keeps clutter off paths and the playfield; y may be a
// number or (x, z) => height. mat should be a vertex-colour material (ABRPG passes its shared Lambert). Rule: no clutter in runner or water games.
export function scatter(parent, mat, { geo, n = 60, box = [-10, 10, -10, 10], rnd = Math.random, ok = null, y = 0, scale = [0.8, 1.3], jitter = 0.06, cast = false } = {}) {
  const m = new THREE.InstancedMesh(geo, mat, n), o = new THREE.Object3D(), c = new THREE.Color(); let k = 0;
  for (let t = 0; t < n * 5 && k < n; t++) { const x = lerp(box[0], box[1], rnd()), z = lerp(box[2], box[3], rnd()); if (ok && !ok(x, z)) continue;
    o.position.set(x, typeof y === 'function' ? y(x, z) : y, z); o.rotation.set((rnd() - 0.5) * 0.25, rnd() * 6.283, (rnd() - 0.5) * 0.25); o.scale.setScalar(lerp(scale[0], scale[1], rnd())); o.updateMatrix();
    m.setMatrixAt(k, o.matrix); c.setScalar(1 + (rnd() - 0.5) * 2 * jitter); m.setColorAt(k, c); k++; }
  for (; k < n; k++) { o.position.set(0, -100, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1); o.updateMatrix(); m.setMatrixAt(k, o.matrix); m.setColorAt(k, c.setScalar(1)); }
  m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.castShadow = cast; m.receiveShadow = false; m.frustumCulled = false; m.userData.noMerge = true; parent.add(m); return m;
}
// a small tuft of grass / reeds / snow-grass: five crossed blades in two tones, ~40 triangles (use with scatter)
export function tuftGeo(base = '#4a6a34', tip = '#7aa04a', h = 0.42) {
  const l = [];
  for (let i = 0; i < 5; i++) { const a = i * 1.26, r = 0.05 + (i % 2) * 0.04, k = 0.75 + (i % 3) * 0.17;
    l.push(P(new THREE.ConeGeometry(0.045, h * k, 3), i % 2 ? base : tip, Math.cos(a) * r, h * k / 2, Math.sin(a) * r, Math.sin(a) * 0.18, a, -Math.cos(a) * 0.18, 1, 1, 0.6, 0.1)); }
  return M(l);
}
// a rounded boulder: an icosphere pushed around by a cheap hash so it is lumpy, flat-bottomed and smooth-shaded (no faceting)
export function rockGeo(r = 0.6, color = '#7d7a74', seed = 1) {
  let g = new THREE.IcosahedronGeometry(r, 2); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const n = 1 + 0.16 * Math.sin(x * 5.1 + seed) * Math.cos(z * 4.3 + y * 2) + 0.07 * Math.sin((x + y + z) * 9); p.setXYZ(i, x * n, Math.max(y * n * 0.7, -r * 0.25), z * n); }
  g.computeVertexNormals(); return vc(g, color, 0.05);
}
