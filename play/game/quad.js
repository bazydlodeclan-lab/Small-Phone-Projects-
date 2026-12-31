// The sit-in turret: four .50 machine guns, a seat in the middle, armor in front of you. It turns to where you look
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, load, play, rand } from './core.js';
import { RULES } from './data.js';
import { flight as drops } from './fx.js';
import { KINDS, MAKE, Ride } from './rides.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), c = V(), d = V(), q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), spin = x => Math.atan2(Math.sin(x), Math.cos(x));
const GUNS = [[-0.5, 0.13], [0.5, -0.13], [-0.5, -0.13], [0.5, 0.13]], PIVOT = 1.06, EYE = [0, 1.42, 0.12]; // where the four guns sit, how high they turn, your eyes
KINDS.quad = { name: 'Quad .50 turret', seat: EYE, out: [0, 1.75], box: [[-0.95, 0, -0.95], [0.95, 0.5, 0.95]], top3: [[-0.9, 0.5, -0.62], [0.9, 1.22, -0.5]], wheels: [], thick: 14, slew: 1.9, belt: 800, rate: 2000 };

export class Quad extends Ride {
  async build() {
    this.shed(); await super.build(); const P = this.part, T = P.turret, src = (await load('ride/m2')).scene; this.belt = this.K.belt; this.jerk = [0, 0, 0, 0];
    P.arms = GUNS.map(([x, y]) => { const o = new THREE.Group(); o.position.set(x, y, 0.05); for (const n of src.children) o.add(n.clone(true)); P.guns.add(o); return o; }); T.traverse(o => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = true; } }); this.group.updateMatrixWorld(true); this.solids.forEach(s => s.set(s.of()));
  }
  shed() { // everything but the guns, made from simple steel shapes
    const olive = new THREE.MeshStandardMaterial({ color: 0x4a4b34, roughness: 0.78, metalness: 0.25 }), dark = new THREE.MeshStandardMaterial({ color: 0x1b1c1a, roughness: 0.7, metalness: 0.3 }), box = (w, h, l, x, y, z, rx = 0, ry = 0) => new THREE.BoxGeometry(w, h, l).rotateX(rx).rotateY(ry).translate(x, y, z), tube = (r, l, x, y, z, rx = 0, rz = 0) => new THREE.CylinderGeometry(r, r, l, 16).rotateX(rx).rotateZ(rz).translate(x, y, z), lay = (to, mat, list) => { const o = new THREE.Mesh(mergeGeometries(list), mat); o.receiveShadow = true; to.add(o); };
    this.made = (g, P) => {
      const T = P.turret = new THREE.Group(), G = P.guns = new THREE.Group(); T.rotation.order = G.rotation.order = 'YXZ'; G.position.set(0, PIVOT, 0); T.add(G); g.add(T);
      lay(g, olive, [new THREE.CylinderGeometry(0.86, 0.92, 0.22, 40).translate(0, 0.11, 0), ...[0.79, 2.36, 3.93, 5.5].map(t => box(0.16, 0.1, 1.1, Math.sin(t) * 1.15, 0.05, Math.cos(t) * 1.15, 0, t))]); lay(g, dark, [new THREE.CylinderGeometry(0.72, 0.72, 0.06, 40).translate(0, 0.25, 0)]);
      lay(T, olive, [new THREE.CylinderGeometry(0.7, 0.7, 0.05, 40).translate(0, 0.3, 0), // the floor that turns
        ...[-1, 1].flatMap(s => [box(0.4, 0.86, 0.02, s * 0.345, 0.76, -0.54, -0.1, s * -0.12), box(0.3, 0.7, 0.02, s * 0.72, 0.8, -0.44, -0.1, s * -0.55), box(0.05, 0.92, 0.16, s * 0.31, 0.72, 0.02), box(0.05, 0.6, 0.05, s * 0.36, 0.6, 0.45, 0.35), tube(0.06, 0.12, s * 0.31, PIVOT, 0.02, 0, Math.PI / 2)]), // plates, uprights
        box(0.36, 0.26, 0.02, 0, 0.46, -0.55), box(0.34, 0.34, 0.24, 0, 0.42, 0.5)]);
      lay(T, dark, [box(0.4, 0.07, 0.38, 0, 0.62, 0.2), box(0.4, 0.5, 0.06, 0, 0.9, 0.42, 0.16), tube(0.03, 0.34, 0, 0.45, 0.2), box(0.1, 0.02, 0.24, -0.13, 0.36, -0.32, 0.4), box(0.1, 0.02, 0.24, 0.13, 0.36, -0.32, 0.4), tube(0.025, 0.42, 0, 0.72, -0.34, 0.25), box(0.16, 0.07, 0.09, 0, 0.93, -0.38), ...[-1, 1].map(s => tube(0.017, 0.13, s * 0.12, 0.98, -0.36, -0.25))]); // seat, pedals, the control handles
      lay(G, olive, [tube(0.035, 1.36, 0, 0, 0.02, 0, Math.PI / 2), ...[-1, 1].flatMap(s => [box(0.1, 0.42, 0.34, s * 0.4, 0, 0.12), ...[0.13, -0.13].map(y => box(0.2, 0.2, 0.42, s * 0.76, y, 0.12))])]); // the bar that tips the guns, ammunition boxes
      lay(G, dark, [-1, 1].flatMap(s => [0.13, -0.13].map(y => box(0.12, 0.03, 0.1, s * 0.62, y + 0.06, 0.12)))); // belts
    };
  }
  solid(box, of) { if (this.made) { this.made(this.group, this.part); this.made = null; } super.solid(box, of); } // the parts must exist before the armor does
  mount() { super.mount('gun'); }
  hint() { return this.game.phone ? 'The guns go where you look. Hold Fire' : 'The guns go where you look. Pull a trigger to fire. Left stick in: get out'; }
  close(add) { add('Get in the turret', this.at(0, 1, 0.5, V()), 2.8, () => this.mount(), { now: true }); }
  reach(h, near) {
    const p = this.game.player; if (this.mine) return near(h.pos.distanceTo(this.handle(h.side === 'left' ? 0 : 1, a)), 0.22, () => { h.item = { type: 'grab', ride: this }; play('switch', { volume: 0.35, rate: 0.7 }); });
    if (p.ride) return; let l = 9; for (const s of this.solids) { a.copy(h.pos).applyMatrix4(s.inv); l = Math.min(l, s.box.distanceToPoint(a)); } near(l + 0.12, 0.6, () => this.mount());
  }
  handle(i, out) { return out.set(i ? 0.12 : -0.12, 0.98, -0.345).applyMatrix4(this.part.turret.matrixWorld); }
  palm(side, M) { M.makeBasis(a.set(1, 0, 0), b.set(0, 0, 1), c.set(0, -1, 0)); M.premultiply(m4.extractRotation(this.part.turret.matrixWorld)); return M.setPosition(this.handle(side === 'left' ? 0 : 1, a)); }
  spot(out) { return out.fromArray(EYE).applyMatrix4(this.part.turret.matrixWorld); }
  carry(p) { super.carry(p); p.drop = p.dropTo = 1.22 - this.home.y; p.lastHead.y = p.rig.position.y - p.drop; }

  update(dt) {
    const g = this.game, p = g.player, P = this.part, K = this.K, ph = g.phone; this.cool = Math.max(-0.05, (this.cool ?? 0) - dt); this.group.position.copy(this.pos); this.group.rotation.set(0, this.yaw, 0); let fire = false, far = 600, up = 0.05, yaw = this.look;
    if (this.mine && !p.dead) {
      this.trigger = [false, false]; this.controls(dt, p); if (!this.mine) return; fire = !g.ui.open && (ph ? !!ph.down.fire : p.hands.right.buttons[0] || p.hands.left.buttons[0]);
      a.set(0, 0, -1).applyQuaternion(p.eyes.getWorldQuaternion(q)); this.solids.forEach(s => { s.off = true; }); const h = g.world.hit(p.head, a, 1500); this.solids.forEach(s => { s.off = false; }); far = h ? Math.max(9, h.distance) : 900; c.copy(p.head).addScaledVector(a, far).sub(P.guns.getWorldPosition(b)); far = c.length();
      const near = Math.round(far / 20) * 20; if (this.dropAt !== near) { this.dropAt = near; this.falls = RULES.straight ? 0 : drops('.50/fmj', near, 0).drop; } yaw = Math.atan2(-c.x, -c.z) - this.yaw; up = Math.atan2(c.y + this.falls - 0.055, Math.hypot(c.x, c.z));
    }
    const s = K.slew * dt, was = this.look; this.look = spin(this.look + clamp(spin(yaw - this.look), -s, s)); this.lift += clamp(clamp(up, -0.17, 1.45) - this.lift, -s, s); this.far = far; if (Math.abs(spin(this.look - was)) > s * 0.5 && (this.whir = (this.whir ?? 0) - dt) < 0) { this.whir = 0.7; play('motor', { volume: 0.18, rate: 1.9 }); }
    P.turret.rotation.y = this.look; P.guns.rotation.x = this.lift; P.arms.forEach((o, i) => { this.jerk[i] *= Math.exp(-dt * 32); o.position.z = 0.05 + this.jerk[i]; }); this.group.updateMatrixWorld(true); this.solids.forEach(x => x.set(x.of()));
    if (this.mine && !p.dead) { this.shoot(dt, fire); this.carry(p); this.sight(); }
  }
  shoot(dt, fire) {
    const g = this.game, p = g.player, P = this.part, K = this.K; if (this.refill > 0) { if ((this.refill -= dt) <= 0) { this.belt = K.belt; play('boltHome', { volume: 1, rate: 0.7 }); } return; }
    if (!fire) { this.cool = Math.max(0, this.cool); return; } if (this.belt <= 0) { this.refill = 5; play('rattle', { volume: 0.8 }); return g.ui.say('New belts', 'A few seconds', 4); }
    while (this.cool <= 0 && this.belt > 0) {
      this.cool += 60 / K.rate; this.belt--; const i = (this.n = (this.n ?? 0) + 1) % 4, o = P.arms[i], at = V(0, 0.055, -0.9).applyMatrix4(o.matrixWorld), w = 0.0018, dir = V(0, 0, -Math.max(25, this.far)).applyMatrix4(P.guns.matrixWorld).sub(at).normalize(); dir.add(V(rand(-w, w), rand(-w, w), rand(-w, w))).normalize(); // all four meet where you look
      g.fx.shoot(at, dir, '.50/fmj', null, this.n % 5 ? 0 : 3); g.fx.flash(at, dir, 2); this.jerk[i] = 0.03; g.stats.shots++; if (i % 2) play('shot', { volume: 0.95, rate: rand(0.6, 0.66), reverb: 0.9 }); if (i === 0) { g.fx.eject(b.set(0.05, -0.05, 0.1).applyMatrix4(o.matrixWorld), c.set(1, 0, 0).applyQuaternion(P.turret.getWorldQuaternion(q)), 1.7, this.pos.y); g.noise(at, 260); p.jolt = Math.max(p.jolt, 0.045); for (const h of Object.values(p.hands)) h.buzz(0.8, 60); }
    }
  }
  bore(out, dir) { dir.set(0, 0, -1).applyQuaternion(this.part.guns.getWorldQuaternion(q)); return this.part.guns.getWorldPosition(out); }
  sight() { this.loaded = this.refill > 0 ? 1 : 0; if (!this.ring) { this.K.cannon = '.50/fmj'; super.sight(); delete this.K.cannon; } const g = this.game, at = this.bore(V(), d).addScaledVector(d, this.far); at.y -= this.falls ?? 0; this.ring.position.copy(g.player.head).add(at.sub(g.player.head).setLength(Math.min(at.length(), 60))); this.ring.material.color.set(this.loaded ? '#ff8a4a' : '#ffb347'); this.ring.visible = !g.ui.open; }
}
MAKE.quad = Quad;
