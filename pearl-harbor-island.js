/* Captain Adventure — Phase 5 Concept: JOH-58 Pearl Harbor Memorial Exhibit Island.
 * Standalone, disjoint WebGL2 module sized for the open (420, 210) Pacific Memorial Atoll
 * slot from the JOH-59 audit (147.4 m clear water from Liberty).
 *
 * Strictly WebGL2; zero external imports. Zero side effects on load other
 * than registering window.PearlHarborIsland (or globalThis.PearlHarborIsland).
 */
(function (root) {
  "use strict";

  const _warnTs = Object.create(null);
  function _warnOnce(tag, err) {
    const now = Date.now();
    if (_warnTs[tag] && now - _warnTs[tag] < 10000) return;
    _warnTs[tag] = now;
    if (typeof console !== "undefined" && console.warn) {
      console.warn(tag, err);
    }
  }

  // ---------- 1. JOH-59 Spatial Anchor & Clearance Helpers ----------
  const ANCHOR = Object.freeze({
    id: "pearl-harbor",
    name: "Pacific Memorial Atoll",
    exhibit: "Pearl Harbor Memorial",
    x: 420,
    z: 210,
    radius: 22,
    approachBearingDeg: 243.4,
    homeX: 0,
    homeZ: 0,
    homeDistanceM: Number(Math.hypot(420, 210).toFixed(1)),
    libertyX: 230.4,
    libertyZ: 160.7,
    libertyRadius: 26.5,
    libertyClearanceM: 147.4,
    minNeighborClearanceM: 110,
    spotRadius: 3.1
  });

  const INTERACT_SPOT = Object.freeze({
    id: "pearl-harbor:plaque",
    label: "Pearl Harbor Memorial",
    x: ANCHOR.x - 1.5,
    z: ANCHOR.z - 2.2,
    r: ANCHOR.spotRadius
  });

  const MAP_MARKERS = Object.freeze([
    Object.freeze({ id: "harbor-mouth", label: "Harbor Entrance", x: 0.46, y: 0.84 }),
    Object.freeze({ id: "ford-island", label: "Ford Island", x: 0.50, y: 0.48 }),
    Object.freeze({ id: "memorial", label: "Memorial Pavilion", x: 0.62, y: 0.44 }),
    Object.freeze({ id: "visitor-center", label: "Visitor Center", x: 0.72, y: 0.34 }),
    Object.freeze({ id: "pacific-approach", label: "Atoll Dock", x: 0.34, y: 0.62 })
  ]);

  function computeClearance(otherX, otherZ, otherRadius) {
    const centerDist = Math.hypot(ANCHOR.x - otherX, ANCHOR.z - otherZ);
    const clearWater = centerDist - ANCHOR.radius - (otherRadius || 0);
    return {
      centerDist: Number(centerDist.toFixed(1)),
      clearWater: Number(clearWater.toFixed(1)),
      passesMinChannel: clearWater >= ANCHOR.minNeighborClearanceM
    };
  }

  // ---------- 2. Respectful 4th–6th Grade Educational Data ----------
  const PASSAGE = [
    "Pearl Harbor is a sheltered deep-water bay on the island of Oʻahu in Hawaiʻi.",
    "Long before modern ships arrived, Native Hawaiians called the bay Wai Momi, meaning pearl waters, because pearl oysters once grew there.",
    "Early on Sunday morning, December 7, 1941, forces from Imperial Japan launched a surprise attack on the United States Pacific Fleet at Pearl Harbor.",
    "More than 2,400 Americans lost their lives that day, including 1,177 sailors and Marines aboard the battleship USS Arizona.",
    "The next day, December 8, 1941, the United States formally entered World War II.",
    "Throughout the crisis, sailors, nurses, firefighters, and local families worked together to rescue survivors and care for the wounded.",
    "In 1962, the white arched USS Arizona Memorial was dedicated above the sunken battleship.",
    "Visitors reach the memorial by boat to pause quietly, read the names carved on the marble wall, and remember the importance of peace and service."
  ].join(" ");

  const TIMELINE = Object.freeze([
    Object.freeze({
      year: "1887",
      title: "Harbor Treaty",
      detail: "A treaty granted the United States access to use Pearl Harbor as a coaling and repair station."
    }),
    Object.freeze({
      year: "Dec 7, 1941",
      title: "Surprise Attack",
      detail: "Pearl Harbor was attacked early Sunday morning, changing American and world history."
    }),
    Object.freeze({
      year: "Dec 8, 1941",
      title: "Entering WWII",
      detail: "Following a speech to Congress, the United States formally entered World War II."
    }),
    Object.freeze({
      year: "1962",
      title: "Memorial Dedicated",
      detail: "The white arched USS Arizona Memorial opened across the harbor above the ship."
    }),
    Object.freeze({
      year: "Today",
      title: "Peace & Remembrance",
      detail: "People from around the world visit to honor those who served and reflect on peace."
    })
  ]);

  const FACTS = Object.freeze([
    Object.freeze({
      id: "wai-momi",
      title: "Pearl Waters",
      text: "Native Hawaiians named the bay Wai Momi, meaning pearl waters, for the oysters that lived in the calm lagoon."
    }),
    Object.freeze({
      id: "date-1941",
      title: "December 7, 1941",
      text: "The surprise attack took place on a quiet Sunday morning, and the United States entered World War II on December 8."
    }),
    Object.freeze({
      id: "courage",
      title: "Helping Others",
      text: "During the emergency, sailors, nurses, firefighters, and island neighbors rushed to rescue survivors and help the injured."
    }),
    Object.freeze({
      id: "architecture",
      title: "A Quiet Bridge",
      text: "Dedicated in 1962, the memorial uses a calm white arched roof and open side bays so daylight and breeze pass through."
    }),
    Object.freeze({
      id: "remembrance",
      title: "Honoring Names",
      text: "Inside the sanctuary wall, visitors read the names of those lost aboard the USS Arizona and honor peace."
    })
  ]);

  // Balanced answer indices (0, 1, 2, 3), similar choice lengths, grounded strictly in PASSAGE/TIMELINE/FACTS.
  const QUESTIONS = Object.freeze([
    Object.freeze({
      id: "ph-q1",
      fact: "Native Hawaiians called Pearl Harbor Wai Momi, meaning pearl waters, because pearl oysters once grew there.",
      question: "What does the Native Hawaiian name Wai Momi mean?",
      choices: Object.freeze([
        "Pearl waters of the bay",
        "Quiet mountain ridges",
        "Red volcanic stones",
        "Deep ocean currents"
      ]),
      answer: 0,
      explanation: "The passage explains that Wai Momi means pearl waters because pearl oysters once grew in the bay."
    }),
    Object.freeze({
      id: "ph-q2",
      fact: "The surprise attack happened on December 7, 1941, and the United States entered World War II the next day.",
      question: "On what date did the surprise attack at Pearl Harbor occur?",
      choices: Object.freeze([
        "July 4, 1942",
        "December 7, 1941",
        "May 15, 1962",
        "April 12, 1887"
      ]),
      answer: 1,
      explanation: "The attack occurred early on Sunday morning, December 7, 1941."
    }),
    Object.freeze({
      id: "ph-q3",
      fact: "In 1962, the white arched USS Arizona Memorial was dedicated above the sunken battleship.",
      question: "Why was the white arched USS Arizona Memorial built in 1962?",
      choices: Object.freeze([
        "To store large cargo ships",
        "To guide commercial planes",
        "To honor those who were lost",
        "To mark a busy fishing dock"
      ]),
      answer: 2,
      explanation: "Dedicated in 1962, the memorial gives visitors a quiet place to remember and honor those who were lost."
    }),
    Object.freeze({
      id: "ph-q4",
      fact: "Pearl Harbor is a sheltered deep-water bay on the island of Oʻahu in Hawaiʻi.",
      question: "Which island is home to the sheltered bay of Pearl Harbor?",
      choices: Object.freeze([
        "Kauaʻi Island",
        "Maui Island",
        "Molokaʻi Island",
        "Oʻahu Island"
      ]),
      answer: 3,
      explanation: "Pearl Harbor is a sheltered deep-water bay on the island of Oʻahu in Hawaiʻi."
    })
  ]);

  const QUIZ_CONFIG = Object.freeze({
    payFirstTry: 20,
    payRetry: 10,
    maxPerSitting: 4,
    badgeCap: 80
  });

  function badgeCapFor(remainingQuestions) {
    const rem = Math.max(0, Number(remainingQuestions) || 0);
    return Math.min(rem, QUIZ_CONFIG.maxPerSitting) * QUIZ_CONFIG.payFirstTry;
  }

  function evaluateQuizAnswer(state, questionIndex, choiceIndex) {
    const s = state && typeof state === "object" ? state : {};
    if (!s.paid) s.paid = {};
    if (!s.missed) s.missed = {};
    if (typeof s.streak !== "number") s.streak = 0;

    const q = QUESTIONS[questionIndex];
    if (!q) {
      return { valid: false, correct: false, coins: 0, streak: s.streak, noStreak: false, alreadyPaid: false };
    }
    const alreadyPaid = !!s.paid[q.id];
    const wasMissed = !!s.missed[q.id];
    const correct = choiceIndex === q.answer;

    if (!correct) {
      s.missed[q.id] = true;
      s.streak = 0;
      return {
        valid: true,
        correct: false,
        coins: 0,
        streak: s.streak,
        noStreak: true,
        alreadyPaid: alreadyPaid,
        explanation: q.explanation
      };
    }

    let coins = 0;
    if (!alreadyPaid) {
      coins = wasMissed ? QUIZ_CONFIG.payRetry : QUIZ_CONFIG.payFirstTry;
      s.paid[q.id] = true;
    }
    const noStreak = wasMissed;
    if (!noStreak && !alreadyPaid) {
      s.streak += 1;
    }
    delete s.missed[q.id];
    return {
      valid: true,
      correct: true,
      coins: coins,
      streak: s.streak,
      noStreak: noStreak,
      alreadyPaid: alreadyPaid,
      explanation: q.explanation
    };
  }

  // ---------- 3. Guard Helpers (Audio, Motion, Pause, Visibility) ----------
  function isMuted() {
    const sfx = root && root.CASfx;
    if (sfx && typeof sfx.muted === "function") {
      try {
        return !!sfx.muted();
      } catch (err) {
        _warnOnce("ph:sfxMuted", err);
        return true;
      }
    }
    return false;
  }

  function isMotionPaused() {
    if (typeof document !== "undefined" && document.hidden) return true;
    if (root && root.__videoPause) return true;
    if (root && root.CAReduceMotion) return true;
    const mm = (root && root.matchMedia) || (typeof window !== "undefined" && window.matchMedia);
    if (typeof mm === "function") {
      try {
        if (mm("(prefers-reduced-motion: reduce)").matches) return true;
      } catch (err) {
        _warnOnce("ph:matchMedia", err);
      }
    }
    return false;
  }

  function speakText(text) {
    if (isMuted()) return false;
    if (!text || typeof text !== "string") return false;
    const synth = root && root.speechSynthesis;
    const Utter = root && root.SpeechSynthesisUtterance;
    if (!synth || typeof synth.speak !== "function" || typeof Utter !== "function") {
      return false;
    }
    try {
      if (typeof synth.cancel === "function") synth.cancel();
      const u = new Utter(text);
      u.rate = 0.95;
      u.pitch = 1.0;
      u.lang = "en-US";
      synth.speak(u);
      return true;
    } catch (err) {
      _warnOnce("ph:speak", err);
      return false;
    }
  }

  function stopSpeech() {
    const synth = root && root.speechSynthesis;
    if (!synth || typeof synth.cancel !== "function") return false;
    try {
      synth.cancel();
      return true;
    } catch (err) {
      _warnOnce("ph:stopSpeech", err);
      return false;
    }
  }

  // ---------- 4. Procedural Canvas Textures (Tracked & Disposed) ----------
  function makeCanvas(w, h) {
    if (typeof document === "undefined" || !document.createElement) return null;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }

  function createPlaqueTexture(THREE) {
    const canvas = makeCanvas(512, 256);
    if (!canvas) return null;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.fillStyle = "#4b5158";
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = "#b89c63";
    ctx.lineWidth = 8;
    ctx.strokeRect(16, 16, 480, 224);

    ctx.fillStyle = "#f4f2ec";
    ctx.textAlign = "center";
    ctx.font = "bold 28px Georgia, serif";
    ctx.fillText("PEARL HARBOR MEMORIAL", 256, 78);

    ctx.fillStyle = "#d9c28c";
    ctx.font = "bold 20px Georgia, serif";
    ctx.fillText("DECEMBER 7, 1941", 256, 118);

    ctx.fillStyle = "#dfe3e8";
    ctx.font = "16px system-ui, sans-serif";
    ctx.fillText("In quiet honor and remembrance", 256, 162);
    ctx.fillText("of those who served and gave their lives.", 256, 188);

    const tex = new THREE.CanvasTexture(canvas);
    if ("colorSpace" in tex && THREE.SRGBColorSpace) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.needsUpdate = true;
    return tex;
  }

  function createFlagTexture(THREE) {
    const canvas = makeCanvas(256, 160);
    if (!canvas) return null;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const stripeH = 160 / 13;
    for (let i = 0; i < 13; i++) {
      ctx.fillStyle = i % 2 === 0 ? "#a83b42" : "#f1f0eb";
      ctx.fillRect(0, i * stripeH, 256, stripeH + 0.5);
    }
    ctx.fillStyle = "#203a68";
    ctx.fillRect(0, 0, 108, stripeH * 7);

    // Subtle simplified star grid for clean low-poly readability
    ctx.fillStyle = "#f4f4f0";
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 6; col++) {
        const sx = 12 + col * 17;
        const sy = 10 + row * 16;
        ctx.beginPath();
        ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    if ("colorSpace" in tex && THREE.SRGBColorSpace) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.needsUpdate = true;
    return tex;
  }

  // ---------- 5. Pure WebGL2 Upward-Wound Geometry Builders ----------
  function buildReflectionPoolGeometry(THREE, width, depth) {
    const geo = new THREE.BufferGeometry();
    const hw = width / 2;
    const hd = depth / 2;
    const positions = new Float32Array([
      -hw, 0, -hd,
       hw, 0, -hd,
      -hw, 0,  hd,
       hw, 0,  hd
    ]);
    const uvs = new Float32Array([
      0, 0,
      1, 0,
      0, 1,
      1, 1
    ]);
    // Upward (+Y) CCW winding: (a, a+stride, a+1) = (0, 2, 1) and (1, 2, 3)
    const indices = [0, 2, 1, 1, 2, 3];
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function buildPavilionArchGeometry(THREE) {
    // Graceful mid-century sagging-center / upturned-end roof silhouette
    const halfLen = 11.5;
    const segs = 12;
    const shape = new THREE.Shape();
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const x = -halfLen + t * halfLen * 2;
      const u = (t - 0.5) * 2; // -1..1
      const yTop = 4.2 + 1.15 * u * u;
      if (i === 0) shape.moveTo(x, yTop);
      else shape.lineTo(x, yTop);
    }
    for (let i = segs; i >= 0; i--) {
      const t = i / segs;
      const x = -halfLen + t * halfLen * 2;
      const u = (t - 0.5) * 2;
      const yBot = 3.55 + 0.8 * u * u;
      shape.lineTo(x, yBot);
    }
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 7.4,
      bevelEnabled: true,
      bevelThickness: 0.22,
      bevelSize: 0.18,
      bevelSegments: 2,
      curveSegments: 6
    });
    geo.translate(0, 0, -3.7);
    geo.computeVertexNormals();
    return geo;
  }

  // ---------- 6. Instance Mount & Symmetric Dispose ----------
  const PALETTE = Object.freeze({
    memorialWhite: 0xf4f2ec,
    limestone: 0xe2d8c5,
    plinthTrim: 0xc8beaa,
    sand: 0xdfd0ad,
    lagoonPool: 0x4ca3be,
    lagoonRim: 0x3b7d94,
    timber: 0x7b6046,
    timberDark: 0x5a4330,
    stoneWall: 0x585f66,
    bronze: 0xb89c63,
    foliage: 0x4f8454
  });

  const BUDGET = Object.freeze({
    maxDrawCalls: 24,
    maxTriangles: 16000
  });

  const TEX_SLOTS = ["map", "alphaMap", "emissiveMap", "bumpMap", "normalMap", "roughnessMap"];

  function mount(options) {
    const opts = options || {};
    const THREE = opts.THREE || (root && root.THREE);
    if (!THREE) {
      throw new Error("PearlHarborIsland.mount requires a Three.js WebGL2 instance via options.THREE or window.THREE");
    }

    const group = new THREE.Group();
    group.name = "pearl-harbor-island";
    group.position.set(ANCHOR.x, opts.y || 0, ANCHOR.z);

    const geometries = new Set();
    const materials = new Set();
    const textures = new Set();
    let disposed = false;

    function trackGeo(g) { if (g) geometries.add(g); return g; }
    function trackMat(m) { if (m) materials.add(m); return m; }
    function trackTex(t) { if (t) textures.add(t); return t; }

    function makeMat(hex, rough, metal, extra) {
      const params = Object.assign({
        color: hex,
        roughness: rough,
        metalness: metal
      }, extra || {});
      return trackMat(new THREE.MeshStandardMaterial(params));
    }

    const whiteMat = makeMat(PALETTE.memorialWhite, 0.55, 0.04);
    const stoneMat = makeMat(PALETTE.limestone, 0.72, 0.02);
    const trimMat = makeMat(PALETTE.plinthTrim, 0.78, 0.02);
    const sandMat = makeMat(PALETTE.sand, 0.88, 0.0);
    const poolMat = makeMat(PALETTE.lagoonPool, 0.18, 0.08, {
      transparent: true,
      opacity: 0.86,
      side: THREE.FrontSide
    });
    const timberMat = makeMat(PALETTE.timber, 0.8, 0.03);
    const darkWoodMat = makeMat(PALETTE.timberDark, 0.85, 0.04);
    const wallMat = makeMat(PALETTE.stoneWall, 0.65, 0.12);
    const bronzeMat = makeMat(PALETTE.bronze, 0.38, 0.68);
    const foliageMat = makeMat(PALETTE.foliage, 0.82, 0.0);

    // 1. Atoll base (sunk -0.8 m below waterline so zero floating edges)
    const baseGeo = trackGeo(new THREE.CylinderGeometry(18.5, 22.0, 2.2, 10));
    const baseMesh = new THREE.Mesh(baseGeo, sandMat);
    baseMesh.name = "ph-atoll-base";
    baseMesh.position.set(0, -0.3, 0);
    group.add(baseMesh);

    // 2. Stepped chamfered limestone plinth above the calm lagoon
    const plinthLow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(25.2, 0.9, 10.6)), trimMat);
    plinthLow.name = "ph-plinth-lower";
    plinthLow.position.set(0, 0.85, 0);
    group.add(plinthLow);

    const plinthTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(23.8, 0.45, 9.2)), stoneMat);
    plinthTop.name = "ph-plinth-upper";
    plinthTop.position.set(0, 1.48, 0);
    group.add(plinthTop);

    // 3. Soft lagoon reflection pool (upward FrontSide quad, calm shimmer)
    const poolGeo = trackGeo(buildReflectionPoolGeometry(THREE, 12.2, 4.4));
    const poolMesh = new THREE.Mesh(poolGeo, poolMat);
    poolMesh.name = "ph-reflection-pool";
    poolMesh.position.set(-1.0, 1.74, 0);
    group.add(poolMesh);

    // 4. White arched memorial pavilion roof
    const archGeo = trackGeo(buildPavilionArchGeometry(THREE));
    const archMesh = new THREE.Mesh(archGeo, whiteMat);
    archMesh.name = "ph-pavilion-arch";
    archMesh.position.set(0, 1.65, 0);
    group.add(archMesh);

    // 5. Open side-bay structural ribs (InstancedMesh: 1 draw call for all 16 bays)
    const ribGeo = trackGeo(new THREE.BoxGeometry(0.42, 4.35, 0.48));
    const ribCount = 16;
    const ribInst = new THREE.InstancedMesh(ribGeo, whiteMat, ribCount);
    ribInst.name = "ph-open-bay-ribs";
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < 8; i++) {
        const t = i / 7;
        const x = -10.2 + t * 20.4;
        const u = (t - 0.5) * 2;
        const hScale = 0.92 + 0.14 * u * u;
        dummy.position.set(x, 1.68 + (4.35 * hScale) / 2, side * 3.55);
        dummy.scale.set(1, hScale, 1);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        ribInst.setMatrixAt(idx++, dummy.matrix);
      }
    }
    ribInst.instanceMatrix.needsUpdate = true;
    if (typeof ribInst.computeBoundingSphere === "function") ribInst.computeBoundingSphere();
    group.add(ribInst);

    // 6. Quiet memorial plaque wall at the sanctuary end (+X)
    const plaqueWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.9, 4.1, 7.6)), wallMat);
    plaqueWall.name = "ph-plaque-wall";
    plaqueWall.position.set(10.8, 3.7, 0);
    group.add(plaqueWall);

    const plaqueTex = trackTex(createPlaqueTexture(THREE));
    const plaqueFaceMat = makeMat(0xffffff, 0.45, 0.08, Object.assign(
      { side: THREE.FrontSide },
      plaqueTex ? { map: plaqueTex } : {}
    ));
    const plaqueFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.4, 2.2)), plaqueFaceMat);
    plaqueFace.name = "ph-plaque-face";
    plaqueFace.rotation.y = -Math.PI / 2;
    plaqueFace.position.set(10.33, 3.65, 0);
    group.add(plaqueFace);

    // 7. Flagpole with gentle wave-synced flag
    const poleGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.14, 9.2, 8));
    const poleMesh = new THREE.Mesh(poleGeo, whiteMat);
    poleMesh.name = "ph-flagpole";
    poleMesh.position.set(-12.1, 6.2, -4.2);
    group.add(poleMesh);

    const finialMesh = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.22, 0)), bronzeMat);
    finialMesh.name = "ph-flag-finial";
    finialMesh.position.set(-12.1, 10.88, -4.2);
    group.add(finialMesh);

    const flagGeo = trackGeo(new THREE.PlaneGeometry(3.2, 1.9, 10, 4));
    const flagBasePos = new Float32Array(flagGeo.attributes.position.array);
    const flagTex = trackTex(createFlagTexture(THREE));
    const flagMat = makeMat(0xffffff, 0.7, 0.0, {
      map: flagTex || null,
      side: THREE.DoubleSide
    });
    const flagMesh = new THREE.Mesh(flagGeo, flagMat);
    flagMesh.name = "ph-flag";
    flagMesh.position.set(-10.5, 9.65, -4.2);
    group.add(flagMesh);

    // 8. Harbor approach dock (timber deck + instanced 6-seg pilings + bollards)
    const dockDeck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 0.36, 12.6)), timberMat);
    dockDeck.name = "ph-approach-dock";
    dockDeck.position.set(-8.6, 1.35, 11.4);
    group.add(dockDeck);

    const pilingGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.24, 3.2, 6));
    const pilings = new THREE.InstancedMesh(pilingGeo, darkWoodMat, 8);
    pilings.name = "ph-dock-pilings";
    let pIdx = 0;
    for (let sx = -1; sx <= 1; sx += 2) {
      for (let r = 0; r < 4; r++) {
        dummy.position.set(-8.6 + sx * 1.55, 0.1, 6.2 + r * 3.4);
        dummy.scale.set(1, 1, 1);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        pilings.setMatrixAt(pIdx++, dummy.matrix);
      }
    }
    pilings.instanceMatrix.needsUpdate = true;
    if (typeof pilings.computeBoundingSphere === "function") pilings.computeBoundingSphere();
    group.add(pilings);

    const bollardGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 0.72, 8));
    const bollards = new THREE.InstancedMesh(bollardGeo, bronzeMat, 4);
    bollards.name = "ph-dock-bollards";
    let bIdx = 0;
    for (let sx = -1; sx <= 1; sx += 2) {
      for (let rz = 0; rz < 2; rz++) {
        dummy.position.set(-8.6 + sx * 1.55, 1.88, 12.2 + rz * 4.6);
        dummy.scale.set(1, 1, 1);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        bollards.setMatrixAt(bIdx++, dummy.matrix);
      }
    }
    bollards.instanceMatrix.needsUpdate = true;
    if (typeof bollards.computeBoundingSphere === "function") bollards.computeBoundingSphere();
    group.add(bollards);

    // 9. Low-poly coastal planters/shrubs (InstancedMesh, 1 draw call)
    const shrubGeo = trackGeo(new THREE.DodecahedronGeometry(1.1, 0));
    const shrubs = new THREE.InstancedMesh(shrubGeo, foliageMat, 6);
    shrubs.name = "ph-atoll-shrubs";
    const shrubSpots = [
      [-14.2, 1.25, -4.4, 1.0],
      [-13.5, 1.05, 3.8, 0.85],
      [13.8, 1.25, -4.8, 1.1],
      [14.2, 1.1, 4.2, 0.9],
      [4.5, 1.05, -7.8, 0.8],
      [-3.5, 1.15, -8.1, 0.95]
    ];
    shrubSpots.forEach((sp, i) => {
      dummy.position.set(sp[0], sp[1], sp[2]);
      dummy.scale.set(sp[3], sp[3] * 0.72, sp[3]);
      dummy.rotation.set(0, i * 0.9, 0);
      dummy.updateMatrix();
      shrubs.setMatrixAt(i, dummy.matrix);
    });
    shrubs.instanceMatrix.needsUpdate = true;
    if (typeof shrubs.computeBoundingSphere === "function") shrubs.computeBoundingSphere();
    group.add(shrubs);

    // Visibility listener (paired with removeEventListener in dispose)
    const onVisibility = function () {
      if (typeof document !== "undefined" && document.hidden) {
        stopSpeech();
      }
    };
    if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
      document.addEventListener("visibilitychange", onVisibility);
    }

    if (opts.scene && typeof opts.scene.add === "function") {
      opts.scene.add(group);
    }

    // Track resting state cleanly for pause/reduce-motion verification
    let simTime = 0;
    let lastWavePhase = 0;
    let motionUpdates = 0;

    function applyFlagRestPose() {
      if (disposed) return;
      const attr = flagGeo.attributes.position;
      attr.array.set(flagBasePos);
      attr.needsUpdate = true;
      flagGeo.computeVertexNormals();
      poolMat.opacity = 0.86;
      lastWavePhase = 0;
    }

    function update(dt, waveTime) {
      if (disposed) return false;
      // Check ALL motion/pause guards BEFORE mutating any vertex, uniform, or material state.
      if (isMotionPaused()) return false;

      const clampedDt = Math.min(Math.max(0, Number(dt) || 0), 0.1);
      simTime += clampedDt;
      const phase = Number.isFinite(waveTime) ? waveTime : simTime;
      lastWavePhase = phase;
      motionUpdates += 1;

      // Gentle wave-synced flag ripple (anchored cleanly at x = -1.6 on the pole)
      const attr = flagGeo.attributes.position;
      const arr = attr.array;
      for (let i = 0; i < arr.length; i += 3) {
        const bx = flagBasePos[i];
        const by = flagBasePos[i + 1];
        const pin = Math.max(0, (bx + 1.6) / 3.2);
        arr[i + 2] = Math.sin(phase * 2.2 - bx * 2.1 + by * 0.6) * 0.24 * pin;
      }
      attr.needsUpdate = true;

      // Subtle lagoon reflection pool shimmer (calm range 0.83..0.89)
      poolMat.opacity = 0.86 + Math.sin(phase * 0.9) * 0.03;
      return true;
    }

    function getStats() {
      let drawCalls = 0;
      let triangles = 0;
      let instancedGroups = 0;
      group.traverse(function (obj) {
        if (!obj || !obj.isMesh) return;
        drawCalls += 1;
        const g = obj.geometry;
        if (g && g.attributes && g.attributes.position) {
          const tri = g.index
            ? g.index.count / 3
            : g.attributes.position.count / 3;
          const mult = obj.isInstancedMesh ? (obj.count || 1) : 1;
          if (obj.isInstancedMesh) instancedGroups += 1;
          triangles += Math.round(tri * mult);
        }
      });
      return {
        drawCalls,
        triangles,
        geometries: geometries.size,
        materials: materials.size,
        textures: textures.size,
        instancedGroups,
        motionUpdates,
        lastWavePhase,
        withinBudget: drawCalls <= BUDGET.maxDrawCalls && triangles <= BUDGET.maxTriangles,
        disposed
      };
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      stopSpeech();
      if (typeof document !== "undefined" && typeof document.removeEventListener === "function") {
        document.removeEventListener("visibilitychange", onVisibility);
      }
      if (group.parent && typeof group.parent.remove === "function") {
        group.parent.remove(group);
      }
      const disposedTex = new Set();
      textures.forEach(function (tex) {
        if (tex && !disposedTex.has(tex) && typeof tex.dispose === "function") {
          disposedTex.add(tex);
          tex.dispose();
        }
      });
      materials.forEach(function (mat) {
        if (!mat) return;
        for (const slot of TEX_SLOTS) {
          const t = mat[slot];
          if (t && !disposedTex.has(t) && typeof t.dispose === "function") {
            disposedTex.add(t);
            t.dispose();
          }
        }
        if (typeof mat.dispose === "function") mat.dispose();
      });
      geometries.forEach(function (geo) {
        if (geo && typeof geo.dispose === "function") geo.dispose();
      });
      geometries.clear();
      materials.clear();
      textures.clear();
    }

    return {
      group,
      anchor: ANCHOR,
      interactSpot: INTERACT_SPOT,
      update,
      applyFlagRestPose,
      getStats,
      speakFact: function (idx) {
        const f = FACTS[idx];
        return f ? speakText(f.title + ". " + f.text) : false;
      },
      speakPassage: function () { return speakText(PASSAGE); },
      stopSpeech,
      isMotionPaused,
      dispose
    };
  }

  const API = Object.freeze({
    id: "pearl-harbor-island",
    engine: "webgl2",
    ANCHOR,
    INTERACT_SPOT,
    MAP_MARKERS,
    PALETTE,
    BUDGET,
    PASSAGE,
    TIMELINE,
    FACTS,
    QUESTIONS,
    QUIZ_CONFIG,
    computeClearance,
    badgeCapFor,
    evaluateQuizAnswer,
    isMuted,
    isMotionPaused,
    speakText,
    stopSpeech,
    mount
  });

  if (root) {
    root.PearlHarborIsland = API;
  }
})(typeof window !== "undefined" ? window : globalThis);
