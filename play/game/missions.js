// What you have to do on each of the newer maps. These are added to the game object
import * as THREE from 'three';
import { load, play, rand, pick, shuffle } from './core.js';
import { Mover } from './world.js';
import { FULL } from './body.js';
import { FOES, BATTLE } from './data.js';
import { Course } from './course.js';
import { Aim } from './aim.js';
import { Hunt } from './sniper.js';
import { Stalk } from './stalk.js';
import { Match } from './versus.js';
import { Duel } from './friend.js';
import { Royale } from './royale.js';
import { tanks, drive } from './tanks.js';
import { dogfight, gunship } from './fly.js';
import { field } from './field.js';
import './quad.js';

export const MISSIONS = {
  // ---------- Breach: clear the building and bring the hostages out ----------
  async breach() {
    const B = this.world.map.building, y = B.floor; this.issued = { bomb1: 4, bomb1Kind: 'c4', bomb2: 3, bomb2Kind: 'flash' }; this.player.renew(); // breaching charges and flashbangs
    this.doors = await this.makeDoors(B.doors.map((d, i) => ({ ...d, locked: i === 0 ? rand() < 0.5 : rand() < (d.kind === 'doorsteel' ? 0.7 : 0.35) })));
    const spot = (r, gap = 0.9) => { for (let i = 0; i < 60; i++) { const v = new THREE.Vector3(Math.round(rand(r.x[0] + gap, r.x[1] - gap)), 0, Math.round(rand(r.z[0] + gap, r.z[1] - gap))), k = this.world.cell(v); if (k < 0) continue; this.world.spot(k, v); if (v.x < r.x[0] || v.x > r.x[1] || v.z < r.z[0] || v.z > r.z[1] || Math.abs(v.y - y) > 0.2 || this.squad.list.some(x => x.pos.distanceTo(v) < 1.5) || this.doors.some(d => d.at(v) < 1.3)) continue; return v; } return null; };
    const rooms = shuffle(B.rooms.filter(r => !/lobby|corridor/.test(r.name))), held = rooms.filter(r => r.z[1] < -10).slice(0, 2); // hostages are kept at the back
    for (const r of held) { const v = spot(r, 1.2); if (v) this.squad.add('hostage', v, { watch: rand(6.28) }); }
    for (const r of [...B.rooms, rooms[0], rooms[1], rooms[2]]) { // everyone waits in their room, most of them facing a door
      if (rand() < (held.includes(r) ? 0 : 0.18)) continue; const v = spot(r); if (!v) continue; const near = this.doors.reduce((m, d) => d.at(v) < m.at(v) ? d : m);
      const stay = rand() < 0.6, x = this.squad.add('thug', v, { look: 'gunman1', ...stay && { post: true, watch: Math.atan2(near.x - v.x, near.z - v.z) } }); x.roam = 7;
    }
    for (const [x, z] of [[-17, -12], [17, -9]]) { const k = this.world.cell(new THREE.Vector3(x, 0, z)); if (k >= 0) { const e = this.squad.add('thug', this.world.spot(k), { look: 'gunman1', arms: 'akm' }); e.roam = 8; } } // two outside
    const tied = this.squad.list.filter(x => x.kind === 'hostage'), bad = () => this.squad.alive.filter(x => x.kind !== 'hostage'), way = this.world.map.spawn;
    this.freed = x => { const left = tied.filter(t => t.tied).length; this.ui.say('Hostage free', left ? `${left} to go` : bad().length ? `${bad().length} hostile${bad().length > 1 ? 's' : ''} left` : '', 3); x.running = true; };
    this.everyFrame = () => { for (const x of tied) if (x.running && !x.body.down && bad().length === 0 && this.squad.pathsLeft > 0) { x.running = false; x.go(new THREE.Vector3(way[0] + rand(-3, 3), 0, way[1])); } if (!this.over && !bad().length && !tied.some(t => t.tied)) this.won(); }; // they stay down until it is quiet, then run outside
    this.objective = () => { const l = bad().length, t = tied.filter(x => x.tied).length; return [l && `${l} hostile${l > 1 ? 's' : ''}`, t && `${t} hostage${t > 1 ? 's' : ''} to free`].filter(Boolean).join(', ') || 'Clear'; };
  },

  tanks() { return tanks(this); },
  drive() { return drive(this); },
  dogfight() { return dogfight(this); },
  gunship() { return gunship(this); },
  field() { return field(this); },
  fast() { this.versus({ mode: pick(['1v1', '2v2', '3v3', 'tdm']), kills: 10, rounds: 2 }); },
  aim() { this.trainer = new Aim(this); }, // drills are picked in the menu

  // ---------- Shoot House: the same building with printed targets, against the clock ----------
  async house() {
    const B = this.world.map.building; this.doors = await this.makeDoors(B.doors.map(d => ({ ...d, locked: false }))); const C = this.course = new Course(this);
    await C.build(B.rooms, (r, gap) => { for (let i = 0; i < 60; i++) { const v = new THREE.Vector3(rand(r.x[0] + gap, r.x[1] - gap), 0, rand(r.z[0] + gap, r.z[1] - gap)), y = this.world.floor(v.x, B.floor + 1.2, v.z, 3); if (y === null || Math.abs(y - B.floor) > 0.1 || this.doors.some(d => d.at(v) < 1.4) || this.world.push(v.setY(B.floor), 1.9, 0.42)) continue; return v; } return null; });
    this.everyFrame = dt => C.update(dt); this.objective = () => C.clock < 0 ? 'The first door or shot starts the clock' : `${C.left} left. ${C.clock.toFixed(1)} s`;
  },

  // ---------- Subway Escort: hired gunmen stopped a train to get to a witness. Walk that person up to the street and to your car ----------
  async metro() {
    const w = this.world, p = this.player, v = new THREE.Vector3(), add = (x, y, z, o = {}, kind = 'thug') => { const k = w.cell(v.set(x, y, z)); if (k < 0) return null; const at = w.spot(k); if (Math.abs(at.y - y) > 1.5) return null; const e = this.squad.add(kind, at, o); e.roam = o.roam ?? 8; return e; };
    this.doors = await this.makeDoors(w.map.building.doors.map(d => ({ ...d, locked: d.kind === 'doorsteel' && rand() < 0.3 })));
    const car = pick([-38, -27, -5, 5, 27, 38]), man = add(car, 0, 3, { watch: rand(6.28), look: 'boss', vip: true }, 'hostage'); add(car + 2, 0, 3, { post: true, watch: Math.PI / 2, arms: 'mp5' }); add(car - 2, 0, 3, { post: true, watch: -Math.PI / 2 }); // two in the train with the witness
    for (const [x, z] of shuffle([[-32, 8], [-20, 6], [0, 6], [14, 8], [30, 7], [-30, -8], [-4, -7], [24, -8]]).slice(0, 5)) add(x, 0, z, { roam: 14 }); // platforms
    for (const [x, z] of shuffle([[-25, 1], [-12, -5], [-8, 4], [9, -6], [14, 6], [25, 0], [0, 10], [2, -9]]).slice(0, 5)) add(x, 4.5, z, { roam: 14 }); add(2, 4.5, 16, { post: true, watch: Math.PI, arms: 'mp5' }); add(-14, 4.5, -14.6, { post: true, watch: 0 }); // ticket hall, control room, newsstand
    for (const [x, z, watch] of [[-46, 7, -2.2], [-40, -7, -1.2]]) add(x, 9, z, { post: true, watch }); // two lookouts at the entrance
    const home = this.walkout(); let late = -1;
    this.freed = x => { this.vip = x; late = 14; const side = pick([-1, 1]); this.team.order = 'follow'; this.ui.say('Witness is with you', this.phone ? 'Witness button: wait or come' : 'Right stick in: wait or come. Hold and point: go there', 6); // more of them pull up on the street. They come down both ways
      for (const [a, b, kind, arms] of [[side * 47, 8, 'thug', 'mp5'], [side * 49, 6, 'thug'], [side * 48, 10, 'fsb'], [side * -47, -8, 'thug', 'akm'], [side * -49, -6, 'thug']]) { const e = add(a, 9, b, { arms, roam: 12 }, kind); if (e) e.late = true; } };
    this.everyFrame = dt => { const V = this.vip; if (this.over || !V || V.dead) return; if (late > 0 && (late -= dt) <= 0) { this.ui.say('More gunmen on the street', 'They are coming down', 4); for (const e of this.squad.alive) if (e.late) e.alert(v.copy(p.feet), true); } if (V.pos.distanceTo(home) < 7 && Math.min(p.feet.distanceTo(home), this.match?.rival?.pos.distanceTo(home) ?? 99) < 9) this.won(); };
  },
  walkout() { // where to walk the witness
    const w = this.world, p = this.player, [ex, ez] = w.map.exit, home = new THREE.Vector3(ex, w.floor(ex + 2, 12, ez) ?? 9, ez), up = q => q.y > p.feet.y + 2 ? ', above you' : q.y < p.feet.y - 2 ? ', below you' : '';
    this.objective = () => { const man = this.squad.list.find(x => x.kind === 'hostage'); if (!man) return ''; const V = man.tied ? null : man, q = V ? home : man.pos, far = `${Math.round(p.feet.distanceTo(q))} m ${this.bearing(q)}${up(q)}`; return V ? `Your car: ${far}${V.pos.distanceTo(p.feet) > 12 ? `. Witness ${Math.round(V.pos.distanceTo(p.feet))} m behind` : ''}` : `Witness on the train: ${far}`; }; return home;
  },

  // ---------- Bomb Threat: one of four rooms has a bomb. Find it and pull the detonators out before the clock runs out ----------
  async bomb() {
    const w = this.world, p = this.player, tmp = new THREE.Vector3(), eye = new THREE.Vector3(), spots = [];
    for (const apart of [28, 18, 10]) for (const k of shuffle([...w.free])) { // rooms far from you and from each other, with space around
      if (spots.length > 3) break; if (!w.tall[k % w.flat]) continue; const v = w.spot(k); if (v.distanceTo(p.feet) < 40 || w.clear(tmp.copy(v).setY(v.y + 1), eye.copy(v).setY(v.y + 4)) || spots.some(s => s.distanceTo(v) < apart) || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([x, z]) => w.cell(tmp.set(v.x + x, v.y, v.z + z)) < 0) || !w.path(p.feet, v).length) continue; spots.push(v);
    }
    this.crew(12, 30, ['thug'], 9); this.guards('thug'); for (const s of spots) for (let i = 0; i < 2; i++) { const k = w.cell(tmp.set(s.x + rand(-4, 4), s.y, s.z + rand(-4, 4))); if (k >= 0) { const v = w.spot(k); if (Math.abs(v.y - s.y) < 1 && v.distanceTo(s) > 1.2) this.squad.add('thug', v, { post: i === 0, watch: rand(6.28) }).roam = 5; } }
    const n = Math.floor(rand(spots.length)), turn = rand(6.28); if (this.match) this.match.plan = [spots.map(s => [s.x, s.y, s.z]), n, turn]; await this.device(spots, n, turn);
  },
  async device(spots, n, turn) {
    const w = this.world, p = this.player, tmp = new THREE.Vector3(), eye = new THREE.Vector3(), [crate, block] = await Promise.all([load('props/rifleboxes'), load('acc/c4')]);
    const at = spots[n], left = new Set(spots), bomb = new THREE.Group(), box = new THREE.Box3(), base = crate.scene.clone(true); let clock = 480, beep = 0, found = false, over = false;
    bomb.position.copy(at); bomb.rotation.y = turn; bomb.add(base); w.group.add(bomb); bomb.updateMatrixWorld(true); box.setFromObject(base); const top = box.max.y - at.y; w.movers.push(new Mover(new THREE.Box3().setFromObject(crate.scene), bomb.matrixWorld));
    for (let i = 0; i < 4; i++) { const o = block.scene.clone(true); o.position.set((i % 2 - 0.5) * 0.075, top + 0.001, (i >> 1) * 0.17 - 0.12); bomb.add(o); }
    const face = document.createElement('canvas'), g = face.getContext('2d'), skin = new THREE.CanvasTexture(face); face.width = 256; face.height = 96; skin.colorSpace = THREE.SRGBColorSpace;
    const dark = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.6 }), silver = new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.25, metalness: 0.9 }), put = (geo, mat, x, y, z) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); bomb.add(o); return o; };
    put(new THREE.BoxGeometry(0.15, 0.035, 0.07), dark, 0, top + 0.018, 0.17); const glass = put(new THREE.PlaneGeometry(0.12, 0.045).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: skin }), 0, top + 0.0365, 0.17);
    const show = () => { g.fillStyle = '#120202'; g.fillRect(0, 0, 256, 96); g.fillStyle = '#ff2a1a'; g.font = '700 82px monospace'; g.textAlign = 'center'; g.fillText(over ? '--:--' : `${Math.floor(clock / 60)}:${String(Math.floor(clock % 60)).padStart(2, '0')}`, 128, 76); skin.needsUpdate = true; }; show();
    this.wires = [[-0.0375, -0.12, 0xb01818], [0.0375, -0.12, 0x1d4fb0], [-0.0375, 0.05, 0xc9a21a]].map(([x, z, color], i) => {
      const cap = put(new THREE.CylinderGeometry(0.004, 0.004, 0.05, 10), silver, x, top + 0.06, z), wire = put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[x, 0.085, z], [x * 1.3, 0.13, z + 0.04], [x * 1.6, 0.07, (z + 0.15) / 2 + 0.03], [x * 0.8, 0.03, 0.137]].map(q => new THREE.Vector3(...q))), 24, 0.0016, 6), new THREE.MeshStandardMaterial({ color, roughness: 0.5 }), 0, top, 0);
      const W = { at: cap.localToWorld(new THREE.Vector3(0, 0.02, 0)), out: false, pull: (h, far) => {
        if (W.out || over) return; W.out = true; if (!far) this.match?.did?.('wire', i); cap.visible = false; wire.position.y -= 0.045; wire.scale.y = 0.5; play('switch', { volume: 0.9 }); h?.buzz?.(0.6, 60); const n = this.wires.filter(o => !o.out).length;
        if (n) this.ui.say(`${n} detonator${n > 1 ? 's' : ''} left`, '', 2); else { over = true; show(); this.won(); }
      } }; return W;
    });
    this.steal = (h, near) => { for (const W of this.wires) if (!W.out) near(h.pos.distanceTo(W.at), 0.1, () => W.pull(h)); };
    const boom = () => { if (over) return; over = true; this.blast('barrel', at.clone().setY(at.y + top)); this.fx.explode(at.clone().setY(at.y + 1), 3.2, 1); bomb.visible = false; this.wires = this.steal = null; this.lost('The bomb went off'); };
    this.boomed = (from, tnt) => { if (!over && from.distanceTo(tmp.copy(at).setY(at.y + top)) < 0.9 + 0.7 * Math.cbrt(tnt)) setTimeout(() => this.mission === 'bomb' && boom(), 60); }; // a grenade next to it sets it off
    const room = (s, far) => { if (!far) this.match?.did?.('room', spots.indexOf(s)); if (s === at) { if (!found) { found = true; this.ui.say('Bomb found', this.phone ? 'Pull the 3 detonators: orange button' : 'Pull the 3 silver detonators out of the blocks with your hand', 5); } } else if (left.delete(s)) this.ui.say('Nothing here', `${left.size} place${left.size > 1 ? 's' : ''} left`, 2.5); };
    if (this.match) this.match.deeds = { wire: i => this.wires?.[i]?.pull(null, true), room: i => spots[i] && room(spots[i], true), clock: t => { if (!this.match.host && t > 0 && t < 480) clock = t; } }; // the timer of whoever invited counts on both sides
    this.everyFrame = dt => {
      if (over || this.over || this.match?.wait > 0) return; clock -= dt; if ((beep -= dt) < 0) { beep += clock > 60 ? 1 : clock > 10 ? 0.5 : 0.2; play('beep', { at: tmp.copy(at).setY(at.y + top), volume: 1.6, far: 2.5 }); show(); if (this.match?.host) this.match.did('clock', clock); } if (clock <= 0) return boom();
      for (const s of left) if (!(s === at && found) && Math.hypot(s.x - p.feet.x, s.z - p.feet.z) < 5 && Math.abs(s.y - p.feet.y) < 1.6 && w.clear(p.head, eye.copy(s).setY(s.y + top + 0.3))) room(s);
    };
    this.objective = () => { const t = `${Math.floor(Math.max(0, clock) / 60)}:${String(Math.floor(Math.max(0, clock) % 60)).padStart(2, '0')}`, s = found ? at : [...left].reduce((x, y) => x.distanceTo(p.feet) < y.distanceTo(p.feet) ? x : y), up = Math.abs(s.y - p.feet.y) < 2 ? '' : s.y > p.feet.y ? ', upstairs' : ', downstairs'; return `${t}. ${found ? `Bomb, ${this.wires?.filter(W => !W.out).length ?? 0} to pull` : `${left.size} place${left.size > 1 ? 's' : ''} to check`}: ${Math.round(s.distanceTo(p.feet))} m ${this.bearing(s)}${up}`; };
  },

  // ---------- Versus: two teams, you and bots ----------
  royale() { this.match = new Royale(this); this.everyFrame = dt => this.match.update(dt); this.objective = () => this.match.text(); },
  ghost() { this.match = new Stalk(this, 10); this.everyFrame = dt => this.match.update(dt); this.objective = () => this.match.text(); },
  woods() { this.match = new Stalk(this); this.everyFrame = dt => this.match.update(dt); this.objective = () => this.match.text(); },
  friends() { this.match = new Duel(this); this.everyFrame = null; this.objective = () => this.match.text(); },
  versus(set) { this.match = new Match(this, set); this.everyFrame = dt => this.match.update(dt); this.objective = () => this.match.text(); },

  // ---------- Custom Battle: everything as you picked it on the menu ----------
  async battle() {
    const B = this.world.map.building, kinds = FOES[BATTLE.foes].slice(1); if (B?.doors) this.doors = await this.makeDoors(B.doors.map(d => ({ ...d, locked: rand() < 0.15 })));
    const w = this.world, [hx, hz] = w.map.heart ?? [0, 0], v = new THREE.Vector3(); if (w.map.wide) for (let i = 0; i < 200; i++) { // on the huge maps you start a short walk away, in the open
      const t = rand(6.283), d = rand(100, 135), x = hx + Math.sin(t) * d, z = hz + Math.cos(t) * d, k = w.cell(v.set(x, w.map.height(x, z), z)); if (k < 0 || w.tall[k]) continue; const s = w.spot(k); this.player.spawnAt({ x: s.x, y: s.y, z: s.z, turn: Math.atan2(s.x - hx, s.z - hz) * 180 / Math.PI }); break;
    }
    this.crew(Math.round(BATTLE.count * 0.4), 22, kinds, 5, true); // some of them wait in the buildings
    for (const gap of [7, 4, 2]) this.crew(BATTLE.count - this.squad.alive.length, 22, kinds, gap); // closer together only when the map is too small
    this.hunt();
  },

  // ---------- The Estate: a mob boss at home with his bodyguards ----------
  async estate() {
    const w = this.world, p = this.player, B = w.map.building, v = new THREE.Vector3(), on = (x, y, z) => { const k = w.cell(v.set(x, y, z)); return k < 0 ? null : w.spot(k); }, add = (x, y, z, o = {}, kind = 'thug') => { const at = on(x, y, z); if (!at) return null; const e = this.squad.add(kind, at, { look: 'suit', ...o }); e.roam = o.roam ?? 7; return e; };
    this.doors = await this.makeDoors(B.doors.map((d, i) => ({ ...d, locked: i === 0 ? rand() < 0.6 : d.kind === 'doorsteel' ? rand() < 0.4 : false })));
    const [bx, by, bz, watch, where] = pick([[12, 3.5, -5, -1.57, 'study'], [-10, 3.5, -8, 1.2, 'bedroom'], [-11, 0, -15, 0.6, 'game room'], [-11, 0, -27, 0.5, 'pool'], [-10, 0, -8, 0.6, 'living room']]);
    this.boss = add(bx, by, bz, { look: 'boss', arms: 'm9', boss: true, watch }); add(bx + 2, by, bz - 1, { arms: 'mp5', post: true, watch }); add(bx - 2, by, bz + 1, { arms: 'mp5', post: true, watch: watch + 2.5 }); // two who never leave his side
    for (const [x, y, z, face, arms] of [[-2, 0, 34, 0, 'mp5'], [2, 0, 35, 0.3, 'm9'], [-2, 0, 4, 0, 'm9'], [3, 3.5, 2, 0.3, 'mp5'], [0, 3.5, -11, 0, 'm9']]) add(x, y, z, { post: true, watch: face, arms }); // the gate, the front door, the balcony, the top of the stairs
    const out = shuffle([[-26, 0, 10], [26, 0, 20], [-12, 0, 24], [10, 0, 13], [-24, 0, -16], [32, 0, -12], [0, 0, -39], [12, 0, -25]]).slice(0, 6), rooms = shuffle([[-10, 0, -8], [8, 0, -8], [-7, 0, -18], [1, 0, -16], [13, 0, -14], [20, 0, -10], [0, 3.5, -16], [10, 3.5, -14], [-7, 3.5, -19], [6, 3.5, -7]]).filter(([x, y, z]) => Math.hypot(x - bx, z - bz) > 4 || y !== by).slice(0, 6);
    for (const [x, y, z] of out) add(x, y, z, { roam: 16 }); for (const [x, y, z] of rooms) add(x, y, z, rand() < 0.5 ? { post: true, watch: rand(6.28) } : {});
    for (const [x, z] of [[19, 9], [-7, -24]]) add(x, 0, z, { look: 'gunman1', roam: 9 }); // hired muscle in street clothes
    const [ex, ez] = w.map.exit; this.exit = new THREE.Vector3(ex, w.floor(ex + 2, 3, ez) ?? 0, ez); const up = q => Math.abs(q.y - p.feet.y) < 2 ? '' : q.y > p.feet.y ? ', upstairs' : ', downstairs';
    this.objective = () => this.leaving ? `Car: ${Math.round(p.feet.distanceTo(this.exit))} m ${this.bearing(this.exit)}` : `Boss: ${Math.round(p.feet.distanceTo(this.boss.pos))} m ${this.bearing(this.boss.pos)}${p.feet.distanceTo(this.boss.pos) < 30 ? up(this.boss.pos) : ''}`;
  },

  // ---------- Hijacked Ship: pirates with old rifles and no armor hold the crew of a cargo ship ----------
  async ship() {
    const w = this.world, p = this.player, B = w.map.building, v = new THREE.Vector3(), add = (x, y, z, o = {}, kind = 'thug') => { const k = w.cell(v.set(x, y, z)); if (k < 0) return null; const at = w.spot(k); if (Math.abs(at.y - y) > 1.5) return null; const e = this.squad.add(kind, at, o); e.roam = o.roam ?? 7; return e; };
    this.issued = { bomb1: 2, bomb1Kind: 'c4', bomb2: 3, bomb2Kind: 'flash' }; p.renew(); this.doors = await this.makeDoors(B.doors.map(d => ({ ...d, locked: d.kind === 'doorsteel' ? rand() < 0.35 : rand() < 0.15 })));
    const [mess, up] = [pick([[-5, 0, -42], [-5, 0, -47]]), pick([[-5, 3.5, -44], [5, 3.5, -38], [-5, 3.5, -49], [5, 7, -42], [-5, 7, -48]])]; for (const [x, y, z] of [mess, [mess[0] - 1.6, mess[1], mess[2]], up, [-5, 10.4, -47]]) add(x, y, z, { watch: rand(6.28) }, 'hostage'); // four of the crew
    const arms = () => pick(['akm', 'akm', 'akm', undefined]);
    for (const [x, z] of shuffle([[-9, 20], [9, 24], [0, 29], [-3, 14], [4, 14], [9, 5], [-9, 2], [2, -2], [-5, -17], [5, -17], [9, -14], [-9, -24]]).slice(0, 7)) add(x, 0, z, { arms: arms(), roam: 16 }); // on deck, between the containers
    for (const [x, y, z, watch, post] of [[2, 0, -33, 0, 1], [-3, 0, -34, 0.4, 0], [0, 0, -39, 0, 1], [mess[0] + 1.5, mess[1], mess[2] + 1.6, 1.6, 1], [5, 0, -41, -1.6, 0], [1, 3.5, -41, 0, 1], [up[0], up[1], up[2] + 1.8, rand(6.28), 1], [1, 7, -50, 3.1, 1], [9, 10.4, -38, 0, 1], [-9, 10.4, -39, 0, 1], [3, 10.4, -41, 3.1, 0], [-3, 10.4, -39, 0, 0], [4, 0, -55, 3.1, 0]]) if (rand() < 0.9) add(x, y, z, { arms: y > 0 && rand() < 0.3 ? 'm9' : arms(), ...post && { post: true, watch } });
    const crew = this.squad.list.filter(x => x.kind === 'hostage'), bad = () => this.squad.alive.filter(x => x.kind !== 'hostage'), near = l => l.reduce((x, y) => x.pos.distanceTo(p.feet) < y.pos.distanceTo(p.feet) ? x : y), where = x => `${Math.round(x.pos.distanceTo(p.feet))} m ${this.bearing(x.pos)}${x.pos.y > p.feet.y + 2 ? ', above you' : x.pos.y < p.feet.y - 2 ? ', below you' : ''}`;
    this.freed = () => { const left = crew.filter(t => t.tied).length; this.ui.say('Crew member free', left ? `${left} to go` : '', 3); };
    this.everyFrame = () => { if (!this.over && !bad().length && !crew.some(t => t.tied)) this.won(); };
    this.objective = () => { const b = bad(), t = crew.filter(x => x.tied); return b.length ? `${b.length} pirate${b.length > 1 ? 's' : ''}, ${t.length} crew. Nearest ${where(near(b))}` : t.length ? `${t.length} crew to free. ${where(near(t))}` : 'Clear'; };
  },

  // ---------- Hijacked Airliner: up the stairs and through the cabin, without hitting anyone in the seats ----------
  airport() {
    const w = this.world, p = this.player, v = new THREE.Vector3(), add = (x, y, z, o = {}, kind = 'thug') => { const k = w.cell(v.set(x, y, z)); if (k < 0) return null; const at = w.spot(k); if (Math.abs(at.y - y) > 1.5) return null; const e = this.squad.add(kind, at, o); e.roam = o.roam ?? 6; return e; }, F = 2.72;
    this.issued = { bomb2: 3, bomb2Kind: 'flash' }; p.renew();
    for (const [x, z, watch] of [[-12, 1, 0], [12, 1, 0]]) add(x, F, z, { post: true, watch, arms: pick(['mp5', 'm9']) }); // one behind each open door
    for (const [x, watch] of [[-9, 1.57], [pick([-5, -4, -3]), -1.57], [pick([1, 2, 3]), 1.57], [pick([7, 8]), -1.57]]) add(x, F, 0, { post: rand() < 0.6, watch, arms: pick(['m9', 'm9', 'mp5']) }); // walking the aisle
    add(-10, 0, 9, { post: true, watch: 0.8, arms: 'akm' }); add(14, 0, 9, { post: true, watch: 0.2, arms: 'mp5' }); // at the foot of both stairs
    for (const [x, z] of shuffle([[-18, -8], [2, -14], [-22, 8], [6, 14]]).slice(0, 2)) add(x, 0, z, { roam: 14, arms: pick(['akm', 'm9']) }); // on the ground around the plane
    const bad = () => this.squad.alive, near = () => bad().reduce((x, y) => x.pos.distanceTo(p.feet) < y.pos.distanceTo(p.feet) ? x : y);
    this.everyFrame = () => { if (!this.over && !bad().length) this.won(); };
    this.objective = () => { if (!bad().length) return 'Clear'; const x = near(), on = bad().filter(e => e.pos.y > 2).length; return `${bad().length} hijackers, ${on} on board. Nearest ${Math.round(x.pos.distanceTo(p.feet))} m ${this.bearing(x.pos)}`; };
  },

  // ---------- Overwatch: find one man in a camp, from a ridge almost 300 metres away ----------
  async valley() {
    const w = this.world, p = this.player, M = w.map, v = new THREE.Vector3(), add = (x, z, kind, o = {}) => { const k = w.cell(v.set(x, w.map.height(x, z), z)); if (k < 0) return null; const e = this.squad.add(kind, w.spot(k), o); e.roam = o.roam ?? 14; return e; };
    const n = Math.floor(rand(M.camps.length)), [name, cx, cz, wide] = M.camps[n], stops = M.stops[n], [sx, sz] = pick(M.starts.filter(s => s[2] === n)); // he is at a different camp every time, and you lie on the ridge across from it
    const me = w.spot(w.cell(v.set(sx, M.height(sx, sz), sz))); p.spawnAt({ x: me.x, y: me.y, z: me.z, turn: Math.atan2(sx - cx, sz - cz) * 180 / Math.PI });
    let at = Math.floor(rand(stops.length)); const [bx, bz] = stops[at];
    this.boss = add(bx, bz, 'thug', { look: 'boss', arms: 'm9', boss: true, watch: rand(6.28) }); const men = [add(bx + 1.5, bz + 1.5, 'swat', { post: true }), add(bx - 1.6, bz + 1, 'swat', { post: true })]; // his two bodyguards go where he goes
    this.guards('fsb'); for (const [x, z] of [[-0.35, 0.5], [0, 0.55], [0.38, 0.45], [0, 0.75]]) add(cx + x * wide, cz + z * wide, 'fsb', { post: true, watch: 0 });
    for (let i = 0; i < 8; i++) { const t = i * 0.785 + rand(0.6), d = wide * rand(0.2, 0.6); add(cx + Math.sin(t) * d, cz + Math.cos(t) * d, pick(['militia', 'fsb', 'fsb'])); }
    for (const [i, c] of M.camps.entries()) if (i !== n) for (let j = 0; j < 4; j++) add(c[1] + rand(-0.4, 0.4) * c[3], c[2] + rand(-0.4, 0.4) * c[3], pick(['militia', 'fsb'])); // the other camps are not empty
    for (const f of shuffle([0.3, 0.45, 0.6]).slice(0, 2)) for (const o of [-1.5, 1.5]) add(cx + (sx - cx) * f + 60 * (f - 0.45) * 6 + o, cz + (sz - cz) * f, 'fsb', { roam: 34 }); // two pairs walk the slope below you
    const [ex, ez] = M.cars[n]; this.exit = new THREE.Vector3(ex, w.floor(ex, 400, ez, 500) ?? 0, ez); let stay = rand(8, 16);
    this.everyFrame = dt => { const b = this.boss; if (b.dead || b.state !== 'guard' || b.path?.length || (stay -= dt) > 0) return; const s = (at + 1 + Math.floor(rand(stops.length - 1))) % stops.length, to = v.set(stops[s][0], 0, stops[s][1]); if (!b.go(to)) return; at = s; stay = rand(14, 30); b.watch = rand(6.28); men.forEach((m, i) => { if (m && !m.dead && m.state === 'guard') m.path = b.path.map(q => q.clone().add(new THREE.Vector3(i ? 1.3 : -1.3, 0, 0.9))); }); };
    this.objective = () => this.leaving ? `Pickup truck: ${Math.round(p.feet.distanceTo(this.exit))} m ${this.bearing(this.exit)}` : `Man in the suit, ${name.toLowerCase()}: ${Math.round(p.feet.distanceTo(this.boss.pos))} m ${this.bearing(this.boss.pos)}`;
  },

  // ---------- Sniper Duel: you and one enemy sniper in the same valley ----------
  duel() {
    const w = this.world, p = this.player, M = w.map, v = new THREE.Vector3(), put = (x, z) => { const k = w.cell(v.set(x, M.height(x, z), z)); return k < 0 ? null : w.spot(k); }; let me = null, far = [];
    for (let n = 0; n < 40 && !far.length; n++) { // you start somewhere else every time, anywhere in the valley
      me = put(rand(-900, 900), rand(-420, 700)); if (!me || Math.abs(M.height(me.x, me.z) - me.y) > 0.6) continue;
      for (let i = 0; i < 60 && far.length < 6; i++) { const t = rand(6.283), d = rand(260, 480), s = put(me.x + Math.sin(t) * d, me.z + Math.cos(t) * d); if (s && Math.abs(M.height(s.x, s.z) - s.y) < 0.6 && w.path(s, me).length) far.push(s); }
    }
    const spot = pick(far), x = this.squad.add('fsb', spot, { look: 'gunman4', arms: 'svd', cloak: true }), first = spot.clone(); p.spawnAt({ x: me.x, y: me.y, z: me.z, turn: Math.atan2(me.x - spot.x, me.z - spot.z) * 180 / Math.PI + rand(-30, 30) }); x.hunt = new Hunt(x, me.clone().add(v.set(rand(-60, 60), 0, rand(-60, 60))), 70); x.spare = 9;
    this.everyFrame = () => { if (x.dead && !this.over) this.won(); if (x.hunt?.glint && !this.world.night) this.fx.glint(x); };
    this.objective = () => { const h = x.hunt?.heard ?? null; return h ? `Last shot: ${this.bearing(h.p)}, about ${Math.round(h.far / 50) * 50} m` : `Enemy sniper last seen ${this.bearing(first)}, about ${Math.round(p.feet.distanceTo(first) / 100) * 100} m`; };
  },

  // ---------- Night Raid: steal a laptop in the dark ----------
  async night() {
    const w = this.world;
    this.crew(13, 45, ['fsb', 'fsb', 'swat']); this.guards('swat'); for (const [x, z, watch] of [[8, -24, 4.6], [2, -19.5, 5.6]]) this.squad.add('swat', new THREE.Vector3(x, w.floor(x, 5.4, z) ?? 3.6, z), { post: true, watch }); // two stay upstairs with it
    await this.laptop();
  },
  async laptop() {
    const w = this.world, p = this.player, home = this.exit = new THREE.Vector3(w.spawn.x, w.spawn.y, w.spawn.z), [desk, pc] = await Promise.all([load('props/desk'), load('props/laptop')]);
    const table = desk.scene.clone(true), box = new THREE.Box3(); table.position.set(10, w.floor(10, 5.4, -27.3) ?? 3.6, -27.3); w.group.add(table); table.updateMatrixWorld(true); box.setFromObject(table); w.movers.push(new Mover(box, new THREE.Matrix4()));
    const loot = this.loot = pc.scene.clone(true); loot.position.set(10, w.hit(new THREE.Vector3(10, 5.6, -27.3), new THREE.Vector3(0, -1, 0), 3)?.point.y ?? 4.35, -27.3); this.scene.add(loot);
    const take = who => { this.leaving = true; loot.visible = false; this.ui.say(who ? `${who} has the laptop` : 'Laptop in your pack', 'Get back to where you started', 5); }; if (this.match) this.match.deeds = { loot: () => take(this.match.name) };
    this.steal = (h, near) => { if (!this.leaving) near(h.pos.distanceTo(loot.position), 0.3, () => { take(); this.match?.did?.('loot'); play('velcro', { volume: 0.8 }); h.buzz?.(0.6, 80); }); };
    this.objective = () => this.leaving ? `Get out: ${Math.round(p.feet.distanceTo(home))} m ${this.bearing(home)}` : `Laptop: ${Math.round(p.feet.distanceTo(loot.position))} m ${this.bearing(loot.position)}${p.feet.distanceTo(loot.position) < 25 && p.feet.y < 2.4 ? ', upstairs' : ''}`;
  },

  // ---------- Hold Out: waves attack the gate until you go down ----------
  hold() {
    const p = this.player, w = this.world, S = this.stats, look = new THREE.Vector3(), eye = new THREE.Vector3(), to = new THREE.Vector3();
    this.crate = new THREE.Vector3(1, (w.floor(1, 3, 33) ?? 0) + 0.25, 33); this.restocked = true; S.wave = 0; let rest = 12, wait = 0, left = 0, nudge = 0;
    const from = side => { // a spot outside the wall, or at one of the gaps behind you, that you can't see right now
      const [x0, x1, z0, z1] = side ? pick([[-15, -10, -52, -47], [54, 62, 12, 22], [-64, -54, -8, 2]]) : [-52, 52, 62, 86]; let best = null;
      p.eyes.getWorldDirection(look);
      for (let i = 0; i < 40; i++) {
        const k = w.cell(to.set(rand(x0, x1), 0, rand(z0, z1))); if (k < 0) continue; const v = w.spot(k); eye.copy(v).y += 1.6;
        if (this.match?.rival && w.clear(this.match.rival.head, eye)) continue; if (!w.clear(p.head, eye)) return v; if (to.subVectors(v, p.head).normalize().dot(look) < 0.35) best ??= v;
      }
      return best;
    };
    const next = () => { S.wave++; left = Math.min(3 + 2 * S.wave, 24); wait = 0; const dead = this.squad.list.filter(x => x.dead); for (const x of dead.slice(0, Math.max(0, dead.length - 10))) this.squad.drop(x); if (S.wave > +(localStorage.getItem('shooter-best') ?? 0)) localStorage.setItem('shooter-best', S.wave); this.ui.say(`Wave ${S.wave}`, S.wave === 3 ? 'They are coming from behind you too' : '', 3); };
    this.everyFrame = dt => {
      if (this.over) return; const alive = this.squad.alive.length; S.rest = Math.max(0, Math.ceil(rest));
      if (rest > 0) { rest -= dt; if (rest <= 0) next(); return; }
      if (left && (wait -= dt) <= 0 && alive < 12) {
        const v = from(S.wave > 2 && rand() < 0.35); wait = v ? rand(0.4, 2.2) : 0.3;
        if (v) { const r = rand(), x = this.squad.add(S.wave > 4 && r < 0.12 * (S.wave - 4) ? 'swat' : S.wave > 2 && r < 0.12 * S.wave ? 'fsb' : S.wave > 1 && r < 0.75 ? 'militia' : 'thug', v); x.alert(to.copy(p.feet), true); left--; }
      }
      if ((nudge -= dt) <= 0) { nudge = 9; for (const x of this.squad.alive) if (x.state === 'guard' || x.state === 'search' && !x.path?.length) x.alert(to.copy(p.feet).add(eye.set(rand(-7, 7), 0, rand(-7, 7))), true); } // they know where you are and keep coming
      if (!left && !alive) { rest = 25; this.restocked = false; this.match?.beat?.(); this.ui.say(`Wave ${S.wave} beaten`, 'Grab the ammo box behind you to restock. 25 seconds', 5); }
    };
    this.objective = () => rest > 0 ? `Wave ${S.wave + 1} in ${Math.ceil(rest)} s${this.restocked ? '' : '. Restock: ammo box ' + this.bearing(this.crate)}` : `Wave ${S.wave}: ${left + this.squad.alive.length} left`;
  },
  restock(h) { // full pouches, new dressings and a bag of blood
    if (this.restocked) { this.ui.say('Empty', 'It is filled again after the next wave', 2); return; }
    this.restocked = true; const p = this.player, L = p.life, old = p.wear; p.wear = { ...old, mags: { ...this.wear.mags }, bombs: { ...this.wear.bombs } }; L.wear = p.wear; for (const s in p.guns) p.fill(s);
    L.restock(); L.blood = Math.min(FULL, L.blood + 1000); if (L.hp !== undefined) { L.hp = 100; L.shield = L.most; } h.buzz?.(0.5, 80); play('velcro', { volume: 0.9 }); this.ui.say('Restocked', 'Ammo, grenades, dressings and a bag of blood', 3);
  },

  // ---------- Beach landing: blow up three stockpiles, then back to the boat ----------
  async beach() {
    const p = this.player; this.issued = { bomb1: 3, bomb1Kind: 'c4' }; p.renew(); // everyone on this boat carries three breaching charges
    this.crew(13, 34, ['militia', 'militia', 'fsb']); this.guards('militia'); await this.stock();
    for (const c of this.caches) for (let i = 0; i < 2; i++) { const k = this.world.cell(new THREE.Vector3(c.at.x + rand(-5, 5), 0, c.at.z + rand(-5, 5))); if (k >= 0) this.squad.add('fsb', this.world.spot(k), {}); }
  },
  async stock() {
    const p = this.player, [boxes, crate] = await Promise.all([load('props/rifleboxes'), load('props/milcrate')]); this.caches = [];
    for (const [x, z, turn] of this.world.map.caches) {
      const group = new THREE.Group(), y = this.world.floor(x, 3.2, z) ?? 0; group.position.set(x, y, z); group.rotation.y = turn * Math.PI / 180;
      for (const [m, u, v, t, h = 0] of [[boxes, -0.62, 0, 0], [boxes, 0.64, 0.06, 3.1], [boxes, 0, 0.02, 0.12, 0.8], [crate, 0.1, 0.95, 0.4]]) { const o = m.scene.clone(true); o.position.set(u, h, v); o.rotation.y = t; group.add(o); o.traverse(s => { if (s.isMesh) { s.castShadow = false; s.receiveShadow = true; } }); }
      this.scene.add(group); group.updateMatrixWorld(true);
      const solid = new Mover(new THREE.Box3(new THREE.Vector3(-1.2, 0, -0.38), new THREE.Vector3(1.2, 1.55, 1.3)), group.matrixWorld); this.world.movers.push(solid);
      this.caches.push({ group, solid, at: new THREE.Vector3(x, y + 0.7, z) });
    }
    this.boomed = (from, tnt) => { for (const c of this.caches) if (!c.done && c.at.distanceTo(from) < 1.6 + 2 * Math.cbrt(tnt)) { c.done = true; setTimeout(() => this.mapId === 'beach' && this.cooked(c), 180); } }; // the blast sets off what is inside
    const [ex, ez] = this.world.map.exit; this.exit = new THREE.Vector3(ex, this.world.floor(ex, 60, ez) ?? 0, ez);
    this.objective = () => {
      if (this.leaving) return `Boat: ${Math.round(p.feet.distanceTo(this.exit))} m ${this.bearing(this.exit)}`;
      const left = this.caches.filter(c => !c.done); if (!left.length) return 'All stockpiles destroyed'; const n = left.reduce((x, y) => x.at.distanceTo(p.feet) < y.at.distanceTo(p.feet) ? x : y); return `${left.length} stockpile${left.length > 1 ? 's' : ''} left. ${Math.round(n.at.distanceTo(p.feet))} m ${this.bearing(n.at)}`;
    };
  },
  cooked(c) { // a stockpile goes up, then rounds keep popping in the fire
    c.group.removeFromParent(); this.world.movers = this.world.movers.filter(m => m !== c.solid); this.blast('barrel', c.at.clone()); for (let i = 1; i < 4; i++) setTimeout(() => this.caches?.includes(c) && this.blast('gas', c.at.clone().add(new THREE.Vector3(rand(-1.4, 1.4), 0.2, rand(-1.4, 1.4)))), i * rand(260, 620));
    for (let i = 0; i < 26; i++) setTimeout(() => this.caches?.includes(c) && play('shot', { at: c.at, volume: rand(0.2, 0.5), rate: rand(1.2, 1.6), far: 9 }), 900 + rand(9000));
    const left = this.caches.filter(x => !x.done).length;
    if (left) this.ui.say('Stockpile destroyed', `${left} to go`, 4); else if (!this.over && !this.leaving) { this.leaving = true; this.ui.say('All stockpiles destroyed', 'Get back to the boat', 6); }
  },
};
