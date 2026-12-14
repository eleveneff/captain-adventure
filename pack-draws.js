/* Merge repeated static meshes so the outdoor view stays within the draw budget. */
(function () {
  const wait = () => {
    const CA = window.CaptainAdventure;
    const liberty = window.CaptainLiberty;
    if (!CA || !CA.scene || !liberty || !liberty.ready || !liberty.ready.then) {
      setTimeout(wait, 200);
      return;
    }
    liberty.ready.then(() => setTimeout(pack, 800)).catch(() => setTimeout(pack, 800));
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
      if (moving.has(p)) return false;
      const name = p.name || "";
      if (name === "v50-cloud" || name === "v50-smoke" || name === "pack-static") return false;
      if (p.userData && (p.userData.v50cloud || p.userData.v50puff || p.userData.packKeep)) return false;
      p = p.parent;
    }
    return !heroMesh(o);
  }

  function keyOf(mesh) {
    const mat = mesh.material;
    const map = mat.map && mat.map.uuid || "";
    const kind = mat.type === "MeshPhongMaterial" ? "phong" : "lambert";
    if (!map && !mat.transparent) {
      const e = mesh.matrixWorld.elements;
      const cx = Math.round(e[12] / 260);
      const cz = Math.round(e[14] / 260);
      return "solid|" + kind + "|" + cx + "|" + cz;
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
      const n = ((o.name || "") + " " + ((o.parent && o.parent.name) || "")).toLowerCase();
      if (/terrain|water|monument|massif|captain|arch|road|salt|pack|hall|interior|rushmore/.test(n)) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const tris = o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3;
      const e = o.matrixWorld.elements;
      if (Math.hypot(e[12] - cx, e[14] - cz) > 110) return;
      const rad = (o.geometry.boundingSphere ? o.geometry.boundingSphere.radius : 1) * Math.max(o.scale.x || 1, o.scale.y || 1, o.scale.z || 1);
      if (rad > 40) return;
      list.push({ o: o, tris: tris, rad: rad });
    });
    list.sort((a, b) => b.rad - a.rad);
    let used = 0;
    list.forEach((item) => {
      if (item.rad >= 30 || used + item.tris <= cap) used += item.tris;
      else item.o.visible = false;
    });
  }
  function trimHome(scene) {
    scene.updateMatrixWorld(true);
    trimAround(scene, 0, 0, 40000);
    const terrain = scene.getObjectByName("v51-terrain");
    if (terrain && terrain.geometry) {
      if (!terrain.geometry.boundingSphere) terrain.geometry.computeBoundingSphere();
      const c = terrain.geometry.boundingSphere.center;
      trimAround(scene, c.x, c.z, 40000);
    }
  }
  function packNow(CA) {
    const scene = CA.scene;
    scene.updateMatrixWorld(true);
    void coarsenMesh;
    trimHome(scene);
    const moving = new Set();
    const veh = CA.VEH || {};
    Object.keys(veh).forEach((id) => {
      if (veh[id] && veh[id].obj) moving.add(veh[id].obj);
    });
    if (CA.captain) moving.add(CA.captain);
    const groups = new Map();
    scene.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || !o.visible || !o.geometry || !o.material) return;
      const srcN = o.geometry.index ? o.geometry.index.count / 3 : (o.geometry.attributes.position ? o.geometry.attributes.position.count / 3 : 0);
      if (srcN > 1600) {
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        const sc = Math.max(o.scale.x || 1, o.scale.y || 1, o.scale.z || 1);
        const rad = (o.geometry.boundingSphere ? o.geometry.boundingSphere.radius : 1) * sc;
        const nm = (o.name || "") + " " + ((o.parent && o.parent.name) || "");
        if (rad < 8 && !/terrain|water|monument|massif|captain|arch|road|salt/.test(nm)) {
          o.visible = false;
          return;
        }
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
      const built = build(list);
      if (!built) return;
      scene.add(built);
      list.forEach((mesh) => {
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        Object.defineProperty(mesh, "visible", { configurable: true, get() { return false; }, set() {} });
      });
      merged += list.length;
    });
    scene.traverse((o) => {
      if (!o.isMesh || !o.userData || !o.userData.fxPart) return;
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
      if (radius < 6) {
        o.castShadow = false;
        shaved++;
      }
    });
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
          mesh.visible = dx * dx + dz * dz < limit * limit;
        }
        const bits = pack.farBits || [];
        const bitLimit = cam && cam.position.y > 55 ? 150 : 110;
        for (let i = 0; i < bits.length; i++) {
          const mesh = bits[i];
          if (mesh.userData && mesh.userData.fxPart) continue;
          if (mesh.name === "v8-dust" || mesh.name === "v8-exhaust") continue;
          const e = mesh.matrixWorld.elements;
          const dx = cam.position.x - e[12];
          const dy = cam.position.y - e[13];
          const dz = cam.position.z - e[14];
          mesh.visible = dx * dx + dy * dy + dz * dz < bitLimit * bitLimit;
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
    const bits = [];
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (!o.isMesh || !o.geometry || o.name === "pack-static" || (o.userData && o.userData.fxPart)) return;
      if (o.name === "v8-dust" || o.name === "v8-exhaust") return;
      const locked = Object.getOwnPropertyDescriptor(o, "visible");
      if (locked && locked.get) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const e = o.matrixWorld.elements;
      const sc = Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10]));
      const radius = (o.geometry.boundingSphere ? o.geometry.boundingSphere.radius : 1) * sc;
      if (radius < 4.5) bits.push(o);
    });
    const farProps = [];
    scene.traverse((o) => {
      if (!o.isMesh || o.name === "pack-static" || (o.userData && o.userData.packKeep)) return;
      const n = o.name || "";
      if (/water|ocean|terrain|sky|captain|monument|massif|v51-root/.test(n)) return;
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
    pack.meshCount = 0;
    scene.traverse((o) => { if (o.isMesh) pack.meshCount++; });
    window.__packDraws = { merged: merged, groups: groups.size, biggest: biggest, shaved: shaved };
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
          if (col) colors.push(col.getX(i), col.getY(i), col.getZ(i));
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
    if (sphere) mesh.userData.packCenter = { x: sphere.center.x, z: sphere.center.z };
    pack.chunks = pack.chunks || [];
    pack.chunks.push(mesh);
    return mesh;
  }

  function meshCount() {
    const CA = window.CaptainAdventure;
    let n = 0;
    if (!CA || !CA.scene) return 0;
    CA.scene.traverse((o) => { if (o.isMesh) n++; });
    return n;
  }
  function repack() {
    const n = meshCount();
    if (pack.done && n === pack.meshCount) return;
    pack.done = false;
    pack();
  }
  wait();
  setTimeout(repack, 2500);
  setTimeout(repack, 5000);
})();
