/* Walkable outer shores and boat-side lessons.
   Progress lives on state.v52. Coins, fuel, and older discoveries stay as they are.
   Sports mini-games are owned by another branch; this file does not touch them. */
(function () {
  const CA = window.CaptainAdventure;
  if (!CA || !CA.scene || !CA.deep || !CA.isl) return;

  const PAY_FIRST = 10;
  const PAY_SECOND = 5;
  const LAMP_PRICE = 25;

  const SETS = {
    "parrot-shells": {
      place: "parrot",
      name: "Shell count",
      blurb: "Count what you see, and leave it there.",
      questions: [
        q("Mara counted twelve shells under the largest palm and left every one.",
          "How many shells did Mara take with her?",
          ["0", "3", "6", "12"], 0, "She counted them and left all twelve."),
        q("Twelve shells are on the sand. A parrot picks up 3 and drops those same 3.",
          "How many shells are on the sand afterward?",
          ["12", "9", "15", "3"], 0, "Picking up and dropping the same shells does not change the count."),
        q("Mara counted by twos: 2, 4, 6, 8, 10, 12.",
          "How many pairs is twelve shells?",
          ["6", "12", "2", "24"], 0, "Twelve split into twos is 12 ÷ 2 = 6.")
      ]
    },
    "parrot-tide": {
      place: "parrot",
      name: "Tide and time",
      blurb: "A rising tide can lift a knot off a root.",
      questions: [
        q("The walk down the path takes 10 minutes. Retieing the bow line takes 2 minutes.",
          "How many minutes is the walk plus the knot?",
          ["12", "8", "20", "2"], 0, "10 + 2 = 12."),
        q("High water is at 4 o'clock. Mara leaves one hour before high water.",
          "What time does she leave?",
          ["3 o'clock", "5 o'clock", "4 o'clock", "2 o'clock"], 0, "One hour before 4 is 3."),
        q("The tide rises for 4 hours. Mara waits those same 4 hours before she unties.",
          "Has the tide been rising the whole time she waited?",
          ["Yes", "No", "Only for 1 hour", "Only at the end"], 0, "She waited the same 4 hours the tide was rising.")
      ]
    },
    "parrot-listen": {
      place: "parrot",
      name: "Listen first",
      blurb: "Look closely, take nothing, and listen before you speak.",
      questions: [
        q("A blue parrot landed on the chart table and said one word.",
          "Which word did the parrot say?",
          ["rope", "coins", "storm", "map"], 0, "The crew laughed because the parrot said rope."),
        q("Mara did not bring food up the path.",
          "Why did she leave the food on the boat?",
          ["A fed parrot may stop hunting for fruit", "The path was closed", "Parrots do not eat", "The shells were the food"], 0, "A parrot fed from a hand may stop looking for its own fruit."),
        q("Mara wrote two facts in the notebook before she left.",
          "Which pair matches what she wrote?",
          ["The palms were healthy and the path was dry", "The path was flooded and the birds were gone", "She took the shells home", "She fed the birds"], 0, "She wrote that the palms were healthy and the path was dry.")
      ]
    },
    "sand-measure": {
      place: "sandbar",
      name: "Measure the bar",
      blurb: "The sandbar is 15 paces long and 7 paces wide.",
      questions: [
        q("The bar is 15 paces long and 7 paces wide.",
          "How many paces longer is it than it is wide?",
          ["8", "22", "7", "15"], 0, "15 − 7 = 8."),
        q("A 3-pace rope is laid along the 15-pace length.",
          "How many ropes cover the length?",
          ["5", "3", "15", "45"], 0, "15 ÷ 3 = 5."),
        q("You walk across the 7-pace width and back again.",
          "How many paces is the round trip?",
          ["14", "7", "21", "10"], 0, "7 + 7 = 14.")
      ]
    },
    "sand-tide": {
      place: "sandbar",
      name: "Tide table",
      blurb: "Shallow sand is not a safe channel.",
      questions: [
        q("High tide is at 3 o'clock. Low tide is 6 hours later.",
          "What time is low tide?",
          ["9 o'clock", "6 o'clock", "3 o'clock", "12 o'clock"], 0, "3 + 6 = 9."),
        q("The water rises 2 feet each hour for 3 hours.",
          "How many feet does it rise?",
          ["6", "5", "2", "8"], 0, "2 × 3 = 6."),
        q("A boat needs 4 feet of water. The water is 2 feet deep and rises 1 foot each hour.",
          "How many hours until the boat can float?",
          ["2", "4", "1", "6"], 0, "2 feet plus 2 more feet is 4. That takes 2 hours.")
      ]
    },
    "sand-deep": {
      place: "sandbar",
      name: "Which way is deep",
      blurb: "Tan on the chart is shallow. Blue is deep.",
      questions: [
        q("You are standing on the tan sand. The chart's deep water is blue.",
          "Which way should the boat point to reach deep water?",
          ["Toward the blue", "Farther onto the tan sand", "At the red-and-white marker", "Back along the sand"], 0, "Deep water is the blue, not more sand."),
        q("The red-and-white marker stands on the bar so boats can see the shallow sand.",
          "What should a captain do when the marker comes into view?",
          ["Steer around the shallow sand", "Speed up and cross the bar", "Anchor on the sand", "Ignore the marker"], 0, "The marker means shallow sand. Go around it."),
        q("Home harbor is toward the center of the bay. The open sea is outward past the bar.",
          "From the sandbar, where is the deeper water?",
          ["Out past the bar, off the sand", "On top of the sand", "Under the marker pole", "Only at the home dock"], 0, "The bar itself is the shallow part.")
      ]
    },
    "light-beam": {
      place: "lighthouse",
      name: "Beam direction",
      blurb: "This is the sea-sight rock, not the home lighthouse.",
      questions: [
        q("A beam helps boats see the rock before they reach it.",
          "Where should the lamp point?",
          ["Out over the water", "Straight down at the sand", "At the home harbor only", "Into the tower"], 0, "Boats are on the water, so the beam points out to sea."),
        q("You already climbed the lighthouse at home. This tower is a second light.",
          "How many lighthouses have you visited if you count both?",
          ["2", "1", "0", "4"], 0, "The home light plus this sea-sight rock is 2."),
        q("A full circle is 360 degrees. The lamp turns halfway around.",
          "How many degrees is a half turn?",
          ["180", "90", "360", "45"], 0, "Half of 360 is 180.")
      ]
    },
    "light-stripes": {
      place: "lighthouse",
      name: "Count the stripes",
      blurb: "Six stripes: red, white, red, white, red, white.",
      questions: [
        q("The tower has 6 stripes. Every other stripe is red, starting with red at the bottom.",
          "How many red stripes are there?",
          ["3", "6", "2", "4"], 0, "Red, white, red, white, red, white. That is 3 red stripes."),
        q("You have climbed past 4 of the 6 stripes.",
          "How many stripes are still above you?",
          ["2", "4", "6", "10"], 0, "6 − 4 = 2."),
        q("The bottom stripe is red. The colors alternate.",
          "What color is the top stripe?",
          ["White", "Red", "Blue", "Gold"], 0, "Stripe 6 is white when stripe 1 is red.")
      ]
    },
    "light-log": {
      place: "lighthouse",
      name: "Write the log",
      blurb: "A log is a fact the next captain can use.",
      questions: [
        q("A useful log line tells a later crew what you actually saw.",
          "Which line belongs in the log?",
          ["The lamp faces the channel", "The rock is made of cake", "We saw a dragon", "The sea is a road"], 0, "The lamp's direction is a fact a later captain can use."),
        q("Keeping the lamp lit is a promise to boats.",
          "What does a dark lamp mean for a boat nearby?",
          ["The crew cannot see the rock in time", "The boat goes faster", "The tide stops", "The log writes itself"], 0, "Without the light, the rock is easy to miss."),
        q("You write the time, then the heading, then the lamp.",
          "Which order matches that plan?",
          ["Time, heading, lamp", "Lamp, time, heading", "Heading only", "Lamp only"], 0, "The plan was time, then heading, then the lamp.")
      ]
    },
    "light-lamp": {
      place: "lighthouse",
      name: "Light the lamp",
      blurb: "Pay 25 coins to tend the lamp. A perfect first try refunds 1.",
      price: LAMP_PRICE,
      refund: 1,
      questions: [
        q("The lamp burns only when someone checks the oil.",
          "What do you check before you light it?",
          ["The oil", "The sandbar's length", "A parrot's shells", "The home garage"], 0, "A lamp needs oil before it will burn."),
        q("You paid 25 coins to tend the lamp. A perfect first try gives 1 coin back.",
          "How many coins does a perfect first try cost in the end?",
          ["24", "25", "26", "1"], 0, "25 − 1 = 24."),
        q("The lit lamp is a promise, not a prize.",
          "Who is the light for?",
          ["Boats that need to see the rock", "Only the captain who paid", "The parrots", "The sandbar marker"], 0, "The beam is for boats on the water.")
      ]
    },
    "dolphin-count": {
      place: "dolphins",
      boat: true,
      name: "Count the pod",
      blurb: "Stay in the boat and count.",
      questions: [
        q("Eight dolphins are in the pod. Half of them leap.",
          "How many dolphins leap?",
          ["4", "8", "2", "6"], 0, "Half of 8 is 4."),
        q("Eight dolphins swim by. Two leave the pod.",
          "What fraction of the pod is still here?",
          ["3/4", "1/2", "1/8", "2/8"], 0, "6 of 8 remain, and 6/8 is 3/4."),
        q("Dolphins stay in a pod while they hunt and watch for danger.",
          "Why do they swim together?",
          ["To help each other hunt and stay safe", "Because the water is too cold alone", "To sleep on the sand", "To carry the boat"], 0, "A pod is a group that hunts and watches together.")
      ]
    },
    "whale-scale": {
      place: "whale",
      boat: true,
      name: "How many boats long",
      blurb: "Compare lengths. Stay in the boat.",
      questions: [
        q("A blue whale is about 100 feet long. This power boat is 20 feet long.",
          "How many boats long is the whale?",
          ["5", "4", "100", "20"], 0, "100 ÷ 20 = 5."),
        q("One whale is 100 feet long. Another is 80 feet long.",
          "Which length is longer?",
          ["100 feet", "80 feet", "They are equal", "20 feet"], 0, "100 is more than 80."),
        q("The whale was last seen in deep water, not in the harbor.",
          "Where was the whale last seen?",
          ["In the deep water", "On the sandbar", "Inside the home lighthouse", "On the dock"], 0, "Whales feed in deep water, not on the sand.")
      ]
    },
    "treasure-code": {
      place: "treasure",
      boat: true,
      name: "Read the code",
      blurb: "Three steps, in order. There is no chest to walk to.",
      questions: [
        q("The buoy's code has three steps: face home, count 4 orange buoys, then turn toward dark water.",
          "What is the first step?",
          ["Face home", "Count 4 orange buoys", "Turn toward dark water", "Dig a chest"], 0, "The code starts by facing home."),
        q("Step 2 says to count 4 orange buoys. You have counted 3.",
          "How many more orange buoys do you count?",
          ["1", "4", "3", "7"], 0, "4 − 3 = 1."),
        q("The code ends by turning toward dark water. It does not say to land.",
          "Is there a chest on this buoy to walk to?",
          ["No", "Yes", "Only at low tide", "Only after 4 buoys"], 0, "The buoy is a marker. The code is the lesson.")
      ]
    },
    "treasure-bearing": {
      place: "treasure",
      boat: true,
      name: "Plot a bearing",
      blurb: "Home is the center. The buoy is outward.",
      questions: [
        q("Home harbor is at the center of the bay. The treasure buoy is outward.",
          "Which way is the bearing back to home?",
          ["Inward, toward the center", "Farther out to sea", "Along the sandbar", "Up the lighthouse"], 0, "Home is inward from an outward buoy."),
        q("A circle has 360 degrees. You turn one quarter of the way around.",
          "How many degrees is a quarter turn?",
          ["90", "180", "45", "360"], 0, "360 ÷ 4 = 90."),
        q("You face home, then turn 90 degrees toward dark water.",
          "Are you still facing home?",
          ["No", "Yes", "Only if the tide is high", "Only on the sandbar"], 0, "A quarter turn means you are no longer facing the way you started.")
      ]
    }
  };

  function q(fact, question, choices, answer, explanation) {
    const practice = {
      question: "Practice, for 0 coins. " + explanation + " Which choice matches that fact?",
      choices: [explanation, "The opposite is true", "Skip the count", "The sea writes the answer"],
      answer: 0,
      explanation: explanation
    };
    return { fact: fact, question: question, choices: choices, answer: answer, explanation: explanation, practice: practice };
  }

  function state() { return CA.state(); }
  function bag() {
    const s = state();
    if (!s.v52 || typeof s.v52 !== "object" || Array.isArray(s.v52)) s.v52 = {};
    const v = s.v52;
    v.ver = 1;
    if (!v.cleared || typeof v.cleared !== "object") v.cleared = {};
    if (!v.tries || typeof v.tries !== "object") v.tries = {};
    if (v.lamp == null) v.lamp = 0;
    return v;
  }
  function coins() { return Math.max(0, Math.floor(Number(state().score) || 0)); }
  function addCoins(n) {
    const next = coins() + n;
    if (CA.setScore) CA.setScore(next);
    else state().score = next;
    return coins();
  }
  function persist() { if (CA.save) CA.save(); }

  const K = CA.gfxKit;
  const sights = () => (CA.deep && CA.deep.SIGHTS) || [];
  const sight = (id) => sights().find((s) => s.id === id);
  const parrot = () => (CA.isl.L || []).find((j) => j.id === "parrot");

  const stations = [];
  let card = null;
  let session = null;
  let promptEl = null;

  function shorePoint(id, dist) {
    const s = sight(id);
    if (!s) return null;
    const len = Math.hypot(s.x, s.z) || 1;
    return { x: s.x - (s.x / len) * dist, z: s.z - (s.z / len) * dist, yaw: Math.atan2(-s.x, -s.z) };
  }

  function addMesh(geo, color, x, y, z, parent, name) {
    const mesh = new K.Mesh(geo, new K.Lambert({ color: color }));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = name || "outlying-prop";
    mesh.userData.packKeep = 1;
    parent.add(mesh);
    return mesh;
  }

  function dock(parent, length) {
    const group = new K.Group();
    group.name = "outlying-dock";
    group.userData.packKeep = 1;
    parent.add(group);
    const plank = addMesh(new K.Box(1.4, 0.16, length), 0xa07848, 0, 0.35, length / 2, group, "outlying-dock");
    addMesh(new K.Cyl(0.16, 0.16, 1.3, 8), 0x6d4c2f, -0.55, 0.15, 0.4, group, "outlying-dock");
    addMesh(new K.Cyl(0.16, 0.16, 1.3, 8), 0x6d4c2f, 0.55, 0.15, 0.4, group, "outlying-dock");
    addMesh(new K.Cyl(0.16, 0.16, 1.3, 8), 0x6d4c2f, -0.55, 0.15, length - 0.4, group, "outlying-dock");
    addMesh(new K.Cyl(0.16, 0.16, 1.3, 8), 0x6d4c2f, 0.55, 0.15, length - 0.4, group, "outlying-dock");
    const apron = addMesh(new K.Cyl(2.2, 2.4, 0.18, 16), 0xe7c48a, 0, 0.16, -0.4, group, "outlying-apron");
    apron.receiveShadow = true;
    return group;
  }

  function placeDock(id, length) {
    const s = sight(id);
    const spot = shorePoint(id, 0);
    if (!s || !spot) return null;
    const group = dock(CA.scene, length);
    group.position.set(s.x, 0, s.z);
    group.rotation.y = Math.atan2(-s.x, -s.z);
    const end = length + 6;
    const boat = shorePoint(id, end);
    return { group: group, boat: boat, land: shorePoint(id, 2.2) };
  }

  function ring(x, y, z, name) {
    const mesh = new K.Mesh(new K.Torus(0.85, 0.08, 8, 18), new K.Lambert({ color: 0xffc83d }));
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.name = name || "outlying-ring";
    mesh.userData.packKeep = 1;
    CA.scene.add(mesh);
    return mesh;
  }

  function station(id, x, z, y) {
    const set = SETS[id];
    const mark = ring(x, y + 0.2, z, "outlying-ring");
    stations.push({ id: id, x: x, z: z, y: y, name: set.name, boat: !!set.boat, ring: mark });
  }

  function walkDisk(x, z, r) {
    CA.walkCircles.push({ x: x, z: z, r: r });
  }
  function walkPath(x1, z1, x2, z2) {
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    const ang = Math.atan2(x2 - x1, z2 - z1);
    const hl = Math.hypot(x2 - x1, z2 - z1) / 2 + 0.8;
    CA.walkRects.push({ cx: cx, cz: cz, ang: ang, hw: 1.35, hl: hl });
  }

  function buildParrot() {
    const isle = parrot();
    if (!isle) return;
    const dockEnd = isle.dockEnd || isle.landSpot || { x: isle.cx, z: isle.cz };
    const inwardX = isle.cx - dockEnd.x;
    const inwardZ = isle.cz - dockEnd.z;
    const len = Math.hypot(inwardX, inwardZ) || 1;
    const ux = inwardX / len;
    const uz = inwardZ / len;
    const apron = addMesh(new K.Cyl(2.1, 2.3, 0.16, 14), 0xe7c48a, dockEnd.x, 0.18, dockEnd.z, CA.scene, "outlying-apron");
    apron.userData.packKeep = 1;
    const perch = { x: isle.cx - ux * 4 + uz * 5, z: isle.cz - uz * 4 - ux * 5 };
    const shells = { x: isle.cx + ux * 3, z: isle.cz + uz * 3 };
    walkPath(dockEnd.x, dockEnd.z, perch.x, perch.z);
    walkPath(dockEnd.x, dockEnd.z, shells.x, shells.z);
    station("parrot-shells", shells.x, shells.z, 0.7);
    station("parrot-tide", perch.x, perch.z, 0.7);
    station("parrot-listen", isle.cx + uz * 4, isle.cz - ux * 4, 0.7);
  }

  function buildSandbar() {
    const s = sight("sandbar");
    const placed = placeDock("sandbar", 8);
    if (!s || !placed) return;
    walkDisk(s.x, s.z, 7);
    const land = placed.land;
    walkPath(land.x, land.z, s.x, s.z);
    station("sand-measure", s.x + 2, s.z, 0.45);
    station("sand-tide", s.x - 2, s.z + 1.5, 0.45);
    station("sand-deep", s.x, s.z - 2, 0.45);
    placed.boat.id = "sandbar";
    return placed;
  }

  function buildLighthouse() {
    const s = sight("lighthouse");
    const placed = placeDock("lighthouse", 8);
    if (!s || !placed) return;
    walkDisk(s.x, s.z, 12);
    walkPath(placed.land.x, placed.land.z, s.x + 7, s.z);
    const ang = Math.atan2(s.z, s.x);
    station("light-beam", s.x + Math.cos(ang + 1.2) * 8, s.z + Math.sin(ang + 1.2) * 8, 0.55);
    station("light-stripes", s.x + Math.cos(ang + 2.2) * 8, s.z + Math.sin(ang + 2.2) * 8, 0.55);
    station("light-log", s.x + Math.cos(ang + 3.2) * 8, s.z + Math.sin(ang + 3.2) * 8, 0.55);
    station("light-lamp", s.x + Math.cos(ang + 0.4) * 7.2, s.z + Math.sin(ang + 0.4) * 7.2, 0.55);
    return placed;
  }

  function buildBoatStops() {
    ["dolphin-count", "whale-scale", "treasure-code", "treasure-bearing"].forEach((id) => {
      const place = SETS[id].place;
      const s = sight(place);
      if (!s) return;
      station(id, s.x, s.z, 1.2);
    });
  }

  const docks = {};
  function build() {
    bag();
    buildParrot();
    docks.sandbar = buildSandbar();
    docks.lighthouse = buildLighthouse();
    if (docks.sandbar) docks.sandbar.boatReach = 12;
    if (docks.lighthouse) docks.lighthouse.boatReach = 12;
    buildBoatStops();
    window.__outlyingGround = groundAt;
  }

  function groundAt(x, z) {
    const sand = sight("sandbar");
    if (sand && Math.hypot(x - sand.x, z - sand.z) < 7.2) return 0.32;
    const rock = sight("lighthouse");
    if (rock && Math.hypot(x - rock.x, z - rock.z) < 12) {
      if (Math.hypot(x - rock.x, z - rock.z) < 6.2) return null;
      return 0.5;
    }
    return null;
  }

  function pushRock() {
    if (!CA.captain || CA.mode !== "walk") return;
    const rock = sight("lighthouse");
    if (!rock) return;
    const p = CA.captain.position;
    const dx = p.x - rock.x;
    const dz = p.z - rock.z;
    const d = Math.hypot(dx, dz);
    if (d > 14 || d < 0.2 || d > 6.1) return;
    const k = 6.4 / d;
    p.x = rock.x + dx * k;
    p.z = rock.z + dz * k;
  }

  function nearest(x, z, boatMode) {
    let best = null;
    stations.forEach((st) => {
      if (!!st.boat !== !!boatMode) return;
      const d = Math.hypot(x - st.x, z - st.z);
      const reach = st.boat ? (sight(SETS[st.id].place).near || 18) : 3.2;
      if (d > reach) return;
      if (!best || d < best.d) best = { st: st, d: d };
    });
    return best;
  }

  function landAt(which) {
    const spot = which === "sandbar" ? docks.sandbar && docks.sandbar.land : docks.lighthouse && docks.lighthouse.land;
    if (!spot || !CA.exitVehicle || !CA.captain) return false;
    CA.exitVehicle();
    CA.captain.position.set(spot.x, groundAt(spot.x, spot.z) || 0.4, spot.z);
    CA.captain.rotation.y = spot.yaw || 0;
    return true;
  }

  function boatE(obj) {
    if (!obj || session) return false;
    const sand = docks.sandbar && docks.sandbar.boat;
    const rock = docks.lighthouse && docks.lighthouse.boat;
    const nearSand = sand && Math.hypot(obj.position.x - sand.x, obj.position.z - sand.z) < 12;
    const nearRock = rock && Math.hypot(obj.position.x - rock.x, obj.position.z - rock.z) < 12;
    const hit = nearest(obj.position.x, obj.position.z, true);
    if (!hit && !nearSand && !nearRock) return false;
    if (CA.keys) CA.keys.KeyE = false;
    if (nearSand) return landAt("sandbar");
    if (nearRock) return landAt("lighthouse");
    openSet(hit.st.id);
    return true;
  }

  function ensureCard() {
    if (card) return;
    card = document.createElement("div");
    card.id = "outlying-card";
    card.style.cssText = "display:none;position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(520px,92vw);background:#f7fbff;color:#14324a;border:4px solid #1e88e5;border-radius:18px;padding:16px 16px 12px;z-index:40;font:16px/1.35 Trebuchet MS,system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.25)";
    document.body.appendChild(card);
  }

  function showPrompt(text) {
    if (!promptEl) {
      promptEl = document.createElement("div");
      promptEl.id = "outlying-prompt";
      promptEl.style.cssText = "position:fixed;left:50%;bottom:92px;transform:translateX(-50%);background:rgba(10,40,70,.82);color:#fff;padding:6px 12px;border-radius:14px;z-index:6;font:600 14px system-ui,sans-serif;display:none";
      document.body.appendChild(promptEl);
    }
    if (!text || session) { promptEl.style.display = "none"; return; }
    promptEl.style.display = "block";
    promptEl.textContent = text;
  }

  function openSet(id) {
    const set = SETS[id];
    if (!set) return;
    if (set.price && !bag().lamp) {
      if (coins() < set.price) {
        showPrompt("The lamp tending costs " + set.price + " coins.");
        return;
      }
      addCoins(-set.price);
      bag().lamp = 1;
      persist();
    }
    session = { id: id, i: 0, first: [], phase: "ask", practice: false, second: false };
    render();
  }

  function render() {
    ensureCard();
    const set = SETS[session.id];
    const item = set.questions[session.i];
    const shown = session.phase === "practice" ? item.practice : item;
    const title = session.phase === "practice" ? "Practice · 0 coins" : set.name;
    const buttons = shown.choices.map((choice, i) =>
      `<button type="button" data-i="${i}" style="display:block;width:100%;margin:6px 0;padding:8px 10px;border-radius:10px;border:2px solid #1e88e5;background:#fff;text-align:left">${choice}</button>`
    ).join("");
    card.style.display = "block";
    card.innerHTML = `<div style="font-weight:800;margin-bottom:6px">${title}</div><div style="margin-bottom:8px">${shown.fact || item.fact}</div><div style="font-weight:700;margin-bottom:6px">${shown.question}</div>${buttons}<button type="button" data-i="close" style="margin-top:4px;background:none;border:0;color:#1e88e5">Close</button>`;
    card.querySelectorAll("button").forEach((btn) => {
      btn.onclick = () => choose(btn.getAttribute("data-i"));
    });
    const tower = CA.scene.getObjectByName("lighthouse");
    if (tower) tower.visible = false;
  }

  function choose(which) {
    if (which === "close") return closeCard();
    const set = SETS[session.id];
    const item = set.questions[session.i];
    const pick = Number(which);
    if (session.phase === "practice") {
      session.phase = "ask";
      session.second = true;
      render();
      return;
    }
    const right = pick === item.answer;
    if (!right) {
      session.phase = "practice";
      session.first[session.i] = false;
      render();
      return;
    }
    const firstTry = session.first[session.i] !== false && !session.second;
    session.first[session.i] = firstTry;
    const key = session.id;
    if (!bag().cleared[key]) {
      addCoins(firstTry ? PAY_FIRST : PAY_SECOND);
    }
    session.second = false;
    session.i += 1;
    if (session.i >= set.questions.length) return finish();
    session.phase = "ask";
    render();
  }

  function finish() {
    const id = session.id;
    const set = SETS[id];
    const perfect = session.first.length === set.questions.length && session.first.every(Boolean);
    const firstRound = !bag().cleared[id];
    if (firstRound && set.refund && perfect) addCoins(set.refund);
    if (firstRound) bag().cleared[id] = 1;
    bag().tries[id] = (bag().tries[id] || 0) + 1;
    persist();
    const paid = firstRound ? "" : " You already finished this lesson, so this round did not pay again.";
    ensureCard();
    card.style.display = "block";
    card.innerHTML = `<div style="font-weight:800">${set.name}</div><p>${perfect ? "A perfect first try." : "Round complete."}${paid}</p><button type="button" id="outlying-done" style="padding:8px 12px;border-radius:10px;border:2px solid #1e88e5;background:#fff">Back to the island</button>`;
    document.getElementById("outlying-done").onclick = closeCard;
    session = null;
  }

  function closeCard() {
    session = null;
    if (card) card.style.display = "none";
    const tower = CA.scene.getObjectByName("lighthouse");
    if (tower) tower.visible = true;
  }

  function onKey(e) {
    if (e.code !== "KeyE" && e.key !== "e" && e.key !== "E") return;
    if (session) return;
    if (CA.mode === "walk" && CA.captain) {
      const hit = nearest(CA.captain.position.x, CA.captain.position.z, false);
      if (!hit) return;
      e.preventDefault();
      e.stopPropagation();
      openSet(hit.st.id);
    }
  }

  function frame() {
    pushRock();
    if (session) { showPrompt(""); return; }
    if (CA.mode === "walk" && CA.captain) {
      const hit = nearest(CA.captain.position.x, CA.captain.position.z, false);
      showPrompt(hit ? "E · " + hit.st.name : "");
      return;
    }
    const boat = CA.VEH && CA.VEH.motorboat && CA.VEH.motorboat.obj;
    if (boat && boat.visible) {
      const hit = nearest(boat.position.x, boat.position.z, true);
      if (hit) { showPrompt("E · " + hit.st.name); return; }
      const sand = docks.sandbar && docks.sandbar.boat;
      const rock = docks.lighthouse && docks.lighthouse.boat;
      if (sand && Math.hypot(boat.position.x - sand.x, boat.position.z - sand.z) < 10) { showPrompt("E · Step onto Sandy Sandbar"); return; }
      if (rock && Math.hypot(boat.position.x - rock.x, boat.position.z - rock.z) < 10) { showPrompt("E · Step onto Lighthouse Rock"); return; }
    }
    showPrompt("");
  }

  build();
  document.addEventListener("keydown", onKey, true);
  requestAnimationFrame(function loop() { try { frame(); } catch (err) { /* keep walking */ } requestAnimationFrame(loop); });

  window.Outlying = {
    SETS: SETS,
    stations: stations,
    docks: docks,
    boatE: boatE,
    landAt: landAt,
    openSet: openSet,
    bag: bag,
    groundAt: groundAt
  };
})();
