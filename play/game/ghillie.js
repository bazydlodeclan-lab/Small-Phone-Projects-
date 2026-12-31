// A ghillie suit: hundreds of burlap strips and dry grass tied to your sleeves, shoulders and back. They hang down whichever way you move
import * as THREE from 'three';
import { rand, pick } from './core.js';
import { lit } from './light.js';

const COUNT = [150, 190, 150, 190, 420, 200]; // strips on: left upper arm, left forearm, right upper arm, right forearm, back, shoulders
const SIZE = [0.076, 0.06, 0.076, 0.06, 0.185, 0.085];

let drawn = null;
function strips() { // four kinds of frayed strip side by side, drawn once
  if (drawn) return drawn;
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.lineCap = 'round';
  const looks = [['#4a4630', '#565139', '#3c3928'], ['#6a5d43', '#77694c', '#554a35'], ['#3a3926', '#46452f', '#2e2d1f'], ['#584a34', '#443826', '#665840']];
  looks.forEach((colors, k) => {
    for (let i = 0; i < 30; i++) {
      let x = k * 128 + rand(26, 102), y = 512 - rand(0, 14); const end = rand(10, 190); g.strokeStyle = pick(colors); g.lineWidth = rand(3, 8); g.globalAlpha = 1; g.beginPath(); g.moveTo(x, y);
      while (y > end) { y -= rand(18, 34); x = Math.min(k * 128 + 122, Math.max(k * 128 + 6, x + rand(-7, 7))); g.lineTo(x, y); } g.stroke();
    }
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return drawn = t;
}

export class Ghillie {
  constructor(scene) {
    const total = COUNT.reduce((a, b) => a + b), geo = new THREE.InstancedBufferGeometry(), plane = new THREE.PlaneGeometry(1, 1, 1, 3).translate(0, 0.5, 0); geo.index = plane.index; for (const n of ['position', 'uv', 'normal']) geo.setAttribute(n, plane.attributes[n]);
    const A = new Float32Array(total * 4), B = new Float32Array(total * 4); let n = 0;
    COUNT.forEach((count, part) => { for (let i = 0; i < count; i++, n++) { const back = part === 4, top = part === 5; A.set([part, rand(0, 1), back ? rand(-1.75, 1.75) : top ? rand(-1.9, 1.9) : rand(0, 6.283), SIZE[part] * rand(0.92, 1.12)], n * 4); B.set([back ? rand(0.12, 0.2) : top ? rand(0.08, 0.15) : rand(0.045, 0.1), back || top ? rand(0.03, 0.05) : rand(0.016, 0.03), rand(0, 1), Math.floor(rand(0, 4))], n * 4); } });
    geo.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); geo.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4)); geo.instanceCount = total;
    this.ends = Array.from({ length: 12 }, () => new THREE.Vector3()); this.refs = Array.from({ length: 6 }, () => new THREE.Vector3(0, 1, 0)); this.time = { value: 0 };
    const mat = new THREE.MeshStandardMaterial({ map: strips(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1 });
    mat.onBeforeCompile = s => { lit(s);
      Object.assign(s.uniforms, { ends: { value: this.ends }, refs: { value: this.refs }, sway: this.time });
      s.vertexShader = `attribute vec4 iA, iB; uniform vec3 ends[12], refs[6]; uniform float sway; vec3 tuft, tuftN;
void hang() {
  int k = int(iA.x + 0.5); vec3 s = ends[k * 2], e = ends[k * 2 + 1], ax = normalize(e - s + vec3(0.0001)), r = normalize(refs[k] - ax * dot(refs[k], ax) + vec3(0.0001)), n = cos(iA.z) * r + sin(iA.z) * cross(ax, r);
  vec3 down = vec3(0.0, -1.0, 0.0), d = normalize(down - n * min(0.0, dot(down, n)) + n * 0.16 + ax * (iB.z - 0.3) * 0.7), w = normalize(cross(d, n));
  float y = position.y; tuft = mix(s, e, iA.y) + n * (iA.w + sin(y * 3.1) * 0.012) + d * iB.x * y + w * position.x * iB.y + vec3(sin(sway * 1.3 + iB.z * 40.0), 0.0, cos(sway * 1.1 + iB.z * 60.0)) * 0.004 * y; tuftN = normalize(n + vec3(0.0, 0.35, 0.0));
}
` + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n hang(); vMapUv = vec2((vMapUv.x + iB.w) * 0.25, 1.0 - vMapUv.y);').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = tuftN;').replace('#include <begin_vertex>', 'vec3 transformed = tuft;');
    };
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh);
  }
  update(p, time) { // follow the arms and the back
    const on = p.wear.cloak === 'ghillie' && !p.game.ui.flat && !p.dead; this.mesh.visible = on; if (!on) return; this.time.value = time; const E = this.ends, M = p.body.matrixWorld;
    ['left', 'right'].forEach((side, i) => {
      const h = p.hands[side], k = i ? 1 : -1; if (!h.live || !h.arm.elbow) { for (let j = 0; j < 4; j++) E[i * 4 + j].set(0, -500, 0); return; }
      E[i * 4].set(0.2 * k, -0.2, 0.08).applyMatrix4(M); E[i * 4 + 1].copy(h.arm.elbow); E[i * 4 + 2].copy(h.arm.elbow); E[i * 4 + 3].lerpVectors(h.arm.elbow, h.arm.group.position, 0.86);
    });
    E[10].set(-0.2, -0.17, 0.08).applyMatrix4(M); E[11].set(0.2, -0.17, 0.08).applyMatrix4(M); this.refs[5].set(0, 0.8, 0.6).transformDirection(M);
    E[8].set(0, -0.2, 0.1).applyMatrix4(M); E[9].set(0, -0.68, 0.09).applyMatrix4(M); this.refs[4].set(0, 0, 1).transformDirection(M);
  }
}

// The same suit on somebody else: arms, back, shoulders, legs and a hood, tied to the bones
const at = (o, out) => out.setFromMatrixPosition(o.matrixWorld), v = new THREE.Vector3(), w = new THREE.Vector3(), x = new THREE.Vector3();
export class Dressed {
  constructor(man) { this.man = man; this.sets = [new Ghillie(man.squad.scene), new Ghillie(man.squad.scene)]; for (const s of this.sets) s.mesh.visible = true; }
  remove() { for (const { mesh } of this.sets) { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose(); } }
  update() {
    const B = this.man.bones, [T, L] = this.sets; T.time.value = L.time.value = this.man.age; for (const s of this.sets) s.mesh.visible = this.man.root.visible;
    ['Left', 'Right'].forEach((n, i) => { const k = i * 4; at(B[n + 'Arm'], T.ends[k]); at(B[n + 'ForeArm'], T.ends[k + 1]); T.ends[k + 2].copy(T.ends[k + 1]); at(B[n + 'Hand'], T.ends[k + 3]); at(B[n + 'UpLeg'], L.ends[k]); at(B[n + 'Leg'], L.ends[k + 1]); L.ends[k + 2].copy(L.ends[k + 1]); at(B[n + 'Foot'], L.ends[k + 3]); });
    at(B.Neck, v); at(B.Hips, w); const back = x.subVectors(T.ends[4], T.ends[0]).cross(new THREE.Vector3().subVectors(v, w)).normalize(); // away from his chest
    T.ends[8].copy(v).addScaledVector(back, -0.06); T.ends[9].copy(w).addScaledVector(back, -0.06); T.refs[4].copy(back); T.ends[10].copy(T.ends[0]); T.ends[11].copy(T.ends[4]); T.refs[5].copy(back).addScaledVector(v.sub(w).normalize(), 0.8);
    L.ends[8].copy(w).addScaledVector(v, 0.1).addScaledVector(back, -0.06); L.ends[9].copy(w).addScaledVector(v, -0.22).addScaledVector(back, -0.06); L.refs[4].copy(back); // seat
    at(B.Head, w); v.setFromMatrixColumn(B.Head.matrixWorld, 1).normalize(); w.addScaledVector(v, 0.13); v.setFromMatrixColumn(B.Head.matrixWorld, 0).normalize(); L.ends[10].copy(w).addScaledVector(v, -0.08); L.ends[11].copy(w).addScaledVector(v, 0.08); L.refs[5].set(0, 1, 0).addScaledVector(back, 0.7); // hood
  }
}
