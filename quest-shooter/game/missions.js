// What you have to do on each of the newer maps. These are added to the game object
import * as THREE from 'three';
import { load, play, rand, pick, shuffle } from './core.js';
import { Mover } from './world.js';
import { FULL } from './body.js';

export const MISSIONS = {
  // ---------- Breach: clear the building and bring the hostages out ----------
  async breach() {
    const B = this.world.map.building, y = B.floor; this.issued = { bomb1: 4, bomb1Kind: 'c4', bomb2: 3, bomb2Kind: 'flash' }; this.player.renew(); // breaching charges and flashbangs
    this.doors = await this.makeDoors(B.doors.map((d, i) => ({ ...d, locked: i === 0 ? rand() < 0.5 : rand() < (d.kind === 'doorsteel' ? 0.7 : 0.35) })));
    const spot = (r, gap = 0.9) => { for (let i = 0; i < 60; i++) { const v = new THREE.Vector3(Math.round(rand(r.x[0] + gap, r.x[1] - gap)), 0, Math.round(rand(r.z[0] + gap, r.z[1] - gap))), k = this.world.cell(v); if (k < 0) continue; this.world.spot(k, v); if (v.x < r.x[0] || v.x > r.x[1] || v.z < r.z[0] || v.z > r.z[1] || Math.abs(v.y - y) > 0.2 || this.squad.list.some(x => x.pos.distanceTo(v) < 1.5) || this.doors.some(d => d.at(v) < 1.3)) continue; return v; } return null; };
    const rooms = shuffle(B.rooms.filter(r => !/lobby|corridor/.test(r.name))), held = rooms.filter(r => r.z[1] < -10).slice(0, 2); // hostages are kept at the back
    for (const r of held) { const v = spot(r, 1.2); if (v) this.squad.add('hostage', v, { watch: rand(6.28) }); }
    for (const r of [...B.rooms, rooms[0], rooms[1], rooms[2]]) { // everyone waits in their room, most of them facing a door
      if (rand() < (held.includes(r) ? 0 : 0.18)) continue; const v = spot(r); if (!v) continue; const near = this.doors.reduce((m, d) => d.at(v) < m.at(v) ? d : m);
      const stay = rand() < 0.6, x = this.squad.add('thug', v, { look: 'gunman1', ...stay && { post: true, watch: Math.atan2(near.x - v.x, near.z - v.z) } }); x.roam = 7;
    }
    for (const [x, z] of [[-17, -12], [17, -9]]) { const k = this.world.cell(new THREE.Vector3(x, 0, z)); if (k >= 0) { const e = this.squad.add('thug', this.world.spot(k), { look: 'gunman1', arms: 'akm' }); e.roam = 8; } } // two outside
    const tied = this.squad.list.filter(x => x.kind === 'hostage'), bad = () => this.squad.alive.filter(x => x.kind !== 'hostage'), way = this.world.map.spawn;
    this.freed = x => { const left = tied.filter(t => t.tied).length; this.ui.say('Hostage free', left ? `${left} to go` : bad().length ? `${bad().length} hostile${bad().length > 1 ? 's' : ''} left` : '', 3); x.running = true; };
    this.everyFrame = () => { for (const x of tied) if (x.running && !x.body.down && bad().length === 0 && this.squad.pathsLeft > 0) { x.running = false; x.go(new THREE.Vector3(way[0] + rand(-3, 3), 0, way[1])); } if (!this.over && !bad().length && !tied.some(t => t.tied)) this.won(); }; // they stay down until it is quiet, then run outside
    this.objective = () => { const l = bad().length, t = tied.filter(x => x.tied).length; return [l && `${l} hostile${l > 1 ? 's' : ''}`, t && `${t} hostage${t > 1 ? 's' : ''} to free`].filter(Boolean).join(', ') || 'Clear'; };
  },

  // ---------- Night Raid: steal a laptop in the dark ----------
  async night() {
    const w = this.world, p = this.player, home = new THREE.Vector3(w.spawn.x, w.spawn.y, w.spawn.z), [desk, pc] = await Promise.all([load('props/desk'), load('props/laptop')]);
    this.crew(13, 45, ['fsb', 'fsb', 'swat']); this.guards('swat'); for (const [x, z, watch] of [[8, -24, 4.6], [2, -19.5, 5.6]]) this.squad.add('swat', new THREE.Vector3(x, w.floor(x, 5.4, z) ?? 3.6, z), { post: true, watch }); // two stay upstairs with it
    const table = desk.scene.clone(true), box = new THREE.Box3(); table.position.set(10, w.floor(10, 5.4, -27.3) ?? 3.6, -27.3); w.group.add(table); table.updateMatrixWorld(true); box.setFromObject(table); w.movers.push(new Mover(box, new THREE.Matrix4()));
    const loot = this.loot = pc.scene.clone(true); loot.position.set(10, w.hit(new THREE.Vector3(10, 5.6, -27.3), new THREE.Vector3(0, -1, 0), 3)?.point.y ?? 4.35, -27.3); this.scene.add(loot); let got = false;
    this.steal = (h, near) => { if (!got) near(h.pos.distanceTo(loot.position), 0.3, () => { got = true; loot.visible = false; play('velcro', { volume: 0.8 }); h.buzz?.(0.6, 80); this.ui.say('Laptop in your pack', 'Get back to where you started', 5); }); };
    this.objective = () => got ? `Get out: ${Math.round(p.feet.distanceTo(home))} m ${this.bearing(home)}` : `Laptop: ${Math.round(p.feet.distanceTo(loot.position))} m ${this.bearing(loot.position)}${p.feet.distanceTo(loot.position) < 25 && p.feet.y < 2.4 ? ', upstairs' : ''}`;
    this.everyFrame = () => { if (got && !this.over && !p.dead && p.feet.distanceTo(home) < 7) this.won(); };
    setTimeout(() => { if (this.mission === 'night' && !this.over) this.ui.say(this.phone ? 'Night vision button, top right' : 'Grip at your forehead', p.wear.helmet === 'none' || p.wear.nvg === 'none' ? 'You left your night vision goggles at home' : 'Flips your night vision goggles down', 6); }, 7000);
  },

  // ---------- Hold Out: waves attack the gate until you go down ----------
  hold() {
    const p = this.player, w = this.world, S = this.stats, look = new THREE.Vector3(), eye = new THREE.Vector3(), to = new THREE.Vector3();
    this.crate = new THREE.Vector3(1, (w.floor(1, 3, 33) ?? 0) + 0.25, 33); this.restocked = true; S.wave = 0; let rest = 12, wait = 0, left = 0, nudge = 0;
    const from = side => { // a spot outside the wall, or at one of the gaps behind you, that you can't see right now
      const [x0, x1, z0, z1] = side ? pick([[-15, -10, -52, -47], [54, 62, 12, 22], [-64, -54, -8, 2]]) : [-52, 52, 62, 86]; let best = null;
      p.eyes.getWorldDirection(look);
      for (let i = 0; i < 40; i++) {
        const k = w.cell(to.set(rand(x0, x1), 0, rand(z0, z1))); if (k < 0) continue; const v = w.spot(k); eye.copy(v).y += 1.6;
        if (!w.clear(p.head, eye)) return v; if (to.subVectors(v, p.head).normalize().dot(look) < 0.35) best ??= v;
      }
      return best;
    };
    const next = () => { S.wave++; left = Math.min(3 + 2 * S.wave, 24); wait = 0; const dead = this.squad.list.filter(x => x.dead); for (const x of dead.slice(0, Math.max(0, dead.length - 10))) this.squad.drop(x); if (S.wave > +(localStorage.getItem('shooter-best') ?? 0)) localStorage.setItem('shooter-best', S.wave); this.ui.say(`Wave ${S.wave}`, S.wave === 3 ? 'They are coming from behind you too' : '', 3); };
    this.everyFrame = dt => {
      if (this.over) return; const alive = this.squad.alive.length;
      if (rest > 0) { rest -= dt; if (rest <= 0) next(); return; }
      if (left && (wait -= dt) <= 0 && alive < 12) {
        const v = from(S.wave > 2 && rand() < 0.35); wait = v ? rand(0.4, 2.2) : 0.3;
        if (v) { const r = rand(), x = this.squad.add(S.wave > 4 && r < 0.12 * (S.wave - 4) ? 'swat' : S.wave > 2 && r < 0.12 * S.wave ? 'fsb' : S.wave > 1 && r < 0.75 ? 'militia' : 'thug', v); x.alert(to.copy(p.feet), true); left--; }
      }
      if ((nudge -= dt) <= 0) { nudge = 9; for (const x of this.squad.alive) if (x.state === 'guard' || x.state === 'search' && !x.path?.length) x.alert(to.copy(p.feet).add(eye.set(rand(-7, 7), 0, rand(-7, 7))), true); } // they know where you are and keep coming
      if (!left && !alive) { rest = 25; this.restocked = false; this.ui.say(`Wave ${S.wave} beaten`, 'Grab the ammo box behind you to restock. 25 seconds', 5); }
    };
    this.objective = () => rest > 0 ? `Wave ${S.wave + 1} in ${Math.ceil(rest)} s${this.restocked ? '' : '. Restock: ammo box ' + this.bearing(this.crate)}` : `Wave ${S.wave}: ${left + this.squad.alive.length} left`;
  },
  restock(h) { // full pouches, new dressings and a bag of blood
    if (this.restocked) { this.ui.say('Empty', 'It is filled again after the next wave', 2); return; }
    this.restocked = true; const p = this.player, L = p.life, old = p.wear; p.wear = { ...old, mags: { ...this.wear.mags }, bombs: { ...this.wear.bombs } }; L.wear = p.wear; for (const s in p.guns) p.fill(s);
    L.restock(); L.blood = Math.min(FULL, L.blood + 1000); h.buzz?.(0.5, 80); play('velcro', { volume: 0.9 }); this.ui.say('Restocked', 'Ammo, grenades, dressings and a bag of blood', 3);
  },

  // ---------- Beach landing: blow up three stockpiles, then back to the boat ----------
  async beach() {
    const p = this.player; this.issued = { bomb1: 3, bomb1Kind: 'c4' }; p.renew(); // everyone on this boat carries three breaching charges
    this.crew(13, 34, ['militia', 'militia', 'fsb']); this.guards('militia');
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
