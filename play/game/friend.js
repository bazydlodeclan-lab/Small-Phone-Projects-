// A match against a friend. Each device moves its own player and decides what happens to its own body. The other one sees you as a soldier who does what you do.
// Who shoots decides whether the bullet touched, who is touched works out the wound. The one who sent the challenge keeps the score and starts the rounds
import * as THREE from 'three';
import { play, rand, clamp } from './core.js';
import { CAL, GUNS, GEAR, WEAR, BOMBS } from './data.js';
import { Body } from './body.js';
import { Enemy, LIGHTGUNS } from './enemies.js';
import { Match, RED } from './versus.js';
import { bands } from './mates.js';

const V = () => new THREE.Vector3(), a = V(), b = V(), q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), KEY = new Map(Object.entries(CAL).map(([k, c]) => [c, k]));
export const round = x => Math.round(x * 1000) / 1000, flat = (...v) => v.flatMap(p => [p.x, p.y, p.z]).map(round), good = m => m.every(x => typeof x === 'number' && Math.abs(x) < 5000);
export const PARTS = ['head', 'ear', 'neck', 'torso', 'thigh', 'shin', 'upperArm', 'foreArm'];
const SHOWN = g => LIGHTGUNS.includes(g.id) ? g.id : { smg: 'mp5', shotgun: 'r870', sniper: 'svd', pistol: 'm9' }[g.cat] ?? 'scarh'; // the nearest gun that soldiers can carry
export const dress = w => { const o = JSON.parse(JSON.stringify(WEAR)); for (const k in GEAR) if (typeof w?.[k] === 'string' && Object.hasOwn(GEAR[k], w[k])) o[k] = w[k]; return o; };

// A spot on one body, told so that the other device finds the same spot on its own copy, however tall or bent that one is
function axes(f, part) {
  if (part === 'head' || part === 'ear') { const y = f.up, x = V().crossVectors(f.look, y).normalize(); return { o: f.head, x, y, z: V().crossVectors(y, x), long: 1 }; }
  const y = V().subVectors(f.neck, f.hips), long = y.length(); y.divideScalar(long); const x = V().copy(f.right).addScaledVector(y, -f.right.dot(y)).normalize();
  return { o: part === 'neck' ? f.neck : f.hips, x, y, z: V().crossVectors(y, x), long: part === 'torso' ? long : 1 };
}
const inside = (A, v, k = 1) => [v.dot(A.x), v.dot(A.y) / k, v.dot(A.z)].map(round), outside = (A, [x, y, z], k = 1) => V().addScaledVector(A.x, x).addScaledVector(A.y, y * k).addScaledVector(A.z, z);

export class Rival extends Enemy { // your friend's body in your game
  constructor(squad, match, at, to, { kind = 'swat', wear = match.gear, look = wear.vest === 'none' && wear.helmet === 'none' ? 'gunman1' : 'fsb', arms = 'scarh', mate = false, band = RED } = {}) {
    super(squad, kind, at, { arms, look, mate, watch: Math.atan2(to.x - at.x, to.z - at.z) });
    Object.assign(this, { friend: true, match, state: 'combat', body: new Body(wear, 1), foe: { head: V(), feet: V() }, frags: 0, want: null, sees: true }); this.target.copy(to).y += 1.5; this.foe.head.copy(this.target); if (band) bands(this, band);
  }
  get unaware() { return false; }
  sense() { } snap() { } alert() { } flashed() { } fight() { }
  told(m) { // where they are now
    const [x, y, z, yaw, tall, dx, dy, dz, lx, ly, lz, bits, gun] = m, N = this.want ??= { pos: V().set(x, y, z), dir: V(), look: V() }; N.pos.set(x, y, z); N.yaw = yaw; N.dir.set(dx, dy, dz); N.look.set(lx, ly, lz); N.crouch = clamp((1.62 - tall) / 0.55, 0, 1); N.bits = bits;
    const id = LIGHTGUNS[gun]; this.gunTaken = !id; if (id && id !== this.armsId) { this.armsId = id; this.arms = GUNS[id]; this.clip = null; this.bare = false; }
    if (bits & 16 && !this.busy) { this.load = this.loadAll = 2.6; this.empty = true; } this.busy = !!(bits & 16);
  }
  think(dt) {
    const N = this.want, B = this.body; if (!N) return; const k = 1 - Math.exp(-dt * 13), far = this.pos.distanceTo(N.pos); a.copy(this.pos); if (far > 4) this.pos.copy(N.pos); else this.pos.lerp(N.pos, k);
    this.speed += (Math.min(8, Math.hypot(this.pos.x - a.x, this.pos.z - a.z) / dt) * (far > 4 ? 0 : 1) - this.speed) * Math.min(1, dt * 9); const turn = N.yaw - this.yaw; this.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
    this.lie += clamp((N.bits & 2 ? 1 : 0) - this.lie, -dt * 2.2, dt * 2.2); this.crouch += ((N.bits & 2 ? 0 : N.crouch) - this.crouch) * k; this.aim += clamp((N.bits & 1 && !this.gunTaken ? 1 : 0) - this.aim, -dt * 5, dt * 5); this.load = Math.max(0, this.load - dt); if (!this.load) this.bare = false; this.slide.set(0, 0, 0);
    B.fallen = N.bits & 4 ? 1 : 0; B.sleep = N.bits & 8 ? 1 : 0; B.limbs.leftLeg.hurt = N.bits & 32 ? 0.6 : 0; B.limbs.rightLeg.hurt = N.bits & 64 ? 0.6 : 0;
    this.eye(a); this.target.copy(a).addScaledVector(N.dir, 40); this.foe.head.copy(a).addScaledVector(N.look, 20);
  }
  bleeding(dt) { const w = this.body.wounds; this.body.wounds = this.dead ? [{ bleed: 5 }] : w; const up = this.body.update; this.body.update = () => { }; super.bleeding(dt); this.body.update = up; } // how they feel is worked out on their side
  hit(h, cal, speed, dir) {
    if (this.dead) return super.hit(h, cal, speed, dir); const f = this.frame(), wall = cal.g > 30 ? null : this.body.cover(h, dir, f), held = wall && cal.th * clamp(speed / cal.v, 0, 1) ** 0.7 <= wall[1];
    const r = held ? { stopped: wall[0], push: 0.15 } : { push: 0.2, wound: { part: h.part, bleed: 6 } }; if (this.match.on) this.match.touched(h, f, dir, KEY.get(cal), speed, this); this.mark(h, dir, cal, r.wound, r, speed); return this.shake(r, dir, h);
  }
  cut(h, dir, kind) { const f = this.frame(), wall = this.body.cover(h, dir, f), r = wall && (wall[0] !== 'vest' || kind !== 'stab') ? { stopped: wall[0], push: 0.08 } : { push: 0.2, wound: { part: h.part, bleed: 8, cut: true } }; if (this.match.on) this.match.touched(h, f, dir, kind, 0, this); if (!r.stopped) this.mark(h, dir, null, r.wound, r); return this.shake(r, dir, h); }
  shake(r, dir, h) { b.subVectors(h.point, this.pos).setY(0); this.vTwist += (b.z * dir.x - b.x * dir.z) * r.push * 60; this.tiltAxis.crossVectors(UP, dir).normalize(); this.vTilt += r.push * 5; this.lastHit = h; return r; } // the flinch you see
}

export class Duel extends Match {
  constructor(game) {
    super(game); const D = this.duel = game.net.duel; Object.assign(this, { live: true, id: D.id, name: D.name, host: D.host, goal: D.rounds, tdm: false, wait: 9, gear: null, ready: false, sentAt: 0, shots: [], quiet: 0 });
    this.say('here', game.wear);
  }
  next() { } // rounds start when both are here
  say(...m) { this.game.net.send(this.id, 'g', ...m); }
  get on() { return this.rival && this.wait <= 0 && !this.ended && !this.game.over; }
  get blue() { const p = this.game.player; return p.dead ? [] : [p]; }
  get red() { return this.rival && !this.rival.dead ? [this.rival] : []; }

  begin(n, at, to) { // both sides, every round
    const g = this.game; g.squad.clear(); g.ground.clear(); g.fx.clear(); this.round = n; this.you(at, to); this.rival = new Rival(g.squad, this, to, at); g.squad.list.push(this.rival); this.wait = 3.5; this.clock = this.huge ? 900 : 180; this.trace = null; this.tell = 60; this.ended = this.knocked = 0; this.fallen = this.judged = null; this.ghosts = [];
  }
  start() { const g = this.game, [x, y] = this.ends(), n = this.round + 1; if (n % 2) this.say('round', n, flat(y), flat(x)); else this.say('round', n, flat(x), flat(y)); n % 2 ? this.begin(n, x, y) : this.begin(n, y, x); }

  // ---------- What your friend's device says ----------
  got(id, what, ...m) {
    if (id !== this.id) return; const g = this.game, p = g.player, R = this.rival; this.quiet = 0;
    if (what === 'bye') return this.gone(id); if (g.over) return;
    if (what === 'here') { if (!this.gear) this.say('here', g.wear); this.gear = dress(m[0]); if (this.host && !this.round) this.ready = true; }
    else if (what === 'round' && !this.host && this.gear && m[1]?.length === 3 && m[2]?.length === 3 && good([m[0], ...m[1], ...m[2]])) this.begin(m[0], V().fromArray(m[1]), V().fromArray(m[2]));
    else if (what === 'end' && !this.host && good(m)) { [, this.us, this.them] = m; this.result(m[0]); }
    if (!R) return;
    if (what === 'p' && m.length === 13 && good(m)) R.told(m);
    else if (what === 's' && !R.dead && Object.hasOwn(CAL, m[0]) && Array.isArray(m[3]) && good(m[3]) && m[3].length <= 60) this.bang(m[0], !!m[1], +m[2] || 0, m[3]);
    else if (what === 'hit' && this.on && !p.dead) this.hurt(...m);
    else if (what === 'toss' && Object.hasOwn(BOMBS, m[0]) && good(m[1]) && m[1].length === 6) { const o = p.bombModels[m[0]]?.clone(true); if (!o) return; o.visible = true; o.position.fromArray(m[1]); p.ghost = true; const e = p.toss(o, V().fromArray(m[1], 3), null, null, m[0]); p.ghost = false; e.ghost = true; if (m[0] === 'c4') e.sticky = true; this.ghosts.push(e); }
    else if (what === 'boom' && ['frag', 'he40', 'pg7', 'c4', 'smoke', 'flash'].includes(m[0]) && good(m[1]) && m[1].length === 3) { const at = V().fromArray(m[1]), i = this.ghosts.findIndex(e => e.bomb === m[0]); if (i >= 0) { const [e] = this.ghosts.splice(i, 1); e.o.removeFromParent(); p.loose = p.loose.filter(x => x !== e); } g.blast(m[0], at, true); }
    else if (what === 'dead' && !R.dead) { const dir = good(m[1] ?? []) && m[1]?.length === 3 ? V().fromArray(m[1]).normalize() : null; R.body.dead = true; R.die(dir, PARTS.includes(m[0]) ? m[0] : 'blood', {}, R.lastHit); g.stats.kills++; if (m[0] === 'head') g.stats.heads++; g.ui.say(`You got ${this.name}`, '', 1.6); this.fallen ??= 0.7; }
  }
  bang(load, hush, tracer, m, R = this.rival) { // they fired
    const g = this.game, pos = V().fromArray(m), dirs = []; for (let i = 3; i + 2 < m.length; i += 3) dirs.push(V().fromArray(m, i).normalize()); if (!dirs.length) return;
    for (const d of dirs) g.fx.shoot(pos, d, load, R, tracer, undefined, hush); const c = CAL[load], far = pos.distanceTo(g.player.head); g.fx.flash(pos, dirs[0], 0.7 + (c.kick ?? 1) * 0.35, hush); R.vUp += 1.2; R.vBack += 0.8;
    play(hush ? 'quiet' : 'shot', { at: pos, volume: hush ? 0.8 : 1, far: hush ? 5 : 16, rate: c.pitch, reverb: hush ? 0.15 : 0.5, delay: Math.max(0, far / 343 - 0.02) });
  }
  who() { return ['hit']; }
  touched(h, f, dir, key, speed, x) { if (!key) return; const A = axes(f, h.part); if (h.shell) h.shell.n ??= ++this.count || (this.count = 1); this.say(...this.who(x), key, Math.round(speed), h.part, h.side, round(h.gap ?? 0), round(h.edge ?? 0), inside(A, a.subVectors(h.point, A.o), A.long), inside(A, dir), h.shell?.n ?? 0); }
  read(f, [key, speed, part, side, gap, edge, at, way, shell]) { // the same spot on this copy of the body
    const blade = key === 'stab' || key === 'slash', cal = Object.hasOwn(CAL, key) ? CAL[key] : null; if (!blade && !cal || !PARTS.includes(part) || !['', 'left', 'right'].includes(side) || !Array.isArray(at) || !Array.isArray(way) || at.length !== 3 || way.length !== 3 || !good([speed, gap, edge, shell, ...at, ...way])) return null;
    const A = axes(f, part), dir = outside(A, way).normalize(), point = outside(A, at, A.long).add(A.o); if (shell && this.shell?.n !== shell) this.shell = { n: shell, now: 0, from: null, p: point.clone() };
    return { h: { part, side, gap, edge, point, from: V().copy(point).addScaledVector(dir, -1), shell: shell ? this.shell : null }, cal, speed: Math.min(speed, (cal?.v ?? 0) * 1.1), dir, blade: blade ? key : undefined };
  }
  hurt(...m) { // their bullet or blade touched you: your body works out what it does
    const p = this.game.player, f = p.points(), H = this.read(f, m); if (!H) return; const { h, cal, speed, dir, blade } = H; if (/thigh|shin|Arm/.test(h.part)) h.point.copy(p.woundPoint(h, f)); this.cause = [h.part, flat(dir)]; p.shot(h, cal, speed, dir, f, blade);
  }

  // ---------- What you do ----------
  fired(pos, dir, load, tracer, hush) { if (this.on) { const s = this.shots.find(x => x.load === load && x.m.length < 57); if (s) s.m.push(...flat(dir)); else this.shots.push({ load, hush, tracer, m: flat(pos, dir) }); } }
  tossed(kind, pos, v) { this.say('toss', kind, flat(pos, v)); }
  blew(kind, p) { this.say('boom', kind, flat(p)); }
  fell() { const g = this.game, [part, dir] = this.cause ?? []; if (g.over || this.back) return; this.back = 1; this.cause = null; this.say('dead', part ?? 'blood', dir ?? [0, 0, 1]); g.ui.say(g.player.cause ?? '', `${this.name} got you`, 2.5); this.fallen ??= 0.7; }
  killed() { }
  where() { // twenty times a second
    const p = this.game.player, L = p.life, gun = Object.values(p.guns).find(x => x?.held), look = a.set(0, 0, -1).applyQuaternion(p.eyes.getWorldQuaternion(q)).clone(), dir = gun ? V().set(0, 0, -1).applyQuaternion(gun.group.getWorldQuaternion(q)) : look, up = gun && dir.y > -0.9, way = up && Math.hypot(dir.x, dir.z) > 0.3 ? dir : V().set(-Math.sin(p.bodyYaw), 0, -Math.cos(p.bodyYaw));
    this.say('p', ...flat(p.feet), round(Math.atan2(way.x, way.z)), round(p.head.y - p.feet.y), ...flat(dir, look), (up ? 1 : 0) | (p.prone ? 2 : 0) | (L.down ? 4 : 0) | (L.sleep > 0 ? 8 : 0) | (gun && gun.needsMag?.() ? 16 : 0) | (L.limbs.leftLeg.hurt > 0.3 ? 32 : 0) | (L.limbs.rightLeg.hurt > 0.3 ? 64 : 0), gun ? LIGHTGUNS.indexOf(SHOWN(gun)) : -1);
  }

  // ---------- Every frame, also while the menu is open ----------
  update(dt) {
    const g = this.game, p = g.player; g.team.hot = 99; if (g.over) return; if (g.ui.flat) return this.leave(); if ((this.quiet += dt) > (this.round ? 20 : 90)) return this.gone(this.id);
    if ((this.sentAt -= dt) <= 0) { this.sentAt = 0.05; if (this.round) this.where(); } for (const s of this.shots) this.say('s', s.load, s.hush ? 1 : 0, s.tracer, s.m); this.shots = [];
    if (this.ready) { this.ready = false; this.start(); } if (!this.round) return;
    if (this.wait > 0) { const was = Math.ceil(this.wait); this.wait -= dt; const now = Math.ceil(this.wait); if (now !== was && now <= 3) { g.ui.say(now > 0 ? `${now}` : 'Fight', now > 0 ? `Round ${this.round}. ${this.us} : ${this.them}` : '', 1); play('beep', { volume: 0.6, rate: now > 0 ? 1 : 1.6 }); } return; }
    this.knocked = !p.dead && p.life.sleep > 0 ? this.knocked + dt : 0; if (this.knocked > 3) { p.dead = true; p.cause = 'Knocked out'; this.fell(); }
    if (this.ended) { if ((this.ended -= dt) <= 0) { if (this.us >= this.goal || this.them >= this.goal) this.end(); else { this.ended = 1e9; if (this.host) this.start(); } } return; }
    this.clock -= dt; if (this.huge && (this.tell -= dt) <= 0) { this.tell = 45; this.trace = this.rival.feet.clone(); g.ui.say(this.name, `${this.near()}. That was just now`, 3); play('beep', { volume: 0.4 }); } if (!this.host) return;
    if (this.fallen !== null) { if ((this.fallen -= dt) > 0) return; } else if (this.clock > 0) return; // a moment, in case you got each other
    const won = Math.sign((p.dead ? 0 : 1) - (this.rival.dead ? 0 : 1)); if (won > 0) this.us++; else if (won < 0) this.them++; this.say('end', -won, this.them, this.us); this.result(won);
  }
  result(won) { this.ended = 3.2; this.game.ui.say(won > 0 ? 'Round won' : won < 0 ? 'Round lost' : 'Draw', `${this.us} : ${this.them}`, 3); }
  end() { this.live = false; super.end(); }
  gone(id) { if (id !== this.id || !this.live) return; this.live = false; const g = this.game; if (g.over) return; g.over = 'won'; g.stats.versus = `${this.name} left. ${this.us} : ${this.them}`; g.ui.say(`${this.name} left`, '', 3); setTimeout(() => g.match === this && !g.ui.flat && g.ui.show('missions'), 2600); }
  leave() { if (!this.live) return; this.live = false; this.say('bye'); this.game.over = 'lost'; this.game.stats.versus = `You left. ${this.us} : ${this.them}`; }
  stop() { if (this.live) { this.live = false; this.say('bye'); } }
  near() { const g = this.game; return `About ${Math.max(50, Math.round(this.trace.distanceTo(g.player.feet) / 50) * 50)} m ${g.bearing(this.trace)}`; } // on the huge maps you hear now and then roughly where they are
  text() { return this.round ? `Round ${this.round}. ${this.us} : ${this.them}, first to ${this.goal}. ${this.name}${this.trace ? `: ${this.near().toLowerCase()}` : ''}` : `Waiting for ${this.name}`; }
}
