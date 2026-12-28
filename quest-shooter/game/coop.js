// A mission together with a friend. The one who sent the invite runs the mission and all the bots, the other device shows the same ones.
// Whoever shoots decides whether the bullet touched. What it does to a bot is worked out by the one who runs the mission, what it does to a player on that player's own device
import * as THREE from 'three';
import { play } from './core.js';
import { CAL } from './data.js';
import { LIGHTGUNS } from './enemies.js';
import { Duel, Rival, PARTS, dress, flat, good, round } from './friend.js';
import { BLUE } from './mates.js';

const V = () => new THREE.Vector3(), a = V(), b = V(), BACK = 12, KINDS = ['thug', 'militia', 'fsb', 'swat', 'hostage'], LOOKS = ['gunman1', 'gunman2', 'gunman3', 'gunman4', 'suit', 'boss', 'fsb', 'swat'];
const text = s => typeof s === 'string' ? s.slice(0, 60) : '';

class Puppet extends Rival { // a bot the way the other device says it is
  constructor(squad, match, id, [kind, look, arms, x, y, z, yaw, mate, wear, boss]) {
    const at = V().set(x, y, z); super(squad, match, at, V().set(x + Math.sin(yaw), y, z + Math.cos(yaw)), { kind, look, arms, wear: dress(wear), mate: !!mate, band: mate ? BLUE : null }); Object.assign(this, { id, post: true, boss: !!boss, quiet: true });
  }
  get unaware() { return this.quiet; }
  told(m) { super.told(m); const [, , , , , , , , , , , bits] = m; this.quiet = !!(bits & 128); if (this.tied && !(bits & 256)) this.untie(); if (bits & 512 && !this.gunFall) this.dropGun(null); }
  untie() { this.tied = false; this.tie.removeFromParent(); }
  free(h) { this.untie(); play('velcro', { at: this.pos, volume: 0.8 }); h.buzz?.(0.5, 60); this.match.say('free', this.id); }
  slain(dir) { this.match.say('slain', this.id, flat(dir)); }
}
const state = x => { // the same numbers a player sends about themselves
  const eye = x.eye(a), to = x.sees ? b.copy(x.target) : b.copy(x.state === 'search' && x.lookAt ? x.lookAt : x.lastSeen).setY((x.state === 'combat' || x.state === 'search' ? (x.state === 'search' && x.lookAt ? x.lookAt : x.lastSeen).y : x.pos.y) + 1.2), dir = to.sub(eye); if (dir.lengthSq() < 0.01) dir.set(Math.sin(x.yaw), 0, Math.cos(x.yaw)); dir.normalize(); const B = x.body;
  return [...flat(x.pos), round(x.yaw), round(1.62 - x.crouch * 0.55), ...flat(dir, dir), (x.aim > 0.5 ? 1 : 0) | (x.lie > 0.5 ? 2 : 0) | (B.down ? 4 : 0) | (B.sleep > 0 ? 8 : 0) | (x.load > 0 ? 16 : 0) | (B.limbs.leftLeg.hurt > 0.3 ? 32 : 0) | (B.limbs.rightLeg.hurt > 0.3 ? 64 : 0) | (x.unaware ? 128 : 0) | (x.tied ? 256 : 0) | (x.gunFall ? 512 : 0), LIGHTGUNS.indexOf(x.armsId)];
};

export class Coop extends Duel {
  constructor(game) { super(game); Object.assign(this, { coop: true, crew: true, wait: 1e9, bots: new Map(), count: 0, volleys: [], ghosts: [], botsAt: 0, goalAt: 0, goal: null }); }
  next() { }
  get on() { return this.wait <= 0 && !this.done && !this.game.over; }
  buddy(at, to) { const S = this.game.squad; if (this.rival) S.drop(this.rival); this.rival = new Rival(S, this, at, to, { mate: true, band: BLUE }); S.list.push(this.rival); }
  beside(at) { const w = this.game.world, [, p] = this.around(at, 2); if (p.distanceTo(at) < 1) p.set(at.x + 1.5, w.floor(at.x + 1.5, at.y + 2, at.z, 12) ?? at.y, at.z); return p; } // a free place next to somebody

  // ---------- Start ----------
  start() { // the mission is loaded on both sides: put the friend beside you and tell them who else is there
    const g = this.game, p = g.player, at = this.beside(p.feet), t = p.began.turn * Math.PI / 180, to = at.clone().add(a.set(-Math.sin(t), 0, -Math.cos(t)));
    this.say('go', flat(at), flat(to), flat(p.feet), g.issued, g.doors.map(d => d.locked ? 1 : 0), g.crate ? flat(g.crate) : null, this.plan ?? null); this.buddy(at, to); this.round = 1; this.wait = 3.5; for (const d of g.doors) d.said = this.door(d);
  }
  async go(at, to, host, issued, locks, crate, plan) {
    const g = this.game, B = g.world.map.building; if (![at, to, host].every(v => v?.length === 3 && good(v))) return;
    if (issued) { g.issued = {}; for (const k of ['bomb1', 'bomb2']) { if (issued[k] > 0 && issued[k] < 9) g.issued[k] = issued[k]; if (['c4', 'flash', 'frag', 'smoke'].includes(issued[`${k}Kind`])) g.issued[`${k}Kind`] = issued[`${k}Kind`]; } }
    this.round = 1; this.wait = 3.5; this.you(V().fromArray(at), V().fromArray(to)); this.buddy(V().fromArray(host), V().fromArray(to)); if (crate && good(crate)) { g.crate = V().fromArray(crate); g.restocked = true; }
    if (g.mission === 'bomb') { const [spots, n, turn] = Array.isArray(plan) ? plan : []; if (!Array.isArray(spots) || spots.length > 6 || !spots.every(s => s?.length === 3 && good(s)) || !spots[n] || !good([turn])) return; await g.device(spots.map(s => V().fromArray(s)), n, turn); if (g.match !== this) return; this.own = null; }
    if (Array.isArray(locks) && locks.length && B?.doors) { const doors = await g.makeDoors(B.doors.map((d, i) => ({ ...d, locked: !!locks[i] }))); if (g.match !== this) return doors.forEach(d => d.remove()); g.doors = doors; for (const d of doors) d.said = this.door(d); }
  }

  // ---------- What your friend's device says ----------
  got(id, what, ...m) {
    if (id !== this.id) return; const g = this.game, R = this.rival, x = this.bots.get(m[0]); this.quiet = 0; if (what === 'bye') return this.gone(id); if (g.over) return;
    if (what === 'dead') { if (!R || R.dead) return; const dir = Array.isArray(m[1]) && m[1].length === 3 && good(m[1]) ? V().fromArray(m[1]).normalize() : null; R.body.dead = true; R.die(dir, PARTS.includes(m[0]) ? m[0] : 'blood', {}, R.lastHit); g.ui.say(`${this.name} is down`, `Stay alive: they are back in ${BACK} seconds`, 3); }
    else if (what === 'back') { if (Array.isArray(m[0]) && m[0].length === 3 && good(m[0])) { const at = V().fromArray(m[0]); this.buddy(at, a.copy(at).setX(at.x + 1).clone()); } }
    else if (what === 'door') this.opened(...m);
    else if (what === 'power') { const e = g.lights.power[m[0]]; if (e && !e.broken) { if (m[2]) e.broken = true; if (e.on && !m[1]) g.lights.cut(e); else if (!e.on && m[1]) { e.on = true; g.lights.refresh(); play('motor', { at: e.at, volume: 1, far: 6 }); } e.said = this.fuse(e); } }
    else if (what === 'lamp') { const l = g.lights.lamps[m[0]]; if (l?.alive && !l.deep) { l.said = true; g.lights.smash(l); } }
    else if (what === 'did') { if (Object.hasOwn(this.deeds ?? {}, m[0])) this.deeds[m[0]](m[1]); }
    else if (what === 'fin') { this.done = true; this.live = false; if (m[0] === 'won' && !this.host) g.won(); else g.lost(text(m[1])); }
    else if (['here', 'p', 's', 'hit', 'toss', 'boom'].includes(what)) super.got(id, what, ...m);
    else if (this.host) {
      if (!x || x.dead) return; x.by = R;
      if (what === 'bot') this.wound(x, m.slice(1)); else if (what === 'free') { if (x.tied) x.free({}); } else if (what === 'slain' && Array.isArray(m[1]) && m[1].length === 3 && good(m[1])) g.takedown(x, V().fromArray(m[1]).normalize());
    }
    else if (what === 'go' && !this.round) this.go(...m).catch(e => console.error(e));
    else if (what === 'cast') this.cast(m[0]);
    else if (what === 'bots') { if (Array.isArray(m[0])) for (const s of m[0]) { const y = this.bots.get(s[0]); if (y && !y.dead && s.length === 14 && good(s)) y.told(s.slice(1)); } }
    else if (what === 'died') { if (!x || x.dead) return; x.held = 0; x.body.dead = true; x.die(Array.isArray(m[2]) && m[2].length === 3 && good(m[2]) ? V().fromArray(m[2]).normalize() : null, text(m[1]), {}, x.lastHit); if (m[3]) { g.stats.kills++; if (m[1] === 'head') g.stats.heads++; } const old = g.squad.list.filter(y => y.dead && y !== R); if (old.length > 24) g.squad.drop(old[0]); }
    else if (what === 'fire') { if (x && !x.dead && Object.hasOwn(CAL, m[1]) && Array.isArray(m[2]) && good(m[2]) && m[2].length <= 60) this.bang(m[1], x.mate, 0, m[2], x); }
    else if (what === 'goal') this.aimFor(m[0]);
    else if (what === 'beat') { g.restocked = false; g.ui.say('Wave beaten', 'Grab the ammo box to restock. 25 seconds', 5); }
  }
  cast(list) { // more bots
    if (!Array.isArray(list)) return; for (const [id, ...c] of list) { const [kind, look, arms, x, y, z, yaw, , wear] = c; if (!Number.isInteger(id) || this.bots.has(id) || this.bots.size > 400 || !KINDS.includes(kind) || !LOOKS.includes(look) || !LIGHTGUNS.includes(arms) || !good([x, y, z, yaw]) || typeof wear !== 'object' || !wear) continue; const P = new Puppet(this.game.squad, this, id, c); this.bots.set(id, P); this.game.squad.list.push(P); }
  }
  wound(x, m) { // your friend hit one of the bots
    const g = this.game, H = this.read(x.frame(), m); if (!H) return; const { h, cal, blade, speed, dir } = H; if (/thigh|shin|Arm/.test(h.part)) { const c = x.caps().find(c => c[0] === h.part && c[1] === h.side); if (c) h.point.lerpVectors(c[2], c[3], 0.5).addScaledVector(dir, -c[4]); }
    x.shotBy = { from: this.rival, start: this.rival.head.clone(), hush: this.hushed, cal }; const r = blade ? x.cut(h, dir, blade) : x.hit(h, cal, speed, dir); if (r.stopped) { g.fx.spark(h.point, dir); play('armor', { at: h.point, volume: 1, far: 7 }); } else { g.fx.bleed(h.point, dir.clone()); play('flesh', { at: h.point, volume: 1, far: 6 }); } g.squad.hear(h.point, 5); if (r.killed) g.killed(x, r.part);
  }
  who(x) { return x === this.rival ? ['hit'] : ['bot', x.id]; }
  bang(load, hush, tracer, m, x = this.rival) { super.bang(load, hush, tracer, m, x); if (this.host) { this.hushed = hush; const c = CAL[load]; this.game.noise(a.fromArray(m).clone(), hush ? c.quiet : 130); } }

  // ---------- Doors: the last one who touched it decides ----------
  door(d) { return JSON.stringify([d.shut ? 1 : 0, d.gone ? 1 : 0, d.broken ? 1 : 0, d.locked ? 1 : 0, Math.round(d.angle * 50) / 50]); }
  fuse(e) { return (e.on ? 1 : 0) + (e.broken ? 2 : 0); } // a power box
  opened(i, s) {
    const d = this.game.doors[i]; if (!d || !Array.isArray(s) || s.length !== 5 || !good(s)) return; const [shut, gone, broken, locked, angle] = s, from = this.rival?.feet ?? this.game.player.feet; d.heard = this.game.time; if (d.gone) return;
    if (gone) d.fly(from); else if (broken && !d.broken) d.smash(from, 8); else { if (d.shut && !shut) play('latch', { at: d.handle(a), volume: 0.8, far: 3 }); Object.assign(d, { shut: !!shut, locked: !!locked }); if (!d.hand) { if (Math.abs(angle - d.angle) > 0.05) d.creak(); d.angle = angle; d.vel = 0; d.place(); } } d.said = this.door(d);
  }

  // ---------- What happens here ----------
  volley(x, pos, dir, load) { const s = this.volleys.find(v => v.x === x && v.load === load && v.m.length < 57); if (s) s.m.push(...flat(dir)); else this.volleys.push({ x, load, m: flat(pos, dir) }); } // a bot fired
  killed() { }
  fell(why) { // you died, or the mission failed
    const g = this.game; if (g.over) return; if (why) { this.finish('lost', why); return g.lost(why); }
    if (this.back) return; this.back = BACK; const [part, dir] = this.cause ?? []; this.cause = null; this.say('dead', part ?? 'blood', dir ?? [0, 0, 1]); g.ui.say(g.player.cause ?? '', `You are back beside ${this.name} in ${BACK} seconds if they stay alive`, 4);
  }
  finish(how, why) { if (!this.live) return; if (this.host) this.report(); this.done = true; this.live = false; this.say('fin', how, why ?? ''); }
  beat() { this.say('beat'); }
  did(what, i = 0) { this.say('did', what, i); } // found, pulled or taken something
  report() { // the bots, for the other device
    const fresh = [], now = [], S = this.game.squad; for (const x of S.list) {
      if (x === this.rival) continue; if (!x.id) { x.id = ++this.count; this.bots.set(x.id, x); fresh.push([x.id, x.kind, x.seenAs, x.armsId, ...flat(x.pos), round(x.yaw), x.mate ? 1 : 0, x.body.wear, x.boss ? 1 : 0]); }
      if (x.dead) { if (!x.reported) { x.reported = true; (this.fallenNow ??= []).push(['died', x.id, x.end?.part ?? 'blood', x.end ? flat(x.end.dir) : null, x.by && x.by === this.rival ? 1 : 0]); } continue; }
      const s = state(x), k = s.join(); if (k !== x.said) { x.said = k; now.push([x.id, ...s]); }
    }
    for (let i = 0; i < fresh.length; i += 10) this.say('cast', fresh.slice(i, i + 10)); if (now.length) this.say('bots', now); for (const d of this.fallenNow ?? []) this.say(...d); this.fallenNow = null;
  }
  aimFor(o) { // the guest: what there is to do
    const g = this.game, was = this.goal; if (!o || typeof o !== 'object') return; const at = Array.isArray(o.exit) && o.exit.length === 3 && good(o.exit) ? V().fromArray(o.exit) : null; this.goal = { exit: at, boss: this.bots.get(o.boss), wave: +o.wave || 0, rest: +o.rest || 0 };
    if (at && was && !was.exit && !this.mine) g.ui.say('Target down', 'Now get out', 5); if (was && this.goal.wave > was.wave) g.ui.say(`Wave ${this.goal.wave}`, '', 3);
  }
  text() {
    const g = this.game, p = g.player, far = q => `${Math.round(p.feet.distanceTo(q))} m ${g.bearing(q)}`, R = this.rival; if (!this.round) return `Waiting for ${this.name}`; let s = '';
    if (this.host || this.mine) s = this.own?.() ?? ''; else { const G = this.goal ?? {}, foes = g.squad.alive.filter(x => x.kind !== 'hostage'), held = g.squad.list.filter(x => x.tied && !x.dead), near = l => l.reduce((x, y) => x.pos.distanceTo(p.feet) < y.pos.distanceTo(p.feet) ? x : y); s = G.exit ? `Way out: ${far(G.exit)}` : G.rest ? `Wave ${G.wave + 1} in ${G.rest} s${g.restocked || !g.crate ? '' : `. Restock: ammo box ${g.bearing(g.crate)}`}` : G.boss && !G.boss.dead ? `Target: ${far(G.boss.pos)}` : [G.wave && `Wave ${G.wave}`, foes.length && `${foes.length} left. ${far(near(foes).pos)}`, held.length && `${held.length} to free${foes.length ? '' : `. ${far(near(held).pos)}`}`].filter(Boolean).join(', ') || 'Clear'; }
    return this.back ? `Back in ${Math.ceil(this.back)} s` : `${s}\n${this.name}: ${!R || R.dead ? 'down' : far(R.pos)}`;
  }

  // ---------- Every frame, also while the menu is open ----------
  update(dt) {
    const g = this.game, p = g.player, R = this.rival; if (g.over || this.done) return; if (g.ui.flat) return this.leave(); if (!this.own) { this.mine = !!g.objective; this.own = g.objective ?? (() => ''); g.objective = () => this.text(); }
    if ((this.quiet += dt) > (this.round ? 20 : 90)) return this.gone(this.id); if (this.ready) { this.ready = false; this.start(); } if (!this.round) return;
    if ((this.sentAt -= dt) <= 0) { this.sentAt = 0.05; this.where(); } for (const s of this.shots) this.say('s', s.load, s.hush ? 1 : 0, s.tracer, s.m); this.shots = [];
    if ((this.botsAt -= dt) <= 0) { this.botsAt = 0.08; if (this.host) this.report(); g.doors.forEach((d, i) => { const s = this.door(d); if (s !== d.said && g.time - (d.heard ?? -9) > 0.35) { d.said = s; this.say('door', i, JSON.parse(s)); } });
      if (g.lights.lit) { g.lights.power.forEach((e, i) => { const s = this.fuse(e); if (s !== (e.said ?? 1)) { e.said = s; this.say('power', i, e.on ? 1 : 0, e.broken ? 1 : 0); } }); g.lights.lamps.forEach((l, i) => { if (!l.alive && !l.said) { l.said = true; this.say('lamp', i); } }); } }
    if (this.host) { for (const s of this.volleys) if (s.x.id) this.say('fire', s.x.id, s.load, s.m); this.volleys = []; if ((this.goalAt -= dt) <= 0) { this.goalAt = 0.5; this.say('goal', { exit: g.leaving ? flat(g.exit) : null, boss: g.boss?.id, wave: g.stats.wave, rest: g.stats.rest }); } }
    if (this.wait > 0) { const was = Math.ceil(this.wait); this.wait -= dt; const now = Math.ceil(this.wait); if (now !== was && now <= 3) { g.ui.say(now > 0 ? `${now}` : 'Go', now > 0 ? `With ${this.name}` : '', 1); play('beep', { volume: 0.6, rate: now > 0 ? 1 : 1.6 }); } return; }
    if (this.host && p.dead && (!R || R.dead)) { this.finish('lost', 'You are both down'); return g.lost('You are both down'); }
    if (this.host && g.leaving && R && !R.dead && R.pos.distanceTo(g.exit) < 7) return g.won();
    if (this.back && R && !R.dead && (this.back -= dt) <= 0) { this.back = 0; const at = this.beside(R.pos); this.say('back', flat(at)); this.you(at, at.clone().add(a.set(Math.sin(R.yaw), 0, Math.cos(R.yaw)))); }
  }
  gone(id) { // your friend left. The one who runs the mission carries on alone
    if (id !== this.id || !this.live) return; this.live = false; const g = this.game; if (g.over) return; if (!this.host) { this.done = true; return g.lost(`${this.name} left`); }
    if (this.rival) g.squad.drop(this.rival); g.match = null; if (this.own) g.objective = this.own; if (g.player.dead) g.lost(); else g.ui.say(`${this.name} left`, 'You carry on alone', 4);
  }
  leave() { if (!this.live) return; this.live = false; this.done = true; this.say('bye'); this.game.over = 'lost'; }
}
