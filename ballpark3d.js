/* Shaded ballpark for the 3-inning game. One WebGL scene, separate from the
   world renderer. Players and the ball share two instanced draws. The crowd
   is one instanced draw for the near mesh and one for the far mesh. */
(function (root) {
  var gl, ext, prog, bufs, meshes, buckets, draws, youScreen, bootError;
  var bpTracker = { gl: null, orig: null, buffers: [], programs: [], textures: [], shaders: [], deletedBuffers: 0, deletedPrograms: 0, deletedTextures: 0, deletedShaders: 0 };
  var MAX = 1100;
  var STRIDE = 11;
  var HOME = [0, 0], FIRST = [63.64, 63.64], SECOND = [0, 127.28], THIRD = [-63.64, 63.64];
  var MOUND = [0, 60.5];
  var WALL_R = 328;
  var BODY = 1.72;

  function hex(c) {
    var n = parseInt(String(c).replace("#", ""), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  function lookAt(eye, at) {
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
  function perspective(fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2);
    var nf = 1 / (near - far);
    return [
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0
    ];
  }
  function mul(a, b) {
    var o = new Float32Array(16);
    for (var c = 0; c < 4; c++) {
      for (var r = 0; r < 4; r++) {
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
    }
    return o;
  }
  function pushTri(dst, ax, ay, az, bx, by, bz, cx, cy, cz, col) {
    var ux = bx - ax, uy = by - ay, uz = bz - az;
    var vx = cx - ax, vy = cy - ay, vz = cz - az;
    var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    var l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    var wave = arguments.length > 11 ? arguments[11] : 0;
    dst.push(ax, ay, az, nx, ny, nz, col[0], col[1], col[2], wave);
    dst.push(bx, by, bz, nx, ny, nz, col[0], col[1], col[2], wave);
    dst.push(cx, cy, cz, nx, ny, nz, col[0], col[1], col[2], wave);
  }
  function pushQuad(dst, pts, col, wave) {
    pushTri(dst, pts[0], pts[1], pts[2], pts[3], pts[4], pts[5], pts[6], pts[7], pts[8], col, wave || 0);
    pushTri(dst, pts[0], pts[1], pts[2], pts[6], pts[7], pts[8], pts[9], pts[10], pts[11], col, wave || 0);
  }
  function yQuad(dst, x0, x1, z0, z1, y, col) {
    pushTri(dst, x0, y, z0, x0, y, z1, x1, y, z0, col);
    pushTri(dst, x1, y, z0, x0, y, z1, x1, y, z1, col);
  }
  function box(dst, x, y, z, w, h, d, col) {
    var x0 = x - w, x1 = x + w, y0 = y, y1 = y + h, z0 = z - d, z1 = z + d;
    pushQuad(dst, [x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1], col);
    pushQuad(dst, [x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0], col);
    pushQuad(dst, [x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0], col);
    pushQuad(dst, [x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1], col);
    pushQuad(dst, [x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0], col);
    pushQuad(dst, [x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1], col);
  }
  function path(dst, x0, z0, x1, z1, width, y, col) {
    var dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz) || 1;
    var px = -dz / len * width, pz = dx / len * width;
    pushTri(dst, x0 + px, y, z0 + pz, x1 + px, y, z1 + pz, x0 - px, y, z0 - pz, col);
    pushTri(dst, x0 - px, y, z0 - pz, x1 + px, y, z1 + pz, x1 - px, y, z1 - pz, col);
  }
  function disc(dst, x, z, r, y, col, segs) {
    segs = segs || 18;
    for (var i = 0; i < segs; i++) {
      var a0 = i / segs * Math.PI * 2, a1 = (i + 1) / segs * Math.PI * 2;
      pushTri(dst, x, y, z, x + Math.cos(a0) * r, y, z + Math.sin(a0) * r, x + Math.cos(a1) * r, y, z + Math.sin(a1) * r, col);
    }
  }
  function moundMesh(dst, x, z, dirt, lip) {
    var segs = 16, rings = 5;
    for (var k = 0; k < rings; k++) {
      var t0 = k / rings, t1 = (k + 1) / rings;
      var r0 = 8.5 * (1 - t0 * 0.62), r1 = 8.5 * (1 - t1 * 0.62);
      var y0 = 0.12 + t0 * t0 * 1.45, y1 = 0.12 + t1 * t1 * 1.45;
      var col = k === 0 ? lip : dirt;
      for (var i = 0; i < segs; i++) {
        var a0 = i / segs * 6.283185, a1 = (i + 1) / segs * 6.283185;
        var c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        pushTri(dst, x + c0 * r0, y0, z + s0 * r0, x + c1 * r0, y0, z + s1 * r0, x + c1 * r1, y1, z + s1 * r1, col);
        pushTri(dst, x + c0 * r0, y0, z + s0 * r0, x + c1 * r1, y1, z + s1 * r1, x + c0 * r1, y1, z + s0 * r1, col);
      }
    }
    disc(dst, x, z, 3.1, 1.6, dirt, 12);
  }
  function expandSphere(dst, x, y, z, sx, sy, sz, col, lat, lon) {
    lat = lat || 5; lon = lon || 8;
    var verts = [];
    for (var iy = 0; iy <= lat; iy++) {
      var phi = iy / lat * Math.PI;
      for (var ix = 0; ix <= lon; ix++) {
        var th = ix / lon * Math.PI * 2;
        var nx = Math.sin(phi) * Math.cos(th);
        var ny = Math.cos(phi);
        var nz = Math.sin(phi) * Math.sin(th);
        verts.push([x + nx * sx, y + ny * sy, z + nz * sz, nx, ny, nz]);
      }
    }
    var stride = lon + 1;
    for (var yy = 0; yy < lat; yy++) {
      for (var xx = 0; xx < lon; xx++) {
        var a = yy * stride + xx;
        var b = a + stride;
        triN(dst, verts[a], verts[b], verts[a + 1], col);
        triN(dst, verts[a + 1], verts[b], verts[b + 1], col);
      }
    }
  }
  function triN(dst, a, b, c, col) {
    dst.push(a[0], a[1], a[2], a[3], a[4], a[5], col[0], col[1], col[2], 0);
    dst.push(b[0], b[1], b[2], b[3], b[4], b[5], col[0], col[1], col[2], 0);
    dst.push(c[0], c[1], c[2], c[3], c[4], c[5], col[0], col[1], col[2], 0);
  }
  function shellPark(dst, wall, pad, lip, dirt, seat, seatB, railC) {
    /* 1 unit is 1.414 ft. A 3 m wall is 7 units. A 4 m warning track is 9.3. */
    var H = 7, TRACK = 9.3, LOW = 3.3, YELLOW = [0.95, 0.8, 0.12], POLE = [0.96, 0.86, 0.18];
    var GREEN = [0.05, 0.24, 0.11], PAD = [0.07, 0.30, 0.13], NET = [0.12, 0.14, 0.16];
    var segs = 16, a0 = -0.82, a1 = 0.82;
    for (var w = 0; w < segs; w++) {
      var t0 = a0 + w / segs * (a1 - a0), t1 = a0 + (w + 1) / segs * (a1 - a0);
      var x0 = Math.sin(t0) * WALL_R, z0 = Math.cos(t0) * WALL_R;
      var x1 = Math.sin(t1) * WALL_R, z1 = Math.cos(t1) * WALL_R;
      var ox0 = Math.sin(t0) * (WALL_R + 1.8), oz0 = Math.cos(t0) * (WALL_R + 1.8);
      var ox1 = Math.sin(t1) * (WALL_R + 1.8), oz1 = Math.cos(t1) * (WALL_R + 1.8);
      pushQuad(dst, [x0, 0, z0, x1, 0, z1, x1, H, z1, x0, H, z0], PAD);
      pushQuad(dst, [ox0, 0, oz0, x0, 0, z0, x0, H, z0, ox0, H, oz0], GREEN);
      pushQuad(dst, [x0, H - 1.15, z0, x1, H - 1.15, z1, x1, H + 0.28, z1, x0, H + 0.28, z0], YELLOW);
      box(dst, Math.sin(t0) * (WALL_R - 0.55), 0, Math.cos(t0) * (WALL_R - 0.55), 0.7, H + 0.2, 0.45, [0.03, 0.1, 0.05]);
      if ((w % 2) === 0 && Math.abs(t0) > 0.2) {
        var panels = [[0.93, 0.9, 0.8], [0.16, 0.38, 0.66], [0.72, 0.28, 0.2], [0.95, 0.82, 0.28]];
        var panel = panels[(w / 2) % panels.length];
        var s0x = Math.sin(t0) * (WALL_R - 0.42), s0z = Math.cos(t0) * (WALL_R - 0.42);
        var s1x = Math.sin(t1) * (WALL_R - 0.42), s1z = Math.cos(t1) * (WALL_R - 0.42);
        pushQuad(dst, [s0x, 1.5, s0z, s1x, 1.5, s1z, s1x, 5.15, s1z, s0x, 5.15, s0z], panel);
        pushQuad(dst, [s0x, 4.7, s0z, s1x, 4.7, s1z, s1x, 5.05, s1z, s0x, 5.05, s0z], [0.96, 0.95, 0.9]);
      }
      var in0x = Math.sin(t0) * (WALL_R - TRACK), in0z = Math.cos(t0) * (WALL_R - TRACK);
      var in1x = Math.sin(t1) * (WALL_R - TRACK), in1z = Math.cos(t1) * (WALL_R - TRACK);
      var e0x = Math.sin(t0) * (WALL_R - 0.6), e0z = Math.cos(t0) * (WALL_R - 0.6);
      var e1x = Math.sin(t1) * (WALL_R - 0.6), e1z = Math.cos(t1) * (WALL_R - 0.6);
      pushTri(dst, in0x, 0.06, in0z, e0x, 0.06, e0z, in1x, 0.06, in1z, dirt);
      pushTri(dst, in1x, 0.06, in1z, e0x, 0.06, e0z, e1x, 0.06, e1z, dirt);
    }
    [-0.785, 0.785].forEach(function (ang, i) {
      var px = Math.sin(ang) * WALL_R, pz = Math.cos(ang) * WALL_R;
      box(dst, px, 0, pz, 0.85, 42, 0.85, POLE);
      var fx = px + (i ? 7 : -7), fz = pz - 1.5;
      var flag = i ? [0.78, 0.24, 0.18] : [0.16, 0.4, 0.72];
      pushQuad(dst, [px, 39.5, pz, fx, 38.4, fz, fx, 35.6, fz, px, 36.6, pz], flag);
    });
    var DIG = {
      "0": "1111110", "1": "0110000", "3": "1111001", "4": "0110011", "8": "1111111"
    };
    function paintDigits(ang, text) {
      var nx = Math.sin(ang), nz = Math.cos(ang);
      var tx = nz, tz = -nx;
      var cx = nx * (WALL_R - 0.8), cz = nz * (WALL_R - 0.8);
      var gw = 2.4, gh = 5.2;
      for (var i = 0; i < text.length; i++) {
        var bits = DIG[text.charAt(i)] || "0000000";
        var ox = (i - (text.length - 1) / 2) * (gw * 1.7);
        var segs = [
          [0, gh * 0.42, gw * 0.62, 0.28],
          [gw * 0.34, gh * 0.2, 0.22, gh * 0.2],
          [gw * 0.34, -gh * 0.2, 0.22, gh * 0.2],
          [0, -gh * 0.42, gw * 0.62, 0.28],
          [-gw * 0.34, -gh * 0.2, 0.22, gh * 0.2],
          [-gw * 0.34, gh * 0.2, 0.22, gh * 0.2],
          [0, 0, gw * 0.62, 0.28]
        ];
        for (var s = 0; s < 7; s++) {
          if (bits.charAt(s) !== "1") continue;
          var px = cx + tx * (ox + segs[s][0]) - nx * 0.2;
          var pz = cz + tz * (ox + segs[s][0]) - nz * 0.2;
          box(dst, px, 3.3 + segs[s][1], pz, Math.abs(tx) * segs[s][2] + Math.abs(nx) * 0.08, segs[s][3], Math.abs(tz) * segs[s][2] + Math.abs(nz) * 0.08, [0.96, 0.95, 0.9]);
        }
      }
    }
    paintDigits(0, "410");
    function lineWall(sign) {
      var d = sign > 0 ? [0.7071, 0.7071] : [-0.7071, 0.7071];
      var out = sign > 0 ? [0.7071, -0.7071] : [-0.7071, -0.7071];
      var parts = 8;
      for (var i = 0; i < parts; i++) {
        var tA = 28 + i / parts * (WALL_R - 36);
        var tB = 28 + (i + 1) / parts * (WALL_R - 36);
        var dug = tA > 55 && tB < 92;
        var off = dug ? 11 : 7;
        var ax = d[0] * tA + out[0] * off, az = d[1] * tA + out[1] * off;
        var bx = d[0] * tB + out[0] * off, bz = d[1] * tB + out[1] * off;
        var h = dug ? 2.2 : LOW;
        pushQuad(dst, [ax, 0, az, bx, 0, bz, bx, h, bz, ax, h, az], GREEN);
        pushQuad(dst, [ax, h - 0.28, az, bx, h - 0.28, bz, bx, h, bz, ax, h, az], YELLOW);
        if (dug) {
          var mx = (ax + bx) / 2, mz = (az + bz) / 2;
          box(dst, mx + out[0] * 4, 0, mz + out[1] * 4, 7, 2.3, 3.4, [0.08, 0.09, 0.1]);
          box(dst, mx + out[0] * 2, 2.55, mz + out[1] * 2, 8.4, 0.22, 4.2, [0.12, 0.32, 0.16]);
          box(dst, mx + out[0] * 5.2, 0.55, mz + out[1] * 5.2, 5.2, 0.28, 0.7, [0.55, 0.38, 0.2]);
          box(dst, mx + out[0] * 2.4, 2.9, mz + out[1] * 0.4, 7.4, 0.12, 0.12, YELLOW);
        }
      }
    }
    lineWall(1);
    lineWall(-1);
    var bx0 = -42, bx1 = 42, bz = -18;
    pushQuad(dst, [bx0, 0, bz, bx1, 0, bz, bx1, LOW, bz, bx0, LOW, bz], GREEN);
    pushQuad(dst, [bx0, LOW - 0.28, bz, bx1, LOW - 0.28, bz, bx1, LOW, bz, bx0, LOW, bz], YELLOW);
    for (var post = 0; post <= 4; post++) {
      var px = bx0 + post / 4 * (bx1 - bx0);
      box(dst, px, LOW, bz, 0.07, 5.5, 0.07, NET);
    }
    box(dst, 0, LOW + 2.6, bz, 42, 0.045, 0.045, NET);
    box(dst, 0, LOW + 5.0, bz, 42, 0.045, 0.045, NET);
    var CON = [0.58, 0.56, 0.52], CON2 = [0.5, 0.48, 0.45], ROOF = [0.34, 0.4, 0.36];
    var BSPAN = 1.9, BR0 = 40, BSTEP = 3.2, BRISE = 1.48, BROWS = 14;
    var BA0 = Math.PI - BSPAN / 2, BA1 = Math.PI + BSPAN / 2;
    function arcRiser(a0, a1, r, y0, y1, col) {
      var n = 5;
      for (var i = 0; i < n; i++) {
        var u0 = a0 + (a1 - a0) * i / n, u1 = a0 + (a1 - a0) * (i + 1) / n;
        pushQuad(dst, [Math.sin(u0) * r, y0, Math.cos(u0) * r, Math.sin(u1) * r, y0, Math.cos(u1) * r, Math.sin(u1) * r, y1, Math.cos(u1) * r, Math.sin(u0) * r, y1, Math.cos(u0) * r], col);
      }
    }
    function arcTread(a0, a1, r0, r1, y, col) {
      var n = 5;
      for (var i = 0; i < n; i++) {
        var u0 = a0 + (a1 - a0) * i / n, u1 = a0 + (a1 - a0) * (i + 1) / n;
        pushQuad(dst, [Math.sin(u0) * r0, y, Math.cos(u0) * r0, Math.sin(u1) * r0, y, Math.cos(u1) * r0, Math.sin(u1) * r1, y, Math.cos(u1) * r1, Math.sin(u0) * r1, y, Math.cos(u0) * r1], col);
      }
    }
    for (var brow = 0; brow < BROWS; brow++) {
      var r0 = BR0 + brow * BSTEP, r1 = r0 + BSTEP, y1 = (brow + 1) * BRISE, y0 = brow === 0 ? 0 : brow * BRISE;
      var shade = 1 - brow / BROWS * 0.28;
      var baseC = brow % 2 ? CON2 : CON;
      var riserC = [baseC[0] * shade * 0.86, baseC[1] * shade * 0.86, baseC[2] * shade * 0.86];
      var treadC = [baseC[0] * shade, baseC[1] * shade, baseC[2] * shade];
      arcRiser(BA0, BA1, r0, y0, y1, riserC);
      arcTread(BA0, BA1, r0, r1, y1, treadC);
    }
    var bTop = BROWS * BRISE, bBack = BR0 + BROWS * BSTEP;
    arcRiser(BA0, BA1, bBack, bTop, bTop + 7, [0.46, 0.45, 0.42]);
    arcTread(BA0, BA1, BR0 + 8 * BSTEP, bBack + 1.2, bTop + 5.2, ROOF);
    for (var post = 0; post < 5; post++) {
      var pa = BA0 + (post + 0.5) / 5 * BSPAN;
      box(dst, Math.sin(pa) * (bBack - 1.2), bTop, Math.cos(pa) * (bBack - 1.2), 0.55, 5.2, 0.55, [0.3, 0.32, 0.3]);
    }
    [0.33, 0.67].forEach(function (c) {
      var ang = BA0 + c * BSPAN;
      for (var step = 0; step < BROWS; step++) {
        var r0 = BR0 + step * BSTEP, r1 = r0 + BSTEP, y1 = (step + 1) * BRISE;
        arcTread(ang - 0.05, ang + 0.05, r0 + 0.2, r1 - 0.15, y1 + 0.05, [0.4, 0.39, 0.36]);
        arcRiser(ang - 0.05, ang + 0.05, r0 + 0.35, y1 + 0.05, y1 + 0.22, [0.7, 0.68, 0.62]);
      }
    });
    [BA0, BA1].forEach(function (ang) {
      var x0 = Math.sin(ang) * BR0, z0 = Math.cos(ang) * BR0;
      var x1 = Math.sin(ang) * bBack, z1 = Math.cos(ang) * bBack;
      pushQuad(dst, [x0, 0, z0, x1, 0, z1, x1, bTop + 5, z1, x0, bTop, z0], CON2);
    });
    function lineBowl(sign) {
      var d = sign > 0 ? [0.7071, 0.7071] : [-0.7071, 0.7071];
      var out = sign > 0 ? [0.7071, -0.7071] : [-0.7071, -0.7071];
      var t0 = 44, t1 = 210;
      for (var tier = 0; tier < 12; tier++) {
        var o0 = 13 + tier * 2.9, o1 = o0 + 2.7;
        var y0 = tier === 0 ? 0 : tier * 1.32, y1 = (tier + 1) * 1.32;
        var ax = d[0] * t0 + out[0] * o0, az = d[1] * t0 + out[1] * o0;
        var bx = d[0] * t1 + out[0] * o0, bz = d[1] * t1 + out[1] * o0;
        var cx = d[0] * t1 + out[0] * o1, cz = d[1] * t1 + out[1] * o1;
        var dx = d[0] * t0 + out[0] * o1, dz = d[1] * t0 + out[1] * o1;
        pushQuad(dst, [ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az], tier % 2 ? CON2 : CON);
        pushQuad(dst, [ax, y1, az, bx, y1, bz, cx, y1, cz, dx, y1, dz], tier % 2 ? CON : CON2);
      }
      var top = 12 * 1.32, oBack = 13 + 12 * 2.9;
      pushQuad(dst, [d[0] * t0 + out[0] * oBack, 0, d[1] * t0 + out[1] * oBack, d[0] * t1 + out[0] * oBack, 0, d[1] * t1 + out[1] * oBack, d[0] * t1 + out[0] * oBack, top + 3, d[1] * t1 + out[1] * oBack, d[0] * t0 + out[0] * oBack, top + 3, d[1] * t0 + out[1] * oBack], [0.46, 0.45, 0.42]);
    }
    lineBowl(1);
    lineBowl(-1);
    for (var orow = 0; orow < 6; orow++) {
      var r0 = WALL_R + 8 + orow * 4.8, r1 = r0 + 4.6;
      var y0 = orow === 0 ? H - 1.2 : H - 1.2 + orow * 1.45;
      var y1 = H - 1.2 + (orow + 1) * 1.45;
      var oa0 = -0.62, oa1 = 0.62;
      arcRiser(oa0, oa1, r0, y0, y1, orow % 2 ? CON2 : CON);
      arcTread(oa0, oa1, r0, r1, y1, orow % 2 ? CON : CON2);
    }
    var sbz = WALL_R + 6;
    box(dst, 0, 2, sbz, 16, 14, 1.4, [0.93, 0.94, 0.95]);
    box(dst, 0, 2, sbz + 1.6, 16.6, 14.6, 0.35, [0.1, 0.22, 0.42]);
    box(dst, 0, 16.2, sbz, 18, 1.2, 2.2, [0.12, 0.32, 0.58]);
    box(dst, -8.2, 12.4, sbz - 1.55, 4.2, 2.4, 0.18, [0.14, 0.36, 0.64]);
    box(dst, 8.2, 12.4, sbz - 1.55, 4.2, 2.4, 0.18, [0.72, 0.26, 0.18]);
    for (var lamp = 0; lamp < 9; lamp++) {
      box(dst, -7.2 + lamp * 1.8, 14.6, sbz - 1.55, 0.32, 0.32, 0.1, lamp < 2 ? [0.98, 0.84, 0.28] : [0.32, 0.34, 0.38]);
    }
    [[11.2, 0.7, [0.16, 0.45, 0.28]], [8.2, 0.7, [0.75, 0.22, 0.16]], [5.2, 0.65, [0.14, 0.28, 0.55]]].forEach(function (rowC) {
      box(dst, 0, rowC[0], sbz - 1.5, 12, rowC[1], 0.16, rowC[2]);
    });
    [[-70, 22, 455], [-28, 36, 478], [18, 26, 490], [58, 42, 472], [96, 18, 460]].forEach(function (bldg) {
      box(dst, bldg[0], 0, bldg[2], 8 + (bldg[1] % 5), bldg[1], 7, [0.55, 0.58, 0.62]);
      box(dst, bldg[0], bldg[1] * 0.55, bldg[2] - 3.6, 2.2, 1.4, 0.2, [0.72, 0.84, 0.9]);
    });
    box(dst, 20, 0, 530, 160, 6, 22, [0.42, 0.52, 0.36]);
    [[-210, 360], [210, 360], [-150, -30], [150, -30]].forEach(function (p) {
      box(dst, p[0], 0, p[1], 0.7, 46, 0.7, [0.75, 0.78, 0.8]);
      box(dst, p[0], 44, p[1], 3.2, 0.35, 1.4, [0.2, 0.22, 0.24]);
      for (var L = -1; L <= 1; L++) box(dst, p[0] + L * 1.5, 43.2, p[1], 0.55, 0.7, 0.4, [0.95, 0.93, 0.75]);
    });
    [[-180, 400], [190, 390], [-230, 300], [240, 280]].forEach(function (t, n) {
      var h = 9 + (n % 3) * 2;
      box(dst, t[0], 0, t[1], 0.7, h, 0.7, [0.38, 0.26, 0.14]);
      expandSphere(dst, t[0], h + 4.5, t[1], 7 + (n % 3), 5.5, 7 + (n % 2), [0.18, 0.52, 0.24], 4, 6);
    });
  }
  function buildPark() {
    var gA = [0.18, 0.52, 0.22], gB = [0.30, 0.68, 0.30];
    var dirt = [0.76, 0.55, 0.32], lip = [0.64, 0.44, 0.24];
    var chalk = [0.95, 0.95, 0.93];
    var wall = [0.16, 0.48, 0.28], pad = [0.28, 0.62, 0.34], railC = [0.82, 0.86, 0.88];
    var seat = [0.50, 0.34, 0.18], seatB = [0.42, 0.28, 0.15];
    var dst = [];
    for (var i = 0; i < 42; i++) {
      var z0 = -70 + i * 12;
      yQuad(dst, -260, 260, z0, z0 + 12, 0, i % 2 ? gB : gA);
    }
    var bases = [HOME, FIRST, SECOND, THIRD];
    for (var p = 0; p < 4; p++) {
      var a = bases[p], b = bases[(p + 1) % 4];
      path(dst, a[0], a[1], b[0], b[1], 2.7, 0.07, dirt);
    }
    [FIRST, SECOND, THIRD].forEach(function (b) { disc(dst, b[0], b[1], 7.2, 0.08, dirt, 14); });
    disc(dst, 0, 0, 13.5, 0.075, dirt, 20);
    moundMesh(dst, MOUND[0], MOUND[1], dirt, lip);
    var foul = [[0.7071, 0.7071], [-0.7071, 0.7071]];
    foul.forEach(function (d) {
      path(dst, d[0] * 2, d[1] * 2, d[0] * (WALL_R - 2), d[1] * (WALL_R - 2), 0.55, 0.16, chalk);
    });
    for (var s = 0; s < 4; s++) {
      var a0 = bases[s], b0 = bases[(s + 1) % 4];
      var dx = b0[0] - a0[0], dz = b0[1] - a0[1], len = Math.hypot(dx, dz) || 1;
      var ix = -dz / len * 2.15, iz = dx / len * 2.15;
      path(dst, a0[0] + ix, a0[1] + iz, b0[0] + ix, b0[1] + iz, 0.32, 0.16, chalk);
    }
    [[2.6, 5.2, -1.2, 3.4], [-5.2, -2.6, -1.2, 3.4]].forEach(function (r) {
      path(dst, r[0], r[2], r[1], r[2], 0.1, 0.14, chalk);
      path(dst, r[0], r[3], r[1], r[3], 0.1, 0.14, chalk);
      path(dst, r[0], r[2], r[0], r[3], 0.1, 0.14, chalk);
      path(dst, r[1], r[2], r[1], r[3], 0.1, 0.14, chalk);
    });
    var py = 0.16;
    pushTri(dst, -0.72, py, -0.35, 0.72, py, -0.35, 0.72, py, 0.4, chalk);
    pushTri(dst, -0.72, py, -0.35, 0.72, py, 0.4, -0.72, py, 0.4, chalk);
    pushTri(dst, -0.72, py, 0.4, 0.72, py, 0.4, 0, py, 1.05, chalk);
    [HOME, FIRST, SECOND, THIRD].forEach(function (b, n) {
      box(dst, b[0], 0.12, b[1], 0.85, 0.18, 0.85, n === 0 ? chalk : [0.97, 0.97, 0.98]);
    });
    disc(dst, 24, -8, 4.4, 0.09, dirt, 12);
    disc(dst, -24, -8, 4.4, 0.09, dirt, 12);
    path(dst, 20.2, -8, 27.8, -8, 0.16, 0.12, chalk);
    path(dst, -27.8, -8, -20.2, -8, 0.16, 0.12, chalk);
    shellPark(dst, wall, pad, lip, dirt, seat, seatB, railC);
    [[-120, 92, -30], [70, 86, 80], [-20, 100, 160], [150, 78, -80], [-180, 88, 120]].forEach(function (c) {
      expandSphere(dst, c[0], c[1], c[2], 22, 8, 14, [0.97, 0.98, 0.99], 4, 6);
    });
    expandSphere(dst, -90, 150, 40, 16, 16, 16, [1, 0.96, 0.75], 5, 8);
    return new Float32Array(dst);
  }
  function unitBox() {
    var p = [], n = [], ix = [];
    var faces = [
      [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], [0, 0, 1]],
      [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1], [0, 0, -1]],
      [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1], [0, 1, 0]],
      [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], [0, -1, 0]],
      [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1], [1, 0, 0]],
      [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, 0, 0]]
    ];
    faces.forEach(function (f) {
      var base = p.length / 3;
      for (var i = 0; i < 4; i++) {
        p.push(f[i][0], f[i][1], f[i][2]);
        n.push(f[4][0], f[4][1], f[4][2]);
      }
      ix.push(base, base + 1, base + 2, base, base + 2, base + 3);
    });
    return { pos: new Float32Array(p), nrm: new Float32Array(n), idx: new Uint16Array(ix) };
  }
  function sphereMesh(lat, lon) {
    var p = [], n = [], ix = [];
    for (var y = 0; y <= lat; y++) {
      var phi = y / lat * Math.PI;
      for (var x = 0; x <= lon; x++) {
        var th = x / lon * Math.PI * 2;
        var sx = Math.sin(phi) * Math.cos(th), sy = Math.cos(phi), sz = Math.sin(phi) * Math.sin(th);
        p.push(sx, sy, sz);
        n.push(sx, sy, sz);
      }
    }
    var stride = lon + 1;
    for (var yy = 0; yy < lat; yy++) {
      for (var xx = 0; xx < lon; xx++) {
        var a = yy * stride + xx;
        ix.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
      }
    }
    return { pos: new Float32Array(p), nrm: new Float32Array(n), idx: new Uint16Array(ix) };
  }
  function shader(kind, src) {
    var s = gl.createShader(kind);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) bootError = gl.getShaderInfoLog(s);
    return s;
  }
  function boot() {
    if (gl) return !bootError;
    if (!root.document) return false;
    var canvas = root.document.createElement("canvas");
    canvas.width = 960;
    canvas.height = 600;
    gl = canvas.getContext("webgl", { antialias: false, alpha: false, preserveDrawingBuffer: true });
    if (!gl) { bootError = "no webgl"; return false; }
    if (!bpTracker.gl) {
      bpTracker.gl = gl;
      bpTracker.orig = {};
      if (typeof gl.createBuffer === "function") {
        bpTracker.orig.createBuffer = gl.createBuffer;
        gl.createBuffer = function () {
          var b = bpTracker.orig.createBuffer.call(gl);
          if (b) bpTracker.buffers.push(b);
          return b;
        };
      }
      if (typeof gl.createProgram === "function") {
        bpTracker.orig.createProgram = gl.createProgram;
        gl.createProgram = function () {
          var p = bpTracker.orig.createProgram.call(gl);
          if (p) bpTracker.programs.push(p);
          return p;
        };
      }
      if (typeof gl.createTexture === "function") {
        bpTracker.orig.createTexture = gl.createTexture;
        gl.createTexture = function () {
          var t = bpTracker.orig.createTexture.call(gl);
          if (t) bpTracker.textures.push(t);
          return t;
        };
      }
      if (typeof gl.createShader === "function") {
        bpTracker.orig.createShader = gl.createShader;
        gl.createShader = function (kind) {
          var s = bpTracker.orig.createShader.call(gl, kind);
          if (s) bpTracker.shaders.push(s);
          return s;
        };
      }
    }
    ext = gl.getExtension("ANGLE_instanced_arrays");
    var vs = shader(gl.VERTEX_SHADER, [
      "attribute vec3 aPos; attribute vec3 aN; attribute vec3 aC; attribute float aW;",
      "uniform mat4 uVP; uniform vec3 uEye; uniform float uTime; uniform float uAmp;",
      "varying vec3 vC; varying vec3 vN; varying float vFog;",
      "void main(){ float bob=aW*sin(uTime*2.4+aPos.x*0.41+aPos.z*0.17)*uAmp;",
      "gl_Position = uVP * vec4(aPos.x, aPos.y+bob, aPos.z, 1.0); vC=aC; vN=aN;",
      "float dist=length(aPos-uEye); vFog=clamp((dist-150.0)/480.0,0.0,0.62); }"
    ].join("\n"));
    var fs = shader(gl.FRAGMENT_SHADER, [
      "precision mediump float; varying vec3 vC; varying vec3 vN; varying float vFog;",
      "void main(){ vec3 L=normalize(vec3(-0.42,0.86,0.28)); vec3 n=normalize(vN);",
      "float nd=abs(dot(n,L)); float d=0.5+0.5*nd;",
      "float up=clamp(n.y,0.0,1.0); vec3 sky=vec3(0.56,0.78,0.96);",
      "vec3 lit=vC*d + sky*up*0.07; gl_FragColor=vec4(mix(lit, sky, vFog),1.0); }"
    ].join("\n"));
    var ivs = shader(gl.VERTEX_SHADER, [
      "attribute vec3 aPos; attribute vec3 aN;",
      "attribute vec3 iP; attribute vec3 iS; attribute vec3 iC; attribute vec2 iA;",
      "uniform mat4 uVP; uniform vec3 uEye;",
      "varying vec3 vC; varying vec3 vN; varying float vFog;",
      "void main(){",
      "float cy=cos(iA.x), sy=sin(iA.x), cp=cos(iA.y), sp=sin(iA.y);",
      "vec3 p=aPos*iS; vec3 p1=vec3(p.x, p.y*cp - p.z*sp, p.y*sp + p.z*cp);",
      "vec3 r=vec3(p1.x*cy + p1.z*sy, p1.y, -p1.x*sy + p1.z*cy);",
      "vec3 w=r+iP; gl_Position=uVP*vec4(w,1.0); vC=iC;",
      "vec3 nn=normalize(aN); vec3 n1=vec3(nn.x, nn.y*cp - nn.z*sp, nn.y*sp + nn.z*cp);",
      "vN=vec3(n1.x*cy + n1.z*sy, n1.y, -n1.x*sy + n1.z*cy);",
      "float dist=length(w-uEye); vFog=clamp((dist-150.0)/480.0,0.0,0.62); }"
    ].join("\n"));
    function link(p, a, b, names) {
      gl.attachShader(p, a); gl.attachShader(p, b);
      names.forEach(function (name, i) { gl.bindAttribLocation(p, i, name); });
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) bootError = gl.getProgramInfoLog(p);
    }
    prog = { mesh: gl.createProgram(), inst: gl.createProgram() };
    link(prog.mesh, vs, fs, ["aPos", "aN", "aC", "aW"]);
    link(prog.inst, ivs, fs, ["aPos", "aN", "iP", "iS", "iC", "iA"]);
    if (bootError) return false;
    var park = buildPark();
    bufs = {
      park: gl.createBuffer(), parkN: park.length / 10,
      boxPos: gl.createBuffer(), boxNrm: gl.createBuffer(), boxIdx: gl.createBuffer(),
      sphPos: gl.createBuffer(), sphNrm: gl.createBuffer(), sphIdx: gl.createBuffer()
    };
    gl.bindBuffer(gl.ARRAY_BUFFER, bufs.park);
    gl.bufferData(gl.ARRAY_BUFFER, park, gl.STATIC_DRAW);
    meshes = { box: unitBox(), sph: sphereMesh(4, 6) };
    function upload(mesh, pos, nrm, idx) {
      gl.bindBuffer(gl.ARRAY_BUFFER, pos);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.pos, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, nrm);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.nrm, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.idx, gl.STATIC_DRAW);
    }
    upload(meshes.box, bufs.boxPos, bufs.boxNrm, bufs.boxIdx);
    upload(meshes.sph, bufs.sphPos, bufs.sphNrm, bufs.sphIdx);
    meshes.box.count = meshes.box.idx.length;
    meshes.sph.count = meshes.sph.idx.length;
    buckets = {
      box: { buf: gl.createBuffer(), data: new Float32Array(MAX * STRIDE), n: 0 },
      sph: { buf: gl.createBuffer(), data: new Float32Array(MAX * STRIDE), n: 0 }
    };
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0.53, 0.76, 0.96, 1);
    return true;
  }
  var camNow = null;
  function add(kind, x, y, z, sx, sy, sz, col, yaw, pitch) {
    if (camNow) {
      var dx = x - camNow.eye[0], dy = y - camNow.eye[1], dz = z - camNow.eye[2];
      var lx = camNow.at[0] - camNow.eye[0], ly = camNow.at[1] - camNow.eye[1], lz = camNow.at[2] - camNow.eye[2];
      if (dx * lx + dy * ly + dz * lz < -120) return;
    }
    var b = buckets[kind];
    if (!b || b.n >= MAX || !col) return;
    var o = b.n * STRIDE;
    b.data[o] = x; b.data[o + 1] = y; b.data[o + 2] = z;
    b.data[o + 3] = sx; b.data[o + 4] = sy; b.data[o + 5] = sz;
    b.data[o + 6] = col[0]; b.data[o + 7] = col[1]; b.data[o + 8] = col[2];
    b.data[o + 9] = yaw || 0; b.data[o + 10] = pitch || 0;
    b.n++;
  }
  function put(kind, x, z, yaw, lx, ly, lz, sx, sy, sz, col, extraYaw, pitch) {
    var cya = Math.cos(yaw), sya = Math.sin(yaw);
    add(kind, x + lx * cya + lz * sya, ly, z - lx * sya + lz * cya, sx, sy, sz, col, yaw + (extraYaw || 0), pitch || 0);
  }
  /* Shared figure builder. Legacy Ballgame draws these parts; the stadium
     calls the same function so caps, uniforms, bats, and proportions match. */
  function emitFigure(emit, x, z, col, pants, anim, pose, marked, yaw, far, helmet, numInk) {
    var skins = [[0.97, 0.8, 0.66], [0.86, 0.62, 0.44], [0.62, 0.42, 0.3], [0.93, 0.74, 0.56]];
    var skin = skins[(Math.abs(Math.round(x * 3 + z)) ) % skins.length];
    var belt = [0.95, 0.76, 0.18];
    var cleat = [0.08, 0.08, 0.1];
    var sock = [0.94, 0.94, 0.96];
    var gloveC = [0.62, 0.36, 0.16];
    var wood = [0.62, 0.38, 0.16];
    var numC = numInk || [0.97, 0.94, 0.86];
    var phase = pose === "wind" ? Math.max(0, Math.min(1, anim)) : 0;
    var kick = pose === "wind" ? Math.sin(phase * Math.PI) : 0;
    var bob = pose === "run" ? Math.abs(Math.sin(anim * 8)) * 0.28 : 0;
    var stride = pose === "run" ? Math.sin(anim * 8) * 1.15 : 0;
    var drop = pose === "crouch" ? 1.15 : 0;
    var yLift = bob - drop;
    var swing = pose === "swing" ? 1 : (pose === "bat" ? 0.18 : 0);
    emit("sph", x, 0.08 * BODY, z, (marked ? 2.3 : 1.85) * BODY, 0.045 * BODY, (marked ? 1.4 : 1.15) * BODY, [0.02, 0.07, 0.03], 0, 0);
    if (marked) {
      for (var k = 0; k < 12; k++) {
        var a = k / 12 * Math.PI * 2;
        emit("box", x + Math.cos(a) * 2.5 * BODY, 0.18 * BODY, z + Math.sin(a) * 2.5 * BODY, 0.36 * BODY, 0.07 * BODY, 0.14 * BODY, [1, 0.84, 0.2], a, 0);
      }
    }
    function part(kind, lx, ly, lz, sx, sy, sz, c, ey, ep) {
      var cya = Math.cos(yaw), sya = Math.sin(yaw);
      emit(kind, x + (lx * BODY) * cya + (lz * BODY) * sya, (ly + yLift) * BODY, z - (lx * BODY) * sya + (lz * BODY) * cya, sx * BODY, sy * BODY, sz * BODY, c, yaw + (ey || 0), ep || 0);
    }
    var plant = pose === "wind" ? -0.15 : -stride * 0.25;
    var lead = pose === "wind" ? kick * 0.7 : stride * 0.25;
    part("sph", -0.4, 0.22 + kick * 0.55, lead, 0.3, 0.16, 0.48, cleat);
    part("sph", 0.4, 0.22, plant, 0.3, 0.16, 0.48, cleat);
    part("sph", -0.36, 0.72 + kick * 0.7, lead * 0.8, 0.24, 0.4, 0.24, pose === "crouch" ? [0.16, 0.2, 0.3] : sock);
    part("sph", 0.36, 0.72, plant * 0.6, 0.24, 0.4, 0.24, pose === "crouch" ? [0.16, 0.2, 0.3] : sock);
    part("sph", -0.34, 2.15 + kick * 0.85, lead * 0.45, 0.46, 0.86, 0.42, pants);
    part("sph", 0.34, 2.05, -0.05, 0.46, 0.88, 0.42, pants);
    part("sph", 0, 2.72, 0, pose === "crouch" ? 1.12 : 0.92, 0.16, 0.52, belt);
    var chestY = pose === "crouch" ? 3.02 : 3.32;
    var twist = pose === "swing" ? -0.55 : (pose === "bat" ? 0.4 : (pose === "wind" ? -0.25 * kick : 0));
    part("sph", 0, chestY, 0, pose === "crouch" ? 1.15 : 1.05, pose === "crouch" ? 0.82 : 1.02, pose === "crouch" ? 0.68 : 0.55, col, twist, 0);
    if (!far) part("box", 0, chestY + 0.08, -0.58, 0.12, 0.42, 0.03, numC, twist, 0);
    var cock = pose === "wind" ? (0.45 - phase) * 0.9 : 0;
    var thru = pose === "wind" && phase > 0.5 ? (phase - 0.5) * 1.5 : 0;
    if (pose === "bat" || pose === "swing") {
      var batPitch = 0.9 - swing * 1.15;
      part("sph", 0.72, chestY + 0.05, 0.12, 0.32, 0.32, 0.3, col, twist, 0);
      part("sph", 0.78, chestY + 0.15, 0.25 + swing * 0.2, 0.2, 0.55, 0.2, skin, twist, 0);
      part("sph", -0.12, chestY + 0.2, 0.08, 0.28, 0.28, 0.26, col, twist, 0);
      part("sph", -0.15, chestY + 0.35 - swing * 0.15, 0.2, 0.18, 0.5, 0.18, skin, twist, 0);
      part("box", 0.15, chestY + 0.55 - swing * 0.2, 0.15, 0.045, 0.045, 0.7, wood, twist * 0.3, batPitch);
      part("box", 0.42, chestY + 0.85 - swing * 0.4, 0.48, 0.1, 0.1, 1.05, wood, twist * 0.3, batPitch);
    } else if (pose !== "ump") {
      part("sph", -0.78, chestY + 0.08, 0.05, 0.32, 0.32, 0.28, col);
      part("sph", -0.95, chestY + 0.12, 0.18, 0.2, 0.52, 0.2, skin);
      part("sph", -1.15, chestY + 0.18, 0.42, 0.38, 0.26, 0.36, gloveC);
      part("sph", 0.78, chestY + 0.12, -0.05, 0.32, 0.32, 0.28, col);
      part("sph", 0.95, chestY + 0.28 + kick * 0.15, -0.2 - cock + thru, 0.2, 0.55, 0.2, col);
      if (pose === "wind" && phase < 0.72) part("sph", 0.95, chestY + 0.45, -0.05 - cock * 0.4, 0.2, 0.2, 0.2, [0.97, 0.97, 0.98]);
    } else {
      part("sph", -1.05, chestY - 0.1, 0.12, 0.18, 0.5, 0.18, [0.06, 0.06, 0.08]);
      part("sph", 1.05, chestY - 0.1, 0.12, 0.18, 0.5, 0.18, [0.06, 0.06, 0.08]);
    }
    var headY = chestY + 1.55;
    part("sph", 0, chestY + 1.05, 0, 0.32, 0.34, 0.3, skin);
    part("sph", 0, headY, 0, 0.62, 0.6, 0.58, skin);
    if (!far) {
      part("sph", 0.16, headY + 0.04, 0.5, 0.09, 0.1, 0.07, [0.12, 0.1, 0.08]);
      part("sph", -0.16, headY + 0.04, 0.5, 0.09, 0.1, 0.07, [0.12, 0.1, 0.08]);
      part("box", 0, headY - 0.18, 0.54, 0.16, 0.025, 0.03, [0.62, 0.28, 0.3]);
    }
    var batting = pose === "bat" || pose === "swing";
    var lid = helmet || col;
    part("sph", 0, headY + 0.28, -0.02, 0.7, 0.38, 0.66, lid);
    if (batting) {
      part("sph", 0.52, headY + 0.02, 0.05, 0.14, 0.26, 0.2, lid);
      part("sph", -0.52, headY + 0.02, 0.05, 0.14, 0.26, 0.2, lid);
    } else {
      part("box", 0, headY - 0.02, 0.78, 0.62, 0.035, 0.26, col);
    }
    if (pose === "crouch") {
      part("sph", 0, headY + 0.02, 0.5, 0.55, 0.36, 0.22, lid);
      part("box", 0, chestY, 0.52, 0.72, 0.5, 0.1, col);
    }
  }
  function player(x, z, col, pants, anim, pose, marked, yaw, far, helmet, numInk) {
    emitFigure(add, x, z, col, pants, anim, pose, marked, yaw, far, helmet, numInk);
  }
  var HOME_ROWS = 7, HOME_COLS = 20, LINE_TIERS = 5, LINE_SEATS = 32;
  var FAN_STRIDE = 16;
  var fanSeats = null, fanSeatN = 0, seatSeats = null, seatSeatN = 0, fanProg = null, fanMesh = null, fanBucket = null, seatProg = null, pointProg = null, pointBuf = null, seatMesh = null, seatBucket = null;
  function buildFanMesh(detailed) {
    var pos = [], nrm = [], part = [], idx = [];
    function vert(x, y, z, nx, ny, nz, p) {
      pos.push(x, y, z);
      var l = Math.hypot(nx, ny, nz) || 1;
      nrm.push(nx / l, ny / l, nz / l);
      part.push(p);
    }
    function ellipsoid(cx, cy, cz, rx, ry, rz, p, lat, lon) {
      var base = pos.length / 3;
      for (var iy = 0; iy <= lat; iy++) {
        var phi = iy / lat * Math.PI;
        var sp = Math.sin(phi), cp = Math.cos(phi);
        for (var ix = 0; ix <= lon; ix++) {
          var th = ix / lon * Math.PI * 2;
          var nx = sp * Math.cos(th), ny = cp, nz = sp * Math.sin(th);
          vert(cx + nx * rx, cy + ny * ry, cz + nz * rz, nx, ny, nz, p);
        }
      }
      var stride = lon + 1;
      for (var y = 0; y < lat; y++) {
        for (var x = 0; x < lon; x++) {
          var a = base + y * stride + x;
          idx.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
        }
      }
    }
    function boxPart(cx, cy, cz, hx, hy, hz, p) {
      var F = [
        [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], [0, 0, 1]],
        [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1], [0, 0, -1]],
        [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1], [0, 1, 0]],
        [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], [0, -1, 0]],
        [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1], [1, 0, 0]],
        [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, 0, 0]]
      ];
      for (var f = 0; f < 6; f++) {
        var base = pos.length / 3;
        var n = F[f][4];
        for (var i = 0; i < 4; i++) {
          var c = F[f][i];
          vert(cx + c[0] * hx, cy + c[1] * hy, cz + c[2] * hz, n[0], n[1], n[2], p);
        }
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
    function card(y, w, h, z, p) {
      var base = pos.length / 3;
      vert(-w, y - h, z, 0, 0, 1, p);
      vert(w, y - h, z, 0, 0, 1, p);
      vert(w, y + h, z, 0, 0, 1, p);
      vert(-w, y + h, z, 0, 0, 1, p);
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    if (!detailed) {
      card(0.72, 0.4, 0.42, 0, 2);
      card(1.32, 0.22, 0.24, 0.02, 0);
      card(1.5, 0.24, 0.12, 0, 1);
    } else {
      ellipsoid(0, 0.86, 0.04, 0.46, 0.4, 0.34, 2, 3, 5);
      ellipsoid(0, 0.4, 0.1, 0.38, 0.22, 0.3, 3, 2, 4);
      ellipsoid(0, 1.48, 0.02, 0.28, 0.3, 0.26, 0, 3, 6);
      ellipsoid(0, 1.66, -0.04, 0.3, 0.16, 0.28, 1, 2, 5);
      ellipsoid(-0.5, 0.98, 0.16, 0.13, 0.26, 0.13, 2, 2, 4);
      ellipsoid(0.5, 0.98, 0.16, 0.13, 0.26, 0.13, 2, 2, 4);
      ellipsoid(-0.55, 0.74, 0.32, 0.11, 0.11, 0.16, 0, 2, 4);
      ellipsoid(0.58, 1.12, 0.3, 0.1, 0.16, 0.1, 0, 2, 4);
      ellipsoid(0, 1.72, 0.04, 0.32, 0.12, 0.3, 4, 2, 5);
      boxPart(0, 1.64, 0.32, 0.32, 0.045, 0.18, 4);
      boxPart(0.72, 1.48, 0.22, 0.09, 0.42, 0.09, 5);
      boxPart(-0.7, 1.28, 0.12, 0.035, 0.4, 0.035, 6);
      boxPart(-0.92, 1.58, 0.12, 0.18, 0.14, 0.025, 6);
    }
    return {
      pos: new Float32Array(pos),
      nrm: new Float32Array(nrm),
      part: new Float32Array(part),
      idx: new Uint16Array(idx)
    };
  }
  function buildFanSeats() {
    var shirts = [
      [0.12, 0.37, 0.66], [0.08, 0.28, 0.55], [0.98, 0.78, 0.22],
      [0.77, 0.29, 0.2], [0.58, 0.18, 0.14], [0.94, 0.82, 0.56],
      [0.2, 0.48, 0.34], [0.45, 0.28, 0.62], [0.93, 0.93, 0.96], [0.22, 0.26, 0.32]
    ];
    var skins = [[0.97, 0.8, 0.66], [0.93, 0.74, 0.56], [0.8, 0.58, 0.4], [0.62, 0.42, 0.3], [0.45, 0.3, 0.22], [0.86, 0.66, 0.5]];
    var hairs = [[0.1, 0.07, 0.05], [0.28, 0.16, 0.08], [0.52, 0.34, 0.16], [0.82, 0.66, 0.32], [0.48, 0.16, 0.1], [0.32, 0.32, 0.36], [0.06, 0.06, 0.08]];
    var list = [];
    function seat(x, y, z, yaw, id, scale) {
      var gulls = [[0.12, 0.37, 0.66], [0.08, 0.28, 0.55], [0.98, 0.78, 0.22], [0.93, 0.93, 0.96]];
      var glads = [[0.77, 0.29, 0.2], [0.58, 0.18, 0.14], [0.94, 0.82, 0.56], [0.22, 0.26, 0.32]];
      var pool = (id % 8) === 0 ? shirts : (x > 12 ? gulls : (x < -12 ? glads : shirts));
      var shirt = pool[id % pool.length];
      var skin = skins[id % skins.length];
      var hair = hairs[(id * 3) % hairs.length];
      var team = x < -12 ? 1 : 0;
      if ((id % 8) === 0) team = id % 2;
      var flags = ((id % 3) === 0 ? 1 : 0) + ((id % 5) === 1 ? 2 : 0) + ((id % 7) === 2 ? 4 : 0) + (team ? 8 : 0);
      var phase = x * 0.12 + z * 0.04;
      list.push(x, y, z, yaw, shirt[0], shirt[1], shirt[2], phase, skin[0], skin[1], skin[2], flags, hair[0], hair[1], hair[2], scale);
    }
    var seatList = [];
    function addSeat(x, y, z, yaw, id, home) {
      var green = (id % 11) < 7;
      var col = green ? [0.16, 0.42, 0.26] : ((id % 2) ? [0.15, 0.34, 0.62] : [0.62, 0.24, 0.18]);
      seatList.push(x, y, z, yaw, col[0], col[1], col[2], 0);
      if ((id % 20) < (home ? 17 : 14)) seat(x, y + 0.12, z, yaw, id, 0.68);
    }
    var BSPAN = 1.9, BR0 = 40, BSTEP = 3.2, BRISE = 1.48, BROWS = 14;
    var BA0 = Math.PI - BSPAN / 2;
    var seatId = 0;
    for (var brow = 0; brow < BROWS; brow++) {
      var rad = BR0 + brow * BSTEP + BSTEP * 0.42;
      var hy = (brow + 1) * BRISE;
      var count = Math.max(12, Math.floor(rad * BSPAN / 1.55));
      for (var s = 0; s < count; s++) {
        var u = (s + 0.5) / count;
        if (Math.abs(u - 0.33) < 0.032 || Math.abs(u - 0.67) < 0.032) continue;
        var a = BA0 + u * BSPAN;
        addSeat(Math.sin(a) * rad, hy, Math.cos(a) * rad, a + Math.PI, seatId++, true);
      }
    }
    for (var side = -1; side <= 1; side += 2) {
      var d = side > 0 ? [0.7071, 0.7071] : [-0.7071, 0.7071];
      var out = side > 0 ? [0.7071, -0.7071] : [-0.7071, -0.7071];
      var face = side > 0 ? -0.785 : 0.785;
      for (var tier = 0; tier < 12; tier++) {
        var off = 13 + tier * 2.9 + 1.35;
        var hy = (tier + 1) * 1.32;
        var count = 78;
        for (var k = 0; k < count; k++) {
          if (k % 18 === 0) continue;
          var t = 48 + (k + 0.5) * ((205 - 48) / count);
          if (t > 54 && t < 98 && tier < 2) continue;
          addSeat(d[0] * t + out[0] * off, hy, d[1] * t + out[1] * off, face, seatId++, true);
        }
      }
    }
    for (var orow = 0; orow < 6; orow++) {
      var orad = WALL_R + 8 + orow * 4.8 + 2.1;
      var hy = 7.25 + orow * 1.45;
      var count = Math.floor(orad * 1.24 / 3.1);
      for (var seg = 0; seg < count; seg++) {
        var u = (seg + 0.5) / count;
        var oa = -0.62 + u * 1.24;
        if (Math.abs(oa) < 0.14) continue;
        addSeat(Math.sin(oa) * orad, hy, Math.cos(oa) * orad, oa + Math.PI, seatId++, false);
      }
    }
    fanSeatN = list.length / FAN_STRIDE;
    fanSeats = new Float32Array(list);
    seatSeatN = seatList.length / 8;
    seatSeats = new Float32Array(seatList);
  }
  buildFanSeats();
  function crowdSize() { return fanSeatN; }
  function uploadFanMesh(mesh) {
    var pos = gl.createBuffer(), nrm = gl.createBuffer(), part = gl.createBuffer(), idx = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pos);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.pos, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, nrm);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.nrm, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, part);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.part, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.idx, gl.STATIC_DRAW);
    return { pos: pos, nrm: nrm, part: part, idx: idx, count: mesh.idx.length };
  }
  function initFans() {
    if (!ext || fanProg) return;
    function compile(kind, src) {
      var s = gl.createShader(kind);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
      return s;
    }
    var vs = compile(gl.VERTEX_SHADER, [
      "attribute vec3 aPos; attribute vec3 aN; attribute float aPart;",
      "attribute vec4 iP; attribute vec4 iShirt; attribute vec4 iSkin; attribute vec4 iHair;",
      "uniform mat4 uVP; uniform float uTime; uniform float uAmp;",
      "varying vec3 vC; varying vec3 vN;",
      "void main(){",
      "float flags=iSkin.w; float part=aPart; float hide=0.0;",
      "if(part>3.5 && part<4.5 && mod(flags,2.0)<0.5) hide=1.0;",
      "if(part>4.5 && part<5.5 && mod(floor(flags/2.0),2.0)<0.5) hide=1.0;",
      "if(part>5.5 && mod(floor(flags/4.0),2.0)<0.5) hide=1.0;",
      "vec3 p=hide>0.5?vec3(0.0):aPos*iHair.w;",
      "float cy=cos(iP.w), sy=sin(iP.w);",
      "vec3 r=vec3(p.x*cy+p.z*sy, p.y, -p.x*sy+p.z*cy);",
      "float bob=sin(uTime*2.5+iShirt.w)*uAmp;",
      "vec3 wpos=vec3(iP.x+r.x, iP.y+r.y+bob, iP.z+r.z);",
      "gl_Position=uVP*vec4(wpos,1.0);",
      "float teamBit=mod(floor(flags/8.0),2.0);",
      "vec3 team=teamBit>0.5?vec3(0.77,0.29,0.20):vec3(0.12,0.37,0.66);",
      "vec3 foam=teamBit>0.5?vec3(0.95,0.84,0.58):vec3(1.0,0.82,0.22);",
      "vec3 col=iSkin.rgb;",
      "if(part>0.5 && part<1.5) col=iHair.rgb;",
      "else if(part>1.5 && part<2.5) col=iShirt.rgb;",
      "else if(part>2.5 && part<3.5) col=vec3(0.14,0.15,0.2);",
      "else if(part>3.5 && part<4.5) col=team;",
      "else if(part>4.5 && part<5.5) col=foam;",
      "else if(part>5.5) col=team;",
      "vC=col;",
      "vN=vec3(aN.x*cy+aN.z*sy, aN.y, -aN.x*sy+aN.z*cy);",
      "}"
    ].join("\n"));
    var fs = compile(gl.FRAGMENT_SHADER, [
      "precision mediump float; varying vec3 vC; varying vec3 vN;",
      "void main(){",
      "vec3 L=normalize(vec3(-0.32,0.9,0.22));",
      "float wrap=clamp(dot(normalize(vN),L)*0.5+0.55,0.0,1.0);",
      "float d=0.42+0.62*wrap;",
      "gl_FragColor=vec4(vC*d+vec3(0.55,0.72,0.9)*0.06,1.0);",
      "}"
    ].join("\n"));
    if (!vs || !fs) return;
    var p = gl.createProgram();
    gl.attachShader(p, vs); gl.attachShader(p, fs);
    ["aPos", "aN", "aPart", "iP", "iShirt", "iSkin", "iHair"].forEach(function (name, i) { gl.bindAttribLocation(p, i, name); });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return;
    fanProg = p;
    fanMesh = { near: uploadFanMesh(buildFanMesh(true)), far: uploadFanMesh(buildFanMesh(false)) };
    var cap = Math.max(fanSeatN, 8);
    fanBucket = {
      near: { buf: gl.createBuffer(), data: new Float32Array(cap * FAN_STRIDE), n: 0 },
      far: { buf: gl.createBuffer(), data: new Float32Array(8 * FAN_STRIDE), n: 0 }
    };
    pointBuf = { buf: gl.createBuffer(), data: new Float32Array(cap * 7), n: 0, max: cap };
    var pvs = compile(gl.VERTEX_SHADER, [
      "attribute vec3 aPos; attribute vec3 aC; attribute float aS;",
      "uniform mat4 uVP;",
      "varying vec3 vC;",
      "void main(){ gl_Position=uVP*vec4(aPos,1.0); gl_PointSize=aS; vC=aC; }"
    ].join("\n"));
    var pfs = compile(gl.FRAGMENT_SHADER, [
      "precision mediump float; varying vec3 vC;",
      "void main(){ gl_FragColor=vec4(vC*0.92+vec3(0.04),1.0); }"
    ].join("\n"));
    if (pvs && pfs) {
      pointProg = gl.createProgram();
      gl.attachShader(pointProg, pvs); gl.attachShader(pointProg, pfs);
      gl.bindAttribLocation(pointProg, 0, "aPos");
      gl.bindAttribLocation(pointProg, 1, "aC");
      gl.bindAttribLocation(pointProg, 2, "aS");
      gl.linkProgram(pointProg);
      if (!gl.getProgramParameter(pointProg, gl.LINK_STATUS)) pointProg = null;
    }
    var svs = compile(gl.VERTEX_SHADER, [
      "attribute vec3 aPos; attribute vec4 iP; attribute vec3 iC;",
      "uniform mat4 uVP;",
      "varying vec3 vC;",
      "void main(){",
      "float cy=cos(iP.w), sy=sin(iP.w);",
      "vec3 r=vec3(aPos.x*cy+aPos.z*sy, aPos.y, -aPos.x*sy+aPos.z*cy);",
      "gl_Position=uVP*vec4(iP.xyz+r,1.0); vC=iC;",
      "}"
    ].join("\n"));
    var sfs = compile(gl.FRAGMENT_SHADER, [
      "precision mediump float; varying vec3 vC;",
      "void main(){ gl_FragColor=vec4(vC*0.86+vec3(0.03),1.0); }"
    ].join("\n"));
    if (svs && sfs) {
      seatProg = gl.createProgram();
      gl.attachShader(seatProg, svs); gl.attachShader(seatProg, sfs);
      gl.bindAttribLocation(seatProg, 0, "aPos");
      gl.bindAttribLocation(seatProg, 3, "iP");
      gl.bindAttribLocation(seatProg, 4, "iC");
      gl.linkProgram(seatProg);
      if (!gl.getProgramParameter(seatProg, gl.LINK_STATUS)) seatProg = null;
    }
    if (seatProg) {
      var cpos = [], cidx = [];
      function cquad(pts) {
        var b = cpos.length / 3;
        for (var i = 0; i < 4; i++) cpos.push(pts[i][0], pts[i][1], pts[i][2]);
        cidx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
      cquad([[-0.32, 0.26, 0.26], [0.32, 0.26, 0.26], [0.32, 0.26, -0.22], [-0.32, 0.26, -0.22]]);
      cquad([[-0.32, 0.08, 0.26], [0.32, 0.08, 0.26], [0.32, 0.26, 0.26], [-0.32, 0.26, 0.26]]);
      cquad([[-0.32, 0.08, -0.22], [-0.32, 0.08, 0.26], [-0.32, 0.26, 0.26], [-0.32, 0.26, -0.22]]);
      cquad([[0.32, 0.08, 0.26], [0.32, 0.08, -0.22], [0.32, 0.26, -0.22], [0.32, 0.26, 0.26]]);
      cquad([[-0.3, 0.26, -0.2], [0.3, 0.26, -0.2], [0.3, 0.92, -0.16], [-0.3, 0.92, -0.16]]);
      cquad([[-0.3, 0.26, -0.16], [-0.3, 0.92, -0.12], [0.3, 0.92, -0.12], [0.3, 0.26, -0.16]]);
      var cp = gl.createBuffer(), ci = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, cp);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(cpos), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ci);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(cidx), gl.STATIC_DRAW);
      seatMesh = { pos: cp, idx: ci, count: cidx.length };
      seatBucket = { buf: gl.createBuffer(), data: new Float32Array(Math.max(seatSeatN, 8) * 8), n: 0 };
    }
  }
  function drawFans(cam, st) {
    if (!ext) return;
    initFans();
    if (!fanProg || !fanSeats) return;
    var cheer = st.phase === "live" || st.phase === "replay" || st.playKind === "hr";
    var eye = cam.eye, at = cam.at, fov = cam.fov || 0.7;
    var lx = at[0] - eye[0], ly = at[1] - eye[1], lz = at[2] - eye[2];
    var llen = Math.hypot(lx, ly, lz) || 1;
    var half = Math.atan(Math.tan(fov * 0.5) * 1.65) + 0.05;
    var limit = Math.cos(half);
    fanBucket.near.n = 0;
    fanBucket.far.n = 0;
    if (pointBuf) pointBuf.n = 0;
    for (var i = 0; i < fanSeatN; i++) {
      var o = i * FAN_STRIDE;
      var x = fanSeats[o], y = fanSeats[o + 1], z = fanSeats[o + 2];
      var dx = x - eye[0], dy = y + 1.2 - eye[1], dz = z - eye[2];
      var dist = Math.hypot(dx, dy, dz) || 1;
      if ((dx * lx + dy * ly + dz * lz) / (dist * llen) < limit) continue;
      if (dist < 42 && fanBucket.near.n < 70) {
        fanBucket.near.data.set(fanSeats.subarray(o, o + FAN_STRIDE), fanBucket.near.n * FAN_STRIDE);
        fanBucket.near.n++;
      } else if (pointBuf && pointBuf.n < pointBuf.max) {
        var p = pointBuf.n * 7;
        var pxScale = (fov < 0.4 ? 0.45 : 1.15) / dist / (2 * Math.tan(fov * 0.5)) * gl.canvas.height;
        pointBuf.data[p] = x;
        pointBuf.data[p + 1] = y + 0.7;
        pointBuf.data[p + 2] = z;
        pointBuf.data[p + 3] = fanSeats[o + 4];
        pointBuf.data[p + 4] = fanSeats[o + 5];
        pointBuf.data[p + 5] = fanSeats[o + 6];
        var capPx = fov < 0.4 ? 4 : 14;
        pointBuf.data[p + 6] = pxScale < 2 ? 2 : pxScale > capPx ? capPx : pxScale;
        pointBuf.n++;
      }
    }
    var vp = mul(perspective(fov, gl.canvas.width / gl.canvas.height, 0.4, 980), lookAt(eye, at));
    gl.useProgram(fanProg);
    gl.uniformMatrix4fv(gl.getUniformLocation(fanProg, "uVP"), false, vp);
    gl.uniform1f(gl.getUniformLocation(fanProg, "uTime"), (st.anim || 0) * (cheer ? 3.2 : 1));
    gl.uniform1f(gl.getUniformLocation(fanProg, "uAmp"), cheer ? 0.22 : 0.06);
    [["near", fanMesh.near]].forEach(function (slot) {
      var b = fanBucket[slot[0]];
      if (!b.n) return;
      var mesh = slot[1];
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.pos);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      gl.enableVertexAttribArray(0);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.nrm);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
      gl.enableVertexAttribArray(1);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.part);
      gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 0, 0);
      gl.enableVertexAttribArray(2);
      ext.vertexAttribDivisorANGLE(2, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, b.buf);
      gl.bufferData(gl.ARRAY_BUFFER, b.data.subarray(0, b.n * FAN_STRIDE), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(3); gl.enableVertexAttribArray(4); gl.enableVertexAttribArray(5); gl.enableVertexAttribArray(6);
      gl.vertexAttribPointer(3, 4, gl.FLOAT, false, FAN_STRIDE * 4, 0);
      gl.vertexAttribPointer(4, 4, gl.FLOAT, false, FAN_STRIDE * 4, 16);
      gl.vertexAttribPointer(5, 4, gl.FLOAT, false, FAN_STRIDE * 4, 32);
      gl.vertexAttribPointer(6, 4, gl.FLOAT, false, FAN_STRIDE * 4, 48);
      ext.vertexAttribDivisorANGLE(3, 1);
      ext.vertexAttribDivisorANGLE(4, 1);
      ext.vertexAttribDivisorANGLE(5, 1);
      ext.vertexAttribDivisorANGLE(6, 1);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idx);
      ext.drawElementsInstancedANGLE(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0, b.n);
      draws++;
    });
    if (pointProg && pointBuf && pointBuf.n) {
      gl.useProgram(pointProg);
      gl.uniformMatrix4fv(gl.getUniformLocation(pointProg, "uVP"), false, vp);
      gl.bindBuffer(gl.ARRAY_BUFFER, pointBuf.buf);
      gl.bufferData(gl.ARRAY_BUFFER, pointBuf.data.subarray(0, pointBuf.n * 7), gl.DYNAMIC_DRAW);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 12);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 28, 24);
      gl.enableVertexAttribArray(2);
      ext.vertexAttribDivisorANGLE(0, 0);
      ext.vertexAttribDivisorANGLE(1, 0);
      ext.vertexAttribDivisorANGLE(2, 0);
      gl.drawArrays(gl.POINTS, 0, pointBuf.n);
      draws++;
      gl.disableVertexAttribArray(1);
    }
    if (seatProg && seatMesh && seatSeats) {
      seatBucket.n = 0;
      var capS = seatBucket.data.length / 8;
      for (var si = 0; si < seatSeatN && seatBucket.n < capS; si++) {
        var so = si * 8;
        var sx = seatSeats[so], sy = seatSeats[so + 1], sz = seatSeats[so + 2];
        var sdx = sx - eye[0], sdy = sy - eye[1], sdz = sz - eye[2];
        var sd = Math.hypot(sdx, sdy, sdz) || 1;
        if ((sdx * lx + sdy * ly + sdz * lz) / (sd * llen) < limit) continue;
        if (sd > 72) continue;
        seatBucket.data.set(seatSeats.subarray(so, so + 8), seatBucket.n * 8);
        seatBucket.n++;
      }
      if (seatBucket.n) {
        gl.useProgram(seatProg);
        gl.uniformMatrix4fv(gl.getUniformLocation(seatProg, "uVP"), false, vp);
        gl.bindBuffer(gl.ARRAY_BUFFER, seatMesh.pos);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(0);
        ext.vertexAttribDivisorANGLE(0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, seatBucket.buf);
        gl.bufferData(gl.ARRAY_BUFFER, seatBucket.data.subarray(0, seatBucket.n * 8), gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(3); gl.enableVertexAttribArray(4);
        gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 32, 0);
        gl.vertexAttribPointer(4, 3, gl.FLOAT, false, 32, 16);
        ext.vertexAttribDivisorANGLE(3, 1);
        ext.vertexAttribDivisorANGLE(4, 1);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, seatMesh.idx);
        ext.drawElementsInstancedANGLE(gl.TRIANGLES, seatMesh.count, gl.UNSIGNED_SHORT, 0, seatBucket.n);
        draws++;
      }
    }
    ext.vertexAttribDivisorANGLE(3, 0);
    ext.vertexAttribDivisorANGLE(4, 0);
    ext.vertexAttribDivisorANGLE(5, 0);
    ext.vertexAttribDivisorANGLE(6, 0);
    gl.disableVertexAttribArray(4);
    gl.disableVertexAttribArray(5);
    gl.disableVertexAttribArray(6);
  }
  function cameraFor(st) {
    if (st.cam === "park" || st.phase === "park") return { eye: [0, 36, -46], at: [0, 4, 210], fov: 1.02 };
    if (st.cam === "crowd" || st.phase === "crowd") return { eye: [10, 5.2, -28], at: [-8, 2.8, -58], fov: 0.5 };
    if ((st.phase === "replay" || st.cam === "replay") && st.camEye && st.camAt) {
      return { eye: st.camEye, at: st.camAt, fov: 0.62 };
    }
    if (st.phase === "replay" || st.cam === "replay") return { eye: [2, 20, -48], at: [0, 5, 260], fov: 0.68 };
    if ((st.cam === "follow" || st.phase === "live" || st.phase === "celebrate") && st.camEye && st.camAt) {
      return { eye: st.camEye, at: st.camAt, fov: 0.62 };
    }
    if (st.cam === "follow" || st.phase === "live") {
      return { eye: [55, 20, 230], at: [-8, 8, 340], fov: 0.7 };
    }
    if (st.phase === "bat") return { eye: [72, 7.8, 6], at: [-2, 4.2, -4], fov: 0.54 };
    return { eye: [0.5, 42, 180], at: [1.5, 4, 20], fov: 0.28 };
  }
  function actorBox(vp, x, z, y0, y1, hx) {
    var minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9, n = 0;
    var ys = [y0, (y0 + y1) * 0.5, y1];
    var offs = [-hx, 0, hx];
    for (var yi = 0; yi < ys.length; yi++) {
      for (var xi = 0; xi < offs.length; xi++) {
        for (var zi = 0; zi < offs.length; zi++) {
          var p = project(vp, x + offs[xi], ys[yi], z + offs[zi] * 0.65);
          if (!p) continue;
          n++;
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
        }
      }
    }
    if (!n) return null;
    return { left: minX, right: maxX, top: minY, bottom: maxY, h: maxY - minY, w: maxX - minX };
  }
  function plateFrame(st) {
    st = st || { phase: "pitch" };
    var cam = cameraFor(st);
    var vp = mul(perspective(cam.fov || 0.7, 960 / 600, 0.4, 980), lookAt(cam.eye, cam.at));
    return {
      pitcher: actorBox(vp, 0, 60.5, 1.2 * BODY, 7.15 * BODY, 1.45 * BODY),
      batter: actorBox(vp, 4.6, 1.5, 0, 5.9 * BODY, 1.35 * BODY),
      catcher: actorBox(vp, -0.2, -3.4, 0, 4.4 * BODY, 1.15 * BODY),
      umpire: actorBox(vp, 0.6, -7.4, 0, 5.9 * BODY, 1.05 * BODY),
      ball: actorBox(vp, 12, 180, 42, 50, 2.2),
      w: 960,
      h: 600
    };
  }
  function project(vp, x, y, z) {
    var cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
    var cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
    var cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
    if (!cw) return null;
    return { x: (cx / cw * 0.5 + 0.5) * 960, y: (1 - (cy / cw * 0.5 + 0.5)) * 600 };
  }
  function kitRgb(id, fallbackHex) {
    var T = root.CATeamColors;
    var k = T && T.kit(id);
    var primary = k ? k.primary : (fallbackHex || "#888888");
    var pants = k ? k.pants : "#f8fafc";
    var helmet = k ? k.helmet : primary;
    var number = k ? k.number : "#ffffff";
    return {
      jersey: hex(primary),
      pants: hex(pants),
      helmet: hex(helmet),
      number: hex(number),
      primary: primary,
      pantsHex: pants,
      helmetHex: helmet,
      numberHex: number
    };
  }
  function materials(st) {
    st = st || {};
    var homeId = st.clubId || "gulls";
    var awayId = st.oppId || "gladiators";
    var home = kitRgb(homeId, st.clubColor);
    var away = kitRgb(awayId, st.oppColor);
    var pitcherId = st.half === "bot" ? awayId : homeId;
    var batterId = st.half === "bot" ? homeId : awayId;
    var pitcher = pitcherId === homeId ? home : away;
    var batter = batterId === homeId ? home : away;
    var mode = "plate";
    if (st.phase === "replay" || st.cam === "replay") mode = "replay";
    else if (st.fielders && (st.phase === "live" || st.cam === "follow")) mode = "field";
    return {
      mode: mode,
      homeId: homeId,
      awayId: awayId,
      pitcherId: pitcherId,
      batterId: batterId,
      fielderId: pitcherId,
      pitcher: pitcher,
      batter: batter,
      fielders: pitcher,
      catcher: pitcher,
      runners: batter
    };
  }
  function paintPlayer(x, z, kit, anim, pose, marked, yaw, far) {
    player(x, z, kit.jersey, kit.pants, anim, pose, marked, yaw, far, kit.helmet, kit.number);
  }
  function numbers(st) {
    var cam = cameraFor(st || { phase: "pitch" });
    var vp = mul(perspective(cam.fov || 0.7, 960 / 600, 0.4, 980), lookAt(cam.eye, cam.at));
    var mats = materials(st);
    var marks = [];
    function mark(x, z, y, text, kit) {
      var p = project(vp, x, y, z);
      if (!p) return;
      if (p.x < 8 || p.x > 952 || p.y < 8 || p.y > 592) return;
      marks.push({ x: p.x, y: p.y, text: text, ink: kit.numberHex });
    }
    if (mats.mode === "replay") mark(4.4, 1.2, 4.0 * BODY, "7", mats.batter);
    else if (mats.mode === "field") {
      mark(-6, 6, 3.9 * BODY, "7", mats.batter);
    } else {
      mark(0, 60.5, 4.15 * BODY, "1", mats.pitcher);
      mark(4.6, 1.5, 3.9 * BODY, "7", mats.batter);
    }
    return marks;
  }
  function render(st, ctx) {
    if (!boot()) return false;
    draws = 0;
    youScreen = null;
    buckets.box.n = 0;
    buckets.sph.n = 0;
    var cam = cameraFor(st);
    camNow = cam;
    /* Crowd is drawn after the players, one instanced draw per LOD. */
    var mats = materials(st);
    var vp = mul(perspective(cam.fov || 0.7, gl.canvas.width / gl.canvas.height, 0.4, 980), lookAt(cam.eye, cam.at));
    if (mats.mode === "replay") {
      paintPlayer(4.4, 1.2, mats.batter, 0.2, "swing", false, 2.55);
    } else if (mats.mode === "field") {
      var ball = st.ball || { x: 0, y: 80 };
      st.fielders.forEach(function (f, i) {
        var yaw = Math.atan2(ball.x - f.x, ball.y - f.y);
        paintPlayer(f.x, f.y, mats.fielders, (st.anim || 0) + i, i === st.you ? "run" : "ready", i === st.you, yaw, i !== st.you);
        if (i === st.you) youScreen = project(vp, f.x, 6.2 * BODY, f.y);
      });
      if (st.bases) {
        var bags = [FIRST, SECOND, THIRD];
        var nxt = [SECOND, THIRD, HOME];
        st.bases.forEach(function (on, i) {
          if (!on) return;
          var yaw = Math.atan2(nxt[i][0] - bags[i][0], nxt[i][1] - bags[i][1]);
          paintPlayer(bags[i][0] + (i === 0 ? 6 : 0), bags[i][1] + (i === 0 ? -4 : 4), mats.runners, (st.anim || 0) + 1, "run", false, yaw);
        });
      }
      paintPlayer(-6, 6, mats.batter, st.anim || 0, "bat", false, 2.4);
    } else {
      var wind = Math.min(1, (st.windT || 0) / 0.42);
      paintPlayer(0, 60.5, mats.pitcher, st.pitchT > 0 ? st.u : wind, "wind", false, Math.PI);
      paintPlayer(4.6, 1.5, mats.batter, st.swung ? 1 : 0.2, st.swung ? "swing" : "bat", false, 2.45);
      paintPlayer(-0.2, -3.4, mats.catcher, 0, "crouch", false, 0.05);
      player(0.6, -7.4, [0.07, 0.07, 0.09], [0.62, 0.63, 0.66], 0, "ump", false, 0.1);
    }
    var apex = (st.playKind === "hr" || st.phase === "replay") ? 46 : 24;
    if (st.phase === "replay") {
      var land = st.land || (st.replay && st.replay.land) || { x: 20, y: 300 };
      var ballU = st.ball && st.ball.ft && st.ball.t > 0 ? Math.min(0.92, st.ball.t / st.ball.ft) : Math.min(0.88, 0.2 + (st.replayT || 0) / 1.7);
      var spots = st.trail && st.trail.length ? st.trail : [];
      if (!spots.length) {
        for (var ti = 0; ti < 12; ti++) spots.push({ x: land.x * ti / 11, y: land.y * ti / 11 });
      }
      spots.forEach(function (p, i) {
        var along = spots.length < 2 ? ballU : i / (spots.length - 1);
        if (along > ballU + 0.02) return;
        add("sph", p.x, 2.2 + Math.sin(along * Math.PI) * apex, p.y, 1.15, 1.15, 1.15, [1, 0.82, 0.15], 0, 0);
      });
      add("sph", land.x * ballU, 3.4 + Math.sin(ballU * Math.PI) * apex, land.y * ballU, 2.1, 2.1, 2.1, [0.97, 0.97, 0.98], 0, 0);
    } else if (st.phase === "live" && st.ball) {
      var world = root.CABallgame && root.CABallgame.ballWorld && root.CABallgame.ballWorld(st);
      var liveU = world ? world.u : (st.ball.ft ? Math.min(1, st.ball.t / st.ball.ft) : 0.5);
      var liveX = world ? world.x : (st.land ? st.land.x * liveU : st.ball.x);
      var liveZ = world ? world.z : (st.land ? st.land.y * liveU : st.ball.y);
      var liveY = world ? world.y : 3.2 + Math.sin(liveU * Math.PI) * apex;
      var spots = st.trail && st.trail.length ? st.trail : [];
      spots.forEach(function (p, i) {
        var along = spots.length < 2 ? liveU : i / (spots.length - 1);
        if (along > liveU + 0.04) return;
        add("sph", p.x, 2 + Math.sin(along * Math.PI) * apex, p.y, 0.85, 0.85, 0.85, [1, 0.84, 0.18], 0, 0);
      });
      add("sph", liveX, liveY, liveZ, 1.25, 1.25, 1.25, [0.97, 0.97, 0.98], 0, 0);
      add("sph", liveX, 0.15, liveZ, 2.2, 0.1, 2.2, [0.1, 0.14, 0.12], 0, 0);
    }
    if ((st.phase === "pitch" || st.phase === "bat") && st.pitchT > 0) {
      var bx = (st.locX || 0) * 5;
      var bz = 60.5 - (st.u || 0) * 58;
      add("sph", bx, 3.6, bz, 0.36, 0.36, 0.36, [0.97, 0.97, 0.98], 0, 0);
    }
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    for (var a = 3; a <= 6; a++) gl.disableVertexAttribArray(a);
    if (ext) { ext.vertexAttribDivisorANGLE(3, 0); ext.vertexAttribDivisorANGLE(6, 0); }
    gl.useProgram(prog.mesh);
    gl.uniformMatrix4fv(gl.getUniformLocation(prog.mesh, "uVP"), false, vp);
    gl.uniform3f(gl.getUniformLocation(prog.mesh, "uEye"), cam.eye[0], cam.eye[1], cam.eye[2]);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufs.park);
    gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2); gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 40, 0);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 40, 12);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 40, 24);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 40, 36);
    var cheer = st.phase === "live" || st.phase === "replay" || st.playKind === "hr";
    gl.uniform1f(gl.getUniformLocation(prog.mesh, "uTime"), (st.anim || 0) * (cheer ? 3.4 : 1));
    gl.uniform1f(gl.getUniformLocation(prog.mesh, "uAmp"), cheer ? 0.28 : 0.08);
    gl.disable(gl.CULL_FACE);
    gl.drawArrays(gl.TRIANGLES, 0, bufs.parkN);
    draws++;
    if (ext) {
      gl.enable(gl.CULL_FACE);
      gl.useProgram(prog.inst);
      gl.uniformMatrix4fv(gl.getUniformLocation(prog.inst, "uVP"), false, vp);
      gl.uniform3f(gl.getUniformLocation(prog.inst, "uEye"), cam.eye[0], cam.eye[1], cam.eye[2]);
      [["box", bufs.boxPos, bufs.boxNrm, bufs.boxIdx, meshes.box.count], ["sph", bufs.sphPos, bufs.sphNrm, bufs.sphIdx, meshes.sph.count]].forEach(function (slot) {
        var b = buckets[slot[0]];
        if (!b.n) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, slot[1]);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(0);
        gl.bindBuffer(gl.ARRAY_BUFFER, slot[2]);
        gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(1);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, slot[3]);
        gl.bindBuffer(gl.ARRAY_BUFFER, b.buf);
        gl.bufferData(gl.ARRAY_BUFFER, b.data.subarray(0, b.n * STRIDE), gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(2); gl.enableVertexAttribArray(3); gl.enableVertexAttribArray(4); gl.enableVertexAttribArray(5);
        gl.vertexAttribPointer(2, 3, gl.FLOAT, false, STRIDE * 4, 0);
        gl.vertexAttribPointer(3, 3, gl.FLOAT, false, STRIDE * 4, 12);
        gl.vertexAttribPointer(4, 3, gl.FLOAT, false, STRIDE * 4, 24);
        gl.vertexAttribPointer(5, 2, gl.FLOAT, false, STRIDE * 4, 36);
        ext.vertexAttribDivisorANGLE(2, 1);
        ext.vertexAttribDivisorANGLE(3, 1);
        ext.vertexAttribDivisorANGLE(4, 1);
        ext.vertexAttribDivisorANGLE(5, 1);
        ext.drawElementsInstancedANGLE(gl.TRIANGLES, slot[4], gl.UNSIGNED_SHORT, 0, b.n);
        draws++;
      });
      ext.vertexAttribDivisorANGLE(2, 0);
      ext.vertexAttribDivisorANGLE(3, 0);
      ext.vertexAttribDivisorANGLE(4, 0);
      ext.vertexAttribDivisorANGLE(5, 0);
      gl.disable(gl.CULL_FACE);
      drawFans(cam, st);
    }
    if (ctx) ctx.drawImage(gl.canvas, 0, 0, 960, 600);
    return true;
  }
  root.CABallpark3D = {
    render: render,
    you: function () { return youScreen; },
    draws: function () { return draws || 0; },
    ballPoint: function (st) {
      var world = root.CABallgame && root.CABallgame.ballWorld && root.CABallgame.ballWorld(st);
      if (!world) return null;
      var cam = cameraFor(st);
      var vp = mul(perspective(cam.fov || 0.62, 960 / 600, 0.4, 980), lookAt(cam.eye, cam.at));
      var p = project(vp, world.x, world.y, world.z);
      if (!p) return null;
      var scale = Math.min(1024 / 960, 768 / 600);
      return {
        x: (1024 - 960 * scale) / 2 + p.x * scale,
        y: (768 - 600 * scale) / 2 + p.y * scale
      };
    },
    plateFrame: plateFrame,
    materials: materials,
    emitFigure: emitFigure,
    numbers: numbers,
    fans: crowdSize,
    error: function () { return bootError || ""; },
    disposeStats: function () {
      return {
        buffers: bpTracker.buffers.length,
        programs: bpTracker.programs.length,
        textures: bpTracker.textures.length,
        shaders: bpTracker.shaders.length,
        deletedBuffers: bpTracker.deletedBuffers,
        deletedPrograms: bpTracker.deletedPrograms,
        deletedTextures: bpTracker.deletedTextures,
        deletedShaders: bpTracker.deletedShaders
      };
    },
    dispose: function () {
      var targetGl = bpTracker.gl || gl;
      if (targetGl) {
        if (typeof targetGl.deleteBuffer === "function") {
          for (var i = 0; i < bpTracker.buffers.length; i++) {
            targetGl.deleteBuffer(bpTracker.buffers[i]);
            bpTracker.deletedBuffers++;
          }
        }
        if (typeof targetGl.deleteProgram === "function") {
          for (var j = 0; j < bpTracker.programs.length; j++) {
            targetGl.deleteProgram(bpTracker.programs[j]);
            bpTracker.deletedPrograms++;
          }
        }
        if (typeof targetGl.deleteTexture === "function") {
          for (var k = 0; k < bpTracker.textures.length; k++) {
            targetGl.deleteTexture(bpTracker.textures[k]);
            bpTracker.deletedTextures++;
          }
        }
        if (typeof targetGl.deleteShader === "function") {
          for (var s = 0; s < bpTracker.shaders.length; s++) {
            targetGl.deleteShader(bpTracker.shaders[s]);
            bpTracker.deletedShaders++;
          }
        }
        if (bpTracker.orig) {
          if (bpTracker.orig.createBuffer) targetGl.createBuffer = bpTracker.orig.createBuffer;
          if (bpTracker.orig.createProgram) targetGl.createProgram = bpTracker.orig.createProgram;
          if (bpTracker.orig.createTexture) targetGl.createTexture = bpTracker.orig.createTexture;
          if (bpTracker.orig.createShader) targetGl.createShader = bpTracker.orig.createShader;
        }
        var canvas = targetGl.canvas;
        var lose = typeof targetGl.getExtension === "function" ? targetGl.getExtension("WEBGL_lose_context") : null;
        if (lose && typeof lose.loseContext === "function") lose.loseContext();
        if (canvas) {
          canvas.width = 0;
          canvas.height = 0;
        }
      }
      bpTracker.buffers.length = 0;
      bpTracker.programs.length = 0;
      bpTracker.textures.length = 0;
      bpTracker.shaders.length = 0;
      bpTracker.orig = null;
      bpTracker.gl = null;
      gl = null;
      ext = null;
      prog = null;
      bufs = null;
      meshes = null;
      buckets = null;
      fanProg = null;
      fanMesh = null;
      fanBucket = null;
      seatProg = null;
      pointProg = null;
      pointBuf = null;
      seatMesh = null;
      seatBucket = null;
      bootError = null;
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
