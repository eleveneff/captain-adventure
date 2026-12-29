/* Optional "Watch a video" at a monument. No coins, and it never gates a visit.
   The Gateway Arch button waits until an Arch interior exists. */
(function () {
  const _warnTs = {};
  function _warnOnce(tag, err) {
    const now = Date.now();
    if (_warnTs[tag] && now - _warnTs[tag] < 10000) return;
    _warnTs[tag] = now;
    if (typeof console !== "undefined" && console.warn) console.warn(tag, err);
  }
  const VIDEOS = {
    washington: { title: "Washington Monument", id: "69V4yS_2J0g" },
    liberty: { title: "Statue of Liberty", id: "H5tncvdWyeU" },
    ellis: { title: "Ellis Island", id: "SaAkpA5MdXg" },
    arch: { title: "Gateway Arch", id: "ViCP6SVlURw", needsInterior: true },
    rushmore: { title: "Mount Rushmore", id: "Acu8KvHytj8" }
  };

  let root = null;
  let btn = null;
  let openId = null;
  let iframe = null;
  let fallback = null;
  let openLink = null;
  let player = null;
  const played = new WeakSet();
  const SPEED = 1.25;

  function archInteriorReady() {
    const arch = window.ArchInterior;
    return !!(arch && (typeof arch.enter === "function" || typeof arch.door === "function" || typeof arch.inside === "function"));
  }

  function available(id) {
    const clip = VIDEOS[id];
    if (!clip) return false;
    if (clip.needsInterior && !archInteriorReady()) return false;
    return true;
  }

  function captain() {
    const CA = window.CaptainAdventure;
    return CA && CA.captain ? CA.captain.position : null;
  }

  function near(x, z, r) {
    const p = captain();
    if (!p || !Number.isFinite(x) || !Number.isFinite(z)) return false;
    return Math.hypot(p.x - x, p.z - z) < r;
  }

  function meshAt(id) {
    const CA = window.CaptainAdventure;
    if (!CA || !CA.scene) return null;
    let found = null;
    CA.scene.traverse((o) => {
      if (!found && o.userData && o.userData.monumentId === id) found = o;
    });
    return found;
  }

  function current() {
    if (openId) return openId;
    const arch = window.ArchInterior;
    if (arch && typeof arch.inside === "function" && arch.inside() && available("arch")) return "arch";
    const liberty = window.LibertyInterior;
    if (liberty && typeof liberty.inside === "function" && liberty.inside()) {
      const ellis = (liberty.spots || []).find((s) => s.id === "ellis");
      if (ellis && near(ellis.x, ellis.z, 8)) return "ellis";
      return "liberty";
    }
    const hall = window.Monuments;
    if (hall && typeof hall.inside === "function" && hall.inside()) return "washington";
    if (hall && typeof hall.door === "function" && hall.door()) {
      const door = hall.door();
      if (door && near(door.x, door.z, 4.5)) return "washington";
    }
    if (liberty && typeof liberty.door === "function" && liberty.door()) {
      const door = liberty.door();
      if (door && near(door.x, door.z, 4.5)) return "liberty";
    }
    const archMesh = meshAt("arch");
    if (archMesh && available("arch") && near(archMesh.position.x, archMesh.position.z, 14)) return "arch";
    const rush = meshAt("rushmore");
    if (rush && near(rush.position.x, rush.position.z, 24)) return "rushmore";
    return null;
  }

  function watchUrl(id) {
    return "https://www.youtube.com/watch?v=" + id;
  }

  function embedUrl(id) {
    const origin = encodeURIComponent(location.origin);
    return "https://www.youtube-nocookie.com/embed/" + id + "?rel=0&modestbranding=1&enablejsapi=1&origin=" + origin;
  }

  function playbackSpeed() {
    if (document.body && document.body.classList.contains("ca-reduce-motion")) return 1;
    if (window.CAReduceMotion) return 1;
    try {
      const game = window.CaptainAdventure;
      const save = game && game.state && game.state();
      if (save && save.reduceMotion) return 1;
    } catch (err) { _warnOnce("monument-video:yt-api-callback", err); }
    return SPEED;
  }

  function applyPlaybackRate(target) {
    let rates = [];
    try {
      if (target && typeof target.getAvailablePlaybackRates === "function") {
        const got = target.getAvailablePlaybackRates();
        if (Array.isArray(got)) rates = got;
      }
    } catch (err) { rates = []; }
    const want = playbackSpeed();
    const rate = rates.indexOf(want) >= 0 ? want : 1;
    try {
      if (target && typeof target.setPlaybackRate === "function") target.setPlaybackRate(rate);
    } catch (err) { _warnOnce("monument-video:yt-api-load", err); }
    return rate;
  }

  function onReady(event) {
    if (event && event.target) applyPlaybackRate(event.target);
  }

  function onState(event) {
    const target = event && event.target;
    if (!target || played.has(target)) return;
    const playing = window.YT && YT.PlayerState ? event.data === YT.PlayerState.PLAYING : event.data === 1;
    if (!playing) return;
    played.add(target);
    applyPlaybackRate(target);
  }

  function whenApi() {
    if (window.YT && window.YT.Player) return Promise.resolve();
    if (window.__ytApi) return window.__ytApi;
    window.__ytApi = new Promise((resolve) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () {
        if (typeof prev === "function") prev();
        resolve();
      };
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.onerror = () => resolve();
      document.head.appendChild(script);
    });
    return window.__ytApi;
  }

  function releasePlayer() {
    const currentPlayer = player;
    player = null;
    if (currentPlayer && typeof currentPlayer.destroy === "function") {
      try { currentPlayer.destroy(); } catch (err) { _warnOnce("monument-video:player-destroy", err); }
    }
  }

  function ensureIframe() {
    const frame = root.querySelector("#vid-frame");
    let node = document.getElementById("vid-embed");
    if (!node) {
      node = document.createElement("iframe");
      node.id = "vid-embed";
      node.title = "Monument video";
      node.setAttribute("allow", "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture");
      node.setAttribute("allowfullscreen", "");
      frame.insertBefore(node, frame.firstChild);
    }
    iframe = node;
    return node;
  }

  function ensure() {
    if (root) return;
    const css = document.createElement("style");
    css.textContent = [
      "#vid-watch{position:fixed;right:176px;bottom:48px;z-index:16;display:none;min-height:56px;padding:10px 16px;border-radius:16px;border:4px solid #ffc83d;background:#14336b;color:#fff;font:700 18px/1.2 Trebuchet MS,sans-serif;box-shadow:0 4px 0 #071a3d}",
      "#vid-modal{position:fixed;inset:0;z-index:80;display:none;align-items:center;justify-content:center;padding:20px;background:rgba(8,18,40,.72)}",
      "#vid-modal.show{display:flex}",
      "#vid-card{width:min(920px,94vw);max-height:calc(100vh - 40px);background:#f7f1e6;color:#2b2118;border:6px solid #8d6e63;border-radius:18px;padding:14px 16px 16px;box-shadow:0 16px 40px rgba(0,0,0,.35);display:flex;flex-direction:column;gap:12px}",
      "#vid-card h2{margin:0;font:700 26px/1.2 Georgia,serif}",
      "#vid-frame{position:relative;width:100%;aspect-ratio:16/9;background:#1c140e;border-radius:12px;overflow:hidden}",
      "#vid-frame iframe{width:100%;height:100%;border:0;display:block}",
      "#vid-fallback{display:none;min-height:180px;align-items:center;justify-content:center;text-align:center;padding:18px;background:#1c140e;color:#f7f1e6;border-radius:12px}",
      "#vid-fallback.show{display:flex;flex-direction:column;gap:12px}",
      "#vid-fallback p{margin:0;font:18px/1.4 Georgia,serif}",
      "#vid-open{display:inline-block;min-height:56px;padding:12px 18px;border-radius:14px;background:#ffc83d;color:#10234d;font:700 20px/1.2 Trebuchet MS,sans-serif;text-decoration:none}",
      "#vid-close{min-height:64px;border:0;border-radius:14px;background:#6d4c2f;color:#fff;font:700 22px/1 Trebuchet MS,sans-serif;cursor:pointer}",
      "@media (max-height:700px){#vid-card h2{font-size:22px}#vid-close{min-height:56px}}"
    ].join("");
    document.head.appendChild(css);
    btn = document.createElement("button");
    btn.id = "vid-watch";
    btn.type = "button";
    btn.textContent = "Watch a video";
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const id = current();
      if (id) open(id);
    });
    document.body.appendChild(btn);
    root = document.createElement("div");
    root.id = "vid-modal";
    root.innerHTML = '<div id="vid-card"><h2 id="vid-title"></h2><div id="vid-frame"><iframe id="vid-embed" title="Monument video" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div><div id="vid-fallback"><p>This video can\'t play in the game right now.</p><a id="vid-open" target="_blank" rel="noopener">Open on YouTube</a></div><button id="vid-close" type="button">Close</button></div>';
    document.body.appendChild(root);
    iframe = root.querySelector("#vid-embed");
    fallback = root.querySelector("#vid-fallback");
    openLink = root.querySelector("#vid-open");
    root.querySelector("#vid-frame").addEventListener("error", () => showFallback(), true);
    root.querySelector("#vid-close").addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      close();
    });
    root.addEventListener("click", (e) => {
      if (e.target === root) close();
    });
    window.addEventListener("keydown", (e) => {
      if (!openId) return;
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
    });
  }

  function showFallback() {
    if (!fallback) return;
    const node = document.getElementById("vid-embed") || iframe;
    if (node) node.removeAttribute("src");
    root.querySelector("#vid-frame").style.display = "none";
    fallback.classList.add("show");
  }

  function showEmbed(clip) {
    root.querySelector("#vid-frame").style.display = "";
    fallback.classList.remove("show");
    openLink.href = watchUrl(clip.id);
    if (navigator.onLine === false) {
      showFallback();
      return;
    }
    releasePlayer();
    const node = ensureIframe();
    node.src = embedUrl(clip.id);
    whenApi().then(() => {
      if (!openId || !document.getElementById("vid-embed") || !window.YT || !YT.Player) return;
      try {
        player = new YT.Player("vid-embed", { events: { onReady: onReady, onStateChange: onState } });
      } catch (err) { _warnOnce("monument-video:player-mount", err); }
    });
  }

  function open(id) {
    const clip = VIDEOS[id];
    if (!clip || !available(id)) return false;
    ensure();
    const before = score();
    openId = id;
    root.querySelector("#vid-title").textContent = clip.title;
    showEmbed(clip);
    root.classList.add("show");
    window.__videoPause = 1;
    btn.style.display = "none";
    if (score() !== before) window.__videoCoins = score() - before;
    return true;
  }

  function close() {
    if (!openId) return false;
    openId = null;
    window.__videoPause = 0;
    releasePlayer();
    if (!document.getElementById("vid-embed")) ensureIframe();
    if (iframe) iframe.removeAttribute("src");
    if (root) root.classList.remove("show");
    refresh();
    return true;
  }

  function score() {
    const CA = window.CaptainAdventure;
    if (!CA || !CA.state) return 0;
    return Math.floor(Number(CA.state().score) || 0);
  }

  function inVehicleOrRace() {
    const cls = document.body && document.body.classList;
    return !!(cls && (cls.contains("v51-racing") || cls.contains("driving") || cls.contains("v82-riding")));
  }

  function refresh() {
    ensure();
    if (window.__shotMute || openId || inVehicleOrRace()) {
      btn.style.display = "none";
      btn.removeAttribute("data-monument");
      return;
    }
    const id = current();
    const clip = id && VIDEOS[id];
    if (!clip || !available(id)) {
      btn.style.display = "none";
      btn.removeAttribute("data-monument");
      return;
    }
    btn.style.display = "block";
    btn.dataset.monument = id;
    btn.textContent = "Watch a video";
  }

  ensure();
  let refreshTimer = setInterval(function () {
    if (typeof document !== "undefined" && document.hidden) return;
    refresh();
  }, 250);

  window.MonumentVideo = {
    VIDEOS: VIDEOS,
    available: available,
    current: current,
    open: open,
    close: close,
    paused: () => !!window.__videoPause,
    refresh: refresh,
    applyPlaybackRate: applyPlaybackRate,
    onReady: onReady,
    onState: onState,
    stopTimer: function () { if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; } }
  };
  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("pagehide", function () { if (window.MonumentVideo && window.MonumentVideo.stopTimer) window.MonumentVideo.stopTimer(); });
  }
})();
