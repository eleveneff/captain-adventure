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

Then a short transition, about half a second:

- If `prefers-reduced-motion: reduce` is set, a fade only, or a cut if the fade itself is too much. No particles.
- Otherwise a fade plus one instanced sparkle, not a mesh per spark.

Captain is then standing on the lobby floor, facing the windows, a few meters back so the first frame shows the curve and the view together. The outdoor group is already off the scene before the first interior frame. Coins do not change on entry.

## 2. The room

The real observation deck is a small, sloped room. The windows are narrow and they lean with the stainless curve. Play needs a wider floor than that.

Build one lobby about 16 m wide and 12 m deep. The walk floor is **level**. A sloping floor reads as a broken stair, which Liberty already proved. The slope belongs on the window wall and the ceiling: a stainless catenary skin, ribs following the curve, and a row of narrow leaning windows with deep reveals. The sill is low enough that an eye-height camera sees out and down, and the frame stays in the shot. That is the balcony read without a second outdoor mesh.

Dressing, three tiers, instanced where it repeats:

1. The steel shell, the window wall, a wood bench row, the reading stand.
2. Plaques, a small model of the catenary on a plinth, stanchions.
3. One rug, one cloth hanging, rivets as part of the steel mesh rather than their own draws.

No flat beige boxes. Granite or steel textures come from maps already in the repo, or a CC0 map vendored and credited. Characters, if John wants a guide, are rounded N64 figures: one even skin tone, a nose that breaks the silhouette, eyes and brows, no vertex-color gradient on the face.

## 3. The view

The view is Liberty Isle and the bay from about 630 feet up: water, the island, the other monuments small, the arch legs dropping away so the player is not staring at the arch from outside it.

Two ways to draw it. Pick one before the build. Do not draw both at once.

| View | What it costs | What it looks like |
| --- | --- | --- |
| Baked panorama | One inverted sphere. Rebuild only on enter, 512 px a side. Exterior unloaded. Lookout budget about 80 draws. This is the pattern the monument plan already locked, and it is what kept the crown from rendering the island every frame. | A still of this island, not a stock city. Hide the arch mesh or the picture is the arch looking at itself. |
| Live world | Mount `v51-root` the way the Liberty crown does, camera high, looking down. The crown beauty camera jumped well past the hall budget whenever the island filled the glass. | True motion and the real layout, including the islet. Fail it if an iPad sample drops under 50 fps, and ship the panorama instead. |

Recommended for the build: the panorama. A live mount can be a one-off beauty shot for review, not the runtime view.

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

A guide is optional and stands off the camera rays. The earlier plan named Sacagawea. That choice is an open question below, not a build yet.

## 5. Exit

A second plaque at the back of the lobby: E · Go back down. Same transition as the way in, including reduced motion. Dispose the lobby. Restore the outdoor group. Captain stands at the leg door. Coins change only if the set just paid its one-time 20 or 10.

There is no stair and no tram to walk. The magic trip is the way down as well as the way up.

## 6. Budgets and tests

Run the walkthrough and the tests **before** any visual review. iPad viewport 1180×820. Fail under 50 fps. Shoot the door, the lobby at eye height, the window with the frame in view, the plaque, the guide if there is one, and the exit. Then compare those shots to NPS photos of the real observation deck and repeat the critique. Do not start that loop in this branch.

| Check | Bar |
| --- | --- |
| Outdoor island, lobby not loaded | ≤400 draws, ≥50 fps |
| Lobby chase, panorama in the glass | ≤200 draws, ≥50 fps. Liberty's hall was 197. |
| Window beauty camera | ≤400 if a live island is in the glass, otherwise ≤80 |
| Video modal open | world frames do not advance, coins unchanged |
| Quiz | 20 once, 10 once after practice, 0 on replay, 0 on the practice item |

Tests to write with the build, not now:

- The door opens only when the arch is owned, and exit returns to that door.
- Reduced motion does not spawn sparkles.
- The passage is about 300 words and the card scrolls.
- A miss teaches and does not pay. Practice pays 0. A perfect set pays 20 once and does not pay again.
- An old save keeps its arch, its yacht, and its fuel.
- The video button is present, pauses the world, and does not change coins.
- Rays from the approach cameras see at least 90 percent of the window and of the guide.
- New props do not use the island random seed.

## 7. Open questions for John

Answer with a letter. Recommended options are marked.

**1. What is outside the windows?**

- A. A panorama baked once on entry, then the island is unloaded. Recommended. Stays near 80 draws in the glass and still shows this island.
- B. The live island, mounted the way the Liberty crown does. True motion, and the crown shot was the one that blew the draw budget.
- C. A painted backdrop that is not a render of Liberty Isle. Cheapest, and it will not match the island the player just left.

**2. How does the balcony work?**

- A. A window wall with a low sill and leaning stainless frames, floor level inside. Recommended. Reads as a balcony and stays one room.
- B. A real outdoor balcony mesh beyond the glass. A second space to collide and to light.
- C. Narrow windows only, no deep sill. Closest to the real deck, and the view is a slot.

**3. How does the magic trip look?**

- A. A short fade, plus one instanced sparkle when motion is allowed. Recommended.
- B. Fade only, even when motion is allowed. Quieter.
- C. A cut, no fade. Fastest, and the teleport is harder to read.

**4. Who stands in the lobby?**

- A. Sacagawea, the guide already named in the monument plan. Recommended. She fits westward expansion. The card still says the land was already home to many nations.
- B. A rounded figure of Eero Saarinen, in 1960s clothes. The room then teaches the design more than the river.
- C. No person. Plaques only. Fewer draws, and no face to get wrong.

**5. Does this round include the canoe?**

- A. No. Ship the lobby, the set, the video button, and the exit. Recommended. The canoe stays a later round.
- B. Yes. After the set, a 0-coin canoe on the shared mini-game host, with the three Corps checks from the old plan.
- C. A short canoe animation only, no second mode. The set is still the only questions.

## Not in this round

No tram, no second floor, no change to the outdoor arch scale, no change to builder prices, no edit to the video player's 1.25x rule, no Rushmore interior, no Alamo interior. Concept blockouts are skipped here. A graybox belongs to the build, after these answers, and it gets its own draft PR.
