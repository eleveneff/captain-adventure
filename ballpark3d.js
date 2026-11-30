/* Shaded ballpark for the 3-inning game. One WebGL scene, separate from the
   world renderer. The crowd is one instanced draw. Lighting is a fixed sun
   in the shader, so the park does not need a second light pass. */
(function (root) {
  var gl, ext, prog, bufs, sphere, inst, trailBuf, draws, youScreen;
  var MAX = 420;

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
  function sphereMesh(lat, lon) {
    var p = [], n = [], ix = [];
    for (var y = 0; y <= lat; y++) {
      var v = y / lat;
      var phi = v * Math.PI;
      for (var x = 0; x <= lon; x++) {
        var u = x / lon;
        var th = u * Math.PI * 2;
        var sx = Math.sin(phi) * Math.cos(th);
        var sy = Math.cos(phi);
        var sz = Math.sin(phi) * Math.sin(th);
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
  function pushTri(dst, ax, ay, az, bx, by, bz, cx, cy, cz, col) {
    var nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
    var ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    var nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    var l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    dst.push(ax, ay, az, nx, ny, nz, col[0], col[1], col[2]);
    dst.push(bx, by, bz, nx, ny, nz, col[0], col[1], col[2]);
    dst.push(cx, cy, cz, nx, ny, nz, col[0], col[1], col[2]);
  }
  function pushQuad(dst, pts, col) {
    pushTri(dst, pts[0], pts[1], pts[2], pts[3], pts[4], pts[5], pts[6], pts[7], pts[8], col);
    pushTri(dst, pts[0], pts[1], pts[2], pts[6], pts[7], pts[8], pts[9], pts[10], pts[11], col);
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
  function buildPark() {
    var g = [0.16, 0.62, 0.28], g2 = [0.22, 0.72, 0.34];
    var dirt = [0.72, 0.52, 0.32], mound = [0.62, 0.42, 0.24];
    var wall = [0.08, 0.28, 0.16], sky = [0.55, 0.78, 0.95];
    var dst = [];
    for (var i = 0; i < 28; i++) {
      var z0 = -80 + i * 18;
      pushQuad(dst, [-260, 0, z0, 260, 0, z0, 260, 0, z0 + 18, -260, 0, z0 + 18], i % 2 ? g : g2);
    }
    pushTri(dst, 0, 0.04, 2, 78, 0.04, 78, 0, 0.04, 145, dirt);
    pushTri(dst, 0, 0.04, 2, 0, 0.04, 145, -78, 0.04, 78, dirt);
    pushQuad(dst, [-18, 0.05, -6, 18, 0.05, -6, 18, 0.05, 16, -18, 0.05, 16], dirt);
    for (var a = 0; a < 16; a++) {
      var t0 = a / 16 * Math.PI * 2, t1 = (a + 1) / 16 * Math.PI * 2;
      pushTri(dst, 0, 1.15, 60, Math.cos(t0) * 9, 0.05, 60 + Math.sin(t0) * 9, Math.cos(t1) * 9, 0.05, 60 + Math.sin(t1) * 9, mound);
    }
    box(dst, 0, 0.05, 0, 1.1, 0.15, 1.1, [0.95, 0.95, 0.95]);
    box(dst, 64, 0.05, 64, 1.2, 0.18, 1.2, [0.95, 0.95, 0.95]);
    box(dst, 0, 0.05, 127, 1.2, 0.18, 1.2, [0.95, 0.95, 0.95]);
    box(dst, -64, 0.05, 64, 1.2, 0.18, 1.2, [0.95, 0.95, 0.95]);
    for (var w = 0; w < 24; w++) {
      var u0 = -1 + w / 12, u1 = -1 + (w + 1) / 12;
      var ang0 = u0 * 1.15, ang1 = u1 * 1.15;
      var r = 250;
      pushQuad(dst, [
        Math.sin(ang0) * r, 0, 150 + Math.cos(ang0) * r,
        Math.sin(ang1) * r, 0, 150 + Math.cos(ang1) * r,
        Math.sin(ang1) * r, 18, 150 + Math.cos(ang1) * r,
        Math.sin(ang0) * r, 18, 150 + Math.cos(ang0) * r
      ], wall);
    }
    box(dst, -150, 0, 30, 16, 8, 8, [0.28, 0.18, 0.1]);
    box(dst, 150, 0, 30, 16, 8, 8, [0.28, 0.18, 0.1]);
    for (var row = 0; row < 5; row++) {
      pushQuad(dst, [-230, 4 + row * 4, -70 - row * 8, 230, 4 + row * 4, -70 - row * 8, 230, 8 + row * 4, -78 - row * 8, -230, 8 + row * 4, -78 - row * 8], [0.35, 0.24, 0.14]);
    }
    box(dst, 0, 16, -108, 42, 16, 3, [0.08, 0.16, 0.32]);
    [[-200, 28, 230], [210, 26, 240], [-120, 22, 270], [130, 24, 275]].forEach(function (t) {
      box(dst, t[0], 0, t[2], 3, t[1], 3, [0.25, 0.45, 0.18]);
      box(dst, t[0], t[1] * 0.7, t[2], 10, t[1] * 0.45, 10, [0.2, 0.55, 0.22]);
    });
    [[ -40, 70, -40], [30, 78, -20], [80, 64, 40]].forEach(function (c) {
      box(dst, c[0], c[1], c[2], 18, 6, 8, [0.96, 0.97, 0.98]);
    });
    return new Float32Array(dst);
  }
  function shader(kind, src) {
    var s = gl.createShader(kind);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  }
  function boot() {
    if (gl) return true;
    if (!root.document) return false;
    var canvas = root.document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 450;
    gl = canvas.getContext("webgl", { antialias: false, alpha: false, preserveDrawingBuffer: true });
    if (!gl) return false;
    ext = gl.getExtension("ANGLE_instanced_arrays");
    var vs = shader(gl.VERTEX_SHADER, [
      "attribute vec3 aPos; attribute vec3 aN; attribute vec3 aC;",
      "uniform mat4 uVP;",
      "varying vec3 vC; varying vec3 vN;",
      "void main(){ gl_Position = uVP * vec4(aPos,1.0); vC=aC; vN=aN; }"
    ].join("\n"));
    var fs = shader(gl.FRAGMENT_SHADER, [
      "precision mediump float; varying vec3 vC; varying vec3 vN;",
      "void main(){ vec3 L=normalize(vec3(0.3,0.9,0.2)); float d=0.48+0.52*max(0.0,dot(normalize(vN),L)); gl_FragColor=vec4(vC*d,1.0); }"
    ].join("\n"));
    var ivs = shader(gl.VERTEX_SHADER, [
      "attribute vec3 aPos; attribute vec3 aN;",
      "attribute vec3 iP; attribute vec3 iS; attribute vec3 iC;",
      "uniform mat4 uVP;",
      "varying vec3 vC; varying vec3 vN;",
      "void main(){ vec3 w=aPos*iS+iP; gl_Position=uVP*vec4(w,1.0); vC=iC; vN=aN; }"
    ].join("\n"));
    prog = { mesh: gl.createProgram(), inst: gl.createProgram() };
    gl.attachShader(prog.mesh, vs); gl.attachShader(prog.mesh, fs);
    gl.bindAttribLocation(prog.mesh, 0, "aPos");
    gl.bindAttribLocation(prog.mesh, 1, "aN");
    gl.bindAttribLocation(prog.mesh, 2, "aC");
    gl.linkProgram(prog.mesh);
    gl.attachShader(prog.inst, ivs); gl.attachShader(prog.inst, fs);
    gl.bindAttribLocation(prog.inst, 0, "aPos");
    gl.bindAttribLocation(prog.inst, 1, "aN");
    gl.bindAttribLocation(prog.inst, 2, "iP");
    gl.bindAttribLocation(prog.inst, 3, "iS");
    gl.bindAttribLocation(prog.inst, 4, "iC");
    gl.linkProgram(prog.inst);
    var park = buildPark();
    bufs = { park: gl.createBuffer(), parkN: park.length / 9, idx: gl.createBuffer(), pos: gl.createBuffer(), nrm: gl.createBuffer() };
    gl.bindBuffer(gl.ARRAY_BUFFER, bufs.park);
    gl.bufferData(gl.ARRAY_BUFFER, park, gl.STATIC_DRAW);
    sphere = sphereMesh(5, 8);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufs.pos);
    gl.bufferData(gl.ARRAY_BUFFER, sphere.pos, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufs.nrm);
    gl.bufferData(gl.ARRAY_BUFFER, sphere.nrm, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bufs.idx);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, sphere.idx, gl.STATIC_DRAW);
    sphere.count = sphere.idx.length;
    inst = { buf: gl.createBuffer(), data: new Float32Array(MAX * 9), n: 0 };
    trailBuf = gl.createBuffer();
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0.53, 0.78, 0.95, 1);
    return true;
  }
  function addInst(x, y, z, sx, sy, sz, col) {
    if (inst.n >= MAX) return;
    var o = inst.n * 9;
    inst.data[o] = x; inst.data[o + 1] = y; inst.data[o + 2] = z;
    inst.data[o + 3] = sx; inst.data[o + 4] = sy; inst.data[o + 5] = sz;
    inst.data[o + 6] = col[0]; inst.data[o + 7] = col[1]; inst.data[o + 8] = col[2];
    inst.n++;
  }
  function player(x, z, col, pants, anim, pose, marked) {
    var bob = pose === "run" ? Math.sin(anim * 8) * 0.15 : 0;
    var swing = pose === "run" ? Math.sin(anim * 8) : pose === "wind" ? -0.8 + anim : pose === "swing" ? 1.4 : 0.2;
    addInst(x, 3.3 + bob, z, 1.45, 1.7, 0.95, col);
    addInst(x, 5.5 + bob, z, 0.9, 0.9, 0.9, [0.93, 0.76, 0.62]);
    addInst(x, 6.05 + bob, z + 0.15, 0.95, 0.42, 0.95, col);
    addInst(x - 0.2, 1.5, z - 0.25 + swing * 0.3, 0.32, 1.15, 0.32, pants);
    addInst(x + 0.2, 1.5, z + 0.25 - swing * 0.3, 0.32, 1.15, 0.32, pants);
    addInst(x - 1.15, 3.3 + swing * 0.4, z, 0.28, 0.9, 0.28, [0.93, 0.76, 0.62]);
    addInst(x + 1.15, 3.4 - swing * 0.2, z + (pose === "swing" ? 1.2 : 0.2), 0.28, 0.85, 0.28, [0.93, 0.76, 0.62]);
    if (pose === "swing" || pose === "bat") addInst(x + 1.5, 4.2, z + 1.4, 0.12, 0.12, 1.5, [0.42, 0.24, 0.1]);
    if (marked) addInst(x, 0.15, z, 2.4, 0.08, 2.4, [1, 0.82, 0.25]);
  }
  function seatFans(count) {
    var shirts = [[0.12, 0.37, 0.66], [0.95, 0.82, 0.25], [0.77, 0.29, 0.2], [0.95, 0.94, 0.9], [0.12, 0.43, 0.36], [0.2, 0.25, 0.32]];
    var rng = function (n) { var x = Math.sin(n * 127.1) * 43758.5; return x - Math.floor(x); };
    for (var i = 0; i < count; i++) {
      var row = i % 4;
      var col = (i / 4) | 0;
      var x = -150 + (col % 16) * 20;
      var z = -62 - row * 9;
      var y = 6.4 + row * 3.6;
      addInst(x, y, z, 1.5, 2.1, 1.2, shirts[i % shirts.length]);
      addInst(x, y + 2.5, z + 0.2, 0.95, 0.95, 0.95, [0.93, 0.76, 0.62]);
    }
  }
  function cameraFor(st) {
    var follow = st.cam === "follow" || st.phase === "live" || st.phase === "replay";
    if (!follow) {
      if (st.phase === "bat") return { eye: [20, 7.5, -14], at: [0, 4, 46] };
      return { eye: [0, 8.2, 86], at: [0, 4.6, 18] };
    }
    return { eye: [-46, 8, 16], at: [16, 5, 100] };
  }
  function project(vp, x, y, z) {
    var cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
    var cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
    var cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
    if (!cw) return null;
    return { x: (cx / cw * 0.5 + 0.5) * 960, y: (1 - (cy / cw * 0.5 + 0.5)) * 600 };
  }
  function render(st, ctx) {
    if (!boot()) return false;
    draws = 0;
    youScreen = null;
    inst.n = 0;
    var lod = 32;
    seatFans(lod);
    var skin = [0.93, 0.76, 0.62];
    var white = [0.95, 0.95, 0.96];
    var def = hex((st.half === "bot" ? (st.oppColor || "#c44b32") : (st.clubColor || "#1e5fa8")));
    var off = hex((st.half === "bot" ? (st.clubColor || "#1e5fa8") : (st.oppColor || "#c44b32")));
    if (st.fielders && (st.phase === "live" || st.phase === "replay" || st.cam === "follow")) {
      st.fielders.forEach(function (f, i) {
        player(f.x, f.y, def, white, st.anim || 0, "run", i === st.you);
        if (i === st.you) {
          var cam = cameraFor(st);
          var vp = mul(perspective(0.72, gl.canvas.width / gl.canvas.height, 0.5, 900), lookAt(cam.eye, cam.at));
          youScreen = project(vp, f.x, 6, f.y);
        }
      });
      if (st.bases) {
        var bags = [[64, 64], [0, 127], [-64, 64]];
        st.bases.forEach(function (on, i) { if (on) player(bags[i][0], bags[i][1], off, white, (st.anim || 0) + 1, "run", false); });
      }
      player(-8, 6, off, white, st.anim || 0, "bat", false);
    } else {
      var wind = Math.min(1, (st.windT || 0) / 0.42);
      var pitching = st.phase === "pitch";
      player(0, 60, pitching ? hex(st.clubColor || "#1e5fa8") : hex(st.oppColor || "#c44b32"), white, st.pitchT > 0 ? st.u : wind, "wind", false);
      player(8, 2, pitching ? hex(st.oppColor || "#c44b32") : hex(st.clubColor || "#1e5fa8"), white, st.swung ? 1 : 0.1, st.swung ? "swing" : "bat", false);
      addInst(0, 2.2, -4, 0.7, 1.1, 0.7, [0.15, 0.16, 0.2]);
      addInst(0, 4.1, -4, 0.55, 0.55, 0.55, skin);
    }
    if (st.trail && st.trail.length && (st.phase === "live" || st.phase === "replay")) {
      st.trail.forEach(function (p, i) {
        var along = i / Math.max(1, st.trail.length - 1);
        addInst(p.x, 2 + Math.sin(along * Math.PI) * 18, p.y, 0.55, 0.55, 0.55, [1, 0.84, 0.2]);
      });
    }
    if (st.ball && (st.phase === "live" || st.phase === "replay" || st.phase === "pitch" || st.phase === "bat")) {
      var hop2 = st.ball.air && st.ball.ft ? Math.sin(Math.min(1, st.ball.t / st.ball.ft) * Math.PI) * 30 : 4;
      var bx = st.phase === "pitch" || st.phase === "bat" ? st.locX * 4 : st.ball.x;
      var bz = st.phase === "pitch" || st.phase === "bat" ? 60 - (st.u || 0) * 58 : st.ball.y;
      addInst(bx, 3 + hop2, bz, 0.55, 0.55, 0.55, [0.96, 0.96, 0.96]);
    }
    var cam = cameraFor(st);
    var vp = mul(perspective(0.72, gl.canvas.width / gl.canvas.height, 0.5, 900), lookAt(cam.eye, cam.at));
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disableVertexAttribArray(3);
    gl.disableVertexAttribArray(4);
    gl.useProgram(prog.mesh);
    gl.uniformMatrix4fv(gl.getUniformLocation(prog.mesh, "uVP"), false, vp);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufs.park);
    var stride = 36;
    gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 24);
    gl.drawArrays(gl.TRIANGLES, 0, bufs.parkN);
    draws++;
    if (ext && inst.n) {
      gl.useProgram(prog.inst);
      gl.uniformMatrix4fv(gl.getUniformLocation(prog.inst, "uVP"), false, vp);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufs.pos);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      gl.enableVertexAttribArray(0);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufs.nrm);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
      gl.enableVertexAttribArray(1);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bufs.idx);
      gl.bindBuffer(gl.ARRAY_BUFFER, inst.buf);
      gl.bufferData(gl.ARRAY_BUFFER, inst.data.subarray(0, inst.n * 9), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(2); gl.enableVertexAttribArray(3); gl.enableVertexAttribArray(4);
      gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 36, 0);
      gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 36, 12);
      gl.vertexAttribPointer(4, 3, gl.FLOAT, false, 36, 24);
      ext.vertexAttribDivisorANGLE(2, 1);
      ext.vertexAttribDivisorANGLE(3, 1);
      ext.vertexAttribDivisorANGLE(4, 1);
      ext.drawElementsInstancedANGLE(gl.TRIANGLES, sphere.count, gl.UNSIGNED_SHORT, 0, inst.n);
      draws++;
      ext.vertexAttribDivisorANGLE(2, 0);
      ext.vertexAttribDivisorANGLE(3, 0);
      ext.vertexAttribDivisorANGLE(4, 0);
    }
    if (ctx) ctx.drawImage(gl.canvas, 0, 0, 960, 600);
    return true;
  }
  root.CABallpark3D = {
    render: render,
    you: function () { return youScreen; },
    draws: function () { return draws || 0; },
    dispose: function () { gl = null; }
  };
})(typeof window !== "undefined" ? window : globalThis);
