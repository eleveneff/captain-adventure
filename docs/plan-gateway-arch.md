# Plan: Gateway Arch observation lobby

Decisions below are locked. The build is `arch-interior.js` on the build branch. Do not merge.

John un-paused the Arch for a plan, not a build. His concept replaces the tram in `docs/plan-interactive-monuments.md`: Captain is magically taken to the **top** of the Arch, into **one** observation lobby with a balcony-style view. No tram ride. No multi-floor building. The room does not have to match the outdoor arch's size. The outdoor mesh, the 35-coin builder price, and the walk up to the legs stay as they are.

Main at the time of this plan is `f402af1`. The video button is already on main (`monument-video.js`). The Arch clip is `ViCP6SVlURw`. Its button appears only after `window.ArchInterior` has `enter`, `door`, or `inside`. Building that module is what turns the button on. Do not retune 1.25x. Reduce motion already asks that player for 1x.

## What we copy from Washington and Liberty

One interior module, the way `monuments.js` and `liberty-interior.js` work. Own origin, far from the other two walk disks (Washington and Liberty already use their own). Suggested origin `16000, 16000`. While the visit is open, move the outdoor group off the scene. On exit, put it back and `dispose` the lobby geometries. Do not leave the lobby in the outdoor scene. That would blow the 400-draw outdoor budget.

The shell is the castle room kit used for those halls, dressed for steel instead of plaster: a real floor material with anisotropy at least 8, baseboard and a chair rail, instanced window mullions, one rug, plaques on posts, rope stanchions as boxes in the shared solid batch. ACES filmic at about 1.05. Keep the ambient up. One warm fill, not a crushed hemisphere. Coffers that hang in the walk camera read as debris, so the ceiling here is the steel curve itself, up above eye height. The walk camera looks about 30 degrees down with a 55 degree lens.

New props use fixed coordinates, not the island's random seed. A ray from each approach camera to its hero fails if more than 10 percent of the samples hit something else first. People stand at least 1.35 m off those rays. Contact shadows are one instanced circle. The video modal already pauses the frame loop with `__videoPause`. The quiz card does not.

Liberty's hall chase landed at 197 draws and every stop cleared 50 fps. This lobby should stay at or under 200 draws. A lookout that also draws the live island is the shot that broke that budget on the crown.

## 1. Entry

The door is a plaque on a post at the south leg of the outdoor arch, clear of the leg collider. It shows only when the arch mesh is owned. Press E, or the on-screen E button. The prompt is the plaque, not floating text.

Then a fade only, about half a second. John picked fade, not sparkle. Reduced motion uses the same fade, with no extra motion. No particles.

Captain is then standing on the lobby floor, facing the windows, a few meters back so the first frame shows the curve and the view together. The outdoor group is already off the scene before the first interior frame. Coins do not change on entry.

## 2. The room

The real observation deck is a small, sloped room. The windows are narrow and they lean with the stainless curve. Play needs a wider floor than that.

Build one lobby about 16 m wide and 12 m deep. The walk floor is **level**. A sloping floor reads as a broken stair, which Liberty already proved. The slope belongs on the window wall and the ceiling: a stainless catenary skin, ribs following the curve, and a row of narrow leaning windows with deep reveals. The sill is low enough that an eye-height camera sees out and down, and the frame stays in the shot. That is the balcony read without a second outdoor mesh.

Dressing, three tiers, instanced where it repeats:

1. The steel shell, the window wall, a wood bench row, the reading stand.
2. Plaques, a small model of the catenary on a plinth, stanchions.
3. One rug, one cloth hanging, rivets as part of the steel mesh rather than their own draws.

No flat beige boxes. Granite or steel textures come from maps already in the repo, or a CC0 map vendored and credited. Sacagawea stands in the lobby, off the camera rays. She is a rounded N64 figure: one even skin tone, a nose that breaks the silhouette, eyes and brows, hair and dress checked against a period portrait, no vertex-color gradient on the face. The card says she was a Shoshone woman and an interpreter, and that many nations already lived on the river.

## 3. The view

John picked a **painted** backdrop. Not the live island, and not a snapshot baked from the game world. He then added what the picture shows: the West as it looked during the Lewis and Clark expedition, 1804 to 1806.

One inverted sphere, or a curved window card, painted from about 630 feet up. Below is the confluence of the Mississippi and the Missouri. The banks are untouched: prairie, wooded bluffs, and forest, with no modern city, no bridges, no roads, and no Liberty Isle monuments. A bison herd is on the prairie. A keelboat or a few canoes may sit on the water, the kind the Corps used, not a steamboat from later decades. The arch legs are only a hint at the sides of the glass, so the player is not staring at the outdoor mesh. The card still says many nations already lived on this river. Check the animals, the boat, and the tree line against a period account before the picture ships. NPS and Library of Congress notes are the sources. Do not invent a skyline.

Paint it once, 1024 px wide, and credit it in `CREDITS.md`. It is not a hotlinked photo. The window then costs one draw. The lobby stays near the hall budget, and an iPad sample should clear 50 fps easily because the island is not in the glass.

Paint it once, 1024 px wide, and credit the painter in `CREDITS.md`. It is not a hotlinked photo. The window then costs one draw. The lobby stays near the hall budget, and an iPad sample should clear 50 fps easily because the island is not in the glass.

## 4. Stations

One visit, one set, then the exit. Do not call `payout()` in `v51.js`. That pays 30.

One set of three ISEE Lower Level questions, split across the lobby and the canoe. A short passage scrolls on a phone. Text only. No read-aloud.

1. In the lobby, before the dock. Main idea. The Arch remembers westward expansion. The land was already home to many nations. "Discovery" is the Corps' word.
2. First canoe checkpoint. Detail. The Arch was built from 1963 to 1965 and is 630 feet tall and 630 feet wide.
3. Second canoe checkpoint. Vocabulary. A catenary is the curve of a hanging chain. Saarinen used that curve, in stainless steel.

A miss opens the teach-it (the fact, 0 coins) and one **different** practice question (0 coins). A perfect first try on all three pays 20 once, when the second checkpoint is done. If any of the three needed practice, the set pays 10 once. A replay pays 0. Leaving before the second checkpoint pays nothing yet. The stamp, if the passport object exists, is `state.v53.stamps.arch = 1`. Create `v53` only when the first stamp is written. Do not rewrite `score`, `v51`, `v52`, fuel, prizes, or `mg`. An old save that already owns the arch (`v51.landmarks.arch`) still owns it. The builder price stays 35.

Plaques on posts, in the room, not in the window:

- Eero Saarinen designed it.
- Built 1963 to 1965. NPS dates the start as February 12, 1963, and the last section as October 28, 1965.
- 630 feet tall and 630 feet wide.
- Stainless steel skin.
- A catenary curve.
- Westward expansion, with the line that nations already lived there.

The Watch a video button is the one already shipped. Implementing `ArchInterior.enter` and `ArchInterior.door` is what makes it show, indoors and at the outdoor door. Same 1.25x rule. Reduce motion still asks for 1x. The video pays nothing.

Sacagawea is the guide. She does not block the window ray. After question 1, a dock plaque in the lobby offers the canoe. Questions 2 and 3 are on the river. That ride is section 8. It is the same gate, not a second purse.

## 5. Exit

A second plaque at the back of the lobby: E · Go back down. Same transition as the way in, including reduced motion. Dispose the lobby. Restore the outdoor group. Captain stands at the leg door. Coins change only if the set just paid its one-time 20 or 10.

There is no stair and no tram to walk. The magic trip is the way down as well as the way up.

## 6. Budgets and tests

Run the walkthrough and the tests **before** any visual review. iPad viewport 1180×820. Fail under 50 fps. Shoot the door, the lobby at eye height, the window with the frame in view, the plaque, the guide if there is one, and the exit. Then compare those shots to NPS photos of the real observation deck and repeat the critique. Do not start that loop in this branch.

| Check | Bar |
| --- | --- |
| Outdoor island, lobby not loaded | ≤400 draws, ≥50 fps |
| Lobby chase, painted window in the glass | ≤200 draws, ≥50 fps. Liberty's hall was 197. |
| Window beauty camera | ≤80. The island is not mounted. |
| Canoe ride | world not rendered (`__MG_OPEN`). The ride canvas stays ≥50 fps. |
| Video modal open | world frames do not advance, coins unchanged |
| Quiz, lobby and canoe together | 20 once total, 10 once after practice, 0 on replay, 0 on every practice item |

Tests to write with the build, not now:

- The door opens only when the arch is owned, and exit returns to that door.
- The entry is a fade only. Reduced motion does not add sparkle.
- The passage is about 300 words and the card scrolls.
- A miss teaches and does not pay. Practice pays 0. A perfect set pays 20 once and does not pay again.
- An old save keeps its arch, its yacht, and its fuel.
- The video button is present, pauses the world, and does not change coins.
- Rays from the approach cameras see at least 90 percent of the window and of the guide.
- New props do not use the island random seed.

## 7. Decisions locked

John answered on Dec 1.

1. **View.** C. A painted panorama from about 630 feet, of the West in 1804–1806. The Mississippi and Missouri meet below. Prairie, bluffs, and forest. Bison. A keelboat or canoes are allowed. No modern city. Not the live island. Not a snapshot of the game.
2. **Balcony.** A. A window wall, low sill, leaning steel frames. The floor stays level.
3. **Trip.** B. A fade only. No sparkle.
4. **Guide.** A. Sacagawea.
5. **Canoe.** Missouri only, twice the swan cruise, started from the lobby dock. One set of three questions: one in the lobby, two on the river. Not built on this branch.

## 8. The canoe

Reference, read only: `eleveneff/princess-explorer` `v54.js` and `docs/plan-world-river.md` on `main`. Do not change that repo.

The swan rides a ribbon. Position is a distance `u` along the centerline plus a side offset. Cruise eases toward `fwd * 11.25`. Steering adds a small yaw, clamped, and that yaw slides the boat across the lane. A hazard near the same `u` and side shoves the boat off and drops the cruise to a fraction. Pickups add 0 coins. The camera sits behind and above (about 7.6 back, 3.7 up) and looks ahead down the neck, with a short lag. It is a chase view, not a bumper on the bow and not a top-down map. Keys are W and Up forward, Z and Down back, A and Left, S and Right. D is unused. The on-screen stick feeds the same axes.

The Arch canoe is that ride, faster, on its own course. It does not steer a boat around Liberty Isle.

**River.** John picked the Missouri only. The Arch is offstage for the ride. The course is the Corps' route in 1804–1806: prairie, bluffs, forest, no modern city, no St. Louis skyline. The window painting may still show the confluence. The canoe does not. The card says the river was already a road for many nations. Sacagawea can speak one line at the dock. She is not a prize for "discovering" the water.

**Speed and steering.** Cruise eases toward about **22.5**, twice the swan's 11.25. Same axes, plus big touch buttons on iPad: Forward, Back, Left, Right, each at least 64 px, clear of the close control. Keys stay W, Z, A, S and the arrows. D does nothing. A hit still shoves the canoe sideways and cuts speed. It does not spin the camera. At this speed the swan's look-ahead (about 10 units) would hide the next rock until the turn is late, so the chase camera looks about **20** units ahead, sits about **9** back and **4.5** up, and the next rock is placed inside that look-ahead and at least one second of cruise apart (about 22 units). Reduced motion turns the lag off and skips splash.

**Course.** One ribbon, instanced rocks and logs, a short rapids stretch that adds speed while you are in it, and floating pickups (a journal page, a feather). A pickup adds 0 coins. Two checkpoints along `u`, questions 2 and 3. A miss opens the teach-it and one different practice question as a card **over the paused canoe**. The boat stays where it stopped. Coins do not change. The world stays paused for the whole ride (`__MG_OPEN`). The tradeoff: the card covers the river, so Captain cannot steer during the question, which keeps a rock from hitting a boat that is busy reading. Sending him back to the lobby would drop his place on the river and feel like a fail. Leaving the ride, or finishing it, returns him to the lobby dock with the outdoor island still unloaded.

**Coins.** One set of three, split 1 in the lobby and 2 on the river. Perfect first try pays 20 once, when question 3 is done. If any question needed practice, the set pays 10 once. Replay pays 0. Stopping before question 3 pays nothing yet. Pickups, rocks, and rapids pay nothing. Do not call `payout()`.

**Launch.** A dock plaque in the lobby, after question 1: E · Take the canoe. The course is the mini-game, not the outdoor sea. There is no second door on the outdoor leg.

**Budgets.** The island is not drawn. One water ribbon, one canoe (a big rounded silhouette, or it vanishes the way a thin swan did), instanced hazards. Fail the ride under 50 fps on iPad. Tests, before art polish: the four keys and the four touch buttons steer, D does nothing, a rock slows the boat and does not charge coins, a pickup pays 0, a missed checkpoint teaches and the practice pays 0, the visit pays 20 only once, the world does not render during the ride, reduced motion skips splash, and an old save is unchanged.

### Canoe decisions

John answered on Dec 1.

1. **River.** C. The Missouri only. The Arch is offstage during the ride.
2. **Coins.** C. One set of three, split 1 in the lobby and 2 at canoe checkpoints. 20 once if every answer is right the first time, 10 once if practice was needed, 0 on a replay.
3. **Speed.** B. About twice the swan cruise, near 22.5. The chase camera and the rocks are retuned so the next rock is readable on iPad.
4. **Start.** A. The lobby dock only.

## Not in this round

No tram, no second floor, no change to the outdoor arch scale, no change to builder prices, no edit to the video player's 1.25x rule, no Rushmore interior, no Alamo interior. The lobby and the canoe are in `arch-interior.js`. Do not merge until John says so.
