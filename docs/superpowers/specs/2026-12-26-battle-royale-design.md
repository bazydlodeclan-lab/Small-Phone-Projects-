# Battle Royale and the Island (version 20)

**Goal:** a Battle Royale against bots: 20 people drop onto an island, find guns, stay out of the gas, last one alive wins.

**Map (`island.js`):** about 330 m across with sea on every side (`isle: true`). Seven flat places to search (village, harbour, farm, quarry, army camp, fishing huts, radio hill) with hills, 760 pines and loose cover in between. Its daylight file is made in 1 m steps around buildings only.

**Match (`royale.js`, `Royale`, used as `game.match` with `free: true`):**
- You start under a round parachute 105 m up with a pistol, two magazines, a light helmet and first aid. Down at 5.6 m/s, up to 9 m/s sideways. The wind keeps you off roofs and away from the sea. Bots leave you alone until you land.
- 50 guns lie around, most of them indoors, each with spare magazines. 22 boxes with a green light hold armor, a grenade, magazines and first aid. Each works once.
- The menu cannot give you a rifle during a match.
- Gas: five stages, about six and a half minutes in all. In the gas air runs out in about 25 seconds, for bots too.
- Bots all fight each other. They leave the gas first, then go toward shots, then search the next place. They look around less in the first minutes, so there is time to find a gun.
- Wrist board and phone corner: how many are left, time until the gas moves, a small map with both circles and an arrow for you.

**Cost:** small things further than about 110 times their size are not drawn here, and only the nearest 44 pines are full models.

**Also:** the Island can be picked in Custom Battle. Picking up a pump shotgun no longer fails.

**Not in it:** other real players (the game has no online play), vehicles, air drops.
