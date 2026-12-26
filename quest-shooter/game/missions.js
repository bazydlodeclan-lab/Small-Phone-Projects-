// What you have to do on each of the newer maps. These are added to the game object
import * as THREE from 'three';
import { load, play, rand, pick } from './core.js';
import { Mover } from './world.js';

export const MISSIONS = {
  // ---------- Beach landing: blow up three stockpiles, then back to the boat ----------
  async beach() {
    const p = this.player; p.wear.bombs = { ...p.wear.bombs, bomb1: 3, bomb1Kind: 'c4' }; // everyone on this boat carries three breaching charges
    this.crew(18, 34); this.guards();
    const [boxes, crate] = await Promise.all([load('props/rifleboxes'), load('props/milcrate')]); this.caches = [];
    for (const [x, z, turn] of this.world.map.caches) {
      const group = new THREE.Group(), y = this.world.floor(x, 3.2, z) ?? 0; group.position.set(x, y, z); group.rotation.y = turn * Math.PI / 180;
      for (const [m, u, v, t, h = 0] of [[boxes, -0.62, 0, 0], [boxes, 0.64, 0.06, 3.1], [boxes, 0, 0.02, 0.12, 0.8], [crate, 0.1, 0.95, 0.4]]) { const o = m.scene.clone(true); o.position.set(u, h, v); o.rotation.y = t; group.add(o); o.traverse(s => { if (s.isMesh) { s.castShadow = false; s.receiveShadow = true; } }); }
      this.scene.add(group); group.updateMatrixWorld(true);
      const solid = new Mover(new THREE.Box3(new THREE.Vector3(-1.2, 0, -0.38), new THREE.Vector3(1.2, 1.55, 1.3)), group.matrixWorld); this.world.movers.push(solid);
      this.caches.push({ group, solid, at: new THREE.Vector3(x, y + 0.7, z) });
      for (let i = 0; i < 2; i++) { const k = this.world.cell(new THREE.Vector3(x + rand(-5, 5), 0, z + rand(-5, 5))); if (k >= 0) this.squad.add('fsb', this.world.spot(k), {}); }
    }
    this.boomed = (from, tnt) => { for (const c of this.caches) if (!c.done && c.at.distanceTo(from) < 1.6 + 2 * Math.cbrt(tnt)) { c.done = true; setTimeout(() => this.mapId === 'beach' && this.cooked(c), 180); } }; // the blast sets off what is inside
    const [ex, ez] = this.world.map.exit; this.exit = new THREE.Vector3(ex, this.world.floor(ex, 60, ez) ?? 0, ez);
    this.objective = () => {
      if (this.leaving) return `Boat: ${Math.round(p.feet.distanceTo(this.exit))} m ${this.bearing(this.exit)}`;
      const left = this.caches.filter(c => !c.done), n = left.reduce((x, y) => x.at.distanceTo(p.feet) < y.at.distanceTo(p.feet) ? x : y); return `${left.length} stockpile${left.length > 1 ? 's' : ''} left. ${Math.round(n.at.distanceTo(p.feet))} m ${this.bearing(n.at)}`;
    };
  },
  cooked(c) { // a stockpile goes up, then rounds keep popping in the fire
    c.group.removeFromParent(); this.world.movers = this.world.movers.filter(m => m !== c.solid); this.blast('barrel', c.at.clone()); for (let i = 1; i < 4; i++) setTimeout(() => this.caches?.includes(c) && this.blast('gas', c.at.clone().add(new THREE.Vector3(rand(-1.4, 1.4), 0.2, rand(-1.4, 1.4)))), i * rand(260, 620));
    for (let i = 0; i < 26; i++) setTimeout(() => this.caches?.includes(c) && play('shot', { at: c.at, volume: rand(0.2, 0.5), rate: rand(1.2, 1.6), far: 9 }), 900 + rand(9000));
    const left = this.caches.filter(x => !x.done).length;
    if (left) this.ui.say('Stockpile destroyed', `${left} to go`, 4); else if (!this.over) { this.leaving = true; this.ui.say('All stockpiles destroyed', 'Get back to the boat', 6); }
  },
};
