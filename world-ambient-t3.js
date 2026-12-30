/* Captain Adventure Tier 3 — Ambient Life, Wayfinding Beacon Arc & Legacy PropKit Pass (JOH-92)
   Strictly WebGL2 / Three.js r186 compatible (NO WebGPU, NO CDN imports, NO setInterval).
   Self-contained classic script exposing window.CAWorldAmbientT3.

   Guardrails:
   - Disjoint from harbor-lodge.js, v82-toboggan.js, v82.js, explorer-outposts.js, fieldgoal.js,
     index.html, v8.js, interior-room.js, monument-video.js, and washington-monument interior files.
   - Safe to wire with a single <script src="world-ambient-t3.js"></script> after index.html lands:
       window.CAWorldAmbientT3 && window.CAWorldAmbientT3.attach();
   - Respects OS prefers-reduced-motion: reduce, in-game reduceMotion (window.CAReduceMotion /
     body.ca-reduce-motion), window.__videoPause, and document.hidden before mutating any state.
   - Uses InstancedMesh for near-zero extra draw calls (4 ambient draws + 1-2 wayfinding draws).
   - Disposes all geometries, materials, and listeners cleanly on dispose(). */
(function () {
  "use strict";

  const VERSION = "joh-92-t3-1.1.0";

  const DEFAULT_TARGETS = Object.freeze([
    { id: "home", label: "Home Island", x: 0, y: 1.5, z: 0 },
    { id: "cartographer", label: "Cartographer's Lookout", x: 13.4, y: 2.2, z: -5.55 },
    { id: "chronicle", label: "Explorer's Chronicle Post", x: -13.4, y: 2.2, z: 5.55 },
    { id: "harbor", label: "Harbor Isle", x: 38, y: 2.4, z: -26 },
    { id: "liberty", label: "Liberty Isle", x: -58, y: 4.5, z: -42 },
    { id: "rushmore", label: "Mount Rushmore", x: 66, y: 5.0, z: 34 },
    { id: "arch", label: "Gateway Arch", x: -46, y: 4.8, z: 48 },
    { id: "pearl_harbor", label: "Pearl Harbor Memorial", x: 420, y: 3.5, z: 210 }
  ]);

  const DEFAULT_BUOYS = Object.freeze([
    { x: 10, z: -12, color: 0xffb300 },
    { x: 22, z: -18, color: 0x00e5ff },
    { x: 32, z: -22, color: 0xffb300 },
    { x: -14, z: -14, color: 0x00e5ff },
    { x: -28, z: -24, color: 0xffb300 },
    { x: -42, z: -34, color: 0x00e5ff },
    { x: 18, z: 14, color: 0xffb300 },
    { x: 36, z: 22, color: 0x00e5ff },
    { x: -18, z: 16, color: 0xffb300 },
    { x: -32, z: 32, color: 0x00e5ff }
  ]);

  const BUTTERFLY_PALETTE = Object.freeze([
    0xff9800, // tangerine
    0x40c4ff, // sky blue
    0xffee58, // lemon gold
    0xff7043, // coral
    0xec407a, // berry pink
    0x69f0ae  // sea mint
  ]);

  function getWin() {
    return typeof window !== "undefined" ? window : null;
  }

  function getDoc() {
    return typeof document !== "undefined" ? document : null;
  }

  function getCA(w) {
    if (!w) return null;
    return w.CaptainAdventure || w.CA || null;
  }

  function resolvePlayerOrigin(ca, fallback) {
    if (ca) {
      const mode = typeof ca.getMode === "function" ? ca.getMode() : (typeof ca.mode === "string" ? ca.mode : null);
      if (mode && mode !== "walk" && ca.VEH && ca.VEH[mode] && ca.VEH[mode].obj && ca.VEH[mode].obj.position) {
        return ca.VEH[mode].obj.position;
      }
      if (ca.captain && ca.captain.position) {
        return ca.captain.position;
      }
    }
    return fallback;
  }

  function resolveVisited(w, ca, explicitVisited) {
    const base = explicitVisited || (ca && typeof ca.state === "function" && ca.state()?.v51?.landmarks) || null;
    const ph = w && w.__pearlHarbor;
    const phDone = !!(ph && typeof ph.getQuestState === "function" && ph.getQuestState()?.completed);
    if (!phDone) return base;
    if (typeof base === "function") {
      return (id, target) => id === "pearl_harbor" || !!base(id, target);
    }
    const merged = new Set();
    if (base) {
      if (typeof base.forEach === "function" && typeof base.has === "function") {
        base.forEach((id) => merged.add(id));
      } else if (Array.isArray(base)) {
        for (let i = 0; i < base.length; i++) merged.add(base[i]);
      } else if (typeof base === "object") {
        for (const k in base) {
          if (Object.prototype.hasOwnProperty.call(base, k) && base[k]) merged.add(k);
        }
      }
    }
    merged.add("pearl_harbor");
    return merged;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function clampDt(dt) {
    if (typeof dt !== "number" || !isFinite(dt) || dt <= 0) return 0;
    return Math.min(dt, 0.05);
  }

  function prefersOsReducedMotion(win) {
    const w = win || getWin();
    if (!w || typeof w.matchMedia !== "function") return false;
    const mq = w.matchMedia("(prefers-reduced-motion: reduce)");
    return !!(mq && mq.matches);
  }

  function isGameReducedMotion(win, doc) {
    const w = win || getWin();
    const d = doc || getDoc();
    if (w && w.CAReduceMotion === true) return true;
    if (d && d.body && d.body.classList && typeof d.body.classList.contains === "function") {
      if (d.body.classList.contains("ca-reduce-motion")) return true;
    }
    return false;
  }

  function isMotionPaused(opts) {
    const o = opts || {};
    const w = o.window || getWin();
    const d = o.document || getDoc();
    if (d && d.hidden === true) return true;
    if (w && w.__videoPause) return true;
    if (o.reduceMotion === true) return true;
    if (isGameReducedMotion(w, d)) return true;
    if (typeof o.osReducedMotion === "boolean") {
      if (o.osReducedMotion) return true;
    } else if (prefersOsReducedMotion(w)) {
      return true;
    }
    return false;
  }

  function shouldAnimate(opts) {
    return !isMotionPaused(opts);
  }

  // ---------- Pure Math Helpers (unit-testable headless) ----------

  function isTargetVisited(target, visited) {
    if (!target || !visited) return false;
    if (typeof visited === "function") return !!visited(target.id, target);
    if (typeof visited.has === "function") return !!visited.has(target.id);
    if (Array.isArray(visited)) return visited.indexOf(target.id) !== -1;
    if (typeof visited === "object") return !!visited[target.id];
    return false;
  }

  function selectNextTarget(origin, targets, visited) {
    const list = Array.isArray(targets) && targets.length ? targets : DEFAULT_TARGETS;
    const ox = origin && isFinite(origin.x) ? origin.x : 0;
    const oz = origin && isFinite(origin.z) ? origin.z : 0;
    let best = null;
    let bestDistSq = Infinity;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (!t || !isFinite(t.x) || !isFinite(t.z)) continue;
      if (isTargetVisited(t, visited)) continue;
      const dx = t.x - ox;
      const dz = t.z - oz;
      const dSq = dx * dx + dz * dz;
      // Skip targets the player is practically standing on (< 2.5m).
      if (dSq < 6.25 && list.length > 1) continue;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = t;
      }
    }
    return best;
  }

  function computeArcPoint(origin, target, u, out) {
    const t = clamp(u, 0, 1);
    const ox = origin.x;
    const oy = (isFinite(origin.y) ? origin.y : 1.5) + 1.4;
    const oz = origin.z;
    const tx = target.x;
    const ty = (isFinite(target.y) ? target.y : 2.0) + 2.2;
    const tz = target.z;
    const dx = tx - ox;
    const dz = tz - oz;
    const dist = Math.hypot(dx, dz);
    const arcLift = clamp(dist * 0.22, 4.5, 22.0);
    const mx = (ox + tx) * 0.5;
    const my = Math.max(oy, ty) + arcLift;
    const mz = (oz + tz) * 0.5;
    const inv = 1 - t;
    const x = inv * inv * ox + 2 * inv * t * mx + t * t * tx;
    const y = inv * inv * oy + 2 * inv * t * my + t * t * ty;
    const z = inv * inv * oz + 2 * inv * t * mz + t * t * tz;
    if (out) {
      out.x = x;
      out.y = y;
      out.z = z;
      return out;
    }
    return { x, y, z };
  }

  function computeGullPose(seed, t) {
    const phase = seed.phase + t * seed.speed;
    const x = seed.cx + Math.cos(phase) * seed.radius;
    const z = seed.cz + Math.sin(phase) * seed.radius;
    const y = seed.baseY + Math.sin(t * 0.7 + seed.phase) * 0.85;
    const yaw = Math.atan2(-Math.sin(phase), Math.cos(phase));
    const bank = -0.22;
    const flap = 0.72 + Math.sin(t * seed.flapRate + seed.phase * 2.1) * 0.28;
    return { x, y, z, yaw, bank, flap };
  }

  function computeButterflyPose(seed, t) {
    const a = seed.phase + t * seed.speed;
    const x = seed.cx + Math.sin(a) * seed.radius;
    const z = seed.cz + Math.sin(a * 2.0) * (seed.radius * 0.55);
    const y = seed.baseY + Math.cos(a * 3.0) * 0.35;
    const yaw = Math.atan2(Math.cos(a), Math.cos(a * 2.0) * 1.1);
    const wingScale = 0.38 + Math.abs(Math.sin(t * seed.flapRate + seed.phase)) * 0.72;
    return { x, y, z, yaw, wingScale };
  }

  function computeBuoyPose(seed, t) {
    const bob = Math.sin(t * 1.45 + seed.phase) * 0.14;
    const swayX = Math.sin(t * 1.15 + seed.phase) * 0.085;
    const swayZ = Math.cos(t * 0.95 + seed.phase * 1.3) * 0.075;
    const pulse = 0.92 + Math.sin(t * 2.6 + seed.phase) * 0.14;
    return { x: seed.x, y: seed.baseY + bob, z: seed.z, swayX, swayZ, pulse };
  }

  function computeSprayScale(camDist, baseScale) {
    const d = isFinite(camDist) && camDist > 0 ? camDist : 25;
    return clamp(baseScale * (d / 28), baseScale * 0.75, baseScale * 2.4);
  }

  // ---------- Low-Poly Geometry Builders (WebGL2 BufferGeometry) ----------

  function buildGullGeometry(THREE) {
    // Folded low-poly gull with explicit vertex colors (warm white wings, slate tips, gold beak hint).
    const positions = new Float32Array([
      // Left wing (top facing +Y, CCW from above)
      0.0, 0.0, 0.18,    0.0, 0.0, -0.22,    -0.95, 0.22, -0.08,
      // Right wing (top facing +Y, CCW from above)
      0.0, 0.0, -0.22,   0.0, 0.0, 0.18,      0.95, 0.22, -0.08,
      // Body/beak nose dart (top facing +Y, CCW from above)
      -0.14, -0.04, 0.12,  0.0, 0.02, 0.42,   0.14, -0.04, 0.12
    ]);
    const colors = new Float32Array([
      0.97, 0.97, 0.95,  0.94, 0.95, 0.93,  0.62, 0.67, 0.74,
      0.94, 0.95, 0.93,  0.97, 0.97, 0.95,  0.62, 0.67, 0.74,
      0.95, 0.94, 0.90,  0.96, 0.76, 0.26,  0.95, 0.94, 0.90
    ]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }

  function buildButterflyGeometry(THREE) {
    const positions = new Float32Array([
      // Left wing (top facing +Y, CCW from above)
      0.0, 0.0, 0.06,  -0.18, 0.04, -0.14,  -0.22, 0.09, 0.14,
      0.0, 0.0, 0.06,   0.0, 0.0, -0.08,    -0.18, 0.04, -0.14,
      // Right wing (top facing +Y, CCW from above)
      0.0, 0.0, -0.08,  0.22, 0.09, 0.14,    0.18, 0.04, -0.14,
      0.0, 0.0, -0.08,  0.0, 0.0, 0.06,      0.22, 0.09, 0.14
    ]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    return geo;
  }

  function buildLanternGeometry(THREE, propKit) {
    if (propKit && typeof propKit.cBox === "function") {
      return propKit.cBox(0.56, 0.72, 0.56, 0.08);
    }
    return new THREE.BoxGeometry(0.52, 0.68, 0.52);
  }

  function buildSprayGeometry(THREE) {
    if (typeof THREE.OctahedronGeometry === "function") {
      return new THREE.OctahedronGeometry(0.22, 0);
    }
    return new THREE.BoxGeometry(0.24, 0.24, 0.24);
  }

  function buildBeaconBeadGeometry(THREE, propKit) {
    if (propKit && typeof propKit.cBox === "function") {
      return propKit.cBox(0.46, 0.46, 0.68, 0.09);
    }
    return new THREE.OctahedronGeometry(0.32, 0);
  }

  // ---------- Legacy PropKit Upgrade Helpers ----------

  function hasTextureMap(mat) {
    if (!mat) return false;
    if (Array.isArray(mat)) {
      for (let i = 0; i < mat.length; i++) {
        if (mat[i] && mat[i].map) return true;
      }
      return false;
    }
    return !!mat.map;
  }

  function isEligibleLegacyBox(obj) {
    if (!obj || !obj.isMesh || obj.isInstancedMesh) return false;
    if (obj.userData && (obj.userData.noMerge || obj.userData.dynamic || obj.userData.propKitUpgraded)) {
      return false;
    }
    if (hasTextureMap(obj.material)) return false;
    const name = obj.name || "";
    if (/boat|buoy|gull|palm|water|ocean|sky|flag|pennant|door|wheel|camera|light/i.test(name)) {
      return false;
    }
    return !!(obj.geometry && obj.geometry.type === "BoxGeometry");
  }

  function upgradeLegacyBoxes(root, THREE, propKit) {
    const summary = { inspected: 0, upgraded: 0, mergedGroups: 0, skipped: 0, deferredDisposals: 0 };
    if (!root || !THREE || !propKit || typeof propKit.cBox !== "function") {
      return summary;
    }
    const eligible = [];
    const geoRefCounts = new Map();
    root.traverse((obj) => {
      if (!obj || !obj.isMesh) return;
      summary.inspected++;
      if (obj.geometry) {
        geoRefCounts.set(obj.geometry, (geoRefCounts.get(obj.geometry) || 0) + 1);
      }
      if (isEligibleLegacyBox(obj)) {
        eligible.push(obj);
      } else {
        summary.skipped++;
      }
    });
    for (let i = 0; i < eligible.length; i++) {
      const mesh = eligible[i];
      const oldGeo = mesh.geometry;
      const p = oldGeo && oldGeo.parameters;
      if (!p || !isFinite(p.width) || !isFinite(p.height) || !isFinite(p.depth)) {
        summary.skipped++;
        continue;
      }
      const bevel = Math.max(0.008, Math.min(0.08, Math.min(p.width, p.height, p.depth) * 0.14));
      const nextGeo = propKit.cBox(p.width, p.height, p.depth, bevel);
      const remaining = (geoRefCounts.get(oldGeo) || 1) - 1;
      geoRefCounts.set(oldGeo, remaining);
      if (remaining <= 0 && oldGeo && typeof oldGeo.dispose === "function") {
        oldGeo.dispose();
      } else if (remaining > 0) {
        summary.deferredDisposals++;
      }
      mesh.geometry = nextGeo;
      mesh.userData = mesh.userData || {};
      mesh.userData.propKitUpgraded = true;
      summary.upgraded++;
    }
    return summary;
  }

  function buildLegacyDockCluster(THREE, propKit, opts) {
    const o = opts || {};
    const group = new THREE.Group();
    group.name = o.name || "ca-t3-dock-cluster";
    const wood = (propKit && propKit.PALETTE && propKit.PALETTE.woodWarm) || 0x9c6b3f;
    const dark = (propKit && propKit.PALETTE && propKit.PALETTE.woodDark) || 0x6b4628;
    const brass = (propKit && propKit.PALETTE && propKit.PALETTE.brass) || 0xd6a947;

    const specs = [
      { w: 0.44, h: 1.05, d: 0.44, x: -1.6, y: 0.52, z: 0, color: dark },
      { w: 0.44, h: 1.05, d: 0.44, x: 1.6, y: 0.52, z: 0, color: dark },
      { w: 0.92, h: 0.62, d: 0.76, x: -0.55, y: 0.31, z: -0.25, color: wood },
      { w: 0.68, h: 0.52, d: 0.68, x: 0.58, y: 0.26, z: 0.18, color: wood },
      { w: 0.26, h: 0.34, d: 0.26, x: 1.6, y: 1.18, z: 0, color: brass }
    ];

    if (propKit && typeof propKit.createMerger === "function" && typeof propKit.cBox === "function") {
      const merger = propKit.createMerger({ cellSize: 32, paintVertexColors: true });
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.76, metalness: 0.08 });
      for (let i = 0; i < specs.length; i++) {
        const s = specs[i];
        const geo = propKit.cBox(s.w, s.h, s.d, 0.045);
        const m4 = new THREE.Matrix4().makeTranslation(s.x, s.y, s.z);
        merger.add(geo, m4, s.color, "dock-cluster");
        if (typeof geo.dispose === "function") geo.dispose();
      }
      const built = merger.build(() => mat);
      const meshes = built && Array.isArray(built.meshes) ? built.meshes : [];
      const disposables = [mat];
      for (let i = 0; i < meshes.length; i++) {
        const m = meshes[i];
        group.add(m);
        if (m && m.geometry) disposables.push(m.geometry);
      }
      if (typeof merger.dispose === "function") merger.dispose(false);
      return { group, drawCount: meshes.length, disposables };
    }

    const fallbackGeo = new THREE.BoxGeometry(0.6, 0.6, 0.6);
    const fallbackMat = new THREE.MeshStandardMaterial({ color: wood, roughness: 0.8 });
    const inst = new THREE.InstancedMesh(fallbackGeo, fallbackMat, specs.length);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      dummy.position.set(s.x, s.y, s.z);
      dummy.scale.set(s.w / 0.6, s.h / 0.6, s.d / 0.6);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
    return { group, drawCount: 1, disposables: [fallbackGeo, fallbackMat] };
  }

  // ---------- Main Instance Factory ----------

  let activeHandle = null;

  function create(opts) {
    const o = opts || {};
    const w = o.window || getWin();
    const d = o.document || getDoc();
    const THREE = o.THREE || (w && w.THREE);
    if (!THREE) {
      throw new Error("CAWorldAmbientT3.create requires THREE (WebGL2)");
    }
    const caInit = getCA(w);
    const scene = o.scene || (caInit && caInit.scene);
    if (!scene) {
      throw new Error("CAWorldAmbientT3.create requires a Three.js scene");
    }
    const propKit = o.propKit || (w && w.PropKit) || null;
    const targets = Array.isArray(o.targets) && o.targets.length ? o.targets : DEFAULT_TARGETS;
    const buoys = Array.isArray(o.buoys) && o.buoys.length ? o.buoys : DEFAULT_BUOYS;

    const gullCount = Math.max(1, Math.min(24, o.gullCount || 12));
    const butterflyCount = Math.max(1, Math.min(32, o.butterflyCount || 18));
    const buoyCount = Math.max(1, Math.min(24, buoys.length));
    const sprayCount = Math.max(1, Math.min(48, o.sprayCount || 24));
    const arcBeadCount = Math.max(6, Math.min(24, o.arcBeadCount || 14));

    const root = new THREE.Group();
    root.name = "ca-t3-ambient-root";
    const disposables = [];
    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();
    const tmpArcPt = { x: 0, y: 0, z: 0 };
    const tmpNextPt = { x: 0, y: 0, z: 0 };

    // 1. Soaring Low-Poly Seagulls (1 instanced draw)
    const gullGeo = buildGullGeometry(THREE);
    const gullMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      fog: false
    });
    const gulls = new THREE.InstancedMesh(gullGeo, gullMat, gullCount);
    gulls.name = "ca-t3-gulls";
    gulls.frustumCulled = false;
    gulls.castShadow = false;
    gulls.receiveShadow = false;
    const gullSeeds = [];
    for (let i = 0; i < gullCount; i++) {
      const anchor = targets[i % targets.length];
      gullSeeds.push({
        cx: anchor.x,
        cz: anchor.z,
        radius: 10 + (i % 4) * 5.5,
        baseY: 9.5 + (i % 5) * 2.1,
        speed: 0.16 + (i % 3) * 0.055,
        flapRate: 4.8 + (i % 4) * 0.7,
        phase: i * 1.17
      });
    }
    root.add(gulls);
    disposables.push(gullGeo, gullMat);

    // 2. Coastal Butterflies (1 instanced draw)
    const bfGeo = buildButterflyGeometry(THREE);
    const bfMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      fog: false
    });
    const butterflies = new THREE.InstancedMesh(bfGeo, bfMat, butterflyCount);
    butterflies.name = "ca-t3-butterflies";
    butterflies.frustumCulled = false;
    butterflies.castShadow = false;
    butterflies.receiveShadow = false;
    const bfSeeds = [];
    for (let i = 0; i < butterflyCount; i++) {
      const anchor = targets[i % Math.min(3, targets.length)];
      bfSeeds.push({
        cx: anchor.x + Math.cos(i * 2.1) * 4.5,
        cz: anchor.z + Math.sin(i * 2.1) * 4.5,
        radius: 1.6 + (i % 3) * 0.85,
        baseY: 1.35 + (i % 4) * 0.35,
        speed: 0.9 + (i % 4) * 0.22,
        flapRate: 11.0 + (i % 3) * 2.2,
        phase: i * 0.83
      });
      tmpColor.setHex(BUTTERFLY_PALETTE[i % BUTTERFLY_PALETTE.length]);
      if (typeof butterflies.setColorAt === "function") {
        butterflies.setColorAt(i, tmpColor);
      }
    }
    if (butterflies.instanceColor) butterflies.instanceColor.needsUpdate = true;
    root.add(butterflies);
    disposables.push(bfGeo, bfMat);

    // 3. Swaying Buoy Lanterns (1 instanced draw)
    const buoyGeo = buildLanternGeometry(THREE, propKit);
    const buoyMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      fog: false
    });
    if (typeof buoyMat.onBeforeCompile === "function") {
      buoyMat.customProgramCacheKey = () => "ca-buoy-fresnel-glint-v3";
      buoyMat.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vBuoyViewNormal;\nvarying vec3 vBuoyViewDir;\nvarying vec3 vBuoyWorldNormal;")
          .replace(
            "#include <project_vertex>",
            "#include <project_vertex>\nvec3 bObjN = normal;\n#ifdef USE_INSTANCING\nbObjN = mat3(instanceMatrix) * bObjN;\n#endif\nvec3 bViewN = normalMatrix * bObjN;\nvBuoyViewNormal = bViewN / max(length(bViewN), 1e-5);\nvec3 bViewV = -mvPosition.xyz;\nvBuoyWorldNormal = mat3(modelMatrix) * bObjN;\nvBuoyViewDir = bViewV / max(length(bViewV), 1e-5);"
          );
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vBuoyViewNormal;\nvarying vec3 vBuoyViewDir;\nvarying vec3 vBuoyWorldNormal;")
          .replace(
            "#include <color_fragment>",
            "#include <color_fragment>\nvec3 bN = vBuoyViewNormal / max(length(vBuoyViewNormal), 1e-5);\nvec3 bV = vBuoyViewDir / max(length(vBuoyViewDir), 1e-5);\nfloat bF = pow(1.0 - clamp(abs(dot(bN, bV)), 0.0, 1.0), 2.4);\nvec3 bWN = vBuoyWorldNormal / max(length(vBuoyWorldNormal), 1e-5);\nfloat bLight = max(dot(bWN, normalize(vec3(-0.45, 0.8, 0.4))), 0.0);\ndiffuseColor.rgb *= 0.48 + 0.52 * bLight;\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.96, 0.82), bF * 0.20);"
          );
      };
    }
    const buoyLanterns = new THREE.InstancedMesh(buoyGeo, buoyMat, buoyCount);
    buoyLanterns.name = "ca-t3-buoy-lanterns";
    buoyLanterns.frustumCulled = false;
    buoyLanterns.castShadow = false;
    buoyLanterns.receiveShadow = false;
    const buoySeeds = [];
    for (let i = 0; i < buoyCount; i++) {
      const b = buoys[i];
      buoySeeds.push({
        x: b.x,
        z: b.z,
        baseY: isFinite(b.y) ? b.y : 1.05,
        phase: i * 0.95
      });
      tmpColor.setHex(isFinite(b.color) ? b.color : 0xffb300);
      if (typeof buoyLanterns.setColorAt === "function") {
        buoyLanterns.setColorAt(i, tmpColor);
      }
    }
    if (buoyLanterns.instanceColor) buoyLanterns.instanceColor.needsUpdate = true;
    root.add(buoyLanterns);
    disposables.push(buoyGeo, buoyMat);

    // 4. Distance-Scaled Sea Spray Glints (1 instanced draw)
    const sprayGeo = buildSprayGeometry(THREE);
    const sprayMat = new THREE.MeshBasicMaterial({
      color: 0xe3f6ff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      fog: false
    });
    const seaSpray = new THREE.InstancedMesh(sprayGeo, sprayMat, sprayCount);
    seaSpray.name = "ca-t3-sea-spray";
    seaSpray.frustumCulled = false;
    seaSpray.castShadow = false;
    seaSpray.receiveShadow = false;
    const spraySeeds = [];
    for (let i = 0; i < sprayCount; i++) {
      const b = buoys[i % buoys.length];
      const ang = (i / sprayCount) * Math.PI * 2;
      spraySeeds.push({
        x: b.x + Math.cos(ang) * 1.4,
        z: b.z + Math.sin(ang) * 1.4,
        phase: i * 0.71,
        baseScale: 0.75 + (i % 3) * 0.2
      });
    }
    root.add(seaSpray);
    disposables.push(sprayGeo, sprayMat);

    // 5. Gentle Wayfinding Beacon Arc (1 instanced draw)
    const arcGeo = buildBeaconBeadGeometry(THREE, propKit);
    const arcMat = new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      fog: false
    });
    const wayfindingArc = new THREE.InstancedMesh(arcGeo, arcMat, arcBeadCount);
    wayfindingArc.name = "ca-t3-wayfinding-arc";
    wayfindingArc.frustumCulled = false;
    wayfindingArc.castShadow = false;
    wayfindingArc.receiveShadow = false;
    root.add(wayfindingArc);
    disposables.push(arcGeo, arcMat);

    scene.add(root);

    let animTime = 0;
    let lastTargetId = null;
    let pausedFrames = 0;
    let activeFrames = 0;
    let disposed = false;

    function applyAmbientPose(t, camPos) {
      for (let i = 0; i < gullCount; i++) {
        const p = computeGullPose(gullSeeds[i], t);
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.yaw, p.bank);
        dummy.scale.set(1.0, p.flap, 1.0);
        dummy.updateMatrix();
        gulls.setMatrixAt(i, dummy.matrix);
      }
      gulls.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < butterflyCount; i++) {
        const p = computeButterflyPose(bfSeeds[i], t);
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(p.wingScale, 1.0, 1.0);
        dummy.updateMatrix();
        butterflies.setMatrixAt(i, dummy.matrix);
      }
      butterflies.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < buoyCount; i++) {
        const p = computeBuoyPose(buoySeeds[i], t);
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.swayX, 0, p.swayZ);
        dummy.scale.set(p.pulse, p.pulse, p.pulse);
        dummy.updateMatrix();
        buoyLanterns.setMatrixAt(i, dummy.matrix);
      }
      buoyLanterns.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < sprayCount; i++) {
        const s = spraySeeds[i];
        const cycle = (t * 0.65 + s.phase) % 1;
        const dx = camPos ? camPos.x - s.x : 0;
        const dz = camPos ? camPos.z - s.z : 28;
        const sc = computeSprayScale(Math.hypot(dx, dz), s.baseScale) * (0.45 + Math.sin(cycle * Math.PI) * 0.7);
        dummy.position.set(s.x, 0.28 + cycle * 1.15, s.z);
        dummy.rotation.set(0, t * 0.8 + s.phase, 0);
        dummy.scale.set(sc, sc * 0.8, sc);
        dummy.updateMatrix();
        seaSpray.setMatrixAt(i, dummy.matrix);
      }
      seaSpray.instanceMatrix.needsUpdate = true;
    }

    function applyWayfindingArc(origin, visited, t, animate) {
      const target = selectNextTarget(origin, targets, visited);
      if (!target) {
        wayfindingArc.visible = false;
        lastTargetId = null;
        return null;
      }
      wayfindingArc.visible = true;
      lastTargetId = target.id;
      for (let i = 0; i < arcBeadCount; i++) {
        const baseU = (i + 0.5) / arcBeadCount;
        const u = animate ? (baseU + ((t * 0.14) % (1 / arcBeadCount))) : baseU;
        const clampedU = clamp(u, 0.04, 0.96);
        computeArcPoint(origin, target, clampedU, tmpArcPt);
        computeArcPoint(origin, target, Math.min(0.99, clampedU + 0.03), tmpNextPt);
        const yaw = Math.atan2(tmpNextPt.x - tmpArcPt.x, tmpNextPt.z - tmpArcPt.z);
        const pulse = animate ? (0.8 + Math.sin(t * 3.0 - i * 0.55) * 0.22) : 0.88;
        dummy.position.set(tmpArcPt.x, tmpArcPt.y, tmpArcPt.z);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(pulse, pulse * 0.75, pulse * 1.2);
        dummy.updateMatrix();
        wayfindingArc.setMatrixAt(i, dummy.matrix);
      }
      wayfindingArc.instanceMatrix.needsUpdate = true;
      return target;
    }

    // Paint initial static resting pose once so paused/reduced-motion frames look complete.
    const defaultOrigin = o.origin || { x: 0, y: 1.5, z: 0 };
    applyAmbientPose(0, null);
    applyWayfindingArc(defaultOrigin, o.visited || null, 0, false);

    function onVisibilityChange() {
      // Strictly passive listener: when hidden, step() early-returns without mutating state.
      if (d && d.hidden) {
        pausedFrames += 1;
      }
    }
    let osMq = null;
    function onMotionPrefChange() {
      if (prefersOsReducedMotion(w)) {
        applyWayfindingArc(defaultOrigin, o.visited || null, animTime, false);
      }
    }
    if (d && typeof d.addEventListener === "function") {
      d.addEventListener("visibilitychange", onVisibilityChange);
    }
    if (w && typeof w.matchMedia === "function") {
      osMq = w.matchMedia("(prefers-reduced-motion: reduce)");
      if (osMq && typeof osMq.addEventListener === "function") {
        osMq.addEventListener("change", onMotionPrefChange);
      }
    }

    function step(dt, context) {
      if (disposed) return false;
      const ctx = context || {};
      const hide = typeof o.shouldHide === "function" ? !!o.shouldHide() : false;
      if (hide) {
        root.visible = false;
        pausedFrames += 1;
        return false;
      }
      root.visible = true;

      const animate = shouldAnimate({
        window: w,
        document: d,
        reduceMotion: ctx.reduceMotion,
        osReducedMotion: ctx.osReducedMotion
      });
      if (!animate) {
        pausedFrames += 1;
        return false;
      }

      const safeDt = clampDt(dt);
      if (safeDt <= 0) {
        pausedFrames += 1;
        return false;
      }
      animTime += safeDt;
      activeFrames += 1;

      const ca = getCA(w);
      const origin = ctx.origin || resolvePlayerOrigin(ca, defaultOrigin);
      const visited = resolveVisited(w, ca, ctx.visited);
      const camPos = ctx.camPos || (ca && ca.camera && ca.camera.position) || null;

      applyAmbientPose(animTime, camPos);
      applyWayfindingArc(origin, visited, animTime, true);
      return true;
    }

    function getStats() {
      return {
        version: VERSION,
        disposed,
        drawCalls: 5,
        counts: {
          gulls: gullCount,
          butterflies: butterflyCount,
          buoyLanterns: buoyCount,
          seaSpray: sprayCount,
          wayfindingBeads: arcBeadCount
        },
        activeFrames,
        pausedFrames,
        animTime,
        lastTargetId
      };
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      if (d && typeof d.removeEventListener === "function") {
        d.removeEventListener("visibilitychange", onVisibilityChange);
      }
      if (osMq && typeof osMq.removeEventListener === "function") {
        osMq.removeEventListener("change", onMotionPrefChange);
      }
      if (root.parent && typeof root.parent.remove === "function") {
        root.parent.remove(root);
      }
      for (let i = 0; i < disposables.length; i++) {
        const res = disposables[i];
        if (res && typeof res.dispose === "function") {
          res.dispose();
        }
      }
      disposables.length = 0;
      if (activeHandle && activeHandle.root === root) {
        activeHandle = null;
      }
    }

    return { root, step, getStats, dispose, upgradeLegacyBoxes, buildLegacyDockCluster };
  }

  function attach(opts) {
    if (activeHandle && !(typeof activeHandle.getStats === "function" && activeHandle.getStats().disposed)) {
      return activeHandle;
    }
    const handle = create(opts);
    activeHandle = handle;
    return handle;
  }

  const API = Object.freeze({
    VERSION,
    DEFAULT_TARGETS,
    DEFAULT_BUOYS,
    isMotionPaused,
    shouldAnimate,
    selectNextTarget,
    computeArcPoint,
    computeGullPose,
    computeButterflyPose,
    computeBuoyPose,
    computeSprayScale,
    upgradeLegacyBoxes,
    buildLegacyDockCluster,
    create,
    attach
  });

  if (typeof window !== "undefined") {
    window.CAWorldAmbientT3 = API;
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = API;
  }
})();
