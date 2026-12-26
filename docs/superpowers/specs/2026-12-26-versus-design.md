# Versus (version 19)

**Goal:** short fights between two even teams: Team Deathmatch, and 1v1, 2v2 and 3v3 rounds in a small sand arena. The other players are bots; the game has no online play.

**What you play**
- 1v1, 2v2, 3v3: rounds. When you are out you watch from the bank until the round ends. First to 3, 5 or 7 rounds. A round lasts 2 minutes at most; nobody scores if time runs out.
- Team Deathmatch: 5 against 5. You come back after 4.5 seconds, away from the enemy. First to 15, 25 or 40 kills, or most kills after 10 minutes.
- Easy, Normal or Hard bots, day or night, eight maps. Blue arm bands are your team, red bands the enemy.
- Everybody starts frozen for a few seconds while the count runs.

**How it is made**
- `game/bowl.js`: the arena. One half is written down; the other half is the same turned around, so both ends are fair.
- `game/versus.js` `Match`: teams, rounds, coming back, score. Bots marked `rover` hunt instead of guarding a place, and both sides see, hear and shoot equally well.
- Settings page in `ui.js`; choices are kept on the device.

**Approaches looked at:** real online play (needs a paid server and moderation), or bots (picked).
