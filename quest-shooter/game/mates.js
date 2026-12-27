// Your teammates: they follow you, hold a spot or go where you point, stay quiet until the shooting starts, then fight with you
import * as THREE from 'three';
import { play, rand, clamp } from './core.js';
import { flight } from './fx.js';

const V = () => new THREE.Vector3(), a = V(), b = V();
const SPOTS = [[-1.7, 2], [1.8, 2.4], [0.2, 4.2]]; // where each one walks: left, right, and behind you
export const BAND = new THREE.CylinderGeometry(0.088, 0.08, 0.1, 16, 1, true), BLUE = new THREE.MeshStandardMaterial({ color: 0x1668d8, roughness: 0.7, side: THREE.DoubleSide, emissive: 0x0a3a80, emissiveIntensity: 0.6 });
const CAN = new THREE.CylinderGeometry(0.019, 0.019, 0.17, 12).rotateX(Math.PI / 2), BLACK = new THREE.MeshStandardMaterial({ color: 0x1b1b1c, roughness: 0.55, metalness: 0.4 });

export function bands(x, look = BLUE) { // coloured bands on both arms, so you never mix them up
  for (const side of ['Left', 'Right']) { const o = new THREE.Mesh(BAND, look), up = x.bones[side + 'Arm'], mid = x.bones[side + 'ForeArm']; o.position.copy(mid.position).multiplyScalar(0.45); o.quaternion.setFromUnitVectors(a.set(0, 1, 0), b.copy(mid.position).normalize()); const s = up.getWorldScale(V()).x; o.scale.setScalar(1 / s); up.add(o); }
}
export class Team {
  constructor(game) { this.game = game; this.way = 0; this.was = V(); this.ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.4, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x4aa3ff, transparent: true, opacity: 0.85, depthWrite: false })); this.ring.visible = false; game.scene.add(this.ring); this.aim = V(); this.steady = this.called = this.last = 0; }
  get men() { return this.game.squad.mates.filter(x => !x.friend); } // a real friend is nobody's to command
  bring(count) { // they arrive with you
    const g = this.game, p = g.player; this.order = 'follow'; this.medic = this.patient = null; this.hot = 0; this.held = 0; this.told = 0; this.way = g.world.spawn.turn * Math.PI / 180; this.was.copy(p.feet); this.ring.visible = false; 
    for (let i = 0; i < count; i++) {
      const at = this.place(i, p.feet); if (!at) continue; const x = g.squad.add('swat', at, { arms: 'scarh', mate: true, watch: this.way + Math.PI }); x.number = i; x.state = 'team'; x.frags = 0; x.spare = 8; x.regroup = 0;
      bands(x);
      x.can = new THREE.Mesh(CAN, BLACK); x.canAt = new THREE.Matrix4().makeTranslation(0, 0.168, -0.82); x.can.matrixAutoUpdate = false; g.scene.add(x.can);
    }
  }
  out(p) { const n = this.game.world.map.nav - 2; return Math.abs(p.x) > n || Math.abs(p.z) > n; } // open country outside the walking squares
  place(i, at) { // where this one belongs when you are at that point
    const w = this.game.world, s = Math.sin(this.way), c = Math.cos(this.way), [x, z] = SPOTS[i]; if (!this.out(at)) { const k = this.near(i, at); return k < 0 ? null : w.spot(k, V()); }
    const p = V().set(at.x + x * c + z * s, at.y, at.z - x * s + z * c); p.y = w.floor(p.x, at.y + 4, p.z, 12) ?? at.y; return p;
  }
  lead(x, to) { // the way there. In open country straight ahead, otherwise around things
    const w = this.game.world, here = this.out(x.pos), there = this.out(to); if (here) { const m = w.map.nav - 6, end = there ? to : w.spot(w.cell(a.set(clamp(x.pos.x, -m, m), x.pos.y, clamp(x.pos.z, -m, m))), V()), n = Math.ceil(end.distanceTo(x.pos) / 4); x.path = Array.from({ length: n }, (_, i) => { const p = V().lerpVectors(x.pos, end, (i + 1) / n); p.y = w.floor(p.x, p.y + 12, p.z, 40) ?? p.y; return p; }); return true; }
    return x.go(there ? w.spot(w.cell(to), V()) : to);
  }
  near(i, at) { // a free square for this one, close to its place beside you
    const w = this.game.world, s = Math.sin(this.way), c = Math.cos(this.way), [x, z] = SPOTS[i];
    for (const k of [1, 0.6, 1.5]) { a.set(at.x + (x * c + z * s) * k, at.y, at.z + (-x * s + z * c) * k); const n = w.cell(a); if (n >= 0 && Math.abs(w.spot(n, b).y - at.y) < 1.2) return n; }
    return w.cell(at);
  }
  catchUp() { // you drove off: they are back beside you when you get out
    if (this.order !== 'follow' || !this.game.squad) return; const p = this.game.player; for (const x of this.men) if (!x.dead && !x.body.down && x.pos.distanceTo(p.feet) > 45) { const at = this.place(x.number, p.feet); if (at) { x.pos.copy(at); x.path = []; } }
  }
  say(text, sub) { this.game.ui.say(text, sub, 2); play('switch', { volume: 0.5, rate: 1.4 }); }
  get all() { if (this.game.match && !this.game.match.crew) return []; const v = this.game.vip; return v && !v.dead ? [...this.men, v] : this.men; } // your team and the person you are walking out
  tap() { if (!this.all.length) return; const who = this.men.length ? 'Team' : 'Witness'; if (this.order === 'follow') { this.order = 'hold'; for (const x of this.all) x.stay = x.pos.clone(); this.say(`${who}: hold here`); } else { this.order = 'follow'; this.say(`${who}: with me`); } }
  point(from, dir) { // show where they would go
    const h = this.game.world.hit(from, dir, 120); this.ring.visible = false; if (!h) return; a.copy(h.point).addScaledVector(dir, -0.3); if (this.out(a)) this.ring.position.copy(h.point); else { const n = this.game.world.cell(a); if (n < 0) return; this.game.world.spot(n, this.ring.position); } this.ring.position.y += 0.04; this.ring.visible = true; this.ring.scale.setScalar(Math.max(1, from.distanceTo(this.ring.position) * 0.08));
  }
  send() { // everyone to the ring, a few steps apart
    if (!this.ring.visible) return; this.ring.visible = false; this.order = 'go'; for (const x of this.all) x.stay = x.vip ? this.ring.position.clone() : this.place(x.number, this.ring.position) ?? x.pos.clone(); this.say(`${this.men.length ? 'Team' : 'Witness'}: move there`);
  }
  button(down, dt, from, dir) { // short press: hold or follow. Long press: point, let go to send
    if (!this.all.length) return; if (down) { if ((this.held += dt) > 0.35) this.point(from, dir); } else { if (this.held > 0.35) this.send(); else if (this.held > 0) this.tap(); this.held = 0; }
  }
  update(dt) {
    const p = this.game.player; this.hot = Math.max(0, this.hot - dt); a.subVectors(p.feet, this.was).setY(0); if (a.length() > 0.6) { const t = Math.atan2(-a.x, -a.z) - this.way; this.way += Math.atan2(Math.sin(t), Math.cos(t)) * 0.5; this.was.copy(p.feet); }
    if (this.game.squad.list.some(x => !x.mate && !x.dead && x.state === 'combat' && x.unseen < 6)) this.hot = Math.max(this.hot, 6);
    this.care(dt); this.escort(dt); this.spot(dt); for (const x of this.men) if (x.can) { x.can.visible = !x.gunFall; x.can.matrix.copy(x.gunMatrix).multiply(x.canAt); x.can.matrixWorldNeedsUpdate = true; }
    if (this.game.goggles.on && (this.blink = (this.blink ?? 0) - dt) < 0) { this.blink = 1; for (const x of this.men) if (!x.dead) this.game.fx.glow.add(x.head.clone().setY(x.head.y + 0.22), { life: 0.12, size: 0.35, color: [3, 3, 3] }); } // infrared strobe on the helmet: only your goggles show it
  }
  spot(dt) { // you are aiming through a scope: one of them reads the distance and the wind for you
    const p = this.game.player, gun = p.scoping, g = this.game; if (!gun || !gun.lens || !this.men.some(x => !x.dead && !x.body.down && x.pos.distanceTo(p.feet) < 12)) { this.steady = 0; return; }
    a.set(0, 0, -1).transformDirection(gun.group.matrixWorld); if (a.dot(this.aim) < 0.99998) this.steady = 0; this.aim.lerp(a, 0.2).normalize(); if ((this.steady += dt) < 0.9 || this.called > g.time) return;
    const far = g.trace(gun.lens.getWorldPosition(b), a, 2000); if (!far || far < 150 || Math.abs(far - this.last) < 12 && this.called > g.time - 8) return; this.last = far; this.called = g.time + 5;
    const marks = flight(gun.round, far, g.wind.across(a)).drift / far * 1000, set = Math.max(100, Math.round(far / 100) * 100); g.ui.say(`${Math.round(far)} m. ${Math.abs(marks) < 0.15 ? 'No wind' : `Aim ${Math.abs(marks).toFixed(1)} marks ${marks > 0 ? 'left' : 'right'}`}`, Math.abs(gun.zero - far) > 50 ? `Set your scope to ${set} m` : '', 4);
  }
  spotted(x, foe) { // one of them sees a guard who has not seen you
    if (foe.called || this.told > this.game.time) return; foe.called = true; this.told = this.game.time + 7; this.game.ui.say(`Contact, ${Math.round(foe.pos.distanceTo(this.game.player.feet))} m ${this.game.bearing(foe.pos)}`, '', 2.2);
  }
  // someone is bleeding or down: the closest one who can comes over and treats the worst wound, with your own kit first
  care(dt) {
    if ((this.triage = (this.triage ?? 0) - dt) > 0) return; this.triage = 0.5; const p = this.game.player, need = B => (B.flow > 0.8 ? B.flow : 0) + (B.down ? 5 : 0) + (B.wounds.some(w => w.open) ? 4 : 0);
    const hurt = [{ body: p.life, feet: p.feet, you: true, out: p.dead }, ...this.all.map(x => ({ body: x.body, feet: x.pos, x, out: x.dead }))].filter(h => !h.out && need(h.body) > 0 && (h.body.jobs().length || this.men.some(x => x !== h.x && this.lend(x.body, h.body, true)))).sort((m, n) => need(n.body) * (n.you ? 1.5 : 1) - need(m.body) * (m.you ? 1.5 : 1))[0];
    const medic = hurt && this.men.filter(x => x !== hurt.x && !x.body.down && x.body.arm('right') <= 1 && x.body.flow < 1.5 && (x.state === 'team' || x.unseen > 2)).sort((m, n) => m.pos.distanceTo(hurt.feet) - n.pos.distanceTo(hurt.feet) - (m === this.medic ? 2 : 0) + (n === this.medic ? 2 : 0))[0];
    if (medic && hurt.you && this.medic !== medic) this.say('Hold still, I got you'); this.medic = medic ?? null; this.patient = medic ? hurt : null;
  }
  lend(from, to, ask) { // give what they ran out of. True when it helps
    for (const k in from.supplies) if (from.supplies[k] > 0 && !(to.supplies[k] > 0)) { to.supplies[k] = 1; const help = to.jobs().some(j => j.item === k); if (ask || !help) to.supplies[k] = 0; else from.supplies[k]--; if (help) return true; }
    return false;
  }
  treat(x, dt, run) {
    const { body, feet } = this.patient, far = Math.hypot(feet.x - x.pos.x, feet.z - x.pos.z);
    if (far > (x.path?.length ? 1.05 : 1.5)) { if ((x.regroup -= dt) < 0) { x.regroup = 0.5; this.lead(x, feet); } if (x.path?.length || far > 2.4) return { want: x.path?.length ? Math.min(run, far > 4 ? 5 : 2.6) : 0, face: null, aim: 0 }; }
    x.path = []; x.crouchTo = 1; const job = body.jobs()[0]; if (!job) this.lend(x.body, body); else if (body.work(job, dt)) play('velcro', { at: feet, volume: 0.7, far: 2 });
    return { want: 0, face: Math.atan2(feet.x - x.pos.x, feet.z - x.pos.z), aim: 0 };
  }
  // the person you are walking out: stays right behind you, ducks when it gets loud, and uses your dressings when hurt
  escort(dt) {
    const x = this.game.vip, g = this.game, p = g.player; if (!x || x.dead) return; const follow = this.order === 'follow' || !x.stay, R = g.match?.rival, one = R && !R.dead && (p.dead || R.pos.distanceTo(x.pos) < p.feet.distanceTo(x.pos) - 2) ? R.pos : p.feet, to = follow ? one : x.stay, gap = Math.hypot(to.x - x.pos.x, to.z - x.pos.z), level = Math.abs(to.y - x.pos.y) < 1.2;
    if (x.body.down) x.path = []; else if (follow ? level && gap < 1.8 : gap < 0.6) { x.path = []; x.goal = null; }
    else if ((x.regroup = (x.regroup ?? 0) - dt) < 0 && (gap > (follow ? 2.6 : 0.6) || !level) && !(x.path?.length && x.goal?.distanceTo(to) < 1.2) && x.go(to)) { x.regroup = 0.35; x.goal = to.clone(); }
    x.hurry = gap > 7 ? 5.2 : gap > 4 || p.speed > 2.4 ? 3.6 : clamp(p.speed * 1.1, 1.5, 2.6); x.crouchTo = p.head.y - p.feet.y < 1.25 || this.hot > 9 && !x.path?.length ? 1 : 0;
    if (gap < 1.7 && level && follow && p.speed < 0.6 && x.body.flow > 0.4) { const job = x.body.jobs()[0]; if (!job) this.lend(p.life, x.body); else { if (!x.mending) g.ui.say('Dressing the witness', 'Stay close', 2); x.mending = true; if (x.body.work(job, dt)) { play('velcro', { at: x.pos, volume: 0.7, far: 2 }); x.mending = false; } } } else x.mending = false;
  }
  // what one of them does while nobody is shooting
  walk(x, dt, run) {
    const p = this.game.player, w = this.game.world, still = this.order !== 'follow' && x.stay; let want = 0, face = null;
    if ((x.regroup -= dt) < 0) {
      x.regroup = rand(0.35, 0.6); const to = still ? x.stay : this.place(x.number, p.feet), far = to ? to.distanceTo(x.pos) : 0;
      if (to && far > (x.path?.length ? 0.8 : still ? 0.7 : x.pos.distanceTo(p.feet) < 0.9 ? 0.3 : 1.8) && !(x.path?.length && x.goal?.distanceTo(to) < 1.2) && this.lead(x, to)) x.goal = to;
    }
    const gap = x.pos.distanceTo(still ? x.stay : p.feet);
    if (x.path?.length) want = Math.min(run, still ? 3.6 : gap > 9 ? 5.4 : gap > 5 || p.speed > 2.4 ? 3.8 : clamp(p.speed * 1.1, 1.3, 2.4));
    else face = this.way + Math.PI + [0.5, -0.5, Math.PI][x.number] + Math.sin(x.age * 0.35 + x.number * 2) * 0.6; // each one watches a different way
    x.crouchTo = p.head.y - p.feet.y < 1.25 ? 1 : 0;
    if (this.hot > 0) { // shooting: get low and turn to where it comes from. They split up when it comes from more than one side
      const near = this.game.squad.threats().filter(e => e.state !== 'guard' && e.state !== 'patrol' && e.pos.distanceTo(x.pos) < 90).sort((m, n) => m.pos.distanceTo(x.pos) - n.pos.distanceTo(x.pos)), e = near[Math.min(x.number, near.length - 1)];
      if (e) { face = Math.atan2(e.pos.x - x.pos.x, e.pos.z - x.pos.z); if (!x.path?.length) x.crouchTo = 1; }
    }
    return { want, face, aim: this.hot > 0 ? 0.6 : 0 };
  }
}
