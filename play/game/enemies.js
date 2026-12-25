// Enemy soldiers: how they move, see, hear, aim, shoot and fall
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { load, play, rand, pick, clamp, smooth } from './core.js';
import { CAL, GUNS, wearKg, gunKg } from './data.js';
import { Body, strike, headCaps } from './body.js';
import { impulse, spring } from './guns.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const a = V(), b = V(), c = V(), d = V(), e = V(), g = V(), q = Q(), q2 = Q(), q3 = Q(), m = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), junk = V();
const posOf = (o, out) => out.setFromMatrixPosition(o.matrixWorld);
const turnOf = (o, out) => { o.matrixWorld.decompose(junk, out, g); return out; };
export const setTurn = (bone, world) => { bone.quaternion.copy(turnOf(bone.parent, q3).invert().multiply(world)); bone.updateMatrixWorld(true); };

// bends a two-bone limb so its end reaches a point
function reach(top, mid, end, target, pole) {
  const A = posOf(top, V()), B = posOf(mid, V()), C = posOf(end, V()), l1 = A.distanceTo(B), l2 = B.distanceTo(C);
  const to = V().subVectors(target, A), len = clamp(to.length(), 0.05, (l1 + l2) * 0.995); to.normalize();
  const x = (l1 * l1 - l2 * l2 + len * len) / (2 * len), h = Math.sqrt(Math.max(l1 * l1 - x * x, 0));
  const side = V().copy(pole).addScaledVector(to, -pole.dot(to)).normalize(), E = V().copy(A).addScaledVector(to, x).addScaledVector(side, h);
  setTurn(top, q.setFromUnitVectors(B.sub(A).normalize(), a.subVectors(E, A).normalize()).multiply(turnOf(top, q2)));
  posOf(mid, B); posOf(end, C); b.copy(A).addScaledVector(to, len);
  setTurn(mid, q.setFromUnitVectors(C.sub(B).normalize(), a.subVectors(b, B).normalize()).multiply(turnOf(mid, q2)));
}

const GUN = { militia: 'akm', fsb: 'akm', swat: 'scarh' };
const WEAR = { // what each kind wears, the same gear you can pick
  militia: () => ({ clothes: 'uniform', shoes: 'boots', helmet: 'none', vest: 'none', pack: 'none', med: rand() < 0.5 ? 'basic' : 'none' }),
  fsb: () => ({ clothes: 'uniform', shoes: 'boots', helmet: 'light', vest: rand() < 0.75 ? 'iii' : 'soft', pack: 'none', med: 'basic' }),
  swat: () => ({ clothes: 'uniform', shoes: 'boots', helmet: 'heavy', vest: 'iv', pack: 'none', med: 'basic' }),
};
const KICK = {}; for (const k of ['akm', 'scarh']) { const g = GUNS[k], J = impulse(CAL[g.cal], g.brake), kg = g.kg + 0.8; KICK[k] = { up: J * 0.13 / (kg * (g.m[0] / 100) ** 2 / 3 + 0.08), back: J / (kg + 1.2) }; }
const HOLD = { akm: { grip: [0, 0.145, -0.28], front: [0, 0.2, -0.52], muzzle: [0, 0.223, -0.88] }, scarh: { grip: [0, 0.085, -0.095], front: [0, 0.145, -0.4], muzzle: [0, 0.168, -0.75] } };

export class Squad {
  constructor(scene, game) { this.scene = scene; this.game = game; this.list = []; }
  async ready() {
    if (this.kinds) return;
    this.kinds = {};
    for (const k of ['militia', 'fsb', 'swat']) (this.kinds[k] = await load(`enemy/${k}`)).scene.traverse(o => { if (o.isMesh) Object.assign(o.material, { roughnessMap: null, metalnessMap: null, metalness: 0, roughness: 0.82 }); }); // cloth, not plastic
    const M = this.kinds.militia; M.animations.forEach(c => { c.tracks = c.tracks.filter(t => !/Hand(Index|Middle|Ring|Pinky)/.test(t.name)); }); // his hands come open flat: close the fingers
    const F = {}; M.scene.traverse(o => { if (o.isBone) F[o.name] = o; });
    if (!M.gripped) for (const s of ['Left', 'Right']) for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) for (let i = 1; i < 4; i++) { const o = F[`${s}Hand${f}${i}`], n = F[`${s}Hand${f}${i + 1}`]; if (!n) continue; posOf(n, a).sub(posOf(o, b)).normalize(); c.crossVectors(a, d.set(0, -1, 0)); if (i > 1) c.copy(M.curl); else (M.curl = V()).copy(c); setTurn(o, q.setFromAxisAngle(c.normalize(), i === 1 ? 0.75 : 0.95).multiply(turnOf(o, q2))); } M.gripped = true;
    this.guns = {};
    for (const k of ['akm', 'scarh']) {
      let mesh; (await load(`enemy/${k}`)).scene.traverse(o => { if (o.isMesh) mesh = o; });
      const i = this.guns[k] = new THREE.InstancedMesh(mesh.geometry, mesh.material, 40);
      i.userData.base = mesh.matrixWorld.clone(); i.frustumCulled = false; i.count = 0; i.receiveShadow = true; this.scene.add(i);
    }
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), r = x.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(0,0,0,.75)'); r.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64);
    this.shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 60);
    this.shade.frustumCulled = false; this.shade.count = 0; this.scene.add(this.shade);
  }
  clear() { for (const x of this.list) x.root.removeFromParent(); this.list = []; if (this.shade) { this.shade.count = 0; for (const k in this.guns) this.guns[k].count = 0; } }
  add(kind, pos, o = {}) { const x = new Enemy(this, kind, pos, o); this.list.push(x); return x; }
  get alive() { return this.list.filter(x => !x.dead); }

  update(dt) {
    const n = { akm: 0, scarh: 0 }; let s = 0;
    this.pathsLeft = 1;
    this.list.forEach((x, i) => {
      x.update(dt, i);
      const k = GUN[x.kind], inst = this.guns[k];
      inst.setMatrixAt(n[k]++, m.multiplyMatrices(x.gunMatrix, inst.userData.base));
      const w = x.dead ? 1.7 : 0.95;
      posOf(x.bones.Hips, a);
      this.shade.setMatrixAt(s++, m.compose(a.setY(x.pos.y + 0.03), q.identity(), b.set(w, 1, w)));
    });
    for (const k in n) { this.guns[k].count = n[k]; this.guns[k].instanceMatrix.needsUpdate = true; }
    this.shade.count = s; this.shade.instanceMatrix.needsUpdate = true;
  }
  hear(pos, radius) {
    for (const x of this.list) {
      if (x.dead || x.state === 'combat') continue;
      const far = x.pos.distanceTo(pos);
      if (far < radius) x.alert(a.copy(pos).add(b.set(rand(-1, 1) * far * 0.12, 0, rand(-1, 1) * far * 0.12)), radius > 30);
    }
  }
}

class Enemy {
  constructor(squad, kind, pos, { post, boss } = {}) {
    this.squad = squad; this.game = squad.game; this.kind = kind; this.pos = pos.clone(); this.home = pos.clone(); this.post = post || boss; this.boss = boss;
    const wear = WEAR[kind](); this.body = new Body(wear, rand(0.75, 1.35), { militia: 0.78, fsb: 0.9, swat: 1 }[kind] * rand(0.94, 1.04)); this.body.kg = wearKg(wear) + gunKg({ id: GUN[kind] }) + 3.5; this.ammo = kind === 'swat' && rand() < 0.3 ? 'ap' : 'fmj';
    this.up = this.vUp = this.back = this.vBack = 0; this.tilt = this.vTilt = 0; this.tiltAxis = V().set(1, 0, 0); this.slide = V(); this.sit = 0; this.lost = 0;
    const src = squad.kinds[kind];
    this.root = SkeletonUtils.clone(src.scene);
    this.bones = {}; this.root.traverse(o => { if (o.isBone) this.bones[o.name] = o; if (o.isSkinnedMesh) { o.receiveShadow = true; o.frustumCulled = true; this[o.name] = o; } });
    squad.scene.add(this.root);
    this.mixer = new THREE.AnimationMixer(this.root);
    this.act = {}; for (const clip of src.animations) { const t = this.act[clip.name] = this.mixer.clipAction(clip); t.play(); t.weight = clip.name === 'idle' ? 1 : 0; t.time = rand(clip.duration); }
    this.yaw = rand(6.28); this.state = post || boss ? 'guard' : rand() < 0.55 ? 'patrol' : 'guard';
    this.path = []; this.speed = 0; this.aim = 0; this.wait = rand(1, 5); this.notice = 0; this.look = rand(0.2); this.shots = 0; this.burst = 0; this.cool = 1; this.crouch = 0; this.crouchTo = 0; this.skip = 0; this.fallen = 0;
    this.gunMatrix = new THREE.Matrix4(); this.gunTurn = Q(); this.gunPos = V(); this.lastSeen = V(); this.unseen = 99; this.target = V(); this.exposed = 0; this.age = rand(10); this.first = true;
    const h = side => { // which way the hand points and where its thumb side is, in the wrist bone's own space
      const w = this.bones[side + 'Hand'], fw = this.bones[side + 'HandMiddle1'].position.clone().normalize(), up = this.bones[side + 'HandIndex1'].position.clone().sub((this.bones[side + 'HandPinky1'] ?? this.bones[side + 'HandRing1']).position);
      up.addScaledVector(fw, -up.dot(fw)).normalize();
      return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(fw, up), up, fw.clone().negate())).invert();
    };
    this.handFix = { Right: h('Right'), Left: h('Left') };
  }
  eye(out) { return out.set(this.pos.x, this.pos.y + 1.6 - Math.max(this.crouch * 0.55, this.sit * 0.85), this.pos.z); }

  // ---------- Senses ----------
  sense(dt) {
    const p = this.game.player;
    if (p.dead || this.state === 'stun' || this.body.out) { this.sees = false; return; }
    this.eye(a); b.copy(p.head);
    const far = a.distanceTo(b), range = this.state === 'combat' ? 260 : 130;
    let seen = false;
    if (far < range) {
      c.subVectors(b, a).normalize();
      const facing = c.x * Math.sin(this.yaw) + c.z * Math.cos(this.yaw);
      if (facing > (this.state === 'combat' ? -0.2 : 0.42) || far < 1.6) {
        d.set(p.head.x, p.feet.y + (p.head.y - p.feet.y) * 0.74, p.head.z);
        const headClear = this.game.world.clear(a, b);
        seen = headClear || this.game.world.clear(a, d);
        this.target.copy(headClear && !this.game.world.clear(a, d) ? b : d);
      }
    }
    this.sees = seen;
    if (seen) {
      this.unseen = 0; this.lastSeen.copy(p.feet);
      if (this.state !== 'combat') {
        const low = p.head.y - p.feet.y < 1.15 ? 0.45 : 1;
        this.notice += dt * clamp(2.6 - far / 45, 0.16, 2.4) * low * (p.speed > 4 ? 1.6 : p.speed > 0.4 ? 1.1 : 0.75) * (this.state === 'search' ? 1.8 : 1);
        if (this.notice > 1) this.fight();
      }
    } else { this.notice = Math.max(0, this.notice - dt * 0.25); this.unseen += dt; }
  }
  fight() {
    this.state = 'combat'; this.cool = rand(0.35, 0.9) + this.pos.distanceTo(this.game.player.head) * 0.004; this.path = []; this.exposed = 0; this.crouchTo = rand() < 0.4 ? 1 : 0; this.wait = rand(2, 5);
    for (const x of this.squad.list) if (x !== this && !x.dead && x.state !== 'combat' && x.pos.distanceTo(this.pos) < 32) setTimeout(() => !this.dead && !x.dead && x.alert(this.lastSeen, true), rand(700, 1800));
  }
  alert(pos, urgent) {
    if (this.dead || this.state === 'combat' || this.state === 'stun') return;
    this.state = 'search'; this.goal = pos.clone(); this.urgent = urgent; this.path = null; this.wait = rand(5, 10); this.lookAt = pos.clone(); this.reaction = rand(0.3, 0.9);
  }

  // ---------- Decisions ----------
  go(to) { if (this.squad.pathsLeft <= 0) return false; this.squad.pathsLeft--; this.path = this.game.world.path(this.pos, to); return true; }
  findCover() {
    const w = this.game.world, k = w.cell(this.pos), p = this.game.player.head;
    let best = null, score = 1e9;
    for (let i = 0; i < 26; i++) {
      a.set(this.pos.x + rand(-13, 13), 0, this.pos.z + rand(-13, 13));
      const s = w.cell(a); if (s < 0 || s === k) continue;
      w.spot(s, b); if (Math.abs(b.y - this.pos.y) > 3 || b.distanceTo(p) < 7) continue;
      c.copy(b).y += 0.8; const low = !w.clear(c, p); c.y += 0.8; const high = w.clear(c, p);
      const v = b.distanceTo(this.pos) + (low ? 0 : 30) + (high ? 0 : 8);
      if (v < score) { score = v; best = b.clone(); }
    }
    return score < 30 ? best : null;
  }
  think(dt) {
    const far = this.pos.distanceTo(this.game.player.head);
    this.wait -= dt; let want = 0, aim = 0, face = null; const B = this.body, run = Math.min(B.top, 6.4);
    if (B.down) this.path = [];
    switch (this.state) {
      case 'stun': aim = 0; this.crouchTo = 1; if (this.wait < 0) { this.state = 'search'; this.goal = this.pos.clone(); this.path = []; this.wait = 4; } break;
      case 'guard': if (this.wait < 0) { this.wait = rand(4, 9); this.turnTo = this.yaw + rand(-1.6, 1.6); } if (this.turnTo !== undefined) face = this.turnTo; this.crouchTo = 0; break;
      case 'patrol':
        this.crouchTo = 0;
        if (this.path?.length) want = Math.min(1.45, run);
        else if (this.wait < 0) { const k = this.game.world.cell(a.set(this.home.x + rand(-24, 24), 0, this.home.z + rand(-24, 24))); if (k >= 0 && this.go(this.game.world.spot(k, V()))) this.wait = rand(3, 8); }
        break;
      case 'search':
        this.reaction -= dt; face = Math.atan2(this.lookAt.x - this.pos.x, this.lookAt.z - this.pos.z); aim = 0.85;
        if (this.reaction > 0) break;
        if (!this.path && !this.post) { if (this.go(this.goal)) { this.path = this.path.slice(0, -2); } }
        if (this.path?.length) { want = this.urgent ? run * 0.9 : Math.min(1.7, run); aim = this.urgent ? 0 : 0.5; face = null; this.wait = rand(5, 9); }
        else if (this.path || this.post) { face = this.yaw + Math.sin(this.age * 0.9) * 0.5; if (this.wait < 0) { this.state = this.post ? 'guard' : 'patrol'; this.notice = 0; } }
        break;
      case 'combat': {
        face = Math.atan2(this.lastSeen.x - this.pos.x, this.lastSeen.z - this.pos.z); aim = 1;
        if (this.path?.length) { want = run; aim = 0; face = null; if (this.sees && far < 9) this.path = []; break; }
        if (this.sees) { this.exposed += dt; this.fireAt(dt, far); if (this.wait < 0 && !this.post && !B.down) { this.wait = rand(4, 9); const s = this.findCover(); if (s && this.go(s)) this.crouchTo = rand() < 0.5 ? 1 : 0; } }
        else {
          this.exposed = 0; this.burst = 0; this.cool = Math.max(this.cool, 0.35);
          if (this.unseen > 1.2 && this.crouchTo && rand() < dt) this.crouchTo = 0;
          if (!this.post && this.unseen > 3 && this.wait < 0) { this.wait = rand(3, 7); const k = this.game.world.cell(a.copy(this.lastSeen).add(b.set(rand(-9, 9), 0, rand(-9, 9)))); if (k >= 0) { this.go(this.game.world.spot(k, V())); this.path = this.path.slice(0, 14); this.crouchTo = 0; } }
          if (this.unseen > 28) { this.state = 'search'; this.goal = this.lastSeen.clone(); this.lookAt = this.goal; this.path = null; this.urgent = false; this.wait = 8; this.reaction = 0; this.notice = 0; }
        }
      }
    }
    // hurt: treat the worst wound as soon as nobody is shooting at them
    const job = (this.state !== 'combat' || this.unseen > 1.6) && !want && !B.out && (B.flow > 0.8 || this.unseen > 7) && B.jobs().find(j => j.item !== 'pain');
    this.tend = job || null; if (job) { aim = 0; if (B.work(job, dt)) play('velcro', { at: this.pos, volume: 0.5, far: 2 }); if (!B.down) this.crouchTo = 1; }
    if (B.down) { want = 0; this.crouchTo = 0; if (B.sleep > 0) aim = 0; }
    if (this.slide.lengthSq() > 0.0004) { this.pos.addScaledVector(this.slide, dt); this.game.world.push(this.pos, 1.7, 0.25); this.slide.multiplyScalar(Math.exp(-dt * 7)); }
    // walking
    if (want && this.path?.length) {
      const t = this.path[0], dx = t.x - this.pos.x, dz = t.z - this.pos.z, l = Math.hypot(dx, dz), s = Math.min(this.speed * dt, l);
      if (l > 0.01) { this.pos.x += dx / l * s; this.pos.z += dz / l * s; }
      this.pos.y += (t.y - this.pos.y) * Math.min(1, dt * 8);
      if (l < 0.35) this.path.shift();
      face = Math.atan2(dx, dz); this.crouchTo = 0;
    }
    this.speed += clamp(want - this.speed, -dt * 9, dt * 6);
    if (face !== null) { let t = (face - this.yaw) % 6.2832; if (t > Math.PI) t -= 6.2832; if (t < -Math.PI) t += 6.2832; this.yaw += clamp(t, -dt * 5, dt * 5) * (this.state === 'guard' ? 0.4 : 1); }
    this.aim += clamp(aim - this.aim, -dt * 4, dt * 4.5); this.crouch += clamp(this.crouchTo - this.crouch, -dt * 3.2, dt * 3.2);
  }
  fireAt(dt, far) {
    this.cool -= dt;
    if (this.aim < 0.93 || this.cool > 0) return;
    if (this.burst <= 0) { this.burst = far > 70 ? 1 + Math.floor(rand(2)) : 2 + Math.floor(rand(4)); }
    this.cool = 0.1; this.burst--; this.shots++;
    if (this.burst <= 0) this.cool = (this.shots > 28 ? 2.8 : rand(0.5, 1.5) + far * 0.004) * (1 + this.body.arm('right'));
    if (this.shots > 28 && this.burst <= 0) this.shots = 0;
    const h = HOLD[GUN[this.kind]], pos = V().fromArray(h.muzzle).applyMatrix4(this.gunMatrix), p = this.game.player;
    const s = (1 + this.body.shake * 1.6 + this.body.arm('right') * 1.2 + this.body.arm('left') * 0.6) * (0.05 - Math.min(this.exposed * 0.012, 0.036)) * (p.speed > 4 ? 1.7 : p.speed > 1 ? 1.25 : 1) * (this.boss ? 0.8 : 1);
    const bell = () => (rand() + rand() + rand() - 1.5) * 1.3;
    const dir = V().subVectors(this.target, pos).normalize(); dir.x += bell() * s; dir.y += bell() * s + far * 0.000012; dir.z += bell() * s; dir.normalize();
    const gun = GUN[this.kind], cal = GUNS[gun].cal;
    this.game.fx.shoot(pos, dir, `${cal}/${this.ammo}`, this, 1); this.game.fx.flash(pos, dir, 1);
    play('shot', { at: pos, volume: 1, far: 16, rate: cal === '7.62' ? 0.88 : 0.98, reverb: 0.5, delay: Math.max(0, far / 343 - 0.02) });
    this.vUp += KICK[gun].up * rand(0.8, 1.2) * (1 + this.body.shake); this.vBack += KICK[gun].back;
    if (far < 30) this.game.fx.eject(a.copy(pos).addScaledVector(dir, -0.45), b.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw)), 1, this.pos.y);
    for (const x of this.squad.list) if (!x.dead && x.state !== 'combat' && x.state !== 'search' && x.pos.distanceTo(this.pos) < 80) x.alert(this.lastSeen, true);
  }

  // ---------- Getting hit ----------
  test(from, dir, max) { // where a bullet path meets this body
    if (this.dead && this.fallen > 1) return null;
    a.set(this.pos.x, this.pos.y + 0.9, this.pos.z).sub(from);
    const t = clamp(a.dot(dir), 0, max); if (a.addScaledVector(dir, -t).lengthSq() > 1.7) return null;
    return strike(from, dir, max, this.caps());
  }
  caps() {
    const B = this.bones, P = n => posOf(B[n], V()), head = P('Head'), hips = P('Hips'), chest = P('Neck'), f = this.frame();
    chest.lerp(hips, 0.17 / chest.distanceTo(hips)); // stops at the neck so a face shot is a headshot
    const caps = [...headCaps(f.head, f.up, f.look, this.body.helmet > 0), ['neck', '', chest, head, 0.075], ['torso', '', hips, chest, 0.2]];
    for (const s of ['Left', 'Right']) { const k = P(s + 'Leg'), n = s.toLowerCase(), el = P(s + 'ForeArm'); caps.push(['thigh', n, P(s + 'UpLeg'), k, 0.095], ['shin', n, k, P(s + 'Foot'), 0.075], ['upperArm', n, P(s + 'Arm'), el, 0.065], ['foreArm', n, el, P(s + 'Hand'), 0.05]); }
    return caps;
  }
  frame() {
    const B = this.bones, hips = posOf(B.Hips, V()), neck = posOf(B.Neck, V()), fwd = V().set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), up = V().setFromMatrixColumn(B.Head.matrixWorld, 1).normalize(), look = V().setFromMatrixColumn(B.Head.matrixWorld, 2).normalize();
    return { hips, neck, head: posOf(B.Head, V()).addScaledVector(up, 0.105).addScaledVector(look, 0.045), up, fwd, look, right: V().set(-fwd.z, 0, fwd.x) };
  }
  hit(h, cal, speed, dir) { return this.react(this.body.hit(h, cal, speed, dir, this.frame()), dir); }
  cut(h, dir, kind) { return this.react(this.body.cut(h, dir, this.frame(), kind), dir); }
  get unaware() { return this.state !== 'combat' || this.body.out; }
  react(r, dir) { // flinch, stagger, and decide whether this one is out of the fight
    if (this.dead) return r;
    const push = clamp(r.push ?? 0, 0.05, 0.7), fallen = this.body.down && !this.sit;
    this.tiltAxis.crossVectors(UP, dir).normalize(); this.vTilt += push * 7; this.slide.addScaledVector(a.copy(dir).setY(0), push * 1.6); this.vBack += push * 3; this.vUp += rand(-1, 1) * push * 4;
    if (this.body.gone) { this.die(dir, r.part); r.killed = true; return r; }
    if (fallen) play('body', { at: this.pos, volume: 0.7, far: 3, delay: 0.35 });
    if (this.state !== 'combat') { this.lastSeen.copy(this.game.player.feet); this.unseen = 1; this.fight(); }
    this.cool = Math.max(this.cool, 0.35 + push * 2.5); this.aim *= 1 - push; this.exposed *= 0.5; this.wait = Math.min(this.wait, 0.4);
    return r;
  }
  die(dir, part) {
    this.dead = true; this.state = 'dead'; this.fallen = 0; this.path = [];
    dir ??= V().set(rand(-1, 1), 0, rand(-1, 1));
    const f = dir.x * Math.sin(this.yaw) + dir.z * Math.cos(this.yaw);
    this.fall = { back: f < 0 ? 1 : -1, twist: rand(-0.6, 0.6), r: V().set(rand(-0.75, -0.35), rand(0.7, 1.5), 0), l: V().set(rand(0.35, 0.75), rand(0.7, 1.5), 0), knee: rand(0.2, 1), knee2: rand(0.2, 1), speed: part === 'head' ? 1.15 : 0.9 };
    if (this.speed > 2) this.fall.back = -1;
  }

  // ---------- Pose ----------
  update(dt, index) {
    this.age += dt;
    this.bleeding(dt);
    if (this.dead) { if (this.fallen > 1.6) return; }
    else if (this.body.gone) { this.die(null, 'blood'); this.game.killed(this, 'blood'); }
    else if (this.held) { this.speed = 0; this.aim = 0; this.path = null; } // grabbed from behind
    else { this.look -= dt; if (this.look < 0) { this.sense(0.18); this.look = 0.18; } this.think(dt); }
    const far = this.pos.distanceTo(this.game.player.head), every = this.first || far < 45 ? 1 : far < 110 ? 2 : 4;
    this.lod0.visible = far < 26; this.lod1.visible = !this.lod0.visible;
    this.skip += dt;
    if ((this.game.frame + index) % every) return;
    this.first = false;
    this.pose(this.skip); this.skip = 0;
  }
  bleeding(dt) { // drops while walking, a growing pool when down
    const B = this.body; if (!this.dead) B.update(dt, this.speed);
    if (!B.wounds.length) return;
    if (this.dead ? this.fallen > 0.8 : this.sit > 0.9) {
      if (this.lost > 1600) return; this.lost += Math.max(B.flow ?? 0, this.dead && this.lost < 250 ? 14 : 0) * dt * 0.8;
      if (!this.pool) this.pool = this.game.fx.pool(posOf(this.bones.Hips, a).setY(this.pos.y + 0.012)); if ((this.game.frame & 7) === 0) this.game.fx.spread(this.pool, this.lost);
    } else if (B.flow > 1.5 && (this.dripAt = (this.dripAt ?? 0) - dt * Math.min(4, B.flow / 6)) < 0) { this.dripAt = 0.5; this.game.fx.drip(a.set(this.pos.x + rand(-0.12, 0.12), this.pos.y + 0.01, this.pos.z + rand(-0.12, 0.12))); }
  }
  pose(dt) {
    const B = this.bones, r = this.root, run = smooth(this.speed, 2, 3.4), walk = smooth(this.speed, 0.05, 0.9) * (1 - run);
    this.act.walk.weight = walk; this.act.run.weight = run; this.act.idle.weight = Math.max(1 - walk - run, 0.001);
    this.act.walk.timeScale = this.speed / 1.5; this.act.run.timeScale = this.speed / 4.2;
    for (const [o, turn] of this.rest ?? []) o.quaternion.copy(turn); // undo last frame's bending before the walk cycle moves the bones
    this.mixer.update(dt);
    this.rest ??= ['Head', 'Spine', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'].map(n => [B[n], Q()]); for (const [o, turn] of this.rest) turn.copy(o.quaternion);
    const limp = this.dead ? 0 : Math.max(this.body.limbs.leftLeg.hurt, this.body.limbs.rightLeg.hurt) * (walk + run);
    this.sit += clamp((this.body.down && !this.dead ? 1 : 0) - this.sit, -dt * (this.dead ? 1.6 : 0.8), dt * 2.4); spring(this, 'tilt', 'vTilt', 9, dt); spring(this, 'up', 'vUp', 13, dt); spring(this, 'back', 'vBack', 20, dt);
    r.position.copy(this.pos); r.position.y -= Math.max(0, Math.sin(this.age * 7)) * 0.07 * limp; r.rotation.set(0, this.yaw, Math.sin(this.age * 7) * 0.09 * limp);
    if (!this.dead && Math.abs(this.tilt) > 0.002) r.quaternion.premultiply(q.setFromAxisAngle(this.tiltAxis, Math.min(this.tilt, 0.35)));
    let down = 0;
    if (this.dead) { // topple over: slow at first, then faster, like a real fall
      this.fallen += dt * this.fall.speed; down = Math.min(1, this.fallen / 0.75) ** 2.1;
      if (this.fallen >= 0.75 && !this.thud) { this.thud = true; play('body', { at: this.pos, volume: 0.9, far: 3 }); }
      r.rotation.set(-this.fall.back * down * 1.5, this.yaw + this.fall.twist * down, 0, 'YXZ');
      r.position.y += down * 0.13 - Math.sin(down * Math.PI) * 0.12;
    }
    const sit = this.sit * this.sit * (3 - 2 * this.sit);
    if (sit > 0.01) { // on the ground, legs out in front, still able to fight
      r.updateMatrixWorld(true); const f = V().set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), side = V().set(f.z, 0, -f.x), L = posOf(B.LeftFoot, V()), R = posOf(B.RightFoot, V());
      L.addScaledVector(f, 0.62 * sit).addScaledVector(side, 0.08 * sit).lerp(a.copy(L).setY(this.pos.y + 0.1), sit); R.addScaledVector(f, 0.42 * sit).addScaledVector(side, -0.1 * sit).lerp(a.copy(R).setY(this.pos.y + 0.1), sit);
      r.position.y -= 0.78 * sit; r.updateMatrixWorld(true);
      if (!this.dead) { reach(B.LeftUpLeg, B.LeftLeg, B.LeftFoot, L, V().set(0, 1, 0).addScaledVector(side, 0.3)); reach(B.RightUpLeg, B.RightLeg, B.RightFoot, R, V().set(0, 1, 0).addScaledVector(side, -0.5)); }
    }
    const lean = (this.dead ? 0 : -0.28 * sit - Math.min(this.back * 3, 0.12) + (this.body.sleep > 0 ? 0.7 * sit : 0));
    if (Math.abs(lean) > 0.003) { a.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); setTurn(B.Spine, q.setFromAxisAngle(a, lean).multiply(turnOf(B.Spine, q2))); }
    r.updateMatrixWorld(true);
    const low = this.dead ? 0 : this.crouch;
    if (low > 0.02) { // crouch: drop the hips and bend the knees
      const L = posOf(B.LeftFoot, V()), R = posOf(B.RightFoot, V()), f = a.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).clone(), side = V().set(f.z, 0, -f.x);
      L.addScaledVector(f, 0.24 * low); R.addScaledVector(f, -0.26 * low); R.y += 0.06 * low;
      r.position.y -= 0.55 * low; r.updateMatrixWorld(true);
      reach(B.LeftUpLeg, B.LeftLeg, B.LeftFoot, L, V().copy(f).addScaledVector(side, 0.25)); reach(B.RightUpLeg, B.RightLeg, B.RightFoot, R, V().copy(f).addScaledVector(side, -0.25));
    }
    if (this.dead) for (const [s, k] of [['Left', this.fall.knee], ['Right', this.fall.knee2]]) { B[s + 'Leg'].rotateX(-0.9 * k * down * (this.fall.back > 0 ? 1 : 0.4)); B[s + 'UpLeg'].rotateX(0.35 * k * down * this.fall.back); B[s + 'UpLeg'].updateMatrixWorld(true); }
    // where the rifle sits: against the shoulder, pointed at you or lowered
    const shoulder = posOf(B.RightArm, V()), F = V().set(0, 0, 1).applyQuaternion(r.quaternion), S = V().set(-1, 0, 0).applyQuaternion(r.quaternion), U = V().set(0, 1, 0).applyQuaternion(r.quaternion);
    const ease = this.aim * this.aim * (3 - 2 * this.aim), hold = HOLD[GUN[this.kind]];
    const lowDir = V().copy(F).multiplyScalar(0.62).addScaledVector(U, -0.55).addScaledVector(S, -0.42).normalize(), dir = V().subVectors(this.sees ? this.target : a.copy(this.lookAt && this.state === 'search' ? this.lookAt : this.lastSeen).setY((this.state === 'combat' || this.state === 'search' ? a.y : this.pos.y) + 1.2), shoulder).normalize();
    if (dir.dot(F) < 0.3) dir.copy(F);
    dir.lerpVectors(lowDir, dir, ease).normalize();
    dir.addScaledVector(U, this.up * 1.6);
    if (this.dead) { dir.copy(lowDir).addScaledVector(S, -down).normalize(); }
    m.lookAt(junk.set(0, 0, 0), dir, U); this.gunTurn.setFromRotationMatrix(m);
    this.gunPos.copy(shoulder).addScaledVector(S, -0.06).addScaledVector(F, 0.09 - Math.min(this.back, 0.07)).addScaledVector(U, -0.05 - (1 - ease) * 0.1).sub(a.set(0, 0.15, 0).applyQuaternion(this.gunTurn));
    this.gunMatrix.compose(this.gunPos, this.gunTurn, g.set(1, 1, 1));
    // hands
    const grip = V().fromArray(hold.grip).applyMatrix4(this.gunMatrix), front = V().fromArray(hold.front).applyMatrix4(this.gunMatrix);
    const side = V().set(1, 0, 0).applyQuaternion(this.gunTurn), gu = V().set(0, 1, 0).applyQuaternion(this.gunTurn);
    const wr = V().copy(grip).addScaledVector(dir, -0.085).addScaledVector(side, 0.025), wl = V().copy(front).addScaledVector(side, -0.085).addScaledVector(gu, -0.045);
    if (this.dead) { wr.lerp(a.copy(this.fall.r).applyMatrix4(r.matrixWorld), down); wl.lerp(a.copy(this.fall.l).applyMatrix4(r.matrixWorld), Math.min(1, down * 1.5)); }
    reach(B.RightArm, B.RightForeArm, B.RightHand, wr, V().copy(S).multiplyScalar(0.8).addScaledVector(U, -1));
    reach(B.LeftArm, B.LeftForeArm, B.LeftHand, wl, V().copy(S).multiplyScalar(-0.5).addScaledVector(U, -1));
    if (!this.dead) {
      setTurn(B.RightHand, q.copy(this.gunTurn).multiply(this.handFix.Right));
      m.makeBasis(V().crossVectors(side, dir), dir, V().copy(side).negate()); setTurn(B.LeftHand, q.setFromRotationMatrix(m).multiply(this.handFix.Left));
      if (ease > 0.02) { posOf(B.Head, a); a.y += 0.05; b.subVectors(this.sees ? this.game.player.head : this.lastSeen, a).normalize(); if (this.sees && b.dot(F) > 0.4) { q2.setFromUnitVectors(F, b); q.identity().slerp(q2, ease * 0.8); setTurn(B.Head, q.multiply(turnOf(B.Head, q2))); } }
      if (this.held) { a.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); setTurn(B.Head, q.setFromAxisAngle(a, -0.45 * Math.min(1, this.held * 4)).multiply(turnOf(B.Head, q2))); } // head pulled back
    } else if (down > 0.5) { // rifle slides out of the hands
      this.gunPos.lerp(a.set(0.5, 1.1, 0).applyMatrix4(r.matrixWorld), (down - 0.5) * 2); this.gunPos.y = Math.max(this.gunPos.y * (1 - down) + (this.pos.y + 0.05) * down, this.pos.y + 0.04);
      this.gunMatrix.compose(this.gunPos, q.setFromEuler(new THREE.Euler(0, this.yaw + 1, down * 1.5, 'YXZ')), g.set(1, 1, 1));
    }
  }
}
