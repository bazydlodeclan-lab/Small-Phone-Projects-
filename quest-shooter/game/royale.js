// Battle Royale: 40 people drop onto a big island with a pistol. Guns and supplies lie around, gas closes in, the last one alive wins
import * as THREE from 'three';
import { load, play, hum, pick, rand, shuffle, clamp } from './core.js';
import { GUNS, BOMBS } from './data.js';
import { SITES, FLOORS } from './island.js';
import { Gun } from './guns.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), UP = V(0, 1, 0), N = 40, HIGH = 440, OPEN = 130, WIDE = 1000; // people, how high you jump, how high your parachute opens, and how far the island reaches
const STAGES = [[110, 110, 430], [70, 75, 220], [50, 60, 100], [35, 45, 38], [25, 40, 0]]; // seconds before the gas moves, seconds it moves, how wide the safe place is after that
const time = t => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`, nth = n => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
const RIFLES = ['akm', 'akm', 'ak74m', 'ak74m', 'scarh', 'scarh', 'mp5', 'mp5', 'mp5', 'r870', 'r870', 'svd'];

export class Royale {
  constructor(game) {
    this.game = game; this.free = true; this.wait = 0; const g = game, w = g.world, S = g.squad, p = g.player;
    this.land = shuffle([...w.free]); this.stage = 0; this.clock = STAGES[0][0]; this.moving = false; this.safe = { x: 0, z: 0, r: WIDE }; this.goal = this.inside(this.safe, STAGES[0][2]); this.from = { ...this.safe };
    this.places = SITES.map(([name, x, z, r]) => ({ name, x, z, r, cells: this.land.filter(k => { w.spot(k, a); return Math.hypot(a.x - x, a.z - z) < r; }) }));
    // guns on the ground, most of them indoors
    S.loot = []; const guns = this.places.flatMap(q => { const home = q.cells.filter(k => w.tall[k % w.flat]), out = q.cells.filter(k => !w.tall[k % w.flat]); return Array.from({ length: q.name === 'Town' ? 26 : q.r > 30 ? 9 : 5 }, (_, i) => w.spot(pick(i % 3 && home.length ? home : out), V())); });
    for (const [x, z, t] of FLOORS) for (const s of [-1, 1]) { const c = Math.cos(t * Math.PI / 180), d = Math.sin(t * Math.PI / 180), u = s * rand(3.4, 5.4), v = rand(1, 3); guns.push(V(x + u * c + v * d, w.map.height(x, z) + 0.16 + 3 * Math.floor(rand(1, 5)), z - u * d + v * c)); } // and on the upper floors
    for (const at of guns) { at.x += rand(-0.3, 0.3); at.z += rand(-0.3, 0.3); at.y = (w.floor(at.x, at.y + 0.6, at.z, 2) ?? at.y) + 0.035; const id = pick(RIFLES), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rand(6.28), Math.PI / 2, 'YXZ')); S.loot.push({ armsId: id, arms: GUNS[id], mag: GUNS[id].cap, spare: 3, gunFall: { p: at, q }, matrix: new THREE.Matrix4().compose(at, q, a.set(1, 1, 1)) }); }
    // the others: spread out, nobody next to anybody
    const used = [], start = k => { const q = w.spot(k, V()); return used.some(u => u.distanceTo(q) < 40) ? null : q; };
    for (const k of shuffle([...this.places.flatMap(q => shuffle([...q.cells]).slice(0, 40)), ...this.land.slice(0, 260)])) { if (used.length >= N - 1) break; const at = start(k); if (!at || Math.hypot(at.x - this.goal.x, at.z - this.goal.z) > this.goal.r * 1.3) continue; used.push(at); this.bot(at); }
    this.drops = []; this.gifts = shuffle(['awm', 'm249', 'mk14']).map(id => new Gun(id, { id }, 'drop').build()); this.boxes(); this.wall(); this.drop(); this.out = []; this.left = this.alive.length;
  }
  get alive() { const p = this.game.player; return [...p.dead ? [] : [p], ...this.game.squad.alive]; }
  get eyes() { return this.game.stats.time < 70 ? 0.2 : this.game.stats.time < 200 ? 0.35 : this.left > 8 ? 0.5 : 0.7; } // how far they look around: at first everyone is busy searching
  bot(at) {
    const [kind, look, sharp] = pick([['militia', 'gunman1', 1.7], ['militia', 'gunman3', 1.5], ['militia', 'gunman4', 1.6], ['fsb', 'fsb', 1.15], ['swat', 'swat', 0.95]]), x = this.game.squad.add(kind, at, { arms: pick(RIFLES), look });
    Object.assign(x, { rover: true, sharp, state: 'patrol', wait: rand(4, 14), spare: 3, idle: 0, slow: 0 });
  }
  strip() { // you land with your clothes, first aid and a pistol. The rest you find
    const p = this.game.player; for (const s of ['primary', 'back']) { p.guns[s]?.remove(); delete p.guns[s]; delete p.ammo[s]; } p.lastLong = null;
    p.wear.vest = 'none'; p.wear.helmet = 'light'; p.wear.cloak = 'none'; if (p.wear.med === 'none') p.wear.med = 'basic'; p.wear.bombs = { bomb1: 0, bomb2: 0, bomb1Kind: 'none', bomb2Kind: 'none' }; p.wear.mags = { primary: 3, back: 3, side: 2 }; p.fill('side'); this.armor();
  }
  armor() { // your vest and helmet changed, your wounds stay
    const L = this.game.player.life, w = this.game.player.wear, fresh = new L.constructor(w, L.grit); L.wear = w; for (const k of ['plates', 'soft', 'helmet']) L[k] = fresh[k]; L.restock();
  }

  // ---------- The drop ----------
  drop() {
    const g = this.game, p = g.player, turn = rand(6.28), x = this.goal.x + Math.sin(turn) * 260, z = this.goal.z + Math.cos(turn) * 260, y = g.world.map.height(x, z) + HIGH;
    this.pack(); p.spawnAt({ x, y, z, turn: turn * 180 / Math.PI }); this.strip(); p.chute = true; this.dive = true; this.rush?.stop(); this.rush = hum('wind');
  }
  canopy() { this.chute = this.silk(); this.game.scene.add(this.chute); }
  silk() { // an old round army parachute
    const G = new THREE.Group(), n = 28, dome = new THREE.SphereGeometry(4.6, n, 9, 0, Math.PI * 2, 0, 1.35), P = dome.attributes.position, C = []; // the cloth bulges between the lines
    for (let i = 0; i < P.count; i++) { const t = Math.atan2(P.getZ(i), P.getX(i)), low = 1 - Math.max(0, P.getY(i)) / 4.6, k = 1 + 0.045 * low * Math.abs(Math.sin(t * n / 2)); P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); P.setY(i, P.getY(i) * 0.72); const c = Math.floor((t / (Math.PI * 2) + 1) * n + 0.001) % 2 ? 1 : 0.86; C.push(c, c, c); } dome.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); dome.computeVertexNormals(); dome.translate(0, 5.6, 0);
    G.add(new THREE.Mesh(dome, new THREE.MeshStandardMaterial({ color: 0x6d7350, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, emissive: 0x2c3020, emissiveIntensity: 0.8 })));
    const L = []; for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2, s = Math.cos(t) < 0 ? -1 : 1; L.push(Math.cos(t) * 4.6, 6.35, Math.sin(t) * 4.6, 0.2 * s, 0.35, 0.02); } for (const s of [-1, 1]) L.push(0.2 * s, 0.35, 0.02, 0.17 * s, -0.25, 0);
    G.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(L, 3)), new THREE.LineBasicMaterial({ color: 0xb9b7a4 }))); G.traverse(o => { o.frustumCulled = false; }); return G;
  }
  fly(dt) {
    const p = this.game.player; if (this.dive) { const up = p.feet.y - Math.max(0, this.game.world.map.height(p.feet.x, p.feet.z)); this.rush?.set(null, 0.9, 1.4); if (up > OPEN && p.chute) return; this.dive = false; this.rush?.stop(); this.rush = null; this.canopy(); play('body', { volume: 0.9 }); play('velcro', { volume: 1, rate: 0.6 }); for (const h of Object.values(p.hands)) h.buzz?.(1, 200); }
    const G = this.chute; if (!G) return;
    if (p.chute) { const t = this.game.time; G.position.set(p.head.x, p.head.y, p.head.z); G.rotation.set(Math.sin(t * 0.9) * 0.05, G.rotation.y + dt * 0.03, Math.cos(t * 0.7) * 0.05); return; }
    G.age = (G.age ?? 0) + dt; G.position.y -= dt * 2.4; G.position.addScaledVector(this.game.wind.v ?? a.set(1, 0, 0), dt * 0.7); G.scale.set(1 + G.age * 0.05, Math.max(0.06, 1 - G.age * 0.42), 1 + G.age * 0.05); if (G.age > 3.4) this.pack(); // it folds up behind you
  }
  toss(G) { G?.removeFromParent(); G?.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); }
  pack() { this.toss(this.chute); this.chute = null; }
  landed() { play('body', { volume: 0.7 }); play('step', { volume: 1, rate: 0.7 }); this.game.ui.say('Find a gun', `${this.alive.length} people left. Boxes with a green light have armor and first aid`, 6); }

  // ---------- Boxes with supplies ----------
  boxes() {
    const g = this.game, w = g.world; this.crates = this.places.flatMap(q => shuffle(q.cells.filter(k => !w.tall[k % w.flat])).slice(0, q.name === 'Town' ? 9 : q.r > 30 ? 4 : 3).map(k => ({ at: w.spot(k, V()), turn: rand(6.28), full: true })));
    const G = this.boxGroup = new THREE.Group(), glow = new THREE.MeshBasicMaterial({ color: 0x35ff6a }), stick = new THREE.CapsuleGeometry(0.012, 0.13, 3, 6).rotateZ(Math.PI / 2);
    for (const c of this.crates) { c.light = new THREE.Mesh(stick, glow); c.light.position.copy(c.at).y += 1.12; c.light.rotation.y = c.turn + 0.6; G.add(c.light); } g.scene.add(G);
    this.box(G); load('props/woodbox').then(o => { const c = o.scene.clone(true), s = new THREE.Box3().setFromObject(c), m = s.getCenter(V()); c.position.sub(m.setY(s.min.y)); this.crate = new THREE.Group().add(c); this.crate.lid = s.max.y - s.min.y; });
  }
  async box(G) { const s = (await load('props/milcrate')).scene; if (!this.boxGroup) return; for (const c of this.crates) { const o = s.clone(true); o.position.copy(c.at); o.rotation.y = c.turn; o.traverse(m => { m.castShadow = false; m.receiveShadow = true; }); c.o = o; G.add(o); } }
  reach(h, near) { for (const c of this.crates) if (c.full && Math.abs(c.at.y - this.game.player.feet.y) < 2) near(h.pos.distanceTo(a.copy(c.at).setY(c.at.y + 1)), 0.6, () => this.open(c, h)); }
  close(add) { for (const c of this.crates) if (c.full) add('Open box', a.copy(c.at).setY(c.at.y + 1), 1.9, h => this.open(c, h)); }
  // ---------- The supply drop: a crate under a parachute, somewhere inside the next safe place, with the best gear there is ----------
  airdrop() {
    const w = this.game.world, c = this.goal, good = k => { w.spot(k, a); return !w.tall[k % w.flat] && Math.hypot(a.x - c.x, a.z - c.z) < c.r * 0.7 && a.distanceTo(this.game.player.feet) > 25 && w.map.forest.every(([x, z]) => Math.hypot(a.x - x, a.z - z) > 5); }, k = shuffle([...this.land]).find(good), gun = this.gifts.pop(); if (k === undefined || !this.crate || !gun) return;
    const at = w.spot(k, V()), G = new THREE.Group(), box = this.crate.clone(true), silk = this.silk(), light = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.16, 3, 6).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff7a1a })); light.position.set(0.3, this.crate.lid + 0.01, 0.3); silk.position.y = this.crate.lid + 0.2; G.add(box, silk, light); G.position.copy(at).y += 120; G.rotation.y = rand(6.28); this.boxGroup.add(G);
    const d = { G, silk, at, puff: 0, smoke: 60, c: { at, light, full: false, big: true } }; this.drops.push(d); this.crates.push(d.c); d.gun = gun;
    this.game.ui.say('Supply drop', `${Math.round(at.distanceTo(this.game.player.feet))} m ${this.game.bearing(at)}. Look for the parachute`, 5); play('beep', { volume: 0.5, rate: 1.2 });
  }
  falling(dt) {
    for (const d of this.drops) {
      const P = d.G.position, t = this.game.time;
      if (P.y > d.at.y) { P.y = Math.max(d.at.y, P.y - 7 * dt); d.G.rotation.z = Math.sin(t * 0.8) * 0.06 * Math.min(1, (P.y - d.at.y) / 8); if (P.y === d.at.y) this.touch(d); }
      else if (d.silk) { d.age = (d.age ?? 0) + dt; d.silk.position.y -= dt * 2.4; d.silk.position.x += dt * 0.9; d.silk.scale.set(1 + d.age * 0.05, Math.max(0.04, 1 - d.age * 0.42), 1 + d.age * 0.05); if (d.age > 3) { this.toss(d.silk); d.silk = null; } }
      else if (d.smoke > 0) { d.smoke -= dt; if ((d.puff -= dt) < 0) { d.puff = 0.13; this.game.fx.smoke.add(a.copy(d.at).add(b.set(0.3, this.crate.lid, 0.3)), { life: 5, size: 0.12, grow: 0.5, color: [0.95, 0.36, 0.08], alpha: 0.42, v: V(rand(-0.15, 0.15), 1.5, rand(-0.15, 0.15)) }); } } // orange smoke marks the spot
    }
  }
  async touch(d) { // on the ground: anyone near heard it, and there is a gun on the lid
    const g = this.game; d.G.rotation.z = 0; d.c.full = true; play('body', { at: d.at, volume: 1, rate: 0.6, far: 12 }); for (const x of g.squad.alive) if (x.pos.distanceTo(d.at) < 70) this.hear(x, d.at);
    const gun = await d.gun; if (g.match !== this) return; d.gun = null; gun.pouch = Array(gun.cap > 50 ? 2 : 5).fill(gun.cap); g.scene.add(gun.group); g.ground.put(gun);
    const e = g.ground.list.at(-1).G, turn = d.G.rotation.y + Math.PI / 2; e.q.setFromEuler(new THREE.Euler(0, turn, Math.PI / 2, 'YXZ')); e.p.copy(d.at).add(a.set(0, this.crate.lid + 0.035, gun.length / 2).applyAxisAngle(UP, turn)); e.rest = true; gun.group.position.copy(e.p); gun.group.quaternion.copy(e.q);
  }
  open(c, h) {
    const p = this.game.player, w = p.wear, got = []; c.full = false; c.light.visible = false; h.buzz?.(0.5, 80); play('velcro', { volume: 0.9 });
    if (c.big) { w.vest = 'iv'; w.helmet = 'heavy'; got.push('level 4 plates', 'rifle helmet'); }
    else if (w.vest === 'none') { w.vest = pick(['soft', 'iii', 'iii', 'iv']); got.push(w.vest === 'soft' ? 'soft vest' : 'armor plates'); } else if (w.vest !== 'iv') { w.vest = 'iv'; got.push('level 4 plates'); }
    if (w.helmet !== 'heavy' && Math.random() < 0.5) { w.helmet = 'heavy'; got.push('rifle helmet'); }
    const kind = pick(['frag', 'smoke', 'flash']), slot = ['bomb1', 'bomb2'].find(s => w.bombs[s + 'Kind'] === kind || w.bombs[s + 'Kind'] === 'none' || !w.bombs[s]); if (slot) { w.bombs[slot] = (w.bombs[slot + 'Kind'] === kind ? w.bombs[slot] : 0) + 1; w.bombs[slot + 'Kind'] = kind; got.push(BOMBS[kind].name.toLowerCase()); }
    for (const s in p.guns) { const g = p.guns[s]; p.ammo[s] ??= []; for (let i = 0; i < (g.tube ? g.cap : 2); i++) p.ammo[s].push(g.tube ? 1 : g.cap); } got.push('ammo', 'first aid'); this.armor(); p.showGear();
    const t = got.join(', '); this.game.ui.say('Supplies', t[0].toUpperCase() + t.slice(1), 4);
  }

  // ---------- The gas ----------
  inside(c, r) { // the next safe place lies anywhere inside this one, and has walkable ground in its middle
    const w = this.game.world, most = Math.max(0, Math.min(c.r, 820) - r); for (let i = 0; i < 200; i++) { const t = rand(6.28), d = Math.sqrt(Math.random()) * most * 0.85, x = c.x + Math.sin(t) * d, z = c.z + Math.cos(t) * d, k = w.cell(a.set(x, w.map.height(x, z), z)); if (Math.hypot(x, z) + r * 0.5 < 790 && k >= 0 && w.spot(k, b).distanceTo(a) < 4) return { x, z, r }; } return { x: c.x, z: c.z, r };
  }
  wall() {
    const g = new THREE.CylinderGeometry(1, 1, 1, 96, 1, true).translate(0, 0.5, 0); this.time = { value: 0 }; this.width = { value: WIDE };
    this.fog = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: this.time, r: this.width, dim: { value: this.game.world.night ? 0.16 : 1 } },
      vertexShader: 'varying vec3 p; varying vec2 u; void main(){ u=uv; vec4 w=modelMatrix*vec4(position,1.); p=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform float t,r,dim; varying vec3 p; varying vec2 u; float h(vec2 x){ return fract(sin(dot(x,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 x){ vec2 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ float a=abs(u.x*6.2832-3.1416); vec2 q=vec2(a*r*.075,p.y*.09-t*.12); float k=n(q)*.6+n(q*2.3+vec2(t*.1,3.))*.28+n(q*5.1)*.12;
        float top=1.-smoothstep(.15,1.,u.y+(k-.5)*.5); vec2 e=p.xz-cameraPosition.xz; float near=smoothstep(.5,5.,length(e))*smoothstep(.02,.4,abs(dot(normalize(e),vec2(sin(u.x*6.2832),cos(u.x*6.2832))))); gl_FragColor=vec4(vec3(.72,.66,.3)*(.7+.6*k)*dim, top*(.35+.75*k)*near); #include <colorspace_fragment>
        }`.replace(' #include', '\n#include') }));
    this.fog.frustumCulled = false; this.fog.renderOrder = 3; this.game.scene.add(this.fog); this.haze = new THREE.Mesh(new THREE.SphereGeometry(45, 24, 12), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, fog: false, toneMapped: false })); this.haze.visible = false; this.haze.renderOrder = 4; this.haze.frustumCulled = false; this.game.scene.add(this.haze); // hides the sky when you stand in it
    this.clear = this.game.scene.fog.color.clone(); this.thin = this.game.scene.fog.density;
  }
  far(p) { return Math.hypot(p.x - this.safe.x, p.z - this.safe.z) - this.safe.r; } // above 0: in the gas
  gas(dt) {
    const g = this.game, p = g.player, S = STAGES[this.stage];
    if (S) { this.clock -= dt;
      if (this.moving) { const k = 1 - clamp(this.clock / S[1], 0, 1); for (const c of ['x', 'z', 'r']) this.safe[c] = this.from[c] + (this.goal[c] - this.from[c]) * k; if (this.clock <= 0) { this.moving = false; this.stage++; this.from = { ...this.goal }; const n = STAGES[this.stage]; if (n) { this.clock = n[0]; this.goal = this.inside(this.safe, n[2]); if (this.stage < 4) this.airdrop(); } } }
      else if (this.clock <= 0) { this.moving = true; this.clock = S[1]; this.from = { ...this.safe }; g.ui.say('The gas is moving', this.toward() , 4); play('beep', { volume: 0.5, rate: 0.7 }); } }
    this.time.value += dt; this.width.value = this.safe.r; this.fog.position.set(this.safe.x, -6, this.safe.z); this.fog.scale.set(Math.max(0.01, this.safe.r), 44, Math.max(0.01, this.safe.r));
    const bite = dt * (1 / 60 + 1 / 26); for (const x of g.squad.alive) if (this.far(x.pos) > 0) { x.slow += dt; x.body.air -= bite; } else x.slow = 0;
    const deep = p.chute ? -9 : this.far(p.feet), F = g.scene.fog, k = clamp(deep / 4 + 0.5, 0, 1); F.color.lerpColors(this.clear, a2.setRGB(0.5, 0.45, 0.2).multiplyScalar(g.world.night ? 0.12 : 1), k); F.density = this.thin + k * 0.055; this.haze.visible = k > 0; this.haze.position.copy(p.head); this.haze.material.color.copy(F.color); this.haze.material.opacity = k * 0.94;
    if (deep > 0 && !p.dead && !g.over) { p.life.air -= bite; this.choke = (this.choke ?? 0) - dt; if (this.choke < 0) { this.choke = 1.7; play('breath', { volume: 0.9, rate: 1.5 }); g.ui.say('You are in the gas', this.toward(), 1.7); } }
  }
  toward() { const c = this.moving || this.far(this.game.player.feet) <= 0 ? this.goal : this.safe, d = Math.hypot(this.game.player.feet.x - c.x, this.game.player.feet.z - c.z) - c.r; return d < 0 ? 'You are safe here' : `Safe: ${Math.round(d + 1)} m ${this.game.bearing(V(c.x, 0, c.z))}`; }

  // ---------- The bots ----------
  hear(x, at) { x.noise = { at: at.clone(), t: this.game.time }; }
  seek(x) {
    if (x.wait < 0 && !x.slow && Math.random() < 0.45 && this.far(x.pos) < -10 && this.left > 4) { x.wait = rand(3, 9); return null; } // searches the spot first
    // where one goes when nobody is in view: out of the gas first, then toward shots, then the next place to search
    const w = this.game.world, c = this.goal, off = Math.hypot(x.pos.x - c.x, x.pos.z - c.z), P = x.pos; let to = null, wide = 6; x.rush = off > c.r; // a long way to go: at a run
    if (off > c.r * 0.85 && (this.moving || this.clock < 45 || off > c.r + 60 || this.far(P) > -8)) to = a.set(c.x, 0, c.z);
    else if (x.noise && this.game.time - x.noise.t < 25 && Math.random() < 0.6) { to = a.copy(x.noise.at); x.noise = null; wide = 14; }
    else if (this.left <= 8) { const f = this.alive.filter(f => f !== x).sort((m, n) => m.feet.distanceToSquared(P) - n.feet.distanceToSquared(P))[0]; if (f) { to = a.copy(f.feet); wide = 12; } }
    if (!to) { if (!x.place || Math.hypot(x.place.x - P.x, x.place.z - P.z) < x.place.r * 0.8 && Math.random() < 0.3) x.place = pick(this.places.filter(q => Math.hypot(q.x - c.x, q.z - c.z) < c.r + q.r * 0.3)) ?? { x: c.x, z: c.z, r: Math.max(8, c.r) }; to = a.set(x.place.x, 0, x.place.z); wide = x.place.r * 0.9; }
    to.x += rand(-wide, wide); to.z += rand(-wide, wide); b.copy(to).sub(P).setY(0); const l = b.length(); if (l > 34) to.copy(P).addScaledVector(b, 34 / l); to.y = w.map.height(to.x, to.z); // one stretch at a time
    const k = w.cell(to); return k < 0 ? null : w.spot(k, V());
  }

  // ---------- Who is left ----------
  killed(x, part) {
    if (x.counted) return; x.counted = true; const g = this.game, mine = !x.by && (x.body.wounds.length > 0 || x.body.cause && x.body.cause !== 'Lung collapsed'); // not the gas, and not another bot
    if (mine) { g.stats.kills++; if (part === 'head') g.stats.heads++; } if (g.over) return;
    this.left = this.alive.length; if (mine) g.ui.say('You got one', `${this.left} left`, 1.8); if (this.left === 1 && !g.player.dead) this.end();
  }
  fell() { // you died
    const g = this.game, place = g.squad.alive.length + 1; if (g.over) return; if (g.player.life.air < 0.36 && this.far(g.player.feet) > -2) g.player.cause = 'The gas got you'; g.over = 'lost'; this.clearAir(); g.stats.versus = `${nth(place)} of ${N}. ${g.player.cause ?? ''}`; g.ui.say(g.player.cause ?? '', `You came ${nth(place)}`, 3); setTimeout(() => g.match === this && g.ui.show('missions'), 3000);
  }
  end() { const g = this.game; g.over = 'won'; this.clearAir(); g.stats.versus = `Winner. Last one of ${N} alive`; g.ui.say('You won', `The last one of ${N} alive`, 5); setTimeout(() => g.match === this && g.ui.show('missions'), 5000); }
  clearAir() { this.haze.visible = false; this.game.scene.fog.density = this.thin; }
  stop() { const g = this.game; this.rush?.stop(); this.rush = null; this.pack(); for (const d of this.drops) this.toss(d.silk); for (const q of [...this.gifts, ...this.drops.filter(d => d.gun).map(d => d.gun)]) q.then(o => o.remove()); this.fog.removeFromParent(); this.fog.geometry.dispose(); this.fog.material.dispose(); this.haze.removeFromParent(); this.haze.geometry.dispose(); this.haze.material.dispose(); this.boxGroup.removeFromParent(); this.boxGroup = null; g.squad.loot = null; g.player.chute = false; }
  update(dt) {
    const g = this.game; this.fly(dt); this.falling(dt); if (g.over) return; if (g.player.chute && !this.told && g.stats.time > 1.5) { this.told = true; g.ui.say('Free fall', 'Steer with the left stick. Your parachute opens by itself', 6); } this.gas(dt); for (const c of this.crates) { const near = c.at.distanceToSquared(g.player.feet) < 150 ** 2; if (c.o) c.o.visible = near; if (c.full) c.light.visible = near; }
    for (const x of g.squad.list) if (!x.dead) { x.idle = x.body.out ? x.idle + dt : x.gunFall ? x.idle + dt * 0.24 : 0; if (x.idle > 6 || x.body.gone) { x.body.dead = true; x.die(null, 'blood'); this.killed(x); } }
  }
  text() { const S = STAGES[this.stage]; return `${this.left} left. ${!S ? 'Last stand' : this.moving ? `Gas moving! ${this.toward()}` : `Gas in ${time(this.clock)}`}`; }
  map(g, x, y, s) { // the island from above: x, y is the top left corner, s the size in pixels
    const p = this.game.player, w = this.game.world, R = 1000, k = s / R / 2, at = (u, v) => [x + (u + R) * k, y + (v + R) * k], c = document.createElement('canvas');
    if (!this.chart) { const n = 256; c.width = c.height = n; const h = c.getContext('2d'), I = h.createImageData(n, n), M = w.map; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = ((i + 0.5) / n * 2 - 1) * R, v = ((j + 0.5) / n * 2 - 1) * R, H = M.height(u, v), T = M.cover(u, v), o = (j * n + i) * 4, t = H < 0 ? [24, 52, 66] : H < 2 ? [168, 152, 108] : M.trails.on(u, v) ? [176, 158, 118] : [88 + H * 1.2 - 40 * T, 106 + H * 0.8 - 34 * T, 62 + H * 0.8 - 22 * T]; I.data.set([...t, 255], o); } h.putImageData(I, 0, 0); h.fillStyle = '#e9e4d2'; for (const [, u, v, r] of SITES) { h.globalAlpha = 0.5; h.beginPath(); h.arc((u / R + 1) * n / 2, (v / R + 1) * n / 2, r / R * n / 2, 0, 7); h.fill(); } this.chart = c; }
    g.save(); g.beginPath(); g.roundRect(x, y, s, s, 8); g.clip(); g.drawImage(this.chart, x, y, s, s); if (s > 240) { g.font = `600 ${Math.round(s / 30)}px sans-serif`; g.textAlign = 'center'; g.fillStyle = '#fff'; g.shadowColor = '#000'; g.shadowBlur = 4; for (const [n, u, v, r] of SITES) { const q = at(u, v - r - 14); g.fillText(n, ...q); } g.shadowBlur = 0; g.textAlign = 'left'; }
    g.fillStyle = 'rgba(196,176,60,.5)'; g.beginPath(); g.rect(x, y, s, s); g.arc(...at(this.safe.x, this.safe.z), this.safe.r * k, 0, Math.PI * 2, true); g.fill('evenodd');
    if (STAGES[this.stage]) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(...at(this.goal.x, this.goal.z), Math.max(2, this.goal.r * k), 0, 7); g.stroke(); }
    g.fillStyle = '#ff8a2a'; for (const d of this.drops) if (d.c.full || d.silk) { const [u, v] = at(d.at.x, d.at.z); g.fillRect(u - 3, v - 3, 6, 6); }
    const e = new THREE.Euler().setFromQuaternion(p.eyes.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y; g.translate(...at(p.feet.x, p.feet.z)); g.rotate(-e); g.fillStyle = '#ff5a40'; g.strokeStyle = '#000'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -8); g.lineTo(5.5, 6); g.lineTo(0, 3); g.lineTo(-5.5, 6); g.closePath(); g.fill(); g.stroke(); g.restore();
  }
}
const a2 = new THREE.Color();
