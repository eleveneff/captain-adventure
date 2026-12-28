// Lewis & Clark Toboggan Mini-Game — First-Principles Stylized Winter Valley Redesign.
// Strictly WebGL2 (Three.js r160-r186). A wrong lane only gently slows the sled;
// teach-it and a 0-coin practice question run before coins.
import * as Feel from "./vendor/game-kit/minigame/feel.js";
import * as Ride from "./vendor/game-kit/minigame/ride.js";
import * as Clutter from "./vendor/game-kit/minigame/clutter.js";
import { buildGatewayArch } from "./v82-arch.js";

const LEN = 1150;
const CRUISE = 18;
const BOOST = 28;
const LANE = 4.2;
const TRAIL_HALF = 7.6;
const BERM_HALF = 12.6;
const DROP_TOTAL = 148;
const M_TO_FT = 3.28084;

const REDUCED_MOTION_MQ =
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : null;

const ENTRY = [
  { q: "Lewis and Clark left St. Louis country from which town?", choices: ["St. Charles", "Santa Fe", "Plymouth", "New Orleans"], a: 0, fact: "In May 1804 the Corps of Discovery left St. Charles, the last town on the Missouri.", why: "St. Charles is the start of this run." },
  { q: "Which river was their road west?", choices: ["The Missouri", "The Colorado", "The Hudson", "The Rio Grande"], a: 0, fact: "They followed the Missouri toward the mountains.", why: "The Missouri was already a road for many nations." },
  { q: "Where did they spend the winter of 1805 to 1806?", choices: ["Fort Clatsop", "Fort McHenry", "The Alamo", "Plymouth"], a: 0, fact: "They built Fort Clatsop near the Pacific and wintered there.", why: "Fort Clatsop is the finish, by the mouth of the Columbia." }
];
const PRACTICE = { q: "Practice, for 0 coins. Who helped guide the corps across the country?", choices: ["Sacagawea", "A coin on the river", "A modern city", "Skip the map"], a: 0, fact: "Sacagawea knew the land and helped the corps.", why: "This practice question does not pay." };
const LANES = [
  { z: 250, q: "The town they left sits in which lane?", choices: ["St. Charles", "Santa Fe", "Plymouth"], a: 0, fact: "St. Charles, on the Missouri." },
  { z: 620, q: "Which lane names the river road?", choices: ["Missouri", "Hudson", "Colorado"], a: 0, fact: "The Missouri was the road west." },
  { z: 960, q: "Which lane is the Pacific winter fort?", choices: ["Fort Clatsop", "The Alamo", "Plymouth"], a: 0, fact: "Fort Clatsop, winter 1805 to 1806." }
];

const BOOST_PADS = [
  { z: 112, lane: 0 },
  { z: 325, lane: 1 },
  { z: 478, lane: -1 },
  { z: 690, lane: 0 },
  { z: 815, lane: 1 },
  { z: 895, lane: -1 },
  { z: 1035, lane: 0 }
];

const RAMPS = [
  { z: 168, lane: 1 },
  { z: 368, lane: -1 },
  { z: 538, lane: 0 },
  { z: 760, lane: 1 },
  { z: 858, lane: 0 },
  { z: 1072, lane: 0 }
];

const DRIFTS = [
  { z: 140, lane: -1, kind: "log" },
  { z: 298, lane: 1, kind: "drift" },
  { z: 506, lane: 1, kind: "log" },
  { z: 582, lane: -1, kind: "drift" },
  { z: 724, lane: -1, kind: "drift" },
  { z: 922, lane: 1, kind: "log" }
];

// ---- Single source of truth for the downhill winter valley ----
function smoothstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / Math.max(0.0001, b - a)));
  return t * t * (3 - 2 * t);
}

function centerX(z) {
  return Math.sin(z * 0.0055) * 20 + Math.sin(z * 0.0135) * 8;
}

function trackY(z) {
  const u = Math.max(0, Math.min(1.08, z / LEN));
  const baseDrop = DROP_TOTAL * (1 - u);
  // Subtle steeper drop after the arch, gentle run-out bowl at Fort Clatsop
  const launchBowl = Math.max(0, 1 - Math.abs(z - 8) / 80);
  const finishBowl = smoothstep(LEN - 95, LEN + 20, z);
  const undulFade = smoothstep(35, 130, z) * (1 - smoothstep(LEN - 130, LEN - 20, z));
  const hills = (Math.sin(z * 0.0145) * 3.6 + Math.cos(z * 0.031) * 1.45) * undulFade;
  return baseDrop + hills + launchBowl * 2.2 - finishBowl * 1.0;
}

function trailYaw(z) {
  const dx = centerX(z + 5) - centerX(z);
  return Math.atan2(dx, 5);
}

function slopePitch(z) {
  // Positive rotation.x tilts +Z nose downward in Three.js right-handed coordinates.
  return Math.atan2(trackY(z) - trackY(z + 4), 4);
}

function bankRoll(z) {
  const a = centerX(z - 5);
  const b = centerX(z);
  const c = centerX(z + 5);
  const curv = (c - 2 * b + a) / 25;
  return Math.max(-0.14, Math.min(0.14, -curv * 2.6));
}

function riverMask(z) {
  return smoothstep(230, 320, z) * (1 - smoothstep(660, 745, z));
}

function terrainY(x, z) {
  const cx = centerX(z);
  const d = x - cx;
  const ad = Math.abs(d);
  const ty = trackY(z);
  if (ad <= TRAIL_HALF) return ty;
  // Sculpted snow berm rising softly beside the groomed track
  if (ad <= BERM_HALF) {
    const t = (ad - TRAIL_HALF) / (BERM_HALF - TRAIL_HALF);
    const berm = Math.sin(t * Math.PI) * 1.55 + t * 0.45;
    return ty + berm;
  }
  const out = ad - BERM_HALF;
  const canyon = smoothstep(930, 1080, z) * (1 - smoothstep(1105, 1148, z));
  const macro = Math.pow(out * 0.028, 1.35) * (16 + canyon * 15);
  const ridge = (Math.sin(z * 0.022 + d * 0.045) * 4.2 + Math.cos(z * 0.051 - d * 0.03) * 2.1) * smoothstep(0, 26, out);
  const h = ty + 0.45 + macro + ridge;
  // Carve a gentle frozen Missouri River trough on the left side during mid-run
  if (d < -10) {
    const rMask = riverMask(z);
    if (rMask > 0.01) {
      const rCenter = -42 + Math.sin(z * 0.013) * 10;
      const rDist = Math.abs(d - rCenter);
      const rTrough = (1 - smoothstep(10, 28, rDist)) * rMask;
      return h * (1 - rTrough) + (ty - 2.2) * rTrough;
    }
  }
  return h;
}

function bag(CA) {
  const s = CA.state();
  if (!s.v82 || typeof s.v82 !== "object") s.v82 = {};
  return s.v82;
}
function shuffle(list, rnd) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
function seededRnd(seedStart) {
  let s = seedStart >>> 0;
  return function rnd() {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// ---- Procedural Textures ----
function makeSnowTrackTexture(THREE) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const g = c.getContext("2d");

  // Warm sunlit snow base with cool powder-blue shoulders
  const grad = g.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0.0, "#bcd4ec");
  grad.addColorStop(0.10, "#dceaf7");
  grad.addColorStop(0.22, "#f4f8fd");
  grad.addColorStop(0.50, "#fafdff");
  grad.addColorStop(0.78, "#f4f8fd");
  grad.addColorStop(0.90, "#dceaf7");
  grad.addColorStop(1.0, "#bcd4ec");
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);

  // Subtle corduroy groom lines running lengthwise
  for (let x = 32; x < 480; x += 6) {
    g.fillStyle = x % 12 === 0 ? "rgba(176, 206, 234, 0.24)" : "rgba(255, 255, 255, 0.35)";
    g.fillRect(x, 0, 3, 512);
  }

  // Clear 3-lane twin sled grooves (mapped across BERM_HALF*2=25.2, lanes at -4.2, 0, +4.2)
  const pxPerUnit = 512 / (BERM_HALF * 2);
  [-LANE, 0, LANE].forEach((lx) => {
    const cx = 256 + lx * pxPerUnit;
    [-10, 10].forEach((off) => {
      g.fillStyle = "rgba(130, 168, 206, 0.42)";
      g.fillRect(cx + off - 4, 0, 8, 512);
      g.fillStyle = "rgba(255, 255, 255, 0.58)";
      g.fillRect(cx + off + 4, 0, 4, 512);
    });
  });

  // Subtle dashed lane divider ribbons
  [-LANE * 0.5, LANE * 0.5].forEach((dx) => {
    const cx = 256 + dx * pxPerUnit;
    g.fillStyle = "rgba(56, 108, 166, 0.32)";
    for (let y = 12; y < 512; y += 64) {
      g.fillRect(cx - 2.5, y, 5, 30);
    }
  });

  // Outer groomed ski edge stripes (warm golden/blue visual guide)
  [-TRAIL_HALF + 0.35, TRAIL_HALF - 0.35].forEach((ex) => {
    const cx = 256 + ex * pxPerUnit;
    g.fillStyle = "rgba(235, 168, 62, 0.42)";
    g.fillRect(cx - 3, 0, 6, 512);
  });

  // Soft golden-hour sparkle flecks
  const rnd = seededRnd(4217);
  for (let i = 0; i < 180; i++) {
    const x = rnd() * 512;
    const y = rnd() * 512;
    const r = 0.8 + rnd() * 1.8;
    g.fillStyle = rnd() > 0.35 ? "rgba(255, 252, 240, 0.7)" : "rgba(170, 210, 245, 0.48)";
    g.fillRect(x, y, r, r);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 34);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBoostTexture(THREE) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 512;
  const g = c.getContext("2d");
  g.clearRect(0, 0, 256, 512);
  const bg = g.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, "rgba(12, 182, 198, 0.2)");
  bg.addColorStop(0.5, "rgba(16, 212, 218, 0.55)");
  bg.addColorStop(1, "rgba(12, 182, 198, 0.2)");
  g.fillStyle = bg;
  g.fillRect(14, 12, 228, 488);
  g.strokeStyle = "rgba(255, 216, 92, 0.85)";
  g.lineWidth = 10;
  g.strokeRect(14, 12, 228, 488);
  for (let i = 0; i < 3; i++) {
    const y = 135 + i * 135;
    g.beginPath();
    g.moveTo(48, y - 48);
    g.lineTo(128, y + 28);
    g.lineTo(208, y - 48);
    g.strokeStyle = i === 1 ? "#ffe066" : "#fffdf2";
    g.lineWidth = 22;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function labelTex(THREE, text, subtitle) {
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 256;
  const g = c.getContext("2d");
  const r = 34;
  g.clearRect(0, 0, 640, 256);
  // High-contrast rounded dark-navy signboard badge (readable from ~40 m)
  g.beginPath();
  g.moveTo(r + 10, 12);
  g.lineTo(630 - r, 12);
  g.quadraticCurveTo(630, 12, 630, 12 + r);
  g.lineTo(630, 244 - r);
  g.quadraticCurveTo(630, 244, 630 - r, 244);
  g.lineTo(r + 10, 244);
  g.quadraticCurveTo(10, 244, 10, 244 - r);
  g.lineTo(10, 12 + r);
  g.quadraticCurveTo(10, 12, r + 10, 12);
  g.closePath();
  const bg = g.createLinearGradient(0, 12, 0, 244);
  bg.addColorStop(0, "#153675");
  bg.addColorStop(1, "#091b3b");
  g.fillStyle = bg;
  g.fill();
  g.strokeStyle = "#ffd04d";
  g.lineWidth = 18;
  g.stroke();
  g.fillStyle = "#fffdf5";
  const fontSize = text.length > 11 ? 62 : 76;
  g.font = `900 ${fontSize}px Trebuchet MS, system-ui, sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.shadowColor = "rgba(0,0,0,0.6)";
  g.shadowBlur = 10;
  g.shadowOffsetY = 4;
  g.fillText(text, 320, subtitle ? 112 : 128, 580);
  if (subtitle) {
    g.shadowBlur = 0;
    g.shadowOffsetY = 0;
    g.fillStyle = "#ffe074";
    g.font = "900 32px Trebuchet MS, system-ui, sans-serif";
    g.fillText(subtitle, 320, 194);
  }
  const tex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBannerTex(THREE, text, bgHex, fgHex, borderHex) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = bgHex || "#8e2d24";
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = borderHex || "#ffcb42";
  g.lineWidth = 10;
  g.strokeRect(8, 8, 496, 112);
  g.fillStyle = fgHex || "#fff8e8";
  const bSize = text.length > 16 ? 38 : 46;
  g.font = `900 ${bSize}px Trebuchet MS, system-ui, sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 256, 66, 468);
  const tex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---- Hero Chamfered Wooden Toboggan + Animated Explorer Rider ----
export function makeToboggan(THREE) {
  const honey = "#cf9d5e";
  const walnut = "#9c6d39";
  const darkWood = "#634022";
  const iron = "#2d3540";
  const steel = "#cdd8e3";
  const navy = "#1a3566";
  const gold = "#f4be3a";
  const fur = "#f5ebda";
  const skin = "#f0c39a";
  const crimson = "#c9382e";

  const g = [];
  // Polished steel bottom runners peeking cleanly beneath the slats
  for (const s of [-0.36, 0.36]) {
    g.push(Clutter.P(new THREE.BoxGeometry(0.08, 0.06, 2.08), steel, s, 0.015, 0.02));
  }
  // 5 chamfered alternating oak/walnut deck slats
  for (let i = 0; i < 5; i++) {
    const sx = -0.36 + i * 0.18;
    const col = i % 2 === 0 ? honey : walnut;
    g.push(Clutter.P(new THREE.BoxGeometry(0.165, 0.05, 2.02), col, sx, 0.065, 0));
  }
  // Smooth curved steam-bent front prow slats
  for (let s = 0; s < 5; s++) {
    const t0 = s / 5;
    const a = t0 * Math.PI * 0.85;
    const py = 0.08 + 0.38 * (1 - Math.cos(a));
    const pz = 0.98 + 0.36 * Math.sin(a);
    g.push(Clutter.P(new THREE.BoxGeometry(0.88, 0.05, 0.24), s % 2 ? honey : walnut, 0, py, pz, -a * 0.92, 0, 0));
  }
  // Raised chamfered side rails & stanchions
  for (const s of [-1, 1]) {
    g.push(Clutter.P(new THREE.BoxGeometry(0.065, 0.11, 1.92), darkWood, s * 0.46, 0.16, -0.02));
    g.push(Clutter.P(new THREE.BoxGeometry(0.085, 0.035, 1.98), honey, s * 0.46, 0.225, -0.02));
    for (const cz of [-0.72, -0.15, 0.42]) {
      g.push(Clutter.P(new THREE.BoxGeometry(0.06, 0.14, 0.08), darkWood, s * 0.44, 0.12, cz));
    }
  }
  // Forged iron cross-straps
  for (const cz of [-0.72, -0.15, 0.42, 0.88]) {
    g.push(Clutter.P(new THREE.BoxGeometry(0.95, 0.03, 0.075), iron, 0, 0.105, cz));
  }
  // Rear wooden backrest kickboard
  g.push(Clutter.P(new THREE.BoxGeometry(0.86, 0.22, 0.07), darkWood, 0, 0.2, -0.94, -0.18, 0, 0));
  // Rolled plaid wool blanket + leather expedition supply pack behind rider
  g.push(Clutter.P(new THREE.CylinderGeometry(0.14, 0.14, 0.66, 8), crimson, 0, 0.25, -0.66, 0, 0, Math.PI / 2));
  g.push(Clutter.P(new THREE.CylinderGeometry(0.145, 0.145, 0.08, 8), gold, -0.18, 0.25, -0.66, 0, 0, Math.PI / 2));
  g.push(Clutter.P(new THREE.CylinderGeometry(0.145, 0.145, 0.08, 8), gold, 0.18, 0.25, -0.66, 0, 0, Math.PI / 2));
  g.push(Clutter.P(new THREE.BoxGeometry(0.56, 0.28, 0.34), "#6e4726", 0, 0.24, -0.4));
  g.push(Clutter.P(new THREE.BoxGeometry(0.59, 0.04, 0.06), "#d8be8f", 0, 0.39, -0.4));
  // Brass lantern housing on the bow
  g.push(Clutter.P(new THREE.BoxGeometry(0.06, 0.2, 0.06), iron, 0, 0.56, 1.04));
  g.push(Clutter.P(new THREE.CylinderGeometry(0.09, 0.1, 0.05, 6), gold, 0, 0.68, 1.1));
  g.push(Clutter.P(new THREE.ConeGeometry(0.11, 0.08, 6), gold, 0, 0.85, 1.1));

  const grp = new THREE.Group();
  grp.name = "v82-hero-sled";

  const hull = new THREE.Mesh(Clutter.M(g), new THREE.MeshLambertMaterial({ vertexColors: true }));
  hull.castShadow = true;
  hull.name = "v82-sled-hull";
  grp.add(hull);

  // Glowing amber bow lantern glass
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd76a });
  const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.14, 6), bulbMat);
  bulb.position.set(0, 0.76, 1.1);
  grp.add(bulb);

  // Soft warm bow light
  const lamp = new THREE.PointLight(0xffb85c, 2.2, 14, 1.6);
  lamp.position.set(0, 0.9, 1.25);
  grp.add(lamp);

  // Woven guide rope from bow curl back to rider's mittens
  const ropeMat = new THREE.MeshLambertMaterial({ color: 0x8b6236 });
  for (const s of [-1, 1]) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.86, 5), ropeMat);
    r.position.set(s * 0.26, 0.53, 0.66);
    r.rotation.x = Math.PI * 0.44;
    r.rotation.z = s * 0.18;
    grp.add(r);
  }

  // ---- Animated Captain / Explorer Rider ----
  const rider = new THREE.Group();
  rider.name = "v82-rider";
  rider.position.set(0, 0.12, 0.05);
  const rParts = [];
  // Seated boots & legs
  for (const s of [-0.13, 0.13]) {
    rParts.push(Clutter.P(new THREE.BoxGeometry(0.16, 0.14, 0.48), "#2c3e5e", s, 0.1, 0.34));
    rParts.push(Clutter.P(new THREE.BoxGeometry(0.17, 0.16, 0.18), darkWood, s, 0.11, 0.58));
  }
  // Navy winter parka torso + gold trim band
  rParts.push(Clutter.P(new THREE.BoxGeometry(0.46, 0.52, 0.34), navy, 0, 0.42, 0.0, 0.14, 0, 0));
  rParts.push(Clutter.P(new THREE.BoxGeometry(0.49, 0.06, 0.36), gold, 0, 0.24, 0.02, 0.14, 0, 0));
  // Arms & mittens gripping the guide rope
  for (const s of [-1, 1]) {
    rParts.push(Clutter.P(new THREE.BoxGeometry(0.13, 0.14, 0.36), navy, s * 0.27, 0.48, 0.18, 0.22, s * -0.1, 0));
    rParts.push(Clutter.P(new THREE.BoxGeometry(0.12, 0.11, 0.13), "#a6362d", s * 0.26, 0.44, 0.37));
  }
  // Fur-trimmed hood collar + head + explorer hat
  rParts.push(Clutter.P(new THREE.CylinderGeometry(0.21, 0.24, 0.12, 8), fur, 0, 0.72, 0.04));
  rParts.push(Clutter.P(new THREE.IcosahedronGeometry(0.16, 1), skin, 0, 0.87, 0.06));
  rParts.push(Clutter.P(new THREE.CylinderGeometry(0.27, 0.28, 0.045, 8), "#4c3523", 0, 0.99, 0.04, -0.08, 0, 0));
  rParts.push(Clutter.P(new THREE.CylinderGeometry(0.16, 0.19, 0.14, 8), "#5a3d28", 0, 1.07, 0.04, -0.08, 0, 0));
  rParts.push(Clutter.P(new THREE.CylinderGeometry(0.185, 0.192, 0.04, 8), gold, 0, 1.03, 0.04, -0.08, 0, 0));

  const riderMesh = new THREE.Mesh(Clutter.M(rParts), new THREE.MeshLambertMaterial({ vertexColors: true }));
  riderMesh.castShadow = true;
  rider.add(riderMesh);

  // Multi-segment trailing red/gold scarf (4 articulated segments)
  const scarfSegs = [];
  const scarfMatRed = new THREE.MeshLambertMaterial({ color: 0xc9382e });
  const scarfMatGold = new THREE.MeshLambertMaterial({ color: 0xffc83d });
  let parent = rider;
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Group();
    const w = 0.22 - i * 0.028;
    const len = 0.26 - i * 0.02;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.045, len), i % 2 === 0 ? scarfMatRed : scarfMatGold);
    m.position.set(0, 0, -len * 0.5);
    seg.add(m);
    if (i === 0) seg.position.set(0, 0.72, -0.16);
    else seg.position.set(0, 0, -(0.26 - (i - 1) * 0.02) + 0.02);
    parent.add(seg);
    scarfSegs.push(seg);
    parent = seg;
  }
  grp.userData.rider = rider;
  grp.userData.scarf = scarfSegs;
  grp.userData.hull = hull;
  grp.add(rider);

  grp.scale.setScalar(1.68);
  return grp;
}

// ---- World Geometry Builders ----
function buildSkyDome(THREE) {
  const skyGeo = new THREE.SphereGeometry(950, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color("#2e6ec9") },
      uMid: { value: new THREE.Color("#7fb8eb") },
      uHorizon: { value: new THREE.Color("#ffe0b5") },
      uGround: { value: new THREE.Color("#b8d0e8") },
      uSunDir: { value: new THREE.Vector3(0.28, 0.22, 0.93).normalize() }
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      uniform vec3 uSunDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 d = normalize(vWorldPos);
        float h = d.y;
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
        col = mix(col, uZenith, smoothstep(0.22, 0.85, h));
        col = mix(col, uGround, smoothstep(0.0, -0.22, h));
        float sunAmt = max(dot(d, uSunDir), 0.0);
        col += vec3(1.0, 0.86, 0.58) * pow(sunAmt, 10.0) * 0.42;
        col += vec3(1.0, 0.96, 0.82) * smoothstep(0.9965, 0.9992, sunAmt) * 0.95;
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const mesh = new THREE.Mesh(skyGeo, skyMat);
  mesh.name = "v82-sled-sky";
  mesh.frustumCulled = false;
  return mesh;
}

function buildTrailMesh(THREE, trackTex) {
  const segZ = 220;
  const z0 = -40;
  const z1 = LEN + 95;
  const cols = [ -BERM_HALF, -9.8, -TRAIL_HALF, -LANE, 0, LANE, TRAIL_HALF, 9.8, BERM_HALF ];
  const nCols = cols.length;
  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];
  const c = new THREE.Color();

  for (let i = 0; i <= segZ; i++) {
    const t = i / segZ;
    const z = z0 + (z1 - z0) * t;
    const cx = centerX(z);
    const ty = trackY(z);
    for (let j = 0; j < nCols; j++) {
      const off = cols[j];
      const ad = Math.abs(off);
      let y = ty;
      if (ad > TRAIL_HALF) {
        const bt = (ad - TRAIL_HALF) / (BERM_HALF - TRAIL_HALF);
        y += Math.sin(bt * Math.PI) * 1.55 + bt * 0.45;
      }
      positions.push(cx + off, y, z);
      const u = (off + BERM_HALF) / (BERM_HALF * 2);
      uvs.push(u, t);
      if (ad > TRAIL_HALF) c.set("#cfe1f2");
      else if (ad < 0.1 || Math.abs(ad - LANE) < 0.2) c.set("#ffffff");
      else c.set("#f2f7fc");
      colors.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < segZ; i++) {
    for (let j = 0; j < nCols - 1; j++) {
      const a = i * nCols + j;
      const b = a + 1;
      const d = (i + 1) * nCols + j;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ map: trackTex, vertexColors: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = "v82-sled-snow";
  return mesh;
}

function buildValleyTerrain(THREE) {
  const segZ = 100;
  const z0 = -55;
  const z1 = LEN + 135;
  const offsets = [BERM_HALF - 0.6, 20, 34, 52, 82, 128, 195];
  const sides = [-1, 1];
  const parts = [];
  const cTop = new THREE.Color("#fbf7f0");
  const cMid = new THREE.Color("#c3d7ee");
  const cLow = new THREE.Color("#93b1d4");
  const cRock = new THREE.Color("#5d738f");
  const tmp = new THREE.Color();

  for (const s of sides) {
    const nX = offsets.length;
    const positions = [];
    const colors = [];
    const indices = [];
    for (let i = 0; i <= segZ; i++) {
      const z = z0 + (z1 - z0) * (i / segZ);
      const cx = centerX(z);
      const ty = trackY(z);
      for (let j = 0; j < nX; j++) {
        const x = cx + s * offsets[j];
        const y = terrainY(x, z) - (j === 0 ? 0.12 : 0);
        positions.push(x, y, z);
        const rel = y - ty;
        if (rel > 22) tmp.copy(cRock).lerp(cTop, Math.min(1, (rel - 22) / 36));
        else if (rel > 7) tmp.copy(cMid).lerp(cTop, (rel - 7) / 15);
        else if (rel < -0.5) tmp.copy(cLow);
        else tmp.copy(cMid);
        colors.push(tmp.r, tmp.g, tmp.b);
      }
    }
    for (let i = 0; i < segZ; i++) {
      for (let j = 0; j < nX - 1; j++) {
        const a = i * nX + j;
        const b = a + 1;
        const d = (i + 1) * nX + j;
        const e = d + 1;
        // Correct upward (+Y) triangle winding for left vs right side
        if (s > 0) indices.push(a, d, b, b, d, e);
        else indices.push(a, b, d, b, e, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    parts.push(geo.toNonIndexed());
    geo.dispose();
  }
  const merged = Clutter.M(parts);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const mesh = new THREE.Mesh(merged, mat);
  mesh.name = "v82-sled-valley";
  return mesh;
}

function buildDistantPeaks(THREE) {
  const parts = [];
  const rnd = seededRnd(8821);
  // Two depth bands framing the horizon ahead and flanking the whole valley
  const specs = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 1.4 - Math.PI * 0.2;
    const dist = 360 + rnd() * 140;
    const px = Math.cos(a) * dist + centerX(LEN * 0.65);
    const pz = LEN * 0.45 + Math.sin(a) * 520 + 280;
    specs.push({ x: px, z: pz, r: 95 + rnd() * 75, h: 150 + rnd() * 130, col: "#546e94" });
  }
  for (let i = 0; i < 10; i++) {
    const px = centerX(LEN) + (i - 4.5) * 95;
    const pz = LEN + 170 + (i % 2) * 55;
    specs.push({ x: px, z: pz, r: 78 + rnd() * 52, h: 95 + rnd() * 80, col: "#6480a6" });
  }
  specs.forEach((p) => {
    const baseY = trackY(Math.min(LEN, Math.max(0, p.z))) - 65;
    parts.push(Clutter.P(new THREE.ConeGeometry(p.r, p.h, 6), p.col, p.x, baseY + p.h * 0.5, p.z, 0, rnd() * 6.28, 0, 1.1, 1, 0.85, 0.05));
    parts.push(Clutter.P(new THREE.ConeGeometry(p.r * 0.42, p.h * 0.4, 6), "#f7efe4", p.x, baseY + p.h * 0.82, p.z, 0, rnd() * 6.28, 0, 1.05, 1, 0.88, 0.03));
  });
  const mesh = new THREE.Mesh(Clutter.M(parts), new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.name = "v82-sled-peaks";
  return mesh;
}

function buildFrozenRiver(THREE) {
  const segZ = 52;
  const z0 = 235;
  const z1 = 740;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= segZ; i++) {
    const t = i / segZ;
    const z = z0 + (z1 - z0) * t;
    const cx = centerX(z) - 42 + Math.sin(z * 0.013) * 10;
    const y = trackY(z) - 1.5;
    positions.push(cx - 22, y, z, cx + 22, y, z);
    uvs.push(0, t * 8, 1, t * 8);
  }
  for (let i = 0; i < segZ; i++) {
    const a = i * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = new THREE.ShaderMaterial({
    transparent: false,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uTime: { value: 0 },
        uDeep: { value: new THREE.Color("#4f91bd") },
        uIce: { value: new THREE.Color("#bfe6fa") }
      }
    ]),
    vertexShader: `
      #include <fog_pars_vertex>
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: `
      #include <fog_pars_fragment>
      uniform float uTime;
      uniform vec3 uDeep;
      uniform vec3 uIce;
      varying vec2 vUv;
      void main() {
        float streak = sin(vUv.x * 16.0 + sin(vUv.y * 2.5)) * 0.5 + 0.5;
        float glint = smoothstep(0.72, 0.96, sin(vUv.y * 9.0 - uTime * 1.4 + vUv.x * 5.0));
        vec3 col = mix(uDeep, uIce, 0.35 + streak * 0.35 + glint * 0.3);
        float bank = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
        col = mix(vec3(0.88, 0.94, 0.99), col, bank);
        gl_FragColor = vec4(col, 1.0);
        #include <fog_fragment>
      }
    `
  });
  mat.customProgramCacheKey = () => "v82-frozen-river-v1";
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "v82-frozen-river";
  return mesh;
}

function buildEvergreenGeo(THREE) {
  const parts = [];
  parts.push(Clutter.P(new THREE.CylinderGeometry(0.24, 0.36, 2.2, 6), "#5d412d", 0, 1.1, 0));
  parts.push(Clutter.P(new THREE.ConeGeometry(2.35, 3.6, 6), "#1f533e", 0, 3.5, 0));
  parts.push(Clutter.P(new THREE.ConeGeometry(1.9, 1.4, 6), "#eff6fb", 0, 4.7, 0));
  parts.push(Clutter.P(new THREE.ConeGeometry(1.85, 3.2, 6), "#27644a", 0, 5.7, 0));
  parts.push(Clutter.P(new THREE.ConeGeometry(1.45, 1.25, 6), "#f5f9fd", 0, 6.75, 0));
  parts.push(Clutter.P(new THREE.ConeGeometry(1.3, 2.6, 6), "#2f7556", 0, 7.6, 0));
  parts.push(Clutter.P(new THREE.ConeGeometry(0.95, 1.1, 6), "#ffffff", 0, 8.45, 0));
  return Clutter.M(parts);
}

function buildBoulderGeo(THREE) {
  const parts = [];
  parts.push(Clutter.P(new THREE.DodecahedronGeometry(1.25, 0), "#7b8794", 0, 0.65, 0, 0.2, 0.4, 0.1, 1.25, 0.78, 1.05));
  parts.push(Clutter.P(new THREE.DodecahedronGeometry(0.92, 0), "#f2f7fc", 0.05, 1.15, -0.05, 0, 0.2, 0, 1.22, 0.34, 1.02));
  return Clutter.M(parts);
}

function buildStoryProp(THREE, kind) {
  const g = [];
  if (kind === "boat") {
    g.push(Clutter.P(new THREE.BoxGeometry(2.4, 0.7, 7.4), "#8c562a", 0, 0.5, 0));
    g.push(Clutter.P(new THREE.ConeGeometry(1.4, 2.2, 4), "#8c562a", 0, 0.55, 4.7, Math.PI / 2, Math.PI / 4, 0, 1.2, 1, 0.6));
    g.push(Clutter.P(new THREE.BoxGeometry(2.6, 0.24, 6.8), "#b8824c", 0, 0.92, -0.2));
    g.push(Clutter.P(new THREE.BoxGeometry(1.8, 1.15, 3.0), "#714321", 0, 1.5, -1.6));
    g.push(Clutter.P(new THREE.BoxGeometry(1.9, 0.2, 3.1), "#f5f8fb", 0, 2.15, -1.6));
    g.push(Clutter.P(new THREE.CylinderGeometry(0.11, 0.15, 5.2, 6), "#5d3b22", 0, 3.2, 0.9));
    g.push(Clutter.P(new THREE.BoxGeometry(2.6, 2.1, 0.12), "#f4ebd7", 0, 4.0, 1.1, 0, 0, 0));
  } else if (kind === "lodge") {
    g.push(Clutter.P(new THREE.CylinderGeometry(3.2, 4.0, 2.2, 10), "#9e816b", 0, 1.1, 0));
    g.push(Clutter.P(new THREE.ConeGeometry(3.6, 2.2, 10), "#8a6d56", 0, 3.2, 0));
    g.push(Clutter.P(new THREE.ConeGeometry(2.6, 1.1, 10), "#f3f7fb", 0, 3.9, 0));
    g.push(Clutter.P(new THREE.BoxGeometry(1.8, 1.8, 2.2), "#7a5e4a", 0, 0.9, 3.5));
    g.push(Clutter.P(new THREE.BoxGeometry(1.05, 1.25, 0.2), "#ffb94d", 0, 0.72, 4.55));
  } else if (kind === "buffalo") {
    g.push(Clutter.P(new THREE.BoxGeometry(1.5, 1.25, 2.5), "#5e4334", 0, 1.35, 0));
    g.push(Clutter.P(new THREE.BoxGeometry(1.62, 1.1, 1.2), "#473226", 0, 1.68, 0.55));
    g.push(Clutter.P(new THREE.BoxGeometry(0.92, 0.92, 0.95), "#3e2b21", 0, 1.3, 1.55));
    for (const lx of [-0.46, 0.46]) {
      for (const lz of [-0.82, 0.72]) {
        g.push(Clutter.P(new THREE.BoxGeometry(0.28, 0.85, 0.28), "#443025", lx, 0.42, lz));
      }
      g.push(Clutter.P(new THREE.ConeGeometry(0.1, 0.42, 4), "#d9cbb8", lx * 1.1, 1.85, 1.45, 0, 0, lx < 0 ? 0.55 : -0.55));
    }
  } else if (kind === "falls") {
    for (let i = 0; i < 6; i++) {
      const h = 11 + (i % 3) * 4.5;
      g.push(Clutter.P(new THREE.BoxGeometry(3.2, h, 3.8), i % 2 ? "#697788" : "#596778", (i - 2.5) * 3.1, h * 0.5 - 1, (i % 2) * -1.4));
      g.push(Clutter.P(new THREE.BoxGeometry(2.3, h * 0.92, 1.1), i % 2 ? "#9ad8f4" : "#c7eefe", (i - 2.5) * 3.1, h * 0.45 - 0.5, 1.9 + (i % 2) * -0.6));
      g.push(Clutter.P(new THREE.BoxGeometry(3.4, 0.85, 4.1), "#f4f8fc", (i - 2.5) * 3.1, h - 0.6, (i % 2) * -1.4));
    }
  }
  return Clutter.M(g);
}

function buildFortClatsopArch(THREE, bannerTex) {
  const grp = new THREE.Group();
  grp.name = "v82-fort-clatsop";
  const g = [];
  const logA = "#7c5332";
  const logB = "#634024";
  const roof = "#4f3622";
  const snow = "#f5f9fd";
  // Twin corner stockade blockhouses framing the finish corridor
  for (const s of [-1, 1]) {
    const bx = s * 11.2;
    g.push(Clutter.P(new THREE.BoxGeometry(5.8, 7.6, 5.4), logA, bx, 1.2, 0));
    g.push(Clutter.P(new THREE.ConeGeometry(4.4, 2.5, 4), roof, bx, 6.2, 0, 0, Math.PI / 4, 0));
    g.push(Clutter.P(new THREE.ConeGeometry(3.5, 1.1, 4), snow, bx, 7.05, 0, 0, Math.PI / 4, 0));
    g.push(Clutter.P(new THREE.BoxGeometry(1.1, 0.9, 0.25), "#ffbe55", bx, 3.2, -2.62));
    // Short stockade palisade wing outward
    for (let k = 0; k < 5; k++) {
      g.push(Clutter.P(new THREE.CylinderGeometry(0.45, 0.48, 6.2 + (k % 2) * 0.5, 6), k % 2 ? logA : logB, bx + s * (3.4 + k * 0.9), 0.9, 0.4));
    }
  }
  // Overhead timber lintel beam + snow cap
  g.push(Clutter.P(new THREE.BoxGeometry(21.5, 1.25, 1.45), logB, 0, 7.8, 0));
  g.push(Clutter.P(new THREE.BoxGeometry(22.2, 0.45, 1.7), snow, 0, 8.6, 0));
  const mesh = new THREE.Mesh(Clutter.M(g), new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.castShadow = true;
  grp.add(mesh);

  // Finish banner facing -Z (toward approaching player)
  const bMat = new THREE.MeshBasicMaterial({ map: bannerTex, side: THREE.FrontSide });
  const bFront = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 2.9), bMat);
  bFront.position.set(0, 7.8, -0.96);
  bFront.rotation.y = Math.PI;
  grp.add(bFront);
  const bBack = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 2.9), bMat);
  bBack.position.set(0, 7.8, 0.82);
  grp.add(bBack);

  // Pennants along top edge
  const penRed = new THREE.MeshLambertMaterial({ color: 0xc9382e });
  const penGold = new THREE.MeshLambertMaterial({ color: 0xffc83d });
  for (let i = -3; i <= 3; i++) {
    const p = new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.4, 3), i % 2 ? penGold : penRed);
    p.position.set(i * 2.4, 9.6, 0);
    p.rotation.z = -Math.PI * 0.12;
    grp.add(p);
  }
  // Warm campfire glows flanking the finish line
  for (const s of [-1, 1]) {
    const glow = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.45, 6), new THREE.MeshBasicMaterial({ color: 0xffa838 }));
    glow.position.set(s * 8.2, 0.75, -3.6);
    grp.add(glow);
    const logs = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 0.35, 7), new THREE.MeshLambertMaterial({ color: 0x4b3322 }));
    logs.position.set(s * 8.2, 0.18, -3.6);
    grp.add(logs);
  }
  return grp;
}

function buildOverheadGate(THREE, choices, order, trackTexFn) {
  const grp = new THREE.Group();
  const timber = "#6e4728";
  const cap = "#4b301a";
  const snow = "#f4f8fc";
  const parts = [];
  // Tall A-frame timber towers flanking the trail
  for (const s of [-1, 1]) {
    const x = s * 9.0;
    parts.push(Clutter.P(new THREE.BoxGeometry(0.75, 9.8, 0.75), timber, x, 4.9, 0));
    parts.push(Clutter.P(new THREE.BoxGeometry(0.55, 8.8, 0.55), cap, x + s * 1.4, 4.1, 0.3, 0, 0, s * 0.28));
    parts.push(Clutter.P(new THREE.BoxGeometry(1.1, 0.5, 1.1), snow, x, 10.0, 0));
  }
  // Overhead beam spanning all 3 lanes + snow cap
  parts.push(Clutter.P(new THREE.BoxGeometry(19.4, 0.9, 0.85), timber, 0, 8.8, 0));
  parts.push(Clutter.P(new THREE.BoxGeometry(20.0, 0.35, 1.1), snow, 0, 9.42, 0));
  const frameMesh = new THREE.Mesh(Clutter.M(parts), new THREE.MeshLambertMaterial({ vertexColors: true }));
  frameMesh.castShadow = true;
  grp.add(frameMesh);

  const laneLabels = ["RIGHT", "MIDDLE", "LEFT"];
  const lampMats = [];
  for (let lane = 0; lane < 3; lane++) {
    const choice = choices[order[lane]];
    const tex = trackTexFn(THREE, choice, laneLabels[lane]);
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.FrontSide });
    // Front plane rotated PI so it faces -Z toward the approaching player (never mirrored!)
    const signFront = new THREE.Mesh(new THREE.PlaneGeometry(3.95, 2.0), mat);
    signFront.name = `v82-gate-sign-${lane}`;
    signFront.position.set((lane - 1) * LANE, 6.55, -0.52);
    signFront.rotation.y = Math.PI;
    grp.add(signFront);

    const signBack = new THREE.Mesh(new THREE.PlaneGeometry(3.95, 2.0), mat);
    signBack.position.set((lane - 1) * LANE, 6.55, 0.52);
    grp.add(signBack);

    // Timber hanging straps
    const strapMat = new THREE.MeshLambertMaterial({ color: 0x3b2616 });
    for (const dx of [-1.2, 1.2]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.9, 0.14), strapMat);
      strap.position.set((lane - 1) * LANE + dx, 7.85, 0);
      grp.add(strap);
    }

    // Glowing lane indicator lamp above each signboard
    const lMat = new THREE.MeshBasicMaterial({ color: 0xffd15c });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), lMat);
    lamp.position.set((lane - 1) * LANE, 7.45, -0.55);
    grp.add(lamp);
    lampMats.push(lMat);
  }
  grp.userData.lampMats = lampMats;
  return grp;
}

export function installToboggan(THREE, CA, hooks) {
  const feel = Feel.makeFeel();
  const roll = Ride.makeSpring(40, 8);
  let scene = null;
  let cam = null;
  let sled = null;
  let lines = null;
  let running = false;
  let z = 12;
  let lat = 0;
  let speed = CRUISE;
  let slowUntil = 0;
  let last = 0;
  let stopTimer = null;
  let rafId = null;
  let archRef = null;
  let riverMat = null;
  let cloudGrp = null;
  let smokePuffs = [];
  let sprayMesh = null;
  const sprayState = [];
  let coinMesh = null;
  const coins = [];
  let coinsGot = 0;
  let boostUntil = 0;
  let airY = 0;
  let airV = 0;
  let squash = 0;
  let bounceUntil = 0;
  let lastRamp = -1;
  let lastBoost = -1;
  let lastDrift = -1;
  let confettiMesh = null;
  const confettiState = [];
  let confettiOn = false;
  let simTime = 0;
  let disposed = false;
  let listenersOn = false;
  let qBannerEl = null;
  let hudEl = null;
  let hudRefs = null;
  const ownedGeos = [];
  const ownedMats = [];
  const ownedTextures = [];
  const ownedTexSet = new Set();
  const ownedGeoSet = new Set();
  const ownedMatSet = new Set();
  let gates = [];
  let gateObjs = [];
  let pending = null;
  let taught = false;
  let entryPractice = false;
  let card = null;
  let entryLeft = ENTRY.slice();
  let phase = "idle";
  const keys = {};
  const scratch = { x: 0, y: 0, z: 0 };
  const dummyObj = new THREE.Object3D();

  function trackTex(tex) {
    if (tex && !ownedTexSet.has(tex)) {
      ownedTexSet.add(tex);
      ownedTextures.push(tex);
    }
    return tex;
  }
  function trackGeo(geo) {
    if (geo && !ownedGeoSet.has(geo)) {
      ownedGeoSet.add(geo);
      ownedGeos.push(geo);
    }
    return geo;
  }
  function trackMat(mat) {
    if (mat && !ownedMatSet.has(mat)) {
      ownedMatSet.add(mat);
      ownedMats.push(mat);
    }
    return mat;
  }

  function isReducedMotion() {
    if (REDUCED_MOTION_MQ && REDUCED_MOTION_MQ.matches) return true;
    if (typeof window !== "undefined" && window.CAReduceMotion) return true;
    const s = CA && CA.state ? CA.state() : null;
    return !!(s && s.reduceMotion);
  }
  function isMuted() {
    if (typeof window !== "undefined" && window.CASfx && typeof window.CASfx.muted === "function" && window.CASfx.muted()) return true;
    const s = CA && typeof CA.state === "function" ? CA.state() : null;
    if (s && s.sound === false) return true;
    if (typeof window !== "undefined" && window.CaptainAdventure && typeof window.CaptainAdventure.state === "function") {
      const gs = window.CaptainAdventure.state();
      if (gs && gs.sound === false) return true;
    }
    return false;
  }
  function playSfx(name) {
    if (isMuted()) return false;
    if (typeof window !== "undefined" && window.CASfx && typeof window.CASfx.play === "function") {
      return !!window.CASfx.play(name);
    }
    return false;
  }
  function trackMeshTree(obj) {
    if (!obj || typeof obj.traverse !== "function") return obj;
    obj.traverse((o) => {
      if (o.geometry) trackGeo(o.geometry);
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      mats.forEach((m) => {
        if (!m) return;
        trackMat(m);
        if (m.map && m.map.isCanvasTexture) trackTex(m.map);
      });
    });
    return obj;
  }
  function clearStopTimer() {
    if (stopTimer != null) {
      clearTimeout(stopTimer);
      stopTimer = null;
    }
  }
  function cancelFrame() {
    if (rafId != null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }
  function scheduleFrame() {
    if (disposed || !running || rafId != null) return;
    if (typeof document !== "undefined" && document.hidden) return;
    rafId = requestAnimationFrame(frame);
  }

  function rndBag() {
    const b = bag(CA);
    b.sledSeed = b.sledSeed || ((Math.random() * 1e9) >>> 0);
    return seededRnd(b.sledSeed);
  }

  function buildGates() {
    const rnd = rndBag();
    gates = LANES.map((g) => {
      const order = shuffle([0, 1, 2], rnd);
      const correct = order.indexOf(g.a);
      return { z: g.z, q: g.q, choices: g.choices, order: order, correct: correct, a: g.a, fact: g.fact, hit: false };
    });
  }

  function ensureCss() {
    if (document.getElementById("v82-sled-style")) return;
    const s = document.createElement("style");
    s.id = "v82-sled-style";
    s.textContent = [
      "body.v82-riding #hud,body.v82-riding #joy,body.v82-riding #missions-btn,body.v82-riding #shop-btn,body.v82-riding #shop-hint,body.v82-riding #v4-btn,body.v82-riding #v4-hint,body.v82-riding #prompt,body.v82-riding #hint,body.v82-riding #prize-bar,body.v82-riding #lap-hud,body.v82-riding #veh-hud,body.v82-riding #bf-top-btn,body.v82-riding #toast,body.v82-riding #gear,body.v82-riding #zoom,body.v82-riding #touch-toggle,body.v82-riding #act,body.v82-riding #winter-banner,body.v82-riding #vid-watch,body.v82-riding #rush-prompt,body.v82-riding #bell-prompt,body.v82-riding #mon-prompt,body.v82-riding #arch-prompt,body.v82-riding #lib-prompt,body.v82-riding #liberty-prompt,body.v82-riding #outlying-prompt,body.v82-riding #eo-prompt,body.v82-riding #prompt{opacity:0!important;pointer-events:none!important}",
      "#v82-hud{position:fixed;inset:0;z-index:30;pointer-events:none;font-family:'Trebuchet MS',system-ui,sans-serif;display:none}",
      "#v82-hud.on{display:block}",
      "#v82-top{position:fixed;top:14px;left:16px;right:16px;display:flex;align-items:center;gap:12px;justify-content:space-between;pointer-events:none}",
      "#v82-prog{flex:1;max-width:460px;background:rgba(14,34,70,.84);border:2.5px solid #ffcb42;border-radius:16px;padding:7px 14px;color:#fff8e8;box-shadow:0 6px 18px rgba(8,20,44,.32)}",
      "#v82-prog-lbl{display:flex;justify-content:space-between;font-size:12px;font-weight:800;letter-spacing:.03em;margin-bottom:4px;opacity:.95}",
      "#v82-prog-track{position:relative;height:8px;border-radius:6px;background:rgba(255,255,255,.22);overflow:visible}",
      "#v82-prog-fill{height:100%;border-radius:6px;background:linear-gradient(90deg,#3ad3d9,#ffcb42);width:0%}",
      "#v82-prog-dot{position:absolute;top:50%;left:0%;width:14px;height:14px;border-radius:50%;background:#fff8e8;border:2.5px solid #c9382e;transform:translate(-50%,-50%)}",
      "#v82-pills{display:flex;align-items:center;gap:8px;pointer-events:auto}",
      ".v82-pill{background:rgba(14,34,70,.86);border:2.5px solid #ffcb42;border-radius:14px;padding:7px 12px;color:#fff8e8;font-size:15px;font-weight:900;white-space:nowrap;box-shadow:0 5px 14px rgba(8,20,44,.28)}",
      ".v82-pill.boost{background:linear-gradient(135deg,#0d9da8,#19638f);border-color:#7ef6ff}",
      "#v82-exit{pointer-events:auto;cursor:pointer;min-height:44px;min-width:44px;background:#8e2d24;border:2.5px solid #ffcb42;border-radius:14px;padding:7px 14px;color:#fff8e8;font:900 14px 'Trebuchet MS',sans-serif;box-shadow:0 5px 14px rgba(8,20,44,.28)}",
      "#v82-exit:hover{background:#a9362b}",
      "@media (max-width:560px){#v82-top{flex-wrap:wrap;gap:8px;top:10px;left:10px;right:10px}#v82-prog{flex:1 1 100%;max-width:none}#v82-pills{width:100%;justify-content:space-between}#v82-qbanner{top:128px;font-size:17px;padding:8px 14px}}",
      "#v82-qbanner{position:fixed;top:76px;left:50%;transform:translateX(-50%);z-index:31;background:rgba(14,34,70,.92);border:3px solid #ffcb42;border-radius:16px;padding:10px 22px;color:#fffaf0;font:900 20px/1.25 'Trebuchet MS',system-ui,sans-serif;text-align:center;max-width:min(680px,90vw);box-shadow:0 10px 26px rgba(6,16,36,.38);opacity:0;transition:opacity .25s ease;pointer-events:none}",
      "#v82-qbanner.on{opacity:1}",
      "#v82-sled{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:31;background:rgba(16,35,77,.86);color:#fff;border:2.5px solid #ffc83d;border-radius:14px;padding:7px 16px;font:800 16px 'Trebuchet MS',sans-serif;pointer-events:none;max-width:92vw;text-align:center;display:none}",
      "#v82-gate{position:fixed;inset:0;z-index:40;background:rgba(8,16,32,.48);display:flex;align-items:flex-end;justify-content:center;padding:14px}",
      "#v82-gate .card{width:min(640px,100%);background:#fffdf8;border:4px solid #12306a;border-radius:20px;padding:16px 18px 14px;font:700 18px/1.35 'Trebuchet MS',sans-serif;color:#10243f;box-shadow:0 16px 40px rgba(0,0,0,.35)}",
      "#v82-gate h2{margin:0 0 8px;font-size:26px;color:#12306a}",
      "#v82-gate button{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;min-height:64px;margin:8px 0;padding:10px 16px;border-radius:14px;border:3px solid #12306a;background:#fff;color:#10243f;font:800 19px/1.25 'Trebuchet MS',sans-serif;text-align:left;cursor:pointer}",
      "#v82-gate button.go{background:#12306a;color:#fff;justify-content:center;text-align:center}",
      ".v82-chip{display:inline-block;background:#ffc83d;color:#10243f;border-radius:999px;padding:3px 10px;font-size:13px;font-weight:900;white-space:nowrap}",
      ".v82-lanes{display:flex;gap:8px;margin:10px 0}",
      ".v82-lanes i{flex:1;height:38px;border-radius:10px;background:#d9e4f5;color:#12306a;display:flex;align-items:center;justify-content:center;font-size:15px;font-style:normal;font-weight:900}",
      ".v82-lanes i.on{background:#ffc83d;color:#10243f}"
    ].join("");
    document.head.appendChild(s);
  }

  function ensureHud() {
    ensureCss();
    if (!hudEl) {
      hudEl = document.createElement("div");
      hudEl.id = "v82-hud";
      hudEl.innerHTML = [
        '<div id="v82-top">',
        '  <div id="v82-prog">',
        '    <div id="v82-prog-lbl"><span>St. Charles</span><span id="v82-dist">0 ft</span><span>Fort Clatsop</span></div>',
        '    <div id="v82-prog-track"><div id="v82-prog-fill"></div><div id="v82-prog-dot"></div></div>',
        '  </div>',
        '  <div id="v82-pills">',
        '    <span class="v82-pill" id="v82-coins">🪙 0</span>',
        '    <span class="v82-pill" id="v82-spd">18 mph</span>',
        '    <button type="button" id="v82-exit">Exit</button>',
        '  </div>',
        '</div>'
      ].join("");
      document.body.appendChild(hudEl);
      hudRefs = {
        dist: hudEl.querySelector("#v82-dist"),
        fill: hudEl.querySelector("#v82-prog-fill"),
        dot: hudEl.querySelector("#v82-prog-dot"),
        coins: hudEl.querySelector("#v82-coins"),
        spd: hudEl.querySelector("#v82-spd"),
        exit: hudEl.querySelector("#v82-exit")
      };
      hudRefs.exit.addEventListener("click", () => stop());
    }
    if (!qBannerEl) {
      qBannerEl = document.createElement("div");
      qBannerEl.id = "v82-qbanner";
      document.body.appendChild(qBannerEl);
    }
  }

  function hud(text) {
    let el = document.getElementById("v82-sled");
    if (!el) {
      el = document.createElement("div");
      el.id = "v82-sled";
      document.body.appendChild(el);
    }
    el.style.display = text ? "block" : "none";
    el.textContent = text || "";
  }

  function updateRideHud() {
    if (!hudRefs) return;
    const pct = Math.max(0, Math.min(100, (z / LEN) * 100));
    const ft = Math.round(z * M_TO_FT);
    hudRefs.dist.textContent = ft + " ft";
    hudRefs.fill.style.width = pct.toFixed(1) + "%";
    hudRefs.dot.style.left = pct.toFixed(1) + "%";
    hudRefs.coins.textContent = "🪙 " + coinsGot;
    const boostOn = simTime < boostUntil || !!(keys.Space || keys.ShiftLeft || keys.ShiftRight);
    hudRefs.spd.textContent = Math.round(speed * 1.45) + (boostOn ? " BOOST" : " mph");
    hudRefs.spd.className = boostOn ? "v82-pill boost" : "v82-pill";

    if (qBannerEl) {
      const nextG = gates.find((g) => !g.hit && g.z > z - 6);
      if (nextG && nextG.z - z < 175 && phase === "ride" && !card) {
        qBannerEl.textContent = nextG.q;
        qBannerEl.classList.add("on");
      } else {
        qBannerEl.classList.remove("on");
      }
    }
  }

  function closeCard() {
    if (card && card.parentNode) card.parentNode.removeChild(card);
    card = null;
  }
  function showCard(html, onClick) {
    ensureCss();
    closeCard();
    card = document.createElement("div");
    card.id = "v82-gate";
    card.innerHTML = `<div class="card">${html}</div>`;
    card.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      onClick(b);
    });
    document.body.appendChild(card);
  }

  function populateArcadeAndForest(THREE) {
    const rnd = seededRnd(1804);
    // 1. Snow-dusted evergreens (1 draw call via InstancedMesh!)
    const treeGeo = trackGeo(buildEvergreenGeo(THREE));
    const treeMat = trackMat(new THREE.MeshLambertMaterial({ vertexColors: true }));
    const treeCount = 216;
    const trees = new THREE.InstancedMesh(treeGeo, treeMat, treeCount);
    trees.name = "v82-sled-trees";
    let tk = 0;
    for (let i = 0; i < treeCount * 4 && tk < treeCount; i++) {
      const tz = -10 + rnd() * (LEN + 115);
      const side = rnd() > 0.5 ? 1 : -1;
      // Tighter tall-pine corridor approaching Fort Clatsop
      const isCanyon = tz > 980 && tz < 1105;
      const dist = isCanyon ? 12.2 + rnd() * 26 : 13.8 + rnd() * 52;
      const tx = centerX(tz) + side * dist;
      // Keep trees out of frozen river channel
      if (side < 0 && riverMask(tz) > 0.2 && Math.abs(dist - 42) < 22) continue;
      // Keep immediate launch arch view clean
      if (Math.abs(tz - 38) < 16 && dist < 24) continue;
      const ty = terrainY(tx, tz) - 0.35;
      const sc = (isCanyon ? 1.25 : 0.85) + rnd() * 0.95;
      dummyObj.position.set(tx, ty, tz);
      dummyObj.rotation.set((rnd() - 0.5) * 0.06, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.06);
      dummyObj.scale.set(sc * (0.9 + rnd() * 0.2), sc, sc * (0.9 + rnd() * 0.2));
      dummyObj.updateMatrix();
      trees.setMatrixAt(tk++, dummyObj.matrix);
    }
    trees.count = tk;
    trees.instanceMatrix.needsUpdate = true;
    trees.computeBoundingSphere();
    scene.add(trees);

    // 2. Faceted snow-capped alpine boulders (1 draw call)
    const rockGeo = trackGeo(buildBoulderGeo(THREE));
    const rockMat = trackMat(new THREE.MeshLambertMaterial({ vertexColors: true }));
    const rockCount = 68;
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    rocks.name = "v82-sled-rocks";
    let rk = 0;
    for (let i = 0; i < rockCount * 3 && rk < rockCount; i++) {
      const rz = 20 + rnd() * (LEN + 70);
      const side = rnd() > 0.5 ? 1 : -1;
      const rx = centerX(rz) + side * (11.5 + rnd() * 44);
      const ry = terrainY(rx, rz) - 0.25;
      const sc = 0.75 + rnd() * 1.65;
      dummyObj.position.set(rx, ry, rz);
      dummyObj.rotation.set(0, rnd() * Math.PI * 2, 0);
      dummyObj.scale.set(sc, sc * (0.7 + rnd() * 0.5), sc);
      dummyObj.updateMatrix();
      rocks.setMatrixAt(rk++, dummyObj.matrix);
    }
    rocks.count = rk;
    rocks.instanceMatrix.needsUpdate = true;
    rocks.computeBoundingSphere();
    scene.add(rocks);

    // 3. Timber + glowing lantern marker posts flanking the groomed trail (2 draw calls)
    const postGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.19, 2.35, 6));
    const postMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x6b4425 }));
    const bulbGeo = trackGeo(new THREE.SphereGeometry(0.24, 6, 5));
    const bulbMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffd166 }));
    const postSpots = [];
    for (let pz = 22; pz < LEN; pz += 32) {
      for (const s of [-1, 1]) {
        const px = centerX(pz) + s * (TRAIL_HALF + 0.85);
        postSpots.push([px, trackY(pz) + 0.12, pz]);
      }
    }
    const posts = new THREE.InstancedMesh(postGeo, postMat, postSpots.length);
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, postSpots.length);
    posts.name = "v82-sled-posts";
    bulbs.name = "v82-sled-lanterns";
    postSpots.forEach((pt, idx) => {
      dummyObj.position.set(pt[0], pt[1] + 1.05, pt[2]);
      dummyObj.rotation.set(0, 0, 0);
      dummyObj.scale.set(1, 1, 1);
      dummyObj.updateMatrix();
      posts.setMatrixAt(idx, dummyObj.matrix);
      dummyObj.position.set(pt[0], pt[1] + 2.32, pt[2]);
      dummyObj.updateMatrix();
      bulbs.setMatrixAt(idx, dummyObj.matrix);
    });
    posts.instanceMatrix.needsUpdate = true;
    bulbs.instanceMatrix.needsUpdate = true;
    posts.computeBoundingSphere();
    bulbs.computeBoundingSphere();
    scene.add(posts);
    scene.add(bulbs);

    // 4. Stylized drifting low-poly clouds (1 draw call)
    cloudGrp = new THREE.Group();
    cloudGrp.name = "v82-sled-clouds";
    const cParts = [
      Clutter.P(new THREE.IcosahedronGeometry(9, 1), "#fff8f0", 0, 0, 0, 0, 0, 0, 1.8, 0.55, 1.0),
      Clutter.P(new THREE.IcosahedronGeometry(6.5, 1), "#fff2e4", -11, -1.2, 1.5, 0, 0, 0, 1.5, 0.5, 0.9),
      Clutter.P(new THREE.IcosahedronGeometry(6.2, 1), "#fffaf5", 10.5, -1.4, -1, 0, 0, 0, 1.4, 0.48, 0.9)
    ];
    const cloudGeo = trackGeo(Clutter.M(cParts));
    const cloudMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfff8f0, fog: false }));
    const clouds = new THREE.InstancedMesh(cloudGeo, cloudMat, 14);
    for (let i = 0; i < 14; i++) {
      const cz = 80 + i * 92;
      const cx = centerX(Math.min(LEN, cz)) + (i % 2 ? 1 : -1) * (55 + rnd() * 140);
      const cy = trackY(Math.min(LEN, cz)) + 95 + rnd() * 55;
      dummyObj.position.set(cx, cy, cz);
      dummyObj.rotation.set(0, rnd() * 0.6, 0);
      const sc = 0.8 + rnd() * 0.85;
      dummyObj.scale.set(sc, sc * 0.78, sc);
      dummyObj.updateMatrix();
      clouds.setMatrixAt(i, dummyObj.matrix);
    }
    clouds.instanceMatrix.needsUpdate = true;
    clouds.frustumCulled = false;
    cloudGrp.add(clouds);
    scene.add(cloudGrp);

    // 5. Golden coin arcs guiding fun carving lines across lanes (1 draw call)
    coins.length = 0;
    const coinArcs = [
      { z0: 66, lane0: 0, lane1: 1, n: 5 },
      { z0: 185, lane0: 1, lane1: 0, n: 5 },
      { z0: 340, lane0: 1, lane1: -1, n: 6 },
      { z0: 440, lane0: -1, lane1: 0, n: 5 },
      { z0: 645, lane0: 0, lane1: 1, n: 5 },
      { z0: 780, lane0: 1, lane1: 0, n: 5 },
      { z0: 995, lane0: 0, lane1: 0, n: 5 }
    ];
    coinArcs.forEach((arc) => {
      for (let i = 0; i < arc.n; i++) {
        const f = arc.n > 1 ? i / (arc.n - 1) : 0;
        const cz = arc.z0 + i * 7.8;
        const cl = arc.lane0 + (arc.lane1 - arc.lane0) * f;
        coins.push({ z: cz, lat: cl, x: centerX(cz) + cl * LANE, y: trackY(cz) + 1.05, got: false });
      }
    });
    const coinGeo = trackGeo(new THREE.CylinderGeometry(0.62, 0.62, 0.18, 10));
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffd038, metalness: 0.65, roughness: 0.25, emissive: 0x5c3b00 }));
    coinMesh = new THREE.InstancedMesh(coinGeo, coinMat, coins.length);
    coinMesh.name = "v82-sled-coins";
    coins.forEach((co, i) => {
      dummyObj.position.set(co.x, co.y, co.z);
      dummyObj.rotation.set(0, i * 0.4, 0);
      dummyObj.scale.set(1, 1, 1);
      dummyObj.updateMatrix();
      coinMesh.setMatrixAt(i, dummyObj.matrix);
    });
    coinMesh.instanceMatrix.needsUpdate = true;
    coinMesh.computeBoundingSphere();
    scene.add(coinMesh);

    // 6. Glowing teal/gold speed-boost chevron pads painted flush on the trail
    const boostTex = trackTex(makeBoostTexture(THREE));
    const boostGeo = trackGeo(new THREE.PlaneGeometry(3.2, 6.4));
    boostGeo.rotateX(-Math.PI / 2);
    const boostMat = trackMat(new THREE.MeshBasicMaterial({ map: boostTex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    BOOST_PADS.forEach((bp) => {
      const m = new THREE.Mesh(boostGeo, boostMat);
      m.position.set(centerX(bp.z) + bp.lane * LANE, trackY(bp.z) + 0.14, bp.z);
      m.rotation.order = "YXZ";
      m.rotation.set(slopePitch(bp.z), trailYaw(bp.z), 0);
      m.name = "v82-boost-pad";
      scene.add(m);
    });

    // 7. Sculpted snow-ramp jumps
    const rampGeo = trackGeo(Clutter.P(new THREE.BoxGeometry(3.6, 0.9, 5.2), "#eef6fd", 0, 0.15, 0, -0.18, 0, 0));
    const rampMat = trackMat(new THREE.MeshLambertMaterial({ vertexColors: true }));
    RAMPS.forEach((rp) => {
      const m = new THREE.Mesh(rampGeo, rampMat);
      m.position.set(centerX(rp.z) + rp.lane * LANE, trackY(rp.z) + 0.08, rp.z);
      m.rotation.order = "YXZ";
      m.rotation.set(slopePitch(rp.z), trailYaw(rp.z), 0);
      m.name = "v82-snow-ramp";
      scene.add(m);
    });

    // 8. Playful soft snowdrifts & fallen logs (harmless bounce!)
    const logGeo = trackGeo(Clutter.P(new THREE.CylinderGeometry(0.45, 0.5, 3.2, 7), "#70492a", 0, 0.42, 0, 0, 0, Math.PI / 2));
    const driftGeo = trackGeo(Clutter.P(new THREE.IcosahedronGeometry(1.15, 1), "#eaf3fb", 0, 0.25, 0, 0, 0, 0, 1.5, 0.55, 0.95));
    const hazMat = trackMat(new THREE.MeshLambertMaterial({ vertexColors: true }));
    DRIFTS.forEach((dr) => {
      const m = new THREE.Mesh(dr.kind === "log" ? logGeo : driftGeo, hazMat);
      m.position.set(centerX(dr.z) + dr.lane * LANE, trackY(dr.z) + 0.04, dr.z);
      m.rotation.order = "YXZ";
      m.rotation.set(slopePitch(dr.z), trailYaw(dr.z) + (dr.kind === "log" ? 0.18 : 0), 0);
      m.name = "v82-playful-prop";
      scene.add(m);
    });

    // 9. Snow-spray rooster tail behind runners (1 draw call)
    const spGeo = trackGeo(new THREE.DodecahedronGeometry(0.28, 0));
    const spMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf7fbff, transparent: true, opacity: 0.85 }));
    sprayMesh = new THREE.InstancedMesh(spGeo, spMat, 28);
    sprayMesh.name = "v82-snow-spray";
    sprayMesh.frustumCulled = false;
    sprayState.length = 0;
    for (let i = 0; i < 28; i++) {
      sprayState.push({ life: 0, max: 0.5, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, s: 1 });
      dummyObj.position.set(0, -999, 0);
      dummyObj.updateMatrix();
      sprayMesh.setMatrixAt(i, dummyObj.matrix);
    }
    sprayMesh.instanceMatrix.needsUpdate = true;
    scene.add(sprayMesh);

    // 10. Celebratory Fort Clatsop finish confetti burst (1 draw call)
    const cfGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.08, 0.5));
    const cfMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    confettiMesh = new THREE.InstancedMesh(cfGeo, cfMat, 48);
    confettiMesh.name = "v82-confetti";
    confettiMesh.frustumCulled = false;
    confettiState.length = 0;
    const cfCols = [new THREE.Color("#ffcb42"), new THREE.Color("#e04538"), new THREE.Color("#3ad3d9"), new THREE.Color("#fff8e8")];
    for (let i = 0; i < 48; i++) {
      confettiState.push({ x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, r: 0 });
      confettiMesh.setColorAt(i, cfCols[i % cfCols.length]);
      dummyObj.position.set(0, -999, 0);
      dummyObj.updateMatrix();
      confettiMesh.setMatrixAt(i, dummyObj.matrix);
    }
    confettiMesh.instanceMatrix.needsUpdate = true;
    if (confettiMesh.instanceColor) confettiMesh.instanceColor.needsUpdate = true;
    scene.add(confettiMesh);
  }

  function buildWorld() {
    if (scene) return;
    scene = new THREE.Scene();
    scene.background = new THREE.Color("#b8d7f0");
    scene.fog = new THREE.Fog("#e2d9cd", 220, 680);

    // Bright stylized golden-hour lighting + cool alpine sky fill
    scene.add(trackMeshTree(buildSkyDome(THREE)));
    const sun = new THREE.DirectionalLight(0xffe6bf, 1.38);
    sun.position.set(60, 82, 120);
    scene.add(sun);
    scene.add(new THREE.HemisphereLight(0x9fd0ff, 0x8ea4bd, 0.82));
    const rim = new THREE.DirectionalLight(0xb2d4ff, 0.35);
    rim.position.set(-40, 25, -80);
    scene.add(rim);

    // Continuous swept downhill trail with corduroy snow 3-lane guides
    const trackTex = trackTexFn(makeSnowTrackTexture(THREE));
    scene.add(trackMeshTree(buildTrailMesh(THREE, trackTex)));

    // Wide valley flanks + layered distant mountain peaks
    scene.add(trackMeshTree(buildValleyTerrain(THREE)));
    scene.add(trackMeshTree(buildDistantPeaks(THREE)));

    // Shimmering frozen Missouri River beside the mid-run bend
    const river = buildFrozenRiver(THREE);
    riverMat = river.material;
    scene.add(trackMeshTree(river));

    // ---- Lewis & Clark Story Landmarks ----
    // 1. Launch: St. Charles / Gateway Arch + start banner + keelboat
    const arch = buildGatewayArch(THREE, null, { span: 34, height: 32 });
    archRef = arch;
    const archPlaza = arch.getObjectByName("gateway-arch-plaza");
    if (archPlaza) archPlaza.visible = false;
    arch.position.set(centerX(46), trackY(46) - 0.8, 46);
    arch.rotation.y = trailYaw(44);
    scene.add(arch);

    const startTex = trackTexFn(makeBannerTex(THREE, "ST. CHARLES · START", "#14336b", "#fff8e8", "#ffcb42"));
    const startBan = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(11.4, 2.3)),
      trackMat(new THREE.MeshBasicMaterial({ map: startTex, side: THREE.FrontSide }))
    );
    startBan.position.set(centerX(44), trackY(44) + 9.2, 43.2);
    startBan.rotation.y = trailYaw(44) + Math.PI;
    startBan.name = "v82-start-banner";
    scene.add(startBan);

    const boat = trackMeshTree(new THREE.Mesh(buildStoryProp(THREE, "boat"), new THREE.MeshLambertMaterial({ vertexColors: true })));
    boat.position.set(centerX(54) - 18.5, terrainY(centerX(54) - 18.5, 54) - 0.2, 54);
    boat.rotation.y = 0.28;
    scene.add(boat);

    // 2. Mid-Run: Buffalo herd on sunlit ridge + Mandan earth lodges + Great Falls ice cascade
    const buffGeo = trackGeo(buildStoryProp(THREE, "buffalo"));
    const buffMat = trackMat(new THREE.MeshLambertMaterial({ vertexColors: true }));
    [[16, 412], [21, 424], [14.5, 434], [25, 442]].forEach(([off, bz], i) => {
      const b = new THREE.Mesh(buffGeo, buffMat);
      const bx = centerX(bz) + off;
      b.position.set(bx, terrainY(bx, bz) - 0.15, bz);
      b.rotation.y = -0.4 + i * 0.25;
      b.scale.setScalar(1.0 + (i % 2) * 0.22);
      scene.add(b);
    });

    const lodgeGeo = trackGeo(buildStoryProp(THREE, "lodge"));
    const lodgeMat = trackMat(new THREE.MeshLambertMaterial({ vertexColors: true }));
    smokePuffs = [];
    const smkGeo = trackGeo(new THREE.DodecahedronGeometry(0.9, 0));
    const smkMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf4f6f9, transparent: true, opacity: 0.58 }));
    [[17, 466], [24, 480], [-19, 474]].forEach(([off, lz]) => {
      const lx = centerX(lz) + off;
      const ly = terrainY(lx, lz) - 0.25;
      const l = new THREE.Mesh(lodgeGeo, lodgeMat);
      l.position.set(lx, ly, lz);
      l.rotation.y = off > 0 ? -Math.PI * 0.55 : Math.PI * 0.5;
      scene.add(l);
      for (let s = 0; s < 3; s++) {
        const sp = new THREE.Mesh(smkGeo, smkMat);
        sp.position.set(lx, ly + 5.2 + s * 2.2, lz);
        sp.userData = { baseX: lx, baseY: ly + 5.2, baseZ: lz, phase: s * 0.33 };
        scene.add(sp);
        smokePuffs.push(sp);
      }
    });

    const falls = trackMeshTree(new THREE.Mesh(buildStoryProp(THREE, "falls"), new THREE.MeshLambertMaterial({ vertexColors: true })));
    const fx = centerX(732) + 21;
    falls.position.set(fx, terrainY(fx, 732) - 1.2, 732);
    falls.rotation.y = -0.35;
    scene.add(falls);

    // 3. Finish: Timber-stockade Fort Clatsop arch
    const fortTex = trackTexFn(makeBannerTex(THREE, "FORT CLATSOP · FINISH", "#8e2d24", "#fff8e8", "#ffcb42"));
    const fort = trackMeshTree(buildFortClatsopArch(THREE, fortTex));
    fort.position.set(centerX(1126), trackY(1126) - 0.15, 1126);
    fort.rotation.y = trailYaw(1126);
    scene.add(fort);

    // Instanced forest, rocks, lanterns, clouds, coins, boosts, ramps, drifts, spray
    populateArcadeAndForest(THREE);

    // Build tall overhead 3-lane quiz gates
    buildGates();
    gateObjs = gates.map((g) => {
      const grp = trackMeshTree(buildOverheadGate(THREE, g.choices, g.order, (T, txt, sub) => trackTexFn(labelTex(T, txt, sub))));
      grp.position.set(centerX(g.z), trackY(g.z), g.z);
      grp.rotation.y = trailYaw(g.z);
      scene.add(grp);
      return grp;
    });

    // Hero wooden toboggan + animated explorer rider
    sled = trackMeshTree(makeToboggan(THREE));
    sled.position.set(centerX(12), trackY(12) + 0.16, 12);
    scene.add(sled);

    const kit = { basic: (o) => new THREE.MeshBasicMaterial(o), puff() {} };
    lines = Ride.makeSpeedLines(kit, sled, { n: 18, spread: 3.4, reach: 9 });
    if (lines && lines.mesh) trackMeshTree(lines.mesh);

    cam = new THREE.PerspectiveCamera(58, 1194 / 834, 0.1, 1300);
  }

  function trackTexFn(t) { return trackTex(t); }

  function poseAt(zz, side) {
    const x = centerX(zz) + side * LANE;
    const y = trackY(zz);
    const yaw = trailYaw(zz);
    const pitch = slopePitch(zz);
    const bank = bankRoll(zz);
    return { x: x, y: y, z: zz, yaw: yaw, pitch: pitch, bank: bank };
  }

  function emitSpray(px, py, pz, yaw, intensity) {
    if (!sprayMesh || intensity <= 0.05) return;
    let placed = 0;
    const want = intensity > 1.2 ? 3 : 2;
    for (let i = 0; i < sprayState.length && placed < want; i++) {
      const st = sprayState[i];
      if (st.life > 0) continue;
      const side = placed % 2 === 0 ? -0.62 : 0.62;
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      const rx = fz;
      const rz = -fx;
      st.life = 0.42;
      st.max = 0.42;
      st.x = px + rx * side - fx * 1.4;
      st.y = py + 0.25;
      st.z = pz + rz * side - fz * 1.4;
      st.vx = rx * side * (1.8 + Math.random() * 1.5) - fx * 2.2;
      st.vy = 2.0 + Math.random() * 1.8 * intensity;
      st.vz = rz * side * (1.8 + Math.random() * 1.5) - fz * 2.2;
      st.s = 0.55 + Math.random() * 0.55 * intensity;
      placed++;
    }
  }

  function triggerConfetti() {
    if (!confettiMesh) return;
    confettiOn = true;
    const cx = centerX(z);
    const cy = trackY(z) + 4.5;
    confettiState.forEach((c, i) => {
      c.x = cx + (Math.random() - 0.5) * 10;
      c.y = cy + Math.random() * 3;
      c.z = z + 4 + (Math.random() - 0.5) * 6;
      c.vx = (Math.random() - 0.5) * 8;
      c.vy = 6 + Math.random() * 9;
      c.vz = (Math.random() - 0.5) * 8;
      c.r = i * 0.3;
    });
  }

  function stepArcade(dt, quiet) {
    simTime += dt;
    // Boost pads
    BOOST_PADS.forEach((bp, i) => {
      if (lastBoost === i) return;
      if (Math.abs(z - bp.z) < 4.5 && Math.abs(lat - bp.lane) < 0.52) {
        lastBoost = i;
        boostUntil = simTime + 1.8;
        speed = Math.max(speed, BOOST * 1.06);
        if (!quiet) emitSpray(centerX(z) + lat * LANE, trackY(z), z, trailYaw(z), 1.8);
      }
    });
    // Snow-ramp jumps
    RAMPS.forEach((rp, i) => {
      if (lastRamp === i) return;
      if (Math.abs(z - rp.z) < 3.6 && Math.abs(lat - rp.lane) < 0.55 && airY <= 0.1) {
        lastRamp = i;
        airV = 9.4;
      }
    });
    // Soft snowdrifts / fallen logs (playful bounce, never punitive)
    DRIFTS.forEach((dr, i) => {
      if (lastDrift === i) return;
      if (Math.abs(z - dr.z) < 2.2 && Math.abs(lat - dr.lane) < 0.42 && airY < 0.9) {
        lastDrift = i;
        bounceUntil = simTime + 0.5;
        if (airY <= 0.05) airV = 4.6;
        playSfx("hit");
        if (!quiet) emitSpray(centerX(z) + lat * LANE, trackY(z), z, trailYaw(z), 1.6);
      }
    });
    // Airtime gravity + landing squash puff
    if (airY > 0 || airV > 0) {
      airY += airV * dt;
      airV -= 22.0 * dt;
      if (airY <= 0) {
        airY = 0;
        airV = 0;
        squash = quiet ? 0 : 1.0;
        if (!quiet) emitSpray(centerX(z) + lat * LANE, trackY(z), z, trailYaw(z), 1.9);
      }
    }
    squash = Math.max(0, squash - dt * 4.5);

    // Coin pickups & spin
    let dirtyCoins = false;
    coins.forEach((co, i) => {
      if (co.got) return;
      if (Math.abs(z - co.z) < 2.8 && Math.abs(lat - co.lat) < 0.52 && airY < 2.8) {
        co.got = true;
        coinsGot++;
        playSfx("coin");
        dirtyCoins = true;
        dummyObj.position.set(0, -999, 0);
        dummyObj.updateMatrix();
        coinMesh.setMatrixAt(i, dummyObj.matrix);
        return;
      }
      if (!quiet && coinMesh && Math.abs(co.z - z) < 160) {
        dirtyCoins = true;
        dummyObj.position.set(co.x, co.y + Math.sin(simTime * 3.2 + i) * 0.22, co.z);
        dummyObj.rotation.set(0, simTime * 2.8 + i * 0.45, 0);
        dummyObj.scale.set(1, 1, 1);
        dummyObj.updateMatrix();
        coinMesh.setMatrixAt(i, dummyObj.matrix);
      }
    });
    if (dirtyCoins && coinMesh) coinMesh.instanceMatrix.needsUpdate = true;

    // Animated environment shaders / puffs
    if (!quiet) {
      if (riverMat && riverMat.uniforms && riverMat.uniforms.uTime) riverMat.uniforms.uTime.value = simTime;
      if (cloudGrp) cloudGrp.position.x = Math.sin(simTime * 0.04) * 14;
      smokePuffs.forEach((sp) => {
        const u = (simTime * 0.28 + sp.userData.phase) % 1;
        sp.position.set(sp.userData.baseX + u * 2.4, sp.userData.baseY + u * 7.5, sp.userData.baseZ - u * 1.4);
        sp.scale.setScalar(0.65 + u * 1.15);
      });
      // Snow spray update
      const p = poseAt(z, lat);
      const steerAbs = Math.abs((keys.KeyS || keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0));
      if (running && airY < 0.15) emitSpray(p.x, p.y, p.z, p.yaw, 0.55 + steerAbs * 0.75 + (simTime < boostUntil ? 0.65 : 0));
      if (sprayMesh) {
        sprayState.forEach((st, i) => {
          if (st.life <= 0) {
            dummyObj.position.set(0, -999, 0);
            dummyObj.updateMatrix();
            sprayMesh.setMatrixAt(i, dummyObj.matrix);
            return;
          }
          st.life -= dt;
          st.x += st.vx * dt;
          st.y += st.vy * dt;
          st.z += st.vz * dt;
          st.vy -= 5.2 * dt;
          const k = Math.max(0.05, st.life / st.max);
          dummyObj.position.set(st.x, st.y, st.z);
          dummyObj.rotation.set(st.life * 3, st.life * 2, 0);
          dummyObj.scale.setScalar(st.s * k);
          dummyObj.updateMatrix();
          sprayMesh.setMatrixAt(i, dummyObj.matrix);
        });
        sprayMesh.instanceMatrix.needsUpdate = true;
      }
      // Finish confetti update
      if (confettiOn && confettiMesh) {
        confettiState.forEach((c, i) => {
          c.x += c.vx * dt;
          c.y += c.vy * dt;
          c.z += c.vz * dt;
          c.vy -= 8.0 * dt;
          c.r += dt * 5;
          dummyObj.position.set(c.x, c.y, c.z);
          dummyObj.rotation.set(c.r, c.r * 0.7, 0);
          dummyObj.scale.setScalar(1);
          dummyObj.updateMatrix();
          confettiMesh.setMatrixAt(i, dummyObj.matrix);
        });
        confettiMesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  function aim(dt, boosting) {
    const p = poseAt(z, lat);
    const k = Math.max(0, Math.min(1, speed / BOOST));
    const quiet = isReducedMotion() || !!window.__videoPause;
    if (running) stepArcade(dt, quiet);
    const startFrame = z < 44 ? (1 - Math.max(0, z) / 44) : 0;
    const pose = Feel.chasePose({
      x: 0, y: p.y + 0.4 + airY * 0.5, speed: speed, top: BOOST,
      behind: 7.8 + 1.8 * k + startFrame * 4.2, height: 3.35 + 0.65 * k + startFrame * 1.45,
      look: 14 + startFrame * 6, lookY: 1.4 + startFrame * 2.2, fov0: 58 + startFrame * 6, fovKick: quiet ? 0 : 9, minY: p.y + 2.2
    });
    const fx = Math.sin(p.yaw);
    const fz = Math.cos(p.yaw);
    const rx = fz;
    const rz = -fx;
    scratch.x = p.x + rx * pose.x + fx * pose.z;
    scratch.y = pose.y + (quiet ? 0 : Math.max(0, trackY(z - 7.5) - p.y) * 0.45);
    scratch.z = p.z + rz * pose.x + fz * pose.z;
    const a = 1 - Math.exp(-8 * dt);
    cam.position.x += (scratch.x - cam.position.x) * a;
    cam.position.y += (scratch.y - cam.position.y) * a;
    cam.position.z += (scratch.z - cam.position.z) * a;
    cam.fov += (pose.fov - cam.fov) * a;
    const lookZ = z + pose.lz;
    cam.lookAt(centerX(lookZ) + lat * LANE * 0.55, trackY(lookZ) + 1.55, lookZ);
    cam.updateProjectionMatrix();

    const steerDir = (keys.KeyA || keys.ArrowLeft ? -1 : 0) + (keys.KeyS || keys.KeyD || keys.ArrowRight ? 1 : 0);
    let lean = 0;
    if (quiet) {
      roll.x = 0;
      roll.v = 0;
    } else {
      lean = roll.step(dt, Feel.turnRoll(steerDir, k));
    }
    cam.rotateZ(lean * 0.65);

    const airPitch = airY > 0.05 ? -Math.min(0.28, airV * 0.03) : 0;
    const wobble = simTime < bounceUntil && !quiet ? Math.sin(simTime * 36) * 0.12 : 0;
    sled.position.set(p.x, p.y + 0.16 + airY, p.z);
    sled.rotation.set(p.pitch + airPitch, p.yaw, lean + p.bank * 0.55 + wobble);
    const sx = 1.68 * (1 + squash * 0.1);
    const sy = 1.68 * (1 - squash * 0.12);
    sled.scale.set(sx, sy, sx);

    // Animate explorer rider lean & trailing red/gold scarf
    const ud = sled.userData;
    if (ud && ud.rider) {
      ud.rider.rotation.z = quiet ? 0 : -steerDir * 0.18;
    }
    if (ud && ud.scarf) {
      ud.scarf.forEach((seg, i) => {
        if (quiet) {
          seg.rotation.set(0.08, 0, 0);
        } else {
          seg.rotation.x = 0.08 + Math.sin(simTime * (10 + speed * 0.25) - i * 1.1) * (0.09 + i * 0.04);
          seg.rotation.y = -steerDir * (0.08 + i * 0.05) + Math.cos(simTime * 7.5 - i * 0.9) * 0.08;
        }
      });
    }

    if (lines) lines.update(0, 0.7, 0, quiet ? 0 : Math.max(0, Math.min(1, (speed + (boosting ? 6 : 0)) / 22)), z);
    updateRideHud();
  }

  function laneNow() {
    if (lat < -0.34) return 0;
    if (lat > 0.34) return 2;
    return 1;
  }

  function step(dt) {
    if (!running) return;
    const boost = !!(keys.Space || keys.ShiftLeft || keys.ShiftRight);
    const gas = keys.KeyW || keys.ArrowUp || boost;
    const back = keys.KeyZ || keys.ArrowDown;
    let target = gas && !back ? (boost ? BOOST : CRUISE) : back ? 8 : CRUISE * 0.7;
    if (performance.now() < slowUntil) target *= 0.55;
    speed += (target - speed) * (1 - Math.exp(-1.6 * dt));
    const steer = (keys.KeyS || keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    lat += steer * dt * 1.8;
    lat *= Math.pow(0.28, dt);
    lat = Math.max(-1.05, Math.min(1.05, lat));
    z += speed * dt;
    const lane = laneNow();
    gates.forEach((g) => {
      if (Math.abs(z - g.z) < 10 && lane === g.correct) feel.markOk(0.12);
      if (g.hit || z < g.z) return;
      g.hit = true;
      const ok = lane === g.correct || feel.inCoyote();
      if (!ok) {
        slowUntil = performance.now() + 1400;
        hud(g.fact);
        pending = g;
      }
    });
    const next = gates.find((g) => !g.hit && g.z > (pending ? pending.z : 1e9));
    if (pending && !taught && next && z > pending.z + 40 && Math.abs(z - next.z) < 28) {
      taught = true;
      running = false;
      cancelFrame();
      showTeach(pending, () => {
        if (disposed) return;
        running = true;
        pending = null;
        taught = false;
        last = performance.now();
        scheduleFrame();
      });
    }
    aim(dt, boost);
    if (!card) hud(pending && performance.now() < slowUntil ? pending.fact : "");
    if (z >= LEN) finish();
  }

  function showTeach(g, done) {
    const visual = `<div class="v82-lanes"><i class="${g.correct === 2 ? "on" : ""}">left</i><i class="${g.correct === 1 ? "on" : ""}">middle</i><i class="${g.correct === 0 ? "on" : ""}">right</i></div>`;
    const answer = g.choices[g.a != null ? g.a : g.order[g.correct]];
    showCard(`<h2>Let's learn it</h2><p>${g.q}</p>${visual}<p><b>${answer}.</b> ${g.fact}</p><button class="go" data-go="1">Practice question <span class="v82-chip">Practice · 0 coins</span></button>`, () => {
      showCard(`<h2>Practice · 0 coins</h2><p>${PRACTICE.q}</p>${PRACTICE.choices.map((c, i) => `<button data-i="${i}">${c}</button>`).join("")}`, (b) => {
        const i = Number(b.dataset.i);
        if (!Number.isFinite(i)) return;
        if (i === PRACTICE.a) {
          closeCard();
          done();
        } else hud("Try the guide again. This one pays 0.");
      });
    });
  }

  function award() {
    const b = bag(CA);
    let gain = 0;
    if (!b.sledPaid) {
      gain = entryPractice ? 10 : 20;
      const s = CA.state();
      s.score = Math.max(0, Math.floor(Number(s.score) || 0)) + gain;
      b.sledPaid = 1;
      if (CA.save) CA.save();
      if (CA.renderHUD) CA.renderHUD();
    }
    hud(gain ? `Fort Clatsop! +${gain} coins · ${coinsGot} trail coins` : `Fort Clatsop! ${coinsGot} trail coins collected`);
  }

  function finish() {
    running = false;
    cancelFrame();
    phase = "done";
    playSfx("right");
    if (!isReducedMotion() && !window.__videoPause) triggerConfetti();
    const after = () => {
      award();
      clearStopTimer();
      stopTimer = setTimeout(() => {
        stopTimer = null;
        stop();
      }, 1800);
    };
    if (pending) showTeach(pending, after);
    else after();
  }

  function askEntry() {
    phase = "gate";
    const item = entryLeft[0];
    if (!item) return beginRide();
    const n = ENTRY.length - entryLeft.length + 1;
    showCard(`<h2>Lewis &amp; Clark · ${n} / ${ENTRY.length}</h2><p>${item.q}</p>${item.choices.map((c, i) => `<button data-i="${i}">${c}</button>`).join("")}`, (b) => {
      const i = Number(b.dataset.i);
      if (!Number.isFinite(i)) return;
      if (i === item.a) {
        playSfx("right");
        entryLeft.shift();
        askEntry();
        return;
      }
      playSfx("wrong");
      entryPractice = true;
      showCard(`<h2>Let's learn it</h2><p>${item.fact}</p><p>${item.why}</p><div class="v82-lanes"><i>left</i><i class="on">the fact</i><i>right</i></div><button class="go">Practice question <span class="v82-chip">Practice · 0 coins</span></button>`, () => {
        showCard(`<h2>Practice · 0 coins</h2><p>${PRACTICE.q}</p>${PRACTICE.choices.map((c, j) => `<button data-i="${j}">${c}</button>`).join("")}`, (btn) => {
          if (Number(btn.dataset.i) !== PRACTICE.a) return;
          entryLeft.shift();
          askEntry();
        });
      });
    });
  }

  function resetRunState() {
    z = 12;
    lat = 0;
    speed = CRUISE;
    slowUntil = 0;
    simTime = 0;
    boostUntil = 0;
    bounceUntil = 0;
    airY = 0;
    airV = 0;
    squash = 0;
    coinsGot = 0;
    lastRamp = -1;
    lastBoost = -1;
    lastDrift = -1;
    confettiOn = false;
    pending = null;
    taught = false;
    coins.forEach((co, i) => {
      co.got = false;
      if (coinMesh) {
        dummyObj.position.set(co.x, co.y, co.z);
        dummyObj.rotation.set(0, i * 0.4, 0);
        dummyObj.scale.set(1, 1, 1);
        dummyObj.updateMatrix();
        coinMesh.setMatrixAt(i, dummyObj.matrix);
      }
    });
    if (coinMesh) coinMesh.instanceMatrix.needsUpdate = true;
  }

  function beginRide() {
    buildWorld();
    ensureHud();
    closeCard();
    phase = "ride";
    running = true;
    resetRunState();
    last = performance.now();
    window.__v82Ride = 1;
    window.__MG_OPEN = 1;
    document.body.classList.add("v82-riding");
    if (hudEl) hudEl.classList.add("on");
    cam.position.set(centerX(8), trackY(8) + 5.8, -5.5);
    aim(0.016, false);
    hud("A left · S / D right · W gas · Space boost");
    scheduleFrame();
  }

  function stop() {
    clearStopTimer();
    cancelFrame();
    running = false;
    phase = "idle";
    window.__v82Ride = 0;
    window.__MG_OPEN = 0;
    if (typeof document !== "undefined" && document.body) document.body.classList.remove("v82-riding");
    if (hudEl) hudEl.classList.remove("on");
    if (qBannerEl) qBannerEl.classList.remove("on");
    closeCard();
    hud("");
    entryLeft = ENTRY.slice();
    if (gates.length) gates.forEach((g) => { g.hit = false; });
  }

  function onKey(e) {
    const go = e.type === "keydown";
    if (e.code in keys || /KeyW|KeyZ|KeyA|KeyS|KeyD|Arrow|Space|Shift/.test(e.code)) keys[e.code] = go;
    if (!running && phase !== "gate") return;
    if (/KeyW|KeyZ|KeyA|KeyS|KeyD|Arrow|Space|Shift/.test(e.code)) e.preventDefault();
  }

  function onVisibilityChange() {
    if (typeof document === "undefined") return;
    if (document.hidden) {
      cancelFrame();
    } else if (running && !disposed) {
      last = performance.now();
      scheduleFrame();
    }
  }

  function attachListeners() {
    if (listenersOn || typeof document === "undefined") return;
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("keyup", onKey, true);
    document.addEventListener("visibilitychange", onVisibilityChange);
    listenersOn = true;
  }
  function detachListeners() {
    if (!listenersOn || typeof document === "undefined") return;
    document.removeEventListener("keydown", onKey, true);
    document.removeEventListener("keyup", onKey, true);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    listenersOn = false;
  }
  attachListeners();

  function frame() {
    rafId = null;
    if (disposed || !running || !scene || !cam) return;
    if (typeof document !== "undefined" && document.hidden) return;
    if (window.__videoPause) {
      last = performance.now();
      scheduleFrame();
      return;
    }
    const now = performance.now();
    const dt = Math.max(0.001, Math.min(0.05, (now - last) / 1000));
    last = now;
    step(dt);
    if (running && CA.renderer) CA.renderer.render(scene, cam);
    if (running) scheduleFrame();
  }

  function start() {
    // Allow safe rebuild-on-reenter after dispose()
    if (disposed) {
      disposed = false;
      attachListeners();
    }
    if (phase === "ride" || phase === "gate") return { ok: false, reason: "open" };
    clearStopTimer();
    ensureCss();
    ensureHud();
    buildWorld();
    document.body.classList.add("v82-riding");
    entryLeft = ENTRY.slice();
    entryPractice = false;
    pending = null;
    gates.forEach((g) => { g.hit = false; });
    askEntry();
    return { ok: true, questions: ENTRY.length, pay: bag(CA).sledPaid ? 0 : 20 };
  }

  function prepare() {
    if (disposed) {
      disposed = false;
      attachListeners();
    }
    if (!scene) buildWorld();
    return !!scene;
  }

  function render() {
    if (!scene || !cam || !CA.renderer) return false;
    const w = window.innerWidth || 1194;
    const h = window.innerHeight || 834;
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    aim(0.016, false);
    CA.renderer.render(scene, cam);
    return true;
  }

  function setPreview(opts) {
    if (!scene || !cam || !sled) buildWorld();
    const o = opts || {};
    if (o.z != null) z = o.z;
    if (o.lat != null) lat = o.lat;
    if (o.speed != null) speed = o.speed;
    const p = poseAt(z, lat);
    sled.position.set(p.x, p.y + 0.16, p.z);
    sled.rotation.set(p.pitch, p.yaw, p.bank * 0.55);
    if (o.showHud) {
      ensureHud();
      document.body.classList.add("v82-riding");
      if (hudEl) hudEl.classList.add("on");
      updateRideHud();
    }
    if (o.qText && qBannerEl) {
      qBannerEl.textContent = o.qText;
      qBannerEl.classList.add("on");
    }
    if (o.camPos) cam.position.set(o.camPos[0], o.camPos[1], o.camPos[2]);
    else cam.position.set(p.x - Math.sin(p.yaw) * 9.5, p.y + 4.3, p.z - Math.cos(p.yaw) * 9.5);
    if (o.lookAt) cam.lookAt(o.lookAt[0], o.lookAt[1], o.lookAt[2]);
    else {
      const lz = z + 26;
      cam.lookAt(centerX(lz) + lat * LANE * 0.35, trackY(lz) + 2.2, lz);
    }
    cam.fov = o.fov || 58;
    cam.updateProjectionMatrix();
    if (CA.renderer) CA.renderer.render(scene, cam);
    return {
      sledPos: [p.x, p.y + 0.16, p.z],
      camPos: [cam.position.x, cam.position.y, cam.position.z],
      yaw: p.yaw,
      pitch: p.pitch
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    stop();
    detachListeners();
    ["v82-sled", "v82-hud", "v82-qbanner", "v82-sled-style"].forEach((id) => {
      const el = document.getElementById(id);
      if (el && el.parentNode) el.parentNode.removeChild(el);
    });
    hudEl = null;
    hudRefs = null;
    qBannerEl = null;
    const seen = new Set();
    const drop = (r) => {
      if (!r || seen.has(r) || typeof r.dispose !== "function") return;
      seen.add(r);
      r.dispose();
    };
    if (archRef && archRef.userData && typeof archRef.userData.dispose === "function") {
      archRef.userData.dispose();
    }
    archRef = null;
    ownedTextures.forEach(drop);
    ownedMats.forEach(drop);
    ownedGeos.forEach(drop);
    ownedTextures.length = 0;
    ownedMats.length = 0;
    ownedGeos.length = 0;
    ownedTexSet.clear();
    ownedGeoSet.clear();
    ownedMatSet.clear();
    gates = [];
    gateObjs = [];
    coins.length = 0;
    smokePuffs = [];
    sprayState.length = 0;
    confettiState.length = 0;
    scene = null;
    cam = null;
    sled = null;
    lines = null;
    riverMat = null;
    cloudGrp = null;
    sprayMesh = null;
    coinMesh = null;
    confettiMesh = null;
  }

  return {
    start, stop, dispose, makeToboggan, prepare, render, setPreview,
    world: () => scene,
    on: () => running || phase === "gate",
    phase: () => phase,
    track: (zz) => ({ x: centerX(zz), y: trackY(zz), yaw: trailYaw(zz), pitch: slopePitch(zz) }),
    gates: () => gates.map((g, i) => ({ z: g.z, correct: g.correct, hit: g.hit, q: g.q, obj: gateObjs[i] || null })),
    state: () => ({ z: z, lat: lat, speed: speed, phase: phase, coins: coinsGot, airY: airY })
  };
}
