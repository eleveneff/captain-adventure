/* Shared v8 pass: color tags, island bounce, ride props, exit restore.
   The helm water is left alone. No Fresnel and no extra foam. */
(function (root) {
  var snap = null;
  var hemi = null;
  var hemiBase = null;
  var posts = 0;

  function disposeGroup(group) {
    if (!group || !group.traverse) return;
    group.traverse(function (o) {
      if (o.geometry && o.geometry.dispose) o.geometry.dispose();
      var mats = o.material ? [].concat(o.material) : [];
      mats.forEach(function (m) {
        if (!m) return;
        ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap", "emissiveMap", "alphaMap"].forEach(function (k) {
          if (m[k] && m[k].dispose) m[k].dispose();
        });
        if (m.dispose) m.dispose();
      });
    });
    if (group.parent) group.parent.remove(group);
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
        if (m.map && o.geometry && !o.geometry.attributes.uv) m.map = null;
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
      if (o.material.color && !o.material.map) {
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

  function addPosts(CA) {
    var scene = CA.scene;
    var Inst = null;
    var geo = null;
    var mat = null;
    scene.traverse(function (o) {
      if (!Inst && o.isInstancedMesh) Inst = o.constructor;
      if (!geo && o.isMesh && o.geometry && o.geometry.type === "BoxGeometry") geo = o.geometry;
      if (!mat && o.isMesh && o.material && !o.material.transparent) mat = o.material;
    });
    if (!Inst || !geo || !mat || !CA.TRACK_MID) return;
    var look = mat.clone();
    look.map = null;
    if (look.color) look.color.setHex(0xf4efe6);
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
    try { addPosts(CA); } catch (err) { posts = 0; }
    CA.scene.traverse(function (o) { if (o.isHemisphereLight) hemi = o; });
    if (hemi && hemi.groundColor) hemiBase = hemi.groundColor.clone();
    if (CA.renderer && CA.renderer.compile) {
      root.setTimeout(function () {
        try { CA.renderer.compile(CA.scene, CA.camera); root.__v8compiled = 1; } catch (err) { root.__v8compiled = 0; }
      }, 800);
    }
    root.setInterval(function () { rescue(CA); tint(CA); }, 400);
    rideFx(CA);
    auditPass(CA);
    root.__v8 = { posts: posts, hemi: !!hemi, wind: true, mat: typeof CA.mat === "function" };
  }

  function rideFx(CA) {
    installMat(CA);
    var K = CA.gfxKit;
    var look = root.CAKit && root.CAKit.look;
    if (!K || !K.Instanced || !K.Plane || !K.Lambert || !look || !look.wakePuff) return;
    var geo = new K.Plane(1, 1);
    function pool(color, name) {
      var mat = CA.mat(color, { transparent: true, opacity: 0.9, depthWrite: false, side: 2, emissive: color });
      var mesh = new K.Instanced(geo, mat, 16);
      mesh.name = name;
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.userData.fxPart = 1;
      CA.scene.add(mesh);
      return mesh;
    }
    var dust = pool(0xd2b48c, "v8-dust");
    var exhaust = pool(0xf4efe6, "v8-exhaust");
    var m = new CA.camera.matrix.constructor();
    var t0 = root.performance ? root.performance.now() : Date.now();
    function place(mesh, i, x, y, z, s, fwx, fwz) {
      var c = -fwz;
      var sn = -fwx;
      m.set(c * s, 0, sn * s, x, 0, s, 0, y, -sn * s, 0, c * s, z, 0, 0, 0, 1);
      mesh.setMatrixAt(i, m);
    }
    function frame() {
      root.requestAnimationFrame(frame);
      var car = CA.VEH && CA.VEH.blueflame;
      var on = CA.mode === "blueflame" && car && car.obj && Math.abs(car.v) > 1;
      dust.count = on ? 16 : 0;
      exhaust.count = on ? 16 : 0;
      if (!on) return;
      var time = ((root.performance ? root.performance.now() : Date.now()) - t0) / 1000;
      var yaw = car.yaw || 0;
      var fx = Math.sin(yaw);
      var fz = Math.cos(yaw);
      var rx = Math.cos(yaw);
      var rz = -Math.sin(yaw);
      var pos = car.obj.position;
      dust.position.set(pos.x, pos.y, pos.z);
      exhaust.position.set(pos.x, pos.y, pos.z);
      dust.updateMatrixWorld(true);
      exhaust.updateMatrixWorld(true);
      dust.visible = true;
      exhaust.visible = true;
      var i, p, e;
      for (i = 0; i < 16; i++) {
        p = look.wakePuff(i, time);
        place(dust, i, rx * p.x * 3.2 + fx * p.z * 0.45, 0.9, rz * p.x * 3.2 + fz * p.z * 0.45, Math.max(1.5, p.s * 2.8), fx, fz);
        e = look.wakePuff((i + 5) % 16, time * 1.4);
        place(exhaust, i, rx * e.x * 0.6 + fx * e.z * 0.4, 1.3 + (i % 5) * 0.1, rz * e.x * 0.6 + fz * e.z * 0.4, e.s * 1.8, fx, fz);
      }
      dust.instanceMatrix.needsUpdate = true;
      exhaust.instanceMatrix.needsUpdate = true;
    }
    frame();
    root.__rideFx = { dust: dust, exhaust: exhaust };
  }

  var windU = { value: 0 };
  var texCache = {};
  function canvasTex(CA, key, w, h, draw) {
    if (texCache[key]) return texCache[key];
    var c = root.document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d"), w, h);
    var tex = new CA.gfxKit.CanvasTex(c);
    tex.colorSpace = "srgb";
    tex.needsUpdate = true;
    texCache[key] = tex;
    return tex;
  }
  function installMat(CA) {
    if (CA.mat) return;
    var bag = {};
    CA.mat = function (color, opts) {
      opts = opts || {};
      var key = [color, opts.transparent ? 1 : 0, opts.opacity == null ? 1 : opts.opacity, opts.depthWrite === false ? 0 : 1, opts.side || 0, opts.emissive || 0].join("|");
      if (bag[key]) return bag[key];
      var mat = new CA.gfxKit.Lambert({
        color: color,
        transparent: !!opts.transparent,
        opacity: opts.opacity == null ? 1 : opts.opacity,
        depthWrite: opts.depthWrite !== false,
        side: opts.side || 0,
        emissive: opts.emissive || 0,
        emissiveIntensity: opts.emissive ? 0.85 : 0
      });
      bag[key] = mat;
      return mat;
    };
  }
  function modalOn() {
    var mg = root.document.getElementById("mg");
    var panel = root.document.getElementById("panel");
    return (mg && !mg.classList.contains("hidden")) || (panel && !panel.classList.contains("hidden")) || root.document.body.classList.contains("mg-on");
  }
  function sway(mat) {
    if (!mat || mat.userData.v8wind || mat.isShaderMaterial) return;
    mat.userData.v8wind = 1;
    var prev = mat.onBeforeCompile;
    var oldKey = mat.customProgramCacheKey;
    mat.customProgramCacheKey = function () {
      return (oldKey ? oldKey.call(this) : "lamb") + "|v8wind";
    };
    mat.onBeforeCompile = function (shader) {
      if (prev) prev(shader);
      shader.uniforms.uWind = windU;
      if (shader.vertexShader.indexOf("uniform float uWind") === -1) {
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nuniform float uWind;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\n{\nvec3 v8w = (modelMatrix * vec4(transformed, 1.0)).xyz;\ntransformed.x += sin(uWind + v8w.x * 0.17) * max(position.y, 0.0) * 0.045;\n}");
      }
    };
    mat.needsUpdate = true;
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
    var K = CA.gfxKit;
    if (!K || !K.Instanced || !K.Plane) return;
    var tex = canvasTex(CA, "contact", 64, 64, function (g) {
      var grd = g.createRadialGradient(32, 32, 2, 32, 32, 32);
      grd.addColorStop(0, "rgba(20,34,48,0.45)");
      grd.addColorStop(1, "rgba(20,34,48,0)");
      g.fillStyle = grd;
      g.fillRect(0, 0, 64, 64);
    });
    var geo = new K.Plane(1, 1);
    geo.rotateX(-Math.PI / 2);
    var mat = CA.mat(0xffffff, { transparent: true, opacity: 1, depthWrite: false });
    mat.map = tex;
    var mesh = new K.Instanced(geo, mat, 28);
    mesh.name = "v8-contact";
    mesh.userData.fxPart = 1;
    mesh.frustumCulled = false;
    mesh.count = 0;
    CA.scene.add(mesh);
    var spots = [];
    CA.scene.traverse(function (o) {
      if (spots.length > 26 || !o.isMesh) return;
      var n = (o.name || "") + " " + ((o.userData && o.userData.role) || "");
      if (!/palm|grass|plaque|rushmore|alamo/i.test(n)) return;
      o.updateWorldMatrix(true, false);
      var e = o.matrixWorld.elements;
      spots.push({ x: e[12], z: e[14] });
    });
    var m = new CA.camera.matrix.constructor();
    function put(i, x, y, z, s) {
      m.set(s, 0, 0, x, 0, 1, 0, y, 0, 0, s, z, 0, 0, 0, 1);
      mesh.setMatrixAt(i, m);
    }
    var i;
    for (i = 0; i < spots.length; i++) put(i, spots[i].x, 0.08, spots[i].z, 1.6);
    mesh.count = spots.length;
    mesh.instanceMatrix.needsUpdate = true;
    root.__contact = mesh;
    return { mesh: mesh, n: spots.length };
  }
  function freezeStatic(CA) {
    CA.scene.traverse(function (o) {
      if (!o.isMesh) return;
      var n = o.name || "";
      if (n === "v8-dust" || n === "v8-exhaust" || n === "v8-contact") return;
      if (o.userData && o.userData.fxPart) return;
      if (n !== "pack-static" && n.indexOf("v51-") !== 0 && n.indexOf("v50-") !== 0) return;
      if (/flag|water|captain/i.test(n)) return;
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
    if (root.Monuments && root.Monuments.enter && !root.Monuments.enter.v8) {
      var enter = root.Monuments.enter;
      var wrapped = function () {
        firstOpen(CA);
        return enter.apply(root.Monuments, arguments);
      };
      wrapped.v8 = 1;
      root.Monuments.enter = wrapped;
    }
    var fadeT = 0;
    function tick() {
      root.requestAnimationFrame(tick);
      if (!modalOn()) windU.value += 0.016;
      if (fadeT > 0 && snap && snap.fog && CA.scene.fog) {
        fadeT = Math.max(0, fadeT - 0.016);
        var k = 1 - fadeT / 0.45;
        CA.scene.fog.color.copy(fadeFrom).lerp(fadeTo, k);
      }
    }
    var fadeFrom = null;
    var fadeTo = null;
    var prevExit = onExit;
    onExit = function () {
      prevExit();
      if (snap && snap.fog && CA.scene.fog) {
        fadeTo = snap.fog.color.clone();
        fadeFrom = snap.fog.color.clone();
        fadeFrom.lerp(fadeFrom.clone().set(0xc4a574), 0.4);
        CA.scene.fog.color.copy(fadeFrom);
        fadeT = 0.45;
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
  if (document.readyState === "complete") boot();
  else root.addEventListener("load", boot);
})(typeof window !== "undefined" ? window : globalThis);
