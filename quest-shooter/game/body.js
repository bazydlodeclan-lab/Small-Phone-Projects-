// One set of rules for every body, yours and the enemies': armor, wounds, blood, breath, bones, tiredness and first aid
import * as THREE from 'three';
import { GEAR, pace } from './data.js';
import { rand, clamp } from './core.js';

// The person: a top special operations soldier. Size is the measured average of US Navy and Marine special operators: 5 ft 10 (1.78 m), 190 lb (86 kg)
export const FIT = {
  mass: 86,
  top: 8.8, // sprint in metres a second with nothing on (100 m in about 13 s from standing)
  steady: 4.6, // pace they can hold for a long time (2 miles in under 12 minutes)
  reserve: 170, // metres they can run beyond that pace before the legs give out (400 m in about 50 s)
  rest: 46, max: 188, // heart beats a minute
};
const FULL = 5800; // millilitres of blood in a body this size
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), e = new THREE.Vector3();
export const NAMES = { head: 'head', neck: 'neck', heart: 'heart', chest: 'chest', belly: 'belly', pelvis: 'hip', spine: 'spine', thigh: 'thigh', shin: 'lower leg', upperArm: 'upper arm', foreArm: 'forearm' };
const LEG = ['thigh', 'shin'], ARM = ['upperArm', 'foreArm'];

// Treatments: seconds it takes, how many come in one kit. Tourniquet and gauze follow timed studies, done by someone fast; the others are estimates
export const ITEMS = {
  tourniquet: { name: 'Tourniquet', sec: 25, n: 2 }, seal: { name: 'Chest seal', sec: 15, n: 2 }, gauze: { name: 'Packing gauze', sec: 40, n: 2 },
  bandage: { name: 'Pressure bandage', sec: 20, n: 3 }, splint: { name: 'Splint', sec: 45, n: 1 }, pain: { name: 'Painkiller', sec: 5, n: 2 },
};

// Where a bullet path meets a body made of capsules: [part, side, start, end, radius]. gap = how far it passes from the bone
export function strike(from, dir, max, caps) {
  let best = null;
  for (const [part, side, p1, p2, r] of caps) {
    b.subVectors(p2, p1); c.subVectors(from, p1);
    const bb = b.dot(b), bd = b.dot(dir), bc = b.dot(c), dc = dir.dot(c), den = bb - bd * bd;
    let u = den > 1e-6 ? clamp((bc - bd * dc) / den, 0, 1) : 0, s = clamp(bd * u - dc, 0, max); u = bb > 1e-6 ? clamp((s * bd + bc) / bb, 0, 1) : 0; s = clamp(bd * u - dc, 0, max);
    const gap = d.copy(from).addScaledVector(dir, s).sub(e.copy(p1).addScaledVector(b, u)).length();
    if (gap < r) { const at = Math.max(0, s - Math.sqrt(r * r - gap * gap)); if (!best || at < best.at) best = { part, side, at, gap, edge: gap / r }; }
  }
  if (best) { best.from = from.clone(); best.point = from.clone().addScaledVector(dir, best.at); }
  return best;
}
const pass = (h, dir, p) => a.subVectors(p, h.from).addScaledVector(dir, -a.dot(dir)).length(); // how close the path goes to a point

export class Body {
  constructor(wear, grit = 1.3, fit = 1) {
    this.fit = fit; this.pulse = FIT.rest;
    this.wear = wear; this.grit = grit; this.blood = FULL; this.wounds = []; this.air = 1; this.pain = 0; this.shock = 0; this.fallen = 0; this.daze = 0; this.sleep = 0; this.energy = 1; this.kg = 20; this.dead = false; this.cause = '';
    this.limbs = {}; for (const s of ['left', 'right']) { this.limbs[s + 'Leg'] = { hurt: 0 }; this.limbs[s + 'Arm'] = { hurt: 0 }; }
    const v = GEAR.vest[wear.vest]; this.plates = { front: v.plate ?? 0, back: v.plate ?? 0 }; this.soft = v.soft ?? 0; this.helmet = GEAR.helmet[wear.helmet].stop ?? 0;
    this.supplies = {}; for (const k in ITEMS) this.supplies[k] = ITEMS[k].n * GEAR.med[wear.med].n; this.progress = {};
  }
  limb(part, side) { return LEG.includes(part) ? this.limbs[side + 'Leg'] : ARM.includes(part) ? this.limbs[side + 'Arm'] : null; }

  // ---------- Armor ----------
  // f = { hips, neck, head: points, fwd, right, look: directions }
  cover(h, dir, f) {
    if (h.part === 'head') { const up = h.point.y - f.head.y, face = -dir.dot(f.look) > 0.45; return this.helmet && up > (face ? 0.045 : -0.02) ? ['helmet', this.helmet] : null; }
    if (h.part === 'neck' || h.part === 'upperArm') return GEAR.vest[this.wear.vest].all && this.soft ? ['vest', this.soft] : null;
    if (h.part !== 'torso') return null;
    const span = a.subVectors(f.neck, f.hips), u = b.subVectors(h.point, f.hips).dot(span) / span.lengthSq(), x = Math.abs(b.dot(f.right)), square = -dir.dot(f.fwd), side = square > 0 ? 'front' : 'back';
    if (Math.abs(square) > 0.5 && x < 0.135 && u > 0.36 && u < 0.92 && this.plates[side]) return [side, Math.max(this.plates[side], this.soft)];
    return this.soft && u > (GEAR.vest[this.wear.vest].all ? -0.1 : 0.15) ? ['vest', this.soft] : null;
  }

  // ---------- Getting shot. Returns what happened ----------
  hit(h, cal, speed, dir, f) {
    if (this.dead) return {};
    let energy = 0.0005 * cal.g * speed * speed, threat = cal.th * clamp(speed / cal.v, 0, 1) ** 0.7, exp = cal.exp, hole = cal.hole; const guard = this.cover(h, dir, f);
    if (guard) {
      const [where, stop] = guard, wear = threat > 4 ? 0.45 : 0.04;
      if (where === 'helmet') this.helmet = Math.max(0, stop - wear); else if (where !== 'vest') this.plates[where] = Math.max(0, stop - wear); else this.soft = Math.max(0, stop - wear / 2);
      if (threat <= stop) { // it holds, but you still feel the punch
        const punch = energy / (where === 'vest' ? 2600 : 9000);
        this.pain = Math.min(1, this.pain + punch * 0.9 + 0.08);
        if (where === 'helmet') { this.daze = Math.max(this.daze, 1 + energy / 500); this.shock += 0.3 + punch; } else this.shock += punch;
        if (where === 'vest' && energy > 450 && rand() < 0.2) { this.pain = Math.min(1, this.pain + 0.25); this.ribs = true; }
        this.check(); return { stopped: where, push: punch };
      }
      const left = Math.max(0.35, Math.sqrt(1 - (stop / threat) ** 1.5)); energy *= left * left; exp = Math.min(exp, 1); hole = Math.min(hole, 1);
    }
    const E = Math.sqrt(energy / 1000) * exp, out = { through: !!guard, push: E * 0.3 };
    this.wound(h, dir, f, E, hole, energy, cal.small, out);
    return out;
  }
  stab(h, dir, f) { const g = this.cover(h, dir, f); if (g && g[0] !== 'vest') return { stopped: g[0], push: 0.1 }; const out = { push: 0.3 }; this.wound(h, dir, f, 1.1, 1.5, 90, false, out); return out; }
  wound(h, dir, f, E, hole, energy, small, out) {
    let part = h.part, bleed = 0, shock = 0; const limb = this.limb(part, h.side);
    if (part === 'head') {
      if (h.edge > (small ? 0.8 : 0.9)) { bleed = 3; shock = 0.5; this.sleep = Math.max(this.sleep, small ? 1.5 : rand(3, 7)); this.daze = 14; out.graze = true; } // only a graze along the edge can be survived
      else { this.dead = true; this.cause = 'Shot in the head'; out.dead = true; out.part = 'head'; return; }
    } else if (part === 'neck') {
      if (h.gap < 0.017 && energy > 80) { this.dead = true; this.cause = 'Shot through the neck'; out.dead = true; out.part = 'neck'; return; }
      bleed = h.gap > 0.02 && h.gap < 0.05 && rand() < 0.5 ? 45 * hole : 5 * hole; shock = 0.5 * E + 0.2;
    } else if (part === 'torso') {
      const span = d.subVectors(f.neck, f.hips), u = e.subVectors(h.point, f.hips).dot(span) / span.lengthSq(), len = span.length();
      const heart = c.copy(f.hips).addScaledVector(span, 1 - 0.17 / len).addScaledVector(f.right, -0.025).addScaledVector(f.fwd, 0.03), mid = e.copy(f.hips).addScaledVector(span, clamp(u, 0.1, 0.95)).addScaledVector(f.fwd, -0.06);
      if (pass(h, dir, heart) < 0.05) { part = 'heart'; bleed = 170 * hole; shock = 0.6 + E; }
      else if (pass(h, dir, mid) < 0.02 && energy > 250) { part = 'spine'; bleed = 6 * E * hole; shock = 2; this.spine = true; }
      else if (u > 0.5) { part = 'chest'; bleed = 7 * E * hole; shock = 0.62 * E ** 1.7; }
      else if (u > 0.12) { part = 'belly'; bleed = 6 * E * hole; shock = 0.55 * E ** 1.6; }
      else { part = 'pelvis'; bleed = 7 * E * hole; shock = 0.6 * E; if (energy > 300 && rand() < 0.35) { this.hip = true; out.broke = 'pelvis'; } }
    } else {
      const artery = h.gap > 0.012 && h.gap < 0.04 && rand() < 0.4, base = { thigh: [24, 2.6, 0.36], shin: [7, 1.6, 0.32], upperArm: [11, 1.9, 0.25], foreArm: [4, 1.2, 0.2] }[part];
      bleed = (artery ? base[0] : base[1] * E) * hole; shock = base[2] * E; limb.hurt = Math.min(1, limb.hurt + 0.3 + 0.3 * E);
      if (h.gap < 0.022 && energy > 120 && !limb.broken) { limb.broken = part; limb.splint = false; shock += 0.35; out.broke = part; }
      out.artery = artery;
    }
    const w = { part, side: h.side, bleed, start: bleed, inside: ['heart', 'chest', 'belly', 'pelvis', 'spine'].includes(part) }; if (part === 'chest' || part === 'heart') { w.open = true; w.leak = clamp(0.5 + 0.5 * E * hole, 0.5, 2.5); }
    this.wounds.push(w); out.part = part; out.wound = w; out.shock = shock;
    this.pain = Math.min(1, this.pain + 0.25 + shock * 0.35); this.shock += shock * rand(0.6, 1.5); this.trauma = (this.trauma ?? 0) + shock;
    if (this.trauma > 4.8) { this.dead = true; this.cause = 'Too many wounds'; } // nobody stays awake through this much
    this.check();
  }
  check() { if (this.shock > this.grit && this.fallen <= 0) { this.fallen = rand(6, 12); this.shock = Math.min(this.shock, this.grit * 1.6); } if (this.shock > this.grit * 1.5) this.sleep = Math.max(this.sleep, 1.5); }

  // ---------- Time passing. pace = how fast this body is moving, in metres a second ----------
  update(dt, moving = 0) {
    if (this.dead) return;
    const effort = clamp(moving / Math.max(this.top, 1), 0, 1);
    const pressure = this.blood / FULL; let flow = 0;
    for (const w of this.wounds) { if (!w.treated && w.bleed < 4.5) w.bleed *= Math.exp(-dt / 120); flow += w.bleed; if (w.open) this.air -= dt / 240 * w.leak; } // small wounds clot by themselves
    this.flow = flow * pressure * (1 + effort * 0.4); this.blood -= this.flow * dt;
    if (!this.wounds.some(w => w.open)) this.air = Math.min(this.wounds.some(w => w.part === 'chest') ? 0.75 : 1, this.air + dt / 60);
    this.pain = Math.max(Math.min(0.6, this.wounds.length * 0.12 + (this.broken ? 0.2 : 0)) * (this.numb > 0 ? 0.2 : 1), this.pain - dt * (this.numb > 0 ? 0.3 : 0.03)); this.numb = Math.max(0, (this.numb ?? 0) - dt);
    this.shock = Math.max(0, this.shock - dt * 0.12); this.fallen = Math.max(0, this.fallen - dt); this.daze = Math.max(0, this.daze - dt); this.sleep = Math.max(0, this.sleep - dt);
    // breath: weight, blood loss and a hurt lung make you tire faster
    const over = moving - this.steady; this.energy = clamp(this.energy - over * dt * (over > 0 ? 1 : 0.55) / FIT.reserve, 0, 1);
    const beat = FIT.rest + (FIT.max - FIT.rest) * clamp(moving / Math.max(this.steady, 0.5) * 0.62 + (1 - this.energy) * 0.45 + this.loss * 1.6 + this.pain * 0.25, 0, 1);
    this.pulse += (beat - this.pulse) * (1 - Math.exp(-dt / (beat > this.pulse ? 9 : 28)));
    if (this.loss > 0.5 || this.air < 0.2) { this.dead = true; this.cause = this.loss > 0.5 ? 'Bled to death' : 'Lung collapsed'; }
  }
  get loss() { return 1 - this.blood / FULL; }
  get weak() { return clamp((this.loss - 0.12) / 0.28, 0, 1); } // 0 fine, 1 about to pass out
  get out() { return this.dead || this.sleep > 0 || this.gone; }
  get gone() { return this.dead || this.loss > 0.4 || this.air < 0.35; } // will not wake up without help
  get broken() { return this.limbs.leftLeg.broken || this.limbs.rightLeg.broken || this.limbs.leftArm.broken || this.limbs.rightArm.broken; }
  get noLegs() { const { leftLeg: l, rightLeg: r } = this.limbs; return this.spine || this.hip || l.broken && !l.splint || r.broken && !r.splint; }
  get down() { return this.out || this.fallen > 0 || this.noLegs; }
  get lungs() { return clamp(this.air * (1 - this.weak * 0.7), 0.1, 1); }
  get steady() { return FIT.steady * this.fit * pace(this.kg) ** 1.2 * this.lungs; } // pace this body can keep up right now
  get top() { const v = FIT.top * this.fit * this.speed, low = Math.min(this.steady * 0.9, v); return low + (v - low) * Math.min(1, this.energy * 3); }
  get speed() { // share of full speed
    const { leftLeg: l, rightLeg: r } = this.limbs, leg = x => x.broken ? 0.3 : 1 - 0.55 * x.hurt * (this.numb > 0 ? 0.6 : 1);
    return pace(this.kg) * (this.down ? this.spine ? 0.25 : 0.45 : Math.min(leg(l), leg(r)) * (l.hurt && r.hurt ? 0.75 : 1)) * (1 - 0.55 * this.weak) * (1 - 0.2 * this.pain);
  }
  get canSprint() { return !this.down && this.energy > 0.05 && this.limbs.leftLeg.hurt < 0.3 && this.limbs.rightLeg.hurt < 0.3 && this.weak < 0.6; }
  get shake() { return 0.35 * this.pain + 0.8 * this.weak + 0.35 * clamp((this.pulse - 110) / 78, 0, 1) + Math.min(0.6, this.daze * 0.15); } // how much your aim wanders
  arm(side) { const l = this.limbs[side + 'Arm']; return l.broken ? l.splint ? 0.9 : 1.6 : l.hurt * 0.7; }

  // ---------- First aid ----------
  jobs() { // everything that could be treated now, worst first
    const list = [], have = k => this.supplies[k] > 0, add = (item, w, rank, key) => { if (have(item)) list.push({ item, w, rank, key: item + key, part: w?.part, side: w?.side }); };
    for (const w of this.wounds) {
      const i = this.wounds.indexOf(w); if (w.part === 'heart') { continue; }
      if (w.open) { add('seal', w, 14 + w.bleed, i); continue; }
      const limb = this.limb(w.part, w.side); if (w.bleed < 0.35 || w.packed || limb?.tied) continue;
      const order = limb ? w.bleed > 3 ? ['tourniquet', 'gauze', 'bandage'] : ['bandage', 'gauze', 'tourniquet'] : ['gauze', 'bandage'];
      order.filter(k => have(k) && !(k === 'bandage' && w.wrapped)).forEach((k, n) => add(k, w, w.bleed - n * 100, i));
    }
    for (const k in this.limbs) { const l = this.limbs[k]; if (l.broken && !l.splint) add('splint', { part: l.broken, side: k.startsWith('left') ? 'left' : 'right' }, -10, k); }
    if (this.pain > 0.3 && !(this.numb > 0)) add('pain', null, -20, '');
    return list.sort((x, y) => y.rank - x.rank);
  }
  work(job, dt) { // returns true when finished. Stopping keeps the progress
    const t = this.progress[job.key] = (this.progress[job.key] ?? 0) + dt * (1 - 0.4 * this.weak);
    if (t < ITEMS[job.item].sec) return false;
    delete this.progress[job.key]; this.supplies[job.item]--;
    const w = job.w, limb = w && this.limb(w.part, w.side);
    if (job.item === 'tourniquet') { limb.tied = true; for (const x of this.wounds) if (this.limb(x.part, x.side) === limb) { x.bleed = 0; x.treated = true; } }
    if (job.item === 'gauze') { w.bleed *= w.inside ? 0.35 : 0.08; w.packed = w.treated = true; }
    if (job.item === 'bandage') { w.bleed *= w.inside ? 0.6 : 0.3; w.wrapped = true; }
    if (job.item === 'seal') { w.bleed *= 0.45; w.open = false; w.treated = w.packed = true; }
    if (job.item === 'splint') limb.splint = true;
    if (job.item === 'pain') this.numb = 180;
    return true;
  }
  done(job) { return (this.progress[job.key] ?? 0) / ITEMS[job.item].sec; }
}
