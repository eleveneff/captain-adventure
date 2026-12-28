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

const _carDecalAtlases = new WeakMap();

function getSharedCarDecalAtlas(THREE) {
  if (!THREE) return null;
  let tex = _carDecalAtlases.get(THREE);
  if (tex && !(tex.userData && tex.userData.__v82Disposed)) return tex;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d");
  // Left half (0..128): soft radial contact shadow
  const rg = g.createRadialGradient(64, 64, 14, 64, 64, 62);
  rg.addColorStop(0.0, "rgba(4,8,16,0.72)");
  rg.addColorStop(0.58, "rgba(4,8,16,0.38)");
  rg.addColorStop(1.0, "rgba(4,8,16,0.0)");
  g.fillStyle = rg;
  g.fillRect(0, 0, 128, 128);
  // Right half (128..256): soft radial brake / boost glow pool
  const brg = g.createRadialGradient(192, 64, 6, 192, 64, 60);
  brg.addColorStop(0.0, "rgba(255,255,255,0.68)");
  brg.addColorStop(0.45, "rgba(255,255,255,0.28)");
  brg.addColorStop(1.0, "rgba(255,255,255,0.0)");
  g.fillStyle = brg;
  g.fillRect(128, 0, 128, 128);
  tex = new THREE.CanvasTexture(c);
  if (THREE.ClampToEdgeWrapping !== undefined) {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.userData = tex.userData || {};
  tex.userData.__v82SharedCarAtlas = true;
  _carDecalAtlases.set(THREE, tex);
  return tex;
}

function remapHalfUv(geo, rightHalf) {
  const uv = geo && geo.attributes && geo.attributes.uv;
  if (!uv || !uv.count) return geo;
  const u0 = rightHalf ? 128.5 / 256 : 0.5 / 256;
  const u1 = rightHalf ? 255.5 / 256 : 127.5 / 256;
  const du = u1 - u0;
  for (let i = 0; i < uv.count; i++) {
    const u = typeof uv.getX === "function" ? uv.getX(i) : uv.array[i * 2];
    const v = typeof uv.getY === "function" ? uv.getY(i) : uv.array[i * 2 + 1];
    const nu = u0 + u * du;
    if (typeof uv.setXY === "function") uv.setXY(i, nu, v);
    else uv.array[i * 2] = nu;
  }
  uv.needsUpdate = true;
  return geo;
}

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
 * Builds a sleek, modern stylized arcade racer for Cruis'n Liberty / Turtle Cove Rally.
 * Includes sculpted wedge coupe chassis, glossy wrap-around canopy, emissive LED lights,
 * rear GT wing, separate steering/spinning alloy wheels, dual exhaust boost flames,
 * and a soft contact shadow — kept lean (~5 draw calls per car).
 */
export function buildRallyCar(THREE, color = 0xc62828, cabinColor = 0xffe082, kind = "player", opts = {}) {
  const root = new THREE.Group();
  const isTraffic = kind === "traffic";
  const isPlayer = kind === "player";
  const isGhost = !!opts.ghost || kind === "ghost";
  const stripeCol = opts.stripeColor != null ? opts.stripeColor : (isPlayer ? 0xffffff : kind === "rival" ? 0xffd54a : color);
  const rimCol = opts.rimColor != null ? opts.rimColor : (isPlayer ? 0xffc83d : 0xdce5ee);
  const trimCol = isGhost ? 0x00e5ff : 0x161c26;

  // Soft radial contact shadow from shared car decal atlas (zero duplicate CanvasTextures)
  if (!isGhost) {
    const shadowTex = getSharedCarDecalAtlas(THREE);
    const shadowGeo = remapHalfUv(new THREE.PlaneGeometry(2.05, 3.3), false);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.position.y = 0.04;
    root.add(shadow);
  }

  // Chassis tilt pivot for corner roll, boost squat & brake dive
  const bodyTilt = new THREE.Group();
  bodyTilt.position.y = 0.34;
  root.add(bodyTilt);

  const parts = [
    // Low rounded lower rocker tub & side skirts (chamfered low-poly silhouette matching BlueFlame)
    { geo: new THREE.SphereGeometry(1, 10, 5), sx: 0.63, sy: 0.13, sz: 1.24, y: 0.02, z: 0.0, color: trimCol },
    // Rounded sculpted main fuselage body
    { geo: new THREE.SphereGeometry(1, 12, 6), sx: 0.60, sy: 0.22, sz: 1.20, y: 0.17, z: -0.02, color },
    // Rounded tapered front nose cone / hood
    { geo: new THREE.SphereGeometry(1, 10, 5), sx: 0.49, sy: 0.15, sz: 0.64, y: 0.13, z: 0.68, color },
    // Chamfered front splitter lip
    { geo: new THREE.SphereGeometry(1, 8, 4), sx: 0.62, sy: 0.045, sz: 0.22, y: -0.04, z: 1.13, color: trimCol },
    // 4 flared rounded N64 wheel-arch fenders matching BlueFlame haunches
    { geo: new THREE.SphereGeometry(0.27, 8, 5), sx: 0.66, sy: 0.72, sz: 1.38, x: -0.56, y: 0.13, z: 0.74, color },
    { geo: new THREE.SphereGeometry(0.27, 8, 5), sx: 0.66, sy: 0.72, sz: 1.38, x: 0.56, y: 0.13, z: 0.74, color },
    { geo: new THREE.SphereGeometry(0.29, 8, 5), sx: 0.70, sy: 0.76, sz: 1.44, x: -0.58, y: 0.15, z: -0.7, color },
    { geo: new THREE.SphereGeometry(0.29, 8, 5), sx: 0.70, sy: 0.76, sz: 1.44, x: 0.58, y: 0.15, z: -0.7, color },
    // Rounded rear deck & chamfered diffuser bar
    { geo: new THREE.SphereGeometry(1, 10, 5), sx: 0.54, sy: 0.14, sz: 0.44, y: 0.22, z: -0.88, color },
    { geo: new THREE.CylinderGeometry(0.09, 0.11, 0.94, 6), rz: Math.PI / 2, y: -0.02, z: -1.19, color: trimCol },
    // Dual chrome exhaust tips
    { geo: new THREE.CylinderGeometry(0.065, 0.072, 0.19, 8), rx: Math.PI / 2, x: -0.26, y: 0.02, z: -1.3, color: 0xcfd8dc },
    { geo: new THREE.CylinderGeometry(0.065, 0.072, 0.19, 8), rx: Math.PI / 2, x: 0.26, y: 0.02, z: -1.3, color: 0xcfd8dc },
    // Rounded fastback roof crown
    { geo: new THREE.SphereGeometry(1, 10, 5), sx: 0.44, sy: 0.10, sz: 0.42, y: 0.49, z: -0.14, color },
    // Rounded aerodynamic side mirror pods
    { geo: new THREE.SphereGeometry(0.075, 6, 4), sx: 1.15, sy: 0.65, sz: 0.95, x: -0.61, y: 0.34, z: 0.26, color },
    { geo: new THREE.SphereGeometry(0.075, 6, 4), sx: 1.15, sy: 0.65, sz: 0.95, x: 0.61, y: 0.34, z: 0.26, color },
    // Twin center racing stripes (player & rivals) contoured along hood, roof & rear deck
    ...(isTraffic ? [] : [
      { geo: new THREE.BoxGeometry(0.10, 0.025, 0.88), x: -0.1, y: 0.31, z: 0.64, rx: 0.20, color: stripeCol },
      { geo: new THREE.BoxGeometry(0.10, 0.025, 0.88), x: 0.1, y: 0.31, z: 0.64, rx: 0.20, color: stripeCol },
      { geo: new THREE.BoxGeometry(0.10, 0.025, 0.56), x: -0.1, y: 0.35, z: -0.88, rx: -0.16, color: stripeCol },
      { geo: new THREE.BoxGeometry(0.10, 0.025, 0.56), x: 0.1, y: 0.35, z: -0.88, rx: -0.16, color: stripeCol },
      { geo: new THREE.BoxGeometry(0.10, 0.025, 0.52), x: -0.1, y: 0.585, z: -0.14, color: stripeCol },
      { geo: new THREE.BoxGeometry(0.10, 0.025, 0.52), x: 0.1, y: 0.585, z: -0.14, color: stripeCol },
    ]),
    // GT rear wing with side endplates (player & rivals)
    ...(isTraffic ? [] : [
      { geo: new THREE.BoxGeometry(1.36, 0.055, 0.28), y: 0.56, z: -1.16, rx: -0.12, color },
      { geo: new THREE.BoxGeometry(0.05, 0.18, 0.32), x: -0.68, y: 0.56, z: -1.16, color: trimCol },
      { geo: new THREE.BoxGeometry(0.05, 0.18, 0.32), x: 0.68, y: 0.56, z: -1.16, color: trimCol },
      { geo: new THREE.BoxGeometry(0.06, 0.28, 0.16), x: -0.34, y: 0.41, z: -1.1, color: trimCol },
      { geo: new THREE.BoxGeometry(0.06, 0.28, 0.16), x: 0.34, y: 0.41, z: -1.1, color: trimCol },
      // Rounded roof scoop on player car
      ...(isPlayer ? [{ geo: new THREE.CylinderGeometry(0.085, 0.11, 0.34, 6), rx: Math.PI / 2, y: 0.59, z: -0.1, color: cabinColor }] : []),
    ]),
  ];

  const bodyGeo = mergeGeos(THREE, parts);
  const bodyMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.28,
    metalness: 0.38,
    envMapIntensity: 0.75,
  });
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyTilt.add(bodyMesh);

  // Glossy bright wrap-around bubble canopy (matching BlueFlame sky-tinted glass)
  const canopyParts = [
    { geo: new THREE.SphereGeometry(1, 10, 5), sx: 0.47, sy: 0.12, sz: 0.74, y: 0.29, z: -0.06, color: 0x16385c },
    { geo: new THREE.SphereGeometry(1, 12, 7), sx: 0.44, sy: 0.25, sz: 0.68, y: 0.35, z: -0.05, color: 0x4aa8e0 },
  ];
  const canopyGeo = mergeGeos(THREE, canopyParts);
  const canopyMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.12,
    metalness: 0.58,
    envMapIntensity: 0.85,
  });
  bodyTilt.add(new THREE.Mesh(canopyGeo, canopyMat));

  // Emissive rounded LED headlights + full-width arcade tail-light bar
  const headGeo = mergeGeos(THREE, [
    { geo: new THREE.SphereGeometry(0.11, 8, 4), sx: 1.25, sy: 0.55, sz: 0.55, x: -0.38, y: 0.16, z: 1.25, color: 0xfffde7 },
    { geo: new THREE.SphereGeometry(0.11, 8, 4), sx: 1.25, sy: 0.55, sz: 0.55, x: 0.38, y: 0.16, z: 1.25, color: 0xfffde7 },
  ]);
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfffde7 });
  bodyTilt.add(new THREE.Mesh(headGeo, headMat));

  const tailGeo = mergeGeos(THREE, [
    { geo: new THREE.SphereGeometry(0.10, 8, 4), sx: 1.4, sy: 0.52, sz: 0.45, x: -0.4, y: 0.2, z: -1.24, color: 0xff2a2a },
    { geo: new THREE.SphereGeometry(0.10, 8, 4), sx: 1.4, sy: 0.52, sz: 0.45, x: 0.4, y: 0.2, z: -1.24, color: 0xff2a2a },
    { geo: new THREE.BoxGeometry(0.46, 0.045, 0.05), x: 0, y: 0.2, z: -1.24, color: 0xff5252 },
  ]);
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2d2d });
  const tailMesh = new THREE.Mesh(tailGeo, tailMat);
  bodyTilt.add(tailMesh);

  // Separate spinning / steering alloy wheels (single shared merged geometry per wheel = lean!)
  const wheelGeo = mergeGeos(THREE, [
    { geo: new THREE.CylinderGeometry(0.27, 0.27, 0.22, 12), rz: Math.PI / 2, color: 0x1a1e24 },
    { geo: new THREE.CylinderGeometry(0.17, 0.17, 0.24, 10), rz: Math.PI / 2, color: 0xdce4ec },
    { geo: new THREE.CylinderGeometry(0.08, 0.08, 0.26, 6), rz: Math.PI / 2, color: rimCol },
  ]);
  const wheelMat = isGhost
    ? new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.36, depthWrite: false })
    : new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.42,
        metalness: 0.48,
      });
  const wheelSpots = [
    { x: -0.66, y: 0.26, z: 0.74, front: true },
    { x: 0.66, y: 0.26, z: 0.74, front: true },
    { x: -0.68, y: 0.27, z: -0.7, front: false },
    { x: 0.68, y: 0.27, z: -0.7, front: false },
  ];
  const wheels = wheelSpots.map((w) => {
    const pivot = new THREE.Group();
    pivot.position.set(w.x, w.y, w.z);
    const spin = new THREE.Mesh(wheelGeo, wheelMat);
    pivot.add(spin);
    root.add(pivot);
    return { pivot, spin, front: w.front };
  });

  // Dual glowing exhaust boost flames (player car only for clean clarity)
  let flameGroup = null;
  if (isPlayer) {
    flameGroup = new THREE.Group();
    flameGroup.position.set(0, 0.02, -1.36);
    flameGroup.visible = false;
    const outerGeo = new THREE.ConeGeometry(0.11, 0.72, 8);
    outerGeo.rotateX(-Math.PI / 2);
    outerGeo.translate(0, 0, -0.34);
    const innerGeo = new THREE.ConeGeometry(0.06, 0.46, 6);
    innerGeo.rotateX(-Math.PI / 2);
    innerGeo.translate(0, 0, -0.22);
    const outerMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.88, depthWrite: false, blending: THREE.AdditiveBlending });
    const innerMat = new THREE.MeshBasicMaterial({ color: 0xffffff, depthWrite: false });
    [-0.26, 0.26].forEach((ex) => {
      const o = new THREE.Mesh(outerGeo, outerMat);
      o.position.x = ex;
      o.renderOrder = 4;
      const inn = new THREE.Mesh(innerGeo, innerMat);
      inn.position.x = ex;
      inn.renderOrder = 5;
      flameGroup.add(o);
      flameGroup.add(inn);
    });
    bodyTilt.add(flameGroup);
  }

  let brakePool = null;
  if (isPlayer) {
    const bTex = getSharedCarDecalAtlas(THREE);
    const bGeo = remapHalfUv(new THREE.PlaneGeometry(2.1, 2.4), true);
    bGeo.rotateX(-Math.PI / 2);
    const bMat = new THREE.MeshBasicMaterial({ map: bTex, color: 0xff2d2d, transparent: true, opacity: 0.0, depthWrite: false });
    brakePool = new THREE.Mesh(bGeo, bMat);
    brakePool.position.set(0, 0.06, -1.9);
    brakePool.renderOrder = 2;
    root.add(brakePool);
  }

  // Rear tire drift sparks (player car only)
  let driftSparks = null;
  if (isPlayer) {
    driftSparks = new THREE.Group();
    driftSparks.position.set(0, -0.06, -0.78);
    driftSparks.visible = false;
    const spGeo = new THREE.ConeGeometry(0.14, 0.56, 5);
    spGeo.rotateX(-Math.PI / 2);
    const spMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.92, depthWrite: false });
    [-0.72, 0.72].forEach((sx) => {
      const s = new THREE.Mesh(spGeo, spMat);
      s.position.x = sx;
      s.renderOrder = 3;
      driftSparks.add(s);
    });
    driftSparks.userData.mat = spMat;
    bodyTilt.add(driftSparks);
  }

  if (isGhost) {
    const ghostMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.48, depthWrite: false });
    bodyTilt.traverse((o) => { if (o.isMesh) o.material = ghostMat; });
  }

  root.userData.v82Car = { bodyTilt, wheels, flameGroup, tailMat, brakePool, driftSparks };
  return root;
}

/**
 * Animates wheel spin, front wheel steering, body roll/pitch, brake-light glow,
 * and exhaust afterburner flames for both BlueFlame and Cruis'n Liberty rally cars.
 */
export function updateCarVisuals(carGroup, { speed = 0, maxSpeed = 60, steer = 0, boosting = false, boostBlend = null, braking = false, driftTier = 0, driftBoostBurst = 0, dt = 0.016, skipBodyTilt = false } = {}) {
  const data = carGroup?.userData?.v82Car;
  if (!data) return;

  // Clamp dt <= 0.05 to prevent tab-switch physics/visual spikes
  const safeDt = Math.max(0, Math.min(Number.isFinite(dt) ? dt : 0.016, 0.05));
  const reducedMotion =
    (typeof window !== "undefined" && (window.CAReduceMotion || window.__videoPause || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)))
    ? true
    : false;
  const burst = Math.max(0, Math.min(1, Number.isFinite(driftBoostBurst) ? driftBoostBurst : 0));

  const normV = Math.max(-1, Math.min(1, speed / Math.max(1, maxSpeed)));
  // Body roll into turns, squat on boost, nose-dive on braking
  const targetRoll = -steer * 0.11 * Math.min(1, Math.abs(speed) / Math.max(1, maxSpeed * 0.25));
  const targetPitch = boosting ? -0.06 : braking ? 0.045 : normV > 0.1 ? -0.02 * normV : normV < -0.1 ? 0.032 : 0;
  if (!skipBodyTilt) {
    const tiltDamp = reducedMotion ? 0.5 : 1.0;
    data.bodyTilt.rotation.z += (targetRoll * tiltDamp - data.bodyTilt.rotation.z) * (1 - Math.exp(-11 * safeDt));
    data.bodyTilt.rotation.x += (targetPitch * tiltDamp - data.bodyTilt.rotation.x) * (1 - Math.exp(-9 * safeDt));
  }

  // Wheels spin & front steering
  const spinDelta = speed * safeDt * 1.4;
  const steerAngle = steer * 0.36;
  for (const w of data.wheels) {
    if (w.front) {
      w.pivot.rotation.y += (steerAngle - w.pivot.rotation.y) * (1 - Math.exp(-14 * safeDt));
    }
    w.spin.rotation.x += spinDelta;
  }

  // Brake light intensity + ground reflection pool (smooth, dt-independent)
  const bBlend = boostBlend == null ? (boosting ? 1 : 0) : Math.max(0, Math.min(1, boostBlend));
  const easeK = 1 - Math.exp(-12 * safeDt);
  if (data.tailMat && data.tailMat.color) {
    const th = braking ? 0xff9e80 : boosting ? 0x00e5ff : 0xff2d2d;
    const tc = data.tailMat.color;
    const tr = ((th >> 16) & 255) / 255, tg = ((th >> 8) & 255) / 255, tb = (th & 255) / 255;
    tc.r += (tr - tc.r) * easeK;
    tc.g += (tg - tc.g) * easeK;
    tc.b += (tb - tc.b) * easeK;
  }
  if (data.brakePool && data.brakePool.material) {
    const targetOp = braking ? 0.65 : boosting ? 0.48 * Math.max(0.25, bBlend) : 0.0;
    data.brakePool.material.opacity += (targetOp - data.brakePool.material.opacity) * easeK;
    let sx = 1.0, sz = 1.0;
    if (braking) { data.brakePool.material.color.setHex(0xff3d2e); }
    else if (boosting) { data.brakePool.material.color.setHex(0x00e5ff); sx = 1.0 + 0.22 * bBlend; sz = 1.0 + 0.75 * bBlend; }
    data.brakePool.scale.set(
      data.brakePool.scale.x + (sx - data.brakePool.scale.x) * easeK,
      1.0,
      data.brakePool.scale.z + (sz - data.brakePool.scale.z) * easeK
    );
    if (!braking && !boosting && data.brakePool.material.opacity < 0.01) {
      data.brakePool.scale.set(1.0, 1.0, 1.0);
    }
  }

  // Afterburner flame scale & flicker (zero extra draws; steady under reducedMotion)
  if (data.driftSparks) {
    data.driftSparks.visible = driftTier > 0;
    if (driftTier > 0) {
      data.driftSparks.userData.mat.color.setHex(driftTier >= 2 ? 0xffd54a : 0x00e5ff);
      const sf = reducedMotion ? 1.0 : 0.8 + Math.sin(performance.now() * 0.06) * 0.3;
      const sc = driftTier >= 2 ? 1.35 * sf : 0.92 * sf;
      data.driftSparks.scale.set(sc, sc, sc * 1.25);
    }
  }
  if (data.flameGroup) {
    const effBoost = Math.max(bBlend, burst);
    const active = boosting || effBoost > 0.04 || Math.abs(normV) > 0.72;
    data.flameGroup.visible = active;
    if (active) {
      const flicker = reducedMotion ? 1.0 : 0.85 + Math.sin(performance.now() * 0.05) * 0.18;
      const baseLen = 0.45 + 0.4 * Math.abs(normV);
      const len = (baseLen + (1.85 - baseLen) * effBoost + burst * 0.35) * flicker;
      const rad = 0.72 + (1.2 - 0.72) * effBoost + burst * 0.18;
      data.flameGroup.scale.set(rad, rad, len);
    }
  }
}
