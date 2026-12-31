// Starts the game, runs the missions and draws every frame
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import { DEFAULT, GUNS, MAPS, ARENAS, WEAR, GEAR, RULES, myRules, useRules } from './data.js';
import { strike } from './body.js';
import { LOOK } from './looks.js';
import { World } from './world.js';
import { Effects, DIM } from './fx.js';
import { Lights, Goggles } from './night.js';
import { HEAT, gain } from './thermal.js';
import { Gun, scopePicture, SCOPE_VIEW } from './guns.js';
import { Squad } from './enemies.js';
import { Team } from './mates.js';
import { Wind } from './wind.js';
import { Player } from './player.js';
import { UI } from './ui.js';
import { Range } from './range.js';
import { Ground } from './ground.js';
import { MISSIONS } from './missions.js';
import { Coop } from './coop.js';
import { makeDoors } from './doors.js';
import { Tutorial } from './tutorial.js';
import { skyAt, lampAt, lightNear, fade, flare } from './light.js';
import { Phone } from './phone.js';
import { Rides } from './rides.js';
import { Yard } from './yard.js';
import './fly.js';
import { Friends } from './net.js';
import { clock } from './speed.js';
import { setup, play, startAudio, hush, setEars, rand, shuffle, pick, clamp } from './core.js';

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight); renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.62;
setup(renderer); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); renderer.xr.setFoveation(1);
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.03, 10000), pageCam = camera.clone();
addEventListener('resize', () => { if (renderer.xr.isPresenting || game.phone) return; pageCam.aspect = innerWidth / innerHeight; pageCam.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Quaternion();
const copy = o => JSON.parse(JSON.stringify(o));

const game = {
  renderer, scene, camera, time: 0, frame: 0, stats: { shots: 0, hits: 0, kills: 0, heads: 0, time: 0 }, fps: { now: 0, low: 0 }, targets: [], doors: [], rides: [], mission: null, over: null,
  kit: copy(DEFAULT), wear: copy(WEAR), late: localStorage.getItem('shooter-late') === '1', mates: +(localStorage.getItem('shooter-mates') ?? 0), // late: play every mission at night
  resetKit() { this.kit = copy(DEFAULT); this.wear = copy(WEAR); this.saveKit(); for (const s in this.kit) this.equip(s); },
  saveKit() { if (this.tutorial) return; localStorage.setItem('shooter-kit', JSON.stringify(this.kit)); localStorage.setItem('shooter-gear', JSON.stringify(this.wear)); },
  async equip(slot) {
    if (this.match?.free && slot !== 'side') return; // Battle Royale: only what you find
    const turn = (this.order ??= {})[slot] = (this.order[slot] ?? 0) + 1, kit = this.kit[slot], gun = kit && await new Gun(kit.id, kit, slot).build(), p = this.player; if (this.order[slot] !== turn) return; // a newer choice came in while loading
    p.guns[slot]?.remove(); delete p.guns[slot]; p.lastLong = null; if (gun) { p.guns[slot] = gun; gun.group.visible = !this.ui.flat; scene.add(gun.group); } p.fill(slot);
  },
  clock() { const t = this.stats.time; return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`; },

  // ---------- Missions ----------
  async start(id, tutorial) {
    if (this.loading) return;
    const before = this.mission ?? 'range'; this.loading = true; this.failed = false; if (this.ui.open) this.ui.draw();
    try { await this.load(id, tutorial); } catch (e) { // the internet dropped: back to where you were, whose files are already here
      console.error(e); for (;;) try { await this.load(before); break; } catch { await new Promise(go => setTimeout(go, 3000)); }
      this.failed = true; this.ui.show('missions');
    }
  },
  async load(id, tutorial) {
    Rides.clear(this); this.squad.clear(); this.fx.clear(); for (const t of this.targets) t.group.removeFromParent(); this.targets = [];
    this.range?.clear(); this.range = null; this.yard?.clear(); this.yard = null; this.course?.clear(); this.course = null; this.trainer?.clear(); this.trainer = null; this.tutorial?.stop(); this.tutorial = null;
    const pair = this.pair; this.pair = null; // a mission together with a friend
    useRules(tutorial ? { ...myRules(), health: 'body', heal: false } : id === 'friends' || pair ? this.net.duel.rules : null);
    if (id === 'fast') MAPS.fast.map = pick(ARENAS.filter(m => m !== MAPS.fast.map)); const on = MAPS[id].map ?? id; const night = !!(MAPS[id].night || this.late && !tutorial && id !== 'aim'); await this.world.build(on, MAPS[id].spawn, night); await this.lights.build(this.world.group); DIM.value = night ? 0.07 : 1; await this.squad.ready();
    this.wind.start(on); this.mapId = on; this.mission = id; if (this.sharp) Object.assign(this.sharp, { now: Math.min(1, this.sharp.now + 0.1), slow: 0, wait: 0, stuck: false }); // every mission may try a sharper picture again
    this.over = null; this.stats = { shots: 0, hits: 0, kills: 0, heads: 0, time: 0 }; this.leaving = false; this.boss = null; this.match?.stop?.(); this.vip = this.match = null; this.boomed = null; this.caches?.forEach(c => c.group.removeFromParent()); this.caches = null; this.doors.forEach(d => d.remove()); this.doors = []; this.everyFrame = null; this.issued = null; this.crate = null; this.fps.low = 0; this.warm = 3;
    if (tutorial) this.tutorial = new Tutorial(this);
    this.player.spawnAt(this.world.spawn); this.goggles.reset(); this.ground.clear(); this.objective = null; this.loot?.removeFromParent(); this.loot = this.steal = this.wires = null;
    for (const s in this.kit) await this.equip(s); this.player.renew();
    if (id === 'range') await this.training(tutorial); else { if (pair) this.match = new Coop(this); if (!pair || pair.host) await this[id](); else await { beach: this.stock, night: this.laptop, metro: this.walkout }[id]?.call(this); // your friend's device brings the people, yours only the things
      this.team.bring(tutorial || pair && !pair.host || this.course || this.trainer || id === 'duel' || id === 'versus' || id === 'fast' || id === 'friends' || id === 'royale' || MAPS[id].alone ? 0 : this.mates); if (!pair) await Rides.place(this, id); }
    if (night) setTimeout(() => { const w = this.player.wear; if (this.mission === id && !this.over) this.ui.say(this.phone ? 'Night vision button, top right' : 'Grip at your forehead', w.helmet === 'none' || w.nvg === 'none' ? 'You left your night vision goggles at home' : 'Flips your night vision goggles down', 6); }, 7000);
    if (this.team.men.length && !localStorage.getItem('shooter-team')) setTimeout(() => { if (this.mission === id && !this.over) { localStorage.setItem('shooter-team', 1); this.ui.say(this.phone ? 'Team button, on the left' : 'Press the right stick in', 'Your team waits or follows. Hold it and point: they go there', 7); } }, night ? 14000 : 7500);
    this.ui.hide(); this.loading = false;
    if (tutorial) this.tutorial.begin(); else if (!this.ui.flat) this.ui.say(MAPS[id].name, MAPS[id].text, 6);
  },
  crew(count, minAway, kinds, gap = 7, indoors = false) { // spreads soldiers over the map, away from you and each other
    const w = this.world, cells = shuffle([...w.free]), used = this.squad.list.map(x => x.pos), me = this.player.feet, [hx, hz] = w.map.heart ?? [0, 0];
    for (const k of cells) {
      if (indoors && !w.tall[k % w.flat]) continue;
      if (count <= 0) break;
      const p = w.spot(k); if (Math.abs(p.x - hx) > (/compound|desert/.test(this.mapId) ? 47 : 66) || Math.abs(p.z - hz) > (/compound|desert/.test(this.mapId) ? 41 : 60) || this.mapId === 'beach' && p.z > 24) continue;
      if (p.distanceTo(me) < minAway || used.some(u => u.distanceTo(p) < gap)) continue;
      if (p.distanceTo(me) < 80 && w.clear(b.copy(p).setY(p.y + 1.6), c.copy(me).setY(me.y + 1.6))) continue; // nobody is already looking at you when you arrive
      used.push(p); count--; this.squad.add(pick(kinds), p);
    }
  },
  guards(kind) { for (const [x, z, top = 60, watch] of this.world.map.posts) { const y = this.world.floor(x, this.world.map.height(x, z) + top, z); if (y !== null) this.squad.add(kind, a.set(x, y, z), { post: true, watch, arms: kind === 'thug' ? 'akm' : undefined }); } }, // lookouts always have a rifle
  compound() {
    this.crew(20, 30, ['militia']); this.guards('militia'); // a warlord: fighters with old AKs, only his bodyguards are real soldiers
    const [x, z] = pick(this.world.map.targetSpots), k = this.world.cell(a.set(x, 0, z));
    this.boss = this.squad.add('fsb', this.world.spot(k), { boss: true });
    for (let i = 0; i < 2; i++) { const c = this.world.cell(a.copy(this.boss.pos).add(b.set(rand(-4, 4), 0, rand(-4, 4)))); this.squad.add('fsb', this.world.spot(c)); }
    this.objective = () => this.leaving ? `Truck: ${Math.round(this.player.feet.distanceTo(this.exit))} m` : `Target: ${Math.round(this.player.feet.distanceTo(this.boss.pos))} m ${this.bearing(this.boss.pos)}`;
    const [ex, ez] = this.world.map.exit; this.exit = new THREE.Vector3(ex, this.world.floor(ex, 60, ez) ?? 0, ez);
  },
  city() { this.crew(22, 26, ['thug']); this.guards('thug'); this.hunt(); },
  hunt() { this.objective = () => { const l = this.squad.alive; if (!l.length) return 'Clear'; const n = l.reduce((x, y) => x.pos.distanceTo(this.player.feet) < y.pos.distanceTo(this.player.feet) ? x : y); return `${l.length} left. ${Math.round(n.pos.distanceTo(this.player.feet))} m ${this.bearing(n.pos)}${n.pos.y > this.player.feet.y + 2 && n.pos.distanceTo(this.player.feet) < 25 ? ', upstairs' : ''}`; }; },
  async training(tutorial) {
    const steel = new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.55, metalness: 0.3 }), post = new THREE.MeshStandardMaterial({ color: 0x3a3a38, roughness: 0.8 });
    const man = mergeGeometries([new THREE.BoxGeometry(0.45, 0.72, 0.012), new THREE.CylinderGeometry(0.11, 0.11, 0.012, 20).rotateX(Math.PI / 2).translate(0, 0.47, 0)]), legs = [];
    const put = (x, z, r, name, shape) => {
      const g = new THREE.Group(), y = this.world.map.height(x, z), plate = new THREE.Group(); g.position.set(x, y, z);
      const face = new THREE.Mesh(shape === 'man' ? man : new THREE.CylinderGeometry(r, r, 0.012, 28).rotateX(Math.PI / 2), steel); plate.add(face);
      plate.position.y = shape === 'man' ? 1.2 : 1.2 + r * 0.6; g.add(plate); g.lookAt(this.player.feet.x, y, this.player.feet.z); g.updateMatrixWorld(true);
      legs.push(new THREE.BoxGeometry(0.06, plate.position.y, 0.05).translate(0, plate.position.y / 2, -0.05).applyMatrix4(g.matrixWorld)); scene.add(g); this.targets.push({ group: g, plate, r, man: shape === 'man', name, swing: 0, speed: 0 });
    };
    for (const [i, d] of [10, 15, 25, 35, 50].entries()) for (const s of [-1, 1]) put(s * (1.1 + i * 0.7), -d - 4, 0.15 + i * 0.03, `${d} m`, i % 2 ? 'man' : 0);
    for (const [i, d] of [100, 150, 200, 300, 400, 600, 800, 1000, 1300, 1609].entries()) { const x = (i % 2 ? 1 : -1) * (4 + d * 0.012); put(x, 4 - Math.sqrt(d * d - x * x), 0.28 + d * 0.00045, d === 1609 ? '1 mile' : `${d} m`); }
    [[33, -12], [36, -17], [43, -13], [44, -6], [37.5, -8], [30, -18]].forEach(([x, z]) => put(x, z, 0.2, 'Kill house', 'man'));
    const stand = new THREE.Mesh(mergeGeometries(legs), post); scene.add(stand); this.targets[0].group.addEventListener('removed', () => stand.removeFromParent());
    this.objective = () => this.yard?.objective() ?? this.lastRing ?? 'Shoot anything'; this.lastRing = null; this.range = new Range(this); await this.range.build();
    if (!tutorial) { const Y = this.yard = new Yard(this); await Y.build(); this.everyFrame = dt => Y.update(dt); } // turrets, cars, a tank, helicopters and a plane
  },
  makeDoors(list) { return makeDoors(this, list, this.world.map.building.floor); },
  reach(h, near) { for (const r of this.rides) r.reach(h, near); if (this.crate) near(h.pos.distanceTo(this.crate), 0.45, () => this.restock(h)); for (const d of this.doors) if (!d.gone) near(h.pos.distanceTo(d.handle(a)), 0.17, () => d.grab(h)); for (const x of this.squad.list) if (x.tied && !x.dead) near(h.pos.distanceTo(x.wrists), 0.3, () => x.free(h)); this.ground.reach(h, near); this.goggles.reach(h, near); this.steal?.(h, near); this.match?.reach?.(h, near); if (this.lights.lit) this.lights.reach(h, near); this.range?.reach(h, near); this.tutorial?.reach?.(h, near); },
  letGoGun(gun, h) { if (!this.range?.letGoGun(gun, h)) this.ground.letGo(gun, h); },
  bearing(p) { b.subVectors(p, this.player.head); const e = new THREE.Euler().setFromQuaternion(this.player.eyes.getWorldQuaternion(q), 'YXZ').y; let t = Math.atan2(-b.x, -b.z) - e; t = Math.atan2(Math.sin(t), Math.cos(t)); return Math.abs(t) < 0.35 ? 'ahead' : Math.abs(t) > 2.6 ? 'behind' : t > 0 ? 'left' : 'right'; },
  won() { if (this.over || this.match?.coop && !this.match.host && !this.match.done) return; this.match?.finish?.('won'); this.over = 'won'; const c = this.stats.course; this.ui.say(c ? `${c.total.toFixed(1)} seconds` : 'Mission complete', c?.record ? 'Your best so far' : '', 3); setTimeout(() => this.ui.show('missions'), 2500); },
  lost(why) { if (this.over) return; if (this.match && !this.match.done) return this.match.fell(why); this.over = 'lost'; this.ui.say(why ?? this.player.cause ?? '', '', 2.4); setTimeout(() => this.ui.show('missions'), 2600); },

  // ---------- Hits and noise ----------
  glow(p) { return this.world.night ? 1.9 - 0.95 * clamp(lampAt(p) * 3, 0, 1) : 1 + 1.5 * (1 - clamp(skyAt(p) * 1.15, 0, 1)) ** 1.5; }, // your eyes get used to a dark room
  dark(e) { const l = this.squad.alive.filter(x => !x.post && x.state !== 'combat' && x.pos.distanceTo(e.at) < 70).sort((x, y) => x.pos.distanceTo(e.at) - y.pos.distanceTo(e.at)); l.slice(0, 2).forEach(x => x.alert(e.at, false)); }, // the power went out: two of them go and look
  noise(pos, radius) { this.squad.hear(pos, radius); },
  landed(bullet, p) { if (this.lights.lit) this.lights.hitPower(p, bullet.cal.dmg > 60 ? 1 : 0.5); if (bullet.from && !bullet.from.mate) { const d = p.distanceTo(this.player.head); if (d < 3) play('crack', { at: p, volume: 0.7, far: 2 }); } else this.squad.hear(p, 7); },
  trace(from, dir, max) { const w = this.world.hit(from, dir, max); let best = w ? w.distance : Infinity; for (const x of this.squad.list) { const h = x.test(from, dir, Math.min(best, max)); if (h && h.at < best) best = h.at; } best = Math.min(best, this.trainer?.trace(from, dir) ?? best); return best < Infinity ? best : null; },
  behindArm(h, r, bullet, dir, caps, hit) { // an arm in front of the chest does not stop a bullet: it goes on into the body, slower
    if (!/Arm/.test(h.part) || r.stopped || bullet.cal.exp > 1.2) return null; const v = bullet.v.length() * (r.broke ? 0.65 : 0.85), next = 0.0005 * bullet.cal.g * v * v > 90 && strike(h.point, dir, 1, caps.filter(c => !/Arm/.test(c[0])));
    if (next) next.shell = h.shell; return next ? hit(next, v) : null;
  },
  struck(bullet, from, dir, max) { // did this bullet hit a person or a target on this step?
    if (this.match?.wait > 0) return false;
    const p = this.player;
    if (bullet.from?.friend && this.match?.coop) { if (bullet.near !== this.frame) { bullet.near = this.frame; this.squad.near(bullet, from, dir, max); } a.copy(p.head); const t = clamp(b.subVectors(a, from).dot(dir), 0, max), gap = b.copy(from).addScaledVector(dir, t).distanceTo(a); if (!bullet.passed && gap < 2.5 && t > 0) { bullet.passed = true; play(gap < 1 ? 'crack' : 'whiz', { at: b, volume: 0.8, far: 1.5 }); } return false; } // their device decides what it hits
    if (bullet.from && !bullet.from.mate) {
      if (this.squad.us?.length || this.match?.free) { if (bullet.near !== this.frame) { bullet.near = this.frame; this.squad.near(bullet, from, dir, max); } if (this.person(bullet, from, dir, max)) return true; }
      if (p.dead || this.over || bullet.skip === p) return false;
      a.set(p.head.x, clamp(from.y + dir.y * p.head.distanceTo(from), p.feet.y, p.head.y + 0.1), p.head.z);
      const t = b.subVectors(a, from).dot(dir); if (t < -1 || t > max + 1) return false;
      const gap = b.copy(from).addScaledVector(dir, clamp(t, 0, max)).distanceTo(a);
      if (bullet.from.friend) { if (!bullet.passed && gap < 2.5 && t >= 0 && t <= max) { bullet.passed = true; play(gap < 1 ? 'crack' : 'whiz', { at: b, volume: 0.8, far: 1.5 }); } return false; } // their device decides what it hits
      if (bullet.cal.boom && gap < 0.4) { this.blast(bullet.cal.boom, b.clone()); return true; }
      if (gap < 1.3 && !p.ride?.K.shut) { const f = p.points(), h = strike(from, dir, max, p.capsules(f)); if (h) { h.shell = bullet.shell; const r = p.shot(h, bullet.cal, bullet.v.length(), dir, f); if (r) this.behindArm(h, r, bullet, dir, p.capsules(f), (n, v) => p.shot(n, bullet.cal, v, dir, f)); if (r?.graze) { bullet.skip = p; return false; } return true; } } // a bullet that only skims you keeps flying
      if (!bullet.passed && gap < 2.5 && t >= 0 && t <= max) { bullet.passed = true; play(gap < 1 ? 'crack' : 'whiz', { at: b, volume: 0.8, far: 1.5 }); }
      return false;
    }
    if (!bullet.from && this.range?.hit(bullet, from, dir, max)) return true;
    if (!bullet.from) this.course?.hit(bullet, from, dir, max);
    if (!bullet.near || bullet.near !== this.frame) { bullet.near = this.frame; this.squad.near(bullet, from, dir, max); }
    if (this.person(bullet, from, dir, max)) return true;
    for (const t of this.targets) {
      t.plate.getWorldPosition(a); const n = b.set(0, 0, 1).transformDirection(t.group.matrixWorld), k = dir.dot(n), s = a.clone().sub(from).dot(n) / k; if (!(s >= 0 && s <= max)) continue;
      const h = from.clone().addScaledVector(dir, s), l = t.group.worldToLocal(h.clone()), x = l.x, y = l.y - t.plate.position.y;
      if (t.man ? Math.abs(x) < 0.225 && Math.abs(y) < 0.36 || Math.hypot(x, y - 0.47) < 0.11 : Math.hypot(x, y) < t.r) {
        const d = h.distanceTo(this.player.head); t.speed += 5; this.stats.hits++; this.lastRing = `Hit ${t.name}`; this.fx.smoke.add(h, { life: 0.5, size: 0.05, grow: 0.5, color: [0.6, 0.6, 0.6], alpha: 0.6 }); this.fx.glow.add(h, { life: 0.09, size: 0.2 + d * 0.0012, color: [3, 2, 1] });
        play('steel', { at: h, volume: 1, far: 22, delay: d / 343 }); if (d > 90) this.ui.say(`Hit ${Math.round(d)} m`, '', 1.6); return true;
      }
    }
    return false;
  },
  person(bullet, from, dir, max) { // everyone except you. Guards' bullets only look for your team, and your team's only for guards
    let best = null, who = null; const by = bullet.from;
    for (const x of this.squad.list) { if (bullet.skip === x || by && (this.match?.free ? x === by : x.vip && !x.tied ? by.mate : x.mate === by.mate || x.kind === 'hostage')) continue; const h = x.test(from, dir, max); if (h && (!best || h.at < best.at)) { best = h; who = x; } }
    const sat = this.world.folk?.test(from, dir, best?.at ?? max); if (sat) { this.fx.bleed(sat.point, dir.clone()); play('flesh', { at: sat.point, volume: 1, far: 6 }); if (!by) this.lost('You hit a passenger'); return true; }
    if (who) {
      if (bullet.cal.boom) { this.arrived(bullet, best.point.clone()); return true; }
      best.shell = bullet.shell; who.shotBy = bullet; who.by = by; const at = best.point, caps = who.caps(); let r = who.hit(best, bullet.cal, bullet.v.length(), dir); if (!who.dead) { const on = this.behindArm(best, r, bullet, dir, caps, (n, v) => who.hit(n, bullet.cal, v, dir)); if (on?.killed) r = on; }
      if (r.stopped) { this.fx.spark(at, dir); play('armor', { at, volume: 1, far: 7 }); } else { this.fx.bleed(at, dir.clone()); play('flesh', { at, volume: 1, far: 6 }); }
      if (r.push && !by) { this.stats.hits++; if (RULES.marks) this.fx.mark(at, RULES.marks > 1 && r.harm, r.killed ? '#ff5a40' : best.part === 'head' ? '#ffd23a' : '#ffffff'); } if (r.killed) this.killed(who, r.part);
      this.squad.hear(at, 5); const on = () => { bullet.skip = who; const l = max - best.at; return l > 0.01 && this.struck(bullet, at.clone(), dir, l); }; if (r.graze) return on(); // still flying: is anyone behind them?
      const left = 0.0005 * bullet.cal.g * bullet.v.lengthSq(); if (!r.stopped && !r.broke && bullet.cal.exp <= 1 && left > 900 && !(bullet.through > 1)) { bullet.through = (bullet.through ?? 0) + 1; bullet.v.multiplyScalar(0.72); return on(); } // rifle bullets go through and carry on, slower
      return true;
    }
    return false;
  },
  // ---------- Knife ----------
  blade(x, h, dir, kind) { // the blade reached someone: what it does depends on what it touched
    const r = x.cut(h, dir, kind); play(r.stopped ? 'armor' : 'flesh', { at: h.point, volume: r.stopped ? 0.5 : 1 }); play('knife', { volume: 0.7 });
    if (r.stopped) this.ui.say('Armor stopped the blade', '', 1.2); else this.fx.bleed(h.point, dir.clone());
    if (r.push && RULES.marks) this.fx.mark(h.point, RULES.marks > 1 && r.harm, r.killed ? '#ff5a40' : '#ffffff'); if (r.killed) this.killed(x, 'knife'); return r;
  },
  stab(tip, dir, kind) { // swinging your real hand
    for (const x of this.squad.list) {
      if (x.dead || x.held || x.mate) continue; const h = x.test(tip.clone().addScaledVector(dir, -0.12), dir, 0.2); if (!h) continue;
      if (h.part === 'neck' && x.unaware && kind === 'stab') this.takedown(x, dir); else this.blade(x, h, dir, kind);
      return true;
    }
    return false;
  },
  takedown(x, dir) { x.held = 0; if (x.slain) return x.slain(dir); x.body.dead = true; x.body.cause = 'Knife'; this.fx.bleed(x.frame().neck, dir.clone()); play('flesh', { at: x.pos, volume: 0.8 }); x.die(dir, 'knife'); x.body.wounds.push({ part: 'neck', side: '', bleed: 60, start: 60 }); this.killed(x, 'knife'); },
  jammed(what, gun) { this.ui.say(what, this.phone ? 'Your hands are clearing it' : gun.bolt || gun.pump ? 'Work the action again' : `Pull the ${gun.cat === 'pistol' ? 'slide' : 'bolt'} all the way back and let go`, 2.6); },
  killed(who, part) {
    if (this.match && !this.match.coop) return this.match.killed(who, part);
    if (who.kind === 'hostage') return this.lost(who.vip ? 'The witness died' : 'A hostage died');
    if (who.mate) { this.ui.say('Teammate down', who.body.cause ?? '', 3); return; }
    if (!who.by?.mate) { this.stats.kills++; if (part === 'head') this.stats.heads++; }
    if (who === this.boss) { this.leaving = true; this.ui.say('Target eliminated', { estate: 'Get back to your car outside the gate', valley: 'They will come up the hill. Get to the pickup truck on the ridge' }[this.mission] ?? 'Get to the truck outside the south gate', 6); }
    else if ((this.mission === 'city' || this.mission === 'battle') && !this.squad.alive.length) this.won();
  },
  // ---------- Explosions ----------
  arrived(bullet, p) { // a grenade or rocket hit something
    if (bullet.from?.friend) return;
    const far = p.distanceTo(bullet.start), arms = /pg7|pod|^t1/.test(bullet.cal.boom) ? 5 : 14; // real ones only arm after flying a while, so they can't kill the shooter
    if (far < arms) { play('dirt', { at: p, volume: 1, far: 5 }); this.ui.say('Too close to go off', `It arms itself after ${arms} m`, 2.5); } else this.blast(bullet.cal.boom, p);
  },
  blast(kind, p, heard) {
    if (!heard) this.match?.blew?.(kind, p);
    if (kind === 'flash') return this.flashbang(p);
    if (kind === 'smoke') { this.fx.cloud(p, [0.62, 0.16, 0.13]); play('hiss', { at: p, volume: 1, far: 5 }); return; }
    // tnt = the same punch in kilograms of TNT, bits = how many dangerous fragments fly out
    const small = kind === 'he30', often = !small || (this.pops = (this.pops ?? 0) + 1) % 4 === 0; const [tnt, bits, size, fire] = { he30: [0.035, 500, 0.4], frag: [0.245, 3400, 1], he40: [0.06, 900, 0.7], pg7: [0.75, 1300, 1.5, 1], pod: [1.4, 2200, 1.7, 1], c4: [0.76, 160, 1.5, 1], gas: [0.5, 260, 1.7, 1], barrel: [1.1, 420, 2.3, 1], t120: [3.6, 5200, 2.2, 1], t125: [3.2, 4800, 2.2, 1] }[kind];
    const pressure = r => { const z = Math.max(r, 0.2) / Math.cbrt(tnt), f = x => Math.sqrt(1 + (z / x) ** 2); return 101 * 808 * (1 + (z / 4.5) ** 2) / f(0.048) / f(0.32) / f(1.35); }; // Kinney and Graham's measured blast curve
    this.team.hot = 10; const from = p.clone(); from.y += 0.12; const far = this.player.head.distanceTo(p); if (small) this.fx.pop(from); else this.fx.explode(from, size, fire); if (often) { play('blast', { at: p, volume: small ? 1 : 1.4, rate: small ? 1.5 : 1, far: 22 * size, reverb: 1, delay: far / 343 }); this.noise(p, 260); }
    const metal = { g: 0.2, v: 1300, th: 1.7, exp: 0.8, hole: 0.8, dmg: 12 }; const hurt = (caps, middle, wave, chip) => {
      let r = Math.max(from.distanceTo(middle), 0.3); if (r > (small ? 18 : 60)) return; if (r < 6) for (const c of caps) r = Math.max(0.3, Math.min(r, c[2].distanceTo(from), c[3]?.distanceTo(from) ?? 99)); // the closest part of you takes the worst of it
      const open = this.world.clear(from, middle), dir = middle.clone().sub(from).normalize();
      const kPa = pressure(r) * (open ? 1 : 0.3); if (kPa > 14) wave(kPa, dir);
      let n = bits * 0.5 / (4 * Math.PI * r * r); const heap = Math.max(1, Math.min(6, n / 12)); n = Math.min(12, Math.floor(n) + (rand() < n % 1 ? 1 : 0));
      for (let i = 0; i < n; i++) { const c = pick(caps), to = c[2].clone(); if (c[3]) to.lerp(c[3], rand()); to.add(b.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar((c[4] ?? 0.09) * 0.8)); if (!this.world.clear(from, to)) continue; const d = to.sub(from).normalize(), h = strike(from, d, r + 2, caps); if (h) chip(h, d, 1300 * Math.exp(-r / 32), { ...metal, g: metal.g * heap }); }
    };
    for (const x of [...this.squad.list]) {
      const was = x.dead, P = x.frame(); if (x.friend && !was) continue; if (was) { const d = P.hips.distanceTo(from); if (d < 9 * size) x.doll?.blast(from, Math.min(7, 9 * size / d)); continue; } if (this.match?.coop) x.by = heard ? this.match.rival : null; let last;
      hurt(x.caps(), P.hips.clone().lerp(P.neck, 0.5), (kPa, d) => { last = x.react(x.body.blast(kPa), d); x.slide.addScaledVector(d.clone().setY(0), Math.min(5, kPa / 110)); }, (h, d, v, bit) => { if (!x.dead) { last = x.hit(h, bit, v, d); this.fx.bleed(h.point, d.clone()); } });
      if (!was && x.dead) this.killed(x, 'blast');
    }
    const me = this.player; if (!me.dead && !this.over && !me.ride?.K.shut) { // inside a tank the armor takes it
      const f = me.points(); hurt(me.capsules(f), f.hips.clone().lerp(f.neck, 0.5), (kPa, d) => me.blown(kPa, d), (h, d, v, bit) => me.shot(h, bit, v, d, f)); }
    for (const d of this.doors) d.blast(from, tnt); for (const r of this.rides) r.blast(from, tnt); this.range?.blast(from, tnt, bits); if (this.lights.lit) this.lights.blast(from, tnt); this.world.glass?.blast(this, from, tnt); this.boomed?.(from, tnt);
    for (let i = 0; i < (small ? 1 : 9); i++) { const d = new THREE.Vector3(rand(-1, 1), rand(-0.3, 0.8), rand(-1, 1)).normalize(), w = this.world.hit(from, d, 14); if (w) { const n = w.face.normal.clone(); if (n.dot(d) > 0) n.negate(); this.fx.holes.add(w.point, n, rand(0.04, 0.08)); } }
    for (const e of me.loose) if (e.bomb === 'c4' && e.o.position.distanceTo(p) < 1.5) e.boom = true; // one charge sets off the next
  },
  flashbang(p) {
    this.team.hot = 10; this.fx.flashbang(p); play('boom', { at: p, volume: 1, far: 10, reverb: 0.8 }); this.noise(p, 90); p.y += 0.15;
    for (const x of this.squad.list) if (!x.dead && !x.mate && x.pos.distanceTo(p) < 12 && this.world.clear(p, x.eye(b.clone()))) { x.state = 'stun'; x.wait = rand(4, 6); x.path = []; x.body.daze = Math.max(x.body.daze, 5); }
    if (this.player.head.distanceTo(p) < 12 && this.world.clear(p, this.player.head)) { const look = a.set(0, 0, -1).applyQuaternion(this.player.eyes.getWorldQuaternion(q)).dot(b.copy(p).sub(this.player.head).normalize()); this.blind = look > 0.2 ? 2.4 : 0.7; play('ring', { volume: 1 }); } // looking away helps
  },
};
game.kit = { ...copy(DEFAULT), ...JSON.parse(localStorage.getItem('shooter-kit') ?? '{}') };
const saved = JSON.parse(localStorage.getItem('shooter-gear') ?? '{}'); game.wear = { ...copy(WEAR), ...saved, mags: { ...WEAR.mags, ...saved.mags }, bombs: { ...WEAR.bombs, ...saved.bombs } }; for (const k in GEAR) if (!GEAR[k][game.wear[k]]) game.wear[k] = WEAR[k];
for (const s in game.kit) if (game.kit[s] && !GUNS[game.kit[s].id]) game.kit[s] = copy(DEFAULT[s]);
game.world = new World(renderer, scene); game.lights = new Lights(game); game.goggles = new Goggles(game); game.wind = new Wind(game); game.fx = new Effects(scene, game); game.team = new Team(game); game.squad = new Squad(scene, game); game.player = new Player(game); game.ground = new Ground(game); game.ui = new UI(game);
Object.assign(game, MISSIONS); window.game = game; game.net = new Friends(game);

// red edges when hit, vision closing in as blood runs out, white when flashed, black when dead
const veil = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 16), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.BackSide, uniforms: { red: { value: 0 }, white: { value: 0 }, dark: { value: 0 }, tunnel: { value: 0 } }, vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform float red,white,dark,tunnel; varying vec3 vP; void main(){ float z=-normalize(vP).z, e=smoothstep(.95,.62,z)*red, k=smoothstep(mix(.6,1.02,tunnel),mix(.3,.86,tunnel),z)*min(1.,tunnel*2.5); gl_FragColor=vec4(mix(mix(vec3(.35,0.,0.),vec3(0.),max(dark,k)),vec3(1.),white),max(max(max(e,k),white),dark)); }' }));
veil.renderOrder = 15; veil.frustumCulled = false; veil.visible = false; scene.add(veil);

// weapon light: one real light that jumps to whichever gun has its lamp on
const torch = new THREE.SpotLight(0xfff4e0, 0, 45, 0.3, 0.55, 1.6); scene.add(torch, torch.target);

// ---------- Scope picture ----------
const scopeCam = new THREE.PerspectiveCamera(10, 1, 1.4, 10000), eyes = [new THREE.Vector3(), new THREE.Vector3()];
function drawScope() {
  const p = game.player; p.scoping = null;
  for (const gun of [p.viewer, ...Object.values(p.guns)]) {
    if (!gun?.lens) continue;
    gun.lens.material.uniforms.live.value = 0; if (!(gun === p.viewer ? gun.hand : gun.held)) continue;
    gun.lens.getWorldPosition(a); let close = 9;
    const side = b.set(0.032, 0, 0).applyQuaternion(p.eyes.getWorldQuaternion(q)); eyes[0].copy(p.head).add(side); eyes[1].copy(p.head).sub(side);
    for (const e of eyes) close = Math.min(close, e.distanceTo(a));
    if (close > 0.3) continue;
    p.scoping = gun; gun.lens.material.uniforms.live.value = 1; gun.lens.material.uniforms.zoom.value = gun.zoom;
    scopeCam.fov = 2 * Math.atan(SCOPE_VIEW / gun.zoom) * 180 / Math.PI; scopeCam.updateProjectionMatrix(); scopeCam.position.copy(a); (gun.group ?? gun.o).getWorldQuaternion(scopeCam.quaternion); scopeCam.updateMatrixWorld();
    const old = renderer.getRenderTarget(), light = renderer.toneMappingExposure, xr = renderer.xr.enabled, hide = [game.ui.main.mesh, game.ui.note.mesh, veil, game.fx.marks, ...gun.heat ? [game.fx.smoke.mesh, game.fx.fog.mesh] : []], was = hide.map(o => o.visible); hide.forEach(o => { o.visible = false; });
    renderer.toneMappingExposure = gun.heat ? HEAT.scope - gain(game.world) * (0.99 + Math.random() * 0.02) : 1; gun.lens.material.uniforms.dim.value = light < 0 && !game.goggles.heat ? Math.max(1, -light % 1000 / 2) : 1; // night goggles would be blinded by the little screen
    renderer.xr.enabled = false; renderer.setRenderTarget(scopePicture); renderer.render(scene, scopeCam); renderer.setRenderTarget(old); renderer.toneMappingExposure = light; renderer.xr.enabled = xr; hide.forEach((o, i) => { o.visible = was[i]; });
    return;
  }
}

// ---------- What went wrong, in words you can read out ----------
const report = { frames: 0, error: '', lost: false, step: '' };
function fault(e) { if (report.error) return; report.error = `${e.message} (${(e.stack ?? '').match(/(\w+\.js:\d+)/)?.[1] ?? '?'})`; console.error(e); game.ui.say('Something broke', report.error, 20); }
renderer.domElement.addEventListener('webglcontextlost', () => { report.lost = true; renderer.xr.getSession()?.end().catch(() => {}); tell(); });
function tell() {
  if (game.phone) { game.phone.el.remove(); document.body.classList.remove('playing'); status.textContent = 'The phone ran out of graphics memory. Close other apps and reload this page.'; return; }
  const what = report.lost ? 'The headset ran out of graphics memory. Close other apps and reload this page.' : report.error ? `Error: ${report.error}.` : report.frames ? 'No errors.' : `Stuck at: ${report.step}.`;
  status.textContent = `Last VR run: ${report.frames} pictures drawn, ${game.fps.now} a second. ${what}`; backup.hidden = false;
}

// ---------- Every frame ----------
let last = 0, second = 0, frames = 0;
game.tick = (dt, frame) => {
  game.time += dt; game.frame++;
  const p = game.player, live = game.mission && !game.loading && game.match?.live, playing = game.mission && !game.loading && (live || !game.ui.open);
  if (!game.world.bvh || game.loading) return;
  game.phone?.update(dt); if (playing) Rides.update(game, dt); if (!game.ui.flat) p.update(dt, frame);
  if (!(game.frame & 31)) lightNear(p.head, p.scoping && game.camera.getWorldDirection(a));
  game.glare = (game.glare ?? 1) + (game.glow(p.head) - (game.glare ?? 1)) * Math.min(1, dt * 1.6); renderer.toneMappingExposure = game.goggles.update(dt, 0.62 * game.glare); game.fx.smoke.mesh.visible = game.fx.fog.mesh.visible = !game.goggles.heat; fade(dt); if (game.lights.lit) game.lights.update(dt);
  const white = !game.goggles.on && Object.values(p.guns).some(g => g?.held && g.lamp > 1); game.seen = game.world.night ? white ? 1 : clamp((skyAt(p.head) > 0.5 ? 0.22 : 0.12) + lampAt(p.head) * 2.5, 0, 1) : 1; // how much light falls on you
  if (live) game.match.update(dt);
  if (playing) {
    if (!game.over) game.stats.time += dt;
    game.squad.update(dt); game.ground.update(dt); game.wind.update(dt); game.fx.update(dt);
    game.range?.update(dt); game.trainer?.update(dt); game.tutorial?.update(dt); for (const d of game.doors) d.update(dt); game.everyFrame?.(dt);
    game.world.woods?.(p.head); if (game.leaving && !game.over && p.feet.distanceTo(game.exit) < 7) game.won();
    for (const t of game.targets) { t.speed += -t.swing * 160 * dt; t.speed *= Math.exp(-dt * 2.2); t.swing += t.speed * dt; t.plate.rotation.x = -t.swing; }
  }
  LOOK.value = ['real', 'cartoon', 'blocky'].indexOf(RULES.look); game.ui.update(dt); game.world.sea?.update(dt, game.ui.flat ? pageCam.position : p.head);
  game.blind = Math.max(0, (game.blind ?? 0) - dt * 0.6);
  const U = veil.material.uniforms; p.jolt = Math.max(0, p.jolt - dt * 0.7); const gone = p.dead && !game.match?.watching; U.red.value = gone ? 1 : clamp(p.jolt + p.life.pain * 0.25 + Math.max(0, 0.5 - (p.life.hp ?? 100) / 100) * 0.9, 0, 1); U.tunnel.value = p.dead ? 0 : clamp(Math.max(p.life.weak * 0.75, 1 - p.life.air / 0.8, p.life.sleep > 0 ? 1 : 0, p.life.daze * 0.12), 0, 1); U.white.value = Math.min(1, game.blind); U.dark.value = gone && !game.ui.open ? 0.85 : 0;
  veil.visible = !game.ui.flat && (U.red.value > 0.02 || U.tunnel.value > 0.02 || U.white.value > 0 || U.dark.value > 0); veil.position.copy(p.head); p.eyes.getWorldQuaternion(veil.quaternion);
  const lit = Object.values(p.guns).find(g => g.held && (g.lamp & 2)); torch.intensity = lit ? 90 : 0;
  if (lit) { lit.world(lit.emitter, torch.position); torch.target.position.copy(a.set(0, 0, -5).applyQuaternion(lit.group.quaternion)).add(torch.position); }
  if (game.ui.open && !game.ui.flat && game.world.night) flare(a.copy(game.ui.main.mesh.position).lerp(p.head, 0.75), 2.2); // the menu lights up what it shows
  setEars(game.ui.flat ? pageCam : p.eyes);
};
// a headset that can't keep up gets a slightly less sharp picture. When that doesn't make it faster, it goes back to full sharpness
const sharp = game.sharp = { now: 1, slow: 0, was: 0, wait: 0, stuck: false };
function sharpen() { // once a second
  const goal = renderer.xr.getSession().frameRate || 72, fps = game.fps.now;
  if (sharp.wait > 0) { if (--sharp.wait === 0 && fps < sharp.was + 2) { sharp.now = Math.min(1, sharp.now + sharp.step); sharp.stuck = true; } }
  else if (!sharp.stuck && !game.loading && !game.warm) { sharp.slow = fps < goal - 4 ? sharp.slow + 1 : 0; if (sharp.slow >= 3 && sharp.now > 0.65) { sharp.was = fps; sharp.step = sharp.now === 1 ? 0.2 : 0.1; sharp.now -= sharp.step; sharp.slow = 0; sharp.wait = 3; } }
}
function scaleView(frame) { // every picture
  if (sharp.now === 1 && !sharp.used) return; sharp.used = sharp.now < 1; for (const v of frame.getViewerPose(renderer.xr.getReferenceSpace())?.views ?? []) v.requestViewportScale?.(sharp.now);
}
function loop(now, frame) {
  const gap = last ? (now - last) / 1000 : 0.014; last = now;
  try { game.tick(clamp(gap, 0.001, 0.05), frame); } catch (e) { fault(e); } // one mistake must never stop the picture
  if (renderer.xr.isPresenting || game.phone) { frames++; report.frames++; second += gap; if (second >= 1) { game.fps.now = Math.round(frames / second); second = frames = 0; if (frame && renderer.xr.isPresenting) sharpen(); if (game.warm > 0) game.warm--; else if (!game.loading) { game.fps.low = game.fps.low ? Math.min(game.fps.low, game.fps.now) : game.fps.now; clock(game, game.fps.now, game.phone ? 60 : renderer.xr.getSession().frameRate || 72); } } drawScope(); }
  else if (game.ui.flat && game.world.map) { const t = now / 26000, r = game.mapId === 'range' ? 26 : 62; pageCam.position.set(Math.sin(t) * r, 15, Math.cos(t) * r); pageCam.lookAt(0, 3, 0); }
  if (frame && renderer.xr.isPresenting) scaleView(frame);
  renderer.render(scene, game.ui.flat ? pageCam : camera);
}
game.pageCam = pageCam; game.drawScope = drawScope; game.loop = loop;

// ---------- Page ----------
const button = document.getElementById('enter'), status = document.getElementById('status'), backup = document.getElementById('backup');
status.textContent = 'Loading...';
const vr = await navigator.xr?.isSessionSupported('immersive-vr').catch(() => false);
const asked = new URLSearchParams(location.search), app = vr && asked.has('app'); if (app) await lobby().catch(() => {}); // the app from the store opens straight in VR
await game.player.ready(); await game.ui.ready();
const first = asked.get('map'); await game.start(MAPS[first] ? first : 'range'); await renderer.compileAsync(scene, pageCam); // get everything ready now so VR doesn't start black
renderer.setAnimationLoop(loop);
status.textContent = '';
const thumbs = !vr && matchMedia('(pointer: coarse)').matches; // a phone or tablet
button.disabled = !vr && !thumbs; button.textContent = vr ? 'Enter VR' : thumbs ? 'Play' : 'Open this page in your Quest browser or on your phone';
if (thumbs) document.body.classList.add('phone');
button.onclick = () => thumbs ? touch() : enter();
function touch() { // no headset: play with your thumbs
  startAudio(); document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => screen.orientation.lock('landscape')).catch(() => {}); navigator.wakeLock?.request('screen').catch(() => {});
  game.ui.flat = false; for (const s in game.player.guns) game.player.guns[s].group.visible = true;
  game.phone = new Phone(game); 
  keep();
  game.phone.update(0.01); game.player.update(0.01); if (game.match?.free) game.match.drop(); else if (game.player.ride) game.player.ride.mount(game.player.ride.seat); else game.player.spawnAt(game.player.began); game.phone.stats = null; document.body.classList.add('playing');
  if (MAPS[first]) game.ui.say(MAPS[first].name, MAPS[first].text, 6); else game.ui.show('missions');
}
function keep() { navigator.serviceWorker?.register('../sw.js').then(() => navigator.serviceWorker.ready).then(r => r.active.postMessage([location.href, ...performance.getEntriesByType('resource').map(e => e.name)])).catch(() => {}); } // keeps the files here, also those that came in before the keeper was awake
function open() { return navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'] }); }
async function lobby() { // something to look at while the game loads
  const session = await open(), t = document.createElement('canvas'), g = t.getContext('2d'), hall = new THREE.Scene(); t.width = 512; t.height = 128; g.fillStyle = '#f0a63a'; g.font = '600 64px sans-serif'; g.textAlign = 'center'; g.fillText('Loading...', 256, 84);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.3), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(t), transparent: true, toneMapped: false })), floor = new THREE.GridHelper(20, 20, 0x39443c, 0x232b26); sign.position.set(0, 1.5, -2.2); hall.add(sign, floor);
  session.addEventListener('selectstart', startAudio, { once: true }); await renderer.xr.setSession(session); renderer.setAnimationLoop(() => renderer.render(hall, camera));
}
backup.onclick = () => { if (window.XRWebGLBinding) delete XRWebGLBinding.prototype.createProjectionLayer; enter(); }; // the older way of sending pictures to a headset
async function enter() {
  startAudio(); Object.assign(report, { frames: 0, error: '', step: 'opening VR' }); status.textContent = '';
  try {
    const early = renderer.xr.getSession(), session = early ?? await open();
    session.addEventListener('end', () => { game.away = false; hush(false); game.ui.flat = true; game.ui.hide(); for (const s in game.player.guns) game.player.guns[s].group.visible = false; for (const h of Object.values(game.player.hands)) h.model.visible = false; document.body.classList.remove('playing'); tell(); });
    session.addEventListener('visibilitychange', () => { game.away = session.visibilityState !== 'visible'; hush(session.visibilityState === 'hidden'); if (game.away && game.mission && !game.loading && !game.match?.live && !game.ui.open && !game.ui.flat) game.ui.show('missions'); }); // the headset's own menu is open or the headset is off: pause. A match against a friend goes on
    setTimeout(() => { if (!report.frames) session.end().catch(() => {}); }, 15000); // nothing drawn after 15 seconds: go back to the page and say where it stuck
    report.step = 'connecting the picture';
    camera.position.set(0, 0, 0); camera.quaternion.identity();
    if (!early) await renderer.xr.setSession(session); report.step = 'waiting for the first picture';
    renderer.xr.getReferenceSpace().addEventListener('reset', () => { // you held the Meta button to recentre: stay on the same spot of the map, looking the same way
      const p = game.player, f = p.feet, at = { x: f.x, y: f.y, z: f.z, turn: new THREE.Euler().setFromQuaternion(p.eyes.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y * 180 / Math.PI }; let n = 2; const go = () => --n ? session.requestAnimationFrame(go) : p.ride ? p.ride.mount(p.ride.seat) : p.stand(at); session.requestAnimationFrame(go);
    });
    if (session.supportedFrameRates?.includes(72)) session.updateTargetFrameRate(72).catch(() => {}); // never wait for this: some headsets don't answer
    game.ui.flat = false; for (const s in game.player.guns) game.player.guns[s].group.visible = true;
    let waiting = 8; // give the headset a few frames to find you, then stand you on the start point
    const settle = () => { if (--waiting) return session.requestAnimationFrame(settle); if (game.match?.free) game.match.drop(); else if (game.player.ride) game.player.ride.mount(game.player.ride.seat); else game.player.spawnAt(game.player.began); if (MAPS[first]) game.ui.say(MAPS[first].name, MAPS[first].text, 6); else game.ui.show('missions'); }; // everything else is chosen in the menu inside VR
    session.requestAnimationFrame(settle);
    document.body.classList.add('playing');
  } catch (e) { status.textContent = `Could not start VR: ${e.message}`; backup.hidden = false; }
}
if (app) { keep(); enter(); }
document.body.dataset.ready = '1';
