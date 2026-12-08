# Missouri canoe vs Run the Rapids

Written before the port. Captain's ride is the Gateway Arch Missouri canoe in `arch-interior.js` (shipped in PR #29). The RPG ride is Run the Rapids in `eleveneff/american-beginnings-rpg` `world/minigames/canoe.js` v3.15.0, on kit v1 (`KIT_VERSION` in `lib.js`).

| | Captain, Missouri | RPG, Run the Rapids |
| --- | --- | --- |
| Feel | The boat eases toward a target speed. A rock shoves it sideways and cuts speed to about 0.4. There is no hit-stop, no screen shake, and no input buffer. | Shared `feel.js`: 0.12 s input buffer, 0.15 s coyote, 3-frame hit-stop, 0.09 s shake. A scrape shakes. An eddy marks a short coyote window. |
| Speed | Cruise is 22.5 along the river. The marked rapids (u 160–200) multiply that by 1.18. Backing up is the same cruise in reverse. | Scroll speed is 7.5 / 8.5 / 9.4 by tier. Rapids add 30%. Ducking multiplies by 0.7. A portage multiplies by 0.55. An eddy restores a bark heart. It does not add speed. |
| Obstacles | Twelve rocks and logs on fixed spots. A hit shoves and slows. A journal page and a feather are pickups and pay 0. No eddy, no portage, no safe lane. | The world scrolls. Rocks and logs are bad. Rapids are rows of rocks with one dark-V gap. Eddies sit on the side as a calm pickup. The Lachine falls are a portage: E carries the canoe along the bank, and missing it costs a pack and bark. |
| Telegraphs | None. Rocks are visible but not called. | An archer on the bank draws (about 0.7–1.2 s by tier). A red ring tracks the canoe, then locks. Arrows fly. E ducks. A hit costs a fur pack, never a person. Arrows stay stuck in the bark or a pack. No gore. |
| Camera | Chase on the river path: 9 back, 4.5 up, look 20 ahead, eased. No roll and no field-of-view kick. | `chaseCam`: about 7.4 back and 3.8 up, look 12 ahead, field of view opens with speed. No camera roll. |
| HUD | Forward, back, left, right buttons at 148×128, plus Leave. Questions use the big card. No cargo, tier, or duck control. | A status line of packs, bark, and percent. The E label switches between Duck and Portage. Short banners for rapids, eddies, and volleys. |
| Audio | The canoe itself is quiet. The river texture scrolls. | `sfx.js` beeps: paddle, warn, thunk, splash, whoosh, click. Mute follows the RPG bus. |
| iPad controls | W forward, Z back, A left, S right, arrows the same, D unused. E is the dock and the questions, not a duck. Keys clear when the canoe closes, and the shared input reset watches the page, but the canoe map is not cleared on blur by name. | A/S or arrows steer. E ducks or portages. `clearHeld()` drops keys, the stick, and the look drag on blur, pagehide, and visibility hidden. |
| End card | The third question pays 20 once if every first try was right, 10 once if practice was needed, and 0 on a replay. The card is "Lesson complete." It does not recap misses, and it does not say the boats were never shot at. | Win or lose card. The top miss notes (arrow, rock, falls) or "Clean run." The fact is the Lachine portage and the Beaver Wars, and it says the game squeezes later raids into one trip. Pay is the RPG's own stars, not Captain's coins. |
| Graphics | One birch hull, a blue-coat paddler, a scrolling painted river, bank bluffs, foam strips in the rapids, rocks, logs, reeds, and trees. Sacagawea stays in the lobby. The canoe scene was about 18 draws. | A scrolling channel, foam that fades in with the rapids, a wake, birch hull, two paddlers, fur packs, and rounded-but-blocky archers with a bow and a ❗. Red rings and a dotted arrow arc. |

What stays Captain's: the river path, the 22.5 cruise, the 9 / 4.5 / 20 camera, the birch canoe, the paddler, Sacagawea, the three-question set, and the 20 / 10 / 0 coins.

What comes across on the shared kit, without a second copy of the algorithms: the runner's steer and hit test, the feel timers, the beep names, and `clearHeld`. The canoe then adds eddies as safe lanes with a short speed boost, a short portage, telegraphed volleys, duck, tiers that pay 0, a time cost on a missed river question, and a recap that tells the Missouri story.

Three small extras, chosen because each is a few lines on meshes that already exist:

1. The camera rolls a little with the turn. The RPG chase camera slides sideways and never rolls.
2. A clean eddy streak on the HUD. It pays 0 coins. The RPG eddy only restores bark.
3. A few spray puffs at the bow in the rapids. Captain's foam is a still strip. The RPG fades a foam texture. The spray moves with the hull.
