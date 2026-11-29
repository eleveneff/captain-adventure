# Shared builder lessons (Captain Adventure + Princess Explorer)
## Process
- Never merge or publish without John's explicit approval. Draft PRs only.
- Screenshot at the player's eye height as well as from the aerial view. A lush aerial can hide a bare ground camera.
- Critically review every shot at full size against real reference photos (landmarks) before reporting.
- Keep a NEXT.md handoff updated as you go, so nothing is lost if work is interrupted.
- After a merge, verify Pages built at the merge sha and compare the live sha256 with a cache-busted curl.
- Heavy test or screenshot sweeps run one game at a time.
## Game rules
- Problem sets have at least 3 questions, with a teach-it plus a practice question (0 coins) after a miss.
- No coin inflation; a 3-in-a-row gate before a mini-game pays 20 total. Saves are preserved; new fields are optional.
- Controls: W forward, Z back, A left, S right, D unused, arrows work, plus the on-screen E button.
## Graphics
- Use a blue gradient sky dome or background outdoors. The beige horizon came from the renderer clear color.
- Characters and animals are rounded, natural and N64-style. No stray box primitives: they read as glitches.
- Carved monuments (Rushmore) must be relief-carved INTO the rock with the same texture and shadowed recesses, not stuck-on spheres or a pale panel.
- Landmark silhouettes must match the real thing (for example the Alamo's curved camel-back parapet, not a spire). Keep foreground props (palms) off facades and camera paths.
- Arched bridges: rise about 1/6 of span, a visible deck with thickness, rails and abutments. Raise the abutments for clearance rather than steepening the arch.
- Thin hero props (a swan boat) vanish behind banks. Give them a big silhouette and frame them from the side.
- Labels: in-character plaques on posts, never floating text blocking a landmark.
- Budget: ~380–400 outdoor draw calls via instancing; cut far trees first, never the hero, camera or gates.
- Interiors may differ from exterior scale (like the castle); dispose unused scenes when swapping worlds.
## From the American Beginnings RPG Tutor
- AI art drifts modern. Check period details (flags, steeples, skylines) and base historical faces on real portraits; otherwise use generic figures.
- Label legends as tradition; keep factual order straight on cards.
- New scattered geometry uses its own RNG stream, so adding a prop does not reshuffle the crowd or the field marks that already shipped.
- After each live stage, re-measure the budget baseline and fail the next stage if draws or triangles pass 120% of that baseline.
- Long tests run under nohup, one suite at a time, with the log kept. Do not start a second heavy run beside one that is still going.
## Visual quality loop and reference library
- Every round: gather 2–3 real reference photos for each hero object, render at eye height and from the aerial view, compare side by side, fix the biggest gap, re-render, and repeat until it reads right. Then report.
- Free assets (prefer CC0; vendor them into the repo, never hotlink; compress; credit them in CREDITS.md): Poly Haven (polyhaven.com) for sky images, textures and models; ambientCG (ambientcg.com) for granite, limestone, sand and water textures; Kenney (kenney.nl/assets) and Quaternius (quaternius.com) for low-poly boats, vehicles, nature and animals; Smithsonian Open Access 3D (3d.si.edu) for CC0 scans as shape references; NASA 3D Resources (science.nasa.gov/3d-resources) for rockets; three.js examples (threejs.org/examples) for water, sky and instancing techniques.
- Keep it tablet-friendly: textures 512–1024 px, low-poly, outdoor draw calls ≤400.
- Facts: the National Park Service (nps.gov) for monuments and parks, and the Library of Congress (loc.gov) for public-domain photos, maps and portraits (check each rights statement). NOAA (noaa.gov) for ocean and sea life.
- Sound (vendor and credit, keep files small, add a mute toggle): Kenney audio (CC0), Freesound (freesound.org, CC0 filter) and OpenGameArt (check each license).
- Performance: the three.js manual (threejs.org/manual) and Discover three.js (discoverthreejs.com). Use InstancedMesh, merged geometry, atlases, dispose(), renderer.info draw-call counts, and a capped pixel ratio on tablets.
## Round notes
- 2026-11-29: Gridiron's wider window still keeps helmets under the top field line. Skill pips need a light empty dot or they disappear on the card. A kick meter drawn on the side-view field has to sit next to the formation, with the camera on the line of scrimmage. The final card names the player's club and the visitor separately from whoever is on offense.
- 2026-11-29: The football big-update mockups are layout studies. The live Gridiron camera stays the side view. A wider window still has to keep every helmet under the top field line. Shrinking the sprites does not shrink the 48–72 px buttons. Football scoreboard points are not coins.
- 2026-11-28: Football sprites at the top of an 18-yard window get clipped by the header. Keep every helmet below the field's top line in the pick, run, and pass frames.
- 2026-11-28: A flat diamond reads as a diagram. Derby needs the batter large in the box, the pitcher facing the camera, and the ball growing as it comes in. Contact cuts to the outfield so the ball is in the air, not sitting on the plate. Football sprites have to be big inside an 18-yard window, with an arrow on the ball carrier, and the end-zone name fitted to the visible stripe or it clips to LADIATORS. Play cards belong in a bottom strip.
- 2026-11-28: Sports play. Draw the play cards after the formation or the linemen cover the names. A touchdown shot has to slide the camera to the goal line; left on the 30 it reads as midfield. The Gridiron subtitle needs its own band above the field, with a real comma in the pixel font. A missed math check must remember the prompt, not only the id, or the practice item can be the same question. The mini-game host is CaptainAdventure.mg. Original square-wave tones stay silent when Sound is off.
- 2026-11-28: Arcade club marks (mockups only). A parapet with no door reads as a second hat; give it rectangular steps and a dark doorway. A tricorn drawn as one filled polygon becomes a diamond, and long side points become arms; use a round crown, a wide brim, and short corners kept off the obelisk. A coonskin cap that touches the compass becomes a little animal; leave sky between them and ring the tail in black and cream. The 1926 Goddard rocket is an open pipe frame with the motor on top and does not read at badge size, so the mark uses the skinny 1930s pencil, cut from the same granite as Rushmore, with the face recessed into that stone. International orange on the 1984 HAER tower photo is vermilion (about 196, 75, 50), not gold. Goal posts need uprights above the crossbar. A picker footer painted at the bottom of a 640-tall board covers the second row of names.
- 2026-11-28: A bright turquoise shallows ring drawn across the beach reads as a stream. Keep that band offshore, lower it under the surface, and tint it toward the sea blue. Faceted boulders read as rubble; squashed spheres with a clear stair gap read as a rock. A perfect 3-question set on these shores pays 20 once, not 10 per question.
- 2026-11-28: The helm washout came from four things together: sky reflection on the water, a bright sun glint, whitecaps spread across whole crests, and fog that started nearby. Keep the swell fade wide or the slope of that fade draws a ring.
- 2026-11-28: From the helm the sea has to stay deep blue. A pale fog, a strong fresnel toward the sky color, and broad whitecaps turn the whole surface white. Foam belongs on a thin crest line near the camera and on the wake. The swell fade has to be wide or its slope draws a ring. Open-sea swells stay long, and the boat samples that same height. Island beaches slope into the water and wobble in plan; the dock heading stays straight so the pier still meets the sand. Do not merge Liberty's monuments, terrain, or the Rushmore carve into the static pack. Those meshes have to stay as they are on main when you stand next to them. Pack only repeated untextured props, and keep that distance switch well out at sea.
- 2026-11-28: Short waves on the big water mesh alias into white diagonal bands from the air. Keep the swells long, keep the normal map coarse, and hide the low cloud puffs when the camera is high. Repeated static props have to be merged or the outdoor view sits far above 400 draws.
- 2026-11-28: Rushmore is paused. The height-map round lost the faces and they read as rubble. Leave draft PR #13 open and do no more work on it until John says otherwise.
- 2026-11-28: The Golden Gate deck needs its own height, sampled from the ramp toe and eased up to the span. Side rails are real colliders, both mouths stay clear of posts and props, and the camera eases into a close view down the deck only while the Captain is on it.
- 2026-11-28: Rushmore still reads as four discs until the rim sits inside the cliff and the heads use the same granite albedo as the rock. A nose taller than the eye plane becomes a horn. The Alamo parapet reads as a dome when the camel-back is a smooth hump instead of a scrolled shoulder.
- 2026-11-28: Match the Alamo to a Library of Congress facade photo with stepped parapet blocks, not a smooth hump. Burying Rushmore's rim to hide the stair also crops the middle heads into half-moons, so the faces have to stay proud of the cliff.
- 2026-11-28: A second mesh wrapped around the Rushmore heads becomes a floating panel. Narrow ridge bumps become spikes. Talus spheres that intersect the cliff render as shards, so the scree has to sit in front of the slope.
- 2026-11-28: Grow the open ocean on the buoy ring, water plane, fog, camera far, and the overhead map camera. Leave island centers on the existing SEA_SPREAD so stations stay put.
