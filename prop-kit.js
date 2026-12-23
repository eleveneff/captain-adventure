/* Shared WebGL2 stylized prop kit (JOH-38).
   Provides:
   - PALETTE: warm storybook wood, stone, brass, and #2c2219 recessed liner colors
   - cBox(w, h, d, bevel): 45-degree beveled box geometry with readable minimum bevel
   - paintVertexColor(geo, hex, opts): vertex-color tinting with optional vertical warmth gradient
   - createLinerGeo(w, h, d) / createLinerMesh(w, h, d, opts): #2c2219 recessed alcove backing
   - mergeGeometries(geos): standalone BufferGeometry merger (no external addons required)
   - createMerger(opts): spatial-cell static prop bucketer targeting ~+0 net draw calls
   Strictly WebGL2 / Three.js r186 compatible (NO WebGPU). */
(function () {
  "use strict";

  const PALETTE = Object.freeze({
    woodWarm: 0x9c6b3f,
    woodLight: 0xc49562,
    woodDark: 0x6b4628,
    stoneCream: 0xe8dec8,
    stoneWarm: 0xd2c4aa,
    stoneSlate: 0x8c877c,
    brass: 0xd6a947,
    brassAged: 0xa67c2e,
    iron: 0x46484d,
    linerDark: 0x2c2219
  });

  function getTHREE() {
    return (typeof window !== "undefined" && window.THREE) || null;
  }

  function hexToRgb(hex) {
    const n = typeof hex === "number" ? hex : parseInt(String(hex).replace(/^#/, ""), 16);
    return [
      ((n >> 16) & 255) / 255,
      ((n >> 8) & 255) / 255,
      (n & 255) / 255
    ];
  }

  function clampBevel(w, h, d, bevel) {
    const minDim = Math.max(0.004, Math.min(Math.abs(w), Math.abs(h), Math.abs(d)));
    const fallback = Math.max(0.012, minDim * 0.06);
    const requested = typeof bevel === "number" && isFinite(bevel) ? bevel : fallback;
    return Math.max(0.004, Math.min(requested, minDim * 0.24));
  }

  function cBox(w, h, d, bevel) {
    const T = getTHREE();
    if (!T) {
      throw new Error("PropKit.cBox requires window.THREE (WebGL2)");
    }
    const b = clampBevel(w, h, d, bevel);
    if (T.Shape && T.ExtrudeGeometry) {
      const hw = Math.max(0.002, w * 0.5 - b);
      const hh = Math.max(0.002, h * 0.5 - b);
      const s = new T.Shape();
      s.moveTo(-hw, -hh);
      s.lineTo(hw, -hh);
      s.lineTo(hw, hh);
      s.lineTo(-hw, hh);
      s.closePath();
      const geo = new T.ExtrudeGeometry(s, {
        depth: Math.max(0.004, d - b * 2),
        bevelEnabled: true,
        bevelSegments: 1,
        steps: 1,
        bevelSize: b,
        bevelThickness: b
      });
      geo.translate(0, 0, -(d * 0.5 - b));
      geo.computeVertexNormals();
      geo.userData = Object.assign({}, geo.userData, { propKit: "cBox", bevel: b });
      return geo;
    }
    const fallback = new T.BoxGeometry(w, h, d);
    fallback.userData = Object.assign({}, fallback.userData, { propKit: "cBox-fallback", bevel: 0 });
    return fallback;
  }

  function paintVertexColor(geo, hex, opts) {
    const T = getTHREE();
    if (!T || !T.BufferAttribute) {
      throw new Error("PropKit.paintVertexColor requires THREE.BufferAttribute");
    }
    const pos = geo.getAttribute("position");
    if (!pos) return geo;
    const count = pos.count;
    const options = opts || {};
    const useGradient = options.gradient !== false;
    const bottomShade = typeof options.bottomShade === "number" ? options.bottomShade : 0.86;
    const topBoost = typeof options.topBoost === "number" ? options.topBoost : 1.06;

    let r = 1, g = 1, b = 1;
    if (T.Color) {
      const c = new T.Color(hex);
      r = c.r; g = c.g; b = c.b;
    } else {
      const rgb = hexToRgb(hex);
      r = rgb[0]; g = rgb[1]; b = rgb[2];
    }

    let minY = Infinity, maxY = -Infinity;
    if (useGradient) {
      for (let i = 0; i < count; i++) {
        const y = pos.getY(i);
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    const span = Math.max(1e-5, maxY - minY);
    const out = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      let mul = 1;
      if (useGradient && isFinite(minY) && maxY > minY) {
        const t = (pos.getY(i) - minY) / span;
        mul = bottomShade + (topBoost - bottomShade) * t;
      }
      out[i * 3] = Math.min(1, r * mul);
      out[i * 3 + 1] = Math.min(1, g * mul);
      out[i * 3 + 2] = Math.min(1, b * mul);
    }
    geo.setAttribute("color", new T.BufferAttribute(out, 3));
    return geo;
  }

  function createLinerGeo(w, h, d) {
    const T = getTHREE();
    if (!T) {
      throw new Error("PropKit.createLinerGeo requires window.THREE (WebGL2)");
    }
    const depth = typeof d === "number" && isFinite(d) ? Math.max(0.01, d) : 0.08;
    const geo = new T.BoxGeometry(w, h, depth);
    paintVertexColor(geo, PALETTE.linerDark, { gradient: false });
    geo.userData = Object.assign({}, geo.userData, { propKit: "liner", color: PALETTE.linerDark });
    return geo;
  }

  function createLinerMesh(w, h, d, opts) {
    const T = getTHREE();
    if (!T) {
      throw new Error("PropKit.createLinerMesh requires window.THREE (WebGL2)");
    }
    const options = opts || {};
    const geo = createLinerGeo(w, h, d);
    const mat = options.material || new T.MeshLambertMaterial({
      color: PALETTE.linerDark,
      vertexColors: false
    });
    const mesh = new T.Mesh(geo, mat);
    mesh.name = options.name || "prop-liner";
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    return mesh;
  }

  function toNonIndexed(geo) {
    return geo.index && typeof geo.toNonIndexed === "function" ? geo.toNonIndexed() : geo;
  }

  function mergeGeometries(geos) {
    const T = getTHREE();
    if (!T || !T.BufferGeometry || !T.BufferAttribute) {
      throw new Error("PropKit.mergeGeometries requires THREE.BufferGeometry");
    }
    if (!Array.isArray(geos) || geos.length === 0) return null;

    const expanded = [];
    let totalVerts = 0;
    let hasAllNormals = true;
    let hasAllColors = true;
    let hasAllUvs = true;

    for (let i = 0; i < geos.length; i++) {
      const src = geos[i];
      if (!src) continue;
      const g = toNonIndexed(src);
      const pos = g.getAttribute("position");
      if (!pos || pos.count === 0) continue;
      if (!g.getAttribute("normal")) hasAllNormals = false;
      if (!g.getAttribute("color")) hasAllColors = false;
      if (!g.getAttribute("uv")) hasAllUvs = false;
      expanded.push(g);
      totalVerts += pos.count;
    }

    if (expanded.length === 0 || totalVerts === 0) return null;

    const posArr = new Float32Array(totalVerts * 3);
    const normArr = hasAllNormals ? new Float32Array(totalVerts * 3) : null;
    const colArr = hasAllColors ? new Float32Array(totalVerts * 3) : null;
    const uvArr = hasAllUvs ? new Float32Array(totalVerts * 2) : null;

    let vOff = 0;
    for (let i = 0; i < expanded.length; i++) {
      const g = expanded[i];
      const pos = g.getAttribute("position");
      const n = pos.count;
      for (let j = 0; j < n; j++) {
        const o3 = (vOff + j) * 3;
        posArr[o3] = pos.getX(j);
        posArr[o3 + 1] = pos.getY(j);
        posArr[o3 + 2] = pos.getZ(j);
      }
      if (normArr) {
        const norm = g.getAttribute("normal");
        for (let j = 0; j < n; j++) {
          const o3 = (vOff + j) * 3;
          normArr[o3] = norm.getX(j);
          normArr[o3 + 1] = norm.getY(j);
          normArr[o3 + 2] = norm.getZ(j);
        }
      }
      if (colArr) {
        const col = g.getAttribute("color");
        for (let j = 0; j < n; j++) {
          const o3 = (vOff + j) * 3;
          colArr[o3] = col.getX(j);
          colArr[o3 + 1] = col.getY(j);
          colArr[o3 + 2] = col.getZ(j);
        }
      }
      if (uvArr) {
        const uv = g.getAttribute("uv");
        for (let j = 0; j < n; j++) {
          const o2 = (vOff + j) * 2;
          uvArr[o2] = uv.getX(j);
          uvArr[o2 + 1] = uv.getY(j);
        }
      }
      vOff += n;
    }

    const merged = new T.BufferGeometry();
    merged.setAttribute("position", new T.BufferAttribute(posArr, 3));
    if (normArr) merged.setAttribute("normal", new T.BufferAttribute(normArr, 3));
    else merged.computeVertexNormals();
    if (colArr) merged.setAttribute("color", new T.BufferAttribute(colArr, 3));
    if (uvArr) merged.setAttribute("uv", new T.BufferAttribute(uvArr, 2));
    if (typeof merged.computeBoundingSphere === "function") merged.computeBoundingSphere();
    return merged;
  }

  function createMerger(opts) {
    const T = getTHREE();
    if (!T) {
      throw new Error("PropKit.createMerger requires window.THREE (WebGL2)");
    }
    const options = opts || {};
    const cellSize = typeof options.cellSize === "number" && options.cellSize > 0 ? options.cellSize : 0;
    const buckets = new Map();
    let inputParts = 0;

    function resolveBucketKey(x, z, tag) {
      const prefix = tag || "default";
      if (!cellSize) return prefix;
      const cx = Math.floor(x / cellSize);
      const cz = Math.floor(z / cellSize);
      return prefix + ":" + cx + ":" + cz;
    }

    function add(geo, xform, colorHex, bucketTag) {
      if (!geo) return;
      let g = toNonIndexed(geo).clone();
      let tx = 0, tz = 0;
      if (xform) {
        if (typeof xform.isMatrix4 === "boolean" && xform.isMatrix4) {
          g.applyMatrix4(xform);
          if (xform.elements) { tx = xform.elements[12] || 0; tz = xform.elements[14] || 0; }
        } else {
          if (typeof xform.sx === "number" || typeof xform.sy === "number" || typeof xform.sz === "number") {
            g.scale(
              typeof xform.sx === "number" ? xform.sx : 1,
              typeof xform.sy === "number" ? xform.sy : 1,
              typeof xform.sz === "number" ? xform.sz : 1
            );
          }
          if (xform.rx) g.rotateX(xform.rx);
          if (xform.ry) g.rotateY(xform.ry);
          if (xform.rz) g.rotateZ(xform.rz);
          tx = xform.x || 0;
          tz = xform.z || 0;
          if (tx || xform.y || tz) g.translate(tx, xform.y || 0, tz);
        }
      }
      if (!g.getAttribute("normal") && typeof g.computeVertexNormals === "function") {
        g.computeVertexNormals();
      }
      if (colorHex != null) {
        paintVertexColor(g, colorHex, options.colorOpts);
      } else if (!g.getAttribute("color")) {
        paintVertexColor(g, PALETTE.stoneCream, { gradient: false });
      }
      const key = resolveBucketKey(tx, tz, bucketTag);
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(g);
      inputParts++;
    }

    function build(materialFactory) {
      const meshes = [];
      let totalVerts = 0;
      for (const [key, list] of buckets.entries()) {
        const merged = mergeGeometries(list);
        if (!merged) continue;
        const pos = merged.getAttribute("position");
        totalVerts += pos ? pos.count : 0;
        const mat = typeof materialFactory === "function"
          ? materialFactory(key)
          : new T.MeshStandardMaterial({
              vertexColors: true,
              roughness: 0.72,
              metalness: 0.04
            });
        const mesh = new T.Mesh(merged, mat);
        mesh.name = "prop-merged-" + key;
        mesh.castShadow = !!options.castShadow;
        mesh.receiveShadow = options.receiveShadow !== false;
        meshes.push(mesh);
      }
      return {
        meshes,
        stats: {
          inputParts,
          buckets: meshes.length,
          totalVerts,
          totalTris: Math.floor(totalVerts / 3)
        }
      };
    }

    function dispose() {
      for (const list of buckets.values()) {
        for (const g of list) {
          if (g && typeof g.dispose === "function") g.dispose();
        }
      }
      buckets.clear();
      inputParts = 0;
    }

    return { add, build, dispose };
  }

  window.PropKit = Object.freeze({
    PALETTE,
    cBox,
    paintVertexColor,
    createLinerGeo,
    createLinerMesh,
    mergeGeometries,
    createMerger
  });
})();
