// You: hands, holsters, grabbing, reloading, walking, wounds and first aid
import * as THREE from 'three';
import { Viewer, warmAll } from './thermal.js';
import { load, play, clamp, lerp, rand } from './core.js';
import { BOMBS, GEAR, WEAR, RULES, wearKg, magKg } from './data.js';
import { Body, FIT, ITEMS, NAMES, headCaps } from './body.js';
import { Arm, FIST, hold, rake, reach, rod, ready as readyHands } from './hands.js';
import { Ghillie } from './ghillie.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const a = V(), b = V(), c = V(), q = Q(), m = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);

// Where things sit on your body, measured from your eyes: right, up, forward (metres)
const SLOTS = {
  primary: { p: [0.1, -0.42, 0.17], dir: [-0.62, -0.76, 0.16], up: [0.5, -0.3, 0.8], reach: 0.2 },
  back: { p: [0.17, -0.14, -0.17], dir: [-0.42, -0.9, -0.06], up: [-0.3, 0.1, -0.95], reach: 0.24 },
  side: { p: [0.22, -0.72, 0.0], dir: [0.02, -1, 0.12], up: [0, 0.1, 1], reach: 0.2 },
  knife: { p: [-0.21, -0.68, 0.04], dir: [0, -1, 0.1], up: [0, 0, 1], reach: 0.15 },
  bomb1: { p: [0.17, -0.5, 0.12], dir: [0, 0, 1], up: [0, 1, 0], reach: 0.12 },
  viewer: { p: [0.1, -0.65, 0.2], dir: [0.1, -1, 0.1], up: [0, 0.1, 1], reach: 0.13 },
  bomb2: { p: [-0.2, -0.34, 0.12], dir: [0, 0, 1], up: [0, 1, 0], reach: 0.11 },
  rifleMag: { p: [-0.13, -0.46, 0.15], reach: 0.17 },
  pistolMag: { p: [-0.17, -0.66, 0.15], reach: 0.14 },
};
// Lying down, your chest is on the ground: the same things sit beside you instead. Right, height above the ground, forward (metres)
const LYING = {
  primary: { p: [0.36, 0.05, -0.08], dir: [0.06, 0, 1], up: [1, 0.1, 0], reach: 0.22 },
  back: { p: [0.15, 0.3, -0.24], dir: [-0.16, -0.22, -1], up: [0, 1, -0.2], reach: 0.3 },
  side: { p: [0.25, 0.12, -0.5], dir: [0, -0.1, -1], up: [0, 1, 0], reach: 0.24 },
  knife: { p: [-0.25, 0.12, -0.5], dir: [0, -0.1, -1], up: [0, 1, 0], reach: 0.18 },
  bomb1: { p: [0.27, 0.1, -0.3], dir: [0, 0, 1], up: [0, 1, 0], reach: 0.14 },
  viewer: { p: [-0.3, 0.06, 0.34], dir: [0, 0, 1], up: [0, 1, 0], reach: 0.15 },
  bomb2: { p: [-0.3, 0.1, 0.12], dir: [0, 0, 1], up: [0, 1, 0], reach: 0.14 },
  rifleMag: { p: [-0.27, 0.11, -0.1], reach: 0.2 },
  pistolMag: { p: [-0.27, 0.11, -0.32], reach: 0.16 },
};
const SPARE = V(), HIP = V(), SPIN = Q();
const local = (d, y, x = 0) => new THREE.Matrix4().makeTranslation(x / 100, y / 100, -d / 100);
function kitItem(name) { // tourniquet, chest seal, splint and painkiller, built from simple shapes
  const g = new THREE.Group(), mat = (color, roughness = 0.8) => new THREE.MeshStandardMaterial({ color, roughness }), add = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
  if (name === 'tourniquet') { add(new THREE.TorusGeometry(0.075, 0.012, 6, 30).scale(1, 1, 1.7), mat(0x17181a)); g.rod = add(new THREE.CylinderGeometry(0.005, 0.005, 0.1, 8).rotateZ(Math.PI / 2), mat(0x222326, 0.4), 0, 0.093); add(new THREE.BoxGeometry(0.03, 0.012, 0.045), mat(0x2c2d30), 0, 0.083); add(new THREE.BoxGeometry(0.022, 0.004, 0.036), mat(0xa62a1c), 0.052, 0.072); }
  if (name === 'seal') { add(new THREE.CylinderGeometry(0.07, 0.07, 0.003, 28), new THREE.MeshStandardMaterial({ color: 0xcfd8dc, roughness: 0.25, transparent: true, opacity: 0.75 })); add(new THREE.CylinderGeometry(0.02, 0.02, 0.006, 16), mat(0x2f6fa8, 0.4)); }
  if (name === 'splint') { for (const x of [-0.045, 0.045]) add(new THREE.BoxGeometry(0.012, 0.34, 0.055), mat(0xd9772b, 0.6), x); for (const y of [-0.12, 0, 0.12]) add(new THREE.BoxGeometry(0.115, 0.03, 0.075), mat(0x24262a), 0, y); }
  if (name === 'pain') { add(new THREE.CylinderGeometry(0.009, 0.009, 0.1, 14), mat(0xe8e6dc, 0.4)); add(new THREE.CylinderGeometry(0.0095, 0.0095, 0.025, 14), mat(0xc7452c, 0.4), 0, -0.05); }
  return g;
}

class Hand {
  constructor(side) { this.side = side; this.pos = V(); this.turn = Q(); this.last = V(); this.vel = V(); this.buttons = []; this.was = []; this.stick = [0, 0]; this.item = null; this.live = false; this.fistQ = Q(); this.aimQ = Q(); this.base = new THREE.Matrix4(); this.arm = new Arm(side); this.model = this.arm.group; this.squeeze = 0; }
  pressed(i) { return this.buttons[i] && !this.was[i]; }
  released(i) { return !this.buttons[i] && this.was[i]; }
  buzz(power, ms) { this.pad?.hapticActuators?.[0]?.pulse?.(power, ms); }
}

const magHold = g => `${g.id}.${g.magType.drum ? g.cap : 'mag'}`; // every magazine, shell and round has its own fitted hold
function clicker() { // the hand-squeezed firing device for charges
  const g = new THREE.Group(), M = (color, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness }), add = (geo, m, x, y, z, turn = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = turn; g.add(o); };
  add(new THREE.CapsuleGeometry(0.014, 0.075, 6, 14).scale(1, 1, 1.35), M(0x3c4630), 0, 0, 0); add(new THREE.BoxGeometry(0.016, 0.07, 0.007), M(0x2b3223), 0, 0.012, 0.027, 0.18); add(new THREE.TorusGeometry(0.02, 0.0022, 8, 20), M(0x8d8f90, 0.3), 0, 0.045, 0.014, 1.2); add(new THREE.CylinderGeometry(0.0022, 0.0022, 0.05, 8), M(0x111111), 0, -0.072, 0); return g;
}

export class Player {
  constructor(game) {
    this.game = game;
    this.rig = new THREE.Group(); this.rig.add(game.camera); game.scene.add(this.rig);
    this.eyes = new THREE.Object3D(); this.rig.add(this.eyes);
    this.head = V().set(0, 1.6, 0); this.feet = V(); this.lastHead = V(); this.speed = 0; this.fallSpeed = 0;
    this.bodyYaw = 0; this.facing = Q(); this.prone = false; this.laid = {}; this.body = new THREE.Object3D(); game.scene.add(this.body);
    this.wear = { ...WEAR }; this.life = new Body(this.wear); this.hurtAt = -99; this.jolt = 0; this.ammo = {}; this.pick = 0; this.stance = 0; this.drop = 0; this.dropTo = 0; this.boost = 0; this.stride = 0;
    this.hands = { left: new Hand('left'), right: new Hand('right') };
    for (let i = 0; i < 2; i++) {
      const ray = game.renderer.xr.getController(i), grip = game.renderer.xr.getControllerGrip(i);
      this.rig.add(ray, grip);
      ray.addEventListener('connected', e => { const h = this.hands[e.data.handedness]; if (!h) return; h.ray = ray; h.grip = grip; h.pad = e.data.gamepad; h.live = true; ray.userData.hand = h; });
      ray.addEventListener('disconnected', () => { const h = ray.userData.hand; if (h) { this.letGo(h); h.live = false; h.model.visible = false; } });
    }
    this.viewer = new Viewer(game); this.guns = {}; this.loose = []; this.bombs = {}; this.settings = { aim: 0, turn: 110, ...JSON.parse(localStorage.getItem('shooter-settings') ?? '{}') };
  }
  save() { localStorage.setItem('shooter-settings', JSON.stringify(this.settings)); }
  async ready() {
    await readyHands(); for (const h of Object.values(this.hands)) { await h.arm.ready(); warmAll(h.model, 'hand'); h.model.visible = false; this.game.scene.add(h.model); }
    this.knife = (await load('acc/kabar')).scene; this.game.scene.add(this.knife);
    await this.viewer.ready(); this.bombModels = {}; for (const k in BOMBS) if (BOMBS[k].file) this.bombModels[k] = k === 'clicker' ? clicker() : (await load(`acc/${BOMBS[k].file}`)).scene;
    for (const s of ['bomb1', 'bomb2']) { this.bombs[s] = new THREE.Group(); this.game.scene.add(this.bombs[s]); }
    const gauze = (await load('gear/gauze')).scene; this.kitModels = { gauze, bandage: gauze }; for (const k of ['tourniquet', 'seal', 'splint', 'pain']) this.kitModels[k] = kitItem(k);
    for (const k in this.kitModels) { this.kitModels[k].visible = false; this.game.scene.add(this.kitModels[k]); }
    this.gear = {}; for (const [k, p, s] of [['torso', [0, -0.445, 0.055], [1, 1, 1]], ['vest', [0, -0.37, 0.068], [1.2, 1, 1.24]], ['plates', [0, -0.35, 0.07], [1.05, 1, 1.03]], ['pouch', [-0.12, -0.63, -0.17], [0.85, 0.85, 0.85]]]) { const g = (await load(`gear/${k}`)).scene, o = this.gear[k] = k === 'torso' ? g : g.clone(true); o.position.set(...p); o.scale.set(...s); o.rotation.y = Math.PI; this.body.add(o); }
    this.gear.torso.traverse(o => { o.frustumCulled = false; }); this.ghillie = new Ghillie(this.game.scene);
  }

  upperArm(side, elbow) { // turn the torso's own upper arm so it ends at the elbow
    const T = this.gear?.torso; if (!T) return; const b = T.getObjectByName(side === 'left' ? 'armL' : 'armR'), d = T.worldToLocal(V().copy(elbow)).sub(b.position), long = d.length();
    b.quaternion.setFromUnitVectors(V().set(side === 'left' ? 1 : -1, -0.08, -0.066).normalize(), d.normalize()); b.scale.set(long / 0.212, 1.1, 1.1);
  }

  // which hand is doing what with a gun
  holder(gun, as = 'grip') { return Object.values(this.hands).find(h => h.item?.gun === gun && h.item.type === as); }
  other(h) { return this.hands[h.side === 'left' ? 'right' : 'left']; }
  letGo(h) { if (h.strike) this.endStrike(h);
    const it = h.item; h.item = null;
    if (!it) return;
    if (it.type === 'grip') { it.gun.rest = null; it.gun.squeeze = 0; const o = this.other(h); if (o.item?.gun === it.gun) o.item = null; it.gun.held = false; it.gun.travel = 0; it.gun.opened = false; it.gun.lampOff = true; play('switch', { volume: 0.4, rate: 0.6 }); this.game.letGoGun?.(it.gun, h); }
    if (it.type === 'bolt') it.gun.shut();
    if (it.type === 'carry' && !it.loot) it.shape.removeFromParent();
    if (it.type === 'mag') {
      if (h.pos.distanceTo(this.slotPoint(it.gun.cat === 'pistol' ? 'pistolMag' : 'rifleMag', a)) < 0.2) { this.ammo[it.gun.slot]?.push(it.rounds); it.shape.removeFromParent(); play('switch', { volume: 0.4, rate: 0.5 }); } // back in the pouch
      else this.toss(it.shape, h.vel, null, { gun: it.gun, rounds: it.rounds });
    }
    if (it.type === 'bomb') this.throwBomb(h, it);
  }
  toss(shape, vel, fuse, mag, bomb) { this.game.scene.add(shape); const e = { mag, bomb, o: shape, v: vel.clone(), spin: V().set(Math.random() * 5, Math.random() * 3, 0), age: 0, fuse }; this.loose.push(e); if (bomb && !this.ghost) this.game.match?.tossed?.(bomb, shape.position, vel); return e; }
  throwBomb(h, it) { // the lever flies off when you let go, then the fuse burns
    const B = BOMBS[it.kind], back = this.slotPoint(it.slot, a).distanceTo(h.pos) < 0.14;
    if (back && !it.armed) { it.shape.removeFromParent(); this.wear.bombs[it.slot]++; play('switch', { volume: 0.4 }); return; }
    if (it.kind === 'c4') { this.toss(it.shape, h.vel, null, null, 'c4').sticky = true; this.charges = (this.charges ?? 0) + 1; return; }
    if (it.kind === 'clicker') { it.shape.removeFromParent(); return; }
    const e = this.toss(it.shape, h.vel, it.armed ? B.fuse : null, null, it.kind);
    if (it.armed) { play('lever', { at: h.pos, volume: 0.7, far: 1.5 }); const l = it.shape.getObjectByName('lever'); if (l) { l.removeFromParent(); } }
  }

  // ---------- Grabbing ----------
  get sight() { // how easy you are to spot: 1 = standing in plain clothes
    const v = this.speed ?? 0, lit = !this.game.goggles.on && Object.values(this.guns).some(g => g?.held && g.lamp > 1); return [1, 0.55, 0.3][this.stance] * (v > 4 ? 1.6 : v > 0.4 ? 1.1 : 0.75) * (this.wear.cloak === 'ghillie' ? v < 0.5 ? 0.28 : v < 2 ? 0.6 : 0.85 : 1) * (lit ? 2 : 1) * (1 - [0, 0.45, 0.7][this.stance] * (this.game.world.map.grass?.(this.feet.x, this.feet.z) ?? 0)); // tall grass hides you when you are down in it
  }
  slot(name) { return (this.prone ? LYING : SLOTS)[name]; }
  slotPoint(name, out) {
    if (this.ride?.K.air) return out.copy(this.body.position).setY(-900); // your guns are stowed away while you fly
    if (this.prone) { const p = LYING[name].p; return out.set(p[0], 0, -p[2]).applyQuaternion(this.facing).add(this.body.position).setY(this.feet.y + (name === 'back' ? Math.max(p[1], this.head.y - this.feet.y - 0.06) : p[1])); }
    return out.fromArray(SLOTS[name].p).setZ(-SLOTS[name].p[2]).applyMatrix4(this.body.matrixWorld);
  }
  grab(h) {
    const o = this.other(h), gun = o.item?.type === 'grip' ? o.item.gun : null, found = [];
    const palm = h.pos, near = (d, r, f) => { if (d < r) found.push([d / r, f]); };
    if (gun) {
      gun.group.updateMatrixWorld();
      const at = M => rod({ M }, h.side, b).applyMatrix4(gun.group.matrixWorld);
      if (!gun.pump && !gun.still) near(Math.min(palm.distanceTo(gun.point('c')), palm.distanceTo(at(this.boltAt(gun, h.side)))) * (gun.locked || !gun.chamber && gun.mag ? 0.5 : 1), gun.cat === 'pistol' ? 0.12 : 0.13, () => { h.item = { type: 'bolt', gun, from: this.along(gun, palm) }; gun.grabBolt(); h.item.base = gun.travel; });
      const s = this.supportAt(gun, h.side, gun.cat === 'pistol' || gun.upright ? 0 : clamp((-this.along(gun, palm) + rod(hold(`${gun.id}.support`, h.side), h.side, c).z) * 100, ...reach(gun.id)));
      near(palm.distanceTo(at(s.M)), gun.cat === 'pistol' ? 0.13 : 0.16, () => { h.item = { type: 'support', gun, slide: s.slide, from: this.along(gun, palm), base: gun.travel }; });
    }
    const weakArm = this.life.arm(h.side) > 1; // a broken arm can only hold small things
    for (const s of weakArm ? ['side'] : ['primary', 'back', 'side']) { const g = this.guns[s]; if (g && !g.held) near(palm.distanceTo(this.slotPoint(s, a)), this.slot(s).reach, () => { g.held = true; g.group.visible = true; h.item = { type: 'grip', gun: g }; g.group.visible = true; h.smooth = null; play('switch', { volume: 0.5, rate: 0.7 }); }); }
    const mag = name => near(palm.distanceTo(this.slotPoint(name, a)) * (gun && gun.needsMag() ? 0.6 : 1.15), this.slot(name).reach, () => {
      const g = name === 'pistolMag' ? this.guns.side : gun && gun.cat !== 'pistol' ? gun : this.lastLong ?? this.guns.primary ?? this.guns.back; if (!g) return;
      const pouch = this.ammo[g.slot]; if (!pouch.length && !this.endless) { this.game.ui.say('No magazines left', g.name, 2); return; }
      const rounds = this.endless ? g.tube ? 1 : g.cap : pouch.splice(pouch.indexOf(Math.max(...pouch)), 1)[0]; // the fullest one first
      h.item = { type: 'mag', gun: g, rounds, shape: g.roundsOn(g.magShape.clone(true), rounds) }; this.game.scene.add(h.item.shape); play('switch', { volume: 0.4, rate: 0.5 });
    });
    if (!this.guns.primary || this.guns.primary.held || gun || this.prone) mag('rifleMag');
    mag('pistolMag');
    near(palm.distanceTo(this.slotPoint('knife', a)), this.slot('knife').reach, () => { if (![h, o].some(k => k.item?.type === 'knife')) { h.item = { type: 'knife' }; play('knife', { volume: 0.6 }); } });
    if (this.viewer.have && !this.viewer.hand) near(palm.distanceTo(this.slotPoint('viewer', a)), this.slot('viewer').reach, () => { h.item = { type: 'viewer' }; play('switch', { volume: 0.5, rate: 0.9 }); });
    for (const s of ['bomb1', 'bomb2']) { const kind = this.wear.bombs?.[s + 'Kind']; if (kind && kind !== 'none') near(palm.distanceTo(this.slotPoint(s, a)), this.slot(s).reach, () => this.takeBomb(h, s, kind)); }
    this.game.reach?.(h, near); // things lying around on this map, such as the weapon wall
    for (const e of this.loose) if (e.bomb && !e.stuck && !e.ghost) near(palm.distanceTo(e.o.position), 0.2, () => { this.loose = this.loose.filter(x => x !== e); h.item = { type: 'bomb', kind: e.bomb, shape: e.o, slot: 'bomb1', armed: !!e.fuse, age: e.age }; }); // quick enough to throw it back
    for (const e of this.loose) if (e.mag && !h.item) near(palm.distanceTo(e.o.position), 0.22, () => { this.loose = this.loose.filter(x => x !== e); h.item = { type: 'mag', gun: e.mag.gun, rounds: e.mag.rounds, shape: e.o }; play('switch', { volume: 0.4 }); }); // pick it up off the ground
    if (found.length) { found.sort((x, y) => x[0] - y[0])[0][1](); h.buzz(0.4, 25); if (h.item?.type === 'grip' && h.item.gun.cat !== 'pistol') this.lastLong = h.item.gun; }
  }
  takeBomb(h, slot, kind) {
    if (kind === 'c4' && this.charges && !Object.values(this.hands).some(k => k.item?.kind === 'clicker') && this.other(h).item?.kind !== 'c4') kind = 'clicker'; // charges are out: you get the clicker
    else if (!this.armory && this.wear.bombs[slot] < 1) { this.game.ui.say(`No ${BOMBS[kind].name.toLowerCase()} left`, '', 2); return; } else if (!this.armory) this.wear.bombs[slot]--;
    const shape = this.bombModels[kind].clone(true); this.game.scene.add(shape); h.item = { type: 'bomb', kind, slot, shape }; play('click', { volume: 0.4 });
    if (!this.told?.[kind]) { (this.told ??= {})[kind] = true; this.game.ui.say(BOMBS[kind].name, BOMBS[kind].text, 3); }
  }
  // where the wrist goes on the gun for the bolt and for the support hand (in the gun's own space)
  boltAt(gun, side) {
    const x = gun.c[2] ?? 0, how = gun.cat === 'pistol' || gun.id === 'uzi' ? 'slide' : Math.abs(x) < 1 ? 'tee' : (x > 0) === (side === 'left') ? 'over' : 'hook', M = local(gun.c[0], gun.c[1], x); M.elements[14] += gun.slid ?? 0;
    if (gun.knob) M.premultiply(new THREE.Matrix4().makeTranslation(0, gun.knob.position.y, 0).multiply(new THREE.Matrix4().makeRotationZ(gun.knob.rotation.z)).multiply(new THREE.Matrix4().makeTranslation(0, -gun.knob.position.y, 0)));
    const H = hold(how, side); M.pose = H.h; return M.multiply(H.M);
  }
  supportAt(gun, side, slide = 0) {
    if (gun.upright) { const H = hold('post', side); return { M: local(gun.u[0], gun.u[1]).multiply(H.M), h: H.h, slide: 0 }; }
    const H = hold(`${gun.id}.support`, side), M = new THREE.Matrix4().makeTranslation(0, 0, -slide / 100 + (gun.pump ? gun.slid ?? 0 : 0)).multiply(H.M); return { M, h: H.h, slide };
  }
  along(gun, p) { return a.copy(p).applyMatrix4(m.copy(gun.group.matrixWorld).invert()).z; } // position along the barrel

  // ---------- Every frame ----------
  update(dt, frame) {
    const g = this.game, space = g.renderer.xr.getReferenceSpace(), pose = frame?.getViewerPose(space);
    if (pose) { this.eyes.matrix.fromArray(pose.transform.matrix); this.eyes.matrix.decompose(this.eyes.position, this.eyes.quaternion, this.eyes.scale); }
    else { this.eyes.position.copy(g.camera.position); this.eyes.quaternion.copy(g.camera.quaternion); }
    for (const h of Object.values(this.hands)) {
      h.was = h.buttons; if (!h.live) continue;
      const P = h.pad?.buttons ?? []; h.buttons = [...P].map(x => x.pressed); h.squeeze = P[0]?.value ?? 0; h.touch = !!(P[0]?.touched || h.squeeze > 0.02 || P[0]?.pressed); h.fist = P[1]?.value ?? 0; const x = h.pad?.axes ?? []; h.stick = x.length > 2 ? [x[2], x[3]] : [x[0] ?? 0, x[1] ?? 0];
    }
    this.move(dt);
    this.rig.updateMatrixWorld(true);
    this.head.setFromMatrixPosition(this.eyes.matrixWorld); this.feet.set(this.head.x, this.rig.position.y - this.drop, this.head.z);
    // body follows where you look, with some delay
    const e = new THREE.Euler().setFromQuaternion(this.eyes.getWorldQuaternion(q), 'YXZ').y;
    let t = (e - this.bodyYaw) % (Math.PI * 2); if (t > Math.PI) t -= Math.PI * 2; if (t < -Math.PI) t += Math.PI * 2;
    this.bodyYaw += t * Math.min(1, dt * (Math.abs(t) > 0.7 ? 7 : 1.5));
    this.body.position.copy(this.head).add(a.set(Math.sin(this.bodyYaw) * 0.09, 0, Math.cos(this.bodyYaw) * 0.09)); 
    const H = this.head.y - this.feet.y, down = clamp((0.72 - H) / 0.2, 0, 1); this.prone = this.prone ? H < 0.8 : H < 0.7; this.facing.setFromAxisAngle(UP, this.bodyYaw); // lying down, your body stretches out behind your head
    this.body.quaternion.copy(this.facing).multiply(q.setFromAxisAngle(a.set(1, 0, 0), -down * (Math.PI / 2 - Math.asin(clamp((H - 0.15) / 0.7, 0, 0.8))))); this.body.position.y -= down * 0.13; this.body.updateMatrixWorld(true);
    for (const h of Object.values(this.hands)) if (h.live) {
      h.last.copy(h.pos); h.grip.getWorldPosition(h.pos); h.grip.getWorldQuaternion(h.fistQ); h.ray.getWorldQuaternion(h.aimQ); h.base.compose(h.pos, h.fistQ, ONE);
      // a real grip leans back from the barrel by its own angle, so the barrel is placed from the handle in your fist, not from the menu pointer
      a.set(0, 0, -1).applyQuaternion(h.fistQ).applyQuaternion(q.copy(h.aimQ).invert()); const e = Math.atan2(a.y, -a.z) * 180 / Math.PI, k = h.item?.type === 'grip' ? clamp(rake(h.item.gun.id), 12, 28) : 18, tip = Math.abs(e) < 8 ? 0 : clamp(e, 20, 80) - (90 - k);
      h.turn.copy(h.aimQ).multiply(q.setFromAxisAngle(a.set(1, 0, 0), (tip + this.settings.aim) * Math.PI / 180));
      h.vel.lerp(a.subVectors(h.pos, h.last).divideScalar(Math.max(dt, 0.004)), 0.4);
    }
    const sent = this.hands.right; if (!g.ui.open && sent.live) g.team.button(!!sent.buttons[3], dt, sent.pos, a.set(0, 0, -1).applyQuaternion(sent.turn));
    if (this.hands.left.live && this.hands.left.pressed(7) || this.hands.left.pressed(8)) g.ui.open ? g.mission && !g.over && g.ui.hide() : g.ui.show();
    if (!this.dead && !g.ui.open) this.act(dt);
    else for (const h of Object.values(this.hands)) if (h.live && !h.item?.gun && h.released(1)) this.letGo(h);
    for (const s in this.guns) { const gun = this.guns[s]; gun.settle(dt); if (gun.held) this.aim(gun, dt); else this.stow(gun, s); if (gun.lampOff) { gun.lamp = 0; gun.lampOff = false; } gun.shine(g); }
    this.stowKnife(); this.viewer.update(dt); this.stowBombs(); this.layMags();
    this.drawHands(dt); this.ghillie?.update(this, g.time); this.moveLoose(dt);
    this.living(dt);
  }

  act(dt) {
    const g = this.game;
    for (const h of Object.values(this.hands)) {
      if (!h.live) continue;
      const o = this.other(h);
      if (h.pressed(1) && !h.item) this.grab(h);
      if (h.released(1)) { h.door?.letGo(); this.letGo(h); }
      this.medical(h, dt);
      const it = h.item, gun = it?.gun;
      if (it?.type === 'grip') {
        const steady = o.item?.gun === gun && o.item.type === 'support';
        if (h.pressed(4)) { const s = gun.dropMag(); if (s) { this.toss(s, h.vel.clone().add(a.set(0, -0.6, 0)), null, s.userData.mag); h.buzz(0.4, 30); } }
        if (h.pressed(5)) { gun.mode = (gun.mode + 1) % gun.modes.length; play('switch', { volume: 0.7 }); h.buzz(0.3, 15); }
        const brace = { shoulder: gun.cat !== 'pistol' && gun.world(c.set(0, gun.g[1] / 100 + 0.04, 0), c).distanceTo(b.set(h.side === 'left' ? -0.14 : 0.14, -0.2, -0.02).applyMatrix4(this.body.matrixWorld)) < 0.3, low: this.stance === 2 || this.life.down, rest: !!gun.rest, shake: this.life.shake + this.life.arm(h.side), left: h.side === 'left' };
        gun.squeeze = h.squeeze; if (gun.trigger(h.buttons[0], dt, g, steady || !!gun.rest, brace)) { const k = Math.min(1, 0.5 + gun.ballistics.kick * 0.3), ms = Math.min(40 + gun.ballistics.kick * 30, 33000 / gun.rpm); h.buzz(k, ms); if (steady) o.buzz(k * 0.7, ms * 0.8); }
      } else if (it?.type === 'support') {
        if (h.pressed(0) && gun.nextLamp()) h.buzz(0.3, 15);
        if (gun.lens) { if (h.pressed(4)) { gun.adjustZero(-100); h.buzz(0.2, 10); } if (h.pressed(5)) { gun.adjustZero(100); h.buzz(0.2, 10); } }
        if (gun.pump && gun.pull(it.base + this.along(gun, h.pos) - it.from, g)) h.buzz(0.6, 30);
      } else if (it?.type === 'bolt') { if (gun.pull(it.base + this.along(gun, h.pos) - it.from, g)) h.buzz(0.6, 30); }
      else if (it?.type === 'mag') {
        const H = hold(magHold(gun), h.side); m.copy(h.base).multiply(FIST[h.side]).multiply(new THREE.Matrix4().copy(H.M).invert()).multiply(new THREE.Matrix4().makeTranslation(-gun.low.x, -gun.low.y, -gun.low.z)); m.decompose(it.shape.position, it.shape.quaternion, a);
        if (gun.held && gun.needsMag() && it.shape.position.distanceTo(gun.world(gun.home, b)) < (gun.tube ? 0.11 : this.prone ? 0.14 : 0.1) && gun.insertMag(it.rounds)) { it.shape.removeFromParent(); h.item = null; h.buzz(0.7, 40); this.holder(gun)?.buzz(0.4, 30); }
      } else if (it?.type === 'bomb') {
        const H = hold(it.kind, h.side), M = new THREE.Matrix4().copy(h.base).multiply(FIST[h.side]).multiply(new THREE.Matrix4().copy(H.M).invert()); M.decompose(it.shape.position, it.shape.quaternion, a);
        if (it.armed && it.age !== undefined && (it.age += dt) > BOMBS[it.kind].fuse) { h.item = null; it.shape.removeFromParent(); g.blast(it.kind, h.pos.clone()); }
        else if (h.pressed(0) && it.kind === 'clicker') { play('click', { volume: 1 }); h.buzz(0.5, 40); this.detonate(); }
        else if (h.pressed(0) && it.kind !== 'c4' && !it.armed) { it.armed = true; play('pin', { volume: 0.7 }); h.buzz(0.5, 40); this.other(h).buzz(0.4, 40); const pin = it.shape.getObjectByName('pin'); if (pin) pin.visible = false; }
      } else if (it?.type === 'knife') {
        if (h.pressed(5) && !h.strike) { it.reverse = !it.reverse; play('switch', { volume: 0.5 }); h.buzz(0.3, 15); }
        if (h.pressed(0) && !h.strike) this.attack(h);
        const point = V().set(0, 0, it.reverse ? 1 : -1).applyQuaternion(h.fistQ), tip = V().copy(h.pos).addScaledVector(point, 0.2), v = h.vel.length();
        if (h.strike) { this.striking(h, dt); continue; }
        if (v > 1.1 && !(h.swing > g.time)) { const d = V().copy(h.vel).normalize(); if (g.stab(tip, d, d.dot(point) > 0.7 ? 'stab' : 'slash')) { h.swing = g.time + 0.5; h.buzz(1, 80); } }
        if (v > 3 && !(h.woosh > g.time)) { play('knife', { volume: 0.25 }); h.woosh = g.time + 0.6; }
      } else if (!it && h.pressed(4)) g.ui.show();
    }
  }

  // Knife attack on the trigger. Someone unaware, from behind: a neck stab. Otherwise your grip and hand motion decide: blade down stabs,
  // blade forward slashes, or stabs if you are pushing forward or they are a bit too far away. Where you point your hand is what you go for
  attack(h) {
    const g = this.game, it = h.item, ahead = V().set(0, 0, -1).applyQuaternion(h.turn), aim = V().copy(h.pos).addScaledVector(ahead, 0.35), look = V().set(0, 0, -1).applyQuaternion(this.eyes.getWorldQuaternion(q)).setY(0).normalize(); let who = null, near = 1.3;
    for (const x of g.squad.list) {
      if (x.dead || x.mate) continue; const to = V().subVectors(x.pos, this.feet), up = Math.abs(to.y), l = to.setY(0).length(); if (l > near || up > 1 || l > 0.3 && to.normalize().dot(look) < 0.4) continue;
      if (g.world.clear(V().copy(this.head), V().copy(x.frame().neck))) { near = l; who = x; }
    }
    const S = h.strike = { t: 0, who, from: V().copy(h.pos), side: V().crossVectors(look, UP).multiplyScalar(h.side === 'right' ? 1 : -1), look }; play('knife', { volume: 0.4 });
    if (!who) { S.kind = it.reverse ? 'stab' : 'slash'; S.free = V().copy(aim).addScaledVector(look, 0.15); }
    else {
      const f = who.frame(), behind = f.fwd.dot(V().subVectors(who.pos, this.feet).setY(0).normalize()) > 0.35;
      if (behind && who.unaware && !who.body.down) { S.kind = 'takedown'; who.held = 0.001; }
      else {
        let best = null, d = 9; for (const [part, , p1, p2] of who.caps()) { const p = V().copy(p1); if (p2) p.lerp(p2, part === 'neck' ? 0.8 : 0.5); const l = p.distanceTo(aim) - (behind && part === 'neck' ? 0.6 : 0); if (l < d) { d = l; best = p; } }
        S.spot = best.sub(who.pos); const forward = h.vel.dot(look), across = Math.abs(h.vel.dot(S.side));
        S.kind = it.reverse ? across > 1.4 ? 'slash' : 'stab' : forward > 0.8 && forward > across || near > 0.95 ? 'stab' : 'slash';
      }
    }
    S.time = { takedown: 1.5, stab: 0.5, slash: 0.45 }[S.kind];
  }
  striking(h, dt) { // plays the attack: the blade goes to the target by itself, then back to your hand
    const g = this.game, S = h.strike, x = S.who, was = S.t / S.time; S.t += dt; const u = S.t / S.time, ease = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, f = x?.frame();
    const T = S.kind === 'takedown' ? V().copy(f.neck).lerp(f.head, 0.35).addScaledVector(S.side, 0.05) : S.free ?? V().copy(S.spot).add(x.pos), to = V().subVectors(T, this.head).normalize(), tip = V(), blade = V();
    if (S.kind === 'slash') { const k = ease((u - 0.2) / 0.5); tip.copy(T).addScaledVector(S.side, 0.3 - 0.6 * k).addScaledVector(UP, 0.12 - 0.24 * k).addScaledVector(to, -0.02); blade.copy(to).addScaledVector(S.side, 0.5 - k); }
    else if (S.kind === 'stab') { const k = ease((u - 0.2) / 0.25) - ease((u - 0.6) / 0.3), over = h.item.reverse; blade.copy(to); if (over) blade.addScaledVector(UP, -1.1); blade.normalize(); tip.copy(T).addScaledVector(blade, -0.28 + 0.36 * k); }
    else { const k = ease((u - 0.25) / 0.12) - ease((u - 0.72) / 0.15); blade.copy(S.side).multiplyScalar(-0.6).addScaledVector(UP, 0.12).addScaledVector(S.look, 0.8).normalize(); tip.copy(T).addScaledVector(blade, -0.2 + 0.17 * k); x.held = Math.max(x.held, S.t); }
    blade.normalize(); const reach = V().copy(tip).addScaledVector(blade, -0.17), k = ease(u / 0.2) * (1 - ease((u - 0.8) / 0.2));
    h.show = { pos: V().lerpVectors(h.pos, reach, k), blade, k };
    const hit = { takedown: 0.36, stab: 0.42, slash: 0.45 }[S.kind];
    if (was < hit && u >= hit && x && !x.dead) {
      if (S.kind === 'takedown') { h.buzz(1, 160); g.fx.bleed(T, blade.clone()); play('flesh', { at: T, volume: 1 }); }
      else { const way = S.kind === 'slash' ? to : blade, from = V().copy(T).addScaledVector(way, -0.45), c = x.test(from, way, 0.75); if (c) { g.blade(x, c, S.kind === 'slash' ? V().copy(S.side).multiplyScalar(-0.6).add(to).normalize() : V().copy(way), S.kind); h.buzz(1, 90); } }
    }
    if (S.kind === 'takedown' && was < 0.85 && u >= 0.85 && !x.dead) g.takedown(x, V().copy(S.look).negate());
    if (u >= 1) this.endStrike(h);
  }
  endStrike(h) { const x = h.strike?.who; if (x && !x.dead) x.held = 0; h.strike = h.show = null; h.swing = this.game.time + 0.35; }

  aim(gun, dt) { // put the gun in the hand and point it
    const h = this.holder(gun); if (!h) { gun.held = false; if (gun.slot.startsWith('hand')) this.game.ground.toGround(gun); return; }
    const s = this.holder(gun, 'support'), turn = Q().copy(h.turn), G = rod(hold(`${gun.id}.grip`, h.side), h.side), up = V().set(0, 1, 0).applyQuaternion(h.turn), long = gun.cat !== 'pistol';
    const line = (from, to, world, up) => { const A = new THREE.Matrix4().lookAt(V(), V().subVectors(to, from).normalize(), UP), B = new THREE.Matrix4().lookAt(V(), world, up); return Q().setFromRotationMatrix(B.multiply(A.invert())); };
    if (s && long && s.pos.distanceTo(h.pos) > 0.1) turn.copy(line(G, rod(this.supportAt(gun, s.side, s.item.slide), s.side), V().subVectors(s.pos, h.pos).normalize(), up)); // two hands: the line between them sets the direction
    if (long) this.restGun(gun, h, s, turn, G, line, dt);
    const heavy = gun.cat === 'pistol' ? 40 : gun.rest ? 30 : clamp(s ? 105 / gun.weight : 48 / gun.weight, 5, 32); // heavy guns swing slower
    if (!h.smooth) h.smooth = turn.clone(); h.smooth.slerp(turn, 1 - Math.exp(-dt * heavy)); if (gun.cat === 'pistol' && !s) h.smooth.copy(turn);
    // your aim wanders when you are hurt, out of breath, or holding too much with one arm
    const L = this.life, t = this.game.time, w = (0.0009 + L.shake * 0.02 + L.arm(h.side) * 0.02 + (s ? L.arm(s === this.hands.left ? 'left' : 'right') * 0.012 : gun.cat === 'pistol' ? 0.001 : Math.max(0, gun.weight - 2.5) * 0.0022)) * (s ? 0.6 : 1) * (gun.rest ? 0.12 : this.stance === 2 || L.down ? 0.45 : this.stance ? 0.75 : 1);
    const beat = Math.sin(t * L.pulse * 0.1047) ** 8 * 0.0011 * clamp((L.pulse - 60) / 90, 0, 1);
    const wx = (Math.sin(t * 1.7) + Math.sin(t * 2.9 + 1) * 0.6 + Math.sin(t * 7.3) * 0.2) * w + beat, wy = (Math.sin(t * 1.3 + 2) + Math.sin(t * 3.4) * 0.5 + Math.sin(t * 8.1) * 0.2) * w;
    const o = gun.group; o.quaternion.copy(h.smooth).multiply(q.setFromEuler(new THREE.Euler(wx, wy, 0)));
    const kick = SPIN.setFromEuler(new THREE.Euler(gun.up + gun.climb, gun.side - gun.drift, gun.roll)), far = gun.rest ? 0 : 1 / Math.max(1, (Math.abs(gun.up) + gun.climb) / 0.14); // a long burst moves your hand only so far
    const lift = V().subVectors(G, gun.pivot); lift.copy(lift).applyQuaternion(kick).sub(lift).multiplyScalar(far).applyQuaternion(o.quaternion); o.quaternion.multiply(kick);
    if (gun.rest) o.position.copy(gun.rest.at).sub(SPARE.copy(gun.rest.foot).applyQuaternion(o.quaternion)); else o.position.copy(h.pos).add(lift).sub(SPARE.copy(G).applyQuaternion(o.quaternion));
    o.position.add(a.set(0, 0, Math.min(gun.back, 0.09) * (gun.rest ? 0.7 : 1)).applyQuaternion(o.quaternion));
    o.updateMatrixWorld(true);
  }
  // Legs or the front of the gun set down on the ground, a wall or a box: it stays there and turns around that point
  restGun(gun, h, s, turn, G, line, dt) {
    const L = gun.legs, w = this.game.world, root = V().copy(h.pos).sub(SPARE.copy(G).applyQuaternion(turn)), spot = p => V().copy(p).applyQuaternion(turn).add(root);
    const under = p => { a.copy(p).y += 0.16; const t = w.hit(a, b.set(0, -1, 0), 0.9); return t && t.face.normal.y ** 2 > 0.3 ? t.point.y : null; };
    if (L) { const p = spot(V().set(0, L[1] / 100, -L[0] / 100)), y = gun.rest ? gun.rest.at.y : under(p), gap = y === null ? 9 : p.y - y; if (gun.bipod.out < 1 && gap < L[2] / 100 + 0.12) { gun.bipod.out = 1; play('legs', { volume: 0.6 }); } else if (gun.bipod.out > 0 && gap > L[2] / 100 + 0.3 && gun.id !== 'awm') { gun.bipod.out = 0; play('legs', { volume: 0.4, rate: 1.2 }); } }
    const legs = L && gun.bipod.out > 0.5, foot = legs ? V().set(0, (L[1] - L[2]) / 100, -L[0] / 100) : V().set(0, gun.under ??= gun.belly(), -(gun.upright ? gun.u[0] : gun.f[0]) / 100), p = spot(foot);
    if (!gun.rest) {
      const y = under(p); if (y === null || p.y - y > (legs ? 0.035 : 0.015) || p.y - y < -0.15) return;
      gun.rest = { at: V().set(p.x, y, p.z), foot, legs: !!legs, front: s?.pos.y ?? null }; play('click', { volume: 0.5, rate: 0.6 }); h.buzz(0.25, 30); s?.buzz(0.25, 30);
    }
    const R = gun.rest; if (s && R.front === null) R.front = s.pos.y; if (!s) R.front = null;
    if (R.legs !== !!legs || p.y - R.at.y > (s ? 0.1 : 0.24) || s && s.pos.y - R.front > 0.12 || h.pos.y - R.at.y > 0.75) { gun.rest = null; return; } // picked up
    const to = V().subVectors(R.at, h.pos), far = V().subVectors(R.foot, G).length(), off = to.length() - far; if (Math.abs(off) > 0.035) { to.setY(0).normalize(); R.at.addScaledVector(to, -(off - Math.sign(off) * 0.035)); const y = under(R.at); if (y === null || Math.abs(y - R.at.y) > 0.12) { gun.rest = null; return; } R.at.y = y; } // drag it along
    turn.copy(line(G, R.foot, V().subVectors(R.at, h.pos).normalize(), V().set(0, 1, 0).applyQuaternion(h.turn).lerp(UP, R.legs ? 0.85 : 0.5).normalize()));
  }
  detonate() { for (const e of this.loose) if (e.bomb === 'c4') { e.boom = true; } }
  place(o, name, grip) { // hang something on the body
    const s = this.slot(name), M = new THREE.Matrix4().lookAt(V(), a.set(s.dir[0], s.dir[1], -s.dir[2]), b.set(s.up[0], s.up[1], -s.up[2]));
    o.quaternion.setFromRotationMatrix(M).premultiply(this.facing); o.position.copy(this.slotPoint(name, a)).sub(grip.applyQuaternion(o.quaternion));
  }
  stow(gun, slot) { this.place(gun.group, slot, V().set(0, gun.g[1] / 100, -gun.g[0] / 100)); gun.group.updateMatrixWorld(true); }
  stowKnife() { // the blade is in line with the handle in your fist
    const o = this.knife, h = Object.values(this.hands).find(k => k.item?.type === 'knife'), grip = SPARE.set(0, 0.0, -0.075); o.visible = !this.game.ui.flat;
    if (!h) { this.place(o, 'knife', grip); return; }
    const F = this.knifeFrame(h), H = hold(this.bladeHold(h), h.side), M = new THREE.Matrix4().compose(F.p, F.q, ONE).multiply(FIST[h.side]).multiply(new THREE.Matrix4().copy(H.M).invert()); if (h.side === 'left') M.multiply(new THREE.Matrix4().makeRotationZ(Math.PI)); M.decompose(o.position, o.quaternion, a); // the left hand is the right one mirrored: turned half around, the sharp edge faces the same way again
  }
  bladeHold(h) { return h.item.reverse ? 'blade.back' : 'blade'; }
  knifeFrame(h) { // the fist while holding the knife. During an attack it leaves your real hand for a moment
    const F = { p: V().copy(h.show?.pos ?? h.pos), q: Q().copy(h.fistQ) }; if (h.show) F.q.slerp(Q().setFromUnitVectors(a.set(0, 0, h.item.reverse ? 1 : -1).applyQuaternion(F.q), h.show.blade).multiply(F.q), h.show.k); return F;
  }
  stowBombs() {
    for (const s of ['bomb1', 'bomb2']) {
      const G = this.bombs[s], kind = this.wear.bombs?.[s + 'Kind'], show = kind && this.bombModels[kind] && (this.armory || this.wear.bombs[s] > 0) ? kind : ''; G.visible = !this.game.ui.flat;
      if (G.kind !== show) { G.kind = show; G.clear(); if (show) G.add(this.bombModels[show].clone(true)); } this.place(G, s, SPARE.set(0, 0, 0)); G.quaternion.multiply(q.setFromAxisAngle(a.set(0, 1, 0), 0.4));
    }
  }
  layMags() { // lying down, your next magazines are on the ground by your left side
    const long = Object.values(this.guns).find(g => g?.held && g.cat !== 'pistol') ?? this.lastLong ?? this.guns.primary ?? this.guns.back;
    for (const [name, g] of [['rifleMag', long], ['pistolMag', this.guns.side]]) {
      const G = this.laid[name] ??= this.game.scene.add(new THREE.Group()).children.at(-1), n = this.prone && g && !g.belt && !this.game.ui.flat ? this.endless ? 2 : Math.min(2, this.ammo[g.slot]?.length ?? 0) : 0, key = n ? g.id + g.cap + n : ''; G.visible = n > 0;
      if (G.key !== key) { G.key = key; G.clear(); for (let i = 0; i < n; i++) { const o = g.roundsOn(g.magShape.clone(true), g.cap); o.position.set(-0.05 * i, 0.02, 0.02 * i); o.rotation.set(0, 0.25 * i, Math.PI / 2); G.add(o); } }
      if (n) { G.position.copy(this.slotPoint(name, a)).setY(this.feet.y); G.quaternion.copy(this.facing); }
    }
  }
  drawHands(dt) {
    for (const k in this.kitModels) this.kitModels[k].visible = false;
    for (const h of Object.values(this.hands)) {
      h.model.visible = h.live && !this.game.ui.flat && !this.game.away; if (!h.live) continue; if (this.game.phone && h.item?.type === 'viewer') { h.model.visible = false; this.upperArm(h.side, V().set(-0.27, -0.45, 0.05).applyMatrix4(this.body.matrixWorld)); continue; } // on the phone your own arm would fill the picture
      const it = h.item, gun = it?.gun, W = new THREE.Matrix4(), side = h.side; let pose, key = it?.type ?? 'none';
      if (it?.type === 'grip') { const H = hold(`${gun.id}.grip`, side); W.multiplyMatrices(gun.group.matrixWorld, H.M); const f = h.touch ? H.h.slice(3, 6).map((x, i) => Q().slerpQuaternions(x, H.i[i], h.squeeze)) : H.o; pose = [...H.h.slice(0, 3), ...f, ...H.h.slice(6)]; key += gun.id; }
      else if (it?.type === 'support' && gun.held) { const S = this.supportAt(gun, side, it.slide); W.multiplyMatrices(gun.group.matrixWorld, S.M); pose = S.h; key += gun.id; }
      else if (it?.ride) { it.ride.palm(side, W).multiply(FIST[side]); pose = hold('knife', side).h; }
      else if (it?.type === 'bolt' && gun.held) { const B = this.boltAt(gun, side); W.multiplyMatrices(gun.group.matrixWorld, B); pose = B.pose; }
      else {
        const F = it?.type === 'knife' ? this.knifeFrame(h) : null; if (F) W.compose(F.p, F.q, ONE); else W.copy(h.base); W.multiply(FIST[side]);
        pose = it?.type === 'mag' ? hold(magHold(it.gun), side).h : it?.type === 'bomb' ? hold(it.kind, side).h : it?.type === 'knife' ? hold(this.bladeHold(h), side).h : it?.type === 'viewer' || h.fist > 0.4 ? hold('knife', side).h : hold('relax', side).h;
        const grab = this.other(h).strike, M = { position: V(), quaternion: Q() };
        if (!it && grab?.kind === 'takedown') { W.decompose(M.position, M.quaternion, a); const f = grab.who.frame(), k = Math.min(1, grab.t * 5) * clamp((grab.time - grab.t) * 5, 0, 1); M.position.lerp(V().copy(f.head).addScaledVector(f.look, 0.16).addScaledVector(f.up, -0.05), k); M.quaternion.slerp(Q().setFromRotationMatrix(new THREE.Matrix4().lookAt(V(), V().copy(grab.side).addScaledVector(grab.look, -0.25), V().copy(grab.look))), k); W.compose(M.position, M.quaternion, ONE); } // the free hand covers the mouth
        if (h.treat) { W.decompose(M.position, M.quaternion, a); this.treatPose(h, M); W.compose(M.position, M.quaternion, ONE); pose = hold('open', side).h; key = 'treat'; }
      }
      const k = side === 'left' ? -1 : 1, shoulder = V().set(0.213 * k, -0.217, 0.091).applyMatrix4(this.body.matrixWorld), out = HIP.set(0.55 * k, -1, 0.35).applyQuaternion(this.facing);
      h.arm.move(W, pose, key, dt, shoulder, out); this.upperArm(side, h.arm.elbow);
    }
  }
  moveLoose(dt) { // dropped magazines and thrown flashbangs
    this.loose = this.loose.filter(e => {
      e.age += dt;
      if (e.fuse && e.age > e.fuse || e.boom && !e.ghost) { e.o.removeFromParent(); this.game.blast(e.bomb, e.o.position.clone()); if (e.bomb === 'c4') this.charges--; return false; }
      if (e.age > 40 && e.bomb !== 'c4') { e.o.removeFromParent(); return false; }
      if (e.stuck) { if (!e.door) return true; if (e.door.gone) { e.door = null; e.stuck = false; e.v.set(0, 0, 0); return true; } e.door.leaf.localToWorld(e.o.position.copy(e.on)); e.o.quaternion.copy(e.door.leaf.getWorldQuaternion(q)).multiply(e.onQ); return true; }
      if (e.rest) return true;
      e.v.y -= 9.8 * dt; const l = e.v.length() * dt, d = a.copy(e.v).normalize(), w = l > 0.0001 && this.game.world.hit(e.o.position, d, l + 0.03);
      if (w && e.sticky) { const n = b.copy(w.face.normal); if (n.dot(d) > 0) n.negate(); e.stuck = true; e.door = w.mover?.door; e.o.position.copy(w.point).addScaledVector(n, 0.012); e.o.quaternion.setFromUnitVectors(UP, n); play('click', { at: e.o.position, volume: 0.8, far: 2 }); if (e.door) { e.on = e.door.leaf.worldToLocal(e.o.position.clone()); e.onQ = e.door.leaf.getWorldQuaternion(q).invert().multiply(e.o.quaternion.clone()); } return true; }
      if (w) {
        const n = b.copy(w.face.normal); if (n.dot(d) > 0) n.negate(); const s = e.v.dot(n); e.v.addScaledVector(n, -1.35 * s).multiplyScalar(0.55); if (s < -0.8) play('click', { at: e.o.position, volume: 0.5, far: 1.5, rate: 0.6 }); e.spin.multiplyScalar(0.5);
        if (e.v.length() < 0.35 && n.y > 0.5) { e.rest = !e.fuse; e.v.set(0, 0, 0); e.spin.set(0, 0, 0); e.o.position.copy(w.point).addScaledVector(n, 0.02); if (!e.fuse) e.o.rotation.set(0, e.o.rotation.y, Math.PI / 2); }
      } else e.o.position.addScaledVector(e.v, dt);
      e.o.rotateX(e.spin.x * dt); e.o.rotateY(e.spin.y * dt);
      return true;
    });
  }

  // ---------- Walking ----------
  move(dt) {
    const L = this.hands.left, R = this.hands.right, w = this.game.world, rig = this.rig, still = this.game.ui.open; // with the menu open you stay where you are
    const headNow = () => this.eyes.getWorldPosition(V());
    const dead = (x, z = 0.15) => Math.abs(x) < z ? 0 : (x - Math.sign(x) * z) / (1 - z); if (this.ride && !this.dead) return; // it carries you
    if (!this.dead) {
      const turn = still ? 0 : dead(R.stick[0]) * (this.scoping ? 0.25 : 1);
      if (turn) { const p = headNow(), an = -turn * this.settings.turn * Math.PI / 180 * dt; rig.position.sub(p).applyAxisAngle(UP, an).add(p); rig.rotation.y += an; rig.updateMatrixWorld(true); }
      if (this.scoping) { const g = this.scoping; g.zoom = clamp(g.zoom * Math.exp(-dead(R.stick[1], 0.4) * dt * 1.6), g.zooms[0], g.zooms[1]); }
      
    }
    const life = this.life, busy = L.treat || R.treat, real = this.eyes.position.y + this.boost, fell = life.down && !this.dead;
    if (fell && !this.fell) play('body', { volume: 0.8 }); this.fell = fell; // your legs gave out: you drop no matter how you really stand
    if (fell && !life.out && !(life.fallen > 0) && L.pressed(3)) { life.forced = true; life.pain = Math.min(1, life.pain + 0.35); play('breath', { volume: 0.8 }); this.game.ui.say('Back on your feet', life.spine > 0 ? '' : 'You are slow until the bone is splinted', 3); }
    const how = !fell ? '' : life.out ? 'out' : life.fallen > 0 ? 'wait' : 'bone'; if (this.how !== how && this.game.time - (this.hurtAt ?? -9) > 2) { // tell them how to get up
      if (how === 'wait') this.game.ui.say('You are down', 'You get up by yourself in a moment. You can still shoot', 3);
      if (how === 'bone') this.game.ui.say(life.spine > 0 ? 'Hit in the spine' : 'Broken bone', (this.game.phone ? 'Push the left stick all the way up to get up' : 'Press the left stick in to get up') + (life.spine > 0 ? '' : this.game.phone ? '. Or hold Heal to splint it' : '. Or hold Y or B to splint it'), 8); this.how = how;
    }
    const limp = fell || this.dead ? 0 : life.limp, short = limp && (limp < 0) === !!this.foot ? Math.abs(limp) : 0, sag = short * Math.sin(Math.PI * clamp(this.stride / 0.6, 0, 1)) * Math.min(1, this.go?.length() ?? 0); // a limp: the step on the bad leg is short, slow and low. The dip stays small in the headset, or you get motion sick
    this.dropTo = this.boost + (fell ? Math.min(0, 0.42 - real) : 0) - sag * (this.game.phone ? 0.05 : 0.015); this.drop += clamp(this.dropTo - this.drop, -dt * 2.6, dt * 2.6);
    const tall = this.eyes.position.y + this.drop; this.stance = tall < 0.72 ? 2 : tall < 1.22 ? 1 : 0; // you crouch and lie down for real
    let x = still ? 0 : dead(L.stick[0]), z = still ? 0 : dead(L.stick[1]); if (still) this.go?.set(0, 0, 0); const size = Math.min(1, Math.hypot(x, z));
    if (L.pressed(3) && !this.dead && this.bootDoor()) this.booted = this.game.time; else if (L.pressed(3) && size > 0.2 && life.canSprint) this.sprint = true; if (size < 0.2 || !life.canSprint || busy) this.sprint = false;
    const fast = this.sprint && z < 0.3, top = fast ? life.top * GEAR.shoes[this.wear.shoes].quick : Math.min([3.4, 1.9, 0.9][this.stance] * life.speed ** (this.stance === 2 ? 0.5 : 0.8), life.top) * (busy ? 0.45 : 1);
    const wade = w.map.sea || w.map.isle ? clamp(-(this.feet.y + 0.05) / 0.9, 0, 1) : 0;
    const p = headNow(), yaw = new THREE.Euler().setFromQuaternion(this.eyes.getWorldQuaternion(q), 'YXZ').y;
    const v = V().set(x, 0, z).applyAxisAngle(UP, yaw).multiplyScalar(this.dead || this.game.match?.wait > 0 ? 0 : top * (1 - wade * 0.65) * (1 - 0.45 * sag));
    this.go ??= V(); const now = this.go.length(), light = FIT.mass / (FIT.mass + life.kg); // more weight takes longer to get moving and to stop
    this.go.lerp(v, 1 - Math.exp(-dt * (fast && now > 3 ? 1.1 : 10) * light));
    const floorY = rig.position.y - this.drop, f = V().set(p.x, floorY, p.z), steps = Math.ceil(Math.max(this.go.length() * dt / 0.12, 1));
    for (let i = 0; i < steps; i++) { f.addScaledVector(this.go, dt / steps); w.push(f, Math.max(p.y - floorY, 0.45), 0.23); if (w.map.sea && f.z > this.feet.z && w.map.height(f.x, f.z) < -1 && (w.floor(f.x, f.y + 0.62, f.z, 60) ?? 0) < -0.95) f.z = Math.min(f.z, this.feet.z); } // chest deep: no further out
    if (w.map.isle && w.map.height(f.x, f.z) < -1 && f.y < 0.2) { const k = Math.hypot(this.feet.x, this.feet.z) / Math.hypot(f.x, f.z); if (k < 1) { f.x *= k; f.z *= k; } }
    if (w.map.wide) { const m = w.map.nav - 6; if (Math.abs(f.x) > m || Math.abs(f.z) > m) { f.x = clamp(f.x, -m, m); f.z = clamp(f.z, -m, m); if (!(this.edge > this.game.time)) { this.edge = this.game.time + 12; this.game.ui.say('Edge of the map', 'Turn around', 3); } } }
    if (still && !this.game.match?.live && (this.chute || this.fallSpeed > 0)) return; if (this.chute) { this.glide(f, x, z, yaw, dt); rig.position.x += f.x - p.x; rig.position.z += f.z - p.z; rig.position.y = f.y + this.drop; return; }
    this.speed = Math.hypot(f.x - this.lastHead.x, f.z - this.lastHead.z) / Math.max(dt, 0.004); this.lastHead.copy(f);
    const ground = w.floor(f.x, f.y + 0.62, f.z, 60);
    if (ground === null || f.y - ground > 0.35) { this.fallSpeed += 9.8 * dt; f.y = Math.max(f.y - this.fallSpeed * dt, ground ?? this.game.world.spawn.y); }
    else { if (this.fallSpeed > 3) play('step', { volume: 1, rate: 0.7 }); if (this.fallSpeed > 5.5 && !this.dead) this.landed(this.fallSpeed); this.fallSpeed = 0; f.y = lerp(f.y, ground, Math.min(1, dt * 14)); }
    rig.position.x += f.x - p.x; rig.position.z += f.z - p.z; rig.position.y = f.y + this.drop;
    this.stride += this.go.length() * dt;
    const loud = GEAR.shoes[this.wear.shoes].loud * (0.8 + life.kg / 90);
    if (this.stride > (this.sprint ? 0.9 + this.go.length() * 0.13 : 0.95 - 0.4 * short)) { this.stride = 0; this.foot = !this.foot; if (this.go.length() > 0.6) { play(wade > 0.05 ? 'splash' : 'step', { volume: (this.sprint ? 0.55 : 0.28) * loud * (1 + 0.8 * short), rate: 1 - 0.2 * short }); this.game.noise(this.feet, (this.sprint ? 13 : this.stance ? 1.5 : 5) * loud); } }
  }
  glide(f, x, z, yaw, dt) { // hanging under a parachute: down at 5.6 m/s, and up to 9 m/s sideways
    const w = this.game.world, land = w.map.height(f.x, f.z), ground = w.floor(f.x, f.y + 2, f.z, 300) ?? land, roof = ground - land > 1.2 && f.y - ground < 7, dive = this.game.match?.dive; // free fall: 50 m/s down, up to 34 sideways
    f.sub(this.go.clone().multiplyScalar(dt)); this.air ??= V(); b.set(x, 0, z).applyAxisAngle(UP, yaw).multiplyScalar(dive ? 34 : 9); if (land < 0.6) b.set(-f.x, 0, -f.z).normalize().multiplyScalar(dive ? 30 : 9); if (roof && b.length() < 4) (this.air.lengthSq() > 0.1 ? b.copy(this.air).setY(0) : b.set(1, 0, 0.3)).normalize().multiplyScalar(5); // the wind never leaves you over the sea or on a roof
    this.air.lerp(b, 1 - Math.exp(-dt * 1.1)); f.addScaledVector(this.air, dt); f.y -= (roof && f.y - ground < 2 ? 0 : dive ? 50 : 5.6) * dt; w.push(f, 1.7, 0.4); this.go.set(0, 0, 0); this.lastHead.copy(f); this.speed = this.air.length();
    if (f.y > ground + 0.15 || roof) return; f.y = ground; this.chute = false; this.fallSpeed = 0; this.air = null; this.game.match?.landed?.(); for (const h of Object.values(this.hands)) h.buzz(0.7, 120);
  }
  bootDoor() { // pressing the left stick in front of a door kicks it
    const e = this.eyes.getWorldQuaternion(q), f = V().set(0, 0, -1).applyQuaternion(e).setY(0).normalize(), door = this.game.doors?.find(d => !d.gone && d.at(this.feet) < 1.35 && (d.x - this.head.x) * f.x + (d.z - this.head.z) * f.z > 0.25);
    if (!door || this.stance || this.game.time - (this.booted ?? -9) < 0.75 || Math.max(this.life.limbs.leftLeg.hurt, this.life.limbs.rightLeg.hurt) > 1) return false;
    const what = door.kick(this.feet); if (what) this.game.ui.say(what, '', 2.5); for (const h of Object.values(this.hands)) h.buzz(0.5, 60); return true;
  }
  landed(v) { // a hard landing, about 1.5 m and up
    const r = this.life.land(v); play('body', { volume: 1 }); this.jolt = Math.min(1, this.jolt + v / 14); for (const h of Object.values(this.hands)) h.buzz(1, 150);
    if (r) this.game.ui.say(r, '', 2.5); if (this.life.gone) { this.dead = true; this.cause = this.life.cause || 'Passed out'; this.game.lost(); }
  }
  spawnAt({ x, y, z, turn }) { // stand on the start point facing the right way
    this.began = { x, y, z, turn }; this.dead = false; this.ride?.leave(true); this.renew(); this.stance = 0; this.fell = false; this.go = V(); this.fallSpeed = 0; this.fallen = false;
    this.boost = this.eyes.position.y > 0.6 && this.eyes.position.y < 1.4 ? 1.68 - this.eyes.position.y : 0; // sitting down? stand up in the game
    this.drop = this.dropTo = this.boost; this.stand({ x, y, z, turn });
    for (const h of Object.values(this.hands)) { this.letGo(h); h.smooth = null; }
    for (const e of this.loose) e.o.removeFromParent(); this.loose = []; this.charges = 0;
  }
  stand({ x, y, z, turn }) { // put your real spot in the room at this spot of the map
    const yaw = new THREE.Euler().setFromQuaternion(this.eyes.quaternion, 'YXZ').y;
    this.rig.rotation.y = turn * Math.PI / 180 - yaw; this.rig.position.set(0, 0, 0); this.rig.updateMatrixWorld(true);
    const p = this.eyes.getWorldPosition(V()); this.rig.position.set(x - p.x, y + this.drop, z - p.z); this.rig.updateMatrixWorld(true);
    this.head.setFromMatrixPosition(this.eyes.matrixWorld); this.feet.set(x, y, z); this.lastHead.copy(this.feet); this.bodyYaw = turn * Math.PI / 180;
  }

  // ---------- Your body ----------
  renew() { // a fresh, unhurt body with full pouches
    this.wear = JSON.parse(JSON.stringify(this.game.wear)); Object.assign(this.wear.bombs, this.game.issued); this.life = new Body(this.wear, 1.25); this.life.tough = true; this.endless = this.game.mapId === 'range' || RULES.endless; this.ammo = {}; this.view = false; this.pick = 0;
    for (const s in this.guns) this.fill(s);
    for (const h of Object.values(this.hands)) h.treat = null;
    this.dress();
  }
  fill(s) { const g = this.guns[s]; this.ammo[s] = g ? Array((this.wear.mags[s] ?? 0) * (g.tube ? g.cap : 1)).fill(g.tube ? 1 : g.cap) : []; }
  dress() {
    const w = this.wear; for (const h of Object.values(this.hands)) if (h.arm.rigs.glove) h.arm.wear(w.gloves === 'none' ? 'skin' : 'glove');
  }
  get armory() { return this.game.mapId === 'range'; } // grenades never run out here
  get kg() { // everything you carry, with the magazines you have left
    let kg = wearKg(this.wear) + 1.2; for (const s in this.guns) { const g = this.guns[s]; if (g) { kg += g.weight; for (const r of this.ammo[s] ?? []) kg += magKg(g, r); } } return kg;
  }
  living(dt) {
    const L = this.life, g = this.game; this.showGear();
    L.kg = this.kg; if (this.dead || g.over || g.ui.open && !g.match?.live) return;
    L.update(dt, this.go?.length() ?? 0);
    if (L.gone && !this.dead) { this.dead = true; this.cause = L.dead ? L.cause : 'Passed out'; g.lost(); return; }
    // breathing and heartbeat you can hear
    this.breath = (this.breath ?? 0) - dt; const tired = clamp((L.pulse - 115) / 70, 0, 1); if (tired > 0.05 && this.breath < 0) { this.breath = 2.1 - tired * 0.95; play('breath', { volume: 0.25 + tired * 0.6, rate: 0.85 + tired * 0.35 }); }
    this.beat = (this.beat ?? 0) - dt; if ((L.weak > 0.05 || L.pulse > 150 || L.pain > 0.5) && this.beat < 0) { this.beat = 60 / L.pulse; play('heart', { volume: 0.35 + L.weak * 0.65 }); }
    if (L.flow > 2 && (this.dripAt = (this.dripAt ?? 0) - dt * Math.min(4, L.flow / 6)) < 0) { this.dripAt = 0.6; g.fx.drip(a.copy(this.feet).add(b.set(rand(-0.15, 0.15), 0.01, rand(-0.15, 0.15)))); }
  }
  showGear() { const on = !this.game.ui.flat && !this.dead && !this.ride?.K.air, G = this.gear, w = this.wear; if (G) { G.torso.visible = on; G.vest.visible = on && w.vest === 'soft'; G.plates.visible = on && !/none|soft/.test(w.vest); G.pouch.visible = on && w.med !== 'none'; } }
  points() { // where your body parts are, worked out from the headset, your hands and how you stand
    const M = this.body.matrixWorld, at = (x, y, z) => V().set(x, y, z).applyMatrix4(M), H = this.head.y - this.feet.y, flat = clamp((0.95 - H) / 0.35, 0, 1), F = this.feet.y;
    const look = V().set(0, 0, -1).applyQuaternion(this.eyes.getWorldQuaternion(q)), up = V().set(0, 1, 0).applyQuaternion(this.eyes.getWorldQuaternion(q)), head = V().copy(this.head).addScaledVector(look, -0.075).addScaledVector(up, -0.02), fwd = V().set(-Math.sin(this.bodyYaw), 0, -Math.cos(this.bodyYaw)), right = V().set(-fwd.z, 0, fwd.x);
    const neck = at(0, -0.21, 0.01), hips = at(0, -0.7, 0.03).lerp(V().copy(neck).addScaledVector(fwd, -0.5).setY(F + 0.13), flat); hips.y = Math.max(hips.y, F + 0.12); neck.y = Math.max(neck.y, F + 0.14);
    const p = { head, neck, hips, fwd, right, look, up }, legs = Math.min(0.92, Math.max(hips.y - F, 0.1));
    for (const [s, k] of [['left', -1], ['right', 1]]) {
      const top = V().copy(hips).addScaledVector(right, 0.1 * k), foot = V().copy(top).setY(F + 0.06).addScaledVector(fwd, -0.85 * flat), bend = Math.sqrt(Math.max(0, 0.45 ** 2 - (legs / 2) ** 2)) * (1 - flat), knee = V().lerpVectors(top, foot, 0.5).addScaledVector(fwd, bend);
      const h = this.hands[s], shoulder = V().copy(neck).addScaledVector(right, 0.19 * k), hand = h.live ? V().copy(h.pos) : V().copy(shoulder).setY(shoulder.y - 0.5), elbow = V().lerpVectors(shoulder, hand, 0.5).add(a.set(0, -Math.sqrt(Math.max(0.002, 0.29 ** 2 - shoulder.distanceToSquared(hand) / 4)), 0));
      Object.assign(p, { [s + 'Hip']: top, [s + 'Knee']: knee, [s + 'Foot']: foot, [s + 'Shoulder']: shoulder, [s + 'Elbow']: elbow, [s + 'Hand']: hand });
    }
    return p;
  }
  capsules(p) {
    const list = [...headCaps(p.head, p.up, p.look, this.life.helmet > 0), ['neck', '', V().copy(p.neck), V().copy(p.head).setY(p.head.y - 0.1), 0.06], ['torso', '', p.hips, V().lerpVectors(p.neck, p.hips, 0.2), 0.17]];
    for (const s of ['left', 'right']) list.push(['thigh', s, p[s + 'Hip'], p[s + 'Knee'], 0.085], ['shin', s, p[s + 'Knee'], p[s + 'Foot'], 0.065], ['upperArm', s, p[s + 'Shoulder'], p[s + 'Elbow'], 0.06], ['foreArm', s, p[s + 'Elbow'], p[s + 'Hand'], 0.05]);
    return list;
  }
  shot(h, cal, speed, dir, p, blade) { // a bullet or a friend's blade arrived
    if (this.dead || this.game.tutorial) return;
    const L = this.life, was = L.down, r = blade ? L.cut(h, dir, p, blade) : L.hit(h, cal, speed, dir, p), push = clamp(r.push ?? 0.1, 0.05, 0.8); this.hurtAt = this.game.time; this.jolt = Math.min(1, this.jolt + 0.35 + push);
    this.game.fx[r.stopped ? 'spark' : 'bleed'](h.point, dir.clone()); play(r.stopped ? 'armor' : 'flesh', { volume: 1 });
    this.go?.addScaledVector(a.copy(dir).setY(0), push * 1.4); // a stagger, not a throw: bullets weigh a few grams
    for (const k of Object.values(this.hands)) k.buzz(0.9, 90);
    for (const s in this.guns) { const g = this.guns[s]; if (g?.held) { g.vUp += rand(-1, 1) * push * 5; g.vSide += rand(-1, 1) * push * 5; } }
    if (r.broke && /Arm/.test(r.broke)) { const k = this.hands[h.side]; if (k.item?.gun?.cat !== 'pistol' || k.item.type !== 'grip') this.letGo(k); }
    if (r.ring) play('ring', { volume: r.graze ? 0.5 : 1 });
    const where = r.part && `${h.side ? h.side + ' ' : ''}${NAMES[r.part]}`; if (L.hp !== undefined) { } else if (r.stopped) this.game.ui.say(r.stopped === 'helmet' ? 'Helmet stopped it' : 'Armor stopped it', '', 1.6); else if (!r.dead && where) this.game.ui.say(`${r.graze ? 'Grazed' : 'Hit'}: ${where}`, r.broke ? 'Bone broken' : r.wound?.bleed > 9 ? `Bleeding badly. Hold ${this.game.phone ? 'Heal' : 'Y or B with an empty hand'}` : '', 2.5);
    if (L.gone) { this.dead = true; this.cause = L.dead ? L.cause : 'Passed out'; this.game.lost(); }
    return r;
  }

  blown(kPa, dir, why) { // caught in an explosion or a crash
    const r = this.game.tutorial ? { push: Math.min(0.3, kPa / 260) } : this.life.blast(kPa); if (!r.push) return; if (why && this.life.cause === 'Killed by the blast') this.life.cause = why; this.jolt = Math.min(1, this.jolt + r.push); this.go?.addScaledVector(a.copy(dir).setY(0), Math.min(5, kPa / 100)); for (const k of Object.values(this.hands)) k.buzz(1, 250);
    if (r.ring) play('ring', { volume: 1 }); if (this.life.gone && !this.dead) { this.dead = true; this.cause = this.life.cause || 'Passed out'; this.game.lost(); }
  }

  // ---------- First aid: tap Y or B with an empty hand for the body view, hold it to treat ----------
  medical(h, dt) {
    if (h.item) { h.treat = null; h.held5 = 0; return; }
    const L = this.life;
    if (h.pressed(5)) h.held5 = 0.0001;
    if (this.view && h.pressed(0)) { this.pick++; play('switch', { volume: 0.5 }); this.game.ui.medAt = 0; }
    if (h.buttons[5] && h.held5) {
      h.held5 += dt; if (h.held5 < 0.3) return;
      const jobs = L.jobs(), job = h.treat && jobs.find(j => j.key === h.treat.job.key) || jobs[this.pick % Math.max(1, jobs.length)];
      if (!job) { if (!h.told) { h.told = true; const need = L.wounds.some(w => w.bleed > 0.5 && !w.treated); this.game.ui.say(need ? 'No supplies for this' : 'Nothing to treat', '', 1.8); } h.treat = null; return; }
      if (/Arm/.test(job.part ?? '') && job.side === h.side) { if (!h.told) { h.told = true; this.game.ui.say(`Use your ${this.other(h).side} hand`, 'That arm is the one that is hurt', 2.2); } h.treat = null; return; }
      if (!h.treat) { h.treat = { job, t: 0 }; play('velcro', { volume: 0.7 }); h.buzz(0.4, 40); }
      h.treat.t += dt; if ((h.tickAt = (h.tickAt ?? 0) - dt) < 0) { h.tickAt = 0.7; h.buzz(0.25, 25); if (L.done(job) > 0.3 && rand() < 0.4) play('velcro', { volume: 0.25, rate: 1.3 }); }
      if (L.work(job, dt)) { play('magIn', { volume: 0.6 }); h.buzz(0.8, 120); this.game.ui.say(`${ITEMS[job.item].name} on`, L.flow > 3 ? 'Still bleeding. Keep holding' : '', 2); h.treat = null; this.pick = 0; }
    }
    if (h.released(5)) { if (h.treat) { this.game.ui.say('Paused', 'Hold again to carry on', 1.5); h.treat = null; } else if (h.held5 && h.held5 < 0.3) { this.view = !this.view; play('switch', { volume: 0.5 }); } h.held5 = 0; h.told = false; }
  }
  woundPoint(job, p) {
    if (!job.part) return V().copy(p.leftHip).lerp(p.leftKnee, 0.4);
    const s = job.side, along = { thigh: ['Hip', 'Knee'], shin: ['Knee', 'Foot'], upperArm: ['Shoulder', 'Elbow'], foreArm: ['Elbow', 'Hand'] }[job.part];
    if (along) return V().lerpVectors(p[s + along[0]], p[s + along[1]], 0.45);
    return V().lerpVectors(p.hips, p.neck, { head: 1.35, ear: 1.35, face: 1.35, jaw: 1.25, scalp: 1.5, neck: 1, side: 0.45, chest: 0.72, belly: 0.35, pelvis: 0.05, spine: 0.4 }[job.part] ?? 0.6).addScaledVector(p.fwd, 0.17);
  }
  treatPose(h, M) { // the hand works on the wound by itself while you hold the button
    const { job, t } = h.treat, p = this.points(), at = this.woundPoint(job, p), k = this.life.done(job), k0 = h.side === 'left' ? -1 : 1, item = this.kitModels[job.item], ease = Math.min(1, t * 3), limb = /thigh|shin|Arm/.test(job.part ?? '');
    item.visible = true; item.position.lerpVectors(M.position, at, ease); item.quaternion.copy(this.body.quaternion);
    if (limb && job.item !== 'pain') item.quaternion.multiply(q.setFromAxisAngle(a.set(1, 0, 0), job.item === 'splint' ? 0 : Math.PI / 2)); else if (job.item !== 'pain') item.quaternion.multiply(q.setFromAxisAngle(a.set(1, 0, 0), job.item === 'seal' ? Math.PI / 2 : 0)).multiply(q.setFromAxisAngle(a.set(0, 1, 0), job.item === 'seal' ? 0 : Math.PI / 2));
    const reach = V().copy(at).addScaledVector(p.fwd, 0.16).add(a.set(0, 0.05, 0)).addScaledVector(p.right, 0.05 * k0), pull = Math.abs(Math.sin(t * 2.6));
    if (job.item === 'tourniquet') { const wind = k > 0.4 && k < 0.88; if (wind) { item.rod.rotation.y = t * 5; reach.addScaledVector(p.right, Math.cos(t * 5) * 0.035).addScaledVector(p.fwd, Math.sin(t * 5) * 0.035); } else reach.addScaledVector(p.right, k0 * pull * 0.14); }
    else if (job.item === 'bandage' || job.item === 'splint') reach.addScaledVector(p.right, Math.sin(t * 4) * 0.1).addScaledVector(p.fwd, Math.cos(t * 4) * 0.05); // wrapping round and round
    else reach.addScaledVector(p.fwd, -0.03 + pull * 0.05);
    const down = Q().setFromRotationMatrix(m.lookAt(reach, at, p.fwd)); M.position.lerp(reach, ease); M.quaternion.slerp(down, ease * 0.8);
  }
}
