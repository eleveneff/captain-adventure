# Credits

## three.js

The kit modules import three r186 (`vendor/three/three.module.js` and `three.core.js`). three.js is MIT, copyright 2010–2026 Three.js Authors.

## Mount Rushmore photograph

The carved face on Liberty Isle uses a photograph of Mount Rushmore National Memorial.

- Source: National Park Service Image Gallery, via Wikimedia Commons, [File:Mount Rushmore.jpg](https://commons.wikimedia.org/wiki/File:Mount_Rushmore.jpg)
- Description: the four presidential heads, left to right George Washington, Thomas Jefferson, Theodore Roosevelt, and Abraham Lincoln
- License: public domain, PD-USGov. It is a work of the United States National Park Service, prepared by a federal employee as part of official duties (17 U.S.C. § 105). Wikimedia Commons also marks the file as free of known copyright restrictions.

The game crops that photograph to the four faces and uses its average color as the granite tint. The heads are a relief carved in the cliff, not a photo panel.

## Granite texture

The cliff rock and the Rushmore carving share one albedo.

- Source: ambientCG, [Granite 001 A](https://ambientcg.com/view?id=Granite001A), color map `Granite001A_1K-JPG_Color.jpg`
- File: `assets/textures/granite-001a.jpg` (1024 px, JPEG)
- License: CC0 1.0. ambientCG releases its materials as CC0.

## Ocean foam

Shoreline rings sample a CC0 foam strip so the lace is a photographed texture, not only painted dots.

- Source: ambientCG, [Foam 001](https://ambientcg.com/view?id=Foam001), opacity map `Foam001_1K-JPG_Opacity.jpg`
- File: `assets/textures/foam-001-opacity.jpg` (512×128, JPEG)
- License: CC0 1.0.

## Limestone texture

The Alamo facade uses one albedo, tinted to the chapel's cream limestone.

- Source: ambientCG, [Plaster 001](https://ambientcg.com/view?id=Plaster001), color map `Plaster001_1K-JPG_Color.jpg`
- File: `assets/textures/limestone-plaster001.jpg` (1024 px, JPEG)
- License: CC0 1.0.

## Sound cues

Short cues in `assets/sfx/` are CC0 from Kenney Interface Sounds (kenney.nl). Each file is under 30 KB.

| File | Used for |
| --- | --- |
| `right.ogg` | a right answer |
| `wrong.ogg` | a miss |
| `coin.ogg` | coins earned |
| `hit.ogg` | a hit in a sport |
| `door.ogg` | a door or a mini-game opening |

## Baseball park

The 3-inning game and the derby share an original painted park: mowed grass stripes, a dirt diamond, chalk, and a pooled crowd. No league mark and no downloaded stadium model. Spectator colors are painted in the game.

Reference photos used to check the diamond, the stripes, and the chalk. They are not drawn in the game.

- A public-domain view of a baseball park: Library of Congress, Detroit Publishing Company, about 1905, saved at `docs/refs/ballpark-1905.jpg` from [loc.gov/item/2001704304](https://www.loc.gov/item/2001704304/). No known restrictions. The dirt diamond, chalk lines, and grass outfield in the game follow that layout.
- A public-domain view from the stands: Bain News Service, Polo Grounds, New York, 1913. Library of Congress, George Grantham Bain Collection, LC-DIG-ggbain-13792. Saved at `docs/refs/polo-grounds-1913.jpg` from [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Polo_Grounds_1913.jpg) (public domain). It shows tiered stands ringing the field, a curved outfield wall, and a grass field with dirt and chalk. Modern telecast stills are copyrighted, so this photo is the broadcast-angle check. It is not drawn in the game.
- Grass and dirt color notes follow ambientCG's CC0 grass and ground materials ([Grass 004](https://ambientcg.com/view?id=Grass004), [Ground 037](https://ambientcg.com/view?id=Ground037)). Those files are not shipped; the field is painted so the tablet stays on one canvas blit for the crowd.

## Sports tones

Gridiron Blitz, Home Run Derby, and Field Goal Kicker play short original square-wave and triangle tones from the Web Audio oscillator. No commercial soundtrack and no downloaded sample pack. They stay silent when Sound is off.

## Washington Monument interior

Round 1 dresses the archive with CC0 maps. The light and the dark corners are painted into a copy of the wood color at runtime, so the hall does not need a second lightmap mesh.

- Wood floor: Poly Haven, [wood floor worn](https://polyhaven.com/a/wood_floor_worn), 1K JPEG color and roughness. Files: `assets/textures/wood-floor-worn-diff.jpg`, `assets/textures/wood-floor-worn-rough.jpg`. License: CC0.
- Stone tiles: Poly Haven, [stone tiles](https://polyhaven.com/a/stone_tiles), 1K JPEG color. File: `assets/textures/stone-tiles-diff.jpg`. License: CC0. Tinted warm in the material.
- Brushed metal, used as brass with a gold tint: ambientCG, [Metal 009](https://ambientcg.com/view?id=Metal009), 1K JPEG color and roughness. Files: `assets/textures/metal-009-color.jpg`, `assets/textures/metal-009-rough.jpg`. License: CC0.
- George Washington's guide starts from Kenney's Animated Characters Protagonists, the large rig, [kenney.nl/assets/animated-characters-protagonists](https://kenney.nl/assets/animated-characters-protagonists). License: CC0. The rig is vendored as `assets/characters/kenney-character-large.glb`. A posed, recolored mesh is `assets/characters/kenney-washington.bin`: navy coat, buff breeches, brown boots, and skin. The tricorn brim, cockade, curls, cravat, tails, and buttons are dressed on that body. The older KayKit bake remains in `assets/monuments/washington.bin` for the Liberty hall.
- Chair: Poly Haven, [painted wooden chair 01](https://polyhaven.com/a/painted_wooden_chair_01), 1K, baked to `assets/monuments/chair.bin`. License: CC0.
- Bench: Poly Haven, [painted wooden bench](https://polyhaven.com/a/painted_wooden_bench), 1K, baked to `assets/monuments/bench.bin`. License: CC0.
- Plants: Poly Haven, [potted plant 04](https://polyhaven.com/a/potted_plant_04), 1K, baked to `assets/monuments/plant.bin`. License: CC0.
- Chandelier: Poly Haven, [Chandelier 01](https://polyhaven.com/a/Chandelier_01), 1K, baked to `assets/monuments/chandelier.bin`. License: CC0.

## Statue of Liberty interior

The pedestal uses the repo's granite and limestone plaster, the Washington wood floor, and the same KayKit Adventurers rig. Bartholdi is that baked Idle clip, recolored to a dark 1880s coat, a cream cravat, and brown hair, with a beard on the jaw. The hall reuses the Washington chandelier bake as room lighting, not as an exhibit. The Ellis steamer and the two steamer trunks are built for this visit. The Poly Haven pinnace and vintage suitcase stay in `assets/monuments/` and are not shown here: a pinnace is a sailing ship's boat, and that suitcase is a later hard case. The date check is `docs/accuracy-statue-of-liberty.md`.

- Bench: Poly Haven, [painted wooden bench](https://polyhaven.com/a/painted_wooden_bench), CC0, the same bake as the Washington hall. It is museum seating, not luggage.

## Gateway Arch window

The observation window is an original painting made in the game, 1024 px wide, of the West in 1804–1806: the Mississippi and Missouri meeting, prairie, bluffs, forest, a bison herd, and a keelboat. It is not a photograph and not a snapshot of Liberty Isle. The date check is `docs/accuracy-gateway-arch.md`.

- Floor granite: ambientCG, [Granite 001 A](https://ambientcg.com/view?id=Granite001A), the same CC0 file as the cliff, `assets/textures/granite-001a.jpg`.
- Sacagawea starts from Kenney's Animated Characters Protagonists, the feminine rig, [kenney.nl/assets/animated-characters-protagonists](https://kenney.nl/assets/animated-characters-protagonists). License: CC0. The rig is `assets/characters/kenney-character-feminine.glb`. The posed hide dress, skin, and moccasins are `assets/characters/kenney-sacagawea.bin`. Braids, fringe, beads, and the face are dressed on that body. She is a Shoshone interpreter, with no war bonnet. The date check is `docs/accuracy-gateway-arch.md`.

## Reference photos

Saved under `docs/refs/` for silhouette checks. They are not drawn in the game.

- Mount Rushmore, wide view and Washington profile: National Park Service, [nps.gov/moru](https://www.nps.gov/moru/index.htm). U.S. government work, public domain.
- The Alamo facade: Library of Congress Prints and Photographs, Carol M. Highsmith, file `highsm/12200/12284r.jpg` ([tile.loc.gov](https://tile.loc.gov/storage-services/service/pnp/highsm/12200/12284r.jpg)). Highsmith's photographs in this archive have no known restrictions. That photo's stepped camel-back parapet is the silhouette the model follows.

## Mount Rushmore exterior scan

- Exterior mountain and presidential carving: `"Mt Rushmore"` by **matousekfoto**, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Sources: [Sketchfab](https://skfb.ly/6ZnMI) and [Zenodo mirror](https://zenodo.org/records/10357836). File: `assets/monuments/rushmore-hill.glb`. Modified from the original scan: rotated to +Z facing, normalized, edges feathered/tucked to eliminate slab seams, crevice AO and cool-warm granite vertex colors baked, decimated, quantized (`KHR_mesh_quantization`), and meshopt-compressed (`EXT_meshopt_compression`) for Captain Adventure.
