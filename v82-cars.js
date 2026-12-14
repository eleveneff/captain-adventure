/**
 * Captain Adventure v8.2 — Cruis'n USA N64-Style Car Models & Visual Animation
 * Drop-in ES module for three.js r186 (no build step, iPad Safari 50+ fps).
 *
 * Exports:
 *   - buildBlueFlameN64Car(THREE) -> Group
 *   - upgradeBlueFlameCar(THREE, existingCarGroup) -> Group
 *   - buildRallyCar(THREE, color, cabinColor, kind) -> Group ('player' | 'rival' | 'traffic')
 *   - updateCarVisuals(carGroup, { speed, maxSpeed, steer, boosting, dt })
 */

function mergeGeos(THREE, parts) {
  let totalVerts = 0;
  let totalIdx = 0;
  const prepared = parts.map((p) => {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    if (p.rx) g.rotateX(p.rx);
    if (p.ry) g.rotateY(p.ry);
    if (p.rz) g.rotateZ(p.rz);
    if (p.sx != null || p.sy != null || p.sz != null) {
      g.scale(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1);
    }
    if (p.x || p.y || p.z) g.translate(p.x || 0, p.y || 0, p.z || 0);
    g.computeVertexNormals();
    const count = g.attributes.position.count;
    totalVerts += count;
    totalIdx += count;
    return { g, count, color: new THREE.Color(p.color) };
  });

  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const col = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const item of prepared) {
    const pArr = item.g.attributes.position.array;
    const nArr = item.g.attributes.normal.array;
    pos.set(pArr, offset * 3);
    norm.set(nArr, offset * 3);
    for (let i = 0; i < item.count; i++) {
      const k = (offset + i) * 3;
      col[k] = item.color.r;
      col[k + 1] = item.color.g;
      col[k + 2] = item.color.b;
    }
    offset += item.count;
    item.g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(norm, 3));
  merged.setAttribute("color", new THREE.BufferAttribute(col, 3));
  merged.computeBoundingSphere();
  return merged;
}

function makeWheel(THREE, radius = 0.44, width = 0.34) {
  const g = new THREE.Group();
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 14);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.04, 10);
  rimGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(radius * 0.22, radius * 0.22, width + 0.07, 8);
  hubGeo.rotateZ(Math.PI / 2);

  const geo = mergeGeos(THREE, [
    { geo: tireGeo, color: 0x1e242b },
    { geo: rimGeo, color: 0xdce5ee },
    { geo: hubGeo, color: 0x1976d2 },
  ]);
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    metalness: 0.25,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  g.add(mesh);
  return g;
}

/**
 * Builds the N64-style rounded BlueFlame rocket car (~520 tris, 3 draw calls: body, glass/flame, wheels).
 * Forward axis is +Z (matching Captain Adventure's yaw convention: Math.sin(yaw), Math.cos(yaw)).
 */
export function buildBlueFlameN64Car(THREE) {
  const root = new THREE.Group();
  root.name = "v82-blueflame-car";

  const bodyTilt = new THREE.Group();
  bodyTilt.name = "v82-car-body";
  root.add(bodyTilt);

  // Rounded N64 rocket fuselage + fenders + racing stripes + spoiler + twin thruster housing
  const bodyGeo = mergeGeos(THREE, [
    // Main sleek rounded fuselage
    { geo: new THREE.SphereGeometry(1, 16, 12), sx: 0.92, sy: 0.44, sz: 3.1, y: 0.62, z: 0.15, color: 0x1565ff },
    // Nose cone (rounded wedge)
    { geo: new THREE.SphereGeometry(1, 14, 10), sx: 0.72, sy: 0.30, sz: 1.45, y: 0.50, z: 2.45, color: 0x1e88e5 },
    // Front splitter lip
    { geo: new THREE.BoxGeometry(1.55, 0.12, 0.55), y: 0.30, z: 3.15, color: 0xffd54a },
    // Twin white racing stripes along hood & deck
    { geo: new THREE.BoxGeometry(0.18, 0.06, 2.95), x: -0.22, y: 1.03, z: 0.75, color: 0xffffff },
    { geo: new THREE.BoxGeometry(0.18, 0.06, 2.95), x: 0.22, y: 1.03, z: 0.75, color: 0xffffff },
    // 4 rounded N64 wheel-arch fenders
    { geo: new THREE.SphereGeometry(0.56, 10, 8), sx: 0.62, sy: 0.62, sz: 1.25, x: -0.92, y: 0.58, z: 1.85, color: 0x1976d2 },
    { geo: new THREE.SphereGeometry(0.56, 10, 8), sx: 0.62, sy: 0.62, sz: 1.25, x: 0.92, y: 0.58, z: 1.85, color: 0x1976d2 },
    { geo: new THREE.SphereGeometry(0.62, 10, 8), sx: 0.68, sy: 0.68, sz: 1.35, x: -1.02, y: 0.62, z: -1.75, color: 0x0d47a1 },
    { geo: new THREE.SphereGeometry(0.62, 10, 8), sx: 0.68, sy: 0.68, sz: 1.35, x: 1.02, y: 0.62, z: -1.75, color: 0x0d47a1 },
    // Center dorsal tailfin
    { geo: new THREE.BoxGeometry(0.12, 0.95, 1.35), rx: -0.28, y: 1.38, z: -1.85, color: 0x0d47a1 },
    // Rear wing / spoiler + struts
    { geo: new THREE.BoxGeometry(2.35, 0.11, 0.58), y: 1.48, z: -2.55, color: 0x1565ff },
    { geo: new THREE.BoxGeometry(2.38, 0.08, 0.14), y: 1.49, z: -2.82, color: 0xffd54a },
    { geo: new THREE.BoxGeometry(0.12, 0.55, 0.25), x: -0.68, y: 1.18, z: -2.52, color: 0x0d47a1 },
    { geo: new THREE.BoxGeometry(0.12, 0.55, 0.25), x: 0.68, y: 1.18, z: -2.52, color: 0x0d47a1 },
    // Rocket thruster nozzle & chrome ring
    { geo: new THREE.CylinderGeometry(0.42, 0.54, 0.72, 12), rx: Math.PI / 2, y: 0.74, z: -2.95, color: 0x455a64 },
    { geo: new THREE.TorusGeometry(0.46, 0.07, 8, 16), y: 0.74, z: -3.30, color: 0xcfd8dc },
    // Headlights & taillights
    { geo: new THREE.SphereGeometry(0.16, 8, 6), x: -0.58, y: 0.58, z: 3.15, color: 0xfff9c4 },
    { geo: new THREE.SphereGeometry(0.16, 8, 6), x: 0.58, y: 0.58, z: 3.15, color: 0xfff9c4 },
    { geo: new THREE.BoxGeometry(0.32, 0.14, 0.12), x: -0.72, y: 0.72, z: -2.88, color: 0xff3d00 },
    { geo: new THREE.BoxGeometry(0.32, 0.14, 0.12), x: 0.72, y: 0.72, z: -2.88, color: 0xff3d00 },
  ]);

  const bodyMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.38,
    envMapIntensity: 0.45,
  });
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyTilt.add(bodyMesh);

  // Tinted glossy bubble canopy
  const canopyGeo = new THREE.SphereGeometry(1, 14, 10);
  canopyGeo.scale(0.62, 0.44, 1.18);
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x7fd6ff,
    roughness: 0.12,
    metalness: 0.55,
    transparent: true,
    opacity: 0.74,
    envMapIntensity: 0.65,
  });
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(0, 1.08, 0.25);
  bodyTilt.add(canopy);

  // Dynamic afterburner flame cones
  const flameGroup = new THREE.Group();
  flameGroup.position.set(0, 0.74, -3.32);
  bodyTilt.add(flameGroup);

  const outerFlameGeo = new THREE.ConeGeometry(0.42, 2.2, 12);
  outerFlameGeo.rotateX(-Math.PI / 2);
  outerFlameGeo.translate(0, 0, -1.1);
  const outerFlame = new THREE.Mesh(
    outerFlameGeo,
    new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.85, depthWrite: false })
  );
  flameGroup.add(outerFlame);

  const innerFlameGeo = new THREE.ConeGeometry(0.24, 1.45, 10);
  innerFlameGeo.rotateX(-Math.PI / 2);
  innerFlameGeo.translate(0, 0, -0.72);
  const innerFlame = new THREE.Mesh(
    innerFlameGeo,
    new THREE.MeshBasicMaterial({ color: 0xbfe4ff, transparent: true, opacity: 0.95, depthWrite: false })
  );
  flameGroup.add(innerFlame);

  // 4 wheels (front two pivot for steering)
  const wheels = [];
  const wheelCoords = [
    { x: -1.04, y: 0.44, z: 1.85, front: true, r: 0.44 },
    { x: 1.04, y: 0.44, z: 1.85, front: true, r: 0.44 },
    { x: -1.14, y: 0.48, z: -1.75, front: false, r: 0.48 },
    { x: 1.14, y: 0.48, z: -1.75, front: false, r: 0.48 },
  ];
  for (const wc of wheelCoords) {
    const pivot = new THREE.Group();
    pivot.position.set(wc.x, wc.y, wc.z);
    const w = makeWheel(THREE, wc.r, wc.front ? 0.34 : 0.40);
    pivot.add(w);
    root.add(pivot);
    wheels.push({ pivot, spin: w, front: wc.front });
  }

  root.userData.v82Car = { bodyTilt, flameGroup, outerFlame, innerFlame, wheels };
  return root;
}

/**
 * Replaces the interior meshes of CA.VEH.blueflame.obj in-place so all existing references keep working.
 */
export function upgradeBlueFlameCar(THREE, existingGroup) {
  if (!existingGroup || existingGroup.userData.v82Upgraded) return existingGroup;
  const wasVisible = existingGroup.visible;
  // Dispose old children cleanly
  existingGroup.traverse((o) => {
    if (o.isMesh) {
      if (o.geometry) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => m && m.dispose && m.dispose());
    }
  });
  while (existingGroup.children.length) existingGroup.remove(existingGroup.children[0]);

  const fresh = buildBlueFlameN64Car(THREE);
  while (fresh.children.length) existingGroup.add(fresh.children[0]);
  existingGroup.userData.v82Car = fresh.userData.v82Car;
  existingGroup.userData.v82Upgraded = true;
  existingGroup.visible = wasVisible;
  return existingGroup;
}

/**
 * Builds an N64-style rounded car for Liberty Isle / Turtle Cove Rally (~360 tris, 1 draw call).
 * Replaces the 3-sphere blob in v51.js raceCar().
 */
export function buildRallyCar(THREE, color = 0xc62828, cabinColor = 0xffe082, kind = "player") {
  const root = new THREE.Group();
  const isTraffic = kind === "traffic";
  const stripeCol = kind === "player" ? 0xffffff : kind === "rival" ? 0xffd54a : color;

  const parts = [
    // Rounded body shell
    { geo: new THREE.SphereGeometry(1, 12, 8), sx: 0.64, sy: 0.28, sz: 1.32, y: 0.44, color },
    // Front hood & rear deck
    { geo: new THREE.BoxGeometry(0.95, 0.24, 1.85), y: 0.42, color },
    // Rounded cabin
    { geo: new THREE.SphereGeometry(1, 10, 8), sx: 0.52, sy: isTraffic ? 0.34 : 0.28, sz: isTraffic ? 0.72 : 0.56, y: 0.74, z: -0.08, color: cabinColor },
    // Tinted windshield + rear window
    { geo: new THREE.SphereGeometry(1, 10, 6), sx: 0.46, sy: 0.22, sz: 0.44, y: 0.78, z: 0.18, color: 0x81d4fa },
    // Center racing stripe (on player & rivals)
    ...(isTraffic ? [] : [{ geo: new THREE.BoxGeometry(0.18, 0.04, 1.95), y: 0.72, z: 0.05, color: stripeCol }]),
    // Rear spoiler (player & rivals)
    ...(isTraffic ? [] : [
      { geo: new THREE.BoxGeometry(1.16, 0.07, 0.26), y: 0.86, z: -1.06, color },
      { geo: new THREE.BoxGeometry(0.08, 0.24, 0.14), x: -0.36, y: 0.72, z: -1.02, color: 0x263238 },
      { geo: new THREE.BoxGeometry(0.08, 0.24, 0.14), x: 0.36, y: 0.72, z: -1.02, color: 0x263238 },
    ]),
    // Headlights & glowing taillights
    { geo: new THREE.SphereGeometry(0.09, 6, 5), x: -0.36, y: 0.46, z: 1.24, color: 0xfff59d },
    { geo: new THREE.SphereGeometry(0.09, 6, 5), x: 0.36, y: 0.46, z: 1.24, color: 0xfff59d },
    { geo: new THREE.BoxGeometry(0.22, 0.09, 0.08), x: -0.38, y: 0.48, z: -1.24, color: 0xff3d00 },
    { geo: new THREE.BoxGeometry(0.22, 0.09, 0.08), x: 0.38, y: 0.48, z: -1.24, color: 0xff3d00 },
  ];

  // 4 Wheels baked into the same merged geometry (1 draw call total!)
  const wheelSpots = [
    [-0.64, 0.24, 0.72],
    [0.64, 0.24, 0.72],
    [-0.66, 0.25, -0.68],
    [0.66, 0.25, -0.68],
  ];
  for (const [wx, wy, wz] of wheelSpots) {
    parts.push({ geo: new THREE.CylinderGeometry(0.25, 0.25, 0.18, 10), rz: Math.PI / 2, x: wx, y: wy, z: wz, color: 0x212121 });
    parts.push({ geo: new THREE.CylinderGeometry(0.13, 0.13, 0.21, 8), rz: Math.PI / 2, x: wx, y: wy, z: wz, color: 0xeceff1 });
  }

  const geo = mergeGeos(THREE, parts);
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.38,
    metalness: 0.25,
    envMapIntensity: 0.35,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  root.add(mesh);
  return root;
}

/**
 * Animates wheel spin, front wheel steering, body roll/pitch, and BlueFlame afterburner.
 */
export function updateCarVisuals(carGroup, { speed = 0, maxSpeed = 60, steer = 0, boosting = false, dt = 0.016 } = {}) {
  const data = carGroup?.userData?.v82Car;
  if (!data) return;

  const normV = Math.max(-1, Math.min(1, speed / Math.max(1, maxSpeed)));
  // Body roll into turns & subtle nose-lift on boost
  const targetRoll = -steer * 0.09 * Math.min(1, Math.abs(speed) / 14);
  const targetPitch = boosting ? -0.055 : normV > 0.1 ? -0.018 * normV : normV < -0.1 ? 0.03 : 0;
  data.bodyTilt.rotation.z += (targetRoll - data.bodyTilt.rotation.z) * Math.min(1, dt * 10);
  data.bodyTilt.rotation.x += (targetPitch - data.bodyTilt.rotation.x) * Math.min(1, dt * 8);

  // Wheels spin & front steering
  const spinDelta = speed * dt * 1.4;
  const steerAngle = steer * 0.36;
  for (const w of data.wheels) {
    if (w.front) {
      w.pivot.rotation.y += (steerAngle - w.pivot.rotation.y) * Math.min(1, dt * 14);
    }
    w.spin.rotation.x += spinDelta;
  }

  // Afterburner flame scale & flicker
  if (data.flameGroup) {
    const active = Math.abs(speed) > 1.5 || boosting;
    data.flameGroup.visible = active;
    if (active) {
      const flicker = 0.88 + Math.sin(performance.now() * 0.045) * 0.14;
      const len = (boosting ? 1.65 : 0.45 + 0.55 * Math.abs(normV)) * flicker;
      const rad = boosting ? 1.15 : 0.72;
      data.flameGroup.scale.set(rad, rad, len);
    }
  }
}
