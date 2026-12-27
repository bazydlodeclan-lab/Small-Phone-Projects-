// The enemy sniper in Sniper Duel: he crawls into a hiding place, searches for you through his scope, takes one careful shot or two, and moves
import * as THREE from 'three';
import { play, rand, pick, clamp } from './core.js';
import { CAL } from './data.js';
import { flight } from './fx.js';

const V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), LOW = 0.34; // LOW: how high his eye is when he lies down
const bell = () => rand() + rand() + rand() - 1.5; // mostly close to 0, never past 1.5

export class Hunt {
  constructor(man, guess, wide, fixed = false) { // fixed: he kneels on a roof and stays there
    this.man = man; this.fixed = fixed; this.guess = guess.clone(); this.wide = wide; // where he thinks you are, and how unsure he is in metres
    this.mode = 'pick'; this.t = 0; this.best = null; this.tries = 0; this.shots = 0; this.max = 2; this.empty = 0; this.wind = rand(0.3, 1.6); this.skill = 1; this.was = V(); this.pace = V(); this.gone = 99; this.heard = null;
  }
  // ---------- Finding you ----------
  look(dt) { // one look: he only sees what he points his scope at
    const x = this.man, g = x.game, p = g.player, w = g.world; this.wide = Math.min(120, this.wide + dt * 0.7); this.gone += dt; x.unseen += dt; x.sees = false; if (p.dead) return;
    x.eye(a); b.copy(p.head); const far = a.distanceTo(b); c.subVectors(b, a).normalize(); const lost = () => { x.notice = Math.max(0, x.notice - dt * 0.12); }, scoped = this.fixed || x.lie > 0.8, facing = c.x * Math.sin(x.yaw) + c.z * Math.cos(x.yaw); if (facing < (scoped && far > 45 ? 0.93 : 0.3) || far > 700) return lost();
    const chest = V().set(p.head.x, p.feet.y + (p.head.y - p.feet.y) * 0.74, p.head.z), head = w.clear(a, b), body = w.clear(a, chest); if (!head && !body || g.fx.fogged(a, b)) return lost();
    const near = b.distanceTo(this.guess) < 12 && this.gone < 30; // he is already looking at that spot
    x.notice += dt * 0.36 * Math.min(1, (scoped ? 170 : 60) / far) * (body ? 1 : 0.5) * p.sight * Math.max(0.6, g.seen) * (this.gone < 4 ? 20 : near ? 3 : 1); if (x.notice < 1) return;
    x.notice = 1; if (this.gone > 1) this.pace.set(0, 0, 0); else this.pace.subVectors(p.feet, this.was).divideScalar(this.gone); this.was.copy(p.feet); this.gone = 0; x.sees = true; x.unseen = 0; this.guess.copy(p.feet); this.wide = 2; x.lastSeen.copy(p.feet); x.target.copy(body ? chest : b);
  }
  hear(pos, err) { this.guess.copy(pos).add(b.set(rand(-err, err), 0, rand(-err, err))); this.wide = Math.max(4, err); if (this.mode === 'watch') this.t = Math.max(this.t, 14); } // your shot gave you away
  snap(bullet, hit) { // a bullet went past: get out of there
    const far = this.man.pos.distanceTo(bullet.start); if (!hit && !bullet.cal.crack && bullet.hush) return;
    this.hear(bullet.start, far * (bullet.hush && far > bullet.cal.quiet ? 0.35 : 0.1)); this.man.fear = Math.min(1.5, this.man.fear + 0.5); if (this.mode !== 'go' && this.mode !== 'pick') this.leave(true);
  }
  // ---------- Where to go next ----------
  leave(fast) { this.mode = 'pick'; this.fast = fast; this.best = null; this.tries = 0; this.shots = 0; this.t = fast ? 0 : rand(1, 3); }
  search() { // a few spots every frame: a long view to where you are, lying down, with something behind him so he is not on the skyline
    const x = this.man, w = x.game.world, G = this.guess;
    for (let i = 0; i < 5; i++) {
      this.tries++; const turn = rand(6.283), r = rand(this.fast ? 25 : 35, w.map.wide ? 170 : 110), k = w.cell(a.set(x.pos.x + Math.sin(turn) * r, x.pos.y, x.pos.z + Math.cos(turn) * r)); if (k < 0) continue;
      const s = w.spot(k, V()), far = Math.hypot(s.x - G.x, s.z - G.z); if (far < 90 || far > 480 || s.distanceTo(x.pos) < 20 || Math.max(Math.abs(s.x), Math.abs(s.z)) > w.map.nav - 15 || Math.abs(w.map.height(s.x, s.z) - s.y) > 0.6) continue;
      a.copy(s).y += LOW; b.copy(G).y += 1; let bad = Math.abs(far - Math.max(120, 260 - this.empty * 25)) * 0.25 + s.distanceTo(x.pos) * 0.2 + rand(12); if (!w.clear(a, b)) bad += 90; else if (!w.hit(a, c.subVectors(a, b).normalize(), 260)) bad += 22;
      if (!(w.map.wide ? w.trees.near(s.x, s.z, 2.6) : w.map.forest?.some(t => Math.abs(t[0] - s.x) < 2.6 && Math.abs(t[1] - s.z) < 2.6))) bad += 14; if (!this.best || bad < this.best.bad) this.best = { s, bad };
    }
    return this.tries > 90 && this.best;
  }
  // ---------- What he does this moment ----------
  think(dt, run) {
    const x = this.man, g = x.game, p = g.player, far = x.pos.distanceTo(p.head); this.t -= dt; x.fear = Math.max(0, x.fear - dt * 0.15); x.crouchTo = 0; const face = Math.atan2(this.guess.x - x.pos.x, this.guess.z - x.pos.z);
    if (x.body.down) { x.lieTo = 0; this.mode = 'pick'; this.best = null; this.tries = 0; return x.sees && x.mag > 0 && !x.gunFall ? this.shoot(dt, far) : { want: 0, face, aim: x.sees ? 1 : 0.4 }; }
    if (this.fixed) { if (this.mode === 'pick') { this.mode = 'watch'; this.t = rand(14, 30); this.shots = 0; this.max = pick([1, 2, 2, 3]); this.rest = this.fast ? rand(3, 8) : 0; this.fast = false; } if ((this.rest = (this.rest ?? 0) - dt) > 0) { x.crouchTo = 1; return { want: 0, face, aim: 0.3 }; } } // ducks away after his shots
    else if (x.sees && far < 60 || x.gunFall) { x.hunt = null; x.lieTo = 0; x.state = 'patrol'; x.fight(); return { want: 0, face, aim: 1 }; } // too close for hiding: he fights like any soldier
    if (x.load > 0) return { want: 0, face, aim: 0.3 };
    if (x.mag <= 0) { x.reload(); return { want: 0, face, aim: 0.3 }; }
    switch (this.mode) {
      case 'pick': { if (this.t > 0) return { want: 0, face, aim: 0.6 }; const best = this.search(); if (!best) return { want: 0, face, aim: x.lie > 0.5 ? 0.7 : 0.2 }; if (x.go(best.s)) { this.mode = x.path.length ? 'go' : 'pick'; this.best = null; this.tries = 0; } break; }
      case 'go': x.lieTo = 0; if (x.lie > 0.15) return { want: 0, face, aim: 0.2 };
        if (x.path?.length && !(x.sees && !this.fast)) return { want: this.fast ? run * 0.85 : Math.min(1.5, run), face: null, aim: 0 };
        x.path = []; this.mode = 'watch'; this.fast = false; this.shots = 0; this.max = pick([1, 2, 2, 3]); this.t = rand(28, 50); break;
      case 'watch': this.kneel(x); if (x.sees) { this.mode = 'aim'; this.t = rand(4, 7); this.skill = 1; this.empty = 0; break; } if (this.t < 0) { this.empty++; this.guess.lerp(p.feet, 0.5); this.wide = 45; this.leave(false); break; } // nothing here: he works closer to you, a little every time
        return { want: 0, face: face + Math.sin(x.age * 0.3) * clamp(Math.atan(this.wide / Math.max(far, 60)), 0.1, 0.7), aim: 1 };
      case 'aim': this.kneel(x); if (this.gone > 14) { this.mode = 'watch'; this.t = rand(4, 10); break; } return this.shoot(dt, far);
    }
    return { want: 0, face, aim: 0.8 };
  }
  kneel(x) { if (this.fixed) x.crouchTo = 1; else x.lieTo = 1; }
  get glint() { return this.mode === 'aim' && (this.fixed || this.man.lie > 0.9) && this.man.sees; } // his scope is pointed straight at you
  shoot(dt, far) {
    const x = this.man, g = x.game, T = x.target, face = Math.atan2(T.x - x.pos.x, T.z - x.pos.z), out = { want: 0, face, aim: 1 }; if (!x.sees) { this.t = Math.max(this.t, 1.2); return out; }
    const off = Math.atan2(Math.sin(face - x.yaw), Math.cos(face - x.yaw)); if (this.t > 0 || x.aim < 0.95 || Math.abs(off) > 0.03) return out;
    // the shot: he allows for the drop, the wind as he reads it, and how you move. Every miss he sees teaches him
    const pos = x.muzzle(), load = `${x.arms.cal}/${x.ammo}`, d = pos.distanceTo(T), dir = V().subVectors(T, pos).normalize(), fl = flight(load, d, g.wind.across(dir)), side = V().set(-dir.z, 0, dir.x).normalize();
    const at = V().copy(T).addScaledVector(this.pace, d / CAL[load].v * rand(0.7, 1.2)).addScaledVector(side, -fl.drift * this.wind); at.y += fl.drop;
    const s = d * 0.0026 * this.skill * (1 + x.fear * 0.8 + x.body.shake * 1.6 + x.body.arm('right') + x.body.arm('left') * 0.6) * (x.lie > 0.5 ? 1 : this.fixed ? 1.4 : 2.5); at.addScaledVector(side, bell() * s).y += bell() * s;
    x.bang(pos, dir.subVectors(at, pos).normalize(), load); x.mag--; this.heard = { p: x.pos.clone(), far: d }; this.wind += (1 - this.wind) * 0.6; this.skill *= 0.6; this.shots++; this.t = rand(2.4, 4);
    if (x.lie > 0.5) for (let i = 0; i < 5; i++) g.fx.smoke.add(a.copy(pos).setY(pos.y - 0.2), { life: rand(0.9, 1.8), size: 0.3, grow: 2.2, color: [0.55, 0.5, 0.42], alpha: 0.55, v: b.copy(dir).multiplyScalar(rand(0.4, 2)).add(c.set(rand(-1, 1), rand(0.1, 0.6), rand(-1, 1))).clone() }); // dust off the ground
    if (this.shots >= this.max) this.leave(true); return out;
  }
}
