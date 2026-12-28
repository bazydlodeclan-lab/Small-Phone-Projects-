// Bullets in flight, smoke, sparks, blood, bullet holes and ejected brass
import { flare } from './light.js';
import * as THREE from 'three';
import { CAL, RULES } from './data.js';
import { play, rand, clamp } from './core.js';

const GRAVITY = 9.81, STEP = 0.002;
const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), s = new THREE.Vector3();
const Z = new THREE.Vector3(0, 0, 1), FRONT = new THREE.Vector3(0, 0, -1);

function paint(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const softDot = () => paint(128, (g, n) => {
  for (let i = 0; i < 26; i++) {
    const x = n / 2 + rand(-20, 20), y = n / 2 + rand(-20, 20), r = rand(18, 42), k = g.createRadialGradient(x, y, 0, x, y, r);
    k.addColorStop(0, 'rgba(255,255,255,.13)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, n, n);
  }
});
const flashShape = () => paint(128, (g, n) => {
  g.translate(n / 2, n / 2);
  for (let i = 0; i < 9; i++) { g.rotate(rand(0.5, 1)); const k = g.createLinearGradient(0, 0, rand(35, 62), 0); k.addColorStop(0, 'rgba(255,240,200,.9)'); k.addColorStop(1, 'rgba(255,140,40,0)'); g.fillStyle = k; g.beginPath(); g.moveTo(0, -9); g.lineTo(62, 0); g.lineTo(0, 9); g.fill(); }
  const k = g.createRadialGradient(0, 0, 0, 0, 0, 34); k.addColorStop(0, 'rgba(255,255,240,1)'); k.addColorStop(1, 'rgba(255,170,60,0)'); g.fillStyle = k; g.fillRect(-64, -64, 128, 128);
});

// one draw call for all the little pictures that always face you
export const DIM = { value: 1 }; // smoke is dark at night
class Particles {
  constructor(scene, texture, additive, max = 150) {
    const g = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(1, 1);
    g.index = p.index; g.setAttribute('position', p.attributes.position); g.setAttribute('uv', p.attributes.uv);
    this.pos = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.col = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    g.setAttribute('iPos', this.pos); g.setAttribute('iCol', this.col); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { map: { value: texture }, dim: additive ? { value: 1 } : DIM }, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: 'attribute vec4 iPos; attribute vec4 iCol; varying vec2 vUv; varying vec4 vCol; void main(){ vUv=uv; vCol=iCol; vec4 p=viewMatrix*vec4(iPos.xyz,1.); p.xy+=position.xy*iPos.w; gl_Position=projectionMatrix*p; }',
      defines: additive ? { HOT: '0.95' } : {}, fragmentShader: '#include <common>\nuniform sampler2D map; uniform float dim; varying vec2 vUv; varying vec4 vCol; void main(){ gl_FragColor=texture2D(map,vUv)*vCol*vec4(vec3(dim),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.max = max; this.list = []; scene.add(this.mesh);
  }
  add(pos, o) { if (this.list.length < this.max) this.list.push({ p: pos.clone(), v: o.v ?? new THREE.Vector3(), age: 0, life: o.life, s0: o.size, s1: o.grow ?? o.size, c: o.color, a: o.alpha ?? 1, g: o.g ?? 0 }); }
  update(dt, wind) {
    let n = 0;
    this.list = this.list.filter(e => (e.age += dt) < e.life);
    for (const e of this.list) {
      e.v.y -= e.g * dt; e.v.multiplyScalar(Math.exp(-dt * (e.g ? 0.5 : 3))); e.p.addScaledVector(e.v, dt); if (wind) e.p.addScaledVector(wind, dt * Math.min(0.35, e.age * 0.3)); // slower close to the ground
      const t = e.age / e.life;
      this.pos.setXYZW(n, e.p.x, e.p.y, e.p.z, e.s0 + (e.s1 - e.s0) * Math.sqrt(t));
      this.col.setXYZW(n++, e.c[0], e.c[1], e.c[2], e.a * (1 - t));
    }
    this.mesh.geometry.instanceCount = n; this.pos.needsUpdate = this.col.needsUpdate = true;
  }
}
class Decals {
  constructor(scene, texture, max) {
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: texture, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), max);
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = 2; this.max = max; this.clear(); scene.add(this.mesh);
  }
  clear() { this.i = 0; this.mesh.count = 0; }
  add(point, normal, size, slot = this.i++) {
    q.setFromUnitVectors(Z, normal).multiply(new THREE.Quaternion().setFromAxisAngle(Z, rand(6.28)));
    this.mesh.setMatrixAt(slot % this.max, m.compose(a.copy(point).addScaledVector(normal, 0.004), q, s.setScalar(size)));
    this.mesh.count = Math.min(this.i, this.max); this.mesh.instanceMatrix.needsUpdate = true; return slot;
  }
}

const V = new THREE.Vector3();
export class Effects {
  constructor(scene, game) {
    this.game = game; this.pools = []; this.bullets = []; this.shells = [];
    this.smoke = new Particles(scene, softDot(), false, 260); this.fog = new Particles(scene, softDot(), false, 70); this.clouds = []; this.glow = new Particles(scene, flashShape(), true, 60);
    this.holes = new Decals(scene, paint(64, (g, n) => { const k = g.createRadialGradient(32, 32, 2, 32, 32, 30); k.addColorStop(0, 'rgba(5,5,5,1)'); k.addColorStop(0.25, 'rgba(20,18,16,.95)'); k.addColorStop(0.4, 'rgba(120,112,100,.6)'); k.addColorStop(1, 'rgba(120,112,100,0)'); g.fillStyle = k; g.fillRect(0, 0, n, n); }), 90);
    this.blood = new Decals(scene, paint(128, (g, n) => { for (let i = 0; i < 46; i++) { const r = rand() ** 2 * 50, t = rand(6.28); g.fillStyle = `rgba(${70 + rand(30)},4,4,${rand(0.5, 0.95)})`; g.beginPath(); g.arc(64 + Math.cos(t) * r, 64 + Math.sin(t) * r, rand(1.5, 15 * (1 - r / 58)), 0, 7); g.fill(); } }), 160);
    this.streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3, 1.2), transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }), 80);
    this.brass = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.04, 7), new THREE.MeshStandardMaterial({ color: 0xc9963c, metalness: 1, roughness: 0.28 }), 40);
    this.bits = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.5).scale(1, 0.35, 0.8), new THREE.MeshStandardMaterial({ roughness: 0.45, side: THREE.DoubleSide }), 130); this.bits.setColorAt(0, new THREE.Color()); this.shards = [];
    for (const e of [this.streaks, this.brass, this.bits]) { e.frustumCulled = false; e.count = 0; scene.add(e); }
    this.marks = new THREE.Group(); this.markN = 0; scene.add(this.marks); for (let i = 0; i < 8; i++) { const c = document.createElement('canvas'); c.width = c.height = 128; const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; const o = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false, sizeAttenuation: false })); o.g = c.getContext('2d'); o.scale.setScalar(0.09); o.renderOrder = 14; o.visible = false; this.marks.add(o); }
  }
  mark(p, harm, color) { // you hit someone: a small cross, and how much it took
    const o = this.marks.children[this.markN++ % 8], g = o.g; g.clearRect(0, 0, 128, 128); g.lineCap = 'round'; for (const [w, c] of [[8, '#000000a0'], [4, color]]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { g.moveTo(64 + x * 7, 64 + y * 7); g.lineTo(64 + x * 17, 64 + y * 17); } g.stroke(); }
    if (harm) { g.font = '700 34px system-ui, sans-serif'; g.textAlign = 'center'; g.lineWidth = 6; g.strokeStyle = '#000000a0'; g.strokeText(harm, 64, 36); g.fillStyle = color; g.fillText(harm, 64, 36); }
    o.material.map.needsUpdate = true; o.position.copy(p); o.age = 0; o.visible = true; if (this.game.time - (this.ticked ?? -1) > 0.04) { this.ticked = this.game.time; play('switch', { volume: 0.3, rate: 1.7 }); }
  }
  clear() { this.shards = []; this.clouds = []; this.fog.list = []; for (const e of this.bullets) e.mesh?.removeFromParent(); this.pools = []; this.bullets = []; for (const e of this.shells ?? []) e.mesh?.removeFromParent(); this.shells = []; this.holes.clear(); this.blood.clear(); }

  // from = the enemy who fired, or null for you
  shoot(pos, dir, cal, from, tracer = 0, mesh, hush) { if (!from) this.game.match?.fired?.(pos, dir, cal, tracer, hush); else if (!from.friend) this.game.match?.volley?.(from, pos, dir, cal); if (mesh) this.game.scene.add(mesh); let shell = null; if (CAL[cal].pellets) { const s = this.shell, now = this.game.time; shell = s && s.now === now && s.from === from && s.p.distanceToSquared(pos) < 1e-6 ? s : this.shell = { now, from, p: pos.clone() }; } // pellets of one shell know each other
    this.bullets.push({ shell, mesh, p: pos.clone(), start: pos.clone(), v: dir.clone().multiplyScalar(CAL[cal].v), cal: CAL[cal], from, age: 0, tracer, hush, passed: false }); }

  update(dt) {
    for (const o of this.marks.children) if (o.visible) { o.age += dt; o.material.opacity = clamp(2 - o.age * 3, 0, 1); if (o.age > 0.67) o.visible = false; }
    let n = 0; const wind = this.game.wind.v; // drag pulls a bullet toward the speed of the air around it, so it drifts
    this.bullets = this.bullets.filter(e => {
      a.copy(e.p);
      const steps = Math.max(1, Math.round(dt / STEP)), fall = RULES.straight && !e.cal.boom ? 0 : GRAVITY;
      for (let i = 0; i < steps; i++) { const v = e.v.length(); e.v.multiplyScalar(1 - e.cal.k * v * STEP); if (fall) e.v.addScaledVector(wind, e.cal.k * v * STEP).y -= fall * STEP; b.copy(e.v).multiplyScalar(STEP); e.p.add(b); }
      e.age += dt;
      d.subVectors(e.p, a);
      const len = d.length(); d.divideScalar(len);
      const wall = this.game.world.hit(a, d, len), max = wall ? wall.distance : len; if (this.game.lights.lit) this.game.lights.shot(a, d, max); this.game.world.glass?.shot(this.game, a, d, max);
      if (this.game.struck(e, a, d, max)) { e.mesh?.removeFromParent(); return false; }
      const door = wall?.mover?.door; if (door && !e.cal.boom) { const on = door.shot(e, wall.point, d); play(door.steel ? 'steel' : 'dirt', { at: wall.point, volume: door.steel ? 0.5 : 0.9, rate: door.steel ? 1.5 : 1.4, far: 5 }); if (door.steel) this.spark(wall.point, d); this.game.landed(e, wall.point); if (!on) return false; e.p.copy(wall.point).addScaledVector(d, 0.07); return true; }
      const ride = wall?.mover?.ride, on = ride && wall.point.clone(); if (ride && !e.cal.boom) ride.shot(e, on, d);
      if (wall && !e.cal.boom && this.game.world.soft?.(wall.point)) { this.impact(wall, d, e); e.v.multiplyScalar(0.9); e.p.copy(wall.point).addScaledVector(d, 0.03); return e.v.length() > 60; }
      if (wall && !e.cal.boom && this.pierce(wall, d, e)) return true;
      if (wall) { e.mesh?.removeFromParent(); if (e.cal.boom) { const way = d.clone(); this.game.arrived(e, wall.point.clone().addScaledVector(d, -0.05)); if (ride && on.distanceTo(e.start) > 5) ride.shell(e.cal.boom, on, way); d.copy(way); } this.impact(wall, d, e); return false; }
      if (e.mesh) { e.mesh.position.copy(e.p); e.mesh.quaternion.setFromUnitVectors(FRONT, d); if (/pg7|pod/.test(e.cal.boom)) { this.smoke.add(e.p, { life: rand(1, 2), size: 0.15, grow: 0.9, color: [0.72, 0.72, 0.72], alpha: 0.35 }); this.glow.add(b.copy(e.p).addScaledVector(d, -0.3), { life: 0.05, size: 0.5, color: [4, 2.4, 1] }); } if (e.age > 4.5) { e.mesh.removeFromParent(); return false; } }
      if (n < 80 && e.tracer && e.age > 0.012) {
        const l = Math.min(len * 0.8, 9);
        q.setFromUnitVectors(Z, d);
        this.streaks.setMatrixAt(n++, m.compose(b.copy(e.p).addScaledVector(d, -l / 2), q, s.set(0.014 * e.tracer, 0.014 * e.tracer, l)));
      }
      return e.age < 5;
    });
    this.streaks.count = n; this.streaks.instanceMatrix.needsUpdate = true;
    for (const c of this.clouds) { // smoke grenades keep pouring for most of a minute
      c.t += dt; c.r = Math.min(5, c.t * 0.75) * (c.t > c.time ? Math.max(0, 1 - (c.t - c.time) / 12) : 1);
      if (c.t < c.time && (c.next -= dt) < 0) { c.next = 0.24; this.fog.add(a.copy(c.p).add(b.set(rand(-0.4, 0.4), rand(0.2, 0.7), rand(-0.4, 0.4))), { life: 14, size: 0.8, grow: rand(4, 6), color: c.color, alpha: 0.8, v: new THREE.Vector3(rand(-1.1, 1.1) * 3, rand(0.1, 0.8) * 3, rand(-1.1, 1.1) * 3) }); if (rand() < 0.2) play('hiss', { at: c.p, volume: 0.35, far: 4 }); }
    }
    this.clouds = this.clouds.filter(c => c.t < c.time + 12);
    n = 0; this.shards = this.shards.filter(e => {
      if ((e.age += dt) > e.life) return false;
      if (!e.rest) { e.v.y -= GRAVITY * dt; e.p.addScaledVector(e.v, dt); e.r.x += dt * e.w; e.r.y += dt * e.w * 0.7; if (e.p.y < e.floor) { e.p.y = e.floor; e.v.multiplyScalar(0.35); e.v.y *= -1; e.w *= 0.4; if (Math.abs(e.v.y) < 0.4) e.rest = true; } }
      this.bits.setMatrixAt(n, m.compose(e.p, q.setFromEuler(e.r), s.setScalar(e.size * Math.min(1, (e.life - e.age) * 2)))); this.bits.setColorAt(n++, e.c); return true;
    });
    this.bits.count = n; this.bits.instanceMatrix.needsUpdate = this.bits.instanceColor.needsUpdate = true;
    this.smoke.update(dt, wind); this.glow.update(dt); this.fog.update(dt, wind);
    n = 0;
    this.shells = this.shells.filter(e => {
      e.age += dt;
      if (!e.rest) {
        e.v.y -= GRAVITY * dt; e.p.addScaledVector(e.v, dt); e.r.x += dt * 14; e.r.z += dt * 9;
        if (e.p.y < e.floor) { e.p.y = e.floor; if (!e.rang) { play('shell', { at: e.p, volume: 0.35, far: 1 }); e.rang = true; } e.v.multiplyScalar(0.35); e.v.y *= -1; if (Math.abs(e.v.y) < 0.4) { e.rest = true; e.r.x = 0; e.r.z = e.mesh ? 0 : Math.PI / 2; } }
      }
      if (e.mesh) { e.mesh.position.copy(e.p); e.mesh.rotation.copy(e.r); if (e.age > 30) e.mesh.removeFromParent(); return e.age <= 30; }
      this.brass.setMatrixAt(n++, m.compose(e.p, q.setFromEuler(e.r), s.setScalar(e.size)));
      return e.age < 12;
    });
    this.brass.count = n; this.brass.instanceMatrix.needsUpdate = true;
  }
  drip(pos) { this.blood.add(pos, new THREE.Vector3(0, 1, 0), rand(0.05, 0.13)); }
  pool(pos, normalUp = new THREE.Vector3(0, 1, 0)) { const o = { p: pos.clone(), n: normalUp, turn: new THREE.Quaternion().setFromAxisAngle(Z, rand(6.28)), size: 0.15, slot: this.blood.i }; this.blood.add(pos, normalUp, 0.1); this.pools.push(o); return o; }
  spread(o, ml) { // a pool of blood grows with what was lost
    const size = Math.min(1.7, 0.2 + Math.sqrt(ml) * 0.032); if (size < o.size + 0.02 || this.blood.i - o.slot >= this.blood.max) return; o.size = size;
    this.blood.mesh.setMatrixAt(o.slot % this.blood.max, m.compose(a.copy(o.p).addScaledVector(o.n, 0.006), q.setFromUnitVectors(Z, o.n).multiply(o.turn), s.setScalar(size))); this.blood.mesh.instanceMatrix.needsUpdate = true;
  }
  spark(pos, dir) { // a bullet stopped by armor
    for (let i = 0; i < 3; i++) this.smoke.add(pos, { life: rand(0.3, 0.6), size: 0.04, grow: 0.35, color: [0.5, 0.47, 0.4], alpha: 0.6, v: dir.clone().multiplyScalar(-rand(0.5, 2)).add(new THREE.Vector3(rand(-0.8, 0.8), rand(0.8), rand(-0.8, 0.8))) });
    this.glow.add(pos, { life: 0.06, size: 0.2, color: [2, 1.6, 0.9] });
  }
  toll(wall, c, v) { return this.game.world.thick(wall) * 35 * (c.cm ?? 1) ** 2 * (v / 400) ** 0.6 * (v > 550 ? 1.4 : 1) * c.exp ** 1.5; }
  through(from, dir, far, c) { // could this kind of bullet still hurt someone behind what is in the way?
    const p = V.copy(from); let v = c.v; for (let i = 0; i < 8; i++) { const w = this.game.world.hit(p, dir, far); if (!w) return true; const E = 0.0005 * c.g * v * v, left = E - this.toll(w, c, v); if (left < 200) return false; v *= Math.sqrt(left / E); far -= w.distance + 0.03; if (far <= 0) return true; p.copy(w.point).addScaledVector(dir, 0.03); }
    return false;
  }
  // Does it come out the other side? A bullet loses energy to its width, its speed and what is in the way (measured in centimetres of pine)
  pierce(wall, dir, bullet) {
    const c = bullet.cal, v = bullet.v.length(), E = 0.0005 * c.g * v * v, lost = this.toll(wall, c, v), left = E - lost; if (left < 45) return false;
    this.impact(wall, dir, bullet); const out = wall.face.normal.clone(); if (out.dot(dir) < 0) out.negate(); this.holes.add(wall.point, out, 0.09); this.smoke.add(wall.point, { life: 0.6, size: 0.05, grow: 0.8, color: [0.42, 0.37, 0.3], alpha: 0.4, v: dir.clone().multiplyScalar(2.5) });
    const off = 0.05 * lost / E; bullet.v.multiplyScalar(Math.sqrt(left / E)).addScaledVector(a.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)), off * v); bullet.p.copy(wall.point).addScaledVector(dir, 0.03); return true;
  }
  impact(wall, dir, bullet) {
    const normal = wall.face.normal.clone(); if (normal.dot(dir) > 0) normal.negate();
    const p = wall.point, big = Math.min(2, 0.6 + bullet.cal.dmg / 90);
    this.holes.add(p, normal, 0.07 * big);
    for (let i = 0; i < 3; i++) this.smoke.add(p, { life: rand(0.5, 1.1), size: 0.06, grow: 0.7 * big, color: [0.42, 0.37, 0.3], alpha: 0.5, v: normal.clone().multiplyScalar(rand(0.6, 2.4)).add(new THREE.Vector3(rand(-0.4, 0.4), rand(0.5), rand(-0.4, 0.4))) });
    if (normal.y < 0.7) this.glow.add(p, { life: 0.07, size: 0.16 * big, color: [1, 0.8, 0.5] });
    play('dirt', { at: p, volume: 0.8, far: 5 });
    this.game.landed(bullet, p);
  }
  flash(pos, dir, big, quiet) {
    if (!quiet) { flare(pos, 3.2 * big); this.glow.add(pos, { life: 0.045, size: 0.26 * big, color: [2.4, 1.8, 1.1] }); this.glow.add(a.copy(pos).addScaledVector(dir, 0.12 * big), { life: 0.04, size: 0.16 * big, color: [2, 1.4, 0.8] }); }
    this.smoke.add(pos, { life: 0.7, size: 0.05, grow: 0.5 * big, color: [0.6, 0.6, 0.6], alpha: quiet ? 0.14 : 0.22, v: dir.clone().multiplyScalar(1.6) });
  }
  glint(x) { // sunlight flashing in a scope that points at you
    if (rand() > 0.3) return; const p = this.game.player.head; a.set(0, 0.23, -0.57).applyMatrix4(x.gunMatrix); const d = a.distanceTo(p); this.glow.add(a.addScaledVector(b.subVectors(p, a).normalize(), 0.1), { life: 0.09, size: 0.1 + d * rand(0.002, 0.009), color: [3, 2.9, 2.6] });
  }
  bleed(pos, dir) {
    for (let i = 0; i < 4; i++) this.smoke.add(pos, { life: rand(0.25, 0.5), size: 0.05, grow: rand(0.2, 0.4), color: [0.28, 0.01, 0.01], alpha: 0.75, g: 5, v: dir.clone().multiplyScalar(rand(0.5, 3)).add(new THREE.Vector3(rand(-0.6, 0.6), rand(0.8), rand(-0.6, 0.6))) });
    const back = this.game.world.hit(pos, dir, 3);
    if (back) { const n = back.face.normal.clone(); if (n.dot(dir) > 0) n.negate(); this.blood.add(back.point, n, rand(0.3, 0.7)); }
  }
  eject(pos, right, size, floor, mesh = null) { // mesh: a round that was never fired
    if (mesh) this.brass.parent.add(mesh);
    this.shells.push({ p: pos.clone(), v: right.clone().multiplyScalar(rand(1.6, 2.6)).add(new THREE.Vector3(0, rand(1, 1.9), 0)), r: new THREE.Euler(rand(6), rand(6), rand(6)), age: 0, floor: floor + 0.006, size, mesh });
    if (this.shells.length > 40) this.shells.shift().mesh?.removeFromParent();
  }
  burst(p, push, n, color, size, wild = 3, floor = p.y - 1) { // pieces flying off something that broke
    for (let i = 0; i < n; i++) this.shards.push({ p: p.clone().add(new THREE.Vector3(rand(-0.04, 0.04), rand(-0.04, 0.04), rand(-0.04, 0.04))), v: push.clone().multiplyScalar(rand(0.2, 1)).add(new THREE.Vector3(rand(-wild, wild), rand(-wild * 0.4, wild), rand(-wild, wild))), r: new THREE.Euler(rand(6), rand(6), 0), w: rand(8, 26), age: 0, life: rand(3, 6), size: size * rand(0.5, 1.3), c: new THREE.Color(color).multiplyScalar(rand(0.75, 1.15)), floor: floor + 0.01 });
    if (this.shards.length > 130) this.shards.splice(0, this.shards.length - 130);
  }
  flashbang(p) {
    flare(p, 260); this.glow.add(p, { life: 0.12, size: 5, color: [5, 5, 5] });
    for (let i = 0; i < 14; i++) this.smoke.add(p, { life: rand(1.5, 3), size: 0.4, grow: rand(1.5, 3), color: [0.75, 0.75, 0.75], alpha: 0.5, v: new THREE.Vector3(rand(-3, 3), rand(3), rand(-3, 3)) });
  }
  pop(p) { // a 30 mm shell: small and quick, so thirty a second stay smooth
    const y = this.game.world.floor(p.x, p.y + 0.3, p.z, 3) ?? p.y - 1; flare(p, 40); this.glow.add(p, { life: 0.07, size: 1.5, color: [7, 5, 3] });
    for (let i = 0; i < 4; i++) this.smoke.add(p, { life: rand(0.7, 1.8), size: 0.3, grow: rand(1.2, 2.2), color: i % 2 ? [0.42, 0.37, 0.3] : [0.2, 0.18, 0.16], alpha: 0.5, v: new THREE.Vector3(rand(-2.5, 2.5), rand(1, 6), rand(-2.5, 2.5)) }); if (p.y - y < 1) this.holes.add(a.copy(p).setY(y), new THREE.Vector3(0, 1, 0), 0.7);
  }
  explode(p, size, fire) { // flash, dirt thrown up, dark smoke and pieces. size 1 = hand grenade
    const y = this.game.world.floor(p.x, p.y + 0.3, p.z, 3) ?? p.y - 1;
    flare(p, 160 * size); this.glow.add(p, { life: 0.09, size: 4.5 * size, color: [7, 5.5, 3.5] }); this.glow.add(p, { life: 0.22, size: 2.6 * size, color: [4, 1.9, 0.6] });
    if (fire) for (let i = 0; i < 12; i++) this.glow.add(a.copy(p).add(b.set(rand(-1, 1), rand(1.4), rand(-1, 1)).multiplyScalar(size * 0.8)), { life: rand(0.35, 0.9), size: size, grow: size * rand(1.6, 3), color: [2.6, rand(0.7, 1.2), 0.22], v: new THREE.Vector3(rand(-3, 3), rand(2, 6), rand(-3, 3)) });
    for (let i = 0; i < 26; i++) this.smoke.add(p, { life: rand(1.4, 4.5), size: 0.35 * size, grow: rand(1.8, 4) * size, color: i % 3 ? [0.33, 0.29, 0.24] : [0.13, 0.12, 0.11], alpha: 0.6, v: new THREE.Vector3(rand(-1, 1), rand(0.1, 1.5), rand(-1, 1)).multiplyScalar(rand(3, 11) * size) });
    if (p.y - y < 1) { for (let i = 0; i < 16; i++) { const t = i / 16 * 6.28; this.smoke.add(a.copy(p).setY(y + 0.15), { life: rand(0.8, 1.7), size: 0.3, grow: 2.2 * size, color: [0.5, 0.44, 0.36], alpha: 0.4, v: new THREE.Vector3(Math.cos(t), 0.08, Math.sin(t)).multiplyScalar(12 * size) }); } this.holes.add(a.copy(p).setY(y), new THREE.Vector3(0, 1, 0), 2.3 * size); }
    this.burst(p, new THREE.Vector3(0, 3, 0), 26, 0x3a342b, 0.05, 10 * size, y);
  }
  cloud(p, color, time = 45) { this.clouds.push({ p: p.clone(), color, time, t: 0, r: 0, next: 0 }); }
  fogged(from, to) { // is there smoke between two points?
    for (const c of this.clouds) { if (c.r < 1) continue; a.copy(c.p).addScaledVector(this.game.wind.v, Math.min(1.5, c.t * 0.1)).y += c.r * 0.35; d.subVectors(to, from); const l = d.length(), t = Math.max(0, Math.min(1, b.subVectors(a, from).dot(d) / (l * l))); if (b.copy(from).addScaledVector(d, t).distanceTo(a) < c.r * 0.85) return true; }
    return false;
  }
}

// how far up the barrel must point so the bullet meets the sight line at the zero distance
const solved = new Map();
export function flight(cal, dist, across) { // how far it drops and drifts on the way to that distance
  const { v: v0, k } = CAL[cal]; let v = v0, x = 0, y = 0, z = 0, vy = 0, vz = 0;
  while (x < dist && v > 30) { const f = k * Math.hypot(v, vy, vz - across) * STEP; v -= v * f; vy -= vy * f + GRAVITY * STEP; vz += (across - vz) * f; x += v * STEP; y += vy * STEP; z += vz * STEP; }
  return { drop: -y, drift: z };
}
export function elevation(cal, height, zero) {
  const key = cal + height.toFixed(3) + zero; if (RULES.straight && !CAL[cal].boom) return Math.atan(height / zero);
  if (solved.has(key)) return solved.get(key);
  let v = CAL[cal].v, x = 0, y = 0, vy = 0;
  while (x < zero) { const sp = Math.hypot(v, vy), k = 1 - CAL[cal].k * sp * STEP; v *= k; vy = vy * k - GRAVITY * STEP; x += v * STEP; y += vy * STEP; if (v < 30) break; }
  const e = Math.atan((height - y) / zero);
  solved.set(key, e);
  return e;
}
