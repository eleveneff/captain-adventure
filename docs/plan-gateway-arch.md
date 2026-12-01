# Plan: Gateway Arch observation lobby

Planning only. No game code on this branch. Do not merge.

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

Three ISEE Lower Level questions, about a 300-word passage that scrolls on a phone. Text only. No read-aloud.

1. Main idea. The Arch remembers westward expansion. The land was already home to many nations. "Discovery" is the Corps' word.
2. Detail. Construction ran from 1963 to 1965. It is 630 feet tall and 630 feet wide.
3. Vocabulary. A catenary is the curve of a hanging chain. Saarinen used that curve, in stainless steel.

A miss opens the teach-it (the fact, 0 coins) and one **different** practice question (0 coins). A perfect first try pays 20 once. A set finished after practice pays 10 once. A replay pays 0. The stamp, if the passport object exists, is `state.v53.stamps.arch = 1`. Create `v53` only when the first stamp is written. Do not rewrite `score`, `v51`, `v52`, fuel, prizes, or `mg`. An old save that already owns the arch (`v51.landmarks.arch`) still owns it. The builder price stays 35.

Plaques on posts, in the room, not in the window:

- Eero Saarinen designed it.
- Built 1963 to 1965. NPS dates the start as February 12, 1963, and the last section as October 28, 1965.
- 630 feet tall and 630 feet wide.
- Stainless steel skin.
- A catenary curve.
- Westward expansion, with the line that nations already lived there.

The Watch a video button is the one already shipped. Implementing `ArchInterior.enter` and `ArchInterior.door` is what makes it show, indoors and at the outdoor door. Same 1.25x rule. Reduce motion still asks for 1x. The video pays nothing.

Sacagawea is the guide. She does not block the window ray. After the set, a dock plaque in the lobby offers the canoe. That ride is section 8. It is not a second paying gate.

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
5. **Canoe.** A fast ride in the spirit of the Princess Explorer swan boat. Planned below. Not built on this branch.

## 8. The canoe

Reference, read only: `eleveneff/princess-explorer` `v54.js` and `docs/plan-world-river.md` on `main`. Do not change that repo.

The swan rides a ribbon. Position is a distance `u` along the centerline plus a side offset. Cruise eases toward `fwd * 11.25`. Steering adds a small yaw, clamped, and that yaw slides the boat across the lane. A hazard near the same `u` and side shoves the boat off and drops the cruise to a fraction. Pickups add 0 coins. The camera sits behind and above (about 7.6 back, 3.7 up) and looks ahead down the neck, with a short lag. It is a chase view, not a bumper on the bow and not a top-down map. Keys are W and Up forward, Z and Down back, A and Left, S and Right. D is unused. The on-screen stick feeds the same axes.

The Arch canoe is that ride, faster, on its own course. It does not steer a boat around Liberty Isle.

**River.** The ride uses the same 1804–1806 wilderness as the window: the Mississippi meeting the Missouri, prairie and bluffs, no modern city. Banks, rounded trees, a hazy west. The card says the river was already a road for many nations. Sacagawea can speak one line at the dock. She is not a prize for "discovering" the water.

**Speed and steering.** Same axes as the swan, plus big touch buttons on iPad: Forward, Back, Left, Right, each at least 64 px, sitting clear of the close control. Keys stay W, Z, A, S and the arrows. D does nothing. Cruise eases the same way, toward a faster top speed so the ride feels quick. A hit still shoves the canoe sideways and cuts speed, it does not spin the camera. The chase camera stays behind and above and looks forward down the river, tighter than the swan's 7.6 / 3.7 because this boat is faster. Reduced motion turns the lag off and skips splash.

**Course.** One ribbon, instanced rocks and logs, a short rapids stretch that adds speed while you are in it, and floating pickups (a journal page, a feather). A pickup adds 0 coins. Three checkpoints along `u`. Each stop is one ISEE question. A miss opens teach-it and one different practice question. Practice pays 0. The world stays paused for the whole ride (`__MG_OPEN`, same as the other mini-games). Leaving the ride, or finishing it, returns Captain to the lobby dock with the outdoor island still unloaded.

**Coins.** One gate for the whole visit, 20 total, not 20 for the lobby and 20 again for the canoe. A set is at least 3 questions. A perfect first try pays 20 once. After practice, 10 once. Replay pays 0. Pickups, rocks, and rapids pay nothing. Do not call `payout()`.

**Launch.** A dock plaque in the lobby, after the reading set: E · Take the canoe. The course is the mini-game, not the outdoor sea.

**Budgets.** The island is not drawn. One water ribbon, one canoe (a big rounded silhouette, or it vanishes the way a thin swan did), instanced hazards. Fail the ride under 50 fps on iPad. Tests, before art polish: the four keys and the four touch buttons steer, D does nothing, a rock slows the boat and does not charge coins, a pickup pays 0, a missed checkpoint teaches and the practice pays 0, the visit pays 20 only once, the world does not render during the ride, reduced motion skips splash, and an old save is unchanged.

### Open questions for the canoe

**1. Which river is named on the course?**

- A. The Mississippi under the Arch, bending into the Missouri. Recommended. Both the view and the 1804 trip are true.
- B. The Mississippi only. Simplest picture from the top of the Arch.
- C. The Missouri only. The Corps' route, and the Arch is offstage.

**2. Which questions pay the 20?**

- A. The lobby set of three pays 20 once. The three canoe checkpoints teach on a miss and pay 0. Recommended. One gate, no second purse.
- B. The canoe checkpoints are the only set, and they pay 20 once. The lobby is plaques and the video only.
- C. Lobby and canoe are one set of three, split across the room and the river. Fewer questions, and a miss in the boat sends you back to a lobby card.

**3. How fast is fast?**

- A. About 1.6 times the swan cruise (swan cruise is 11.25). Recommended. Quicker, and the chase camera can still show the next rock.
- B. About 2 times the swan cruise. Closer to a race, and checkpoints arrive fast.
- C. The same cruise as the swan, on a shorter course. Easiest to steer, and it may not feel fast.

**4. Where does the ride start?**

- A. A dock plaque in the lobby, after the reading set. Recommended. One visit, then the river, then the exit.
- B. A second door at the outdoor arch leg, so the canoe can start without the lobby.
- C. Both doors. More ways in, and two places to test.

## Not in this round

No tram, no second floor, no change to the outdoor arch scale, no change to builder prices, no edit to the video player's 1.25x rule, no Rushmore interior, no Alamo interior. This branch is still the plan only. The graybox and the canoe wait for John's canoe letters, then their own draft PR.
