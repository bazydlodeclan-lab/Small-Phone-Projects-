// Your hands: how they look and how they hold each thing. The holds are real hand poses made by an artist, fitted to every gun
import * as THREE from 'three';
import { load } from './core.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), M4 = () => new THREE.Matrix4(), ONE = V(1, 1, 1), a = V(), b = V(), q = Q(), r = Q(), m = M4();
const JOINTS = ['T0', 'T1', 'T2', 'I0', 'I1', 'I2', 'M0', 'M1', 'M2', 'palm', 'R0', 'R1', 'R2', 'P0', 'P1', 'P2'], RIGHT = /^(knife|blade)/;
const flip = M => { const p = V(), t = Q(); M.decompose(p, t, a); p.x *= -1; t.set(t.x, -t.y, -t.z, t.w); return M4().compose(p, t, ONE); };
const joints = l => Array.from({ length: l.length / 4 }, (_, i) => Q().fromArray(l, i * 4).normalize());
const mirror = h => ({ M: h.M && flip(h.M), h: h.h.map(x => Q().set(x.x, -x.y, -x.z, x.w)), i: h.i?.map(x => Q().set(x.x, -x.y, -x.z, x.w)), o: h.o?.map(x => Q().set(x.x, -x.y, -x.z, x.w)) });
const holds = {}; // name -> { left, right }. M = where the wrist is on the thing held, h = finger joints, i = trigger pulled, o = finger off the trigger
export const FIST = {}; // where the wrist sits, seen from the middle of the controller handle in your fist

export async function ready() {
  const all = await (await fetch('./assets/holds.json')).json();
  const read = x => ({ M: x.p && M4().compose(V().fromArray(x.p), Q().fromArray(x.q), ONE), h: joints(x.h), i: x.i && joints(x.i), o: x.o && joints(x.o) });
  const keep = (name, x, right) => { const k = read(x); holds[name] = right ? { right: k, left: mirror(k) } : { left: k, right: mirror(k) }; };
  for (const k in all) if (all[k].g) { keep(`${k}.grip`, all[k].g, true); keep(`${k}.support`, all[k].s, false); holds[`${k}.grip`].rake = all[k].k; holds[`${k}.support`].reach = all[k].s.r; } else keep(k, all[k], RIGHT.test(k));
  // the controller handle runs through the fist the way a knife handle does: up is the thumb side
  for (const s of ['left', 'right']) FIST[s] = M4().compose(V(s === 'left' ? -0.002 : 0.002, 0.005, -0.016), Q().setFromRotationMatrix(M4().makeBasis(V(1, 0, 0), V(0, 0, 1), V(0, -1, 0))), ONE).invert().multiply(holds.knife[s].M);
}
export const hold = (name, side) => holds[name]?.[side];
export const rake = id => holds[`${id}.grip`]?.rake ?? 18;
export const reach = id => holds[`${id}.support`]?.reach ?? [0, 0]; // how far back and forward (cm) the front hand can slide and still be on the gun, not in it
export const rod = (h, side, out = V()) => out.set(0, 0, 0).applyMatrix4(m.copy(FIST[side]).invert()).applyMatrix4(h.M); // the point of the thing held that sits in the middle of your fist

export class Arm {
  constructor(side) { this.side = side; this.group = new THREE.Group(); this.rigs = {}; this.at = M4(); this.err = V(); this.errQ = Q(); this.left = 0; this.now = JOINTS.map(() => Q()); this.key = ''; this.fresh = true; }
  async ready() {
    for (const [k, f] of [['glove', 'arm'], ['skin', 'skin']]) {
      const s = (await load(`acc/${f}${this.side === 'left' ? 'L' : 'R'}`)).scene, B = {}; s.traverse(o => { o.frustumCulled = false; if (o.isBone) B[o.name] = o; }); this.group.add(s); s.visible = k === 'glove';
      B.wrist.position.set(0, 0, 0); B.wrist.quaternion.identity(); s.updateMatrixWorld(true);
      const elbow = V().setFromMatrixPosition(B.upper.matrixWorld); this.long = elbow.length(); this.back = elbow.clone().normalize();
      this.rigs[k] = { s, B, fore: B.fore.getWorldQuaternion(Q()), upper: B.upper.getWorldQuaternion(Q()) }; const along = elbow.clone().normalize().applyQuaternion(this.rigs[k].upper.clone().invert()).toArray().map(Math.abs); this.rigs[k].axis = 'xyz'[along.indexOf(Math.max(...along))]; this.rigs[k].along = Math.max(...along);
    }
    this.wear('glove');
  }
  wear(k) { this.kind = k; for (const n in this.rigs) this.rigs[n].s.visible = n === k; }
  // goal = wrist in the world, pose = 16 finger joints. A change of hold glides over instead of jumping
  move(goal, pose, key, dt, shoulder, elbowHint) {
    const p = V(), t = Q(); goal.decompose(p, t, a);
    if (key !== this.key) { if (!this.fresh) { this.err.copy(this.group.position).sub(p); this.errQ.copy(this.group.quaternion).multiply(r.copy(t).invert()); this.left = this.err.length() < 0.6 ? 1 : 0; } this.key = key; this.fresh = false; }
    if (this.left > 0) { this.left = Math.max(0, this.left - dt / 0.14); const k = this.left * this.left * (3 - 2 * this.left); p.addScaledVector(this.err, k); t.premultiply(q.identity().slerp(this.errQ, k)); }
    this.group.position.copy(p); this.group.quaternion.copy(t);
    const B = this.rigs[this.kind].B, k = 1 - Math.exp(-dt * 20); JOINTS.forEach((n, i) => { this.now[i].slerp(pose[i], k); B[n].quaternion.copy(this.now[i]); });
    this.reach(shoulder, elbowHint);
  }
  reach(shoulder, hint) { // elbow and shoulder follow like a real arm
    const R = this.rigs[this.kind], w = this.group, inv = q.copy(w.quaternion).invert(), long = this.long, up = 0.3;
    const to = V().subVectors(shoulder, w.position), d = Math.min(to.length(), long + up - 0.005), n = to.normalize(), x = (d * d + long * long - up * up) / (2 * Math.max(d, 0.02)), h = Math.sqrt(Math.max(0, long * long - x * x));
    const out = V().copy(hint).addScaledVector(n, -hint.dot(n)).normalize(), dir = V().copy(n).multiplyScalar(Math.max(-long, Math.min(long, x))).addScaledVector(out, h).normalize().applyQuaternion(inv);
    const bend = dir.angleTo(this.back); if (bend > 1.05) dir.lerpVectors(this.back, dir, 1.05 / bend).normalize(); // a wrist only bends so far
    const turn = Q().setFromUnitVectors(this.back, dir); R.B.fore.quaternion.copy(turn).multiply(R.fore);
    const elbow = V().copy(dir).multiplyScalar(long), up2 = V().copy(shoulder).sub(w.position).applyQuaternion(inv).sub(elbow), rest = up2.length(); up2.normalize();
    R.B.upper.quaternion.copy(q.copy(turn).multiply(R.fore)).invert().multiply(Q().setFromUnitVectors(this.back, up2)).multiply(R.upper);
    R.B.upper.scale[R.axis] = Math.min(2, Math.max(1, rest * 0.42 / 0.19)); // this sleeve is 19 cm above the elbow: the rest of the upper arm belongs to the torso
    (this.elbow ??= V()).copy(elbow).applyQuaternion(w.quaternion).add(w.position);
  }
}
