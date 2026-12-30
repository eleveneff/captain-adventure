/* JOH-135 Hero Round: Clean Broadcast Night Stadium (behind ?stadium=1)
 * Shared module usable by both legacy (ballgame.js) and core (sports-core.js)
 * sports paths. Strictly WebGL2 / three.js r186, no build step, separate
 * canvas & WebGL context so the island renderer & scene.environment stay untouched.
 *
 * Art direction:
 * - Super Mega Baseball 2 figure-ground separation: crisp bright turf/dirt
 *   diamond against darker, lower-contrast slate/navy stands.
 * - Mario Superstar Baseball open-horizon composition: low stepped outfield
 *   wall, clean stepped CF terrace, single focal landmark (slim videoboard +
 *   LED ribbon), generous night sky breathing room.
 * - Broadcast night lighting hierarchy: 1 shadow DirectionalLight (1024 PCFSoft),
 *   1 HemisphereLight, 4 slim high-mounted perimeter light towers angled down.
 * - No-overhang camera rule (59e6e343): ZERO stand/roof/canopy underside in the
 *   top 35% of any gameplay or replay camera; clear lower-left dugout corner.
 */
(function (root) {
  "use strict";

  var HOME = [0, 0], FIRST = [63.64, 63.64], SECOND = [0, 127.28], THIRD = [-63.64, 63.64];
  var MOUND = [0, 60.5];
  var WALL_R = 328;
  var BODY = 1.72;

  /* Overhang / architectural bounding boxes exported for zero-browser Node
   * framing verification at 1194x834 and 1440x900 across every camera preset. */
  var STAND_SPECS = {
    homeBowl: {
      id: "home-bowl",
      kind: "stand",
      r0: 21,
      step: 1.5,
      rise: 0.36,
      rows: 4,
      ang0: Math.PI - 0.72,
      ang1: Math.PI + 0.72,
      topRail: 0.18
    },
    firstBaseBowl: {
      id: "first-base-bowl",
      kind: "stand",
      sign: 1,
      t0: 54,
      t1: 204,
      off0: 26,
      step: 2.9,
      rise: 0.78,
      rows: 6
    },
    thirdBaseBowl: {
      id: "third-base-bowl",
      kind: "stand",
      sign: -1,
      t0: 54,
      t1: 204,
      off0: 26,
      step: 2.9,
      rise: 0.78,
      rows: 6
    },
    dugoutFirst: {
      id: "dugout-first",
      kind: "dugout",
      sign: 1,
      t0: 126,
      t1: 162,
      off: 20,
      height: 2.15,
      depth: 4.2
    },
    dugoutThird: {
      id: "dugout-third",
      kind: "dugout",
      sign: -1,
      t0: 126,
      t1: 162,
      off: 20,
      height: 2.15,
      depth: 4.2
    },
    leftAlleyTerrace: {
      id: "outfield-terrace-left",
      kind: "stand",
      r0: WALL_R + 10,
      step: 3.6,
      rise: 0.72,
      rows: 4,
      ang0: -0.74,
      ang1: -0.26
    },
    rightAlleyTerrace: {
      id: "outfield-terrace-right",
      kind: "stand",
      r0: WALL_R + 10,
      step: 3.6,
      rise: 0.72,
      rows: 4,
      ang0: 0.26,
      ang1: 0.74
    },
    videoboard: {
      id: "videoboard-main",
      kind: "landmark",
      x: 0,
      z: WALL_R + 18,
      w: 44,
      y0: 10.5,
      y1: 24.5,
      d: 1.6
    },
    towers: [
      { id: "tower-lf", x: -215, z: 342, h: 52 },
      { id: "tower-rf", x: 215, z: 342, h: 52 },
      { id: "tower-3b", x: -138, z: -26, h: 50 },
      { id: "tower-1b", x: 138, z: -26, h: 50 }
    ]
  };

  /* Quality ladder (Round 3 hooks stubbed cleanly). */
  var QUALITY_TIERS = {
    high: { name: "high", shadowMap: true, shadowSize: 1024, pixelRatioCap: 2.0, bloomEnabled: false, crowdTier: "off" },
    medium: { name: "medium", shadowMap: true, shadowSize: 1024, pixelRatioCap: 1.5, bloomEnabled: false, crowdTier: "off" },
    low: { name: "low", shadowMap: false, shadowSize: 512, pixelRatioCap: 1.0, bloomEnabled: false, crowdTier: "off" }
  };

  var _state = {
    renderer: null,
    canvas: null,
    scene: null,
    camera: null,
    sunLight: null,
    hemiLight: null,
    skyMesh: null,
    boardTex: null,
    boardCtx: null,
    boardCanvas: null,
    boardKey: "",
    ribbonTex: null,
    ribbonCtx: null,
    ribbonCanvas: null,
    ribbonKey: "",
    playerMeshes: [],
    ballMesh: null,
    ballShadow: null,
    trailMeshes: [],
    geometries: [],
    materials: [],
    textures: [],
    built: false,
    bootError: null,
    youScreen: null,
    draws: 0,
    tris: 0,
    tier: "high",
    avgFrameMs: 16.6,
    slowFrames: 0,
    lastFrameTs: 0,
    tierLog: [],
    disposedCount: 0
  };

  function warn(tag, err) {
    if (typeof console !== "undefined" && console.warn) {
      console.warn("[sports-stadium:" + tag + "]", err && err.message ? err.message : err);
    }
  }

  /* Strict ?stadium=1 feature flag check. Default off -> clean fallback. */
  function enabled() {
    if (root.CA_STADIUM_FLAG === true || root.CA_STADIUM_FLAG === "1") return true;
    if (root.CA_STADIUM_FLAG === false || root.CA_STADIUM_FLAG === "0") return false;
    var search = "";
    try {
      search = (root.location && typeof root.location.search === "string") ? root.location.search : "";
    } catch (e) {
      warn("flag-read", e);
      return false;
    }
    if (!search) return false;
    return /(?:^|[?&])stadium=1(?:&|$)/.test(search);
  }

  /* Exact camera presets matching ballgame.js / ballpark3d.js. */
  function cameraFor(st) {
    st = st || { phase: "pitch" };
    if (st.cam === "park" || st.phase === "park") {
      return { name: "fielding", eye: [0, 36, -46], at: [0, 4, 210], fov: 1.02 };
    }
    if (st.cam === "crowd" || st.phase === "crowd") {
      return { name: "crowd", eye: [10, 5.2, -28], at: [-8, 2.8, -58], fov: 0.5 };
    }
    if ((st.phase === "replay" || st.cam === "replay") && st.camEye && st.camAt) {
      return { name: "replay", eye: st.camEye, at: st.camAt, fov: 0.62 };
    }
    if (st.phase === "replay" || st.cam === "replay") {
      return { name: "replay", eye: [2, 20, -48], at: [0, 5, 260], fov: 0.68 };
    }
    if ((st.cam === "follow" || st.phase === "live" || st.phase === "celebrate") && st.camEye && st.camAt) {
      return { name: "follow", eye: st.camEye, at: st.camAt, fov: 0.62 };
    }
    if (st.cam === "follow" || st.phase === "live") {
      return { name: "follow", eye: [55, 20, 230], at: [-8, 8, 340], fov: 0.7 };
    }
    if (st.phase === "bat") {
      return { name: "batter", eye: [72, 7.8, 6], at: [-2, 4.2, -4], fov: 0.54 };
    }
    if (st.phase === "field") {
      return { name: "fielding", eye: [0, 36, -46], at: [0, 4, 210], fov: 1.02 };
    }
    return { name: "pitcher", eye: [0.5, 42, 180], at: [1.5, 4, 20], fov: 0.28 };
  }

  function getCameraPresets() {
    return [
      { name: "batter", eye: [72, 7.8, 6], at: [-2, 4.2, -4], fov: 0.54, target: [0, 1.5, 0] },
      { name: "pitcher", eye: [0.5, 42, 180], at: [1.5, 4, 20], fov: 0.28, target: [0, 2, 0] },
      { name: "follow", eye: [55, 20, 230], at: [-8, 8, 340], fov: 0.7, target: [0, 10, 260] },
      { name: "fielding", eye: [0, 36, -46], at: [0, 4, 210], fov: 1.02, target: [0, 2, 140] },
      { name: "replay", eye: [2, 20, -48], at: [0, 5, 260], fov: 0.68, target: [0, 4, 200] }
    ];
  }

  /* Pure-math matrix helpers (usable in zero-browser Node tests). */
  function matLookAt(eye, at) {
    var zx = eye[0] - at[0], zy = eye[1] - at[1], zz = eye[2] - at[2];
    var zl = Math.hypot(zx, zy, zz) || 1;
    zx /= zl; zy /= zl; zz /= zl;
    var xx = zz, xy = 0, xz = -zx;
    var xl = Math.hypot(xx, xy, xz) || 1;
    xx /= xl; xy /= xl; xz /= xl;
    var yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return [
      xx, yx, zx, 0,
      xy, yy, zy, 0,
      xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
      1
    ];
  }

  function matPerspective(fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2);
    var nf = 1 / (near - far);
    return [
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0
    ];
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
    return {
      u: (ndcX + 1) * 0.5,
      v: (1 - ndcY) * 0.5,
      ndcX: ndcX,
      ndcY: ndcY,
      ndcZ: ndcZ,
      w: cw
    };
  }

  /* Compute exact world-space AABBs for every stand, roof/fascia, and dugout. */
  function aabbFromPoints(id, kind, pts) {
    var minX = Infinity, minY = Infinity, minZ = Infinity;
    var maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i];
      if (p[0] < minX) minX = p[0];
      if (p[1] < minY) minY = p[1];
      if (p[2] < minZ) minZ = p[2];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] > maxY) maxY = p[1];
      if (p[2] > maxZ) maxZ = p[2];
    }
    return { id: id, kind: kind, min: [minX, minY, minZ], max: [maxX, maxY, maxZ] };
  }

  function sidelineBasis(sign) {
    var s = sign > 0 ? 1 : -1;
    var k = 0.70710678;
    var d = [s * k, k];
    var out = [s * k, -k];
    return {
      d: d,
      out: out,
      yaw: Math.atan2(d[0], d[1]),
      at: function (t, off) { return [d[0] * t + out[0] * off, d[1] * t + out[1] * off]; }
    };
  }

  function sidelineCorners(sign, t0, t1, off0, off1, y0, y1) {
    var b = sidelineBasis(sign);
    var pts = [];
    var ts = [t0, t1], offs = [off0, off1], ys = [y0, y1];
    for (var ti = 0; ti < 2; ti++) {
      for (var oi = 0; oi < 2; oi++) {
        var xz = b.at(ts[ti], offs[oi]);
        for (var yi = 0; yi < 2; yi++) {
          pts.push([xz[0], ys[yi], xz[1]]);
        }
      }
    }
    return pts;
  }

  function arcBoxes(spec, segs) {
    var boxes = [];
    var r1 = spec.r0 + spec.rows * spec.step;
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
    var boxes = [];
    boxes = boxes.concat(arcBoxes(STAND_SPECS.homeBowl, 6));
    var fb = STAND_SPECS.firstBaseBowl;
    boxes.push(aabbFromPoints(fb.id, fb.kind, sidelineCorners(fb.sign, fb.t0, fb.t1, fb.off0, fb.off0 + fb.rows * fb.step, 0, fb.rows * fb.rise + 0.35)));
    var tb = STAND_SPECS.thirdBaseBowl;
    boxes.push(aabbFromPoints(tb.id, tb.kind, sidelineCorners(tb.sign, tb.t0, tb.t1, tb.off0, tb.off0 + tb.rows * tb.step, 0, tb.rows * tb.rise + 0.35)));
    var df = STAND_SPECS.dugoutFirst;
    boxes.push(aabbFromPoints(df.id, df.kind, sidelineCorners(df.sign, df.t0, df.t1, df.off, df.off + df.depth, 0, df.height)));
    var dt = STAND_SPECS.dugoutThird;
    boxes.push(aabbFromPoints(dt.id, dt.kind, sidelineCorners(dt.sign, dt.t0, dt.t1, dt.off, dt.off + dt.depth, 0, dt.height)));
    boxes = boxes.concat(arcBoxes(STAND_SPECS.leftAlleyTerrace, 3));
    boxes = boxes.concat(arcBoxes(STAND_SPECS.rightAlleyTerrace, 3));
    return boxes;
  }

  var AABB_EDGES = [
    [0, 1], [2, 3], [4, 5], [6, 7],
    [0, 2], [1, 3], [4, 6], [5, 7],
    [0, 4], [1, 5], [2, 6], [3, 7]
  ];

  function boxSamplePoints(b) {
    var xs = [b.min[0], b.max[0]], ys = [b.min[1], b.max[1]], zs = [b.min[2], b.max[2]];
    var corners = [];
    for (var i = 0; i < 2; i++) {
      for (var j = 0; j < 2; j++) {
        for (var k = 0; k < 2; k++) {
          corners.push([xs[i], ys[j], zs[k]]);
        }
      }
    }
    var pts = corners.slice();
    var ts = [0.25, 0.5, 0.75];
    for (var e = 0; e < AABB_EDGES.length; e++) {
      var a = corners[AABB_EDGES[e][0]], c = corners[AABB_EDGES[e][1]];
      for (var ti = 0; ti < ts.length; ti++) {
        var u = ts[ti];
        pts.push([a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u, a[2] + (c[2] - a[2]) * u]);
      }
    }
    return pts;
  }

  /* Ray vs AABB intersection test: checks whether a box sits between cam eye and field target. */
  function rayHitsBox(eye, target, box) {
    var dx = target[0] - eye[0], dy = target[1] - eye[1], dz = target[2] - eye[2];
    var tMin = 0.01, tMax = 0.99;
    var axes = [[eye[0], dx, box.min[0], box.max[0]], [eye[1], dy, box.min[1], box.max[1]], [eye[2], dz, box.min[2], box.max[2]]];
    for (var i = 0; i < 3; i++) {
      var o = axes[i][0], d = axes[i][1], mn = axes[i][2], mx = axes[i][3];
      if (Math.abs(d) < 1e-6) {
        if (o < mn || o > mx) return false;
      } else {
        var t1 = (mn - o) / d;
        var t2 = (mx - o) / d;
        if (t1 > t2) { var tmp = t1; t1 = t2; t2 = tmp; }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) return false;
      }
    }
    return true;
  }

  /* Zero-browser framing check across every camera preset & viewport.
   * Rules (59e6e343):
   * 1) NO stand/roof/overhang box lands above 65% height (v < 0.35, i.e., top 35%)
   *    on the left or right thirds (u <= 0.333 || u >= 0.667) of any gameplay/replay camera.
   * 2) NO stand/dugout box lies along the sightline between camera eye and target.
   * 3) Dugout wall does NOT block the lower-left corner (u < 0.25 && v > 0.68).
   */
  function checkFraming(viewports) {
    viewports = viewports || [[1194, 834], [1440, 900]];
    var presets = getCameraPresets();
    var boxes = getOverhangBoxes();
    var issues = [];
    var checks = 0;
    for (var vi = 0; vi < viewports.length; vi++) {
      var vw = viewports[vi][0], vh = viewports[vi][1];
      var aspect = vw / vh;
      for (var pi = 0; pi < presets.length; pi++) {
        var cam = presets[pi];
        var vp = matMul(matPerspective(cam.fov, aspect, 0.4, 1200), matLookAt(cam.eye, cam.at));
        for (var bi = 0; bi < boxes.length; bi++) {
          var box = boxes[bi];
          checks++;
          if (rayHitsBox(cam.eye, cam.target, box)) {
            issues.push({
              viewport: vw + "x" + vh,
              camera: cam.name,
              box: box.id,
              rule: "sightline-blocked",
              detail: box.id + " lies between camera eye and field target"
            });
          }
          var corners = boxSamplePoints(box);
          var minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
          var visible = 0;
          for (var ci = 0; ci < corners.length; ci++) {
            var p = projectPoint(vp, corners[ci][0], corners[ci][1], corners[ci][2]);
            if (!p || p.ndcZ < -1 || p.ndcZ > 1) continue;
            if (p.u >= -0.05 && p.u <= 1.05 && p.v >= -0.05 && p.v <= 1.05) {
              visible++;
              if (p.u < minU) minU = p.u;
              if (p.u > maxU) maxU = p.u;
              if (p.v < minV) minV = p.v;
              if (p.v > maxV) maxV = p.v;
            }
          }
          if (!visible) continue;
          var onSideThird = minU < 0.333 || maxU > 0.667;
          if (box.kind === "stand" && onSideThird && minV < 0.35) {
            issues.push({
              viewport: vw + "x" + vh,
              camera: cam.name,
              box: box.id,
              rule: "top-35-overhang",
              detail: "minV=" + minV.toFixed(3) + " u=[" + minU.toFixed(2) + "," + maxU.toFixed(2) + "]"
            });
          }
          if (box.kind === "dugout" && minU < 0.25 && maxV > 0.68 && minV < 0.92 && maxU > 0.02) {
            issues.push({
              viewport: vw + "x" + vh,
              camera: cam.name,
              box: box.id,
              rule: "lower-left-dugout",
              detail: "u=[" + minU.toFixed(2) + "," + maxU.toFixed(2) + "] v=[" + minV.toFixed(2) + "," + maxV.toFixed(2) + "]"
            });
          }
        }
      }
    }
    return { ok: issues.length === 0, checks: checks, issues: issues };
  }

  /* Procedural CanvasTexture helpers with explicit tracking for clean dispose(). */
  function trackGeo(g) { _state.geometries.push(g); return g; }
  function trackMat(m) { _state.materials.push(m); return m; }
  function trackTex(t) { _state.textures.push(t); return t; }

  function makeCanvas(w, h) {
    var doc = root.document;
    if (!doc || typeof doc.createElement !== "function") return null;
    var c = doc.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }

  function makeNightSkyTexture(THREE) {
    var c = makeCanvas(512, 256);
    if (!c) return null;
    var ctx = c.getContext("2d");
    var grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, "#050b18");
    grad.addColorStop(0.38, "#0c1b36");
    grad.addColorStop(0.68, "#162d52");
    grad.addColorStop(0.92, "#203e6b");
    grad.addColorStop(1.0, "#193052");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    /* Subtle high-altitude stars (kept faint so ball tracking stays crisp). */
    ctx.fillStyle = "rgba(220,235,255,0.45)";
    for (var i = 0; i < 42; i++) {
      var sx = ((i * 97 + 31) % 508) + 2;
      var sy = ((i * 53 + 17) % 108) + 6;
      var r = (i % 5 === 0) ? 1.2 : 0.7;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return trackTex(tex);
  }

  function makeTurfTexture(THREE) {
    var c = makeCanvas(512, 512);
    if (!c) return null;
    var ctx = c.getContext("2d");
    var bandCount = 12;
    var bw = 512 / bandCount;
    for (var i = 0; i < bandCount; i++) {
      ctx.fillStyle = (i % 2 === 0) ? "#2b8a44" : "#24793a";
      ctx.fillRect(i * bw, 0, bw + 1, 512);
    }
    /* Subtle broadcast mowing sheen cross-bands */
    ctx.fillStyle = "rgba(255,255,255,0.035)";
    for (var j = 0; j < 10; j += 2) {
      ctx.fillRect(0, j * 51.2, 512, 51.2);
    }
    /* Fine turf grain */
    ctx.fillStyle = "rgba(12,48,20,0.09)";
    for (var k = 0; k < 220; k++) {
      var gx = (k * 73) % 512;
      var gy = (k * 139) % 512;
      ctx.fillRect(gx, gy, 3, 2);
    }
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    tex.colorSpace = THREE.SRGBColorSpace;
    return trackTex(tex);
  }

  function makeDirtTexture(THREE) {
    var c = makeCanvas(256, 256);
    if (!c) return null;
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#b57a4a";
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = "rgba(130,78,38,0.16)";
    for (var i = 0; i < 180; i++) {
      ctx.fillRect((i * 59) % 256, (i * 97) % 256, 4, 2);
    }
    ctx.fillStyle = "rgba(235,190,140,0.10)";
    for (var j = 0; j < 120; j++) {
      ctx.fillRect((j * 83) % 256, (j * 41) % 256, 3, 3);
    }
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.colorSpace = THREE.SRGBColorSpace;
    return trackTex(tex);
  }

  function makeStandTexture(THREE) {
    var c = makeCanvas(256, 256);
    if (!c) return null;
    var ctx = c.getContext("2d");
    /* Crisp dark-slate/navy seating rows with subtle horizontal seams. */
    ctx.fillStyle = "#192538";
    ctx.fillRect(0, 0, 256, 256);
    for (var r = 0; r < 16; r++) {
      var y = r * 16;
      ctx.fillStyle = (r % 2 === 0) ? "#21314a" : "#1a273c";
      ctx.fillRect(0, y, 256, 12);
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.fillRect(0, y, 256, 2);
      ctx.fillStyle = "rgba(5,10,20,0.45)";
      ctx.fillRect(0, y + 12, 256, 4);
    }
    /* Crisp vertical aisle steps */
    ctx.fillStyle = "rgba(180,198,220,0.18)";
    ctx.fillRect(42, 0, 6, 256);
    ctx.fillRect(126, 0, 6, 256);
    ctx.fillRect(210, 0, 6, 256);
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    return trackTex(tex);
  }

  function makeWallTexture(THREE, wallHex) {
    var c = makeCanvas(512, 128);
    if (!c) return null;
    var ctx = c.getContext("2d");
    ctx.fillStyle = wallHex || "#12324f";
    ctx.fillRect(0, 0, 512, 128);
    /* Crisp vertical pad seams */
    ctx.fillStyle = "rgba(255,255,255,0.09)";
    for (var i = 0; i < 16; i++) {
      ctx.fillRect(i * 32, 0, 2, 128);
    }
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fillRect(0, 96, 512, 32);
    /* Distance marks painted cleanly */
    ctx.fillStyle = "rgba(250,248,236,0.92)";
    ctx.font = "800 28px Trebuchet MS, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("330", 54, 48);
    ctx.fillText("410", 256, 48);
    ctx.fillText("330", 458, 48);
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return trackTex(tex);
  }

  function makeBoardTexture(THREE) {
    var c = makeCanvas(512, 192);
    if (!c) return null;
    _state.boardCanvas = c;
    _state.boardCtx = c.getContext("2d");
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    _state.boardTex = trackTex(tex);
    paintVideoboard(null);
    return _state.boardTex;
  }

  function paintVideoboard(st) {
    var ctx = _state.boardCtx;
    if (!ctx || !_state.boardTex) return;
    var S = root.CASports;
    var clubId = (st && st.clubId) || "gulls";
    var oppId = (st && st.oppId) || "gladiators";
    var pk = (S && S.ballpark) ? S.ballpark(clubId) : { stadium: "HARBOR STADIUM", bezel: "#10b981", plaqueBorder: "#38bdf8" };
    var homeScore = st ? (st.home || 0) : 0;
    var awayScore = st ? (st.away || 0) : 0;
    var inning = st ? (st.inning || 1) : 1;
    var batterName = (st && (st.batterName || (st.club && st.club.name) || clubId)) ? String((st.batterName || clubId)).toUpperCase().slice(0, 14) : "CAPTAIN";
    var key = [clubId, oppId, homeScore, awayScore, inning, batterName].join("|");
    if (key === _state.boardKey) return;
    _state.boardKey = key;

    ctx.fillStyle = "#081224";
    ctx.fillRect(0, 0, 512, 192);
    /* Crisp top team-color accent bar */
    ctx.fillStyle = pk.bezel || "#10b981";
    ctx.fillRect(0, 0, 512, 10);
    ctx.fillStyle = "#10213d";
    ctx.fillRect(14, 22, 484, 154);
    ctx.strokeStyle = pk.plaqueBorder || "#38bdf8";
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 22, 484, 154);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#f8fafc";
    ctx.font = "900 22px Trebuchet MS, system-ui, sans-serif";
    ctx.fillText(String(pk.stadium || "HARBOR STADIUM").toUpperCase(), 256, 46);

    /* Score columns */
    ctx.fillStyle = "#94a3b8";
    ctx.font = "700 18px Trebuchet MS, system-ui, sans-serif";
    ctx.fillText(String(oppId).toUpperCase().slice(0, 10), 118, 84);
    ctx.fillText("INN " + inning, 256, 84);
    ctx.fillText(String(clubId).toUpperCase().slice(0, 10), 394, 84);

    ctx.fillStyle = "#fde047";
    ctx.font = "900 44px Trebuchet MS, system-ui, sans-serif";
    ctx.fillText(String(awayScore), 118, 126);
    ctx.fillText(String(homeScore), 394, 126);
    ctx.fillStyle = "#38bdf8";
    ctx.font = "800 22px Trebuchet MS, system-ui, sans-serif";
    ctx.fillText("LIVE", 256, 124);

    ctx.fillStyle = "#e2e8f0";
    ctx.font = "700 18px Trebuchet MS, system-ui, sans-serif";
    ctx.fillText("AT BAT: " + batterName, 256, 160);
    _state.boardTex.needsUpdate = true;
  }

  function makeRibbonTexture(THREE) {
    var c = makeCanvas(512, 48);
    if (!c) return null;
    _state.ribbonCanvas = c;
    _state.ribbonCtx = c.getContext("2d");
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    _state.ribbonTex = trackTex(tex);
    paintRibbon(null);
    return _state.ribbonTex;
  }

  function paintRibbon(st) {
    var ctx = _state.ribbonCtx;
    if (!ctx || !_state.ribbonTex) return;
    var homeScore = st ? (st.home || 0) : 0;
    var awayScore = st ? (st.away || 0) : 0;
    var playerName = (st && st.batterName) ? String(st.batterName).toUpperCase().slice(0, 12) : "CAPTAIN";
    var key = homeScore + "-" + awayScore + "-" + playerName;
    if (key === _state.ribbonKey) return;
    _state.ribbonKey = key;

    ctx.fillStyle = "#0a162c";
    ctx.fillRect(0, 0, 512, 48);
    ctx.fillStyle = "#ffd23f";
    ctx.fillRect(0, 0, 512, 4);
    ctx.fillRect(0, 44, 512, 4);
    ctx.fillStyle = "#f8fafc";
    ctx.font = "900 22px Trebuchet MS, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(playerName + "   •   " + awayScore + " - " + homeScore + "   •   NIGHT GAME", 256, 24);
    _state.ribbonTex.needsUpdate = true;
  }

  /* True hollow annular-arc solid (ZERO center-origin pie-wedge vertices).
   * Every vertex lies strictly at r = rInner or r = rOuter. */
  function buildAnnularArcGeometry(THREE, rInner, rOuter, yBottom, yTop, ang0, ang1, segs) {
    var pos = [], nrm = [], uv = [], idx = [];
    var span = ang1 - ang0;
    function pushQuad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, nx, ny, nz, u0, u1, v0, v1) {
      var base = pos.length / 3;
      pos.push(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz);
      nrm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
      uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
      idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
    for (var i = 0; i < segs; i++) {
      var u0 = i / segs, u1 = (i + 1) / segs;
      var a0 = ang0 + span * u0, a1 = ang0 + span * u1;
      var s0 = Math.sin(a0), c0 = Math.cos(a0);
      var s1 = Math.sin(a1), c1 = Math.cos(a1);
      var midA = (a0 + a1) * 0.5;
      var mnX = Math.sin(midA), mnZ = Math.cos(midA);
      // Inner riser (facing inward toward diamond)
      pushQuad(s0 * rInner, yBottom, c0 * rInner, s1 * rInner, yBottom, c1 * rInner, s1 * rInner, yTop, c1 * rInner, s0 * rInner, yTop, c0 * rInner, -mnX, 0, -mnZ, u0, u1, 0, 1);
      // Outer riser (facing outward)
      pushQuad(s1 * rOuter, yBottom, c1 * rOuter, s0 * rOuter, yBottom, c0 * rOuter, s0 * rOuter, yTop, c0 * rOuter, s1 * rOuter, yTop, c1 * rOuter, mnX, 0, mnZ, u0, u1, 0, 1);
      // Top tread (facing +Y)
      pushQuad(s0 * rInner, yTop, c0 * rInner, s1 * rInner, yTop, c1 * rInner, s1 * rOuter, yTop, c1 * rOuter, s0 * rOuter, yTop, c0 * rOuter, 0, 1, 0, u0, u1, 0, 1);
    }
    // Start end cap (at ang0)
    var sa0 = Math.sin(ang0), ca0 = Math.cos(ang0);
    pushQuad(sa0 * rOuter, yBottom, ca0 * rOuter, sa0 * rInner, yBottom, ca0 * rInner, sa0 * rInner, yTop, ca0 * rInner, sa0 * rOuter, yTop, ca0 * rOuter, -ca0, 0, sa0, 0, 1, 0, 1);
    // End cap (at ang1)
    var sa1 = Math.sin(ang1), ca1 = Math.cos(ang1);
    pushQuad(sa1 * rInner, yBottom, ca1 * rInner, sa1 * rOuter, yBottom, ca1 * rOuter, sa1 * rOuter, yTop, ca1 * rOuter, sa1 * rInner, yTop, ca1 * rInner, ca1, 0, -sa1, 0, 1, 0, 1);

    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    return trackGeo(geo);
  }

  /* Build the architectural stadium scene in Three.js r186. */
  function buildScene() {
    var THREE = root.THREE;
    if (!THREE) { _state.bootError = "missing-three"; return false; }
    var doc = root.document;
    if (!doc || typeof doc.createElement !== "function") { _state.bootError = "missing-dom"; return false; }

    var canvas = doc.createElement("canvas");
    canvas.width = 960;
    canvas.height = 600;
    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true,
        powerPreference: "high-performance"
      });
    } catch (e) {
      _state.bootError = "webgl2-init:" + (e && e.message ? e.message : e);
      warn("webgl2-init", e);
      return false;
    }
    var tierCfg = QUALITY_TIERS[_state.tier] || QUALITY_TIERS.high;
    renderer.setPixelRatio(Math.min((root.devicePixelRatio || 1), tierCfg.pixelRatioCap));
    renderer.setSize(960, 600, false);
    renderer.shadowMap.enabled = tierCfg.shadowMap;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;

    var scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c1b36);
    /* Matched atmospheric haze separating midground bowl, towers, and night sky. */
    scene.fog = new THREE.FogExp2(0x162a48, 0.00145);

    var camera = new THREE.PerspectiveCamera(40, 960 / 600, 0.4, 1200);

    /* Lighting hierarchy: 1 shadow DirectionalLight + 1 HemisphereLight. */
    var hemi = new THREE.HemisphereLight(0x3a5a8a, 0x16241d, 0.62);
    scene.add(hemi);

    var key = new THREE.DirectionalLight(0xfff5e4, 2.35);
    key.position.set(165, 220, 145);
    key.castShadow = tierCfg.shadowMap;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 20;
    key.shadow.camera.far = 680;
    var sc = 195;
    key.shadow.camera.left = -sc;
    key.shadow.camera.right = sc;
    key.shadow.camera.top = sc;
    key.shadow.camera.bottom = -sc;
    key.shadow.bias = -0.0005;
    scene.add(key);

    /* Procedural night sky dome */
    var skyTex = makeNightSkyTexture(THREE);
    var skyGeo = trackGeo(new THREE.SphereGeometry(760, 24, 16));
    var skyMat = trackMat(new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }));
    var sky = new THREE.Mesh(skyGeo, skyMat);
    scene.add(sky);

    /* Baked turf field, warning track, dirt diamond, mound, foul lines */
    var turfTex = makeTurfTexture(THREE);
    var turfMat = trackMat(new THREE.MeshStandardMaterial({ map: turfTex, roughness: 0.9, metalness: 0.0 }));
    var turfGeo = trackGeo(new THREE.CircleGeometry(WALL_R + 120, 48));
    var turf = new THREE.Mesh(turfGeo, turfMat);
    turf.rotation.x = -Math.PI / 2;
    turf.receiveShadow = true;
    scene.add(turf);

    var dirtTex = makeDirtTexture(THREE);
    var dirtMat = trackMat(new THREE.MeshStandardMaterial({ map: dirtTex, roughness: 0.96, metalness: 0.0 }));

    /* Infield dirt diamond + base cutout discs */
    var diamondGeo = trackGeo(new THREE.RingGeometry(0, 96, 4));
    var diamond = new THREE.Mesh(diamondGeo, dirtMat);
    diamond.rotation.x = -Math.PI / 2;
    diamond.rotation.z = Math.PI / 4;
    diamond.position.set(0, 0.06, 63.64);
    diamond.receiveShadow = true;
    scene.add(diamond);

    /* Warning track arc */
    var wtGeo = trackGeo(new THREE.RingGeometry(WALL_R - 14, WALL_R + 1.5, 42, 1, -0.82, 1.64));
    var wt = new THREE.Mesh(wtGeo, dirtMat);
    wt.rotation.x = -Math.PI / 2;
    wt.rotation.z = Math.PI / 2;
    wt.position.y = 0.05;
    wt.receiveShadow = true;
    scene.add(wt);

    /* Home plate dirt circle & mound */
    var hpGeo = trackGeo(new THREE.CircleGeometry(13, 20));
    var hpDirt = new THREE.Mesh(hpGeo, dirtMat);
    hpDirt.rotation.x = -Math.PI / 2;
    hpDirt.position.set(0, 0.08, 0);
    hpDirt.receiveShadow = true;
    scene.add(hpDirt);

    var moundGeo = trackGeo(new THREE.ConeGeometry(9.2, 1.15, 20));
    var mound = new THREE.Mesh(moundGeo, dirtMat);
    mound.position.set(MOUND[0], 0.56, MOUND[1]);
    mound.receiveShadow = true;
    scene.add(mound);

    /* Crisp white chalk decals (foul lines, bases, pitching rubber, batters boxes) */
    var chalkMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf6f7f8 }));
    var lineGeo = trackGeo(new THREE.BoxGeometry(0.55, 0.08, WALL_R));
    [-1, 1].forEach(function (sign) {
      var line = new THREE.Mesh(lineGeo, chalkMat);
      var ang = sign * Math.PI / 4;
      line.rotation.y = ang;
      line.position.set(Math.sin(ang) * WALL_R * 0.5, 0.09, Math.cos(ang) * WALL_R * 0.5);
      scene.add(line);
    });

    var bagGeo = trackGeo(new THREE.BoxGeometry(2.2, 0.28, 2.2));
    [HOME, FIRST, SECOND, THIRD].forEach(function (b) {
      var bag = new THREE.Mesh(bagGeo, chalkMat);
      bag.rotation.y = Math.PI / 4;
      bag.position.set(b[0], 0.14, b[1]);
      bag.castShadow = true;
      scene.add(bag);
    });

    /* Crisp stepped outfield wall with CanvasTexture pad seams + yellow cap rail */
    var wallTex = makeWallTexture(THREE, "#112f4c");
    var wallMat = trackMat(new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.72, metalness: 0.08, side: THREE.DoubleSide }));
    var capMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffd23f }));
    var wallSegs = 28;
    var wallGeo = trackGeo(new THREE.CylinderGeometry(WALL_R, WALL_R, 9.2, wallSegs, 1, true, -0.80, 1.60));
    var wall = new THREE.Mesh(wallGeo, wallMat);
    wall.position.y = 4.6;
    wall.receiveShadow = true;
    scene.add(wall);

    var capGeo = trackGeo(new THREE.CylinderGeometry(WALL_R - 0.15, WALL_R - 0.15, 0.55, wallSegs, 1, true, -0.80, 1.60));
    var cap = new THREE.Mesh(capGeo, capMat);
    cap.position.y = 9.45;
    scene.add(cap);

    /* Slender yellow foul poles */
    var poleGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.52, 34, 8));
    [-1, 1].forEach(function (sign) {
      var ang = sign * Math.PI / 4;
      var pole = new THREE.Mesh(poleGeo, capMat);
      pole.position.set(Math.sin(ang) * (WALL_R - 2), 17, Math.cos(ang) * (WALL_R - 2));
      scene.add(pole);
    });

    /* Dark slate/navy stand material + warm concourse strip + slim steel trim */
    var standTex = makeStandTexture(THREE);
    var standMat = trackMat(new THREE.MeshStandardMaterial({ map: standTex, roughness: 0.88, metalness: 0.06 }));
    var steelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2c3b52, roughness: 0.45, metalness: 0.55 }));
    var glowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf4b860 }));

    /* Open-air stepped home bowl (true hollow annular arcs — NO center wedge caps!). */
    var hb = STAND_SPECS.homeBowl;
    for (var r = 0; r < hb.rows; r++) {
      var rInner = hb.r0 + r * hb.step;
      var yH = (r + 1) * hb.rise;
      var arcGeo = buildAnnularArcGeometry(THREE, rInner, rInner + hb.step, 0, yH, hb.ang0, hb.ang1, 16);
      var arcMesh = new THREE.Mesh(arcGeo, standMat);
      arcMesh.name = hb.id + "-row-" + r;
      arcMesh.userData = { bowlId: hb.id, rInner: rInner, rOuter: rInner + hb.step };
      scene.add(arcMesh);
    }
    /* Slim concourse glow strip behind home bowl */
    var concR = hb.r0 + hb.rows * hb.step + 0.3;
    var concGeo = trackGeo(new THREE.CylinderGeometry(concR, concR, 0.42, 16, 1, true, hb.ang0, hb.ang1 - hb.ang0));
    var conc = new THREE.Mesh(concGeo, glowMat);
    conc.position.y = hb.rows * hb.rise - 0.6;
    scene.add(conc);

    /* Sleek stepped 1st & 3rd base sideline stands + slim steel fascia ribs */
    [STAND_SPECS.firstBaseBowl, STAND_SPECS.thirdBaseBowl].forEach(function (sb) {
      var b = sidelineBasis(sb.sign);
      var len = sb.t1 - sb.t0;
      var midT = (sb.t0 + sb.t1) * 0.5;
      for (var t = 0; t < sb.rows; t++) {
        var xz = b.at(midT, sb.off0 + (t + 0.5) * sb.step);
        var h = (t + 1) * sb.rise;
        var sGeo = trackGeo(new THREE.BoxGeometry(sb.step - 0.1, h, len));
        var sMesh = new THREE.Mesh(sGeo, standMat);
        sMesh.rotation.y = b.yaw;
        sMesh.position.set(xz[0], h * 0.5, xz[1]);
        scene.add(sMesh);
      }
      var rxz = b.at(midT, sb.off0 + sb.rows * sb.step);
      var railGeo = trackGeo(new THREE.BoxGeometry(0.35, 0.35, len));
      var rail = new THREE.Mesh(railGeo, steelMat);
      rail.rotation.y = b.yaw;
      rail.position.set(rxz[0], sb.rows * sb.rise + 0.25, rxz[1]);
      scene.add(rail);
    });

    /* Proportional low dugouts with slim front architectural stanchions. */
    var postGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 2.05, 6));
    [STAND_SPECS.dugoutFirst, STAND_SPECS.dugoutThird].forEach(function (dg) {
      var b = sidelineBasis(dg.sign);
      var len = dg.t1 - dg.t0;
      var midT = (dg.t0 + dg.t1) * 0.5;
      var cxz = b.at(midT, dg.off + dg.depth * 0.5);
      var bodyGeo = trackGeo(new THREE.BoxGeometry(dg.depth, dg.height - 0.25, len));
      var body = new THREE.Mesh(bodyGeo, steelMat);
      body.rotation.y = b.yaw;
      body.position.set(cxz[0], (dg.height - 0.25) * 0.5, cxz[1]);
      scene.add(body);
      var lipGeo = trackGeo(new THREE.BoxGeometry(dg.depth + 0.6, 0.22, len + 0.4));
      var lip = new THREE.Mesh(lipGeo, capMat);
      lip.rotation.y = b.yaw;
      lip.position.set(cxz[0], dg.height, cxz[1]);
      scene.add(lip);
      for (var p = 0; p < 4; p++) {
        var pxz = b.at(dg.t0 + 2 + p * ((len - 4) / 3), dg.off - 0.15);
        var post = new THREE.Mesh(postGeo, steelMat);
        post.position.set(pxz[0], 1.02, pxz[1]);
        scene.add(post);
      }
    });

    /* Low stepped outfield alley terraces (true hollow annular arcs — center field stays OPEN). */
    [STAND_SPECS.leftAlleyTerrace, STAND_SPECS.rightAlleyTerrace].forEach(function (ot) {
      for (var r = 0; r < ot.rows; r++) {
        var rIn = ot.r0 + r * ot.step;
        var h = 6.2 + (r + 1) * ot.rise;
        var oGeo = buildAnnularArcGeometry(THREE, rIn, rIn + ot.step, 0, h, ot.ang0, ot.ang1, 10);
        var oMesh = new THREE.Mesh(oGeo, standMat);
        oMesh.name = ot.id + "-row-" + r;
        oMesh.userData = { bowlId: ot.id, rInner: rIn, rOuter: rIn + ot.step };
        scene.add(oMesh);
      }
    });

    /* Focal Landmark: Slim Center-Field Jumbotron Videoboard + braced pylons + LED Ribbon */
    var vb = STAND_SPECS.videoboard;
    var pylonGeo = trackGeo(new THREE.CylinderGeometry(0.9, 1.15, vb.y0 + 1.5, 10));
    var braceGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.36, 9.5, 6));
    [-vb.w * 0.32, vb.w * 0.32].forEach(function (ox) {
      var pylon = new THREE.Mesh(pylonGeo, steelMat);
      pylon.position.set(ox, (vb.y0 + 1.5) * 0.5, vb.z + 0.5);
      scene.add(pylon);
      var brace = new THREE.Mesh(braceGeo, steelMat);
      brace.position.set(ox, vb.y0 * 0.45, vb.z + 3.4);
      brace.rotation.x = -0.58;
      scene.add(brace);
    });
    var frameGeo = trackGeo(new THREE.BoxGeometry(vb.w + 2.2, (vb.y1 - vb.y0) + 1.8, vb.d));
    var frame = new THREE.Mesh(frameGeo, steelMat);
    frame.position.set(vb.x, (vb.y0 + vb.y1) * 0.5, vb.z + 0.8);
    scene.add(frame);

    var boardTex = makeBoardTexture(THREE);
    var boardMat = trackMat(new THREE.MeshBasicMaterial({ map: boardTex }));
    var boardGeo = trackGeo(new THREE.PlaneGeometry(vb.w, vb.y1 - vb.y0));
    var board = new THREE.Mesh(boardGeo, boardMat);
    board.position.set(vb.x, (vb.y0 + vb.y1) * 0.5, vb.z - 0.05);
    board.rotation.y = Math.PI;
    scene.add(board);

    /* Crisp LED ribbon board beneath videoboard */
    var ribTex = makeRibbonTexture(THREE);
    var ribMat = trackMat(new THREE.MeshBasicMaterial({ map: ribTex }));
    var ribGeo = trackGeo(new THREE.PlaneGeometry(vb.w + 8, 2.6));
    var rib = new THREE.Mesh(ribGeo, ribMat);
    rib.position.set(vb.x, vb.y0 - 2.0, vb.z - 0.1);
    rib.rotation.y = Math.PI;
    scene.add(rib);

    /* 4 slim high-mounted perimeter light towers angled down onto the playfield */
    var mastGeo = trackGeo(new THREE.CylinderGeometry(0.45, 0.85, 52, 8));
    var armGeo = trackGeo(new THREE.BoxGeometry(10.5, 0.6, 2.2));
    var cardGeo = trackGeo(new THREE.PlaneGeometry(9.6, 3.0));
    var cardMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfff8e6, side: THREE.DoubleSide }));
    STAND_SPECS.towers.forEach(function (tw) {
      var mast = new THREE.Mesh(mastGeo, steelMat);
      mast.position.set(tw.x, tw.h * 0.5, tw.z);
      scene.add(mast);

      var head = new THREE.Group();
      head.position.set(tw.x, tw.h, tw.z);
      head.lookAt(0, 0, 90);
      var arm = new THREE.Mesh(armGeo, steelMat);
      head.add(arm);
      var card = new THREE.Mesh(cardGeo, cardMat);
      card.position.set(0, -1.6, 0.9);
      card.rotation.x = 0.25;
      head.add(card);
      scene.add(head);
    });

    /* Reusable dynamic ball + shadow + simple player capsules */
    var ballGeo = trackGeo(new THREE.SphereGeometry(1.15, 12, 10));
    var ballMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
    var ballMesh = new THREE.Mesh(ballGeo, ballMat);
    ballMesh.visible = false;
    scene.add(ballMesh);

    var shGeo = trackGeo(new THREE.CircleGeometry(1.8, 12));
    var shMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x050a12, transparent: true, opacity: 0.45 }));
    var ballShadow = new THREE.Mesh(shGeo, shMat);
    ballShadow.rotation.x = -Math.PI / 2;
    ballShadow.position.y = 0.12;
    ballShadow.visible = false;
    scene.add(ballShadow);

    _state.renderer = renderer;
    _state.canvas = canvas;
    _state.scene = scene;
    _state.camera = camera;
    _state.sunLight = key;
    _state.hemiLight = hemi;
    _state.skyMesh = sky;
    _state.ballMesh = ballMesh;
    _state.ballShadow = ballShadow;
    _state.built = true;
    _state.bootError = null;
    updateCounts();
    return true;
  }

  function updateCounts() {
    var scene = _state.scene;
    if (!scene) return;
    var draws = 0, tris = 0;
    scene.traverse(function (obj) {
      if (!obj.isMesh || !obj.visible) return;
      draws++;
      var g = obj.geometry;
      if (g) {
        if (g.index) tris += Math.floor(g.index.count / 3);
        else if (g.attributes && g.attributes.position) tris += Math.floor(g.attributes.position.count / 3);
      }
    });
    _state.draws = draws;
    _state.tris = tris;
  }

  /* Quality ladder auto-degrade on sustained high frame time. */
  function recordFrameTime(ms) {
    if (!isFinite(ms) || ms <= 0) return _state.tier;
    _state.avgFrameMs = _state.avgFrameMs * 0.85 + ms * 0.15;
    if (_state.avgFrameMs > 24) {
      _state.slowFrames++;
      if (_state.slowFrames >= 8) {
        var next = _state.avgFrameMs > 36 ? "low" : (_state.tier === "high" ? "medium" : "low");
        if (next !== _state.tier) {
          _state.tier = next;
          _state.slowFrames = 0;
          var cfg = QUALITY_TIERS[next];
          if (_state.sunLight) _state.sunLight.castShadow = cfg.shadowMap;
          if (_state.renderer) {
            _state.renderer.shadowMap.enabled = cfg.shadowMap;
            _state.renderer.setPixelRatio(Math.min((root.devicePixelRatio || 1), cfg.pixelRatioCap));
          }
          var entry = { tier: next, avgMs: Number(_state.avgFrameMs.toFixed(1)), pixelRatioCap: cfg.pixelRatioCap };
          _state.tierLog.push(entry);
          if (typeof console !== "undefined" && console.info) {
            console.info("[stadium-quality] tier=" + entry.tier + " avgFrameMs=" + entry.avgMs + " dprCap=" + entry.pixelRatioCap);
          }
        }
      }
    } else {
      _state.slowFrames = Math.max(0, _state.slowFrames - 1);
    }
    return _state.tier;
  }

  function ensurePlayerPool(count) {
    var THREE = root.THREE;
    while (_state.playerMeshes.length < count) {
      var g = trackGeo(new THREE.CapsuleGeometry(0.95, 3.6, 4, 8));
      var m = trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.65 }));
      var mesh = new THREE.Mesh(g, m);
      mesh.castShadow = true;
      mesh.visible = false;
      _state.scene.add(mesh);
      _state.playerMeshes.push(mesh);
    }
  }

  function render(st, ctx) {
    if (!enabled()) return false;
    if (!_state.built && !buildScene()) return false;
    var t0 = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    if (_state.lastFrameTs > 0) recordFrameTime(t0 - _state.lastFrameTs);
    _state.lastFrameTs = t0;

    paintVideoboard(st);
    paintRibbon(st);

    var cam = cameraFor(st);
    var camera = _state.camera;
    camera.fov = (cam.fov || 0.7) * 180 / Math.PI;
    camera.aspect = _state.canvas.width / _state.canvas.height;
    camera.position.set(cam.eye[0], cam.eye[1], cam.eye[2]);
    camera.lookAt(cam.at[0], cam.at[1], cam.at[2]);
    camera.updateProjectionMatrix();

    /* Sync active players cleanly via pooled capsules */
    var actors = [];
    if (st && st.phase === "field" && st.fielders) {
      st.fielders.forEach(function (f, i) {
        actors.push({ x: f.x, z: f.y, color: i === st.you ? "#ffd23f" : (st.clubColor || "#38bdf8"), mark: i === st.you });
      });
    } else {
      actors.push({ x: 0, z: 60.5, color: (st && st.oppColor) || "#ef4444" });
      actors.push({ x: 4.6, z: 1.5, color: (st && st.clubColor) || "#38bdf8" });
    }
    ensurePlayerPool(actors.length);
    _state.youScreen = null;
    for (var i = 0; i < _state.playerMeshes.length; i++) {
      var pm = _state.playerMeshes[i];
      if (i < actors.length) {
        pm.visible = true;
        pm.position.set(actors[i].x, 2.8, actors[i].z);
        pm.material.color.set(actors[i].color);
        if (actors[i].mark) {
          var vp = matMul(matPerspective(cam.fov || 0.7, 960 / 600, 0.4, 1200), matLookAt(cam.eye, cam.at));
          var pr = projectPoint(vp, actors[i].x, 6.2 * BODY, actors[i].z);
          if (pr) _state.youScreen = { x: pr.u * 960, y: pr.v * 600 };
        }
      } else {
        pm.visible = false;
      }
    }

    /* Live / pitch ball position */
    var ballPos = null;
    if (st && (st.phase === "live" || st.phase === "replay") && st.ball) {
      var world = root.CABallgame && root.CABallgame.ballWorld && root.CABallgame.ballWorld(st);
      if (world) ballPos = [world.x, Math.max(1.2, world.y), world.z];
    } else if (st && (st.phase === "pitch" || st.phase === "bat") && st.pitchT > 0) {
      ballPos = [(st.locX || 0) * 5, 3.6, 60.5 - (st.u || 0) * 58];
    }
    if (ballPos) {
      _state.ballMesh.visible = true;
      _state.ballMesh.position.set(ballPos[0], ballPos[1], ballPos[2]);
      _state.ballShadow.visible = true;
      _state.ballShadow.position.set(ballPos[0], 0.12, ballPos[2]);
    } else {
      _state.ballMesh.visible = false;
      _state.ballShadow.visible = false;
    }

    _state.renderer.render(_state.scene, camera);
    if (_state.renderer.info && _state.renderer.info.render && _state.renderer.info.render.calls > 0) {
      _state.draws = _state.renderer.info.render.calls;
      _state.tris = _state.renderer.info.render.triangles;
    } else {
      updateCounts();
    }
    if (ctx) ctx.drawImage(_state.canvas, 0, 0, 960, 600);
    return true;
  }

  function numbers(st) {
    if (!st) return [];
    var cam = cameraFor(st);
    var vp = matMul(matPerspective(cam.fov || 0.7, 960 / 600, 0.4, 1200), matLookAt(cam.eye, cam.at));
    var marks = [];
    function mark(x, z, y, text, ink) {
      var p = projectPoint(vp, x, y, z);
      if (p) marks.push({ x: p.u * 960, y: p.v * 600, text: text, ink: ink });
    }
    if (st.phase === "field" && st.fielders) {
      st.fielders.forEach(function (f, i) { mark(f.x, f.y, 4.15 * BODY, String(i + 1), "#f8fafc"); });
    } else {
      mark(0, 60.5, 4.15 * BODY, "1", "#f8fafc");
      mark(4.6, 1.5, 3.9 * BODY, "7", "#f8fafc");
    }
    return marks;
  }

  function estimateBudgets() {
    if (_state.built && _state.scene) {
      updateCounts();
      return {
        built: true,
        draws: _state.draws,
        tris: _state.tris,
        maxDraws: 90,
        maxTris: 180000,
        ok: _state.draws <= 90 && _state.tris <= 180000
      };
    }
    return {
      built: false,
      draws: _state.draws,
      tris: _state.tris,
      maxDraws: 90,
      maxTris: 180000,
      ok: _state.draws <= 90 && _state.tris <= 180000
    };
  }

  function getQualityState() {
    var cfg = QUALITY_TIERS[_state.tier] || QUALITY_TIERS.high;
    return {
      tier: cfg.name,
      shadowMap: cfg.shadowMap,
      shadowSize: cfg.shadowSize,
      pixelRatioCap: cfg.pixelRatioCap,
      bloomEnabled: cfg.bloomEnabled,
      crowdTier: cfg.crowdTier,
      avgFrameMs: Number(_state.avgFrameMs.toFixed(2)),
      tierLog: _state.tierLog.slice()
    };
  }

  function dispose() {
    var released = { geometries: 0, materials: 0, textures: 0 };
    _state.geometries.forEach(function (g) {
      if (g && typeof g.dispose === "function") { g.dispose(); released.geometries++; }
    });
    _state.materials.forEach(function (m) {
      if (m && typeof m.dispose === "function") { m.dispose(); released.materials++; }
    });
    _state.textures.forEach(function (t) {
      if (t && typeof t.dispose === "function") { t.dispose(); released.textures++; }
    });
    _state.geometries.length = 0;
    _state.materials.length = 0;
    _state.textures.length = 0;
    _state.playerMeshes.length = 0;
    _state.trailMeshes.length = 0;
    if (_state.renderer) {
      if (typeof _state.renderer.dispose === "function") {
        _state.renderer.dispose();
      }
      /* renderer.dispose() leaves the WebGL2 context, shadow-map targets, and
       * leftover textures alive. Force-lose the context so enter/exit returns
       * buffers, programs, textures, and framebuffers to the pre-stadium baseline. */
      if (typeof _state.renderer.forceContextLoss === "function") {
        try {
          _state.renderer.forceContextLoss();
        } catch (e) {
          warn("dispose-context", e);
        }
      }
    }
    _state.renderer = null;
    _state.canvas = null;
    _state.scene = null;
    _state.camera = null;
    _state.sunLight = null;
    _state.hemiLight = null;
    _state.skyMesh = null;
    _state.boardTex = null;
    _state.boardCtx = null;
    _state.boardCanvas = null;
    _state.boardKey = "";
    _state.ribbonTex = null;
    _state.ribbonCtx = null;
    _state.ribbonCanvas = null;
    _state.ribbonKey = "";
    _state.ballMesh = null;
    _state.ballShadow = null;
    _state.built = false;
    _state.bootError = null;
    _state.youScreen = null;
    _state.draws = 0;
    _state.tris = 0;
    _state.lastFrameTs = 0;
    _state.disposedCount++;
    return released;
  }

  root.CASportsStadium = {
    enabled: enabled,
    cameraFor: cameraFor,
    getCameraPresets: getCameraPresets,
    getOverhangBoxes: getOverhangBoxes,
    checkFraming: checkFraming,
    estimateBudgets: estimateBudgets,
    recordFrameTime: recordFrameTime,
    getQualityState: getQualityState,
    render: render,
    numbers: numbers,
    you: function () { return _state.youScreen; },
    draws: function () { return _state.draws || 0; },
    tris: function () { return _state.tris || 0; },
    error: function () { return _state.bootError || ""; },
    buildAnnularArcGeometry: buildAnnularArcGeometry,
    getSceneMeshes: function () {
      var list = [];
      if (_state.scene) _state.scene.traverse(function (o) { if (o.isMesh) list.push(o); });
      return list;
    },
    dispose: dispose
  };
})(typeof window !== "undefined" ? window : globalThis);
