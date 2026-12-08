/* Shared river and boat shapes for Captain's Missouri canoe.
   Missouri breaks: a dark channel, pale shallows, wet rounded rock,
   and haze on the far bluffs. A birch canoe shows gunwales, ribs,
   pitch seams, and a darker inside. The math stays free of three.js. */
(function (root) {
  var bag = root.CAKit || (root.CAKit = {});

  function sphere(lat, lon) {
    var pos = [];
    var idx = [];
    var row = lon + 1;
    var y, x, v, phi, sy, sr, th, a;
    for (y = 0; y <= lat; y++) {
      v = y / lat;
      phi = v * Math.PI;
      sy = Math.cos(phi);
      sr = Math.sin(phi);
      for (x = 0; x <= lon; x++) {
        th = (x / lon) * Math.PI * 2;
        pos.push(Math.cos(th) * sr, sy, Math.sin(th) * sr);
      }
    }
    for (y = 0; y < lat; y++) {
      for (x = 0; x < lon; x++) {
        a = y * row + x;
        idx.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
      }
    }
    return { pos: pos, idx: idx };
  }

  function waterColor(edge, rapid) {
    var t = Math.max(0, Math.min(1, edge));
    var deep = [0.04, 0.2, 0.26];
    var shoal = [0.42, 0.7, 0.62];
    var r = deep[0] + (shoal[0] - deep[0]) * t;
    var g = deep[1] + (shoal[1] - deep[1]) * t;
    var b = deep[2] + (shoal[2] - deep[2]) * t;
    if (rapid && t < 0.45) {
      var f = (0.45 - t) / 0.45;
      r += 0.28 * f;
      g += 0.22 * f;
      b += 0.16 * f;
    }
    return [r, g, b];
  }

  function boulder() {
    var s = sphere(7, 10);
    var pos = [];
    var col = [];
    var i, x, y, z, n, wet;
    for (i = 0; i < s.pos.length; i += 3) {
      x = s.pos[i];
      y = s.pos[i + 1];
      z = s.pos[i + 2];
      n = 1 + 0.2 * Math.sin(x * 4.5 + z * 3.2) + 0.12 * Math.cos(y * 3.4 + x * 2);
      x *= n * 0.78;
      y *= n * 0.58;
      z *= n * 0.7;
      pos.push(x, y, z);
      wet = y < -0.02;
      if (wet) col.push(0.18, 0.22, 0.2);
      else if (y > 0.2) col.push(0.62, 0.58, 0.5);
      else col.push(0.4, 0.38, 0.34);
    }
    return { pos: pos, col: col, idx: s.idx };
  }

  function addSphere(dst, cx, cy, cz, rx, ry, rz, rgb, lat, lon) {
    var s = sphere(lat || 5, lon || 7);
    var base = dst.pos.length / 3;
    var i, x, y, z;
    for (i = 0; i < s.pos.length; i += 3) {
      x = s.pos[i] * rx + cx;
      y = s.pos[i + 1] * ry + cy;
      z = s.pos[i + 2] * rz + cz;
      dst.pos.push(x, y, z);
      dst.col.push(rgb[0], rgb[1], rgb[2]);
    }
    for (i = 0; i < s.idx.length; i++) dst.idx.push(s.idx[i] + base);
  }

  function tuft(dst, x, y, z, h) {
    var w = Math.max(0.09, h * 0.18);
    var dark = [0.14, 0.34, 0.1];
    var tip = [0.28, 0.5, 0.16];
    function quad(ax, az, bx, bz) {
      var b = dst.pos.length / 3;
      dst.pos.push(x + ax, y, z + az, x + bx, y, z + bz, x + bx, y + h, z + bz, x + ax, y + h, z + az);
      dst.col.push(dark[0], dark[1], dark[2], dark[0], dark[1], dark[2], tip[0], tip[1], tip[2], tip[0], tip[1], tip[2]);
      dst.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    quad(-w, 0, w, 0);
    quad(0, -w, 0, w);
  }

  function standBluff() {
    var s = sphere(8, 12);
    var dst = { pos: [], col: [], idx: [] };
    var i, x, y, z, crest, grass;
    for (i = 0; i < s.pos.length; i += 3) {
      x = s.pos[i];
      y = s.pos[i + 1];
      z = s.pos[i + 2];
      if (y < -0.05) continue;
      y = y * 1.15 + 0.02;
      y *= 1 - Math.max(0, z) * 0.7;
      x *= 0.82;
      z = z * 0.72 + 0.02;
      crest = y > 0.28 && z < 0.25;
      grass = y > 0.16;
      dst.pos.push(x, y, z);
    }
    var map = [];
    var n = 0;
    for (i = 0; i < s.pos.length; i += 3) {
      y = s.pos[i + 1];
      if (y < -0.05) { map.push(-1); continue; }
      map.push(n++);
    }
    var row = 13;
    var lat, lon, a, b, c, d;
    for (lat = 0; lat < 8; lat++) {
      for (lon = 0; lon < 12; lon++) {
        a = map[lat * row + lon];
        b = map[lat * row + lon + 1];
        c = map[(lat + 1) * row + lon];
        d = map[(lat + 1) * row + lon + 1];
        if (a < 0 || b < 0 || c < 0 || d < 0) continue;
        dst.idx.push(a, c, b, b, c, d);
      }
    }
    for (i = 0; i < dst.pos.length; i += 3) {
      y = dst.pos[i + 1];
      z = dst.pos[i + 2];
      if (y > 0.45) dst.col.push(0.22, 0.46, 0.16);
      else dst.col.push(0.3, 0.5, 0.2);
    }
    addSphere(dst, 0.22, 0.55, 0.34, 0.28, 0.16, 0.2, [0.55, 0.46, 0.34], 5, 7);
    addSphere(dst, -0.26, 0.4, 0.3, 0.2, 0.12, 0.16, [0.42, 0.36, 0.28], 4, 6);
    [[0.05, 0.95, -0.02], [-0.22, 0.82, 0.08], [0.28, 0.78, 0.05], [-0.08, 0.48, 0.28], [0.22, 0.4, 0.32], [0.0, 0.62, 0.18]].forEach(function (p) {
      tuft(dst, p[0], p[1], p[2], 0.62);
      tuft(dst, p[0] + 0.12, p[1] - 0.04, p[2] + 0.06, 0.48);
    });
    return dst;
  }

  function barkHull() {
    var pos = [];
    var col = [];
    var idx = [];
    var slices = 16;
    var n = 5;
    var i, t, z, beam, end, keel, gun, rib, seam, k;
    function ring(inset, rgb) {
      for (k = 0; k < 5; k++) col.push(rgb[k][0], rgb[k][1], rgb[k][2]);
    }
    for (i = 0; i <= slices; i++) {
      t = i / slices;
      z = (t - 0.5) * 3.5;
      beam = Math.sin(Math.PI * t) * 0.56;
      end = Math.sin(Math.PI * t);
      keel = 0.03 + (1 - end) * 0.12;
      gun = 0.26 + end * 0.24;
      rib = i % 4 === 0 ? 0.55 : 1;
      seam = i % 3 === 0 ? 0.5 : 1;
      pos.push(0, keel, z, -beam * 0.72, gun * 0.45, z, beam * 0.72, gun * 0.45, z, -beam, gun + 0.015, z, beam, gun + 0.015, z);
      ring(0, [
        [0.62 * rib * seam, 0.48 * rib * seam, 0.28 * rib * seam],
        [0.9 * rib, 0.78 * rib, 0.52 * rib],
        [0.9 * rib, 0.78 * rib, 0.52 * rib],
        [0.26, 0.15, 0.07],
        [0.26, 0.15, 0.07]
      ]);
    }
    for (i = 0; i < slices; i++) {
      var a = i * n;
      idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
      idx.push(a, a + 2, a + n, a + 2, a + n + 2, a + n);
      idx.push(a + 1, a + n + 1, a + 3, a + 3, a + n + 1, a + n + 3);
      idx.push(a + 2, a + 4, a + n + 2, a + 4, a + n + 4, a + n + 2);
    }
    var innerBase = pos.length / 3;
    for (i = 0; i <= slices; i++) {
      t = i / slices;
      z = (t - 0.5) * 3.5;
      beam = Math.sin(Math.PI * t) * 0.5;
      end = Math.sin(Math.PI * t);
      keel = 0.08 + (1 - end) * 0.08;
      gun = 0.22 + end * 0.2;
      rib = i % 4 === 0 ? 0.7 : 1;
      pos.push(0, keel, z, -beam * 0.7, gun * 0.5, z, beam * 0.7, gun * 0.5, z, -beam * 0.92, gun, z, beam * 0.92, gun, z);
      ring(0, [
        [0.36 * rib, 0.24 * rib, 0.12 * rib],
        [0.4 * rib, 0.26 * rib, 0.14 * rib],
        [0.4 * rib, 0.26 * rib, 0.14 * rib],
        [0.32, 0.2, 0.1],
        [0.32, 0.2, 0.1]
      ]);
    }
    for (i = 0; i < slices; i++) {
      var b = innerBase + i * n;
      idx.push(b, b + 1, b + n, b + 1, b + n + 1, b + n);
      idx.push(b, b + n, b + 2, b + 2, b + n, b + n + 2);
      idx.push(b + 1, b + 3, b + n + 1, b + 3, b + n + 3, b + n + 1);
      idx.push(b + 2, b + n + 2, b + 4, b + 4, b + n + 2, b + n + 4);
    }
    return { pos: pos, col: col, idx: idx };
  }

  function paddleBlade() {
    var pos = [
      0, 0.08, 0,
      -0.2, -0.05, 0.05,
      0.2, -0.05, 0.05,
      0, -0.32, 0,
      -0.2, -0.05, -0.05,
      0.2, -0.05, -0.05
    ];
    var col = [];
    var i;
    for (i = 0; i < 6; i++) col.push(0.76, 0.52, 0.26);
    return { pos: pos, col: col, idx: [0, 1, 2, 1, 3, 2, 0, 5, 4, 5, 3, 4, 1, 4, 3, 2, 3, 5] };
  }

  function wakePuff(i, time) {
    var side = i < 8 ? 1 : -1;
    var t = (i % 8) / 7;
    var breakUp = Math.sin(time * 2.6 + i * 1.9) * (0.1 + t * 0.5);
    return {
      x: side * (0.26 + t * 0.72) + breakUp,
      y: 0.05,
      z: -1.85 - t * 1.45 + Math.cos(time * 1.7 + i) * (0.06 + t * 0.16),
      s: 0.24 + (1 - t) * 0.5
    };
  }

  function glint(i, u) {
    var along = 6 + (i % 5) * 7 + Math.sin(u * 0.2 + i) * 1.5;
    var side = ((i % 7) - 3) * 1.1;
    return { along: along, side: side, s: 0.22 + 0.18 * Math.abs(Math.sin(u * 0.35 + i * 1.3)) };
  }

  bag.look = {
    waterColor: waterColor,
    boulder: boulder,
    standBluff: standBluff,
    barkHull: barkHull,
    paddleBlade: paddleBlade,
    wakePuff: wakePuff,
    glint: glint
  };
})(typeof window !== "undefined" ? window : globalThis);
