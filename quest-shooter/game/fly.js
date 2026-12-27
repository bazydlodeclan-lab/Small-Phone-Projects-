// Helicopters and planes: how they fly, their guns, crashing, bailing out, and the enemy pilots
import * as THREE from 'three';
import { clamp, hum, play, rand } from './core.js';
import { CAL, LEVELS, RULES } from './data.js';
import { flight as drops } from './fx.js';
import { KINDS, MAKE, Ride, park } from './rides.js';
import { Royale } from './royale.js';
import { NAV } from './wide.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), c = V(), d = V(), e = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), UP = V(0, 1, 0), AX = [V(1, 0, 0), UP, V(0, 0, 1)];
const spin = x => Math.atan2(Math.sin(x), Math.cos(x)), dead = (x, z = 0.12) => Math.abs(x) < z ? 0 : (x - Math.sign(x) * z) / (1 - z), ease = (dt, k) => 1 - Math.exp(-dt * k);
const EDGE = NAV + 900, CEILING = 1100; // how far out and how high you can fly

// stand = how high the middle sits above the ground on its wheels. Speeds in metres a second
Object.assign(KINDS, {
  huey: { file: 'huey', air: 'heli', shut: true, name: 'Huey helicopter', what: 'Fly the helicopter', box: [[-1.2, 0.45, -3.4], [1.2, 1.5, 1.7]], more: [[-0.45, 1.5, 1.7], [0.45, 2.6, 8]], wheels: [], stand: 0, reach: [2.4, 5.4], top: 55, seat: [0.53, 1.86, -2.12], out: [2, -1.6], thick: 4, health: 420, stick: [0.53, 0.72, -2.62, 0.5], lever: [0.2, 0.95, -2.1], guns: [[-1.55, 0.75, -1.2], [1.55, 0.75, -1.2]], cal: '7.62/fmj', rate: 1500, wide: 0.0035, belt: 3000, rockets: 14, tone: 1 },
  apache: { file: 'apache', air: 'heli', shut: true, name: 'Apache attack helicopter', what: 'Fly the Apache', box: [[-0.95, 0.5, -4.7], [0.95, 2.5, 2]], more: [[-0.4, 1.1, 2], [0.4, 2.3, 9]], wheels: [], stand: 0, reach: [2.6, 6.6], top: 76, seat: [0, 2.1, -3.08], out: [2, -2.6], thick: 9, health: 900, tough: 0.45, stick: [0.02, 1.22, -3.5, 0.3], lever: [-0.33, 1.5, -3.2], dial: [-0.235, 1.8, -3.62, 0.44, -0.3], disc: 7.2, chin: { yaw: 1.5, up: 0.19, down: -1.05, muzzle: [0, -0.04, -1.4] }, cal: '30mm', rate: 625, fast: 1800, wide: 0.003, belt: 1200, rockets: 38, pod: [2.37, 1.16, -1.2], tone: 0.9 },
  p40: { file: 'p40', air: 'plane', shut: true, name: 'P-40 fighter', what: 'Fly the plane', box: [[-0.5, -0.84, -4], [0.5, 0.45, 4]], more: [[-5.4, -0.5, -1.9], [5.4, 0.1, 0.5]], wheels: [], stand: 1.87, reach: [2.2, 5], top: 108, turn: 1, seat: [0, 0.93, -0.42], out: [-1.9, 0.9], thick: 3, health: 360, stick: [0, -0.2, -0.9, 0.52], lever: [-0.3, 0.32, -0.75], guns: [[-2.4, -0.25, -2.3], [2.4, -0.25, -2.3], [-2.1, -0.25, -2.3], [2.1, -0.25, -2.3]], cal: '.50/fmj', rate: 1500, wide: 0.0022, belt: 1400, tone: 2.1 },
  bf109: { file: 'bf109', air: 'plane', shut: true, name: 'Bf 109', box: [[-0.5, -0.75, -3.3], [0.5, 0.6, 4]], more: [[-4.8, -0.6, -1.7], [4.8, -0.05, 0.7]], wheels: [], stand: 1.9, reach: [2.2, 5], top: 104, turn: 0.95, thick: 3, health: 300, guns: [[-0.2, 0.55, -3], [0.2, 0.55, -3]], cal: '7.62/fmj', rate: 1100, wide: 0.004, belt: 1e9, tone: 2.3 },
});
const paint = (color, rough = 0.6) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.3 }), black = paint(0x17181a), steel = paint(0x8a8d8c, 0.4);

export class Craft extends Ride {
  constructor(...x) { super(...x); this.att = new THREE.Quaternion().setFromAxisAngle(UP, this.yaw); this.vel = V(); this.inp = { x: 0, y: 0, r: 0, t: 0 }; this.rate = V(); this.power = 0; this.spool = 0; this.landed = true; this.rounds = this.K.belt; this.pods = this.K.rockets ?? 0; this.aimed = V(0, 0, -1); this.pos.y += this.K.stand; this.gunHeat = 0; }
  async build() {
    await super.build(); const K = this.K, P = this.part, g = this.group; g.quaternion.copy(this.att); this.solid(K.more, () => g.matrixWorld);
    if (K.stick) { // the stick between your knees and the lever by your left hand
      const [x, y, z, l] = K.stick, s = P.stick = new THREE.Group(); s.position.set(x, y, z); s.add(new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, l, 10).translate(0, l / 2, 0), steel), new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.1, 4, 10).translate(0, l + 0.02, 0), black)); g.add(s);
      const [u, v, w] = K.lever, t = P.lever = new THREE.Group(); t.position.set(u, v - 0.16, w); t.add(new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.16, 8).translate(0, 0.08, 0), steel), new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.07, 4, 10).rotateZ(Math.PI / 2).translate(0, 0.17, 0), black)); g.add(t);
    }
    if (K.air === 'heli') this.dials(); if (K.air === 'plane') { const disc = P.disc = new THREE.Mesh(new THREE.CircleGeometry(1.65, 40), new THREE.MeshBasicMaterial({ color: 0x20221c, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); disc.position.copy(P.prop.position); g.add(disc); } else { const disc = P.disc = new THREE.Mesh(new THREE.CircleGeometry(K.disc ?? 6.6, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x20221c, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); disc.position.copy(P.rotor.position); g.add(disc); }
    this.show();
  }
  dials() { // speed and height, the way pilots read them
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; this.face = cv.getContext('2d'); const t = this.faceTex = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.26), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); const [x, y, z, s, tip] = this.K.dial ?? [0.3, 1.42, -2.86, 1, -0.12]; m.position.set(x, y, z); m.scale.setScalar(s); m.rotation.x = tip; this.group.add(m); this.gauge();
  }
  gauge() {
    const g = this.face, one = (x, name, n, big, unit, turns) => { g.save(); g.translate(x, 64); g.fillStyle = '#0c0d0e'; g.beginPath(); g.arc(0, 0, 60, 0, 7); g.fill(); g.strokeStyle = '#d8d4c4'; g.lineWidth = 2; for (let i = 0; i < 20; i++) { const t = i / 20 * 6.2832, l = i % 2 ? 53 : 47; g.beginPath(); g.moveTo(Math.sin(t) * l, -Math.cos(t) * l); g.lineTo(Math.sin(t) * 58, -Math.cos(t) * 58); g.stroke(); } g.fillStyle = '#d8d4c4'; g.textAlign = 'center'; g.font = 'bold 22px sans-serif'; g.fillText(Math.round(n), 0, 34); g.font = '11px sans-serif'; g.fillText(`${name} ${unit}`, 0, -20); g.rotate(n / turns * 6.2832); g.strokeStyle = '#f2efe2'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 8); g.lineTo(0, -44); g.stroke(); g.restore(); };
    g.fillStyle = '#26282a'; g.fillRect(0, 0, 256, 128); one(64, 'SPEED', this.v * 1.944, 0, 'KNOTS', 200); one(192, 'HEIGHT', Math.max(0, this.above) * 3.281, 0, 'FEET', 1000); if (this.K.chin) { g.fillStyle = '#ffb347'; g.textAlign = 'center'; g.font = 'bold 17px sans-serif'; g.fillText(this.rounds, 128, 18); g.fillText(this.pods, 128, 124); } this.faceTex.needsUpdate = true;
  }
  get forward() { return V(0, 0, -1).applyQuaternion(this.att); }
  get above() { return this.pos.y - this.K.stand - this.under(); }
  under() { const M = this.game.world.map, l = M.height(this.pos.x, this.pos.z); return Math.max(l, M.pool && l < M.pool[4] ? M.pool[4] : -1e9); } // the land or the water below

  // ---------- Getting in and out ----------
  mount() { if (this.dying) return; this.game.player.chute = false; super.mount('drive'); if (this.mine) { this.grab = {}; if (this.K.air === 'heli' && this.landed) this.spool = Math.max(this.spool, 0.02); } }
  hint() {
    const ph = this.game.phone; if (this.K.air === 'plane') return ph ? 'Look where you want to fly. Left thumb up or down: more or less power' : 'Right hand: grab the stick, or use the right stick. Left stick: power. Right trigger: guns. Left stick in: bail out';
    if (this.K.chin) return ph ? 'The gun shoots where you look. Fire: 30 mm. Left thumb tilts, Up and Down for height' : 'The gun shoots where you look. Right trigger: 30 mm. Left trigger: rockets. Left stick: up, down and turn. Right stick: tilt'; return ph ? 'Left thumb tilts it, look to turn. Up and Down buttons for height' : 'Left stick: up, down and turn. Right stick, or grab the real stick: tilt. Right trigger: guns. Left trigger: rockets. Left stick in: get out';
  }
  leave(quiet) {
    const p = this.game.player, high = this.above; p.rig.rotation.set(0, e.setFromQuaternion(p.rig.quaternion, 'YXZ').y, 0); p.rig.rotation.order = 'XYZ'; p.rig.updateMatrixWorld(true); super.leave(true); if (this.game.phone) { this.game.phone.yaw = 0; this.game.phone.pitch = 0; }
    if (high > 5 && !p.dead && !this.wreck) { p.feet.copy(this.pos); p.chute = true; p.air = this.vel.clone().setY(0).clampLength(0, 14); silk(this.game); play('velcro', { volume: 1 }); this.game.ui.say('Parachute', 'Steer with the left stick', 4); this.dying ??= 0.01; } else if (!quiet) { this.power = 0; this.game.team.catchUp(); }
  }
  close(add) { if (this.wreck || this.dying || !this.K.what) return; add(this.K.what, this.at(this.K.out[0] * 0.55, this.K.stand ? -0.6 : 0.9, this.K.out[1], V()), 3.4, () => this.mount(), { now: true }); }
  reach(h, near) {
    if (this.wreck || this.dying || !this.K.what) return; const p = this.game.player; if (!this.mine) { if (!p.ride && !p.chute) super.reach(h, near); return; }
    near(h.pos.distanceTo(this.handle(1, a)), 0.3, () => { h.item = { type: 'stick', ride: this }; this.grab[h.side] = null; play('switch', { volume: 0.35, rate: 0.7 }); });
  }
  handle(i, out) { const P = this.part, o = i ? P.stick : P.lever; return o ? out.set(0, i ? this.K.stick[3] : 0.17, 0).applyMatrix4(o.matrixWorld) : out.copy(this.pos); }
  palm(side, M) { M.makeBasis(a.set(1, 0, 0), b.set(0, 0, 1), c.set(0, -1, 0)); M.premultiply(new THREE.Matrix4().extractRotation(this.part.stick.matrixWorld)); return M.setPosition(this.handle(1, a)); }
  spot(out) { return out.fromArray(this.K.seat).applyMatrix4(this.group.matrixWorld); }
  carry(p) { // in the headset you sit fixed in the cockpit. On the phone the horizon stays level
    const rig = p.rig, ph = this.game.phone, home = ph ? this.home.set(0, p.eyes.position.y, 0) : this.home; if (ph) rig.rotation.set(0, this.yaw, 0); else rig.quaternion.copy(this.att).multiply(q.setFromAxisAngle(UP, this.off));
    this.spot(b); rig.position.copy(b).sub(c.copy(home).applyQuaternion(rig.quaternion)); rig.updateMatrixWorld(true); p.drop = p.dropTo = 1.22 - home.y; (p.go ??= V()).set(0, 0, 0); p.speed = 0; p.sprint = false; p.stance = 0; p.fallSpeed = 0; p.lastHead.set(b.x, b.y - 1.22, b.z); p.bodyYaw = this.yaw;
  }

  // ---------- Every frame ----------
  update(dt) {
    const g = this.game, p = g.player, K = this.K, P = this.part; if (this.wreck) return this.burn(dt); this.fire = this.launch = false; const I = this.inp; I.x = I.y = I.r = I.t = 0;
    if (this.mine && !p.dead) { this.controls(dt, p); if (!this.mine) return; } else if (this.pilot && !this.dying) this.pilot.update(this, dt); else if (!this.dying) { this.power = 0; I.t = -0.4; }
    this.solids.forEach(s => { s.off = true; }); const was = this.yaw; if (K.air === 'plane') this.wing(dt); else this.rotor(dt); this.touch(dt); this.solids.forEach(s => { s.off = false; }); if (this.wreck) return;
    e.setFromQuaternion(this.att, 'YXZ'); this.yaw = e.y; this.pitch = e.x; this.roll = e.z; this.v = this.vel.length(); if (this.mine && g.phone) g.phone.yaw = spin(g.phone.yaw - spin(this.yaw - was)); // what you look at stays where it is while the nose comes around
    this.jolt = (this.jolt ?? 0) * Math.exp(-dt * 9); this.group.position.copy(this.pos); this.group.quaternion.copy(this.att); this.show(dt); this.group.updateMatrixWorld(true); this.solids.forEach(s => s.set(s.of())); this.weapons(dt); this.noises(dt); if (this.mine && !p.dead) { this.carry(p); this.sight(); }
  }
  controls(dt, p) {
    const L = p.hands.left, R = p.hands.right, ph = this.game.phone, I = this.inp, plane = this.K.air === 'plane';
    if (ph) {
      const [x, y] = ph.moveBy; if (plane) { this.power = clamp(this.power - dead(y) * dt * 0.7, 0, 1); this.head(this.yaw + ph.yaw, ph.pitch, 1); } else { I.x = dead(x); I.y = dead(y); I.r = clamp(-ph.yaw * 2.2, -1, 1); I.t = (ph.down.swap ? 1 : 0) - (ph.down.low ? 1 : 0); } this.fire = !!ph.down.fire; this.launch = !!ph.down.aim; return;
    }
    if (L.pressed(3)) return this.leave(); I.x = dead(R.stick[0]); I.y = dead(R.stick[1]); if (plane) { this.power = clamp(this.power - dead(L.stick[1]) * dt * 0.7, 0, 1); I.r = dead(L.stick[0]); } else { I.t = -dead(L.stick[1]); I.r = dead(L.stick[0]); }
    for (const h of [L, R]) if (h.item?.ride === this) { const at = this.group.worldToLocal(a.copy(h.pos)), G = this.grab[h.side] ??= at.clone(); I.x = clamp(I.x + dead((at.x - G.x) / 0.15, 0.06), -1, 1); I.y = clamp(I.y + dead((at.z - G.z) / 0.14, 0.06), -1, 1); } // the real stick follows your hand
    this.fire = R.buttons[0]; this.launch = L.buttons[0];
  }
  head(yaw, pitch, skill) { // flies towards a direction: rolls until it is straight above the nose, then pulls
    const t = d.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).applyQuaternion(q.copy(this.att).invert()), off = Math.acos(clamp(-t.z, -1, 1)), far = clamp((off - 0.07) / 0.25, 0, 1), roll = Math.atan2(t.x, t.y), turn = roll * far + this.roll * (1 - far);
    this.inp.x = clamp(turn * 1.8, -1, 1); this.inp.r = clamp(t.x * 4, -1, 1) * (1 - far); this.inp.y = clamp(Math.atan2(t.y, Math.max(-t.z, 0.05)) * 3.2 * (Math.abs(roll) > 1.3 ? 1 - far : 1), -0.6, 1) * skill;
  }
  wing(dt) {
    const K = this.K, I = this.inp, f = this.forward, sp = this.vel.length(), hold = clamp((sp - 18) / 40, 0, 1), up = b.set(0, 1, 0).applyQuaternion(this.att).y, right = c.set(1, 0, 0).applyQuaternion(this.att).y; if (this.dying) { I.x = this.tilt ??= rand(-0.5, 0.5); I.y = -0.25; this.power = 0.2; }
    if (!this.dying && !this.landed && Math.max(Math.abs(this.pos.x), Math.abs(this.pos.z)) > EDGE) { if (this.mine && !this.told) this.game.ui.say('Turning back', 'You reached the edge of the map', 3); this.told = true; this.head(Math.atan2(this.pos.x, this.pos.z), 0.03, 1); } else if (this.told && Math.max(Math.abs(this.pos.x), Math.abs(this.pos.z)) < EDGE - 250) this.told = false; 
    if (this.landed) { // on its wheels
      const h = this.game.world.floor(this.pos.x, this.pos.y + 0.6, this.pos.z, 12) ?? this.under(), fast = clamp((sp - 14) / 16, 0, 1); let v = this.vel.dot(d.copy(f).setY(0).normalize()); v = Math.max(0, v + (this.power * 7.5 - 0.35 - (this.power < 0.05 ? Math.min(3.2, v * 2) : 0) - 7.5 * (v / K.top) ** 2) * dt); this.yaw -= (I.x + I.r) * dt * 0.7 * clamp(v / 6, 0, 1) * (1 - fast * 0.75);
      const nose = 0.2 * (1 - fast) + (I.y > 0 ? I.y * 0.16 * fast : 0); this.pitch += (nose - this.pitch) * ease(dt, 3); this.att.setFromEuler(e.set(this.pitch, this.yaw, 0)); this.vel.set(-Math.sin(this.yaw) * v, 0, -Math.cos(this.yaw) * v); this.pos.addScaledVector(this.vel, dt); const n = this.game.world.floor(this.pos.x, h + 2, this.pos.z, 12) ?? h; if (n - h > 0.7) return this.smash(v); this.pos.y = n + K.stand; if (v > 40 && (I.y > 0.12 || v > 58)) { this.landed = false; this.vel.y = 2.5; this.pos.y += 0.25; if (this.mine) play('latch', { volume: 0.6 }); } return;
    }
    const pull = K.turn * Math.min(1.15, 52 / Math.max(sp, 34)) * hold, R = this.rate; R.x += ((I.y > 0 ? I.y : I.y * 0.55) * pull - R.x) * ease(dt, 5); R.z += (-I.x * 2.3 * hold - R.z) * ease(dt, 6); R.y += (-I.r * 0.22 * hold - R.y) * ease(dt, 4);
    if (Math.abs(I.x) < 0.04 && Math.abs(right) < 0.3 && up > 0) R.z -= right * 3 * hold * dt; // lets go of the stick: the wings come level
    this.att.multiply(q.setFromAxisAngle(AX[0], R.x * dt)).multiply(q.setFromAxisAngle(AX[2], R.z * dt)).multiply(q.setFromAxisAngle(AX[1], R.y * dt)); if (up > -0.2) this.att.premultiply(q.setFromAxisAngle(UP, right * 9.8 / Math.max(sp, 40) * 1.35 * hold * dt)); // a banked plane turns
    const slow = clamp((36 - sp) / 14, 0, 1); if (slow && f.y > -0.6) { d.crossVectors(f, UP).normalize(); this.att.premultiply(q.setFromAxisAngle(d, -slow * 0.7 * dt)); if (this.mine && slow > 0.35 && (this.warn = (this.warn ?? 0) - dt) < 0) { this.warn = 2.5; this.game.ui.say('Too slow', 'Nose down, more power', 1.8); play('beep', { volume: 0.5, rate: 0.8 }); } } this.att.normalize();
    const n = this.forward, s = Math.max(0, sp + (this.power * 9 - 9 * (sp / K.top) ** 2 - 9.8 * n.y - Math.abs(R.x) * 5) * dt); d.copy(this.vel).setLength(1).lerp(n, ease(dt, 4.5)).normalize(); if (!sp) d.copy(n); this.vel.copy(d).multiplyScalar(s); this.vel.y -= slow * 20 * dt; if (this.vel.y > 0) this.vel.y *= clamp(1 - (this.pos.y - CEILING) / 150, 0, 1); this.pos.addScaledVector(this.vel, dt);
  }
  rotor(dt) {
    const I = this.inp, g = this.game; this.spool = clamp(this.spool + (this.mine || this.pilot ? 0.42 : -0.12) * dt, 0, 1); const ready = this.spool > 0.85, h = this.under(); if (this.dying) { I.t = -1; I.x = 0.25; I.y = 0.1; this.rate.y += (3.4 - this.rate.y) * dt * 1.5; }
    if (this.landed) { this.vel.set(0, 0, 0); if (ready && I.t > 0.1) { this.landed = false; this.vel.y = 0.8; this.pos.y += 0.08; } else return; }
    q.setFromAxisAngle(UP, -this.yaw); const v = a.copy(this.vel).applyQuaternion(q), hands = Math.hypot(I.x, I.y) > 0.02, top = 0.38, out = Math.max(Math.abs(this.pos.x), Math.abs(this.pos.z)) > EDGE - 600; if (out && this.mine) { if (!this.told) g.ui.say('Edge of the map', 'Turn back', 3); this.told = true; } else this.told = false;
    const px = hands && !out ? I.y * top : clamp(v.z * -0.05, -0.28, 0.28), rz = hands && !out ? -I.x * 0.44 : clamp(v.x * 0.05, -0.28, 0.28); // let go and it stops by itself
    this.pitch += ((this.dying ? 0.12 : px) - this.pitch) * ease(dt, 2.6); this.roll += (rz - this.roll) * ease(dt, 2.8); this.rate.y += (-I.r * 1.25 - this.rate.y) * ease(dt, this.dying ? 0.1 : 3); this.yaw += this.rate.y * dt; this.att.setFromEuler(e.set(this.pitch, this.yaw, this.roll));
    const side = -9.8 * Math.tan(this.roll), ahead = 9.8 * Math.tan(this.pitch), drag = 4 / this.K.top; b.set(side, 0, ahead).applyAxisAngle(UP, this.yaw); this.vel.x += (b.x - this.vel.x * drag) * dt; this.vel.z += (b.z - this.vel.z * drag) * dt; if (out) { this.vel.x -= Math.sign(this.pos.x) * (Math.abs(this.pos.x) > EDGE - 600 ? 9 : 0) * dt; this.vel.z -= Math.sign(this.pos.z) * (Math.abs(this.pos.z) > EDGE - 600 ? 9 : 0) * dt; }
    const near = this.pos.y - h, climb = this.dying ? -13 : I.t > 0 ? I.t * (this.pos.y > CEILING * 0.6 ? 0 : 9) : I.t * (near < 9 ? 1.4 + near * 0.62 : 9); this.vel.y += (climb - this.vel.y) * ease(dt, this.dying ? 0.7 : 1.9); this.pos.addScaledVector(this.vel, dt);
  }
  touch(dt) { // the ground, trees and houses
    if (this.landed) return; const g = this.game, W = g.world, K = this.K, f = this.forward, sp = this.vel.length(), plane = K.air === 'plane', h = this.under(), high = this.pos.y - K.stand - h;
    if (high > 60) return; const floor = Math.max(h, W.floor(this.pos.x, this.pos.y + 0.8, this.pos.z, 70) ?? h), M = W.map, wet = M.pool && M.height(this.pos.x, this.pos.z) < M.pool[4] - 0.4;
    if (this.pos.y - K.stand <= floor) {
      const down = -this.vel.y, flat = Math.hypot(this.vel.x, this.vel.z); this.pos.y = floor + K.stand; if (this.dying || wet || floor - h > 30) return this.smash(sp, wet); if (plane ? down > 7 || f.y < -0.22 || Math.abs(this.roll) > 0.45 || sp < 1 : down > 7.5 || flat > 13 || Math.abs(this.roll) > 0.5) return this.smash(sp);
      if (down > 3.4) this.hurt((down - 3) * 14); if (this.wreck) return; this.landed = true; this.rate.set(0, 0, 0); play('kick', { at: this.pos, volume: 0.4 + down * 0.1, rate: 0.7, far: 8 }); if (!plane) { this.vel.set(0, 0, 0); this.pitch = this.roll = 0; this.att.setFromEuler(e.set(0, this.yaw, 0)); } else this.vel.y = 0; if (this.mine) { for (const x of Object.values(g.player.hands)) x.buzz(0.7, 90); if (this.rounds < K.belt) g.ui.say('Landed', 'Guns and rockets are full again', 3); } this.rounds = K.belt; this.pods = K.rockets ?? 0; this.hp = Math.max(this.hp, K.health * 0.6); return;
    }
    const [low, wide] = K.reach; if (plane) { d.copy(this.vel).normalize(); for (const x of [0, -wide * 0.8, wide * 0.8]) { b.set(x, 0, x ? 0 : -3.5).applyQuaternion(this.att).add(this.pos).addScaledVector(this.vel, -dt); if (W.hit(b, d, sp * dt + 0.6)) return this.smash(sp); } return; }
    if (sp > 1) { d.copy(this.vel).normalize(); if (W.hit(b.set(0, 1.2, 0).applyQuaternion(this.att).add(this.pos), d, low + sp * dt)) { if (sp > 11) return this.smash(sp); this.vel.multiplyScalar(-0.35); this.hurt(sp * 9); play('kick', { at: this.pos, volume: 1, far: 8 }); } }
    this.sweep = ((this.sweep ?? 0) + 0.7854) % 6.2832; b.set(0, 3.55, 0).applyQuaternion(this.att).add(this.pos); d.set(Math.sin(this.sweep), 0, Math.cos(this.sweep)).applyQuaternion(this.att); if (W.hit(b, d, wide)) { this.hurt(70); this.vel.addScaledVector(d, -4); play('steel', { at: this.pos, volume: 1.2, rate: 0.6, far: 14 }); play('crackwood', { at: this.pos, volume: 1.2, far: 12 }); if (this.mine) { g.player.jolt = 0.3; g.ui.say('The rotor hit something', `${Math.max(0, Math.round(this.hp / K.health * 100))}% left`, 2.5); } }
  }
  show(dt = 0) { // what spins, and how the controls move
    const P = this.part, K = this.K, I = this.inp; if (P.prop) { const on = this.landed ? Math.max(this.power, this.mine || this.pilot ? 0.25 : 0) : 1; this.spool += (on - this.spool) * ease(dt, 2); P.prop.rotation.z = (P.prop.rotation.z - this.spool * 34 * dt) % 6.2832; P.disc.material.opacity = this.spool > 0.3 ? 0.1 : 0; this.blur(P.prop, this.spool > 0.45); P.gear.visible = this.landed || this.above < 25 && this.v < 62; }
    if (P.rotor) { P.rotor.rotation.y = (P.rotor.rotation.y + this.spool * 33 * dt) % 6.2832; P.tail.rotation.x = (P.tail.rotation.x + this.spool * 90 * dt) % 6.2832; P.disc.material.opacity = this.spool > 0.5 ? 0.08 : 0; this.blur(P.rotor, this.spool > 0.7); if (this.face && this.mine && (this.tock = (this.tock ?? 0) - dt) < 0) { this.tock = 0.2; this.gauge(); } }
    if (P.stick) { P.stick.rotation.x += (I.y * 0.24 - P.stick.rotation.x) * ease(dt, 14); P.stick.rotation.z += (-I.x * 0.24 - P.stick.rotation.z) * ease(dt, 14); P.lever.rotation.x = K.air === 'plane' ? 0.45 - this.power * 0.9 : -I.t * 0.3; } if (this.blob) { this.blob.visible = this.landed; if (K.stand) this.blob.position.y = -K.stand + 0.05; }
  }
  blur(o, fast) { if (o.fast === fast) return; o.fast = fast; o.traverse(m => { if (!m.isMesh) return; m.material = m.material.clone(); m.material.transparent = fast; m.material.opacity = fast ? 0.22 : 1; m.material.depthWrite = !fast; m.castShadow = false; }); } // blades turning fast are only a shimmer
  noises(dt) {
    const K = this.K, on = this.mine || this.pilot || this.dying; if (!on && this.spool < 0.05) { this.engine?.stop(); this.engine = null; return; } this.engine ??= hum(K.air === 'heli' ? 'blades' : 'engine'); const heli = K.air === 'heli', work = heli ? 0.85 + 0.15 * Math.abs(this.inp.t) : 0.55 + this.power * 0.45; this.loud += (this.spool * work - this.loud) * ease(dt, 4);
    const D = d.copy(this.pos).sub(this.game.player.head), way = this.mine ? 0 : -this.vel.dot(D.normalize()) / 343; this.engine.set(this.mine ? null : this.pos, (this.mine ? 0.42 : 0.8) * this.loud, K.tone * (heli ? 0.35 + this.spool * 0.65 : 0.5 + this.loud * 0.55) * clamp(1 + way, 0.7, 1.45), heli ? 45 : 38);
    if (this.mine && !this.landed && K.air === 'plane') { this.rush ??= hum('wind'); this.rush.set(null, clamp(this.v / 110, 0, 1) ** 2 * 0.9, 1.5); } else if (this.rush) { this.rush.stop(); this.rush = null; }
    if ((this.tell = (this.tell ?? 0) - dt) < 0) { this.tell = 0.7; if (this.mine && this.above < 200) this.game.noise(this.pos, 220 * this.loud); }
    if (this.hp < K.health * 0.5 || this.dying) if ((this.fume = (this.fume ?? 0) - dt) < 0) { this.fume = this.dying ? 0.035 : 0.09; this.at(0, 0.3, heli ? 1.5 : -2.4, a); this.game.fx.smoke.add(a, { life: this.dying ? 3.4 : 1.8, size: 0.5, grow: 2.2, color: [0.08, 0.08, 0.08], alpha: 0.5, v: V(rand(-0.5, 0.5), 0.6, rand(-0.5, 0.5)) }); if (this.dying) this.game.fx.glow.add(a, { life: 0.35, size: 0.8, grow: 0.9, color: [2.6, 0.9, 0.2], v: this.vel.clone().multiplyScalar(0.5) }); }
    if (heli && this.spool > 0.6 && this.above < 14 && (this.dust -= dt * 9) < 0) { this.dust = 0.5; const t = rand(6.283), r = rand(3, 7); a.set(this.pos.x + Math.sin(t) * r, this.under() + 0.2, this.pos.z + Math.cos(t) * r); this.game.fx.smoke.add(a, { life: rand(0.7, 1.4), size: 0.4, grow: 2.6, color: [0.5, 0.47, 0.4], alpha: 0.13 * (1 - this.above / 14), v: V(Math.sin(t) * 7, 0.7, Math.cos(t) * 7) }); }
  }

  // ---------- Guns and rockets ----------
  chin(dt) { // the big gun under the nose turns to the exact spot you look at, and the computer works out the drop
    const g = this.game, p = g.player, C = this.K.chin, P = this.part; let yaw = 0, up = -0.12, far = 600, drop = 0;
    if (this.mine) {
      a.set(0, 0, -1).applyQuaternion(p.eyes.getWorldQuaternion(q)); this.solids.forEach(s => { s.off = true; }); const h = g.world.hit(p.head, a, 1500); this.solids.forEach(s => { s.off = false; }); c.copy(p.head).addScaledVector(a, h ? Math.max(14, h.distance) : 1200).sub(P.gun.getWorldPosition(b)); far = c.length();
      const near = Math.round(far / 20) * 20; if (this.dropAt !== near) { this.dropAt = near; this.falls = drops(this.K.cal, near, 0).drop; } drop = this.falls; c.applyQuaternion(q2.copy(this.att).invert()); yaw = clamp(Math.atan2(-c.x, -c.z), -C.yaw, C.yaw); up = Math.atan2(c.y, Math.hypot(c.x, c.z));
    }
    const s = 4.5 * dt, lead = Math.atan2(drop, far); this.look += clamp(yaw - this.look, -s, s); this.lift += clamp(clamp(up + lead, C.down, C.up) - this.lift, -s, s); this.jerk = (this.jerk ?? 0) * Math.exp(-dt * 30);
    P.chin.rotation.y = this.look; P.gun.rotation.set(this.lift, this.look, 0); P.gun.updateMatrixWorld(true); this.aimed.set(0, 0, -1).applyEuler(e.set(this.lift, this.look, 0)).applyQuaternion(this.att); P.gun.getWorldPosition(this.mark ??= V()); this.mark.addScaledVector(d.set(0, 0, -1).applyEuler(e.set(this.lift - lead, this.look, 0)).applyQuaternion(this.att), far);
    P.gun.translateZ(this.jerk);
  }
  weapons(dt) {
    const g = this.game, K = this.K, p = g.player; this.cool = Math.max(-0.05, (this.cool ?? 0) - dt); this.podCool = Math.max(0, (this.podCool ?? 0) - dt); this.aimed.set(0, 0, -1);
    if (K.air === 'heli' && this.mine) { a.set(0, 0, -1).applyQuaternion(p.eyes.getWorldQuaternion(q)).applyQuaternion(q2.copy(this.att).invert()); const y = clamp(Math.atan2(-a.x, -a.z), -0.5, 0.5), x = clamp(Math.asin(clamp(a.y, -1, 1)), -0.75, 0.3); this.aimed.set(0, 0, -1).applyEuler(e.set(x, y, 0)); } this.aimed.applyQuaternion(this.att); // the helicopter's guns follow your eyes
    if (K.chin) { (this.podAim ??= V()).copy(this.aimed); this.chin(dt); }
    if (this.pilot?.mark) this.aimed.copy(this.pilot.mark);
    if (this.mine && this.landed && K.air === 'plane') this.fire = false;
    if (this.fire && this.rounds > 0) while (this.cool <= 0) {
      this.cool += 60 / (K.fast && RULES.recoil < 1 ? K.fast : K.rate); this.rounds--; this.n = (this.n ?? 0) + 1; if (K.chin) { this.boom(); continue; } const from = K.guns[this.n % K.guns.length], at = this.at(...from), far = K.air === 'heli' ? 260 : 240, dir = b.copy(this.pos).addScaledVector(this.aimed, far).addScaledVector(d.set(0, K.air === 'heli' ? 1.2 : 0.3, 0).applyQuaternion(this.att), 1).sub(at).normalize().clone(), w = this.pilot?.wide ?? K.wide; dir.x += rand(-w, w); dir.y += rand(-w, w); dir.z += rand(-w, w); dir.normalize();
      const s = CAL[K.cal]?.v ?? 850; dir.multiplyScalar(s).add(this.vel).normalize(); g.fx.shoot(at, dir, K.cal, this.mine ? null : this.pilot, this.n % 4 ? 0 : 3); if (this.n % 2) g.fx.flash(at, dir, 1.5);
      if (this.mine) { g.stats.shots++; if (this.n % 2) play('shot', { volume: 0.55, rate: K.cal === '.50/fmj' ? 0.68 : 1.05, reverb: 0.3 }); if (this.n % 8 === 0) { g.noise(at, 260); for (const h of Object.values(p.hands)) h.buzz(0.5, 40); } } else { const far = p.head.distanceTo(at); if (this.n % 2 && far < 900) play('shot', { at, volume: 1, rate: 0.85, far: 26, delay: Math.min(1.5, far / 343) }); }
    } else if (this.fire && this.mine && !this.empty) { this.empty = true; play('click', { volume: 0.8 }); g.ui.say('Out of ammo', 'Land to fill up', 3); } if (!this.fire) this.empty = false;
    if (this.launch && !this.wasLaunch && this.pods > 0 && this.podCool <= 0) { // unguided rockets, one from each side
      this.podCool = 0.35; for (const s of [-1, 1]) if (this.pods > 0) { this.pods--; const [px, py, pz] = K.pod ?? [1.75, 0.55, -1.4], at = this.at(s * px, py, pz), dir = b.copy(this.pos).addScaledVector(this.podAim ?? this.aimed, 300).sub(at).normalize().clone(); dir.y += 0.012; dir.x += rand(-0.004, 0.004); dir.z += rand(-0.004, 0.004); const m = new THREE.Mesh(ROCKET, black); g.fx.shoot(at, dir.normalize(), '2.75in', null, 6, m); g.fx.bullets[g.fx.bullets.length - 1].v.add(this.vel); g.fx.flash(at, dir, 3); for (let i = 0; i < 5; i++) g.fx.smoke.add(a.copy(at).addScaledVector(dir, -i * 0.5), { life: 1.2, size: 0.3, grow: 1.6, color: [0.7, 0.7, 0.68], alpha: 0.3, v: dir.clone().multiplyScalar(-4) }); } play('thrower', { volume: 1, rate: 0.7 }); play('hiss', { volume: 0.7, rate: 1.4 }); g.stats.shots++; if (!this.pods) g.ui.say('Out of rockets', 'Land to fill up', 3);
    } this.wasLaunch = this.launch;
  }
  boom() { // one 30 mm shell
    const g = this.game, p = g.player, K = this.K, w = K.wide, at = V(...K.chin.muzzle).applyMatrix4(this.part.gun.matrixWorld), dir = V(rand(-w, w), rand(-w, w), rand(-w, w)).add(this.aimed).normalize(); g.fx.shoot(at, dir, K.cal, this.mine ? null : this.pilot, RULES.recoil < 1 && this.n % 4 === 0 ? 4 : 0); if (this.n % 2) g.fx.flash(at, dir, 2.4); this.jerk = 0.05;
    if (!this.mine) return; g.stats.shots++; play('shot', { volume: 0.75, rate: 0.5, reverb: 0.4 }); if (this.n % 3 === 0) { p.jolt = Math.max(p.jolt, 0.05); for (const h of Object.values(p.hands)) h.buzz(0.8, 45); } if (this.n % 8 === 0) g.noise(at, 320);
  }
  bore(out, dir) { dir.copy(this.aimed); return out.copy(this.pos).addScaledVector(dir, 6); }
  sight() { this.loaded = this.rounds > 0 ? 0 : 1; const g = this.game; if (!this.ring) { this.K.cannon = this.K.cal; super.sight(); delete this.K.cannon; } const at = this.bore(V(), d), h = !this.K.chin && g.world.hit(at, d, 1200); if (this.K.chin) at.copy(this.mark); else at.addScaledVector(d, Math.min(h ? h.distance : 1200, this.K.air === 'plane' ? 260 : 400)); this.ring.position.copy(g.player.head).add(at.sub(g.player.head).setLength(Math.min(at.length(), 60))); this.ring.material.color.set(this.rounds > 0 ? '#ffb347' : '#ff5a4a'); this.ring.visible = !g.ui.open && !(this.landed && this.K.air === 'plane'); }

  // ---------- Damage ----------
  shot(bullet, point, dir) { if (this.wreck) return; const K = this.K; this.last = bullet.from; if (this.mine && !bullet.from) return; this.game.fx.spark(point, dir); play('steel', { at: this.mine ? undefined : point, volume: 0.5, rate: 1.2, far: 12 }); if (!bullet.from) this.game.stats.hits++; const big = bullet.cal.g > 30; this.hurt(this.mine ? (this.K.air === 'heli' ? big ? 24 : 8 : big ? 32 : 13) * (LEVELS.harm[RULES.level] ?? 1) * (K.tough ?? 1) : big ? 44 : 14); if (this.mine) { this.game.player.jolt = Math.max(this.game.player.jolt, 0.12); for (const h of Object.values(this.game.player.hands)) h.buzz(0.6, 60); } }
  shell(kind) { if (!this.wreck) this.hurt(kind === 'he40' ? 160 : kind === 'he30' ? 110 : 1e3); }
  blast(from, tnt) { if (this.wreck) return; const z = Math.max(1, this.pos.distanceTo(from) - 2) / Math.cbrt(tnt); if (z < 6) this.hurt(500 / z ** 1.8); }
  hurt(n) {
    if (this.wreck || !(n > 0) || this.dying) return; this.hp -= n; if (this.hp > 0) return; if (this.landed || this.above < 4) return this.blow(); this.dying = 0.01; this.pilot?.dead?.(this); this.game.fx.explode?.(this.pos.clone(), 1.4, 0.7); play('boom', { at: this.mine ? undefined : this.pos, volume: 1, rate: 1.3, far: 40 }); // shot down: it burns and goes down
    if (this.mine) this.game.ui.say('You are going down', this.game.phone ? 'Press Bail out' : 'Press the left stick in to bail out', 5); this.game.downed?.(this);
  }
  smash(v, wet) { // into the ground
    if (this.wreck) return; const p = this.game.player, mine = this.mine, f = this.forward; if (!this.dying) { this.pilot?.dead?.(this); this.game.downed?.(this); } if (mine) { this.leave(true); p.chute = false; } this.dying = 0; this.rush?.stop(); this.rush = null; super.blow(); this.group.position.copy(this.pos); this.vel.set(0, 0, 0); if (mine && !p.dead) p.blown(900, f, wet ? 'Crashed into the water' : 'Killed in the crash');
  }
  blow() { const p = this.game.player, mine = this.mine; if (mine) this.leave(true); this.rush?.stop(); this.rush = null; super.blow(); if (mine && !p.dead) p.blown(700, this.forward, 'Killed when it blew up'); }
  remove() { this.rush?.stop(); this.rush = null; super.remove(); }
}
MAKE.heli = MAKE.plane = Craft;
const ROCKET = new THREE.CylinderGeometry(0.035, 0.035, 1.1, 8).rotateX(Math.PI / 2);

// ---------- The parachute ----------
function silk(g) {
  g.canopy?.removeFromParent(); const G = g.canopy = Royale.prototype.silk(), p = g.player; g.scene.add(G); G.age = 0;
  g.silk = dt => { if (p.chute && !p.dead) { const t = g.time; G.position.copy(p.head); G.rotation.set(Math.sin(t * 0.9) * 0.05, G.rotation.y + dt * 0.03, Math.cos(t * 0.7) * 0.05); return; } if (!G.age) { play('body', { volume: 0.7 }); g.team.catchUp(); g.touched?.(); } G.age += dt; G.position.y -= dt * 2.4; G.scale.set(1 + G.age * 0.05, Math.max(0.06, 1 - G.age * 0.42), 1 + G.age * 0.05); if (G.age > 3.4) g.unsilk(); };
  g.unsilk = () => { G.removeFromParent(); G.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); g.silk = g.unsilk = g.canopy = null; };
}

// ---------- An enemy pilot ----------
export class Ace {
  constructor(game, i) { const l = RULES.level; this.game = game; this.friend = false; this.goal = null; this.start = V(); this.turn = true; this.skill = [0.5, 0.66, 0.82, 1][l] ?? 0.66; this.wide = [0.02, 0.013, 0.008, 0.005][l] ?? 0.013; this.mode = 'hunt'; this.t = 0; this.burst = 0; this.wing = i; this.side = i % 2 ? 1 : -1; }
  struck() {} dead() { this.game.stats.kills++; }
  update(r, dt) {
    const g = this.game, p = g.player, you = p.ride, T = a.copy(you?.K.air ? you.pos : p.head), far = r.pos.distanceTo(T), f = r.forward; this.t -= dt; this.start.copy(r.pos); r.landed = false; r.power = 1; this.mark = null;
    if (you) T.addScaledVector(you.vel ?? b.copy(you.forward).multiplyScalar(you.v), clamp(far / 850, 0, 0.8)); T.y = Math.min(T.y, 850); const to = c.subVectors(T, r.pos), l = to.length(), yaw = Math.atan2(-to.x, -to.z), pitch = Math.asin(clamp(to.y / l, -1, 1)), off = f.angleTo(to), behind = you?.K.air && you.forward.dot(d.subVectors(r.pos, you.pos).normalize()) > 0.93 && far < 480;
    if (this.mode === 'hunt') {
      if (far < 110 && off < 1) { this.mode = 'pass'; this.t = rand(2.4, 4); this.to = [r.yaw + this.side * rand(0.7, 1.5), rand(0.1, 0.45)]; } else if (behind && this.t < 0 && (this.chased = (this.chased ?? 0) + dt) > 1.6 - this.skill) { this.mode = 'dodge'; this.chased = 0; this.t = rand(2, 3.6); this.to = [r.yaw + (Math.random() < 0.5 ? -1 : 1) * rand(1.3, 2.2), rand(-0.25, 0.5)]; }
      if (!behind) this.chased = 0; if (this.turn || far > 700) { r.head(yaw, pitch, 0.6 + this.skill * 0.4); if (far < 600) r.power = clamp(0.62 + ((you?.v ?? 60) + (far - 170) / 9 - r.v) / 12, 0, 1); /* stays behind you instead of flying past */ } else r.head(yaw + this.side * 1.2, clamp(pitch + 0.1, -0.3, 0.4), this.skill); // the others circle and wait for their turn
      this.burst -= dt; r.fire = this.burst > 0 && off < 0.12; if (r.fire) this.mark = to.clone().normalize(); if (this.turn && off < 0.075 && far < 460 && this.burst < -rand(0.7, 1.8) * (LEVELS.slow[RULES.level] ?? 1)) this.burst = rand(0.5, 1.3);
    } else { r.fire = false; r.head(this.to[0], this.to[1], Math.min(1, this.skill + 0.15)); if (this.t < 0) { this.mode = 'hunt'; this.t = rand(1, 2.5); this.side = -this.side; } }
    const M = g.world.map, v = r.vel, ahead = Math.max(M.height(r.pos.x, r.pos.z), M.height(r.pos.x + v.x * 2.2, r.pos.z + v.z * 2.2)), high = r.pos.y - ahead; if (high < 45 || v.y < 0 && high < 55 + r.v * r.v / 26 * (1 - Math.hypot(v.x, v.z) / Math.max(r.v, 1))) { r.fire = false; r.head(r.yaw, 0.55, 1); } // pulls up before the hills
  }
}
const height = (g, x, z) => g.world.map.height(x, z);
async function airborne(g, kind, x, z, turn, up, speed, o = {}) { const r = await park(g, kind, x, z, turn, { y: height(g, x, z) + up, ...o }); r.landed = false; r.power = 0.8; r.spool = 1; r.vel.copy(r.forward).multiplyScalar(speed); r.v = speed; return r; }
const tally = r => `${Math.round(r.v * 2.237)} mph, ${Math.max(0, Math.round(r.above * 3.281 / 10) * 10)} ft`;

export async function dogfight(g) { // fighters against fighters over the woods
  const p = g.player, n = [2, 3, 4, 5][RULES.level] ?? 3, foes = [], at = p.feet.clone(); let spare = 1, wait = 0;
  const up = async () => { const r = await airborne(g, 'p40', at.x, at.z, 0, 320, 85); r.mount(); return r; }; await up();
  for (let i = 0; i < n; i++) foes.push(await airborne(g, 'bf109', at.x + (i - (n - 1) / 2) * 130, at.z - 1500 - i * 90, 180 + rand(-12, 12), 330 + i * 35, 80, { with: { pilot: new Ace(g, i) } }));
  const left = () => foes.filter(r => !r.wreck && !r.dying); g.touched = () => { if (g.over || !left().length) return; if (spare-- > 0) { wait = 4; g.ui.say('You made it', 'Another plane is ready in a moment', 4); } else g.lost('No planes left'); };
  g.everyFrame = dt => { const l = left(); l.sort((x, y) => x.pos.distanceTo(p.head) - y.pos.distanceTo(p.head)).forEach((r, i) => { r.pilot.turn = i < ([1, 1, 2, 3][RULES.level] ?? 1); }); if (!l.length && !p.dead) g.won(); if (wait > 0 && (wait -= dt) <= 0 && !p.dead) up(); };
  g.objective = () => { const l = left(); if (!l.length) return 'Clear'; const r = l.reduce((x, y) => x.pos.distanceTo(p.head) < y.pos.distanceTo(p.head) ? x : y), h = r.pos.y - p.head.y; return `${l.length} left. ${Math.round(r.pos.distanceTo(p.head))} m ${g.bearing(r.pos)}${Math.abs(h) > 60 ? h > 0 ? ', high' : ', low' : ''}. ${p.ride ? tally(p.ride) : ''}`; };
}

export async function gunship(g) { // an Apache against a column holding the ghost town
  const w = g.world, p = g.player, at = p.feet.clone(), M = w.map, n = [2, 3, 4, 5][RULES.level] ?? 3, tanks = []; const { Crew } = await import('./tanks.js');
  class Guard extends Crew { steer() { this.way = [0, 0]; } } // these stay where they are and watch the street
  const r = await park(g, 'apache', at.x, at.z, 0); r.spool = 1; r.mount(); const spots = [...M.places].filter(s => { const l = Math.hypot(s[1] - at.x, s[2] - at.z); return l > 260 && l < 1100; }).sort(() => Math.random() - 0.5);
  for (const s of spots) { if (tanks.length >= n) break; for (let k = 0; k < 60; k++) { const x = s[1] + rand(-60, 60), z = s[2] + rand(-60, 60), y = M.height(x, z), c0 = w.cell(a.set(x, y, z)); if (c0 < 0 || w.tall[c0] || w.push(a.set(x, y, z), 2.2, 3) || w.floor(x, y + 40, z, 60) - y > 0.5) continue; tanks.push(await park(g, 't90', x, z, rand(360), { with: { pilot: new Guard(g) } })); for (let i = 0; i < 4; i++) { const t = rand(6.283), q0 = V(x + Math.sin(t) * 9, y, z + Math.cos(t) * 9), k0 = w.cell(q0); if (k0 >= 0) g.squad.add('militia', w.spot(k0, V()), { post: true }); } break; } }
  let spare = 1, wait = 0; g.touched = () => { if (!g.over && spare-- > 0) { wait = 5; g.ui.say('You made it', 'Another helicopter is on its way', 4); } };
  const left = () => tanks.filter(t => !t.wreck); g.everyFrame = dt => { if (wait > 0 && (wait -= dt) <= 0 && !p.dead) airborne(g, 'apache', at.x, at.z, 0, 45, 0).then(r => r.mount()); left().sort((x, y) => x.pos.distanceTo(p.head) - y.pos.distanceTo(p.head)).forEach((t, i) => { t.pilot.turn = i < 2; }); if (!left().length && !p.dead) g.won(); };
  g.objective = () => { const l = left(); if (!l.length) return 'Clear'; const t = l.reduce((x, y) => x.pos.distanceTo(p.head) < y.pos.distanceTo(p.head) ? x : y); return `${l.length} tank${l.length > 1 ? 's' : ''}. ${Math.round(t.pos.distanceTo(p.head))} m ${g.bearing(t.pos)}${p.ride?.K.air ? `. ${Math.max(0, Math.round(p.ride.hp / p.ride.K.health * 100))}%` : ''}`; };
}

export function strip(g, from, long = 260) { // the flattest open ground around, to take off from
  const M = g.world.map; let best = null; for (let i = 0; i < 500; i++) { const x = from.x + rand(-600, 600), z = from.z + rand(-600, 600), t = rand(6.283), H = []; if (Math.max(Math.abs(x), Math.abs(z)) > 1000) continue; let bad = 0; for (let s = 0; s <= long && !bad; s += 10) { const u = x - Math.sin(t) * s, w = z - Math.cos(t) * s; H.push(M.height(u, w)); if (g.world.trees?.near(u, w, 8) || M.pool && H[H.length - 1] < M.pool[4] + 0.5) bad = 1; } if (bad) continue; let rough = 0; for (let k = 2; k < H.length; k++) rough = Math.max(rough, Math.abs(H[k] - 2 * H[k - 1] + H[k - 2])); const s = rough * 6 + Math.max(0, H[H.length - 1] - H[0]) / 10; if (!best || s < best.s) best = { x, z, t, s, rough }; } return best;
}
export async function flight(g) { // Flight School: both of them, tanks to shoot at, nobody shoots back
  const p = g.player, w = g.world, S = strip(g, p.feet) ?? { x: p.feet.x, z: p.feet.z, t: 0 }, turn = S.t * 180 / Math.PI, side = V(Math.cos(S.t), 0, -Math.sin(S.t)), at = (x, z) => V(S.x + side.x * x - Math.sin(S.t) * z, 0, S.z + side.z * x - Math.cos(S.t) * z); let A = at(-7, -6); await park(g, 'p40', S.x, S.z, turn); const h = at(-16, -10); await park(g, 'huey', h.x, h.z, turn); const h2 = at(-34, -10); await park(g, 'apache', h2.x, h2.z, turn);
  p.spawnAt({ x: A.x, y: w.map.height(A.x, A.z), z: A.z, turn }); for (let i = 0, n = 0; i < 200 && n < 6; i++) { const t = rand(6.283), l = rand(250, 800), x = S.x + Math.sin(t) * l, z = S.z + Math.cos(t) * l; if (w.trees?.near(x, z, 9) || Math.abs(w.map.height(x + 3, z) - w.map.height(x - 3, z)) > 1.5 || w.map.pool && w.map.height(x, z) < w.map.pool[4] + 0.5 || Math.max(Math.abs(x), Math.abs(z)) > 1100) continue; await park(g, 't90', x, z, rand(360)); n++; }
  g.touched = () => {}; g.objective = () => { const r = p.ride; if (!r) return p.chute ? '' : 'Pick the helicopter or the plane'; if (!r.K.air) return ''; if (r.K.air === 'plane' && r.landed) return r.power < 0.9 ? 'Full power' : r.v < 40 ? `${Math.round(r.v * 2.237)} mph. Pull up at 90` : 'Pull up'; const l = g.rides.filter(t => t.kind === 't90' && !t.wreck); return `${tally(r)}. ${l.length} empty tanks`; };
}
