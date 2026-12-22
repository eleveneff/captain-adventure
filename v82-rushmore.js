/**
 * Captain Adventure — Stylized Mount Rushmore Builder (fix13) for Three.js r186.
 *
 * Loads the decimated, Meshopt-compressed photogrammetry scan
 * (`assets/monuments/rushmore-hill.glb`, derived from "Mt Rushmore" by matousekfoto,
 * CC BY 4.0, Zenodo mirror https://zenodo.org/records/10357836) using locally vendored
 * GLTFLoader + MeshoptDecoder — leaving `assets/monuments/rushmore.glb` untouched for
 * the studio maquette room.
 *
 * Tuned to match John's reference framing & silhouette:
 *   - Bold, iconic massing seated lower onto Liberty Isle's grassy cliff: Washington
 *     prominent forward on the left grounded down near the plaza/sign level, Jefferson
 *     beside him, Roosevelt recessed, Lincoln crisp on the right meeting the open green slope.
 *   - Chunky faceted granite crags tightly framing the left flank, top ridge, and right
 *     shoulder (zero floating lower-front boulder ring).
 *   - Stylized pine silhouette crown across the rocky top ridge + two pines nestled on
 *     the lower right green slope.
 *   - Crisp sunlit cool-warm granite contrast so faces stay legible through distance fog.
 *
 * Fallback path: when `glbUrl` fails or is absent, displays a recognizable stylized
 * 4-head relief fallback (4 named head meshes: Washington, Jefferson, Roosevelt, Lincoln).
 *
 * @param {typeof import('three')} THREE
 * @param {import('three').Scene} [scene] - Optional scene to attach the returned Group to
 * @param {object} [opts] - Optional overrides ({ glbUrl, hostMassif, onLoad, onError })
 * @returns {import('three').Group}
 */
// Shared single-promise loader for GLTFLoader + MeshoptDecoder so landmarks-v2.js
// and v82-rushmore.js never fire duplicate dynamic imports that can race the import map.
function importGltfAddonsOnce() {
  return Promise.all([
    import("./vendor/three/addons/loaders/GLTFLoader.js"),
    import("./vendor/three/addons/libs/meshopt_decoder.module.js")
  ]);
}
function waitForDomReady() {
  if (typeof document === "undefined" || document.readyState !== "loading") return Promise.resolve();
  return new Promise((res) => document.addEventListener("DOMContentLoaded", res, { once: true }));
}
function getSharedGltfAddons() {
  if (typeof window !== "undefined") {
    if (!window.__caGltfAddonsPromise) {
      window.__caGltfAddonsPromise = importGltfAddonsOnce().catch(async (err) => {
        const msg = String(err && err.message || err);
        if (/module specifier|import map|failed to resolve/i.test(msg)) {
          await waitForDomReady();
          return importGltfAddonsOnce();
        }
        throw err;
      }).catch((err) => {
        window.__caGltfAddonsPromise = null;
        throw err;
      });
    }
    return window.__caGltfAddonsPromise;
  }
  return importGltfAddonsOnce();
}
if (typeof window !== "undefined" && !window.__caLoadGltfAddons) {
  window.__caLoadGltfAddons = getSharedGltfAddons;
}

const DEFAULT_GLB_URL = "assets/monuments/rushmore-hill.glb";

export function buildRushmore(THREE, scene, opts = {}) {
  const root = new THREE.Group();
  root.name = "mount-rushmore";

  // 1. Shared Cool-Warm Granite Material (#9a9a96–#b0aea8 range) with crisp sunlit contrast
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
      const nx = Math.round(128 + (rand() - 0.5) * 32);
      const ny = Math.round(128 + (rand() - 0.5) * 20);
      g.fillStyle = `rgba(${nx},${ny},255,0.28)`;
      g.fillRect(x, y, bw, bh);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2);
    return tex;
  }

  const normalTex = makeGraniteNormalTex();
  const graniteMat = new THREE.MeshStandardMaterial({
    color: 0xb0aba0,
    emissive: 0x000000,
    roughness: 0.91,
    metalness: 0.02,
    normalMap: normalTex,
    normalScale: new THREE.Vector2(1.10, 1.10),
    vertexColors: true,
    flatShading: false
  });

  // Unify Liberty Isle's host massif shader & vertex colors with cool granite
  // blending softly down into grassy island green at the base so zero seam shows.
  const embedded = !!opts.hostMassif;
  if (opts.hostMassif && opts.hostMassif.geometry) {
    const hm = opts.hostMassif;
    hm.visible = true;
    const geo = hm.geometry;
    const pos = geo.attributes.position;
    if (pos) {
      let minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      const span = Math.max(1, maxY - minY);
      const col = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const t = Math.max(0, Math.min(1, (y - minY) / span));
        // Keep the grassy lower hillside open & bright green (~38% up) so the right slope
        // frames Lincoln naturally just like the reference screenshot.
        const rockMix = Math.max(0, Math.min(1, (t - 0.16) / 0.24));
        const warm = Math.max(0, Math.min(1, (t - 0.50) / 0.50));
        const varNoise = Math.sin(x * 0.28 + z * 0.21) * 0.03;
        const rr = 0.86 + warm * 0.07 + varNoise;
        const rg = 0.86 + warm * 0.05 + varNoise;
        const rb = 0.83 - warm * 0.02 + varNoise;
        const gr = 0.30, gg = 0.64, gb = 0.24;
        col[i * 3] = gr * (1 - rockMix) + rr * rockMix;
        col[i * 3 + 1] = gg * (1 - rockMix) + rg * rockMix;
        col[i * 3 + 2] = gb * (1 - rockMix) + rb * rockMix;
      }
      geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
      geo.computeVertexNormals();
    }
    hm.material = graniteMat;
    hm.castShadow = true;
    hm.receiveShadow = true;
  }

  // Lowered & grounded onto Liberty Isle's cliff face:
  // Washington sits prominent & grounded near the left plaza/sign level;
  // Lincoln meets the clean green grassy slope on the right.
  // Seated directly into Liberty Isle's cliff footprint (v51-massif is hidden in swapRushmore)
  // so there is zero forward-slab overhang or straight bottom cut.
  const faceZOff = 0.0;
  const faceYOff = -8.0;

  // 2. Stylized 4-Head Relief Fallback Group (shown while loading or if GLB fails)
  const fallbackGroup = new THREE.Group();
  fallbackGroup.name = "rushmore-fallback";
  fallbackGroup.userData.packKeep = 1;

  const headSpecs = [
    { kind: "washington", x: -7.6, y: 10.6 + faceYOff, z: 2.2 + faceZOff, sx: 1.16, sy: 1.26, ry:  0.18, rx: -0.05 },
    { kind: "jefferson",  x: -2.5, y: 11.1 + faceYOff, z: 1.8 + faceZOff, sx: 1.02, sy: 1.16, ry: -0.14, rx: -0.06 },
    { kind: "roosevelt",  x:  2.4, y: 10.0 + faceYOff, z: 1.4 + faceZOff, sx: 1.04, sy: 1.10, ry: -0.05, rx: -0.04 },
    { kind: "lincoln",    x:  7.5, y: 10.4 + faceYOff, z: 1.9 + faceZOff, sx: 1.02, sy: 1.28, ry: -0.22, rx: -0.05 }
  ];

  function buildHeadGeometry(kind) {
    const nu = 22, nv = 26;
    const geo = new THREE.PlaneGeometry(5.0, 6.2, nu, nv);
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const u = x / 2.5;
      const v = y / 3.1;

      const uScale = kind === "lincoln" ? 1.40 : kind === "jefferson" ? 1.26 : 1.18;
      const r2 = u * u * uScale + Math.pow(v + 0.04, 2) * 1.08;
      const emerge = Math.max(0, 1 - r2);

      let z = emerge > 0 ? Math.pow(emerge, 0.85) * 1.95 - 0.30 : -0.35 - 3.6 * Math.min(1, (r2 - 1) * 2.5);
      if (r2 > 0.95) {
        const shrink = Math.max(0.72, 1 - (r2 - 0.95) * 0.35);
        pos.setX(i, x * shrink);
        pos.setY(i, y * shrink);
      }
      let ao = 0.95;

      const shoulder = Math.max(0, (-v - 0.55) / 0.45) * Math.max(0, 1 - u * u * 0.85) * (emerge > 0 ? 1 : 0.25);
      z += shoulder * 0.95;

      if (emerge > 0.03) {
        const brow = Math.exp(-Math.pow((v - 0.26) / 0.068, 2)) * Math.max(0, 1 - u * u * 1.35);
        z += brow * 1.20;

        const eyeL = Math.exp(-(Math.pow((u + 0.29) / 0.145, 2) + Math.pow((v - 0.09) / 0.09, 2)));
        const eyeR = Math.exp(-(Math.pow((u - 0.29) / 0.145, 2) + Math.pow((v - 0.09) / 0.09, 2)));
        const pegL = Math.exp(-(Math.pow((u + 0.29) / 0.055, 2) + Math.pow((v - 0.085) / 0.042, 2)));
        const pegR = Math.exp(-(Math.pow((u - 0.29) / 0.055, 2) + Math.pow((v - 0.085) / 0.042, 2)));
        z -= (eyeL + eyeR) * 0.94;
        z += (pegL + pegR) * 0.50;
        ao -= (eyeL + eyeR) * 0.24;
        ao += (pegL + pegR) * 0.22;

        const noseW = kind === "jefferson" ? 0.105 : 0.125;
        const nose = Math.exp(-Math.pow(u / noseW, 2)) *
                     Math.exp(-Math.pow((v + 0.02) / 0.24, 2)) *
                     (0.84 + Math.max(0, -v) * 1.55);
        const nostrilL = Math.exp(-(Math.pow((u + 0.13) / 0.055, 2) + Math.pow((v + 0.16) / 0.045, 2)));
        const nostrilR = Math.exp(-(Math.pow((u - 0.13) / 0.055, 2) + Math.pow((v + 0.16) / 0.045, 2)));
        z += nose * (kind === "jefferson" ? 1.60 : 1.46) + (nostrilL + nostrilR) * 0.36;

        const noseShadow = Math.exp(-(Math.pow(u / 0.18, 2) + Math.pow((v + 0.24) / 0.06, 2)));
        z -= noseShadow * 0.38;
        ao -= noseShadow * 0.18;

        const cheekL = Math.exp(-(Math.pow((u + 0.40) / 0.20, 2) + Math.pow((v + 0.10) / 0.16, 2)));
        const cheekR = Math.exp(-(Math.pow((u - 0.40) / 0.20, 2) + Math.pow((v + 0.10) / 0.16, 2)));
        z += (cheekL + cheekR) * 0.44;

        const lipW = Math.exp(-Math.pow(u / 0.22, 2));
        const upperLip = lipW * Math.exp(-Math.pow((v + 0.31) / 0.038, 2));
        const mouth = Math.exp(-(Math.pow(u / 0.24, 2) + Math.pow((v + 0.36) / 0.032, 2)));
        const lowerLip = lipW * Math.exp(-Math.pow((v + 0.41) / 0.040, 2));
        z += upperLip * 0.38 + lowerLip * 0.40;
        z -= mouth * 0.42;
        ao -= mouth * 0.16;

        const chin = Math.exp(-(Math.pow(u / 0.30, 2) + Math.pow((v + 0.56) / 0.16, 2)));
        z += chin * 0.70;

        if (kind === "washington") {
          const hair = Math.exp(-Math.pow((Math.abs(u) - 0.68) / 0.20, 2)) * Math.max(0, 1 - v * v);
          const wigCurlL = Math.exp(-(Math.pow((u + 0.68) / 0.15, 2) + Math.pow((v - 0.02) / 0.28, 2)));
          const wigCurlR = Math.exp(-(Math.pow((u - 0.68) / 0.15, 2) + Math.pow((v - 0.02) / 0.28, 2)));
          const jaw = Math.exp(-(Math.pow(u / 0.48, 2) + Math.pow((v + 0.52) / 0.16, 2)));
          const lapel = Math.exp(-Math.pow((Math.abs(u) - 0.34) / 0.14, 2)) * Math.max(0, (-v - 0.60) / 0.40);
          z += hair * 0.92 + (wigCurlL + wigCurlR) * 0.38 + jaw * 0.52 + lapel * 0.82;
          ao += lapel * 0.08;
        } else if (kind === "jefferson") {
          const fore = Math.exp(-Math.pow((v - 0.48) / 0.18, 2)) * Math.max(0, 1 - u * u);
          const wave = Math.sin(u * 12 + v * 6) * 0.10 * Math.max(0, v);
          const angBrow = Math.exp(-Math.pow((v - (0.28 + u * 0.08)) / 0.055, 2)) * Math.max(0, 1 - u * u * 1.4);
          z += fore * 0.78 + wave + angBrow * 0.42;
        } else if (kind === "roosevelt") {
          const stache = Math.exp(-(Math.pow(u / 0.42, 2) + Math.pow((v + 0.26) / 0.095, 2)));
          const rimL = Math.exp(-Math.pow((Math.hypot((u + 0.29) * 1.0, (v - 0.09) * 1.4) - 0.145) / 0.040, 2));
          const rimR = Math.exp(-Math.pow((Math.hypot((u - 0.29) * 1.0, (v - 0.09) * 1.4) - 0.145) / 0.040, 2));
          const bridge = Math.exp(-(Math.pow(u / 0.11, 2) + Math.pow((v - 0.10) / 0.032, 2)));
          z += stache * 1.56 + (rimL + rimR + bridge * 0.9) * 0.64 + (cheekL + cheekR) * 0.28;
          ao -= (rimL + rimR) * 0.12;
        } else if (kind === "lincoln") {
          // Flatter square crown + hollower cheeks + deep sculpted beard
          if (v > 0.44) z -= (v - 0.44) * 0.55;
          z -= (cheekL + cheekR) * 0.48;
          const beard = Math.exp(-(Math.pow(u / 0.42, 2) + Math.pow((v + 0.62) / 0.24, 2))) * (1 + Math.sin(u * 26) * 0.09);
          z += beard * 1.24;
          ao -= (eyeL + eyeR) * 0.12 + (cheekL + cheekR) * 0.10;
        }
      }

      const rim = Math.max(0, Math.min(1, (Math.sqrt(Math.max(0, r2)) - 0.62) / 0.38));
      if (rim > 0) z -= rim * rim * 0.45;
      pos.setZ(i, z);

      const cVal = Math.max(0.56, Math.min(1.04, ao));
      const rock = 0.92;
      const mixed = cVal * (1 - rim) + rock * rim;
      col[i * 3] = mixed * (1 + (1 - rim) * 0.02);
      col[i * 3 + 1] = mixed;
      col[i * 3 + 2] = mixed * (0.98 + rim * 0.01);
    }

    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    return geo;
  }

  // Continuous faceted granite backing cliff/apron behind & beneath the 4 fallback heads
  // so they never float over green grass when the GLB is unavailable.
  {
    const cw = 23.0, ch = 13.6;
    const cliffGeo = new THREE.BoxGeometry(cw, ch, 4.2, 14, 8, 2);
    const cp = cliffGeo.attributes.position;
    const cc = new Float32Array(cp.count * 3);
    for (let i = 0; i < cp.count; i++) {
      let x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i);
      const nx = x / (cw * 0.5);
      const ny = y / (ch * 0.5);
      // Taper upper silhouette gently & push front plane into rocky ledges
      const arch = Math.max(0, 1 - nx * nx * 0.85);
      if (ny > 0.2) y -= (1 - arch) * 2.2;
      const crag = 0.45 * Math.sin(x * 0.72 + y * 0.61) + 0.28 * Math.cos(x * 1.4 - y * 0.9);
      if (z > 0) z += crag * 0.85 + arch * 0.6;
      else z += crag * 0.4;
      // Carve a slight lower recess at center so tunnel arch stays open
      if (ny < -0.55 && Math.abs(x - 0.8) < 2.6) {
        y += (1 - Math.abs(x - 0.8) / 2.6) * 2.4;
      }
      cp.setXYZ(i, x, y, z);
      const shade = 0.78 + 0.14 * (ny * 0.5 + 0.5) + 0.06 * Math.sin(x * 0.9 + y * 0.7);
      cc[i * 3] = shade * 1.02;
      cc[i * 3 + 1] = shade;
      cc[i * 3 + 2] = shade * 0.96;
    }
    cliffGeo.setAttribute("color", new THREE.BufferAttribute(cc, 3));
    cliffGeo.computeVertexNormals();
    const cliffMat = new THREE.MeshStandardMaterial({
      color: 0xa8a69e,
      emissive: 0x100f0d,
      roughness: 0.92,
      metalness: 0.02,
      vertexColors: true,
      flatShading: true
    });
    const cliffMesh = new THREE.Mesh(cliffGeo, cliffMat);
    cliffMesh.name = "rushmore-fallback-cliff";
    cliffMesh.position.set(0.0, 6.2 + faceYOff, -0.4 + faceZOff);
    cliffMesh.castShadow = true;
    cliffMesh.receiveShadow = true;
    cliffMesh.frustumCulled = false;
    cliffMesh.userData.packKeep = 1;
    fallbackGroup.add(cliffMesh);
  }

  // Slightly higher-contrast granite material for fallback heads so carved features read sharply
  const fbHeadMat = graniteMat.clone();
  fbHeadMat.emissive.setHex(0x0c0b0a);
  fbHeadMat.normalScale = new THREE.Vector2(0.88, 0.88);
  fbHeadMat.roughness = 0.82;

  for (const spec of headSpecs) {
    const g = buildHeadGeometry(spec.kind);
    const m = new THREE.Mesh(g, fbHeadMat);
    m.name = `rushmore-head-${spec.kind}`;
    m.position.set(spec.x, spec.y, spec.z);
    m.rotation.set(spec.rx, spec.ry, 0);
    m.scale.set(spec.sx, spec.sy, 1);
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.userData.packKeep = 1;
    fallbackGroup.add(m);
  }
  root.add(fallbackGroup);

  // 3. 14 Instanced Slim Angular Granite Crags:
  //    Taper smoothly inward into the cliff massif (no bulky outer "bicep" flares)
  //    while absorbing scan side edges cleanly from both front and side profiles.
  const rockGeo = new THREE.IcosahedronGeometry(1.0, 0);
  {
    const rp = rockGeo.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i);
      const n = 0.90 + 0.14 * Math.sin(x * 3.1 + y * 2.7) * Math.cos(z * 2.9 - x * 1.4);
      rp.setXYZ(i, x * n, y * n * 0.94, z * n);
    }
    rockGeo.computeVertexNormals();
  }
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xa6a49c,
    emissive: 0x11100e,
    roughness: 0.90,
    metalness: 0.02,
    flatShading: true
  });

  const rockPlacements = [
    // Solid rear granite cliff backing behind & above the 4 faces (zero overlap on Roosevelt!) (5)
    [ -9.8, 13.2 + faceYOff, faceZOff - 6.4, 4.6, 4.8, 4.2],
    [ -4.2, 14.4 + faceYOff, faceZOff - 7.4, 4.6, 4.8, 4.0],
    [  1.2, 14.8 + faceYOff, faceZOff - 8.4, 4.6, 4.6, 3.8],
    [  6.6, 14.0 + faceYOff, faceZOff - 7.2, 4.4, 4.8, 4.0],
    [ 11.2, 12.6 + faceYOff, faceZOff - 5.8, 4.2, 4.8, 4.0],
    // Slim tapered left flank blending Washington cleanly into the green slope (3)
    [-12.6,  8.0 + faceYOff, faceZOff - 1.8, 3.2, 5.4, 4.8],
    [-13.2,  3.2 + faceYOff, faceZOff - 1.2, 3.8, 4.4, 4.8],
    [-12.2, -0.4 + faceYOff, faceZOff - 0.6, 4.2, 3.2, 4.4],
    // Slim tapered right flank blending Lincoln cleanly into the green slope (3)
    [ 12.4,  7.6 + faceYOff, faceZOff - 1.8, 3.2, 5.4, 4.8],
    [ 13.0,  3.0 + faceYOff, faceZOff - 1.2, 3.6, 4.2, 4.6],
    [ 11.8, -0.4 + faceYOff, faceZOff - 0.6, 4.0, 3.0, 4.2],
    // Low ground-hugging base apron rocks covering the bottom GLB skirt cleanly (center path gap kept open) (5)
    [ -9.4, -0.8 + faceYOff, faceZOff + 1.8, 4.2, 2.2, 3.4],
    [ -5.2, -1.0 + faceYOff, faceZOff + 1.4, 3.8, 2.1, 3.2],
    [  4.8, -1.0 + faceYOff, faceZOff + 1.4, 3.6, 2.0, 3.2],
    [  8.8, -0.9 + faceYOff, faceZOff + 1.6, 4.0, 2.2, 3.4],
    [  0.0,  1.2 + faceYOff, faceZOff - 4.6, 6.2, 4.8, 4.0]
  ];
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockPlacements.length);
  rocks.name = "rushmore-boulders";
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  rocks.frustumCulled = false;
  rocks.userData.packKeep = 1;

  const dummy = new THREE.Object3D();
  rockPlacements.forEach(([rx, ry, rz, sx, sy, sz], i) => {
    dummy.position.set(rx, ry, rz);
    dummy.rotation.set(0.18 * (i % 2 ? 1 : -1), i * 0.92, 0.14 * ((i % 3) - 1));
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
  });
  rocks.instanceMatrix.needsUpdate = true;
  root.add(rocks);

  // 4. 8 Instanced Stylized Ponderosa Pines:
  //    Clean 6-pine silhouette crown along the top rocky ridge line + 2 nestled on the lower right green slope.
  function makePineGeo() {
    const parts = [
      { r: 0.24, h: 1.9, y: 0.55, seg: 6, col: [0.40, 0.28, 0.18], isTrunk: true },
      { r: 1.32, h: 2.3, y: 2.15, seg: 6, col: [0.16, 0.40, 0.20], isTrunk: false },
      { r: 1.02, h: 2.1, y: 3.40, seg: 6, col: [0.22, 0.49, 0.23], isTrunk: false },
      { r: 0.68, h: 1.7, y: 4.45, seg: 6, col: [0.28, 0.56, 0.26], isTrunk: false }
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
    // Ridge crown pines placed strictly behind (-Z) and high above (+Y) all 4 sculpted heads
    [-11.2, 17.0 + faceYOff, faceZOff - 5.8, 0.92],
    [ -6.8, 18.0 + faceYOff, faceZOff - 6.8, 0.88],
    [ -2.2, 18.6 + faceYOff, faceZOff - 7.6, 0.86],
    [  2.8, 18.4 + faceYOff, faceZOff - 7.8, 0.86],
    [  7.8, 17.8 + faceYOff, faceZOff - 6.8, 0.88],
    [ 11.8, 16.2 + faceYOff, faceZOff - 5.4, 0.92],
    // Flank pines nestled on outer left & right rocky slopes (far from all 4 faces)
    [-13.8,  2.2 + faceYOff, faceZOff + 0.6, 0.95],
    [-12.8,  0.4 + faceYOff, faceZOff + 1.8, 0.85],
    [ 13.4,  2.0 + faceYOff, faceZOff + 0.6, 0.95],
    [ 12.2,  0.4 + faceYOff, faceZOff + 1.8, 0.85]
  ];
  const pines = new THREE.InstancedMesh(pineGeo, pineMat, pineSpots.length);
  pines.name = "rushmore-pines";
  pines.castShadow = true;
  pines.receiveShadow = true;
  pines.frustumCulled = false;
  pines.userData.packKeep = 1;

  pineSpots.forEach(([px, py, pz, sc], idx) => {
    dummy.position.set(px, py - 0.55, pz);
    dummy.rotation.set(0, idx * 1.15, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    pines.setMatrixAt(idx, dummy.matrix);
  });
  pines.instanceMatrix.needsUpdate = true;
  root.add(pines);

  function countStats() {
    let tris = 0;
    let draws = 0;
    root.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      let cur = o.parent;
      while (cur && cur !== root) {
        if (!cur.visible) return;
        cur = cur.parent;
      }
      draws += 1;
      const g = o.geometry;
      const one = g && g.index ? g.index.count / 3 : (g && g.attributes.position ? g.attributes.position.count / 3 : 0);
      const copies = o.isInstancedMesh ? o.count : 1;
      tris += one * copies;
    });
    root.userData.tris = Math.round(tris);
    root.userData.draws = draws;
    if (window.__v82rushmore) {
      window.__v82rushmore.tris = root.userData.tris;
      window.__v82rushmore.draws = root.userData.draws;
      window.__v82rushmore.mode = root.userData.mode;
    }
    return { tris: root.userData.tris, draws: root.userData.draws };
  }

  root.userData.mode = "fallback";
  countStats();

  // 5. Async GLB Load using dynamic import() (matches landmarks-v2.js studio pattern
  //    so bare "three" specifiers never race the import map).
  const glbUrl = opts.glbUrl || (typeof window !== "undefined" && window.__rushmoreGlbUrl) || DEFAULT_GLB_URL;
  let disposed = false;
  const loadStartMs = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();

  (async () => {
    try {
      const [{ GLTFLoader }, { MeshoptDecoder }] = await getSharedGltfAddons();
      if (disposed) return;
      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder);
      const gltf = await new Promise((resolve, reject) => {
        loader.load(glbUrl, resolve, undefined, reject);
      });
      if (disposed) return;

      const glbRoot = gltf.scene;
      glbRoot.name = "rushmore-glb";

      glbRoot.traverse((o) => {
        if (!o.isMesh) return;
        const hasCol = !!(o.geometry && o.geometry.attributes && o.geometry.attributes.color);
        if (hasCol) {
          o.material = graniteMat;
        } else {
          o.material = graniteMat.clone();
          o.material.vertexColors = false;
        }
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false;
        o.userData.packKeep = 1;
      });

      // Seat cleanly into the mountain mass -> ~40% NDC frame width at 60 m dock
      glbRoot.scale.setScalar(1.00);
      glbRoot.position.set(0.0, 0.2 + faceYOff, 0.0 + faceZOff);
      root.add(glbRoot);

      // Hide & dispose fallback heads so GLB path stays lean & <= 15k tris
      fallbackGroup.visible = false;
      fallbackGroup.traverse((o) => {
        if (o.isMesh && o.geometry) o.geometry.dispose();
      });

      root.userData.mode = "glb";
      root.userData.glbReady = true;
      const loadEndMs = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
      root.userData.glbLoadMs = Math.round(loadEndMs - loadStartMs);
      if (typeof window !== "undefined" && window.__v82rushmore) {
        window.__v82rushmore.glbLoadMs = root.userData.glbLoadMs;
      }
      countStats();
      if (typeof opts.onLoad === "function") opts.onLoad(root);
    } catch (err) {
      if (disposed) return;
      root.userData.mode = "fallback";
      root.userData.glbReady = false;
      fallbackGroup.visible = true;
      countStats();
      console.warn("Mount Rushmore hill GLB unavailable, using stylized 4-head fallback:", glbUrl, err && err.message ? err.message : err);
      if (typeof opts.onError === "function") opts.onError(err);
    }
  })();

  root.userData.dispose = function disposeRushmore() {
    disposed = true;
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

  if (scene) scene.add(root);
  return root;
}
