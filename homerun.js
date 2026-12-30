/* Home Run Derby — batter's eye, four pitches, aim, and a timing window. */
(function (root) {
  if (root.CASportsCore && root.CASportsCore.useCore && root.CASportsCore.useCore("homerun")) {
    root.CASportsCore.installHomeRun();
    return;
  }
  var S = root.CASports;
  var WINDOWS = {
    easy: { perfect: 5 / 60, good: 12 / 60, foul: 16 / 60 },
    normal: { perfect: 0.07, good: 0.13, foul: 0.20 },
    hard: { perfect: 3 / 60, good: 8 / 60, foul: 10 / 60 }
  };
  var DURS = { fastball: 0.75, changeup: 0.92, curve: 0.90, slider: 0.86 };
  var KINDS = ["fastball", "changeup", "curve", "slider"];
  var WIND = 0.9;
  var BB_POW_FT = [-24, -12, 0, 16, 32];
  var BB_POW_MPH = [-6, -3, 0, 4, 8];
  var BB_CON_WIN = [0.86, 0.93, 1.0, 1.08, 1.16];
  var BB_PIT_DUR = [1.08, 1.04, 1.0, 0.94, 0.89];
  var BB_PIT_MPH = [-5, -2, 0, 3, 6];
  function sIdx(n) { return Math.max(0, Math.min(4, (n | 0) - 1)); }
  function batStats(st) { return S.bbRate ? S.bbRate(batterId(st)) : { power: 3, contact: 3, speed: 3, pitch: 3, def: 3 }; }
  function pitStats(st) { return S.bbRate ? S.bbRate(fielderId(st)) : { power: 3, contact: 3, speed: 3, pitch: 3, def: 3 }; }
  function parkOf(st) { return S.ballpark ? S.ballpark(batterId(st)) : { park: "HARBOR PARK", stadium: "HARBOR STADIUM", est: "EST. 1986", wall: "#102d48", wallCap: "#ffd23f", plaqueBg: "#0f2744", plaqueBorder: "#38bdf8", bezel: "#10b981", bulbA: "#fef08a", bulbB: "#6ee7b7" }; }

  function create(opts) {
    opts = opts || {};
    var diffName = WINDOWS[opts.diff] ? opts.diff : "easy";
    var st = {
      rand: S.rng(opts.seed == null ? 1 : opts.seed),
      diffName: diffName,
      win: WINDOWS[diffName],
      phase: "wind",
      windT: 0,
      pitchT: 0,
      kind: "fastball",
      dur: 0.75,
      locX: 0,
      locY: 0,
      bx: 0,
      by: 0,
      u: 0,
      aimX: 0,
      aimY: 0,
      aimed: false,
      buf: { action: 0 },
      queued: false,
      swung: false,
      power: false,
      outs: 0,
      hr: 0,
      score: 0,
      result: null,
      resultT: 0,
      freeze: 0,
      coyote: 0,
      wasFoul: false,
      showTell: false,
      tellV: "high",
      tellH: "in",
      view: "plate",
      fly: 0,
      feet: 0,
      msg: "",
      msgT: 0,
      opp: opts.opp || 6,
      team: opts.team || "gulls",
      visitor: opts.visitor || "",
      wantShake: false,
      over: false,
      forceKind: opts.forceKind || null,
      seen: {},
      bestFeet: 0,
      mphSum: 0,
      hits: 0,
      streak: 0,
      pitchMph: 84,
      boxInset: false,
      batToss: 0,
      celebT: 0
    };
    beginWind(st);
    return st;
  }

  function beginWind(st) {
    st.phase = "wind";
    st.view = "plate";
    st.windT = 0;
    st.pitchT = 0;
    st.swung = false;
    st.queued = false;
    st.power = false;
    st.result = null;
    st.wasFoul = false;
    st.coyote = 0;
    st.u = 0;
    st.ballTrail = [];
    st.hitPopup = "";
    var roll = st.rand();
    var pRat = pitStats(st);
    var pI = sIdx(pRat.pitch);
    var fbCut = Math.max(0.18, 0.34 - pI * 0.03);
    var chCut = fbCut + 0.23;
    var cvCut = chCut + 0.22;
    var kind = st.forceKind || (roll < fbCut ? "fastball" : roll < chCut ? "changeup" : roll < cvCut ? "curve" : "slider");
    st.kind = kind;
    st.seen[kind] = true;
    st.dur = DURS[kind] * BB_PIT_DUR[pI];
    var baseMph = kind === "fastball" ? 90 : kind === "slider" ? 84 : kind === "curve" ? 77 : 80;
    st.pitchMph = Math.round(baseMph + BB_PIT_MPH[pI] + (st.diffName === "hard" ? 4 : st.diffName === "normal" ? 2 : 0));
    st.locX = (st.rand() - 0.5) * 1.3;
    st.locY = (st.rand() - 0.5) * 1.2;
    if (kind === "curve") st.locY = -0.15;
    if (kind === "slider") st.locX = st.rand() < 0.5 ? -0.2 : 0.2;
    st.tellV = st.locY < 0 ? "high" : "low";
    st.tellH = st.locX < 0 ? "in" : "out";
    st.showTell = false;
  }

  function spot(st) {
    var u = st.u;
    var x = st.locX;
    var y = st.locY;
    if (st.kind === "curve" && u > 0.68) y += ((u - 0.68) / 0.32) * 0.95;
    if (st.kind === "slider" && u > 0.7) x += ((u - 0.7) / 0.3) * 0.85 * (st.locX >= 0 ? 1 : -1);
    return { x: x, y: y };
  }

  function qualityOf(st, err, aimDist) {
    var w = st.win;
    var bRat = batStats(st);
    var scale = (st.power ? 0.7 : 1) * BB_CON_WIN[sIdx(bRat.contact)];
    var q;
    if (err <= w.perfect * scale) q = "perfect";
    else if (err <= w.good * scale) q = "good";
    else if (err <= w.foul * scale) q = "foul";
    else if (st.coyote > 0 && !st.power) q = "foul";
    else q = "miss";
    if (st.aimed && aimDist > 0.75) {
      if (q === "perfect") q = "good";
      else if (q === "good") q = "foul";
      else if (q === "foul") q = "miss";
    }
    return q;
  }

  function resolveSwing(st) {
    if (st.swung) return;
    st.swung = true;
    var err = Math.abs(st.pitchT - st.dur);
    var p = spot(st);
    var aimDist = Math.hypot((st.aimX || 0) - p.x, (st.aimY || 0) - p.y);
    if (st.diffName === "easy" && !st.aimed) aimDist = 0;
    var q = qualityOf(st, err, aimDist);
    st.result = q;
    st.phase = "result";
    st.resultT = q === "perfect" ? 1.25 : 0.75;
    if (q === "perfect") {
      st.hr++;
      st.hits++;
      st.streak = (st.streak || 0) + 1;
      st.score += 4;
      var pIdx = sIdx(batStats(st).power);
      st.feet = Math.round(412 + (st.power ? 34 : 16) + BB_POW_FT[pIdx] - err * 450);
      st.exitMph = Math.round(104 + (st.power ? 10 : 4) + BB_POW_MPH[pIdx] - err * 120);
      st.bestFeet = Math.max(st.bestFeet || 0, st.feet);
      st.mphSum = (st.mphSum || 0) + st.exitMph;
      st.hitPopup = st.exitMph + " MPH · " + st.feet + " FT!";
      st.hrBounce = 1.2;
      st.batToss = 1.0;
      st.celebT = 1.2;
      st.msg = "HOME RUN";
      st.view = "outfield";
      st.fly = 0.94;
      st.freeze = 0.09;
      st.wantShake = true;
      S.audio.blip(880, 0.16, "square");
    } else if (q === "good") {
      st.hits++;
      st.streak = 0;
      st.score += 1;
      st.outs++;
      var pIdx2 = sIdx(batStats(st).power);
      st.feet = Math.round(274 + (st.power ? 24 : 10) + BB_POW_FT[pIdx2] * 0.7 - err * 240);
      st.exitMph = Math.round(88 + (st.power ? 8 : 3) + BB_POW_MPH[pIdx2] * 0.7 - err * 90);
      st.hitPopup = st.exitMph + " MPH · " + st.feet + " FT";
      st.msg = "BASE HIT — OUT";
      st.view = "outfield";
      st.fly = 0.32;
      st.freeze = 0.05;
      S.audio.blip(620, 0.1, "triangle");
    } else if (q === "foul") {
      st.streak = 0;
      st.outs++;
      st.msg = "FOUL — OUT";
      S.audio.blip(240, 0.1, "square");
    } else {
      st.streak = 0;
      st.outs++;
      st.msg = "MISS — OUT";
      S.audio.blip(160, 0.12, "sawtooth");
    }
    st.msgT = 1;
    if (st.outs >= 3) st.over = true;
  }

  function clampDt(dt) {
    return S && S.clampDt ? S.clampDt(dt) : Math.min(Math.max(0, Number(dt) || 0), 0.05);
  }
  function warn(tag, e) {
    if (S && S.warnOnce) { S.warnOnce(tag, e); return; }
    if (typeof console !== "undefined" && console.warn) console.warn(tag, e);
  }
  function step(st, dt, input) {
    dt = clampDt(dt);
    input = input || {};
    var held = input.held || {};
    var hit = input.hit || {};
    if (held.d) { /* D stays unused. */ }
    if (st.phase === "mode" || st.phase === "teams" || st.phase === "opp") return;
    if (st.over) return;
    if (st.freeze > 0) { st.freeze -= dt; return; }
    S.press(st.buf, { hit: hit }, ["action"]);
    S.decay(st.buf, dt);
    st.msgT = Math.max(0, st.msgT - dt);
    st.animT = (st.animT || 0) + dt;
    if (st.batToss > 0) st.batToss = Math.max(0, st.batToss - dt * 1.1);
    if (st.celebT > 0) st.celebT = Math.max(0, st.celebT - dt);
    if (st.hrBounce > 0) st.hrBounce = Math.max(0, st.hrBounce - dt);
    if (hit.n6 || held.n6) st.power = true;
    if (hit.n5) cycleDiff(st);
    var stick = held.up || held.down || held.left || held.right;
    if (stick) st.aimed = true;
    if (held.up) st.aimY -= dt * 1.5;
    if (held.down) st.aimY += dt * 1.5;
    if (held.left) st.aimX -= dt * 1.5;
    if (held.right) st.aimX += dt * 1.5;
    st.aimX = Math.max(-1.2, Math.min(1.2, st.aimX));
    st.aimY = Math.max(-1.2, Math.min(1.2, st.aimY));

    if (st.phase === "wind") {
      st.windT += dt;
      st.showTell = st.windT >= 0.5;
      if (st.buf.action > 0 && st.windT >= WIND - 0.1) st.queued = true;
      if (st.windT >= WIND) {
        st.phase = "pitch";
        st.pitchT = 0;
        if (st.queued) resolveSwing(st);
      }
      return;
    }
    if (st.phase === "pitch") {
      st.pitchT += dt;
      st.u = st.pitchT / st.dur;
      var p = spot(st);
      st.bx = p.x;
      st.by = p.y;
      st.ballTrail = st.ballTrail || [];
      st.ballTrail.push({ x: 480 + st.bx * (30 + Math.min(1, st.u) * 90), y: 210 + Math.min(1, st.u) * 300, r: 4 + Math.min(1, st.u) * 18 });
      if (st.ballTrail.length > 9) st.ballTrail.shift();
      if (st.diffName === "easy" && !st.aimed) { st.aimX = p.x; st.aimY = p.y; }
      var err = Math.abs(st.pitchT - st.dur);
      var inFoul = err <= st.win.foul;
      if (st.wasFoul && !inFoul) st.coyote = 0.15;
      st.wasFoul = inFoul;
      if (st.coyote > 0) st.coyote -= dt;
      if (!st.swung && (S.take(st.buf, "action") || st.queued)) resolveSwing(st);
      if (st.phase === "pitch" && st.u >= 1 && !st.swung) {
        st.phase = "result";
        st.result = "take";
        st.resultT = 0.55;
        st.msg = "TAKE";
        st.msgT = 0.6;
      }
      return;
    }
    if (st.phase === "result") {
      st.resultT -= dt;
      if (st.resultT <= 0 && !st.over) beginWind(st);
    }
  }

  function cycleDiff(st) {
    var order = ["easy"];
    if (st.openNormal) order.push("normal");
    if (st.openHard) order.push("hard");
    var i = order.indexOf(st.diffName);
    st.diffName = order[(i + 1) % order.length];
    st.win = WINDOWS[st.diffName];
  }

  function inkStroke(ink) {
    var n = parseInt(String(ink || "#ffffff").replace("#", ""), 16);
    var lum = (((n >> 16) & 255) * 3 + ((n >> 8) & 255) * 6 + (n & 255)) / 10;
    return lum > 140 ? "#14110e" : "#ffffff";
  }
  function clubKit(id) {
    var k = root.CATeamColors && root.CATeamColors.kit(id);
    if (k) return k;
    var c = S.club(id);
    return { primary: c.jersey, secondary: c.trim, helmet: c.helmet || c.jersey, number: c.number || "#ffffff", pants: c.pants || "#f8fafc", name: c.name, short: c.short };
  }
  function batterId(st) { return (st && st.team) || "gulls"; }
  function fielderId(st) {
    if (st && st.visitor) return st.visitor;
    var opp = S.OPPONENTS[(st && st.opp || 0) % 7];
    return opp ? opp.id : "gladiators";
  }
  function uniforms(st) {
    return { batter: clubKit(batterId(st)), field: clubKit(fielderId(st)) };
  }
  function drawCapsuleLimb(ctx, x1, y1, x2, y2, r1, r2, fill, ink) {
    var dx = x2 - x1, dy = y2 - y1;
    var len = Math.hypot(dx, dy) || 1;
    var nx = -dy / len, ny = dx / len;
    ctx.beginPath();
    ctx.moveTo(x1 + nx * r1, y1 + ny * r1);
    ctx.lineTo(x2 + nx * r2, y2 + ny * r2);
    ctx.arc(x2, y2, r2, Math.atan2(ny, nx), Math.atan2(-ny, -nx));
    ctx.lineTo(x1 - nx * r1, y1 - ny * r1);
    ctx.arc(x1, y1, r1, Math.atan2(-ny, -nx), Math.atan2(ny, nx));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (ink) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(1.2, (r1 + r2) * 0.14);
      ctx.lineJoin = "round";
      ctx.stroke();
    }
  }
  function drawCleat(ctx, x, y, dir, scale, primary, trim) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir * scale, scale);
    ctx.beginPath();
    ctx.moveTo(-7, -2);
    ctx.lineTo(5, -2);
    ctx.quadraticCurveTo(10, -1, 10, 3);
    ctx.lineTo(-7, 3);
    ctx.closePath();
    ctx.fillStyle = primary || "#182235";
    ctx.fill();
    ctx.fillStyle = "#f4f6fa";
    ctx.fillRect(-7, 1.5, 17, 2.2);
    ctx.fillStyle = trim || "#ffd23f";
    ctx.fillRect(-3, -1.5, 4, 2.5);
    ctx.strokeStyle = "#141824";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }
  function drawMapleBat(ctx, x, y, angle, scale, smearAlpha) {
    ctx.save();
    ctx.translate(x, y);
    if (smearAlpha > 0) {
      ctx.save();
      ctx.rotate(angle);
      var grad = ctx.createLinearGradient(-10 * scale, -80 * scale, 10 * scale, -10 * scale);
      grad.addColorStop(0, "rgba(255,244,196," + (smearAlpha * 0.55).toFixed(2) + ")");
      grad.addColorStop(1, "rgba(255,210,63,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -14 * scale);
      ctx.arc(0, -14 * scale, 88 * scale, -Math.PI * 0.5 - 0.95, -Math.PI * 0.5 + 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    /* Tapered barrel to handle */
    ctx.beginPath();
    ctx.moveTo(-3.2, -16);
    ctx.lineTo(-3.4, -40);
    ctx.quadraticCurveTo(-7.2, -62, -7.8, -86);
    ctx.arc(0, -86, 7.8, Math.PI, 0);
    ctx.quadraticCurveTo(7.2, -62, 3.4, -40);
    ctx.lineTo(3.2, -16);
    ctx.closePath();
    var wood = ctx.createLinearGradient(-8, 0, 8, 0);
    wood.addColorStop(0, "#7c481c");
    wood.addColorStop(0.38, "#d7a05d");
    wood.addColorStop(0.62, "#f0c88a");
    wood.addColorStop(1, "#6b3b14");
    ctx.fillStyle = wood;
    ctx.fill();
    ctx.strokeStyle = "#141824";
    ctx.lineWidth = 2;
    ctx.stroke();
    /* Glossy wood sheen stripe */
    ctx.strokeStyle = "rgba(255,245,214,0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-1.8, -48);
    ctx.lineTo(-2.6, -84);
    ctx.stroke();
    /* Grip tape & knob */
    ctx.fillStyle = "#1c2230";
    ctx.fillRect(-3.6, -34, 7.2, 20);
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 1.2;
    for (var g = -31; g <= -17; g += 4.5) {
      ctx.beginPath();
      ctx.moveTo(-3.4, g);
      ctx.lineTo(3.4, g + 1.5);
      ctx.stroke();
    }
    ctx.fillStyle = "#3a2210";
    ctx.beginPath();
    ctx.ellipse(0, -13, 5.5, 3, 0, 0, 6.3);
    ctx.fill();
    ctx.strokeStyle = "#141824";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }
  function drawFielder(ctx, x, y, scale, jersey, num) {
    var kit = jersey && jersey.primary ? jersey : { primary: jersey, helmet: jersey, pants: "#f8fafc", number: "#ffffff", secondary: "#ffd23f" };
    var ink = "#141824";
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    /* Grounded directional shadow */
    ctx.fillStyle = "rgba(10,20,12,0.30)";
    ctx.beginPath();
    ctx.ellipse(3, 2, 13, 4.6, 0, 0, 6.3);
    ctx.fill();
    /* Tapered athletic legs + cleats */
    drawCapsuleLimb(ctx, -4.5, -11, -6, -1.5, 3.8, 2.8, kit.pants, ink);
    drawCapsuleLimb(ctx, 4.5, -11, 6, -1.5, 3.8, 2.8, kit.pants, ink);
    drawCleat(ctx, -6, 0, -1, 0.55, kit.helmet || kit.primary, kit.secondary);
    drawCleat(ctx, 6, 0, 1, 0.55, kit.helmet || kit.primary, kit.secondary);
    /* Arms + leather glove */
    drawCapsuleLimb(ctx, -8.5, -22, -12, -14, 3, 2.2, kit.primary, ink);
    drawCapsuleLimb(ctx, 8.5, -22, 12, -14, 3, 2.2, kit.primary, ink);
    ctx.fillStyle = "#7a441f";
    ctx.beginPath();
    ctx.arc(12.5, -13.5, 3.2, 0, 6.3);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    /* Tapered torso with clipped cel shade + warm rim + crisp outer outline */
    function fTorsoPath() {
      ctx.beginPath();
      ctx.moveTo(-9, -24);
      ctx.lineTo(9, -24);
      ctx.lineTo(7, -10);
      ctx.lineTo(-7, -10);
      ctx.closePath();
    }
    ctx.save();
    fTorsoPath();
    ctx.fillStyle = kit.primary;
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = "rgba(0,0,0,0.16)";
    ctx.fillRect(-10, -25, 6, 16);
    ctx.fillStyle = "rgba(255,248,220,0.24)";
    ctx.fillRect(4.5, -25, 5, 16);
    ctx.restore();
    fTorsoPath();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;
    ctx.lineJoin = "round";
    ctx.stroke();
    /* Belt */
    ctx.fillStyle = "#182030";
    ctx.fillRect(-7, -11.5, 14, 2.4);
    /* Neck & head */
    ctx.fillStyle = "#e8be98";
    ctx.beginPath();
    ctx.arc(0, -29.5, 5.8, 0, 6.3);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    /* Cap + visor */
    ctx.fillStyle = kit.helmet || kit.primary;
    ctx.beginPath();
    ctx.arc(0, -30.5, 6.4, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#141824";
    ctx.fillRect(-5.8, -30.2, 11.6, 2.4);
    if (num != null) {
      ctx.font = "800 9px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 2;
      ctx.strokeStyle = inkStroke(kit.number);
      ctx.strokeText(String(num), 0, -17.5);
      ctx.fillStyle = kit.number || "#ffffff";
      ctx.fillText(String(num), 0, -17.5);
    }
    ctx.restore();
  }
  function drawPitcher(ctx, st, opp) {
    var ink = "#141824";
    var windP = st.phase === "wind" ? Math.min(1, st.windT / WIND) : 0;
    var kick = st.phase === "wind" ? Math.sin(windP * Math.PI) * 18 : 0;
    var lean = st.phase === "wind" ? Math.sin(windP * Math.PI) * -0.1 : 0.08;
    var armAng = st.phase === "wind" ? -0.7 - windP * 2.1 : 0.85;
    ctx.save();
    ctx.translate(480, 266);
    /* Directional mound shadow */
    ctx.fillStyle = "rgba(35,20,10,0.34)";
    ctx.beginPath();
    ctx.ellipse(5, 4, 28, 9, 0, 0, 6.3);
    ctx.fill();
    ctx.rotate(lean);
    /* Planted pivot leg + animated windup kick leg */
    drawCapsuleLimb(ctx, -10, -24, -13, -3, 7.5, 5.8, opp.pants, ink);
    drawCleat(ctx, -13, 0, -1, 1.05, opp.helmet || opp.primary, opp.secondary);
    drawCapsuleLimb(ctx, 10, -24, 15, -3 - kick, 7.5, 5.8, opp.pants, ink);
    drawCleat(ctx, 15, -kick, 1, 1.05, opp.helmet || opp.primary, opp.secondary);
    /* Pants side piping */
    ctx.strokeStyle = opp.secondary || "#ffd23f";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-16, -22); ctx.lineTo(-18, -5);
    ctx.moveTo(16, -22); ctx.lineTo(20, -5 - kick);
    ctx.stroke();
    /* Throwing arm behind/beside body */
    var sx = 22, sy = -44;
    var hx = sx + Math.sin(armAng) * 28;
    var hy = sy - Math.cos(armAng) * 24;
    drawCapsuleLimb(ctx, sx, sy, hx, hy, 5.8, 4.4, "#f0d2b0", ink);
    if (st.phase === "wind") {
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(hx, hy, 4.8, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = "#d82800";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    /* Tucked glove arm */
    drawCapsuleLimb(ctx, -22, -44, -16, -28, 5.8, 4.6, opp.primary, ink);
    ctx.fillStyle = "#7a441f";
    ctx.beginPath();
    ctx.ellipse(-13, -27, 8.5, 6.5, -0.35, 0, 6.3);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.stroke();
    /* Sculpted jersey torso with clipped cel shading + warm rim + crisp outline */
    function pTorsoPath() {
      ctx.beginPath();
      ctx.moveTo(-24, -49);
      ctx.quadraticCurveTo(0, -52, 24, -49);
      ctx.lineTo(18, -20);
      ctx.lineTo(-18, -20);
      ctx.closePath();
    }
    ctx.save();
    pTorsoPath();
    ctx.fillStyle = opp.primary;
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = "rgba(0,0,0,0.16)";
    ctx.fillRect(-26, -54, 17, 36);
    ctx.fillStyle = "rgba(255,246,214,0.24)";
    ctx.fillRect(11, -54, 16, 36);
    ctx.fillStyle = opp.secondary || "#ffd23f";
    ctx.fillRect(-24, -32, 48, 4.5);
    ctx.restore();
    pTorsoPath();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4;
    ctx.lineJoin = "round";
    ctx.stroke();
    /* Belt */
    ctx.fillStyle = "#182030";
    ctx.fillRect(-18, -22, 36, 4.5);
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(-4, -22, 8, 4.5);
    /* Crisp #1 */
    ctx.font = "900 15px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 3;
    ctx.strokeStyle = inkStroke(opp.number);
    ctx.strokeText("1", 0, -39);
    ctx.fillStyle = opp.number || "#fff";
    ctx.fillText("1", 0, -39);
    /* Neck + head */
    ctx.fillStyle = "#e8be98";
    ctx.fillRect(-6.5, -55, 13, 8);
    ctx.beginPath();
    ctx.arc(0, -61, 14.5, 0, 6.3);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    /* Eyes & brow */
    ctx.fillStyle = "#1a120c";
    ctx.fillRect(-6.5, -62, 3.6, 3.6);
    ctx.fillRect(3, -62, 3.6, 3.6);
    ctx.strokeStyle = "#1a120c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-8, -64.5); ctx.lineTo(-2.5, -63.5);
    ctx.moveTo(8, -64.5); ctx.lineTo(2.5, -63.5);
    ctx.stroke();
    /* Cap + visor + specular highlight */
    ctx.fillStyle = opp.helmet || opp.primary;
    ctx.beginPath();
    ctx.arc(0, -63.5, 15.2, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.34)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(2, -65, 10.5, Math.PI * 1.15, Math.PI * 1.65);
    ctx.stroke();
    ctx.fillStyle = "#141824";
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-14, -66, 28, 5.5, 3) : ctx.rect(-14, -66, 28, 5.5);
    ctx.fill();
    ctx.restore();
  }
  function drawCatcher(ctx, opp) {
    var ink = "#141824";
    ctx.save();
    ctx.translate(480, 586);
    /* Grounded clay shadow */
    ctx.fillStyle = "rgba(28,16,8,0.34)";
    ctx.beginPath();
    ctx.ellipse(2, 4, 30, 8, 0, 0, 6.3);
    ctx.fill();
    /* Crouched shin-guarded legs + cleats */
    drawCapsuleLimb(ctx, -15, -14, -20, -2, 7.2, 6, "#2c3446", ink);
    drawCapsuleLimb(ctx, 15, -14, 20, -2, 7.2, 6, "#2c3446", ink);
    ctx.fillStyle = opp.secondary || "#ffd23f";
    ctx.beginPath();
    ctx.arc(-18, -10, 4.5, 0, 6.3);
    ctx.arc(18, -10, 4.5, 0, 6.3);
    ctx.fill();
    drawCleat(ctx, -20, 0, -1, 0.95, "#182235", opp.secondary);
    drawCleat(ctx, 20, 0, 1, 0.95, "#182235", opp.secondary);
    /* Raised catcher mitt to the right side clear of #2 and zone */
    drawCapsuleLimb(ctx, 22, -24, 31, -34, 5, 4, opp.primary, ink);
    ctx.fillStyle = "#6e3b1b";
    ctx.beginPath();
    ctx.ellipse(34, -36, 9, 8, 0.2, 0, 6.3);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#4c2812";
    ctx.beginPath();
    ctx.arc(33, -36, 4.5, 0, 6.3);
    ctx.fill();
    /* Compact torso + segmented chest protector */
    ctx.beginPath();
    ctx.moveTo(-25, -31);
    ctx.lineTo(25, -31);
    ctx.lineTo(21, -8);
    ctx.lineTo(-21, -8);
    ctx.closePath();
    ctx.fillStyle = opp.primary;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = "#2b3242";
    ctx.beginPath();
    ctx.moveTo(-19, -30);
    ctx.lineTo(19, -30);
    ctx.lineTo(15, -10);
    ctx.lineTo(-15, -10);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = opp.secondary || "#ffd23f";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-16, -24); ctx.lineTo(16, -24);
    ctx.moveTo(-14, -18); ctx.lineTo(14, -18);
    ctx.stroke();
    /* Crisp #2 */
    ctx.font = "900 12px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = "#141824";
    ctx.strokeText("2", 0, -21);
    ctx.fillStyle = "#fff";
    ctx.fillText("2", 0, -21);
    /* Helmet + protective wire mask */
    ctx.fillStyle = opp.helmet || opp.primary;
    ctx.beginPath();
    ctx.arc(0, -40, 12.5, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.fillStyle = "#222938";
    ctx.beginPath();
    ctx.arc(0, -39, 11.2, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-9, -37); ctx.lineTo(9, -37);
    ctx.moveTo(-7, -33); ctx.lineTo(7, -33);
    ctx.moveTo(0, -41); ctx.lineTo(0, -29);
    ctx.stroke();
    ctx.restore();
  }
  function drawHeroBatter(ctx, st, mine) {
    var ink = "#141824";
    var t = st.animT || 0;
    var swung = !!st.swung;
    var windP = st.phase === "wind" ? Math.min(1, st.windT / WIND) : 0;
    var pitchP = st.phase === "pitch" ? Math.min(1, st.u || 0) : 0;
    /* Expressive stance / stride / swing pose */
    var breathe = swung ? 0 : Math.sin(t * 3.4) * 2.5;
    var load = st.phase === "wind" ? Math.sin(windP * Math.PI) * 5 : 0;
    var stride = st.phase === "pitch" ? Math.min(1, pitchP * 1.4) * 14 : (swung ? 18 : 0);
    var squashX = swung && st.freeze > 0 ? 1.07 : 1;
    var squashY = swung && st.freeze > 0 ? 0.94 : 1;
    var batAng = swung ? 1.38 : (-0.54 + Math.sin(t * 5.0) * 0.11 - load * 0.03);
    var smear = swung && (st.result === "perfect" || st.result === "good") ? 1 : (swung ? 0.45 : 0);
    ctx.save();
    ctx.translate(362, 532);
    /* Soft directional clay shadow */
    ctx.fillStyle = "rgba(26,14,6,0.34)";
    ctx.beginPath();
    ctx.ellipse(6 + stride * 0.35, 3, 46 + stride * 0.35, 11, 0, 0, 6.3);
    ctx.fill();
    ctx.scale(squashX, squashY);
    /* Back leg (planted power leg) */
    drawCapsuleLimb(ctx, -18, -38 + breathe * 0.4, -28, -4, 11.5, 8.2, mine.pants, ink);
    /* Front leg (bent knee, strides toward pitcher) */
    drawCapsuleLimb(ctx, 14, -38 + breathe * 0.4, 24 + stride, -4, 11.5, 8.2, mine.pants, ink);
    /* Pants side piping */
    ctx.strokeStyle = mine.secondary || "#ffd23f";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-26, -34 + breathe * 0.4); ctx.lineTo(-34, -8);
    ctx.moveTo(22, -34 + breathe * 0.4); ctx.lineTo(31 + stride, -8);
    ctx.stroke();
    /* High stirrup socks */
    ctx.fillStyle = mine.primary;
    ctx.fillRect(-35, -14, 13, 10);
    ctx.fillRect(18 + stride, -14, 13, 10);
    /* Two-tone cleats planted inside batter's box */
    drawCleat(ctx, -28, 0, 1, 1.35, mine.helmet || mine.primary, mine.secondary);
    drawCleat(ctx, 25 + stride, 0, 1, 1.35, mine.helmet || mine.primary, mine.secondary);
    /* Upper body group (breathes & loads smoothly) */
    ctx.save();
    ctx.translate(load * -0.5, breathe);
    /* Bat behind shoulder in ready stance so #7 is 100% clear */
    if (!swung) {
      drawMapleBat(ctx, -24, -72, batAng, 1.04, 0);
    }
    /* Sculpted athletic torso with clipped cel shade, raglan trim & crisp outer outline */
    function bTorsoPath() {
      ctx.beginPath();
      ctx.moveTo(-34, -98);
      ctx.quadraticCurveTo(0, -104, 34, -98);
      ctx.lineTo(25, -36);
      ctx.lineTo(-25, -36);
      ctx.closePath();
    }
    ctx.save();
    bTorsoPath();
    ctx.fillStyle = mine.primary;
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = "rgba(0,0,0,0.16)";
    ctx.fillRect(-36, -106, 24, 72);
    ctx.fillStyle = "rgba(255,246,214,0.24)";
    ctx.fillRect(16, -106, 22, 72);
    ctx.fillStyle = mine.secondary || "#ffd23f";
    ctx.fillRect(-35, -96, 11, 24);
    ctx.fillRect(24, -96, 11, 24);
    ctx.fillRect(-26, -50, 52, 5);
    ctx.restore();
    bTorsoPath();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.8;
    ctx.lineJoin = "round";
    ctx.stroke();
    /* Waist belt with silver buckle */
    ctx.fillStyle = "#182030";
    ctx.fillRect(-25, -43, 50, 7.5);
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(-6, -43, 12, 7.5);
    /* Clearly legible hero #7 (low-center, completely clear of arms/bat) */
    ctx.font = "900 28px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 4;
    ctx.strokeStyle = inkStroke(mine.number);
    ctx.strokeText("7", 0, -64);
    ctx.fillStyle = mine.number || "#fff";
    ctx.fillText("7", 0, -64);
    /* Neck & jawline (no floating head circle) */
    ctx.fillStyle = "#e8be98";
    ctx.beginPath();
    ctx.moveTo(-10, -102); ctx.lineTo(10, -102); ctx.lineTo(11, -112); ctx.lineTo(-11, -112); ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    /* Head facing pitcher */
    ctx.fillStyle = "#f0cba6";
    ctx.beginPath();
    ctx.arc(2, -124, 21, 0, 6.3);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    /* Sculpted batting helmet with ear flap + visor brim + specular sheen */
    ctx.fillStyle = mine.helmet || mine.primary;
    ctx.beginPath();
    ctx.arc(0, -127, 23.5, Math.PI * 0.92, Math.PI * 2.02);
    ctx.lineTo(24, -124);
    ctx.lineTo(-14, -124);
    ctx.quadraticCurveTo(-22, -116, -21, -109);
    ctx.lineTo(-24, -118);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    /* Visor brim pointing toward pitcher */
    ctx.fillStyle = "#141824";
    ctx.beginPath();
    ctx.moveTo(6, -128);
    ctx.lineTo(35, -125);
    ctx.lineTo(35, -120);
    ctx.lineTo(6, -122);
    ctx.closePath();
    ctx.fill();
    /* Helmet specular highlight arc */
    ctx.strokeStyle = "rgba(255,255,255,0.42)";
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, -127, 17, Math.PI * 1.15, Math.PI * 1.62);
    ctx.stroke();
    /* Articulated shoulders, elbows, forearms & batting gloves gripping handle */
    if (!swung) {
      drawCapsuleLimb(ctx, -29, -89, -36, -82, 8, 6.5, mine.primary, ink);
      drawCapsuleLimb(ctx, -36, -82, -25, -88, 6.2, 5.2, "#f0cba6", ink);
      drawCapsuleLimb(ctx, 28, -89, 14, -84, 7.6, 6.2, mine.primary, ink);
      drawCapsuleLimb(ctx, 14, -84, -20, -86, 5.8, 4.8, "#f0cba6", ink);
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.arc(-22, -87, 6.4, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      drawMapleBat(ctx, 30, -68, batAng, 1.06, smear);
      drawCapsuleLimb(ctx, -28, -88, 12, -72, 8, 6.5, mine.primary, ink);
      drawCapsuleLimb(ctx, 12, -72, 30, -68, 6.2, 5.2, "#f0cba6", ink);
      drawCapsuleLimb(ctx, 28, -88, 38, -74, 8, 6.5, mine.primary, ink);
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.arc(30, -68, 6.5, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
  }
  function drawBall(ctx, x, y, r) {
    ctx.save();
    var grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.75, "#f4f6f9");
    grad.addColorStop(1, "#cfd8e3");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 6.3);
    ctx.fill();
    ctx.strokeStyle = "#141824";
    ctx.lineWidth = Math.max(1, r * 0.08);
    ctx.stroke();
    ctx.strokeStyle = "#d82800";
    ctx.lineWidth = Math.max(1.4, r * 0.13);
    ctx.setLineDash([Math.max(1.5, r * 0.22), Math.max(1, r * 0.14)]);
    ctx.beginPath();
    ctx.arc(x, y, r * 0.62, 0.5, 2.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.62, 3.6, 5.6);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.beginPath();
    ctx.ellipse(x - r * 0.32, y - r * 0.34, r * 0.22, r * 0.13, -0.5, 0, 6.3);
    ctx.fill();
    ctx.restore();
  }
  function drawStadiumBackdrop(ctx, t, hrBounce, opp, mine, topY, wallY) {
    /* Sunlit sky gradient */
    var sky = ctx.createLinearGradient(0, topY, 0, wallY);
    sky.addColorStop(0, "#193a78");
    sky.addColorStop(0.45, "#3b7ec9");
    sky.addColorStop(0.78, "#f0a96b");
    sky.addColorStop(1, "#ffe5b4");
    ctx.fillStyle = sky;
    ctx.fillRect(0, topY, 960, wallY - topY);
    /* Soft cumulus clouds drifting subtly */
    ctx.fillStyle = "rgba(255,255,255,0.78)";
    var drift = (t * 6) % 960;
    [[140, 56, 36], [420, 48, 44], [760, 54, 40]].forEach(function (cl) {
      var cx = (cl[0] + drift * 0.35) % 1060 - 50;
      ctx.beginPath();
      ctx.arc(cx, cl[1], cl[2] * 0.45, 0, 6.3);
      ctx.arc(cx + cl[2] * 0.38, cl[1] - 4, cl[2] * 0.52, 0, 6.3);
      ctx.arc(cx + cl[2] * 0.78, cl[1] + 2, cl[2] * 0.38, 0, 6.3);
      ctx.fill();
    });
    /* Distant stadium light towers with warm halo flares */
    [98, 862].forEach(function (tx) {
      ctx.fillStyle = "#334155";
      ctx.fillRect(tx - 4, topY + 2, 8, wallY - topY - 4);
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(tx - 18, topY + 4, 36, 14);
      var pulse = hrBounce > 0 ? (0.72 + Math.abs(Math.sin(t * 12)) * 0.28) : 0.65;
      var glow = ctx.createRadialGradient(tx, topY + 11, 4, tx, topY + 11, hrBounce > 0 ? 78 : 56);
      glow.addColorStop(0, "rgba(255,248,200," + pulse + ")");
      glow.addColorStop(0.45, "rgba(255,232,160,0.22)");
      glow.addColorStop(1, "rgba(255,232,160,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(tx, topY + 11, hrBounce > 0 ? 78 : 56, 0, 6.3);
      ctx.fill();
      ctx.fillStyle = "#fff9d6";
      for (var li = -12; li <= 12; li += 8) ctx.fillRect(tx + li - 2, topY + 7, 4, 7);
    });
    /* Bleacher backing + dense staggered NES-inspired cheering fan silhouettes */
    ctx.fillStyle = "#101b33";
    ctx.fillRect(0, topY + 18, 960, wallY - topY - 18);
    ctx.save();
    var shirtCols = [opp.primary, "#f8fafc", mine.primary, "#ffd23f", "#38bdf8", "#ef4444", "#a78bfa", "#34d399"];
    var skinCols = ["#f2c9a0", "#d49c6e", "#a66c44", "#fde68a", "#c68642"];
    var rows = Math.max(4, Math.floor((wallY - topY - 20) / 11));
    for (var r = 0; r < rows; r++) {
      var ry = topY + 24 + r * 11;
      ctx.fillStyle = r % 2 === 0 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.18)";
      ctx.fillRect(0, ry - 3, 960, 11);
      for (var fx = (r % 2) * 6; fx < 960; fx += 12) {
        var h = ((fx * 37 + r * 91) & 255);
        var hop = hrBounce > 0 ? Math.abs(Math.sin(t * 14 + h * 0.1)) * 5 : (Math.sin(t * 2.2 + h * 0.07) > 0.85 ? 1.5 : 0);
        var by = ry - hop;
        ctx.fillStyle = shirtCols[h % shirtCols.length];
        ctx.fillRect(fx + 1, by + 2, 10, 7);
        ctx.fillStyle = skinCols[(h >> 3) % skinCols.length];
        ctx.beginPath();
        ctx.arc(fx + 6, by + 0.5, 3.2, 0, 6.3);
        ctx.fill();
        if (h % 3 === 0) {
          ctx.fillStyle = (h % 4 === 0) ? opp.primary : mine.primary;
          ctx.fillRect(fx + 3, by - 3.2, 6, 2.5);
        }
      }
    }
    ctx.restore();
    /* Waving team pennants along upper deck rail */
    for (var pi = 0; pi < 9; pi++) {
      var px = 56 + pi * 106;
      var wave = Math.sin(t * 4.5 + pi * 1.1) * 3;
      ctx.fillStyle = "#cbd5e1";
      ctx.fillRect(px, topY + 4, 2, 16);
      ctx.fillStyle = pi % 3 === 0 ? (opp.secondary || "#ffd23f") : mine.primary;
      ctx.beginPath();
      ctx.moveTo(px + 2, topY + 4);
      ctx.lineTo(px + 22, topY + 8 + wave);
      ctx.lineTo(px + 2, topY + 13);
      ctx.closePath();
      ctx.fill();
    }
  }
  function drawUmpire(ctx, x, y, sc) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    ctx.fillStyle = "rgba(0,0,0,0.38)";
    ctx.beginPath();
    ctx.ellipse(0, 18, 18, 5.5, 0, 0, 6.3);
    ctx.fill();
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(-10, 4, 8, 14);
    ctx.fillRect(2, 4, 8, 14);
    ctx.fillStyle = "#38bdf8";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(-13, -14, 26, 20);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(-10, -10, 20, 12);
    ctx.fillStyle = "#f2c9a0";
    ctx.beginPath(); ctx.arc(0, -20, 7.5, 0, 6.3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(-9, -28, 18, 6);
    ctx.fillRect(-7, -23, 14, 3);
    ctx.restore();
  }
  function drawTossedBat(ctx, t) {
    ctx.save();
    var p = Math.min(1, Math.max(0, 1 - t));
    var bx = 420 - p * 26;
    var by = 508 + p * 38 - Math.sin(p * Math.PI) * 28;
    ctx.translate(bx, by);
    ctx.rotate(-0.8 + p * 7.2);
    ctx.fillStyle = "#d4a373";
    ctx.strokeStyle = "#141824";
    ctx.lineWidth = 2;
    ctx.fillRect(-26, -3.5, 52, 7);
    ctx.strokeRect(-26, -3.5, 52, 7);
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(-26, -2.5, 14, 5);
    ctx.restore();
  }
  function drawCelebratingTeammates(ctx, mine, animT) {
    [[232, 488], [268, 512]].forEach(function (pos, i) {
      var hop = Math.abs(Math.sin(animT * 10 + i * 1.4)) * 8;
      ctx.save();
      ctx.translate(pos[0], pos[1] - hop);
      ctx.fillStyle = "rgba(0,0,0,0.34)";
      ctx.beginPath(); ctx.ellipse(0, 22 + hop, 14, 4.5, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(-7, 6, 5, 16);
      ctx.fillRect(2, 6, 5, 16);
      ctx.fillStyle = mine.primary;
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 2;
      ctx.fillRect(-10, -12, 20, 19);
      ctx.strokeRect(-10, -12, 20, 19);
      ctx.fillRect(-16, -24, 6, 14);
      ctx.fillRect(10, -24, 6, 14);
      ctx.fillStyle = "#f2c9a0";
      ctx.beginPath(); ctx.arc(0, -18, 6.5, 0, 6.3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = mine.primary;
      ctx.fillRect(-7, -25, 14, 5);
      ctx.restore();
    });
  }
  function drawBroadcastCard(ctx, x, y, w, h, title, lines, accent) {
    ctx.save();
    round(ctx, x, y, w, h, 8, "#05070e");
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    ctx.strokeStyle = accent || "#ffd23f";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);
    ctx.fillStyle = accent || "#ffd23f";
    ctx.font = "900 13px Trebuchet MS, monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(title, x + 12, y + 10);
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 14px Trebuchet MS, monospace";
    for (var i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], x + 12, y + 30 + i * 19);
    }
    ctx.restore();
  }
  function drawMiniDiamond(ctx, st, x, y) {
    var w = 112, h = 92;
    ctx.save();
    round(ctx, x, y, w, h, 8, "rgba(8,14,28,0.98)");
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
    ctx.fillStyle = "#166534";
    ctx.beginPath();
    ctx.moveTo(x + 56, y + 76);
    ctx.lineTo(x + 16, y + 36);
    ctx.quadraticCurveTo(x + 56, y + 8, x + 96, y + 36);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + 56, y + 72);
    ctx.lineTo(x + 82, y + 48);
    ctx.lineTo(x + 56, y + 24);
    ctx.lineTo(x + 30, y + 48);
    ctx.closePath();
    ctx.stroke();
    [[56, 72], [82, 48], [56, 24], [30, 48]].forEach(function (b) {
      ctx.fillStyle = (st.view === "outfield" && st.result === "perfect") ? "#ffd23f" : "#f8fafc";
      ctx.fillRect(x + b[0] - 3, y + b[1] - 3, 6, 6);
    });
    for (var oi = 0; oi < 3; oi++) {
      ctx.fillStyle = oi < st.outs ? "#ef4444" : "rgba(255,255,255,0.22)";
      ctx.beginPath(); ctx.arc(x + 40 + oi * 16, y + 84, 3.5, 0, 6.3); ctx.fill();
    }
    ctx.restore();
  }
  function drawJumbotronEnd(st, ctx) {
    var kits = uniforms(st);
    var opp = kits.field, mine = kits.batter;
    ctx.fillStyle = "#081226";
    ctx.fillRect(0, 0, 960, 600);
    [130, 830].forEach(function (tx) {
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(tx - 6, 28, 12, 340);
      ctx.fillStyle = "#334155";
      ctx.fillRect(tx - 38, 22, 76, 36);
      var gl = ctx.createRadialGradient(tx, 40, 8, tx, 40, 120);
      gl.addColorStop(0, "rgba(255,250,210,0.85)");
      gl.addColorStop(1, "rgba(255,250,210,0)");
      ctx.fillStyle = gl;
      ctx.beginPath(); ctx.arc(tx, 40, 120, 0, 6.3); ctx.fill();
      ctx.fillStyle = "#fffbeb";
      for (var r = 0; r < 3; r++) for (var c = 0; c < 6; c++) ctx.fillRect(tx - 30 + c * 11, 28 + r * 9, 7, 5);
    });
    var cols = [mine.primary, opp.primary, "#f8fafc", "#ffd23f", "#38bdf8", "#ef4444"];
    for (var y = 390; y < 600; y += 16) {
      ctx.fillStyle = y % 32 === 0 ? "#0f172a" : "#1e293b";
      ctx.fillRect(0, y, 960, 16);
      for (var x = 8; x < 960; x += 14) {
        var h = (x * 19 + y * 31) & 255;
        ctx.fillStyle = cols[h % cols.length];
        ctx.fillRect(x, y + 5, 10, 9);
        ctx.fillStyle = "#f2c9a0";
        ctx.beginPath(); ctx.arc(x + 5, y + 3, 3.2, 0, 6.3); ctx.fill();
      }
    }
    [[210, mine.primary], [750, opp.primary]].forEach(function (fl) {
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(fl[0], 54, 4, 62);
      ctx.fillStyle = fl[1];
      ctx.beginPath(); ctx.moveTo(fl[0] + 4, 58); ctx.lineTo(fl[0] + 58, 72); ctx.lineTo(fl[0] + 4, 88); ctx.closePath(); ctx.fill();
    });
    var pkJ = parkOf(st);
    /* Top stadium name marquee plaque themed to home club */
    round(ctx, 290, 56, 380, 44, 10, pkJ.bezel);
    round(ctx, 297, 62, 366, 32, 7, "#070d18");
    ctx.fillStyle = "#f8fafc";
    ctx.font = "900 18px Trebuchet MS, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(pkJ.stadium, 480, 78);
    /* Outer team-themed bezel + dot-bulb marquee border */
    round(ctx, 130, 96, 700, 260, 18, pkJ.bezel);
    round(ctx, 142, 108, 676, 236, 12, "#070d18");
    for (var bx = 152; bx <= 808; bx += 22) {
      var lit = ((bx / 22) + Math.floor((st.animT || 0) * 4)) % 2 === 0;
      ctx.fillStyle = lit ? pkJ.bulbA : pkJ.bulbB;
      ctx.fillRect(bx - 2, 100, 4, 4);
      ctx.fillRect(bx - 2, 348, 4, 4);
    }
    ctx.fillStyle = "#ffd23f";
    ctx.font = "900 44px Trebuchet MS, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(st.hr >= 5 ? "★ HOME RUN KING! ★" : "★ FINAL DERBY ★", 480, 152);
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(180, 190, 600, 2);
    var jCols = [
      { label: "CLUB", val: mine.short, x: 222 },
      { label: "HR", val: String(st.hr), x: 344 },
      { label: "HITS", val: String(st.hits || st.hr), x: 428 },
      { label: "OUTS", val: String(st.outs), x: 516 },
      { label: "BEST FT", val: String(st.bestFeet || st.feet || 0), x: 618 },
      { label: "AVG MPH", val: String(st.hr > 0 ? Math.round((st.mphSum || 0) / st.hr) : (st.exitMph || 0)), x: 734 }
    ];
    ctx.font = "900 18px Trebuchet MS, monospace";
    ctx.fillStyle = "#7dd3fc";
    jCols.forEach(function (c) { ctx.fillText(c.label, c.x, 218); });
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 28px Trebuchet MS, monospace";
    jCols.forEach(function (c, i) {
      if (i === 0 && S.fitText) S.fitText(ctx, c.val, 128, 26, 14, "900");
      else ctx.font = "900 28px Trebuchet MS, monospace";
      ctx.fillText(c.val, c.x, 262);
    });
    ctx.fillStyle = "#ffd23f";
    ctx.font = "800 20px Trebuchet MS, monospace";
    ctx.fillText("SCORE " + st.score + "   ·   " + st.diffName.toUpperCase() + " MODE", 480, 314);
    if (st.hr >= 5) {
      ctx.save();
      [[240, 140, "#ffd23f"], [720, 150, "#38bdf8"], [480, 68, "#ff6b6b"]].forEach(function (fw, fi) {
        for (var sp = 0; sp < 10; sp++) {
          var ang = (sp / 10) * Math.PI * 2 + (st.animT || 0) * 0.8;
          var rad = 22 + ((Math.floor((st.animT || 0) * 20) + fi * 9) % 24);
          ctx.fillStyle = fw[2];
          ctx.fillRect(fw[0] + Math.cos(ang) * rad, fw[1] + Math.sin(ang) * rad, 4, 4);
        }
      });
      ctx.restore();
    }
  }
  function drawPlateView(st, ctx) {
    var kits = uniforms(st);
    var opp = kits.field;
    var mine = kits.batter;
    drawStadiumBackdrop(ctx, st.animT || 0, st.hrBounce || 0, opp, mine, 36, 114);
    var pk = parkOf(st);
    /* Padded outfield wall themed to home club (contrast-safe dark fill) */
    ctx.fillStyle = pk.wall;
    ctx.fillRect(0, 114, 960, 26);
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.lineWidth = 1.5;
    for (var wp = 0; wp < 960; wp += 48) {
      ctx.beginPath();
      ctx.moveTo(wp, 118);
      ctx.lineTo(wp, 140);
      ctx.stroke();
    }
    ctx.fillStyle = pk.wallCap;
    ctx.fillRect(0, 114, 960, 4);
    /* Dynamic retro ballpark signage plaques along outfield wall */
    [[175, 119, 150, 18, pk.plaqueBg, pk.wallCap, pk.park],
     [635, 119, 150, 18, pk.plaqueBg, pk.plaqueBorder, pk.est]].forEach(function (sg) {
      ctx.fillStyle = sg[4];
      ctx.fillRect(sg[0], sg[1], sg[2], sg[3]);
      ctx.strokeStyle = sg[5];
      ctx.lineWidth = 1.5;
      ctx.strokeRect(sg[0], sg[1], sg[2], sg[3]);
      ctx.fillStyle = "#f8fafc";
      ctx.font = "900 10px Trebuchet MS, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(sg[6], sg[0] + sg[2] / 2, sg[1] + sg[3] / 2 + 0.5);
    });
    /* Classic warm clay warning track strip along outfield wall base */
    ctx.fillStyle = "#a67647";
    ctx.fillRect(0, 140, 960, 11);
    ctx.fillStyle = "rgba(65,38,18,0.28)";
    for (var wt = 8; wt < 960; wt += 22) ctx.fillRect(wt, 143 + (wt % 3) * 2, 6, 2);
    ctx.fillStyle = "rgba(0,0,0,0.26)";
    ctx.fillRect(0, 140, 960, 4);
    ctx.fillStyle = "#fff";
    ctx.font = "800 14px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("330", 90, 129);
    ctx.fillText("380 FT", 480, 129);
    ctx.fillText("330", 870, 129);
    /* Cross-cut mowing stripes + sunlit radial warmth */
    ctx.fillStyle = "#1a8a40";
    ctx.fillRect(0, 140, 960, 460);
    for (var stripe = 0; stripe < 14; stripe++) {
      ctx.fillStyle = stripe % 2 ? "rgba(255,255,255,.065)" : "rgba(0,0,0,.065)";
      ctx.fillRect(stripe * 70, 140, 35, 460);
    }
    var turfSun = ctx.createRadialGradient(480, 340, 50, 480, 340, 520);
    turfSun.addColorStop(0, "rgba(255,250,205,0.12)");
    turfSun.addColorStop(1, "rgba(6,24,12,0.18)");
    ctx.fillStyle = turfSun;
    ctx.fillRect(0, 140, 960, 460);
    /* Perspective infield clay diamond & sweeping outer arc with raked bevel lip */
    ctx.fillStyle = "rgba(70,44,22,0.42)";
    ctx.beginPath();
    ctx.moveTo(480, 594);
    ctx.lineTo(154, 326);
    ctx.quadraticCurveTo(480, 148, 806, 326);
    ctx.closePath();
    ctx.fill();
    var clayGrad = ctx.createRadialGradient(480, 320, 40, 480, 360, 340);
    clayGrad.addColorStop(0, "#d8b482");
    clayGrad.addColorStop(0.55, "#c59660");
    clayGrad.addColorStop(1, "#a67543");
    ctx.fillStyle = clayGrad;
    ctx.beginPath();
    ctx.moveTo(480, 588);
    ctx.lineTo(166, 326);
    ctx.quadraticCurveTo(480, 156, 794, 326);
    ctx.closePath();
    ctx.fill();
    /* Subtle concentric raked clay lines along the outfield lip */
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(480, 588);
    ctx.lineTo(166, 326);
    ctx.quadraticCurveTo(480, 156, 794, 326);
    ctx.closePath();
    ctx.clip();
    ctx.strokeStyle = "rgba(255,235,200,0.22)";
    ctx.lineWidth = 2;
    for (var rk = 0; rk < 4; rk++) {
      ctx.beginPath();
      ctx.moveTo(166 + rk * 12, 326 + rk * 6);
      ctx.quadraticCurveTo(480, 166 + rk * 14, 794 - rk * 12, 326 + rk * 6);
      ctx.stroke();
    }
    /* Clay texture speckles & basepath wear */
    ctx.fillStyle = "rgba(96,58,28,0.20)";
    for (var isp = 0; isp < 64; isp++) {
      ctx.fillRect(210 + ((isp * 67) % 540), 205 + ((isp * 41) % 355), (isp % 3 === 0 ? 7 : 4), 2.5);
    }
    ctx.restore();
    /* Inner infield grass diamond with crisp diagonal mowing stripes & turf cut bevel */
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(480, 490);
    ctx.lineTo(252, 326);
    ctx.lineTo(480, 208);
    ctx.lineTo(708, 326);
    ctx.closePath();
    ctx.fillStyle = "#1c8f41";
    ctx.fill();
    ctx.save();
    ctx.clip();
    for (var dm = -360; dm < 460; dm += 32) {
      ctx.fillStyle = ((dm / 32) & 1) ? "rgba(255,255,210,0.095)" : "rgba(4,28,12,0.095)";
      ctx.beginPath();
      ctx.moveTo(480 + dm, 190);
      ctx.lineTo(480 + dm + 16, 190);
      ctx.lineTo(480 + dm + 146, 510);
      ctx.lineTo(480 + dm + 130, 510);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    /* Turf-to-clay beveled edge highlight (re-trace diamond path after mowing stripe clip) */
    ctx.beginPath();
    ctx.moveTo(480, 490);
    ctx.lineTo(252, 326);
    ctx.lineTo(480, 208);
    ctx.lineTo(708, 326);
    ctx.closePath();
    ctx.strokeStyle = "rgba(62,38,18,0.48)";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = "rgba(180,235,165,0.28)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
    /* Home-plate clay apron with warm radial shading & worn batter scuffs */
    var plateClay = ctx.createRadialGradient(480, 532, 24, 480, 536, 232);
    plateClay.addColorStop(0, "#d4ae79");
    plateClay.addColorStop(0.7, "#bd915a");
    plateClay.addColorStop(1, "#9f723e");
    ctx.fillStyle = plateClay;
    ctx.beginPath();
    ctx.ellipse(480, 536, 234, 64, 0, 0, 6.3);
    ctx.fill();
    ctx.strokeStyle = "rgba(70,44,22,0.34)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = "rgba(86,52,24,0.26)";
    for (var sp = 0; sp < 42; sp++) {
      ctx.fillRect(298 + ((sp * 53) % 364), 494 + ((sp * 29) % 72), (sp % 2 ? 6 : 4), 2.8);
    }
    /* Pitcher's raised dirt apron ring */
    ctx.fillStyle = "rgba(68,42,20,0.42)";
    ctx.beginPath();
    ctx.ellipse(480, 270, 74, 23, 0, 0, 6.3);
    ctx.fill();
    var mRing = ctx.createRadialGradient(480, 266, 8, 480, 268, 68);
    mRing.addColorStop(0, "#dfb985");
    mRing.addColorStop(1, "#a87643");
    ctx.fillStyle = mRing;
    ctx.beginPath();
    ctx.ellipse(480, 268, 68, 20, 0, 0, 6.3);
    ctx.fill();
    /* Tall golden foul poles with subtle netting */
    [[26, 114], [934, 114]].forEach(function (fp) {
      ctx.save();
      ctx.fillStyle = "#facc15";
      ctx.fillRect(fp[0] - 2.5, fp[1] - 66, 5, 72);
      ctx.fillStyle = "rgba(254,240,138,0.28)";
      ctx.fillRect(fp[0] + (fp[0] < 480 ? 2.5 : -10.5), fp[1] - 62, 8, 60);
      ctx.restore();
    });
    /* Foul lines anchored to back tip of home plate (480, 536) through 3B & 1B */
    ctx.strokeStyle = "rgba(255,255,255,.92)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(480, 536);
    ctx.lineTo(28, 156);
    ctx.moveTo(480, 536);
    ctx.lineTo(932, 156);
    ctx.stroke();
    /* Crisp perspective white bases (1B, 2B, 3B) with thickness & sun-cast shadow */
    function drawBag(bx, by, bw, bh) {
      ctx.fillStyle = "rgba(20,16,10,0.28)";
      ctx.beginPath();
      ctx.moveTo(bx + 3, by - bh + 2);
      ctx.lineTo(bx + bw + 4, by + 2);
      ctx.lineTo(bx + 3, by + bh + 3);
      ctx.lineTo(bx - bw + 2, by + 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#cbd5e1";
      ctx.beginPath();
      ctx.moveTo(bx - bw, by);
      ctx.lineTo(bx, by + bh);
      ctx.lineTo(bx + bw, by);
      ctx.lineTo(bx + bw, by + 3.5);
      ctx.lineTo(bx, by + bh + 3.5);
      ctx.lineTo(bx - bw, by + 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.moveTo(bx, by - bh);
      ctx.lineTo(bx + bw, by);
      ctx.lineTo(bx, by + bh);
      ctx.lineTo(bx - bw, by);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#141824";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    drawBag(228, 326, 17, 8.5);
    drawBag(480, 202, 14, 7);
    drawBag(732, 326, 17, 8.5);
    /* fielders, small in the distance, facing home — #8 separated from pitcher #1 */
    drawFielder(ctx, 565, 164, 0.72, opp, 8);
    drawFielder(ctx, 270, 188, 0.74, opp, 9);
    drawFielder(ctx, 690, 188, 0.74, opp, 6);
    drawFielder(ctx, 376, 232, 0.84, opp, 4);
    drawFielder(ctx, 584, 232, 0.84, opp, 5);
    drawFielder(ctx, 214, 308, 0.94, opp, 3);
    drawFielder(ctx, 746, 308, 0.94, opp, 2);
    /* shaded raised mound slope with crisp white pitching rubber & cleat marks */
    ctx.fillStyle = "rgba(42,24,10,0.36)";
    ctx.beginPath();
    ctx.ellipse(480, 271, 46, 15.5, 0, 0, 6.3);
    ctx.fill();
    var mSlope = ctx.createRadialGradient(476, 264, 4, 480, 268, 44);
    mSlope.addColorStop(0, "#dfbc8a");
    mSlope.addColorStop(0.65, "#b37c47");
    mSlope.addColorStop(1, "#855228");
    ctx.fillStyle = mSlope;
    ctx.beginPath();
    ctx.ellipse(480, 268, 44, 14.5, 0, 0, 6.3);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.beginPath();
    ctx.ellipse(480, 265, 26, 7, 0, 0, 6.3);
    ctx.fill();
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(465, 264, 30, 5.5);
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(466, 263, 28, 4.2);
    ctx.fillStyle = "rgba(60,34,14,0.34)";
    ctx.fillRect(471, 273, 7, 3.2);
    ctx.fillRect(485, 275, 7, 3.2);
    drawPitcher(ctx, st, opp);
    /* home plate and the two batter boxes (catcher #2 squats behind plate at y=586) */
    ctx.strokeStyle = "rgba(255,255,255,.85)";
    ctx.lineWidth = 3;
    ctx.strokeRect(300, 462, 148, 84);
    ctx.strokeRect(512, 462, 148, 84);
    ctx.fillStyle = "#cbd5e1";
    ctx.beginPath();
    ctx.moveTo(458, 508);
    ctx.lineTo(502, 508);
    ctx.lineTo(502, 524);
    ctx.lineTo(480, 540);
    ctx.lineTo(458, 524);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.moveTo(458, 504);
    ctx.lineTo(502, 504);
    ctx.lineTo(502, 520);
    ctx.lineTo(480, 536);
    ctx.lineTo(458, 520);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#141824";
    ctx.lineWidth = 2;
    ctx.stroke();
    if (st.boxInset) {
      ctx.save();
      ctx.strokeStyle = "#f8fafc";
      ctx.lineWidth = 4;
      ctx.strokeRect(272, 412, 416, 176);
      ctx.restore();
    }
    drawUmpire(ctx, 518, 578, 0.92);
    drawCatcher(ctx, opp);
    drawHeroBatter(ctx, st, mine);
    if (st.batToss && st.batToss > 0 && st.phase === "result") {
      ctx.save();
      var dustA = Math.min(0.45, st.batToss * 0.45);
      ctx.fillStyle = "rgba(248,250,252," + dustA.toFixed(2) + ")";
      for (var di = 0; di < 6; di++) {
        ctx.beginPath();
        ctx.arc(388 + di * 14 - st.batToss * 18, 526 - (di % 2) * 8 - (1 - st.batToss) * 14, 9 + (1 - st.batToss) * 10, 0, 6.3);
        ctx.fill();
      }
      ctx.restore();
      drawTossedBat(ctx, st.batToss);
    }
    if (st.celebT && st.celebT > 0 && st.phase === "result" && st.result === "perfect") drawCelebratingTeammates(ctx, mine, st.animT || 0);
    /* subtle strike-zone frame clearly above catcher #2 */
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,.42)";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.strokeRect(430, 424, 100, 62);
    ctx.restore();
    if (st.phase === "pitch" || (st.phase === "result" && st.view !== "outfield" && st.result !== "take")) {
      if (st.ballTrail && st.ballTrail.length > 1) {
        ctx.save();
        for (var ti = 0; ti < st.ballTrail.length; ti++) {
          var bt = st.ballTrail[ti];
          ctx.globalAlpha = (ti + 1) / st.ballTrail.length * 0.25;
          ctx.fillStyle = "#fff8dc";
          ctx.beginPath();
          ctx.arc(bt.x, bt.y, bt.r * 0.72, 0, 6.3);
          ctx.fill();
        }
        ctx.restore();
      }
      var depth = Math.min(1, Math.max(0, st.u));
      var ballX = 480 + st.bx * (30 + depth * 90);
      var ballY = 210 + depth * 246;
      var rad = 4 + depth * 18;
      if (st.phase === "result" && st.result === "perfect") {
        ctx.save();
        ctx.strokeStyle = "rgba(255,244,170,0.85)";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(ballX, ballY, 26 + Math.abs(Math.sin((st.animT || 0) * 14)) * 14, 0, 6.3);
        ctx.stroke();
        ctx.strokeStyle = "#ffd23f";
        ctx.lineWidth = 3;
        for (var sk = 0; sk < 8; sk++) {
          var sa = sk * Math.PI / 4 + 0.25;
          ctx.beginPath();
          ctx.moveTo(ballX + Math.cos(sa) * 16, ballY + Math.sin(sa) * 16);
          ctx.lineTo(ballX + Math.cos(sa) * 34, ballY + Math.sin(sa) * 34);
          ctx.stroke();
        }
        ctx.restore();
      }
      drawBall(ctx, ballX, ballY, rad);
      if (st.phase === "pitch") {
        var ring = 10 + (1 - depth) * 54;
        ctx.strokeStyle = Math.abs(1 - depth) < 0.08 ? "#7dff9b" : "#fff";
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(480 + st.aimX * 80, 456 + st.aimY * 24, ring, 0, 6.3);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = "#ffd23f";
    ctx.lineWidth = 3;
    var mx = 480 + st.aimX * 80, my = 456 + st.aimY * 24;
    ctx.beginPath();
    ctx.moveTo(mx - 14, my); ctx.lineTo(mx + 14, my);
    ctx.moveTo(mx, my - 14); ctx.lineTo(mx, my + 14);
    ctx.stroke();
    if (st.showTell && st.phase === "wind") {
      round(ctx, 104, 148, 196, 36, 10, "#ffd23f");
      ctx.fillStyle = "#0d2748";
      ctx.font = "800 18px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(st.tellV.toUpperCase() + "   " + st.tellH.toUpperCase(), 202, 166);
    }
  }
  function drawOutfield(st, ctx) {
    var opp = uniforms(st).field;
    drawStadiumBackdrop(ctx, st.animT || 0, st.hrBounce || 0, opp, uniforms(st).batter, 36, 136);
    ctx.fillStyle = "#1a7a3a";
    ctx.fillRect(0, 132, 960, 468);
    for (var y = 176; y < 600; y += 26) {
      ctx.fillStyle = ((y / 26) | 0) % 2 ? "rgba(255,255,255,.065)" : "rgba(0,0,0,.065)";
      ctx.fillRect(0, y, 960, 13);
    }
    var pkOf = parkOf(st);
    ctx.strokeStyle = pkOf.wall;
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(0, 196);
    ctx.quadraticCurveTo(480, 148, 960, 196);
    ctx.stroke();
    ctx.strokeStyle = pkOf.wallCap;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 187);
    ctx.quadraticCurveTo(480, 139, 960, 187);
    ctx.stroke();
    ctx.fillStyle = "#ffd23f";
    ctx.font = "800 15px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("330", 88, 186);
    ctx.fillText("380", 480, 162);
    ctx.fillText("330", 872, 186);
    var t = Math.max(0, Math.min(1, st.fly));
    var bx = 200 + t * 520;
    var by = 500 - Math.sin(t * Math.PI) * 390;
    ctx.fillStyle = "rgba(0,0,0,.25)";
    ctx.beginPath();
    ctx.ellipse(bx, 500, 16, 5, 0, 0, 6.3);
    ctx.fill();
    drawFielder(ctx, 240, 400, 1.4, opp, 7);
    drawFielder(ctx, 470, 370, 1.45, opp, 8);
    drawFielder(ctx, 720, 400, 1.4, opp, 9);
    ctx.save();
    for (var ot = 1; ot <= 5; ot++) {
      var tt = Math.max(0, t - ot * 0.045);
      ctx.globalAlpha = 0.35 - ot * 0.06;
      ctx.fillStyle = "#fff8dc";
      ctx.beginPath();
      ctx.arc(200 + tt * 520, 500 - Math.sin(tt * Math.PI) * 390, Math.max(4, 18 - ot * 2.5), 0, 6.3);
      ctx.fill();
    }
    ctx.restore();
    drawBall(ctx, bx, by, 22);
    round(ctx, 620, 146, 300, 42, 10, "#ffd23f");
    ctx.fillStyle = "#0d2748";
    ctx.font = "800 20px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(st.hitPopup || (st.feet + " FT"), 770, 167);
    if (st.result === "perfect" && st.feet >= 400) {
      ctx.save();
      var cCols2 = ["#ffd23f", "#ffffff", "#ff6b6b", "#38bdf8", "#7dff9b"];
      for (var ci2 = 0; ci2 < 34; ci2++) {
        var cx2 = 80 + ((ci2 * 73 + Math.floor((st.animT || 0) * 55)) % 800);
        var cy2 = 72 + ((ci2 * 49 + Math.floor((st.animT || 0) * 80)) % 210);
        ctx.fillStyle = cCols2[ci2 % cCols2.length];
        ctx.fillRect(cx2, cy2, ci2 % 3 === 0 ? 8 : 5, 4);
      }
      ctx.restore();
    }
  }
  function drawMode(st, ctx) {
    ctx.fillStyle = "#0d2748";
    ctx.fillRect(0, 0, 960, 600);
    ctx.fillStyle = "#ffd23f";
    ctx.font = "800 36px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("PICK A GAME", 480, 80);
    [["DERBY", "Home runs only"], ["GAME", "3 innings"]].forEach(function (card, i) {
      var x = 80 + i * 420;
      var on = (st.cursor || 0) === i;
      ctx.fillStyle = on ? "#ffd23f" : "#16324f";
      ctx.fillRect(x, 160, 380, 280);
      ctx.fillStyle = on ? "#0d2748" : "#ffd23f";
      ctx.font = "800 40px Trebuchet MS, sans-serif";
      ctx.fillText(card[0], x + 190, 280);
      ctx.font = "700 22px Trebuchet MS, sans-serif";
      ctx.fillText(card[1], x + 190, 340);
    });
  }
  function draw(st, ctx) {
    if (st.phase === "mode") { drawMode(st, ctx); return; }
    if ((st.phase === "teams" || st.phase === "opp") && S.drawBallTeamSelect) {
      S.drawBallTeamSelect(ctx, {
        step: st.phase,
        cursor: st.cursor || 0,
        homeId: st.team || "gulls",
        autoId: st.autoOppId || "",
        modeLabel: "HOME RUN DERBY"
      });
      return;
    }
    if (st.over) { drawJumbotronEnd(st, ctx); return; }
    ctx.fillStyle = "#20205c";
    ctx.fillRect(0, 0, 960, 600);
    if (st.view === "outfield") drawOutfield(st, ctx);
    else if (!(root.CASportsStadium && root.CASportsStadium.enabled && root.CASportsStadium.enabled() && root.CASportsStadium.render({ phase: st.swung ? "bat" : "wind", clubId: st.team || "gulls", oppId: st.oppId || "gladiators", home: st.score || 0, away: 0, inning: 1, swung: !!st.swung, windT: st.windT || 0, pitchT: st.pitchT || 0, u: st.u || 0, locX: st.locX || 0, playKind: st.result === "hr" ? "hr" : "" }, ctx))) drawPlateView(st, ctx);
    var kitsNow = uniforms(st);
    var mineName = kitsNow.batter.short;
    var oppName = kitsNow.field.short;
    ctx.fillStyle = "#0d2748";
    ctx.fillRect(0, 0, 960, 36);
    ctx.fillStyle = "#ffd23f";
    ctx.font = "800 18px Trebuchet MS, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("DERBY", 12, 18);
    ctx.font = "800 13px Trebuchet MS, sans-serif";
    var mineTag = mineName;
    var oppTag = oppName;
    var mineW = Math.min(160, ctx.measureText(mineTag).width + 16);
    var oppW = Math.min(180, ctx.measureText(oppTag).width + 16);
    var tagX = 480 - (mineW + oppW + 28) / 2;
    round(ctx, tagX, 6, mineW, 24, 8, kitsNow.batter.primary);
    ctx.fillStyle = kitsNow.batter.number;
    ctx.textAlign = "center";
    ctx.fillText(mineTag, tagX + mineW / 2, 18);
    ctx.fillStyle = "#ffd23f";
    ctx.fillText("VS", tagX + mineW + 14, 18);
    round(ctx, tagX + mineW + 28, 6, oppW, 24, 8, kitsNow.field.primary);
    ctx.fillStyle = kitsNow.field.number;
    ctx.fillText(oppTag, tagX + mineW + 28 + oppW / 2, 18);
    ctx.textAlign = "right";
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 14px Trebuchet MS, sans-serif";
    ctx.fillText(st.diffName.toUpperCase() + "  OUTS " + st.outs + "  HR " + st.hr, 948, 18);
    drawMiniDiamond(ctx, st, 836, 44);
    if (st.view !== "outfield") {
      var brBat = batStats(st);
      var brPit = pitStats(st);
      var pkHud = parkOf(st);
      drawBroadcastCard(ctx, 14, 482, 186, 96, "#7 " + mineName, [
        "POW " + brBat.power + "  CON " + brBat.contact + "  SPD " + brBat.speed,
        "HR: " + st.hr + "   OUT: " + st.outs,
        "BEST: " + (st.bestFeet || 0) + " FT"
      ], pkHud.wallCap);
      drawBroadcastCard(ctx, 760, 482, 186, 96, "#1 " + oppName, [
        "PIT " + brPit.pitch + " · DEF " + brPit.def,
        "PITCH: " + (st.tellV || "FAST").toUpperCase() + " " + (st.pitchMph || 84),
        "BOX: " + (st.boxInset ? "ON" : "OFF") + " (B)"
      ], pkHud.plaqueBorder);
    }
    if (st.msg && st.msgT > 0) {
      if (st.result === "perfect" && st.feet >= 400) {
        ctx.save();
        var cCols = ["#ffd23f", "#ffffff", "#ff6b6b", "#38bdf8", "#7dff9b"];
        for (var ci = 0; ci < 30; ci++) {
          var cx = 90 + ((ci * 83 + Math.floor((st.animT || 0) * 65)) % 780);
          var cy = 58 + ((ci * 53 + Math.floor((st.animT || 0) * 90)) % 220);
          ctx.fillStyle = cCols[ci % cCols.length];
          ctx.fillRect(cx, cy, ci % 3 === 0 ? 7 : 5, 4);
        }
        ctx.restore();
      }
      var isHr = st.msg === "HOME RUN";
      ctx.save();
      round(ctx, 300, 44, 360, 50, 12, "rgba(8,14,28,0.92)");
      ctx.strokeStyle = isHr ? "#ffd23f" : "#38bdf8";
      ctx.lineWidth = 3;
      ctx.strokeRect(303, 47, 354, 44);
      ctx.font = "900 32px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = isHr ? "#ffd23f" : "#ffffff";
      ctx.fillText(st.msg, 480, 69);
      ctx.restore();
    }
  }
  function round(ctx, x, y, w, h, r, fill) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function pose(g, kind) {
    var st = g.sim;
    if (kind === "teams") { st.phase = "teams"; st.over = false; st.cursor = Math.max(0, S.CLUBS.map(function (c) { return c.id; }).indexOf(st.team || "gulls")); return; }
    if (kind === "opp") { st.phase = "opp"; st.over = false; st.autoOppId = S.nearestClub(st.team || "gulls").id; st.cursor = Math.max(0, S.CLUBS.map(function (c) { return c.id; }).indexOf(st.visitor || st.autoOppId)); return; }
    if (kind === "end") { st.phase = "result"; st.over = true; st.hr = Math.max(5, st.hr || 0); st.outs = 3; st.hits = Math.max(7, st.hits || 0); st.bestFeet = Math.max(442, st.bestFeet || 0); st.mphSum = st.hr * 109; st.score = st.hr * 4 + 2; return; }
    if (kind === "tell") {
      beginWind(st);
      st.windT = 0.62;
      st.showTell = true;
      st.phase = "wind";
      return;
    }
    if (kind === "contact" || kind === "hr") {
      beginWind(st);
      st.kind = "fastball";
      st.dur = DURS.fastball;
      st.phase = "pitch";
      st.pitchT = st.dur;
      st.u = 1;
      st.aimed = false;
      st.power = false;
      st.locX = 0; st.locY = 0; st.bx = 0; st.by = 0;
      st.win = kind === "hr" ? WINDOWS.easy : st.win;
      if (kind === "hr") st.diffName = "easy";
      st.phase = "result";
      st.view = "outfield";
      st.swung = true;
      st.resultT = 4;
      st.msgT = 4;
      if (kind === "hr") {
        st.result = "perfect";
        st.fly = 0.55;
        st.feet = 428;
        st.hr = Math.max(1, st.hr);
        st.msg = "HOME RUN";
      } else {
        st.result = "good";
        st.fly = 0.42;
        st.feet = 402;
        st.msg = "CONTACT";
      }
    }
  }

  var idleT = 0;
  var game = {
    id: "baseball",
    title: "Home Run Derby",
    emoji: "\u26BE",
    blurb: "Time the swing. Four pitches.",
    time: 75,
    great: 10,
    outs: 3,
    bonus: function (n) { return n / 2.5; },
    how: "Swing as the ball reaches the plate. The ring shows when. W/Z and A/S aim. A quick swing makes contact. Hold Power for a harder, tighter swing. A take is not an out. In the derby, anything short of a home run is an out.",
    keys: "<kbd>Space</kbd> swing \u00b7 <kbd>6</kbd> power \u00b7 <kbd>W</kbd>/<kbd>Z</kbd> high/low \u00b7 <kbd>A</kbd>/<kbd>S</kbd> in/out \u00b7 <kbd>5</kbd> level",
    pad: [["up", "High"], ["down", "Low"], ["left", "In"], ["right", "Out"], ["n6", "Power"], ["n5", "Level"], ["action", "Swing", 1]],
    customEnd: true,
    endTitle: function (n) { return n >= 10 ? "Home Run King!" : "Great swings, Captain!"; },
    init: function (n) {
      if (n) { n._hrDisposed = false; n._bgDisposed = false; }
      if (S && S.installPhoneHud) S.installPhoneHud();
      var save = null;
      try { save = root.CaptainAdventure && root.CaptainAdventure.state(); } catch (e) { warn("homerun:init-state", e); }
      var arc = save ? S.ensureArcade(save) : { diff: {}, open: {}, opp: {} };
      var diff = (arc.diff && arc.diff.baseball) || "easy";
      var open = (arc.open && arc.open.baseball) || {};
      if (diff === "hard" && !open.hard) diff = open.normal ? "normal" : "easy";
      if (diff === "normal" && !open.normal) diff = "easy";
      n.sim = create({
        diff: diff,
        seed: (Math.random() * 1e9) | 0,
        opp: (arc.opp && arc.opp.baseball) || 6,
        team: arc.ballclub || "gulls",
        visitor: arc.ballopp || ""
      });
      n.sim.openNormal = !!open.normal;
      n.sim.openHard = !!open.hard;
      n.sim.phase = "mode";
      n.holdCount = true;
      n.sim.cursor = 0;
      S.audio.startMusic();
    },
    update: function (n, dt, input) {
      dt = clampDt(dt);
      var st = n.sim;
      if (!st) return;
      if (root.document) {
        var mgEl = (n._mgEl && n._mgEl.isConnected !== false) ? n._mgEl : (n._mgEl = root.document.getElementById("mg"));
        if (mgEl && mgEl.classList && mgEl.classList.contains("uniform")) mgEl.classList.remove("uniform");
      }
      if (st.kind === "ballgame" && root.CABallgame) { root.CABallgame.update(n, dt, input); return; }
      if (st.phase === "mode") {
        var hit = (input && input.hit) || {};
        if (hit.n1 || hit.left) st.cursor = 0;
        if (hit.n2 || hit.right) st.cursor = 1;
        if (hit.action) {
          if (st.cursor === 1 && root.CABallgame) {
            if (n) n._bgDisposed = false;
            var arc = S.ensureArcade(root.CaptainAdventure.state());
            n.sim = root.CABallgame.create({
              seed: (Math.random() * 1e9) | 0,
              team: arc.ballclub || "gulls",
              visitor: arc.ballopp || "gladiators",
              diff: (arc.diff && arc.diff.ballgame) || "easy"
            });
            n.holdCount = true;
            n.sim.cursor = Math.max(0, S.CLUBS.map(function (c) { return c.id; }).indexOf(arc.ballclub || "gulls"));
            return;
          }
          st.phase = "teams";
          st.cursor = Math.max(0, S.CLUBS.map(function (c) { return c.id; }).indexOf(st.team || "gulls"));
          n.holdCount = true;
        }
        return;
      }
      if (st.phase === "teams" || st.phase === "opp") {
        var thit = (input && input.hit) || {};
        if (thit.n1 || thit.left) st.cursor = ((st.cursor || 0) + 7) % 8;
        if (thit.n2 || thit.right) st.cursor = ((st.cursor || 0) + 1) % 8;
        if (thit.up || thit.down) st.cursor = ((st.cursor || 0) + 4) % 8;
        for (var ci = 1; ci <= 8; ci++) if (thit["c" + ci]) st.cursor = ci - 1;
        if (input && input.tap) {
          var tcol = Math.max(0, Math.min(3, Math.floor((input.tap.x - 24) / 234)));
          var trow = input.tap.y > 340 ? 1 : 0;
          st.cursor = trow * 4 + tcol;
        }
        if (thit.action) {
          if (st.phase === "teams") {
            st.team = S.CLUBS[st.cursor % 8].id;
            var auto = S.nearestClub(st.team).id;
            st.autoOppId = auto;
            st.cursor = Math.max(0, S.CLUBS.map(function (c) { return c.id; }).indexOf(auto));
            st.phase = "opp";
          } else {
            st.visitor = S.CLUBS[st.cursor % 8].id;
            try {
              var arcSave = S.ensureArcade(root.CaptainAdventure.state());
              arcSave.ballclub = st.team;
              arcSave.ballopp = st.visitor;
            } catch (e) {
              warn("homerun:save-clubs", e);
            }
            n.holdCount = false;
            n.count = 3;
            beginWind(st);
            var derbyTitle = root.document && root.document.querySelector("#mg .mg-title");
            if (derbyTitle) derbyTitle.textContent = "\u26BE " + S.club(st.team).short + " Derby (" + parkOf(st).park + ")";
          }
        }
        return;
      }
      var before = st.score;
      var hr = st.hr;
      var prev = st.diffName;
      step(st, dt, input);
      if (st.score !== before) n.add(st.score - before, 480, 150, st.msg, "#ffd23f");
      if (st.wantShake) {
        st.wantShake = false;
        if (!(S && S.motionPaused && S.motionPaused())) {
          n.shake = Math.max(n.shake || 0, 0.11);
          if (n.burst) n.burst(480, 220, ["#ffd23f", "#fff", "#ff6b6b"], 28);
        }
      }
      if (st.hr > hr && n.sfx) n.sfx.good();
      if (st.over) {
        n.over = true;
        if (!st._noted) { st._noted = true; S.noteFinish("baseball", st.hr >= 3, st.score >= 10); }
      }
      if (prev !== st.diffName) {
        try { S.ensureArcade(root.CaptainAdventure.state()).diff.baseball = st.diffName; } catch (e) { warn("homerun:save-diff", e); }
      }
    },
    draw: function (n, ctx) {
      if (n.sim && n.sim.kind === "ballgame" && root.CABallgame) { root.CABallgame.draw(n.sim, ctx); return; }
      if (n.sim) draw(n.sim, ctx);
    },
    drawIdle: function (ctx) { draw(create({ seed: 1 }), ctx); },
    attract: function (ctx, dt) {
      idleT += dt || 0;
      var st = create({ seed: 3 });
      if (idleT > 25) {
        var t = (idleT - 25) % 3;
        if (t < 0.9) { st.phase = "wind"; st.windT = t; st.showTell = t > 0.5; }
        else { st.phase = "pitch"; st.pitchT = Math.min(st.dur, (t - 0.9) * st.dur); st.u = st.pitchT / st.dur; var p = spot(st); st.bx = p.x; st.by = p.y; }
      }
      draw(st, ctx);
    },
    dispose: function (n) { return dispose(n); },
    debugPose: function (n, kind) {
      if (!n || !n.sim) return;
      var gameKinds = { teams: 1, pitch: 1, bat: 1, fly: 1, run: 1, final: 1, replay: 1, game: 1, crowd: 1, park: 1 };
      if (gameKinds[kind] && root.CABallgame) { n.sim = root.CABallgame.pose(n, kind === "game" ? "teams" : kind); return; }
      pose(n, kind);
      var derbyTitle = root.document && root.document.querySelector("#mg .mg-title");
      if (derbyTitle) derbyTitle.textContent = "\u26BE Home Run Derby";
    }
  };

  function dispose(n) {
    if (n && n._hrDisposed) return;
    if (n) n._hrDisposed = true;
    if (S && S.removePhoneHud) S.removePhoneHud();
    if (S && S.audio && S.audio.stopMusic) S.audio.stopMusic();
    if (root.CABallgame && typeof root.CABallgame.dispose === "function") root.CABallgame.dispose(n);
    if (root.CASportsStadium && typeof root.CASportsStadium.dispose === "function") root.CASportsStadium.dispose();
    var st = n && n.sim ? n.sim : null;
    if (st) {
      st.ballTrail = [];
      st.wantShake = false;
    }
  }

  root.CAHomeRun = { game: game, create: create, step: step, WINDOWS: WINDOWS, KINDS: KINDS, DURS: DURS, pose: pose, beginWind: beginWind, uniforms: uniforms, dispose: dispose };
})(typeof window !== "undefined" ? window : globalThis);
