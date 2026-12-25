# Quest 3 Shooter: Design

Status: built and tested in a headset emulator. Not yet confirmed on a real Quest 3. Items marked **(my call)** were chosen by Claude and can be changed.

## Goal
A single-player VR shooter for personal use on a Quest 3, as photorealistic as the headset allows. Handling follows Tactical Assault VR, with more customization. Guns are the actual guns, not lookalikes.

## What is built
**Maps:** Training Range (steel from 10 m to one mile), Desert Compound (eliminate the commander, then reach the truck) and Industrial District (clear every hostile). Enemy positions and the commander's location change each run **(my call)**.

**Guns:** 31 real models: 9 rifles, 7 SMGs, 5 snipers and marksman rifles, a shotgun, a machine gun and 8 pistols. Any can take the sights and attachments that fit it: iron sights, micro red dot, EOTech, ACOG 4x, Vudu 1-6x, suppressor, foregrip, laser and light. Each also has a choice of bullets (FMJ, hollow point, armor piercing, subsonic, tracer, buckshot, slug, depending on the caliber) and magazine sizes, including drums.

**Default loadout**

| Spot | Item |
|---|---|
| Chest | HK416 with EOTech, suppressor, foregrip, laser and light |
| Right shoulder | M24 sniper rifle |
| Right hip | M1911 |
| Left hip | Knife |
| Left chest | 6 spare rifle magazines, 2 sniper magazines |
| Left belt | 3 spare pistol magazines |
| Right chest | Flashbang **(my call)** |
| Worn | Uniform, boots, combat helmet, level 4 plates, first aid pouch. About 75 lb with the guns |

**Controls:** grip grabs; the trigger of the hand holding the gun shoots; the support hand's trigger switches laser and light. Left stick moves, pressing it sprints. Right stick turns smoothly, and crouches, lies down or zooms.

**Reloading:** press A or X to drop the magazine, grab a new one from the chest or belt, push it in, rack the gun. A round in the chamber stays there. Magazines are limited in missions and endless on the range. A half-used one can go back in the pouch.

**Injuries:** the same rules for the player and every enemy (`body.js`). There is no health bar that refills. A bullet's weight and speed decide what it does, and where it lands decides the wound: head, neck, heart, lungs, belly, hip, spine, and each part of each arm and leg. Wounds bleed at their own rate, small ones clot, arteries do not. Blood loss brings tunnel vision, shaking, slowness, passing out and death. Bones break: a broken leg puts you on the ground, a broken arm cannot hold a rifle. A solid hit to the head always kills; only a graze along the edge is survivable **(my call)**.

**Armor:** soft vest, level 3 plates, level 4 plates, full armor, two helmets. Each stops real threats up to its rating and wears down. Plates cover only the plate area.

**First aid:** tap Y or B with an empty hand for a turning 3D view of your body, wounds and supplies. Hold it to treat, let go to pause, hold again to carry on. The other hand is free to shoot. Times: tourniquet 25 s, packing gauze 40 s (both from timed studies), chest seal 15 s, pressure bandage 20 s, splint 45 s, painkiller 5 s (estimates).

**Fitness and weight:** 5 ft 10 and 190 lb, the measured average of US Navy and Marine special operators. Unloaded: 100 m in 12 s, 2 miles in about 11 minutes. Weight slows you as measured on soldiers: 48 lb of gear makes a sprint take 29% longer. Around 200 lb, you can only walk. Pulse and breath affect aim.

**Recoil:** worked out from bullet weight, powder, speed, gun weight and muzzle device. Being shot staggers people instead of throwing them, because real bullets carry little push.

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
