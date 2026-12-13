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
    root.__v8 = { posts: posts, hemi: !!hemi };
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

  root.CAV8 = { disposeGroup: disposeGroup, onExit: onExit, boot: boot };
  if (document.readyState === "complete") boot();
  else root.addEventListener("load", boot);
})(typeof window !== "undefined" ? window : globalThis);
