// The Shoot House: printed targets in the rooms of the office building, a shot timer, and scoring like in real matches (IDPA):
// your time, one second for every point you drop, five for every bullet in someone who is not armed
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { play, rand, pick, shuffle } from './core.js';

const WIDE = 0.808, TALL = 1.237, LOW = 0.71, ARMED = 12, OTHERS = 5; // life size, in metres. The number of targets is always the same, so times can be compared
// what is on each picture: middle of the face and of the chest, seen from the bottom left corner of the sheet
const FACE = [[0.434, 0.885], [0.318, 0.9], [0.466, 0.846], [0.355, 0.967], [0.436, 0.927], [0.38, 0.994]], CHEST = [[0.417, 0.604], [0.385, 0.59], [0.417, 0.55], [0.41, 0.617], [0.404, 0.617], [0.393, 0.63]];
const a = new THREE.Vector3(), c = new THREE.Vector3(), m = new THREE.Matrix4(), box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

export class Course {
  constructor(game) { this.game = game; this.list = []; this.holes = []; this.clock = -1; }
  async build(rooms, spot) {
    const g = this.game, root = this.root = new THREE.Group(); g.scene.add(root); const map = this.map = await new THREE.TextureLoader().loadAsync('./assets/tex/targets.webp'); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const put = (at, face, armed) => this.list.push({ at, armed, pic: armed ? Math.floor(rand(4)) : 4 + Math.floor(rand(2)), M: new THREE.Matrix4().makeRotationY(face).setPosition(at), hits: [] });
    const add = (r, armed) => { const at = spot(r, 0.7); if (!at || this.list.some(t => t.at.distanceTo(at) < 1.1)) return false; const d = g.doors.reduce((x, y) => y.at(at) < x.at(at) ? y : x), face = Math.atan2(d.x - at.x, d.z - at.z) + rand(-0.25, 0.25); put(at, face, armed);
      if (armed && this.list.filter(t => !t.armed).length < OTHERS && rand() < 0.3) { const f = pick([-1, 1]) * 0.42; put(at.clone().add(a.set(Math.sin(face) * 0.35 + Math.cos(face) * f, 0, Math.cos(face) * 0.35 - Math.sin(face) * f)), face, false); } return true; }; // some hold a hostage in front of them
    const count = armed => this.list.filter(t => t.armed === armed).length; for (const r of shuffle([...rooms]).slice(0, ARMED)) add(r, true); for (let i = 0; i < 300 && count(true) < ARMED; i++) add(pick(rooms), true); for (let i = 0; i < 300 && count(false) < OTHERS; i++) add(pick(rooms), false);
    const paper = new THREE.MeshStandardMaterial({ map, roughness: 0.9 }), wood = new THREE.MeshStandardMaterial({ color: 0xa98a5e, roughness: 0.85 }), n = this.list.length;
    const inst = (geo, mat, list) => { const o = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((t, i) => o.setMatrixAt(i, t.M)); o.frustumCulled = false; o.receiveShadow = true; root.add(o); return o; };
    for (let i = 0; i < 6; i++) { const list = this.list.filter(t => t.pic === i); if (!list.length) continue; const s = new THREE.PlaneGeometry(WIDE, TALL).translate(0, LOW + TALL / 2, 0.006), uv = s.attributes.uv; for (let k = 0; k < 4; k++) uv.setXY(k, (i % 3 + uv.getX(k)) / 3, (1 - Math.floor(i / 3) + uv.getY(k)) / 2); inst(s, paper, list); }
    inst(mergeGeometries([box(WIDE, TALL, 0.005, 0, LOW + TALL / 2, 0), ...[-0.3, 0.3].flatMap(x => [box(0.04, 0.76, 0.02, x, 0.38, -0.014), box(0.045, 0.045, 0.55, x, 0.022, -0.02)]), box(0.6, 0.04, 0.02, 0, 0.2, -0.014)]), wood, this.list);
    this.holeMesh = new THREE.InstancedMesh(mergeGeometries([[new THREE.CircleGeometry(1, 9), 0.01], [new THREE.RingGeometry(1, 1.7, 9), 0.34]].map(([g, l]) => g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(l), 3)))), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide }), 200); this.holeMesh.count = 0; this.holeMesh.frustumCulled = false; root.add(this.holeMesh);
  }
  clear() { if (!this.root) return; this.root.removeFromParent(); this.root.traverse(o => { if (o.isInstancedMesh) { o.geometry.dispose(); o.dispose(); } }); this.map.dispose(); this.root = null; }
  get left() { return this.list.filter(t => t.armed && t.hits.length < 2).length; }

  // ---------- A bullet goes through paper and keeps flying, so what stands behind counts too ----------
  hit(bullet, from, dir, max) {
    if (!this.root) return;
    for (const t of this.list) {
      if (a.subVectors(t.at, from).setY(0).lengthSq() > (max + 1) ** 2) continue; m.copy(t.M).invert(); a.copy(from).applyMatrix4(m); c.copy(dir).transformDirection(m); const s = -a.z / c.z; if (!(s >= 0 && s < max)) continue; a.addScaledVector(c, s); const x = a.x + WIDE / 2, y = a.y - LOW; if (x < 0 || x > WIDE || y < 0 || y > TALL) continue;
      const face = Math.hypot(x - FACE[t.pic][0], y - FACE[t.pic][1]), b = CHEST[t.pic], chest = Math.hypot(x - b[0], y - b[1]), lost = face < 0.055 || chest < 0.105 ? 0 : face < 0.12 || Math.hypot((x - b[0]) / 0.17, (y - b[1] + 0.08) / 0.27) < 1 ? 1 : Math.hypot((x - b[0]) / 0.3, (y - b[1] + 0.1) / 0.52) < 1 ? 3 : null; // the points IDPA takes off. null = white paper
      const at = from.clone().addScaledVector(dir, s); play('dirt', { at, volume: 0.8, rate: 2, far: 6 }); this.holes.push(new THREE.Matrix4().multiplyMatrices(t.M, m.makeScale(1, 1, 1).setPosition(a.x, a.y, 0.0075)).scale(c.setScalar(Math.max(0.0035, (bullet.cal.cm ?? 0.8) / 200)))); if (this.holes.length > 200) this.holes.shift(); this.holes.forEach((h, i) => this.holeMesh.setMatrixAt(i, h)); this.holeMesh.count = this.holes.length; this.holeMesh.instanceMatrix.needsUpdate = true;
      if (lost === null || this.done) continue; t.hits.push(lost); if (!bullet.counted) { bullet.counted = true; this.game.stats.hits++; } if (!t.armed) this.game.ui.say('Hostage hit', 'Plus 5 seconds', 2); else if (t.hits.length === 2) this.last = this.clock;
    }
  }
  update(dt) {
    if (this.done || !this.root) return; const g = this.game, p = g.player.feet;
    if (this.clock < 0) { if (g.stats.shots || g.doors.some(d => !d.shut) || p.z < -0.3 && Math.abs(p.x) < 14) { this.clock = 0; play('beep', { volume: 0.8 }); g.ui.say('Go', '', 1); } return; } // the first door or shot starts the clock
    this.clock += dt; if (p.z < -0.3) this.inside = true; const out = this.inside && p.z > 5; // walking back out ends the run too
    if (this.left && !out) return;
    // each target counts its two best hits. A missing hit costs 5, and 5 more when the target is still standing
    this.done = true; const S = g.stats, time = this.left ? this.clock : this.last, points = this.list.filter(t => t.armed).reduce((s, t) => { const b = [...t.hits].sort((x, y) => x - y); return s + (b[0] ?? 5) + (b[1] ?? 5) + (b.length < 2 ? 5 : 0); }, 0), bad = this.list.filter(t => !t.armed).reduce((s, t) => s + t.hits.length * 5, 0), total = time + points + bad, best = +localStorage.getItem('shooter-house') || Infinity;
    if (total < best) localStorage.setItem('shooter-house', total.toFixed(1)); S.course = { time, points, bad, total, best: Math.min(best, total), record: total < best }; S.kills = ARMED - this.left; play('beep', { volume: 0.8 }); g.won();
  }
}
