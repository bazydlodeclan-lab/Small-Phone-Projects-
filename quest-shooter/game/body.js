// One set of rules for every body, yours and the enemies': armor, wounds, blood, breath, bones, tiredness and first aid
import * as THREE from 'three';
import { GEAR, pace, RULES, LEVELS } from './data.js';
import { rand, clamp } from './core.js';

// The person: a top special operations soldier. Size is the measured average of US Navy and Marine special operators: 5 ft 10 (1.78 m), 190 lb (86 kg)
export const FIT = {
  mass: 86,
  top: 8.8, // sprint in metres a second with nothing on (100 m in about 13 s from standing)
  steady: 4.6, // pace they can hold for a long time (2 miles in under 12 minutes)
  reserve: 170, // metres they can run beyond that pace before the legs give out (400 m in about 50 s)
  rest: 46, max: 188, // heart beats a minute
};
const SKULL = [0.08, 0.125, 0.115], BRAIN = [0.064, 0.072, 0.085], UP = new THREE.Vector3(0, 1, 0); // half sizes in metres: width, height, depth
export const FULL = 5800; // millilitres of blood in a body this size
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), e = new THREE.Vector3();
export const NAMES = { head: 'head', helmet: 'helmet', ear: 'ear', jaw: 'jaw', face: 'face', scalp: 'scalp', side: 'side', neck: 'neck', heart: 'heart', chest: 'chest', belly: 'belly', pelvis: 'hip', spine: 'spine', thigh: 'thigh', shin: 'lower leg', upperArm: 'upper arm', foreArm: 'forearm' };
const LEG = ['thigh', 'shin'], ARM = ['upperArm', 'foreArm'];

// Treatments: seconds it takes, how many come in one kit. Tourniquet and gauze follow timed studies, done by someone fast; the others are estimates
export const ITEMS = {
  tourniquet: { name: 'Tourniquet', sec: 25, n: 2 }, seal: { name: 'Chest seal', sec: 15, n: 2 }, gauze: { name: 'Packing gauze', sec: 40, n: 2 },
  bandage: { name: 'Pressure bandage', sec: 20, n: 3 }, splint: { name: 'Splint', sec: 45, n: 2 }, pain: { name: 'Painkiller', sec: 5, n: 2 },
};

// Where a bullet path meets a body made of capsules: [part, side, start, end, radius]. gap = how far it passes from the bone
// The head is an egg instead: [part, side, middle, , , { up, right, look, size, low }]. low = only counts above this height (a helmet's shell)
const inEgg = (v, o, out) => out.set(v.dot(o.right) / o.size[0], v.dot(o.up) / o.size[1], v.dot(o.look) / o.size[2]);
const A = new THREE.Vector3(), D = new THREE.Vector3(), R = new THREE.Vector3();
export function headCaps(C, up, look, helmet) { // skull, two ears and, with a helmet on, its shell
  const right = new THREE.Vector3().crossVectors(look, up).normalize(), egg = { up, look, right }, list = [['head', '', C, , , { ...egg, size: SKULL }]];
  for (const [s, k] of [['left', -1], ['right', 1]]) { const p = C.clone().addScaledVector(right, 0.089 * k).addScaledVector(look, -0.01); list.push(['ear', s, p.clone().addScaledVector(up, -0.03), p.addScaledVector(up, 0.02), 0.014]); }
  if (helmet) list.push(['head', '', C.clone().addScaledVector(up, 0.02), , , { ...egg, size: [0.112, 0.125, 0.14], low: 0.01 }]);
  return list;
}
function miss(h, dir, C, f, size) { // how far a bullet's path passes from the middle of an egg: 0 = dead centre, 1 = just touches it
  const up = f.up ?? UP, o = { up, look: f.look, right: R.crossVectors(f.look, up).normalize(), size }; inEgg(a.subVectors(h.from, C), o, A); inEgg(dir, o, D); return A.addScaledVector(D, -A.dot(D) / D.lengthSq()).length();
}
const RAY = new THREE.Ray(), TOP = new THREE.Vector3();
function cord(h, dir, f) { // how close a path comes to the brain stem and the spinal cord, which run down behind the nose and mouth to the bottom of the neck
  TOP.copy(f.head).addScaledVector(f.up ?? UP, -0.01).addScaledVector(f.look, -0.045); RAY.origin.copy(h.from); RAY.direction.copy(dir); return Math.sqrt(RAY.distanceSqToSegment(TOP, f.neck));
}
export function strike(from, dir, max, caps) {
  let best = null;
  for (const [part, side, p1, p2, r, egg] of caps) {
    if (egg) {
      inEgg(c.subVectors(from, p1), egg, A); inEgg(dir, egg, D); const dd = D.lengthSq(), ad = A.dot(D), k = ad * ad - dd * (A.lengthSq() - 1); if (k < 0) continue;
      const at = Math.max(0, (-ad - Math.sqrt(k)) / dd), far = (-ad + Math.sqrt(k)) / dd; if (far < 0 || at > max || egg.low !== undefined && c.addScaledVector(dir, at).dot(egg.up) < egg.low) continue;
      if (!best || at < best.at || best.part === 'ear' && at < best.at + 0.2) best = { part, side, at, gap: 0, edge: 0 }; continue;
    }
    if (part === 'ear' && best?.part === 'head') continue; // the ear only matters if the bullet missed the head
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
    this.restock(); this.progress = {}; if (RULES.health === 'points') { this.hp = 100; this.shield = this.most = Math.round(10 * Math.max(v.plate ?? 0, v.soft ?? 0)); this.calm = 9; }
  }
  restock() { this.supplies = {}; for (const k in ITEMS) this.supplies[k] = ITEMS[k].n * GEAR.med[this.wear.med].n; }
  limb(part, side) { return LEG.includes(part) ? this.limbs[side + 'Leg'] : ARM.includes(part) ? this.limbs[side + 'Arm'] : null; }

  // ---------- Armor ----------
  // f = { hips, neck, head: points, fwd, right, look: directions }
  cover(h, dir, f) {
    if (h.part === 'head') { const up = a.subVectors(h.point, f.head).dot(f.up ?? UP), face = -dir.dot(f.look) > 0.45; return this.helmet && up > (face ? 0.045 : -0.02) ? ['helmet', this.helmet] : null; }
    if (h.part === 'neck' || h.part === 'upperArm') return GEAR.vest[this.wear.vest].all && this.soft ? ['vest', this.soft] : null;
    if (h.part !== 'torso') return null;
    const span = a.subVectors(f.neck, f.hips), u = b.subVectors(h.point, f.hips).dot(span) / span.lengthSq(), x = Math.abs(b.dot(f.right)), square = -dir.dot(f.fwd), side = square > 0 ? 'front' : 'back';
    if (Math.abs(square) > 0.5 && x < 0.135 && u > 0.36 && u < 0.92 && this.plates[side]) return [side, Math.max(this.plates[side], this.soft)];
    return this.soft && u > (GEAR.vest[this.wear.vest].all ? -0.1 : 0.15) ? ['vest', this.soft] : null;
  }

  // ---------- Getting shot. Returns what happened ----------
  hit(h, cal, speed, dir, f) {
    if (this.dead) return {}; if (this.hp !== undefined) return this.score(h, dir, f, 0.8 * Math.sqrt(0.0005 * cal.g * speed * speed * cal.exp) * (cal.fine ? 0.5 : cal.g > 30 && !cal.boom ? 2.5 : 1), cal);
    if (cal.g > 30 && !cal.boom && speed > 250 && /torso|neck|head/.test(h.part) && (h.edge ?? 0) < 0.94) { // a .50: no armor saves you, the body takes more than it can live through
      this.dead = true; this.cause = 'Killed by a .50'; return { dead: true, huge: true, push: 0.8, part: h.part === 'torso' ? this.level(h, f) > 0.4 ? 'chest' : 'belly' : h.part };
    }
    let energy = 0.0005 * cal.g * speed * speed, threat = cal.th * clamp(speed / cal.v, 0, 1) ** 0.7, exp = cal.exp, hole = cal.hole; const guard = this.cover(h, dir, f);
    if (guard) {
      const [where, stop] = guard, wear = threat > 4 ? 0.45 : 0.04;
      if (where === 'helmet') this.helmet = Math.max(0, stop - wear / 3); else if (where !== 'vest') this.plates[where] = Math.max(0, stop - wear); else this.soft = Math.max(0, stop - wear / 2);
      if (threat <= stop) { // it holds, but you still feel the punch
        const punch = energy / (where === 'vest' ? 2600 : 9000), z = this.blow(h, cal, speed, dir, f, where), out = { stopped: where, push: punch }; this.pain = Math.min(1, this.pain + punch * 0.9 + 0.08); this.shock += punch * 0.5;
        if (where === 'helmet') {
          if (z > 0.8) { this.dead = true; this.cause = 'The helmet held, but the blow crushed your skull'; out.dead = true; out.part = 'head'; return out; }
          if (z > -0.1) { this.sleep = Math.max(this.sleep, rand(40, 200)); this.fallen = Math.max(this.fallen, this.sleep); this.daze = 60; out.part = 'head'; out.ring = true; } // the dent cracked the skull: out cold
          else { this.daze = Math.max(this.daze, z > -0.9 ? rand(3, 8) : 1); out.ring = z > -0.9; } // sees stars, but stays up
        } else if (z > -0.1) { // the armor held, the ribs behind it did not
          if (!this.ribs) { this.ribs = true; this.pain = Math.min(1, this.pain + 0.35); this.shock += 0.35; }
          if (z > 0.3 && !this.shell.deep) { this.shell.deep = true; this.fallen = Math.max(this.fallen, rand(8, 25)); this.air = Math.max(0.4, this.air - 0.25); this.add({ part: 'chest', side: '', bleed: 2.5, start: 2.5, inside: true }, 0.4, out); }
        }
        if (where !== 'helmet' && z > 1) { this.dead = true; this.cause = 'The armor held, but the blow stopped your heart'; out.dead = true; out.part = 'chest'; return out; }
        this.check(); return out;
      }
      const left = Math.sqrt(1 - (stop / threat) ** 2.86); // the speed it keeps: what it had above the least it takes to get through (Recht and Ipson)
      energy *= left * left; exp = Math.min(exp, 1); hole = Math.min(hole, 1);
    }
    const E = Math.sqrt(energy / 1000) * exp, out = { through: guard?.[0], push: E * 0.3 }, T = this.tally(h, energy, 0, 'skin'); this.fast = speed > 550;
    if (cal.fine && T.n < 12) { this.sting(h, dir, f, energy, out); return out; } // birdshot only goes deep while the shot is still in one lump
    this.wound(h, dir, f, E, hole, h.shell ? T.E : energy, exp, out, h.shell && T.n > 4);
    return out;
  }
  // Health points: a simple number instead of a real body. Harder hits still take more, and the head and neck count more
  score(h, dir, f, harm, cal) {
    const guard = h.part === 'head' && this.cover(h, dir, f), held = guard && (!cal || cal.th <= guard[1]), k = h.part === 'head' ? held ? 1.4 : 2.6 : h.part === 'neck' ? 1.8 : h.part === 'torso' ? 1 : h.part === 'ear' ? 0.5 : 0.75, part = h.part === 'torso' ? this.level(h, f) > 0.5 ? 'chest' : this.level(h, f) > 0.12 ? 'belly' : 'pelvis' : h.part;
    return this.lose(harm * k * ((h.edge ?? 0) > 0.86 ? 0.5 : 1), part, { push: Math.min(0.5, harm / 130), part, ring: h.part === 'head' }, h.part === 'head' || cal?.g > 30, `Shot in the ${NAMES[part]}`);
  }
  lose(harm, part, out, bare, cause) { // armor takes it first, except on the head
    if (this.tough) harm *= LEVELS.harm[RULES.level] ?? 1; const soak = bare ? 0 : Math.min(this.shield, harm); this.shield -= soak; this.hp -= harm - soak; this.calm = 0; out.harm = Math.round(harm); if (soak >= harm) out.stopped = 'vest'; else out.wound = { part, bleed: 2 };
    if (this.hp <= 0) { this.hp = 0; this.dead = true; this.cause = cause; out.dead = true; } return out;
  }
  tally(h, energy, push, where) { // pellets of one shell that land close together hit like one big bullet
    let t = this.shell; if (!h.shell || t?.shell !== h.shell || t.where !== where) t = this.shell = { shell: h.shell, where, E: 0, p: 0, n: 0, u: rand(0.001, 0.999), at: h.point.clone() };
    const near = clamp(1.25 - t.at.distanceTo(h.point) / 0.1, 0, 1); t.E = Math.max(energy, t.E + energy * near); t.p = Math.max(push, t.p + push * near); t.n += near; return t;
  }
  // How hard a stopped bullet still hits what is behind the armor. Above -0.1 bone cracks, near 1 it kills. In lab tests helmets that stopped a 9 mm at 400 to 460 m/s still gave cracked skulls (Rafaels 2015).
  // Plates that stopped rifle rounds gave a cracked breastbone and bruised lungs, and both men stayed on their feet (Talmy 2024)
  blow(h, cal, speed, dir, f, where) {
    const t = this.tally(h, 0.0005 * cal.g * speed * speed, cal.g * speed / 1000, where), square = where === 'helmet' ? clamp(-1.3 * c.subVectors(h.point, f.head).normalize().dot(dir), 0.3, 1) : 1; // a hit that glances off the side does less
    return Math.log(Math.sqrt(t.E / 1000 * t.p / 5) * square / (where === 'helmet' ? this.helmet > 4 ? 1.7 : 0.9 : where === 'vest' ? 1.5 : 4)) + 0.28 * Math.log(t.u / (1 - t.u));
  }
  sting(h, dir, f, energy, out) { // birdshot past a few metres: it stays in the skin and muscle. It hurts, bleeds a little and can blind
    let part = h.part; const limb = this.limb(part, h.side), k = energy / 80; if (part === 'torso') part = this.level(h, f) > 0.5 ? 'chest' : this.level(h, f) > 0.12 ? 'belly' : 'pelvis';
    if (part === 'head') { part = -dir.dot(f.look) > 0.3 && a.subVectors(h.point, f.head).dot(f.up ?? UP) < 0.05 ? 'face' : 'scalp'; this.daze = Math.max(this.daze, part === 'face' ? 14 : 2); }
    if (limb) limb.hurt = Math.min(1, limb.hurt + 0.05 * k); out.push *= 0.3; this.add({ part, side: limb ? h.side : '', bleed: 0.35 * k, start: 0.35 * k, shell: h.shell }, 0.03 * k, out);
  }
  land(v) { // hitting the ground at v metres a second. A heavy load makes it worse. Returns what to tell you
    if (this.hp !== undefined) { if (v < 7.5) return ''; this.lose((v - 6.5) * 14, 'belly', {}, true, 'Fell too far'); return this.dead ? '' : 'Hard landing'; }
    const hard = v * Math.sqrt((FIT.mass + this.kg) / (FIT.mass + 10)), { leftLeg: l, rightLeg: r } = this.limbs; if (hard < 6.5) return '';
    this.pain = Math.min(1, this.pain + hard * 0.04); for (const k of [l, r]) k.hurt = Math.min(1, k.hurt + (hard - 6) * 0.09);
    if (rand(15, 21) < hard) { this.dead = true; this.cause = 'Fell too far'; return ''; }
    let n = 0; for (const k of [l, r]) if (!k.broken && rand(7.5, 12.5) < hard) { k.broken = 'shin'; k.splint = false; n++; } // about 4 to 5 m breaks a leg about half the time
    if (hard > 12) { this.sleep = Math.max(this.sleep, rand(1, 5)); this.wounds.push({ part: 'belly', side: '', bleed: hard - 10, start: hard - 10, inside: true }); }
    this.shock += n * 0.5; this.check(); return n ? n > 1 ? 'Both legs broken' : 'Leg broken' : 'Hurt your legs';
  }
  level(h, f) { const span = a.subVectors(f.neck, f.hips); return b.subVectors(h.point, f.hips).dot(span) / span.lengthSq(); } // 0 at the hips, 1 at the neck
  // A blade. A stab goes deep in one spot, a slash opens the surface. Returns what happened
  cut(h, dir, f, kind) {
    if (this.dead) return {}; if (this.hp !== undefined) return { ...this.score(h, dir, f, kind === 'stab' ? 70 : 45), blade: true };
    const guard = this.cover(h, dir, f), deep = kind === 'stab', cloth = this.wear.clothes === 'uniform' ? 0.7 : 1; let part = h.part, bleed = 0, shock = 0, open = false;
    if (guard && (guard[0] !== 'vest' || !deep)) return { stopped: guard[0], push: 0.08 }; // plates and helmets stop a knife, a soft vest only stops a slash
    const limb = this.limb(part, h.side), front = -dir.dot(f.look) > 0.2, out = { push: deep ? 0.22 : 0.1, blade: true };
    if (part === 'ear') { bleed = 2; shock = 0.15; }
    else if (part === 'head') { const low = a.subVectors(h.point, f.head).y < 0.02; part = front && low ? 'face' : 'scalp'; bleed = part === 'face' ? deep ? 7 : 5 : 3; shock = deep ? 0.7 : 0.35; this.daze = Math.max(this.daze, part === 'face' ? 6 : 2.5); } // the skull turns a blade away
    else if (part === 'neck') { const artery = rand() < (deep ? 0.75 : 0.6); bleed = artery ? deep ? 60 : 45 : 7; shock = deep ? 1 : 0.6; out.artery = artery; }
    else if (part === 'torso' && deep) { this.wound(h, dir, f, guard ? 0.55 : 0.8, 1.3, 90, 1, out); return out; }
    else if (part === 'torso') { part = this.level(h, f) > 0.5 ? 'chest' : this.level(h, f) > 0.12 ? 'belly' : 'pelvis'; bleed = 2.4 * cloth; shock = 0.15; }
    else { const artery = rand() < (deep ? 0.3 : 0.2) * cloth; bleed = artery ? { thigh: 24, shin: 7, upperArm: 11, foreArm: 6 }[part] : deep ? 3.5 : 2.6 * cloth; shock = 0.2; limb.hurt = Math.min(1, limb.hurt + (deep ? 0.35 : 0.4 * cloth)); out.artery = artery; } // cut muscle: a weak grip or a limp
    this.add({ part, side: h.side, bleed, start: bleed, cut: true }, shock, out); return out;
  }
  // The pressure wave of an explosion, in kilopascals: 35 hurts ears, 100 knocks you down, 200 and up tears lungs
  blast(kPa) {
    const out = { push: Math.min(0.8, kPa / 260), blast: true }; if (this.dead || kPa < 14) return kPa < 14 ? {} : out; if (this.hp !== undefined) { this.lose(kPa * 0.6, 'chest', out, false, 'Killed by the blast'); delete out.stopped; out.part = 'chest'; out.ring = kPa > 30; return out; }
    out.ring = kPa > 30; this.daze = Math.max(this.daze, Math.min(14, kPa / 22)); this.pain = Math.min(1, this.pain + kPa / 400); this.shock += kPa / 210; if (kPa > 80) this.fallen = Math.max(this.fallen, rand(3, 7)); if (kPa > 160) this.sleep = Math.max(this.sleep, rand(2, 8));
    if (kPa > 700 * rand(0.75, 1.3)) { this.dead = true; this.cause = 'Killed by the blast'; out.dead = true; out.part = 'chest'; return out; }
    if (kPa > 200) { const bleed = (kPa - 200) / 45; this.add({ part: 'chest', side: '', bleed, start: bleed, inside: true }, kPa / 500, out); this.air = Math.max(0.36, this.air - kPa / 900); }
    this.check(); return out;
  }
  // Hit by a vehicle. Real crash numbers: 1 in 10 dies at 37 km/h, half at 68, 9 in 10 at 93. A tank does not leave much to chance
  crash(v, tank) {
    const out = { push: 0.8, blast: true, part: 'chest' }; if (this.dead) return out; if (this.hp !== undefined) { this.lose(tank ? 400 : v * 7, 'chest', out, false, 'Run over'); delete out.stopped; return out; }
    if (rand() < (tank ? 0.95 : 1 / (1 + Math.exp(-(v * 3.6 - 68) / 14.5)))) { this.dead = true; this.cause = 'Run over'; out.dead = true; return out; }
    this.fallen = Math.max(this.fallen, rand(4, 9)); this.daze = Math.max(this.daze, 5); this.pain = Math.min(1, this.pain + v / 14); if (v > 7) { const s = rand() < 0.5 ? 'left' : 'right', L = this.limb('shin', s); L.broken = 'shin'; L.splint = false; this.add({ part: 'shin', side: s, bleed: 2, start: 2 }, 0.5, out); } if (v > 9) this.sleep = Math.max(this.sleep, rand(2, 10)); this.check(); return out;
  }
  wound(h, dir, f, E, hole, energy, exp, out, lump) { // lump = a shotgun's pellets still close together
    let part = h.part, bleed = 0, shock = 0; const limb = this.limb(part, h.side);
    const rifle = energy > 900 && this.fast || energy > 2500 || lump, reach = 0.012 + 0.035 * clamp((energy * exp - 350) / 1000, 0, 1) * (rifle ? 1 : 0.35); // a pistol only wrecks what it touches, a rifle round everything within a few centimetres
    let edge = h.edge ?? 0; if (part === 'torso' && edge > 0.5 && this.level(h, f) > 0.8) { // the collar: only a path past the side of it is a skim
      if (cord(h, dir, f) < reach && energy > 60) { this.dead = true; this.cause = 'Shot in the throat'; out.dead = true; out.part = 'neck'; return; }
      edge = Math.min(edge, Math.abs(c.crossVectors(dir, UP).normalize().dot(d.subVectors(f.neck, h.from))) / (h.gap / h.edge));
    }
    const skim = () => { out.graze = true; out.push *= 0.15; }; let deep = true;
    if (part === 'ear') { bleed = 1.2; shock = 0.04; this.daze = Math.max(this.daze, 1.2); out.ring = true; skim(); }
    else if (part === 'head') { // it only kills if the path goes through the brain or its stem. Bigger bullets damage more around their path
      const C = f.head, up = f.up ?? UP, more = 1 + Math.min(E * 0.12, 0.6), skull = miss(h, dir, C, f, SKULL);
      if (skull > 1) { this.daze = Math.max(this.daze, 3); out.part = 'helmet'; skim(); return; } // through the helmet but past the head
      else if (miss(h, dir, c.copy(C).addScaledVector(up, 0.035).addScaledVector(f.look, -0.012), f, BRAIN) < more || cord(h, dir, f) < reach || rifle && skull < 0.8 && rand() < 0.6) { this.dead = true; this.cause = out.through === 'helmet' ? 'The bullet went through your helmet' : this.helmet ? 'Shot in the face or head where the helmet does not cover' : 'Shot in the head'; out.dead = true; out.part = 'head'; return; }
      else {
        const o = d.copy(h.from).addScaledVector(dir, e.subVectors(C, h.from).dot(dir)).sub(C), y = o.dot(up), z = o.dot(f.look); out.ring = true;
        if (y < -0.03) { part = 'jaw'; bleed = 2 + 4 * E * hole; shock = 0.45 + 0.6 * E; this.daze = Math.max(this.daze, 8); }
        else if (z > 0.05) { part = 'face'; bleed = 1.5 + 3 * E * hole; shock = 0.5 + 0.6 * E; this.daze = Math.max(this.daze, 11); }
        else { part = 'scalp'; bleed = 2.5; shock = 0.2 + 0.35 * E; this.daze = Math.max(this.daze, 6); skim(); if (rand() < 0.5 * E) { this.sleep = Math.max(this.sleep, rand(2, 5)); this.fallen = Math.max(this.fallen, rand(5, 12)); } }
        if (part !== 'scalp' && (rifle || rand() < E)) { this.fallen = Math.max(this.fallen, rifle ? rand(60, 120) : rand(5, 15)); if (rifle || rand() < 0.4) this.sleep = Math.max(this.sleep, rifle ? rand(30, 90) : rand(3, 10)); } // nobody keeps fighting with a bullet in the face
      }
    } else if (edge > (part === 'torso' ? 0.86 : 0.84)) { bleed = 0.8 * Math.min(E, 1.6) * hole; shock = 0.05; deep = false; if (limb) limb.hurt = Math.min(1, limb.hurt + 0.06); if (part === 'torso') part = this.level(h, f) > 0.12 ? 'side' : 'pelvis'; skim(); // it only skimmed the skin
    } else if (part === 'torso' && edge > 0.72) { bleed = 2.6 * E * hole; shock = 0.25 * E; deep = false; part = 'side'; if (rifle && rand() < 0.6) this.fallen = Math.max(this.fallen, rand(4, 12)); // through the muscle at the edge, past everything important
    } else if (part === 'neck') {
      if (cord(h, dir, f) < reach && energy > 60) { this.dead = true; this.cause = 'Shot through the neck'; out.dead = true; out.part = 'neck'; return; }
      bleed = rand() < (rifle ? 0.8 : 0.45) ? 45 * hole : 5 * hole; shock = 0.5 * E + 0.2; if (rifle || rand() < E) { this.fallen = Math.max(this.fallen, rifle ? rand(40, 90) : rand(5, 15)); if (rifle) this.sleep = Math.max(this.sleep, rand(5, 40)); }
    } else if (part === 'torso') {
      const span = d.subVectors(f.neck, f.hips), u = e.subVectors(h.point, f.hips).dot(span) / span.lengthSq(), len = span.length();
      const heart = c.copy(f.hips).addScaledVector(span, 1 - 0.17 / len).addScaledVector(f.right, -0.025).addScaledVector(f.fwd, 0.03), mid = e.copy(f.hips).addScaledVector(span, clamp(u, 0.1, 0.95)).addScaledVector(f.fwd, -0.06), wide = reach - 0.012, spine = pass(h, dir, mid);
      // what the path goes through decides, not luck
      if (pass(h, dir, heart) < 0.045 + wide * 0.6) { part = 'heart'; bleed = 170 * hole; shock = rifle ? 0.6 + E : 0.25 + 0.5 * E; // a pistol through the heart leaves some people a few seconds of fight
        if (rifle) { this.dead = true; this.cause = 'Shot in the heart'; out.dead = true; out.part = part; return; } }
      else if (spine < 0.012 + wide * 0.4 && energy > 250) { part = 'spine'; bleed = 6 * E * hole; shock = 2; this.spine = 40; }
      else if (u > 0.05 && spine < 0.03 + wide * 0.5) { part = u > 0.5 ? 'chest' : 'belly'; bleed = 75 * hole; shock = 0.8 * E; out.artery = true; } // the main artery and vein run along the spine
      else if (u > 0.5) { part = 'chest'; bleed = 7 * E * hole * (rifle ? 2.5 : 1); shock = 0.62 * E ** 1.7; }
      else if (u > 0.12) { const liver = u > 0.34; part = 'belly'; bleed = (liver ? 9 : 5) * E * hole * (rifle ? 2 : 1); shock = 0.55 * E ** 1.6; }
      else { part = 'pelvis'; bleed = 7 * E * hole; shock = 0.6 * E; if (energy > 300 && rand() < (energy > 1200 ? 0.75 : 0.35)) { this.hip = true; out.broke = 'pelvis'; } }
      if (this.spine || out.broke) this.forced = false;
      const force = energy * exp * (part === 'chest' ? 1 : 0.65);
      if (energy > 4500 && rand() < (part === 'chest' ? 0.7 : 0.25)) { this.dead = true; this.cause = `Shot in the ${NAMES[part]}`; out.dead = true; out.part = part; return; } // the biggest rifles tear everything around the path
      if ((part === 'heart' || out.artery) && rand() < 0.5) this.fallen = 60; else if (rand() < Math.min(rifle ? 0.85 : 0.5, (force - 150) / 1000)) { this.fallen = Math.max(this.fallen, rifle ? rand(40, 120) : rand(20, 90)); // in real shootings about 4 in 10 drop at once from a pistol to the body, about 8 in 10 from a rifle or shotgun
        if (rifle && rand() < 0.5) this.sleep = Math.max(this.sleep, rand(8, 30)); }
    } else {
      const artery = h.gap > 0.012 && h.gap < 0.04 && rand() < 0.4, base = { thigh: [24, 2.6, 0.36], shin: [7, 1.6, 0.32], upperArm: [11, 1.9, 0.25], foreArm: [4, 1.2, 0.2] }[part];
      bleed = (artery ? base[0] : base[1] * E) * hole; shock = base[2] * E; limb.hurt = Math.min(1, limb.hurt + 0.35 + 0.45 * E);
      if (energy > 4000) { bleed = base[0] * 2; shock += 1; this.sleep = Math.max(this.sleep, rand(4, 12)); } // the limb is destroyed
      if (h.gap < 0.02 + Math.min(E, 4) * 0.012 && !limb.broken && rand() < (energy - 90) / { thigh: 900, shin: 500, upperArm: 500, foreArm: 350 }[part]) { limb.broken = part; limb.splint = false; shock += 0.35; out.broke = part; if (LEG.includes(part)) this.forced = false; }
      if (LEG.includes(part) && rand() < (out.broke ? 1 : (energy - 300) / 3000)) this.fallen = Math.max(this.fallen, rand(2, 4) + E * 1.5); // a broken leg folds. Through the muscle, most people stay on their feet
      out.artery = artery;
    }
    if (!deep && part !== 'neck' && !limb) h = { ...h, side: '' };
    const w = { part, side: h.side, bleed, start: bleed, inside: deep && ['heart', 'chest', 'belly', 'pelvis', 'spine'].includes(part), shell: h.shell }; if (part === 'chest' || part === 'heart') { w.open = true; w.leak = clamp(0.5 + 0.5 * E * hole, 0.5, 2.5); }
    this.add(w, shock, out);
  }
  add(w, shock, out) {
    const part = w.part, one = w.shell && this.wounds.find(x => x.shell === w.shell && x.part === part && x.side === w.side); if (one) { one.bleed += w.bleed; one.start += w.start; if (w.leak) one.leak = Math.min(2.5, one.leak + w.leak); w = one; } else this.wounds.push(w); // pellets side by side make one wound
    out.part = part; out.wound = w; out.shock = shock;
    this.pain = Math.min(1, this.pain + 0.25 + shock * 0.35); this.shock += shock * rand(0.6, 1.5);
    this.check();
  }
  check() { if (this.shock > this.grit && this.fallen <= 0) { this.fallen = rand(6, 12) * Math.min(3, this.shock / this.grit); this.shock = Math.min(this.shock, this.grit * 1.6); } if (this.shock > this.grit * 1.5) this.sleep = Math.max(this.sleep, 1.5); }

  // ---------- Time passing. pace = how fast this body is moving, in metres a second ----------
  update(dt, moving = 0) {
    if (this.dead) return;
    if (this.hp !== undefined) { // nothing bleeds or breaks
      this.calm += dt; if (RULES.heal && this.calm > 5) this.hp = Math.min(100, this.hp + dt * 18); this.fallen = Math.max(0, this.fallen - dt); this.daze = Math.max(0, this.daze - dt); this.sleep = Math.max(0, this.sleep - dt); this.shock = this.pain = 0;
      if (this.air < 1) { this.hp -= (1 - this.air) * 90; this.air = 1; this.calm = 0; if (this.hp <= 0) { this.hp = 0; this.dead = true; this.cause = 'Choked by the gas'; } }
      return this.breathe(dt, moving);
    }
    const effort = clamp(moving / Math.max(this.top, 1), 0, 1);
    const pressure = this.blood / FULL; let flow = 0;
    const cut = this.wounds.some(w => w.part === 'neck' && w.bleed > 30 && !(w.pressed > 0)); this.starved = clamp((this.starved ?? 0) + (cut ? dt : -dt), 0, 99); // a cut neck artery starves the brain in seconds unless you press on it
    for (const w of this.wounds) { w.pressed = (w.pressed ?? 0) - dt; if (!w.treated && w.bleed < 4.5) w.bleed *= Math.exp(-dt / 120); flow += w.bleed * (w.pressed > 0 ? 0.35 : 1); if (w.open) this.air -= dt / 240 * w.leak; } // small wounds clot by themselves
    this.flow = flow * pressure * (1 + effort * 0.4); this.blood -= this.flow * dt;
    if (!this.wounds.some(w => w.open)) this.air = Math.min(this.wounds.some(w => w.part === 'chest') ? 0.75 : 1, this.air + dt / 60);
    this.pain = Math.max(Math.min(0.6, this.wounds.length * 0.12 + (this.broken ? 0.2 : 0)) * (this.numb > 0 ? 0.2 : 1), this.pain - dt * (this.numb > 0 ? 0.3 : 0.03)); this.numb = Math.max(0, (this.numb ?? 0) - dt);
    this.shock = Math.max(0, this.shock - dt * 0.12); this.fallen = Math.max(0, this.fallen - dt); this.daze = Math.max(0, this.daze - dt); this.sleep = Math.max(0, this.sleep - dt);
    if (this.tough) { this.fallen = Math.min(this.fallen, 15); this.sleep = Math.min(this.sleep, 8); if (this.spine) this.spine = Math.max(0, this.spine - dt); } // you always get another chance to stand
    this.breathe(dt, moving);
    if (this.loss > 0.5 || this.air < 0.2) { this.dead = true; this.cause = this.loss > 0.5 ? 'Bled to death' : 'Lung collapsed'; }
  }
  breathe(dt, moving) { // weight, blood loss and a hurt lung make you tire faster
    if (!RULES.tired) this.energy = 1; const over = moving - this.steady; this.energy = clamp(this.energy - over * dt * (over > 0 ? 1 : 0.55) / FIT.reserve, 0, 1);
    const beat = FIT.rest + (FIT.max - FIT.rest) * clamp(moving / Math.max(this.steady, 0.5) * 0.62 + (1 - this.energy) * 0.45 + this.loss * 1.6 + this.pain * 0.25, 0, 1);
    this.pulse += (beat - this.pulse) * (1 - Math.exp(-dt / (beat > this.pulse ? 9 : 28)));
  }
  get loss() { return 1 - this.blood / FULL; }
  get weak() { return clamp((this.loss - 0.12) / 0.28, 0, 1); } // 0 fine, 1 about to pass out
  get out() { return this.dead || this.sleep > 0 || this.gone; }
  get gone() { return this.dead || this.loss > 0.4 || this.air < 0.35 || this.starved > 14; } // will not wake up without help
  get broken() { return this.limbs.leftLeg.broken || this.limbs.rightLeg.broken || this.limbs.leftArm.broken || this.limbs.rightArm.broken; }
  get noLegs() { const { leftLeg: l, rightLeg: r } = this.limbs; return !this.forced && (this.spine > 0 || this.hip && !this.bound || l.broken && !l.splint || r.broken && !r.splint); }
  get down() { return this.out || this.fallen > 0 || this.noLegs || !this.tough && this.loss > 0.3; } // with a third of the blood gone nobody can stand
  get lungs() { return clamp(this.air * (1 - this.weak * 0.7), 0.1, 1); }
  get load() { return RULES.tired ? this.kg : 10; }
  get steady() { return FIT.steady * this.fit * pace(this.load) ** 1.2 * this.lungs; } // pace this body can keep up right now
  get top() { const v = FIT.top * this.fit * this.speed, low = Math.min(this.steady * 0.9, v); return low + (v - low) * Math.min(1, this.energy * 3); }
  get speed() { // share of full speed
    const { leftLeg: l, rightLeg: r } = this.limbs, leg = x => x.broken ? 0.3 : 1 - 0.55 * x.hurt * (this.numb > 0 ? 0.6 : 1);
    return (this.tough ? RULES.pace : 1) * pace(this.load) * (this.down ? this.spine ? 0.25 : 0.45 : Math.min(leg(l), leg(r), this.hip ? this.bound ? 0.5 : 0.3 : 1) * (l.hurt && r.hurt ? 0.75 : 1)) * (1 - 0.55 * this.weak) * (1 - 0.2 * this.pain);
  }
  get limp() { // how much you favour one leg: 0 not at all, 1 can hardly step on it. Below 0 it is the left one that hurts
    const bad = l => (l.broken ? l.splint ? 0.65 : 1 : 0.8 * Math.min(1, l.hurt)) * (this.numb > 0 ? 0.6 : 1), l = bad(this.limbs.leftLeg), r = bad(this.limbs.rightLeg), k = this.hip ? 0.8 : Math.max(l, r); return k < 0.1 ? 0 : l > r ? -k : k;
  }
  get canSprint() { return !this.down && !this.hip && this.energy > 0.05 && this.limbs.leftLeg.hurt < 0.3 && this.limbs.rightLeg.hurt < 0.3 && this.weak < 0.6; }
  get shake() { return 0.35 * this.pain + 0.8 * this.weak + 0.35 * clamp((this.pulse - 110) / 78, 0, 1) + Math.min(0.6, this.daze * 0.15); } // how much your aim wanders
  arm(side) { const l = this.limbs[side + 'Arm']; return l.broken ? l.splint ? 0.9 : 1.6 : l.hurt * 0.7; }

  // ---------- First aid ----------
  jobs() { // everything that could be treated now, worst first
    if (this.hp !== undefined) return RULES.heal || this.hp > 99 ? [] : ['bandage', 'gauze'].filter(k => this.supplies[k] > 0).map(k => ({ item: k, w: null, rank: 0, key: k, part: 'thigh', side: 'right' }));
    const list = [], have = k => this.supplies[k] > 0, add = (item, w, rank, key) => { if (have(item)) list.push({ item, w, rank, key: item + key, part: w?.part, side: w?.side }); };
    for (const w of this.wounds) {
      const i = this.wounds.indexOf(w); if (w.part === 'heart') { continue; }
      if (w.open) { add('seal', w, 14 + w.bleed, i); continue; }
      const limb = this.limb(w.part, w.side); if (w.bleed < 0.35 || w.packed || limb?.tied) continue;
      const order = limb ? w.bleed > 3 ? ['tourniquet', 'gauze', 'bandage'] : ['bandage', 'gauze', 'tourniquet'] : w.inside || w.bleed > 6 ? ['gauze', 'bandage'] : ['bandage', 'gauze'];
      order.filter(k => have(k) && !(k === 'bandage' && w.wrapped)).forEach((k, n) => add(k, w, w.bleed - n * 100, i));
    }
    for (const k in this.limbs) { const l = this.limbs[k]; if (l.broken && !l.splint) add('splint', { part: l.broken, side: k.startsWith('left') ? 'left' : 'right' }, -10, k); }
    if (this.hip && !this.bound) add('splint', { part: 'pelvis', side: '' }, -5, 'hip');
    if (this.pain > 0.3 && !(this.numb > 0)) add('pain', null, -20, '');
    return list.sort((x, y) => y.rank - x.rank);
  }
  work(job, dt) { // returns true when finished. Stopping keeps the progress
    const t = this.progress[job.key] = (this.progress[job.key] ?? 0) + dt * (this.hp !== undefined ? 6 : 1 - 0.4 * this.weak);
    if (job.w && (job.item === 'gauze' || job.item === 'bandage')) job.w.pressed = 0.3; // your hands press on the wound while you work
    if (t < ITEMS[job.item].sec) return false;
    delete this.progress[job.key]; this.supplies[job.item]--;
    if (this.hp !== undefined) { this.hp = Math.min(100, this.hp + 50); return true; }
    const w = job.w, limb = w && this.limb(w.part, w.side);
    if (job.item === 'tourniquet') { limb.tied = true; for (const x of this.wounds) if (this.limb(x.part, x.side) === limb) { x.bleed = 0; x.treated = true; } }
    if (job.item === 'gauze') { w.bleed *= w.inside ? 0.35 : 0.08; w.packed = w.treated = true; }
    if (job.item === 'bandage') { w.bleed *= w.inside ? 0.6 : 0.3; w.wrapped = true; if (w.bleed < 1) w.treated = true; }
    if (job.item === 'seal') { w.bleed *= 0.45; w.open = false; w.treated = w.packed = true; }
    if (job.item === 'splint') { if (limb) limb.splint = true; else this.bound = true; }
    if (job.item === 'pain') this.numb = 180;
    return true;
  }
  done(job) { return (this.progress[job.key] ?? 0) / ITEMS[job.item].sec; }
}
