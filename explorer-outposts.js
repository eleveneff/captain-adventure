/* Captain Adventure — Explorer Outposts
   Two chamfered low-poly WebGL2 quiz locations on Home Island:
   1. Cartographer's Lookout (Geography) at (16.63, 0, -6.89)
   2. Explorer's Chronicle Post (History) at (-16.63, 0, 6.89)
   Both support repeatable coin earning, non-repeating deck rotation,
   and a Geography + History mixed bonus round. */
(function () {
  "use strict";

  const OUTPOSTS = Object.freeze({
    cartographer: Object.freeze({
      id: "cartographer",
      actId: "outpost:cartographer",
      bankId: "geography",
      name: "Cartographer's Lookout",
      subject: "Geography",
      emoji: "\u{1F9ED}",
      color: "#1e88e5",
      pos: Object.freeze({ x: 16.63, z: -6.89 }),
      spot: Object.freeze({ x: 13.40, z: -5.55 }),
      rotY: -Math.PI * 0.375,
      blurb: "States, capitals, rivers, Great Lakes, borders, latitude, longitude & time zones.",
      radius: 2.3,
    }),
    chronicle: Object.freeze({
      id: "chronicle",
      actId: "outpost:chronicle",
      bankId: "history",
      name: "Explorer's Chronicle Post",
      subject: "History",
      emoji: "\u{1F4DC}",
      color: "#d97706",
      pos: Object.freeze({ x: -16.63, z: 6.89 }),
      spot: Object.freeze({ x: -13.40, z: 5.55 }),
      rotY: Math.PI * 0.625,
      blurb: "Colonial era, Constitution, Lewis & Clark, railroads, inventors, Ellis Island & landmarks.",
      radius: 2.3,
    }),
  });

  const PAY_FIRST_TRY = 10;
  const PAY_SECOND_TRY = 4;
  const BONUS_FIRST_SET = 20;
  const BONUS_REPEAT_SET = 10;
  const ROUND_SIZE = 5;
  const MIXED_SIZE = 6;
  const SPOT_DIST = 3.1;

  function calcRoundPayout(opts) {
    const firstRound = !!(opts && opts.firstRound);
    const questionCoins = Number.isFinite(Number(opts && opts.questionCoins)) ? Math.max(0, Math.floor(Number(opts.questionCoins))) : 0;
    const bonus = firstRound ? BONUS_FIRST_SET : BONUS_REPEAT_SET;
    return { questionCoins, bonus, total: questionCoins + bonus, firstRound };
  }

  function cubicPt(p0, p1, p2, p3, t) {
    const u = 1 - t;
    return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
  }

  function routeCoords(outpostId, compact) {
    const cfg = OUTPOSTS[outpostId] || OUTPOSTS.cartographer;
    const isGeo = cfg.id === "cartographer";
    return {
      cfg,
      isGeo,
      h: compact ? 58 : 88,
      sx: isGeo ? 156 : 164,
      sy: compact ? 42 : 64,
      tx: isGeo ? 268 : 54,
      ty: compact ? 18 : 26,
      cx1: isGeo ? 198 : 122,
      cy1: compact ? 46 : 70,
      cx2: isGeo ? 228 : 92,
      cy2: compact ? 14 : 20,
      labelStart: "Harbor Dock",
      labelEnd: isGeo ? "Lookout" : "Chronicle",
    };
  }

  function routeAriaLabel(cfg, labelStart, progress, cur, total) {
    const isWelcome = !progress || progress.context === "welcome" || !Number.isFinite(Number(progress.current));
    if (isWelcome) {
      const doneRounds = progress && Number.isFinite(Number(progress.completedRounds)) ? Math.max(0, Math.floor(Number(progress.completedRounds))) : 0;
      if (doneRounds > 0) {
        return `Animated route map from ${labelStart} to ${esc(cfg.name)} (${doneRounds} ${doneRounds === 1 ? "round" : "rounds"} completed)`;
      }
      return `Animated route map from ${labelStart} to ${esc(cfg.name)}`;
    }
    if (cur >= total) {
      const coins = progress && Number.isFinite(Number(progress.coinsEarned)) ? Math.max(0, Math.floor(Number(progress.coinsEarned))) : 0;
      return `Animated route map from ${labelStart} to ${esc(cfg.name)} (${cur} of ${total} complete — Arrived!${coins > 0 ? " +" + coins + " coins" : ""})`;
    }
    return `Animated route map from ${labelStart} to ${esc(cfg.name)} (${cur} of ${total} complete)`;
  }

  function dotSubjectColor(cfg, subjects, idx) {
    if (Array.isArray(subjects) && subjects[idx]) {
      if (subjects[idx] === "geography") return OUTPOSTS.cartographer.color;
      if (subjects[idx] === "history") return OUTPOSTS.chronicle.color;
    }
    return cfg.color;
  }

  function outpostRouteMapSvg(outpostId, compact, progress) {
    const rc = routeCoords(outpostId, compact);
    const { cfg, isGeo, h, sx, sy, tx, ty, cx1, cy1, cx2, cy2, labelStart, labelEnd } = rc;
    const vb = compact ? "0 0 320 58" : "0 0 320 88";
    const d = `M ${sx} ${sy} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${tx} ${ty}`;
    const routeLen = 150;
    const bg = isGeo ? "#e3f2fd" : "#fef3c7";
    const grid = isGeo ? "#bbdefb" : "#fde68a";
    const total = Math.max(1, Math.min(8, Math.floor((progress && Number.isFinite(Number(progress.total))) ? Number(progress.total) : ROUND_SIZE)));
    const cur = Math.max(0, Math.min(total, Math.floor((progress && Number.isFinite(Number(progress.current))) ? Number(progress.current) : 0)));
    const hasPrev = progress && Number.isFinite(Number(progress.prevCurrent));
    const prevCur = hasPrev ? Math.max(0, Math.min(total, Math.floor(Number(progress.prevCurrent)))) : cur;
    const subjects = progress && Array.isArray(progress.subjects) ? progress.subjects : null;
    const targetT = total > 0 ? Math.min(1, cur / total) : 0;
    const mx = cubicPt(sx, cx1, cx2, tx, targetT).toFixed(1);
    const my = cubicPt(sy, cy1, cy2, ty, targetT).toFixed(1);
    const prevT = total > 0 ? Math.min(1, prevCur / total) : 0;
    const pmx = cubicPt(sx, cx1, cx2, tx, prevT).toFixed(1);
    const pmy = cubicPt(sy, cy1, cy2, ty, prevT).toFixed(1);
    const targetTransform = `translate(${mx},${my})`;
    const initialTransform = prevCur !== cur ? `translate(${pmx},${pmy})` : targetTransform;
    let dots = "";
    for (let i = 0; i < total; i++) {
      const t = total === 1 ? 0.5 : (i + 1) / (total + 1);
      const dx = cubicPt(sx, cx1, cx2, tx, t).toFixed(1);
      const dy = cubicPt(sy, cy1, cy2, ty, t).toFixed(1);
      const done = i < cur;
      const active = i === cur && cur < total;
      const subjCol = dotSubjectColor(cfg, subjects, i);
      const fill = done ? subjCol : (active ? "#fff" : "#e2e8f0");
      const stroke = done || active ? subjCol : "#94a3b8";
      const subjAttr = subjects && subjects[i] ? ` data-subject="${esc(subjects[i])}"` : "";
      dots += `<circle class="eo-step-dot${done ? " is-done" : (active ? " is-active" : "")}"${subjAttr} cx="${dx}" cy="${dy}" r="${active ? 3.8 : 2.9}" fill="${fill}" stroke="${stroke}" stroke-width="${active ? 2 : 1.2}"/>`;
    }
    const markerGlyph = isGeo
      ? `<g class="eo-marker-glyph"><polygon points="-5,2 5,2 3,5 -3,5" fill="#1d2b3a"/><polygon points="0,-5 4.5,1.5 -1,1.5" fill="${cfg.color}" stroke="#fff" stroke-width="0.6"/></g>`
      : `<g class="eo-marker-glyph"><circle r="5.2" fill="#fff" stroke="${cfg.color}" stroke-width="1.8"/><polygon points="0,-3.6 2.1,0 0,3.6 -2.1,0" fill="${cfg.color}"/></g>`;
    const arrived = !!(progress && (progress.arrived || (Number.isFinite(Number(progress.current)) && cur >= total)));
    const coins = progress && Number.isFinite(Number(progress.coinsEarned)) ? Math.max(0, Math.floor(Number(progress.coinsEarned))) : 0;
    const badgeX = isGeo ? 78 : 242;
    const badgeY = compact ? 18 : 24;
    const arrivalBadge = arrived
      ? `<g class="eo-arrived-badge${(typeof window !== "undefined" && (window.__videoPause || window.CAReduceMotion || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches))) ? " is-paused" : " is-pop"}" data-popped="1" transform="translate(${badgeX},${badgeY})">` +
          `<rect x="-46" y="-11" width="92" height="22" rx="11" fill="#1b5e20"/>` +
          `<text x="0" y="3.5" text-anchor="middle" font-size="9.5" font-weight="800" fill="#fff">Arrived!${coins > 0 ? " +" + coins : ""}</text>` +
        `</g>`
      : "";
    const aria = routeAriaLabel(cfg, labelStart, progress, cur, total);
    return (
      `<svg class="eo-route-map" data-outpost="${esc(cfg.id)}" data-compact="${compact ? "1" : "0"}" data-total="${total}" viewBox="${vb}" width="100%" height="${h}" role="img" aria-label="${aria}" style="display:block;border-radius:10px;background:${bg};margin:${compact ? "0 0 8px" : "0 0 10px"}">` +
        `<path d="M0 ${compact ? 29 : 44} H320 M80 0 V${h} M160 0 V${h} M240 0 V${h}" stroke="${grid}" stroke-width="1" stroke-dasharray="3 4" fill="none"/>` +
        `<path class="eo-route-base" d="${d}" pathLength="${routeLen}" fill="none" stroke="${grid}" stroke-width="3.5" stroke-linecap="round"/>` +
        `<path class="eo-route-line" d="${d}" pathLength="${routeLen}" fill="none" stroke="${cfg.color}" stroke-width="3.2" stroke-linecap="round" style="--eo-len:${routeLen};stroke-dasharray:${routeLen};stroke-dashoffset:${routeLen}"/>` +
        dots +
        `<circle cx="${sx}" cy="${sy}" r="4.5" fill="#1d2b3a"/>` +
        `<text x="${sx}" y="${sy + (compact ? 12 : 14)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#334155">${labelStart}</text>` +
        `<circle class="eo-beacon" cx="${tx}" cy="${ty}" r="7" fill="none" stroke="${cfg.color}" stroke-width="2" opacity="0.65"/>` +
        `<circle cx="${tx}" cy="${ty}" r="4.5" fill="${cfg.color}"/>` +
        `<text x="${tx}" y="${ty + (compact ? 16 : 16)}" text-anchor="middle" font-size="${compact ? "11" : "10"}" font-weight="800" fill="#1d2b3a">${labelEnd}</text>` +
        arrivalBadge +
        `<g class="eo-marker" data-step="${cur}" data-prev-step="${prevCur}" data-total="${total}" data-target-transform="${targetTransform}" transform="${initialTransform}">${markerGlyph}</g>` +
      `</svg>`
    );
  }

  function updateRouteMapSvg(container, outpostId, compact, progress) {
    if (!container || typeof container.querySelector !== "function") return false;
    const svg = container.querySelector(".eo-route-map");
    if (!svg) return false;
    const svgCompactAttr = typeof svg.getAttribute === "function" ? svg.getAttribute("data-compact") : null;
    const useCompact = svgCompactAttr === "1" ? true : (svgCompactAttr === "0" ? false : !!compact);
    const rc = routeCoords(outpostId, useCompact);
    const { cfg, isGeo, sx, sy, tx, ty, cx1, cy1, cx2, cy2, labelStart } = rc;
    const total = Math.max(1, Math.min(8, Math.floor((progress && Number.isFinite(Number(progress.total))) ? Number(progress.total) : ROUND_SIZE)));
    const cur = Math.max(0, Math.min(total, Math.floor((progress && Number.isFinite(Number(progress.current))) ? Number(progress.current) : 0)));
    const subjects = progress && Array.isArray(progress.subjects) ? progress.subjects : null;
    const marker = svg.querySelector(".eo-marker");
    const markerT = total > 0 ? Math.min(1, cur / total) : 0;
    const mx = cubicPt(sx, cx1, cx2, tx, markerT).toFixed(1);
    const my = cubicPt(sy, cy1, cy2, ty, markerT).toFixed(1);
    const targetTransform = `translate(${mx},${my})`;
    if (marker) {
      const prevStep = marker.getAttribute ? marker.getAttribute("data-step") : String(cur);
      marker.setAttribute("data-prev-step", prevStep != null ? prevStep : String(cur));
      marker.setAttribute("data-step", String(cur));
      marker.setAttribute("data-total", String(total));
      marker.setAttribute("data-target-transform", targetTransform);
      marker.setAttribute("transform", targetTransform);
    }
    if (typeof svg.querySelectorAll === "function") {
      const dots = svg.querySelectorAll(".eo-step-dot");
      for (let i = 0; i < dots.length; i++) {
        const dot = dots[i];
        const done = i < cur;
        const active = i === cur && cur < total;
        const subjCol = dotSubjectColor(cfg, subjects, i);
        dot.setAttribute("class", `eo-step-dot${done ? " is-done" : (active ? " is-active" : "")}`);
        dot.setAttribute("r", active ? "3.8" : "2.9");
        dot.setAttribute("fill", done ? subjCol : (active ? "#fff" : "#e2e8f0"));
        dot.setAttribute("stroke", done || active ? subjCol : "#94a3b8");
        dot.setAttribute("stroke-width", active ? "2" : "1.2");
      }
    }
    const arrived = !!(progress && (progress.arrived || (Number.isFinite(Number(progress.current)) && cur >= total)));
    const coins = progress && Number.isFinite(Number(progress.coinsEarned)) ? Math.max(0, Math.floor(Number(progress.coinsEarned))) : 0;
    const badgeLabel = "Arrived!" + (coins > 0 ? " +" + coins : "");
    let badge = typeof svg.querySelector === "function" ? svg.querySelector(".eo-arrived-badge") : null;
    if (arrived) {
      if (badge && typeof badge.querySelector === "function") {
        const txt = badge.querySelector("text");
        if (txt) txt.textContent = badgeLabel;
      } else if (!badge && typeof document !== "undefined" && typeof document.createElementNS === "function" && typeof svg.insertBefore === "function") {
        const NS = "http://www.w3.org/2000/svg";
        const badgeX = isGeo ? 78 : 242;
        const badgeY = useCompact ? 18 : 24;
        badge = document.createElementNS(NS, "g");
        const eoPaused = typeof window !== "undefined" && !!(window.__videoPause || window.CAReduceMotion || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches));
        badge.setAttribute("class", eoPaused ? "eo-arrived-badge is-paused" : "eo-arrived-badge is-pop");
        badge.setAttribute("data-popped", "1");
        badge.setAttribute("transform", `translate(${badgeX},${badgeY})`);
        const rect = document.createElementNS(NS, "rect");
        rect.setAttribute("x", "-46");
        rect.setAttribute("y", "-11");
        rect.setAttribute("width", "92");
        rect.setAttribute("height", "22");
        rect.setAttribute("rx", "11");
        rect.setAttribute("fill", "#1b5e20");
        const txt = document.createElementNS(NS, "text");
        txt.setAttribute("x", "0");
        txt.setAttribute("y", "3.5");
        txt.setAttribute("text-anchor", "middle");
        txt.setAttribute("font-size", "9.5");
        txt.setAttribute("font-weight", "800");
        txt.setAttribute("fill", "#fff");
        txt.textContent = badgeLabel;
        badge.appendChild(rect);
        badge.appendChild(txt);
        svg.insertBefore(badge, marker || null);
      }
    } else if (badge && typeof badge.remove === "function") {
      badge.remove();
    }
    if (typeof svg.setAttribute === "function") {
      svg.setAttribute("data-outpost", cfg.id);
      svg.setAttribute("data-total", String(total));
      svg.setAttribute("aria-label", routeAriaLabel(cfg, labelStart, progress, cur, total));
    }
    return true;
  }

  function glideRouteMarker(container) {
    if (!container || typeof container.querySelector !== "function") return;
    const marker = container.querySelector(".eo-marker");
    if (!marker || typeof marker.getAttribute !== "function") return;
    const target = marker.getAttribute("data-target-transform");
    const current = marker.getAttribute("transform");
    if (!target || target === current) return;
    const paused = typeof window !== "undefined" && !!window.__videoPause;
    const reduced = typeof window !== "undefined" && (!!window.CAReduceMotion || !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches));
    const apply = () => {
      marker.setAttribute("transform", target);
      const badge = container.querySelector(".eo-arrived-badge");
      if (badge && (!badge.getAttribute || badge.getAttribute("data-popped") !== "1")) {
        badge.setAttribute("data-popped", "1");
        if (badge.classList && !paused && !reduced) badge.classList.add("is-pop");
      }
    };
    if (!paused && !reduced && typeof requestAnimationFrame === "function") requestAnimationFrame(apply);
    else apply();
  }

  function ensureMapStyle() {
    if (typeof document === "undefined" || !document.head || (document.getElementById && document.getElementById("eo-route-map-style"))) return;
    const st = document.createElement("style");
    st.id = "eo-route-map-style";
    st.textContent =
      ".eo-route-line{animation:eoDrawRoute 1.15s ease-out forwards}" +
      ".eo-beacon{transform-box:fill-box;transform-origin:center;animation:eoBeaconPulse 1.8s ease-out infinite}" +
      ".eo-marker{transition:transform .45s cubic-bezier(.22,1,.36,1)}" +
      ".eo-marker-glyph{transform-box:fill-box;transform-origin:center;animation:eoMarkerBob 2.2s ease-in-out infinite}" +
      ".eo-arrived-badge{transform-box:fill-box;transform-origin:center}" +
      ".eo-arrived-badge.is-pop{animation:eoBadgePop .48s cubic-bezier(.22,1,.36,1) 1 both}" +
      ".eo-arrived-badge.is-paused{animation:none}" +
      "@keyframes eoDrawRoute{to{stroke-dashoffset:0}}" +
      "@keyframes eoBadgePop{0%{transform:scale(.65);opacity:.2}60%{transform:scale(1.12);opacity:1}100%{transform:scale(1);opacity:1}}" +
      "@keyframes eoBeaconPulse{0%{transform:scale(.8);opacity:.75}100%{transform:scale(2.1);opacity:0}}" +
      "@keyframes eoMarkerBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-1.8px)}}" +
      "@media (prefers-reduced-motion: reduce){.eo-route-line{animation:none;stroke-dashoffset:0}.eo-beacon{animation:none;opacity:.4}.eo-marker{transition:none}.eo-marker-glyph{animation:none}.eo-arrived-badge.is-pop{animation:none}}";
    document.head.appendChild(st);
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
  }

  const CA = typeof window !== "undefined" ? window.CaptainAdventure : null;
  const PK = typeof window !== "undefined" ? window.PropKit : null;
  const EB = typeof window !== "undefined" ? window.ExplorerBanks : null;

  // Expose testable helpers even when loaded headless without Three.js/scene.
  const pureApi = {
    OUTPOSTS,
    PAY_FIRST_TRY,
    PAY_SECOND_TRY,
    BONUS_FIRST_SET,
    BONUS_REPEAT_SET,
    ROUND_SIZE,
    MIXED_SIZE,
    SPOT_DIST,
    calcRoundPayout,
    outpostRouteMapSvg,
    updateRouteMapSvg,
  };

  if (!CA || !CA.scene || !CA.gfxKit || !EB) {
    if (typeof window !== "undefined") window.ExplorerOutposts = pureApi;
    if (typeof module !== "undefined" && module.exports) module.exports = pureApi;
    return;
  }

  const THREE = CA.THREE || (typeof window !== "undefined" ? window.THREE : null);
  const K = CA.gfxKit;
  const scene = CA.scene;
  const obstacles = Array.isArray(CA.obstacles) ? CA.obstacles : [];
  const walkCircles = Array.isArray(CA.walkCircles) ? CA.walkCircles : [];

  const animated = { globe: null, pennant: null, lanternGlow: null, rings: {} };
  let card = null;
  let session = null;

  function groundY(x, z) {
    return typeof CA.groundAt === "function" ? CA.groundAt(x, z) : 0;
  }

  function addColoredPart(merger, geom, colorHex, x, y, z, rx, ry, rz) {
    if (PK && PK.paintVertexColor) {
      PK.paintVertexColor(geom, colorHex);
    } else if (geom.attributes && geom.attributes.position) {
      const c = new THREE.Color(colorHex);
      const count = geom.attributes.position.count;
      const arr = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        arr[i * 3] = c.r;
        arr[i * 3 + 1] = c.g;
        arr[i * 3 + 2] = c.b;
      }
      geom.setAttribute("color", new THREE.BufferAttribute(arr, 3));
    }
    if (rx || ry || rz) {
      const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0));
      geom.applyMatrix4(m);
    }
    if (x || y || z) geom.translate(x || 0, y || 0, z || 0);
    merger.push(geom);
  }

  function makeBox(w, h, d, bevel) {
    if (PK && PK.cBox) return PK.cBox(w, h, d, bevel != null ? bevel : 0.05);
    return new THREE.BoxGeometry(w, h, d);
  }

  function buildMergedMesh(parts, mat) {
    const merged = PK && PK.mergeGeometries
      ? PK.mergeGeometries(parts, false)
      : parts[0];
    if (!merged) return null;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  function makeSignSprite(title, sub, accent) {
    const cv = document.createElement("canvas");
    cv.width = 512;
    cv.height = 148;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "rgba(18, 34, 52, 0.90)";
    ctx.strokeStyle = accent;
    ctx.lineWidth = 8;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(10, 10, 492, 128, 26);
    else ctx.rect(10, 10, 492, 128);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fff8eb";
    ctx.font = "800 34px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(title, 256, 68);
    ctx.fillStyle = "#ffd98a";
    ctx.font = "600 24px system-ui, -apple-system, sans-serif";
    ctx.fillText(sub, 256, 112);
    const tex = new THREE.CanvasTexture(cv);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(4.1, 1.18, 1);
    return sp;
  }

  function makeSpotRing(colorHex) {
    const geom = new THREE.RingGeometry(0.95, 1.28, 20);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(geom, mat);
    ring.rotation.x = -Math.PI / 2;
    return ring;
  }

  const sharedStoneMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.06,
    flatShading: true,
  });

  const sharedMetalMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.68,
    flatShading: true,
  });

  function buildCartographerLookout() {
    const cfg = OUTPOSTS.cartographer;
    const group = new THREE.Group();
    group.name = "outpost-cartographer";
    const y0 = groundY(cfg.pos.x, cfg.pos.z);
    group.position.set(cfg.pos.x, y0, cfg.pos.z);
    group.rotation.y = cfg.rotY;

    // 1. Merged stone/wood deck & pillars (1 draw call)
    const stoneParts = [];
    // Stepped octagonal foundation plinth sunk slightly to prevent floating edges
    addColoredPart(stoneParts, new THREE.CylinderGeometry(2.35, 2.55, 0.55, 8), "#d7cfbe", 0, 0.02, 0);
    addColoredPart(stoneParts, new THREE.CylinderGeometry(1.95, 2.12, 0.28, 8), "#efe6d3", 0, 0.42, 0);
    // Low balustrade corner stone posts (4 cardinal directions)
    const postAngles = [0.785, 2.356, 3.927, 5.498];
    for (let i = 0; i < postAngles.length; i++) {
      const a = postAngles[i];
      const px = Math.cos(a) * 1.68;
      const pz = Math.sin(a) * 1.68;
      addColoredPart(stoneParts, makeBox(0.32, 0.88, 0.32, 0.04), "#c9bfa8", px, 0.92, pz);
      addColoredPart(stoneParts, makeBox(0.42, 0.14, 0.42, 0.03), "#f2ead8", px, 1.40, pz);
    }
    // Central globe pedestal
    addColoredPart(stoneParts, new THREE.CylinderGeometry(0.46, 0.62, 0.95, 8), "#cfc6b4", 0, 1.02, 0);
    addColoredPart(stoneParts, makeBox(0.96, 0.14, 0.96, 0.03), "#f2ead8", 0, 1.54, 0);
    // Distinct stepped sapphire-trimmed cardinal arch finials for long-range silhouette (0 extra draws)
    addColoredPart(stoneParts, makeBox(0.18, 1.35, 0.18, 0.03), "#1e88e5", 0, 3.68, 0);
    addColoredPart(stoneParts, new THREE.OctahedronGeometry(0.24, 0), "#42a5f5", 0, 4.46, 0);
    const stoneMesh = buildMergedMesh(stoneParts, sharedStoneMat);
    if (stoneMesh) group.add(stoneMesh);

    // 2. Merged brass compass rose & meridian ring (1 draw call)
    const brassParts = [];
    // Compass rose star points inlaid on terrace
    for (let i = 0; i < 4; i++) {
      const ang = i * (Math.PI / 2);
      addColoredPart(brassParts, new THREE.ConeGeometry(0.24, 1.45, 4), i === 0 ? "#c94c4c" : "#d4a44a", Math.sin(ang) * 0.78, 0.58, Math.cos(ang) * 0.78, Math.PI / 2, ang, 0);
    }
    // Tilted meridian arch cradling the globe
    addColoredPart(brassParts, new THREE.TorusGeometry(0.92, 0.055, 6, 16), "#e0b34c", 0, 2.55, 0, 0, 0, 0.38);
    addColoredPart(brassParts, new THREE.CylinderGeometry(0.08, 0.11, 0.32, 6), "#c99733", 0, 1.72, 0);
    // Tall outer brass astrolabe ring & spyglass finial for crisp maritime skyline (0 extra draws)
    addColoredPart(brassParts, new THREE.TorusGeometry(1.12, 0.045, 6, 16), "#f5c451", 0, 2.55, 0, Math.PI / 2, 0, 0);
    addColoredPart(brassParts, new THREE.ConeGeometry(0.16, 0.42, 6), "#d4a44a", 0, 3.92, 0);
    const brassMesh = buildMergedMesh(brassParts, sharedMetalMat);
    if (brassMesh) group.add(brassMesh);

    // 3. Spinning stylized low-poly globe (1 draw call)
    const globeGroup = new THREE.Group();
    globeGroup.position.set(0, 2.55, 0);
    globeGroup.rotation.z = 0.28;
    const globeParts = [];
    addColoredPart(globeParts, new THREE.SphereGeometry(0.76, 10, 7), "#2b86c5", 0, 0, 0);
    // Stylized low-poly landmass caps
    addColoredPart(globeParts, new THREE.BoxGeometry(0.38, 0.32, 0.22), "#4ea854", 0.32, 0.22, 0.58, 0.1, 0.5, 0);
    addColoredPart(globeParts, new THREE.BoxGeometry(0.42, 0.28, 0.22), "#5cb85c", -0.26, 0.14, 0.62, -0.1, -0.4, 0.2);
    addColoredPart(globeParts, new THREE.BoxGeometry(0.34, 0.26, 0.22), "#4ea854", 0.08, -0.28, -0.60, 0.2, 0.1, 0);
    addColoredPart(globeParts, new THREE.BoxGeometry(0.45, 0.22, 0.20), "#63b76c", -0.45, -0.08, -0.48, 0, 0.7, 0);
    const globeMesh = buildMergedMesh(globeParts, sharedStoneMat);
    if (globeMesh) globeGroup.add(globeMesh);
    group.add(globeGroup);
    animated.globe = globeGroup;

    // 4. Floating sign (1 draw call)
    const sign = makeSignSprite("\u{1F9ED} Cartographer's Lookout", "Geography · Earn Coins", cfg.color);
    sign.position.set(0, 4.35, 0);
    group.add(sign);

    // 5. Interaction spot ring (1 draw call)
    const ring = makeSpotRing(cfg.color);
    ring.position.set(cfg.spot.x, groundY(cfg.spot.x, cfg.spot.z) + 0.08, cfg.spot.z);
    scene.add(ring);
    animated.rings[cfg.id] = ring;

    scene.add(group);
    obstacles.push({ x: cfg.pos.x, z: cfg.pos.z, r: cfg.radius });
    walkCircles.push({ x: cfg.spot.x, z: cfg.spot.z, r: 2.2 });
    return group;
  }

  function buildChroniclePost() {
    const cfg = OUTPOSTS.chronicle;
    const group = new THREE.Group();
    group.name = "outpost-chronicle";
    const y0 = groundY(cfg.pos.x, cfg.pos.z);
    group.position.set(cfg.pos.x, y0, cfg.pos.z);
    group.rotation.y = cfg.rotY;

    // 1. Merged warm timber deck, posts, counter & display board (1 draw call)
    const woodParts = [];
    // Deck foundation sunk slightly
    addColoredPart(woodParts, makeBox(3.8, 0.48, 2.8, 0.06), "#7a5230", 0, 0.04, 0);
    addColoredPart(woodParts, makeBox(3.4, 0.14, 2.4, 0.04), "#b07d4f", 0, 0.34, 0);
    // Front trading counter
    addColoredPart(woodParts, makeBox(2.8, 0.92, 0.65, 0.05), "#8c5d36", 0, 0.86, 0.65);
    addColoredPart(woodParts, makeBox(3.0, 0.14, 0.82, 0.04), "#d9b382", 0, 1.38, 0.65);
    // 4 corner chamfered timber posts
    const corners = [[-1.45, -0.95], [1.45, -0.95], [-1.45, 0.95], [1.45, 0.95]];
    for (let i = 0; i < corners.length; i++) {
      addColoredPart(woodParts, makeBox(0.24, 2.45, 0.24, 0.03), "#6e4728", corners[i][0], 1.62, corners[i][1]);
    }
    // Back chronicle display board frame + parchment panel
    addColoredPart(woodParts, makeBox(2.4, 1.35, 0.16, 0.04), "#5c3a20", 0, 1.82, -0.86);
    addColoredPart(woodParts, makeBox(2.1, 1.05, 0.08, 0.02), "#f5e6c8", 0, 1.82, -0.76);
    // Distinct twin parchment scroll posts & amber side signboards (0 extra draws)
    addColoredPart(woodParts, new THREE.CylinderGeometry(0.13, 0.13, 1.52, 8), "#f5e6c8", -1.16, 1.82, -0.74);
    addColoredPart(woodParts, new THREE.CylinderGeometry(0.13, 0.13, 1.52, 8), "#f5e6c8", 1.16, 1.82, -0.74);
    addColoredPart(woodParts, makeBox(2.55, 0.22, 0.24, 0.03), "#b45309", 0, 2.58, -0.82);
    const woodMesh = buildMergedMesh(woodParts, sharedStoneMat);
    if (woodMesh) group.add(woodMesh);

    // 2. Merged pitched copper roof, bracket & flagpole (1 draw call)
    const copperParts = [];
    // Two pitched roof halves meeting at ridge
    addColoredPart(copperParts, makeBox(4.1, 0.18, 1.95, 0.04), "#c87241", 0, 3.06, -0.72, 0.36, 0, 0);
    addColoredPart(copperParts, makeBox(4.1, 0.18, 1.95, 0.04), "#b56236", 0, 3.06, 0.72, -0.36, 0, 0);
    // Ridge beam
    addColoredPart(copperParts, makeBox(4.2, 0.18, 0.28, 0.04), "#e09a5e", 0, 3.42, 0);
    // Side lantern arm & cap
    addColoredPart(copperParts, makeBox(0.62, 0.10, 0.10, 0.02), "#5e4632", 1.72, 2.25, 0.85);
    addColoredPart(copperParts, new THREE.ConeGeometry(0.24, 0.22, 6), "#c87241", 1.95, 2.02, 0.85);
    // Pennant pole
    addColoredPart(copperParts, new THREE.CylinderGeometry(0.05, 0.06, 1.35, 6), "#d4a44a", -1.45, 3.55, 0.85);
    // Raised chronicle roof cupola cap & finial for warm pavilion skyline (0 extra draws)
    addColoredPart(copperParts, makeBox(1.15, 0.36, 0.85, 0.04), "#c87241", 0, 3.66, 0);
    addColoredPart(copperParts, new THREE.ConeGeometry(0.48, 0.45, 4), "#e09a5e", 0, 4.02, 0, 0, Math.PI / 4, 0);
    const copperMesh = buildMergedMesh(copperParts, sharedMetalMat);
    if (copperMesh) group.add(copperMesh);

    // 3. Warm emissive lantern core (1 draw call)
    const lantern = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 0),
      new THREE.MeshBasicMaterial({ color: "#ffe082" })
    );
    lantern.position.set(1.95, 1.82, 0.85);
    group.add(lantern);
    animated.lanternGlow = lantern;

    // 4. Fluttering pennant flag (1 draw call)
    const pennant = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.85, 3),
      new THREE.MeshStandardMaterial({ color: "#d94e41", roughness: 0.6, flatShading: true })
    );
    pennant.rotation.z = -Math.PI / 2;
    pennant.position.set(-1.02, 4.02, 0.85);
    group.add(pennant);
    animated.pennant = pennant;

    // 5. Floating sign (1 draw call)
    const sign = makeSignSprite("\u{1F4DC} Explorer's Chronicle Post", "History · Earn Coins", cfg.color);
    sign.position.set(0, 4.65, 0);
    group.add(sign);

    // 6. Interaction spot ring (1 draw call)
    const ring = makeSpotRing(cfg.color);
    ring.position.set(cfg.spot.x, groundY(cfg.spot.x, cfg.spot.z) + 0.08, cfg.spot.z);
    scene.add(ring);
    animated.rings[cfg.id] = ring;

    scene.add(group);
    obstacles.push({ x: cfg.pos.x, z: cfg.pos.z, r: cfg.radius });
    walkCircles.push({ x: cfg.spot.x, z: cfg.spot.z, r: 2.2 });
    return group;
  }

  function ensureCard() {
    if (card) return card;
    card = document.createElement("div");
    card.id = "explorer-outpost-card";
    card.style.cssText = [
      "position:fixed",
      "left:50%",
      "top:50%",
      "transform:translate(-50%,-50%)",
      "z-index:950",
      "width:min(520px,92vw)",
      "max-height:86vh",
      "overflow-y:auto",
      "background:#fffaf0",
      "color:#1d2b3a",
      "border:4px solid #1e88e5",
      "border-radius:18px",
      "padding:18px 20px",
      "box-shadow:0 18px 48px rgba(0,0,0,.35)",
      "font:600 15px/1.45 system-ui,-apple-system,sans-serif",
      "display:none",
    ].join(";");
    ensureMapStyle();
    document.body.appendChild(card);
    return card;
  }

  function getOutpostBag() {
    const s = CA.state();
    if (!s.explorerOutposts || typeof s.explorerOutposts !== "object" || Array.isArray(s.explorerOutposts)) {
      s.explorerOutposts = {};
    }
    return s.explorerOutposts;
  }

  function addCoins(amount) {
    if (!amount || amount <= 0) return;
    const s = CA.state();
    s.score = (Number(s.score) || 0) + amount;
    if (typeof CA.save === "function") CA.save();
    if (typeof CA.renderHUD === "function") CA.renderHUD();
  }

  function resetKeys() {
    if (CA && CA.keys && typeof CA.keys === "object") {
      for (const k in CA.keys) CA.keys[k] = false;
    }
    if (typeof window !== "undefined" && window.CAInput && typeof window.CAInput.reset === "function") {
      window.CAInput.reset("outpost");
    }
  }

  function closeCard() {
    session = null;
    if (card) card.style.display = "none";
    resetKeys();
  }

  function isOpen() {
    return !!(card && card.style.display !== "none");
  }

  function onKey(e) {
    if (!e || !isOpen()) return false;
    if (e.key === "Escape" || e.code === "Escape") {
      if (typeof e.preventDefault === "function") e.preventDefault();
      closeCard();
      return true;
    }
    return false;
  }

  function startRound(outpostId, mode) {
    const cfg = OUTPOSTS[outpostId];
    if (!cfg) return;
    const isMixed = mode === "mixed";
    const draw = isMixed ? EB.drawMixedRound(MIXED_SIZE) : EB.drawRound(cfg.bankId, ROUND_SIZE);
    session = {
      outpostId,
      mode: isMixed ? "mixed" : "single",
      bankId: isMixed ? "mixed" : cfg.bankId,
      draw,
      questions: draw.questions,
      idx: 0,
      tries: 0,
      questionCoins: 0,
      correctFirst: 0,
      answered: false,
      markerStep: 0,
      perm: null,
    };
    const el = ensureCard();
    el.style.borderColor = cfg.color;
    el.style.display = "block";
    renderQuestion();
  }

  function renderWelcome(outpostId) {
    const cfg = OUTPOSTS[outpostId];
    if (!cfg) return;
    const status = EB.getStatus(cfg.bankId);
    const bag = getOutpostBag();
    const doneCount = Number(bag[cfg.id] && bag[cfg.id].completed) || 0;
    resetKeys();
    const el = ensureCard();
    el.style.borderColor = cfg.color;
    el.style.display = "block";
    el.innerHTML =
      `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">` +
        `<div style="font-weight:800;font-size:19px">${cfg.emoji} ${esc(cfg.name)}</div>` +
        `<button type="button" id="eo-close" style="border:none;background:transparent;font-size:20px;cursor:pointer" aria-label="Close">\u2715</button>` +
      `</div>` +
      `<p style="margin:8px 0 8px">${esc(cfg.blurb)}</p>` +
      outpostRouteMapSvg(cfg.id, false, { context: "welcome", completedRounds: doneCount }) +
      `<div style="background:#eef5fc;border-radius:12px;padding:10px 12px;margin-bottom:12px;font-size:13px">` +
        `<b>Deck rotation:</b> ${status.seenCount} of ${status.totalCount} ${esc(cfg.subject)} questions seen · Visits: ${status.visits}` +
        (doneCount > 0 ? `<br><b>Play again to earn more coins!</b> Completed ${doneCount}× · Repeat set bonus: +${BONUS_REPEAT_SET} coins.` : `<br>First-time set bonus: <b>+${BONUS_FIRST_SET} coins</b> (+${PAY_FIRST_TRY} per 1st-try answer).`) +
      `</div>` +
      `<div style="display:flex;flex-wrap:wrap;gap:8px">` +
        `<button type="button" id="eo-start" style="flex:1;min-width:160px;padding:10px 14px;border:none;border-radius:12px;background:${cfg.color};color:#fff;font-weight:800;cursor:pointer">${doneCount > 0 ? "Play again (+coins)" : "Start " + esc(cfg.subject) + " set"}</button>` +
        `<button type="button" id="eo-mixed" style="flex:1;min-width:160px;padding:10px 14px;border:2px solid ${cfg.color};border-radius:12px;background:#fff;color:#1d2b3a;font-weight:800;cursor:pointer">Mixed Bonus (Geo + Hist)</button>` +
      `</div>`;
    document.getElementById("eo-close").onclick = closeCard;
    document.getElementById("eo-start").onclick = () => startRound(outpostId, "single");
    document.getElementById("eo-mixed").onclick = () => startRound(outpostId, "mixed");
  }

  function renderQuestion() {
    if (!session) return;
    const cfg = OUTPOSTS[session.outpostId];
    const q = session.questions[session.idx];
    const shuffled = EB.shuffleChoices(q);
    session.perm = shuffled;
    session.tries = 0;
    session.answered = false;
    const headerNote = session.mode === "mixed"
      ? `Mixed Round · ${q.bank === "geography" ? "Geography" : "History"}`
      : `${cfg.subject} · Visit #${session.draw.visit}${session.draw.recycled ? " (Deck refreshed!)" : ""}`;
    const qProgress = {
      current: session.answered ? session.idx + 1 : session.idx,
      total: session.questions.length,
      prevCurrent: Number.isFinite(session.markerStep) ? session.markerStep : session.idx,
      subjects: session.mode === "mixed" ? session.questions.map((item) => item && item.bank) : null,
    };
    const subText = `${headerNote} · Question ${session.idx + 1} of ${session.questions.length} · ${q.category}`;
    let choicesHtml = "";
    for (let i = 0; i < shuffled.choices.length; i++) {
      choicesHtml += `<button type="button" class="eo-choice" data-i="${i}" style="text-align:left;padding:12px 14px;min-height:48px;border-radius:10px;border:2px solid #cbd5e1;background:#fff;cursor:pointer;font:600 16px system-ui,sans-serif"><b>${"ABCD"[i]}</b> ${esc(shuffled.choices[i])}</button>`;
    }
    const mapSlot = card.querySelector ? card.querySelector("#eo-map-slot") : null;
    const liveSvg = mapSlot && mapSlot.querySelector ? mapSlot.querySelector(".eo-route-map") : null;
    const sameSvg = !!(liveSvg && typeof liveSvg.getAttribute === "function" &&
      liveSvg.getAttribute("data-outpost") === cfg.id &&
      liveSvg.getAttribute("data-total") === String(session.questions.length));
    const titleEl = card.querySelector ? card.querySelector("#eo-title") : null;
    const subEl = card.querySelector ? card.querySelector("#eo-sub") : null;
    const bodyEl = card.querySelector ? card.querySelector("#eo-body") : null;
    const promptEl = card.querySelector ? card.querySelector("#eo-prompt") : null;
    const choicesEl = card.querySelector ? card.querySelector("#eo-choices") : null;
    const fbEl = card.querySelector ? card.querySelector("#eo-fb") : null;
    if (sameSvg && subEl && ((promptEl && choicesEl && fbEl) || bodyEl)) {
      if (titleEl) titleEl.textContent = `${cfg.emoji} ${cfg.name}`;
      if (titleEl) titleEl.style.fontSize = "17px";
      subEl.style.display = "";
      subEl.textContent = subText;
      if (promptEl && choicesEl && fbEl) {
        promptEl.textContent = q.prompt;
        choicesEl.innerHTML = choicesHtml;
        fbEl.innerHTML = "";
      } else {
        bodyEl.innerHTML =
          `<div id="eo-prompt" style="font-size:16px;font-weight:700;margin-bottom:10px">${esc(q.prompt)}</div>` +
          `<div id="eo-choices" style="display:grid;gap:8px">${choicesHtml}</div>` +
          `<div id="eo-fb" style="margin-top:10px;font-size:14px"></div>`;
      }
      updateRouteMapSvg(mapSlot, cfg.id, true, qProgress);
    } else {
      card.innerHTML =
        `<div id="eo-header" style="display:flex;justify-content:space-between;align-items:center;gap:8px">` +
          `<div id="eo-title" style="font-weight:800;font-size:17px">${cfg.emoji} ${esc(cfg.name)}</div>` +
          `<button type="button" id="eo-close" style="border:none;background:transparent;font-size:20px;cursor:pointer" aria-label="Close">\u2715</button>` +
        `</div>` +
        `<div id="eo-sub" style="font-size:12px;color:#4a607a;margin:4px 0 8px">${esc(subText)}</div>` +
        `<div id="eo-map-slot">${outpostRouteMapSvg(cfg.id, true, qProgress)}</div>` +
        `<div id="eo-body">` +
          `<div id="eo-prompt" style="font-size:16px;font-weight:700;margin-bottom:10px">${esc(q.prompt)}</div>` +
          `<div id="eo-choices" style="display:grid;gap:8px">${choicesHtml}</div>` +
          `<div id="eo-fb" style="margin-top:10px;font-size:14px"></div>` +
        `</div>`;
      glideRouteMarker(card);
    }
    document.getElementById("eo-close").onclick = closeCard;
    const btns = card.querySelectorAll(".eo-choice");
    btns.forEach((btn) => {
      btn.onclick = () => handleChoice(Number(btn.dataset.i));
    });
  }

  function handleChoice(choiceIdx) {
    if (!session || session.answered) return;
    const q = session.questions[session.idx];
    const correctIdx = session.perm.answer_index;
    const btns = card.querySelectorAll(".eo-choice");
    const fb = document.getElementById("eo-fb");
    const picked = btns[choiceIdx];
    if (!picked || picked.disabled) return;

    if (choiceIdx === correctIdx) {
      session.answered = true;
      session.markerStep = session.idx + 1;
      updateRouteMapSvg(card, session.outpostId, true, { current: session.markerStep, total: session.questions.length, subjects: session.mode === "mixed" ? session.questions.map((item) => item && item.bank) : null });
      picked.style.borderColor = "#2e7d32";
      picked.style.background = "#e8f5e9";
      btns.forEach((b) => { b.disabled = true; });
      const gain = session.tries === 0 ? PAY_FIRST_TRY : PAY_SECOND_TRY;
      if (session.tries === 0) session.correctFirst += 1;
      session.questionCoins += gain;
      addCoins(gain);
      fb.innerHTML = `<div style="color:#1b5e20;font-weight:800">Correct! +${gain} coins</div><div style="margin-top:4px">${esc(q.explanation)}</div><button type="button" id="eo-next" style="margin-top:10px;padding:8px 14px;border:none;border-radius:10px;background:#2e7d32;color:#fff;font-weight:800;cursor:pointer">${session.idx + 1 < session.questions.length ? "Next question \u279C" : "See rewards"}</button>`;
      document.getElementById("eo-next").onclick = advance;
      return;
    }

    session.tries += 1;
    picked.disabled = true;
    picked.style.borderColor = "#c62828";
    picked.style.background = "#ffebee";
    if (session.tries >= 2) {
      session.answered = true;
      session.markerStep = session.idx + 1;
      updateRouteMapSvg(card, session.outpostId, true, { current: session.markerStep, total: session.questions.length, subjects: session.mode === "mixed" ? session.questions.map((item) => item && item.bank) : null });
      btns.forEach((b) => { b.disabled = true; });
      if (btns[correctIdx]) {
        btns[correctIdx].style.borderColor = "#2e7d32";
        btns[correctIdx].style.background = "#e8f5e9";
      }
      fb.innerHTML = `<div style="color:#b71c1c;font-weight:800">Good try! Answer: ${"ABCD"[correctIdx]} (${esc(session.perm.choices[correctIdx])})</div><div style="margin-top:4px">${esc(q.explanation)}</div><button type="button" id="eo-next" style="margin-top:10px;padding:8px 14px;border:none;border-radius:10px;background:#1e88e5;color:#fff;font-weight:800;cursor:pointer">${session.idx + 1 < session.questions.length ? "Next question \u279C" : "See rewards"}</button>`;
      document.getElementById("eo-next").onclick = advance;
    } else {
      fb.innerHTML = `<div style="color:#b45309;font-weight:700">Not quite — try one more time for +${PAY_SECOND_TRY} coins!</div>`;
    }
  }

  function advance() {
    if (!session) return;
    if (session.idx + 1 < session.questions.length) {
      session.idx += 1;
      renderQuestion();
    } else {
      finishRound();
    }
  }

  function finishRound() {
    const cfg = OUTPOSTS[session.outpostId];
    const bag = getOutpostBag();
    const prev = bag[cfg.id] && typeof bag[cfg.id] === "object" ? bag[cfg.id] : { completed: 0, coins: 0 };
    const firstRound = prev.completed === 0;
    const payout = calcRoundPayout({ firstRound, questionCoins: session.questionCoins });
    addCoins(payout.bonus);
    bag[cfg.id] = {
      completed: prev.completed + 1,
      coins: (Number(prev.coins) || 0) + payout.total,
      lastAt: Date.now(),
    };
    if (typeof CA.save === "function") CA.save();
    if (session.mode === "mixed") {
      EB.recordCompletion("geography", Math.ceil(payout.total / 2));
      EB.recordCompletion("history", Math.floor(payout.total / 2));
    } else {
      EB.recordCompletion(cfg.bankId, payout.total);
    }
    const status = EB.getStatus(cfg.bankId);
    const totalQ = session.questions.length;
    const firstTryCount = session.correctFirst;
    const prevFinishStep = Number.isFinite(session.markerStep) ? session.markerStep : Math.max(0, totalQ - 1);
    session.markerStep = totalQ;
    const finishProgress = {
      current: totalQ,
      total: totalQ,
      prevCurrent: prevFinishStep,
      arrived: true,
      coinsEarned: payout.total,
      subjects: session.mode === "mixed" ? session.questions.map((item) => item && item.bank) : null,
    };
    const finishBodyHtml =
      `<p style="margin:8px 0">${firstTryCount} of ${totalQ} right on the first try · <b>+${payout.total} coins earned</b> (${payout.questionCoins} from answers + ${payout.bonus} ${payout.firstRound ? "first-time" : "repeat"} bonus).</p>` +
      `<div style="background:#eef5fc;border-radius:12px;padding:9px 12px;font-size:13px;margin-bottom:12px">` +
        `Fresh questions remaining before deck recycle: <b>${status.remainingUnseen}</b> of ${status.totalCount}. Play again anytime to earn more coins!` +
      `</div>` +
      `<div style="display:flex;flex-wrap:wrap;gap:8px">` +
        `<button type="button" id="eo-again" style="flex:1;padding:10px 14px;border:none;border-radius:12px;background:${cfg.color};color:#fff;font-weight:800;cursor:pointer">Play again (+coins)</button>` +
        `<button type="button" id="eo-done" style="flex:1;padding:10px 14px;border:2px solid #cbd5e1;border-radius:12px;background:#fff;color:#1d2b3a;font-weight:800;cursor:pointer">Back to island</button>` +
      `</div>`;
    const mapSlot = card.querySelector ? card.querySelector("#eo-map-slot") : null;
    const liveSvg = mapSlot && mapSlot.querySelector ? mapSlot.querySelector(".eo-route-map") : null;
    const sameSvg = !!(liveSvg && typeof liveSvg.getAttribute === "function" &&
      liveSvg.getAttribute("data-outpost") === cfg.id &&
      liveSvg.getAttribute("data-total") === String(totalQ));
    const titleEl = card.querySelector ? card.querySelector("#eo-title") : null;
    const subEl = card.querySelector ? card.querySelector("#eo-sub") : null;
    const bodyEl = card.querySelector ? card.querySelector("#eo-body") : null;
    if (sameSvg && titleEl && bodyEl) {
      titleEl.textContent = `${cfg.emoji} ${cfg.name} — Round complete!`;
      titleEl.style.fontSize = "clamp(13px,3.6vw,16px)";
      titleEl.style.lineHeight = "1.25";
      titleEl.style.letterSpacing = "-0.01em";
      titleEl.style.minWidth = "0";
      titleEl.style.overflowWrap = "break-word";
      const closeReuse = card.querySelector ? card.querySelector("#eo-close") : null;
      if (closeReuse) closeReuse.style.flex = "0 0 auto";
      if (subEl) subEl.style.display = "none";
      updateRouteMapSvg(mapSlot, cfg.id, true, finishProgress);
      bodyEl.innerHTML = finishBodyHtml;
    } else {
      card.innerHTML =
        `<div id="eo-header" style="display:flex;justify-content:space-between;align-items:center;gap:8px">` +
          `<div id="eo-title" style="font-weight:800;font-size:clamp(13px,3.6vw,16px);line-height:1.25;letter-spacing:-0.01em;min-width:0;overflow-wrap:break-word">${cfg.emoji} ${esc(cfg.name)} — Round complete!</div>` +
          `<button type="button" id="eo-close" style="flex:0 0 auto;border:none;background:transparent;font-size:20px;cursor:pointer" aria-label="Close">✕</button>` +
        `</div>` +
        `<div id="eo-sub" style="display:none;font-size:12px;color:#4a607a;margin:4px 0 8px"></div>` +
        `<div id="eo-map-slot">${outpostRouteMapSvg(cfg.id, true, finishProgress)}</div>` +
        `<div id="eo-body">${finishBodyHtml}</div>`;
      const closeBtn = document.getElementById("eo-close");
      if (closeBtn) closeBtn.onclick = closeCard;
      glideRouteMarker(card);
    }
    document.getElementById("eo-again").onclick = () => startRound(cfg.id, session.mode);
    document.getElementById("eo-done").onclick = closeCard;
    if (typeof CA.confetti === "function") CA.confetti(120);
  }

  function near(pos) {
    if (!pos) return null;
    let best = null;
    const list = [OUTPOSTS.cartographer, OUTPOSTS.chronicle];
    for (let i = 0; i < list.length; i++) {
      const cfg = list[i];
      const d = Math.hypot(pos.x - cfg.spot.x, pos.z - cfg.spot.z);
      if (d < SPOT_DIST && (!best || d < best.d)) {
        best = { id: cfg.actId, d };
      }
    }
    return best;
  }

  function act(id) {
    if (id === OUTPOSTS.cartographer.actId) renderWelcome("cartographer");
    else if (id === OUTPOSTS.chronicle.actId) renderWelcome("chronicle");
  }

  function prompt(id) {
    const cfg = id === OUTPOSTS.cartographer.actId ? OUTPOSTS.cartographer : OUTPOSTS.chronicle;
    const bag = getOutpostBag();
    const done = Number(bag[cfg.id] && bag[cfg.id].completed) || 0;
    return `${cfg.emoji} <b>${esc(cfg.name)}</b><br>${done > 0 ? "Play again to earn more coins! " : ""}Press <kbd>E</kbd> or tap (${esc(cfg.subject)})`;
  }

  function actLabel(id) {
    return id === OUTPOSTS.cartographer.actId ? "\u{1F9ED} Geography!" : "\u{1F4DC} History!";
  }

  function color(id) {
    return id === OUTPOSTS.cartographer.actId ? OUTPOSTS.cartographer.color : OUTPOSTS.chronicle.color;
  }

  let clockT = 0;
  function frame(dt) {
    clockT += Math.min(0.05, Number(dt) || 0);
    if (animated.globe) animated.globe.rotation.y = clockT * 0.48;
    if (animated.pennant) animated.pennant.rotation.y = Math.sin(clockT * 3.1) * 0.22;
    if (animated.lanternGlow) {
      const pulse = 0.92 + Math.sin(clockT * 2.4) * 0.08;
      animated.lanternGlow.scale.set(pulse, pulse, pulse);
    }
    const s = 1 + Math.sin(clockT * 3) * 0.06;
    Object.values(animated.rings).forEach((ring) => {
      ring.scale.set(s, s, 1);
    });
  }

  buildCartographerLookout();
  buildChroniclePost();

  const api = Object.assign({}, pureApi, {
    near,
    act,
    prompt,
    actLabel,
    color,
    frame,
    open: renderWelcome,
    close: closeCard,
    onKey,
    isOpen,
  });

  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("keydown", (e) => { onKey(e); });
  }

  window.ExplorerOutposts = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
