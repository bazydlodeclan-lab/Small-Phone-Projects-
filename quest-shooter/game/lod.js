// Draws only the copies of each object you could see right now, and far ones with a simpler shape. Runs right before every picture
import * as THREE from 'three';
import { MeshoptSimplifier } from '../vendor/addons/libs/meshopt_simplifier.module.js';

const NEAR = 14, ROUGH = 0.015; // metres: from here on use the simpler shape, which is never more than 1.5 cm off
const TOP = { x: 0, y: 99, z: 0 }; // the street of a map with rooms below it
const eye = new THREE.Vector3(), look = new THREE.Vector3(), m = new THREE.Matrix4(), v = new THREE.Vector3();

async function simpler(g, size) { // the same points with fewer triangles between them
  if (g.userData.far !== undefined) return g.userData.far;
  g.userData.far = null; if (!g.index || g.index.count < 1500) return null; await MeshoptSimplifier.ready;
  const n = g.attributes.position.count, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(g.attributes.position, i).toArray(pos, i * 3); if (g.attributes.normal) v.fromBufferAttribute(g.attributes.normal, i).toArray(nor, i * 3); }
  const [index] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(g.index.array), pos, 3, nor, 3, [0.01 / size, 0.01 / size, 0.01 / size], null, 0, ROUGH / size, ['ErrorAbsolute']);
  if (index.length > g.index.count * 0.75) return null;
  const far = g.userData.far = new THREE.BufferGeometry(); for (const k in g.attributes) far.setAttribute(k, g.attributes[k]); far.setIndex(new THREE.BufferAttribute(n > 65535 ? index : new Uint16Array(index), 1));
  far.boundingSphere = g.boundingSphere; g.addEventListener('dispose', () => far.dispose()); return far;
}

export class Herds {
  constructor(renderer, scene) { this.clear(); scene.onBeforeRender = (_, s, camera) => this.sort(camera, renderer.shadowMap.needsUpdate); }
  clear() { this.list = []; this.hide = null; this.tiny = this.window = 0; this.tops = []; }
  async add(inst) { // call when every copy has its place
    const n = inst.count, at = inst.instanceMatrix.array.slice(0, n * 16), color = inst.instanceColor?.array.slice(0, n * 3), size = m.fromArray(at).getMaxScaleOnAxis(), balls = [];
    inst.geometry.boundingSphere ?? inst.geometry.computeBoundingSphere();
    for (let i = 0; i < n; i++) balls.push(inst.geometry.boundingSphere.clone().applyMatrix4(m.fromArray(at, i * 16)));
    const g = inst.material.transparent || inst.material.alphaTest ? null : await simpler(inst.geometry, size); let far = null;
    if (g) { far = new THREE.InstancedMesh(g, inst.material, n); if (color) far.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); far.count = 0; far.receiveShadow = inst.receiveShadow; far.boundingSphere = inst.boundingSphere; inst.parent.add(far); }
    this.list.push({ most: inst.most ?? 1e9, reach: inst.geometry.userData.reach, inst, far, n, at, color, balls, now: new Uint8Array(n).fill(1) });
  }
  sort(camera, all) { // all: the shadow picture needs everything
    const P = camera.projectionMatrix.elements, wide = Math.min(1.5, Math.atan(Math.hypot((1 + Math.abs(P[8])) / P[0], (1 + Math.abs(P[9])) / P[5])) + 0.12), near = NEAR * Math.max(1, P[5]), cos = Math.cos(wide), sin = Math.sin(wide);
    const tiny = this.tiny / Math.max(1, P[5] * 0.8); eye.setFromMatrixPosition(camera.matrixWorld); look.setFromMatrixColumn(camera.matrixWorld, 2).normalize().negate();
    for (const o of this.tops) o.visible = all || !this.hide(eye, TOP);
    for (const h of this.list) {
      let changed = false;
      for (let i = 0; i < h.n; i++) {
        const b = h.balls[i]; v.subVectors(b.center, eye); const d = v.length(), along = v.dot(look), side = Math.sqrt(Math.max(0, d * d - along * along));
        const to = all && !(this.window && d > this.window) ? 1 : this.hide?.(eye, b.center, b.radius) || side * cos - along * sin > b.radius || b.radius < d * tiny || d > h.most * near / NEAR ? 0 : h.far && d - b.radius > (h.reach ?? NEAR) * near / NEAR ? 2 : 1; // outside the cone you see, far, or near
        if (h.now[i] !== to) { h.now[i] = to; changed = true; }
      }
      if (!changed) continue; let a = 0, f = 0;
      for (let i = 0; i < h.n; i++) { if (!h.now[i]) continue; const o = h.now[i] === 1 ? h.inst : h.far, k = o === h.inst ? a++ : f++; o.instanceMatrix.array.set(h.at.subarray(i * 16, i * 16 + 16), k * 16); if (h.color) o.instanceColor.array.set(h.color.subarray(i * 3, i * 3 + 3), k * 3); }
      for (const [o, k] of [[h.inst, a], [h.far, f]]) { if (!o) continue; o.count = k; o.visible = k > 0; o.instanceMatrix.needsUpdate = true; if (h.color) o.instanceColor.needsUpdate = true; }
    }
  }
}
