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
  const GUIDE = { x: -5.15, z: 0.85, yaw: 0.7 };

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
    { t: "Eero Saarinen\ndesigned the Arch", x: -7.35, z: -2.2, ry: Math.PI / 2 },
    { t: "Built 1963 to 1965\nFeb 12 to Oct 28", x: -7.35, z: 0.4, ry: Math.PI / 2 },
    { t: "630 feet tall\nand 630 feet wide", x: -7.35, z: 2.8, ry: Math.PI / 2 },
    { t: "Stainless steel skin", x: 7.35, z: -2.2, ry: -Math.PI / 2 },
    { t: "A catenary curve\nthe shape of a hanging chain", x: 7.35, z: 0.5, ry: -Math.PI / 2 },
    { t: "Westward expansion\nNations already lived here", x: 7.35, z: 3.0, ry: -Math.PI / 2 }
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
  let session = null;
  let attempt = null;
  let card = null;
  let promptEl = null;
  let fadeEl = null;
  let guide = null;
  let shadows = null;
  let made = [];
  let worldRenders = 0;
  let canoe = null;
  let canoeOn = false;
  let splashCount = 0;
  const held = { w: 0, z: 0, a: 0, s: 0, up: 0, down: 0, left: 0, right: 0, d: 0 };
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
  function reduceMotion() {
    if (window.CAReduceMotion) return true;
    const s = state();
    return !!(s && s.reduceMotion);
  }
  function clearedFlag() {
    const s = state();
    return !!(s.v53 && s.v53.cleared && s.v53.cleared.arch);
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
    g.fillStyle = "#d5dee6";
    g.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 64) {
      g.fillStyle = x % 128 === 0 ? "#b7c3ce" : "#e7eef3";
      g.fillRect(x, 0, 3, 512);
    }
    for (let i = 0; i < 1800; i++) {
      const x = (i * 47) % 512;
      const y = (i * 91) % 512;
      g.fillStyle = i % 2 ? "rgba(255,255,255,0.18)" : "rgba(80,96,110,0.15)";
      g.fillRect(x, y, 2, 1);
    }
    const tex = new K.CanvasTex(c);
    tex.colorSpace = "srgb";
    tex.wrapS = 1000;
    tex.wrapT = 1000;
    tex.repeat.set(2, 2);
    tex.needsUpdate = true;
    return tex;
  }

  function paintFloor(granite) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 512;
    const g = c.getContext("2d");
    g.fillStyle = "#b7b1a6";
    g.fillRect(0, 0, 512, 512);
    if (granite && granite.image) g.drawImage(granite.image, 0, 0, 512, 512);
    else {
      for (let i = 0; i < 2200; i++) {
        const x = (i * 73) % 512;
        const y = (i * 131) % 512;
        g.fillStyle = i % 3 === 0 ? "#d9d3c8" : "#8d877c";
        g.fillRect(x, y, 2, 2);
      }
    }
    const tex = new K.CanvasTex(c);
    tex.colorSpace = "srgb";
    tex.wrapS = 1000;
    tex.wrapT = 1000;
    tex.repeat.set(6, 5);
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
    const sky = g.createLinearGradient(0, 0, 0, 220);
    sky.addColorStop(0, "#9ec8e6");
    sky.addColorStop(1, "#e7d7b4");
    g.fillStyle = sky;
    g.fillRect(0, 0, 1024, 512);
    g.fillStyle = "#8ea36a";
    g.beginPath();
    g.moveTo(0, 250);
    g.quadraticCurveTo(180, 190, 360, 230);
    g.quadraticCurveTo(520, 160, 700, 220);
    g.quadraticCurveTo(860, 180, 1024, 240);
    g.lineTo(1024, 512);
    g.lineTo(0, 512);
    g.fill();
    g.fillStyle = "#6e8a52";
    for (let i = 0; i < 9; i++) {
      const x = 40 + i * 110;
      g.beginPath();
      g.moveTo(x, 300 - (i % 3) * 16);
      g.lineTo(x + 70, 230 - (i % 2) * 20);
      g.lineTo(x + 140, 310);
      g.fill();
    }
    g.fillStyle = "#2f4a2c";
    for (let i = 0; i < 14; i++) {
      const x = 30 + (i * 73) % 960;
      const y = 250 + (i % 4) * 18;
      g.beginPath();
      g.arc(x, y, 16 + (i % 3) * 4, Math.PI, 0);
      g.fill();
      g.fillRect(x - 2, y, 4, 18);
    }
    g.fillStyle = "#c4a36a";
    g.fillRect(0, 360, 1024, 152);
    g.fillStyle = "#8f7344";
    for (let i = 0; i < 40; i++) {
      g.fillRect((i * 97) % 1024, 370 + (i % 5) * 12, 18, 3);
    }
    g.strokeStyle = "#6d84a4";
    g.lineWidth = 28;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(520, 0);
    g.bezierCurveTo(500, 140, 560, 260, 470, 430);
    g.stroke();
    g.strokeStyle = "#7d6a45";
    g.lineWidth = 22;
    g.beginPath();
    g.moveTo(0, 200);
    g.bezierCurveTo(180, 240, 300, 320, 470, 410);
    g.stroke();
    g.fillStyle = "#5c4630";
    for (let i = 0; i < 7; i++) {
      const x = 80 + i * 28;
      const y = 400;
      g.beginPath();
      g.ellipse(x, y, 11, 6, -0.4, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#3a2a1c";
      g.beginPath();
      g.arc(x + 9, y - 2, 3.2, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#5c4630";
    }
    g.fillStyle = "#6a4a2c";
    g.fillRect(250, 392, 70, 8);
    g.fillRect(282, 360, 3, 34);
    g.fillStyle = "#d9c7a2";
    g.beginPath();
    g.moveTo(285, 360);
    g.lineTo(312, 376);
    g.lineTo(285, 384);
    g.fill();
    g.strokeStyle = "rgba(226,232,236,0.85)";
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(8, 40);
    g.quadraticCurveTo(70, 120, 18, 430);
    g.stroke();
    g.beginPath();
    g.moveTo(1010, 30);
    g.quadraticCurveTo(940, 150, 1006, 440);
    g.stroke();
    const tex = new K.CanvasTex(c);
    tex.colorSpace = "srgb";
    tex.needsUpdate = true;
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
    const mesh = new K.Mesh(new K.Plane(w || 1.35, (w || 1.35) * (c.height / c.width)), new K.Lambert({ map: tex }));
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

  function shellMesh(mat) {
    const pos = [];
    const idx = [];
    pushBox(pos, idx, 0, 2.15, 5.82, 16, 4.3, 0.28);
    pushBox(pos, idx, -7.86, 2.15, 0, 0.28, 4.3, 12);
    pushBox(pos, idx, 7.86, 2.15, 0, 0.28, 4.3, 12);
    pushBox(pos, idx, 0, 0.12, 5.7, 15.4, 0.24, 0.18);
    pushBox(pos, idx, -7.7, 0.12, 0, 0.16, 0.24, 11.4);
    pushBox(pos, idx, 7.7, 0.12, 0, 0.16, 0.24, 11.4);
    pushBox(pos, idx, 0, 1.05, 5.68, 15.2, 0.08, 0.1);
    pushBox(pos, idx, -7.68, 1.05, 0, 0.1, 0.08, 11.2);
    pushBox(pos, idx, 7.68, 1.05, 0, 0.1, 0.08, 11.2);
    pushBox(pos, idx, 0, 0.42, -5.72, 15.2, 0.36, 0.46);
    for (let i = 0; i < 8; i++) {
      const z = -4.2 + i * 1.15;
      const y = 3.55 + (i / 7) * 0.7;
      pushBox(pos, idx, 0, y, z, 15.2, 0.16, 0.55);
    }
    pushBox(pos, idx, -2.15, 0.55, 3.15, 0.12, 1.1, 0.12);
    pushBox(pos, idx, 2.15, 0.55, 3.15, 0.12, 1.1, 0.12);
    pushBox(pos, idx, 0, 0.72, 3.15, 4.3, 0.06, 0.06);
    pushBox(pos, idx, -4.2, 0.95, 1.6, 0.7, 0.08, 0.5);
    pushBox(pos, idx, -4.2, 0.48, 1.35, 0.08, 0.9, 0.08);
    pushBox(pos, idx, -4.2, 0.48, 1.85, 0.08, 0.9, 0.08);
    pushBox(pos, idx, 3.4, 0.42, -1.1, 0.7, 0.55, 0.7);
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return add(geo, mat, 0, 0, 0, interior, "arch-shell");
  }

  function buildGuide(parent) {
    const skin = new K.Lambert({ color: 0xc68642, emissive: 0x8a5a2e, emissiveIntensity: 0.28 });
    const hair = new K.Lambert({ color: 0x2a160c, emissive: 0x140a06, emissiveIntensity: 0.15 });
    const hide = new K.Lambert({ color: 0x8d5a32, emissive: 0x3a2414, emissiveIntensity: 0.12 });
    const hideDark = new K.Lambert({ color: 0x6b4224 });
    const white = new K.Lambert({ color: 0xf4f1ea });
    const pupil = new K.Lambert({ color: 0x1a120c });
    guide = new K.Group();
    guide.name = "arch-figure";
    guide.position.set(GUIDE.x, 0, GUIDE.z);
    guide.userData.packKeep = 1;
    parent.add(guide);
    const legL = add(lathe([[0.09, 0], [0.11, 0.2], [0.12, 0.45], [0.13, 0.7], [0.14, 0.86]], 8), skin, -0.1, 0.02, 0, guide, "arch-leg");
    const legR = add(lathe([[0.09, 0], [0.11, 0.2], [0.12, 0.45], [0.13, 0.7], [0.14, 0.86]], 8), skin, 0.1, 0.02, 0, guide, "arch-leg");
    legL.userData.part = "leg";
    legR.userData.part = "leg";
    add(ell(0.07, 0.045, 0.12), new K.Lambert({ color: 0x4a2e1b }), -0.1, 0.04, 0.05, guide, "arch-foot");
    add(ell(0.07, 0.045, 0.12), new K.Lambert({ color: 0x4a2e1b }), 0.1, 0.04, 0.05, guide, "arch-foot");
    add(lathe([[0.2, 0.38], [0.36, 0.5], [0.4, 0.7], [0.28, 0.92], [0.2, 1.02]], 10), hide, 0, 0, 0, guide, "arch-dress");
    add(lathe([[0.16, 0.95], [0.2, 1.15], [0.18, 1.32]], 8), hideDark, 0, 0, 0, guide, "arch-yoke");
    add(lathe([[0.055, 0.9], [0.05, 1.05], [0.045, 1.22]], 6), skin, 0, 0, 0.02, guide, "arch-neck");
    add(lathe([[0.055, 0], [0.06, 0.2], [0.05, 0.42]], 6), skin, -0.26, 0.78, 0.02, guide, "arch-arm");
    add(lathe([[0.055, 0], [0.06, 0.2], [0.05, 0.42]], 6), skin, 0.26, 0.78, 0.02, guide, "arch-arm");
    const head = add(ell(0.115, 0.13, 0.12), skin, 0, 1.5, 0.02, guide, "arch-head");
    head.userData.part = "head";
    add(ell(0.035, 0.028, 0.04), skin, 0, 1.47, 0.13, guide, "arch-nose");
    add(ell(0.04, 0.055, 0.02), skin, -0.12, 1.48, 0, guide, "arch-ear");
    add(ell(0.04, 0.055, 0.02), skin, 0.12, 1.48, 0, guide, "arch-ear");
    add(ell(0.034, 0.02, 0.012), white, -0.045, 1.54, 0.1, guide, "arch-eye");
    add(ell(0.034, 0.02, 0.012), white, 0.045, 1.54, 0.1, guide, "arch-eye");
    add(ell(0.014, 0.014, 0.01), pupil, -0.045, 1.538, 0.112, guide, "arch-pupil");
    add(ell(0.014, 0.014, 0.01), pupil, 0.045, 1.538, 0.112, guide, "arch-pupil");
    add(ell(0.04, 0.012, 0.012), hair, -0.045, 1.575, 0.09, guide, "arch-brow");
    add(ell(0.04, 0.012, 0.012), hair, 0.045, 1.575, 0.09, guide, "arch-brow");
    add(ell(0.12, 0.06, 0.12), hair, 0, 1.6, -0.01, guide, "arch-hair");
    add(lathe([[0.03, 0], [0.034, 0.2], [0.028, 0.48]], 6), hair, 0.02, 1.05, -0.14, guide, "arch-braid");
    add(ell(0.05, 0.012, 0.02), hideDark, 0, 1.22, 0.1, guide, "arch-belt");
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
    add(new K.Box(16, 0.16, 12), floorMat, 0, 0.08, 0, interior, "arch-floor");
    const steel = std({ color: 0xffffff, map: paintSteel(), roughness: 0.35, metalness: 0.72, emissive: 0x9aabb8, emissiveIntensity: 0.18 });
    shellMesh(steel);
    const frameMat = std({ color: 0xd5dee6, roughness: 0.28, metalness: 0.8, emissive: 0xaebcc8, emissiveIntensity: 0.2 });
    const frames = new K.Instanced(new K.Box(0.08, 1, 0.08), frameMat, 28);
    frames.name = "arch-frames";
    frames.userData.packKeep = 1;
    interior.add(frames);
    track(frames);
    let n = 0;
    const lean = -0.32;
    for (let i = 0; i < 9; i++) {
      const x = -6.4 + i * 1.6;
      placeInstance(frames, n++, x, 1.55, -5.55, 1, 2.05, 2.4, lean);
    }
    placeInstance(frames, n++, 0, 2.52, -5.78, 150, 0.12, 2.2, lean);
    frames.count = n;
    frames.instanceMatrix.needsUpdate = true;
    const west = paintWest();
    const cardMesh = add(new K.Plane(15.2, 4.6), new K.Lambert({ map: west }), 0, 1.7, -6.15, interior, "arch-window");
    cardMesh.userData.hero = "window";
    const rug = add(new K.Box(4.2, 0.02, 2.4), new K.Lambert({ color: 0x8c3b2a }), 0, 0.18, 1.4, interior, "arch-rug");
    rug.userData.occlude = "skip";
    add(new K.Plane(1.3, 1.8), new K.Lambert({ color: 0xc4a36a }), -7.55, 2.3, -3.4, interior, "arch-cloth").rotation.y = Math.PI / 2;
    const bench = new K.Instanced(new K.Box(1.4, 0.45, 0.45), new K.Lambert({ color: 0x6d4c2f }), 4);
    bench.name = "arch-bench";
    bench.userData.packKeep = 1;
    interior.add(bench);
    track(bench);
    placeInstance(bench, 0, -6.7, 0.4, -1.2, 1, 1, 1, 0);
    placeInstance(bench, 1, -6.7, 0.4, 1.5, 1, 1, 1, 0);
    placeInstance(bench, 2, 6.7, 0.4, -1.2, 1, 1, 1, 0);
    placeInstance(bench, 3, 6.7, 0.4, 1.5, 1, 1, 1, 0);
    bench.instanceMatrix.needsUpdate = true;
    PLAQUES.forEach((p) => plaque(p.t, interior, p.x, 1.55, p.z, 1.25, p.ry));
    plaque("E · Read the passage", interior, 0, 1.15, 2.55, 1.15, 0);
    plaque("E · Take the canoe\nThe Missouri only", interior, 6.15, 1.2, 4.55, 1.35, -Math.PI / 2);
    plaque("E · Go back down", interior, 0, 1.35, 5.55, 1.4, Math.PI);
    const model = add(lathe([[0.05, 0], [0.42, 0.15], [0.62, 0.55], [0.35, 0.95], [0.08, 1.15]], 8), frameMat, 3.4, 0.7, -1.1, interior, "arch-model");
    model.scale.set(0.7, 0.55, 0.35);
    buildGuide(interior);
    guide.userData.hero = "guide";
    shadows = new K.Instanced(new K.Circle(0.42, 12), new K.Basic({ color: 0x1a1c1e, transparent: true, opacity: 0.35, depthWrite: false }), 2);
    shadows.name = "arch-shadow";
    shadows.userData.packKeep = 1;
    shadows.userData.occlude = "skip";
    interior.add(shadows);
    track(shadows);
    placeInstance(shadows, 0, GUIDE.x, 0.03, GUIDE.z, 1, 1, 1, -Math.PI / 2);
    placeInstance(shadows, 1, 0, 0.03, 2.2, 1, 1, 1, -Math.PI / 2);
    shadows.instanceMatrix.needsUpdate = true;
    fillLight = new K.PointLight(0xfff1dc, 0, 22);
    fillLight.position.set(0, 3.4, 1.2);
    fillLight.name = "arch-fill";
    interior.add(fillLight);
    faceLight = new K.PointLight(0xfff6ea, 0, 6);
    faceLight.position.set(GUIDE.x + 1.1, 1.7, GUIDE.z + 1.2);
    faceLight.name = "arch-face";
    interior.add(faceLight);
    spots.length = 0;
    spots.push({ id: "read", x: AX, z: AZ + 2.15, label: "E · Read the passage" });
    spots.push({ id: "dock", x: AX + 5.7, z: AZ + 4.3, label: "E · Take the canoe" });
    spots.push({ id: "out", x: AX, z: AZ + 5.15, label: "E · Go back down" });
  }

  function disposeLobby() {
    made.forEach((mesh) => {
      if (mesh.geometry && mesh.geometry.dispose) mesh.geometry.dispose();
      const mat = mesh.material;
      if (mat) {
        if (mat.map && mat.map.dispose) mat.map.dispose();
        if (mat.dispose) mat.dispose();
      }
    });
    made = [];
    if (interior && interior.parent) interior.parent.remove(interior);
    interior = null;
    guide = null;
    shadows = null;
    fillLight = null;
    faceLight = null;
    if (canoe && canoe.scene) {
      canoe.alive = false;
      canoe = null;
    }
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
    });
    if (CA.renderer) {
      savedExposure = CA.renderer.toneMappingExposure;
      savedTone = CA.renderer.toneMapping;
      CA.renderer.toneMapping = 4;
      CA.renderer.toneMappingExposure = 1.05;
    }
    if (CA.camera) {
      savedFov = CA.camera.fov;
      CA.camera.fov = 55;
      if (CA.camera.updateProjectionMatrix) CA.camera.updateProjectionMatrix();
    }
    if (fillLight) fillLight.intensity = 1.7;
    if (faceLight) faceLight.intensity = 1.2;
  }

  function showWorld() {
    if (vault) {
      vault.children.slice().forEach((ch) => CA.scene.add(ch));
      vault = null;
    }
    CA.scene.fog = savedFog;
    CA.scene.background = savedBg;
    if (interior) interior.visible = false;
    savedLights.forEach((s) => { s.o.intensity = s.i; });
    savedLights = [];
    if (savedExposure != null && CA.renderer) {
      CA.renderer.toneMappingExposure = savedExposure;
      if (savedTone != null) CA.renderer.toneMapping = savedTone;
    }
    savedExposure = null;
    if (CA.camera && savedFov != null) {
      CA.camera.fov = savedFov;
      if (CA.camera.updateProjectionMatrix) CA.camera.updateProjectionMatrix();
      savedFov = null;
    }
    if (fillLight) fillLight.intensity = 0;
    if (faceLight) faceLight.intensity = 0;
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
  function fadeThrough(swap) {
    const el = fadeElNode();
    el.dataset.ms = "500";
    el.dataset.sparkle = "0";
    el.style.transition = "none";
    el.style.opacity = "1";
    swap();
    requestAnimationFrame(() => {
      el.style.transition = "opacity 0.5s linear";
      el.style.opacity = "0";
    });
  }

  function enter() {
    if (inside || !doorWorld || !doorWorld.mesh.visible) return false;
    if (!interior) buildLobby();
    fadeThrough(() => {
      hideWorld();
      ensureDisk();
      inside = true;
      stand(AX, 0, AZ + 3.1, Math.PI);
    });
    return true;
  }
  function exit() {
    if (!inside || !doorWorld) return false;
    if (canoeOn) stopCanoe(false);
    const back = doorWorld;
    if (attempt && !attempt.paid && !clearedFlag()) attempt = null;
    fadeThrough(() => {
      inside = false;
      dropDisk();
      showWorld();
      closeCard();
      disposeLobby();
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
    card.style.cssText = "display:none;position:fixed;left:50%;top:4vh;transform:translateX(-50%);width:min(560px,94vw);max-height:58vh;overflow:auto;background:#f7f1e6;color:#2b2118;border:4px solid #5c6b76;border-radius:16px;padding:14px;z-index:40;font:16px/1.4 Georgia,serif;box-shadow:0 12px 28px rgba(0,0,0,.28)";
    const css = document.createElement("style");
    css.textContent = "#arch-pass{max-height:28vh;overflow-y:auto;padding-right:8px;margin:8px 0 12px}#arch-card button{display:block;width:100%;margin:6px 0;padding:10px;border-radius:10px;border:2px solid #3d4a54;background:#fff;text-align:left;font:16px/1.35 Georgia,serif}#arch-card .arch-next{width:auto;background:#3d4a54;color:#fff}#arch-prompt{position:fixed;left:50%;bottom:108px;transform:translateX(-50%);background:rgba(30,40,48,.9);color:#fff;padding:6px 12px;border-radius:14px;z-index:6;font:600 14px Georgia,serif;display:none}#arch-pad{position:fixed;left:0;right:0;bottom:12px;z-index:32;display:none;pointer-events:none}#arch-pad button{pointer-events:auto;width:76px;height:76px;margin:6px;border-radius:16px;border:3px solid #1e2830;background:#f4efe4;font:700 15px Georgia,serif}#arch-pad .arch-left{position:fixed;left:12px;bottom:18px}#arch-pad .arch-right{position:fixed;right:12px;bottom:18px}#arch-leave{position:fixed;top:12px;right:12px;z-index:33;display:none;min-width:88px;min-height:64px;border-radius:14px;border:3px solid #1e2830;background:#f4efe4;font:700 16px Georgia,serif}";
    document.head.appendChild(css);
    document.body.appendChild(card);
    promptEl = document.createElement("div");
    promptEl.id = "arch-prompt";
    document.body.appendChild(promptEl);
    const pad = document.createElement("div");
    pad.id = "arch-pad";
    pad.innerHTML = '<div class="arch-left"><button type="button" data-k="w">Forward</button><button type="button" data-k="z">Back</button></div><div class="arch-right"><button type="button" data-k="a">Left</button><button type="button" data-k="s">Right</button></div>';
    document.body.appendChild(pad);
    pad.querySelectorAll("button").forEach((btn) => {
      const k = btn.getAttribute("data-k");
      const down = (e) => { e.preventDefault(); held[k] = 1; };
      const up = (e) => { e.preventDefault(); held[k] = 0; };
      btn.addEventListener("pointerdown", down);
      btn.addEventListener("pointerup", up);
      btn.addEventListener("pointerleave", up);
    });
    const leave = document.createElement("button");
    leave.id = "arch-leave";
    leave.type = "button";
    leave.textContent = "Leave";
    leave.onclick = () => stopCanoe(true);
    document.body.appendChild(leave);
  }
  function showPad(on) {
    ensureCard();
    const pad = document.getElementById("arch-pad");
    pad.style.display = on ? "block" : "none";
    pad.querySelectorAll("button").forEach((b) => {
      b.style.setProperty("width", "76px", "important");
      b.style.setProperty("height", "76px", "important");
      b.style.setProperty("display", on ? "inline-block" : "none", "important");
    });
    const leave = document.getElementById("arch-leave");
    leave.style.setProperty("display", on ? "block" : "none", "important");
    leave.style.setProperty("min-height", "64px", "important");
    leave.style.setProperty("min-width", "88px", "important");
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
  function openReading() {
    ensureCard();
    const a = ensureAttempt();
    if (a.done[0]) {
      card.style.display = "block";
      card.innerHTML = `<div style="font-weight:800">Sacagawea</div><p>The river was already a road for many nations. The dock has the canoe.</p><button type="button" id="arch-close">Close</button>`;
      document.getElementById("arch-close").onclick = closeCard;
      return;
    }
    session = { phase: "read", i: 0, where: "lobby" };
    card.style.display = "block";
    card.innerHTML = `<div style="font-weight:800">Sacagawea, guide</div><p>A Shoshone woman and an interpreter. Many nations already lived on the river.</p><div id="arch-pass">${esc(PASSAGE)}</div><button type="button" class="arch-next" id="arch-go">Questions</button><button type="button" id="arch-close">Close</button>`;
    document.getElementById("arch-go").onclick = () => { session.phase = "ask"; renderQ(); };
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
      choices: [item.explanation, "The opposite is true", "Skip the count", "The river pays a coin"],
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
    const buttons = shown.choices.map((choice, i) => `<button type="button" data-i="${i}">${esc(choice)}</button>`).join("");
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
      a.paid = true;
      persist();
    } else a.paid = true;
    const paid = firstRound ? " +" + gain + " coins. Your passport has a stamp." : " You already finished this lesson, so this round did not pay again.";
    card.style.display = "block";
    card.innerHTML = `<div style="font-weight:800">Lesson complete</div><p>${perfect ? "A perfect first try." : "Round complete."}${paid}</p><button type="button" id="arch-done">Back to the dock</button>`;
    document.getElementById("arch-done").onclick = () => {
      closeCard();
      stopCanoe(true);
    };
    session = null;
    if (canoe) canoe.paused = true;
  }
  function closeCard() {
    session = null;
    if (card) card.style.display = "none";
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
    if (hit.st.id === "dock") return startCanoe();
    if (hit.st.id === "out") return exit();
  }
  function onKey(e) {
    if (canoeOn) {
      const map = { KeyW: "w", KeyZ: "z", KeyA: "a", KeyS: "s", ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", KeyD: "d" };
      const k = map[e.code];
      if (!k) return;
      if (e.code === "KeyD") held.d = e.type === "keydown" ? 1 : 0;
      else held[k] = e.type === "keydown" ? 1 : 0;
      e.preventDefault();
      return;
    }
    if (e.type !== "keydown") return;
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
    const sun = new K.PointLight(0xfff6ea, 2.2, 0);
    sun.position.set(40, 80, 20);
    scene.add(sun);
    const fill = new K.PointLight(0xd7e6f5, 0.8, 0);
    fill.position.set(-30, 20, 80);
    scene.add(fill);
    const waterPos = [];
    const waterCol = [];
    const waterIdx = [];
    const steps = 80;
    for (let i = 0; i <= steps; i++) {
      const u = (i / steps) * FINISH;
      const f = riverFrame(u);
      const half = 7.5;
      const mud = inRapids(u) ? 0.15 : 0;
      waterPos.push(f.x + f.rx * half, 0, f.z + f.rz * half, f.x - f.rx * half, 0, f.z - f.rz * half);
      waterCol.push(0.45 + mud, 0.5, 0.32, 0.45 + mud, 0.5, 0.32);
    }
    for (let i = 0; i < steps; i++) {
      const a = i * 2;
      waterIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const waterGeo = new K.Geo();
    waterGeo.setAttribute("position", new K.Attr(new Float32Array(waterPos), 3));
    waterGeo.setAttribute("color", new K.Attr(new Float32Array(waterCol), 3));
    waterGeo.setIndex(waterIdx);
    waterGeo.computeVertexNormals();
    const water = new K.Mesh(waterGeo, new K.Basic({ vertexColors: true }));
    water.name = "arch-water";
    scene.add(water);
    const bank = new K.Instanced(new K.Box(3.2, 1.1, 3.2), new K.Basic({ color: 0x6e8a52 }), 40);
    bank.name = "arch-bank";
    scene.add(bank);
    for (let i = 0; i < 40; i++) {
      const u = i * 9;
      const f = riverFrame(u);
      const side = i % 2 ? 9.2 : -9.2;
      const h = 0.6 + (i % 3) * 0.35;
      placeInstance(bank, i, f.x + f.rx * side, h * 0.3, f.z + f.rz * side, 1, h, 1, 0);
    }
    bank.instanceMatrix.needsUpdate = true;
    const rocks = new K.Instanced(new K.Sphere(0.7, 7, 5), new K.Basic({ color: 0x8a8178 }), HAZARDS.length);
    rocks.name = "arch-rocks";
    scene.add(rocks);
    HAZARDS.forEach((h, i) => {
      const f = riverFrame(h.u);
      const s = h.kind === "log" ? 1.4 : 1;
      placeInstance(rocks, i, f.x + f.rx * h.side, 0.25, f.z + f.rz * h.side, s, h.kind === "log" ? 0.35 : 0.7, h.kind === "log" ? 0.45 : 0.8, 0);
    });
    rocks.instanceMatrix.needsUpdate = true;
    const boat = new K.Group();
    boat.name = "arch-canoe";
    const hull = new K.Mesh(lathe([[0.05, 1.5], [0.42, 0.7], [0.48, 0], [0.42, -0.7], [0.05, -1.5]], 10), new K.Basic({ color: 0x6b4224 }));
    hull.rotation.x = Math.PI / 2;
    boat.add(hull);
    const paddler = new K.Group();
    paddler.name = "arch-paddler";
    const skin = new K.Basic({ color: 0xc68642 });
    const body = new K.Mesh(ell(0.18, 0.28, 0.14), new K.Basic({ color: 0x8d5a32 }));
    body.position.y = 0.55;
    const head = new K.Mesh(ell(0.1, 0.11, 0.1), skin);
    head.position.y = 0.95;
    paddler.add(body);
    paddler.add(head);
    boat.add(paddler);
    const shade = new K.Mesh(new K.Circle(0.55, 10), new K.Basic({ color: 0x1a1c1e, transparent: true, opacity: 0.35, depthWrite: false }));
    shade.rotation.x = -Math.PI / 2;
    shade.position.y = 0.02;
    shade.name = "arch-canoe-shadow";
    shade.userData.occlude = "skip";
    boat.add(shade);
    boat.scale.setScalar(1.8);
    scene.add(boat);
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
      spec: { cruise: CRUISE, back: CAM_BACK, up: CAM_UP, ahead: CAM_AHEAD }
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
    canoe.boat.position.set(f.x + f.rx * canoe.side, 0.15, f.z + f.rz * canoe.side);
    canoe.boat.rotation.y = Math.atan2(f.fx, f.fz);
  }
  function aimCanoe() {
    if (!canoe) return;
    const reduce = reduceMotion();
    const want = canoe.u - CAM_BACK;
    canoe.camU = reduce ? want : canoe.camU + (want - canoe.camU) * 0.18;
    const back = riverFrame(canoe.camU);
    const look = riverFrame(canoe.u + CAM_AHEAD);
    const cam = canoe.cam;
    cam.up.set(0, 1, 0);
    cam.position.set(back.x + back.rx * canoe.side * 0.3, CAM_UP, back.z + back.rz * canoe.side * 0.3);
    if (cam.lookAt) cam.lookAt(look.x, 0.6, look.z);
  }
  function stepCanoe(dt) {
    if (!canoe || canoe.paused || session) return;
    const fwd = (held.w || held.up ? 1 : 0) - (held.z || held.down ? 1 : 0);
    const steer = (held.s || held.right ? 1 : 0) - (held.a || held.left ? 1 : 0);
    let target = fwd * CRUISE;
    if (fwd > 0 && inRapids(canoe.u)) target *= 1.18;
    canoe.speed += (target - canoe.speed) * Math.min(1, dt * 2.4);
    canoe.yaw = Math.max(-0.55, Math.min(0.55, canoe.yaw + steer * dt * 1.4));
    if (!steer) canoe.yaw *= 0.96;
    canoe.side = Math.max(-3.4, Math.min(3.4, canoe.side + canoe.yaw * Math.max(0.35, canoe.speed) * dt * 0.45));
    const before = canoe.u;
    canoe.u += canoe.speed * dt;
    HAZARDS.forEach((h) => {
      if (Math.abs(h.u - canoe.u) < 2.2 && Math.abs(h.side - canoe.side) < 1.05) {
        canoe.side = Math.max(-3.4, Math.min(3.4, canoe.side + (canoe.side >= h.side ? 0.8 : -0.8)));
        canoe.speed *= 0.4;
        canoe.hit += 1;
        if (!reduceMotion()) splashCount += 1;
      }
    });
    PICKUPS.forEach((p, i) => {
      if (canoe.got[i]) return;
      if (Math.abs(p.u - canoe.u) < 2 && Math.abs(p.side - canoe.side) < 1.1) canoe.got[i] = 1;
    });
    if (attempt && attempt.done[0] && !attempt.done[1] && before < CP[0] && canoe.u >= CP[0]) openCheckpoint(1);
    else if (attempt && attempt.done[1] && !attempt.done[2] && before < CP[1] && canoe.u >= CP[1]) openCheckpoint(2);
    else if (canoe.u >= FINISH && attempt && attempt.done[2]) stopCanoe(true);
    placeBoat();
    aimCanoe();
  }
  function startCanoe() {
    if (!inside || canoeOn) return false;
    if (!attempt || !attempt.done[0]) return false;
    if (!canoe) buildCanoe();
    canoe.u = 0;
    canoe.side = 0;
    canoe.yaw = 0;
    canoe.speed = 0;
    canoe.camU = -CAM_BACK;
    canoe.paused = false;
    canoe.got = {};
    canoeOn = true;
    window.__MG_OPEN = 1;
    if (CA.renderer && CA.renderer.setClearColor) {
      canoe.clear = new K.Color();
      if (CA.renderer.getClearColor) CA.renderer.getClearColor(canoe.clear);
      CA.renderer.setClearColor(0x9ec8e6, 1);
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
    Object.keys(held).forEach((k) => { held[k] = 0; });
    if (backToDock && inside) stand(AX + 5.2, 0, AZ + 3.6, Math.PI);
  }

  function followShadow() {
    if (!shadows || !CA.captain) return;
    const lx = CA.captain.position.x - AX;
    const lz = CA.captain.position.z - AZ;
    placeInstance(shadows, 1, lx, 0.03, lz, 1, 1, 1, -Math.PI / 2);
    shadows.instanceMatrix.needsUpdate = true;
  }

  function frame() {
    if (canoeOn && canoe && canoe.alive) {
      const now = performance.now();
      const dt = Math.min(0.05, (now - (frame.then || now)) / 1000);
      frame.then = now;
      if (!window.__archHold) stepCanoe(dt || 0);
      if (CA.renderer && canoe.cam) CA.renderer.render(canoe.scene, canoe.cam);
      return;
    }
    frame.then = performance.now();
    if (guide && inside) {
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
    if (inside && !canoeOn) {
      CA.scene.children.forEach((ch) => {
        if (ch === interior || ch === CA.captain || ch.isLight) return;
        if (ch.visible) ch.visible = false;
      });
    }
    if (window.__shotMute) { showPrompt(""); return; }
    if (!ownsPrompt()) return;
    if (session) { showPrompt(""); return; }
    if (nearDoor()) { showPrompt("door"); return; }
    const hit = nearestSpot();
    showPrompt(hit ? hit.st.label : "");
  }

  window.__monumentGround = (function (prev) {
    return function (x, z) {
      if (inside && Math.hypot(x - AX, z - AZ) < 40) return 0;
      return prev ? prev(x, z) : null;
    };
  })(window.__monumentGround);

  window.CAWorldCovered = function () {
    return !!(canoeOn || window.__archHold);
  };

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
      lobby: { x: AX, y: 1.7, z: AZ + 2.6, lx: AX, ly: 1.55, lz: AZ - 6, hideCaptain: true },
      window: { x: AX - 0.6, y: 1.42, z: AZ - 2.2, lx: AX - 0.8, ly: 1.5, lz: AZ - 6.3, hideCaptain: true },
      guide: { x: AX - 3.55, y: 1.45, z: AZ + 2.35, lx: AX + GUIDE.x, ly: 1.35, lz: AZ + GUIDE.z, hideCaptain: true },
      close: { x: AX + GUIDE.x + 0.35, y: 1.55, z: AZ + GUIDE.z + 1.05, lx: AX + GUIDE.x, ly: 1.52, lz: AZ + GUIDE.z, hideCaptain: true }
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
    actBtn.addEventListener("click", (e) => {
      if (!ownsPrompt()) return;
      e.preventDefault();
      e.stopPropagation();
      act();
    }, true);
  }
  document.addEventListener("keydown", onKey, true);
  document.addEventListener("keyup", onKey, true);

  function bootLoop() {
    try { frame(); } catch (err) { window.__archErr = String(err && err.message || err); }
    requestAnimationFrame(bootLoop);
  }

  const boot = Promise.all([
    texFrom("assets/textures/granite-001a.jpg"),
    new Promise((resolve) => {
      const wait = () => { if (findDoor()) resolve(); else requestAnimationFrame(wait); };
      wait();
    })
  ]).then(([granite]) => {
    mapsReady = granite;
    requestAnimationFrame(bootLoop);
  }).catch((err) => {
    window.__archErr = String(err && err.message || err);
  });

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
    worldRenders: () => worldRenders,
    spots: spots,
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
      state: () => canoe ? { u: canoe.u, side: canoe.side, speed: canoe.speed, paused: canoe.paused, hit: canoe.hit, got: Object.keys(canoe.got).length, river: canoe.river } : null,
      spec: () => ({ cruise: CRUISE, back: CAM_BACK, up: CAM_UP, ahead: CAM_AHEAD, hazards: HAZARDS.map((h) => h.u), pickups: PICKUPS.length, river: "missouri" }),
      hold: (axes) => { Object.keys(held).forEach((k) => { held[k] = 0; }); Object.keys(axes || {}).forEach((k) => { held[k] = axes[k] ? 1 : 0; }); },
      seek: (u, side) => {
        if (!canoe) return;
        canoe.u = u;
        if (side != null) canoe.side = side;
        canoe.camU = u - CAM_BACK;
        placeBoat();
        aimCanoe();
      },
      splash: () => splashCount,
      render: () => { if (canoe && CA.renderer) CA.renderer.render(canoe.scene, canoe.cam); },
      npcInLane: () => 0,
      hasArch: () => false
    }
  };
})();
