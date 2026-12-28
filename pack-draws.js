/* Merge repeated static meshes so the outdoor view stays within the draw budget. */
(function () {
  const wait = () => {
    const CA = window.CaptainAdventure;
    const liberty = window.CaptainLiberty;
    if (!CA || !CA.scene || !liberty || !liberty.ready || !liberty.ready.then) {
      setTimeout(wait, 200);
      return;
    }
    const startPack = () => {
      setTimeout(pack, 800);
      setTimeout(repack, 2500);
      setTimeout(() => repack(true), 5000);
    };
    liberty.ready.then(startPack).catch(startPack);
  };

  function heroMesh(o) {
    let p = o;
    while (p) {
      const name = p.name || "";
      if (name === "v51-monument" || name === "v51-terrain" || name === "v51-massif" || name === "v51-plot-model" || name === "v51-arch" || name === "v51-alamo-plaque" || name === "v51-us-flag") return true;
      if (name.indexOf("lair-") === 0) return true;
      if (/^v51-(path|dock|plaque|map|cave|rally|room|lantern|bulb|label|ring)/.test(name)) return true;
      if (p.userData && (p.userData.role === "rushmore" || p.userData.role === "gate" || p.userData.role === "arch")) return true;
      p = p.parent;
    }
    const mat = o.material;
    if (mat && mat.onBeforeCompile && mat.onBeforeCompile.toString().length > 120) return true;
    if (mat && (mat.displacementMap || mat.normalMap) && !(mat.color && mat.color.getHexString && mat.color.getHexString() === "1a6fbf")) return true;
    return false;
  }

  function frozen(o, moving) {
    let p = o;
    while (p) {
      if (!p.visible) return false;
      if (moving.has(p)) return false;
      const name = p.name || "";
      if (name === "v50-cloud" || name === "v50-smoke" || name === "pack-static" || name === "v82-bf-scenery" || name === "lib-hall" || name === "mon-interior") return false;
      if (/^(lib|mon|arch)-/.test(name)) return false;
      if (p.userData && (p.userData.v50cloud || p.userData.v50puff || p.userData.packKeep)) return false;
      p = p.parent;
    }
    return !heroMesh(o);
  }

  function isGroundSlab(mesh) {
    const g = mesh.geometry;
    if (!g) return false;
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox;
    if (!bb) return false;
    const e = mesh.matrixWorld.elements;
    const sx = (bb.max.x - bb.min.x) * Math.hypot(e[0], e[1], e[2]);
    const sy = (bb.max.y - bb.min.y) * Math.hypot(e[4], e[5], e[6]);
    const sz = (bb.max.z - bb.min.z) * Math.hypot(e[8], e[9], e[10]);
    const maxY = bb.max.y * Math.hypot(e[4], e[5], e[6]) + e[13];
    return sx >= 6 && sz >= 6 && sy <= 1.6 && maxY >= -0.3 && maxY <= 0.85;
  }
  function worldCenter(mesh) {
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    const c = mesh.geometry.boundingSphere ? mesh.geometry.boundingSphere.center : { x: 0, y: 0, z: 0 };
    const e = mesh.matrixWorld.elements;
    return {
      x: e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12],
      z: e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14]
    };
  }
  function keyOf(mesh) {
    const mat = mesh.material;
    const map = mat.map && mat.map.uuid || "";
    const kind = mat.type === "MeshPhongMaterial" ? "phong" : (mat.type === "MeshBasicMaterial" ? "basic" : "lambert");
    if (!map && !mat.transparent) {
      const wc = worldCenter(mesh);
      const cell = Math.hypot(wc.x, wc.z) <= 90 ? 90 : 260;
      const cx = Math.round(wc.x / cell);
      const cz = Math.round(wc.z / cell);
      const near = Math.hypot(wc.x, wc.z) <= 55 ? 1 : 0;
      const isGrnd = isGroundSlab(mesh) || /^isle-terrain-/.test(mesh.name || "");
      return (isGrnd ? "ground|" : "solid|") + kind + "|" + near + "|" + cx + "|" + cz;
    }
    const color = mat.color && mat.color.getHexString ? mat.color.getHexString() : "";
    return [kind, color, map, mat.transparent ? 1 : 0, mat.depthWrite ? 1 : 0].join("|");
  }

  function collectHome(scene, turtle) {
    const CA = window.CaptainAdventure;
    const list = [];
    const probe = new (CA.gfxKit.Vector3)();
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      const n = o.name || "";
      if (n === "v8-dust" || n === "v8-exhaust" || n === "v8-contact" || n === "isle-sign" || n === "pack-static") return;
      if (/turtle|water|ocean|sky/i.test(n)) return;
      const pos = o.geometry.attributes.position;
      const step = Math.max(1, Math.floor(pos.count / 6));
      let sx = 0;
      let sz = 0;
      let samples = 0;
      for (let i = 0; i < pos.count; i += step) {
        probe.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        sx += probe.x;
        sz += probe.z;
        samples += 1;
      }
      if (!samples) return;
      const wx = sx / samples;
      const wz = sz / samples;
      if (Math.hypot(wx - turtle.cx, wz - turtle.cz) < (turtle.R || 24) + 50) return;
      if (Math.hypot(wx, wz) > 130) return;
      list.push(o);
    });
    return list;
  }
  function hideHomeAtTurtle(scene, cam) {
    const CA = window.CaptainAdventure;
    const turtle = CA && CA.isl && CA.isl.L && CA.isl.L.find((isle) => isle.id === "turtle");
    if (!turtle || !cam) return;
    const at = Math.hypot(cam.position.x - turtle.cx, cam.position.z - turtle.cz) < (turtle.R || 24) + 55;
    if (at && !pack.homeFar) pack.homeFar = collectHome(scene, turtle);
    if (!pack.homeFar) return;
    const far = pack.homeFar;
    for (let i = 0; i < far.length; i++) {
      const mesh = far[i];
      if (at) {
        if (mesh.userData.v81vis == null) mesh.userData.v81vis = mesh.visible ? 1 : 0;
        mesh.visible = false;
      } else if (mesh.userData.v81vis != null) {
        mesh.visible = mesh.userData.v81vis === 1;
        mesh.userData.v81vis = null;
      }
    }
    const chunks = pack.chunks || [];
    for (let i = 0; i < chunks.length; i++) {
      const mesh = chunks[i];
      const c = mesh.userData.packCenter;
      if (!c || Math.hypot(c.x, c.z) > 130) continue;
      if (Math.hypot(c.x - turtle.cx, c.z - turtle.cz) < (turtle.R || 24) + 80) continue;
      if (at) {
        mesh.userData.v82hide = 1;
        mesh.visible = false;
      } else if (mesh.userData.v82hide) {
        mesh.userData.v82hide = 0;
        mesh.visible = true;
      }
    }
  }

  function pack() {
    const CA = window.CaptainAdventure;
    if (!CA || !CA.scene || pack.done) return;
    try { packNow(CA); } catch (err) { window.__packDraws = { error: String(err && err.message || err) }; }
  }
  function coarsenMesh(mesh) {
    const geo = mesh.geometry;
    const p = geo && geo.parameters;
    const K = window.CaptainAdventure && window.CaptainAdventure.gfxKit;
    if (!p || !K) return;
    let up = mesh;
    while (up) {
      const n = up.name || "";
      if (/monument|rushmore|arch|captain|water|terrain|massif|car|banner/.test(n)) return;
      if (up.userData && (up.userData.role || up.userData.v82)) return;
      up = up.parent;
    }
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const r = geo.boundingSphere ? geo.boundingSphere.radius : 0;
    if (geo.type === "SphereGeometry" && p.widthSegments > 10 && p.radius && Math.abs(r - p.radius) < p.radius * 0.35) {
      mesh.geometry = new K.Sphere(p.radius, 8, 6);
    } else if (geo.type === "CylinderGeometry" && p.radialSegments > 10) {
      mesh.geometry = new K.Cyl(p.radiusTop, p.radiusBottom, p.height, 7);
    } else if (geo.type === "TorusGeometry" && p.tubularSegments > 12) {
      mesh.geometry = new K.Torus(p.radius, p.tube, 4, 10);
    }
  }
  function trimAround(scene, cx, cz, cap) {
    const list = [];
    scene.traverse((o) => {
      if (!o.isMesh || !o.visible || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      if (o.userData && (o.userData.keepUnpacked || o.userData.packKeep || o.userData.noTrim || o.userData.hidePlane)) return;
      let p = o, n = "";
      while (p) {
        if (!p.visible) return;
        n += " " + (p.name || "");
        p = p.parent;
      }
      n = n.toLowerCase();
      if (/terrain|water|monument|massif|captain|arch|road|salt|pack|hall|interior|rushmore|palm|flower|petal|wreath|rope|rail|v82-bf-scenery|hub-beach-/.test(n)) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const tris = o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3;
      const wc = worldCenter(o);
      if (Math.hypot(wc.x - cx, wc.z - cz) > 110) return;
      const rad = (o.geometry.boundingSphere ? o.geometry.boundingSphere.radius : 1) * Math.max(o.scale.x || 1, o.scale.y || 1, o.scale.z || 1);
      if (rad > 40 || rad < 4.5) return;
      list.push({ o: o, tris: tris, rad: rad });
    });
    list.sort((a, b) => b.rad - a.rad);
    let used = 0;
    list.forEach((item) => {
      if (item.rad >= 30 || used + item.tris <= cap) used += item.tris;
      else { item.o.visible = false; item.o.userData.v83trimmed = 1; }
    });
  }
  function trimHome(scene) {
    scene.updateMatrixWorld(true);
    trimAround(scene, 0, 0, 38000);
    const terrain = scene.getObjectByName("v51-terrain");
    if (terrain && terrain.geometry) {
      if (!terrain.geometry.boundingSphere) terrain.geometry.computeBoundingSphere();
      const c = terrain.geometry.boundingSphere.center;
      trimAround(scene, c.x, c.z, 40000);
    }
  }
  function hasVisibleAncestorsBelow(o, stopRoot) {
    let p = o;
    while (p && p !== stopRoot) {
      if (!p.visible) return false;
      p = p.parent;
    }
    return true;
  }

  function batchSubtreeOutlines(root, meshes, label) {
    if (!meshes || meshes.length < 2) return 0;
    const first = meshes[0];
    const mat = first.material;
    const M4 = first.matrixWorld && first.matrixWorld.constructor;
    const Attr = first.geometry && first.geometry.attributes && first.geometry.attributes.position && first.geometry.attributes.position.constructor;
    const GeoCtor = first.geometry && first.geometry.constructor;
    const MeshCtor = first.constructor;
    if (!M4 || !Attr || !GeoCtor || !MeshCtor) return 0;
    const posChunks = [], nrmChunks = [], indices = [];
    let totalVerts = 0;
    const m4 = new M4();
    const inv = new M4();
    root.updateMatrixWorld(true);
    inv.copy(root.matrixWorld).invert();
    for (let i = 0; i < meshes.length; i++) {
      const mesh = meshes[i];
      const srcG = mesh.geometry;
      if (!srcG || !srcG.attributes || !srcG.attributes.position || !srcG.attributes.normal) continue;
      const posAttr = srcG.attributes.position;
      const nrmAttr = srcG.attributes.normal;
      const idxAttr = srcG.index;
      const count = posAttr.count;
      const base = totalVerts;
      m4.multiplyMatrices(inv, mesh.matrixWorld);
      const e = m4.elements;
      const det = e[0] * (e[5] * e[10] - e[6] * e[9]) - e[1] * (e[4] * e[10] - e[6] * e[8]) + e[2] * (e[4] * e[9] - e[5] * e[8]);
      const flip = det < 0;
      // Normal matrix (inverse-transpose of upper-left 3x3 of m4)
      const a00 = e[0], a01 = e[4], a02 = e[8];
      const a10 = e[1], a11 = e[5], a12 = e[9];
      const a20 = e[2], a21 = e[6], a22 = e[10];
      const c00 = a11 * a22 - a12 * a21, c01 = a12 * a20 - a10 * a22, c02 = a10 * a21 - a11 * a20;
      const c10 = a02 * a21 - a01 * a22, c11 = a00 * a22 - a02 * a20, c12 = a01 * a20 - a00 * a21;
      const c20 = a01 * a12 - a02 * a11, c21 = a02 * a10 - a00 * a12, c22 = a00 * a11 - a01 * a10;
      const pOut = new Float32Array(count * 3);
      const nOut = new Float32Array(count * 3);
      for (let v = 0; v < count; v++) {
        const px = posAttr.getX(v), py = posAttr.getY(v), pz = posAttr.getZ(v);
        pOut[v * 3]     = a00 * px + a01 * py + a02 * pz + e[12];
        pOut[v * 3 + 1] = a10 * px + a11 * py + a12 * pz + e[13];
        pOut[v * 3 + 2] = a20 * px + a21 * py + a22 * pz + e[14];
        const nx = nrmAttr.getX(v), ny = nrmAttr.getY(v), nz = nrmAttr.getZ(v);
        let rx = c00 * nx + c01 * ny + c02 * nz;
        let ry = c10 * nx + c11 * ny + c12 * nz;
        let rz = c20 * nx + c21 * ny + c22 * nz;
        const rl = Math.hypot(rx, ry, rz) || 1;
        nOut[v * 3]     = rx / rl;
        nOut[v * 3 + 1] = ry / rl;
        nOut[v * 3 + 2] = rz / rl;
      }
      if (idxAttr) {
        for (let t = 0; t + 2 < idxAttr.count; t += 3) {
          const a = idxAttr.getX(t) + base;
          const b = idxAttr.getX(t + 1) + base;
          const c = idxAttr.getX(t + 2) + base;
          if (flip) indices.push(a, c, b);
          else indices.push(a, b, c);
        }
      } else {
        for (let t = 0; t + 2 < count; t += 3) {
          if (flip) indices.push(base + t, base + t + 2, base + t + 1);
          else indices.push(base + t, base + t + 1, base + t + 2);
        }
      }
      posChunks.push(pOut);
      nrmChunks.push(nOut);
      totalVerts += count;
    }
    if (totalVerts === 0 || indices.length === 0) return 0;
    const mergedPos = new Float32Array(totalVerts * 3);
    const mergedNrm = new Float32Array(totalVerts * 3);
    let off = 0;
    for (let i = 0; i < posChunks.length; i++) {
      mergedPos.set(posChunks[i], off);
      mergedNrm.set(nrmChunks[i], off);
      off += posChunks[i].length;
    }
    const geo = new GeoCtor();
    geo.setAttribute("position", new Attr(mergedPos, 3));
    geo.setAttribute("normal", new Attr(mergedNrm, 3));
    geo.setIndex(indices);
    geo.computeBoundingSphere();
    const outMesh = new MeshCtor(geo, mat);
    outMesh.name = label;
    outMesh.castShadow = false;
    outMesh.receiveShadow = false;
    outMesh.renderOrder = -1;
    outMesh.raycast = () => {};
    outMesh.userData.keepUnpacked = true;
    outMesh.userData.noTrim = true;
    outMesh.userData.noMerge = true;
    outMesh.userData.joh96Outline = 1;
    root.add(outMesh);
    for (let i = 0; i < meshes.length; i++) {
      const mesh = meshes[i];
      mesh.userData.v83packed = 1;
      Object.defineProperty(mesh, "visible", { configurable: true, get() { return false; }, set() {} });
    }
    return meshes.length;
  }

  function batchRigidGroup(root, skipRoots, labelPrefix, excludeFxPart) {
    const bodyBuckets = new Map();
    const outlineBuckets = new Map();
    const isUnder = (o, target) => {
      let q = o;
      while (q) { if (q === target) return true; q = q.parent; }
      return false;
    };
    const isSkipped = (o) => {
      for (let i = 0; i < skipRoots.length; i++) {
        if (skipRoots[i] && isUnder(o, skipRoots[i])) return true;
      }
      return false;
    };
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || !o.visible || !o.geometry || !o.material) return;
      if (!hasVisibleAncestorsBelow(o, root)) return;
      if (o.userData && (o.userData.v83packed || o.userData.packKeep || o.userData.keepUnpacked)) return;
      if (isSkipped(o)) return;
      if (excludeFxPart && o.userData && o.userData.fxPart) return;
      if (Array.isArray(o.material)) return;
      const mat = o.material;
      if (mat.isShaderMaterial || mat.isSpriteMaterial || mat.transparent || mat.map) return;
      if (!o.geometry.attributes || !o.geometry.attributes.position) return;
      if (o.geometry.morphAttributes && o.geometry.morphAttributes.position) return;
      const nm = (o.name || "").toLowerCase();
      if (/prop|wheel|flag|rotor|light|glow|wake|spray|hl-active-rig/.test(nm)) return;
      let up = o.parent;
      while (up && up !== root) {
        if ((up.name || "").toLowerCase().indexOf("hl-active-rig") >= 0) return;
        up = up.parent;
      }
      if (mat.type === "MeshBasicMaterial" && mat.side === 1) {
        const ok = mat.uuid;
        const list = outlineBuckets.get(ok) || [];
        list.push(o);
        outlineBuckets.set(ok, list);
        return;
      }
      const em = mat.emissive && mat.emissive.getHex ? mat.emissive.getHex() : 0;
      const ei = typeof mat.emissiveIntensity === "number" ? mat.emissiveIntensity.toFixed(3) : "0";
      const sp = mat.specular && mat.specular.getHex ? mat.specular.getHex() : 0;
      const sh = typeof mat.shininess === "number" ? mat.shininess.toFixed(1) : "";
      const ev = mat.envMap && mat.envMap.uuid ? mat.envMap.uuid : "";
      const rf = typeof mat.reflectivity === "number" ? mat.reflectivity.toFixed(2) : "";
      const cm = mat.combine != null ? mat.combine : "";
      const rgh = typeof mat.roughness === "number" ? mat.roughness.toFixed(3) : "";
      const met = typeof mat.metalness === "number" ? mat.metalness.toFixed(3) : "";
      const bk = [mat.type, mat.side || 0, mat.flatShading ? 1 : 0, em, ei, sp, sh, ev, rf, cm, rgh, met].join("|");
      const list = bodyBuckets.get(bk) || [];
      list.push(o);
      bodyBuckets.set(bk, list);
    });
    let batched = 0;
    outlineBuckets.forEach((list) => {
      batched += batchSubtreeOutlines(root, list, labelPrefix + "-ink");
    });
    bodyBuckets.forEach((list) => {
      if (list.length < 2) return;
      const origPos = root.position.clone();
      const origRot = root.rotation.clone();
      const origQuat = root.quaternion.clone();
      const origScale = root.scale.clone();
      // Temporarily compute local-space transforms relative to root via build()
      const M4 = root.matrixWorld.constructor;
      const inv = new M4().copy(root.matrixWorld).invert();
      const built = build(list);
      if (!built) return;
      built.geometry.applyMatrix4(inv);
      built.geometry.computeBoundingSphere();
      built.name = labelPrefix + "-batch";
      built.userData.keepUnpacked = true;
      built.userData.noTrim = true;
      built.userData.noMerge = true;
      built.castShadow = false;
      built.receiveShadow = false;
      root.add(built);
      if (pack.chunks) {
        const idx = pack.chunks.indexOf(built);
        if (idx >= 0) pack.chunks.splice(idx, 1);
      }
      list.forEach((mesh) => {
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.userData.v83packed = 1;
        Object.defineProperty(mesh, "visible", { configurable: true, get() { return false; }, set() {} });
      });
      batched += list.length;
      void origPos; void origRot; void origQuat; void origScale;
    });
    return batched;
  }

  function batchMotorboatHullAndDriver(CA) {
    const mb = CA && CA.VEH && CA.VEH.motorboat && CA.VEH.motorboat.obj;
    if (!mb || (mb.userData && mb.userData.__joh96Batched)) return;
    const drv = mb.userData && mb.userData.driver;
    const origPos = mb.position.clone();
    const origRot = mb.rotation.clone();
    const origQuat = mb.quaternion.clone();
    const origScale = mb.scale.clone();
    mb.position.set(0, 0, 0);
    mb.rotation.set(0, 0, 0);
    mb.scale.set(1, 1, 1);
    mb.updateMatrixWorld(true);
    let batchedCount = batchRigidGroup(mb, drv ? [drv] : [], "joh96-mb-hull", true);
    if (drv && drv.userData) {
      const du = drv.userData;
      const animatedSubs = [];
      if (Array.isArray(du.legs)) du.legs.forEach((g) => g && animatedSubs.push(g));
      if (Array.isArray(du.arms)) du.arms.forEach((g) => g && animatedSubs.push(g));
      if (du.head) animatedSubs.push(du.head);
      if (du.hat) animatedSubs.push(du.hat);
      if (du.acc) animatedSubs.push(du.acc);
      // Batch driver torso/body excluding independently animated subtrees
      batchedCount += batchRigidGroup(drv, animatedSubs, "joh96-mb-drv-body", true);
      // Batch each visible limb/head/hat subtree independently so animations stay intact and hidden legs never merge
      if (Array.isArray(du.legs)) du.legs.forEach((g, i) => {
        if (g && g.visible) batchedCount += batchRigidGroup(g, [], "joh96-mb-drv-leg" + i, true);
      });
      if (Array.isArray(du.arms)) du.arms.forEach((g, i) => {
        if (g && g.visible) batchedCount += batchRigidGroup(g, [], "joh96-mb-drv-arm" + i, true);
      });
      if (du.head && du.head.visible) batchedCount += batchRigidGroup(du.head, [], "joh96-mb-drv-head", true);
      if (du.hat && du.hat.visible) batchedCount += batchRigidGroup(du.hat, [], "joh96-mb-drv-hat", true);
    }
    mb.position.copy(origPos);
    mb.rotation.copy(origRot);
    mb.quaternion.copy(origQuat);
    mb.scale.copy(origScale);
    mb.updateMatrixWorld(true);
    if (!mb.userData) mb.userData = {};
    mb.userData.__joh96Batched = 1;
    mb.userData.__joh96BatchedCount = batchedCount;
  }

  function packNow(CA) {
    const scene = CA.scene;
    scene.updateMatrixWorld(true);
    void coarsenMesh;
    if (!pack.trimmed) { trimHome(scene); pack.trimmed = true; }
    batchMotorboatHullAndDriver(CA);
    const moving = new Set();
    const veh = CA.VEH || {};
    Object.keys(veh).forEach((id) => {
      if (veh[id] && veh[id].obj) moving.add(veh[id].obj);
    });
    if (CA.captain) moving.add(CA.captain);
    const groups = new Map();
    scene.traverse((o) => {
      if (o.userData && o.userData.hidePlane) { o.visible = false; return; }
      if (!o.isMesh || o.isInstancedMesh || !o.visible || !o.geometry || !o.material) return;
      if (o.userData && (o.userData.v83packed || o.userData.keepUnpacked)) return;
      const srcN = o.geometry.index ? o.geometry.index.count / 3 : (o.geometry.attributes.position ? o.geometry.attributes.position.count / 3 : 0);
      if (srcN >= 1600) {
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        const sc = Math.max(o.scale.x || 1, o.scale.y || 1, o.scale.z || 1);
        const rad = (o.geometry.boundingSphere ? o.geometry.boundingSphere.radius : 1) * sc;
        if (rad < 8) return;
      }
      if (Array.isArray(o.material)) return;
      const mat = o.material;
      if (mat.isShaderMaterial || mat.isSpriteMaterial || mat.transparent) return;
      if (mat.normalMap && mat.color && mat.color.getHexString && mat.color.getHexString() === "1a6fbf") return;
      if (!o.geometry.attributes || !o.geometry.attributes.position) return;
      if (o.geometry.morphAttributes && o.geometry.morphAttributes.position) return;
      if (!frozen(o, moving)) return;
      const list = groups.get(keyOf(o)) || [];
      list.push(o);
      groups.set(keyOf(o), list);
    });
    let merged = 0;
    let biggest = 0;
    let logged = false;
    groups.forEach((list) => {
      if (list.length > biggest) biggest = list.length;
      if (!logged && list.length > 8) {
        logged = true;
        const ranked = list.map((m) => {
          const g = m.geometry;
          const n = g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0);
          return { name: m.name || "(unnamed)", tris: n };
        }).sort((a, b) => b.tris - a.tris).slice(0, 15);
        window.__v82heavy = ranked;
        console.log("v82 heavy " + ranked.map((r) => r.name + " " + Math.round(r.tris)).join(" | "));
      }
      if (list.length < 2) return;
      const subs = [];
      let cur = [];
      let curVerts = 0;
      for (let i = 0; i < list.length; i++) {
        const m = list[i];
        const vc = m.geometry.attributes.position.count;
        if (cur.length && curVerts + vc > 16000) {
          if (cur.length >= 2) subs.push(cur);
          else if (subs.length) subs[subs.length - 1].push(cur[0]);
          cur = [m];
          curVerts = vc;
        } else {
          cur.push(m);
          curVerts += vc;
        }
      }
      if (cur.length >= 2) subs.push(cur);
      else if (cur.length === 1 && subs.length) subs[subs.length - 1].push(cur[0]);
      for (let s = 0; s < subs.length; s++) {
        const sub = subs[s];
        const built = build(sub);
        if (!built) continue;
        scene.add(built);
        sub.forEach((mesh) => {
          mesh.castShadow = false;
          mesh.receiveShadow = false;
          mesh.userData.v83packed = 1;
          Object.defineProperty(mesh, "visible", { configurable: true, get() { return false; }, set() {} });
        });
        merged += sub.length;
      }
    });
    scene.traverse((o) => {
      if (!o.isMesh || !o.userData || !o.userData.fxPart) return;
      if (o.userData.joh96Outline || o.userData.keepUnpacked) return;
      if (heroMesh(o)) return;
      Object.defineProperty(o, "visible", { configurable: true, get() { return false; }, set() {} });
    });
    let shaved = 0;
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (!o.isMesh || !o.castShadow || o.name === "pack-static") return;
      if (!o.geometry || !frozen(o, moving)) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const e = o.matrixWorld.elements;
      const world = Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10]));
      const radius = (o.geometry.boundingSphere ? o.geometry.boundingSphere.radius : 1) * world;
      const wc = worldCenter(o);
      if (radius < 6 || isGroundSlab(o) || Math.hypot(wc.x, wc.z) > 75) {
        o.castShadow = false;
        shaved++;
      }
    });
    if (veh.motorboat && veh.motorboat.obj && veh.motorboat.obj.userData && veh.motorboat.obj.userData.driver) {
      veh.motorboat.obj.userData.driver.traverse((m) => { if (m.isMesh) m.castShadow = false; });
    }
    if (!pack.hooked && CA.renderer) {
      const prev = CA.renderer.render.bind(CA.renderer);
      CA.renderer.render = function (scene, camera) {
        const cam = camera || CA.camera;
        const limit = cam && cam.position.y > 55 ? 1600 : 680;
        const list = pack.chunks || [];
        for (let i = 0; i < list.length; i++) {
          const mesh = list[i];
          const c = mesh.userData.packCenter;
          if (!c || !cam) continue;
          const dx = cam.position.x - c.x;
          const dz = cam.position.z - c.z;
          const distSq = dx * dx + dz * dz;
          mesh.visible = distSq < limit * limit;
          if (mesh.visible && mesh.userData.lodMid && mesh.userData.lodFar) {
            const cur = mesh.userData.lodLevel || 0;
            let next = cur;
            if (cur === 0) {
              if (distSq > 255 * 255) next = 2;
              else if (distSq > 155 * 155) next = 1;
            } else if (cur === 1) {
              if (distSq > 255 * 255) next = 2;
              else if (distSq < 138 * 138) next = 0;
            } else {
              if (distSq < 138 * 138) next = 0;
              else if (distSq < 235 * 235) next = 1;
            }
            if (next !== cur) {
              mesh.userData.lodLevel = next;
              mesh.geometry = next === 2 ? mesh.userData.lodFar : (next === 1 ? mesh.userData.lodMid : mesh.userData.lodHigh);
            }
          }
        }
        const bits = pack.farBits || [];
        const bitLimit = 150;
        for (let i = 0; i < bits.length; i++) {
          const mesh = bits[i];
          if (mesh.userData && mesh.userData.fxPart) continue;
          if (mesh.name === "v8-dust" || mesh.name === "v8-exhaust") continue;
          const e = mesh.matrixWorld.elements;
          const c = mesh.geometry && mesh.geometry.boundingSphere ? mesh.geometry.boundingSphere.center : null;
          const wx = c ? e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12] : e[12];
          const wy = c ? e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13] : e[13];
          const wz = c ? e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14] : e[14];
          const dx = cam.position.x - wx;
          const dy = cam.position.y - wy;
          const dz = cam.position.z - wz;
          const bitFar = dx * dx + dy * dy + dz * dz >= bitLimit * bitLimit;
          if (bitFar) mesh.visible = false;
          else if (mesh.userData.v82bit) mesh.visible = true;
          mesh.userData.v82bit = bitFar ? 1 : 0;
        }
        const dust = scene && scene.getObjectByName && scene.getObjectByName("v8-dust");
        const exhaust = scene && scene.getObjectByName && scene.getObjectByName("v8-exhaust");
        [dust, exhaust].forEach((mesh) => {
          if (!mesh || !(mesh.count > 0)) return;
          const locked = Object.getOwnPropertyDescriptor(mesh, "visible");
          if (locked && locked.get) delete mesh.visible;
          mesh.visible = true;
        });
        hideHomeAtTurtle(scene, cam);
        const cull = (window.__v82cull || 1);
        const halls = ["lib-hall", "mon-interior"];
        for (let h = 0; h < halls.length; h++) {
          const hall = scene.getObjectByName && scene.getObjectByName(halls[h]);
          if (!hall) continue;
          hall.updateWorldMatrix(true, false);
          const he = hall.matrixWorld.elements;
          const hx = cam.position.x - he[12];
          const hy = cam.position.y - he[13];
          const hz = cam.position.z - he[14];
          if (hx * hx + hy * hy + hz * hz > 70 * 70) hall.visible = false;
        }
        const heroes = pack.farHeroes || [];
        for (let i = 0; i < heroes.length; i++) {
          const mesh = heroes[i];
          const info = mesh.userData.v82sphere;
          if (!info) continue;
          const dx = cam.position.x - info.x;
          const dy = cam.position.y - info.y;
          const dz = cam.position.z - info.z;
          const dist = Math.hypot(dx, dy, dz);
          const named = mesh.name || "";
          const farTerrain = /v51-terrain|v51-massif/.test(named) && dist > 190 * cull;
          const away = farTerrain || dist - info.r > 150 * cull;
          if (/v51-rally/.test(named)) {
            mesh.visible = !away || document.body.classList.contains("v51-racing");
            mesh.userData.v82heroHide = mesh.visible ? 0 : 1;
            continue;
          }
          if (away) mesh.visible = false;
          else if (mesh.userData.v82heroHide) mesh.visible = true;
          mesh.userData.v82heroHide = away ? 1 : 0;
        }
        const props = pack.farProps || [];
        const propLimit = 180 * cull;
        for (let i = 0; i < props.length; i++) {
          const mesh = props[i];
          if (!mesh.parent) continue;
          const e = mesh.matrixWorld.elements;
          const dx = cam.position.x - e[12];
          const dy = cam.position.y - e[13];
          const dz = cam.position.z - e[14];
          const far = dx * dx + dy * dy + dz * dz > propLimit * propLimit;
          if (far) mesh.visible = false;
          else if (mesh.userData.v82far) mesh.visible = true;
          mesh.userData.v82far = far ? 1 : 0;
          if (mesh.castShadow || mesh.userData.v82shadow) {
            if (mesh.userData.v82shadow == null) mesh.userData.v82shadow = 1;
            mesh.castShadow = !far && dx * dx + dy * dy + dz * dz < 80 * 80;
          }
        }
        return prev(scene, camera);
      };
      pack.hooked = true;
    }
    const skipVisOrMode = (o) => {
      let p = o;
      while (p) {
        if (!p.visible && !(p === o && p.userData && (p.userData.v82far || p.userData.v82bit))) return true;
        const nm = p.name || "";
        if (nm === "v82-bf-scenery" || nm === "lib-hall" || nm === "mon-interior" || /^(lib|mon|arch)-/.test(nm)) return true;
        p = p.parent;
      }
      return false;
    };
    const bits = [];
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (!o.isMesh || !o.geometry || o.name === "pack-static" || skipVisOrMode(o) || (o.userData && (o.userData.fxPart || o.userData.keepUnpacked || o.userData.noTrim || o.userData.packKeep || o.userData.hidePlane || o.userData.v83trimmed))) return;
      if (o.name === "v8-dust" || o.name === "v8-exhaust" || o.name === "v51-palm") return;
      const locked = Object.getOwnPropertyDescriptor(o, "visible");
      if (locked && locked.get) return;
      const tris = o.geometry.index ? o.geometry.index.count / 3 : (o.geometry.attributes.position ? o.geometry.attributes.position.count / 3 : 0);
      if (tris >= 60) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const e = o.matrixWorld.elements;
      const sc = Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10]));
      const radius = (o.geometry.boundingSphere ? o.geometry.boundingSphere.radius : 1) * sc;
      if (radius < 4.5) bits.push(o);
    });
    const farProps = [];
    scene.traverse((o) => {
      if (!o.isMesh || o.name === "pack-static" || skipVisOrMode(o) || (o.userData && (o.userData.packKeep || o.userData.v83trimmed || o.userData.keepUnpacked))) return;
      const n = o.name || "";
      if (/water|ocean|terrain|sky|captain|monument|massif|v51-root|isle-statics-/.test(n)) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const e = o.matrixWorld.elements;
      const sc = Math.max(Math.hypot(e[0], e[1], e[2]), 0.001);
      const radius = (o.geometry.boundingSphere ? o.geometry.boundingSphere.radius : 1) * sc;
      if (radius >= 4.5 && radius < 40) farProps.push(o);
    });
    const heroes = [];
    scene.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      const n = o.name || "";
      if (!/v51-terrain|v51-massif|deep-buoys|v51-rally/.test(n)) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const c = o.geometry.boundingSphere.center;
      o.updateWorldMatrix(true, false);
      const e = o.matrixWorld.elements;
      o.userData.v82sphere = {
        x: e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12],
        y: e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13],
        z: e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14],
        r: o.geometry.boundingSphere.radius * Math.max(Math.hypot(e[0], e[1], e[2]), 0.001)
      };
      heroes.push(o);
    });
    pack.farHeroes = heroes;
    pack.farProps = farProps;
    pack.farBits = bits;
    pack.done = true;
    pack.eligibleCount = eligibleCount(CA);
    pack.totalMerged = (pack.totalMerged || 0) + merged;
    window.__packDraws = {
      merged: pack.totalMerged,
      groups: groups.size,
      biggest: biggest,
      shaved: shaved,
      lodChunks: pack.lodChunks || 0,
      lodFullTris: Math.round(pack.lodFullTris || 0),
      lodMidTris: Math.round(pack.lodMidTris || 0),
      lodFarTris: Math.round(pack.lodFarTris || 0)
    };
  }

  function clusterGeoAt(srcGeo, cellSize) {
    const pos = srcGeo.attributes.position;
    const nrm = srcGeo.attributes.normal;
    const uv = srcGeo.attributes.uv;
    const col = srcGeo.attributes.color;
    const idx = srcGeo.index;
    const vCount = pos.count;
    const invCell = 1 / cellSize;
    const bb = srcGeo.boundingBox;
    const minX = bb ? bb.min.x : 0;
    const minY = bb ? bb.min.y : 0;
    const minZ = bb ? bb.min.z : 0;
    const cellMap = new Map();
    const remap = new Int32Array(vCount);
    const sums = [];
    for (let i = 0; i < vCount; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const gx = Math.floor((x - minX) * invCell);
      const gy = Math.floor((y - minY) * invCell);
      const gz = Math.floor((z - minZ) * invCell);
      const key = gx + "," + gy + "," + gz;
      let id = cellMap.get(key);
      if (id === undefined) {
        id = sums.length;
        cellMap.set(key, id);
        sums.push({
          n: 1, px: x, py: y, pz: z,
          nx: nrm ? nrm.getX(i) : 0, ny: nrm ? nrm.getY(i) : 1, nz: nrm ? nrm.getZ(i) : 0,
          u: uv ? uv.getX(i) : 0, v: uv ? uv.getY(i) : 0,
          r: col ? col.getX(i) : 1, g: col ? col.getY(i) : 1, b: col ? col.getZ(i) : 1
        });
      } else {
        const s = sums[id];
        s.n++;
        s.px += x; s.py += y; s.pz += z;
        if (nrm) { s.nx += nrm.getX(i); s.ny += nrm.getY(i); s.nz += nrm.getZ(i); }
        if (uv) { s.u += uv.getX(i); s.v += uv.getY(i); }
        if (col) { s.r += col.getX(i); s.g += col.getY(i); s.b += col.getZ(i); }
      }
      remap[i] = id;
    }
    const outIdx = [];
    const triTotal = idx ? idx.count : vCount;
    for (let t = 0; t + 2 < triTotal; t += 3) {
      const a = remap[idx ? idx.getX(t) : t];
      const b = remap[idx ? idx.getX(t + 1) : t + 1];
      const c = remap[idx ? idx.getX(t + 2) : t + 2];
      if (a === b || b === c || c === a) continue;
      outIdx.push(a, b, c);
    }
    return { sums, outIdx, tris: outIdx.length / 3 };
  }

  function buildClusteredGeo(srcGeo, cluster) {
    const sums = cluster.sums;
    const nv = sums.length;
    const pos = srcGeo.attributes.position;
    const Attr = pos.constructor;
    const hasNrm = !!srcGeo.attributes.normal;
    const hasUv = !!srcGeo.attributes.uv;
    const hasCol = !!srcGeo.attributes.color;
    const pArr = new Float32Array(nv * 3);
    const nArr = hasNrm ? new Float32Array(nv * 3) : null;
    const uArr = hasUv ? new Float32Array(nv * 2) : null;
    const cArr = hasCol ? new Float32Array(nv * 3) : null;
    for (let i = 0; i < nv; i++) {
      const s = sums[i];
      const invN = 1 / s.n;
      pArr[i * 3] = s.px * invN;
      pArr[i * 3 + 1] = s.py * invN;
      pArr[i * 3 + 2] = s.pz * invN;
      if (nArr) {
        const len = Math.hypot(s.nx, s.ny, s.nz) || 1;
        nArr[i * 3] = s.nx / len;
        nArr[i * 3 + 1] = s.ny / len;
        nArr[i * 3 + 2] = s.nz / len;
      }
      if (uArr) { uArr[i * 2] = s.u * invN; uArr[i * 2 + 1] = s.v * invN; }
      if (cArr) { cArr[i * 3] = s.r * invN; cArr[i * 3 + 1] = s.g * invN; cArr[i * 3 + 2] = s.b * invN; }
    }
    const g = new srcGeo.constructor();
    g.setAttribute("position", new Attr(pArr, 3));
    if (nArr) g.setAttribute("normal", new Attr(nArr, 3));
    if (uArr) g.setAttribute("uv", new Attr(uArr, 2));
    if (cArr) g.setAttribute("color", new Attr(cArr, 3));
    g.setIndex(cluster.outIdx);
    g.computeBoundingSphere();
    return g;
  }

  function simplifyPackGeo(srcGeo, targetRatio) {
    if (!srcGeo || !srcGeo.attributes || !srcGeo.attributes.position) return null;
    const srcTris = srcGeo.index ? srcGeo.index.count / 3 : srcGeo.attributes.position.count / 3;
    if (srcTris < 400) return null;
    if (!srcGeo.boundingBox) srcGeo.computeBoundingBox();
    const bb = srcGeo.boundingBox;
    if (!bb) return null;
    const sx = bb.max.x - bb.min.x;
    const sy = bb.max.y - bb.min.y;
    const sz = bb.max.z - bb.min.z;
    const maxDim = Math.max(sx, sy, sz, 1);
    const targetTris = srcTris * targetRatio;
    const minKeep = Math.min(24, srcTris * 0.15);
    // Log-space binary search over [maxDim/300, maxDim/3] for accurate target ratio hit
    let lo = maxDim / 300;
    let hi = maxDim / 3;
    let best = null;
    let bestDiff = Infinity;
    for (let iter = 0; iter < 8; iter++) {
      const mid = Math.sqrt(lo * hi);
      const cl = clusterGeoAt(srcGeo, mid);
      const diff = Math.abs(cl.tris - targetTris);
      if (cl.tris >= minKeep && cl.tris <= srcTris * 0.90 && diff < bestDiff) {
        best = cl;
        bestDiff = diff;
      }
      if (cl.tris > targetTris) lo = mid;
      else hi = mid;
    }
    if (!best) return null;
    return buildClusteredGeo(srcGeo, best);
  }

  function attachChunkLod(mesh, geo) {
    const srcTris = geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3;
    mesh.userData.packHighTris = srcTris;
    if (mesh.userData.isGroundChunk || srcTris < 400) return false;
    const mid = simplifyPackGeo(geo, 0.52);
    const far = simplifyPackGeo(geo, 0.30);
    if (!mid && !far) return false;
    mesh.userData.lodLevel = 0;
    mesh.userData.lodHigh = geo;
    mesh.userData.lodMid = mid || geo;
    mesh.userData.lodFar = far || mid || geo;
    mesh.userData.lodMidTris = (mesh.userData.lodMid.index ? mesh.userData.lodMid.index.count : mesh.userData.lodMid.attributes.position.count) / 3;
    mesh.userData.lodFarTris = (mesh.userData.lodFar.index ? mesh.userData.lodFar.index.count : mesh.userData.lodFar.attributes.position.count) / 3;
    return true;
  }

  function build(list) {
    const first = list[0];
    const Attr = first.geometry.attributes.position.constructor;
    const positions = [];
    const normals = [];
    const uvs = [];
    const colors = [];
    const indices = [];
    let vcount = 0;
    const needsUv = list.some((m) => m.geometry.attributes.uv) && !!(first.material && first.material.map);
    const solid = !first.material.map && !first.material.transparent;
    const needsColor = solid || list.some((m) => m.geometry.attributes.color || (m.material && m.material.vertexColors));
    let cast = false;
    let receive = false;
    for (let m = 0; m < list.length; m++) {
      const mesh = list[m];
      mesh.updateWorldMatrix(true, false);
      const e = mesh.matrixWorld.elements;
      const det = e[0] * (e[5] * e[10] - e[6] * e[9]) - e[1] * (e[4] * e[10] - e[6] * e[8]) + e[2] * (e[4] * e[9] - e[5] * e[8]);
      const flip = det < 0;
      const pos = mesh.geometry.attributes.position;
      const nrm = mesh.geometry.attributes.normal;
      const uv = mesh.geometry.attributes.uv;
      const col = mesh.geometry.attributes.color;
      const idx = mesh.geometry.index;
      const base = vcount;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        positions.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
        let nx = 0;
        let ny = 1;
        let nz = 0;
        if (nrm) {
          nx = nrm.getX(i);
          ny = nrm.getY(i);
          nz = nrm.getZ(i);
        }
        let tx = e[0] * nx + e[4] * ny + e[8] * nz;
        let ty = e[1] * nx + e[5] * ny + e[9] * nz;
        let tz = e[2] * nx + e[6] * ny + e[10] * nz;
        const len = Math.hypot(tx, ty, tz) || 1;
        normals.push(tx / len, ty / len, tz / len);
        if (needsUv) uvs.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
        if (needsColor) {
          if (col) { const mc = mesh.material.color; colors.push(col.getX(i) * (mc ? mc.r : 1), col.getY(i) * (mc ? mc.g : 1), col.getZ(i) * (mc ? mc.b : 1)); }
          else if (mesh.material.color) colors.push(mesh.material.color.r, mesh.material.color.g, mesh.material.color.b);
          else colors.push(1, 1, 1);
        }
      }
      if (idx) {
        for (let i = 0; i < idx.count; i += 3) {
          const a = idx.getX(i) + base;
          const b = idx.getX(i + 1) + base;
          const c = idx.getX(i + 2) + base;
          if (flip) indices.push(a, c, b);
          else indices.push(a, b, c);
        }
      } else {
        for (let i = 0; i < pos.count; i += 3) {
          if (flip) indices.push(base + i, base + i + 2, base + i + 1);
          else indices.push(base + i, base + i + 1, base + i + 2);
        }
      }
      vcount += pos.count;
      if (mesh.castShadow) cast = true;
      if (mesh.receiveShadow) receive = true;
    }
    if (!positions.length) return null;
    const geo = new first.geometry.constructor();
    geo.setAttribute("position", new Attr(new Float32Array(positions), 3));
    geo.setAttribute("normal", new Attr(new Float32Array(normals), 3));
    if (needsUv) geo.setAttribute("uv", new Attr(new Float32Array(uvs), 2));
    if (needsColor) geo.setAttribute("color", new Attr(new Float32Array(colors), 3));
    geo.setIndex(indices);
    geo.computeBoundingSphere();
    const sphere = geo.boundingSphere;
    let mat = first.material;
    if (needsColor) {
      mat = mat.clone();
      mat.vertexColors = true;
      if (mat.color && mat.color.set) mat.color.set(0xffffff);
    }
    const mesh = new first.constructor(geo, mat);
    mesh.name = "pack-static";
    mesh.castShadow = false;
    mesh.receiveShadow = receive;
    mesh.frustumCulled = true;
    mesh.userData.packKeep = 1;
    if (list.some((m) => isGroundSlab(m) || /^isle-terrain-/.test(m.name || ""))) mesh.userData.isGroundChunk = 1;
    if (sphere) mesh.userData.packCenter = { x: sphere.center.x, z: sphere.center.z };
    if (attachChunkLod(mesh, geo)) {
      pack.lodChunks = (pack.lodChunks || 0) + 1;
      pack.lodFullTris = (pack.lodFullTris || 0) + mesh.userData.packHighTris;
      pack.lodMidTris = (pack.lodMidTris || 0) + mesh.userData.lodMidTris;
      pack.lodFarTris = (pack.lodFarTris || 0) + mesh.userData.lodFarTris;
    }
    pack.chunks = pack.chunks || [];
    pack.chunks.push(mesh);
    return mesh;
  }

  function eligibleCount(CA) {
    let n = 0;
    if (!CA || !CA.scene) return 0;
    CA.scene.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry || !o.material) return;
      if (!o.visible) return;
      if (o.name === "pack-static" || (o.userData && (o.userData.v83packed || o.userData.keepUnpacked || o.userData.packKeep))) return;
      if (Array.isArray(o.material)) return;
      const mat = o.material;
      if (mat.isShaderMaterial || mat.isSpriteMaterial || mat.transparent) return;
      n++;
    });
    return n;
  }
  function repack(isFinal) {
    if (!pack.done) return;
    const n = eligibleCount(window.CaptainAdventure);
    if (n !== pack.eligibleCount) {
      pack.done = false;
      pack();
    }
    if (isFinal && window.__packDraws) window.__packDraws.settled = true;
  }
  wait();
})();
