// Wind: it pushes bullets and smoke. Read it from the flags: hanging down = none, straight out = strong
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rand } from './core.js';

const DAYS = { // usual wind in m/s, and where the flags stand
  island: [3.2, []], woods: [3, []], field: [3, [[84, 292]]], ghost: [2.8, []], range: [3.6, [[-9.6, -195.9], [-11.8, -395.9], [14.2, -595.9], [19, -995.8], [27, -1604.8]]], valley: [3.4, [[22, -92], [-30, -130]]], compound: [2.6, [[2, -8]]], desert: [3.2, [[2, -8]]], beach: [4.2, [[-8, -7]]], ship: [4.6, [[3.6, 59], [0, -59.3]]],
};
const LONG = 1.5, TALL = 0.9, N = 14, MPH = 2.237;

export class Wind {
  constructor(game) {
    this.game = game; this.v = new THREE.Vector3(); this.base = 0; this.way = 0; this.t = rand(100); this.speed = 0;
    this.cloth = new THREE.PlaneGeometry(LONG, TALL, N, 3).translate(LONG / 2, -TALL / 2, 0); this.flat = this.cloth.attributes.position.array.slice();
  }
  start(id) { // a new day: how hard it blows and from where
    this.flags?.removeFromParent(); this.flags?.traverse(o => { if (o.isInstancedMesh) { o.dispose(); o.material.dispose(); if (o.geometry !== this.cloth) o.geometry.dispose(); } }); this.flags = null;
    const [usual, spots] = DAYS[id] ?? [1.4, []]; this.base = usual * rand(0.6, 1.4); this.way = rand(Math.PI * 2); if (!spots.length) return this.update(0);
    const cloth = new THREE.InstancedMesh(this.cloth, new THREE.MeshStandardMaterial({ color: 0xd8541c, roughness: 0.9, side: THREE.DoubleSide }), spots.length), pole = new THREE.InstancedMesh(mergeGeometries([new THREE.CylinderGeometry(0.03, 0.04, 5, 8).translate(0, 2.5, 0), new THREE.SphereGeometry(0.06, 8, 6).translate(0, 5, 0)]), new THREE.MeshStandardMaterial({ color: 0x9a9c98, roughness: 0.6, metalness: 0.4 }), spots.length), m = new THREE.Matrix4(), w = this.game.world, map = w.map;
    spots.forEach(([x, z], i) => { const y = w.floor(x, map.height(x, z) + 60, z) ?? map.height(x, z); cloth.setMatrixAt(i, m.makeTranslation(x, y + 4.95, z)); pole.setMatrixAt(i, m.makeTranslation(x, y - 0.1, z)); });
    cloth.frustumCulled = pole.frustumCulled = false; this.flags = new THREE.Group().add(cloth, pole); this.game.scene.add(this.flags); this.update(0);
  }
  update(dt) {
    const t = this.t += dt; this.speed = this.base * (1 + 0.28 * Math.sin(t * 0.23) + 0.14 * Math.sin(t * 0.71 + 2)); const way = this.way + 0.16 * Math.sin(t * 0.11) + 0.06 * Math.sin(t * 0.47);
    this.v.set(Math.sin(way), 0, Math.cos(way)).multiplyScalar(this.speed); if (!this.flags) return;
    // the rule real shooters use: a flag's angle from the pole, divided by 4, is the wind in miles an hour
    const p = this.cloth.attributes.position, up = Math.min(88, this.speed * MPH * 4) * Math.PI / 180, dx = this.v.x / (this.speed || 1), dz = this.v.z / (this.speed || 1), seg = LONG / N;
    const X = [0], Y = [0], S = [0]; for (let i = 1; i <= N; i++) { const s = i / N, angle = up + Math.sin(t * (3 + this.speed) - s * 7) * 0.22 * s * Math.min(1, this.speed / 3); X[i] = X[i - 1] + Math.sin(angle) * seg; Y[i] = Y[i - 1] - Math.cos(angle) * seg; S[i] = Math.sin(t * (4 + this.speed) - s * 9) * 0.1 * s; }
    for (let k = 0; k < p.count; k++) { const i = Math.round(this.flat[k * 3] / seg), h = this.flat[k * 3 + 1] * (0.35 + 0.65 * Math.sin(up)); p.setXYZ(k, X[i] * dx + S[i] * dz, Y[i] + h, X[i] * dz - S[i] * dx); } // it folds together when it hangs
    p.needsUpdate = true; this.cloth.computeVertexNormals();
  }
  get mph() { return this.speed * MPH; }
  across(dir) { return (this.v.x * -dir.z + this.v.z * dir.x) / (Math.hypot(dir.x, dir.z) || 1); } // m/s from left to right as you look that way
}
