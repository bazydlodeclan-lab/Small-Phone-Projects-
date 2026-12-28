// Cars, motorcycles, tanks and mounted machine guns: how they drive, shoot, take damage and carry you
import * as THREE from 'three';
import { warm, warmAll } from './thermal.js';
import { clamp, hum, load, play, rand } from './core.js';
import { CAL } from './data.js';
import { Mover } from './world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), c = V(), d = V(), e = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion(), UP = V(0, 1, 0), DOWN = V(0, -1, 0);
const m4 = new THREE.Matrix4(), spin = x => Math.atan2(Math.sin(x), Math.cos(x)), dead = (x, z = 0.15) => Math.abs(x) < z ? 0 : (x - Math.sign(x) * z) / (1 - z);
const WILLYS = { file: 'jeep', name: 'Jeep', box: [[-0.76, 0.3, -1.6], [0.76, 1.0, 1.62]], wheels: [[-0.7, -1.16], [0.7, -1.16], [-0.78, 0.93], [0.78, 0.93]], round: 0.358, engine: [[-0.3, 0.45, -1.35], [0.3, 0.95, -0.65]], body: [0.74, [-0.95, 0, 0.95]], top: 28, back: 6, pull: 3.3, brake: 8, wind: 3.2, seat: [-0.34, 1.47, 0.38], out: [-1.35, 0.3], thick: 5, health: 260, hold: [[-0.165, 0.04], [0.165, 0.04]], tone: 1 };
// Metres, kilograms and metres a second. seat = your eyes, out = where you step off, pull = how fast it picks up speed
export const KINDS = {
  jeep: WILLYS,
  gunjeep: { ...WILLYS, name: 'Gun jeep', gun: [0, 1.46, 0.62], post: true },
  bike: { file: 'bike', name: 'Motorcycle', box: [[-0.16, 0.3, -0.95], [0.16, 0.95, 0.95]], wheels: [[-0.12, -0.69], [0.12, -0.69], [-0.12, 0.69], [0.12, 0.69]], round: 0.317, body: [0.4, [-0.5, 0.5]], top: 39, back: 1.5, pull: 5.2, brake: 8.5, wind: 0.62, lean: 0.62, seat: [0, 1.5, 0.2], out: [-0.85, 0.2], thick: 8, health: 160, tone: 1.7 },
  tank: { file: 'abrams', name: 'M1 Abrams', box: [[-1.8, 0.45, -3.9], [1.8, 1.55, 3.9]], top3: [[-1.6, 0, -2.6], [1.6, 0.85, 2.6]], wheels: [[-1.4, -2.7], [1.4, -2.7], [-1.4, 2.7], [1.4, 2.7]], body: [1.72, [-2.2, 0, 2.2]], top: 18.6, back: 8, pull: 2.4, brake: 6.5, tracks: 0.7, seat: [0.53, 1.36, 0.34], out: [-2.6, 1], thick: 1e5, health: 100, shut: true, cannon: '120mm', load: 5.5, slew: 0.75, tone: 0.55 },
  t90: { file: 't90', name: 'T-90', box: [[-1.8, 0.4, -3.2], [1.8, 1.45, 3.3]], top3: [[-1.35, 0, -1.4], [1.35, 0.8, 1.6]], wheels: [[-1.4, -2.1], [1.4, -2.1], [-1.4, 2.1], [1.4, 2.1]], body: [1.72, [-1.7, 0, 1.7]], top: 16.5, back: 1.4, pull: 1.9, brake: 6, tracks: 0.55, seat: [0.5, 1.3, 0.3], out: [-2.6, 1], thick: 1e5, health: 100, cannon: '125mm', load: 7.5, slew: 0.6, tone: 0.5 },
  post: { name: '.50 cal machine gun', gun: [0, 1.12, 0], post: true, wheels: [], thick: 40, health: 1e9 },
};
export const MAKE = {}; // helicopters and planes are made in fly.js
// How much one hit takes off a tank's 100, from the front, the side and the back
const PIERCE = { pg7: [7, 38, 70], pod: [27, 62, 100], t120: [62, 100, 100], t125: [18, 42, 65], c4: [10, 34, 55], he40: [0, 3, 8], he30: [0.2, 1.2, 2.5] };
const shade = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.filter = 'blur(6px)'; g.fillStyle = '#000'; g.fillRect(14, 14, 36, 36); return new THREE.CanvasTexture(c); })();
const under = new THREE.MeshBasicMaterial({ map: shade, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), iron = new THREE.MeshStandardMaterial({ color: 0x2b2d28, roughness: 0.6, metalness: 0.5 });

export async function park(game, kind, x, z, turn = 0, o = {}) { // puts one on the map
  const r = new (MAKE[KINDS[kind].air ?? kind] ?? Ride)(game, kind, x, z, turn, o); await r.build(); await game.world.herds.addOne(r.group); game.rides.push(r); return r;
}

export class Ride {
  constructor(game, kind, x, z, turn, o) {
    this.game = game; this.kind = kind; this.K = KINDS[kind]; this.pos = V(x, o.y ?? game.world.floor(x, game.world.map.height(x, z) + (o.high ?? 3), z, 30) ?? game.world.map.height(x, z), z); this.yaw = turn * Math.PI / 180; this.v = 0; this.pitch = this.roll = this.lean = 0; this.steer = 0; this.fall = 0; this.hp = this.K.health; this.drive = [0, 0]; this.look = 0; this.lift = 0; this.wheel = 0; this.dust = 0; this.crank = 0; this.loaded = 0; this.kick = 0; this.home = V(); this.off = this.orbit = 0; this.solids = []; this.grips = [V(), V()]; this.loud = 0; Object.assign(this, o.with);
  }
  async build() {
    const K = this.K, g = this.group = new THREE.Group(), P = this.part = {}; g.name = this.kind; g.rotation.order = 'YXZ';
    for (const f of [K.file, K.gun && 'm2']) if (f) {
      const src = (await load(`ride/${f}`)).scene;
      for (const n of src.children) { const o = new THREE.Group(); if (n.userData.at) o.position.fromArray(n.userData.at); o.rotation.order = 'YXZ'; o.add(n.clone(true)); P[f === 'm2' ? 'mg' : n.name] = o; g.add(o); }
    }
    warmAll(g, 'engine'); g.traverse(o => { if (o.isMesh) { o.receiveShadow = true; if (o.name === 'glass') { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.12; o.material.depthWrite = false; } } });
    if (P.gun && P.turret) { P.gun.position.sub(P.turret.position); P.turret.add(P.gun); }
    if (P.fork) { P.wf.position.sub(P.fork.position); P.fork.add(P.wf); }
    if (P.steer) { P.steer.rotation.set(0, 0, 0); this.axis = V(0, 0.42, 0.9).normalize(); } if (P.fork) this.axis = V(0, 0.9, 0.42).normalize();
    if (K.gun) { P.mg.position.fromArray(K.gun); const y = K.gun[1] - 0.09, low = K.file ? 0.55 : 0; const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, y - low, 12).translate(0, (y + low) / 2, 0), iron), foot = new THREE.Mesh(new THREE.CylinderGeometry(K.file ? 0.12 : 0.34, K.file ? 0.14 : 0.4, 0.05, 20).translate(0, low + 0.025, 0), iron); post.position.set(K.gun[0], 0, K.gun[2]); foot.position.copy(post.position); g.add(post, foot); this.belt = 100; this.heat = 0; }
    if (K.box) { const s = new THREE.Vector3().subVectors(V(...K.box[1]), V(...K.box[0])); this.blob = new THREE.Mesh(new THREE.PlaneGeometry(s.x * 1.75, s.z * 1.55).rotateX(-Math.PI / 2), under); this.blob.position.y = 0.03; g.add(this.blob); this.solid(K.box, () => g.matrixWorld); if (K.engine) this.solid(K.engine, () => g.matrixWorld, 1000); if (K.top3) this.solid(K.top3, () => P.turret.matrixWorld); }
    this.settle(1, true); this.game.scene.add(g); g.updateMatrixWorld(true); this.solids.forEach(s => s.set(s.of()));
  }
  solid(box, of, thick = this.K.thick) { const s = new Mover(new THREE.Box3(V(...box[0]), V(...box[1])), new THREE.Matrix4(), { ride: this, thick, of }); this.solids.push(s); this.game.world.movers.push(s); }
  remove() { this.group.removeFromParent(); this.engine?.stop(); this.engine = null; const W = this.game.world; W.movers = W.movers?.filter(m => m.ride !== this) ?? []; if (this.game.player.ride === this) this.game.player.ride = null; }
  at(x, y, z, out = V()) { return out.set(x, y, z).applyMatrix4(this.group.matrixWorld); }
  get forward() { return V(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  get mine() { return this.game.player.ride === this; }

  // ---------- Getting on and off ----------
  mount(seat = this.K.file ? 'drive' : 'gun') {
    const p = this.game.player, phone = this.game.phone; if (this.wreck || p.dead) return; if (p.ride && p.ride !== this) p.ride.leave(true); p.ride = this; this.seat = seat; this.game.ui.say(this.K.name, this.hint(seat), 7);
    for (const h of Object.values(p.hands)) if (h.item && h.item.type !== 'grip') p.letGo(h);
    if (phone) { phone.yaw = 0; phone.pitch = 0; phone.low = 0; this.off = 0; } else { this.home.copy(p.eyes.position); this.off = -e.setFromQuaternion(p.eyes.quaternion, 'YXZ').y; }
    this.orbit = 0; if (seat === 'gun') this.look = 0; this.engine ??= this.K.file && seat === 'drive' && !this.K.air ? hum('engine') : null; if (this.engine) play('latch', { volume: 0.8 }); this.carry(p); p.bodyYaw = this.yaw;
  }
  hint(seat) {
    const ph = this.game.phone; if (seat === 'gun') return ph ? 'Look to aim, hold Fire. The button in the middle gets you off' : 'Grab both handles and pull a trigger. Left stick in: get off';
    if (this.K.cannon) return ph ? 'Left thumb drives. The gun goes where you look. Fire: cannon. MG: machine gun' : 'Left stick drives. The gun goes where you look. Right trigger: cannon. Left trigger: machine gun. Left stick in: get out';
    return ph ? 'Left thumb: gas, brake and steering. The button in the middle gets you off' : 'Hold the handlebar or wheel: right trigger is gas, left trigger brakes. Or use the left stick. Left stick in: get off';
  }
  leave(quiet) {
    const p = this.game.player, K = this.K, turn = (e.setFromQuaternion(p.eyes.getWorldQuaternion(q), 'YXZ').y) * 180 / Math.PI, W = this.game.world; p.ride = null; if (this.ring) this.ring.visible = false; for (const h of Object.values(p.hands)) if (h.item?.ride) h.item = null;
    this.drive = [0, 0]; this.hand = undefined; this.was = null; if (this.engine) { this.engine.stop(); this.engine = null; play('winddown', { at: this.pos, volume: 0.4, rate: K.tone }); }
    if (!K.out) { if (this.game.phone) { p.drop = p.dropTo = p.boost ?? 0; this.at(...a.set(0, 0, 1.05).applyAxisAngle(UP, this.look), b); p.stand({ x: b.x, y: W.floor(b.x, this.pos.y + 1, b.z, 5) ?? this.pos.y, z: b.z, turn }); } return; }
    p.drop = p.dropTo = p.boost ?? 0; const [x, z] = K.out; let best = null; for (const [u, w] of [[x, z], [-x, z], [x * 0.7, -(K.box?.[0][2] ?? 0) + 0.7], [0, (K.box?.[0][2] ?? 0) - 0.8]]) { this.at(u, 0.2, w, a); const y = W.floor(a.x, this.pos.y + 1.2, a.z, 5); if (y === null) continue; a.y = y; b.copy(a); W.push(b, 1.7, 0.25); if (b.distanceTo(a) < 0.35) { best = b.clone(); break; } best ??= b.clone(); }
    p.stand({ x: best?.x ?? this.pos.x, y: best?.y ?? this.pos.y + 1, z: best?.z ?? this.pos.z, turn }); if (!quiet) this.game.team.catchUp(); if (!quiet && Math.abs(this.v) > 6) p.landed(Math.min(11, Math.abs(this.v) * 0.7)); // jumping off at speed hurts
  }
  spot(out) { // your eyes, in the world
    const K = this.K, P = this.part; if (this.seat === 'gun') { const [x, y, z] = K.gun; a.set(0, 0.44, 1.02).applyAxisAngle(UP, this.game.phone ? this.look : this.orbit); return out.set(x + a.x, y + a.y, z + a.z).applyMatrix4(this.group.matrixWorld); }
    out.fromArray(K.seat); return P.turret ? out.applyMatrix4(P.turret.matrixWorld) : out.applyMatrix4(this.group.matrixWorld);
  }
  carry(p) { // you go where the seat goes. The horizon stays level, which keeps your stomach calm
    const rig = p.rig, ph = this.game.phone; if (ph) this.home.set(0, p.eyes.position.y, 0); const home = this.home; rig.rotation.y = this.yaw + this.off; this.spot(b); c.copy(home).applyAxisAngle(UP, rig.rotation.y); rig.position.set(b.x - c.x, b.y - home.y, b.z - c.z); rig.updateMatrixWorld(true);
    p.drop = p.dropTo = (this.seat === 'gun' ? 1.6 : 1.22) - home.y; (p.go ??= V()).set(0, 0, 0); p.speed = Math.min(1, Math.abs(this.v)); p.sprint = false; p.stance = 0; p.fallSpeed = 0; p.lastHead.set(b.x, rig.position.y - p.drop, b.z);
  }

  // ---------- Your hands on it ----------
  handle(i, out) { // where the left (0) and right (1) hand hold on
    const P = this.part; if (P.mg && (this.seat === 'gun' || !this.K.file)) return out.set(i ? 0.09 : -0.09, 0.03, 0.78).applyMatrix4(P.mg.matrixWorld);
    if (P.steer) { out.set(i ? 0.222 : -0.222, 0.112, 0.215); return out.applyMatrix4(P.steer.matrixWorld); } if (P.fork) return out.set(i ? 0.295 : -0.295, 0.313, 0.27).applyMatrix4(P.fork.matrixWorld); return out.copy(this.pos);
  }
  palm(side, M) { // how a fist sits on the handle. x = right, y = back along the forearm, z = down through the fist
    const P = this.part, i = side === 'left' ? 0 : 1, spade = P.mg && (this.seat === 'gun' || !this.K.file), o = spade ? P.mg : P.steer ?? P.fork; if (spade) M.makeBasis(a.set(1, 0, 0), b.set(0, 0, 1), c.set(0, -1, 0)); else if (P.steer) M.makeBasis(a.set(1, 0, 0), b.copy(this.axis), c.set(0, -this.axis.z, this.axis.y)); else M.makeBasis(a.set(0, i ? 0.87 : -0.87, i ? -0.5 : 0.5), b.set(0, 0.5, 0.87), c.set(i ? 1 : -1, 0, 0));
    M.premultiply(m4.extractRotation(o.matrixWorld)); return M.setPosition(this.handle(i, a));
  }
  reach(h, near) {
    if (this.wreck) return; const i = h.side === 'left' ? 0 : 1, p = this.game.player, hold = type => () => { h.item = { type, ride: this }; this.was = null; play('switch', { volume: 0.4, rate: 0.6 }); }, K = this.K;
    if (this.part.mg) { const l = h.pos.distanceTo(this.handle2(i)); near(l, 0.24, () => { if (K.file && !(this.mine && this.seat === 'gun')) this.mount('gun'); hold('spade')(); }); }
    if (this.mine) { if (this.seat === 'drive' && this.axis) near(h.pos.distanceTo(this.handle(i, a)), 0.26, hold('wheel')); return; }
    if (!K.file || p.ride) return; let l = 9; for (const s of this.solids) { a.copy(h.pos).applyMatrix4(s.inv); l = Math.min(l, s.box.distanceToPoint(a)); } near(l + 0.12, K.cannon ? 0.9 : 0.4, () => this.mount('drive'));
  }
  handle2(i) { return b.set(i ? 0.09 : -0.09, 0.03, 0.78).applyMatrix4(this.part.mg.matrixWorld); }
  close(add) { // what the phone's button offers
    if (this.wreck) return; const K = this.K; if (K.file) add(K.cannon ? 'Get in the tank' : this.kind === 'bike' ? 'Ride motorcycle' : 'Drive jeep', this.at(K.seat[0], 0.9, K.seat[2], V()), K.cannon ? 3.6 : 2.4, () => this.mount('drive'), { now: true });
    if (K.gun) add('Machine gun', this.at(K.gun[0], 1, K.gun[2] + (K.file ? 1.3 : 0.6), V()), 2, () => this.mount('gun'), { now: true });
  }

  // ---------- Every frame ----------
  update(dt) {
    const g = this.game, p = g.player, K = this.K, P = this.part; if (this.wreck) return this.burn(dt); this.stick = [0, 0]; this.trigger = [false, false];
    if (this.mine && !p.dead) this.controls(dt, p); else if (this.pilot) this.pilot.update(this, dt); else { this.drive = [0, 0]; this.steer *= Math.exp(-dt * 3); }
    this.solids.forEach(s => { s.off = true; }); if (K.top) { this.roll2(dt); this.settle(dt); } this.solids.forEach(s => { s.off = false; });
    this.kick *= Math.exp(-dt * 6); this.group.position.copy(this.pos); this.group.rotation.set(this.pitch + this.kick * 0.03, this.yaw, this.roll + this.lean);
    if (K.round) for (const k of ['wf', 'wr', 'wfl', 'wfr', 'wrl', 'wrr']) if (P[k]) { this.wheel = (this.wheel + (k === 'wf' || k === 'wfl' ? this.v * dt / K.round : 0)) % 6.2832; P[k].rotation.x = -this.wheel; if (k === 'wfl' || k === 'wfr') P[k].rotation.y = this.steer; }
    if (P.steer) P.steer.quaternion.setFromAxisAngle(this.axis, this.hand ?? this.steer * 5); if (P.fork) P.fork.quaternion.setFromAxisAngle(this.axis, this.hand ?? this.steer);
    this.group.updateMatrixWorld(true); if (P.turret) this.turret(dt); if (P.mg) this.machine(dt); this.group.updateMatrixWorld(true); this.solids.forEach(s => s.set(s.of()));
    if (K.top) { this.hitPeople(); this.noises(dt); } if (this.mine && !p.dead) this.carry(p);
  }
  controls(dt, p) {
    const L = p.hands.left, R = p.hands.right, K = this.K, ph = this.game.phone, x = dead(L.stick[0]), y = -dead(L.stick[1]), on = Object.values(p.hands).filter(h => h.item?.ride === this && h.item.type === 'wheel');
    if (!ph && L.pressed(3)) return this.leave(); const round = -dead(R.stick[0]) * p.settings.turn * Math.PI / 180 * dt; if (!ph && round) { this.off += round; if (this.seat === 'gun') this.orbit += round; } if (this.seat !== 'drive') { this.drive = [0, 0]; return; }
    let gas = y, turn = -x; if (!K.cannon) { const free = h => h.item?.gun ? 0 : h.pad?.buttons?.[0]?.value ?? 0; if (!ph && free(R) > 0.1) gas = free(R); if (!ph && free(L) > 0.1) gas = -free(L); }
    if (on.length && !ph) { // turning the wheel or handlebar with your real hands
      const M = q.copy(P2(this)).invert(); let sum = 0; const now = {}; for (const h of on) { a.copy(h.pos).sub(this.hub(b)).applyQuaternion(M); const u = c.crossVectors(this.axis, V(0, 0, -1)).normalize(), w = d.crossVectors(this.axis, u); now[h.side] = Math.atan2(a.dot(w), a.dot(u)); if (this.was?.[h.side] !== undefined) sum += spin(now[h.side] - this.was[h.side]) / on.length; }
      this.was = now; const lock = this.part.fork ? 0.6 : 3.6; this.hand = clamp((this.hand ?? 0) + sum, -lock, lock); turn = this.hand / lock;
    } else { this.was = null; if (this.hand !== undefined) { this.hand *= Math.exp(-dt * 5); if (Math.abs(this.hand) < 0.02) this.hand = undefined; } }
    this.drive = [gas, turn]; if (K.cannon) this.trigger = ph ? [!!ph.down.aim, !!ph.down.fire] : [!L.item && L.buttons[0], !R.item && R.buttons[0]];
  }
  hub(out) { return (this.part.steer ?? this.part.fork).getWorldPosition(out); }
  roll2(dt) { // speed, steering and what is in the way
    const K = this.K, W = this.game.world, M = W.map, [gas, turn] = this.drive, sp = Math.abs(this.v), way = Math.sign(this.v);
    let acc = 0; if (gas && this.v * gas < -0.2) acc = -way * K.brake * Math.abs(gas); else if (gas) { const top = gas > 0 ? K.top : K.back; acc = gas * K.pull * Math.max(0, 1 - (sp / (top * Math.max(0.25, Math.abs(gas)))) ** 2); } else acc = -way * Math.min(sp / dt, 0.7 + sp * 0.06 + (K.tracks ? 1.5 : 0));
    const slope = -9.8 * Math.sin(this.pitch); if (gas || sp > 0.6) acc += slope * 0.8; this.v = clamp(this.v + acc * dt, -K.back, K.top * 1.1); if (!gas && Math.abs(this.v) < 0.15) this.v = 0;
    let rate; if (K.tracks) { rate = turn * K.tracks * (1 - 0.55 * sp / K.top); this.spinning = Math.abs(rate); if (this.v < -0.3) rate *= -1; } else { const most = Math.min(0.62, Math.atan(6.2 * K.wind / Math.max(sp, 1) ** 2)); this.steer += clamp(turn * most - this.steer, -dt * 2.2, dt * 2.2); rate = this.v / K.wind * Math.tan(this.steer); }
    if (K.lean) { this.lean += (clamp(Math.atan(this.v * rate / 9.8), -K.lean, K.lean) - this.lean) * Math.min(1, dt * 7); }
    this.yaw += rate * dt; const f = this.forward, far = this.v * dt, n = Math.max(1, Math.ceil(Math.abs(far) / 0.35)), [wide, along] = K.body; let bump = 0; const from = a.copy(this.pos).clone();
    for (let i = 0; i < n; i++) {
      this.pos.addScaledVector(f, far / n);
      for (const z of along) { b.set(this.pos.x - f.x * z, this.pos.y + Math.sin(this.pitch) * -z, this.pos.z - f.z * z); c.copy(b); if (!W.push(b, 2, wide)) continue; d.subVectors(b, c).setY(0); this.pos.x += d.x; this.pos.z += d.z; const l = d.length(); if (l > 1e-4) { bump = Math.max(bump, -d.dot(f) / l * way); if (z) this.yaw += clamp((d.x * f.z - d.z * f.x) / -z, -0.05, 0.05) * 0.5; } }
    }
    const ground = M.height(this.pos.x, this.pos.z), wet = M.pool ? M.pool[4] - 0.7 : -0.7, end = M.wide ? M.nav - 9 : M.track ?? M.nav - 2; if (ground < wet || Math.abs(this.pos.x) > end || Math.abs(this.pos.z) > end) { this.pos.copy(from); if (Math.abs(this.v) > 1 && this.mine) this.game.ui.say(ground < wet ? 'Too deep' : 'Edge of the map', '', 2); this.v = 0; }
    if (bump > 0.35) { const hard = Math.abs(this.v) * bump; if (hard > 3) { play('kick', { at: this.pos, volume: Math.min(1.4, hard / 8), rate: 0.8, far: 8 }); play('rattle', { at: this.pos, volume: Math.min(1, hard / 10), rate: 0.6, far: 6 }); this.hurt(K.cannon ? 0 : hard * hard * 0.22); if (this.mine) this.crash(hard); } this.v *= 1 - bump * (hard > 1 ? 0.92 : 0.6); }
  }
  crash(v) { const p = this.game.player; for (const h of Object.values(p.hands)) h.buzz(1, 200); p.jolt = Math.min(1, p.jolt + v / 25); if (this.K.cannon) return; if (this.kind === 'bike' ? v > 9 : v > 13) p.blown((v - (this.kind === 'bike' ? 5 : 9)) * 11, this.forward, 'Killed in the crash'); if (this.kind === 'bike' && v > 11 && this.mine) this.leave(true); }
  settle(dt, now) { // each wheel stands on the ground, the body follows softly
    const K = this.K, W = this.game.world; if (!K.wheels.length) { this.group.position.copy(this.pos); this.group.rotation.y = this.yaw; return; }
    const s = Math.sin(this.yaw), o = Math.cos(this.yaw), y = K.wheels.map(([x, z]) => { const up = Math.sin(this.pitch) * -z + Math.sin(this.roll) * x; return W.floor(this.pos.x + x * o + z * s, this.pos.y + up + 0.95, this.pos.z - x * s + z * o, 9); });
    if (y.some(v => v === null)) return; const front = (y[0] + y[1]) / 2, back = (y[2] + y[3]) / 2, mid = K.lean ? (front + back) / 2 : Math.max((front + back) / 2, (Math.max(y[0], y[3]) + Math.min(y[0], y[3])) / 2), k = now ? 1 : 1 - Math.exp(-dt * 11);
    const pitch = Math.atan2(front - back, K.wheels[2][1] - K.wheels[0][1]), roll = K.lean ? 0 : Math.atan2((y[1] + y[3] - y[0] - y[2]) / 2, K.wheels[1][0] - K.wheels[0][0]);
    if (this.pos.y > mid + 0.12 && !now) { this.fall += 9.8 * dt; this.pos.y = Math.max(mid, this.pos.y - this.fall * dt); if (this.pos.y === mid && this.fall > 3) { play('kick', { at: this.pos, volume: 0.8, rate: 0.7, far: 6 }); this.kick = 1; } } else { this.fall = 0; this.pos.y += (mid - this.pos.y) * (now ? 1 : 1 - Math.exp(-dt * 18)); this.pitch += (clamp(pitch, -0.7, 0.7) - this.pitch) * k; this.roll += (clamp(roll, -0.6, 0.6) - this.roll) * k; }
    if (now) { this.group.position.copy(this.pos); this.group.rotation.set(this.pitch, this.yaw, this.roll); }
  }
  hitPeople() {
    if (Math.abs(this.v) < 2.2) return; const K = this.K, S = this.solids[0]; for (const x of this.game.squad.list) {
      if (x.dead || x.mate || x.tied || x.vip || x.runOver > this.game.time || Math.abs(x.pos.x - this.pos.x) > 6 || Math.abs(x.pos.z - this.pos.z) > 6) continue; a.copy(x.pos).setY(x.pos.y + 0.8).applyMatrix4(S.inv); if (S.box.distanceToPoint(a) > 0.3) continue;
      x.runOver = this.game.time + 1; const dir = this.forward.multiplyScalar(Math.sign(this.v)), was = x.dead; x.by = this.pilot ? this.pilot : null; x.slide.addScaledVector(dir, Math.min(9, Math.abs(this.v) * 0.6)); const r = x.react(x.body.crash(Math.abs(this.v), !!K.cannon), dir); play('body', { at: x.pos, volume: 1.3, far: 7 }); play('kick', { at: x.pos, volume: 0.7, far: 7 }); if (r?.killed || !was && x.dead) this.game.killed(x, 'car'); if (!K.cannon) { this.v *= 0.86; this.hurt(4); }
    }
  }
  noises(dt) {
    const K = this.K, on = this.engine || this.pilot, sp = Math.abs(this.v), work = Math.min(1, sp / K.top * 0.75 + Math.abs(this.drive[0]) * 0.3 + (this.spinning ?? 0) * 0.4); if (this.pilot && !this.engine) this.engine = hum('engine'); if (!on) return; this.loud += (work - this.loud) * Math.min(1, dt * 4);
    this.engine?.set(this.mine ? null : this.pos, 0.2 + this.loud * 0.4, K.tone * (0.75 + this.loud * 1.1), K.cannon ? 26 : 12); if ((this.tell = (this.tell ?? 0) - dt) < 0) { this.tell = 0.7; if (this.mine) this.game.noise(this.pos, K.cannon ? 130 : 40 + 60 * this.loud); }
    if ((this.dust -= dt * (sp + (this.spinning ?? 0) * 6)) < 0 && this.pos.distanceTo(this.game.player.head) < 160) { this.dust = K.cannon ? 0.9 : 1.4; for (const s of [-1, 1]) { this.at(s * Math.abs(K.wheels[2][0]), 0.15, K.wheels[2][1] * (this.v < 0 ? -1 : 1), a); this.game.fx.smoke.add(a, { life: rand(0.8, 1.9), size: 0.25, grow: K.cannon ? 2.4 : 1.3, color: [0.5, 0.45, 0.37], alpha: 0.16, v: V(rand(-0.6, 0.6), rand(0.2, 0.8), rand(-0.6, 0.6)).addScaledVector(this.forward, this.v * 0.15) }); } }
    if (this.hp < K.health * 0.45 && (this.fume = (this.fume ?? 0) - dt) < 0) { this.fume = 0.12; this.at(0, 1, K.cannon ? 2.6 : -1.1, a); this.game.fx.smoke.add(a, { life: 2.4, size: 0.3, grow: 1.5, color: [0.1, 0.1, 0.1], alpha: 0.4, v: V(rand(-0.3, 0.3), 1.8, rand(-0.3, 0.3)) }); }
  }

  // ---------- The tank's guns ----------
  aimAt(point) { this.goal = (this.goal ?? V()).copy(point); }
  turret(dt) {
    const K = this.K, P = this.part, p = this.game.player, g = this.game; this.loaded = Math.max(0, this.loaded - dt); this.coax = Math.max(0, (this.coax ?? 0) - dt);
    if (this.mine && !p.dead) { a.set(0, 0, -1).applyQuaternion(p.eyes.getWorldQuaternion(q)); this.solids.forEach(s => { s.off = true; }); const h = g.world.hit(p.head, a, 1500); this.solids.forEach(s => { s.off = false; }); this.aimAt(b.copy(p.head).addScaledVector(a, h ? Math.max(12, h.distance) : 900)); }
    if (this.goal) { // the fire control computer works out the drop. The gun turns at the speed of the real one
      P.gun.getWorldPosition(b); c.subVectors(this.goal, b); const far = c.length(); c.y += 4.9 * (far / CAL[K.cannon].v) ** 2; c.applyQuaternion(this.group.getWorldQuaternion(q).invert()); const yaw = Math.atan2(-c.x, -c.z), up = clamp(Math.atan2(c.y, Math.hypot(c.x, c.z)), -0.17, 0.34), s = K.slew * dt, was = this.look; this.look = spin(this.look + clamp(spin(yaw - this.look), -s, s)); this.lift += clamp(up - this.lift, -s * 0.6, s * 0.6); this.onTarget = Math.abs(spin(yaw - this.look)) < 0.012 && Math.abs(up - this.lift) < 0.012;
      if (Math.abs(spin(this.look - was)) > s * 0.5 && (this.whir = (this.whir ?? 0) - dt) < 0) { this.whir = 0.7; play('motor', { at: this.mine ? undefined : this.pos, volume: 0.16, rate: 1.5, far: 6 }); }
    }
    this.back = Math.max(0, (this.back ?? 0) - dt * 0.9); P.turret.rotation.y = this.look; P.gun.rotation.x = this.lift; P.gun.position.z = (this.gunZ ??= P.gun.position.z) + this.back; this.group.updateMatrixWorld(true);
    if (this.mine) { if (this.trigger[1] && !this.held) this.cannon(null); this.held = this.trigger[1]; if (this.trigger[0]) this.rake(null); this.sight(); if (this.loaded > 0 && this.loaded - dt <= 0) g.ui.say('Loaded', '', 1.2); }
  }
  bore(out, dir) { const P = this.part; dir.set(0, 0, -1).applyQuaternion(P.gun.getWorldQuaternion(q)); return out.set(0, 0, this.K.file === 't90' ? -4.4 : -3.9).applyMatrix4(P.gun.matrixWorld); }
  cannon(from) {
    if (this.loaded > 0) { if (!from) play('click', { volume: 0.7 }); return false; } const g = this.game, K = this.K, at = V(), dir = V(); this.bore(at, dir); const wide = from?.wide ?? 0.0005; dir.x += rand(-wide, wide); dir.y += rand(-wide, wide) * 0.7; dir.z += rand(-wide, wide); dir.normalize();
    this.loaded = K.load; this.back = 0.35; this.kick = 1.3; const shot = g.fx.shoot(at, dir, K.cannon, from, 5); g.fx.flash(at, dir, 5); const far = g.player.head.distanceTo(at); play('blast', { at: this.mine ? undefined : at, volume: this.mine ? 1.1 : 1.4, rate: 1.25, far: 40, reverb: 1, delay: this.mine ? 0 : far / 343 });
    for (let i = 0; i < 14; i++) { const t = i / 14 * 6.28; g.fx.smoke.add(a.copy(at).addScaledVector(dir, 0.6), { life: rand(0.8, 2.2), size: 0.5, grow: 2.6, color: [0.62, 0.58, 0.52], alpha: 0.3, v: dir.clone().multiplyScalar(rand(4, 14)).add(V(Math.cos(t) * 5, Math.sin(t) * 4, Math.sin(t * 2) * 4)) }); }
    if (!from) { g.stats.shots++; g.noise(at, 500); for (const h of Object.values(g.player.hands)) h.buzz(1, 220); g.player.jolt = Math.max(g.player.jolt, 0.12); } return shot ?? true;
  }
  rake(from) { // the machine gun next to the cannon
    if (this.coax > 0) return; this.coax = 60 / 750; const g = this.game, at = V(), dir = V(); this.bore(at, dir); at.set(this.K.file === 't90' ? 0.3 : 0.38, 0.05, -0.6).applyMatrix4(this.part.gun.matrixWorld); const w = from ? 0.006 : 0.0012; dir.add(V(rand(-w, w), rand(-w, w), rand(-w, w))).normalize(); this.n = (this.n ?? 0) + 1; if (this.goal) dir.copy(c.subVectors(this.goal, at).normalize().lerp(dir, this.onTarget ? 0.2 : 1)).normalize();
    g.fx.shoot(at, dir, '7.62/fmj', from, this.n % 5 ? 0 : 3); g.fx.flash(at, dir, 1.1); play('shot', { at: from ? at : undefined, volume: from ? 1 : 0.6, rate: 0.9, far: 16, reverb: 0.5, delay: from ? g.player.head.distanceTo(at) / 343 : 0 }); if (!from) { g.stats.shots++; if (this.n % 4 === 0) g.noise(at, 170); g.player.hands.left.buzz(0.4, 25); }
  }
  sight() { // a ring where the gun points right now: green means loaded and on target
    const g = this.game; if (!this.ring) { const c = document.createElement('canvas'); c.width = c.height = 64; const t = c.getContext('2d'); t.lineWidth = 5; t.strokeStyle = '#fff'; t.beginPath(); t.arc(32, 32, 22, 0, 7); t.stroke(); t.fillStyle = '#fff'; t.beginPath(); t.arc(32, 32, 3, 0, 7); t.fill(); this.ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, depthWrite: false, transparent: true, toneMapped: false, fog: false, sizeAttenuation: false })); this.ring.scale.setScalar(0.045); this.ring.renderOrder = 13; g.scene.add(this.ring); }
    const at = this.bore(V(), d); this.solids.forEach(s => { s.off = true; }); const h = g.world.hit(at, d, 1200); this.solids.forEach(s => { s.off = false; }); const r = h ? h.distance : 1200; at.addScaledVector(d, r).y -= 4.9 * (r / CAL[this.K.cannon].v) ** 2; this.ring.position.copy(g.player.head).add(at.sub(g.player.head).setLength(Math.min(at.length(), 60))); this.ring.material.color.set(this.loaded > 0 ? '#ff8a4a' : '#7dff8a'); this.ring.visible = !g.ui.open;
  }

  // ---------- The .50 on its mount ----------
  machine(dt) {
    const g = this.game, p = g.player, P = this.part, ph = g.phone, on = Object.values(p.hands).filter(h => h.item?.ride === this && h.item.type === 'spade'); this.cool = Math.max(0, (this.cool ?? 0) - dt); this.heat = Math.max(0, this.heat - dt * 0.05); let fire = false;
    if (ph && this.mine && this.seat === 'gun') { this.look = ph.yaw; this.lift = clamp(ph.pitch, -0.5, 1.1); fire = !!ph.down.fire; }
    else if (on.length) { // the gun points away from your hands
      P.mg.getWorldPosition(b); a.set(0, 0, 0); for (const h of on) { a.add(h.pos); if (on.length === 1) a.addScaledVector(c.set(h.side === 'left' ? 0.09 : -0.09, 0, 0).applyQuaternion(P.mg.getWorldQuaternion(q)), 1); if (h.pos.distanceTo(this.handle2(h.side === 'left' ? 0 : 1)) > 0.55) { p.letGo(h); return; } fire ||= h.buttons[0]; } P.mg.getWorldPosition(b);
      a.divideScalar(on.length); c.subVectors(b, a).applyQuaternion(this.group.getWorldQuaternion(q).invert()); const k = 1 - Math.exp(-dt * 22), yaw = Math.atan2(-c.x, -c.z), up = clamp(Math.atan2(c.y, Math.hypot(c.x, c.z)) + 0.04, -0.5, 1.1); this.look = spin(this.look + spin(yaw - this.look) * k); this.lift += (up - this.lift) * k;
    }
    this.shake = (this.shake ?? 0) * Math.exp(-dt * 24); P.mg.rotation.y = this.look; P.mg.rotation.x = this.lift + this.shake * 0.35; P.mg.updateMatrixWorld(true);
    if (this.refill > 0) { if ((this.refill -= dt) <= 0) { this.belt = 100; play('boltHome', { at: this.pos, volume: 1, rate: 0.7 }); } return; } if (!fire) { this.dry = false; return; }
    if (this.belt <= 0) { if (!this.dry) { this.dry = true; this.refill = 4.5; play('rattle', { at: this.pos, volume: 0.8 }); g.ui.say('New belt', 'A few seconds', 3); } return; }
    if (this.cool > 0) return; this.cool = 60 / 520; this.belt--; this.heat = Math.min(1, this.heat + 0.012); const w = 0.0011 + this.heat * 0.0016, dir = V(rand(-w, w), rand(-w, w), -1).applyQuaternion(P.mg.getWorldQuaternion(q)).normalize(), at = V(0, 0.055, -0.9).applyMatrix4(P.mg.matrixWorld);
    g.fx.shoot(at, dir, '.50/fmj', null, this.belt % 5 ? 0 : 3); g.fx.flash(at, dir, 2); play('shot', { volume: 1, rate: 0.62, reverb: 0.9 }); g.fx.eject(b.set(0.05, -0.05, 0.1).applyMatrix4(P.mg.matrixWorld), c.set(1, 0, 0).applyQuaternion(q), 1.7, this.pos.y); this.shake = rand(0.02, 0.035); g.stats.shots++; if (this.belt % 4 === 0) g.noise(at, 260); for (const h of on) h.buzz(0.8, 55);
  }

  // ---------- Damage ----------
  shot(bullet, point, dir) { // a bullet hit the bodywork
    if (this.wreck) return; const K = this.K; if (K.thick > 1e4) { this.game.fx.spark(point, dir); play('steel', { at: point, volume: 0.5, rate: 0.7, far: 8 }); return; }
    const front = a.copy(point).applyMatrix4(this.solids[0]?.inv ?? this.group.matrixWorld).z < -0.5; this.hurt(Math.min(90, bullet.cal.dmg * (front ? 0.55 : 0.2) * (bullet.cal.g > 30 ? 2 : 1)));
  }
  shell(kind, point, dir) { // a rocket or a tank round went off against it
    if (this.wreck) return; const P = PIERCE[kind]; if (!P) return; if (!this.K.cannon) return this.hurt(kind === 'he30' ? 130 : 1e3); const f = this.group.worldToLocal(a.copy(point).addScaledVector(dir, -1)).sub(this.group.worldToLocal(b.copy(point))), on = Math.atan2(Math.abs(f.x), -f.z), side = on < 0.95 ? 0 : on < 2.3 ? 1 : 2, was = this.hp; this.hurt(P[side] * rand(0.75, 1.2));
    if (this.mine) { this.game.player.jolt = 0.8; play('ring', { volume: 0.7 }); this.game.ui.say(['Hit in the front', 'Hit in the side', 'Hit in the back'][side], `${Math.max(0, Math.round(this.hp))}% left`, 3); } else if (was > 0 && this.hp > 0 && kind !== 'he30') this.game.ui.say('Hit', 'It is still fighting. Aim at its side or back', 2.5);
    this.pilot?.struck?.(this);
  }
  blast(from, tnt) { if (this.wreck || !this.K.file) return; let l = 99; for (const s of this.solids) { a.copy(from).applyMatrix4(s.inv); l = Math.min(l, s.box.distanceToPoint(a)); } const z = Math.max(l, 0.3) / Math.cbrt(tnt); if (this.K.cannon) { if (z < 0.6) this.hurt(tnt * 6); } else if (z < 4) this.hurt(Math.min(520 / z ** 1.8, tnt * 450)); }
  hurt(n) { if (this.wreck || !this.K.file || !(n > 0)) return; this.hp -= n; if (this.hp <= 0) this.blow(); }
  blow() { // it burns out
    const g = this.game, mine = this.mine, at = this.at(0, 1.1, this.K.cannon ? 0.6 : -0.8); this.wreck = 0.01; if (this.ring) { this.ring.removeFromParent(); this.ring = null; } if (mine) { const p = g.player; this.leave(true); if (this.K.cannon) p.blown(95, this.forward); } this.engine?.stop(); this.engine = null; this.pilot?.dead?.(this); this.v = 0;
    g.blast(this.K.cannon ? 'barrel' : 'gas', at); const soot = new Map(); this.group.traverse(o => { if (o.isMesh && o !== this.blob) { let m = soot.get(o.material); if (!m) { m = warm(o.material.clone(), 'burnt'); m.color.multiplyScalar(0.12); m.roughness = 1; m.metalness = 0; soot.set(o.material, m); } o.material = m; } });
    if (this.part.turret && this.pilot) { const T = this.part.turret; this.toss = { v: V(rand(-2, 2), rand(9, 13), rand(-2, 2)), w: V(rand(-1.5, 1.5), rand(-1, 1), rand(-1.5, 1.5)) }; g.scene.attach(T); T.rotation.order = 'XYZ'; const W = g.world; W.movers = W.movers.filter(m => m !== this.solids[1]); this.solids.length = 1; } // the ammunition blows the turret off
    g.blown?.(this);
  }
  burn(dt) {
    this.wreck += dt; const g = this.game, T = this.toss && this.part.turret; if (this.solids[0]) this.solids[0].set(this.group.matrixWorld);
    if (T && !this.toss.still) { this.toss.v.y -= 9.8 * dt; T.position.addScaledVector(this.toss.v, dt); T.rotation.x += this.toss.w.x * dt; T.rotation.z += this.toss.w.z * dt; const y = g.world.floor(T.position.x, T.position.y + 2, T.position.z, 60) ?? this.pos.y; if (this.toss.v.y < 0 && T.position.y < y + 0.35) { T.position.y = y + 0.3; T.rotation.set(rand(-0.3, 0.3), T.rotation.y, rand(2.8, 3.4)); this.toss.still = true; play('kick', { at: T.position, volume: 1.4, rate: 0.5, far: 14 }); play('steel', { at: T.position, volume: 0.8, rate: 0.35, far: 14 }); } }
    if (this.wreck > 90 || (this.dust -= dt) > 0) return; this.dust = 0.09; const far = this.pos.distanceTo(g.player.head); if (far > 500) return; const big = this.K.cannon ? 1.7 : 1; this.at(rand(-0.5, 0.5), 1.2 * big, rand(-1, 1) * big, a); g.fx.smoke.add(a, { life: rand(3, 5), size: 0.6 * big, grow: 1.6 * big, color: [0.07, 0.07, 0.07], alpha: 0.5, v: V(rand(-0.4, 0.4), rand(2, 3.4), rand(-0.4, 0.4)) }); if (this.wreck < 50) g.fx.glow.add(a, { life: rand(0.3, 0.6), size: 0.7 * big, grow: 0.9, color: [2.6, rand(0.7, 1.1), 0.2], v: V(rand(-0.3, 0.3), rand(1, 2.2), rand(-0.3, 0.3)) }); if (this.wreck % 2.4 < 0.1) play('hiss', { at: this.pos, volume: 0.4, rate: 0.5, far: 6 });
  }
}
const P2 = r => r.group.getWorldQuaternion(new THREE.Quaternion());

// ---------- Wiring for the game: one list, a few questions ----------
export const Rides = {
  clear(g) { g.unsilk?.(); g.player.chute = false; g.touched = g.downed = null; for (const r of g.rides ?? []) { r.ring?.removeFromParent(); r.remove(); if (r.toss) r.part.turret.removeFromParent(); } g.rides = []; g.player.ride = null; },
  update(g, dt) { for (const r of [...g.rides]) { r.update(dt); r.group.visible = r.mine || r.pos.distanceTo(g.player.head) < (r.K.air ? 2600 : r.K.cannon ? 900 : 380); } g.silk?.(dt); },
  async near(g, at, kinds, close = 7, wide = 16) { // finds level, open ground close by
    const w = g.world, H = w.map.height; for (const kind of kinds) for (let i = 0; i < 40; i++) {
      const t = rand(6.283), d = rand(close, wide + i * 0.4), x = at.x + Math.sin(t) * d, z = at.z + Math.cos(t) * d, y = H(x, z); if (w.map.wide || w.map.nav > Math.max(Math.abs(at.x), Math.abs(at.z))) { const k = w.cell(a.set(x, y, z)); if (k < 0 || w.tall[k]) continue; }
      if (w.map.pool && y < w.map.pool[4] + 0.3 || Math.abs(H(x + 1.5, z) - H(x - 1.5, z)) + Math.abs(H(x, z + 1.5) - H(x, z - 1.5)) > 1.3 || w.push(a.set(x, y, z), 2, kind === 'bike' ? 1.1 : KINDS[kind].air ? 6.5 : 2.2) || g.rides.some(r => r.pos.distanceTo(a.set(x, y, z)) < 5) || close > 5 && !w.clear(b.set(x, y + 1.5, z), c.set(at.x, H(at.x, at.z) + 1.6, at.z))) continue; await park(g, kind, x, z, rand(360)); break;
    }
  },
  async place(g, id) { // what stands around on each map
    const w = g.world, p = g.player.feet, spots = w.map.places; if (id === 'woods' || id === 'ghost') { await this.near(g, p, ['jeep', 'bike']); for (const s of spots.filter(s => Math.hypot(s[1] - p.x, s[2] - p.z) > 120).sort(() => Math.random() - 0.5).slice(0, 6).map((s, i) => [s, i])) await this.near(g, a.set(s[0][1], 0, s[0][2]).clone(), [s[1] ? ['jeep', 'bike', 'gunjeep'][Math.floor(rand(3))] : 'huey'], 5, s[1] ? 30 : 60); }
    if (id === 'royale') { const s = g.match.places[Math.floor(rand(g.match.places.length))]; await this.near(g, a.set(s.x, 0, s.z).clone(), ['huey'], 5, 50); } if (id === 'royale') for (const s of g.match.places) await this.near(g, a.set(s.x, 0, s.z).clone(), [['jeep', 'bike', 'gunjeep'][Math.floor(rand(3))]], 5, 24);
    if (id === 'valley') { const t = g.player.bodyYaw; await this.near(g, a.set(p.x + Math.sin(t) * 20, p.y, p.z + Math.cos(t) * 20).clone(), ['jeep', 'bike'], 2, 9); } // behind you, out of the line of fire
    if (id === 'compound' || id === 'beach') await this.near(g, p, ['jeep', 'bike'], 6, 14);
    if (id === 'hold') { await park(g, 'post', -3.6, 38.5, 180); await park(g, 'post', 3.6, 38.5, 180); }
  },
};
