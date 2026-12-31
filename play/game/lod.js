// Draws only the copies of each object you could see right now, and far ones with a simpler shape. Runs right before every picture
import * as THREE from 'three';
import { MeshoptSimplifier } from '../vendor/addons/libs/meshopt_simplifier.module.js';

const NEAR = 14, AWAY = 45, WORTH = 1500, ROUGH = 0.015; // metres: from here on use the simpler shape, which is never more than 1.5 cm off
const STEPS = [[4, 0.004], [NEAR, ROUGH], [60, 0.08]]; // for something there is only one of: from this many metres on, a shape never more than this many metres off
const TOP = { x: 0, y: 99, z: 0 }; // the street of a map with rooms below it
const eye = new THREE.Vector3(), look = new THREE.Vector3(), m = new THREE.Matrix4(), v = new THREE.Vector3();

async function simpler(g, size) {
  if (g.userData.far !== undefined) return g.userData.far;
  g.userData.far = null; return g.userData.far = await fewer(g, size, ROUGH) ?? await fewer(g, size, ROUGH, LOOSE);
}

// how much shine and paint may shift. TIGHT keeps every edge between two surfaces, the others may cross them
export const TIGHT = [0.2, 0.5, []], LOOSE = [0.05, 0.25, ['Permissive', 'Prune']], HARD = [0.01, 0.1, ['Permissive', 'Prune']]; // HARD only for small dark things
export async function fewer(g, size, rough, [shine, art, flags] = TIGHT) { // the same points with fewer triangles between them
  if (!g.index || g.index.count < 1500) return null; await MeshoptSimplifier.ready;
  const n = g.attributes.position.count, pos = new Float32Array(n * 3), more = new Float32Array(n * 5), w = shine / size, paint = art / size;
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(g.attributes.position, i).toArray(pos, i * 3); if (g.attributes.normal) v.fromBufferAttribute(g.attributes.normal, i).toArray(more, i * 5); if (g.attributes.uv) { more[i * 5 + 3] = g.attributes.uv.getX(i); more[i * 5 + 4] = g.attributes.uv.getY(i); } }
  const [index] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(g.index.array), pos, 3, more, 5, [w, w, w, paint, paint], null, 0, rough / size, ['ErrorAbsolute', ...flags]);
  if (index.length > g.index.count * 0.75) return null;
  const far = new THREE.BufferGeometry(); for (const k in g.attributes) far.setAttribute(k, g.attributes[k]); far.setIndex(new THREE.BufferAttribute(n > 65535 ? index : new Uint16Array(index), 1));
  far.boundingSphere = g.boundingSphere; g.addEventListener('dispose', () => far.dispose()); return far;
}

export function cut(g, index) { // a piece of a shape with only the points it needs
  const t = new THREE.BufferGeometry(), own = [...new Set(index)], at = new Map(own.map((k, i) => [k, i]));
  for (const n in g.attributes) { const { array, itemSize: s } = g.attributes[n], to = new Float32Array(own.length * s); own.forEach((k, i) => { for (let c = 0; c < s; c++) to[i * s + c] = array[k * s + c]; }); t.setAttribute(n, new THREE.BufferAttribute(to, s)); }
  t.setIndex(index.map(k => at.get(k))); return t;
}

export class Herds {
  constructor(renderer, scene) { this.clear(); scene.onBeforeRender = (_, s, camera) => this.sort(camera, renderer.shadowMap.needsUpdate); }
  clear() { this.list = []; this.parts = []; this.hide = null; this.tiny = this.window = 0; this.tops = []; this.lands = []; }
  async add(inst) { // call when every copy has its place
    const n = inst.count, at = inst.instanceMatrix.array.slice(0, n * 16), color = inst.instanceColor?.array.slice(0, n * 3), size = m.fromArray(at).getMaxScaleOnAxis(), balls = [];
    inst.geometry.boundingSphere ?? inst.geometry.computeBoundingSphere();
    for (let i = 0; i < n; i++) balls.push(inst.geometry.boundingSphere.clone().applyMatrix4(m.fromArray(at, i * 16)));
    const g = inst.material.transparent || inst.material.alphaTest ? null : await simpler(inst.geometry, size), own = inst.geometry.userData.reach; let away = null; if (g && !own) away = inst.geometry.userData.away ??= await fewer(g, size, 0.045, LOOSE) ?? 0;
    const copy = g => { if (!g) return null; const far = new THREE.InstancedMesh(g, inst.material, n); if (color) far.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); far.count = 0; far.receiveShadow = inst.receiveShadow; far.boundingSphere = inst.boundingSphere; inst.parent.add(far); return far; };
    this.list.push({ most: inst.most ?? 1e9, reach: own, inst, far: copy(g), away: copy(away), n, at, color, balls, now: new Uint8Array(n).fill(1) });
  }
  land(list, material) { // ground or water in pieces that all go out in one go. Each has one or more shapes, and a ball around it
    const total = f => list.reduce((s, e) => s + e.shapes.reduce((s, g) => s + f(g), 0), 0), land = new THREE.BatchedMesh(list.length, total(g => g.attributes.position.count), total(g => g.index.count), material);
    for (const e of list) { e.shapes = e.shapes.map(g => land.addGeometry(g)); e.slot = land.addInstance(e.now = e.shapes[0]); } land.perObjectFrustumCulled = land.sortObjects = land.frustumCulled = false; land.receiveShadow = true; this.lands.push({ land, list }); return land;
  }
  async addOne(root, steps = STEPS, only) { // something there is only one of, such as a parked tank: every part takes simpler and simpler shapes the farther you are from it
    const parts = []; root.traverse(o => { if (o.isMesh && !o.material.transparent && (!only || o.name === only)) parts.push(o); }); this.parts = this.parts.filter(p => p.root.parent);
    for (const o of parts) { const g = o.geometry, size = o.getWorldScale(v).x, found = await (g.userData.looks ??= Promise.all(steps.map(async s => await fewer(g, size, s[1]) ?? (s[1] < ROUGH ? null : fewer(g, size, s[1], LOOSE))))); if (!found.some(Boolean)) continue; const looks = [g]; for (const f of found) looks.push(f ?? looks[looks.length - 1]); g.boundingSphere ?? g.computeBoundingSphere(); this.parts.push({ root, o, g, looks, steps }); }
  }
  sort(camera, all) { // all: the shadow picture needs everything
    const P = camera.projectionMatrix.elements, wide = Math.min(1.5, Math.atan(Math.hypot((1 + Math.abs(P[8])) / P[0], (1 + Math.abs(P[9])) / P[5])) + 0.12), near = NEAR * Math.max(1, P[5]), cos = Math.cos(wide), sin = Math.sin(wide);
    const tiny = this.tiny / Math.max(1, P[5] * 0.8); eye.setFromMatrixPosition(camera.matrixWorld); look.setFromMatrixColumn(camera.matrixWorld, 2).normalize().negate();
    for (const o of this.tops) o.visible = all || !this.hide(eye, TOP);
    for (const { o, g, looks, steps } of this.parts) { const d = (v.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld).distanceTo(eye) - g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis()) * NEAR / near; let k = 0; while (k < steps.length && d > steps[k][0]) k++; o.geometry = looks[k]; }
    for (const { land, list } of this.lands) for (const e of list) { const d = v.subVectors(e.ball.center, eye).length(), along = v.dot(look), see = Math.sqrt(Math.max(0, d * d - along * along)) * cos - along * sin <= e.ball.radius; if (e.see !== see) land.setVisibleAt(e.slot, e.see = see); }
    for (const h of this.list) {
      let changed = false;
      for (let i = 0; i < h.n; i++) {
        const b = h.balls[i]; v.subVectors(b.center, eye); const d = v.length(), along = v.dot(look), side = Math.sqrt(Math.max(0, d * d - along * along));
        const to = all && !(this.window && d > this.window) ? 1 : this.hide?.(eye, b.center, b.radius) || side * cos - along * sin > b.radius || b.radius < d * tiny || d > h.most * near / NEAR ? 0 : h.far && d - b.radius > (h.reach ?? NEAR) * near / NEAR ? h.away && d - b.radius > AWAY * near / NEAR ? 3 : 2 : 1; // outside the cone you see, far away, far, or near
        if (h.now[i] !== to) { h.now[i] = to; changed = true; }
      }
      if (!changed) continue; const shapes = [h.inst, h.far, h.away], used = [0, 0, 0], want = [0, 0, 0], use = [0, 1, 2], cost = i => shapes[i].geometry.index?.count / 3 || 0;
      for (let i = 0; i < h.n; i++) if (h.now[i]) want[h.now[i] - 1]++;
      for (const [a, b] of [[1, 2], [0, 2], [0, 1]]) if (want[a] && want[b] && want[b] * (cost(a) - cost(b)) < WORTH) { want[a] += want[b]; want[b] = 0; for (let k = 0; k < 3; k++) if (use[k] === b) use[k] = a; } // too little to gain: draw them together with the better looking ones
      for (let i = 0; i < h.n; i++) { if (!h.now[i]) continue; const s = use[h.now[i] - 1], o = shapes[s], k = used[s]++; o.instanceMatrix.array.set(h.at.subarray(i * 16, i * 16 + 16), k * 16); if (h.color) o.instanceColor.array.set(h.color.subarray(i * 3, i * 3 + 3), k * 3); }
      for (const [i, o] of shapes.entries()) { if (!o) continue; const k = used[i]; o.count = k; o.visible = k > 0; o.instanceMatrix.needsUpdate = true; if (h.color) o.instanceColor.needsUpdate = true; }
    }
  }
}
