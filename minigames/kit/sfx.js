/* Tiny beeps, ported from eleveneff/american-beginnings-rpg world/minigames/sfx.js. Kit v1.
   Names stay the RPG names. Captain's Sound toggle and a hidden page stay silent. */
(function (root) {
  var bag = root.CAKit || (root.CAKit = {});
  function makeSfx() {
    var ac = null;
    var master = null;
    function silenced() {
      var hidden = root.document && root.document.hidden;
      var off = false;
      try {
        var CA = root.CaptainAdventure;
        if (CA && CA.state && CA.state().sound === false) off = true;
      } catch (e) {}
      return off || hidden;
    }
    function ctx() {
      if (!ac) {
        var AC = root.AudioContext || root.webkitAudioContext;
        if (!AC) return null;
        ac = new AC();
        master = ac.createGain();
        master.gain.value = 0.22;
        master.connect(ac.destination);
      }
      if (ac.state === "suspended") ac.resume();
      return ac;
    }
    function env(node, t, dur, vol, a) {
      var g = ac.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + (a == null ? 0.01 : a));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      node.connect(g);
      g.connect(master);
      node.start(t);
      node.stop(t + dur + 0.02);
    }
    function beep(freq, dur, type, vol, slide) {
      if (silenced()) return;
      try {
        var a = ctx();
        if (!a) return;
        var t = a.currentTime;
        var o = a.createOscillator();
        o.type = type || "sine";
        o.frequency.setValueAtTime(freq, t);
        if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, slide), t + dur);
        env(o, t, dur, vol == null ? 0.7 : vol);
      } catch (e) {}
    }
    function noise(dur, vol, freq) {
      if (silenced()) return;
      try {
        var a = ctx();
        if (!a) return;
        var t = a.currentTime;
        var n = Math.floor(a.sampleRate * dur);
        var buf = a.createBuffer(1, n, a.sampleRate);
        var d = buf.getChannelData(0);
        for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        var src = a.createBufferSource();
        src.buffer = buf;
        var f = a.createBiquadFilter();
        f.type = "bandpass";
        f.frequency.value = freq || 800;
        src.connect(f);
        env(f, t, dur, vol == null ? 0.4 : vol, 0.02);
      } catch (e) {}
    }
    var local = {
      hit: function () { beep(740, 0.11, "triangle", 0.7); },
      miss: function () { beep(196, 0.16, "square", 0.35, 110); },
      ok: function () { beep(660, 0.08, "triangle", 0.45); },
      win: function () { beep(523, 0.12, "triangle", 0.6); },
      thunk: function () { beep(130, 0.1, "sine", 0.7); },
      click: function () { beep(720, 0.04, "square", 0.25); },
      whoosh: function () { noise(0.22, 0.35, 1200); },
      splash: function () { noise(0.2, 0.4, 600); },
      paddle: function () { noise(0.12, 0.28, 500); },
      warn: function () { beep(392, 0.12, "triangle", 0.45); },
      water: function () { noise(0.18, 0.22, 700); },
      wood: function () { beep(180, 0.08, "square", 0.3); }
    };
    return {
      play: function (name) { if (silenced()) return; try { if (local[name]) local[name](); } catch (e) {} }
    };
  }
  bag.sfx = { makeSfx: makeSfx };
})(typeof window !== "undefined" ? window : globalThis);
