// Guns lying on the ground: pick them up, carry them, sling them on your chest or back, or drop them again
import * as THREE from 'three';
import { clamp, play } from './core.js';
import { Gun } from './guns.js';
import { hold, rod } from './hands.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), a = V(), b = V(), c = V(), q = Q(), rand = (lo, hi) => lo + Math.random() * (hi - lo);

// A dropped gun falls, turns onto its side and stays there. G: { p, q, v, w }
export function fall(G, world, dt, low) {
  if (G.rest) return;
  G.v.y -= 9.81 * dt; G.p.addScaledVector(G.v, dt); G.q.premultiply(q.setFromAxisAngle(a.copy(G.w).normalize(), G.w.length() * dt)); const y = world.floor(G.p.x, G.p.y + 0.5, G.p.z, 40) ?? low;
  if (G.p.y < y + 0.04) { G.p.y = y + (G.lie ?? 0.035); if (!G.hit) { G.hit = true; play('steel', { at: G.p, volume: 0.35, far: 2, rate: G.rate ?? 0.55 }); a.set(0, 0, -1).applyQuaternion(G.q); G.flat = Q().setFromEuler(new THREE.Euler(0, Math.atan2(-a.x, -a.z), Math.random() < 0.5 ? Math.PI / 2 : -Math.PI / 2, 'YXZ')); G.t = 0; } G.v.set(0, 0, 0); G.t += dt; G.q.slerp(G.flat, Math.min(1, dt * 14)); if (G.t > 0.6) { G.q.copy(G.flat); G.rest = true; } }
}
// how far a hand is from a gun lying at p, turned by q, that is `long` metres long
const reachTo = (hand, p, turn, long) => { a.set(0, 0.1, 0).applyQuaternion(turn).add(p); b.set(0, 0, -long).applyQuaternion(turn); const t = clamp(c.subVectors(hand, a).dot(b) / b.lengthSq(), 0, 1); return hand.distanceTo(a.addScaledVector(b, t)); };

export class Ground {
  constructor(game) { this.game = game; this.list = []; this.era = 0; }
  clear() { // a new mission: nothing on the ground, nothing borrowed in your hands
    const P = this.game.player; this.era++; for (const e of this.list) e.gun.remove(); this.list = []; this.told = false;
    for (const s of ['left', 'right']) { P.guns[`hand ${s}`]?.remove(); delete P.guns[`hand ${s}`]; }
  }
  put(gun, vel) { // let a gun fall from where it is
    const o = gun.group; gun.held = false; gun.lamp = 0; o.visible = true; this.list.push({ gun, G: { p: o.position.clone(), q: o.quaternion.clone(), v: vel ? vel.clone().clampLength(0, 5) : V(), w: V(rand(-2, 2), rand(-2, 2), rand(-2, 2)) } });
    if (this.list.length > 8) this.list.shift().gun.remove();
  }
  reach(h, near) {
    const P = this.game.player; if (P.life.arm(h.side) > 1) return; // a broken arm can't lift a rifle
    for (const e of this.list) near(reachTo(h.pos, e.G.p, e.G.q, e.gun.length), 0.3, () => { this.list = this.list.filter(x => x !== e); this.own(h, e.gun); });
    for (const x of [...this.game.squad.list, ...this.game.squad.loot ?? []]) {
      if (x.gunFall && !x.gunTaken) near(reachTo(h.pos, x.gunFall.p, x.gunFall.q, x.arms.m[0] / 100), 0.3, () => this.take(h, x));
      const gun = x.dead && x.spare > 0 && Object.values(P.guns).find(g => g.id === x.armsId); // his magazines fit only the same gun
      if (gun) near(h.pos.distanceTo(x.bones.Hips.getWorldPosition(a)), 0.32, () => { x.spare--; const n = Math.min(x.full, gun.cap); h.item = { type: 'mag', gun, rounds: n, shape: gun.roundsOn(gun.magShape.clone(true), n) }; this.game.scene.add(h.item.shape); play('switch', { volume: 0.4, rate: 0.5 }); });
    }
  }
  async take(h, x) { // a light copy is in your hand at once, the full gun replaces it as soon as it has loaded
    const g = this.game, id = x.armsId, era = this.era, shape = new THREE.Group(), copy = new THREE.Mesh(g.squad.guns[id].geometry, g.squad.guns[id].material); copy.applyMatrix4(g.squad.guns[id].userData.base); copy.frustumCulled = false; shape.add(copy); g.scene.add(shape); shape.position.copy(x.gunFall.p); shape.quaternion.copy(x.gunFall.q);
    x.gunTaken = true; const it = h.item = { type: 'carry', id, shape, loot: true }; play('switch', { volume: 0.5, rate: 0.7 });
    const gun = await new Gun(id, { id, optic: 'irons' }, `hand ${h.side}`).build(); shape.removeFromParent(); if (era !== this.era) { gun.remove(); return; }
    gun.pouch = x.matrix ? Array(gun.tube ? x.spare * 4 : x.spare).fill(gun.tube ? 1 : gun.cap) : []; gun.mag = Math.max(0, Math.min(x.mag, gun.cap) - 1); gun.chamber = x.mag > 0 ? 'live' : null; if (gun.parts.mag) gun.roundsOn(gun.parts.mag, gun.mag); g.scene.add(gun.group); gun.group.position.copy(shape.position); gun.group.quaternion.copy(shape.quaternion);
    if (h.item === it) { h.item = null; this.own(h, gun); } else this.put(gun);
  }
  own(h, gun) { // it is yours now, but only in your hand
    const P = this.game.player; this.move(gun, `hand ${h.side}`); gun.held = true; h.item = { type: 'grip', gun }; h.smooth = null; if (gun.cat !== 'pistol') P.lastLong = gun; play('switch', { volume: 0.5, rate: 0.7 });
    if (!this.told) { this.told = true; this.game.ui.say(gun.name, `${this.game.phone ? '' : 'Let go at your chest or shoulder to sling it. '}Spare magazines are on their belts`, 5); }
  }
  move(gun, to) { // into a hand, or onto your body. Its magazines come along
    const P = this.game.player; if (P.guns[gun.slot] === gun) { gun.pouch = P.ammo[gun.slot]; delete P.guns[gun.slot]; delete P.ammo[gun.slot]; }
    gun.slot = to; P.guns[to] = gun; P.ammo[to] = gun.pouch ?? [];
  }
  letGo(gun, h) { // near your chest or shoulder it goes there, and the gun that was there falls. Anywhere else it drops
    if (!gun.slot.startsWith('hand')) return; const P = this.game.player; let best = null, d = 1;
    for (const s of gun.cat === 'pistol' ? ['side'] : ['primary', 'back']) { const k = h.pos.distanceTo(P.slotPoint(s, a)) / 0.36; if (k < d && !P.guns[s]?.held) { d = k; best = s; } }
    const old = best && P.guns[best]; if (old) this.toGround(old); if (best) this.move(gun, best); else this.toGround(gun, h.vel);
  }
  toGround(gun, vel) { const P = this.game.player; gun.pouch = P.ammo[gun.slot]; delete P.guns[gun.slot]; delete P.ammo[gun.slot]; if (P.lastLong === gun) P.lastLong = null; this.put(gun, vel); }
  update(dt) {
    for (const e of this.list) { if (e.G.rest) continue; fall(e.G, this.game.world, dt, this.game.player.feet.y); e.gun.group.position.copy(e.G.p); e.gun.group.quaternion.copy(e.G.q); }
    for (const h of Object.values(this.game.player.hands)) if (h.item?.loot) { const o = h.item.shape; o.quaternion.copy(h.turn); o.position.copy(h.pos).sub(a.copy(rod(hold(`${h.item.id}.grip`, h.side), h.side)).applyQuaternion(o.quaternion)); }
  }
}
