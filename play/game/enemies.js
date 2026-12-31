// Enemy soldiers: how they move, see, hear, aim, shoot and fall
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { warmAll } from './thermal.js';
import { load, play, rand, pick, clamp, smooth } from './core.js';
import { CAL, GUNS, RULES, LEVELS, wearKg, gunKg } from './data.js';
import { Body, strike, headCaps } from './body.js';
import { LOOK, blocks } from './looks.js';
import { impulse, spring } from './guns.js';
import { Ragdoll } from './ragdoll.js';
import { fall } from './ground.js';
import { Wounds } from './wounds.js';
import { Dressed } from './ghillie.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const a = V(), b = V(), c = V(), d = V(), e = V(), g = V(), q = Q(), q2 = Q(), q3 = Q(), m = new THREE.Matrix4(), m2 = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), junk = V();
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

// thug: a gangster in street clothes. militia: a fighter with an old AK. fsb: a soldier. swat: special forces
const LOOKS = { thug: ['gunman1', 'gunman2'], militia: ['gunman1', 'gunman3', 'gunman4', 'gunman4'], fsb: ['fsb'], swat: ['swat'], hostage: ['gunman2'] };
const ARMS = { thug: ['m9', 'm9', 'm9', 'm9', 'mp5', 'mp5', 'r870', 'akm'], militia: ['akm'], fsb: ['ak74m'], swat: ['scarh'], hostage: ['akm'] };
export const LIGHTGUNS = ['akm', 'ak74m', 'scarh', 'mp5', 'm9', 'r870', 'svd'];
const STYLE = { // how each gun is used: longest useful distance, shots in a row, seconds between them, how much wider than a rifle, reload time
  akm: { far: 999, row: [2, 6], gap: [0.1, 0.1], wide: 1, load: 3.1 }, ak74m: { far: 999, row: [2, 6], gap: [0.092, 0.092], wide: 1, load: 3 }, scarh: { far: 999, row: [2, 6], gap: [0.1, 0.1], wide: 1, load: 2.7 },
  mp5: { far: 110, row: [3, 8], gap: [0.075, 0.075], wide: 1.15, load: 2.9 }, m9: { far: 55, row: [1, 4], gap: [0.2, 0.42], wide: 1.5, load: 2.2 }, r870: { far: 45, row: [1, 3], gap: [0.95, 1.4], wide: 1, load: 6.5 }, svd: { far: 999, row: [1, 2], gap: [0.6, 1.1], wide: 0.8, load: 3.4 },
};
const TIE = new THREE.TorusGeometry(0.05, 0.004, 5, 20).scale(1.25, 0.7, 2); TIE.look = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.5 }); // the cable tie round a hostage's wrists
const WEAR = { // what each kind wears, the same gear you can pick
  thug: () => ({ clothes: 'tshirt', shoes: 'tennis', helmet: 'none', vest: rand() < 0.12 ? 'soft' : 'none', med: 'none' }), // now and then a hidden vest under the jacket
  militia: look => ({ clothes: 'uniform', shoes: 'boots', helmet: look === 'gunman3' ? 'light' : 'none', vest: look === 'gunman3' ? 'soft' : 'none', med: rand() < 0.5 ? 'basic' : 'none' }),
  fsb: () => ({ clothes: 'uniform', shoes: 'boots', helmet: 'light', vest: rand() < 0.75 ? 'iii' : 'soft', med: 'basic' }),
  hostage: () => ({ clothes: 'uniform', shoes: 'boots', helmet: 'none', vest: 'none', med: 'none' }),
  swat: () => ({ clothes: 'uniform', shoes: 'boots', helmet: 'heavy', vest: 'iv', med: 'basic' }),
};
const KICK = {}; for (const k of LIGHTGUNS) { const g = GUNS[k], J = impulse(CAL[g.cal], g.brake), kg = g.kg + 0.8; KICK[k] = { up: J * 0.13 / (kg * (g.m[0] / 100) ** 2 / 3 + 0.08), back: J / (kg + 1.2) }; }
const HOLD = { akm: { grip: [0, 0.145, -0.28], front: [0, 0.2, -0.52], muzzle: [0, 0.223, -0.88] }, scarh: { grip: [0, 0.085, -0.095], front: [0, 0.145, -0.4], muzzle: [0, 0.168, -0.75] },
  ak74m: { grip: [0, 0.13, -0.282], front: [0, 0.185, -0.53], muzzle: [0, 0.207, -0.94], y: 0.135 }, mp5: { grip: [0, 0.105, -0.35], front: [0, 0.19, -0.57], muzzle: [0, 0.225, -0.68] }, r870: { grip: [-0.015, 0.071, -0.32], front: [-0.015, 0.125, -0.66], muzzle: [-0.015, 0.16, -1.02], y: 0.09 },
  svd: { grip: [0, 0.085, -0.3], front: [0, 0.125, -0.64], muzzle: [0, 0.144, -1.25], y: 0.1 },
  m9: { grip: [0, 0.05, -0.03], front: [0, 0.055, -0.03], muzzle: [0, 0.127, -0.218], y: 0.12, pistol: true } };

// where the magazine is on each of these guns: every loose piece of the model inside this box (x, y, z from and to)
const CLIP = { akm: [-0.03, 0.05, 0, 0.225, -0.57, -0.375], ak74m: [-0.03, 0.03, -0.01, 0.21, -0.52, -0.385], scarh: [-0.03, 0.03, 0, 0.139, -0.29, -0.2], mp5: [-0.03, 0.03, -0.01, 0.19, -0.57, -0.465], svd: [-0.02, 0.02, 0, 0.14, -0.52, -0.42], m9: [-0.0095, 0.0095, 0, 0.107, -0.067, -0.012] };
function split(mesh, box) { // the gun without its magazine, the magazine alone, and the middle of the magazine
  const G = mesh.geometry, P = G.attributes.position, I = G.index.array, ids = new Map(), weld = [], up = [], find = x => { while (up[x] !== x) x = up[x]; return x; };
  const at = i => a.fromBufferAttribute(P, i).applyMatrix4(mesh.matrixWorld);
  for (let i = 0; i < P.count; i++) { const k = at(i).toArray().map(x => Math.round(x * 2000)).join(); if (!ids.has(k)) { ids.set(k, up.length); up.push(up.length); } weld.push(ids.get(k)); }
  for (let i = 0; i < I.length; i += 3) for (const j of [1, 2]) up[find(weld[I[i]])] = find(weld[I[i + j]]);
  const out = new Set(), all = new THREE.Box3(), room = new THREE.Box3(new THREE.Vector3(box[0], box[2], box[4]), new THREE.Vector3(box[1], box[3], box[5])).expandByScalar(0.001); for (let i = 0; i < P.count; i++) if (!room.containsPoint(at(i))) out.add(find(weld[i]));
  const parts = [[], []]; for (let i = 0; i < I.length; i += 3) { const mag = !out.has(find(weld[I[i]])); parts[mag ? 1 : 0].push(I[i], I[i + 1], I[i + 2]); if (mag) for (let j = 0; j < 3; j++) all.expandByPoint(at(I[i + j])); }
  return [...parts.map(index => { const g = new THREE.BufferGeometry(); for (const k in G.attributes) g.setAttribute(k, G.attributes[k]); g.setIndex(index); return g; }), all.getCenter(new THREE.Vector3())];
}

export class Squad {
  constructor(scene, game) { this.scene = scene; this.game = game; this.list = []; }
  async ready() {
    if (this.kinds) return;
    this.kinds = {};
    for (const k of ['gunman1', 'gunman2', 'gunman3', 'gunman4', 'suit', 'boss', 'fsb', 'swat']) (this.kinds[k] = await load(`enemy/${k}`)).scene.traverse(o => { if (o.isMesh) Object.assign(o.material, { roughnessMap: null, metalnessMap: null, metalness: 0, roughness: 0.82 }), /suit|boss/.test(k) && o.material.color.setHex(0xd8c4b6); }), warmAll(this.kinds[k].scene, 'body'); // cloth, not plastic
    for (const k in this.kinds) { const s = this.kinds[k].scene, [near, ...far] = ['lod1', 'lod2', 'lod3'].map(n => s.getObjectByName(n)); if (far[0]) { near.geometry.userData.looks = far.map(o => o.geometry); for (const o of far) o.removeFromParent(); } } // two even simpler bodies, for guards far away
    for (const k of ['gunman1', 'gunman2', 'gunman3', 'gunman4', 'suit', 'boss']) { // their hands come open flat: close the fingers
      const M = this.kinds[k], F = {}, curl = V(); if (M.gripped) continue; M.gripped = true; M.scene.traverse(o => { if (o.isBone) F[o.name] = o; }); M.ankle = posOf(F.LeftFoot, a).y;
      for (const s of ['Left', 'Right']) for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) for (let i = 1; i < 4; i++) { const o = F[`${s}Hand${f}${i}`], n = F[`${s}Hand${f}${i + 1}`]; if (!n) continue; posOf(n, a).sub(posOf(o, b)).normalize(); if (i === 1) curl.crossVectors(a, d.set(0, -1, 0)).normalize(); setTurn(o, q.setFromAxisAngle(curl, i === 1 ? 0.75 : 0.95).multiply(turnOf(o, q2))); }
    }
    this.guns = {}; this.far = {}; this.bare = {}; this.clips = {}; this.fallen = [];
    for (const k of LIGHTGUNS) {
      const model = (await load(`enemy/${k}`)).scene, mesh = model.getObjectByName('body'), small = model.getObjectByName('far');
      for (const [set, o] of [[this.guns, mesh], [this.far, small]]) { // whole up close, simpler far away
        const i = set[k] = new THREE.InstancedMesh(o.geometry, o.material, 40);
        i.userData.base = o.matrixWorld.clone(); i.frustumCulled = false; i.count = 0; i.receiveShadow = true; this.scene.add(i);
      }
      if (CLIP[k]) { const [gun, clip, mid] = split(mesh, CLIP[k]); for (const [set, geo] of [[this.bare, gun], [this.clips, clip]]) { const o = set[k] = new THREE.InstancedMesh(geo, mesh.material, 60); o.frustumCulled = false; o.count = 0; o.receiveShadow = true; this.scene.add(o); } this.clips[k].userData.mid = mid; }
    }
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), r = x.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(0,0,0,.75)'); r.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64);
    this.shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 60);
    this.shade.frustumCulled = false; this.shade.count = 0; this.scene.add(this.shade);
  }
  get mates() { return this.list.filter(x => x.mate && !x.dead); }
  threats() { return this.list.filter(x => !x.mate && !x.dead && !x.calm && !x.body.out && !(x.gunFall && x.body.down)); } // who your team shoots at
  clear() { for (const x of this.list) this.drop(x); this.list = []; if (this.shade) { this.shade.count = 0; for (const set of [this.guns, this.far, this.bare, this.clips]) for (const k in set) set[k].count = 0; this.fallen = []; } }
  add(kind, pos, o = {}) { const x = new Enemy(this, kind, pos, o); this.list.push(x); return x; }
  drop(x) { this.list = this.list.filter(y => y !== x); x.root.traverse(o => o.skeleton?.dispose()); x.root.removeFromParent(); x.held2?.removeFromParent(); x.tie?.removeFromParent(); x.can?.removeFromParent(); x.cloak?.remove(); }
  get alive() { return this.list.filter(x => !x.dead && !x.mate); }

  update(dt) {
    const n = Object.fromEntries(LIGHTGUNS.map(k => [k, 0])), n2 = { ...n }, n3 = { ...n }, n4 = { ...n }, eye = this.game.player.head; let s = 0;
    const clip = (k, p, turn) => { const o = this.clips[k]; o.setMatrixAt(n3[k]++, m.compose(p, turn, g.set(1, 1, 1)).multiply(m2.makeTranslation(o.userData.mid.x, o.userData.mid.y, o.userData.mid.z).invert()).multiply(this.guns[k].userData.base)); };
    const hide = this.game.world.map.hide; if (hide) for (const x of this.list) x.root.visible = !hide(this.game.player.head, x.pos);
    this.pathsLeft = 1; this.team(dt); this.us = this.game.vip && !this.game.vip.dead ? [...this.mates, this.game.vip] : this.mates; this.them = this.us.length ? this.threats() : null; this.game.team.update(dt);
    this.list.forEach((x, i) => {
      x.update(dt, i);
      if (!x.root.visible) return; const k = x.armsId, [inst, no] = x.bare ? [this.bare[k], n2] : x.pos.distanceTo(eye) > 25 ? [this.far[k], n4] : [this.guns[k], n];
      if (x.kind !== 'hostage' && !x.gunTaken) inst.setMatrixAt(no[k]++, m.multiplyMatrices(x.gunMatrix, (x.bare ? this.guns[k] : inst).userData.base));
      if (x.clip) { if (x.dead || x.gunFall) { this.letGo(x); x.clip = null; } else clip(k, x.clip.p, x.clip.q); }
      const w = x.dead ? 1.7 : 0.95;
      posOf(x.bones.Hips, a);
      this.shade.setMatrixAt(s++, m.compose(a.setY(x.pos.y + 0.03), q.identity(), b.set(w, 1, w)));
    });
    for (const l of this.loot ?? []) if (!l.gunTaken && l.gunFall.p.distanceTo(this.game.player.head) < 45 && n[l.armsId] < 40) this.guns[l.armsId].setMatrixAt(n[l.armsId]++, m.multiplyMatrices(l.matrix, this.guns[l.armsId].userData.base));
    for (const f of this.fallen) { fall(f, this.game.world, dt, f.low); clip(f.k, f.p, f.q); }
    for (const [set, c] of [[this.guns, n], [this.far, n4], [this.bare, n2], [this.clips, n3]]) for (const k in set) { set[k].count = c[k]; if (c[k]) set[k].instanceMatrix.needsUpdate = true; }
    this.shade.count = s; this.shade.instanceMatrix.needsUpdate = true;
  }
  letGo(x) { // a magazine falls out of a hand or a gun
    this.fallen.push({ k: x.armsId, p: x.clip.p.clone(), q: x.clip.q.clone(), v: V().copy(x.slide).add(a.set(rand(-0.2, 0.2), -0.4, rand(-0.2, 0.2))), w: V().set(rand(-4, 4), rand(-2, 2), rand(-4, 4)), low: x.pos.y, lie: 0.014, rate: 1.5 }); if (this.fallen.length > 20) this.fallen.shift();
  }
  team(dt) { // nobody stands inside anybody else, and one goes around the side while the others keep shooting
    const L = this.list; this.nade = (this.nade ?? 0) - dt; this.next = (this.next ?? 6) - dt;
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const x = L[i], y = L[j]; if (x.dead || y.dead || x.held || y.held) continue; a.subVectors(x.pos, y.pos); if (Math.abs(a.y) > 1) continue; a.y = 0; const d = a.length(); if (d > 0.8 || d < 0.001) continue;
      a.multiplyScalar((0.8 - d) * dt * 30 / d); x.slide.add(a); y.slide.sub(a);
    }
    const on = L.filter(x => !x.dead && !x.mate && x.state === 'combat' && !x.body.down && !x.body.out); this.moving = on.filter(x => x.path?.length).length; this.most = Math.ceil(on.length / 2);
    if (this.next > 0) return; this.next = rand(5, 10);
    const free = on.filter(x => !x.post && !x.boss && !x.gunFall && !x.path?.length && !(x.load > 0) && x.fear < 0.6 && x.unseen < 20); if (on.length < 2 || !free.length || this.moving >= this.most) { this.next = 1.5; return; }
    const x = pick(free), P = x.lastSeen, far = Math.hypot(x.pos.x - P.x, x.pos.z - P.z), turn = Math.atan2(x.pos.x - P.x, x.pos.z - P.z) + rand(1.2, 1.9) * pick([-1, 1]), r = clamp(far * 0.7, 7, 22), k = this.game.world.cell(a.set(P.x + Math.sin(turn) * r, P.y, P.z + Math.cos(turn) * r));
    if (k >= 0 && x.go(this.game.world.spot(k, V())) && x.path.length) { x.cover = null; x.crouchTo = 0; x.flank = true; x.wait = rand(3, 6); }
  }
  near(bullet, from, dir, max) { // your bullets snapping past make them duck
    const ours = !bullet.from || bullet.from.mate; for (const x of this.list) { if (x.dead || (this.game.match?.free ? x === bullet.from : !x.mate !== ours)) continue; a.set(x.pos.x, x.pos.y + 1.2 - x.crouch * 0.5, x.pos.z).sub(from); const t = a.dot(dir); if (t < 0 || t > max) continue; const gap = a.addScaledVector(dir, -t).length(); if (gap < 2) x.snap(gap, bullet); }
  }
  hear(pos, radius) {
    for (const x of this.list) {
      if (x.dead || x.mate) continue;
      const far = x.pos.distanceTo(pos);
      if (x.state === 'combat') { if (radius > 80 && far < radius && x.unseen > 3) { const e = far * 0.1; x.lastSeen.copy(pos).add(b.set(rand(-e, e), 0, rand(-e, e))); x.lastSeen.y = this.game.world.floor(x.lastSeen.x, pos.y + 1, x.lastSeen.z, 60) ?? pos.y - 1.4; x.unseen = 1; x.sup = 0; } continue; } // a loud shot gives you away again
      if (far < radius * (x.hunt && radius > 80 ? 3 : 1)) x.alert(a.copy(pos).add(b.set(rand(-1, 1) * far * 0.12, 0, rand(-1, 1) * far * 0.12)), radius > 30);
    }
  }
}

export class Enemy {
  constructor(squad, kind, pos, { post, boss, drill, watch, look: as, arms, mate, vip, cloak } = {}) {
    this.mate = !!mate; this.vip = !!vip; this.foe = squad.game.player; this.eyes = V();     this.watch = watch; this.drill = drill; this.calm = drill === 'standing' || drill === 'walking' || kind === 'hostage'; this.tied = kind === 'hostage'; this.wrists = V(); if (this.tied) this.tie = new THREE.Mesh(TIE, TIE.look);
    this.squad = squad; this.game = squad.game; this.kind = kind; this.pos = pos.clone(); this.home = pos.clone(); this.roam = 24; this.post = post || boss; this.boss = boss;
    this.armsId = arms ?? pick(ARMS[kind]); this.arms = GUNS[this.armsId]; this.style = STYLE[this.armsId]; const look = as ?? pick(LOOKS[kind]), wear = WEAR[kind](look); if (vip) wear.vest = 'soft'; if (cloak) wear.helmet = wear.vest = 'none'; this.body = new Body(wear, rand(0.75, 1.35), { thug: 0.72, militia: 0.78, fsb: 0.9, swat: 1, hostage: 0.72 }[kind] * rand(0.94, 1.04)); this.body.kg = wearKg(wear) + gunKg({ id: this.armsId }) + (kind === 'thug' ? 1 : 3.5); this.ammo = this.arms.pellets || this.arms.cal === '12ga' ? 'buck' : kind === 'swat' && rand() < 0.3 ? 'ap' : 'fmj';
    this.up = this.vUp = this.back = this.vBack = 0; this.tilt = this.vTilt = 0; this.tiltAxis = V().set(1, 0, 0); this.slide = V(); this.sit = 0; this.lost = 0;
    const src = squad.kinds[look];
    this.seenAs = look;
    this.ankle = src.ankle; this.root = SkeletonUtils.clone(src.scene);
    this.bones = {}; this.root.traverse(o => { if (o.isBone) this.bones[o.name] = o; if (o.isSkinnedMesh) { o.receiveShadow = true; o.frustumCulled = true; this[o.name] = o; } });
    squad.scene.add(this.root);
    this.mixer = new THREE.AnimationMixer(this.root);
    this.act = {}; for (const clip of src.animations) { const t = this.act[clip.name] = this.mixer.clipAction(clip); t.play(); t.weight = clip.name === 'idle' ? 1 : 0; t.time = rand(clip.duration); }
    this.yaw = watch ?? rand(6.28); this.state = post || boss ? 'guard' : rand() < 0.55 ? 'patrol' : 'guard';
    this.path = []; this.speed = 0; this.aim = 0; this.wait = rand(1, 5); this.notice = 0; this.look = rand(0.2); this.shots = 0; this.burst = 0; this.cool = 1; this.crouch = 0; this.crouchTo = 0; this.lie = 0; this.lieTo = 0; this.hunt = null; this.skip = 0; this.fallen = 0;
    this.fear = 0; this.nerve = boss ? 0.45 : { thug: 1.45, militia: 1.2, fsb: 0.85, swat: 0.55 }[kind]; this.full = this.arms.cap; this.mag = this.full; this.spare = { thug: 1, militia: 2 }[kind] ?? 3; this.load = 0; this.peek = 0; this.sup = 0; this.stride = 0; this.frags = rand() < { thug: 0, militia: 0.35, fsb: 0.8, swat: 1 }[kind] ? 1 : 0; this.gunMatrix = new THREE.Matrix4(); this.gunTurn = Q(); this.gunPos = V(); this.lastSeen = V(); this.unseen = 99; this.target = V(); this.exposed = 0; this.age = rand(10); this.first = true;
    const h = side => { // which way the hand points and where its thumb side is, in the wrist bone's own space
      const w = this.bones[side + 'Hand'], fw = this.bones[side + 'HandMiddle1'].position.clone().normalize(), up = this.bones[side + 'HandIndex1'].position.clone().sub((this.bones[side + 'HandPinky1'] ?? this.bones[side + 'HandRing1'] ?? this.bones[side + 'HandMiddle1']).position);
      up.addScaledVector(fw, -up.dot(fw)).normalize();
      return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(fw, up), up, fw.clone().negate())).invert();
    };
    this.ball = this.lod0.boundingSphere = this.lod1.boundingSphere = new THREE.Sphere(V().set(0, 0.9, 0), 1.2); // the space the body takes up. It is drawn when any of this is in view
    this.handFix = { Right: h('Right'), Left: h('Left') }; this.root.position.copy(this.pos); this.root.updateMatrixWorld(true); this.marks = new Wounds([this.lod0, this.lod1], this.bones); this.game.world.herds.addOne(this.root, [[45], [110]], 'lod1'); this.twist = this.vTwist = this.buckle = 0; this.hang = { Left: V(), Right: V() }; if (cloak) this.cloak = new Dressed(this);
  }
  free(h) { // you cut the ties
    this.tied = false; this.tie.removeFromParent(); play('velcro', { at: this.pos, volume: 0.8 }); h.buzz?.(0.5, 60); this.drill = 'freed'; this.game.freed?.(this);
  }
  get head() { return this.eye(this.eyes); } // seen from the other side, a soldier is a target just like you
  get feet() { return this.pos; }
  get sight() { return this.rover ? 1 : this.mate ? 0.5 : this.vip ? 0.8 : 1.6; } // your team knows how to stay out of sight
  eye(out) { return out.set(this.pos.x + Math.sin(this.yaw) * 0.7 * this.lie, this.pos.y + 1.6 - Math.max(this.crouch * 0.55, this.sit * 0.85, this.lie * 1.26), this.pos.z + Math.cos(this.yaw) * 0.7 * this.lie); }

  // ---------- Senses ----------
  snap(gap, bullet) { // a bullet just missed
    if (this.calm || this.state === 'stun') return; if (this.hunt) return this.hunt.snap(bullet); const from = bullet.start; if (!bullet.cal.crack && bullet.hush && gap > 0.8) return; // slow and silenced: they only notice it right by the ear
    this.fear = Math.min(1.5, this.fear + 0.5 * (1 - gap / 2.4) * this.nerve); this.exposed *= 0.6; if (this.state === 'combat') return; if (this.mate || this.rover) { this.game.team.hot = 12; this.lastSeen.copy(from); this.unseen = 1; this.fight(); return; }
    if (this.puzzled(bullet)) { this.fightBlind(from); this.crouchTo = 1; return; }
    const e = this.pos.distanceTo(from) * 0.12; this.alert(V().copy(from).add(b.set(rand(-e, e), 0, rand(-e, e))), true); this.reaction = Math.min(this.reaction ?? 0, 0.25); this.crouchTo = 1;
  }
  puzzled(bullet) { return bullet?.hush && this.pos.distanceTo(bullet.start) > Math.max(30, bullet.cal.quiet); } // too far away to hear a silenced shot
  fightBlind(from) { // shot at from somewhere: the crack of the bullet only tells them roughly which way, not how far
    const far = Math.max(12, this.pos.distanceTo(from) * rand(0.35, 1.05)), turn = Math.atan2(from.x - this.pos.x, from.z - this.pos.z) + (rand() + rand() - 1) * 1.3, L = this.lastSeen.set(this.pos.x + Math.sin(turn) * far, this.pos.y, this.pos.z + Math.cos(turn) * far); L.y = this.game.world.floor(L.x, this.pos.y + 6, L.z, 60) ?? this.pos.y;
    this.unseen = 3; this.notice = 0; this.fight();
  }
  notices() { // a grenade at their feet, or one of their own on the ground
    for (const g of this.game.player.loose) if (g.bomb === 'frag' && g.fuse && g.age > 0.7 && !this.body.down && this.ran !== g && g.o.position.distanceTo(this.pos) < 6 && this.game.world.clear(this.eye(a), g.o.position)) {
      const k = this.game.world.cell(b.subVectors(this.pos, g.o.position).setY(0).normalize().multiplyScalar(9).add(this.pos)); if (k < 0) continue; if (this.state !== 'combat') { this.lastSeen.copy(this.lookAt ?? this.foe.feet); this.unseen = 4; this.fight(); }
      if (this.go(this.game.world.spot(k, V()))) { this.ran = g; this.cover = null; this.fear = 1; this.throwing = 0; } return;
    }
    if (this.state === 'combat' || this.mate) return;
    for (const x of this.squad.list) if (x.dead && !x.mate && !x.found && x.fallen > 1 && x.pos.distanceTo(this.pos) < 24) {
      this.eye(a); b.copy(x.pos).y += 0.3; c.subVectors(b, a).normalize(); if (c.x * Math.sin(this.yaw) + c.z * Math.cos(this.yaw) < 0.35 && x.pos.distanceTo(this.pos) > 6 || !this.game.world.clear(a, b)) continue;
      x.found = true; this.alert(x.pos, true); for (const y of this.squad.list) if (y !== this && !y.dead && y.pos.distanceTo(this.pos) < 25) setTimeout(() => !this.dead && y.alert(x.pos, true), rand(900, 2200)); return;
    }
  }
  sense(dt) {
    if (this.game.player.dead && !this.squad.us?.length || this.game.match?.wait > 0 || this.state === 'stun' || this.body.out || this.calm) { this.sees = false; return; }
    if (this.hunt) return this.hunt.look(dt);
    this.notices(); const S = this.squad, free = this.game.match?.free; let seen = false;
    if (!S.us?.length && !free) { this.foe = this.game.player; seen = this.spots(this.foe); }
    else { // more than one to look at: the one they are fighting first, then the nearest
      const all = free ? [...this.game.player.chute ? [] : [this.game.player], ...S.list.filter(x => x !== this && !x.body.out)] : this.mate ? S.them : [this.game.player, ...S.us], near = all.filter(x => !x.dead).sort((x, y) => x.feet.distanceToSquared(this.pos) - y.feet.distanceToSquared(this.pos)).slice(0, 6), now = near.includes(this.foe) || all.includes(this.foe) && !this.foe.dead ? this.foe : null;
      if (now && near[0] !== now && near[0].feet.distanceTo(this.pos) < now.feet.distanceTo(this.pos) * 0.5 && (seen = this.spots(near[0]))) this.foe = near[0];
      if (!seen && now) seen = this.spots(now);
      if (!seen) for (const x of near) if (x !== now && this.spots(x)) { this.foe = x; seen = true; break; }
      if (!seen && this.mate && !now) this.unseen = Math.max(this.unseen, 6); // that one is down and nobody else is in view
    }
    this.eye(a); b.copy(this.foe.head); c.subVectors(b, a).normalize(); const p = this.foe, far = a.distanceTo(b), dark = this.mate ? 1 : this.game.seen / this.slowness;
    if (seen && !(this.state === 'combat' && this.unseen < 2.5)) { // being in view is not the same as being noticed: distance, posture, movement, clothes, and whether they look your way
      const fighting = this.state === 'combat', want = fighting ? this.lastSeen : this.state === 'search' ? this.lookAt : null, off = want ? Math.abs(Math.atan2(Math.sin(Math.atan2(c.x, c.z) - Math.atan2(want.x - a.x, want.z - a.z)), Math.cos(Math.atan2(c.x, c.z) - Math.atan2(want.x - a.x, want.z - a.z)))) : 0;
      this.notice += dt * clamp(2.4 - far / 26, 0.13, 2.4) * Math.min(1, 95 / far) * p.sight * dark * (fighting ? 4 : this.state === 'search' ? 1.8 : 1) * (off > 0.5 ? 0.35 : 1);
      if (this.notice > 1 && this.mate && !fighting && !(this.game.team.hot > 0)) { this.notice = 1; seen = false; this.game.team.spotted(this, p); } // your team holds its fire until you or the guards start
      else if (this.notice > 1) { if (fighting) this.notice = 0; else this.fight(); } else seen = false;
    } else if (!seen) this.notice = Math.max(0, this.notice - dt * 0.25);
    this.sees = seen;
    if (seen) { this.unseen = 0; this.sup = 0; this.lastSeen.copy(p.feet); } else this.unseen += dt;
  }
  get slowness() { return this.mate ? 1 : LEVELS.slow[RULES.level] ?? 1; } // how good the enemies are is up to the player
  spots(p) { // is this one in view right now?
    this.eye(a); b.copy(p.head); const far = a.distanceTo(b), range = (this.state === 'combat' ? 260 : 130) * (0.2 + 0.8 * (this.mate ? 1 : this.game.seen)) * (this.game.match?.eyes ?? 1); let seen = false;
    if (far < range) {
      c.subVectors(b, a).normalize();
      const facing = c.x * Math.sin(this.yaw) + c.z * Math.cos(this.yaw);
      if (facing > (this.state === 'combat' ? -0.2 : 0.42) || far < 1.6) {
        d.set(p.head.x, p.feet.y + (p.head.y - p.feet.y) * 0.74, p.head.z);
        const headClear = this.game.world.clear(a, b);
        seen = (headClear || this.game.world.clear(a, d)) && !this.game.fx.fogged(a, b);
        if (seen) this.target.copy(headClear && !this.game.world.clear(a, d) ? b : d);
      }
    }
    return seen;
  }
  flashed(from, much = 1) { // they saw the flash of an unsilenced shot
    if (this.dead || this.mate || this.calm || this.body.out || this.state === 'stun') return; this.eye(a); c.subVectors(from, a); const far = c.length(); if (far > 400) return; c.divideScalar(far);
    if (c.x * Math.sin(this.yaw) + c.z * Math.cos(this.yaw) > 0.4 && this.game.world.clear(a, b.copy(from))) this.notice += 0.4 * much;
  }
  fight() {
    if (this.calm) return;
    this.state = 'combat'; this.cool = rand(0.35, 0.9) * (this.mate ? 0.6 : this.slowness) + this.pos.distanceTo(this.foe.head) * 0.004; this.path = []; this.exposed = 0; this.crouchTo = rand() < 0.4 ? 1 : 0; this.wait = rand(2, 5);
    for (const x of this.squad.list) if (x !== this && !x.dead && x.state !== 'combat' && x.pos.distanceTo(this.pos) < 32) setTimeout(() => !this.dead && !x.dead && x.alert(this.lastSeen, true), rand(700, 1800));
  }
  alert(pos, urgent) {
    if (this.rover) { if (!this.dead) this.game.match?.hear?.(this, pos); return; }
    if (this.dead || this.calm || this.mate || this.state === 'combat' || this.state === 'stun') return; if (this.hunt) return this.hunt.hear(pos, this.pos.distanceTo(pos) * 0.1);
    this.state = 'search'; this.goal = pos.clone(); this.urgent = urgent; this.path = null; this.wait = rand(5, 10); this.lookAt = pos.clone(); this.reaction = rand(0.3, 0.9) * this.slowness;
  }

  // ---------- Decisions ----------
  go(to) { if (this.squad.pathsLeft <= 0) return false; this.squad.pathsLeft--; this.path = this.game.world.path(this.pos, to); return true; }
  findCover() {
    const w = this.game.world, k = w.cell(this.pos), p = this.foe.head.clone();
    let best = null, score = 1e9;
    for (let i = 0; i < 26; i++) {
      a.set(this.pos.x + rand(-13, 13), this.pos.y, this.pos.z + rand(-13, 13));
      const s = w.cell(a); if (s < 0 || s === k) continue;
      w.spot(s, b); if (Math.abs(b.y - this.pos.y) > 2.5 || b.distanceTo(p) < 7 || this.squad.list.some(x => x !== this && !x.dead && (x.cover ?? x.pos).distanceTo(b) < 1.4)) continue;
      c.copy(b).y += 0.8; const wall = w.hit(c, V().subVectors(p, c).normalize(), c.distanceTo(p) - 0.05), low = !!wall; c.y += 0.8; const high = w.clear(c, p);
      const v = b.distanceTo(this.pos) + (low ? w.thick(wall) < 8 ? 5 : 0 : 30) + (high ? 0 : 8); // better behind concrete than behind a crate
      if (v < score) { score = v; best = b.clone(); }
    }
    return score < 30 ? best : null;
  }
  hide() { const s = this.findCover(); if (!s || !this.go(s)) return false; this.cover = s; this.out = false; this.peek = rand(0.3, 1.2); this.peeks = Math.floor(rand(3, 6)); return true; }
  reload() { if (this.load > 0) return; this.load = this.loadAll = this.style.load * rand(0.9, 1.25) * (1 + this.body.arm('left') + this.body.arm('right') * 0.5); this.burst = 0; this.empty = this.mag <= 0; if (this.armsId !== 'r870') play('magOut', { at: this.pos, volume: 0.8, far: 3 }); }
  loading(dt) {
    const was = this.load / this.loadAll, now = (this.load -= dt) / this.loadAll, at = this.pos;
    if (this.armsId === 'r870') { if (Math.ceil(was * 8) !== Math.ceil(now * 8)) play('magIn', { at, volume: 0.6, rate: 1.5, far: 3 }); if (this.load <= 0) { this.load = 0; this.mag = this.full; } return; } // one shell at a time
    if (was > 0.42 && now <= 0.42) play('magIn', { at, volume: 0.9, far: 3 }); if (was > 0.2 && now <= 0.2) play('boltBack', { at, volume: 0.8, far: 3 }); if (was > 0.1 && now <= 0.1) play('boltHome', { at, volume: 0.9, far: 3 });
    if (this.load <= 0) { this.load = 0; this.mag = this.full; if (!this.gunFall) this.bare = false; this.clip = null; }
  }
  lob(dt) { // left hand over the shoulder, then forward
    const was = this.throwing; this.throwing -= dt; if (was > 0.55 && this.throwing <= 0.55) {
      const p = this.game.player, from = this.eye(V()).add(V().set(Math.sin(this.yaw) * 0.35, 0.35, Math.cos(this.yaw) * 0.35)), to = V().subVectors(this.lastSeen, from), up = to.y; to.y = 0; const far = Math.max(4, to.length() - 1.5), v = Math.sqrt(9.8 * far * far / Math.max(1, far - up)); to.normalize().multiplyScalar(v * 0.7071 * rand(0.94, 1.06)); to.x += rand(-0.6, 0.6); to.z += rand(-0.6, 0.6); to.y = v * 0.7071;
      const o = this.held2 ?? p.bombModels.frag.clone(true); this.held2 = null; o.visible = true; o.position.copy(from); p.toss(o, to, 4.2, null, 'frag'); play('lever', { at: from, volume: 0.9, far: 4 }); this.ran = p.loose[p.loose.length - 1];
    }
    if (this.throwing <= 0) this.throwing = 0;
  }
  wantsToThrow(far) { // you have been hiding in one place for a while
    const w = this.game.world, L = this.lastSeen; if (!this.frags || this.squad.nade > 0 || this.unseen < 4 || this.unseen > 16 || far < 10 || far > 30 || this.body.arm('left') > 0.5 || !this.game.player.bombModels?.frag || this.squad.list.some(x => !x.dead && x.pos.distanceTo(L) < 10)) return false;
    this.eye(a); b.copy(a).lerp(L, 0.5); b.y = Math.max(a.y, L.y) + far * 0.26; if (!w.clear(a, b) || !w.clear(b, c.copy(L).setY(L.y + 0.6))) return false;
    this.frags--; this.squad.nade = rand(18, 32); this.throwing = 1.5; this.game.scene.add(this.held2 = this.game.player.bombModels.frag.clone(true)); this.held2.visible = false; this.crouchTo = 0; play('pin', { at: this.pos, volume: 0.9, far: 3 }); return true;
  }
  think(dt) {
    if (this.game.match?.wait > 0) return; // both sides wait for the start
    const far = this.pos.distanceTo(this.foe.head);
    this.wait -= dt; let want = 0, aim = 0, face = null; const B = this.body, run = Math.min(B.top, 6.4);
    if (B.down) this.path = [];
    if (this.calm) { this.state = 'guard'; this.wait = 9; if (this.drill === 'walking' && !this.path.length && !B.down) { this.way = -(this.way ?? pick([-1, 1])); this.path = [V().set(this.home.x + this.way * 3.2, this.pos.y, this.home.z)]; } if (this.path.length) want = Math.min(this.drill === 'freed' ? this.hurry ?? 3.2 : 1.35, run); if (this.kind !== 'hostage') this.turnTo = Math.atan2(-this.home.x, 4 - this.home.z); }
    const medic = this.mate && this.game.team.medic === this && this.state !== 'stun' && !B.down; if (medic) ({ want, face, aim } = this.game.team.treat(this, dt, run)); else if (this.hunt && this.state !== 'stun') ({ want, face, aim } = this.hunt.think(dt, run));
    else switch (this.state) {
      case 'stun': aim = 0; this.crouchTo = 1; if (this.wait < 0) { this.state = this.rover ? 'patrol' : this.mate ? 'team' : 'search'; this.goal = this.pos.clone(); this.path = []; this.wait = 4; } break;
      case 'team': ({ want, face, aim } = this.game.team.walk(this, dt, run)); break;
      case 'guard': if (this.path?.length) { if (!this.calm) want = Math.min(1.35, run); break; } if (this.vip) break; if (this.wait < 0) { this.wait = rand(4, 9); this.turnTo = this.watch !== undefined ? this.watch + rand(-0.8, 0.8) : this.yaw + rand(-1.6, 1.6); } if (this.turnTo !== undefined) face = this.turnTo; this.crouchTo = 0; break;
      case 'patrol':
        this.crouchTo = 0; if (this.rover) { if (this.path?.length) { want = Math.min(this.slow ? 6 : this.rush ? 4.6 : 3.4, run); aim = this.slow ? 0 : 0.4; } else if (this.wait < 0) { const to = this.game.match.seek(this); if (to && this.go(to)) { this.path = this.path.slice(0, 20); this.wait = rand(0.2, 1.4); } } break; }
        if (this.path?.length) want = Math.min(1.45, run);
        else if (this.wait < 0) { const k = this.game.world.cell(a.set(this.home.x + rand(-this.roam, this.roam), rand() < 0.75 ? this.home.y : rand(8), this.home.z + rand(-this.roam, this.roam))); if (k >= 0 && this.go(this.game.world.spot(k, V()))) this.wait = rand(3, 8); }
        break;
      case 'search':
        this.reaction -= dt; face = Math.atan2(this.lookAt.x - this.pos.x, this.lookAt.z - this.pos.z); aim = 0.85;
        if (this.reaction > 0) break;
        if (!this.path && !this.post) { if (this.go(this.goal)) { this.path = this.path.slice(0, -2); } }
        if (this.path?.length) { want = this.urgent ? run * 0.9 : Math.min(1.7, run); aim = this.urgent ? 0 : 0.5; face = null; this.wait = rand(5, 9); }
        else if (this.path || this.post) { face = this.yaw + Math.sin(this.age * 0.9) * 0.5; if (this.wait < 0) { this.state = this.post ? 'guard' : 'patrol'; this.notice = 0; } }
        break;
      case 'combat': {
        if (this.rover) { if (this.unseen > 7 && !(this.load > 0) || this.slow > 3 && !(this.sees && far < 12)) { this.state = 'patrol'; this.path = []; this.cover = null; this.notice = this.wait = 0; break; } } else if (this.mate && (this.unseen > 5 || !this.sees && this.game.team.order === 'follow' && this.pos.distanceTo(this.game.player.feet) > 30)) { this.state = 'team'; this.path = []; this.cover = null; this.notice = 0; this.regroup = 0; break; }
        face = Math.atan2(this.lastSeen.x - this.pos.x, this.lastSeen.z - this.pos.z); aim = 1; this.fear = Math.max(0, this.fear - dt * 0.3); const scared = this.fear > 0.75;
        if (this.path?.length) { want = run; aim = 0; face = null; if (this.sees && far < 9 && !this.gunFall && this.mag > 0 && !(this.load > 0) && this.fear < 1) this.path = []; if (this.flank && scared) { this.path = []; this.wait = 0; } break; }
        this.flank = false; if (this.throwing > 0) { this.lob(dt); aim = 0.2; break; }
        const safe = this.cover && !B.down && this.cover.distanceTo(this.pos) < 0.9; if (!safe) this.cover = null;
        if (this.load > 0) { aim = 0.3; this.crouchTo = 1; if (this.sees && !safe && !this.post && !B.down && !this.tried) { this.tried = true; this.hide(); } break; } this.tried = false;
        if (this.mag <= 0 || (this.mag < this.full * 0.3 && !this.sees && this.unseen > 2.5)) { this.reload(); break; }
        if (safe) { // down behind it, up to shoot, down again
          if ((this.peek -= dt) < 0) { this.out = !this.out; this.peek = this.out ? rand(1.6, 3.4) : rand(0.8, 2) * (1 + this.fear); if (!this.out && --this.peeks < 0 && !this.post) { this.cover = null; this.wait = 0; } }
          if (this.out && scared) { this.out = false; this.peek = rand(0.9, 2.2); }
          this.crouchTo = this.out ? 0 : 1; if (!this.out && !this.sees) { aim = 0.6; break; }
        } else if (scared) this.crouchTo = 1;
        if (this.sees) { this.exposed += dt; this.fireAt(dt, far); if ((this.wait < 0 || scared && this.wait < 3) && !safe && !this.post && !B.down) { this.wait = rand(4, 9); if (this.hide()) this.crouchTo = 0; } }
        else {
          this.exposed = 0; if (this.wantsToThrow(far)) break;
          if (this.unseen > 0.5 && this.unseen < 9 && this.sup < 9 && !scared && this.crouch < 0.3) this.suppress(dt, far); else { this.burst = 0; this.cool = Math.max(this.cool, 0.35); }
          if (this.unseen > 1.2 && this.crouchTo && !safe && !scared && rand() < dt) this.crouchTo = 0;
          if (!this.post && this.unseen > 4 && this.wait < 0) { this.wait = rand(3, 7); if (this.squad.moving < this.squad.most) { const k = this.game.world.cell(a.copy(this.lastSeen).add(b.set(rand(-9, 9), 0, rand(-9, 9)))); if (k >= 0 && this.go(this.game.world.spot(k, V()))) { this.path = this.path.slice(0, 14); this.crouchTo = 0; this.cover = null; this.squad.moving++; } } }
          if (this.unseen > 28) { this.state = 'search'; this.goal = this.lastSeen.clone(); this.lookAt = this.goal; this.path = null; this.urgent = false; this.wait = 8; this.reaction = 0; this.notice = 0; this.cover = null; }
        }
      }
    }
    if (this.load > 0) this.loading(dt);
    // hurt: treat the worst wound as soon as nobody is shooting at them
    const job = !medic && (this.state !== 'combat' || this.unseen > 1.6) && !want && !B.out && (B.flow > 0.8 || this.unseen > 7) && B.jobs().find(j => j.item !== 'pain');
    this.tend = job || null; if (job) { aim = 0; if (B.work(job, dt)) play('velcro', { at: this.pos, volume: 0.5, far: 2 }); if (!B.down) this.crouchTo = 1; }
    if (B.arm('right') > 1 && !this.gunFall && this.aim >= 0) this.dropGun(); // a broken arm can't hold a rifle
    if (this.gunFall) { aim = 0; if (this.state === 'combat' && !B.down) { if (this.path?.length) want = run * 0.8; else { this.crouchTo = 1; if (this.sees && this.wait < 1) { this.wait = 5; this.hide(); } } } }
    if (B.down) { want = 0; this.crouchTo = 0; if (B.sleep > 0) aim = 0; }
    if (this.slide.lengthSq() > 0.0004) { this.pos.addScaledVector(this.slide, dt); this.game.world.push(this.pos, 1.7, 0.25); this.slide.multiplyScalar(Math.exp(-dt * 7)); }
    // walking
    if (want && this.path?.length) {
      const t = this.path[0], next = this.path[1] ?? t, door = this.game.doors.find(d => !d.gone && d.angle < 0.9 && d.at(this.pos) < 1.25 && (d.at(t) < 0.7 || d.at(next) < 0.7)); if (door) { door.locked = false; if (!door.hand) door.swing(this.pos, this.speed > 2.6 ? 4.5 : 2.8); this.speed = Math.min(this.speed, 0.3); } // open it, wait for it to swing
      const dx = t.x - this.pos.x, dz = t.z - this.pos.z, l = Math.hypot(dx, dz), s = Math.min(this.speed * dt, l);
      if (l > 0.01) { this.pos.x += dx / l * s; this.pos.z += dz / l * s; }
      const low = t.stair ? this.pos.y + (t.y - this.pos.y) * (l > 0.01 ? s / l : 1) : Math.abs(t.y - this.pos.y) > 0.15 ? this.game.world.floor(this.pos.x, this.pos.y + 0.6, this.pos.z, 1.6) ?? t.y : t.y; this.pos.y += (low - this.pos.y) * (t.stair ? 1 : Math.min(1, dt * 14)); // on stairs and slopes: feet on the steps
      if (this.game.world.map.wide && this.pos.distanceTo(this.game.player.head) < 90) this.game.world.push(this.pos, 1.7, 0.25); // around the trees
      if (l < 0.35) this.path.shift();
      face = Math.atan2(dx, dz); this.crouchTo = 0; if ((this.stride += s) > (this.speed > 2.6 ? 1.15 : 0.74)) { this.stride = 0; if (this.pos.distanceTo(this.game.player.head) < 45) play('step', { at: this.pos, volume: this.speed > 2.6 ? 1.1 : 0.5, far: this.speed > 2.6 ? 3 : 1.6 }); }
    }
    this.speed += clamp(want - this.speed, -dt * 9, dt * 6);
    if (face !== null) { let t = (face - this.yaw) % 6.2832; if (t > Math.PI) t -= 6.2832; if (t < -Math.PI) t += 6.2832; this.yaw += clamp(t, -dt * 5, dt * 5) * (this.state === 'guard' ? 0.4 : 1); }
    this.aim += clamp(aim - this.aim, -dt * 4, dt * 4.5); this.crouch += clamp(this.crouchTo - this.crouch, -dt * 3.2, dt * 3.2); this.lie += clamp(this.lieTo - this.lie, -dt * 1.1, dt * 0.8);
  }
  suppress(dt, far) { // you ducked: keep your head down by shooting where you were
    if (this.burst <= 0) { this.eye(a); b.set(this.lastSeen.x + rand(-0.7, 0.7), this.lastSeen.y + rand(0.9, 1.6), this.lastSeen.z + rand(-0.7, 0.7)); const l = a.distanceTo(b), w = this.game.world.hit(a, c.subVectors(b, a).normalize(), l); if (w && w.distance < Math.min(l - 3.5, l * 0.75)) { this.sup = 99; return; }
      if (w) { b.y = this.lastSeen.y + rand(0.4, 1.3); if (!this.game.fx.through(a, c.subVectors(b, a).normalize(), a.distanceTo(b), CAL[`${this.arms.cal}/${this.ammo}`])) { this.cool = 0.6; this.sup++; return; } } // thin cover: they shoot straight through it at you
      this.target.copy(b); this.cool += dt * 0.55; }
    const n = this.shots; this.fireAt(dt, far, 1.3); if (this.shots !== n) this.sup++;
  }
  closer() { // too far for this gun: run nearer, from one spot to the next
    if (this.post || this.path?.length || this.body.down || this.squad.moving >= this.squad.most) return;
    const k = this.game.world.cell(a.lerpVectors(this.pos, this.lastSeen, 0.5).add(b.set(rand(-6, 6), 0, rand(-6, 6)))); if (k >= 0 && this.go(this.game.world.spot(k, V()))) { this.path = this.path.slice(0, 14); this.crouchTo = 0; this.cover = null; this.squad.moving++; }
  }
  blocked(far) { // one of their own in the way?
    if (this.game.match?.free) return false;
    this.eye(a); c.subVectors(this.target, a).normalize(); const by = (x, y, z, wide) => { b.set(x, y, z).sub(a); const t = b.dot(c); return t > 0.3 && t < far && b.addScaledVector(c, -t).length() < wide; }, p = this.game.player.head;
    return this.mate && by(p.x, p.y - 0.3, p.z, 0.75) || this.squad.list.some(x => x !== this && !x.dead && (x.mate === this.mate && !(x.vip && !x.tied) || x.kind === 'hostage' && (this.mate || !x.vip || x.tied)) && by(x.pos.x, x.pos.y + 1.3 - x.crouch * 0.6, x.pos.z, 0.5));
  }
  fireAt(dt, far, wide = 1) {
    if (this.gunFall || this.mag <= 0) return; const S = this.style;
    if (far > S.far) { this.burst = 0; this.closer(); return; } // a pistol or shotgun is no use from here
    this.cool -= dt;
    if (this.aim < 0.93 || this.cool > 0) return;
    if (this.burst <= 0) { if (this.blocked(far)) { this.cool = 0.25; this.wait -= 0.4; return; } this.burst = far > 70 ? 1 + Math.floor(rand(2)) : Math.floor(rand(...S.row)); }
    this.cool = rand(...S.gap); this.burst--; this.shots++; this.mag--;
    if (this.burst <= 0) this.cool = (rand(0.5, 1.5) + far * 0.004) * (this.mate && !this.rover ? 0.55 : 1) * (1 + this.body.arm('right'));
    const pos = this.muzzle(), p = this.foe;
    const s = (this.mate ? 1 : LEVELS.wide[RULES.level] ?? 1) * wide * S.wide * (1 + this.fear * 0.9) * (1 + this.body.shake * 1.6 + this.body.arm('right') * 1.2 + this.body.arm('left') * 0.6) * (this.mate && !this.rover ? 0.014 - Math.min(this.exposed * 0.006, 0.009) : (0.05 - Math.min(this.exposed * 0.012, 0.036)) * (this.sharp ?? 1)) * (p.speed > 4 ? 1.7 : p.speed > 1 ? 1.25 : 1) * (this.boss ? 0.8 : 1);
    const bell = () => (rand() + rand() + rand() - 1.5) * 1.3;
    const dir = V().subVectors(this.target, pos).normalize(); dir.x += bell() * s; dir.y += bell() * s + far * 0.000012; dir.z += bell() * s; dir.normalize();
    this.bang(pos, dir, `${this.arms.cal}/${this.ammo}`);
    if (!this.mate) for (const x of this.squad.list) if (!x.dead && x.state !== 'combat' && x.state !== 'search' && x.pos.distanceTo(this.pos) < 80) x.alert(this.lastSeen, true);
  }
  muzzle() { return V().fromArray(HOLD[this.armsId].muzzle).applyMatrix4(this.gunMatrix); }
  bang(pos, dir, load) { // one shot leaves the barrel
    const gun = this.armsId, cal = this.arms.cal, bell = () => (rand() + rand() + rand() - 1.5) * 1.3;
    for (let i = 0; i < (CAL[load].pellets ?? 1); i++) this.game.fx.shoot(pos, CAL[load].pellets ? V().copy(dir).add(a.set(bell(), bell(), bell()).multiplyScalar(0.008)).normalize() : dir, load, this); if (this.mate && !this.rover) { this.quietShot(pos); } else { if (this.game.match?.free) this.squad.hear(pos, 130); this.game.fx.flash(pos, dir, 1);
    play('shot', { at: pos, volume: 1, far: this.cloak ? 70 : 16, rate: { '7.62': 0.88, '12ga': 0.72, '9mm': 1.22 }[cal] ?? 0.98, reverb: 0.5, delay: Math.max(0, this.pos.distanceTo(this.game.player.head) / 343 - 0.02) }); }
    this.vUp += KICK[gun].up * rand(0.8, 1.2) * (1 + this.body.shake); this.vBack += KICK[gun].back;
    if (this.pos.distanceTo(this.game.player.head) < 30) this.game.fx.eject(a.copy(pos).addScaledVector(dir, -0.45), b.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw)), 1, this.pos.y);
  }

  quietShot(pos) { // your team's rifles are silenced
    const c = CAL[`${this.arms.cal}/${this.ammo}`]; play('quiet', { at: pos, volume: 0.8, far: 5 }); this.squad.hear(pos, c.quiet); this.game.team.hot = Math.max(this.game.team.hot, 6);
  }

  // ---------- Getting hit ----------
  test(from, dir, max) { // where a bullet path meets this body
    if (this.dead) posOf(this.bones.Hips, a).sub(from); else a.set(this.pos.x, this.pos.y + 0.9, this.pos.z).sub(from);
    const t = clamp(a.dot(dir), 0, max); if (a.addScaledVector(dir, -t).lengthSq() > 1.7) return null;
    return strike(from, dir, max, this.caps());
  }
  caps() {
    const B = this.bones, P = n => posOf(B[n], V()), head = P('Head'), hips = P('Hips'), chest = P('Neck'), f = this.frame();
    chest.lerp(hips, 0.17 / chest.distanceTo(hips)); // stops at the neck so a face shot is a headshot
    const caps = [...headCaps(f.head, f.up, f.look, this.body.helmet > 0), ['neck', '', chest, head, 0.075], ['torso', '', hips, chest, 0.2]];
    for (const s of ['Left', 'Right']) { const k = P(s + 'Leg'), n = s.toLowerCase(), el = P(s + 'ForeArm'); caps.push(['upperArm', n, V().lerpVectors(chest, P(s + 'Arm'), 0.45), P(s + 'Arm'), 0.07], ['thigh', n, P(s + 'UpLeg'), k, 0.095], ['shin', n, k, P(s + 'Foot'), 0.075], ['upperArm', n, P(s + 'Arm'), el, 0.065], ['foreArm', n, el, P(s + 'Hand'), 0.05]); }
    return caps;
  }
  frame() {
    const B = this.bones, hips = posOf(B.Hips, V()), neck = posOf(B.Neck, V()), fwd = V().set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), up = V().setFromMatrixColumn(B.Head.matrixWorld, 1).normalize(), look = V().setFromMatrixColumn(B.Head.matrixWorld, 2).normalize();
    return { hips, neck, head: posOf(B.Head, V()).addScaledVector(up, 0.105).addScaledVector(look, 0.045), up, fwd, look, right: V().set(-fwd.z, 0, fwd.x) };
  }
  hit(h, cal, speed, dir) {
    if (this.dead) { this.mark(h, dir, cal, { bleed: 1.5 }, {}); this.doll?.push(h.point, dir, clamp(cal.g * speed / 9000, 0.15, 1.2)); return {}; } // hitting a body on the ground
    const r = this.body.hit(h, cal, speed, dir, this.frame()); this.mark(h, dir, cal, r.wound ?? (r.dead ? { bleed: r.huge ? 120 : 40 } : null), r, speed); return this.react(r, dir, h);
  }
  cut(h, dir, kind) { const r = this.body.cut(h, dir, this.frame(), kind); if (!r.stopped) this.mark(h, dir, null, r.wound, r); return this.react(r, dir, h); }
  mark(h, dir, cal, wound, r, speed = 700) { // a hole where it went in, a bigger one where it came out
    const S = h.side ? h.side[0].toUpperCase() + h.side.slice(1) : '', B = this.bones; let bone = { head: B.Head, ear: B.Head, neck: B.Neck, thigh: B[S + 'UpLeg'], shin: B[S + 'Leg'], upperArm: B[S + 'Arm'], foreArm: B[S + 'ForeArm'] }[h.part];
    if (!bone) { let near = 9; for (const n of ['Hips', 'Spine', 'Spine1', 'Spine2']) if (B[n]) { const d = posOf(B[n], a).distanceTo(h.point); if (d < near) { near = d; bone = B[n]; } } }
    const size = cal ? clamp(0.0035 + (cal.hole ?? 1) * 0.0022, 0.004, 0.011) : 0.012; this.last = this.marks.add(bone, h.point, dir, r.stopped ? 0.006 : size, r.stopped ? null : wound); this.last.at = this.age; if (r.stopped) this.last = null;
    const E = cal ? 0.0005 * cal.g * speed * speed : 0, wide = h.edge > 0.05 ? h.gap / h.edge : 0.1; if (r.stopped || !cal || E < 380 || r.graze) return;
    const out = V().copy(h.point).addScaledVector(dir, 2 * Math.sqrt(Math.max(wide * wide - (h.gap ?? 0) ** 2, 0.0004))); this.marks.add(bone, out, dir, clamp(size * (1.2 + E / 1400), 0.006, E > 6000 ? 0.06 : 0.022), wound, 1.3); if (E > 900 || h.part === 'head') this.game.fx.bleed(out, dir.clone());
  }
  get unaware() { return this.state !== 'combat' || this.body.out; }
  react(r, dir, h) { // flinch, stagger, and decide whether this one is out of the fight
    if (this.dead) return r;
    if (h && !r.graze) { posOf(this.bones.Hips, a); b.subVectors(h.point, a).setY(0); this.vTwist += (b.z * dir.x - b.x * dir.z) * clamp(r.push ?? 0.1, 0.06, 0.8) * 60; if (/thigh|shin/.test(h.part)) { this.buckle = 1; this.weak = h.side === 'left' ? 1 : -1; } this.lastHit = h; }
    const push = clamp(r.push ?? 0, 0.05, 0.7), fallen = this.body.down && !this.sit;
    this.tiltAxis.crossVectors(UP, dir).normalize(); this.vTilt += push * 7; this.slide.addScaledVector(a.copy(dir).setY(0), push * 1.6); this.vBack += push * 3; this.vUp += rand(-1, 1) * push * 4;
    if (this.body.gone || !this.mate && this.body.sleep > 25) { this.die(dir, r.part, r, h); // out cold for minutes: out of the fight
      r.killed = true; return r; }
    if (fallen) play('body', { at: this.pos, volume: 0.7, far: 3, delay: 0.35 });
    if (this.hunt) { if (this.shotBy) this.hunt.snap(this.shotBy, true); } else if (this.state !== 'combat') { if (this.puzzled(this.shotBy)) this.fightBlind(this.shotBy.start); else { if (this.mate) this.game.team.hot = 12; this.lastSeen.copy((this.shotBy?.from ?? this.game.player).feet); this.unseen = 1; this.fight(); } } this.shotBy = null;
    this.cool = Math.max(this.cool, 0.35 + push * 2.5); this.aim *= 1 - push; this.exposed *= 0.5; this.wait = Math.min(this.wait, 0.4); this.throwing = 0; this.fear = Math.min(1.5, this.fear + 0.4 * this.nerve);
    return r;
  }
  die(dir, part, r = {}, h) { // the body goes limp. A hit to the brain or spine drops them at once, otherwise the legs give way over a moment
    this.dead = true; this.state = 'dead'; this.throwing = 0; this.held2?.removeFromParent(); this.fallen = 0; this.path = []; dir ??= V().set(rand(-1, 1), 0, rand(-1, 1)).normalize(); this.end = { dir, part };
    this.root.updateMatrixWorld(true); const go = V().set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(this.speed).add(this.slide), cut = r.huge || part === 'head' || part === 'neck' || part === 'spine' || part === 'blast' || r.blast;
    this.doll = new Ragdoll(this.bones, this.game.world, go, cut ? 0 : rand(0.5, 1.1)); const push = clamp(r.push ?? 0.15, 0.1, 0.8); if (h) this.doll.push(h.point, dir, 0.7 + push * 3.2); else if (r.blast) this.doll.blast(V().copy(this.pos).addScaledVector(dir, -2), push * 7); else this.doll.push(posOf(this.bones.Neck, a).clone(), dir, 0.5 + push);
    if (!cut) { const s = rand() < 0.5 ? 'Left' : 'Right'; this.doll.push(posOf(this.bones[s + 'Leg'], a).clone(), V().set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), 1.2); } // one knee goes first
    this.dropGun(dir);
  }
  dropGun(dir) { if (this.gunFall) return; const v = V().copy(this.slide).multiplyScalar(0.5).add(a.set(rand(-0.6, 0.6), 0.3, rand(-0.6, 0.6))); if (dir) v.addScaledVector(dir, 0.5); this.gunFall = { p: this.gunPos.clone(), q: this.gunTurn.clone(), v, w: V().set(rand(-2, 2), rand(-3, 3), rand(-3, 3)) }; }
  gunDown(dt) { // the dropped rifle falls, turns onto its side and stays there
    const G = this.gunFall; if (this.gunTaken) return; fall(G, this.game.world, dt, this.pos.y);
    this.gunMatrix.compose(G.p, G.q, g.set(1, 1, 1));
  }

  // ---------- Pose ----------
  update(dt, index) {
    this.age += dt;
    this.bleeding(dt);
    if (this.gunFall) this.gunDown(dt);
    if (this.dead) { this.fallen += dt; if (this.doll && this.doll.update(dt)) { posOf(this.bones.Hips, a); this.lod0.worldToLocal(this.ball.center.copy(a)); this.pos.set(a.x, this.game.world.floor(a.x, a.y + 0.3, a.z, 40) ?? this.pos.y, a.z); this.cloak?.update(); if (this.doll.hit > 1.6 && !this.thud) { this.thud = true; play('body', { at: this.pos, volume: Math.min(1, this.doll.hit * 0.25), far: 3 }); } } return; }
    else if (this.body.gone) { this.die(null, 'blood'); this.game.killed(this, 'blood'); return; }
    else if (this.held) { this.speed = 0; this.aim = 0; this.path = null; } // grabbed from behind
    else { this.look -= dt; if (this.look < 0) { this.sense(0.18); this.look = 0.18; } this.think(dt); }
    const far = this.pos.distanceTo(this.game.player.head), every = this.first || far < 45 ? 1 : far < 110 ? 2 : 4;
    const boxy = LOOK.value === 2; if (boxy) this.boxes ??= blocks(this.lod1, this.seenAs); if (this.boxes) this.boxes.visible = boxy;
    this.lod0.visible = !boxy && far < 26; this.lod1.visible = !boxy && !this.lod0.visible;
    this.skip += dt;
    if ((this.game.frame + index) % every) return;
    this.first = false;
    this.pose(this.skip); this.skip = 0; this.cloak?.update();
  }
  bleeding(dt) { // drops while walking, a growing pool when down
    const B = this.body; if (!this.dead) B.update(dt, this.speed);
    if (this.marks.list.length && (this.soakAt = (this.soakAt ?? 0) - dt) < 0) { this.soakAt = 0.12; this.marks.spread(0.12, this.dead && this.fallen < 25 ? 6 : 0); }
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
    this.rest ??= ['Head', 'Neck', 'Spine', ...(B.Spine1 ? ['Spine1'] : []), 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'].map(n => [B[n], Q()]); for (const [o, turn] of this.rest) turn.copy(o.quaternion);
    const limp = Math.max(this.body.limbs.leftLeg.hurt, this.body.limbs.rightLeg.hurt) * (walk + run);
    this.sit += clamp(((this.body.down || this.tied) && !this.dead && this.lie < 0.3 ? 1 : 0) - this.sit, -dt * (this.dead ? 1.6 : 0.8), dt * 2.4); spring(this, 'tilt', 'vTilt', 9, dt); spring(this, 'twist', 'vTwist', 11, dt); const legs = this.body.limbs, bad = legs.leftLeg.broken || legs.rightLeg.broken; this.buckle = Math.max(0, this.buckle - dt * (bad ? 0.9 : 1.6)); spring(this, 'up', 'vUp', 13, dt); spring(this, 'back', 'vBack', 20, dt);
    r.position.copy(this.pos); r.position.y -= Math.max(0, Math.sin(this.age * 7)) * 0.07 * limp; r.rotation.set(0, this.yaw, Math.sin(this.age * 7) * 0.09 * limp);
    if (!this.dead && Math.abs(this.tilt) > 0.002) r.quaternion.premultiply(q.setFromAxisAngle(this.tiltAxis, Math.min(this.tilt, 0.35)));
    const sit = this.sit * this.sit * (3 - 2 * this.sit);
    if (sit > 0.01) { // on the ground, legs out in front, still able to fight
      r.updateMatrixWorld(true); const f = V().set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), side = V().set(f.z, 0, -f.x), L = posOf(B.LeftFoot, V()), R = posOf(B.RightFoot, V());
      L.addScaledVector(f, 0.62 * sit).addScaledVector(side, 0.08 * sit).lerp(a.copy(L).setY(this.pos.y + 0.1), sit); R.addScaledVector(f, 0.42 * sit).addScaledVector(side, -0.1 * sit).lerp(a.copy(R).setY(this.pos.y + 0.1), sit);
      r.position.y -= 0.78 * sit; r.updateMatrixWorld(true);
      if (!this.dead) { reach(B.LeftUpLeg, B.LeftLeg, B.LeftFoot, L, V().set(0, 1, 0).addScaledVector(side, 0.3)); reach(B.RightUpLeg, B.RightLeg, B.RightFoot, R, V().set(0, 1, 0).addScaledVector(side, -0.5)); }
    }
    const lean = (-0.28 * sit - Math.min(this.back * 3, 0.12) + (this.body.sleep > 0 ? 0.7 * sit : 0));
    if (Math.abs(lean) > 0.003) { r.updateMatrixWorld(true); a.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); setTurn(B.Spine, q.setFromAxisAngle(a, lean).multiply(turnOf(B.Spine, q2))); }
    r.updateMatrixWorld(true);
    if (Math.abs(this.twist) > 0.004) setTurn(B.Spine1 ?? B.Spine, q.setFromAxisAngle(UP, clamp(this.twist, -0.8, 0.8)).multiply(turnOf(B.Spine1 ?? B.Spine, q2)));
    const still = this.ankle ? clamp(1 - (walk + run) * 1.7, 0, 1) * (1 - sit) * (1 - this.lie) : 0; // standing: both soles flat on the ground, feet closer together until they shoulder the rifle
    if (still > 0.02) for (const s of ['Left', 'Right']) { const F = B[s + 'Foot'], at = posOf(F, V()), turn = turnOf(F, Q()), k = 1 - (0.42 - 0.3 * this.aim) * still; at.set(this.pos.x + (at.x - this.pos.x) * k, at.y + (this.pos.y + this.ankle - at.y) * still, this.pos.z + (at.z - this.pos.z) * k); reach(B[s + 'UpLeg'], B[s + 'Leg'], F, at, V().set(Math.sin(this.yaw), 0, Math.cos(this.yaw))); setTurn(F, turn); }
    const knee = Math.sin(Math.min(1, (1 - this.buckle) * 3.2) * Math.PI / 2) * Math.min(1, this.buckle * 2.4) * (1 - sit), low = Math.max(this.crouch, knee * 0.8); // a shot leg folds under them
    if (low > 0.02) { // crouch: drop the hips and bend the knees
      const L = posOf(B.LeftFoot, V()), R = posOf(B.RightFoot, V()), f = a.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).clone(), side = V().set(f.z, 0, -f.x);
      L.lerp(b.set(this.pos.x, L.y, this.pos.z).addScaledVector(f, 0.36).addScaledVector(side, 0.1), low); R.lerp(b.set(this.pos.x, R.y + 0.06, this.pos.z).addScaledVector(f, -0.42).addScaledVector(side, -0.12), low); const flat = turnOf(B.LeftFoot, Q()), back = turnOf(B.RightFoot, Q()).premultiply(q.setFromAxisAngle(side, 0.95 * low)); // front foot flat, back foot up on its toes
      r.position.y -= 0.55 * low; if (knee > 0.02) r.rotateZ(0.2 * knee * this.weak); r.updateMatrixWorld(true);
      reach(B.LeftUpLeg, B.LeftLeg, B.LeftFoot, L, V().copy(f).addScaledVector(side, 0.25)); reach(B.RightUpLeg, B.RightLeg, B.RightFoot, R, V().copy(f).addScaledVector(side, -0.25)); setTurn(B.LeftFoot, flat); setTurn(B.RightFoot, back);
    }
    const stand = this.stand = (this.stand ?? Q()).copy(r.quaternion), lie = this.lie * this.lie * (3 - 2 * this.lie);
    if (lie > 0.01) { // flat on the stomach along the slope, chest up on the elbows, feet turned out
      const side = V().set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), H = (d => this.game.world.floor(this.pos.x + fx * d, this.pos.y + 1.2, this.pos.z + fz * d, 3) ?? this.pos.y), up = Math.atan2(H(0.8) - H(-0.8), 1.6), level = turnOf(B.Head, Q());
      r.quaternion.premultiply(q.setFromAxisAngle(side, (Math.PI / 2 - clamp(up, -0.6, 0.6)) * lie)); r.updateMatrixWorld(true); posOf(B.Hips, a); r.position.add(b.copy(this.pos).setY(this.pos.y + 0.14).sub(a).multiplyScalar(lie)); r.updateMatrixWorld(true);
      for (const [n, k] of [['Left', 1], ['Right', -1]]) { const F = B[n + 'Foot'], to = V().copy(this.pos).addScaledVector(side, 0.24 * k); to.x -= fx * 0.84 * Math.cos(up); to.z -= fz * 0.84 * Math.cos(up); to.y += 0.08 - 0.84 * Math.sin(up); reach(B[n + 'UpLeg'], B[n + 'Leg'], F, posOf(F, V()).lerp(to, lie), V().copy(side).multiplyScalar(k)); setTurn(B[n + 'Foot'], q.setFromAxisAngle(side, 0.8 * lie).multiply(turnOf(B[n + 'Foot'], q2))); }
      setTurn(B.Spine, q.setFromAxisAngle(side, -0.3 * lie).multiply(turnOf(B.Spine, q2))); setTurn(B.Neck, q.setFromAxisAngle(side, -0.7 * lie).multiply(turnOf(B.Neck, q2))); setTurn(B.Head, turnOf(B.Head, Q()).slerp(level, lie));
    }
    const ease = this.aim * this.aim * (3 - 2 * this.aim), hold = HOLD[this.armsId];
    if (!hold.pistol && ease > 0.02 && this.kind !== 'hostage') { // side on behind a long gun, so the front hand reaches the front of it. The head keeps facing ahead
      const chest = B.Spine1 ?? B.Spine, neck = turnOf(B.Neck, Q()); setTurn(chest, q.setFromAxisAngle(UP, -0.55 * ease * (1 - lie)).multiply(turnOf(chest, q2))); setTurn(B.Neck, neck);
    }
    // where the rifle sits: against the shoulder, pointed at you or lowered
    const shoulder = posOf(B.RightArm, V()), F = V().set(0, 0, 1).applyQuaternion(stand), S = V().set(-1, 0, 0).applyQuaternion(stand), U = V().set(0, 1, 0).applyQuaternion(stand);
    const lowDir = V().copy(F).multiplyScalar(0.62 - 0.2 * sit).addScaledVector(U, -0.55 + 0.6 * sit).addScaledVector(S, -0.42 - 0.5 * sit).normalize(), dir = V().subVectors(this.sees ? this.target : a.copy(this.lookAt && this.state === 'search' ? this.lookAt : this.lastSeen).setY((this.state === 'combat' || this.state === 'search' ? a.y : this.pos.y) + 1.2), shoulder).normalize();
    if (dir.dot(F) < 0.3) dir.copy(F);
    const part = 1 - this.load / this.loadAll, work = this.load > 0 && !this.gunFall ? smooth(part, 0, 0.1) * (1 - smooth(part, 0.9, 1)) : 0; // reloading: the gun comes up in front of the chest, muzzle high
    dir.lerpVectors(lowDir, dir, ease).normalize(); if (work) dir.lerp(V().copy(F).addScaledVector(U, 0.3).addScaledVector(S, -0.3).normalize(), work).normalize();
    dir.addScaledVector(U, this.up * 1.6);
    m.lookAt(junk.set(0, 0, 0), dir, U); this.gunTurn.setFromRotationMatrix(m);
    this.gunPos.copy(shoulder).addScaledVector(S, -0.06).addScaledVector(F, 0.09 - Math.min(this.back, 0.07)).addScaledVector(U, 0.005 - (1 - Math.max(ease, work * 0.3)) * 0.155).sub(a.set(0, hold.y ?? 0.15, 0).applyQuaternion(this.gunTurn));
    if (!hold.pistol && ease > 0.02 && lie < 0.5) this.gunPos.addScaledVector(F, 0.07 * ease).addScaledVector(S, Math.max(0, 0.1 - b.copy(this.gunPos).sub(posOf(B.Head, a)).dot(S)) * ease); // the stock beside the cheek, never inside the face
    if (hold.pistol) this.gunPos.addScaledVector(S, -0.11).addScaledVector(dir, 0.2 + 0.25 * ease - Math.min(this.back, 0.07)).addScaledVector(U, 0.13 * ease - 0.1 * (1 - ease) + 0.16 * work * (1 - ease)); // held out in front with both hands
    if (!this.gunFall) this.gunMatrix.compose(this.gunPos, this.gunTurn, g.set(1, 1, 1));
    // hands
    const grip = V().fromArray(hold.grip).applyMatrix4(this.gunMatrix), front = V().fromArray(hold.front).applyMatrix4(this.gunMatrix);
    const side = V().set(1, 0, 0).applyQuaternion(this.gunTurn), gu = V().set(0, 1, 0).applyQuaternion(this.gunTurn);
    const wr = V().copy(grip).addScaledVector(dir, -0.085).addScaledVector(side, 0.025), ahead = hold.pistol ? V().copy(dir).addScaledVector(side, 0.35).normalize() : V().copy(dir).add(side).normalize(), thumb = hold.pistol ? gu : V().copy(dir).sub(side).normalize(); // the front hand: fingers across under a long gun, or wrapped around the other hand on a pistol
    const wl = hold.pistol ? V().copy(grip).addScaledVector(ahead, -0.07).addScaledVector(side, -0.04).addScaledVector(gu, -0.025) : V().copy(front).addScaledVector(ahead, -0.08).addScaledVector(gu, -0.045);
    a.copy(wl).sub(posOf(B.LeftArm, b)); const along = a.dot(dir), most = (this.armLong ??= posOf(B.LeftArm, V()).distanceTo(posOf(B.LeftForeArm, c)) + posOf(B.LeftForeArm, V()).distanceTo(posOf(B.LeftHand, c))) * 0.985; wl.addScaledVector(dir, -clamp(along - Math.sqrt(Math.max(0, most * most - a.lengthSq() + along * along)), 0, 0.25)); // too short an arm holds the gun further back
    if (this.load > 0 && !this.gunFall) { // old magazine out, new one off the belt, rack it
      const k = part, mid = this.squad.clips[this.armsId]?.userData.mid, mag = (mid ? V().copy(mid).setY(mid.y - (hold.pistol ? 0.07 : 0.03)) : V().set(0, hold.front[1] - 0.17, (hold.grip[2] + hold.front[2]) / 2)).applyMatrix4(this.gunMatrix).addScaledVector(side, -0.045).addScaledVector(dir, -0.075), pouch = posOf(B.Hips, V()).addScaledVector(F, 0.17).addScaledVector(S, -0.12).addScaledVector(U, 0.1), bolt = V().set(0.02, hold.front[1] + 0.03, (hold.grip[2] + hold.front[2]) / 2 + 0.04).applyMatrix4(this.gunMatrix), way = [wl.clone(), mag, mag, pouch, pouch, mag, mag, bolt, bolt.clone().addScaledVector(dir, -0.07), wl.clone()], at = [0, 0.1, 0.17, 0.33, 0.42, 0.56, 0.68, 0.78, 0.86, 1]; let i = 1; while (i < 9 && at[i] < k) i++; wl.lerpVectors(way[i - 1], way[i], smooth(k, at[i - 1], at[i]));
    }
    if (this.throwing > 0) { const t = 1.5 - this.throwing, top = posOf(B.LeftArm, V()), back = V().copy(top).addScaledVector(U, 0.3).addScaledVector(F, -0.22).addScaledVector(S, -0.12), ahead = V().copy(top).addScaledVector(U, 0.22).addScaledVector(F, 0.48); if (t < 0.75) wl.lerp(back, smooth(t, 0.1, 0.65)); else wl.copy(back).lerp(ahead, smooth(t, 0.75, 0.97)).lerp(V().copy(front).addScaledVector(gu, -0.055), smooth(t, 1.15, 1.5)); }
    // a broken arm just hangs and swings. The free hand holds the wound
    const loose = {}; for (const [n, k, w] of [['Right', 1, wr], ['Left', -1, wl]]) {
      const top = posOf(B[n + 'Arm'], V()), want = V().copy(top).addScaledVector(UP, -0.53).addScaledVector(S, 0.1 * k).addScaledVector(F, 0.05), was = this.hang[n]; if (!was.x) was.copy(want); was.lerp(want, 1 - Math.exp(-dt * 7));
      if (this.body.arm(n.toLowerCase()) > 1) { w.copy(was); loose[n] = 1; } else if (this.gunFall && n === 'Right') { w.copy(was); loose[n] = 1; }
    }
    if (this.kind === 'hostage' && !this.dead && !this.body.out) { const hip = posOf(B.Hips, V()).addScaledVector(U, 0.06); if (this.tied) { wr.copy(hip).addScaledVector(F, -0.2).addScaledVector(S, 0.05); wl.copy(hip).addScaledVector(F, -0.2).addScaledVector(S, -0.05).addScaledVector(U, 0.03); this.wrists.copy(hip).addScaledVector(F, -0.2); if (!this.tie.parent) this.root.parent?.add(this.tie); this.tie.position.copy(wr).add(wl).multiplyScalar(0.5).addScaledVector(U, 0.035); this.tie.quaternion.setFromUnitVectors(a.set(0, 0, 1), U); } else for (const [k, w] of [[1, wr], [-1, wl]]) w.copy(posOf(B[k > 0 ? 'RightArm' : 'LeftArm'], a)).addScaledVector(U, -0.49).addScaledVector(S, 0.12 * k).addScaledVector(F, 0.06 + Math.sin(this.age * 6 + k * 1.57) * 0.16 * Math.min(1, this.speed / 2)); loose.Right = loose.Left = 1; }
    const hurt = this.last && this.last.wound && !this.last.wound.treated ? this.last : null, since = hurt ? this.age - hurt.at : 99, hold2 = hurt && !loose.Left && (this.tend || this.gunFall || this.sit > 0.7 && !this.sees || since < 1.6) ? Math.min(1, since * 4) * (this.tend || this.gunFall || this.sit > 0.7 ? 1 : clamp((1.6 - since) * 3, 0, 1)) : 0; this.clutch = (this.clutch ?? 0) + clamp(hold2 - (this.clutch ?? 0), -dt * 4, dt * 5);
    if (this.clutch > 0.01 && hurt) { this.marks.where(hurt, a); const N = V().copy(hurt.bone === B.LeftUpLeg || hurt.bone === B.RightUpLeg || hurt.bone === B.LeftLeg || hurt.bone === B.RightLeg ? UP : F).negate(), along = V().copy(a).sub(posOf(B.LeftArm, c)); along.addScaledVector(N, -along.dot(N)).normalize(); this.palm = V().crossVectors(N, along); this.fing = along; wl.lerp(V().copy(a).addScaledVector(along, -0.085).addScaledVector(N, -0.035), this.clutch); }
    if (this.load > 0 && !this.gunFall && this.squad.clips[this.armsId]) { // the magazine you see: out of the gun, then dropped if empty or back to the pouch if not, and a new one comes up
      const k = part, mid = this.squad.clips[this.armsId].userData.mid, C = this.clip ??= { p: V(), q: Q() }, seat = V().copy(mid).setY(mid.y - (hold.pistol ? 0.07 : 0.03)).applyMatrix4(this.gunMatrix).addScaledVector(side, -0.045).addScaledVector(dir, -0.075);
      C.p.copy(mid).applyMatrix4(this.gunMatrix); C.q.copy(this.gunTurn); const out = k > 0.14, was = this.bare; this.bare = out && k < 0.58;
      if (this.bare && !was && this.empty) this.squad.letGo(this);
      if (!this.bare || (this.empty ? k < 0.42 : k > 0.33 && k < 0.42)) this.clip = null; else C.p.add(wl).sub(seat);
    }
    reach(B.RightArm, B.RightForeArm, B.RightHand, wr, V().copy(S).multiplyScalar(0.8).addScaledVector(U, -1));
    reach(B.LeftArm, B.LeftForeArm, B.LeftHand, wl, V().copy(S).multiplyScalar(-0.5).addScaledVector(U, -1));
    if (this.held2) { if (this.throwing > 0) { this.held2.visible = this.throwing < 1.3; posOf(B.LeftHandMiddle1 ?? B.LeftHand, this.held2.position); } else { this.held2.removeFromParent(); this.held2 = null; } } // hit before letting go: it stays pinned
    if (!loose.Right) setTurn(B.RightHand, q.copy(this.gunTurn).multiply(this.handFix.Right));
    if (!loose.Left && this.clutch < 0.4) { m.makeBasis(V().crossVectors(ahead, thumb).normalize(), thumb, V().copy(ahead).negate()); setTurn(B.LeftHand, q.setFromRotationMatrix(m).multiply(this.handFix.Left)); }
    if (this.clutch >= 0.4 && this.palm && !loose.Left) { m.makeBasis(V().crossVectors(this.fing, this.palm), this.palm, V().copy(this.fing).negate()); setTurn(B.LeftHand, q.setFromRotationMatrix(m).multiply(this.handFix.Left)); }
    if (ease > 0.02 && lie < 0.5) { // cheek down on the stock, eye behind the sights
      const level = turnOf(B.Head, Q()); setTurn(B.Neck, q.setFromAxisAngle(V().crossVectors(UP, F).normalize(), 0.42 * ease).premultiply(q2.setFromAxisAngle(F, 0.26 * ease)).multiply(turnOf(B.Neck, Q()))); setTurn(B.Head, q.setFromAxisAngle(F, 0.2 * ease).multiply(level));
      posOf(B.Head, a); a.y += 0.05; b.subVectors(this.sees ? this.foe.head : this.lastSeen, a).normalize(); if (this.sees && b.dot(F) > 0.4) { q2.setFromUnitVectors(F, b); q.identity().slerp(q2, ease * 0.8); setTurn(B.Head, q.multiply(turnOf(B.Head, q2))); } }
    if (this.held) { a.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); setTurn(B.Head, q.setFromAxisAngle(a, -0.45 * Math.min(1, this.held * 4)).multiply(turnOf(B.Head, q2))); } // head pulled back
  }
}
