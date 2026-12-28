/* Shared feel for the sports mini-games.
   Original synthesized tones (square / triangle). They stay silent when
   Captain Adventure's Sound toggle is off. No sampled commercial audio. */
(function (root) {
  var bag = root.CASports || (root.CASports = {});

  bag.CLUBS = [
    { id: "gulls", name: "HARBOR GULLS", short: "GULLS", speed: 3, power: 3, pass: 3, def: 3, kick: 3 },
    { id: "gladiators", name: "GOLDEN GATE GLADIATORS", short: "GLADIATORS", speed: 3, power: 5, pass: 3, def: 5, kick: 3 },
    { id: "rockets", name: "RUSHMORE ROCKETS", short: "ROCKETS", speed: 5, power: 3, pass: 3, def: 3, kick: 3 },
    { id: "outlaws", name: "ALAMO OUTLAWS", short: "OUTLAWS", speed: 3, power: 4, pass: 2, def: 3, kick: 2 },
    { id: "explorers", name: "GATEWAY ARCH EXPLORERS", short: "EXPLORERS", speed: 2, power: 2, pass: 5, def: 2, kick: 5 },
    { id: "minutemen", name: "MONUMENT MINUTEMEN", short: "MINUTEMEN", speed: 3, power: 3, pass: 4, def: 5, kick: 3 },
    { id: "torches", name: "LIBERTY TORCHES", short: "TORCHES", speed: 4, power: 3, pass: 4, def: 2, kick: 3 },
    { id: "coconuts", name: "COASTAL COCONUTS", short: "COCONUTS", speed: 5, power: 2, pass: 2, def: 2, kick: 4 }
  ];
  bag.CLUBS.forEach(function (c) {
    var k = root.CATeamColors && root.CATeamColors.kit(c.id);
    if (k) {
      c.name = k.name;
      c.short = k.short;
    }
    c.jersey = k ? k.primary : "#888888";
    c.trim = k ? k.secondary : "#ffffff";
    c.helmet = k ? k.helmet : c.jersey;
    c.number = k ? k.number : "#ffffff";
    c.pants = k ? k.pants : "#f8fafc";
  });
  bag.GULLS = bag.CLUBS[0];
  bag.OPPONENTS = bag.CLUBS.slice(1);
  bag.club = function (id) {
    for (var i = 0; i < bag.CLUBS.length; i++) if (bag.CLUBS[i].id === id) return bag.CLUBS[i];
    return bag.CLUBS[0];
  };
  bag.overall = function (club) {
    club = club && club.speed != null ? club : bag.club(club);
    var sum = (club.speed || 0) + (club.power || 0) + (club.pass || 0) + (club.def || 0) + (club.kick || 0);
    return Math.round(sum / 25 * 100);
  };
  /* The closest other club, walking forward through the list so a tie stays stable. */
  bag.nearestClub = function (id) {
    var start = 0;
    for (var i = 0; i < bag.CLUBS.length; i++) if (bag.CLUBS[i].id === id) start = i;
    var mine = bag.overall(bag.CLUBS[start]);
    var best = bag.CLUBS[(start + 1) % bag.CLUBS.length];
    var bestGap = Math.abs(bag.overall(best) - mine);
    for (var s = 2; s < bag.CLUBS.length; s++) {
      var c = bag.CLUBS[(start + s) % bag.CLUBS.length];
      var gap = Math.abs(bag.overall(c) - mine);
      if (gap < bestGap) { best = c; bestGap = gap; }
    }
    return best;
  };
  function stepOf(table, rating) {
    var i = Math.max(1, Math.min(5, rating | 0)) - 1;
    return table[i];
  }
  bag.skill = {
    speed: function (r) { return stepOf([0.9, 0.95, 1, 1.06, 1.12], r); },
    power: function (r) { return stepOf([-0.1, -0.05, 0, 0.06, 0.12], r); },
    pass: function (r) { return stepOf([-0.25, -0.12, 0, 0.15, 0.3], r); },
    react: function (r) { return stepOf([0.08, 0.04, 0, -0.04, -0.08], r); },
    kick: function (r) { return stepOf([0.92, 0.96, 1, 1.06, 1.12], r); }
  };
  bag.dayKey = function (d) {
    d = d || new Date();
    return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
  };

  var _warned = {};
  function warnOnce(tag, e) {
    if (_warned[tag]) return;
    _warned[tag] = true;
    if (typeof console !== "undefined" && console.warn) console.warn(tag, e);
  }

  var REDUCED_MOTION_MQ = (typeof root !== "undefined" && typeof root.matchMedia === "function")
    ? root.matchMedia("(prefers-reduced-motion: reduce)")
    : ((typeof window !== "undefined" && typeof window.matchMedia === "function")
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null);

  function state() {
    try {
      if (root.CaptainAdventure && root.CaptainAdventure.state) return root.CaptainAdventure.state();
    } catch (e) {
      warnOnce("sports-feel:state", e);
    }
    return null;
  }

  function reducedMotion() {
    var inGame = !!(root && root.CAReduceMotion) ||
      !!(typeof window !== "undefined" && window.CAReduceMotion);
    if (!inGame) {
      var s = state();
      inGame = !!(s && s.reduceMotion);
    }
    return !!(REDUCED_MOTION_MQ && REDUCED_MOTION_MQ.matches) || inGame;
  }

  function motionPaused() {
    var paused = !!(root && root.__videoPause) ||
      !!(typeof window !== "undefined" && window.__videoPause);
    return reducedMotion() || paused;
  }

  function isMuted() {
    try {
      if (root.CASfx && typeof root.CASfx.muted === "function" && root.CASfx.muted()) return true;
      var s = state();
      if (s && s.sound === false) return true;
    } catch (e) {
      warnOnce("sports-feel:mute-check", e);
    }
    return false;
  }

  function clampDt(dt) {
    var n = Number(dt);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.min(n, 0.05);
  }

  var PHONE_HUD_STYLE_ID = "ca-sports-phone-hud";
  var PHONE_HUD_CLASS = "ca-sports-hud";
  var _phoneHudStyleEl = null;
  var _phoneHudMgEl = null;
  function installPhoneHud(force) {
    if (!root.document || !root.document.getElementById || !root.document.createElement) return false;
    if (!force && _phoneHudStyleEl && _phoneHudStyleEl.isConnected !== false && _phoneHudMgEl && _phoneHudMgEl.isConnected !== false) {
      if (!_phoneHudMgEl.classList || !_phoneHudMgEl.classList.contains || _phoneHudMgEl.classList.contains(PHONE_HUD_CLASS)) {
        return true;
      }
    }
    var mg = root.document.getElementById("mg");
    if (mg && mg.classList && mg.classList.add) mg.classList.add(PHONE_HUD_CLASS);
    _phoneHudMgEl = mg || null;
    var existing = root.document.getElementById(PHONE_HUD_STYLE_ID);
    if (existing) {
      _phoneHudStyleEl = existing;
      return true;
    }
    var parent = root.document.head || root.document.documentElement;
    if (!parent || !parent.appendChild) return false;
    var el = root.document.createElement("style");
    el.id = PHONE_HUD_STYLE_ID;
    el.textContent = "@media (max-width:560px){"
      + "#mg.ca-sports-hud .mg-top{flex-wrap:wrap;gap:6px;padding:6px 8px;align-items:center}"
      + "#mg.ca-sports-hud .mg-title{min-width:0;font-size:15px;line-height:1.15}"
      + "#mg.ca-sports-hud .mg-chip{font-size:12px;padding:4px 8px;white-space:normal}"
      + "#mg.ca-sports-hud .mg-stage{box-sizing:border-box;padding:4px 6px;min-height:0}"
      + "#mg.ca-sports-hud .mg-pad.on,#mg.ca-sports-hud.uniform .mg-pad.on{gap:6px;padding:6px 8px calc(8px + env(safe-area-inset-bottom,0px));flex-wrap:wrap;justify-content:center}"
      + "#mg.ca-sports-hud .mg-pad.on button{min-width:54px;padding:8px 10px;font-size:12px}"
      + "}";
    parent.appendChild(el);
    _phoneHudStyleEl = el;
    return true;
  }

  function removePhoneHud() {
    if (!root.document || !root.document.getElementById) return false;
    var mg = root.document.getElementById("mg");
    if (mg && mg.classList && mg.classList.remove) mg.classList.remove(PHONE_HUD_CLASS);
    _phoneHudMgEl = null;
    return true;
  }

  function soundOn(env) {
    if (env) return !!env();
    return !isMuted();
  }

  var ctx = null;
  function ac() {
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    ctx = ctx || new AC();
    return ctx;
  }

  function blip(freq, dur, type, env) {
    if (!soundOn(env)) return false;
    if (!env && root.CASfx && root.CASfx.play) {
      var cue = freq >= 720 ? "right" : freq <= 300 ? "wrong" : "hit";
      if (root.CASfx.play(cue)) return true;
    }
    try {
      var audio = ac();
      if (!audio) return false;
      var o = audio.createOscillator();
      var g = audio.createGain();
      o.type = type || "square";
      o.frequency.value = freq;
      o.connect(g);
      g.connect(audio.destination);
      var t = audio.currentTime;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.08, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.12));
      o.start(t);
      o.stop(t + (dur || 0.12) + 0.02);
      return true;
    } catch (e) {
      return false;
    }
  }

  var music = null;
  var musicOn = false;
  /* Original 8-note loop. Not a commercial theme. */
  var TUNE = [392, 494, 587, 494, 523, 587, 659, 587];

  function startMusic(env) {
    if (musicOn) return false;
    if (!soundOn(env)) return false;
    try {
      if (!ac()) return false;
    } catch (e) {
      return false;
    }
    musicOn = true;
    var step = 0;
    function beat() {
      if (!musicOn) return;
      if (!soundOn(env)) { stopMusic(); return; }
      blip(TUNE[step % TUNE.length], 0.16, "square", env);
      step++;
      music = root.setTimeout(beat, 280);
    }
    beat();
    return true;
  }

  function stopMusic() {
    musicOn = false;
    if (music) { root.clearTimeout(music); music = null; }
  }

  function ensureArcade(s) {
    if (!s.mg || typeof s.mg !== "object") s.mg = {};
    var mg = s.mg;
    if (!mg.best || typeof mg.best !== "object") mg.best = {};
    if (!mg.arcade || typeof mg.arcade !== "object") mg.arcade = {};
    var a = mg.arcade;
    if (!a.diff) a.diff = {};
    if (!a.open) a.open = {};
    if (!a.opp || typeof a.opp !== "object") a.opp = {};
    if (!a.team) a.team = "gulls";
    if (!a.opp.visitor) a.opp.visitor = "gladiators";
    if (!a.cup) a.cup = { played: 0, wins: 0, badge: false, purseDay: "" };
    if (!("resume" in a)) a.resume = null;
    ["tecmo", "baseball", "football", "ballgame"].forEach(function (id) {
      if (!a.diff[id]) a.diff[id] = "easy";
      if (!a.open[id]) a.open[id] = { normal: false, hard: false };
    });
    if (!a.ballclub) a.ballclub = "gulls";
    if (!a.ballopp) a.ballopp = "gladiators";
    return a;
  }

  function awardCup(save, day) {
    if (!save) return 0;
    var a = ensureArcade(save);
    if (a.cup.played < 3 || a.cup.wins < 2) return 0;
    a.cup.badge = true;
    if (!save.badges || typeof save.badges !== "object") save.badges = {};
    save.badges["gridiron-cup"] = true;
    day = day || bag.dayKey();
    if (a.cup.purseDay === day) return 0;
    a.cup.purseDay = day;
    save.score = Math.max(0, Math.floor(Number(save.score) || 0)) + 20;
    return 20;
  }

  function noteFinish(id, decent, great) {
    var s = state();
    if (!s) return null;
    var a = ensureArcade(s);
    var diff = a.diff[id] || "easy";
    if (decent) a.open[id].normal = true;
    if (diff === "normal" && great) a.open[id].hard = true;
    return a;
  }

  function press(buf, input, names) {
    var hit = (input && input.hit) || {};
    names.forEach(function (n) { if (hit[n]) buf[n] = 0.1; });
  }
  function decay(buf, dt) {
    for (var k in buf) buf[k] = Math.max(0, buf[k] - dt);
  }
  function take(buf, name) {
    if (buf[name] > 0) { buf[name] = 0; return true; }
    return false;
  }

  function clubName(club) {
    if (!club) return "";
    return club.name || club.short || "";
  }
  function fitText(ctx, text, maxW, size, min, weight) {
    text = String(text || "");
    size = size || 28;
    min = min || 11;
    var face = weight || "800";
    ctx.font = face + " " + size + "px Trebuchet MS, sans-serif";
    while (size > min && ctx.measureText(text).width > maxW) {
      size -= 1;
      ctx.font = face + " " + size + "px Trebuchet MS, sans-serif";
    }
    return size;
  }
  function followCam(cam, want, dt, maxSpeed, rate) {
    if (cam == null || !isFinite(cam)) return want;
    var gap = want - cam;
    var step = gap * Math.min(1, Math.max(0, dt) * (rate || 8));
    var limit = (maxSpeed || 40) * Math.max(0, dt);
    if (step > limit) step = limit;
    if (step < -limit) step = -limit;
    return cam + step;
  }
  /* Football-aligned 5-stat Baseball ratings (FB POW→POW, PAS→CON, SPD→SPD, DEF→DEF, KCK→PIT). */
  bag.BB_RATINGS = {
    gulls: { power: 3, contact: 3, speed: 3, pitch: 3, def: 3 },
    gladiators: { power: 5, contact: 3, speed: 3, pitch: 3, def: 5 },
    rockets: { power: 3, contact: 3, speed: 5, pitch: 3, def: 3 },
    outlaws: { power: 4, contact: 2, speed: 3, pitch: 2, def: 3 },
    explorers: { power: 2, contact: 5, speed: 2, pitch: 5, def: 2 },
    minutemen: { power: 3, contact: 4, speed: 3, pitch: 3, def: 5 },
    torches: { power: 3, contact: 4, speed: 4, pitch: 3, def: 2 },
    coconuts: { power: 2, contact: 2, speed: 5, pitch: 4, def: 2 }
  };
  bag.bbRate = function (id) { return bag.BB_RATINGS[id] || bag.BB_RATINGS.gulls; };
  bag.bbOverall = function (id) {
    var r = bag.bbRate(id);
    return Math.round((r.power + r.contact + r.speed + r.pitch + r.def) / 25 * 100);
  };
  bag.bbTag = function (id) {
    var tags = {
      gulls: "BALANCED",
      gladiators: "POWER · DEF",
      rockets: "SPEEDSTER",
      outlaws: "SLUGGER",
      explorers: "PRECISION",
      minutemen: "LOCKDOWN",
      torches: "ATHLETIC",
      coconuts: "FAST ARM"
    };
    return tags[id] || "BALANCED";
  };
  bag.ballpark = function (id) {
    var parks = {
      gulls:      { park: "HARBOR PARK",     stadium: "HARBOR STADIUM",     est: "EST. 1986", wall: "#102d48", wallCap: "#ffd23f", plaqueBg: "#0c2238", plaqueBorder: "#38bdf8", bezel: "#10b981", bulbA: "#fef08a", bulbB: "#6ee7b7" },
      gladiators: { park: "GLADIATORS PARK", stadium: "GLADIATORS STADIUM", est: "EST. 1978", wall: "#450a0a", wallCap: "#fde68a", plaqueBg: "#2e0707", plaqueBorder: "#fde68a", bezel: "#b91c1c", bulbA: "#fde68a", bulbB: "#fca5a5" },
      rockets:    { park: "ROCKETS STADIUM", stadium: "ROCKETS STADIUM",    est: "EST. 1984", wall: "#0f3d3a", wallCap: "#fb923c", plaqueBg: "#092725", plaqueBorder: "#fb923c", bezel: "#ea580c", bulbA: "#fed7aa", bulbB: "#5eead4" },
      outlaws:    { park: "OUTLAWS FIELD",   stadium: "OUTLAWS STADIUM",    est: "EST. 1979", wall: "#3d1e0a", wallCap: "#fde047", plaqueBg: "#271306", plaqueBorder: "#fde047", bezel: "#d97706", bulbA: "#fef08a", bulbB: "#fcd34d" },
      explorers:  { park: "EXPLORERS PARK",  stadium: "EXPLORERS STADIUM",  est: "EST. 1981", wall: "#2e1065", wallCap: "#c4b5fd", plaqueBg: "#1e0a42", plaqueBorder: "#e9d5ff", bezel: "#7c3aed", bulbA: "#f5f3ff", bulbB: "#c4b5fd" },
      minutemen:  { park: "MINUTEMEN FIELD", stadium: "MINUTEMEN STADIUM",  est: "EST. 1976", wall: "#083344", wallCap: "#67e8f9", plaqueBg: "#05222e", plaqueBorder: "#67e8f9", bezel: "#0891b2", bulbA: "#ecfeff", bulbB: "#67e8f9" },
      torches:    { park: "TORCHES STADIUM", stadium: "TORCHES STADIUM",    est: "EST. 1982", wall: "#0f3b21", wallCap: "#86efac", plaqueBg: "#082615", plaqueBorder: "#4ade80", bezel: "#16a34a", bulbA: "#fef08a", bulbB: "#86efac" },
      coconuts:   { park: "COCONUTS PARK",   stadium: "COCONUTS STADIUM",   est: "EST. 1989", wall: "#500724", wallCap: "#f9a8d4", plaqueBg: "#360518", plaqueBorder: "#f9a8d4", bezel: "#be185d", bulbA: "#fce7f3", bulbB: "#fde68a" }
    };
    return parks[id] || parks.gulls;
  };
  bag.drawBallTeamSelect = function (ctx, opts) {
    opts = opts || {};
    var step = opts.step === "opp" ? "opp" : "teams";
    var cursor = Math.max(0, Math.min(7, opts.cursor | 0));
    var homeId = opts.homeId || "gulls";
    var autoId = opts.autoId || "";
    var modeLabel = opts.modeLabel || "BASEBALL";
    var badgeLabel = opts.badgeLabel || "YOUR BALLPARK";
    var venueFn = opts.venueFn || function (id) { return bag.ballpark(id).park; };
    var tagFn = opts.tagFn || bag.bbTag;
    var ovrFn = opts.ovrFn || bag.bbOverall;
    var rateFn = opts.rateFn || bag.bbRate;
    var keys = opts.statKeys || [["POW", "power"], ["CON", "contact"], ["SPD", "speed"], ["PIT", "pitch"], ["DEF", "def"]];
    var subWord = opts.subWord || "HOME BALLPARK";
    var pk = bag.ballpark(step === "teams" ? (bag.CLUBS[cursor] ? bag.CLUBS[cursor].id : homeId) : homeId);
    function rbox(ctx, x, y, w, h, r, fill) {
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
    ctx.fillStyle = "#081224";
    ctx.fillRect(0, 0, 960, 600);
    /* Subtle themed header stripe */
    var hdr = ctx.createLinearGradient(0, 0, 960, 0);
    hdr.addColorStop(0, pk.wall);
    hdr.addColorStop(0.5, "#0d2748");
    hdr.addColorStop(1, pk.wall);
    ctx.fillStyle = hdr;
    ctx.fillRect(0, 0, 960, 108);
    ctx.fillStyle = pk.wallCap;
    ctx.fillRect(0, 106, 960, 3);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffd23f";
    ctx.font = "900 30px Trebuchet MS, sans-serif";
    ctx.fillText(step === "opp" ? "STEP 2 · PICK OPPONENT (CPU)" : "STEP 1 · PICK YOUR CLUB", 480, 36);
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "700 14px Trebuchet MS, sans-serif";
    if (step === "opp") {
      var hClub = bag.club(homeId);
      var cClub = bag.CLUBS[cursor];
      ctx.fillText(modeLabel + "   ·   HOME: " + hClub.short + " (" + venueFn(homeId) + ")   VS   CPU: " + (cClub ? cClub.short : "") + "   ·   ENTER/SPACE TO PLAY", 480, 70);
    } else {
      ctx.fillText(modeLabel + "   ·   " + subWord + ": " + venueFn(bag.CLUBS[cursor] ? bag.CLUBS[cursor].id : homeId) + "   ·   ENTER/SPACE TO SELECT", 480, 70);
    }
    /* Matchup pill bar */
    rbox(ctx, 290, 84, 380, 18, 9, "rgba(0,0,0,0.45)");
    ctx.fillStyle = pk.wallCap;
    ctx.font = "800 10px Trebuchet MS, sans-serif";
    ctx.fillText(step === "opp" ? "CLICK/ARROWS TO PICK ANY RIVAL  ·  'YOU' MARKED IN CYAN" : "YOUR SELECTED CLUB SETS THE STADIUM WALL, SIGNAGE & JUMBOTRON", 480, 93);

    bag.CLUBS.forEach(function (c, i) {
      var col = i % 4, row = (i / 4) | 0;
      var x = 24 + col * 234, y = 128 + row * 224;
      var on = i === cursor;
      var isYou = step === "opp" && c.id === homeId;
      var isAuto = step === "opp" && c.id === autoId && !isYou;
      rbox(ctx, x, y, 220, 206, 14, on ? "#ffd23f" : isYou ? "#0f2d4a" : "#10213b");
      if (on) {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2.5;
        ctx.stroke();
      } else if (isYou) {
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2.5;
        ctx.stroke();
      } else {
        ctx.strokeStyle = "rgba(255,255,255,0.12)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      /* Jersey swatch */
      rbox(ctx, x + 12, y + 12, 34, 24, 6, c.jersey);
      ctx.strokeStyle = on ? "#0d2748" : (c.trim || "#ffffff");
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = c.number || "#ffffff";
      ctx.font = "900 12px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(String(i + 1), x + 29, y + 24);
      /* Club name & archetype */
      ctx.textAlign = "left";
      ctx.fillStyle = on ? "#0d2748" : "#ffffff";
      ctx.font = "900 15px Trebuchet MS, sans-serif";
      ctx.fillText(c.short, x + 54, y + 20);
      ctx.fillStyle = on ? "#1e3a8a" : "#94a3b8";
      ctx.font = "800 10px Trebuchet MS, sans-serif";
      ctx.fillText(tagFn(c.id), x + 54, y + 34);
      /* OVR badge */
      rbox(ctx, x + 12, y + 44, 66, 20, 10, on ? "#0d2748" : "#ffd23f");
      ctx.fillStyle = on ? "#ffd23f" : "#0d2748";
      ctx.font = "900 11px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("OVR " + ovrFn(c.id), x + 45, y + 54);
      /* Contextual badge: YOUR BALLPARK / YOU / AUTO */
      if (step === "teams" && on) {
        rbox(ctx, x + 84, y + 44, 124, 20, 10, bag.ballpark(c.id).wall);
        ctx.fillStyle = bag.ballpark(c.id).wallCap;
        ctx.font = "900 9.5px Trebuchet MS, sans-serif";
        ctx.fillText(badgeLabel, x + 146, y + 54);
      } else if (isYou) {
        rbox(ctx, x + 84, y + 44, 124, 20, 10, "#0284c7");
        ctx.fillStyle = "#ffffff";
        ctx.font = "900 9.5px Trebuchet MS, sans-serif";
        ctx.fillText("YOU (HOME)", x + 146, y + 54);
      } else if (isAuto) {
        rbox(ctx, x + 84, y + 44, 124, 20, 10, "#10b981");
        ctx.fillStyle = "#052e16";
        ctx.font = "900 9.5px Trebuchet MS, sans-serif";
        ctx.fillText("AUTO MATCHUP", x + 146, y + 54);
      } else {
        ctx.fillStyle = on ? "#0d2748" : "#cbd5e1";
        ctx.font = "700 9.5px Trebuchet MS, sans-serif";
        ctx.textAlign = "right";
        ctx.fillText(venueFn(c.id), x + 206, y + 54);
        ctx.textAlign = "center";
      }
      /* 5 crisp stat bars: POW / CON / SPD / PIT / DEF */
      var r = rateFn(c.id);
      keys.forEach(function (kv, n) {
        var cy = y + 84 + n * 24;
        ctx.textAlign = "left";
        ctx.fillStyle = on ? "#0d2748" : "#e2e8f0";
        ctx.font = "800 11px Trebuchet MS, sans-serif";
        ctx.fillText(kv[0], x + 14, cy);
        for (var p = 0; p < 5; p++) {
          ctx.beginPath();
          ctx.arc(x + 68 + p * 26, cy, 6.2, 0, 6.3);
          ctx.fillStyle = p < r[kv[1]]
            ? (on ? "#0d2748" : "#ffd23f")
            : (on ? "rgba(13,39,72,0.22)" : "rgba(255,255,255,0.2)");
          ctx.fill();
        }
        ctx.textAlign = "right";
        ctx.fillStyle = on ? "#0d2748" : "#94a3b8";
        ctx.font = "800 10px Trebuchet MS, sans-serif";
        ctx.fillText(String(r[kv[1]]), x + 206, cy);
      });
    });
    /* Footer bar */
    ctx.textAlign = "center";
    ctx.fillStyle = "#94a3b8";
    ctx.font = "700 12px Trebuchet MS, sans-serif";
    ctx.fillText(step === "opp" ? "← → ↑ ↓ Move  ·  1–8 Jump  ·  Enter/Space Start Game  ·  Tap card to pick" : "← → ↑ ↓ Move  ·  1–8 Jump  ·  Enter/Space Next (Pick Opponent)  ·  Tap card to pick", 480, 586);
    ctx.textBaseline = "alphabetic";
  };
  bag.clubName = clubName;
  bag.fitText = fitText;
  bag.followCam = followCam;
  bag.REDUCED_MOTION_MQ = REDUCED_MOTION_MQ;
  bag.reducedMotion = reducedMotion;
  bag.motionPaused = motionPaused;
  bag.isMuted = isMuted;
  bag.clampDt = clampDt;
  bag.installPhoneHud = installPhoneHud;
  bag.removePhoneHud = removePhoneHud;
  bag.warnOnce = warnOnce;
  bag.audio = { blip: blip, startMusic: startMusic, stopMusic: stopMusic, soundOn: soundOn };
  bag.ensureArcade = ensureArcade;
  bag.noteFinish = noteFinish;
  bag.awardCup = awardCup;
  bag.press = press;
  bag.decay = decay;
  bag.take = take;
  bag.rng = function (seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  };
})(typeof window !== "undefined" ? window : globalThis);
