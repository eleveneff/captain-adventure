/**
 * Self-contained Gateway Arch builder for Three.js r160–r186 (no build step).
 * Uses the weighted catenary curve y(x) = H - A * (cosh(C * x / halfSpan) - 1)
 * with a true equilateral-triangle cross-section tapering toward the apex.
 * Budget: ~380 triangles, 2 draw calls (stainless steel arch + granite plaza plinth).
 *
 * @param {typeof import('three')} THREE
 * @param {import('three').Scene} [scene] - Optional scene to attach the returned Group to
 * @param {Object} [opts]
 * @param {number} [opts.span=26] - Total base width in world units (real arch 192m)
 * @param {number} [opts.height=26] - Total apex height in world units (real arch 192m)
 * @returns {import('three').Group}
 */
export function buildGatewayArch(THREE, scene, opts = {}) {
  const span = opts.span || 26;
  const height = opts.height || 26;
  const halfSpan = span * 0.5;

  const root = new THREE.Group();
  root.name = "gateway-arch";

  // Weighted catenary constants matching Saarinen's 630 ft x 630 ft proportions:
  // y(x) = H - A * (cosh(C * (x / halfSpan)) - 1), where A * (cosh(C) - 1) = H
  const C = 2.045;
  const A = height / (Math.cosh(C) - 1);

  const SEGS = 60;
  const pts = [];
  for (let i = 0; i <= SEGS; i++) {
    const t = -1 + (2 * i) / SEGS;
    const x = t * halfSpan;
    const y = Math.max(0, height - A * (Math.cosh(C * t) - 1));
    pts.push(new THREE.Vector3(x, y, 0));
  }

  // Precompute tangent & inward normal in the XY plane for each station
  const rings = [];
  for (let i = 0; i <= SEGS; i++) {
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(SEGS, i + 1)];
    const tan = new THREE.Vector3().subVectors(next, prev).normalize();
    // Perpendicular in XY plane pointing outward/upward
    const nXY = new THREE.Vector3(-tan.y, tan.x, 0).normalize();
    const binorm = new THREE.Vector3(0, 0, 1);

    // Equilateral triangle radius tapers from base (~1.45m at 26m scale) to apex (~0.52m)
    const hNorm = Math.max(0, Math.min(1, p.y / height));
    const r = (span / 26) * (1.42 - 0.90 * Math.pow(hNorm, 0.85));

    // 3 vertices of equilateral triangle:
    // v0 points inward (toward arch center), v1/v2 form the outer flat face
    const v0 = p.clone().addScaledVector(nXY, -r);
    const v1 = p.clone().addScaledVector(nXY, r * 0.55).addScaledVector(binorm, r * 0.866);
    const v2 = p.clone().addScaledVector(nXY, r * 0.55).addScaledVector(binorm, -r * 0.866);
    rings.push([v0, v1, v2]);
  }

  // Build non-indexed flat-faceted triangles so each of the 3 steel faces catches light crisply
  const positions = [];
  const colors = [];
  for (let i = 0; i < SEGS; i++) {
    const a = rings[i];
    const b = rings[i + 1];
    // Subtle height gradient along steel panels
    const shade = 0.88 + 0.12 * (pts[i].y / height);
    for (let f = 0; f < 3; f++) {
      const fNext = (f + 1) % 3;
      const a0 = a[f], a1 = a[fNext];
      const b0 = b[f], b1 = b[fNext];

      positions.push(
        a0.x, a0.y, a0.z,
        b0.x, b0.y, b0.z,
        b1.x, b1.y, b1.z,
        a0.x, a0.y, a0.z,
        b1.x, b1.y, b1.z,
        a1.x, a1.y, a1.z
      );
      for (let k = 0; k < 6; k++) {
        colors.push(shade, shade * 1.01, shade * 1.03);
      }
    }
  }

  const archGeo = new THREE.BufferGeometry();
  archGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  archGeo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  archGeo.computeVertexNormals();

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xe6ecf1,
    metalness: 0.35,
    roughness: 0.32,
    vertexColors: true,
    flatShading: true,
    envMapIntensity: 0.55,
    fog: true
  });

  const archMesh = new THREE.Mesh(archGeo, steelMat);
  archMesh.name = "gateway-arch-steel";
  archMesh.position.y = -0.3;
  archMesh.castShadow = true;
  archMesh.receiveShadow = true;
  root.add(archMesh);

  // Pale stone plaza. The grey disc read as a plinth floating on the grass.
  const plazaGeo = new THREE.BoxGeometry(span * 1.55, 0.32, span * 0.92);
  const plazaMat = new THREE.MeshStandardMaterial({
    color: 0xf4f0e6,
    roughness: 0.88,
    metalness: 0.02,
    fog: true
  });
  const plaza = new THREE.Mesh(plazaGeo, plazaMat);
  plaza.position.y = 0.02;
  plaza.name = "gateway-arch-plaza";
  plaza.receiveShadow = true;
  root.add(plaza);

  root.userData.dispose = function disposeArch() {
    [archGeo, steelMat, plazaGeo, plazaMat].forEach((d) => d && d.dispose && d.dispose());
  };

  if (scene) scene.add(root);
  return root;
}
