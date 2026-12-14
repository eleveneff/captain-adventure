# Changelog

## 8.2 — Cruis'n, Rushmore v5, Arch, and the Lewis & Clark toboggan (Dec 14, 2026)

- Turtle Cove keeps its beach: isle-statics-turtle is exempt from the triangle cull, and the keep radius reaches the lagoon ring. Home chunks come back when you leave.
- BlueFlame uses a 1×1×1 post, an asphalt ring with curbs, and an N64 rocket car. The rally cars are rounded, and the time pill sits in the corner.
- Mount Rushmore is the v5 carve (14,520 triangles, 4 draws). The rim feather did not close the egg gap, so the heads stay the v5 ovals. The Arch is light steel with sunk legs.
- The Lewis & Clark toboggan starts at the Arch. Three questions pay 20 once. A wrong lane only slows the sled.
- Home and Liberty render under 350k triangles and 400 draws. A shared sky environment is on at 0.30. Fog starts at 220–680 and the quality ladder can tighten it when the frame rate drops.

## 7.0 — Captain World Expansion + Blitz upgrade (Dec 7, 2026)

- World expansion: spread islands, speedway and ocean.
- Gridiron Blitz restyle: striped field, chunkier players, play previews.
- Shared team colors across Blitz and baseball.

## 6.0 — Arcade and Outlying Islands Mega Update

Gridiron Blitz, Home Run Derby, and Field Goal Kicker share eight invented clubs. Harbor Gulls stay home. Visitors are the Golden Gate Gladiators, Rushmore Rockets, Alamo Outlaws, Gateway Arch Explorers, Monument Minutemen, Liberty Torches, and Coastal Coconuts. The first play is Easy. A decent finish opens Normal, and a great Normal game opens Hard. Sessions stay short. Tickets stay 30, 30, and 10. The 3-in-a-row gate still pays 20 once. A miss shows a teach-it and a different practice question and pays nothing.

Parrot Palms, Sandy Sandbar, and Lighthouse Rock are walkable. Parrot Palms keeps its dock and adds lesson rings, paths, and parrots. The sandbar and Lighthouse Rock each get a short dock, a walk disk, and lesson rings. The sandbar has shells, tide pools, and a sandcastle. Lighthouse Rock uses rounded boulders, stairs, and a path to the door. Dolphin pod, blue whale, and treasure buoy stay boat-side cards. Progress is stored on `state.v52`. A perfect 3-question set pays 20 coins once. A set that needed practice pays 10 once. Tending the lamp is a 25-coin purchase with no refund.

Coins, prizes, fuel, and badges on older saves stay as they are. New sports fields and shore progress are optional.

## 5.1 — Liberty Isle

Liberty Isle is one mountain island beside Turtle Cove: a sand beach, a grass lowland, and a faceted rock peak, with one path network that follows the ground. The History Time-Tunnel is a stone arch cut into the mountainside, with a dark room, two lanterns, and a sign. The dock map is a low table with a contiguous United States silhouette, five colored regions, and Alaska and Hawaii insets. The Statue of Liberty, Gateway Arch, Golden Gate Bridge, Liberty Bell, Mount Rushmore, and the Alamo are built so each silhouette reads at a glance. A Stars and Stripes hangs from the top of the pole beside the dock. Turtle Cove is restored. Five stations: Map Puzzle Dock, History Time-Tunnel, Road Trip Rally, Landmark Builder, and Fifty-State Quiz Show. History questions, era rooms, landmark stories, and state facts come from `content/liberty-isle/history-pack.json`. The only event before 1500 is Columbus's 1492 voyage. Coins, stars, fuel prices, and older save fields are kept. Progress is stored on `state.v51`. Inside a time-tunnel room the camera stands a few steps behind Captain so the walls and plaques stay in view, and the History Time-Tunnel sign sits beside him where his hat does not cover it. The island footprint and mountain are about 28% larger, the five stations sit in their own clearings on one path network, and the monuments are spaced around the shore. The landmark bench shows the monument he just built on a pedestal beside him. A fact card skips an extra line that repeats the main fact, and the coin line says what he built. Palm shadows are not drawn on the seafloor. The compass names the nearest island the captain has not visited yet. State capitals and land borders were checked against the standard lists.

## 5.0 — Learn & Build

ISEE Lower Level practice, lair build gates, and the graphics pass. The lesson layer string remains in the page so older checks still find it.
