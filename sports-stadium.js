/* JOH-135 Hero Round (Round 2): Clean Broadcast Night Stadium (behind ?stadium=1)
 * Shared module usable by both legacy (ballgame.js, homerun.js) and core
 * (sports-core.js) sports paths. Strictly WebGL2 / three.js r186, no build step,
 * separate canvas & WebGL context so the island renderer & scene.environment
 * remain completely untouched.
 *
 * Design pillars:
 * - Super Mega Baseball 2 figure-ground separation: bright mowed turf/dirt
 *   diamond against darker, lower-contrast lit crowd stands.
 * - Mario Superstar Baseball open-horizon composition: stands strictly beyond
 *   foul territory & outfield wall, open CF horizon, focal slim videoboard.
 * - Real broadcast lighting hierarchy: 1 DirectionalLight (1024 PCFSoft),
 *   1 HemisphereLight, 4 slim perimeter towers, soft grass light pools.
 * - Zero-overhang camera rule (59e6e343): behind-the-plate batter cam framing
 *   pitcher/mound/videoboard, zero stand/dugout in fair/foul territory, zero
 *   overhang in top 35% of all 5 cameras at 1194x834 & 1440x900.
 */
(function (root) {
  "use strict";

  var HOME = [0, 0], FIRST = [63.64, 63.64], SECOND = [0, 127.28], THIRD = [-63.64, 63.64];
  var MOUND = [0, 60.5];
  var WALL_R = 328;
  var BODY = 1.72;
  var FOUL_HALF_ANGLE = Math.PI / 4;

  /* Stands sit strictly OUTSIDE fair & foul territory (|perp| >= 26, r >= 42 behind plate). */
  var STAND_SPECS = {
    homeBowl: { id: "home-bowl", kind: "stand", r0: 42, step: 2.2, rise: 0.55, rows: 5, ang0: Math.PI - 0.72, ang1: Math.PI + 0.72, topRail: 0.25 },
    firstBaseBowl: { id: "first-base-bowl", kind: "stand", sign: 1, t0: 56, t1: 224, off0: 32, step: 2.9, rise: 0.78, rows: 6 },
    thirdBaseBowl: { id: "third-base-bowl", kind: "stand", sign: -1, t0: 56, t1: 224, off0: 32, step: 2.9, rise: 0.78, rows: 6 },
    dugoutFirst: { id: "dugout-first", kind: "dugout", sign: 1, t0: 122, t1: 164, off: 27, height: 2.2, depth: 4.8 },
    dugoutThird: { id: "dugout-third", kind: "dugout", sign: -1, t0: 122, t1: 164, off: 27, height: 2.2, depth: 4.8 },
    leftAlleyTerrace: { id: "outfield-terrace-left", kind: "stand", r0: WALL_R + 10, step: 3.6, rise: 1.0, rows: 8, ang0: -0.74, ang1: -0.26 },
    rightAlleyTerrace: { id: "outfield-terrace-right", kind: "stand", r0: WALL_R + 10, step: 3.6, rise: 1.0, rows: 8, ang0: 0.26, ang1: 0.74 },
    videoboard: { id: "videoboard-main", kind: "landmark", x: 0, z: WALL_R + 18, w: 46, y0: 11.0, y1: 26.0, d: 1.6 },
    towers: [
      { id: "tower-lf", x: -215, z: 342, h: 52 },
      { id: "tower-rf", x: 215, z: 342, h: 52 },
      { id: "tower-3b", x: -138, z: -26, h: 50 },
      { id: "tower-1b", x: 138, z: -26, h: 50 }
    ]
  };

  /* Quality ladder (iPad DPR capped at 1.5; Round 3 hooks stubbed cleanly). */
  var QUALITY_TIERS = {
    high: { name: "high", shadowMap: false, shadowSize: 512, pixelRatioCap: 1.0, bloomEnabled: false, crowdTier: "band" },
    medium: { name: "medium", shadowMap: false, shadowSize: 512, pixelRatioCap: 1.0, bloomEnabled: false, crowdTier: "band" },
    low: { name: "low", shadowMap: false, shadowSize: 512, pixelRatioCap: 1.0, bloomEnabled: false, crowdTier: "band" }
  };

  /* Camera presets (exported with exact pos/lookAt for verification & handoff). */
  var CAMERA_PRESETS = [
    { name: "batter", eye: [0.6, 13.4, -46], at: [0.2, 5.4, 78], fov: 0.58, target: [0, 3.0, 60.5] },
    { name: "pitcher", eye: [0.5, 20, 148], at: [0.5, 7.5, 0], fov: 0.36, target: [0, 2.0, 0] },
    { name: "follow", eye: [55, 20, 230], at: [-8, 8, 340], fov: 0.7, target: [0, 10, 260] },
    { name: "fielding", eye: [0, 36, -46], at: [0, 4, 210], fov: 1.02, target: [0, 2.0, 140] },
    { name: "replay", eye: [2, 20, -48], at: [0, 5, 260], fov: 0.68, target: [0, 4.0, 200] }
  ];

  var AABB_EDGES = [
    [0, 1], [2, 3], [4, 5], [6, 7],
    [0, 2], [1, 3], [4, 6], [5, 7],
    [0, 4], [1, 5], [2, 6], [3, 7]
  ];

  var _state = {
    renderer: null, canvas: null, scene: null, camera: null,
    sunLight: null, hemiLight: null, skyMesh: null,
    boardCtx: null, boardTex: null, boardKey: "",
    ribbonCtx: null, ribbonTex: null, ribbonKey: "",
    sphInst: null, boxInst: null, shadowInst: null,
    ballMesh: null, ballShadow: null,
    scratchObj: null, scratchCol: null, emitter: null,
    lastCamFov: -1, lastCamAspect: -1, hudCanvas: null,
    geometries: [], materials: [], textures: [], renderTargets: [],
    built: false, bootError: null, youScreen: null,
    draws: 0, tris: 0,
    tier: "high", avgFrameMs: 16.6, slowFrames: 0, lastFrameTs: 0,
    tierLog: [], disposedCount: 0,
    boardDraws: 0, ribbonDraws: 0,
    glTracker: null
  };

  function warn(tag, err) {
    if (typeof console !== "undefined" && console.warn) {
      console.warn("[sports-stadium:" + tag + "]", err && err.message ? err.message : err);
    }
  }

  function reducedMotion() {
    if (root.CAReduceMotion) return true;
    try {
      return !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (e) {
      warn("reduced-motion", e);
      return false;
    }
  }

  function enabled() {
    if (root.CA_STADIUM_FLAG === true || root.CA_STADIUM_FLAG === "1") return true;
    if (root.CA_STADIUM_FLAG === false || root.CA_STADIUM_FLAG === "0") return false;
    try {
      var search = (root.location && typeof root.location.search === "string") ? root.location.search : "";
      return !!search && /(?:^|[?&])stadium=1(?:&|$)/.test(search);
    } catch (e) {
      warn("flag-read", e);
      return false;
    }
  }

  function cameraFor(st) {
    st = st || { phase: "pitch" };
    if (st.cam === "park" || st.phase === "park" || st.phase === "field") return CAMERA_PRESETS[3];
    if (st.cam === "crowd" || st.phase === "crowd") {
      return { name: "crowd", eye: [10, 5.2, -28], at: [-8, 2.8, -58], fov: 0.5, target: [-4, 2.8, -48] };
    }
    if ((st.phase === "replay" || st.cam === "replay") && st.camEye && st.camAt) {
      return { name: "replay", eye: st.camEye, at: st.camAt, fov: 0.62, target: st.camAt };
    }
    if (st.phase === "replay" || st.cam === "replay") return CAMERA_PRESETS[4];
    if (st.cam === "follow" || st.phase === "live" || st.phase === "celebrate") {
      var ball = st.ball || { x: 0, y: 120 };
      var bx = Number(ball.x) || 0, bz = Number(ball.y) || 120;
      return { name: "follow", eye: [bx * 0.1, 30, -40], at: [bx * 0.25, 5, Math.max(110, bz * 0.62)], fov: 0.74, target: [bx, 4, bz] };
    }
    if (st.phase === "bat" || st.phase === "wind") return CAMERA_PRESETS[0];
    return CAMERA_PRESETS[1];
  }

  function getCameraPresets() { return CAMERA_PRESETS.slice(); }

  /* Pure-math matrix & projection helpers (zero browser dependency). */
  function matLookAt(eye, at) {
    var zx = eye[0] - at[0], zy = eye[1] - at[1], zz = eye[2] - at[2];
    var zl = Math.hypot(zx, zy, zz) || 1;
    zx /= zl; zy /= zl; zz /= zl;
    var xx = zz, xy = 0, xz = -zx;
    var xl = Math.hypot(xx, xy, xz) || 1;
    xx /= xl; xy /= xl; xz /= xl;
    var yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return [
      xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]), 1
    ];
  }

  function matPerspective(fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
  }

  function matMul(a, b) {
    var o = new Array(16);
    for (var c = 0; c < 4; c++) {
      for (var r = 0; r < 4; r++) {
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
    }
    return o;
  }

  function projectPoint(vp, x, y, z) {
    var cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
    var cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
    var cz = vp[2] * x + vp[6] * y + vp[10] * z + vp[14];
    var cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
    if (cw <= 0.1) return null;
    var ndcX = cx / cw, ndcY = cy / cw, ndcZ = cz / cw;
    return { u: (ndcX + 1) * 0.5, v: (1 - ndcY) * 0.5, ndcX: ndcX, ndcY: ndcY, ndcZ: ndcZ, w: cw };
  }

  function sidelineBasis(sign) {
    var s = sign > 0 ? 1 : -1, k = 0.70710678;
    var d = [s * k, k], out = [s * k, -k];
    return {
      d: d, out: out, yaw: Math.atan2(d[0], d[1]),
      at: function (t, off) { return [d[0] * t + out[0] * off, d[1] * t + out[1] * off]; }
    };
  }

  function aabbFromPoints(id, kind, pts) {
    var mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (var i = 0; i < pts.length; i++) {
      for (var k = 0; k < 3; k++) {
        if (pts[i][k] < mn[k]) mn[k] = pts[i][k];
        if (pts[i][k] > mx[k]) mx[k] = pts[i][k];
      }
    }
    return { id: id, kind: kind, min: mn, max: mx };
  }

  function sidelineCorners(sign, t0, t1, off0, off1, y0, y1) {
    var b = sidelineBasis(sign), pts = [];
    var ts = [t0, t1], offs = [off0, off1], ys = [y0, y1];
    for (var ti = 0; ti < 2; ti++) {
      for (var oi = 0; oi < 2; oi++) {
        var xz = b.at(ts[ti], offs[oi]);
        for (var yi = 0; yi < 2; yi++) pts.push([xz[0], ys[yi], xz[1]]);
      }
    }
    return pts;
  }

  function arcBoxes(spec, segs) {
    var boxes = [], r1 = spec.r0 + spec.rows * spec.step;
    var yTop = spec.rows * spec.rise + (spec.topRail || 0);
    for (var i = 0; i < segs; i++) {
      var a0 = spec.ang0 + (spec.ang1 - spec.ang0) * i / segs;
      var a1 = spec.ang0 + (spec.ang1 - spec.ang0) * (i + 1) / segs;
      var pts = [];
      [a0, (a0 + a1) * 0.5, a1].forEach(function (a) {
        [spec.r0, r1].forEach(function (r) {
          pts.push([Math.sin(a) * r, 0, Math.cos(a) * r]);
          pts.push([Math.sin(a) * r, yTop, Math.cos(a) * r]);
        });
      });
      boxes.push(aabbFromPoints(spec.id + "-s" + i, spec.kind, pts));
    }
    return boxes;
  }

  function getOverhangBoxes() {
    var boxes = arcBoxes(STAND_SPECS.homeBowl, 6);
    [STAND_SPECS.firstBaseBowl, STAND_SPECS.thirdBaseBowl].forEach(function (sb) {
      boxes.push(aabbFromPoints(sb.id, sb.kind, sidelineCorners(sb.sign, sb.t0, sb.t1, sb.off0, sb.off0 + sb.rows * sb.step, 0, sb.rows * sb.rise + 0.35)));
    });
    [STAND_SPECS.dugoutFirst, STAND_SPECS.dugoutThird].forEach(function (dg) {
      boxes.push(aabbFromPoints(dg.id, dg.kind, sidelineCorners(dg.sign, dg.t0, dg.t1, dg.off, dg.off + dg.depth, 0, dg.height)));
    });
    return boxes.concat(arcBoxes(STAND_SPECS.leftAlleyTerrace, 3), arcBoxes(STAND_SPECS.rightAlleyTerrace, 3));
  }

  function boxSamplePoints(b) {
    var xs = [b.min[0], b.max[0]], ys = [b.min[1], b.max[1]], zs = [b.min[2], b.max[2]];
    var corners = [];
    for (var i = 0; i < 2; i++) for (var j = 0; j < 2; j++) for (var k = 0; k < 2; k++) corners.push([xs[i], ys[j], zs[k]]);
    var pts = corners.slice(), ts = [0.25, 0.5, 0.75];
    for (var e = 0; e < AABB_EDGES.length; e++) {
      var a = corners[AABB_EDGES[e][0]], c = corners[AABB_EDGES[e][1]];
      for (var ti = 0; ti < ts.length; ti++) {
        var u = ts[ti];
        pts.push([a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u, a[2] + (c[2] - a[2]) * u]);
      }
    }
    return pts;
  }

  /* Returns true if (x, z) intrudes into fair territory OR protected foul zone. */
  function pointInFieldZone(x, z) {
    var r = Math.hypot(x, z);
    if (r < 36) return true; // home plate + backstop protected zone
    if (z >= 0 && r < WALL_R - 0.5) {
      var ang = Math.abs(Math.atan2(x, z));
      if (ang <= FOUL_HALF_ANGLE) return true; // fair territory
      var b = sidelineBasis(x >= 0 ? 1 : -1);
      var perp = x * b.out[0] + z * b.out[1];
      if (perp < 24) return true; // foul territory buffer along baseline
    }
    return false;
  }

  function checkFieldClearance() {
    var issues = [];
    var checked = 0;
    function testArc(spec, segs) {
      var r1 = spec.r0 + spec.rows * spec.step;
      for (var i = 0; i <= segs; i++) {
        var a = spec.ang0 + (spec.ang1 - spec.ang0) * i / segs;
        [spec.r0, r1].forEach(function (r) {
          var x = Math.sin(a) * r, z = Math.cos(a) * r;
          checked++;
          if (pointInFieldZone(x, z)) issues.push({ id: spec.id, x: Number(x.toFixed(1)), z: Number(z.toFixed(1)), rule: "in-field-zone" });
        });
      }
    }
    testArc(STAND_SPECS.homeBowl, 12);
    testArc(STAND_SPECS.leftAlleyTerrace, 8);
    testArc(STAND_SPECS.rightAlleyTerrace, 8);
    [STAND_SPECS.firstBaseBowl, STAND_SPECS.thirdBaseBowl].forEach(function (sb) {
      var b = sidelineBasis(sb.sign);
      for (var i = 0; i <= 8; i++) {
        var t = sb.t0 + (sb.t1 - sb.t0) * i / 8;
        var xz = b.at(t, sb.off0);
        checked++;
        if (pointInFieldZone(xz[0], xz[1])) issues.push({ id: sb.id, x: Number(xz[0].toFixed(1)), z: Number(xz[1].toFixed(1)), rule: "in-field-zone" });
      }
    });
    [STAND_SPECS.dugoutFirst, STAND_SPECS.dugoutThird].forEach(function (dg) {
      var b = sidelineBasis(dg.sign);
      for (var i = 0; i <= 4; i++) {
        var t = dg.t0 + (dg.t1 - dg.t0) * i / 4;
        var xz = b.at(t, dg.off);
        checked++;
        if (pointInFieldZone(xz[0], xz[1])) issues.push({ id: dg.id, x: Number(xz[0].toFixed(1)), z: Number(xz[1].toFixed(1)), rule: "in-field-zone" });
      }
    });
    return { ok: issues.length === 0, checked: checked, issues: issues };
  }

  function rayHitsBox(eye, target, box) {
    var d = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]];
    var tMin = 0.01, tMax = 0.99;
    for (var i = 0; i < 3; i++) {
      if (Math.abs(d[i]) < 1e-6) {
        if (eye[i] < box.min[i] || eye[i] > box.max[i]) return false;
      } else {
        var t1 = (box.min[i] - eye[i]) / d[i], t2 = (box.max[i] - eye[i]) / d[i];
        if (t1 > t2) { var tmp = t1; t1 = t2; t2 = tmp; }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) return false;
      }
    }
    return true;
  }

  function checkFraming(viewports) {
    viewports = viewports || [[1194, 834], [1440, 900]];
    var boxes = getOverhangBoxes(), issues = [], checks = 0;
    for (var vi = 0; vi < viewports.length; vi++) {
      var vw = viewports[vi][0], vh = viewports[vi][1], aspect = vw / vh;
      for (var pi = 0; pi < CAMERA_PRESETS.length; pi++) {
        var cam = CAMERA_PRESETS[pi];
        var vp = matMul(matPerspective(cam.fov, aspect, 0.4, 1200), matLookAt(cam.eye, cam.at));
        for (var bi = 0; bi < boxes.length; bi++) {
          var box = boxes[bi];
          checks++;
          if (rayHitsBox(cam.eye, cam.target, box)) {
            issues.push({ viewport: vw + "x" + vh, camera: cam.name, box: box.id, rule: "sightline-blocked" });
          }
          var pts = boxSamplePoints(box), minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity, vis = 0;
          for (var ci = 0; ci < pts.length; ci++) {
            var p = projectPoint(vp, pts[ci][0], pts[ci][1], pts[ci][2]);
            if (!p || p.ndcZ < -1 || p.ndcZ > 1) continue;
            if (p.u >= -0.05 && p.u <= 1.05 && p.v >= -0.05 && p.v <= 1.05) {
              vis++;
              if (p.u < minU) minU = p.u;
              if (p.u > maxU) maxU = p.u;
              if (p.v < minV) minV = p.v;
              if (p.v > maxV) maxV = p.v;
            }
          }
          if (!vis) continue;
          if (box.kind === "stand" && (minU < 0.333 || maxU > 0.667) && minV < 0.35) {
            issues.push({ viewport: vw + "x" + vh, camera: cam.name, box: box.id, rule: "top-35-overhang", detail: "minV=" + minV.toFixed(3) + " u=[" + minU.toFixed(2) + "," + maxU.toFixed(2) + "]" });
          }
          if (box.kind === "dugout" && minU < 0.25 && maxV > 0.68 && minV < 0.92 && maxU > 0.02) {
            issues.push({ viewport: vw + "x" + vh, camera: cam.name, box: box.id, rule: "lower-left-dugout", detail: "u=[" + minU.toFixed(2) + "," + maxU.toFixed(2) + "] v=[" + minV.toFixed(2) + "," + maxV.toFixed(2) + "]" });
          }
        }
      }
    }
    var batVp = matMul(matPerspective(CAMERA_PRESETS[0].fov, 1194 / 834, 0.4, 1200), matLookAt(CAMERA_PRESETS[0].eye, CAMERA_PRESETS[0].at));
    var pMound = projectPoint(batVp, 0, 1.0, 60.5);
    var pBoard = projectPoint(batVp, 0, 18.0, WALL_R + 18);
    var batterSeesCF = !!(pMound && pBoard && pMound.u > 0.2 && pMound.u < 0.8 && pMound.v > 0.2 && pMound.v < 0.95 && pBoard.u > 0.2 && pBoard.u < 0.8 && pBoard.v > 0.1 && pBoard.v < 0.75);
    if (!batterSeesCF) issues.push({ viewport: "1194x834", camera: "batter", box: "mound+videoboard", rule: "batter-cf-framing" });
    var fieldClear = checkFieldClearance();
    if (!fieldClear.ok) issues = issues.concat(fieldClear.issues);
    return { ok: issues.length === 0, checks: checks, batterSeesCF: batterSeesCF, fieldClearance: fieldClear, issues: issues };
  }

  /* Tracked GPU resource helpers for leak-free dispose(). */
  function trackGeo(g) { _state.geometries.push(g); return g; }
  function trackMat(m) { _state.materials.push(m); return m; }
  function trackTex(t) { _state.textures.push(t); return t; }

  function makeCanvas(w, h) {
    var doc = root.document;
    if (!doc || typeof doc.createElement !== "function") return null;
    var c = doc.createElement("canvas");
    c.width = w; c.height = h;
    return c;
  }

  function makeNightSkyTexture(THREE) {
    var c = makeCanvas(512, 256);
    if (!c) return null;
    var ctx = c.getContext("2d");
    var grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, "#050b18");
    grad.addColorStop(0.38, "#0d1f3d");
    grad.addColorStop(0.70, "#17335c");
    grad.addColorStop(0.92, "#24497a");
    grad.addColorStop(1.0, "#1c3861");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = "rgba(225,240,255,0.42)";
    for (var i = 0; i < 40; i++) {
      ctx.beginPath();
      ctx.arc(((i * 97 + 31) % 508) + 2, ((i * 53 + 17) % 104) + 6, (i % 5 === 0) ? 1.2 : 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return trackTex(tex);
  }

  function fastTexture(THREE, tex, nearest) {
    if (!tex) return tex;
    tex.generateMipmaps = false;
    tex.anisotropy = 1;
    var flt = nearest ? THREE.NearestFilter : THREE.LinearFilter;
    if (flt) { tex.minFilter = flt; tex.magFilter = flt; }
    return trackTex(tex);
  }

  function makeTurfTexture(THREE) {
    var c = makeCanvas(512, 512);
    if (!c) return null;
    var ctx = c.getContext("2d"), bw = 512 / 12;
    for (var i = 0; i < 12; i++) {
      ctx.fillStyle = (i % 2 === 0) ? "#2e9649" : "#25803d";
      ctx.fillRect(i * bw, 0, bw + 1, 512);
    }
    ctx.fillStyle = "rgba(255,255,255,0.04)";
    for (var j = 0; j < 10; j += 2) ctx.fillRect(0, j * 51.2, 512, 51.2);
    ctx.fillStyle = "rgba(10,45,18,0.08)";
    for (var k = 0; k < 180; k++) ctx.fillRect((k * 73) % 512, (k * 139) % 512, 3, 2);
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3); tex.colorSpace = THREE.SRGBColorSpace;
    return fastTexture(THREE, tex, false);
  }

  function makeDirtTexture(THREE) {
    var c = makeCanvas(256, 256);
    if (!c) return null;
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#bc804f"; ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = "rgba(125,74,35,0.16)";
    for (var i = 0; i < 160; i++) ctx.fillRect((i * 59) % 256, (i * 97) % 256, 4, 2);
    ctx.fillStyle = "rgba(240,196,148,0.11)";
    for (var j = 0; j < 100; j++) ctx.fillRect((j * 83) % 256, (j * 41) % 256, 3, 3);
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2); tex.colorSpace = THREE.SRGBColorSpace;
    return fastTexture(THREE, tex, false);
  }

  /* Lively broadcast night crowd texture band (NO empty black slabs!). */
  function makeCrowdStandTexture(THREE) {
    var c = makeCanvas(512, 256);
    if (!c) return null;
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#6d86a8"; ctx.fillRect(0, 0, 512, 256);
    var fanColors = ["#7dd3fc", "#ffffff", "#f87171", "#fde047", "#93c5fd", "#fdba74", "#86efac", "#f9a8d4", "#c4b5fd", "#fca5a5"];
    for (var r = 0; r < 16; r++) {
      var y = r * 16;
      ctx.fillStyle = (r % 2 === 0) ? "#7d97b8" : "#6e88aa";
      ctx.fillRect(0, y, 512, 12);
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      ctx.fillRect(0, y, 512, 2);
      ctx.fillStyle = "rgba(6,12,24,0.45)";
      ctx.fillRect(0, y + 12, 512, 4);
      for (var s = 0; s < 64; s++) {
        if ((s === 12 || s === 32 || s === 52)) continue; // aisle gaps
        var seed = (r * 73 + s * 37) % 100;
        if (seed < 18) continue;
        ctx.fillStyle = fanColors[(r * 13 + s * 7) % fanColors.length];
        ctx.fillRect(s * 8 + 1, y + 2, 6, 9);
        ctx.fillStyle = "rgba(245,214,180,0.95)";
        ctx.fillRect(s * 8 + 2, y + 1, 4, 4);
      }
    }
    ctx.fillStyle = "rgba(180,200,224,0.28)";
    [96, 256, 416].forEach(function (ax) { ctx.fillRect(ax, 0, 8, 256); });
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1); tex.colorSpace = THREE.SRGBColorSpace;
    return fastTexture(THREE, tex, true);
  }

  /* Padded outfield wall with crisp seams, distance markers & 3 invented sponsor panels. */
  function makeWallTexture(THREE) {
    var c = makeCanvas(512, 128);
    if (!c) return null;
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#1a4670"; ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = "rgba(255,255,255,0.11)";
    for (var i = 0; i < 16; i++) ctx.fillRect(i * 32, 0, 2, 128);
    ctx.fillStyle = "rgba(0,0,0,0.24)";
    ctx.fillRect(0, 96, 512, 32);
    /* Sponsor panels baked into the single wall texture (0 extra draw calls). */
    var sponsors = [{ x: 108, bg: "#0f2744", txt: "HARBOR CO." }, { x: 312, bg: "#7f1d1d", txt: "BAY LIGHT" }, { x: 198, bg: "#14532d", txt: "CITY RAIL" }];
    sponsors.forEach(function (sp) {
      ctx.fillStyle = sp.bg; ctx.fillRect(sp.x, 30, 86, 46);
      ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 2; ctx.strokeRect(sp.x, 30, 86, 46);
      ctx.fillStyle = "#f8fafc"; ctx.font = "800 13px Trebuchet MS, system-ui, sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(sp.txt, sp.x + 43, 53);
    });
    ctx.fillStyle = "rgba(255,248,210,0.95)";
    ctx.font = "900 26px Trebuchet MS, system-ui, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("330", 48, 52);
    ctx.fillText("410", 256, 20);
    ctx.fillText("330", 464, 52);
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return fastTexture(THREE, tex, false);
  }

  function makeBoardTexture(THREE) {
    var c = makeCanvas(512, 192);
    if (!c) return null;
    _state.boardCtx = c.getContext("2d");
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    _state.boardTex = fastTexture(THREE, tex, false);
    paintVideoboard(null);
    return _state.boardTex;
  }

  function paintVideoboard(st) {
    var ctx = _state.boardCtx;
    if (!ctx || !_state.boardTex) return;
    var S = root.CASports;
    var clubId = (st && (st.clubId || st.team)) || "gulls";
    var oppId = (st && st.oppId) || "gladiators";
    var pk = (S && S.ballpark) ? S.ballpark(clubId) : { stadium: "HARBOR STADIUM", bezel: "#10b981", plaqueBorder: "#38bdf8" };
    var homeScore = st ? (st.home || st.score || 0) : 0;
    var awayScore = st ? (st.away || 0) : 0;
    var inning = st ? (st.inning || 1) : 1;
    var hrFlash = !!(st && (st.playKind === "hr" || st.result === "hr") && !reducedMotion());
    var batterName = String((st && (st.batterName || clubId)) || "CAPTAIN").toUpperCase().slice(0, 14);
    var key = [clubId, oppId, homeScore, awayScore, inning, batterName, hrFlash ? "HR" : ""].join("|");
    if (key === _state.boardKey) return;
    _state.boardKey = key;
    _state.boardDraws++;

    ctx.fillStyle = hrFlash ? "#451a03" : "#081224";
    ctx.fillRect(0, 0, 512, 192);
    ctx.fillStyle = hrFlash ? "#fde047" : (pk.bezel || "#10b981");
    ctx.fillRect(0, 0, 512, 10);
    ctx.fillStyle = hrFlash ? "#7c2d12" : "#10213d";
    ctx.fillRect(14, 22, 484, 154);
    ctx.strokeStyle = hrFlash ? "#fde047" : (pk.plaqueBorder || "#38bdf8");
    ctx.lineWidth = 3; ctx.strokeRect(14, 22, 484, 154);

    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    if (hrFlash) {
      ctx.fillStyle = "#fde047";
      ctx.font = "900 54px Trebuchet MS, system-ui, sans-serif";
      ctx.fillText("HOME RUN!", 256, 98);
      ctx.fillStyle = "#f8fafc";
      ctx.font = "800 22px Trebuchet MS, system-ui, sans-serif";
      ctx.fillText(batterName, 256, 150);
    } else {
      ctx.fillStyle = "#f8fafc"; ctx.font = "900 22px Trebuchet MS, system-ui, sans-serif";
      ctx.fillText(String(pk.stadium || "HARBOR STADIUM").toUpperCase(), 256, 46);
      ctx.fillStyle = "#94a3b8"; ctx.font = "700 18px Trebuchet MS, system-ui, sans-serif";
      ctx.fillText(String(oppId).toUpperCase().slice(0, 10), 118, 84);
      ctx.fillText("INN " + inning, 256, 84);
      ctx.fillText(String(clubId).toUpperCase().slice(0, 10), 394, 84);
      ctx.fillStyle = "#fde047"; ctx.font = "900 44px Trebuchet MS, system-ui, sans-serif";
      ctx.fillText(String(awayScore), 118, 126);
      ctx.fillText(String(homeScore), 394, 126);
      ctx.fillStyle = "#38bdf8"; ctx.font = "800 22px Trebuchet MS, system-ui, sans-serif";
      ctx.fillText("LIVE", 256, 124);
      ctx.fillStyle = "#e2e8f0"; ctx.font = "700 18px Trebuchet MS, system-ui, sans-serif";
      ctx.fillText("AT BAT: " + batterName, 256, 160);
    }
    _state.boardTex.needsUpdate = true;
  }

  function makeRibbonTexture(THREE) {
    var c = makeCanvas(512, 48);
    if (!c) return null;
    _state.ribbonCtx = c.getContext("2d");
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
    _state.ribbonTex = fastTexture(THREE, tex, false);
    paintRibbon(null);
    return _state.ribbonTex;
  }

  function paintRibbon(st) {
    var ctx = _state.ribbonCtx;
    if (!ctx || !_state.ribbonTex) return;
    var homeScore = st ? (st.home || st.score || 0) : 0;
    var awayScore = st ? (st.away || 0) : 0;
    var playerName = String((st && (st.batterName || st.clubId || st.team)) || "CAPTAIN").toUpperCase().slice(0, 12);
    var key = homeScore + "-" + awayScore + "-" + playerName;
    if (key === _state.ribbonKey) return;
    _state.ribbonKey = key;
    _state.ribbonDraws++;

    ctx.fillStyle = "#0a162c"; ctx.fillRect(0, 0, 512, 48);
    ctx.fillStyle = "#ffd23f"; ctx.fillRect(0, 0, 512, 4); ctx.fillRect(0, 44, 512, 4);
    ctx.fillStyle = "#f8fafc"; ctx.font = "900 22px Trebuchet MS, system-ui, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(playerName + "   •   " + awayScore + " - " + homeScore + "   •   NIGHT GAME", 256, 24);
    _state.ribbonTex.needsUpdate = true;
  }

  /* Soft radial grass light pool texture (0 extra lights). */
  function makeLightPoolTexture(THREE) {
    var c = makeCanvas(128, 128);
    if (!c) return null;
    var ctx = c.getContext("2d");
    var g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0.0, "rgba(255,244,200,0.22)");
    g.addColorStop(0.55, "rgba(255,235,175,0.08)");
    g.addColorStop(1.0, "rgba(255,235,175,0.0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return fastTexture(THREE, tex, false);
  }

  /* True hollow annular-arc solid (ZERO center-origin pie-wedge vertices, CCW outward winding). */
  function buildAnnularArcGeometry(THREE, rInner, rOuter, yBottom, yTop, ang0, ang1, segs) {
    var pos = [], nrm = [], uv = [], idx = [], span = ang1 - ang0;
    function pushQuad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, nx, ny, nz, u0, u1) {
      var base = pos.length / 3;
      pos.push(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz);
      nrm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
      uv.push(u0, 0, u1, 0, u1, 1, u0, 1);
      idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
    for (var i = 0; i < segs; i++) {
      var u0 = i / segs, u1 = (i + 1) / segs;
      var a0 = ang0 + span * u0, a1 = ang0 + span * u1;
      var s0 = Math.sin(a0), c0 = Math.cos(a0), s1 = Math.sin(a1), c1 = Math.cos(a1);
      var midA = (a0 + a1) * 0.5, mnX = Math.sin(midA), mnZ = Math.cos(midA);
      pushQuad(s0 * rInner, yBottom, c0 * rInner, s1 * rInner, yBottom, c1 * rInner, s1 * rInner, yTop, c1 * rInner, s0 * rInner, yTop, c0 * rInner, -mnX, 0, -mnZ, u0, u1);
      pushQuad(s1 * rOuter, yBottom, c1 * rOuter, s0 * rOuter, yBottom, c0 * rOuter, s0 * rOuter, yTop, c0 * rOuter, s1 * rOuter, yTop, c1 * rOuter, mnX, 0, mnZ, u0, u1);
      pushQuad(s0 * rInner, yTop, c0 * rInner, s1 * rInner, yTop, c1 * rInner, s1 * rOuter, yTop, c1 * rOuter, s0 * rOuter, yTop, c0 * rOuter, 0, 1, 0, u0, u1);
    }
    var sa0 = Math.sin(ang0), ca0 = Math.cos(ang0), sa1 = Math.sin(ang1), ca1 = Math.cos(ang1);
    pushQuad(sa0 * rOuter, yBottom, ca0 * rOuter, sa0 * rInner, yBottom, ca0 * rInner, sa0 * rInner, yTop, ca0 * rInner, sa0 * rOuter, yTop, ca0 * rOuter, -ca0, 0, sa0, 0, 1);
    pushQuad(sa1 * rInner, yBottom, ca1 * rInner, sa1 * rOuter, yBottom, ca1 * rOuter, sa1 * rOuter, yTop, ca1 * rOuter, sa1 * rInner, yTop, ca1 * rInner, ca1, 0, -sa1, 0, 1);
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    return trackGeo(geo);
  }

  function kitFromId(id, fallback) {
    var T = root.CATeamColors;
    var k = T && T.kit && T.kit(id);
    return {
      jersey: hexRgb(k ? k.primary : fallback),
      pants: hexRgb(k ? k.pants : "#f8fafc"),
      helmet: hexRgb(k ? k.helmet : (k ? k.primary : fallback)),
      number: hexRgb(k ? k.number : "#ffffff")
    };
  }

  function figureKits(st) {
    st = st || {};
    if (root.CABallpark3D && typeof root.CABallpark3D.materials === "function" && (st.kind === "ballgame" || st.half)) {
      return root.CABallpark3D.materials(st);
    }
    var home = kitFromId(st.clubId || st.team || "gulls", st.clubColor || "#38bdf8");
    var away = kitFromId(st.oppId || "gladiators", st.oppColor || "#dc2626");
    return { pitcher: away, batter: home, catcher: away, fielders: away, runners: home };
  }

  function hexRgb(c) {
    if (Array.isArray(c)) return c;
    var n = parseInt(String(c || "#888888").replace("#", ""), 16);
    if (!isFinite(n)) n = 0x888888;
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  /* Legacy figure parts from CABallpark3D.emitFigure, instanced (sph + box). */
  function createPlayerEmitter() {
    var sN = 0, bN = 0;
    var dummy = _state.scratchObj, col = _state.scratchCol;
    function put(mesh, idx, x, y, z, sx, sy, sz, c, yaw, pitch) {
      if (!mesh || idx >= mesh.maxCount) return false;
      dummy.position.set(x, y, z);
      dummy.rotation.set(pitch || 0, yaw || 0, 0);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      if (Array.isArray(c)) col.setRGB(c[0], c[1], c[2]);
      else col.set(c);
      mesh.setColorAt(idx, col);
      return true;
    }
    function emit(kind, x, y, z, sx, sy, sz, c, yaw, pitch) {
      if (kind === "box") {
        if (put(_state.boxInst, bN, x, y, z, sx, sy, sz, c, yaw, pitch)) bN++;
      } else if (put(_state.sphInst, sN, x, y, z, sx, sy, sz, c, yaw, pitch)) sN++;
    }
    return {
      reset: function () { sN = 0; bN = 0; },
      addFigure: function (x, z, kit, anim, pose, marked, yaw, far) {
        var fig = root.CABallpark3D && root.CABallpark3D.emitFigure;
        if (!fig) return;
        fig(emit, x, z, kit.jersey, kit.pants, anim, pose, marked, yaw, far, kit.helmet, kit.number);
      },
      flush: function () {
        if (_state.sphInst) { _state.sphInst.count = sN; _state.sphInst.instanceMatrix.needsUpdate = true; if (_state.sphInst.instanceColor) _state.sphInst.instanceColor.needsUpdate = true; }
        if (_state.boxInst) { _state.boxInst.count = bN; _state.boxInst.instanceMatrix.needsUpdate = true; if (_state.boxInst.instanceColor) _state.boxInst.instanceColor.needsUpdate = true; }
      }
    };
  }

  function buildScene() {
    var THREE = root.THREE;
    if (!THREE) { _state.bootError = "missing-three"; return false; }
    var doc = root.document;
    if (!doc || typeof doc.createElement !== "function") { _state.bootError = "missing-dom"; return false; }

    var canvas = doc.createElement("canvas");
    canvas.width = 720; canvas.height = 450;
    mountVisibleCanvas(doc, canvas);
    var glTracker = createGlTracker(canvas);
    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
    } catch (e) {
      if (glTracker) glTracker.restore();
      _state.bootError = "webgl2-init:" + (e && e.message ? e.message : e);
      warn("webgl2-init", e);
      return false;
    } finally {
      if (glTracker) glTracker.restoreGetContext();
    }
    _state.glTracker = glTracker;
    renderer.setPixelRatio(1);
    renderer.setSize(720, 450, false);
    renderer.shadowMap.enabled = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.toneMappingExposure = 1;

    var scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c1b36);
    scene.fog = null;
    var camera = new THREE.PerspectiveCamera(32, 720 / 450, 0.4, 1200);

    /* 100% MeshBasicMaterial scene: keep light refs for quality-ladder API without adding unused per-frame lights/shadows. */
    var hemi = new THREE.HemisphereLight(0x4a70a8, 0x1d2e24, 0.82);
    var key = new THREE.DirectionalLight(0xfff5e4, 2.45);
    key.castShadow = false;

    scene.background = new THREE.Color(0x0c1b36);

    var turfMat = trackMat(new THREE.MeshBasicMaterial({ map: makeTurfTexture(THREE) }));
    var turf = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(WALL_R + 120, 48)), turfMat);
    turf.rotation.x = -Math.PI / 2; scene.add(turf);

    var dirtMat = trackMat(new THREE.MeshBasicMaterial({ map: makeDirtTexture(THREE) }));
    var diamond = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0, 96, 4)), dirtMat);
    diamond.rotation.x = -Math.PI / 2; diamond.rotation.z = Math.PI / 4;
    diamond.position.set(0, 0.06, 63.64); scene.add(diamond);

    var wt = new THREE.Mesh(trackGeo(new THREE.RingGeometry(WALL_R - 16, WALL_R + 1.5, 42, 1, -0.82, 1.64)), dirtMat);
    wt.rotation.x = -Math.PI / 2; wt.rotation.z = Math.PI / 2;
    wt.position.y = 0.05; scene.add(wt);

    var hpDirt = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(13, 20)), dirtMat);
    hpDirt.rotation.x = -Math.PI / 2; hpDirt.position.set(0, 0.08, 0); scene.add(hpDirt);

    var mound = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(9.2, 1.15, 20)), dirtMat);
    mound.position.set(MOUND[0], 0.56, MOUND[1]); scene.add(mound);

    var chalkMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf6f7f8 }));
    var lineGeo = trackGeo(new THREE.BoxGeometry(0.55, 0.08, WALL_R));
    [-1, 1].forEach(function (sign) {
      var line = new THREE.Mesh(lineGeo, chalkMat);
      var ang = sign * FOUL_HALF_ANGLE;
      line.rotation.y = ang;
      line.position.set(Math.sin(ang) * WALL_R * 0.5, 0.09, Math.cos(ang) * WALL_R * 0.5);
      scene.add(line);
    });
    var bagGeo = trackGeo(new THREE.BoxGeometry(2.2, 0.28, 2.2));
    [HOME, FIRST, SECOND, THIRD].forEach(function (b) {
      var bag = new THREE.Mesh(bagGeo, chalkMat);
      bag.rotation.y = Math.PI / 4; bag.position.set(b[0], 0.14, b[1]); scene.add(bag);
    });

    /* Subtle radial grass light pools under each perimeter light tower. */
    var poolTex = makeLightPoolTexture(THREE);
    var poolMat = trackMat(new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false }));
    var poolGeo = trackGeo(new THREE.PlaneGeometry(86, 86));
    [[-120, 220], [120, 220], [-90, 95], [90, 95]].forEach(function (pt) {
      var pool = new THREE.Mesh(poolGeo, poolMat);
      pool.rotation.x = -Math.PI / 2; pool.position.set(pt[0], 0.10, pt[1]); scene.add(pool);
    });

    var wallTex = makeWallTexture(THREE);
    var wallMat = trackMat(new THREE.MeshBasicMaterial({ map: wallTex, side: THREE.BackSide }));
    var capMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffd23f }));
    var wall = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(WALL_R, WALL_R, 9.6, 28, 1, true, -0.80, 1.60)), wallMat);
    wall.position.y = 4.8; scene.add(wall);
    var cap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(WALL_R - 0.15, WALL_R - 0.15, 0.65, 28, 1, true, -0.80, 1.60)), capMat);
    cap.position.y = 9.85; scene.add(cap);

    var poleGeo = trackGeo(new THREE.CylinderGeometry(0.45, 0.55, 36, 8));
    [-1, 1].forEach(function (sign) {
      var ang = sign * FOUL_HALF_ANGLE;
      var pole = new THREE.Mesh(poleGeo, capMat);
      pole.position.set(Math.sin(ang) * (WALL_R - 2), 18, Math.cos(ang) * (WALL_R - 2));
      scene.add(pole);
    });

    var standTex = makeCrowdStandTexture(THREE);
    var standMat = trackMat(new THREE.MeshBasicMaterial({ map: standTex, color: 0xd8e2f0 }));
    var steelMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x6a82a4 }));
    var glowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf4b860 }));

    [STAND_SPECS.homeBowl, STAND_SPECS.leftAlleyTerrace, STAND_SPECS.rightAlleyTerrace].forEach(function (sp) {
      var baseH = sp.id === "home-bowl" ? 0 : 17;
      for (var r = 0; r < sp.rows; r++) {
        var rIn = sp.r0 + r * sp.step, yTop = baseH + (r + 1) * sp.rise;
        var mesh = new THREE.Mesh(buildAnnularArcGeometry(THREE, rIn, rIn + sp.step, 0, yTop, sp.ang0, sp.ang1, sp.id === "home-bowl" ? 16 : 10), standMat);
        mesh.name = sp.id + "-row-" + r;
        mesh.userData = { bowlId: sp.id, rInner: rIn, rOuter: rIn + sp.step };
        scene.add(mesh);
      }
    });
    var hb = STAND_SPECS.homeBowl;
    var conc = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(hb.r0 + hb.rows * hb.step + 0.3, hb.r0 + hb.rows * hb.step + 0.3, 0.45, 16, 1, true, hb.ang0, hb.ang1 - hb.ang0)), glowMat);
    conc.position.y = hb.rows * hb.rise - 0.5; scene.add(conc);

    [STAND_SPECS.firstBaseBowl, STAND_SPECS.thirdBaseBowl].forEach(function (sb) {
      var b = sidelineBasis(sb.sign), len = sb.t1 - sb.t0, midT = (sb.t0 + sb.t1) * 0.5;
      for (var t = 0; t < sb.rows; t++) {
        var xz = b.at(midT, sb.off0 + (t + 0.5) * sb.step), h = (t + 1) * sb.rise;
        var sMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(sb.step - 0.1, h, len)), standMat);
        sMesh.rotation.y = b.yaw; sMesh.position.set(xz[0], h * 0.5, xz[1]); scene.add(sMesh);
      }
      var rxz = b.at(midT, sb.off0 + sb.rows * sb.step);
      var rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.35, 0.35, len)), steelMat);
      rail.rotation.y = b.yaw; rail.position.set(rxz[0], sb.rows * sb.rise + 0.25, rxz[1]); scene.add(rail);
    });

    /* Dugouts tucked cleanly against sideline stands with warm interior strip & stanchions. */
    var postGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 2.1, 6));
    [STAND_SPECS.dugoutFirst, STAND_SPECS.dugoutThird].forEach(function (dg) {
      var b = sidelineBasis(dg.sign), len = dg.t1 - dg.t0, midT = (dg.t0 + dg.t1) * 0.5;
      var cxz = b.at(midT, dg.off + dg.depth * 0.5);
      var body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(dg.depth, dg.height - 0.22, len)), steelMat);
      body.rotation.y = b.yaw; body.position.set(cxz[0], (dg.height - 0.22) * 0.5, cxz[1]); scene.add(body);
      var lip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(dg.depth + 0.6, 0.22, len + 0.4)), capMat);
      lip.rotation.y = b.yaw; lip.position.set(cxz[0], dg.height, cxz[1]); scene.add(lip);
      var strip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.22, len - 2)), glowMat);
      strip.rotation.y = b.yaw;
      var sxz = b.at(midT, dg.off - 0.08); strip.position.set(sxz[0], dg.height - 0.4, sxz[1]); scene.add(strip);
      for (var p = 0; p < 4; p++) {
        var pxz = b.at(dg.t0 + 2 + p * ((len - 4) / 3), dg.off - 0.15);
        var post = new THREE.Mesh(postGeo, steelMat);
        post.position.set(pxz[0], 1.05, pxz[1]); scene.add(post);
      }
    });

    /* Focal landmark: slim center-field videoboard + braced pylons + LED ribbon. */
    var vb = STAND_SPECS.videoboard;
    var pylonGeo = trackGeo(new THREE.CylinderGeometry(0.9, 1.15, vb.y0 + 1.5, 10));
    var braceGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.36, 9.5, 6));
    [-vb.w * 0.32, vb.w * 0.32].forEach(function (ox) {
      var py = new THREE.Mesh(pylonGeo, steelMat); py.position.set(ox, (vb.y0 + 1.5) * 0.5, vb.z + 0.5); scene.add(py);
      var br = new THREE.Mesh(braceGeo, steelMat); br.position.set(ox, vb.y0 * 0.45, vb.z + 3.4); br.rotation.x = -0.58; scene.add(br);
    });
    var frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(vb.w + 2.2, (vb.y1 - vb.y0) + 1.8, vb.d)), steelMat);
    frame.position.set(vb.x, (vb.y0 + vb.y1) * 0.5, vb.z + 0.8); scene.add(frame);
    var board = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(vb.w, vb.y1 - vb.y0)), trackMat(new THREE.MeshBasicMaterial({ map: makeBoardTexture(THREE) })));
    board.position.set(vb.x, (vb.y0 + vb.y1) * 0.5, vb.z - 0.05); board.rotation.y = Math.PI; scene.add(board);
    var rib = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(vb.w + 8, 2.8)), trackMat(new THREE.MeshBasicMaterial({ map: makeRibbonTexture(THREE) })));
    rib.position.set(vb.x, vb.y0 - 2.1, vb.z - 0.1); rib.rotation.y = Math.PI; scene.add(rib);

    /* 4 slim high-mounted perimeter light towers angled sharply onto the playfield. */
    var mastGeo = trackGeo(new THREE.CylinderGeometry(0.45, 0.85, 52, 8));
    var armGeo = trackGeo(new THREE.BoxGeometry(10.5, 0.6, 2.2));
    var cardGeo = trackGeo(new THREE.PlaneGeometry(9.6, 3.0));
    var cardMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfff8e6, side: THREE.DoubleSide }));
    STAND_SPECS.towers.forEach(function (tw) {
      var mast = new THREE.Mesh(mastGeo, steelMat); mast.position.set(tw.x, tw.h * 0.5, tw.z); scene.add(mast);
      var head = new THREE.Group(); head.position.set(tw.x, tw.h, tw.z); head.lookAt(0, 0, 90);
      head.add(new THREE.Mesh(armGeo, steelMat));
      var card = new THREE.Mesh(cardGeo, cardMat); card.position.set(0, -1.6, 0.9); card.rotation.x = 0.25; head.add(card);
      scene.add(head);
    });

    /* Legacy figure parts, two instanced draws (spheres + boxes). */
    var instMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    var sphInst = new THREE.InstancedMesh(trackGeo(new THREE.SphereGeometry(1, 6, 5)), instMat, 720);
    var boxInst = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(1, 1, 1)), instMat, 280);
    sphInst.count = 0; boxInst.count = 0;
    sphInst.frustumCulled = false; boxInst.frustumCulled = false;
    scene.add(sphInst); scene.add(boxInst);

    var ballMesh = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.15, 12, 10)), trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff })));
    var ballShadow = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(1.8, 12)), trackMat(new THREE.MeshBasicMaterial({ color: 0x050a12, transparent: true, opacity: 0.48, depthWrite: false })));
    ballShadow.rotation.x = -Math.PI / 2; ballShadow.position.y = 0.12;
    ballMesh.visible = false; ballShadow.visible = false;
    scene.add(ballMesh); scene.add(ballShadow);

    mergeStaticMeshes(THREE, scene);
    mergeBowlMeshes(THREE, scene);
    var num7 = makeJerseyNumber(THREE, "7");
    var num1 = makeJerseyNumber(THREE, "1");
    scene.add(num7); scene.add(num1);
    var bat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.22, 3.4)), trackMat(new THREE.MeshBasicMaterial({ color: 0xe0b15a })));
    bat.visible = false;
    scene.add(bat);
    _state.numBatter = num7; _state.numPitcher = num1; _state.batMesh = bat;
    _state.renderer = renderer; _state.canvas = canvas; _state.scene = scene; _state.camera = camera;
    _state.sunLight = key; _state.hemiLight = hemi;
    _state.sphInst = sphInst; _state.boxInst = boxInst; _state.shadowInst = null;
    _state.ballMesh = ballMesh; _state.ballShadow = ballShadow;
    _state.scratchObj = new THREE.Object3D(); _state.scratchCol = new THREE.Color();
    _state.emitter = createPlayerEmitter();
    freezeStaticMatrices(scene);
    _state.built = true; _state.bootError = null;
    updateCounts();
    return true;
  }

  function makeJerseyNumber(THREE, text) {
    var c = makeCanvas(64, 64);
    var mat;
    if (c && THREE.PlaneGeometry) {
      var ctx = c.getContext("2d");
      if (ctx.clearRect) ctx.clearRect(0, 0, 64, 64);
      ctx.fillStyle = "#f7f1e4";
      ctx.font = "800 46px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, 32, 34);
      var tex = fastTexture(THREE, new THREE.CanvasTexture(c), false);
      tex.colorSpace = THREE.SRGBColorSpace;
      mat = trackMat(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide }));
    } else {
      mat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf7f1e4 }));
    }
    var mesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.15, 1.35)), mat);
    mesh.visible = false;
    mesh.renderOrder = 2;
    return mesh;
  }

  function placeJerseyNumber(mesh, x, z, yaw, chestY) {
    if (!mesh) return;
    /* Bat camera looks toward +z, so the readable back sits on the camera side. */
    mesh.position.set(x, chestY, z - 1.15);
    mesh.rotation.set(0, Math.PI, 0);
    mesh.visible = true;
  }

  function freezeStaticMatrices(scene) {
    if (!scene || typeof scene.traverse !== "function") return;
    scene.traverse(function (obj) {
      if (!obj.isMesh || obj.isInstancedMesh) return;
      if (obj === _state.ballMesh || obj === _state.ballShadow) return;
      if (obj === _state.numBatter || obj === _state.numPitcher || obj === _state.batMesh) return;
      obj.matrixAutoUpdate = false;
      if (typeof obj.updateMatrix === "function") obj.updateMatrix();
    });
  }

  function mergeBowlMeshes(THREE, scene) {
    if (!scene || typeof scene.traverse !== "function") return;
    var byId = {};
    scene.traverse(function (obj) {
      if (obj.isMesh && obj.userData && obj.userData.bowlId && obj.geometry && obj.geometry.attributes) {
        var id = obj.userData.bowlId;
        (byId[id] || (byId[id] = [])).push(obj);
      }
    });
    Object.keys(byId).forEach(function (id) {
      var bowls = byId[id];
      if (bowls.length < 2) return;
      var pos = [], nrm = [], uv = [], idx = [], base = 0;
      bowls.forEach(function (mesh) {
        var g = mesh.geometry;
        var p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
        if (!p || !p.array) return;
        for (var i = 0; i < p.count; i++) {
          pos.push(p.getX ? p.getX(i) : p.array[i * 3], p.getY ? p.getY(i) : p.array[i * 3 + 1], p.getZ ? p.getZ(i) : p.array[i * 3 + 2]);
          if (n && n.array) nrm.push(n.getX ? n.getX(i) : n.array[i * 3], n.getY ? n.getY(i) : n.array[i * 3 + 1], n.getZ ? n.getZ(i) : n.array[i * 3 + 2]);
          else nrm.push(0, 1, 0);
          if (u && u.array) uv.push(u.getX ? u.getX(i) : u.array[i * 2], u.getY ? u.getY(i) : u.array[i * 2 + 1]);
          else uv.push(0, 0);
        }
        if (g.index && g.index.array) {
          for (var k = 0; k < g.index.count; k++) idx.push(base + g.index.array[k]);
        } else {
          for (var v = 0; v < p.count; v++) idx.push(base + v);
        }
        base += p.count;
        mesh.visible = false;
      });
      if (!pos.length) return;
      var geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      if (typeof geo.computeBoundingSphere === "function") geo.computeBoundingSphere();
      trackGeo(geo);
      var merged = new THREE.Mesh(geo, bowls[0].material);
      merged.frustumCulled = true;
      merged.name = "stands-" + id;
      scene.add(merged);
    });
  }

  function mergeStaticMeshes(THREE, scene) {
    if (!scene || typeof scene.updateMatrixWorld !== "function" || typeof scene.traverse !== "function") return;
    scene.updateMatrixWorld(true);
    var groups = {};
    var list = [];
    scene.traverse(function (obj) {
      if (!obj.isMesh || obj.isInstancedMesh) return;
      if (obj === _state.ballMesh || obj === _state.ballShadow) return;
      if (obj.userData && obj.userData.bowlId) return;
      if (obj.material && obj.material.side === THREE.BackSide) return;
      if (!obj.geometry || typeof obj.geometry.clone !== "function") return;
      list.push(obj);
    });
    list.forEach(function (obj) {
      var key = obj.material.uuid + "|" + (obj.material.map ? obj.material.map.uuid : "") + "|" + (obj.material.transparent ? "t" : "o");
      (groups[key] || (groups[key] = [])).push(obj);
    });
    Object.keys(groups).forEach(function (key) {
      var meshes = groups[key];
      if (meshes.length < 2) return;
      var pos = [], nrm = [], uv = [], idx = [], base = 0;
      meshes.forEach(function (mesh) {
        var g = mesh.geometry.clone();
        g.applyMatrix4(mesh.matrixWorld);
        var p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
        for (var i = 0; i < p.count; i++) {
          pos.push(p.getX(i), p.getY(i), p.getZ(i));
          if (n) nrm.push(n.getX(i), n.getY(i), n.getZ(i));
          else nrm.push(0, 1, 0);
          if (u) uv.push(u.getX(i), u.getY(i));
          else uv.push(0, 0);
        }
        if (g.index) {
          for (var k = 0; k < g.index.count; k++) idx.push(base + g.index.getX(k));
        } else {
          for (var v = 0; v < p.count; v++) idx.push(base + v);
        }
        base += p.count;
        g.dispose();
      });
      var geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      if (typeof geo.computeBoundingSphere === "function") geo.computeBoundingSphere();
      trackGeo(geo);
      var merged = new THREE.Mesh(geo, meshes[0].material);
      merged.frustumCulled = true;
      scene.add(merged);
      meshes.forEach(function (m) { if (m.parent) m.parent.remove(m); });
    });
  }

  function updateCounts() {
    var scene = _state.scene;
    if (!scene) return;
    var draws = 0, tris = 0;
    scene.traverse(function (obj) {
      if (!obj.isMesh || !obj.visible) return;
      if (obj.isInstancedMesh) {
        if (!obj.count) return;
        draws++;
        var ig = obj.geometry;
        var baseT = ig ? (ig.index ? Math.floor(ig.index.count / 3) : (ig.attributes && ig.attributes.position ? Math.floor(ig.attributes.position.count / 3) : 0)) : 0;
        tris += baseT * obj.count;
        return;
      }
      draws++;
      var g = obj.geometry;
      if (g) {
        if (g.index) tris += Math.floor(g.index.count / 3);
        else if (g.attributes && g.attributes.position) tris += Math.floor(g.attributes.position.count / 3);
      }
    });
    _state.draws = draws; _state.tris = tris;
  }

  function recordFrameTime(ms) {
    if (!isFinite(ms) || ms <= 0) return _state.tier;
    _state.avgFrameMs = _state.avgFrameMs * 0.85 + ms * 0.15;
    if (_state.avgFrameMs > 24) {
      _state.slowFrames++;
      if (_state.slowFrames >= 8) {
        var next = _state.avgFrameMs > 36 ? "low" : (_state.tier === "high" ? "medium" : "low");
        if (next !== _state.tier) {
          _state.tier = next; _state.slowFrames = 0;
          var cfg = QUALITY_TIERS[next];
          if (_state.sunLight) _state.sunLight.castShadow = cfg.shadowMap;
          if (_state.renderer) {
            _state.renderer.shadowMap.enabled = cfg.shadowMap;
            _state.renderer.setPixelRatio(1);
          }
          _state.tierLog.push({ tier: next, avgMs: Number(_state.avgFrameMs.toFixed(1)), pixelRatioCap: cfg.pixelRatioCap });
          if (typeof console !== "undefined" && console.info) {
            console.info("[stadium-quality] " + next + " avgFrameMs=" + _state.avgFrameMs.toFixed(1) + " dprCap=" + cfg.pixelRatioCap);
          }
        }
      }
    } else {
      _state.slowFrames = Math.max(0, _state.slowFrames - 1);
    }
    return _state.tier;
  }

  function render(st, ctx) {
    if (!enabled()) return false;
    if (!_state.built && !buildScene()) return false;
    var t0 = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    if (_state.lastFrameTs > 0) recordFrameTime(t0 - _state.lastFrameTs);
    _state.lastFrameTs = t0;

    paintVideoboard(st);
    paintRibbon(st);

    var cam = cameraFor(st), camera = _state.camera;
    var nextFov = (cam.fov || 0.7) * 180 / Math.PI;
    var nextAspect = _state.canvas.width / _state.canvas.height;
    if (nextFov !== _state.lastCamFov || nextAspect !== _state.lastCamAspect) {
      camera.fov = nextFov;
      camera.aspect = nextAspect;
      camera.updateProjectionMatrix();
      _state.lastCamFov = nextFov;
      _state.lastCamAspect = nextAspect;
    }
    camera.position.set(cam.eye[0], cam.eye[1], cam.eye[2]);
    camera.lookAt(cam.at[0], cam.at[1], cam.at[2]);

    var em = _state.emitter || (_state.emitter = createPlayerEmitter());
    em.reset();
    _state.youScreen = null;
    var kits = figureKits(st);
    if (st && st.fielders && (st.phase === "field" || st.phase === "live" || st.cam === "follow")) {
      var ball = st.ball || { x: 0, y: 80 };
      var vp = matMul(matPerspective(cam.fov || 0.7, 960 / 600, 0.4, 1200), matLookAt(cam.eye, cam.at));
      st.fielders.forEach(function (f, i) {
        var yaw = Math.atan2(ball.x - f.x, ball.y - f.y);
        em.addFigure(f.x, f.y, kits.fielders, (st.anim || 0) + i, i === st.you ? "run" : "ready", i === st.you, yaw, i !== st.you);
        if (i === st.you) {
          var pr = projectPoint(vp, f.x, 6.2 * BODY, f.y);
          if (pr) _state.youScreen = { x: pr.u * 960, y: pr.v * 600 };
        }
      });
      if (st.bases) {
        var bags = [FIRST, SECOND, THIRD];
        var nxt = [SECOND, THIRD, HOME];
        st.bases.forEach(function (on, i) {
          if (!on) return;
          var yaw = Math.atan2(nxt[i][0] - bags[i][0], nxt[i][1] - bags[i][1]);
          em.addFigure(bags[i][0] + (i === 0 ? 6 : 0), bags[i][1] + (i === 0 ? -4 : 4), kits.batter, (st.anim || 0) + 1, "run", false, yaw, false);
        });
      }
      if (_state.numBatter) _state.numBatter.visible = false;
      if (_state.numPitcher) _state.numPitcher.visible = false;
      if (_state.batMesh) _state.batMesh.visible = false;
    } else if (st && (st.phase === "replay" || st.cam === "replay")) {
      em.addFigure(4.4, 1.2, kits.batter, 0.2, "swing", false, 2.55, false);
      placeJerseyNumber(_state.numBatter, 4.4, 1.2, 2.55, 3.4 * BODY);
      if (_state.numPitcher) _state.numPitcher.visible = false;
      if (_state.batMesh) _state.batMesh.visible = false;
    } else {
      var wind = Math.min(1, (st && st.windT || 0) / 0.42);
      em.addFigure(0, 60.5, kits.pitcher, (st && st.pitchT > 0) ? st.u : wind, "wind", false, Math.PI, false);
      em.addFigure(4.6, 1.5, kits.batter, (st && st.swung) ? 1 : 0.2, (st && st.swung) ? "swing" : "bat", false, 2.45 + Math.PI, false);
      em.addFigure(-0.2, -3.4, kits.catcher, 0, "crouch", false, 0.05, false);
      em.addFigure(0.6, -7.4, { jersey: [0.07, 0.07, 0.09], pants: [0.62, 0.63, 0.66], helmet: [0.07, 0.07, 0.09], number: [0.9, 0.9, 0.9] }, 0, "ump", false, 0.1, false);
      placeJerseyNumber(_state.numPitcher, 0, 60.5, Math.PI, 3.4 * BODY);
      placeJerseyNumber(_state.numBatter, 4.6, 1.5, 2.45 + Math.PI, 3.4 * BODY);
      if (_state.batMesh) {
        _state.batMesh.visible = true;
        _state.batMesh.position.set(5.55, 3.55 * BODY, 0.55);
        _state.batMesh.rotation.set(-0.9, 0.35, 0.15);
      }
    }
    em.flush();

    var ballPos = null;
    if (st && (st.phase === "live" || st.phase === "replay") && st.ball) {
      var world = root.CABallgame && root.CABallgame.ballWorld && root.CABallgame.ballWorld(st);
      if (world) ballPos = [world.x, Math.max(1.2, world.y), world.z];
    } else if (st && (st.phase === "pitch" || st.phase === "bat") && st.pitchT > 0) {
      ballPos = [(st.locX || 0) * 5, 3.6, 60.5 - (st.u || 0) * 58];
    }
    if (ballPos) {
      _state.ballMesh.visible = true; _state.ballMesh.position.set(ballPos[0], ballPos[1], ballPos[2]);
      _state.ballShadow.visible = true; _state.ballShadow.position.set(ballPos[0], 0.12, ballPos[2]);
    } else {
      _state.ballMesh.visible = false; _state.ballShadow.visible = false;
    }

    _state.renderer.render(_state.scene, camera);
    if (_state.renderer.info && _state.renderer.info.render && _state.renderer.info.render.calls > 0) {
      _state.draws = _state.renderer.info.render.calls;
      _state.tris = _state.renderer.info.render.triangles;
    } else {
      updateCounts();
    }
    /* HUD stays on the 960x600 overlay canvas. Clear it so the 720x450 stadium shows through. */
    if (ctx && typeof ctx.clearRect === "function") ctx.clearRect(0, 0, 960, 600);
    return true;
  }

  function mountVisibleCanvas(doc, canvas) {
    if (!doc || typeof doc.querySelector !== "function" || !canvas) return;
    var stage = doc.querySelector("#mg .mg-stage");
    var hud = stage && typeof stage.querySelector === "function" ? stage.querySelector("canvas") : doc.querySelector("#mg canvas");
    if (canvas.style) {
      canvas.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:0;object-fit:fill;display:block";
    }
    if (canvas.setAttribute) canvas.setAttribute("data-stadium-gl", "1");
    if (!stage || !hud) return;
    if (hud.style) {
      hud.style.position = "relative";
      hud.style.zIndex = "1";
      hud.style.background = "transparent";
    }
    if (hud.nextSibling) stage.insertBefore(canvas, hud.nextSibling);
    else if (stage.appendChild) stage.appendChild(canvas);
    _state.hudCanvas = hud;
    /* End cards and win bursts are siblings of the HUD canvas. Keep them above it. */
    var saved = [];
    if (typeof stage.querySelectorAll === "function") {
      var overlays = stage.querySelectorAll(".mg-card, .ca-win-burst");
      for (var i = 0; i < overlays.length; i++) {
        var el = overlays[i];
        if (!el.style) continue;
        saved.push({ el: el, zIndex: el.style.zIndex || "" });
        el.style.zIndex = el.classList && el.classList.contains("ca-win-burst") ? "4" : "3";
      }
    }
    _state.layerOverlays = saved;
    /* The host replaces the card's inline cssText when it shows the end card,
       and creates the win burst later. A stylesheet rule covers both cases. */
    var layerStyle = doc.createElement("style");
    layerStyle.textContent = "#mg .mg-stage > .mg-card{z-index:3}#mg .mg-stage > .ca-win-burst{z-index:4}";
    stage.appendChild(layerStyle);
    _state.layerStyle = layerStyle;
  }

  function unmountVisibleCanvas() {
    var hud = _state.hudCanvas;
    if (hud && hud.style) {
      hud.style.position = "";
      hud.style.zIndex = "";
      hud.style.background = "";
    }
    _state.hudCanvas = null;
    var saved = _state.layerOverlays || [];
    for (var i = 0; i < saved.length; i++) saved[i].el.style.zIndex = saved[i].zIndex;
    _state.layerOverlays = null;
    if (_state.layerStyle && _state.layerStyle.parentNode) _state.layerStyle.parentNode.removeChild(_state.layerStyle);
    _state.layerStyle = null;
  }

  function numbers(st) {
    /* Jersey digits are drawn on the figure. A HUD mark would float off the body. */
    return [];
  }

  function estimateBudgets() {
    if (_state.built && _state.scene) updateCounts();
    return {
      built: _state.built, draws: _state.draws, tris: _state.tris,
      maxDraws: 90, maxTris: 180000,
      ok: _state.draws <= 90 && _state.tris <= 180000
    };
  }

  function getQualityState() {
    var cfg = QUALITY_TIERS[_state.tier] || QUALITY_TIERS.high;
    return {
      tier: cfg.name, shadowMap: cfg.shadowMap, shadowSize: cfg.shadowSize,
      pixelRatioCap: cfg.pixelRatioCap, bloomEnabled: cfg.bloomEnabled,
      crowdTier: cfg.crowdTier, avgFrameMs: Number(_state.avgFrameMs.toFixed(2)),
      boardDraws: _state.boardDraws, ribbonDraws: _state.ribbonDraws,
      tierLog: _state.tierLog.slice()
    };
  }

  /* Track raw GPU handles created on this stadium canvas's own WebGL context so
     dispose() releases Three.js internal fallback textures (4) and framebuffers (3)
     that WebGLRenderer.dispose() omits before forceContextLoss(). */
  function createGlTracker(canvas) {
    if (!canvas || typeof canvas.getContext !== "function") return null;
    var origGetContext = canvas.getContext;
    var gl = null;
    var originals = {};
    var sets = {
      buffers: typeof Set === "function" ? new Set() : null,
      textures: typeof Set === "function" ? new Set() : null,
      framebuffers: typeof Set === "function" ? new Set() : null,
      renderbuffers: typeof Set === "function" ? new Set() : null
    };
    if (!sets.buffers) return null;
    var pairs = [
      ["createBuffer", "deleteBuffer", "buffers"],
      ["createTexture", "deleteTexture", "textures"],
      ["createFramebuffer", "deleteFramebuffer", "framebuffers"],
      ["createRenderbuffer", "deleteRenderbuffer", "renderbuffers"]
    ];
    function attach(ctx) {
      if (!ctx || gl) return;
      gl = ctx;
      for (var i = 0; i < pairs.length; i++) {
        (function (cName, dName, key) {
          if (typeof gl[cName] !== "function" || typeof gl[dName] !== "function") return;
          var origC = gl[cName];
          var origD = gl[dName];
          originals[cName] = origC;
          originals[dName] = origD;
          gl[cName] = function () {
            var obj = origC.apply(this, arguments);
            if (obj) sets[key].add(obj);
            return obj;
          };
          gl[dName] = function (obj) {
            if (obj) sets[key].delete(obj);
            return origD.apply(this, arguments);
          };
        })(pairs[i][0], pairs[i][1], pairs[i][2]);
      }
    }
    canvas.getContext = function (type) {
      var ctx = origGetContext.apply(this, arguments);
      if (ctx && (type === "webgl2" || type === "webgl" || type === "experimental-webgl")) {
        attach(ctx);
      }
      return ctx;
    };
    function restoreGetContext() {
      if (canvas.getContext !== origGetContext) canvas.getContext = origGetContext;
    }
    function restore() {
      restoreGetContext();
      if (!gl) return;
      for (var name in originals) {
        if (Object.prototype.hasOwnProperty.call(originals, name)) gl[name] = originals[name];
      }
      originals = {};
    }
    function releaseRemaining() {
      var freed = { buffers: 0, textures: 0, framebuffers: 0, renderbuffers: 0 };
      if (!gl) { restore(); return freed; }
      for (var i = 0; i < pairs.length; i++) {
        var dName = pairs[i][1];
        var key = pairs[i][2];
        var origD = originals[dName] || gl[dName];
        if (typeof origD === "function") {
          sets[key].forEach(function (obj) {
            try { origD.call(gl, obj); freed[key]++; } catch (e) { warn("dispose-gl-" + key, e); }
          });
        }
        sets[key].clear();
      }
      restore();
      gl = null;
      return freed;
    }
    return {
      restoreGetContext: restoreGetContext,
      restore: restore,
      releaseRemaining: releaseRemaining
    };
  }

  /* Full explicit GPU, shadow-map, render-list, context, and DOM canvas disposal. */
  function dispose() {
    var rel = { geometries: 0, materials: 0, textures: 0, renderTargets: 0, shadowMaps: 0, instancedMeshes: 0, glBuffers: 0, glTextures: 0, glFramebuffers: 0, glRenderbuffers: 0, canvases: 0 };
    var seenInst = typeof Set === "function" ? new Set() : null;
    function disposeInst(mesh) {
      if (!mesh || typeof mesh.dispose !== "function") return;
      if (seenInst) { if (seenInst.has(mesh)) return; seenInst.add(mesh); }
      mesh.dispose();
      rel.instancedMeshes++;
    }
    if (_state.scene && typeof _state.scene.traverse === "function") {
      _state.scene.traverse(function (o) { if (o && o.isInstancedMesh) disposeInst(o); });
    }
    if (_state.sphInst) disposeInst(_state.sphInst);
    if (_state.boxInst) disposeInst(_state.boxInst);
    if (_state.shadowInst) disposeInst(_state.shadowInst);
    _state.geometries.forEach(function (g) { if (g && g.dispose) { g.dispose(); rel.geometries++; } });
    _state.materials.forEach(function (m) { if (m && m.dispose) { m.dispose(); rel.materials++; } });
    _state.textures.forEach(function (t) { if (t && t.dispose) { t.dispose(); rel.textures++; } });
    _state.renderTargets.forEach(function (rt) { if (rt && rt.dispose) { rt.dispose(); rel.renderTargets++; } });
    _state.geometries.length = 0; _state.materials.length = 0;
    _state.textures.length = 0; _state.renderTargets.length = 0;

    if (_state.sunLight && _state.sunLight.shadow && _state.sunLight.shadow.map) {
      if (_state.sunLight.shadow.map.dispose) _state.sunLight.shadow.map.dispose();
      _state.sunLight.shadow.map = null;
      rel.shadowMaps++;
    }
    if (_state.scene) {
      if (_state.scene.environment && _state.scene.environment.dispose) _state.scene.environment.dispose();
      _state.scene.environment = null;
      _state.scene.background = null;
      _state.scene.fog = null;
    }
    if (_state.renderer) {
      if (_state.renderer.renderLists && _state.renderer.renderLists.dispose) _state.renderer.renderLists.dispose();
      if (_state.renderer.dispose) _state.renderer.dispose();
    }
    if (_state.glTracker) {
      var glFreed = _state.glTracker.releaseRemaining();
      rel.glBuffers = glFreed.buffers;
      rel.glTextures = glFreed.textures;
      rel.glFramebuffers = glFreed.framebuffers;
      rel.glRenderbuffers = glFreed.renderbuffers;
      _state.glTracker = null;
    }
    if (_state.renderer && typeof _state.renderer.forceContextLoss === "function") {
      try { _state.renderer.forceContextLoss(); } catch (e) { warn("dispose-context", e); }
    }
    if (_state.canvas) {
      if (_state.canvas.parentNode && _state.canvas.parentNode.removeChild) _state.canvas.parentNode.removeChild(_state.canvas);
      _state.canvas.width = 0; _state.canvas.height = 0;
      rel.canvases++;
    }
    unmountVisibleCanvas();
    _state.renderer = null; _state.canvas = null; _state.scene = null; _state.camera = null;
    _state.sunLight = null; _state.hemiLight = null; _state.skyMesh = null;
    _state.boardTex = null; _state.boardCtx = null; _state.boardKey = "";
    _state.ribbonTex = null; _state.ribbonCtx = null; _state.ribbonKey = "";
    _state.sphInst = null; _state.boxInst = null; _state.shadowInst = null;
    _state.ballMesh = null; _state.ballShadow = null;
    _state.numBatter = null; _state.numPitcher = null; _state.batMesh = null;
    _state.scratchObj = null; _state.scratchCol = null; _state.emitter = null;
    _state.lastCamFov = -1; _state.lastCamAspect = -1;
    _state.built = false; _state.bootError = null; _state.youScreen = null;
    _state.draws = 0; _state.tris = 0; _state.lastFrameTs = 0;
    _state.disposedCount++;
    return rel;
  }

  root.CASportsStadium = {
    enabled: enabled, cameraFor: cameraFor, getCameraPresets: getCameraPresets,
    getOverhangBoxes: getOverhangBoxes, checkFieldClearance: checkFieldClearance,
    checkFraming: checkFraming, estimateBudgets: estimateBudgets,
    recordFrameTime: recordFrameTime, getQualityState: getQualityState,
    buildAnnularArcGeometry: buildAnnularArcGeometry,
    getSceneMeshes: function () {
      var list = [];
      if (_state.scene) _state.scene.traverse(function (o) { if (o.isMesh) list.push(o); });
      return list;
    },
    getResourceCounts: function () {
      return {
        geometries: _state.geometries.length, materials: _state.materials.length,
        textures: _state.textures.length, renderTargets: _state.renderTargets.length,
        shadowMaps: (_state.sunLight && _state.sunLight.shadow && _state.sunLight.shadow.map) ? 1 : 0,
        canvases: _state.canvas ? 1 : 0
      };
    },
    render: render, numbers: numbers,
    you: function () { return _state.youScreen; },
    draws: function () { return _state.draws || 0; },
    tris: function () { return _state.tris || 0; },
    error: function () { return _state.bootError || ""; },
    dispose: dispose
  };
})(typeof window !== "undefined" ? window : globalThis);
