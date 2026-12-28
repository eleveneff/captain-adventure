/* Captain's Harbor Lodge Interior v3 — 6-room coastal lodge interior with procedural CanvasTextures,
   rich nautical furnishings, defensive roomCam.value Vector3 guard, and lower-left Captain framing.
   Phase 2: CACore lifecycle migration (with standalone fallbacks), warmth lift, and idempotent dispose. */
(function (root) {
  "use strict";

  function getCACore(opts) {
    if (opts && opts.CACore && typeof opts.CACore === "object") return opts.CACore;
    if (root && root.CACore && typeof root.CACore === "object") return root.CACore;
    return null;
  }

  const MAX_DT = 0.05;

  function clampDt(dt, maxDt, opts) {
    const limit = typeof maxDt === "number" && Number.isFinite(maxDt) && maxDt >= 0 ? maxDt : MAX_DT;
    const core = getCACore(opts);
    if (core && typeof core.clampDt === "function") return core.clampDt(dt, limit);
    if (typeof dt !== "number" || !Number.isFinite(dt) || dt <= 0) return 0;
    return dt > limit ? limit : dt;
  }

  function isReducedMotion(opts) {
    const core = getCACore(opts);
    const doc = (opts && opts.document) || (root && root.document) || (typeof document !== "undefined" ? document : null);
    if (core && typeof core.reducedMotion === "function") {
      return core.reducedMotion({ window: root, document: doc });
    }
    if (root && root.CAReduceMotion === true) return true;
    if (doc && doc.body && doc.body.classList && typeof doc.body.classList.contains === "function" && doc.body.classList.contains("ca-reduce-motion")) return true;
    try {
      if (root && typeof root.matchMedia === "function") {
        const mq = root.matchMedia("(prefers-reduced-motion: reduce)");
        if (mq && mq.matches === true) return true;
      }
    } catch (err) {
      if (typeof console !== "undefined" && console.warn) console.warn("harbor-lodge-interior:matchMedia", err);
    }
    return false;
  }

  function isMotionPaused(opts) {
    const core = getCACore(opts);
    const doc = (opts && opts.document) || (root && root.document) || (typeof document !== "undefined" ? document : null);
    if (core && typeof core.motionPaused === "function") {
      return core.motionPaused({ window: root, document: doc });
    }
    if (doc && doc.hidden === true) return true;
    if (root && root.__videoPause) return true;
    return isReducedMotion(opts);
  }

  function isMuted(opts) {
    const core = getCACore(opts);
    if (core && typeof core.isMuted === "function") return core.isMuted({ window: root });
    try {
      if (root && root.CASfx && typeof root.CASfx.muted === "function" && root.CASfx.muted()) return true;
    } catch (err) {
      if (typeof console !== "undefined" && console.warn) console.warn("harbor-lodge-interior:isMuted", err);
    }
    return false;
  }

  const ROOMS = [
    { id: "greatroom", icon: "⚓", label: "1. Great Room",           short: "1. Great",    req: "greatroom", accent: "#1e7f9e" },
    { id: "quarters",  icon: "🧭", label: "2. Captain's Quarters",   short: "2. Quarters", req: "quarters",  accent: "#d95d39" },
    { id: "guestbunk", icon: "🛏", label: "3. Guest & Bunk Rooms",   short: "3. Bunk",     req: "guestbunk", accent: "#29b6f6" },
    { id: "gameroom",  icon: "🎮", label: "4. Harbor Game Room",     short: "4. Games",    req: "gameroom",  accent: "#7b1fa2" },
    { id: "crowsnest", icon: "🔭", label: "5. Crow's-Nest Playroom", short: "5. Nest",     req: "crowsnest", accent: "#e53935" },
    { id: "pool",      icon: "🏊", label: "6. Pool & Sun Lounge",    short: "6. Pool",     req: "pool",      accent: "#00acc1" }
  ];

  const ORIGIN = { x: 4200, y: 0, z: 4200 };
  const HALF_W = 8.8;
  const HALF_D = 7.2;
  const CEIL_H = 5.9;

  // Captain sits cleanly in the lower-left third, looking inward toward hero furniture.
  const CAP_SPAWN = { x: -2.10, y: 0, z: 1.45, yaw: Math.PI - 0.52 };
  const CAM_POS   = { x: 0.0, y: 3.55, z: 6.45 };
  const CAM_LOOK  = { x: 0.15, y: 1.45, z: -2.2 };
  const CAM_FOV   = 58;

  function disposeMaterialFallback(mat, seenTex) {
    if (!mat) return;
    ["map", "alphaMap", "emissiveMap", "bumpMap", "normalMap", "roughnessMap", "metalnessMap"].forEach((slot) => {
      const tex = mat[slot];
      if (tex && !seenTex.has(tex) && typeof tex.dispose === "function") {
        seenTex.add(tex);
        tex.dispose();
      }
    });
    if (typeof mat.dispose === "function") mat.dispose();
  }

  function disposeObjectGpuFallback(obj) {
    if (!obj || typeof obj.traverse !== "function") return;
    const seenGeo = new Set();
    const seenMats = new Set();
    const seenTex = new Set();
    obj.traverse((o) => {
      if (o && o.geometry && !seenGeo.has(o.geometry) && typeof o.geometry.dispose === "function") {
        seenGeo.add(o.geometry);
        o.geometry.dispose();
      }
      if (!o || !o.material) return;
      if (Array.isArray(o.material)) {
        o.material.forEach((m) => {
          if (m && !seenMats.has(m)) {
            seenMats.add(m);
            disposeMaterialFallback(m, seenTex);
          }
        });
      } else if (!seenMats.has(o.material)) {
        seenMats.add(o.material);
        disposeMaterialFallback(o.material, seenTex);
      }
    });
  }

  // Fix #1 guard: ensure any material entering InteriorRoom.soften has a real Vector3 for roomCam.value
  function sanitizeRoomFade(group, K) {
    if (!group || !K || !K.Vector3) return;
    group.traverse((o) => {
      if (!o || !o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => {
        if (!m || !m.userData) return;
        const rc = m.userData.roomCam;
        if (rc && (!rc.value || typeof rc.value.copy !== "function")) {
          const vx = rc.value && Number.isFinite(rc.value.x) ? rc.value.x : 0;
          const vy = rc.value && Number.isFinite(rc.value.y) ? rc.value.y : 0;
          const vz = rc.value && Number.isFinite(rc.value.z) ? rc.value.z : 0;
          rc.value = new K.Vector3(vx, vy, vz);
        }
      });
    });
  }

  function createBatch(K) {
    const pos = [], norm = [], col = [], idx = [];
    let vOff = 0;
    const tmpCol = new K.Color();

    function rotXYZ(x, y, z, rx, ry, rz) {
      if (rx) {
        const c = Math.cos(rx), s = Math.sin(rx), y1 = y * c - z * s, z1 = y * s + z * c;
        y = y1; z = z1;
      }
      if (ry) {
        const c = Math.cos(ry), s = Math.sin(ry), x1 = x * c + z * s, z1 = -x * s + z * c;
        x = x1; z = z1;
      }
      if (rz) {
        const c = Math.cos(rz), s = Math.sin(rz), x1 = x * c - y * s, y1 = x * s + y * c;
        x = x1; y = y1;
      }
      return [x, y, z];
    }

    function addGeo(geo, hex, x, y, z, rx, ry, rz, sx, sy, sz) {
      tmpCol.set(hex);
      const pAttr = geo.attributes.position;
      const nAttr = geo.attributes.normal;
      const count = pAttr.count;
      const sxv = sx == null ? 1 : sx, syv = sy == null ? 1 : sy, szv = sz == null ? 1 : sz;
      const tx = x || 0, ty = y || 0, tz = z || 0;
      for (let i = 0; i < count; i++) {
        const vx = pAttr.getX(i) * sxv, vy = pAttr.getY(i) * syv, vz = pAttr.getZ(i) * szv;
        const r = rotXYZ(vx, vy, vz, rx, ry, rz);
        pos.push(r[0] + tx, r[1] + ty, r[2] + tz);
        const rn = rotXYZ(nAttr.getX(i), nAttr.getY(i), nAttr.getZ(i), rx, ry, rz);
        const nl = Math.hypot(rn[0], rn[1], rn[2]) || 1;
        norm.push(rn[0] / nl, rn[1] / nl, rn[2] / nl);
        col.push(tmpCol.r, tmpCol.g, tmpCol.b);
      }
      if (geo.index) {
        for (let i = 0; i < geo.index.count; i++) idx.push(vOff + geo.index.getX(i));
      } else {
        for (let i = 0; i < count; i++) idx.push(vOff + i);
      }
      vOff += count;
    }

    const baseBox = new K.Box(1, 1, 1);
    const baseCyl = new K.Cyl(1, 1, 1, 14);
    const baseCone = new K.Cone(1, 1, 14);
    const baseSph = new K.Sphere(1, 12, 9);
    const baseTor = new K.Torus(1, 0.22, 10, 20);

    return {
      box(hex, x, y, z, sx, sy, sz, rx, ry, rz) { addGeo(baseBox, hex, x, y, z, rx, ry, rz, sx, sy, sz); return this; },
      cyl(hex, x, y, z, r, h, rx, ry, rz) { addGeo(baseCyl, hex, x, y, z, rx, ry, rz, r, h, r); return this; },
      cone(hex, x, y, z, r, h, rx, ry, rz) { addGeo(baseCone, hex, x, y, z, rx, ry, rz, r, h, r); return this; },
      sph(hex, x, y, z, sx, sy, sz) { addGeo(baseSph, hex, x, y, z, 0, 0, 0, sx, sy == null ? sx : sy, sz == null ? sx : sz); return this; },
      torus(hex, x, y, z, r, rx, ry, rz) { addGeo(baseTor, hex, x, y, z, rx, ry, rz, r, r, r); return this; },
      build() {
        const g = new K.Geo();
        g.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
        g.setAttribute("normal", new K.Attr(new Float32Array(norm), 3));
        g.setAttribute("color", new K.Attr(new Float32Array(col), 3));
        g.setIndex(idx);
        g.computeBoundingSphere();
        // Always allocate a fresh material per build so InteriorRoom.armFade never shares state
        const mat = new K.Standard({ vertexColors: true, roughness: 0.68, metalness: 0.06 });
        const m = new K.Mesh(g, mat);
        m.receiveShadow = true;
        return m;
      }
    };
  }

  function makeCanvasTex(K, w, h, drawFn, repeatX, repeatY) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d");
    drawFn(g, w, h);
    const t = new K.CanvasTex(c);
    t.colorSpace = "srgb";
    if (repeatX || repeatY) {
      t.wrapS = t.wrapT = 1000; // THREE.RepeatWrapping
      t.repeat.set(repeatX || 1, repeatY || 1);
    }
    return t;
  }

  function makePlaqueTex(K, title, sub, accent) {
    return makeCanvasTex(K, 512, 160, (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, "#fffdf4");
      grad.addColorStop(1, "#f7eccc");
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = accent || "#1e7f9e";
      g.lineWidth = 10;
      g.strokeRect(8, 8, w - 16, h - 16);
      g.strokeStyle = "#d4a24c";
      g.lineWidth = 3;
      g.strokeRect(18, 18, w - 36, h - 36);
      g.fillStyle = "#163847";
      g.font = "bold 38px system-ui, -apple-system, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(title, w / 2, 58);
      g.fillStyle = "#c95130";
      g.font = "bold 22px system-ui, -apple-system, sans-serif";
      g.fillText(sub, w / 2, 110);
    });
  }

  function makeFloorTex(K, isPool) {
    return makeCanvasTex(K, 256, 256, (g, w, h) => {
      if (isPool) {
        g.fillStyle = "#e6dcc8";
        g.fillRect(0, 0, w, h);
        const s = 64;
        for (let y = 0; y < h; y += s) {
          for (let x = 0; x < w; x += s) {
            const alt = ((x / s) + (y / s)) % 2 === 0;
            g.fillStyle = alt ? "#efe6d2" : "#dfd0b4";
            g.fillRect(x + 2, y + 2, s - 4, s - 4);
            g.fillStyle = "rgba(255,255,255,0.22)";
            g.fillRect(x + 4, y + 4, s - 12, 6);
          }
        }
      } else {
        g.fillStyle = "#ba8349";
        g.fillRect(0, 0, w, h);
        const rows = 8, rh = h / rows;
        for (let r = 0; r < rows; r++) {
          const y = r * rh;
          const shade = (r % 3 === 0) ? 8 : (r % 3 === 1 ? -6 : 2);
          g.fillStyle = `rgb(${194 + shade},${138 + shade},${78 + shade})`;
          g.fillRect(0, y, w, rh - 2);
          g.fillStyle = "rgba(92,55,22,0.16)";
          for (let k = 0; k < 4; k++) {
            g.fillRect(0, y + 5 + k * 7, w, 1.5);
          }
          g.fillStyle = "#6e441e";
          g.fillRect(0, y + rh - 2, w, 2);
          const seam = ((r * 97) % w);
          g.fillRect(seam, y, 2, rh);
          g.fillStyle = "rgba(50,30,10,0.45)";
          g.beginPath();
          g.arc(seam + 6, y + rh * 0.3, 1.8, 0, Math.PI * 2);
          g.arc(seam + 6, y + rh * 0.72, 1.8, 0, Math.PI * 2);
          g.fill();
        }
      }
    }, 4, 4);
  }

  function makeWallTex(K, isCrows) {
    return makeCanvasTex(K, 256, 256, (g, w, h) => {
      // Upper warm butter-yellow painted clapboard
      g.fillStyle = isCrows ? "#ffe79e" : "#fae08c";
      g.fillRect(0, 0, w, h);
      for (let y = 0; y < h * 0.7; y += 18) {
        g.fillStyle = "rgba(255,255,255,0.22)";
        g.fillRect(0, y, w, 3);
        g.fillStyle = "rgba(180,130,30,0.14)";
        g.fillRect(0, y + 15, w, 3);
      }
      // White coastal beadboard wainscot
      g.fillStyle = isCrows ? "#b07d4b" : "#f7f5ee";
      g.fillRect(0, h * 0.68, w, h * 0.32);
      g.fillStyle = isCrows ? "rgba(65,38,14,0.22)" : "rgba(120,145,155,0.20)";
      for (let x = 0; x < w; x += 16) {
        g.fillRect(x, h * 0.68, 2, h * 0.32);
      }
      // Chair rail molding
      g.fillStyle = isCrows ? "#7d5029" : "#ffffff";
      g.fillRect(0, h * 0.66, w, 8);
      g.fillStyle = "rgba(20,40,55,0.18)";
      g.fillRect(0, h * 0.695, w, 3);
    }, 3, 1);
  }

  function makeSeaWindowTex(K) {
    return makeCanvasTex(K, 256, 192, (g, w, h) => {
      const sky = g.createLinearGradient(0, 0, 0, h * 0.56);
      sky.addColorStop(0, "#1ea3e8");
      sky.addColorStop(1, "#bfefff");
      g.fillStyle = sky;
      g.fillRect(0, 0, w, h * 0.56);
      // Sun halo
      g.fillStyle = "rgba(255,248,200,0.85)";
      g.beginPath(); g.arc(w * 0.78, h * 0.24, 20, 0, Math.PI * 2); g.fill();
      // Clouds
      g.fillStyle = "rgba(255,255,255,0.9)";
      g.beginPath(); g.ellipse(68, 42, 34, 12, 0, 0, 7); g.ellipse(92, 38, 22, 10, 0, 0, 7); g.fill();
      // Lagoon water gradient
      const sea = g.createLinearGradient(0, h * 0.56, 0, h);
      sea.addColorStop(0, "#0b8db8");
      sea.addColorStop(0.55, "#1ed6d6");
      sea.addColorStop(1, "#74f2e8");
      g.fillStyle = sea;
      g.fillRect(0, h * 0.56, w, h * 0.44);
      // Sparkles
      g.fillStyle = "rgba(255,255,255,0.65)";
      for (let i = 0; i < 12; i++) {
        g.fillRect(20 + (i * 47) % (w - 40), h * 0.62 + (i * 19) % (h * 0.3), 18 + (i % 3) * 8, 2.5);
      }
      // Distant palm headland
      g.fillStyle = "#e6ca86";
      g.beginPath(); g.ellipse(38, h * 0.58, 44, 10, 0, Math.PI, 0); g.fill();
      g.strokeStyle = "#6e4722"; g.lineWidth = 4;
      g.beginPath(); g.moveTo(42, h * 0.55); g.quadraticCurveTo(50, h * 0.40, 58, h * 0.32); g.stroke();
      g.fillStyle = "#2f8f46";
      for (let a = -2; a <= 2; a++) {
        g.beginPath(); g.ellipse(58 + a * 7, h * 0.32 + Math.abs(a) * 2, 12, 4, a * 0.45, 0, 7); g.fill();
      }
      // Mullion cross
      g.fillStyle = "#ffffff";
      g.fillRect(w / 2 - 4, 0, 8, h);
      g.fillRect(0, h / 2 - 4, w, 8);
    });
  }

  function makeRugTex(K, bg, stripe, ring) {
    return makeCanvasTex(K, 256, 192, (g, w, h) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "#fff8e1";
      g.lineWidth = 10;
      g.strokeRect(12, 12, w - 24, h - 24);
      g.strokeStyle = stripe;
      g.lineWidth = 6;
      g.strokeRect(26, 26, w - 52, h - 52);
      // Center coastal compass diamond
      g.fillStyle = ring;
      g.beginPath();
      g.moveTo(w / 2, h / 2 - 38);
      g.lineTo(w / 2 + 46, h / 2);
      g.lineTo(w / 2, h / 2 + 38);
      g.lineTo(w / 2 - 46, h / 2);
      g.closePath();
      g.fill();
      g.fillStyle = "#fff8e1";
      g.beginPath();
      g.arc(w / 2, h / 2, 14, 0, Math.PI * 2);
      g.fill();
    });
  }

  function makeMapTex(K) {
    return makeCanvasTex(K, 256, 192, (g, w, h) => {
      g.fillStyle = "#f2e1b8";
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "#8d5a2b";
      g.lineWidth = 8;
      g.strokeRect(4, 4, w - 8, h - 8);
      // Sea wash
      g.fillStyle = "rgba(30,150,190,0.28)";
      g.fillRect(14, 14, w - 28, h - 28);
      // Harbor Isle (W) & Liberty Isle (NE)
      g.fillStyle = "#4caf50";
      g.beginPath(); g.arc(62, 134, 18, 0, 7); g.fill();
      g.beginPath(); g.arc(192, 56, 16, 0, 7); g.fill();
      // Dashed route
      g.strokeStyle = "#d95d39";
      g.lineWidth = 3;
      g.setLineDash([7, 6]);
      g.beginPath(); g.moveTo(76, 122); g.quadraticCurveTo(128, 86, 178, 66); g.stroke();
      g.setLineDash([]);
      g.fillStyle = "#163847";
      g.font = "bold 14px system-ui, sans-serif";
      g.fillText("Harbor Isle", 22, 164);
      g.fillText("Liberty Isle", 148, 34);
      // Compass rose
      g.strokeStyle = "#163847";
      g.lineWidth = 2;
      g.beginPath(); g.arc(212, 144, 18, 0, 7); g.stroke();
      g.beginPath(); g.moveTo(212, 122); g.lineTo(212, 166); g.moveTo(190, 144); g.lineTo(234, 144); g.stroke();
    });
  }

  function addBookshelf(b, x, z, ry) {
    const c = Math.cos(ry || 0), s = Math.sin(ry || 0);
    const pt = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    const [bx, bz] = pt(0, 0);
    b.box("#7d5029", bx, 1.32, bz, 2.2, 2.64, 0.56, 0, ry, 0);
    b.box("#ffffff", bx, 2.68, bz, 2.34, 0.12, 0.66, 0, ry, 0);
    [0.52, 1.18, 1.84, 2.48].forEach((yy) => {
      b.box("#a67442", bx, yy, bz, 2.02, 0.08, 0.6, 0, ry, 0);
    });
    const bookCols = ["#e53935", "#1e88e5", "#ffd54a", "#43a047", "#ff7043", "#8e24aa"];
    [0.80, 1.46, 2.12].forEach((yy, r) => {
      for (let i = -3; i <= 3; i++) {
        const [kx, kz] = pt(i * 0.24, 0.14);
        b.box(bookCols[(i + r + 10) % bookCols.length], kx, yy, kz, 0.18, 0.44, 0.28, 0, ry, 0);
      }
    });
  }

  function addFramedMap(K, g, mapTex, x, y, z, ry) {
    const frame = new K.Mesh(
      new K.Box(2.25, 1.65, 0.10),
      new K.Standard({ color: 0x7d5029, roughness: 0.6 })
    );
    frame.position.set(x, y, z);
    frame.rotation.y = ry || 0;
    g.add(frame);
    const art = new K.Mesh(
      new K.Plane(1.98, 1.40),
      new K.Basic({ map: mapTex, side: 0 })
    );
    const c = Math.cos(ry || 0), s = Math.sin(ry || 0);
    art.position.set(x + s * 0.06, y, z + c * 0.06);
    art.rotation.y = ry || 0;
    g.add(art);
  }

  function install() {
    const CA = root.CaptainAdventure;
    if (!CA || !CA.scene || !CA.gfxKit) return;
    if (root.HarborLodgeInterior && root.HarborLodgeInterior._installed) return;

    const K = CA.gfxKit;
    const master = new K.Group();
    master.name = "harbor-lodge-interior";
    master.position.set(ORIGIN.x, ORIGIN.y, ORIGIN.z);
    master.visible = false;
    CA.scene.add(master);

    // Warm coastal lighting (only visible when inside master; Phase 2 warmth lift, 0 extra draws)
    const roomLight = new K.PointLight(0xfff1c9, 2.95, 36, 1.12);
    roomLight.position.set(0, CEIL_H - 0.7, 0.4);
    master.add(roomLight);

    const warmFill = new K.PointLight(0xffd699, 1.35, 24, 1.25);
    warmFill.position.set(-4.5, 3.0, -2.5);
    master.add(warmFill);

    // Shared immutable textures (safe to share; fresh materials are created per room build)
    const floorTexWood = makeFloorTex(K, false);
    const floorTexPool = makeFloorTex(K, true);
    const wallTexStd   = makeWallTex(K, false);
    const wallTexCrows = makeWallTex(K, true);
    const seaWinTex    = makeSeaWindowTex(K);
    const mapTex       = makeMapTex(K);
    const rugGreat     = makeRugTex(K, "#1e7f9e", "#d95d39", "#ffca28");
    const rugQuarters  = makeRugTex(K, "#d95d39", "#1e7f9e", "#fff8e1");
    const rugGuest     = makeRugTex(K, "#29b6f6", "#ffca28", "#ff80ab");

    function buildShellTextured(g, b, roomId) {
      const isCrows = roomId === "crowsnest";
      const isPool  = roomId === "pool";

      // Textured floor plane
      const floor = new K.Mesh(
        new K.Plane(HALF_W * 2, HALF_D * 2),
        new K.Standard({ map: isPool ? floorTexPool : floorTexWood, roughness: isPool ? 0.52 : 0.72, metalness: 0.04 })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, 0, 0);
      floor.receiveShadow = true;
      g.add(floor);

      // Textured walls (back, left, right, front)
      const wTex = isCrows ? wallTexCrows : wallTexStd;
      const wallDefs = [
        [0, CEIL_H * 0.5, -HALF_D, HALF_W * 2, CEIL_H, 0],
        [0, CEIL_H * 0.5,  HALF_D, HALF_W * 2, CEIL_H, Math.PI],
        [-HALF_W, CEIL_H * 0.5, 0, HALF_D * 2, CEIL_H, Math.PI / 2],
        [ HALF_W, CEIL_H * 0.5, 0, HALF_D * 2, CEIL_H, -Math.PI / 2]
      ];
      wallDefs.forEach(([wx, wy, wz, ww, wh, ry]) => {
        const wm = new K.Mesh(
          new K.Plane(ww, wh),
          new K.Standard({ map: wTex, roughness: 0.78, metalness: 0.02 })
        );
        wm.position.set(wx, wy, wz);
        wm.rotation.y = ry;
        g.add(wm);
      });

      // Ceiling + structural coastal beams
      if (isPool) {
        b.box("#90e0ef", 0, CEIL_H + 0.14, 0, HALF_W * 2, 0.25, HALF_D * 2);
        for (let bx = -6.6; bx <= 6.6; bx += 2.2) {
          b.box("#ffffff", bx, CEIL_H - 0.12, 0, 0.24, 0.26, HALF_D * 2 - 0.1);
        }
        for (let bz = -4.8; bz <= 4.8; bz += 3.2) {
          b.box("#a67442", 0, CEIL_H - 0.26, bz, HALF_W * 2 - 0.2, 0.14, 0.18);
        }
      } else if (isCrows) {
        b.box("#5ec8f2", 0, CEIL_H + 0.14, 0, HALF_W * 2, 0.25, HALF_D * 2);
        b.box("#7d5029", 0, CEIL_H - 0.14, 0, 0.36, 0.30, HALF_D * 2)
         .box("#7d5029", 0, CEIL_H - 0.14, 0, HALF_W * 2, 0.30, 0.36);
      } else {
        b.box("#fff8e1", 0, CEIL_H + 0.14, 0, HALF_W * 2, 0.30, HALF_D * 2);
        for (let bx = -6.0; bx <= 6.0; bx += 3.0) {
          b.box("#1e7f9e", bx, CEIL_H - 0.14, 0, 0.28, 0.28, HALF_D * 2 - 0.1);
        }
      }

      // Corner trim posts & crown molding
      [[-HALF_W + 0.12, -HALF_D + 0.12], [HALF_W - 0.12, -HALF_D + 0.12],
       [-HALF_W + 0.12, HALF_D - 0.12], [HALF_W - 0.12, HALF_D - 0.12]].forEach(([cx, cz]) => {
        b.box("#ffffff", cx, CEIL_H * 0.5, cz, 0.30, CEIL_H, 0.30);
      });
      b.box("#ffffff", 0, CEIL_H - 0.16, -HALF_D + 0.10, HALF_W * 2, 0.24, 0.18)
       .box("#ffffff", -HALF_W + 0.10, CEIL_H - 0.16, 0, 0.18, 0.24, HALF_D * 2)
       .box("#ffffff", HALF_W - 0.10, CEIL_H - 0.16, 0, 0.18, 0.24, HALF_D * 2);

      // Sea-view windows / spoked portholes looking out to bright teal sky & sea
      if (isCrows) {
        [-4.8, 4.8].forEach((wx) => {
          const pane = new K.Mesh(new K.Plane(3.6, 1.85), new K.Basic({ map: seaWinTex }));
          pane.position.set(wx, 3.1, -HALF_D + 0.08);
          g.add(pane);
          b.box("#ffffff", wx, 4.06, -HALF_D + 0.10, 3.85, 0.14, 0.14)
           .box("#ffffff", wx, 2.14, -HALF_D + 0.10, 3.85, 0.14, 0.14);
        });
      } else {
        [-5.0, 5.0].forEach((px) => {
          const win = new K.Mesh(new K.Circle(0.82, 20), new K.Basic({ map: seaWinTex }));
          win.position.set(px, 3.05, -HALF_D + 0.09);
          g.add(win);
          b.torus("#ffffff", px, 3.05, -HALF_D + 0.14, 0.86, 0, 0, 0)
           .torus("#d4a24c", px, 3.05, -HALF_D + 0.18, 0.72, 0, 0, 0);
        });
      }

      // Front door (at +Z wall)
      b.box("#ffffff", 0, 1.32, HALF_D - 0.10, 1.82, 2.64, 0.18)
       .box("#1e7f9e", 0, 1.26, HALF_D - 0.14, 1.44, 2.38, 0.14)
       .sph("#ffca28", 0.50, 1.20, HALF_D - 0.24, 0.09);
    }

    function addRug(K, g, tex, x, z, w, d) {
      const m = new K.Mesh(new K.Plane(w, d), new K.Standard({ map: tex, roughness: 0.92, metalness: 0 }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.02, z);
      m.receiveShadow = true;
      g.add(m);
    }

    function buildConstruction(b) {
      b.box("#a67442", 0, 0.45, -1.5, 2.4, 0.14, 0.8)
       .box("#7d5029", -0.9, 0.22, -1.5, 0.12, 0.45, 0.6)
       .box("#7d5029", 0.9, 0.22, -1.5, 0.12, 0.45, 0.6)
       .box("#1e7f9e", 0, 0.56, -1.5, 1.1, 0.04, 0.6)
       .box("#b8844c", 2.4, 0.4, -1.8, 0.9, 0.8, 0.9);
    }

    const roomGroups = {};
    const roomSpecs = {};
    const roomInteractive = {};
    const animProps = {};

    function buildAllRooms() {
      ROOMS.forEach((r) => {
        const g = new K.Group();
        g.name = "lodge-room-" + r.id;
        g.visible = false;
        const b = createBatch(K);
        buildShellTextured(g, b, r.id);

        const owned = root.HarborLodge && root.HarborLodge.own(r.req);
        if (!owned && r.id !== "greatroom") {
          buildConstruction(b);
          roomInteractive[r.id] = { x: 0, z: -1.5, label: "Inspect", msg: `Build ${r.label.slice(3)} at the Harbor Market Stall!` };
        } else if (r.id === "greatroom") {
          addRug(K, g, rugGreat, 0.3, -1.0, 6.8, 4.6);
          addFramedMap(K, g, mapTex, -HALF_W + 0.12, 3.05, 0.2, Math.PI / 2);
          // Stone fireplace with beveled mantel & warm glowing embers
          b.box("#78909c", 0.2, 1.45, -HALF_D + 0.55, 3.0, 2.9, 0.98)
           .box("#546e7a", 0.2, 1.56, -HALF_D + 0.96, 3.3, 0.20, 0.56)
           .box("#1f2930", 0.2, 0.68, -HALF_D + 1.045, 1.65, 1.12, 0.08)
           .box("#4e342e", 0.2, 0.26, -HALF_D + 1.07, 0.92, 0.14, 0.14)
           // Model boat on mantel
           .box("#8d5a2b", -0.5, 1.80, -HALF_D + 0.96, 0.62, 0.18, 0.24)
           .cone("#fff8e1", -0.5, 2.08, -HALF_D + 0.96, 0.15, 0.38)
           // Plush teal sofa & cushions
           .box("#26a69a", -3.0, 0.46, -1.8, 3.1, 0.54, 1.25)
           .box("#1e7f9e", -3.0, 0.90, -2.3, 3.1, 0.72, 0.28)
           .box("#1e7f9e", -4.45, 0.66, -1.8, 0.26, 0.62, 1.25)
           .box("#1e7f9e", -1.55, 0.66, -1.8, 0.26, 0.62, 1.25)
           .box("#ffca28", -3.85, 0.84, -1.8, 0.48, 0.38, 0.48)
           .box("#ff7043", -2.15, 0.84, -1.8, 0.48, 0.38, 0.48)
           // Coastal armchair
           .box("#26a69a", 3.5, 0.46, -1.5, 1.45, 0.52, 1.28)
           .box("#1e7f9e", 3.5, 0.88, -2.0, 1.45, 0.68, 0.28)
           .box("#ffca28", 3.5, 0.82, -1.5, 0.46, 0.32, 0.42)
           // Coffee table w/ nautical chart & brass compass
           .box("#8d5a2b", 0.3, 0.38, -0.7, 2.3, 0.14, 1.18)
           .cyl("#7d5029", -0.6, 0.19, -1.1, 0.08, 0.38)
           .cyl("#7d5029", 1.2, 0.19, -1.1, 0.08, 0.38)
           .cyl("#7d5029", -0.6, 0.19, -0.3, 0.08, 0.38)
           .cyl("#7d5029", 1.2, 0.19, -0.3, 0.08, 0.38)
           .box("#fff8e1", 0.0, 0.47, -0.7, 0.90, 0.03, 0.64)
           .cyl("#ffca28", 0.82, 0.50, -0.7, 0.18, 0.08)
           // Ship-wheel chandelier with glowing lanterns
           .cyl("#7d5029", 0.2, CEIL_H - 0.65, -0.8, 0.06, 1.2)
           .torus("#8d5a2b", 0.2, CEIL_H - 1.32, -0.8, 1.0, Math.PI / 2, 0, 0)
           .sph("#ffe082", 1.2, CEIL_H - 1.18, -0.8, 0.17)
           .sph("#ffe082", -0.8, CEIL_H - 1.18, -0.8, 0.17)
           .sph("#ffe082", 0.2, CEIL_H - 1.18, 0.2, 0.17)
           .sph("#ffe082", 0.2, CEIL_H - 1.18, -1.8, 0.17)
           // Potted indoor palm
           .cyl("#d95d39", -6.2, 0.36, -4.6, 0.42, 0.72)
           .cyl("#7d5029", -6.2, 1.28, -4.6, 0.11, 1.2)
           .sph("#2f8f46", -6.2, 2.05, -4.6, 0.85, 0.52, 0.85);
          addBookshelf(b, -HALF_W + 0.52, -3.0, Math.PI / 2);
          addBookshelf(b, HALF_W - 0.52, -2.8, -Math.PI / 2);
          const bell = new K.Mesh(new K.Cone(0.32, 0.46, 14), new K.Standard({ color: 0xffca28, metalness: 0.55, roughness: 0.28 }));
          bell.position.set(4.5, 1.85, -HALF_D + 0.65);
          g.add(bell);
          const THREE_FL = root.THREE;
          if (THREE_FL && THREE_FL.ShaderMaterial) {
            const fMat = new THREE_FL.ShaderMaterial({
              uniforms: { uTime: { value: 0 } },
              transparent: true,
              depthWrite: false,
              blending: THREE_FL.AdditiveBlending,
              side: THREE_FL.DoubleSide,
              vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
              fragmentShader: "uniform float uTime; varying vec2 vUv; void main(){ vec2 p = vUv; float wave = sin(p.y * 8.0 - uTime * 9.0) * 0.08 * p.y; float d = abs(p.x - 0.5 + wave); float shape = smoothstep(0.46 * (1.0 - p.y * 0.85), 0.02, d) * smoothstep(0.0, 0.15, p.y) * smoothstep(1.0, 0.3, p.y); float flick = 0.88 + 0.12 * sin(uTime * 17.0 + p.y * 5.0); vec3 col = mix(vec3(1.0, 0.36, 0.06), vec3(1.0, 0.92, 0.44), pow(shape, 1.5)) * flick; gl_FragColor = vec4(col, shape * 0.95); }"
            });
            const fMesh = new THREE_FL.Mesh(new THREE_FL.PlaneGeometry(1.05, 0.92), fMat);
            fMesh.name = "hl-hearth-flame";
            fMesh.position.set(0.2, 0.72, -HALF_D + 1.095);
            fMesh.renderOrder = 3;
            g.add(fMesh);
            root.__hlFlameMat = fMat;
          }
          animProps.greatroom = { mesh: bell, bx: 4.5, by: 1.85, bz: -HALF_D + 0.65, timer: 0, mode: "swing" };
          roomInteractive[r.id] = { x: 4.5, z: -HALF_D + 1.35, label: "Ring Bell", msg: "Clang! All hands on deck at Harbor Lodge!" };
        } else if (r.id === "quarters") {
          addRug(K, g, rugQuarters, 0.3, -0.8, 6.2, 4.4);
          addFramedMap(K, g, mapTex, -0.2, 2.55, -HALF_D + 0.12, 0);
          // Four-poster captain's bunk with canopy valance
          b.box("#8d5a2b", -4.2, 0.48, -2.8, 3.1, 0.68, 2.0)
           .box("#1d6fa5", -4.2, 0.88, -2.8, 2.86, 0.24, 1.8)
           .box("#ffca28", -3.7, 1.03, -2.8, 1.15, 0.06, 1.12)
           .box("#fff8e1", -5.25, 1.02, -2.8, 0.55, 0.22, 1.25)
           .cyl("#7d5029", -5.65, 1.6, -3.75, 0.10, 2.8)
           .cyl("#7d5029", -2.75, 1.6, -3.75, 0.10, 2.8)
           .cyl("#7d5029", -5.65, 1.6, -1.85, 0.10, 2.8)
           .cyl("#7d5029", -2.75, 1.6, -1.85, 0.10, 2.8)
           .box("#fff8e1", -4.2, 2.95, -2.8, 3.15, 0.14, 2.1)
           // Brass-bound sea chest
           .box("#8d5a2b", -0.1, 0.44, -3.85, 1.6, 0.80, 0.94)
           .box("#ffca28", -0.1, 0.85, -3.85, 1.64, 0.14, 0.98)
           // Writing desk w/ globe & warm lamp
           .box("#7d5029", 3.9, 0.74, -3.0, 2.5, 0.14, 1.22)
           .box("#8d5a2b", 2.85, 0.37, -3.0, 0.22, 0.74, 1.08)
           .box("#8d5029", 4.95, 0.37, -3.0, 0.22, 0.74, 1.08)
           .sph("#29b6f6", 4.5, 1.14, -3.0, 0.30)
           .cyl("#ffca28", 3.25, 0.98, -3.0, 0.12, 0.30)
           .cone("#fff8e1", 3.25, 1.22, -3.0, 0.26, 0.28)
           // Spyglass tripod
           .cyl("#37474f", 4.7, 0.85, 0.7, 0.08, 1.65);
          addBookshelf(b, HALF_W - 0.52, -0.8, -Math.PI / 2);
          const scope = new K.Mesh(new K.Cyl(0.11, 0.08, 1.02, 14), new K.Standard({ color: 0xffca28, metalness: 0.55, roughness: 0.28 }));
          scope.rotation.x = Math.PI / 2 - 0.2;
          scope.position.set(4.7, 1.72, 0.5);
          g.add(scope);
          animProps.quarters = { mesh: scope, bx: 4.7, by: 1.72, bz: 0.5, timer: 0, mode: "swivel" };
          roomInteractive[r.id] = { x: 4.7, z: 0.7, label: "Spyglass", msg: "You spot dolphins leaping across Harbor Isle lagoon!" };
        } else if (r.id === "guestbunk") {
          addRug(K, g, rugGuest, 0.2, -0.6, 5.8, 3.8);
          addFramedMap(K, g, mapTex, -HALF_W + 0.12, 2.8, -0.6, Math.PI / 2);
          [-4.2, 4.2].forEach((bx, idx) => {
            b.box("#8d5a2b", bx, 0.38, -3.4, 2.55, 0.22, 1.48)
             .box("#8d5a2b", bx, 1.74, -3.4, 2.55, 0.22, 1.48)
             .cyl("#7d5029", bx - 1.18, 1.05, -4.08, 0.09, 2.15)
             .cyl("#7d5029", bx + 1.18, 1.05, -4.08, 0.09, 2.15)
             .cyl("#7d5029", bx - 1.18, 1.05, -2.72, 0.09, 2.15)
             .cyl("#7d5029", bx + 1.18, 1.05, -2.72, 0.09, 2.15)
             .box(idx === 0 ? "#4fc3f7" : "#ff80ab", bx, 0.56, -3.4, 2.34, 0.18, 1.32)
             .box(idx === 0 ? "#ffca28" : "#66bb6a", bx, 1.92, -3.4, 2.34, 0.18, 1.32)
             .box("#fff8e1", bx - 0.85, 0.70, -3.4, 0.44, 0.14, 0.88)
             .box("#fff8e1", bx - 0.85, 2.06, -3.4, 0.44, 0.14, 0.88)
             .cyl("#a67442", bx + 0.82, 0.96, -2.65, 0.05, 1.85)
             .cyl("#a67442", bx + 1.18, 0.96, -2.65, 0.05, 1.85);
          });
          b.box("#8d5a2b", 0, 0.45, -3.5, 0.92, 0.86, 0.78)
           .sph("#ffe082", 0, 1.06, -3.5, 0.19)
           .torus("#ff5252", HALF_W - 0.24, 2.5, -1.0, 0.52, 0, Math.PI / 2, 0)
           .box("#ff7043", 0.75, 1.52, -HALF_D + 0.40, 0.62, 2.24, 0.12, 0, 0, -0.1)
           .box("#ffca28", 1.58, 1.48, -HALF_D + 0.40, 0.58, 2.08, 0.12, 0, 0, -0.16);
          const board = new K.Mesh(new K.Box(0.62, 2.24, 0.12), new K.Standard({ color: 0x26c6da, roughness: 0.35 }));
          board.position.set(-0.65, 1.52, -HALF_D + 0.40);
          board.rotation.z = 0.1;
          g.add(board);
          animProps.guestbunk = { mesh: board, bx: -0.65, by: 1.52, bz: -HALF_D + 0.40, timer: 0, mode: "rock" };
          roomInteractive[r.id] = { x: 0, z: -2.2, label: "Surf Rack", msg: "Freshly waxed surfboards—ready for Harbor Isle waves!" };
        } else if (r.id === "gameroom") {
          addRug(K, g, rugGreat, 0.0, -1.2, 6.6, 4.4);
          // Billiards table
          b.box("#7d5029", -0.8, 0.74, -1.4, 3.4, 0.24, 1.9)
           .box("#2e7d32", -0.8, 0.88, -1.4, 3.05, 0.06, 1.58)
           .cyl("#7d5029", -2.3, 0.37, -2.15, 0.12, 0.74)
           .cyl("#7d5029", 0.7, 0.37, -2.15, 0.12, 0.74)
           .cyl("#7d5029", -2.3, 0.37, -0.65, 0.12, 0.74)
           .cyl("#7d5029", 0.7, 0.37, -0.65, 0.12, 0.74)
           .sph("#ffca28", -0.2, 0.96, -1.3, 0.075)
           .sph("#e53935", -0.05, 0.96, -1.5, 0.075)
           .sph("#1e88e5", 0.05, 0.96, -1.25, 0.075)
           // Two retro arcade cabinets
           .box("#1e7f9e", 4.5, 1.08, -3.7, 1.15, 2.15, 1.0)
           .box("#29b6f6", 4.5, 1.38, -3.18, 0.9, 0.68, 0.08)
           .box("#ffca28", 4.5, 1.96, -3.65, 1.18, 0.24, 1.02)
           .box("#d95d39", 5.9, 1.08, -3.7, 1.15, 2.15, 1.0)
           .box("#ff80ab", 5.9, 1.38, -3.18, 0.9, 0.68, 0.08)
           .box("#ffca28", 5.9, 1.96, -3.65, 1.18, 0.24, 1.02)
           // Snack bar & stools
           .box("#a67442", -5.8, 0.6, -1.0, 1.1, 1.2, 3.4)
           .box("#fff8e1", -5.8, 1.24, -1.0, 1.28, 0.12, 3.55)
           .cyl("#e53935", -4.6, 0.42, -1.9, 0.28, 0.1)
           .cyl("#37474f", -4.6, 0.21, -1.9, 0.07, 0.42)
           .cyl("#e53935", -4.6, 0.42, -1.0, 0.28, 0.1)
           .cyl("#37474f", -4.6, 0.21, -1.0, 0.07, 0.42)
           .cyl("#e53935", -4.6, 0.42, -0.1, 0.28, 0.1)
           .cyl("#37474f", -4.6, 0.21, -0.1, 0.07, 0.42)
           // Wall dartboard
           .cyl("#263238", 2.1, 2.25, -HALF_D + 0.22, 0.56, 0.08, Math.PI / 2, 0, 0)
           .cyl("#e53935", 2.1, 2.25, -HALF_D + 0.27, 0.28, 0.04, Math.PI / 2, 0, 0);
          const cue = new K.Mesh(new K.Sphere(0.085, 12, 10), new K.Standard({ color: 0xffffff }));
          cue.position.set(-1.7, 0.96, -1.4);
          g.add(cue);
          animProps.gameroom = { mesh: cue, bx: -1.7, by: 0.96, bz: -1.4, timer: 0, mode: "roll" };
          roomInteractive[r.id] = { x: -0.8, z: 0.3, label: "Play Pool", msg: "Corner pocket! Captain sinks the yellow stripe!" };
        } else if (r.id === "crowsnest") {
          addRug(K, g, rugGuest, 0.0, -0.8, 5.2, 3.6);
          addFramedMap(K, g, mapTex, -HALF_W + 0.12, 2.8, -0.8, Math.PI / 2);
          b.cyl("#7d5029", 0, 2.4, -4.4, 0.22, 4.8)
           .box("#b8844c", 3.6, 2.2, -3.8, 3.6, 0.2, 2.8)
           .cyl("#7d5029", 2.0, 1.1, -2.6, 0.11, 2.2)
           .cyl("#7d5029", 5.2, 1.1, -2.6, 0.11, 2.2)
           .box("#ffffff", 3.6, 2.75, -2.5, 3.5, 0.09, 0.09)
           .cyl("#d2b48c", 2.4, 1.15, -2.4, 0.045, 2.3)
           .cyl("#d2b48c", 2.9, 1.15, -2.4, 0.045, 2.3)
           .cyl("#d2b48c", 3.4, 1.15, -2.4, 0.045, 2.3);
          for (let ry = 0.45; ry <= 1.95; ry += 0.5) {
            b.cyl("#d2b48c", 2.9, ry, -2.4, 0.04, 1.1, 0, 0, Math.PI / 2);
          }
          b.sph("#ff5252", -4.0, 0.42, -1.8, 0.88, 0.56, 0.88)
           .sph("#4fc3f7", 3.8, 0.42, -0.6, 0.88, 0.56, 0.88)
           .sph("#ffd54a", 2.4, 0.42, 1.2, 0.78, 0.50, 0.78)
           .box("#b8844c", -0.2, 0.68, -0.7, 2.6, 0.14, 1.6)
           .cyl("#7d5029", -1.3, 0.34, -1.3, 0.08, 0.68)
           .cyl("#7d5029", 0.9, 0.34, -1.3, 0.08, 0.68)
           .box("#1d6fa5", -0.2, 0.88, -0.7, 0.58, 0.28, 1.15)
           .cyl("#7d5029", -0.2, 1.32, -0.7, 0.04, 0.82)
           .box("#ffffff", -0.2, 1.38, -0.7, 0.04, 0.52, 0.46)
           .cyl("#7d5029", 0, 0.6, -4.1, 0.16, 1.2);
          const wheel = new K.Mesh(new K.Torus(0.68, 0.11, 10, 20), new K.Standard({ color: 0x8d5a2b }));
          wheel.position.set(0, 1.3, -3.9);
          g.add(wheel);
          animProps.crowsnest = { mesh: wheel, bx: 0, by: 1.3, bz: -3.9, timer: 0, mode: "spin" };
          roomInteractive[r.id] = { x: 0, z: -3.0, label: "Steer", msg: "Full ahead from the Crow's-Nest Lookout!" };
        } else if (r.id === "pool") {
          // Indoor plunge pool & turquoise tile rim
          b.box("#f5f5f5", -0.2, 0.14, -1.6, 5.8, 0.28, 4.4)
           .box("#1ed6d6", -0.2, 0.18, -1.6, 5.0, 0.20, 3.6)
           .sph("#ffca28", -1.4, 0.38, -1.3, 0.26)
           .sph("#42a5f5", 1.0, 0.40, -2.0, 0.30)
           // Striped sun loungers + side table
           .box("#ffffff", 4.4, 0.26, -2.6, 2.0, 0.14, 0.86)
           .box("#ff7043", 4.95, 0.48, -2.6, 0.68, 0.14, 0.82, 0, 0, -0.42)
           .box("#ffffff", 4.4, 0.26, -0.3, 2.0, 0.14, 0.86)
           .box("#29b6f6", 4.95, 0.48, -0.3, 0.68, 0.14, 0.82, 0, 0, -0.42)
           .cyl("#ffffff", 4.4, 0.28, -1.45, 0.34, 0.52)
           // Potted indoor palms
           .cyl("#d95d39", -6.2, 0.38, -4.8, 0.44, 0.76)
           .cyl("#7d5029", -6.2, 1.35, -4.8, 0.12, 1.3)
           .sph("#3aa04a", -6.2, 2.18, -4.8, 0.88, 0.56, 0.88)
           .cyl("#d95d39", 6.2, 0.38, -4.8, 0.44, 0.76)
           .cyl("#7d5029", 6.2, 1.35, -4.8, 0.12, 1.3)
           .sph("#2f8a3e", 6.2, 2.18, -4.8, 0.88, 0.56, 0.88)
           // Tiki juice bar & stools
           .box("#a67442", -5.8, 0.58, 0.6, 1.15, 1.16, 2.8)
           .box("#fff8e1", -5.8, 1.20, 0.6, 1.32, 0.12, 2.95)
           .cyl("#26c6da", -4.7, 0.42, 0.0, 0.28, 0.10)
           .cyl("#7d5029", -4.7, 0.21, 0.0, 0.07, 0.42)
           .cyl("#26c6da", -4.7, 0.42, 1.2, 0.28, 0.10)
           .cyl("#7d5029", -4.7, 0.21, 1.2, 0.07, 0.42);
          const shaker = new K.Mesh(new K.Cyl(0.14, 0.12, 0.36, 12), new K.Standard({ color: 0xffca28, metalness: 0.4, roughness: 0.3 }));
          shaker.position.set(-5.7, 1.4, 0.4);
          g.add(shaker);
          animProps.pool = { mesh: shaker, bx: -5.7, by: 1.4, bz: 0.4, timer: 0, mode: "bounce" };
          roomInteractive[r.id] = { x: -4.4, z: 0.6, label: "Juice Bar", msg: "Refreshing pineapple-coconut smoothie!" };
        }

        // Room title plaque & exit sign
        const plaque = new K.Mesh(
          new K.Plane(3.4, 1.04),
          new K.Basic({ map: makePlaqueTex(K, r.label.slice(3), "Captain's Harbor Lodge — Harbor Isle", r.accent), side: 0 })
        );
        plaque.position.set(0.15, 3.65, -HALF_D + 0.16);
        g.add(plaque);

        const exitSign = new K.Mesh(
          new K.Plane(1.75, 0.54),
          new K.Basic({ map: makePlaqueTex(K, "EXIT TO DOCK", "Press E", "#d95d39"), side: 0 })
        );
        exitSign.position.set(0, 3.05, HALF_D - 0.18);
        exitSign.rotation.y = Math.PI;
        g.add(exitSign);

        g.add(b.build());
        master.add(g);
        roomGroups[r.id] = g;
        roomSpecs[r.id] = {
          name: r.id,
          minX: ORIGIN.x - HALF_W,
          maxX: ORIGIN.x + HALF_W,
          minZ: ORIGIN.z - HALF_D,
          maxZ: ORIGIN.z + HALF_D,
          floor: ORIGIN.y,
          ceil: CEIL_H,
          margin: 0.9
        };
      });
    }

    function rebuildRooms() {
      ROOMS.forEach((r) => {
        if (roomGroups[r.id]) master.remove(roomGroups[r.id]);
      });
      buildAllRooms();
      master.traverse((o) => { o.userData.packKeep = 1; });
    }
    buildAllRooms();
    master.traverse((o) => { o.userData.packKeep = 1; });

    const bar = document.createElement("div");
    bar.id = "lodge-room-bar";
    bar.style.cssText = "position:fixed;bottom:52px;left:50%;transform:translateX(-50%);z-index:2400;display:none;flex-wrap:wrap;box-sizing:border-box;width:max-content;max-width:96vw;overflow-x:hidden;justify-content:center;gap:6px;background:rgba(15,38,52,.88);padding:8px 10px;border-radius:14px;border:2px solid #1e7f9e;backdrop-filter:blur(6px);font-family:system-ui,-apple-system,sans-serif;";
    document.body.appendChild(bar);

    let inside = false;
    let currentRoom = "greatroom";
    let flameTime = 0;

    function isNarrowViewport() {
      const w = (root && root.innerWidth) || (typeof window !== "undefined" && window.innerWidth) || 1280;
      return w <= 640;
    }

    function applyInteriorCamera() {
      if (!CA.camera) return;
      const w = (root && root.innerWidth) || 0;
      const h = (root && root.innerHeight) || 0;
      const aspect = (CA.camera.aspect > 0) ? CA.camera.aspect : ((w > 0 && h > 0) ? w / h : 16 / 9);
      const t = Math.max(0, Math.min(1, (1.0 - aspect) / 0.55));
      const fov = Math.min(76, CAM_FOV + t * 18);
      CA.camera.position.set(
        ORIGIN.x + CAM_POS.x - t * 0.55,
        ORIGIN.y + CAM_POS.y + t * 0.20,
        ORIGIN.z + CAM_POS.z + t * 0.40
      );
      CA.camera.lookAt(
        ORIGIN.x + CAM_LOOK.x - t * 0.70,
        ORIGIN.y + CAM_LOOK.y,
        ORIGIN.z + CAM_LOOK.z + t * 0.40
      );
      if (Math.abs((CA.camera.fov || 55) - fov) > 0.2) {
        CA.camera.fov = fov;
        CA.camera.updateProjectionMatrix();
      }
    }

    function renderBar() {
      const narrow = isNarrowViewport();
      const reduce = isReducedMotion();
      bar.style.bottom = narrow ? "12px" : "52px";
      bar.style.padding = narrow ? "6px 8px" : "8px 10px";
      bar.style.width = narrow ? "calc(100vw - 12px)" : "max-content";
      bar.style.gap = narrow ? "6px" : "4px";
      bar.style.maxWidth = narrow ? "calc(100vw - 12px)" : "96vw";
      bar.innerHTML = "";
      ROOMS.forEach((r) => {
        const btn = document.createElement("button");
        const active = r.id === currentRoom;
        btn.type = "button";
        btn.textContent = r.icon + " " + (narrow ? r.short : r.label);
        btn.setAttribute("aria-label", r.label);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
        const motionCss = reduce
          ? ""
          : "transition:transform 160ms cubic-bezier(0.22,1,0.36,1),box-shadow 160ms ease;";
        const activeCss = active
          ? `background:${r.accent};color:#fff;box-shadow:0 0 0 2px rgba(255,255,255,0.88),0 3px 10px rgba(0,0,0,0.28);` + (reduce ? "" : "transform:translateY(-2px);")
          : "background:#e4eef2;color:#163847;";
        btn.style.cssText = "box-sizing:border-box;min-height:44px;min-width:44px;padding:" + (narrow ? "8px 10px" : "8px 7px") + ";border-radius:8px;border:none;font-weight:700;font-size:" + (narrow ? "12px" : "12.5px") + ";cursor:pointer;white-space:nowrap;flex:" + (narrow ? "1 1 auto" : "0 0 auto") + ";" + motionCss + activeCss;
        btn.onclick = () => switchRoom(r.id);
        bar.appendChild(btn);
      });
      const ex = document.createElement("button");
      ex.type = "button";
      ex.textContent = "Exit Lodge";
      ex.style.cssText = "box-sizing:border-box;min-height:44px;min-width:44px;padding:" + (narrow ? "8px 12px" : "8px 8px") + ";border-radius:8px;border:none;font-weight:700;font-size:" + (narrow ? "12px" : "12.5px") + ";cursor:pointer;background:#e53935;color:#fff;white-space:nowrap;flex:" + (narrow ? "1 1 auto" : "0 0 auto") + ";";
      ex.onclick = leave;
      bar.appendChild(ex);
    }

    function switchRoom(roomId) {
      if (!roomGroups[roomId]) return;
      currentRoom = roomId;
      ROOMS.forEach((r) => {
        if (roomGroups[r.id]) roomGroups[r.id].visible = (r.id === roomId);
      });
      if (CA.captain) {
        CA.captain.position.set(ORIGIN.x + CAP_SPAWN.x, ORIGIN.y + CAP_SPAWN.y, ORIGIN.z + CAP_SPAWN.z);
        CA.captain.rotation.y = CAP_SPAWN.yaw;
      }
      applyInteriorCamera();
      if (root.InteriorRoom) {
        sanitizeRoomFade(roomGroups[roomId], K);
        root.InteriorRoom.hold(roomSpecs[roomId]);
        root.InteriorRoom.soften(CA.camera, roomGroups[roomId]);
      }
      applyInteriorCamera();
      renderBar();
    }

    let savedOutdoor = [];
    let savedBg = null;
    let savedFogRange = null;
    let outdoorHidden = false;

    function isKeepInside(obj) {
      if (!obj) return true;
      if (obj === master || obj === CA.captain) return true;
      if (obj.isLight) return true;
      const n = obj.name || "";
      if (n.startsWith("lodge-int")) return true;
      return false;
    }

    function hideOutdoorWorld() {
      if (!CA.scene) return;
      if (!outdoorHidden) {
        savedOutdoor = [];
        savedBg = CA.scene.background;
        if (CA.scene.fog) {
          savedFogRange = { near: CA.scene.fog.near, far: CA.scene.fog.far };
          CA.scene.fog.near = 1e5;
          CA.scene.fog.far = 2e5;
        } else {
          savedFogRange = null;
        }
        outdoorHidden = true;
        CA.scene.background = new K.Color(0x1b3a4b);
      }
      const kids = CA.scene.children || [];
      for (let i = 0; i < kids.length; i++) {
        const ch = kids[i];
        if (isKeepInside(ch)) continue;
        if (ch.visible) {
          savedOutdoor.push(ch);
          ch.visible = false;
        }
      }
    }

    function restoreOutdoorWorld() {
      if (!outdoorHidden) return;
      for (let i = 0; i < savedOutdoor.length; i++) {
        if (savedOutdoor[i]) savedOutdoor[i].visible = true;
      }
      savedOutdoor = [];
      if (CA.scene) {
        CA.scene.background = savedBg;
        savedBg = null;
        if (CA.scene.fog && savedFogRange) {
          CA.scene.fog.near = savedFogRange.near;
          CA.scene.fog.far = savedFogRange.far;
        }
        savedFogRange = null;
      }
      outdoorHidden = false;
      if (typeof CA.setSunset === "function") {
        CA.setSunset(!!(CA.state && CA.state().sunset));
      }
    }

    function enter(roomId) {
      hideOutdoorWorld();
      rebuildRooms();
      inside = true;
      master.visible = true;
      bar.style.display = "flex";
      switchRoom(roomId && roomGroups[roomId] ? roomId : "greatroom");
      // Re-run guard in case rebuildRooms or switchRoom touched scene children
      hideOutdoorWorld();
      CA.toast && CA.toast("Welcome inside Captain's Harbor Lodge!", 2000);
    }

    // Temporary exit back to the outdoor dock. Hides interior + room bar and restores
    // outdoor world/fog/camera while retaining GPU resources for instant re-entry.
    // For permanent teardown (listeners, GPU buffers/textures, DOM removal), call dispose().
    function leave() {
      inside = false;
      if (root.InteriorRoom && root.InteriorRoom.restoreMeshes) root.InteriorRoom.restoreMeshes(master);
      master.visible = false;
      bar.style.display = "none";
      restoreOutdoorWorld();
      if (CA.camera && Math.abs((CA.camera.fov || 55) - 55) > 0.2) {
        CA.camera.fov = 55;
        CA.camera.updateProjectionMatrix();
      }
      if (root.InteriorRoom) {
        if (root.InteriorRoom.stopHoldTimer) root.InteriorRoom.stopHoldTimer();
        root.InteriorRoom.rest();
      }
      if (CA.captain && root.HarborLodge && root.HarborLodge.leavePos) {
        const lp = root.HarborLodge.leavePos();
        CA.captain.position.set(lp.x, lp.y, lp.z);
        CA.captain.rotation.y = root.HarborLodge.lodgeYaw;
      }
      CA.snapCamera && CA.snapCamera();
    }

    function near(pos) {
      if (!inside || !pos) return null;
      const exitP = { x: ORIGIN.x, z: ORIGIN.z + HALF_D - 0.6 };
      const dExit = Math.hypot(pos.x - exitP.x, pos.z - exitP.z);
      if (dExit < 2.2) return { id: "lodgeint:exit", d: dExit };
      const inter = roomInteractive[currentRoom];
      if (inter) {
        const dInt = Math.hypot(pos.x - (ORIGIN.x + inter.x), pos.z - (ORIGIN.z + inter.z));
        if (dInt < 2.4) return { id: "lodgeint:prop", d: dInt };
      }
      return null;
    }

    function prompt(id) {
      if (id === "lodgeint:exit") return "Front Door<br>Press <b>E</b> to step onto the deck";
      const inter = roomInteractive[currentRoom];
      return inter ? `${inter.label}<br>Press <b>E</b>` : "Harbor Lodge";
    }

    function actLabel(id) {
      if (id === "lodgeint:exit") return "Exit";
      const inter = roomInteractive[currentRoom];
      return inter ? inter.label : "Use";
    }

    function act(id) {
      if (id === "lodgeint:exit") { leave(); return; }
      const inter = roomInteractive[currentRoom];
      if (inter) {
        if (animProps[currentRoom]) animProps[currentRoom].timer = 1.6;
        if (!isMuted()) CA.sfx && CA.sfx.coin && CA.sfx.coin();
        CA.toast && CA.toast(inter.msg, 2200);
      }
    }

    function frame(dt) {
      if (!inside || paused || disposed) return;
      const stepDt = clampDt(dt != null ? dt : 0.016, MAX_DT);
      const quiet = isMotionPaused();
      hideOutdoorWorld();
      if (CA.captain) {
        CA.captain.position.x = Math.max(ORIGIN.x - HALF_W + 0.8, Math.min(ORIGIN.x + HALF_W - 0.8, CA.captain.position.x));
        CA.captain.position.z = Math.max(ORIGIN.z - HALF_D + 0.8, Math.min(ORIGIN.z + HALF_D - 0.8, CA.captain.position.z));
        CA.captain.position.y = ORIGIN.y;
      }
      applyInteriorCamera();
      if (!quiet && root.__hlFlameMat && currentRoom === "greatroom") {
        flameTime += stepDt;
        root.__hlFlameMat.uniforms.uTime.value = flameTime;
      }
      const ap = animProps[currentRoom];
      if (!quiet && ap && ap.timer > 0) {
        ap.timer = Math.max(0, ap.timer - stepDt);
        const t = ap.timer;
        if (ap.mode === "swing") ap.mesh.rotation.z = Math.sin(t * 14) * 0.35 * (t / 1.6);
        else if (ap.mode === "swivel") ap.mesh.rotation.y = Math.sin(t * 5) * 0.45;
        else if (ap.mode === "rock") ap.mesh.rotation.z = 0.1 + Math.sin(t * 10) * 0.18;
        else if (ap.mode === "roll") ap.mesh.position.x = ap.bx + Math.sin((1.6 - t) * Math.PI) * 1.3;
        else if (ap.mode === "spin") ap.mesh.rotation.z += stepDt * 5.0;
        else if (ap.mode === "bounce") ap.mesh.position.y = ap.by + Math.abs(Math.sin(t * 12)) * 0.28;
      }
      if (root.InteriorRoom && roomGroups[currentRoom]) {
        sanitizeRoomFade(roomGroups[currentRoom], K);
        root.InteriorRoom.hold(roomSpecs[currentRoom]);
        root.InteriorRoom.soften(CA.camera, roomGroups[currentRoom]);
      }
      applyInteriorCamera();
    }

    const core = getCACore();
    let paused = false;
    let pageHiddenPaused = false;
    let disposed = false;
    // disposeSharedChildren: true — lodge owns all 6 room sub-groups and procedural CanvasTextures
    // even if a group is tagged userData.shared = true.
    const reg = (core && typeof core.createRegistry === "function")
      ? core.createRegistry({ window: root, document: (typeof document !== "undefined" ? document : null), disposeSharedChildren: true })
      : null;

    const onKeydown = (e) => {
      if (!inside || disposed) return;
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < ROOMS.length) {
        switchRoom(ROOMS[idx].id);
      }
    };
    const onResize = () => {
      if (!inside || disposed) return;
      applyInteriorCamera();
      renderBar();
    };
    const onPageHide = () => {
      if (disposed) return;
      if (!paused) {
        pageHiddenPaused = true;
        pause();
      }
    };
    const onPageShow = () => {
      if (disposed) return;
      if (pageHiddenPaused) {
        pageHiddenPaused = false;
        resume();
      }
    };
    if (reg && typeof reg.addEventListener === "function") {
      reg.addEventListener(root, "keydown", onKeydown);
      reg.addEventListener(root, "resize", onResize);
      reg.addEventListener(root, "pagehide", onPageHide);
      reg.addEventListener(root, "pageshow", onPageShow);
    } else if (root && typeof root.addEventListener === "function") {
      root.addEventListener("keydown", onKeydown);
      root.addEventListener("resize", onResize);
      root.addEventListener("pagehide", onPageHide);
      root.addEventListener("pageshow", onPageShow);
    }

    function pause() {
      paused = true;
    }

    function resume() {
      if (disposed) return false;
      paused = false;
      return true;
    }

    // Permanent teardown (idempotent). Calls leave() if currently inside, removes
    // all tracked listeners/timers, disposes GPU geometries/materials/textures
    // (with a deduped fallback traverse when CACore is absent), and removes DOM bar.
    function dispose() {
      if (disposed) return false;
      disposed = true;
      paused = true;
      pageHiddenPaused = false;
      if (inside) leave();
      if (reg && typeof reg.dispose === "function") {
        reg.dispose();
      } else if (root && typeof root.removeEventListener === "function") {
        root.removeEventListener("keydown", onKeydown);
        root.removeEventListener("resize", onResize);
        root.removeEventListener("pagehide", onPageHide);
        root.removeEventListener("pageshow", onPageShow);
      }
      if (core && typeof core.disposeObjectGpu === "function") {
        // disposeSharedChildren: true — lodge owns all child meshes and procedural textures.
        core.disposeObjectGpu(master, { disposeSharedChildren: true });
      } else {
        disposeObjectGpuFallback(master);
      }
      if (master.parent) master.parent.remove(master);
      if (bar && bar.parentNode) bar.parentNode.removeChild(bar);
      if (root.HarborLodgeInterior) root.HarborLodgeInterior._installed = false;
      return true;
    }

    root.HarborLodgeInterior = {
      _installed: true,
      ROOMS,
      ORIGIN,
      CAP_SPAWN,
      CAM_POS,
      CAM_LOOK,
      enter,
      leave,
      pause,
      resume,
      dispose,
      switchRoom,
      near,
      prompt,
      actLabel,
      act,
      frame,
      isReducedMotion,
      isMotionPaused,
      isMuted,
      clampDt,
      MAX_DT,
      getDebugState: () => ({
        inside,
        paused,
        pageHiddenPaused,
        disposed,
        currentRoom,
        flameTime,
        flameUTime: (root.__hlFlameMat && root.__hlFlameMat.uniforms && root.__hlFlameMat.uniforms.uTime)
          ? root.__hlFlameMat.uniforms.uTime.value
          : null
      }),
      usesCACore: () => !!core,
      active() { return inside; },
      currentRoom() { return currentRoom; }
    };
  }

  let bootTimer = null;
  let bootPageHidden = false;
  function boot() {
    if (root.HarborLodgeInterior && root.HarborLodgeInterior._installed) {
      bootTimer = null;
      return;
    }
    if (root.CaptainAdventure && root.CaptainAdventure.scene && root.CaptainAdventure.gfxKit) {
      bootTimer = null;
      install();
    } else if (!bootPageHidden && bootTimer === null) {
      bootTimer = setTimeout(() => {
        bootTimer = null;
        boot();
      }, 50);
    }
  }
  if (root && typeof root.addEventListener === "function") {
    root.addEventListener("pagehide", () => {
      bootPageHidden = true;
      if (bootTimer !== null) {
        clearTimeout(bootTimer);
        bootTimer = null;
      }
    });
    root.addEventListener("pageshow", () => {
      if (bootPageHidden) {
        bootPageHidden = false;
        if (!(root.HarborLodgeInterior && root.HarborLodgeInterior._installed)) boot();
      }
    });
  }
  boot();
})(typeof window !== "undefined" ? window : globalThis);
