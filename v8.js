/* Shared v8 pass: color tags, island bounce, ride props, exit restore.
   The helm water is left alone. No Fresnel and no extra foam. */
(function (root) {
  var snap = null;
  var hemi = null;
  var hemiBase = null;
  var posts = 0;

  function disposeGroup(group) {
    if (root.GameKit) root.GameKit.disposeGroup(group);
  }

  function rescue(CA) {
    if (!CA || !CA.scene) return;
    if (CA.captain && CA.captain.parent && CA.captain.parent.visible === false) CA.scene.add(CA.captain);
    (root.__caFollow || []).forEach(function (o) {
      if (o && o.parent && o.parent.visible === false) CA.scene.add(o);
    });
  }

  function onExit() {
    var CA = root.CaptainAdventure;
    if (!CA || !CA.scene || !snap) return;
    if (!CA.scene.fog && snap.fog) CA.scene.fog = snap.fog;
    if (snap.bg && !CA.scene.background) CA.scene.background = snap.bg;
    rescue(CA);
  }

  function tagData(scene) {
    scene.traverse(function (o) {
      var mats = o.material ? [].concat(o.material) : [];
      mats.forEach(function (m) {
        if (!m) return;
        ["normalMap", "roughnessMap", "metalnessMap", "aoMap", "alphaMap", "bumpMap"].forEach(function (k) {
          if (m[k]) m[k].colorSpace = "";
        });
        if (m.map && o.geometry && !o.geometry.attributes.uv && !o.isPoints && !o.isSprite) m.map = null;
      });
    });
  }

  function sandRGB(sample, wet) {
    var c = sample.clone();
    c.set(wet ? 0xC9A46A : 0xE8C98F);
    c.multiplyScalar(0.42);
    return c;
  }
  function warmSand(scene) {
    var sample = null;
    scene.traverse(function (o) {
      if (!sample && o.material && o.material.color) sample = o.material.color;
    });
    if (!sample) return;
    var dry = sandRGB(sample, false);
    var wet = sandRGB(sample, true);
    scene.traverse(function (o) {
      if (!o.isMesh || !o.geometry || !o.material || o.material.isShaderMaterial) return;
      var name = (o.name || "").toLowerCase();
      if (/water|shall|ocean|boat|captain|rock|palm|tree/.test(name)) return;
      var col = o.geometry.attributes && o.geometry.attributes.color;
      var ground = /isle-terrain|sandbar|apron|beach|pack-static/.test(name) || (o.geometry.type === "PlaneGeometry" && !name);
      if (!ground) return;
      if (o.material.color && !o.material.map && !col && name.indexOf("pack-static") !== 0) {
        o.material.color.copy(dry);
      }
      if (!col) return;
      var pos = o.geometry.attributes.position;
      var minY = 1e9;
      var maxY = -1e9;
      var i;
      if (pos) {
        for (i = 0; i < pos.count; i++) {
          var py = pos.getY(i);
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
      }
      var span = Math.max(0.001, maxY - minY);
      for (i = 0; i < col.count; i++) {
        var r = col.getX(i);
        var g = col.getY(i);
        var b = col.getZ(i);
        if (g > r + 0.08 && g > b + 0.04) continue;
        if (!(r > 0.55 && g > 0.45 && b > 0.3 && Math.abs(r - g) < 0.25)) continue;
        var y = pos ? pos.getY(i) : maxY;
        var shore = (y - minY) / span < 0.12;
        var ink = shore ? wet : dry;
        col.setXYZ(i, ink.r, ink.g, ink.b);
      }
      col.needsUpdate = true;
    });
  }

  function jitter(scene) {
    scene.traverse(function (o) {
      if (!o.isInstancedMesh || o.instanceColor || !o.setColorAt || !o.count) return;
      var name = ((o.name || "") + " " + (o.parent && o.parent.name || "")).toLowerCase();
      if (!/palm|rock|shell|tree|reed/.test(name)) return;
      var color = o.material && o.material.color && o.material.color.clone();
      if (!color) return;
      var i, j;
      for (i = 0; i < o.count; i++) {
        j = 0.94 + ((i * 17) % 13) / 13 * 0.12;
        color.setRGB(j, j, j);
        o.setColorAt(i, color);
      }
      if (o.instanceColor) o.instanceColor.needsUpdate = true;
    });
  }

  var bfShimmerMat = null;
  var bfEnvObjects = [];
  function addBlueFlameEnv(CA) {
    var K = CA.gfxKit;
    if (!K || !K.Instanced || !CA.TRACK_MID || !CA.TRACK_OUT || !CA.TRACK_IN) return;
    if (CA.scene.getObjectByName("v8-bf-mesas")) return;
    var inGap = function (a, pad) {
      return CA.deep && CA.deep.inGapAng ? CA.deep.inGapAng(a, pad || 0.08) : false;
    };
    var M4 = CA.camera.matrix.constructor;
    var m = new M4();
    var q = new CA.camera.quaternion.constructor();
    var eul = new CA.camera.rotation.constructor();
    var pos = new K.Vector3();
    var scl = new K.Vector3();
    var col = new K.Color();

    // 1. Distant mesas (flat-topped desert silhouettes on outer horizon)
    var mesaGeo = new K.Cyl(0.62, 1.0, 1.0, 5);
    var mesaMat = new K.Lambert({ vertexColors: false });
    var mesaN = 10;
    var mesas = new K.Instanced(mesaGeo, mesaMat, mesaN);
    mesas.name = "v8-bf-mesas";
    mesas.visible = CA.mode === "blueflame";
    mesas.frustumCulled = false;
    var mesaCols = [0xc2b29b, 0xb5a38c, 0xc9b9a3, 0xa89680];
    for (var i = 0; i < mesaN; i++) {
      var a = (i / mesaN) * Math.PI * 2 + 0.18;
      if (inGap(a, 0.15)) a += 0.28;
      var dist = 320 + (i % 3) * 35;
      var h = 12 + (i % 4) * 3;
      var w = 14 + (i % 3) * 4;
      pos.set(Math.cos(a) * dist, h * 0.42 - 1.5, Math.sin(a) * dist);
      eul.set(0, a + i * 0.7, 0);
      q.setFromEuler(eul);
      scl.set(w, h, w * 0.72);
      m.compose(pos, q, scl);
      mesas.setMatrixAt(i, m);
      col.setHex(mesaCols[i % mesaCols.length]);
      mesas.setColorAt(i, col);
    }
    mesas.instanceMatrix.needsUpdate = true;
    if (mesas.instanceColor) mesas.instanceColor.needsUpdate = true;
    CA.scene.add(mesas);
    bfEnvObjects.push(mesas);

    // 2. Timing markers at checkpoints around the track
    var postGeo = new K.Box(0.22, 2.8, 0.22);
    var boardGeo = new K.Box(1.5, 0.75, 0.16);
    var postMat = new K.Lambert({ color: 0xeceff1 });
    var boardMat = new K.Lambert({ emissive: 0xff6d00, emissiveIntensity: 0.25 });
    var cpAngles = [];
    for (var ci = 0; ci < 12; ci++) {
      var ca = Math.PI / 2 + (ci / 12) * Math.PI * 2;
      if (!inGap(ca, 0.12)) cpAngles.push(ca);
    }
    var cpPosts = new K.Instanced(postGeo, postMat, cpAngles.length * 2);
    var cpBoards = new K.Instanced(boardGeo, boardMat, cpAngles.length * 2);
    cpPosts.name = "v8-bf-markers-posts";
    cpBoards.name = "v8-bf-markers-boards";
    cpPosts.visible = CA.mode === "blueflame";
    cpBoards.visible = CA.mode === "blueflame";
    for (var j = 0; j < cpAngles.length; j++) {
      var ang = cpAngles[j];
      for (var side = 0; side < 2; side++) {
        var idx = j * 2 + side;
        var rad = side === 0 ? CA.TRACK_OUT + 1.2 : CA.TRACK_IN - 1.2;
        var px = Math.cos(ang) * rad;
        var pz = Math.sin(ang) * rad;
        eul.set(0, -ang + Math.PI / 2, 0);
        q.setFromEuler(eul);
        pos.set(px, 1.4, pz);
        scl.set(1, 1, 1);
        m.compose(pos, q, scl);
        cpPosts.setMatrixAt(idx, m);
        pos.set(px, 2.65, pz);
        m.compose(pos, q, scl);
        cpBoards.setMatrixAt(idx, m);
        col.setHex(j === 0 ? 0xffd54a : (j % 2 ? 0x1e88e5 : 0xff6d00));
        cpBoards.setColorAt(idx, col);
      }
    }
    cpPosts.instanceMatrix.needsUpdate = true;
    cpBoards.instanceMatrix.needsUpdate = true;
    if (cpBoards.instanceColor) cpBoards.instanceColor.needsUpdate = true;
    CA.scene.add(cpPosts);
    CA.scene.add(cpBoards);
    bfEnvObjects.push(cpPosts, cpBoards);

    // 3. Spectator tents + cheering crowd clusters along outer track apron
    var tentAngles = [];
    for (var ti = 0; ti < 12; ti++) {
      var ta = Math.PI / 2 + 0.12 + (ti / 12) * Math.PI * 2;
      if (!inGap(ta, 0.14)) tentAngles.push(ta);
    }
    var tentBodyGeo = new K.Box(3.4, 2.0, 2.6);
    var tentRoofGeo = new K.Cone(2.6, 1.5, 4);
    var crowdGeo = new K.Sphere(0.32, 5, 4);
    var tentBodies = new K.Instanced(tentBodyGeo, new K.Lambert({ color: 0xf7f4ee }), tentAngles.length);
    var tentRoofs = new K.Instanced(tentRoofGeo, new K.Lambert({}), tentAngles.length);
    var crowdHeads = new K.Instanced(crowdGeo, new K.Lambert({}), tentAngles.length * 3);
    tentBodies.name = "v8-bf-tent-bodies";
    tentRoofs.name = "v8-bf-tent-roofs";
    crowdHeads.name = "v8-bf-crowd";
    tentBodies.visible = CA.mode === "blueflame";
    tentRoofs.visible = CA.mode === "blueflame";
    crowdHeads.visible = CA.mode === "blueflame";
    var roofCols = [0xe53935, 0x1e88e5, 0xffb300, 0x00897b];
    var crowdCols = [0xffd54a, 0xff7043, 0x42a5f5, 0x66bb6a, 0xf06292];
    for (var k = 0; k < tentAngles.length; k++) {
      var angT = tentAngles[k];
      var rT = CA.TRACK_OUT + 4.8;
      var tx = Math.cos(angT) * rT;
      var tz = Math.sin(angT) * rT;
      eul.set(0, -angT + Math.PI / 2, 0);
      q.setFromEuler(eul);
      pos.set(tx, 1.0, tz);
      scl.set(1, 1, 1);
      m.compose(pos, q, scl);
      tentBodies.setMatrixAt(k, m);
      eul.set(0, -angT + Math.PI / 4, 0);
      q.setFromEuler(eul);
      pos.set(tx, 2.75, tz);
      m.compose(pos, q, scl);
      tentRoofs.setMatrixAt(k, m);
      col.setHex(roofCols[k % roofCols.length]);
      tentRoofs.setColorAt(k, col);
      for (var c = 0; c < 3; c++) {
        var cIdx = k * 3 + c;
        var offLat = (c - 1.0) * 0.85;
        var cx = Math.cos(angT) * (CA.TRACK_OUT + 2.6) - Math.sin(angT) * offLat;
        var cz = Math.sin(angT) * (CA.TRACK_OUT + 2.6) + Math.cos(angT) * offLat;
        pos.set(cx, 0.72 + (c % 2) * 0.14, cz);
        scl.set(1, 1.35, 1);
        eul.set(0, 0, 0);
        q.setFromEuler(eul);
        m.compose(pos, q, scl);
        crowdHeads.setMatrixAt(cIdx, m);
        col.setHex(crowdCols[cIdx % crowdCols.length]);
        crowdHeads.setColorAt(cIdx, col);
      }
    }
    tentBodies.instanceMatrix.needsUpdate = true;
    tentRoofs.instanceMatrix.needsUpdate = true;
    crowdHeads.instanceMatrix.needsUpdate = true;
    if (tentRoofs.instanceColor) tentRoofs.instanceColor.needsUpdate = true;
    if (crowdHeads.instanceColor) crowdHeads.instanceColor.needsUpdate = true;
    CA.scene.add(tentBodies);
    CA.scene.add(tentRoofs);
    CA.scene.add(crowdHeads);
    bfEnvObjects.push(tentBodies, tentRoofs, crowdHeads);

    // 4. Subtle ground heat-shimmer band over the salt track
    if (K.Ring && CA.deep && CA.deep.gap) {
      var shimGeo = new K.Ring(CA.TRACK_IN + 0.6, CA.TRACK_OUT - 0.6, 48, 1, CA.deep.gap.ringStart, CA.deep.gap.ringLen);
      bfShimmerMat = new K.Basic({
        color: 0xffe9b3,
        transparent: true,
        opacity: 0.09,
        depthWrite: false,
        side: 2
      });
      var shimMesh = new K.Mesh(shimGeo, bfShimmerMat);
      shimMesh.name = "v8-bf-shimmer";
      shimMesh.visible = CA.mode === "blueflame";
      shimMesh.rotation.x = -Math.PI / 2;
      shimMesh.position.y = 0.14;
      shimMesh.renderOrder = 2;
      shimMesh.userData.keepUnpacked = 1;
      CA.scene.add(shimMesh);
      bfEnvObjects.push(shimMesh);
    }
  }

  function addPosts(CA) {
    var scene = CA.scene;
    var K = CA.gfxKit;
    if (!K || !K.Instanced || !K.Box || !K.Lambert || !CA.TRACK_MID) return;
    var Inst = K.Instanced;
    var geo = new K.Box(1, 1, 1);
    var look = new K.Lambert({ color: 0xf4efe6 });
    look.fog = true;
    var n = 28;
    var mesh = new Inst(geo, look, n);
    mesh.name = "v8-posts";
    mesh.count = n;
    var m = new CA.camera.matrix.constructor();
    var i, a, c, sn, x, z, r = CA.TRACK_MID;
    for (i = 0; i < n; i++) {
      a = (i / n) * Math.PI * 2;
      c = Math.cos(a);
      sn = Math.sin(a);
      x = sn * (r + (i % 2 ? 8 : -8));
      z = c * (r + (i % 2 ? 8 : -8));
      m.set(c * 0.18, 0, sn * 0.18, x, 0, 1.6, 0, 1.1, -sn * 0.18, 0, c * 0.18, z, 0, 0, 0, 1);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
    posts = 1;
  }

  function addHome(CA) {
    var docks = CA.v3 && CA.v3.v3 && CA.v3.v3.docks;
    var d = docks && docks.home;
    if (!d || d.x == null) return;
    root.CADocks = root.CADocks || [];
    if (root.CADocks.some(function (x) { return x.id === "home"; })) return;
    root.CADocks.push({
      id: "home",
      boat: { x: d.x, z: d.z, yaw: 0 },
      land: { x: d.x * 0.72, z: d.z * 0.72 },
      reach: 12,
      yaw: 0
    });
  }

  function boot() {
    var CA = root.CaptainAdventure;
    if (!CA || !CA.scene || !CA.camera) return root.setTimeout(boot, 200);
    snap = { fog: CA.scene.fog, bg: CA.scene.background };
    tagData(CA.scene);
    jitter(CA.scene);
    warmSand(CA.scene);
    root.setTimeout(function () { warmSand(CA.scene); }, 1600);
    root.setTimeout(function () { warmSand(CA.scene); }, 4200);
    addHome(CA);
    try { addPosts(CA); addBlueFlameEnv(CA); } catch (err) { posts = 0; }
    CA.scene.traverse(function (o) { if (o.isHemisphereLight) hemi = o; });
    if (hemi && hemi.groundColor) hemiBase = hemi.groundColor.clone();
    if (CA.renderer && CA.renderer.compile) {
      root.setTimeout(function () {
        try { CA.renderer.compile(CA.scene, CA.camera); root.__v8compiled = 1; } catch (err) { root.__v8compiled = 0; }
      }, 800);
    }
    function startV8Timer() {
      if (root.__v8Timer) return;
      root.__v8Timer = root.setInterval(function () { if (root.document && root.document.hidden) return; rescue(CA); tint(CA); }, 400);
    }
    function stopV8Timer() {
      if (root.__v8Timer) { root.clearInterval(root.__v8Timer); root.__v8Timer = 0; }
    }
    stopV8Timer();
    startV8Timer();
    rideFx(CA);
    auditPass(CA);
    root.__v8 = { posts: posts, hemi: !!hemi, wind: true, mat: typeof CA.mat === "function", start: startV8Timer, stop: stopV8Timer };
    if (root.addEventListener && !root.__v8PageHide) {
      root.__v8PageHide = 1;
      root.addEventListener("pagehide", function () { if (root.__v8 && root.__v8.stop) root.__v8.stop(); });
      root.addEventListener("pageshow", function (event) { if (event && event.persisted && root.__v8 && root.__v8.start) root.__v8.start(); });
    }
  }

  function rideFx(CA) {
    installMat(CA);
    var K = CA.gfxKit;
    var look = root.CAKit && root.CAKit.look;
    if (!K || !K.Instanced || !K.Plane || !K.Lambert || !look || !look.wakePuff) return;
    var geo = new K.Plane(1, 1);
    function disc(key, r, g, b) {
      return canvasTex(CA, key, 64, 64, function (ctx) {
        ctx.clearRect(0, 0, 64, 64);
        var grd = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
        grd.addColorStop(0, "rgba(" + r + "," + g + "," + b + ",0.92)");
        grd.addColorStop(0.45, "rgba(" + r + "," + g + "," + b + ",0.4)");
        grd.addColorStop(1, "rgba(" + r + "," + g + "," + b + ",0)");
        ctx.fillStyle = grd;
        ctx.fillRect(0, 0, 64, 64);
      });
    }
    function pool(tex, name, opacity) {
      var mat = CA.mat(name === "v8-dust" ? 0x8d6b45 : 0xd5dde6, { transparent: true, opacity: name === "v8-dust" ? 0.32 : opacity, depthWrite: false, side: 2, emissive: 0 });
      mat.map = tex;
      mat.color.setHex(0xffffff);
      mat.emissive.setHex(0x000000);
      var mesh = new K.Instanced(geo, mat, 16);
      mesh.name = name;
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.renderOrder = 4;
      mesh.userData.keepUnpacked = 1;
      CA.scene.add(mesh);
      return mesh;
    }
    var dust = pool(disc("v8-dust-puff", 168, 124, 72), "v8-dust", 0.9);
    var exhaust = pool(disc("v8-exhaust-puff", 206, 214, 222), "v8-exhaust", 0.75);
    var sparks = pool(disc("v8-salt-spark", 255, 242, 196), "v8-bf-sparks", 0.85);
    sparks.renderOrder = 5;
    var m = new CA.camera.matrix.constructor();
    var t0 = root.performance ? root.performance.now() : Date.now();
    function offset(obj, lx, ly, lz) {
      obj.updateWorldMatrix(true, false);
      var e = obj.matrixWorld.elements;
      return {
        x: e[0] * lx + e[4] * ly + e[8] * lz,
        y: e[1] * lx + e[5] * ly + e[9] * lz,
        z: e[2] * lx + e[6] * ly + e[10] * lz
      };
    }
    function place(mesh, i, x, y, z, s) {
      var cam = CA.camera.position;
      var px = mesh.position.x + x;
      var py = mesh.position.y + y;
      var pz = mesh.position.z + z;
      var dx = cam.x - px;
      var dy = cam.y - py;
      var dz = cam.z - pz;
      var len = Math.hypot(dx, dy, dz) || 1;
      dx /= len; dy /= len; dz /= len;
      var rx = dz;
      var ry = 0;
      var rz = -dx;
      var rl = Math.hypot(rx, rz) || 1;
      rx /= rl; rz /= rl;
      var ux = dy * rz - dz * ry;
      var uy = dz * rx - dx * rz;
      var uz = dx * ry - dy * rx;
      m.set(rx * s, ux * s, dx * s, x, ry * s, uy * s, dy * s, y, rz * s, uz * s, dz * s, z, 0, 0, 0, 1);
      mesh.setMatrixAt(i, m);
    }
    function frame() {
      var car = CA.VEH && CA.VEH.blueflame;
      var timeNow = ((root.performance ? root.performance.now() : Date.now()) - t0) / 1000;
      var inBf = CA.mode === "blueflame";
      if (bfEnvObjects.length) {
        for (var bi = 0; bi < bfEnvObjects.length; bi++) {
          if (bfEnvObjects[bi] && bfEnvObjects[bi].visible !== inBf) bfEnvObjects[bi].visible = inBf;
        }
      }
      if (bfShimmerMat) {
        bfShimmerMat.opacity = inBf ? (0.085 + Math.sin(timeNow * 6.2) * 0.03 + Math.sin(timeNow * 11.7) * 0.015) : 0.0;
      }
      var on = CA.mode === "blueflame" && car && car.obj && Math.abs(car.v) > 1;
      var wet = on && CA.deep && CA.deep.waterOk && CA.deep.waterOk(car.obj.position.x, car.obj.position.z, function () { return true; });
      var fastBf = on && !wet && Math.abs(car.v) > 18;
      dust.visible = on && !wet;
      dust.count = dust.visible ? 4 : 0;
      exhaust.visible = on;
      exhaust.count = on ? 8 : 0;
      sparks.visible = fastBf;
      sparks.count = fastBf ? (car.boosting ? 12 : 6) : 0;
      if (car && car.obj && car.obj.userData && car.obj.userData.flame) {
        var flGrp = car.obj.userData.flame;
        var K2 = CA.gfxKit;
        if (!flGrp.userData.v8stage && K2 && K2.Cyl && K2.Basic && K2.Mesh) {
          flGrp.userData.v8stage = true;
          var ringGeo = new K2.Cyl(0.32, 0.56, 0.9, 10, 1, true);
          var haloMat = new K2.Basic({ color: 0x4fc3f7, transparent: true, opacity: 0.42, depthWrite: false, side: 2 });
          var halo = new K2.Mesh(ringGeo, haloMat);
          halo.rotation.x = -Math.PI / 2;
          halo.position.z = -1.75;
          halo.userData.keepUnpacked = 1;
          flGrp.add(halo);
          flGrp.userData.v8halo = halo;
          if (K2.Cone && K2.Instanced) {
            var dGeo = new K2.Cone(0.24, 0.58, 6);
            dGeo.rotateX(-Math.PI / 2);
            var dMat = new K2.Basic({ color: 0xccf4ff, transparent: true, opacity: 0.78, depthWrite: false, side: 2 });
            var diamonds = new K2.Instanced(dGeo, dMat, 3);
            diamonds.name = "v8-bf-mach";
            diamonds.userData.keepUnpacked = 1;
            diamonds.frustumCulled = false;
            flGrp.add(diamonds);
            flGrp.userData.v8mach = diamonds;
          }
        }
        var boosting = !!car.boosting;
        var plumeOn = CA.mode === "blueflame" && (boosting || Math.abs(car.v) > 25);
        var pulse = 1 + Math.sin(timeNow * 28) * 0.14;
        if (flGrp.userData.v8halo) {
          flGrp.userData.v8halo.visible = plumeOn;
          flGrp.userData.v8halo.scale.set(boosting ? 1.42 * pulse : 0.92, boosting ? 1.55 * pulse : 0.92, boosting ? 1.42 * pulse : 0.92);
          flGrp.userData.v8halo.material.color.setHex(boosting ? 0x5ce1ff : 0xffb74d);
        }
        if (flGrp.userData.v8mach) {
          var dm = flGrp.userData.v8mach;
          dm.visible = plumeOn;
          dm.material.color.setHex(boosting ? 0xe0faff : 0xffe082);
          dm.material.opacity = boosting ? (0.72 + Math.sin(timeNow * 42) * 0.18) : 0.45;
          for (var di = 0; di < 3; di++) {
            var ds = (1.0 - di * 0.22) * (boosting ? 1.25 * pulse : 0.78);
            var dz = -1.65 - di * 0.88 - (boosting ? Math.sin(timeNow * 36 + di) * 0.09 : 0);
            m.makeScale(ds, ds, ds * (boosting ? 1.45 : 1.0));
            m.setPosition(0, 0.02, dz);
            dm.setMatrixAt(di, m);
          }
          dm.instanceMatrix.needsUpdate = true;
        }
      }
      if (!on) return;
      if (car.boosting && Math.abs(car.v) > 18 && CA.camera) {
        CA.camera.position.x += Math.sin(timeNow * 47) * 0.04;
        CA.camera.position.y += Math.cos(timeNow * 53) * 0.03;
      }
      var time = ((root.performance ? root.performance.now() : Date.now()) - t0) / 1000;
      var pos = car.obj.position;
      dust.position.set(pos.x, pos.y, pos.z);
      exhaust.position.set(pos.x, pos.y, pos.z);
      sparks.position.set(pos.x, pos.y, pos.z);
      dust.updateMatrixWorld(true);
      exhaust.updateMatrixWorld(true);
      sparks.updateMatrixWorld(true);
      var i, t, side, w;
      for (i = 0; i < 16; i++) {
        side = i < 8 ? -1 : 1;
        t = (i % 8) / 7;
        w = offset(car.obj, side * (1.25 + t * 0.7), 0.18 + t * 0.4, -2.6 - t * 1.7 + Math.sin(time * 2.2 + i) * 0.08);
        place(dust, i, w.x, w.y, w.z, 0.12 + t * 0.08);
        w = offset(car.obj, side * (0.32 + t * 0.18), 1.05 + t * 1.45, -4.15 - t * 0.95 + Math.sin(time * 3.1 + i) * 0.05);
        place(exhaust, i, w.x, w.y, w.z, 0.55 + t * 0.75);
      }
      if (sparks.count > 0) {
        for (i = 0; i < 12; i++) {
          side = i < 6 ? -1 : 1;
          var st = ((i % 6) / 5 + (time * 3.8)) % 1;
          var flare = Math.sin(time * 24 + i * 2.1) * 0.14;
          w = offset(car.obj, side * (1.18 + st * 0.58 + flare), 0.16 + st * 0.52, -2.1 - st * 2.4);
          place(sparks, i, w.x, w.y, w.z, 0.14 + (1 - st) * 0.16);
        }
        sparks.instanceMatrix.needsUpdate = true;
      }
      dust.instanceMatrix.needsUpdate = true;
      exhaust.instanceMatrix.needsUpdate = true;
    }
    root.__rideStep = frame;
    root.__rideFx = { dust: dust, exhaust: exhaust, sparks: sparks };
  }

  function canvasTex(CA, key, w, h, draw) {
    return root.GameKit.canvasTex(CA, key, w, h, draw);
  }
  function installMat(CA) {
    if (root.GameKit) root.GameKit.installMat(CA);
  }
  function modalOn() {
    var mg = root.document.getElementById("mg");
    var panel = root.document.getElementById("panel");
    return (mg && !mg.classList.contains("hidden")) || (panel && !panel.classList.contains("hidden")) || root.document.body.classList.contains("mg-on");
  }
  function sway(mat) {
    if (root.GameKit) root.GameKit.wind.attach(mat);
  }
  function cliffBlend(rootMesh) {
    if (!rootMesh || !rootMesh.traverse) return;
    rootMesh.traverse(function (o) {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      var pos = o.geometry.attributes.position;
      var col = o.geometry.attributes.color;
      if (!col) return;
      var minY = 1e9;
      var maxY = -1e9;
      var i;
      for (i = 0; i < pos.count; i++) {
        var y = pos.getY(i);
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      var span = Math.max(0.001, maxY - minY);
      for (i = 0; i < pos.count; i++) {
        var t = (pos.getY(i) - minY) / span;
        if (t > 0.2) continue;
        var k = (1 - t / 0.2) * 0.65;
        col.setXYZ(i, col.getX(i) * (1 - k) + 0.42 * k, col.getY(i) * (1 - k) + 0.32 * k, col.getZ(i) * (1 - k) + 0.18 * k);
      }
      col.needsUpdate = true;
    });
  }
  function contactBlobs(CA) {
    var blobs = root.GameKit.contactShadow(CA);
    if (blobs && blobs.mesh) root.__contact = blobs.mesh;
    return blobs;
  }
  function freezeStatic(CA) {
    CA.scene.traverse(function (o) {
      if (!o.isMesh) return;
      var n = o.name || "";
      if (n === "v8-dust" || n === "v8-exhaust" || n === "v8-contact") return;
      if (o.userData && o.userData.fxPart) return;
      if (n !== "pack-static" && n.indexOf("v51-") !== 0 && n.indexOf("v50-") !== 0 && n.indexOf("isle-statics-") !== 0 && n.indexOf("isle-terrain") !== 0 && n.indexOf("mon-") !== 0 && n.indexOf("lair-") !== 0) return;
      if (/flag|water|captain|door|wheel|sail/i.test(n)) return;
      o.matrixAutoUpdate = false;
      o.updateMatrix();
    });
  }
  function firstOpen(CA) {
    if (firstOpen.done) return;
    firstOpen.done = true;
    var el = root.document.getElementById("v8-fade");
    if (!el) {
      el = root.document.createElement("div");
      el.id = "v8-fade";
      el.style.cssText = "position:fixed;inset:0;background:#0b5c9e;opacity:0;pointer-events:none;z-index:70;transition:opacity .25s";
      root.document.body.appendChild(el);
    }
    el.style.opacity = "0.85";
    root.setTimeout(function () { el.style.opacity = "0"; }, 200);
    try { if (CA.renderer && CA.renderer.compile) CA.renderer.compile(CA.scene, CA.camera); } catch (err) {}
  }
  function afterEnter(CA, fn) {
    if (!fn || fn.v81) return fn;
    var wrapped = function () {
      var out = fn.apply(this, arguments);
      firstOpen(CA);
      try { if (CA.renderer && CA.renderer.compile) CA.renderer.compile(CA.scene, CA.camera); } catch (err) {}
      return out;
    };
    wrapped.v81 = 1;
    return wrapped;
  }
  function auditPass(CA) {
    if (!CA.gfxKit) return;
    installMat(CA);
    var swayed = 0;
    CA.scene.traverse(function (o) {
      if (!o.isMesh || !o.material) return;
      var n = ((o.name || "") + " " + ((o.parent && o.parent.name) || "")).toLowerCase();
      if (!/palm|grass|flag/.test(n)) return;
      sway(o.material);
      swayed++;
    });
    CA.scene.traverse(function (o) {
      var role = o.userData && o.userData.role;
      if (role === "rushmore" || role === "alamo") cliffBlend(o);
    });
    var blobs = contactBlobs(CA);
    root.setTimeout(function () { freezeStatic(CA); }, 2200);
    if (CA.openMG) {
      var open = CA.openMG;
      CA.openMG = function () {
        firstOpen(CA);
        return open.apply(CA, arguments);
      };
    }
    if (root.Monuments && root.Monuments.enter) root.Monuments.enter = afterEnter(CA, root.Monuments.enter);
    if (root.LibertyInterior && root.LibertyInterior.enter) root.LibertyInterior.enter = afterEnter(CA, root.LibertyInterior.enter);
    if (root.ArchInterior && root.ArchInterior.enter) root.ArchInterior.enter = afterEnter(CA, root.ArchInterior.enter);
    var fader = null;
    function tick() {
      root.requestAnimationFrame(tick);
      if (root.__rideStep) root.__rideStep();
      if (root.GameKit) root.GameKit.wind.tick(0.016, modalOn());
      if (fader) fader.tick(0.016);
    }
    var prevExit = onExit;
    onExit = function () {
      prevExit();
      if (snap && snap.fog && CA.scene.fog && root.GameKit) {
        var to = snap.fog.color.clone();
        var from = snap.fog.color.clone();
        from.lerp(from.clone().set(0xc4a574), 0.4);
        CA.scene.fog.color.copy(from);
        fader = root.GameKit.fogFade(CA.scene.fog, from, to, 0.45);
      }
    };
    tick();
    root.__v8audit = { swayed: swayed, blobs: blobs ? blobs.n : 0 };
  }

  var TINT = { turtle: "#d9c79a", pirate: "#f0dba8", parrot: "#f6c9d8", sandbar: "#f0dba8", lighthouse: "#d9c79a", liberty: "#d5e6f2", home: "#d9c79a" };
  function tint(CA) {
    if (!hemi || !hemiBase || !CA.captain || CA.mode !== "walk") {
      if (hemi && hemiBase) hemi.groundColor.copy(hemiBase);
      return;
    }
    var p = CA.captain.position;
    var id = "sea";
    var best = 48;
    (CA.isl && CA.isl.L || []).forEach(function (isle) {
      var d = Math.hypot(p.x - isle.cx, p.z - isle.cz);
      if (d < best) { best = d; id = isle.id; }
    });
    if (!TINT[id]) { hemi.groundColor.copy(hemiBase); return; }
    hemi.groundColor.copy(hemiBase).multiplyScalar(0.72);
  }

  root.CAV8 = { disposeGroup: disposeGroup, onExit: function () { onExit(); }, boot: boot, canvasTex: canvasTex };
  function begin() {
    if (document.readyState === "complete") boot();
    else root.addEventListener("load", boot);
  }
  if (root.GameKit) begin();
  else if (root.__loadGameKit) root.__loadGameKit(begin);
  else begin();
})(typeof window !== "undefined" ? window : globalThis);
