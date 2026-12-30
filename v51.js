/* Captain Adventure 5.1 — Liberty Isle.
   Five stations on the engine island "liberty". Saves live on state.v51 and do not touch coins. */
(function () {
  const _warnTs = {};
  function _warnOnce(tag, err) {
    const now = Date.now();
    if (_warnTs[tag] && now - _warnTs[tag] < 10000) return;
    _warnTs[tag] = now;
    if (typeof console !== "undefined" && console.warn) console.warn(tag, err);
  }
  const CA = window.CaptainAdventure;
  const BANK = window.LIBERTY_BANK;
  if (!CA || !BANK) return;
  const VER = "Captain Adventure 8.2";
  const REGIONS = BANK.regions;
  let PACK = null;
  let ERAS = [];
  let readyResolve = null;
  const readyP = new Promise((resolve) => { readyResolve = resolve; });

  function state() { return CA.state(); }
  function coins() { return Math.max(0, Math.floor(Number(state().score) || 0)); }
  function setCoins(n) { CA.setScore(Math.max(0, Math.floor(n))); return coins(); }
  function persist() { if (CA.save) CA.save(); }
  function bag() {
    const s = state();
    const fresh = !s.v51 || typeof s.v51 !== "object" || Array.isArray(s.v51);
    if (fresh) s.v51 = {};
    const v = s.v51;
    v.ver = 1;
    if (!Array.isArray(v.placed)) v.placed = [];
    if (!v.flags || typeof v.flags !== "object") v.flags = {};
    if (!Array.isArray(v.postcards)) v.postcards = [];
    if (!v.landmarks || typeof v.landmarks !== "object") v.landmarks = {};
    if (!v.cleared || typeof v.cleared !== "object") v.cleared = {};
    if (!v.quiz || typeof v.quiz !== "object") v.quiz = { rounds: 0, stars: 0, best: 0 };
    if (!v.race || typeof v.race !== "object") v.race = { runs: 0, best: 0 };
    if (!v.eras || typeof v.eras !== "object" || Array.isArray(v.eras)) v.eras = {};
    if (!v.tiers || typeof v.tiers !== "object" || Array.isArray(v.tiers)) v.tiers = {};
    if (!v.tierCleared || typeof v.tierCleared !== "object" || Array.isArray(v.tierCleared)) v.tierCleared = {};
    if (!v.seen || typeof v.seen !== "object" || Array.isArray(v.seen)) v.seen = { states: [], eras: [], landmarks: [] };
    if (!Array.isArray(v.seen.states)) v.seen.states = [];
    if (!Array.isArray(v.seen.eras)) v.seen.eras = [];
    if (!Array.isArray(v.seen.landmarks)) v.seen.landmarks = [];
    if (v.landmarks["Statue of Liberty"] && !v.landmarks.liberty) v.landmarks.liberty = 1;
    if (v.pennant == null) v.pennant = 0;
    if (v.quiz.streak == null) v.quiz.streak = 0;
    if (v.quiz.bestStreak == null) v.quiz.bestStreak = 0;
    if (v.quiz.ribbon == null) v.quiz.ribbon = 0;
    if (fresh) persist();
    return v;
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }
  function kit() { return CA.gfxKit; }
  function byName(name) { return BANK.states.find((s) => s.name === name); }

  let isle = null;
  let stations = [];
  let rooms = [];
  let flags = {};
  let monuments = {};
  let session = null;
  let nearest = null;
  let lay = null;
  let mountainBlock = null;
  let host = null;
  let shoreFoam = null;
  let mapMesh = null;
  let mapAnchor = null;
  let caveAnchor = null;
  let caveWalls = null;
  let builderPlot = null;
  let bridgeWalk = null;
  let bridgeBlend = 0;
  let alamoAnchor = null;
  let rallyPad = null;
  let rushmorePhoto = null;
  let granitePhoto = null;
  let limestonePhoto = null;
  let rushmoreTint = { r: 179 / 255, g: 174 / 255, b: 179 / 255 };
  const GROW = 1.275;
  const SHORE = 1.112;
  let LIBERTY_F = 16;
  const LIBERTY_APPROVED = { x: 245, z: 170 };
  let LIBERTY_S = 50;
  const LIBERTY_R = 7.2;
  const BRIDGE_A = [12, 30];
  const BRIDGE_B = [14.8, 44];
  const PIER_A = [17.8, 55.7];
  const PIER_B = [19.4, 60.5];
  let libertyDock = null;
  const CHAN = { s: 17.4, half: 1.65, f0: 16, f1: 34 };
  const CAVE = { f: 6.4, s: 0.3 };
  const LAYOUT = {
    map: [11.5, -17.2],
    tunnel: [CAVE.f + 2.5, CAVE.s],
    lawn: [15.2, -14.2],
    builder: [21.2, 13.2],
    quiz: [7.6, 16.4],
    table: [14.4, -15.6],
    plot: [18.8, 11.4],
    flag: [10.4, 14.2],
    isleSign: [23.0, 3.5]
  };
  const ui = { layer: null, prompt: null };

  function worldPos(x, z) {
    const wx = isle.cx + x;
    const wz = isle.cz + z;
    let y = 0.2;
    try { y = isle.ground(wx, wz); } catch (err) { y = 0.2; }
    if (!Number.isFinite(y)) y = 0.2;
    return { x: wx, y: y, z: wz };
  }

  function css() {
    if (document.getElementById("v51-style")) return;
    const s = document.createElement("style");
    s.id = "v51-style";
    s.textContent = `
#liberty-layer{position:fixed;top:16px;right:118px;bottom:16px;width:min(420px,calc(100vw - 200px));z-index:18;display:none}
#liberty-layer.show{display:block}
#liberty-layer.compact{top:50%;right:auto;bottom:auto;left:50%;width:min(280px,calc(100vw - 48px));height:auto;transform:translate(-50%,-50%)}
#liberty-layer.compact #liberty-card{height:auto;overflow:visible;padding:14px 16px 12px}
#liberty-layer.compact h2,#liberty-layer.compact p{text-align:center;margin:4px 0}
#liberty-layer.compact .acts{display:flex;justify-content:center;gap:8px;margin-top:10px}
body.liberty-open #shop-btn,body.liberty-open #prompt,body.liberty-open #liberty-prompt,body.v51-racing #hint{visibility:hidden !important}
#liberty-card{height:100%;overflow:auto;background:#fffdf6;color:#10234d;border:6px solid #ffc83d;border-radius:22px;padding:12px 14px 16px;box-shadow:0 16px 36px rgba(7,20,48,.28)}
#liberty-card h2{margin:0 0 6px;font-size:22px}
#liberty-card p{margin:6px 0}
#liberty-card button{font:800 16px/1.25 Trebuchet MS,sans-serif;border-radius:12px;border:0;background:#14336b;color:#fff;padding:10px 12px;min-height:48px;cursor:pointer;margin:4px 4px 0 0}
#liberty-card button.ghost{background:#fff;color:#14336b;border:3px solid #00a7a0}
.liberty-fact{background:#fff;border:4px solid #14336b;border-radius:16px;padding:10px;margin:8px 0}
.liberty-fact b{display:block;font-size:18px}
.postcard{position:relative;background:#fff8e8;border:3px solid #c0392b;border-radius:8px;padding:12px 14px 10px;margin:8px 0;box-shadow:4px 4px 0 rgba(20,40,80,.15);min-height:92px}
.postcard .stamp{position:absolute;top:8px;right:8px;width:42px;height:48px;border:2px dashed #c0392b;color:#c0392b;font-weight:800;display:flex;align-items:center;justify-content:center;transform:rotate(8deg);animation:caPassportStamp .48s cubic-bezier(.22,1,.36,1) both}
@media (prefers-reduced-motion:reduce){.postcard .stamp{animation:none}}
.postcard b{display:block;font-size:18px;margin-right:52px}
.wheel-wrap{position:relative;width:230px;height:230px;margin:10px auto 4px}
.wheel-pointer{position:absolute;left:50%;top:-2px;transform:translateX(-50%);width:0;height:0;border-left:11px solid transparent;border-right:11px solid transparent;border-top:20px solid #10234d;z-index:2}
.wheel{width:230px;height:230px;border-radius:50%;border:6px solid #14336b;background:conic-gradient(#14336b 0 20%,#e6a817 0 40%,#c0392b 0 60%,#1e88e5 0 80%,#2e7d32 0 100%);position:relative;transition:transform 1.15s cubic-bezier(.12,.8,.16,1)}
.wheel span{position:absolute;width:76px;margin-left:-38px;margin-top:-8px;text-align:center;font-size:12px;font-weight:800;color:#fff;text-shadow:0 1px 2px #10234d}
#liberty-prompt{position:fixed;left:50%;bottom:76px;transform:translateX(-50%);z-index:16;display:none}
#liberty-prompt.show{display:block}
#liberty-prompt button{font:800 18px Trebuchet MS,sans-serif;background:#14336b;color:#fff;border:3px solid #ffc83d;border-radius:14px;padding:8px 14px}
body.v51-racing #prize-bar,body.v51-racing #badges,body.v51-racing #winter-banner,body.v51-racing .hud-row,body.v51-racing .hud-goal,body.v51-racing #hud-goal,body.v51-racing #hud-dock,body.v51-racing .hud-dock,body.v51-racing #winter-watch,body.v51-racing #v50-season{opacity:0!important;pointer-events:none!important}
body.v51-racing #joy,body.v51-racing #act,body.v51-racing #boost,body.v51-racing #hint,body.v51-racing #prompt,body.v51-racing #vid-watch{display:none!important;pointer-events:none!important}
body.v51-racing .ca-hud-bottom,body.v51-racing #hud-hint{opacity:0!important;pointer-events:none!important}

#v51-course-select{position:fixed;inset:0;z-index:25;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 35%,rgba(16,42,88,.86),rgba(5,12,28,.95));backdrop-filter:blur(8px);font-family:Trebuchet MS,system-ui,sans-serif;color:#fff;padding:16px}
#v51-course-select .cs-box{width:min(940px,96vw);background:linear-gradient(180deg,rgba(14,28,58,.96),rgba(7,15,34,.98));border:2.5px solid rgba(255,200,61,.85);border-radius:22px;padding:18px 22px;box-shadow:0 22px 60px rgba(0,0,0,.6)}
#v51-course-select .cs-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}
#v51-course-select .cs-head h2{margin:0;font-size:26px;letter-spacing:.5px;color:#ffd54f}
#v51-course-select .cs-head button{font:800 14px Trebuchet MS,sans-serif;background:transparent;color:#cbd5e1;border:2px solid rgba(255,255,255,.3);border-radius:10px;padding:6px 14px;cursor:pointer}
#v51-course-select .cs-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
#v51-course-select .cs-card{background:linear-gradient(180deg,rgba(255,255,255,.08),rgba(255,255,255,.03));border:2px solid rgba(255,255,255,.18);border-radius:16px;padding:12px;display:flex;flex-direction:column;gap:8px;cursor:pointer;transition:transform .14s ease,border-color .14s ease}
#v51-course-select .cs-card:hover,#v51-course-select .cs-card.sel{border-color:#00e5ff;transform:translateY(-3px);box-shadow:0 10px 24px rgba(0,229,255,.25)}
#v51-course-select .cs-tag{font-size:10px;letter-spacing:1.1px;font-weight:900;padding:2px 8px;border-radius:99px;align-self:flex-start;color:#0b1a36;background:#ffd54f}
#v51-course-select .cs-name{font-size:16px;font-weight:900;line-height:1.15;min-height:36px}
#v51-course-select .cs-meta{display:flex;justify-content:space-between;font-size:12px;color:#94a3b8;font-weight:800}
#v51-course-select .cs-go{margin-top:4px;font:900 14px Trebuchet MS,sans-serif;background:linear-gradient(180deg,#16a34a,#15803d);color:#fff;border:2px solid #bbf7d0;border-radius:11px;padding:8px;cursor:pointer}
#v51-race{display:none;position:fixed;inset:0;z-index:18;pointer-events:none;font:800 16px/1.2 Trebuchet MS,system-ui,sans-serif;color:#fff;user-select:none}
body.v51-racing #v51-race{display:block}
#v51-race .r-top{position:absolute;top:86px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:12px;width:min(680px,calc(100vw - 180px));justify-content:center}
#v51-race .r-pill{background:linear-gradient(180deg,rgba(12,24,52,.86),rgba(7,15,34,.92));border:2px solid rgba(255,200,61,.78);border-radius:16px;padding:7px 14px;backdrop-filter:blur(8px);box-shadow:0 8px 24px rgba(0,0,0,.38),inset 0 1px 0 rgba(255,255,255,.18)}
#v51-race .r-pos{display:flex;align-items:baseline;gap:5px;min-width:118px;justify-content:center}
#v51-race .r-pos #v51-pos{font-size:28px;font-weight:900;letter-spacing:-.5px;color:#ffd54f;text-shadow:0 2px 8px rgba(255,213,79,.45)}
#v51-race .r-pos small{font-size:12px;color:#cbd5e1;font-weight:800}
#v51-race .r-center{display:flex;flex-direction:column;align-items:center;gap:5px;min-width:250px;flex:1;max-width:340px}
#v51-race .r-timer-row{display:flex;align-items:center;gap:12px;width:100%;justify-content:center}
#v51-race #v51-time{font-size:24px;font-weight:900;letter-spacing:.5px;color:#ffffff;font-variant-numeric:tabular-nums}
#v51-race #v51-time.low{color:#ff5252;text-shadow:0 0 10px rgba(255,82,82,.7)}
#v51-race #v51-checks{font-size:12px;letter-spacing:.4px;color:#7dd3fc;background:rgba(0,229,255,.14);border:1px solid rgba(0,229,255,.45);border-radius:99px;padding:2px 9px}
#v51-race .r-route{position:relative;width:100%;height:8px;background:rgba(255,255,255,.16);border-radius:99px;overflow:visible}
#v51-race .r-route-fill{position:absolute;left:0;top:0;bottom:0;border-radius:99px;background:linear-gradient(90deg,#00e5ff,#ffd54f);width:0%;box-shadow:0 0 8px rgba(0,229,255,.65)}
#v51-race .r-pin{position:absolute;top:50%;width:9px;height:9px;border-radius:50%;transform:translate(-50%,-50%);background:#334155;border:2px solid #94a3b8}
#v51-race .r-pin.hit{background:#ffd54f;border-color:#fff;box-shadow:0 0 7px #ffd54f}
#v51-race .r-car-dot{position:absolute;top:50%;width:12px;height:12px;border-radius:50%;transform:translate(-50%,-50%);background:#ff3d3d;border:2px solid #fff;box-shadow:0 0 8px #ff5252;z-index:2}
#v51-race #v51-toast{position:absolute;top:164px;left:50%;transform:translateX(-50%);font-size:20px;font-weight:900;letter-spacing:.6px;text-transform:uppercase;color:#ffd54f;background:rgba(10,20,44,.78);border:2px solid rgba(0,229,255,.65);border-radius:99px;padding:5px 18px;text-shadow:0 2px 6px rgba(0,0,0,.6);opacity:0;transition:opacity .18s ease,transform .18s ease;white-space:nowrap}
#v51-race #v51-toast.show{opacity:1;transform:translateX(-50%) scale(1.03)}
#v51-race #v51-countdown{position:absolute;top:40%;left:50%;transform:translate(-50%,-50%);font-size:88px;font-weight:900;letter-spacing:2px;color:#ffd54f;text-shadow:0 6px 0 #0b1a36,0 12px 32px rgba(0,229,255,.65);opacity:0;pointer-events:none;transition:opacity .15s ease}
#v51-race #v51-countdown.show{opacity:1}
#v51-race .r-dash{position:absolute;right:20px;bottom:108px;display:flex;align-items:center;gap:10px;background:linear-gradient(180deg,rgba(12,24,52,.88),rgba(7,15,34,.94));border:2px solid rgba(0,229,255,.72);border-radius:18px;padding:8px 14px;backdrop-filter:blur(8px);box-shadow:0 10px 26px rgba(0,0,0,.42)}
#v51-race #v51-minimap{position:absolute;left:20px;bottom:108px;width:136px;height:96px;border-radius:14px;background:linear-gradient(180deg,rgba(10,20,44,.82),rgba(6,13,30,.9));border:2px solid rgba(0,229,255,.65);box-shadow:0 8px 22px rgba(0,0,0,.38);pointer-events:none}
#v51-drift-pip{display:inline-block;width:8px;height:8px;border-radius:50%;margin-left:5px;background:rgba(255,255,255,.2);vertical-align:middle;transition:background .1s,box-shadow .1s}
#v51-drift-pip.t1{background:#00e5ff;box-shadow:0 0 8px #00e5ff}
#v51-drift-pip.t2{background:#ffd54f;box-shadow:0 0 10px #ffd54f}
.cs-weather{background:rgba(15,23,42,.85);color:#cbd5e1;border:2px solid rgba(148,163,184,.5);border-radius:99px;padding:6px 14px;font:900 12px Trebuchet MS,sans-serif;cursor:pointer;letter-spacing:.6px;margin-left:auto;margin-right:10px}
.cs-weather.on{background:linear-gradient(90deg,#0284c7,#0ea5e9);color:#fff;border-color:#00e5ff;box-shadow:0 0 12px rgba(0,229,255,.45)}
.cs-garage{margin-top:14px;background:rgba(8,16,36,.76);border:1.5px solid rgba(0,229,255,.35);border-radius:14px;padding:10px 14px;display:flex;align-items:center;gap:18px;flex-wrap:wrap}
.cs-g-preview{width:58px;height:30px;border-radius:8px;border:2px solid rgba(255,255,255,.45);position:relative;overflow:hidden;flex-shrink:0;box-shadow:0 4px 10px rgba(0,0,0,.4)}
.cs-g-preview i{position:absolute;left:50%;top:0;bottom:0;width:10px;transform:translateX(-50%);display:block}
.cs-g-preview b{position:absolute;right:5px;bottom:4px;width:9px;height:9px;border-radius:50%;border:2px solid #111;display:block}
.cs-g-group{display:flex;align-items:center;gap:7px}
.cs-g-lbl{font:900 11px Trebuchet MS,sans-serif;letter-spacing:.8px;color:#94a3b8;text-transform:uppercase;margin-right:2px}
.cs-sw{width:22px;height:22px;border-radius:50%;border:2px solid rgba(255,255,255,.3);cursor:pointer;padding:0;transition:transform .1s}
.cs-sw.sel{border-color:#fff;transform:scale(1.18);box-shadow:0 0 8px rgba(0,229,255,.75)}
#v51-race .r-tach{width:76px;height:48px;position:relative}
#v51-race .r-tach svg{width:76px;height:48px;overflow:visible}
#v51-race #v51-speed{font-size:28px;font-weight:900;line-height:1;color:#fff;font-variant-numeric:tabular-nums;text-align:right;min-width:58px}
#v51-race .r-mph-lbl{font-size:10px;letter-spacing:1.2px;color:#7dd3fc;text-align:right;font-weight:900}
#v51-race .r-nitro-wrap{display:flex;flex-direction:column;gap:4px;width:96px}
#v51-race .r-nitro-lbl{font-size:10px;letter-spacing:1px;color:#00e5ff;font-weight:900;display:flex;justify-content:space-between}
#v51-race .r-nitro-bar{height:10px;background:rgba(255,255,255,.15);border-radius:99px;overflow:hidden;border:1px solid rgba(0,229,255,.4)}
#v51-race #v51-nitro-fill{height:100%;width:100%;border-radius:99px;background:linear-gradient(90deg,#00b0ff,#00e5ff,#ffffff);box-shadow:0 0 10px #00e5ff;transition:width .06s linear}
#v51-race .pad{position:absolute;left:0;right:0;bottom:18px;display:flex;justify-content:space-between;align-items:flex-end;padding:0 20px;pointer-events:none}
#v51-race .pad-l,#v51-race .pad-r{display:flex;gap:10px;align-items:center;pointer-events:auto}
#v51-race .pad button{font:900 15px Trebuchet MS,sans-serif;background:linear-gradient(180deg,rgba(20,51,107,.92),rgba(10,28,62,.95));color:#fff;border:2.5px solid rgba(255,200,61,.85);border-radius:16px;padding:14px 18px;min-width:74px;box-shadow:0 6px 16px rgba(0,0,0,.38),inset 0 1px 0 rgba(255,255,255,.22);cursor:pointer;touch-action:none}
#v51-race .pad button:active{transform:translateY(2px) scale(.97)}
#v51-race .pad button.gas{background:linear-gradient(180deg,#16a34a,#15803d);border-color:#bbf7d0;min-width:86px;padding:16px 20px;font-size:16px}
#v51-race .pad button.boost{background:linear-gradient(180deg,#0284c7,#0369a1);border-color:#00e5ff;min-width:84px;box-shadow:0 0 16px rgba(0,229,255,.45)}
#v51-race .pad button.brk{background:linear-gradient(180deg,#dc2626,#991b1b);border-color:#fecaca;min-width:68px;padding:12px 14px;font-size:13px}
#v51-lines{position:absolute;inset:0;opacity:0;pointer-events:none;transition:opacity .12s linear;background:radial-gradient(ellipse at center,transparent 52%,rgba(0,229,255,.18) 88%,rgba(0,229,255,.32) 100%)}
#v51-lines i{position:absolute;display:block;pointer-events:none}
#v51-lines i:nth-child(1){left:0;top:0;bottom:0;width:12%;background:repeating-linear-gradient(108deg,transparent 0,transparent 26px,rgba(255,255,255,.28) 26px,rgba(255,255,255,.28) 28px);-webkit-mask-image:linear-gradient(90deg,#000 0%,transparent 100%);mask-image:linear-gradient(90deg,#000 0%,transparent 100%)}
#v51-lines i:nth-child(2){right:0;top:0;bottom:0;width:12%;background:repeating-linear-gradient(72deg,transparent 0,transparent 26px,rgba(255,255,255,.28) 26px,rgba(255,255,255,.28) 28px);-webkit-mask-image:linear-gradient(270deg,#000 0%,transparent 100%);mask-image:linear-gradient(270deg,#000 0%,transparent 100%)}
#v51-lines i:nth-child(3){left:10%;right:10%;top:0;height:9%;background:repeating-linear-gradient(180deg,transparent 0,transparent 18px,rgba(0,229,255,.16) 18px,rgba(0,229,255,.16) 20px);-webkit-mask-image:linear-gradient(180deg,#000 0%,transparent 100%);mask-image:linear-gradient(180deg,#000 0%,transparent 100%)}
@media (max-width:700px){#liberty-layer{top:108px;right:70px;left:8px;bottom:8px;width:auto}#liberty-layer.compact{top:50%;right:auto;bottom:auto;left:50%;width:min(280px,calc(100vw - 28px));height:auto;transform:translate(-50%,-50%)}}
`;
    document.head.appendChild(s);
  }

  function ensureUi() {
    css();
    if (!ui.layer) {
      ui.layer = document.createElement("div");
      ui.layer.id = "liberty-layer";
      ui.layer.innerHTML = '<div id="liberty-card"></div>';
      ui.layer.addEventListener("pointerdown", (e) => e.stopPropagation());
      document.body.appendChild(ui.layer);
      ui.prompt = document.createElement("div");
      ui.prompt.id = "liberty-prompt";
      document.body.appendChild(ui.prompt);
      ui.prompt.addEventListener("click", () => { if (nearest) openStation(nearest.id); });
    }
  }
  function card() { return document.getElementById("liberty-card"); }
  function showCard(html, compact) {
    ensureUi();
    ui.layer.classList.toggle("compact", !!compact);
    ui.layer.classList.add("show");
    document.body.classList.add("liberty-open");
    card().innerHTML = html;
    card().querySelectorAll("[data-i]").forEach((btn) => {
      btn.onclick = () => answer(Number(btn.dataset.i));
    });
    const exit = card().querySelector("#liberty-exit");
    if (exit) exit.onclick = closePlay;
    const next = card().querySelector("#liberty-next");
    if (next) next.onclick = advance;
    card().querySelectorAll("[data-build]").forEach((btn) => {
      btn.onclick = () => startBuild(btn.dataset.build);
    });
    const spin = card().querySelector("#liberty-spin");
    if (spin) spin.onclick = spinWheel;
    const raceBtn = card().querySelector("#liberty-race");
    if (raceBtn) raceBtn.onclick = () => {
      showCourseSelect();
    };
  }
  function closePlay() {
    stopRace();
    if (rallyVisActive) ensureRallyVisible(false);
    document.body.classList.remove("v51-racing");
    session = null;
    document.body.classList.remove("liberty-open");
    if (ui.layer) ui.layer.classList.remove("show");
  }

  function payout(stationId, firstTry) {
    const tier = session && session.tier ? session.tier : 1;
    const key = stationId + ":" + tier;
    if (tier > 1 && !bag().tierCleared[key]) return 0;
    const cleared = !!bag().cleared[stationId];
    const base = firstTry ? 10 : 5;
    const gain = cleared ? Math.max(1, Math.floor(base / 2)) : base;
    setCoins(coins() + gain);
    return gain;
  }

  function practiceFor(q) {
    const fact = String((q && q.fact) || "");
    const question = String((q && q.question) || "");
    const text = question + " " + fact;
    if (q && q.type === "order" && q.events && q.events.length >= 2) {
      const sorted = q.events.map((ev) => ({ year: ev.year, text: ev.text || ev.title })).sort((a, b) => a.year - b.year);
      return {
        type: "choice",
        skill: "order",
        fact: q.fact,
        question: "Practice, for no coins. Which of these happened first?",
        choices: [sorted[0].text, sorted[sorted.length - 1].text, "They happened in the same year", "Neither one is a real event"],
        answer: 0,
        explanation: sorted[0].text + " came first, in " + sorted[0].year + "."
      };
    }
    if (/region/i.test(text)) {
      const named = q && q.state && byName(q.state);
      const other = BANK.states.find((s) => !named || s.region !== named.region) || BANK.states[0];
      return {
        type: "choice",
        skill: "region",
        fact: other.fact,
        question: "Practice, for no coins. Which region of the United States is " + other.name + " in?",
        choices: REGIONS.slice(),
        answer: REGIONS.indexOf(other.region),
        explanation: other.name + " is in the " + other.region + "."
      };
    }
    if (/border/i.test(text)) {
      const s = BANK.states.find((row) => row.neighbors && row.neighbors.length);
      const made = makeBorderQuestion(s);
      made.skill = "border";
      made.question = "Practice, for no coins. " + made.question;
      return made;
    }
    if (/capital/i.test(text)) {
      const s = BANK.states[1] || BANK.states[0];
      const others = BANK.states.filter((row) => row.name !== s.name);
      return {
        type: "choice",
        skill: "capital",
        fact: s.capital + " is the capital of " + s.name + ".",
        question: "Practice, for no coins. " + s.capital + " is the capital of which state?",
        choices: [s.name, others[0].name, others[1].name, others[2].name],
        answer: 0,
        explanation: s.capital + " is the capital of " + s.name + "."
      };
    }
    const yearHit = fact.match(/\b(1[4-9]\d{2}|20\d{2})\b/);
    if (yearHit) {
      const year = Number(yearHit[1]);
      return {
        type: "choice",
        skill: "year",
        fact: fact,
        question: "Practice, for no coins. Which year is named in that fact?",
        choices: [String(year), String(year + 11), String(year - 7), String(year + 40)],
        answer: 0,
        explanation: "The year in the fact is " + year + "."
      };
    }
    if (q && q.choices && q.choices.length >= 2 && q.answer >= 0 && q.answer < q.choices.length) {
      return {
        type: "choice",
        skill: /border/i.test(question) ? "border" : "fact",
        fact: fact,
        question: "Practice, for no coins. " + (question || "Which answer matches the fact?"),
        choices: q.choices.slice(),
        answer: q.answer,
        explanation: q.explanation || fact
      };
    }
    const person = (PACK && PACK.people || []).find((p) => p && p.name);
    if (person) {
      return {
        type: "choice",
        skill: "person",
        fact: person.whatTheyDid,
        question: "Practice, for no coins. Who does this describe?",
        choices: [person.name, "A made-up explorer", "The captain of a ferry", "A state nickname"],
        answer: 0,
        explanation: person.name + ": " + person.whatTheyDid
      };
    }
    return {
      type: "choice",
      skill: "fact",
      fact: fact,
      question: "Practice, for no coins. Which sentence matches the fact you just missed?",
      choices: [(q && (q.explanation || q.fact)) || "The fact above", "This happened on the Moon in 1492", "This state is not part of the United States", "None of these"],
      answer: 0,
      explanation: (q && q.explanation) || fact
    };
  }

  function paintTapMap(canvas) {
    const g = canvas.getContext("2d");
    const blocks = [
      ["West", 8, 48, 70, 72, "#7a34a8"],
      ["Southwest", 78, 86, 108, 58, "#c63e30"],
      ["Midwest", 148, 28, 78, 70, "#d69420"],
      ["Southeast", 188, 100, 100, 52, "#2e7d34"],
      ["Northeast", 226, 12, 86, 48, "#1e78c8"]
    ];
    g.fillStyle = "#8ec6ea";
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.font = "bold 12px sans-serif";
    blocks.forEach((b) => {
      g.fillStyle = b[5];
      g.fillRect(b[1], b[2], b[3], b[4]);
      g.fillStyle = "#fff";
      g.fillText(b[0], b[1] + 6, b[2] + 18);
    });
    canvas.onclick = (ev) => {
      if (!session || session.phase !== "ask") return;
      const q = session.qs[session.i];
      if (!q || !q.choices) return;
      const rect = canvas.getBoundingClientRect();
      const x = (ev.clientX - rect.left) * (canvas.width / rect.width);
      const y = (ev.clientY - rect.top) * (canvas.height / rect.height);
      const hit = blocks.find((b) => x >= b[1] && x <= b[1] + b[3] && y >= b[2] && y <= b[2] + b[4]);
      if (!hit) return;
      const idx = q.choices.indexOf(hit[0]);
      if (idx >= 0) answer(idx);
    };
  }
  function choiceButtons(q) {
    return q.choices.map((c, i) => `<button data-i="${i}"><b>${"ABCD"[i]}</b> ${esc(c)}</button>`).join("");
  }

  function renderAsk() {
    const q = session.qs[session.i];
    const step = `Question ${session.i + 1} of ${session.qs.length}`;
    let body = "";
    if (!q) body = "<p>Done.</p>";
    else if (q.type === "order") {
      const picked = session.order.map((n) => q.events[n].text);
      body = `<p class="liberty-fact"><b>Fact.</b> ${esc(q.fact)}</p><p>${esc(q.question)}</p><p>${picked.length ? esc(picked.join(" → ")) : "Tap the earliest event first."}</p>` +
        q.events.map((ev, i) => `<button data-i="${i}" ${session.order.indexOf(i) >= 0 ? "disabled" : ""}>${esc(ev.text)}</button>`).join("");
    }     else {
      let ask = q.question || "";
      if (q.fact && ask.indexOf(q.fact) === 0) ask = ask.slice(q.fact.length).replace(/^[\s.]+/, "");
      body = `<p class="liberty-fact"><b>Fact.</b> ${esc(q.fact)}</p><p>${esc(ask)}</p>${choiceButtons(q)}`;
    }
    const title = session.title || "Liberty Isle";
    const tierNote = session.tier > 1 ? `<p>Level ${session.tier}</p>` : "";
    const clock = session.speed ? `<p id="liberty-clock">Speed round: ${session.clockPaused ? "paused" : (session.secondsLeft || 45) + "s"}</p>` : "";
    const wheel = session.id === "quiz" && session.category ? `<div class="wheel-wrap" style="width:120px;height:120px"><div class="wheel-pointer"></div><div class="wheel" style="width:120px;height:120px;transform:rotate(${session.spin || 0}deg)"></div></div><p>Category: ${esc(session.category)}</p>` : "";
    const tap = session.id === "map" ? `<canvas id="liberty-tapmap" width="320" height="180" style="width:100%;height:auto;border:3px solid #14336b;border-radius:12px;cursor:pointer"></canvas><p>Tap the map, or pick a card.</p>` : "";
    showCard(`<h2>${esc(title)}</h2>${tierNote}${clock}${wheel}<p>${step}</p>${tap}${body}<p><button class="ghost" id="liberty-exit">Exit</button></p>`);
    const mapCanvas = card().querySelector("#liberty-tapmap");
    if (mapCanvas) paintTapMap(mapCanvas);
  }

  function renderTutor() {
    const q = session.qs[session.i];
    showCard(`<h2>Let's learn it</h2><p>A miss is a lesson. Coins do not change on this step.</p><div class="liberty-fact"><b>Fact.</b> ${esc(q.fact)}</div><p>${esc(q.explanation || "")}</p><button id="liberty-next">Practice</button><button class="ghost" id="liberty-exit">Exit</button>`);
  }

  function renderPractice() {
    const q = session.practice;
    showCard(`<h2>Try one like it</h2><p>This practice does not change your coins.</p><p>${esc(q.question)}</p>${choiceButtons(q)}<button class="ghost" id="liberty-exit">Exit</button>`);
  }

  function renderFact(extra) {
    const q = session.lastFact;
    const more = extra ? `<p>${extra}</p>` : "";
    const post = q.postcard ? `<div class="postcard"><div class="stamp">USA</div><b>Greetings from ${esc(q.postcard)}</b><p>${esc(q.fact)}</p></div>` : "";
    showCard(`<h2>Fact card</h2>${post}<div class="liberty-fact" id="liberty-fact"><b>${esc(q.title || "Fact")}</b><p>${esc(q.fact)}</p>${q.extra ? `<p>${esc(q.extra)}</p>` : ""}</div>${more}<button id="liberty-next">Continue</button>`);
  }

  function renderDone() {
    session.phase = "done";
    const stars = session.stars != null ? `<p>Stars this round: ${session.stars} / ${session.qs.length}</p>` : "";
    const ribbon = session.ribbon ? `<p><b>Championship ribbon.</b> ${esc(session.ribbon)}</p>` : "";
    const pennant = session.pennantNow ? `<h2>Island complete</h2><p><b>Liberty Pennant.</b> Fifty states, five flags, every era, and every monument. This award is a pennant, not coins.</p>` : "";
    showCard(`<h2>Set complete</h2><p>${esc(session.title)} is done.</p>${stars}${ribbon}${pennant}<p>Coins: ${coins()}</p><button id="liberty-exit">Close</button>`);
  }

  function renderBuilder() {
    const v = bag();
    const rows = BANK.landmarks.map((lm) => {
      const owned = !!v.landmarks[lm.id];
      return `<p><b>${esc(lm.name)}</b> — ${lm.price} coins. ${esc(lm.blurb)}<br><button data-build="${lm.id}">${owned ? "Already built" : "Build"}</button></p>`;
    }).join("");
    showCard(`<h2>Landmark Builder</h2><p>Each monument needs 3 questions. A perfect first try returns 1 coin. Prices stay on this list.</p>${rows}<button class="ghost" id="liberty-exit">Exit</button>`);
  }

  function renderWheel() {
    const cats = ["Capitals", "Flags", "History", "Geography", "Which state?"];
    const labels = cats.map((name, i) => {
      const ang = ((i * 72) + 36) * Math.PI / 180;
      const x = 50 + Math.sin(ang) * 30;
      const y = 50 - Math.cos(ang) * 30;
      return `<span style="left:${x}%;top:${y}%">${esc(name)}</span>`;
    }).join("");
    showCard(`<h2>Fifty-State Quiz Show</h2><div class="wheel-wrap"><div class="wheel-pointer"></div><div class="wheel" id="liberty-wheel" style="transform:rotate(${session.spin || 0}deg)">${labels}</div></div><p>${session.category ? "Category: " + esc(session.category) : "Spin the wheel. The pointer marks the top."}</p><button id="liberty-spin">Spin</button><button class="ghost" id="liberty-exit">Exit</button>`);
  }

  function openStation(id, eraName) {
    const station = stations.find((s) => s.id === id);
    if (!station) return { ok: false, reason: "missing" };
    if (id === "builder") {
      session = { id, title: station.name, mode: "builder" };
      renderBuilder();
      return { ok: true, id };
    }
    if (id === "quiz" && !session) {
      session = { id, title: station.name, mode: "wheel", spin: 0, category: "" };
      renderWheel();
      return { ok: true, id };
    }
    const use = id === "tunnel" ? Object.assign({}, station, { era: eraName || nextEra() }) : station;
    const built = buildSet(id, use);
    if (!built.ok) return built;
    session = built.session;
    renderAsk();
    return { ok: true, id, total: session.qs.length, era: use && use.era, tier: session.tier };
  }

  function copyQ(q) {
    return Object.assign({}, q, {
      choices: q.choices ? q.choices.slice() : undefined,
      events: q.events ? q.events.map((ev) => Object.assign({}, ev)) : undefined,
      correctOrder: q.correctOrder ? q.correctOrder.slice() : undefined
    });
  }
  function personQuestion(eraName) {
    const people = (PACK && PACK.people) || [];
    const era = (PACK && PACK.eras || []).find((row) => row.name === eraName);
    const eraId = era ? era.id : "";
    const pool = people.filter((p) => !eraId || p.era === eraId);
    const person = (pool.length ? pool : people)[0];
    if (!person) return null;
    const wrong = people.filter((p) => p.name !== person.name).slice(0, 3);
    while (wrong.length < 3) wrong.push({ name: "A storybook sailor" });
    return {
      type: "choice",
      skill: "person",
      person: person.name,
      fact: person.whatTheyDid,
      question: "Who does this describe? " + person.whatTheyDid,
      choices: [person.name, wrong[0].name, wrong[1].name, wrong[2].name],
      answer: 0,
      explanation: person.name + " — " + person.whatTheyDid
    };
  }
  function eraSet(era, tier) {
    const all = BANK.history.filter((q) => q.era === era);
    const order = all.filter((q) => q.type === "order");
    const mc = all.filter((q) => q.type === "choice");
    if (tier >= 3 && ERAS.every((name) => bag().eras && bag().eras[name])) {
      const timeline = order[0] ? copyQ(order[0]) : null;
      const person = personQuestion(era);
      const extra = mc[0] ? copyQ(mc[0]) : personQuestion(ERAS[0]);
      return [timeline, person, extra].filter(Boolean).slice(0, 3);
    }
    if (tier >= 2) {
      const mixed = [];
      ERAS.forEach((name) => {
        const row = BANK.history.find((q) => q.era === name && q.type === "choice");
        if (row) mixed.push(copyQ(row));
      });
      const anyOrder = BANK.history.find((q) => q.type === "order");
      const qs = [];
      if (anyOrder) qs.push(copyQ(anyOrder));
      mixed.forEach((q) => { if (qs.length < 3) qs.push(q); });
      return qs.slice(0, 3);
    }
    const qs = [];
    if (order[0]) qs.push(order[0]);
    mc.forEach((q) => { if (qs.length < 3) qs.push(q); });
    return qs.slice(0, 3).map(copyQ);
  }
  function landmarkGates() {
    const q = (fact, question, choices, answer, explanation) => ({ fact, question, choices, answer, explanation });
    return {
      "Statue of Liberty": { id: "liberty", price: 30, questions: [
        q("The people of France gave the Statue of Liberty to the United States, and it was dedicated in 1886.", "The Statue of Liberty was dedicated in 1886. Which country gave it to the United States?", ["France", "Spain", "Russia", "Japan"], 0, "France gave the statue. It was dedicated in New York Harbor in 1886."),
        q("A plaque inside the statue holds Emma Lazarus's poem welcoming the huddled masses yearning to breathe free.", "Emma Lazarus's poem on the statue welcomes which people?", ["Immigrants, the huddled masses yearning to breathe free", "Only kings and nobles", "People who already lived in every state", "Soldiers from the Civil War"], 0, "The poem welcomed immigrants arriving by ship."),
        q("For millions of immigrants arriving by ship, the statue was their first sight of America.", "Where did arriving immigrants see the statue first?", ["New York Harbor", "The Grand Canyon", "San Antonio", "The Black Hills"], 0, "The statue stands in New York Harbor.")
      ]},
      "Mount Rushmore": { id: "rushmore", price: 34, questions: [
        q("Sculptor Gutzon Borglum and about 400 workers carved four faces between 1927 and 1941.", "Who directed the carving of Mount Rushmore?", ["Gutzon Borglum", "Thomas Jefferson", "Neil Armstrong", "Roger Williams"], 0, "Borglum led about 400 workers from 1927 to 1941."),
        q("The faces are Washington, Jefferson, Theodore Roosevelt, and Lincoln. Each face is about 60 feet tall.", "About how tall is each face on Mount Rushmore?", ["60 feet", "6 feet", "600 feet", "6,000 feet"], 0, "Each carved face is about 60 feet tall."),
        q("Mount Rushmore is in the Black Hills of South Dakota. The four faces are Washington, Jefferson, Theodore Roosevelt and Lincoln.", "Which state is home to Mount Rushmore?", ["South Dakota", "Virginia", "Hawaii", "Maine"], 0, "The memorial is in the Black Hills of South Dakota.")
      ]},
      "Golden Gate Bridge": { id: "gate", price: 38, questions: [
        q("The Golden Gate Bridge opened in 1937 across the entrance to San Francisco Bay.", "The Golden Gate Bridge opened in 1937. Which city does it serve?", ["San Francisco", "Philadelphia", "St. Louis", "Boston"], 0, "It crosses the entrance to San Francisco Bay."),
        q("Its 4,200-foot main span was the longest of any suspension bridge in the world at the time.", "In 1937, the bridge's main span was known for being what?", ["The longest suspension span in the world at the time", "Shorter than a city block", "A tunnel under the bay", "A wooden ferry"], 0, "The 4,200-foot main span set the record in 1937."),
        q("Its famous color is called International Orange.", "What is the bridge's famous color called?", ["International Orange", "Liberty Green", "Bison Brown", "Palmetto Blue"], 0, "International Orange was chosen so ships could see the bridge in fog.")
      ]},
      "The Alamo": { id: "alamo", price: 22, questions: [
        q("In 1836, Texan defenders held the Alamo for 13 days. The fort fell, and nearly all inside were killed.", "In 1836, the Alamo was a battle in which present-day state?", ["Texas", "Florida", "Virginia", "Maine"], 0, "The Alamo is in San Antonio, Texas."),
        q("The Alamo was an old Spanish mission before the battle.", "Before the 1836 battle, the Alamo had been what?", ["A Spanish mission", "A railroad station", "A moon rocket", "A New England school"], 0, "Spain built it as a mission. The chapel still stands."),
        q("After the fall of the Alamo, Texan forces won independence at the Battle of San Jacinto on April 21, 1836.", "Where did Texan forces win independence in April 1836?", ["San Jacinto", "Gettysburg", "Yorktown", "Fort Sumter"], 0, "The Battle of San Jacinto was fought in Texas on April 21, 1836. Texas then became an independent republic.")
      ]},
      "Liberty Bell": { id: "bell", price: 19, questions: [
        q("The Liberty Bell hung in the Pennsylvania State House, now called Independence Hall.", "The Liberty Bell hung in which building?", ["The Pennsylvania State House, now Independence Hall", "The Alamo", "The Golden Gate Bridge", "Mount Rushmore"], 0, "Independence Hall in Philadelphia was the Pennsylvania State House."),
        q("The bell is inscribed 'Proclaim LIBERTY throughout all the Land unto all the Inhabitants thereof.'", "The words on the Liberty Bell proclaim what throughout the land?", ["Liberty", "A king's tax", "A state church", "A closed harbor"], 0, "The inscription says Proclaim LIBERTY throughout all the Land."),
        q("A crack in the Liberty Bell grew in the 1840s, and the bell stopped ringing.", "What stopped the Liberty Bell from regular ringing?", ["A crack in the metal", "A move to the Moon", "A flood in 1964", "A law against bells"], 0, "The bell cracked, was repaired and cracked again. That crack is why it is no longer rung hard.")
      ]},
      "Gateway Arch": { id: "arch", price: 26, questions: [
        q("The Gateway Arch, finished in 1965, is 630 feet tall and 630 feet wide.", "The Gateway Arch was finished in 1965. How tall is it?", ["630 feet", "63 feet", "6,300 feet", "12 feet"], 0, "It is 630 feet tall and 630 feet wide."),
        q("It honors St. Louis as the Gateway to the West, near where Lewis and Clark began their journey in 1804.", "Lewis and Clark began their 1804 journey near which city?", ["St. Louis", "Boston", "Seattle", "Juneau"], 0, "St. Louis, on the Mississippi, was a starting point for the Corps of Discovery."),
        q("The arch is the tallest monument in the United States.", "Which fact is true of the Gateway Arch?", ["It is the tallest monument in the United States", "It is a wooden stockade", "It was dedicated in 1492", "It stands in New York Harbor"], 0, "At 630 feet, the arch is the tallest monument in the country.")
      ]}
    };
  }
  function applyPack(pack) {
    PACK = pack;
    const names = {};
    const eraFact = {};
    pack.eras.forEach((era) => {
      names[era.id] = era.name;
      eraFact[era.id] = String(era.summary || "").split(". ")[0] + ".";
    });
    ERAS = pack.eras.map((era) => era.name);
    BANK.history = pack.questions.map((q) => {
      const era = names[q.era] || q.era;
      if (q.type === "order") {
        return {
          type: "order",
          id: q.id,
          era,
          eraId: q.era,
          fact: eraFact[q.era] || q.explanation,
          question: "Tap these events from earliest to latest. The years stay hidden until you finish.",
          events: q.events.map((ev) => ({ year: ev.year, title: ev.title, text: ev.title })),
          correctOrder: q.correctOrder.slice(),
          explanation: q.explanation
        };
      }
      return {
        type: "choice",
        id: q.id,
        era,
        eraId: q.era,
        year: q.year,
        fact: q.fact,
        question: q.question,
        choices: q.choices.slice(),
        answer: q.answerIndex,
        explanation: q.explanation
      };
    });
    const facts = {};
    pack.states.forEach((row) => { facts[row.state] = row.fact; });
    BANK.states.forEach((row) => { if (facts[row.name]) row.fact = facts[row.name]; });
    const gates = landmarkGates();
    BANK.landmarks = pack.landmarks.map((lm) => {
      const gate = gates[lm.name];
      return { id: gate.id, name: lm.name, price: gate.price, blurb: lm.location, story: lm.story, questions: gate.questions };
    });
    if (!BANK.landmarks.some((lm) => lm.id === "washington")) {
      BANK.landmarks.push({
        id: "washington",
        name: "Washington Monument",
        price: 24,
        blurb: "A tall obelisk on the National Mall in Washington, D.C.",
        story: "The Washington Monument honors George Washington. It is an obelisk on the National Mall in Washington, D.C. Workers finished it in 1884, and it stands about 555 feet tall.",
        questions: [
          { fact: "The Washington Monument is an obelisk on the National Mall.", question: "Which city is home to the Washington Monument?", choices: ["Washington, D.C.", "Philadelphia", "Boston", "St. Louis"], answer: 0, explanation: "The monument stands on the National Mall in Washington, D.C." },
          { fact: "Workers finished the monument in 1884.", question: "The Washington Monument was finished in which year?", choices: ["1884", "1492", "1776", "1969"], answer: 0, explanation: "Construction finished in 1884." },
          { fact: "The monument is about 555 feet tall.", question: "About how tall is the Washington Monument?", choices: ["555 feet", "55 feet", "5,555 feet", "12 feet"], answer: 0, explanation: "The obelisk is about 555 feet tall." }
        ]
      });
    }
  }
  function tierOf(id) {
    const n = bag().tiers && bag().tiers[id];
    return n >= 2 ? (n >= 3 ? 3 : 2) : 1;
  }
  function remember(kind, value) {
    const list = bag().seen[kind];
    if (!list || list.indexOf(value) >= 0) return;
    list.push(value);
  }
  function preferFresh(list, used, key) {
    const fresh = list.filter((item) => used.indexOf(key(item)) < 0);
    return fresh.length ? fresh : list;
  }
  function buildSet(id, station) {
    let qs = [];
    let title = station ? station.name : id;
    const tier = tierOf(id);
    if (id === "map") qs = mapQuestions(tier);
    else if (id === "tunnel") {
      const era = (station && station.era) || nextEra();
      title = era;
      if (bag().eras) bag().eras[era] = 1;
      remember("eras", era);
      qs = eraSet(era, tier);
    } else if (id === "rally") qs = rallyQuestions(tier);
    else if (id === "quiz") qs = quizQuestions(session && session.category, tier).map(shuffleQ);
    else return { ok: false, reason: "bad-set" };
    if (qs.length < 3) return { ok: false, reason: "short", total: qs.length };
    return { ok: true, session: { id, title, qs, i: 0, misses: 0, order: [], retry: false, phase: "ask", stars: 0, tier, speed: id === "quiz" && tier >= 2, secondsLeft: 45, clockPaused: false } };
  }
  function nextEra() {
    const unused = ERAS.filter((name) => !bag().seen.eras || bag().seen.eras.indexOf(name) < 0);
    return (unused.length ? unused : ERAS)[0] || ERAS[0];
  }
  function shuffleQ(q) {
    if (!q || !q.choices || q.type === "order") return q;
    const pairs = q.choices.map((c, i) => ({ c: c, ok: i === q.answer }));
    for (let i = pairs.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const swap = pairs[i];
      pairs[i] = pairs[j];
      pairs[j] = swap;
    }
    q.choices = pairs.map((p) => p.c);
    q.answer = Math.max(0, pairs.findIndex((p) => p.ok));
    return q;
  }

  function factWords(s) {
    return String(s || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 3);
  }
  function sameFact(a, b) {
    const A = factWords(a);
    const B = new Set(factWords(b));
    if (!A.length || !B.size) return false;
    const hit = A.filter((w) => B.has(w)).length;
    return hit >= 4 || hit / Math.min(A.length, B.size) > 0.5;
  }
  function stateExtra(s) {
    const head = "Capital: " + s.capital + ". Nickname: " + s.nickname + ".";
    const fresh = [s.landmark, s.flag].filter((line) => line && !sameFact(s.fact, line));
    return fresh.length ? head + " " + fresh[0] : head;
  }
  function pickStates(n) {
    const v = bag();
    const fresh = preferFresh(BANK.states, v.placed.concat(v.seen.states || []), (s) => s.name);
    const pool = fresh.slice();
    const picked = [];
    while (picked.length < n && pool.length) {
      const i = Math.floor(Math.random() * pool.length);
      const s = pool.splice(i, 1)[0];
      picked.push(s);
      remember("states", s.name);
    }
    return picked;
  }
  function regionQuestion(s) {
    return {
      type: "choice",
      state: s.name,
      fact: s.fact,
      question: s.fact + " Which region of the United States is " + s.name + " in?",
      choices: REGIONS.slice(),
      answer: REGIONS.indexOf(s.region),
      explanation: s.name + " is in the " + s.region + ". Capital: " + s.capital + ". Nickname: " + s.nickname + ". " + s.landmark,
      card: { title: s.name, fact: s.fact, extra: stateExtra(s) }
    };
  }
  function mapQuestions(tier) {
    const picked = pickStates(tier >= 3 ? 1 : 3);
    if (tier >= 3 && picked[0]) {
      const s = picked[0];
      const others = BANK.states.filter((row) => row.name !== s.name);
      const caps = BANK.states.filter((row) => row.capital !== s.capital);
      const neighbor = s.neighbors && s.neighbors[0];
      const notNeighbor = BANK.states.map((row) => row.name).filter((name) => name !== s.name && (!s.neighbors || s.neighbors.indexOf(name) < 0));
      return [
        {
          type: "choice",
          state: s.name,
          fact: s.fact,
          question: s.fact + " Which state is this?",
          choices: [s.name, others[0].name, others[1].name, others[2].name],
          answer: 0,
          explanation: "The fact describes " + s.name + "."
        },
        {
          type: "choice",
          state: s.name,
          fact: s.capital + " is the capital of " + s.name + ". Nickname: " + s.nickname + ".",
          question: "What is the capital of " + s.name + "?",
          choices: [s.capital, caps[0].capital, caps[1].capital, caps[2].capital],
          answer: 0,
          explanation: s.capital + " is the capital. The nickname is " + s.nickname + "."
        },
        neighbor ? {
          type: "choice",
          state: s.name,
          fact: s.name + " is in the " + s.region + ".",
          question: "Which of these states shares a border with " + s.name + "?",
          choices: [neighbor, notNeighbor[0], notNeighbor[1], notNeighbor[2]],
          answer: 0,
          explanation: neighbor + " borders " + s.name + ", in the " + s.region + "."
        } : regionQuestion(s)
      ];
    }
    if (tier >= 2) {
      return picked.map((s) => {
        const caps = BANK.states.filter((row) => row.capital !== s.capital);
        return {
          type: "choice",
          state: s.name,
          fact: s.fact,
          question: s.name + " is in the " + s.region + ". What is its capital, and which nickname fits?",
          choices: [
            s.capital + " — " + s.nickname,
            caps[0].capital + " — " + caps[0].nickname,
            caps[1].capital + " — " + caps[1].nickname,
            caps[2].capital + " — " + caps[2].nickname
          ],
          answer: 0,
          explanation: "Capital: " + s.capital + ". Nickname: " + s.nickname + ".",
          card: { title: s.name, fact: s.fact, extra: stateExtra(s) }
        };
      });
    }
    return picked.map(regionQuestion);
  }

  function makeBorderQuestion(s) {
    const neighbor = s.neighbors.find((n) => n !== s.name);
    if (!neighbor) return null;
    const wrong = BANK.states.map((x) => x.name).filter((n) => n !== s.name && s.neighbors.indexOf(n) < 0);
    for (let i = wrong.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const swap = wrong[i];
      wrong[i] = wrong[j];
      wrong[j] = swap;
    }
    if (wrong.length < 3) return null;
    return {
      type: "choice",
      fact: s.fact,
      question: "Which of these states shares a border with " + s.name + "?",
      choices: [neighbor, wrong[0], wrong[1], wrong[2]],
      answer: 0,
      explanation: neighbor + " is a neighbor of " + s.name + ". The others on this list are not.",
      postcard: s.name
    };
  }
  function routeFrom(length, cross) {
    const pool = preferFresh(BANK.states.filter((s) => s.neighbors && s.neighbors.length), bag().postcards || [], (s) => s.name);
    let start = null;
    for (let guard = 0; guard < 40 && !start; guard++) {
      const s = pool[Math.floor(Math.random() * pool.length)];
      const stops = [s];
      let cursor = s;
      let ok = true;
      while (stops.length < length) {
        const nextName = (cursor.neighbors || []).find((name) => {
          const row = byName(name);
          if (!row || stops.some((stop) => stop.name === name)) return false;
          if (cross && stops.length === 2 && row.region === cursor.region) return false;
          return true;
        }) || (cursor.neighbors || []).find((name) => byName(name) && !stops.some((stop) => stop.name === name));
        const next = nextName && byName(nextName);
        if (!next) { ok = false; break; }
        stops.push(next);
        cursor = next;
      }
      if (ok && stops.length === length) start = stops;
    }
    return start;
  }
  function rallyQuestions(tier) {
    const length = tier >= 3 ? 5 : 3;
    const stops = routeFrom(length, tier >= 3) || BANK.states.filter((s) => s.neighbors && s.neighbors.length).slice(0, length);
    const qs = [];
    for (let i = 0; i < stops.length; i++) {
      const here = stops[i];
      remember("states", here.name);
      if (tier >= 3 && i === stops.length - 1) {
        const caps = BANK.states.filter((row) => row.capital !== here.capital);
        qs.push({
          type: "choice",
          fact: "Last stop: " + here.name + ", in the " + here.region + ".",
          question: "What is the capital of " + here.name + "?",
          choices: [here.capital, caps[0].capital, caps[1].capital, caps[2].capital],
          answer: 0,
          explanation: here.capital + " is the capital of " + here.name + ".",
          postcard: here.name
        });
        continue;
      }
      const next = stops[i + 1] || byName((here.neighbors || []).find((name) => !stops.some((stop) => stop.name === name)) || here.neighbors[0]);
      const neighbor = next && next.name;
      const wrong = BANK.states.map((x) => x.name).filter((n) => n !== here.name && here.neighbors.indexOf(n) < 0 && n !== neighbor);
      if (!neighbor || wrong.length < 3) continue;
      qs.push({
        type: "choice",
        fact: i === 0 ? here.fact : "The drive continues from " + here.name + ".",
        question: (i === 0 ? "Stop 1 is " + here.name + ". " : "") + "Which neighboring state is the next stop after " + here.name + "?",
        choices: [neighbor, wrong[0], wrong[1], wrong[2]],
        answer: 0,
        explanation: neighbor + " borders " + here.name + ".",
        postcard: here.name
      });
    }
    return qs.length >= 3 ? qs : rallyFallback();
  }
  function rallyFallback() {
    const withN = BANK.states.filter((s) => s.neighbors.length);
    const qs = [];
    const used = new Set();
    let guard = 0;
    while (qs.length < 3 && guard < 80) {
      guard++;
      const s = withN[Math.floor(Math.random() * withN.length)];
      if (used.has(s.name)) continue;
      const q = makeBorderQuestion(s);
      if (!q) continue;
      used.add(s.name);
      qs.push(q);
    }
    return qs;
  }
  function contentProblems() {
    const problems = [];
    function checkQ(q, label) {
      if (!q || !q.choices) return;
      const choices = q.choices.map((c) => String(c).trim());
      if (choices.length < 2) problems.push(label + " has too few choices");
      if (new Set(choices.map((c) => c.toLowerCase())).size !== choices.length) problems.push(label + " has duplicate choices");
      if (!(q.answer >= 0 && q.answer < choices.length)) problems.push(label + " is missing its correct answer");
      const match = String(q.question || "").match(/border with (.+)\?$/);
      if (!match) return;
      const subject = match[1];
      const state = BANK.states.find((s) => s.name === subject);
      if (choices.indexOf(subject) >= 0) problems.push(label + " lists " + subject + " as a choice about itself");
      const hits = choices.filter((c) => state && state.neighbors.indexOf(c) >= 0);
      if (hits.length !== 1) problems.push(label + " has " + hits.length + " bordering choices");
      if (!state || state.neighbors.indexOf(choices[q.answer]) < 0) problems.push(label + " correct answer does not border " + subject);
    }
    const capitals = {};
    const flags = {};
    BANK.states.forEach((s) => {
      if (s.neighbors.indexOf(s.name) >= 0) problems.push(s.name + " lists itself as a neighbor");
      capitals[s.capital] = (capitals[s.capital] || 0) + 1;
      if (s.flag) flags[s.flag] = (flags[s.flag] || 0) + 1;
      if (!s.neighbors.length) return;
      const neighbor = s.neighbors.find((n) => n !== s.name);
      const wrong = BANK.states.map((x) => x.name).filter((n) => n !== s.name && s.neighbors.indexOf(n) < 0);
      checkQ({
        question: "Which of these states shares a border with " + s.name + "?",
        choices: [neighbor, wrong[0], wrong[1], wrong[2]],
        answer: 0
      }, "border " + s.name);
    });
    Object.keys(capitals).forEach((cap) => {
      if (capitals[cap] !== 1) problems.push(cap + " is the capital of more than one state");
    });
    Object.keys(flags).forEach((line) => {
      if (flags[line] !== 1) problems.push("duplicate flag fact");
    });
    BANK.states.forEach((s) => {
      const others = BANK.states.filter((x) => x.name !== s.name);
      const capitalChoices = [s.name, others[0].name, others[1].name, others[2].name];
      if (new Set(capitalChoices).size !== capitalChoices.length) problems.push(s.name + " capital choices repeat");
      const hits = capitalChoices.filter((name) => BANK.states.some((x) => x.name === name && x.capital === s.capital));
      if (hits.length !== 1) problems.push(s.name + " capital question has " + hits.length + " correct states");
    });
    BANK.history.forEach((q, i) => checkQ(q, "history " + (q.id || i)));
    const gates = landmarkGates();
    Object.keys(gates).forEach((name) => gates[name].questions.forEach((q, i) => checkQ(q, name + " " + i)));
    BANK.states.forEach((s) => {
      if (REGIONS.indexOf(s.region) < 0) problems.push(s.name + " has no region choice");
    });
    return problems;
  }

  function quizQuestions(category, tier) {
    if (tier >= 3) {
      return ["Capitals", "Flags", "History", "Geography", "Which state am I?"].map((name) => {
        const one = quizQuestions(name, 1);
        return one && one[0];
      }).filter(Boolean);
    }
    const cat = category || "Capitals";
    const qs = [];
    const states = BANK.states.slice();
    function take() { return states.splice(Math.floor(Math.random() * states.length), 1)[0]; }
    if (cat === "Flags") {
      const flagged = BANK.states.filter((s) => s.flag);
      while (qs.length < 3) {
        const s = flagged[qs.length % flagged.length];
        const others = BANK.states.filter((x) => x.name !== s.name);
        qs.push({
          type: "choice",
          fact: s.flag,
          question: s.flag + " Which state is that?",
          choices: [s.name, others[0].name, others[1].name, others[2].name],
          answer: 0,
          explanation: s.flag
        });
      }
      return qs;
    }
    if (cat === "History") {
      const pool = BANK.history.filter((q) => q.type === "choice");
      const picked = [];
      const copy = pool.slice();
      while (picked.length < 3 && copy.length) picked.push(copy.splice(Math.floor(Math.random() * copy.length), 1)[0]);
      return picked.map((q) => Object.assign({}, q, { choices: q.choices.slice() }));
    }
    if (cat === "Geography") return rallyQuestions();
    if (cat.indexOf("Which") === 0) {
      while (qs.length < 3) {
        const s = take();
        const others = BANK.states.filter((x) => x.name !== s.name);
        qs.push({
          type: "choice",
          fact: s.fact,
          question: s.fact + " Which state am I?",
          choices: [s.name, others[1].name, others[2].name, others[3].name],
          answer: 0,
          explanation: s.name + ": " + s.landmark
        });
      }
      return qs;
    }
    while (qs.length < 3) {
      const s = take();
      const others = BANK.states.filter((x) => x.capital !== s.capital);
      qs.push({
        type: "choice",
        fact: s.capital + " is the capital of " + s.name + ".",
        question: s.capital + " is the capital of which state?",
        choices: [s.name, others[0].name, others[1].name, others[2].name],
        answer: 0,
        explanation: s.capital + " is the capital of " + s.name + "."
      });
    }
    return qs;
  }

  function gradeChoice(q, choice) {
    return choice === q.answer;
  }

  function answer(choice) {
    if (!session) return { ok: false, reason: "closed" };
    if (session.phase === "practice") return answerPractice(choice);
    const q = session.qs[session.i];
    if (!q) return { ok: false, reason: "done" };
    if (q.type === "order") return answerOrder(choice);
    const right = gradeChoice(q, choice);
    return finishAttempt(right);
  }

  function answerOrder(choice) {
    const q = session.qs[session.i];
    if (session.order.indexOf(choice) >= 0) return { ok: false, reason: "repeat" };
    session.order.push(choice);
    const sorted = q.events.map((ev, i) => ({ i, year: ev.year })).sort((a, b) => a.year - b.year || a.i - b.i);
    const order = q.correctOrder || sorted.map((row) => row.i);
    const expect = order[session.order.length - 1];
    if (choice !== expect) {
      session.order = [];
      return finishAttempt(false);
    }
    if (session.order.length < q.events.length) {
      renderAsk();
      return { ok: true, right: true, partial: true, score: coins() };
    }
    return finishAttempt(true);
  }

  function finishAttempt(right) {
    const q = session.qs[session.i];
    if (!right) {
      session.misses += 1;
      if (session.id === "quiz") bag().quiz.streak = 0;
      if (session.speed) session.clockPaused = true;
      session.phase = "tutor";
      renderTutor();
      return { ok: true, right: false, score: coins(), tutorial: true };
    }
    let gain = 0;
    if (session.mode !== "gate") gain = payout(session.id, !session.retry);
    if (session.id === "map" && q.state && bag().placed.indexOf(q.state) < 0) {
      bag().placed.push(q.state);
      refreshMap();
    }
    if (session.id === "rally" && q.postcard && bag().postcards.indexOf(q.postcard) < 0) bag().postcards.push(q.postcard);
    if (session.id === "quiz") {
      session.stars += 1;
      const streak = (bag().quiz.streak || 0) + 1;
      bag().quiz.streak = streak;
      bag().quiz.bestStreak = Math.max(bag().quiz.bestStreak || 0, streak);
    }
    const regionDone = session.id === "map" ? markRegion(q.state) : null;
    session.lastFact = q.card || { title: q.person || "Fact", fact: q.fact, extra: q.explanation, postcard: q.postcard || "" };
    session.phase = "fact";
    session.pendingRegion = regionDone;
    persist();
    raceSfx("check");
    raceBurst(gain > 0 ? "+" + gain + " coins!" : "Correct!", "quiz");
    renderFact(regionDone ? regionDone + " flag is up." : "");
    return { ok: true, right: true, gain, score: coins(), fact: session.lastFact, region: regionDone };
  }

  function markRegion(stateName) {
    const st = byName(stateName);
    if (!st) return null;
    const all = BANK.states.filter((s) => s.region === st.region).map((s) => s.name);
    const have = all.every((name) => bag().placed.indexOf(name) >= 0);
    if (!have || bag().flags[st.region]) return null;
    bag().flags[st.region] = 1;
    raiseFlag(st.region);
    return st.region;
  }

  function answerPractice(choice) {
    const q = session.practice;
    if (choice !== q.answer) {
      showCard(`<h2>Look again</h2><p>${esc(q.explanation)}</p><button id="liberty-next">Try the practice once more</button>`);
      session.phase = "practice-retry";
      return { ok: true, right: false, practice: true, score: coins() };
    }
    session.phase = "ask";
    session.retry = true;
    session.order = [];
    renderAsk();
    return { ok: true, right: true, practice: true, score: coins() };
  }

  function advance() {
    if (!session) return { ok: false };
    if (session.phase === "tutor") {
      session.practice = practiceFor(session.qs[session.i]);
      session.phase = "practice";
      renderPractice();
      return { ok: true, phase: "practice" };
    }
    if (session.phase === "practice-retry") {
      session.phase = "practice";
      renderPractice();
      return { ok: true, phase: "practice" };
    }
    if (session.phase === "fact") {
      session.i += 1;
      session.order = [];
      session.retry = false;
      if (session.i >= session.qs.length) return completeSet();
      session.phase = "ask";
      renderAsk();
      return { ok: true, phase: "ask", index: session.i };
    }
    return { ok: false, phase: session.phase };
  }

  function maybePennant() {
    const v = bag();
    if (v.pennant) return false;
    const regions = REGIONS.filter((r) => v.flags[r]).length;
    const eras = ERAS.filter((name) => v.eras && v.eras[name]).length;
    const built = BANK.landmarks.filter((lm) => v.landmarks[lm.id]).length;
    if (v.placed.length >= 50 && regions >= 5 && ERAS.length && eras >= ERAS.length && built >= BANK.landmarks.length) {
      v.pennant = 1;
      return true;
    }
    return false;
  }
  function completeSet() {
    const v = bag();
    if (session.mode === "gate") return finishGate();
    const before = coins();
    v.cleared[session.id] = 1;
    const tier = session.tier || 1;
    const key = session.id + ":" + tier;
    let bonus = 0;
    if (tier > 1 && !v.tierCleared[key]) {
      v.tierCleared[key] = 1;
      bonus = 1;
      setCoins(before + 1);
      v.quiz.stars = (v.quiz.stars || 0) + 1;
    } else v.tierCleared[key] = 1;
    v.tiers[session.id] = Math.min(3, tier + 1);
    if (session.id === "quiz") {
      v.quiz.rounds += 1;
      v.quiz.stars += session.stars;
      v.quiz.best = Math.max(v.quiz.best || 0, session.stars);
      if (session.stars === session.qs.length && session.qs.length >= 3) {
        v.quiz.ribbon = 1;
        session.ribbon = session.qs.length >= 5 ? "5/5 championship ribbon" : "Perfect-round ribbon";
      }
    }
    session.pennantNow = maybePennant();
    persist();
    if (session.id === "rally") return offerRace();
    renderDone();
    return { ok: true, done: true, score: coins(), stars: session.stars, id: session.id, bonus, pennant: !!session.pennantNow };
  }

  const RACE_TICKET = 8;
  const RACE_STAGES = [
    { a: 0.9, name: "Grand Canyon", where: "Arizona" },
    { a: 2.2, name: "Chicago", where: "Illinois" },
    { a: 3.4, name: "Washington", where: "D.C." },
    { a: 4.6, name: "Golden Gate", where: "California" }
  ];
  function offerRace() {
    session.phase = "done";
    const clean = Math.max(0, session.qs.length - Math.min(session.misses || 0, session.qs.length));
    session.raceBonus = clean * 6;
    showCard(`<h2>Ready to roll</h2><p>Your answers add <b>${session.raceBonus} seconds</b> to the clock. The race costs ${RACE_TICKET} coins.</p><p>W or Up is gas. Z or Down backs up. A or Left turns left. S or Right turns right. Hold Space, Shift, or Boost for nitro.</p><button id="liberty-race">Start the race</button><button class="ghost" id="liberty-exit">Close</button>`);
    return { ok: true, done: true, score: coins(), stars: session.stars, id: session.id, race: true, bonus: session.raceBonus };
  }

  function builderTierQuestions(lm, tier) {
    if (tier >= 3) {
      return [
        {
          type: "order",
          fact: lm.story,
          question: "Tap these from earliest to latest.",
          events: [
            { year: 1884, text: "Washington Monument finished" },
            { year: 1776, text: "Declaration of Independence" },
            { year: 1965, text: "Gateway Arch finished" }
          ],
          correctOrder: [1, 0, 2],
          explanation: "1776, then 1884, then 1965."
        },
        {
          type: "choice",
          fact: lm.name + " is a national landmark.",
          question: "Which symbol matches " + lm.name + "?",
          choices: [lm.blurb, "A baseball diamond", "A coral reef", "A subway token"],
          answer: 0,
          explanation: lm.blurb
        },
        {
          type: "choice",
          fact: lm.story,
          question: "Which sentence matches the landmark?",
          choices: [lm.story.split(". ")[0], "It was built on the Moon", "It is a river in Ohio", "It is a state nickname"],
          answer: 0,
          explanation: lm.story.split(". ")[0] + "."
        }
      ];
    }
    return [
      { fact: lm.blurb, question: "A docent asks: where is " + lm.name + "?", choices: [lm.blurb, "On the Moon", "In a storybook ocean", "Beside a coral reef"], answer: 0, explanation: lm.blurb },
      { fact: lm.story, question: "Which sentence belongs on the plaque for " + lm.name + "?", choices: [lm.story.split(". ")[0], "It was finished in 1492", "It is a baseball team", "It is a state capital"], answer: 0, explanation: lm.story.split(". ")[0] + "." },
      { fact: lm.name + " costs " + lm.price + " coins in the builder, and the plaque can be upgraded after this round.", question: "What does a docent add after three correct answers?", choices: ["A plaque upgrade", "A new ocean", "A second Liberty Bell price", "A free yacht"], answer: 0, explanation: "Level 2 adds a plaque upgrade, not extra coins." }
    ];
  }
  function startBuild(id) {
    const lm = BANK.landmarks.find((m) => m.id === id);
    if (!lm) return { ok: false, reason: "missing" };
    if (bag().landmarks[id]) return { ok: false, reason: "owned", score: coins() };
    if (coins() < lm.price) return { ok: false, reason: "short", score: coins(), price: lm.price };
    const tier = tierOf("builder");
    session = {
      id: "builder",
      mode: "gate",
      landmark: lm,
      title: lm.name,
      tier: tier,
      qs: (tier >= 2 ? builderTierQuestions(lm, tier) : lm.questions).map((q) => Object.assign({ type: q.type || "choice", fact: q.fact }, q)),
      i: 0, misses: 0, order: [], retry: false, phase: "ask"
    };
    renderAsk();
    return { ok: true, id, price: lm.price, total: 3 };
  }

  function finishGate() {
    if (session.phase === "done") return { ok: true, built: session.landmark && session.landmark.id, score: coins() };
    session.phase = "done";
    const lm = session.landmark;
    if (coins() < lm.price) {
      showCard(`<h2>Not enough coins</h2><p>${lm.name} costs ${lm.price}. You have ${coins()}.</p><button id="liberty-exit">Close</button>`);
      return { ok: false, reason: "short", score: coins() };
    }
    let score = setCoins(coins() - lm.price);
    let refund = 0;
    if (session.misses === 0) { refund = 1; score = setCoins(score + 1); }
    bag().landmarks[lm.id] = 1;
    if ((session.tier || 1) >= 2) {
      if (!bag().plaques || typeof bag().plaques !== "object") bag().plaques = {};
      bag().plaques[lm.id] = (session.tier || 1) >= 3 ? "symbol" : "docent";
    }
    persist();
    buildMonument(lm.id);
    mountPlot(lm.id);
    const titled = /^the /i.test(lm.name) ? lm.name : "the " + lm.name;
    let pay = "You built " + titled + "! -" + lm.price + " coins";
    if (refund) pay += ". You got 1 coin back for a perfect first try.";
    showCard(`<h2>${esc(lm.name)}</h2><div class="liberty-fact" id="liberty-fact"><b>Why it matters</b><p>${esc(lm.story)}</p></div><p>${esc(pay)}</p><button id="liberty-exit">Close</button>`);
    return { ok: true, built: lm.id, price: lm.price, refund, score };
  }

  function spinWheel() {
    const cats = ["Capitals", "Flags", "History", "Geography", "Which state am I?"];
    const pick = Math.floor(Math.random() * cats.length);
    const landed = -((pick * 72) + 36);
    session.spin = (Math.round((session.spin || 0) / 360) + 2) * 360 + landed;
    session.category = cats[pick];
    const built = buildSet("quiz", { name: "Fifty-State Quiz Show" });
    if (!built.ok) return built;
    const keepSpin = session.spin;
    const category = session.category;
    session = built.session;
    session.spin = keepSpin;
    session.category = category;
    session.mode = "play";
    renderAsk();
    return { ok: true, category, total: 3 };
  }

  function raiseFlag(region) {
    if (!flags[region] || !kit()) return;
    flags[region].cloth.visible = true;
    flags[region].pole.visible = true;
  }

  function buildMonument(id) {
    if (monuments[id]) monuments[id].visible = true;
  }

  function findPeak() {
    const anchor = { x: 175, z: 231 };
    let best = null;
    CA.scene.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      const pos = o.geometry.attributes.position;
      if (pos.count < 2000) return;
      const col = o.geometry.attributes.color;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        if (y < 7) continue;
        const x = pos.getX(i);
        const z = pos.getZ(i);
        if (Math.hypot(x - anchor.x, z - anchor.z) > 36) continue;
        if (!best || y > best.y) best = { x, y, z, r: col ? col.getX(i) : 0, g: col ? col.getY(i) : 1 };
      }
    });
    return best || { x: anchor.x, y: 10, z: anchor.z };
  }
  function toFS(dx, dz) {
    return { f: (dx * lay.fx + dz * lay.fz) / GROW, s: (dx * lay.rx + dz * lay.rz) / GROW };
  }
  function worldFS(f, s) {
    return { x: lay.fx * f * GROW + lay.rx * s * GROW, z: lay.fz * f * GROW + lay.rz * s * GROW };
  }
  function smoothstep(t) {
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return t * t * (3 - 2 * t);
  }
  function hsh(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }
  function massifDome(f, s) {
    const u = f / 6.4;
    const v = s / 8.6;
    let h = 21.5 * Math.exp(-(u * u * 0.9 + v * v * 0.78));
    h += 12.4 * Math.exp(-((f + 2.4) * (f + 2.4)) / 18 - ((s - 7.4) * (s - 7.4)) / 12);
    h += 10.6 * Math.exp(-((f + 1.8) * (f + 1.8)) / 16 - ((s + 8.2) * (s + 8.2)) / 14);
    h += Math.sin(s * 0.48 + 0.3) * Math.cos(f * 0.32) * 0.85 * Math.exp(-(u * u + v * v));
    return h;
  }
  function cliffLine(s) {
    return 1.7 + 0.18 * Math.sin(s * 0.28);
  }
  function massifH(f, s) {
    const face = cliffLine(s);
    if (f <= face) return ruggedRock(f, s, massifDome(f, s));
    const lip = massifDome(face, s);
    const ahead = f - face;
    const drop = smoothstep(Math.min(1, ahead / 1.05));
    const fan = Math.exp(-(s * s) / 14) * Math.exp(-Math.pow((ahead - 1.15) / 1.7, 2));
    const talusH = 1.12 + fan * 3.6;
    let h = lip * (1 - drop) + talusH * drop;
    const spill = Math.max(0, (Math.abs(s) - 3.6) / 1.5, (ahead - 3.1) / 1.2);
    if (spill > 0) {
      const u = smoothstep(Math.min(1, spill));
      h = h * (1 - u) + 1.12 * u;
    }
    if (ahead > 0.04 && ahead < 1.7 && h > 8) {
      const step = 2.3;
      const wob = Math.sin(s * 0.85) * 0.28;
      const x = (h + wob) / step;
      const i = Math.floor(x);
      const frac = x - i;
      const riser = frac < 0.58 ? 0 : (frac - 0.58) / 0.42;
      h = i * step + riser * step * 0.24 - wob;
    }
    return ruggedRock(f, s, h);
  }
  function ruggedRock(f, s, h) {
    if (h < 7 || inMouth(f, s)) return h;
    const band = Math.round(h * 0.42);
    const chunk = Math.round(s * 1.25);
    const block = Math.sin(band * 2.5 + chunk * 1.8);
    const jut = block > 0.15 ? 0.5 : block < -0.4 ? -0.22 : 0;
    return h + (h > 21 ? jut * 0.28 : jut);
  }
  function rockPlanes(f, s) {
    return [massifH(f, s)];
  }
  function shoreOf(f, s) {
    const a = Math.atan2(s, f);
    const dock = Math.exp(-(a * a) / 1.7) * 4.6;
    const cove = -3.5 * Math.exp(-Math.pow((a - 2.2) / 0.5, 2));
    const bulge = 3.3 * Math.exp(-Math.pow((a + 1.2) / 0.62, 2));
    return SHORE * (27.4
      + 3.2 * Math.sin(a * 2 + 0.3)
      + 1.55 * Math.sin(a * 3 + 0.85)
      + dock + cove + bulge);
  }
  function beachOf(f, s) {
    const a = Math.atan2(s, f);
    return 2.15 + 0.9 * Math.sin(a * 2 + 0.5) + 0.55 * Math.sin(a * 3 + 1.8);
  }
  function facetNoise(f, s) {
    return Math.sin(f * 0.42 + 0.6) * Math.cos(s * 0.37 + 0.2) * 0.16
      + Math.sin(f * 0.85 - s * 0.5 + 1.1) * 0.07;
  }
  function outcropAt(f, s) {
    const d = Math.hypot(f, s);
    const shore = shoreOf(f, s);
    if (d < 7.5 || d > shore - 5.5) return 0;
    if (inMouth(f, s) || inRoomFS(f, s)) return 0;
    if (Math.abs(s) < 2.4 && f > 18) return 0;
    const spots = [LAYOUT.map, LAYOUT.tunnel, LAYOUT.builder, LAYOUT.quiz, LAYOUT.table, LAYOUT.plot];
    for (let i = 0; i < spots.length; i++) {
      if (Math.hypot(f - spots[i][0], s - spots[i][1]) < 3.4) return 0;
    }
    const cellF = Math.round(f * 0.42);
    const cellS = Math.round(s * 0.42);
    const spike = hsh(cellF * 8.3 + cellS * 4.9 + 1.2);
    if (d > shore - 9) return 0;
    if (spike < 0.74) return 0;
    return 0.45 + (spike - 0.74) * 3.2;
  }
  function inMouth(f, s) {
    return f > CAVE.f - 2.6 && f < CAVE.f + 6.8 && Math.abs(s - CAVE.s) < 2.5;
  }
  function inRoomFS(f, s) {
    const side = Math.abs(s - CAVE.s);
    const depth = CAVE.f - f;
    if (depth < -0.35 || depth > 6.4 || side >= 2.15) return false;
    if (depth < 0.9 && side >= 1.7) return false;
    return true;
  }
  function rockTop(f, s) {
    if (inRoomFS(f, s)) return 1.22 * GROW;
    const planes = rockPlanes(f, s);
    let rock = planes[0];
    for (let i = 1; i < planes.length; i++) if (planes[i] > rock) rock = planes[i];
    if (f > CAVE.f - 2 && f < CAVE.f + 6 && Math.abs(s - CAVE.s) < 2.6) rock = Math.min(rock, 1.35 + Math.max(0, (f - CAVE.f) * 0.05));
    if (inMouth(f, s)) rock = Math.min(rock, 1.26);
    return rock * GROW;
  }
  function knob(f, s, cf, cs, radius, height, power) {
    const ang = Math.atan2(s - cs, f - cf);
    let warp = 1 + 0.2 * Math.sin(ang * 2 + cf * 0.7) + 0.12 * Math.sin(ang * 3 + 1.2);
    if (warp < 0.8) warp = 0.8;
    const u = Math.hypot(f - cf, s - cs) / (radius * warp);
    if (u >= 1) return 0;
    return height * Math.pow(1 - u, power);
  }
  function ridge(f, s) {
    let rock = 0;
    rock = Math.max(rock, knob(f, s, -5.2, 0.6, 8.4, 13.6, 1.28));
    rock = Math.max(rock, knob(f, s, -2.2, -6.4, 6.6, 9.2, 1.42));
    rock = Math.max(rock, knob(f, s, -4.6, 6.2, 6.2, 8.1, 1.48));
    rock = Math.max(rock, knob(f, s, 0.8, -1.6, 5.6, 4.4, 1.62));
    if (rock <= 0.05) return 0;
    rock += facetNoise(f, s);
    return rock > 0 ? rock : 0;
  }
  function lowland(f, s) {
    const d = Math.hypot(f, s);
    const shore = shoreOf(f, s);
    if (d > shore + 9) return null;
    let grass = 1.06
      + Math.sin(f * 0.14 + 0.5) * Math.cos(s * 0.11 + 0.25) * 0.14
      + Math.sin(f * 0.06 - s * 0.05 + 1.2) * 0.08;
    let y = grass;
    let rockH = 0;
    rockPlanes(f, s).forEach((p) => { if (p > rockH) rockH = p; });
    if (inMouth(f, s)) rockH = Math.min(rockH, 1.26);
    if (rockH > grass + 0.2) {
      const u = smoothstep(Math.min(1, (rockH - grass) / 1.8));
      y = grass + (rockH - grass) * u;
    }
    const pads = [LAYOUT.map, LAYOUT.builder, LAYOUT.quiz, LAYOUT.table, LAYOUT.flag];
    for (let i = 0; i < pads.length; i++) {
      const pd = Math.hypot(f - pads[i][0], s - pads[i][1]);
      if (pd >= 4.4) continue;
      const u = smoothstep(pd / 4.4);
      const flat = Math.min(Math.max(y, 0.98), 1.18);
      y = flat * (1 - u) + y * u;
    }
    const band = shore - d;
    const beach = beachOf(f, s) * 1.45;
    const waterU = -0.55 / GROW;
    const lip = waterU - 0.015;
    if (band >= 0 && band < beach) {
      const u = band / beach;
      const blend = u * u * (3 - 2 * u);
      y = lip + (y - lip) * blend;
    } else if (band < 0) {
      y = lip;
    }
    if (inMouth(f, s)) y = Math.min(y, 1.26);
    return y * GROW;
  }
  function heightFS(f, s) {
    return lowland(f, s);
  }
  function libertyGroundFS(f, s) {
    const df = f - LIBERTY_F;
    const ds = s - LIBERTY_S;
    const dockY = 0.52 * GROW;
    const grassY = 0.92 * GROW;
    if (df * df + ds * ds <= LIBERTY_R * LIBERTY_R) return grassY;
    const spans = [
      [BRIDGE_A[0], BRIDGE_A[1], BRIDGE_B[0], BRIDGE_B[1], dockY, grassY],
      [PIER_A[0], PIER_A[1], PIER_B[0], PIER_B[1], grassY, dockY]
    ];
    for (let i = 0; i < spans.length; i++) {
      const seg = spans[i];
      const vx = seg[2] - seg[0];
      const vz = seg[3] - seg[1];
      const len2 = vx * vx + vz * vz || 1;
      const t = ((f - seg[0]) * vx + (s - seg[1]) * vz) / len2;
      if (t < -0.02 || t > 1.02) continue;
      const px = seg[0] + vx * t;
      const pz = seg[1] + vz * t;
      if (Math.hypot(f - px, s - pz) > 1.15) continue;
      const u = t < 0 ? 0 : t > 1 ? 1 : t;
      return seg[4] + (seg[5] - seg[4]) * u;
    }
    return null;
  }
  function sampleGround(dx, dz) {
    if (!lay) return null;
    const q = toFS(dx, dz);
    const pad = libertyGroundFS(q.f, q.s);
    if (pad != null) return pad;
    if (q.f > 24.2 && q.f < 37.4 && Math.abs(q.s) < 1.45) return 0.52 * GROW;
    if (inRoomFS(q.f, q.s)) return 1.22 * GROW;
    return heightFS(q.f, q.s);
  }
  function inCaveFS(q) {
    return q.f > CAVE.f - 2.6 && q.f < CAVE.f - 0.4 && Math.abs(q.s - CAVE.s) < 1.55;
  }
  function caveLocal(wx, wy, wz) {
    const dx = wx - caveAnchor.x;
    const dz = wz - caveAnchor.z;
    const yaw = caveAnchor.yaw;
    return {
      x: dx * Math.cos(yaw) - dz * Math.sin(yaw),
      y: wy - caveAnchor.y,
      z: dx * Math.sin(yaw) + dz * Math.cos(yaw)
    };
  }
  function caveWorld(lx, ly, lz) {
    const yaw = caveAnchor.yaw;
    return {
      x: caveAnchor.x + lx * Math.cos(yaw) + lz * Math.sin(yaw),
      y: caveAnchor.y + ly,
      z: caveAnchor.z - lx * Math.sin(yaw) + lz * Math.cos(yaw)
    };
  }
  function captainInRoom(pos) {
    if (!caveAnchor || !pos) return false;
    const q = caveLocal(pos.x, pos.y, pos.z);
    return Math.abs(q.x) < 1.85 && q.z < -0.45 && q.z > -6.2 && q.y > -0.5 && q.y < 3.2;
  }
  function dropOldShore() {
    const turtle = (CA.isl.L || []).find((j) => j.id === "turtle");
    const doomed = [];
    const K = kit();
    CA.scene.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      if (o.parent && o.parent.name === "v51-root") return;
      const name = o.name || "";
      if (/turtle|pirate|parrot|lair|whale|dolphin|light|buoy|boat/i.test(name)) return;
      let up = o.parent;
      while (up) {
        const pn = up.name || "";
        if (pn === "isle-statics-turtle" || /turtle/i.test(pn)) return;
        up = up.parent;
      }
      const pos = o.geometry.attributes.position;
      if (pos.count < 8000) return;
      const xz = (i) => ({ x: pos.getX(i), z: pos.getZ(i) });
      const close = (i) => {
        const p = xz(i);
        return Math.hypot(p.x - host.x, p.z - host.z) < 74;
      };
      const seabed = o.material && o.material.color && o.material.color.getHex && o.material.color.getHex() === 0x1565c0 && !o.material.vertexColors;
      if (seabed) {
        let sunk = false;
        for (let i = 0; i < pos.count; i++) {
          if (!close(i) || pos.getY(i) <= -1.25) continue;
          pos.setY(i, -1.7);
          sunk = true;
        }
        if (sunk) {
          pos.needsUpdate = true;
          o.geometry.computeVertexNormals();
        }
        return;
      }
      const index = o.geometry.index;
      if (!index) {
        const next = [];
        const color = o.geometry.attributes.color;
        const colors = [];
        let dropped = 0;
        for (let i = 0; i + 2 < pos.count; i += 3) {
          const pa = xz(i);
          const pb = xz(i + 1);
          const pc = xz(i + 2);
          const mx = (pa.x + pb.x + pc.x) / 3;
          const mz = (pa.z + pb.z + pc.z) / 3;
          const near = close(i) || close(i + 1) || close(i + 2);
          const land = pos.getY(i) > -0.48 || pos.getY(i + 1) > -0.48 || pos.getY(i + 2) > -0.48;
          const allInTurtle = turtle && [i, i + 1, i + 2].every((k) => Math.hypot(pos.getX(k) - turtle.cx, pos.getZ(k) - turtle.cz) < turtle.R + 10);
          if (near && land && !allInTurtle) {
            dropped++;
            continue;
          }
          for (let k = 0; k < 3; k++) {
            next.push(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k));
            if (color) colors.push(color.getX(i + k), color.getY(i + k), color.getZ(i + k));
          }
        }
        if (!dropped) return;
        o.geometry.setAttribute("position", new K.Attr(new Float32Array(next), 3));
        if (color) o.geometry.setAttribute("color", new K.Attr(new Float32Array(colors), 3));
        o.geometry.deleteAttribute("normal");
        o.geometry.computeVertexNormals();
        if (!next.length) doomed.push(o);
        return;
      }
      const keep = [];
      let dropped = 0;
      for (let t = 0; t < index.count; t += 3) {
        const a = index.getX(t);
        const b = index.getX(t + 1);
        const c = index.getX(t + 2);
        const pa = xz(a);
        const pb = xz(b);
        const pc = xz(c);
        const mx = (pa.x + pb.x + pc.x) / 3;
        const mz = (pa.z + pb.z + pc.z) / 3;
        const near = close(a) || close(b) || close(c);
        const land = pos.getY(a) > -0.48 || pos.getY(b) > -0.48 || pos.getY(c) > -0.48;
        const allInTurtle = turtle && [a, b, c].every((k) => Math.hypot(pos.getX(k) - turtle.cx, pos.getZ(k) - turtle.cz) < turtle.R + 10);
        if (near && land && !allInTurtle) {
          dropped++;
          continue;
        }
        keep.push(a, b, c);
      }
      if (!dropped) return;
      o.geometry.setIndex(new K.Attr(new Uint32Array(keep), 1));
      o.geometry.computeVertexNormals();
      if (!keep.length) doomed.push(o);
    });
    doomed.forEach((o) => {
      o.visible = false;
      if (o.parent) o.parent.remove(o);
    });
  }
  function mixHex(K, a, b, t) {
    const col = new K.Color(a);
    col.lerp(new K.Color(b), t < 0 ? 0 : t > 1 ? 1 : t);
    return col;
  }
  function toneAt(f, s) {
    return 0.5
      + 0.5 * Math.sin(f * 0.085 + 0.7) * Math.cos(s * 0.07 + 0.4)
      + 0.16 * Math.sin(f * 0.04 - s * 0.035 + 1.3);
  }
  function faceColor(y, f, s) {
    const K = kit();
    const h = y / GROW;
    const t = toneAt(f, s);
    const sand = mixHex(K, 0xf6e0b8, 0xd7b57a, t);
    const wet = mixHex(K, 0xc4a06a, 0x9a7344, t);
    const grass = mixHex(K, 0x5cb85c, 0x2f7d38, t);
    const granite = mixHex(K, 0xd5cfc3, 0xb3ada2, t);
    const talusC = mixHex(K, 0xc8c2b6, 0xb0a898, t);
    const pines = mixHex(K, 0x1c4630, 0x143628, t);
    const face = cliffLine(s);
    const ahead = f - face;
    let col = grass.clone();
    if (h < 0.1) col = wet;
    else if (h < 0.72) {
      const u = Math.max(0, Math.min(1, (h - 0.1) / 0.62));
      sand.lerp(grass, u * u * u);
      col = sand;
    }
    const onCliff = h > 7.5 && ahead < 1.6 && ahead > -3 && Math.abs(s) < 12;
    const onSummit = h > 10 && ahead <= 0.5 && Math.abs(s) < 12;
    const onTalus = Math.abs(s) < 3.3 && ahead > 0.65 && ahead < 3.2 && h > 1.7 && h < 6.5;
    const onForest = h > 1.35 && h < 7.2 && !onTalus && !onCliff && Math.hypot(f, s) > 3.2 && Math.hypot(f, s) < 14;
    if (onSummit || onCliff) {
      const tint = rushmoreTint;
      const n1 = hsh(Math.floor(f * 1.7) * 19.2 + Math.floor(s * 2.05) * 7.4);
      const n2 = hsh(Math.floor(f * 4.6 + 2) * 5.1 + Math.floor(s * 5.3) * 13.7);
      let scale = 0.7 + n1 * 0.5;
      const band = Math.sin(h * 1.35 + s * 0.15);
      if (band > 0.55) scale *= 1.14;
      if (band < -0.55) scale *= 0.78;
      col = new K.Color(tint.r * scale, tint.g * scale, tint.b * scale);
      if (n2 > 0.82) col.multiplyScalar(0.58);
    } else if (onTalus) col = talusC;
    else if (onForest) col.lerp(pines, smoothstep((h - 1.3) / 2.2) * 0.85);
    const band = shoreOf(f, s) - Math.hypot(f, s);
    if (band < 2.5 && h < 1.2) {
      col.lerp(wet, smoothstep((2.5 - Math.max(band, 0)) / 2.5) * 0.9);
    }
    return col;
  }
  function gridMesh(K, N, half, sample, skip) {
    const positions = [];
    const colors = [];
    const index = [];
    for (let iz = 0; iz <= N; iz++) {
      for (let ix = 0; ix <= N; ix++) {
        const f = -half + (ix / N) * half * 2;
        const s = -half + (iz / N) * half * 2;
        const y = sample(f, s);
        const w = worldFS(f, s);
        const col = faceColor(y == null ? -1 : y, f, s);
        positions.push(host.x + w.x, y == null ? -1.4 : y, host.z + w.z);
        colors.push(col.r, col.g, col.b);
      }
    }
    for (let iz = 0; iz < N; iz++) {
      for (let ix = 0; ix < N; ix++) {
        const f = -half + ((ix + 0.5) / N) * half * 2;
        const s = -half + ((iz + 0.5) / N) * half * 2;
        if (skip(f, s)) continue;
        const a = iz * (N + 1) + ix;
        const b = a + 1;
        const c = a + N + 1;
        const d = c + 1;
        index.push(a, d, b, a, c, d);
      }
    }
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(positions), 3));
    geo.setAttribute("color", new K.Attr(new Float32Array(colors), 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    return geo;
  }
  function buildTerrain(K) {
    const A = 720;
    const fracs = [];
    for (let i = 0; i <= 78; i++) {
      const t = i / 78;
      fracs.push(t < 0.28 ? (t / 0.28) * 0.34 : t < 0.82 ? 0.34 + ((t - 0.28) / 0.54) * 0.5 : 0.84 + ((t - 0.82) / 0.18) * 0.16);
    }
    const R = fracs.length - 1;
    const skirt = 0;
    const positions = [];
    const colors = [];
    const index = [];
    const covered = [];
    for (let ia = 0; ia <= A; ia++) {
      const ang = (ia / A) * Math.PI * 2;
      const cf = Math.cos(ang);
      const cs = Math.sin(ang);
      const shore = shoreOf(cf, cs);
      for (let ir = 0; ir <= R; ir++) {
        const rad = fracs[ir] * (shore + skirt);
        const f = cf * rad;
        const s = cs * rad;
        const y = lowland(f, s);
        const w = worldFS(f, s);
        const col = faceColor(y == null ? -2 : y, f, s);
        covered.push(massifCovered(f, s) ? 1 : 0);
        positions.push(host.x + w.x, y == null ? -2 : y, host.z + w.z);
        colors.push(col.r, col.g, col.b);
      }
    }
    const stride = R + 1;
    for (let ia = 0; ia < A; ia++) {
      for (let ir = 0; ir < R; ir++) {
        const a = ia * stride + ir;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        if (covered[a]) skirtDown(a);
        if (covered[b]) skirtDown(b);
        if (covered[c]) skirtDown(c);
        if (covered[d]) skirtDown(d);
        index.push(a, c, b, b, c, d);
      }
    }
    function skirtDown(vi) {
      positions[vi * 3 + 1] = 1.2 * GROW;
      colors[vi * 3] = 0.28;
      colors[vi * 3 + 1] = 0.55;
      colors[vi * 3 + 2] = 0.24;
    }
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(positions), 3));
    geo.setAttribute("color", new K.Attr(new Float32Array(colors), 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    const mesh = new K.Mesh(geo, new K.Lambert({ vertexColors: true }));
    mesh.receiveShadow = true;
    mesh.name = "v51-terrain";
    mesh.userData.nofade = 1;
    return mesh;
  }
  function massifCovered(f, s) {
    if (inMouth(f, s)) return false;
    const y = lowland(f, s);
    if (y == null) return false;
    const h = y / GROW;
    if (h < 2.15 || f < -12.4 || f > 4.8 || Math.abs(s) > 17.4) return false;
    return true;
  }
  function onMassifSlope(f, s) {
    if (f < -11.2 || f > cliffLine(s) + 2.15 || Math.abs(s) > 16.6) return false;
    const y = heightFS(f, s);
    if (y == null) return false;
    return y / GROW > 2.05;
  }
  function graniteTint(f, s, h) {
    const tint = rushmoreTint;
    const n = hsh(Math.floor(f * 2.3) * 19.1 + Math.floor(s * 2.3) * 7.7 + Math.floor(h * 1.7) * 4.4);
    const fine = hsh(Math.floor(f * 7.4) * 5.3 + Math.floor(s * 7.1) * 11.2 + Math.floor(h * 6.6) * 3.8);
    const grit = hsh(Math.floor(f * 16.5) * 3.4 + Math.floor(s * 15.2) * 8.8 + Math.floor(h * 14.8) * 2.7);
    const crack = hsh(Math.floor(f * 5.1) * 3.2 + Math.floor(h * 4.4) * 8.6 + Math.floor(s * 4.8) * 1.5);
    let scale = (0.86 + n * 0.12) * (0.94 + fine * 0.08) * (0.94 + grit * 0.1);
    if (crack > 0.94) scale *= 0.9;
    if (scale > 1.02) scale = 1.02;
    if (scale < 0.8) scale = 0.8;
    return [tint.r * scale, tint.g * scale, tint.b * scale];
  }
  function crestHeight(f, s) {
    const face = cliffLine(s);
    const dome = massifDome(Math.min(f, face), s);
    const y = lowland(f, s);
    const ground = y == null ? dome : y / GROW;
    const round = smoothstep((dome - 8) / 8);
    let h = ground * (1 - round) + dome * round;
    if (dome > 6 && dome < 15) {
      const blobs = [[-4.2, 8.4, 1.15], [-5.1, -7.4, 1], [-2.2, 12.2, 0.75]];
      for (let i = 0; i < blobs.length; i++) {
        const b = blobs[i];
        const d = Math.hypot(f - b[0], s - b[1]) / b[2];
        if (d < 1) h += (1 - d) * (1 - d) * 0.55;
      }
    }
    return h;
  }
  function buildMassifShell(K) {
    const positions = [];
    const colors = [];
    const index = [];
    const hs = [];
    const slopeColor = (f, s, h) => {
      const n = hsh(f * 3.1 + s * 5.7);
      const n2 = hsh(f * 8.4 + s * 2.3 + h * 1.7);
      if (h < 3.6) return [0.16 + n * 0.06, 0.38 + n2 * 0.14, 0.12 + n * 0.03];
      if (h < 7.2) {
        const u = (h - 3.6) / 3.6;
        const grass = [0.2, 0.4, 0.15];
        const rock = n > 0.66 ? [0.58, 0.46, 0.32] : [0.5, 0.48, 0.42];
        return grass.map((c, i) => c * (1 - u) + rock[i] * u);
      }
      const rock = n > 0.74 ? [0.64, 0.5, 0.36] : n < 0.3 ? [0.4, 0.39, 0.37] : [0.56, 0.53, 0.48];
      const shade = 0.8 + n2 * 0.32;
      return rock.map((c) => c * shade);
    };
    const put = (f, s, h) => {
      const w = worldFS(f, s);
      positions.push(host.x + w.x, h * GROW + (h > 6 ? 0.05 : 0.06), host.z + w.z);
      const c = slopeColor(f, s, h);
      colors.push(c[0], c[1], c[2]);
      hs.push(h);
    };
    const f0 = -11;
    const f1 = 1.48;
    const s0 = -16.4;
    const s1 = 16.4;
    const nf = 44;
    const ns = 80;
    for (let j = 0; j <= ns; j++) {
      const s = s0 + (s1 - s0) * (j / ns);
      for (let i = 0; i <= nf; i++) put(f0 + (f1 - f0) * (i / nf), s, crestHeight(f0 + (f1 - f0) * (i / nf), s));
    }
    const cols = nf + 1;
    for (let j = 0; j < ns; j++) {
      for (let i = 0; i < nf; i++) {
        const a = j * cols + i;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        if (Math.max(hs[a], hs[b], hs[c], hs[d]) < 2.3) continue;
        index.push(a, c, b, b, c, d);
      }
    }
    const cs0 = -16.4;
    const cs1 = 16.4;
    const ncs = 80;
    const nt = 40;
    const base = positions.length / 3;
    const ccols = nt + 1;
    for (let j = 0; j <= ncs; j++) {
      const s = cs0 + (cs1 - cs0) * (j / ncs);
      const face = cliffLine(s);
      const lipF = 1.48;
      const lip = crestHeight(lipF, s);
      const toeF = face + 2.05;
      const toeY = lowland(toeF, s);
      const toeH = toeY == null ? 1.2 : toeY / GROW;
      const back = crestHeight(lipF - 0.3, s);
      const span = toeF - lipF;
      const m0 = (lip - back) / 0.3 * span;
      for (let i = 0; i <= nt; i++) {
        const t = i / nt;
        const f = lipF + span * t;
        const u = smoothstep(t);
        let h = lip * (1 - u) + toeH * u + t * (1 - t) * (1 - t) * m0;
        if (h > lip) h = lip;
        if (h < toeH) h = toeH;
        put(f, s, h);
      }
    }
    for (let j = 0; j < ncs; j++) {
      for (let i = 0; i < nt; i++) {
        const a = base + j * ccols + i;
        const b = a + 1;
        const c = a + ccols;
        const d = c + 1;
        index.push(a, c, b, b, c, d);
      }
    }
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(positions), 3));
    geo.setAttribute("color", new K.Attr(new Float32Array(colors), 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    const rock = new K.Lambert({ vertexColors: true, side: 2 });
    bindGranite(K, rock, true);
    const mesh = new K.Mesh(geo, rock);
    mesh.name = "v51-massif";
    mesh.userData.nofade = 1;
    return mesh;
  }
  function spot(f, s) {
    const w = worldFS(f, s);
    const y = sampleGround(w.x, w.z);
    return { f: f, s: s, x: w.x, z: w.z, wx: host.x + w.x, wz: host.z + w.z, y: y == null ? 0.4 : y };
  }
  function place(root, mesh, f, s, dy) {
    const p = spot(f, s);
    mesh.position.set(p.wx, p.y + (dy || 0), p.wz);
    root.add(mesh);
    return mesh;
  }
  function ribbon(K, root, points, half, hex, stone) {
    const samples = [];
    points.forEach((line) => {
      for (let i = 0; i < line.length - 1; i++) {
        const a = line[i];
        const b = line[i + 1];
        const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const n = Math.max(1, Math.ceil(dist / 1.05));
        for (let k = 0; k < n; k++) {
          const t = k / n;
          samples.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        }
      }
      const last = line[line.length - 1];
      samples.push([last[0], last[1]]);
    });
    const world = samples.map((p) => spot(p[0], p[1]));
    const pos = [];
    const col = [];
    const Kc = new K.Color(hex);
    for (let i = 0; i < world.length - 1; i++) {
      const p = world[i];
      const q = world[i + 1];
      const dx = q.wx - p.wx;
      const dz = q.wz - p.wz;
      const len = Math.hypot(dx, dz) || 1;
      if (len < 0.08 || len > 4) continue;
      if (p.y > 2.5 || q.y > 2.5) continue;
      if (p.y < 0.2 || q.y < 0.2) continue;
      if (Math.abs(p.y - q.y) > 0.7) continue;
      const px = -dz / len * half;
      const pz = dx / len * half;
      const y0 = p.y + 0.07;
      const y1 = q.y + 0.07;
      [p.wx + px, y0, p.wz + pz, p.wx - px, y0, p.wz - pz, q.wx - px, y1, q.wz - pz, p.wx + px, y0, p.wz + pz, q.wx - px, y1, q.wz - pz, q.wx + px, y1, q.wz + pz].forEach((v, k) => {
        pos.push(v);
        if (k % 3 === 0) col.push(Kc.r, Kc.g, Kc.b);
      });
    }
    if (!pos.length) return;
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
    geo.setAttribute("color", new K.Attr(new Float32Array(col), 3));
    geo.computeVertexNormals();
    const mesh = new K.Mesh(geo, new K.Lambert({ vertexColors: true, side: 2 }));
    mesh.name = "v51-path";
    mesh.userData.nofade = 1;
    mesh.receiveShadow = true;
    root.add(mesh);
    const capMat = new K.Lambert({ color: hex });
    const seen = {};
    points.forEach((line) => line.forEach((p) => {
      const key = p[0].toFixed(1) + "," + p[1].toFixed(1);
      if (seen[key]) return;
      seen[key] = 1;
      const disc = new K.Mesh(new K.Cyl(half, half, 0.06, 10), capMat);
      disc.name = "v51-path";
      disc.userData.nofade = 1;
      place(root, disc, p[0], p[1], 0.08);
    }));
    return mesh;
  }
  function mergedMesh(K, list) {
    const positions = [];
    list.forEach((m) => {
      m.updateWorldMatrix(true, false);
      const e = m.matrixWorld.elements;
      const p = m.geometry.attributes.position;
      const index = m.geometry.index;
      const count = index ? index.count : p.count;
      for (let i = 0; i < count; i++) {
        const vi = index ? index.getX(i) : i;
        const x = p.getX(vi);
        const y = p.getY(vi);
        const z = p.getZ(vi);
        positions.push(
          e[0] * x + e[4] * y + e[8] * z + e[12],
          e[1] * x + e[5] * y + e[9] * z + e[13],
          e[2] * x + e[6] * y + e[10] * z + e[14]
        );
      }
    });
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(positions), 3));
    geo.computeVertexNormals();
    const mesh = new K.Mesh(geo, list[0].material);
    mesh.castShadow = !!list[0].castShadow;
    mesh.receiveShadow = !!list[0].receiveShadow;
    return mesh;
  }
  function bakeNamed(K, root, name) {
    const meshes = [];
    root.traverse((o) => { if (o.isMesh && o.name === name && o.geometry) meshes.push(o); });
    const groups = {};
    meshes.forEach((m) => {
      if (!m.material || m.geometry.attributes.color || m.material.map) return;
      const hex = m.material.color ? m.material.color.getHexString() : "0";
      const key = hex + (m.material.transparent ? "t" : "");
      (groups[key] = groups[key] || []).push(m);
    });
    Object.keys(groups).forEach((key) => {
      const list = groups[key];
      if (list.length < 2) return;
      const mesh = mergedMesh(K, list);
      mesh.name = name;
      root.add(mesh);
      list.forEach((m) => { if (m.parent) m.parent.remove(m); });
    });
  }
  function bakeIsland(K, root) {
    ["v51-bush", "v51-flower", "v51-stem", "v51-rock", "v51-foam", "v51-dock", "v51-path", "v51-bulb"].forEach((name) => bakeNamed(K, root, name));
  }
  function dress() {
    const K = kit();
    if (!K || !CA.scene || !CA.isl || CA.scene.getObjectByName("v51-root")) return;
    const peak = findPeak();
    const turtle = (CA.isl.L || []).find((j) => j.id === "turtle");
    let shiftX = 0;
    let shiftZ = 0;
    if (turtle) {
      const awayX = peak.x - turtle.cx;
      const awayZ = peak.z - turtle.cz;
      const away = Math.hypot(awayX, awayZ) || 1;
      shiftX = awayX / away * 12;
      shiftZ = awayZ / away * 12;
    }
    const center = { x: peak.x + shiftX, z: peak.z + shiftZ };
    const homeX = -center.x;
    const homeZ = -center.z;
    const span = Math.hypot(homeX, homeZ) || 1;
    lay = {
      fx: homeX / span, fz: homeZ / span, rx: -homeZ / span, rz: homeX / span,
      yaw: Math.atan2(homeX, homeZ),
      at(forward, side) { return worldFS(forward, side); }
    };
    host = { x: center.x, z: center.z, y: peak.y, land: { x: center.x, z: center.z }, dock: { x: center.x, z: center.z } };
    (function placeLibertyClear() {
      const isles = (CA.isl && CA.isl.L) || [];
      const pad = LIBERTY_R * GROW + 22;
      const targetLocal = toFS(LIBERTY_APPROVED.x - host.x, LIBERTY_APPROVED.z - host.z);
      const prevF = LIBERTY_F;
      const prevS = LIBERTY_S;
      let f = targetLocal.f;
      let s = targetLocal.s;
      for (let n = 0; n < 14; n++) {
        const c = worldFS(f, s);
        const x = host.x + c.x;
        const z = host.z + c.z;
        const clear = isles.every((j) => Math.hypot(x - j.cx, z - j.cz) > j.R + pad);
        const offShore = Math.hypot(c.x, c.z) > 52;
        if (clear && offShore) break;
        s += 8;
      }
      LIBERTY_F = f;
      LIBERTY_S = s;
      const shiftF = f - prevF;
      const shift = s - prevS;
      if (shiftF) {
        BRIDGE_A[0] += shiftF;
        BRIDGE_B[0] += shiftF;
        PIER_A[0] += shiftF;
        PIER_B[0] += shiftF;
      }
      if (shift) {
        BRIDGE_A[1] += shift;
        BRIDGE_B[1] += shift;
        PIER_A[1] += shift;
        PIER_B[1] += shift;
      }
    })();
    const landOff = lay.at(21.6, 1.2);
    const dockOff = lay.at(40, 0);
    host.land = { x: center.x + landOff.x, z: center.z + landOff.z };
    host.dock = { x: center.x + dockOff.x, z: center.z + dockOff.z };
    isle = {
      id: "liberty-mount",
      cx: center.x,
      cz: center.z,
      R: 46,
      yaw: lay.yaw,
      ground(x, z) {
        const y = sampleGround(x - center.x, z - center.z);
        return y == null ? 0.2 : y;
      },
      landSpot: host.land,
      boatSpot: host.dock
    };
    mountainBlock = { x: center.x, z: center.z, r: 6.2 };
    dropOldShore();
    const root = new K.Group();
    root.name = "v51-root";
    CA.scene.add(root);
    if (rushmorePhoto) gradeRushmore(rushmorePhoto);
    root.add(buildTerrain(K));
    root.add(buildMassifShell(K));
    const lamb = (hex, extra) => new K.Lambert(Object.assign({ color: hex }, extra || {}));
    const here = { map: LAYOUT.map, tunnel: LAYOUT.tunnel, builder: LAYOUT.builder, quiz: LAYOUT.quiz };
    stations = [
      { id: "map", name: "Map Puzzle Dock", f: here.map[0], s: here.map[1] },
      { id: "tunnel", name: "History Time-Tunnel", f: here.tunnel[0], s: here.tunnel[1], era: ERAS[0] },
      { id: "rally", name: "Road Trip Rally", turtle: true },
      { id: "builder", name: "Landmark Builder", f: here.builder[0], s: here.builder[1] },
      { id: "quiz", name: "Fifty-State Quiz Show", f: here.quiz[0], s: here.quiz[1] }
    ];
    stations.forEach((st) => {
      if (st.turtle) return;
      const p = spot(st.f, st.s);
      st.x = p.x; st.z = p.z; st.wx = p.wx; st.wz = p.wz;
      const ring = new K.Mesh(new K.Torus(1.05, 0.07, 8, 24), new K.Lambert({ color: 0xffc83d, emissive: 0xffb300, emissiveIntensity: 0.65 }));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(p.wx, p.y + 0.14, p.wz);
      ring.name = "v51-ring";
      ring.userData.nofade = 1;
      root.add(ring);
      st.ring = ring;
      const label = new K.Sprite(new K.SpriteMat({ map: labelTex(K, st.name), transparent: true, depthWrite: false }));
      label.scale.set(3.4, 0.86, 1);
      label.position.set(p.wx, p.y + 2.35, p.wz);
      label.name = "v51-label";
      root.add(label);
    });
    const labelAt = spot(22.8, 6.2);
    const isleLabel = new K.Sprite(new K.SpriteMat({ map: labelTex(K, "Liberty Isle"), transparent: true, depthWrite: false }));
    isleLabel.scale.set(3.2, 0.8, 1);
    isleLabel.position.set(labelAt.wx, labelAt.y + 2.1, labelAt.wz);
    isleLabel.name = "v51-label";
    root.add(isleLabel);
    ribbon(K, root, [
      [[26.2, 0.4], [21.5, -4.2], [16.5, -10.5], [13.6, -14.2], [here.map[0], here.map[1]]],
      [[21.5, -4.2], [16.2, -1.6], [here.tunnel[0] + 1.5, here.tunnel[1]]],
      [[26.2, 0.4], [23.4, 5.2], [here.builder[0], here.builder[1]]],
      [[23.4, 5.2], [16.5, 10.4], [12.2, 13.6], [here.quiz[0], here.quiz[1]]]
    ], 0.78, 0xc4a06a);
    dressDock(K, root, lamb);
    dressFlag(K, root, lamb);
    dressFoliage(K, root, lamb);
    dressPines(K, root);
    dressShoreWash(K, root);
    dressMapTable(K, root, lamb);
    dressTunnel(K, root, lamb);
    dressBench(K, root, lamb);
    dressStage(K, root, lamb);
    dressMonuments(K, root, lamb);
    dressRally(K, root, lamb);
    dressRegionFlags(K, root, lamb);
    dressClearings(K, root);
    dressVisitors(K, root);
    bakeIsland(K, root);
    hookShore();
  }
  function dressShoreWash(K, root) {
    const seg = 96;
    const waterY = -0.55;
    function ribbon(innerPad, outerPad, y, color, opacity, name) {
      const pos = [];
      const idx = [];
      for (let i = 0; i <= seg; i++) {
        const ang = (i / seg) * Math.PI * 2;
        const cf = Math.cos(ang);
        const cs = Math.sin(ang);
        const shore = shoreOf(cf, cs);
        const pads = [innerPad, outerPad];
        for (let k = 0; k < pads.length; k++) {
          const f = cf * (shore + pads[k]);
          const s = cs * (shore + pads[k]);
          const w = worldFS(f, s);
          pos.push(host.x + w.x, y, host.z + w.z);
        }
      }
      for (let i = 0; i < seg; i++) {
        const a = i * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
      const geo = new K.Geo();
      geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
      geo.setIndex(idx);
      const mesh = new K.Mesh(geo, new K.Basic({ color: color, transparent: true, opacity: opacity, depthWrite: false }));
      mesh.name = name;
      mesh.userData.nofade = 1;
      mesh.renderOrder = 2;
      root.add(mesh);
      return mesh;
    }
    ribbon(0.35, 3.1, waterY + 0.03, 0x3ecfbe, 0.4, "v51-shallows");
    ribbon(2.7, 6.2, waterY + 0.02, 0x149fb8, 0.2, "v51-shallows");
    shoreFoam = ribbon(-0.2, 0.75, waterY + 0.06, 0xf4fbff, 0.5, "v51-shore-foam");
  }
  function dressVisitors(K, root) {
    const pads = [LAYOUT.map, LAYOUT.tunnel, LAYOUT.builder, LAYOUT.quiz, LAYOUT.table, LAYOUT.plot, LAYOUT.flag];
    const people = [
      { f: 18.4, s: -7.2, yaw: 0.5, skin: 0xf1c7a4, hair: 0x3e2723, shirt: 0x1e88e5, pants: 0x1565c0 },
      { f: 19.6, s: 7.4, yaw: 2.2, skin: 0xc68642, hair: 0x1a1a1a, shirt: 0x43a047, pants: 0x5d4037 },
      { f: 13.2, s: 12.2, yaw: 1.1, skin: 0x8d5524, hair: 0x4e342e, shirt: 0xf9a825, pants: 0x37474f },
      { f: 14.6, s: -12.4, yaw: -0.6, skin: 0xe0ac69, hair: 0x6d4c41, shirt: 0x8e24aa, pants: 0x283593 }
    ];
    const parts = [];
    people.forEach((who) => {
      if (pads.some((p) => Math.hypot(who.f - p[0], who.s - p[1]) < 2.8)) return;
      const y = heightFS(who.f, who.s);
      if (y == null || y < 0.45 || y > 2.6) return;
      const p = spot(who.f, who.s);
      const c = Math.cos(who.yaw);
      const s = Math.sin(who.yaw);
      const at = (lx, ly, lz) => ({
        x: p.wx + c * lx + s * lz,
        y: p.y + ly,
        z: p.wz - s * lx + c * lz
      });
      [-0.09, 0.09].forEach((side) => {
        const leg = at(side, 0.26, 0);
        parts.push({ geo: new K.Cyl(0.055, 0.07, 0.4, 6), color: who.pants, x: leg.x, y: leg.y, z: leg.z, rot: who.yaw });
      });
      const hip = at(0, 0.5, 0);
      const torsoGeo = new K.Sphere(0.2, 8, 6);
      torsoGeo.scale(0.95, 1.2, 0.72);
      parts.push({ geo: torsoGeo, color: who.shirt, x: hip.x, y: hip.y + 0.22, z: hip.z, rot: who.yaw });
      [-1, 1].forEach((side) => {
        const arm = at(side * 0.26, 0.68, 0.02);
        parts.push({ geo: new K.Cyl(0.04, 0.048, 0.34, 5), color: who.skin, x: arm.x, y: arm.y, z: arm.z, rot: who.yaw, rz: side * 0.4 });
      });
      const head = at(0, 1.12, 0.02);
      parts.push({ geo: new K.Sphere(0.15, 8, 6), color: who.skin, x: head.x, y: head.y, z: head.z });
      const hair = at(0, 1.24, -0.02);
      const hairGeo = new K.Sphere(0.13, 7, 5);
      hairGeo.scale(1.05, 0.7, 1.05);
      parts.push({ geo: hairGeo, color: who.hair, x: hair.x, y: hair.y, z: hair.z, rot: who.yaw });
      [-0.05, 0.05].forEach((side) => {
        const eye = at(side, 1.14, 0.13);
        parts.push({ geo: new K.Sphere(0.026, 5, 4), color: 0x2b2118, x: eye.x, y: eye.y, z: eye.z });
      });
      const smile = at(0, 1.05, 0.14);
      const smileGeo = new K.Sphere(0.035, 5, 4);
      smileGeo.scale(1.4, 0.55, 0.7);
      parts.push({ geo: smileGeo, color: 0xc4786a, x: smile.x, y: smile.y, z: smile.z, rot: who.yaw });
    });
    if (parts.length) paintProps(K, root, "v51-visitors", parts);
  }
  function dressDock(K, root, lamb) {
    const woodA = lamb(0xc4894a);
    const woodB = lamb(0xa86b32);
    const pile = lamb(0x6d4c2f);
    for (let i = 0; i < 10; i++) {
      const f = 24.8 + i * 1.15;
      const plank = new K.Mesh(new K.Box(1.08, 0.08, 2.35), i % 2 ? woodA : woodB);
      plank.userData.nofade = 1;
      const p = spot(f, 0);
      plank.position.set(p.wx, 0.52 * GROW, p.wz);
      plank.name = "v51-dock";
      plank.rotation.y = lay.yaw;
      root.add(plank);
      if (i % 3 === 0) {
        [-1.05, 1.05].forEach((side) => {
          const w = worldFS(f, side);
          const post = new K.Mesh(new K.Cyl(0.09, 0.11, 1.7, 6), pile);
          post.position.set(host.x + w.x, -0.35, host.z + w.z);
          post.castShadow = true;
          post.name = "v51-dock";
          root.add(post);
        });
      }
    }
    const buoy = new K.Group();
    const b = spot(36.5, 3.2);
    buoy.position.set(b.wx, -0.15, b.wz);
    const body = new K.Mesh(new K.Cyl(0.42, 0.42, 0.85, 10), lamb(0xe53935));
    body.position.y = 0.7;
    const top = new K.Mesh(new K.Cone(0.32, 0.5, 8), lamb(0xe53935));
    top.position.y = 1.3;
    const band = new K.Mesh(new K.Cyl(0.44, 0.44, 0.16, 10), lamb(0xffffff));
    band.position.y = 0.85;
    buoy.add(body); buoy.add(top); buoy.add(band);
    root.add(buoy);
  }
  function hangingFlag(K, mat) {
    const geo = new K.Geo();
    const w = 2.25;
    const h = 1.22;
    const droop = 0.32;
    geo.setAttribute("position", new K.Attr(new Float32Array([
      0, 0, 0, w, -droop, 0.12, 0, -h, 0, w, -h - droop * 1.15, 0.18
    ]), 3));
    geo.setAttribute("uv", new K.Attr(new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]), 2));
    geo.setIndex([0, 2, 1, 1, 2, 3]);
    geo.computeVertexNormals();
    const mesh = new K.Mesh(geo, mat);
    mesh.name = "v51-us-flag";
    return mesh;
  }
  function dressFlag(K, root, lamb) {
    const p = spot(LAYOUT.flag[0], LAYOUT.flag[1]);
    const poleH = 5.5;
    const pole = new K.Mesh(new K.Cyl(0.065, 0.09, poleH, 8), lamb(0xf7f4ee));
    pole.position.set(p.wx, p.y + poleH / 2, p.wz);
    pole.castShadow = true;
    root.add(pole);
    const top = p.y + poleH;
    const ball = new K.Mesh(new K.Sphere(0.14, 8, 6), lamb(0xffc83d));
    ball.position.set(p.wx, top + 0.02, p.wz);
    root.add(ball);
    const flagMat = new K.Lambert({ map: usFlagTex(K), color: 0xffffff, side: 2 });
    const flag = hangingFlag(K, flagMat);
    const rig = new K.Group();
    rig.position.set(p.wx, top - 0.08, p.wz);
    rig.rotation.y = Math.atan2(-lay.rz, lay.rx);
    rig.add(flag);
    root.add(rig);
    const board = new K.Mesh(new K.Box(1.7, 0.72, 0.08), lamb(0x8d5a2b));
    const post = new K.Mesh(new K.Cyl(0.06, 0.07, 1.5, 6), lamb(0x6d4c41));
    const signAt = spot(LAYOUT.isleSign[0], LAYOUT.isleSign[1]);
    post.position.set(signAt.wx, signAt.y + 0.75, signAt.wz);
    board.position.set(signAt.wx, signAt.y + 1.55, signAt.wz);
    board.rotation.y = lay.yaw;
    root.add(post); root.add(board);
    const plate = new K.Mesh(new K.Plane(1.5, 0.52), new K.Lambert({ map: labelTex(K, "Liberty Isle"), color: 0xffffff }));
    plate.position.set(board.position.x + lay.fx * 0.06, board.position.y, board.position.z + lay.fz * 0.06);
    plate.rotation.y = lay.yaw;
    root.add(plate);
  }
  function palmAt(K, root, f, s, lean, height, seed) {
    const y = heightFS(f, s);
    if (y == null || y < 0.35 * GROW || y > 2.5 * GROW) return;
    const p = spot(f, s);
    const trunk = new K.Lambert({ color: seed % 2 ? 0x8d5a2b : 0x6d4c2f });
    const trunks = [];
    const frondsA = [];
    const frondsB = [];
    const parts = 5;
    const seg = height / parts;
    for (let i = 0; i < parts; i++) {
      const piece = new K.Mesh(new K.Cyl(0.1 + (parts - i) * 0.012, 0.13 + (parts - i) * 0.014, seg * 1.08, 6), trunk);
      const ox = Math.sin(lean) * i * 0.22;
      const oz = Math.cos(lean) * i * 0.16;
      piece.position.set(p.wx + ox, p.y + (i + 0.5) * seg, p.wz + oz);
      piece.castShadow = false;
      trunks.push(piece);
    }
    const topX = p.wx + Math.sin(lean) * (parts - 1) * 0.22;
    const topZ = p.wz + Math.cos(lean) * (parts - 1) * 0.16;
    const topY = p.y + height - 0.05;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + seed;
      const frond = new K.Mesh(new K.Sphere(1, 6, 4), new K.Lambert({ color: i % 2 ? 0x2e7d32 : 0x3e9a45 }));
      frond.scale.set(1.45, 0.1, 0.4);
      frond.position.set(topX + Math.cos(a) * 0.85, topY - 0.05, topZ + Math.sin(a) * 0.85);
      frond.rotation.y = -a;
      frond.rotation.z = 0.55 + (i % 3) * 0.08;
      frond.castShadow = false;
      (i % 2 ? frondsA : frondsB).push(frond);
    }
    const nut = new K.Mesh(new K.Sphere(0.14, 6, 4), new K.Lambert({ color: 0x5d4037 }));
    nut.position.set(topX, topY - 0.12, topZ);
    trunks.push(nut);
    if (palmAt._buckets) {
      palmAt._buckets.trunks.push.apply(palmAt._buckets.trunks, trunks);
      palmAt._buckets.fronds.push.apply(palmAt._buckets.fronds, frondsA);
      palmAt._buckets.fronds.push.apply(palmAt._buckets.fronds, frondsB);
      return;
    }
    const hold = new K.Group();
    root.add(hold);
    trunks.concat(frondsA, frondsB).forEach((m) => hold.add(m));
    hold.updateWorldMatrix(true, true);
    [trunks, frondsA, frondsB].forEach((list) => {
      if (!list.length) return;
      const mesh = mergedMesh(K, list);
      mesh.name = "v51-palm";
      mesh.castShadow = false;
      root.add(mesh);
    });
    root.remove(hold);
  }
  function mergedColorMesh(K, list) {
    const positions = [];
    const colors = [];
    list.forEach((m) => {
      m.updateWorldMatrix(true, false);
      const e = m.matrixWorld.elements;
      const p = m.geometry.attributes.position;
      const index = m.geometry.index;
      const count = index ? index.count : p.count;
      const c = m.material && m.material.color ? m.material.color : { r: 1, g: 1, b: 1 };
      for (let i = 0; i < count; i++) {
        const vi = index ? index.getX(i) : i;
        const x = p.getX(vi), y = p.getY(vi), z = p.getZ(vi);
        positions.push(
          e[0] * x + e[4] * y + e[8] * z + e[12],
          e[1] * x + e[5] * y + e[9] * z + e[13],
          e[2] * x + e[6] * y + e[10] * z + e[14]
        );
        colors.push(c.r, c.g, c.b);
      }
      if (m.geometry && m.geometry.dispose) m.geometry.dispose();
    });
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(positions), 3));
    geo.setAttribute("color", new K.Attr(new Float32Array(colors), 3));
    geo.computeVertexNormals();
    const mesh = new K.Mesh(geo, new K.Lambert({ vertexColors: true }));
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    return mesh;
  }
  function dressFoliage(K, root, lamb) {
    const palmRows = [[-13.2, 17.4, 0.4, 4.6, 1], [-14.6, 19.2, -0.3, 5.1, 2], [-15.4, 21.0, 0.5, 4.4, 3],
      [-13.8, -18.2, 0.2, 4.8, 4], [-15.2, -20.4, -0.4, 5.2, 5], [-16.2, -22.2, 0.3, 4.5, 6],
      [0.6, -23.4, 0.5, 4.7, 7], [0.4, -25.6, -0.2, 5.0, 8], [-1.2, -21.6, 0.4, 4.3, 9],
      [10.2, 15.6, 0.25, 4.2, 11], [10.4, 26.6, -0.35, 4.4, 12], [2.4, 24.8, 0.15, 4.0, 13]];
    [palmRows.slice(0, 1), palmRows.slice(1)].forEach((groupRows) => {
      palmAt._buckets = { trunks: [], fronds: [] };
      groupRows.forEach((row) => palmAt(K, root, row[0], row[1], row[2], row[3], row[4]));
      const palmB = palmAt._buckets;
      palmAt._buckets = null;
      if (palmB.trunks.length || palmB.fronds.length) {
        const hold = new K.Group();
        root.add(hold);
        palmB.trunks.concat(palmB.fronds).forEach((m) => hold.add(m));
        hold.updateWorldMatrix(true, true);
        [palmB.trunks, palmB.fronds].forEach((list) => {
          if (!list.length) return;
          const mesh = mergedColorMesh(K, list);
          mesh.name = "v51-palm";
          mesh.castShadow = false;
          mesh.userData.v51palmShift = 1;
          mesh.userData.v51alamoPalm = 1;
          root.add(mesh);
        });
        root.remove(hold);
      }
    });
    const bushes = [[18.4, -3.2], [16.2, 3.4], [12.8, -8.6], [11.2, 6.4], [20.4, 9.2], [9.4, -12.4], [21.6, -8.2], [14.2, 14.2], [8.2, 8.4], [19.2, -12.6]];
    bushes.forEach((b, i) => {
      const greens = [0x2f7d32, 0x388e3c, 0x1b5e20];
      for (let k = 0; k < 3; k++) {
        const bush = new K.Mesh(new K.Sphere(0.34 + (k % 2) * 0.1, 7, 5), lamb(greens[(i + k) % 3]));
        bush.scale.set(1.15, 0.72, 0.95);
        bush.castShadow = true;
        bush.name = "v51-bush";
        place(root, bush, b[0] + (k - 1) * 0.28, b[1] + (k % 2) * 0.2, 0.22);
      }
    });
    const flowers = [[19.4, -1.6, 0xff5fa2], [18.2, 2.2, 0xffd24a], [15.6, -6.2, 0xffffff], [16.8, 4.6, 0xff8a65],
      [12.6, -4.4, 0xffd24a], [13.6, 5.2, 0xff5fa2], [21.4, 3.6, 0xffffff], [10.6, -9.2, 0xffd24a]];
    flowers.forEach((fl) => {
      for (let k = 0; k < 3; k++) {
        const stem = new K.Mesh(new K.Cone(0.03, 0.22, 4), lamb(0x2e7d32));
        stem.name = "v51-stem";
        place(root, stem, fl[0] + k * 0.18, fl[1] + (k - 1) * 0.12, 0.1);
        const bloom = new K.Mesh(new K.Sphere(0.1, 6, 5), lamb(fl[2]));
        bloom.name = "v51-flower";
        place(root, bloom, fl[0] + k * 0.18, fl[1] + (k - 1) * 0.12, 0.24);
      }
    });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.2;
      if (Math.abs(a) < 0.45 || Math.abs(a - Math.PI * 2) < 0.45) continue;
      if (a > 0.85 && a < 1.45) continue;
      const rad = 25.5 + (i % 4) * 0.7;
      const f = Math.cos(a) * rad;
      const s = Math.sin(a) * rad;
      const y = heightFS(f, s);
      if (y == null || y < -0.15 * GROW || y > 1.8 * GROW) continue;
      const rock = new K.Mesh(new K.Sphere(0.38 + (i % 3) * 0.14, 5, 4), lamb(i % 2 ? 0x8e877c : 0xb7aa96));
      rock.scale.set(1.25, 0.55, 0.95);
      rock.castShadow = true;
      rock.name = "v51-rock";
      place(root, rock, f, s, 0.12);
    }
  }
  function dressPines(K, root) {
    const trunks = [];
    const tops = [];
    const used = [];
    const pads = [LAYOUT.map, LAYOUT.tunnel, LAYOUT.builder, LAYOUT.quiz, LAYOUT.table, LAYOUT.plot, LAYOUT.flag];
    const plant = (f, s, scale, seed) => {
      const y = heightFS(f, s);
      if (y == null) return;
      const h = y / GROW;
      if (h < 1.3 || h > 6.6) return;
      if (onMassifSlope(f, s) && h > 5.4) return;
      if (inMouth(f, s) || inRoomFS(f, s)) return;
      if (Math.abs(s) < 5.4 && f > cliffLine(s) - 0.4 && f < cliffLine(s) + 3.4) return;
      if (Math.abs(s) < 2.3 && f > 16) return;
      for (let i = 0; i < pads.length; i++) {
        if (Math.hypot(f - pads[i][0], s - pads[i][1]) < 3.3) return;
      }
      for (let i = 0; i < used.length; i++) {
        if (Math.hypot(f - used[i][0], s - used[i][1]) < 1.15) return;
      }
      used.push([f, s]);
      const p = spot(f, s);
      const trunkH = (0.7 + (seed % 5) * 0.08) * scale;
      const coneH = (1.35 + (seed % 3) * 0.12) * scale;
      trunks.push({ geo: new K.Cyl(0.07 * scale, 0.11 * scale, trunkH, 5), color: seed % 2 ? 0x5c4030 : 0x4a3428, x: p.wx, y: p.y + trunkH / 2, z: p.wz });
      tops.push({ geo: new K.Cone(0.52 * scale, coneH, 7), color: seed % 2 ? 0x1b4332 : 0x234e38, x: p.wx, y: p.y + trunkH + coneH * 0.32, z: p.wz });
      tops.push({ geo: new K.Cone(0.34 * scale, coneH * 0.62, 6), color: 0x163628, x: p.wx, y: p.y + trunkH + coneH * 0.72, z: p.wz });
    };
    for (let i = 0; i < 64; i++) {
      const ang = hsh(i * 2.3 + 0.4) * Math.PI * 2;
      const rad = 3.8 + hsh(i * 4.1) * 8.4;
      plant(Math.cos(ang) * rad, Math.sin(ang) * rad, 0.85 + hsh(i * 6.6) * 0.7, i + 1);
    }
    [-1, 1].forEach((side) => {
      for (let i = 0; i < 8; i++) {
        const s = side * (5.6 + i * 0.85);
        plant(2.4 + (i % 3) * 0.4, s, 1.05, 20 + i + side);
        plant(-1.6 - (i % 2) * 0.5, s * 0.92, 0.95, 40 + i);
        plant(5.2, s * 1.05, 0.9, 60 + i);
      }
    });
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + 0.3;
      const rad = 8.2 + (i % 3) * 1.15;
      plant(-1.2 + Math.cos(a) * rad, Math.sin(a) * rad * 0.72, 0.85 + (i % 2) * 0.2, 90 + i);
    }
    if (trunks.length) paintProps(K, root, "v51-pine-trunk", trunks);
    if (tops.length) paintProps(K, root, "v51-pine", tops);
    const rubble = [];
    for (let i = 0; i < 18; i++) {
      const s = -6.5 + (i / 17) * 13;
      if (Math.abs(s - CAVE.s) < 1.7) continue;
      const f = cliffLine(s) + 1.6 + hsh(i * 3.3) * 1.4;
      if (onMassifSlope(f, s)) continue;
      const y = heightFS(f, s);
      if (y == null || y / GROW < 1.8 || y / GROW > 8) continue;
      const p = spot(f, s);
      const rad = 0.28 + hsh(i * 8.1) * 0.34;
      rubble.push({ geo: new K.Sphere(rad, 7, 5), color: i % 2 ? 0xe4ddd2 : 0xcfc6b6, x: p.wx, y: p.y + rad * 0.35, z: p.wz });
    }
    if (rubble.length) paintProps(K, root, "v51-talus", rubble);
  }
  function bakeParts(K, parts) {
    const positions = [];
    const colors = [];
    const temps = [];
    parts.forEach((part) => {
      const mat = new K.Lambert({ color: 0xffffff });
      const mesh = new K.Mesh(part.geo, mat);
      temps.push(mat);
      mesh.position.set(part.x, part.y, part.z);
      if (part.rot) mesh.rotation.y = part.rot;
      if (part.rx) mesh.rotation.x = part.rx;
      if (part.rz) mesh.rotation.z = part.rz;
      mesh.updateWorldMatrix(true, false);
      const e = mesh.matrixWorld.elements;
      const p = mesh.geometry.attributes.position;
      const index = mesh.geometry.index;
      const count = index ? index.count : p.count;
      const col = new K.Color(part.color);
      for (let i = 0; i < count; i++) {
        const vi = index ? index.getX(i) : i;
        const x = p.getX(vi);
        const y = p.getY(vi);
        const z = p.getZ(vi);
        positions.push(
          e[0] * x + e[4] * y + e[8] * z + e[12],
          e[1] * x + e[5] * y + e[9] * z + e[13],
          e[2] * x + e[6] * y + e[10] * z + e[14]
        );
        colors.push(col.r, col.g, col.b);
      }
    });
    parts.forEach((part) => {
      if (part.geo && part.geo.dispose) part.geo.dispose();
    });
    temps.forEach((mat) => { if (mat.dispose) mat.dispose(); });
    if (!positions.length) return;
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(positions), 3));
    geo.setAttribute("color", new K.Attr(new Float32Array(colors), 3));
    geo.computeVertexNormals();
    const mesh = new K.Mesh(geo, new K.Lambert({ vertexColors: true }));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
  function paintProps(K, root, name, parts) {
    const mesh = bakeParts(K, parts);
    mesh.name = name;
    root.add(mesh);
    return mesh;
  }
  function propAt(f, s, dy) {
    const p = spot(f, s);
    return { x: p.wx, y: p.y + dy, z: p.wz, rot: lay.yaw };
  }
  function dressClearings(K, root) {
    const map = [];
    const mf = LAYOUT.table[0] + 5.8;
    const ms = LAYOUT.table[1];
    [[-1.3, -0.9], [1.3, -0.9], [-1.3, 0.9], [1.3, 0.9]].forEach((p) => {
      map.push(Object.assign({ geo: new K.Cyl(0.07, 0.08, 1.7, 6), color: 0x6d4c2f }, propAt(mf + p[0], ms + p[1], 0.85)));
    });
    map.push(Object.assign({ geo: new K.Box(3.1, 0.08, 2.2), color: 0xe6c36a }, propAt(mf, ms, 1.72)));
    map.push(Object.assign({ geo: new K.Box(1.3, 0.1, 0.42), color: 0x8d5a2b }, propAt(mf + 2.2, ms, 0.48)));
    [[-0.5, -0.16], [0.5, -0.16], [-0.5, 0.16], [0.5, 0.16]].forEach((leg) => {
      map.push(Object.assign({ geo: new K.Box(0.08, 0.42, 0.08), color: 0x6d4c2f }, propAt(mf + 2.2 + leg[0], ms + leg[1], 0.22)));
    });
    paintProps(K, root, "v51-map-set", map);

    const lights = [];
    const bulbs = [];
    const qf = LAYOUT.quiz[0];
    const qs = LAYOUT.quiz[1];
    [[-2.3, 0], [2.3, 0]].forEach((p) => {
      lights.push(Object.assign({ geo: new K.Cyl(0.05, 0.06, 2.3, 6), color: 0x455a64 }, propAt(qf + p[0] * 0.15, qs + p[1] + (p[0] < 0 ? -2.1 : 2.1), 1.15)));
    });
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const s = qs - 2.1 + t * 4.2;
      const sag = Math.sin(t * Math.PI) * 0.35;
      lights.push(Object.assign({ geo: new K.Box(0.04, 0.04, 0.72), color: 0x263238 }, propAt(qf, s, 2.15 - sag)));
      const bulb = propAt(qf, s, 2.0 - sag);
      const lamp = new K.Mesh(new K.Sphere(0.1, 8, 6), new K.Lambert({ color: 0xfff3c4, emissive: 0xffe082, emissiveIntensity: 0.9 }));
      lamp.position.set(bulb.x, bulb.y, bulb.z);
      lamp.name = "v51-bulb";
      root.add(lamp);
      bulbs.push(lamp);
    }
    paintProps(K, root, "v51-quiz-set", lights);
    void bulbs;

    const yard = [];
    const bf = LAYOUT.builder[0];
    const bs = LAYOUT.builder[1];
    [[0, 0, 0.32], [0.7, 0.15, 0.28], [0.3, 0.45, 0.7]].forEach((c) => {
      yard.push(Object.assign({ geo: new K.Box(0.55, 0.42, 0.48), color: c[2] > 0.5 ? 0x8d6e63 : 0xa1887f }, propAt(bf + 1.8 + c[0], bs - 1.5 + c[1], c[2])));
    });
    yard.push(Object.assign({ geo: new K.Cyl(0.08, 0.1, 2.4, 6), color: 0xf9a825 }, propAt(bf + 2.6, bs + 1.2, 1.2)));
    yard.push(Object.assign({ geo: new K.Box(1.6, 0.1, 0.12), color: 0xf9a825 }, propAt(bf + 1.9, bs + 1.2, 2.35)));
    yard.push(Object.assign({ geo: new K.Box(0.04, 0.7, 0.04), color: 0x455a64 }, propAt(bf + 1.2, bs + 1.2, 1.9)));
    yard.push(Object.assign({ geo: new K.Box(0.22, 0.16, 0.16), color: 0x546e7a }, propAt(bf + 1.2, bs + 1.2, 1.5)));
    paintProps(K, root, "v51-builder-set", yard);

    const mouth = [];
    [[1.6, -1.5, 0.45], [2.1, 1.3, 0.32], [3.2, -0.8, 0.55], [3.6, 1.6, 0.28]].forEach((r) => {
      mouth.push(Object.assign({ geo: new K.Sphere(r[2], 5, 4), color: 0x7a736c }, propAt(CAVE.f + r[0], CAVE.s + r[1], r[2] * 0.45)));
    });
    [[2.4, -1.8], [2.8, 1.7]].forEach((p) => {
      mouth.push(Object.assign({ geo: new K.Cyl(0.05, 0.06, 1.2, 6), color: 0x4e342e }, propAt(CAVE.f + p[0], CAVE.s + p[1], 0.6)));
      const at = propAt(CAVE.f + p[0], CAVE.s + p[1], 1.25);
      const lamp = new K.Mesh(new K.Sphere(0.12, 8, 6), new K.Lambert({ color: 0xffe082, emissive: 0xffb300, emissiveIntensity: 1 }));
      lamp.position.set(at.x, at.y, at.z);
      lamp.name = "v51-bulb";
      root.add(lamp);
    });
    paintProps(K, root, "v51-tunnel-set", mouth);
  }
  function dressMapTable(K, root, lamb) {
    const p = spot(LAYOUT.table[0], LAYOUT.table[1]);
    const table = new K.Group();
    table.name = "v51-map-table";
    table.position.set(p.wx, p.y, p.wz);
    table.rotation.y = lay.yaw;
    const top = new K.Mesh(new K.Box(6.5, 0.14, 4.35), lamb(0x8d5a2b));
    top.position.y = 0.96;
    top.castShadow = true;
    top.receiveShadow = true;
    table.add(top);
    [[-2.9, -1.85], [2.9, -1.85], [-2.9, 1.85], [2.9, 1.85]].forEach((leg) => {
      const post = new K.Mesh(new K.Box(0.16, 0.9, 0.16), lamb(0x6d4c2f));
      post.position.set(leg[0], 0.45, leg[1]);
      table.add(post);
    });
    const lip = new K.Mesh(new K.Box(6.15, 0.06, 4.05), lamb(0xf4efe4));
    lip.position.y = 1.05;
    table.add(lip);
    const map = new K.Mesh(new K.Plane(6, 4), new K.Lambert({ map: mapTexture(K), color: 0xffffff, side: 2 }));
    map.rotation.x = -Math.PI / 2;
    map.position.y = 1.1;
    map.name = "v51-map";
    map.userData.nofade = 1;
    table.add(map);
    root.add(table);
    mapMesh = map;
    mapAnchor = { x: p.wx, y: p.y + 1.1, z: p.wz };
  }
  function dressTunnel(K, root, lamb) {
    const p = spot(CAVE.f, CAVE.s);
    const cave = new K.Group();
    cave.position.set(p.wx, p.y, p.wz);
    cave.rotation.y = lay.yaw;
    cave.name = "v51-cave";
    const rock = lamb(0x7a736c);
    const rockDark = lamb(0x5e5852);
    for (let i = 0; i <= 9; i++) {
      const t = i / 9;
      const a = Math.PI * (1 - t);
      const jitter = 0.85 + hsh(i * 4.2) * 0.35;
      const stone = new K.Mesh(new K.Sphere(0.38 * jitter, 5, 4), i % 2 ? rock : rockDark);
      stone.scale.set(1.2, 0.9, 0.85);
      stone.position.set(Math.cos(a) * 1.72, 0.28 + Math.sin(a) * 1.62, 0.05);
      stone.castShadow = true;
      stone.name = "v51-arch";
      cave.add(stone);
    }
    [-1.55, 1.55].forEach((x, n) => {
      const jamb = new K.Mesh(new K.Box(0.55, 1.7, 0.7), n ? rockDark : rock);
      jamb.position.set(x, 0.85, 0.05);
      jamb.castShadow = true;
      cave.add(jamb);
    });
    const roof = new K.Mesh(new K.Box(4.1, 0.55, 3.6), lamb(0x6e675f));
    roof.position.set(0, 2.85, -1.15);
    roof.castShadow = true;
    cave.add(roof);
    const curtain = new K.Mesh(new K.Box(2.7, 2.2, 0.12), new K.Lambert({ color: 0x14110e, transparent: true, opacity: 0.92, depthWrite: false, side: 2 }));
    curtain.position.set(0, 1.15, 0.02);
    curtain.name = "v51-cave-dark";
    curtain.userData.nofade = 1;
    cave.add(curtain);
    const floor = new K.Mesh(new K.Box(3.2, 0.08, 6.8), lamb(0x6a635c));
    floor.position.set(0, 0.04, -3.1);
    floor.userData.nofade = 1;
    cave.add(floor);
    const roofIn = new K.Mesh(new K.Box(3.5, 0.28, 6.4), lamb(0x5e5852));
    roofIn.position.set(0, 3.55, -3.1);
    roofIn.userData.nofade = 1;
    cave.add(roofIn);
    const lanternSpots = [];
    [-1.2, -3.4].forEach((z) => {
      [-1.35, 1.35].forEach((x) => lanternSpots.push([x, z]));
    });
    if (K.Instanced && CA.camera && CA.camera.matrix) {
      const lm4 = new CA.camera.matrix.constructor();
      const postMesh = new K.Instanced(new K.Cyl(0.05, 0.06, 1.15, 6), lamb(0x4e342e), lanternSpots.length);
      const lampMesh = new K.Instanced(new K.Sphere(0.14, 8, 6), new K.Lambert({ color: 0xffe082, emissive: 0xffb300, emissiveIntensity: 1 }), lanternSpots.length);
      lampMesh.name = "v51-lantern";
      lanternSpots.forEach(([x, z], idx) => {
        lm4.makeTranslation(x, 1.35, z);
        postMesh.setMatrixAt(idx, lm4);
        lm4.makeTranslation(x, 1.95, z);
        lampMesh.setMatrixAt(idx, lm4);
      });
      postMesh.instanceMatrix.needsUpdate = true;
      lampMesh.instanceMatrix.needsUpdate = true;
      cave.add(postMesh);
      cave.add(lampMesh);
      const hCanvas = document.createElement("canvas");
      hCanvas.width = hCanvas.height = 64;
      const hg = hCanvas.getContext("2d");
      const hGrad = hg.createRadialGradient(32, 32, 2, 32, 32, 32);
      hGrad.addColorStop(0, "rgba(255,236,160,0.92)");
      hGrad.addColorStop(0.38, "rgba(255,185,68,0.48)");
      hGrad.addColorStop(0.75, "rgba(255,140,28,0.14)");
      hGrad.addColorStop(1, "rgba(255,120,20,0)");
      hg.fillStyle = hGrad;
      hg.fillRect(0, 0, 64, 64);
      const hTex = new K.CanvasTex(hCanvas);
      const haloSpots = lanternSpots.map(([x, z]) => [x, 1.95, z]);
      const hVerts = [];
      const hUvs = [];
      const hIdx = [];
      const hs = 0.28;
      haloSpots.forEach(([x, y, z], k) => {
        const o = k * 4;
        hVerts.push(x - hs, y - hs, z, x + hs, y - hs, z, x + hs, y + hs, z, x - hs, y + hs, z);
        hUvs.push(0, 0, 1, 0, 1, 1, 0, 1);
        hIdx.push(o, o + 1, o + 2, o, o + 2, o + 3);
      });
      const hGeo = new K.Geo();
      hGeo.setAttribute("position", new K.Attr(new Float32Array(hVerts), 3));
      hGeo.setAttribute("uv", new K.Attr(new Float32Array(hUvs), 2));
      hGeo.setIndex(hIdx);
      if (hGeo.computeBoundingSphere) hGeo.computeBoundingSphere();
      const hMat = new K.Basic({ map: hTex, transparent: true, opacity: 0.35, depthWrite: false, blending: 2, side: 2 });
      const haloMesh = new K.Mesh(hGeo, hMat);
      haloMesh.name = "v51-lantern-halo";
      haloMesh.renderOrder = 0;
      haloMesh.userData.packKeep = 1;
      cave.add(haloMesh);
    } else {
      lanternSpots.forEach(([x, z]) => {
        const post = new K.Mesh(new K.Cyl(0.05, 0.06, 1.15, 6), lamb(0x4e342e));
        post.position.set(x, 1.35, z);
        const lamp = new K.Mesh(new K.Sphere(0.14, 8, 6), new K.Lambert({ color: 0xffe082, emissive: 0xffb300, emissiveIntensity: 1 }));
        lamp.position.set(x, 1.95, z);
        lamp.name = "v51-lantern";
        cave.add(post); cave.add(lamp);
      });
    }
    const sign = new K.Mesh(new K.Plane(1.55, 0.72), new K.Lambert({ map: stackTex(K, ["History", "Time-Tunnel"]), color: 0xffffff, side: 2 }));
    sign.position.set(0.9, 1.08, -1.25);
    sign.rotation.y = Math.PI;
    sign.name = "v51-cave-sign";
    cave.add(sign);
    const walls = new K.Group();
    walls.name = "v51-room";
    function roomWall(w, h, d, x, y, z, name) {
      const wall = new K.Mesh(new K.Box(w, h, d), lamb(0x6a635c));
      wall.position.set(x, y, z);
      wall.name = name;
      wall.userData.nofade = 1;
      walls.add(wall);
      return wall;
    }
    const left = roomWall(0.26, 3.2, 6.4, -1.7, 1.6, -3.1, "v51-wall-left");
    const right = roomWall(0.26, 3.2, 6.4, 1.7, 1.6, -3.1, "v51-wall-right");
    const back = roomWall(3.7, 3.2, 0.26, 0, 1.6, -6.3, "v51-wall-back");
    cave.add(walls);
    root.add(cave);
    caveAnchor = { x: p.wx, y: p.y, z: p.wz, yaw: lay.yaw };
    caveWalls = { left: left, right: right, back: back };
    const names = ERAS.length ? ERAS : ["A new world"];
    names.forEach((era, i) => {
      const side = i % 2 ? 1 : -1;
      const row = Math.floor(i / 2);
      const plaque = new K.Mesh(new K.Plane(1.15, 0.36), new K.Lambert({ map: plaqueTex(K, era), color: 0xffffff }));
      plaque.position.set(side * 1.42, 1.55 - (row % 2) * 0.5, -1.1 - (row % 4) * 0.95);
      plaque.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      plaque.name = "v51-plaque";
      plaque.userData.era = era;
      cave.add(plaque);
      rooms.push({
        era: era,
        local: { x: side * 1.42, z: -1.1 - (row % 4) * 0.95 },
        x: p.wx,
        z: p.wz,
        group: walls,
        blocks: []
      });
    });
  }
  function dressRally(K, root, lamb) {
    const turtle = (CA.isl.L || []).find((j) => j.id === "turtle");
    const st = stations.find((s) => s.id === "rally");
    if (!turtle || !st || !bridgeWalk) return;
    const towardX = bridgeWalk.bx - turtle.cx;
    const towardZ = bridgeWalk.bz - turtle.cz;
    const span = Math.hypot(towardX, towardZ) || 1;
    const ux = towardX / span;
    const uz = towardZ / span;
    const px = -uz;
    const pz = ux;
    const at = (u, v) => ({ x: turtle.cx + ux * u + px * v, z: turtle.cz + uz * u + pz * v });
    const gy = (u, v) => {
      const p = at(u, v);
      const y = turtleGround(turtle, p.x, p.z);
      return y == null ? 0.8 : y;
    };
    const parts = [];
    const push = (geo, color, u, v, dy, rot, rx, rz) => {
      const p = at(u, v);
      parts.push({ geo: geo, color: color, x: p.x, y: gy(u, v) + dy, z: p.z, rot: rot, rx: rx, rz: rz });
    };
    const samples = 28;
    const loop = (a) => ({ u: -2.4 + Math.cos(a) * 7.4, v: Math.sin(a) * 5.5 });
    const outside = (a, extra) => {
      const p = loop(a);
      const cu = p.u + 2.4;
      const cv = p.v;
      const d = Math.hypot(cu, cv) || 1;
      return { u: p.u + (cu / d) * extra, v: p.v + (cv / d) * extra };
    };
    const ribbonN = 96;
    const halfW = 3.15;
    const roadPos = [];
    const roadCol = [];
    const roadIdx = [];
    const asphalt = [0.15, 0.15, 0.16];
    const white = [0.95, 0.95, 0.96];
    const yellow = [0.93, 0.78, 0.16];
    const across = [-halfW, -halfW + 0.18, -halfW + 0.36, -0.2, -0.07, 0.07, 0.2, halfW - 0.36, halfW - 0.18, halfW];
    for (let i = 0; i <= ribbonN; i++) {
      const a = (i / ribbonN) * Math.PI * 2;
      const p = loop(a);
      const ahead = loop(a + 0.04);
      const du = ahead.u - p.u;
      const dv = ahead.v - p.v;
      const seg = Math.hypot(du, dv) || 1;
      const su = -dv / seg;
      const sv = du / seg;
      const y = gy(p.u, p.v) + 0.2;
      const dash = Math.floor(i / 4) % 2 === 0;
      across.forEach((side, k) => {
        const w = at(p.u + su * side, p.v + sv * side);
        roadPos.push(w.x, y, w.z);
        const center = k === 4 || k === 5;
        const edge = k < 2 || k > 7;
        const col = center ? (dash ? yellow : asphalt) : edge ? white : asphalt;
        roadCol.push(col[0], col[1], col[2]);
      });
    }
    const spanV = across.length;
    for (let i = 0; i < ribbonN; i++) {
      for (let k = 0; k < spanV - 1; k++) {
        const a = i * spanV + k;
        const b = a + spanV;
        roadIdx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const roadGeo = new K.Geo();
    roadGeo.setAttribute("position", new K.Attr(new Float32Array(roadPos), 3));
    roadGeo.setAttribute("color", new K.Attr(new Float32Array(roadCol), 3));
    roadGeo.setIndex(roadIdx);
    roadGeo.computeVertexNormals();
    const roadMat = new K.Lambert({ vertexColors: true, side: 2 });
    const road = new K.Mesh(roadGeo, roadMat);
    road.name = "v51-rally-road";
    road.receiveShadow = true;
    root.add(road);
    for (let i = 0; i < samples; i += 4) {
      const a = (i / samples) * Math.PI * 2;
      const p = loop(a);
      const ahead = loop(a + 0.08);
      const du = ahead.u - p.u;
      const dv = ahead.v - p.v;
      const seg = Math.hypot(du, dv) || 1;
      const rail = { u: p.u + (-dv / seg) * 3.05, v: p.v + (du / seg) * 3.05 };
      push(new K.Cyl(0.07, 0.08, 0.9, 6), 0xb0bec5, rail.u, rail.v, 0.55, 0);
    }
    const start = loop(0);
    const next = loop(0.2);
    const w0 = at(start.u, start.v);
    const w1 = at(next.u, next.v);
    const carHead = Math.atan2(w1.x - w0.x, w1.z - w0.z);
    const fx = Math.sin(carHead);
    const fz = Math.cos(carHead);
    const rx = fz;
    const rz = -fx;
    const carAt = (forward, right) => {
      const wx = w0.x + fx * forward + rx * right;
      const wz = w0.z + fz * forward + rz * right;
      const u = (wx - turtle.cx) * ux + (wz - turtle.cz) * uz;
      const v = (wx - turtle.cx) * px + (wz - turtle.cz) * pz;
      return { u: u, v: v };
    };
    const bodyGeo = new K.Sphere(1, 16, 12);
    bodyGeo.scale(0.7, 0.28, 1.55);
    const body = carAt(0.15, 0);
    push(bodyGeo, 0xc62828, body.u, body.v, 0.58, carHead);
    const hoodGeo = new K.Sphere(1, 14, 10);
    hoodGeo.scale(0.62, 0.2, 0.7);
    const hood = carAt(1.15, 0);
    push(hoodGeo, 0xb71c1c, hood.u, hood.v, 0.62, carHead);
    const cabinGeo = new K.Sphere(1, 14, 10);
    cabinGeo.scale(0.62, 0.38, 0.62);
    const cabin = carAt(-0.25, 0);
    push(cabinGeo, 0xe53935, cabin.u, cabin.v, 0.95, carHead);
    const glassGeo = new K.Sphere(1, 12, 8);
    glassGeo.scale(0.55, 0.28, 0.48);
    const glass = carAt(0.15, 0);
    push(glassGeo, 0x90caf9, glass.u, glass.v, 1.05, carHead);
    [-0.42, 0.42].forEach((side) => {
      const lampGeo = new K.Sphere(0.13, 8, 6);
      const lamp = carAt(1.35, side);
      push(lampGeo, 0xfff59d, lamp.u, lamp.v, 0.58, carHead);
    });
    [[0.85, -0.78], [0.85, 0.78], [-0.55, -0.78], [-0.55, 0.78]].forEach((wheel) => {
      const p = carAt(wheel[0], wheel[1]);
      push(new K.Cyl(0.32, 0.32, 0.2, 12), 0x212121, p.u, p.v, 0.32, carHead, 0, Math.PI / 2);
      push(new K.Cyl(0.16, 0.16, 0.24, 8), 0xeceff1, p.u, p.v, 0.32, carHead, 0, Math.PI / 2);
    });
    const archBase = loop(2.45);
    const archNext = loop(2.62);
    const adu = archNext.u - archBase.u;
    const adv = archNext.v - archBase.v;
    const aseg = Math.hypot(adu, adv) || 1;
    const asu = -adv / aseg;
    const asv = adu / aseg;
    const acrossX = ux * asu + px * asv;
    const acrossZ = uz * asu + pz * asv;
    const archYaw = Math.atan2(-acrossZ, acrossX);
    push(new K.Box(0.28, 2.3, 0.28), 0xf5f5f5, archBase.u + asu * 1.9, archBase.v + asv * 1.9, 1.3, archYaw);
    push(new K.Box(0.28, 2.3, 0.28), 0xf5f5f5, archBase.u - asu * 1.9, archBase.v - asv * 1.9, 1.3, archYaw);
    push(new K.Box(3.8, 0.32, 0.32), 0xffc83d, archBase.u, archBase.v, 2.5, archYaw);
    const pump = outside(1.15, 7.6);
    const pumpParts = [];
    const pushPump = (geo, color, u, v, dy, rot) => {
      const p = at(u, v);
      pumpParts.push({ geo: geo, color: color, x: p.x, y: gy(u, v) + dy, z: p.z, rot: rot || 0 });
    };
    pushPump(new K.Box(2.1, 1.25, 1.7), 0xeceff1, pump.u, pump.v, 0.72, 0);
    pushPump(new K.Box(2.4, 0.14, 2.0), 0xc62828, pump.u, pump.v, 1.42, 0);
    pushPump(new K.Box(0.85, 0.62, 0.08), 0x81d4fa, pump.u - 0.55, pump.v, 0.86, 0);
    pushPump(new K.Box(0.7, 0.26, 0.06), 0xc62828, pump.u - 0.55, pump.v, 1.28, 0);
    paintProps(K, root, "v51-pump", pumpParts);
    const diner = loop(3.4);
    push(new K.Box(3.4, 1.7, 2.4), 0xffcc80, diner.u, diner.v - 4.4, 0.95, 0);
    push(new K.Box(3.6, 0.2, 2.7), 0x6d4c41, diner.u, diner.v - 4.4, 1.85, 0);
    push(new K.Box(1.1, 1.2, 0.08), 0x81d4fa, diner.u - 0.6, diner.v - 3.3, 1.15, 0);
    RACE_STAGES.forEach((bill) => {
      const spotA = outside(bill.a, 7.4);
      push(new K.Cyl(0.08, 0.09, 2.2, 5), 0x6d4c41, spotA.u, spotA.v, 1.1, 0);
    });
    [2.2, 2.9, 3.7, 4.5].forEach((a) => {
      const p = loop(a);
      const cu = p.u + 2.4;
      const cv = p.v;
      const d = Math.hypot(cu, cv) || 1;
      const tree = { u: p.u + (cu / d) * 3.4, v: p.v + (cv / d) * 3.4 };
      push(new K.Cyl(0.16, 0.2, 1.5, 6), 0x6d4c2f, tree.u, tree.v, 0.75, 0);
      push(new K.Sphere(0.85, 6, 5), 0x2e7d32, tree.u, tree.v, 1.7, 0);
    });
    paintProps(K, root, "v51-rally-set", parts);
    const flagCols = [0xe53935, 0xffc83d, 0x1e88e5, 0x43a047];
    const flagAngles = [];
    for (let fi = 0; fi < 12; fi++) flagAngles.push(0.58 + (fi / 12) * Math.PI * 2);
    const flagMeta = [];
    if (K.Instanced && K.Plane) {
      const fGeo = new K.Plane(0.95, 0.52);
      fGeo.translate(0.475, 0, 0);
      const fMat = new K.Lambert({ color: 0xffffff, side: 2 });
      const fMesh = new K.Instanced(fGeo, fMat, flagAngles.length);
      fMesh.name = "v51-rally-flags";
      fMesh.visible = false;
      const poleParts = [];
      const fm4 = new CA.camera.matrix.constructor();
      const fCol = new K.Color();
      flagAngles.forEach((fa, fi) => {
        const sp = outside(fa, 6.2);
        const wp = at(sp.u, sp.v);
        const wy = gy(sp.u, sp.v);
        poleParts.push({ geo: new K.Cyl(0.05, 0.06, 2.35, 5), color: 0xeceff1, x: wp.x, y: wy + 1.18, z: wp.z, rot: 0 });
        const baseYaw = Math.atan2(turtle.cx - wp.x, turtle.cz - wp.z) + Math.PI * 0.5;
        flagMeta.push({ x: wp.x, y: wy + 2.08, z: wp.z, yaw: baseYaw, phase: fi * 0.9 });
        fm4.makeRotationY(baseYaw);
        fm4.setPosition(wp.x, wy + 2.08, wp.z);
        fMesh.setMatrixAt(fi, fm4);
        fCol.setHex(flagCols[fi % flagCols.length]);
        if (fMesh.setColorAt) fMesh.setColorAt(fi, fCol);
      });
      fMesh.instanceMatrix.needsUpdate = true;
      if (fMesh.instanceColor) fMesh.instanceColor.needsUpdate = true;
      fMesh.userData.flagMeta = flagMeta;
      root.add(fMesh);
      paintProps(K, root, "v51-rally-flags", poleParts);
    }
    const boardSpot = outside(0.55, 7.2);
    const boardAt = at(boardSpot.u, boardSpot.v);
    const board = new K.Mesh(new K.Box(1.8, 1.05, 0.08), new K.Lambert({ map: routeTex(K), color: 0xffffff }));
    board.position.set(boardAt.x, gy(boardSpot.u, boardSpot.v) + 1.7, boardAt.z);
    board.rotation.y = Math.atan2(turtle.cx - boardAt.x, turtle.cz - boardAt.z);
    root.add(board);
    RACE_STAGES.forEach((bill) => {
      const spotA = outside(bill.a, 7.4);
      const p = at(spotA.u, spotA.v);
      const sign = new K.Mesh(new K.Plane(1.7, 1.05), new K.Lambert({ map: stackTex(K, [bill.name, bill.where]), color: 0xffffff, side: 2 }));
      sign.position.set(p.x, gy(spotA.u, spotA.v) + 2.15, p.z);
      sign.rotation.y = Math.atan2(turtle.cx - p.x, turtle.cz - p.z);
      sign.name = "v51-rally-sign";
      root.add(sign);
    });
    const pad = at(start.u, start.v);
    const padY = gy(start.u, start.v);
    st.wx = pad.x;
    st.wz = pad.z;
    st.x = pad.x - host.x;
    st.z = pad.z - host.z;
    const ring = new K.Mesh(new K.Torus(1.15, 0.08, 8, 24), new K.Lambert({ color: 0xffc83d, emissive: 0xffb300, emissiveIntensity: 0.65 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(pad.x, padY + 0.2, pad.z);
    ring.name = "v51-ring";
    ring.userData.nofade = 1;
    root.add(ring);
    st.ring = ring;
    const label = new K.Sprite(new K.SpriteMat({ map: labelTex(K, st.name), transparent: true, depthWrite: false }));
    label.scale.set(3.4, 0.86, 1);
    label.position.set(pad.x, padY + 2.5, pad.z);
    label.name = "v51-label";
    root.add(label);
    const path = [];
    const door = at(8.6, 0);
    path.push(door);
    path.push(at(start.u + 1.2, start.v));
    path.push(pad);
    const loopPts = [];
    for (let i = 0; i < samples; i++) {
      const p = loop((i / samples) * Math.PI * 2);
      loopPts.push(at(p.u, p.v));
    }
    const courseN = 96;
    const course = [];
    for (let i = 0; i < courseN; i++) {
      const a = (i / courseN) * Math.PI * 2;
      const p = loop(a);
      const ahead = loop(a + 0.05);
      const w = at(p.u, p.v);
      const wn = at(ahead.u, ahead.v);
      course.push({ x: w.x, y: gy(p.u, p.v), z: w.z, hx: wn.x - w.x, hz: wn.z - w.z });
    }
    const checks = RACE_STAGES.map((stage) => {
      const p = loop(stage.a);
      const w = at(p.u, p.v);
      return { u: stage.a / (Math.PI * 2), name: stage.name, where: stage.where, x: w.x, y: gy(p.u, p.v), z: w.z, hit: false };
    });
    const carWorld = at(body.u, body.v);
    const camLocal = { u: 0.2, v: 2.4 };
    const lookLocal = { u: 7.4, v: 1.5 };
    const camBack = at(camLocal.u, camLocal.v);
    const lookAt = at(lookLocal.u, lookLocal.v);
    CA.scene.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      const keep = o.name === "v51-rally-set" || o.name === "v51-rally-road" || o.name === "v51-rally-flags" || o.name === "v51-ring" || o.name === "v51-rally-sign" || o.name === "v51-label" || o.name === "v51-terrain";
      if (keep) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const rad = (o.geometry.boundingSphere.radius || 0) * Math.max(o.scale.x || 1, o.scale.y || 1, o.scale.z || 1);
      if (rad > 7) return;
      o.updateWorldMatrix(true, false);
      const e = o.matrixWorld.elements;
      const dx = e[12] - camBack.x;
      const dz = e[14] - camBack.z;
      const along = dx * fx + dz * fz;
      const side = dx * rx + dz * rz;
      if (along > -1 && along < 16 && Math.abs(side) < 2.6 && e[13] > 0.3 && e[13] < 9) o.visible = false;
    });
    rallyPad = {
      x: pad.x, y: padY, z: pad.z, heading: carHead, path: path, loop: loopPts, turtle: turtle,
      course: course, checks: checks,
      car: { x: carWorld.x, y: gy(body.u, body.v) + 0.7, z: carWorld.z, heading: carHead },
      view: { x: camBack.x, y: gy(camLocal.u, camLocal.v) + 1.45, z: camBack.z },
      look: { x: lookAt.x, y: gy(lookLocal.u, lookLocal.v) + 0.85, z: lookAt.z }
    };
    root.userData.rally = rallyPad;
  }
  let race = null;
  const raceKeys = {};
  const poseScratch = { x: 0, y: 0, z: 0, heading: 0 };
  let raceMatScratch = null;
  function coursePose(u, lat, dest, extraLat) {
    const samples = (race && race.course) ? race.course : rallyPad.course;
    const n = samples.length;
    const wrapped = ((u % 1) + 1) % 1;
    const f = wrapped * n;
    const i = Math.floor(f) % n;
    const j = (i + 1) % n;
    const t = f - Math.floor(f);
    const a = samples[i];
    const b = samples[j];
    let hx = a.hx;
    let hz = a.hz;
    const hl = Math.hypot(hx, hz) || 1;
    hx /= hl;
    hz /= hl;
    const rx = hz;
    const rz = -hx;
    const wide = (race && race.halfW) ? race.halfW : 2.3;
    const out = dest || poseScratch;
    const latWorld = lat * wide + (extraLat || 0);
    out.x = a.x + (b.x - a.x) * t + rx * latWorld;
    out.y = a.y + (b.y - a.y) * t;
    out.z = a.z + (b.z - a.z) * t + rz * latWorld;
    out.heading = Math.atan2(hx, hz);
    return out;
  }
  function raceCar(K, color, cabin, kind, opts) {
    if (window.CAV82Cars && window.THREE) {
      const car = window.CAV82Cars.buildRallyCar(window.THREE, color, cabin, kind || "rival", opts || {});
      car.name = "v51-race-car";
      car.scale.setScalar(kind === "traffic" ? 1.15 : 1.45);
      return car;
    }
    const body = new K.Sphere(1, 10, 8);
    body.scale(0.58, 0.24, 1.25);
    const top = new K.Sphere(1, 8, 6);
    top.scale(0.48, 0.28, 0.5);
    const glass = new K.Sphere(1, 8, 6);
    glass.scale(0.4, 0.18, 0.36);
    return bakeParts(K, [
      { geo: body, color: color, x: 0, y: 0.48, z: 0 },
      { geo: top, color: cabin, x: -0.15, y: 0.78, z: 0 },
      { geo: glass, color: 0xb3e5fc, x: 0.18, y: 0.84, z: 0 }
    ]);
  }
  function parkCar(mesh, pose, pitch) {
    mesh.position.set(pose.x, pose.y + 0.22, pose.z);
    if (pitch) {
      mesh.rotation.order = "YXZ";
      mesh.rotation.x = pitch;
    } else if (mesh.rotation.x) {
      mesh.rotation.x = 0;
    }
    mesh.rotation.y = pose.heading;
  }
  function ensureRaceHud() {
    if (ui.race) return ui.race;
    ui.race = document.createElement("div");
    ui.race.id = "v51-race";
    ui.race.innerHTML =
      '<div class="r-top hud">' +
        '<div class="r-pill r-pos"><span id="v51-pos">1ST</span><small>/ 4</small></div>' +
        '<div class="r-pill r-center">' +
          '<div class="r-timer-row"><span id="v51-time">32.0s</span><span id="v51-checks">CHK 0/4</span></div>' +
          '<div class="r-route" id="v51-route"><div class="r-route-fill" id="v51-route-fill"></div><span class="r-pin" data-p="0"></span><span class="r-pin" data-p="1"></span><span class="r-pin" data-p="2"></span><span class="r-pin" data-p="3"></span><span class="r-car-dot" id="v51-car-dot"></span></div>' +
        '</div>' +
      '</div>' +
      '<div id="v51-toast"></div>' +
      '<div id="v51-countdown"></div>' +
      '<canvas id="v51-minimap" width="136" height="96"></canvas>' +
      '<div class="r-dash">' +
        '<div class="r-tach"><svg viewBox="0 0 80 48"><path d="M8 42 A32 32 0 0 1 72 42" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="7" stroke-linecap="round"/><path id="v51-tach-arc" d="M8 42 A32 32 0 0 1 72 42" fill="none" stroke="#00e5ff" stroke-width="7" stroke-linecap="round" stroke-dasharray="101" stroke-dashoffset="101"/></svg></div>' +
        '<div><div id="v51-speed">0</div><div class="r-mph-lbl">MPH</div></div>' +
        '<div class="r-nitro-wrap"><div class="r-nitro-lbl"><span>NITRO<i id="v51-drift-pip"></i></span><span id="v51-nitro-pct">100%</span></div><div class="r-nitro-bar"><div id="v51-nitro-fill"></div></div></div>' +
      '</div>' +
      '<div id="v51-lines"><i></i><i></i><i></i></div>' +
      '<div class="pad">' +
        '<div class="pad-l"><button type="button" data-k="left" aria-label="Steer Left">◀</button><button type="button" data-k="right" aria-label="Steer Right">▶</button></div>' +
        '<div class="pad-r"><button type="button" class="brk" data-k="back">BRK</button><button type="button" class="boost" data-k="boost">NITRO</button><button type="button" class="gas" data-k="gas">GAS</button></div>' +
      '</div>';
    ui.race.addEventListener("pointerdown", (e) => e.stopPropagation());
    document.body.appendChild(ui.race);
    ui.race.querySelectorAll("button").forEach((btn) => {
      const hold = (on) => {
        if (!race) return;
        race.touch[btn.dataset.k] = on;
      };
      btn.addEventListener("pointerdown", (e) => { e.preventDefault(); hold(true); });
      btn.addEventListener("pointerup", () => hold(false));
      btn.addEventListener("pointerleave", () => hold(false));
      btn.addEventListener("pointercancel", () => hold(false));
      btn.addEventListener("lostpointercapture", () => hold(false));
    });
    return ui.race;
  }
  function hideRaceHud() {
    document.body.classList.remove("v51-racing");
    if (!ui.race) return;
    ui.race.style.display = "none";
    ["#v51-time", "#v51-speed", "#v51-toast", "#v51-checks", "#v51-countdown"].forEach((sel) => {
      const node = ui.race.querySelector(sel);
      if (node) node.textContent = "";
    });
    const lines = ui.race.querySelector("#v51-lines");
    if (lines) lines.style.opacity = "0";
  }
  function raceLive() {
    return !!(race && !race.over);
  }
  function computeMapBounds(samples) {
    if (!samples || !samples.length) return null;
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      if (s.x < minX) minX = s.x;
      if (s.x > maxX) maxX = s.x;
      if (s.z < minZ) minZ = s.z;
      if (s.z > maxZ) maxZ = s.z;
    }
    const pad = 12;
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const scale = Math.min((136 - pad * 2) / spanX, (96 - pad * 2) / spanZ);
    return {
      cx: (minX + maxX) * 0.5,
      cz: (minZ + maxZ) * 0.5,
      scale: scale,
    };
  }
  let raceAudioCtx = null;
  function raceBurst(label, tone) {
    try {
      if (window.CACore && typeof window.CACore.rewardBurst === "function") {
        window.CACore.rewardBurst(label, { tone: tone || "boost" });
      }
    } catch (e) { _warnOnce("v51:race-burst", e); }
  }
  function raceIsMuted() {
    if (typeof window !== "undefined" && window.CACore && typeof window.CACore.isMuted === "function" && window.CACore.isMuted()) return true;
    if (typeof window !== "undefined" && window.CASfx && typeof window.CASfx.muted === "function" && window.CASfx.muted()) return true;
    const s = typeof state === "function" ? state() : null;
    if (s && s.sound === false) return true;
    return false;
  }
  function raceSfx(kind) {
    try {
      if (new URLSearchParams(location.search).get("quiet") === "1") return;
      if (raceIsMuted()) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!raceAudioCtx) raceAudioCtx = new AC();
      if (raceAudioCtx.state === "suspended") return;
      const osc = raceAudioCtx.createOscillator();
      const gain = raceAudioCtx.createGain();
      const now = raceAudioCtx.currentTime;
      const map = {
        boost: ["sawtooth", 240, 620, 0.16, 0.05],
        jump: ["triangle", 260, 740, 0.22, 0.06],
        land: ["sine", 140, 62, 0.14, 0.07],
        check: ["sine", 520, 880, 0.18, 0.06],
        bonk: ["square", 150, 70, 0.14, 0.05],
      };
      const cfg = map[kind] || map.check;
      osc.type = cfg[0];
      osc.frequency.setValueAtTime(cfg[1], now);
      osc.frequency.exponentialRampToValueAtTime(cfg[2], now + cfg[3]);
      gain.gain.setValueAtTime(cfg[4], now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + cfg[3]);
      osc.connect(gain);
      gain.connect(raceAudioCtx.destination);
      osc.start(now);
      osc.stop(now + cfg[3] + 0.02);
    } catch (e) { _warnOnce("v51:race-sfx", e); }
  }
  function paintMinimap(canvas) {
    if (!canvas || !race || !race.course || !race.mapBounds) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    const b = race.mapBounds;
    const pts = race.course;
    const n = pts.length;
    const sx = (x) => W * 0.5 + (x - b.cx) * b.scale;
    const sy = (z) => H * 0.5 + (z - b.cz) * b.scale;

    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    // Fork branch preview
    if (race.fork) {
      const f = race.fork;
      const i0 = Math.floor(f.u0 * n);
      const i1 = Math.floor(f.u1 * n);
      ctx.beginPath();
      for (let i = i0; i <= i1; i++) {
        const pt = pts[i % n];
        const t = (i - i0) / Math.max(1, i1 - i0);
        const ease = Math.sin(t * Math.PI);
        const hl = Math.hypot(pt.hx, pt.hz) || 1;
        const rx = pt.hz / hl, rz = -pt.hx / hl;
        const x = sx(pt.x + rx * f.side * f.offset * ease);
        const y = sy(pt.z + rz * f.side * f.offset * ease);
        if (i === i0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      const fLbl = (f.side > 0 ? f.labelR : f.labelL) || "";
      ctx.strokeStyle = fLbl === "JUMP" ? "rgba(255,213,79,0.78)" : fLbl === "EXPRESS" ? "rgba(232,121,249,0.78)" : "rgba(0,229,255,0.78)";
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    // Outer track ribbon
    ctx.beginPath();
    for (let i = 0; i <= n; i += 2) {
      const pt = pts[i % n];
      const x = sx(pt.x), y = sy(pt.z);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = race.accent || "#00e5ff";
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Checkpoints
    race.checks.forEach((chk) => {
      const pt = pts[Math.floor(((chk.u || 0) % 1) * n) % n];
      if (!pt) return;
      ctx.beginPath();
      ctx.arc(sx(pt.x), sy(pt.z), 3, 0, Math.PI * 2);
      ctx.fillStyle = chk.hit ? "#ffd54f" : "#94a3b8";
      ctx.fill();
    });

    // Rivals
    const rivalCols = ["#3b82f6", "#22c55e", "#facc15"];
    race.cars.slice(1).forEach((car, ci) => {
      const pt = pts[Math.floor(((car.u || 0) % 1) * n) % n];
      if (!pt) return;
      ctx.beginPath();
      ctx.arc(sx(pt.x), sy(pt.z), 2.8, 0, Math.PI * 2);
      ctx.fillStyle = rivalCols[ci % rivalCols.length];
      ctx.fill();
    });

    // Player glowing dot
    const pPt = race.pose || pts[0];
    ctx.beginPath();
    ctx.arc(sx(pPt.x), sy(pPt.z), 5.2, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,61,61,0.35)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(sx(pPt.x), sy(pPt.z), 3.4, 0, Math.PI * 2);
    ctx.fillStyle = "#ff3d3d";
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  function paintRaceHud() {
    if (!raceLive()) {
      hideRaceHud();
      return;
    }
    const hud = ensureRaceHud();
    document.body.classList.add("v51-racing");
    ensureRallyVisible(true);
    hud.style.display = "";
    const lines = hud.querySelector("#v51-lines");
    if (lines) lines.style.opacity = String(Math.max(0, Math.min(1, race.lines)));
    const clean = race.checks.filter((c) => c.hit).length;
    const player = race.cars[0];
    const progress = (car, lap) => (lap || 0) + car.u;
    const playerP = progress(player, race.lap);
    const ahead = race.cars.filter((car, i) => i > 0 && progress(car, car.lap) > playerP).length;
    const place = Math.min(4, ahead + 1);
    const ordinals = ["1ST", "2ND", "3RD", "4TH"];
    const hc = race._hudCache || (race._hudCache = {});
    const posStr = ordinals[place - 1];
    if (hc.pos !== posStr) {
      hc.pos = posStr;
      const posNode = hud.querySelector("#v51-pos");
      if (posNode) posNode.textContent = posStr;
    }
    const timeStr = Math.max(0, race.time).toFixed(1) + "s";
    const timeLow = race.time < 10;
    if (hc.time !== timeStr || hc.timeLow !== timeLow) {
      hc.time = timeStr; hc.timeLow = timeLow;
      const timeNode = hud.querySelector("#v51-time");
      if (timeNode) {
        timeNode.textContent = timeStr;
        timeNode.classList.toggle("low", timeLow);
      }
    }
    const mph = Math.round(race.speed * 120);
    if (hc.mph !== mph) {
      hc.mph = mph;
      const speedNode = hud.querySelector("#v51-speed");
      if (speedNode) {
        speedNode.textContent = String(mph);
        speedNode.style.color = mph >= 135 ? "#ffd54a" : "#ffffff";
        speedNode.style.textShadow = mph >= 135 ? "0 0 12px rgba(255,213,74,0.85)" : "none";
      }
    }
    const ratio = Math.max(0, Math.min(1, race.speed / 1.85));
    const dashOff = Math.round(101 * (1 - ratio));
    const arcCol = ratio > 0.78 ? "#ffd54f" : "#00e5ff";
    if (hc.dashOff !== dashOff || hc.arcCol !== arcCol) {
      hc.dashOff = dashOff; hc.arcCol = arcCol;
      const arcNode = hud.querySelector("#v51-tach-arc");
      if (arcNode) {
        arcNode.setAttribute("stroke-dashoffset", String(dashOff));
        arcNode.setAttribute("stroke", arcCol);
      }
    }
    const nitroPct = Math.max(0, Math.min(100, Math.round((race.nitro / 1.2) * 100)));
    if (hc.nitroPct !== nitroPct) {
      hc.nitroPct = nitroPct;
      const nitroFill = hud.querySelector("#v51-nitro-fill");
      const nitroLbl = hud.querySelector("#v51-nitro-pct");
      if (nitroFill) nitroFill.style.width = nitroPct + "%";
      if (nitroLbl) nitroLbl.textContent = nitroPct + "%";
    }
    const dPip = hud.querySelector("#v51-drift-pip");
    if (dPip) {
      dPip.classList.toggle("t1", race.driftTier === 1);
      dPip.classList.toggle("t2", race.driftTier >= 2);
    }
    const checkNode = hud.querySelector("#v51-checks");
    if (checkNode) checkNode.textContent = "CHK " + clean + "/" + race.checks.length;
    const fillNode = hud.querySelector("#v51-route-fill");
    const dotNode = hud.querySelector("#v51-car-dot");
    const pct = Math.max(0, Math.min(100, (player.u || 0) * 100));
    if (fillNode) fillNode.style.width = pct + "%";
    if (dotNode) dotNode.style.left = pct + "%";
    race.checks.forEach((chk, ci) => {
      const pin = hud.querySelector('.r-pin[data-p="' + ci + '"]');
      if (pin) {
        pin.style.left = Math.round(((chk.u || 0) % 1) * 100) + "%";
        pin.classList.toggle("hit", !!chk.hit);
      }
    });
    const toastNode = hud.querySelector("#v51-toast");
    if (toastNode) {
      const showToast = (race.toastTimer || 0) > 0 && race.banner;
      toastNode.textContent = race.banner || "";
      toastNode.classList.toggle("show", !!showToast);
    }
    const cdNode = hud.querySelector("#v51-countdown");
    if (cdNode) {
      const age = race.elapsed || 0;
      if (age < 0.7) { cdNode.textContent = "3"; cdNode.classList.add("show"); }
      else if (age < 1.35) { cdNode.textContent = "2"; cdNode.classList.add("show"); }
      else if (age < 2.0) { cdNode.textContent = "1"; cdNode.classList.add("show"); }
      else if (age < 2.65) { cdNode.textContent = "GO!"; cdNode.classList.add("show"); }
      else { cdNode.classList.remove("show"); }
    }
    paintMinimap(hud.querySelector("#v51-minimap"));
  }
  function disposeMesh(mesh) {
    if (!mesh) return;
    if (mesh.geometry && mesh.geometry.dispose) mesh.geometry.dispose();
    const mats = mesh.material ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) : [];
    mats.forEach((m) => {
      if (!m) return;
      if (m.map && m.map.dispose) m.map.dispose();
      if (m.dispose) m.dispose();
    });
  }
  function dropRaceGroup(group) {
    if (!group) return;
    group.traverse((o) => { if (o.isMesh) disposeMesh(o); });
    if (group.parent) group.parent.remove(group);
  }
  let rallyFovActive = false;
  let rallyVisActive = false;
  function restoreRaceFov(cam) {
    const c = cam || CA.camera;
    if (!c) return;
    const baseFov = (c.userData && c.userData.baseFov != null) ? c.userData.baseFov : 55;
    if (rallyFovActive || Math.abs((c.fov || baseFov) - baseFov) > 0.01) {
      c.fov = baseFov;
      if (c.updateProjectionMatrix) c.updateProjectionMatrix();
    }
    const _sh = c.userData && c.userData.__rallyShakeOffset;
    if (_sh && _sh.active && c.position) {
      c.position.x -= _sh.x; c.position.y -= _sh.y; c.position.z -= _sh.z;
      _sh.x = 0; _sh.y = 0; _sh.z = 0; _sh.active = false;
    }
    if (c.rotation) c.rotation.z = 0;
    rallyFovActive = false;
  }
  function clearRallyShake(cam) {
    const off = cam && cam.userData && cam.userData.__rallyShakeOffset;
    if (!off || !off.active) return;
    cam.position.x -= off.x;
    cam.position.y -= off.y;
    cam.position.z -= off.z;
    off.x = 0;
    off.y = 0;
    off.z = 0;
    off.active = false;
  }
  function ensureRallyVisible(on) {
    if (!CA.scene) return;
    if (on && window.__v82StandaloneRally) return;
    const showNames = ["v51-rally-road", "v51-rally-set", "v51-rally-flags", "v51-rally-sign", "v51-terrain", "v82-turtle-sand", "v82-turtle-lagoon"];
    const hideNames = ["v51-palm", "leaf", "v50-frond", "isle-terrain-turtle", "isle-statics-turtle", "v51-ring"];
    CA.scene.traverse((o) => {
      if (showNames.indexOf(o.name) >= 0) {
        if (on) {
          if (o.userData.v51raceVis === undefined) o.userData.v51raceVis = o.visible;
          o.visible = true;
        } else if (o.userData.v51raceVis !== undefined) {
          o.visible = o.userData.v51raceVis;
          delete o.userData.v51raceVis;
        }
      } else if (hideNames.indexOf(o.name) >= 0) {
        if (on) {
          if (o.userData.v51raceVis === undefined) o.userData.v51raceVis = o.visible;
          o.visible = false;
        } else if (o.userData.v51raceVis !== undefined) {
          o.visible = o.userData.v51raceVis;
          delete o.userData.v51raceVis;
        }
      }
    });
    rallyVisActive = !!on;
  }
  let selectedCourseId = "coast";
  function hideCourseSelect() {
    const el = document.getElementById("v51-course-select");
    if (el) el.remove();
  }
  function miniTrackSvg(cfg) {
    let d = "";
    for (let i = 0; i <= 48; i++) {
      const p = cfg.sample((i / 48) * Math.PI * 2);
      const sx = 64 + p.x * 0.24;
      const sy = 36 + p.z * 0.22;
      d += (i === 0 ? "M" : "L") + sx.toFixed(1) + "," + sy.toFixed(1) + " ";
    }
    return '<svg viewBox="0 0 128 72" width="100%" height="64"><path d="' + d + 'Z" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="7" stroke-linejoin="round"/><path d="' + d + 'Z" fill="none" stroke="' + cfg.accent + '" stroke-width="3" stroke-linejoin="round"/></svg>';
  }
  const GARAGE_BODY = [0xc62828, 0x1565c0, 0x16a34a, 0xf59e0b, 0x7c3aed, 0xe2e8f0];
  const GARAGE_STRIPE = [0xffffff, 0xffd54a, 0x00e5ff, 0x111827];
  const GARAGE_RIM = [0xdce5ee, 0xffd54a, 0x1e242b, 0x00e5ff];
  function hexCss(n) { return "#" + Number(n).toString(16).padStart(6, "0"); }
  function loadGarage() {
    try {
      const raw = JSON.parse(localStorage.getItem("ca_v82_garage_v1") || "{}");
      return {
        body: GARAGE_BODY.indexOf(raw.body) >= 0 ? raw.body : GARAGE_BODY[0],
        stripe: GARAGE_STRIPE.indexOf(raw.stripe) >= 0 ? raw.stripe : GARAGE_STRIPE[0],
        rim: GARAGE_RIM.indexOf(raw.rim) >= 0 ? raw.rim : GARAGE_RIM[1],
      };
    } catch (e) {
      return { body: GARAGE_BODY[0], stripe: GARAGE_STRIPE[0], rim: GARAGE_RIM[1] };
    }
  }
  function saveGarage(g) {
    try { localStorage.setItem("ca_v82_garage_v1", JSON.stringify(g)); } catch (e) { _warnOnce("v51:garage-save", e); }
  }
  function loadWeather() {
    try { return localStorage.getItem("ca_v82_weather_v1") === "1"; } catch (e) { return false; }
  }
  function saveWeather(on) {
    try { localStorage.setItem("ca_v82_weather_v1", on ? "1" : "0"); } catch (e) { _warnOnce("v51:weather-save", e); }
  }
  function loadGhost(cid) {
    try {
      const raw = JSON.parse(localStorage.getItem("ca_v82_ghost_" + cid) || "null");
      return raw && Array.isArray(raw.pts) && raw.pts.length >= 2 ? raw : null;
    } catch (e) { return null; }
  }
  function saveGhost(cid, finishSec, pts) {
    try {
      const prev = loadGhost(cid);
      if (prev && prev.time <= finishSec) return;
      const trimmed = pts.slice(0, 400);
      localStorage.setItem("ca_v82_ghost_" + cid, JSON.stringify({ time: +finishSec.toFixed(2), pts: trimmed }));
    } catch (e) { _warnOnce("v51:ghost-save", e); }
  }
  let garageState = loadGarage();
  let weatherOn = loadWeather();
  function showCourseSelect() {
    hideCourseSelect();
    const list = (window.CAV82Track && window.CAV82Track.RALLY_COURSES) || [];
    if (!list.length) return startRace();
    const wrap = document.createElement("div");
    wrap.id = "v51-course-select";
    wrap.innerHTML =
      '<div class="cs-box">' +
        '<div class="cs-head"><h2>Choose Your Course</h2><button type="button" id="v51-cs-weather" class="cs-weather' + (weatherOn ? ' on' : '') + '">' + (weatherOn ? 'WEATHER: ON' : 'CLEAR SKY') + '</button><button type="button" id="v51-cs-close">Close</button></div>' +
        '<div class="cs-grid">' +
          list.map((c) => (
            '<div class="cs-card' + (c.id === selectedCourseId ? ' sel' : '') + '" data-cid="' + c.id + '">' +
              '<span class="cs-tag" style="background:' + c.accent + '">' + c.tag + '</span>' +
              miniTrackSvg(c) +
              '<div class="cs-name">' + c.name + '</div>' +
              '<div class="cs-meta"><span>' + "★".repeat(c.diff) + "☆".repeat(3 - c.diff) + '</span><span>' + c.lapSec + '</span></div>' +
              '<button type="button" class="cs-go" data-cid="' + c.id + '">GO!</button>' +
            '</div>'
          )).join("") +
        '</div>' +
        '<div class="cs-garage">' +
          '<div class="cs-g-preview" id="v51-g-prev" style="background:' + hexCss(garageState.body) + '"><i style="background:' + hexCss(garageState.stripe) + '"></i><b style="background:' + hexCss(garageState.rim) + '"></b></div>' +
          '<div class="cs-g-group"><span class="cs-g-lbl">Paint</span>' + GARAGE_BODY.map((c) => '<button type="button" class="cs-sw' + (garageState.body === c ? ' sel' : '') + '" data-g="body" data-v="' + c + '" style="background:' + hexCss(c) + '"></button>').join("") + '</div>' +
          '<div class="cs-g-group"><span class="cs-g-lbl">Stripe</span>' + GARAGE_STRIPE.map((c) => '<button type="button" class="cs-sw' + (garageState.stripe === c ? ' sel' : '') + '" data-g="stripe" data-v="' + c + '" style="background:' + hexCss(c) + '"></button>').join("") + '</div>' +
          '<div class="cs-g-group"><span class="cs-g-lbl">Rims</span>' + GARAGE_RIM.map((c) => '<button type="button" class="cs-sw' + (garageState.rim === c ? ' sel' : '') + '" data-g="rim" data-v="' + c + '" style="background:' + hexCss(c) + '"></button>').join("") + '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(wrap);
    wrap.querySelector("#v51-cs-close").addEventListener("click", hideCourseSelect);
    wrap.querySelector("#v51-cs-weather").addEventListener("click", (e) => {
      e.stopPropagation();
      weatherOn = !weatherOn;
      saveWeather(weatherOn);
      e.currentTarget.classList.toggle("on", weatherOn);
      e.currentTarget.textContent = weatherOn ? "WEATHER: ON" : "CLEAR SKY";
    });
    wrap.querySelectorAll(".cs-sw").forEach((sw) => {
      sw.addEventListener("click", (e) => {
        e.stopPropagation();
        const k = sw.dataset.g;
        const v = Number(sw.dataset.v);
        garageState[k] = v;
        saveGarage(garageState);
        wrap.querySelectorAll('.cs-sw[data-g="' + k + '"]').forEach((o) => o.classList.toggle("sel", o === sw));
        const prev = wrap.querySelector("#v51-g-prev");
        if (prev) {
          prev.style.background = hexCss(garageState.body);
          const si = prev.querySelector("i"); if (si) si.style.background = hexCss(garageState.stripe);
          const rb = prev.querySelector("b"); if (rb) rb.style.background = hexCss(garageState.rim);
        }
      });
    });
    wrap.querySelectorAll("[data-cid]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        selectedCourseId = el.dataset.cid;
        hideCourseSelect();
        startRace(selectedCourseId);
      });
    });
  }
  const RALLY_LAYER = 30;
  let savedSceneEnv = null;
  let savedCamLayerMask = null;
  let hiddenHomeNodes = [];
  let hiddenHomeSet = new Set();
  function applyRaceLayer(keepRaceGroup) {
    if (!keepRaceGroup || !keepRaceGroup.traverse) return;
    keepRaceGroup.traverse((o) => {
      if (o && o.layers && typeof o.layers.set === "function") o.layers.set(RALLY_LAYER);
    });
  }
  function restoreRaceLayer(keepRaceGroup) {
    if (!keepRaceGroup || !keepRaceGroup.traverse) return;
    keepRaceGroup.traverse((o) => {
      if (o && o.layers && typeof o.layers.set === "function") o.layers.set(0);
    });
  }
  function enforceHomeHidden(rootObj, keepRaceGroup) {
    if (!CA.scene) return;
    const hideOne = (child) => {
      if (!child || child === keepRaceGroup) return;
      if (!hiddenHomeSet.has(child)) {
        hiddenHomeSet.add(child);
        hiddenHomeNodes.push([child, child.visible]);
      }
      if (child.visible) child.visible = false;
    };
    CA.scene.children.forEach((child) => {
      if (child === rootObj || child === keepRaceGroup) return;
      hideOne(child);
    });
    if (rootObj && rootObj !== CA.scene) {
      rootObj.children.forEach((child) => {
        if (child === keepRaceGroup) return;
        hideOne(child);
      });
    }
    if (CA.camera && CA.camera.layers && typeof CA.camera.layers.set === "function") {
      if (savedCamLayerMask === null) savedCamLayerMask = CA.camera.layers.mask;
      CA.camera.layers.set(RALLY_LAYER);
    }
    applyRaceLayer(keepRaceGroup);
  }
  function hideHomeForRace(rootObj, keepRaceGroup) {
    enforceHomeHidden(rootObj, keepRaceGroup);
  }
  function restoreHomeAfterRace() {
    if (savedCamLayerMask !== null && CA.camera && CA.camera.layers) {
      CA.camera.layers.mask = savedCamLayerMask;
      savedCamLayerMask = null;
    }
    if (savedSceneEnv && CA.scene) {
      CA.scene.fog = savedSceneEnv.fog;
      CA.scene.background = savedSceneEnv.background;
      savedSceneEnv = null;
    }
    for (let i = 0; i < hiddenHomeNodes.length; i++) {
      const pair = hiddenHomeNodes[i];
      if (pair[0]) pair[0].visible = pair[1];
    }
    hiddenHomeNodes = [];
    hiddenHomeSet = new Set();
  }
  function disposeUnique(root) {
    if (!root) return;
    if (window.CAV82Track && window.CAV82Track.disposeRallyObject) {
      window.CAV82Track.disposeRallyObject(root);
      if (root.parent) root.parent.remove(root);
      return;
    }
    dropRaceGroup(root);
  }
  function stopRace() {
    hideCourseSelect();
    restoreHomeAfterRace();
    if (race && race.group) {
      restoreRaceLayer(race.group);
      disposeUnique(race.group);
      race.group = null;
    }
    if (window.__v82StandaloneRally) {
      try { window.__v82StandaloneRally.dispose(); } catch (e) { _warnOnce("v51:rally-dispose-exit", e); }
      window.__v82StandaloneRally = null;
    }
    const root = CA.scene && CA.scene.getObjectByName("v51-root");
    if (root) {
      const leftover = [];
      root.traverse((o) => { if (o.name === "v51-race") leftover.push(o); });
      leftover.forEach(disposeUnique);
    }
    ensureRallyVisible(false);
    restoreChaseFade();
    restoreRaceFov(CA.camera);
    if (CA.captain) CA.captain.visible = !CA.mode || CA.mode === "walk";
    race = null;
    hideRaceHud();
  }
  function startRace(courseId) {
    let switchingMidRace = false;
    if (race && !race.over) {
      if (!courseId || courseId === race.courseId) return { ok: true, already: true, score: coins(), price: RACE_TICKET };
      switchingMidRace = true;
      stopRace();
    }
    if (!session || session.id !== "rally" || !rallyPad || !rallyPad.course) return { ok: false, reason: "closed" };
    if (!switchingMidRace && coins() < RACE_TICKET) {
      showCard(`<h2>Not enough coins</h2><p>The race costs ${RACE_TICKET} coins. You have ${coins()}.</p><button id="liberty-exit">Close</button>`);
      return { ok: false, reason: "short", score: coins(), price: RACE_TICKET };
    }
    const K = kit();
    if (!K) return { ok: false, reason: "closed" };
    hideCourseSelect();
    if (window.__v82StandaloneRally) {
      try { window.__v82StandaloneRally.dispose(); } catch (e) { _warnOnce("v51:rally-dispose-start", e); }
      window.__v82StandaloneRally = null;
    }
    const cid = courseId || selectedCourseId || "coast";
    const standalone = (window.CAV82Track && window.CAV82Track.buildStandaloneRallyWorld && window.THREE)
      ? window.CAV82Track.buildStandaloneRallyWorld(window.THREE, cid, { weather: weatherOn })
      : null;
    window.__v82StandaloneRally = standalone;
    const ticketPaid = switchingMidRace ? 0 : RACE_TICKET;
    if (ticketPaid > 0) setCoins(coins() - ticketPaid);
    const rootObj = CA.scene.getObjectByName("v51-root") || CA.scene;
    const group = new K.Group();
    group.name = "v51-race";
    rootObj.add(group);
    if (standalone && standalone.scene) {
      const worldGroup = new K.Group();
      worldGroup.name = "v82-standalone-world";
      while (standalone.scene.children.length > 0) {
        worldGroup.add(standalone.scene.children[0]);
      }
      group.add(worldGroup);
      savedSceneEnv = { fog: CA.scene.fog, background: CA.scene.background };
      CA.scene.fog = standalone.scene.fog;
      CA.scene.background = standalone.scene.background;
      hideHomeForRace(rootObj, group);
    }
    const baseRate = standalone ? standalone.config.baseRate : 0.034;
    const colors = [garageState.body, 0x1565c0, 0x2e7d32, 0xf9a825];
    const cars = colors.map((color, i) => {
      const pOpts = i === 0 ? { stripeColor: garageState.stripe, rimColor: garageState.rim } : {};
      const mesh = raceCar(K, color, i === 0 ? 0xffe082 : 0xeceff1, i === 0 ? "player" : "rival", pOpts);
      mesh.name = i === 0 ? "v51-race-player" : "v51-race-rival";
      group.add(mesh);
      const mults = [1.0, 1.12, 0.94, 0.84];
      return { mesh: mesh, u: 0.02 + i * 0.022, lat: (i - 1.5) * 0.18, rate: baseRate * mults[i], lap: 0 };
    });
    const traffic = [0x78909c, 0x8d6e63, 0x546e7a, 0x90a4ae].map((color, i) => {
      const mesh = raceCar(K, color, 0xcfd8dc, "traffic");
      mesh.name = "v51-race-traffic";
      group.add(mesh);
      return { mesh: mesh, u: 0.14 + i * 0.22, lat: i % 2 ? 0.55 : -0.55, rate: baseRate * (0.36 + i * 0.04), lap: 0 };
    });
    let dustPuffs = null;
    if (K.Instanced && K.Sphere) {
      const dpGeo = new K.Sphere(0.32, 6, 4);
      const dpMat = new K.Lambert({ color: 0xe6d3a7, transparent: true, opacity: 0.45, depthWrite: false });
      dustPuffs = new K.Instanced(dpGeo, dpMat, 10);
      dustPuffs.name = "v51-rally-dust";
      dustPuffs.count = 0;
      dustPuffs.frustumCulled = false;
      group.add(dustPuffs);
    }
    const savedGhost = loadGhost(cid);
    let ghostMesh = null;
    if (savedGhost) {
      ghostMesh = raceCar(K, 0x00e5ff, 0x00e5ff, "ghost", { ghost: true });
      ghostMesh.name = "v51-race-ghost";
      group.add(ghostMesh);
    }
    race = {
      group: group,
      ghostMesh: ghostMesh,
      ghostPts: savedGhost ? savedGhost.pts : null,
      ghostRec: [],
      ghostNextT: 0,
      driftTime: 0,
      driftTier: 0,
      driftBoost: 0,
      courseId: cid,
      course: standalone ? standalone.course : null,
      mapBounds: computeMapBounds(standalone ? standalone.course : rallyPad.course),
      accent: standalone ? standalone.config.accent : "#00e5ff",
      halfW: standalone ? (standalone.halfW - 0.6) : null,
      baseRate: baseRate,
      boosts: standalone ? standalone.boosts : [0.20, 0.52, 0.82],
      jumps: standalone ? standalone.jumps : [],
      obstacles: standalone ? standalone.obstacles : [],
      fork: standalone ? standalone.fork : null,
      airY: 0,
      airVy: 0,
      airPitch: 0,
      jumpCool: 0,
      obsCool: 0,
      forkBlend: 0,
      forkToastSent: false,
      combo: 0,
      topMph: 0,
      airTotal: 0,
      checkBonus: standalone ? standalone.config.checkBonus : 8,
      cars: cars,
      traffic: traffic,
      dustPuffs: dustPuffs,
      checks: (standalone && standalone.checks && cid !== "coast") ? standalone.checks.map((c) => Object.assign({}, c, { hit: false })) : rallyPad.checks.map((c) => Object.assign({}, c, { hit: false })),
      time: (standalone ? standalone.config.startTime : 32) + (session.raceBonus || 0),
      bonus: session.raceBonus || 0,
      nitro: 1.2,
      lines: 0,
      speed: 0,
      banner: standalone ? standalone.config.name : "Turtle Cove",
      toastTimer: 0,
      elapsed: 0,
      shake: 0,
      boostCool: 0,
      boostBlend: 0,
      _hudCache: {},
      touch: {},
      lap: 0,
      lastU: 0.02,
      over: false,
      pose: { x: 0, y: 0, z: 0, heading: 0 },
      clock: performance.now()
    };
    if (standalone && standalone.scene) {
      enforceHomeHidden(rootObj, group);
    }
    coursePose(0.02, cars[0].lat, race.pose);
    cars.forEach((c) => parkCar(c.mesh, coursePose(c.u, c.lat, poseScratch)));
    traffic.forEach((c) => parkCar(c.mesh, coursePose(c.u, c.lat, poseScratch)));
    document.body.classList.add("v51-racing");
    if (CA.captain) CA.captain.visible = false;
    session.phase = "race";
    if (ui.layer) ui.layer.classList.remove("show");
    CA.scene.traverse((o) => {
      if (o.name === "v51-pump" || o.name === "v51-abutment") {
        o.userData.v51was = 1;
        o.visible = false;
      }
    });
    bag().race.runs += 1;
    persist();
    paintRaceHud();
    return { ok: true, score: coins(), time: race.time, bonus: race.bonus, price: ticketPaid };
  }
  function finishRace(madeIt) {
    if (!race || race.over) return;
    race.over = true;
    const progress = (car, lap) => (lap || 0) + car.u;
    const playerP = progress(race.cars[0], race.lap);
    const ahead = race.cars.filter((car, i) => i > 0 && progress(car, car.lap) > playerP).length;
    const place = Math.min(4, ahead + 1);
    if (madeIt && (!bag().race.best || place < bag().race.best)) bag().race.best = place;
    persist();
    const names = ["1st", "2nd", "3rd", "4th"];
    const left = Math.max(0, race.time);
    const bonus = session.raceBonus || 0;
    const topMph = race.topMph || 0;
    const airSec = (race.airTotal || 0).toFixed(1);
    const curId = race.courseId || selectedCourseId || "coast";
    if (madeIt && race.ghostRec && race.ghostRec.length >= 6) {
      saveGhost(curId, race.elapsed || 999, race.ghostRec);
    }
    const order = ["coast", "canyon", "bridge", "neon"];
    const nextId = order[(order.indexOf(curId) + 1) % order.length];
    stopRace();
    session.phase = "done";
    showCard(`<h2>${names[place - 1]} place</h2><p>Time left ${left.toFixed(1)}s · Top ${topMph} MPH</p><p>Air time ${airSec}s · Bonus ${bonus}s</p><p>Coins ${coins()}</p><div class="acts"><button id="liberty-race">Race Again</button><button id="v51-next-course">Next Course</button><button class="ghost" id="liberty-exit">Close</button></div>`, true);
    const nxtBtn = document.getElementById("v51-next-course");
    if (nxtBtn) nxtBtn.addEventListener("click", (e) => { e.stopPropagation(); selectedCourseId = nextId; startRace(nextId); });
    race = { over: true, place: place, madeIt: madeIt, pose: null };
  }
  function stepRace(now) {
    if (!race || race.over || !rallyPad) return;
    const dt = Math.max(0.001, Math.min(0.05, (now - race.clock) / 1000));
    race.clock = now;
    const touch = race.touch;
    race.elapsed = (race.elapsed || 0) + dt;
    race.toastTimer = Math.max(0, (race.toastTimer || 0) - dt);
    race.shake = Math.max(0, (race.shake || 0) - dt * 3.8);
    const countingDown = (race.elapsed || 0) < 2.0;
    race.countingDown = countingDown;
    if (countingDown) {
      race.speed = 0;
      race.cars.forEach((car) => parkCar(car.mesh, coursePose(car.u, car.lat, poseScratch)));
      if (race.traffic) race.traffic.forEach((car) => parkCar(car.mesh, coursePose(car.u, car.lat, poseScratch)));
      coursePose(race.cars[0].u, race.cars[0].lat, race.pose);
      paintRaceHud();
      return;
    }
    const gas = !!(raceKeys.ArrowUp || raceKeys.KeyW || raceKeys.w || raceKeys.W || touch.gas);
    const back = !!(raceKeys.ArrowDown || raceKeys.KeyZ || raceKeys.z || raceKeys.Z || touch.back);
    const left = !!(raceKeys.ArrowLeft || raceKeys.KeyA || raceKeys.a || raceKeys.A || touch.left);
    const right = !!(raceKeys.ArrowRight || raceKeys.KeyS || raceKeys.s || raceKeys.S || raceKeys.KeyD || raceKeys.d || raceKeys.D || touch.right);
    const boost = !!(raceKeys.Space || raceKeys.ShiftLeft || raceKeys.ShiftRight || touch.boost);
    const player = race.cars[0];
    const br = race.baseRate || 0.034; let rate = gas && !back ? br : back && !gas ? -br * 0.65 : 0;
    race.boostCool = Math.max(0, (race.boostCool || 0) - dt);
    race.jumpCool = Math.max(0, (race.jumpCool || 0) - dt);
    race.obsCool = Math.max(0, (race.obsCool || 0) - dt);
    // Bridge / hill uphill-downhill slope feel
    const crs = race.course || rallyPad.course;
    if (crs && crs.length && rate > 0) {
      const cn = crs.length;
      const ci0 = Math.floor((((player.u % 1) + 1) % 1) * cn) % cn;
      const ci1 = (ci0 + 2) % cn;
      const dySlope = crs[ci1].y - crs[ci0].y;
      rate *= Math.max(0.90, Math.min(1.18, 1.0 - dySlope * 0.14));
    }
    const onPad = (race.boosts || [0.20, 0.52, 0.82]).some((uPad) => Math.abs(((player.u - uPad + 1.5) % 1) - 0.5) < 0.015 && Math.abs(player.lat) < 0.48);
    if (onPad && rate > 0 && race.boostCool <= 0) {
      race.nitro = Math.min(1.2, race.nitro + 0.45);
      race.boostCool = 1.6;
      race.combo = (race.combo || 0) + 1;
      race.banner = race.combo >= 2 ? "TURBO PAD! " + race.combo + "X!" : "TURBO PAD!";
      race.toastTimer = 1.1;
      race.shake = Math.max(race.shake, 0.35);
      raceSfx("boost");
      if (typeof raceBurst === "function") raceBurst(race.banner, "boost");
    }
    // Drift mini-turbo charge (Blue Tier 1 >= 0.7s, Gold Tier 2 >= 1.5s)
    race.driftBoost = Math.max(0, (race.driftBoost || 0) - dt);
    const steering = (left && !right) || (right && !left);
    if (steering && rate > 0 && race.speed > 0.55) {
      race.driftTime = (race.driftTime || 0) + dt;
      race.driftTier = race.driftTime >= 1.5 ? 2 : race.driftTime >= 0.7 ? 1 : 0;
    } else {
      const Track = window.CAV82Track;
      const cue = Track && Track.triggerDriftExitFeedback
        ? Track.triggerDriftExitFeedback(race.driftTier || 0, race.driftTime || 0)
        : null;
      if (cue && cue.active) {
        race.driftBoost = cue.duration;
        race.driftBoostBurst = cue.visualPulse || 0;
        race.driftSpeedBoost = cue.speedBoost || 1;
        race.cleanDriftExits = (race.cleanDriftExits || 0) + 1;
        race.nitro = Math.min(1.2, race.nitro + (cue.tier >= 2 ? 0.55 : 0.32));
        if (cue.tier >= 2) {
          race.combo = (race.combo || 0) + 1;
          race.banner = "SUPER-TURBO!";
          race.toastTimer = 1.15;
          race.shake = Math.max(race.shake, 0.35);
        } else {
          race.banner = "MINI-TURBO!";
          race.toastTimer = 0.95;
        }
        if (!cue.sfxPlayed) raceSfx("boost");
        if (typeof raceBurst === "function") raceBurst(race.banner, "boost");
      } else if (race.driftTier === 2) {
        race.driftBoost = 1.15;
        race.nitro = Math.min(1.2, race.nitro + 0.55);
        race.combo = (race.combo || 0) + 1;
        race.banner = "SUPER-TURBO!";
        race.toastTimer = 1.15;
        race.shake = Math.max(race.shake, 0.35);
        raceSfx("boost");
        if (typeof raceBurst === "function") raceBurst("SUPER-TURBO!", "boost");
      } else if (race.driftTier === 1) {
        race.driftBoost = 0.65;
        race.nitro = Math.min(1.2, race.nitro + 0.32);
        race.banner = "MINI-TURBO!";
        race.toastTimer = 0.95;
        raceSfx("boost");
        if (typeof raceBurst === "function") raceBurst("MINI-TURBO!", "boost");
      }
      race.driftTime = 0;
      race.driftTier = 0;
    }
    if ((race.driftBoost || 0) <= 0) {
      race.driftBoostBurst = 0;
      race.driftSpeedBoost = 1;
    }
    if (onPad || race.driftBoost > 0 || race.nitro >= 0.20 || (!boost && race.nitro >= 0.08)) {
      race.nitroLocked = false;
    }
    const isBoosting = !!(rate > 0 && ((boost && race.nitro > 0 && !race.nitroLocked) || onPad || race.driftBoost > 0));
    const wasBoosting = !!race.isBoosting;
    race.isBoosting = isBoosting;
    const boostPressed = !!boost && !race.boostWasHeld;
    race.boostWasHeld = !!boost;
    if (isBoosting && !wasBoosting && boostPressed && !onPad && !(race.driftBoost > 0)) {
      race.shake = Math.max(race.shake || 0, 0.16);
      raceSfx("boost");
      if (typeof raceBurst === "function") raceBurst("BOOST!", "boost");
    }
    const targetBoost = isBoosting ? 1 : 0;
    const boostK = isBoosting ? 10 : 6;
    race.boostBlend = (race.boostBlend || 0) + (targetBoost - (race.boostBlend || 0)) * (1 - Math.exp(-boostK * dt));
    if (race.boostBlend < 0.002 && !isBoosting) race.boostBlend = 0;
    rate *= 1 + 0.85 * race.boostBlend;
    if ((race.driftBoost || 0) > 0 && race.driftSpeedBoost > 1) rate *= race.driftSpeedBoost;
    if (isBoosting) {
      if (!onPad) race.nitro = Math.max(0, race.nitro - dt);
      if (race.nitro <= 0 && !onPad && !(race.driftBoost > 0)) race.nitroLocked = true;
      race.lines = Math.min(1, race.lines + dt * 3.4);
    } else {
      race.nitro = Math.min(1.2, race.nitro + dt * 0.28);
      race.lines = Math.max(0, race.lines - dt * 1.8);
    }
    const steerTarget = (right ? 1 : 0) - (left ? 1 : 0);
    const core = typeof window !== "undefined" ? window.CACore : null;
    race.steerSmooth = core && core.steerRamp ? core.steerRamp(race.steerSmooth || 0, steerTarget, dt, 14, 20) : (race.steerSmooth || 0) + (steerTarget - (race.steerSmooth || 0)) * (1 - Math.exp(-(Math.abs(steerTarget) > Math.abs(race.steerSmooth || 0) ? 14 : 20) * dt));
    player.lat += race.steerSmooth * dt * 1.7;
    // Branching fork detection & safe steering blend
    let forkExtraLat = 0;
    let onFork = false;
    if (race.fork && player.u >= race.fork.u0 && player.u <= race.fork.u1) {
      const f = race.fork;
      const ft = (player.u - f.u0) / Math.max(0.001, f.u1 - f.u0);
      const ease = Math.sin(ft * Math.PI);
      const wantFork = (player.lat * f.side > 0.32) || (race.forkBlend > 0.35 && ((f.side > 0 && !left) || (f.side < 0 && !right)));
      race.forkBlend += ((wantFork ? 1 : 0) - (race.forkBlend || 0)) * (1 - Math.exp(-4.5 * dt));
      forkExtraLat = f.side * f.offset * ease * race.forkBlend;
      onFork = race.forkBlend > 0.25;
      if (onFork && !race.forkToastSent) {
        race.forkToastSent = true;
        race.banner = (f.side > 0 ? f.labelR : f.labelL) + " ROUTE!";
        race.toastTimer = 1.25;
      }
    } else {
      race.forkBlend = (race.forkBlend || 0) * Math.pow(0.08, dt);
      if (race.forkBlend < 0.02) race.forkBlend = 0;
      race.forkToastSent = false;
    }
    player.lat = core && core.expDrag ? core.expDrag(player.lat, -Math.log(0.22), dt) : player.lat * Math.exp(Math.log(0.22) * dt);
    if (Math.abs(player.lat) > 1) {
      if (!onFork) rate *= 0.62;
      player.lat = Math.max(-1.15, Math.min(1.15, player.lat));
    }
    // Launch jump ramp physics
    const hitJump = (race.jumps || []).find((jm) => {
      const jGap = Math.abs(((player.u - jm.u + 1.5) % 1) - 0.5);
      return jGap < 0.015 && Math.abs(player.lat - jm.lat) < 0.45;
    });
    if (hitJump && rate > 0 && race.jumpCool <= 0 && (race.airY || 0) <= 0.05) {
      race.airVy = hitJump.power || 11.2;
      race.jumpCool = 0.85;
      race.combo = (race.combo || 0) + 1;
      race.banner = race.combo >= 2 ? "BIG AIR! " + race.combo + "X!" : "BIG AIR!";
      race.toastTimer = 1.25;
      race.shake = Math.max(race.shake, 0.35);
      raceSfx("jump");
    }
    if ((race.airY || 0) > 0 || (race.airVy || 0) > 0) {
      race.airTotal = (race.airTotal || 0) + dt;
      const prevAir = race.airY || 0;
      race.airVy = (race.airVy || 0) - 24 * dt;
      race.airY = prevAir + race.airVy * dt;
      race.airPitch = Math.max(-0.24, Math.min(0.28, -race.airVy * 0.022));
      if (race.airY <= 0) {
        race.airY = 0;
        if (race.airVy < -6.5) {
          race.shake = Math.max(race.shake, 0.48);
          race.banner = "AIR TIME!";
          race.toastTimer = 0.95;
          raceSfx("land");
        }
        race.airVy = 0;
        race.airPitch = 0;
      }
    } else {
      race.airPitch = 0;
    }
    // Avoidable obstacle collisions (cleared if airborne!)
    if ((race.airY || 0) < 1.1 && race.obsCool <= 0) {
      const hitOb = (race.obstacles || []).find((ob) => {
        const oGap = Math.abs(((player.u - ob.u + 1.5) % 1) - 0.5);
        return oGap < 0.012 && Math.abs(player.lat - ob.lat) < 0.32;
      });
      if (hitOb) {
        rate *= 0.42;
        player.lat += player.lat >= hitOb.lat ? 0.16 : -0.16;
        race.obsCool = 0.9;
        race.combo = 0;
        race.banner = "BONK!";
        race.toastTimer = 0.9;
        race.shake = 0.88;
        raceSfx("bonk");
      }
    }
    race.traffic.forEach((car) => {
      car.u = (car.u - car.rate * dt + 1) % 1;
      const gap = Math.abs(((player.u - car.u + 1.5) % 1) - 0.5);
      if (gap < 0.018 && Math.abs(player.lat - car.lat) < 0.45) {
        rate *= 0.45;
        player.lat += player.lat > car.lat ? 0.08 : -0.08;
        race.banner = "TRAFFIC!";
        race.toastTimer = 0.9;
        race.shake = 0.85;
      }
      parkCar(car.mesh, coursePose(car.u, car.lat, poseScratch));
    });
    const TrackBand = window.CAV82Track;
    const playerProg = (race.lap || 0) + player.u;
    let leadGap = 0;
    race.cars.slice(1).forEach((car) => {
      leadGap = Math.max(leadGap, (playerProg - ((car.lap || 0) + car.u)) * 400);
    });
    const band = TrackBand && TrackBand.computeSkillRubberBand
      ? TrackBand.computeSkillRubberBand(leadGap, { cleanDriftExits: race.cleanDriftExits || 0, apexHits: race.apexHits || 0 })
      : { rivalMult: 1, playerAssistMult: 1 };
    if (band.playerAssistMult > 1 && rate > 0) rate *= band.playerAssistMult;
    const prev = player.u;
    player.u = (player.u + rate * dt + 1) % 1;
    if (rate >= 0 && player.u < prev) race.lap += 1;
    if (rate < 0 && player.u > prev && race.lap > 0) race.lap -= 1;
    race.cars.slice(1).forEach((car, idx) => {
      const was = car.u;
      const nudge = window.CAV82 && window.CAV82.rivalNudge ? window.CAV82.rivalNudge(race, car) : 0;
      car.u = (car.u + car.rate * (1 + nudge) * (band.rivalMult || 1) * dt) % 1;
      if (car.u < was) car.lap = (car.lap || 0) + 1;
      if (window.CAV82 && window.CAV82.rivalLat) car.lat += (window.CAV82.rivalLat(car, idx) - car.lat) * Math.min(1, dt * 3);
      else car.lat = Math.sin(car.u * 12 + car.rate * 20) * 0.35;
      parkCar(car.mesh, coursePose(car.u, car.lat, poseScratch));
    });
    race.checks.forEach((gate) => {
      if (gate.hit) return;
      const crossed = prev < gate.u && player.u >= gate.u;
      const wrapped = player.u < prev && (gate.u >= prev || gate.u < player.u);
      if (!crossed && !wrapped) return;
      gate.hit = true;
      const cb = race.checkBonus || 8; race.time += cb;
      race.apexHits = (race.apexHits || 0) + 1;
      race.combo = (race.combo || 0) + 1;
      race.banner = gate.name + " +" + cb + "s!";
      race.toastTimer = 1.65;
      race.shake = 0.42;
      raceSfx("check");
      if (typeof raceBurst === "function") raceBurst(race.banner, "check");
    });
    race.speed = Math.abs(rate) / (race.baseRate || 0.034);
    const curMph = Math.round(race.speed * 120);
    if (curMph > (race.topMph || 0)) race.topMph = curMph;
    race.roll = (race.roll || 0) + (((right ? -1 : 0) + (left ? 1 : 0)) * 0.045 - (race.roll || 0)) * (1 - Math.exp(-6 * dt));
    race.time -= dt;
    coursePose(player.u, player.lat, race.pose, forkExtraLat);
    if (race.airY) race.pose.y += race.airY;
    parkCar(player.mesh, race.pose, race.airPitch || 0);
    if (window.CAV82Cars && window.CAV82Cars.updateCarVisuals) {
      const steerDir = (left ? 1 : 0) - (right ? 1 : 0);
      window.CAV82Cars.updateCarVisuals(player.mesh, { speed: race.speed * 55, maxSpeed: 102, steer: steerDir, boosting: isBoosting, boostBlend: race.boostBlend || 0, braking: back && !gas, driftTier: race.driftTier || 0, driftBoostBurst: race.driftBoostBurst || 0, dt: dt });
      race.cars.slice(1).forEach((c) => window.CAV82Cars.updateCarVisuals(c.mesh, { speed: 48, maxSpeed: 102, steer: 0, boosting: false, braking: false, dt: dt }));
      race.traffic.forEach((c) => window.CAV82Cars.updateCarVisuals(c.mesh, { speed: 24, maxSpeed: 102, steer: 0, boosting: false, braking: false, dt: dt }));
    }
    if (race.elapsed >= (race.ghostNextT || 0) && race.ghostRec && race.ghostRec.length < 400) {
      race.ghostNextT = race.elapsed + 0.15;
      race.ghostRec.push([+race.elapsed.toFixed(2), +player.u.toFixed(3), +player.lat.toFixed(2), +race.pose.y.toFixed(2), +race.pose.heading.toFixed(2)]);
    }
    if (race.ghostMesh && race.ghostPts && race.ghostPts.length >= 2) {
      const gp = race.ghostPts;
      let gi = 0;
      while (gi < gp.length - 2 && gp[gi + 1][0] < race.elapsed) gi++;
      const a = gp[gi], b = gp[gi + 1];
      const gt = Math.max(0, Math.min(1, (race.elapsed - a[0]) / Math.max(0.01, b[0] - a[0])));
      const gu = a[1] + (((b[1] - a[1] + 1.5) % 1) - 0.5) * gt;
      const glat = a[2] + (b[2] - a[2]) * gt;
      coursePose(gu, glat, poseScratch);
      poseScratch.y = a[3] + (b[3] - a[3]) * gt;
      parkCar(race.ghostMesh, poseScratch);
    }
    const tSec = now / 1000;
    if (window.__v82StandaloneRally && window.__v82StandaloneRally.update) {
      window.__v82StandaloneRally.update(tSec);
      enforceHomeHidden(CA.scene && (CA.scene.getObjectByName("v51-root") || CA.scene), race.group);
    }
    const flagRoot = CA.scene && CA.scene.getObjectByName("v51-root");
    if (flagRoot) {
      flagRoot.traverse((fo) => {
        if (fo.name !== "v51-rally-flags" || !fo.isInstancedMesh || !fo.userData.flagMeta) return;
        if (!raceMatScratch) raceMatScratch = new CA.camera.matrix.constructor();
        const fm = raceMatScratch;
        fo.userData.flagMeta.forEach((meta, fi) => {
          fm.makeRotationY(meta.yaw + Math.sin(tSec * 4.2 + meta.phase) * 0.28);
          fm.setPosition(meta.x, meta.y + Math.sin(tSec * 3.1 + meta.phase) * 0.03, meta.z);
          fo.setMatrixAt(fi, fm);
        });
        fo.instanceMatrix.needsUpdate = true;
      });
    }
    if (race.dustPuffs) {
      const turningHard = ((left || right) && race.speed > 0.65) || (Math.abs(player.lat) > 0.85 && race.speed > 0.5);
      if (turningHard) {
        const dp = race.dustPuffs;
        const rp = race.pose;
        const hx = Math.sin(rp.heading);
        const hz = Math.cos(rp.heading);
        const rx = hz;
        const rz = -hx;
        if (!raceMatScratch) raceMatScratch = new CA.camera.matrix.constructor();
        const dm = raceMatScratch;
        for (let di = 0; di < 10; di++) {
          const dtP = ((di / 10) + tSec * 2.4) % 1;
          const side = di % 2 ? 0.62 : -0.62;
          const back = -1.25 - dtP * 2.4;
          const px = rp.x + hx * back + rx * (side + (di % 2 ? dtP * 0.55 : -dtP * 0.55));
          const pz = rp.z + hz * back + rz * (side + (di % 2 ? dtP * 0.55 : -dtP * 0.55));
          const py = rp.y + 0.22 + dtP * 0.52;
          const sc = 0.55 + dtP * 1.15;
          dm.makeScale(sc, sc * 0.68, sc);
          dm.setPosition(px, py, pz);
          dp.setMatrixAt(di, dm);
        }
        dp.count = 10;
        dp.instanceMatrix.needsUpdate = true;
      } else {
        race.dustPuffs.count = 0;
      }
    }
    paintRaceHud();
    const cleared = race.checks.every((gate) => gate.hit);
    if (cleared && race.lap >= 1) finishRace(true);
    else if (race.time <= 0) finishRace(false);
  }
  function makeMonument(K, id) {
    const lamb = (hex, extra) => new K.Lambert(Object.assign({ color: hex }, extra || {}));
    const makers = { bell: bellMesh, alamo: alamoMesh, arch: archMesh, liberty: statueMesh, rushmore: rushmoreMesh, gate: bridgeMesh };
    return makers[id] ? makers[id](K, lamb) : null;
  }
  function mountPlot(id) {
    if (!builderPlot || !id) return;
    const K = kit();
    if (!K) return;
    if (builderPlot.model) builderPlot.group.remove(builderPlot.model);
    const mesh = makeMonument(K, id);
    if (!mesh) return;
    const wide = id === "gate" || id === "arch" || id === "alamo";
    mesh.scale.setScalar(wide ? 0.2 : 0.3);
    mesh.position.y = 1.08;
    mesh.rotation.y = wide ? 0.4 : 0;
    mesh.name = "v51-plot-model";
    builderPlot.group.add(mesh);
    builderPlot.model = mesh;
    builderPlot.shown = id;
  }
  function dressBench(K, root, lamb) {
    const p = spot(LAYOUT.builder[0], LAYOUT.builder[1]);
    const top = new K.Mesh(new K.Box(1.5, 0.1, 0.7), lamb(0xa86b32));
    top.position.set(p.wx, p.y + 0.85, p.wz);
    top.rotation.y = lay.yaw;
    root.add(top);
    [[-0.55, -0.24], [0.55, -0.24], [-0.55, 0.24], [0.55, 0.24]].forEach((leg) => {
      const post = new K.Mesh(new K.Box(0.1, 0.8, 0.1), lamb(0x6d4c2f));
      const w = worldFS(LAYOUT.builder[0] + leg[0] * 0.15, LAYOUT.builder[1] + leg[1]);
      post.position.set(host.x + w.x, p.y + 0.4, host.z + w.z);
      root.add(post);
    });
    const plotAt = spot(LAYOUT.plot[0], LAYOUT.plot[1]);
    const group = new K.Group();
    group.position.set(plotAt.wx, plotAt.y, plotAt.wz);
    group.rotation.y = lay.yaw + 0.4;
    group.name = "v51-plot";
    const foot = new K.Mesh(new K.Cyl(1.05, 1.15, 0.2, 8), lamb(0xb7b1a6));
    foot.position.y = 0.1;
    const shaft = new K.Mesh(new K.Cyl(0.72, 0.82, 0.72, 8), lamb(0x8d847c));
    shaft.position.y = 0.55;
    const cap = new K.Mesh(new K.Cyl(0.9, 0.9, 0.14, 8), lamb(0xe7e0d6));
    cap.position.y = 0.98;
    group.add(foot); group.add(shaft); group.add(cap);
    root.add(group);
    builderPlot = { group: group, x: plotAt.wx, y: plotAt.y, z: plotAt.wz, model: null, shown: "" };
    const owned = BANK.landmarks.filter((lm) => bag().landmarks[lm.id]);
    if (owned.length) mountPlot(owned[owned.length - 1].id);
  }
  function dressStage(K, root, lamb) {
    const p = spot(LAYOUT.quiz[0], LAYOUT.quiz[1]);
    const deck = new K.Mesh(new K.Cyl(2.15, 2.15, 0.22, 16), lamb(0x6d4c41));
    deck.position.set(p.wx, p.y + 0.12, p.wz);
    deck.receiveShadow = true;
    root.add(deck);
    const podium = new K.Mesh(new K.Box(0.7, 0.95, 0.45), lamb(0x14336b));
    podium.position.set(p.wx + lay.fx * 0.35, p.y + 0.7, p.wz + lay.fz * 0.35);
    root.add(podium);
    [-1.55, 1.55].forEach((side) => {
      const at = spot(LAYOUT.quiz[0], LAYOUT.quiz[1] + side);
      const post = new K.Mesh(new K.Cyl(0.06, 0.06, 2.15, 6), lamb(0x455a64));
      post.position.set(at.wx, at.y + 1.05, at.wz);
      const bulb = new K.Mesh(new K.Sphere(0.14, 8, 6), new K.Lambert({ color: 0xfff3c4, emissive: 0xffe082, emissiveIntensity: 0.9 }));
      bulb.position.set(at.wx, at.y + 2.15, at.wz);
      root.add(post); root.add(bulb);
    });
    const wheel = new K.Mesh(new K.Cyl(1.05, 1.05, 0.14, 20), new K.Lambert({ color: 0xffc83d, emissive: 0xffb300, emissiveIntensity: 0.4 }));
    wheel.position.set(p.wx - lay.fx * 0.7, p.y + 1.35, p.wz - lay.fz * 0.7);
    wheel.rotation.y = lay.yaw;
    wheel.rotation.x = Math.PI / 2;
    wheel.name = "v51-wheel";
    root.add(wheel);
    monuments.wheel = wheel;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const bunt = new K.Mesh(new K.Cone(0.12, 0.28, 3), lamb(i % 2 ? 0xc0392b : 0x14336b));
      bunt.position.set(p.wx + Math.cos(a) * 1.9, p.y + 0.42, p.wz + Math.sin(a) * 1.9);
      root.add(bunt);
    }
  }
  function dressRegionFlags(K, root, lamb) {
    REGIONS.forEach((region, i) => {
      const at = spot(16.4, -5.6 - i * 1.15);
      const pole = new K.Mesh(new K.Cyl(0.045, 0.05, 1.8, 6), lamb(0xf4efe4));
      pole.position.set(at.wx, at.y + 0.9, at.wz);
      const cloth = new K.Mesh(new K.Plane(0.85, 0.52), lamb([0x6a1b9a, 0xc0392b, 0xe6a817, 0x2e7d32, 0x1e88e5][i]));
      cloth.position.set(at.wx + lay.rx * 0.45, at.y + 1.45, at.wz + lay.rz * 0.45);
      cloth.rotation.y = lay.yaw;
      cloth.name = "v51-flag";
      const up = !!bag().flags[region];
      cloth.visible = up;
      pole.visible = up;
      root.add(pole); root.add(cloth);
      flags[region] = { cloth: cloth, pole: pole };
    });
  }
  function hookShore() {
    if (!host) return;
    if (CA.walkCircles) {
      for (let f = -16; f <= 36; f += 3.2) {
        for (let s = -34; s <= 34; s += 3.2) {
          if (Math.hypot(f, s) > 40) continue;
          if (Math.hypot(f + 1.3, s) < 3.7) continue;
          const w = worldFS(f, s);
          const y = sampleGround(w.x, w.z);
          if (y == null || y < 0.12 || y > 5.5 * GROW) continue;
          CA.walkCircles.push({ x: host.x + w.x, z: host.z + w.z, r: 2.45 });
        }
      }
      for (let f = 24; f <= 37; f += 2.8) {
        const w = worldFS(f, 0);
        CA.walkCircles.push({ x: host.x + w.x, z: host.z + w.z, r: 2.15 });
      }
      for (let i = 0; i <= 8; i++) {
        const t = i / 8;
        const w = worldFS(BRIDGE_A[0] + (BRIDGE_B[0] - BRIDGE_A[0]) * t, BRIDGE_A[1] + (BRIDGE_B[1] - BRIDGE_A[1]) * t);
        CA.walkCircles.push({ x: host.x + w.x, z: host.z + w.z, r: 1.7 });
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const w = worldFS(LIBERTY_F + Math.cos(a) * 3.4, LIBERTY_S + Math.sin(a) * 3.4);
        CA.walkCircles.push({ x: host.x + w.x, z: host.z + w.z, r: 2.6 });
      }
      const mid = worldFS(LIBERTY_F, LIBERTY_S);
      CA.walkCircles.push({ x: host.x + mid.x, z: host.z + mid.z, r: 3.4 });
      for (let i = 0; i <= 4; i++) {
        const t = i / 4;
        const w = worldFS(PIER_A[0] + (PIER_B[0] - PIER_A[0]) * t, PIER_A[1] + (PIER_B[1] - PIER_A[1]) * t);
        CA.walkCircles.push({ x: host.x + w.x, z: host.z + w.z, r: 1.6 });
      }
      if (bridgeWalk) {
        const lead = bridgeWalk.lead || 0;
        for (let t = -lead; t <= bridgeWalk.len + lead; t += 1.2) {
          CA.walkCircles.push({
            x: bridgeWalk.ax + bridgeWalk.ux * t,
            z: bridgeWalk.az + bridgeWalk.uz * t,
            r: 1.05
          });
        }
      }
      if (rallyPad && bridgeWalk) {
        const chain = [{ x: bridgeWalk.bx, z: bridgeWalk.bz }].concat(rallyPad.path || []);
        for (let i = 0; i < chain.length - 1; i++) {
          const a = chain[i];
          const b = chain[i + 1];
          const dist = Math.hypot(b.x - a.x, b.z - a.z);
          const n = Math.max(1, Math.ceil(dist / 1.8));
          for (let k = 0; k <= n; k++) {
            CA.walkCircles.push({
              x: a.x + (b.x - a.x) * (k / n),
              z: a.z + (b.z - a.z) * (k / n),
              r: 2.4
            });
          }
        }
        (rallyPad.loop || []).forEach((p) => CA.walkCircles.push({ x: p.x, z: p.z, r: 3.1 }));
      }
    }
    if (CA.obstacles) CA.obstacles.push({ x: host.x, z: host.z, r: 3.3 });
    window.__libertyGround = (x, z) => {
      if (!host) return null;
      if (bridgeWalk && bridgeWalk.mesh && bridgeWalk.mesh.visible) {
        const deck = bridgeDeckY(x, z);
        if (deck != null) return deck;
      }
      const y = sampleGround(x - host.x, z - host.z);
      if (y == null || y < -0.12) return null;
      return y;
    };
    const proxy = { id: "liberty-mount" };
    const origCan = CA.isl.canLand.bind(CA.isl);
    const origLand = CA.isl.land.bind(CA.isl);
    const origGoal = CA.isl.nextGoal.bind(CA.isl);
    CA.isl.canLand = (pos) => {
      const hit = origCan(pos);
      if (hit) return hit;
      if (pos && Math.hypot(pos.x - host.dock.x, pos.z - host.dock.z) < 12) return proxy;
      if (pos && libertyDock && Math.hypot(pos.x - libertyDock.x, pos.z - libertyDock.z) < 9) return proxy;
      return null;
    };
    CA.isl.land = (j) => {
      if (j && j.id === "liberty-mount") {
        const boat = CA.captain ? { x: CA.captain.position.x, z: CA.captain.position.z } : null;
        if (CA.exitVehicle && CA.mode !== "walk") CA.exitVehicle();
        let sx = host.land.x;
        let sz = host.land.z;
        if (boat && libertyDock && Math.hypot(boat.x - libertyDock.x, boat.z - libertyDock.z) < 10) {
          const w = worldFS(LIBERTY_F - 1.2, LIBERTY_S + 1.2);
          sx = host.x + w.x;
          sz = host.z + w.z;
        }
        const gy = window.__libertyGround(sx, sz);
        CA.captain.position.set(sx, gy == null ? 0.6 : gy, sz);
        CA.captain.rotation.y = Math.atan2(host.x - host.land.x, host.z - host.land.z);
        if (CA.snapCamera) CA.snapCamera();
        return;
      }
      return origLand(j);
    };
    CA.isl.nextGoal = (pos) => {
      const goal = origGoal(pos);
      if (!pos) return goal;
      const d = Math.hypot(pos.x - host.dock.x, pos.z - host.dock.z);
      if (!goal || d < goal.d) return { d: d, brg: Math.atan2(host.dock.x - pos.x, host.dock.z - pos.z), text: "\u{1F9ED} Next island: \u{1F5FD} <b>Liberty Isle</b> \u00B7 " + Math.round(d) + " m" };
      return goal;
    };
  }

  const US_LL = [
    [-124.8, 48.4], [-124.5, 47.1], [-124.4, 46.2], [-124.1, 44.6], [-124.2, 43.3],
    [-124.4, 42.0], [-124.2, 40.4], [-123.7, 39.0], [-122.8, 37.8], [-122.4, 36.6],
    [-121.8, 36.0], [-120.6, 34.4], [-118.8, 34.0], [-117.2, 32.6], [-114.6, 32.5],
    [-111.1, 31.3], [-108.2, 31.3], [-106.5, 31.8], [-103.0, 29.0], [-100.8, 29.6],
    [-99.0, 27.5], [-97.4, 25.9], [-97.1, 27.8], [-95.0, 28.9], [-93.8, 29.7],
    [-90.6, 29.2], [-89.4, 29.0], [-89.1, 30.3], [-87.5, 30.3], [-84.9, 29.7],
    [-83.6, 30.0], [-82.7, 27.8], [-82.4, 26.4], [-81.8, 25.2], [-80.4, 25.2],
    [-80.0, 26.9], [-80.1, 28.8], [-80.6, 30.7], [-81.4, 30.7], [-81.2, 31.9],
    [-80.8, 32.1], [-79.2, 32.8], [-78.4, 33.8], [-77.3, 34.5], [-75.6, 35.2],
    [-75.5, 36.2], [-76.0, 37.0], [-76.0, 37.8], [-75.3, 38.4], [-74.8, 39.0],
    [-74.1, 40.2], [-73.9, 40.8], [-72.0, 41.2], [-70.7, 41.5], [-70.0, 42.1],
    [-70.6, 42.9], [-70.1, 43.2], [-69.2, 43.8], [-67.8, 44.6], [-67.0, 44.8],
    [-67.1, 45.6], [-67.9, 47.1], [-69.2, 47.3], [-70.8, 45.3], [-71.5, 45.0],
    [-73.3, 45.0], [-74.9, 45.0], [-76.1, 44.1], [-76.6, 43.5], [-79.0, 43.2],
    [-79.2, 42.6], [-81.2, 42.0], [-82.6, 41.7], [-83.0, 42.3], [-82.6, 43.2],
    [-83.3, 44.0], [-83.8, 45.2], [-84.6, 46.0], [-85.4, 46.6], [-87.2, 46.6],
    [-89.4, 46.8], [-92.1, 46.7], [-92.6, 48.3], [-95.2, 49.0], [-104.0, 49.0],
    [-116.0, 49.0], [-123.0, 49.0], [-124.8, 48.4]
  ];
  const LAKE_MI = [
    [-86.2, 45.85], [-86.8, 45.1], [-87.2, 44.1], [-87.7, 43.1], [-87.6, 42.4],
    [-87.0, 41.75], [-86.5, 42.05], [-86.1, 43.1], [-85.7, 44.3], [-85.5, 45.3], [-85.9, 45.85]
  ];
  const STATE_GEO = {
    Washington: [-120.4, 47.4, "West"], Oregon: [-120.5, 44.0, "West"], California: [-119.4, 37.2, "West"],
    Nevada: [-116.6, 39.3, "West"], Idaho: [-114.5, 44.4, "West"], Montana: [-109.6, 47.0, "West"],
    Wyoming: [-107.5, 43.0, "West"], Utah: [-111.6, 39.3, "West"], Colorado: [-105.5, 39.0, "West"],
    Arizona: [-111.6, 34.3, "Southwest"], "New Mexico": [-106.0, 34.4, "Southwest"], Texas: [-99.2, 31.4, "Southwest"],
    Oklahoma: [-97.5, 35.5, "Southwest"], Kansas: [-98.3, 38.5, "Midwest"], Nebraska: [-99.8, 41.5, "Midwest"],
    "South Dakota": [-100.2, 44.4, "Midwest"], "North Dakota": [-100.4, 47.4, "Midwest"], Minnesota: [-94.3, 46.3, "Midwest"],
    Iowa: [-93.5, 42.0, "Midwest"], Missouri: [-92.5, 38.4, "Midwest"], Arkansas: [-92.4, 34.9, "Southeast"],
    Louisiana: [-91.8, 31.0, "Southeast"], Wisconsin: [-89.8, 44.6, "Midwest"], Illinois: [-89.2, 40.0, "Midwest"],
    Mississippi: [-89.7, 32.7, "Southeast"], Michigan: [-84.6, 44.3, "Midwest"], Indiana: [-86.3, 39.9, "Midwest"],
    Kentucky: [-85.2, 37.5, "Southeast"], Tennessee: [-86.3, 35.8, "Southeast"], Alabama: [-86.8, 32.8, "Southeast"],
    Ohio: [-82.8, 40.3, "Midwest"], "West Virginia": [-80.6, 38.6, "Southeast"], Georgia: [-83.4, 32.6, "Southeast"],
    Florida: [-81.6, 28.1, "Southeast"], "South Carolina": [-80.9, 33.9, "Southeast"], "North Carolina": [-79.4, 35.5, "Southeast"],
    Virginia: [-78.6, 37.5, "Southeast"], Maryland: [-76.7, 39.0, "Southeast"], Delaware: [-75.5, 39.0, "Southeast"],
    Pennsylvania: [-77.6, 40.9, "Northeast"], "New Jersey": [-74.6, 40.2, "Northeast"], "New York": [-75.6, 43.0, "Northeast"],
    Connecticut: [-72.7, 41.6, "Northeast"], "Rhode Island": [-71.5, 41.7, "Northeast"], Massachusetts: [-71.8, 42.3, "Northeast"],
    Vermont: [-72.7, 44.1, "Northeast"], "New Hampshire": [-71.6, 43.7, "Northeast"], Maine: [-69.2, 45.4, "Northeast"]
  };
  const REGION_RGB = {
    West: [122, 52, 168], Southwest: [198, 62, 48], Midwest: [214, 148, 32], Southeast: [46, 125, 52], Northeast: [30, 120, 200]
  };
  let mapArt = null;
  function traceLL(g, pts, proj) {
    pts.forEach((p, i) => {
      const xy = proj(p[0], p[1]);
      if (i) g.lineTo(xy[0], xy[1]);
      else g.moveTo(xy[0], xy[1]);
    });
    g.closePath();
  }
  function paintMap(K) {
    const c = mapArt ? mapArt.canvas : document.createElement("canvas");
    c.width = 768; c.height = 560;
    const g = c.getContext("2d");
    const LON0 = -125.5, LON1 = -66.3, LAT0 = 24.3, LAT1 = 49.6;
    const proj = (lon, lat) => [(lon - LON0) / (LON1 - LON0) * 700 + 34, (LAT1 - lat) / (LAT1 - LAT0) * 400 + 24];
    const unproj = (x, y) => [LON0 + (x - 34) / 700 * (LON1 - LON0), LAT1 - (y - 24) / 400 * (LAT1 - LAT0)];
    g.fillStyle = "#8ec6ea";
    g.fillRect(0, 0, 768, 560);
    g.strokeStyle = "rgba(255,255,255,.28)";
    g.lineWidth = 2;
    for (let y = 40; y < 430; y += 18) { g.beginPath(); g.moveTo(20, y); g.lineTo(748, y + 6); g.stroke(); }
    g.beginPath();
    traceLL(g, US_LL, proj, false);
    traceLL(g, LAKE_MI, proj, true);
    g.fillStyle = "#f4efe4";
    g.fill("evenodd");
    const img = g.getImageData(0, 0, 768, 560);
    const data = img.data;
    const names = Object.keys(STATE_GEO);
    for (let y = 0; y < 560; y++) {
      for (let x = 0; x < 768; x++) {
        const i = (y * 768 + x) * 4;
        if (data[i] < 230 || data[i + 1] < 220) continue;
        const ll = unproj(x, y);
        let best = 1e9;
        let region = "Midwest";
        for (let n = 0; n < names.length; n++) {
          const row = STATE_GEO[names[n]];
          const dx = ll[0] - row[0];
          const dy = (ll[1] - row[1]) * 1.15;
          const d2 = dx * dx + dy * dy;
          if (d2 < best) { best = d2; region = row[2]; }
        }
        const rgb = REGION_RGB[region];
        data[i] = rgb[0]; data[i + 1] = rgb[1]; data[i + 2] = rgb[2];
      }
    }
    g.putImageData(img, 0, 0);
    g.beginPath();
    traceLL(g, US_LL, proj);
    g.lineWidth = 7;
    g.strokeStyle = "#10234d";
    g.lineJoin = "round";
    g.stroke();
    g.beginPath();
    traceLL(g, LAKE_MI, proj);
    g.fillStyle = "#8ec6ea";
    g.fill();
    g.lineWidth = 3;
    g.stroke();
    const placed = bag().placed || [];
    g.beginPath();
    traceLL(g, US_LL, proj);
    traceLL(g, LAKE_MI, proj);
    const dots = [];
    names.forEach((name) => {
      const row = STATE_GEO[name];
      const xy = proj(row[0], row[1]);
      if (g.isPointInPath(xy[0], xy[1], "evenodd")) dots.push({ x: xy[0], y: xy[1], on: placed.indexOf(name) >= 0 });
    });
    dots.forEach((dot) => {
      g.beginPath();
      g.arc(dot.x, dot.y, dot.on ? 6 : 2.6, 0, Math.PI * 2);
      g.fillStyle = dot.on ? "#ffe082" : "rgba(255,255,255,.92)";
      g.fill();
      g.lineWidth = 1;
      g.strokeStyle = "#10234d";
      g.stroke();
    });
    g.font = "bold 20px sans-serif";
    g.textAlign = "center";
    g.lineWidth = 4;
    g.strokeStyle = "#10234d";
    g.fillStyle = "#fff";
    [[-116, 42, "West"], [-100, 32.5, "Southwest"], [-93, 43, "Midwest"], [-84, 33, "Southeast"], [-74, 43.2, "Northeast"]].forEach((lab) => {
      const xy = proj(lab[0], lab[1]);
      g.strokeText(lab[2], xy[0], xy[1]);
      g.fillText(lab[2], xy[0], xy[1]);
    });
    function inset(pts, label, lx, ly) {
      g.beginPath();
      pts.forEach((p, i) => { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); });
      g.closePath();
      g.fillStyle = "rgb(122,52,168)";
      g.fill();
      g.lineWidth = 4;
      g.strokeStyle = "#10234d";
      g.stroke();
      const on = placed.indexOf(label) >= 0;
      g.fillStyle = on ? "#ffe082" : "#fff";
      g.font = "bold 20px sans-serif";
      g.strokeText(label, lx, ly);
      g.fillText(label, lx, ly);
    }
    inset([[48, 450], [78, 428], [120, 420], [150, 438], [168, 462], [140, 478], [148, 508], [124, 498], [108, 480], [86, 492], [64, 478], [40, 484], [36, 462]], "Alaska", 100, 530);
    g.beginPath(); g.ellipse(58, 498, 16, 5, -0.4, 0, Math.PI * 2); g.fillStyle = "rgb(122,52,168)"; g.fill(); g.stroke();
    inset([[210, 448], [228, 440], [236, 456], [222, 464]], "Hawaii", 268, 492);
    [[248, 456], [262, 448], [274, 460], [258, 470]].forEach((p, i) => {
      g.beginPath(); g.ellipse(p[0], p[1], 8 - i, 4, 0.4, 0, Math.PI * 2);
      g.fillStyle = "rgb(122,52,168)"; g.fill(); g.stroke();
    });
    g.fillStyle = "#10234d";
    g.font = "bold 26px sans-serif";
    g.fillText("United States", 384, 22);
    if (!mapArt) {
      const tex = new K.CanvasTex(c);
      tex.needsUpdate = true;
      mapArt = { canvas: c, tex: tex };
    } else mapArt.tex.needsUpdate = true;
    return mapArt.tex;
  }
  function mapTexture(K) { return paintMap(K); }
  function refreshMap() { if (mapArt && kit()) paintMap(kit()); }
  function stackTex(K, lines) {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 280;
    const g = c.getContext("2d");
    const grd = g.createLinearGradient(0, 0, 0, 280);
    grd.addColorStop(0, "#0b2147");
    grd.addColorStop(1, "#163b7a");
    g.fillStyle = grd;
    g.fillRect(0, 0, 512, 280);
    g.strokeStyle = "#ffd54a";
    g.lineWidth = 14;
    g.strokeRect(7, 7, 498, 266);
    g.strokeStyle = "rgba(255,255,255,0.28)";
    g.lineWidth = 3;
    g.strokeRect(20, 20, 472, 240);
    g.fillStyle = "#ffffff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.shadowColor = "rgba(0,0,0,0.65)";
    g.shadowBlur = 4;
    g.shadowOffsetY = 3;
    let size = 72;
    g.font = "bold " + size + "px sans-serif";
    while (lines.some((line) => g.measureText(line).width > 390) && size > 28) {
      size -= 2;
      g.font = "bold " + size + "px sans-serif";
    }
    lines.forEach((line, i) => g.fillText(line, 256, 100 + i * 88));
    const tex = new K.CanvasTex(c);
    tex.needsUpdate = true;
    return tex;
  }
  function alamoPlaqueTex(K) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 280;
    const g = c.getContext("2d");
    g.fillStyle = "#c4b49a";
    g.fillRect(0, 0, 512, 280);
    for (let i = 0; i < 80; i++) {
      g.fillStyle = i % 2 ? "rgba(90,70,48,0.18)" : "rgba(255,248,230,0.16)";
      g.fillRect((i * 47) % 512, (i * 29) % 280, 18, 8);
    }
    g.strokeStyle = "#6d5c45";
    g.lineWidth = 14;
    g.strokeRect(10, 10, 492, 260);
    g.fillStyle = "#3e3428";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = "bold 92px Palatino, Times New Roman, serif";
    g.fillText("The Alamo", 256, 148);
    const tex = new K.CanvasTex(c);
    tex.needsUpdate = true;
    return tex;
  }
  function labelTex(K, text) {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 128;
    const g = c.getContext("2d");
    g.fillStyle = "#14336b";
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = "#ffc83d";
    g.lineWidth = 10;
    g.strokeRect(8, 8, 496, 112);
    g.fillStyle = "#fff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    let size = 40;
    g.font = "bold " + size + "px sans-serif";
    while (g.measureText(text).width > 470 && size > 18) { size -= 2; g.font = "bold " + size + "px sans-serif"; }
    g.fillText(text, 256, 64);
    const tex = new K.CanvasTex(c);
    tex.needsUpdate = true;
    return tex;
  }
  function plaqueTex(K, text) {
    const key = "plaque:" + text;
    if (plaqueTex.cache && plaqueTex.cache[key]) return plaqueTex.cache[key];
    const c = document.createElement("canvas");
    c.width = 1024; c.height = 320;
    const g = c.getContext("2d");
    g.fillStyle = "#0c2248";
    g.fillRect(0, 0, 1024, 320);
    g.strokeStyle = "#ffd76a";
    g.lineWidth = 22;
    g.strokeRect(16, 16, 992, 288);
    g.fillStyle = "#fff8e8";
    g.textAlign = "center";
    g.textBaseline = "middle";
    let size = 64;
    g.font = "bold " + size + "px sans-serif";
    while (g.measureText(text).width > 920 && size > 28) { size -= 2; g.font = "bold " + size + "px sans-serif"; }
    g.fillText(text, 512, 160);
    const tex = new K.CanvasTex(c);
    tex.anisotropy = 4;
    tex.colorSpace = "srgb";
    tex.needsUpdate = true;
    if (!plaqueTex.cache) plaqueTex.cache = {};
    plaqueTex.cache[key] = tex;
    return tex;
  }
  function routeTex(K) {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 160;
    const g = c.getContext("2d");
    const grd = g.createLinearGradient(0, 0, 0, 160);
    grd.addColorStop(0, "#0b2147");
    grd.addColorStop(1, "#163b7a");
    g.fillStyle = grd;
    g.fillRect(0, 0, 256, 160);
    g.strokeStyle = "#ffd54a";
    g.lineWidth = 10;
    g.strokeRect(5, 5, 246, 150);
    g.strokeStyle = "rgba(255,255,255,0.28)";
    g.lineWidth = 2;
    g.strokeRect(14, 14, 228, 132);
    g.fillStyle = "#ffffff";
    g.font = "bold 30px sans-serif";
    g.textAlign = "center";
    g.shadowColor = "rgba(0,0,0,0.65)";
    g.shadowBlur = 3;
    g.shadowOffsetY = 2;
    g.fillText("Road Trip", 128, 42);
    g.shadowBlur = 0;
    g.shadowOffsetY = 0;
    g.strokeStyle = "#ffd54a";
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(36, 112); g.lineTo(90, 78); g.lineTo(140, 100); g.lineTo(210, 62);
    g.stroke();
    g.fillStyle = "#ff5252";
    [[36, 112], [90, 78], [140, 100], [210, 62]].forEach((p) => { g.beginPath(); g.arc(p[0], p[1], 7, 0, Math.PI * 2); g.fill(); });
    const tex = new K.CanvasTex(c);
    tex.needsUpdate = true;
    return tex;
  }
  function usFlagTex(K) {
    if (usFlagTex.cached) return usFlagTex.cached;
    const c = document.createElement("canvas");
    c.width = 512; c.height = 280;
    const g = c.getContext("2d");
    for (let i = 0; i < 13; i++) {
      g.fillStyle = i % 2 ? "#ffffff" : "#b22234";
      g.fillRect(0, i * (280 / 13), 512, 280 / 13 + 1);
    }
    g.fillStyle = "#3c3b6e";
    g.fillRect(0, 0, 204, 152);
    g.fillStyle = "#ffffff";
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 6; col++) {
        g.beginPath();
        g.arc(20 + col * 32 + (row % 2 ? 16 : 0), 16 + row * 28, 4.4, 0, Math.PI * 2);
        g.fill();
      }
    }
    const tex = new K.CanvasTex(c);
    tex.anisotropy = 4;
    tex.colorSpace = "srgb";
    tex.needsUpdate = true;
    usFlagTex.cached = tex;
    return tex;
  }
  function lathe(K, profile, seg, mat) {
    const geo = new K.Geo();
    const pos = [];
    const idx = [];
    for (let i = 0; i < profile.length; i++) {
      for (let k = 0; k < seg; k++) {
        const a = (k / seg) * Math.PI * 2;
        const fold = 1 + Math.cos(a * 3) * 0.045;
        const r = profile[i][0] * fold;
        pos.push(Math.cos(a) * r, profile[i][1], Math.sin(a) * r);
      }
    }
    for (let i = 0; i < profile.length - 1; i++) {
      for (let k = 0; k < seg; k++) {
        const a = i * seg + k;
        const b = i * seg + (k + 1) % seg;
        const c = a + seg;
        const d = b + seg;
        idx.push(a, b, c, b, d, c);
      }
    }
    geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new K.Mesh(geo, mat);
    return mesh;
  }
  function turtleGround(turtle, x, z) {
    try {
      if (turtle && typeof turtle.ground === "function") {
        const y = turtle.ground(x, z);
        if (Number.isFinite(y)) return y;
      }
    } catch (err) { _warnOnce("v51:plaque-draw", err); }
    try {
      if (CA.isl && CA.isl.groundAt) {
        const y = CA.isl.groundAt(x, z);
        if (Number.isFinite(y)) return y;
      }
    } catch (err) { _warnOnce("v51:flag-draw", err); }
    return null;
  }
  function bridgeAnchors() {
    const turtle = (CA.isl.L || []).find((j) => j.id === "turtle");
    if (!turtle || !lay) return null;
    const rel = toFS(turtle.cx - host.x, turtle.cz - host.z);
    let ang = Math.atan2(rel.s, rel.f);
    if (Math.abs(ang) < 0.75) ang = ang < 0 ? -0.95 : 0.95;
    const dirF = Math.cos(ang);
    const dirS = Math.sin(ang);
    const shore = shoreOf(dirF, dirS);
    let ax = 0;
    let az = 0;
    let yA = null;
    for (let inland = 9.4; inland >= 4.2; inland -= 0.6) {
      const f = dirF * (shore - inland);
      const s = dirS * (shore - inland);
      const w = worldFS(f, s);
      ax = host.x + w.x;
      az = host.z + w.z;
      const y = sampleGround(w.x, w.z);
      if (y != null && y > 0.55) { yA = y; break; }
      yA = y;
    }
    const dx = ax - turtle.cx;
    const dz = az - turtle.cz;
    const dist = Math.hypot(dx, dz) || 1;
    const tx = dx / dist;
    const tz = dz / dist;
    let bx = turtle.cx;
    let bz = turtle.cz;
    let yB = null;
    const radius = turtle.R || 19;
    for (let inset = 8.4; inset >= 3.2; inset -= 0.7) {
      bx = turtle.cx + tx * (radius - inset);
      bz = turtle.cz + tz * (radius - inset);
      const y = turtleGround(turtle, bx, bz);
      if (y != null && y > 0.25 && Math.hypot(bx - turtle.cx, bz - turtle.cz) < radius - 2) {
        yB = y;
        break;
      }
      yB = y;
    }
    return { ax: ax, az: az, bx: bx, bz: bz, turtle: turtle, terrainA: yA, terrainB: yB };
  }
  function bridgeDeckY(x, z) {
    if (!bridgeWalk) return null;
    const b = bridgeWalk;
    const dx = x - b.ax;
    const dz = z - b.az;
    const along = dx * b.ux + dz * b.uz;
    const side = dx * b.px + dz * b.pz;
    const lead = b.lead || 0;
    if (side < -1.05 || side > 1.05 || along < -lead || along > b.len + lead) return null;
    const ramp = b.ramp;
    const deck = b.deckY;
    const ease = (u) => { const t = u < 0 ? 0 : u > 1 ? 1 : u; return t * t * (3 - 2 * t); };
    if (along < ramp) return b.deckA + (deck - b.deckA) * ease((along + lead) / (ramp + lead));
    if (along > b.len - ramp) return b.deckB + (deck - b.deckB) * ease((b.len + lead - along) / (ramp + lead));
    return deck;
  }
  function placeSpan(K, lamb, root) {
    const ends = bridgeAnchors();
    if (!ends) return null;
    const dx = ends.bx - ends.ax;
    const dz = ends.bz - ends.az;
    const len = Math.hypot(dx, dz);
    if (len < 8) return null;
    const ux = dx / len;
    const uz = dz / len;
    const deckY = 3.45;
    const yA = ends.terrainA != null && ends.terrainA > 0.2 ? ends.terrainA : 0.7;
    const yB = ends.terrainB != null && ends.terrainB > 0.2 ? ends.terrainB : 0.7;
    const lead = 2.2;
    const toeY = (x, z, fallback) => {
      const y = sampleGround(x - host.x, z - host.z);
      return y != null && y > 0.2 ? y : fallback;
    };
    const deckA = toeY(ends.ax - ux * lead, ends.az - uz * lead, yA);
    const deckB = toeY(ends.bx + ux * lead, ends.bz + uz * lead, yB);
    const rise = Math.max(Math.abs(deckY - deckA), Math.abs(deckY - deckB));
    const ramp = Math.min(len * 0.36, Math.max(9, len * 0.26, rise / 0.14));
    const ease = (u) => { const t = u < 0 ? 0 : u > 1 ? 1 : u; return t * t * (3 - 2 * t); };
    const yAt = (along) => {
      if (along < ramp) return deckA + (deckY - deckA) * ease((along + lead) / (ramp + lead));
      if (along > len - ramp) return deckB + (deckY - deckB) * ease((len + lead - along) / (ramp + lead));
      return deckY;
    };
    const g = new K.Group();
    g.position.set((ends.ax + ends.bx) / 2, 0, (ends.az + ends.bz) / 2);
    g.rotation.y = Math.atan2(-dz, dx);
    const orange = lamb(0xc0362c);      // Authentic Golden Gate International Orange
    const dark = lamb(0x6e1a15);        // Deepened Art Deco recessed panel bays & stiffening truss contrast
    const concrete = lamb(0xc8c2b8);    // Chamfered pier fenders & flared anchorages
    const beaconMat = new K.Basic({ color: 0xff453a, fog: false });
    const lampMat = new K.Basic({ color: 0xfff0b8, fog: false });
    const deckPos = [];
    const deckIdx = [];
    const segs = 28;
    const halfW = 1.08;
    const span = len + lead * 2;
    for (let i = 0; i <= segs; i++) {
      const along = -lead + (span * i) / segs;
      const x = -len / 2 + along;
      const top = yAt(along);
      deckPos.push(x, top, -halfW, x, top, halfW, x, top - 0.42, -halfW, x, top - 0.42, halfW);
    }
    for (let i = 0; i < segs; i++) {
      const a = i * 4;
      const b = a + 4;
      deckIdx.push(a, b, a + 1, b, b + 1, a + 1);
      deckIdx.push(a + 2, a + 3, b + 2, a + 3, b + 3, b + 2);
      deckIdx.push(a, a + 2, b, b, a + 2, b + 2);
      deckIdx.push(a + 1, b + 1, a + 3, b + 1, b + 3, a + 3);
    }
    const deckGeo = new K.Geo();
    deckGeo.setAttribute("position", new K.Attr(new Float32Array(deckPos), 3));
    deckGeo.setIndex(deckIdx);
    deckGeo.computeVertexNormals();
    g.add(new K.Mesh(deckGeo, lamb(0x3e4750)));
    const stripe = (z, width, color, lift) => {
      const pos = [];
      const idx = [];
      for (let i = 0; i <= segs; i++) {
        const along = -lead + (span * i) / segs;
        const x = -len / 2 + along;
        const y = yAt(along) + lift;
        pos.push(x, y, z - width, x, y, z + width);
      }
      for (let i = 0; i < segs; i++) {
        const a = i * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
      const geo = new K.Geo();
      geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      g.add(new K.Mesh(geo, lamb(color)));
    };
    stripe(0, 0.11, 0xf0c43a, 0.08);
    stripe(-0.86, 0.045, 0xf4f1ea, 0.025);
    stripe(0.86, 0.045, 0xf4f1ea, 0.025);
    [-halfW + 0.02, halfW - 0.02].forEach((z) => {
      const railPos = [];
      const railIdx = [];
      const railAlong = [];
      for (let i = 0; i <= segs; i++) {
        const along = -lead + (span * i) / segs;
        if (along < 2.6 || along > len - 2.6) continue;
        railAlong.push(along);
      }
      railAlong.forEach((along) => {
        const x = -len / 2 + along;
        const y = yAt(along) + 0.78;
        railPos.push(x, y, z - 0.05, x, y, z + 0.05, x, y + 0.12, z - 0.05, x, y + 0.12, z + 0.05);
      });
      for (let i = 0; i < railAlong.length - 1; i++) {
        const a = i * 4;
        const b = a + 4;
        railIdx.push(a + 2, b + 2, a + 3, b + 2, b + 3, a + 3);
        railIdx.push(a, a + 2, b, b, a + 2, b + 2);
      }
      const railGeo = new K.Geo();
      railGeo.setAttribute("position", new K.Attr(new Float32Array(railPos), 3));
      railGeo.setIndex(railIdx);
      railGeo.computeVertexNormals();
      g.add(new K.Mesh(railGeo, orange));
      for (let i = 0; i < railAlong.length; i += 2) {
        const along = railAlong[i];
        const post = new K.Mesh(new K.Box(0.09, 0.86, 0.09), orange);
        post.position.set(-len / 2 + along, yAt(along) + 0.43, z);
        g.add(post);
      }
    });
    // JOH-60: Batched Art Deco Golden Gate Bridge (merged by material for low draw count)
    function makeBuf() { return { pos: [], idx: [] }; }
    function addBox(buf, cx, cy, cz, sx, sy, sz) {
      const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
      const o = buf.pos.length / 3;
      const v = [
        [cx - hx, cy - hy, cz - hz], [cx + hx, cy - hy, cz - hz],
        [cx + hx, cy + hy, cz - hz], [cx - hx, cy + hy, cz - hz],
        [cx - hx, cy - hy, cz + hz], [cx + hx, cy - hy, cz + hz],
        [cx + hx, cy + hy, cz + hz], [cx - hx, cy + hy, cz + hz]
      ];
      for (let i = 0; i < 8; i++) buf.pos.push(v[i][0], v[i][1], v[i][2]);
      buf.idx.push(
        o + 0, o + 2, o + 1, o + 0, o + 3, o + 2,
        o + 4, o + 5, o + 6, o + 4, o + 6, o + 7,
        o + 0, o + 4, o + 7, o + 0, o + 7, o + 3,
        o + 1, o + 2, o + 6, o + 1, o + 6, o + 5,
        o + 3, o + 7, o + 6, o + 3, o + 6, o + 2,
        o + 0, o + 1, o + 5, o + 0, o + 5, o + 4
      );
    }
    function addOctPier(buf, cx, y0, y1, cz, rx, rz) {
      const sides = 8;
      const base = buf.pos.length / 3;
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const px = cx + Math.cos(a) * rx;
        const pz = cz + Math.sin(a) * rz;
        buf.pos.push(px, y0, pz, px, y1, pz);
      }
      const topC = buf.pos.length / 3;
      buf.pos.push(cx, y1, cz);
      for (let i = 0; i < sides; i++) {
        const n = (i + 1) % sides;
        const a0 = base + i * 2, a1 = a0 + 1;
        const b0 = base + n * 2, b1 = b0 + 1;
        buf.idx.push(a0, b0, b1, a0, b1, a1);
        buf.idx.push(a1, b1, topC);
      }
    }
    function addStrut(buf, x0, y0, z0, x1, y1, z1, r, sides) {
      const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
      const d = Math.hypot(dx, dy, dz) || 1;
      const tx = dx / d, ty = dy / d, tz = dz / d;
      const ax = Math.abs(ty) < 0.9 ? 0 : 1, ay = Math.abs(ty) < 0.9 ? 1 : 0, az = 0;
      let ux = ty * az - tz * ay, uy = tz * ax - tx * az, uz = tx * ay - ty * ax;
      const ul = Math.hypot(ux, uy, uz) || 1;
      ux /= ul; uy /= ul; uz /= ul;
      const vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux;
      const base = buf.pos.length / 3;
      for (let i = 0; i < sides; i++) {
        const ang = (i / sides) * Math.PI * 2;
        const ca = Math.cos(ang) * r, sa = Math.sin(ang) * r;
        const ox = ux * ca + vx * sa, oy = uy * ca + vy * sa, oz = uz * ca + vz * sa;
        buf.pos.push(x0 + ox, y0 + oy, z0 + oz, x1 + ox, y1 + oy, z1 + oz);
      }
      for (let i = 0; i < sides; i++) {
        const n = (i + 1) % sides;
        const a0 = base + i * 2, a1 = a0 + 1;
        const b0 = base + n * 2, b1 = b0 + 1;
        buf.idx.push(a0, a1, b1, a0, b1, b0);
      }
    }
    function finishBuf(buf, mat, name) {
      if (!buf.idx.length) return null;
      const geo = new K.Geo();
      geo.setAttribute("position", new K.Attr(new Float32Array(buf.pos), 3));
      geo.setIndex(buf.idx);
      geo.computeVertexNormals();
      const mesh = new K.Mesh(geo, mat);
      if (name) mesh.name = name;
      g.add(mesh);
      return mesh;
    }

    const bOrange = makeBuf();
    const bDark = makeBuf();
    const bConc = makeBuf();
    const bAbut = makeBuf();
    const towerX = len * 0.22;
    const towerTop = deckY + 8.6;
    const legBottom = -0.35;
    const top = towerTop - 0.35;
    const beaconPos = [];
    const lampPos = [];

    // 1. Art Deco stepped twin towers + concrete octagonal pier fenders
    [-towerX, towerX].forEach((x) => {
      // Chamfered octagonal concrete fender grounded below waterline (-0.65 -> +0.85) + cap lip
      addOctPier(bConc, x, -0.65, 0.85, 0, 1.05, 2.05);
      addOctPier(bConc, x, 0.85, 1.02, 0, 0.94, 1.92);
      // Lower pier shaft up to deck plinth
      addBox(bConc, x, (0.95 + deckY - 0.25) * 0.5, 0, 0.72, Math.max(0.4, deckY - 1.2), 2.86);

      // 3 stepped Art Deco setbacks on each vertical tower leg
      const tiers = [
        [legBottom, deckY + 2.0, 0.42],
        [deckY + 2.0, deckY + 4.35, 0.34],
        [deckY + 4.35, deckY + 6.55, 0.27],
        [deckY + 6.55, towerTop, 0.21]
      ];
      [-1.08, 1.08].forEach((z) => {
        tiers.forEach(([y0, y1, w]) => {
          addBox(bOrange, x, (y0 + y1) * 0.5, z, w, y1 - y0, w);
        });
        // Recessed vertical Art Deco channel fluting on outer faces
        addBox(bDark, x, (deckY + 0.2 + towerTop - 0.45) * 0.5, z + (z > 0 ? 0.14 : -0.14), 0.12, towerTop - deckY - 0.65, 0.08);
        // Saddle cap crowning each tower leg
        addBox(bDark, x, towerTop + 0.08, z, 0.32, 0.18, 0.34);
        beaconPos.push([x, towerTop + 0.28, z]);
        lampPos.push([x, deckY + 1.45, z * 0.92]);
      });

      // 4 horizontal Art Deco cross-bracing struts + recessed dark panel bays
      [deckY + 1.75, deckY + 3.65, deckY + 5.75, towerTop - 0.62].forEach((y, i) => {
        const h = i === 3 ? 0.44 : 0.32 - i * 0.03;
        const d = i === 3 ? 0.30 : 0.24;
        addBox(bOrange, x, y, 0, d, h, 2.24);
        addBox(bDark, x, y, 0, d + 0.05, h * 0.52, 1.64);
      });
      // Angled portal knee-braces between deck and first strut
      [-1, 1].forEach((side) => {
        addStrut(bOrange, x, deckY + 0.55, side * 1.02, x, deckY + 1.72, side * 0.48, 0.09, 4);
      });
    });

    // 2. Under-deck steel stiffening truss chords & rhythmic vertical posts (no flat gap under road)
    const trussBotOff = 0.88;
    const trussSteps = Math.max(10, Math.round(len / 2.4));
    [-halfW + 0.05, halfW - 0.05].forEach((z) => {
      for (let i = 0; i < trussSteps; i++) {
        const a0 = -lead + (span * i) / trussSteps;
        const a1 = -lead + (span * (i + 1)) / trussSteps;
        const x0 = -len / 2 + a0, x1 = -len / 2 + a1;
        const y0 = yAt(a0) - 0.42, y1 = yAt(a1) - 0.42;
        addStrut(bDark, x0, y0 - trussBotOff + 0.42, z, x1, y1 - trussBotOff + 0.42, z, 0.06, 4);
        addStrut(bDark, x0, y0, z, x0, y0 - trussBotOff + 0.42, z, 0.045, 4);
        if (i % 2 === 0) {
          addStrut(bDark, x0, y0 - trussBotOff + 0.42, z, x1, y1, z, 0.038, 4);
        } else {
          addStrut(bDark, x0, y0, z, x1, y1 - trussBotOff + 0.42, z, 0.038, 4);
        }
      }
    });

    // 3. True parabolic catenary 3D hex suspension cables & 4-sided vertical suspenders
    const mainSag = Math.max(1.8, towerX * 0.58);
    const catenaryY = (u, yL, yR, sag) => {
      const lin = yL + (yR - yL) * u;
      return lin - sag * (1 - (2 * u - 1) * (2 * u - 1));
    };
    function addCable(z, x0, y0, x1, y1, sag, segN) {
      for (let i = 0; i < segN; i++) {
        const u0 = i / segN, u1 = (i + 1) / segN;
        const sx0 = x0 + (x1 - x0) * u0, sx1 = x0 + (x1 - x0) * u1;
        const sy0 = catenaryY(u0, y0, y1, sag), sy1 = catenaryY(u1, y0, y1, sag);
        addStrut(bOrange, sx0, sy0, z, sx1, sy1, z, 0.085, 6);
      }
    }
    [-1.08, 1.08].forEach((z) => {
      addCable(z, -len / 2 + 0.55, deckA + 0.92, -towerX, top, 0.72, 10);
      addCable(z, -towerX, top, towerX, top, mainSag, 16);
      addCable(z, towerX, top, len / 2 - 0.55, deckB + 0.92, 0.72, 10);
      const steps = Math.max(8, Math.round(towerX * 1.4));
      for (let i = 1; i < steps; i++) {
        const u = i / steps;
        const x = -towerX + u * towerX * 2;
        const y = catenaryY(u, top, top, mainSag);
        if (y - deckY < 0.45) continue;
        addStrut(bOrange, x, deckY + 0.22, z, x, y, z, 0.028, 4);
      }
    });

    // Subtle mid-span warm deck lamps (no dynamic shadow lights)
    [-towerX * 0.5, 0, towerX * 0.5].forEach((x) => {
      [-halfW + 0.02, halfW - 0.02].forEach((z) => {
        lampPos.push([x, deckY + 1.08, z]);
      });
    });

    // 4. Flared Art Deco concrete anchorages seated firmly into both abutments (separate mesh so rally hide keeps tower piers visible)
    [[-len / 2 + 0.35, deckA], [len / 2 - 0.35, deckB]].forEach((end) => {
      [-1, 1].forEach((side) => {
        const az = side * 1.24;
        addBox(bAbut, end[0], end[1] - 0.12, az, 1.85, 1.25, 0.54);
        addBox(bAbut, end[0], end[1] + 0.56, az, 1.42, 0.28, 0.42);
      });
    });

    // Flush batched bridge groups (keep v51-abutment solely on anchorage blocks for rally camera fade)
    finishBuf(bOrange, orange, "v51-goldengate-orange");
    finishBuf(bDark, dark, "v51-goldengate-truss");
    finishBuf(bConc, concrete, "v51-goldengate-piers");
    finishBuf(bAbut, concrete, "v51-abutment");

    // 5. Merged aviation beacons & warm deck lamp globes (2 tiny Basic draw calls total)
    const bBeacons = makeBuf();
    beaconPos.forEach(([bx, by, bz]) => addOctPier(bBeacons, bx, by - 0.11, by + 0.11, bz, 0.12, 0.12));
    finishBuf(bBeacons, beaconMat, "v51-goldengate-beacons");
    const bLamps = makeBuf();
    lampPos.forEach(([lx, ly, lz]) => addOctPier(bLamps, lx, ly - 0.09, ly + 0.09, lz, 0.10, 0.10));
    finishBuf(bLamps, lampMat, "v51-goldengate-lamps");
    root.add(g);
    bridgeWalk = {
      ax: ends.ax, az: ends.az, bx: ends.bx, bz: ends.bz,
      ux: ux, uz: uz, px: -uz, pz: ux,
      len: len, deckY: deckY, ramp: ramp, lead: lead,
      terrainA: deckA, terrainB: deckB, deckA: deckA, deckB: deckB,
      mesh: g
    };
    g.userData.span = bridgeWalk;
    g.userData.role = "gate";
    if (CA.obstacles) {
      for (let t = 2.4; t <= len - 2.4; t += 0.5) {
        [-1.22, 1.22].forEach((side) => {
          CA.obstacles.push({
            x: ends.ax + ux * t + (-uz) * side,
            z: ends.az + uz * t + ux * side,
            r: 0.34
          });
        });
      }
    }
    return g;
  }
  function dressMonuments(K, root, lamb) {
    const makers = {
      bell: () => bellMesh(K, lamb),
      alamo: () => alamoMesh(K, lamb),
      arch: () => archMesh(K, lamb),
      liberty: () => statueMesh(K, lamb),
      needle: () => needleMesh(K, lamb),
      washington: () => washingtonMesh(K, lamb),
      rushmore: () => rushmoreMesh(K, lamb),
      gate: () => bridgeMesh(K, lamb)
    };
    const spots = {
      liberty: [LIBERTY_F, LIBERTY_S, 0],
      arch: [24.2, 0.2, 0],
      bell: [20.4, 3.2, 0],
      alamo: [9.4, 21.2, 0],
      needle: [15.2, 10.4, 0],
      washington: [5.2, -21.4, 0],
      rushmore: [-1.4, -1.5, 2.4]
    };
    BANK.landmarks.forEach((lm) => {
      let mesh = null;
      if (lm.id === "gate") mesh = placeSpan(K, lamb, root);
      if (!mesh) mesh = makers[lm.id]();
      const at = spots[lm.id] || [0, 0, 0];
      if (lm.id === "rushmore") {
        seatRushmore(mesh);
        root.add(mesh);
        mesh.userData.role = "rushmore";
      } else if (lm.id !== "gate") place(root, mesh, at[0], at[1], at[2] || 0);
      if (lm.id === "alamo") mesh.userData.role = "alamo";
      if (lm.id === "liberty" || lm.id === "alamo" || lm.id === "bell" || lm.id === "needle" || lm.id === "washington") mesh.rotation.y = lay.yaw;
      if (lm.id === "arch") {
        mesh.rotation.y = lay.yaw;
        mesh.scale.setScalar(3.08);
        mesh.userData.role = "arch";
      }
      if (lm.id === "needle") mesh.scale.setScalar(2.2);
      if (lm.id === "washington") mesh.scale.setScalar(2.78);
      if (lm.id === "liberty") {
        mesh.scale.setScalar(1.594);
        mesh.userData.role = "liberty";
      }
      if (lm.id === "alamo") {
        mesh.scale.setScalar(2.28);
        const side = lay.rx * 6.4 + lay.fx * 5.6;
        const sideZ = lay.rz * 6.4 + lay.fz * 5.6;
        const base = new K.Mesh(new K.Box(1.5, 0.28, 0.7), lamb(0xb7aa96));
        base.position.set(mesh.position.x + side, mesh.position.y + 0.14, mesh.position.z + sideZ);
        const post = new K.Mesh(new K.Box(0.22, 0.85, 0.22), lamb(0x8d7b66));
        post.position.set(mesh.position.x + side, mesh.position.y + 0.62, mesh.position.z + sideZ);
        const slab = new K.Mesh(new K.Box(2.4, 1.35, 0.1), new K.Lambert({ map: alamoPlaqueTex(K), color: 0xffffff }));
        slab.position.set(mesh.position.x + side, mesh.position.y + 1.45, mesh.position.z + sideZ);
        slab.rotation.y = lay.yaw;
        base.name = "v51-alamo-plaque";
        post.name = "v51-alamo-plaque";
        slab.name = "v51-alamo-plaque";
        root.add(base);
        root.add(post);
        root.add(slab);
        alamoAnchor = {
          x: mesh.position.x + lay.fx * 1.4,
          z: mesh.position.z + lay.fz * 1.4,
          fx: lay.fx, fz: lay.fz, rx: lay.rx, rz: lay.rz
        };
      }
      mesh.name = "v51-monument";
      mesh.userData.monumentId = lm.id;
      mesh.visible = lm.id === "gate" || lm.id === "rushmore" ? true : !!bag().landmarks[lm.id];
      monuments[lm.id] = mesh;
      const shade = new K.Mesh(new K.Circle(1.3, 12), new K.Basic({ color: 0x14301c, transparent: true, opacity: 0.22, depthWrite: false }));
      shade.rotation.x = -Math.PI / 2;
      shade.position.set(mesh.position.x, mesh.position.y + 0.03, mesh.position.z);
      shade.visible = mesh.visible && lm.id !== "rushmore";
      shade.userData.nofade = 1;
      if (lm.id === "liberty") shade.scale.setScalar(2.4);
      if (lm.id !== "rushmore") {
        root.add(shade);
        mesh.userData.shade = shade;
      }
    });
    dressLibertyIslet(K, root, lamb);
  }
  function dressLibertyIslet(K, root, lamb) {
    const grassY = 0.92 * GROW;
    const dockY = 0.52 * GROW;
    const center = worldFS(LIBERTY_F, LIBERTY_S);
    const grass = new K.Mesh(new K.Circle(LIBERTY_R * GROW, 22), lamb(0x3c8f46));
    grass.rotation.x = -Math.PI / 2;
    grass.position.set(host.x + center.x, grassY + 0.02, host.z + center.z);
    grass.name = "v51-liberty-islet";
    grass.userData.nofade = 1;
    root.add(grass);
    const sand = new K.Mesh(new K.Circle(LIBERTY_R * GROW * 1.42, 28), lamb(0xe6d2a2));
    sand.rotation.x = -Math.PI / 2;
    sand.position.set(host.x + center.x, grassY - 0.06, host.z + center.z);
    sand.name = "v51-liberty-sand";
    sand.userData.nofade = 1;
    root.add(sand);
    const rockMat = lamb(0x8d8478);
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + 0.35;
      const approach = Math.atan2(30 - LIBERTY_S, 12 - LIBERTY_F);
      const away = Math.atan2(60.5 - LIBERTY_S, 19.4 - LIBERTY_F);
      const turn = Math.atan2(Math.sin(ang - approach), Math.cos(ang - approach));
      const turnB = Math.atan2(Math.sin(ang - away), Math.cos(ang - away));
      if (Math.abs(turn) < 0.55 || Math.abs(turnB) < 0.45) continue;
      const rock = new K.Mesh(new K.Sphere(0.32 + (i % 3) * 0.1, 6, 5), rockMat);
      rock.scale.set(1.15, 0.58, 0.95);
      const at = worldFS(LIBERTY_F + Math.cos(ang) * (LIBERTY_R * 1.2), LIBERTY_S + Math.sin(ang) * (LIBERTY_R * 1.2));
      rock.position.set(host.x + at.x, grassY + 0.02, host.z + at.z);
      rock.name = "v51-liberty-rock";
      rock.userData.nofade = 1;
      root.add(rock);
    }
    const pos = [];
    const idx = [];
    function quad(a, b, c, d) {
      const o = pos.length / 3;
      [a, b, c, d].forEach((p) => pos.push(p[0], p[1], p[2]));
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    function box(cx, cy, cz, w, h, d, yaw) {
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      const hx = w / 2;
      const hy = h / 2;
      const hz = d / 2;
      const p = (x, y, z) => [cx + x * c - z * s, cy + y, cz + x * s + z * c];
      const v = [
        p(-hx, -hy, -hz), p(hx, -hy, -hz), p(hx, hy, -hz), p(-hx, hy, -hz),
        p(-hx, -hy, hz), p(hx, -hy, hz), p(hx, hy, hz), p(-hx, hy, hz)
      ];
      [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]].forEach((f) => {
        quad(v[f[0]], v[f[1]], v[f[2]], v[f[3]]);
      });
    }
    function clipSpan(ax, as, bx, bs) {
      const cx = LIBERTY_F;
      const cs = LIBERTY_S;
      const r = LIBERTY_R;
      const dx = bx - ax;
      const ds = bs - as;
      const fx = ax - cx;
      const fs = as - cs;
      const a = dx * dx + ds * ds;
      const b = 2 * (fx * dx + fs * ds);
      const c = fx * fx + fs * fs - r * r;
      const disc = b * b - 4 * a * c;
      if (disc <= 0 || a < 1e-6) return [ax, as, bx, bs];
      const root = Math.sqrt(disc);
      let t0 = (-b - root) / (2 * a);
      let t1 = (-b + root) / (2 * a);
      if (t0 > t1) { const swap = t0; t0 = t1; t1 = swap; }
      if (Math.hypot(fx, fs) > r) {
        if (t0 > 0.02 && t0 < 0.98) return [ax, as, ax + dx * t0, as + ds * t0];
        return [ax, as, bx, bs];
      }
      if (t1 > 0.02 && t1 < 0.98) return [ax + dx * t1, as + ds * t1, bx, bs];
      return [ax, as, bx, bs];
    }
    function backoff(ax, as, bx, bs) {
      const da = Math.hypot(ax - LIBERTY_F, as - LIBERTY_S);
      const db = Math.hypot(bx - LIBERTY_F, bs - LIBERTY_S);
      const pad = 1.8;
      if (db <= da) {
        const dx = ax - bx;
        const ds = as - bs;
        const len = Math.hypot(dx, ds) || 1;
        return [ax, as, bx + dx / len * pad, bs + ds / len * pad];
      }
      const dx = bx - ax;
      const ds = bs - as;
      const len = Math.hypot(dx, ds) || 1;
      return [ax + dx / len * pad, as + ds / len * pad, bx, bs];
    }
    function spanBoxes(ax, az, bx, bz, y0, y1, n, wide) {
      const ends = backoff.apply(null, clipSpan(ax, az, bx, bz));
      ax = ends[0];
      az = ends[1];
      bx = ends[2];
      bz = ends[3];
      const wa = worldFS(ax, az);
      const wb = worldFS(bx, bz);
      const dx = wb.x - wa.x;
      const dz = wb.z - wa.z;
      const len = Math.hypot(dx, dz) || 1;
      const yaw = Math.atan2(-dx / len, dz / len);
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const y = y0 + (y1 - y0) * t;
        box(host.x + wa.x + dx * t, y, host.z + wa.z + dz * t, wide, 0.1, len / n * 1.05, yaw);
      }
    }
    spanBoxes(BRIDGE_A[0], BRIDGE_A[1], BRIDGE_B[0], BRIDGE_B[1], dockY, grassY, 10, 1.7);
    spanBoxes(PIER_A[0], PIER_A[1], PIER_B[0], PIER_B[1], grassY - 0.08, dockY, 4, 1.35);
    const end = worldFS(PIER_B[0], PIER_B[1]);
    libertyDock = { x: host.x + end.x, z: host.z + end.z };
    window.__libertyDock = libertyDock;
    window.CADocks = window.CADocks || [];
    window.CADocks.push({ id: "liberty", boat: { x: libertyDock.x, z: libertyDock.z, yaw: 0 }, land: { x: host.land.x, z: host.land.z }, reach: 9, yaw: 0 });
    const pier = backoff.apply(null, clipSpan(PIER_A[0], PIER_A[1], PIER_B[0], PIER_B[1]));
    const midF = pier[0] * 0.25 + pier[2] * 0.75;
    const midS = pier[1] * 0.25 + pier[3] * 0.75;
    [-0.7, 0.7].forEach((side) => {
      const pile = worldFS(midF - side * 0.95, midS + side * 0.3);
      box(host.x + pile.x, dockY - 0.45, host.z + pile.z, 0.16, 1.1, 0.16, 0);
    });
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const deck = new K.Mesh(geo, lamb(0xb57a3a));
    deck.name = "v51-liberty-bridge";
    deck.userData.nofade = 1;
    root.add(deck);
  }
  function bellMesh(K, lamb) {
    const g = new K.Group();
    const wood = lamb(0x6d4c41);
    const brass = lamb(0xd4a017);
    [-0.85, 0.85].forEach((x) => {
      const post = new K.Mesh(new K.Cyl(0.09, 0.11, 2.6, 6), wood);
      post.position.set(x, 1.3, 0);
      g.add(post);
    });
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      const a = Math.PI * (1 - t);
      const beam = new K.Mesh(new K.Box(0.34, 0.16, 0.2), wood);
      beam.position.set(Math.cos(a) * 0.85, 2.55 + Math.sin(a) * 0.55, 0);
      g.add(beam);
    }
    const body = lathe(K, [[0.18, 2.15], [0.28, 1.95], [0.42, 1.7], [0.62, 1.15], [0.72, 0.55], [0.6, 0.28]], 14, brass);
    g.add(body);
    const lip = new K.Mesh(new K.Torus(0.62, 0.07, 6, 16), lamb(0xb8860b));
    lip.rotation.x = Math.PI / 2;
    lip.position.y = 0.32;
    g.add(lip);
    const crack = new K.Mesh(new K.Box(0.05, 0.7, 0.08), lamb(0x3e2723));
    crack.position.set(0.18, 0.7, 0.58);
    crack.rotation.z = 0.18;
    g.add(crack);
    const clapper = new K.Mesh(new K.Sphere(0.1, 6, 5), lamb(0x5d4037));
    clapper.position.y = 1.15;
    g.add(clapper);
    const roof = new K.Mesh(new K.Box(2.3, 0.12, 1.35), lamb(0x8d6e63));
    roof.position.y = 3.2;
    g.add(roof);
    return g;
  }
  function photoTex(K, img, key) {
    photoTex.cache = photoTex.cache || {};
    if (photoTex.cache[key]) return photoTex.cache[key];
    const c = document.createElement("canvas");
    const side = 1024;
    c.width = side;
    c.height = side;
    c.getContext("2d").drawImage(img, 0, 0, side, side);
    const tex = new K.CanvasTex(c);
    tex.wrapS = 1000;
    tex.wrapT = 1000;
    tex.needsUpdate = true;
    photoTex.cache[key] = tex;
    return tex;
  }
  function alamoStoneTex(K) {
    if (limestonePhoto) {
      const c = document.createElement("canvas");
      c.width = 1024;
      c.height = 1024;
      const g = c.getContext("2d");
      g.drawImage(limestonePhoto, 0, 0, 1024, 1024);
      for (let i = 0; i < 70; i++) {
        g.fillStyle = i % 2 ? "rgba(92,68,40,0.2)" : "rgba(255,246,226,0.14)";
        g.fillRect((i * 53) % 1024, (i * 31) % 1024, 36 + (i % 6) * 10, 16);
      }
      const tex = new K.CanvasTex(c);
      tex.wrapS = 1000;
      tex.wrapT = 1000;
      tex.needsUpdate = true;
      return tex;
    }
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const g = c.getContext("2d");
    g.fillStyle = "#e4d3b4";
    g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = i % 3 ? "rgba(120,96,64,0.22)" : "rgba(255,248,230,0.28)";
      g.fillRect((i * 37) % 128, (i * 19) % 128, 10 + (i % 5), 6);
    }
    g.strokeStyle = "rgba(110,88,60,0.35)";
    g.lineWidth = 2;
    for (let y = 16; y < 128; y += 22) g.strokeRect(0, y, 128, 18);
    const tex = new K.CanvasTex(c);
    tex.needsUpdate = true;
    return tex;
  }
  function alamoMesh(K, lamb) {
    const g = new K.Group();
    const stone = new K.Lambert({ map: alamoStoneTex(K), color: limestonePhoto ? 0xe4d2b4 : 0xffffff });
    const trim = lamb(0xd8c6a6);
    const wall = new K.Mesh(new K.Box(5.5, 2.7, 0.72), stone);
    wall.position.y = 1.35;
    g.add(wall);
    const course = new K.Mesh(new K.Box(5.7, 0.46, 0.84), lamb(0x7a6248));
    course.position.set(0, 0.23, 0.02);
    g.add(course);
    const cornice = new K.Mesh(new K.Box(5.8, 0.14, 0.95), trim);
    cornice.position.y = 2.78;
    g.add(cornice);
    const camelN = 16;
    const camelBase = 2.84;
    for (let i = 0; i < camelN; i++) {
      const u = ((i + 0.5) / camelN) * 2 - 1;
      const bell = Math.pow(Math.cos(u * Math.PI * 0.5), 0.8);
      const h = Math.max(0.12, Math.round((0.08 + bell * 1.25) / 0.16) * 0.16);
      const block = new K.Mesh(new K.Box(4.3 / camelN, h, 0.36), stone);
      block.position.set(u * 2.05, camelBase + h * 0.5, 0.04);
      g.add(block);
    }
    [-1.42, 1.42].forEach((x) => {
      const scroll = new K.Mesh(new K.Sphere(0.18, 8, 6), trim);
      scroll.scale.set(1.15, 0.72, 0.8);
      scroll.position.set(x, 2.96, 0.12);
      g.add(scroll);
    });
    [-1.38, -0.58, 0.58, 1.38].forEach((x) => {
      const col = new K.Mesh(new K.Cyl(0.1, 0.12, 2.28, 8), trim);
      col.position.set(x, 1.18, 0.22);
      g.add(col);
      const cap = new K.Mesh(new K.Box(0.28, 0.08, 0.22), trim);
      cap.position.set(x, 2.34, 0.34);
      g.add(cap);
      const foot = new K.Mesh(new K.Box(0.26, 0.08, 0.22), trim);
      foot.position.set(x, 0.08, 0.34);
      g.add(foot);
    });
    [-1.55, 1.55].forEach((x) => {
      const niche = new K.Mesh(new K.Box(0.38, 0.62, 0.1), lamb(0x4e3b2c));
      niche.position.set(x, 2.05, 0.4);
      g.add(niche);
      const crown = new K.Mesh(new K.Sphere(0.2, 10, 8), lamb(0x4e3b2c));
      crown.scale.set(1, 0.72, 0.4);
      crown.position.set(x, 2.36, 0.4);
      g.add(crown);
    });
    const door = new K.Mesh(new K.Box(0.72, 1.25, 0.14), lamb(0x5a3a28));
    door.position.set(0, 0.64, 0.46);
    g.add(door);
    for (let i = 0; i <= 6; i++) {
      const a = Math.PI * (i / 6);
      const voussoir = new K.Mesh(new K.Box(0.16, 0.14, 0.12), lamb(0x4a3022));
      voussoir.position.set(Math.cos(a) * 0.42, 1.26 + Math.sin(a) * 0.4, 0.5);
      voussoir.rotation.z = a - Math.PI / 2;
      g.add(voussoir);
    }
    const step = new K.Mesh(new K.Box(2.5, 0.16, 1.1), lamb(0xd9c7aa));
    step.position.set(0, 0.08, 0.9);
    g.add(step);
    return g;
  }
  function cable(K, mat, x0, y0, x1, y1, z) {
    const parts = [];
    const n = 10;
    for (let i = 0; i < n; i++) {
      const t0 = i / n;
      const t1 = (i + 1) / n;
      const ax = x0 + (x1 - x0) * t0;
      const bx = x0 + (x1 - x0) * t1;
      const ay = y0 + (y1 - y0) * t0;
      const by = y0 + (y1 - y0) * t1;
      const len = Math.hypot(bx - ax, by - ay);
      const seg = new K.Mesh(new K.Cyl(0.035, 0.035, len * 1.08, 5), mat);
      seg.position.set((ax + bx) / 2, (ay + by) / 2, z);
      seg.rotation.z = Math.atan2(bx - ax, by - ay);
      parts.push(seg);
    }
    return parts;
  }
  function archMesh(K, lamb) {
    const g = new K.Group();
    const steel = new K.Lambert({ color: 0xe7eef2, emissive: 0xb7c4ce, emissiveIntensity: 0.35, side: 2 });
    const span = 7.78;
    const height = 8.4;
    const n = 40;
    const a = span / 2.35;
    const xMax = span / 2;
    const coshE = Math.cosh(xMax / a);
    const yAt = (x) => (coshE - Math.cosh(x / a)) / (coshE - 1) * height;
    const frames = [];
    for (let i = 0; i <= n; i++) {
      const x = -xMax + (span * i) / n;
      const y = yAt(x);
      const dx = 0.05;
      const dy = yAt(Math.min(xMax, x + dx)) - yAt(Math.max(-xMax, x - dx));
      const len = Math.hypot(dx * 2, dy) || 1;
      const tx = (dx * 2) / len;
      const ty = dy / len;
      const thick = 0.82 * (1 - y / height) + 0.2;
      frames.push({ x: x, y: y, nx: -ty, ny: tx, w: thick * 0.5, d: thick * 0.32 });
    }
    const pos = [];
    const idx = [];
    frames.forEach((f) => {
      const pts = [
        [f.x + f.nx * f.w, f.y + f.ny * f.w, f.d],
        [f.x + f.nx * f.w, f.y + f.ny * f.w, -f.d],
        [f.x - f.nx * f.w, f.y - f.ny * f.w, -f.d],
        [f.x - f.nx * f.w, f.y - f.ny * f.w, f.d]
      ];
      pts.forEach((p) => pos.push(p[0], p[1], p[2]));
    });
    for (let i = 1; i <= n; i++) {
      const b = i * 4;
      const a0 = b - 4;
      for (let k = 0; k < 4; k++) {
        const k2 = (k + 1) % 4;
        idx.push(a0 + k, b + k, b + k2, a0 + k, b + k2, a0 + k2);
      }
    }
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const tube = new K.Mesh(geo, steel);
    tube.castShadow = true;
    g.add(tube);
    [-xMax, xMax].forEach((x) => {
      const pad = new K.Mesh(new K.Box(0.7, 0.16, 0.55), steel);
      pad.position.set(x, 0.08, 0);
      g.add(pad);
    });
    return g;
  }
  function statueMesh(K, lamb) {
    const g = new K.Group();
    const copper = lamb(0x3f9d6e);
    copper.side = 2;
    const copperDeep = lamb(0x2f7d52);
    const stone = lamb(0xd4cdc2);
    const stoneDark = lamb(0xb7b1a6);
    const fort = new K.Geo();
    const fp = [];
    const fi = [];
    const starN = 11;
    const starIn = 2.35;
    const starOut = 5.7;
    for (let i = 0; i < starN; i++) {
      const a0 = (i / starN) * Math.PI * 2;
      const a1 = ((i + 0.5) / starN) * Math.PI * 2;
      const a2 = ((i + 1) / starN) * Math.PI * 2;
      const b = fp.length / 3;
      [[0, 0], [Math.cos(a0) * starIn, Math.sin(a0) * starIn], [Math.cos(a1) * starOut, Math.sin(a1) * starOut], [Math.cos(a2) * starIn, Math.sin(a2) * starIn]].forEach((p) => {
        fp.push(p[0], 0.22, p[1]);
      });
      fi.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    fort.setAttribute("position", new K.Attr(new Float32Array(fp), 3));
    fort.setIndex(fi);
    fort.computeVertexNormals();
    const fortMat = lamb(0x9a9186);
    fortMat.side = 2;
    const fortMesh = new K.Mesh(fort, fortMat);
    fortMesh.castShadow = true;
    g.add(fortMesh);
    let y = 0;
    [[3.5, 0.34], [2.9, 0.28], [2.4, 0.24], [1.55, 0.18], [1.22, 1.9], [1.55, 0.18], [1.18, 0.16]].forEach((step, i) => {
      const block = new K.Mesh(new K.Box(step[0], step[1], step[0] * 0.92), i % 2 ? stoneDark : stone);
      block.position.y = y + step[1] / 2;
      y += step[1];
      block.castShadow = true;
      g.add(block);
    });
    const figure = new K.Group();
    figure.position.y = y;
    const robe = lathe(K, [[0.95, 0], [0.84, 0.35], [0.66, 0.9], [0.52, 1.45], [0.4, 1.9], [0.36, 2.25], [0.44, 2.7], [0.34, 3.05], [0.2, 3.25]], 12, copper);
    robe.castShadow = true;
    figure.add(robe);
    const fold = new K.Mesh(new K.Box(0.08, 2.4, 0.12), copperDeep);
    fold.position.set(0, 1.3, 0.5);
    figure.add(fold);
    const head = new K.Mesh(new K.Sphere(0.32, 12, 10), copper);
    head.position.set(0, 3.62, 0.02);
    head.scale.set(1, 1.12, 0.95);
    figure.add(head);
    const nose = new K.Mesh(new K.Box(0.06, 0.08, 0.08), copperDeep);
    nose.position.set(0, 3.58, 0.3);
    figure.add(nose);
    const band = new K.Mesh(new K.Cyl(0.34, 0.34, 0.1, 10), copper);
    band.position.y = 3.92;
    figure.add(band);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 - Math.PI / 2;
      const spike = new K.Mesh(new K.Cone(0.055, 0.62, 4), copper);
      spike.position.set(Math.cos(a) * 0.28, 4.28, Math.sin(a) * 0.28);
      spike.rotation.x = Math.sin(a) * 0.35;
      spike.rotation.z = -Math.cos(a) * 0.35;
      figure.add(spike);
    }
    const arm = new K.Mesh(new K.Cyl(0.08, 0.1, 1.55, 6), copper);
    arm.position.set(-0.48, 3.45, 0.22);
    arm.rotation.z = 0.22;
    arm.rotation.x = -0.15;
    figure.add(arm);
    const cup = new K.Mesh(new K.Cyl(0.16, 0.1, 0.16, 8), lamb(0xc9a227));
    cup.position.set(-0.62, 4.22, 0.32);
    const flame = new K.Mesh(new K.Cone(0.18, 0.55, 8), new K.Lambert({ color: 0xffe082, emissive: 0xffb300, emissiveIntensity: 1.1 }));
    flame.position.set(-0.62, 4.58, 0.32);
    figure.add(cup); figure.add(flame);
    const left = new K.Mesh(new K.Cyl(0.075, 0.09, 1.15, 6), copper);
    left.position.set(0.48, 2.15, 0.28);
    left.rotation.z = -0.7;
    left.rotation.x = 0.25;
    figure.add(left);
    const tablet = new K.Mesh(new K.Box(0.42, 0.72, 0.08), lamb(0xe7d7b0));
    tablet.position.set(0.78, 1.85, 0.42);
    tablet.rotation.y = -0.4;
    const tabletEdge = new K.Mesh(new K.Box(0.48, 0.78, 0.04), lamb(0xc4b48a));
    tabletEdge.position.copy(tablet.position);
    tabletEdge.position.z -= 0.04;
    tabletEdge.rotation.y = -0.4;
    figure.add(tabletEdge); figure.add(tablet);
    g.add(figure);
    return g;
  }
  function washingtonMesh(K, lamb) {
    const g = new K.Group();
    const stone = lamb(0xeceff1);
    const base = new K.Mesh(new K.Box(2.2, 0.4, 2.2), lamb(0xd7ccc8));
    base.position.y = 0.2;
    const shaft = new K.Mesh(new K.Cyl(0.42, 0.72, 7.2, 8), stone);
    shaft.position.y = 4;
    const cap = new K.Mesh(new K.Cone(0.4, 0.9, 8), stone);
    cap.position.y = 8.05;
    g.add(base); g.add(shaft); g.add(cap);
    return g;
  }
  function needleMesh(K, lamb) {
    const g = new K.Group();
    const shaft = new K.Mesh(new K.Cyl(0.08, 0.12, 2.4, 8), lamb(0xeceff1));
    shaft.position.y = 1.2;
    g.add(shaft);
    return g;
  }
  function cliffApron(s, t) {
    const face = cliffLine(s);
    const lipF = 1.48;
    const lip = crestHeight(lipF, s);
    const toeF = face + 2.05;
    const toeY = lowland(toeF, s);
    const toeH = toeY == null ? 1.2 : toeY / GROW;
    const span = Math.max(0.4, toeF - lipF);
    const f = lipF + span * t;
    const u = smoothstep(t);
    const back = crestHeight(lipF - 0.3, s);
    const m0 = (lip - back) / 0.3 * span;
    let h = lip * (1 - u) + toeH * u + t * (1 - t) * (1 - t) * m0;
    if (h > lip) h = lip;
    if (h < toeH) h = toeH;
    return { f: f, h: h, lip: lip, toeH: toeH, span: span };
  }
  function rushmoreFrame() {
    const s = 0.05;
    const t = 0.34;
    const mid = cliffApron(s, t);
    mid.s = s;
    const above = cliffApron(s, Math.max(0.05, t - 0.12));
    const drop = Math.max(0.4, above.h - mid.h);
    const run = Math.max(0.25, mid.f - above.f);
    const tilt = Math.min(1.15, 0.95 + Math.atan2(drop, run) * 0.08);
    const nf = Math.sin(tilt);
    let nx = lay.fx * nf;
    let ny = Math.cos(tilt);
    let nz = lay.fz * nf;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const w = worldFS(mid.f - 1.05, mid.s);
    return {
      x: host.x + w.x, y: mid.h * GROW, z: host.z + w.z,
      nx: nx, ny: ny, nz: nz,
      f: mid.f, s: mid.s, h: mid.h
    };
  }
  function seatRushmore(mesh) {
    const frame = mesh.userData.frame;
    const nx = frame.nx;
    const ny = frame.ny;
    const nz = frame.nz;
    let ux = -nx * ny;
    let uy = 1 - ny * ny;
    let uz = -nz * ny;
    const ul = Math.hypot(ux, uy, uz) || 1;
    ux /= ul; uy /= ul; uz /= ul;
    let rx = uy * nz - uz * ny;
    let ry = uz * nx - ux * nz;
    let rz = ux * ny - uy * nx;
    const rl = Math.hypot(rx, ry, rz) || 1;
    rx /= rl; ry /= rl; rz /= rl;
    if (rx * nz + rz * -nx < 0) { rx = -rx; ry = -ry; rz = -rz; ux = -ux; uy = -uy; uz = -uz; }
    mesh.position.set(frame.x, frame.y, frame.z);
    mesh.matrixAutoUpdate = false;
    const m = mesh.matrix.elements;
    m[0] = rx; m[1] = ry; m[2] = rz; m[3] = 0;
    m[4] = ux; m[5] = uy; m[6] = uz; m[7] = 0;
    m[8] = nx; m[9] = ny; m[10] = nz; m[11] = 0;
    m[12] = frame.x; m[13] = frame.y; m[14] = frame.z; m[15] = 1;
    mesh.matrixWorldNeedsUpdate = true;
  }
  function blurField(src, w, h) {
    const tmp = new Float32Array(src.length);
    const out = new Float32Array(src.length);
    const k = [0.15, 0.7, 0.15];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let acc = 0;
        for (let t = -1; t <= 1; t++) acc += src[y * w + Math.max(0, Math.min(w - 1, x + t))] * k[t + 1];
        tmp[y * w + x] = acc;
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let acc = 0;
        for (let t = -1; t <= 1; t++) acc += tmp[Math.max(0, Math.min(h - 1, y + t)) * w + x] * k[t + 1];
        out[y * w + x] = acc;
      }
    }
    return out;
  }
  function sampleField(field, w, h, u, v) {
    const x = Math.max(0, Math.min(w - 1.001, u * (w - 1)));
    const y = Math.max(0, Math.min(h - 1.001, v * (h - 1)));
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const tx = x - x0;
    const ty = y - y0;
    const i = (yy, xx) => field[yy * w + xx];
    return i(y0, x0) * (1 - tx) * (1 - ty) + i(y0, x0 + 1) * tx * (1 - ty) + i(y0 + 1, x0) * (1 - tx) * ty + i(y0 + 1, x0 + 1) * tx * ty;
  }
  const RUSH_POLY = [
    [18, 78], [32, 6], [165, 0], [214, 24], [262, 6],
    [328, 30], [356, 72], [408, 64], [456, 38],
    [498, 10], [586, 6], [598, 48], [592, 148],
    [528, 162], [390, 188], [70, 176], [14, 142]
  ];
  function headMask(w, h) {
    const pad = 48;
    const big = document.createElement("canvas");
    big.width = w + pad * 2;
    big.height = h + pad * 2;
    const bg = big.getContext("2d");
    bg.fillStyle = "#fff";
    bg.beginPath();
    RUSH_POLY.forEach((p, i) => {
      const x = p[0] + pad;
      const y = p[1] + pad;
      if (i) bg.lineTo(x, y);
      else bg.moveTo(x, y);
    });
    bg.closePath();
    bg.fill();
    const hard = document.createElement("canvas");
    hard.width = w;
    hard.height = h;
    const hg = hard.getContext("2d");
    hg.drawImage(big, pad, pad, w, h, 0, 0, w, h);
    const softC = document.createElement("canvas");
    softC.width = big.width;
    softC.height = big.height;
    const sg = softC.getContext("2d");
    sg.filter = "blur(24px)";
    sg.drawImage(big, 0, 0);
    const soft = document.createElement("canvas");
    soft.width = w;
    soft.height = h;
    const og = soft.getContext("2d");
    og.drawImage(softC, pad, pad, w, h, 0, 0, w, h);
    return { hard: hg.getImageData(0, 0, w, h).data, soft: og.getImageData(0, 0, w, h).data };
  }
  function gradeRushmore(img) {
    const masks = headMask(img.width, img.height);
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    const data = g.getImageData(0, 0, c.width, c.height).data;
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (masks.hard[i + 3] < 200) continue;
      sr += data[i];
      sg += data[i + 1];
      sb += data[i + 2];
      n++;
    }
    if (n) rushmoreTint = { r: sr / n / 255, g: sg / n / 255, b: sb / n / 255 };
  }
  function rushmoreMaps(img) {
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const raw = g.getImageData(0, 0, c.width, c.height);
    const data = raw.data;
    const masks = headMask(c.width, c.height);
    const rockR = rushmoreTint.r * 255;
    const rockG = rushmoreTint.g * 255;
    const rockB = rushmoreTint.b * 255;
    const maskField = new Float32Array(c.width * c.height);
    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        const p = (y * c.width + x) * 4;
        const edge = Math.min(x, y, c.width - 1 - x, c.height - 1 - y) / 22;
        let m = (masks.soft[p + 3] / 255) * (edge >= 1 ? 1 : edge);
        if (m < 0.05) m = 0;
        maskField[y * c.width + x] = m;
        data[p] = data[p] * m + rockR * (1 - m);
        data[p + 1] = data[p + 1] * m + rockG * (1 - m);
        data[p + 2] = data[p + 2] * m + rockB * (1 - m);
        data[p + 3] = Math.round(m * 255);
      }
    }
    g.putImageData(raw, 0, 0);
    const w = c.width;
    const h = c.height;
    const lum = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      lum[i] = (data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114) / 255;
    }
    let broad = lum;
    for (let n = 0; n < 14; n++) broad = blurField(broad, w, h);
    const detail = new Float32Array(w * h);
    for (let i = 0; i < lum.length; i++) detail[i] = lum[i] - broad[i];
    const normals = document.createElement("canvas");
    normals.width = w;
    normals.height = h;
    const ng = normals.getContext("2d");
    const imgData = ng.createImageData(w, h);
    const strength = 1.6;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const l = broad[y * w + Math.max(0, x - 1)] + detail[y * w + Math.max(0, x - 1)] * 1.4;
        const r = broad[y * w + Math.min(w - 1, x + 1)] + detail[y * w + Math.min(w - 1, x + 1)] * 1.4;
        const u = broad[Math.max(0, y - 1) * w + x] + detail[Math.max(0, y - 1) * w + x] * 1.4;
        const d = broad[Math.min(h - 1, y + 1) * w + x] + detail[Math.min(h - 1, y + 1) * w + x] * 1.4;
        let nx = (l - r) * strength;
        let ny = (u - d) * strength;
        let nz = 1;
        const len = Math.hypot(nx, ny, nz) || 1;
        const p = (y * w + x) * 4;
        imgData.data[p] = (nx / len * 0.5 + 0.5) * 255;
        imgData.data[p + 1] = (ny / len * 0.5 + 0.5) * 255;
        imgData.data[p + 2] = (nz / len * 0.5 + 0.5) * 255;
        imgData.data[p + 3] = 255;
      }
    }
    ng.putImageData(imgData, 0, 0);
    return { albedo: c, broad: broad, detail: detail, mask: maskField, normals: normals, w: w, h: h };
  }
  function graniteTex(K) {
    if (!K || !granitePhoto) return null;
    if (graniteTex.cached) return graniteTex.cached;
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 1024;
    c.getContext("2d").drawImage(granitePhoto, 0, 0, 1024, 1024);
    const tex = new K.CanvasTex(c);
    tex.wrapS = 1000;
    tex.wrapT = 1000;
    tex.needsUpdate = true;
    graniteTex.cached = tex;
    return tex;
  }
  function bindGranite(K, rock, cliff) {
    const tex = graniteTex(K);
    rock.onBeforeCompile = (shader) => {
      if (tex) shader.uniforms.uGranite = { value: tex };
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vRockWorld;\nvarying vec3 vRockNn;")
        .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nvRockNn = normalize(mat3(modelMatrix) * objectNormal);")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRockWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      const sample = tex ? `
            vec3 gn = abs(normalize(vRockNn));
            gn /= gn.x + gn.y + gn.z + 0.0001;
            vec3 gcol = texture2D(uGranite, vRockWorld.yz * 0.16).rgb * gn.x
              + texture2D(uGranite, vRockWorld.xz * 0.16).rgb * gn.y
              + texture2D(uGranite, vRockWorld.xy * 0.16).rgb * gn.z;` : "";
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vRockWorld;\nvarying vec3 vRockNn;\n" + (tex ? "uniform sampler2D uGranite;\n" : ""))
        .replace("#include <color_fragment>", `#include <color_fragment>
          {
            vec3 wp = vRockWorld;
            float g1 = fract(sin(dot(floor(wp * 6.4), vec3(127.1, 311.7, 74.7))) * 43758.5);
            float g2 = fract(sin(dot(floor(wp * 14.8), vec3(269.5, 183.3, 91.7))) * 43758.5);
            float grit = 0.76 + g1 * 0.2 + g2 * 0.18;
            if (g2 > 0.93) grit *= 0.8;
            float rockMix = smoothstep(0.22, 0.46, diffuseColor.r);
            ${sample}
            ${tex ? (cliff
              ? "diffuseColor.rgb = mix(diffuseColor.rgb, gcol * (0.72 + 0.38 * grit), rockMix);"
              : "diffuseColor.rgb = gcol * (0.35 + diffuseColor.r * 1.15);")
              : "diffuseColor.rgb *= mix(1.0, grit, rockMix);"}
          }`);
    };
  }
  function graniteCarveMat(K) {
    const rock = new K.Lambert({ vertexColors: true, side: 2 });
    bindGranite(K, rock, false);
    return rock;
  }
  function carveTone(x, y, z, light) {
    const n = hsh(x * 0.42 + y * 0.33);
    const n2 = hsh(x * 0.7 + y * 0.51 + 1.7);
    const rock = n > 0.72 ? [0.62, 0.51, 0.4] : n < 0.28 ? [0.43, 0.41, 0.39] : [0.56, 0.53, 0.48];
    const shade = (0.88 + n2 * 0.14) * (0.2 + 0.8 * light);
    return rock.map((c) => Math.max(0, Math.min(1, c * shade)));
  }
  function headRelief(u, v, kind) {
    const yaw = kind === "washington" ? 0.18 : kind === "lincoln" ? -0.16 : kind === "jefferson" ? 0.06 : 0;
    const uu = u - yaw * 0.05;
    let rx = kind === "jefferson" ? 0.8 : kind === "washington" ? 1.02 : kind === "lincoln" ? 0.9 : 0.94;
    const ry = kind === "jefferson" ? 1.08 : kind === "lincoln" ? 1.14 : 1.02;
    if (v < -0.18 && kind !== "lincoln") rx *= 0.8;
    const e = (uu / rx) * (uu / rx) + ((v + 0.02) / ry) * ((v + 0.02) / ry);
    if (e > 1.2) return null;
    const edge = smoothstep((e - 0.7) / 0.42);
    const keep = 1 - edge;
    const brow = Math.exp(-Math.pow((v - 0.38) / 0.11, 2)) * Math.exp(-Math.pow(uu / 0.68, 2));
    const eyePit = (s) => Math.exp(-Math.pow((uu - s * 0.38) / 0.16, 2)) * Math.exp(-Math.pow((v - 0.14) / 0.09, 2));
    const eyes = Math.min(1, eyePit(-1) + eyePit(1));
    const nose = Math.exp(-Math.pow(uu / 0.24, 2)) * Math.exp(-Math.pow((v + 0.02) / 0.4, 2));
    const tip = Math.exp(-Math.pow(uu / 0.18, 2)) * Math.exp(-Math.pow((v + 0.3) / 0.11, 2));
    const jaw = Math.exp(-Math.pow((v + 0.52) / 0.16, 2)) * Math.exp(-Math.pow(uu / 0.5, 2));
    const mouth = Math.exp(-Math.pow(uu / 0.3, 2)) * Math.exp(-Math.pow((v + 0.34) / 0.05, 2));
    const hair = v > 0.18 ? smoothstep((v - 0.18) / 0.38) * Math.max(0, 1 - uu * uu * 0.75) : 0;
    const beard = kind === "lincoln" ? smoothstep((-0.06 - v) / 0.16) * Math.exp(-Math.pow(uu / 0.55, 2)) : 0;
    const stache = kind === "roosevelt" ? Math.exp(-Math.pow(uu / 0.36, 2)) * Math.exp(-Math.pow((v + 0.16) / 0.07, 2)) : 0;
    const glasses = 0;
    let z = 0.3 + brow * 0.42 + nose * 0.58 + tip * 0.16 + jaw * 0.26;
    z += hair * (kind === "jefferson" ? 0.04 : 0.26);
    z += beard * 0.34 + stache * 0.18;
    z -= eyes * 0.4;
    z -= mouth * 0.06;
    if (kind === "washington") z += Math.exp(-Math.pow((Math.abs(uu) - 0.62) / 0.24, 2)) * Math.exp(-Math.pow(v / 0.4, 2)) * 0.16;
    z += uu * yaw * 0.18;
    const faceZ = Math.max(0.72, Math.min(1.15, z));
    z = faceZ * keep + 0.02 * (1 - keep);
    const groove = Math.exp(-Math.pow((e - 0.88) / 0.18, 2));
    let light = 0.92 + nose * 0.08 - eyes * 0.88 - brow * 0.2 - mouth * 0.35 - groove * 0.55;
    light -= hair * (kind === "jefferson" ? 0.02 : 0.14);
    light -= beard * 0.34;
    light -= stache * 0.32;
    light -= glasses * 0.62;
    light = Math.max(0.05, Math.min(1, light));
    return { z: z, light: light, face: edge < 0.75 };
  }
  function rushmoreMesh(K) {
    const g = new K.Group();
    const frame = rushmoreFrame();
    g.userData.frame = frame;
    const mat = graniteCarveMat(K);
    const heads = [
      { kind: "washington", x: -9.0, y: 0.15, z: 0.48, hw: 4.45, hh: 5.15 },
      { kind: "jefferson", x: -3.2, y: 0.85, z: 0.16, hw: 4.05, hh: 5.25 },
      { kind: "roosevelt", x: 2.45, y: -0.25, z: 0.02, hw: 4.05, hh: 4.9 },
      { kind: "lincoln", x: 8.4, y: 0.0, z: 0.22, hw: 4.15, hh: 5.35 }
    ];
    const x0 = -14.6;
    const x1 = 13.2;
    const y0 = -6.8;
    const y1 = 7.6;
    const nu = 200;
    const nv = 112;
    const cols = nu + 1;
    const Z = new Float32Array(cols * (nv + 1));
    const L = new Float32Array(cols * (nv + 1));
    const ok = new Uint8Array(cols * (nv + 1));
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const x = x0 + (x1 - x0) * (i / nu);
        const y = y0 + (y1 - y0) * (j / nv);
        let best = null;
        let bestM = -1;
        let secondM = -1;
        for (let h = 0; h < heads.length; h++) {
          const head = heads[h];
          const u = (x - head.x) / head.hw;
          const v = (y - head.y) / head.hh;
          const feat = headRelief(u, v, head.kind);
          if (!feat) continue;
          const m = 1 - (u * u * 0.65 + v * v * 0.55);
          if (m > bestM) {
            secondM = bestM;
            bestM = m;
            best = feat.face ? { z: head.z + feat.z, light: feat.light } : { z: feat.z * 0.35, light: feat.light * 0.45 };
          } else if (m > secondM) secondM = m;
        }
        const id = j * cols + i;
        if (!best) continue;
        if (secondM > 0.28 && bestM - secondM < 0.22) {
          best.z *= 0.72;
          best.light *= 0.42;
        }
        ok[id] = 1;
        Z[id] = best.z;
        L[id] = best.light;
      }
    }
    const pos = [];
    const col = [];
    const idx = [];
    const grid = new Int32Array(cols * (nv + 1));
    grid.fill(-1);
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const id = j * cols + i;
        if (!ok[id]) continue;
        const x = x0 + (x1 - x0) * (i / nu);
        const y = y0 + (y1 - y0) * (j / nv);
        const z = 0.35 + Math.max(0, Z[id]) * 1.35;
        grid[id] = pos.length / 3;
        pos.push(x, y, z);
        const tone = carveTone(x, y, z, L[id]);
        col.push(tone[0], tone[1], tone[2]);
      }
    }
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = grid[j * cols + i];
        const b = grid[j * cols + i + 1];
        const c = grid[(j + 1) * cols + i];
        const d = grid[(j + 1) * cols + i + 1];
        if (a < 0 || b < 0 || c < 0 || d < 0) continue;
        idx.push(a, c, b, b, c, d);
      }
    }
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
    geo.setAttribute("color", new K.Attr(new Float32Array(col), 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    g.add(new K.Mesh(geo, mat));
    for (let i = 0; i < 18; i++) {
      const chunk = new K.Sphere(0.46 + (i % 4) * 0.22, 7, 5);
      const rock = new K.Mesh(chunk, mat);
      const x = -11.2 + (i * 1.7) % 23.5;
      const y = -8.4 - (i % 5) * 0.55;
      const z = -0.05 + (i % 4) * 0.1;
      rock.position.set(x, y, z);
      rock.scale.set(1.1 + (i % 3) * 0.35, 0.62 + (i % 4) * 0.12, 0.9 + (i % 5) * 0.15);
      rock.rotation.set(i * 0.4, i * 0.7, i * 0.2);
      const p = chunk.attributes.position;
      const colors = new Float32Array(p.count * 3);
      for (let v = 0; v < p.count; v++) {
        const tone = carveTone(x + p.getX(v), y, z, 0.42 + (i % 3) * 0.12);
        colors[v * 3] = tone[0];
        colors[v * 3 + 1] = tone[1];
        colors[v * 3 + 2] = tone[2];
      }
      chunk.setAttribute("color", new K.Attr(colors, 3));
      g.add(rock);
    }
    return g;
  }
  function bridgeMesh(K, lamb) {
    const g = new K.Group();
    const orange = lamb(0xf04a00);
    const dark = lamb(0xc2410c);
    const deck = new K.Mesh(new K.Box(12.5, 0.16, 1.15), lamb(0x546e7a));
    deck.position.y = 2.05;
    g.add(deck);
    [-0.52, 0.52].forEach((z) => {
      const rail = new K.Mesh(new K.Box(12.4, 0.08, 0.06), lamb(0x37474f));
      rail.position.set(0, 2.35, z);
      g.add(rail);
    });
    [-3.5, 3.5].forEach((x) => {
      [-0.42, 0.42].forEach((z) => {
        const leg = new K.Mesh(new K.Box(0.28, 6.6, 0.28), orange);
        leg.position.set(x, 3.3, z);
        leg.castShadow = true;
        g.add(leg);
      });
      [2.15, 4.15, 5.55, 6.35].forEach((y, i) => {
        const beam = new K.Mesh(new K.Box(0.34, i === 3 ? 0.28 : 0.18, 1.15), i % 2 ? dark : orange);
        beam.position.set(x, y, 0);
        g.add(beam);
      });
      const cap = new K.Mesh(new K.Box(0.7, 0.22, 1.35), orange);
      cap.position.set(x, 6.7, 0);
      g.add(cap);
    });
    [-0.42, 0.42].forEach((z) => {
      cable(K, orange, -8.2, 2.2, -3.5, 6.5, z).forEach((seg) => g.add(seg));
      cable(K, orange, 3.5, 6.5, 8.2, 2.2, z).forEach((seg) => g.add(seg));
      const n = 14;
      for (let i = 0; i < n; i++) {
        const t0 = i / n;
        const t1 = (i + 1) / n;
        const sag = (t) => 6.5 - Math.sin(t * Math.PI) * 3.15;
        const x0 = -3.5 + t0 * 7;
        const x1 = -3.5 + t1 * 7;
        cable(K, orange, x0, sag(t0), x1, sag(t1), z).forEach((seg) => g.add(seg));
      }
    });
    for (let i = 1; i < 12; i++) {
      const t = i / 12;
      const x = -3.5 + t * 7;
      const sag = 6.5 - Math.sin(t * Math.PI) * 3.15;
      const drop = sag - 2.15;
      if (drop < 0.2) continue;
      [-0.42, 0.42].forEach((z) => {
        const line = new K.Mesh(new K.Box(0.03, drop, 0.03), orange);
        line.position.set(x, 2.15 + drop / 2, z);
        g.add(line);
      });
    }
    [-6.4, 6.4].forEach((x) => {
      const anch = new K.Mesh(new K.Box(0.7, 0.45, 1.1), lamb(0x8d847c));
      anch.position.set(x, 1.7, 0);
      g.add(anch);
    });
    return g;
  }
  function frameCave(cam, cap) {
    const c = caveLocal(cap.position.x, cap.position.y, cap.position.z);
    const room = { x0: -1.15, x1: 1.15, z0: -5.55, z1: -0.7, y0: 0.85, y1: 1.7 };
    let z = c.z - 3.6;
    if (z < room.z0 || z > room.z1) z = c.z + 3.6;
    z = Math.max(room.z0, Math.min(room.z1, z));
    if (Math.abs(z - c.z) < 2.9) z = Math.abs(room.z0 - c.z) >= Math.abs(room.z1 - c.z) ? room.z0 : room.z1;
    const x = c.x >= 0 ? 1.05 : -1.05;
    const y = c.y + 0.95;
    const w = caveWorld(
      Math.max(room.x0, Math.min(room.x1, x)),
      Math.max(room.y0, Math.min(room.y1, y)),
      Math.max(room.z0, Math.min(room.z1, z))
    );
    cam.position.set(w.x, w.y, w.z);
    cam.lookAt(cap.position.x, cap.position.y + 1.02, cap.position.z);
  }
  function rallyCover(hide) {
    const root = CA.scene.getObjectByName("v51-root");
    if (!root || root.userData.rallyCover === hide) return;
    root.userData.rallyCover = hide;
    root.traverse((o) => {
      if (o.name === "v51-palm" || o.name === "v51-map-table") o.visible = !hide;
    });
  }
  const chaseFaded = [];
  function fadeMesh(o, on) {
    if (!o.userData.v51fade) {
      o.material = o.material.clone();
      o.userData.v51fade = {
        opacity: o.material.opacity == null ? 1 : o.material.opacity,
        transparent: !!o.material.transparent,
        depthWrite: o.material.depthWrite !== false
      };
    }
    if (on) {
      o.material.transparent = true;
      o.material.opacity = 0.15;
      o.material.depthWrite = false;
      if (chaseFaded.indexOf(o) < 0) chaseFaded.push(o);
    } else {
      o.material.opacity = o.userData.v51fade.opacity;
      o.material.transparent = o.userData.v51fade.transparent;
      o.material.depthWrite = o.userData.v51fade.depthWrite;
    }
  }
  function restoreChaseFade() {
    chaseFaded.forEach((o) => fadeMesh(o, false));
    chaseFaded.length = 0;
    const islandDress = CA.scene && CA.scene.getObjectByName("isle-statics-turtle");
    if (islandDress && islandDress.userData.v51was) {
      islandDress.visible = true;
      islandDress.userData.v51was = 0;
    }
    CA.scene && CA.scene.traverse((o) => {
      if ((o.name === "v51-pump" || o.name === "v51-abutment") && o.userData.v51was) {
        o.visible = true;
        o.userData.v51was = 0;
      }
    });
  }
  function fadeChase() {
    if (!CA.scene || !CA.camera || !race || race.over || !race.pose) return;
    const cam = CA.camera;
    const p = race.pose;
    const ax = cam.position.x;
    const ay = cam.position.y;
    const az = cam.position.z;
    const bx = p.x;
    const by = p.y + 0.7;
    const bz = p.z;
    const abx = bx - ax;
    const aby = by - ay;
    const abz = bz - az;
    const ab2 = abx * abx + aby * aby + abz * abz || 1;
    const islandDress = CA.scene.getObjectByName("isle-statics-turtle");
    if (islandDress && islandDress.visible) {
      islandDress.userData.v51was = 1;
      islandDress.visible = false;
    }
    CA.scene.traverse((o) => {
      if ((o.name === "v51-pump" || o.name === "v51-abutment") && o.visible) {
        o.userData.v51was = 1;
        o.visible = false;
      }
    });
    const seen = [];
    CA.scene.traverse((o) => {
      if (!o.isMesh || !o.material || !o.geometry) return;
      let inRace = false; for (let p = o; p; p = p.parent) { if (p.name === "v51-race" || p.name === "v82-rally-scenery") { inRace = true; break; } } const skip = inRace || o.name === "v51-race-player" || o.name === "v51-race-rival" || o.name === "v51-race-traffic" || o.name === "v51-rally-road" || o.name === "v51-terrain" || o.name === "v51-massif";
      if (skip) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const reach = (o.geometry.boundingSphere.radius || 0) * Math.max(o.scale.x || 1, o.scale.y || 1, o.scale.z || 1);
      if (reach < 0.35 || reach > 18) return;
      const center = o.geometry.boundingSphere.center;
      o.updateWorldMatrix(true, false);
      const e = o.matrixWorld.elements;
      const px = e[0] * center.x + e[4] * center.y + e[8] * center.z + e[12];
      const py = e[1] * center.x + e[5] * center.y + e[9] * center.z + e[13];
      const pz = e[2] * center.x + e[6] * center.y + e[10] * center.z + e[14];
      const u = ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / ab2;
      if (u < 0.02 || u > 0.98) return;
      const dx = px - (ax + abx * u);
      const dy = py - (ay + aby * u);
      const dz = pz - (az + abz * u);
      const limit = u < 0.62 ? 28 : (reach + 1.5) * (reach + 1.5);
      if (dx * dx + dy * dy + dz * dz > limit) return;
      fadeMesh(o, true);
      seen.push(o);
    });
    for (let i = chaseFaded.length - 1; i >= 0; i--) {
      if (seen.indexOf(chaseFaded[i]) >= 0) continue;
      fadeMesh(chaseFaded[i], false);
      chaseFaded.splice(i, 1);
    }
  }
  function bridgeFrame(x, z) {
    const b = bridgeWalk;
    if (!b) return null;
    const dx = x - b.ax;
    const dz = z - b.az;
    return { along: dx * b.ux + dz * b.uz, side: dx * b.px + dz * b.pz };
  }
  function pinBridge(cap) {
    if (!cap || !bridgeWalk || !bridgeWalk.mesh || !bridgeWalk.mesh.visible) return false;
    const f = bridgeFrame(cap.position.x, cap.position.z);
    if (!f) return false;
    const b = bridgeWalk;
    const lead = b.lead || 0;
    if (f.along < -lead - 0.3 || f.along > b.len + lead + 0.3 || Math.abs(f.side) > 1.85) return false;
    const side = Math.max(-0.86, Math.min(0.86, f.side));
    const x = b.ax + b.ux * f.along + b.px * side;
    const z = b.az + b.uz * f.along + b.pz * side;
    const y = bridgeDeckY(x, z);
    if (y == null) return false;
    cap.position.set(x, y, z);
    return true;
  }
  function easeBridgeCam(cam, cap) {
    const on = !!(cap && bridgeWalk && bridgeFrame(cap.position.x, cap.position.z) && pinBridge(cap));
    bridgeBlend += ((on ? 1 : 0) - bridgeBlend) * 0.11;
    window.__bridgeCam = +bridgeBlend.toFixed(3);
    if (!on || bridgeBlend < 0.05 || !cap || !bridgeWalk) return;
    const b = bridgeWalk;
    const f = bridgeFrame(cap.position.x, cap.position.z);
    const facing = Math.sin(cap.rotation.y) * b.ux + Math.cos(cap.rotation.y) * b.uz;
    const dir = facing >= 0 ? 1 : -1;
    const along = f ? f.along : 0;
    const bx = b.ax + b.ux * (along - dir * 3.6) + b.px * dir * 0.45;
    const bz = b.az + b.uz * (along - dir * 3.6) + b.pz * dir * 0.45;
    const by = cap.position.y + 2.35;
    const k = bridgeBlend;
    cam.position.x += (bx - cam.position.x) * k;
    cam.position.y += (by - cam.position.y) * k;
    cam.position.z += (bz - cam.position.z) * k;
    const lx = cap.position.x + b.ux * dir * 14;
    const ly = cap.position.y + 1.2;
    const lz = cap.position.z + b.uz * dir * 14;
    cam.lookAt(
      cap.position.x + (lx - cap.position.x) * k,
      cap.position.y + 1.3 + (ly - cap.position.y - 1.3) * k,
      cap.position.z + (lz - cap.position.z) * k
    );
  }
  function aimCamera(cam) {
    if (!cam || !host || !lay) return;
    if (cam.clearViewOffset) cam.clearViewOffset();
    rallyCover(!!(session && session.id === "rally"));
    const shot = window.__libertyCam;
    if (shot && shot.x != null) {
      cam.position.set(shot.x, shot.y, shot.z);
      cam.lookAt(shot.lx, shot.ly, shot.lz);
      return;
    }
    if (race && !race.over && race.pose) {
      if (CA.captain) CA.captain.visible = false;
      ensureRallyVisible(true);
      clearRallyShake(cam);
      const p = race.pose;
      const hx = Math.sin(p.heading);
      const hz = Math.cos(p.heading);
      const aimed = !!(window.CAV82 && window.CAV82.aimRally && window.CAV82.aimRally(cam, race));
      if (!aimed) {
        cam.position.set(p.x - hx * 8.8, p.y + 4.4, p.z - hz * 8.8);
        cam.lookAt(p.x + hx * 6.5, p.y + 0.85, p.z + hz * 6.5);
      }
      const reduceShake = !!(window.CAReduceMotion || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches));
      if (!reduceShake && race.shake) {
        const s = race.shake;
        const t = performance.now() * 0.001;
        const sx = Math.sin(t * 37.1) * s * 0.18;
        const sy = Math.cos(t * 29.4) * s * 0.12;
        const sz = Math.sin(t * 23.7) * s * 0.18;
        cam.position.x += sx;
        cam.position.y += sy;
        cam.position.z += sz;
        if (!cam.userData) cam.userData = {};
        cam.userData.__rallyShakeOffset = { x: sx, y: sy, z: sz, active: true };
      }
      rallyFovActive = true;
      if (race.roll) cam.rotation.z += race.roll;
      fadeChase();
      return;
    }
    if (rallyFovActive) restoreRaceFov(cam);
    if (rallyVisActive) ensureRallyVisible(false);
    if (window.__libertyAerial) {
      cam.position.set(host.x + lay.fx * 78, 58, host.z + lay.fz * 78);
      cam.lookAt(host.x, 6, host.z);
      return;
    }
    if (session && session.id === "map" && mapAnchor) {
      const p = mapAnchor;
      cam.position.set(p.x + lay.fx * 2.8, p.y + 9.5, p.z + lay.fz * 2.8);
      cam.lookAt(p.x, p.y, p.z);
      const W = window.innerWidth || 1280;
      const H = window.innerHeight || 800;
      if (cam.setViewOffset) cam.setViewOffset(W, H, Math.round(W * 0.2), Math.round(H * -0.04), W, H);
      return;
    }
    if (session && session.id === "builder" && session.phase === "done" && builderPlot && CA.captain) {
      const cap = CA.captain.position;
      const mx = (cap.x + builderPlot.x) / 2;
      const mz = (cap.z + builderPlot.z) / 2;
      const my = cap.y + 1.4;
      cam.position.set(mx + lay.fx * 7.6, my + 2.6, mz + lay.fz * 7.6);
      cam.lookAt(mx - lay.rx * 2.8, my, mz - lay.rz * 2.8);
      return;
    }
    if (cam.position.y > 40) return;
    const cap = CA.captain;
    if (!cap) return;
    const walking = !CA.mode || CA.mode === "walk";
    if (walking && pinBridge(cap)) {
      easeBridgeCam(cam, cap);
      return;
    }
    if (walking && session && session.id === "rally" && rallyPad) {
      const onDeck = bridgeWalk && bridgeDeckY(cap.position.x, cap.position.z) != null;
      const near = Math.hypot(cap.position.x - rallyPad.x, cap.position.z - rallyPad.z) < 26;
      if (onDeck || near) {
        const dx = cap.position.x - rallyPad.x;
        const dz = cap.position.z - rallyPad.z;
        const d = Math.hypot(dx, dz) || 1;
        cam.position.set(cap.position.x + (dx / d) * 9, cap.position.y + 7.2, cap.position.z + (dz / d) * 9);
        cam.lookAt(cap.position.x, cap.position.y + 0.7, cap.position.z);
        return;
      }
    }
    const q = toFS(cap.position.x - host.x, cap.position.z - host.z);
    const on = Math.hypot(q.f, q.s) < 38;
    if (walking && on && captainInRoom(cap.position)) {
      frameCave(cam, cap);
      const W = window.innerWidth || 1280;
      const H = window.innerHeight || 800;
      if (cam.setViewOffset) cam.setViewOffset(W, H, Math.round(W * 0.08), 0, W, H);
      return;
    }
    if (walking && on && !inCaveFS(q) && Math.hypot(q.f - CAVE.f, q.s - CAVE.s) < 3.4) {
      const standF = CAVE.f + 4.6;
      const standS = CAVE.s + 1.4;
      const w = worldFS(standF, standS);
      const gy = heightFS(standF, standS);
      cam.position.set(host.x + w.x, (gy == null ? 2 : gy) + 3.2, host.z + w.z);
      const mouth = worldFS(CAVE.f - 0.1, CAVE.s);
      const my = heightFS(CAVE.f - 0.1, CAVE.s);
      cam.lookAt(host.x + mouth.x, (my == null ? 1.2 : my) + 1.7, host.z + mouth.z);
      return;
    }
    if (walking && on) {
      const d = Math.hypot(q.f, q.s) || 1;
      const cf = q.f + (q.f / d) * 12;
      const cs = q.s + (q.s / d) * 12;
      const w = worldFS(cf, cs);
      let gy = sampleGround(w.x, w.z);
      if (gy == null || gy < 0) gy = 0;
      cam.position.set(host.x + w.x, Math.max(gy + 3.6, cap.position.y + 5.4), host.z + w.z);
      cam.lookAt(cap.position.x, cap.position.y + 1.35, cap.position.z);
    }
    if (!walking || !on) return;
    const riding = pinBridge(cap);
    if (!riding) {
    const g = sampleGround(cam.position.x - host.x, cam.position.z - host.z);
    if (g != null && cam.position.y < g + 2.4) cam.position.y = g + 2.4;
    for (let i = 1; i <= 5; i++) {
      const t = i / 5;
      const x = cap.position.x + (cam.position.x - cap.position.x) * t;
      const z = cap.position.z + (cam.position.z - cap.position.z) * t;
      const y = cap.position.y + 1.2 + (cam.position.y - cap.position.y - 1.2) * t;
      const ground = sampleGround(x - host.x, z - host.z);
      if (ground != null && y < ground + 0.85) {
        const need = cap.position.y + 1.2 + (ground + 1.6 - cap.position.y - 1.2) / t;
        if (cam.position.y < need) cam.position.y = need;
      }
    }
    }
    easeBridgeCam(cam, cap);
  }
  function captainNear() {
    if (!CA.captain || !stations.length) return null;
    const p = CA.captain.position;
    let best = null;
    let bestD = 3.4;
    stations.forEach((st) => {
      if (st.room) return;
      const d = Math.hypot(p.x - st.wx, p.z - st.wz);
      if (d < bestD) { bestD = d; best = st; }
    });
    rooms.forEach((room) => {
      let x = room.x;
      let z = room.z;
      if (room.local && caveAnchor) {
        const w = caveWorld(room.local.x, 1.5, room.local.z);
        x = w.x;
        z = w.z;
      }
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < bestD) {
        bestD = d;
        best = { id: "tunnel", name: room.era, era: room.era, room: true, wx: x, wz: z };
      }
    });
    Object.keys(monuments).forEach((id) => {
      const mesh = monuments[id];
      if (!mesh || !mesh.visible || !mesh.position || id === "wheel") return;
      const d = Math.hypot(p.x - mesh.position.x, p.z - mesh.position.z);
      if (d < 2.8 && d < bestD) {
        bestD = d;
        const lm = BANK.landmarks.find((m) => m.id === id);
        best = { id: "plaque", name: (lm ? lm.name : id) + " plaque", monument: id };
      }
    });
    return best;
  }

  function onKey(e) {
    if (e.key !== "e" && e.key !== "E") return;
    if (session) return;
    const hit = captainNear();
    if (!hit || (CA.mode && CA.mode !== "walk")) return;
    e.preventDefault();
    e.stopPropagation();
    if (hit.monument) {
      const lm = BANK.landmarks.find((m) => m.id === hit.monument);
      if (!lm) return;
      session = { id: "plaque", title: lm.name, phase: "done", qs: [] };
      showCard(`<h2>${esc(lm.name)}</h2><div class="liberty-fact" id="liberty-fact"><b>Plaque</b><p>${esc(lm.story)}</p></div><button id="liberty-exit">Close</button>`);
      return;
    }
    openStation(hit.room ? "tunnel" : hit.id, hit.era);
  }

  function fadeBetween(cam) {
    if (!cam || !CA.captain || !CA.scene) return;
    const root = CA.scene.getObjectByName("v51-root");
    if (!root) return;
    const ax = cam.position.x;
    const ay = cam.position.y;
    const az = cam.position.z;
    const bx = CA.captain.position.x;
    const by = CA.captain.position.y + 1.1;
    const bz = CA.captain.position.z;
    const abx = bx - ax;
    const aby = by - ay;
    const abz = bz - az;
    const ab2 = abx * abx + aby * aby + abz * abz || 1;
    root.traverse((o) => {
      if (!o.isMesh || !o.material || o.userData.nofade) return;
      if (!o.geometry) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const rad = (o.geometry.boundingSphere && o.geometry.boundingSphere.radius) || 0;
      const sc = Math.max(o.scale.x, o.scale.y, o.scale.z);
      if (rad * sc < 0.35 || rad * sc > 18) return;
      o.updateWorldMatrix(true, false);
      const e = o.matrixWorld.elements;
      const px = e[12];
      const py = e[13];
      const pz = e[14];
      const u = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / ab2));
      const dx = px - (ax + abx * u);
      const dy = py - (ay + aby * u);
      const dz = pz - (az + abz * u);
      const reach = Math.max(0.8, rad * sc * 0.65);
      const block = u > 0.12 && u < 0.92 && dx * dx + dy * dy + dz * dz < reach * reach;
      if (!o.userData.v51seen) {
        o.material = o.material.clone();
        o.userData.v51base = o.material.opacity == null ? 1 : o.material.opacity;
        o.userData.v51trans = !!o.material.transparent;
        o.userData.v51dw = o.material.depthWrite !== false;
        o.userData.v51seen = 1;
      }
      if (block) {
        if (!o.userData.v51block) o.userData.v51dw = o.material.depthWrite !== false;
        o.material.transparent = true;
        o.material.opacity = 0.12;
        o.material.depthWrite = false;
      } else if (o.userData.v51block) {
        o.material.opacity = o.userData.v51base;
        o.material.transparent = o.userData.v51trans;
        o.material.depthWrite = o.userData.v51dw;
      } else {
        const curDw = o.material.depthWrite !== false;
        if (o.userData.v51dw !== curDw) o.userData.v51dw = curDw;
      }
      o.userData.v51block = block ? 1 : 0;
    });
  }
  function frame() {
    if (!isle) return;
    if (!raceLive()) hideRaceHud();
    if (race && !race.over) {
      stepRace(performance.now());
      if (CA.captain) {
        CA.captain.visible = false;
        if (!race.hold) race.hold = { x: CA.captain.position.x, y: CA.captain.position.y, z: CA.captain.position.z };
        CA.captain.position.set(race.hold.x, race.hold.y, race.hold.z);
      }
    }
    nearest = captainNear();
    if (ui.prompt) {
      if (nearest && !session && (!CA.mode || CA.mode === "walk")) {
        ui.prompt.classList.add("show");
        ui.prompt.innerHTML = `<button type="button">${esc(nearest.name)} · E</button>`;
      } else ui.prompt.classList.remove("show");
    }
    stations.forEach((st) => {
      if (!st.ring) return;
      const s = 1 + Math.sin(Date.now() / 280) * 0.06;
      st.ring.scale.set(s, s, s);
    });
    if (shoreFoam && shoreFoam.material) {
      shoreFoam.material.opacity = 0.36 + Math.sin(Date.now() / 520) * 0.14;
      const lap = 1 + Math.sin(Date.now() / 900) * 0.006;
      shoreFoam.scale.set(lap, 1, lap);
    }
    if (monuments.wheel) monuments.wheel.rotation.y += session && session.mode === "wheel" ? 0.03 : 0.008;
    if (session && session.speed) {
      const asking = session.phase === "ask";
      session.clockPaused = !asking;
      if (asking) {
        const now = Date.now();
        if (!session.clockAt) session.clockAt = now;
        if (now - session.clockAt >= 1000) {
          session.secondsLeft = Math.max(0, (session.secondsLeft || 45) - Math.floor((now - session.clockAt) / 1000));
          session.clockAt = now;
          const el = document.getElementById("liberty-clock");
          if (el) el.textContent = "Speed round: " + session.secondsLeft + "s";
        }
      }
    }
    if (CA.captain && (!CA.mode || CA.mode === "walk")) {
      const p = CA.captain.position;
      const onIsle = Math.hypot(p.x - isle.cx, p.z - isle.cz) < isle.R + 8;
      const stand = toFS(p.x - host.x, p.z - host.z);
      if (onIsle && mountainBlock && !inRoomFS(stand.f, stand.s)) {
        const dxm = p.x - mountainBlock.x;
        const dzm = p.z - mountainBlock.z;
        const dist = Math.hypot(dxm, dzm) || 0.001;
        if (dist < mountainBlock.r) {
          p.x = mountainBlock.x + (dxm / dist) * (mountainBlock.r + 0.35);
          p.z = mountainBlock.z + (dzm / dist) * (mountainBlock.r + 0.35);
        }
      }
      rooms.forEach((room) => {
        if (Math.hypot(p.x - room.x, p.z - room.z) > 2.5) return;
        room.blocks.forEach((b) => {
          const dx = p.x - b.x;
          const dz = p.z - b.z;
          const dist = Math.hypot(dx, dz) || 0.001;
          if (dist < b.r) {
            p.x = b.x + (dx / dist) * b.r;
            p.z = b.z + (dz / dist) * b.r;
          }
        });
      });
    }
    Object.keys(monuments).forEach((id) => {
      const mesh = monuments[id];
      if (mesh && mesh.userData && mesh.userData.shade) mesh.userData.shade.visible = mesh.visible;
    });
    const cardEl = document.getElementById("learn-card");
    if (cardEl && /Progress/.test(cardEl.textContent)) {
      cardEl.querySelectorAll("p").forEach((p) => {
        if (/Captain Adventure 5\.0/.test(p.textContent)) p.textContent = VER;
      });
      if (!cardEl.querySelector("#liberty-progress")) {
        const p = document.createElement("p");
        p.id = "liberty-progress";
        p.textContent = progressLine();
        const header = cardEl.querySelector("header");
        if (header) header.insertAdjacentElement("afterend", p);
        else cardEl.appendChild(p);
      }
    }
  }

  function progressLine() {
    const v = bag();
    const regions = REGIONS.filter((r) => v.flags[r]).length;
    const built = BANK.landmarks.filter((lm) => v.landmarks[lm.id]).length;
    return `Liberty Isle: ${v.placed.length}/50 states placed, ${regions}/5 regional flags, ${v.postcards.length} postcards, ${built}/${BANK.landmarks.length} monuments, quiz best ${v.quiz.best}/3.`;
  }

  function watchCard() {
    const cardEl = document.getElementById("learn-card");
    if (!cardEl || cardEl.querySelector("#liberty-progress")) return;
    if (/<h2[^>]*>[^<]*Progress/.test(cardEl.innerHTML) || /Progress<\/h2>/.test(cardEl.innerHTML)) {
      const p = document.createElement("p");
      p.id = "liberty-progress";
      p.textContent = progressLine();
      cardEl.appendChild(p);
    }
  }

  function version() {
    const meta = document.querySelector('meta[name="game-version"]');
    if (meta) meta.setAttribute("content", VER);
    window.__GAME_VERSION__ = VER;
    const h1 = document.querySelector("#intro h1");
    if (h1) h1.textContent = "🗽 " + VER;
    const flag = document.getElementById("ver-flag");
    if (flag) {
      flag.textContent = VER;
      flag.style.whiteSpace = "normal";
      flag.style.overflow = "visible";
      flag.style.textOverflow = "clip";
      flag.style.lineHeight = "1.25";
    }
  }

  function prepView() {
    const cam = CA.camera;
    if (!cam || !host) return;
    if (CA.captain && (!CA.mode || CA.mode === "walk")) pinBridge(CA.captain);
    const root = CA.scene.getObjectByName("v51-root");
    if (root) root.traverse((o) => {
      if (o.name !== "v51-label") return;
      const show = !session;
      o.visible = show;
      o.userData.v50labelVis = show;
    });
    aimCamera(cam);
    const inside = caveAnchor && captainInRoom(CA.captain && CA.captain.position);
    if (caveWalls && caveAnchor) {
      const q = caveLocal(cam.position.x, cam.position.y, cam.position.z);
      const fadeWall = (wall, near) => {
        if (!wall || !wall.material) return;
        wall.material.transparent = !!near;
        wall.material.opacity = near ? 0.14 : 1;
        wall.material.depthWrite = !near;
      };
      const leftDist = Math.abs(q.x + 1.7);
      const rightDist = Math.abs(q.x - 1.7);
      fadeWall(caveWalls.left, inside && leftDist < 0.55 && leftDist <= rightDist);
      fadeWall(caveWalls.right, inside && rightDist < 0.55 && rightDist < leftDist);
      fadeWall(caveWalls.back, inside && q.z < -5.35);
    }
    const dark = CA.scene.getObjectByName("v51-cave-dark");
    if (dark && dark.material) {
      const q = caveAnchor ? caveLocal(cam.position.x, cam.position.y, cam.position.z) : { z: 1 };
      const through = inside && q.z < -0.2;
      dark.material.transparent = true;
      dark.material.opacity = through ? 0.05 : 0.92;
      dark.material.depthWrite = false;
    }
    fadeBetween(cam);
  }
  function hookRender() {
    const renderer = CA.renderer;
    if (!renderer || renderer.__v51) return;
    const prev = renderer.render.bind(renderer);
    renderer.render = function (scene, camera) {
      const activeCam = camera || CA.camera;
      try { prepView(); } catch (err) { _warnOnce("v51:prep-view", err); }
      try { return prev(scene, activeCam); }
      finally { clearRallyShake(CA.camera); }
    };
    renderer.__v51 = 1;
  }
  function shiftBridgePalms() {
    if (!CA.scene) return;
    const b = bridgeWalk;
    CA.scene.updateMatrixWorld(true);
    if (b) CA.scene.traverse((o) => {
      if (!o.isMesh || o.userData.v51palmShift) return;
      const name = o.name || "";
      const named = name === "leaf" || name === "v50-frond" || name === "v51-palm";
      o.updateWorldMatrix(true, false);
      const e = o.matrixWorld.elements;
      const dx = e[12] - b.bx;
      const dz = e[14] - b.bz;
      if (dx * dx + dz * dz > 100) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const reach = (o.geometry.boundingSphere.radius || 0) * Math.max(o.scale.x || 1, o.scale.y || 1, o.scale.z || 1);
      const col = o.material && o.material.color && o.material.color.getHex ? o.material.color.getHex() : 0;
      const red = (col >> 16) & 255;
      const green = (col >> 8) & 255;
      const leafy = named || (green > red + 25 && green > 70 && reach > 0.8);
      if (!leafy) return;
      const K = kit();
      if (!K || !o.parent) return;
      o.userData.v51palmShift = 1;
      o.scale.multiplyScalar(0.4);
      const side = dx * b.px + dz * b.pz;
      const push = side >= 0 ? 1 : -1;
      const world = new K.Vector3(e[12] + b.px * push * 6, e[13], e[14] + b.pz * push * 6);
      o.parent.updateWorldMatrix(true, false);
      o.parent.worldToLocal(world);
      o.position.copy(world);
    });
    clearBridgeMouth();
    if (!alamoAnchor) return;
    const K = kit();
    if (!K) return;
    const A = alamoAnchor;
    CA.scene.traverse((o) => {
      if (!o.isMesh || o.userData.v51alamoPalm || !o.parent || !o.geometry) return;
      const name = o.name || "";
      const named = name === "leaf" || name === "v50-frond" || name === "v51-palm";
      if (!named) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const bs = o.geometry.boundingSphere;
      if (!bs) return;
      o.updateWorldMatrix(true, false);
      const e = o.matrixWorld.elements;
      const cx = e[0] * bs.center.x + e[4] * bs.center.y + e[8] * bs.center.z + e[12];
      const cz = e[2] * bs.center.x + e[6] * bs.center.y + e[10] * bs.center.z + e[14];
      const dx = cx - A.x;
      const dz = cz - A.z;
      const fwd = dx * A.fx + dz * A.fz;
      const side = dx * A.rx + dz * A.rz;
      if (fwd < -2 || fwd > 14 || Math.abs(side) > 5.5) return;
      o.userData.v51alamoPalm = 1;
      const push = side >= 0 ? 1 : -1;
      const dist = Math.max(4.5, 8 - Math.abs(side));
      const world = new K.Vector3(e[12] + A.rx * push * dist, e[13], e[14] + A.rz * push * dist);
      o.parent.updateWorldMatrix(true, false);
      o.parent.worldToLocal(world);
      o.position.copy(world);
    });
  }
  function clearBridgeMouth() {
    const b = bridgeWalk;
    const K = kit();
    if (!b || !K || !CA.scene) return;
    const lead = b.lead || 0;
    const blocked = (along, side) => {
      const mouth = (along > -lead - 3 && along < 4.6) || (along > b.len - 4.6 && along < b.len + lead + 3);
      return mouth && Math.abs(side) < 2.6;
    };
    CA.scene.traverse((o) => {
      if (!o.parent || o === b.mesh || o.userData.v51mouth) return;
      if (o === CA.captain) return;
      let up = o.parent;
      while (up) {
        if (up === b.mesh) return;
        up = up.parent;
      }
      if (!o.isMesh && !o.isSprite) return;
      const name = o.name || "";
      if (name === "v51-terrain" || name === "v51-massif" || name === "v51-water") return;
      o.updateWorldMatrix(true, false);
      const e = o.matrixWorld.elements;
      const along = (e[12] - b.ax) * b.ux + (e[14] - b.az) * b.uz;
      const side = (e[12] - b.ax) * b.px + (e[14] - b.az) * b.pz;
      if (!blocked(along, side)) return;
      if (o.geometry) {
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        const reach = (o.geometry.boundingSphere.radius || 0) * Math.max(o.scale.x || 1, o.scale.y || 1, o.scale.z || 1);
        if (reach > 12) return;
      }
      o.userData.v51mouth = 1;
      const push = side >= 0 ? 1 : -1;
      const dist = 5.2;
      const world = new K.Vector3(e[12] + b.px * push * dist, e[13], e[14] + b.pz * push * dist);
      o.parent.updateWorldMatrix(true, false);
      o.parent.worldToLocal(world);
      o.position.copy(world);
    });
  }
  function boot() {
    bag();
    version();
    ensureUi();
    try { dress(); } catch (err) { console.error(err); }
    setTimeout(shiftBridgePalms, 500);
    try { hookRender(); } catch (err) { console.error(err); }
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("keydown", (e) => {
      raceKeys[e.code] = true;
      raceKeys[e.key] = true;
      if (race && !race.over && /Arrow|KeyW|KeyA|KeyS|KeyD|KeyZ|Shift|Space/.test(e.code)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);
    document.addEventListener("keyup", (e) => {
      raceKeys[e.code] = false;
      raceKeys[e.key] = false;
    }, true);
    if (window.CAInput) CAInput.watch({
      down: function () {
        return Object.keys(raceKeys).some(function (k) { return raceKeys[k]; });
      },
      release: function () {
        Object.keys(raceKeys).forEach(function (k) { raceKeys[k] = false; });
      }
    });
    const learn = document.getElementById("learn-card");
    if (learn) new MutationObserver(() => watchCard()).observe(learn, { childList: true });
    requestAnimationFrame(function loop() { try { frame(); } catch (err) { _warnOnce("v51:frame-loop", err); } requestAnimationFrame(loop); });
  }
  function loadPack() {
    const start = () => {
      const go = () => { try { boot(); } catch (err) { _warnOnce("v51:boot", err); } readyResolve(!!PACK); };
      let pending = 3;
      const done = () => { if (--pending <= 0) go(); };
      const img = new Image();
      img.onload = () => { rushmorePhoto = img; done(); };
      img.onerror = () => done();
      img.src = "assets/rushmore-faces.jpg";
      const rockImg = new Image();
      rockImg.onload = () => { granitePhoto = rockImg; done(); };
      rockImg.onerror = () => done();
      rockImg.src = "assets/textures/granite-001a.jpg";
      const limeImg = new Image();
      limeImg.onload = () => { limestonePhoto = limeImg; done(); };
      limeImg.onerror = () => done();
      limeImg.src = "assets/textures/limestone-plaster001.jpg";
    };
    fetch("content/liberty-isle/history-pack.json").then((res) => res.json()).then((pack) => {
      try { applyPack(pack); } catch (err) { PACK = null; }
      start();
    }).catch(() => start());
  }
  if (CA.scene && CA.isl) loadPack();
  else document.addEventListener("DOMContentLoaded", loadPack);

  CA.liberty = {
    VER,
    BANK,
    get ERAS() { return ERAS; },
    get pack() { return PACK; },
    ready: readyP,
    island: () => isle,
    host: () => host,
    stations: () => stations.map((s) => ({ id: s.id, name: s.name, era: s.era || "", x: s.wx, z: s.wz })),
    bag,
    progressLine,
    open: openStation,
    answer,
    advance,
    close: closePlay,
    start: startRace,
    courses: () => (window.CAV82Track && window.CAV82Track.RALLY_COURSES) ? window.CAV82Track.RALLY_COURSES.map((c) => ({ id: c.id, name: c.name, tag: c.tag, lapSec: c.lapSec, diff: c.diff })) : [],
    selectCourse: (id) => { selectedCourseId = id; return selectedCourseId; },
    openCourses: () => showCourseSelect(),
    controls: () => ({
      gas: ["KeyW", "ArrowUp"],
      back: ["KeyZ", "ArrowDown"],
      left: ["KeyA", "ArrowLeft"],
      right: ["KeyS", "KeyD", "ArrowRight"],
      unused: []
    }),
    drive(opts) {
      if (!race || race.over) return CA.liberty.race();
      const o = opts || {};
      if ((race.elapsed || 0) < 2.0) race.elapsed = 2.0;
      if (o.gas != null) race.touch.gas = !!o.gas;
      if (o.back != null) race.touch.back = !!o.back;
      if (o.boost != null) race.touch.boost = !!o.boost;
      if (o.left != null) race.touch.left = !!o.left;
      if (o.right != null) race.touch.right = !!o.right;
      const dt = Math.max(0.001, Math.min(0.05, o.dt || 0.016));
      race.clock = performance.now() - dt * 1000;
      stepRace(performance.now());
      return CA.liberty.race();
    },
    race: () => {
      if (!race) return null;
      return {
        over: !!race.over,
        time: race.time,
        bonus: race.bonus,
        place: race.place || 0,
        madeIt: !!race.madeIt,
        speed: race.speed || 0,
        banner: race.banner || "",
        ticket: RACE_TICKET,
        checks: (race.checks || []).map((c) => ({ name: c.name, hit: !!c.hit })),
        pose: race.pose || null
      };
    },
    build: startBuild,
    spin: spinWheel,
    near: captainNear,
    session: () => session,
    contentProblems,
    practiceFor: (q) => practiceFor(q),
    tier: (id, n) => { bag().tiers[id] = n; return tierOf(id); },
    pennant: () => !!bag().pennant
  };
  window.CaptainLiberty = CA.liberty;
})();
