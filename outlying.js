/* Walkable outer shores and boat-side lessons.
   Progress lives on state.v52. Coins, fuel, and older discoveries stay as they are.
   Sports mini-games are owned by another branch; this file does not touch them. */
(function () {
  const CA = window.CaptainAdventure;
  if (!CA || !CA.scene || !CA.deep || !CA.isl) return;

  const SET_PERFECT = 20;
  const SET_RETRY = 10;
  const LAMP_PRICE = 19;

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
        q("The walk down the path takes 10 minutes. Retying the bow line takes 2 minutes.",
          "How many minutes is the walk plus the knot?",
          ["12", "8", "20", "2"], 0, "10 + 2 = 12."),
        q("High water is at 4 o'clock. Mara leaves one hour before high water.",
          "What time does she leave?",
          ["3 o'clock", "5 o'clock", "4 o'clock", "2 o'clock"], 0, "One hour before 4 is 3."),
        q("A rising tide can lift a loose knot off a palm root.",
          "Why did Mara retie the bow line on her way down?",
          ["So the rising tide would not loosen the knot", "So the boat would carry extra shells home", "So the parrot could learn a new word", "So the wind would rattle the palm trees"], 0, "A rising tide can lift a knot off a root, so she retied the bow line to keep it tight.")
      ]
    },
    "parrot-listen": {
      place: "parrot",
      name: "Listen first",
      blurb: "Look closely, take nothing, and listen before you speak.",
      questions: [
        q("On Parrot Palms, a blue parrot landed on the chart table and said the word rope.",
          "Which word did the parrot say?",
          ["rope", "sail", "dock", "wind"], 0, "The blue parrot landed on the chart table and said the word rope."),
        q("Mara brought only a notebook up the path and left food on the boat.",
          "Why did she not feed the parrots by hand?",
          ["Hand-fed birds may stop hunting for fruit", "She wanted to feed them down by the dock", "She saved the snacks for the trip home", "The crew needed the fruit for a trade"], 0, "A parrot fed from a hand may stop hunting for its own fruit."),
        q("Mara wrote that the palms were healthy and the path was dry.",
          "Which pair of facts matches what she wrote?",
          ["The palms were healthy and the path was dry", "The palms were leaning and the path was wet", "The shells were buried and the boat was dry", "The birds were silent and the dock was gone"], 0, "She wrote that the palms were healthy and the path was dry.")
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
          ["The lamp faces the channel", "The dock smells like fresh oak", "A gull flew near the boat", "The paint looks bright today"], 0, "The lamp's direction is a fact a later captain can use."),
        q("Keeping the lamp lit is a promise to boats.",
          "What does a dark lamp mean for a boat nearby?",
          ["The crew may miss the rock", "The boat gets extra fuel", "The harbor opens wider now", "The sun sets much earlier"], 0, "Without the light, the rock is easy to miss."),
        q("You write the time, then the heading, then the lamp.",
          "Which order matches that plan?",
          ["Time, heading, lamp", "Lamp, time, heading", "Heading, lamp, time", "Time, lamp, heading"], 0, "The plan was time, then heading, then the lamp.")
      ]
    },
    "light-lamp": {
      place: "lighthouse",
      name: "Light the lamp",
      blurb: "Pay " + LAMP_PRICE + " coins to tend the lamp.",
      price: LAMP_PRICE,
      questions: [
        q("The lamp burns only when someone checks the oil.",
          "What do you check before you light it?",
          ["The lamp oil", "The boat flag", "The dock rope", "The cabin map"], 0, "A lamp needs oil before it will burn."),
        q("Tending this lamp costs " + LAMP_PRICE + " coins. That price does not come back.",
          "How many coins do you pay to tend the lamp?",
          [String(LAMP_PRICE), "25", "15", "0"], 0, "The lamp is a plain " + LAMP_PRICE + "-coin purchase."),
        q("The lit lamp is a promise, not a prize.",
          "Who is the light for?",
          ["Boats passing the rock", "Only the lamp keeper", "People selling cold cups", "Kids reading the chart"], 0, "The beam is for boats on the water.")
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
          ["To hunt and watch for danger", "To dive past the sunny dock", "To hide under the tall palms", "To follow boats out of port"], 0, "A pod is a group that hunts and watches together.")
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
          ["Face home harbor", "Count four buoys", "Turn to dark sea", "Look for a chest"], 0, "The code starts by facing home."),
        q("Step 2 says to count 4 orange buoys. You have counted 3.",
          "How many more orange buoys do you count?",
          ["1", "4", "3", "7"], 0, "4 − 3 = 1."),
        q("The code ends by turning toward dark water. It does not say to land.",
          "What is the last step of the buoy's code?",
          ["Turn toward dark water", "Drop anchor on the sand", "Climb up the rock tower", "Walk to a buried chest"], 0, "The last step is turning toward dark water. There is no chest to walk to.")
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
          ["Inward, toward the center", "Farther out past the buoy", "Along the nearby sandbar", "Up the tall lighthouse"], 0, "Home is inward from an outward buoy."),
        q("A circle has 360 degrees. You turn one quarter of the way around.",
          "How many degrees is a quarter turn?",
          ["90", "180", "45", "360"], 0, "360 ÷ 4 = 90."),
        q("You face home, then turn 90 degrees toward dark water.",
          "Where is home harbor after your quarter turn?",
          ["Off to your side now", "Straight ahead of you", "Farther out past sea", "Right behind the boat"], 0, "A 90-degree turn moves home harbor from straight ahead to one side.")
      ]
    }
  };

  function q(fact, question, choices, answer, explanation) {
    const practice = {
      fact: fact,
      question: "Practice, for 0 coins. " + question,
      choices: choices.slice(),
      answer: answer,
      explanation: explanation,
      hint: "Read the clue carefully and try again."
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

  function decor(geo, color, x, y, z, parent) {
    const mesh = new K.Mesh(geo, new K.Lambert({ color: color }));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = "outlying-life";
    parent.add(mesh);
    return mesh;
  }

  function perchBird(parent, x, y, z, yaw, colors, scale) {
    const g = new K.Group();
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    g.scale.setScalar(scale || 1);
    parent.add(g);
    const body = decor(new K.Sphere(0.32, 10, 8), colors.body, 0, 0.34, 0, g);
    body.scale.set(1, 0.78, 1.2);
    decor(new K.Sphere(0.18, 8, 7), colors.body, 0, 0.64, 0.16, g);
    const beak = decor(new K.Cone(0.06, 0.18, 6), colors.beak, 0, 0.62, 0.32, g);
    beak.rotation.x = Math.PI / 2;
    const wingL = decor(new K.Sphere(0.2, 8, 6), colors.wing, 0.2, 0.36, 0, g);
    wingL.scale.set(0.28, 0.85, 1.05);
    wingL.rotation.z = 1.05;
    const wingR = decor(new K.Sphere(0.2, 8, 6), colors.wing, -0.2, 0.36, 0, g);
    wingR.scale.set(0.28, 0.85, 1.05);
    wingR.rotation.z = -1.05;
    const tail = decor(new K.Sphere(0.1, 6, 5), colors.tail, 0, 0.3, -0.36, g);
    tail.scale.set(0.55, 0.28, 1.7);
    decor(new K.Sphere(0.03, 6, 4), 0x1a1a1a, 0.06, 0.7, 0.26, g);
    decor(new K.Sphere(0.03, 6, 4), 0x1a1a1a, -0.06, 0.7, 0.26, g);
    decor(new K.Sphere(0.045, 5, 4), 0xf6c445, 0.08, 0.06, 0.06, g);
    decor(new K.Sphere(0.045, 5, 4), 0xf6c445, -0.08, 0.06, 0.06, g);
    return g;
  }

  function crab(parent, x, y, z, yaw, scale) {
    const g = new K.Group();
    g.position.set(x, y, z);
    g.rotation.y = yaw || 0;
    g.scale.setScalar(scale || 1);
    parent.add(g);
    const body = decor(new K.Sphere(0.22, 8, 6), 0xe53935, 0, 0.16, 0, g);
    body.scale.set(1.25, 0.55, 1);
    decor(new K.Sphere(0.07, 6, 5), 0xc62828, 0.2, 0.2, 0.12, g);
    decor(new K.Sphere(0.07, 6, 5), 0xc62828, -0.2, 0.2, 0.12, g);
    decor(new K.Sphere(0.035, 5, 4), 0x111111, 0.08, 0.28, 0.1, g);
    decor(new K.Sphere(0.035, 5, 4), 0x111111, -0.08, 0.28, 0.1, g);
    return g;
  }

  function gull(parent, x, y, z, yaw) {
    const g = new K.Group();
    g.position.set(x, y, z);
    g.rotation.y = yaw || 0;
    parent.add(g);
    const body = decor(new K.Sphere(0.16, 8, 6), 0xf7f4ee, 0, 0.28, 0, g);
    body.scale.set(0.8, 0.7, 1.35);
    decor(new K.Sphere(0.09, 7, 6), 0xf7f4ee, 0, 0.4, 0.16, g);
    const beak = decor(new K.Cone(0.03, 0.12, 5), 0xf6a21a, 0, 0.4, 0.26, g);
    beak.rotation.x = Math.PI / 2;
    const wingL = decor(new K.Sphere(0.1, 6, 5), 0xece8e0, 0.16, 0.3, 0, g);
    wingL.scale.set(0.35, 0.2, 1.1);
    const wingR = decor(new K.Sphere(0.1, 6, 5), 0xece8e0, -0.16, 0.3, 0, g);
    wingR.scale.set(0.35, 0.2, 1.1);
    decor(new K.Sphere(0.02, 5, 4), 0x111111, 0.035, 0.44, 0.2, g);
    decor(new K.Sphere(0.02, 5, 4), 0x111111, -0.035, 0.44, 0.2, g);
    return g;
  }

  function dock(parent, length) {
    const group = new K.Group();
    group.name = "outlying-dock";
    group.userData.packKeep = 1;
    parent.add(group);
    const plank = addMesh(new K.Box(1.4, 0.16, length), 0xa07848, 0, 0.35, length / 2, group, "outlying-dock");
    const pilingSpots = [[-0.55, 0.4], [0.55, 0.4], [-0.55, length - 0.4], [0.55, length - 0.4]];
    if (K.Instanced && CA.camera && CA.camera.matrix) {
      const pilings = new K.Instanced(new K.Cyl(0.16, 0.16, 1.3, 8), new K.Lambert({ color: 0x6d4c2f }), pilingSpots.length);
      const pm4 = new CA.camera.matrix.constructor();
      pilingSpots.forEach(([px, pz], idx) => {
        pm4.makeTranslation(px, 0.15, pz);
        pilings.setMatrixAt(idx, pm4);
      });
      pilings.instanceMatrix.needsUpdate = true;
      if (pilings.computeBoundingSphere) pilings.computeBoundingSphere();
      pilings.castShadow = true;
      pilings.receiveShadow = true;
      pilings.name = "outlying-dock";
      pilings.userData.packKeep = 1;
      group.add(pilings);
      const capGeo = new K.Cyl(0.18, 0.21, 0.12, 8);
      const caps = new K.Instanced(capGeo, new K.Lambert({ color: 0x5a3e28 }), pilingSpots.length);
      pilingSpots.forEach(([px, pz], idx) => {
        pm4.makeTranslation(px, 0.84, pz);
        caps.setMatrixAt(idx, pm4);
      });
      caps.instanceMatrix.needsUpdate = true;
      if (caps.computeBoundingSphere) caps.computeBoundingSphere();
      caps.castShadow = false;
      caps.receiveShadow = true;
      caps.name = "outlying-dock";
      caps.userData.packKeep = 1;
      group.add(caps);
      const railSpan = Math.max(0.4, length - 0.8);
      const railSpots = [[-0.55, 0.76], [0.55, 0.76]];
      const rails = new K.Instanced(new K.Box(0.12, 0.09, railSpan), new K.Lambert({ color: 0xc8a46c }), railSpots.length);
      railSpots.forEach(([rx, ry], idx) => {
        pm4.makeTranslation(rx, ry, length / 2);
        rails.setMatrixAt(idx, pm4);
      });
      rails.instanceMatrix.needsUpdate = true;
      if (rails.computeBoundingSphere) rails.computeBoundingSphere();
      rails.castShadow = false;
      rails.receiveShadow = true;
      rails.name = "outlying-dock";
      rails.userData.packKeep = 1;
      group.add(rails);
    } else {
      pilingSpots.forEach(([px, pz]) => addMesh(new K.Cyl(0.16, 0.16, 1.3, 8), 0x6d4c2f, px, 0.15, pz, group, "outlying-dock"));
    }
    const apron = addMesh(new K.Cyl(2.2, 2.4, 0.18, 16), 0xe7c48a, 0, 0.16, -0.4, group, "outlying-apron");
    apron.receiveShadow = true;
    return group;
  }

  function homeDir(s) {
    const len = Math.hypot(s.x, s.z) || 1;
    return { x: -s.x / len, z: -s.z / len };
  }

  function placeDock(id, length, edge) {
    const s = sight(id);
    if (!s) return null;
    const inward = homeDir(s);
    const group = dock(CA.scene, length);
    group.position.set(s.x + inward.x * edge, 0, s.z + inward.z * edge);
    group.rotation.y = Math.atan2(inward.x, inward.z);
    const boatDist = edge + length + 4;
    const at = (dist) => ({
      x: s.x + inward.x * dist,
      z: s.z + inward.z * dist,
      yaw: Math.atan2(inward.x, inward.z)
    });
    return { group: group, boat: at(boatDist), land: at(Math.max(1.5, edge - 1.4)) };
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
    const palms = (isle.props || []).filter((p) => p.name === "palm");
    const colors = [
      { body: 0xe53935, wing: 0x1e88e5, tail: 0xf6c445, beak: 0xf6a21a },
      { body: 0x1565c0, wing: 0xfdd835, tail: 0x1565c0, beak: 0x212121 },
      { body: 0x2e7d32, wing: 0xfdd835, tail: 0xe53935, beak: 0xf6a21a },
      { body: 0xf9a825, wing: 0x2e7d32, tail: 0x1565c0, beak: 0x212121 }
    ];
    palms.filter((p) => (p.g || 0) > 0.3).filter((_, i) => i % 2 === 0).slice(0, 4).forEach((palm, i) => {
      const ang = i * 1.5 + 0.6;
      const ox = Math.cos(ang) * 0.45;
      const oz = Math.sin(ang) * 0.45;
      const px = palm.x + ox;
      const pz = palm.z + oz;
      const yaw = Math.atan2(isle.cx - px, isle.cz - pz);
      perchBird(CA.scene, px, (palm.g || palm.y || 0.4) + 5.15, pz, yaw, colors[i], 1.45);
    });
  }

  function buildSandbar() {
    const s = sight("sandbar");
    const placed = placeDock("sandbar", 7, 7.15);
    if (!s || !placed) return;
    walkDisk(s.x, s.z, 7);
    const land = placed.land;
    walkPath(land.x, land.z, s.x, s.z);
    station("sand-measure", s.x + 2, s.z, 0.45);
    station("sand-tide", s.x - 2, s.z + 1.5, 0.45);
    station("sand-deep", s.x, s.z - 2, 0.45);
    const bar = CA.scene.getObjectByName("sandbar");
    if (bar && bar.parent) dressSandbar(bar.parent);
    placed.boat.id = "sandbar";
    return placed;
  }

  function dressSandbar(parent) {
    const pool = (x, z) => {
      const rim = decor(new K.Cyl(0.72, 0.78, 0.08, 14), 0xd7c098, x, 0.2, z, parent);
      rim.scale.set(1.15, 1, 0.85);
      const water = decor(new K.Cyl(0.55, 0.55, 0.06, 14), 0x2f7f99, x, 0.24, z, parent);
      water.scale.set(1.15, 1, 0.85);
    };
    pool(0.4, 4.2);
    pool(-1.6, 9.2);
    const log = decor(new K.Cyl(0.11, 0.14, 2.6, 7), 0x8a5a32, 2.4, 0.24, 1.4, parent);
    log.rotation.x = Math.PI / 2;
    log.rotation.z = 0.35;
    const log2 = decor(new K.Cyl(0.08, 0.11, 1.8, 6), 0x6d4c2f, -1.1, 0.22, -10.4, parent);
    log2.rotation.z = Math.PI / 2;
    log2.rotation.y = 0.6;
    [[3.4, -7.2], [2.6, -6.2], [4.1, -6.6]].forEach(([x, z], i) => {
      const shell = decor(new K.Sphere(0.16, 7, 5), i === 1 ? 0xf3b7a4 : 0xf6ead2, x, 0.26, z, parent);
      shell.scale.set(1.25, 0.42, 0.9);
      shell.rotation.y = i;
    });
    [[-2.2, 5.4], [1.1, 2.6], [3.6, 8.4], [-3.2, -1.2]].forEach(([x, z], i) => {
      const shell = decor(new K.Cone(0.08, 0.16, 6), i % 2 ? 0xf7d7c4 : 0xfff6e4, x, 0.28, z, parent);
      shell.rotation.z = Math.PI / 2;
      shell.rotation.y = i * 0.8;
    });
    crab(parent, 1.8, 0.2, -1.4, 0.8, 0.85);
    crab(parent, 3.6, 0.2, 6.4, -0.6, 0.7);
    crab(parent, -2.8, 0.2, 4.2, 1.4, 0.65);
    gull(parent, 2.4, 0.2, 11.2, 0.4);
    gull(parent, -1.8, 0.2, -7.4, -1.1);
    gull(parent, 0.6, 0.2, -12.2, 1.2);
    [[-4.2, 2.2], [-3.4, 3.1], [4.6, -2.4], [5.1, -1.2], [-4.8, -6.4], [1.4, 12.4], [-2.2, 11.6]].forEach(([x, z]) => {
      for (let i = 0; i < 3; i++) {
        const blade = decor(new K.Cone(0.05, 0.42, 5), i === 1 ? 0x7cb342 : 0x558b2f, x + (i - 1) * 0.08, 0.36, z, parent);
        blade.rotation.z = (i - 1) * 0.25;
      }
    });
    const castle = new K.Group();
    castle.position.set(3.1, 0.22, -8.4);
    parent.add(castle);
    decor(new K.Cyl(0.55, 0.62, 0.45, 10), 0xf0d7a4, 0, 0.22, 0, castle);
    decor(new K.Cyl(0.28, 0.34, 0.55, 8), 0xf6e2b8, 0, 0.7, 0, castle);
    const roof = decor(new K.Cone(0.3, 0.38, 8), 0xe7c48a, 0, 1.1, 0, castle);
    roof.rotation.y = 0.4;
    decor(new K.Cyl(0.03, 0.03, 0.45, 5), 0x6d4c2f, 0.34, 0.7, 0, castle);
    const flag = decor(new K.Cone(0.1, 0.22, 4), 0xe53935, 0.42, 0.92, 0, castle);
    flag.rotation.z = -Math.PI / 2;
  }

  const lightSamples = [];
  const DOOR = { x: 4.15, z: 3.55 };

  function buildLighthouse() {
    const s = sight("lighthouse");
    const placed = placeDock("lighthouse", 7, 10.4);
    if (!s || !placed) return;
    walkDisk(s.x, s.z, 12);
    const land = placed.land;
    const inward = homeDir(s);
    const side = { x: -inward.z, z: inward.x };
    const rock = CA.scene.getObjectByName("lighthouse");
    const group = rock ? rock.parent : CA.scene;
    const steps = 8;
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const dist = 10.6 - t * 5.5;
      const y = 0.28 + t * 1.95;
      const px = inward.x * dist;
      const pz = inward.z * dist;
      const tread = decor(new K.Cyl(0.72, 0.78, 0.16, 12), i % 2 ? 0xe4dcc8 : 0xd4cbb6, px, y, pz, group);
      tread.scale.set(1.55, 1, 0.85);
      tread.rotation.y = Math.atan2(side.x, side.z);
    }
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const dist = 10.6 - t * 5.5;
      const y = 0.28 + t * 1.95;
      lightSamples.push({
        x: s.x + inward.x * dist,
        z: s.z + inward.z * dist,
        y: y + 0.16,
        reach: 1.45
      });
    }
    const topA = Math.atan2(inward.z, inward.x);
    const doorA = Math.atan2(DOOR.z, DOOR.x);
    let sweep = Math.atan2(Math.sin(doorA - topA), Math.cos(doorA - topA));
    const arcN = Math.max(3, Math.ceil(Math.abs(sweep) / 0.42));
    for (let i = 0; i <= arcN; i++) {
      const a = topA + sweep * (i / arcN);
      const rad = 5.15;
      const px = Math.cos(a) * rad;
      const pz = Math.sin(a) * rad;
      const paver = decor(new K.Cyl(0.42, 0.46, 0.1, 8), 0xe6dcc4, px, 2.2, pz, group);
      paver.scale.set(1.15, 1, 0.85);
      lightSamples.push({ x: s.x + px, z: s.z + pz, y: 2.28, reach: 1.35 });
    }
    const front = decor(new K.Cyl(0.5, 0.55, 0.1, 8), 0xe6dcc4, DOOR.x, 2.2, DOOR.z, group);
    front.scale.set(1.3, 1, 1);
    lightSamples.push({ x: s.x + DOOR.x, z: s.z + DOOR.z, y: 2.28, reach: 1.5 });
    walkPath(land.x, land.z, s.x + inward.x * 5.2, s.z + inward.z * 5.2);
    walkPath(s.x + inward.x * 5.2, s.z + inward.z * 5.2, s.x + DOOR.x, s.z + DOOR.z);
    for (let i = 0; i < 14; i++) {
      const a = topA + Math.PI * 0.55 + i * 0.38;
      const rad = 4.3 + (i % 3) * 0.35;
      const px = Math.cos(a) * rad;
      const pz = Math.sin(a) * rad;
      if (Math.hypot(px - 4.1, pz - 1.5) < 2.1) continue;
      if (Math.hypot(px - DOOR.x, pz - DOOR.z) < 1.3) continue;
      for (let b = 0; b < 3; b++) {
        const blade = decor(new K.Cone(0.06, 0.38, 5), b === 1 ? 0x8bc34a : 0x689f38, px + (b - 1) * 0.07, 2.32, pz, group);
        blade.rotation.z = (b - 1) * 0.3;
      }
      if (i % 2 === 0) {
        const flower = decor(new K.Sphere(0.1, 7, 6), [0xf06292, 0xffd54f, 0xef5350, 0xffffff][i % 4], px + 0.12, 2.48, pz + 0.05, group);
        flower.scale.set(1, 0.7, 1);
      }
    }
    const ang = Math.atan2(s.z, s.x);
    station("light-beam", s.x + Math.cos(ang + 1.2) * 8, s.z + Math.sin(ang + 1.2) * 8, 0.55);
    station("light-stripes", s.x + Math.cos(ang + 2.2) * 8, s.z + Math.sin(ang + 2.2) * 8, 0.55);
    station("light-log", s.x + Math.cos(ang + 3.2) * 8, s.z + Math.sin(ang + 3.2) * 8, 0.55);
    station("light-lamp", s.x + DOOR.x + side.x * 1.4, s.z + DOOR.z + side.z * 1.4, 2.3);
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
    window.CADocks = window.CADocks || [];
    ["sandbar", "lighthouse"].forEach((id) => {
      const d = docks[id];
      if (!d || !d.boat || !d.land) return;
      walkDisk(d.land.x, d.land.z, 2.4);
      window.CADocks.push({ id: id, boat: d.boat, land: d.land, reach: d.boatReach || 12, yaw: d.boat.yaw });
    });
    buildBoatStops();
    if (K.Instanced && CA.camera && CA.camera.matrix && stations.length > 0) {
      const clusters = {};
      stations.forEach((st) => {
        if (!st.ring) return;
        const set = SETS[st.id];
        const key = (set && set.place ? set.place : "misc") + (st.boat ? "-boat" : "");
        (clusters[key] = clusters[key] || []).push(st);
      });
      const rGeo = new K.Torus(0.85, 0.08, 8, 18);
      rGeo.rotateX(Math.PI / 2);
      const rm4 = new CA.camera.matrix.constructor();
      Object.keys(clusters).forEach((key) => {
        const list = clusters[key];
        const rMat = new K.Lambert({ color: 0xffc83d });
        const rBatch = new K.Instanced(rGeo, rMat, list.length);
        list.forEach((st, idx) => {
          const rm = st.ring;
          const ry = rm.position.y;
          rm4.makeTranslation(rm.position.x, ry, rm.position.z);
          rBatch.setMatrixAt(idx, rm4);
          st.ringBase = { x: rm.position.x, y: ry, z: rm.position.z };
          st.ringIdx = idx;
          if (rm.parent) rm.parent.remove(rm);
          if (rm.geometry && rm.geometry.dispose) rm.geometry.dispose();
          if (rm.material && rm.material.dispose) rm.material.dispose();
          st.ring = rBatch;
        });
        rBatch.instanceMatrix.needsUpdate = true;
        if (rBatch.computeBoundingSphere) rBatch.computeBoundingSphere();
        rBatch.name = "outlying-ring";
        rBatch.userData.packKeep = 1;
        rBatch.userData.cluster = key;
        CA.scene.add(rBatch);
      });
    }
    CA.scene.traverse((o) => { if (o.name === "lh-rock") rockMeshes.push(o); });
    window.__outlyingGround = groundAt;
  }

  function lightAt(x, z) {
    let best = null;
    for (let i = 0; i < lightSamples.length; i++) {
      const p = lightSamples[i];
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < p.reach && (!best || d < best.d)) best = { y: p.y, d: d };
    }
    return best;
  }

  function groundAt(x, z) {
    const sand = sight("sandbar");
    if (sand && Math.hypot(x - sand.x, z - sand.z) < 7.2) return 0.32;
    const rock = sight("lighthouse");
    if (rock && Math.hypot(x - rock.x, z - rock.z) < 12.4) {
      const step = lightAt(x, z);
      if (step) return step.y;
      const d = Math.hypot(x - rock.x, z - rock.z);
      if (d < 5.8 && d > 2.55) return 2.22;
      if (d < 6.2) return null;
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
    if (d > 14 || d < 0.2) return;
    const step = lightAt(p.x, p.z);
    if ((step && d > 2.45) || (d > 2.55 && d < 5.9)) return;
    const limit = d < 2.55 ? 2.7 : 6.4;
    if (d > 6.1) return;
    const k = limit / d;
    p.x = rock.x + dx * k;
    p.z = rock.z + dz * k;
  }

  const rockMeshes = [];
  const fadeTmp = new K.Vector3();
  function fadeRocks() {
    const walking = CA.mode === "walk" && CA.captain && CA.camera;
    const cam = walking ? CA.camera.position : null;
    const pl = walking ? CA.captain.position : null;
    let abx = 0;
    let aby = 0;
    let abz = 0;
    let ab2 = 1;
    if (walking) {
      abx = pl.x - cam.x;
      abz = pl.z - cam.z;
      ab2 = abx * abx + abz * abz || 1;
    }
    rockMeshes.forEach((m) => {
      const mat = m.material;
      if (!mat) return;
      let fade = 1;
      if (walking) {
        const wp = m.getWorldPosition(fadeTmp);
        const t = ((wp.x - cam.x) * abx + (wp.z - cam.z) * abz) / ab2;
        if (t > 0.05 && t < 0.94) {
          const dist = Math.hypot(wp.x - (cam.x + abx * t), wp.z - (cam.z + abz * t));
          if (dist < (m.userData.rad || 1.4) + 0.7) fade = 0.18;
        }
      }
      if (mat.userData.fade === fade) return;
      mat.userData.fade = fade;
      mat.opacity = fade;
      mat.transparent = fade < 1;
      mat.depthWrite = fade > 0.9;
    });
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

  function hasParrotSecret() {
    if (CA.isl && typeof CA.isl.found === "function") return !!CA.isl.found("parrot");
    const s = state();
    return !!(s && s.v43 && s.v43.isles && s.v43.isles.parrot);
  }

  function showSecretNeeded() {
    ensureCard();
    session = null;
    showPrompt("");
    card.style.display = "block";
    card.innerHTML = `<div style="font-weight:800;margin-bottom:6px">Listen first · Find the secret first</div><div style="margin-bottom:10px">Explore Parrot Palms and find the <b>Talking parrot</b> secret card first! Once you find it, come back here to answer these questions.</div><button type="button" id="outlying-gate-ok" style="min-width:48px;min-height:48px;padding:8px 14px;border-radius:10px;border:2px solid #1e88e5;background:#fff">Okay</button>`;
    const okBtn = document.getElementById("outlying-gate-ok");
    if (okBtn) okBtn.onclick = closeCard;
    clearHeldMove();
    const tower = CA.scene.getObjectByName("lighthouse");
    if (tower) tower.visible = false;
  }

  function choiceOrder(obj) {
    const n = obj.choices.length;
    if (n <= 1) return obj.choices.map((_, i) => i);
    if (!obj._perm || obj._perm.length !== n) {
      const seed = [...String(obj.question || obj.fact || "")].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
      const shift = seed % n;
      obj._perm = Array.from({ length: n }, (_, i) => (i + shift) % n);
    }
    return obj._perm;
  }

  function openSet(id) {
    const set = SETS[id];
    if (!set) return;
    if (id === "parrot-listen" && !hasParrotSecret()) {
      showSecretNeeded();
      return;
    }
    if (set.price && !bag().lamp) {
      if (coins() < set.price) {
        showPrompt("The lamp tending costs " + set.price + " coins.");
        return;
      }
      addCoins(-set.price);
      bag().lamp = 1;
      persist();
    }
    session = { id: id, i: 0, first: [], phase: "ask", practice: false, second: false, practiceHint: "" };
    render();
  }

  function render() {
    ensureCard();
    const set = SETS[session.id];
    const item = set.questions[session.i];
    const shown = session.phase === "practice" ? item.practice : item;
    const title = session.phase === "practice" ? "Practice · 0 coins" : set.name;
    const perm = choiceOrder(shown);
    const buttons = perm.map((src) =>
      `<button type="button" data-i="${src}" style="display:block;width:100%;min-height:48px;margin:6px 0;padding:8px 10px;border-radius:10px;border:2px solid #1e88e5;background:#fff;text-align:left">${shown.choices[src]}</button>`
    ).join("");
    const hint = session.phase === "practice" && session.practiceHint
      ? `<div style="margin:6px 0 8px;padding:6px 10px;border-radius:8px;background:#fff4d6;color:#5a3b00;font-size:14px">${session.practiceHint}</div>`
      : "";
    card.style.display = "block";
    card.innerHTML = `<div style="font-weight:800;margin-bottom:6px">${title}</div><div style="margin-bottom:8px">${shown.fact || item.fact}</div><div style="font-weight:700;margin-bottom:6px">${shown.question}</div>${hint}${buttons}<button type="button" data-i="close" style="margin-top:4px;min-width:48px;min-height:48px;background:none;border:0;color:#1e88e5">Close</button>`;
    clearHeldMove();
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
      if (pick !== item.practice.answer) {
        session.practiceHint = "Not quite yet — try again! " + (item.practice.hint || item.practice.explanation || "");
        render();
        return;
      }
      session.practiceHint = "";
      session.phase = "ask";
      session.second = true;
      render();
      return;
    }
    const right = pick === item.answer;
    if (!right) {
      session.phase = "practice";
      session.practiceHint = "";
      session.first[session.i] = false;
      render();
      return;
    }
    const firstTry = session.first[session.i] !== false && !session.second;
    session.first[session.i] = firstTry;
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
    const gain = firstRound
      ? (perfect ? SET_PERFECT : SET_RETRY)
      : 0;
    if (gain) addCoins(gain);
    if (firstRound) bag().cleared[id] = 1;
    bag().tries[id] = (bag().tries[id] || 0) + 1;
    persist();
    const paid = firstRound
      ? " +" + gain + " coins."
      : " Replay pays 0 coins. You can practice the lesson again.";
    ensureCard();
    card.style.display = "block";
    card.innerHTML = `<div style="font-weight:800">${set.name}</div><p>${perfect ? "A perfect first try." : "Round complete."}${paid}</p><button type="button" id="outlying-done" style="min-height:48px;padding:8px 12px;border-radius:10px;border:2px solid #1e88e5;background:#fff">Back to the island</button>`;
    document.getElementById("outlying-done").onclick = closeCard;
    session = null;
  }

  function closeCard() {
    session = null;
    if (card) card.style.display = "none";
    const tower = CA.scene.getObjectByName("lighthouse");
    if (tower) tower.visible = true;
    clearHeldMove();
  }

  const MOVE_CODES = { KeyW: 1, KeyZ: 1, KeyA: 1, KeyS: 1, KeyD: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1 };
  function cardIsOpen() {
    return !!(session || (card && card.style.display === "block"));
  }
  function clearHeldMove() {
    if (window.CAInput && typeof window.CAInput.reset === "function") window.CAInput.reset("outlying-card");
    if (CA.keys) {
      for (const code of Object.keys(MOVE_CODES)) CA.keys[code] = false;
    }
  }
  function onMoveLock(e) {
    if (!cardIsOpen() || !MOVE_CODES[e.code]) return;
    e.preventDefault();
    e.stopPropagation();
    if (CA.keys) CA.keys[e.code] = false;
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

  function aimWalk() {
    const rock = sight("lighthouse");
    const on = CA.mode === "walk" && CA.captain && rock && Math.hypot(CA.captain.position.x - rock.x, CA.captain.position.z - rock.z) < 16;
    if (on) {
      if (CA.setCam) CA.setCam(0, 8.6, 12.4);
      window.__walkAim = 4.2;
    } else if (window.__walkAim) {
      if (CA.setCam) CA.setCam(0, 7.4, 10);
      window.__walkAim = 0;
    }
  }

  let activeRingSt = null;
  let ringMat4 = null;
  let ringHl = null;
  function pulseNearestRing() {
    if (!CA.camera || !CA.camera.matrix) return;
    const walking = CA.mode === "walk" && CA.captain;
    const boat = CA.VEH && CA.VEH.motorboat && CA.VEH.motorboat.obj;
    const srcPos = walking ? CA.captain.position : (boat && boat.visible ? boat.position : null);
    let best = null;
    if (srcPos) {
      const doneBag = bag();
      let bestD = 28;
      stations.forEach((st) => {
        if (!st.ring || !st.ring.isInstancedMesh || !st.ringBase) return;
        if (doneBag && doneBag.cleared && doneBag.cleared[st.id]) return;
        const d = Math.hypot(srcPos.x - st.x, srcPos.z - st.z);
        if (d < bestD) { bestD = d; best = st; }
      });
    }
    if (!ringMat4) ringMat4 = new CA.camera.matrix.constructor();
    if (activeRingSt && activeRingSt !== best && activeRingSt.ring && activeRingSt.ringBase) {
      const b = activeRingSt.ringBase;
      ringMat4.makeTranslation(b.x, b.y, b.z);
      activeRingSt.ring.setMatrixAt(activeRingSt.ringIdx, ringMat4);
      activeRingSt.ring.instanceMatrix.needsUpdate = true;
    }
    if (best && best.ring && best.ringBase) {
      const t = performance.now();
      const s = 1.05 + Math.sin(t / 260) * 0.06;
      const b = best.ringBase;
      const by = b.y + 0.08 + Math.sin(t / 340) * 0.1;
      ringMat4.makeScale(s, s, s);
      ringMat4.setPosition(b.x, by, b.z);
      best.ring.setMatrixAt(best.ringIdx, ringMat4);
      best.ring.instanceMatrix.needsUpdate = true;
      if (!ringHl && CA.scene) {
        const hlGeo = new K.Torus(0.94, 0.065, 8, 22);
        hlGeo.rotateX(Math.PI / 2);
        ringHl = new K.Mesh(hlGeo, new K.Lambert({ color: 0xffe066, emissive: 0xffaa00, emissiveIntensity: 0.9, transparent: true, opacity: 0.85, depthWrite: false }));
        ringHl.name = "outlying-ring-hl";
        ringHl.userData.packKeep = 1;
        ringHl.castShadow = false;
        ringHl.receiveShadow = false;
        CA.scene.add(ringHl);
      }
      if (ringHl) {
        ringHl.visible = true;
        ringHl.position.set(b.x, by, b.z);
        ringHl.scale.set(s * 1.03, s * 1.03, s * 1.03);
        if (ringHl.material) ringHl.material.opacity = 0.62 + Math.sin(t / 220) * 0.25;
      }
    } else if (ringHl) {
      ringHl.visible = false;
    }
    activeRingSt = best;
  }
  function frame() {
    pushRock();
    fadeRocks();
    pulseNearestRing();
    aimWalk();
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
  document.addEventListener("keydown", onMoveLock, true);
  document.addEventListener("keyup", onMoveLock, true);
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
