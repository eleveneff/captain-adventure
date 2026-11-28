# Credits

## Mount Rushmore photograph

The carved face on Liberty Isle uses a photograph of Mount Rushmore National Memorial.

- Source: National Park Service Image Gallery, via Wikimedia Commons, [File:Mount Rushmore.jpg](https://commons.wikimedia.org/wiki/File:Mount_Rushmore.jpg)
- Description: the four presidential heads, left to right George Washington, Thomas Jefferson, Theodore Roosevelt, and Abraham Lincoln
- License: public domain, PD-USGov. It is a work of the United States National Park Service, prepared by a federal employee as part of official duties (17 U.S.C. § 105). Wikimedia Commons also marks the file as free of known copyright restrictions.

The game crops that photograph to the four faces and uses its average color as the granite tint. The heads are a relief carved in the cliff, not a photo panel.

## Granite texture

The cliff rock uses the granite color. The Rushmore relief uses that color's roughness, with the face shading taken from the public-domain photograph.

- Source: ambientCG, [Granite 001 A](https://ambientcg.com/view?id=Granite001A), color map `Granite001A_1K-JPG_Color.jpg` and roughness map `Granite001A_1K-JPG_Roughness.jpg`
- Files: `assets/textures/granite-001a.jpg` and `assets/textures/granite-001a-roughness.jpg` (1024 px, JPEG)
- License: CC0 1.0. ambientCG releases its materials as CC0.

The relief's height, cavity, normal, and silhouette are generated in the repo from the National Park Service photograph above. They are not a second downloaded texture. Files: `assets/textures/rushmore-height.png`, `rushmore-cavity.png`, `rushmore-normal.png`, and `rushmore-mask.png`.

## Limestone texture

The Alamo facade uses one albedo, tinted to the chapel's cream limestone.

- Source: ambientCG, [Plaster 001](https://ambientcg.com/view?id=Plaster001), color map `Plaster001_1K-JPG_Color.jpg`
- File: `assets/textures/limestone-plaster001.jpg` (1024 px, JPEG)
- License: CC0 1.0.

## Reference photos

Saved under `docs/refs/` for silhouette checks. They are not drawn in the game.

- Mount Rushmore, wide view and Washington profile: National Park Service, [nps.gov/moru](https://www.nps.gov/moru/index.htm). U.S. government work, public domain.
- The Alamo facade: Library of Congress Prints and Photographs, Carol M. Highsmith, file `highsm/12200/12284r.jpg` ([tile.loc.gov](https://tile.loc.gov/storage-services/service/pnp/highsm/12200/12284r.jpg)). Highsmith's photographs in this archive have no known restrictions. That photo's stepped camel-back parapet is the silhouette the model follows.
