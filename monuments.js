/* Enterable monuments. Round 1 is the Washington Monument.
   The interior is its own place: the island is hidden while you are inside.
   Progress is state.v53. Coins, fuel, and older saves stay as they are. */
(function () {
  const CA = window.CaptainAdventure;
  if (!CA || !CA.scene || !CA.gfxKit) return;

  const K = CA.gfxKit;
  const MD = window.MonumentData;
  if (!MD) {
    console.error("monument-data.js missing or failed to load");
    return;
  }
  const {
    IX, IZ, DECK_Y,
    PAY_PERFECT, PAY_RETRY, STAMPS_FOR_BOAT, BOAT_ID,
    PASSAGE, QUESTIONS, BATTLES, PRACTICE_DISTRACTORS
  } = MD;

  function state() { return CA.state(); }
  function coins() { return Math.max(0, Math.floor(Number(state().score) || 0)); }
  function addCoins(n) {
    const next = coins() + n;
    if (CA.setScore) CA.setScore(next);
    else state().score = next;
    return coins();
  }
  function persist() { if (CA.save) CA.save(); }
  function bag() {
    const s = state();
    if (!s.v53 || typeof s.v53 !== "object" || Array.isArray(s.v53)) s.v53 = {};
    const v = s.v53;
    v.ver = 1;
    if (!v.stamps || typeof v.stamps !== "object") v.stamps = {};
    if (!v.cleared || typeof v.cleared !== "object") v.cleared = {};
    if (!v.boat) v.boat = "";
    return v;
  }

  let interior = null;
  let bellPivot = null;
  let washingtonGuide = null;
  let guideQueue = null;
  let guideMesh = null;
  let guideHat = null;
  let guideBake = null;
  let guideSea = null;
  let propBakes = null;
  let humanBake = null;
  let deckView = null;
  let deckPivot = null;
  let isleMount = null;
  let bellUntil = 0;
  let panorama = null;
  let inside = false;
  let onDeck = false;
  let hidden = [];
  let vault = null;
  let savedExposure = null;
  let savedLights = [];
  let savedFog = null;
  let walkDisk = null;
  let doorWorld = null;
  let session = null;
  let card = null;
  let cardStyle = null;
  let promptEl = null;
  let toastEl = null;
  let toastTimer = 0;
  let rafId = 0;
  let disposed = false;
  let paused = false;
  let pageHiddenPaused = false;
  let lastFrameTs = 0;
  let dustMotes = null;
  let dustBaseY = null;
  let dustTime = 0;
  let spawnCamT = 1;
  let spawnCamShot = false;
  let monErrCount = 0;
  let actListener = null;
  let speaking = false;
  let speechRunId = 0;
  let washLight = null;
  const spots = [];

  // Explicit dt cap — never rely on CACore's 0.05 default silently.
  const MAX_DT = 0.1;

  function getCACore() {
    if (typeof window !== "undefined" && window.CACore && typeof window.CACore === "object") return window.CACore;
    return null;
  }

  const core = getCACore();
  // disposeSharedChildren: true — Washington Monument owns its interior meshes and textures.
  const reg = (core && typeof core.createRegistry === "function")
    ? core.createRegistry({ window, document, disposeSharedChildren: true })
    : null;

  function clampDt(dt, maxDt) {
    const limit = typeof maxDt === "number" && Number.isFinite(maxDt) && maxDt >= 0 ? maxDt : MAX_DT;
    if (core && typeof core.clampDt === "function") return core.clampDt(dt, limit);
    if (typeof dt !== "number" || !Number.isFinite(dt) || dt <= 0) return 0;
    return dt > limit ? limit : dt;
  }

  function isReducedMotion() {
    if (core && typeof core.reducedMotion === "function") {
      return core.reducedMotion({ window, document });
    }
    if (window.CAReduceMotion) return true;
    if (document.body && document.body.classList && document.body.classList.contains("ca-reduce-motion")) return true;
    try {
      if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
    } catch (err) {
      if (typeof console !== "undefined" && console.warn) console.warn("monuments:matchMedia", err);
    }
    return false;
  }

  function isMotionPaused() {
    if (core && typeof core.motionPaused === "function") {
      return core.motionPaused({ window, document });
    }
    if (document && document.hidden === true) return true;
    if (window.__videoPause) return true;
    return isReducedMotion();
  }

  function isMuted() {
    if (core && typeof core.isMuted === "function") return core.isMuted({ window });
    try {
      if (window.CASfx && typeof window.CASfx.muted === "function" && window.CASfx.muted()) return true;
    } catch (err) {
      if (typeof console !== "undefined" && console.warn) console.warn("monuments:isMuted", err);
    }
    return false;
  }

  function clearSpeechHighlight() {
    if (!card) return;
    const prev = card.querySelectorAll(".mon-sent.is-speaking");
    for (let i = 0; i < prev.length; i += 1) prev[i].classList.remove("is-speaking");
  }

  function stopSpeech() {
    speechRunId += 1;
    speaking = false;
    try {
      if (window.speechSynthesis && typeof window.speechSynthesis.cancel === "function") {
        window.speechSynthesis.cancel();
      }
    } catch (err) {
      if (typeof console !== "undefined" && console.warn) console.warn("monuments:stopSpeech", err);
    }
    clearSpeechHighlight();
    const btn = document.getElementById("mon-read-aloud");
    if (btn) btn.textContent = "Read aloud";
  }

  function showToast(msg) {
    ensureCard();
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.style.display = "block";
    if (toastTimer) {
      if (reg && typeof reg.clearTimeout === "function") reg.clearTimeout(toastTimer);
      else clearTimeout(toastTimer);
      toastTimer = 0;
    }
    const clearToast = () => {
      toastTimer = 0;
      if (toastEl) toastEl.style.display = "none";
    };
    toastTimer = (reg && typeof reg.setTimeout === "function")
      ? reg.setTimeout(clearToast, 2600)
      : setTimeout(clearToast, 2600);
  }

  function readyWait() {
    const lib = window.CaptainLiberty;
    if (lib && lib.ready && lib.ready.then) return lib.ready;
    return Promise.resolve();
  }

  function texFrom(url, repeatX, repeatY, linear) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = img.width;
        c.height = img.height;
        const g = c.getContext("2d");
        g.drawImage(img, 0, 0);
        const tex = new K.CanvasTex(c);
        tex.colorSpace = linear ? "" : "srgb";
        tex.anisotropy = 4;
        tex.wrapS = 1000;
        tex.wrapT = 1000;
        if (repeatX) tex.repeat.set(repeatX, repeatY || repeatX);
        tex.needsUpdate = true;
        tex.userData = { source: img };
        resolve(tex);
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  function bakeWarmth(base) {
    const img = base && base.userData && base.userData.source;
    const c = document.createElement("canvas");
    c.width = img ? img.width : 512;
    c.height = img ? img.height : 512;
    const g = c.getContext("2d");
    if (img) g.drawImage(img, 0, 0);
    else { g.fillStyle = "#c49a62"; g.fillRect(0, 0, c.width, c.height); }
    const light = g.createRadialGradient(c.width * 0.72, c.height * 0.2, 20, c.width * 0.7, c.height * 0.35, c.width * 0.75);
    light.addColorStop(0, "rgba(255, 214, 140, 0.55)");
    light.addColorStop(0.45, "rgba(255, 186, 110, 0.18)");
    light.addColorStop(1, "rgba(80, 42, 18, 0.28)");
    g.fillStyle = light;
    g.fillRect(0, 0, c.width, c.height);
    const ao = g.createLinearGradient(0, 0, 0, c.height);
    ao.addColorStop(0, "rgba(40, 22, 8, 0.35)");
    ao.addColorStop(0.2, "rgba(0, 0, 0, 0)");
    ao.addColorStop(0.8, "rgba(0, 0, 0, 0)");
    ao.addColorStop(1, "rgba(30, 16, 6, 0.4)");
    g.fillStyle = ao;
    g.fillRect(0, 0, c.width, c.height);
    const tex = new K.CanvasTex(c);
    tex.colorSpace = "srgb";
    tex.wrapS = 1000;
    tex.wrapT = 1000;
    tex.repeat.set(4, 5);
    tex.needsUpdate = true;
    return tex;
  }

  function bakeStone(base) {
    const img = base && base.userData && base.userData.source;
    const c = document.createElement("canvas");
    c.width = img ? img.width : 512;
    c.height = img ? img.height : 512;
    const g = c.getContext("2d");
    if (img) g.drawImage(img, 0, 0);
    else { g.fillStyle = "#f4efe6"; g.fillRect(0, 0, c.width, c.height); }
    g.fillStyle = "rgba(255, 250, 242, 0.45)";
    g.fillRect(0, 0, c.width, c.height);
    const tex = new K.CanvasTex(c);
    tex.colorSpace = "srgb";
    tex.wrapS = 1000;
    tex.wrapT = 1000;
    tex.repeat.set(3, 3);
    tex.needsUpdate = true;
    return tex;
  }

  function std(opts) {
    return new K.Standard(opts);
  }

  function add(geo, mat, x, y, z, parent, name) {
    const mesh = new K.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = false;
    mesh.receiveShadow = name === "mon-floor" || name === "mon-deck";
    mesh.name = name || "mon-prop";
    mesh.userData.packKeep = 1;
    parent.add(mesh);
    return mesh;
  }

  function instances(geo, mat, count, parent, name) {
    const mesh = new K.Instanced(geo, mat, count);
    mesh.name = name || "mon-instance";
    mesh.userData.packKeep = 1;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    parent.add(mesh);
    return mesh;
  }

  function placeInstance(mesh, i, x, y, z, sx, sy, sz, rx, rz) {
    const a = mesh.instanceMatrix.array;
    const o = i * 16;
    if (rz) {
      const c = Math.cos(rz);
      const s = Math.sin(rz);
      a[o] = sx * c; a[o + 1] = sx * s; a[o + 2] = 0; a[o + 3] = 0;
      a[o + 4] = -sy * s; a[o + 5] = sy * c; a[o + 6] = 0; a[o + 7] = 0;
      a[o + 8] = 0; a[o + 9] = 0; a[o + 10] = sz; a[o + 11] = 0;
    } else {
      const cos = rx ? Math.cos(rx) : 1;
      const sin = rx ? Math.sin(rx) : 0;
      a[o] = sx; a[o + 1] = 0; a[o + 2] = 0; a[o + 3] = 0;
      a[o + 4] = 0; a[o + 5] = sy * cos; a[o + 6] = sy * sin; a[o + 7] = 0;
      a[o + 8] = 0; a[o + 9] = -sz * sin; a[o + 10] = sz * cos; a[o + 11] = 0;
    }
    a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
  }

  function plaque(text, parent, x, y, z, w) {
    const lines = String(text).split("\n");
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = lines.length > 1 ? 180 : 128;
    const g = c.getContext("2d");
    g.fillStyle = "#f4e2c0";
    g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = "#6d4c2f";
    g.lineWidth = 10;
    g.strokeRect(8, 8, c.width - 16, c.height - 16);
    g.fillStyle = "#3e2723";
    g.font = lines.length > 1 ? "bold 34px Georgia, serif" : "bold 42px Georgia, serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    lines.forEach((line, i) => {
      const yLine = c.height / 2 + (i - (lines.length - 1) / 2) * 42;
      g.fillText(line, 256, yLine);
    });
    const tex = new K.CanvasTex(c);
    tex.colorSpace = "srgb";
    tex.needsUpdate = true;
    const mesh = add(new K.Plane(w || 1.6, lines.length > 1 ? 0.62 : 0.4), new K.Lambert({
      map: tex,
      emissive: 0xfff3dc,
      emissiveMap: tex,
      emissiveIntensity: 0.16,
      side: 0
    }), x, y, z, parent, "mon-plaque");
    return mesh;
  }

  function paintMap() {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 640;
    const g = c.getContext("2d");
    g.fillStyle = "#8ec4dc";
    g.fillRect(0, 0, 1024, 640);
    g.fillStyle = "#c4a46a";
    g.fillRect(70, 36, 620, 560);
    g.fillStyle = "#6e9a55";
    g.beginPath();
    g.moveTo(180, 70);
    g.bezierCurveTo(420, 40, 640, 90, 700, 180);
    g.bezierCurveTo(760, 280, 720, 420, 640, 520);
    g.bezierCurveTo(540, 600, 360, 590, 240, 520);
    g.bezierCurveTo(120, 440, 90, 240, 180, 70);
    g.closePath();
    g.fill();
    g.fillStyle = "#4f7d45";
    g.beginPath();
    g.ellipse(340, 180, 90, 50, -0.4, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(470, 300, 70, 36, 0.2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#3f6b38";
    g.beginPath();
    g.ellipse(300, 140, 70, 34, -0.5, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(560, 430, 80, 40, 0.3, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#1565a8";
    g.lineWidth = 16;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(560, 60);
    g.bezierCurveTo(500, 160, 580, 240, 510, 340);
    g.bezierCurveTo(450, 440, 530, 510, 470, 590);
    g.stroke();
    g.beginPath();
    g.moveTo(430, 120);
    g.lineTo(390, 220);
    g.stroke();
    g.fillStyle = "#0d47a1";
    g.font = "bold 28px Georgia, serif";
    g.fillText("Hudson", 330, 150);
    g.fillText("Delaware", 560, 400);
    g.fillStyle = "#f7f1e4";
    g.fillRect(28, 24, 360, 52);
    g.fillStyle = "#3e2723";
      g.font = "bold 40px Georgia, serif";
      g.fillText("1 inch = 100 miles", 44, 62);
    g.font = "bold 26px Georgia, serif";
    g.fillText("N", 960, 48);
    BATTLES.forEach((b) => {
      const x = b.x * 1024;
      const y = b.y * 640;
      const label = b.name + "  " + b.year;
      g.font = "bold 34px Georgia, serif";
      const tw = g.measureText(label).width;
      const lx = Math.max(16, Math.min(1024 - tw - 24, x - tw / 2));
      const ly = y < 80 ? y + 36 : y - 28;
      g.fillStyle = "rgba(247,241,228,0.94)";
      g.fillRect(lx - 8, ly - 24, tw + 16, 34);
      g.fillStyle = "#8d1c1c";
      g.beginPath();
      g.arc(x, y, 14, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#f7f1e4";
      g.lineWidth = 4;
      g.stroke();
      const fx = x - 28;
      const fy = y - 22;
      for (let s = 0; s < 5; s++) {
        g.fillStyle = s % 2 ? "#f7f4ee" : "#b71c1c";
        g.fillRect(fx, fy + s * 3.2, 16, 3.4);
      }
      g.fillStyle = "#1a3a7a";
      g.fillRect(fx, fy, 8, 8);
      g.fillStyle = "#2b2118";
      g.fillText(label, lx, ly);
    });
    const tex = new K.CanvasTex(c);
    tex.colorSpace = "srgb";
    tex.needsUpdate = true;
    return tex;
  }

  function paintChecks() {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 512;
    const g = c.getContext("2d");
    const n = 8;
    const cell = 512 / n;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        g.fillStyle = (x + y) % 2 ? "#f4efe4" : "#cfc4b2";
        g.fillRect(x * cell, y * cell, cell + 1, cell + 1);
      }
    }
    const sheen = g.createLinearGradient(0, 0, 512, 512);
    sheen.addColorStop(0, "rgba(255,255,255,0.28)");
    sheen.addColorStop(0.45, "rgba(255,255,255,0)");
    sheen.addColorStop(1, "rgba(255,255,255,0.12)");
    g.fillStyle = sheen;
    g.fillRect(0, 0, 512, 512);
    const tex = new K.CanvasTex(c);
    tex.colorSpace = "srgb";
    tex.wrapS = 1000;
    tex.wrapT = 1000;
    tex.repeat.set(8, 12);
    tex.needsUpdate = true;
    return tex;
  }

  function paintRug() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const g = c.getContext("2d");
    g.fillStyle = "#7b2d2d";
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = "#e6c27a";
    g.lineWidth = 14;
    g.strokeRect(18, 18, 220, 220);
    g.strokeStyle = "#f4e2c0";
    g.lineWidth = 4;
    g.strokeRect(40, 40, 176, 176);
    const tex = new K.CanvasTex(c);
    tex.colorSpace = "srgb";
    tex.needsUpdate = true;
    return tex;
  }

  function paintGlobe() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 128;
    const g = c.getContext("2d");
    g.fillStyle = "#1e88e5";
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = "#66bb6a";
    g.beginPath();
    g.ellipse(70, 64, 36, 48, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(180, 50, 28, 36, 0.4, 0, Math.PI * 2);
    g.fill();
    const tex = new K.CanvasTex(c);
    tex.colorSpace = "srgb";
    tex.needsUpdate = true;
    return tex;
  }

  function lathe(profile, seg) {
    const geo = new K.Geo();
    const n = profile.length;
    const pos = [];
    const idx = [];
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      for (let j = 0; j < n; j++) {
        const r = Math.max(0.0008, profile[j][0]);
        pos.push(r * c, profile[j][1], r * s);
      }
    }
    for (let i = 0; i < seg; i++) {
      for (let j = 0; j < n - 1; j++) {
        const a = i * n + j;
        const b = a + n;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  function limb(topR, botR, len, seg) {
    const p = [];
    for (let m = 0; m <= 6; m++) {
      const g = -Math.PI / 2 + (m / 6) * (Math.PI / 2);
      p.push([Math.cos(g) * botR, -len + Math.sin(g) * botR]);
    }
    for (let m = 1; m <= 6; m++) {
      const g = (m / 6) * (Math.PI / 2);
      p.push([Math.cos(g) * topR, Math.sin(g) * topR]);
    }
    return lathe(p, seg || 14);
  }

  function ell(rx, ry, rz, ws, hs) {
    const g = new K.Sphere(1, ws || 16, hs || 12);
    g.scale(rx, ry, rz);
    return g;
  }

  function headGeo(r) {
    const g = new K.Sphere(r, 26, 18);
    const h = g.attributes.position;
    for (let i = 0; i < h.count; i++) {
      let x = h.getX(i);
      let y = h.getY(i);
      let z = h.getZ(i);
      const b = y / r;
      if (b < 0) {
        const m = Math.pow(-b, 1.25);
        x *= 1 + 0.22 * m;
        z *= z > 0 ? 1 + 0.08 * m : 1 - 0.1 * m;
        y *= 1.06;
      } else y *= 1.05;
      if (z > 0) {
        const nx = Math.exp(-(x * x) / (r * r * 0.035));
        const ny = Math.exp(-Math.pow((y + 0.01) / r, 2) / 0.09);
        z += nx * ny * r * 0.34;
      }
      h.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    return g;
  }

  function tricornGeo() {
    const geo = lathe([
      [0.001, 0.06],
      [0.08, 0.09],
      [0.14, 0.12],
      [0.2, 0.04],
      [0.32, -0.015],
      [0.38, 0.02],
      [0.4, 0.045]
    ], 24);
    const h = geo.attributes.position;
    for (let i = 0; i < h.count; i++) {
      const x = h.getX(i);
      const y = h.getY(i);
      const z = h.getZ(i);
      const ang = Math.atan2(z, x);
      const rad = Math.hypot(x, z);
      let lift = 0;
      [Math.PI / 2, Math.PI * 1.15, -Math.PI / 2.4].forEach((a) => {
        let d = Math.abs(ang - a);
        if (d > Math.PI) d = Math.PI * 2 - d;
        lift = Math.max(lift, Math.exp(-d * d * 6.5) * Math.max(0, rad - 0.1) * 0.42);
      });
      h.setY(i, y + lift);
    }
    geo.computeVertexNormals();
    return geo;
  }

  function bakeParts(parent, parts, name) {
    const groups = new Map();
    parts.forEach((p) => {
      if (!groups.has(p.mat)) groups.set(p.mat, []);
      groups.get(p.mat).push(p);
    });
    groups.forEach((list, mat) => {
      const pos = [];
      const idx = [];
      let base = 0;
      list.forEach((p) => {
        const src = p.geo;
        if (src.computeVertexNormals && !src.attributes.normal) src.computeVertexNormals();
        const pa = src.attributes.position;
        const index = src.index ? src.index.array : null;
        const cz = Math.cos(p.rz || 0);
        const sz = Math.sin(p.rz || 0);
        const cx = Math.cos(p.rx || 0);
        const sx = Math.sin(p.rx || 0);
        const cy = Math.cos(p.ry || 0);
        const sy = Math.sin(p.ry || 0);
        const scx = p.sx || 1;
        const scy = p.sy || 1;
        const scz = p.sz || 1;
        for (let i = 0; i < pa.count; i++) {
          let x = pa.getX(i) * scx;
          let y = pa.getY(i) * scy;
          let z = pa.getZ(i) * scz;
          const x1 = x * cz - y * sz;
          const y1 = x * sz + y * cz;
          const z1 = z;
          const y2 = y1 * cx - z1 * sx;
          const z2 = y1 * sx + z1 * cx;
          const x2 = x1;
          const x3 = x2 * cy + z2 * sy;
          const z3 = -x2 * sy + z2 * cy;
          pos.push(x3 + (p.x || 0), y2 + (p.y || 0), z3 + (p.z || 0));
        }
        if (index) {
          for (let i = 0; i < index.length; i++) idx.push(index[i] + base);
        } else {
          for (let i = 0; i < pa.count; i += 3) idx.push(base + i, base + i + 1, base + i + 2);
        }
        base += pa.count;
      });
      const geo = new K.Geo();
      geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      add(geo, mat, 0, 0, 0, parent, name);
    });
  }

  function parseProp(buf) {
    const v = new DataView(buf);
    const nv = v.getUint32(4, true);
    const ni = v.getUint32(8, true);
    const use32 = v.getUint32(12, true);
    let o = 16;
    const pos = new Float32Array(nv * 3);
    for (let i = 0; i < pos.length; i++) { pos[i] = v.getFloat32(o, true); o += 4; }
    const colors = new Float32Array(nv * 3);
    for (let i = 0; i < colors.length; i++) { colors[i] = v.getUint8(o) / 255; o += 1; }
    const indices = new Uint32Array(ni);
    for (let i = 0; i < ni; i++) {
      indices[i] = use32 ? v.getUint32(o, true) : v.getUint16(o, true);
      o += use32 ? 4 : 2;
    }
    return { pos, colors, indices };
  }

  function parseWashington(buf) {
    const v = new DataView(buf);
    const nv = v.getUint32(4, true);
    const ni = v.getUint32(8, true);
    const nf = v.getUint32(12, true);
    let o = 16;
    const positions = new Float32Array(nf * nv * 3);
    for (let i = 0; i < positions.length; i++) { positions[i] = v.getFloat32(o, true); o += 4; }
    const colors = new Float32Array(nv * 3);
    for (let i = 0; i < colors.length; i++) { colors[i] = v.getUint8(o) / 255; o += 1; }
    const indices = new Uint32Array(ni);
    for (let i = 0; i < ni; i++) { indices[i] = v.getUint16(o, true); o += 2; }
    const hands = new Float32Array(nf * 3);
    for (let i = 0; i < hands.length; i++) { hands[i] = v.getFloat32(o, true); o += 4; }
    return { nv, nf, positions, colors, indices, hands };
  }

  function geoFromBake(bake) {
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(bake.pos.slice(), 3));
    geo.setAttribute("color", new K.Attr(bake.colors, 3));
    geo.setIndex(Array.from(bake.indices));
    geo.computeVertexNormals();
    return geo;
  }

  function seatHat(x, y, z) {
    const py = 1.63;
    const pz = 0.03;
    const ay = y - py;
    const az = z - pz;
    const c = Math.cos(0.1);
    const s = Math.sin(0.1);
    return [x, py + ay * c - az * s, pz + ay * s + az * c];
  }

  function pushSeated(pos, x, y, z) {
    const p = seatHat(x, y, z);
    pos.push(p[0], p[1], p[2]);
  }

  function hatGeo(pos, idx) {
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  function snugCrown() {
    const pos = [];
    const idx = [];
    const rows = 7;
    const seg = 14;
    const stride = seg + 1;
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      const y = 1.62 + Math.sin(t * Math.PI * 0.5) * 0.12;
      const shrink = Math.cos(t * Math.PI * 0.5);
      const rx = 0.118 * shrink + 0.008;
      const rz = 0.128 * shrink + 0.008;
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        pushSeated(pos, Math.cos(a) * rx, y, 0.02 + Math.sin(a) * rz);
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < seg; i++) {
        const a = j * stride + i;
        idx.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
        idx.push(a, a + 1, a + stride, a + 1, a + stride + 1, a + stride);
      }
    }
    return hatGeo(pos, idx);
  }

  function brimEdge(a, b, t) {
    const ox = a[0] + (b[0] - a[0]) * t;
    const oz = a[1] + (b[1] - a[1]) * t;
    const len = Math.hypot(ox, oz) || 1;
    const bow = Math.sin(t * Math.PI) * 0.018;
    const bx = ox + (ox / len) * bow;
    const bz = oz + (oz / len) * bow;
    const bl = Math.hypot(bx, bz) || 1;
    return { bx: bx, bz: bz, ix: bx / bl * 0.124, iz: bz / bl * 0.124, ux: bx / bl, uz: bz / bl };
  }

  function brimPanel(a, b) {
    const pos = [];
    const idx = [];
    const n = 5;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const e = brimEdge(a, b, t);
      const lift = 0.04 + Math.sin(t * Math.PI) * 0.11;
      const yOut = 1.63 + lift;
      pushSeated(pos, e.ix, 1.625, e.iz);
      pushSeated(pos, e.bx, yOut, e.bz);
      pushSeated(pos, e.bx - e.ux * 0.014, yOut - 0.012, e.bz - e.uz * 0.014);
    }
    for (let i = 0; i < n; i++) {
      const k = i * 3;
      idx.push(k, k + 1, k + 3, k + 1, k + 4, k + 3);
      idx.push(k, k + 3, k + 1, k + 1, k + 3, k + 4);
      idx.push(k + 1, k + 2, k + 4, k + 2, k + 5, k + 4);
      idx.push(k + 1, k + 4, k + 2, k + 2, k + 4, k + 5);
    }
    return hatGeo(pos, idx);
  }

  function brimTrim(a, b) {
    const pos = [];
    const idx = [];
    const n = 4;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const e = brimEdge(a, b, t);
      const lift = 0.04 + Math.sin(t * Math.PI) * 0.11;
      const y = 1.636 + lift;
      pushSeated(pos, e.bx - e.ux * 0.01, y, e.bz - e.uz * 0.01);
      pushSeated(pos, e.bx + e.ux * 0.004, y + 0.006, e.bz + e.uz * 0.004);
    }
    for (let i = 0; i < n; i++) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
    return hatGeo(pos, idx);
  }

  function smoothHead(geo) {
    const pos = geo.attributes.position;
    const index = geo.index.array;
    const n = pos.count;
    const sum = new Float32Array(n * 3);
    const cnt = new Float32Array(n);
    const head = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (pos.getY(i) > 1.48) head[i] = 1;
    for (let i = 0; i < index.length; i += 3) {
      const tri = [index[i], index[i + 1], index[i + 2]];
      for (let a = 0; a < 3; a++) {
        const v = tri[a];
        if (!head[v]) continue;
        for (let b = 0; b < 3; b++) {
          if (a === b || !head[tri[b]]) continue;
          sum[v * 3] += pos.getX(tri[b]);
          sum[v * 3 + 1] += pos.getY(tri[b]);
          sum[v * 3 + 2] += pos.getZ(tri[b]);
          cnt[v]++;
        }
      }
    }
    for (let i = 0; i < n; i++) {
      if (!head[i] || cnt[i] < 2) continue;
      const k = 0.32;
      pos.setXYZ(i,
        pos.getX(i) * (1 - k) + (sum[i * 3] / cnt[i]) * k,
        pos.getY(i) * (1 - k) + (sum[i * 3 + 1] / cnt[i]) * k,
        pos.getZ(i) * (1 - k) + (sum[i * 3 + 2] / cnt[i]) * k);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }

  const GW = { dy: -0.045, dz: 0.025, hx: 0.118, hy: 0.142, hz: 0.122 };
  GW.HY = 1.64 + GW.dy;
  GW.hcy = 1.615 + GW.dy;
  GW.hcz = 0.014 + GW.dz;
  function gwY(y) { return y + GW.dy; }
  function gwZ(z) { return z + GW.dz; }
  function onFace(x, y, extra) {
    const t = 1 - (x / GW.hx) * (x / GW.hx) - ((y - GW.hcy) / GW.hy) * ((y - GW.hcy) / GW.hy);
    return [x, y, GW.hcz + GW.hz * Math.sqrt(Math.max(0.08, t)) + (extra || 0)];
  }

  function headGeo() {
    const g = new K.Sphere(1, 28, 20);
    g.scale(GW.hx, GW.hy, GW.hz);
    const h = g.attributes.position;
    const cols = new Float32Array(h.count * 3);
    const linByte = (u) => (u <= 0.04045 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4));
    const skin = [linByte(242 / 255), linByte(194 / 255), linByte(170 / 255)];
    const rose = [linByte(234 / 255), linByte(181 / 255), linByte(164 / 255)];
    const hw = 0.42 * GW.hx;
    for (let i = 0; i < h.count; i++) {
      let x = h.getX(i);
      let y = h.getY(i);
      let z = h.getZ(i);
      const nose = Math.exp(-(x * x) / 0.00035) * Math.exp(-Math.pow(y + 0.02, 2) / 0.0011);
      if (z > 0) z += nose * 0.011;
      const lift = Math.exp(-Math.pow(Math.abs(x) - hw, 2) / 0.0007) * Math.exp(-Math.pow(y + 0.05, 2) / 0.0007);
      y += lift * 0.006;
      if (z > 0) z += lift * 0.003;
      const dx = Math.abs(x) - 0.055;
      const dy = y + 0.028;
      const w = Math.exp(-(dx * dx) / 0.0022 - (dy * dy) / 0.0014) * Math.max(0, Math.min(1, (z + 0.02) / 0.08)) * 0.32;
      cols[i * 3] = skin[0] + (rose[0] - skin[0]) * w;
      cols[i * 3 + 1] = skin[1] + (rose[1] - skin[1]) * w;
      cols[i * 3 + 2] = skin[2] + (rose[2] - skin[2]) * w;
      h.setXYZ(i, x, y + GW.hcy, z + GW.hcz);
    }
    g.setAttribute("color", new K.Attr(cols, 3));
    g.computeVertexNormals();
    g.boundingSphere = null;
    g.boundingBox = null;
    g.computeBoundingSphere();
    return g;
  }

  function smileGeo() {
    const hw = 0.42 * GW.hx;
    const keys = [
      onFace(-hw, GW.HY - 0.05, 0.004),
      onFace(-hw * 0.55, GW.HY - 0.064, 0.004),
      onFace(0, GW.HY - 0.072, 0.004),
      onFace(hw * 0.55, GW.HY - 0.064, 0.004),
      onFace(hw, GW.HY - 0.05, 0.004)
    ];
    const pts = [];
    const n = 18;
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1)) * (keys.length - 1);
      const i0 = Math.min(keys.length - 2, Math.floor(t));
      const f = t - i0;
      const a = keys[i0];
      const b = keys[i0 + 1];
      pts.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]);
    }
    const seg = 8;
    const pos = [];
    const idx = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      let tx = next[0] - prev[0];
      let ty = next[1] - prev[1];
      let tz = next[2] - prev[2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;
      let sx = ty;
      let sy = -tx;
      let sz = 0;
      const sl = Math.hypot(sx, sy, sz) || 1;
      sx /= sl; sy /= sl;
      const ux = ty * sz - tz * sy;
      const uy = tz * sx - tx * sz;
      const uz = tx * sy - ty * sx;
      for (let k = 0; k < seg; k++) {
        const a = (k / seg) * Math.PI * 2;
        const c = Math.cos(a);
        const s = Math.sin(a);
        pos.push(
          p[0] + (sx * c + ux * s) * 0.0072,
          p[1] + (sy * c + uy * s) * 0.0072,
          p[2] + (sz * c + uz * s) * 0.0072
        );
      }
    }
    for (let i = 0; i < pts.length - 1; i++) {
      for (let k = 0; k < seg; k++) {
        const a = i * seg + k;
        const b = i * seg + (k + 1) % seg;
        idx.push(a, a + seg, b, b, a + seg, b + seg);
      }
    }
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }

  function jabotGeo() {
    const geo = new K.Geo();
    const rows = 18;
    const cols = 14;
    const pos = [];
    const idx = [];
    for (let r = 0; r <= rows; r++) {
      const t = r / rows;
      const y = 1.4 - t * 0.4;
      const half = 0.015 + Math.sin(t * Math.PI) * 0.042 + Math.sin(t * Math.PI * 7) * 0.007;
      for (let c = 0; c <= cols; c++) {
        const u = c / cols;
        const edge = Math.abs(u - 0.5) * 2;
        const x = (u - 0.5) * 2 * half;
        const fold = Math.sin((u - 0.5) * Math.PI * 5) * 0.006 * Math.sin(t * Math.PI);
        const z = 0.132 + fold + (1 - edge) * 0.012 - t * 0.02;
        pos.push(x, y, z);
      }
    }
    const stride = cols + 1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = r * stride + c;
        idx.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
      }
    }
    geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  function washington(parent, x, y, z, mats, opts) {
    const o = opts || {};
    const variant = Object.assign({ age: "older", hair: "white", coat: "navy" }, o.variant || {});
    const g = new K.Group();
    g.position.set(x, y, z);
    g.name = o.name || "mon-guide";
    g.scale.setScalar(o.scale || 1);
    g.userData.role = "george-washington";
    g.userData.variant = variant;
    parent.add(g);
    const skinMat = new K.Basic({ color: 0xf2c2aa });
    const sclera = new K.Basic({ color: 0xfbf8f2 });
    const iris = new K.Basic({ color: 0x5a3420 });
    const pupil = new K.Basic({ color: 0x120c0a });
    const catchMat = new K.Basic({ color: 0xffffff });
    const smileMat = new K.Basic({ color: 0x9a4540 });
    const hairMat = new K.Basic({ color: variant.hair === "white" ? 0xfaf9f5 : 0x6b4228 });
    const ribbon = new K.Basic({ color: 0x1c1a1b });
    const toLin = (u) => (u <= 0.04045 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4));
    const navyLin = variant.coat === "red"
      ? [toLin(0xa8 / 255), toLin(0x2b / 255), toLin(0x2a / 255)]
      : [toLin(0x1e / 255), toLin(0x2f / 255), toLin(0x48 / 255)];
    const buffLin = [toLin(0xd4 / 255), toLin(0xb0 / 255), toLin(0x7a / 255)];
    const bootLin = [toLin(0x33 / 255), toLin(0x26 / 255), toLin(0x1f / 255)];
    const skinLin = [toLin(0xf2 / 255), toLin(0xc2 / 255), toLin(0xaa / 255)];
    const roseLin = [toLin(0xea / 255), toLin(0xb5 / 255), toLin(0xa4 / 255)];
    if (humanBake) {
      const body = add(geoFromBake(humanBake), new K.Lambert({ vertexColors: true }), 0, 0, 0, g, "gw-body");
      body.userData.packKeep = 1;
      const pos = body.geometry.attributes.position.array;
      const col = body.geometry.attributes.color.array;
      for (let i = 0; i < pos.length; i += 3) {
        const r = col[i];
        const gch = col[i + 1];
        const b = col[i + 2];
        const x = pos[i];
        const y = pos[i + 1];
        const z = pos[i + 2];
        let dye = skinLin;
        if (b > r && b > 0.3) dye = navyLin;
        else if (r < 0.4 && gch < 0.3) dye = bootLin;
        else if (y < 0.96 && Math.abs(x) < 0.3 && b < 0.62 && r > 0.7) {
          dye = buffLin;
          const side = x < 0 ? -1 : 1;
          const cx = side * 0.1;
          const t = Math.max(0, Math.min(1, (y - 0.5) / 0.42));
          const want = 0.068 + t * 0.042;
          let dx = x - cx;
          let dz = z;
          const rad = Math.hypot(dx, dz) || 0.001;
          pos[i] = cx + (dx / rad) * want;
          pos[i + 2] = (dz / rad) * want;
        } else if (r > 0.75 && gch > 0.6 && y < 1.15) dye = buffLin;
        else if (y > 1.45) {
          const dx = Math.abs(x) - 0.055;
          const dy = y - 1.62;
          const w = Math.exp(-(dx * dx) / 0.0022 - (dy * dy) / 0.0014) * Math.max(0, Math.min(1, (z - 0.02) / 0.08)) * 0.32;
          dye = [skinLin[0] + (roseLin[0] - skinLin[0]) * w, skinLin[1] + (roseLin[1] - skinLin[1]) * w, skinLin[2] + (roseLin[2] - skinLin[2]) * w];
        }
        col[i] = dye[0];
        col[i + 1] = dye[1];
        col[i + 2] = dye[2];
      }
      body.geometry.attributes.color.needsUpdate = true;
      const hp = body.geometry.attributes.position;
      for (let v = 0; v < hp.count; v++) {
        const hy = hp.getY(v);
        const hx = hp.getX(v);
        const hz = hp.getZ(v);
        if (hy > 1.47 && hy < 1.72 && Math.abs(hx) < 0.16 && hz > 0.02) hp.setZ(v, 0.02);
      }
      hp.needsUpdate = true;
      smoothHead(body.geometry);
      body.geometry.computeVertexNormals();
    }
    const head = add(headGeo(), new K.Lambert({ vertexColors: true }), 0, 0, 0, g, "gw-head");
    head.frustumCulled = false;
    const smile = add(smileGeo(), smileMat, 0, 0, 0, g, "gw-smile");
    smile.frustumCulled = false;
    add(jabotGeo(), new K.Basic({ color: 0xf6f1e8, side: 2 }), 0, 0, 0, g, "gw-jabot");
    const faceBits = [];
    for (const s of [-1, 1]) {
      const ex = s * 0.038;
      const ey = gwY(1.654);
      const ez = onFace(ex, ey, -0.006)[2];
      const by = gwY(1.694);
      faceBits.push(
        { geo: ell(0.016, 0.034, 0.022, 8, 6), mat: skinMat, x: s * 0.114, y: gwY(1.63), z: gwZ(-0.006) },
        { geo: ell(0.034, 0.03, 0.016, 10, 8), mat: sclera, x: ex, y: ey, z: ez },
        { geo: ell(0.019, 0.02, 0.008, 8, 6), mat: iris, x: ex + s * 0.002, y: ey + 0.001, z: ez + 0.012 },
        { geo: ell(0.009, 0.01, 0.005, 6, 4), mat: pupil, x: ex + s * 0.002, y: ey + 0.001, z: ez + 0.017 },
        { geo: ell(0.006, 0.006, 0.0035, 6, 4), mat: catchMat, x: ex + s * 0.007, y: ey + 0.007, z: ez + 0.021 },
        { geo: new K.Cyl(0.0028, 0.0028, 0.024, 6), mat: skinMat, x: ex, y: ey - 0.016, z: ez + 0.01, rx: 0.18, rz: Math.PI / 2 + s * 0.12 },
        { geo: new K.Cyl(0.0042, 0.0042, 0.034, 6), mat: mats.brown, x: s * 0.05, y: by, z: onFace(s * 0.05, by, 0.002)[2], rx: 0.1, rz: Math.PI / 2 - s * 0.22 },
        { geo: new K.Cyl(0.024, 0.024, 0.04, 6), mat: hairMat, x: s * 0.102, y: gwY(1.672), z: gwZ(0.018), rx: 0.55, rz: s * 0.35 },
        { geo: new K.Cyl(0.022, 0.022, 0.04, 6), mat: hairMat, x: s * 0.1, y: gwY(1.65), z: gwZ(-0.05), rx: 0.2, rz: s * 0.12 },
        { geo: new K.Cyl(0.02, 0.02, 0.034, 6), mat: hairMat, x: s * 0.098, y: gwY(1.618), z: gwZ(-0.06), rx: 0.35, rz: s * 0.18 }
      );
    }
    bakeParts(g, [
      { geo: snugCrown(), mat: mats.shoe }
    ].concat(faceBits, [
      { geo: new K.Cyl(0.03, 0.026, 0.1, 8), mat: hairMat, x: 0, y: gwY(1.52), z: -0.2, rx: 0.35 },
      { geo: new K.Cyl(0.026, 0.02, 0.16, 8), mat: hairMat, x: 0, y: gwY(1.4), z: -0.23, rx: 0.2 },
      { geo: new K.Cyl(0.02, 0.014, 0.16, 7), mat: hairMat, x: 0.02, y: gwY(1.26), z: -0.25, rx: 0.12 },
      { geo: ell(0.018, 0.018, 0.018, 6, 4), mat: hairMat, x: 0.03, y: gwY(1.18), z: -0.26 },
      { geo: ell(0.026, 0.026, 0.022, 6, 5), mat: ribbon, y: gwY(1.5), z: -0.21 },
      { geo: new K.Box(0.11, 0.016, 0.02), mat: ribbon, y: gwY(1.5), z: -0.22 },
      { geo: new K.Box(0.02, 0.16, 0.01), mat: ribbon, x: -0.07, y: gwY(1.4), z: -0.23, rz: -0.35 },
      { geo: new K.Box(0.02, 0.16, 0.01), mat: ribbon, x: 0.07, y: gwY(1.4), z: -0.23, rz: 0.35 },
      { geo: ell(0.09, 0.28, 0.03, 8, 6), mat: mats.coat, x: -0.08, y: 0.72, z: -0.16 },
      { geo: ell(0.09, 0.28, 0.03, 8, 6), mat: mats.coat, x: 0.08, y: 0.72, z: -0.16 },
      { geo: ell(0.018, 0.018, 0.008, 8, 6), mat: mats.red, x: -0.14, y: 1.74, z: 0.1 },
      { geo: ell(0.007, 0.007, 0.004, 6, 4), mat: mats.gold, x: -0.14, y: 1.74, z: 0.108 }
    ].concat((() => {
      const parts = [];
      const corners = [[0, 0.26], [-0.24, 0.02], [0.24, 0.02]];
      for (let s = 0; s < 3; s++) {
        const a = corners[s];
        const b = corners[(s + 1) % 3];
        parts.push({ geo: brimPanel(a, b), mat: mats.shoe });
        parts.push({ geo: brimTrim(a, b), mat: mats.gold });
      }
      for (let i = 0; i < 5; i++) {
        parts.push({ geo: ell(0.012, 0.012, 0.008, 6, 4), mat: mats.gold, x: -0.035, y: 1.28 - i * 0.07, z: 0.16 });
        parts.push({ geo: ell(0.012, 0.012, 0.008, 6, 4), mat: mats.gold, x: 0.035, y: 1.28 - i * 0.07, z: 0.16 });
      }
      return parts;
    })())), "gw-dress");
    const shade = add(new K.Circle(0.58, 16), new K.Basic({ color: 0x1a120c, transparent: true, opacity: 0.22, depthWrite: false }), 0, 0.015, 0.04, g, "gw-shadow");
    shade.rotation.x = -Math.PI / 2;
    shade.userData.occlude = "skip";
    return g;
  }


  /* Chunky 45-degree chamfered/beveled geometry helpers (Slice 1 — WebGL2 only). */
  function chamferBoxGeo(w, h, d, bevel) {
    const T = window.THREE;
    const b = Math.max(0.004, Math.min(bevel || 0.03, w * 0.24, h * 0.24, d * 0.24));
    if (T && T.Shape && T.ExtrudeGeometry) {
      const hw = w * 0.5 - b;
      const hh = h * 0.5 - b;
      const s = new T.Shape();
      s.moveTo(-hw, -hh);
      s.lineTo(hw, -hh);
      s.lineTo(hw, hh);
      s.lineTo(-hw, hh);
      s.closePath();
      const geo = new T.ExtrudeGeometry(s, {
        depth: Math.max(0.004, d - b * 2),
        bevelEnabled: true,
        bevelSegments: 1,
        steps: 1,
        bevelSize: b,
        bevelThickness: b
      });
      geo.translate(0, 0, -(d * 0.5 - b));
      geo.computeVertexNormals();
      return geo;
    }
    return new K.Box(w, h, d);
  }

  function chamferFrameGeo(outerW, outerH, depth, border, bevel) {
    const T = window.THREE;
    const b = Math.max(0.003, Math.min(bevel || 0.018, border * 0.3, depth * 0.3));
    if (T && T.Shape && T.Path && T.ExtrudeGeometry) {
      const hw = outerW * 0.5 - b;
      const hh = outerH * 0.5 - b;
      const iw = Math.max(0.05, outerW * 0.5 - border + b);
      const ih = Math.max(0.05, outerH * 0.5 - border + b);
      const s = new T.Shape();
      s.moveTo(-hw, -hh);
      s.lineTo(hw, -hh);
      s.lineTo(hw, hh);
      s.lineTo(-hw, hh);
      s.closePath();
      const hole = new T.Path();
      hole.moveTo(-iw, -ih);
      hole.lineTo(-iw, ih);
      hole.lineTo(iw, ih);
      hole.lineTo(iw, -ih);
      hole.closePath();
      s.holes.push(hole);
      const geo = new T.ExtrudeGeometry(s, {
        depth: Math.max(0.004, depth - b * 2),
        bevelEnabled: true,
        bevelSegments: 1,
        steps: 1,
        bevelSize: b,
        bevelThickness: b
      });
      geo.translate(0, 0, -(depth * 0.5 - b));
      geo.computeVertexNormals();
      return geo;
    }
    return new K.Box(outerW, outerH, depth);
  }

  function archBackGeo(radius, legH, depth) {
    const T = window.THREE;
    if (T && T.Shape && T.ExtrudeGeometry) {
      const s = new T.Shape();
      s.moveTo(-radius, 0);
      s.lineTo(radius, 0);
      s.lineTo(radius, legH);
      s.absarc(0, legH, radius, 0, Math.PI, false);
      s.closePath();
      const geo = new T.ExtrudeGeometry(s, { depth: depth, bevelEnabled: false, steps: 1, curveSegments: 10 });
      geo.translate(0, 0, -depth * 0.5);
      geo.computeVertexNormals();
      return geo;
    }
    return new K.Box(radius * 2, legH + radius, depth);
  }

  function semiArchGeo(outerR, innerR, depth) {
    const T = window.THREE;
    if (T && T.Shape && T.ExtrudeGeometry) {
      const s = new T.Shape();
      s.absarc(0, 0, outerR, 0, Math.PI, false);
      s.lineTo(-innerR, 0);
      s.absarc(0, 0, innerR, Math.PI, 0, true);
      s.closePath();
      const geo = new T.ExtrudeGeometry(s, { depth: depth, bevelEnabled: false, steps: 1, curveSegments: 10 });
      geo.translate(0, 0, -depth * 0.5);
      geo.computeVertexNormals();
      return geo;
    }
    return new K.Box(outerR * 2, outerR, depth);
  }

  function pushMergedPart(bucket, geo, x, y, z, rx, ry, rz, sx, sy, sz) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const pa = g.attributes.position;
    if (!g.attributes.normal) g.computeVertexNormals();
    const nAttr = g.attributes.normal;
    const uva = g.attributes.uv;
    if (!bucket.uv) bucket.uv = [];
    const uvScale = bucket.uvScale || 0.42;
    const cx = Math.cos(rx || 0), sxi = Math.sin(rx || 0);
    const cy = Math.cos(ry || 0), syi = Math.sin(ry || 0);
    const cz = Math.cos(rz || 0), szi = Math.sin(rz || 0);
    const scx = sx == null ? 1 : sx;
    const scy = sy == null ? 1 : sy;
    const scz = sz == null ? 1 : sz;
    for (let i = 0; i < pa.count; i++) {
      let px = pa.getX(i) * scx, py = pa.getY(i) * scy, pz = pa.getZ(i) * scz;
      let nx = nAttr.getX(i), ny = nAttr.getY(i), nz = nAttr.getZ(i);
      if (rz) {
        const tx = px * cz - py * szi, ty = px * szi + py * cz; px = tx; py = ty;
        const tnx = nx * cz - ny * szi, tny = nx * szi + ny * cz; nx = tnx; ny = tny;
      }
      if (rx) {
        const ty = py * cx - pz * sxi, tz = py * sxi + pz * cx; py = ty; pz = tz;
        const tny = ny * cx - nz * sxi, tnz = ny * sxi + nz * cx; ny = tny; nz = tnz;
      }
      if (ry) {
        const tx = px * cy + pz * syi, tz = -px * syi + pz * cy; px = tx; pz = tz;
        const tnx = nx * cy + nz * syi, tnz = -nx * syi + nz * cy; nx = tnx; nz = tnz;
      }
      const wx = px + (x || 0), wy = py + (y || 0), wz = pz + (z || 0);
      bucket.pos.push(wx, wy, wz);
      const nl = Math.hypot(nx, ny, nz) || 1;
      const nnx = nx / nl, nny = ny / nl, nnz = nz / nl;
      bucket.norm.push(nnx, nny, nnz);
      if (bucket.boxUv || !uva) {
        const anx = Math.abs(nnx), any = Math.abs(nny), anz = Math.abs(nnz);
        if (any >= anx && any >= anz) bucket.uv.push(wx * uvScale, wz * uvScale);
        else if (anx >= anz) bucket.uv.push(wz * uvScale, wy * uvScale);
        else bucket.uv.push(wx * uvScale, wy * uvScale);
      } else {
        bucket.uv.push(uva.getX(i), uva.getY(i));
      }
    }
    if (g !== geo && g.dispose) g.dispose();
    if (geo && geo.dispose) geo.dispose();
  }

  function finishMergedBucket(bucket, mat, parent, name) {
    if (!bucket.pos.length) return null;
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(bucket.pos), 3));
    geo.setAttribute("normal", new K.Attr(new Float32Array(bucket.norm), 3));
    geo.setAttribute("uv", new K.Attr(new Float32Array(bucket.uv || new Array((bucket.pos.length / 3) * 2).fill(0)), 2));
    geo.computeBoundingSphere();
    return add(geo, mat, 0, 0, 0, parent, name);
  }

  function buildInterior(mats) {
    interior = new K.Group();
    interior.name = "mon-interior";
    interior.position.set(IX, 0, IZ);
    interior.visible = false;
    interior.userData.packKeep = 1;
    CA.scene.add(interior);

    const stoneMap = bakeStone(mats.plaster);
    const marble = std({
      map: stoneMap,
      roughness: 0.42,
      metalness: 0.08,
      color: 0xfff7ee
    });
    const marbleDark = std({
      map: stoneMap,
      roughness: 0.5,
      metalness: 0.06,
      color: 0xe7dccb
    });
    const floorMat = std({
      map: paintChecks(),
      roughness: 0.16,
      metalness: 0.52,
      color: 0xffffff
    });
    const wood = std({
      map: mats.wood,
      roughnessMap: mats.woodRough,
      roughness: 0.42,
      metalness: 0.04,
      color: 0xffe7c4
    });
    const mahogany = std({
      map: mats.wood,
      roughnessMap: mats.woodRough,
      roughness: 0.40,
      metalness: 0.04,
      color: 0x9b5a3c
    });
    const brass = std({
      color: 0xe8b84a,
      roughness: 0.28,
      metalness: 0.72,
      emissive: 0x8a5a10,
      emissiveIntensity: 0.22
    });
    const bronze = std({
      color: 0x6e4a2e,
      roughness: 0.42,
      metalness: 0.7,
      emissive: 0x1a0c06,
      emissiveIntensity: 0.06
    });
    const cloth = {
      coat: std({ color: 0x16357a, roughness: 0.58, metalness: 0.04 }),
      buff: std({ color: 0xe2c27a, roughness: 0.55, metalness: 0.04 }),
      skin: std({ color: 0xf0c9a0, roughness: 0.58, metalness: 0 }),
      wig: std({ color: 0xf7f4ee, roughness: 0.5, metalness: 0 }),
      shoe: std({ color: 0x1c1612, roughness: 0.55, metalness: 0.05 }),
      stocking: std({ color: 0xfffaf4, roughness: 0.5, metalness: 0 }),
      eye: std({ color: 0x2b2118, roughness: 0.4, metalness: 0 }),
      marble: marble
    };
    const bookColors = [0x8d3b3b, 0x2f5d34, 0x1e3a6e];
    const bookMats = bookColors.map((c) => std({ color: c, roughness: 0.68, metalness: 0.04 }));
    const glass = new K.Standard({
      color: 0xd9ecff, transparent: true, opacity: 0.22,
      roughness: 0.05, metalness: 0.02, depthWrite: false
    });
    const shaftMat = new K.Basic({
      color: 0xffc56a, transparent: true, opacity: 0.2, depthWrite: false, side: 2
    });
    const recessDark = std({
      color: 0x2c2219,
      roughness: 0.94,
      metalness: 0.02
    });
    const archPassage = std({
      color: 0xd9c9ad,
      roughness: 0.72,
      metalness: 0.02,
      emissive: 0x9a7f56,
      emissiveIntensity: 0.24
    });
    const chamferBuckets = {
      wood: { pos: [], norm: [], uv: [], boxUv: true, uvScale: 0.45 },
      mahogany: { pos: [], norm: [], uv: [], boxUv: true, uvScale: 0.45 },
      marble: { pos: [], norm: [], uv: [], boxUv: true, uvScale: 0.30 },
      marbleDark: { pos: [], norm: [], uv: [], boxUv: true, uvScale: 0.32 },
      brass: { pos: [], norm: [], uv: [], boxUv: true, uvScale: 0.5 },
      recess: { pos: [], norm: [], uv: [], boxUv: true, uvScale: 0.5 },
      archPassage: { pos: [], norm: [], uv: [], boxUv: true, uvScale: 0.32 }
    };
    const propColliders = [];
    function regCollider(id, cx, cy, cz, w, h, d) {
      propColliders.push({
        id: id,
        min: [+(cx - w * 0.5).toFixed(4), +(cy - h * 0.5).toFixed(4), +(cz - d * 0.5).toFixed(4)],
        max: [+(cx + w * 0.5).toFixed(4), +(cy + h * 0.5).toFixed(4), +(cz + d * 0.5).toFixed(4)]
      });
    }

    const solids = [];
    function solid(mat, w, h, d, x, y, z) {
      solids.push({ mat: mat, w: w, h: h, d: d, x: x, y: y, z: z });
    }
    function flushSolids() {
      const groups = new Map();
      solids.forEach((s) => {
        const list = groups.get(s.mat) || [];
        list.push(s);
        groups.set(s.mat, list);
      });
      groups.forEach((list, mat) => {
        const mesh = instances(new K.Box(1, 1, 1), mat, list.length, interior, "mon-solid");
        list.forEach((s, i) => placeInstance(mesh, i, s.x, s.y, s.z, s.w, s.h, s.d));
        mesh.instanceMatrix.needsUpdate = true;
      });
    }

    const HW = 16;
    const FAR = -26;
    const NEAR = 28;
    const CEIL = 16;

    solid(floorMat, HW * 2, 0.28, NEAR - FAR, 0, 0.1, (NEAR + FAR) / 2);
    solid(marble, HW * 2, 0.32, NEAR - FAR, 0, CEIL, (NEAR + FAR) / 2);
    solid(marble, HW * 2, CEIL, 0.45, 0, CEIL / 2, FAR);
    solid(marble, HW * 2, CEIL, 0.45, 0, CEIL / 2, NEAR);
    solid(marble, 0.45, CEIL, NEAR - FAR, -HW, CEIL / 2, (NEAR + FAR) / 2);
    solid(marble, 0.45, 10.8, NEAR - FAR, HW, 5.4, (NEAR + FAR) / 2);
    solid(marble, HW * 2, 0.45, NEAR - FAR, 0, 10.85, (NEAR + FAR) / 2);

    solid(marbleDark, HW * 2, 0.38, 0.55, 0, CEIL - 0.35, FAR + 0.4);
    solid(marbleDark, HW * 2, 0.38, 0.55, 0, CEIL - 0.35, NEAR - 0.4);
    solid(marbleDark, 1, 0.38, NEAR - FAR, -HW + 0.4, CEIL - 0.35, (NEAR + FAR) / 2);
    solid(marbleDark, 1, 0.38, NEAR - FAR, HW - 0.4, CEIL - 0.35, (NEAR + FAR) / 2);
    for (let z = 0; z <= 8; z += 2.6) {
      solid(marble, 20, 0.12, 0.18, 0, 6.15, z);
      solid(brass, 20.2, 0.04, 0.06, 0, 6.02, z);
    }
    for (let x = -8; x <= 8; x += 4) {
      solid(marble, 0.16, 0.12, 10, x, 6.15, 4);
      solid(brass, 0.05, 0.04, 10.2, x, 6.02, 4);
    }
    for (let z = 1; z <= 7; z += 2.6) {
      for (let x = -6; x <= 6; x += 4) solid(marbleDark, 3.2, 0.06, 2, x, 5.95, z);
    }

    const columns = instances(new K.Cyl(1, 1, 1, 16), marble, 24, interior, "mon-columns");
    const caps = instances(new K.Torus(0.62, 0.12, 8, 16), marbleDark, 12, interior, "mon-caps");
    const colSpot = [[-13, -18], [13, -18], [-13, -6], [13, -6], [-6.2, 2], [6.2, 2], [-6.2, -8], [6.2, -8], [-13, 8], [13, 8]];
    let coli = 0;
    colSpot.forEach((p) => {
      placeInstance(columns, coli, p[0], 5.3, p[1], 0.4, 10.2, 0.4);
      placeInstance(caps, coli, p[0], 10.35, p[1], 1, 0.55, 1, Math.PI / 2);
      placeInstance(columns, coli + 10, p[0], 0.28, p[1], 0.58, 0.22, 0.58);
      coli++;
    });
    columns.count = coli + 10;
    caps.count = coli;
    columns.instanceMatrix.needsUpdate = true;
    caps.instanceMatrix.needsUpdate = true;

    function archAt(cx, cy, cz, radius, along) {
      for (let s = 0; s <= 8; s++) {
        const ang = Math.PI * (s / 8);
        const u = Math.cos(ang) * radius;
        const v = Math.sin(ang) * radius;
        if (along === "z") solid(marble, 0.38, 0.38, 0.55, cx, cy + v, cz + u);
        else solid(marble, 0.55, 0.38, 0.38, cx + u, cy + v, cz);
      }
    }
    archAt(0, 4.15, FAR + 0.7, 2.2, "x");
    pushMergedPart(chamferBuckets.archPassage, archBackGeo(2.02, 4.15, 0.14), 0, 0, FAR + 0.34);
    pushMergedPart(chamferBuckets.marble, chamferBoxGeo(3.60, 0.08, 0.48, 0.018), 0, 0.22, FAR + 0.74);
    pushMergedPart(chamferBuckets.marbleDark, chamferBoxGeo(0.14, 4.10, 0.12, 0.018), -1.36, 2.05, FAR + 0.44);
    pushMergedPart(chamferBuckets.marbleDark, chamferBoxGeo(0.14, 4.10, 0.12, 0.018), 1.36, 2.05, FAR + 0.44);
    pushMergedPart(chamferBuckets.brass, chamferBoxGeo(0.06, 4.08, 0.04, 0.008), -1.26, 2.04, FAR + 0.49);
    pushMergedPart(chamferBuckets.brass, chamferBoxGeo(0.06, 4.08, 0.04, 0.008), 1.26, 2.04, FAR + 0.49);
    pushMergedPart(chamferBuckets.marbleDark, chamferBoxGeo(4.56, 0.18, 0.62, 0.025), 0, 0.09, FAR + 0.66);
    pushMergedPart(chamferBuckets.marbleDark, chamferBoxGeo(0.56, 0.62, 0.64, 0.045), 0, 6.38, FAR + 0.72);
    pushMergedPart(chamferBuckets.marbleDark, chamferBoxGeo(0.68, 0.24, 0.62, 0.03), -2.2, 4.15, FAR + 0.72);
    pushMergedPart(chamferBuckets.marbleDark, chamferBoxGeo(0.68, 0.24, 0.62, 0.03), 2.2, 4.15, FAR + 0.72);

    const shafts = instances(new K.Cone(0.55, 6.5, 8, 1, true), shaftMat, 2, interior, "mon-shaft");
    shafts.rotation.z = 2.2;
    placeInstance(shafts, 0, 7.2, 3.6, 4.4, 1, 1, 1);
    placeInstance(shafts, 1, 7.2, 3.6, 1.2, 1, 1, 1);
    shafts.instanceMatrix.needsUpdate = true;
    const glow = instances(new K.Plane(3.6, 2.8), new K.Basic({ color: 0xfff1c4 }), 2, interior, "mon-window");
    glow.rotation.y = -Math.PI / 2;
    placeInstance(glow, 0, HW - 0.5, 3.5, 6, 1, 1, 1);
    placeInstance(glow, 1, HW - 0.5, 3.5, -8, 1, 1, 1);
    glow.instanceMatrix.needsUpdate = true;

    const books = bookMats.map((mat) => instances(new K.Box(0.16, 0.7, 0.36), mat, 320, interior, "mon-books"));
    const bn = [0, 0, 0];
    function bookRow(x, z, y, face) {
      for (let n = 0; n < 8; n++) {
        const which = (n + Math.floor(y)) % books.length;
        if (bn[which] >= 320) return;
        const along = (n - 3.5) * 0.38;
        const tall = 0.75 + (n % 3) * 0.12;
        if (face === "x") placeInstance(books[which], bn[which]++, x, y + tall * 0.15, z + along, 1, tall, 1);
        else placeInstance(books[which], bn[which]++, x + along, y + tall * 0.15, z, 1, tall, 1);
      }
    }
    for (let z = -18; z <= 8; z += 3.4) {
      for (let level = 0; level < 2; level++) {
        const base = level === 0 ? 1.05 : 3.35;
        for (let shelf = 0; shelf < 2; shelf++) {
          const y = base + shelf * 0.85;
          solid(wood, 0.7, 0.08, 3.2, -15.3, y - 0.4, z);
          bookRow(-15.15, z, y, "x");
        }
      }
    }
    solid(wood, 0.2, 0.08, 28, -12.2, 2.95, -4);
    for (let z = -16; z <= 8; z += 1.6) solid(marbleDark, 0.08, 0.7, 0.08, -12.2, 2.6, z);
    for (let x = -10; x <= 10; x += 3.4) {
      if (Math.abs(x) < 2.2) continue;
      for (let level = 0; level < 2; level++) {
        const base = level === 0 ? 1.05 : 3.35;
        for (let shelf = 0; shelf < 2; shelf++) {
          const y = base + shelf * 0.85;
          solid(wood, 3.2, 0.08, 0.7, x, y - 0.4, FAR + 0.7);
          bookRow(x, FAR + 0.85, y, "z");
        }
      }
    }
    books.forEach((mesh, i) => {
      mesh.count = Math.max(1, bn[i]);
      mesh.instanceMatrix.needsUpdate = true;
    });

    const candles = instances(new K.Sphere(0.08, 8, 6), new K.Basic({ color: 0xfff6d8 }), 8, interior, "mon-candles");
    [[-6.4, 3.5, 1.6], [6.4, 3.5, 1.6], [-6.4, 3.5, 6.4], [6.4, 3.5, 6.4]].forEach((p, i) => {
      placeInstance(candles, i, p[0], p[1], p[2], 0.7, 0.9, 0.7);
    });
    candles.count = 4;
    candles.instanceMatrix.needsUpdate = true;
    const chandelier = add(geoFromBake(propBakes.chandelier), new K.Lambert({ vertexColors: true }), 0.2, 5.45, 3.2, interior, "mon-chandelier");
    chandelier.scale.setScalar(1.25);

    function paintFlag(stripes) {
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 160;
      const g = c.getContext("2d");
      if (stripes) {
        for (let i = 0; i < 13; i++) {
          g.fillStyle = i % 2 ? "#f7f4ee" : "#b71c1c";
          g.fillRect(0, i * (160 / 13), 256, 160 / 13 + 1);
        }
        g.fillStyle = "#1a3a7a";
        g.fillRect(0, 0, 110, 86);
      } else {
        g.fillStyle = "#1a3a7a";
        g.fillRect(0, 0, 256, 160);
        g.strokeStyle = "#e7d3a4";
        g.lineWidth = 8;
        g.strokeRect(16, 16, 224, 128);
        g.fillStyle = "#e7d3a4";
        g.font = "bold 42px Georgia, serif";
        g.textAlign = "center";
        g.fillText("1776", 128, 96);
      }
      const tex = new K.CanvasTex(c);
      tex.colorSpace = "srgb";
      tex.needsUpdate = true;
      return tex;
    }
    function paintTapestry() {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 768;
      const g = c.getContext("2d");
      g.fillStyle = "#1a3a7a";
      g.fillRect(0, 0, 512, 768);
      g.fillStyle = "#f4efe4";
      g.fillRect(28, 28, 456, 712);
      g.fillStyle = "#8d1c1c";
      g.fillRect(48, 48, 416, 88);
      g.fillStyle = "#f7f4ee";
      g.font = "bold 40px Georgia, serif";
      g.textAlign = "center";
      g.fillText("1776", 256, 106);
      g.fillStyle = "#1e2f48";
      g.fillRect(120, 470, 272, 230);
      g.fillStyle = "#d4b07a";
      g.fillRect(210, 470, 92, 210);
      g.fillStyle = "#f0c2a4";
      g.beginPath();
      g.ellipse(256, 400, 78, 96, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.ellipse(256, 300, 130, 90, 0, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.ellipse(150, 380, 36, 64, 0.5, 0, Math.PI * 2);
      g.ellipse(362, 380, 36, 64, -0.5, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.ellipse(214, 392, 26, 18, 0, 0, Math.PI * 2);
      g.ellipse(298, 392, 26, 18, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#5a3420";
      g.beginPath();
      g.ellipse(214, 394, 12, 14, 0, 0, Math.PI * 2);
      g.ellipse(298, 394, 12, 14, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#c48178";
      g.lineWidth = 10;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(210, 448);
      g.quadraticCurveTo(256, 486, 302, 448);
      g.stroke();
      g.strokeStyle = "#c4a15a";
      g.lineWidth = 10;
      g.strokeRect(64, 200, 384, 480);
      const tex = new K.CanvasTex(c);
      tex.colorSpace = "srgb";
      tex.needsUpdate = true;
      return tex;
    }
    const flagA = add(new K.Plane(1.6, 1.05), new K.Lambert({ map: paintFlag(true), side: 2 }), -7.4, 2.7, 7.6, interior, "mon-flag");
    const flagB = add(new K.Plane(2.2, 3.0), new K.Lambert({ map: paintTapestry(), side: 2 }), 7.2, 2.55, 7.4, interior, "mon-flag");
    flagA.userData.packKeep = 1;
    flagB.userData.packKeep = 1;

    function paintFaces() {
      const c = document.createElement("canvas");
      c.width = 768;
      c.height = 320;
      const g = c.getContext("2d");
      g.fillStyle = "#6d543c";
      g.fillRect(0, 0, 768, 320);
      g.fillStyle = "#c4a574";
      g.fillRect(18, 18, 732, 284);
      const heads = [[128, 170, "#f0c9a0", "#f7f4ee"], [384, 170, "#e7b892", "#3a2a22"], [640, 170, "#f0c9a0", "#efe6c8"]];
      heads.forEach((h) => {
        g.fillStyle = "#5c4030";
        g.fillRect(h[0] - 78, h[1] - 110, 156, 210);
        g.fillStyle = h[3];
        g.beginPath();
        g.ellipse(h[0], h[1] - 20, 58, 68, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = h[2];
        g.beginPath();
        g.ellipse(h[0], h[1] + 8, 40, 48, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#2b2118";
        g.beginPath();
        g.arc(h[0] - 14, h[1], 4, 0, Math.PI * 2);
        g.arc(h[0] + 14, h[1], 4, 0, Math.PI * 2);
        g.fill();
      });
      const tex = new K.CanvasTex(c);
      tex.colorSpace = "srgb";
      tex.needsUpdate = true;
      return tex;
    }
    pushMergedPart(chamferBuckets.brass, chamferFrameGeo(2.50, 3.30, 0.12, 0.15, 0.022), 7.2, 2.55, 7.40);
    pushMergedPart(chamferBuckets.recess, new K.Box(2.22, 3.02, 0.04), 7.2, 2.55, 7.35);
    function paintPortrait() {
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 320;
      const g = c.getContext("2d");
      g.fillStyle = "#1a3a7a";
      g.fillRect(0, 0, 256, 320);
      g.fillStyle = "#f4efe4";
      g.fillRect(18, 18, 220, 284);
      g.fillStyle = "#1c1614";
      g.beginPath();
      g.ellipse(128, 108, 78, 28, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#c4342c";
      g.beginPath();
      g.arc(168, 100, 8, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#f7f4ee";
      g.beginPath();
      g.ellipse(128, 132, 62, 36, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#f0c09a";
      g.beginPath();
      g.ellipse(128, 176, 46, 52, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#c46a58";
      g.beginPath();
      g.ellipse(128, 196, 16, 5, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#1a3f86";
      g.fillRect(70, 220, 116, 70);
      g.fillStyle = "#e6d2a8";
      g.fillRect(108, 220, 40, 64);
      const tex = new K.CanvasTex(c);
      tex.colorSpace = "srgb";
      tex.needsUpdate = true;
      return tex;
    }
    const portraits = instances(new K.Plane(1.15, 1.45), new K.Lambert({ map: paintPortrait() }), 2, interior, "mon-portrait");
    placeInstance(portraits, 0, -5.4, 2.35, 8.6, 1, 1, 1);
    placeInstance(portraits, 1, 5.2, 2.35, 2.2, 1, 1, 1);
    portraits.instanceMatrix.needsUpdate = true;
    pushMergedPart(chamferBuckets.brass, chamferFrameGeo(1.42, 1.72, 0.10, 0.135, 0.018), -5.4, 2.35, 8.60);
    pushMergedPart(chamferBuckets.recess, new K.Box(1.18, 1.48, 0.04), -5.4, 2.35, 8.55);
    pushMergedPart(chamferBuckets.brass, chamferFrameGeo(1.42, 1.72, 0.10, 0.135, 0.018), 5.2, 2.35, 2.20);
    pushMergedPart(chamferBuckets.recess, new K.Box(1.18, 1.48, 0.04), 5.2, 2.35, 2.15);

    const cases = instances(new K.Box(1.35, 0.55, 0.7), glass, 3, interior, "mon-cases");
    [[-3.7, 5.4], [3.8, 5.5], [0.2, 6.3]].forEach((p, i) => placeInstance(cases, i, p[0], 0.85, p[1], 1, 1, 1));
    cases.instanceMatrix.needsUpdate = true;
    const parchmentMat = std({ color: 0xf3e2c0, roughness: 0.78, metalness: 0.0, emissive: 0x6a5838, emissiveIntensity: 0.12 });
    const waxMat = std({ color: 0x9e2420, roughness: 0.45, metalness: 0.05 });
    // Case 0 (-3.7, 5.4): folded colonial document with crimson wax seal
    const relicDoc = add(chamferBoxGeo(0.62, 0.045, 0.40, 0.008), parchmentMat, -3.7, 0.628, 5.4, interior, "mon-relic-doc");
    relicDoc.rotation.y = 0.16;
    const relicSeal = add(new K.Cyl(0.055, 0.06, 0.022, 8), waxMat, -3.56, 0.660, 5.48, interior, "mon-relic-seal");
    relicSeal.rotation.y = 0.16;
    // Case 1 (3.8, 5.5): brass spyglass / telescope on riser
    const relicGlass = add(new K.Cyl(0.042, 0.068, 0.62, 8), brass, 3.8, 0.72, 5.5, interior, "mon-relic-spyglass");
    relicGlass.rotation.z = Math.PI / 2 - 0.14;
    relicGlass.rotation.y = -0.22;
    const relicCollar = add(new K.Cyl(0.072, 0.072, 0.09, 8), bronze, 3.58, 0.69, 5.45, interior, "mon-relic-collar");
    relicCollar.rotation.z = Math.PI / 2 - 0.14;
    relicCollar.rotation.y = -0.22;
    // Case 2 (0.2, 6.3): ivory quill pen & brass inkwell
    const relicInkwell = add(new K.Cyl(0.058, 0.072, 0.11, 8), bronze, 0.05, 0.675, 6.3, interior, "mon-relic-inkwell");
    const relicQuill = add(new K.Cone(0.032, 0.56, 7), cloth.wig, 0.28, 0.80, 6.26, interior, "mon-relic-quill");
    relicQuill.rotation.z = -0.82;
    relicQuill.rotation.y = 0.24;
    pushMergedPart(chamferBuckets.brass, chamferBoxGeo(0.20, 0.025, 0.20, 0.008), 0.05, 0.618, 6.3);
    [[-3.7, 5.4], [3.8, 5.5], [0.2, 6.3]].forEach((p, idx) => {
      pushMergedPart(chamferBuckets.wood, chamferBoxGeo(1.46, 0.56, 0.80, 0.032), p[0], 0.28, p[1]);
      pushMergedPart(chamferBuckets.brass, chamferBoxGeo(1.48, 0.05, 0.82, 0.014), p[0], 0.57, p[1]);
      pushMergedPart(chamferBuckets.recess, new K.Box(1.30, 0.03, 0.65), p[0], 0.59, p[1]);
      [[-0.68, -0.35], [0.68, -0.35], [-0.68, 0.35], [0.68, 0.35]].forEach((c) => {
        pushMergedPart(chamferBuckets.brass, chamferBoxGeo(0.08, 0.06, 0.08, 0.012), p[0] + c[0], 0.615, p[1] + c[1]);
      });
      regCollider("case-" + idx, p[0], 0.565, p[1], 1.48, 1.13, 0.82);
    });
    solid(wood, 0.55, 0.02, 0.4, -3.7, 0.72, 5.4);

    const plants = instances(geoFromBake(propBakes.plant), new K.Lambert({ vertexColors: true }), 4, interior, "mon-plant");
    [[-5.2, 1.2], [5.4, 1.4], [-5.1, 7.2], [5.3, 7.4]].forEach((p, i) => {
      placeInstance(plants, i, p[0], 0, p[1], 3.4, 3.4, 3.4);
    });
    plants.instanceMatrix.needsUpdate = true;

    const posts = instances(new K.Cyl(0.06, 0.08, 1.05, 8), brass, 8, interior, "mon-stanchion");
    const ropes = instances(new K.Cyl(0.038, 0.038, 4.0, 6), std({ color: 0x8d1c1c, roughness: 0.58, metalness: 0 }), 6, interior, "mon-rope");
    [-5.2, 5.2].forEach((x, i) => {
      [-14, -10].forEach((z, k) => {
        placeInstance(posts, i * 2 + k, x, 0.7, z, 1, 1, 1);
        pushMergedPart(chamferBuckets.brass, chamferBoxGeo(0.22, 0.08, 0.22, 0.02), x, 0.04, z);
      });
      placeInstance(ropes, i, x, 1.05, -12, 1, 1, 1, Math.PI / 2);
    });
    posts.count = 4;
    ropes.count = 2;
    posts.instanceMatrix.needsUpdate = true;
    ropes.instanceMatrix.needsUpdate = true;

    const gwMats = {
      coat: new K.Lambert({ color: 0x0c163e, emissive: 0x0c163e, emissiveIntensity: 0.22 }),
      buff: new K.Lambert({ color: 0xc8a878, emissive: 0x8a6840, emissiveIntensity: 0.16 }),
      skin: new K.Lambert({ color: 0xc47a48, emissive: 0x8a4e30, emissiveIntensity: 0.16 }),
      wig: new K.Lambert({ color: 0xf4f1ea, emissive: 0xb8b4ac, emissiveIntensity: 0.22 }),
      shoe: new K.Lambert({ color: 0x1a1614, emissive: 0x0a0908, emissiveIntensity: 0.2 }),
      brown: new K.Lambert({ color: 0x6b4228, emissive: 0x3a2414, emissiveIntensity: 0.18 }),
      gold: new K.Lambert({ color: 0xe2b34a, emissive: 0x8a6818, emissiveIntensity: 0.4 }),
      red: new K.Lambert({ color: 0xc4342c, emissive: 0x6a1a16, emissiveIntensity: 0.3 }),
      white: new K.Lambert({ color: 0xf7f4ee, emissive: 0xc8c4bc, emissiveIntensity: 0.22 }),
      eye: new K.Lambert({ color: 0xf7f4ee }),
      pupil: new K.Lambert({ color: 0x5a3a1c }),
      smile: new K.Lambert({ color: 0xc48b78, emissive: 0x8a5a48, emissiveIntensity: 0.16 })
    };
    washingtonGuide = washington(interior, -3.1, 0, 4.6, gwMats, { scale: 1.05 });
    guideBake = null;
    guideMesh = null;
    guideHat = null;

    const rug = add(new K.Plane(6.4, 4.6), new K.Lambert({ map: paintRug() }), 0.2, 0.27, 4.1, interior, "mon-rug");
    rug.rotation.x = -Math.PI / 2;
    solid(wood, 1.5, 0.42, 0.42, -3.3, 0.4, 5.8);
    solid(wood, 1.5, 0.42, 0.42, 3.5, 0.4, 6.1);

    const tableY = 0.78;
    pushMergedPart(chamferBuckets.mahogany, chamferBoxGeo(5.2, 0.11, 1.45, 0.032), 0.1, tableY, 3.55);
    pushMergedPart(chamferBuckets.mahogany, chamferBoxGeo(4.78, 0.12, 1.12, 0.022), 0.1, tableY - 0.11, 3.55);
    pushMergedPart(chamferBuckets.brass, chamferBoxGeo(4.84, 0.025, 1.24, 0.008), 0.1, tableY + 0.052, 3.55);
    pushMergedPart(chamferBuckets.brass, chamferBoxGeo(0.92, 0.08, 0.03, 0.008), 0.1, tableY - 0.11, 4.125);
    [[-2.35, 2.95], [2.55, 2.95], [-2.35, 4.15], [2.55, 4.15]].forEach((p) => {
      pushMergedPart(chamferBuckets.mahogany, chamferBoxGeo(0.14, 0.64, 0.14, 0.026), p[0], 0.40, p[1]);
      pushMergedPart(chamferBuckets.brass, chamferBoxGeo(0.15, 0.08, 0.15, 0.016), p[0], 0.04, p[1]);
    });
    regCollider("signing-table", 0.1, 0.4175, 3.55, 5.2, 0.835, 1.45);
    const baize = add(new K.Plane(4.7, 1.15), new K.Lambert({ color: 0x1e6b45 }), 0.1, tableY + 0.07, 3.55, interior, "mon-baize");
    baize.rotation.x = -Math.PI / 2;
    function paintDoc() {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 340;
      const g = c.getContext("2d");
      g.fillStyle = "#f3e2c0";
      g.fillRect(0, 0, 512, 340);
      g.strokeStyle = "#8d6e63";
      g.lineWidth = 8;
      g.strokeRect(12, 12, 488, 316);
      g.fillStyle = "#3e2723";
      g.textAlign = "center";
      g.font = "bold 36px Georgia, serif";
      g.fillText("In Congress, July 4, 1776", 256, 70);
      g.font = "italic 28px Georgia, serif";
      g.fillText("The unanimous Declaration", 256, 120);
      g.font = "20px Georgia, serif";
      for (let i = 0; i < 5; i++) {
        g.fillRect(70, 160 + i * 28, 370 - (i % 2) * 40, 3);
      }
      const tex = new K.CanvasTex(c);
      tex.colorSpace = "srgb";
      tex.needsUpdate = true;
      return tex;
    }
    const doc = add(new K.Plane(1.15, 0.78), new K.Lambert({ map: paintDoc() }), -0.35, tableY + 0.1, 3.55, interior, "mon-declaration");
    doc.rotation.x = -Math.PI / 2;
    const quill = add(new K.Cone(0.035, 0.72, 7), std({ color: 0xf7f4ee, roughness: 0.45, metalness: 0 }), 1.15, tableY + 0.4, 3.75, interior, "mon-quill");
    quill.rotation.z = -0.9;
    quill.userData.dress = 1;
    quill.userData.rad = 0.2;
    pushMergedPart(chamferBuckets.brass, chamferBoxGeo(0.20, 0.035, 0.20, 0.009), 0.85, tableY + 0.082, 3.35);
    solid(cloth.shoe, 0.14, 0.12, 0.14, 0.85, tableY + 0.155, 3.35);

    function windsorGeo() {
      const parts = [
        { geo: lathe([[0.001, 0.05], [0.16, 0.05], [0.24, 0.02], [0.26, 0], [0.22, -0.02]], 14), y: 0.46 }
      ];
      for (let i = 0; i < 5; i++) {
        const a = -0.7 + i * 0.35;
        parts.push({ geo: new K.Cyl(0.015, 0.015, 0.46, 6), x: Math.sin(a) * 0.16, y: 0.72, z: 0.12 });
      }
      parts.push({ geo: new K.Cyl(0.02, 0.02, 0.4, 8), x: 0, y: 0.96, z: 0.14, rz: Math.PI / 2 });
      [[-0.16, -0.1], [0.16, -0.1], [-0.16, 0.12], [0.16, 0.12]].forEach((p) => {
        parts.push({ geo: new K.Cyl(0.028, 0.034, 0.44, 6), x: p[0], y: 0.22, z: p[1] });
      });
      const pos = [];
      const idx = [];
      let base = 0;
      parts.forEach((p) => {
        const pa = p.geo.attributes.position;
        const index = p.geo.index ? p.geo.index.array : null;
        const cz = Math.cos(p.rz || 0);
        const sz = Math.sin(p.rz || 0);
        for (let i = 0; i < pa.count; i++) {
          const x = pa.getX(i);
          const y = pa.getY(i);
          const z = pa.getZ(i);
          pos.push(x * cz - y * sz + (p.x || 0), x * sz + y * cz + (p.y || 0), z + (p.z || 0));
        }
        if (index) for (let i = 0; i < index.length; i++) idx.push(index[i] + base);
        base += pa.count;
      });
      const geo = new K.Geo();
      geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }
    const chairs = instances(geoFromBake(propBakes.chair), new K.Lambert({ vertexColors: true }), 6, interior, "mon-chairs");
    [[-1.6, 2.35], [0.1, 2.35], [1.7, 2.35], [-1.6, 4.75], [0.1, 4.75], [1.7, 4.75]].forEach((p, i) => {
      placeInstance(chairs, i, p[0], 0, p[1], 1, 1, 1);
    });
    chairs.instanceMatrix.needsUpdate = true;
    const benches = instances(geoFromBake(propBakes.bench), new K.Lambert({ vertexColors: true }), 2, interior, "mon-bench");
    placeInstance(benches, 0, -4.7, 0, 6.3, 1.35, 1.35, 1.35);
    placeInstance(benches, 1, 4.8, 0, 6.3, 1.35, 1.35, 1.35);
    benches.instanceMatrix.needsUpdate = true;

    bellPivot = new K.Group();
    bellPivot.position.set(2.7, 0, 3.15);
    bellPivot.scale.set(1.55, 1.55, 1.55);
    bellPivot.name = "mon-bell";
    interior.add(bellPivot);
    const yoke = std({ color: 0x6a4328, roughness: 0.68, metalness: 0.04 });
    const bellWood = { pos: [], norm: [], uv: [], boxUv: true, uvScale: 0.45 };
    pushMergedPart(bellWood, chamferBoxGeo(1.24, 0.12, 0.58, 0.026), 0, 0.06, 0);
    pushMergedPart(bellWood, chamferBoxGeo(0.13, 1.56, 0.14, 0.024), -0.55, 0.90, 0);
    pushMergedPart(bellWood, chamferBoxGeo(0.13, 1.56, 0.14, 0.024), 0.55, 0.90, 0);
    pushMergedPart(bellWood, chamferBoxGeo(1.38, 0.16, 0.20, 0.028), 0, 1.70, 0);
    pushMergedPart(bellWood, chamferBoxGeo(0.09, 0.42, 0.11, 0.016), -0.42, 1.52, 0, 0, 0, 0.78);
    pushMergedPart(bellWood, chamferBoxGeo(0.09, 0.42, 0.11, 0.016), 0.42, 1.52, 0, 0, 0, -0.78);
    finishMergedBucket(bellWood, yoke, bellPivot, "mon-bell");
    const bellBronze = { pos: [], norm: [], uv: [], boxUv: true, uvScale: 0.5 };
    const bellProfile = [
      [0.08, 1.62], [0.22, 1.58], [0.24, 1.46], [0.36, 1.32],
      [0.41, 1.12], [0.46, 0.86], [0.58, 0.56], [0.74, 0.34],
      [0.72, 0.27], [0.60, 0.30], [0.48, 0.54], [0.34, 1.08], [0.08, 1.38]
    ];
    pushMergedPart(bellBronze, lathe(bellProfile, 14), 0, 0, 0);
    finishMergedBucket(bellBronze, bronze, bellPivot, "mon-bell");
    const bellBrass = { pos: [], norm: [], uv: [], boxUv: true, uvScale: 0.5 };
    pushMergedPart(bellBrass, chamferBoxGeo(0.16, 0.18, 0.22, 0.014), -0.55, 1.70, 0);
    pushMergedPart(bellBrass, chamferBoxGeo(0.16, 0.18, 0.22, 0.014), 0.55, 1.70, 0);
    pushMergedPart(bellBrass, chamferBoxGeo(0.28, 0.12, 0.22, 0.016), 0, 1.62, 0);
    finishMergedBucket(bellBrass, brass, bellPivot, "mon-bell");
    const bellCrack = { pos: [], norm: [], uv: [], boxUv: true, uvScale: 1.0 };
    pushMergedPart(bellCrack, chamferBoxGeo(0.026, 0.20, 0.022, 0.004), 0.03, 0.80, 0.50, -0.38, 0, -0.14);
    pushMergedPart(bellCrack, chamferBoxGeo(0.028, 0.22, 0.022, 0.004), 0.06, 0.62, 0.58, -0.44, 0, 0.16);
    pushMergedPart(bellCrack, chamferBoxGeo(0.030, 0.22, 0.022, 0.004), 0.04, 0.43, 0.70, -0.56, 0, -0.12);
    finishMergedBucket(bellCrack, std({ color: 0x1a120c, roughness: 0.96, metalness: 0.0 }), bellPivot, "mon-bell");
    regCollider("liberty-bell", 2.7, 1.39, 3.15, 2.30, 2.78, 2.30);
    plaque("Liberty Bell\nPhiladelphia, 1753", interior, 2.7, 0.55, 4.35, 1.35);

    pushMergedPart(chamferBuckets.marbleDark, chamferBoxGeo(8.6, 0.70, 5.2, 0.045), 0, 0.45, -16);
    pushMergedPart(chamferBuckets.marble, chamferBoxGeo(8.84, 0.14, 5.44, 0.032), 0, 0.07, -16);
    pushMergedPart(chamferBuckets.wood, chamferBoxGeo(8.2, 0.16, 4.8, 0.035), 0, 0.86, -16);
    [[-3.95, -18.25], [3.95, -18.25], [-3.95, -13.75], [3.95, -13.75]].forEach((p) => {
      pushMergedPart(chamferBuckets.brass, chamferBoxGeo(0.24, 0.06, 0.24, 0.015), p[0], 0.945, p[1]);
    });
    regCollider("map-table", 0, 0.4875, -16, 8.84, 0.975, 5.44);
    const mapTop = add(new K.Plane(7.8, 4.5), new K.Basic({ map: paintMap() }), 0, 0.96, -16, interior, "mon-map");
    mapTop.rotation.x = -Math.PI / 2;
    deckView = new K.Group();
    deckView.name = "mon-deckview";
    deckView.visible = false;
    interior.add(deckView);
    const deckY = DECK_Y;
    solid(floorMat, 16, 0.3, 14, 0, deckY, 7);
    solid(marble, 18, 0.35, 18, 0, deckY + 8.2, 4);
    solid(marble, 0.7, 8.4, 16, -8.6, deckY + 4.2, 5);
    solid(marble, 0.7, 8.4, 16, 8.6, deckY + 4.2, 5);
    solid(marble, 18, 8.4, 0.55, 0, deckY + 4.2, 12.6);
    solid(marble, 2.4, 7.2, 0.55, -6.5, deckY + 3.4, -4.7);
    solid(marble, 2.4, 7.2, 0.55, 6.5, deckY + 3.4, -4.7);
    solid(marble, 11.6, 0.45, 0.42, 0, deckY + 6.5, -4.7);
    solid(marble, 12.2, 0.42, 0.5, 0, deckY + 0.22, -4.55);
    plaque("Harbor lookout\nIsland, sea, and boats", interior, 0, deckY + 0.55, -3.2, 2.2);

    pushMergedPart(chamferBuckets.recess, new K.Box(1.48, 2.28, 0.12), -15.70, 1.24, 12, 0, Math.PI / 2);
    pushMergedPart(chamferBuckets.wood, chamferBoxGeo(0.68, 2.22, 0.08, 0.018), -15.60, 1.22, 11.64, 0, Math.PI / 2);
    pushMergedPart(chamferBuckets.wood, chamferBoxGeo(0.68, 2.22, 0.08, 0.018), -15.60, 1.22, 12.36, 0, Math.PI / 2);
    pushMergedPart(chamferBuckets.brass, chamferFrameGeo(1.80, 2.52, 0.22, 0.16, 0.025), -15.56, 1.32, 12, 0, Math.PI / 2);
    pushMergedPart(chamferBuckets.marbleDark, chamferBoxGeo(0.26, 0.22, 2.04, 0.03), -15.56, 2.66, 12);
    pushMergedPart(chamferBuckets.brass, semiArchGeo(0.32, 0.22, 0.06), -15.42, 2.56, 12, 0, Math.PI / 2);
    pushMergedPart(chamferBuckets.brass, chamferBoxGeo(0.06, 0.24, 0.14, 0.012), -15.42, 1.24, 13.06);
    pushMergedPart(chamferBuckets.brass, chamferBoxGeo(0.05, 0.72, 1.18, 0.014), -15.44, 1.72, 13.55);
    const elevSign = plaque("Observation Deck\nFloor 1 · ▲ Up", interior, -15.40, 1.72, 13.55, 1.1);
    elevSign.name = "mon-elev-sign";
    elevSign.rotation.y = Math.PI / 2;
    regCollider("elevator-alcove", -15.575, 1.385, 12, 0.37, 2.77, 2.26);

    washLight = new K.PointLight(0xffb25a, 0, 22);
    washLight.position.set(9.5, 5.4, 3.2);
    interior.add(washLight);
    const fill = new K.PointLight(0xffe2c0, 0, 16);
    fill.position.set(-8, 2.4, -8);
    fill.name = "mon-fill";
    interior.add(fill);
    if (window.THREE && window.THREE.HemisphereLight) {
      const p4Hemi = new window.THREE.HemisphereLight(0xfff3dc, 0xd8c3a5, 0);
      p4Hemi.name = "mon-p4-hemi";
      interior.add(p4Hemi);
    }
    if (window.THREE && window.THREE.DirectionalLight) {
      const p4Key = new window.THREE.DirectionalLight(0xffe7c4, 0);
      p4Key.position.set(7, 13, 8);
      p4Key.name = "mon-p4-key";
      p4Key.target.position.set(0, 0, 0); // room-local center = world (IX, 0, IZ)
      interior.add(p4Key);
      interior.add(p4Key.target);
    }
    const winLight = new K.PointLight(0xffd7a0, 0, 14);
    winLight.position.set(6, 4.6, -4);
    interior.add(winLight);
    const deckLight = new K.PointLight(0xfff6e8, 0, 18);
    deckLight.position.set(0, deckY + 7, 2);
    deckLight.name = "mon-deck-light";
    interior.add(deckLight);

    finishMergedBucket(chamferBuckets.wood, wood, interior, "mon-chamfer-wood");
    finishMergedBucket(chamferBuckets.mahogany, mahogany, interior, "mon-chamfer-mahogany");
    finishMergedBucket(chamferBuckets.marble, marble, interior, "mon-chamfer-marble");
    finishMergedBucket(chamferBuckets.marbleDark, marbleDark, interior, "mon-chamfer-marble-dark");
    finishMergedBucket(chamferBuckets.brass, brass, interior, "mon-chamfer-brass");
    finishMergedBucket(chamferBuckets.recess, recessDark, interior, "mon-chamfer-recess");
    finishMergedBucket(chamferBuckets.archPassage, archPassage, interior, "mon-chamfer-arch-passage");
    interior.userData.propColliders = propColliders;
    flushSolids();
    spots.push({ id: "read", x: IX, z: IZ + 10, y: 0, label: "E · Read the passage" });
    spots.push({ id: "sign", x: IX - 6, z: IZ + 2, y: 0, label: "E · The signing room" });
    spots.push({ id: "map", x: IX + 6, z: IZ - 14, y: 0, label: "E · The battle map" });
    spots.push({ id: "up", x: IX - 12, z: IZ + 16, y: 0, label: "E · Ride the elevator" });
    spots.push({ id: "down", x: IX, z: IZ + 4, y: DECK_Y, label: "E · Ride down" });
    spots.push({ id: "out", x: IX + 4, z: IZ + 22, y: 0, label: "E · Leave the monument" });
    if (window.InteriorRoom) {
      spots.forEach((st) => {
        if (st.y > 2) return;
        const m = window.InteriorRoom.marker(K, interior, st.x - IX, 0.06, st.z - IZ, st.id === "out" ? 0x5cf29a : 0xffd23f);
        if (st.id === "out" && m) {
          m.name = "mon-exit-marker";
          if (m.scale && typeof m.scale.setScalar === "function") m.scale.setScalar(1.12);
        }
      });
    }
    // Single optional draw call for warm floating monument dust motes (reduced-motion-safe).
    if (window.THREE && window.THREE.Points && window.THREE.PointsMaterial && window.THREE.BufferGeometry && window.THREE.Float32BufferAttribute) {
      const moteCount = 16;
      const motePos = new Float32Array(moteCount * 3);
      dustBaseY = new Float32Array(moteCount);
      for (let i = 0; i < moteCount; i++) {
        const u = ((i * 73) % moteCount) / moteCount - 0.5;
        const v = ((i * 37) % moteCount) / moteCount - 0.5;
        motePos[i * 3] = u * 16;
        dustBaseY[i] = 1.9 + ((i * 29) % 10) * 0.30;
        motePos[i * 3 + 1] = dustBaseY[i];
        motePos[i * 3 + 2] = v * 22;
      }
      const moteGeo = new window.THREE.BufferGeometry();
      moteGeo.setAttribute("position", new window.THREE.Float32BufferAttribute(motePos, 3));
      const moteMat = new window.THREE.PointsMaterial({ color: 0xffd98a, size: 0.14, transparent: true, opacity: 0.42, depthWrite: false });
      dustMotes = new window.THREE.Points(moteGeo, moteMat);
      dustMotes.name = "mon-warm-motes";
      dustMotes.userData.packKeep = 1;
      interior.add(dustMotes);
    }
  }

  function findDoor() {
    let mesh = null;
    CA.scene.traverse((o) => {
      if (o.userData && o.userData.monumentId === "washington") mesh = o;
    });
    if (!mesh) return null;
    const Kgroup = new K.Group();
    Kgroup.name = "mon-door";
    Kgroup.position.set(0, 0.15, 1.35);
    mesh.add(Kgroup);
    const wood = new K.Lambert({ color: 0x6d4c2f });
    const postL = new K.Mesh(new K.Box(0.12, 1.5, 0.12), wood);
    postL.position.set(-0.55, 0.75, 0);
    const postR = new K.Mesh(new K.Box(0.12, 1.5, 0.12), wood);
    postR.position.set(0.55, 0.75, 0);
    const lintel = new K.Mesh(new K.Box(1.3, 0.14, 0.14), wood);
    lintel.position.set(0, 1.5, 0);
    Kgroup.add(postL); Kgroup.add(postR); Kgroup.add(lintel);
    Kgroup.userData.packKeep = 1;
    mesh.updateWorldMatrix(true, true);
    const p = new K.Vector3();
    Kgroup.getWorldPosition(p);
    doorWorld = { x: p.x, y: p.y, z: p.z, mesh: mesh };
    return doorWorld;
  }

  function exteriorHidden() {
    if (!inside || !interior || !interior.visible) return false;
    let shown = 0;
    CA.scene.children.forEach((ch) => {
      if (ch === interior || ch === CA.captain || ch.isLight || ch === deckPivot) return;
      if (ch.visible) shown++;
    });
    return shown === 0;
  }

  function sealOutdoor() {
    const kids = CA.scene.children.slice();
    for (let i = 0; i < kids.length; i++) {
      const ch = kids[i];
      if (ch === interior || ch === CA.captain || ch.isLight || ch === vault || ch === deckPivot || (isleMount && ch === isleMount.sea)) continue;
      if (ch.userData && ch.userData.libertyKeep) continue;
      if (!vault) {
        vault = new K.Group();
        vault.name = "mon-vault";
      }
      vault.add(ch);
    }
  }

  function hideWorld() {
    savedFog = CA.scene.fog;
    CA.scene.fog = null;
    sealOutdoor();
    interior.visible = true;
    savedLights = [];
    CA.scene.children.forEach((o) => {
      if (!o.isLight) return;
      savedLights.push({ o: o, i: o.intensity });
      o.intensity = o.intensity * 0.25;
    });
    if (CA.renderer) {
      savedExposure = CA.renderer.toneMappingExposure;
      CA.renderer.toneMapping = 4;
      CA.renderer.toneMappingExposure = 1.12;
      if ("outputColorSpace" in CA.renderer) CA.renderer.outputColorSpace = "srgb";
    }
    if (washLight) washLight.intensity = 0.95;
    const fill = interior.getObjectByName("mon-fill");
    if (fill) fill.intensity = 0.65;
    const deckLamp = interior.getObjectByName("mon-deck-light");
    if (deckLamp) deckLamp.intensity = 1.5;
    const p4Hemi = interior.getObjectByName("mon-p4-hemi");
    if (p4Hemi) p4Hemi.intensity = 0.68;
    const p4Key = interior.getObjectByName("mon-p4-key");
    if (p4Key) p4Key.intensity = 0.85;
    const win = interior.children.filter((o) => o.isLight && o !== washLight && o.name !== "mon-fill" && o.name !== "mon-deck-light" && o.name !== "mon-p4-hemi" && o.name !== "mon-p4-key");
    win.forEach((o) => { o.intensity = 0.85; });
  }

  function showWorld() {
    if (vault) {
      const kids = vault.children.slice();
      kids.forEach((ch) => CA.scene.add(ch));
      vault = null;
    }
    CA.scene.fog = savedFog;
    savedFog = null;
    if (window.InteriorRoom && window.InteriorRoom.restoreMeshes) window.InteriorRoom.restoreMeshes(interior);
    interior.visible = false;
    savedLights.forEach((s) => { s.o.intensity = s.i; });
    savedLights = [];
    if (savedExposure != null && CA.renderer) CA.renderer.toneMappingExposure = savedExposure;
    savedExposure = null;
    if (washLight) washLight.intensity = 0;
    const fill = interior.getObjectByName("mon-fill");
    if (fill) fill.intensity = 0;
    const deckLamp = interior.getObjectByName("mon-deck-light");
    if (deckLamp) deckLamp.intensity = 0;
    const p4Hemi = interior.getObjectByName("mon-p4-hemi");
    if (p4Hemi) p4Hemi.intensity = 0;
    const p4Key = interior.getObjectByName("mon-p4-key");
    if (p4Key) p4Key.intensity = 0;
    const win = interior.children.filter((o) => o.isLight && o !== washLight && o.name !== "mon-fill" && o.name !== "mon-deck-light" && o.name !== "mon-p4-hemi" && o.name !== "mon-p4-key");
    win.forEach((o) => { o.intensity = 0; });
    setDeck(false);
  }

  function ensureDisk() {
    if (walkDisk) return;
    walkDisk = { x: IX, z: IZ, r: 42 };
    CA.walkCircles.push(walkDisk);
  }
  function dropDisk() {
    if (!walkDisk || !CA.walkCircles) return;
    const i = CA.walkCircles.indexOf(walkDisk);
    if (i >= 0) CA.walkCircles.splice(i, 1);
    walkDisk = null;
  }

  function bakeView() {
    const src = doorWorld;
    if (!src || !CA.renderer || !CA.camera) return;
    const cam = CA.camera;
    const pos = cam.position.clone();
    const quat = cam.quaternion.clone();
    const fov = cam.fov;
    const host = window.CaptainLiberty && window.CaptainLiberty.host && window.CaptainLiberty.host();
    const away = new K.Vector3(host ? src.x - host.x : src.x, 0, host ? src.z - host.z : src.z);
    if (away.lengthSq() < 1) away.set(0, 0, 1);
    away.normalize();
    const top = src.y + 22;
    const prevTarget = CA.renderer.getRenderTarget ? CA.renderer.getRenderTarget() : null;
    const capWas = CA.captain ? CA.captain.visible : true;
    const meshWas = src.mesh ? src.mesh.visible : true;
    if (CA.captain) CA.captain.visible = false;
    if (src.mesh) src.mesh.visible = false;
    if (CA.renderer.setRenderTarget) CA.renderer.setRenderTarget(null);
    cam.fov = 55;
    const lookX = src.x + away.x * 240;
    const lookY = top - 14;
    const lookZ = src.z + away.z * 240;
    cam.position.set(src.x + away.x * 10, top, src.z + away.z * 10);
    cam.lookAt(lookX, lookY, lookZ);
    window.__libertyCam = { x: cam.position.x, y: cam.position.y, z: cam.position.z, lx: lookX, ly: lookY, lz: lookZ };
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    if (CA.renderer.clear) CA.renderer.clear();
    CA.renderer.render(CA.scene, cam);
    CA.renderer.render(CA.scene, cam);
    const gl = CA.renderer.getContext();
    const dw = gl.drawingBufferWidth;
    const dh = gl.drawingBufferHeight;
    const pw = Math.min(480, dw);
    const ph = Math.min(270, dh);
    const buf = new Uint8Array(pw * ph * 4);
    gl.readPixels(Math.floor((dw - pw) / 2), Math.floor((dh - ph) / 2), pw, ph, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    const c = document.createElement("canvas");
    c.width = pw;
    c.height = ph;
    const g = c.getContext("2d");
    const img = g.createImageData(pw, ph);
    for (let y = 0; y < ph; y++) {
      const row = (ph - 1 - y) * pw * 4;
      img.data.set(buf.subarray(row, row + pw * 4), y * pw * 4);
    }
    g.putImageData(img, 0, 0);
    const tex = new K.CanvasTex(c);
    tex.colorSpace = "srgb";
    tex.needsUpdate = true;
    if (panorama) {
      panorama.material = new K.Basic({ map: tex });
      panorama.material.needsUpdate = true;
    }
    window.__libertyCam = null;
    if (CA.captain) CA.captain.visible = capWas;
    if (src.mesh) src.mesh.visible = meshWas;
    cam.fov = fov;
    cam.position.copy(pos);
    cam.quaternion.copy(quat);
    cam.updateProjectionMatrix();
    if (CA.renderer.setRenderTarget) CA.renderer.setRenderTarget(prevTarget);
  }

  function stand(x, y, z, yaw) {
    if (CA.mode !== "walk" && CA.exitVehicle) CA.exitVehicle();
    CA.mode = "walk";
    if (CA.captain) {
      CA.captain.visible = true;
      CA.captain.position.set(x, y, z);
      if (yaw != null) CA.captain.rotation.y = yaw;
    }
    if (CA.snapCamera) CA.snapCamera();
  }

  function findNamed(name) {
    let found = null;
    const hunt = (o) => {
      if (found || !o) return;
      if (o.name === name) { found = o; return; }
      const kids = o.children || [];
      for (let i = 0; i < kids.length; i++) hunt(kids[i]);
    };
    hunt(CA.scene);
    if (vault) hunt(vault);
    return found;
  }

  function seaDisc(waterY) {
    const rings = 7;
    const seg = 48;
    const pos = [];
    const col = [];
    const idx = [];
    for (let j = 0; j <= rings; j++) {
      const t = j / rings;
      const rad = 6 + t * 4200;
      const fog = t > 0.86 ? (t - 0.86) / 0.14 : 0;
      let r = 0.02 * (1 - fog) + 0.45 * fog;
      let g = 0.28 * (1 - fog) + 0.62 * fog;
      let b = 0.62 * (1 - fog) + 0.78 * fog;
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const toward = -Math.sin(a);
        const glint = toward > 0.82 && t > 0.04 && t < 0.28 ? (toward - 0.82) * 2.2 * (1 - fog) : 0;
        pos.push(Math.cos(a) * rad, waterY + Math.sin(a * 2 + rad * 0.01) * 0.12 * (1 - fog), Math.sin(a) * rad);
        col.push(Math.min(1, r + glint), Math.min(1, g + glint * 0.85), Math.min(1, b + glint * 0.35));
      }
    }
    const stride = seg + 1;
    for (let j = 0; j < rings; j++) {
      for (let i = 0; i < seg; i++) {
        const a = j * stride + i;
        idx.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
      }
    }
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
    geo.setAttribute("color", new K.Attr(new Float32Array(col), 3));
    geo.setIndex(idx);
    const mesh = new K.Mesh(geo, new K.Basic({ vertexColors: true, side: 2 }));
    mesh.name = "mon-deck-sea";
    mesh.userData.packKeep = 1;
    mesh.userData.rest = Float32Array.from(pos.filter((_, i) => i % 3 === 1));
    return mesh;
  }

  function mountIsle() {
    if (isleMount || !interior) return;
    const root = findNamed("v51-root");
    if (!root) return;
    let wash = null;
    const monuments = [];
    const labels = [];
    const culled = [];
    root.traverse((o) => {
      if (o.userData && o.userData.monumentId === "washington") wash = o;
      if (o.userData && o.userData.monumentId) monuments.push({ o: o, v: o.visible });
      if (o.name === "v51-label") labels.push({ o: o, v: o.visible });
      if (o.name === "v51-massif" || (o.userData && (o.userData.role === "rushmore" || o.userData.monumentId === "rushmore"))) {
        culled.push({ o: o, v: o.visible });
      }
    });
    if (!wash) return;
    root.updateMatrixWorld(true);
    let dock = null;
    root.traverse((o) => { if (!dock && o.name === "v51-dock") dock = o; });
    const center = new K.Vector3();
    if (dock) dock.getWorldPosition(center);
    else {
      const terrain = root.getObjectByName("v51-terrain");
      if (terrain && terrain.geometry) {
        if (!terrain.geometry.boundingBox && terrain.geometry.computeBoundingBox) terrain.geometry.computeBoundingBox();
        if (terrain.geometry.boundingBox) terrain.geometry.boundingBox.getCenter(center);
        terrain.localToWorld(center);
      }
    }
    const dx = center.x - wash.position.x;
    const dz = center.z - wash.position.z;
    deckPivot = new K.Group();
    deckPivot.name = "mon-deck-pivot";
    deckPivot.userData.packKeep = 1;
    deckPivot.position.set(IX, DECK_Y - 11, IZ - 18);
    deckPivot.rotation.y = Math.atan2(dx, -dz);
    deckPivot.scale.setScalar(0.62);
    CA.scene.add(deckPivot);
    isleMount = {
      root: root,
      parent: root.parent,
      pos: root.position.clone(),
      quat: root.quaternion.clone(),
      scale: root.scale.clone(),
      wash: wash,
      washVis: wash.visible,
      monuments: monuments,
      labels: labels,
      culled: culled,
      background: CA.scene.background || null,
      fog: CA.scene.fog || null
    };
    deckPivot.add(root);
    root.position.set(-wash.position.x, -wash.position.y, -wash.position.z);
    root.rotation.set(0, 0, 0);
    root.scale.set(1, 1, 1);
    root.visible = true;
    wash.visible = false;
    monuments.forEach((m) => { if (m.o !== wash) m.o.visible = true; });
    labels.forEach((m) => { m.o.visible = false; });
    culled.forEach((m) => { m.o.visible = false; });
    const waterY = -0.55 - wash.position.y;
    deckPivot.updateMatrixWorld(true);
    const sea = seaDisc(0);
    const seaY = deckPivot.position.y + deckPivot.scale.y * waterY;
    sea.position.set(deckPivot.position.x, seaY, deckPivot.position.z);
    sea.rotation.y = deckPivot.rotation.y;
    CA.scene.add(sea);
    isleMount.sea = sea;
    guideSea = sea;
    const hull = lathe([[0.02, 0], [0.2, 0.05], [0.3, 0.16], [0.16, 0.28], [0.03, 0.34]], 8);
    const hullMat = new K.Lambert({ color: 0x6d4c2f });
    [[-22, -16], [10, -28], [-8, -42]].forEach((p, i) => {
      const boat = new K.Mesh(hull, hullMat);
      boat.position.set(p[0], 0.4, p[1]);
      boat.scale.set(4.5, 2, 9);
      boat.rotation.y = i * 0.6;
      boat.userData.packKeep = 1;
      sea.add(boat);
    });
    if (CA.scene.background && CA.scene.background.set) CA.scene.background = null;
    CA.scene.background = new K.Color(0x9fd4f2);
    CA.scene.fog = null;
    if (CA.camera) {
      isleMount.far = CA.camera.far;
      CA.camera.far = 8000;
      if (CA.camera.updateProjectionMatrix) CA.camera.updateProjectionMatrix();
    }
  }

  function unmountIsle() {
    if (!isleMount) return;
    const home = isleMount;
    if (home.parent) home.parent.add(home.root);
    home.root.position.copy(home.pos);
    home.root.quaternion.copy(home.quat);
    home.root.scale.copy(home.scale);
    if (home.wash) home.wash.visible = home.washVis;
    home.monuments.forEach((m) => { m.o.visible = m.v; });
    home.labels.forEach((m) => { m.o.visible = m.v; });
    (home.culled || []).forEach((m) => { m.o.visible = m.v; });
    if (home.sea && home.sea.parent) home.sea.parent.remove(home.sea);
    if (deckPivot && deckPivot.parent) deckPivot.parent.remove(deckPivot);
    deckPivot = null;
    guideSea = null;
    CA.scene.background = home.background;
    CA.scene.fog = home.fog;
    if (CA.camera && home.far != null) {
      CA.camera.far = home.far;
      if (CA.camera.updateProjectionMatrix) CA.camera.updateProjectionMatrix();
    }
    if (window.__libertyCam && window.__libertyCam.deck) window.__libertyCam = null;
    isleMount = null;
  }

  function setDeck(v) {
    onDeck = v;
    if (v) mountIsle();
    else unmountIsle();
    pin();
  }

  function pin() {
    if (!inside || !window.InteriorRoom) return;
    window.InteriorRoom.hold(onDeck ? {
      minX: IX - 7.2, maxX: IX + 7.2, minZ: IZ + 1.2, maxZ: IZ + 12, floor: DECK_Y, ceil: 8, margin: 0.7
    } : {
      minX: IX - 15.2, maxX: IX + 15.2, minZ: IZ - 24.5, maxZ: IZ + 26, floor: 0, ceil: 16, margin: 1.1
    });
  }

  function hallCamShot(tx, ty, tz, easeK) {
    const k = Math.max(0, Math.min(1, easeK || 0));
    // JOH-116: rest slightly lower and closer behind the captain (+Z) so mon-map reads
    // larger on iPad landscape (1194x834) and desktop (1440x900) while clearing coffer beams.
    const restZ = Math.min(IZ + 24.2, tz + 8.0);
    const restY = ty + 4.25;
    return {
      spawn: k > 0 ? 1 : 0,
      hall: 1,
      x: tx,
      y: restY + k * 0.65,
      z: restZ + k * 0.90,
      lx: tx,
      ly: ty + 1.15,
      lz: IZ - 5.4
    };
  }

  function enter() {
    if (inside || !doorWorld || !doorWorld.mesh.visible) return false;
    bakeView();
    hideWorld();
    ensureDisk();
    inside = true;
    setDeck(false);
    stand(IX, 0, IZ + 9, Math.PI);
    spawnCamT = isMotionPaused() ? 1 : 0;
    if (spawnCamT === 0) {
      // Apply the spawn offset before the first interior render so the ease starts without a pop.
      // Camera sits behind the captain on +Z and looks toward mon-map so both share the iPad frame.
      const cap = CA.captain ? CA.captain.position : null;
      const tx = cap ? cap.x : IX;
      const tz = cap ? cap.z : IZ + 9;
      const ty = cap ? cap.y : 0;
      window.__libertyCam = hallCamShot(tx, ty, tz, 1);
      spawnCamShot = true;
    }
    pin();
    return true;
  }

  function inVolume() {
    return !!(CA.captain && Math.hypot(CA.captain.position.x - IX, CA.captain.position.z - IZ) < 50);
  }

  function exit() {
    if ((!inside && !inVolume()) || !doorWorld) return false;
    const back = doorWorld;
    inside = false;
    // Release the hall/spawn/deck shot on the way out; otherwise v51 aimCamera keeps
    // applying the interior camera outdoors (the captain vanishes from view).
    if (window.__libertyCam && (window.__libertyCam.spawn || window.__libertyCam.hall || window.__libertyCam.deck)) window.__libertyCam = null;
    spawnCamShot = false;
    if (window.InteriorRoom) {
      if (window.InteriorRoom.stopHoldTimer) window.InteriorRoom.stopHoldTimer();
      window.InteriorRoom.rest();
    }
    setDeck(false);
    dropDisk();
    showWorld();
    closeCard();
    showPrompt("");
    if (window.CAV8) window.CAV8.onExit();
    stand(back.x, back.y, back.z + 1.2, Math.atan2(-back.x, -back.z));
    return true;
  }

  function goDeck() {
    if (!inside) return false;
    setDeck(true);
    stand(IX, DECK_Y, IZ, Math.PI);
    pin();
    return true;
  }
  function goDown() {
    if (!inside) return false;
    setDeck(false);
    stand(IX - 12, 0, IZ + 12, 0);
    pin();
    return true;
  }
  function stillBell() {
    bellUntil = 0;
    if (bellPivot) bellPivot.rotation.z = 0;
  }
  function goGuide() {
    if (!inside) return false;
    setDeck(false);
    stillBell();
    stand(IX - 3.1, 0, IZ + 2.6, Math.PI);
    return true;
  }
  function goBell() {
    if (!inside) return false;
    setDeck(false);
    stillBell();
    stand(IX + 2.7, 0, IZ + 1.85, Math.PI);
    return true;
  }
  function goSigning() {
    if (!inside) return false;
    setDeck(false);
    stillBell();
    stand(IX, 0, IZ + 6.8, Math.PI);
    return true;
  }
  function goMap() {
    if (!inside) return false;
    setDeck(false);
    stand(IX - 2.4, 0, IZ - 11.6, Math.PI);
    return true;
  }

  window.__monumentGround = function (x, z) {
    if (!inside || !window.InteriorRoom) return null;
    return window.InteriorRoom.ground(x, z, onDeck ? {
      minX: IX - 7.2, maxX: IX + 7.2, minZ: IZ + 1.2, maxZ: IZ + 12, floor: DECK_Y, ceil: 8, margin: 0.7
    } : {
      minX: IX - 15.2, maxX: IX + 15.2, minZ: IZ - 24.5, maxZ: IZ + 26, floor: 0, ceil: 16, margin: 1.1
    });
  };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }

  function ensureCard() {
    if (card) return;
    card = document.createElement("div");
    card.id = "mon-card";
    card.style.cssText = "display:none;position:fixed;left:50%;top:6vh;transform:translateX(-50%);width:min(560px,94vw);max-height:86vh;overflow:auto;background:#f7f1e6;color:#2b2118;border:4px solid #8d6e63;border-radius:16px;padding:14px 14px 12px;z-index:40;font:16px/1.4 Georgia,serif;box-shadow:0 12px 28px rgba(0,0,0,.28)";
    cardStyle = document.createElement("style");
    cardStyle.textContent = "#mon-pass{max-height:46vh;overflow-y:auto;padding-right:8px;margin:8px 0 12px}#mon-card button{display:block;width:100%;margin:6px 0;padding:12px 12px;min-height:48px;border-radius:10px;border:2px solid #6d4c2f;background:#fff;text-align:left;font:16px/1.35 Georgia,serif}#mon-card button:disabled{opacity:.5;cursor:not-allowed}#mon-card .mon-next{width:auto;background:#6d4c2f;color:#fff}#mon-card .mon-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}#mon-card .mon-read{width:auto;background:#efe3cb;color:#3e2723}#mon-pass .mon-sent.is-speaking{background:#6d4c2f;color:#fff;border-radius:4px;box-shadow:0 0 0 2px #6d4c2f;text-decoration:underline;text-decoration-thickness:2px}#mon-prompt{position:fixed;left:50%;bottom:108px;transform:translateX(-50%);background:rgba(62,39,35,.9);color:#fff;padding:6px 12px;border-radius:14px;z-index:6;font:600 14px Georgia,serif;display:none}#mon-toast{position:fixed;left:50%;top:12px;transform:translateX(-50%);background:rgba(46,93,52,.94);color:#fff;padding:7px 14px;border-radius:14px;z-index:45;font:600 14px Georgia,serif;display:none;pointer-events:none}@media (max-aspect-ratio:1/1){#mon-card{top:4vh;max-height:78vh;font-size:15px}#mon-pass{max-height:38vh}}";
    document.head.appendChild(cardStyle);
    document.body.appendChild(card);
    promptEl = document.createElement("div");
    promptEl.id = "mon-prompt";
    document.body.appendChild(promptEl);
    toastEl = document.createElement("div");
    toastEl.id = "mon-toast";
    toastEl.setAttribute("role", "status");
    toastEl.setAttribute("aria-live", "polite");
    document.body.appendChild(toastEl);
  }

  function showPrompt(text) {
    ensureCard();
    const act = document.getElementById("act");
    if (!text || session) {
      promptEl.style.display = "none";
      if (act && act.dataset.mon) {
        act.style.removeProperty("display");
        delete act.dataset.mon;
      }
      return;
    }
    promptEl.style.display = "block";
    promptEl.textContent = text;
    if (act) {
      act.dataset.mon = "1";
      act.style.setProperty("display", "block", "important");
      act.textContent = "E";
    }
  }

  function openReading() {
    ensureCard();
    stopSpeech();
    session = { phase: "read", i: 0, first: [], second: false, practiceByIdx: {} };
    const hasSynth = !!(window.speechSynthesis && window.SpeechSynthesisUtterance);
    const mutedNow = isMuted();
    const readDisabled = !hasSynth || mutedNow;
    const readLabel = mutedNow ? "Read aloud (Muted)" : "Read aloud";
    card.style.display = "block";
    const sentences = PASSAGE.match(/(?:[^.!?]|[.!?](?!\s|$))+[.!?]*(?:\s+|$)/g) || [PASSAGE];
    const passageHtml = sentences.map((s, idx) => `<span class="mon-sent" data-si="${idx}">${esc(s)}</span>`).join("");
    card.innerHTML = `<div style="font-weight:800">George Washington, guide</div><div id="mon-pass">${passageHtml}</div><div class="mon-actions"><button type="button" class="mon-next" id="mon-go">Questions</button><button type="button" class="mon-read" id="mon-read-aloud"${readDisabled ? " disabled" : ""}>${readLabel}</button><button type="button" id="mon-close" style="width:auto">Close</button></div>`;
    document.getElementById("mon-go").onclick = () => { stopSpeech(); session.phase = "ask"; renderQ(); };
    const readBtn = document.getElementById("mon-read-aloud");
    if (readBtn && !readDisabled) {
      readBtn.onclick = () => {
        if (speaking) { stopSpeech(); return; }
        if (isMuted()) { stopSpeech(); readBtn.disabled = true; readBtn.textContent = "Read aloud (Muted)"; return; }
        const runId = (speechRunId += 1);
        speaking = true;
        readBtn.textContent = "Stop reading";
        try {
          window.speechSynthesis.cancel();
        } catch (err) {
          if (typeof console !== "undefined" && console.warn) console.warn("monuments:readCancel", err);
        }
        const speakAt = (idx) => {
          if (runId !== speechRunId || !speaking) return;
          if (idx >= sentences.length) {
            stopSpeech();
            return;
          }
          clearSpeechHighlight();
          const el = card && card.querySelector(`.mon-sent[data-si="${idx}"]`);
          if (el) {
            el.classList.add("is-speaking");
            if (typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "nearest" });
          }
          try {
            const u = new window.SpeechSynthesisUtterance(sentences[idx].trim());
            u.onend = () => { if (runId === speechRunId && speaking) speakAt(idx + 1); };
            u.onerror = () => { if (runId === speechRunId) stopSpeech(); };
            window.speechSynthesis.speak(u);
          } catch (err) {
            stopSpeech();
            if (typeof console !== "undefined" && console.warn) console.warn("monuments:readAloud", err);
          }
        };
        speakAt(0);
      };
    }
    document.getElementById("mon-close").onclick = closeCard;
  }

  function renderQ() {
    const item = QUESTIONS[session.i];
    const shown = session.phase === "practice"
      ? ((session.practiceByIdx && session.practiceByIdx[session.i]) || practiceFor(item, session.i))
      : item;
    const title = session.phase === "practice" ? "Practice · 0 coins" : (session.phase === "teach" ? "Let's learn it" : "Washington Monument");
    if (session.phase === "teach") {
      card.innerHTML = `<div style="font-weight:800">${title}</div><p>A miss is a lesson. Coins do not change on this step.</p><p><b>Fact.</b> ${esc(item.fact)}</p><p>${esc(item.explanation)}</p><button type="button" class="mon-next" id="mon-prac">Practice</button>`;
      document.getElementById("mon-prac").onclick = () => { session.phase = "practice"; renderQ(); };
      return;
    }
    if (!shown || !Array.isArray(shown.choices) || !shown.choices.length) {
      card.innerHTML = `<div style="font-weight:800">${title}</div><p>Take another look at the fact: ${esc(item && item.explanation || "")}</p><button type="button" class="mon-next" id="mon-retry">Try again</button><button type="button" id="mon-close">Close</button>`;
      document.getElementById("mon-retry").onclick = () => { session.phase = "ask"; renderQ(); };
      document.getElementById("mon-close").onclick = closeCard;
      return;
    }
    const order = shown.choices.map((_, i) => i);
    for (let k = order.length - 1; k > 0; k--) {
      const r = Math.floor(Math.random() * (k + 1));
      const tmp = order[k]; order[k] = order[r]; order[r] = tmp;
    }
    const buttons = order.map((origIdx) =>
      `<button type="button" data-i="${origIdx}">${esc(shown.choices[origIdx])}</button>`
    ).join("");
    const lead = session.phase === "practice" ? `<p>This practice does not change your coins.</p>` : `<p id="mon-pass">${esc(PASSAGE)}</p>`;
    card.innerHTML = `<div style="font-weight:800">${title}</div>${lead}<p style="font-weight:700">${esc(shown.question)}</p>${buttons}<button type="button" id="mon-close">Close</button>`;
    card.querySelectorAll("button[data-i]").forEach((btn) => {
      btn.onclick = () => choose(Number(btn.getAttribute("data-i")));
    });
    document.getElementById("mon-close").onclick = closeCard;
  }

  function practiceFor(item, idx) {
    const listed = Array.isArray(PRACTICE_DISTRACTORS) ? PRACTICE_DISTRACTORS[idx] : null;
    const hasThree = Array.isArray(listed) && listed.length >= 3 &&
      [0, 1, 2].every((i) => typeof listed[i] === "string" && listed[i].trim().length > 0);
    const distractors = hasThree ? listed : [
      "The monument was completed in 1781 right after Yorktown.",
      "The map uses 1 inch to stand for 10 miles instead of 100 miles.",
      "An obelisk is a flat brick arch built for river crossings."
    ];
    return {
      question: "Practice, for 0 coins. Which choice matches the fact?",
      choices: [item.explanation, distractors[0], distractors[1], distractors[2]],
      answer: 0
    };
  }

  function choose(pick) {
    const item = QUESTIONS[session.i];
    if (session.phase === "practice") {
      session.phase = "ask";
      session.second = true;
      showToast("Nice practice! Now try the question.");
      renderQ();
      return;
    }
    if (pick !== item.answer) {
      session.first[session.i] = false;
      session.phase = "teach";
      if (!session.practiceByIdx) session.practiceByIdx = {};
      session.practiceByIdx[session.i] = practiceFor(item, session.i);
      renderQ();
      return;
    }
    const firstTry = session.first[session.i] !== false && !session.second;
    session.first[session.i] = firstTry;
    session.second = false;
    session.i += 1;
    if (session.i >= QUESTIONS.length) return finish();
    session.phase = "ask";
    renderQ();
  }

  function ringBell() {
    bellUntil = performance.now() + 4200;
  }

  function finish() {
    const perfect = session.first.length === QUESTIONS.length && session.first.every(Boolean);
    const v = bag();
    const firstRound = !v.cleared.washington;
    let gain = 0;
    if (firstRound) {
      gain = perfect ? PAY_PERFECT : PAY_RETRY;
      addCoins(gain);
      v.cleared.washington = 1;
      v.stamps.washington = 1;
      const n = Object.keys(v.stamps).filter((k) => v.stamps[k]).length;
      if (n >= STAMPS_FOR_BOAT) v.boat = BOAT_ID;
      persist();
    } else {
      gain = 0;
    }
    ringBell();
    const paid = firstRound ? " +" + gain + " coins. The bell rings. Your passport has a stamp." : " Replay pays 0 coins. The bell rings. You can practice the lesson again.";
    const stamp = firstRound ? `<div class="ca-passport-stamp" role="img" aria-label="Passport stamped">PASSPORT STAMPED</div>` : "";
    card.innerHTML = `<div style="font-weight:800">Lesson complete</div>${stamp}<p>${perfect ? "A perfect first try." : "Round complete."}${paid}</p><button type="button" id="mon-done">Back to the hall</button>`;
    document.getElementById("mon-done").onclick = closeCard;
    session = null;
  }

  function closeCard() {
    stopSpeech();
    session = null;
    if (card) card.style.display = "none";
  }

  function nearestSpot() {
    if (!inside || !CA.captain) return null;
    const p = CA.captain.position;
    let best = null;
    spots.forEach((st) => {
      if (st.y > 8 !== onDeck && st.id !== "out") {
        if (st.id !== "down" && onDeck) return;
        if (st.id === "down" && !onDeck) return;
      }
      if (onDeck && st.id !== "down") return;
      if (!onDeck && st.id === "down") return;
      const d = Math.hypot(p.x - st.x, p.z - st.z);
      const reach = 3.6;
      if (d > reach) return;
      if (!best || d < best.d) best = { st: st, d: d };
    });
    return best;
  }

  function nearDoor() {
    if (inside || !doorWorld || !doorWorld.mesh.visible || !CA.captain || CA.mode !== "walk") return false;
    const p = CA.captain.position;
    return Math.hypot(p.x - doorWorld.x, p.z - doorWorld.z) < 3.2;
  }

  function act() {
    if (session) return;
    if (!inside && nearDoor()) return enter();
    const hit = nearestSpot();
    if (!hit) return;
    if (hit.st.id === "read") return openReading();
    if (hit.st.id === "up") return goDeck();
    if (hit.st.id === "down") return goDown();
    if (hit.st.id === "out") return exit();
  }

  function onKey(e) {
    if (e.key === "Escape" && (session || speaking)) {
      closeCard();
      return;
    }
    if (e.code !== "KeyE" && e.key !== "e" && e.key !== "E") return;
    if (session) return;
    if (window.ArchInterior && window.ArchInterior.ownsPrompt && window.ArchInterior.ownsPrompt()) return;
    if (!nearDoor() && !nearestSpot()) return;
    e.preventDefault();
    e.stopPropagation();
    act();
  }

  function frame(dtArg) {
    if (disposed || paused) return;
    const nowTs = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    const rawDt = (dtArg != null) ? dtArg : (lastFrameTs > 0 ? (nowTs - lastFrameTs) * 0.001 : 0.016);
    lastFrameTs = nowTs;
    const stepDt = clampDt(rawDt, MAX_DT);
    const quiet = isMotionPaused();
    if (inside && !quiet && dustMotes && dustBaseY && dustMotes.geometry && dustMotes.geometry.attributes && dustMotes.geometry.attributes.position) {
      dustTime += stepDt;
      const posAttr = dustMotes.geometry.attributes.position;
      const arr = posAttr.array;
      for (let i = 0; i < dustBaseY.length; i++) {
        arr[i * 3 + 1] = dustBaseY[i] + Math.sin(dustTime * 1.1 + i * 1.37) * 0.14;
      }
      posAttr.needsUpdate = true;
    }
    if (bellPivot && !quiet && performance.now() < bellUntil) {
      bellPivot.rotation.z = Math.sin(performance.now() * 0.012) * 0.45;
    } else if (bellPivot) bellPivot.rotation.z = 0;
    if (deckView) deckView.visible = onDeck;
    if (guideBake && guideMesh && !quiet) {
      const t = performance.now() * 0.001;
      const nf = guideBake.nf;
      const f = (t / 1.07) * nf;
      const i0 = Math.floor(f) % nf;
      const i1 = (i0 + 1) % nf;
      const a = f - Math.floor(f);
      const nv3 = guideBake.nv * 3;
      const src = guideBake.positions;
      const dst = guideMesh.geometry.attributes.position.array;
      const A = i0 * nv3;
      const B = i1 * nv3;
      for (let i = 0; i < dst.length; i++) dst[i] = src[A + i] * (1 - a) + src[B + i] * a;
      guideMesh.geometry.attributes.position.needsUpdate = true;
      if (guideHat) {
        const hx = guideBake.hands[i0 * 3] * (1 - a) + guideBake.hands[i1 * 3] * a;
        const hy = guideBake.hands[i0 * 3 + 1] * (1 - a) + guideBake.hands[i1 * 3 + 1] * a;
        const hz = guideBake.hands[i0 * 3 + 2] * (1 - a) + guideBake.hands[i1 * 3 + 2] * a;
        guideHat.position.set(hx, hy - 0.05, hz + 0.12);
      }
    }
    if (washingtonGuide && !(guideBake && guideMesh)) {
      if (window.__gwFace != null) washingtonGuide.rotation.y = window.__gwFace;
      else if (session && CA.captain && interior) {
        const gx = interior.position.x + washingtonGuide.position.x;
        const gz = interior.position.z + washingtonGuide.position.z;
        washingtonGuide.rotation.y = Math.atan2(CA.captain.position.x - gx, CA.captain.position.z - gz);
      } else washingtonGuide.rotation.y = 0.5;
    }
    if (guideSea && onDeck && guideSea.userData.rest && !quiet) {
      const t = performance.now() * 0.001;
      const arr = guideSea.geometry.attributes.position.array;
      const rest = guideSea.userData.rest;
      for (let i = 0; i < rest.length; i++) {
        const x = arr[i * 3];
        const z = arr[i * 3 + 2];
        const far = Math.hypot(x, z) > 68;
        arr[i * 3 + 1] = rest[i] + (far ? 0 : Math.sin(x * 0.18 + t * 1.1) * 0.05 + Math.cos(z * 0.14 + t * 0.7) * 0.035);
      }
      guideSea.geometry.attributes.position.needsUpdate = true;
    }
    if (inside && onDeck && isleMount) {
      isleMount.labels.forEach((m) => { m.o.visible = false; });
      window.__libertyCam = {
        deck: 1,
        x: IX,
        y: DECK_Y + 1.7,
        z: IZ - 3.35,
        lx: IX,
        ly: DECK_Y - 18,
        lz: IZ - 45
      };
    }
    if (inside && spawnCamT < 1 && !onDeck) {
      if (quiet) {
        spawnCamT = 1;
      } else {
        spawnCamT = Math.min(1, spawnCamT + stepDt / 0.8);
      }
      const ease = 1 - Math.pow(1 - spawnCamT, 3);
      // Drive the ease through window.__libertyCam so v51 aimCamera applies it at render time
      // (direct camera writes were overwritten / fought), and land on the hall pose that
      // keeps the captain and mon-map in the iPad landscape frame.
      const cap = CA.captain ? CA.captain.position : null;
      const tx = cap ? cap.x : IX;
      const tz = cap ? cap.z : IZ + 9;
      const ty = cap ? cap.y : 0;
      const k = 1 - ease;
      window.__libertyCam = hallCamShot(tx, ty, tz, k);
      spawnCamShot = true;
    } else if (spawnCamShot) {
      if (window.__libertyCam && window.__libertyCam.spawn) window.__libertyCam = null;
      spawnCamShot = false;
    }
    if (inside && !onDeck) {
      const shot = window.__libertyCam;
      const explicitShot = !!(shot && shot.x != null && !shot.spawn && !shot.hall && !shot.deck);
      if (!explicitShot && spawnCamT >= 1) {
        const cap = CA.captain ? CA.captain.position : null;
        const tx = cap ? cap.x : IX;
        const tz = cap ? cap.z : IZ + 9;
        const ty = cap ? cap.y : 0;
        window.__libertyCam = hallCamShot(tx, ty, tz, 0);
      }
    }
    if (inside && window.InteriorRoom) {
      pin();
      window.InteriorRoom.soften(CA.camera, interior);
    }
    if (inside) {
      CA.scene.children.forEach((ch) => {
        if (ch === interior || ch === CA.captain || ch.isLight || ch === deckPivot || (isleMount && ch === isleMount.sea)) return;
        if (ch.userData && ch.userData.libertyKeep) return;
        if (ch.visible) ch.visible = false;
      });
    }
    if (window.LibertyInterior && window.LibertyInterior.ownsPrompt && window.LibertyInterior.ownsPrompt()) { showPrompt(""); return; }
    if (window.ArchInterior && window.ArchInterior.ownsPrompt && window.ArchInterior.ownsPrompt()) { showPrompt(""); return; }
    if (session) { showPrompt(""); return; }
    if (nearDoor()) { showPrompt("E · Enter the Washington Monument"); return; }
    const hit = nearestSpot();
    showPrompt(hit ? hit.st.label : "");
  }

  const actBtn = document.getElementById("act");
  if (actBtn) {
    actListener = (e) => {
      if (window.ArchInterior && window.ArchInterior.ownsPrompt && window.ArchInterior.ownsPrompt()) return;
      if (!nearDoor() && !nearestSpot()) return;
      e.preventDefault();
      e.stopPropagation();
      act();
    };
    if (reg && typeof reg.addEventListener === "function") reg.addEventListener(actBtn, "click", actListener, true);
    else actBtn.addEventListener("click", actListener, true);
  }
  if (reg && typeof reg.addEventListener === "function") reg.addEventListener(document, "keydown", onKey, true);
  else document.addEventListener("keydown", onKey, true);

  function startLoop() {
    if (disposed || paused || rafId) return;
    const loop = () => {
      rafId = 0;
      if (disposed || paused) return;
      try { frame(); } catch (err) {
        monErrCount += 1;
        window.__monErrCount = monErrCount;
        window.__monErr = String(err && err.message || err);
        if (typeof console !== "undefined" && console.warn) console.warn("monuments:frame", err);
      }
      if (!disposed && !paused) startLoop();
    };
    rafId = (reg && typeof reg.requestAnimationFrame === "function")
      ? reg.requestAnimationFrame(loop)
      : requestAnimationFrame(loop);
  }

  function pause() {
    paused = true;
    if (rafId) {
      if (reg && typeof reg.cancelAnimationFrame === "function") reg.cancelAnimationFrame(rafId);
      else cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function resume() {
    if (disposed) return false;
    paused = false;
    lastFrameTs = 0;
    if (interior) startLoop();
    return true;
  }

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
    reg.addEventListener(window, "pagehide", onPageHide);
    reg.addEventListener(window, "pageshow", onPageShow);
  } else if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
  }

  const renderScene = CA.renderer.render.bind(CA.renderer);
  CA.renderer.render = function (scene, camera) {
    if (inside && scene === CA.scene) sealOutdoor();
    return renderScene(scene, camera);
  };
  const prevBefore = CA.scene.onBeforeRender;
  CA.scene.onBeforeRender = function (renderer, scene, camera, target) {
    if (inside && scene === CA.scene) sealOutdoor();
    if (typeof prevBefore === "function") prevBefore.call(scene, renderer, scene, camera, target);
  };

  const boot = readyWait().then(() => Promise.all([
    texFrom("assets/textures/wood-floor-worn-diff.jpg", 4, 5),
    texFrom("assets/textures/wood-floor-worn-rough.jpg", 4, 5, true),
    texFrom("assets/textures/stone-tiles-diff.jpg", 3, 3),
    texFrom("assets/textures/metal-009-color.jpg", 2, 2),
    texFrom("assets/textures/metal-009-rough.jpg", 2, 2, true),
    texFrom("assets/textures/limestone-plaster001.jpg", 3, 3),
    Promise.all(["washington", "chair", "bench", "plant", "chandelier"].map((name) => fetch("assets/monuments/" + name + ".bin").then((r) => r.arrayBuffer())).concat([
      fetch("assets/characters/kenney-washington.bin").then((r) => r.arrayBuffer())
    ]))
  ])).then(([wood, woodRough, stone, metal, metalRough, plaster, bins]) => {
    if (disposed) return;
    propBakes = {
      washington: parseWashington(bins[0]),
      chair: parseProp(bins[1]),
      bench: parseProp(bins[2]),
      plant: parseProp(bins[3]),
      chandelier: parseProp(bins[4])
    };
    humanBake = parseProp(bins[5]);
    const warm = bakeWarmth(wood);
    buildInterior({
      wood: warm,
      woodRough: woodRough,
      stone: stone,
      metal: metal,
      metalRough: metalRough,
      plaster: plaster || stone
    });
    findDoor();
    if (!disposed && !paused) startLoop();
  });

  function partSpan(part) {
    let min = 1e9;
    let max = -1e9;
    if (!washingtonGuide) return { min: 0, max: 0 };
    washingtonGuide.updateWorldMatrix(true, true);
    const inv = washingtonGuide.matrixWorld.clone().invert();
    washingtonGuide.traverse((o) => {
      if (!o.geometry || !o.geometry.attributes || !o.userData || o.userData.part !== part) return;
      o.updateWorldMatrix(true, false);
      const e = o.matrixWorld.elements;
      const arr = o.geometry.attributes.position.array;
      for (let i = 0; i < arr.length; i += 3) {
        const x = arr[i];
        const y = arr[i + 1];
        const z = arr[i + 2];
        const wy = e[1] * x + e[5] * y + e[9] * z + e[13];
        const wx = e[0] * x + e[4] * y + e[8] * z + e[12];
        const wz = e[2] * x + e[6] * y + e[10] * z + e[14];
        const ly = inv.elements[1] * wx + inv.elements[5] * wy + inv.elements[9] * wz + inv.elements[13];
        if (ly < min) min = ly;
        if (ly > max) max = ly;
      }
    });
    return { min: min, max: max };
  }

  function guideProportions() {
    const head = partSpan("head");
    const legs = partSpan("leg");
    let min = 1e9;
    let max = -1e9;
    washingtonGuide.traverse((o) => {
      if (!o.visible || !o.geometry || !o.geometry.attributes) return;
      o.updateWorldMatrix(true, false);
      const e = o.matrixWorld.elements;
      const inv = washingtonGuide.matrixWorld.elements;
      const arr = o.geometry.attributes.position.array;
      const m = o.matrixWorld.clone();
      const invM = washingtonGuide.matrixWorld.clone().invert();
      for (let i = 1; i < arr.length; i += 3) {
        const x = e[0] * arr[i - 1] + e[4] * arr[i] + e[8] * arr[i + 1] + e[12];
        const y = e[1] * arr[i - 1] + e[5] * arr[i] + e[9] * arr[i + 1] + e[13];
        const z = e[2] * arr[i - 1] + e[6] * arr[i] + e[10] * arr[i + 1] + e[14];
        const ly = invM.elements[1] * x + invM.elements[5] * y + invM.elements[9] * z + invM.elements[13];
        if (ly < min) min = ly;
        if (ly > max) max = ly;
      }
      void m;
      void inv;
    });
    const tot = Math.max(0.001, max - min);
    const headH = head.max - head.min;
    const legH = legs.max - legs.min;
    return {
      headH: headH, legH: legH, tot: tot,
      headFrac: headH / tot, legFrac: legH / tot,
      bigHead: headH / tot > 0.2,
      stubby: legH / tot < 0.42
    };
  }

  window.Monuments = {
    ready: boot,
    PASSAGE: PASSAGE,
    QUESTIONS: QUESTIONS,
    bag: bag,
    enter: enter,
    exit: exit,
    goDeck: goDeck,
    goDown: goDown,
    goSigning: goSigning,
    goBell: goBell,
    goGuide: goGuide,
    goMap: goMap,
    openReading: openReading,
    answer: (i) => { if (session) choose(i); },
    ring: ringBell,
    inside: () => inside,
    onDeck: () => onDeck,
    door: () => doorWorld,
    exteriorHidden: exteriorHidden,
    words: () => PASSAGE.split(/\s+/).filter(Boolean).length,
    spots: spots,
    guideProportions: guideProportions,
    guideFit: guideFit,
    pause: pause,
    resume: resume,
    isReducedMotion: isReducedMotion,
    isMotionPaused: isMotionPaused,
    clampDt: clampDt,
    MAX_DT: MAX_DT,
    getDebugState: () => ({
      inside,
      onDeck,
      paused,
      pageHiddenPaused,
      disposed,
      dustTime,
      moteY0: (dustMotes && dustMotes.geometry && dustMotes.geometry.attributes && dustMotes.geometry.attributes.position && dustMotes.geometry.attributes.position.array)
        ? dustMotes.geometry.attributes.position.array[1]
        : null,
      spawnCamT,
      monErrCount
    }),
    usesCACore: () => !!core,
    dispose: dispose
  };

  function disposeMaterial(mat, seenTex) {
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

  function dispose() {
    if (disposed) return false;
    disposed = true;
    paused = true;
    pageHiddenPaused = false;
    stopSpeech();
    if (rafId) {
      if (reg && typeof reg.cancelAnimationFrame === "function") reg.cancelAnimationFrame(rafId);
      else cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (toastTimer) {
      if (reg && typeof reg.clearTimeout === "function") reg.clearTimeout(toastTimer);
      else clearTimeout(toastTimer);
      toastTimer = 0;
    }
    if (reg && typeof reg.dispose === "function") {
      reg.dispose();
      actListener = null;
    } else {
      document.removeEventListener("keydown", onKey, true);
      if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
        window.removeEventListener("pagehide", onPageHide);
        window.removeEventListener("pageshow", onPageShow);
      }
      if (actBtn && actListener) {
        actBtn.removeEventListener("click", actListener, true);
        actListener = null;
      }
    }
    if (interior) {
      if (core && typeof core.disposeObjectGpu === "function") {
        // disposeSharedChildren: true — monument owns all interior meshes and textures.
        core.disposeObjectGpu(interior, { disposeSharedChildren: true });
      } else {
        const seenMats = new Set();
        const seenTex = new Set();
        interior.traverse((o) => {
          if (o.geometry && typeof o.geometry.dispose === "function") o.geometry.dispose();
          if (Array.isArray(o.material)) {
            o.material.forEach((m) => { if (m && !seenMats.has(m)) { seenMats.add(m); disposeMaterial(m, seenTex); } });
          } else if (o.material && !seenMats.has(o.material)) {
            seenMats.add(o.material);
            disposeMaterial(o.material, seenTex);
          }
        });
      }
      if (interior.parent) interior.parent.remove(interior);
      interior = null;
    }
    dustMotes = null;
    dustBaseY = null;
    if (CA.scene) CA.scene.onBeforeRender = prevBefore || null;
    if (card && card.parentNode) card.parentNode.removeChild(card);
    if (cardStyle && cardStyle.parentNode) cardStyle.parentNode.removeChild(cardStyle);
    if (promptEl && promptEl.parentNode) promptEl.parentNode.removeChild(promptEl);
    if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl);
    card = null; cardStyle = null; promptEl = null; toastEl = null;
    return true;
  }

  function guideFit() {
    if (!washingtonGuide) return null;
    let minY = 1e9;
    let maxY = -1e9;
    let headMinY = 1e9;
    let headMaxY = -1e9;
    let headMinX = 1e9;
    let headMaxX = -1e9;
    let hatMinX = 1e9;
    let hatMaxX = -1e9;
    washingtonGuide.traverse((o) => {
      if (!o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      const arr = o.geometry.attributes.position.array;
      for (let i = 0; i < arr.length; i += 3) {
        const x = arr[i];
        const y = arr[i + 1];
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (o.name === "gw-body" && y > 1.5) {
          if (y < headMinY) headMinY = y;
          if (y > headMaxY) headMaxY = y;
          if (x < headMinX) headMinX = x;
          if (x > headMaxX) headMaxX = x;
        }
        if (y > 1.66) {
          if (x < hatMinX) hatMinX = x;
          if (x > hatMaxX) hatMaxX = x;
        }
      }
    });
    const bodyH = Math.max(0.001, maxY - minY);
    const headH = headMaxY - headMinY;
    const headW = Math.max(0.001, headMaxX - headMinX);
    const hatW = hatMaxX - hatMinX;
    return {
      headToBody: headH / bodyH,
      hatToHead: hatW / headW,
      headH: headH,
      bodyH: bodyH,
      headW: headW,
      hatW: hatW,
      variant: washingtonGuide.userData.variant
    };
  }
})();
