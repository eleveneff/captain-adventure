/* Shared feel for the sports mini-games.
   Original synthesized tones (square / triangle). They stay silent when
   Captain Adventure's Sound toggle is off. No sampled commercial audio. */
(function (root) {
  var bag = root.CASports || (root.CASports = {});

  bag.GULLS = { id: "gulls", name: "HARBOR GULLS", short: "GULLS", jersey: "#1e5fa8", trim: "#ffd23f" };
  bag.OPPONENTS = [
    { id: "gladiators", name: "GOLDEN GATE GLADIATORS", short: "GLADIATORS", jersey: "#c44b32", trim: "#f0d090" },
    { id: "rockets", name: "RUSHMORE ROCKETS", short: "ROCKETS", jersey: "#5e5a54", trim: "#e4dcc8" },
    { id: "outlaws", name: "ALAMO OUTLAWS", short: "OUTLAWS", jersey: "#8a5a32", trim: "#f0d060" },
    { id: "explorers", name: "GATEWAY ARCH EXPLORERS", short: "EXPLORERS", jersey: "#7f949e", trim: "#243038" },
    { id: "minutemen", name: "MONUMENT MINUTEMEN", short: "MINUTEMEN", jersey: "#1d3557", trim: "#f4efe2" },
    { id: "torches", name: "LIBERTY TORCHES", short: "TORCHES", jersey: "#1f6e5c", trim: "#f2b43a" },
    { id: "coconuts", name: "COASTAL COCONUTS", short: "COCONUTS", jersey: "#8a542c", trim: "#f7f4ea" }
  ];

  function state() {
    try {
      if (root.CaptainAdventure && root.CaptainAdventure.state) return root.CaptainAdventure.state();
    } catch (e) {}
    return null;
  }

  function soundOn(env) {
    if (env) return !!env();
    var s = state();
    if (s && s.sound === false) return false;
    return true;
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
    if (!a.opp) a.opp = {};
    ["tecmo", "baseball", "football"].forEach(function (id) {
      if (!a.diff[id]) a.diff[id] = "easy";
      if (!a.open[id]) a.open[id] = { normal: false, hard: false };
    });
    return a;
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

  bag.audio = { blip: blip, startMusic: startMusic, stopMusic: stopMusic, soundOn: soundOn };
  bag.ensureArcade = ensureArcade;
  bag.noteFinish = noteFinish;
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
