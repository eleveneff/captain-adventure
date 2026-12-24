/* Short CC0 cues. Kenney Interface Sounds. Nothing plays while sound is off. */
(function () {
  const files = {
    right: "assets/sfx/right.ogg",
    wrong: "assets/sfx/wrong.ogg",
    coin: "assets/sfx/coin.ogg",
    hit: "assets/sfx/hit.ogg",
    door: "assets/sfx/door.ogg"
  };
  const _warnTs = {};
  function _warnOnce(tag, err) {
    const now = Date.now();
    if (_warnTs[tag] && now - _warnTs[tag] < 10000) return;
    _warnTs[tag] = now;
    if (typeof console !== "undefined" && console.warn) console.warn(tag, err);
  }
  const clips = {};
  function muted() {
    const btn = document.getElementById("sound");
    if (btn && /off/i.test(btn.textContent || "")) return true;
    try {
      const C = window.CaptainAdventure;
      const state = C && C.state && C.state();
      if (state && state.sound === false) return true;
    } catch (err) { _warnOnce("sfx:muted", err); }
    return false;
  }
  let lastName = "";
  let lastAt = 0;
  function unlock() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try {
      if (!window.__caAudio) window.__caAudio = new Ctx();
      if (window.__caAudio.state === "suspended") window.__caAudio.resume();
    } catch (err) { _warnOnce("sfx:unlock", err); }
  }
  document.addEventListener("pointerdown", unlock);
  document.addEventListener("touchstart", unlock);
  function play(name) {
    if (muted() || !files[name]) return false;
    const now = performance.now();
    if (name === lastName && now - lastAt < 90) return false;
    lastName = name;
    lastAt = now;
    try {
      let clip = clips[name];
      if (!clip) {
        clip = new Audio(files[name]);
        clip.preload = "auto";
        clips[name] = clip;
      }
      clip.currentTime = 0;
      const pending = clip.play();
      if (pending && pending.catch) pending.catch(function (err) { _warnOnce("sfx:play", err); });
      return true;
    } catch (err) {
      return false;
    }
  }
  window.CASfx = { play: play, muted: muted, files: files };
  window.sportPill = function (label, icon, color) {
    let el = document.getElementById("sport-pill");
    if (!el) {
      el = document.createElement("div");
      el.id = "sport-pill";
      document.body.appendChild(el);
    }
    if (!label) {
      el.classList.remove("show");
      el.textContent = "";
      return;
    }
    el.style.background = color || "#1e5fa8";
    el.innerHTML = '<span class="ico"></span><span></span>';
    el.querySelector(".ico").textContent = icon || "";
    el.querySelector("span:last-child").textContent = label;
    el.classList.add("show");
  };
})();
