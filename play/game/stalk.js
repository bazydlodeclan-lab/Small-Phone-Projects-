// The Big Woods: twelve hunters somewhere in 2 square miles of forest. Half of them carry sniper rifles. Quiet for minutes, then a shot from far away
import * as THREE from 'three';
import { pick, rand, shuffle } from './core.js';
import { Hunt } from './sniper.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), q = new THREE.Quaternion();
const NEAR = 330, TRAIL = 3; // from how far a sniper goes to work, and how many are on your trail at the same time

export class Stalk {
  constructor(game, count = 12) {
    this.game = game; this.crew = true; this.wait = 0; this.check = 0; const w = game.world, p = game.player, M = w.map;
    const [, sx, sz, r] = this.home = pick(M.places.slice(1)), open = () => { for (let i = 0; i < 40; i++) { const at = this.on(sx + rand(-1, 1) * r, sz + rand(-1, 1) * r); if (at && !w.tall[w.cell(at)] && w.clear(b.copy(at).setY(at.y + 1.6), a.set(at.x + (M.heart[0] - at.x) * 0.02, at.y + 1.6, at.z + (M.heart[1] - at.z) * 0.02))) return at; } }, me = open() ?? V(w.spawn.x, w.spawn.y, w.spawn.z); p.spawnAt({ x: me.x, y: me.y, z: me.z, turn: Math.atan2(me.x - M.heart[0], me.z - M.heart[1]) * 180 / Math.PI }); // you start at another place every time, looking at the middle
    const far = q => Math.hypot(q[1] - me.x, q[2] - me.z), places = shuffle(M.places.filter(q => far(q) > 240)), first = [...places].sort((x, y) => far(x) - far(y)).slice(0, 2), spread = [...first, ...places.filter(q => !first.includes(q)), ...places];
    for (let i = 0, k = 0; i < count && k < 60; k++) { const [, x, z, r] = spread[k % spread.length], at = this.on(x + rand(-1, 1) * (r + 14), z + rand(-1, 1) * (r + 14)); if (!at || at.distanceTo(me) < 200) continue; this.add(at, i % 2 === 1); i++; }
    const up = shuffle([...M.roofs ?? []]).filter(r => { const d = Math.hypot(r[0] - me.x, r[1] - me.z); return d > 220 && d < 520; }).slice(0, 4); // snipers on the roofs
    for (const [x, z] of up) { const y = w.floor(x, 90, z, 90); if (y === null) continue; const s = this.add(V(x, y, z), true); s.perch = true; s.hunt = new Hunt(s, V(...M.places[0].slice(1, 2), y, M.places[0][2]).lerp(me, 0.6), 80, true); }
    this.total = this.men.length;
  }
  get men() { return this.game.squad.list.filter(x => x.rover); }
  get left() { return this.men.filter(x => !x.dead); }
  on(x, z) { const w = this.game.world, k = w.cell(a.set(x, w.map.height(x, z), z)); return k < 0 ? null : w.spot(k, V()); }
  add(at, sniper) {
    const x = this.game.squad.add(sniper ? 'fsb' : pick(['militia', 'fsb', 'fsb', 'swat']), at, sniper ? { look: 'gunman4', arms: 'svd', cloak: !this.game.world.map.town } : { arms: pick(['akm', 'ak74m', 'scarh', 'mp5']) });
    return Object.assign(x, { rover: true, sniper, wait: rand(2, 12), spare: 6, slow: 0, state: 'patrol' });
  }
  // ---------- Where they go: a few follow you, the rest walk from place to place ----------
  seek(x) {
    const w = this.game.world, p = this.game.player.feet, P = x.pos; let to, wide = 30;
    if (x.noise && this.game.time - x.noise.t < 60) { to = x.noise.at; wide = 25; if (P.distanceTo(to) < 40) x.noise = null; }
    else if (x.trail) { to = p; wide = 70; }
    else { if (!x.goal || Math.hypot(x.goal[1] - P.x, x.goal[2] - P.z) < x.goal[3] + 12) { if (x.goal && Math.random() < 0.5) { x.wait = rand(8, 25); x.goal = null; return null; } x.goal = pick(w.map.places); } to = a.set(x.goal[1], 0, x.goal[2]); wide = x.goal[3]; }
    const dx = to.x - P.x, dz = to.z - P.z, far = Math.hypot(dx, dz), hop = Math.min(far, 90), way = Math.atan2(dx, dz), off = Math.min(wide, 30 + far * 0.1); // a stretch at a time: working out the whole way at once takes too long
    for (let i = 0; i < 6; i++) { const t = way + (x.side ?? 1) * i * 0.45, at = this.on(P.x + Math.sin(t) * hop + rand(-1, 1) * off, P.z + Math.cos(t) * hop + rand(-1, 1) * off); if (at) return at; } // water ahead: around it, always the same way
    x.side = -(x.side ?? 1); return null;
  }
  hear(x, at) { if (!x.dead) x.noise = { at: at.clone(), t: this.game.time }; }
  update(dt) {
    const g = this.game, p = g.player; if (g.over) return; const left = this.left; if (!left.length) return g.won();
    for (const x of left) if (x.hunt?.glint && !g.world.night) g.fx.glint(x);
    if ((this.check -= dt) > 0) return; this.check = 1; const by = left.filter(x => !x.perch).sort((x, y) => x.pos.distanceToSquared(p.feet) - y.pos.distanceToSquared(p.feet)), on = g.stats.time > 25 ? TRAIL : 0; by.forEach((x, i) => { x.trail = i < on; });
    for (const x of by) if (x.sniper) { const d = x.pos.distanceTo(p.feet); // close enough: he lies down and looks for you through his scope
      if (!x.hunt && x.trail && d < NEAR && d > 90 && x.state === 'patrol') { x.path = []; x.hunt = new Hunt(x, a.copy(p.feet).add(V(rand(-70, 70), 0, rand(-70, 70))), 80); }
      else if (x.hunt && d > NEAR + 130) { x.hunt = null; x.lieTo = 0; x.state = 'patrol'; x.path = []; } }
  }
  killed(who) {
    const g = this.game; if (who.mate) return g.ui.say('Teammate down', who.body.cause ?? '', 3); if (!who.by?.mate) { g.stats.kills++; } const n = this.left.length, d = Math.round(who.pos.distanceTo(g.player.feet)); if (n) g.ui.say('Hunter down', `${d} m. ${n} left`, 3);
  }
  fell() { const g = this.game; g.over = 'lost'; g.ui.say(g.player.cause ?? '', `${this.total - this.left.length} of ${this.total} hunters down`, 2.6); setTimeout(() => g.ui.show('missions'), 2800); }
  text() { const g = this.game, l = this.left; if (!l.length) return 'All hunters down'; const x = l.reduce((x, y) => x.pos.distanceTo(g.player.feet) < y.pos.distanceTo(g.player.feet) ? x : y), d = x.pos.distanceTo(g.player.feet); return `${l.length} left. ${x.perch && d < 400 ? 'Watch the roofs' : d < 150 ? 'One is close' : `Tracks lead ${g.bearing(x.pos) === 'ahead' ? 'straight on' : g.bearing(x.pos) === 'behind' ? 'back' : g.bearing(x.pos)}, ${Math.round(d / 100) * 100} m`}`; }
  map(g, x, y, s) { // the woods from above: x, y is the top left corner, s the size in pixels
    const w = this.game.world, M = w.map, p = this.game.player, H = M.nav, at = (u, v) => [x + (u + H) / H / 2 * s, y + (v + H) / H / 2 * s], n = this.game.world.map.town ? 256 : 128;
    if (!this.chart) { const c = document.createElement('canvas'); c.width = c.height = n; const h = c.getContext('2d'), I = h.createImageData(n, n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = (i + 0.5) / n * 2 * H - H, v = (j + 0.5) / n * 2 * H - H, y = M.height(u, v), k = M.cover(u, v), t = M.pool && y < M.pool[4] ? [40, 78, 96] : M.town && M.bare(u, v) ? [226, 222, 210] : M.trails.on(u, v) ? M.town ? [92, 92, 96] : [206, 184, 140] : [132 - 78 * k + y * 0.4, 138 - 56 * k + y * 0.4, 84 - 44 * k + y * 0.3]; I.data.set([...t, 255], (j * n + i) * 4); } h.putImageData(I, 0, 0); h.fillStyle = '#fff4d8'; for (const [, u, v] of M.places) h.fillRect((u + H) / H / 2 * n - 2, (v + H) / H / 2 * n - 2, 4, 4); this.chart = c; }
    g.save(); g.beginPath(); g.roundRect(x, y, s, s, 8); g.clip(); g.drawImage(this.chart, x, y, s, s); const e = new THREE.Euler().setFromQuaternion(p.eyes.getWorldQuaternion(q), 'YXZ').y; g.translate(...at(p.feet.x, p.feet.z)); g.rotate(-e); g.fillStyle = '#ff5a40'; g.strokeStyle = '#000'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -8); g.lineTo(5.5, 6); g.lineTo(0, 3); g.lineTo(-5.5, 6); g.closePath(); g.fill(); g.stroke(); g.restore();
  }
}
