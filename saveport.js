/* Shared save envelope. A bad file never replaces the current save.
   The envelope name matches docs/SAVE-FORMAT.md so Captain and Princess
   backups use the same checks. */
(function () {
  const KEY = "captain-adventure-save-v1";
  const FORMAT = "princess-explorer-save";
  const FORMAT_VERSION = 1;
  const NAMES = {"sweep": "Sweep", "dive": "Dive", "slant": "Quick Slant", "bomb": "Long Bomb", "sardine": "Sardine", "mackerel": "Mackerel", "puffer": "Pufferfish", "snapper": "Red Snapper", "squid": "Squid", "crab": "Hermit Crab", "boot": "Old Boot", "tuna": "Bluefin Tuna", "marlin": "Golden Marlin", "dragon": "Rainbow Sea Dragon", "dress-pink": "Pink Ball Gown", "dress-blue": "Sky Blue Gown", "dress-gold": "Golden Ball Gown", "tennis-white": "White Tennis Kit", "tennis-pink": "Pink Tennis Kit", "tennis-green": "Forest Tennis Kit", "crown-gold": "Gold Crown", "crown-silver": "Silver Tiara", "hat-sun": "Garden Sun Hat", "hat-visor": "Tennis Visor", "hair-blonde": "Golden Blonde", "hair-strawberry": "Strawberry Blonde", "hair-platinum": "Platinum Waves", "hair-braids": "Princess Braids", "shoes-pink": "Pink Slippers", "shoes-sparkle": "Sparkle Heels", "shoes-tennis": "Court Sneakers", "acc-none": "None", "acc-wand": "Magic Wand", "acc-cape": "Royal Cape", "acc-necklace": "Heart Necklace", "dec-rug": "Rose Rug", "dec-portrait": "Royal Portrait", "dec-chandelier2": "Crystal Chandelier", "dec-biscuit-bed": "Sir Biscuit's Silk Bed", "dec-biscuit-toy": "Squeaky Crown Toy", "dec-balloons": "Party Balloons", "g-roses": "Climbing Roses", "g-fountain": "Sparkle Fountain", "g-greenhouse": "Mini Greenhouse", "g-fruit": "Fruit Trees", "g-birdbath": "Bird Bath", "g-butterflies": "Butterfly Garden", "uniform-navy": "Navy Uniform", "uniform-white": "Dress Whites", "uniform-red": "Racing Red Jacket", "uniform-teal": "Sea Teal Kit", "hat-captain": "Captain's Hat", "hat-cap": "Racing Cap", "hat-bandana": "Sea Bandana", "hat-helm": "BlueFlame Helmet", "hair-blond": "Sunny Blond", "hair-sandy": "Sandy Waves", "hair-spiky": "Spiky Blond", "shoes-black": "Deck Shoes", "shoes-boots": "Sea Boots", "shoes-race": "Racing Sneakers", "acc-spyglass": "Spyglass", "acc-compass": "Gold Compass", "acc-scarf": "Wind Scarf", "trk-loop": "Loop-the-Loop", "trk-jump": "Jump Ramp", "trk-boost": "Boost Pads", "trk-bank": "Banked Turns", "trk-cork": "Corkscrew Spiral", "trk-rings": "Flame Rings", "cargo": "Cargo Delivery", "fuel": "Fuel Planning", "treasure": "Treasure Hunt", "rescue": "Sea Rescue", "home": "\\u{1F3DD}\\uFE0F Home Island", "place_value": "Place Value & Number Sense", "operations": "Operations", "word_problems": "Word Problems", "fractions_decimals": "Fractions & Decimals", "geometry": "Geometry", "measurement": "Measurement", "data": "Data & Graphs", "algebra_patterns": "Algebra & Patterns", "main_idea": "Main Idea", "details": "Supporting Details", "inference": "Inference", "vocab_in_context": "Vocabulary in Context", "tone": "Tone & Mood", "synonym": "Synonyms", "sentence_completion": "Sentence Completion", "lifeguard": "Lifeguard Tower", "boathouse": "Pier & Boathouse", "fort": "Island Fort", "observatory": "Sky Observatory", "hq": "Secret HQ", "pool": "Swimming pool", "garage": "Hidden boat garage", "tower": "Lookout tower", "trophy": "Treasure room", "slide": "Pool water slide", "course": "Training course", "aqua": "Aquarium room", "roof": "Rooftop hangout", "tunnel": "Underground passage", "powerboat": "Power Boat Dock", "sailboat": "Sailboat Harbor", "volcano": "Lava Volcano", "minefield": "Minefield", "laser": "Laser Maze", "football": "Football Field", "baseball": "Baseball Diamond", "tennis": "Tennis Court", "gridiron-cup": "Gridiron Cup", "yacht": "Yacht", "blueflame": "BlueFlame"};

  function plain(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
  }
  function friendly(id) {
    if (NAMES[id]) return NAMES[id];
    return "Saved item";
  }
  function summarize(save) {
    const shop = plain(save.shop) ? save.shop : {};
    const owned = plain(shop.owned) ? Object.keys(shop.owned).filter((id) => shop.owned[id]) : [];
    const outfits = plain(shop.equip) ? Object.assign({}, shop.equip) : {};
    const lair = save.v45 && plain(save.v45.owned) ? Object.keys(save.v45.owned).filter((id) => save.v45.owned[id]) : [];
    const badges = plain(save.badges) ? Object.keys(save.badges).filter((id) => save.badges[id]) : [];
    const prizes = Array.isArray(save.prizes) ? save.prizes.slice() : [];
    return {
      coins: Math.max(0, Math.floor(Number(save.score) || 0)),
      items: owned.map(friendly),
      outfits: Object.keys(outfits).map((slot) => friendly(outfits[slot])),
      stamps: badges.map(friendly).concat(lair.map(friendly)).concat(prizes.map(friendly))
    };
  }
  function checkSave(save) {
    if (!plain(save)) return "That file is not a save.";
    if (Object.prototype.hasOwnProperty.call(save, "__proto__")) return "That file is not a save.";
    if (!Number.isFinite(save.score) || save.score < 0 || save.score > 1000000000) return "That file has no coin count.";
    if (save.shop != null && !plain(save.shop)) return "That file's items are not a list.";
    return "";
  }
  function exportSave(save) {
    return JSON.stringify({
      format: FORMAT,
      formatVersion: FORMAT_VERSION,
      game: "captain-adventure",
      exportedAt: new Date().toISOString(),
      save: save
    });
  }
  function readImport(text) {
    let data;
    try { data = JSON.parse(String(text || "").replace(/^\uFEFF/, "")); }
    catch (err) { return { ok: false, error: "That is not a save file." }; }
    let save = data;
    if (plain(data) && (data.format || data.formatVersion || data.save)) {
      if (data.format !== FORMAT) return { ok: false, error: "That file is not a Captain Adventure save." };
      if (!Number.isFinite(data.formatVersion) || data.formatVersion < 1) return { ok: false, error: "That file's version is missing." };
      save = data.save;
    }
    const error = checkSave(save);
    if (error) return { ok: false, error: error };
    return { ok: true, save: save, summary: summarize(save) };
  }
  function commitImport(save) {
    const checked = checkSave(save);
    if (checked) return { ok: false, error: checked };
    let previous = null, had = false;
    try {
      previous = localStorage.getItem(KEY);
      had = previous != null;
    } catch (err) { return { ok: false, error: "The current save could not be read." }; }
    try {
      localStorage.setItem(KEY, JSON.stringify(save));
      const back = JSON.parse(localStorage.getItem(KEY));
      if (checkSave(back)) throw new Error("write");
    } catch (err) {
      try { if (had) localStorage.setItem(KEY, previous); else localStorage.removeItem(KEY); }
      catch (ignore) {}
      return { ok: false, error: "The save was not replaced." };
    }
    return { ok: true };
  }
  window.CASavePort = {
    key: KEY, format: FORMAT, formatVersion: FORMAT_VERSION,
    friendly: friendly, summarize: summarize, exportSave: exportSave,
    readImport: readImport, commitImport: commitImport
  };
})();
