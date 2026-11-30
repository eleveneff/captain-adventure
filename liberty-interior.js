/* Statue of Liberty interior. One visit: pedestal museum, iron frame,
   copper patina, Ellis gallery, and a crown that looks down on Liberty Isle.
   Progress shares state.v53. Coins, fuel, and older saves stay as they are. */
(function () {
  const CA = window.CaptainAdventure;
  if (!CA || !CA.scene || !CA.gfxKit) return;
  const K = CA.gfxKit;
  const LX = 14000;
  const LZ = 14000;
  const CROWN_Y = 58;
  const PAY_PERFECT = 20;
  const PAY_RETRY = 10;
  const PEOPLE = [
    { id: "bartholdi", x: -4.35, z: 9.55, yaw: 0.55 }
  ];

  const PASSAGE = [
    "The Statue of Liberty stands on an island in New York Harbor. France gave her to the United States as a gift of friendship. Frédéric Auguste Bartholdi designed the figure. Workers in Paris shaped her from thin sheets of copper and shipped the pieces across the ocean. Gustave Eiffel's company designed the iron frame inside. The frame holds the copper skin up, the way a skeleton holds a body. The statue was dedicated on October 28, 1886.",
    "New copper is brown, like a penny. Wind, rain, and salt air slowly turn copper green. That green layer is called a patina. It is not paint. It protects the metal under it. The color took years to grow.",
    "Her raised hand holds a torch. The first torch was finished with the statue in 1886. Its flame had windows so a light could shine through. For the statue's one hundredth birthday, in 1986, workers lifted a new torch into place. Gold leaf covers the new flame. The old torch came down and now stands in the museum inside the stone pedestal, where visitors can walk around it. The tablet in her other arm is dated July 4, 1776. That is the day Congress approved the Declaration of Independence.",
    "Ships carrying immigrants passed the statue on their way to Ellis Island. Some families were welcomed and began new lives. Some people were turned away and sent back across the ocean. The statue did not choose who could enter. Officers followed the law. A poem kept inside the pedestal imagines the statue as a welcome. The poem is a hope. It is not the rule those officers used.",
    "From the pedestal, a stair climbs inside the iron frame to the crown. The windows there look out and down over the harbor. The water is wide, and the island below looks small."
  ].join(" ");

  const QUESTIONS = [
    {
      fact: "The passage is about the statue France gave the United States, how it was built, and the people who passed it on the way to Ellis Island.",
      question: "What is this passage mostly about?",
      choices: [
        "The statue France gave the United States, how it was built, and the people who passed it on the way to Ellis Island",
        "How to sail a tall ship across the ocean",
        "The rules of a baseball game",
        "A gold mine in California"
      ],
      answer: 0,
      explanation: "The passage tells how the statue was built and what it meant to people arriving in the harbor."
    },
    {
      fact: "The tablet is dated July 4, 1776, the day Congress approved the Declaration of Independence.",
      question: "What date is on the tablet, and what happened that day?",
      choices: [
        "July 4, 1776, the day Congress approved the Declaration of Independence",
        "July 4, 1886, the day the new torch was lifted",
        "October 28, 1886, the day the statue was dedicated",
        "A birthday celebrated only in France"
      ],
      answer: 0,
      explanation: "The tablet reads July 4, 1776, the day Congress approved the Declaration of Independence."
    },
    {
      fact: "In this passage, a patina is the green layer that grows on copper. It is not paint.",
      question: "In this passage, what is a patina?",
      choices: [
        "The green layer that grows on copper. It is not paint.",
        "A kind of coin",
        "The iron frame inside the statue",
        "A ship that carried immigrants"
      ],
      answer: 0,
      explanation: "A patina is the green layer that grows on copper and protects the metal. It is not paint."
    }
  ];

  let interior = null;
  let hall = null;
  let crown = null;
  let guide = null;
  let guideMesh = null;
  let guideBake = null;
  let beard = null;
  let faceIds = [];
  let doorWorld = null;
  let inside = false;
  let onCrown = false;
  let vault = null;
  let savedExposure = null;
  let savedTone = null;
  let savedLights = [];
  let savedFog = null;
  let walkDisk = null;
  let deckPivot = null;
  let isleMount = null;
  let seaMesh = null;
  let session = null;
  let card = null;
  let promptEl = null;
  let fillLight = null;
  let warmLight = null;
  let crownLight = null;
  let faceLight = null;
  let ironLight = null;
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

  function readyWait() {
    const lib = window.CaptainLiberty;
    const mon = window.Monuments && window.Monuments.ready;
    const a = lib && lib.ready && lib.ready.then ? lib.ready : Promise.resolve();
    const b = mon && mon.then ? mon : Promise.resolve();
    return Promise.all([a, b]);
  }

  function texFrom(url, repeatX, repeatY) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = img.width;
        c.height = img.height;
        const g = c.getContext("2d");
        g.drawImage(img, 0, 0);
        const tex = new K.CanvasTex(c);
        tex.colorSpace = "srgb";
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

  function lightenStone(base) {
    const img = base && base.userData && base.userData.source;
    const c = document.createElement("canvas");
    c.width = img ? img.width : 512;
    c.height = img ? img.height : 512;
    const g = c.getContext("2d");
    if (img) g.drawImage(img, 0, 0);
    else { g.fillStyle = "#d9d0c4"; g.fillRect(0, 0, c.width, c.height); }
    g.fillStyle = "rgba(255, 246, 232, 0.42)";
    g.fillRect(0, 0, c.width, c.height);
    const tex = new K.CanvasTex(c);
    tex.colorSpace = "srgb";
    tex.wrapS = 1000;
    tex.wrapT = 1000;
    tex.repeat.set(4, 4);
    tex.needsUpdate = true;
    return tex;
  }

  function std(opts) { return new K.Standard(opts); }

  function add(geo, mat, x, y, z, parent, name) {
    const mesh = new K.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.name = name || "lib-prop";
    mesh.userData.packKeep = 1;
    parent.add(mesh);
    return mesh;
  }

  function instances(geo, mat, count, parent, name) {
    const mesh = new K.Instanced(geo, mat, count);
    mesh.name = name || "lib-instance";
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

  function lathe(profile, seg) {
    const pos = [];
    const idx = [];
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      profile.forEach((p) => pos.push(c * p[0], p[1], s * p[0]));
    }
    const rows = profile.length;
    for (let i = 0; i < seg; i++) {
      for (let j = 0; j < rows - 1; j++) {
        const a = i * rows + j;
        const b = (i + 1) * rows + j;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    function cap(end, y) {
      if (end <= 0.02) return;
      const center = pos.length / 3;
      pos.push(0, y, 0);
      const row = end === profile[0][0] ? 0 : rows - 1;
      for (let i = 0; i < seg; i++) {
        const a = i * rows + row;
        const b = ((i + 1) % seg) * rows + row;
        if (row === 0) idx.push(center, b, a);
        else idx.push(center, a, b);
      }
    }
    cap(profile[0][0], profile[0][1]);
    cap(profile[profile.length - 1][0], profile[profile.length - 1][1]);
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  function limb(topR, botR, len, seg) {
    const p = [];
    for (let m = 0; m <= 6; m++) {
      const t = m / 6;
      p.push([topR + (botR - topR) * t, -t * len]);
    }
    return lathe(p, seg || 8);
  }

  function ell(rx, ry, rz, ws, hs) {
    const geo = new K.Sphere(1, ws || 12, hs || 10);
    geo.scale(rx, ry, rz);
    return geo;
  }

  function plaque(text, parent, x, y, z, w, rotY) {
    const lines = String(text).split("\n");
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = Math.max(128, lines.length * 64 + 36);
    const g = c.getContext("2d");
    g.fillStyle = "#f6efe2";
    g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = "#6a4a2a";
    g.lineWidth = 12;
    g.strokeRect(10, 10, c.width - 20, c.height - 20);
    g.fillStyle = "#2c2118";
    g.font = "bold 36px Georgia, serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    lines.forEach((line, i) => {
      g.fillText(line, 256, c.height / 2 + (i - (lines.length - 1) / 2) * 46);
    });
    const tex = new K.CanvasTex(c);
    tex.colorSpace = "srgb";
    tex.needsUpdate = true;
    const mesh = add(new K.Plane(w || 1.7, (w || 1.7) * (c.height / c.width)), new K.Lambert({ map: tex }), x, y, z, parent, "lib-plaque");
    if (rotY) mesh.rotation.y = rotY;
    return mesh;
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

  function parseRig(buf) {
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
    return { nv, nf, positions, colors, indices };
  }

  function recolorBartholdi(src, positions, nv) {
    const out = src.slice();
    faceIds = [];
    for (let i = 0; i < nv; i++) {
      const y = positions[i * 3 + 1];
      const z = positions[i * 3 + 2];
      const x = positions[i * 3];
      const hair = y > 1.84 || (y > 1.68 && z < 0.02);
      const head = y > 1.46;
      if (head && !hair && z > 0.04 && y < 1.76 && Math.abs(x) < 0.14) faceIds.push(i);
      if (hair) {
        out[i * 3] = 0.24; out[i * 3 + 1] = 0.13; out[i * 3 + 2] = 0.07;
      } else if (head) {
        out[i * 3] = 0.73; out[i * 3 + 1] = 0.51; out[i * 3 + 2] = 0.37;
      } else if (y > 1.16 && y < 1.4 && z > 0.1 && Math.abs(x) < 0.08) {
        out[i * 3] = 0.9; out[i * 3 + 1] = 0.86; out[i * 3 + 2] = 0.78;
      } else {
        out[i * 3] = 0.15; out[i * 3 + 1] = 0.09; out[i * 3 + 2] = 0.07;
      }
    }
    return out;
  }

  function geoFromBake(bake) {
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(bake.pos.slice(), 3));
    geo.setAttribute("color", new K.Attr(bake.colors, 3));
    geo.setIndex(Array.from(bake.indices));
    geo.computeVertexNormals();
    return geo;
  }

  function coloredMesh(builder, parent, name) {
    const built = builder();
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(built.pos), 3));
    geo.setAttribute("color", new K.Attr(new Float32Array(built.col), 3));
    geo.setIndex(built.idx);
    geo.computeVertexNormals();
    return add(geo, new K.Lambert({ vertexColors: true, side: 2 }), 0, 0, 0, parent, name);
  }

  function boatGeo() {
    const pos = [];
    const col = [];
    const idx = [];
    const slices = 10;
    for (let i = 0; i <= slices; i++) {
      const t = i / slices;
      const z = (t - 0.5) * 3.1;
      const beam = Math.sin(Math.PI * t) * 0.72;
      const rise = Math.sin(Math.PI * t);
      const keel = 0.04;
      const gunwale = 0.16 + rise * 0.5;
      pos.push(0, keel, z, -beam, gunwale, z, beam, gunwale, z);
      const shade = 0.7 + 0.3 * rise;
      col.push(0.28 * shade, 0.14 * shade, 0.06 * shade);
      col.push(0.52 * shade, 0.3 * shade, 0.14 * shade);
      col.push(0.62 * shade, 0.38 * shade, 0.18 * shade);
    }
    for (let i = 0; i < slices; i++) {
      const a = i * 3;
      idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
      idx.push(a, a + 2, a + 3, a + 2, a + 5, a + 3);
      idx.push(a + 1, a + 4, a + 2, a + 2, a + 4, a + 5);
    }
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
    geo.setAttribute("color", new K.Attr(new Float32Array(col), 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  function copperBow(w, h, bow, green) {
    const segX = 10;
    const segY = 8;
    const pos = [];
    const col = [];
    const idx = [];
    for (let y = 0; y <= segY; y++) {
      for (let x = 0; x <= segX; x++) {
        const u = x / segX - 0.5;
        const v = y / segY;
        pos.push(u * w, v * h, Math.cos(u * Math.PI) * bow);
        const shade = 0.72 + 0.28 * Math.cos(u * Math.PI);
        if (green) col.push(0.16 * shade, 0.52 * shade, 0.34 * shade);
        else col.push(0.62 * shade, 0.36 * shade, 0.16 * shade);
      }
    }
    const stride = segX + 1;
    for (let y = 0; y < segY; y++) {
      for (let x = 0; x < segX; x++) {
        const a = y * stride + x;
        idx.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
      }
    }
    return { pos, col, idx };
  }

  function torchFlame() {
    const pos = [];
    const col = [];
    const idx = [];
    const ribs = 8;
    const inner = [];
    for (let i = 0; i < ribs; i++) {
      const a = (i / ribs) * Math.PI * 2;
      for (let j = 0; j <= 6; j++) {
        const t = j / 6;
        const rad = 0.34 * (1 - t * 0.72) + 0.045;
        const y = t * 1.15;
        pos.push(Math.cos(a) * rad, y, Math.sin(a) * rad);
        col.push(0.72, 0.42, 0.16);
      }
    }
    const rows = 7;
    for (let i = 0; i < ribs; i++) {
      const base = i * rows;
      for (let j = 0; j < 6; j++) idx.push(base + j, base + j, base + j + 1);
    }
    for (let j = 1; j <= 5; j += 2) {
      for (let i = 0; i < ribs; i++) {
        const a = i * rows + j;
        const b = ((i + 1) % ribs) * rows + j;
        idx.push(a, a, b);
      }
    }
    const core = lathe([[0.22, 0.08], [0.2, 0.35], [0.12, 0.7], [0.04, 0.95], [0.01, 1.05]], 10);
    return { cage: { pos, col, idx }, core: core };
  }

  function arcSkin(radius, green) {
    const seg = 16;
    const rows = 8;
    const pos = [];
    const col = [];
    const idx = [];
    for (let y = 0; y <= rows; y++) {
      for (let i = 0; i <= seg; i++) {
        const a = -0.85 + (i / seg) * 1.7;
        pos.push(Math.sin(a) * radius, (y / rows) * 4.4, Math.cos(a) * radius);
        const shade = 0.72 + 0.28 * Math.cos(a * 1.4);
        if (green) col.push(0.22 * shade, 0.68 * shade, 0.4 * shade);
        else col.push(0.86 * shade, 0.48 * shade, 0.22 * shade);
      }
    }
    const stride = seg + 1;
    for (let y = 0; y < rows; y++) {
      for (let i = 0; i < seg; i++) {
        const a = y * stride + i;
        idx.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
      }
    }
    return { pos, col, idx };
  }

  function hammerSheet() {
    const segX = 10;
    const segY = 14;
    const pos = [];
    const nrm = [];
    const idx = [];
    for (let y = 0; y <= segY; y++) {
      for (let x = 0; x <= segX; x++) {
        const u = x / segX - 0.5;
        const v = y / segY;
        const curl = v > 0.72 ? Math.pow((v - 0.72) / 0.28, 2) * 0.46 : 0;
        const hammer = Math.sin(u * 18) * Math.sin(v * 22) * 0.012;
        pos.push(u * 0.95, v * 1.35, hammer + curl);
        nrm.push(0, 0, 1);
      }
    }
    const stride = segX + 1;
    for (let y = 0; y < segY; y++) {
      for (let x = 0; x < segX; x++) {
        const a = y * stride + x;
        idx.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
      }
    }
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
    geo.setAttribute("normal", new K.Attr(new Float32Array(nrm), 3));
    geo.setIndex(idx);
    return geo;
  }

  const FLAME = [[0.18, 0], [0.62, 0.28], [0.78, 0.85], [0.7, 1.45], [0.48, 2.15], [0.26, 2.7], [0.08, 3.1], [0.02, 3.25]];

  function flamePanes() {
    return lathe(FLAME, 10);
  }

  function torchCopper() {
    const handle = lathe([[0.32, 0.06], [0.5, 0.22], [0.62, 0.48], [0.7, 0.66]], 12);
    const pos = Array.from(handle.attributes.position.array);
    const idx = Array.from(handle.index.array);
    const ribs = 10;
    for (let i = 0; i < ribs; i++) {
      const a = (i / ribs) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const base = pos.length / 3;
      FLAME.forEach((p) => {
        const r = p[0] + 0.035;
        pos.push(c * r, p[1] + 0.78, s * r, c * (r + 0.03), p[1] + 0.78, s * (r + 0.03));
      });
      for (let j = 0; j < FLAME.length - 1; j++) {
        const a0 = base + j * 2;
        idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2);
      }
    }
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  function ironFrame() {
    const pos = [];
    const col = [];
    const idx = [];
    const brown = [0.62, 0.36, 0.18];
    const ironC = [0.18, 0.17, 0.16];
    const radius = 3.05;
    const seg = 16;
    const rows = 8;
    const h = 4.2;
    function skinAt(a, y, out) {
      const n = out || 0;
      return [Math.sin(a) * (radius + n), y, -Math.cos(a) * (radius + n)];
    }
    for (let y = 0; y <= rows; y++) {
      for (let i = 0; i <= seg; i++) {
        const a = -1.05 + (i / seg) * 2.1;
        const p = skinAt(a, (y / rows) * h, 0);
        pos.push(p[0], p[1], p[2]);
        const shade = 0.78 + 0.22 * Math.cos(a);
        col.push(brown[0] * shade, brown[1] * shade, brown[2] * shade);
      }
    }
    const stride = seg + 1;
    for (let y = 0; y < rows; y++) {
      for (let i = 0; i < seg; i++) {
        const a = y * stride + i;
        idx.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
      }
    }
    function quad(verts, rgb) {
      const base = pos.length / 3;
      verts.forEach((v) => {
        pos.push(v[0], v[1], v[2]);
        col.push(rgb[0], rgb[1], rgb[2]);
      });
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    for (let row = 1; row < rows; row += 1) {
      const y = (row / rows) * h;
      for (let i = 0; i < seg; i++) {
        const a0 = -1.05 + (i / seg) * 2.1;
        const a1 = -1.05 + ((i + 1) / seg) * 2.1;
        quad([skinAt(a0, y - 0.07, 0.08), skinAt(a1, y - 0.07, 0.08), skinAt(a1, y + 0.07, 0.08), skinAt(a0, y + 0.07, 0.08)], ironC);
      }
    }
    for (let i = 0; i <= seg; i += 2) {
      const a = -1.05 + (i / seg) * 2.1;
      quad([skinAt(a - 0.045, 0.15, 0.08), skinAt(a + 0.045, 0.15, 0.08), skinAt(a + 0.045, h - 0.1, 0.08), skinAt(a - 0.045, h - 0.1, 0.08)], ironC);
    }
    for (let row = 0; row < rows; row += 2) {
      for (let i = 0; i < seg; i += 2) {
        const a0 = -1.05 + (i / seg) * 2.1;
        const a1 = -1.05 + ((i + 1) / seg) * 2.1;
        const y0 = (row / rows) * h;
        const y1 = ((row + 1) / rows) * h;
        quad([skinAt(a0, y0, 0.07), skinAt(a0 + 0.02, y0, 0.07), skinAt(a1, y1, 0.07), skinAt(a1 - 0.02, y1, 0.07)], ironC);
      }
    }
    function box(x, y, z, w, hgt, d, rgb) {
      const x0 = x - w / 2;
      const x1 = x + w / 2;
      const y0 = y;
      const y1 = y + hgt;
      const z0 = z - d / 2;
      const z1 = z + d / 2;
      quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], rgb);
      quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], rgb);
      quad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], rgb);
      quad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], rgb);
      quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], rgb);
      quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], rgb);
    }
    box(0, 0.05, 0.35, 0.28, 3.7, 0.28, ironC);
    for (let i = 0; i < 16; i++) {
      const a = i * 0.55;
      const y = 0.18 + i * 0.2;
      box(Math.cos(a) * 0.62, y, 0.35 + Math.sin(a) * 0.62, 0.34, 0.06, 0.16, [0.28, 0.24, 0.2]);
    }
    return { pos: pos, col: col, idx: idx };
  }

  function boatFleet() {
    const pos = [];
    const col = [];
    const idx = [];
    const hull = [0.42, 0.24, 0.14];
    const sail = [0.9, 0.88, 0.8];
    function tri(verts, rgb) {
      const base = pos.length / 3;
      verts.forEach((v) => {
        pos.push(v[0], v[1], v[2]);
        col.push(rgb[0], rgb[1], rgb[2]);
      });
      idx.push(base, base + 1, base + 2);
    }
    [[-8, 6, 0.3, 1.6], [7, -9, 1.1, 1.3], [14, 4, 2.2, 1.8], [-4, -12, 0.7, 1.4]].forEach((b) => {
      const x = b[0];
      const z = b[1];
      const yaw = b[2];
      const sc = b[3];
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      function p(px, py, pz) { return [x + (px * c + pz * s) * sc, py * sc, z + (-px * s + pz * c) * sc]; }
      tri([p(0, 0.05, -1.1), p(-0.28, 0.28, 0.5), p(0.28, 0.28, 0.5)], hull);
      tri([p(0, 0.05, -1.1), p(0.28, 0.28, 0.5), p(0, 0.15, 0.7)], hull);
      tri([p(0, 0.05, -1.1), p(0, 0.15, 0.7), p(-0.28, 0.28, 0.5)], hull);
      tri([p(0, 0.35, -0.2), p(0, 1.15, -0.15), p(0, 0.4, 0.45)], sail);
    });
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
    geo.setAttribute("color", new K.Attr(new Float32Array(col), 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  function pushTri(pos, col, idx, verts, rgb) {
    const base = pos.length / 3;
    verts.forEach((v) => {
      pos.push(v[0], v[1], v[2]);
      col.push(rgb[0], rgb[1], rgb[2]);
    });
    idx.push(base, base + 1, base + 2);
  }

  function steamerGeo() {
    const pos = [];
    const col = [];
    const idx = [];
    const slices = 8;
    const rings = [];
    const black = [0.16, 0.15, 0.14];
    const boot = [0.4, 0.14, 0.1];
    const cream = [0.78, 0.72, 0.62];
    for (let i = 0; i <= slices; i++) {
      const t = i / slices;
      const z = -0.8 + t * 1.6;
      const beam = Math.sin(Math.PI * t) * 0.22 + 0.05;
      const base = pos.length / 3;
      [[0, -0.1, boot], [-beam, 0.02, boot], [beam, 0.02, boot], [-beam * 0.9, 0.16, black], [beam * 0.9, 0.16, black]].forEach((p) => {
        pos.push(p[0], p[1], z);
        col.push(p[2][0], p[2][1], p[2][2]);
      });
      rings.push(base);
    }
    function quad(a, b, c, d) { idx.push(a, b, c, a, c, d); }
    for (let i = 0; i < slices; i++) {
      const a = rings[i];
      const b = rings[i + 1];
      quad(a, b, b + 1, a + 1);
      quad(a, a + 2, b + 2, b);
      quad(a + 1, b + 1, b + 3, a + 3);
      quad(a + 2, a + 4, b + 4, b + 2);
      quad(a + 3, b + 3, b + 4, a + 4);
    }
    function box(x, y, z, w, h, d, rgb) {
      const x0 = x - w / 2;
      const x1 = x + w / 2;
      const y0 = y - h / 2;
      const y1 = y + h / 2;
      const z0 = z - d / 2;
      const z1 = z + d / 2;
      const faces = [
        [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]],
        [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]],
        [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]],
        [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]],
        [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]],
        [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]
      ];
      faces.forEach((f) => {
        pushTri(pos, col, idx, [f[0], f[1], f[2]], rgb);
        pushTri(pos, col, idx, [f[0], f[2], f[3]], rgb);
      });
    }
    box(0, 0.28, 0.15, 0.28, 0.16, 0.42, cream);
    box(0, 0.48, -0.05, 0.1, 0.28, 0.1, [0.62, 0.48, 0.28]);
    box(0, 0.64, -0.05, 0.11, 0.06, 0.11, black);
    box(0, 0.42, -0.45, 0.02, 0.5, 0.02, black);
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
    geo.setAttribute("color", new K.Attr(new Float32Array(col), 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  function trunkGeo() {
    const pos = [];
    const col = [];
    const idx = [];
    const wood = [0.45, 0.28, 0.14];
    const iron = [0.2, 0.18, 0.16];
    function box(x, y, z, w, h, d, rgb) {
      const x0 = x - w / 2;
      const x1 = x + w / 2;
      const y0 = y;
      const y1 = y + h;
      const z0 = z - d / 2;
      const z1 = z + d / 2;
      const faces = [
        [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]],
        [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]],
        [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]],
        [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]],
        [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]],
        [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]
      ];
      faces.forEach((f) => {
        pushTri(pos, col, idx, [f[0], f[1], f[2]], rgb);
        pushTri(pos, col, idx, [f[0], f[2], f[3]], rgb);
      });
    }
    [[-0.28, 0], [0.32, 0.12]].forEach((p) => {
      box(p[0], 0, p[1], 0.62, 0.32, 0.38, wood);
      box(p[0], 0.32, p[1], 0.64, 0.08, 0.4, wood);
      box(p[0] - 0.16, 0, p[1], 0.04, 0.4, 0.4, iron);
      box(p[0] + 0.16, 0, p[1], 0.04, 0.4, 0.4, iron);
    });
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
    geo.setAttribute("color", new K.Attr(new Float32Array(col), 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  function paintFlag(parent, x, y, z) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 160;
    const g = c.getContext("2d");
    for (let i = 0; i < 13; i++) {
      g.fillStyle = i % 2 ? "#f4efe4" : "#b42318";
      g.fillRect(0, i * (160 / 13), 256, 160 / 13 + 1);
    }
    g.fillStyle = "#1d3f8b";
    g.fillRect(0, 0, 108, 86);
    const tex = new K.CanvasTex(c);
    tex.colorSpace = "srgb";
    tex.needsUpdate = true;
    const mesh = add(new K.Plane(1.35, 0.84), new K.Lambert({ map: tex, side: 2 }), x, y, z, parent, "lib-flag");
    mesh.rotation.y = -0.4;
    return mesh;
  }

  function buildInterior(maps, bins) {
    interior = new K.Group();
    interior.name = "lib-interior";
    interior.position.set(LX, 0, LZ);
    interior.visible = false;
    interior.userData.packKeep = 1;
    interior.userData.libertyKeep = 1;
    CA.scene.add(interior);

    hall = new K.Group();
    hall.name = "lib-hall";
    interior.add(hall);
    crown = new K.Group();
    crown.name = "lib-crown";
    crown.visible = false;
    interior.add(crown);

    const graniteMap = maps.granite || maps.stone;
    const plasterMap = lightenStone(maps.plaster || maps.stone);
    const maxA = (CA.renderer && CA.renderer.capabilities && CA.renderer.capabilities.getMaxAnisotropy && CA.renderer.capabilities.getMaxAnisotropy()) || 16;
    [graniteMap, plasterMap, maps.wood, maps.woodRough].forEach((tex) => {
      if (!tex) return;
      tex.anisotropy = maxA;
      tex.needsUpdate = true;
    });
    const floorMap = graniteMap.clone();
    floorMap.wrapS = 1000;
    floorMap.wrapT = 1000;
    floorMap.repeat.set(12, 28);
    floorMap.anisotropy = maxA;
    floorMap.needsUpdate = true;
    const floorMat = std({ map: floorMap, color: 0xfff6ee, roughness: 0.7, metalness: 0.02 });
    const granite = std({ map: graniteMap, color: 0xfff3e6, roughness: 0.78, metalness: 0.04 });
    const plaster = std({ map: plasterMap, color: 0xfffaf6, roughness: 0.62, metalness: 0.02 });
    const ceiling = std({ map: plasterMap, color: 0xfff8f2, roughness: 0.55, metalness: 0.01 });
    const stone = plaster;
    const stoneDark = granite;
    const brass = std({ color: 0xf0c36a, roughness: 0.28, metalness: 0.82, emissive: 0x8a5a12, emissiveIntensity: 0.22 });
    const iron = std({ color: 0x3c4148, roughness: 0.46, metalness: 0.62 });
    const wood = std({ map: maps.wood, roughnessMap: maps.woodRough, color: 0xffe6c4, roughness: 0.48, metalness: 0.04 });
    const trunk = std({ color: 0x6a4324, roughness: 0.62, metalness: 0.04 });

    const solids = [];
    function solid(parent, mat, w, h, d, x, y, z) {
      solids.push({ parent, mat, w, h, d, x, y, z });
    }
    function flushSolids() {
      const groups = new Map();
      solids.forEach((s) => {
        const key = s.parent.name + "|" + s.mat.uuid;
        const list = groups.get(key) || [];
        list.push(s);
        groups.set(key, list);
      });
      groups.forEach((list) => {
        const mesh = instances(new K.Box(1, 1, 1), list[0].mat, list.length, list[0].parent, "lib-solid");
        list.forEach((s, i) => placeInstance(mesh, i, s.x, s.y, s.z, s.w, s.h, s.d));
        mesh.instanceMatrix.needsUpdate = true;
      });
    }

    const CEIL = 8.6;
    solid(hall, floorMat, 22, 0.28, 52, 0, 0.1, -6);
    solid(hall, ceiling, 22, 0.3, 52, 0, CEIL, -6);
    solid(hall, plaster, 22, CEIL, 0.42, 0, CEIL / 2, 18.2);
    solid(hall, plaster, 22, CEIL, 0.42, 0, CEIL / 2, -32.2);
    solid(hall, plaster, 0.42, CEIL, 52, -11, CEIL / 2, -6);
    solid(hall, plaster, 0.42, CEIL, 52, 11, CEIL / 2, -6);
    solid(hall, granite, 0.16, 1.45, 50, -10.75, 0.85, -6);
    solid(hall, granite, 0.16, 1.45, 50, 10.75, 0.85, -6);
    for (let z = 12; z >= -26; z -= 3.2) solid(hall, brass, 18.4, 0.05, 0.08, 0, 7.55, z);
    for (let x = -8; x <= 8; x += 4) solid(hall, brass, 0.07, 0.05, 40, x, 7.55, -6);
    solid(hall, brass, 0.08, 0.07, 48, -10.62, 2.55, -6);
    solid(hall, brass, 0.08, 0.07, 48, 10.62, 2.55, -6);
    solid(hall, brass, 0.06, 0.08, 48, -10.68, 1.15, -6);
    solid(hall, brass, 0.06, 0.08, 48, 10.68, 1.15, -6);
    solid(hall, stoneDark, 20.6, 0.42, 0.42, 0, 0.42, 17.6);
    solid(hall, stoneDark, 20.6, 0.42, 0.42, 0, 0.42, -31.6);
    solid(hall, brass, 20.2, 0.08, 0.08, 0, 8.85, 17.7);
    solid(hall, brass, 20.2, 0.08, 0.08, 0, 8.85, -31.7);

    const columns = instances(new K.Cyl(0.34, 0.4, 8.4, 12), stone, 8, hall, "lib-columns");
    [[-8.2, 12], [8.2, 12], [-8.2, 0], [8.2, 0], [-8.2, -12], [8.2, -12], [-8.2, -24], [8.2, -24]].forEach((p, i) => {
      placeInstance(columns, i, p[0], 4.4, p[1], 1, 1, 1);
    });
    columns.instanceMatrix.needsUpdate = true;
    [[-8.2, 12], [8.2, 12], [-8.2, 0], [8.2, 0], [-8.2, -12], [8.2, -12], [-8.2, -24], [8.2, -24]].forEach((p) => {
      solid(hall, granite, 0.95, 0.16, 0.95, p[0], 0.2, p[1]);
    });

    function windowBay(x, z, face) {
      const s = face < 0 ? -1 : 1;
      solid(hall, plaster, 0.08, 1.65, 1.05, x, 2.65, z);
      solid(hall, granite, 0.14, 1.95, 0.1, x - s * 0.06, 2.65, z - 0.58);
      solid(hall, granite, 0.14, 1.95, 0.1, x - s * 0.06, 2.65, z + 0.58);
      solid(hall, granite, 0.14, 0.12, 1.25, x - s * 0.06, 1.7, z);
      solid(hall, brass, 0.05, 0.08, 1.35, x - s * 0.1, 3.55, z);
    }
    [[8.4, 1], [-6.4, 1], [-16.2, 1], [-24.8, 1]].forEach((p) => windowBay(10.48, p[0], 1));
    [[8.4, -1], [-6.4, -1], [-16.2, -1], [-24.8, -1]].forEach((p) => windowBay(-10.48, p[0], -1));

    const copperBody = std({ color: 0xe8a15a, roughness: 0.28, metalness: 0.82, emissive: 0xc46a28, emissiveIntensity: 0.22 });
    const gilt = std({ color: 0xf2d27a, roughness: 0.22, metalness: 0.86, emissive: 0xb8860b, emissiveIntensity: 0.28 });
    const torch = new K.Group();
    torch.position.set(0.35, 0, 6.1);
    torch.name = "lib-torch";
    hall.add(torch);
    solid(hall, granite, 1.7, 0.16, 1.7, 0.35, 0.14, 6.1);
    add(torchCopper(), copperBody, 0, 0, 0, torch, "lib-torch");
    const amber = new K.Standard({
      color: 0xffc56a, roughness: 0.12, metalness: 0.08,
      emissive: 0xff9a2e, emissiveIntensity: 0.85,
      transparent: true, opacity: 0.78, depthWrite: false, side: 2
    });
    add(flamePanes(), amber, 0, 0.78, 0, torch, "lib-flame");
    const rails = instances(new K.Cyl(0.025, 0.025, 0.38, 8), gilt, 14, torch, "lib-rail");
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      placeInstance(rails, i, Math.cos(a) * 0.92, 0.86, Math.sin(a) * 0.92, 1, 1, 1);
    }
    rails.instanceMatrix.needsUpdate = true;
    const hoop = instances(new K.Torus(0.92, 0.03, 8, 24), gilt, 2, torch, "lib-hoop");
    placeInstance(hoop, 0, 0, 0.7, 0, 1, 1, 1, Math.PI / 2);
    placeInstance(hoop, 1, 0, 1.05, 0, 1, 1, 1, Math.PI / 2);
    hoop.instanceMatrix.needsUpdate = true;

    if (bins.guide) {
      guide = new K.Group();
      guide.position.set(PEOPLE[0].x, 0, PEOPLE[0].z);
      guide.scale.setScalar(1.18);
      guide.name = "lib-guide";
      hall.add(guide);
      const rig = bins.guide;
      const colors = recolorBartholdi(rig.colors, rig.positions, rig.nv);
      const geo = new K.Geo();
      geo.setAttribute("position", new K.Attr(new Float32Array(rig.positions.subarray(0, rig.nv * 3)), 3));
      geo.setAttribute("color", new K.Attr(colors, 3));
      geo.setIndex(Array.from(rig.indices));
      geo.computeVertexNormals();
      guideMesh = add(geo, new K.Lambert({ vertexColors: true }), 0, 0, 0, guide, "lib-guide");
      guideBake = rig;
      for (let f = 0; f < rig.nf; f++) {
        const base = f * rig.nv * 3;
        for (let i = 0; i < rig.nv; i++) {
          const x = rig.positions[base + i * 3];
          const y = rig.positions[base + i * 3 + 1];
          const z = rig.positions[base + i * 3 + 2];
          if (y > 0.95 && y < 1.32 && z > 0.16 && Math.abs(x) < 0.18) rig.positions[base + i * 3 + 2] = 0.13;
        }
      }
      const beardGeo = new K.Geo();
      const bp = [];
      const bi = [];
      const bc = [];
      function pushPart(geo, x, y, z, rgb) {
        const base = bp.length / 3;
        const arr = geo.attributes.position.array;
        for (let i = 0; i < arr.length; i += 3) {
          bp.push(arr[i] + x, arr[i + 1] + y, arr[i + 2] + z);
          bc.push(rgb[0], rgb[1], rgb[2]);
        }
        const id = geo.index.array;
        for (let i = 0; i < id.length; i++) bi.push(id[i] + base);
      }
      const ink = [0.24, 0.13, 0.07];
      pushPart(ell(0.11, 0.13, 0.055, 10, 8), 0, -0.2, 0.03, ink);
      pushPart(ell(0.045, 0.1, 0.04, 8, 6), -0.1, -0.12, 0.035, ink);
      pushPart(ell(0.045, 0.1, 0.04, 8, 6), 0.1, -0.12, 0.035, ink);
      pushPart(ell(0.09, 0.028, 0.035, 8, 6), 0, -0.06, 0.07, ink);
      beardGeo.setAttribute("position", new K.Attr(new Float32Array(bp), 3));
      beardGeo.setAttribute("color", new K.Attr(new Float32Array(bc), 3));
      beardGeo.setIndex(bi);
      beardGeo.computeVertexNormals();
      beard = add(beardGeo, new K.Lambert({ vertexColors: true }), 0, 1.55, 0.12, guide, "lib-beard");
    }

    const ironShow = new K.Group();
    ironShow.position.set(0, 0, -8.2);
    ironShow.name = "lib-iron";
    hall.add(ironShow);
    coloredMesh(() => ironFrame(), ironShow, "lib-frame");

    const table = new K.Group();
    table.position.set(0, 0, -16.2);
    table.name = "lib-copper";
    hall.add(table);
    solid(hall, wood, 3.2, 0.1, 1.15, 0, 0.92, -16.2);
    solid(hall, wood, 0.14, 0.86, 0.14, -1.35, 0.48, -16.6);
    solid(hall, wood, 0.14, 0.86, 0.14, 1.35, 0.48, -16.6);
    solid(hall, wood, 0.14, 0.86, 0.14, -1.35, 0.48, -15.8);
    solid(hall, wood, 0.14, 0.86, 0.14, 1.35, 0.48, -15.8);
    const penny = std({ color: 0xffc48a, roughness: 0.16, metalness: 0.94, emissive: 0xe08a3c, emissiveIntensity: 0.4, side: 2 });
    const patina = std({ color: 0x7dcea0, roughness: 0.3, metalness: 0.58, emissive: 0x1f8a52, emissiveIntensity: 0.22, side: 2 });
    const brown = add(new K.Box(0.6, 0.4, 0.012), penny, -0.38, 1.08, -15.85, hall, "lib-penny");
    const green = add(new K.Box(0.6, 0.4, 0.012), patina, 0.38, 1.08, -15.85, hall, "lib-patina");
    brown.rotation.x = -0.55;
    brown.rotation.y = 0.15;
    green.rotation.x = -0.5;
    green.rotation.y = -0.12;
    solid(hall, wood, 0.08, 0.12, 0.08, -0.38, 1.0, -15.95);
    solid(hall, wood, 0.08, 0.12, 0.08, 0.38, 1.0, -15.95);
    plaque("New copper     Patina\nThe green is not paint", table, 0, 0.58, 0.78, 2.05);

    const ellis = new K.Group();
    ellis.position.set(0, 0, -25.4);
    ellis.name = "lib-ellis";
    hall.add(ellis);
    solid(hall, granite, 2.4, 0.16, 1.15, -0.2, 0.2, -25.4);
    const steamer = add(steamerGeo(), new K.Lambert({ vertexColors: true }), -0.15, 0.32, 0.05, ellis, "lib-steamer");
    steamer.rotation.y = 0.5;
    const trunks = add(trunkGeo(), new K.Lambert({ vertexColors: true }), 1.25, 0.02, 0.2, ellis, "lib-trunks");
    trunks.rotation.y = -0.4;
    solid(hall, brass, 0.045, 0.36, 0.045, -0.95, 0.4, -25.95);
    solid(hall, brass, 0.045, 0.36, 0.045, 0.55, 0.4, -25.95);
    solid(hall, brass, 0.045, 0.36, 0.045, -0.95, 0.4, -24.9);
    solid(hall, brass, 0.045, 0.36, 0.045, 0.55, 0.4, -24.9);
    solid(hall, brass, 1.6, 0.04, 0.04, -0.2, 0.56, -25.95);
    solid(hall, brass, 1.6, 0.04, 0.04, -0.2, 0.56, -24.9);
    solid(hall, brass, 0.04, 0.04, 1.15, -0.95, 0.56, -25.4);
    solid(hall, brass, 0.04, 0.04, 1.15, 0.55, 0.56, -25.4);
    if (bins.bench) {
      const bench = add(geoFromBake(bins.bench), new K.Lambert({ vertexColors: true }), -2.3, 0, 0.7, ellis, "lib-bench");
      bench.scale.setScalar(1.15);
      bench.rotation.y = 1.2;
    }
    plaque("Some were welcomed\nSome were turned away\nThe statue did not choose", ellis, -3.15, 1.25, 1.15, 1.85, 0.7);

    if (bins.chair) {
      const chairs = instances(geoFromBake(bins.chair), new K.Lambert({ vertexColors: true }), 2, hall, "lib-chair");
      placeInstance(chairs, 0, -2.4, 0, 12.4, 1.15, 1.15, 1.15);
      placeInstance(chairs, 1, 2.6, 0, 12.2, 1.15, 1.15, 1.15, 0, Math.PI);
      chairs.instanceMatrix.needsUpdate = true;
    }
    for (let i = 0; i < 6; i++) solid(hall, granite, 1.2, 0.14, 0.38, 8.4, 0.22 + i * 0.14, -28.2 + i * 0.36);
    solid(hall, wood, 0.08, 0.04, 0.22, -0.85, 1.02, -16.55);
    solid(hall, brass, 0.22, 0.035, 0.05, -0.62, 1.02, -16.55);
    solid(hall, brass, 0.05, 0.04, 0.16, 0.85, 1.02, -16.5);

    function paintRug() {
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 256;
      const g = c.getContext("2d");
      g.fillStyle = "#1f4d3a";
      g.fillRect(0, 0, 256, 256);
      g.fillStyle = "#f3e6cf";
      g.fillRect(22, 22, 212, 212);
      g.strokeStyle = "#c4a15a";
      g.lineWidth = 8;
      g.strokeRect(36, 36, 184, 184);
      g.strokeStyle = "#8d1c1c";
      g.lineWidth = 3;
      g.strokeRect(52, 52, 152, 152);
      const tex = new K.CanvasTex(c);
      tex.colorSpace = "srgb";
      tex.needsUpdate = true;
      return tex;
    }
    function paintHanging() {
      const c = document.createElement("canvas");
      c.width = 384;
      c.height = 640;
      const g = c.getContext("2d");
      g.fillStyle = "#6b1d1d";
      g.fillRect(0, 0, 384, 640);
      g.fillStyle = "#f6efe2";
      g.fillRect(22, 22, 340, 596);
      g.fillStyle = "#1f6b45";
      g.beginPath();
      g.moveTo(192, 120);
      g.quadraticCurveTo(250, 200, 236, 340);
      g.lineTo(210, 470);
      g.lineTo(174, 470);
      g.quadraticCurveTo(134, 200, 192, 120);
      g.fill();
      g.fillStyle = "#d7a15a";
      g.beginPath();
      g.moveTo(214, 150);
      g.lineTo(300, 78);
      g.lineTo(236, 168);
      g.fill();
      g.fillStyle = "#f6efe2";
      g.font = "bold 36px Georgia, serif";
      g.textAlign = "center";
      g.fillText("1886", 192, 540);
      g.strokeStyle = "#c4a15a";
      g.lineWidth = 10;
      g.strokeRect(40, 40, 304, 560);
      const tex = new K.CanvasTex(c);
      tex.colorSpace = "srgb";
      tex.needsUpdate = true;
      return tex;
    }
    const rug = add(new K.Plane(6.8, 5.2), new K.Lambert({ map: paintRug() }), -1.3, 0.27, 7.4, hall, "lib-rug");
    rug.rotation.x = -Math.PI / 2;
    const hanging = add(new K.Plane(1.55, 2.55), new K.Lambert({ map: paintHanging(), side: 2 }), -5.35, 2.55, 4.55, hall, "lib-cloth");
    hanging.rotation.y = 0.35;
    if (bins.chandelier) {
      const lamp = add(geoFromBake(bins.chandelier), new K.Lambert({ vertexColors: true }), 2.15, 3.85, 7.7, hall, "lib-lamp");
      lamp.scale.setScalar(1.15);
    }
    const shaftMat = new K.Basic({ color: 0xffc56a, transparent: true, opacity: 0.16, depthWrite: false, side: 2 });
    const shafts = instances(new K.Cone(0.45, 3.6, 8, 1, true), shaftMat, 4, hall, "lib-shaft");
    shafts.rotation.z = 1.15;
    [[10.2, 8.4], [10.2, -6.4], [10.2, -16.2], [10.2, -24.8]].forEach((p, i) => {
      placeInstance(shafts, i, p[0], 2.4, p[1], 1, 1, 1);
    });
    shafts.instanceMatrix.needsUpdate = true;
    const shade = instances(new K.Circle(0.5, 16), new K.Basic({ color: 0x1a120c, transparent: true, opacity: 0.35, depthWrite: false }), 6, hall, "lib-shade");
    shade.rotation.x = -Math.PI / 2;
    [[0.35, 6.1, 0.95], [PEOPLE[0].x, PEOPLE[0].z, 0.55], [0, -16.2, 1.25], [-0.2, -25.35, 0.85], [1.25, -25.2, 0.6], [0.15, -8.1, 1.35]].forEach((p, i) => {
      placeInstance(shade, i, p[0], 0.25, p[1], p[2], p[2], 1);
    });
    shade.instanceMatrix.needsUpdate = true;

    const floorY = CROWN_Y;
    solid(crown, granite, 6, 0.16, 3.2, 0, floorY + 0.08, 2.6);
    solid(crown, plaster, 6, 0.18, 5, 0, floorY + 3.6, 1.2);
    solid(crown, plaster, 0.4, 3.4, 4, -3.1, floorY + 1.8, 1.6);
    solid(crown, plaster, 0.4, 3.4, 4, 3.1, floorY + 1.8, 1.6);
    solid(crown, plaster, 6.4, 3.4, 0.35, 0, floorY + 1.8, 3.5);
    solid(crown, plaster, 2.5, 0.2, 0.36, 0, floorY + 0.28, -1.32);
    solid(crown, plaster, 0.22, 1.15, 0.3, -1.15, floorY + 0.92, -1.32);
    solid(crown, plaster, 0.22, 1.15, 0.3, 1.15, floorY + 0.92, -1.32);
    for (let s = 0; s <= 8; s++) {
      const ang = Math.PI * (s / 8);
      solid(crown, brass, 0.24, 0.16, 0.18, Math.cos(ang) * 1.12, floorY + 1.42 + Math.sin(ang) * 0.48, -1.2);
    }
    solid(crown, brass, 2.15, 0.05, 0.06, 0, floorY + 0.42, -1.16);

    flushSolids();

    fillLight = new K.PointLight(0xfff1dc, 0, 18);
    fillLight.position.set(0, 4.2, 2);
    fillLight.name = "lib-fill";
    interior.add(fillLight);
    warmLight = new K.PointLight(0xffb060, 0, 9);
    warmLight.position.set(0.35, 2.5, 6.1);
    warmLight.name = "lib-warm";
    interior.add(warmLight);
    faceLight = new K.PointLight(0xfff1dc, 0, 6);
    faceLight.position.set(PEOPLE[0].x + 1.6, 1.7, PEOPLE[0].z - 0.4);
    faceLight.name = "lib-face";
    interior.add(faceLight);
    ironLight = new K.PointLight(0xffc090, 0, 8);
    ironLight.position.set(0, 0.45, -7.4);
    ironLight.name = "lib-iron-light";
    interior.add(ironLight);
    crownLight = new K.PointLight(0xfff6ea, 0, 14);
    crownLight.position.set(0, CROWN_Y + 3.2, 1);
    crownLight.name = "lib-crown-light";
    interior.add(crownLight);

    spots.push({ id: "read", x: LX, z: LZ + 12.2, y: 0, label: "E · Read the passage" });
    spots.push({ id: "iron", x: LX, z: LZ - 2.2, y: 0, label: "The iron frame" });
    spots.push({ id: "copper", x: LX, z: LZ - 13.2, y: 0, label: "Copper and patina" });
    spots.push({ id: "ellis", x: LX, z: LZ - 22.4, y: 0, label: "Ellis Island" });
    spots.push({ id: "up", x: LX + 8.4, z: LZ - 26.4, y: 0, label: "E · Climb to the crown" });
    spots.push({ id: "down", x: LX, z: LZ + 2.4, y: CROWN_Y, label: "E · Climb down" });
    spots.push({ id: "out", x: LX, z: LZ + 15.2, y: 0, label: "E · Leave the pedestal" });
  }

  function findDoor() {
    let mesh = null;
    const hunt = (root) => {
      if (!root) return;
      root.traverse((o) => {
        if (o.userData && o.userData.monumentId === "liberty") mesh = o;
      });
    };
    hunt(CA.scene);
    if (!mesh) return null;
    const group = new K.Group();
    group.name = "lib-door";
    group.position.set(0, 0.2, 1.85);
    group.userData.packKeep = 1;
    mesh.add(group);
    const woodMat = new K.Lambert({ color: 0x6d4c2f });
    const postL = new K.Mesh(new K.Box(0.12, 1.35, 0.12), woodMat);
    postL.position.set(-0.48, 0.68, 0);
    const postR = new K.Mesh(new K.Box(0.12, 1.35, 0.12), woodMat);
    postR.position.set(0.48, 0.68, 0);
    const lintel = new K.Mesh(new K.Box(1.15, 0.12, 0.12), woodMat);
    lintel.position.set(0, 1.38, 0);
    [postL, postR, lintel].forEach((m) => { m.userData.packKeep = 1; group.add(m); });
    const sign = plaque("Statue of Liberty", group, 0.95, 0.85, 0, 0.9, -Math.PI / 2);
    sign.userData.packKeep = 1;
    mesh.updateWorldMatrix(true, true);
    const p = new K.Vector3();
    group.getWorldPosition(p);
    doorWorld = { x: p.x, y: p.y, z: p.z, mesh: mesh };
    return doorWorld;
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

  function exteriorHidden() {
    if (!inside || !interior || !interior.visible) return false;
    let shown = 0;
    CA.scene.children.forEach((ch) => {
      if (ch === interior || ch === CA.captain || ch.isLight || ch === deckPivot || ch === seaMesh) return;
      if (ch.visible) shown++;
    });
    return shown === 0;
  }

  function sealOutdoor() {
    const kids = CA.scene.children.slice();
    for (let i = 0; i < kids.length; i++) {
      const ch = kids[i];
      if (ch === interior || ch === CA.captain || ch.isLight || ch === vault || ch === deckPivot || ch === seaMesh) continue;
      if (ch.userData && (ch.userData.libertyKeep || ch.userData.packKeep && ch.name === "mon-interior")) continue;
      if (ch.name === "mon-interior") continue;
      if (!vault) {
        vault = new K.Group();
        vault.name = "lib-vault";
      }
      vault.add(ch);
    }
  }

  function hideWorld() {
    savedFog = CA.scene.fog;
    CA.scene.fog = null;
    sealOutdoor();
    interior.visible = true;
    hall.visible = true;
    crown.visible = false;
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
    if (fillLight) fillLight.intensity = 2.8;
    if (warmLight) warmLight.intensity = 4.2;
    if (faceLight) faceLight.intensity = 1.6;
    if (ironLight) ironLight.intensity = 2.4;
    if (crownLight) crownLight.intensity = 0;
  }

  function showWorld() {
    setCrown(false);
    if (vault) {
      const kids = vault.children.slice();
      kids.forEach((ch) => CA.scene.add(ch));
      vault = null;
    }
    CA.scene.fog = savedFog;
    interior.visible = false;
    savedLights.forEach((s) => { s.o.intensity = s.i; });
    savedLights = [];
    if (savedExposure != null && CA.renderer) {
      CA.renderer.toneMappingExposure = savedExposure;
      if (savedTone != null) CA.renderer.toneMapping = savedTone;
    }
    savedExposure = null;
    savedTone = null;
    if (fillLight) fillLight.intensity = 0;
    if (warmLight) warmLight.intensity = 0;
    if (faceLight) faceLight.intensity = 0;
    if (ironLight) ironLight.intensity = 0;
    if (crownLight) crownLight.intensity = 0;
  }

  function ensureDisk() {
    if (walkDisk) return;
    walkDisk = { x: LX, z: LZ, r: 46 };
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
    geo.setIndex(idx);
    geo.setAttribute("color", new K.Attr(new Float32Array(col), 3));
    const mesh = new K.Mesh(geo, new K.Basic({ vertexColors: true, side: 2 }));
    mesh.name = "lib-sea";
    mesh.userData.packKeep = 1;
    mesh.userData.libertyKeep = 1;
    mesh.userData.rest = Float32Array.from(pos.filter((_, i) => i % 3 === 1));
    return mesh;
  }

  function mountIsle() {
    if (isleMount || !interior) return;
    const root = findNamed("v51-root");
    if (!root) return;
    let statue = null;
    const monuments = [];
    const labels = [];
    const culled = [];
    root.traverse((o) => {
      if (o.userData && o.userData.monumentId === "liberty") statue = o;
      if (o.userData && o.userData.monumentId) monuments.push({ o: o, v: o.visible });
      if (o.name === "v51-label") labels.push({ o: o, v: o.visible });
      const id = o.userData && o.userData.monumentId;
      const tall = id === "arch" || id === "needle" || id === "washington" || id === "liberty" || id === "rushmore";
      if (o.name === "v51-massif" || tall || (o.userData && o.userData.role === "rushmore")) {
        culled.push({ o: o, v: o.visible });
      }
    });
    if (!statue) return;
    root.updateMatrixWorld(true);
    let dock = null;
    root.traverse((o) => { if (!dock && o.name === "v51-dock") dock = o; });
    const center = new K.Vector3();
    if (dock) dock.getWorldPosition(center);
    else center.copy(statue.position);
    const dx = center.x - statue.position.x;
    const dz = center.z - statue.position.z;
    deckPivot = new K.Group();
    deckPivot.name = "lib-deck-pivot";
    deckPivot.userData.packKeep = 1;
    deckPivot.userData.libertyKeep = 1;
    deckPivot.position.set(LX, CROWN_Y - 8.5, LZ - 14);
    deckPivot.rotation.y = Math.atan2(dx, -dz) + 0.35;
    deckPivot.scale.setScalar(0.32);
    CA.scene.add(deckPivot);
    isleMount = {
      root: root,
      parent: root.parent,
      pos: root.position.clone(),
      quat: root.quaternion.clone(),
      scale: root.scale.clone(),
      statue: statue,
      statueVis: statue.visible,
      shade: statue.userData.shade || null,
      shadeVis: statue.userData.shade ? statue.userData.shade.visible : false,
      monuments: monuments,
      labels: labels,
      culled: culled,
      background: CA.scene.background || null
    };
    deckPivot.add(root);
    root.position.set(-statue.position.x, -statue.position.y, -statue.position.z);
    root.rotation.set(0, 0, 0);
    root.scale.set(1, 1, 1);
    root.visible = true;
    statue.visible = false;
    if (isleMount.shade) isleMount.shade.visible = false;
    monuments.forEach((m) => { if (m.o !== statue) m.o.visible = true; });
    labels.forEach((m) => { m.o.visible = false; });
    culled.forEach((m) => { m.o.visible = false; });
    const waterY = -0.55 - statue.position.y;
    const sea = seaDisc(0);
    const seaY = deckPivot.position.y + deckPivot.scale.y * waterY;
    sea.position.set(deckPivot.position.x, seaY, deckPivot.position.z);
    sea.rotation.y = deckPivot.rotation.y;
    CA.scene.add(sea);
    const boats = new K.Mesh(boatFleet(), new K.Lambert({ vertexColors: true }));
    boats.name = "lib-boats";
    boats.userData.packKeep = 1;
    boats.userData.libertyKeep = 1;
    sea.add(boats);
    seaMesh = sea;
    isleMount.sea = sea;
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
    if (home.statue) home.statue.visible = home.statueVis;
    if (home.shade) home.shade.visible = home.shadeVis;
    home.monuments.forEach((m) => { m.o.visible = m.v; });
    home.labels.forEach((m) => { m.o.visible = m.v; });
    (home.culled || []).forEach((m) => { m.o.visible = m.v; });
    if (home.sea && home.sea.parent) home.sea.parent.remove(home.sea);
    if (deckPivot && deckPivot.parent) deckPivot.parent.remove(deckPivot);
    deckPivot = null;
    seaMesh = null;
    CA.scene.background = home.background;
    CA.scene.fog = null;
    if (CA.camera && home.far != null) {
      CA.camera.far = home.far;
      if (CA.camera.updateProjectionMatrix) CA.camera.updateProjectionMatrix();
    }
    isleMount = null;
  }

  function setCrown(v) {
    onCrown = !!v;
    if (!interior) return;
    if (v) {
      hall.visible = false;
      crown.visible = true;
      if (crownLight) crownLight.intensity = 1.5;
      if (warmLight) warmLight.intensity = 0.2;
      if (faceLight) faceLight.intensity = 0;
      if (ironLight) ironLight.intensity = 0;
      mountIsle();
    } else {
      unmountIsle();
      if (hall) hall.visible = true;
      if (crown) crown.visible = false;
      if (crownLight) crownLight.intensity = inside ? 0 : 0;
      if (warmLight && inside) warmLight.intensity = 4.2;
      if (faceLight && inside) faceLight.intensity = 1.6;
      if (ironLight && inside) ironLight.intensity = 2.4;
    }
  }

  function enter() {
    if (inside || !doorWorld || !doorWorld.mesh.visible) return false;
    hideWorld();
    ensureDisk();
    inside = true;
    setCrown(false);
    stand(LX, 0, LZ + 12.2, Math.PI);
    return true;
  }

  function exit() {
    if (!inside || !doorWorld) return false;
    const back = doorWorld;
    inside = false;
    dropDisk();
    showWorld();
    closeCard();
    stand(back.x, back.y, back.z + 1.4, 0);
    return true;
  }

  function goCrown() {
    if (!inside) return false;
    setCrown(true);
    stand(LX, CROWN_Y, LZ + 2.2, Math.PI);
    return true;
  }
  function goDown() {
    if (!inside) return false;
    setCrown(false);
    stand(LX + 8.4, 0, LZ - 26.4, Math.PI);
    return true;
  }
  function goTorch() {
    if (!inside) return false;
    setCrown(false);
    stand(LX, 0, LZ + 11.2, Math.PI);
    return true;
  }
  function goIron() {
    if (!inside) return false;
    setCrown(false);
    stand(LX, 0, LZ - 1.6, Math.PI);
    return true;
  }
  function goCopper() {
    if (!inside) return false;
    setCrown(false);
    stand(LX, 0, LZ - 12.6, Math.PI);
    return true;
  }
  function goEllis() {
    if (!inside) return false;
    setCrown(false);
    stand(LX + 0.4, 0, LZ - 21.6, Math.PI);
    return true;
  }
  function goGuide() {
    if (!inside) return false;
    setCrown(false);
    stand(LX - 3.15, 0, LZ + 8.3, Math.PI);
    return true;
  }

  window.__monumentGround = (function (prev) {
    return function (x, z) {
      if (inside && Math.hypot(x - LX, z - LZ) < 48) return onCrown ? CROWN_Y : 0;
      return prev ? prev(x, z) : null;
    };
  })(window.__monumentGround);

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }

  function ensureCard() {
    if (card) return;
    card = document.createElement("div");
    card.id = "lib-card";
    card.style.cssText = "display:none;position:fixed;left:50%;top:6vh;transform:translateX(-50%);width:min(560px,94vw);max-height:86vh;overflow:auto;background:#f7f1e6;color:#2b2118;border:4px solid #8d6e63;border-radius:16px;padding:14px 14px 12px;z-index:40;font:16px/1.4 Georgia,serif;box-shadow:0 12px 28px rgba(0,0,0,.28)";
    const css = document.createElement("style");
    css.textContent = "#lib-pass{max-height:46vh;overflow-y:auto;padding-right:8px;margin:8px 0 12px}#lib-card button{display:block;width:100%;margin:6px 0;padding:8px 10px;border-radius:10px;border:2px solid #6d4c2f;background:#fff;text-align:left;font:16px/1.35 Georgia,serif}#lib-card .lib-next{width:auto;background:#6d4c2f;color:#fff}#lib-prompt{position:fixed;left:50%;bottom:108px;transform:translateX(-50%);background:rgba(62,39,35,.9);color:#fff;padding:6px 12px;border-radius:14px;z-index:6;font:600 14px Georgia,serif;display:none}@media (max-aspect-ratio:1/1){#lib-card{top:4vh;max-height:78vh;font-size:15px}#lib-pass{max-height:38vh}}";
    document.head.appendChild(css);
    document.body.appendChild(card);
    promptEl = document.createElement("div");
    promptEl.id = "lib-prompt";
    document.body.appendChild(promptEl);
  }

  function showPrompt(text) {
    ensureCard();
    const act = document.getElementById("act");
    if (!text || session) {
      promptEl.style.display = "none";
      if (act && act.dataset.lib) {
        act.style.removeProperty("display");
        delete act.dataset.lib;
      }
      return;
    }
    promptEl.style.display = "block";
    promptEl.textContent = text;
    if (act) {
      act.dataset.lib = "1";
      act.style.setProperty("display", "block", "important");
      act.textContent = "E";
    }
  }

  function openReading() {
    ensureCard();
    session = { phase: "read", i: 0, first: [], second: false };
    card.style.display = "block";
    card.innerHTML = `<div style="font-weight:800">Frédéric Auguste Bartholdi, guide</div><div id="lib-pass">${esc(PASSAGE)}</div><button type="button" class="lib-next" id="lib-go">Questions</button><button type="button" id="lib-close">Close</button>`;
    document.getElementById("lib-go").onclick = () => { session.phase = "ask"; renderQ(); };
    document.getElementById("lib-close").onclick = closeCard;
  }

  function renderQ() {
    const item = QUESTIONS[session.i];
    const shown = session.phase === "practice" ? item.practice : item;
    const title = session.phase === "practice" ? "Practice · 0 coins" : (session.phase === "teach" ? "Let's learn it" : "Statue of Liberty");
    if (session.phase === "teach") {
      card.innerHTML = `<div style="font-weight:800">${title}</div><p>A miss is a lesson. Coins do not change on this step.</p><p><b>Fact.</b> ${esc(item.fact)}</p><p>${esc(item.explanation)}</p><button type="button" class="lib-next" id="lib-prac">Practice</button>`;
      document.getElementById("lib-prac").onclick = () => { session.phase = "practice"; renderQ(); };
      return;
    }
    const buttons = shown.choices.map((choice, i) => `<button type="button" data-i="${i}">${esc(choice)}</button>`).join("");
    const lead = session.phase === "practice" ? `<p>This practice does not change your coins.</p>` : `<p id="lib-pass">${esc(PASSAGE)}</p>`;
    card.innerHTML = `<div style="font-weight:800">${title}</div>${lead}<p style="font-weight:700">${esc(shown.question)}</p>${buttons}<button type="button" id="lib-close">Close</button>`;
    card.querySelectorAll("button[data-i]").forEach((btn) => {
      btn.onclick = () => choose(Number(btn.getAttribute("data-i")));
    });
    document.getElementById("lib-close").onclick = closeCard;
  }

  function practiceFor(item) {
    return {
      question: "Practice, for 0 coins. Which choice matches the fact?",
      choices: [item.explanation, "The opposite is true", "Skip the count", "The sea writes the answer"],
      answer: 0
    };
  }

  function choose(pick) {
    const item = QUESTIONS[session.i];
    if (session.phase === "practice") {
      session.phase = "ask";
      session.second = true;
      renderQ();
      return;
    }
    if (pick !== item.answer) {
      session.first[session.i] = false;
      session.phase = "teach";
      item.practice = practiceFor(item);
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

  function finish() {
    const perfect = session.first.length === QUESTIONS.length && session.first.every(Boolean);
    const v = bag();
    const firstRound = !v.cleared.liberty;
    let gain = 0;
    if (firstRound) {
      gain = perfect ? PAY_PERFECT : PAY_RETRY;
      addCoins(gain);
      v.cleared.liberty = 1;
      v.stamps.liberty = 1;
      const n = Object.keys(v.stamps).filter((k) => v.stamps[k]).length;
      if (n >= 4) v.boat = "constitution";
      persist();
    }
    const paid = firstRound ? " +" + gain + " coins. Your passport has a stamp." : " You already finished this lesson, so this round did not pay again.";
    card.innerHTML = `<div style="font-weight:800">Lesson complete</div><p>${perfect ? "A perfect first try." : "Round complete."}${paid}</p><button type="button" id="lib-done">Back to the hall</button>`;
    document.getElementById("lib-done").onclick = closeCard;
    session = null;
  }

  function closeCard() {
    session = null;
    if (card) card.style.display = "none";
  }

  function nearestSpot() {
    if (!inside || !CA.captain) return null;
    const p = CA.captain.position;
    let best = null;
    spots.forEach((st) => {
      if (onCrown && st.id !== "down") return;
      if (!onCrown && st.id === "down") return;
      const d = Math.hypot(p.x - st.x, p.z - st.z);
      if (d > 3.2) return;
      if (!best || d < best.d) best = { st: st, d: d };
    });
    return best;
  }

  function nearDoor() {
    if (inside || !doorWorld || !doorWorld.mesh.visible || !CA.captain || CA.mode !== "walk") return false;
    const p = CA.captain.position;
    return Math.hypot(p.x - doorWorld.x, p.z - doorWorld.z) < 3.2;
  }

  function ownsPrompt() {
    return inside || nearDoor();
  }

  function act() {
    if (session) return;
    if (!inside && nearDoor()) return enter();
    const hit = nearestSpot();
    if (!hit) return;
    if (hit.st.id === "read") return openReading();
    if (hit.st.id === "up") return goCrown();
    if (hit.st.id === "down") return goDown();
    if (hit.st.id === "out") return exit();
  }

  function onKey(e) {
    if (e.code !== "KeyE" && e.key !== "e" && e.key !== "E") return;
    if (!ownsPrompt()) return;
    if (session) return;
    e.preventDefault();
    e.stopPropagation();
    act();
  }

  function frame() {
    if (guideBake && guideMesh) {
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
      if (beard && faceIds.length) {
        let sx = 0;
        let sy = 0;
        let sz = 0;
        faceIds.forEach((id) => {
          sx += dst[id * 3];
          sy += dst[id * 3 + 1];
          sz += dst[id * 3 + 2];
        });
        const n = faceIds.length;
        beard.position.set(sx / n, sy / n - 0.06, sz / n + 0.02);
      }
      if (guide && inside && !onCrown) {
        const gx = LX + guide.position.x;
        const gz = LZ + guide.position.z;
        const cam = window.__libertyCam;
        const tx = cam ? cam.x : (CA.captain ? CA.captain.position.x : gx);
        const tz = cam ? cam.z : (CA.captain ? CA.captain.position.z : gz + 1);
        guide.rotation.y = Math.atan2(tx - gx, tz - gz);
      } else if (guide) guide.rotation.y = 0.15;
    }
    if (seaMesh && onCrown && seaMesh.userData.rest) {
      const t = performance.now() * 0.001;
      const arr = seaMesh.geometry.attributes.position.array;
      const rest = seaMesh.userData.rest;
      for (let i = 0; i < rest.length; i++) {
        const x = arr[i * 3];
        const z = arr[i * 3 + 2];
        const far = Math.hypot(x, z) > 68;
        arr[i * 3 + 1] = rest[i] + (far ? 0 : Math.sin(x * 0.18 + t * 1.1) * 0.05 + Math.cos(z * 0.14 + t * 0.7) * 0.035);
      }
      seaMesh.geometry.attributes.position.needsUpdate = true;
    }
    if (inside && onCrown && isleMount) {
      isleMount.labels.forEach((m) => { m.o.visible = false; });
      if (isleMount.statue) isleMount.statue.visible = false;
      (isleMount.culled || []).forEach((m) => { m.o.visible = false; });
      const shot = window.__libertyShot;
      window.__libertyCam = shot || {
        crown: 1,
        x: LX,
        y: CROWN_Y + 1.55,
        z: LZ - 0.15,
        lx: LX + 5,
        ly: CROWN_Y - 10,
        lz: LZ - 26
      };
    }
    if (inside) {
      CA.scene.children.forEach((ch) => {
        if (ch === interior || ch === CA.captain || ch.isLight || ch === deckPivot || ch === seaMesh) return;
        if (ch.visible) ch.visible = false;
      });
    }
    if (window.__shotMute) { showPrompt(""); return; }
    if (!ownsPrompt()) return;
    if (session) { showPrompt(""); return; }
    if (nearDoor()) { showPrompt("E · Enter the Statue of Liberty"); return; }
    const hit = nearestSpot();
    showPrompt(hit ? hit.st.label : "");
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

  const renderScene = CA.renderer.render.bind(CA.renderer);
  CA.renderer.render = function (scene, camera) {
    if (inside && scene === CA.scene) {
      sealOutdoor();
      if (onCrown && isleMount) isleMount.labels.forEach((m) => { m.o.visible = false; });
    }
    return renderScene(scene, camera);
  };
  const prevBefore = CA.scene.onBeforeRender;
  CA.scene.onBeforeRender = function (renderer, scene, camera, target) {
    if (inside && scene === CA.scene) {
      sealOutdoor();
      if (onCrown && isleMount) isleMount.labels.forEach((m) => { m.o.visible = false; });
    }
    if (typeof prevBefore === "function") prevBefore.call(scene, renderer, scene, camera, target);
  };

  function clearColumns(shot) {
    const cols = [[-8.2, 12], [8.2, 12], [-8.2, 0], [8.2, 0], [-8.2, -12], [8.2, -12], [-8.2, -24], [8.2, -24]];
    for (let n = 0; n < 4; n++) {
      const ax = shot.x - LX;
      const az = shot.z - LZ;
      const dx = shot.lx - shot.x;
      const dz = shot.lz - shot.z;
      const len2 = dx * dx + dz * dz || 1;
      let hit = null;
      cols.forEach((c) => {
        const t = Math.max(0, Math.min(1, ((c[0] - ax) * dx + (c[1] - az) * dz) / len2));
        if (t > 0.82) return;
        const px = ax + dx * t;
        const pz = az + dz * t;
        if (Math.hypot(px - c[0], pz - c[1]) < 0.62) hit = c;
      });
      if (!hit) break;
      shot.x += ax > hit[0] ? 0.85 : -0.85;
    }
    return shot;
  }

  function pose(name) {
    const shots = {
      torch: { x: LX - 2.4, y: 1.32, z: LZ + 9.7, lx: LX + 0.35, ly: 1.85, lz: LZ + 6.1, hideCaptain: true },
      iron: { x: LX + 0.55, y: 1.6, z: LZ - 5.15, lx: LX, ly: 2.05, lz: LZ - 8.6, hideCaptain: true },
      copper: { x: LX - 0.05, y: 1.55, z: LZ - 14.45, lx: LX, ly: 1.02, lz: LZ - 15.85, hideCaptain: true },
      ellis: { x: LX + 2.4, y: 1.05, z: LZ - 24.15, lx: LX - 0.15, ly: 0.7, lz: LZ - 25.5, hideCaptain: true },
      guide: { x: LX - 1.25, y: 1.5, z: LZ + 8.55, lx: LX + PEOPLE[0].x, ly: 1.52, lz: LZ + PEOPLE[0].z, hideCaptain: true },
      crown: { x: LX, y: CROWN_Y + 1.55, z: LZ - 0.15, lx: LX + 5, ly: CROWN_Y - 10, lz: LZ - 26, hideCaptain: true }
    };
    const shot = shots[name];
    return shot ? clearColumns(shot) : null;
  }

  const boot = readyWait().then(() => Promise.all([
    texFrom("assets/textures/granite-001a.jpg", 3, 3),
    texFrom("assets/textures/limestone-plaster001.jpg", 3, 3),
    texFrom("assets/textures/wood-floor-worn-diff.jpg", 2, 2),
    texFrom("assets/textures/wood-floor-worn-rough.jpg", 2, 2),
    Promise.all(["washington", "bench", "chandelier"].map((name) => fetch("assets/monuments/" + name + ".bin").then((r) => r.arrayBuffer()).catch(() => null)))
  ])).then(([granite, plaster, wood, woodRough, files]) => {
    const bins = {
      guide: files[0] ? parseRig(files[0]) : null,
      bench: files[1] ? parseProp(files[1]) : null,
      chandelier: files[2] ? parseProp(files[2]) : null
    };
    buildInterior({ granite: granite, plaster: plaster, stone: plaster, wood: wood, woodRough: woodRough }, bins);
    findDoor();
    requestAnimationFrame(function loop() {
      try { frame(); } catch (err) { window.__libErr = String(err && err.message || err); }
      requestAnimationFrame(loop);
    });
  }).catch((err) => {
    window.__libErr = String(err && err.message || err);
  });

  function findAll(names) {
    const found = [];
    CA.scene.traverse((o) => {
      if (names.indexOf(o.name) >= 0) found.push(o);
    });
    return found;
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
    const e1x = bx - ax;
    const e1y = by - ay;
    const e1z = bz - az;
    const e2x = cx - ax;
    const e2y = cy - ay;
    const e2z = cz - az;
    const px = dy * e2z - dz * e2y;
    const py = dz * e2x - dx * e2z;
    const pz = dx * e2y - dy * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (det > -1e-7 && det < 1e-7) return null;
    const inv = 1 / det;
    const tx = ox - ax;
    const ty = oy - ay;
    const tz = oz - az;
    const u = (tx * px + ty * py + tz * pz) * inv;
    if (u < 0 || u > 1) return null;
    const qx = ty * e1z - tz * e1y;
    const qy = tz * e1x - tx * e1z;
    const qz = tx * e1y - ty * e1x;
    const v = (dx * qx + dy * qy + dz * qz) * inv;
    if (v < 0 || u + v > 1) return null;
    const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
    return t > 0.03 ? t : null;
  }

  function collectTris(mesh, skip, out) {
    if (!mesh.visible || skip.has(mesh) || !mesh.geometry || !mesh.geometry.attributes || !mesh.geometry.attributes.position) return;
    if (mesh.name === "lib-shade" || mesh.name === "lib-shaft") return;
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
        const x = pos[i * 3];
        const y = pos[i * 3 + 1];
        const z = pos[i * 3 + 2];
        return [
          e[0] * x + e[4] * y + e[8] * z + e[12],
          e[1] * x + e[5] * y + e[9] * z + e[13],
          e[2] * x + e[6] * y + e[10] * z + e[14]
        ];
      };
      const nTri = index ? index.length / 3 : pos.length / 9;
      for (let t = 0; t < nTri; t++) {
        const ia = index ? index[t * 3] : t * 3;
        const ib = index ? index[t * 3 + 1] : t * 3 + 1;
        const ic = index ? index[t * 3 + 2] : t * 3 + 2;
        const a = grab(ia);
        const b = grab(ib);
        const c = grab(ic);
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
    const shot = pose(stop);
    const ox = shot.x;
    const oy = shot.y;
    const oz = shot.z;
    const names = {
      torch: ["lib-torch"],
      iron: ["lib-iron"],
      copper: ["lib-penny", "lib-patina"],
      ellis: ["lib-steamer", "lib-trunks"],
      guide: ["lib-guide"],
      crown: ["lib-sea"]
    }[stop] || [];
    const roots = findAll(names);
    const skip = new Set();
    roots.forEach((r) => r.traverse((o) => skip.add(o)));
    if (CA.captain) skip.add(CA.captain);
    const hero = [];
    const other = [];
    roots.forEach((r) => r.traverse((o) => collectTris(o, new Set(), hero)));
    if (stop === "crown") {
      if (crown) crown.traverse((o) => collectTris(o, skip, other));
      CA.scene.traverse((o) => {
        if (o.visible && o.name && /arch|needle|washington|rushmore|massif|v51-label/.test(o.name)) collectTris(o, skip, other);
      });
    } else if (interior) interior.traverse((o) => collectTris(o, skip, other));
    const samples = [];
    const fdx = shot.lx - ox;
    const fdy = shot.ly - oy;
    const fdz = shot.lz - oz;
    const flen = Math.hypot(fdx, fdy, fdz) || 1;
    const fx = fdx / flen;
    const fy = fdy / flen;
    const fz = fdz / flen;
    const rightx = -fz;
    const rightz = fx;
    const rightL = Math.hypot(rightx, rightz) || 1;
    const span = stop === "crown" ? 0.2 : 0.16;
    const rise = stop === "crown" ? 0.12 : 0.12;
    const dist = stop === "crown" ? 8 : flen;
    for (let iy = 0; iy < 4; iy++) {
      for (let ix = 0; ix < 5; ix++) {
        const u = (ix - 2) * span;
        const v = (iy - 1.5) * rise;
        samples.push(ox + fx * dist + (rightx / rightL) * u, oy + fy * dist + v, oz + fz * dist + (rightz / rightL) * u);
      }
    }
    let seen = 0;
    let blocked = 0;
    for (let i = 0; i < samples.length; i += 3) {
      const dx = samples[i] - ox;
      const dy = samples[i + 1] - oy;
      const dz = samples[i + 2] - oz;
      const len = Math.hypot(dx, dy, dz) || 1;
      const tHero = closest(hero, ox, oy, oz, dx / len, dy / len, dz / len, 80);
      if (tHero >= 79) continue;
      seen++;
      const tOther = closest(other, ox, oy, oz, dx / len, dy / len, dz / len, tHero);
      if (tOther < tHero - 0.05) blocked++;
    }
    return {
      stop: stop,
      seen: seen,
      blocked: blocked,
      fraction: seen ? blocked / seen : 1
    };
  }

  function peopleClear() {
    const names = ["torch", "iron", "copper", "ellis", "guide", "crown"];
    return PEOPLE.map((p) => {
      let min = 1e9;
      let camera = "";
      names.forEach((n) => {
        const s = pose(n);
        const d = Math.hypot(s.x - (LX + p.x), s.z - (LZ + p.z));
        if (d < min) {
          min = d;
          camera = n;
        }
      });
      return { id: p.id, x: p.x, z: p.z, yaw: p.yaw, min: Math.round(min * 100) / 100, camera: camera, clear: min >= 1.35 };
    });
  }

  window.LibertyInterior = {
    ready: boot,
    PASSAGE: PASSAGE,
    QUESTIONS: QUESTIONS,
    bag: bag,
    enter: enter,
    exit: exit,
    goCrown: goCrown,
    goDown: goDown,
    goTorch: goTorch,
    goIron: goIron,
    goCopper: goCopper,
    goEllis: goEllis,
    goGuide: goGuide,
    openReading: openReading,
    answer: (i) => { if (session) choose(i); },
    inside: () => inside,
    onCrown: () => onCrown,
    door: () => doorWorld,
    exteriorHidden: exteriorHidden,
    words: () => PASSAGE.split(/\s+/).filter(Boolean).length,
    ownsPrompt: ownsPrompt,
    pose: pose,
    spots: spots,
    people: () => PEOPLE.map((p) => ({ id: p.id, x: p.x, z: p.z, yaw: p.yaw })),
    peopleClear: peopleClear,
    cover: cover
  };
})();
