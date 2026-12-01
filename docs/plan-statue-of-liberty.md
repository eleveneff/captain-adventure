# Plan: Statue of Liberty interior

John answered on Nov 30. All four questions are A: the live island and sea, one interior with five stops, the Ellis draft as written, and a KayKit Bartholdi with the 1886 torch on the floor. The visit is built on this branch. Draft. Do not merge.

Washington shipped on main at `790bdcb` (PR #20). This visit reuses that interior: one doorway, one reading set, bright tone mapping, CC0 guides and props, and a high window that looks out and down over Liberty Isle and the sea. The parent plan is `docs/plan-interactive-monuments.md`. Read `docs/LESSONS.md` before the build.

## What this visit is

The outdoor statue stays the mesh already on the island (spot 30.2, −8.2, builder price 40). The door is free after that purchase. The door is a plaque on a post at the pedestal, E or the on-screen E button.

Inside, the pedestal can be as large as the lesson needs. The crown is a second floor of the same interior, reached by a short camera climb of about twenty seconds. One visit, four to six minutes, then the exit returns the captain to the outdoor door.

There is no mini-game. The Arch canoe and the Rushmore bench stay the only full games in the monuments plan.

## Rooms

One interior, five stops. The island is in the vault for the whole visit, the same doorway rule as Washington. The crown mounts the island only while the player is at the window.

| Stop | What the player sees | What it teaches |
| --- | --- | --- |
| Pedestal museum | Warm stone hall, brass rail, the 1886 torch on the floor so a visitor can walk around it | The first torch had windows in the flame. The 1986 flame, covered in gold leaf, is the one on the arm. |
| Iron gallery | A few dark ribs and a copper skin beyond them, one merged frame, not a draw per bar | Eiffel's iron frame holds the thin copper up. |
| Copper table | A penny-brown sheet beside a green sheet, with the word patina on the plaque | The green is a patina. It is not paint. |
| Ellis gallery | Trunks and one ship model. No inspectors, no exam, no names of real families | Some people were welcomed at Ellis Island, and some were turned away. |
| Crown | Low stone sill, windows looking out and down | The harbor from the height of the crown. |

The concept study `docs/monuments-plan/liberty-crown.jpg` is light and layout only. Its night harbor has a lighthouse and a city that are not on Liberty Isle. The build uses this island's sea and shores. The study's telescope, rug, trunks, and round table are the prop list, rebuilt from CC0 models.

Richard Morris Hunt designed the real stone pedestal. A nameplate can say so. The room does not need a second guide.

## Guide

Frédéric Auguste Bartholdi stands in the pedestal hall. He is a KayKit Adventurers rig, baked the way Washington was, recolored as a bearded sculptor in a dark frock coat. Rounded and respectful. No photoreal face. He holds no tool that reads as a weapon.

The live captain mesh walks in beside him. Bartholdi is not a second captain.

## Reading

About 300 words, on the scrolling card, text only. The draft below is 303 words. It is original, for a 4th-grade reader. It does not quote Emma Lazarus. The poem title can sit on a plaque; the poem's lines stay out of the game.

The Ellis sentences are the sensitive part. They wait for John's answer to question 3 before anyone codes them.

> The Statue of Liberty stands on an island in New York Harbor. France gave her to the United States as a gift of friendship. Frédéric Auguste Bartholdi designed the figure. Workers in Paris shaped her from thin sheets of copper and shipped the pieces across the ocean. Gustave Eiffel designed the iron frame inside. The frame holds the copper skin up, the way a skeleton holds a body. The statue was dedicated in 1886.
>
> New copper is brown, like a penny. Wind, rain, and salt air slowly turn copper green. That green layer is called a patina. It is not paint. It protects the metal under it. The color took years to grow.
>
> Her raised hand holds a torch. The first torch was finished with the statue in 1886. Its flame had windows so a light could shine through. For the statue's one hundredth birthday, in 1986, workers lifted a new torch into place. Gold leaf covers the new flame. The old torch came down and now stands in the museum inside the stone pedestal, where visitors can walk around it. The tablet in her other arm is dated July 4, 1776. That is the day Congress approved the Declaration of Independence.
>
> Ships carrying immigrants passed the statue on their way to Ellis Island. Some families were welcomed and began new lives. Some people were turned away and sent back across the ocean. The statue did not choose who could enter. Officers followed the law. A poem kept inside the pedestal imagines the statue as a welcome. The poem is a hope. It is not the rule those officers used.
>
> From the pedestal, a stair climbs inside the iron frame to the crown. The windows there look out and down over the harbor. The water is wide, and the island below looks small.

### Three questions

Wrong answers stay plainly off. A miss opens the teach-it card (the fact, 0 coins) and one practice question (0 coins). Practice does not pay.

1. **Main idea.** What is this passage mostly about? The statue France gave the United States, how it was built, and the people who passed it on the way to Ellis Island.
2. **Detail.** The tablet is dated July 4, 1776. That is the day Congress approved the Declaration of Independence.
3. **Vocabulary.** In this passage, a patina is the green layer that grows on copper. It is not paint.

### Coins and the stamp

This set does not call `payout()`.

| Result | Coins |
| --- | ---: |
| All three right on the first try | 20 once |
| Finished after practice | 10 once |
| Practice item | 0 |
| Replay | 0 |

The first clear writes `state.v53.stamps.liberty = 1` and leaves coins, fuel, `v51`, `v52`, and `mg` alone. An old save with no `v53` still loads. The stamp does not change the Liberty Pennant. Four stamps still unlock the tall ship later, in the passport round, not in this visit.

The outdoor torch may glow at night when the statue is owned. That glow is the existing night rule. This interior does not add a second light to the island.

## Crown window

Washington's deck was reviewed until the window looked out and down: the real island mounted under the sill, Mount Rushmore and the massif hidden so they do not clip the glass, a double-sided sea with a soft horizon, and a low parapet so the floor stays out of the frame. This crown should do that.

The statue mesh itself stays hidden on the crown. A player inside the head should see the harbor, not the back of the figure.

The museum floors keep the island in the vault. The mount happens only at the window. If that mount pushes the crown over 400 draws or under 50 fps on an iPad-sized sample, the fallback is the sea disc plus a low shore, still Liberty Isle's colors. It is not a painted city and not the lighthouse in the concept study.

The walk camera still looks about 30 degrees down. The crown ceiling sits above that look, the way the Washington coffers had to move up to y ≈ 6.2. Columns stay off the camera line. Tone mapping stays bright (Washington used an exposure near 1.05). A crushed ambient light turns stone brown.

Screenshots for the build, when it happens, are iPad 1180×820: the torch hall at eye height, the iron ribs, the Ellis gallery, and the crown looking out and down.

## Assets and budget

Vendor CC0, bake to the same compact props as `assets/monuments/`, credit them in `docs/CREDITS.md`. Textures stay 512–1024. Reuse the Washington floor, stone, brass, chair, and bench where they fit. New hero props: the 1886 torch (openings in the flame, copper, no fire simulation) and a short run of iron ribs. Trunks and the ship model are instanced. One cloth, one rug, one chandelier.

Facts come from the National Park Service pages for the Statue of Liberty and Ellis Island. Check each sentence against those pages before the build. Do not paste a textbook or the Lazarus poem.

| Place | Draws | Frame rate |
| --- | ---: | --- |
| Outdoor island, this interior not loaded | ≤400 | ≥50 |
| Pedestal, iron gallery, Ellis room | ≤200 | ≥50 |
| Crown with the island mounted | ≤400 | ≥50 |

iPad first. The test follows `tests/washington.mjs`: enter at the door, read, miss once and see the 0-coin practice, clear, exit within a small radius of the outdoor door, and confirm the exterior is off the render list on the museum floors.

## Questions for John

These four change the build. The coins, the single set, and Bartholdi as the guide are already locked in the monuments plan.

1. **What do the crown windows show?**
   - A. The live island and sea, mounted the way the Washington deck shipped, with the statue mesh, the massif, and Rushmore hidden. Recommended. That is the view that passed review on the obelisk.
   - B. One baked panorama, then unload the island. This was the old monuments-plan rule. On Washington it read as a flat blue wall.
   - C. A painted New York skyline. The concept study looks like this, and that harbor is not on Liberty Isle.

2. **How is the visit split?**
   - A. One interior, five stops, and a short camera climb to the crown. One payout for the whole visit. Recommended. It matches the Washington hall plus elevator.
   - B. Two loads: the museum, then a fade, then the crown. The island is easier to keep hidden, and the climb is gone.
   - C. Crown only. The torch, the iron frame, and Ellis wait for another round.

3. **How should Ellis Island be told?** This card is not coded until you pick.
   - A. Keep the draft: some families were welcomed, some people were turned away, the statue did not choose, and the gallery is trunks and a ship. No names, no exam, no score for getting in. Recommended.
   - B. Softer. Ships passed the statue and people hoped for a new home. Leave out the people who were turned away.
   - C. A processing line with inspectors. That starts to feel like a test of who gets in, which this visit does not do.

4. **Who is Bartholdi, and where is the old torch?**
   - A. A KayKit rig recolored as a bearded sculptor in a frock coat, and the 1886 torch standing on the pedestal floor with windows in the flame. Recommended. Same pipeline that made Washington readable.
   - B. A new sculpted figure, built pose by pose. The first Washington figure built that way stayed blocky until the rig replaced it.
   - C. No person in the room. Plaques only. The monuments plan already names Bartholdi as this guide.

## Out of scope

- No game code, no new assets, and no merge in this branch.
- No second paying set, no retune of builder prices, old stations, or the pennant.
- No night-torch work beyond the rule already written.
- The Arch, Rushmore, the Gate, the Alamo, the camp, and the tall ship stay on their own rounds.
- The outdoor statue silhouette stays as it is on main.
