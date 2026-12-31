// Versus: rounds of 1v1, 2v2 and 3v3, and Team Deathmatch. Everyone except you is a bot
import * as THREE from 'three';
import { play, pick, rand, shuffle } from './core.js';
import { VERSUS, SKILL, MODES } from './data.js';
import { bands } from './mates.js';

const V = () => new THREE.Vector3(), a = V(), b = V(); export const RED = new THREE.MeshStandardMaterial({ color: 0xc2201a, roughness: 0.7, side: THREE.DoubleSide, emissive: 0x7a0d08, emissiveIntensity: 0.6 });
const time = t => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;

export class Match {
  constructor(game, { mode, kills, rounds } = VERSUS) {
    this.game = game; this.tdm = mode === 'tdm'; this.size = MODES[mode][1]; this.goal = this.tdm ? kills : rounds; this.us = this.them = this.round = 0; this.wait = 0; this.late = []; this.huge = !!game.world.map.wide;
    const w = game.world, [hx, hz] = w.map.heart ?? [0, 0]; this.cells = shuffle([...w.free]).filter(k => { const p = w.spot(k, a); return Math.hypot(p.x - hx, p.z - hz) < (this.huge ? 420 : 48); });
    this.next();
  }
  get blue() { const p = this.game.player; return [...p.dead ? [] : [p], ...this.game.squad.mates]; }
  get red() { return this.game.squad.alive; }
  // ---------- Where everyone starts ----------
  ends() { // two places far apart that can't see each other
    const w = this.game.world; if (w.map.ends) { const e = w.map.ends.map(([x, z]) => w.spot(w.cell(a.set(x, w.map.height(x, z), z)), V())); return this.round % 2 ? e : e.reverse(); }
    let best = null, top = -1; for (let i = 0; i < 160; i++) { const x = w.spot(pick(this.cells), V()), y = w.spot(pick(this.cells), V()), d = x.distanceTo(y), s = (this.huge ? 60 - Math.abs(d - 320) / 4 : d > 60 ? 60 : d) + (w.clear(a.copy(x).setY(x.y + 1.6), b.copy(y).setY(y.y + 1.6)) ? 0 : 40); if (s > top && w.path(x, y).length) { top = s; best = [x, y]; if (s >= 95) break; } } return best;
  }
  around(at, n) { // n free places close together
    const w = this.game.world, out = []; for (const [x, z] of [[0, 0], [0, 2], [0, -2], [2, 1], [-2, -1], [2, -2], [-2, 2], [0, 4], [0, -4], [3, 4], [-3, -4], [4, 0], [-4, 0]]) { if (out.length >= n) break; const k = w.cell(a.set(at.x + x, at.y, at.z + z)); if (k < 0) continue; const p = w.spot(k, V()); if (Math.abs(p.y - at.y) < 1.5 && !out.some(q => q.distanceTo(p) < 1.2)) out.push(p); } while (out.length < n) out.push(at.clone()); return out;
  }
  quiet(mate) { // a place to come back: out of sight of the other side, not next to them, near your own
    const w = this.game.world, foes = mate ? this.red : this.blue, own = mate ? this.blue : this.red; let best = null, top = -1e9;
    for (let i = 0; i < 50; i++) {
      const p = w.spot(pick(this.cells), V()), near = Math.min(60, ...foes.map(f => f.feet.distanceTo(p))), pal = own.length ? Math.min(60, ...own.map(f => f.feet.distanceTo(p))) : 0, seen = foes.some(f => w.clear(a.copy(p).setY(p.y + 1.6), f.head));
      const s = -Math.abs(near - 32) - (near < 14 ? 80 : 0) - (seen ? 60 : 0) - pal * 0.3; if (s > top) { top = s; best = p; }
    }
    return best;
  }
  bot(mate, at, to) {
    const [kind, sharp] = SKILL[VERSUS.skill], x = this.game.squad.add(kind, at, { arms: pick(['scarh', 'ak74m', 'akm', 'mp5', 'mp5', 'r870']), look: mate ? 'swat' : 'fsb', mate, watch: Math.atan2(to.x - at.x, to.z - at.z) });
    Object.assign(x, { rover: true, sharp, state: 'patrol', wait: 0, spare: 9, regroup: 0, number: this.game.squad.mates.length % 3, idle: 0 }); bands(x, mate ? undefined : RED); return x;
  }
  async you(at, to) { // back on your feet with fresh guns
    const g = this.game, p = g.player; this.watching = false; this.back = 0; p.spawnAt({ x: at.x, y: at.y, z: at.z, turn: Math.atan2(at.x - to.x, at.z - to.z) * 180 / Math.PI }); for (const s in g.kit) await g.equip(s); if (g.match === this) p.renew();
  }
  next() { // a new round, or the start of a deathmatch
    const g = this.game, S = g.squad; S.clear(); g.ground.clear(); if (this.round++) g.fx.clear(); const [A, B] = this.ends(), us = this.around(A, this.size), them = this.around(B, this.size);
    this.you(us[0], B); for (const p of us.slice(1)) this.bot(true, p, B); for (const p of them) this.bot(false, p, A);
    this.wait = this.round === 1 ? 5 : 3.5; this.clock = this.tdm ? 600 : 120; this.ended = 0; this.knocked = 0;
  }

  // ---------- Who is out ----------
  killed(x, part) {
    if (x.counted) return; x.counted = true; const g = this.game, mine = !x.mate && !x.by; if (mine) { g.stats.kills++; if (part === 'head') g.stats.heads++; }
    if (!this.tdm) { if (this.ended) return; g.ui.say(x.mate ? 'Teammate down' : mine ? 'You got one' : 'Enemy down', this.left(), 1.6); return; }
    if (x.mate) this.them++; else this.us++; this.late.push([x.mate, rand(3.5, 6)]); if (mine) g.ui.say(`${this.us} : ${this.them}`, '', 1.2);
  }
  fell() { // you died
    const g = this.game; if (this.back || this.ended) return; if (this.tdm) this.them++; this.back = this.tdm ? 4.5 : 1.8; g.ui.say(g.player.cause ?? '', this.tdm ? 'You will be back in a moment' : this.blue.length ? 'Your team fights on' : '', 2.5);
  }
  left() { return `${this.blue.length} against ${this.red.length}`; }
  seek(x) { // where a bot goes when it sees nobody: roughly to the nearest one of the other side
    const w = this.game.world, foes = x.mate ? this.red : this.blue; if (!foes.length) return null; const f = foes.reduce((m, n) => m.feet.distanceTo(x.pos) * (m === x.after ? 0.7 : 1) < n.feet.distanceTo(x.pos) * (n === x.after ? 0.7 : 1) ? m : n); x.after = f;
    const k = w.cell(a.copy(f.feet).add(b.set(rand(-8, 8), 0, rand(-8, 8)))); return k < 0 ? null : w.spot(k, V());
  }

  // ---------- Every frame ----------
  update(dt) {
    const g = this.game, p = g.player, S = g.squad; g.team.hot = 99; if (g.over) return;
    if (this.wait > 0) { const was = Math.ceil(this.wait); this.wait -= dt; const now = Math.ceil(this.wait); if (now !== was && now <= 3) { g.ui.say(now > 0 ? `${now}` : 'Fight', now > 0 ? this.tdm ? `First team to ${this.goal}` : `Round ${this.round}. ${this.us} : ${this.them}` : '', 1); play('beep', { volume: 0.6, rate: now > 0 ? 1 : 1.6 }); } return; }
    for (const x of S.list) if (!x.dead) { x.idle = x.body.out || x.gunFall ? x.idle + dt : 0; if (x.idle > 4) { x.body.dead = true; x.die(null, 'blood'); this.killed(x); } } // passed out or without a gun: out of the match
    this.knocked = !p.dead && p.life.sleep > 0 ? this.knocked + dt : 0; if (this.knocked > 3) { p.dead = true; p.cause = 'Knocked out'; this.fell(); }
    this.clock -= dt; if (this.tdm) this.respawn(dt); else this.rounds(dt);
  }
  respawn(dt) {
    const g = this.game, S = g.squad;
    if (this.us >= this.goal || this.them >= this.goal || this.clock <= 0) return this.end();
    for (const l of [...this.late]) if ((l[1] -= dt) <= 0) { this.late.splice(this.late.indexOf(l), 1); const at = this.quiet(l[0]), f = (l[0] ? this.red : this.blue)[0]; this.bot(l[0], at, f?.feet ?? at.clone().setX(at.x + 1)); break; }
    if (this.back && (this.back -= dt) <= 0) { const at = this.quiet(true); this.you(at, this.red[0]?.pos ?? a.set(0, 0, 0)); }
    const old = S.list.filter(x => x.dead); if (old.length > 6) S.drop(old[0]); // the bodies that lay there longest are taken away
  }
  rounds(dt) {
    const g = this.game, p = g.player, n = this.blue.length, m = this.red.length;
    if (this.back && !this.watching && (this.back -= dt) <= 0) { this.back = 1e9; this.watching = true; const s = g.world.map.stand; if (s && n) { p.spawnAt({ x: s[0], y: g.world.floor(s[0], 30, s[1], 60), z: s[1], turn: s[2] }); p.dead = true; } } // watch the rest from the bank
    if (this.ended) { if ((this.ended -= dt) <= 0) this.us >= this.goal || this.them >= this.goal ? this.end() : this.next(); return; }
    if (n && m && this.clock > 0) return;
    const won = Math.sign(n - m); if (won > 0) this.us++; else if (won < 0) this.them++; this.ended = 3.2; g.ui.say(won > 0 ? 'Round won' : won < 0 ? 'Round lost' : 'Draw', `${this.us} : ${this.them}`, 3);
  }
  end() {
    const g = this.game, d = this.us - this.them; g.stats.versus = `${d > 0 ? 'Victory' : d < 0 ? 'Defeat' : 'Draw'} ${this.us} : ${this.them}`; g.over = d > 0 ? 'won' : 'lost'; g.ui.say(...g.stats.versus.split(/ (.*)/), 3); setTimeout(() => g.match === this && g.ui.show('missions'), 2600);
  }
  text() { return this.tdm ? `${this.us} : ${this.them}, first to ${this.goal}. ${time(this.clock)} left` : `Round ${this.round}. ${this.us} : ${this.them}, first to ${this.goal}. ${this.left()}`; }
}
