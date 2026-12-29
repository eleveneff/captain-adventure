/* Gateway Arch observation lobby and the Missouri canoe.
   One visit, one set of three questions. Coins, fuel, and older saves stay put.
   The outdoor arch, its 35-coin price, and the video player's 1.25x rule stay as they are. */
(function () {
  const CA = window.CaptainAdventure;
  if (!CA || !CA.scene || !CA.gfxKit) return;
  const K = CA.gfxKit;
  const AX = 16000;
  const AZ = 16000;
  const PAY_PERFECT = 20;
  const PAY_RETRY = 10;
  const CRUISE = 22.5;
  const CAM_BACK = 9;
  const CAM_UP = 4.5;
  const CAM_AHEAD = 20;
  const GUIDE = { x: -1.7, z: 0.85, yaw: 0.55 };

  const PASSAGE = [
    "The Gateway Arch rises beside the Mississippi in St. Louis, near the mouth of the Missouri. Eero Saarinen designed it. Crews started the stainless steel legs on February 12, 1963, and they fitted the last section on October 28, 1965. The finished arch is 630 feet tall and 630 feet wide. Its curve is a catenary, the curve a chain makes when it hangs from both ends. Saarinen stood that curve upright and covered it in stainless steel. The monument remembers westward expansion, the years when the United States moved west of the Mississippi.",
    "That memory has another half. Many nations already lived on this river long before 1804, and they used the water as a road. In 1804 the Corps of Discovery, led by Meriwether Lewis and William Clark, left the St. Louis area and traveled up the Missouri. Sacagawea, a Shoshone woman, joined them as an interpreter. She knew languages and country that the captains did not. The journals call the trip a voyage of discovery. That is the Corps' word. It does not mean the land was empty, and it does not make Sacagawea a prize for finding the water.",
    "The window is a painting of that older West, from about 630 feet up. The Mississippi and the Missouri meet below. Prairie, wooded bluffs, and forest line the banks. A bison herd crosses the grass. A keelboat, the kind the Corps used, sits on the water. There is no modern city in the glass. The floor stays level. The lean is in the window frames and the steel ceiling.",
    "A dock in the lobby starts a canoe on the Missouri only. The arch stays offstage. Rocks, logs, and a short run of rapids ask for a turn. A journal page and a feather may float past, and neither pays a coin. Two stops on the river ask when the arch was built, how tall and wide it is, and what a catenary means. Sacagawea waits here. The river was already a road for many nations."
  ].join(" ");

  const QUESTIONS = [
    {
      fact: "The Arch remembers westward expansion, and many nations already lived on the river. Discovery is the Corps' word.",
      question: "What is this passage mostly about?",
      choices: [
        "The Arch remembers westward expansion, and many nations already lived on the river. Discovery is the Corps' word.",
        "How to build a modern city under the Arch",
        "The rules of a steamboat race",
        "A map of the Arch's tram cars"
      ],
      answer: 0,
      explanation: "The passage is about the Arch and westward expansion, and about the nations who already lived on the river."
    },
    {
      fact: "The Arch was built from 1963 to 1965. It is 630 feet tall and 630 feet wide.",
      question: "When was the Arch built, and how tall and wide is it?",
      choices: [
        "Built from 1963 to 1965. It is 630 feet tall and 630 feet wide.",
        "Built in 1804. It is 63 feet tall.",
        "Built in 1886. It is as tall as the Statue of Liberty.",
        "Built in 1965 only. It is 630 feet tall and 63 feet wide."
      ],
      answer: 0,
      explanation: "Crews began on February 12, 1963, set the last section on October 28, 1965, and the Arch is 630 feet tall and 630 feet wide."
    },
    {
      fact: "A catenary is the curve of a hanging chain. Saarinen used that curve, in stainless steel.",
      question: "In this passage, what is a catenary?",
      choices: [
        "The curve of a hanging chain. Saarinen used that curve, in stainless steel.",
        "A kind of canoe paddle",
        "The name of a city on the Missouri",
        "A coin paid at the dock"
      ],
      answer: 0,
      explanation: "A catenary is the curve a hanging chain makes. The Arch is that curve, built in stainless steel."
    }
  ];

  const PLAQUES = [
    { t: "Eero Saarinen\ndesigned the Arch", x: -3.15, z: -4.42, ry: 0, y: 2.95 },
    { t: "Built 1963 to 1965\nFeb 12 to Oct 28", x: -1.55, z: -4.42, ry: 0, y: 2.95 },
    { t: "630 feet tall\nand 630 feet wide", x: 1.55, z: -4.42, ry: 0, y: 2.95 },
    { t: "Stainless steel skin", x: 3.15, z: -4.42, ry: 0, y: 2.95 },
    { t: "A catenary curve\nthe shape of a hanging chain", x: -7.42, z: -0.4, ry: Math.PI / 2, y: 1.7 },
    { t: "Westward expansion\nNations already lived here", x: 7.42, z: 1.4, ry: -Math.PI / 2, y: 1.7 }
  ];

  const HAZARDS = [];
  for (let i = 0; i < 12; i++) {
    HAZARDS.push({ u: 28 + i * 26, side: i % 2 ? 1.65 : -1.65, kind: i % 3 === 0 ? "log" : "rock" });
  }
  const PICKUPS = [
    { u: 70, side: 0.4, kind: "page" },
    { u: 220, side: -0.35, kind: "feather" }
  ];
  const CP = [120, 300];
  const RAPIDS = [160, 200];
  const FINISH = 360;
  const EDDIES = [
    { u: 48, side: 2.5 },
    { u: 96, side: -2.5 },
    { u: 175, side: 2.3 },
    { u: 230, side: -2.4 }
  ];
  const PORT_U = 248;
  const PORT_SPAN = 12;
  const TRUTH = "Lewis and Clark's boats were never attacked with arrows. The real flashpoints were the tense Teton (Lakota) Sioux standoff on the Missouri in Sept 1804, which ended without a fight, and the Blackfeet fight on the Two Medicine River in July 1806, on land. The Corps survived thanks to Sacagawea, the Shoshone and the Nez Perce.";

  let interior = null;
  let doorWorld = null;
  let inside = false;
  let vault = null;
  let savedExposure = null;
  let savedTone = null;
  let savedFog = null;
  let savedBg = null;
  let savedFov = null;
  let savedLights = [];
  let walkDisk = null;
  let mapsReady = null;
  let fillLight = null;
  let faceLight = null;
  let warmLights = [];
  let session = null;
  let attempt = null;
  let card = null;
  let cardStyle = null;
  let promptEl = null;
  let fadeEl = null;
  let padEl = null;
  let leaveEl = null;
  let rideEl = null;
  let rafId = 0;
  let waitRafId = 0;
  let disposed = false;
  let actListener = null;
  let speaking = false;
  let guide = null;
  let benchStops = [];
  let shadows = null;
  let made = [];
  let worldRenders = 0;
  let canoe = null;
  let humanBake = null;
  let canoeOn = false;
  let splashCount = 0;
  const held = { w: 0, z: 0, a: 0, s: 0, up: 0, down: 0, left: 0, right: 0, d: 0, e: 0 };
  if (window.CAKit && CAKit.input) CAKit.input.watch(held);
  const spots = [];

  function state() { return CA.state(); }
  function coins() { return Math.max(0, Math.floor(Number(state().score) || 0)); }
  function addCoins(n) {
    const next = coins() + n;
    if (CA.setScore) CA.setScore(next);
    else state().score = next;
    return coins();
  }
  function persist() { if (CA.save) CA.save(); }
  function isMotionPaused() {
    if (window.__videoPause) return true;
    if (window.CAReduceMotion) return true;
    if (document.body && document.body.classList && document.body.classList.contains("ca-reduce-motion")) return true;
    try {
      if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
    } catch (err) {
      if (typeof console !== "undefined" && console.warn) console.warn("arch:matchMedia", err);
    }
    return false;
  }
  function isMuted() {
    try {
      if (window.CASfx && typeof window.CASfx.muted === "function" && window.CASfx.muted()) return true;
    } catch (err) {
      if (typeof console !== "undefined" && console.warn) console.warn("arch:isMuted", err);
    }
    return false;
  }
  function stopSpeech() {
    speaking = false;
    try {
      if (window.speechSynthesis && typeof window.speechSynthesis.cancel === "function") {
        window.speechSynthesis.cancel();
      }
    } catch (err) {
      if (typeof console !== "undefined" && console.warn) console.warn("arch:stopSpeech", err);
    }
    const btn = document.getElementById("arch-read-aloud");
    if (btn) btn.textContent = "Read aloud";
  }
  function chamferBoxGeo(w, h, d, bevel) {
    const T = window.THREE;
    const b = Math.max(0.004, Math.min(bevel || 0.025, w * 0.24, h * 0.24, d * 0.24));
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
  function reduceMotion() {
    if (isMotionPaused()) return true;
    const s = state();
    return !!(s && s.reduceMotion);
  }
  function clearedFlag() {
    const s = state();
    return !!(s.v53 && s.v53.cleared && s.v53.cleared.arch);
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
    return { pos: pos, colors: colors, indices: indices };
  }
  function texFrom(url) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = img.width;
        c.height = img.height;
        c.getContext("2d").drawImage(img, 0, 0);
        const tex = new K.CanvasTex(c);
        tex.colorSpace = "srgb";
        tex.wrapS = 1000;
        tex.wrapT = 1000;
        tex.needsUpdate = true;
        resolve(tex);
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  function std(opts) { return new K.Standard(opts); }
  function track(mesh) { made.push(mesh); return mesh; }

  function add(geo, mat, x, y, z, parent, name) {
    const mesh = new K.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.name = name || "arch-prop";
    mesh.userData.packKeep = 1;
    parent.add(mesh);
    return track(mesh);
  }

  function placeInstance(mesh, i, x, y, z, sx, sy, sz, rx) {
    const a = mesh.instanceMatrix.array;
    const o = i * 16;
    const cos = rx ? Math.cos(rx) : 1;
    const sin = rx ? Math.sin(rx) : 0;
    a[o] = sx; a[o + 1] = 0; a[o + 2] = 0; a[o + 3] = 0;
    a[o + 4] = 0; a[o + 5] = sy * cos; a[o + 6] = sy * sin; a[o + 7] = 0;
    a[o + 8] = 0; a[o + 9] = -sz * sin; a[o + 10] = sz * cos; a[o + 11] = 0;
    a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
  }

  function placeYaw(mesh, i, x, y, z, sx, sy, sz, yaw) {
    const a = mesh.instanceMatrix.array;
    const o = i * 16;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    a[o] = sx * c; a[o + 1] = 0; a[o + 2] = -sx * s; a[o + 3] = 0;
    a[o + 4] = 0; a[o + 5] = sy; a[o + 6] = 0; a[o + 7] = 0;
    a[o + 8] = sz * s; a[o + 9] = 0; a[o + 10] = sz * c; a[o + 11] = 0;
    a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
  }

  function layFlat(mesh, i, x, y, z, spin, s) {
    const c = Math.cos(spin);
    const sn = Math.sin(spin);
    const a = mesh.instanceMatrix.array;
    const o = i * 16;
    a[o] = c * s; a[o + 1] = 0; a[o + 2] = -sn * s; a[o + 3] = 0;
    a[o + 4] = -sn * s; a[o + 5] = 0; a[o + 6] = -c * s; a[o + 7] = 0;
    a[o + 8] = 0; a[o + 9] = s; a[o + 10] = 0; a[o + 11] = 0;
    a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
  }

  function lathe(profile, seg) {
    const pos = [];
    const idx = [];
    const rows = profile.length;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      for (let j = 0; j < rows; j++) {
        pos.push(profile[j][0] * c, profile[j][1], profile[j][0] * s);
      }
    }
    for (let i = 0; i < seg; i++) {
      for (let j = 0; j < rows - 1; j++) {
        const a = i * rows + j;
        const b = (i + 1) * rows + j;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  function ell(rx, ry, rz) {
    const geo = new K.Sphere(1, 8, 6);
    geo.scale(rx, ry, rz);
    return geo;
  }

  function paintSteel() {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 512;
    const g = c.getContext("2d");
    g.fillStyle = "#c9d3db";
    g.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y++) {
      const n = 186 + ((y * 13) % 34);
      g.strokeStyle = "rgba(" + n + "," + (n + 6) + "," + (n + 12) + ",0.45)";
      g.beginPath();
      g.moveTo(0, y + 0.5);
      g.lineTo(512, y + 0.5);
      g.stroke();
    }
    g.fillStyle = "#8e9ba6";
    for (let x = 0; x < 512; x += 128) g.fillRect(x, 0, 3, 512);
    for (let y = 0; y < 512; y += 128) g.fillRect(0, y, 512, 3);
    g.fillStyle = "rgba(255,255,255,0.28)";
    g.fillRect(6, 6, 116, 2);
    const tex = new K.CanvasTex(c);
    tex.colorSpace = "srgb";
    tex.wrapS = 1000;
    tex.wrapT = 1000;
    tex.repeat.set(3, 2);
    tex.needsUpdate = true;
    return tex;
  }

  function paintFloor(granite) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 512;
    const g = c.getContext("2d");
    void granite;
    g.fillStyle = "#7a3a32";
    g.fillRect(0, 0, 512, 512);
    g.strokeStyle = "#5c241e";
    g.lineWidth = 10;
    g.strokeRect(16, 16, 480, 480);
    g.strokeStyle = "#e4d2a4";
    g.lineWidth = 4;
    g.strokeRect(28, 28, 456, 456);
    g.strokeStyle = "#c4a46a";
    g.lineWidth = 3;
    for (let i = -8; i <= 8; i++) {
      g.beginPath();
      g.moveTo(40, 256 + i * 28);
      g.lineTo(256, 40 + i * 28);
      g.lineTo(472, 256 + i * 28);
      g.lineTo(256, 472 + i * 28);
      g.closePath();
      g.stroke();
    }
    g.fillStyle = "rgba(90,30,24,0.18)";
    for (let y = 40; y < 470; y += 6) g.fillRect(36, y, 440, 1);
    const tex = new K.CanvasTex(c);
    tex.colorSpace = "srgb";
    tex.wrapS = 1000;
    tex.wrapT = 1000;
    tex.repeat.set(4, 3);
    const maxA = (CA.renderer && CA.renderer.capabilities && CA.renderer.capabilities.getMaxAnisotropy && CA.renderer.capabilities.getMaxAnisotropy()) || 8;
    tex.anisotropy = Math.max(8, maxA);
    tex.magFilter = 1006;
    tex.minFilter = 1008;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
  }

  function paintWest() {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 512;
    const g = c.getContext("2d");
    const sky = g.createLinearGradient(0, 0, 0, 250);
    sky.addColorStop(0, "#3c6ea8");
    sky.addColorStop(0.45, "#8eb4d4");
    sky.addColorStop(0.78, "#e7d7b4");
    sky.addColorStop(1, "#f3e6c8");
    g.fillStyle = sky;
    g.fillRect(0, 0, 1024, 512);
    function cloud(x, y, s, a) {
      g.fillStyle = "rgba(255,255,255," + a + ")";
      [[0, 0, 1, 0.42], [-0.7, 0.12, 0.62, 0.36], [0.72, 0.08, 0.7, 0.34], [0.2, -0.28, 0.55, 0.32], [-0.25, -0.16, 0.48, 0.3]].forEach((p) => {
        g.beginPath();
        g.ellipse(x + p[0] * s, y + p[1] * s, p[2] * s, p[3] * s, 0, 0, Math.PI * 2);
        g.fill();
      });
    }
    cloud(120, 48, 70, 0.55);
    cloud(300, 36, 90, 0.4);
    cloud(520, 58, 80, 0.5);
    cloud(760, 32, 100, 0.42);
    cloud(940, 64, 60, 0.35);
    cloud(180, 90, 40, 0.25);
    function ridge(y0, color, amp, phase, haze) {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, 512);
      for (let x = 0; x <= 1024; x += 6) {
        const y = y0 + Math.sin(x * 0.008 + phase) * amp + Math.sin(x * 0.021 + phase * 1.7) * amp * 0.45 + Math.sin(x * 0.05) * amp * 0.15;
        g.lineTo(x, y);
      }
      g.lineTo(1024, 512);
      g.closePath();
      g.fill();
      if (haze) {
        g.fillStyle = haze;
        g.fill();
      }
    }
    ridge(150, "#9aabba", 12, 0.4);
    ridge(178, "#7f9484", 18, 1.2);
    ridge(210, "#5f7348", 26, 2.1);
    ridge(248, "#3d5234", 20, 0.6);
    const prairie = g.createLinearGradient(0, 250, 0, 512);
    prairie.addColorStop(0, "#d7c48a");
    prairie.addColorStop(0.45, "#c6a85e");
    prairie.addColorStop(1, "#8d7340");
    g.fillStyle = prairie;
    g.fillRect(0, 250, 1024, 262);
    g.strokeStyle = "rgba(90,70,30,0.18)";
    g.lineWidth = 1;
    for (let y = 270; y < 500; y += 5) {
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= 1024; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + y) * 2);
      g.stroke();
    }
    function ribbon(pts, half, fill, lite) {
      const left = [];
      const right = [];
      for (let i = 0; i < pts.length; i++) {
        const prev = pts[Math.max(0, i - 1)];
        const next = pts[Math.min(pts.length - 1, i + 1)];
        let dx = next[0] - prev[0];
        let dy = next[1] - prev[1];
        const len = Math.hypot(dx, dy) || 1;
        dx /= len;
        dy /= len;
        const w = half[i];
        left.push([pts[i][0] - dy * w, pts[i][1] + dx * w]);
        right.push([pts[i][0] + dy * w, pts[i][1] - dx * w]);
      }
      g.fillStyle = fill;
      g.beginPath();
      g.moveTo(left[0][0], left[0][1]);
      for (let i = 1; i < left.length; i++) g.lineTo(left[i][0], left[i][1]);
      for (let i = right.length - 1; i >= 0; i--) g.lineTo(right[i][0], right[i][1]);
      g.closePath();
      g.fill();
      g.strokeStyle = lite;
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.stroke();
    }
    const miss = [[640, 30], [600, 110], [560, 200], [520, 290], [545, 380], [500, 505]];
    ribbon(miss, [48, 58, 66, 74, 82, 90], "#3e6274", "rgba(210,228,234,0.8)");
    const mo = [[-20, 240], [110, 285], [250, 320], [390, 360], [520, 395]];
    ribbon(mo, [40, 50, 58, 66, 74], "#a07c48", "rgba(230,210,160,0.8)");
    ribbon([[500, 400], [530, 450], [515, 512]], [54, 60, 66], "#5c6848", "rgba(196,206,170,0.45)");
    function grove(x, y, r, color, n) {
      g.fillStyle = color;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + 0.4;
        const rr = r * (0.55 + (i % 3) * 0.16);
        const cx = x + Math.cos(a) * r * 0.42;
        const cy = y + Math.sin(a) * r * 0.22;
        g.beginPath();
        g.moveTo(cx - rr, cy + rr * 0.15);
        g.bezierCurveTo(cx - rr * 0.8, cy - rr * 0.9, cx - rr * 0.1, cy - rr * 1.25, cx + rr * 0.05, cy - rr * 0.55);
        g.bezierCurveTo(cx + rr * 0.45, cy - rr * 1.35, cx + rr, cy - rr * 0.35, cx + rr * 0.72, cy + rr * 0.18);
        g.quadraticCurveTo(cx + rr * 0.1, cy + rr * 0.42, cx - rr, cy + rr * 0.15);
        g.fill();
      }
      g.fillStyle = "rgba(60,40,20,0.85)";
      g.fillRect(x - 2, y + r * 0.15, 4, r * 0.35);
    }
    [[80, 230, 34, "#234028", 7], [160, 214, 28, "#3d5a30", 6], [250, 236, 40, "#1d3420", 8], [700, 228, 36, "#2a4630", 7], [820, 240, 46, "#1a301c", 8], [940, 220, 30, "#3a5534", 6], [400, 248, 22, "#4a6238", 5], [640, 242, 26, "#314a2c", 6]].forEach((t) => grove(t[0], t[1], t[2], t[3], t[4]));
    [[90, 300, 22, "#6a8a48", 5], [200, 318, 18, "#7d9a52", 4], [860, 310, 24, "#688848", 5], [760, 330, 16, "#87a45c", 4]].forEach((t) => grove(t[0], t[1], t[2], t[3], t[4]));
    function bison(x, y, s, flip) {
      g.save();
      g.translate(x, y);
      if (flip) g.scale(-1, 1);
      g.fillStyle = "#4a3422";
      g.beginPath();
      g.ellipse(0, 0, 16 * s, 9 * s, 0, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.ellipse(-2 * s, -7 * s, 9 * s, 7 * s, -0.5, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.ellipse(14 * s, -1 * s, 6 * s, 5 * s, 0.3, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#ead7a4";
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(16 * s, -5 * s);
      g.quadraticCurveTo(22 * s, -11 * s, 15 * s, -7 * s);
      g.stroke();
      g.fillStyle = "#3a2818";
      [-8, -2, 6, 11].forEach((lx) => g.fillRect(lx * s, 6 * s, 2.2 * s, 7 * s));
      g.restore();
    }
    [[680, 340, 1.7, 0], [730, 358, 1.45, 0], [775, 336, 1.3, 1], [820, 368, 1.55, 0], [865, 344, 1.2, 1], [710, 392, 1.15, 1], [790, 400, 1.35, 0]].forEach((b) => bison(b[0], b[1], b[2], b[3]));
    g.save();
    g.translate(250, 330);
    g.scale(1.45, 1.45);
    g.fillStyle = "#6b4a2c";
    g.beginPath();
    g.moveTo(-34, 8);
    g.quadraticCurveTo(0, -6, 36, 6);
    g.lineTo(30, 16);
    g.quadraticCurveTo(0, 6, -28, 18);
    g.fill();
    g.fillStyle = "#efe6d2";
    g.fillRect(-2, -28, 3, 36);
    g.beginPath();
    g.moveTo(-2, -28);
    g.lineTo(-22, -6);
    g.lineTo(-2, -4);
    g.fill();
    g.fillStyle = "#8d6844";
    g.fillRect(6, -2, 16, 8);
    g.restore();
    g.fillStyle = "rgba(214,224,230,0.28)";
    g.fillRect(0, 140, 1024, 36);
    g.fillStyle = "rgba(232,236,240,0.18)";
    g.fillRect(0, 188, 1024, 28);
    const tex = new K.CanvasTex(c);
    tex.colorSpace = "srgb";
    tex.needsUpdate = true;
    function dab(x, y, r, color, a) {
      const brush = g.createRadialGradient(x, y, 0, x, y, r);
      brush.addColorStop(0, color.replace("A", a));
      brush.addColorStop(1, color.replace("A", "0"));
      g.fillStyle = brush;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 90; i++) {
      const x = (i * 97) % 1024;
      const y = 150 + (i * 53) % 280;
      dab(x, y, 28 + (i % 5) * 8, "rgba(70,90,40,A)", (0.08 + (i % 4) * 0.03).toFixed(2));
    }
    for (let i = 0; i < 40; i++) {
      dab(200 + (i * 19) % 500, 300 + (i % 6) * 18, 22, "rgba(90,120,140,A)", "0.12");
    }
    tex.userData = { painted: "west-1804", px: 1024 };
    return tex;
  }

  function plaque(text, parent, x, y, z, w, rotY, remember) {
    const lines = String(text).split("\n");
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = Math.max(160, lines.length * 72 + 48);
    const g = c.getContext("2d");
    g.fillStyle = "#f4efe4";
    g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = "#5c6b76";
    g.lineWidth = 14;
    g.strokeRect(12, 12, c.width - 24, c.height - 24);
    g.fillStyle = "#1e2830";
    g.font = "bold 40px Georgia, serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    lines.forEach((line, i) => {
      g.fillText(line, 256, c.height / 2 + (i - (lines.length - 1) / 2) * 52, 460);
    });
    const tex = new K.CanvasTex(c);
    tex.colorSpace = "srgb";
    tex.needsUpdate = true;
    const mesh = new K.Mesh(new K.Plane(w || 1.35, (w || 1.35) * (c.height / c.width)), new K.Lambert({
      map: tex,
      emissive: 0xfff3dc,
      emissiveMap: tex,
      emissiveIntensity: 0.16,
      side: 0
    }));
    mesh.position.set(x, y, z);
    mesh.name = "arch-plaque";
    mesh.userData.packKeep = 1;
    if (rotY) mesh.rotation.y = rotY;
    parent.add(mesh);
    if (remember !== false) track(mesh);
    return mesh;
  }

  function pushBox(pos, idx, cx, cy, cz, w, h, d) {
    const hx = w / 2;
    const hy = h / 2;
    const hz = d / 2;
    const base = pos.length / 3;
    const v = [
      [-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
      [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]
    ];
    v.forEach((p) => pos.push(cx + p[0], cy + p[1], cz + p[2]));
    [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]].forEach((f) => {
      idx.push(base + f[0], base + f[1], base + f[2], base + f[0], base + f[2], base + f[3]);
    });
  }

  function ceilY(x, z) {
    const along = (5.4 - z) / 10.4;
    const t = Math.max(0, Math.min(1, along));
    return 3.05 + t * t * 1.7 * (1 - (x / 7.9) * (x / 7.9) * 0.42);
  }

  function meshOf(pos, idx, uv) {
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
    if (uv) geo.setAttribute("uv", new K.Attr(new Float32Array(uv), 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  function planarUv(pos) {
    const uv = [];
    for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] * 0.18, pos[i + 1] * 0.18 + pos[i + 2] * 0.04);
    return uv;
  }

  function archHeadZ(pos, idx, cx, z, y0, halfW, rise, thick, depth) {
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a0 = Math.PI * (i / n);
      const a1 = Math.PI * ((i + 1) / n);
      const base = pos.length / 3;
      const ring = [halfW, halfW + thick];
      ring.forEach((rad, k) => {
        const lift = rise + thick * k;
        pos.push(cx + Math.cos(a0) * rad, y0 + Math.sin(a0) * lift, z);
        pos.push(cx + Math.cos(a1) * rad, y0 + Math.sin(a1) * lift, z);
        pos.push(cx + Math.cos(a1) * rad, y0 + Math.sin(a1) * lift, z + depth);
        pos.push(cx + Math.cos(a0) * rad, y0 + Math.sin(a0) * lift, z + depth);
      });
      idx.push(base, base + 1, base + 4, base + 1, base + 5, base + 4);
      idx.push(base + 3, base + 7, base + 2, base + 2, base + 7, base + 6);
    }
  }

  function archHeadX(pos, idx, cz, x, y0, halfW, rise, thick, depth) {
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a0 = Math.PI * (i / n);
      const a1 = Math.PI * ((i + 1) / n);
      const base = pos.length / 3;
      [0, 1].forEach((k) => {
        const rad = halfW + thick * k;
        const lift = rise + thick * k;
        pos.push(x, y0 + Math.sin(a0) * lift, cz + Math.cos(a0) * rad);
        pos.push(x, y0 + Math.sin(a1) * lift, cz + Math.cos(a1) * rad);
        pos.push(x + depth, y0 + Math.sin(a1) * lift, cz + Math.cos(a1) * rad);
        pos.push(x + depth, y0 + Math.sin(a0) * lift, cz + Math.cos(a0) * rad);
      });
      idx.push(base, base + 1, base + 4, base + 1, base + 5, base + 4);
      idx.push(base + 3, base + 7, base + 2, base + 2, base + 7, base + 6);
    }
  }

  function shellMesh(mat, ribMat) {
    const pos = [];
    const idx = [];
    const segX = 22;
    const segZ = 16;
    const cols = segX + 1;
    for (let j = 0; j <= segZ; j++) {
      const z = 5.55 - (10.9 * j) / segZ;
      for (let i = 0; i <= segX; i++) {
        const x = -7.85 + (15.7 * i) / segX;
        pos.push(x, ceilY(x, z), z);
      }
    }
    for (let j = 0; j < segZ; j++) {
      for (let i = 0; i < segX; i++) {
        const a = j * cols + i;
        idx.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols);
      }
    }
    function wall(x0, z0, x1, z1, y0, y1) {
      pushBox(pos, idx, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0) || 0.08, Math.max(0.08, y1 - y0), Math.abs(z1 - z0) || 0.08);
    }
    wall(-7.9, 5.46, -1.15, 5.7, 0, 5.35);
    wall(1.15, 5.46, 7.9, 5.7, 0, 5.35);
    wall(-1.15, 5.46, 1.15, 5.7, 2.85, 5.35);
    archHeadZ(pos, idx, 0, 5.46, 2.05, 1.15, 0.72, 0.14, 0.24);
    wall(7.58, -5.35, 7.88, 3.05, 0, 5.35);
    wall(7.58, 4.65, 7.88, 5.5, 0, 5.35);
    wall(7.58, 3.05, 7.88, 4.65, 2.75, 5.35);
    archHeadX(pos, idx, 3.85, 7.58, 2.0, 0.8, 0.62, 0.12, 0.28);
    wall(-7.88, -5.35, -7.58, 5.5, 0, 5.35);
    const bays = [];
    for (let i = 0; i < 8; i++) bays.push(-5.6 + i * 1.6);
    bays.forEach((cx) => {
      const hw = 0.7;
      const zFace = -4.58;
      const zBack = -5.9;
      const sill = 0.9;
      const head = 2.46;
      const t = 0.1;
      const depth = zFace - zBack;
      pushBox(pos, idx, cx - hw - t * 0.5, (sill + head) / 2, (zFace + zBack) / 2, t, head - sill, depth);
      pushBox(pos, idx, cx + hw + t * 0.5, (sill + head) / 2, (zFace + zBack) / 2, t, head - sill, depth);
      pushBox(pos, idx, cx, head + 0.07, (zFace + zBack) / 2, hw * 2 + t * 2, 0.14, depth);
      pushBox(pos, idx, cx, 0.76, -4.22, hw * 2 + 0.36, 0.22, 1.25);
      if (Math.abs(cx + 0.8) > 0.2) {
        pushBox(pos, idx, cx, (sill + head) / 2, zFace + 0.02, 0.025, head - sill - 0.08, 0.04);
      }
    });
    pushBox(pos, idx, 0, 0.38, -4.66, 14.8, 0.76, 0.24);
    pushBox(pos, idx, 0, 3.7, -4.66, 14.8, 2.5, 0.24);
    pushBox(pos, idx, -6.95, 2.3, -4.9, 1.5, 4.6, 0.55);
    pushBox(pos, idx, 6.95, 2.3, -4.9, 1.5, 4.6, 0.55);
    add(meshOf(pos, idx, planarUv(pos)), mat, 0, 0, 0, interior, "arch-shell");

    const rpos = [];
    const ridx = [];
    for (let r = 0; r < 6; r++) {
      const x = -6.1 + r * 2.44;
      const steps = 16;
      for (let j = 0; j < steps; j++) {
        const z0 = 5.1 - (10.1 * j) / steps;
        const z1 = 5.1 - (10.1 * (j + 1)) / steps;
        const y0 = ceilY(x, z0) - 0.02;
        const y1 = ceilY(x, z1) - 0.02;
        pushBox(rpos, ridx, x, (y0 + y1) / 2 - 0.08, (z0 + z1) / 2, 0.14, 0.16, Math.abs(z1 - z0) + 0.02);
      }
    }
    for (let r = 1; r < 7; r++) {
      const z = 4.8 - r * 1.35;
      pushBox(rpos, ridx, 0, ceilY(0, z) - 0.14, z, 14.2, 0.1, 0.12);
    }
    add(meshOf(rpos, ridx), ribMat, 0, 0, 0, interior, "arch-ribs");

    const fpos = [];
    const fidx = [];
    PLAQUES.forEach((p) => {
      const w = 1.02;
      const h = 0.58;
      const y = p.y || 1.7;
      if (Math.abs(p.ry) > 1) pushBox(fpos, fidx, p.x, y, p.z, 0.05, h + 0.1, w + 0.1);
      else pushBox(fpos, fidx, p.x, y, p.z - 0.03, w + 0.1, h + 0.1, 0.04);
    });
    add(meshOf(fpos, fidx), new K.Lambert({ color: 0x8d6a32, emissive: 0x4a3414, emissiveIntensity: 0.22 }), 0, 0, 0, interior, "arch-frames");
    const dark = new K.Lambert({ color: 0x1a242c, emissive: 0x101820, emissiveIntensity: 0.25, side: 2 });
    add(new K.Plane(2.15, 2.15), dark, 0, 1.12, 5.82, interior, "arch-exit-dark");
    const dockPane = add(new K.Plane(1.35, 2.0), new K.Lambert({ color: 0x6d8f78, emissive: 0x244034, emissiveIntensity: 0.4, side: 2 }), 7.98, 1.08, 3.85, interior, "arch-dock-dark");
    dockPane.rotation.y = -Math.PI / 2;
  }

  function headGeo(r) {
    const g = new K.Sphere(r, 22, 16);
    const h = g.attributes.position;
    for (let i = 0; i < h.count; i++) {
      let x = h.getX(i);
      let y = h.getY(i);
      let z = h.getZ(i);
      const b = y / r;
      if (b < 0) {
        const m = Math.pow(-b, 1.15);
        x *= 1 + 0.14 * m;
        z *= z > 0 ? 1 + 0.05 * m : 1 - 0.08 * m;
        y *= 1.04;
      }
      if (z > 0) {
        const nx = Math.exp(-(x * x) / (r * r * 0.045));
        const ny = Math.exp(-Math.pow((y + 0.015) / r, 2) / 0.11);
        z += nx * ny * r * 0.26;
      }
      h.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    return g;
  }

  function limb(topR, botR, len, seg) {
    const p = [];
    for (let m = 0; m <= 5; m++) {
      const a = -Math.PI / 2 + (m / 5) * (Math.PI / 2);
      p.push([Math.cos(a) * botR, -len + Math.sin(a) * botR]);
    }
    for (let m = 1; m <= 5; m++) {
      const a = (m / 5) * (Math.PI / 2);
      p.push([Math.cos(a) * topR, Math.sin(a) * topR]);
    }
    return lathe(p, seg || 10);
  }

  function bakeRoot(root) {
    root.updateWorldMatrix(true, true);
    const inv = root.matrixWorld.clone().invert();
    const pos = [];
    const col = [];
    const idx = [];
    const maps = [];
    root.traverse((o) => {
      if (!o.isMesh || !o.visible || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      const mat = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!mat || mat.transparent || mat.opacity < 0.9) return;
      if (mat.side === 1) return;
      if (mat.map) { maps.push(o); return; }
      const src = o.geometry.attributes.position;
      const vcol = o.geometry.attributes.color;
      const raw = mat.color ? [mat.color.r, mat.color.g, mat.color.b] : [1, 1, 1];
      const lum = raw[0] * 0.2 + raw[1] * 0.7 + raw[2] * 0.1;
      const lift = lum < 0.22 ? 0.34 / Math.max(lum, 0.04) : 1;
      const tint = [Math.min(1, raw[0] * lift), Math.min(1, raw[1] * lift), Math.min(1, raw[2] * lift)];
      const index = o.geometry.index ? o.geometry.index.array : null;
      const copies = o.isInstancedMesh ? o.count : 1;
      o.updateWorldMatrix(true, false);
      for (let n = 0; n < copies; n++) {
        let rel = inv.clone().multiply(o.matrixWorld);
        if (o.isInstancedMesh) {
          const inst = o.matrixWorld.clone().identity();
          inst.fromArray(o.instanceMatrix.array.slice(n * 16, n * 16 + 16));
          rel = rel.multiply(inst);
        }
        const e = rel.elements;
        const base = pos.length / 3;
        for (let i = 0; i < src.count; i++) {
          const x = src.getX(i);
          const y = src.getY(i);
          const z = src.getZ(i);
          pos.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
          const r = vcol ? vcol.getX(i) * tint[0] : tint[0];
          const g = vcol ? vcol.getY(i) * tint[1] : tint[1];
          const b = vcol ? vcol.getZ(i) * tint[2] : tint[2];
          col.push(r, g, b);
        }
        const nTri = index ? index.length / 3 : src.count / 3;
        for (let t = 0; t < nTri; t++) {
          const ia = index ? index[t * 3] : t * 3;
          const ib = index ? index[t * 3 + 1] : t * 3 + 1;
          const ic = index ? index[t * 3 + 2] : t * 3 + 2;
          idx.push(base + ia, base + ib, base + ic);
        }
      }
    });
    const group = new K.Group();
    if (pos.length) {
      const geo = new K.Geo();
      geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
      geo.setAttribute("color", new K.Attr(new Float32Array(col), 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mesh = new K.Mesh(geo, new K.Basic({ vertexColors: true, side: 2 }));
      mesh.name = "arch-bake";
      group.add(mesh);
    }
    maps.forEach((o) => {
      const src = o.geometry.attributes.position;
      const geo = o.geometry.clone();
      const dst = geo.attributes.position;
      const rel = inv.clone().multiply(o.matrixWorld);
      const e = rel.elements;
      for (let i = 0; i < src.count; i++) {
        const x = src.getX(i);
        const y = src.getY(i);
        const z = src.getZ(i);
        dst.setXYZ(i, e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      }
      geo.computeVertexNormals();
      const face = new K.Mesh(geo, new K.Basic({ map: o.material.map, color: 0xffffff, side: 2 }));
      face.name = "arch-bake-face";
      group.add(face);
    });
    return group;
  }

  function fitHeight(group, target) {
    let min = 1e9;
    let max = -1e9;
    group.traverse((o) => {
      if (!o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i += 3) {
        const y = p.getY(i);
        if (y < min) min = y;
        if (y > max) max = y;
      }
    });
    const h = Math.max(0.001, max - min);
    group.scale.setScalar(target / h);
    group.position.y = -min * (target / h);
    return group;
  }

  function buildPlains(host, opts) {
    opts = opts || {};
    const archer = opts.role === "archer";
    const skin = new K.Lambert({ color: 0xc68642, emissive: 0x8a5a30, emissiveIntensity: 0.32 });
    const hair = new K.Lambert({ color: 0x2a160c, emissive: 0x140a06, emissiveIntensity: 0.22 });
    const hide = new K.Lambert({ color: archer ? 0xb8895a : 0xc4a06a, emissive: 0x6a4a28, emissiveIntensity: 0.16 });
    const fringeMat = new K.Lambert({ color: archer ? 0x8a6840 : 0xa8844c, emissive: 0x5a4020, emissiveIntensity: 0.12 });
    const beadMat = new K.Lambert({ color: 0x1e4d8a, emissive: 0x0e2848, emissiveIntensity: 0.25 });
    const whiteBead = new K.Lambert({ color: 0xf4efe4, emissive: 0x8a8070, emissiveIntensity: 0.15 });
    const white = new K.Lambert({ color: 0xf7f4ee });
    const pupil = new K.Lambert({ color: 0x1a120c });
    const lip = new K.Lambert({ color: 0x7a4a3c, emissive: 0x3a2420, emissiveIntensity: 0.12 });
    const moc = new K.Lambert({ color: 0x6b4228, emissive: 0x3a2414, emissiveIntensity: 0.14 });
    const legMat = archer ? hide : skin;
    const legL = add(lathe([[0.075, 0.02], [0.086, 0.28], [0.09, 0.55], [0.08, 0.86]], 10), legMat, -0.09, 0, 0, host, "arch-leg");
    const legR = add(lathe([[0.075, 0.02], [0.086, 0.28], [0.09, 0.55], [0.08, 0.86]], 10), legMat, 0.09, 0, 0, host, "arch-leg");
    legL.userData.part = "leg";
    legR.userData.part = "leg";
    add(ell(0.075, 0.04, 0.13), moc, -0.09, 0.045, 0.06, host, "arch-foot");
    add(ell(0.075, 0.04, 0.13), moc, 0.09, 0.045, 0.06, host, "arch-foot");
    const dress = archer
      ? [[0.18, 0.78], [0.26, 0.92], [0.24, 1.12], [0.16, 1.28]]
      : [[0.2, 0.5], [0.34, 0.72], [0.32, 0.98], [0.22, 1.16], [0.16, 1.28]];
    add(lathe(dress, 14), hide, 0, 0, 0, host, "arch-dress");
    const fringePos = [];
    const fringeIdx = [];
    const fringeN = archer ? 16 : 22;
    const fringeY = archer ? 0.72 : 0.4;
    for (let i = 0; i < fringeN; i++) {
      const a = (i / fringeN) * Math.PI * 2;
      pushBox(fringePos, fringeIdx, Math.cos(a) * (archer ? 0.24 : 0.2), fringeY, Math.sin(a) * 0.12, 0.012, archer ? 0.14 : 0.16, 0.012);
    }
    add(meshOf(fringePos, fringeIdx), fringeMat, 0, 0, 0, host, "arch-fringe");
    const beadN = archer ? 8 : 14;
    const beads = new K.Instanced(new K.Sphere(0.014, 6, 5), beadMat, beadN);
    beads.name = "arch-beads";
    beads.userData.packKeep = 1;
    host.add(beads);
    track(beads);
    const beadArc = archer ? 8 : 10;
    for (let i = 0; i < beadArc; i++) {
      const a = -0.9 + (i / Math.max(1, beadArc - 1)) * 1.8;
      placeInstance(beads, i, Math.sin(a) * (archer ? 0.1 : 0.15), archer ? 1.26 : 1.22, 0.1 + Math.cos(a) * 0.04, 1, 1, 1, 0);
    }
    if (!archer) {
      for (let i = 0; i < 4; i++) placeInstance(beads, 10 + i, (i - 1.5) * 0.035, 1.05 - i * 0.04, 0.16, 1, 1, 1, 0);
    }
    beads.instanceMatrix.needsUpdate = true;
    if (!archer) {
      const whites = new K.Instanced(new K.Sphere(0.012, 6, 5), whiteBead, 8);
      whites.name = "arch-beads-w";
      whites.userData.packKeep = 1;
      host.add(whites);
      track(whites);
      for (let i = 0; i < 8; i++) {
        const a = -0.7 + (i / 7) * 1.4;
        placeInstance(whites, i, Math.sin(a) * 0.13, 1.2, 0.11, 1, 1, 1, 0);
      }
      whites.instanceMatrix.needsUpdate = true;
    }
    add(lathe([[0.055, 1.22], [0.05, 1.34], [0.046, 1.42]], 8), skin, 0, 0, 0.02, host, "arch-neck");
    function hangArm(side) {
      const shoulder = new K.Group();
      shoulder.position.set(side * 0.18, 1.3, archer ? 0.06 : 0.02);
      shoulder.rotation.z = side * (archer ? 0.12 : 0.28);
      shoulder.rotation.x = archer ? (side > 0 ? -0.85 : -1.2) : 0.12;
      host.add(shoulder);
      add(limb(0.05, 0.042, 0.26, 8), skin, 0, -0.02, 0, shoulder, "arch-arm");
      const elbow = new K.Group();
      elbow.position.set(side * 0.02, -0.28, 0.02);
      elbow.rotation.z = side * (archer ? -0.15 : -0.4);
      elbow.rotation.x = archer ? -0.35 : 0;
      shoulder.add(elbow);
      add(limb(0.04, 0.034, 0.24, 8), skin, 0, -0.02, 0, elbow, "arch-arm");
      const hand = new K.Group();
      hand.position.set(0, -0.28, 0.02);
      elbow.add(hand);
      add(ell(0.034, 0.02, 0.026), skin, 0, 0, 0.01, hand, "arch-hand");
      for (let f = 0; f < 3; f++) add(ell(0.008, 0.018, 0.008), skin, (f - 1) * 0.014, -0.028, 0.012, hand, "arch-finger");
      const cuff = [];
      const cidx = [];
      for (let i = 0; i < 5; i++) pushBox(cuff, cidx, (i - 2) * 0.012, -0.02, 0.02, 0.008, 0.06, 0.008);
      add(meshOf(cuff, cidx), fringeMat, 0, 0, 0, hand, "arch-cuff");
      if (archer && side > 0) {
        const bow = new K.Mesh(new K.Torus(0.52, 0.018, 6, 18, Math.PI), new K.Basic({ color: 0x6a3e1c }));
        bow.rotation.z = Math.PI / 2;
        bow.rotation.y = 0.15;
        bow.position.set(0.02, 0.08, 0.04);
        hand.add(bow);
        const string = new K.Mesh(new K.Box(0.006, 1.02, 0.006), new K.Basic({ color: 0xf0e2c0 }));
        bow.add(string);
      }
    }
    hangArm(-1);
    hangArm(1);
    const head = add(headGeo(0.115), skin, 0, 1.58, 0.02, host, "arch-head");
    head.userData.part = "head";
    add(ell(0.02, 0.032, 0.028), skin, 0, 1.575, 0.145, host, "arch-nose");
    add(ell(0.016, 0.012, 0.014), skin, -0.1, 1.56, 0.02, host, "arch-ear");
    add(ell(0.016, 0.012, 0.014), skin, 0.1, 1.56, 0.02, host, "arch-ear");
    const eyes = new K.Instanced(new K.Sphere(0.02, 8, 6), white, 2);
    eyes.name = "arch-eye";
    eyes.userData.packKeep = 1;
    host.add(eyes);
    track(eyes);
    placeInstance(eyes, 0, -0.04, 1.618, 0.125, 1, 0.62, 0.45, 0);
    placeInstance(eyes, 1, 0.04, 1.618, 0.125, 1, 0.62, 0.45, 0);
    eyes.instanceMatrix.needsUpdate = true;
    const pupils = new K.Instanced(new K.Sphere(0.008, 6, 5), pupil, 2);
    pupils.name = "arch-pupil";
    pupils.userData.packKeep = 1;
    host.add(pupils);
    track(pupils);
    placeInstance(pupils, 0, -0.04, 1.616, 0.142, 1, 1.1, 0.6, 0);
    placeInstance(pupils, 1, 0.04, 1.616, 0.142, 1, 1.1, 0.6, 0);
    pupils.instanceMatrix.needsUpdate = true;
    add(ell(0.032, 0.009, 0.012), hair, -0.04, archer ? 1.668 : 1.655, 0.12, host, "arch-brow");
    add(ell(0.032, 0.009, 0.012), hair, 0.04, archer ? 1.668 : 1.655, 0.12, host, "arch-brow");
    add(ell(archer ? 0.046 : 0.042, archer ? 0.009 : 0.011, 0.014), lip, 0, archer ? 1.518 : 1.508, 0.132, host, "arch-mouth");
    add(ell(0.12, 0.05, 0.11), hair, 0, 1.68, -0.02, host, "arch-hair");
    const braidN = archer ? 1 : 2;
    for (let b = 0; b < braidN; b++) {
      const x = archer ? -0.09 : (b === 0 ? -0.07 : 0.07);
      add(lathe([[0.024, 0], [0.03, 0.2], [0.022, 0.46], [0.014, 0.7]], 7), hair, x, 0.82, -0.28, host, "arch-braid");
      add(ell(0.014, 0.014, 0.014), beadMat, x, 0.8, -0.28, host, "arch-tie");
    }
    if (archer) {
      const feather = new K.Mesh(lathe([[0.004, 0], [0.02, 0.08], [0.012, 0.22], [0.004, 0.34]], 5), new K.Basic({ color: 0xf4efe4 }));
      feather.position.set(0.1, 1.62, -0.04);
      feather.rotation.z = -0.35;
      feather.rotation.x = 0.4;
      host.add(feather);
      track(feather);
    }
    if (!archer) {
      add(ell(0.1, 0.16, 0.035), hide, 0, 1.12, -0.2, host, "arch-board");
      add(ell(0.055, 0.06, 0.04), skin, 0, 1.18, -0.23, host, "arch-baby");
      add(lathe([[0.07, 1.05], [0.09, 1.12], [0.07, 1.2]], 8), fringeMat, 0, 0, -0.2, host, "arch-board-wrap");
    }
  }

  function buildGuide(parent) {
    const skin = new K.Lambert({ color: 0xc68642, emissive: 0x8a5a30, emissiveIntensity: 0.32 });
    const hair = new K.Lambert({ color: 0x2a160c, emissive: 0x140a06, emissiveIntensity: 0.22 });
    const hide = new K.Lambert({ color: 0xc4a06a, emissive: 0x6a4a28, emissiveIntensity: 0.16 });
    const fringeMat = new K.Lambert({ color: 0xa8844c, emissive: 0x5a4020, emissiveIntensity: 0.12 });
    const beadMat = new K.Lambert({ color: 0x1e4d8a, emissive: 0x0e2848, emissiveIntensity: 0.25 });
    const whiteBead = new K.Lambert({ color: 0xf4efe4, emissive: 0x8a8070, emissiveIntensity: 0.15 });
    const white = new K.Lambert({ color: 0xf7f4ee });
    const pupil = new K.Lambert({ color: 0x1a120c });
    const lip = new K.Lambert({ color: 0x7a4a3c, emissive: 0x3a2420, emissiveIntensity: 0.12 });
    const moc = new K.Lambert({ color: 0x6b4228, emissive: 0x3a2414, emissiveIntensity: 0.14 });
    guide = new K.Group();
    guide.name = "arch-figure";
    guide.position.set(GUIDE.x, 0, GUIDE.z);
    guide.userData.packKeep = 1;
    parent.add(guide);
    if (humanBake) {
      const geo = new K.Geo();
      const faceCol = humanBake.colors.slice();
      const facePos = humanBake.pos;
      const hideInk = [148 / 255, 102 / 255, 56 / 255];
      const skinInk = [140 / 255, 87 / 255, 51 / 255];
      const buckskin = [0xa8 / 255, 0x7a / 255, 0x4f / 255];
      const warmSkin = [0xc9 / 255, 0x95 / 255, 0x6e / 255];
      const nearInk = (i, rgb) => Math.abs(faceCol[i] - rgb[0]) < 0.02 && Math.abs(faceCol[i + 1] - rgb[1]) < 0.02 && Math.abs(faceCol[i + 2] - rgb[2]) < 0.02;
      for (let i = 0; i < facePos.length; i += 3) {
        if (nearInk(i, hideInk)) {
          faceCol[i] = buckskin[0];
          faceCol[i + 1] = buckskin[1];
          faceCol[i + 2] = buckskin[2];
        } else if (nearInk(i, skinInk)) {
          faceCol[i] = warmSkin[0];
          faceCol[i + 1] = warmSkin[1];
          faceCol[i + 2] = warmSkin[2];
        }
      }
      geo.setAttribute("position", new K.Attr(humanBake.pos.slice(), 3));
      geo.setAttribute("color", new K.Attr(faceCol, 3));
      geo.setIndex(Array.from(humanBake.indices));
      geo.computeVertexNormals();
      const painted = geo.attributes.color;
      const placed = geo.attributes.position;
      for (let v = 0; v < placed.count; v++) {
        const y = placed.getY(v);
        const x = Math.abs(placed.getX(v));
        if (y > 1.45) painted.setXYZ(v, warmSkin[0], warmSkin[1], warmSkin[2]);
        else if (y >= 0.48 && y <= 1.4 && x < 0.2) painted.setXYZ(v, buckskin[0], buckskin[1], buckskin[2]);
      }
      painted.needsUpdate = true;
      const bodyMat = new K.Lambert({ color: 0xffffff, side: 2 });
      bodyMat.vertexColors = true;
      add(geo, bodyMat, 0, 0, 0, guide, "arch-body");
      const leg = add(lathe([[0.08, 0], [0.09, 0.9]], 6), skin, 0, 0, 0, guide, "arch-leg");
      leg.visible = false;
      const head = add(ell(0.11, 0.12, 0.1), skin, 0, 1.6, 0.02, guide, "arch-head");
      head.visible = false;
      const skinTone = new K.Basic({ color: 0xc4845a });
      add(ell(0.118, 0.13, 0.115), skinTone, 0, 1.58, 0.03, guide, "arch-face");
      add(ell(0.016, 0.026, 0.028), skinTone, 0, 1.55, 0.2, guide, "arch-nose");
      add(ell(0.02, 0.012, 0.01), white, -0.032, 1.57, 0.185, guide, "arch-eye");
      add(ell(0.02, 0.012, 0.01), white, 0.032, 1.57, 0.185, guide, "arch-eye");
      add(ell(0.008, 0.008, 0.006), pupil, -0.032, 1.568, 0.194, guide, "arch-pupil");
      add(ell(0.008, 0.008, 0.006), pupil, 0.032, 1.568, 0.194, guide, "arch-pupil");
      add(ell(0.026, 0.007, 0.008), hair, -0.032, 1.608, 0.205, guide, "arch-brow");
      add(ell(0.026, 0.007, 0.008), hair, 0.032, 1.608, 0.205, guide, "arch-brow");
      add(ell(0.03, 0.008, 0.01), lip, 0, 1.48, 0.205, guide, "arch-mouth");
      const hairCap = new K.Basic({ color: 0x1a100c });
      add(ell(0.125, 0.07, 0.1), hairCap, 0, 1.69, 0.02, guide, "arch-hair");
      add(new K.Box(0.014, 0.09, 0.14), skinTone, 0, 1.7, 0.05, guide, "arch-part");
      function taperedBraid(side) {
        const pos = [];
        const idx = [];
        const rings = 7;
        const seg = 6;
        for (let i = 0; i <= rings; i++) {
          const t = i / rings;
          const y = 1.6 - t * 0.62;
          const x = side * (0.1 + t * 0.01);
          const z = 0.02 + t * 0.12;
          const rad = 0.032 * (1 - t * 0.62);
          for (let k = 0; k < seg; k++) {
            const a = (k / seg) * Math.PI * 2;
            pos.push(x + Math.cos(a) * rad, y, z + Math.sin(a) * rad);
          }
        }
        for (let i = 0; i < rings; i++) {
          for (let k = 0; k < seg; k++) {
            const a = i * seg + k;
            const b = i * seg + ((k + 1) % seg);
            const c = a + seg;
            const d = b + seg;
            idx.push(a, c, b, b, c, d);
          }
        }
        return meshOf(pos, idx);
      }
      add(taperedBraid(-1), hairCap, 0, 0, 0, guide, "arch-braid");
      add(taperedBraid(1), hairCap, 0, 0, 0, guide, "arch-braid");
      add(lathe([[0.17, 0.5], [0.21, 0.72], [0.2, 1.02], [0.17, 1.3]], 12), new K.Basic({ color: 0x8a5a32, side: 2 }), 0, 0, 0, guide, "arch-dress");
      const darkFringe = new K.Basic({ color: 0x6a4530 });
      const fringePos = [];
      const fringeIdx = [];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        pushBox(fringePos, fringeIdx, Math.cos(a) * 0.22, 0.4, Math.sin(a) * 0.13, 0.016, 0.18, 0.016);
      }
      [-1, 1].forEach((side) => {
        for (let i = 0; i < 3; i++) pushBox(fringePos, fringeIdx, side * 0.24, 0.66, -0.04 + i * 0.03, 0.014, 0.12, 0.014);
      });
      add(meshOf(fringePos, fringeIdx), darkFringe, 0, 0, 0, guide, "arch-fringe");
      const beads = new K.Instanced(new K.Sphere(0.018, 6, 5), beadMat, 8);
      beads.name = "arch-beads";
      beads.userData.packKeep = 1;
      guide.add(beads);
      track(beads);
      for (let i = 0; i < 8; i++) {
        const a = -0.8 + (i / 7) * 1.6;
        placeInstance(beads, i, Math.sin(a) * 0.07, 1.34, 0.14, 1, 1, 1, 0);
      }
      beads.instanceMatrix.needsUpdate = true;
      return;
    }
    buildPlains(guide);
  }

  function buildLobby() {
    disposeLobby();
    interior = new K.Group();
    interior.name = "arch-interior";
    interior.position.set(AX, 0, AZ);
    interior.visible = false;
    interior.userData.packKeep = 1;
    interior.userData.archKeep = 1;
    CA.scene.add(interior);
    const floorMat = new K.Lambert({ map: paintFloor(mapsReady), color: 0xffffff });
    add(new K.Box(16.2, 0.1, 12.2), floorMat, 0, 0.05, 0, interior, "arch-floor");
    const steel = new K.Lambert({ map: paintSteel(), color: 0xfff3e8, emissive: 0x8d98a2, emissiveIntensity: 0.16, side: 2 });
    const ribMat = new K.Lambert({ color: 0xe7eef3, emissive: 0xc5d0d8, emissiveIntensity: 0.35, side: 2 });
    shellMesh(steel, ribMat);
    const west = paintWest();
    const cardMesh = add(new K.Plane(15.2, 2.85), new K.Lambert({ map: west }), 0, 1.62, -6.32, interior, "arch-window");
    cardMesh.userData.hero = "window";
    const glass = add(new K.Plane(13.2, 1.7), new K.Lambert({ color: 0xd5e4f0, transparent: true, opacity: 0.16, depthWrite: false, side: 2 }), 0, 1.68, -5.15, interior, "arch-glass");
    glass.userData.occlude = "skip";
    const wood = new K.Lambert({ color: 0x6d4c32, emissive: 0x3a2816, emissiveIntensity: 0.12 });
    const brass = new K.Lambert({ color: 0xc6a15a, emissive: 0x6a4e22, emissiveIntensity: 0.3 });
    add(chamferBoxGeo(2.35, 0.46, 0.68, 0.028), wood, 1.25, 0.23, 0.55, interior, "arch-kiosk");
    add(chamferBoxGeo(2.48, 0.08, 0.78, 0.018), brass, 1.25, 0.50, 0.55, interior, "arch-kiosk");
    const screen = add(new K.Plane(0.46, 0.3), new K.Lambert({ color: 0x102030, emissive: 0x1a4068, emissiveIntensity: 0.65 }), 1.25, 0.36, 0.91, interior, "arch-screen");
    screen.rotation.x = -0.35;
    plaque("Watch a video", interior, 1.25, 0.16, 0.92, 0.72, 0);
    const archMini = [];
    const archIdx = [];
    const nArc = 32;
    const span = 2.15;
    const archH = 1.78;
    const kCat = 2.4;
    const coshK = Math.cosh(kCat);
    const ringPts = [];
    for (let i = 0; i <= nArc; i++) {
      const u = (i / nArc) * 2 - 1;
      const x = u * (span * 0.5);
      const y = archH * (1 - (Math.cosh(kCat * u) - 1) / (coshK - 1));
      const dy = -archH * (kCat * Math.sinh(kCat * u)) / (coshK - 1);
      const dx = span * 0.5;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const thick = 0.075 - 0.025 * (1 - Math.abs(u));
      const depth = 0.09 - 0.025 * (1 - Math.abs(u));
      const base = archMini.length / 3;
      archMini.push(
        x - nx * thick, y - ny * thick, -depth,
        x + nx * thick, y + ny * thick, -depth,
        x + nx * thick, y + ny * thick,  depth,
        x - nx * thick, y - ny * thick,  depth
      );
      ringPts.push(base);
    }
    for (let i = 0; i < nArc; i++) {
      const a = ringPts[i], b = ringPts[i + 1];
      for (let sIdx = 0; sIdx < 4; sIdx++) {
        const sNext = (sIdx + 1) % 4;
        archIdx.push(a + sIdx, b + sIdx, b + sNext, a + sIdx, b + sNext, a + sNext);
      }
    }
    add(meshOf(archMini, archIdx), steel, 1.25, 0.54, 0.55, interior, "arch-model");
    const compassGroup = new K.Group();
    compassGroup.name = "arch-compass";
    compassGroup.position.set(-1.95, 0.125, 1.65);
    const compassBrass = brass.clone();
    compassBrass.polygonOffset = true;
    compassBrass.polygonOffsetFactor = -2;
    compassBrass.polygonOffsetUnits = -2;
    const compassRing = new K.Mesh(new K.Ring(0.72, 0.88, 24), compassBrass);
    compassRing.rotation.x = -Math.PI / 2;
    compassRing.renderOrder = 2;
    compassGroup.add(compassRing);
    const compassDisc = new K.Mesh(new K.Circle(0.72, 24), new K.Lambert({ color: 0x26384d, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    compassDisc.rotation.x = -Math.PI / 2;
    compassDisc.position.y = -0.004;
    compassDisc.renderOrder = 1;
    compassGroup.add(compassDisc);
    const compassN = new K.Mesh(chamferBoxGeo(0.14, 0.024, 0.68, 0.005), new K.Lambert({ color: 0xd6453a }));
    compassN.position.set(0, 0.012, -0.34);
    compassN.renderOrder = 3;
    compassGroup.add(compassN);
    const compassEW = new K.Mesh(chamferBoxGeo(1.24, 0.02, 0.09, 0.004), compassBrass);
    compassEW.position.set(0, 0.01, 0);
    compassEW.renderOrder = 3;
    compassGroup.add(compassEW);
    const compassS = new K.Mesh(chamferBoxGeo(0.11, 0.02, 0.62, 0.004), compassBrass);
    compassS.position.set(0, 0.01, 0.31);
    compassS.renderOrder = 3;
    compassGroup.add(compassS);
    interior.add(compassGroup);
    track(compassRing); track(compassDisc); track(compassN); track(compassEW); track(compassS);
    const benchGeoP = [];
    const benchIdx = [];
    pushBox(benchGeoP, benchIdx, 0, 0.42, 0, 1.35, 0.08, 0.42);
    pushBox(benchGeoP, benchIdx, 0, 0.72, -0.16, 1.35, 0.5, 0.08);
    [-0.55, 0.55].forEach((x) => {
      pushBox(benchGeoP, benchIdx, x, 0.22, 0.12, 0.08, 0.36, 0.08);
      pushBox(benchGeoP, benchIdx, x, 0.22, -0.12, 0.08, 0.36, 0.08);
    });
    const bench = new K.Instanced(meshOf(benchGeoP, benchIdx), wood, 4);
    bench.name = "arch-bench";
    bench.userData.packKeep = 1;
    interior.add(bench);
    track(bench);
    placeInstance(bench, 0, -2.55, 0, -1.55, 1, 1, 1, 0);
    placeInstance(bench, 1, 3.15, 0, -2.35, 1, 1, 1, 0);
    placeInstance(bench, 2, -6.35, 0, 0.6, 1, 1, 1, 0);
    placeInstance(bench, 3, 6.35, 0, 1.5, 1, 1, 1, 0);
    bench.instanceMatrix.needsUpdate = true;
    [[-2.55, -1.55], [3.15, -2.35], [-6.35, 0.6], [6.35, 1.5]].forEach((p) => {
      if (!CA.obstacles) return;
      const stop = { x: AX + p[0], z: AZ + p[1], r: 0.85, archBench: 1 };
      CA.obstacles.push(stop);
      benchStops.push(stop);
    });
    PLAQUES.forEach((p) => plaque(p.t, interior, p.x, p.y || 1.7, p.z, 0.92, p.ry));
    plaque("Gateway Arch", interior, 0, 3.15, -4.48, 1.7, 0);
    plaque("E · Read the passage", interior, -3.4, 1.15, 2.4, 1.05, 0);
    plaque("E · Take the canoe\nThe Missouri only", interior, 6.95, 1.55, 3.85, 1.15, -Math.PI / 2);
    plaque("E · Toboggan\nLewis and Clark", interior, -6.95, 1.55, 3.85, 1.15, Math.PI / 2);
    plaque("E · Go back down", interior, 0, 1.55, 5.15, 1.15, Math.PI);
    buildGuide(interior);
    guide.userData.hero = "guide";
    shadows = new K.Instanced(new K.Circle(0.48, 14), new K.Basic({ color: 0x1a1c1e, transparent: true, opacity: 0.38, depthWrite: false }), 2);
    shadows.name = "arch-shadow";
    shadows.userData.packKeep = 1;
    shadows.userData.occlude = "skip";
    interior.add(shadows);
    track(shadows);
    placeInstance(shadows, 0, GUIDE.x, 0.12, GUIDE.z, 1, 1, 1, -Math.PI / 2);
    placeInstance(shadows, 1, 0, 0.12, 2.2, 1, 1, 1, -Math.PI / 2);
    shadows.instanceMatrix.needsUpdate = true;
    const sconces = new K.Instanced(new K.Sphere(0.08, 8, 6), new K.Lambert({ color: 0xffe1b0, emissive: 0xffc27a, emissiveIntensity: 0.8 }), 6);
    sconces.name = "arch-sconce";
    sconces.userData.packKeep = 1;
    interior.add(sconces);
    track(sconces);
    [[-6.8, 2.3, -1.2], [-6.8, 2.3, 2.2], [6.8, 2.3, -1.2], [6.8, 2.3, 2.4], [-2.4, 2.7, -4.2], [2.4, 2.7, -4.2]].forEach((p, i) => {
      placeInstance(sconces, i, p[0], p[1], p[2], 1, 1.2, 0.7, 0);
    });
    sconces.instanceMatrix.needsUpdate = true;
    fillLight = new K.PointLight(0xfff1dc, 0, 24);
    fillLight.position.set(0, 3.5, 0.4);
    fillLight.name = "arch-fill";
    interior.add(fillLight);
    faceLight = new K.PointLight(0xfff6ea, 0, 7);
    faceLight.position.set(GUIDE.x + 0.8, 1.75, GUIDE.z + 1.3);
    faceLight.name = "arch-face";
    interior.add(faceLight);
    warmLights = [
      [2.2, 2.4, 0.6],
      [-2.2, 2.6, -2.4],
      [0, 3.2, -3.6]
    ].map((p, i) => {
      const lamp = new K.PointLight(0xffe0b8, 0, 9);
      lamp.position.set(p[0], p[1], p[2]);
      lamp.name = "arch-warm";
      interior.add(lamp);
      return lamp;
    });
    spots.length = 0;
    spots.push({ id: "read", x: AX, z: AZ + 2.15, label: "E · Read the passage" });
    spots.push({ id: "kiosk_clue", x: AX + 1.25, z: AZ + 1.35, label: "E · Inspect the Arch model" });
    spots.push({ id: "window_clue", x: AX, z: AZ - 3.6, label: "E · Look out the West window" });
    spots.push({ id: "compass_clue", x: AX - 1.95, z: AZ + 1.65, label: "E · Inspect the compass rose" });
    spots.push({ id: "dock", x: AX + 5.7, z: AZ + 4.3, label: "E · Take the canoe" });
    spots.push({ id: "sled", x: AX - 5.7, z: AZ + 4.3, label: "E · Lewis and Clark toboggan" });
    spots.push({ id: "out", x: AX, z: AZ + 5.15, label: "E · Go back down" });
  }

  function disposeTree(obj, seenG, seenM, seenT) {
    if (!obj) return;
    const mapKeys = ["map", "normalMap", "roughnessMap", "metalnessMap", "emissiveMap", "bumpMap", "aoMap", "alphaMap"];
    const dropMat = (mat) => {
      if (!mat || seenM.has(mat)) return;
      seenM.add(mat);
      mapKeys.forEach((k) => {
        const t = mat[k];
        if (t && !seenT.has(t) && t.dispose) { seenT.add(t); t.dispose(); }
      });
      if (mat.dispose) mat.dispose();
    };
    const visit = (o) => {
      if (o.geometry && !seenG.has(o.geometry) && o.geometry.dispose) {
        seenG.add(o.geometry);
        o.geometry.dispose();
      }
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach(dropMat);
        else dropMat(o.material);
      }
    };
    if (obj.traverse) obj.traverse(visit);
    else visit(obj);
  }
  function disposeLobby() {
    const seenG = new Set(), seenM = new Set(), seenT = new Set();
    made.forEach((mesh) => disposeTree(mesh, seenG, seenM, seenT));
    made = [];
    if (interior) {
      disposeTree(interior, seenG, seenM, seenT);
      if (interior.parent) interior.parent.remove(interior);
    }
    interior = null;
    guide = null;
    if (CA.obstacles) {
      benchStops.forEach((stop) => {
        const i = CA.obstacles.indexOf(stop);
        if (i >= 0) CA.obstacles.splice(i, 1);
      });
    }
    benchStops = [];
    shadows = null;
    fillLight = null;
    faceLight = null;
    warmLights = [];
    disposeCanoe(seenG, seenM, seenT);
  }
  function disposeCanoe(seenG, seenM, seenT) {
    if (!canoe) return;
    const gSet = seenG || new Set();
    const mSet = seenM || new Set();
    const tSet = seenT || new Set();
    if (canoe.scene) {
      disposeTree(canoe.scene, gSet, mSet, tSet);
      if (canoe.scene.parent) canoe.scene.parent.remove(canoe.scene);
    }
    if (canoe.flow && canoe.flow.dispose && !tSet.has(canoe.flow)) {
      tSet.add(canoe.flow);
      canoe.flow.dispose();
    }
    if (canoe.waterMat && canoe.waterMat.dispose && !mSet.has(canoe.waterMat)) {
      mSet.add(canoe.waterMat);
      canoe.waterMat.dispose();
    }
    canoe.alive = false;
    canoe.flow = null;
    canoe.waterMat = null;
    canoe.rippleTime = null;
    canoe.rapidsUniform = null;
    canoe.speedUniform = null;
    canoe.arrow2 = null;
    canoe.splashRing = null;
    canoe.clearTargets = null;
    canoe.runner = null;
    canoe.feel = null;
    canoe.sfx = null;
    canoe = null;
  }

  function findArch() {
    let mesh = null;
    CA.scene.traverse((o) => {
      if (!mesh && o.userData && o.userData.monumentId === "arch") mesh = o;
    });
    return mesh;
  }

  function findDoor() {
    if (doorWorld) return doorWorld;
    const mesh = findArch();
    if (!mesh) return null;
    mesh.updateWorldMatrix(true, true);
    const left = new K.Vector3(-3.89, 0.05, 0);
    const right = new K.Vector3(3.89, 0.05, 0);
    mesh.localToWorld(left);
    mesh.localToWorld(right);
    const south = left.z >= right.z ? left : right;
    const center = new K.Vector3();
    mesh.getWorldPosition(center);
    let ox = south.x - center.x;
    let oz = south.z - center.z;
    const ol = Math.hypot(ox, oz) || 1;
    ox /= ol;
    oz /= ol;
    const at = new K.Vector3(south.x + ox * 2.5 - oz * 1.35, south.y, south.z + oz * 2.5 + ox * 1.35);
    const local = at.clone();
    mesh.worldToLocal(local);
    const group = new K.Group();
    group.name = "arch-door";
    group.position.copy(local);
    group.userData.packKeep = 1;
    mesh.add(group);
    const wood = new K.Lambert({ color: 0x6d4c2f });
    const postL = new K.Mesh(new K.Box(0.12, 1.4, 0.12), wood);
    postL.position.set(-0.42, 0.7, 0);
    const postR = new K.Mesh(new K.Box(0.12, 1.4, 0.12), wood);
    postR.position.set(0.42, 0.7, 0);
    [postL, postR].forEach((m) => { m.userData.packKeep = 1; group.add(m); });
    const sign = plaque("Gateway Arch\nE · Go up", group, 0, 0.95, 0.02, 0.95, 0, false);
    sign.userData.packKeep = 1;
    group.updateWorldMatrix(true, true);
    const p = new K.Vector3();
    group.getWorldPosition(p);
    doorWorld = { x: p.x, y: p.y, z: p.z, mesh: mesh, group: group };
    return doorWorld;
  }

  function sealOutdoor() {
    const kids = CA.scene.children.slice();
    for (let i = 0; i < kids.length; i++) {
      const ch = kids[i];
      if (ch === interior || ch === CA.captain || ch.isLight) continue;
      if (ch.userData && ch.userData.archKeep) continue;
      if (!vault) {
        vault = new K.Group();
        vault.name = "arch-vault";
      }
      vault.add(ch);
    }
  }

  function hideWorld() {
    savedFog = CA.scene.fog;
    savedBg = CA.scene.background || null;
    CA.scene.fog = null;
    CA.scene.background = new K.Color(0xc5d7e4);
    sealOutdoor();
    if (interior) interior.visible = true;
    savedLights = [];
    CA.scene.children.forEach((o) => {
      if (!o.isLight) return;
      savedLights.push({ o: o, i: o.intensity });
      o.intensity = o.intensity * 0.35;
    });
    if (interior && !interior.getObjectByName("arch-p4-hemi") && window.THREE && window.THREE.HemisphereLight) {
      const p4Hemi = new window.THREE.HemisphereLight(0xfff3dc, 0xd8c3a5, 0);
      p4Hemi.name = "arch-p4-hemi";
      interior.add(p4Hemi);
    }
    if (interior && !interior.getObjectByName("arch-p4-key") && window.THREE && window.THREE.DirectionalLight) {
      const p4Key = new window.THREE.DirectionalLight(0xffe7c4, 0);
      p4Key.position.set(7, 13, 8);
      p4Key.name = "arch-p4-key";
      p4Key.target.position.set(0, 0, 0); // room-local center = world (AX, 0, AZ)
      interior.add(p4Key);
      interior.add(p4Key.target);
    }
    if (interior) {
      const p4Hemi = interior.getObjectByName("arch-p4-hemi");
      if (p4Hemi) p4Hemi.intensity = 0.85;
      const p4Key = interior.getObjectByName("arch-p4-key");
      if (p4Key) p4Key.intensity = 0.95;
    }
    if (CA.renderer) {
      savedExposure = CA.renderer.toneMappingExposure;
      savedTone = CA.renderer.toneMapping;
      CA.renderer.toneMapping = 4;
      CA.renderer.toneMappingExposure = 1.12;
      if ("outputColorSpace" in CA.renderer) CA.renderer.outputColorSpace = "srgb";
    }
    if (CA.camera) {
      savedFov = CA.camera.fov;
      CA.camera.fov = 55;
      if (CA.camera.updateProjectionMatrix) CA.camera.updateProjectionMatrix();
    }
    if (fillLight) fillLight.intensity = 2.1;
    if (faceLight) faceLight.intensity = 1.35;
    warmLights.forEach((lamp) => { lamp.intensity = 1.55; });
  }

  function showWorld() {
    if (vault) {
      vault.children.slice().forEach((ch) => CA.scene.add(ch));
      vault = null;
    }
    CA.scene.fog = savedFog;
    savedFog = null;
    CA.scene.background = savedBg;
    savedBg = null;
    if (interior) {
      const p4Hemi = interior.getObjectByName("arch-p4-hemi");
      if (p4Hemi) p4Hemi.intensity = 0;
      const p4Key = interior.getObjectByName("arch-p4-key");
      if (p4Key) p4Key.intensity = 0;
      if (window.InteriorRoom && window.InteriorRoom.restoreMeshes) window.InteriorRoom.restoreMeshes(interior);
      interior.visible = false;
    }
    savedLights.forEach((s) => { s.o.intensity = s.i; });
    savedLights = [];
    if (savedExposure != null && CA.renderer) {
      CA.renderer.toneMappingExposure = savedExposure;
      if (savedTone != null) CA.renderer.toneMapping = savedTone;
    }
    savedExposure = null;
    savedTone = null;
    if (CA.camera && savedFov != null) {
      CA.camera.fov = savedFov;
      if (CA.camera.updateProjectionMatrix) CA.camera.updateProjectionMatrix();
      savedFov = null;
    }
    if (fillLight) fillLight.intensity = 0;
    if (faceLight) faceLight.intensity = 0;
    warmLights.forEach((lamp) => { lamp.intensity = 0; });
  }

  function ensureDisk() {
    if (walkDisk) return;
    walkDisk = { x: AX, z: AZ, r: 30 };
    if (CA.walkCircles) CA.walkCircles.push(walkDisk);
  }
  function dropDisk() {
    if (!walkDisk || !CA.walkCircles) return;
    const i = CA.walkCircles.indexOf(walkDisk);
    if (i >= 0) CA.walkCircles.splice(i, 1);
    walkDisk = null;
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

  function fadeElNode() {
    if (fadeEl) return fadeEl;
    fadeEl = document.createElement("div");
    fadeEl.id = "arch-fade";
    fadeEl.style.cssText = "position:fixed;inset:0;background:#121416;opacity:0;z-index:50;pointer-events:none";
    document.body.appendChild(fadeEl);
    return fadeEl;
  }
  let fadeRaf = 0;
  function fadeThrough(swap) {
    if (fadeRaf) { cancelAnimationFrame(fadeRaf); fadeRaf = 0; }
    const el = fadeElNode();
    el.dataset.ms = "500";
    el.dataset.sparkle = "0";
    el.style.transition = "none";
    el.style.opacity = "1";
    swap();
    fadeRaf = requestAnimationFrame(() => {
      fadeRaf = 0;
      el.style.transition = "opacity 0.5s linear";
      el.style.opacity = "0";
    });
  }

  function pin() {
    if (!inside || !window.InteriorRoom) return;
    window.InteriorRoom.hold({
      minX: AX - 7.4, maxX: AX + 7.6, minZ: AZ - 5.6, maxZ: AZ + 6.2, floor: 0, ceil: 7, margin: 0.55
    });
  }

  function enter() {
    if (inside || !doorWorld || !doorWorld.mesh.visible) return false;
    if (!interior) buildLobby();
    fadeThrough(() => {
      hideWorld();
      ensureDisk();
      inside = true;
      if (CA.setCam) CA.setCam(1.25, 1.95, 4.7);
      stand(AX - 0.35, 0, AZ + 0.85, Math.PI - 0.18);
      pin();
    });
    return true;
  }
  function exit() {
    if (!inside || !doorWorld) return false;
    if (canoeOn) stopCanoe(false);
    showPrompt("");
    const back = doorWorld;
    if (attempt && !attempt.paid && !clearedFlag()) attempt = null;
    fadeThrough(() => {
      inside = false;
      if (window.InteriorRoom) { window.InteriorRoom.rest(); if (window.InteriorRoom.stopHoldTimer) window.InteriorRoom.stopHoldTimer(); }
      dropDisk();
      showWorld();
      closeCard();
      showPrompt("");
      disposeLobby();
      if (window.CAV8) window.CAV8.onExit();
      if (CA.setCam) CA.setCam(0, 7.4, 10);
      stand(back.x, back.y, back.z + 1.2, 0);
    });
    return true;
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }
  function ensureCard() {
    if (card) return;
    card = document.createElement("div");
    card.id = "arch-card";
    card.style.cssText = "display:none;position:fixed;left:50%;top:3vh;transform:translateX(-50%);width:min(640px,92vw);max-height:70vh;overflow:auto;background:#f7f1e6;color:#2b2118;border:4px solid #12306a;border-radius:18px;padding:16px 18px;z-index:40;font:18px/1.35 Trebuchet MS,system-ui,sans-serif;box-shadow:0 12px 0 rgba(18,48,106,.18)";
    cardStyle = document.createElement("style");
    cardStyle.textContent = "#arch-pass{max-height:26vh;overflow-y:auto;padding-right:8px;margin:8px 0 12px}#arch-card button{display:block;width:100%;min-height:96px;margin:10px 0;padding:16px 18px;border-radius:18px;border:4px solid #12306a;background:#fff;color:#10243f;text-align:left;font:900 22px/1.25 Trebuchet MS,system-ui,sans-serif;box-shadow:0 6px 0 rgba(18,48,106,.28)}#arch-card button:disabled{opacity:.5;cursor:not-allowed}#arch-card .arch-next{width:auto;min-height:88px;background:#12306a;color:#fff;border-color:#0c2248}#arch-card .arch-actions{display:flex;gap:10px;flex-wrap:wrap;align-items:center}#arch-card .arch-read{width:auto;min-height:88px;background:#efe3cb;color:#10243f;border-color:#12306a}#arch-prompt{position:fixed;left:50%;bottom:150px;transform:translateX(-50%);background:rgba(16,36,63,.92);color:#fff;padding:12px 18px;border-radius:18px;border:4px solid #1a1028;z-index:6;font:800 22px/1.2 Trebuchet MS,system-ui,sans-serif;display:none}#arch-pad{position:fixed;left:0;right:0;bottom:0;z-index:32;display:none;pointer-events:none}#arch-pad button{pointer-events:auto;width:148px;height:128px;border-radius:22px;border:4px solid #1a1028;background:rgba(255,255,255,.96);color:#102033;font:900 26px/1.05 Trebuchet MS,system-ui,sans-serif;box-shadow:0 8px 0 rgba(0,0,0,.35)}#arch-pad .arch-left{position:fixed;left:16px;bottom:16px;display:grid;grid-template-columns:148px;grid-template-rows:128px 128px;gap:14px}#arch-pad .arch-right{position:fixed;right:16px;bottom:36px;display:flex;gap:14px}#arch-leave{position:fixed;top:14px;right:14px;z-index:33;display:none;min-width:160px;min-height:88px;border-radius:22px;border:4px solid #1a1028;background:rgba(255,255,255,.96);font:900 22px Trebuchet MS,system-ui,sans-serif;box-shadow:0 8px 0 rgba(0,0,0,.35)}";
    document.head.appendChild(cardStyle);
    document.body.appendChild(card);
    promptEl = document.createElement("div");
    promptEl.id = "arch-prompt";
    document.body.appendChild(promptEl);
    padEl = document.createElement("div");
    const pad = padEl;
    pad.id = "arch-pad";
    pad.innerHTML = '<div class="arch-left"><button type="button" data-k="w">Forward</button><button type="button" data-k="z">Back</button></div><button type="button" data-k="e" id="arch-duck" style="position:fixed;left:50%;bottom:24px;transform:translateX(-50%);width:180px;height:128px">Duck</button><div class="arch-right"><button type="button" data-k="a">Left</button><button type="button" data-k="s">Right</button></div>';
    document.body.appendChild(pad);
    pad.querySelectorAll("button").forEach((btn) => {
      const k = btn.getAttribute("data-k");
      if (k === "e") {
        btn.addEventListener("pointerdown", (e) => { e.preventDefault(); canoeAction(); });
        return;
      }
      const down = (e) => { e.preventDefault(); held[k] = 1; if (btn.setPointerCapture && e.pointerId != null) { try { btn.setPointerCapture(e.pointerId); } catch (_) {} } };
      const up = (e) => { e.preventDefault(); held[k] = 0; };
      btn.addEventListener("pointerdown", down);
      btn.addEventListener("pointerup", up);
      btn.addEventListener("pointercancel", up);
      btn.addEventListener("lostpointercapture", up);
      btn.addEventListener("pointerleave", up);
    });
    leaveEl = document.createElement("button");
    const leave = leaveEl;
    leave.id = "arch-leave";
    leave.type = "button";
    leave.textContent = "Leave";
    leave.onclick = () => stopCanoe(true);
    document.body.appendChild(leave);
  }
  function ensureRideHud() {
    if (document.getElementById("arch-ride")) return;
    rideEl = document.createElement("div");
    const el = rideEl;
    el.id = "arch-ride";
    el.style.cssText = "display:none;position:fixed;left:16px;top:14px;z-index:34;max-width:70vw;background:rgba(16,36,63,.92);color:#fff;padding:10px 14px;border-radius:16px;border:4px solid #1a1028;font:800 20px/1.3 Trebuchet MS,system-ui,sans-serif";
    document.body.appendChild(el);
  }
  function showPad(on) {
    ensureCard();
    ensureRideHud();
    const pad = document.getElementById("arch-pad");
    pad.style.display = on ? "block" : "none";
    pad.querySelectorAll("button").forEach((b) => {
      b.style.setProperty("width", "148px", "important");
      b.style.setProperty("height", "128px", "important");
      b.style.setProperty("display", on ? "inline-block" : "none", "important");
    });
    const leave = document.getElementById("arch-leave");
    leave.style.setProperty("display", on ? "block" : "none", "important");
    leave.style.setProperty("min-height", "88px", "important");
    leave.style.setProperty("min-width", "160px", "important");
  }
  function showPrompt(text) {
    ensureCard();
    const act = document.getElementById("act");
    if (!text || session || canoeOn) {
      promptEl.style.display = "none";
      if (act && act.dataset.arch) {
        act.style.removeProperty("display");
        delete act.dataset.arch;
      }
      return;
    }
    promptEl.style.display = text === "door" ? "none" : "block";
    promptEl.textContent = text === "door" ? "" : text;
    if (act) {
      act.dataset.arch = "1";
      act.style.setProperty("display", "block", "important");
      act.textContent = "E";
    }
  }

  function ensureAttempt() {
    if (!attempt || attempt.paid) attempt = { first: [null, null, null], done: [false, false, false], paid: false };
    return attempt;
  }
  function openClue(title, body) {
    ensureCard();
    card.style.display = "block";
    card.innerHTML = `<div style="font-weight:800">${esc(title)}</div><p>${esc(body)}</p><button type="button" id="arch-close">Close</button>`;
    document.getElementById("arch-close").onclick = closeCard;
  }
  function openReading() {
    ensureCard();
    stopSpeech();
    const a = ensureAttempt();
    if (a.done[0]) {
      card.style.display = "block";
      card.innerHTML = `<div style="font-weight:800">Sacagawea</div><p>The river was already a road for many nations. The dock has the canoe.</p><button type="button" id="arch-close">Close</button>`;
      document.getElementById("arch-close").onclick = closeCard;
      return;
    }
    session = { phase: "read", i: 0, where: "lobby" };
    const hasSynth = !!(window.speechSynthesis && window.SpeechSynthesisUtterance);
    const mutedNow = isMuted();
    const readDisabled = !hasSynth || mutedNow;
    const readLabel = mutedNow ? "Read aloud (Muted)" : "Read aloud";
    card.style.display = "block";
    card.innerHTML = `<div style="font-weight:800">Sacagawea, guide</div><p>A Shoshone woman and an interpreter. Many nations already lived on the river.</p><div id="arch-pass">${esc(PASSAGE)}</div><div class="arch-actions"><button type="button" class="arch-next" id="arch-go">Questions</button><button type="button" class="arch-read" id="arch-read-aloud"${readDisabled ? " disabled" : ""}>${readLabel}</button><button type="button" id="arch-close" style="width:auto;min-height:88px">Close</button></div>`;
    document.getElementById("arch-go").onclick = () => { stopSpeech(); session.phase = "ask"; renderQ(); };
    const readBtn = document.getElementById("arch-read-aloud");
    if (readBtn && !readDisabled) {
      readBtn.onclick = () => {
        if (speaking) { stopSpeech(); return; }
        if (isMuted()) { stopSpeech(); readBtn.disabled = true; readBtn.textContent = "Read aloud (Muted)"; return; }
        try {
          const u = new window.SpeechSynthesisUtterance(PASSAGE);
          u.onend = () => { speaking = false; const b = document.getElementById("arch-read-aloud"); if (b) b.textContent = "Read aloud"; };
          u.onerror = () => { speaking = false; const b = document.getElementById("arch-read-aloud"); if (b) b.textContent = "Read aloud"; };
          speaking = true;
          readBtn.textContent = "Stop reading";
          window.speechSynthesis.cancel();
          window.speechSynthesis.speak(u);
        } catch (err) {
          stopSpeech();
          if (typeof console !== "undefined" && console.warn) console.warn("arch:readAloud", err);
        }
      };
    }
    document.getElementById("arch-close").onclick = closeCard;
  }
  function openCheckpoint(index) {
    ensureCard();
    ensureAttempt();
    session = { phase: "ask", i: index, where: "canoe" };
    if (canoe) canoe.paused = true;
    renderQ();
  }
  function practiceFor(item) {
    return {
      question: "Practice, for 0 coins. Which choice matches the fact?",
      choices: [item.explanation, "The keelboat sailed east to the Atlantic coast", "The expedition finished in a single afternoon", "No maps or journals were kept on the trip"],
      answer: 0
    };
  }
  function renderQ() {
    const item = QUESTIONS[session.i];
    const shown = session.phase === "practice" ? item.practice : item;
    const title = session.phase === "practice" ? "Practice · 0 coins" : (session.phase === "teach" ? "Let's learn it" : (session.where === "canoe" ? "On the Missouri" : "Gateway Arch"));
    if (session.phase === "teach") {
      card.style.display = "block";
      card.innerHTML = `<div style="font-weight:800">${title}</div><p>A miss is a lesson. The canoe stays where it stopped. Coins do not change.</p><p><b>Fact.</b> ${esc(item.fact)}</p><p>${esc(item.explanation)}</p><button type="button" class="arch-next" id="arch-prac">Practice</button>`;
      document.getElementById("arch-prac").onclick = () => { session.phase = "practice"; renderQ(); };
      return;
    }
    const order = shown.choices.map((_, i) => i);
    for (let k = order.length - 1; k > 0; k--) {
      const r = Math.floor(Math.random() * (k + 1));
      const tmp = order[k]; order[k] = order[r]; order[r] = tmp;
    }
    const buttons = order.map((origIdx) => `<button type="button" data-i="${origIdx}">${esc(shown.choices[origIdx])}</button>`).join("");
    const lead = session.i === 0 && session.phase === "ask" ? `<div id="arch-pass">${esc(PASSAGE)}</div>` : `<p>${esc(item.fact)}</p>`;
    card.style.display = "block";
    card.innerHTML = `<div style="font-weight:800">${title}</div>${lead}<p style="font-weight:700">${esc(shown.question)}</p>${buttons}<button type="button" id="arch-close">Close</button>`;
    card.querySelectorAll("button[data-i]").forEach((btn) => {
      btn.onclick = () => choose(Number(btn.getAttribute("data-i")));
    });
    document.getElementById("arch-close").onclick = () => {
      if (session && session.where === "canoe" && canoe) canoe.paused = false;
      closeCard();
    };
  }
  function choose(pick) {
    const item = QUESTIONS[session.i];
    const a = ensureAttempt();
    if (session.phase === "practice") {
      session.phase = "ask";
      a.first[session.i] = false;
      renderQ();
      return;
    }
    if (pick !== item.answer) {
      a.first[session.i] = false;
      session.phase = "teach";
      item.practice = practiceFor(item);
      if (session.where === "canoe" && canoe) canoe.drag = 3;
      renderQ();
      return;
    }
    if (a.first[session.i] !== false) a.first[session.i] = true;
    a.done[session.i] = true;
    const i = session.i;
    if (i === 0) {
      session = null;
      card.innerHTML = `<div style="font-weight:800">Sacagawea</div><p>The river was already a road for many nations. The dock plaque will take you onto the Missouri. This step did not pay.</p><button type="button" id="arch-close">To the lobby</button>`;
      document.getElementById("arch-close").onclick = closeCard;
      return;
    }
    if (i === 1) {
      session = null;
      if (canoe) canoe.paused = false;
      closeCard();
      return;
    }
    finishSet();
  }
  function finishSet() {
    const a = ensureAttempt();
    const perfect = a.first.length === 3 && a.first.every(Boolean);
    const firstRound = !clearedFlag();
    let gain = 0;
    if (firstRound) {
      gain = perfect ? PAY_PERFECT : PAY_RETRY;
      addCoins(gain);
      const s = state();
      if (!s.v53 || typeof s.v53 !== "object" || Array.isArray(s.v53)) s.v53 = {};
      const v = s.v53;
      v.ver = 1;
      if (!v.stamps || typeof v.stamps !== "object") v.stamps = {};
      if (!v.cleared || typeof v.cleared !== "object") v.cleared = {};
      if (!v.boat) v.boat = "";
      v.cleared.arch = 1;
      v.stamps.arch = 1;
      v.canoeMaster = 1;
      a.paid = true;
      persist();
    } else {
      gain = 0;
      a.paid = true;
    }
    const paid = firstRound ? " +" + gain + " coins. Your passport has a stamp." : " Replay pays 0 coins. You can practice the lesson again.";
    card.style.display = "block";
    const stamp = firstRound ? `<div class="ca-passport-stamp" role="img" aria-label="Passport stamped">PASSPORT STAMPED</div>` : "";
    card.innerHTML = `<div style="font-weight:800">Lesson complete</div>${stamp}<p>${perfect ? "A perfect first try." : "Round complete."}${paid}</p><button type="button" id="arch-done">Back to the dock</button>`;
    document.getElementById("arch-done").onclick = () => {
      closeCard();
      stopCanoe(true);
    };
    session = null;
    if (canoe) canoe.paused = true;
  }
  function closeCard() {
    stopSpeech();
    session = null;
    if (card) {
      card.style.display = "none";
      card.style.maxHeight = "70vh";
      card.style.overflow = "auto";
      card.style.top = "3vh";
      card.style.flexDirection = "";
    }
  }

  function nearestSpot() {
    if (!inside || canoeOn || !CA.captain) return null;
    const p = CA.captain.position;
    let best = null;
    spots.forEach((st) => {
      if (st.id === "dock" && !(attempt && attempt.done[0])) return;
      const d = Math.hypot(p.x - st.x, p.z - st.z);
      if (d > 3.2) return;
      if (!best || d < best.d) best = { st: st, d: d };
    });
    return best;
  }
  function nearDoor() {
    if (inside || !doorWorld || !doorWorld.mesh.visible || !CA.captain || CA.mode !== "walk") return false;
    const p = CA.captain.position;
    return Math.hypot(p.x - doorWorld.x, p.z - doorWorld.z) < 3.4;
  }
  function ownsPrompt() {
    return inside || canoeOn || nearDoor();
  }
  function act() {
    if (session) return;
    if (!inside && nearDoor()) return enter();
    const hit = nearestSpot();
    if (!hit) return;
    if (hit.st.id === "read") return openReading();
    if (hit.st.id === "kiosk_clue") return openClue("Stainless-Steel Arch Model", "Eero Saarinen designed the Gateway Arch as a weighted catenary curve—630 feet tall and 630 feet wide—clad in stainless steel.");
    if (hit.st.id === "window_clue") return openClue("Westward Panorama (1804–1806)", "From St. Louis near the confluence of the Missouri and Mississippi rivers, Lewis and Clark launched the Corps of Discovery toward the Pacific.");
    if (hit.st.id === "compass_clue") return openClue("Explorer's Compass Rose", "Westward expeditions navigated by compass bearings, river bends, and celestial sightings—marking St. Louis as the Gateway to the West.");
    if (hit.st.id === "dock") return openTierSelect();
    if (hit.st.id === "sled" && window.CAV82 && window.CAV82.startToboggan) return window.CAV82.startToboggan();
    if (hit.st.id === "out") return exit();
  }
  function onKey(e) {
    if (canoeOn) {
      if ((e.code === "KeyE" || e.key === "e" || e.key === "E") && e.type === "keydown" && !e.repeat) {
        canoeAction();
        e.preventDefault();
        return;
      }
      const map = { KeyW: "w", KeyZ: "z", KeyA: "a", KeyS: "s", ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", KeyD: "d" };
      const k = map[e.code];
      if (!k) return;
      if (e.code === "KeyD") held.d = e.type === "keydown" ? 1 : 0;
      else held[k] = e.type === "keydown" ? 1 : 0;
      e.preventDefault();
      return;
    }
    if (e.type !== "keydown") return;
    if (e.key === "Escape" && (session || speaking)) {
      closeCard();
      return;
    }
    if (e.code !== "KeyE" && e.key !== "e" && e.key !== "E") return;
    if (!ownsPrompt() || session) return;
    e.preventDefault();
    e.stopPropagation();
    act();
  }

  function riverFrame(u) {
    const x = Math.sin(u * 0.012) * 16;
    const z = u;
    const x2 = Math.sin((u + 0.8) * 0.012) * 16;
    const z2 = u + 0.8;
    let fx = x2 - x;
    let fz = z2 - z;
    const len = Math.hypot(fx, fz) || 1;
    fx /= len;
    fz /= len;
    return { x: x, z: z, fx: fx, fz: fz, rx: -fz, rz: fx };
  }
  function inRapids(u) { return u >= RAPIDS[0] && u <= RAPIDS[1]; }

  function buildCanoe() {
    const scene = new CA.scene.constructor();
    scene.name = "arch-canoe-scene";
    const sun = new K.PointLight(0xfff4e0, 2.4, 0);
    sun.position.set(30, 70, 40);
    scene.add(sun);
    const fill = new K.PointLight(0xd7e6f5, 0.9, 0);
    fill.position.set(-40, 24, 10);
    scene.add(fill);
    scene.background = new K.Color(0x6e9ebe);
    function skyGeo() {
      const geo = new K.Sphere(1, 22, 14);
      const pos = geo.attributes.position;
      const col = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const t = Math.max(0, Math.min(1, y * 0.5 + 0.5));
        const n = Math.sin(pos.getX(i) * 3.4 + pos.getZ(i) * 2.2) * Math.cos(pos.getZ(i) * 1.7 + 0.6);
        const cloud = n > 0.42 && t > 0.6 && t < 0.92;
        const haze = t < 0.42;
        if (cloud) {
          col[i * 3] = 0.93; col[i * 3 + 1] = 0.95; col[i * 3 + 2] = 0.97;
        } else if (haze) {
          col[i * 3] = 0.62; col[i * 3 + 1] = 0.72; col[i * 3 + 2] = 0.78;
        } else {
          const soft = n > 0.12 && t > 0.5 ? 0.18 : 0;
          col[i * 3] = 0.2 + (1 - t) * 0.22 + soft;
          col[i * 3 + 1] = 0.42 + (1 - t) * 0.16 + soft;
          col[i * 3 + 2] = 0.64 + (1 - t) * 0.08 + soft * 0.4;
        }
      }
      geo.setAttribute("color", new K.Attr(col, 3));
      return geo;
    }
    const sky = new K.Mesh(skyGeo(), new K.Basic({ vertexColors: true, side: 2 }));
    sky.scale.setScalar(280);
    sky.position.set(0, -24, 180);
    sky.frustumCulled = false;
    sky.name = "arch-sky";
    scene.add(sky);
    function paintCurrent() {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 512;
      const g = c.getContext("2d");
      const wash = g.createLinearGradient(0, 0, 0, 512);
      wash.addColorStop(0, "#1a6274");
      wash.addColorStop(0.5, "#2f7f86");
      wash.addColorStop(1, "#164e62");
      g.fillStyle = wash;
      g.fillRect(0, 0, 512, 512);
      function stamp(x, y, rx, ry, rot) {
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            g.save();
            g.translate(x + ox * 512, y + oy * 512);
            g.rotate(rot);
            const rip = g.createRadialGradient(0, 0, 2, 0, 0, rx);
            rip.addColorStop(0, "rgba(214,238,232,0)");
            rip.addColorStop(0.55, "rgba(220,242,236,0.22)");
            rip.addColorStop(1, "rgba(16,60,72,0)");
            g.fillStyle = rip;
            g.beginPath();
            g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
            g.fill();
            g.restore();
          }
        }
      }
      for (let i = 0; i < 18; i++) stamp((i * 97) % 512, (i * 53) % 512, 48, 10, i * 0.4);
      const tex = new K.CanvasTex(c);
      tex.colorSpace = "srgb";
      tex.wrapS = 1000;
      tex.wrapT = 1000;
      tex.repeat.set(1, 1);
      tex.needsUpdate = true;
      return tex;
    }
    const flow = paintCurrent();
    const waterPos = [];
    const waterUv = [];
    const waterCol = [];
    const waterIdx = [];
    const steps = 72;
    const across = 8;
    for (let i = 0; i <= steps; i++) {
      const u = (i / steps) * FINISH;
      const f = riverFrame(u);
      const rapid = inRapids(u);
      for (let k = 0; k <= across; k++) {
        const t = k / across;
        const side = (t - 0.5) * 15.2;
        const edge = Math.abs(t - 0.5) * 2;
        const y = (rapid ? Math.sin(u * 0.85 + k) * 0.16 : Math.sin(u * 0.15 + k) * 0.04);
        waterPos.push(f.x + f.rx * side, y, f.z + f.rz * side);
        waterUv.push(t * 0.55, i / 22);
        const tint = window.CAKit && CAKit.look ? CAKit.look.waterColor(edge, rapid) : [0.1, 0.35, 0.4];
        waterCol.push(tint[0], tint[1], tint[2]);
      }
    }
    const stride = across + 1;
    for (let i = 0; i < steps; i++) {
      for (let k = 0; k < across; k++) {
        const a = i * stride + k;
        waterIdx.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
      }
    }
    const waterGeo = new K.Geo();
    waterGeo.setAttribute("position", new K.Attr(new Float32Array(waterPos), 3));
    waterGeo.setAttribute("uv", new K.Attr(new Float32Array(waterUv), 2));
    waterGeo.setAttribute("color", new K.Attr(new Float32Array(waterCol), 3));
    waterGeo.setIndex(waterIdx);
    waterGeo.computeVertexNormals();
    const rippleTime = { value: 0 };
    const rapidsUniform = { value: 0 };
    const speedUniform = { value: 0 };
    const waterMat = new K.Basic({ map: flow, vertexColors: true, side: 2 });
    if (waterMat && typeof waterMat.onBeforeCompile === "function") {
      waterMat.customProgramCacheKey = () => "arch-canoe-water-ripple-v3";
      waterMat.onBeforeCompile = (shader) => {
        shader.uniforms.uRippleTime = rippleTime;
        shader.uniforms.uRapids = rapidsUniform;
        shader.uniforms.uBoatSpeed = speedUniform;
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nvarying vec2 vArchWaterUv;")
          .replace("#include <uv_vertex>", "#include <uv_vertex>\nvArchWaterUv = uv;");
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", "#include <common>\nuniform float uRippleTime;\nuniform float uRapids;\nuniform float uBoatSpeed;\nvarying vec2 vArchWaterUv;")
          .replace(
            "#include <map_fragment>",
            "#include <map_fragment>\nfloat nx = clamp(vArchWaterUv.x / 0.55, 0.0, 1.0);\nfloat shore = smoothstep(0.24, 0.0, nx) + smoothstep(0.76, 1.0, nx);\nfloat flowSpd = 1.9 + uBoatSpeed * 0.07 + uRapids * 2.0;\nfloat ripA = 0.5 + 0.5 * sin(vArchWaterUv.y * 14.0 - uRippleTime * flowSpd + sin(nx * 9.0) * 1.2);\nfloat ripB = 0.5 + 0.5 * sin(nx * 11.0 + vArchWaterUv.y * 10.5 - uRippleTime * (flowSpd * 0.72));\nfloat rip = mix(ripA, ripB, 0.45);\nfloat foamBand = smoothstep(0.58, 0.92, rip) * (0.08 + 0.15 * uRapids);\nfloat crest = uRapids * smoothstep(0.62, 0.95, 0.5 + 0.5 * sin(vArchWaterUv.y * 12.0 - uRippleTime * 4.2 + sin(nx * 7.0 + vArchWaterUv.y * 5.0) * 1.4)) * 0.30;\nfloat centerGlint = max(0.0, 1.0 - abs(nx - 0.5) * 1.8) * smoothstep(0.72, 0.98, 0.5 + 0.5 * sin(vArchWaterUv.y * 16.0 - uRippleTime * 2.8 + nx * 6.5)) * 0.14;\nfloat bankRim = shore * smoothstep(0.45, 0.85, rip);\nfloat foamMix = clamp(shore * rip * 0.34 + bankRim * 0.14 + foamBand + crest + centerGlint, 0.0, 0.64);\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.99, 1.0), foamMix);"
          );
      };
    }
    const water = new K.Mesh(waterGeo, waterMat);
    water.name = "arch-water";
    water.frustumCulled = false;
    scene.add(water);
    const bankPos = [];
    const bankCol = [];
    const bankIdx = [];
    const profile = [
      [6.4, 0.05, 0.72, 0.64, 0.38],
      [8.6, 0.28, 0.55, 0.62, 0.28],
      [12.5, 1.1, 0.28, 0.48, 0.16],
      [17.5, 3.4, 0.48, 0.42, 0.28],
      [23, 6.4, 0.62, 0.68, 0.62]
    ];
    const bankSteps = 56;
    [-1, 1].forEach((s) => {
      const origin = bankPos.length / 3;
      for (let i = 0; i <= bankSteps; i++) {
        const u = (i / bankSteps) * FINISH;
        const f = riverFrame(u);
        profile.forEach((p, k) => {
          const wob = Math.sin(i * 0.65 + k) * (k >= 3 ? 0.7 : 0.12);
          const side = s * (p[0] + Math.sin(i * 0.37) * 0.35);
          bankPos.push(f.x + f.rx * side, p[1] + wob, f.z + f.rz * side);
          const haze = k >= 3 ? 0.62 - (k - 3) * 0.12 : 1;
          bankCol.push(p[2] * haze + (1 - haze) * 0.58, p[3] * haze + (1 - haze) * 0.66, p[4] * haze + (1 - haze) * 0.72);
        });
      }
      const cols = profile.length;
      for (let i = 0; i < bankSteps; i++) {
        for (let k = 0; k < cols - 1; k++) {
          const a = origin + i * cols + k;
          if (s > 0) bankIdx.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1);
          else bankIdx.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols);
        }
      }
    });
    const bankGeo = new K.Geo();
    bankGeo.setAttribute("position", new K.Attr(new Float32Array(bankPos), 3));
    bankGeo.setAttribute("color", new K.Attr(new Float32Array(bankCol), 3));
    bankGeo.setIndex(bankIdx);
    bankGeo.computeVertexNormals();
    const bank = new K.Mesh(bankGeo, new K.Basic({ vertexColors: true, side: 2 }));
    bank.name = "arch-bank";
    bank.frustumCulled = false;
    scene.add(bank);
    const bankBase = new Float32Array(bankGeo.attributes.color.array);
    const wetPos = [];
    const wetCol = [];
    const wetIdx = [];
    [-1, 1].forEach((s) => {
      const origin = wetPos.length / 3;
      for (let i = 0; i <= bankSteps; i++) {
        const u = (i / bankSteps) * FINISH;
        const f = riverFrame(u);
        [5.5, 7.2].forEach((side, k) => {
          wetPos.push(f.x + f.rx * s * side, 0.06 + k * 0.04, f.z + f.rz * s * side);
          wetCol.push(k ? 0.24 : 0.1, k ? 0.3 : 0.24, k ? 0.18 : 0.22);
        });
      }
      for (let i = 0; i < bankSteps; i++) {
        const a = origin + i * 2;
        if (s > 0) wetIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        else wetIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    });
    const wetGeo = new K.Geo();
    wetGeo.setAttribute("position", new K.Attr(new Float32Array(wetPos), 3));
    wetGeo.setAttribute("color", new K.Attr(new Float32Array(wetCol), 3));
    wetGeo.setIndex(wetIdx);
    const wet = new K.Mesh(wetGeo, new K.Basic({ vertexColors: true, transparent: true, opacity: 0.72, depthWrite: false, side: 2 }));
    wet.name = "arch-wet";
    wet.frustumCulled = false;
    scene.add(wet);
    function groveTex(oak) {
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 256;
      const g = c.getContext("2d");
      const color = oak ? "#2a4630" : "#3d5a30";
      const deep = oak ? "#1a301c" : "#234028";
      function mass(x, y, r, ink, n) {
        g.fillStyle = ink;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + 0.4;
          const rr = r * (0.55 + (i % 3) * 0.16);
          const cx = x + Math.cos(a) * r * 0.42;
          const cy = y + Math.sin(a) * r * 0.22;
          g.beginPath();
          g.moveTo(cx - rr, cy + rr * 0.15);
          g.bezierCurveTo(cx - rr * 0.8, cy - rr * 0.9, cx - rr * 0.1, cy - rr * 1.25, cx + rr * 0.05, cy - rr * 0.55);
          g.bezierCurveTo(cx + rr * 0.45, cy - rr * 1.35, cx + rr, cy - rr * 0.35, cx + rr * 0.72, cy + rr * 0.18);
          g.quadraticCurveTo(cx + rr * 0.1, cy + rr * 0.42, cx - rr, cy + rr * 0.15);
          g.fill();
        }
      }
      mass(128, 150, oak ? 70 : 78, deep, 8);
      mass(78, 168, 46, color, 6);
      mass(176, 160, 50, oak ? "#314a2c" : "#4a6238", 6);
      g.fillStyle = "rgba(70,46,24,0.9)";
      g.fillRect(124, 176, 8, 48);
      const tex = new K.CanvasTex(c);
      tex.colorSpace = "srgb";
      tex.needsUpdate = true;
      return tex;
    }
    function groveGeo() {
      const pos = [-1, 0, 0, 1, 0, 0, 1, 2.2, 0, -1, 2.2, 0, 0, 0, -1, 0, 0, 1, 0, 2.2, 1, 0, 2.2, -1];
      const uv = [0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1];
      const idx = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7];
      const geo = new K.Geo();
      geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
      geo.setAttribute("uv", new K.Attr(new Float32Array(uv), 2));
      geo.setIndex(idx);
      return geo;
    }
    function plant(geo, count, spread, scaleBase, name) {
      const mesh = new K.Instanced(geo, new K.Basic({ vertexColors: true }), count);
      mesh.name = name;
      mesh.frustumCulled = false;
      scene.add(mesh);
      for (let i = 0; i < count; i++) {
        const u = 6 + (i * (FINISH - 12)) / count;
        const f = riverFrame(u);
        const s = i % 2 ? spread : -spread;
        const sc = scaleBase * (0.85 + (i % 5) * 0.08);
        placeInstance(mesh, i, f.x + f.rx * s, 0, f.z + f.rz * s, sc, sc, sc, 0);
      }
      mesh.instanceMatrix.needsUpdate = true;
      return mesh;
    }
    const reeds = new K.Instanced(new K.Box(0.04, 0.7, 0.04), new K.Basic({ color: 0x6a8a48 }), 24);
    reeds.name = "arch-reeds";
    reeds.frustumCulled = false;
    scene.add(reeds);
    for (let i = 0; i < 24; i++) {
      const u = 10 + i * 14;
      const f = riverFrame(u);
      const s = i % 2 ? 6.8 : -6.8;
      placeInstance(reeds, i, f.x + f.rx * s, 0.35, f.z + f.rz * s, 1, 1 + (i % 3) * 0.3, 1, 0);
    }
    reeds.instanceMatrix.needsUpdate = true;
    const driftwood = new K.Instanced(new K.Box(1.35, 0.18, 0.22), new K.Basic({ color: 0x7c6042 }), 10);
    driftwood.name = "arch-driftwood";
    driftwood.frustumCulled = false;
    scene.add(driftwood);
    for (let i = 0; i < 10; i++) {
      const u = 18 + i * 31;
      const f = riverFrame(u);
      const s = (i % 2 ? 1 : -1) * (6.2 + (i % 3) * 0.35);
      const yaw = Math.atan2(f.fx, f.fz) + (i % 2 ? 0.35 : -0.35);
      placeYaw(driftwood, i, f.x + f.rx * s, 0.09, f.z + f.rz * s, 0.85 + (i % 3) * 0.22, 1, 0.9 + (i % 2) * 0.2, yaw);
    }
    driftwood.instanceMatrix.needsUpdate = true;
    function plantGrove(oak, count, spread, scaleBase, name) {
      const mesh = new K.Instanced(groveGeo(), new K.Basic({ map: groveTex(oak), transparent: true, depthWrite: false, side: 2 }), count);
      mesh.name = name;
      mesh.frustumCulled = false;
      scene.add(mesh);
      for (let i = 0; i < count; i++) {
        const u = 8 + (i * (FINISH - 16)) / count;
        const f = riverFrame(u);
        const s = i % 2 ? spread : -spread;
        const sc = scaleBase * (0.9 + (i % 4) * 0.12);
        const yaw = Math.atan2(f.rx, f.rz);
        placeYaw(mesh, i, f.x + f.rx * s, 0, f.z + f.rz * s, sc, sc, sc, yaw);
      }
      mesh.instanceMatrix.needsUpdate = true;
      return mesh;
    }
    plantGrove(false, 16, 13.2, 3.4, "arch-cottonwood");
    plantGrove(true, 12, 16.4, 3.1, "arch-oak");
    function hillGeo() {
      const g = new K.Sphere(1, 10, 8);
      const h = g.attributes.position;
      const col = new Float32Array(h.count * 3);
      for (let i = 0; i < h.count; i++) {
        const y = h.getY(i);
        h.setY(i, y * 0.38);
        const grass = y > 0.15;
        col[i * 3] = grass ? 0.36 : 0.48;
        col[i * 3 + 1] = grass ? 0.48 : 0.4;
        col[i * 3 + 2] = grass ? 0.2 : 0.26;
      }
      g.setAttribute("color", new K.Attr(col, 3));
      g.computeVertexNormals();
      return g;
    }
    const bluffs = new K.Instanced(hillGeo(), new K.Basic({ vertexColors: true }), 5);
    bluffs.name = "arch-bluff";
    bluffs.frustumCulled = false;
    scene.add(bluffs);
    for (let i = 0; i < 5; i++) {
      const u = 40 + i * 62;
      const f = riverFrame(u);
      const s = i % 2 ? 22 : -21;
      const sc = 5.5 + (i % 3);
      placeInstance(bluffs, i, f.x + f.rx * s, 0.4, f.z + f.rz * s, sc, sc * 0.7, sc * 0.85, 0);
    }
    bluffs.instanceMatrix.needsUpdate = true;
    function bisonGeo() {
      const pos = [];
      const col = [];
      const idx = [];
      function blob(cx, cy, cz, rx, ry, rz, rgb) {
        const g = new K.Sphere(1, 7, 5);
        const h = g.attributes.position;
        const base = pos.length / 3;
        const index = g.index.array;
        for (let i = 0; i < h.count; i++) {
          pos.push(h.getX(i) * rx + cx, h.getY(i) * ry + cy, h.getZ(i) * rz + cz);
          col.push(rgb[0], rgb[1], rgb[2]);
        }
        for (let i = 0; i < index.length; i++) idx.push(index[i] + base);
      }
      const hide = [0.32, 0.22, 0.14];
      blob(0, 0.55, 0, 0.72, 0.38, 0.42, hide);
      blob(-0.15, 0.78, 0, 0.4, 0.28, 0.32, [0.28, 0.18, 0.12]);
      blob(0.7, 0.62, 0, 0.28, 0.22, 0.22, hide);
      [[-0.3, -0.3], [0.25, -0.28], [-0.28, 0.28], [0.3, 0.26]].forEach((p) => blob(p[0], 0.22, p[1], 0.08, 0.22, 0.08, [0.24, 0.16, 0.1]));
      const geo = new K.Geo();
      geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
      geo.setAttribute("color", new K.Attr(new Float32Array(col), 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }
    const bison = new K.Instanced(bisonGeo(), new K.Basic({ vertexColors: true }), 5);
    bison.name = "arch-bison";
    bison.frustumCulled = false;
    scene.add(bison);
    [[178, 11.2, 2.1], [192, 12.6, 1.85], [206, 10.4, 2.2], [220, 13.0, 1.9], [234, 11.5, 2.05]].forEach((spot, i) => {
      const f = riverFrame(spot[0]);
      placeYaw(bison, i, f.x + f.rx * spot[1], 0.35, f.z + f.rz * spot[1], spot[2], spot[2], spot[2], Math.atan2(f.fx, f.fz) + (i % 2 ? 0.7 : -0.4));
    });
    bison.instanceMatrix.needsUpdate = true;
    function geoFrom(part) {
      const geo = new K.Geo();
      geo.setAttribute("position", new K.Attr(new Float32Array(part.pos), 3));
      if (part.col) geo.setAttribute("color", new K.Attr(new Float32Array(part.col), 3));
      geo.setIndex(part.idx);
      geo.computeVertexNormals();
      return geo;
    }
    function rockGeo() {
      return geoFrom(CAKit.look.boulder());
    }
    function logGeo() {
      const g = new K.Cyl(0.14, 0.18, 1.7, 6);
      const h = g.attributes.position;
      for (let i = 0; i < h.count; i++) {
        const x = h.getX(i);
        const y = h.getY(i);
        const z = h.getZ(i);
        h.setXYZ(i, x * (1 + 0.08 * Math.sin(y * 4)), -z, y);
      }
      g.computeVertexNormals();
      return g;
    }
    const rockList = HAZARDS.filter((h) => h.kind !== "log");
    const logList = HAZARDS.filter((h) => h.kind === "log");
    const rocks = new K.Instanced(rockGeo(), new K.Basic({ vertexColors: true }), rockList.length + 10);
    rocks.name = "arch-rocks";
    rocks.frustumCulled = false;
    scene.add(rocks);
    rockList.forEach((h, i) => {
      const f = riverFrame(h.u);
      placeInstance(rocks, i, f.x + f.rx * h.side, 0.08, f.z + f.rz * h.side, 1.25, 1.05, 1.15, 0);
    });
    for (let i = 0; i < 10; i++) {
      const u = 20 + i * 34;
      const f = riverFrame(u);
      const s = i % 2 ? 5.8 : -5.6;
      placeInstance(rocks, rockList.length + i, f.x + f.rx * s, 0.06, f.z + f.rz * s, 0.9 + (i % 3) * 0.15, 0.85, 0.95, 0);
    }
    rocks.instanceMatrix.needsUpdate = true;
    const logs = new K.Instanced(logGeo(), new K.Basic({ color: 0x8d5a32 }), logList.length + 8);
    logs.name = "arch-logs";
    logs.frustumCulled = false;
    scene.add(logs);
    logList.forEach((h, i) => {
      const f = riverFrame(h.u);
      placeYaw(logs, i, f.x + f.rx * h.side, 0.16, f.z + f.rz * h.side, 1, 1, 1, Math.atan2(f.fx, f.fz));
    });
    for (let i = 0; i < 8; i++) {
      const u = 15 + i * 42;
      const f = riverFrame(u);
      const s = i % 2 ? 6.4 : -6.2;
      placeYaw(logs, logList.length + i, f.x + f.rx * s, 0.22, f.z + f.rz * s, 1.1, 1, 1, Math.atan2(f.fx, f.fz) + 0.4);
    }
    logs.instanceMatrix.needsUpdate = true;
    function paintDisc() {
      const c = document.createElement("canvas");
      c.width = 64;
      c.height = 64;
      const g = c.getContext("2d");
      const rad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
      rad.addColorStop(0, "rgba(255,255,255,0.9)");
      rad.addColorStop(0.45, "rgba(255,255,255,0.35)");
      rad.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = rad;
      g.fillRect(0, 0, 64, 64);
      const tex = new K.CanvasTex(c);
      tex.colorSpace = "srgb";
      tex.needsUpdate = true;
      return tex;
    }
    const disc = paintDisc();
    const discMat = new K.Basic({ map: disc, color: 0xffffff, transparent: true, depthWrite: false, side: 2 });
    function paintRing() {
      const c = document.createElement("canvas");
      c.width = 64;
      c.height = 64;
      const g = c.getContext("2d");
      const rad = g.createRadialGradient(32, 32, 8, 32, 32, 31);
      rad.addColorStop(0, "rgba(255,255,255,0)");
      rad.addColorStop(0.42, "rgba(255,255,255,0)");
      rad.addColorStop(0.62, "rgba(255,255,255,0.7)");
      rad.addColorStop(0.84, "rgba(255,255,255,0.22)");
      rad.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = rad;
      g.fillRect(0, 0, 64, 64);
      const tex = new K.CanvasTex(c);
      tex.colorSpace = "srgb";
      tex.needsUpdate = true;
      return tex;
    }
    const ringMat = new K.Basic({ map: paintRing(), color: 0xffffff, transparent: true, depthWrite: false, side: 2 });
    const foamRings = new K.Instanced(new K.Plane(1, 1), ringMat, HAZARDS.length);
    foamRings.name = "arch-foam-ring";
    foamRings.frustumCulled = false;
    scene.add(foamRings);
    HAZARDS.forEach((h, i) => {
      const f = riverFrame(h.u);
      const sc = h.kind === "log" ? 1.35 : 2.15;
      placeInstance(foamRings, i, f.x + f.rx * h.side, 0.06, f.z + f.rz * h.side, sc, sc, sc, -Math.PI / 2);
    });
    foamRings.instanceMatrix.needsUpdate = true;
    const foam = new K.Instanced(new K.Plane(1, 1), discMat, 8);
    foam.name = "arch-riffle";
    foam.frustumCulled = false;
    scene.add(foam);
    for (let i = 0; i < 8; i++) {
      const u = RAPIDS[0] + ((i + 0.4) * (RAPIDS[1] - RAPIDS[0])) / 8;
      const f = riverFrame(u);
      const side = (i % 5 - 2) * 0.7;
      placeInstance(foam, i, f.x + f.rx * side, 0.07, f.z + f.rz * side, 0.5, 0.62, 0.5, -Math.PI / 2);
    }
    foam.instanceMatrix.needsUpdate = true;
    function birchHull() {
      return geoFrom(CAKit.look.barkHull());
    }
    const boat = new K.Group();
    boat.name = "arch-canoe";
    const hull = new K.Mesh(birchHull(), new K.Basic({ vertexColors: true, side: 2 }));
    hull.name = "arch-hull";
    boat.add(hull);
    const seat = new K.Mesh(new K.Box(0.55, 0.04, 0.1), new K.Basic({ color: 0xd7c4a2 }));
    seat.position.set(0, 0.32, 0.05);
    boat.add(seat);
    const riders = new K.Group();
    riders.name = "arch-riders";
    riders.position.set(0, 0.28, -0.05);
    if (CA.captain) {
      const cap = fitHeight(bakeRoot(CA.captain), 0.92);
      cap.position.z = -0.42;
      cap.name = "arch-captain-ride";
      riders.add(cap);
    }
    if (guide) {
      const mate = fitHeight(bakeRoot(guide), 0.84);
      mate.position.x = 0.16;
      mate.position.z = 0.62;
      mate.name = "arch-guide-ride";
      riders.add(mate);
    }
    const paddle = new K.Group();
    paddle.position.set(0.34, 0.52, -0.2);
    paddle.rotation.z = -1.05;
    paddle.rotation.x = 0.35;
    const shaft = new K.Mesh(new K.Cyl(0.02, 0.028, 1.05, 6), new K.Basic({ color: 0x8d5a32 }));
    const blade = new K.Mesh(geoFrom(CAKit.look.paddleBlade()), new K.Basic({ vertexColors: true, side: 2 }));
    blade.position.y = -0.62;
    paddle.add(shaft);
    paddle.add(blade);
    riders.add(paddle);
    boat.add(riders);
    const wake = new K.Instanced(new K.Plane(0.7, 0.7), discMat, 16);
    wake.name = "arch-wake";
    wake.frustumCulled = false;
    boat.add(wake);
    const glints = new K.Instanced(new K.Plane(0.45, 0.45), discMat, 8);
    glints.name = "arch-glint";
    glints.frustumCulled = false;
    scene.add(glints);
    const splash = new K.Instanced(new K.Plane(0.4, 0.4), discMat, 3);
    splash.name = "arch-paddle-splash";
    splash.frustumCulled = false;
    boat.add(splash);
    function paintShade() {
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 128;
      const g = c.getContext("2d");
      const rad = g.createRadialGradient(64, 64, 6, 64, 64, 62);
      rad.addColorStop(0, "rgba(16,78,88,0.34)");
      rad.addColorStop(0.4, "rgba(18,86,96,0.18)");
      rad.addColorStop(0.72, "rgba(20,90,98,0.06)");
      rad.addColorStop(1, "rgba(20,90,98,0)");
      g.fillStyle = rad;
      g.fillRect(0, 0, 128, 128);
      const tex = new K.CanvasTex(c);
      tex.colorSpace = "srgb";
      tex.needsUpdate = true;
      return tex;
    }
    const shade = new K.Mesh(new K.Plane(2.6, 1.7), new K.Basic({ map: paintShade(), color: 0xffffff, transparent: true, depthWrite: false, side: 2 }));
    shade.rotation.x = -Math.PI / 2;
    shade.position.set(0, 0.015, 0.05);
    shade.name = "arch-canoe-shadow";
    shade.userData.occlude = "skip";
    boat.add(shade);
    boat.scale.setScalar(2.05);
    scene.add(boat);
    const archerHost = new K.Group();
    buildPlains(archerHost, { role: "archer" });
    const archerBake = bakeRoot(archerHost);
    const archerGeo = archerBake.children[0] ? archerBake.children[0].geometry : new K.Sphere(0.2, 6, 4);
    const archers = new K.Instanced(archerGeo, new K.Basic({ vertexColors: true, side: 2 }), 2);
    archers.name = "arch-archer";
    archers.frustumCulled = false;
    scene.add(archers);
    const mounds = new K.Instanced(geoFrom(CAKit.look.standBluff()), new K.Basic({ vertexColors: true, side: 2 }), 2);
    mounds.name = "arch-bluff-stand";
    mounds.frustumCulled = false;
    scene.add(mounds);
    function paintGlow() {
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 256;
      const g = c.getContext("2d");
      const rad = g.createRadialGradient(128, 128, 36, 128, 128, 124);
      rad.addColorStop(0, "rgba(255,90,50,0)");
      rad.addColorStop(0.42, "rgba(255,80,40,0)");
      rad.addColorStop(0.58, "rgba(255,120,50,0.18)");
      rad.addColorStop(0.7, "rgba(255,150,60,0.9)");
      rad.addColorStop(0.82, "rgba(255,70,40,0.28)");
      rad.addColorStop(1, "rgba(255,40,30,0)");
      g.fillStyle = rad;
      g.fillRect(0, 0, 256, 256);
      const tex = new K.CanvasTex(c);
      tex.colorSpace = "srgb";
      tex.needsUpdate = true;
      return tex;
    }
    const glow = paintGlow();
    function ringMesh() {
      const m = new K.Mesh(new K.Circle(2.6, 32), new K.Basic({ map: glow, color: 0xff5a32, transparent: true, opacity: 0.9, depthWrite: false, side: 2 }));
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      m.name = "arch-ring";
      m.frustumCulled = false;
      scene.add(m);
      return m;
    }
    const rings = [ringMesh(), ringMesh()];
    function arrowGeo() {
      const pos = [];
      const col = [];
      const idx = [];
      function addGeo(g, rgb, dx, dy, dz) {
        const h = g.attributes.position;
        const base = pos.length / 3;
        const index = g.index.array;
        for (let i = 0; i < h.count; i++) {
          pos.push(h.getX(i) + dx, h.getY(i) + dy, h.getZ(i) + dz);
          col.push(rgb[0], rgb[1], rgb[2]);
        }
        for (let i = 0; i < index.length; i++) idx.push(index[i] + base);
      }
      const shaftG = new K.Cyl(0.025, 0.025, 1.15, 5);
      const sh = shaftG.attributes.position;
      for (let i = 0; i < sh.count; i++) {
        const y = sh.getY(i);
        sh.setXYZ(i, sh.getX(i), sh.getZ(i), -y);
      }
      addGeo(shaftG, [0.55, 0.36, 0.16], 0, 0, 0);
      const tip = new K.Cone(0.06, 0.22, 6);
      const th = tip.attributes.position;
      for (let i = 0; i < th.count; i++) {
        const y = th.getY(i);
        th.setXYZ(i, th.getX(i), th.getZ(i), -y - 0.64);
      }
      addGeo(tip, [0.72, 0.74, 0.76], 0, 0, 0);
      addGeo(new K.Box(0.012, 0.14, 0.09), [0.82, 0.16, 0.12], 0, 0, 0.48);
      const geo = new K.Geo();
      geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
      geo.setAttribute("color", new K.Attr(new Float32Array(col), 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }
    const sharedArrowG = arrowGeo();
    const sharedArrowMat = new K.Basic({ vertexColors: true, side: 2 });
    const arrow = new K.Mesh(sharedArrowG, sharedArrowMat);
    arrow.name = "arch-arrow";
    arrow.scale.setScalar(3.4);
    arrow.visible = false;
    arrow.frustumCulled = false;
    scene.add(arrow);
    const arrow2 = new K.Mesh(sharedArrowG, sharedArrowMat);
    arrow2.name = "arch-arrow-2";
    arrow2.scale.setScalar(3.4);
    arrow2.visible = false;
    arrow2.frustumCulled = false;
    scene.add(arrow2);
    const splashRing = new K.Mesh(new K.Ring(0.55, 0.95, 20), new K.Basic({ color: 0xeaf8ff, transparent: true, opacity: 0, depthWrite: false, side: 2 }));
    splashRing.name = "arch-arrow-splash-ring";
    splashRing.rotation.x = -Math.PI / 2;
    splashRing.visible = false;
    splashRing.frustumCulled = false;
    scene.add(splashRing);
    const trail = new K.Instanced(new K.Sphere(0.09, 5, 4), new K.Basic({ color: 0xffb36b, transparent: true, opacity: 0.85, depthWrite: false }), 10);
    trail.name = "arch-trail";
    trail.frustumCulled = false;
    scene.add(trail);
    function paintEddy() {
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 256;
      const g = c.getContext("2d");
      const wash = g.createRadialGradient(128, 128, 10, 128, 128, 124);
      wash.addColorStop(0, "rgba(10,58,82,0.96)");
      wash.addColorStop(0.55, "rgba(18,74,102,0.9)");
      wash.addColorStop(0.82, "rgba(24,90,114,0.45)");
      wash.addColorStop(1, "rgba(20,70,90,0)");
      g.fillStyle = wash;
      g.beginPath();
      g.arc(128, 128, 124, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "rgba(170,214,220,0.55)";
      g.lineWidth = 3;
      [46, 72, 98].forEach((r, i) => {
        g.beginPath();
        g.arc(128, 128, r, i * 0.6, i * 0.6 + Math.PI * 1.35);
        g.stroke();
      });
      const tex = new K.CanvasTex(c);
      tex.colorSpace = "srgb";
      tex.needsUpdate = true;
      return tex;
    }
    const eddies = new K.Instanced(new K.Circle(1.7, 24), new K.Basic({ map: paintEddy(), transparent: true, depthWrite: false, side: 2 }), EDDIES.length);
    eddies.name = "arch-eddies";
    eddies.frustumCulled = false;
    scene.add(eddies);
    function bundleGeo() {
      const g = new K.Sphere(0.2, 10, 8);
      const h = g.attributes.position;
      const col = new Float32Array(h.count * 3);
      for (let i = 0; i < h.count; i++) {
        const x = h.getX(i);
        let y = h.getY(i);
        const z = h.getZ(i);
        y *= 0.7;
        h.setXYZ(i, x * 0.9, y, z * 1.2);
        const band = Math.abs(y) < 0.035;
        col[i * 3] = band ? 0.42 : 0.64;
        col[i * 3 + 1] = band ? 0.26 : 0.44;
        col[i * 3 + 2] = band ? 0.12 : 0.24;
      }
      g.setAttribute("color", new K.Attr(col, 3));
      g.computeVertexNormals();
      return g;
    }
    const bundles = new K.Instanced(bundleGeo(), new K.Basic({ color: 0x8d5a32, vertexColors: true }), 4);
    bundles.name = "arch-bundles";
    bundles.frustumCulled = false;
    boat.add(bundles);
    for (let i = 0; i < 4; i++) placeInstance(bundles, i, i % 2 ? 0.28 : -0.28, 0.4, 0.08 - (i >> 1) * 0.22, 1, 1, 1, 0);
    bundles.instanceMatrix.needsUpdate = true;
    function paintPuff() {
      const c = document.createElement("canvas");
      c.width = 64;
      c.height = 64;
      const g = c.getContext("2d");
      const rad = g.createRadialGradient(32, 32, 1, 32, 32, 30);
      rad.addColorStop(0, "rgba(255,255,255,0.8)");
      rad.addColorStop(0.35, "rgba(244,250,255,0.4)");
      rad.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = rad;
      g.fillRect(0, 0, 64, 64);
      const tex = new K.CanvasTex(c);
      tex.colorSpace = "srgb";
      tex.needsUpdate = true;
      return tex;
    }
    const spray = new K.Instanced(new K.Plane(0.7, 0.7), new K.Basic({ map: paintPuff(), color: 0xffffff, transparent: true, depthWrite: false, side: 2 }), 5);
    spray.name = "arch-spray";
    spray.frustumCulled = false;
    boat.add(spray);
    const signPost = new K.Mesh(new K.Box(0.12, 1.6, 0.12), new K.Basic({ color: 0x5a3a1e }));
    const signBoard = new K.Mesh(new K.Box(0.9, 0.7, 0.08), new K.Basic({ color: 0xe8c040 }));
    signBoard.position.y = 1.15;
    const sign = new K.Group();
    sign.name = "arch-portage-sign";
    sign.add(signPost);
    sign.add(signBoard);
    const chevronMat = new K.Basic({ color: 0xffe042, side: 2 });
    const chevronL = new K.Mesh(new K.Box(0.55, 0.12, 0.08), chevronMat);
    chevronL.position.set(-0.18, 1.72, 0.06);
    chevronL.rotation.z = 0.6;
    const chevronR = new K.Mesh(new K.Box(0.55, 0.12, 0.08), chevronMat);
    chevronR.position.set(0.18, 1.72, 0.06);
    chevronR.rotation.z = -0.6;
    const portChevron = new K.Group();
    portChevron.name = "arch-portage-chevron";
    portChevron.add(chevronL);
    portChevron.add(chevronR);
    sign.add(portChevron);
    const sf = riverFrame(PORT_U);
    sign.position.set(sf.x + sf.rx * 5.6, 0.2, sf.z + sf.rz * 5.6);
    scene.add(sign);
    const cam = CA.camera;
    canoe = {
      alive: true,
      scene: scene,
      boat: boat,
      cam: cam,
      u: 0,
      side: 0,
      yaw: 0,
      speed: 0,
      camU: -CAM_BACK,
      paused: false,
      got: {},
      hit: 0,
      river: "missouri",
      flow: flow,
      paddle: paddle,
      riders: riders,
      spec: { cruise: CRUISE, back: CAM_BACK, up: CAM_UP, ahead: CAM_AHEAD },
      archers: archers,
      mounds: mounds,
      rings: rings,
      arrow: arrow,
      arrow2: arrow2,
      splashRing: splashRing,
      missRing: null,
      trail: trail,
      eddies: eddies,
      bundles: bundles,
      spray: spray,
      wake: wake,
      glints: glints,
      splash: splash,
      splashT: 0,
      prevSwing: 0,
      bank: bank,
      bankBase: bankBase,
      waterMat: waterMat,
      rippleTime: rippleTime,
      rapidsUniform: rapidsUniform,
      speedUniform: speedUniform,
      clearTargets: [bank, bluffs].filter(Boolean),
      time: 0,
      tier: "apprentice",
      cargo: 4,
      combo: 0,
      lastEddy: -999,
      gotEddy: {},
      boost: 0,
      drag: 0,
      duckT: 0,
      duckCD: 0,
      portT: 0,
      ported: false,
      portWindow: false,
      lift: 0,
      vol: null,
      vWait: 6,
      stuck: 0,
      misses: { arrow: 0, rock: 0, portage: 0 },
      recapShown: false,
      feel: window.CAKit && CAKit.feel ? CAKit.feel.makeFeel() : null,
      sfx: window.CAKit && CAKit.sfx ? CAKit.sfx.makeSfx() : null,
      runner: null
    };
    canoe.prevAspect = cam.aspect;
    canoe.prevFov = cam.fov;
    const el = CA.renderer && CA.renderer.domElement;
    cam.aspect = el && el.clientWidth ? el.clientWidth / el.clientHeight : (1180 / 820);
    cam.fov = 55;
    if (cam.updateProjectionMatrix) cam.updateProjectionMatrix();
  }
  function placeBoat() {
    if (!canoe) return;
    const f = riverFrame(canoe.u);
    const lift = canoe.lift || 0;
    canoe.boat.position.set(f.x + f.rx * canoe.side, 0.15 + lift * 0.7, f.z + f.rz * canoe.side);
    canoe.boat.rotation.y = Math.atan2(f.fx, f.fz);
    canoe.boat.rotation.z = 0;
    canoe.boat.rotation.x = 0;
    if (canoe.archers && canoe.archers.isInstancedMesh) {
      for (let i = 0; i < 2; i++) {
        const show = canoe.vol && i < canoe.vol.n;
        const bank = i === 0 ? 8.2 : -8.2;
        const af = riverFrame(canoe.u + 5.5);
        const x = af.x + af.rx * bank;
        const z = af.z + af.rz * bank;
        const yaw = Math.atan2(f.x + f.rx * canoe.side - x, f.z + f.rz * canoe.side - z);
        const sc = show ? 1.05 : 0.001;
        placeYaw(canoe.archers, i, x, show ? 2.1 : -30, z, sc, sc, sc, yaw);
        if (canoe.mounds) placeYaw(canoe.mounds, i, x, show ? 0.12 : -30, z, show ? 1.55 : 0.001, show ? 1.7 : 0.001, show ? 1.45 : 0.001, yaw);
      }
      canoe.archers.instanceMatrix.needsUpdate = true;
      if (canoe.mounds) canoe.mounds.instanceMatrix.needsUpdate = true;
    }
    if (canoe.rings) {
      canoe.rings.forEach((ring, i) => {
        const show = canoe.vol && i < canoe.vol.n;
        ring.visible = !!show;
        if (!show) return;
        const rf = riverFrame(canoe.u);
        const side = canoe.vol.ring[i];
        ring.position.set(rf.x + rf.rx * side, 0.1, rf.z + rf.rz * side);
        const pulse = 0.5 + 0.5 * Math.sin((canoe.vol.t || 0) * 9);
        ring.material.opacity = 0.55 + pulse * 0.4;
        ring.scale.setScalar(0.92 + pulse * 0.16);
      });
    }
    if (canoe.eddies) {
      EDDIES.forEach((e, i) => {
        const ef = riverFrame(e.u);
        layFlat(canoe.eddies, i, ef.x + ef.rx * e.side, 0.14, ef.z + ef.rz * e.side, (canoe.u || 0) * 0.04 + i, 1.35);
      });
      canoe.eddies.instanceMatrix.needsUpdate = true;
    }
    if (canoe.arrow) {
      const vol = canoe.vol;
      const drawPh = vol && vol.ph === "draw";
      const fly = vol && vol.ph === "fly";
      const t = fly ? Math.max(0, Math.min(1, vol.t / 0.7)) : 0;
      const drawK = drawPh ? Math.max(0, Math.min(1, vol.t / Math.max(0.1, vol.draw || 1))) : 0;
      const af = riverFrame(canoe.u + 5.5);
      const rf = riverFrame(canoe.u);
      const pointAtIdx = (idx, k) => {
        const bankSide = idx === 0 ? 8.2 : -8.2;
        const sx = af.x + af.rx * bankSide;
        const sz = af.z + af.rz * bankSide;
        const ringSide = vol ? vol.ring[idx] : canoe.side;
        const ex = rf.x + rf.rx * ringSide;
        const ez = rf.z + rf.rz * ringSide;
        const arc = Math.sin(Math.max(0, Math.min(1, k)) * Math.PI) * (idx === 0 ? 2.8 : 3.2);
        return { x: sx + (ex - sx) * k, y: 1.95 + (0.55 - 1.95) * k + arc, z: sz + (ez - sz) * k };
      };
      const showA1 = !!fly;
      const showA2 = !!(fly && vol.n > 1);
      canoe.arrow.visible = showA1;
      if (showA1) {
        const p = pointAtIdx(0, t), n = pointAtIdx(0, Math.min(1, t + 0.08));
        canoe.arrow.position.set(p.x, p.y, p.z);
        if (canoe.arrow.lookAt) canoe.arrow.lookAt(n.x, n.y, n.z);
      }
      if (canoe.arrow2) {
        canoe.arrow2.visible = showA2;
        if (showA2) {
          const t2 = Math.max(0, Math.min(1, (vol.t - 0.06) / 0.64));
          const p2 = pointAtIdx(1, t2), n2 = pointAtIdx(1, Math.min(1, t2 + 0.08));
          canoe.arrow2.position.set(p2.x, p2.y, p2.z);
          if (canoe.arrow2.lookAt) canoe.arrow2.lookAt(n2.x, n2.y, n2.z);
        }
      }
      if (canoe.trail) {
        for (let i = 0; i < 10; i++) {
          let sc = 0.001, q = { x: 0, y: -30, z: 0 };
          if (drawPh) {
            const idx = i < 5 ? 0 : (vol.n > 1 ? 1 : -1);
            if (idx >= 0) {
              const slot = (i % 5 + 1) / 6;
              if (slot <= Math.max(0, (drawK - 0.25) / 0.65)) {
                q = pointAtIdx(idx, slot);
                sc = 1.05;
              }
            }
          } else if (fly) {
            const idx = i < 5 ? 0 : (vol.n > 1 ? 1 : -1);
            if (idx >= 0) {
              const local = i % 5;
              const tk = (idx === 0 ? t : Math.max(0, (vol.t - 0.06) / 0.64)) - (local + 1) * 0.07;
              if (tk > 0) { q = pointAtIdx(idx, tk); sc = 1.15 - local * 0.17; }
            }
          }
          placeInstance(canoe.trail, i, q.x, q.y, q.z, sc, sc, sc, 0);
        }
        canoe.trail.instanceMatrix.needsUpdate = true;
      }
      if (canoe.splashRing) {
        const mr = canoe.missRing;
        if (mr && mr.t > 0) {
          canoe.splashRing.visible = true;
          const k = 1 - mr.t / 0.55;
          canoe.splashRing.position.set(mr.x, 0.13, mr.z);
          canoe.splashRing.scale.setScalar(0.6 + k * 2.2);
          canoe.splashRing.material.opacity = Math.max(0, (1 - k) * 0.85);
        } else {
          canoe.splashRing.visible = false;
        }
      }
    }
    if (canoe.bundles) {
      for (let i = 0; i < 4; i++) {
        const on = i < (canoe.cargo || 0);
        placeInstance(canoe.bundles, i, i % 2 ? 0.28 : -0.28, on ? 0.4 : -4, 0.08 - (i >> 1) * 0.22, on ? 1 : 0.01, on ? 1 : 0.01, on ? 1 : 0.01, 0);
      }
      canoe.bundles.instanceMatrix.needsUpdate = true;
    }
  }
  const canoeRay = (window.THREE && window.THREE.Raycaster) ? new window.THREE.Raycaster() : null;
  const canoeCamOrigin = new K.Vector3();
  const canoeCamWant = new K.Vector3();
  const canoeCamDir = new K.Vector3();
  function dampFactor(rate, dt) {
    const step = Math.min(0.05, Math.max(0, Number.isFinite(dt) ? dt : 0.016));
    return 1 - Math.exp(-rate * step);
  }
  function aimCanoe(dt) {
    if (!canoe) return;
    const reduce = reduceMotion();
    const uNow = Number.isFinite(canoe.u) ? canoe.u : 0;
    const sideNow = Number.isFinite(canoe.side) ? canoe.side : 0;
    const want = uNow - CAM_BACK;
    const step = Math.min(0.05, Math.max(0, Number.isFinite(dt) ? dt : 0.016));
    if (!Number.isFinite(canoe.camU)) canoe.camU = want;
    canoe.camU = reduce ? want : canoe.camU + (want - canoe.camU) * dampFactor(11.9, step);
    const back = riverFrame(canoe.camU);
    const look = riverFrame(uNow + CAM_AHEAD);
    const cam = canoe.cam;
    if (!cam) return;
    const lean = reduce ? 0 : Math.max(-0.16, Math.min(0.16, (canoe.yaw || 0) * 0.7));
    const shake = canoe.feel && canoe.feel.offset ? canoe.feel.offset() : null;
    const wantX = back.x + back.rx * sideNow * 0.3 + (shake ? shake.x : 0);
    const wantY = CAM_UP + (shake ? shake.y : 0);
    const wantZ = back.z + back.rz * sideNow * 0.3;
    let camX = wantX, camY = wantY, camZ = wantZ;
    if (canoeRay && canoe.clearTargets && canoe.clearTargets.length && canoe.boat) {
      const bf = riverFrame(uNow);
      canoeCamOrigin.set(bf.x + bf.rx * sideNow, 1.35, bf.z + bf.rz * sideNow);
      canoeCamWant.set(wantX, wantY, wantZ);
      canoeCamDir.subVectors(canoeCamWant, canoeCamOrigin);
      const dist = canoeCamDir.length();
      if (dist > 0.5) {
        canoeCamDir.multiplyScalar(1 / dist);
        canoeRay.set(canoeCamOrigin, canoeCamDir);
        canoeRay.near = 0.1;
        canoeRay.far = dist;
        const hits = canoeRay.intersectObjects(canoe.clearTargets, false);
        let targetClear = dist;
        if (hits && hits.length && hits[0].distance < dist) {
          targetClear = Math.max(1.8, hits[0].distance - 0.45);
        }
        if (!Number.isFinite(canoe.camClear) || reduce || step === 0) {
          canoe.camClear = targetClear;
        } else {
          const rate = targetClear < canoe.camClear ? 14 : 8;
          canoe.camClear += (targetClear - canoe.camClear) * dampFactor(rate, step);
        }
        const safe = Math.min(dist, Math.max(1.8, canoe.camClear));
        if (safe < dist - 0.01) {
          camX = canoeCamOrigin.x + canoeCamDir.x * safe;
          camY = Math.max(1.6, canoeCamOrigin.y + canoeCamDir.y * safe);
          camZ = canoeCamOrigin.z + canoeCamDir.z * safe;
        }
      }
    }
    cam.up.set(Math.sin(lean), Math.cos(lean), 0);
    cam.position.set(camX, camY, camZ);
    if (cam.lookAt) cam.lookAt(look.x, 0.6, look.z);
  }
  function tierSpec() {
    const name = (canoe && canoe.tier) || "apprentice";
    if (name === "master" && masterOpen()) return { name: "master", speed: 1.12, draw: 0.72, gap: 5.2, archers: 2 };
    if (name === "journeyman") return { name: "journeyman", speed: 1.06, draw: 1, gap: 7, archers: 1 };
    return { name: "apprentice", speed: 1, draw: 1.15, gap: 9, archers: 1 };
  }
  function masterOpen() {
    const s = state();
    return !!(s && s.v53 && s.v53.canoeMaster);
  }
  function resetRun(tier) {
    if (!canoe) return;
    canoe.tier = tier || "apprentice";
    if (canoe.tier === "master" && !masterOpen()) canoe.tier = "apprentice";
    canoe.cargo = 4;
    canoe.combo = 0;
    canoe.lastEddy = -999;
    canoe.gotEddy = {};
    canoe.boost = 0;
    canoe.drag = 0;
    canoe.duckT = 0;
    canoe.duckCD = 0;
    canoe.portT = 0;
    canoe.ported = false;
    canoe.portWindow = false;
    canoe.lift = 0;
    canoe.vol = null;
    canoe.vWait = 6;
    canoe.stuck = 0;
    canoe.misses = { arrow: 0, rock: 0, portage: 0 };
    canoe.time = 0;
    canoe.splashT = 0;
    canoe.prevSwing = 0;
    canoe.recapShown = false;
    canoe.runner = window.CAKit && CAKit.runner ? CAKit.runner.makeRunner({
      W: 3.4, speed: 0, lat: 4.2, pr: 0.45, lean: 0.6,
      player: { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 } }
    }) : null;
    if (canoe.runner) canoe.runner.px = 0;
  }
  function canoeAction() {
    if (!canoe || !canoeOn || canoe.paused || session) return;
    if (canoe.portWindow && canoe.portT <= 0 && !canoe.ported) {
      canoe.ported = true;
      canoe.portWindow = false;
      canoe.portT = 3.4;
      if (canoe.sfx) canoe.sfx.play("wood");
      return;
    }
    if (canoe.portT > 0 || canoe.duckCD > 0) return;
    canoe.duckT = 0.9;
    canoe.duckCD = 1.15;
    if (canoe.feel) canoe.feel.press();
    if (canoe.sfx) canoe.sfx.play("click");
  }
  function endVolley() {
    if (!canoe || !canoe.vol) return;
    canoe.vol = null;
    canoe.vWait = tierSpec().gap;
  }
  function landVolley(x) {
    if (Math.abs(canoe.side - x) >= 1.15 || canoe.portT > 0) {
      const rf = riverFrame(canoe.u);
      canoe.missRing = { x: rf.x + rf.rx * x, z: rf.z + rf.rz * x, t: 0.55 };
      if (canoe.sfx) canoe.sfx.play("splash");
      return;
    }
    canoe.stuck += 1;
    if (canoe.duckT > 0) {
      if (canoe.sfx) canoe.sfx.play("thunk");
      if (canoe.feel) canoe.feel.startShake(0.08, 0.04);
      return;
    }
    canoe.cargo = Math.max(0, canoe.cargo - 1);
    canoe.misses.arrow += 1;
    if (canoe.sfx) canoe.sfx.play("thunk");
    if (canoe.feel) { canoe.feel.startHitStop(0.06); canoe.feel.startShake(0.12, 0.07); }
  }
  function startVolley() {
    const tier = tierSpec();
    canoe.vol = {
      ph: "draw",
      t: 0,
      n: tier.archers,
      draw: tier.draw,
      ring: [canoe.side, CAKit.clamp(canoe.side + (canoe.side >= 0 ? -1.8 : 1.8), -3.2, 3.2)]
    };
    if (canoe.sfx) canoe.sfx.play("warn");
  }
  function stepVolley(dt) {
    const tier = tierSpec();
    if (!canoe.vol) {
      if (canoe.u > 90 && canoe.portT <= 0 && !canoe.portWindow && (tier.archers > 1 || !inRapids(canoe.u))) {
        canoe.vWait -= dt;
        if (canoe.vWait <= 0) startVolley();
      }
      return;
    }
    const vol = canoe.vol;
    vol.t += dt;
    if (vol.ph === "draw") {
      vol.ring[0] = canoe.side;
      if (vol.n > 1) vol.ring[1] = CAKit.clamp(canoe.side + (canoe.side >= 0 ? -1.8 : 1.8), -3.2, 3.2);
      if (vol.t >= vol.draw) {
        vol.ph = "fly";
        vol.t = 0;
        if (canoe.sfx) canoe.sfx.play("whoosh");
      }
    } else if (vol.t >= 0.7) {
      for (let i = 0; i < vol.n; i++) landVolley(vol.ring[i]);
      endVolley();
    }
  }
  function updateRideHud() {
    const el = document.getElementById("arch-ride");
    if (!el) return;
    el.style.display = canoeOn ? "block" : "none";
    if (!canoeOn || !canoe) return;
    const tier = tierSpec();
    el.textContent = "Bundles " + canoe.cargo + "  ·  " + tier.name + "  ·  Eddies " + (canoe.combo || 0) + (canoe.portWindow ? "  ·  Portage" : "");
  }
  function storyArt() {
    if (storyArt.url) return storyArt.url;
    const c = document.createElement("canvas");
    c.width = 480;
    c.height = 150;
    const g = c.getContext("2d");
    const sky = g.createLinearGradient(0, 0, 0, 90);
    sky.addColorStop(0, "#6e9ebe");
    sky.addColorStop(1, "#d7e4c8");
    g.fillStyle = sky;
    g.fillRect(0, 0, 480, 150);
    g.fillStyle = "#6a8a48";
    g.beginPath();
    g.moveTo(0, 78);
    g.quadraticCurveTo(120, 58, 240, 74);
    g.quadraticCurveTo(360, 90, 480, 64);
    g.lineTo(480, 150);
    g.lineTo(0, 150);
    g.fill();
    g.fillStyle = "#1f6480";
    g.beginPath();
    g.moveTo(0, 96);
    g.quadraticCurveTo(160, 78, 300, 100);
    g.quadraticCurveTo(400, 112, 480, 92);
    g.lineTo(480, 150);
    g.lineTo(0, 150);
    g.fill();
    g.fillStyle = "#c4a06a";
    g.beginPath();
    g.ellipse(250, 108, 54, 12, -0.15, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#1f3b78";
    g.beginPath();
    g.ellipse(214, 92, 10, 16, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#f2cf5b";
    g.beginPath();
    g.arc(214, 76, 7, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#8a5a32";
    g.beginPath();
    g.ellipse(286, 96, 9, 14, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#1a100c";
    g.beginPath();
    g.arc(286, 82, 6, 0, Math.PI * 2);
    g.fill();
    storyArt.url = c.toDataURL("image/png");
    return storyArt.url;
  }
  function recapText() {
    if (!canoe) return TRUTH;
    const secs = Math.max(0, Math.round(canoe.time || 0));
    const clock = Math.floor(secs / 60) + ":" + String(secs % 60).padStart(2, "0");
    return canoe.cargo + " bundles saved. " + clock + ". " + tierSpec().name + ". " + TRUTH;
  }
  function showRecap() {
    ensureCard();
    if (canoe && canoeOn) canoe.paused = true;
    card.style.top = "12px";
    card.style.maxHeight = "calc(100vh - 320px)";
    card.style.overflow = "hidden";
    card.style.display = "flex";
    card.style.flexDirection = "column";
    card.innerHTML = `<div style="font-weight:800;flex:0 0 auto">On the Missouri</div><div style="overflow:auto;min-height:0;flex:1 1 auto"><img alt="A canoe on the Missouri" src="${storyArt()}" style="display:block;width:100%;height:88px;object-fit:cover;border-radius:12px;margin:8px 0"/><p style="font-weight:800;margin:6px 0">${esc(recapText().split(". ").slice(0, 3).join(". "))}.</p><p>${esc(TRUTH)}</p></div><button type="button" id="arch-done" style="flex:0 0 auto;margin-bottom:0">Back to the dock</button>`;
    document.getElementById("arch-done").onclick = () => { closeCard(); stopCanoe(true); };
  }
  function openTierSelect() {
    if (!inside || canoeOn) return false;
    if (!attempt || !attempt.done[0]) return false;
    ensureCard();
    const master = masterOpen();
    card.style.display = "block";
    card.innerHTML = `<div style="font-weight:800">Pick a tier</div><p>Tiers pay 0 coins. Master opens after the first win.</p><button type="button" data-tier="apprentice">Apprentice</button><button type="button" data-tier="journeyman">Journeyman</button><button type="button" data-tier="master" ${master ? "" : "disabled"}>Master${master ? "" : " · locked"}</button>`;
    card.querySelectorAll("button[data-tier]").forEach((btn) => {
      btn.onclick = () => {
        if (btn.disabled) return;
        closeCard();
        startCanoe(btn.getAttribute("data-tier"));
      };
    });
    return true;
  }
  function stepCanoe(dt) {
    if (!canoe || canoe.paused || session) return;
    const stepDt = canoe.feel ? canoe.feel.tick(dt) : dt;
    if (stepDt === 0) { placeBoat(); aimCanoe(0); updateRideHud(); return; }
    const fwd = (held.w || held.up ? 1 : 0) - (held.z || held.down ? 1 : 0);
    const steer = (held.s || held.right ? 1 : 0) - (held.a || held.left ? 1 : 0);
    const tier = tierSpec();
    let target = fwd * CRUISE * tier.speed;
    if (fwd > 0 && inRapids(canoe.u)) target *= 1.28;
    if (canoe.boost > 0) target *= 1.38;
    if (canoe.duckT > 0) target *= 0.7;
    if (canoe.portT > 0) target *= 0.55;
    if (canoe.drag > 0) target *= 0.65;
    canoe.speed += (target - canoe.speed) * dampFactor(2.4, stepDt);
    if (canoe.runner) {
      canoe.runner.speed = 0;
      if (canoe.portT > 0) {
        canoe.runner.vx = 0;
        canoe.yaw = 0;
      } else {
        canoe.runner.update(stepDt, { x: canoe.duckT > 0 ? 0 : steer, y: 0 });
        canoe.side = canoe.runner.px;
        canoe.yaw = Math.max(-0.55, Math.min(0.55, canoe.runner.vx * 0.16));
      }
    } else {
      canoe.yaw = Math.max(-0.55, Math.min(0.55, canoe.yaw + steer * stepDt * 1.4));
      if (!steer) canoe.yaw *= Math.exp(-2.45 * stepDt);
      canoe.side = Math.max(-3.4, Math.min(3.4, canoe.side + canoe.yaw * Math.max(0.35, canoe.speed) * stepDt * 0.45));
    }
    if (canoe.boost > 0) canoe.boost = Math.max(0, canoe.boost - stepDt);
    if (canoe.drag > 0) canoe.drag = Math.max(0, canoe.drag - stepDt);
    if (canoe.duckT > 0) canoe.duckT = Math.max(0, canoe.duckT - stepDt);
    if (canoe.duckCD > 0) canoe.duckCD = Math.max(0, canoe.duckCD - stepDt);
    const before = canoe.u;
    canoe.time = (canoe.time || 0) + stepDt;
    canoe.u += canoe.speed * stepDt;
    let inEddy = false;
    EDDIES.forEach((e) => {
      if (canoe.gotEddy[e.u]) return;
      if (Math.abs(e.u - canoe.u) < 2.2 && Math.abs(e.side - canoe.side) < 1.15) {
        canoe.gotEddy[e.u] = 1;
        inEddy = true;
        canoe.boost = 1.5;
        canoe.combo = canoe.u - canoe.lastEddy < 55 ? canoe.combo + 1 : 1;
        canoe.lastEddy = canoe.u;
        if (canoe.sfx) {
          canoe.sfx.play("splash");
          canoe.sfx.play("ok");
        }
        if (canoe.feel) canoe.feel.markOk(0.2);
      }
    });
    if (canoe.portT > 0) {
      canoe.portT = Math.max(0, canoe.portT - stepDt);
      canoe.lift = Math.max(0, Math.min(1, Math.min(canoe.portT, 3.4 - canoe.portT) * 2));
      canoe.side = CAKit.lerp(canoe.side, 6.4, Math.min(1, stepDt * 8));
      if (canoe.runner) canoe.runner.px = canoe.side;
    } else canoe.lift = 0;
    if (!canoe.ported && canoe.u >= PORT_U && canoe.u <= PORT_U + PORT_SPAN) canoe.portWindow = true;
    else if (canoe.portWindow && canoe.u > PORT_U + PORT_SPAN && !canoe.ported) {
      canoe.portWindow = false;
      canoe.cargo = Math.max(0, canoe.cargo - 1);
      canoe.misses.portage += 1;
      canoe.speed *= 0.5;
    }
    if (canoe.portT <= 0) {
      HAZARDS.forEach((h) => {
        if (inEddy) return;
        if (Math.abs(h.u - canoe.u) < 2.2 && Math.abs(h.side - canoe.side) < 1.05) {
          canoe.side = Math.max(-3.4, Math.min(3.4, canoe.side + (canoe.side >= h.side ? 0.8 : -0.8)));
          if (canoe.runner) canoe.runner.px = canoe.side;
          canoe.speed *= 0.4;
          canoe.hit += 1;
          canoe.misses.rock = 1;
          if (!reduceMotion()) splashCount += 1;
          if (canoe.sfx) canoe.sfx.play("splash");
          if (canoe.feel) { canoe.feel.startHitStop(0.04); canoe.feel.startShake(0.12, 0.07); }
        }
      });
    }
    stepVolley(stepDt);
    PICKUPS.forEach((p, i) => {
      if (canoe.got[i]) return;
      if (Math.abs(p.u - canoe.u) < 2 && Math.abs(p.side - canoe.side) < 1.1) canoe.got[i] = 1;
    });
    if (attempt && attempt.done[0] && !attempt.done[1] && before < CP[0] && canoe.u >= CP[0]) openCheckpoint(1);
    else if (attempt && attempt.done[1] && !attempt.done[2] && before < CP[1] && canoe.u >= CP[1]) openCheckpoint(2);
    if (canoe.flow && !isMotionPaused()) {
      canoe.flow.offset.y = (canoe.flow.offset.y - stepDt * 0.35) % 1;
      canoe.flow.offset.x = Math.sin((canoe.u || 0) * 0.05) * 0.04;
    }
    if (canoe.missRing && canoe.missRing.t > 0) canoe.missRing.t = Math.max(0, canoe.missRing.t - stepDt);
    if (canoe.rapidsUniform) {
      const rWant = inRapids(canoe.u) ? 1 : 0;
      canoe.rapidsUniform.value += (rWant - canoe.rapidsUniform.value) * dampFactor(3.5, stepDt);
    }
    if (canoe.speedUniform) canoe.speedUniform.value = Math.max(0, canoe.speed);
    if (canoe.rippleTime && !window.__videoPause && !reduceMotion()) {
      canoe.rippleTime.value += stepDt;
    }
    if (canoe.cam && !reduceMotion()) {
      const fovTarget = 55 + (inRapids(canoe.u) ? 4 : 0) + (canoe.boost > 0 ? 5 : 0);
      if (Math.abs(canoe.cam.fov - fovTarget) > 0.05) {
        canoe.cam.fov += (fovTarget - canoe.cam.fov) * dampFactor(5.0, stepDt);
        if (canoe.cam.updateProjectionMatrix) canoe.cam.updateProjectionMatrix();
      }
    }
    if (canoe.paddle) {
      const swing = Math.sin(canoe.u * 0.42);
      const crouch = canoe.duckT > 0 ? 1 : 0;
      if (canoe.prevSwing > 0.15 && swing < canoe.prevSwing && canoe.speed > 6) canoe.splashT = 0.32;
      canoe.prevSwing = swing;
      if (canoe.splashT > 0) canoe.splashT = Math.max(0, canoe.splashT - stepDt);
      canoe.paddle.rotation.z = -0.45 - Math.max(0, swing) * 0.85;
      canoe.paddle.rotation.x = swing * 0.2 + crouch * 0.8;
      if (canoe.riders) {
        canoe.riders.position.y = 0.28 - crouch * 0.34;
        canoe.riders.rotation.x = crouch * 0.95;
      }
    }
    if (canoe.wake && window.CAKit && CAKit.look) {
      const overCruise = Math.max(0, Math.abs(canoe.speed) - CRUISE) / 8;
      const moving = Math.max(0.2, Math.min(1.45, Math.abs(canoe.speed) / 14 + overCruise * 0.35));
      for (let i = 0; i < 16; i++) {
        const p = CAKit.look.wakePuff(i, canoe.u);
        const sc = p.s * moving;
        placeInstance(canoe.wake, i, p.x, p.y, p.z, sc, sc * 0.85, sc, -Math.PI / 2);
      }
      canoe.wake.instanceMatrix.needsUpdate = true;
    }
    if (canoe.glints && window.CAKit && CAKit.look) {
      for (let i = 0; i < 8; i++) {
        const g = CAKit.look.glint(i, canoe.u);
        const f = riverFrame(canoe.u + g.along);
        placeInstance(canoe.glints, i, f.x + f.rx * (canoe.side * 0.2 + g.side), 0.14, f.z + f.rz * (canoe.side * 0.2 + g.side), g.s, g.s, g.s, -Math.PI / 2);
      }
      canoe.glints.instanceMatrix.needsUpdate = true;
    }
    if (canoe.splash) {
      const s = canoe.splashT || 0;
      for (let i = 0; i < 3; i++) {
        const sc = s > 0 ? 0.35 + (1 - s / 0.32) * 0.45 : 0.001;
        placeInstance(canoe.splash, i, 0.42 + (i - 1) * 0.16, 0.18 + i * 0.04, -0.15 - i * 0.08, sc, sc * 0.6, sc, -Math.PI / 2);
      }
      canoe.splash.instanceMatrix.needsUpdate = true;
    }
    // Removed per-frame CPU bank vertex-color loop to save iPad frame budget.
    if (canoe.spray) {
      const wet = inRapids(canoe.u);
      for (let i = 0; i < 5; i++) {
        const t = (canoe.u * 0.2 + i * 0.18) % 1;
        const fan = (i - 2) * 0.28;
        const sc = wet ? 0.85 + t * 0.45 : 0.001;
        placeYaw(canoe.spray, i, Math.sin(fan) * (0.55 + t * 0.35), wet ? 0.32 + t * 0.22 : -4, 1.72 + t * 0.28, sc, sc * 0.55, sc, Math.PI);
      }
      canoe.spray.instanceMatrix.needsUpdate = true;
    }
    if (inRapids(canoe.u) && canoe.sfx && Math.sin(canoe.u * 0.5) > 0.92) canoe.sfx.play("paddle");
    placeBoat();
    aimCanoe(stepDt);
    updateRideHud();
    if (canoe.u >= FINISH && attempt && attempt.done[2] && !canoe.recapShown) {
      canoe.recapShown = true;
      canoe.paused = true;
      showRecap();
    }
  }
  function startCanoe(tier) {
    if (!inside || canoeOn) return false;
    if (!attempt || !attempt.done[0]) return false;
    if (!canoe) buildCanoe();
    resetRun(tier || canoe.tier || "apprentice");
    canoe.u = 0;
    canoe.side = 0;
    canoe.yaw = 0;
    canoe.speed = 0;
    canoe.camU = -CAM_BACK;
    canoe.paused = false;
    canoe.got = {};
    canoeOn = true;
    if (window.InteriorRoom) window.InteriorRoom.rest(null, { skipRestore: true });
    window.__MG_OPEN = 1;
    if (CA.renderer && CA.renderer.setClearColor) {
      canoe.clear = new K.Color();
      if (CA.renderer.getClearColor) CA.renderer.getClearColor(canoe.clear);
      CA.renderer.setClearColor(0xb7d0e4, 1);
    }
    showPad(true);
    closeCard();
    placeBoat();
    aimCanoe();
    return true;
  }
  function stopCanoe(backToDock) {
    canoeOn = false;
    window.__MG_OPEN = 0;
    if (canoe && canoe.clear && CA.renderer && CA.renderer.setClearColor) CA.renderer.setClearColor(canoe.clear, 1);
    if (canoe && CA.camera && canoe.prevAspect) {
      CA.camera.aspect = canoe.prevAspect;
      CA.camera.fov = canoe.prevFov;
      if (CA.camera.updateProjectionMatrix) CA.camera.updateProjectionMatrix();
    }
    showPad(false);
    updateRideHud();
    if (window.CAKit && CAKit.input) CAKit.input.clearHeld();
    else Object.keys(held).forEach((k) => { held[k] = 0; });
    disposeCanoe();
    if (backToDock && inside) stand(AX + 5.2, 0, AZ + 3.6, Math.PI);
    if (inside) pin();
  }

  function followShadow() {
    if (!shadows || !CA.captain) return;
    const lx = CA.captain.position.x - AX;
    const lz = CA.captain.position.z - AZ;
    placeInstance(shadows, 1, lx, 0.12, lz, 1, 1, 1, -Math.PI / 2);
    shadows.instanceMatrix.needsUpdate = true;
  }

  function frame() {
    if (canoeOn && canoe && canoe.alive) {
      const now = performance.now();
      const dt = Math.min(0.05, (now - (frame.then || now)) / 1000);
      frame.then = now;
      if (!window.__archHold && !window.__videoPause) stepCanoe(dt || 0);
      if (CA.renderer && canoe.cam) CA.renderer.render(canoe.scene, canoe.cam);
      return;
    }
    frame.then = performance.now();
    if (guide && inside && !isMotionPaused()) {
      const cam = window.__archCam;
      const tx = cam ? cam.x : (CA.captain ? CA.captain.position.x : AX + GUIDE.x);
      const tz = cam ? cam.z : (CA.captain ? CA.captain.position.z : AZ + GUIDE.z + 1);
      guide.rotation.y = Math.atan2(tx - (AX + GUIDE.x), tz - (AZ + GUIDE.z));
    }
    if (inside) followShadow();
    if (inside && window.__archCam && CA.camera && !canoeOn) {
      const cam = window.__archCam;
      CA.camera.position.set(cam.x, cam.y, cam.z);
      CA.camera.lookAt(cam.lx, cam.ly, cam.lz);
    }
    if (inside && CA.captain && benchStops.length) {
      const p = CA.captain.position;
      benchStops.forEach((g) => {
        const dx = p.x - g.x;
        const dz = p.z - g.z;
        const dist = Math.hypot(dx, dz);
        const keep = g.r + 0.45;
        if (dist < keep) {
          const ux = dist > 1e-4 ? dx / dist : 1;
          const uz = dist > 1e-4 ? dz / dist : 0;
          p.x = g.x + ux * keep;
          p.z = g.z + uz * keep;
        }
      });
    }
    if (inside && !canoeOn && window.InteriorRoom) {
      pin();
      window.InteriorRoom.soften(CA.camera, interior);
    }
    if (inside && !canoeOn) {
      CA.scene.children.forEach((ch) => {
        if (ch === interior || ch === CA.captain || ch.isLight) return;
        if (ch.visible) ch.visible = false;
      });
    }
    if (window.__shotMute) { showPrompt(""); return; }
    if (!ownsPrompt()) { showPrompt(""); return; }
    if (session) { showPrompt(""); return; }
    if (nearDoor()) { showPrompt("door"); return; }
    const hit = nearestSpot();
    showPrompt(hit ? hit.st.label : "");
  }

  window.__monumentGround = (function (prev) {
    return function (x, z) {
      if (inside && window.InteriorRoom) {
        return window.InteriorRoom.ground(x, z, {
          minX: AX - 7.4, maxX: AX + 7.6, minZ: AZ - 5.6, maxZ: AZ + 6.2, floor: 0, ceil: 7, margin: 0.55
        });
      }
      if (inside && Math.hypot(x - AX, z - AZ) < 40) return 0;
      return prev ? prev(x, z) : null;
    };
  })(window.__monumentGround);

  const renderScene = CA.renderer.render.bind(CA.renderer);
  CA.renderer.render = function (scene, camera) {
    if (inside && scene === CA.scene) sealOutdoor();
    if (scene === CA.scene) worldRenders += 1;
    return renderScene(scene, camera);
  };

  function ySpan(pred) {
    let min = 1e9;
    let max = -1e9;
    if (!guide) return { min: 0, max: 0 };
    guide.traverse((o) => {
      if (!o.geometry || !o.geometry.attributes || !pred(o)) return;
      const arr = o.geometry.attributes.position.array;
      let y0 = 0;
      let p = o;
      while (p && p !== guide.parent) { y0 += p.position.y; p = p.parent; }
      const sy = o.scale ? o.scale.y : 1;
      for (let i = 1; i < arr.length; i += 3) {
        const y = y0 + arr[i] * sy;
        if (y < min) min = y;
        if (y > max) max = y;
      }
    });
    return { min: min, max: max };
  }
  function proportions() {
    const head = ySpan((o) => o.name === "arch-head");
    const legs = ySpan((o) => o.name === "arch-leg");
    const all = ySpan(() => true);
    const tot = Math.max(0.001, all.max - all.min);
    const headH = head.max - head.min;
    const legH = legs.max - legs.min;
    return {
      headH: headH, legH: legH, tot: tot,
      headFrac: headH / tot, legFrac: legH / tot,
      bigHead: headH / tot > 0.2,
      stubby: legH / tot < 0.42
    };
  }

  function pose(name) {
    const shots = {
      lobby: { x: AX, y: 1.6, z: AZ + 5.05, lx: AX, ly: 1.68, lz: AZ - 5.1, hideCaptain: true },
      window: { x: AX - 0.55, y: 1.4, z: AZ - 2.05, lx: AX - 0.8, ly: 1.55, lz: AZ - 6.32, hideCaptain: true },
      guide: { x: AX - 3.55, y: 1.45, z: AZ + 2.35, lx: AX + GUIDE.x, ly: 1.35, lz: AZ + GUIDE.z, hideCaptain: true },
      close: { x: AX + GUIDE.x + 0.78, y: 1.52, z: AZ + GUIDE.z + 0.82, lx: AX + GUIDE.x + 0.02, ly: 1.56, lz: AZ + GUIDE.z, hideCaptain: true }
    };
    const shot = shots[name];
    if (shot && guide && (name === "close" || name === "guide")) {
      guide.rotation.y = Math.atan2(shot.x - (AX + GUIDE.x), shot.z - (AZ + GUIDE.z));
    }
    return shot || null;
  }

  function mulMat(a, b, o) {
    const e = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        e[c * 4 + r] = a[r] * b[o + c * 4] + a[4 + r] * b[o + c * 4 + 1] + a[8 + r] * b[o + c * 4 + 2] + a[12 + r] * b[o + c * 4 + 3];
      }
    }
    return e;
  }
  function rayTri(ox, oy, oz, dx, dy, dz, ax, ay, az, bx, by, bz, cx, cy, cz) {
    const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
    const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (det > -1e-7 && det < 1e-7) return null;
    const inv = 1 / det;
    const tx = ox - ax, ty = oy - ay, tz = oz - az;
    const u = (tx * px + ty * py + tz * pz) * inv;
    if (u < 0 || u > 1) return null;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
    const v = (dx * qx + dy * qy + dz * qz) * inv;
    if (v < 0 || u + v > 1) return null;
    const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
    return t > 0.03 ? t : null;
  }
  function skipMesh(mesh) {
    if (!mesh || mesh === CA.captain) return true;
    const ud = mesh.userData || {};
    if (ud.occlude === "skip") return true;
    if (ud.monumentId) return true;
    if (mesh.name === "arch-shadow" || mesh.name === "arch-canoe-shadow") return true;
    return false;
  }
  function collectTris(mesh, skip, out) {
    if (!mesh.visible || skip.has(mesh) || skipMesh(mesh)) return;
    if (!mesh.geometry || !mesh.geometry.attributes || !mesh.geometry.attributes.position) return;
    const mat = mesh.material;
    if (mat && mat.transparent && mat.opacity < 0.85) return;
    const pos = mesh.geometry.attributes.position.array;
    const index = mesh.geometry.index ? mesh.geometry.index.array : null;
    const count = mesh.isInstancedMesh ? mesh.count : 1;
    mesh.updateWorldMatrix(true, false);
    const world = mesh.matrixWorld.elements;
    for (let n = 0; n < count; n++) {
      const e = mesh.isInstancedMesh ? mulMat(world, mesh.instanceMatrix.array, n * 16) : world;
      const grab = (i) => {
        const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
        return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
      };
      const nTri = index ? index.length / 3 : pos.length / 9;
      for (let t = 0; t < nTri; t++) {
        const ia = index ? index[t * 3] : t * 3;
        const ib = index ? index[t * 3 + 1] : t * 3 + 1;
        const ic = index ? index[t * 3 + 2] : t * 3 + 2;
        const a = grab(ia), b = grab(ib), c = grab(ic);
        out.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      }
    }
  }
  function closest(tris, ox, oy, oz, dx, dy, dz, limit) {
    let best = limit;
    for (let i = 0; i < tris.length; i += 9) {
      const t = rayTri(ox, oy, oz, dx, dy, dz, tris[i], tris[i + 1], tris[i + 2], tris[i + 3], tris[i + 4], tris[i + 5], tris[i + 6], tris[i + 7], tris[i + 8]);
      if (t != null && t < best) best = t;
    }
    return best;
  }
  function cover(stop) {
    const shot = pose(stop === "guide" ? "guide" : "window");
    if (shot && window.InteriorRoom && interior && CA.camera) {
      const prev = CA.camera.position.clone();
      const prevNear = CA.camera.near;
      CA.camera.position.set(shot.x, shot.y, shot.z);
      window.InteriorRoom.soften(CA.camera, interior);
      CA.camera.position.copy(prev);
      CA.camera.near = prevNear;
      if (CA.camera.updateProjectionMatrix) CA.camera.updateProjectionMatrix();
    }
    const names = stop === "guide" ? ["arch-figure"] : ["arch-window"];
    const roots = [];
    if (interior) interior.traverse((o) => { if (names.indexOf(o.name) >= 0) roots.push(o); });
    const skip = new Set();
    roots.forEach((r) => r.traverse((o) => skip.add(o)));
    if (CA.captain) skip.add(CA.captain);
    const hero = [];
    const other = [];
    roots.forEach((r) => r.traverse((o) => collectTris(o, new Set(), hero)));
    if (interior) interior.traverse((o) => collectTris(o, skip, other));
    const ox = shot.x, oy = shot.y, oz = shot.z;
    const fdx = shot.lx - ox, fdy = shot.ly - oy, fdz = shot.lz - oz;
    const flen = Math.hypot(fdx, fdy, fdz) || 1;
    const fx = fdx / flen, fy = fdy / flen, fz = fdz / flen;
    let seen = 0;
    let blocked = 0;
    for (let iy = 0; iy < 4; iy++) {
      for (let ix = 0; ix < 5; ix++) {
        const u = (ix - 2) * 0.12;
        const v = (iy - 1.5) * 0.1;
        const sx = ox + fx * flen + u;
        const sy = oy + fy * flen + v;
        const sz = oz + fz * flen;
        const dx = sx - ox, dy = sy - oy, dz = sz - oz;
        const len = Math.hypot(dx, dy, dz) || 1;
        const tHero = closest(hero, ox, oy, oz, dx / len, dy / len, dz / len, 80);
        if (tHero >= 79) continue;
        seen++;
        const tOther = closest(other, ox, oy, oz, dx / len, dy / len, dz / len, tHero);
        if (tOther < tHero - 0.05) blocked++;
      }
    }
    return { stop: stop, seen: seen, blocked: blocked, fraction: seen ? blocked / seen : 1, policy: "rings,landmarks,hero" };
  }

  function peopleClear() {
    const cams = ["lobby", "window", "guide"];
    return [{ id: "sacagawea", x: GUIDE.x, z: GUIDE.z }].map((p) => {
      let min = 1e9;
      let camera = "";
      cams.forEach((n) => {
        const s = pose(n);
        const d = Math.hypot(s.x - (AX + p.x), s.z - (AZ + p.z));
        if (d < min) { min = d; camera = n; }
      });
      return { id: p.id, x: p.x, z: p.z, min: Math.round(min * 100) / 100, camera: camera, clear: min >= 1.35 };
    });
  }

  const actBtn = document.getElementById("act");
  if (actBtn) {
    actListener = (e) => {
      if (!ownsPrompt()) return;
      e.preventDefault();
      e.stopPropagation();
      act();
    };
    actBtn.addEventListener("click", actListener, true);
  }
  document.addEventListener("keydown", onKey, true);
  document.addEventListener("keyup", onKey, true);
  if (window.CAInput) CAInput.watch({
    down: function () { return Object.keys(held).some(function (k) { return held[k]; }); },
    release: function () { Object.keys(held).forEach(function (k) { held[k] = 0; }); }
  });

  function bootLoop() {
    if (disposed) return;
    try { frame(); } catch (err) { window.__archErr = String(err && err.message || err); }
    if (!disposed) rafId = requestAnimationFrame(bootLoop);
  }

  const boot = Promise.all([
    texFrom("assets/textures/granite-001a.jpg"),
    fetch("assets/characters/kenney-sacagawea.bin").then((r) => r.arrayBuffer()),
    new Promise((resolve) => {
      const wait = () => {
        if (disposed) return resolve();
        if (findDoor()) resolve();
        else waitRafId = requestAnimationFrame(wait);
      };
      wait();
    })
  ]).then(([granite, bodyBuf]) => {
    if (disposed) return;
    mapsReady = granite;
    humanBake = parseProp(bodyBuf);
    rafId = requestAnimationFrame(bootLoop);
  }).catch((err) => {
    window.__archErr = String(err && err.message || err);
  });

  function dispose() {
    if (disposed) return;
    disposed = true;
    stopSpeech();
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    if (waitRafId) { cancelAnimationFrame(waitRafId); waitRafId = 0; }
    if (fadeRaf) { cancelAnimationFrame(fadeRaf); fadeRaf = 0; }
    document.removeEventListener("keydown", onKey, true);
    document.removeEventListener("keyup", onKey, true);
    if (actBtn && actListener) {
      actBtn.removeEventListener("click", actListener, true);
      actListener = null;
    }
    disposeLobby();
    if (CA.renderer) CA.renderer.render = renderScene;
    [card, cardStyle, promptEl, fadeEl, padEl, leaveEl, rideEl].forEach((el) => {
      if (el && el.parentNode) el.parentNode.removeChild(el);
    });
    card = null; cardStyle = null; promptEl = null; fadeEl = null; padEl = null; leaveEl = null; rideEl = null;
  }

  window.ArchInterior = {
    ready: boot,
    PASSAGE: PASSAGE,
    QUESTIONS: QUESTIONS,
    enter: enter,
    exit: exit,
    inside: () => inside,
    door: () => doorWorld,
    exteriorHidden: () => {
      if (!inside || !interior || !interior.visible) return false;
      let shown = 0;
      CA.scene.children.forEach((ch) => {
        if (ch === interior || ch === CA.captain || ch.isLight) return;
        if (ch.visible) shown++;
      });
      return shown === 0;
    },
    words: () => PASSAGE.split(/\s+/).filter(Boolean).length,
    trip: () => ({ fade: true, sparkle: false, ms: 500, reduceSame: true }),
    openReading: openReading,
    answer: (i) => { if (session) choose(i); },
    attempt: () => attempt,
    ownsPrompt: ownsPrompt,
    pose: pose,
    cover: cover,
    coverPolicy: () => "rings,landmarks,hero",
    peopleClear: peopleClear,
    proportions: proportions,
    shadows: () => (shadows ? 2 : 0),
    usesIslandSeed: () => false,
    covered: () => !!(canoeOn || window.__archHold),
    worldRenders: () => worldRenders,
    spots: spots,
    isMotionPaused: isMotionPaused,
    dispose: dispose,
    canoe: {
      start: startCanoe,
      stop: () => stopCanoe(true),
      on: () => canoeOn,
      tick: (dt) => {
        if (!canoeOn) return;
        const n = Math.max(1, Math.ceil(dt / 0.05));
        const h = dt / n;
        for (let i = 0; i < n; i++) stepCanoe(h);
      },
      state: () => canoe ? { u: canoe.u, side: canoe.side, speed: canoe.speed, paused: canoe.paused, hit: canoe.hit, got: Object.keys(canoe.got).length, river: canoe.river, cargo: canoe.cargo, tier: canoe.tier, combo: canoe.combo, duck: canoe.duckT, volley: canoe.vol ? canoe.vol.ph : "", portage: canoe.portT > 0, portWindow: canoe.portWindow, boost: canoe.boost, drag: canoe.drag, misses: { arrow: canoe.misses.arrow, rock: canoe.misses.rock, portage: canoe.misses.portage }, yaw: canoe.yaw } : null,
      spec: () => ({ cruise: CRUISE, back: CAM_BACK, up: CAM_UP, ahead: CAM_AHEAD, hazards: HAZARDS.map((h) => h.u), pickups: PICKUPS.length, river: "missouri" }),
      hold: (axes) => { Object.keys(held).forEach((k) => { held[k] = 0; }); Object.keys(axes || {}).forEach((k) => { held[k] = axes[k] ? 1 : 0; }); },
      seek: (u, side) => {
        if (!canoe) return;
        canoe.u = u;
        if (side != null) {
          canoe.side = side;
          if (canoe.runner) canoe.runner.px = side;
        }
        canoe.camU = u - CAM_BACK;
        placeBoat();
        aimCanoe();
      },
      splash: () => splashCount,
      prepare() {
        if (!canoe) buildCanoe();
        if (!canoe) return false;
        placeBoat();
        aimCanoe();
        return true;
      },
      scene: () => (canoe ? canoe.scene : null),
      render: () => { if (canoe && CA.renderer) CA.renderer.render(canoe.scene, canoe.cam); },
      npcInLane: () => 0,
      hasArch: () => false,
      held: () => Object.assign({}, held),
      clearHeld: () => { if (window.CAKit && CAKit.input) CAKit.input.clearHeld(); else Object.keys(held).forEach((k) => { held[k] = 0; }); },
      duck: () => canoeAction(),
      setTier: (name) => {
        if (!canoe && inside) buildCanoe();
        if (name === "master" && !masterOpen()) return false;
        if (canoe) canoe.tier = name;
        return true;
      },
      masterOpen: () => masterOpen(),
      tiers: () => openTierSelect(),
      recap: () => recapText(),
      showRecap: () => showRecap(),
      forceVolley: (phase) => {
        if (!canoe) return;
        startVolley();
        if (phase === "fly") { canoe.vol.ph = "fly"; canoe.vol.t = 0.2; }
        else canoe.vol.t = canoe.vol.draw * 0.7;
        placeBoat();
      }
    }
  };
})();
