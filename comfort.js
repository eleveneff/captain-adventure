/* How to play, bigger text, reduce motion, and the family save page.
   Coins, prices, and the W/Z/A/S plus arrow controls stay as they are. */
(function () {
  const style = document.createElement("style");
  style.textContent = [
    "#sport-pill{position:fixed;top:96px;left:50%;transform:translateX(-50%);z-index:65;display:none;align-items:center;gap:14px;min-height:72px;padding:10px 28px 10px 18px;border-radius:999px;border:4px solid #1a1028;color:#fff;font:800 28px/1 Trebuchet MS,system-ui,sans-serif;letter-spacing:.04em;text-shadow:0 2px 0 #1a1028;box-shadow:0 6px 0 rgba(0,0,0,.28);pointer-events:none;white-space:nowrap}",
    "#sport-pill.show{display:flex}#sport-pill .ico{font-size:32px;line-height:32px;width:40px;text-align:center}",
    "#howto{position:fixed;inset:0;z-index:80;display:none;align-items:center;justify-content:center;background:rgba(8,16,32,.45)}",
    "#howto.show{display:flex}",
    "#howto .card{width:min(640px,92vw);background:#fff;border:4px solid #1e5fa8;border-radius:18px;padding:18px 20px;font:700 18px Trebuchet MS,sans-serif;color:#10243f}",
    "#howto h2{margin:0 0 8px;font-size:28px}",
    "#howto .row{display:flex;gap:16px;align-items:center;margin:12px 0}",
    "#howto kbd{background:#10243f;color:#fff;border-radius:6px;padding:2px 6px}",
    "#howto button{font:800 18px Trebuchet MS,sans-serif;background:#1e5fa8;color:#fff;border:0;border-radius:12px;padding:10px 16px}",
    "#grown-panel{position:fixed;inset:0;z-index:70;display:none;align-items:center;justify-content:center;background:rgba(8,16,32,.45)}",
    "#grown-panel.show{display:flex}",
    "#grown-panel .grown-card{width:min(680px,100%);max-height:calc(100vh - 32px);overflow:auto;background:#fff;border:4px solid #1e5fa8;border-radius:18px;padding:16px;font:700 16px Trebuchet MS,sans-serif;color:#10243f}",
    "#grown-panel textarea{width:100%;min-height:72px;max-height:96px}",
    "body.ca-big-text #panel .card,body.ca-big-text #mg,body.ca-big-text #howto .card,body.ca-big-text .grown-card{zoom:1.15}",
    "#settings{width:320px}",
    "body.ca-reduce-motion,body.ca-reduce-motion *{animation:none !important;transition:none !important;scroll-behavior:auto !important}",
    "@media (min-width:1000px) and (min-height:700px){",
    "#mg .mg-pad.on button,#mg .mg-pad.on button.wide{min-width:92px !important;width:92px !important;max-width:none !important;min-height:84px !important;height:92px !important;font-size:22px !important}",
    "#mg .mg-pad.on button.wide{min-width:156px !important;width:156px !important}",
    "#mg .mg-pad.on.ball .pad-side.left,#mg .mg-pad.on .pad-side.left{display:grid !important;grid-template-columns:92px 92px 92px !important;grid-template-rows:92px 92px 92px !important;width:288px !important;gap:6px !important}",
    "#mg .mg-pad.on .pad-side.left button[data-k=up]{grid-column:2;grid-row:1}",
    "#mg .mg-pad.on .pad-side.left button[data-k=left]{grid-column:1;grid-row:2}",
    "#mg .mg-pad.on .pad-side.left button[data-k=right]{grid-column:3;grid-row:2}",
    "#mg .mg-pad.on .pad-side.left button[data-k=down]{grid-column:2;grid-row:3}",
    "#mg .mg-pad.on.call button,#mg .mg-pad.on.call button.wide{flex:1 1 18% !important;width:auto !important;min-width:120px !important;height:84px !important;font-size:22px !important}",
    "}"
  ].join("");
  document.head.appendChild(style);

  function say(text) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = text;
    toast.classList.remove("hidden");
    clearTimeout(say.t);
    say.t = setTimeout(() => toast.classList.add("hidden"), 1600);
  }
  function state() {
    return window.CaptainAdventure && CaptainAdventure.state && CaptainAdventure.state();
  }
  function paintPrefs() {
    const s = state();
    if (!s) return;
    document.body.classList.toggle("ca-big-text", !!s.bigText);
    document.body.classList.toggle("ca-reduce-motion", !!s.reduceMotion);
    window.CAReduceMotion = !!s.reduceMotion;
    const big = document.getElementById("big-text");
    const motion = document.getElementById("reduce-motion");
    if (big) big.textContent = "Bigger text: " + (s.bigText ? "On" : "Off");
    if (motion) motion.textContent = "Reduce motion: " + (s.reduceMotion ? "On" : "Off");
  }
  function togglePref(key, label) {
    const s = state();
    if (!s) return;
    s[key] = !s[key];
    if (CaptainAdventure.save) CaptainAdventure.save();
    paintPrefs();
    say(label + " is " + (s[key] ? "on" : "off") + ".");
  }
  function ipadLayout() {
    const w = window.innerWidth, h = window.innerHeight;
    const touch = navigator.maxTouchPoints > 0 || window.matchMedia("(pointer: coarse)").matches;
    return touch && Math.min(w, h) >= 700 && Math.max(w, h) >= 1000;
  }
  let howTimer = 0;
  function hideHow() {
    clearInterval(howTimer);
    const layer = document.getElementById("howto");
    if (layer) layer.classList.remove("show");
  }
  function showHow(storeFlag) {
    let layer = document.getElementById("howto");
    if (!layer) {
      layer = document.createElement("div");
      layer.id = "howto";
      layer.innerHTML = '<div class="card"><h2>How to play</h2><p>This card stays for 10 seconds. You can close it sooner.</p><div class="row"><div><b>Walk</b><br><kbd>W</kbd> forward <kbd>Z</kbd> back <kbd>A</kbd> left <kbd>S</kbd> right</div></div><p>The arrow keys do the same.</p><p>Stand on a glowing ring, then press <kbd>E</kbd>.</p><button id="howto-x" type="button">Got it</button> <span id="howto-sec"></span></div>';
      document.body.appendChild(layer);
      layer.querySelector("#howto-x").onclick = () => hideHow();
    }
    layer.classList.add("show");
    if (storeFlag) {
      const s = state();
      if (s) {
        s.howPlayed = 1;
        if (CaptainAdventure.save) CaptainAdventure.save();
      }
    }
    let left = 10;
    const sec = document.getElementById("howto-sec");
    if (sec) sec.textContent = left + " seconds";
    clearInterval(howTimer);
    howTimer = setInterval(() => {
      left -= 1;
      if (sec) sec.textContent = Math.max(0, left) + " seconds";
      if (left <= 0) hideHow();
    }, 1000);
  }
  function maybeShowHow() {
    const s = state();
    if (!s || s.howPlayed) return;
    if (!ipadLayout()) return;
    showHow(true);
  }
  window.CAWorldCovered = function () {
    const panel = document.getElementById("panel");
    if (panel && !panel.classList.contains("hidden")) return true;
    const mg = document.getElementById("mg");
    if (mg && !mg.classList.contains("hidden")) return true;
    const how = document.getElementById("howto");
    if (how && how.classList.contains("show")) return true;
    const grown = document.getElementById("grown-panel");
    if (grown && grown.classList.contains("show")) return true;
    return false;
  };

  let grownOk = false;
  function openGrown() {
    const panel = document.getElementById("grown-panel");
    const card = panel.querySelector(".grown-card");
    if (!grownOk) {
      card.innerHTML = '<h2>Grown-ups</h2><p>Please ask a grown-up. What is 12 × 8?</p><input id="grown-ans" inputmode="numeric" style="font-size:22px;padding:8px;width:120px"> <button id="grown-go" type="button">Open</button> <button class="ghost" id="grown-x" type="button">Close</button>';
      panel.classList.add("show");
      card.querySelector("#grown-go").onclick = () => {
        if (card.querySelector("#grown-ans").value.trim() === "96") { grownOk = true; openGrown(); }
        else say("That is not it. Please ask a grown-up.");
      };
      card.querySelector("#grown-x").onclick = () => panel.classList.remove("show");
      return;
    }
    const s = state();
    card.innerHTML = '<h2>Family page</h2><p>Coins now: ' + (s ? s.score : 0) + '.</p>'
      + '<h2>Save backup</h2><p>Export keeps coins, items, outfits, and progress. A bad file does not replace this save.</p>'
      + '<button id="save-export" type="button">Export save</button> <button id="save-copy" type="button">Copy save</button>'
      + '<p><textarea id="save-in" placeholder="Paste a save here"></textarea></p>'
      + '<p><input id="save-file" type="file" accept="application/json,.json"></p>'
      + '<button id="save-check" type="button">Check this save</button> <span id="save-note"></span>'
      + '<div id="save-confirm"></div>'
      + '<button id="grown-x" type="button">Close</button>';
    panel.classList.add("show");
    card.querySelector("#grown-x").onclick = () => { grownOk = false; panel.classList.remove("show"); };
    card.querySelector("#save-export").onclick = () => downloadSave();
    card.querySelector("#save-copy").onclick = () => copySave();
    card.querySelector("#save-file").onchange = (ev) => {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => { card.querySelector("#save-in").value = String(reader.result || ""); checkSaveIn(); };
      reader.readAsText(file);
    };
    card.querySelector("#save-check").onclick = () => checkSaveIn();
  }
  function saveText() { return window.CASavePort.exportSave(state()); }
  function downloadSave() {
    const blob = new Blob([saveText()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "captain-save.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    say("The save file is downloading.");
  }
  function copySave() {
    const text = saveText();
    const done = () => say("The save is copied.");
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, done);
    else done();
  }
  function checkSaveIn() {
    const card = document.querySelector("#grown-panel .grown-card");
    const note = card.querySelector("#save-note");
    const box = card.querySelector("#save-confirm");
    const read = window.CASavePort.readImport(card.querySelector("#save-in").value);
    if (!read.ok) {
      box.innerHTML = "";
      note.textContent = read.error + " This save was not changed.";
      return;
    }
    const sum = read.summary;
    note.textContent = "";
    box.innerHTML = '<div><b>Replace this save?</b><p>' + sum.coins + ' coins.</p><p>Items: ' + (sum.items.join(", ") || "none") + '.</p><p>Outfits: ' + (sum.outfits.join(", ") || "none") + '.</p><p>Stars and places: ' + (sum.stamps.join(", ") || "none") + '.</p><button id="save-yes" type="button">Replace my save</button> <button id="save-no" type="button">Keep this save</button></div>';
    box.querySelector("#save-no").onclick = () => { box.innerHTML = ""; note.textContent = "Kept the current save."; };
    box.querySelector("#save-yes").onclick = () => {
      const again = window.CASavePort.readImport(card.querySelector("#save-in").value);
      if (!again.ok) { box.innerHTML = ""; note.textContent = again.error + " This save was not changed."; return; }
      const wrote = window.CASavePort.commitImport(again.save);
      if (!wrote.ok) { note.textContent = wrote.error; return; }
      location.reload();
    };
  }

  function boot() {
    if (!window.CaptainAdventure || !window.CASavePort) return;
    const settings = document.getElementById("settings");
    if (settings && !document.getElementById("howto-open")) {
      const how = document.createElement("button");
      how.id = "howto-open";
      how.className = "btn small";
      how.textContent = "How to play";
      how.onclick = () => showHow(false);
      settings.appendChild(how);
      const big = document.createElement("button");
      big.id = "big-text";
      big.className = "btn small";
      big.onclick = () => togglePref("bigText", "Bigger text");
      settings.appendChild(big);
      const motion = document.createElement("button");
      motion.id = "reduce-motion";
      motion.className = "btn small";
      motion.onclick = () => togglePref("reduceMotion", "Reduce motion");
      settings.appendChild(motion);
      const grown = document.createElement("button");
      grown.id = "grown-open";
      grown.className = "btn small";
      grown.textContent = "Grown-ups";
      grown.onclick = () => openGrown();
      settings.appendChild(grown);
      const panel = document.createElement("div");
      panel.id = "grown-panel";
      panel.innerHTML = '<div class="grown-card"></div>';
      document.body.appendChild(panel);
    }
    paintPrefs();
    maybeShowHow();
    if (CaptainAdventure.setScore && !CaptainAdventure.setScore.__coin) {
      const orig = CaptainAdventure.setScore.bind(CaptainAdventure);
      function wrapped(n) {
        const before = state() ? state().score : 0;
        orig(n);
        if (Number(n) > Number(before) && window.CASfx) CASfx.play("coin");
      }
      wrapped.__coin = true;
      CaptainAdventure.setScore = wrapped;
    }
    const mg = document.getElementById("mg");
    if (mg && window.MutationObserver) {
      let wasHidden = mg.classList.contains("hidden");
      new MutationObserver(() => {
        const hidden = mg.classList.contains("hidden");
        if (wasHidden && !hidden && window.CASfx) CASfx.play("door");
        wasHidden = hidden;
      }).observe(mg, { attributes: true, attributeFilter: ["class"] });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
