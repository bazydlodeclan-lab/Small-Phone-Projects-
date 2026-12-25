# Quest 3 Shooter: Design

Status: built and tested in a headset emulator. Not yet confirmed on a real Quest 3. Items marked **(my call)** were chosen by Claude and can be changed.

## Goal
A single-player VR shooter for personal use on a Quest 3, as photorealistic as the headset allows. Handling follows Tactical Assault VR, with more customization. Guns are the actual guns, not lookalikes.

## What is built
**Maps:** Training Range (steel from 10 m to one mile), Desert Compound (eliminate the commander, then reach the truck) and Industrial District (clear every hostile). Enemy positions and the commander's location change each run **(my call)**.

**Guns:** 30 real models: 9 rifles, 7 SMGs, 5 snipers and marksman rifles, a shotgun, a machine gun and 7 pistols. Any can take the sights and attachments that fit it: iron sights, micro red dot, EOTech, ACOG 4x, Vudu 1-6x, suppressor, foregrip, laser and light.

**Default loadout**

| Spot | Item |
|---|---|
| Chest | HK416 with EOTech, suppressor, foregrip, laser and light |
| Right shoulder | M24 sniper rifle |
| Right hip | M1911 |
| Left hip | Knife |
| Left chest | Rifle magazines, unlimited |
| Left belt | Pistol magazines, unlimited |
| Right chest | Flashbang **(my call)** |

**Controls:** grip grabs; the trigger of the hand holding the gun shoots; the support hand's trigger switches laser and light. Left stick moves, pressing it sprints. Right stick turns smoothly, and crouches, lies down or zooms.

**Reloading:** press A or X to drop the magazine, grab a new one from the chest or belt, push it in, rack the gun. A round in the chamber stays there.

**Damage:** a headshot kills an enemy with any caliber. Caliber affects damage, range, drop, recoil and noise. The player's health recovers after five seconds without being hit **(my call)**.

**Sound:** each shot has a hearing distance based on caliber and suppressor. The knife is almost silent.

**Enemies:** patrol, guard, investigate noise, take cover, aim and fire real bullets. Their aim starts poor and improves the longer they can see you **(my call)**.

## Not built
- Friends, AI teammates, vehicles, room scanning, door breacher, heavy and explosive weapons.
- Upstairs floors cannot be reached; only rooftop guards are up there.

## Approaches considered
- **WebXR (chosen):** opens from a link and updates by refreshing. Lower performance ceiling.
- **Godot app:** higher ceiling, but needs developer mode, a PC and an install for every update. This is the fallback.

## Limits
- Free tools and free-licensed models only. Every model is credited in `quest-shooter/game/credits.html`.
- Target: steady 72 frames per second on Quest 3. The Settings page in the game shows the real number.
- No accounts and no data collection. Settings and loadout stay in the headset's browser.
