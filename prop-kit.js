/* Shared WebGL2 stylized prop kit (JOH-38, hardened in JOH-68).
   Provides:
   - PALETTE: warm storybook wood, stone, brass, and #2c2219 recessed liner colors
   - cBox(w, h, d, bevel): 45-degree beveled box geometry with thickness-scaled bevel & dimension validation
   - paintVertexColor(geo, hex, opts): vertex-color tinting with optional vertical warmth gradient
   - boxProjectUV(geo, scale): tri-planar box-projected UV generator so merged chamfered parts keep CanvasTexture maps
   - createLinerGeo(w, h, d, opts) / createLinerMesh(w, h, d, opts): #2c2219 recessed alcove backing with polygonOffset & inset
   - mergeGeometries(geos): standalone BufferGeometry merger (fills missing vertex colors with white, safe empty-input guards)
   - createMerger(opts): spatial-cell static prop bucketer with negative-det winding flip, Object3D matrixWorld support,
     InstancedMesh skip/warn, materialFactory validation, and clean dispose()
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

  function warn(msg) {
    if (typeof console !== "undefined" && typeof console.warn === "function") {
      console.warn("[PropKit] " + msg);
    }
  }

  function assertPositiveDim(val, name, fnName) {
    if (typeof val !== "number" || !isFinite(val) || val <= 0) {
      throw new RangeError("PropKit." + fnName + ": invalid " + name + " (" + String(val) + "); expected finite positive number");
    }
    return val;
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
    const minDim = Math.min(w, h, d);
    const defaultBevel = Math.max(0.002, Math.min(0.012, 0.15 * minDim));
    const maxBevel = Math.max(0.002, minDim * 0.24);
    if (bevel === undefined || bevel === null) {
      return Math.min(defaultBevel, maxBevel);
    }
    if (typeof bevel !== "number" || !isFinite(bevel) || bevel < 0) {
      throw new RangeError("PropKit.cBox: invalid bevel (" + String(bevel) + "); expected finite non-negative number");
    }
    return Math.max(0.002, Math.min(bevel, maxBevel));
  }

  function cBox(w, h, d, bevel) {
    const T = getTHREE();
    if (!T) {
      throw new Error("PropKit.cBox requires window.THREE (WebGL2)");
    }
    assertPositiveDim(w, "width", "cBox");
    assertPositiveDim(h, "height", "cBox");
    assertPositiveDim(d, "depth", "cBox");
    const b = clampBevel(w, h, d, bevel);
    if (T.Shape && T.ExtrudeGeometry) {
      const hw = Math.max(0.001, w * 0.5 - b);
      const hh = Math.max(0.001, h * 0.5 - b);
      const s = new T.Shape();
      s.moveTo(-hw, -hh);
      s.lineTo(hw, -hh);
      s.lineTo(hw, hh);
      s.lineTo(-hw, hh);
      s.closePath();
      const geo = new T.ExtrudeGeometry(s, {
        depth: Math.max(0.002, d - b * 2),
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
    if (!geo || typeof geo.getAttribute !== "function") return geo;
    const pos = geo.getAttribute("position");
    if (!pos || pos.count === 0) return geo;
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

  /* Box-projected UV generator for merged/chamfered BufferGeometries so
     wood/stone CanvasTexture maps are never stripped (lesson from JOH-33 R1). */
  function boxProjectUV(geo, scale) {
    const T = getTHREE();
    if (!T || !T.BufferAttribute) {
      throw new Error("PropKit.boxProjectUV requires THREE.BufferAttribute");
    }
    if (!geo || typeof geo.getAttribute !== "function") return geo;
    const pos = geo.getAttribute("position");
    if (!pos || pos.count === 0) return geo;
    if (!geo.getAttribute("normal") && typeof geo.computeVertexNormals === "function") {
      geo.computeVertexNormals();
    }
    const norm = geo.getAttribute("normal");
    const s = typeof scale === "number" && isFinite(scale) && scale > 0 ? scale : 1;
    const uvs = new Float32Array(pos.count * 2);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const ax = norm ? Math.abs(norm.getX(i)) : 0;
      const ay = norm ? Math.abs(norm.getY(i)) : 0;
      const az = norm ? Math.abs(norm.getZ(i)) : 1;
      let u, v;
      if (ax >= ay && ax >= az) {
        u = z * s;
        v = y * s;
      } else if (ay >= ax && ay >= az) {
        u = x * s;
        v = z * s;
      } else {
        u = x * s;
        v = y * s;
      }
      uvs[i * 2] = u;
      uvs[i * 2 + 1] = v;
    }
    geo.setAttribute("uv", new T.BufferAttribute(uvs, 2));
    return geo;
  }

  function createLinerGeo(w, h, d, opts) {
    const T = getTHREE();
    if (!T) {
      throw new Error("PropKit.createLinerGeo requires window.THREE (WebGL2)");
    }
    assertPositiveDim(w, "width", "createLinerGeo");
    assertPositiveDim(h, "height", "createLinerGeo");
    const options = opts || {};
    const inset = typeof options.inset === "number" && isFinite(options.inset) && options.inset >= 0
      ? options.inset
      : 0.002;
    const depth = d === undefined || d === null
      ? 0.08
      : assertPositiveDim(d, "depth", "createLinerGeo");
    const lw = Math.max(0.002, w - inset * 2);
    const lh = Math.max(0.002, h - inset * 2);
    const geo = new T.BoxGeometry(lw, lh, depth);
    paintVertexColor(geo, PALETTE.linerDark, { gradient: false });
    geo.userData = Object.assign({}, geo.userData, {
      propKit: "liner",
      color: PALETTE.linerDark,
      inset: inset
    });
    return geo;
  }

  function createLinerMesh(w, h, d, opts) {
    const T = getTHREE();
    if (!T) {
      throw new Error("PropKit.createLinerMesh requires window.THREE (WebGL2)");
    }
    const options = opts || {};
    const geo = createLinerGeo(w, h, d, options);
    if (options.material && Array.isArray(options.material)) {
      geo.dispose();
      throw new TypeError("PropKit.createLinerMesh: material arrays are not supported");
    }
    let mat;
    if (options.material) {
      if (options.material.polygonOffset !== true) {
        mat = typeof options.material.clone === "function"
          ? options.material.clone()
          : Object.assign({}, options.material);
        mat.polygonOffset = true;
        mat.polygonOffsetFactor = 1;
        mat.polygonOffsetUnits = 1;
      } else {
        mat = options.material;
      }
    } else {
      mat = new T.MeshLambertMaterial({
        color: PALETTE.linerDark,
        vertexColors: false,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1
      });
    }
    const mesh = new T.Mesh(geo, mat);
    mesh.name = options.name || "prop-liner";
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    return mesh;
  }

  function toNonIndexed(geo) {
    return geo.index && typeof geo.toNonIndexed === "function" ? geo.toNonIndexed() : geo;
  }

  function flipWindingAndNormals(geo) {
    const pos = geo.getAttribute("position");
    if (!pos || pos.count < 3) return geo;
    const attrs = ["position", "normal", "color", "uv"];
    const present = attrs.map((name) => geo.getAttribute(name)).filter(Boolean);
    for (let i = 0; i + 2 < pos.count; i += 3) {
      for (let a = 0; a < present.length; a++) {
        const attr = present[a];
        const i1 = i + 1;
        const i2 = i + 2;
        const itemSize = attr.itemSize;
        for (let c = 0; c < itemSize; c++) {
          const v1 = attr.array[i1 * itemSize + c];
          attr.array[i1 * itemSize + c] = attr.array[i2 * itemSize + c];
          attr.array[i2 * itemSize + c] = v1;
        }
        attr.needsUpdate = true;
      }
    }
    if (typeof geo.computeVertexNormals === "function") {
      geo.computeVertexNormals();
    }
    return geo;
  }

  function isZeroAreaTri(pos, i) {
    const x0 = pos.getX(i), y0 = pos.getY(i), z0 = pos.getZ(i);
    const ax = pos.getX(i + 1) - x0, ay = pos.getY(i + 1) - y0, az = pos.getZ(i + 1) - z0;
    const bx = pos.getX(i + 2) - x0, by = pos.getY(i + 2) - y0, bz = pos.getZ(i + 2) - z0;
    const cx = ay * bz - az * by;
    const cy = az * bx - ax * bz;
    const cz = ax * by - ay * bx;
    return (cx * cx + cy * cy + cz * cz) <= 1e-18;
  }

  function matrixDeterminant(xform) {
    if (!xform) return 1;
    if (typeof xform.determinant === "function") {
      return xform.determinant();
    }
    const sx = typeof xform.sx === "number" ? xform.sx : 1;
    const sy = typeof xform.sy === "number" ? xform.sy : 1;
    const sz = typeof xform.sz === "number" ? xform.sz : 1;
    return sx * sy * sz;
  }

  function mergeGeometries(geos) {
    const T = getTHREE();
    if (!T || !T.BufferGeometry || !T.BufferAttribute) {
      throw new Error("PropKit.mergeGeometries requires THREE.BufferGeometry");
    }
    if (!Array.isArray(geos) || geos.length === 0) {
      warn("mergeGeometries called with empty input; returning null");
      return null;
    }

    const expanded = [];
    let totalVerts = 0;
    let hasAllNormals = true;
    let hasAnyColors = false;
    let hasAllUvs = true;

    for (let i = 0; i < geos.length; i++) {
      const src = geos[i];
      if (!src || typeof src.getAttribute !== "function") continue;
      if (src.isInstancedMesh) {
        warn("mergeGeometries skipping InstancedMesh input");
        continue;
      }
      const g = toNonIndexed(src);
      const pos = g.getAttribute("position");
      if (!pos || pos.count === 0) continue;
      if (!g.getAttribute("normal")) hasAllNormals = false;
      if (g.getAttribute("color")) hasAnyColors = true;
      if (!g.getAttribute("uv")) hasAllUvs = false;
      expanded.push(g);
      totalVerts += pos.count;
    }

    if (expanded.length === 0 || totalVerts === 0) {
      warn("mergeGeometries found no non-empty geometries; returning null");
      return null;
    }

    const posArr = new Float32Array(totalVerts * 3);
    const normArr = hasAllNormals ? new Float32Array(totalVerts * 3) : null;
    const colArr = hasAnyColors ? new Float32Array(totalVerts * 3) : null;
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
        if (col) {
          for (let j = 0; j < n; j++) {
            const o3 = (vOff + j) * 3;
            colArr[o3] = col.getX(j);
            colArr[o3 + 1] = col.getY(j);
            colArr[o3 + 2] = col.getZ(j);
          }
        } else {
          // Fill missing vertex colors with white so partial color merges preserve vertexColors.
          for (let j = 0; j < n; j++) {
            const o3 = (vOff + j) * 3;
            colArr[o3] = 1;
            colArr[o3 + 1] = 1;
            colArr[o3 + 2] = 1;
          }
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
    const builtRefs = [];
    const sharedMats = new Set();
    let inputParts = 0;
    let skippedZeroArea = 0;

    function resolveBucketKey(x, z, tag) {
      const prefix = tag || "default";
      if (!cellSize) return prefix;
      const cx = Math.floor(x / cellSize);
      const cz = Math.floor(z / cellSize);
      return prefix + ":" + cx + ":" + cz;
    }

    function add(geo, xform, colorHex, bucketTag) {
      if (!geo) return;
      if (geo.isInstancedMesh) {
        warn("createMerger.add skipping InstancedMesh input");
        return;
      }
      const srcGeo = geo.isMesh && geo.geometry ? geo.geometry : geo;
      if (!srcGeo || typeof srcGeo.getAttribute !== "function") return;

      const raw = toNonIndexed(srcGeo);
      const rawPos = raw.getAttribute("position");
      if (!rawPos || rawPos.count === 0) return;

      // Guard degenerate zero-area triangles from polluting normals or bbox.
      let g = raw.clone();
      let zeroCount = 0;
      for (let i = 0; i + 2 < rawPos.count; i += 3) {
        if (isZeroAreaTri(rawPos, i)) zeroCount++;
      }
      if (zeroCount > 0) {
        skippedZeroArea += zeroCount;
        const keep = rawPos.count - zeroCount * 3;
        if (keep <= 0) {
          g.dispose();
          return;
        }
        const pOut = new Float32Array(keep * 3);
        const nAttr = raw.getAttribute("normal");
        const cAttr = raw.getAttribute("color");
        const uAttr = raw.getAttribute("uv");
        const nOut = nAttr ? new Float32Array(keep * 3) : null;
        const cOut = cAttr ? new Float32Array(keep * 3) : null;
        const uOut = uAttr ? new Float32Array(keep * 2) : null;
        let wIdx = 0;
        for (let i = 0; i + 2 < rawPos.count; i += 3) {
          if (isZeroAreaTri(rawPos, i)) continue;
          for (let k = 0; k < 3; k++) {
            const sIdx = i + k;
            pOut[wIdx * 3] = rawPos.getX(sIdx);
            pOut[wIdx * 3 + 1] = rawPos.getY(sIdx);
            pOut[wIdx * 3 + 2] = rawPos.getZ(sIdx);
            if (nOut) {
              nOut[wIdx * 3] = nAttr.getX(sIdx);
              nOut[wIdx * 3 + 1] = nAttr.getY(sIdx);
              nOut[wIdx * 3 + 2] = nAttr.getZ(sIdx);
            }
            if (cOut) {
              cOut[wIdx * 3] = cAttr.getX(sIdx);
              cOut[wIdx * 3 + 1] = cAttr.getY(sIdx);
              cOut[wIdx * 3 + 2] = cAttr.getZ(sIdx);
            }
            if (uOut) {
              uOut[wIdx * 2] = uAttr.getX(sIdx);
              uOut[wIdx * 2 + 1] = uAttr.getY(sIdx);
            }
            wIdx++;
          }
        }
        g.dispose();
        g = new T.BufferGeometry();
        g.setAttribute("position", new T.BufferAttribute(pOut, 3));
        if (nOut) g.setAttribute("normal", new T.BufferAttribute(nOut, 3));
        if (cOut) g.setAttribute("color", new T.BufferAttribute(cOut, 3));
        if (uOut) g.setAttribute("uv", new T.BufferAttribute(uOut, 2));
      }

      let tx = 0, tz = 0;
      let det = 1;

      if (xform) {
        if (xform.isInstancedMesh) {
          g.dispose();
          warn("createMerger.add skipping InstancedMesh transform input");
          return;
        }
        if (xform.isObject3D) {
          if (typeof xform.updateWorldMatrix === "function") {
            xform.updateWorldMatrix(true, false);
          }
          const mw = xform.matrixWorld;
          det = matrixDeterminant(mw);
          g.applyMatrix4(mw);
          if (mw && mw.elements) {
            tx = mw.elements[12] || 0;
            tz = mw.elements[14] || 0;
          }
        } else if (typeof xform.isMatrix4 === "boolean" && xform.isMatrix4) {
          det = matrixDeterminant(xform);
          g.applyMatrix4(xform);
          if (xform.elements) {
            tx = xform.elements[12] || 0;
            tz = xform.elements[14] || 0;
          }
        } else {
          if (typeof xform.sx === "number" || typeof xform.sy === "number" || typeof xform.sz === "number") {
            const sx = typeof xform.sx === "number" ? xform.sx : 1;
            const sy = typeof xform.sy === "number" ? xform.sy : 1;
            const sz = typeof xform.sz === "number" ? xform.sz : 1;
            det = sx * sy * sz;
            g.scale(sx, sy, sz);
          }
          if (xform.rx) g.rotateX(xform.rx);
          if (xform.ry) g.rotateY(xform.ry);
          if (xform.rz) g.rotateZ(xform.rz);
          tx = xform.x || 0;
          tz = xform.z || 0;
          if (tx || xform.y || tz) g.translate(tx, xform.y || 0, tz);
        }
      }

      if (det < 0) {
        flipWindingAndNormals(g);
      } else if (!g.getAttribute("normal") && typeof g.computeVertexNormals === "function") {
        g.computeVertexNormals();
      }

      if (options.boxUVScale) {
        boxProjectUV(g, options.boxUVScale);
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
      if (materialFactory !== undefined && typeof materialFactory !== "function") {
        throw new TypeError("PropKit.createMerger.build: materialFactory must be a function when provided");
      }
      if (inputParts === 0 || buckets.size === 0) {
        warn("createMerger.build called with no parts; returning empty result");
        return {
          meshes: [],
          stats: {
            inputParts: 0,
            buckets: 0,
            totalVerts: 0,
            totalTris: 0,
            skippedZeroArea: skippedZeroArea
          }
        };
      }
      const meshes = [];
      let totalVerts = 0;
      for (const [key, list] of buckets.entries()) {
        const merged = mergeGeometries(list);
        if (!merged) continue;
        const pos = merged.getAttribute("position");
        totalVerts += pos ? pos.count : 0;
        let mat;
        try {
          mat = typeof materialFactory === "function"
            ? materialFactory(key)
            : new T.MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.72,
                metalness: 0.04
              });
        } catch (err) {
          merged.dispose();
          for (const prev of meshes) {
            if (prev.geometry && typeof prev.geometry.dispose === "function") prev.geometry.dispose();
            if (prev.material && typeof prev.material.dispose === "function") prev.material.dispose();
          }
          meshes.length = 0;
          throw err;
        }
        if (!mat || Array.isArray(mat)) {
          merged.dispose();
          for (const prev of meshes) {
            if (prev.geometry && typeof prev.geometry.dispose === "function") prev.geometry.dispose();
            if (prev.material && typeof prev.material.dispose === "function") prev.material.dispose();
          }
          meshes.length = 0;
          throw new TypeError("PropKit.createMerger.build: materialFactory must return a single Material (arrays rejected)");
        }
        if (mat && mat.userData && mat.userData.propKitShared) sharedMats.add(mat);
        const mesh = new T.Mesh(merged, mat);
        mesh.name = "prop-merged-" + key;
        mesh.castShadow = !!options.castShadow;
        mesh.receiveShadow = options.receiveShadow !== false;
        meshes.push(mesh);
      }
      for (const mesh of meshes) builtRefs.push(mesh);
      return {
        meshes,
        stats: {
          inputParts,
          buckets: meshes.length,
          totalVerts,
          totalTris: Math.floor(totalVerts / 3),
          skippedZeroArea
        }
      };
    }

    function getState() {
      return {
        inputParts,
        buckets: buckets.size,
        builtRefs: builtRefs.length,
        skippedZeroArea
      };
    }

    function dispose(disposeBuilt) {
      for (const list of buckets.values()) {
        for (const g of list) {
          if (g && typeof g.dispose === "function") g.dispose();
        }
      }
      buckets.clear();
      if (disposeBuilt) {
        for (const m of builtRefs) {
          if (m.geometry && typeof m.geometry.dispose === "function") m.geometry.dispose();
          if (m.material && !sharedMats.has(m.material) && typeof m.material.dispose === "function") {
            m.material.dispose();
          }
        }
        sharedMats.clear();
      }
      builtRefs.length = 0;
      inputParts = 0;
      skippedZeroArea = 0;
    }

    return { add, build, dispose, getState };
  }

  window.PropKit = Object.freeze({
    PALETTE,
    cBox,
    paintVertexColor,
    boxProjectUV,
    createLinerGeo,
    createLinerMesh,
    mergeGeometries,
    createMerger
  });
})();
