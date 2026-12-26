// The aim trainer: seven short drills with your own gun, levels that follow how good you are, and a coach that looks at every shot.
// It measures what decides whether real shots land: how fast you get there, where you miss, how still the gun is while you press, and if you wait too long
import * as THREE from 'three';
import { play, rand, clamp } from './core.js';

const RAD = Math.PI / 180, D = 10, WALL = 13, mid = (l, a, b) => a + (b - a) * (l - 1) / 9; // D = how far away the balls are, in metres
// size and speed go from level 1 to level 10, in degrees. par = the time one hit should take at that level
export const DRILLS = {
  snap:  { name: 'Fast aim', text: 'One ball. Hit it, find the next one', secs: 40, size: l => mid(l, 5, 1.6), wide: l => mid(l, 14, 30), par: (l, w, s) => 0.45 + 0.2 * Math.log2(w * 0.8 / s + 1) },
  dots:  { name: 'Precision', text: 'Small balls. Take your time, do not miss', secs: 45, size: l => mid(l, 1.8, 0.5), wide: () => 8, par: () => 2.2 },
  track: { name: 'Tracking', text: 'Keep the sight on the moving ball. No shooting', secs: 30, size: l => mid(l, 6, 2.5), wide: () => 22, speed: l => mid(l, 7, 32) },
  many:  { name: 'Switching', text: 'Four at once. Clear them all, in any order', secs: 40, size: l => mid(l, 4.5, 1.6), wide: l => mid(l, 12, 26), par: (l, w, s) => 0.4 + 0.17 * Math.log2(w * 0.6 / s + 1) },
  pairs: { name: 'Recoil', text: 'Three fast hits on every ball', secs: 40, size: l => mid(l, 4.5, 1.8), wide: l => mid(l, 10, 20), par: (l, w, s) => (0.45 + 0.2 * Math.log2(w * 0.8 / s + 1) + mid(l, 1, 0.6)) / 3 },
  moves: { name: 'Moving targets', text: 'The ball never stands still', secs: 40, size: l => mid(l, 5, 2.2), wide: () => 24, speed: l => mid(l, 7, 26), par: (l, w, s) => 0.65 + 0.2 * Math.log2(w * 0.8 / s + 1) },
  think: { name: 'Reaction', text: 'Orange: shoot at once. Blue: do not shoot', secs: 45, size: l => mid(l, 5, 2.6), wide: l => mid(l, 8, 18), stay: l => mid(l, 1.9, 0.9), par: (l, w, s) => 0.55 + 0.17 * Math.log2(w * 0.5 / s + 1) },
};
const IDS = Object.keys(DRILLS), KEY = 'shooter-aim', store = globalThis.localStorage, mean = l => l.reduce((s, x) => s + x, 0) / Math.max(1, l.length), round = (v, n = 1) => +v.toFixed(n);
export const SAVED = { d: {}, log: [], ...JSON.parse(store?.getItem(KEY) ?? '{}') };
export const levelOf = id => SAVED.d[id]?.l ?? 1;
export const setLevel = (id, l) => { (SAVED.d[id] ??= { l: 1, n: 0 }).l = clamp(l, 1, 10); keep(); };
const keep = () => store?.setItem(KEY, JSON.stringify(SAVED));
const known = () => IDS.filter(id => SAVED.d[id]?.r !== undefined);
export const rating = () => known().length ? Math.round(mean(known().map(id => SAVED.d[id].r))) : null; // only drills you have done count

// ---------- What to train ----------
export function plan() { // what you are worst at twice, then what you have not done the longest, so nothing gets rusty. Mixed drills stick better than one drill over and over
  const fresh = IDS.filter(id => SAVED.d[id]?.r === undefined); if (fresh.length) return fresh.slice(0, 4); // first find out how good you are at everything
  const weak = [...IDS].sort((a, b) => SAVED.d[a].r - SAVED.d[b].r), old = IDS.filter(id => id !== weak[0] && id !== weak[1]).sort((a, b) => SAVED.d[a].last - SAVED.d[b].last)[0]; return [weak[0], weak[1], old, weak[0]];
}
export function overall() { // the coach about everything so far
  const list = known(), fresh = IDS.length - list.length; if (!list.length) return ['Do every drill once. Then I know what you are good at and what to work on.'];
  const by = [...list].sort((a, b) => SAVED.d[a].r - SAVED.d[b].r), out = []; if (by.length > 1) out.push(`Strongest: ${DRILLS[by.at(-1)].name}. Weakest: ${DRILLS[by[0]].name}.`);
  const L = SAVED.log, now = L.slice(-7).map(x => x.all), then = L.slice(-21, -7).map(x => x.all); if (then.length >= 7) { const up = Math.round(mean(now) - mean(then)); out.push(up > 8 ? `You are getting better: up ${up} points.` : up < -8 ? `Down ${-up} points. Rest, then a level lower.` : 'You are holding steady. Try a level higher.'); }
  const tips = {}; for (const x of L.slice(-12)) if (x.tip) tips[x.tip] = (tips[x.tip] ?? 0) + 1; const [most, times] = Object.entries(tips).sort((a, b) => b[1] - a[1])[0] ?? []; if (times > 2 && HABITS[most]) out.push(`In ${times} of your last ${Math.min(12, L.length)} runs ${HABITS[most]}`);
  if (fresh) out.push(`${fresh} drill${fresh > 1 ? 's' : ''} left to try.`); return out;
}
const HABITS = { early: 'you shoot before the sight is there.', wait: 'you wait too long before you shoot.', jerk: 'the gun moves while you press the trigger.', over: 'you swing past the target.', short: 'you stop before the target.', side: 'your shots land to one side.', tired: 'you get worse near the end.', lag: 'you trail behind moving targets.', high: 'your follow-up shots go high.', blue: 'you shoot at blue.', slow: 'you react late.' };

// ---------- One run ----------
export class Aim {
  constructor(game) {
    this.game = game; this.root = new THREE.Group(); game.scene.add(this.root); const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#2b3338'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#3d484f'; g.lineWidth = 2; g.strokeRect(0, 0, 128, 128);
    const map = this.map = new THREE.CanvasTexture(c); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(26, 11); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(WALL, WALL, 11, 48, 1, true, Math.PI * 0.55, Math.PI * 0.9).translate(0, 5.2, 0), new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, fog: false })); this.root.add(wall);
    const ball = this.ball = new THREE.SphereGeometry(1, 24, 16); this.paint = { orange: new THREE.MeshBasicMaterial({ color: 0xff7a1a, fog: false }), blue: new THREE.MeshBasicMaterial({ color: 0x3aa0ff, fog: false }), green: new THREE.MeshBasicMaterial({ color: 0x6fe06f, fog: false }), hurt: new THREE.MeshBasicMaterial({ color: 0xffb884, fog: false }) };
    this.balls = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(ball, this.paint.orange); m.visible = false; this.root.add(m); return m; }); this.eye = new THREE.Vector3(); this.yaw = 0; this.list = []; this.trail = []; this.run = null;
    game.objective = () => { const r = this.run; return !r ? 'Pick a drill in the menu' : r.wait > 0 ? DRILLS[r.id].name : `${Math.ceil(r.secs - r.t)} s, ${r.id === 'track' ? `${Math.round(r.on / Math.max(0.1, r.t) * 100)}% on it` : `${r.hits} hits`}`; };
  }
  clear() { this.root.removeFromParent(); this.root.traverse(o => { o.geometry?.dispose(); }); this.map.dispose(); }
  begin(id, queue = []) {
    const p = this.game.player, e = new THREE.Euler().setFromQuaternion(p.eyes.getWorldQuaternion(new THREE.Quaternion()), 'YXZ'), touch = !!this.game.phone, l = levelOf(id), Q = DRILLS[id]; this.queue = queue; this.yaw = e.y; this.eye.copy(p.head); this.root.position.set(p.head.x, p.feet.y, p.head.z); this.root.rotation.y = this.yaw;
    this.run = { id, l, secs: Q.secs, size: Q.size(l), wide: Q.wide(l) * (touch ? 0.8 : 1), wait: 3.2, t: 0, hits: 0, on: 0, shots: [], times: [], lag: [], wrong: 0, late: 0, shown: 0, touch, par: (Q.par?.(l, Q.wide(l), Q.size(l)) ?? 1) * (touch ? 1.5 : 1) }; this.list = []; this.trail = []; this.at = [0, 0]; for (const b of this.balls) b.visible = false; this.result = null; this.game.ui.hide(); this.said = 0;
  }
  // ---------- Where the gun points, in degrees: right and up from the middle ----------
  sight() {
    const p = this.game.player, gun = p.hands.right.item?.type === 'grip' ? p.hands.right.item.gun : p.hands.left.item?.type === 'grip' ? p.hands.left.item.gun : null; if (!gun?.m) return null;
    return { gun, from: gun.world(new THREE.Vector3(0, gun.m[1] / 100 + gun.sightHeight, 0)), dir: new THREE.Vector3(0, 0, -1).applyQuaternion(gun.group.getWorldQuaternion(new THREE.Quaternion())) };
  }
  angles({ from, dir }) { // where that line meets the round wall of balls around you
    const o = from.clone().sub(this.eye), b = o.dot(dir), v = o.addScaledVector(dir, -b + Math.sqrt(Math.max(0, b * b - o.lengthSq() + D * D))).applyAxisAngle(UP, -this.yaw); return [Math.atan2(v.x, -v.z) / RAD, Math.asin(clamp(v.y / D, -1, 1)) / RAD];
  }
  trace(from, dir) { if (!this.run) return Infinity; const o = from.clone().sub(this.eye), b = o.dot(dir); return -b + Math.sqrt(Math.max(0, b * b - o.lengthSq() + D * D)); }
  // ---------- Balls ----------
  place(o) { const [x, y] = o.at, b = this.balls[o.i], k = Math.cos(y * RAD); b.position.set(Math.sin(x * RAD) * k * D, this.eye.y - this.root.position.y + Math.sin(y * RAD) * D, -Math.cos(x * RAD) * k * D); b.scale.setScalar(Math.tan(this.run.size / 2 * RAD) * D); b.material = o.blue ? this.paint.blue : o.left < o.need ? this.paint.hurt : this.paint.orange; b.visible = true; }
  put(i, more = {}) { // a new ball, not on top of another one and not where the last one was
    const r = this.run, w = r.wide, high = Math.min(w * 0.45, 12); let at; for (let n = 0; n < 60; n++) { at = [rand(-w, w), rand(-high * 0.7, high)]; const far = Math.hypot(at[0] - this.at[0], at[1] - this.at[1]); if (far > Math.min(w * 0.5, 9) && !this.list.some(o => Math.hypot(at[0] - o.at[0], at[1] - o.at[1]) < r.size * 1.8)) break; }
    const need = r.id === 'pairs' ? 3 : 1, o = { i, at, born: r.t, need, left: need, start: this.trail.at(-1)?.slice(1) ?? [0, 0], ...more }; if (r.id === 'moves') { const s = DRILLS.moves.speed(r.l), a = rand(-0.5, 0.5) + (at[0] > 0 ? Math.PI : 0); o.v = [Math.cos(a) * s, Math.sin(a) * s * 0.5]; } this.list.push(o); r.shown++; this.place(o); return o;
  }
  drop(o) { this.balls[o.i].visible = false; this.list = this.list.filter(x => x !== o); this.at = o.at; }
  next() {
    const r = this.run; if (r.id === 'many') { for (let i = 0; i < 4; i++) this.put(i); } else if (r.id !== 'think') this.put(0); else { r.pause = rand(0.5, 1.8); }
  }
  // ---------- The gun went off ----------
  fired(gun) {
    const r = this.run; if (!r || r.wait > 0 || r.id === 'track') return; const s = this.sight(); if (!s || s.gun !== gun) return; const at = this.angles(s), slack = gun.cat === 'shotgun' ? 0.7 : 0; let o = null, best = Infinity; // buckshot spreads a little
    for (const x of this.list) { const d = Math.hypot(at[0] - x.at[0], at[1] - x.at[1]); if (d < best) { best = d; o = x; } }
    if (!o) { r.shots.push({ t: r.t, empty: true }); return; } const hit = best <= r.size / 2 + slack, e = [at[0] - o.at[0], at[1] - o.at[1]], go = [o.at[0] - o.start[0], o.at[1] - o.start[1]], far = Math.hypot(...go), old = this.trail.find(x => x[0] > r.t - 0.1) ?? this.trail[0], first = !o.tried; o.tried = true;
    if (o.v) { const v = Math.hypot(...o.v); r.lag.push((e[0] * o.v[0] + e[1] * o.v[1]) / v); }
    r.shots.push({ t: r.t, e, hit, first, nth: o.need - o.left, blue: !!o.blue, along: far > 4 ? (e[0] * go[0] + e[1] * go[1]) / far : null, still: old && first ? Math.hypot(at[0] - old[1], at[1] - old[2]) : null, on: hit ? r.t - (o.on ?? r.t) : null });
    if (!hit) return; play('steel', { volume: 0.5, rate: o.blue ? 0.6 : 1.7 }); if (o.blue) { r.wrong++; this.drop(o); this.next(); return; }
    if (--o.left) { this.place(o); o.when = r.t; return; } r.hits++; r.times.push(r.t - o.born); this.drop(o); if (!this.list.length) this.next();
  }
  update(dt) {
    const r = this.run, g = this.game; if (!r) return; const s = this.sight();
    if (r.wait > 0) {
      if (!s) { r.wait = 3.2; if ((this.said -= dt) <= 0) { this.said = 4; g.ui.say('Take your gun', 'Then the drill starts', 4); } return; } const was = Math.ceil(r.wait); r.wait -= dt; const n = Math.ceil(r.wait);
      if (n < was || was === 4) { if (n > 0 && n < 4) { g.ui.say(`${n}`, DRILLS[r.id].text, 1.1); play('beep', { volume: 0.4 }); } else if (n <= 0) { play('beep', { volume: 0.7, rate: 1.5 }); if (r.id === 'track') this.course(0); else this.next(); } } return;
    }
    r.t += dt; if (s) { const at = this.angles(s); this.trail.push([r.t, ...at]); while (this.trail[0][0] < r.t - 0.4) this.trail.shift(); for (const o of this.list) { const on = Math.hypot(at[0] - o.at[0], at[1] - o.at[1]) <= r.size / 2; if (on) o.on ??= r.t; else o.on = undefined; } }
    if (r.id === 'track') this.follow(dt, s);
    if (r.id === 'moves') for (const o of this.list) { o.at = [o.at[0] + o.v[0] * dt, o.at[1] + o.v[1] * dt]; if (Math.abs(o.at[0]) > r.wide) o.v[0] = -Math.sign(o.at[0]) * Math.abs(o.v[0]); if (o.at[1] > 9 || o.at[1] < -6) o.v[1] = -Math.sign(o.at[1]) * Math.abs(o.v[1]); this.place(o); }
    if (r.id === 'think') { const o = this.list[0], stay = DRILLS.think.stay(r.l) * (r.touch ? 1.5 : 1); if (o && r.t - o.born > stay) { if (!o.blue) r.late++; this.drop(o); this.next(); } else if (!o && (r.pause -= dt) <= 0) this.put(0, { blue: rand() < 0.3 }); }
    if (r.t >= r.secs) this.finish();
  }
  course() { const r = this.run, k = DRILLS.track.speed(r.l) / 12; this.list = [{ i: 0, at: [0, 0], need: 1, left: 1 }]; r.waves = [[k * rand(0.55, 0.75), rand(6.28)], [k * rand(0.9, 1.3), rand(6.28)], [k * rand(0.5, 0.8), rand(6.28)]]; r.zero = null; }
  follow(dt, s) { // a smooth path that never repeats
    const r = this.run, o = this.list[0], [A, B, C] = r.waves, t = r.t, x = Math.sin(A[0] * t + A[1]) * 13 + Math.sin(B[0] * t + B[1]) * 5, y = Math.sin(C[0] * t + C[1]) * 5; r.zero ??= [x, y]; const ease = Math.exp(-t * 0.8), was = o.at; o.at = [x - r.zero[0] * ease, y - r.zero[1] * ease]; this.place(o);
    if (!s) return; const at = this.trail.at(-1), e = [at[1] - o.at[0], at[2] - o.at[1]], off = Math.hypot(...e), v = [(o.at[0] - was[0]) / dt, (o.at[1] - was[1]) / dt], fast = Math.hypot(...v); if (off <= r.size / 2) { r.on += dt; this.balls[0].material = this.paint.green; } if (fast > 3 && t > 1) { r.lag.push((e[0] * v[0] + e[1] * v[1]) / fast / fast * 1000); r.off = (r.off ?? 0) + off * dt; } // how many milliseconds you are ahead of the ball
  }
  // ---------- The coach ----------
  finish() {
    const r = this.run, g = this.game, Q = DRILLS[r.id]; this.run = null; for (const b of this.balls) b.visible = false; this.list = []; play('beep', { volume: 0.7 });
    const S = r.shots.filter(x => !x.empty), F = S.filter(x => x.first && !x.blue), acc = S.length ? S.filter(x => x.hit && !x.blue).length / r.shots.length : 0, one = F.length ? F.filter(x => x.hit).length / F.length : 0, avg = r.hits ? r.id === 'think' ? mean(r.times) : r.t / (r.hits * (r.id === 'pairs' ? 3 : 1)) : 0; let score;
    if (r.id === 'track') score = r.on / r.t * 100; else if (r.id === 'think') { const n = r.hits + r.wrong + r.late; score = n ? 100 * Math.max(0, 1 - (r.wrong * 1.5 + r.late) / n) * Math.min(1.1, r.par / Math.max(0.1, avg)) ** 0.7 * (0.6 + 0.4 * acc) * 0.9 : 0; }
    else if (r.id === 'dots') score = 100 * acc ** 1.3 * Math.min(1, r.par * 1.3 / Math.max(0.1, avg)) ** 0.5; else score = r.hits ? 85 * Math.min(1.4, r.par / avg) * (0.3 + 0.7 * acc) : 0;
    score = Math.round(clamp(score, 0, 100)); const tips = this.advice(r, S, F, acc, one, avg), was = SAVED.d[r.id]?.r, now = Math.max(100, 300 + 150 * r.l + (score - 70) * 8), d = SAVED.d[r.id] ??= { l: r.l, n: 0 }; // 70 is the mark for your level
    d.r = Math.round(was === undefined ? now : was + (now - was) * 0.35); d.n++; d.last = Date.now(); const top = Math.max(d.best?.[r.l] ?? 0, score), record = d.best?.[r.l] !== undefined && score > d.best[r.l]; (d.best ??= {})[r.l] = top; let step = 0; if (d.l === r.l) { if (score >= 80) step = Math.min(10 - r.l, score > 94 ? 2 : 1); else if (score < 40 && r.l > 1) step = -1; d.l += step; }
    SAVED.log.push({ t: Date.now(), id: r.id, l: r.l, score, r: d.r, all: rating(), tip: tips[0]?.k }); if (SAVED.log.length > 200) SAVED.log.shift(); keep();
    const facts = r.id === 'track' ? [`${Math.round(r.on / r.t * 100)}% of the time on the ball`, `${round((r.off ?? 0) / Math.max(1, r.t))} degrees off on average`] : [`${r.hits} hit${r.hits === 1 ? '' : 's'}, ${Math.round(acc * 100)}% of your shots`, r.hits ? r.id === 'pairs' ? `${round(avg, 2)} s for each hit` : `${round(avg, 2)} s for each ball. Goal ${round(r.par, 2)} s` : '', r.id === 'think' ? `${r.wrong} blue shot, ${r.late} too late` : F.length ? `First shot hits ${Math.round(one * 100)}%` : ''];
    this.result = { id: r.id, l: r.l, score, step, record, change: was === undefined ? null : d.r - was, facts: facts.filter(Boolean), tips, size: r.size, dots: S.filter(x => !x.blue).map(x => [...x.e, x.hit]) }; g.ui.say(`${score} points`, `${Q.name}, level ${r.l}`, 2.5); setTimeout(() => { if (this.game.trainer === this && !this.run) (g.ui.noteLeft = 0.01, g.ui.show('aim')); }, 1600);
  }
  advice(r, S, F, acc, one, avg) { // what cost you the most, the worst first. Each one with the number it comes from and what to do about it
    const out = [], say = (k, w, a, b) => out.push({ k, w, a, b }), half = r.size / 2, E = S.filter(x => !x.blue), all = E.map(x => x.e);
    if (r.id === 'track') { const ms = mean(r.lag), on = r.on / r.t; if (ms < -60) say('lag', -ms, `You trail ${Math.round(-ms)} ms behind the ball.`, 'Aim at its front edge, not at its middle.'); else if (ms > 60) say('over', ms, `You run ${Math.round(ms)} ms ahead of the ball.`, 'Let it lead you. Match its speed first.'); if (on < 0.6) say('jerk', 20, `On the ball ${Math.round(on * 100)}% of the time.`, 'Move your whole upper body, not only the wrist.'); if (!out.length) say('good', 1, 'Smooth. You stay with it.', 'Go up a level.'); return out; }
    if (E.length < 4) return [{ k: 'few', w: 1, a: 'Too few shots to say much.', b: 'Shoot more, also when you are not sure.' }];
    const mx = mean(all.map(e => e[0])), my = mean(all.map(e => e[1])), off = Math.hypot(mx, my), spread = Math.sqrt(mean(all.map(e => (e[0] - mx) ** 2 + (e[1] - my) ** 2))), side = [my > half * 0.25 ? 'high' : my < -half * 0.25 ? 'low' : '', mx > half * 0.25 ? 'right' : mx < -half * 0.25 ? 'left' : ''].filter(Boolean).join(' and '), still = mean(F.filter(x => x.still !== null).map(x => x.still)), wait = mean(E.filter(x => x.first && x.on !== null).map(x => x.on)), swing = E.filter(x => !x.hit && x.along !== null).map(x => x.along), n1 = E.filter(x => x.t < r.secs / 2), n2 = E.filter(x => x.t >= r.secs / 2), rate = l => l.filter(x => x.hit).length / Math.max(1, l.length);
    if (r.wrong) say('blue', r.wrong * 40, `You shot ${r.wrong} blue one${r.wrong > 1 ? 's' : ''}.`, 'See the colour first, then press.'); if (r.late > r.hits * 0.3) say('slow', r.late * 12, `${r.late} got away before you shot.`, 'Hold the gun up and look at the middle, not at the sight.');
    if (one < 0.6 && r.id !== 'pairs') say('early', (0.75 - one) * 150, `${Math.round((1 - one) * 100)}% of your first shots miss.`, 'Slow down until 8 of 10 hit. Speed comes after.');
    if (r.id === 'pairs') { const up = E.filter(x => x.nth > 0).map(x => x.e[1]), fst = E.filter(x => !x.nth).map(x => x.e[1]), d = mean(up) - mean(fst); if (up.length > 3 && d > half * 0.4) say('high', d / half * 60, `Shots after the first land ${round(d)} degrees higher.`, 'Grip harder with your left hand and wait for the sight to come back.'); }
    if (r.lag.length > 4 && r.id === 'moves') { const back = mean(r.lag); if (back < -half * 0.35) say('lag', -back / half * 60, `You shoot ${round(-back)} degrees behind the ball.`, 'Keep moving while you press. Do not stop the gun.'); }
    if (side && off > half * 0.35 && off > spread * 0.35) say('side', off / half * (off > spread * 0.7 ? 90 : 45), `Your shots land ${side} by ${round(off)} degrees.`, my < 0 && !r.touch ? 'Press with only your finger. Squeezing the whole hand pulls the gun down.' : 'Put the middle of the ball on the sight before you press.');
    if (!r.touch && still > Math.max(0.5, half * 0.7) && acc < 0.85) say('jerk', still / half * 30, `The gun moves ${round(still)} degrees in the last tenth of a second.`, 'Stop first. Then press softly, straight back.');
    if (swing.length > 3) { const m = mean(swing); if (m > half * 0.8) say('over', m / half * 28, `Most misses go past the ball, by ${round(m)} degrees.`, 'Look at the ball first. Then bring the gun to your eyes, slower at the end.'); else if (m < -half * 0.8) say('short', -m / half * 28, `Most misses stop ${round(-m)} degrees before the ball.`, 'Go all the way in one move. Then press.'); }
    if (acc > 0.88 && wait > 0.3 && r.id !== 'dots') say('wait', wait * 90, `You are on the ball ${round(wait, 2)} s before you shoot.`, 'Trust it. Shoot as soon as the sight touches the ball.');
    if (n1.length > 5 && n2.length > 5 && rate(n1) - rate(n2) > 0.2) say('tired', 35, `First half ${Math.round(rate(n1) * 100)}%, second half ${Math.round(rate(n2) * 100)}%.`, 'Rest your arms for a minute between runs.');
    if (!out.length) say('good', 1, acc > 0.85 ? 'Clean run. Nothing to fix.' : 'No single habit stands out.', acc < 0.7 ? 'Slow down a little until 8 of 10 hit.' : avg > r.par ? 'Now a little faster.' : 'Go up a level.'); return out.sort((a, b) => b.w - a.w).slice(0, 2);
  }
}
const UP = new THREE.Vector3(0, 1, 0);
