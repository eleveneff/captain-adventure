/* Enterable monuments. Round 1 is the Washington Monument.
   The interior is its own place: the island is hidden while you are inside.
   Progress is state.v53. Coins, fuel, and older saves stay as they are. */
(function () {
  const CA = window.CaptainAdventure;
  if (!CA || !CA.scene || !CA.gfxKit) return;

  const K = CA.gfxKit;
  const IX = 9200;
  const IZ = 9200;
  const PAY_PERFECT = 20;
  const PAY_RETRY = 10;
  const STAMPS_FOR_BOAT = 4;
  const BOAT_ID = "constitution";

  const PASSAGE = [
    "The Washington Monument is a tall stone tower on the National Mall in Washington, D.C. It honors George Washington. He led the Continental Army in the Revolutionary War, and he was the first president. Workers finished the tower in 1884. It stands about 555 feet tall. From the outside it is an obelisk: a four-sided pillar that narrows to a point.",
    "The Revolutionary War was the fight that separated the thirteen colonies from Great Britain. In April 1775, the first shots were fired at Lexington and Concord, two towns in Massachusetts. In June 1775, the armies fought at Bunker Hill, near Boston. The colonists left the hill, but they showed they would stand their ground. On July 4, 1776, Congress approved the Declaration of Independence. The document said the colonies were free states. The war did not end on that day.",
    "Washington kept the army together through hard winters. In December 1776 he led a surprise crossing of the icy Delaware River, and his soldiers won a battle at Trenton. In 1777 the Americans won at Saratoga, in New York. That victory helped persuade France to join the war. The last great battle was at Yorktown, Virginia, in 1781. American and French troops trapped a British army there. People were wounded and killed in these battles. This room names the places and the years. It does not show the fighting.",
    "A wide table in the map room lights up those five places. The map's scale is printed in the corner: 1 inch stands for 100 miles. The line from Saratoga to Yorktown measures 3 inches. The guide asks you to turn that scale into miles, and to keep the years in order: 1775, then 1776, then 1777, then 1781. The stone monument came later, in 1884, so visitors would remember the general.",
    "When the questions are finished, a bell in the hall rings once. The ring means the lesson is complete. It does not add coins. An elevator then goes to a high deck. The windows show a picture saved before you came inside."
  ].join(" ");

  const QUESTIONS = [
    {
      fact: "The passage is about George Washington, the Revolutionary War, and the monument raised for him.",
      question: "What is this passage mostly about?",
      choices: [
        "George Washington, the Revolutionary War, and the monument raised for him",
        "How to sail a tall ship across the ocean",
        "The rules of a baseball game",
        "A gold mine in California"
      ],
      answer: 0,
      explanation: "The passage tells Washington's part in the Revolutionary War and why the monument honors him."
    },
    {
      fact: "On the map, 1 inch stands for 100 miles, and the line from Saratoga to Yorktown is 3 inches. 3 × 100 = 300.",
      question: "The map uses 1 inch for 100 miles. The line from Saratoga to Yorktown is 3 inches. How many miles is that line?",
      choices: ["300 miles", "30 miles", "103 miles", "1,000 miles"],
      answer: 0,
      explanation: "Three inches times 100 miles per inch is 300 miles."
    },
    {
      fact: "In this passage, an obelisk is a four-sided pillar that narrows to a point.",
      question: "In this passage, what is an obelisk?",
      choices: [
        "A four-sided pillar that narrows to a point",
        "A kind of coin",
        "A sailing ship",
        "A battle on a hill"
      ],
      answer: 0,
      explanation: "The passage says an obelisk is a four-sided pillar that narrows to a point."
    }
  ];

  const BATTLES = [
    { name: "Lexington and Concord", year: "1775", x: 0.72, y: 0.28 },
    { name: "Bunker Hill", year: "1775", x: 0.7, y: 0.34 },
    { name: "Trenton", year: "1776", x: 0.62, y: 0.48 },
    { name: "Saratoga", year: "1777", x: 0.58, y: 0.32 },
    { name: "Yorktown", year: "1781", x: 0.6, y: 0.62 }
  ];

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
  let bellUntil = 0;
  let panorama = null;
  let inside = false;
  let onDeck = false;
  let hidden = [];
  let savedFog = null;
  let walkDisk = null;
  let doorWorld = null;
  let session = null;
  let card = null;
  let promptEl = null;
  let washLight = null;
  const spots = [];

  function readyWait() {
    const lib = window.CaptainLiberty;
    if (lib && lib.ready && lib.ready.then) return lib.ready;
    return Promise.resolve();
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

  function placeInstance(mesh, i, x, y, z, sx, sy, sz) {
    const a = mesh.instanceMatrix.array;
    const o = i * 16;
    a[o] = sx; a[o + 1] = 0; a[o + 2] = 0; a[o + 3] = 0;
    a[o + 4] = 0; a[o + 5] = sy; a[o + 6] = 0; a[o + 7] = 0;
    a[o + 8] = 0; a[o + 9] = 0; a[o + 10] = sz; a[o + 11] = 0;
    a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
  }

  function plaque(text, parent, x, y, z, w) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 128;
    const g = c.getContext("2d");
    g.fillStyle = "#f4e2c0";
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = "#6d4c2f";
    g.lineWidth = 10;
    g.strokeRect(8, 8, 496, 112);
    g.fillStyle = "#3e2723";
    g.font = "bold 42px Georgia, serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, 256, 64);
    const tex = new K.CanvasTex(c);
    tex.colorSpace = "srgb";
    tex.needsUpdate = true;
    const mesh = add(new K.Plane(w || 1.6, 0.4), new K.Lambert({ map: tex }), x, y, z, parent, "mon-plaque");
    return mesh;
  }

  function paintMap() {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 640;
    const g = c.getContext("2d");
    g.fillStyle = "#e7d3a1";
    g.fillRect(0, 0, 1024, 640);
    g.fillStyle = "#7ea36a";
    g.beginPath();
    g.moveTo(520, 80);
    g.bezierCurveTo(760, 120, 820, 260, 700, 420);
    g.bezierCurveTo(640, 520, 560, 580, 500, 560);
    g.bezierCurveTo(420, 500, 400, 300, 480, 140);
    g.closePath();
    g.fill();
    g.strokeStyle = "#5d4037";
    g.lineWidth = 6;
    g.stroke();
    g.strokeStyle = "#1565c0";
    g.lineWidth = 8;
    g.beginPath();
    g.moveTo(640, 210);
    g.lineTo(620, 400);
    g.stroke();
    g.fillStyle = "#3e2723";
    g.font = "bold 36px Georgia, serif";
    g.fillText("1 inch = 100 miles", 48, 70);
    BATTLES.forEach((b) => {
      const x = b.x * 1024;
      const y = b.y * 640;
      g.fillStyle = "#c62828";
      g.beginPath();
      g.arc(x, y, 16, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#3e2723";
      g.font = "bold 28px Georgia, serif";
      g.fillText(b.name + "  " + b.year, x + 22, y + 8);
    });
    const tex = new K.CanvasTex(c);
    tex.colorSpace = "srgb";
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

  function guide(parent, x, y, z) {
    const g = new K.Group();
    g.position.set(x, y, z);
    g.name = "mon-guide";
    parent.add(g);
    const cloth = std({ color: 0x1a3f8b, roughness: 0.72, metalness: 0.02 });
    const skin = std({ color: 0xf0c9a0, roughness: 0.6, metalness: 0 });
    const hair = std({ color: 0xf7f4ee, roughness: 0.55, metalness: 0 });
    const boot = std({ color: 0x2b2118, roughness: 0.7, metalness: 0 });
    const body = add(new K.Cyl(0.34, 0.42, 1.15, 12), cloth, 0, 1.05, 0, g, "mon-guide");
    body.scale.set(1.05, 1, 0.8);
    add(new K.Sphere(0.28, 12, 10), skin, 0, 1.82, 0, g, "mon-guide");
    add(new K.Sphere(0.3, 10, 8), hair, 0, 1.96, -0.02, g, "mon-guide").scale.set(1, 0.55, 1);
    add(new K.Sphere(0.16, 8, 6), hair, -0.2, 1.78, 0, g, "mon-guide");
    add(new K.Sphere(0.16, 8, 6), hair, 0.2, 1.78, 0, g, "mon-guide");
    add(new K.Cyl(0.09, 0.1, 0.7, 8), boot, -0.16, 0.35, 0, g, "mon-guide");
    add(new K.Cyl(0.09, 0.1, 0.7, 8), boot, 0.16, 0.35, 0, g, "mon-guide");
    add(new K.Cyl(0.08, 0.08, 0.55, 8), cloth, -0.42, 1.15, 0, g, "mon-guide").rotation.z = 0.4;
    add(new K.Cyl(0.08, 0.08, 0.55, 8), cloth, 0.42, 1.15, 0, g, "mon-guide").rotation.z = -0.4;
    const cravat = add(new K.Sphere(0.08, 8, 6), std({ color: 0xfff8e8, roughness: 0.5, metalness: 0 }), 0, 1.5, 0.16, g, "mon-guide");
    cravat.scale.set(1.2, 0.7, 0.6);
    plaque("George Washington", g, 0, 2.45, 0, 1.8);
    return g;
  }

  function buildInterior(mats) {
    interior = new K.Group();
    interior.name = "mon-interior";
    interior.position.set(IX, 0, IZ);
    interior.visible = false;
    interior.userData.packKeep = 1;
    CA.scene.add(interior);

    const wood = std({
      map: mats.wood,
      roughnessMap: mats.woodRough,
      roughness: 0.62,
      metalness: 0.02,
      color: 0xfff1dc
    });
    const stone = std({
      map: mats.stone,
      roughness: 0.84,
      metalness: 0.02,
      color: 0xf0e2cc
    });
    const brass = std({
      map: mats.metal,
      roughnessMap: mats.metalRough,
      roughness: 0.38,
      metalness: 0.82,
      color: 0xffd56a,
      emissive: 0x3a2408,
      emissiveIntensity: 0.18
    });
    const bookColors = [0x8d3b3b, 0x2f5d34, 0x1e3a6e, 0xc4a15a];
    const bookMats = bookColors.map((c) => std({ color: c, roughness: 0.7, metalness: 0.04 }));

    const floor = add(new K.Box(28, 0.28, 46), wood, 6, 0.14, 6, interior, "mon-floor");
    floor.userData.packKeep = 1;
    add(new K.Box(28, 11.2, 0.45), wood, 6, 5.6, -16.8, interior, "mon-wall");
    add(new K.Box(0.45, 11, 46), wood, -7.8, 5.5, 6, interior, "mon-wall");
    add(new K.Box(0.45, 11, 46), stone, 19.8, 5.5, 6, interior, "mon-wall");
    add(new K.Box(28, 11.2, 0.45), wood, 6, 5.6, 32, interior, "mon-wall");
    add(new K.Box(28, 0.35, 46), wood, 6, 11.4, 6, interior, "mon-ceiling");

    const rug = add(new K.Plane(6.5, 9), new K.Lambert({ map: paintRug() }), 2, 0.32, 2, interior, "mon-rug");
    rug.rotation.x = -Math.PI / 2;

    const cols = instances(new K.Cyl(0.38, 0.46, 10.6, 12), stone, 8, interior, "mon-columns");
    [[-5, -8], [8, -8], [-5, 12], [8, 12], [-5, 24], [14, 4], [14, 16], [2, 22]].forEach((p, i) => {
      placeInstance(cols, i, p[0], 5.4, p[1], 1, 1, 1);
    });
    cols.instanceMatrix.needsUpdate = true;

    const book = instances(new K.Box(0.18, 0.72, 0.42), bookMats[0], 80, interior, "mon-books");
    const bookB = instances(new K.Box(0.16, 0.64, 0.4), bookMats[1], 80, interior, "mon-books");
    const bookC = instances(new K.Box(0.2, 0.8, 0.38), bookMats[2], 40, interior, "mon-books");
    let n = 0;
    for (let shelf = 0; shelf < 4; shelf++) {
      for (let i = 0; i < 20; i++) {
        const z = -12 + i * 0.85;
        const y = 1.2 + shelf * 1.15;
        placeInstance(book, n, -7.2, y, z, 1, 1, 1);
        placeInstance(bookB, n, 19.2, y, z, 1, 1, 1);
        if (shelf < 2) placeInstance(bookC, n, -6.9, y + 0.1, z + 0.2, 1, 1, 1);
        n++;
      }
    }
    book.instanceMatrix.needsUpdate = true;
    bookB.instanceMatrix.needsUpdate = true;
    bookC.instanceMatrix.needsUpdate = true;
    book.count = 80;
    bookB.count = 80;
    bookC.count = 40;

    add(new K.Box(3.2, 0.16, 1.5), wood, 1.2, 0.95, 1.2, interior, "mon-desk");
    const globe = add(new K.Sphere(0.34, 16, 12), new K.Lambert({ map: paintGlobe() }), 0.3, 1.28, 1.1, interior, "mon-globe");
    globe.userData.dress = 1;
    globe.userData.rad = 0.34;
    const quill = add(new K.Cone(0.03, 0.42, 6), std({ color: 0xf7f4ee, roughness: 0.5, metalness: 0 }), 1.8, 1.2, 1.4, interior, "mon-quill");
    quill.rotation.z = 0.8;
    quill.userData.dress = 1;
    quill.userData.rad = 0.25;
    const ink = add(new K.Sphere(0.08, 8, 6), std({ color: 0x1a237e, roughness: 0.3, metalness: 0.2 }), 1.55, 1.08, 1.15, interior, "mon-ink");
    ink.userData.dress = 1;
    ink.userData.rad = 0.1;

    const lanterns = instances(new K.Cyl(0.12, 0.16, 0.55, 8), brass, 6, interior, "mon-lanterns");
    [[-4, 3.2, -6], [10, 3.2, -6], [4, 3.4, 14], [16, 3.2, 8], [-2, 8.5, 2], [12, 8.2, 18]].forEach((p, i) => {
      placeInstance(lanterns, i, p[0], p[1], p[2], 1, 1, 1);
    });
    lanterns.instanceMatrix.needsUpdate = true;
    const bulbs = instances(new K.Sphere(0.08, 8, 6), new K.Basic({ color: 0xfff1c4 }), 6, interior, "mon-bulbs");
    [[-4, 3.15, -6], [10, 3.15, -6], [4, 3.35, 14], [16, 3.15, 8], [-2, 8.45, 2], [12, 8.15, 18]].forEach((p, i) => {
      placeInstance(bulbs, i, p[0], p[1], p[2], 1, 1, 1);
    });
    bulbs.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < 3; i++) {
      const shaft = add(new K.Cone(1.1, 8, 10, 1, true), new K.Basic({
        color: 0xffe0a8, transparent: true, opacity: 0.13, depthWrite: false, side: 2
      }), 16 - i * 0.2, 7.2, -4 + i * 5, interior, "mon-shaft");
      shaft.rotation.z = Math.PI;
    }

    guide(interior, -3.2, 0, -1.5);
    plaque("The archive", interior, -3.2, 3.3, -1.5, 1.5);

    bellPivot = new K.Group();
    bellPivot.position.set(8.5, 4.2, -10);
    bellPivot.name = "mon-bell";
    interior.add(bellPivot);
    add(new K.Box(0.12, 1.4, 0.12), wood, -0.7, 0.4, 0, bellPivot, "mon-bell");
    add(new K.Box(0.12, 1.4, 0.12), wood, 0.7, 0.4, 0, bellPivot, "mon-bell");
    add(new K.Box(1.7, 0.12, 0.14), wood, 0, 1.05, 0, bellPivot, "mon-bell");
    const bell = add(new K.Cyl(0.28, 0.55, 0.8, 16), brass, 0, 0.35, 0, bellPivot, "mon-bell");
    bell.scale.set(1, 1, 1);
    add(new K.Sphere(0.1, 8, 6), brass, 0, 0.05, 0, bellPivot, "mon-bell");

    add(new K.Box(2.2, 3.2, 0.2), wood, -6.5, 1.7, 12, interior, "mon-elevator");
    plaque("Elevator", interior, -6.5, 3.5, 12.2, 1.4);

    add(new K.Box(8, 0.2, 10), wood, 2, 0.2, 20, interior, "mon-sign-floor");
    add(new K.Box(6.2, 0.18, 1.6), wood, 2, 0.95, 20, interior, "mon-sign-table");
    const chairs = instances(new K.Cyl(0.22, 0.22, 0.9, 8), wood, 6, interior, "mon-chairs");
    [-1.2, 0.4, 1.8, 3.2, 4.4, 5.2].forEach((x, i) => placeInstance(chairs, i, x, 0.55, 21.3, 1, 1, 1));
    chairs.instanceMatrix.needsUpdate = true;
    plaque("The Declaration, 1776", interior, 2, 2.4, 18.2, 2.4);

    add(new K.Box(10, 0.7, 6), stone, 2, 0.7, -6, interior, "mon-map-base");
    const mapTop = add(new K.Plane(9.2, 5.2), new K.Basic({ map: paintMap() }), 2, 1.08, -6, interior, "mon-map");
    mapTop.rotation.x = -Math.PI / 2;
    BATTLES.forEach((b) => {
      const mx = 2 + (b.x - 0.5) * 8;
      const mz = -6 + (0.5 - b.y) * 4.4;
      const pin = add(new K.Sphere(0.12, 8, 6), new K.Basic({ color: 0xff7043 }), mx, 1.2, mz, interior, "mon-pin");
      pin.userData.dress = 1;
      pin.userData.rad = 0.12;
    });
    plaque("Revolutionary War", interior, 2, 2.6, -9.2, 2.6);

    const screen = add(new K.Plane(12, 6.5), new K.Basic({ color: 0x8ec6ea }), -6.5, 17.2, 4, interior, "mon-view");
    screen.name = "mon-panorama";
    panorama = screen;
    add(new K.Box(16, 0.25, 22), wood, -6.5, 14, 6, interior, "mon-deck");
    add(new K.Box(0.4, 6, 12), wood, -13.2, 17, 8, interior, "mon-deck");
    add(new K.Box(0.4, 6, 12), wood, 0.2, 17, 8, interior, "mon-deck");
    const rail = instances(new K.Cyl(0.06, 0.06, 1.1, 6), brass, 8, interior, "mon-rail");
    for (let i = 0; i < 8; i++) placeInstance(rail, i, -12 + i * 1.5, 14.7, 3.2, 1, 1, 1);
    rail.instanceMatrix.needsUpdate = true;

    washLight = new K.PointLight(0xffe2b0, 0, 36);
    washLight.position.set(16, 8, 0);
    interior.add(washLight);
    const fill = new K.PointLight(0xfff6e4, 0, 28);
    fill.position.set(2, 9, 8);
    fill.name = "mon-fill";
    interior.add(fill);

    spots.push({ id: "read", x: IX + 1.2, z: IZ + 1.2, y: 0, label: "E · Read the passage" });
    spots.push({ id: "sign", x: IX + 2, z: IZ + 20, y: 0, label: "The signing room" });
    spots.push({ id: "map", x: IX + 2, z: IZ - 6, y: 0, label: "The battle map" });
    spots.push({ id: "up", x: IX - 6.5, z: IZ + 12, y: 0, label: "E · Ride the elevator" });
    spots.push({ id: "down", x: IX - 6.5, z: IZ + 8, y: 14, label: "E · Ride down" });
    spots.push({ id: "out", x: IX + 2, z: IZ - 15, y: 0, label: "E · Leave the monument" });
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
    if (!inside) return false;
    let shown = 0;
    hidden.forEach((o) => { if (o.visible) shown++; });
    return shown === 0 && interior.visible;
  }

  function hideWorld() {
    hidden = [];
    savedFog = CA.scene.fog;
    CA.scene.fog = null;
    CA.scene.children.forEach((ch) => {
      if (ch === interior || ch === CA.captain || ch.isLight) return;
      if (!ch.visible) return;
      hidden.push(ch);
      ch.visible = false;
    });
    interior.visible = true;
    if (washLight) washLight.intensity = 2.6;
    const fill = interior.getObjectByName("mon-fill");
    if (fill) fill.intensity = 1.1;
  }

  function showWorld() {
    hidden.forEach((ch) => { ch.visible = true; });
    hidden = [];
    CA.scene.fog = savedFog;
    interior.visible = false;
    if (washLight) washLight.intensity = 0;
    const fill = interior.getObjectByName("mon-fill");
    if (fill) fill.intensity = 0;
    onDeck = false;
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
    cam.fov = 55;
    cam.position.set(src.x, src.y + 8, src.z + 2);
    cam.lookAt(0, 2, 0);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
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
    cam.fov = fov;
    cam.position.copy(pos);
    cam.quaternion.copy(quat);
    cam.updateProjectionMatrix();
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

  function enter() {
    if (inside || !doorWorld || !doorWorld.mesh.visible) return false;
    bakeView();
    hideWorld();
    ensureDisk();
    inside = true;
    onDeck = false;
    stand(IX + 2, 0, IZ + 8, Math.PI);
    return true;
  }

  function inVolume() {
    return !!(CA.captain && Math.hypot(CA.captain.position.x - IX, CA.captain.position.z - IZ) < 50);
  }

  function exit() {
    if ((!inside && !inVolume()) || !doorWorld) return false;
    const back = doorWorld;
    inside = false;
    onDeck = false;
    dropDisk();
    showWorld();
    closeCard();
    stand(back.x, back.y, back.z + 1.2, Math.atan2(-back.x, -back.z));
    return true;
  }

  function goDeck() {
    if (!inside) return false;
    onDeck = true;
    stand(IX - 6.5, 14, IZ + 4, Math.PI);
    return true;
  }
  function goDown() {
    if (!inside) return false;
    onDeck = false;
    stand(IX - 6.5, 0, IZ + 13, 0);
    return true;
  }
  function goSigning() {
    if (!inside) return false;
    onDeck = false;
    stand(IX + 2, 0, IZ + 18, Math.PI);
    return true;
  }
  function goMap() {
    if (!inside) return false;
    onDeck = false;
    stand(IX + 2, 0, IZ - 1, Math.PI);
    return true;
  }

  window.__monumentGround = function (x, z) {
    if (!inside) return null;
    if (Math.hypot(x - IX, z - IZ) > 40) return null;
    return onDeck ? 14 : 0;
  };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }

  function ensureCard() {
    if (card) return;
    card = document.createElement("div");
    card.id = "mon-card";
    card.style.cssText = "display:none;position:fixed;left:50%;top:6vh;transform:translateX(-50%);width:min(560px,94vw);max-height:86vh;overflow:auto;background:#f7f1e6;color:#2b2118;border:4px solid #8d6e63;border-radius:16px;padding:14px 14px 12px;z-index:40;font:16px/1.4 Georgia,serif;box-shadow:0 12px 28px rgba(0,0,0,.28)";
    const css = document.createElement("style");
    css.textContent = "#mon-pass{max-height:46vh;overflow-y:auto;padding-right:8px;margin:8px 0 12px}#mon-card button{display:block;width:100%;margin:6px 0;padding:8px 10px;border-radius:10px;border:2px solid #6d4c2f;background:#fff;text-align:left;font:16px/1.35 Georgia,serif}#mon-card .mon-next{width:auto;background:#6d4c2f;color:#fff}#mon-prompt{position:fixed;left:50%;bottom:108px;transform:translateX(-50%);background:rgba(62,39,35,.9);color:#fff;padding:6px 12px;border-radius:14px;z-index:6;font:600 14px Georgia,serif;display:none}@media (max-aspect-ratio:1/1){#mon-card{top:4vh;max-height:78vh;font-size:15px}#mon-pass{max-height:38vh}}";
    document.head.appendChild(css);
    document.body.appendChild(card);
    promptEl = document.createElement("div");
    promptEl.id = "mon-prompt";
    document.body.appendChild(promptEl);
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
    session = { phase: "read", i: 0, first: [], second: false };
    card.style.display = "block";
    card.innerHTML = `<div style="font-weight:800">George Washington, guide</div><div id="mon-pass">${esc(PASSAGE)}</div><button type="button" class="mon-next" id="mon-go">Questions</button><button type="button" id="mon-close">Close</button>`;
    document.getElementById("mon-go").onclick = () => { session.phase = "ask"; renderQ(); };
    document.getElementById("mon-close").onclick = closeCard;
  }

  function renderQ() {
    const item = QUESTIONS[session.i];
    const shown = session.phase === "practice" ? item.practice : item;
    const title = session.phase === "practice" ? "Practice · 0 coins" : (session.phase === "teach" ? "Let's learn it" : "Washington Monument");
    if (session.phase === "teach") {
      card.innerHTML = `<div style="font-weight:800">${title}</div><p>A miss is a lesson. Coins do not change on this step.</p><p><b>Fact.</b> ${esc(item.fact)}</p><p>${esc(item.explanation)}</p><button type="button" class="mon-next" id="mon-prac">Practice</button>`;
      document.getElementById("mon-prac").onclick = () => { session.phase = "practice"; renderQ(); };
      return;
    }
    const buttons = shown.choices.map((choice, i) =>
      `<button type="button" data-i="${i}">${esc(choice)}</button>`
    ).join("");
    const lead = session.phase === "practice" ? `<p>This practice does not change your coins.</p>` : `<p id="mon-pass">${esc(PASSAGE)}</p>`;
    card.innerHTML = `<div style="font-weight:800">${title}</div>${lead}<p style="font-weight:700">${esc(shown.question)}</p>${buttons}<button type="button" id="mon-close">Close</button>`;
    card.querySelectorAll("button[data-i]").forEach((btn) => {
      btn.onclick = () => choose(Number(btn.getAttribute("data-i")));
    });
    document.getElementById("mon-close").onclick = closeCard;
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
    }
    ringBell();
    const paid = firstRound ? " +" + gain + " coins. The bell rings. Your passport has a stamp." : " You already finished this lesson, so this round did not pay again.";
    card.innerHTML = `<div style="font-weight:800">Lesson complete</div><p>${perfect ? "A perfect first try." : "Round complete."}${paid}</p><button type="button" id="mon-done">Back to the hall</button>`;
    document.getElementById("mon-done").onclick = closeCard;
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
      if (st.y > 8 !== onDeck && st.id !== "out") {
        if (st.id !== "down" && onDeck) return;
        if (st.id === "down" && !onDeck) return;
      }
      if (onDeck && st.id !== "down") return;
      if (!onDeck && st.id === "down") return;
      const d = Math.hypot(p.x - st.x, p.z - st.z);
      const reach = st.id === "sign" || st.id === "map" ? 4.5 : 2.6;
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
    if (e.code !== "KeyE" && e.key !== "e" && e.key !== "E") return;
    if (session) return;
    if (!nearDoor() && !nearestSpot()) return;
    e.preventDefault();
    e.stopPropagation();
    act();
  }

  function frame() {
    if (bellPivot && performance.now() < bellUntil) {
      bellPivot.rotation.z = Math.sin(performance.now() * 0.012) * 0.45;
    } else if (bellPivot) bellPivot.rotation.z = 0;
    if (inside) {
      CA.scene.children.forEach((ch) => {
        if (ch === interior || ch === CA.captain || ch.isLight) return;
        if (ch.visible) ch.visible = false;
      });
    }
    if (session) { showPrompt(""); return; }
    if (nearDoor()) { showPrompt("E · Enter the Washington Monument"); return; }
    const hit = nearestSpot();
    showPrompt(hit ? hit.st.label : "");
  }

  const actBtn = document.getElementById("act");
  if (actBtn) {
    actBtn.addEventListener("click", (e) => {
      if (!nearDoor() && !nearestSpot()) return;
      e.preventDefault();
      e.stopPropagation();
      act();
    }, true);
  }
  document.addEventListener("keydown", onKey, true);

  const renderScene = CA.renderer.render.bind(CA.renderer);
  CA.renderer.render = function (scene, camera) {
    if (inside && scene === CA.scene) {
      scene.children.forEach((ch) => {
        if (ch === interior || ch === CA.captain || ch.isLight) return;
        ch.visible = false;
      });
    }
    return renderScene(scene, camera);
  };

  const boot = readyWait().then(() => Promise.all([
    texFrom("assets/textures/wood-floor-worn-diff.jpg", 4, 5),
    texFrom("assets/textures/wood-floor-worn-rough.jpg", 4, 5),
    texFrom("assets/textures/stone-tiles-diff.jpg", 3, 3),
    texFrom("assets/textures/metal-009-color.jpg", 2, 2),
    texFrom("assets/textures/metal-009-rough.jpg", 2, 2)
  ])).then(([wood, woodRough, stone, metal, metalRough]) => {
    const warm = bakeWarmth(wood);
    buildInterior({
      wood: warm,
      woodRough: woodRough,
      stone: stone,
      metal: metal,
      metalRough: metalRough
    });
    findDoor();
    requestAnimationFrame(function loop() {
      try { frame(); } catch (err) { window.__monErr = String(err && err.message || err); }
      requestAnimationFrame(loop);
    });
  });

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
    goMap: goMap,
    openReading: openReading,
    answer: (i) => { if (session) choose(i); },
    ring: ringBell,
    inside: () => inside,
    onDeck: () => onDeck,
    door: () => doorWorld,
    exteriorHidden: exteriorHidden,
    words: () => PASSAGE.split(/\s+/).filter(Boolean).length,
    spots: spots
  };
})();
