/* Shared kit for John's games. Plain script, no build.
   UMD: window.GameKit, or module.exports. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.GameKit = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var texCache = {};

  function installMat(CA) {
    if (!CA || CA.mat) return;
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

  function canvasTex(CA, key, w, h, draw) {
    if (texCache[key]) return texCache[key];
    var c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d"), w, h);
    var tex = new CA.gfxKit.CanvasTex(c);
    tex.colorSpace = "srgb";
    tex.needsUpdate = true;
    texCache[key] = tex;
    return tex;
  }

  function contactShadow(CA) {
    var K = CA.gfxKit;
    if (!K || !K.Instanced || !K.Plane || !CA.mat) return { n: 0 };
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
    var i;
    for (i = 0; i < spots.length; i++) {
      var s = 1.6;
      var x = spots[i].x;
      var z = spots[i].z;
      m.set(s, 0, 0, x, 0, 1, 0, 0.08, 0, 0, s, z, 0, 0, 0, 1);
      mesh.setMatrixAt(i, m);
    }
    mesh.count = spots.length;
    mesh.instanceMatrix.needsUpdate = true;
    return { mesh: mesh, n: spots.length };
  }

  function fogFade(fog, from, to, seconds) {
    var left = seconds || 0.45;
    var total = left;
    return {
      tick: function (dt) {
        if (!fog || left <= 0) return false;
        left = Math.max(0, left - dt);
        fog.color.copy(from).lerp(to, 1 - left / total);
        return left > 0;
      }
    };
  }

  var windUniform = { value: 0 };
  function windAttach(mat) {
    if (!mat || mat.userData.v8wind || mat.isShaderMaterial) return;
    mat.userData.v8wind = 1;
    var prev = mat.onBeforeCompile;
    var oldKey = mat.customProgramCacheKey;
    mat.customProgramCacheKey = function () {
      return (oldKey ? oldKey.call(this) : "lamb") + "|v8wind";
    };
    mat.onBeforeCompile = function (shader) {
      if (prev) prev(shader);
      shader.uniforms.uWind = windUniform;
      if (shader.vertexShader.indexOf("uniform float uWind") === -1) {
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nuniform float uWind;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\n{\nvec3 v8w = (modelMatrix * vec4(transformed, 1.0)).xyz;\ntransformed.x += sin(uWind + v8w.x * 0.17) * max(position.y, 0.0) * 0.045;\n}");
      }
    };
    mat.needsUpdate = true;
  }
  function windTick(dt, paused) {
    if (!paused) windUniform.value += dt;
  }

  return {
    installMat: installMat,
    disposeGroup: disposeGroup,
    canvasTex: canvasTex,
    contactShadow: contactShadow,
    fogFade: fogFade,
    wind: { uniform: windUniform, attach: windAttach, tick: windTick }
  };
});
