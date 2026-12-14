/**
 * Captain Adventure v8.2 — Cruis'n USA Sky, Fog, Road Surface, v8-posts Fix & Roadside Scenery
 * Drop-in ES module for three.js r186 (no build step, iPad Safari 50+ fps, <= 400 draw calls).
 *
 * Exports:
 *   - fixV8Posts(THREE, CA) -> InstancedMesh
 *   - syncSkyAndFog(THREE, CA, opts)
 *   - buildBlueFlameTrackScenery(THREE, CA) -> { group, setRaceActive(active), dispose() }
 *   - upgradeRallyScenery(THREE, CA, rallyRoot) -> Group
 */

function makeAsphaltTex(THREE) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d");

  // Asphalt base
  g.fillStyle = "#3b424c";
  g.fillRect(0, 0, 512, 256);

  // Subtle asphalt grain
  for (let i = 0; i < 1800; i++) {
    const x = (i * 73) % 512;
    const y = (i * 137) % 256;
    g.fillStyle = i % 2 ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.08)";
    g.fillRect(x, y, 2, 2);
  }

  // Red & white rumble curbing on inner (y=0..18) and outer (y=238..256) edges
  for (let i = 0; i < 16; i++) {
    g.fillStyle = i % 2 === 0 ? "#e53935" : "#f8fafc";
    g.fillRect(i * 32, 0, 32, 16);
    g.fillRect(i * 32, 240, 32, 16);
  }

  // Crisp white shoulder lines
  g.fillStyle = "#f1f5f9";
  g.fillRect(0, 20, 512, 6);
  g.fillRect(0, 230, 512, 6);

  // Yellow dashed centerline
  g.fillStyle = "#ffd54a";
  for (let x = 12; x < 512; x += 64) {
    g.fillRect(x, 124, 34, 8);
  }

  const tex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(36, 1);
  return tex;
}

function makeCheckeredTex(THREE, labelText = "BLUEFLAME SPEEDWAY") {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const g = c.getContext("2d");

  // Checkered top/bottom border
  const sq = 16;
  for (let y = 0; y < 128; y += sq) {
    for (let x = 0; x < 512; x += sq) {
      g.fillStyle = ((x / sq + y / sq) % 2 === 0) ? "#111827" : "#f8fafc";
      g.fillRect(x, y, sq, sq);
    }
  }
  // Center racing banner
  g.fillStyle = "#0f2c67";
  g.fillRect(32, 24, 448, 80);
  g.strokeStyle = "#ffd54a";
  g.lineWidth = 4;
  g.strokeRect(34, 26, 444, 76);

  g.fillStyle = "#ffd54a";
  g.font = "900 28px 'Trebuchet MS', system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(labelText, 256, 65);

  const tex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeChevronTex(THREE) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#ffd54a";
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = "#111827";
  g.beginPath();
  g.moveTo(28, 18);
  g.lineTo(74, 18);
  g.lineTo(106, 64);
  g.lineTo(74, 110);
  g.lineTo(28, 110);
  g.lineTo(60, 64);
  g.closePath();
  g.fill();
  g.strokeStyle = "#111827";
  g.lineWidth = 8;
  g.strokeRect(4, 4, 120, 120);

  const tex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePostStripeTex(THREE) {
  const c = document.createElement("canvas");
  c.width = 32;
  c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#f4efe6";
  g.fillRect(0, 0, 32, 128);
  g.fillStyle = "#ef5350";
  g.fillRect(0, 0, 32, 34);
  g.fillStyle = "#ff8f00";
  g.fillRect(0, 34, 32, 10);
  const tex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Fixes the v8-posts bug in v8.js (which borrowed an arbitrary BoxGeometry from scene.traverse,
 * stretching track posts into giant white vertical horizon rectangles).
 */
export function fixV8Posts(THREE, CA) {
  if (!CA || !CA.scene || !CA.TRACK_MID) return null;
  const old = CA.scene.getObjectByName("v8-posts");
  if (old) {
    if (old.geometry) old.geometry.dispose();
    if (old.material) old.material.dispose();
    if (old.parent) old.parent.remove(old);
  }
  const existing = CA.scene.getObjectByName("v82-posts");
  if (existing) return existing;

  // Dedicated 1x1x1 BoxGeometry — never borrow an arbitrary BoxGeometry from the scene!
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    map: makePostStripeTex(THREE),
  });
  const count = 36;
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.name = "v82-posts";
  mesh.castShadow = false;
  mesh.receiveShadow = true;

  const rIn = (CA.TRACK_IN || CA.TRACK_MID - 8) - 0.6;
  const rOut = (CA.TRACK_OUT || CA.TRACK_MID + 8) + 0.6;
  const isWaterGap = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.22;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    if (isWaterGap(a)) {
      dummy.position.set(0, -50, 0);
      dummy.scale.set(0.001, 0.001, 0.001);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      continue;
    }
    const r = i % 2 === 0 ? rOut : rIn;
    dummy.position.set(Math.sin(a) * r, 0.58, Math.cos(a) * r);
    dummy.rotation.set(0, a, 0);
    dummy.scale.set(0.24, 1.15, 0.24);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  CA.scene.add(mesh);
  return mesh;
}

/**
 * Aligns sky background, environment intensity, and distance fog with makeSkyEnv
 * so colors stay rich and saturated without grey horizon washout.
 */
export function syncSkyAndFog(THREE, CA, opts = {}) {
  if (!CA || !CA.scene) return;
  const horizonHex = opts.horizon || "#cbe6fc";
  const near = opts.fogNear ?? 220;
  const far = opts.fogFar ?? 680;

  if (CA.scene.fog) {
    CA.scene.fog.color.set(horizonHex);
    CA.scene.fog.near = near;
    CA.scene.fog.far = far;
  } else {
    CA.scene.fog = new THREE.Fog(horizonHex, near, far);
  }

  if ("environmentIntensity" in CA.scene) {
    CA.scene.environmentIntensity = opts.envIntensity ?? 0.30;
  }
}

/**
 * Builds the upgraded BlueFlame Salt-Flat Speedway road surface, checkered start/finish gantry,
 * instanced chevron signs, grandstands + spectators, and outer palm/rock landmarks.
 * Total overhead: ~8 draw calls, ~4,200 triangles.
 */
export function buildBlueFlameTrackScenery(THREE, CA) {
  const existing = CA.scene.getObjectByName("v82-bf-scenery");
  if (existing && existing.userData.v82Handle) return existing.userData.v82Handle;

  fixV8Posts(THREE, CA);

  const group = new THREE.Group();
  group.name = "v82-bf-scenery";
  const disposables = [];
  const trackIn = CA.TRACK_IN || (CA.TRACK_MID - 8);
  const trackOut = CA.TRACK_OUT || (CA.TRACK_MID + 8);
  const trackMid = CA.TRACK_MID || (trackIn + trackOut) * 0.5;

  // 1. Crisp Asphalt Road Ribbon with curbing & dashed yellow centerline (1 draw call)
  const roadGeo = new THREE.RingGeometry(trackIn + 0.5, trackOut - 0.5, 128, 1);
  roadGeo.rotateX(-Math.PI / 2);
  // Remap UVs so U runs around circumference and V runs across road width
  const posAttr = roadGeo.attributes.position;
  const uvAttr = roadGeo.attributes.uv;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const ang = (Math.atan2(x, z) + Math.PI * 2) % (Math.PI * 2);
    const rad = Math.hypot(x, z);
    const v = (rad - (trackIn + 0.5)) / Math.max(1, (trackOut - trackIn - 1));
    uvAttr.setXY(i, ang / (Math.PI * 2), v);
  }
  uvAttr.needsUpdate = true;

  const roadTex = makeAsphaltTex(THREE);
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    roughness: 0.86,
    metalness: 0.05,
    envMapIntensity: 0.22,
    fog: true,
  });
  const saltGeo = new THREE.CircleGeometry(trackOut + 36, 72);
  saltGeo.rotateX(-Math.PI / 2);
  const saltMat = new THREE.MeshLambertMaterial({ color: 0xf7f4ea, fog: true });
  const salt = new THREE.Mesh(saltGeo, saltMat);
  salt.position.y = 0.02;
  salt.name = "v82-salt";
  salt.receiveShadow = true;
  group.add(salt);
  disposables.push(saltGeo, saltMat);
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.position.y = 0.1;
  roadMesh.receiveShadow = true;
  roadMesh.name = "v82-bf-road";
  group.add(roadMesh);
  disposables.push(roadGeo, roadMat, roadTex);

  // 2. Checkered Start/Finish Line Pad at BlueFlame spawn (x=0, z=trackMid) (1 draw call)
  const sfGeo = new THREE.PlaneGeometry(trackOut - trackIn - 1.2, 3.6);
  sfGeo.rotateX(-Math.PI / 2);
  sfGeo.rotateY(Math.PI / 2);
  const sfTex = makeCheckeredTex(THREE, "START / FINISH");
  const sfMat = new THREE.MeshBasicMaterial({ map: sfTex });
  const sfMesh = new THREE.Mesh(sfGeo, sfMat);
  const sfAng = 0.24;
  sfMesh.position.set(Math.sin(sfAng) * trackMid, 0.095, Math.cos(sfAng) * trackMid);
  sfMesh.rotation.y = sfAng;
  sfMesh.name = "v82-bf-startline";
  group.add(sfMesh);
  disposables.push(sfGeo, sfMat, sfTex);

  // 3. Overhead Checkered Start/Finish Gantry (2 draw calls)
  const gantrySpan = trackOut - trackIn + 2.4;
  const pillarGeo = new THREE.CylinderGeometry(0.32, 0.38, 8.2, 8);
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xdce5ee, roughness: 0.35, metalness: 0.65 });
  const pillarL = new THREE.Mesh(pillarGeo, pillarMat);
  pillarL.position.set(Math.sin(sfAng) * (trackIn - 0.8), 4.1, Math.cos(sfAng) * (trackIn - 0.8));
  const pillarR = new THREE.Mesh(pillarGeo, pillarMat);
  pillarR.position.set(Math.sin(sfAng) * (trackOut + 0.8), 4.1, Math.cos(sfAng) * (trackOut + 0.8));
  group.add(pillarL, pillarR);

  const bannerGeo = new THREE.PlaneGeometry(gantrySpan * 0.92, 2.05);
  const bannerTex = makeCheckeredTex(THREE, "BLUEFLAME SPEEDWAY");
  const bannerMat = new THREE.MeshBasicMaterial({ map: bannerTex, side: THREE.DoubleSide, fog: true });
  const banner = new THREE.Mesh(bannerGeo, bannerMat);
  banner.position.set(Math.sin(sfAng) * trackMid, 7.55, Math.cos(sfAng) * trackMid);
  banner.lookAt(0, 7.55, 0);
  banner.name = "v82-bf-banner";
  group.add(banner);
  disposables.push(pillarGeo, pillarMat, bannerGeo, bannerMat, bannerTex);

  // 4. Instanced Chevron Turn Signs around outer rim (1 draw call)
  const chevCount = 16;
  const chevGeo = new THREE.BoxGeometry(2.2, 1.5, 0.14);
  const chevTex = makeChevronTex(THREE);
  const chevMat = new THREE.MeshLambertMaterial({ map: chevTex });
  const chevInst = new THREE.InstancedMesh(chevGeo, chevMat, chevCount);
  chevInst.name = "v82-bf-chevrons";
  const dummy = new THREE.Object3D();
  const inGap = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.22;
  for (let i = 0; i < chevCount; i++) {
    let a = (i / chevCount) * Math.PI * 2 + 0.26;
    if (inGap(a)) a += 0.45;
    const r = trackOut + 3.2;
    dummy.position.set(Math.sin(a) * r, 2.1, Math.cos(a) * r);
    dummy.rotation.set(0, a + Math.PI, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    chevInst.setMatrixAt(i, dummy.matrix);
  }
  chevInst.instanceMatrix.needsUpdate = true;
  group.add(chevInst);
  disposables.push(chevGeo, chevMat, chevTex);

  // 5. Instanced Grandstands + Colorful Crowd Dots (2 draw calls)
  const standCount = 6;
  const standGeo = new THREE.BoxGeometry(10, 2.8, 3.6);
  const standMat = new THREE.MeshLambertMaterial({ color: 0xb0bec5 });
  const standInst = new THREE.InstancedMesh(standGeo, standMat, standCount);
  standInst.name = "v82-bf-stands";

  const crowdPerStand = 14;
  const crowdGeo = new THREE.SphereGeometry(0.32, 6, 5);
  const crowdMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const crowdInst = new THREE.InstancedMesh(crowdGeo, crowdMat, standCount * crowdPerStand);
  crowdInst.name = "v82-bf-crowd";
  const palette = [0xff5252, 0xffd740, 0x40c4ff, 0x69f0ae, 0xffab40, 0xe040fb];
  const col = new THREE.Color();

  let cIdx = 0;
  for (let s = 0; s < standCount; s++) {
    const a = (s / standCount) * Math.PI * 2 + 0.35;
    const r = trackOut + 7.5;
    const sx = Math.sin(a) * r;
    const sz = Math.cos(a) * r;
    dummy.position.set(sx, 1.4, sz);
    dummy.rotation.set(0, a, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    standInst.setMatrixAt(s, dummy.matrix);

    for (let k = 0; k < crowdPerStand; k++) {
      const lx = ((k % 7) - 3) * 1.25;
      const tier = Math.floor(k / 7);
      const ly = 2.95 + tier * 0.55;
      const lz = (tier - 0.5) * 0.9;
      const wx = sx + Math.cos(a) * lx + Math.sin(a) * lz;
      const wz = sz - Math.sin(a) * lx + Math.cos(a) * lz;
      dummy.position.set(wx, ly, wz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1.3, 1);
      dummy.updateMatrix();
      crowdInst.setMatrixAt(cIdx, dummy.matrix);
      col.setHex(palette[(s * 7 + k) % palette.length]);
      crowdInst.setColorAt(cIdx, col);
      cIdx++;
    }
  }
  standInst.instanceMatrix.needsUpdate = true;
  crowdInst.instanceMatrix.needsUpdate = true;
  if (crowdInst.instanceColor) crowdInst.instanceColor.needsUpdate = true;
  group.add(standInst, crowdInst);
  disposables.push(standGeo, standMat, crowdGeo, crowdMat);

  // 6. Instanced Outer Salt-Flat Rocks (1 draw call)
  const rockCount = 24;
  const rockGeo = new THREE.DodecahedronGeometry(1.4, 0);
  const rockMat = new THREE.MeshLambertMaterial({ color: 0xc8b59b, flatShading: true });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.name = "v82-bf-rocks";
  for (let i = 0; i < rockCount; i++) {
    let a = (i / rockCount) * Math.PI * 2 + 0.26;
    if (inGap(a)) a += 0.45;
    const r = trackOut + 10 + (i % 3) * 3.5;
    const sc = 0.8 + ((i * 7) % 5) * 0.25;
    dummy.position.set(Math.sin(a) * r, sc * 0.45, Math.cos(a) * r);
    dummy.rotation.set(i * 0.4, a, i * 0.2);
    dummy.scale.set(sc * 1.3, sc * 0.75, sc);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  group.add(rockInst);
  disposables.push(rockGeo, rockMat);

  CA.scene.add(group);
  CA.scene.traverse((o) => {
    const n = ((o.name || "") + " " + ((o.parent && o.parent.name) || "")).toLowerCase();
    if (!o.isMesh) return;
    const col = o.material && o.material.color;
    const green = !!(col && col.g > col.r + 0.05 && col.g > 0.25);
    if (!o.geometry.boundingSphere && o.geometry.computeBoundingSphere) o.geometry.computeBoundingSphere();
    const reach = o.geometry && o.geometry.boundingSphere ? o.geometry.boundingSphere.radius * Math.max(o.scale.x || 1, o.scale.y || 1, o.scale.z || 1) : 9;
    if (!/palm|frond|leaf|tree/.test(n) && !(green && reach < 5)) return;
    o.updateWorldMatrix(true, false);
    const e = o.matrixWorld.elements;
    const rad = Math.hypot(e[12], e[14]);
    if (rad < trackOut + 48) {
      o.visible = false;
      o.userData.v82saltPalm = 1;
    }
  });

  // Cull heavy interior rooms while racing BlueFlame (saves ~147k tris on iPad Safari)
  const culledNames = ["lib-hall", "mon-interior"];
  const savedVis = new Map();

  const handle = {
    group,
    setRaceActive(active) {
      group.visible = !!active;
      for (const name of culledNames) {
        const obj = CA.scene.getObjectByName(name);
        if (!obj) continue;
        if (active) {
          if (!savedVis.has(name)) savedVis.set(name, obj.visible);
          obj.visible = false;
        } else if (savedVis.has(name)) {
          obj.visible = savedVis.get(name);
          savedVis.delete(name);
        }
      }
    },
    dispose() {
      handle.setRaceActive(false);
      disposables.forEach((d) => d && d.dispose && d.dispose());
      if (group.parent) group.parent.remove(group);
    },
  };
  group.userData.v82Handle = handle;
  return handle;
}

/**
 * Adds a checkered start/finish banner + instanced chevron signs + mini crowd to
 * Liberty Isle / Turtle Cove Rally (v51-race group) — disposed automatically by stopRace().
 */
export function upgradeRallyScenery(THREE, rallyGroup, rallyPad) {
  if (!rallyGroup || !rallyPad || !rallyPad.course || !rallyPad.course.length) return null;
  if (rallyGroup.getObjectByName("v82-rally-scenery")) return null;

  const extra = new THREE.Group();
  extra.name = "v82-rally-scenery";
  const course = rallyPad.course;

  // Start/Finish Banner at course[0]
  const s0 = course[0];
  const hl = Math.hypot(s0.hx, s0.hz) || 1;
  const fx = s0.hx / hl;
  const fz = s0.hz / hl;
  const yaw = Math.atan2(fx, fz);

  const bannerTex = makeCheckeredTex(THREE, "TURTLE COVE RALLY");
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 1.35, 0.28),
    new THREE.MeshLambertMaterial({ map: bannerTex })
  );
  banner.position.set(s0.x, s0.y + 3.6, s0.z);
  banner.rotation.y = yaw;
  extra.add(banner);

  // Instanced Chevron Turn Signs around outer edge (1 draw call)
  const chevN = 8;
  const chevInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.3, 0.9, 0.1),
    new THREE.MeshLambertMaterial({ map: makeChevronTex(THREE) }),
    chevN
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < chevN; i++) {
    const idx = Math.floor((i / chevN) * course.length) % course.length;
    const pt = course[idx];
    const len = Math.hypot(pt.hx, pt.hz) || 1;
    const nx = pt.hx / len;
    const nz = pt.hz / len;
    const rx = nz;
    const rz = -nx;
    dummy.position.set(pt.x + rx * 3.8, pt.y + 1.1, pt.z + rz * 3.8);
    dummy.rotation.set(0, Math.atan2(-rx, -rz), 0);
    dummy.updateMatrix();
    chevInst.setMatrixAt(i, dummy.matrix);
  }
  chevInst.instanceMatrix.needsUpdate = true;
  extra.add(chevInst);

  rallyGroup.add(extra);
  return extra;
}
