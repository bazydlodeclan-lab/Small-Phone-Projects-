// Bullets in flight, smoke, sparks, blood, bullet holes and ejected brass
import * as THREE from 'three';
import { CAL } from './data.js';
import { play, rand } from './core.js';

const GRAVITY = 9.81, STEP = 0.002;
const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), s = new THREE.Vector3();
const Z = new THREE.Vector3(0, 0, 1);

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
class Particles {
  constructor(scene, texture, additive, max = 150) {
    const g = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(1, 1);
    g.index = p.index; g.setAttribute('position', p.attributes.position); g.setAttribute('uv', p.attributes.uv);
    this.pos = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.col = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    g.setAttribute('iPos', this.pos); g.setAttribute('iCol', this.col); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { map: { value: texture } }, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: 'attribute vec4 iPos; attribute vec4 iCol; varying vec2 vUv; varying vec4 vCol; void main(){ vUv=uv; vCol=iCol; vec4 p=viewMatrix*vec4(iPos.xyz,1.); p.xy+=position.xy*iPos.w; gl_Position=projectionMatrix*p; }',
      fragmentShader: 'uniform sampler2D map; varying vec2 vUv; varying vec4 vCol; void main(){ gl_FragColor=texture2D(map,vUv)*vCol;\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.max = max; this.list = []; scene.add(this.mesh);
  }
  add(pos, o) { if (this.list.length < this.max) this.list.push({ p: pos.clone(), v: o.v ?? new THREE.Vector3(), age: 0, life: o.life, s0: o.size, s1: o.grow ?? o.size, c: o.color, a: o.alpha ?? 1, g: o.g ?? 0 }); }
  update(dt) {
    let n = 0;
    this.list = this.list.filter(e => (e.age += dt) < e.life);
    for (const e of this.list) {
      e.v.y -= e.g * dt; e.v.multiplyScalar(Math.exp(-dt * (e.g ? 0.5 : 3))); e.p.addScaledVector(e.v, dt);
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

export class Effects {
  constructor(scene, game) {
    this.game = game; this.pools = []; this.bullets = []; this.shells = [];
    this.smoke = new Particles(scene, softDot(), false); this.glow = new Particles(scene, flashShape(), true, 60);
    this.holes = new Decals(scene, paint(64, (g, n) => { const k = g.createRadialGradient(32, 32, 2, 32, 32, 30); k.addColorStop(0, 'rgba(5,5,5,1)'); k.addColorStop(0.25, 'rgba(20,18,16,.95)'); k.addColorStop(0.4, 'rgba(120,112,100,.6)'); k.addColorStop(1, 'rgba(120,112,100,0)'); g.fillStyle = k; g.fillRect(0, 0, n, n); }), 90);
    this.blood = new Decals(scene, paint(128, (g, n) => { for (let i = 0; i < 46; i++) { const r = rand() ** 2 * 50, t = rand(6.28); g.fillStyle = `rgba(${70 + rand(30)},4,4,${rand(0.5, 0.95)})`; g.beginPath(); g.arc(64 + Math.cos(t) * r, 64 + Math.sin(t) * r, rand(1.5, 15 * (1 - r / 58)), 0, 7); g.fill(); } }), 160);
    this.streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3, 1.2), transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }), 80);
    this.brass = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.04, 7), new THREE.MeshStandardMaterial({ color: 0xc9963c, metalness: 1, roughness: 0.28 }), 40);
    for (const e of [this.streaks, this.brass]) { e.frustumCulled = false; e.count = 0; scene.add(e); }
  }
  clear() { this.pools = []; this.bullets = []; this.shells = []; this.holes.clear(); this.blood.clear(); }

  // from = the enemy who fired, or null for you
  shoot(pos, dir, cal, from, tracer = 1) { this.bullets.push({ p: pos.clone(), start: pos.clone(), v: dir.clone().multiplyScalar(CAL[cal].v), cal: CAL[cal], from, age: 0, tracer, passed: false }); }

  update(dt) {
    let n = 0;
    this.bullets = this.bullets.filter(e => {
      a.copy(e.p);
      const steps = Math.max(1, Math.round(dt / STEP));
      for (let i = 0; i < steps; i++) { const v = e.v.length(); e.v.multiplyScalar(1 - e.cal.k * v * STEP); e.v.y -= GRAVITY * STEP; b.copy(e.v).multiplyScalar(STEP); e.p.add(b); }
      e.age += dt;
      d.subVectors(e.p, a);
      const len = d.length(); d.divideScalar(len);
      const wall = this.game.world.hit(a, d, len), max = wall ? wall.distance : len;
      if (this.game.struck(e, a, d, max)) return false;
      if (wall) { this.impact(wall, d, e); return false; }
      if (n < 80 && e.tracer && e.age > 0.012) {
        const l = Math.min(len * 0.8, 9);
        q.setFromUnitVectors(Z, d);
        this.streaks.setMatrixAt(n++, m.compose(b.copy(e.p).addScaledVector(d, -l / 2), q, s.set(0.014 * e.tracer, 0.014 * e.tracer, l)));
      }
      return e.age < 5;
    });
    this.streaks.count = n; this.streaks.instanceMatrix.needsUpdate = true;
    this.smoke.update(dt); this.glow.update(dt);
    n = 0;
    this.shells = this.shells.filter(e => {
      e.age += dt;
      if (!e.rest) {
        e.v.y -= GRAVITY * dt; e.p.addScaledVector(e.v, dt); e.r.x += dt * 14; e.r.z += dt * 9;
        if (e.p.y < e.floor) { e.p.y = e.floor; if (!e.rang) { play('shell', { at: e.p, volume: 0.35, far: 1 }); e.rang = true; } e.v.multiplyScalar(0.35); e.v.y *= -1; if (Math.abs(e.v.y) < 0.4) { e.rest = true; e.r.x = 0; e.r.z = Math.PI / 2; } }
      }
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
    if (!quiet) { this.glow.add(pos, { life: 0.045, size: 0.26 * big, color: [2.4, 1.8, 1.1] }); this.glow.add(a.copy(pos).addScaledVector(dir, 0.12 * big), { life: 0.04, size: 0.16 * big, color: [2, 1.4, 0.8] }); }
    this.smoke.add(pos, { life: 0.7, size: 0.05, grow: 0.5 * big, color: [0.6, 0.6, 0.6], alpha: quiet ? 0.14 : 0.22, v: dir.clone().multiplyScalar(1.6) });
  }
  bleed(pos, dir) {
    for (let i = 0; i < 4; i++) this.smoke.add(pos, { life: rand(0.25, 0.5), size: 0.05, grow: rand(0.2, 0.4), color: [0.28, 0.01, 0.01], alpha: 0.75, g: 5, v: dir.clone().multiplyScalar(rand(0.5, 3)).add(new THREE.Vector3(rand(-0.6, 0.6), rand(0.8), rand(-0.6, 0.6))) });
    const back = this.game.world.hit(pos, dir, 3);
    if (back) { const n = back.face.normal.clone(); if (n.dot(dir) > 0) n.negate(); this.blood.add(back.point, n, rand(0.3, 0.7)); }
  }
  eject(pos, right, size, floor) {
    this.shells.push({ p: pos.clone(), v: right.clone().multiplyScalar(rand(1.6, 2.6)).add(new THREE.Vector3(0, rand(1, 1.9), 0)), r: new THREE.Euler(rand(6), rand(6), rand(6)), age: 0, floor: floor + 0.006, size });
    if (this.shells.length > 40) this.shells.shift();
  }
  explode(p) {
    this.glow.add(p, { life: 0.12, size: 5, color: [5, 5, 5] });
    for (let i = 0; i < 14; i++) this.smoke.add(p, { life: rand(1.5, 3), size: 0.4, grow: rand(1.5, 3), color: [0.75, 0.75, 0.75], alpha: 0.5, v: new THREE.Vector3(rand(-3, 3), rand(3), rand(-3, 3)) });
  }
}

// how far up the barrel must point so the bullet meets the sight line at the zero distance
const solved = new Map();
export function elevation(cal, height, zero) {
  const key = cal + height.toFixed(3) + zero;
  if (solved.has(key)) return solved.get(key);
  let v = CAL[cal].v, x = 0, y = 0, vy = 0;
  while (x < zero) { const sp = Math.hypot(v, vy), k = 1 - CAL[cal].k * sp * STEP; v *= k; vy = vy * k - GRAVITY * STEP; x += v * STEP; y += vy * STEP; if (v < 30) break; }
  const e = Math.atan((height - y) / zero);
  solved.set(key, e);
  return e;
}
