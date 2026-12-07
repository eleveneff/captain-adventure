/* Shared interior bounds, camera, and spot markers for every monument hall. */
(function (root) {
  function boxOf(spec) {
    return {
      name: spec.name,
      minX: spec.minX, maxX: spec.maxX,
      minZ: spec.minZ, maxZ: spec.maxZ,
      floor: spec.floor || 0,
      ceil: spec.ceil || 12,
      margin: spec.margin == null ? 1.1 : spec.margin
    };
  }

  function contains(box, x, z) {
    return x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ;
  }

  function clampPos(pos, box) {
    const m = box.margin;
    const x0 = box.minX + m;
    const x1 = box.maxX - m;
    const z0 = box.minZ + m;
    const z1 = box.maxZ - m;
    let moved = false;
    if (pos.x < x0) { pos.x = x0; moved = true; }
    if (pos.x > x1) { pos.x = x1; moved = true; }
    if (pos.z < z0) { pos.z = z0; moved = true; }
    if (pos.z > z1) { pos.z = z1; moved = true; }
    const y0 = box.floor;
    const y1 = box.floor + box.ceil - 1.6;
    if (pos.y < y0) { pos.y = y0; moved = true; }
    if (pos.y > y1) { pos.y = y1; moved = true; }
    return moved;
  }

  function hold(spec) {
    const CA = root.CaptainAdventure;
    if (!CA || !CA.captain || !spec) return null;
    const box = boxOf(spec);
    root.InteriorRoom.last = box;
    clampPos(CA.captain.position, box);
    const cam = CA.camera;
    if (cam) {
      const m = 0.5;
      const x0 = box.minX + m;
      const x1 = box.maxX - m;
      const z0 = box.minZ + m;
      const z1 = box.maxZ - m;
      const y0 = box.floor + 0.8;
      const y1 = box.floor + box.ceil - 0.6;
      const outside = cam.position.x < x0 || cam.position.x > x1 || cam.position.z < z0 || cam.position.z > z1 || cam.position.y < y0 || cam.position.y > y1;
      if (outside) {
        const dx = cam.position.x - CA.captain.position.x;
        const dz = cam.position.z - CA.captain.position.z;
        const dist = Math.hypot(dx, dz) || 1;
        const keep = Math.min(dist, 3.6);
        cam.position.set(
          Math.min(x1, Math.max(x0, CA.captain.position.x + (dx / dist) * keep)),
          Math.min(y1, Math.max(y0, CA.captain.position.y + 1.7)),
          Math.min(z1, Math.max(z0, CA.captain.position.z + (dz / dist) * keep))
        );
        if (cam.lookAt) cam.lookAt(CA.captain.position.x, CA.captain.position.y + 1.3, CA.captain.position.z);
      }
    }
    return box;
  }

  function ground(x, z, spec) {
    const box = boxOf(spec);
    if (!contains(box, x, z)) return null;
    return box.floor;
  }

  function marker(K, parent, x, y, z, color) {
    const mesh = new K.Mesh(new K.Circle(0.85, 20), new K.Basic({
      color: color || 0xffd23f,
      transparent: true,
      opacity: 0.55,
      depthWrite: false
    }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y + 0.04, z);
    mesh.name = "room-marker";
    mesh.userData.packKeep = 1;
    parent.add(mesh);
    return mesh;
  }

  root.InteriorRoom = { hold: hold, ground: ground, marker: marker, contains: contains, clampPos: clampPos };
})(typeof window !== "undefined" ? window : globalThis);
