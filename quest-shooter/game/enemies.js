// Enemy soldiers: how they move, see, hear, aim, shoot and fall
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { load, play, rand, pick, clamp, smooth } from './core.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const a = V(), b = V(), c = V(), d = V(), e = V(), g = V(), q = Q(), q2 = Q(), q3 = Q(), m = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), junk = V();
const posOf = (o, out) => out.setFromMatrixPosition(o.matrixWorld);
const turnOf = (o, out) => { o.matrixWorld.decompose(junk, out, g); return out; };
const setTurn = (bone, world) => { bone.quaternion.copy(turnOf(bone.parent, q3).invert().multiply(world)); bone.updateMatrixWorld(true); };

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

const GUN = { fsb: 'akm', swat: 'scarh' };
const HOLD = { akm: { grip: [0, 0.145, -0.28], front: [0, 0.2, -0.52], muzzle: [0, 0.223, -0.88] }, scarh: { grip: [0, 0.085, -0.095], front: [0, 0.145, -0.4], muzzle: [0, 0.168, -0.75] } };

export class Squad {
  constructor(scene, game) { this.scene = scene; this.game = game; this.list = []; }
  async ready() {
    if (this.kinds) return;
    this.kinds = {};
    for (const k of ['fsb', 'swat']) (this.kinds[k] = await load(`enemy/${k}`)).scene.traverse(o => { if (o.isMesh) Object.assign(o.material, { roughnessMap: null, metalnessMap: null, metalness: 0, roughness: 0.82 }); }); // cloth, not plastic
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
  constructor(squad, kind, pos, { post, boss, hp = 100 } = {}) {
    this.squad = squad; this.game = squad.game; this.kind = kind; this.pos = pos.clone(); this.home = pos.clone(); this.post = post || boss; this.boss = boss; this.hp = hp;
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
  eye(out) { return out.set(this.pos.x, this.pos.y + 1.6 - this.crouch * 0.55, this.pos.z); }

  // ---------- Senses ----------
  sense(dt) {
    const p = this.game.player;
    if (p.dead || this.state === 'stun') { this.sees = false; return; }
    this.eye(a); b.copy(p.head);
    const far = a.distanceTo(b), range = this.state === 'combat' ? 260 : 130;
    let seen = false;
    if (far < range) {
      c.subVectors(b, a).normalize();
      const facing = c.x * Math.sin(this.yaw) + c.z * Math.cos(this.yaw);
      if (facing > (this.state === 'combat' ? -0.2 : 0.42) || far < 1.6) {
        d.set(p.head.x, p.feet.y + (p.head.y - p.feet.y) * 0.55, p.head.z);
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
    this.state = 'search'; this.goal = pos.clone(); this.urgent = urgent; this.path = null; this.wait = rand(5, 10); this.lookAt = pos.clone(); this.react = rand(0.3, 0.9);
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
    this.wait -= dt; let want = 0, aim = 0, face = null;
    switch (this.state) {
      case 'stun': aim = 0; this.crouchTo = 1; if (this.wait < 0) { this.state = 'search'; this.goal = this.pos.clone(); this.path = []; this.wait = 4; } break;
      case 'guard': if (this.wait < 0) { this.wait = rand(4, 9); this.turnTo = this.yaw + rand(-1.6, 1.6); } if (this.turnTo !== undefined) face = this.turnTo; this.crouchTo = 0; break;
      case 'patrol':
        this.crouchTo = 0;
        if (this.path?.length) want = 1.45;
        else if (this.wait < 0) { const k = this.game.world.cell(a.set(this.home.x + rand(-24, 24), 0, this.home.z + rand(-24, 24))); if (k >= 0 && this.go(this.game.world.spot(k, V()))) this.wait = rand(3, 8); }
        break;
      case 'search':
        this.react -= dt; face = Math.atan2(this.lookAt.x - this.pos.x, this.lookAt.z - this.pos.z); aim = 0.85;
        if (this.react > 0) break;
        if (!this.path && !this.post) { if (this.go(this.goal)) { this.path = this.path.slice(0, -2); } }
        if (this.path?.length) { want = this.urgent ? 4 : 1.7; aim = this.urgent ? 0 : 0.5; face = null; this.wait = rand(5, 9); }
        else if (this.path || this.post) { face = this.yaw + Math.sin(this.age * 0.9) * 0.5; if (this.wait < 0) { this.state = this.post ? 'guard' : 'patrol'; this.notice = 0; } }
        break;
      case 'combat': {
        face = Math.atan2(this.lastSeen.x - this.pos.x, this.lastSeen.z - this.pos.z); aim = 1;
        if (this.path?.length) { want = 4.3; aim = 0; face = null; if (this.sees && far < 9) this.path = []; break; }
        if (this.sees) { this.exposed += dt; this.fireAt(dt, far); if (this.wait < 0 && !this.post) { this.wait = rand(4, 9); const s = this.findCover(); if (s && this.go(s)) this.crouchTo = rand() < 0.5 ? 1 : 0; } }
        else {
          this.exposed = 0; this.burst = 0; this.cool = Math.max(this.cool, 0.35);
          if (this.unseen > 1.2 && this.crouchTo && rand() < dt) this.crouchTo = 0;
          if (!this.post && this.unseen > 3 && this.wait < 0) { this.wait = rand(3, 7); const k = this.game.world.cell(a.copy(this.lastSeen).add(b.set(rand(-9, 9), 0, rand(-9, 9)))); if (k >= 0) { this.go(this.game.world.spot(k, V())); this.path = this.path.slice(0, 14); this.crouchTo = 0; } }
          if (this.unseen > 28) { this.state = 'search'; this.goal = this.lastSeen.clone(); this.lookAt = this.goal; this.path = null; this.urgent = false; this.wait = 8; this.react = 0; this.notice = 0; }
        }
      }
    }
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
    if (this.burst <= 0) this.cool = this.shots > 28 ? 2.8 : rand(0.5, 1.5) + far * 0.004;
    if (this.shots > 28 && this.burst <= 0) this.shots = 0;
    const h = HOLD[GUN[this.kind]], pos = V().fromArray(h.muzzle).applyMatrix4(this.gunMatrix), p = this.game.player;
    const s = (0.05 - Math.min(this.exposed * 0.012, 0.036)) * (p.speed > 4 ? 1.7 : p.speed > 1 ? 1.25 : 1) * (this.boss ? 0.8 : 1);
    const bell = () => (rand() + rand() + rand() - 1.5) * 1.3;
    const dir = V().subVectors(this.target, pos).normalize(); dir.x += bell() * s; dir.y += bell() * s + far * 0.000012; dir.z += bell() * s; dir.normalize();
    const cal = this.kind === 'fsb' ? '7.62x39' : '7.62';
    this.game.fx.shoot(pos, dir, cal, this, 1); this.game.fx.flash(pos, dir, 1);
    play('shot', { at: pos, volume: 1, far: 16, rate: cal === '7.62' ? 0.88 : 0.98, reverb: 0.5, delay: Math.max(0, far / 343 - 0.02) });
    this.kick = 1;
    for (const x of this.squad.list) if (!x.dead && x.state !== 'combat' && x.state !== 'search' && x.pos.distanceTo(this.pos) < 80) x.alert(this.lastSeen, true);
  }

  // ---------- Getting hit ----------
  test(from, dir, max) { // where a bullet path meets this body
    if (this.dead && this.fallen > 1) return null;
    a.set(this.pos.x, this.pos.y + 0.9, this.pos.z).sub(from);
    const t = clamp(a.dot(dir), 0, max); if (a.addScaledVector(dir, -t).lengthSq() > 1.7) return null;
    const B = this.bones; let best = null;
    const ball = (part, p1, p2, r) => { // capsule check
      b.subVectors(p2, p1); c.subVectors(from, p1);
      const bb = b.dot(b), bd = b.dot(dir), bc = b.dot(c), dc = dir.dot(c), den = bb - bd * bd;
      let u = den > 1e-6 ? clamp((bc - bd * dc) / den, 0, 1) : 0, s = clamp(bd * u - dc, 0, max); u = bb > 1e-6 ? clamp((s * bd + bc) / bb, 0, 1) : 0; s = clamp(bd * u - dc, 0, max);
      const gap = d.copy(from).addScaledVector(dir, s).sub(e.copy(p1).addScaledVector(b, u)).length();
      if (gap < r) { const at = Math.max(0, s - Math.sqrt(r * r - gap * gap)); if (!best || at < best.at) best = { part, at }; }
    };
    const P = n => posOf(B[n], V()), head = P('Head'), top = V().copy(head).add(V().subVectors(head, P('Neck')).multiplyScalar(1.05));
    ball('head', head, top, 0.125); const hips = P('Hips'), chest = P('Neck'); chest.lerp(hips, 0.17 / chest.distanceTo(hips)); ball('body', hips, chest, 0.2); // stops at the neck so a face shot is a headshot
    for (const s of ['Left', 'Right']) { const k = P(s + 'Leg'); ball('leg', P(s + 'UpLeg'), k, 0.095); ball('leg', k, P(s + 'Foot'), 0.075); ball('arm', P(s + 'Arm'), P(s + 'ForeArm'), 0.065); }
    return best;
  }
  hurt(part, amount, dir) { // returns true when this kills
    if (this.dead) return false;
    this.hp -= part === 'head' ? 999 : amount;
    this.kick = 1.5;
    if (this.hp <= 0) { this.die(dir, part); return true; }
    if (this.state !== 'combat') { this.lastSeen.copy(this.game.player.feet); this.unseen = 1; this.fight(); }
    this.cool = Math.max(this.cool, 0.5); this.aim *= 0.5; this.wait = Math.min(this.wait, 0.4);
    return false;
  }
  die(dir, part) {
    this.dead = true; this.state = 'dead'; this.fallen = 0; this.path = [];
    const f = dir.x * Math.sin(this.yaw) + dir.z * Math.cos(this.yaw);
    this.fall = { back: f < 0 ? 1 : -1, twist: rand(-0.6, 0.6), r: V().set(rand(-0.75, -0.35), rand(0.7, 1.5), 0), l: V().set(rand(0.35, 0.75), rand(0.7, 1.5), 0), knee: rand(0.2, 1), knee2: rand(0.2, 1), speed: part === 'head' ? 1.15 : 0.9 };
    if (this.speed > 2) this.fall.back = -1;
  }

  // ---------- Pose ----------
  update(dt, index) {
    this.age += dt;
    if (this.dead) { if (this.fallen > 1.6) return; }
    else { this.look -= dt; if (this.look < 0) { this.sense(0.18); this.look = 0.18; } this.think(dt); }
    const far = this.pos.distanceTo(this.game.player.head), every = this.first || far < 45 ? 1 : far < 110 ? 2 : 4;
    this.lod0.visible = far < 26; this.lod1.visible = !this.lod0.visible;
    this.skip += dt;
    if ((this.game.frame + index) % every) return;
    this.first = false;
    this.pose(this.skip); this.skip = 0;
  }
  pose(dt) {
    const B = this.bones, r = this.root, run = smooth(this.speed, 2, 3.4), walk = smooth(this.speed, 0.05, 0.9) * (1 - run);
    this.act.walk.weight = walk; this.act.run.weight = run; this.act.idle.weight = Math.max(1 - walk - run, 0.001);
    this.act.walk.timeScale = this.speed / 1.5; this.act.run.timeScale = this.speed / 4.2;
    this.mixer.update(dt);
    r.position.copy(this.pos); r.rotation.set(0, this.yaw, 0);
    let down = 0;
    if (this.dead) { // topple over: slow at first, then faster, like a real fall
      this.fallen += dt * this.fall.speed; down = Math.min(1, this.fallen / 0.75) ** 2.1;
      if (this.fallen >= 0.75 && !this.thud) { this.thud = true; play('body', { at: this.pos, volume: 0.9, far: 3 }); this.game.fx.blood.add(a.set(this.pos.x, this.pos.y + 0.02, this.pos.z), UP, rand(0.6, 1.1)); }
      r.rotation.set(-this.fall.back * down * 1.5, this.yaw + this.fall.twist * down, 0, 'YXZ');
      r.position.y += down * 0.13 - Math.sin(down * Math.PI) * 0.12;
    }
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
    this.kick = Math.max(0, (this.kick ?? 0) - dt * 9); dir.addScaledVector(U, this.kick * 0.012);
    if (this.dead) { dir.copy(lowDir).addScaledVector(S, -down).normalize(); }
    m.lookAt(junk.set(0, 0, 0), dir, U); this.gunTurn.setFromRotationMatrix(m);
    this.gunPos.copy(shoulder).addScaledVector(S, -0.06).addScaledVector(F, 0.09 - this.kick * 0.012).addScaledVector(U, -0.05 - (1 - ease) * 0.1).sub(a.set(0, 0.15, 0).applyQuaternion(this.gunTurn));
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
    } else if (down > 0.5) { // rifle slides out of the hands
      this.gunPos.lerp(a.set(0.5, 1.1, 0).applyMatrix4(r.matrixWorld), (down - 0.5) * 2); this.gunPos.y = Math.max(this.gunPos.y * (1 - down) + (this.pos.y + 0.05) * down, this.pos.y + 0.04);
      this.gunMatrix.compose(this.gunPos, q.setFromEuler(new THREE.Euler(0, this.yaw + 1, down * 1.5, 'YXZ')), g.set(1, 1, 1));
    }
  }
}
