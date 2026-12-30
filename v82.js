// Captain Adventure 8.2. Kit chase, spring, and speed lines. No second copy of those.
import * as Feel from "./vendor/game-kit/minigame/feel.js";
import * as Ride from "./vendor/game-kit/minigame/ride.js";
import { jitterInst } from "./vendor/game-kit/scene/inst-jitter.js";
import { makeSkyEnv } from "./vendor/game-kit/scene/sky-env.js";
import * as Cars from "./v82-cars.js";
import * as Track from "./v82-track.js";
import { buildRushmore } from "./v82-rushmore.js";
import { buildGatewayArch } from "./v82-arch.js";
import { installToboggan } from "./v82-toboggan.js";

const _warnTs = {};
function _warnOnce(tag, err) {
  const now = Date.now();
  if (_warnTs[tag] && now - _warnTs[tag] < 10000) return;
  _warnTs[tag] = now;
  if (typeof console !== "undefined" && console.warn) console.warn(tag, err);
}
const CA = window.CaptainAdventure;
const THREE = window.THREE;
window.CA = CA;
window.CAV82Cars = Cars;
window.CAV82Track = Track;

const camGoal = new THREE.Vector3();
const lookGoal = new THREE.Vector3();
const lookCur = new THREE.Vector3();
let camReady = false;
let sky = null;
let lines = null;
let lineRoot = null;
const rollSpring = Ride.makeSpring(40, 10.5);
const pitchSpring = Ride.makeSpring(40, 10.5);
let lastFrameMs = 0;
let lastRallyMs = 0;
let rushmoreBuilt = null;
let tier = 0;
let highFor = 0;
let baseRatio = 1;
const samples = [];
let sampleAcc = 0;
const stats = { home: null, liberty: null, blueflame: null, rally: null, toboggan: null };

function wait(fn) {
  const t = setInterval(() => {
    if (!window.CaptainAdventure || !window.CaptainAdventure.scene) return;
    clearInterval(t);
    try { fn(window.CaptainAdventure); } catch (err) { console.error(err); }
  }, 200);
}

function chase(cam, pos, yaw, speed, top, o, dt) {
  const k = Math.max(0, Math.min(1, Math.abs(speed) / Math.max(0.01, top)));
  const pose = Feel.chasePose({
    x: 0, y: pos.y || 0, speed: Math.abs(speed), top: top,
    behind: o.behind0 + (o.behind1 - o.behind0) * k,
    height: o.height0 + (o.height1 - o.height0) * k,
    look: o.look || 9, lookY: o.lookY || 1.05,
    fov0: o.fov0 || 58, fovKick: o.fovKick || 12, minY: 1.7
  });
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const rx = fz;
  const rz = -fx;
  camGoal.set(pos.x + rx * pose.x + fx * pose.z, pose.y, pos.z + rz * pose.x + fz * pose.z);
  lookGoal.set(pos.x + fx * pose.lz, (pos.y || 0) + pose.ly, pos.z + fz * pose.lz);
  const a = 1 - Math.exp(-8 * Math.max(0.001, dt));
  if (!camReady || cam.position.distanceTo(camGoal) > 40) {
    cam.position.copy(camGoal);
    lookCur.copy(lookGoal);
    camReady = true;
  } else {
    cam.position.lerp(camGoal, a);
    lookCur.lerp(lookGoal, a);
  }
  cam.lookAt(lookCur);
  if (Math.abs(cam.fov - pose.fov) > 0.05) {
    cam.fov += (pose.fov - cam.fov) * a;
    cam.updateProjectionMatrix();
  }
  return pose.k;
}

function flatWater(CA) {
  let water = null;
  CA.scene.traverse((o) => {
    if (water || !o.isMesh || !o.material || !o.material.customProgramCacheKey) return;
    const key = String(o.material.customProgramCacheKey() || "");
    if (key.indexOf("gpuwater") === 0) water = o;
  });
  if (!water) return;
  const mat = water.material;
  const prev = mat.onBeforeCompile;
  const inn = CA.TRACK_IN || 70;
  const out = (CA.TRACK_OUT || 120) + 28;
  mat.onBeforeCompile = function (shader, renderer) {
    if (prev) prev(shader, renderer);
    shader.uniforms.uTrack = { value: new THREE.Vector2(inn, out) };
    shader.vertexShader = shader.vertexShader.replace(
      "return h * calmK(x, z);",
      "float rr = length(vec2(x, z)); float band = smoothstep(uTrack.x - 8.0, uTrack.x, rr) * (1.0 - smoothstep(uTrack.y, uTrack.y + 16.0, rr)); return h * calmK(x, z) * (1.0 - band);"
    );
    if (shader.vertexShader.indexOf("uniform vec2 uTrack") < 0) shader.vertexShader = "uniform vec2 uTrack;\n" + shader.vertexShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      "diffuseColor.rgb = mix(diffuseColor.rgb, shoulder, smoothstep(0.45, 1.0, u));",
      "diffuseColor.rgb = mix(diffuseColor.rgb, shoulder, smoothstep(0.45, 1.0, u));\n    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.001, 0.03, 0.09), vDeep * 0.75);"
    );
  };
  mat.needsUpdate = true;
  mat.customProgramCacheKey = () => "gpuwater-v82";
  const g = water.geometry;
  const p = g.parameters;
  if (p && p.widthSegments > 96) {
    const pos = g.attributes.position;
    let ySpan = 0;
    for (let i = 0; i < Math.min(pos.count, 24); i++) ySpan = Math.max(ySpan, Math.abs(pos.getY(i)));
    const next = new THREE.PlaneGeometry(p.width, p.height, 72, 72);
    if (ySpan < 1) next.rotateX(-Math.PI / 2);
    g.dispose();
    water.geometry = next;
  }
}

function foamRings(CA) {
  if (CA.scene.getObjectByName("v82-shore-foam")) return;
  const isles = (CA.isl && CA.isl.L) || [];
  if (!isles.length) return;
  const geo = new THREE.RingGeometry(0.92, 1, 28);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color: 0xf7fbff, transparent: true, opacity: 0.55, depthWrite: false, side: 2, fog: true });
  const mesh = new THREE.InstancedMesh(geo, mat, isles.length);
  mesh.name = "v82-shore-foam";
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();
  const y = CA.waterY != null ? CA.waterY : 0;
  isles.forEach((isle, i) => {
    const r = (isle.R || 16) + 1.6;
    dummy.position.set(isle.cx, y + 0.08, isle.cz);
    dummy.scale.set(r, 1, r);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  jitterInst(mesh, 0.04);
  CA.scene.add(mesh);
}

function fogBits(CA) {
  CA.scene.traverse((o) => {
    const n = (o.name || "").toLowerCase();
    const mats = o.material ? [].concat(o.material) : [];
    if (/curb|foam|ring|v50-foam|v82-salt|v82-bf-road/.test(n)) mats.forEach((m) => { if (m) m.fog = true; });
  });
  const fog = CA.scene.fog;
  if (fog) {
    fog.near = 280;
    fog.far = 680;
    if (fog.color && fog.color.r > 0.92 && fog.color.g > 0.92) fog.color.set(0x9ec4ea);
  } else CA.scene.fog = new THREE.Fog(0x9ec4ea, 280, 680);
}

function turtleFloor(CA) {
  const turtle = CA.isl && CA.isl.L && CA.isl.L.find((i) => i.id === "turtle");
  if (!turtle || CA.scene.getObjectByName("v82-turtle-floor")) return;
  const spots = [];
  const R = turtle.R || 19;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    spots.push([turtle.cx + Math.cos(a) * (R * 0.82), turtle.cz + Math.sin(a) * (R * 0.82)]);
  }
  if (turtle.boatSpot) spots.push([turtle.boatSpot.x, turtle.boatSpot.z]);
  const ray = new THREE.Raycaster();
  ray.camera = CA.camera;
  const down = new THREE.Vector3(0, -1, 0);
  const meshes = [];
  CA.scene.traverse((o) => { if (o.isMesh && o.name !== "v82-shore-foam") meshes.push(o); });
  let holes = 0;
  spots.forEach((p) => {
    ray.set(new THREE.Vector3(p[0], 25, p[1]), down);
    const hits = ray.intersectObjects(meshes, false);
    const y = hits.length ? hits[0].point.y : (CA.groundAt ? CA.groundAt(p[0], p[1]) : null);
    if (y == null || y < -0.35) holes += 1;
  });
  window.__v82turtleHoles = holes;
  if (!holes) return;
  const grp = new THREE.Group();
  grp.name = "v82-turtle-floor";
  const sand = new THREE.Mesh(new THREE.CircleGeometry(R * 0.98, 28), new THREE.MeshLambertMaterial({ color: 0xe6d3a4, fog: true }));
  sand.rotation.x = -Math.PI / 2;
  sand.position.set(turtle.cx, 0.08, turtle.cz);
  sand.name = "v82-turtle-sand";
  const lagoon = new THREE.Mesh(new THREE.RingGeometry(R * 0.9, R + 10, 36), new THREE.MeshLambertMaterial({ color: 0xc6b48a, fog: true }));
  lagoon.rotation.x = -Math.PI / 2;
  lagoon.position.set(turtle.cx, -0.05, turtle.cz);
  lagoon.name = "v82-turtle-lagoon";
  grp.add(lagoon);
  grp.add(sand);
  CA.scene.add(grp);
}

function swapRushmore(CA) {
  let old = null;
  CA.scene.traverse((o) => {
    if (!old && o.userData && (o.userData.role === "rushmore" || o.userData.monumentId === "rushmore") && o.parent) old = o;
  });
  if (!old || old.userData.v82) return;
  const built = buildRushmore(THREE, null, { glbUrl: window.__rushmoreGlbUrl });
  rushmoreBuilt = built;
  const frame = old.userData.frame || { x: old.position.x, y: old.position.y, z: old.position.z, nx: 0, nz: 1 };
  const yaw = Math.atan2(frame.nx || 0, frame.nz || 1);
  built.position.set(frame.x, Math.max(0, (frame.y || old.position.y) - 8), frame.z);
  built.rotation.y = yaw;
  built.scale.setScalar(1.12);
  built.name = "v51-monument";
  built.userData.role = "rushmore";
  built.userData.monumentId = "rushmore";
  built.userData.frame = frame;
  built.userData.v82 = 1;
  built.userData.packKeep = 1;
  old.parent.add(built);
  old.visible = false;
  const massif = CA.scene.getObjectByName("v51-massif");
  if (massif) {
    massif.visible = false;
    massif.layers.set(31);
  }
  window.__v82rushmore = { tris: built.userData.tris, draws: built.userData.draws, blend: true, mode: built.userData.mode };
}

function seatArchPlaza(CA, arch) {
  const plaza = arch.getObjectByName("gateway-arch-plaza");
  if (!plaza || !plaza.geometry || !plaza.geometry.parameters) return;
  arch.updateWorldMatrix(true, true);
  const e = arch.matrixWorld.elements;
  const origin = new THREE.Vector3(e[12], e[13] + 40, e[14]);
  const ray = new THREE.Raycaster(origin, new THREE.Vector3(0, -1, 0), 0, 80);
  const meshes = [];
  CA.scene.traverse((o) => {
    if (!o.isMesh || o === plaza || o.name === "gateway-arch-steel") return;
    meshes.push(o);
  });
  const hits = ray.intersectObjects(meshes, false);
  const ground = hits.find((h) => h.point.y < e[13] + 2.5);
  if (!ground) return;
  const localY = ground.point.y - e[13];
  const h = plaza.geometry.parameters.height || 0.32;
  plaza.position.y = localY + h * 0.5 + 0.06;
}

function swapArch(CA) {
  let old = null;
  CA.scene.traverse((o) => {
    if (!old && o.userData && o.userData.monumentId === "arch" && o.parent) old = o;
  });
  if (!old || old.getObjectByName("gateway-arch-steel")) return;
  const worldH = 8.4 * (old.scale.x || 3.08);
  const worldS = 7.78 * (old.scale.x || 3.08);
  const built = buildGatewayArch(THREE, null, { span: worldS, height: worldH });
  const pos = old.position.clone();
  const rot = old.rotation.y;
  while (old.children.length) {
    const ch = old.children.pop();
    if (ch.geometry) ch.geometry.dispose();
    old.remove(ch);
  }
  while (built.children.length) old.add(built.children[0]);
  old.scale.setScalar(1);
  old.position.copy(pos);
  old.rotation.y = rot;
  old.userData.dispose = built.userData.dispose;
  old.userData.v82arch = 1;
  seatArchPlaza(CA, old);
  if (sky) {
    old.traverse((o) => {
      const mats = o.material ? [].concat(o.material) : [];
      mats.forEach((m) => { if (m && m.isMeshStandardMaterial) m.envMapIntensity = 0.55; });
    });
  }
}

function placeSledSign(CA) {
  if (CA.scene.getObjectByName("v82-sled-sign")) return;
  let arch = null;
  CA.scene.traverse((o) => { if (!arch && o.userData && o.userData.monumentId === "arch") arch = o; });
  if (!arch) return;
  const g = new THREE.Group();
  g.name = "v82-sled-sign";
  g.userData.packKeep = 1;
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.6, 0.14), new THREE.MeshLambertMaterial({ color: 0x6d4c41 }));
  post.position.y = 0.8;
  const c = document.createElement("canvas");
  c.width = 256; c.height = 96;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#14336b"; ctx.fillRect(0, 0, 256, 96);
  ctx.fillStyle = "#ffc83d"; ctx.font = "700 28px Trebuchet MS, sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("Toboggan", 128, 48);
  const tex = new THREE.CanvasTexture(c);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.7), new THREE.MeshBasicMaterial({ map: tex, side: 2 }));
  board.position.y = 1.7;
  g.add(post); g.add(board);
  const fwd = new THREE.Vector3(Math.sin(arch.rotation.y), 0, Math.cos(arch.rotation.y));
  g.position.copy(arch.position).addScaledVector(fwd, 6);
  g.position.y = arch.position.y;
  g.lookAt(arch.position.x, g.position.y + 1.5, arch.position.z);
  CA.scene.add(g);
  g.userData.spot = { x: g.position.x, z: g.position.z };
}

function ladder(CA, dt) {
  if (window.__v82lock) return;
  samples.push(dt);
  sampleAcc += dt;
  while (sampleAcc > 1 && samples.length > 2) sampleAcc -= samples.shift();
  const fps = samples.length / Math.max(0.05, sampleAcc);
  window.__v82fps = Math.round(fps);
  const r = CA.renderer;
  function apply(next) {
    tier = next;
    const ratio = next >= 1 ? Math.min(1.25, baseRatio) : baseRatio;
    r.setPixelRatio(ratio);
    r.shadowMap.enabled = next < 2;
    const fog = CA.scene.fog;
    if (fog) {
      const k = next >= 3 ? 0.85 : 1;
      fog.near = 280 * k;
      fog.far = 680 * k;
    }
    window.__v82cull = next >= 3 ? 0.7 : 1;
    window.__v82tier = next;
  }
  if (fps < 40 && tier < 3) apply(3);
  else if (fps < 45 && tier < 2) apply(2);
  else if (fps < 50 && tier < 1) apply(1);
  else if (fps > 56 && tier > 0) {
    highFor += dt;
    if (highFor >= 4) { apply(tier - 1); highFor = 0; }
  } else highFor = 0;
}

function countView(CA, name) {
  const info = CA.renderer && CA.renderer.info && CA.renderer.info.render;
  if (!info) return;
  stats[name] = { draws: info.calls, tris: info.triangles };
  window.__v82stats = stats;
}

let _lastSkyKey = "";
function resolveHorizonHex(CA) {
  if (CA.state && CA.state().sunset) return "#f0a07a";
  if (CA.learn && CA.learn.winter && CA.learn.winter.on && CA.learn.winter.on()) return "#cfe4f5";
  return "#cfeaff";
}
function syncDynamicSky(CA, force) {
  if (!CA || !CA.scene) return;
  const isSunset = !!(CA.state && CA.state().sunset);
  const isWinter = !!(CA.learn && CA.learn.winter && CA.learn.winter.on && CA.learn.winter.on());
  const k = tier >= 3 ? 0.85 : 1;
  const key = (isSunset ? "S" : "D") + (isWinter ? "W" : "N") + ":" + k;
  if (!force && key === _lastSkyKey) return;
  _lastSkyKey = key;
  const hor = resolveHorizonHex(CA);
  Track.syncSkyAndFog(THREE, CA, { horizon: hor, fogNear: 280 * k, fogFar: 680 * k, envIntensity: 0.30 });
  if (CA.scene.background && CA.scene.background.isColor && CA.scene.fog && CA.scene.fog.color) {
    CA.scene.background.copy(CA.scene.fog.color);
  }
}

function beforeRender(CA, cam) {
  if (window.__v82Ride || (window.CAWorldCovered && window.CAWorldCovered())) {
    window.__v82OwnsBlueFlameCam = false;
    return;
  }
  syncDynamicSky(CA, false);
  if (document.body.classList.contains("v51-racing") && !window.__v82StandaloneRally) {
    const road = CA.scene.getObjectByName("v51-rally-road");
    if (road) road.visible = true;
    const set = CA.scene.getObjectByName("v51-rally-set");
    if (set) set.visible = true;
  }
  if (window.__libertyCam && window.__libertyCam.x != null) {
    window.__v82OwnsBlueFlameCam = false;
    return;
  }
  const mode = CA.mode;
  if (mode === "blueflame") {
    const car = CA.VEH && CA.VEH.blueflame;
    if (car && car.obj) {
      window.__v82OwnsBlueFlameCam = true;
      const nowMs = performance.now();
      const dt = lastFrameMs ? Math.max(0.001, Math.min(0.05, (nowMs - lastFrameMs) / 1000)) : 1 / 60;
      lastFrameMs = nowMs;
      chase(cam, car.obj.position, car.yaw || 0, car.v || 0, 95, { behind0: 11, behind1: 13, height0: 3.8, height1: 4.4, look: 4.5, lookY: 0.7, fov0: 52, fovKick: 10 }, dt);
      const steer = (CA.keys && (CA.keys.KeyA || CA.keys.ArrowLeft) ? 1 : 0) - (CA.keys && (CA.keys.KeyS || CA.keys.KeyD || CA.keys.ArrowRight) ? 1 : 0);
      if (car.obj.userData.v82Car) {
        const body = car.obj.userData.v82Car.bodyTilt;
        const lean = rollSpring.step(dt, Feel.turnRoll(steer, Math.min(1, Math.abs(car.v || 0) / 95)));
        const nose = pitchSpring.step(dt, car.boosting ? -0.05 : 0);
        Cars.updateCarVisuals(car.obj, { speed: car.v || 0, maxSpeed: 95, steer: steer, boosting: !!car.boosting, dt: dt, skipBodyTilt: true });
        if (body) {
          body.rotation.z = lean;
          body.rotation.x = nose;
        }
      }
      if (lines) lines.update(0, 0.5, 0, Math.min(1, Math.abs(car.v || 0) / 80), performance.now() / 1000);
      countView(CA, "blueflame");
    } else {
      window.__v82OwnsBlueFlameCam = false;
    }
  } else {
    window.__v82OwnsBlueFlameCam = false;
  }
  ladder(CA, 0.016);
}

function boot(CA) {
  if (!CA.renderer || !CA.scene) return;
  baseRatio = Math.min(window.devicePixelRatio || 1, 2);
  try { sky = makeSkyEnv(THREE, CA.renderer, { intensity: 0.30 }); sky.apply(CA.scene); } catch (err) { console.error(err); }
  try {
    if (CA.renderer.compile) CA.renderer.compile(CA.scene, CA.camera);
    if (CA.camera) CA.renderer.render(CA.scene, CA.camera);
  } catch (err) { console.warn("v82:prewarm", err); }
  flatWater(CA);
  foamRings(CA);
  fogBits(CA);
  const car = CA.VEH && CA.VEH.blueflame && CA.VEH.blueflame.obj;
  if (car) {
    Cars.upgradeBlueFlameCar(THREE, car);
    const ud = car.userData;
    const vis = ud.v82Car || {};
    ud.wheels = [];
    ud.flame = vis.flameGroup || ud.flame;
    if (!ud.flame) {
      ud.flame = new THREE.Group();
      car.add(ud.flame);
    }
    ud.fo = vis.outerFlame || { material: { color: { set() {} } } };
    ud.fl = ud.fl && ud.fl.color ? ud.fl : { intensity: 0, color: { set() {} } };
    const kit = { basic: (o) => new THREE.MeshBasicMaterial(o), puff() {} };
    lineRoot = new THREE.Group();
    lineRoot.name = "v82-bf-lines";
    car.add(lineRoot);
    lines = Ride.makeSpeedLines(kit, lineRoot, { n: 20, spread: 2.4, reach: 7 });
  }
  Track.fixV8Posts(THREE, CA);
  const posts = CA.scene.getObjectByName("v82-posts");
  if (posts) jitterInst(posts, 0.05);
  syncDynamicSky(CA, true);
  const scenery = Track.buildBlueFlameTrackScenery(THREE, CA);
  if (scenery) scenery.setRaceActive(CA.mode === "blueflame");
  window.__v82scenery = scenery;
  let sled = installToboggan(THREE, CA, { env: sky });
  window.CAV82Track = Track;
  window.CAV82 = {
    aimRally(cam, race) {
      if (!race || !race.pose) return false;
      const nowMs = performance.now();
      const dt = lastRallyMs ? Math.max(0.001, Math.min(0.05, (nowMs - lastRallyMs) / 1000)) : 1 / 60;
      lastRallyMs = nowMs;
      chase(cam, race.pose, race.pose.heading || 0, Math.max(0.4, race.speed || 0), 1.85, { behind0: 6.4, behind1: 7.6, height0: 2.8, height1: 3.3, look: 3.2, lookY: 0.6, fov0: 52, fovKick: 8 }, dt);
      return true;
    },
    rivalNudge(race, car) {
      const player = race.cars[0];
      const progress = (race.lap || 0) + player.u;
      const prog = (car.lap || 0) + car.u;
      return Feel.rubber((progress - prog) * 40, 10, Math.max(3, race.speed || 1), { start: 0, minSpeed: 0, dead: 3, maxGap: 16, cap: 0.18 });
    },
    rivalLat(car, idx) {
      return Math.sin(car.u * Math.PI * 4 + idx) * 0.42;
    },
    startToboggan: () => sled && sled.start && sled.start(),
    disposeToboggan: () => sled && sled.dispose && sled.dispose(),
    rebuildToboggan: () => {
      if (sled && sled.dispose) sled.dispose();
      sled = installToboggan(THREE, CA, { env: sky });
      window.CAV82.toboggan = sled;
      return sled;
    },
    toboggan: sled,
    sky: sky,
    rushmore: () => rushmoreBuilt,
    stats: stats
  };
  const prevCover = window.CAWorldCovered;
  window.CAWorldCovered = function () {
    if (window.__v82Ride) return true;
    return prevCover ? prevCover() : false;
  };
  const open = CA.openMG;
  CA.openMG = function () {
    const out = open ? open.apply(CA, arguments) : undefined;
    return out;
  };
  function hook() {
    const r = CA.renderer;
    if (!r || r.__v82) return;
    const prev = r.render.bind(r);
    r.render = function (scene, camera) {
      try { beforeRender(CA, camera || CA.camera); } catch (err) { _warnOnce("v82:beforeRender", err); }
      return prev(scene, camera);
    };
    r.__v82 = 1;
  }
  hook();
  let _v82HookTimer = null;
  let _v82PollTimer = null;
  let _v82PageHidden = false;
  function _v82IsManuallyPaused() {
    return !!(window.__videoPause || (CA && CA.paused) || (window.CAV82 && window.CAV82.paused));
  }
  function stopV82Timers() {
    if (_v82HookTimer !== null) { clearInterval(_v82HookTimer); _v82HookTimer = null; }
    if (_v82PollTimer !== null) { clearInterval(_v82PollTimer); _v82PollTimer = null; }
  }
  function startV82Timers() {
    if (_v82HookTimer === null) _v82HookTimer = setInterval(() => { if (!_v82IsManuallyPaused()) hook(); }, 400);
    if (_v82PollTimer === null) _v82PollTimer = setInterval(pollTick, 500);
  }
  window.addEventListener("pagehide", () => {
    _v82PageHidden = true;
    stopV82Timers();
    if (window.CAV82 && window.CAV82.disposeToboggan) window.CAV82.disposeToboggan();
  });
  window.addEventListener("pageshow", (ev) => {
    if ((ev && ev.persisted) || _v82PageHidden) {
      _v82PageHidden = false;
      if (!_v82IsManuallyPaused()) hook();
      startV82Timers();
    }
  });
  const liberty = window.CaptainLiberty;
  if (liberty && liberty.ready && liberty.ready.then) {
    liberty.ready.then(() => {
      swapRushmore(CA);
      swapArch(CA);
      placeSledSign(CA);
      turtleFloor(CA);
      fogBits(CA);
      const start = liberty.start;
      liberty.start = function () {
        const out = start.apply(this, arguments);
        const root = CA.scene.getObjectByName("v51-root");
        const group = CA.scene.getObjectByName("v51-race");
        const pad = root && root.userData.rally;
        if (group && pad && !window.__v82StandaloneRally) Track.upgradeRallyScenery(THREE, group, pad, CA);
        return out;
      };
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.code !== "KeyE" && e.key !== "e" && e.key !== "E") return;
    if (!window.CAV82 || (CA.mode && CA.mode !== "walk")) return;
    const sign = CA.scene.getObjectByName("v82-sled-sign");
    if (!sign || !CA.captain) return;
    const d = Math.hypot(CA.captain.position.x - sign.position.x, CA.captain.position.z - sign.position.z);
    if (d > 3.4) return;
    e.preventDefault();
    window.CAV82.startToboggan();
  }, true);
  let mode = CA.mode;
  function pollTick() {
    if (document.hidden || _v82IsManuallyPaused() || window.__v82Ride) return;
    if (!window.__v82scenery) return;
    if (CA.mode !== mode) {
      mode = CA.mode;
      window.__v82scenery.setRaceActive(mode === "blueflame");
      camReady = false;
    }
    const info = CA.renderer.info && CA.renderer.info.render;
    if (!info || !CA.camera) return;
    const home = Math.hypot(CA.camera.position.x, CA.camera.position.z) < 80;
    if (home && CA.mode === "walk") stats.home = { draws: info.calls, tris: info.triangles };
    if (stats.home && stats.home.tris > 315000) console.warn("v82 triangle budget", stats.home.tris);
  }
  startV82Timers();
}

wait(boot);
