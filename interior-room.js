/* Shared interior bounds, camera, and spot markers for every monument hall.
   Phase 2: CACore lifecycle hooks (with standalone fallbacks) and reduced-motion-safe marker pulsing. */
(function (root) {
  function getCACore(opts) {
    if (opts && opts.CACore && typeof opts.CACore === "object") return opts.CACore;
    if (root && root.CACore && typeof root.CACore === "object") return root.CACore;
    return null;
  }

  function isReducedMotion(opts) {
    const core = getCACore(opts);
    const doc = (opts && opts.document) || (root && root.document) || (typeof document !== "undefined" ? document : null);
    if (core && typeof core.reducedMotion === "function") {
      return core.reducedMotion({ window: root, document: doc, reduceMotion: opts && opts.reduceMotion });
    }
    if (opts && opts.reduceMotion === true) return true;
    if (root && root.CAReduceMotion === true) return true;
    if (doc && doc.body && doc.body.classList && typeof doc.body.classList.contains === "function" && doc.body.classList.contains("ca-reduce-motion")) return true;
    try {
      if (root && typeof root.matchMedia === "function") {
        const mq = root.matchMedia("(prefers-reduced-motion: reduce)");
        if (mq && mq.matches === true) return true;
      }
    } catch (err) {
      if (typeof console !== "undefined" && console.warn) console.warn("interior-room:matchMedia", err);
    }
    return false;
  }

  function isMotionPaused(opts) {
    const core = getCACore(opts);
    const doc = (opts && opts.document) || (root && root.document) || (typeof document !== "undefined" ? document : null);
    if (core && typeof core.motionPaused === "function") {
      return core.motionPaused({ window: root, document: doc, reduceMotion: opts && opts.reduceMotion });
    }
    if (doc && doc.hidden === true) return true;
    if (root && root.__videoPause) return true;
    return isReducedMotion(opts);
  }
  function boxOf(spec) {
    return {
      name: spec.name,
      minX: spec.minX, maxX: spec.maxX,
      minZ: spec.minZ, maxZ: spec.maxZ,
      floor: spec.floor || 0,
      ceil: spec.ceil || 12,
      margin: spec.margin == null ? 1.1 : spec.margin,
      onCam: spec.onCam || null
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

  let watched = null;
  let lastGroup = null;
  let hooked = false;

  function hookRender() {
    if (hooked) return;
    const CA = root.CaptainAdventure;
    if (!CA || !CA.renderer) return;
    hooked = true;
    const prev = CA.renderer.render.bind(CA.renderer);
    CA.renderer.render = function (scene, camera) {
      if (watched && scene === CA.scene) hold(watched);
      return prev(scene, camera);
    };
  }

  function hold(spec) {
    ensureHoldTimer();
    const CA = root.CaptainAdventure;
    if (!CA || !CA.captain || !spec) return null;
    hookRender();
    watched = spec;
    const box = boxOf(spec);
    root.InteriorRoom.last = box;
    clampPos(CA.captain.position, box);
    const cam = CA.camera;
    if (cam) {
      if (typeof box.onCam === "function") {
        box.onCam(cam, CA.captain, box);
      } else {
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
          const keep = Math.min(dist, 4.2);
          cam.position.set(
            Math.min(x1, Math.max(x0, CA.captain.position.x + (dx / dist) * keep)),
            Math.min(y1, Math.max(y0, CA.captain.position.y + 1.85)),
            Math.min(z1, Math.max(z0, CA.captain.position.z + (dz / dist) * keep))
          );
          if (cam.lookAt) cam.lookAt(CA.captain.position.x, CA.captain.position.y + 1.35, CA.captain.position.z - 4.0);
        }
      }
    }
    return box;
  }

  function keepHeroMaterial(mat) {
    if (!mat) return mat;
    if (!mat.userData) mat.userData = {};
    if (mat.vertexColors === true) mat.userData.keepVertexColors = 1;
    if (mat.userData.roomOrigOpaque == null) mat.userData.roomOrigOpaque = mat.transparent === false;
    if (mat.userData.roomOrigDepthWrite == null) mat.userData.roomOrigDepthWrite = mat.depthWrite;
    return mat;
  }

  function restoreMeshes(group) {
    if (!group || !group.traverse) return;
    group.traverse((o) => {
      if (!o.isMesh) return;
      if (o.userData && o.userData.roomHid) {
        o.visible = true;
        o.userData.roomHid = 0;
      }
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => {
        if (!m || !m.userData) return;
        if (m.userData.keepVertexColors === 1 && m.vertexColors !== true) {
          const hasColorAttr = !!(o.geometry && typeof o.geometry.getAttribute === "function" && o.geometry.getAttribute("color"));
          if (hasColorAttr) {
            console.error("interior-room: vertexColors unexpectedly cleared on hero material", o.name || m.name || "(unnamed)");
            m.vertexColors = true;
            m.needsUpdate = true;
          }
        }
        if (m.userData.roomOrigOpaque === true && o.name !== "room-marker") {
          const flipped = m.transparent !== false;
          m.transparent = false;
          m.opacity = 1;
          m.depthWrite = m.userData.roomOrigDepthWrite != null ? m.userData.roomOrigDepthWrite : true;
          if (flipped) m.needsUpdate = true;
        }
      });
    });
  }

  function rest(group, opts) {
    watched = null;
    if (!(opts && opts.keepTimer)) stopHoldTimer();
    if (opts && opts.skipRestore) return;
    const target = group || lastGroup;
    if (target) restoreMeshes(target);
    lastGroup = null;
  }

  let holdTimer = null;
  let holdReg = null;
  function ensureHoldReg() {
    if (holdReg) return holdReg;
    const core = getCACore();
    if (core && typeof core.createRegistry === "function") {
      const doc = (root && root.document) || (typeof document !== "undefined" ? document : null);
      holdReg = core.createRegistry({ window: root, document: doc });
    }
    return holdReg;
  }
  function ensureHoldTimer() {
    if (holdTimer != null) return;
    const reg = ensureHoldReg();
    const tick = function () {
      if (typeof document !== "undefined" && document.hidden) return;
      if (watched) hold(watched);
    };
    if (reg && typeof reg.setInterval === "function") {
      holdTimer = reg.setInterval(tick, 50);
    } else {
      holdTimer = setInterval(tick, 50);
    }
  }
  function stopHoldTimer() {
    if (holdTimer == null) return;
    const id = holdTimer;
    holdTimer = null;
    if (holdReg && typeof holdReg.clearInterval === "function") {
      holdReg.clearInterval(id);
    } else {
      clearInterval(id);
    }
  }

  function ground(x, z, spec) {
    const box = boxOf(spec);
    if (!contains(box, x, z)) return null;
    return box.floor;
  }

  function marker(K, parent, x, y, z, color, opts) {
    const isExit = (opts && opts.kind === "out") || color === 0x7dff9b;
    const radius = isExit ? 0.94 : 0.85;
    const baseOpacity = isExit ? 0.72 : 0.55;
    const mesh = new K.Mesh(new K.Circle(radius, 20), new K.Basic({
      color: color || 0xffd23f,
      transparent: true,
      opacity: baseOpacity,
      depthWrite: false
    }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y + 0.04, z);
    mesh.name = isExit ? "room-marker-exit" : "room-marker";
    mesh.userData.packKeep = 1;
    if (isExit) mesh.userData.isExitMarker = 1;
    parent.add(mesh);
    return mesh;
  }

  function armFade(mat) {
    if (!mat || mat.userData.roomFade) return;
    mat.userData.roomFade = 1;
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = function (shader) {
      if (typeof prev === "function") prev(shader);
      shader.uniforms.uRoomCam = { value: new (root.CaptainAdventure.gfxKit.Vector3)() };
      mat.userData.roomCam = shader.uniforms.uRoomCam;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vRoomWorld;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvec4 roomLocal = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nroomLocal = instanceMatrix * roomLocal;\n#endif\nvRoomWorld = (modelMatrix * roomLocal).xyz;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vRoomWorld;\nuniform vec3 uRoomCam;")
        .replace("#include <dithering_fragment>", "float roomDist = distance(vRoomWorld, uRoomCam);\nif (roomDist < 1.15) discard;\n#include <dithering_fragment>");
    };
    mat.needsUpdate = true;
  }

  function soften(cam, group) {
    if (!cam || !group) return;
    lastGroup = group;
    if (cam.near > 0.2) {
      cam.near = 0.12;
      if (cam.updateProjectionMatrix) cam.updateProjectionMatrix();
    }
    group.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => {
        keepHeroMaterial(m);
        armFade(m);
        if (m && m.userData.roomCam) m.userData.roomCam.value.copy(cam.position);
      });
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const bs = o.geometry.boundingSphere;
      if (!bs || bs.radius > 2.4) {
        if (o.userData.roomHid) { o.visible = true; o.userData.roomHid = 0; }
        return;
      }
      const center = bs.center.clone();
      o.updateWorldMatrix(true, false);
      center.applyMatrix4(o.matrixWorld);
      if (center.distanceTo(cam.position) < 1.5) {
        o.visible = false;
        o.userData.roomHid = 1;
      } else if (o.userData.roomHid) {
        o.visible = true;
        o.userData.roomHid = 0;
      }
    });
  }

  function noteBag(roomKey) {
    const CA = root.CaptainAdventure;
    const s = CA && CA.state ? CA.state() : {};
    if (!s.v51 || typeof s.v51 !== "object") s.v51 = {};
    if (!s.v51.notes || typeof s.v51.notes !== "object") s.v51.notes = {};
    if (!s.v51.notes[roomKey] || typeof s.v51.notes[roomKey] !== "object") s.v51.notes[roomKey] = { clues: {}, stamp: 0 };
    if (!s.v51.notes[roomKey].clues || typeof s.v51.notes[roomKey].clues !== "object") s.v51.notes[roomKey].clues = {};
    return s.v51.notes[roomKey];
  }

  function recordClue(roomKey, clueId) {
    const b = noteBag(roomKey);
    b.clues[clueId] = 1;
    b.stamp = 1;
    const CA = root.CaptainAdventure;
    if (CA && CA.save) CA.save();
    return Object.keys(b.clues).length;
  }

  function clueCount(roomKey) {
    const b = noteBag(roomKey);
    return Object.keys(b.clues).length;
  }

  function hasClue(roomKey, clueId) {
    const b = noteBag(roomKey);
    return Boolean(b.clues && b.clues[clueId]);
  }

  function pulseMarker(mesh, now, found, opts) {
    if (!mesh || !mesh.material) return;
    if (found) {
      mesh.material.color.setHex(0x6fe38f);
      mesh.material.opacity = 0.32;
      mesh.scale.setScalar(0.92);
    } else if (isMotionPaused(opts)) {
      mesh.material.color.setHex(0xffd23f);
      mesh.material.opacity = 0.62;
      mesh.scale.setScalar(1.0);
    } else {
      const t = 0.5 + 0.5 * Math.sin(now * 0.0045);
      mesh.material.color.setHex(0xffd23f);
      mesh.material.opacity = 0.45 + 0.35 * t;
      mesh.scale.setScalar(0.96 + 0.14 * t);
    }
  }

  function dispose() {
    stopHoldTimer();
    watched = null;
    if (holdReg && typeof holdReg.dispose === "function") {
      holdReg.dispose();
    }
    holdReg = null;
    lastGroup = null;
  }

  root.InteriorRoom = {
    hold: hold,
    rest: rest,
    ground: ground,
    marker: marker,
    contains: contains,
    clampPos: clampPos,
    soften: soften,
    keepHeroMaterial: keepHeroMaterial,
    restoreMeshes: restoreMeshes,
    recordClue: recordClue,
    clueCount: clueCount,
    hasClue: hasClue,
    pulseMarker: pulseMarker,
    stopHoldTimer: stopHoldTimer,
    isReducedMotion: isReducedMotion,
    isMotionPaused: isMotionPaused,
    usesCACore: function () { return !!getCACore(); },
    dispose: dispose
  };
})(typeof window !== "undefined" ? window : globalThis);
