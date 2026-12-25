# Quest 3 Shooter: Version 1 Design

Status: waiting for approval. Items marked **(my call)** were chosen by Claude and can be changed.

## Goal
A realistic-handling single-player VR shooter for personal use on a Quest 3. One excellent, replayable mission comes before any extra content. Handling references: Tactical Assault VR and AIM XR. Stylized graphics are fine, but not blocky, and each gun must be recognizable.

## Version 1
**Mission:** fight through a compound, eliminate the marked target, and escape. Many armed guards stand in the way. Guard positions, patrols and the target's location change each run **(my call)**.

**Loadout**

| Spot | Item |
|---|---|
| Chest | AR-15 style rifle with safe / semi / auto |
| Left chest pouches | Rifle magazines, unlimited |
| Belt pouches | Pistol magazines, unlimited |
| Hip | 9mm 2011-style pistol **(my call: suits lights, red dots and silencers)** |
| Chest sheath | Knife |
| Back | Bolt-action sniper rifle **(my call)** |

**Reloading:** press a button to drop the magazine, grab a new one from its pouch, insert it, then rack the gun. A round already in the chamber stays there.

**Attachments:** rifle scopes, silencer, foregrip, laser and light; pistol red dot, silencer, laser and light. Chosen at a loadout bench before the mission.

**Damage:** an unprotected headshot kills with any caliber, for guards and the player. Caliber affects armor, range, drop, recoil and noise.

**Sound:** each shot has a hearing distance based on caliber and silencer. Guards who hear it investigate or raise the alarm. The knife is almost silent.

**Movement:** walk physically or use the left stick. Right stick turns. Slopes and stairs work in the map. Crouching and lying down are physical.

**Sniping:** working scope, bullet drop, adjustable distance, and shots out to one mile.

## Build order
1. Speed test on the real headset. Done when it reports SMOOTH; otherwise move to Godot.
2. AR-15 and a small range: handling, reloading, fire modes, magazines.
3. Pistol, knife, holsters and attachments.
4. Guards: sight, hearing, cover, shooting, damage.
5. The compound mission, start to finish.
6. Sniper rifle and a long-range approach to the same mission.

## Later, not in version 1
More guns (AK-47, SCAR, Uzi, .22 pistol), door breacher, explosives, heavy weapons, long sniper missions, AI teammates, room scanning (including real slopes and stairs), friends, vehicles.

## Approaches considered
- **WebXR (chosen):** opens from a link and updates by refreshing. Lower performance ceiling.
- **Godot app:** higher ceiling, but needs developer mode, a PC and an install for every update. This is the fallback.

## Limits
- Free tools and free-licensed models only. Every model's license is recorded.
- Target: steady 72 frames per second on Quest 3.
- No accounts and no data collection.
