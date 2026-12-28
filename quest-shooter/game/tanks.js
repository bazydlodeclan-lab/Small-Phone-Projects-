// Tank Battle: enemy tanks hunting you across the desert, and the crew that thinks for each of them
import * as THREE from 'three';
import { pick, rand } from './core.js';
import { CAL, LEVELS, RULES } from './data.js';
import { park } from './rides.js';
import { NAV } from './wide.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), c = V(), clampTo = (x, m) => Math.max(-m, Math.min(m, x)), spin = x => Math.atan2(Math.sin(x), Math.cos(x));
const SEE = 520, OUT = NAV - 70; // how far they can make you out, and how far from the middle they drive

export class Crew {
  constructor(game) { this.game = game; this.friend = false; this.goal = null; this.check = rand(0.5); this.knows = 0; this.seen = 0; this.last = V(); this.stuck = 0; this.back = 0; this.side = 1; this.shots = 0; this.turn = true; this.off = V(); this.wide = 0.0008; }
  get start() { return this.last; }
  target() { const p = this.game.player, r = p.ride; return r && r.K.file ? r.at(0, r.K.cannon ? 1.35 : 0.8, 0, c) : c.copy(p.feet).setY(p.feet.y + 0.7); }
  struck(r) { this.knows = 40; this.seen = Math.max(this.seen, 1); this.last.copy(this.game.player.feet); if (rand() < 0.5) this.goal = null; }
  dead() { this.game.stats.kills++; }
  look(r) { // can the commander see you?
    const g = this.game, p = g.player, from = r.part.turret.getWorldPosition(b); from.y += 1.3; const far = from.distanceTo(p.head), big = p.ride?.K.cannon ? 1 : p.ride ? 0.7 : 0.35, loud = p.ride && p.ride.loaded > p.ride.K.load - 1.5;
    if (g.stats.time < 22 && !loud && !this.seen) return false; // you get a moment to climb in
    r.solids.forEach(s => { s.off = true; }); p.ride?.solids.forEach(s => { s.off = true; }); const open = far < 900 && g.world.clear(from, a.copy(p.head).setY(p.head.y + 0.2)); r.solids.forEach(s => { s.off = false; }); p.ride?.solids.forEach(s => { s.off = false; });
    if (open && (far < SEE * big || loud)) { this.knows = 25; this.seen += 0.3; this.last.copy(p.feet); return true; } if (loud && far < 600) { this.knows = Math.max(this.knows, 20); this.last.copy(p.feet); } this.seen = Math.max(0, this.seen - 0.1); return false;
  }
  aim(first) { const s = 0.018 * (LEVELS.wide[RULES.level] ?? 1) * (first ? 1 : Math.max(0.3, 0.7 ** this.shots)); this.off.set(rand(-s, s), rand(-s, s) * 0.45, rand(-s, s)); }
  update(r, dt) {
    const g = this.game, p = g.player, slow = LEVELS.slow[RULES.level] ?? 1; if (p.dead || g.over) { r.drive = [0, 0]; return; } this.knows = Math.max(0, this.knows - dt);
    if ((this.check -= dt) < 0) { this.check = 0.3; const was = this.open; this.open = this.look(r); if (this.open && !was) this.aim(true); this.steer(r); }
    const T = this.target(), from = r.part.gun.getWorldPosition(b), far = from.distanceTo(T);
    if (this.knows > 0) { // the gun stays on where you are, or where you were
      if (!this.open) r.aimAt(a.copy(this.last).setY(this.last.y + 1.3)); else { a.copy(T); if (p.ride) a.addScaledVector(p.ride.vel ?? p.ride.forward, (p.ride.vel ? 1 : p.ride.v) * far / CAL[r.K.cannon].v * (RULES.level > 1 ? 1 : 0.6)); r.aimAt(a.addScaledVector(this.off, far)); }
      if (this.open && this.turn && !(p.ride?.K.air && p.ride.v > 8) && this.seen > 2.4 * slow && r.onTarget && r.loaded <= 0) { this.wait = (this.wait ?? rand(0.4, 1.3) * slow) - dt; if (this.wait < 0) { this.wait = null; if (p.ride?.K.cannon || p.ride || far < 260 || rand() < 0.5) { r.cannon(this); this.shots++; } else r.loaded = 2; this.aim(); } }
      if (this.open && r.onTarget && far < (p.ride?.K.air ? 420 : 280) && !p.ride?.K.cannon) { this.burst = (this.burst ?? 0) - dt; if (this.burst > 0) r.rake(this); else if (this.burst < -rand(0.8, 2) * slow) this.burst = rand(0.4, 1.1); }
    } else r.aimAt(a.copy(r.pos).addScaledVector(r.forward, 200).setY(r.pos.y + 3));
    const hold = this.open && this.turn && r.loaded < 2.6 && this.knows > 0; r.drive = hold ? [0, 0] : this.back > 0 ? [-0.9, this.side * 0.8] : this.way ?? [0, 0]; this.back -= dt; // stops to shoot, moves while loading
    this.stuck = !hold && this.back <= 0 && Math.abs(r.v) < 0.5 ? this.stuck + dt : 0; if (this.stuck > 2.5) { this.stuck = 0; this.back = 2; this.side = pick([-1, 1]); this.goal = null; }
  }
  free(r, turn, far) { // could it drive that way?
    const w = this.game.world, t = r.yaw + turn; let y = r.pos.y; r.solids.forEach(s => { s.off = true; }); let ok = true;
    for (let d = 6; d <= far && ok; d += 5) { const x = r.pos.x - Math.sin(t) * d, z = r.pos.z - Math.cos(t) * d, h = w.map.height(x, z); if (Math.abs(h - y) > 2.6 || Math.abs(x) > OUT + 40 || Math.abs(z) > OUT + 40) ok = false; else if (w.push(a.set(x, h, z), 2.2, 2.1)) ok = false; y = h; } r.solids.forEach(s => { s.off = false; }); return ok;
  }
  steer(r) {
    const w = this.game.world, p = this.game.player; if (this.goal && Math.hypot(this.goal.x - r.pos.x, this.goal.z - r.pos.z) < 14) this.goal = null;
    if (!this.goal) for (let i = 0; i < 20; i++) { // towards you when it knows about you, but around to the side, otherwise a place to look
      const t = rand(6.283), d = this.knows > 0 ? rand(110, 240) : this.game.rides.filter(r => r.pilot && !r.wreck).length < 2 ? rand(40, 170) : rand(180, 420), m = this.knows > 0 ? this.last : p.feet, x = clampTo(m.x + Math.sin(t) * d, OUT), z = clampTo(m.z + Math.cos(t) * d, OUT); if (Math.abs(x) < 66 && Math.abs(z) < 60) continue; if (Math.abs(w.map.height(x + 3, z) - w.map.height(x - 3, z)) > 2.2) continue; this.goal = V(x, 0, z); break;
    }
    if (!this.goal) { this.way = [0, 0]; return; } const to = spin(Math.atan2(r.pos.x - this.goal.x, r.pos.z - this.goal.z) - r.yaw);
    for (const o of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3]) { const t = clampTo(to, 2) + o * (this.side || 1); if (!this.free(r, t, 21)) continue; this.way = [Math.abs(t) > 1 ? 0.25 : 0.8, clampTo(t * 1.6, 1)]; return; } this.way = [-0.6, 0.5]; this.goal = null;
  }
}

export async function tanks(g) { // the mission
  const w = g.world, p = g.player, count = [3, 4, 5, 6][RULES.level] ?? 4, enemies = [], start = p.feet.clone(), H = w.map.height; g.crew(8, 30, ['militia']);
  const mine = await park(g, 'tank', start.x + 5, start.z - 3, 0), spare = await park(g, 'tank', start.x - 9, start.z + 2, 0);
  for (let i = 0; i < count; i++) for (let k = 0; k < 60; k++) { const t = -Math.PI / 2 + (i + 0.5) / count * Math.PI + rand(-0.2, 0.2), d = rand(380, 700), x = Math.sin(t) * d, z = -Math.cos(t) * d; if (Math.hypot(x - start.x, z - start.z) < 230 || Math.abs(H(x + 3, z) - H(x - 3, z)) + Math.abs(H(x, z + 3) - H(x, z - 3)) > 2 || w.push(a.set(x, H(x, z), z), 2.2, 3)) continue; enemies.push(await park(g, 't90', x, z, rand(360), { with: { pilot: new Crew(g) } })); break; }
  const left = () => enemies.filter(r => !r.wreck), most = [1, 2, 3, 4][RULES.level] ?? 2; let mend = 0;
  g.everyFrame = dt => { left().sort((x, y) => y.pilot.open - x.pilot.open || x.pos.distanceTo(p.feet) - y.pos.distanceTo(p.feet)).forEach((r, i) => { r.pilot.turn = i < most; }); // only so many take shots at you at once, the others drive around you
    const r = p.ride; if (r?.K.cannon && Math.abs(r.v) < 0.3 && r.hp < 100 && Math.hypot(r.pos.x - start.x, r.pos.z - start.z) < 16) { r.hp = Math.min(100, r.hp + dt * 7); if ((mend -= dt) < 0) { mend = 3; g.ui.say('Repairing', `${Math.round(r.hp)}%`, 2.5); } } if (!left().length) g.won(); };
  g.objective = () => { const l = left(); if (!p.ride && !g.over && !mine.wreck && p.feet.distanceTo(mine.pos) < 40) return `Get in a tank. ${l.length} enemy tanks`; if (!l.length) return 'Clear'; const n = l.reduce((x, y) => x.pos.distanceTo(p.feet) < y.pos.distanceTo(p.feet) ? x : y); return `${l.length} tank${l.length > 1 ? 's' : ''}. ${Math.round(n.pos.distanceTo(p.feet))} m ${g.bearing(n.pos)}${p.ride?.K.cannon ? `. Yours ${Math.max(0, Math.round(p.ride.hp))}%` : ''}`; };
}

export async function dummies(g, list) { // empty vehicles to shoot at, a new one comes a while after you wreck it. Returns what to do every frame
  const back = [], put = async ([kind, x, z]) => { back.push({ r: await park(g, kind, x, z, rand(360)), at: [kind, x, z], t: 0 }); }; for (const h of list) await put(h);
  return dt => { for (const h of [...back]) if (h.r.wreck && (h.t += dt) > 20 && g.player.feet.distanceTo(h.r.pos) > 30) { back.splice(back.indexOf(h), 1); h.r.part.turret?.removeFromParent(); h.r.remove(); g.rides = g.rides.filter(r => r !== h.r); put(h.at); } };
}

export async function drive(g) { // Test Drive: one of everything, empty tanks to shoot at, nobody shoots back
  const s = g.player.feet, rows = [['jeep', -13], ['gunjeep', -8], ['bike', -4], ['tank', 6], ['post', 12]], hulks = [[70, 60], [-80, 90], [-120, -40], [130, -60], [20, -150], [420, -300], [-420, 200], [300, 520]];
  for (const [kind, x] of rows) await park(g, kind, s.x + x, s.z - 8, 0);
  g.everyFrame = await dummies(g, hulks.map(h => ['t90', ...h]));
  g.objective = () => g.player.ride ? g.player.ride.K.cannon ? 'Empty tanks to shoot at, all around' : `${Math.round(Math.abs(g.player.ride.v) * 2.237)} mph` : 'Pick something to drive';
}
