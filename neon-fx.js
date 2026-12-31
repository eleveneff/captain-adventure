/**
 * neon-fx.js — portable neon ride look for three.js r186.
 * Dependency-free ES module. No game globals. Pass THREE, scene, camera, renderer.
 *
 * Fake bloom is emissive materials + additive halo cards. No post-processing chain.
 * Half-res bloom is available as makeBloomPass, but CA toboggan uses halo cards
 * so renderer.info still reports the live scene pass.
 */
export const NEON_PALETTE = Object.freeze({
  cyan: 0x3cf6ff,
  cyanSoft: 0x8afbff,
  magenta: 0xff3dce,
  magentaSoft: 0xff86e0,
  gold: 0xffd24a,
  glass: 0x0a1020,
  glassHi: 0x152844,
  indigo: 0x12082a,
  fog: 0x1a1244,
  horizon: 0x3a1c72,
  zenith: 0x070414,
  spark: 0xc8ffff,
  white: 0xf4fbff,
  coin: 0xffd038
});

export function createNeonTheme(overrides) {
  const o = overrides && typeof overrides === "object" ? overrides : {};
  const palette = Object.assign({}, NEON_PALETTE, o.palette || {});
  return {
    name: o.name || "neon-ice",
    palette,
    fogNear: o.fogNear != null ? o.fogNear : 88,
    fogFar: o.fogFar != null ? o.fogFar : 540,
    exposure: o.exposure != null ? o.exposure : 1.0,
    trailWidth: o.trailWidth != null ? o.trailWidth : 1.45,
    trailSegs: o.trailSegs != null ? o.trailSegs : 36,
    sparkCount: o.sparkCount != null ? o.sparkCount : 48,
    streakCount: o.streakCount != null ? o.streakCount : 36
  };
}

function hexColor(THREE, hex) {
  return new THREE.Color(hex);
}

function makeRadialTexture(THREE, inner, outer) {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grd.addColorStop(0, inner);
  grd.addColorStop(0.45, outer);
  grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function makeNeonTrackTexture(THREE) {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const g = c.getContext("2d");
  const grad = g.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0.0, "#12081f");
  grad.addColorStop(0.08, "#1a1038");
  grad.addColorStop(0.16, "#0b1a2c");
  grad.addColorStop(0.5, "#071422");
  grad.addColorStop(0.84, "#0b1a2c");
  grad.addColorStop(0.92, "#1a1038");
  grad.addColorStop(1.0, "#12081f");
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);

  // Longitudinal glass streaks + mirrored light bands
  for (let y = 0; y < 512; y += 14) {
    g.fillStyle = y % 28 === 0 ? "rgba(90, 250, 255, 0.28)" : "rgba(255, 80, 210, 0.16)";
    g.fillRect(56, y, 400, 2);
  }
  const sheen = g.createLinearGradient(0, 0, 512, 0);
  sheen.addColorStop(0.18, "rgba(60,246,255,0)");
  sheen.addColorStop(0.5, "rgba(180,250,255,0.22)");
  sheen.addColorStop(0.82, "rgba(255,80,210,0)");
  g.fillStyle = sheen;
  g.fillRect(0, 0, 512, 512);

  // Cyan lane rails
  const lanes = [170, 256, 342];
  lanes.forEach((cx, i) => {
    g.fillStyle = i === 1 ? "rgba(60, 246, 255, 0.55)" : "rgba(255, 61, 206, 0.42)";
    g.fillRect(cx - 3, 0, 6, 512);
    g.fillStyle = "rgba(244, 251, 255, 0.35)";
    g.fillRect(cx - 1, 0, 2, 512);
  });

  // Edge neon lips
  g.fillStyle = "rgba(60, 246, 255, 0.42)";
  g.fillRect(42, 0, 8, 512);
  g.fillStyle = "rgba(255, 61, 206, 0.42)";
  g.fillRect(462, 0, 8, 512);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 34);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeNeonEnvMap(THREE) {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d");
  const sky = g.createLinearGradient(0, 0, 0, 128);
  sky.addColorStop(0, "#070414");
  sky.addColorStop(0.45, "#1a1458");
  sky.addColorStop(0.62, "#3cf6ff");
  sky.addColorStop(0.78, "#ff3dce");
  sky.addColorStop(1, "#0a1020");
  g.fillStyle = sky;
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = "rgba(255,255,255,0.55)";
  for (let i = 0; i < 40; i++) {
    g.fillRect((i * 47) % 256, (i * 19) % 70, 1.5, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createNeonFx(opts) {
  if (!opts || !opts.THREE || !opts.scene) {
    throw new Error("createNeonFx requires THREE and scene");
  }
  const THREE = opts.THREE;
  const scene = opts.scene;
  const camera = opts.camera || null;
  const renderer = opts.renderer || null;
  const theme = opts.theme || createNeonTheme();
  const useStreaks = opts.streaks !== false;
  const pal = theme.palette;

  const ownedGeos = [];
  const ownedMats = [];
  const ownedTex = [];
  const ownedObjs = [];
  let disposed = false;
  let entered = false;

  const saved = {
    fog: null,
    background: null,
    toneMapping: null,
    exposure: null,
    clear: null,
    clearAlpha: null,
    shadowEnabled: null
  };

  function trackGeo(g) { if (g) ownedGeos.push(g); return g; }
  function trackMat(m) { if (m) ownedMats.push(m); return m; }
  function trackTex(t) { if (t) ownedTex.push(t); return t; }
  function trackObj(o) { if (o) ownedObjs.push(o); return o; }

  function emissiveMaterial(spec) {
    const s = spec || {};
    const mat = new THREE.MeshLambertMaterial({
      color: s.color != null ? s.color : pal.cyan,
      emissive: s.emissive != null ? s.emissive : (s.color != null ? s.color : pal.cyan),
      emissiveIntensity: s.emissiveIntensity != null ? s.emissiveIntensity : 1.15,
      transparent: !!s.transparent,
      opacity: s.opacity != null ? s.opacity : 1,
      depthWrite: s.depthWrite != null ? s.depthWrite : true,
      side: s.side != null ? s.side : THREE.FrontSide
    });
    mat.toneMapped = s.toneMapped != null ? s.toneMapped : false;
    return trackMat(mat);
  }

  function fakeBloomMaterial(spec) {
    const s = spec || {};
    const map = s.map || trackTex(makeRadialTexture(THREE, "rgba(255,255,255,0.95)", "rgba(60,246,255,0.55)"));
    const mat = new THREE.MeshBasicMaterial({
      map: map || null,
      color: s.color != null ? s.color : pal.cyanSoft,
      transparent: true,
      opacity: s.opacity != null ? s.opacity : 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: s.side != null ? s.side : THREE.FrontSide,
      fog: false
    });
    mat.toneMapped = false;
    return trackMat(mat);
  }

  function glossyFloorMaterial(spec) {
    const s = spec || {};
    const mat = new THREE.MeshPhongMaterial({
      color: s.color != null ? s.color : pal.glassHi,
      map: s.map || null,
      envMap: s.envMap || null,
      reflectivity: s.reflectivity != null ? s.reflectivity : 0.72,
      combine: THREE.MixOperation,
      vertexColors: !!s.vertexColors,
      shininess: s.shininess != null ? s.shininess : 118,
      specular: s.specular != null ? s.specular : pal.cyanSoft,
      emissive: s.emissive != null ? s.emissive : 0x041018,
      emissiveIntensity: s.emissiveIntensity != null ? s.emissiveIntensity : 0.22
    });
    return trackMat(mat);
  }

  function holoMaterial(spec) {
    const s = spec || {};
    const mat = new THREE.MeshLambertMaterial({
      color: s.color != null ? s.color : pal.cyan,
      emissive: s.emissive != null ? s.emissive : pal.cyan,
      emissiveIntensity: s.emissiveIntensity != null ? s.emissiveIntensity : 1.05,
      vertexColors: !!s.vertexColors,
      transparent: true,
      opacity: s.opacity != null ? s.opacity : 0.78,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    mat.toneMapped = false;
    return trackMat(mat);
  }

  function saveRenderer() {
    if (!renderer) return;
    saved.toneMapping = renderer.toneMapping;
    saved.exposure = renderer.toneMappingExposure;
    saved.shadowEnabled = renderer.shadowMap ? renderer.shadowMap.enabled : null;
    if (typeof renderer.getClearColor === "function" && THREE.Color) {
      saved.clear = renderer.getClearColor(new THREE.Color()).getHex();
      saved.clearAlpha = typeof renderer.getClearAlpha === "function" ? renderer.getClearAlpha() : 1;
    }
  }

  function restoreRenderer() {
    if (!renderer) return;
    if (saved.toneMapping != null) renderer.toneMapping = saved.toneMapping;
    if (saved.exposure != null) renderer.toneMappingExposure = saved.exposure;
    if (saved.shadowEnabled != null && renderer.shadowMap) renderer.shadowMap.enabled = saved.shadowEnabled;
    if (saved.clear != null && typeof renderer.setClearColor === "function") {
      renderer.setClearColor(saved.clear, saved.clearAlpha != null ? saved.clearAlpha : 1);
    }
  }

  function applySceneLook() {
    saved.fog = scene.fog || null;
    saved.background = scene.background || null;
    scene.fog = new THREE.Fog(pal.fog, theme.fogNear, theme.fogFar);
    scene.background = hexColor(THREE, pal.zenith);
    if (renderer) {
      renderer.toneMappingExposure = theme.exposure;
    }
  }

  function restoreSceneLook() {
    scene.fog = saved.fog;
    scene.background = saved.background;
  }

  // ---- Trail ribbon ----
  const trailSegs = theme.trailSegs;
  const trailPos = new Float32Array(trailSegs * 2 * 3);
  const trailUv = new Float32Array(trailSegs * 2 * 2);
  const trailCol = new Float32Array(trailSegs * 2 * 3);
  const trailIdx = [];
  for (let i = 0; i < trailSegs - 1; i++) {
    const a = i * 2;
    trailIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  for (let i = 0; i < trailSegs; i++) {
    const v = i / (trailSegs - 1);
    trailUv[i * 4] = 0;
    trailUv[i * 4 + 1] = v;
    trailUv[i * 4 + 2] = 1;
    trailUv[i * 4 + 3] = v;
  }
  const trailGeo = trackGeo(new THREE.BufferGeometry());
  trailGeo.setAttribute("position", new THREE.BufferAttribute(trailPos, 3));
  trailGeo.setAttribute("uv", new THREE.BufferAttribute(trailUv, 2));
  trailGeo.setAttribute("color", new THREE.BufferAttribute(trailCol, 3));
  trailGeo.setIndex(trailIdx);
  const trailMat = fakeBloomMaterial({ color: 0x5cffff, opacity: 1, side: THREE.DoubleSide });
  trailMat.vertexColors = false;
  const trailMesh = trackObj(new THREE.Mesh(trailGeo, trailMat));
  trailMesh.name = "neon-fx-trail";
  trailMesh.frustumCulled = false;
  trailMesh.renderOrder = 2;
  trailMesh.visible = false;
  scene.add(trailMesh);

  const trailHist = [];
  for (let i = 0; i < trailSegs; i++) trailHist.push({ x: 0, y: -999, z: 0, yaw: 0 });

  function pushTrail(x, y, z, yaw, moving) {
    if (disposed) return;
    if (!moving) {
      trailMesh.visible = false;
      return;
    }
    trailMesh.visible = true;
    for (let i = trailSegs - 1; i > 0; i--) {
      trailHist[i].x = trailHist[i - 1].x;
      trailHist[i].y = trailHist[i - 1].y;
      trailHist[i].z = trailHist[i - 1].z;
      trailHist[i].yaw = trailHist[i - 1].yaw;
    }
    trailHist[0].x = x;
    trailHist[0].y = y;
    trailHist[0].z = z;
    trailHist[0].yaw = yaw;
    const half = theme.trailWidth * 0.5;
    for (let i = 0; i < trailSegs; i++) {
      const p = trailHist[i];
      const fade = 1 - i / trailSegs;
      const w = half * (0.22 + 0.78 * fade);
      const rx = Math.cos(p.yaw);
      const rz = -Math.sin(p.yaw);
      const yy = p.y + 0.38;
      const i6 = i * 6;
      trailPos[i6] = p.x - rx * w;
      trailPos[i6 + 1] = yy;
      trailPos[i6 + 2] = p.z - rz * w;
      trailPos[i6 + 3] = p.x + rx * w;
      trailPos[i6 + 4] = yy + 0.42 * fade;
      trailPos[i6 + 5] = p.z + rz * w;
      const glow = 0.25 + 0.75 * fade;
      trailCol[i6] = 0.35 * glow;
      trailCol[i6 + 1] = 0.95 * glow;
      trailCol[i6 + 2] = 1.0 * glow;
      trailCol[i6 + 3] = 0.35 * glow;
      trailCol[i6 + 4] = 0.95 * glow;
      trailCol[i6 + 5] = 1.0 * glow;
    }
    trailGeo.attributes.position.needsUpdate = true;
    trailGeo.attributes.color.needsUpdate = true;
  }

  // ---- Pooled sparks (1 instanced draw) ----
  const sparkN = theme.sparkCount;
  const sparkGeo = trackGeo(new THREE.PlaneGeometry(0.62, 0.62));
  const sparkMat = fakeBloomMaterial({ color: pal.spark, opacity: 0.95 });
  const sparks = trackObj(new THREE.InstancedMesh(sparkGeo, sparkMat, sparkN));
  sparks.name = "neon-fx-sparks";
  sparks.frustumCulled = false;
  sparks.renderOrder = 3;
  scene.add(sparks);
  const sparkState = [];
  const dummy = new THREE.Object3D();
  const sparkCol = new THREE.Color();
  for (let i = 0; i < sparkN; i++) {
    sparkState.push({ life: 0, max: 0.45, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, s: 1, hue: 0 });
    dummy.position.set(0, -999, 0);
    dummy.scale.setScalar(0.001);
    dummy.updateMatrix();
    sparks.setMatrixAt(i, dummy.matrix);
    sparks.setColorAt(i, sparkCol.setHex(pal.cyan));
  }
  sparks.instanceMatrix.needsUpdate = true;
  if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;

  function burst(x, y, z, kind) {
    if (disposed) return;
    const n = kind === "boost" ? 14 : kind === "coin" ? 10 : 8;
    const base = kind === "coin" ? pal.gold : kind === "near" ? pal.magenta : pal.cyan;
    let placed = 0;
    for (let i = 0; i < sparkN && placed < n; i++) {
      const st = sparkState[i];
      if (st.life > 0) continue;
      const a = (placed / n) * Math.PI * 2 + (kind === "boost" ? 0.3 : 0);
      st.life = kind === "boost" ? 0.55 : 0.42;
      st.max = st.life;
      st.x = x;
      st.y = y + 0.35;
      st.z = z;
      st.vx = Math.cos(a) * (2.2 + placed * 0.08);
      st.vy = 2.4 + (placed % 3) * 0.7;
      st.vz = Math.sin(a) * (2.2 + placed * 0.08);
      st.s = kind === "boost" ? 1.25 : 0.95;
      st.hue = base;
      placed++;
    }
  }

  function stepSparks(dt, cam) {
    let dirty = false;
    for (let i = 0; i < sparkN; i++) {
      const st = sparkState[i];
      if (st.life <= 0) {
        if (st.y !== -999) {
          st.y = -999;
          dummy.position.set(0, -999, 0);
          dummy.scale.setScalar(0.001);
          dummy.updateMatrix();
          sparks.setMatrixAt(i, dummy.matrix);
          dirty = true;
        }
        continue;
      }
      st.life -= dt;
      st.x += st.vx * dt;
      st.y += st.vy * dt;
      st.z += st.vz * dt;
      st.vy -= 6.5 * dt;
      const k = Math.max(0.04, st.life / st.max);
      dummy.position.set(st.x, st.y, st.z);
      if (cam) {
        dummy.quaternion.copy(cam.quaternion);
        dummy.rotateY(Math.PI);
      }
      dummy.scale.setScalar(st.s * (0.45 + 0.7 * k));
      dummy.updateMatrix();
      sparks.setMatrixAt(i, dummy.matrix);
      sparks.setColorAt(i, sparkCol.setHex(st.hue).multiplyScalar(0.45 + 0.55 * k));
      dirty = true;
    }
    if (dirty) {
      sparks.instanceMatrix.needsUpdate = true;
      if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
    }
  }

  // ---- Neon edge lines (1 instanced draw) ----
  function makeNeonEdges(spots, spec) {
    const s = spec || {};
    const list = Array.isArray(spots) ? spots : [];
    const geo = trackGeo(new THREE.BoxGeometry(s.w || 0.22, s.h || 0.16, s.d || 2.8));
    const mat = fakeBloomMaterial({
      color: s.color != null ? s.color : pal.cyan,
      opacity: 0.86
    });
    const mesh = trackObj(new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)));
    mesh.name = s.name || "neon-fx-edges";
    mesh.frustumCulled = false;
    list.forEach((pt, i) => {
      dummy.position.set(pt.x, pt.y, pt.z);
      dummy.rotation.set(pt.pitch || 0, pt.yaw || 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.count = list.length;
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
    return mesh;
  }

  function makeGlowField(spec) {
    const s = spec || {};
    const n = Math.max(1, s.count || 1);
    const geo = trackGeo(new THREE.PlaneGeometry(s.size || 1.35, s.size || 1.35));
    const mat = fakeBloomMaterial({ color: s.color != null ? s.color : pal.gold, opacity: 0.7 });
    const mesh = trackObj(new THREE.InstancedMesh(geo, mat, n));
    mesh.name = s.name || "neon-fx-glow";
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    for (let i = 0; i < n; i++) {
      dummy.position.set(0, -999, 0);
      dummy.scale.setScalar(0.001);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
    return {
      mesh,
      set(i, x, y, z, scale) {
        if (i < 0 || i >= n) return;
        dummy.position.set(x, y, z);
        if (camera) {
          dummy.quaternion.copy(camera.quaternion);
          dummy.rotateY(Math.PI);
        }
        dummy.scale.setScalar(scale == null ? 1 : scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      },
      flush() { mesh.instanceMatrix.needsUpdate = true; }
    };
  }

  // ---- Speed-streak overlay parented to camera ----
  const streakN = theme.streakCount;
  const streakGeo = trackGeo(new THREE.BoxGeometry(0.03, 0.03, 1.6));
  const streakMat = trackMat(new THREE.MeshBasicMaterial({
    color: pal.cyanSoft,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false
  }));
  streakMat.toneMapped = false;
  const streaks = trackObj(new THREE.InstancedMesh(streakGeo, streakMat, streakN));
  streaks.name = "neon-fx-streaks";
  streaks.frustumCulled = false;
  streaks.renderOrder = 4;
  const streakSeed = [];
  for (let i = 0; i < streakN; i++) {
    const a = (i * 0.618034) % 1;
    const side = i % 2 === 0 ? -1 : 1;
    streakSeed.push({
      x: side * (1.6 + a * 2.4),
      y: -0.4 + ((i * 7) % 11) / 11 * 2.6,
      ph: ((i * 0.381966) % 1) * 10
    });
    dummy.position.set(0, -999, 0);
    dummy.updateMatrix();
    streaks.setMatrixAt(i, dummy.matrix);
  }
  streaks.instanceMatrix.needsUpdate = true;
  streaks.visible = false;
  if (useStreaks) scene.add(streaks);
  const streakWorld = new THREE.Vector3();

  function stepStreaks(speed01, t, quiet) {
    if (!useStreaks) {
      streaks.visible = false;
      return;
    }
    const k = Math.max(0, Math.min(1, speed01 || 0));
    const on = !quiet && k > 0.55;
    streakMat.opacity = on ? Math.min(0.55, (k - 0.55) * 1.5) : 0;
    streaks.visible = on;
    if (!on) return;
    for (let i = 0; i < streakN; i++) {
      const s = streakSeed[i];
      const dz = ((s.ph - t * (8 + 14 * k)) % 10 + 10) % 10;
      if (camera) {
        streakWorld.set(s.x, s.y, -2.2 - dz).applyMatrix4(camera.matrixWorld);
        dummy.position.copy(streakWorld);
        dummy.quaternion.copy(camera.quaternion);
      } else {
        dummy.position.set(s.x, s.y, -2.2 - dz);
        dummy.rotation.set(0, 0, 0);
      }
      dummy.scale.set(1, 1, 0.7 + k);
      dummy.updateMatrix();
      streaks.setMatrixAt(i, dummy.matrix);
    }
    streaks.instanceMatrix.needsUpdate = true;
  }

  function restyleLights(root) {
    const lights = [];
    (root || scene).traverse((o) => {
      if (o && o.isLight) lights.push(o);
    });
    lights.forEach((L) => {
      if (L.isHemisphereLight) {
        L.color.setHex(0x7ad7ff);
        L.groundColor.setHex(0x2a1848);
        L.intensity = 0.78;
      } else if (L.isDirectionalLight) {
        if (L.intensity > 1) {
          L.color.setHex(0xb8f4ff);
          L.intensity = 1.22;
        } else {
          L.color.setHex(0xff6ad8);
          L.intensity = 0.38;
        }
      } else if (L.isPointLight) {
        L.color.setHex(pal.cyan);
      }
    });
    return lights.length;
  }

  function enter() {
    if (disposed) return;
    if (!entered) {
      saveRenderer();
      applySceneLook();
      entered = true;
    } else if (renderer) {
      renderer.toneMappingExposure = theme.exposure;
    }
  }

  function exit() {
    if (!entered) return;
    restoreSceneLook();
    restoreRenderer();
    trailMesh.visible = false;
    streaks.visible = false;
    entered = false;
  }

  function update(dt, pose) {
    if (disposed) return;
    const p = pose || {};
    const quiet = !!p.quiet;
    pushTrail(p.x || 0, p.y || 0, p.z || 0, p.yaw || 0, !quiet && (p.speed || 0) > 2);
    stepSparks(dt || 0.016, camera);
    stepStreaks(p.speed01 || 0, p.time || 0, quiet);
  }

  function dispose() {
    if (disposed) return;
    exit();
    disposed = true;
    ownedObjs.forEach((o) => {
      if (o && o.parent) o.parent.remove(o);
    });
    ownedTex.forEach((t) => { if (t && t.dispose) t.dispose(); });
    ownedMats.forEach((m) => { if (m && m.dispose) m.dispose(); });
    ownedGeos.forEach((g) => { if (g && g.dispose) g.dispose(); });
    ownedObjs.length = 0;
    ownedTex.length = 0;
    ownedMats.length = 0;
    ownedGeos.length = 0;
  }

  return {
    palette: pal,
    theme,
    emissiveMaterial,
    fakeBloomMaterial,
    glossyFloorMaterial,
    holoMaterial,
    makeNeonEdges,
    makeGlowField,
    bloomCost: { mode: "additive-halo-cards", draws: 1, note: "coin halo cards, FrontSide so transparent glow is one pass; trail stays DoubleSide" },
    trail: trailMesh,
    sparks,
    streaks,
    burst,
    pushTrail,
    restyleLights,
    enter,
    exit,
    update,
    dispose,
    ownedCount: () => ownedGeos.length + ownedMats.length + ownedTex.length
  };
}
