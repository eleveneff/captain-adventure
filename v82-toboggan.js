// Lewis & Clark toboggan. Kit ride pieces plus a port of ABRPG makeToboggan.
// A wrong lane only slows the sled. Teach-it and a practice question run before coins.
import * as Feel from "./vendor/game-kit/minigame/feel.js";
import * as Ride from "./vendor/game-kit/minigame/ride.js";
import * as Clutter from "./vendor/game-kit/minigame/clutter.js";
import { buildGatewayArch } from "./v82-arch.js";

const LEN = 1150;
const CRUISE = 18;
const BOOST = 28;
const LANE = 4.2;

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
function centerX(z) {
  return Math.sin(z * 0.0075) * 14 + Math.sin(z * 0.019) * 5;
}

export function makeToboggan(THREE) {
  const wood = "#c9a46a";
  const dark = "#8a6238";
  const g = [];
  for (let i = 0; i < 4; i++) g.push(Clutter.P(new THREE.BoxGeometry(0.2, 0.04, 2.0), i % 2 ? wood : "#d4b07a", -0.3 + i * 0.2, 0.05, 0));
  for (const s of [-1, 1]) g.push(Clutter.P(new THREE.BoxGeometry(0.04, 0.12, 1.9), dark, s * 0.42, 0.13, -0.02));
  g.push(Clutter.P(new THREE.BoxGeometry(0.9, 0.05, 0.05), dark, 0, 0.1, -0.5));
  g.push(Clutter.P(new THREE.BoxGeometry(0.9, 0.05, 0.05), dark, 0, 0.1, 0.4));
  const curl = new THREE.TorusGeometry(0.34, 0.04, 5, 8, Math.PI * 0.55);
  curl.rotateY(Math.PI / 2);
  g.push(Clutter.P(curl, wood, 0, 0.36, 1.02, 0, 0, 0, 1, 1, 1.5));
  g.push(Clutter.P(new THREE.BoxGeometry(0.84, 0.05, 0.18), wood, 0, 0.06, 0.98));
  g.push(Clutter.P(new THREE.BoxGeometry(0.6, 0.3, 0.8), "#5a3a22", 0, 0.3, -0.25));
  g.push(Clutter.P(new THREE.BoxGeometry(0.64, 0.04, 0.06), "#c8b088", 0, 0.46, -0.25));
  const grp = new THREE.Group();
  const hull = new THREE.Mesh(Clutter.M(g), new THREE.MeshLambertMaterial({ vertexColors: true }));
  hull.castShadow = true;
  hull.name = "v82-sled-hull";
  grp.add(hull);
  const rope = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.012, 4, 10), new THREE.MeshLambertMaterial({ color: 0x6b4a2a }));
  rope.rotation.x = Math.PI / 2.4;
  rope.position.set(0, 0.52, 1.3);
  grp.add(rope);
  grp.scale.setScalar(1.7);
  return grp;
}

function ribbon(THREE, z0, z1) {
  const parts = [];
  const steps = 80;
  for (let i = 0; i < steps; i++) {
    const a = z0 + (z1 - z0) * (i / steps);
    const b = z0 + (z1 - z0) * ((i + 1) / steps);
    const ax = centerX(a);
    const bx = centerX(b);
    const geo = new THREE.BoxGeometry(15, 0.2, (z1 - z0) / steps + 0.4);
    parts.push(Clutter.P(geo, i % 7 === 0 ? "#e7eef4" : "#f4f7fb", (ax + bx) / 2, 0, (a + b) / 2));
  }
  return new THREE.Mesh(Clutter.M(parts), new THREE.MeshLambertMaterial({ vertexColors: true }));
}

function prop(THREE, kind, x, z) {
  const g = [];
  if (kind === "boat") {
    g.push(Clutter.P(new THREE.BoxGeometry(1.2, 0.35, 3.4), "#8d5a2b", 0, 0.35, 0));
    g.push(Clutter.P(new THREE.BoxGeometry(1.35, 0.18, 3.6), "#6d4c2f", 0, 0.52, 0));
    g.push(Clutter.P(new THREE.CylinderGeometry(0.06, 0.08, 2.2, 6), "#5d4037", 0, 1.5, -0.4));
  } else if (kind === "lodge") {
    g.push(Clutter.P(new THREE.CylinderGeometry(1.3, 1.5, 1.1, 8), "#a1887f", 0, 0.55, 0));
    g.push(Clutter.P(new THREE.ConeGeometry(1.7, 1.1, 8), "#6d4c41", 0, 1.5, 0));
  } else if (kind === "buffalo") {
    g.push(Clutter.P(new THREE.SphereGeometry(0.7, 8, 6), "#6d5344", 0, 0.7, 0, 0, 0, 0, 1.5, 0.9, 0.8));
    g.push(Clutter.P(new THREE.SphereGeometry(0.38, 8, 6), "#5d4638", 0, 1.05, 0.7));
  } else if (kind === "fort") {
    g.push(Clutter.P(new THREE.BoxGeometry(6, 1.3, 0.25), "#8d6e63", 0, 0.7, 0));
    g.push(Clutter.P(new THREE.BoxGeometry(0.25, 1.6, 4), "#8d6e63", -2.8, 0.8, 1.2));
    g.push(Clutter.P(new THREE.BoxGeometry(0.25, 1.6, 4), "#8d6e63", 2.8, 0.8, 1.2));
    g.push(Clutter.P(new THREE.BoxGeometry(2.2, 0.3, 2.2), "#6d4c41", 0, 1.5, 1.4));
  }
  const mesh = new THREE.Mesh(Clutter.M(g), new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.position.set(x, 0.12, z);
  return mesh;
}

function labelTex(THREE, text) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 96;
  const g = c.getContext("2d");
  g.fillStyle = "#14336b";
  g.fillRect(0, 0, 256, 96);
  g.strokeStyle = "#ffc83d";
  g.lineWidth = 8;
  g.strokeRect(6, 6, 244, 84);
  g.fillStyle = "#fff8e6";
  g.font = "700 28px Trebuchet MS, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 128, 48);
  const tex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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
  let disposed = false;
  const ownedGeos = [];
  const ownedMats = [];
  const ownedTextures = [];
  let gates = [];
  let pending = null;
  let taught = false;
  let entryPractice = false;
  let card = null;
  let entryLeft = ENTRY.slice();
  let phase = "idle";
  const keys = {};
  const scratch = { x: 0, y: 0, z: 0 };

  function isReducedMotion() {
    if (REDUCED_MOTION_MQ && REDUCED_MOTION_MQ.matches) return true;
    if (typeof window !== "undefined" && window.CAReduceMotion) return true;
    const s = CA && CA.state ? CA.state() : null;
    return !!(s && s.reduceMotion);
  }
  function trackMeshTree(obj) {
    if (!obj || typeof obj.traverse !== "function") return obj;
    obj.traverse((o) => {
      if (o.geometry) ownedGeos.push(o.geometry);
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      mats.forEach((m) => {
        if (!m) return;
        ownedMats.push(m);
        if (m.map && m.map.isCanvasTexture) ownedTextures.push(m.map);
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
    rafId = requestAnimationFrame(frame);
  }

  function rndBag() {
    const b = bag(CA);
    b.sledSeed = b.sledSeed || ((Math.random() * 1e9) >>> 0);
    let s = b.sledSeed;
    return function rnd() {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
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
    s.textContent = "#v82-sled{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:28;background:#10234dd0;color:#fff;border:3px solid #ffc83d;border-radius:14px;padding:8px 14px;font:800 18px Trebuchet MS,sans-serif;pointer-events:none;max-width:92vw;text-align:center}#v82-gate{position:fixed;inset:0;z-index:40;background:rgba(8,16,32,.45);display:flex;align-items:flex-end;justify-content:center;padding:12px}#v82-gate .card{width:min(640px,100%);background:#fff;border:4px solid #12306a;border-radius:18px;padding:14px 16px 12px;font:700 18px/1.35 Trebuchet MS,sans-serif;color:#10243f}#v82-gate h2{margin:0 0 8px;font-size:26px;color:#12306a}#v82-gate button{display:block;width:100%;min-height:72px;margin:8px 0;padding:10px 14px;border-radius:14px;border:3px solid #12306a;background:#fff;color:#10243f;font:800 20px/1.25 Trebuchet MS,sans-serif;text-align:left}#v82-gate button.go{background:#12306a;color:#fff;text-align:center}.v82-lanes{display:flex;gap:8px;margin:8px 0}.v82-lanes i{flex:1;height:36px;border-radius:8px;background:#d9e4f5;display:flex;align-items:center;justify-content:center;font-size:14px}.v82-lanes i.on{background:#ffc83d}";
    document.head.appendChild(s);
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

  function buildWorld() {
    if (scene) return;
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xc5dff6);
    scene.fog = new THREE.Fog(0xc5dff6, 220, 680);
    if (hooks && hooks.env) hooks.env.apply(scene);
    const sun = new THREE.DirectionalLight(0xfff4e0, 1.15);
    sun.position.set(30, 50, 20);
    scene.add(sun);
    scene.add(new THREE.HemisphereLight(0xd7ecff, 0xc4b79a, 0.7));
    const snow = trackMeshTree(ribbon(THREE, -20, LEN + 40));
    snow.name = "v82-sled-snow";
    scene.add(snow);
    const arch = buildGatewayArch(THREE, null, { span: 26, height: 26 });
    archRef = arch;
    arch.position.set(centerX(36), 0, 36);
    scene.add(arch);
    scene.add(trackMeshTree(prop(THREE, "boat", centerX(180) + 8, 180)));
    const herd = new THREE.Group();
    [-6, -2, 2].forEach((x, i) => {
      const b = prop(THREE, "buffalo", 0, 0);
      b.position.set(centerX(430) + x, 0.12, 420 + i * 6);
      herd.add(b);
    });
    scene.add(trackMeshTree(herd));
    [-8, 8].forEach((x, i) => scene.add(trackMeshTree(prop(THREE, "lodge", centerX(460) + x, 455 + i * 4))));
    const falls = trackMeshTree(new THREE.Mesh(new THREE.BoxGeometry(10, 3.2, 1.2), new THREE.MeshLambertMaterial({ color: 0x7eb6d6 })));
    falls.position.set(centerX(740), 1.6, 740);
    scene.add(falls);
    const fort = trackMeshTree(prop(THREE, "fort", centerX(1120), 1120));
    scene.add(fort);
    const tuft = Clutter.tuftGeo("#d5e2ea", "#f7fbff", 0.5);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    ownedGeos.push(tuft);
    ownedMats.push(mat);
    let seed = 99;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    Clutter.scatter(scene, mat, {
      geo: tuft, n: 40, box: [-18, 18, 40, LEN], rnd,
      ok: (x, z) => Math.abs(x - centerX(z)) > 8,
      y: 0.15, scale: [0.8, 1.4]
    });
    buildGates();
    gates.forEach((g) => {
      const grp = new THREE.Group();
      grp.position.set(centerX(g.z), 0, g.z);
      for (let lane = 0; lane < 3; lane++) {
        const choice = g.choices[g.order[lane]];
        const tex = labelTex(THREE, choice);
        ownedTextures.push(tex);
        const sign = trackMeshTree(new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.15), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })));
        sign.position.set((lane - 1) * LANE, 2.3, 0);
        grp.add(sign);
        const post = trackMeshTree(new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), new THREE.MeshLambertMaterial({ color: 0x6d4c41 })));
        post.position.set((lane - 1) * LANE, 1.1, 0);
        grp.add(post);
      }
      scene.add(grp);
    });
    sled = trackMeshTree(makeToboggan(THREE));
    sled.position.set(centerX(12), 0.15, 12);
    scene.add(sled);
    const kit = { basic: (o) => new THREE.MeshBasicMaterial(o), puff() {} };
    lines = Ride.makeSpeedLines(kit, sled, { n: 18, spread: 3.2, reach: 8 });
    if (lines && lines.mesh) trackMeshTree(lines.mesh);
    cam = new THREE.PerspectiveCamera(56, 1194 / 834, 0.1, 800);
  }

  function poseAt(zz, side) {
    const x = centerX(zz) + side * LANE;
    const ahead = centerX(zz + 6);
    const yaw = Math.atan2(ahead - centerX(zz), 6);
    return { x: x, z: zz, yaw: yaw };
  }

  function aim(dt, boosting) {
    const p = poseAt(z, lat);
    const k = Math.max(0, Math.min(1, speed / BOOST));
    const quiet = isReducedMotion() || !!window.__videoPause;
    const pose = Feel.chasePose({
      x: 0, y: 0.4, speed: speed, top: BOOST,
      behind: 7.5 + 1.5 * k, height: 3.2 + 0.6 * k,
      look: 8, lookY: 1.2, fov0: 56, fovKick: quiet ? 0 : 9, minY: 2.2
    });
    const fx = Math.sin(p.yaw);
    const fz = Math.cos(p.yaw);
    const rx = fz;
    const rz = -fx;
    scratch.x = p.x + rx * pose.x + fx * pose.z;
    scratch.y = pose.y;
    scratch.z = p.z + rz * pose.x + fz * pose.z;
    const a = 1 - Math.exp(-8 * dt);
    cam.position.x += (scratch.x - cam.position.x) * a;
    cam.position.y += (scratch.y - cam.position.y) * a;
    cam.position.z += (scratch.z - cam.position.z) * a;
    cam.fov += (pose.fov - cam.fov) * a;
    cam.lookAt(p.x + fx * pose.lz, 1.2, p.z + fz * pose.lz);
    cam.updateProjectionMatrix();
    let lean = 0;
    if (quiet) {
      roll.x = 0;
      roll.v = 0;
    } else {
      lean = roll.step(dt, Feel.turnRoll((keys.KeyA || keys.ArrowLeft ? -1 : 0) + (keys.KeyS || keys.KeyD || keys.ArrowRight ? 1 : 0), k));
    }
    cam.rotateZ(lean);
    sled.position.set(p.x, 0.15, p.z);
    sled.rotation.set(0, p.yaw, lean);
    if (lines) lines.update(0, 0.6, 0, quiet ? 0 : Math.max(0, Math.min(1, speed / 22)), z);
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
    if (!card) hud(pending && performance.now() < slowUntil ? pending.fact : "Lewis & Clark  " + Math.round(speed) + "  ·  " + Math.round(z) + " / " + LEN);
    if (z >= LEN) finish();
  }

  function showTeach(g, done) {
    const visual = `<div class="v82-lanes"><i class="${g.correct === 0 ? "on" : ""}">left</i><i class="${g.correct === 1 ? "on" : ""}">middle</i><i class="${g.correct === 2 ? "on" : ""}">right</i></div>`;
    const answer = g.choices[g.a != null ? g.a : g.order[g.correct]];
    showCard(`<h2>Let's learn it</h2><p>${g.q}</p>${visual}<p><b>${answer}.</b> ${g.fact}</p><p>Practice pays 0 coins.</p><button class="go" data-go="1">Practice question</button>`, () => {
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
    hud(gain ? "+" + gain + " coins" : "You already finished this run, so it did not pay again.");
  }

  function finish() {
    running = false;
    cancelFrame();
    phase = "done";
    const after = () => {
      award();
      clearStopTimer();
      stopTimer = setTimeout(() => {
        stopTimer = null;
        stop();
      }, 1600);
    };
    if (pending) showTeach(pending, after);
    else after();
  }

  function askEntry() {
    phase = "gate";
    const item = entryLeft[0];
    if (!item) return beginRide();
    const n = ENTRY.length - entryLeft.length + 1;
    showCard(`<h2>Lewis & Clark · ${n} / ${ENTRY.length}</h2><p>${item.q}</p>${item.choices.map((c, i) => `<button data-i="${i}">${c}</button>`).join("")}`, (b) => {
      const i = Number(b.dataset.i);
      if (!Number.isFinite(i)) return;
      if (i === item.a) {
        entryLeft.shift();
        askEntry();
        return;
      }
      entryPractice = true;
      showCard(`<h2>Let's learn it</h2><p>${item.fact}</p><p>${item.why}</p><div class="v82-lanes"><i></i><i class="on">the fact</i><i></i></div><button class="go">Practice question</button>`, () => {
        showCard(`<h2>Practice · 0 coins</h2><p>${PRACTICE.q}</p>${PRACTICE.choices.map((c, j) => `<button data-i="${j}">${c}</button>`).join("")}`, (btn) => {
          if (Number(btn.dataset.i) !== PRACTICE.a) return;
          entryLeft.shift();
          askEntry();
        });
      });
    });
  }

  function beginRide() {
    buildWorld();
    closeCard();
    phase = "ride";
    running = true;
    z = 12;
    lat = 0;
    speed = CRUISE;
    pending = null;
    last = performance.now();
    window.__v82Ride = 1;
    window.__MG_OPEN = 1;
    cam.position.set(centerX(12) , 4, 2);
    aim(0.016, false);
    hud("W gas · A left · S / D right · Space boost");
    scheduleFrame();
  }

  function stop() {
    clearStopTimer();
    cancelFrame();
    running = false;
    phase = "idle";
    window.__v82Ride = 0;
    window.__MG_OPEN = 0;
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
  document.addEventListener("keydown", onKey, true);
  document.addEventListener("keyup", onKey, true);

  function frame() {
    rafId = null;
    if (disposed || !running || !scene || !cam) return;
    if (typeof document !== "undefined" && document.hidden) {
      last = performance.now();
      scheduleFrame();
      return;
    }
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
    if (disposed) return { ok: false, reason: "disposed" };
    if (phase === "ride" || phase === "gate") return { ok: false, reason: "open" };
    clearStopTimer();
    ensureCss();
    buildWorld();
    entryLeft = ENTRY.slice();
    entryPractice = false;
    pending = null;
    gates.forEach((g) => { g.hit = false; });
    askEntry();
    return { ok: true, questions: ENTRY.length, pay: bag(CA).sledPaid ? 0 : 20 };
  }

  function prepare() {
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

  function dispose() {
    if (disposed) return;
    disposed = true;
    stop();
    document.removeEventListener("keydown", onKey, true);
    document.removeEventListener("keyup", onKey, true);
    const el = document.getElementById("v82-sled");
    if (el && el.parentNode) el.parentNode.removeChild(el);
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
    gates = [];
    scene = null;
    cam = null;
    sled = null;
    lines = null;
  }

  return {
    start, stop, dispose, makeToboggan, prepare, render,
    world: () => scene,
    on: () => running || phase === "gate",
    phase: () => phase,
    gates: () => gates.map((g) => ({ z: g.z, correct: g.correct, hit: g.hit })),
    state: () => ({ z: z, lat: lat, speed: speed, phase: phase })
  };
}
