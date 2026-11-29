/* Gridiron Blitz — original arcade football. Side view, about 22 yards wide. */
(function (root) {
  var S = root.CASports;
  var PAGES = {
    run: [
      { id: "sweep", name: "Sweep", kind: "run", lane: 8, speed: 7.4, delay: 0 },
      { id: "dive", name: "Dive", kind: "run", lane: 0, speed: 6.5, delay: 0 },
      { id: "off", name: "Off-tackle", kind: "run", lane: -4, speed: 6.9, delay: 0 },
      { id: "pitch", name: "Pitch", kind: "run", lane: 10, speed: 7.1, delay: 0.32 }
    ],
    pass: [
      { id: "slant", name: "Slant", kind: "pass", wps: [[5, 5], [12, 0]] },
      { id: "out", name: "Out", kind: "pass", wps: [[8, 8], [10, 12]] },
      { id: "screen", name: "Screen", kind: "pass", wps: [[-1, 4], [-3, 8]], delay: 0.4 },
      { id: "bomb", name: "Bomb", kind: "pass", wps: [[16, 2], [26, 0]] }
    ]
  };
  var DIFF = {
    easy: { reactMin: 0.25, reactMax: 0.4, openAt: 0.85, read: 0, speed: 0.78, intercept: 0, broken: 0.25 },
    normal: { reactMin: 0.2, reactMax: 0.2, openAt: 1.25, read: 0.24, speed: 1, intercept: 0.02, broken: 0.25 },
    hard: { reactMin: 0.1, reactMax: 0.2, openAt: 1.65, read: 0.36, speed: 1.05, intercept: 0.07, broken: 0.12 }
  };
  var YARDS = 22;
  var PX = 960 / YARDS;
  var SCALE = 1.38;

  function playList() {
    return PAGES.run.concat(PAGES.pass);
  }
  function currentPlay(st) {
    return PAGES[st.page][st.cursor];
  }
  function select(st, id) {
    ["run", "pass"].forEach(function (page) {
      PAGES[page].forEach(function (p, i) {
        if (p.id === id) { st.page = page; st.cursor = i; }
      });
    });
  }

  function roster(st) {
    var los = st.los;
    var opp = S.OPPONENTS[st.opp % S.OPPONENTS.length];
    var o = { side: "o", color: S.GULLS.jersey, trim: S.GULLS.trim };
    var d = { side: "d", color: opp.jersey, trim: opp.trim };
    var list = [
      Object.assign({ role: "ol", num: 70, x: los - 1, y: -3.2 }, o),
      Object.assign({ role: "ol", num: 61, x: los - 1, y: 0 }, o),
      Object.assign({ role: "ol", num: 74, x: los - 1, y: 3.2 }, o),
      Object.assign({ role: "qb", num: 7, x: los - 4.2, y: 0 }, o),
      Object.assign({ role: "wr", num: 84, x: los + 0.2, y: -9, wi: 0 }, o),
      Object.assign({ role: "wr", num: 88, x: los + 0.2, y: 9, wi: 1 }, o),
      Object.assign({ role: "rb", num: 22, x: los - 6, y: 1.4 }, o),
      Object.assign({ role: "dl", num: 90, x: los + 1.3, y: -3.2 }, d),
      Object.assign({ role: "dl", num: 95, x: los + 1.3, y: 0 }, d),
      Object.assign({ role: "dl", num: 99, x: los + 1.3, y: 3.2 }, d),
      Object.assign({ role: "lb", num: 55, x: los + 4.2, y: -2.2 }, d),
      Object.assign({ role: "lb", num: 52, x: los + 4.2, y: 2.6 }, d),
      Object.assign({ role: "db", num: 24, x: los + 7, y: -9, man: 84 }, d),
      Object.assign({ role: "db", num: 21, x: los + 7, y: 9, man: 88 }, d)
    ];
    list.forEach(function (p) {
      p.vx = 0; p.vy = 0; p.route = null; p.wp = 0; p.delay = 0;
      p.reactLeft = 9; p.stun = 0; p.speed = 6.5; p.diving = 0;
    });
    st.players = list;
    st.oppName = opp.short;
    st.oppColor = opp.jersey;
    var qb = list[3];
    st.ball.x = qb.x; st.ball.y = qb.y; st.ball.air = false; st.ball.carrier = qb; st.ball.h = 0; st.ball.fu = 0;
  }

  function create(opts) {
    opts = opts || {};
    var diffName = DIFF[opts.diff] ? opts.diff : "easy";
    var st = {
      rand: S.rng(opts.seed == null ? 1 : opts.seed),
      diffName: diffName,
      diff: DIFF[diffName],
      noTackle: !!opts.noTackle,
      phase: "pick",
      page: "run",
      cursor: 0,
      los: 30,
      down: 1,
      firstAt: 40,
      tds: 0,
      firsts: 0,
      score: 0,
      players: [],
      ball: { x: 30, y: 0, vx: 0, vy: 0, air: false, h: 0, carrier: null, fu: 0 },
      buf: { action: 0, dive: 0 },
      coyote: 0,
      nearLast: false,
      freeze: 0,
      hold: 0,
      msg: "PICK A PLAY, THEN HIKE.",
      msgT: 2,
      liveT: 0,
      target: 0,
      intercepted: false,
      opp: opts.opp || 0,
      camX: 22,
      wantShake: false,
      recover: 0,
      yac: 0,
      receivers: [],
      play: null,
      deadT: 0,
      why: "",
      over: false
    };
    roster(st);
    return st;
  }

  function assignRoutes(st) {
    var play = st.play;
    var wrs = st.players.filter(function (p) { return p.role === "wr"; });
    var rb = st.players.filter(function (p) { return p.role === "rb"; })[0];
    var los = st.los;
    if (play.kind === "run") {
      rb.route = [[los + 3, play.lane], [los + 22, play.lane]];
      rb.delay = play.delay || 0;
      wrs.forEach(function (w, i) { w.route = [[w.x + 9, w.y + (i ? 1.5 : -1.5)]]; w.delay = 0; });
      st.receivers = [];
    } else if (play.id === "screen") {
      rb.route = play.wps.map(function (w) { return [los + w[0], w[1]]; });
      rb.delay = play.delay || 0.4;
      wrs.forEach(function (w) { w.route = [[w.x + 5, w.y]]; w.delay = 0; });
      st.receivers = [st.players.indexOf(rb), st.players.indexOf(wrs[0])];
      st.target = 0;
    } else {
      wrs[0].route = play.wps.map(function (w) { return [los + w[0], w[1] * (wrs[0].y < 0 ? -1 : 1)]; });
      wrs[0].delay = 0;
      wrs[1].route = [[los + 9, wrs[1].y * 0.65]];
      wrs[1].delay = 0;
      rb.route = [[los - 1, 4]];
      rb.delay = 0;
      st.receivers = [st.players.indexOf(wrs[0]), st.players.indexOf(wrs[1])];
      st.target = 0;
    }
    st.players.forEach(function (p) {
      if (p.side !== "d") return;
      var span = st.diff.reactMax - st.diff.reactMin;
      p.reactLeft = st.diff.reactMin + st.rand() * span;
      var base = p.role === "dl" ? 6.1 : p.role === "lb" ? 6.5 : 7.1;
      p.speed = base * st.diff.speed;
      if (st.rand() < st.diff.read) p.speed *= 1.12;
    });
  }

  function hike(st) {
    st.play = currentPlay(st);
    st.phase = "live";
    st.liveT = 0;
    st.intercepted = false;
    st.yac = 0;
    st.msg = st.play.name.toUpperCase();
    st.msgT = 0.8;
    assignRoutes(st);
    if (st.play.kind === "run") st.ball.carrier = st.players.filter(function (p) { return p.role === "qb"; })[0];
    S.audio.blip(520, 0.08, "square");
  }

  function scoreFD(st) {
    st.firsts++;
    st.score += 1;
    st.down = 1;
    st.los = st.ball.x;
    st.firstAt = st.los + 10;
    st.msg = "FIRST DOWN";
    st.msgT = 0.9;
    S.audio.blip(740, 0.1, "triangle");
  }
  function scoreTD(st) {
    if (st.why === "td") return;
    st.tds++;
    st.score += 7;
    st.why = "td";
    st.phase = "dead";
    st.deadT = 1.3;
    st.msg = "TOUCHDOWN";
    st.msgT = 1.3;
    st.freeze = 5 / 60;
    st.wantShake = true;
    st.ball.x = 100;
    S.audio.blip(880, 0.18, "square");
  }
  function resetDrive(st, msg) {
    st.down = 1;
    st.los = 30;
    st.firstAt = 40;
    st.msg = msg;
    st.msgT = 1;
  }
  function endPlay(st, why) {
    if (st.phase === "dead") return;
    if (why === "td" || st.ball.x >= 100) { scoreTD(st); return; }
    st.phase = "dead";
    st.why = why;
    st.deadT = 0.85;
    if (why === "tackle" || why === "sack") {
      st.freeze = 4 / 60;
      st.wantShake = true;
      S.audio.blip(180, 0.12, "sawtooth");
    }
    if (why === "inc") {
      st.down++;
      st.msg = "INCOMPLETE";
      if (st.down > 4) resetDrive(st, "TURNOVER");
      return;
    }
    if (why === "int") {
      st.intercepted = true;
      resetDrive(st, "PICKED");
      return;
    }
    if (st.ball.x >= st.firstAt && (why === "tackle" || why === "oob" || why === "sack")) {
      scoreFD(st);
      st.phase = "dead";
      st.deadT = 0.7;
      return;
    }
    st.down++;
    if (why !== "inc") st.los = Math.max(5, Math.min(95, st.ball.x));
    st.msg = why === "sack" ? "SACK" : why === "oob" ? "OUT OF BOUNDS" : "TACKLED";
    if (st.down > 4) resetDrive(st, "TURNOVER");
  }

  function follow(p, dt) {
    if (!p.route) return;
    if (p.delay > 0) { p.delay -= dt; return; }
    if (p.wp >= p.route.length) return;
    var g = p.route[p.wp];
    var dx = g[0] - p.x, dy = g[1] - p.y;
    var dist = Math.hypot(dx, dy) || 0.0001;
    if (dist < 0.45) { p.wp++; return; }
    var sp = p.speed || 7.2;
    p.vx = dx / dist * sp;
    p.vy = dy / dist * sp;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }

  function closestDef(st, x, y) {
    var best = null, bd = 1e9;
    st.players.forEach(function (p) {
      if (p.side !== "d" || p.reactLeft > 0) return;
      var d = Math.hypot(p.x - x, p.y - y);
      if (d < bd) { bd = d; best = p; }
    });
    return { p: best, d: bd };
  }

  function pursue(st, dt) {
    var carrier = st.ball.air ? { x: st.ball.x, y: st.ball.y, vx: st.ball.vx || 0, vy: st.ball.vy || 0 } : st.ball.carrier;
    if (!carrier) return;
    var defs = st.players.filter(function (p) { return p.side === "d"; });
    var ranked = defs.map(function (p) { return { p: p, d: Math.hypot(p.x - carrier.x, p.y - carrier.y) }; });
    ranked.sort(function (a, b) { return a.d - b.d; });
    var chasers = st.diffName === "hard" ? 2 : defs.length;
    ranked.forEach(function (row, i) {
      var p = row.p;
      if (p.reactLeft > 0) { p.reactLeft -= dt; return; }
      if (p.stun > 0) { p.stun -= dt; return; }
      var chase = i < chasers;
      var tx, ty;
      if (chase) {
        tx = carrier.x + (carrier.vx || 0) * 0.35;
        ty = carrier.y + (carrier.vy || 0) * 0.35;
      } else if (p.man) {
        var man = st.players.filter(function (q) { return q.num === p.man; })[0];
        tx = man ? man.x + 0.8 : p.x;
        ty = man ? man.y : p.y;
      } else {
        tx = st.los + 6;
        ty = p.y;
      }
      var dx = tx - p.x, dy = ty - p.y;
      var dist = Math.hypot(dx, dy) || 1;
      var ax = dx / dist, ay = dy / dist;
      defs.forEach(function (o) {
        if (o === p) return;
        var ox = p.x - o.x, oy = p.y - o.y;
        var od = Math.hypot(ox, oy);
        if (od > 0.001 && od < 1.45) {
          ax += (ox / od) * (1.45 - od) * 2.1;
          ay += (oy / od) * (1.45 - od) * 2.1;
        }
      });
      var n = Math.hypot(ax, ay) || 1;
      p.vx = ax / n * p.speed;
      p.vy = ay / n * p.speed;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    });
  }

  function step(st, dt, input) {
    input = input || {};
    var held = input.held || {};
    var hit = input.hit || {};
    if (held.d) { /* D is unused on purpose. */ }
    if (st.hold > 0) { st.hold -= dt; st.msgT = Math.max(0, st.msgT - dt); return; }
    S.press(st.buf, { hit: hit }, ["action", "dive"]);
    S.decay(st.buf, dt);
    st.msgT = Math.max(0, st.msgT - dt);
    if (st.freeze > 0) { st.freeze -= dt; return; }
    if (st.coyote > 0) st.coyote -= dt;

    if (st.phase === "pick") {
      if (hit.n1) st.cursor = 0;
      if (hit.n2) st.cursor = 1;
      if (hit.n3) st.cursor = 2;
      if (hit.n4) st.cursor = 3;
      if (hit.n6) { st.page = st.page === "run" ? "pass" : "run"; st.cursor = 0; S.audio.blip(660, 0.05, "square"); }
      if (hit.n5) cycleDiff(st);
      if (hit.opp) { st.opp = (st.opp + 1) % S.OPPONENTS.length; roster(st); }
      if (input.tap) pickCard(st, input.tap);
      if (S.take(st.buf, "action")) hike(st);
      return;
    }
    if (st.phase === "dead") {
      st.deadT -= dt;
      if (st.deadT <= 0) {
        if (st.why === "td") { st.los = 30; st.firstAt = 40; st.down = 1; }
        roster(st);
        st.phase = "pick";
        st.camX = st.los - 8;
        st.msg = "PICK A PLAY, THEN HIKE.";
        st.msgT = 2;
      }
      return;
    }

    st.liveT += dt;
    var play = st.play;
    st.players.forEach(function (p) {
      if (p.side === "o" && p !== st.ball.carrier) follow(p, dt);
      if (p.side === "o" && p.role === "rb" && play.kind === "run" && st.liveT < (play.delay || 0)) follow(p, dt);
    });

    if (!st.ball.air && play.kind === "run") {
      var rb = st.players.filter(function (p) { return p.role === "rb"; })[0];
      var qb = st.players.filter(function (p) { return p.role === "qb"; })[0];
      if (st.liveT < (play.delay || 0)) {
        st.ball.carrier = qb;
        st.ball.x = qb.x; st.ball.y = qb.y;
      } else {
        st.ball.carrier = rb;
        var sp = play.speed * (st.recover > 0 ? 0.45 : 1);
        if (held.right) sp *= 1.12;
        if (held.left) sp *= 0.55;
        var vy = held.up ? -7.5 : held.down ? 7.5 : 0;
        rb.vx = sp; rb.vy = vy;
        rb.x += sp * dt; rb.y += vy * dt;
        st.ball.x = rb.x; st.ball.y = rb.y;
      }
    } else if (!st.ball.air && play.kind === "pass") {
      var qb2 = st.players.filter(function (p) { return p.role === "qb"; })[0];
      st.ball.carrier = qb2;
      st.ball.x = qb2.x; st.ball.y = qb2.y;
      if (hit.b) { st.target = (st.target + 1) % Math.max(1, st.receivers.length); S.audio.blip(900, 0.04, "square"); }
      if (S.take(st.buf, "action")) throwBall(st);
      if (st.liveT > 3.6) endPlay(st, "sack");
    }

    if (st.ball.air) {
      st.ball.fu += dt / st.ball.ft;
      var u = Math.min(1, st.ball.fu);
      st.ball.x = st.ball.sx + (st.ball.tx - st.ball.sx) * u;
      st.ball.y = st.ball.sy + (st.ball.ty - st.ball.sy) * u;
      st.ball.h = Math.sin(u * Math.PI) * 3.2;
      st.ball.vx = (st.ball.tx - st.ball.sx) / st.ball.ft;
      st.ball.vy = (st.ball.ty - st.ball.sy) / st.ball.ft;
      if (u >= 1) resolveCatch(st);
    }

    if (st.phase !== "live") { glideCam(st, dt); return; }
    pursue(st, dt);

    if (!st.ball.air && st.ball.carrier) {
      var near = closestDef(st, st.ball.carrier.x, st.ball.carrier.y);
      var inRange = near.p && near.d < 1.15;
      if (st.nearLast && !inRange) st.coyote = 0.15;
      st.nearLast = !!inRange;
      var wantDive = S.take(st.buf, "dive") || (st.coyote > 0 && hit.dive);
      if (wantDive && st.ball.carrier.diving <= 0) {
        st.ball.carrier.diving = 0.22;
        st.coyote = 0;
        S.audio.blip(300, 0.06, "square");
      }
      if (st.ball.carrier.diving > 0) {
        st.ball.carrier.diving -= dt;
        st.ball.carrier.x += 7 * dt;
        st.ball.x = st.ball.carrier.x;
        var wrap = closestDef(st, st.ball.carrier.x, st.ball.carrier.y);
        if (wrap.p && wrap.d < 1.7 && !st.noTackle) {
          st.freeze = 4 / 60;
          st.ball.carrier.diving = 0;
          if (st.rand() < st.diff.broken) { wrap.p.stun = 0.4; st.msg = "BROKEN"; st.msgT = 0.5; }
          else endPlay(st, "tackle");
        } else if (st.ball.carrier.diving <= 0) {
          st.recover = 0.35;
          st.msg = "MISSED DIVE";
          st.msgT = 0.4;
        }
      } else if (st.recover > 0) st.recover -= dt;
      if (st.phase === "live" && !st.noTackle && inRange && st.ball.carrier.diving <= 0) {
        if (st.rand() < st.diff.broken) { near.p.stun = 0.35; }
        else endPlay(st, "tackle");
      }
      if (st.phase === "live" && Math.abs(st.ball.y) > 12.4) endPlay(st, "oob");
      if (st.phase === "live" && st.ball.x >= 100) scoreTD(st);
    }
    glideCam(st, dt);
  }

  function throwBall(st) {
    var idx = st.receivers[st.target] != null ? st.receivers[st.target] : st.receivers[0];
    var recv = st.players[idx];
    if (!recv) return;
    var lead = 0.3 + st.rand() * 0.3;
    st.ball.air = true;
    st.ball.carrier = null;
    st.ball.sx = st.ball.x;
    st.ball.sy = st.ball.y;
    st.ball.tx = recv.x + (recv.vx || 0) * lead;
    st.ball.ty = recv.y + (recv.vy || 0) * lead;
    var dist = Math.hypot(st.ball.tx - st.ball.sx, st.ball.ty - st.ball.sy);
    st.ball.ft = Math.max(0.32, Math.min(1.05, dist / 16));
    st.ball.fu = 0;
    st.ball.recv = recv;
    st.msg = "PASS";
    st.msgT = 0.4;
    S.audio.blip(640, 0.07, "square");
  }
  function resolveCatch(st) {
    var recv = st.ball.recv;
    var near = closestDef(st, recv.x, recv.y);
    st.ball.air = false;
    st.ball.h = 0;
    st.ball.x = recv.x;
    st.ball.y = recv.y;
    if (near.p && near.d < 0.85 && st.rand() < st.diff.intercept) {
      endPlay(st, "int");
      return;
    }
    if (!near.p || near.d > st.diff.openAt) {
      st.ball.carrier = recv;
      recv.x = st.ball.x; recv.y = st.ball.y;
      st.yac = 0.65;
      st.msg = "COMPLETE";
      st.msgT = 0.6;
      S.audio.blip(820, 0.09, "triangle");
      /* A short run after the catch, then the whistle if nobody is there. */
      st.play = { kind: "run", speed: 6.2, delay: 0, lane: recv.y, name: "After catch" };
      var fake = recv;
      fake.vx = 6.2;
      st._yacCarrier = fake;
    } else endPlay(st, "inc");
  }

  function glideCam(st, dt) {
    var want = st.ball.x - 5;
    if (st.firstAt - st.los <= YARDS - 4 && st.ball.x < st.firstAt + 3) {
      want = st.los - 3.5;
      if (want + YARDS < st.firstAt + 1.2) want = st.firstAt + 1.2 - YARDS;
    }
    st.camX += (want - st.camX) * Math.min(1, dt * 6);
  }
  function cycleDiff(st) {
    var order = ["easy"];
    if (st.openNormal) order.push("normal");
    if (st.openHard) order.push("hard");
    var i = order.indexOf(st.diffName);
    st.diffName = order[(i + 1) % order.length];
    st.diff = DIFF[st.diffName];
    st.msg = st.diffName.toUpperCase();
    st.msgT = 0.6;
  }
  function pickCard(st, tap) {
    var cards = cardRects();
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      if (tap.x >= c.x && tap.x <= c.x + c.w && tap.y >= c.y && tap.y <= c.y + c.h) st.cursor = i;
    }
  }
  function cardRects() {
    return [0, 1, 2, 3].map(function (i) {
      return { x: 12 + i * 238, y: 468, w: 228, h: 112 };
    });
  }

  function sx(st, x) { return (x - st.camX) * PX; }
  function sy(st, y) {
    // Feet sit low enough that the helmet and the carrier arrow stay under the top field line.
    if (st.phase === "pick" || st.phase === "teams" || st.phase === "fourth" || st.phase === "half" || st.phase === "quarter") return 292 + y * 8;
    return 340 + y * 9;
  }
  function fitLabel(ctx, text, x0, x1, y) {
    var left = Math.max(10, x0), right = Math.min(950, x1);
    var w = right - left;
    if (w < 36) return;
    var size = Math.min(32, Math.max(14, Math.floor(w / Math.max(6, text.length) * 1.7)));
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 " + size + "px Trebuchet MS, sans-serif";
    while (size > 11 && ctx.measureText(text).width > w - 10) {
      size -= 1;
      ctx.font = "700 " + size + "px Trebuchet MS, sans-serif";
    }
    ctx.fillText(text, (left + right) / 2, y);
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
  function drawPlayer(ctx, x, y, p, hasBall) {
    var s = SCALE;
    if (hasBall) {
      ctx.fillStyle = "rgba(255,210,63,.35)";
      ctx.beginPath();
      ctx.arc(x, y - 22 * s, 28 * s, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = "#ffd23f";
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = "#ffd23f";
      ctx.beginPath();
      ctx.moveTo(x, y - 62 * s);
      ctx.lineTo(x - 12, y - 46 * s);
      ctx.lineTo(x + 12, y - 46 * s);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = "rgba(0,0,0,.28)";
    ctx.beginPath();
    ctx.ellipse(x, y + 2, 14 * s, 5, 0, 0, 6.3);
    ctx.fill();
    ctx.fillStyle = "#f2f2f2";
    ctx.fillRect(x - 8 * s, y - 16 * s, 6 * s, 14 * s);
    ctx.fillRect(x + 2 * s, y - 16 * s, 6 * s, 14 * s);
    ctx.fillStyle = "#222";
    ctx.fillRect(x - 9 * s, y - 6 * s, 8 * s, 4 * s);
    ctx.fillRect(x + 1 * s, y - 6 * s, 8 * s, 4 * s);
    round(ctx, x - 14 * s, y - 40 * s, 28 * s, 26 * s, 8, p.color);
    ctx.fillStyle = p.trim;
    ctx.fillRect(x - 14 * s, y - 26 * s, 28 * s, 5);
    ctx.fillStyle = p.trim;
    ctx.font = "700 16px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(p.num), x, y - 32 * s);
    ctx.beginPath();
    ctx.arc(x, y - 52 * s, 11 * s, 0, 6.3);
    ctx.fillStyle = p.side === "o" ? p.trim : "#f4efe6";
    ctx.fill();
    ctx.fillStyle = p.color;
    ctx.fillRect(x - 11 * s, y - 54 * s, 22 * s, 4);
    if (hasBall) {
      ctx.beginPath();
      ctx.ellipse(x + 18 * s, y - 24 * s, 9, 5, -0.4, 0, 6.3);
      ctx.fillStyle = "#8b4513";
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 12 * s, y - 24 * s);
      ctx.lineTo(x + 24 * s, y - 24 * s);
      ctx.stroke();
    }
  }

  function draw(st, ctx) {
    var fieldTop = 96;
    var fieldBot = st.phase === "pick" ? 452 : 588;
    ctx.fillStyle = "#16324f";
    ctx.fillRect(0, 0, 960, 600);
    for (var y = fieldTop; y < fieldBot; y += 8) {
      ctx.fillStyle = ((y / 8) | 0) % 2 ? "#2fa84f" : "#36b85a";
      ctx.fillRect(0, y, 960, 8);
    }
    ctx.fillStyle = "rgba(255,255,255,.9)";
    ctx.fillRect(0, fieldTop, 960, 3);
    ctx.fillRect(0, fieldBot - 3, 960, 3);
    var gullL = sx(st, -8), gullR = sx(st, 0);
    if (gullR > 0) {
      ctx.fillStyle = "#1e5fa8";
      ctx.fillRect(Math.max(0, gullL), fieldTop + 3, Math.min(960, gullR) - Math.max(0, gullL), fieldBot - fieldTop - 6);
      ctx.fillStyle = "rgba(255,255,255,.9)";
      fitLabel(ctx, "GULLS", gullL, gullR, (fieldTop + fieldBot) / 2);
    }
    var oppL = sx(st, 100), oppR = sx(st, 112);
    if (oppL < 960) {
      ctx.fillStyle = st.oppColor || "#c62828";
      ctx.fillRect(Math.max(0, oppL), fieldTop + 3, Math.min(960, oppR) - Math.max(0, oppL), fieldBot - fieldTop - 6);
      ctx.fillStyle = "rgba(255,255,255,.95)";
      fitLabel(ctx, st.oppName || "VISITOR", oppL, oppR, (fieldTop + fieldBot) / 2);
    }
    for (var yard = Math.floor(st.camX / 5) * 5; yard < st.camX + YARDS + 5; yard += 5) {
      var x = sx(st, yard);
      if (yard > 0 && yard < 100) {
        ctx.fillStyle = "#fff";
        ctx.fillRect(x, fieldTop + 3, 2, fieldBot - fieldTop - 6);
        if (yard % 10 === 0) {
          ctx.font = "700 20px Trebuchet MS, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(yard <= 50 ? yard : 100 - yard), x, fieldTop + 22);
        }
      }
    }
    var losX = sx(st, st.los), fdX = sx(st, st.firstAt);
    ctx.fillStyle = "#5ad1ff";
    ctx.fillRect(losX - 3, fieldTop + 3, 6, fieldBot - fieldTop - 6);
    ctx.fillStyle = "#ffd23f";
    ctx.fillRect(fdX - 3, fieldTop + 3, 6, fieldBot - fieldTop - 6);
    ctx.font = "700 14px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (losX > 20 && losX < 940) { ctx.fillStyle = "#042033"; ctx.fillText("LINE", losX, fieldTop + 44); }
    if (fdX > 20 && fdX < 940) { ctx.fillStyle = "#3a2a00"; ctx.fillText("1ST", fdX, fieldTop + 44); }

    var crowd = ["#ffd23f", "#fff", "#ff6b6b", "#7dd3fc", "#1e5fa8"];
    for (var i = 0; i < 70; i++) {
      ctx.fillStyle = crowd[i % 5];
      ctx.fillRect((i * 37) % 960, 80 + (i % 2) * 7, 8, 6);
    }

    ctx.fillStyle = "#0d2748";
    ctx.fillRect(0, 0, 960, 78);
    ctx.fillStyle = "#ffd23f";
    ctx.fillRect(0, 76, 960, 3);
    ctx.font = "800 28px Trebuchet MS, sans-serif";
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffd23f";
    ctx.fillText("GRIDIRON BLITZ", 16, 28);
    ctx.font = "700 18px Trebuchet MS, sans-serif";
    ctx.fillStyle = "#fff";
    var sub = st.phase === "pick" ? "PICK A PLAY, THEN HIKE." : (st.play ? st.play.name.toUpperCase() : "HIKE");
    ctx.fillText(sub, 16, 56);
    ctx.textAlign = "right";
    ctx.fillStyle = "#ffd23f";
    ctx.fillText(st.diffName.toUpperCase(), 944, 28);
    ctx.fillStyle = "#fff";
    ctx.font = "700 16px Trebuchet MS, sans-serif";
    ctx.fillText("DOWN " + st.down + "  ·  " + Math.max(0, Math.ceil(st.firstAt - st.los)) + " TO GO", 944, 54);

    var order = st.players.slice().sort(function (a, b) { return a.y - b.y; });
    order.forEach(function (p) {
      var px = sx(st, p.x), py = sy(st, p.y);
      if (px < -40 || px > 1000) return;
      drawPlayer(ctx, px, py, p, !st.ball.air && st.ball.carrier === p);
      if (st.phase === "live" && st.play && st.play.kind === "pass" && !st.ball.air && st.players[st.receivers[st.target]] === p) {
        ctx.strokeStyle = "#ffd23f";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(px, py + 4, 20, 8, 0, 0, 6.3);
        ctx.stroke();
      }
    });
    if (st.ball.air) {
      var bx = sx(st, st.ball.x), by = sy(st, st.ball.y) - 48 - st.ball.h * 22;
      ctx.fillStyle = "rgba(0,0,0,.3)";
      ctx.beginPath();
      ctx.ellipse(sx(st, st.ball.x), sy(st, st.ball.y) + 6, 10, 4, 0, 0, 6.3);
      ctx.fill();
      ctx.fillStyle = "#8b4513";
      ctx.beginPath();
      ctx.ellipse(bx, by, 16, 10, -0.4, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx - 8, by);
      ctx.lineTo(bx + 8, by);
      ctx.stroke();
    }
    if (st.phase === "pick") {
      var cards = cardRects();
      var plays = PAGES[st.page];
      cards.forEach(function (c, i) {
        var on = i === st.cursor;
        round(ctx, c.x, c.y, c.w, c.h, 16, on ? "#ffd23f" : "#0d2748");
        ctx.fillStyle = on ? "#0d2748" : "#ffd23f";
        ctx.font = "800 28px Trebuchet MS, sans-serif";
        ctx.textAlign = "left";
        ctx.fillText((i + 1) + "  " + plays[i].name.toUpperCase(), c.x + 18, c.y + 48);
        ctx.font = "700 16px Trebuchet MS, sans-serif";
        ctx.fillStyle = on ? "#1e5fa8" : "#fff";
        ctx.fillText(plays[i].kind === "run" ? "RUN" : "PASS", c.x + 18, c.y + 86);
      });
      ctx.fillStyle = "#fff";
      ctx.font = "700 18px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText((st.page === "run" ? "RUN PAGE" : "PASS PAGE") + "   ·   GULLS vs " + (st.oppName || "VISITOR"), 480, 448);
    }
    if (st.msg && st.msgT > 0 && st.phase !== "pick") {
      ctx.font = "800 36px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#0d2748";
      ctx.fillText(st.msg, 482, 112);
      ctx.fillStyle = st.msg === "TOUCHDOWN" ? "#ffd23f" : "#fff";
      ctx.fillText(st.msg, 480, 110);
    }
  }

  function pose(g, kind) {
    var st = g.sim;
    st.hold = 0;
    if (kind === "pick") { st.phase = "pick"; roster(st); st.msg = "PICK A PLAY, THEN HIKE."; st.msgT = 5; st.hold = 2; return; }
    if (kind === "run") {
      st.noTackle = true;
      select(st, "dive");
      hike(st);
      for (var i = 0; i < 48; i++) step(st, 1 / 60, { held: { right: true }, hit: {} });
      st.hold = 2;
      st.phase = "live";
      return;
    }
    if (kind === "pass") {
      st.noTackle = true;
      select(st, "slant");
      hike(st);
      for (var j = 0; j < 18; j++) step(st, 1 / 60, { held: {}, hit: {} });
      throwBall(st);
      st.ball.fu = 0.45;
      var u = 0.45;
      st.ball.x = st.ball.sx + (st.ball.tx - st.ball.sx) * u;
      st.ball.y = st.ball.sy + (st.ball.ty - st.ball.sy) * u;
      st.ball.h = Math.sin(u * Math.PI) * 3.2;
      st.hold = 2;
      st.phase = "live";
      return;
    }
    if (kind === "td") {
      select(st, "dive");
      hike(st);
      var scorer = st.players.filter(function (p) { return p.role === "rb"; })[0];
      scorer.x = 101.5;
      scorer.y = 0;
      st.ball.carrier = scorer;
      st.ball.x = 101.5;
      st.ball.y = 0;
      st.camX = 90;
      scoreTD(st);
      st.hold = 2;
    }
  }

  var idleT = 0;
  var game = {
    id: "tecmo",
    title: "Gridiron Blitz",
    emoji: "\u{1F3C8}",
    blurb: "Eight plays. Run, pass, dive.",
    time: 90,
    great: 21,
    bonus: function (n) { return n / 3; },
    how: "Pick a run or a pass, then hike. W and Z steer. S dashes. C or F dives. A well-timed throw to an open receiver connects. Touchdown is +7. First down is +1.",
    keys: "<kbd>1</kbd>-<kbd>4</kbd> play \u00b7 <kbd>6</kbd> run/pass \u00b7 <kbd>5</kbd> level \u00b7 <kbd>Space</kbd> hike/throw \u00b7 <kbd>W</kbd>/<kbd>Z</kbd> steer \u00b7 <kbd>S</kbd> dash \u00b7 <kbd>C</kbd> dive \u00b7 <kbd>X</kbd> switch",
    pad: [["n5", "Level"], ["n6", "Plays"], ["up", "\u25B2"], ["down", "\u25BC"], ["right", "Dash"], ["dive", "Dive"], ["b", "Switch"], ["action", "Hike / Throw", 1]],
    endTitle: function (n) { return n >= 21 ? "Gridiron legend!" : n >= 7 ? "Touchdown, Captain!" : "Great hustle, Captain!"; },
    init: function (n) {
      var save = null;
      try { save = root.CaptainAdventure && root.CaptainAdventure.state(); } catch (e) {}
      var arc = save ? S.ensureArcade(save) : { diff: {}, open: {}, opp: {} };
      var diff = (arc.diff && arc.diff.tecmo) || "easy";
      var open = (arc.open && arc.open.tecmo) || { normal: false, hard: false };
      if (diff === "hard" && !open.hard) diff = open.normal ? "normal" : "easy";
      if (diff === "normal" && !open.normal) diff = "easy";
      n.sim = create({ diff: diff, seed: (Math.random() * 1e9) | 0, opp: (arc.opp && arc.opp.tecmo) || 0 });
      n.sim.openNormal = !!open.normal;
      n.sim.openHard = !!open.hard;
      n.sim.diffName = diff;
      n.sim.diff = DIFF[diff];
      S.audio.startMusic();
    },
    update: function (n, dt, input) {
      var st = n.sim;
      if (!st) return;
      var before = st.score;
      var prevDiff = st.diffName;
      var prevOpp = st.opp;
      step(st, dt, input);
      if (st.score !== before) n.add(st.score - before, 480, 90, st.msg, st.msg === "TOUCHDOWN" ? "#ffd23f" : "#fff");
      if (st.wantShake) { n.shake = Math.max(n.shake || 0, 0.1); st.wantShake = false; if (n.burst) n.burst(480, 200, ["#ffd23f", "#fff", "#1e5fa8"], 24); }
      if (st.msg === "TOUCHDOWN" && n.sfx) n.sfx.win();
      if (prevDiff !== st.diffName || prevOpp !== st.opp) {
        try {
          var s = root.CaptainAdventure.state();
          var a = S.ensureArcade(s);
          a.diff.tecmo = st.diffName;
          a.opp.tecmo = st.opp;
        } catch (e) {}
      }
      if (st.why === "td" && !st._noted) {
        st._noted = true;
        S.noteFinish("tecmo", st.tds >= 1, st.score >= 21);
      }
    },
    draw: function (n, ctx) { if (n.sim) draw(n.sim, ctx); },
    drawIdle: function (ctx) {
      var st = create({ seed: 2 });
      st.msgT = 5;
      draw(st, ctx);
    },
    attract: function (ctx, dt) {
      idleT += dt || 0;
      var st = create({ seed: 4, noTackle: true });
      if (idleT > 25) {
        select(st, "sweep");
        hike(st);
        var frames = Math.floor((idleT - 25) * 60) % 80;
        for (var i = 0; i < frames; i++) step(st, 1 / 60, { held: { right: true }, hit: {} });
        st.msg = "";
      }
      draw(st, ctx);
    },
    debugPose: function (n, kind) { if (n && n.sim) pose(n, kind); }
  };

  root.CAGridiron = {
    game: game,
    create: create,
    step: step,
    select: select,
    hike: hike,
    pose: pose,
    DIFF: DIFF,
    PAGES: PAGES,
    playList: playList,
    screenY: sy,
    SCALE: SCALE
  };
})(typeof window !== "undefined" ? window : globalThis);
