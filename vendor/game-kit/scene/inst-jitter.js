// game-kit scene/inst-jitter.js (0.3.0) — +-6% brightness variation per instance (setColorAt), so repeated trees, houses and rocks
// read as individuals. Deterministic (a hash of the index; no random stream is touched, so no layout moves) and free at run time.
// Moved from American Beginnings RPG v4.0 world/inst-jitter.js in ABRPG v4.1.0. Plain ES module; 'three' from the import map.
import * as THREE from 'three';
const C = new THREE.Color();
export function jitterInst(m, amp = 0.06) {
  if (!m || !m.isInstancedMesh) return m;
  for (let i = 0; i < m.count; i++) { const h = Math.imul(i + 1, 2654435761) >>> 0, f = (h % 1000) / 1000; C.setScalar(1 + (f - 0.5) * 2 * amp); m.setColorAt(i, C); }
  if (m.instanceColor) m.instanceColor.needsUpdate = true; return m;
}
