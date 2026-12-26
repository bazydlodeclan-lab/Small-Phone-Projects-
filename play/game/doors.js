// Doors that behave like doors: turn the handle and pull, push with your body, kick them in, shoot the lock out or blow them off
import * as THREE from 'three';
import { load, play, rand, clamp } from './core.js';
import { Mover } from './world.js';

const W = 0.9, H = 2.02, a = new THREE.Vector3(), b = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
let hole;

export class Door {
  // d: x, z, along ('x' or 'z', the way the wall runs), kind, open (1 or -1: which side it swings to), hinge (1 or -1), locked
  constructor(game, d, model, floor) {
    this.game = game; Object.assign(this, d); this.steel = d.kind === 'doorsteel'; this.angle = this.vel = 0; this.shut = true; this.hurt = 0; this.shake = 0;
    const g = this.group = model.clone(true); this.leaf = new THREE.Group(); this.leaf.add(g.getObjectByName('leaf')); g.add(this.leaf); // the panel turns about its hinge
    this.frame = g.getObjectByName('frame');
    this.base = new THREE.Group(); this.base.position.set(d.x, floor, d.z); this.base.rotation.y = (d.along === 'z' ? Math.PI / 2 : 0) + (d.hinge < 0 ? Math.PI : 0); g.position.x = -W / 2; this.base.add(g); // hinge at the left end
    this.way = d.open * (d.hinge < 0 ? -1 : 1); // which way the angle grows
    g.traverse(o => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = false; } });
    game.scene.add(this.base); this.base.updateMatrixWorld(true);
    this.solid = new Mover(new THREE.Box3(new THREE.Vector3(0.01, 0, -0.025), new THREE.Vector3(W - 0.01, H, 0.025)), this.leaf.matrixWorld, { door: this, yield: (p, l, len) => this.shove(p, l, len) }); game.world.movers.push(this.solid);
    this.place();
  }
  place() { this.leaf.rotation.y = this.angle * this.way + this.shake * 0.012; this.leaf.updateMatrixWorld(true); this.solid.set(this.leaf.matrixWorld); }
  handle(out) { return out.set(W - 0.07, 1.02, 0).applyMatrix4(this.leaf.matrixWorld); }
  // which side of the wall is this? + means the side it swings into, so you would have to pull
  side(p) { b.copy(p); this.base.worldToLocal(b); return Math.sign(-b.z * this.way) || 1; }
  get closed() { return this.shut && !this.gone; }
  at(p) { const up = p.y - this.base.position.y; return up > 2.6 || up < -1.2 ? 99 : Math.hypot(p.x - this.x, p.z - this.z); } // 99: it is on another floor

  shove(p, way, len) { // someone walks into it: an unlatched door gives way
    if (this.shut) return false;
    const push = -Math.sign(way.z) * -this.way; // way is the push the door gives you, so the door goes the other way
    if (push < 0 && this.angle < 0.05 || push > 0 && this.angle > 1.85) return false; this.vel += push * clamp(len * 30, 0.5, 5); return len < 0.12;
  }
  swing(from, speed = 2.6) { // a bot opens it; its own team does not take that for an intruder
    if (this.gone) return; if (this.shut) { this.shut = false; play('latch', { at: this.handle(a), volume: 0.8, far: 3 }); } this.vel = Math.max(this.vel, speed); this.creak();
  }
  creak() { if ((this.creaked ?? -9) > this.game.time - 1.2) return; this.creaked = this.game.time; play('creak', { at: this.handle(a), volume: this.steel ? 0.35 : 0.5, rate: rand(0.8, 1.25), far: 3 }); }
  smash(from, speed) { // the lock gives and it flies open, hitting whoever stands behind it
    this.locked = false; this.shut = false; this.broken = true; this.vel = speed; play('crackwood', { at: this.handle(a), volume: 1.1, far: 7 }); this.game.noise(a, 30);
    this.game.fx.burst(this.handle(a.clone()), b.subVectors(a, from).setY(0.4).normalize().multiplyScalar(3), 14, this.steel ? 0x777777 : 0x6b4a2c, 0.045, 1.6, this.base.position.y);
    for (const x of this.game.squad.list) if (!x.dead && this.side(x.pos) > 0 && this.at(x.pos) < 1.35) { x.body.daze = Math.max(x.body.daze ?? 0, 2.5); if (!x.calm) { x.state = 'stun'; x.wait = rand(1.4, 2.6); x.path = []; } x.slide.add(b.subVectors(x.pos, from).setY(0).normalize().multiplyScalar(2.6)); play('flesh', { at: x.pos, volume: 0.8 }); }
  }
  kick(p) { // you boot it. Returns what happened, in words
    if (!this.shut) { if (this.side(p) < 0) { this.vel = 7; play('kick', { at: this.handle(a), volume: 1, far: 6 }); this.game.noise(a, 22); } return; }
    play('kick', { at: this.handle(a), volume: 1.2, far: 7 }); this.game.noise(a, 32); this.shake = 1.6;
    if (this.side(p) > 0) return this.game.phone ? 'It opens toward you' : 'It opens toward you. Pull the handle'; if (this.steel) return 'Steel door. Shoot the lock with a shotgun or use a charge';
    if (!this.locked) { this.smash(p, 8); return; }
    this.hurt += rand(0.34, 0.75); if (this.hurt >= 1) this.smash(p, 8.5);
  }
  shot(bullet, p, dir) { // returns true if the bullet carries on through
    const E = 0.5 * bullet.cal.g / 1000 * bullet.v.lengthSq(), lock = this.handle(a).distanceTo(p); // joules
    if (!this.gone && this.shut && lock < 0.14) { this.hurt += E / (this.steel ? 9000 : 2300); if (this.hurt >= 1 && this.locked) { this.locked = false; this.game.fx.spark(p, dir); play('steel', { at: p, volume: 0.6, rate: 1.7, far: 4 }); this.shut = false; this.vel = 0.7; } }
    this.mark(p, bullet.cal); if (this.steel) return E > 5500; // only the big ones go through steel
    this.game.fx.burst(p.clone().addScaledVector(dir, 0.06), dir.clone().multiplyScalar(4), 3, 0x7a5836, 0.018, 0.8, this.base.position.y); bullet.v.multiplyScalar(E > 250 ? 0.94 : 0.7); return true;
  }
  mark(p, cal) { // a hole that stays on the door when it swings
    hole ??= new THREE.MeshBasicMaterial({ color: 0x0b0907, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide }); const list = this.holes ??= []; if (list.length > 40) list.shift().removeFromParent();
    const h = new THREE.Mesh(Door.disc ??= new THREE.CircleGeometry(1, 9), hole); b.copy(p); this.leaf.worldToLocal(b); h.position.set(b.x, b.y, Math.sign(b.z) * 0.027); h.scale.setScalar(Math.max(0.004, (cal.cm ?? 0.8) / 200)); this.leaf.add(h); list.push(h); const k = h.clone(); k.position.z *= -1; this.leaf.add(k); list.push(k);
  }
  blast(from, tnt) {
    if (this.gone) return; const d = Math.max(0.15, this.handle(a).setY(from.y).distanceTo(from)), near = Math.min(d, Math.hypot(from.x - this.x, from.z - this.z)), k = Math.cbrt(tnt);
    if (near < (this.steel ? 1.15 : 1.7) * k) return this.fly(from); if (near < 4.2 * k && this.shut && !this.steel) { this.side(from) < 0 ? this.smash(from, 9) : (this.locked = this.shut = false, this.vel = 1); }
  }
  fly(from) { // off its hinges and across the room
    this.gone = true; this.shut = false; this.game.world.movers = this.game.world.movers.filter(x => x !== this.solid); const c = a.set(W / 2, H / 2, 0).applyMatrix4(this.leaf.matrixWorld).clone(), away = this.way * this.side(from);
    this.game.scene.attach(this.leaf); b.set(0, 0, 1).applyQuaternion(this.base.quaternion).multiplyScalar(away); const v = b.clone().multiplyScalar(rand(6, 8)).setY(rand(1.2, 2.4));
    this.loose = { v, spin: new THREE.Vector3(rand(-1, 1), rand(-2, 2), rand(-1, 1)).add(new THREE.Vector3().crossVectors(UP, v).normalize().multiplyScalar(4)), c, off: this.leaf.position.clone().sub(c) }; this.frame.visible = this.steel || rand() < 0.6;
    this.game.fx.burst(c, v, 30, this.steel ? 0x70706c : 0x6b4a2c, 0.07, 4, this.base.position.y);
    for (const x of this.game.squad.list) if (!x.dead && !x.calm && x.pos.distanceTo(c) < 7 && this.side(x.pos) === -this.side(from)) { x.state = 'stun'; x.wait = rand(2.2, 4); x.path = []; } // everyone in the next room is stunned
  }
  update(dt) {
    if (this.loose) { // tumbling, then flat on the floor
      const L = this.loose, y = this.base.position.y; if (L.rest) return; L.v.y -= 9.8 * dt; L.c.addScaledVector(L.v, dt); const wall = this.game.world.hit(L.c, b.copy(L.v).setY(0).normalize(), 0.5); if (wall) { L.v.x *= -0.2; L.v.z *= -0.2; }
      const w = L.spin.length() * dt, q = new THREE.Quaternion().setFromAxisAngle(b.copy(L.spin).normalize(), w); this.leaf.quaternion.premultiply(q); L.off.applyQuaternion(q);
      const n = b.set(0, 0, 1).applyQuaternion(this.leaf.quaternion), stand = Math.sqrt(1 - n.y * n.y) * H / 2 + 0.03;
      if (L.c.y < y + stand) { L.c.y = y + stand; if (L.v.y < -1) play('kick', { at: L.c, volume: 0.9, far: 6 }); L.v.y = 0; L.v.multiplyScalar(Math.exp(-dt * 7)); const flat = new THREE.Vector3(0, Math.sign(n.y) || 1, 0), t = new THREE.Quaternion().setFromUnitVectors(n, flat), part = new THREE.Quaternion().slerp(t, Math.min(1, dt * 7)); this.leaf.quaternion.premultiply(part); L.off.applyQuaternion(part); L.spin.multiplyScalar(Math.exp(-dt * 9)); if (stand < 0.06 && L.v.length() < 0.2) L.rest = true; }
      this.leaf.position.copy(L.c).add(L.off); return;
    }
    this.shake *= Math.exp(-dt * 16); const was = this.angle;
    if (this.hand) { // the hand on the handle leads it
      b.copy(this.hand.pos); this.base.worldToLocal(b); b.x += W / 2; const want = clamp(Math.atan2(-b.z * this.way, b.x), 0, 1.9); this.vel = clamp((want - this.angle) * 14, -6, 6);
      if (Math.hypot(b.x, b.z) > 1.35 || Math.hypot(b.x, b.z) < 0.35) this.letGo();
    } else this.vel *= Math.exp(-dt * (this.broken ? 1.6 : 2.4));
    if (!this.shut) {
      this.angle += this.vel * dt; if (this.angle > 1.9) { this.angle = 1.9; if (this.vel > 3) play('kick', { at: this.handle(a), volume: 0.6, far: 5 }); this.vel *= -0.25; }
      if (this.angle < 0) { this.angle = 0; if (!this.broken && this.vel < -0.05 && !this.hand) { this.shut = true; play('latch', { at: this.handle(a), volume: 0.9, far: 4 }); } this.vel = 0; }
      if (Math.abs(this.angle - was) > dt * 0.25 && Math.abs(this.angle - was) < dt * 3) this.creak();
    }
    if (this.angle !== was || this.shake > 0.01) this.place();
  }
  grab(h) { // a hand closes on the handle
    if (this.gone) return false;
    if (this.shut && this.locked) { play('rattle', { at: h.pos, volume: 0.9, far: 3 }); h.buzz?.(0.5, 90); this.shake = 0.8; this.game.noise(h.pos, 6); this.game.ui.say('Locked', this.steel ? 'Shoot the lock with a shotgun or use a charge' : this.game.phone ? 'Kick it, shoot the lock, or use a charge' : 'Kick it: press the left stick in. Or shoot the lock, or use a charge', 4); return true; }
    if (this.shut) { this.shut = false; play('latch', { at: h.pos, volume: 0.7, far: 2.5 }); h.buzz?.(0.4, 40); this.game.noise(h.pos, 3); } this.hand = h; h.door = this; return true;
  }
  letGo() { if (this.hand) this.hand.door = null; this.hand = null; }
  remove() { this.letGo(); this.base.removeFromParent(); this.leaf.removeFromParent(); }
}

export async function makeDoors(game, list, floor) {
  const files = Object.fromEntries(await Promise.all([...new Set(list.map(d => d.kind))].map(async k => [k, (await load(`props/${k}`)).scene])));
  return list.map(d => new Door(game, d, files[d.kind], d.floor ?? floor));
}
