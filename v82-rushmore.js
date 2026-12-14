/**
 * Self-contained Mount Rushmore builder (v5) for Three.js r160–r186 (no build step).
 * Keeps v3's rounded granite massif, feathered talus apron, 28 toe boulders,
 * 22 Ponderosa pines, smooth shading, chisel normal map, and v3's rounded skulls
 * & silhouettes, while upgrading the 4 heads to 32x38 (~13.9k total tris, 4 draw calls)
 * with sharper carved facial features:
 *   - Hard brow shelf, defined nose ridge + nostrils, upper & lower lips, jaw line
 *   - Carved granite eye pegs/pupils inside each socket to catch sunlight
 *   - Crisper Roosevelt glasses rims + mustache, Lincoln carved beard + sunken cheeks,
 *     Washington wig waves + square jaw, Jefferson swept hair + depth stagger
 *
 * @param {typeof import('three')} THREE
 * @param {import('three').Scene} [scene] - Optional scene to attach the returned Group to
 * @returns {import('three').Group}
 */
export function buildRushmore(THREE, scene) {
  const root = new THREE.Group();
  root.name = "mount-rushmore";

  // 1. Procedural 512x256 Granite Chisel Normal Map (smooth shading + subtle striations)
  function makeGraniteNormalTex() {
    const w = 512, h = 256;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    g.fillStyle = "rgb(128,128,255)";
    g.fillRect(0, 0, w, h);

    let seed = 1337;
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 420; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const bw = 3 + rand() * 7;
      const bh = 18 + rand() * 44;
      const nx = Math.round(128 + (rand() - 0.5) * 34);
      const ny = Math.round(128 + (rand() - 0.5) * 20);
      g.fillStyle = `rgba(${nx},${ny},255,0.28)`;
      g.fillRect(x, y, bw, bh);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2);
    return tex;
  }

  const graniteMat = new THREE.MeshStandardMaterial({
    color: 0xbcb3a6,
    roughness: 0.92,
    metalness: 0.02,
    normalMap: makeGraniteNormalTex(),
    normalScale: new THREE.Vector2(0.75, 0.75),
    vertexColors: true,
    flatShading: false
  });

  // 2. Shared Rounded Granite Massif + Feathered Talus Heightfield (same as v3)
  function massifSurface(x, z) {
    const nx = x / 25.0;
    const flank = Math.max(0, 1 - nx * nx);

    const dzBack = (z + 4.5) / 8.5;
    const mountainCore = 19.2 * Math.pow(flank, 0.85) * Math.exp(-dzBack * dzBack * 0.95);

    const crags =
      (Math.sin(x * 0.34 + z * 0.22) * 1.15 +
        Math.cos(x * 0.68 - z * 0.35) * 0.55) *
      flank *
      Math.exp(-Math.pow((z + 2.0) / 10.0, 2));
    const notch = -1.35 * Math.exp(-(Math.pow((x - 2.6) / 3.2, 2) + Math.pow((z + 1.0) / 4.0, 2)));

    const ampX = Math.max(0, 1 - Math.pow(x / 12.0, 2));
    const ampZ = Math.exp(-Math.pow((z - 1.5) / 2.6, 2));
    const amphitheater = -3.8 * ampX * ampZ;

    const tApron = Math.max(0, Math.min(1, (z - 1.5) / 15.5));
    const apron = 4.6 * Math.pow(flank, 0.7) * Math.pow(1 - tApron, 1.85);

    const edgeX = Math.max(0, 1 - Math.pow(Math.abs(x) / 26.5, 4));
    const edgeZ =
      z < -12.5 ? 0 : z > 17.5 ? 0 : Math.min(1, Math.max(0, (z + 12.5) / 3.0)) * Math.min(1, Math.max(0, (17.5 - z) / 3.5));
    const feather = edgeX * edgeZ;

    const rawY = Math.max(mountainCore + crags + notch + amphitheater, apron);
    return rawY * feather - 0.35 * (1 - feather);
  }

  function buildMassifAndTalusGeo() {
    const segX = 44, segZ = 28;
    const geo = new THREE.PlaneGeometry(54, 31, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i) + 2.5;
      const y = massifSurface(x, z);
      pos.setXYZ(i, x, y, z);

      const hNorm = Math.max(0, Math.min(1, y / 18.0));
      const shade = 0.72 + hNorm * 0.26;
      col[i * 3] = shade;
      col[i * 3 + 1] = shade * (0.96 + hNorm * 0.02);
      col[i * 3 + 2] = shade * (0.91 + hNorm * 0.03);
    }

    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    return geo;
  }

  const massifGeo = buildMassifAndTalusGeo();
  const cliffMesh = new THREE.Mesh(massifGeo, graniteMat);
  cliffMesh.receiveShadow = true;
  cliffMesh.castShadow = true;
  root.add(cliffMesh);

  // 3. Four Presidents: v3's Rounded Skulls & Silhouettes + Sharper Carved Features
  // 32x38 per head = 2,432 tris x 4 = 9,728 tris (total monument ~13,860 tris, 4 draw calls)
  const headSpecs = [
    { kind: "washington", x: -8.2, y: 10.8, z: 2.45, sx: 1.14, sy: 1.22, ry:  0.20, rx: -0.05 },
    { kind: "jefferson",  x: -2.7, y: 11.3, z: 1.85, sx: 1.00, sy: 1.15, ry: -0.14, rx: -0.06 },
    { kind: "roosevelt",  x:  2.5, y: 10.2, z: 1.35, sx: 1.02, sy: 1.08, ry: -0.05, rx: -0.04 },
    { kind: "lincoln",    x:  8.0, y: 10.6, z: 1.95, sx: 1.00, sy: 1.26, ry: -0.22, rx: -0.05 }
  ];

  function buildHeadGeometry(kind) {
    const nu = 32, nv = 38;
    const geo = new THREE.PlaneGeometry(4.8, 6.0, nu, nv);
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const u = x / 2.4; // -1..1
      const v = y / 3.0; // -1..1

      // Keep v3's rounded skull emergence & seamless mountain tuck
      const uScale = kind === "lincoln" ? 1.42 : kind === "jefferson" ? 1.28 : 1.18;
      const r2 = u * u * uScale + Math.pow(v + 0.04, 2) * 1.08;
      const emerge = Math.max(0, 1 - r2);

      let z = emerge > 0 ? Math.pow(emerge, 0.85) * 1.75 - 0.30 : -0.30 - 4.2 * Math.min(1, (r2 - 1) * 2.5);
      if (r2 > 0.95) {
        const shrink = Math.max(0.72, 1 - (r2 - 0.95) * 0.35);
        pos.setX(i, x * shrink);
        pos.setY(i, y * shrink);
      }
      let ao = 0.90;

      // Rugged granite shoulder/collar block below chin (v < -0.55) merging into mountain
      const shoulder = Math.max(0, (-v - 0.55) / 0.45) * Math.max(0, 1 - u * u * 0.85) * (emerge > 0 ? 1 : 0.2);
      z += shoulder * 0.85;

      if (emerge > 0.03) {
        // Hard brow shelf (sharper sigma_v = 0.085)
        const brow = Math.exp(-Math.pow((v - 0.26) / 0.085, 2)) * Math.max(0, 1 - u * u * 1.35);
        z += brow * 0.82;

        // Carved eye sockets + raised granite eye pegs/pupils to catch light
        const eyeL = Math.exp(-(Math.pow((u + 0.29) / 0.145, 2) + Math.pow((v - 0.09) / 0.09, 2)));
        const eyeR = Math.exp(-(Math.pow((u - 0.29) / 0.145, 2) + Math.pow((v - 0.09) / 0.09, 2)));
        const pegL = Math.exp(-(Math.pow((u + 0.29) / 0.055, 2) + Math.pow((v - 0.085) / 0.042, 2)));
        const pegR = Math.exp(-(Math.pow((u - 0.29) / 0.055, 2) + Math.pow((v - 0.085) / 0.042, 2)));
        z -= (eyeL + eyeR) * 0.62;
        z += (pegL + pegR) * 0.32;
        ao -= (eyeL + eyeR) * 0.22;
        ao += (pegL + pegR) * 0.22;

        // Crisp nose bridge, tip, and flared nostrils
        const noseW = kind === "jefferson" ? 0.105 : 0.125;
        const nose = Math.exp(-Math.pow(u / noseW, 2)) *
                     Math.exp(-Math.pow((v + 0.02) / 0.24, 2)) *
                     (0.84 + Math.max(0, -v) * 1.55);
        const nostrilL = Math.exp(-(Math.pow((u + 0.13) / 0.055, 2) + Math.pow((v + 0.16) / 0.045, 2)));
        const nostrilR = Math.exp(-(Math.pow((u - 0.13) / 0.055, 2) + Math.pow((v + 0.16) / 0.045, 2)));
        z += nose * (kind === "jefferson" ? 1.34 : 1.20) + (nostrilL + nostrilR) * 0.24;

        // Under-nose shadow cleft
        const noseShadow = Math.exp(-(Math.pow(u / 0.18, 2) + Math.pow((v + 0.24) / 0.06, 2)));
        z -= noseShadow * 0.38;
        ao -= noseShadow * 0.18;

        // Cheekbones
        const cheekL = Math.exp(-(Math.pow((u + 0.40) / 0.20, 2) + Math.pow((v + 0.10) / 0.16, 2)));
        const cheekR = Math.exp(-(Math.pow((u - 0.40) / 0.20, 2) + Math.pow((v + 0.10) / 0.16, 2)));
        z += (cheekL + cheekR) * 0.44;

        // Distinct upper lip, mouth parting line, lower lip, and chin
        const lipW = Math.exp(-Math.pow(u / 0.22, 2));
        const upperLip = lipW * Math.exp(-Math.pow((v + 0.31) / 0.038, 2));
        const mouth = Math.exp(-(Math.pow(u / 0.24, 2) + Math.pow((v + 0.36) / 0.032, 2)));
        const lowerLip = lipW * Math.exp(-Math.pow((v + 0.41) / 0.040, 2));
        z += upperLip * 0.26 + lowerLip * 0.28;
        z -= mouth * 0.28;
        ao -= mouth * 0.16;

        const chin = Math.exp(-(Math.pow(u / 0.30, 2) + Math.pow((v + 0.56) / 0.16, 2)));
        z += chin * 0.68;

        // Distinct silhouette & facial tells per president (preserving v3's strong silhouettes)
        if (kind === "washington") {
          const hair = Math.exp(-Math.pow((Math.abs(u) - 0.68) / 0.22, 2)) * Math.max(0, 1 - v * v);
          const wigCurlL = Math.exp(-(Math.pow((u + 0.64) / 0.16, 2) + Math.pow((v - 0.05) / 0.24, 2)));
          const jaw = Math.exp(-(Math.pow(u / 0.48, 2) + Math.pow((v + 0.52) / 0.16, 2)));
          z += hair * 0.70 + wigCurlL * 0.24 + jaw * 0.40;
        } else if (kind === "jefferson") {
          const fore = Math.exp(-Math.pow((v - 0.48) / 0.20, 2)) * Math.max(0, 1 - u * u);
          const wave = Math.sin(u * 10 + v * 6) * 0.06 * Math.max(0, v);
          z += fore * 0.60 + wave;
        } else if (kind === "roosevelt") {
          const stache = Math.exp(-(Math.pow(u / 0.40, 2) + Math.pow((v + 0.27) / 0.095, 2)));
          const rimL = Math.exp(-Math.pow((Math.hypot((u + 0.29) * 1.0, (v - 0.09) * 1.4) - 0.14) / 0.036, 2));
          const rimR = Math.exp(-Math.pow((Math.hypot((u - 0.29) * 1.0, (v - 0.09) * 1.4) - 0.14) / 0.036, 2));
          const bridge = Math.exp(-(Math.pow(u / 0.11, 2) + Math.pow((v - 0.10) / 0.03, 2)));
          z += stache * 0.90 + (rimL + rimR + bridge * 0.8) * 0.26 + (cheekL + cheekR) * 0.22;
        } else if (kind === "lincoln") {
          z -= (cheekL + cheekR) * 0.36;
          const beard = Math.exp(-(Math.pow(u / 0.40, 2) + Math.pow((v + 0.60) / 0.22, 2))) * (1 + Math.sin(u * 24) * 0.06);
          z += beard * 0.90;
          ao -= (eyeL + eyeR) * 0.06;
        }
      }

      // Feather the crown and side rim into the cliff. Same vertices: no added triangles.
      const sideRim = Math.max(0, Math.min(1, (Math.abs(u) - 0.62) / 0.36));
      const crown = Math.max(0, Math.min(1, (v - 0.48) / 0.38));
      const oval = Math.max(0, Math.min(1, (r2 - 0.8) / 0.38));
      const feather = Math.min(1, Math.max(sideRim * 0.9, crown * 0.85, oval * 0.8));
      if (feather > 0.001) {
        z = z * (1 - feather) - 1.05 * feather;
        ao = ao * (1 - feather * 0.4) + 0.56 * feather * 0.4;
      }

      pos.setZ(i, z);
      const cVal = Math.max(0.42, Math.min(1.0, ao));
      col[i * 3] = cVal;
      col[i * 3 + 1] = cVal * 0.97;
      col[i * 3 + 2] = cVal * 0.93;
    }

    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    return geo;
  }

  // Merge all 4 heads into 1 BufferGeometry -> 1 draw call
  const headPositions = [], headNormals = [], headColors = [], headUvs = [], headIndices = [];
  let vertOffset = 0;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), euler = new THREE.Euler(), v3 = new THREE.Vector3(), nMat = new THREE.Matrix3();

  for (const spec of headSpecs) {
    const g = buildHeadGeometry(spec.kind);
    euler.set(spec.rx, spec.ry, 0);
    q.setFromEuler(euler);
    m4.compose(new THREE.Vector3(spec.x, spec.y, spec.z), q, new THREE.Vector3(spec.sx, spec.sy, 1));
    nMat.getNormalMatrix(m4);

    const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      v3.fromBufferAttribute(p, i).applyMatrix4(m4);
      headPositions.push(v3.x, v3.y, v3.z);
      v3.fromBufferAttribute(n, i).applyMatrix3(nMat).normalize();
      headNormals.push(v3.x, v3.y, v3.z);
      headColors.push(c.getX(i), c.getY(i), c.getZ(i));
      headUvs.push(uv.getX(i), uv.getY(i));
    }
    const idx = g.index;
    for (let i = 0; i < idx.count; i++) {
      headIndices.push(idx.getX(i) + vertOffset);
    }
    vertOffset += p.count;
    g.dispose();
  }

  const mergedHeadsGeo = new THREE.BufferGeometry();
  mergedHeadsGeo.setAttribute("position", new THREE.Float32BufferAttribute(headPositions, 3));
  mergedHeadsGeo.setAttribute("normal", new THREE.Float32BufferAttribute(headNormals, 3));
  mergedHeadsGeo.setAttribute("color", new THREE.Float32BufferAttribute(headColors, 3));
  mergedHeadsGeo.setAttribute("uv", new THREE.Float32BufferAttribute(headUvs, 2));
  mergedHeadsGeo.setIndex(headIndices);

  const headsMesh = new THREE.Mesh(mergedHeadsGeo, graniteMat);
  headsMesh.castShadow = true;
  headsMesh.receiveShadow = true;
  root.add(headsMesh);

  // 4. 28 Instanced Talus Boulders Seated Into the Toe (1,008 tris, 1 draw call)
  const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xa69d90,
    roughness: 0.94,
    metalness: 0.02,
    flatShading: true
  });
  const ROCK_COUNT = 28;
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, ROCK_COUNT);
  rocks.castShadow = true;
  rocks.receiveShadow = true;

  let rSeed = 4242;
  const rRand = () => ((rSeed = (rSeed * 16807) % 2147483647) - 1) / 2147483646;
  const dummy = new THREE.Object3D();

  for (let i = 0; i < ROCK_COUNT; i++) {
    const x = (rRand() - 0.5) * 34;
    const z = 1.6 + Math.pow(rRand(), 0.78) * 10.2;
    const distNorm = (z - 1.6) / 10.2;
    const baseScale = (2.15 - distNorm * 1.15) * (0.78 + rRand() * 0.45);
    const sy = baseScale * (0.55 + rRand() * 0.25);

    const groundY = massifSurface(x, z);
    const y = groundY - sy * 0.40;

    dummy.position.set(x, y, z);
    dummy.rotation.set(rRand() * 0.45, rRand() * Math.PI * 2, rRand() * 0.45);
    dummy.scale.set(baseScale * (0.9 + rRand() * 0.4), sy, baseScale * (0.85 + rRand() * 0.35));
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
  }
  rocks.instanceMatrix.needsUpdate = true;
  root.add(rocks);

  // 5. 22 Instanced Ponderosa Pines on Sloping Shoulders & Outer Talus (~660 tris, 1 draw call)
  function makePineGeo() {
    const parts = [
      { r: 0.24, h: 1.4, y: 0.7, seg: 6, col: [0.38, 0.27, 0.18], isTrunk: true },
      { r: 1.25, h: 2.2, y: 2.1, seg: 6, col: [0.18, 0.36, 0.20], isTrunk: false },
      { r: 0.98, h: 2.0, y: 3.3, seg: 6, col: [0.22, 0.42, 0.23], isTrunk: false },
      { r: 0.65, h: 1.6, y: 4.3, seg: 6, col: [0.26, 0.48, 0.26], isTrunk: false }
    ];
    const pArr = [], nArr = [], cArr = [], iArr = [];
    let off = 0;
    for (const pt of parts) {
      const g = pt.isTrunk
        ? new THREE.CylinderGeometry(pt.r * 0.7, pt.r, pt.h, pt.seg)
        : new THREE.ConeGeometry(pt.r, pt.h, pt.seg);
      g.translate(0, pt.y, 0);
      const p = g.attributes.position, n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        pArr.push(p.getX(i), p.getY(i), p.getZ(i));
        nArr.push(n.getX(i), n.getY(i), n.getZ(i));
        cArr.push(pt.col[0], pt.col[1], pt.col[2]);
      }
      if (g.index) {
        for (let i = 0; i < g.index.count; i++) iArr.push(g.index.getX(i) + off);
      } else {
        for (let i = 0; i < p.count; i++) iArr.push(i + off);
      }
      off += p.count;
      g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pArr, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(nArr, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(cArr, 3));
    geo.setIndex(iArr);
    return geo;
  }

  const pineGeo = makePineGeo();
  const pineMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const pineSpots = [
    [-20.5, 4.0, 1.15], [-18.5, 7.5, 1.05], [-16.2, 10.8, 0.95], [-21.5, -1.5, 1.1],
    [-15.0, -4.5, 1.0], [-17.5, 1.5, 0.90], [-13.5, 12.2, 0.85], [-22.5, 8.2, 0.95],
    [19.5, 3.8, 1.15], [17.8, 7.8, 1.00], [15.5, 11.2, 0.90], [21.0, -1.0, 1.1],
    [15.2, -4.8, 0.95], [17.0, 1.2, 0.88], [13.2, 12.5, 0.82], [22.0, 8.5, 0.95],
    [-11.5, 13.8, 0.85], [-6.5, 14.5, 0.78], [5.8, 14.2, 0.82], [10.5, 13.6, 0.88],
    [-23.0, 3.5, 1.0], [23.0, 4.2, 1.0]
  ];
  const pines = new THREE.InstancedMesh(pineGeo, pineMat, pineSpots.length);
  pines.castShadow = true;
  pines.receiveShadow = true;

  pineSpots.forEach(([px, pz, sc], idx) => {
    const py = massifSurface(px, pz) - 0.15;
    dummy.position.set(px, py, pz);
    dummy.rotation.set(0, idx * 1.1, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    pines.setMatrixAt(idx, dummy.matrix);
  });
  pines.instanceMatrix.needsUpdate = true;
  root.add(pines);

  // A low ridge of the existing massif sits over each crown so the hair reads as cliff, not an egg rim.
  (function tuckCrowns() {
    const pos = massifGeo.attributes.position;
    const col = massifGeo.attributes.color;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      for (let h = 0; h < headSpecs.length; h++) {
        const spec = headSpecs[h];
        const dx = (x - spec.x) / (2.5 * spec.sx);
        const crownY = spec.y + 1.7 * spec.sy;
        const dy = (y - crownY) / 1.5;
        const d2 = dx * dx + dy * dy;
        if (d2 < 1 && y > spec.y && z < spec.z + 0.6) {
          const k = 1 - Math.sqrt(d2);
          pos.setY(i, y + k * 0.7);
          if (col) col.setXYZ(i, col.getX(i) * 0.9, col.getY(i) * 0.9, col.getZ(i) * 0.9);
        }
      }
    }
    pos.needsUpdate = true;
    if (col) col.needsUpdate = true;
    massifGeo.computeVertexNormals();
  })();

  root.userData.dispose = function disposeRushmore() {
    const seenG = new Set();
    const seenM = new Set();
    root.traverse((o) => {
      if (o.geometry && !seenG.has(o.geometry.uuid)) {
        seenG.add(o.geometry.uuid);
        o.geometry.dispose();
      }
      const mats = o.material ? [].concat(o.material) : [];
      mats.forEach((m) => {
        if (!m || seenM.has(m.uuid)) return;
        seenM.add(m.uuid);
        if (m.normalMap && m.normalMap.dispose) m.normalMap.dispose();
        if (m.map && m.map.dispose) m.map.dispose();
        if (m.dispose) m.dispose();
      });
    });
  };

  let tris = 0;
  let draws = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    draws += 1;
    const g = o.geometry;
    const one = g && g.index ? g.index.count / 3 : (g && g.attributes.position ? g.attributes.position.count / 3 : 0);
    const copies = o.isInstancedMesh ? o.count : 1;
    tris += one * copies;
  });
  root.userData.tris = tris;
  root.userData.draws = draws;

  if (scene) scene.add(root);
  return root;
}
