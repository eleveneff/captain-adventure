/* Captain's Harbor Lodge v5 — Sketch 3 Remodel (JOH-98, West sector, 190 deg, r=322 m).
 * Two-story cream-and-coral center cottage, single-story porch wings, turquoise standing-seam
 * metal roofs, thatched tiki bar, festoon string lights, 5-slip Captain's Deck pier,
 * secret basement boat launch, preserved sailboat quarterdeck, and ocean-wave-synced boats.
 */
(function (root) {
  "use strict";
  const _warnTs = {};
  function _warnOnce(tag, err) {
    const now = Date.now();
    if (_warnTs[tag] && now - _warnTs[tag] < 10000) return;
    _warnTs[tag] = now;
    if (typeof console !== "undefined" && console.warn) console.warn(tag, err);
  }

  const COMPONENTS = [
    { id: "stilts",    name: "Stilts & Timber Deck",        price: 120, need: [],                       desc: "Braced timber pilings over the turquoise lagoon, boardwalk, and main deck." },
    { id: "walls",     name: "Two-Story Cottage & Porch Wings", price: 180, need: ["stilts"],          desc: "Cream-and-coral two-story center hall, single-story porch wings, thatched tiki bar, and festoon lights." },
    { id: "roof",      name: "Turquoise Metal Roof & Cupola",   price: 180, need: ["walls"],           desc: "Turquoise standing-seam metal roofs on center hall and wings, dormers, chimney, and cupola weathervane." },
    { id: "bowdeck",   name: "Ship's-Bow Deck & Mast",          price: 220, need: ["walls"],           desc: "Curved Quarterdeck overlook with hull stripes, coaming strip, mast, and interactive ship's wheel." },
    { id: "hammock",   name: "Hammock & Harbor Lanterns",       price: 140, need: ["bowdeck"],         desc: "Striped harbor hammock, glowing brass lanterns, and life-ring decor." },
    { id: "boathouse", name: "5-Slip Pier & Boathouse",         price: 240, need: ["stilts"],          desc: "Captain's Deck 5-slip pier, boathouse, boat shop, and secret basement boat launch." },
    { id: "pool",      name: "Lagoon Pool Terrace & Slide", price: 260, need: ["stilts"],              desc: "Tiled pool, curved water slide, diving board, umbrellas, loungers, and tiki torches." },
    { id: "greatroom", name: "Great Room",                  price: 220, need: ["roof"],                desc: "Unlocks the front door & furnishes the Harbor Great Room inside." },
    { id: "quarters",  name: "Captain's Quarters",          price: 220, need: ["greatroom"],           desc: "Furnishes the Captain's Quarters with ship's bunk, desk, and spyglass." },
    { id: "guestbunk", name: "Guest & Bunk Rooms",          price: 220, need: ["greatroom"],           desc: "Furnishes the Guest & Bunk Rooms with twin bunks and surfboards." },
    { id: "gameroom",  name: "Harbor Game Room",            price: 250, need: ["greatroom"],           desc: "Furnishes the Harbor Game Room with billiards, arcade, and snack bar." },
    { id: "crowsnest", name: "Crow's-Nest Playroom",        price: 250, need: ["greatroom", "bowdeck"],desc: "Furnishes the Crow's-Nest Playroom and adds a masthead lookout platform." }
  ];

  const BOATS = [
    { id: "runabout",    name: "Lagoon Runabout",  price: 300,  veh: "motorboat", desc: "Nimble turquoise-and-white harbor runabout with wraparound screen and twin outboards." },
    { id: "sailboat",    name: "Coastal Sailboat", price: 600,  veh: "motorboat", desc: "Crisp white-and-teal sloop with cabin, stanchions, rigging, and billowing sails." },
    { id: "harboryacht", name: "Harbor Yacht",     price: 1000, veh: "motorboat", desc: "Tiered luxury cruiser with tinted salon windows, flybridge, railings, and swim platform." }
  ];

  /* Cached procedural CanvasTextures (compact 256px/512px for iPad 9th-gen memory headroom). */
  const texCache = {};
  function getTex(K, key, builder) {
    if (texCache[key]) return texCache[key];
    const tex = builder(K);
    texCache[key] = tex;
    return tex;
  }

  function makeClapboardTex(K) {
    return getTex(K, "clapboard", () => {
      const c = document.createElement("canvas");
      c.width = 256; c.height = 256;
      const g = c.getContext("2d");
      g.fillStyle = "#faf0dc";
      g.fillRect(0, 0, 256, 256);
      const boards = 10, bh = 256 / boards;
      for (let i = 0; i < boards; i++) {
        const y = i * bh;
        const grad = g.createLinearGradient(0, y, 0, y + bh);
        grad.addColorStop(0, "#fffaf0");
        grad.addColorStop(0.75, "#f4e6cc");
        grad.addColorStop(1, "#d8c3a0");
        g.fillStyle = grad;
        g.fillRect(0, y, 256, bh);
        g.fillStyle = "rgba(120,88,52,0.22)";
        g.fillRect(0, y + bh - 2.0, 256, 2.0);
        g.fillStyle = "rgba(255,255,252,0.55)";
        g.fillRect(0, y, 256, 1.5);
      }
      // Subtle painted woodgrain streaks
      g.strokeStyle = "rgba(150,115,72,0.06)";
      g.lineWidth = 1;
      for (let i = 0; i < 40; i++) {
        const yy = (i * 19.3) % 256;
        g.beginPath(); g.moveTo(0, yy); g.lineTo(256, yy + Math.sin(i) * 2); g.stroke();
      }
      const tex = new K.CanvasTex(c);
      tex.colorSpace = "srgb";
      if (tex.wrapS !== undefined) { tex.wrapS = 1000; tex.wrapT = 1000; }
      if (tex.repeat) tex.repeat.set(2, 1.4);
      return tex;
    });
  }

  function makeShingleTex(K) {
    return getTex(K, "shingles", () => {
      const c = document.createElement("canvas");
      c.width = 256; c.height = 256;
      const g = c.getContext("2d");
      // Turquoise standing-seam metal roof (Sketch 3)
      g.fillStyle = "#168d94";
      g.fillRect(0, 0, 256, 256);
      const panels = 8, pw = 256 / panels;
      const tones = ["#1ca7a8", "#17969b", "#22b3b3", "#199fa4"];
      for (let p = 0; p < panels; p++) {
        const x = p * pw;
        const pGrad = g.createLinearGradient(x, 0, x + pw, 0);
        pGrad.addColorStop(0.0, "#127c84");
        pGrad.addColorStop(0.14, tones[p % tones.length]);
        pGrad.addColorStop(0.84, tones[p % tones.length]);
        pGrad.addColorStop(1.0, "#0f6d76");
        g.fillStyle = pGrad;
        g.fillRect(x, 0, pw, 256);
        // Raised standing-seam rib + sunlight highlight
        g.fillStyle = "rgba(10,58,66,0.52)";
        g.fillRect(x, 0, 3.0, 256);
        g.fillStyle = "rgba(195,252,250,0.42)";
        g.fillRect(x + 3.0, 0, 2.0, 256);
      }
      // Subtle horizontal sheet overlap lines
      g.fillStyle = "rgba(8,48,56,0.18)";
      for (let y = 64; y < 256; y += 64) {
        g.fillRect(0, y, 256, 1.5);
      }
      const tex = new K.CanvasTex(c);
      tex.colorSpace = "srgb";
      if (tex.wrapS !== undefined) { tex.wrapS = 1000; tex.wrapT = 1000; }
      if (tex.repeat) tex.repeat.set(3, 2);
      return tex;
    });
  }

  function makeDeckTex(K) {
    return getTex(K, "deck", () => {
      const c = document.createElement("canvas");
      c.width = 256; c.height = 256;
      const g = c.getContext("2d");
      g.fillStyle = "#b57e4a";
      g.fillRect(0, 0, 256, 256);
      const planks = 8, ph = 256 / planks;
      const tones = ["#c58e58", "#b9804c", "#cd9862", "#ad7442"];
      for (let i = 0; i < planks; i++) {
        const y = i * ph;
        g.fillStyle = tones[i % tones.length];
        g.fillRect(0, y + 1, 256, ph - 2);
        g.fillStyle = "rgba(70,40,16,0.45)";
        g.fillRect(0, y + ph - 2, 256, 2);
        g.fillStyle = "rgba(255,232,195,0.22)";
        g.fillRect(0, y + 1, 256, 2);
        // Nail heads & board joint
        const jx = ((i * 89 + 40) % 210) + 20;
        g.fillStyle = "rgba(65,38,14,0.42)";
        g.fillRect(jx, y, 2, ph);
        g.fillStyle = "#4d331d";
        g.fillRect(jx - 6, y + 6, 3, 3);
        g.fillRect(jx - 6, y + ph - 9, 3, 3);
        g.fillRect(jx + 5, y + 6, 3, 3);
        g.fillRect(jx + 5, y + ph - 9, 3, 3);
      }
      const tex = new K.CanvasTex(c);
      tex.colorSpace = "srgb";
      if (tex.wrapS !== undefined) { tex.wrapS = 1000; tex.wrapT = 1000; }
      if (tex.repeat) tex.repeat.set(3, 3);
      return tex;
    });
  }

  function makeSandTex(K) {
    return getTex(K, "sand", () => {
      const c = document.createElement("canvas");
      c.width = 256; c.height = 256;
      const g = c.getContext("2d");
      g.fillStyle = "#f9ecc7";
      g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 24; i++) {
        const y = i * 11;
        g.strokeStyle = i % 2 ? "rgba(220,192,130,0.34)" : "rgba(255,252,238,0.5)";
        g.lineWidth = 4;
        g.beginPath();
        for (let x = 0; x <= 256; x += 16) {
          const yy = y + Math.sin((x / 256) * Math.PI * 4 + i * 0.7) * 3.5;
          if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
        }
        g.stroke();
      }
      for (let i = 0; i < 180; i++) {
        const sx = (i * 53) % 256, sy = (i * 97) % 256;
        g.fillStyle = i % 3 ? "rgba(210,175,112,0.32)" : "rgba(255,255,255,0.6)";
        g.fillRect(sx, sy, 2, 2);
      }
      const tex = new K.CanvasTex(c);
      tex.colorSpace = "srgb";
      if (tex.wrapS !== undefined) { tex.wrapS = 1000; tex.wrapT = 1000; }
      if (tex.repeat) tex.repeat.set(4, 4);
      return tex;
    });
  }

  function makeLagoonTex(K) {
    return getTex(K, "lagoon", () => {
      const c = document.createElement("canvas");
      c.width = 512; c.height = 512;
      const g = c.getContext("2d");
      const grad = g.createRadialGradient(256, 256, 18, 256, 256, 252);
      grad.addColorStop(0.0, "#4ce4ea");
      grad.addColorStop(0.34, "#1cc2d6");
      grad.addColorStop(0.68, "#108db8");
      grad.addColorStop(0.88, "#0c6a9c");
      grad.addColorStop(1.0, "#0a5182");
      g.fillStyle = grad;
      g.fillRect(0, 0, 512, 512);
      // Soft caustic sparkle rings
      g.strokeStyle = "rgba(255,255,255,0.22)";
      g.lineWidth = 2.5;
      for (let i = 0; i < 36; i++) {
        const a = (i * 2.39996);
        const r = 35 + ((i * 57) % 180);
        const cx = 256 + Math.cos(a) * r;
        const cy = 256 + Math.sin(a) * r;
        g.beginPath();
        g.ellipse(cx, cy, 12 + (i % 10), 6 + (i % 6), a, 0, Math.PI * 2);
        g.stroke();
      }
      // Crisp outer shoreline foam ring hint
      g.strokeStyle = "rgba(240,255,255,0.65)";
      g.lineWidth = 10;
      g.beginPath();
      g.arc(256, 256, 240, 0, Math.PI * 2);
      g.stroke();
      const tex = new K.CanvasTex(c);
      tex.colorSpace = "srgb";
      return tex;
    });
  }

  function makePoolTileTex(K) {
    return getTex(K, "pooltile", () => {
      const c = document.createElement("canvas");
      c.width = 256; c.height = 256;
      const g = c.getContext("2d");
      g.fillStyle = "#12b8d4";
      g.fillRect(0, 0, 256, 256);
      const n = 8, sz = 256 / n;
      const cols = ["#26d9ee", "#1ecce3", "#38e2f5", "#17bed6"];
      for (let r = 0; r < n; r++) {
        for (let col = 0; col < n; col++) {
          g.fillStyle = cols[(r * 5 + col * 3) % cols.length];
          g.fillRect(col * sz + 2, r * sz + 2, sz - 4, sz - 4);
        }
      }
      g.strokeStyle = "rgba(255,255,255,0.35)";
      g.lineWidth = 2;
      for (let i = 0; i < 16; i++) {
        g.beginPath();
        g.arc((i * 73) % 256, (i * 119) % 256, 12 + (i % 8), 0, Math.PI * 2);
        g.stroke();
      }
      const tex = new K.CanvasTex(c);
      tex.colorSpace = "srgb";
      if (tex.wrapS !== undefined) { tex.wrapS = 1000; tex.wrapT = 1000; }
      if (tex.repeat) tex.repeat.set(2, 1.5);
      return tex;
    });
  }

  function makeSignTex(K, title, sub, accent) {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 192;
    const g = c.getContext("2d");
    g.fillStyle = "#fff9e6";
    g.fillRect(0, 0, 512, 192);
    g.strokeStyle = accent || "#1b89a3";
    g.lineWidth = 14;
    g.strokeRect(8, 8, 496, 176);
    g.fillStyle = accent || "#1b89a3";
    g.fillRect(20, 20, 472, 14);
    g.fillStyle = "#163847";
    g.font = "bold 46px system-ui, -apple-system, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(title, 256, 82);
    g.fillStyle = "#115e70";
    g.font = "bold 32px system-ui, -apple-system, sans-serif";
    g.fillText(sub, 256, 138);
    // Flanking gold anchor icons for crisp nautical contrast
    const drawAnchor = (ax, ay) => {
      g.save();
      g.translate(ax, ay);
      g.strokeStyle = "#d4a23c";
      g.lineWidth = 3.5;
      g.lineCap = "round";
      g.beginPath(); g.arc(0, -10, 4.5, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.moveTo(0, -5); g.lineTo(0, 12); g.stroke();
      g.beginPath(); g.moveTo(-7, -1); g.lineTo(7, -1); g.stroke();
      g.beginPath(); g.arc(0, 4, 9.5, Math.PI * 0.15, Math.PI * 0.85); g.stroke();
      g.restore();
    };
    drawAnchor(64, 137);
    drawAnchor(448, 137);
    const tex = new K.CanvasTex(c);
    tex.colorSpace = "srgb";
    return tex;
  }

  /* Lightweight vertex-colored geometry batcher (1 draw call per sub-assembly). */
  function createBatch(K) {
    const pos = [], norm = [], col = [], uv = [], idx = [];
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
      const uAttr = geo.attributes.uv;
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
        uv.push(uAttr ? uAttr.getX(i) : 0, uAttr ? uAttr.getY(i) : 0);
      }
      if (geo.index) {
        const gIdx = geo.index;
        for (let i = 0; i < gIdx.count; i++) idx.push(vOff + gIdx.getX(i));
      } else {
        for (let i = 0; i < count; i++) idx.push(vOff + i);
      }
      vOff += count;
    }

    if (!createBatch._cache) {
      createBatch._cache = {
        box: new K.Box(1, 1, 1),
        cyl: new K.Cyl(1, 1, 1, 6),
        cylThin: new K.Cyl(1, 1, 1, 5),
        cylSmooth: new K.Cyl(1, 1, 1, 8),
        cone: new K.Cone(1, 1, 6),
        sph: new K.Sphere(1, 6, 4),
        sphHi: new K.Sphere(1, 8, 5),
        sphSmooth: new K.Sphere(1, 8, 5),
        tor: new K.Torus(1, 0.22, 5, 8),
        torSmooth: new K.Torus(1, 0.22, 6, 14),
        torThin: new K.Torus(1, 0.14, 5, 12)
      };
    }
    const baseBox = createBatch._cache.box;
    const baseCyl = createBatch._cache.cyl;
    const baseCylThin = createBatch._cache.cylThin;
    const baseCone = createBatch._cache.cone;
    const baseSph = createBatch._cache.sph;
    const baseSphHi = createBatch._cache.sphHi;
    const baseTor = createBatch._cache.tor;

    return {
      box(hex, x, y, z, sx, sy, sz, rx, ry, rz) { addGeo(baseBox, hex, x, y, z, rx, ry, rz, sx, sy, sz); return this; },
      cyl(hex, x, y, z, r, h, rx, ry, rz) { addGeo(r <= 0.12 ? baseCylThin : baseCyl, hex, x, y, z, rx, ry, rz, r, h, r); return this; },
      cone(hex, x, y, z, r, h, rx, ry, rz) { addGeo(baseCone, hex, x, y, z, rx, ry, rz, r, h, r); return this; },
      sph(hex, x, y, z, rxS, ryS, rzS) {
        const sy = ryS == null ? rxS : ryS, sz = rzS == null ? rxS : rzS;
        addGeo(Math.max(rxS, sy, sz) >= 0.75 ? baseSphHi : baseSph, hex, x, y, z, 0, 0, 0, rxS, sy, sz);
        return this;
      },
      torus(hex, x, y, z, r, rx, ry, rz) { addGeo(baseTor, hex, x, y, z, rx, ry, rz, r, r, r); return this; },
      cylSmooth(hex, x, y, z, r, h, rx, ry, rz) { addGeo(createBatch._cache.cylSmooth, hex, x, y, z, rx, ry, rz, r, h, r); return this; },
      sphSmooth(hex, x, y, z, rxS, ryS, rzS) {
        const sy = ryS == null ? rxS : ryS, sz = rzS == null ? rxS : rzS;
        addGeo(createBatch._cache.sphSmooth, hex, x, y, z, 0, 0, 0, rxS, sy, sz);
        return this;
      },
      torusSmooth(hex, x, y, z, r, rx, ry, rz, thin) {
        addGeo(thin ? createBatch._cache.torThin : createBatch._cache.torSmooth, hex, x, y, z, rx, ry, rz, r, r, r);
        return this;
      },
      rawArcBand(hex, ptFn, r, y, h, thick, segs, aStart, aEnd) {
        tmpCol.set(hex);
        const halfH = h * 0.5, halfT = thick * 0.5;
        const base = vOff;
        for (let i = 0; i <= segs; i++) {
          const a = aStart + (i / segs) * (aEnd - aStart);
          const [cx, cz] = ptFn(a, r);
          const nx = Math.cos(a), nz = Math.sin(a);
          const ix = cx - nx * halfT, iz = cz - nz * halfT;
          const ox = cx + nx * halfT, oz = cz + nz * halfT;
          // 4 vertices per cross-section: outer-bot, outer-top, inner-top, inner-bot
          pos.push(ox, y - halfH, oz, ox, y + halfH, oz, ix, y + halfH, iz, ix, y - halfH, iz);
          norm.push(nx, -0.18, nz, nx, 0.25, nz, -nx, 0.25, -nz, -nx, -0.18, -nz);
          for (let k = 0; k < 4; k++) { col.push(tmpCol.r, tmpCol.g, tmpCol.b); uv.push(i / segs, k / 3); }
        }
        for (let i = 0; i < segs; i++) {
          const s = base + i * 4, n = s + 4;
          // outer face
          idx.push(s, s + 1, n, s + 1, n + 1, n);
          // top cap
          idx.push(s + 1, s + 2, n + 1, s + 2, n + 2, n + 1);
          // inner face
          idx.push(s + 2, s + 3, n + 2, s + 3, n + 3, n + 2);
          // bottom cap
          idx.push(s + 3, s, n + 3, s, n, n + 3);
        }
        // start & end caps
        const e = base + segs * 4;
        idx.push(base, base + 3, base + 1, base + 1, base + 3, base + 2);
        idx.push(e, e + 1, e + 3, e + 1, e + 2, e + 3);
        vOff += (segs + 1) * 4;
        return this;
      },
      torusArc(hex, cx, cy, cz, R, rTube, aStart, aEnd, segs, tubeSegs, yaw) {
        tmpCol.set(hex);
        const cyaw = Math.cos(yaw || 0), syaw = Math.sin(yaw || 0);
        const base = vOff;
        for (let i = 0; i <= segs; i++) {
          const u = aStart + (i / segs) * (aEnd - aStart);
          const cu = Math.cos(u), su = Math.sin(u);
          for (let j = 0; j <= tubeSegs; j++) {
            const v = (j / tubeSegs) * Math.PI * 2;
            const cv = Math.cos(v), sv = Math.sin(v);
            const ly = (R + rTube * cv) * su;
            const lz = (R + rTube * cv) * cu;
            const lx = rTube * sv;
            const wx = cx + lx * cyaw + lz * syaw;
            const wz = cz - lx * syaw + lz * cyaw;
            pos.push(wx, cy + ly, wz);
            const ny = cv * su, nz = cv * cu, nx = sv;
            const wnx = nx * cyaw + nz * syaw;
            const wnz = -nx * syaw + nz * cyaw;
            norm.push(wnx, ny, wnz);
            col.push(tmpCol.r, tmpCol.g, tmpCol.b);
            uv.push(i / segs, j / tubeSegs);
          }
        }
        const stride = tubeSegs + 1;
        for (let i = 0; i < segs; i++) {
          for (let j = 0; j < tubeSegs; j++) {
            const a = base + i * stride + j;
            const b1 = a + stride;
            idx.push(a, b1, a + 1, b1, b1 + 1, a + 1);
          }
        }
        vOff += (segs + 1) * stride;
        return this;
      },
      taperCyl(hex, x, y, z, rTop, rBot, h, segs, rx, ry, rz) {
        tmpCol.set(hex);
        const halfH = h * 0.5;
        const base = vOff;
        const slope = (rBot - rTop) / (h || 1);
        const nLen = Math.hypot(1, slope) || 1;
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          const pTop = rotXYZ(ca * rTop, halfH, sa * rTop, rx, ry, rz);
          const pBot = rotXYZ(ca * rBot, -halfH, sa * rBot, rx, ry, rz);
          const nR = rotXYZ(ca / nLen, slope / nLen, sa / nLen, rx, ry, rz);
          pos.push(pTop[0] + x, pTop[1] + y, pTop[2] + z, pBot[0] + x, pBot[1] + y, pBot[2] + z);
          norm.push(nR[0], nR[1], nR[2], nR[0], nR[1], nR[2]);
          col.push(tmpCol.r, tmpCol.g, tmpCol.b, tmpCol.r, tmpCol.g, tmpCol.b);
          uv.push(i / segs, 1, i / segs, 0);
        }
        for (let i = 0; i < segs; i++) {
          const s = base + i * 2;
          idx.push(s, s + 1, s + 2, s + 1, s + 3, s + 2);
        }
        vOff += (segs + 1) * 2;
        return this;
      },
      build(matOpts) {
        const g = new K.Geo();
        g.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
        g.setAttribute("normal", new K.Attr(new Float32Array(norm), 3));
        g.setAttribute("color", new K.Attr(new Float32Array(col), 3));
        g.setAttribute("uv", new K.Attr(new Float32Array(uv), 2));
        g.setIndex(idx);
        g.computeBoundingSphere();
        const mat = new K.Standard(Object.assign({
          vertexColors: true,
          roughness: 0.65,
          metalness: 0.08
        }, matOpts || {}));
        const m = new K.Mesh(g, mat);
        m.name = "lodge-arch-batch";
        m.castShadow = true;
        m.receiveShadow = true;
        return m;
      }
    };
  }

  function ensureState(s) {
    if (!s.lodge || typeof s.lodge !== "object" || Array.isArray(s.lodge)) s.lodge = {};
    if (!s.lodge.parts || typeof s.lodge.parts !== "object" || Array.isArray(s.lodge.parts)) s.lodge.parts = {};
    if (!s.lodge.boats || typeof s.lodge.boats !== "object" || Array.isArray(s.lodge.boats)) s.lodge.boats = {};
    if (typeof s.lodge.activeBoat !== "string") s.lodge.activeBoat = "";
    if (!s.lodge.docked) s.lodge.docked = 0;
    return s.lodge;
  }

  /* Lush curved N64/Pixar palm tree with ringed trunk, coconut cluster & arched fronds. */
  function addN64Palm(b, px, py, pz, h, leanAngle, ringOut) {
    const segs = 6;
    let cx = px, cy = py, cz = pz;
    const lx = Math.cos(leanAngle || 0.4), lz = Math.sin(leanAngle || 0.4);
    for (let i = 0; i < segs; i++) {
      const t = (i + 0.5) / segs;
      const r = 0.27 - t * 0.11;
      const segH = (h / segs) + 0.08;
      const nx = px + lx * (t * t * 1.15);
      const nz = pz + lz * (t * t * 1.15);
      const ny = py + t * h;
      b.cyl(i % 2 === 0 ? "#9c6839" : "#80522a", nx, ny, nz, r, segH, lz * 0.16 * t, 0, -lx * 0.16 * t);
      // Distinct bark ring collar (instanced when ringOut provided)
      if (ringOut) ringOut.push({ x: nx, y: ny - segH * 0.35, z: nz, r: r * 0.94 });
      else b.torus("#6c4220", nx, ny - segH * 0.35, nz, r * 0.94, Math.PI / 2, 0, 0);
      cx = nx; cy = ny; cz = nz;
    }
    const topY = py + h + 0.06;
    // Cluster of 4 coconuts
    for (let c = 0; c < 4; c++) {
      const ca = (c / 4) * Math.PI * 2 + 0.3;
      b.sph("#5d3c22", cx + Math.cos(ca) * 0.23, topY - 0.12, cz + Math.sin(ca) * 0.23, 0.17, 0.19, 0.17);
    }
    // 8 lush two-segment arching palm fronds
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + (leanAngle || 0);
      const dx = Math.cos(a), dz = Math.sin(a);
      const col1 = k % 2 ? "#3aad4c" : "#2f9440";
      const col2 = k % 2 ? "#54c960" : "#3fa84e";
      b.box(col1, cx + dx * 0.88, topY + 0.24, cz + dz * 0.88, 1.55, 0.12, 0.56, 0, -a, -0.22)
       .box(col2, cx + dx * 2.02, topY - 0.18, cz + dz * 2.02, 1.35, 0.09, 0.4, 0, -a, 0.44);
    }
  }

  /* Lush flower box with rounded planter, foliage mounds & multi-petal blooms. */
  function addFlowerBox(b, x, y, z, w, ry, smooth) {
    const c = Math.cos(ry || 0), s = Math.sin(ry || 0);
    const p = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    const sp = b.sph.bind(b);
    b.box("#ffffff", x, y, z, w, 0.36, 0.44, 0, ry, 0)
     .box("#6d4c2f", x, y + 0.14, z, w - 0.08, 0.1, 0.34, 0, ry, 0);
    if (smooth) {
      b.box("#e9e3d5", x, y + 0.19, z, w + 0.08, 0.05, 0.50, 0, ry, 0);
      [-w * 0.34, w * 0.34].forEach((ox) => {
        const [bx, bz] = p(ox, -0.06);
        b.box("#d8b989", bx, y - 0.21, bz, 0.10, 0.14, 0.26, 0, ry, 0);
      });
    }
    const cols = ["#ff5c8a", "#ffd54a", "#ba68c8", "#ff8a65", "#ff4081"];
    for (let i = -2; i <= 2; i++) {
      const [fx, fz] = p(i * (w * 0.18), 0);
      sp(i % 2 ? "#43a047" : "#66bb6a", fx, y + 0.28, fz, 0.18, 0.15, 0.18);
      sp(cols[(i + 5) % cols.length], fx, y + 0.42, fz, 0.11, 0.09, 0.11);
      sp("#fff59d", fx, y + 0.46, fz, 0.045);
    }
  }

  /* Ornate spoked porthole with brass/white bezel, mullions, warm glowing glass & optional louvered shutters. */
  function addPorthole(b, x, y, z, r, ry, smooth, shutters) {
    const c = Math.cos(ry || 0), s = Math.sin(ry || 0);
    const [gx, gz] = [x + s * 0.02, z + c * 0.02];
    const tor = smooth && b.torusSmooth ? b.torusSmooth.bind(b) : b.torus.bind(b);
    const cy = smooth && b.cylSmooth ? b.cylSmooth.bind(b) : b.cyl.bind(b);
    const sp = smooth && b.sphSmooth ? b.sphSmooth.bind(b) : b.sph.bind(b);
    tor("#ffffff", x, y, z, r, 0, ry, 0, true);
    tor("#d4a23c", gx, y, gz, r * 0.88, 0, ry, 0, true);
    cy("#ffdfa0", x, y, z, r * 0.84, 0.06, Math.PI / 2, ry, 0);
    // Spoked mullions
    for (let i = 0; i < 4; i++) {
      b.box("#1c7d96", gx, y, gz, r * 1.65, 0.055, 0.055, 0, ry, (i * Math.PI) / 4);
    }
    sp("#d4a23c", gx + s * 0.025, y, gz + c * 0.025, r * 0.15);
    if (shutters) {
      [-1, 1].forEach((side) => {
        const off = side * (r + 0.34);
        const sx = x + off * c + s * 0.03;
        const sz = z - off * s + c * 0.03;
        b.box("#1c7d96", sx, y, sz, 0.36, r * 1.72, 0.07, 0, ry, 0);
        for (let k = -2; k <= 2; k++) {
          b.box("#2899b5", sx + s * 0.035, y + k * (r * 0.28), sz + c * 0.035, 0.28, 0.05, 0.04, 0.24, ry, 0);
        }
        b.box("#ffffff", sx, y + r * 0.88, sz, 0.39, 0.05, 0.09, 0, ry, 0)
         .box("#ffffff", sx, y - r * 0.88, sz, 0.39, 0.05, 0.09, 0, ry, 0);
      });
    }
  }

  /* Brass lantern with warm glowing globe, cap & optional cage bars (glowBatch for sunset warmth). */
  function addLantern(b, x, y, z, glowBatch, smooth) {
    const cy = smooth && b.cylSmooth ? b.cylSmooth.bind(b) : b.cyl.bind(b);
    const sp = smooth && b.sphSmooth ? b.sphSmooth.bind(b) : b.sph.bind(b);
    cy("#2c3e50", x, y + 0.28, z, 0.08, 0.08);
    b.cone("#d4a23c", x, y + 0.34, z, 0.18, 0.16);
    cy("#d4a23c", x, y - 0.08, z, 0.14, 0.05);
    if (smooth) {
      b.box("#a87d24", x + 0.11, y + 0.10, z, 0.025, 0.34, 0.025)
       .box("#a87d24", x - 0.11, y + 0.10, z, 0.025, 0.34, 0.025);
    }
    (glowBatch ? glowBatch.sph.bind(glowBatch) : b.sph.bind(b))("#fff3a1", x, y + 0.12, z, 0.15, 0.19, 0.15);
  }

  /* Genuinely detailed multi-part boat rigs (Runabout, Sailboat, Harbor Yacht). */
  function buildBoatRig(K, boatId) {
    const g = new K.Group();
    const b = createBatch(K);

    if (boatId === "sailboat") {
      // Curved white-and-teal hull with crimson boot stripe & teak cockpit sole
      b.box("#ffffff", 0, 0.22, -0.2, 1.88, 0.56, 3.6)
       .sph("#ffffff", 0, 0.22, 1.65, 0.94, 0.28, 1.45)
       .box("#0f3d5e", 0, 0.02, -0.2, 1.92, 0.16, 3.66)
       .box("#e53935", 0, 0.42, -0.2, 1.94, 0.07, 3.66)
       .box("#1e8ca6", 0, 0.5, -0.2, 1.72, 0.1, 3.45)
       // Teak cockpit & steering pedestal
       .box("#b8844c", 0, 0.54, -1.0, 1.15, 0.12, 1.35)
       .cyl("#ffffff", 0, 0.85, -1.25, 0.08, 0.58)
       .torus("#d4a23c", 0, 1.14, -1.16, 0.18, 0.4, 0, 0)
       // Cabin trunk with tinted portlights & hatch
       .box("#fffdf7", 0, 0.78, 0.45, 1.24, 0.46, 1.65)
       .box("#1e8ca6", 0, 1.02, 0.45, 1.28, 0.07, 1.7)
       .box("#26c6da", 0.63, 0.82, 0.55, 0.05, 0.18, 0.55)
       .box("#26c6da", -0.63, 0.82, 0.55, 0.05, 0.18, 0.55)
       .box("#26c6da", 0.63, 0.82, -0.1, 0.05, 0.18, 0.35)
       .box("#26c6da", -0.63, 0.82, -0.1, 0.05, 0.18, 0.35)
       // Bow pulpit & side stanchion railings
       .cyl("#d8e4ea", 0.78, 0.72, 1.25, 0.03, 0.42)
       .cyl("#d8e4ea", -0.78, 0.72, 1.25, 0.03, 0.42)
       .cyl("#d8e4ea", 0.82, 0.72, 0.1, 0.03, 0.42)
       .cyl("#d8e4ea", -0.82, 0.72, 0.1, 0.03, 0.42)
       .cyl("#d8e4ea", 0.82, 0.72, -1.05, 0.03, 0.42)
       .cyl("#d8e4ea", -0.82, 0.72, -1.05, 0.03, 0.42)
       .box("#eef5f8", 0.8, 0.92, 0.1, 0.04, 0.04, 2.35)
       .box("#eef5f8", -0.8, 0.92, 0.1, 0.04, 0.04, 2.35)
       // Rudder
       .box("#1e8ca6", 0, -0.14, -2.02, 0.12, 0.58, 0.52)
       // Tall tapered wooden mast, spreaders & boom
       .cyl("#7d5029", 0, 2.75, 0.32, 0.085, 4.9)
       .box("#d8e4ea", 0, 3.2, 0.32, 1.25, 0.05, 0.05)
       .cyl("#8d5a2b", 0, 1.15, -0.85, 0.055, 2.45, Math.PI / 2, 0, 0)
       // Rigging stays (forestay, backstay & shrouds)
       .cyl("#cfd8dc", 0, 2.65, 1.55, 0.018, 4.8, -0.49, 0, 0)
       .cyl("#cfd8dc", 0, 2.65, -0.85, 0.018, 4.9, 0.46, 0, 0)
       .cyl("#cfd8dc", 0.48, 2.55, 0.32, 0.018, 4.4, 0, 0, -0.16)
       .cyl("#cfd8dc", -0.48, 2.55, 0.32, 0.018, 4.4, 0, 0, 0.16)
       // Billowing curved mainsail panels + teal & coral reef stripes
       .box("#fffaf0", 0.12, 1.6, -0.68, 0.06, 0.92, 2.05, 0, -0.09, 0.08)
       .box("#1e8ca6", 0.14, 1.95, -0.58, 0.07, 0.16, 1.82, 0, -0.09, 0.09)
       .box("#fffaf0", 0.15, 2.45, -0.45, 0.06, 0.95, 1.48, 0, -0.09, 0.1)
       .box("#ff7043", 0.14, 2.85, -0.35, 0.07, 0.14, 1.24, 0, -0.09, 0.09)
       .box("#fffaf0", 0.12, 3.3, -0.25, 0.06, 0.9, 0.92, 0, -0.08, 0.08)
       .box("#fffaf0", 0.07, 4.05, -0.05, 0.05, 0.75, 0.46, 0, -0.05, 0.05)
       // Foresail jib
       .box("#fffdf5", -0.08, 2.05, 1.18, 0.05, 2.15, 1.05, 0.36, 0.1, -0.06)
       // Brass finial, bow anchor roller & nav lights (wind pennant added as animated child)
       .sph("#ffca28", 0, 5.25, 0.32, 0.1)
       .box("#b0bec5", 0, 0.48, 2.95, 0.18, 0.1, 0.42)
       .sph("#ff5252", -0.84, 0.62, 1.35, 0.06)
       .sph("#66bb6a", 0.84, 0.62, 1.35, 0.06)
       .sph("#fff8e1", 0, 0.72, -1.96, 0.06);
    } else if (boatId === "harboryacht") {
      // Sleek multi-deck luxury Harbor Yacht with swim platform, tinted wraparound glass & flybridge
      b.box("#ffffff", 0, 0.24, -0.15, 2.35, 0.72, 4.9)
       .sph("#ffffff", 0, 0.24, 2.25, 1.18, 0.36, 1.65)
       .box("#114b78", 0, -0.02, -0.15, 2.4, 0.24, 4.94)
       .box("#d4a23c", 0, 0.56, -0.15, 2.42, 0.06, 4.96)
       // Aft teak swim platform + boarding ladder
       .box("#b8844c", 0, 0.08, -2.95, 2.05, 0.14, 0.82)
       .cyl("#d8e4ea", 0.55, 0.02, -3.32, 0.03, 0.55)
       .cyl("#d8e4ea", -0.55, 0.02, -3.32, 0.03, 0.55)
       // Hull portlights
       .cyl("#29b6f6", 1.19, 0.32, 0.9, 0.12, 0.04, 0, 0, Math.PI / 2)
       .cyl("#29b6f6", -1.19, 0.32, 0.9, 0.12, 0.04, 0, 0, Math.PI / 2)
       .cyl("#29b6f6", 1.19, 0.32, -0.2, 0.12, 0.04, 0, 0, Math.PI / 2)
       .cyl("#29b6f6", -1.19, 0.32, -0.2, 0.12, 0.04, 0, 0, Math.PI / 2)
       // Foredeck sunpad cushion
       .box("#26c6da", 0, 0.64, 1.95, 1.32, 0.14, 1.15)
       .box("#fff8e1", 0, 0.68, 2.4, 1.15, 0.12, 0.28)
       // Main salon deckhouse with tinted wraparound windows
       .box("#ffffff", 0, 0.92, -0.35, 1.88, 0.72, 2.95)
       .box("#1a5276", 0, 0.96, 1.14, 1.68, 0.42, 0.08, -0.24, 0, 0)
       .box("#29b6f6", 0.95, 0.96, -0.15, 0.06, 0.34, 2.15)
       .box("#29b6f6", -0.95, 0.96, -0.15, 0.06, 0.34, 2.15)
       .box("#1a5276", 0, 0.96, -1.84, 1.5, 0.36, 0.06)
       // Upper flybridge deck, helm windscreen, radar arch & seats
       .box("#ffffff", 0, 1.34, -0.45, 1.58, 0.16, 2.15)
       .box("#1e8ca6", 0, 1.48, -0.38, 1.42, 0.16, 1.85)
       .box("#29b6f6", 0, 1.64, 0.45, 1.24, 0.24, 0.08, -0.3, 0, 0)
       .box("#fff8e1", 0.38, 1.6, -0.45, 0.42, 0.26, 0.42)
       .box("#fff8e1", -0.38, 1.6, -0.45, 0.42, 0.26, 0.42)
       // Radar arch & glowing masthead dome
       .torus("#ffffff", 0, 1.86, -0.95, 0.68, 0, 0, 0)
       .sph("#eef5f8", 0, 2.55, -0.95, 0.22, 0.12, 0.22)
       .cyl("#d4a23c", 0, 2.8, -0.95, 0.045, 0.45)
       .sph("#ffe082", 0, 3.05, -0.95, 0.09)
       // Chrome bow & side stanchion rails
       .cyl("#dfe8ec", 0.96, 0.86, 1.75, 0.03, 0.48)
       .cyl("#dfe8ec", -0.96, 0.86, 1.75, 0.03, 0.48)
       .cyl("#dfe8ec", 1.08, 0.86, 0.4, 0.03, 0.48)
       .cyl("#dfe8ec", -1.08, 0.86, 0.4, 0.03, 0.48)
       .cyl("#dfe8ec", 1.08, 0.86, -1.2, 0.03, 0.48)
       .cyl("#dfe8ec", -1.08, 0.86, -1.2, 0.03, 0.48)
       .box("#f0f7fa", 1.04, 1.08, 0.3, 0.04, 0.04, 3.1)
       .box("#f0f7fa", -1.04, 1.08, 0.3, 0.04, 0.04, 3.1)
       // Bow anchor roller & port/starboard/stern nav lights
       .box("#cfd8dc", 0, 0.6, 3.72, 0.22, 0.1, 0.45)
       .sph("#ff5252", -1.08, 1.02, 1.55, 0.07)
       .sph("#66bb6a", 1.08, 1.02, 1.55, 0.07)
       .sph("#fff8e1", 0, 1.32, -1.92, 0.07);
    } else {
      // Nimble multi-part Lagoon Runabout with curved bow, chrome screen, seats & twin outboards
      b.box("#1ecce3", 0, 0.14, -0.1, 1.62, 0.48, 3.15)
       .sph("#1ecce3", 0, 0.14, 1.45, 0.82, 0.25, 1.1)
       .box("#ffffff", 0, 0.34, -0.1, 1.66, 0.08, 3.18)
       .box("#0f5670", 0, -0.04, -0.1, 1.66, 0.14, 3.18)
       // Teak interior floor & padded cream/gold seating
       .box("#b8844c", 0, 0.4, -0.22, 1.24, 0.08, 2.25)
       .box("#fff8e1", 0.34, 0.56, -0.05, 0.44, 0.3, 0.44)
       .box("#fff8e1", -0.34, 0.56, -0.05, 0.44, 0.3, 0.44)
       .box("#ffca28", 0, 0.54, -0.95, 1.16, 0.24, 0.58)
       // Wraparound tinted windshield with white frame
       .box("#29b6f6", 0, 0.68, 0.42, 1.26, 0.34, 0.09, -0.36, 0, 0)
       .box("#29b6f6", 0.64, 0.66, 0.08, 0.07, 0.3, 0.72)
       .box("#29b6f6", -0.64, 0.66, 0.08, 0.07, 0.3, 0.72)
       .box("#ffffff", 0, 0.84, 0.36, 1.32, 0.05, 0.08)
       // Twin outboard motor cowlings
       .box("#263238", 0.34, 0.34, -1.78, 0.32, 0.48, 0.42)
       .box("#263238", -0.34, 0.34, -1.78, 0.32, 0.48, 0.42)
       .box("#ffffff", 0.34, 0.52, -1.78, 0.34, 0.14, 0.44)
       .box("#ffffff", -0.34, 0.52, -1.78, 0.34, 0.14, 0.44)
       // Port/starboard bow nav lights
       .sph("#ff5252", -0.78, 0.46, 1.25, 0.055)
       .sph("#66bb6a", 0.78, 0.46, 1.25, 0.055);
    }

    g.add(b.build({ roughness: 0.42, metalness: 0.16 }));
    if (boatId === "sailboat") {
      const penGrp = new K.Group();
      penGrp.name = "hl-sailboat-pennant";
      penGrp.position.set(0, 5.1, 0.32);
      const penGeo = new K.Cone(0.15, 0.85, 6);
      const penMat = new K.Standard({ color: 0xe53935, roughness: 0.55, metalness: 0.08 });
      const penMesh = new K.Mesh(penGeo, penMat);
      penMesh.position.set(0.4, 0, 0);
      penMesh.rotation.z = -Math.PI / 2;
      penMesh.castShadow = false;
      penGrp.add(penMesh);
      g.add(penGrp);
      g.userData.pennant = penGrp;
    }
    return g;
  }

  function install() {
    const CA = root.CaptainAdventure;
    if (!CA || !CA.scene || !CA.isl || !CA.gfxKit) return;
    if (root.HarborLodge && root.HarborLodge._installed) return;

    const K = CA.gfxKit;
    /* Sited on a dedicated empty outer island ("Harbor Isle", id: "harbor") in the open West sector
     * (190 deg, r = 322 m -> cx = -317.1, cz = -55.9, R = 20.0 m).
     * Clearances: Pirate Point 226.1 m, Parrot Palms 237.8 m, Home Harbor 322.0 m, Sandbar 476.9 m.
     * Kept outside CA.isl.L so the 3/3 Island Explorer secret count and Parrot Palms stay untouched. */
    const ISLE_ANG = (190 * Math.PI) / 180;
    const ISLE_DIST = 322.0;
    const ISLE_R = 20.0;
    const ISLE_CX = Math.cos(ISLE_ANG) * ISLE_DIST;
    const ISLE_CZ = Math.sin(ISLE_ANG) * ISLE_DIST;
    const island = {
      id: "harbor",
      emoji: "\u{1F3DD}\uFE0F",
      name: "Harbor Isle",
      cx: ISLE_CX,
      cz: ISLE_CZ,
      R: ISLE_R,
      yaw: Math.atan2(-ISLE_CX, -ISLE_CZ),
      _harborLodgeIsland: true
    };

    ensureState(CA.state());

    const inward = new K.Vector3(-island.cx, 0, -island.cz).normalize();
    const right = new K.Vector3(inward.z, 0, -inward.x);
    const lodgeYaw = Math.atan2(inward.x, inward.z);

    function W(fw, rt, y) {
      return new K.Vector3(
        island.cx + inward.x * fw + right.x * rt,
        y || 0,
        island.cz + inward.z * fw + right.z * rt
      );
    }

    function gy(fw, rt) {
      const p = W(fw, rt, 0);
      return CA.groundAt ? CA.groundAt(p.x, p.z) : 0.2;
    }

    const sunsetGlowMat = new K.Standard({
      vertexColors: true,
      roughness: 0.35,
      metalness: 0.05,
      emissive: 0xffb74d,
      emissiveIntensity: 0.28
    });
    function buildGlow(glowBatch, parent, name) {
      const m = glowBatch.build();
      m.material = sunsetGlowMat;
      m.name = name || "lodge-glow-batch";
      m.castShadow = false;
      m.receiveShadow = false;
      parent.add(m);
      return m;
    }

    const rootGrp = new K.Group();
    rootGrp.name = "harbor-lodge-root";
    rootGrp.position.set(island.cx, 0, island.cz);
    rootGrp.rotation.y = lodgeYaw;
    CA.scene.add(rootGrp);

    // Sculpted dedicated empty Harbor Isle ground (1 draw call) matching outer-island aesthetic
    function isleGroundLocal(lx, lz) {
      const d = Math.hypot(lx, lz);
      const tSand = Math.max(0, Math.min(1, (d - (ISLE_R - 8.0)) / 7.5));
      const smoothSand = tSand * tSand * (3 - 2 * tSand);
      const tEdge = Math.max(0, Math.min(1, (d - (ISLE_R - 2.6)) / 9.2));
      const smoothEdge = tEdge * tEdge * (3 - 2 * tEdge);
      const hill = Math.max(0, 0.52 + 0.28 * Math.sin(lx * 0.16) * Math.cos(lz * 0.15) + 0.14 * Math.sin((lx - lz) * 0.22));
      return 0.16 + (1 - smoothSand) * hill * 1.15 - smoothEdge * 1.45;
    }
    function isleGroundWorld(wx, wz) {
      const dx = wx - island.cx, dz = wz - island.cz;
      if (Math.hypot(dx, dz) > ISLE_R + 9.0) return null;
      const lx = dx * right.x + dz * right.z;
      const lz = dx * inward.x + dz * inward.z;
      return Math.max(isleGroundLocal(lx, lz), -0.2);
    }
    // Chain cleanly onto window.__outlyingGround so CA.groundAt() returns Harbor Isle height
    if (typeof window !== "undefined") {
      const prevOutlying = window.__outlyingGround;
      window.__outlyingGround = function (x, z) {
        const h = isleGroundWorld(x, z);
        if (h != null) return h;
        return typeof prevOutlying === "function" ? prevOutlying(x, z) : null;
      };
    }
    // Build vertex-colored Harbor Isle mesh (1 draw call, shared with lodWrap so shoreline never pops)
    const isleMesh = (function () {
      const rings = 18, segs = 40, maxR = ISLE_R + 6.0;
      const pos = [0, isleGroundLocal(0, 0), 0];
      const col = [];
      const idx = [];
      const cGrass1 = new K.Color("#6fbf55");
      const cGrass2 = new K.Color("#4f9e44");
      const cSand = new K.Color("#f0d8a0");
      const cWet = new K.Color("#c9a96e");
      const cDeep = new K.Color("#1a6aa3");
      const tmp = new K.Color();
      col.push(cGrass1.r, cGrass1.g, cGrass1.b);
      const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
      for (let ri = 1; ri <= rings; ri++) {
        const rr = maxR * Math.pow(ri / rings, 0.88);
        for (let si = 0; si < segs; si++) {
          const ang = (si / segs) * Math.PI * 2;
          const x = Math.cos(ang) * rr, z = Math.sin(ang) * rr;
          const y = isleGroundLocal(x, z);
          pos.push(x, y, z);
          const n = 0.5 + 0.5 * Math.sin(x * 0.5 + z * 0.35);
          tmp.copy(cGrass2).lerp(cGrass1, n);
          tmp.lerp(cSand, sm(ISLE_R - 5.2, ISLE_R - 2.0, rr));
          tmp.lerp(cWet, sm(ISLE_R - 1.4, ISLE_R + 1.6, rr));
          tmp.lerp(cDeep, sm(ISLE_R + 2.2, ISLE_R + 6.2, rr));
          col.push(tmp.r, tmp.g, tmp.b);
        }
      }
      for (let si = 0; si < segs; si++) idx.push(0, 1 + ((si + 1) % segs), 1 + si);
      for (let ri = 1; ri < rings; ri++) {
        for (let si = 0; si < segs; si++) {
          const a = 1 + (ri - 1) * segs + si;
          const b = 1 + (ri - 1) * segs + ((si + 1) % segs);
          const c = a + segs, d = b + segs;
          idx.push(a, b, d, a, d, c);
        }
      }
      const g = new K.Geo();
      g.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
      g.setAttribute("color", new K.Attr(new Float32Array(col), 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      g.computeBoundingSphere();
      const mat = new K.Lambert({ vertexColors: true });
      const m = new K.Mesh(g, mat);
      m.name = "isle-terrain-harbor";
      m.receiveShadow = true;
      m.castShadow = false;
      m.userData.noMerge = true;
      m.userData.packKeep = 1;
      m.userData.keepUnpacked = true;
      return m;
    })();
    isleMesh.position.copy(rootGrp.position);
    isleMesh.rotation.copy(rootGrp.rotation);
    CA.scene.add(isleMesh);

    // Register Harbor Isle walk area & boat collision rock (dry island only — Boathouse slip at ~46.5 m is completely clear!)
    if (CA.walkCircles) {
      CA.walkCircles.push({ x: island.cx, z: island.cz, r: ISLE_R - 0.7 });
      // Exact deck-aligned CA.walkRects so the Captain walks strictly on planks (0 walkable water!)
      if (CA.walkRects) {
        const _addWr = (fw, rt, hw, hl) => {
          const _p = W(fw, rt, 0);
          CA.walkRects.push({ cx: _p.x, cz: _p.z, ang: lodgeYaw, hw, hl });
        };
        _addWr(10.5, 11.4, 1.6, 1.15);   // shore ramp
        _addWr(10.5, 16.5, 3.7, 1.15);   // boardwalk
        _addWr(10.5, 25.0, 5.0, 4.5);    // main lodge deck (inset inside fascia, widened for porch wings)
        _addWr(16.2, 27.4, 1.9, 1.4);    // tiki bar terrace extension (+Z flank)
        // Quarterdeck Overlook stepped walk rects are registered/removed dynamically in sync() gated on own("bowdeck")
        _addWr(17.7, 27.5, 1.15, 3.8);   // connector pier
        _addWr(21.6, 29.8, 7.6, 0.85);   // 5-slip Captain's Deck main spine pier
        _addWr(25.3, 24.5, 0.78, 3.6);   // boathouse left apron (Slip 1/2)
        _addWr(25.3, 30.5, 0.78, 3.6);   // boathouse right apron (Slip 2/3)
        _addWr(25.3, 34.8, 0.78, 3.6);   // 5-slip pier east finger (Slip 3/4)
        _addWr(25.3, 39.2, 0.85, 3.6);   // 5-slip pier outer finger (Slip 4/5)
      }
    }
    if (CA.deep && CA.deep.rocks) {
      CA.deep.rocks.push({ x: island.cx, z: island.cz, r: ISLE_R + 1.5, id: "isle-harbor" });
    }

    const DECK_Y = 1.25;
    const LODGE_X = 25.0; // lateral offset into Harbor Isle's sheltered turquoise lagoon
    const LODGE_Z = 10.5;
    const STALL_X = 6.5;  // builder's stall near landing clearing
    const STALL_Z = 14.0;
    const BH_X = 27.5;    // boathouse positioned off the boardwalk over open turquoise water
    const BH_Z = 25.5;
    const POOL_X = 25.0;  // pool terrace alongside main lodge
    const POOL_Z = 0.8;

    // Aligned boat launch spawn vs dock trigger radius (spawn is 8.5 m from slip, radius is 16.5 m)
    const SLIP_TRIGGER_Z = BH_Z + 3.5;
    const LAUNCH_SPAWN_Z = BH_Z + 12.0;
    const DOCK_RADIUS = 16.5;

    // Register Harbor Isle dock with CADocks so players can drive in and press E to dock
    if (typeof window !== "undefined") {
      window.CADocks = window.CADocks || [];
      const boatSpot = W(LAUNCH_SPAWN_Z, BH_X, 0);
      const landSpot = W(STALL_Z + 1.5, STALL_X - 2.2, 0.2);
      if (!window.CADocks.some((d) => d && d.id === "harbor")) {
        window.CADocks.push({
          id: "harbor",
          boat: { x: boatSpot.x, z: boatSpot.z, yaw: lodgeYaw },
          land: { x: landSpot.x, z: landSpot.z },
          reach: DOCK_RADIUS,
          yaw: lodgeYaw
        });
      }
    }

    const partsGroup = {};
    const popAnims = {};

    const clapTex = makeClapboardTex(K);
    const shingleTex = makeShingleTex(K);
    const deckTex = makeDeckTex(K);
    const sandTex = makeSandTex(K);
    const lagoonTex = makeLagoonTex(K);
    const poolTileTex = makePoolTileTex(K);

    // 0. WIDE Turquoise Lagoon Water & White-Sand Beach Ring (always visible)
    let sharedLagoonRef = null;
    const lagoonGrp = new K.Group();
    lagoonGrp.name = "lodge-lagoon-ring";
    {
      // Wide textured white-sand beach arc curving organically around the lodge shore
      const sandMat = new K.Standard({
        map: sandTex,
        color: 0xffffff,
        roughness: 0.92,
        metalness: 0.0
      });
      const sb = createBatch(K);
      const sandArc = [
        [10.5, -5.0, 6.2], [10.0, 1.5, 6.8], [10.2, 8.0, 7.2],
        [10.0, 14.5, 6.8], [11.2, 20.5, 6.2], [6.5, 13.8, 5.2],
        [16.5, -8.5, 5.8], [23.5, -10.5, 5.4]
      ];
      sandArc.forEach(([sx, sz, sr]) => {
        sb.cyl("#fff8e1", sx, CA.waterY + 0.09, sz, sr, 0.24);
      });
      const sandArcMesh = sb.build({ map: sandTex, roughness: 0.92, metalness: 0.0 });
      sandArcMesh.name = "lodge-sand-arc";
      sandArcMesh.userData.packKeep = 1;
      sandArcMesh.userData.keepUnpacked = true;
      sandArcMesh.userData.noMerge = true;

      // Wide glowing turquoise lagoon disc (26 m radius) with radial shallow-to-deep gradient & foam edge
      const lagoonMat = new K.Standard({
        map: lagoonTex,
        color: 0xe6f8ff,
        emissive: 0x0a5678,
        emissiveIntensity: 0.24,
        roughness: 0.22,
        metalness: 0.10,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1
      });
      const lagoonWater = new K.Mesh(new K.Cyl(26.0, 26.0, 0.08, 24), lagoonMat);
      lagoonWater.name = "lodge-lagoon-water";
      lagoonWater.position.set(LODGE_X + 2.5, CA.waterY + 0.04, LODGE_Z + 3.5);
      lagoonWater.receiveShadow = true;
      lagoonWater.userData.packKeep = 1;
      lagoonWater.userData.keepUnpacked = true;
      lagoonWater.userData.noMerge = true;

      // Soft white shoreline foam ring framing the beach edge
      const foamMat = new K.Basic({
        color: 0xebffff,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2
      });
      const foamRing = new K.Mesh(new K.Torus(24.6, 0.36, 6, 24), foamMat);
      foamRing.name = "lodge-foam-ring";
      foamRing.rotation.x = Math.PI / 2;
      foamRing.scale.set(1, 1, 0.08);
      foamRing.position.set(LODGE_X + 2.5, CA.waterY + 0.06, LODGE_Z + 3.5);
      foamRing.renderOrder = 1;
      foamRing.userData.packKeep = 1;
      foamRing.userData.keepUnpacked = true;
      foamRing.userData.noMerge = true;

      // Keep lagoon disc & foam ring on a shared sibling group so full & LOD share 1 exact GPU instance (0 shoreline pop)
      const sharedWaterGrp = new K.Group();
      sharedWaterGrp.name = "lodge-shared-lagoon";
      sharedWaterGrp.position.copy(rootGrp.position);
      sharedWaterGrp.rotation.copy(rootGrp.rotation);
      sharedWaterGrp.userData.packKeep = 1;
      sharedWaterGrp.userData.keepUnpacked = true;
      sharedWaterGrp.userData.noMerge = true;
      sharedWaterGrp.add(sandArcMesh);
      sharedWaterGrp.add(lagoonWater);
      sharedWaterGrp.add(foamRing);
      sharedLagoonRef = sharedWaterGrp;
      CA.scene.add(sharedWaterGrp);

      // Curved tropical coconut palms & coral boulders framing the lagoon
      const swayPalms = [];
      const palmRings = [];
      const addSwayPalm = (px, py, pz, h, lean, phase) => {
        const spb = createBatch(K);
        addN64Palm(spb, 0, 0, 0, h, lean, null);
        const pm = spb.build();
        pm.name = "lodge-sway-palm-" + swayPalms.length;
        pm.position.set(px, py, pz);
        pm.userData.packKeep = 1;
        pm.userData.keepUnpacked = true;
        pm.userData.noMerge = true;
        pm.userData.swayPhase = phase;
        sharedWaterGrp.add(pm);
        swayPalms.push(pm);
      };
      addSwayPalm(8.8, 0.2, 4.0, 6.2, -0.35, 0.0);
      addSwayPalm(9.6, 0.2, 18.8, 6.8, 0.65, 1.3);
      addSwayPalm(14.2, 0.15, -7.2, 6.4, -0.9, 2.4);
      addSwayPalm(24.5, 0.15, -9.2, 5.8, -1.6, 3.6);
      addSwayPalm(29.8, 0.15, 19.6, 6.1, 0.85, 4.7);
      const pb = createBatch(K);
      // Warm coral beach rocks
      pb.sph("#a89b8d", 12.2, CA.waterY + 0.22, -1.8, 0.9, 0.55, 0.75)
        .sph("#968879", 13.0, CA.waterY + 0.18, -1.0, 0.6, 0.4, 0.55)
        .sph("#a89b8d", 11.4, CA.waterY + 0.2, 18.0, 0.85, 0.5, 0.7);
      const palmBatch = pb.build();
      palmBatch.name = "lodge-palms";
      palmBatch.userData.packKeep = 1;
      palmBatch.userData.keepUnpacked = true;
      palmBatch.userData.noMerge = true;
      sharedWaterGrp.add(palmBatch);
      if (palmRings.length && K.Instanced && root.THREE) {
        const ringGeo = new K.Torus(1, 0.2, 4, 8);
        const ringMat = new K.Standard({ color: 0x6c4220, roughness: 0.86, metalness: 0.04 });
        const ringInst = new K.Instanced(ringGeo, ringMat, palmRings.length);
        ringInst.name = "lodge-inst-palm-rings";
        ringInst.castShadow = false;
        ringInst.userData.packKeep = 1;
        ringInst.userData.keepUnpacked = true;
        ringInst.userData.noMerge = true;
        const dummy = new root.THREE.Object3D();
        palmRings.forEach((pr, idx) => {
          dummy.position.set(pr.x, pr.y, pr.z);
          dummy.rotation.set(Math.PI / 2, 0, 0);
          dummy.scale.set(pr.r, pr.r, pr.r);
          dummy.updateMatrix();
          ringInst.setMatrixAt(idx, dummy.matrix);
        });
        ringInst.instanceMatrix.needsUpdate = true;
        sharedWaterGrp.add(ringInst);
      }

      rootGrp.add(lagoonGrp);
    }

    // 1. Builder's Market Stall (always visible near landing)
    const stallGrp = new K.Group();
    stallGrp.name = "lodge-market-stall";
    {
      const sy = gy(STALL_Z, STALL_X);
      const b = createBatch(K);
      b.box("#8a582e", STALL_X, sy + 0.12, STALL_Z, 3.68, 0.42, 2.58)
       .box("#a66e3d", STALL_X, sy + 0.35, STALL_Z, 3.56, 0.08, 2.46)
       .cyl("#f5e6c4", STALL_X + 1.9, gy(STALL_Z - 0.9, STALL_X + 1.9) + 0.05, STALL_Z - 0.9, 0.62, 0.12)
       .cyl("#ede0c0", STALL_X + 2.75, gy(STALL_Z - 2.0, STALL_X + 2.75) + 0.05, STALL_Z - 2.0, 0.56, 0.12)
       .cyl("#f5e6c4", STALL_X + 3.45, gy(STALL_Z - 3.05, STALL_X + 3.45) + 0.05, STALL_Z - 3.05, 0.62, 0.12)
       .box("#b8804a", STALL_X, sy + 0.66, STALL_Z - 0.58, 3.1, 0.92, 0.78)
       .box("#f7e6b5", STALL_X, sy + 1.15, STALL_Z - 0.58, 3.22, 0.12, 0.9)
       // Four sturdy corner posts
       .cyl("#7d5029", STALL_X - 1.5, sy + 1.48, STALL_Z - 0.95, 0.11, 2.75)
       .cyl("#7d5029", STALL_X + 1.5, sy + 1.48, STALL_Z - 0.95, 0.11, 2.75)
       .cyl("#7d5029", STALL_X - 1.5, sy + 1.48, STALL_Z + 0.95, 0.11, 2.75)
       .cyl("#7d5029", STALL_X + 1.5, sy + 1.48, STALL_Z + 0.95, 0.11, 2.75);
      // Striped coastal canvas awning
      for (let i = -3; i <= 3; i++) {
        b.box(i % 2 === 0 ? "#1c8ca6" : "#fff8e1", STALL_X + i * 0.5, sy + 2.86, STALL_Z, 0.5, 0.15, 2.65, 0.15, 0, 0);
      }
      // Mini blueprints, paint cans & timber stack on counter
      b.box("#e3f2fd", STALL_X - 0.78, sy + 1.25, STALL_Z - 0.55, 0.68, 0.05, 0.48)
       .cyl("#1e8ca6", STALL_X + 0.2, sy + 1.38, STALL_Z - 0.58, 0.15, 0.3)
       .cyl("#f5c84c", STALL_X + 0.55, sy + 1.38, STALL_Z - 0.58, 0.15, 0.3)
       .cyl("#ff7043", STALL_X + 0.9, sy + 1.38, STALL_Z - 0.58, 0.15, 0.3);
      addLantern(b, STALL_X - 1.5, sy + 2.52, STALL_Z + 0.95);
      addLantern(b, STALL_X + 1.5, sy + 2.52, STALL_Z + 0.95);
      const stallBatch = b.build();
      stallBatch.userData.packKeep = 1;
      stallBatch.userData.noMerge = true;
      stallGrp.add(stallBatch);

      const signTex = makeSignTex(K, "HARBOR LODGE", "Press E to Build", "#1c8ca6");
      const signMesh = new K.Mesh(new K.Plane(2.75, 0.98), new K.Basic({ map: signTex, side: 2 }));
      signMesh.name = "lodge-stall-sign";
      signMesh.position.set(STALL_X, sy + 3.45, STALL_Z + 0.92);
      signMesh.rotation.y = Math.PI;
      signMesh.userData.packKeep = 1;
      signMesh.userData.keepUnpacked = true;
      signMesh.userData.noMerge = true;
      if (sharedLagoonRef) sharedLagoonRef.add(signMesh); else stallGrp.add(signMesh);

      rootGrp.add(stallGrp);
    }

    // 2. Empty Lot Survey Stakes (visible before stilts built)
    const lotGrp = new K.Group();
    lotGrp.name = "lodge-empty-lot";
    {
      const b = createBatch(K);
      [[-4.8, -3.8], [4.8, -3.8], [-4.8, 3.8], [4.8, 3.8]].forEach(([dx, dz]) => {
        b.cyl("#d95d39", LODGE_X + dx, CA.waterY + 0.72, LODGE_Z + dz, 0.12, 1.55)
         .sph("#ffd54a", LODGE_X + dx, CA.waterY + 1.56, LODGE_Z + dz, 0.16);
      });
      // Floating survey rope perimeter
      b.box("#fff3d1", LODGE_X, CA.waterY + 1.15, LODGE_Z + 3.8, 9.6, 0.06, 0.06)
       .box("#fff3d1", LODGE_X, CA.waterY + 1.15, LODGE_Z - 3.8, 9.6, 0.06, 0.06)
       .box("#fff3d1", LODGE_X - 4.8, CA.waterY + 1.15, LODGE_Z, 0.06, 0.06, 7.6)
       .box("#fff3d1", LODGE_X + 4.8, CA.waterY + 1.15, LODGE_Z, 0.06, 0.06, 7.6);
      lotGrp.add(b.build());
      rootGrp.add(lotGrp);
    }

    // 3. Part 1: Stilts & Textured Timber Deck
    {
      const g = new K.Group();
      g.name = "lodge-part-stilts";
      const db = createBatch(K);
      // Main textured deck & shore boardwalk ramp
      db.box("#ffffff", LODGE_X, DECK_Y - 0.1, LODGE_Z, 10.6, 0.24, 8.6)
        .box("#ffffff", 16.5, DECK_Y - 0.1, LODGE_Z, 7.4, 0.2, 2.75)
        .box("#ffffff", 11.4, (DECK_Y + 0.22) / 2 - 0.08, LODGE_Z, 3.2, 0.18, 2.75, 0, 0, 0.34);
      const _dm = db.build({ map: deckTex, roughness: 0.78, metalness: 0.04 }); _dm.castShadow = false; g.add(_dm);

      const b = createBatch(K);
      // White beveled fascia skirting + dark shadow trim around deck
      b.box("#fffdf5", LODGE_X, DECK_Y - 0.18, LODGE_Z + 4.32, 10.75, 0.28, 0.12)
       .box("#fffdf5", LODGE_X, DECK_Y - 0.18, LODGE_Z - 4.32, 10.75, 0.28, 0.12)
       .box("#fffdf5", LODGE_X - 5.32, DECK_Y - 0.18, LODGE_Z, 0.12, 0.28, 8.75)
       .box("#fffdf5", LODGE_X + 5.32, DECK_Y - 0.18, LODGE_Z, 0.12, 0.28, 8.75)
       .box("#cfd8dc", LODGE_X, DECK_Y - 0.34, LODGE_Z + 4.30, 10.68, 0.06, 0.14)
       .box("#cfd8dc", LODGE_X, DECK_Y - 0.34, LODGE_Z - 4.30, 10.68, 0.06, 0.14);
      // Smooth braced timber pilings with waterline weathering & iron collar bands
      for (let x = -4.6; x <= 4.6; x += 2.3) {
        for (let z = -3.6; z <= 3.6; z += 3.6) {
          b.cylSmooth("#7d4f28", LODGE_X + x, 0.18, LODGE_Z + z, 0.24, 2.25)
           .cylSmooth("#4f3825", LODGE_X + x, CA.waterY + 0.08, LODGE_Z + z, 0.268, 0.36)
           .cylSmooth("#3f474d", LODGE_X + x, DECK_Y - 0.36, LODGE_Z + z, 0.26, 0.07);
        }
      }
      // Diagonal X-bracing under stilts
      for (let x = -3.45; x <= 3.45; x += 2.3) {
        b.box("#6e4422", LODGE_X + x, 0.32, LODGE_Z + 3.6, 2.4, 0.12, 0.12, 0, 0, 0.32)
         .box("#6e4422", LODGE_X + x, 0.32, LODGE_Z + 3.6, 2.4, 0.11, 0.11, 0, 0, -0.32)
         .box("#6e4422", LODGE_X + x, 0.32, LODGE_Z - 3.6, 2.4, 0.12, 0.12, 0, 0, -0.32)
         .box("#6e4422", LODGE_X + x, 0.32, LODGE_Z - 3.6, 2.4, 0.11, 0.11, 0, 0, 0.32);
      }
      // Boardwalk smooth pilings & white turned coastal railing with brass collars, finials & rope mid-rail
      for (let x = 13.4; x <= 19.2; x += 1.9) {
        [-1.15, 1.15].forEach((rz) => {
          b.cylSmooth("#7d4f28", x, 0.15, LODGE_Z + rz, 0.16, 2.1)
           .cyl("#fffdf5", x, DECK_Y + 0.45, LODGE_Z + rz, 0.075, 0.9)
           .cyl("#d4a23c", x, DECK_Y + 0.06, LODGE_Z + rz, 0.095, 0.06)
           .cyl("#e8e2d3", x, DECK_Y + 0.91, LODGE_Z + rz, 0.095, 0.04)
           .cyl("#d4a23c", x, DECK_Y + 0.955, LODGE_Z + rz, 0.062, 0.045);
        });
      }
      b.box("#fffdf5", 16.4, DECK_Y + 0.86, LODGE_Z - 1.15, 6.2, 0.10, 0.16)
       .box("#fffdf5", 16.4, DECK_Y + 0.86, LODGE_Z + 1.15, 6.2, 0.10, 0.16)
       .cyl("#d8b989", 16.4, DECK_Y + 0.48, LODGE_Z - 1.15, 0.036, 6.2, 0, 0, Math.PI / 2)
       .cyl("#d8b989", 16.4, DECK_Y + 0.48, LODGE_Z + 1.15, 0.036, 6.2, 0, 0, Math.PI / 2);
      // Arrival side-apron mooring bollard with chunky 2-step chamfered timber cap
      b.cylSmooth("#5d4037", LODGE_X - 4.95, DECK_Y + 0.28, LODGE_Z - 3.95, 0.14, 0.56)
       .cyl("#4a3129", LODGE_X - 4.95, DECK_Y + 0.56, LODGE_Z - 3.95, 0.18, 0.055)
       .cyl("#6e4c36", LODGE_X - 4.95, DECK_Y + 0.615, LODGE_Z - 3.95, 0.135, 0.055)
       .torus("#c9b187", LODGE_X - 4.95, DECK_Y + 0.22, LODGE_Z - 3.95, 0.19, Math.PI / 2, 0, 0);
      for (let r = 0; r < 2; r++) {
        b.torus("#c9b187", LODGE_X - 4.55, DECK_Y + 0.06 + r * 0.052, LODGE_Z - 3.35, 0.24 - r * 0.05, Math.PI / 2, 0, 0);
      }
      // Secret Basement Boat Launch seawall arch & sloping launch rails beneath lodge foundation (+Z lagoon side)
      const BL_X = LODGE_X - 1.2, BL_Z = LODGE_Z + 4.35;
      b.box("#7c878e", BL_X - 1.35, CA.waterY + 0.52, BL_Z, 0.58, 1.55, 0.92)
       .box("#7c878e", BL_X + 1.35, CA.waterY + 0.52, BL_Z, 0.58, 1.55, 0.92)
       .box("#9aa5ac", BL_X - 1.35, CA.waterY + 1.30, BL_Z, 0.68, 0.14, 1.02)
       .box("#9aa5ac", BL_X + 1.35, CA.waterY + 1.30, BL_Z, 0.68, 0.14, 1.02)
       .box("#68747c", BL_X, CA.waterY + 1.38, BL_Z, 3.25, 0.34, 0.96)
       .box("#e46f56", BL_X, CA.waterY + 1.24, BL_Z + 0.50, 2.25, 0.12, 0.08)
       // Dark recessed basement tunnel & slatted timber boat door frame
       .box("#16232c", BL_X, CA.waterY + 0.45, BL_Z - 0.18, 2.15, 1.48, 0.55)
       .box("#5d4037", BL_X - 0.98, CA.waterY + 0.48, BL_Z + 0.22, 0.12, 1.38, 0.12)
       .box("#5d4037", BL_X + 0.98, CA.waterY + 0.48, BL_Z + 0.22, 0.12, 1.38, 0.12)
       // Twin sloping launch rails dipping from basement tunnel straight into the ocean
       .box("#5d4037", BL_X - 0.55, CA.waterY + 0.02, BL_Z + 1.45, 0.14, 0.12, 2.95, 0.24, 0, 0)
       .box("#5d4037", BL_X + 0.55, CA.waterY + 0.02, BL_Z + 1.45, 0.14, 0.12, 2.95, 0.24, 0, 0)
       .box("#cfd8dc", BL_X - 0.55, CA.waterY + 0.08, BL_Z + 1.45, 0.06, 0.05, 2.95, 0.24, 0, 0)
       .box("#cfd8dc", BL_X + 0.55, CA.waterY + 0.08, BL_Z + 1.45, 0.06, 0.05, 2.95, 0.24, 0, 0);
      // Warm amber tunnel lantern (glow in shared sunsetGlowMat)
      const stGlow = createBatch(K);
      stGlow.sphSmooth("#ffd06b", BL_X, CA.waterY + 1.12, BL_Z + 0.42, 0.14, 0.18, 0.14);
      g.add(b.build());
      buildGlow(stGlow, g, "lodge-launch-glow");
      partsGroup.stilts = g;
      rootGrp.add(g);
    }

    // 4. Part 2: Sketch 3 — Two-Story Cream-and-Coral Center Cottage + Porch Wings + Tiki Bar + Festoon Lights
    {
      const g = new K.Group();
      g.name = "lodge-part-walls";
      const wb = createBatch(K);
      // Story 1 center hall (cream clapboard)
      wb.box("#fff8ea", LODGE_X, DECK_Y + 1.72, LODGE_Z, 7.6, 3.44, 5.4);
      // Story 2 center hall (compact two-story core)
      wb.box("#fff8ea", LODGE_X, DECK_Y + 4.84, LODGE_Z, 7.1, 2.86, 5.0);
      // Flanking single-story porch wings (north/pool -Z, south/pier +Z)
      wb.box("#fff8ea", LODGE_X + 0.2, DECK_Y + 1.52, LODGE_Z - 3.95, 5.8, 3.04, 2.55);
      wb.box("#fff8ea", LODGE_X + 0.2, DECK_Y + 1.52, LODGE_Z + 3.95, 5.8, 3.04, 2.55);
      g.add(wb.build({ map: clapTex, roughness: 0.72, metalness: 0.04 }));

      const b = createBatch(K);
      const wgb = createBatch(K);
      // Coral wainscoting band + white chamfered belt course between stories + eave frieze
      b.box("#e46f56", LODGE_X, DECK_Y + 0.36, LODGE_Z, 7.78, 0.72, 5.58)
       .box("#fffdf7", LODGE_X, DECK_Y + 0.74, LODGE_Z, 7.90, 0.10, 5.70)
       .box("#fffdf7", LODGE_X, DECK_Y + 0.12, LODGE_Z, 7.94, 0.24, 5.74)
       .box("#fffdf7", LODGE_X, DECK_Y + 3.44, LODGE_Z, 7.92, 0.18, 5.72)
       .box("#e46f56", LODGE_X, DECK_Y + 3.58, LODGE_Z, 7.45, 0.12, 5.30)
       .box("#fffdf7", LODGE_X, DECK_Y + 6.26, LODGE_Z, 7.50, 0.24, 5.42)
       .box("#e46f56", LODGE_X, DECK_Y + 6.08, LODGE_Z, 7.28, 0.10, 5.18);
      // Wing coral wainscoting & white trim
      [-3.95, 3.95].forEach((wzOff) => {
        b.box("#e46f56", LODGE_X + 0.2, DECK_Y + 0.34, LODGE_Z + wzOff, 5.96, 0.68, 2.70)
         .box("#fffdf7", LODGE_X + 0.2, DECK_Y + 0.70, LODGE_Z + wzOff, 6.06, 0.09, 2.80)
         .box("#fffdf7", LODGE_X + 0.2, DECK_Y + 3.04, LODGE_Z + wzOff, 6.14, 0.18, 2.88);
      });
      // White chamfered corner pilasters with coral base blocks & brass collars
      [[-3.8, -2.7], [3.8, -2.7], [-3.8, 2.7], [3.8, 2.7]].forEach(([dx, dz]) => {
        b.box("#fffdf7", LODGE_X + dx, DECK_Y + 3.12, LODGE_Z + dz, 0.36, 6.24, 0.36)
         .box("#e46f56", LODGE_X + dx, DECK_Y + 0.28, LODGE_Z + dz, 0.44, 0.56, 0.44)
         .box("#d4a23c", LODGE_X + dx, DECK_Y + 0.58, LODGE_Z + dz, 0.46, 0.05, 0.46);
      });
      // Glowing front entrance (coral door, white carved lintel, amber glass transom & sidelights)
      b.box("#fffdf7", LODGE_X - 3.84, DECK_Y + 1.32, LODGE_Z, 0.18, 2.58, 2.18)
       .box("#fffdf7", LODGE_X - 3.94, DECK_Y + 2.68, LODGE_Z, 0.30, 0.18, 2.48)
       .box("#cf5840", LODGE_X - 3.90, DECK_Y + 1.24, LODGE_Z, 0.14, 2.34, 1.34)
       .box("#b84732", LODGE_X - 3.96, DECK_Y + 0.72, LODGE_Z, 0.04, 0.72, 0.96)
       .cylSmooth("#ffdfa0", LODGE_X - 3.98, DECK_Y + 1.72, LODGE_Z, 0.32, 0.06, 0, 0, Math.PI / 2)
       .torusSmooth("#d4a23c", LODGE_X - 4.00, DECK_Y + 1.72, LODGE_Z, 0.33, 0, Math.PI / 2, 0, true)
       .sphSmooth("#ffca28", LODGE_X - 4.02, DECK_Y + 1.12, LODGE_Z + 0.44, 0.085)
       .box("#d8b989", LODGE_X - 4.52, DECK_Y + 0.04, LODGE_Z, 0.74, 0.05, 1.44)
       .box("#1da6a8", LODGE_X - 4.52, DECK_Y + 0.05, LODGE_Z, 0.56, 0.05, 1.14);
      // Warm amber glowing sidelights & entry transom
      wgb.box("#ffd782", LODGE_X - 3.94, DECK_Y + 1.32, LODGE_Z - 0.88, 0.06, 1.72, 0.28)
         .box("#ffd782", LODGE_X - 3.94, DECK_Y + 1.32, LODGE_Z + 0.88, 0.06, 1.72, 0.28)
         .box("#ffd782", LODGE_X - 3.94, DECK_Y + 2.40, LODGE_Z, 0.06, 0.28, 1.88);
      addLantern(b, LODGE_X - 4.08, DECK_Y + 1.92, LODGE_Z - 1.32, wgb, true);
      addLantern(b, LODGE_X - 4.08, DECK_Y + 1.92, LODGE_Z + 1.32, wgb, true);

      // Second-story front balcony & glowing double French window (coral shutters)
      b.box("#fffdf7", LODGE_X - 4.05, DECK_Y + 3.50, LODGE_Z, 1.05, 0.14, 3.6)
       .box("#fffdf7", LODGE_X - 4.52, DECK_Y + 4.30, LODGE_Z, 0.10, 0.09, 3.6)
       .box("#e46f56", LODGE_X - 3.60, DECK_Y + 4.78, LODGE_Z - 1.02, 0.08, 1.65, 0.42)
       .box("#e46f56", LODGE_X - 3.60, DECK_Y + 4.78, LODGE_Z + 1.02, 0.08, 1.65, 0.42)
       .box("#fffdf7", LODGE_X - 3.58, DECK_Y + 4.78, LODGE_Z, 0.12, 1.82, 1.56);
      [-1.7, -0.6, 0.6, 1.7].forEach((bz) => {
        b.cyl("#fffdf7", LODGE_X - 4.52, DECK_Y + 3.90, LODGE_Z + bz, 0.06, 0.80)
         .cyl("#d4a23c", LODGE_X - 4.52, DECK_Y + 4.35, LODGE_Z + bz, 0.055, 0.05);
      });
      wgb.box("#ffdfa0", LODGE_X - 3.63, DECK_Y + 4.78, LODGE_Z, 0.06, 1.52, 1.24);
      // Story 2 seaward (+X) & side portholes
      addPorthole(b, LODGE_X + 3.62, DECK_Y + 4.82, LODGE_Z, 0.72, Math.PI / 2, true, true);
      addPorthole(b, LODGE_X, DECK_Y + 4.82, LODGE_Z - 2.58, 0.66, Math.PI, true, true);
      addPorthole(b, LODGE_X, DECK_Y + 4.82, LODGE_Z + 2.58, 0.66, 0, true, true);
      // Story 1 wing portholes & flower boxes
      addPorthole(b, LODGE_X + 0.2, DECK_Y + 1.76, LODGE_Z - 5.28, 0.62, Math.PI, true, true);
      addPorthole(b, LODGE_X + 0.2, DECK_Y + 1.76, LODGE_Z + 5.28, 0.62, 0, true, true);
      addPorthole(b, LODGE_X - 2.75, DECK_Y + 1.76, LODGE_Z - 3.95, 0.58, -Math.PI / 2, true, true);
      addPorthole(b, LODGE_X - 2.75, DECK_Y + 1.76, LODGE_Z + 3.95, 0.58, -Math.PI / 2, true, true);
      addPorthole(b, LODGE_X + 3.86, DECK_Y + 1.98, LODGE_Z, 0.72, Math.PI / 2, true, true);
      addFlowerBox(b, LODGE_X + 0.2, DECK_Y + 0.90, LODGE_Z - 5.50, 1.65, Math.PI, true);
      addFlowerBox(b, LODGE_X + 0.2, DECK_Y + 0.90, LODGE_Z + 5.50, 1.65, 0, true);
      addFlowerBox(b, LODGE_X - 2.98, DECK_Y + 0.90, LODGE_Z - 3.95, 1.50, -Math.PI / 2, true);
      addFlowerBox(b, LODGE_X - 2.98, DECK_Y + 0.90, LODGE_Z + 3.95, 1.50, -Math.PI / 2, true);
      // Turned front porch wing posts with chamfered coral bases, brass collars & knee braces
      [-4.95, -2.95, 2.95, 4.95].forEach((pz) => {
        b.cylSmooth("#fffdf7", LODGE_X - 4.75, DECK_Y + 1.48, LODGE_Z + pz, 0.11, 2.96)
         .box("#e46f56", LODGE_X - 4.75, DECK_Y + 0.18, LODGE_Z + pz, 0.34, 0.36, 0.34)
         .box("#d4a23c", LODGE_X - 4.75, DECK_Y + 0.38, LODGE_Z + pz, 0.28, 0.05, 0.28)
         .box("#fffdf7", LODGE_X - 4.48, DECK_Y + 2.66, LODGE_Z + pz, 0.54, 0.08, 0.08, 0, 0, 0.72);
      });

      // Compact Thatched Tiki Bar on the right (+Z) terrace side
      const TK_X = LODGE_X + 2.4, TK_Z = LODGE_Z + 6.9;
      b.box("#9c6b3d", TK_X, DECK_Y - 0.12, TK_Z, 3.8, 0.24, 2.8)
       .cylSmooth("#7d4f28", TK_X - 1.55, 0.20, TK_Z + 1.15, 0.18, 2.15)
       .cylSmooth("#7d4f28", TK_X + 1.55, 0.20, TK_Z + 1.15, 0.18, 2.15)
       // Bamboo corner posts
       .cylSmooth("#b8934a", TK_X - 1.45, DECK_Y + 1.25, TK_Z - 0.95, 0.09, 2.50)
       .cylSmooth("#b8934a", TK_X + 1.45, DECK_Y + 1.25, TK_Z - 0.95, 0.09, 2.50)
       .cylSmooth("#b8934a", TK_X - 1.45, DECK_Y + 1.25, TK_Z + 0.95, 0.09, 2.50)
       .cylSmooth("#b8934a", TK_X + 1.45, DECK_Y + 1.25, TK_Z + 0.95, 0.09, 2.50)
       // Bar counter + coral front accent + stools + bottles
       .box("#8a5b32", TK_X, DECK_Y + 0.52, TK_Z + 0.18, 2.55, 0.92, 0.82)
       .box("#e46f56", TK_X, DECK_Y + 0.52, TK_Z + 0.61, 2.45, 0.56, 0.06)
       .box("#f7e6c4", TK_X, DECK_Y + 1.02, TK_Z + 0.18, 2.75, 0.12, 1.04)
       .cyl("#7d4f28", TK_X - 0.72, DECK_Y + 0.34, TK_Z + 1.02, 0.08, 0.64)
       .cyl("#e46f56", TK_X - 0.72, DECK_Y + 0.68, TK_Z + 1.02, 0.24, 0.08)
       .cyl("#7d4f28", TK_X + 0.72, DECK_Y + 0.34, TK_Z + 1.02, 0.08, 0.64)
       .cyl("#1da6a8", TK_X + 0.72, DECK_Y + 0.68, TK_Z + 1.02, 0.24, 0.08)
       .cyl("#ffca28", TK_X - 0.52, DECK_Y + 1.22, TK_Z + 0.12, 0.09, 0.26)
       .cyl("#ff7043", TK_X - 0.15, DECK_Y + 1.22, TK_Z + 0.22, 0.09, 0.26)
       .cyl("#26c6da", TK_X + 0.32, DECK_Y + 1.22, TK_Z + 0.10, 0.09, 0.26)
       // Leaning coastal surfboard accent
       .box("#1da6a8", TK_X + 1.62, DECK_Y + 0.92, TK_Z + 0.38, 0.10, 1.85, 0.44, 0, 0.15, -0.18)
       .box("#fff8e1", TK_X + 1.65, DECK_Y + 0.92, TK_Z + 0.38, 0.08, 1.60, 0.10, 0, 0.15, -0.18)
       // Stepped chamfered conical thatch roof
       .taperCyl("#b69045", TK_X, DECK_Y + 2.66, TK_Z, 1.68, 2.25, 0.42, 8, 0, 0, 0)
       .taperCyl("#cca459", TK_X, DECK_Y + 3.04, TK_Z, 0.96, 1.78, 0.44, 8, 0, 0, 0)
       .cone("#d9b86c", TK_X, DECK_Y + 3.50, TK_Z, 1.06, 0.56)
       .sphSmooth("#d4a23c", TK_X, DECK_Y + 3.82, TK_Z, 0.08);
      wgb.sphSmooth("#ffda7a", TK_X, DECK_Y + 2.18, TK_Z + 0.25, 0.16, 0.20, 0.16);

      // Festoon string light cables (bulbs instanced in 1 draw call!)
      const festoonPts = [];
      const addString = (x0, y0, z0, x1, y1, z1, sag, count) => {
        for (let i = 0; i < count; i++) {
          const t0 = i / count, t1 = (i + 1) / count, tm = (t0 + t1) * 0.5;
          const sx = x0 + (x1 - x0) * tm;
          const sz = z0 + (z1 - z0) * tm;
          const sy = y0 + (y1 - y0) * tm - Math.sin(tm * Math.PI) * sag;
          const len = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / count;
          b.cyl("#2d2a26", sx, sy, sz, 0.015, len, Math.PI / 2, -Math.atan2(x1 - x0, z1 - z0), 0);
          if (i > 0) festoonPts.push([x0 + (x1 - x0) * t0, y0 + (y1 - y0) * t0 - Math.sin(t0 * Math.PI) * sag - 0.08, z0 + (z1 - z0) * t0]);
        }
      };
      addString(LODGE_X - 4.75, DECK_Y + 2.85, LODGE_Z - 4.95, LODGE_X - 4.75, DECK_Y + 2.85, LODGE_Z + 4.95, 0.34, 8);
      addString(LODGE_X - 2.95, DECK_Y + 2.85, LODGE_Z + 4.95, TK_X - 1.45, DECK_Y + 2.48, TK_Z - 0.95, 0.28, 6);
      addString(TK_X + 1.45, DECK_Y + 2.48, TK_Z + 0.95, LODGE_X + 2.5, DECK_Y + 2.35, LODGE_Z + 10.6, 0.30, 6);
      if (festoonPts.length && K.Instanced && root.THREE) {
        const _BulbCtor = K.Sphere || K.Sph;
        const bulbGeo = _BulbCtor ? new _BulbCtor(0.085, 6, 4) : null;
        if (bulbGeo) {
        const bulbInst = new K.Instanced(bulbGeo, sunsetGlowMat, festoonPts.length);
        bulbInst.name = "lodge-inst-festoon";
        bulbInst.castShadow = false;
        bulbInst.userData.packKeep = 1;
        bulbInst.userData.keepUnpacked = true;
        bulbInst.userData.noMerge = true;
        const dummy = new root.THREE.Object3D();
        festoonPts.forEach(([fx, fy, fz], idx) => {
          dummy.position.set(fx, fy, fz);
          dummy.updateMatrix();
          bulbInst.setMatrixAt(idx, dummy.matrix);
        });
        bulbInst.instanceMatrix.needsUpdate = true;
        bulbInst.computeBoundingSphere && bulbInst.computeBoundingSphere();
        g.add(bulbInst);
        }
      }

      g.add(b.build());
      buildGlow(wgb, g, "lodge-walls-glow");
      partsGroup.walls = g;
      rootGrp.add(g);
    }

    // 5. Part 3: Sketch 3 — Turquoise Standing-Seam Metal Roofs, Wing Roofs, Dormers & Cupola Weathervane
    {
      const g = new K.Group();
      g.name = "lodge-part-roof";
      const rb = createBatch(K);
      // Two-story center hall pitched turquoise metal roof
      rb.box("#ffffff", LODGE_X - 2.25, DECK_Y + 7.12, LODGE_Z, 4.95, 0.30, 6.25, 0, 0, 0.56)
        .box("#ffffff", LODGE_X + 2.25, DECK_Y + 7.12, LODGE_Z, 4.95, 0.30, 6.25, 0, 0, -0.56)
        // Dormer mini roofs on two-story core
        .box("#ffffff", LODGE_X - 2.55, DECK_Y + 7.98, LODGE_Z, 1.95, 0.18, 2.35, 0, 0, 0.38)
        .box("#ffffff", LODGE_X + 2.55, DECK_Y + 7.98, LODGE_Z, 1.95, 0.18, 2.35, 0, 0, -0.38)
        // Single-story flanking porch wing turquoise standing-seam metal roofs
        .box("#ffffff", LODGE_X - 0.15, DECK_Y + 3.38, LODGE_Z - 4.02, 7.25, 0.24, 3.25, -0.26, 0, 0)
        .box("#ffffff", LODGE_X - 0.15, DECK_Y + 3.38, LODGE_Z + 4.02, 7.25, 0.24, 3.25, 0.26, 0, 0)
        // Front porch overhang awning spanning wings
        .box("#ffffff", LODGE_X - 4.35, DECK_Y + 3.16, LODGE_Z, 1.95, 0.20, 10.65, 0, 0, 0.24);
      g.add(rb.build({ map: shingleTex, roughness: 0.42, metalness: 0.24 }));

      const b = createBatch(K);
      // Crisp white ridge cap beam with brass peak finials & gable bargeboards
      b.box("#fffdf7", LODGE_X, DECK_Y + 8.46, LODGE_Z, 0.42, 0.30, 6.46)
       .cylSmooth("#d4a23c", LODGE_X, DECK_Y + 8.78, LODGE_Z + 3.18, 0.055, 0.44)
       .sphSmooth("#ffca28", LODGE_X, DECK_Y + 9.02, LODGE_Z + 3.18, 0.095)
       .cylSmooth("#d4a23c", LODGE_X, DECK_Y + 8.78, LODGE_Z - 3.18, 0.055, 0.44)
       .sphSmooth("#ffca28", LODGE_X, DECK_Y + 9.02, LODGE_Z - 3.18, 0.095)
       // Sloped white gable bargeboards flanking front and rear eaves
       .box("#fffdf7", LODGE_X - 2.25, DECK_Y + 7.12, LODGE_Z + 3.14, 5.02, 0.22, 0.14, 0, 0, 0.56)
       .box("#fffdf7", LODGE_X + 2.25, DECK_Y + 7.12, LODGE_Z + 3.14, 5.02, 0.22, 0.14, 0, 0, -0.56)
       .box("#fffdf7", LODGE_X - 2.25, DECK_Y + 7.12, LODGE_Z - 3.14, 5.02, 0.22, 0.14, 0, 0, 0.56)
       .box("#fffdf7", LODGE_X + 2.25, DECK_Y + 7.12, LODGE_Z - 3.14, 5.02, 0.22, 0.14, 0, 0, -0.56)
       // Exposed timber rafter tails under the seaward (+X) eave above Quarterdeck
       .box("#7d5029", LODGE_X + 4.35, DECK_Y + 5.95, LODGE_Z - 2.2, 0.52, 0.12, 0.12)
       .box("#7d5029", LODGE_X + 4.35, DECK_Y + 5.95, LODGE_Z - 1.1, 0.52, 0.12, 0.12)
       .box("#7d5029", LODGE_X + 4.35, DECK_Y + 5.95, LODGE_Z,       0.52, 0.12, 0.12)
       .box("#7d5029", LODGE_X + 4.35, DECK_Y + 5.95, LODGE_Z + 1.1, 0.52, 0.12, 0.12)
       .box("#7d5029", LODGE_X + 4.35, DECK_Y + 5.95, LODGE_Z + 2.2, 0.52, 0.12, 0.12)
       // Coastal brick/stone chimney with chunky 2-step chamfered crown & clay pot
       .box("#9e6b58", LODGE_X - 1.45, DECK_Y + 8.38, LODGE_Z - 1.65, 0.98, 2.25, 0.98)
       .box("#cfd8dc", LODGE_X - 1.45, DECK_Y + 9.52, LODGE_Z - 1.65, 1.18, 0.12, 1.18)
       .box("#455a64", LODGE_X - 1.45, DECK_Y + 9.63, LODGE_Z - 1.65, 1.04, 0.10, 1.04)
       .box("#37474f", LODGE_X - 1.45, DECK_Y + 9.71, LODGE_Z - 1.65, 0.86, 0.06, 0.86)
       .taperCyl("#b55f42", LODGE_X - 1.45, DECK_Y + 9.88, LODGE_Z - 1.65, 0.17, 0.23, 0.32, 8, 0, 0, 0)
       // Cream gable infill triangles on Story 2 core
       .box("#fff8ea", LODGE_X, DECK_Y + 6.56, LODGE_Z + 2.48, 5.2, 0.58, 0.24)
       .box("#fff8ea", LODGE_X, DECK_Y + 7.12, LODGE_Z + 2.48, 3.6, 0.58, 0.24)
       .box("#fff8ea", LODGE_X, DECK_Y + 7.66, LODGE_Z + 2.48, 1.95, 0.54, 0.24)
       .box("#fff8ea", LODGE_X, DECK_Y + 6.56, LODGE_Z - 2.48, 5.2, 0.58, 0.24)
       .box("#fff8ea", LODGE_X, DECK_Y + 7.12, LODGE_Z - 2.48, 3.6, 0.58, 0.24)
       .box("#fff8ea", LODGE_X, DECK_Y + 7.66, LODGE_Z - 2.48, 1.95, 0.54, 0.24);
      addPorthole(b, LODGE_X, DECK_Y + 7.22, LODGE_Z + 2.64, 0.56, 0, true);
      addPorthole(b, LODGE_X, DECK_Y + 7.22, LODGE_Z - 2.64, 0.56, Math.PI, true);
      // Dormer cheeks & glowing arched windows
      const gb = createBatch(K);
      b.box("#fff8ea", LODGE_X - 2.45, DECK_Y + 7.45, LODGE_Z, 1.75, 1.0, 1.9)
       .box("#fffdf7", LODGE_X - 3.34, DECK_Y + 7.45, LODGE_Z, 0.09, 0.82, 1.02)
       .box("#fff8ea", LODGE_X + 2.45, DECK_Y + 7.45, LODGE_Z, 1.75, 1.0, 1.9)
       .box("#fffdf7", LODGE_X + 3.34, DECK_Y + 7.45, LODGE_Z, 0.09, 0.82, 1.02)
       .box("#e46f56", LODGE_X + 3.41, DECK_Y + 7.45, LODGE_Z, 0.03, 0.66, 0.05)
       .box("#e46f56", LODGE_X + 3.41, DECK_Y + 7.45, LODGE_Z, 0.03, 0.05, 0.82);
      gb.box("#ffdfa0", LODGE_X - 3.39, DECK_Y + 7.45, LODGE_Z, 0.08, 0.62, 0.82)
        .box("#ffdfa0", LODGE_X + 3.39, DECK_Y + 7.45, LODGE_Z, 0.08, 0.62, 0.82);
      // Cupola lantern tower & golden weathervane
      b.box("#fffdf7", LODGE_X, DECK_Y + 8.86, LODGE_Z, 1.30, 0.86, 1.30)
       .box("#e46f56", LODGE_X, DECK_Y + 9.28, LODGE_Z, 1.48, 0.09, 1.48)
       .cone("#1da6a8", LODGE_X, DECK_Y + 9.68, LODGE_Z, 1.18, 0.80)
       .cylSmooth("#d4a23c", LODGE_X, DECK_Y + 10.24, LODGE_Z, 0.045, 0.64)
       .box("#d4a23c", LODGE_X, DECK_Y + 10.40, LODGE_Z, 0.68, 0.045, 0.045)
       .box("#d4a23c", LODGE_X, DECK_Y + 10.40, LODGE_Z, 0.045, 0.045, 0.68)
       .sphSmooth("#ffca28", LODGE_X, DECK_Y + 10.60, LODGE_Z, 0.11);
      gb.box("#ffdfa0", LODGE_X, DECK_Y + 8.88, LODGE_Z, 1.32, 0.42, 0.80)
        .box("#ffdfa0", LODGE_X, DECK_Y + 8.88, LODGE_Z, 0.80, 0.42, 1.32);
      g.add(b.build());
      buildGlow(gb, g, "lodge-roof-glow");
      partsGroup.roof = g;
      rootGrp.add(g);
    }

    // 6. Part 4: Captain's Quarterdeck Overlook (+X open-water half-arc prow, navy/white hull, wheel, life ring, side mast)
    const BOW_CX = LODGE_X + 6.9;
    const BOW_CZ = LODGE_Z;
    const MAST_X = BOW_CX - 0.85;
    const MAST_Z = BOW_CZ + 2.55;
    let wheelMesh = null;
    let wheelRot = 0;
    let wheelTargetRot = 0;
    let mastPennantGeo = null;
    let mastPennantVerts = null;
    let pennantFlutterTimer = 0;
    function addQuarterdeckGeometry(b, isLod, wheelBatch) {
      const segs = isLod ? 10 : 16;
      // Smooth half-arc prow curve projecting +X into open lagoon water:
      // -PI/2 (north/pool flank) -> 0 (open-water tip +X) -> +PI/2 (south/pier flank)
      function bowPt(ang, r) {
        const taper = 1 + 0.08 * Math.pow(Math.cos(ang), 2);
        return [BOW_CX + Math.cos(ang) * r * taper, BOW_CZ + Math.sin(ang) * r];
      }
      function addArcBand(hex, r, y, h, thick) {
        b.rawArcBand(hex, bowPt, r, y, h, thick, segs, -Math.PI * 0.5, Math.PI * 0.5);
      }

      // Smooth continuous curved hull prow with warm lower wood strakes, gold pinstripe, crisp white & navy bands
      addArcBand("#5e3e26", 2.50, DECK_Y - 1.04, 0.34, 0.42);
      addArcBand("#7a5233", 2.65, DECK_Y - 0.73, 0.30, 0.40);
      addArcBand("#966a42", 2.78, DECK_Y - 0.44, 0.28, 0.36);
      addArcBand("#3d2818", 2.83, DECK_Y - 0.30, 0.045, 0.35); // subtle hull seam shadow
      addArcBand("#f4efe6", 2.86, DECK_Y - 0.14, 0.28, 0.32); // crisp ivory-white stripe
      addArcBand("#d8a93e", 2.91, DECK_Y + 0.015, 0.048, 0.33); // fine gold pinstripe between white & navy
      addArcBand("#294d7c", 2.92, DECK_Y + 0.19, 0.34, 0.30); // rich navy band
      addArcBand("#4f331d", 2.98, DECK_Y + 0.40, 0.14, 0.36); // beveled dark mahogany rub rail / gunwale

      // Vertical timber stem post at the open-water nose + iron cap + rope lashing wrap
      const [tipX, tipZ] = bowPt(0, 3.04);
      b.box("#734b2b", tipX, DECK_Y - 0.18, tipZ, 0.34, 1.92, 0.30)
       .box("#4f331d", tipX, DECK_Y + 0.82, tipZ, 0.42, 0.13, 0.38)
       .box("#d4a23c", tipX + 0.16, DECK_Y + 0.82, tipZ, 0.06, 0.07, 0.34);
      if (!isLod) {
        for (let w = 0; w < 2; w++) {
          b.torus("#c9b187", tipX, DECK_Y + 0.57 + w * 0.08, tipZ, 0.21, Math.PI / 2, 0, 0);
        }
      }

      // Open half-arc low warm-timber railing with smooth turned posts, brass collars & cap finials
      const railR = 2.82;
      const postCount = 6;
      for (let i = 0; i <= postCount; i++) {
        const a = -Math.PI * 0.48 + (i / postCount) * (Math.PI * 0.96);
        const [rx, rz] = bowPt(a, railR);
        b.cyl("#7d5029", rx, DECK_Y + 0.68, rz, 0.072, 0.68)
         .cyl("#d4a23c", rx, DECK_Y + 0.44, rz, 0.095, 0.07)
         .cyl("#8d5b32", rx, DECK_Y + 1.10, rz, 0.088, 0.04)
         .cyl("#d4a23c", rx, DECK_Y + 1.14, rz, 0.055, 0.04);
      }
      addArcBand("#9e6b3c", railR, DECK_Y + 1.04, 0.10, 0.24); // wide flat rounded cap rail
      addArcBand("#b5814e", railR, DECK_Y + 1.095, 0.032, 0.18); // soft top highlight bevel
      addArcBand("#82552d", railR, DECK_Y + 0.64, 0.068, 0.11); // lower horizontal rail
      // Crisp contrasting cream/brass deck-edge coaming strip right inside the curved railing
      addArcBand("#f4efe6", 2.66, DECK_Y + 0.08, 0.075, 0.12);
      addArcBand("#d8a93e", 2.59, DECK_Y + 0.085, 0.045, 0.04);

      // Small decorative brass nameplate plaque on the hero (+Z) bow flank
      if (!isLod) {
        const [plX, plZ] = bowPt(0.56, 3.09);
        b.box("#d4a23c", plX, DECK_Y + 0.20, plZ, 0.04, 0.20, 0.64, 0, -0.56, 0)
         .box("#5a3b1f", plX + Math.cos(0.56) * 0.015, DECK_Y + 0.20, plZ + Math.sin(0.56) * 0.015, 0.03, 0.14, 0.56, 0, -0.56, 0);
      }

      // Decorative brass cleats flanking the gunwale rail + timber mooring bollard on north-west apron
      [-0.78, 0.78].forEach((ca) => {
        const [clX, clZ] = bowPt(ca, 2.86);
        b.box("#d4a23c", clX, DECK_Y + 1.12, clZ, 0.06, 0.04, 0.24, 0, -ca, 0)
         .cyl("#a87d24", clX, DECK_Y + 1.09, clZ, 0.03, 0.06);
      });
      b.cyl("#5d4037", BOW_CX - 1.78, DECK_Y + 0.30, BOW_CZ - 2.55, 0.14, 0.58)
       .cyl("#4a3129", BOW_CX - 1.78, DECK_Y + 0.59, BOW_CZ - 2.55, 0.18, 0.055)
       .cyl("#6e4c36", BOW_CX - 1.78, DECK_Y + 0.645, BOW_CZ - 2.55, 0.135, 0.055)
       .torus("#c9b187", BOW_CX - 1.78, DECK_Y + 0.24, BOW_CZ - 2.55, 0.19, Math.PI / 2, 0, 0);

      // Subtle prow deck caulking / radial plank seam accents
      if (!isLod) {
        for (let s = -2; s <= 2; s++) {
          const a = s * 0.28;
          const [sx, sz] = bowPt(a, 1.42);
          b.box("#7b5535", sx, DECK_Y + 0.056, sz, 2.45, 0.008, 0.025, 0, -a, 0);
        }
      }

      // Wooden ship's wheel on tapered timber pedestal centered near front bow overlook (facing +X)
      const whX = BOW_CX + 1.48;
      const whZ = BOW_CZ;
      const whY = DECK_Y + 1.24;
      b.box("#5e3e26", whX, DECK_Y + 0.08, whZ, 0.50, 0.16, 0.64)
       .box("#4f331d", whX, DECK_Y + 0.96, whZ, 0.32, 0.11, 0.40);
      if (isLod) {
        b.taperCyl("#7a4f2b", whX, DECK_Y + 0.55, whZ, 0.12, 0.19, 0.80, 8, 0, 0, 0)
         .cyl("#d4a23c", whX, DECK_Y + 0.20, whZ, 0.20, 0.055)
         .cyl("#d4a23c", whX + 0.16, whY, whZ, 0.13, 0.15, 0, 0, Math.PI / 2)
         .sph("#f0c954", whX + 0.24, whY, whZ, 0.055, 0.075, 0.075)
         .torus("#633a1d", whX + 0.16, whY, whZ, 0.53, 0, Math.PI / 2, 0)
         .torus("#d4a23c", whX + 0.16, whY, whZ, 0.39, 0, Math.PI / 2, 0);
      } else {
        b.taperCyl("#7a4f2b", whX, DECK_Y + 0.55, whZ, 0.12, 0.19, 0.80, 8, 0, 0, 0)
         .cyl("#d4a23c", whX, DECK_Y + 0.20, whZ, 0.20, 0.055);
        const wb = wheelBatch || b;
        const ox = wheelBatch ? 0 : whX + 0.16;
        const oy = wheelBatch ? 0 : whY;
        const oz = wheelBatch ? 0 : whZ;
        wb.cyl("#d4a23c", ox, oy, oz, 0.13, 0.15, 0, 0, Math.PI / 2)
          .sph("#f0c954", ox + 0.08, oy, oz, 0.055, 0.075, 0.075)
          .torusSmooth("#633a1d", ox, oy, oz, 0.53, 0, Math.PI / 2, 0, true)
          .torus("#d4a23c", ox, oy, oz, 0.39, 0, Math.PI / 2, 0);
      }
      // 8 turned spokes extending outward into crisp grab handles
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        if (isLod) {
          if (i === 2) {
            b.cyl("#c62828", whX + 0.16, whY + Math.sin(a) * 0.42, whZ + Math.cos(a) * 0.42, 0.038, 0.68, -a + Math.PI / 2, 0, 0)
             .sph("#c62828", whX + 0.16, whY + Math.sin(a) * 0.84, whZ + Math.cos(a) * 0.84, 0.064, 0.064, 0.064);
          } else {
            b.cyl("#85522b", whX + 0.16, whY + Math.sin(a) * 0.38, whZ + Math.cos(a) * 0.38, 0.028, 0.76, -a + Math.PI / 2, 0, 0);
          }
        } else {
          const wb = wheelBatch || b;
          const ox = wheelBatch ? 0 : whX + 0.16;
          const oy = wheelBatch ? 0 : whY;
          const oz = wheelBatch ? 0 : whZ;
          if (i === 2) {
            // Non-symmetric king spoke (top at 0°, bottom at 180°): chunky beveled crimson leather grip + brass cap
            wb.cyl("#c62828", ox, oy + Math.sin(a) * 0.42, oz + Math.cos(a) * 0.42, 0.038, 0.68, -a + Math.PI / 2, 0, 0)
              .cyl("#d4a23c", ox, oy + Math.sin(a) * 0.54, oz + Math.cos(a) * 0.54, 0.056, 0.075, -a + Math.PI / 2, 0, 0)
              .cyl("#c62828", ox, oy + Math.sin(a) * 0.67, oz + Math.cos(a) * 0.67, 0.052, 0.16, -a + Math.PI / 2, 0, 0)
              .cyl("#d4a23c", ox, oy + Math.sin(a) * 0.76, oz + Math.cos(a) * 0.76, 0.062, 0.045, -a + Math.PI / 2, 0, 0)
              .sph("#c62828", ox, oy + Math.sin(a) * 0.84, oz + Math.cos(a) * 0.84, 0.068, 0.068, 0.068)
              .cyl("#ffd54a", ox, oy + Math.sin(a) * 0.90, oz + Math.cos(a) * 0.90, 0.044, 0.04, -a + Math.PI / 2, 0, 0);
          } else {
            wb.cyl("#85522b", ox, oy + Math.sin(a) * 0.38, oz + Math.cos(a) * 0.38, 0.028, 0.76, -a + Math.PI / 2, 0, 0)
              .sph("#9e6b3c", ox, oy + Math.sin(a) * 0.76, oz + Math.cos(a) * 0.76, 0.044, 0.044, 0.044);
          }
        }
      }

      // Smooth rounded red-and-white life ring mounted on outside front-south prow
      const lrX = BOW_CX + 3.32;
      const lrY = DECK_Y + 0.50;
      const lrZ = BOW_CZ + 0.78;
      const lrAngY = -0.24;
      const lrSegs = isLod ? 2 : 3;
      const lrTube = isLod ? 6 : 6;
      for (let i = 0; i < 8; i++) {
        const a0 = (i / 8) * Math.PI * 2;
        const a1 = ((i + 1) / 8) * Math.PI * 2;
        const col = i % 2 === 0 ? "#d94330" : "#f7f4ee";
        b.torusArc(col, lrX, lrY, lrZ, 0.37, 0.115, a0, a1, lrSegs, lrTube, lrAngY);
      }
      // Subtle grab-line rope loop + hanging strap up to top cap rail
      b.box("#c9b187", lrX - 0.13, lrY + 0.56, lrZ - 0.02, 0.055, 0.36, 0.055, 0, lrAngY, 0.34);

      // Coiled rope resting on north side dock apron (+ smaller rope coil near mast base)
      if (!isLod) {
        for (let r = 0; r < 2; r++) {
          b.torus("#c9b187", BOW_CX - 0.55, DECK_Y + 0.09 + r * 0.068, BOW_CZ - 2.38, 0.35 - r * 0.085, Math.PI / 2, 0, 0);
        }
        b.box("#c9b187", BOW_CX - 0.35, DECK_Y + 0.08, BOW_CZ - 2.02, 0.085, 0.055, 0.42, 0, 0.45, 0);
        b.torus("#c9b187", MAST_X + 0.38, DECK_Y + 0.08, MAST_Z - 0.52, 0.23, Math.PI / 2, 0, 0);
      }

      // Tapered smooth mast tucked off to the south flank with iron collars, base rope wrap, yard & furled sail folds
      if (isLod) {
        b.taperCyl("#7d5029", MAST_X, DECK_Y + 3.55, MAST_Z, 0.105, 0.17, 6.9, 8, 0, 0, 0)
         .cyl("#5c3d24", MAST_X, DECK_Y + 0.24, MAST_Z, 0.24, 0.34)
         .cyl("#3f474d", MAST_X, DECK_Y + 1.85, MAST_Z, 0.16, 0.07)
         .cyl("#3f474d", MAST_X, DECK_Y + 4.85, MAST_Z, 0.135, 0.09)
         .cyl("#8f5f35", MAST_X + 0.18, DECK_Y + 4.85, MAST_Z, 0.072, 2.95, Math.PI / 2, 0, 0)
         .sph("#d4a23c", MAST_X + 0.18, DECK_Y + 4.85, MAST_Z - 1.50, 0.065, 0.065, 0.065)
         .sph("#d4a23c", MAST_X + 0.18, DECK_Y + 4.85, MAST_Z + 1.50, 0.065, 0.065, 0.065);
      } else {
        b.taperCyl("#7d5029", MAST_X, DECK_Y + 3.55, MAST_Z, 0.105, 0.17, 6.9, 8, 0, 0, 0)
         .cylSmooth("#5c3d24", MAST_X, DECK_Y + 0.24, MAST_Z, 0.24, 0.34)
         .cyl("#3f474d", MAST_X, DECK_Y + 1.85, MAST_Z, 0.16, 0.07)
         .cyl("#3f474d", MAST_X, DECK_Y + 4.85, MAST_Z, 0.135, 0.09)
         .torus("#c9b187", MAST_X, DECK_Y + 0.44, MAST_Z, 0.19, Math.PI / 2, 0, 0)
         .cylSmooth("#8f5f35", MAST_X + 0.18, DECK_Y + 4.85, MAST_Z, 0.072, 2.95, Math.PI / 2, 0, 0)
         .sph("#d4a23c", MAST_X + 0.18, DECK_Y + 4.85, MAST_Z - 1.50, 0.065, 0.065, 0.065)
         .sph("#d4a23c", MAST_X + 0.18, DECK_Y + 4.85, MAST_Z + 1.50, 0.065, 0.065, 0.065);
      }
      // Mast-top brass ball finial + 3-segment crimson/gold pennant (zero extra draw calls; flutters on wheel turn)
      b.sph("#e8c35b", MAST_X, DECK_Y + 7.05, MAST_Z, 0.085, 0.085, 0.085)
       .box("#d93829", MAST_X + 0.28, DECK_Y + 6.86, MAST_Z, 0.40, 0.28, 0.036)
       .box("#e8c35b", MAST_X + 0.66, DECK_Y + 6.86, MAST_Z, 0.36, 0.20, 0.032)
       .box("#d93829", MAST_X + 1.00, DECK_Y + 6.86, MAST_Z, 0.32, 0.11, 0.028);
      // Furled cream sail bundle hanging beneath the yard with 5 tie-straps
      if (isLod) {
        b.cyl("#f2e9d4", MAST_X + 0.22, DECK_Y + 4.63, MAST_Z - 0.85, 0.18, 0.82, Math.PI / 2, 0, 0)
         .cyl("#e8dcc2", MAST_X + 0.22, DECK_Y + 4.58, MAST_Z - 0.28, 0.155, 0.52, Math.PI / 2, 0, 0)
         .cyl("#f2e9d4", MAST_X + 0.22, DECK_Y + 4.60, MAST_Z + 0.28, 0.16, 0.54, Math.PI / 2, 0, 0)
         .cyl("#e8dcc2", MAST_X + 0.22, DECK_Y + 4.63, MAST_Z + 0.85, 0.18, 0.82, Math.PI / 2, 0, 0);
      } else {
        b.cylSmooth("#f2e9d4", MAST_X + 0.22, DECK_Y + 4.63, MAST_Z - 0.85, 0.18, 0.82, Math.PI / 2, 0, 0)
         .cylSmooth("#e8dcc2", MAST_X + 0.22, DECK_Y + 4.58, MAST_Z - 0.28, 0.155, 0.52, Math.PI / 2, 0, 0)
         .cylSmooth("#f2e9d4", MAST_X + 0.22, DECK_Y + 4.60, MAST_Z + 0.28, 0.16, 0.54, Math.PI / 2, 0, 0)
         .cylSmooth("#e8dcc2", MAST_X + 0.22, DECK_Y + 4.63, MAST_Z + 0.85, 0.18, 0.82, Math.PI / 2, 0, 0);
        [-1.08, -0.56, 0.0, 0.56, 1.08].forEach((sz) => {
          b.torus("#9b7c4e", MAST_X + 0.22, DECK_Y + 4.61, MAST_Z + sz, 0.17, 0, 0, 0);
        });
      }
      // Simple rope stays & crisp 6-rung ratline ladder on mast side stay
      b.cyl("#d4c29c", MAST_X + 1.05, DECK_Y + 3.4, MAST_Z + 0.12, 0.024, 6.2, 0, 0, 0.34)
       .cyl("#d4c29c", MAST_X + 0.12, DECK_Y + 3.1, MAST_Z - 0.55, 0.024, 5.9, -0.22, 0, 0)
       .cyl("#d4c29c", MAST_X + 0.45, DECK_Y + 3.1, MAST_Z - 0.82, 0.024, 5.8, -0.24, 0, 0.06);
      if (!isLod) {
        for (let r = 0; r < 6; r++) {
          const t = (r + 1) / 7;
          const ry = DECK_Y + 0.95 + t * 3.45;
          const rz = MAST_Z - 0.80 + t * 0.44;
          b.box("#c9b187", MAST_X + 0.28, ry, rz, 0.34, 0.036, 0.036, 0, 0.3, 0);
        }
      }

      // Tiny triangular pennant string tucked under the lodge seaward (+X) eave with sagged rope cord
      const pennCols = ["#e04f3e", "#f2c138", "#2f9bb0", "#f0e6cf", "#e04f3e"];
      if (!isLod) {
        for (let i = 0; i < 4; i++) {
          const t0 = i / 4, t1 = (i + 1) / 4, tm = (t0 + t1) * 0.5;
          const pz = LODGE_Z - 1.35 + tm * 2.7;
          const sag = Math.sin(tm * Math.PI) * 0.18;
          b.cyl("#d4c29c", LODGE_X + 4.32, DECK_Y + 3.58 - sag, pz, 0.014, 0.72, Math.PI / 2, 0, 0);
        }
      }
      for (let i = 0; i < 5; i++) {
        const t = i / 4;
        const pz = LODGE_Z - 1.35 + t * 2.7;
        const sag = Math.sin(t * Math.PI) * 0.18;
        b.cone(pennCols[i], LODGE_X + 4.32, DECK_Y + 3.42 - sag, pz, 0.14, 0.32, Math.PI, 0, 0);
      }

      // Iron bracket arm for the warm hanging lantern on the seaward lodge facade
      if (!isLod) {
        b.box("#3b3f44", LODGE_X + 4.22, DECK_Y + 2.68, LODGE_Z + 1.65, 0.28, 0.045, 0.045)
         .box("#3b3f44", LODGE_X + 4.32, DECK_Y + 2.62, LODGE_Z + 1.65, 0.04, 0.14, 0.04);
      }

      // Brass binnacle / compass pedestal flanking north side of the Quarterdeck entry
      const binX = BOW_CX - 1.75;
      const binZ = BOW_CZ - 1.85;
      if (isLod) {
        b.cyl("#a87d24", binX, DECK_Y + 0.08, binZ, 0.24, 0.16)
         .cyl("#cfa036", binX, DECK_Y + 0.54, binZ, 0.11, 0.82)
         .sph("#cfa036", binX, DECK_Y + 1.02, binZ, 0.20, 0.22, 0.20)
         .cyl("#f7f4eb", binX + 0.14, DECK_Y + 1.08, binZ, 0.14, 0.05, 0, 0, -Math.PI * 0.38);
      } else {
        b.cyl("#a87d24", binX, DECK_Y + 0.07, binZ, 0.26, 0.14)
         .cyl("#cfa036", binX, DECK_Y + 0.18, binZ, 0.20, 0.08)
         .taperCyl("#cfa036", binX, DECK_Y + 0.58, binZ, 0.095, 0.14, 0.72, 8, 0, 0, 0)
         .cyl("#e8c35b", binX, DECK_Y + 0.94, binZ, 0.17, 0.06)
         .sphSmooth("#d4a23c", binX, DECK_Y + 1.06, binZ, 0.20, 0.22, 0.20)
         .cyl("#f7f4eb", binX + 0.14, DECK_Y + 1.08, binZ, 0.14, 0.045, 0, 0, -Math.PI * 0.38)
         .box("#c62828", binX + 0.17, DECK_Y + 1.09, binZ, 0.025, 0.09, 0.02, 0, 0, -Math.PI * 0.38);
      }
    }

    {
      const g = new K.Group();
      g.name = "lodge-part-bowdeck";
      const db = createBatch(K);
      // Rectangular porch apron flush against lodge +X deck edge + true half-arc curved bow deck
      db.box("#ffffff", LODGE_X + 5.55, DECK_Y - 0.05, LODGE_Z, 2.75, 0.2, 6.2);
      const bowDeckSegs = 12;
      for (let i = 0; i < bowDeckSegs; i++) {
        const a0 = -Math.PI * 0.5 + (i / bowDeckSegs) * Math.PI;
        const a1 = -Math.PI * 0.5 + ((i + 1) / bowDeckSegs) * Math.PI;
        const am = (a0 + a1) * 0.5;
        const rMid = 1.48;
        const taper = 1 + 0.08 * Math.pow(Math.cos(am), 2);
        const px = BOW_CX + Math.cos(am) * rMid * 0.92 * taper;
        const pz = BOW_CZ + Math.sin(am) * rMid * 0.92;
        db.box("#ffffff", px, DECK_Y - 0.05, pz, 2.92, 0.2, 0.95, 0, -am, 0);
      }
      const _dm = db.build({ map: deckTex, roughness: 0.78 }); _dm.castShadow = false; g.add(_dm);

      const b = createBatch(K);
      const wb = createBatch(K);
      addQuarterdeckGeometry(b, false, wb);
      const gGlow = createBatch(K);
      addLantern(b, LODGE_X + 4.32, DECK_Y + 2.45, LODGE_Z + 1.65, gGlow);
      const bowMainMesh = b.build();
      bowMainMesh.name = "lodge-bowdeck-main";
      bowMainMesh.userData = bowMainMesh.userData || {};
      bowMainMesh.userData.hlKeepDynamic = 1;
      g.add(bowMainMesh);
      if (bowMainMesh.geometry && bowMainMesh.geometry.attributes && bowMainMesh.geometry.attributes.position) {
        const pAttr = bowMainMesh.geometry.attributes.position;
        const pVerts = [];
        for (let vi = 0; vi < pAttr.count; vi++) {
          const vx = pAttr.getX(vi), vy = pAttr.getY(vi), vz = pAttr.getZ(vi);
          if (vy >= DECK_Y + 6.66 && vy <= DECK_Y + 7.06 && vx >= MAST_X + 0.06 && vx <= MAST_X + 1.22 && Math.abs(vz - MAST_Z) <= 0.08) {
            const u = Math.max(0, Math.min(1, (vx - (MAST_X + 0.08)) / 1.08));
            pVerts.push({ i: vi, x: vx, y: vy, z: vz, u });
          }
        }
        if (pVerts.length) {
          mastPennantGeo = bowMainMesh.geometry;
          mastPennantVerts = pVerts;
        }
      }
      wheelMesh = wb.build();
      wheelMesh.name = "lodge-bowdeck-wheel";
      wheelMesh.position.set(BOW_CX + 1.48 + 0.16, DECK_Y + 1.24, BOW_CZ);
      if (wheelMesh.material && wheelMesh.material.emissive) {
        wheelMesh.material.emissive.setHex(0xffd54f);
        wheelMesh.material.emissiveIntensity = 0;
      }
      g.add(wheelMesh);
      buildGlow(gGlow, g, "lodge-bowdeck-glow");
      partsGroup.bowdeck = g;
      rootGrp.add(g);
    }

    // 7. Part 5: Striped Hammock (tucked on SW deck apron, clear of Quarterdeck & pier), Brass Lanterns & Life-Ring
    {
      const g = new K.Group();
      g.name = "lodge-part-hammock";
      const b = createBatch(K);
      const hmZ = LODGE_Z + 3.92;
      b.cyl("#6e4422", LODGE_X - 4.45, DECK_Y + 0.95, hmZ, 0.11, 1.9)
       .cyl("#6e4422", LODGE_X - 0.05, DECK_Y + 0.95, hmZ, 0.11, 1.9);
      const hCols = ["#ff7043", "#ffd54a", "#26c6da", "#ff5c8a", "#ffd54a", "#ff7043"];
      for (let i = 0; i < 6; i++) {
        const t = i / 5;
        const hx = LODGE_X - 3.95 + t * 3.4;
        const hy = DECK_Y + 1.1 + Math.pow((t - 0.5) * 2, 2) * 0.52;
        b.box(hCols[i], hx, hy, hmZ, 0.72, 0.08, 1.08, 0, 0, (t - 0.5) * 0.5);
      }
      b.sph("#fff8e1", LODGE_X - 3.65, DECK_Y + 1.48, hmZ, 0.32, 0.15, 0.38);
      // Warm glowing harbor lanterns on porch posts & bow rail (shared sunset glow)
      const hgb = createBatch(K);
      addLantern(b, LODGE_X - 4.75, DECK_Y + 2.65, LODGE_Z + 3.4, hgb);
      addLantern(b, LODGE_X - 4.75, DECK_Y + 2.65, LODGE_Z - 3.4, hgb);
      addLantern(b, BOW_CX + 0.65, DECK_Y + 1.32, BOW_CZ - 2.65, hgb);
      // Red & white life ring
      b.torusSmooth("#e53935", LODGE_X - 4.18, DECK_Y + 2.18, LODGE_Z + 2.25, 0.40, 0, Math.PI / 2, 0, true)
       .torusSmooth("#ffffff", LODGE_X - 4.18, DECK_Y + 2.18, LODGE_Z + 2.25, 0.40, Math.PI / 2, Math.PI / 2, 0, true);
      g.add(b.build());
      buildGlow(hgb, g, "lodge-hammock-glow");
      partsGroup.hammock = g;
      rootGrp.add(g);
    }

    // 8. Part 6: Boardwalk, Shingled Boathouse, Open Slip, Fenders & Cleats
    {
      const g = new K.Group();
      g.name = "lodge-part-boathouse";
      const db = createBatch(K);
      // Connector pier + main spine + 5-slip Captain's Deck finger piers
      db.box("#ffffff", LODGE_X + 2.5, DECK_Y - 0.1, LODGE_Z + 7.2, 2.7, 0.2, 7.6)
        .box("#ffffff", BH_X + 4.55, DECK_Y - 0.1, 21.6, 16.0, 0.2, 1.65)
        .box("#ffffff", BH_X - 3.0, DECK_Y - 0.1, BH_Z - 0.2, 1.8, 0.2, 7.4)   // Finger 1/2 (Boathouse west apron)
        .box("#ffffff", BH_X + 3.0, DECK_Y - 0.1, BH_Z - 0.2, 1.8, 0.2, 7.4)   // Finger 2/3 (Boathouse east apron)
        .box("#ffffff", BH_X + 7.3, DECK_Y - 0.1, BH_Z - 0.2, 1.55, 0.2, 7.4)  // Finger 3/4
        .box("#ffffff", BH_X + 11.7, DECK_Y - 0.1, BH_Z - 0.2, 1.7, 0.2, 7.4); // Finger 4/5 (outer launch slip)
      const _dm = db.build({ map: deckTex, roughness: 0.78 }); _dm.castShadow = false; g.add(_dm);
      // 5-slip pier pilings & color-coded slip marker caps (batched cleanly)
      const pSlip = createBatch(K);
      const slipColors = ["#26c6da", "#ff7043", "#ffd54a", "#1da6a8", "#66bb6a"];
      [BH_X + 7.3, BH_X + 11.7].forEach((fx) => {
        [BH_Z - 3.1, BH_Z + 0.1, BH_Z + 3.2].forEach((fz) => {
          pSlip.cylSmooth("#6e4422", fx, 0.18, fz, 0.21, 2.25)
               .cylSmooth("#4f3825", fx, CA.waterY + 0.08, fz, 0.235, 0.34)
               .cylSmooth("#3f474d", fx, DECK_Y - 0.34, fz, 0.23, 0.07);
        });
      });
      slipColors.forEach((sc, si) => {
        const mx = si === 0 ? BH_X - 3.0 : (si === 1 ? BH_X + 3.0 : (si === 2 ? BH_X + 7.3 : (si === 3 ? BH_X + 11.7 : BH_X + 11.7)));
        const mz = si === 4 ? BH_Z - 3.3 : BH_Z + 3.35;
        pSlip.cylSmooth("#5d4037", mx, DECK_Y + 0.42, mz, 0.13, 0.84)
             .cyl(sc, mx, DECK_Y + 0.88, mz, 0.165, 0.12)
             .cyl("#fffdf7", mx, DECK_Y + 0.96, mz, 0.11, 0.06);
      });
      g.add(pSlip.build());

      const wb = createBatch(K);
      wb.box("#fff2b2", BH_X - 3.25, DECK_Y + 1.55, BH_Z, 0.55, 3.1, 6.2)
        .box("#fff2b2", BH_X + 3.25, DECK_Y + 1.55, BH_Z, 0.55, 3.1, 6.2)
        .box("#fff2b2", BH_X, DECK_Y + 1.55, BH_Z - 3.0, 7.0, 3.1, 0.55);
      g.add(wb.build({ map: clapTex, roughness: 0.72 }));

      const rb = createBatch(K);
      rb.box("#ffffff", BH_X - 1.95, DECK_Y + 3.7, BH_Z, 4.75, 0.28, 7.2, 0, 0, 0.52)
        .box("#ffffff", BH_X + 1.95, DECK_Y + 3.7, BH_Z, 4.75, 0.28, 7.2, 0, 0, -0.52);
      g.add(rb.build({ map: shingleTex, roughness: 0.55, metalness: 0.12 }));

      const b = createBatch(K);
      b.box("#ffffff", BH_X, DECK_Y + 4.82, BH_Z, 0.34, 0.26, 7.4)
       .box("#fff2b2", BH_X, DECK_Y + 3.25, BH_Z + 2.95, 4.8, 0.56, 0.25)
       .box("#fff2b2", BH_X, DECK_Y + 3.76, BH_Z + 2.95, 3.25, 0.54, 0.25)
       .box("#fff2b2", BH_X, DECK_Y + 4.24, BH_Z + 2.95, 1.65, 0.5, 0.25)
       // Mooring bollards with chunky 2-step chamfered caps & rope wraps
       .cylSmooth("#5d4037", BH_X - 3.35, DECK_Y + 0.32, BH_Z + 3.4, 0.16, 0.62)
       .cyl("#4a3129", BH_X - 3.35, DECK_Y + 0.63, BH_Z + 3.4, 0.20, 0.055)
       .cyl("#6e4c36", BH_X - 3.35, DECK_Y + 0.685, BH_Z + 3.4, 0.15, 0.055)
       .torus("#d8b989", BH_X - 3.35, DECK_Y + 0.16, BH_Z + 3.4, 0.22, Math.PI / 2, 0, 0)
       .cylSmooth("#5d4037", BH_X + 3.35, DECK_Y + 0.32, BH_Z + 3.4, 0.16, 0.62)
       .cyl("#4a3129", BH_X + 3.35, DECK_Y + 0.63, BH_Z + 3.4, 0.20, 0.055)
       .cyl("#6e4c36", BH_X + 3.35, DECK_Y + 0.685, BH_Z + 3.4, 0.15, 0.055)
       .torus("#d8b989", BH_X + 3.35, DECK_Y + 0.16, BH_Z + 3.4, 0.22, Math.PI / 2, 0, 0)
       // Connector pier side-apron bollard with 2-step cap + rope wrap
       .cylSmooth("#5d4037", LODGE_X + 1.38, DECK_Y + 0.28, LODGE_Z + 6.95, 0.13, 0.56)
       .cyl("#4a3129", LODGE_X + 1.38, DECK_Y + 0.56, LODGE_Z + 6.95, 0.17, 0.05)
       .cyl("#6e4c36", LODGE_X + 1.38, DECK_Y + 0.61, LODGE_Z + 6.95, 0.125, 0.05)
       .torus("#c9b187", LODGE_X + 1.38, DECK_Y + 0.18, LODGE_Z + 6.95, 0.18, Math.PI / 2, 0, 0)
       // Boarding ladder rails & rungs into the lagoon
       .cyl("#dfe8ec", BH_X - 2.15, DECK_Y - 0.55, BH_Z + 2.85, 0.045, 1.65)
       .cyl("#dfe8ec", BH_X - 2.15, DECK_Y - 0.55, BH_Z + 3.35, 0.045, 1.65)
       .cyl("#dfe8ec", BH_X - 2.15, DECK_Y - 0.15, BH_Z + 3.1, 0.035, 0.52, Math.PI / 2, 0, 0)
       .cyl("#dfe8ec", BH_X - 2.15, DECK_Y - 0.55, BH_Z + 3.1, 0.035, 0.52, Math.PI / 2, 0, 0)
       .cyl("#dfe8ec", BH_X - 2.15, DECK_Y - 0.95, BH_Z + 3.1, 0.035, 0.52, Math.PI / 2, 0, 0);
      // Rounded red-and-white life-ring buoy on boathouse front & coiled rope on side apron
      for (let i = 0; i < 8; i++) {
        b.torusArc(i % 2 === 0 ? "#d94330" : "#f7f4ee", BH_X + 3.25, DECK_Y + 1.55, BH_Z + 3.18, 0.34, 0.10, (i / 8) * Math.PI * 2, ((i + 1) / 8) * Math.PI * 2, 3, 6, Math.PI / 2);
      }
      b.torus("#c9b187", BH_X + 3.05, DECK_Y + 0.06, BH_Z + 1.35, 0.24, Math.PI / 2, 0, 0);
      addPorthole(b, BH_X, DECK_Y + 3.75, BH_Z + 3.12, 0.58, 0, true);
      addLantern(b, BH_X - 2.65, DECK_Y + 2.35, BH_Z + 3.1, null, true);
      addLantern(b, BH_X + 2.65, DECK_Y + 2.35, BH_Z + 3.1, null, true);
      // Smooth arrival sign post frame facing the connector pier ("Harbor Isle")
      b.cylSmooth("#7d5029", LODGE_X + 3.68, DECK_Y + 0.78, LODGE_Z + 6.95, 0.08, 1.56);
      // Smooth heavy pilings, rubber dock fenders & brass cleats
      [BH_X - 3.25, BH_X + 3.25].forEach((px) => {
        [BH_Z - 3.2, BH_Z, BH_Z + 3.2].forEach((pz) => {
          b.cylSmooth("#6e4422", px, 0.18, pz, 0.24, 2.3)
           .cylSmooth("#4f3825", px, CA.waterY + 0.08, pz, 0.265, 0.34)
           .cylSmooth("#3f474d", px, DECK_Y - 0.35, pz, 0.258, 0.07);
        });
      });
      [BH_Z - 1.5, BH_Z + 1.5].forEach((fz) => {
        b.cyl("#263238", BH_X - 2.15, CA.waterY + 0.52, fz, 0.18, 0.65)
         .cyl("#263238", BH_X + 2.15, CA.waterY + 0.52, fz, 0.18, 0.65)
         .box("#d4a23c", BH_X - 2.6, DECK_Y + 0.12, fz, 0.14, 0.1, 0.42);
      });
      g.add(b.build());

      const dockSignTex = makeSignTex(K, "BOATHOUSE", "Press E: Boats", "#d95d39");
      const dockSign = new K.Mesh(new K.Plane(2.45, 0.88), new K.Basic({ map: dockSignTex, side: 2 }));
      dockSign.name = "lodge-bh-sign";
      dockSign.position.set(BH_X - 3.0, DECK_Y + 1.88, BH_Z + 3.15);
      dockSign.rotation.y = 0;
      dockSign.userData.packKeep = 1;
      dockSign.userData.keepUnpacked = true;
      dockSign.userData.noMerge = true;
      if (sharedLagoonRef) sharedLagoonRef.add(dockSign); else g.add(dockSign);

      // Crisp unlit-basic "HARBOR ISLE" arrival sign on the connector pier edge
      const hiSignTex = makeSignTex(K, "HARBOR ISLE", "Welcome Ashore", "#1c8ca6");
      const hiSign = new K.Mesh(new K.Plane(1.95, 0.72), new K.Basic({ map: hiSignTex, side: 2 }));
      hiSign.name = "lodge-harbor-isle-sign";
      hiSign.position.set(LODGE_X + 3.68, DECK_Y + 1.88, LODGE_Z + 6.95);
      hiSign.rotation.y = Math.PI / 2;
      hiSign.userData.packKeep = 1;
      hiSign.userData.keepUnpacked = true;
      hiSign.userData.noMerge = true;
      if (sharedLagoonRef) sharedLagoonRef.add(hiSign); else g.add(hiSign);

      partsGroup.boathouse = g;
      rootGrp.add(g);
    }

    // 9. Part 7: Upgraded Pool Terrace (Tiled Interior, Water Slide, Umbrellas, Loungers & Tiki Torches)
    {
      const g = new K.Group();
      g.name = "lodge-part-pool";
      const db = createBatch(K);
      db.box("#ffffff", POOL_X, DECK_Y - 0.1, POOL_Z, 9.6, 0.24, 7.6)
        .box("#ffffff", POOL_X, DECK_Y - 0.1, (POOL_Z + LODGE_Z) / 2, 3.6, 0.22, 4.6);
      const _dm = db.build({ map: deckTex, roughness: 0.78 }); _dm.castShadow = false; g.add(_dm);

      // Tiled pool interior + shimmering surface
      const poolMesh = new K.Mesh(
        new K.Box(5.6, 0.16, 4.0),
        new K.Standard({
          map: poolTileTex,
          emissive: 0x0b7388,
          emissiveIntensity: 0.24,
          roughness: 0.16,
          metalness: 0.14
        })
      );
      poolMesh.position.set(POOL_X, DECK_Y + 0.04, POOL_Z);
      poolMesh.castShadow = false;
      poolMesh.receiveShadow = true;
      g.add(poolMesh);

      const b = createBatch(K);
      // White coping rim
      b.box("#ffffff", POOL_X, DECK_Y + 0.12, POOL_Z + 2.08, 6.0, 0.18, 0.24)
       .box("#ffffff", POOL_X, DECK_Y + 0.12, POOL_Z - 2.08, 6.0, 0.18, 0.24)
       .box("#ffffff", POOL_X - 2.88, DECK_Y + 0.12, POOL_Z, 0.24, 0.18, 4.2)
       .box("#ffffff", POOL_X + 2.88, DECK_Y + 0.12, POOL_Z, 0.24, 0.18, 4.2);
      // Smooth pool pilings with waterline collar
      [POOL_X - 4.2, POOL_X + 4.2].forEach((px) => {
        [POOL_Z - 3.2, POOL_Z + 3.2].forEach((pz) => {
          b.cylSmooth("#7d4f28", px, 0.18, pz, 0.22, 2.25)
           .cylSmooth("#4f3825", px, CA.waterY + 0.08, pz, 0.245, 0.34);
        });
      });
      // Curved blue-and-yellow water slide with smooth ladder & handrails
      b.cylSmooth("#7d5029", POOL_X + 3.9, DECK_Y + 1.05, POOL_Z - 1.5, 0.12, 2.1)
       .cylSmooth("#7d5029", POOL_X + 3.9, DECK_Y + 1.05, POOL_Z - 0.5, 0.12, 2.1)
       .box("#1e8ca6", POOL_X + 3.9, DECK_Y + 2.1, POOL_Z - 1.0, 1.05, 0.14, 1.35)
       .box("#ffca28", POOL_X + 2.95, DECK_Y + 1.15, POOL_Z - 1.0, 2.75, 0.18, 0.85, 0, 0, 0.62)
       .box("#1e8ca6", POOL_X + 2.95, DECK_Y + 1.32, POOL_Z - 1.42, 2.75, 0.18, 0.09, 0, 0, 0.62)
       .box("#1e8ca6", POOL_X + 2.95, DECK_Y + 1.32, POOL_Z - 0.58, 2.75, 0.18, 0.09, 0, 0, 0.62)
       .box("#dfe8ec", POOL_X + 4.35, DECK_Y + 0.6, POOL_Z - 1.0, 0.08, 0.08, 0.9)
       .box("#dfe8ec", POOL_X + 4.35, DECK_Y + 1.1, POOL_Z - 1.0, 0.08, 0.08, 0.9)
       .box("#dfe8ec", POOL_X + 4.35, DECK_Y + 1.6, POOL_Z - 1.0, 0.08, 0.08, 0.9);
      // Diving board
      b.box("#ffffff", POOL_X - 3.3, DECK_Y + 0.42, POOL_Z, 1.65, 0.1, 0.6)
       .cyl("#dfe8ec", POOL_X - 3.8, DECK_Y + 0.2, POOL_Z, 0.12, 0.4);
      // Rounded sun loungers with folded towels
      [-1.7, 1.7].forEach((ox, idx) => {
        b.box("#fff8e1", POOL_X + ox, DECK_Y + 0.22, POOL_Z - 2.9, 1.75, 0.22, 0.78)
         .box("#fff8e1", POOL_X + ox - 0.58, DECK_Y + 0.44, POOL_Z - 2.9, 0.55, 0.16, 0.78, 0, 0, -0.5)
         .box(idx === 0 ? "#ff7043" : "#26c6da", POOL_X + ox + 0.2, DECK_Y + 0.35, POOL_Z - 2.9, 0.95, 0.06, 0.62);
      });
      // Smooth striped beach umbrellas with brass finial tips
      [POOL_X - 3.7, POOL_X + 3.7].forEach((ux, i) => {
        b.cylSmooth("#7d5029", ux, DECK_Y + 1.35, POOL_Z + 2.4, 0.07, 2.7)
         .cone(i === 0 ? "#ff7043" : "#1e8ca6", ux, DECK_Y + 2.75, POOL_Z + 2.4, 1.55, 0.65)
         .cone("#fff8e1", ux, DECK_Y + 2.78, POOL_Z + 2.4, 1.05, 0.5)
         .sphSmooth("#d4a23c", ux, DECK_Y + 3.10, POOL_Z + 2.4, 0.07);
      });
      // Warm glowing tiki torches on deck corners (flames in shared sunset glow)
      const pgb = createBatch(K);
      [[POOL_X - 4.4, POOL_Z - 3.3], [POOL_X + 4.4, POOL_Z - 3.3], [POOL_X - 4.4, POOL_Z + 3.3]].forEach(([tx, tz]) => {
        b.cylSmooth("#6e4422", tx, DECK_Y + 0.85, tz, 0.068, 1.7)
         .taperCyl("#b8844c", tx, DECK_Y + 1.66, tz, 0.16, 0.10, 0.24, 12, 0, 0, 0);
        pgb.sphSmooth("#ffca28", tx, DECK_Y + 1.88, tz, 0.13, 0.2, 0.13);
      });
      // Cheerful smooth beach ball near loungers
      b.sphSmooth("#ff5252", POOL_X + 0.1, DECK_Y + 0.34, POOL_Z - 2.85, 0.26, 0.26, 0.26)
       .sphSmooth("#fff8e1", POOL_X + 0.12, DECK_Y + 0.36, POOL_Z - 2.83, 0.22, 0.22, 0.22);
      g.add(b.build());
      buildGlow(pgb, g, "lodge-pool-glow");
      partsGroup.pool = g;
      rootGrp.add(g);
    }

    // 10. Interior unlock indicator groups + Crow's-Nest lookout platform
    ["greatroom", "quarters", "guestbunk", "gameroom"].forEach((id) => {
      const g = new K.Group();
      g.name = "lodge-part-" + id;
      partsGroup[id] = g;
      rootGrp.add(g);
    });
    {
      const g = new K.Group();
      g.name = "lodge-part-crowsnest";
      const b = createBatch(K);
      b.cylSmooth("#7d5029", MAST_X, DECK_Y + 5.85, MAST_Z, 1.05, 0.20)
       .cylSmooth("#5c3d24", MAST_X, DECK_Y + 5.73, MAST_Z, 1.09, 0.06)
       .torusSmooth("#fff8e1", MAST_X, DECK_Y + 6.50, MAST_Z, 1.0, Math.PI / 2, 0, 0, true);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        b.cylSmooth("#fff8e1", MAST_X + Math.cos(a) * 0.96, DECK_Y + 6.18, MAST_Z + Math.sin(a) * 0.96, 0.055, 0.68)
         .cylSmooth("#d4a23c", MAST_X + Math.cos(a) * 0.96, DECK_Y + 5.95, MAST_Z + Math.sin(a) * 0.96, 0.072, 0.05);
      }
      g.add(b.build());
      partsGroup.crowsnest = g;
      rootGrp.add(g);
    }

    // 11. Moored Detailed Multi-Part Boats at the Boathouse
    const boatMeshes = {};
    const SLIPS = [
      { num: 1, id: "skiff",       label: "Slip 1 — Skiff",          x: BH_X - 5.2, z: BH_Z + 0.6,  rotY: 0,               color: "#26c6da" },
      { num: 2, id: "runabout",    label: "Slip 2 — Runabout",       x: BH_X,       z: BH_Z + 0.9,  rotY: 0,               color: "#ff7043" },
      { num: 3, id: "sailboat",    label: "Slip 3 — Sailboat",       x: BH_X + 5.15,z: BH_Z + 1.0,  rotY: 0,               color: "#ffd54a" },
      { num: 4, id: "harboryacht", label: "Slip 4 — Harbor Yacht",   x: BH_X + 9.5, z: BH_Z + 1.9,  rotY: -0.08,           color: "#1da6a8" },
      { num: 5, id: "launch",      label: "Slip 5 — Open Launch",    x: BH_X + 14.2,z: BH_Z + 0.8,  rotY: 0.14,            color: "#66bb6a" }
    ];
    const boatSlots = {
      skiff:       { x: SLIPS[0].x, z: SLIPS[0].z, rotY: SLIPS[0].rotY },
      runabout:    { x: SLIPS[1].x, z: SLIPS[1].z, rotY: SLIPS[1].rotY },
      sailboat:    { x: SLIPS[2].x, z: SLIPS[2].z, rotY: SLIPS[2].rotY },
      harboryacht: { x: SLIPS[3].x, z: SLIPS[3].z, rotY: SLIPS[3].rotY }
    };
    const sharedBoatsGrp = new K.Group();
    sharedBoatsGrp.name = "lodge-shared-boats";
    sharedBoatsGrp.position.copy(rootGrp.position);
    sharedBoatsGrp.rotation.copy(rootGrp.rotation);
    sharedBoatsGrp.userData.packKeep = 1;
    sharedBoatsGrp.userData.keepUnpacked = true;
    sharedBoatsGrp.userData.noMerge = true;
    CA.scene.add(sharedBoatsGrp);

    const markBoatKeep = (grp) => {
      grp.traverse((o) => {
        o.userData = o.userData || {};
        o.userData.packKeep = 1;
        o.userData.keepUnpacked = true;
        o.userData.noMerge = true;
      });
    };

    const defaultSkiff = buildBoatRig(K, "runabout");
    defaultSkiff.name = "lodge-moored-skiff";
    defaultSkiff.scale.setScalar(0.84);
    defaultSkiff.position.set(boatSlots.skiff.x, CA.waterY + 0.14, boatSlots.skiff.z);
    defaultSkiff.rotation.y = boatSlots.skiff.rotY;
    markBoatKeep(defaultSkiff);
    boatMeshes.skiff = defaultSkiff;
    sharedBoatsGrp.add(defaultSkiff);

    BOATS.forEach((b) => {
      const bm = buildBoatRig(K, b.id);
      bm.name = "lodge-moored-" + b.id;
      const sl = boatSlots[b.id];
      bm.position.set(sl.x, CA.waterY + 0.14, sl.z);
      bm.rotation.y = sl.rotY;
      bm.visible = false;
      markBoatKeep(bm);
      boatMeshes[b.id] = bm;
      sharedBoatsGrp.add(bm);
    });

    // Subtle animated mooring/wake foam rings around moored vessels (1 instanced draw call)
    const wakeRingIds = ["skiff", "runabout", "sailboat", "harboryacht"];
    const wakeRingScales = { skiff: [1.55, 2.35], runabout: [1.75, 2.65], sailboat: [1.95, 3.1], harboryacht: [2.45, 3.9] };
    let wakeInst = null;
    if (K.Instanced && K.Ring && root.THREE) {
      const wg = new K.Ring(0.86, 1.04, 12);
      const wm = new K.Basic({ color: 0xe8fbff, transparent: true, opacity: 0.34, depthWrite: false, side: 2 });
      wakeInst = new K.Instanced(wg, wm, wakeRingIds.length);
      wakeInst.name = "lodge-inst-boat-rings";
      wakeInst.castShadow = false;
      wakeInst.userData.packKeep = 1;
      wakeInst.userData.keepUnpacked = true;
      wakeInst.renderOrder = 3;
      rootGrp.add(wakeInst);
    }
    const wakeDummy = root.THREE ? new root.THREE.Object3D() : null;

    // Dynamic vehicle visual swap while sailing an owned Harbor Lodge boat
    let activeRig = null;
    let hiddenOrig = [];
    function applyBoatRig(boatId) {
      restoreMotorboatRig();
      const v = CA.VEH && CA.VEH.motorboat;
      if (!v || !v.obj) return;
      hiddenOrig = [];
      v.obj.children.forEach((ch) => {
        if (ch.name === "hl-active-rig") return;
        if (ch.visible) { hiddenOrig.push(ch); ch.visible = false; }
      });
      activeRig = buildBoatRig(K, boatId);
      activeRig.name = "hl-active-rig";
      v.obj.add(activeRig);
    }

    function restoreMotorboatRig() {
      if (activeRig && activeRig.parent) activeRig.parent.remove(activeRig);
      activeRig = null;
      hiddenOrig.forEach((ch) => { ch.visible = true; });
      hiddenOrig = [];
    }

    const state = () => ensureState(CA.state());
    const own = (id) => !!state().parts[id];
    const ownBoat = (id) => !!state().boats[id];
    const coins = () => Math.max(0, Math.floor(Number(CA.state().score) || 0));

    function canBuy(def) {
      if (own(def.id)) return false;
      if (def.need.some((n) => !own(n))) return false;
      return coins() >= def.price;
    }

    // 10b. Cross-part static batcher: merges opaque Harbor Lodge/dock/pier/rail/rope/stall meshes
    //      that share identical material signatures into minimal draw calls without hiding geometry,
    //      flattening bevels, or altering vertex/shingle colors (big tent stays teal-blue).
    const mergedBatchGrp = new K.Group();
    mergedBatchGrp.name = "lodge-static-merged";
    mergedBatchGrp.userData.packKeep = 1;
    mergedBatchGrp.userData.keepUnpacked = true;
    mergedBatchGrp.userData.noMerge = true;
    mergedBatchGrp.userData.noTrim = true;
    rootGrp.add(mergedBatchGrp);
    let hlMergedSources = [];

    function restoreMergedSources() {
      for (let i = 0; i < hlMergedSources.length; i++) {
        const m = hlMergedSources[i];
        if (m) {
          m.visible = true;
          if (m.userData) delete m.userData.hlMerged;
        }
      }
      hlMergedSources = [];
      while (mergedBatchGrp.children.length) {
        const ch = mergedBatchGrp.children.pop();
        if (ch && ch.geometry && ch.geometry.dispose) ch.geometry.dispose();
      }
    }

    function hlMatKey(mat) {
      if (!mat || Array.isArray(mat)) return null;
      if (mat.isShaderMaterial || mat.isSpriteMaterial || mat.transparent) return null;
      if (mat === sunsetGlowMat) return "hl-sunset-glow";
      const mapId = mat.map && mat.map.uuid ? mat.map.uuid : "";
      const em = mat.emissive && mat.emissive.getHex ? mat.emissive.getHex() : 0;
      const ei = typeof mat.emissiveIntensity === "number" ? mat.emissiveIntensity.toFixed(3) : "0";
      const rgh = typeof mat.roughness === "number" ? mat.roughness.toFixed(3) : "";
      const met = typeof mat.metalness === "number" ? mat.metalness.toFixed(3) : "";
      return [
        mat.type || "",
        mapId,
        rgh,
        met,
        mat.side || 0,
        mat.flatShading ? 1 : 0,
        mat.vertexColors ? 1 : 0,
        em,
        ei
      ].join("|");
    }

    function mergeStaticMeshes(list, invRoot) {
      const first = list[0];
      const mat = first.material;
      const hasUv = !!(mat.map) && list.some((m) => m.geometry && m.geometry.attributes && m.geometry.attributes.uv);
      const hasCol = !!(mat.vertexColors) || list.some((m) => m.geometry && m.geometry.attributes && m.geometry.attributes.color);
      const positions = [];
      const normals = [];
      const uvs = [];
      const colors = [];
      const indices = [];
      let vcount = 0;
      let anyReceive = false;
      const m4 = new invRoot.constructor();
      for (let i = 0; i < list.length; i++) {
        const mesh = list[i];
        const g = mesh.geometry;
        if (!g || !g.attributes || !g.attributes.position) continue;
        m4.multiplyMatrices(invRoot, mesh.matrixWorld);
        const e = m4.elements;
        const det = e[0] * (e[5] * e[10] - e[6] * e[9]) - e[1] * (e[4] * e[10] - e[6] * e[8]) + e[2] * (e[4] * e[9] - e[5] * e[8]);
        const flip = det < 0;
        // Inverse-transpose of upper-left 3x3 for normals
        const a00 = e[0], a01 = e[4], a02 = e[8];
        const a10 = e[1], a11 = e[5], a12 = e[9];
        const a20 = e[2], a21 = e[6], a22 = e[10];
        const c00 = a11 * a22 - a12 * a21, c01 = a12 * a20 - a10 * a22, c02 = a10 * a21 - a11 * a20;
        const c10 = a02 * a21 - a01 * a22, c11 = a00 * a22 - a02 * a20, c12 = a01 * a20 - a00 * a21;
        const c20 = a01 * a12 - a02 * a11, c21 = a02 * a10 - a00 * a12, c22 = a00 * a11 - a01 * a10;
        const pos = g.attributes.position;
        const nrm = g.attributes.normal;
        const uv = g.attributes.uv;
        const col = g.attributes.color;
        const idx = g.index;
        const base = vcount;
        const mc = mesh.material && mesh.material.color ? mesh.material.color : null;
        for (let v = 0; v < pos.count; v++) {
          const px = pos.getX(v), py = pos.getY(v), pz = pos.getZ(v);
          positions.push(
            a00 * px + a01 * py + a02 * pz + e[12],
            a10 * px + a11 * py + a12 * pz + e[13],
            a20 * px + a21 * py + a22 * pz + e[14]
          );
          const nx = nrm ? nrm.getX(v) : 0;
          const ny = nrm ? nrm.getY(v) : 1;
          const nz = nrm ? nrm.getZ(v) : 0;
          const rx = c00 * nx + c01 * ny + c02 * nz;
          const ry = c10 * nx + c11 * ny + c12 * nz;
          const rz = c20 * nx + c21 * ny + c22 * nz;
          const rl = Math.hypot(rx, ry, rz) || 1;
          normals.push(rx / rl, ry / rl, rz / rl);
          if (hasUv) uvs.push(uv ? uv.getX(v) : 0, uv ? uv.getY(v) : 0);
          if (hasCol) {
            if (col) {
              colors.push(
                col.getX(v) * (mc ? mc.r : 1),
                col.getY(v) * (mc ? mc.g : 1),
                col.getZ(v) * (mc ? mc.b : 1)
              );
            } else if (mc) {
              colors.push(mc.r, mc.g, mc.b);
            } else {
              colors.push(1, 1, 1);
            }
          }
        }
        if (idx) {
          for (let j = 0; j < idx.count; j += 3) {
            const a = idx.getX(j) + base;
            const b1 = idx.getX(j + 1) + base;
            const c = idx.getX(j + 2) + base;
            if (flip) indices.push(a, c, b1);
            else indices.push(a, b1, c);
          }
        } else {
          for (let j = 0; j < pos.count; j += 3) {
            if (flip) indices.push(base + j, base + j + 2, base + j + 1);
            else indices.push(base + j, base + j + 1, base + j + 2);
          }
        }
        vcount += pos.count;
        if (mesh.receiveShadow) anyReceive = true;
      }
      if (!vcount) return null;
      const geo = new K.Geo();
      geo.setAttribute("position", new K.Attr(new Float32Array(positions), 3));
      geo.setAttribute("normal", new K.Attr(new Float32Array(normals), 3));
      if (hasUv) geo.setAttribute("uv", new K.Attr(new Float32Array(uvs), 2));
      if (hasCol) geo.setAttribute("color", new K.Attr(new Float32Array(colors), 3));
      geo.setIndex(indices);
      geo.computeBoundingSphere();
      const isSunsetGlow = mat === sunsetGlowMat;
      const mergedMat = isSunsetGlow ? sunsetGlowMat : mat.clone();
      if (!isSunsetGlow && hasCol) {
        mergedMat.vertexColors = true;
        if (mergedMat.color && mergedMat.color.set) mergedMat.color.set(0xffffff);
      }
      const mesh = new K.Mesh(geo, mergedMat);
      mesh.castShadow = false;
      mesh.receiveShadow = anyReceive;
      mesh.frustumCulled = true;
      mesh.userData.packKeep = 1;
      mesh.userData.keepUnpacked = true;
      mesh.userData.noMerge = true;
      mesh.userData.noTrim = true;
      return mesh;
    }

    function rebuildStaticBatches() {
      restoreMergedSources();
      if (!rootGrp.matrixWorld || !rootGrp.matrixWorld.clone) return 0;
      rootGrp.updateMatrixWorld(true);
      const invRoot = rootGrp.matrixWorld.clone().invert();
      const buckets = new Map();
      const roots = [stallGrp, lotGrp];
      COMPONENTS.forEach((def) => {
        const pg = partsGroup[def.id];
        if (pg && pg.visible && !popAnims[def.id]) roots.push(pg);
      });
      for (let r = 0; r < roots.length; r++) {
        const grp = roots[r];
        if (!grp || !grp.visible) continue;
        grp.traverse((o) => {
          if (!o.isMesh || o.isInstancedMesh || !o.visible) return;
          if (o.userData && o.userData.hlKeepDynamic) return;
          if (o.name === "lodge-bowdeck-main" || o.name === "lodge-bowdeck-wheel" || o.name === "lodge-stall-sign" || o.name === "lodge-bh-sign" || o.name === "lodge-harbor-isle-sign") return;
          if (o.name && o.name.indexOf("lodge-inst-") === 0) return;
          if (!o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
          const k = hlMatKey(o.material);
          if (!k) return;
          const list = buckets.get(k) || [];
          list.push(o);
          buckets.set(k, list);
        });
      }
      let mergedCount = 0;
      let bi = 0;
      buckets.forEach((list) => {
        if (list.length < 2) return;
        const built = mergeStaticMeshes(list, invRoot);
        if (!built) return;
        built.name = "lodge-merged-" + (bi++);
        mergedBatchGrp.add(built);
        for (let i = 0; i < list.length; i++) {
          list[i].visible = false;
          list[i].userData = list[i].userData || {};
          list[i].userData.hlMerged = 1;
          hlMergedSources.push(list[i]);
        }
        mergedCount += list.length;
      });
      rootGrp.userData = rootGrp.userData || {};
      rootGrp.userData.__hlMergedCount = mergedCount;
      rootGrp.userData.__hlMergedDraws = bi;
      return mergedCount;
    }

    function sync(skipBatch) {
      restoreMergedSources();
      const s = state();
      lotGrp.visible = !own("stilts");
      COMPONENTS.forEach((def) => {
        const g = partsGroup[def.id];
        if (!g) return;
        const on = !!s.parts[def.id];
        g.visible = on;
        if (on) {
          g.traverse((o) => {
            if (o.isMesh || o.isGroup) {
              o.visible = true;
              o.userData.packKeep = 1;
            }
          });
        }
      });
      const hasBH = own("boathouse");
      const anyOwned = BOATS.some((b) => ownBoat(b.id));
      boatMeshes.skiff.visible = hasBH && !ownBoat("runabout");
      BOATS.forEach((b) => {
        if (boatMeshes[b.id]) boatMeshes[b.id].visible = hasBH && ownBoat(b.id);
      });
      if (anyOwned && hasBH && boatMeshes.runabout.visible) boatMeshes.skiff.visible = false;
      if (!skipBatch && Object.keys(popAnims).length === 0) rebuildStaticBatches();
      // Register stepped Quarterdeck walk rects & wheel/mast obstacles (both gated on own("bowdeck"))
      const wantBow = own("bowdeck");
      if (CA.walkRects) {
        if (!sync._bowWalk) {
          const mkWr = (fw, rt, hw, hl) => {
            const p = W(fw, rt, 0);
            return { cx: p.x, cz: p.z, ang: lodgeYaw, hw, hl };
          };
          sync._bowWalk = [
            mkWr(10.5, 30.8, 1.35, 2.62),   // Quarterdeck Overlook step 1 (apron, widened N/S)
            mkWr(10.5, 32.75, 0.75, 2.15),  // Quarterdeck Overlook step 2 (mid arc, widened N/S)
            mkWr(10.5, 33.83, 0.48, 1.45)   // Quarterdeck Overlook step 3 (prow tip, +0.06 m past wheel push-out)
          ];
        }
        sync._bowWalk.forEach((wr) => {
          const i = CA.walkRects.indexOf(wr);
          if (wantBow && i < 0) CA.walkRects.push(wr);
          else if (!wantBow && i >= 0) CA.walkRects.splice(i, 1);
        });
      }
      if (CA.obstacles) {
        if (!sync._bowObs) {
          const wp = W(BOW_CZ, BOW_CX + 1.48, DECK_Y);
          const mp = W(MAST_Z, MAST_X, DECK_Y);
          sync._bowObs = [
            { x: wp.x, z: wp.z, r: 0.48 },
            { x: mp.x, z: mp.z, r: 0.38 }
          ];
        }
        sync._bowObs.forEach((ob) => {
          const i = CA.obstacles.indexOf(ob);
          if (wantBow && i < 0) CA.obstacles.push(ob);
          else if (!wantBow && i >= 0) CA.obstacles.splice(i, 1);
        });
      }
    }
    sync();

    // Shop UI Modal
    let modalOpen = false;
    let modalTab = "lodge";
    const modal = document.createElement("div");
    modal.id = "harbor-lodge-modal";
    modal.className = "hidden";
    modal.style.cssText = "position:fixed;inset:0;z-index:1200;display:none;align-items:center;justify-content:center;background:rgba(12,35,52,0.58);padding:16px;";
    modal.innerHTML = `
      <div style="background:#fffaf0;border:3px solid #1c8ca6;border-radius:18px;max-width:660px;width:100%;max-height:84vh;display:flex;flex-direction:column;box-shadow:0 16px 40px rgba(0,0,0,0.35);overflow:hidden;font-family:system-ui,-apple-system,sans-serif;color:#163847;">
        <div style="display:flex;align-items:center;justify-content:space-between;padding:14px 18px;background:linear-gradient(135deg,#1c8ca6,#156b80);color:#fff;">
          <div>
            <div style="font-size:20px;font-weight:800;">Harbor Isle Lodge</div>
            <div style="font-size:13px;opacity:0.92;">Build your tropical lagoon lodge &amp; choose your fleet</div>
          </div>
          <div style="display:flex;align-items:center;gap:12px;">
            <span id="hl-coins" style="background:#ffd54a;color:#4a3300;font-weight:800;padding:5px 12px;border-radius:999px;font-size:14px;">0 coins</span>
            <button id="hl-close" style="background:rgba(255,255,255,0.2);color:#fff;border:none;border-radius:10px;padding:6px 12px;font-size:16px;font-weight:700;cursor:pointer;">✕</button>
          </div>
        </div>
        <div style="display:flex;gap:8px;padding:10px 18px;background:#eef6f9;border-bottom:1px solid #cce3ea;">
          <button id="hl-tab-lodge" style="flex:1;padding:8px 12px;border-radius:10px;border:none;font-weight:700;cursor:pointer;">Lodge Parts (2,500 total)</button>
          <button id="hl-tab-boats" style="flex:1;padding:8px 12px;border-radius:10px;border:none;font-weight:700;cursor:pointer;">Boathouse Boats</button>
        </div>
        <div id="hl-body" style="padding:14px 18px;overflow-y:auto;display:flex;flex-direction:column;gap:9px;"></div>
      </div>
    `;
    document.body.appendChild(modal);

    function renderModal() {
      modal.querySelector("#hl-coins").textContent = `${coins().toLocaleString()} coins`;
      const tL = modal.querySelector("#hl-tab-lodge");
      const tB = modal.querySelector("#hl-tab-boats");
      tL.style.background = modalTab === "lodge" ? "#1c8ca6" : "#eef6f9";
      tL.style.color = modalTab === "lodge" ? "#ffffff" : "#163847";
      tB.style.background = modalTab === "boats" ? "#1c8ca6" : "#eef6f9";
      tB.style.color = modalTab === "boats" ? "#ffffff" : "#163847";

      const body = modal.querySelector("#hl-body");
      body.innerHTML = "";

      if (modalTab === "lodge") {
        COMPONENTS.forEach((def) => {
          const isOwn = own(def.id);
          const missing = def.need.filter((n) => !own(n)).map((n) => COMPONENTS.find((x) => x.id === n)?.name || n);
          const afford = coins() >= def.price;
          const row = document.createElement("div");
          row.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 12px;border-radius:12px;border:1.5px solid " + (isOwn ? "#66bb6a" : "#cfe2e8") + ";background:" + (isOwn ? "#f1faf2" : "#ffffff") + ";";
          const left = document.createElement("div");
          left.innerHTML = `<div style="font-weight:700;font-size:15px;">${def.name}</div><div style="font-size:12.5px;color:#4a6b7a;margin-top:2px;">${def.desc}</div>` +
            (missing.length && !isOwn ? `<div style="font-size:11.5px;color:#b85d19;margin-top:3px;">Requires: ${missing.join(", ")}</div>` : "");
          const btn = document.createElement("button");
          btn.style.cssText = "min-width:110px;padding:8px 12px;border-radius:10px;border:none;font-weight:700;cursor:pointer;";
          if (isOwn) {
            btn.textContent = "Built ✓";
            btn.disabled = true;
            btn.style.background = "#c8e6c9";
            btn.style.color = "#1b5e20";
          } else if (missing.length) {
            btn.textContent = `${def.price}c (Locked)`;
            btn.disabled = true;
            btn.style.background = "#eceff1";
            btn.style.color = "#78909c";
          } else if (!afford) {
            btn.textContent = `Need ${def.price}c`;
            btn.disabled = true;
            btn.style.background = "#ffe0b2";
            btn.style.color = "#8d4e00";
          } else {
            btn.textContent = `Build ${def.price}c`;
            btn.style.background = "#1c8ca6";
            btn.style.color = "#ffffff";
            btn.onclick = () => buyPart(def.id);
          }
          row.appendChild(left);
          row.appendChild(btn);
          body.appendChild(row);
        });
      } else {
        if (!own("boathouse")) {
          const note = document.createElement("div");
          note.style.cssText = "padding:14px;border-radius:12px;background:#fff3cd;color:#664d03;font-weight:600;";
          note.textContent = "Build the Boardwalk & Boathouse (240 coins) first to unlock boat sales and harbor docking!";
          body.appendChild(note);
        }
        BOATS.forEach((b) => {
          const isOwn = ownBoat(b.id);
          const afford = coins() >= b.price;
          const row = document.createElement("div");
          row.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px;border-radius:12px;border:1.5px solid " + (isOwn ? "#1c8ca6" : "#cfe2e8") + ";background:#ffffff;";
          const left = document.createElement("div");
          left.innerHTML = `<div style="font-weight:700;font-size:15px;">${b.name}</div><div style="font-size:12.5px;color:#4a6b7a;margin-top:2px;">${b.desc}</div>`;
          const btn = document.createElement("button");
          btn.style.cssText = "min-width:120px;padding:8px 12px;border-radius:10px;border:none;font-weight:700;cursor:pointer;";
          if (isOwn) {
            btn.textContent = "Sail Boat →";
            btn.style.background = "#26a69a";
            btn.style.color = "#ffffff";
            btn.onclick = () => launchBoat(b.id);
          } else if (!own("boathouse")) {
            btn.textContent = `${b.price}c (Locked)`;
            btn.disabled = true;
            btn.style.background = "#eceff1";
            btn.style.color = "#78909c";
          } else if (!afford) {
            btn.textContent = `Need ${b.price}c`;
            btn.disabled = true;
            btn.style.background = "#ffe0b2";
            btn.style.color = "#8d4e00";
          } else {
            btn.textContent = `Buy ${b.price}c`;
            btn.style.background = "#1c8ca6";
            btn.style.color = "#ffffff";
            btn.onclick = () => buyBoat(b.id);
          }
          row.appendChild(left);
          row.appendChild(btn);
          body.appendChild(row);
        });
      }
    }

    function openShop(tab) {
      modalTab = tab === "boats" ? "boats" : "lodge";
      modalOpen = true;
      modal.classList.remove("hidden");
      modal.style.display = "flex";
      renderModal();
    }

    function closeShop() {
      modalOpen = false;
      modal.classList.add("hidden");
      modal.style.display = "none";
    }

    modal.querySelector("#hl-close").onclick = closeShop;
    modal.querySelector("#hl-tab-lodge").onclick = () => { modalTab = "lodge"; renderModal(); };
    modal.querySelector("#hl-tab-boats").onclick = () => { modalTab = "boats"; renderModal(); };
    modal.addEventListener("click", (e) => { if (e.target === modal) closeShop(); });
    const _onKeydown = (e) => {
      if (e.key === "Escape" && modalOpen) {
        e.preventDefault();
        closeShop();
      }
    };
    window.addEventListener("keydown", _onKeydown, true);

    let _hlToastTimer = null;
    function showToast(msg, ms) {
      if (CA.toast) { CA.toast(msg, ms || 2600); return; }
      const el = typeof document !== "undefined" && document.getElementById("toast");
      if (!el) return;
      el.innerHTML = "<div>" + msg + "</div>";
      el.classList.remove("hidden");
      clearTimeout(_hlToastTimer);
      _hlToastTimer = setTimeout(() => el.classList.add("hidden"), ms || 2600);
    }

    function buyPart(id) {
      const def = COMPONENTS.find((c) => c.id === id);
      if (!def || !canBuy(def)) return false;
      CA.state().score -= def.price;
      state().parts[id] = 1;
      CA.save && CA.save();
      CA.renderHUD && CA.renderHUD();
      rootGrp.traverse((o) => { o.userData.packKeep = 1; });
      popAnims[id] = { t: 0 };
      sync(true);
      if (partsGroup[id]) partsGroup[id].scale.setScalar(0.05);
      const wp = W(LODGE_Z, LODGE_X, DECK_Y + 2.2);
      CA.confetti && CA.confetti(wp, 36);
      CA.sfx && CA.sfx.coin && CA.sfx.coin();
      showToast(`Built ${def.name}!`, 2000);
      renderModal();
      return true;
    }

    function buyBoat(id) {
      const b = BOATS.find((x) => x.id === id);
      if (!b || !own("boathouse") || ownBoat(id) || coins() < b.price) return false;
      CA.state().score -= b.price;
      state().boats[id] = 1;
      state().activeBoat = id;
      CA.save && CA.save();
      CA.renderHUD && CA.renderHUD();
      rootGrp.traverse((o) => { o.userData.packKeep = 1; });
      sync();
      const wp = W(BH_Z, BH_X, DECK_Y + 1.5);
      CA.confetti && CA.confetti(wp, 32);
      CA.sfx && CA.sfx.coin && CA.sfx.coin();
      showToast(`${b.name} moored at your Boathouse!`, 2200);
      renderModal();
      return true;
    }

    function launchBoat(id) {
      const b = BOATS.find((x) => x.id === id) || BOATS[0];
      if (!own("boathouse")) return false;
      closeShop();
      state().activeBoat = b.id;
      state().docked = 0;
      CA.save && CA.save();
      // Call enterVehicle FIRST so spawn() doesn't overwrite our boathouse slip coordinates!
      if (CA.enterVehicle) CA.enterVehicle("motorboat", true);
      const launchPos = W(LAUNCH_SPAWN_Z, BH_X, CA.waterY + 0.16);
      if (CA.VEH && CA.VEH.motorboat && CA.VEH.motorboat.obj) {
        const v = CA.VEH.motorboat;
        v.obj.position.set(launchPos.x, CA.waterY + 0.16, launchPos.z);
        v.yaw = lodgeYaw;
        v.v = 0;
        v.ride = null;
        v.obj.rotation.set(0, lodgeYaw, 0);
        v.obj.visible = true;
        applyBoatRig(b.id);
      }
      CA.snapCamera && CA.snapCamera();
      showToast(`Setting sail in your ${b.name}! Press E to dock.`, 2200);
      return true;
    }

    function launchFromBasement(boatId) {
      const targetId = boatId && ownBoat(boatId) ? boatId : (state().activeBoat && ownBoat(state().activeBoat) ? state().activeBoat : "runabout");
      const b = BOATS.find((x) => x.id === targetId) || BOATS[0];
      closeShop();
      state().activeBoat = b.id;
      state().docked = 0;
      CA.save && CA.save();
      if (CA.enterVehicle) CA.enterVehicle("motorboat", true);
      const launchPos = W(LAUNCH_SPAWN_Z, BH_X - 5.2, CA.waterY + 0.16);
      if (CA.VEH && CA.VEH.motorboat && CA.VEH.motorboat.obj) {
        const v = CA.VEH.motorboat;
        v.obj.position.set(launchPos.x, CA.waterY + 0.16, launchPos.z);
        v.yaw = lodgeYaw;
        v.v = 6.5;
        v.ride = null;
        v.obj.rotation.set(0, lodgeYaw, 0);
        v.obj.visible = true;
        applyBoatRig(b.id);
      }
      CA.sfx && CA.sfx.horn && CA.sfx.horn();
      CA.snapCamera && CA.snapCamera();
      showToast(`Secret basement launch! Splashdown in your ${b.name}!`, 2600);
      return true;
    }

    const WELCOMED_KEY = "captain-adventure-harbor-welcomed-v1";
    let _harborWelcomedMem = false;
    function isHarborWelcomed() {
      if (_harborWelcomedMem) return true;
      try {
        if (typeof localStorage !== "undefined" && localStorage.getItem(WELCOMED_KEY) === "1") {
          _harborWelcomedMem = true;
          return true;
        }
      } catch (_e) { _warnOnce("harbor-lodge:state-read", _e); }
      return false;
    }
    function markHarborWelcomed() {
      _harborWelcomedMem = true;
      try {
        if (typeof localStorage !== "undefined") localStorage.setItem(WELCOMED_KEY, "1");
      } catch (_e) { _warnOnce("harbor-lodge:welcome-save", _e); }
    }

    function boatE(boatObj) {
      if (!own("boathouse") || !boatObj) return false;
      const slipPos = W(SLIP_TRIGGER_Z, BH_X, CA.waterY);
      const d = Math.hypot(boatObj.position.x - slipPos.x, boatObj.position.z - slipPos.z);
      if (d > DOCK_RADIUS) return false;
      const s = state();
      s.docked = 1;
      const isFirstDock = !s.harborWelcomed && !isHarborWelcomed();
      s.harborWelcomed = 1;
      markHarborWelcomed();
      CA.save && CA.save();
      restoreMotorboatRig();
      if (CA.exitVehicle) CA.exitVehicle();
      // Place Captain on the open connector pier / front apron clear of the boathouse side wall
      const dockSpot = W(LODGE_Z + 10.0, LODGE_X + 2.5, DECK_Y);
      if (CA.captain) {
        CA.captain.position.set(dockSpot.x, DECK_Y, dockSpot.z);
        CA.captain.rotation.y = lodgeYaw + Math.PI;
      }
      CA.snapCamera && CA.snapCamera();
      CA.sfx && CA.sfx.horn && CA.sfx.horn();
      const _dockMsg = isFirstDock ? "Welcome to Harbor Isle! Boat docked at the Boathouse." : "Boat docked at Harbor Isle Boathouse!";
      showToast(_dockMsg, 2600);
      return true;
    }

    function near(pos) {
      if (!pos) return null;
      const spots = [
        { id: "lodge:stall", p: W(STALL_Z, STALL_X, 0), r: 3.8 }
      ];
      if (own("walls")) {
        spots.push({ id: "lodge:door", p: W(LODGE_Z, LODGE_X - 4.2, DECK_Y), r: 3.2 });
      }
      if (own("boathouse")) {
        spots.push({ id: "lodge:dock", p: W(LODGE_Z + 10.0, LODGE_X + 2.5, DECK_Y), r: 3.6 });
      }
      if (own("bowdeck")) {
        spots.push({ id: "lodge:wheel", p: W(BOW_CZ, BOW_CX + 0.55, DECK_Y), r: 2.2 });
      }
      if (own("stilts")) {
        spots.push({ id: "lodge:launch", p: W(LODGE_Z + 5.9, LODGE_X - 1.2, DECK_Y), r: 1.85 });
      }
      let best = null;
      spots.forEach((sp) => {
        const d = Math.hypot(pos.x - sp.p.x, pos.z - sp.p.z);
        if (d < sp.r && (!best || d < best.d)) best = { id: sp.id, d };
      });
      return best;
    }

    function prompt(id) {
      if (id === "lodge:stall") return "Harbor Lodge Market<br>Press <b>E</b> to build &amp; customize";
      if (id === "lodge:door") return own("greatroom") ? "Harbor Lodge Door<br>Press <b>E</b> to go inside" : "Harbor Lodge Door<br>Press <b>E</b> to unlock Great Room";
      if (id === "lodge:dock") return "Boathouse Dock<br>Press <b>E</b> to buy or sail boats";
      if (id === "lodge:wheel") return "Captain's Wheel<br>Press <b>E</b>: Spin Helm / Ring Bell";
      if (id === "lodge:launch") return "Secret Basement Launch<br>Press <b>E</b> to drop straight into your boat";
      return "Harbor Lodge";
    }

    function actLabel(id) {
      if (id === "lodge:stall") return "Build";
      if (id === "lodge:door") return own("greatroom") ? "Enter" : "Build";
      if (id === "lodge:dock") return "Boats";
      if (id === "lodge:wheel") return "Helm";
      if (id === "lodge:launch") return "Launch";
      return "Use";
    }

    function ringShipBell() {
      try {
        if (CA.state && CA.state() && CA.state().sound === false) return;
        const AC = root.AudioContext || root.webkitAudioContext;
        if (!AC) return;
        const ctx = ringShipBell._ctx || (ringShipBell._ctx = new AC());
        if (ctx.state === "suspended" && typeof ctx.resume === "function") {
          try { ctx.resume(); } catch (_r) { _warnOnce("harbor-lodge:audio-resume", _r); }
        }
        const now = Number(ctx.currentTime) || 0;
        [
          { freq: 1174.66, delay: 0.0, dur: 0.72, gain: 0.14 },
          { freq: 1567.98, delay: 0.22, dur: 0.72, gain: 0.14 }
        ].forEach((n) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = "triangle";
          if (osc.frequency && typeof osc.frequency.setValueAtTime === "function") {
            osc.frequency.setValueAtTime(n.freq, now + n.delay);
          } else if (osc.frequency) {
            osc.frequency.value = n.freq;
          }
          if (g.gain && typeof g.gain.setValueAtTime === "function") {
            g.gain.setValueAtTime(0.001, now + n.delay);
          }
          if (g.gain && typeof g.gain.exponentialRampToValueAtTime === "function") {
            g.gain.exponentialRampToValueAtTime(n.gain, now + n.delay + 0.015);
            g.gain.exponentialRampToValueAtTime(0.0008, now + n.delay + n.dur);
          } else if (g.gain) {
            g.gain.value = n.gain;
          }
          osc.connect(g);
          g.connect(ctx.destination);
          osc.start(now + n.delay);
          osc.stop(now + n.delay + n.dur + 0.04);
        });
      } catch (_e) { _warnOnce("harbor-lodge:audio-play", _e); }
    }
    let wheelTurnCount = 0;
    let wheelGlintTimer = 0;
    let _helmToastTimer = null;

    function act(id) {
      if (id === "lodge:stall") { openShop("lodge"); return; }
      if (id === "lodge:dock") { openShop("boats"); return; }
      if (id === "lodge:launch") { launchFromBasement(); return; }
      if (id === "lodge:wheel") {
        wheelTurnCount += 1;
        wheelTargetRot += Math.PI;
        wheelGlintTimer = 0.75;
        pennantFlutterTimer = 1.65;
        ringShipBell();
        const heading = wheelTurnCount % 2 === 1 ? "180° starboard" : "180° port";
        const names = [];
        try {
          if (Array.isArray(CA.isl)) {
            CA.isl.forEach((il) => {
              if (il && il.id !== "harbor" && il.name && names.length < 3) names.push(il.name);
            });
          }
        } catch (_e) { _warnOnce("harbor-lodge:island-names", _e); }
        const horizon = names.length ? names.join(", ") : "Lighthouse Isle, Beacon Reef & Coral Cove";
        const toastTurn = wheelTurnCount;
        if (_helmToastTimer) clearTimeout(_helmToastTimer);
        _helmToastTimer = setTimeout(() => {
          _helmToastTimer = null;
          if (toastTurn === wheelTurnCount) {
            showToast("Helm spun " + heading + "! Spyglass lookout: " + horizon + " on the horizon.", 3600);
          }
        }, 220);
        return;
      }
      if (id === "lodge:door") {
        if (!own("greatroom")) { openShop("lodge"); return; }
        if (root.HarborLodgeInterior && root.HarborLodgeInterior.enter) {
          root.HarborLodgeInterior.enter();
        }
      }
    }

    // High-fidelity exterior silhouette shell (1 merged vertex-colored mesh + shared lagoon/island ground)
    // Matches dark pilings, deck, fascia, boardwalk, ramp, railings, clapboard yellow walls, teal shingle roof,
    // gable triangles, dormers, portholes, flower boxes, bowdeck, open-slip boathouse, pool terrace, palms,
    // striped stall + sign banner, and all 3 boats 1:1. Material stays roughness 0.78 / metalness 0.04.
    const lodShell = (function () {
      const grp = new K.Group();
      grp.name = "lodge-lod-shell";
      const sb = createBatch(K);
      const wb = createBatch(K);
      const rb = createBatch(K);
      // Average sRGB colors matching procedural CanvasTextures (Sketch 3 cream & turquoise metal)
      const COL_CLAP = "#f5ead6";    // clapTex * #fff8ea
      const COL_SHINGLE = "#1ca7a8"; // standing-seam turquoise metal roof
      const COL_DECK = "#b57e4a";    // deckTex
      const COL_SAND = "#f3e4bc";    // sandTex
      const COL_POOL = "#18a8be";    // poolTileTex

      // Exact 8 white-sand beach arc cylinders + round turquoise lagoon disc silhouette
      const sandArc = [
        [10.5, -5.0, 6.2], [10.0, 1.5, 6.8], [10.2, 8.0, 7.2],
        [10.0, 14.5, 6.8], [11.2, 20.5, 6.2], [6.5, 13.8, 5.2],
        [16.5, -8.5, 5.8], [23.5, -10.5, 5.4]
      ];
      sandArc.forEach(([sx, sz, sr]) => {
        sb.cyl(COL_SAND, sx, CA.waterY + 0.09, sz, sr, 0.24);
      });

      // Main deck, boardwalk, shore ramp & white beveled fascia skirting
      sb.box(COL_DECK, LODGE_X, DECK_Y - 0.1, LODGE_Z, 10.6, 0.24, 8.6)
        .box(COL_DECK, 16.5, DECK_Y - 0.1, LODGE_Z, 7.4, 0.2, 2.75)
        .box(COL_DECK, 11.4, (DECK_Y + 0.22) / 2 - 0.08, LODGE_Z, 3.2, 0.18, 2.75, 0, 0, 0.34)
        .box("#fffdf5", LODGE_X, DECK_Y - 0.18, LODGE_Z + 4.32, 10.75, 0.28, 0.12)
        .box("#fffdf5", LODGE_X, DECK_Y - 0.18, LODGE_Z - 4.32, 10.75, 0.28, 0.12)
        .box("#fffdf5", LODGE_X - 5.32, DECK_Y - 0.18, LODGE_Z, 0.12, 0.28, 8.75)
        .box("#fffdf5", LODGE_X + 5.32, DECK_Y - 0.18, LODGE_Z, 0.12, 0.28, 8.75)
        .box("#cfd8dc", LODGE_X, DECK_Y - 0.34, LODGE_Z + 4.30, 10.68, 0.06, 0.14)
        .box("#cfd8dc", LODGE_X, DECK_Y - 0.34, LODGE_Z - 4.30, 10.68, 0.06, 0.14);

      // Heavy braced timber pilings + dark waterline bands under main deck
      for (let x = -4.6; x <= 4.6; x += 2.3) {
        for (let z = -3.6; z <= 3.6; z += 3.6) {
          sb.cyl("#7d4f28", LODGE_X + x, 0.18, LODGE_Z + z, 0.24, 2.25)
            .cyl("#4f3825", LODGE_X + x, CA.waterY + 0.08, LODGE_Z + z, 0.265, 0.36);
        }
      }
      for (let x = -3.45; x <= 3.45; x += 2.3) {
        sb.box("#6e4422", LODGE_X + x, 0.32, LODGE_Z + 3.6, 2.4, 0.12, 0.12, 0, 0, 0.32)
          .box("#6e4422", LODGE_X + x, 0.32, LODGE_Z - 3.6, 2.4, 0.12, 0.12, 0, 0, -0.32);
      }
      // Boardwalk pilings & white coastal railing with rope accents
      for (let x = 13.4; x <= 19.2; x += 1.9) {
        sb.cyl("#7d4f28", x, 0.15, LODGE_Z - 1.15, 0.16, 2.1)
          .cyl("#7d4f28", x, 0.15, LODGE_Z + 1.15, 0.16, 2.1)
          .cyl("#fffdf5", x, DECK_Y + 0.45, LODGE_Z - 1.15, 0.08, 0.9)
          .cyl("#fffdf5", x, DECK_Y + 0.45, LODGE_Z + 1.15, 0.08, 0.9);
      }
      sb.box("#fffdf5", 16.4, DECK_Y + 0.86, LODGE_Z - 1.15, 6.2, 0.1, 0.14)
        .box("#fffdf5", 16.4, DECK_Y + 0.86, LODGE_Z + 1.15, 6.2, 0.1, 0.14)
        .box("#d8b989", 16.4, DECK_Y + 0.48, LODGE_Z - 1.15, 6.2, 0.06, 0.06)
        .box("#d8b989", 16.4, DECK_Y + 0.48, LODGE_Z + 1.15, 6.2, 0.06, 0.06);

      // Sketch 3 two-story cream center hall + flanking single-story porch wings (matches full lodge 1:1)
      wb.box("#fff8ea", LODGE_X, DECK_Y + 1.72, LODGE_Z, 7.6, 3.44, 5.4)
        .box("#fff8ea", LODGE_X, DECK_Y + 4.84, LODGE_Z, 7.1, 2.86, 5.0)
        .box("#fff8ea", LODGE_X + 0.2, DECK_Y + 1.52, LODGE_Z - 3.95, 5.8, 3.04, 2.55)
        .box("#fff8ea", LODGE_X + 0.2, DECK_Y + 1.52, LODGE_Z + 3.95, 5.8, 3.04, 2.55);
      sb.box("#e46f56", LODGE_X, DECK_Y + 0.36, LODGE_Z, 7.78, 0.72, 5.58)
        .box("#fffdf7", LODGE_X, DECK_Y + 0.74, LODGE_Z, 7.90, 0.10, 5.70)
        .box("#fffdf7", LODGE_X, DECK_Y + 0.12, LODGE_Z, 7.94, 0.24, 5.74)
        .box("#fffdf7", LODGE_X, DECK_Y + 3.44, LODGE_Z, 7.92, 0.18, 5.72)
        .box("#e46f56", LODGE_X, DECK_Y + 3.58, LODGE_Z, 7.45, 0.12, 5.30)
        .box("#fffdf7", LODGE_X, DECK_Y + 6.26, LODGE_Z, 7.50, 0.24, 5.42)
        .box("#e46f56", LODGE_X, DECK_Y + 6.08, LODGE_Z, 7.28, 0.10, 5.18)
        .box("#fffdf7", LODGE_X - 3.84, DECK_Y + 1.32, LODGE_Z, 0.18, 2.58, 2.18)
        .box("#cf5840", LODGE_X - 3.90, DECK_Y + 1.24, LODGE_Z, 0.14, 2.34, 1.34)
        .cyl("#ffdfa0", LODGE_X - 3.98, DECK_Y + 1.72, LODGE_Z, 0.32, 0.06, 0, 0, Math.PI / 2)
        .box("#fffdf7", LODGE_X - 4.05, DECK_Y + 3.50, LODGE_Z, 1.05, 0.14, 3.6)
        .box("#ffdfa0", LODGE_X - 3.63, DECK_Y + 4.78, LODGE_Z, 0.06, 1.52, 1.24)
        // Wing coral wainscoting, trim & compact thatched tiki bar silhouette
        .box("#e46f56", LODGE_X + 0.2, DECK_Y + 0.34, LODGE_Z - 3.95, 5.96, 0.68, 2.70)
        .box("#e46f56", LODGE_X + 0.2, DECK_Y + 0.34, LODGE_Z + 3.95, 5.96, 0.68, 2.70)
        .taperCyl("#b69045", LODGE_X + 2.4, DECK_Y + 2.66, LODGE_Z + 6.9, 1.68, 2.25, 0.42, 8, 0, 0, 0)
        .cone("#d9b86c", LODGE_X + 2.4, DECK_Y + 3.30, LODGE_Z + 6.9, 1.25, 0.72);
      [[-3.8, -2.7], [3.8, -2.7], [-3.8, 2.7], [3.8, 2.7]].forEach(([dx, dz]) => {
        sb.box("#fffdf7", LODGE_X + dx, DECK_Y + 3.12, LODGE_Z + dz, 0.36, 6.24, 0.36)
          .box("#e46f56", LODGE_X + dx, DECK_Y + 0.28, LODGE_Z + dz, 0.44, 0.56, 0.44);
      });
      [-4.95, -2.95, 2.95, 4.95].forEach((pz) => {
        sb.cyl("#fffdf7", LODGE_X - 4.75, DECK_Y + 1.48, LODGE_Z + pz, 0.11, 2.96)
          .box("#e46f56", LODGE_X - 4.75, DECK_Y + 0.18, LODGE_Z + pz, 0.34, 0.36, 0.34);
      });
      addPorthole(sb, LODGE_X + 3.62, DECK_Y + 4.82, LODGE_Z, 0.72, Math.PI / 2, false, true);
      addPorthole(sb, LODGE_X, DECK_Y + 4.82, LODGE_Z - 2.58, 0.66, Math.PI, false, true);
      addPorthole(sb, LODGE_X, DECK_Y + 4.82, LODGE_Z + 2.58, 0.66, 0, false, true);
      addPorthole(sb, LODGE_X + 0.2, DECK_Y + 1.76, LODGE_Z - 5.28, 0.62, Math.PI, false, true);
      addPorthole(sb, LODGE_X + 0.2, DECK_Y + 1.76, LODGE_Z + 5.28, 0.62, 0, false, true);
      addPorthole(sb, LODGE_X + 3.86, DECK_Y + 1.98, LODGE_Z, 0.72, Math.PI / 2, false, true);

      // Sketch 3 turquoise standing-seam metal roofs (two-story core + single-story wings)
      rb.box("#ffffff", LODGE_X - 2.25, DECK_Y + 7.12, LODGE_Z, 4.95, 0.30, 6.25, 0, 0, 0.56)
        .box("#ffffff", LODGE_X + 2.25, DECK_Y + 7.12, LODGE_Z, 4.95, 0.30, 6.25, 0, 0, -0.56)
        .box("#ffffff", LODGE_X - 2.55, DECK_Y + 7.98, LODGE_Z, 1.95, 0.18, 2.35, 0, 0, 0.38)
        .box("#ffffff", LODGE_X + 2.55, DECK_Y + 7.98, LODGE_Z, 1.95, 0.18, 2.35, 0, 0, -0.38)
        .box("#ffffff", LODGE_X - 0.15, DECK_Y + 3.38, LODGE_Z - 4.02, 7.25, 0.24, 3.25, -0.26, 0, 0)
        .box("#ffffff", LODGE_X - 0.15, DECK_Y + 3.38, LODGE_Z + 4.02, 7.25, 0.24, 3.25, 0.26, 0, 0)
        .box("#ffffff", LODGE_X - 4.35, DECK_Y + 3.16, LODGE_Z, 1.95, 0.20, 10.65, 0, 0, 0.24);
      // Sketch 3 ridge cap (8.46), chimney (8.38..9.88), dormers (7.45), cupola (8.86..10.60)
      sb.box("#fffdf7", LODGE_X, DECK_Y + 8.46, LODGE_Z, 0.42, 0.30, 6.46)
        .box("#9e6b58", LODGE_X - 1.45, DECK_Y + 8.38, LODGE_Z - 1.65, 0.98, 2.25, 0.98)
        .box("#cfd8dc", LODGE_X - 1.45, DECK_Y + 9.52, LODGE_Z - 1.65, 1.18, 0.12, 1.18)
        .box("#455a64", LODGE_X - 1.45, DECK_Y + 9.63, LODGE_Z - 1.65, 1.04, 0.10, 1.04)
        .box("#37474f", LODGE_X - 1.45, DECK_Y + 9.71, LODGE_Z - 1.65, 0.86, 0.06, 0.86)
        .taperCyl("#b55f42", LODGE_X - 1.45, DECK_Y + 9.88, LODGE_Z - 1.65, 0.17, 0.23, 0.32, 8, 0, 0, 0)
        // Exposed timber rafter tails under seaward (+X) eave above Quarterdeck
        .box("#7d5029", LODGE_X + 4.35, DECK_Y + 5.95, LODGE_Z - 2.2, 0.52, 0.12, 0.12)
        .box("#7d5029", LODGE_X + 4.35, DECK_Y + 5.95, LODGE_Z - 1.1, 0.52, 0.12, 0.12)
        .box("#7d5029", LODGE_X + 4.35, DECK_Y + 5.95, LODGE_Z,       0.52, 0.12, 0.12)
        .box("#7d5029", LODGE_X + 4.35, DECK_Y + 5.95, LODGE_Z + 1.1, 0.52, 0.12, 0.12)
        .box("#7d5029", LODGE_X + 4.35, DECK_Y + 5.95, LODGE_Z + 2.2, 0.52, 0.12, 0.12)
        .box("#fffdf7", LODGE_X - 2.25, DECK_Y + 7.12, LODGE_Z + 3.14, 5.02, 0.22, 0.14, 0, 0, 0.56)
        .box("#fffdf7", LODGE_X + 2.25, DECK_Y + 7.12, LODGE_Z + 3.14, 5.02, 0.22, 0.14, 0, 0, -0.56)
        .box("#fffdf7", LODGE_X - 2.25, DECK_Y + 7.12, LODGE_Z - 3.14, 5.02, 0.22, 0.14, 0, 0, 0.56)
        .box("#fffdf7", LODGE_X + 2.25, DECK_Y + 7.12, LODGE_Z - 3.14, 5.02, 0.22, 0.14, 0, 0, -0.56)
        .box("#fff8ea", LODGE_X, DECK_Y + 6.56, LODGE_Z + 2.48, 5.2, 0.58, 0.24)
        .box("#fff8ea", LODGE_X, DECK_Y + 7.12, LODGE_Z + 2.48, 3.6, 0.58, 0.24)
        .box("#fff8ea", LODGE_X, DECK_Y + 7.66, LODGE_Z + 2.48, 1.95, 0.54, 0.24)
        .box("#fff8ea", LODGE_X, DECK_Y + 6.56, LODGE_Z - 2.48, 5.2, 0.58, 0.24)
        .box("#fff8ea", LODGE_X, DECK_Y + 7.12, LODGE_Z - 2.48, 3.6, 0.58, 0.24)
        .box("#fff8ea", LODGE_X, DECK_Y + 7.66, LODGE_Z - 2.48, 1.95, 0.54, 0.24)
        .box("#fff8ea", LODGE_X - 2.45, DECK_Y + 7.45, LODGE_Z, 1.75, 1.0, 1.9)
        .box("#fffdf7", LODGE_X - 3.34, DECK_Y + 7.45, LODGE_Z, 0.09, 0.82, 1.02)
        .box("#ffdfa0", LODGE_X - 3.39, DECK_Y + 7.45, LODGE_Z, 0.08, 0.62, 0.82)
        .box("#fff8ea", LODGE_X + 2.45, DECK_Y + 7.45, LODGE_Z, 1.75, 1.0, 1.9)
        .box("#fffdf7", LODGE_X + 3.34, DECK_Y + 7.45, LODGE_Z, 0.09, 0.82, 1.02)
        .box("#e46f56", LODGE_X + 3.41, DECK_Y + 7.45, LODGE_Z, 0.03, 0.66, 0.05)
        .box("#e46f56", LODGE_X + 3.41, DECK_Y + 7.45, LODGE_Z, 0.03, 0.05, 0.82)
        .box("#ffdfa0", LODGE_X + 3.39, DECK_Y + 7.45, LODGE_Z, 0.08, 0.62, 0.82)
        .box("#fffdf7", LODGE_X, DECK_Y + 8.86, LODGE_Z, 1.30, 0.86, 1.30)
        .box("#e46f56", LODGE_X, DECK_Y + 9.28, LODGE_Z, 1.48, 0.09, 1.48)
        .box("#ffdfa0", LODGE_X, DECK_Y + 8.88, LODGE_Z, 1.32, 0.42, 0.80)
        .box("#ffdfa0", LODGE_X, DECK_Y + 8.88, LODGE_Z, 0.80, 0.42, 1.32)
        .cone("#1da6a8", LODGE_X, DECK_Y + 9.68, LODGE_Z, 1.18, 0.80)
        .cyl("#d4a23c", LODGE_X, DECK_Y + 10.24, LODGE_Z, 0.045, 0.64)
        .box("#d4a23c", LODGE_X, DECK_Y + 10.40, LODGE_Z, 0.68, 0.045, 0.045)
        .box("#d4a23c", LODGE_X, DECK_Y + 10.40, LODGE_Z, 0.045, 0.045, 0.68)
        .sph("#ffca28", LODGE_X, DECK_Y + 10.60, LODGE_Z, 0.11)
        .cyl("#d4a23c", LODGE_X, DECK_Y + 8.78, LODGE_Z + 3.18, 0.055, 0.44)
        .sph("#ffca28", LODGE_X, DECK_Y + 9.02, LODGE_Z + 3.18, 0.095)
        .cyl("#d4a23c", LODGE_X, DECK_Y + 8.78, LODGE_Z - 3.18, 0.055, 0.44)
        .sph("#ffca28", LODGE_X, DECK_Y + 9.02, LODGE_Z - 3.18, 0.095);
      addPorthole(sb, LODGE_X, DECK_Y + 7.22, LODGE_Z + 2.64, 0.56, 0, true);
      addPorthole(sb, LODGE_X, DECK_Y + 7.22, LODGE_Z - 2.64, 0.56, Math.PI, true);

      // Captain's Quarterdeck Overlook (+X open-water prow, shared silhouette with full lodge so 290-300 m swap never pops)
      sb.box(COL_DECK, LODGE_X + 5.55, DECK_Y - 0.05, LODGE_Z, 2.75, 0.2, 6.2);
      for (let i = 0; i < 8; i++) {
        const a0 = -Math.PI * 0.5 + (i / 8) * Math.PI;
        const a1 = -Math.PI * 0.5 + ((i + 1) / 8) * Math.PI;
        const am = (a0 + a1) * 0.5;
        const taper = 1 + 0.08 * Math.pow(Math.cos(am), 2);
        const px = BOW_CX + Math.cos(am) * 1.36 * taper;
        const pz = BOW_CZ + Math.sin(am) * 1.36;
        sb.box(COL_DECK, px, DECK_Y - 0.05, pz, 2.9, 0.2, 1.15, 0, -am, 0);
      }
      addQuarterdeckGeometry(sb, true);
      sb.cyl("#7d5029", MAST_X, DECK_Y + 5.85, MAST_Z, 1.05, 0.20)
        .cyl("#5c3d24", MAST_X, DECK_Y + 5.73, MAST_Z, 1.09, 0.06)
        .torus("#fff8e1", MAST_X, DECK_Y + 6.50, MAST_Z, 1.0, Math.PI / 2, 0, 0);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        sb.cyl("#fff8e1", MAST_X + Math.cos(a) * 0.96, DECK_Y + 6.18, MAST_Z + Math.sin(a) * 0.96, 0.055, 0.68)
          .cyl("#d4a23c", MAST_X + Math.cos(a) * 0.96, DECK_Y + 5.95, MAST_Z + Math.sin(a) * 0.96, 0.072, 0.05);
      }
      // Seaward hanging lantern bracket & lantern matching full lodge bowdeck
      sb.box("#3b3f44", LODGE_X + 4.22, DECK_Y + 2.68, LODGE_Z + 1.65, 0.28, 0.045, 0.045)
        .box("#3b3f44", LODGE_X + 4.32, DECK_Y + 2.62, LODGE_Z + 1.65, 0.04, 0.14, 0.04);
      addLantern(sb, LODGE_X + 4.32, DECK_Y + 2.45, LODGE_Z + 1.65);
      // Hammock posts & stripe band (SW deck edge)
      const lodHmZ = LODGE_Z + 3.92;
      sb.cyl("#6e4422", LODGE_X - 4.45, DECK_Y + 0.95, lodHmZ, 0.11, 1.9)
        .cyl("#6e4422", LODGE_X - 0.05, DECK_Y + 0.95, lodHmZ, 0.11, 1.9);
      const lodHCols = ["#ff7043", "#ffd54a", "#26c6da", "#ff5c8a", "#ffd54a", "#ff7043"];
      for (let i = 0; i < 6; i++) {
        const t = i / 5;
        sb.box(lodHCols[i], LODGE_X - 3.95 + t * 3.4, DECK_Y + 1.1 + Math.pow((t - 0.5) * 2, 2) * 0.52, lodHmZ, 0.72, 0.08, 1.08, 0, 0, (t - 0.5) * 0.5);
      }

      // Open-slip Boathouse, connector pier from bowdeck, side docks, pilings, fenders, gable & porthole
      wb.box("#fff2b2", BH_X - 3.25, DECK_Y + 1.55, BH_Z, 0.55, 3.1, 6.2)
        .box("#fff2b2", BH_X + 3.25, DECK_Y + 1.55, BH_Z, 0.55, 3.1, 6.2)
        .box("#fff2b2", BH_X, DECK_Y + 1.55, BH_Z - 3.0, 7.0, 3.1, 0.55);
      rb.box("#ffffff", BH_X - 1.95, DECK_Y + 3.7, BH_Z, 4.75, 0.28, 7.2, 0, 0, 0.52)
        .box("#ffffff", BH_X + 1.95, DECK_Y + 3.7, BH_Z, 4.75, 0.28, 7.2, 0, 0, -0.52);
      sb.box(COL_DECK, LODGE_X + 2.5, DECK_Y - 0.1, LODGE_Z + 7.2, 2.7, 0.2, 7.6)
        .box(COL_DECK, BH_X, DECK_Y - 0.1, 21.6, 7.8, 0.2, 1.3)
        .box(COL_DECK, BH_X - 3.0, DECK_Y - 0.1, BH_Z - 0.2, 1.8, 0.2, 7.4)
        .box(COL_DECK, BH_X + 3.0, DECK_Y - 0.1, BH_Z - 0.2, 1.8, 0.2, 7.4)
        .box("#ffffff", BH_X, DECK_Y + 4.82, BH_Z, 0.34, 0.26, 7.4)
        .box("#fff2b2", BH_X, DECK_Y + 3.25, BH_Z + 2.95, 4.8, 0.56, 0.25)
        .box("#fff2b2", BH_X, DECK_Y + 3.76, BH_Z + 2.95, 3.25, 0.54, 0.25)
        .box("#fff2b2", BH_X, DECK_Y + 4.24, BH_Z + 2.95, 1.65, 0.5, 0.25)
        .cyl("#5d4037", BH_X - 3.35, DECK_Y + 0.32, BH_Z + 3.4, 0.16, 0.62)
        .cyl("#5d4037", BH_X + 3.35, DECK_Y + 0.32, BH_Z + 3.4, 0.16, 0.62)
        .cyl("#263238", BH_X - 2.15, CA.waterY + 0.52, BH_Z - 1.5, 0.18, 0.65)
        .cyl("#263238", BH_X + 2.15, CA.waterY + 0.52, BH_Z - 1.5, 0.18, 0.65)
        .cyl("#263238", BH_X - 2.15, CA.waterY + 0.52, BH_Z + 1.5, 0.18, 0.65)
        .cyl("#263238", BH_X + 2.15, CA.waterY + 0.52, BH_Z + 1.5, 0.18, 0.65)
        .torus("#e53935", BH_X + 3.25, DECK_Y + 1.55, BH_Z + 3.16, 0.38, 0, 0, 0)
        .torus("#ffffff", BH_X + 3.25, DECK_Y + 1.55, BH_Z + 3.16, 0.38, 0, 0, Math.PI / 4)
        .cyl("#dfe8ec", BH_X - 2.15, DECK_Y - 0.55, BH_Z + 2.85, 0.045, 1.65)
        .cyl("#dfe8ec", BH_X - 2.15, DECK_Y - 0.55, BH_Z + 3.35, 0.045, 1.65)
        .cyl("#dfe8ec", BH_X - 2.15, DECK_Y - 0.15, BH_Z + 3.1, 0.035, 0.52, Math.PI / 2, 0, 0)
        .cyl("#dfe8ec", BH_X - 2.15, DECK_Y - 0.55, BH_Z + 3.1, 0.035, 0.52, Math.PI / 2, 0, 0)
        .cyl("#7d5029", LODGE_X + 3.68, DECK_Y + 0.78, LODGE_Z + 6.95, 0.08, 1.56);
      addPorthole(sb, BH_X, DECK_Y + 3.75, BH_Z + 3.12, 0.58, 0);
      [BH_X - 3.25, BH_X + 3.25].forEach((px) => {
        [BH_Z - 3.2, BH_Z, BH_Z + 3.2].forEach((pz) => {
          sb.cyl("#6e4422", px, 0.18, pz, 0.24, 2.3)
            .cyl("#4f3825", px, CA.waterY + 0.08, pz, 0.26, 0.34);
        });
      });

      // Pool Terrace: deck, connector walkway, 4 pilings, white coping, pool, slide, diving board, loungers & umbrellas
      sb.box(COL_DECK, POOL_X, DECK_Y - 0.1, POOL_Z, 9.6, 0.24, 7.6)
        .box(COL_DECK, POOL_X, DECK_Y - 0.1, (POOL_Z + LODGE_Z) / 2, 3.6, 0.22, 4.6)
        .box(COL_POOL, POOL_X, DECK_Y + 0.04, POOL_Z, 5.6, 0.16, 4.0)
        .box("#ffffff", POOL_X, DECK_Y + 0.12, POOL_Z + 2.08, 6.0, 0.18, 0.24)
        .box("#ffffff", POOL_X, DECK_Y + 0.12, POOL_Z - 2.08, 6.0, 0.18, 0.24)
        .box("#ffffff", POOL_X - 2.88, DECK_Y + 0.12, POOL_Z, 0.24, 0.18, 4.2)
        .box("#ffffff", POOL_X + 2.88, DECK_Y + 0.12, POOL_Z, 0.24, 0.18, 4.2)
        .cyl("#7d5029", POOL_X + 3.9, DECK_Y + 1.05, POOL_Z - 1.5, 0.12, 2.1)
        .cyl("#7d5029", POOL_X + 3.9, DECK_Y + 1.05, POOL_Z - 0.5, 0.12, 2.1)
        .box("#1e8ca6", POOL_X + 3.9, DECK_Y + 2.1, POOL_Z - 1.0, 1.05, 0.14, 1.35)
        .box("#ffca28", POOL_X + 2.95, DECK_Y + 1.15, POOL_Z - 1.0, 2.75, 0.18, 0.85, 0, 0, 0.62)
        .box("#ffffff", POOL_X - 3.3, DECK_Y + 0.42, POOL_Z, 1.65, 0.1, 0.6);
      [POOL_X - 4.2, POOL_X + 4.2].forEach((px) => {
        [POOL_Z - 3.2, POOL_Z + 3.2].forEach((pz) => {
          sb.cyl("#7d4f28", px, 0.18, pz, 0.22, 2.25);
        });
      });
      [-1.7, 1.7].forEach((ox, idx) => {
        sb.box("#fff8e1", POOL_X + ox, DECK_Y + 0.22, POOL_Z - 2.9, 1.75, 0.22, 0.78)
          .box(idx === 0 ? "#ff7043" : "#26c6da", POOL_X + ox + 0.2, DECK_Y + 0.35, POOL_Z - 2.9, 0.95, 0.06, 0.62);
      });
      [POOL_X - 3.7, POOL_X + 3.7].forEach((ux, i) => {
        sb.cyl("#7d5029", ux, DECK_Y + 1.35, POOL_Z + 2.4, 0.07, 2.7)
          .cone(i === 0 ? "#ff7043" : "#1e8ca6", ux, DECK_Y + 2.75, POOL_Z + 2.4, 1.55, 0.65)
          .cone("#fff8e1", ux, DECK_Y + 2.78, POOL_Z + 2.4, 1.05, 0.5);
      });

      // Builder's stall + stepping stones + sign header matching exact landing layout
      const sy = gy(STALL_Z, STALL_X);
      sb.box("#8a582e", STALL_X, sy + 0.12, STALL_Z, 3.68, 0.42, 2.58)
        .box("#a66e3d", STALL_X, sy + 0.35, STALL_Z, 3.56, 0.08, 2.46)
        .cyl("#f5e6c4", STALL_X + 1.9, gy(STALL_Z - 0.9, STALL_X + 1.9) + 0.05, STALL_Z - 0.9, 0.62, 0.12)
        .cyl("#ede0c0", STALL_X + 2.75, gy(STALL_Z - 2.0, STALL_X + 2.75) + 0.05, STALL_Z - 2.0, 0.56, 0.12)
        .cyl("#f5e6c4", STALL_X + 3.45, gy(STALL_Z - 3.05, STALL_X + 3.45) + 0.05, STALL_Z - 3.05, 0.62, 0.12)
        .box("#b8804a", STALL_X, sy + 0.66, STALL_Z - 0.58, 3.1, 0.92, 0.78)
        .box("#f7e6b5", STALL_X, sy + 1.15, STALL_Z - 0.58, 3.22, 0.12, 0.9)
        .cyl("#7d5029", STALL_X - 1.5, sy + 1.48, STALL_Z - 0.95, 0.11, 2.75)
        .cyl("#7d5029", STALL_X + 1.5, sy + 1.48, STALL_Z - 0.95, 0.11, 2.75)
        .cyl("#7d5029", STALL_X - 1.5, sy + 1.48, STALL_Z + 0.95, 0.11, 2.75)
        .cyl("#7d5029", STALL_X + 1.5, sy + 1.48, STALL_Z + 0.95, 0.11, 2.75);
      for (let i = -3; i <= 3; i++) {
        sb.box(i % 2 === 0 ? "#1c8ca6" : "#fff8e1", STALL_X + i * 0.5, sy + 2.86, STALL_Z, 0.5, 0.15, 2.65, 0.15, 0, 0);
      }
      sb.box("#e3f2fd", STALL_X - 0.78, sy + 1.25, STALL_Z - 0.55, 0.68, 0.05, 0.48)
        .cyl("#1e8ca6", STALL_X + 0.2, sy + 1.38, STALL_Z - 0.58, 0.15, 0.3)
        .cyl("#f5c84c", STALL_X + 0.55, sy + 1.38, STALL_Z - 0.58, 0.15, 0.3)
        .cyl("#ff7043", STALL_X + 0.9, sy + 1.38, STALL_Z - 0.58, 0.15, 0.3);
      addLantern(sb, STALL_X - 1.5, sy + 2.52, STALL_Z + 0.95);
      addLantern(sb, STALL_X + 1.5, sy + 2.52, STALL_Z + 0.95);

      // Palms, bark rings & coral beach rocks live on shared sibling lodge-shared-lagoon (0 swap diff)

      // Moored boats live on shared sibling lodge-shared-boats (exact 1:1 geometry/material/rotY, 0 swap diff)

      const tagLod = (mesh, name) => {
        mesh.name = name;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.userData.packKeep = 1;
        mesh.userData.keepUnpacked = true;
        mesh.userData.noTrim = true;
        mesh.userData.noMerge = true;
        grp.add(mesh);
      };
      tagLod(sb.build({ roughness: 0.78, metalness: 0.04 }), "lodge-lod-body");
      tagLod(wb.build({ map: clapTex, roughness: 0.72, metalness: 0.04 }), "lodge-lod-walls");
      tagLod(rb.build({ map: shingleTex, roughness: 0.55, metalness: 0.12 }), "lodge-lod-roof");
      grp.visible = false;
      grp.userData.packKeep = 1;
      grp.userData.keepUnpacked = true;
      grp.userData.noTrim = true;
      grp.userData.noMerge = true;
      return grp;
    })();
    const lodParent = rootGrp.parent || CA.scene;
    const lodWrap = new K.Group();
    lodWrap.name = "lodge-lod-wrap";
    lodWrap.userData.packKeep = 1;
    lodWrap.userData.keepUnpacked = true;
    lodWrap.userData.noTrim = true;
    lodWrap.userData.noMerge = true;
    lodWrap.position.copy(rootGrp.position);
    lodWrap.rotation.copy(rootGrp.rotation);
    const lodSigns = (function () {
      const sgb = createBatch(K);
      const _sy = gy(STALL_Z, STALL_X);
      sgb.box("#cfc8bc", STALL_X, _sy + 3.45, STALL_Z + 0.91, 2.76, 0.99, 0.06)
         .box("#e9e4da", STALL_X, _sy + 3.45, STALL_Z + 0.92, 2.58, 0.82, 0.07)
         .box("#b8c2c5", STALL_X, _sy + 3.57, STALL_Z + 0.935, 1.95, 0.16, 0.06)
         .box("#c9cfd1", STALL_X, _sy + 3.31, STALL_Z + 0.935, 1.35, 0.1, 0.06)
         .box("#cfc8bc", BH_X - 3.0, DECK_Y + 1.88, BH_Z + 3.14, 2.46, 0.89, 0.06)
         .box("#e9e4da", BH_X - 3.0, DECK_Y + 1.88, BH_Z + 3.15, 2.28, 0.72, 0.07)
         .box("#b8c2c5", BH_X - 3.0, DECK_Y + 1.99, BH_Z + 3.165, 1.65, 0.15, 0.06)
         .box("#c9cfd1", BH_X - 3.0, DECK_Y + 1.75, BH_Z + 3.165, 1.15, 0.1, 0.06);
      const sm = sgb.build({ basic: true });
      sm.name = "lodge-lod-signs";
      sm.material = new K.Basic({ vertexColors: true, fog: true });
      sm.castShadow = false;
      sm.receiveShadow = false;
      sm.visible = false;
      sm.userData.packKeep = 1;
      sm.userData.keepUnpacked = true;
      sm.userData.noTrim = true;
      sm.userData.noMerge = true;
      return sm;
    })();
    lodWrap.add(lodShell);
    lodWrap.add(lodSigns);
    lodParent.add(lodWrap);

    const _rmMQ = typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
    const _boatTmpVec = K.Vector3 ? new K.Vector3() : { x: 0, y: 0, z: 0 };
    function _isReducedMotion() {
      return !!(_rmMQ && _rmMQ.matches) || !!(CA.state && CA.state().reduceMotion);
    }
    function _smoothstep(edge0, edge1, x) {
      const k = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
      return k * k * (3 - 2 * k);
    }
    function _sampleWaveH(wx, wz, t) {
      if (typeof CA.waveH === "function") return CA.waveH(wx, wz, t);
      const r = Math.hypot(wx, wz);
      const hk = 1 - 0.85 * _smoothstep(82.6, 89.6, r) * (1 - _smoothstep(106.25, 126.25, r));
      const sea = _smoothstep(50, 210, r);
      let s = (Math.sin(wx * 0.05 + t * 0.5) * 0.18 + Math.cos(wz * 0.044 + t * 0.4) * 0.12) * hk;
      s += sea * (
        Math.sin(wx * 0.018 + wz * 0.006 + t * 0.26) * 2.2 +
        Math.sin(-wx * 0.016 + wz * 0.07 + t * 0.4) * 0.9 +
        Math.sin(wx * 0.09 - wz * 0.04 + t * 0.55) * 0.45
      );
      s += Math.sin(wx * 0.16 + wz * 0.11 + t * 0.8) * 0.34 + Math.cos(-wx * 0.09 + wz * 0.14 + t * 0.62) * 0.22;
      return s;
    }
    let _oceanMat = null;
    function _findOceanMat() {
      if (_oceanMat && _oceanMat.normalMap && _oceanMat.normalMap.offset) return _oceanMat;
      if (!CA.scene) return null;
      const checkObj = (ch) => {
        if (_oceanMat) return;
        const mat = ch && ch.material;
        if (mat && typeof mat.customProgramCacheKey === "function" && mat.normalMap && mat.normalMap.offset) {
          if (String(mat.customProgramCacheKey()).indexOf("gpuwater") === 0) {
            _oceanMat = mat;
          }
        }
      };
      if (typeof CA.scene.traverse === "function") {
        CA.scene.traverse(checkObj);
      } else if (CA.scene.children) {
        for (let i = 0; i < CA.scene.children.length; i++) checkObj(CA.scene.children[i]);
      }
      return _oceanMat;
    }
    function _getWaterTime(fallbackT) {
      const mat = _findOceanMat();
      if (mat && mat.normalMap && mat.normalMap.offset) {
        const u = mat.normalMap.offset.x / 0.012;
        if (Number.isFinite(u)) return u;
      }
      return fallbackT;
    }
    let elapsed = 0;
    let lodCulled = false;
    const LOD_HIDE_DIST = 300;
    const LOD_SHOW_DIST = 290;
    function setLodCulled(cull) {
      if (lodCulled === cull) return;
      lodCulled = cull;
      rootGrp.visible = !cull;
      lodShell.visible = cull;
      lodSigns.visible = false;
    }
    function frame(dt) {
      if (!(typeof window !== "undefined" && window.__videoPause) && !_isReducedMotion()) {
        elapsed += Math.min(0.05, dt || 0.016);
      }
      const insideLodge = !!(root.HarborLodgeInterior && root.HarborLodgeInterior.active && root.HarborLodgeInterior.active());
      if (insideLodge) {
        // Interior hides outdoor world itself; keep silhouette hidden
        lodShell.visible = false;
        lodSigns.visible = false;
        sharedBoatsGrp.visible = false;
        const _lg = CA.scene.getObjectByName("lodge-shared-lagoon");
        if (_lg) _lg.visible = false;
        return;
      }
      sharedBoatsGrp.visible = true;
      const _lgVis = CA.scene.getObjectByName("lodge-shared-lagoon");
      if (_lgVis && !_lgVis.visible) _lgVis.visible = true;
      if (CA.camera) {
        const camD = Math.hypot(CA.camera.position.x - island.cx, CA.camera.position.z - island.cz);
        if (!lodCulled && camD > LOD_HIDE_DIST) {
          setLodCulled(true);
        } else if (lodCulled && camD < LOD_SHOW_DIST) {
          setLodCulled(false);
        }
      }
      let popFinished = false;
      for (const id in popAnims) {
        const a = popAnims[id];
        a.t = Math.min(1, a.t + (dt || 0.016) * 2.4);
        const s = a.t < 0.7 ? (a.t / 0.7) * 1.08 : 1.08 - ((a.t - 0.7) / 0.3) * 0.08;
        if (partsGroup[id]) partsGroup[id].scale.setScalar(s);
        if (a.t >= 1) {
          if (partsGroup[id]) partsGroup[id].scale.setScalar(1);
          delete popAnims[id];
          popFinished = true;
        }
      }
      if (popFinished && Object.keys(popAnims).length === 0) rebuildStaticBatches();
      if (lodCulled) return;
      if (activeRig && CA.mode === "walk") {
        restoreMotorboatRig();
      }

      const _camD = CA.camera ? Math.hypot(CA.camera.position.x - island.cx, CA.camera.position.z - island.cz) : 0;
      const _bobFade = _camD <= 140 ? 1 : (_camD >= 220 ? 0 : (220 - _camD) / 80);
      const _paused = !!(typeof window !== "undefined" && window.__videoPause);
      const _reduceMotion = _isReducedMotion();

      // Smooth Captain's Wheel spin animation (180° per E press) + subtle visual glint pulse for muted players
      if (wheelMesh && Math.abs(wheelTargetRot - wheelRot) > 0.002) {
        wheelRot += (wheelTargetRot - wheelRot) * Math.min(1, (dt || 0.016) * 5.2);
        if (Math.abs(wheelTargetRot - wheelRot) <= 0.002) wheelRot = wheelTargetRot;
        wheelMesh.rotation.x = wheelRot;
      }
      if (!_paused && !_reduceMotion) {
        if (wheelGlintTimer > 0 && wheelMesh) {
          wheelGlintTimer = Math.max(0, wheelGlintTimer - (dt || 0.016));
          const env = wheelGlintTimer / 0.75;
          const wave = Math.sin(wheelGlintTimer * Math.PI * 5.3);
          const p = 1.0 + wave * 0.10 * env;
          wheelMesh.scale.setScalar(p);
          if (wheelMesh.material && wheelMesh.material.emissive) {
            wheelMesh.material.emissiveIntensity = Math.max(0, 0.42 * (0.5 + 0.5 * wave) * env);
          }
        } else if (wheelMesh) {
          if (wheelMesh.scale.x !== 1) wheelMesh.scale.setScalar(1);
          if (wheelMesh.material && wheelMesh.material.emissive && wheelMesh.material.emissiveIntensity !== 0) {
            wheelMesh.material.emissiveIntensity = 0;
          }
        }
        if (pennantFlutterTimer > 0 && mastPennantGeo && mastPennantVerts) {
          pennantFlutterTimer = Math.max(0, pennantFlutterTimer - (dt || 0.016));
          const pAttr = mastPennantGeo.attributes.position;
          if (pennantFlutterTimer > 0) {
            const env = Math.min(1, pennantFlutterTimer / 1.65);
            for (let k = 0; k < mastPennantVerts.length; k++) {
              const pv = mastPennantVerts[k];
              const wz = Math.sin(elapsed * 22 - pv.u * 5.0) * 0.18 * pv.u * env;
              const wy = Math.cos(elapsed * 18 - pv.u * 4.0) * 0.035 * pv.u * env;
              pAttr.setXYZ(pv.i, pv.x, pv.y + wy, pv.z + wz);
            }
          } else {
            for (let k = 0; k < mastPennantVerts.length; k++) {
              const pv = mastPennantVerts[k];
              pAttr.setXYZ(pv.i, pv.x, pv.y, pv.z);
            }
          }
          pAttr.needsUpdate = true;
        }
      }

      // Sunset lantern glow pass (reads Ne.sunset -> smooth warm emissive boost)
      const isSunset = !!(CA.state && CA.state() && CA.state().sunset);
      const targetGlow = isSunset ? 0.98 : 0.28;
      if (Math.abs(sunsetGlowMat.emissiveIntensity - targetGlow) > 0.005) {
        sunsetGlowMat.emissiveIntensity += (targetGlow - sunsetGlowMat.emissiveIntensity) * Math.min(1, (dt || 0.016) * 4.5);
      }
      if (!_paused) {
        const waveT = _getWaterTime(elapsed);
        const _eps = 1.2;
        const _boatWorld = _boatTmpVec;
        let bi = 0;
        for (const id in boatMeshes) {
          const bm = boatMeshes[id];
          if (bm.visible) {
            if (bm.rotation.order !== "YXZ") bm.rotation.order = "YXZ";
            if (_reduceMotion || _bobFade <= 0.001) {
              bm.position.y = CA.waterY + 0.14;
              bm.rotation.x = 0;
              bm.rotation.z = 0;
              if (bm.userData && bm.userData.pennant) bm.userData.pennant.rotation.y = 0;
            } else {
              const wx = bm.getWorldPosition ? bm.getWorldPosition(_boatWorld).x : bm.position.x;
              const wz = bm.getWorldPosition ? _boatWorld.z : bm.position.z;
              const hC = _sampleWaveH(wx, wz, waveT);
              const dhdx = (_sampleWaveH(wx + _eps, wz, waveT) - hC) / _eps;
              const dhdz = (_sampleWaveH(wx, wz + _eps, waveT) - hC) / _eps;
              const yaw = bm.rotation.y || 0;
              const sinY = Math.sin(yaw);
              const cosY = Math.cos(yaw);
              const slopeFwd = dhdx * sinY + dhdz * cosY;
              const slopeRgt = dhdx * cosY - dhdz * sinY;
              const pitch = Math.max(-0.18, Math.min(0.18, -Math.atan(slopeFwd) * 0.85 * _bobFade));
              const roll = Math.max(-0.18, Math.min(0.18, Math.atan(slopeRgt) * 0.85 * _bobFade));
              bm.position.y = CA.waterY + 0.14 + hC * _bobFade;
              bm.rotation.x = pitch;
              bm.rotation.z = roll;
              if (bm.userData && bm.userData.pennant) {
                bm.userData.pennant.rotation.y = Math.sin(waveT * 2.8 + bi) * 0.22 * _bobFade;
              }
            }
          }
          bi++;
        }
        // Sway tropical palms gently on the ocean wave clock (honors pause & Reduce Motion)
        if (typeof swayPalms !== "undefined" && swayPalms.length) {
          for (let pi = 0; pi < swayPalms.length; pi++) {
            const pm = swayPalms[pi];
            if (_reduceMotion || _bobFade <= 0.001) {
              pm.rotation.z = 0;
              pm.rotation.x = 0;
            } else {
              const ph = (pm.userData && pm.userData.swayPhase) || 0;
              pm.rotation.z = Math.sin(waveT * 1.15 + ph) * 0.042 * _bobFade;
              pm.rotation.x = Math.cos(waveT * 0.85 + ph * 1.3) * 0.025 * _bobFade;
            }
          }
        }
        // Sway active launched sailboat pennant as well
        if (activeRig && activeRig.userData && activeRig.userData.pennant) {
          activeRig.userData.pennant.rotation.y = _reduceMotion ? 0 : Math.sin(waveT * 3.6) * 0.28;
        }
        // Pulse subtle mooring/wake foam rings around visible moored boats
        if (wakeInst && wakeDummy) {
          for (let i = 0; i < wakeRingIds.length; i++) {
            const rid = wakeRingIds[i];
            const bm = boatMeshes[rid];
            if (bm && bm.visible) {
              const pulse = _reduceMotion ? 1.0 : (1.0 + Math.sin(waveT * 1.8 + i * 1.5) * 0.08);
              const [sx, sz] = wakeRingScales[rid];
              wakeDummy.position.set(bm.position.x, bm.position.y - 0.065, bm.position.z);
              wakeDummy.rotation.set(-Math.PI / 2, 0, bm.rotation.y);
              wakeDummy.scale.set(sx * pulse, sz * pulse, 1);
            } else {
              wakeDummy.position.set(0, -50, 0);
              wakeDummy.scale.set(0.001, 0.001, 0.001);
            }
            wakeDummy.updateMatrix();
            wakeInst.setMatrixAt(i, wakeDummy.matrix);
          }
          wakeInst.instanceMatrix.needsUpdate = true;
        }
      }

      if (CA.captain && own("stilts") && !(root.HarborLodgeInterior && root.HarborLodgeInterior.active && root.HarborLodgeInterior.active())) {
        const cp = CA.captain.position;
        const dx = cp.x - island.cx, dz = cp.z - island.cz;
        const lx = dx * right.x + dz * right.z;
        const lz = dx * inward.x + dz * inward.z;
        const onMain = Math.abs(lx - LODGE_X) <= 5.5 && Math.abs(lz - LODGE_Z) <= 4.5;
        const onBow = own("bowdeck") && (
          (lx >= LODGE_X + 4.15 && lx <= BOW_CX && Math.abs(lz - BOW_CZ) <= 2.75) ||
          Math.hypot((lx - BOW_CX) / 1.05, lz - BOW_CZ) <= 2.75
        );
        const onPool = own("pool") && ((Math.abs(lx - POOL_X) <= 4.9 && Math.abs(lz - POOL_Z) <= 3.9) || (Math.abs(lx - POOL_X) <= 2.0 && lz >= POOL_Z + 3.2 && lz <= LODGE_Z - 3.8));
        const onBH = own("boathouse") && ((Math.abs(lx - (LODGE_X + 2.5)) <= 1.4 && lz >= LODGE_Z + 3.5 && lz <= LODGE_Z + 11.0) || (Math.abs(lx - BH_X) <= 4.0 && Math.abs(lz - BH_Z) <= 4.2));
        const onBoardwalk = lx >= 12.8 && lx <= 20.0 && Math.abs(lz - LODGE_Z) <= 1.5;
        if (onMain || onBow || onPool || onBH || onBoardwalk) {
          if (cp.y < DECK_Y) cp.y = DECK_Y;
        } else if (lx >= 9.8 && lx < 12.8 && Math.abs(lz - LODGE_Z) <= 1.5) {
          const rampY = 0.25 + ((lx - 9.8) / 3.0) * (DECK_Y - 0.25);
          if (cp.y < rampY) cp.y = rampY;
        }
      }
    }

    root.HarborLodge = {
      _installed: true,
      COMPONENTS,
      BOATS,
      SLIPS,
      island,
      islandId: "harbor",
      W,
      lodgeYaw,
      DECK_Y,
      LODGE_X,
      LODGE_Z,
      STALL_X,
      STALL_Z,
      BH_X,
      BH_Z,
      POOL_X,
      POOL_Z,
      SLIP_TRIGGER_Z,
      LAUNCH_SPAWN_Z,
      DOCK_RADIUS,
      own,
      ownBoat,
      coins,
      sync,
      openShop,
      closeShop,
      buyPart,
      buyBoat,
      launchBoat,
      launchFromBasement,
      boatE,
      near,
      prompt,
      actLabel,
      act,
      frame,
      blocking() { return modalOpen; },
      leavePos() { return W(LODGE_Z, LODGE_X - 4.8, DECK_Y); },
      dispose() {
        if (_helmToastTimer) { clearTimeout(_helmToastTimer); _helmToastTimer = null; }
        if (_hlToastTimer) { clearTimeout(_hlToastTimer); _hlToastTimer = null; }
        if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
          window.removeEventListener("keydown", _onKeydown, true);
        }
        if (modal && modal.parentNode) modal.parentNode.removeChild(modal);
        const disposeObj = (obj) => {
          if (!obj) return;
          if (typeof obj.traverse === "function") {
            obj.traverse((ch) => {
              if (ch.geometry && typeof ch.geometry.dispose === "function") ch.geometry.dispose();
              if (ch.material) {
                const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
                mats.forEach((m) => { if (m && typeof m.dispose === "function") m.dispose(); });
              }
            });
          }
          if (obj.parent && typeof obj.parent.remove === "function") obj.parent.remove(obj);
        };
        disposeObj(rootGrp);
        disposeObj(lodWrap);
        disposeObj(sharedLagoonRef);
        disposeObj(sharedBoatsGrp);
        disposeObj(isleMesh);
        Object.keys(texCache).forEach((k) => {
          if (texCache[k] && typeof texCache[k].dispose === "function") texCache[k].dispose();
          delete texCache[k];
        });
        root.HarborLodge._installed = false;
      }
    };
  }

  function boot() {
    if (root.CaptainAdventure && root.CaptainAdventure.scene && root.CaptainAdventure.isl) {
      install();
    } else {
      setTimeout(boot, 50);
    }
  }
  boot();
})(typeof window !== "undefined" ? window : globalThis);
