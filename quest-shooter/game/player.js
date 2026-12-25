// You: hands, holsters, grabbing, reloading, walking and health
import * as THREE from 'three';
import { load, play, clamp, lerp } from './core.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const a = V(), b = V(), c = V(), q = Q(), m = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);

// Where things sit on your body, measured from your eyes: right, up, forward (metres)
const SLOTS = {
  primary: { p: [0.1, -0.42, 0.17], dir: [-0.62, -0.76, 0.16], up: [0.5, -0.3, 0.8], reach: 0.2 },
  back: { p: [0.17, -0.14, -0.17], dir: [-0.42, -0.9, -0.06], up: [-0.3, 0.1, -0.95], reach: 0.24 },
  side: { p: [0.22, -0.72, 0.0], dir: [0.02, -1, 0.12], up: [0, 0.1, 1], reach: 0.2 },
  knife: { p: [-0.21, -0.68, 0.04], dir: [0, -1, 0.1], up: [0, 0, 1], reach: 0.15 },
  flash: { p: [0.17, -0.5, 0.12], dir: [0, 0, 1], up: [0, 1, 0], reach: 0.11 },
  rifleMag: { p: [-0.13, -0.46, 0.15], reach: 0.17 },
  pistolMag: { p: [-0.17, -0.66, 0.15], reach: 0.14 },
};
const PALM = { right: V().set(-0.025, -0.01, -0.1), left: V().set(0.025, -0.01, -0.1) };
// palm-up hold for under the barrel
const UNDER = { left: Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().set(0, 1, 0), V().set(0, 0, -1), V().set(-1, 0, 0))), right: Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().set(0, -1, 0), V().set(0, 0, -1), V().set(1, 0, 0))) };

const BACK = V().set(0, 0, 1);

function sleeve() { // a camouflage jacket arm with folds in the cloth
  const c = document.createElement('canvas'), f = document.createElement('canvas'); c.width = c.height = f.width = f.height = 256; const g = c.getContext('2d'), k = f.getContext('2d');
  g.fillStyle = '#7d755c'; g.fillRect(0, 0, 256, 256); k.fillStyle = '#808080'; k.fillRect(0, 0, 256, 256);
  for (const [color, n, size] of [['#5f6147', 34, 26], ['#93896c', 26, 20], ['#4a4432', 26, 13], ['#a69c80', 22, 7]]) for (let i = 0; i < n; i++) {
    g.fillStyle = color; const x = Math.random() * 256, y = Math.random() * 256;
    for (let j = 0; j < 6; j++) { const r = size * (0.3 + Math.random() * 0.6), u = x + (Math.random() - 0.5) * size * 2.4, v = y + (Math.random() - 0.5) * size; for (const o of [-256, 0, 256]) { g.beginPath(); g.ellipse(u + o, v, r, r * 0.45, Math.random() * 0.6, 0, 7); g.fill(); } }
  }
  for (let i = 0; i < 9000; i++) { g.fillStyle = Math.random() < 0.5 ? '#0000001a' : '#ffffff12'; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 1); }
  const map = new THREE.CanvasTexture(c), bumpMap = new THREE.CanvasTexture(f); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.wrapS = map.wrapT = bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  for (let i = 0; i < 256; i += 2) { k.fillStyle = i % 4 ? '#8c8c8c' : '#747474'; k.fillRect(0, i, 256, 1); } map.repeat.set(1, 1.2); bumpMap.repeat.set(3, 4);
  const geo = new THREE.CylinderGeometry(0.036, 0.052, 0.27, 28, 34, true), p = geo.attributes.position, w = V();
  for (let i = 0; i < p.count; i++) {
    w.fromBufferAttribute(p, i); const t = 0.5 - w.y / 0.27, an = Math.atan2(w.z, w.x);
    const fold = Math.sin(t * 34 + Math.sin(an) * 1.7 + Math.sin(an * 2 + 1) * 0.8) * 0.0022 * (0.35 + t) + Math.sin(an * 3 + t * 9) * 0.0016, cuff = t < 0.09 ? 0.0025 : 0;
    const r = Math.hypot(w.x, w.z), n = r + fold + cuff; p.setXYZ(i, w.x / r * n, w.y, w.z / r * n * 1.06);
  }
  geo.computeVertexNormals(); geo.rotateX(-Math.PI / 2).translate(0, 0, 0.125);
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: 0.6, roughness: 1, side: THREE.DoubleSide }));
}

class Hand {
  constructor(side) { this.side = side; this.pos = V(); this.turn = Q(); this.last = V(); this.vel = V(); this.buttons = []; this.was = []; this.stick = [0, 0]; this.item = null; this.model = new THREE.Group(); this.live = false; }
  pressed(i) { return this.buttons[i] && !this.was[i]; }
  released(i) { return !this.buttons[i] && this.was[i]; }
  buzz(power, ms) { this.pad?.hapticActuators?.[0]?.pulse?.(power, ms); }
}

export class Player {
  constructor(game) {
    this.game = game;
    this.rig = new THREE.Group(); this.rig.add(game.camera); game.scene.add(this.rig);
    this.eyes = new THREE.Object3D(); this.rig.add(this.eyes);
    this.head = V().set(0, 1.6, 0); this.feet = V(); this.lastHead = V(); this.speed = 0; this.fallSpeed = 0;
    this.bodyYaw = 0; this.body = new THREE.Object3D(); game.scene.add(this.body);
    this.health = 100; this.hurtAt = -99; this.stance = 0; this.drop = 0; this.dropTo = 0; this.boost = 0; this.stride = 0;
    this.hands = { left: new Hand('left'), right: new Hand('right') };
    for (let i = 0; i < 2; i++) {
      const ray = game.renderer.xr.getController(i), grip = game.renderer.xr.getControllerGrip(i);
      this.rig.add(ray, grip);
      ray.addEventListener('connected', e => { const h = this.hands[e.data.handedness]; if (!h) return; h.ray = ray; h.grip = grip; h.pad = e.data.gamepad; h.live = true; ray.userData.hand = h; });
      ray.addEventListener('disconnected', () => { const h = ray.userData.hand; if (h) { this.letGo(h); h.live = false; h.model.visible = false; } });
    }
    this.guns = {}; this.loose = []; this.settings = { angle: 0, turn: 110, ...JSON.parse(localStorage.getItem('shooter-settings') ?? '{}') };
  }
  save() { localStorage.setItem('shooter-settings', JSON.stringify(this.settings)); }
  async ready() {
    const arm = sleeve();
    for (const [side, f] of [['left', 'handL'], ['right', 'handR']]) { const h = this.hands[side]; h.arm = arm.clone(); h.model.add((await load(`acc/${f}`)).scene, h.arm); h.model.visible = false; h.model.traverse(o => { o.frustumCulled = false; }); this.game.scene.add(h.model); }
    this.knife = (await load('acc/kabar')).scene; this.bang = (await load('acc/flash')).scene;
    this.game.scene.add(this.knife, this.bang);
  }

  // which hand is doing what with a gun
  holder(gun, as = 'grip') { return Object.values(this.hands).find(h => h.item?.gun === gun && h.item.type === as); }
  other(h) { return this.hands[h.side === 'left' ? 'right' : 'left']; }
  letGo(h) {
    const it = h.item; h.item = null;
    if (!it) return;
    if (it.type === 'grip') { const o = this.other(h); if (o.item?.gun === it.gun) o.item = null; it.gun.held = false; it.gun.travel = 0; it.gun.opened = false; it.gun.lampOff = true; play('switch', { volume: 0.4, rate: 0.6 }); }
    if (it.type === 'bolt') it.gun.shut();
    if (it.type === 'mag') this.toss(it.shape, h.vel);
    if (it.type === 'flash') { const s = this.bang.clone(true); s.position.copy(this.bang.position); s.quaternion.copy(this.bang.quaternion); this.toss(s, h.vel, 1.7); }
  }
  toss(shape, vel, fuse) { this.game.scene.add(shape); this.loose.push({ o: shape, v: vel.clone(), spin: V().set(Math.random() * 5, Math.random() * 3, 0), age: 0, fuse }); }

  // ---------- Grabbing ----------
  slotPoint(name, out) { return out.fromArray(SLOTS[name].p).setZ(-SLOTS[name].p[2]).applyMatrix4(this.body.matrixWorld); }
  grab(h) {
    const o = this.other(h), gun = o.item?.type === 'grip' ? o.item.gun : null, found = [];
    const palm = h.pos, near = (d, r, f) => { if (d < r) found.push([d / r, f]); };
    if (gun) {
      gun.group.updateMatrixWorld();
      if (!gun.pump) near(palm.distanceTo(gun.point('c')) * 1.0, 0.085, () => { h.item = { type: 'bolt', gun, from: this.along(gun, palm) }; gun.grabBolt(); h.item.base = gun.travel; });
      if (gun.cat === 'pistol') near(palm.distanceTo(gun.point('g')), 0.13, () => { h.item = { type: 'support', gun }; });
      else { const f = gun.f, p1 = gun.world(a.set(0, f[1] / 100, -(f[0] - 13) / 100)).clone(), p2 = gun.world(b.set(0, f[1] / 100, -(f[0] + 13) / 100)).clone(); near(new THREE.Line3(p1, p2).closestPointToPoint(palm, true, c).distanceTo(palm), 0.15, () => { h.item = { type: 'support', gun, from: this.along(gun, palm), base: gun.travel }; }); }
    }
    for (const s of ['primary', 'back', 'side']) { const g = this.guns[s]; if (g && !g.held) near(palm.distanceTo(this.slotPoint(s, a)), SLOTS[s].reach, () => { g.held = true; h.item = { type: 'grip', gun: g }; g.group.visible = true; h.smooth = null; play('switch', { volume: 0.5, rate: 0.7 }); }); }
    const mag = name => near(palm.distanceTo(this.slotPoint(name, a)) * (gun && gun.needsMag() ? 0.6 : 1.15), SLOTS[name].reach, () => {
      const g = name === 'pistolMag' ? this.guns.side : gun && gun.cat !== 'pistol' ? gun : this.lastLong ?? this.guns.primary;
      h.item = { type: 'mag', gun: g, shape: g.magShape.clone(true) }; this.game.scene.add(h.item.shape); play('switch', { volume: 0.4, rate: 0.5 });
    });
    if (!this.guns.primary || this.guns.primary.held || gun) mag('rifleMag');
    mag('pistolMag');
    near(palm.distanceTo(this.slotPoint('knife', a)), SLOTS.knife.reach, () => { if (![h, o].some(k => k.item?.type === 'knife')) { h.item = { type: 'knife' }; play('knife', { volume: 0.6 }); } });
    if (o.item?.type !== 'flash') near(palm.distanceTo(this.slotPoint('flash', a)), SLOTS.flash.reach, () => { h.item = { type: 'flash' }; play('click', { volume: 0.4 }); });
    if (found.length) { found.sort((x, y) => x[0] - y[0])[0][1](); h.buzz(0.4, 25); if (h.item?.type === 'grip' && h.item.gun.cat !== 'pistol') this.lastLong = h.item.gun; }
  }
  along(gun, p) { return a.copy(p).applyMatrix4(m.copy(gun.group.matrixWorld).invert()).z; } // position along the barrel

  // ---------- Every frame ----------
  update(dt, frame) {
    const g = this.game, space = g.renderer.xr.getReferenceSpace(), pose = frame?.getViewerPose(space);
    if (pose) { this.eyes.matrix.fromArray(pose.transform.matrix); this.eyes.matrix.decompose(this.eyes.position, this.eyes.quaternion, this.eyes.scale); }
    else { this.eyes.position.copy(g.camera.position); this.eyes.quaternion.copy(g.camera.quaternion); }
    for (const h of Object.values(this.hands)) {
      h.was = h.buttons; if (!h.live) continue;
      h.buttons = [...(h.pad?.buttons ?? [])].map(x => x.pressed); const x = h.pad?.axes ?? []; h.stick = x.length > 2 ? [x[2], x[3]] : [x[0] ?? 0, x[1] ?? 0];
    }
    this.move(dt);
    this.rig.updateMatrixWorld(true);
    this.head.setFromMatrixPosition(this.eyes.matrixWorld); this.feet.set(this.head.x, this.rig.position.y - this.drop, this.head.z);
    // body follows where you look, with some delay
    const e = new THREE.Euler().setFromQuaternion(this.eyes.getWorldQuaternion(q), 'YXZ').y;
    let t = (e - this.bodyYaw) % (Math.PI * 2); if (t > Math.PI) t -= Math.PI * 2; if (t < -Math.PI) t += Math.PI * 2;
    this.bodyYaw += t * Math.min(1, dt * (Math.abs(t) > 0.7 ? 7 : 1.5));
    this.body.position.copy(this.head).add(a.set(Math.sin(this.bodyYaw) * 0.09, 0, Math.cos(this.bodyYaw) * 0.09)); this.body.rotation.y = this.bodyYaw; this.body.updateMatrixWorld(true);
    for (const h of Object.values(this.hands)) if (h.live) {
      h.last.copy(h.pos); h.grip.getWorldPosition(h.pos);
      h.ray.getWorldQuaternion(h.turn).multiply(q.setFromAxisAngle(a.set(1, 0, 0), this.settings.angle * Math.PI / 180));
      h.vel.lerp(a.subVectors(h.pos, h.last).divideScalar(Math.max(dt, 0.004)), 0.4);
    }
    if (!this.dead && !g.ui.open) this.act(dt);
    else for (const h of Object.values(this.hands)) if (h.live && !h.item?.gun && h.released(1)) this.letGo(h);
    for (const s in this.guns) { const gun = this.guns[s]; gun.settle(dt); if (gun.held) this.aim(gun, dt); else this.stow(gun, s); if (gun.lampOff) { gun.lamp = 0; gun.lampOff = false; } gun.shine(g); }
    this.stowItem(this.knife, 'knife', 'knife'); this.stowItem(this.bang, 'flash', 'flash');
    this.drawHands(); this.moveLoose(dt);
    if (g.time - this.hurtAt > 5 && !this.dead) this.health = Math.min(100, this.health + dt * 14);
  }

  act(dt) {
    const g = this.game;
    for (const h of Object.values(this.hands)) {
      if (!h.live) continue;
      const o = this.other(h);
      if (h.pressed(1) && !h.item) this.grab(h);
      if (h.released(1)) this.letGo(h);
      const it = h.item, gun = it?.gun;
      if (it?.type === 'grip') {
        const steady = o.item?.gun === gun && o.item.type === 'support';
        if (h.pressed(4)) { const s = gun.dropMag(); if (s) { this.toss(s, h.vel.clone().add(a.set(0, -0.6, 0))); h.buzz(0.4, 30); } }
        if (h.pressed(5)) { gun.mode = (gun.mode + 1) % gun.modes.length; play('switch', { volume: 0.7 }); h.buzz(0.3, 15); }
        if (gun.trigger(h.buttons[0], dt, g, steady)) { const k = Math.min(1, 0.45 + gun.ballistics.kick * 0.3); h.buzz(k, 45); if (steady) o.buzz(k * 0.6, 35); }
      } else if (it?.type === 'support') {
        if (h.pressed(0) && gun.nextLamp()) h.buzz(0.3, 15);
        if (gun.lens) { if (h.pressed(4)) { gun.adjustZero(-100); h.buzz(0.2, 10); } if (h.pressed(5)) { gun.adjustZero(100); h.buzz(0.2, 10); } }
        if (gun.pump && gun.pull(it.base + this.along(gun, h.pos) - it.from, g)) h.buzz(0.6, 30);
      } else if (it?.type === 'bolt') { if (gun.pull(it.base + this.along(gun, h.pos) - it.from, g)) h.buzz(0.6, 30); }
      else if (it?.type === 'mag') {
        it.shape.quaternion.copy(h.turn); it.shape.position.copy(h.pos).add(a.set(0, gun.tube ? 0 : 0.045, 0).applyQuaternion(h.turn));
        if (gun.held && gun.needsMag() && it.shape.position.distanceTo(gun.world(gun.home, b)) < 0.085 && gun.insertMag()) { it.shape.removeFromParent(); h.item = null; h.buzz(0.7, 40); this.holder(gun)?.buzz(0.4, 30); }
      } else if (it?.type === 'knife') {
        const tip = a.set(0, 0, -0.17).applyQuaternion(h.turn).add(h.pos), v = h.vel.length();
        if (v > 1.1 && !(h.swing > g.time)) { const d = b.copy(h.vel).normalize().clone(); if (g.stab(tip.clone(), d)) { h.swing = g.time + 0.5; h.buzz(1, 80); } }
        if (v > 3 && !(h.woosh > g.time)) { play('knife', { volume: 0.25 }); h.woosh = g.time + 0.6; }
      } else if (!it && h.pressed(4)) g.ui.show();
    }
  }

  aim(gun, dt) { // put the gun in the hand and point it
    const h = this.holder(gun); if (!h) { gun.held = false; return; }
    const s = this.holder(gun, 'support'), turn = Q().copy(h.turn), G = V().set((gun.g[2] ?? 0) / 100, gun.g[1] / 100, -gun.g[0] / 100);
    if (s && gun.cat !== 'pistol' && s.pos.distanceTo(h.pos) > 0.1) { // two hands: the line between them sets the direction
      const front = V().set(0, gun.f[1] / 100 , -gun.f[0] / 100), local = front.sub(G).normalize(), world = V().subVectors(s.pos, h.pos).normalize(), up = V().set(0, 1, 0).applyQuaternion(h.turn);
      const A = new THREE.Matrix4().lookAt(V(), local, UP), B = new THREE.Matrix4().lookAt(V(), world, up);
      turn.setFromRotationMatrix(B.multiply(A.invert()));
    }
    const heavy = gun.cat === 'pistol' ? 40 : s ? 26 : 13;
    if (!h.smooth) h.smooth = turn.clone(); h.smooth.slerp(turn, 1 - Math.exp(-dt * heavy)); if (gun.cat === 'pistol' && !s) h.smooth.copy(turn);
    const o = gun.group; o.quaternion.copy(h.smooth).multiply(q.setFromEuler(new THREE.Euler(gun.up, gun.side, 0)));
    o.position.copy(h.pos).sub(G.applyQuaternion(o.quaternion)).add(a.set(0, 0, gun.back).applyQuaternion(o.quaternion));
    o.updateMatrixWorld(true);
  }
  place(o, name, grip) { // hang something on the body
    const s = SLOTS[name], M = new THREE.Matrix4().lookAt(V(), a.set(s.dir[0], s.dir[1], -s.dir[2]), b.set(s.up[0], s.up[1], -s.up[2]));
    o.quaternion.setFromRotationMatrix(M).premultiply(this.body.quaternion); o.position.copy(this.slotPoint(name, a)).sub(grip.applyQuaternion(o.quaternion));
  }
  stow(gun, slot) { this.place(gun.group, slot, V().set(0, gun.g[1] / 100, -gun.g[0] / 100)); gun.group.updateMatrixWorld(true); }
  stowItem(o, type, slot) {
    const h = Object.values(this.hands).find(k => k.item?.type === type), grip = type === 'knife' ? V().set(0, 0.02, -0.06) : V().set(0, 0.04, -0.02);
    if (h) { o.quaternion.copy(h.turn); o.position.copy(h.pos).sub(grip.applyQuaternion(h.turn)); } else this.place(o, slot, grip);
    o.visible = !this.game.ui.flat;
  }
  drawHands() {
    for (const h of Object.values(this.hands)) {
      const M = h.model; M.visible = h.live; if (!h.live) continue;
      const it = h.item, gun = it?.gun; M.position.copy(h.pos); M.quaternion.copy(h.turn);
      if (gun?.held && it.type !== 'mag') {
        gun.group.getWorldQuaternion(M.quaternion);
        if (it.type === 'grip') M.position.copy(gun.point('g'));
        else if (it.type === 'bolt') M.position.copy(gun.point('c')).add(a.set(0, 0, gun.travel).applyQuaternion(M.quaternion));
        else if (gun.cat === 'pistol') M.position.copy(gun.point('g')).add(a.set(h.side === 'left' ? -0.012 : 0.012, -0.015, -0.02).applyQuaternion(M.quaternion));
        else { M.position.copy(gun.point('f')).add(a.set(0, gun.upright ? 0 : -0.012, gun.pump ? gun.travel : 0).applyQuaternion(M.quaternion)); if (!gun.upright) M.quaternion.multiply(UNDER[h.side]); }
      }
      M.position.sub(a.copy(PALM[h.side]).applyQuaternion(M.quaternion));
      // the forearm runs from the wrist towards your elbow, but only bends as far as a wrist can
      const elbow = a.set(h.side === 'left' ? -0.27 : 0.27, -0.46, 0.02).applyMatrix4(this.body.matrixWorld).sub(M.position).applyQuaternion(q.copy(M.quaternion).invert()).normalize();
      const bend = elbow.angleTo(BACK); h.arm.quaternion.setFromUnitVectors(BACK, b.copy(BACK).lerp(elbow, bend > 0.9 ? 0.9 / bend : 1).normalize());
    }
  }
  moveLoose(dt) { // dropped magazines and thrown flashbangs
    this.loose = this.loose.filter(e => {
      e.age += dt;
      if (e.fuse && e.age > e.fuse) { this.game.flashbang(e.o.position.clone()); e.o.removeFromParent(); return false; }
      if (e.age > 25) { e.o.removeFromParent(); return false; }
      if (e.rest) return true;
      e.v.y -= 9.8 * dt; const l = e.v.length() * dt, d = a.copy(e.v).normalize(), w = l > 0.0001 && this.game.world.hit(e.o.position, d, l + 0.03);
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
    const L = this.hands.left, R = this.hands.right, w = this.game.world, rig = this.rig;
    const headNow = () => this.eyes.getWorldPosition(V());
    const dead = (x, z = 0.15) => Math.abs(x) < z ? 0 : (x - Math.sign(x) * z) / (1 - z);
    if (!this.dead) {
      const turn = dead(R.stick[0]) * (this.scoping ? 0.25 : 1);
      if (turn) { const p = headNow(), an = -turn * this.settings.turn * Math.PI / 180 * dt; rig.position.sub(p).applyAxisAngle(UP, an).add(p); rig.rotation.y += an; rig.updateMatrixWorld(true); }
      if (this.scoping) { const g = this.scoping; g.zoom = clamp(g.zoom * Math.exp(-dead(R.stick[1], 0.4) * dt * 1.6), g.zooms[0], g.zooms[1]); this.flicked = true; }
      else if (Math.abs(R.stick[1]) > 0.7 && Math.abs(R.stick[0]) < 0.5) { if (!this.flicked) { this.flicked = true; this.setStance(this.stance + Math.sign(R.stick[1])); } }
      else if (Math.abs(R.stick[1]) < 0.3) this.flicked = false;
    }
    this.drop += clamp(this.dropTo - this.drop, -dt * 2.6, dt * 2.6);
    let x = dead(L.stick[0]), z = dead(L.stick[1]); const size = Math.min(1, Math.hypot(x, z));
    if (L.pressed(3) && size > 0.2) { this.sprint = true; if (this.stance) this.setStance(0); } if (size < 0.2) this.sprint = false;
    const top = this.sprint && z < 0.3 ? 6.8 : [3.4, 1.9, 0.9][this.stance];
    const p = headNow(), yaw = new THREE.Euler().setFromQuaternion(this.eyes.getWorldQuaternion(q), 'YXZ').y;
    const v = V().set(x, 0, z).applyAxisAngle(UP, yaw).multiplyScalar(this.dead ? 0 : top);
    this.go = (this.go ?? V()).lerp(v, 1 - Math.exp(-dt * 11));
    const floorY = rig.position.y - this.drop, f = V().set(p.x, floorY, p.z), steps = Math.ceil(Math.max(this.go.length() * dt / 0.12, 1));
    for (let i = 0; i < steps; i++) { f.addScaledVector(this.go, dt / steps); w.push(f, Math.max(p.y - floorY, 0.45), 0.23); }
    this.speed = Math.hypot(f.x - this.lastHead.x, f.z - this.lastHead.z) / Math.max(dt, 0.004); this.lastHead.copy(f);
    const ground = w.floor(f.x, f.y + 0.62, f.z, 60);
    if (ground === null || f.y - ground > 0.35) { this.fallSpeed += 9.8 * dt; f.y = Math.max(f.y - this.fallSpeed * dt, ground ?? this.game.world.spawn.y); }
    else { if (this.fallSpeed > 3) play('step', { volume: 1, rate: 0.7 }); this.fallSpeed = 0; f.y = lerp(f.y, ground, Math.min(1, dt * 14)); }
    rig.position.x += f.x - p.x; rig.position.z += f.z - p.z; rig.position.y = f.y + this.drop;
    this.stride += Math.min(this.go.length(), 7) * dt;
    if (this.stride > (this.sprint ? 1.5 : 0.95)) { this.stride = 0; if (this.go.length() > 0.6) { play('step', { volume: this.sprint ? 0.55 : 0.28 }); this.game.noise(this.feet, this.sprint ? 13 : this.stance ? 1.5 : 5); } }
  }
  setStance(n) { this.stance = clamp(n, 0, 2); const real = this.eyes.position.y; this.dropTo = this.boost + [0, Math.min(0, 1.1 - real - this.boost), Math.min(0, 0.42 - real - this.boost)][this.stance]; }

  spawnAt({ x, y, z, turn }) { // stand on the start point facing the right way
    this.dead = false; this.health = 100; this.stance = 0; this.go = V(); this.fallSpeed = 0; this.fallen = false;
    this.boost = this.eyes.position.y > 0.3 && this.eyes.position.y < 1.4 ? 1.68 - this.eyes.position.y : 0; // sitting down? stand up in the game
    this.drop = this.dropTo = this.boost;
    const yaw = new THREE.Euler().setFromQuaternion(this.eyes.quaternion, 'YXZ').y;
    this.rig.rotation.y = turn * Math.PI / 180 - yaw; this.rig.position.set(0, 0, 0); this.rig.updateMatrixWorld(true);
    const p = this.eyes.getWorldPosition(V()); this.rig.position.set(x - p.x, y + this.boost, z - p.z); this.rig.updateMatrixWorld(true);
    this.head.setFromMatrixPosition(this.eyes.matrixWorld); this.feet.set(x, y, z); this.lastHead.copy(this.feet); this.bodyYaw = turn * Math.PI / 180;
    for (const h of Object.values(this.hands)) { this.letGo(h); h.smooth = null; }
    for (const e of this.loose) e.o.removeFromParent(); this.loose = [];
  }
  hurt(amount) {
    if (this.dead) return;
    this.health -= amount; this.hurtAt = this.game.time; play('flesh', { volume: 1 });
    for (const h of Object.values(this.hands)) h.buzz(0.9, 90);
    if (this.health <= 0) { this.health = 0; this.dead = true; this.game.lost(); }
  }
}
