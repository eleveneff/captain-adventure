# Plan: enterable Liberty monuments

Draft. Do not merge. The decisions below are locked. Round 1, the Washington Monument interior, is built on this branch. Later monuments are still only a plan.

## Decisions locked

John answered on Nov 30.

1. **Order.** Washington Monument, then the Statue of Liberty, then the Gateway Arch. One interior per draft PR.
2. **Mini-games.** Two full games only: the Arch canoe, and the Rushmore measuring bench. The Alamo desk and the Gold Rush pan stay question sets with a short animation. No battle mini-game.
3. **Wars and battles.** It is fine to name wars and battles. The Washington visit covers the Revolutionary War. The Alamo visit includes an age-appropriate account of the 1836 battle. Keep it factual. No gore. Still say that Native nations already lived on those lands, and still show more than one side. John reviews the Alamo, Corps of Discovery, Ellis Island, and Black Hills cards before they are coded. The Revolutionary War set in round 1 is the one he already approved by asking for it.
4. **Alamo, when that round comes.** Chapel, supply math, a line that Native nations already lived there, and a short factual account of the 1836 battle. No shooter and no wanted poster that prices a person.
5. **Passport boat.** A new boat, 0 coins: a tall ship in the spirit of USS Constitution. It unlocks when four stamps are in `state.v53.stamps`. It is not a stripe on the old motorboat, and it does not replace the Liberty Pennant.
6. **Lookouts.** One baked panorama. The island is unloaded inside. The Arch tram window looks over the river and the city, not back at the Arch.
7. **Guides.** Each monument has one historical-figure guide, N64-rounded, drawn respectfully. Washington Monument: George Washington. Statue: Frédéric Auguste Bartholdi. Arch: Sacagawea. Rushmore: Gutzon Borglum, with four busts that read as Washington, Jefferson, Theodore Roosevelt, and Lincoln. Golden Gate: Joseph Strauss. Gold Rush: a prospector. The Space Needle, if it is ever opened, uses a 1962 fair guide, not a president.
8. **Passages.** About 300 words, ISEE Lower Level length. Three questions: main idea, detail, and inference or vocabulary. The passage scrolls on a phone. No read-aloud. Text only.
9. **Art.** Interiors should be as close to `docs/monuments-plan/` as the engine allows: warm window light, PBR wood, stone, and brass from vendored CC0 maps, baked light and AO in the textures, and instanced books, lanterns, and repeated props. Spend detail on textures, not on extra draw calls. Characters stay rounded like the Captain in the studies.
10. **Still in force.** One paying set per monument: 20 once if every answer is right the first time, 10 once if practice was needed, 0 on a replay. Old station payouts and builder prices stay. Saves gain optional `state.v53` only.

Golden Gate and Gold Rush concept studies are drawn before those rounds are built. They are not in this PR.

Read first: `docs/LESSONS.md`, `docs/plan-cruisn-liberty.md`, and the live Liberty build in `v51.js` (`dressMonuments`, `landmarkGates`, `finishGate`, `payout`). Main at the time of this plan is `c1599ca` (baseball, PR #19, merged). The outer shores and the Landmark Builder are already on that main.

## What is already on the island

Liberty Isle is the green mountain beside Turtle Cove. Monuments are meshes in `dressMonuments`. The Golden Gate span and Mount Rushmore are visible without a purchase. Every other monument stays hidden until the Landmark Builder gate is paid. Buying one deducts its price and refunds 1 coin on a perfect first try. That refund stays. This plan does not change it.

Island-local spots, before the island yaw is applied:

| Id | Mesh | Spot (f, s) | Scale | Price | Visible before purchase |
| --- | --- | ---: | ---: | ---: | --- |
| gate | Golden Gate span, walkable deck, rail colliders | the span to Turtle Cove | deck as built | 50 | yes |
| rushmore | relief on the massif, granite albedo shared with the cliff | seated on the peak | the carve | 45 | yes |
| washington | obelisk | 5.2, −21.4 | 1.5 | 32 | no |
| alamo | limestone facade, plaque off the door | 9.4, 21.2 | 2.28 | 30 | no |
| bell | cracked bell in a wooden frame | 20.4, 3.2 | 1 | 25 | no |
| arch | Gateway Arch | 24.2, 0.2 | 3.08 | 35 | no |
| liberty | Statue of Liberty | 30.2, −8.2 | 1 | 40 | no |
| needle | Space Needle | 15.2, 10.4 | 2.2 | 40 | no |

The Space Needle is on the island and is not part of this plan. Leave it as a purchased exterior.

The Liberty Bell is its own 25-coin build. The Washington module rings a bell inside the archive. It does not require the outdoor bell, and it does not spend the 25 again. If the outdoor bell is already owned, the same one-shot can play outside.

Gold Rush is not a mesh. The California state fact in `content/liberty-isle/history-pack.json` is the only Gold Rush content: Sutter's Mill, 1848, statehood in 1850. A panning camp would be a new prop.

Stations already on the island: map, history tunnel, Landmark Builder, quiz wheel, and the rally on Turtle Cove. Their payout is still `payout()` in `v51.js`: 10 coins per first-try question and 5 after a retry, so a perfect old station pays 30. This plan does not retune those stations. New monument sets must not call `payout()`, or they will inflate coins.

Saves today: Liberty progress is `state.v51` (placed states, flags, landmarks, plaques, the pennant). Outer shores are `state.v52`. Baseball best scores stay on `state.mg`. A new optional object should be `state.v53`. Missing `v53` means no stamps and no interior progress. Do not rewrite `score`, `v51`, `v52`, fuel, prizes, or `mg`.

The Liberty Pennant is already the award for 50 states, five regional flags, every era, and every built monument. It is not coins. Passport stamps in this plan are a separate, smaller award. They do not replace the pennant.

Rushmore's height-map attempt is paused (draft PR #13). This plan does not reopen it. The studio is a new interior. The outdoor carve stays the one on main.

The Golden Gate deck, orange rails, yellow center line, both ramps, and the close camera while the captain is on the span stay as they are. A tower interior is an added door, not a new bridge.

## The doorway rule

John's rule: an interior has no relationship to the exterior's size or physics. The obelisk can be a few units wide outside and a long archive inside.

Use a doorway transition into a separate interior, the way the castle lesson in `docs/LESSONS.md` already states: interiors may differ from exterior scale, and unused scenes are disposed when the world swaps. Do not copy the pirate lair. Those rooms stay in the outdoor scene and are only hidden until bought. A monument room that stayed in the outdoor scene would blow the 400-draw outdoor budget and would still be the size of the mesh.

Transition:

1. The captain stands at a door anchor and presses E, or the on-screen E button. The prompt is a plaque on a post, not floating text.
2. A short fade. While the exterior is still loaded, a lookout that needs a view renders one panorama (below). Then the exterior group is removed from the scene.
3. The interior group is added at its own origin. The captain is placed on a flat floor at interior y = 0. Walk controls stay W forward, Z back, A left, S right. Arrows still work. D stays unused.
4. Exit E at the interior door fades back, disposes the interior geometries and materials, puts the exterior group back, and returns the captain to the outdoor door with the same coins he had, plus any single gate payout already applied.

Water, the massif, Rushmore, and the bridge do not render while an interior or a mini-game is open. Mini-games use the existing `window.__MG_OPEN` pause that already skips the world render. They are built on the shared mini-game host (`n.shake`, `n.burst`, `n.sfx`), the same host baseball uses. This plan does not edit `homerun.js` or `sports-feel.js`.

## One shell, many rooms

Build one interior shell and dress it. Do not model eight unrelated buildings.

The shell is a walkable floor, an exit door, a station ring, and a skylight or window wall. Dressing swaps materials and a few hero props:

| Dress | Used by |
| --- | --- |
| Wood archive | Washington archive and signing room |
| Limestone chapel | Alamo |
| Steel capsule | Arch tram and Gate tower cab |
| Granite workshop | Rushmore studio |
| Copper crown hall | Statue crown and Ellis room |
| Canvas camp | Gold Rush tent |

Repeated props (books, trunks, benches, posters) are `InstancedMesh`. A room does not get one draw call per book. Shelves are one merged mesh plus an instance of spines.

The live captain mesh moves into the interior. He is not a new character. Concept studies in this folder are lighting and layout only. The in-game captain keeps his current coat and hat.

## Sessions

A visit is short. One monument is one 3-question set, then at most one 0-coin activity, then the exit. Target four to six minutes. The elevator, tram, and tower stair are camera moves inside the interior, about twenty seconds, not a second quiz.

A wrong answer opens the teach-it card (the fact, 0 coins) and one practice question (0 coins), the same pattern as `renderTutor` / `renderPractice` in `v51.js`. Practice does not pay. A replay of a cleared set does not pay.

## Coins and rewards

No new prices. No new coin source except the one gate the game already allows: a perfect 3-in-a-row pays 20 once. A set finished after practice pays 10 once, matching the outer-shore rule already on main, and still not per question. Calling the old `payout()` would pay 30 and is out of bounds.

| Action | Coins | Notes |
| --- | ---: | --- |
| Full tank | 20 | unchanged |
| Baseball and Tecmo tickets | 30 | unchanged; this plan does not touch them |
| Other tickets, fishing, rally race | 10 | unchanged |
| Old Liberty stations (map, tunnel, rally, quiz) | 10 per first-try question, 5 on a retry | unchanged; do not retune here |
| Landmark Builder prices | bell 25, Alamo 30, Washington 32, Arch 35, Statue 40, Needle 40, Rushmore 45, Gate 50 | unchanged |
| Builder perfect-first-try refund | 1 | unchanged; not added to interior sets |
| Enter a built monument | 0 | the door is free after the mesh is owned |
| One 3-question set inside a monument, all first try | 20 once | new; not `payout()` |
| Same set, finished after practice | 10 once | new |
| Practice question | 0 | |
| Replay of a cleared monument set | 0 | |
| Mini-game after the gate (canoe, measuring, stagecoach, panning) | 0 | runs, animals, gold flakes, and miles pay nothing |
| Passport stamp | 0 | `state.v53.stamps[id] = 1` |
| Cosmetic boat stripe | 0 | unlocked at 4 stamps; not a new hull you buy |
| Bell ring, night torch, monument window glow, July 4 fireworks | 0 | |
| Liberty Pennant | 0 | already in the game; leave its rule alone |

The Gate and Rushmore are visible before purchase. Their interiors still require the existing builder purchase (50 and 45). Walking the outdoor bridge stays free, as it is today. The tower door is the paid interior.

## Performance budget

Outdoor draws stay ≤400. Tests fail under about 50 fps. Each interior is checked the same way before any visual review: an automated walk from the outdoor door, through the station, and back out, then a 3-second frame sample.

| Place | Draw calls | Frame rate | What is in memory |
| --- | ---: | --- | --- |
| Outdoor island, interiors not loaded | ≤400 | ≥50 | today's island; no interior groups |
| Graybox shell (round 0) | ≤120 | ≥50 | exterior unloaded |
| Washington, two dressed rooms | ≤220 | ≥50 | exterior unloaded |
| Statue crown plus Ellis room | ≤200 | ≥50 | exterior unloaded |
| Crown or Arch or Gate lookout, panorama only | ≤80 | ≥50 | one sphere, the captain, a few props |
| Arch tram capsule | ≤100 | ≥50 | exterior unloaded |
| Rushmore studio | ≤200 | ≥50 | exterior unloaded; the outdoor carve is not in this scene |
| Gate tower stair and cab | ≤160 | ≥50 | exterior unloaded; the outdoor deck is not duplicated |
| Alamo chapel | ≤180 | ≥50 | exterior unloaded |
| Gold Rush tent | ≤140 | ≥50 | exterior unloaded |
| Any monument mini-game | world not rendered | ≥50 on the kit canvas | `__MG_OPEN` |
| July 4 fireworks, back outdoors | ≤400 including one `Points` burst | ≥50 | not one mesh per spark |

Lookout views must not render the world twice. While the exterior is still loaded, render a cubemap or a lat-long panorama once (512 px a side is enough). Put that texture on an inverted sphere inside the lookout. Then unload the exterior. The elevator and the tram animate inside the interior and swap the window to that texture at the top. They do not fly a camera through the live island. Rebuild the panorama only when the player enters, not every frame.

Night glow is an emissive tint on windows of monuments the player already owns. It is not a second sun and not a new sea fog. The sea stays deep blue. The torch is an emissive on the statue mesh when that mesh is owned and the island clock says night.

## Rounds

Each round is one draft PR after this plan is approved. Do not start round 1 in this branch.

### Round 0 — shell

Door fade, unload, dispose, return the captain to the outdoor point, `state.v53` created only when the first stamp or visit is written. One graybox room using the shell. Automated walkthrough. No coins, no new questions, no fireworks.

### Round 1 — Washington Monument (this branch)

Door at the base of the obelisk on the south lawn. The hall is a tall archive, larger than the stone shell. George Washington stands in it as the guide. One scrolling passage of about 300 words opens the visit. The three questions are main idea, a map-scale detail (1 inch = 100 miles), and the word obelisk. A miss opens a teach-it and a 0-coin practice question. The set pays 20 once if every answer is right the first time, 10 once if practice was needed, and 0 on a replay.

The same visit includes the Declaration signing room and a battle-map table. The map marks Lexington and Concord, Bunker Hill, Trenton, Saratoga, and Yorktown. It names the fighting and does not show it. On a first clear, the Liberty Bell in the hall rings once and the passport stamp is written. The elevator rises to a deck whose window is a picture baked from the island before the island is hidden.

Study: [the archive](monuments-plan/washington-archive.jpg). The live room uses that study's warm wood, brass bell, globe, and window light. Books and columns are instanced. The Captain in the studies is rounder than the live mesh; the guide is a rounded figure in a blue coat with white hair, not a photographed face.

### Round 2 — Statue of Liberty

Door in the pedestal. One set of three: who gave the statue (France, 1886), what the tablet's date refers to (July 4, 1776), and a reading sentence about arrivals in New York Harbor. The Ellis room is the same visit, not a second payout. The crown is the lookout.

The immigration card says some families were welcomed and some people were turned away. It does not mock accents, names, or medical exams. No score for "getting in."

The torch lights at night only on the outdoor mesh, and only if the statue is owned.

Study: [the crown hall](monuments-plan/liberty-crown.jpg). The study's harbor is a generic painted bay. The real panorama has to be Liberty Isle's own view, with the torch, not a lighthouse that is not on this island.

### Round 3 — Gateway Arch

Door at a leg. The tram is the capsule shell moving on a short interior track. Its windows look out over the river and the city, not back at the Arch. The top lookout uses the baked panorama. One set of three before the canoe: 630 feet tall and 630 feet wide, St. Louis, Lewis and Clark left in 1804. The canoe is a mini-game on the shared kit, 0 coins. It pauses the world.

The canoe asks, inside the run, at least three checks: a journal animal or landmark the Corps wrote about (reading), a map scale (1 inch = 10 miles, how far is 4 inches), and one sentence from Sacagawea as guide and interpreter. She is a Shoshone woman who already knew the country. The land was home to many nations before the Corps arrived. "Discovery" is the Corps' word. The game does not award points for claiming land.

Study: [the tram](monuments-plan/arch-tram.jpg).

### Round 4 — Mount Rushmore

A door in the talus, off the faces, so the path does not cross the carve. The studio is inside the mountain. Four busts on stands, labeled Washington, Jefferson, Theodore Roosevelt, Lincoln, different enough to tell apart. The measurement mini-game is 0 coins after the one set: each real face is about 60 feet; a model is 6 inches; what is the scale. Also a reading item: carving ran 1927–1941, Borglum led the crew, the mountain is in the Black Hills.

The card also says the Black Hills were a sacred place to the Lakota before the sculpture. The workshop does not treat the mountain as empty rock.

Do not edit the outdoor relief, the granite texture, or the head positions.

Study: [the studio](monuments-plan/rushmore-studio.jpg). The four busts in the study look too much alike. The build needs four distinct heads, or generic labeled figures. Do not ship AI portraits as the bust textures. Use the NPS reference already in `docs/refs/nps-mount-rushmore.jpg` for the outdoor carve only.

### Round 5 — Golden Gate

Door at a tower foot, clear of the ramp mouth and the rail colliders. Interior stair, then a cab. One set of three: opened in 1937, San Francisco, International Orange so ships can see it in fog, and a span question (the 4,200-foot main span). Fog is a card in the cab and a light sheet on the panorama, not a new outdoor fog that washes the sea.

The outdoor walk on the deck stays on the outdoor camera. Entering the tower unloads that deck until the player exits.

### Round 6 — The Alamo

Only after John answers the tone question below. Door in the existing facade, plaque staying off the door where it is now.

The room is the chapel and a side desk. One set of three. The passage tells, in plain words, that the Alamo had been a Spanish mission, that a battle was fought there in 1836, and that people on more than one side were killed, including Tejanos, Mexican soldiers, and the defenders. Native nations already lived in that country. No gore, no shooter, and no wanted poster that prices a person.

If a mini-game is included, it is a stagecoach elapsed-time ride or a cattle-drive water-and-miles problem, not both, and it pays 0. Posters on the desk are about barrels, miles, and a lost mule.

Study: [the quiet room](monuments-plan/alamo-chapel.jpg). The live room should show the chapel arch so it matches the outdoor facade in `docs/refs/loc-alamo-facade.jpg`. The study is the right mood: stone, a barrel, a chart, no weapons.

### Round 7 — Gold Rush camp

A small tent and creek on the west beach, new geometry, not a replacement for any monument above. It does not get a builder price. One set of three on decimals and weight: 0.5 ounce and 0.25 ounce, how many ounces is that; a pan that holds 2 pounds; California became a state in 1850 after gold was found at Sutter's Mill in 1848. Panning is a short animation during the set, not a second game, unless John asks for a full kit game. Flakes are not coins.

### Round 8 — passport, night, fireworks

After the rooms that are actually built:

- Stamps on `state.v53.stamps`. Four stamps unlock a new tall ship in the spirit of USS Constitution. 0 coins. It is not a stripe on the motorboat, and it is not for sale.
- Owned monuments pick up a warm window emissive from the island clock. Unbuilt meshes stay hidden and do not glow.
- The statue torch lights at night when the statue is owned.
- July 4, or a plaque at the Arch once four stamps are in, plays one `Points` firework over the Arch for a few seconds. It does not loop all day, and it does not run during `__MG_OPEN`.

## Questions, and where they come from

Every set has at least three questions. Each item has a fact, four choices or an order list, a correct answer, and an explanation the teach-it can show.

Sources, in order:

1. Facts already in `landmarkGates()` and `liberty-bank.js` landmarks. Prefer these. They have already been through the bank.
2. The state and era lines in `content/liberty-isle/history-pack.json`.
3. A new sentence only when the room needs it, checked against the National Park Service or the Library of Congress, the same sources named in `docs/LESSONS.md`. Paraphrase. Do not paste a long passage from a copyrighted textbook.

Kid rules: about a 4th-grade reading level, one fact per card, the wrong answers are silly or clearly off (a moon rocket, a baseball team), not trick wording. Math stays on whole numbers, halves, simple decimals, elapsed time, and one scale. No Pythagorean theorem. That ban is already in the v50 tests.

Sensitive sets (Alamo, the Corps of Discovery, Ellis Island, the Black Hills) do not enter the bank until John has read the three cards. The plan's review question is that gate.

Portraits: the lesson says faces drift when they are invented. Busts and paintings in the rooms are generic rounded figures with a nameplate, unless a public-domain portrait is vendored, credited in `docs/CREDITS.md`, and simplified. Do not drop a photoreal face on a low-poly bust.

## Controls

World and interiors: W forward, Z back, A left, S right, arrows, on-screen E. The closer walk camera `(0, 7.4, 10)` stays, including inside, so the captain still reads. Lookouts may ease the aim up the way Lighthouse Rock already does, only while the player is in that room, and they ease back on exit.

Mini-games may use the kit's own buttons while `__MG_OPEN` is set. They still teach with the same 3-question pattern. They do not rebind W and Z for the walk when the game closes.

## What the automated walk checks

Before screenshots of a round:

- Enter at the door, stand at the station, exit, and land within a small radius of the outdoor door.
- Coins change only by the one allowed gate amount, and only on the first clear.
- A forced wrong answer shows the teach-it and a 0-coin practice item.
- Draw calls and a 3-second frame sample meet the table above.
- The exterior is not in the render list during the interior (`renderer.info` and a name check).
- An old save with no `v53` still loads, with coins and built monuments intact.

Eye-height and a high angle, then a pass against the real reference photos already in `docs/refs/`. The studies in this folder are not those references.

## Review

These are the cuts and changes I would make before building. They are recommendations. The questions in the next section are the ones that change the build.

1. **One paying set per monument, not per room.** Washington's archive and signing room are one visit. Ellis is part of the statue visit. A second 20-coin set per room would be new income on every door and fails the no-inflation rule.
2. **Two kit mini-games, not four.** Build the Arch canoe and the Rushmore measuring bench. Make the Alamo desk and the Gold Rush pan into the 3-question set plus a short animation. A cattle drive and a stagecoach and a canoe and a panning game are four sports-sized jobs. The host can run them, but the island does not need four new modes to teach.
3. **Ship Washington, then the Statue, then the Arch.** That order is founding documents, a reading about people arriving, then map scale. Rushmore's studio is valuable math but the outdoor carve is fragile and should not share a PR with an interior. The Gate tower is smaller because the outdoor walk already exists. The Alamo waits on the tone answer. The camp is last because the mesh does not exist yet.
4. **Reuse the shell.** Six dresses, one floor and one door. Round 0 is what makes the later rounds small.
5. **Lookouts are one baked panorama.** A live view out the crown window would render the island and the interior together and miss both budgets. The elevator is a camera move in the shaft, then a texture swap.
6. **Do not retune old stations, builder prices, or the pennant.** Players who already paid 25 to 50 coins keep those monuments. New doors open on meshes they already own.
7. **Leave the Space Needle and the Rushmore carve alone.** The needle is not in this request. The carve is paused for a reason.
8. **Keep visits short.** If a room cannot be done in one set plus one optional 0-coin game, cut the room.
9. **John reads the three sensitive sets before they are coded.** Alamo, Corps of Discovery, Ellis Island, and the Black Hills line on the Rushmore card.
10. **The concept studies are not textures.** They are layout and light. Vendor CC0 props later, credit them, and keep textures at 512–1024. The captain in the studies is rounder and more painted than the live one. Match the live captain when the room is built. The Rushmore study's four heads are too similar to use as models.

## Questions for John

Answered Nov 30. The locked list at the top is the source of truth. The choices below are the ones that were on the table.

1. **Which monuments are built first?**
   - A. Washington, then the Statue, then the Arch. Recommended. Best reading and math per week of work, and all three meshes already exist.
   - B. Arch and the canoe first, because the tram is the showpiece.
   - C. Put a door on every mesh in one PR, and fill rooms later.
   - D. Rushmore studio first.

2. **How big is a round?**
   - A. One interior per draft PR, after the shell. Recommended.
   - B. Two interiors per PR.
   - C. Shell plus every doorway, with empty rooms until a later pass.

3. **How many full mini-games?**
   - A. Two: the canoe and the measuring bench. The Alamo and the camp stay question sets with a short animation. Recommended.
   - B. All four: canoe, stagecoach or cattle drive, measuring, and panning.
   - C. None. Every activity is a question card.
   - D. Only the canoe.

4. **What do the observation windows show?**
   - A. One baked panorama, exterior unloaded. Recommended.
   - B. The live island, rendered again behind the glass.
   - C. No lookouts. Interiors only.

5. **How should the Alamo and the trail west be told?**
   - A. Chapel, supply math, and a clear line that Native nations already lived on those routes. No battle gameplay. Recommended.
   - B. A short retelling of the 1836 battle that names the sides, still with no fighting game.
   - C. Leave the Alamo as an exterior. Do not add an interior.

6. **What does the passport unlock?**
   - A. A stripe or pennant on the motorboat the player already owns, after four stamps, for 0 coins. Recommended.
   - B. A new boat model, still 0 coins, more art.
   - C. No new reward. Stamps only feed the existing Liberty Pennant.

## Studies

These are concept studies for this plan. They are not in-game textures and not a substitute for the NPS and Library of Congress photos in `docs/refs/`.

![Washington archive, with the bell and the elevator door](monuments-plan/washington-archive.jpg)

![Arch tram, map, canoe model, and guide](monuments-plan/arch-tram.jpg)

![Alamo quiet room: stone, a barrel, a chart](monuments-plan/alamo-chapel.jpg)

![Rushmore studio: four busts and a measuring stick](monuments-plan/rushmore-studio.jpg)

![Statue crown hall at night, painted view beyond the glass](monuments-plan/liberty-crown.jpg)

## Out of scope

- Round 1 is the Washington interior only. The Statue, the Arch, Rushmore, the Gate, the Alamo, the camp, and the tall ship wait for their own rounds.
- No question-bank edits to the old Liberty stations, and no rewrite of an old save. `state.v53` is optional.
- No merge.
- Sports mini-games, the derby, and Gridiron stay on their own files.
- Cruis'n Liberty stays the separate plan in `docs/plan-cruisn-liberty.md`.
- The Space Needle, the outdoor Rushmore carve, and the Golden Gate deck geometry stay as they are on main.
