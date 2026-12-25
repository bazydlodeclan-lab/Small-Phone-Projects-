# VR Shooter

A single-player VR shooter for the Quest 3 browser. No build step: open `index.html` from an HTTPS link in the Quest browser and press Enter VR.

| File | What it does |
|---|---|
| `data.js` | Guns, calibers, sights, default loadout and map names |
| `world.js` | The three maps, sky, ground, collision and enemy walking routes |
| `guns.js` | Firing, recoil, magazines, bolts, attachments and scopes |
| `player.js` | Hands, holsters, reloading, walking and health |
| `enemies.js` | What enemies see, hear and do |
| `fx.js` | Bullet flight, tracers, smoke, bullet holes and blood |
| `ui.js` | Menu board, wrist display and messages |
| `main.js` | Missions, hits and the main loop |
| `core.js` | Loading, maths and sound |

Gun positions in `data.js` are centimetres: forward from the back of the stock, height, sideways.

Every 3D model is CC BY 4.0 and must stay credited in `credits.html`. Add an entry there whenever a model is added.
