# Quest 3 Shooter: Design

Status: Version 11. Earlier versions ran on the real Quest 3; Versions 7 to 11 are tested in a headset emulator, and the phone version in a phone-sized browser. Items marked **(my call)** were chosen by Claude and can be changed.

## Goal
A single-player VR shooter for personal use on a Quest 3, as photorealistic as the headset allows. Handling follows Tactical Assault VR, with more customization. Guns are the actual guns, not lookalikes.

## What is built
**Maps:** Training Range (steel from 10 m to one mile), Desert Compound (eliminate the commander, then reach the truck) and Industrial District (clear every hostile). Enemy positions and the commander's location change each run **(my call)**.

**Beach Landing:** come ashore, blow up three ammo stockpiles behind the dunes with the three charges you are given, then get back to the boat **(my call)**.

**Breach:** a 28 x 20 m office block with 10 rooms and 17 doors (`game/building.js`, `game/doors.js`). Pull a door by its handle, kick it by pressing the left stick, shoot the lock, or stick a charge on it. Some doors are locked, and which ones changes each run. Free two hostages by grabbing the tie on their wrists and clear the building. If a hostage dies the mission is lost **(my call)**.

**Hold Out:** endless waves at the compound gate, each bigger than the last. From wave 3 some come from behind. An ammo box restocks you once after every wave. The best wave is remembered in the headset.

**Night Raid:** the compound after dark. Steal a laptop upstairs in the big house and get back to where you started **(my call)**. Moonlight, stars and 16 lamps (`game/night.js`). Lamps can be shot out. Two generators and a light tower feed them: grip switches one off, bullets or a blast wreck it. Two guards walk over to restart a generator that was only switched off.

**The Estate:** a two-floor mansion behind a wall (`game/estate.js`). Kill the boss, who is in a different room each run with two bodyguards, then reach the car **(my call)**.

**Overwatch:** a mountain valley (`game/valley.js`). Kill the arms dealer from a ridge almost 300 m away while he walks between six spots, then reach the pickup truck. A suppressed shot does not give you away; a loud one brings the whole camp up the hill **(my call)**.

**Day or night:** two buttons on the mission page. At night every map has working lamps.

**Starts:** guards are never placed where they can already see you.

**Night vision:** grip at your forehead flips the goggles down. Two green tubes see 40° wide, four white tubes 97°, like the real ones. They need a helmet. While they are down, the weapon light and laser are infrared, so guards do not see them.

**Guns:** 37 real models: 9 rifles, 7 SMGs, 5 snipers and marksman rifles, 5 shotguns (Benelli M4, SPAS-12, Saiga-12, Remington 870, Mossberg 590), a machine gun, 8 pistols, a six-shot grenade launcher and an RPG-7. Any can take the sights and attachments that fit it: iron sights, micro red dot, EOTech, ACOG 4x, Vudu 1-6x, suppressor, foregrip, laser and light. Each also has a choice of bullets (FMJ, hollow point, armor piercing, subsonic, tracer, buckshot, slug, depending on the caliber) and magazine sizes, including drums.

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

**Controls:** grip grabs; the trigger of the hand holding the gun shoots; the support hand's trigger switches laser and light. Left stick moves, pressing it sprints. Right stick turns smoothly and zooms scopes. Crouching and lying down happen with your real body. The three-line button on the left controller opens the menu, with A or X on an empty hand as a backup.

**Reloading:** press A or X to drop the magazine, grab a new one from the chest or belt, push it in, rack the gun. A round in the chamber stays there. Magazines are limited in missions and endless on the range. A half-used one can go back in the pouch.

**Injuries:** the same rules for the player and every enemy (`body.js`). There is no health bar that refills. A bullet's weight and speed decide what it does, and where it lands decides the wound: head, neck, heart, lungs, belly, hip, spine, and each part of each arm and leg. Wounds bleed at their own rate, small ones clot, arteries do not. Blood loss brings tunnel vision, shaking, slowness, passing out and death. Bones break: a broken leg puts you on the ground, a broken arm cannot hold a rifle. A head hit kills only when the bullet's path goes through the brain or its stem; ears, jaw, face and scalp are separate wounds. A bullet that skims the edge of any body part makes a small cut and flies on. Rifle bullets can pass through one person and hit the next. A cut neck artery drops someone in about 14 seconds unless it is pressed on. Hard landings hurt or break legs.

**Armor:** soft vest, level 3 plates, level 4 plates, full armor, two helmets. Each stops real threats up to its rating and wears down. Plates cover only the plate area.

**First aid:** tap Y or B with an empty hand for a turning 3D view of your body, wounds and supplies. Hold it to treat, let go to pause, hold again to carry on. The other hand is free to shoot. Times: tourniquet 25 s, packing gauze 40 s (both from timed studies), chest seal 15 s, pressure bandage 20 s, splint 45 s, painkiller 5 s (estimates).

**Fitness and weight:** 5 ft 10 and 190 lb, the measured average of US Navy and Marine special operators. Unloaded: 100 m in 12 s, 2 miles in about 11 minutes. Weight slows you as measured on soldiers: 48 lb of gear makes a sprint take 29% longer. Around 200 lb, you can only walk. Pulse and breath affect aim.

**Recoil:** worked out from bullet weight, powder, speed, gun weight and muzzle device. Every shot is three pushes: the bullet leaving, the slide or bolt hitting its stop, and it slamming shut, which dips the gun. A shouldered gun turns around the shoulder, a pistol around the wrists, with a little twist, and settles like a spring. Being shot staggers people instead of throwing them, because real bullets carry little push. Full auto climbs and drifts until you pull it down.

**Big and small calibers:** a .50 to the torso kills through any armor. Otherwise a plate that holds saves you, however many hits it takes, until it breaks. One hit beside the plate can end it. The brain is lethal for every caliber.

**Dropped guns:** any gun on the ground can be picked up. Let go at the chest or shoulder and it is slung there, and the gun that was there falls. Bodies carry spare magazines for their own gun. Your own guns are on slings and return to your body **(my call)**.

**Lying down:** the back gun, pouches and pistol move to where a lying person can reach them, and the next magazines lie on the ground at your left.

**Being seen:** enemies must notice you: distance, movement, stance, light and the ghillie suit count. A silenced shot from far away tells them only that they are under fire, and they search in the wrong direction. At night the light falling on you counts: in moonlight a guard 25 m away needs about 4 seconds instead of 1. A white weapon light gives you away at once.

**Knife:** the trigger attacks and the hand moves by itself. Someone unaware, from behind: a neck stab with your free hand over the mouth. Otherwise blade forward slashes, blade down stabs (B or Y turns it), and pushing forward or a longer reach also stabs. It hits the body part nearest to where the hand points. Plates and helmets stop it, a soft vest stops a slash. Real swings with your hand work too.

**Sound:** each shot has a hearing distance based on caliber and suppressor. The knife is almost silent.

**Enemies:** patrol, guard, investigate noise and bodies, aim and fire real bullets. They duck when rounds snap past, pop up and down behind cover, reload, fire at where you hid, hold fire when a teammate is in the way, send one man around the side, throw grenades at someone who stays hidden and run from yours. Smoke blocks their view. Their aim starts poor and improves the longer they can see you **(my call)**.

**Range:** a wall of every weapon by type (point, squeeze, it flies to your hand), clay pigeons, pop-up, drop and side-to-side targets, plate rack, bottles, cans, gas tanks and practice soldiers.

**Teammates:** none to three, picked on the Missions page (`game/mates.js`). They use the same body, aim and wounds as the guards, with silenced rifles and blue armbands. Press the right stick: wait or follow. Hold it and point: they go there. They hold fire until shooting starts **(my call)**, and one of them treats you or another teammate. Their bullets cannot hit you or a hostage **(my call)**.

**Wind:** `game/wind.js`. Drag pulls a bullet toward the speed of the air, so drift matches real tables. Flags stand on the range, valley, compound and beach. Scoped guns show a wind meter on the wrist. A teammate close to you reads distance and wind while you aim.

**Jams:** about one shot in 2,000 goes wrong: a bad round or a stuck shell. Worse with .22, big magazines, or a pistol in one hand. Pulling the bolt clears it. The Settings page has Never, Like real life and Often.

**Shoot House:** `game/course.js`. The office building with 12 armed and 5 unarmed paper targets in new spots every run. Bullets go through paper. The clock starts at the first door or shot and stops when every armed target has two hits. Scoring follows IDPA: time, plus one second per point dropped, plus five per bullet in an unarmed one. The best total is kept on the device. No teammates here, so times compare **(my call)**.

**Stairs:** the plaster building's flights are narrower than a walking square, so `world.js` lists each flight as a line and joins the squares at both ends. Guards and teammates follow that line.

**Explosives:** frag, smoke, flash, breaching charge. Blast uses the measured pressure curve for the amount of explosive.

**Bipods and rests:** the legs fold out near a surface, the gun turns around that point, and kick and sway drop.

**Tutorial:** 42 steps in the headset. Any step or whole section can be skipped.

**Light:** sky light is worked out ahead of time per map (`game/light.js`, `assets/light/`), so rooms are dark and your eyes adjust. It has to be redone when buildings or big objects move.

**Phone:** the same game with touch controls (`game/phone.js`). The left thumb moves, the right thumb looks, and buttons do the rest. The buttons drive the same two hands as the headset, so reloading, bolts, doors and first aid follow the same rules. An orange button appears when something is in reach. Crouch and lie down are buttons here, since a phone cannot see you do it. The tutorial is headset only **(my call)**.

**Install:** Add to Home Screen from the same link (`manifest.webmanifest`, `sw.js`). Files are kept on the phone, so missions already played also work without internet. Change the number in `sw.js` with every version.
- **Hijacked Ship (version 13):** `game/ship.js` holds the whole ship. The hull, decks, rails and crane are built in code; the crew tower uses the same builder as the other buildings. The water sits 5.5 m below the deck and `sea.js` draws an open sea with crossing swells. Handrails now also block the walking grid, in every building. If a mission's files fail to load, `start()` goes back to the last mission and says so.
- **Custom Battle (version 14):** you pick the map, 5 to 25 enemies, who they are, day or night and teammates. The choices are kept in `BATTLE` in `game/data.js`; about 40% of the enemies wait inside buildings.
- **Speed (version 14):** `game/lod.js` draws only the copies of an object you can see, and uses a simpler shape (at most 1.5 cm off) from 14 m away.
- **Bomb Threat (version 15):** four rooms in the Industrial District, one with a bomb that beeps. Pull its three detonators within 8 minutes. A grenade next to it sets it off.
- **Reloading guards (version 15):** `split()` in `game/enemies.js` separates the magazine from each guard's gun model. Empty magazines are dropped, part-full ones go back to the pouch. Racking a loaded gun throws out the whole round.
- **Subway Escort (version 16):** `game/metro.js` holds a station on three levels (tracks and platforms, ticket hall, street) with a stopped train. Free the witness on the train and walk them up to your car. They follow, wait or go where you point, like a teammate, and gunmen shoot at them too. Floors you can only see through a stairwell are left out of the picture (`hide` in the map).
- **Sniper Duel (version 17):** the empty valley, you and one enemy sniper (`game/sniper.js`). You start in one of six places, he starts 190 to 300 m away and only knows roughly where you are. He walks to a spot with a long view and something behind him, lies down (soldiers can now lie flat, along the slope) and sweeps his scope. How fast he finds you depends on distance, stance, movement and your ghillie suit; outside his scope he sees almost nothing. Before he fires his scope glints at you for a few seconds, and the shot itself shows a flash and dust. He allows for drop, wind and your movement, learns from every miss, and moves after one to three shots or when a bullet lands near him. The status line gives the direction and rough distance of his last shot.
- **Clean updates (version 16):** the page first lets `sw.js` swap every kept file, then starts the game. Before, the first start after an update could mix new code with old files.

## Not built
- Friends, vehicles, room scanning.

## Approaches considered
- **WebXR (chosen):** opens from a link and updates by refreshing. Lower performance ceiling.
- **Godot app:** higher ceiling, but needs developer mode, a PC and an install for every update. This is the fallback.

## Limits
- Free tools and free-licensed models only. Every model is credited in `quest-shooter/game/credits.html`.
- Target: steady 72 frames per second on Quest 3. The Settings page in the game shows the real number.
- No accounts and no data collection. Settings and loadout stay in the headset's browser.
