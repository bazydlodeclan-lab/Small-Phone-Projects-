// A limp body: joints held together by bones, falling under gravity, stopped by the floor and walls. No two falls are the same
import * as THREE from 'three';
import { rand, clamp } from './core.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), a = V(), b = V(), c = V(), q = Q(), q2 = Q(), m = new THREE.Matrix4(), junk = V(), DOWN = new THREE.Vector3(0, -1, 0);
const JOINTS = { Hips: 0.12, Neck: 0.08, Top: 0.1, LeftArm: 0.08, RightArm: 0.08, LeftForeArm: 0.05, RightForeArm: 0.05, LeftHand: 0.035, RightHand: 0.035, LeftUpLeg: 0.09, RightUpLeg: 0.09, LeftLeg: 0.06, RightLeg: 0.06, LeftFoot: 0.07, RightFoot: 0.07 }; // how far each joint stays off the ground
const N = Object.keys(JOINTS), at = n => N.indexOf(n);
const STIFF = [['Hips', 'LeftUpLeg'], ['Hips', 'RightUpLeg'], ['LeftUpLeg', 'RightUpLeg'], ['Neck', 'LeftArm'], ['Neck', 'RightArm'], ['LeftArm', 'RightArm'], ['LeftArm', 'LeftForeArm'], ['RightArm', 'RightForeArm'], ['LeftForeArm', 'LeftHand'], ['RightForeArm', 'RightHand'], ['LeftUpLeg', 'LeftLeg'], ['RightUpLeg', 'RightLeg'], ['LeftLeg', 'LeftFoot'], ['RightLeg', 'RightFoot'], ['Neck', 'Top'], ['Hips', 'Neck']].map(p => p.map(at));
const SOFT = [['LeftUpLeg', 'LeftArm'], ['RightUpLeg', 'RightArm'], ['LeftUpLeg', 'RightArm'], ['RightUpLeg', 'LeftArm'], ['Hips', 'LeftArm'], ['Hips', 'RightArm'], ['Neck', 'LeftUpLeg'], ['Neck', 'RightUpLeg'], ['Top', 'LeftArm'], ['Top', 'RightArm']].map(p => p.map(at)); // the spine and neck bend a little
const APART = [['LeftArm', 'LeftHand', 0.17], ['RightArm', 'RightHand', 0.17], ['LeftUpLeg', 'LeftFoot', 0.45], ['RightUpLeg', 'RightFoot', 0.45], ['LeftLeg', 'RightLeg', 0.13], ['LeftFoot', 'RightFoot', 0.12], ['LeftForeArm', 'Hips', 0.2], ['RightForeArm', 'Hips', 0.2], ['LeftHand', 'Neck', 0.16], ['RightHand', 'Neck', 0.16], ['LeftHand', 'Hips', 0.14], ['RightHand', 'Hips', 0.14], ['Top', 'Hips', 0.55], ['LeftLeg', 'Neck', 0.52], ['RightLeg', 'Neck', 0.52]].map(([x, y, d]) => [at(x), at(y), d]);
const LOOSE = [['LeftUpLeg', 'LeftFoot', 0.78], ['RightUpLeg', 'RightFoot', 0.78], ['Neck', 'LeftLeg', 0.88], ['Neck', 'RightLeg', 0.88], ['LeftArm', 'LeftHand', 0.48], ['RightArm', 'RightHand', 0.48]].map(([x, y, d]) => [at(x), at(y), d]); // a limp joint opens by itself until it is almost straight
const LIMBS = [['LeftArm', 'LeftForeArm'], ['LeftForeArm', 'LeftHand'], ['RightArm', 'RightForeArm'], ['RightForeArm', 'RightHand'], ['LeftUpLeg', 'LeftLeg'], ['LeftLeg', 'LeftFoot'], ['RightUpLeg', 'RightLeg'], ['RightLeg', 'RightFoot']];
const basis = (x, y) => { b.crossVectors(x, y).normalize(); c.crossVectors(y, b).normalize(); return Q().setFromRotationMatrix(m.makeBasis(c, a.copy(y).normalize(), b)); };
const turnOf = (o, out) => { o.matrixWorld.decompose(junk, out, c); return out; };

export class Ragdoll {
  constructor(bones, world, velocity, tone = 0) { // tone = seconds the muscles still half hold on
    this.B = bones; this.world = world; this.tone = tone; this.age = 0; this.left = 0; this.still = 0; this.p = []; this.o = []; this.f = [];
    for (const n of N) { const p = V().setFromMatrixPosition(bones[n === 'Top' ? 'Head' : n].matrixWorld); if (n === 'Top') p.add(a.setFromMatrixColumn(bones.Head.matrixWorld, 1).normalize().multiplyScalar(0.12)); this.p.push(p); this.o.push(p.clone().addScaledVector(velocity, -1 / 90)); this.f.push(-1e9); }
    this.r = Object.values(JOINTS); const P = this.p, d = ([x, y]) => [x, y, P[x].distanceTo(P[y])]; this.stiff = STIFF.map(d); this.soft = SOFT.map(d); this.start = P.map(p => p.clone()); this.tick = 0;
    this.pelvis0 = this.pelvis().invert().multiply(turnOf(bones.Hips, Q())); this.chest0 = this.chest().invert(); this.spine = ['Spine', 'Spine1', 'Spine2'].filter(n => bones[n]); this.spine0 = this.spine.map(n => this.chest0.clone().multiply(turnOf(bones[n], Q()))); this.head0 = this.chest0.clone().multiply(turnOf(bones.Head, Q())); this.nod0 = V().subVectors(P[2], P[1]).normalize().applyQuaternion(this.chest0);
    this.hip0 = V().subVectors(V().setFromMatrixPosition(bones.Hips.matrixWorld), P[0]);
  }
  pelvis() { const P = this.p; return basis(a.subVectors(P[at('LeftUpLeg')], P[at('RightUpLeg')]).clone(), V().subVectors(P[1], P[0])); }
  chest() { const P = this.p; return basis(a.subVectors(P[at('LeftArm')], P[at('RightArm')]).clone(), V().subVectors(P[1], P[0])); }
  push(point, dir, speed) { // a knock at one spot, in metres a second
    this.still = 0; this.done = false; this.p.forEach((p, i) => { const k = Math.exp(-((p.distanceTo(point) / 0.28) ** 2)); this.o[i].addScaledVector(dir, -speed * k / 90); });
  }
  blast(from, speed) { this.still = 0; this.done = false; this.p.forEach((p, i) => { a.subVectors(p, from); const d = a.length(); this.o[i].addScaledVector(a.divideScalar(d || 1), -speed * rand(0.8, 1.2) / 90); this.o[i].y -= speed * 0.35 / 90; }); }
  step() {
    const h = 1 / 90, P = this.p, O = this.o, hold = this.tone > 0 ? clamp(1 - this.age / this.tone, 0, 1) : 0; this.age += h; this.tick++; let fast = 0;
    for (let i = 0; i < P.length; i++) {
      a.subVectors(P[i], O[i]).multiplyScalar(0.996).clampLength(0, 0.12); O[i].copy(P[i]); P[i].add(a); P[i].y -= 9.81 * h * h * (1 - hold * 0.72); fast = Math.max(fast, a.length() / h);
      if (a.lengthSq() > 1e-6 && (this.tick + i) % 2 === 0) { const l = b.subVectors(P[i], O[i]).length(), w = l > 0.002 && this.world.hit(O[i], b.divideScalar(l), l + 0.05); if (w && Math.abs(w.face.normal.y) < 0.5) { P[i].copy(O[i]); O[i].addScaledVector(b, 0.2 * l); } }
      if ((this.tick + i) % 4 === 0 || this.f[i] < -1e8) { const y = this.world.hit(a.copy(P[i]).setY(P[i].y + 0.35), DOWN, 30); this.f[i] = y ? y.point.y : -1e9; }
    }
    // knees only bend one way
    const f = b.crossVectors(a.subVectors(P[at('LeftUpLeg')], P[at('RightUpLeg')]), c.subVectors(P[1], P[0])).normalize().clone();
    for (const s of ['Left', 'Right']) { const hip = P[at(s + 'UpLeg')], knee = P[at(s + 'Leg')], foot = P[at(s + 'Foot')], out = a.copy(knee).sub(c.lerpVectors(hip, foot, 0.5)).dot(f); if (out < 0.015) { const k = Math.min(0.03, 0.015 - out); knee.addScaledVector(f, k * 0.6); hip.addScaledVector(f, -k * 0.2); foot.addScaledVector(f, -k * 0.2); } }
    for (const [x, y, d] of LOOSE) { a.subVectors(P[y], P[x]); const l = a.length() || 1e-4; if (l < d) { a.multiplyScalar(14 * (1 - l / d) * h * h / l); P[y].add(a); P[x].sub(a); } }
    for (let n = 0; n < 9; n++) {
      for (const [x, y, d] of this.stiff) { a.subVectors(P[y], P[x]); const l = a.length() || 1e-4, k = (l - d) / l * 0.5; P[x].addScaledVector(a, k); P[y].addScaledVector(a, -k); }
      for (const [x, y, d] of this.soft) { a.subVectors(P[y], P[x]); const l = a.length() || 1e-4, k = (l - d) / l * 0.5 * 0.35; P[x].addScaledVector(a, k); P[y].addScaledVector(a, -k); }
      for (const [x, y, d] of APART) { a.subVectors(P[y], P[x]); const l = a.length() || 1e-4; if (l < d) { const k = (l - d) / l * 0.4; P[x].addScaledVector(a, k); P[y].addScaledVector(a, -k); } }
      for (let i = 0; i < P.length; i++) { const y = this.f[i] + this.r[i]; if (P[i].y < y) { if (n === 0 && i < 3 && O[i].y - P[i].y > 0.018) this.hit = Math.max(this.hit ?? 0, (O[i].y - P[i].y) / h); P[i].y = y; if (n === 8) { const u = P[i].x - O[i].x, w = P[i].z - O[i].z, k = Math.min(1, 6 * h * h / (Math.hypot(u, w) || 1e-9)); O[i].x += u * k; O[i].z += w * k; } if (O[i].y < y) O[i].y = y; } }
    }
    if (fast < 0.14) this.still += h; else this.still = 0; if (this.still > 0.5 && this.age > 1 || this.age > 9) this.done = true;
  }
  update(dt) {
    if (this.done) return false; this.left = Math.min(this.left + dt, 0.12); while (this.left > 1 / 90) { this.left -= 1 / 90; this.step(); } this.pose(); return true;
  }
  pose() { // turn the soldier's bones to match
    const B = this.B, P = this.p, set = (bone, world) => { bone.quaternion.copy(turnOf(bone.parent, q2).invert().multiply(world)); bone.updateMatrixWorld(true); };
    const hips = B.Hips; set(hips, this.pelvis().multiply(this.pelvis0)); a.copy(P[0]).add(this.hip0); hips.parent.worldToLocal(a); hips.position.copy(a); hips.updateMatrixWorld(true);
    const top = this.chest(); this.spine.forEach((n, i) => { const k = (i + 1) / this.spine.length; set(B[n], turnOf(B[n], Q()).slerp(q.copy(top).multiply(this.spine0[i]), k)); });
    const nod = a.copy(this.nod0).applyQuaternion(top), want = b.subVectors(P[2], P[1]).normalize(); set(B.Head, Q().setFromUnitVectors(nod, want).multiply(q.copy(top).multiply(this.head0)));
    for (const [x, y] of LIMBS) { const from = a.setFromMatrixPosition(B[y].matrixWorld).sub(b.setFromMatrixPosition(B[x].matrixWorld)).normalize().clone(), to = V().subVectors(P[at(y)], P[at(x)]).normalize(); set(B[x], Q().setFromUnitVectors(from, to).multiply(turnOf(B[x], Q()))); }
  }
}
