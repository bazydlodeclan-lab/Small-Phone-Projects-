// Night: moon, stars and the Milky Way
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { load, play } from './core.js';
import { cells, lampLevels, lampAt, burning, flare, openSky } from './light.js';
import { Mover, breathe } from './world.js';
import { HEAT, gain } from './thermal.js';
import { LAMPS } from './island.js';

export const MOON = [38, 215]; // height and direction in degrees
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

function moonFace() { // grey seas on a bright disc
  const c = document.createElement('canvas'), n = c.width = c.height = 128, g = c.getContext('2d'), r = seeded(11);
  g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.globalCompositeOperation = 'source-atop';
  for (const [x, y, s, k] of [[44, 40, 20, 0.42], [70, 34, 13, 0.4], [80, 50, 13, 0.36], [36, 62, 22, 0.34], [92, 60, 9, 0.36], [54, 82, 13, 0.24], [98, 38, 8, 0.38]]) { const q = g.createRadialGradient(x, y, 1, x, y, s); q.addColorStop(0, `rgba(70,74,84,${k})`); q.addColorStop(0.7, `rgba(80,84,94,${k * 0.8})`); q.addColorStop(1, 'rgba(80,84,94,0)'); g.fillStyle = q; g.fillRect(0, 0, n, n); }
  for (let i = 0; i < 90; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.25)' : 'rgba(90,94,104,.16)'; g.beginPath(); g.arc(r() * n, r() * n, 0.5 + r() * 2.4, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// The sky is painted once onto a box around the map. dir = where the moon is
export function nightSky(dir) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { moon: { value: dir } },
    vertexShader: 'varying vec3 w; void main(){ w=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 w; uniform vec3 moon;
      float h(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5); }
      float n(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float fbm(vec3 p){ return n(p)*.5+n(p*2.1)*.25+n(p*4.3)*.125+n(p*8.7)*.0625; }
      void main(){ vec3 d=normalize(w); float up=max(d.y,0.);
        vec3 c=mix(vec3(.030,.040,.062),vec3(.0055,.0095,.022),pow(up,.42));
        float m=max(dot(d,moon),0.); c+=vec3(.05,.062,.085)*pow(m,14.)+vec3(.22,.25,.3)*pow(m,420.);
        float band=exp(-pow(dot(d,normalize(vec3(.52,.42,-.74)))*3.4,2.)), dust=fbm(d*5.+3.); // the Milky Way with its dark lane
        c+=vec3(.034,.036,.044)*band*smoothstep(.2,.62,dust)*(1.-.75*exp(-pow((dot(d,normalize(vec3(.52,.42,-.74)))+.03)*13.,2.))*smoothstep(.3,.6,fbm(d*9.)))*smoothstep(0.,.35,up);
        float cloud=smoothstep(.5,.78,fbm(vec3(d.xz/(up+.16)*1.1,4.)))*smoothstep(.02,.2,up)*.55; c=mix(c,vec3(.02,.026,.038)+vec3(.09,.1,.12)*pow(m,5.),cloud);
        gl_FragColor=vec4(c,1.); }` })));
  return g;
}
export function stars() { // real points of light, so they stay sharp
  const r = seeded(7), P = [], C = [];
  for (let i = 0; i < 3400; i++) { const y = r(), t = r() * 6.2832, l = Math.sqrt(1 - y * y), b = Math.min(2.4, 0.028 / Math.max(r(), 0.008) ** 0.85), k = r(), fade = Math.min(1, y * 4); P.push(Math.cos(t) * l * 2700, y * 2700, Math.sin(t) * l * 2700); C.push(b * fade * (0.8 + k * 0.35), b * fade * 0.95, b * fade * (1.2 - k * 0.45)); }
  const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); s.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  const o = new THREE.Points(s, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); o.material.defines = { HOT: '0.0' }; o.frustumCulled = false; o.renderOrder = -2; return o;
}
export function moonDisc(dir) { // drawn sharp, over the painted sky
  const m = new THREE.Mesh(new THREE.CircleGeometry(19, 40), new THREE.MeshBasicMaterial({ map: moonFace(), color: new THREE.Color(2.6, 2.6, 2.5), transparent: true, fog: false, depthWrite: false })); m.material.defines = { HOT: '0.06' };
  m.position.copy(dir).multiplyScalar(2600); m.lookAt(0, 0, 0); m.renderOrder = -1; return m;
}

// ---------- Lamps and the generators that feed them ----------
// wall: a point in the open and which way to look for the wall. bulb: a point under a ceiling. Last: which generator
const SPOTS = {
  compound: {
    wall: [[8, 3.3, -11, 0, -1, 1], [24, 3.3, -22, -1, 0, 1], [23, 2.7, 12, 1, 0, 1], [22, 2.4, 29, 0, 1, 1], [-7, 3.3, -22, 1, 0, 0], [-19, 2.7, -26, -1, 0, 0], [-20, 2.7, 16, -1, 0, 0], [-14, 2.4, 26, 0, 1, 0]],
    bulb: [[6, 1, -21, 1], [11, 1, -21, 1], [6, 4.2, -21, 1], [11, 4.2, -21, 1], [0, 1, -23, 1], [-30, 1, -22, 0], [34, 1, 16, 1], [-32, 1, 12, 0]],
    power: [[-25, -14], [20, -6]], tower: [9, 37, 180],
  },
  get desert() { return { ...this.compound, yards: true }; },
  // these get their power from the town, so there is no generator to cut
  city: { street: true, bulb: [[-20, 1, -15], [-16, 1, -13], [-20, 4.2, -15], [20, 1, -15], [24, 4.2, -14], [-20, 1, 15], [21, 1, 44], [18, 4.2, 44], [-46, 1, 44], [-20, 1, -45], [22, 1, 14], [-47, 1, -14], [20, 1, -45], [-18, 1, 46], [-44, 1, 10], [44, 1, -44], [40, 1, 10]] },
  beach: { wall: [[-26, 2.7, -22, 0, -1], [25, 2.7, -24, 0, -1], [24, 2.4, 5, 0, -1], [-30, 2.4, 4, 0, -1], [-13, 2, 2, 0, -1]], bulb: [[-19, 1, 16], [19, 1, 16], [-26, 1, -32], [-22, 4.2, -32], [25, 1, -37], [-6, 1, -31], [48, 1, -28], [-50, 1, -30], [-30, 1, -3], [24, 1, -2], [8, 1, -48]], power: [[-22, -4]], tower: [4, -13, 0] },
  breach: { wall: [[-4, 2.7, 6, 0, -1], [6, 2.7, 6, 0, -1], [-20, 2.7, -9, 1, 0], [19, 2.7, -10, -1, 0], [4, 2.7, -26, 0, 1]] },
  island: { street: true, yards: true, bulb: LAMPS, power: [] },
  bowl: { wall: [], bulb: [[7.5, 1, 13.4], [-7.5, 1, -13.4], [18.5, 1, -3.4], [-18.5, 1, 3.4], [18.8, 1, 8.6], [-18.8, 1, -8.6], [1.6, 1, 9.4], [-1.6, 1, -9.4]], tower: [0, -21, 180], power: [] },
  range: { wall: [[-7, 2.4, 3, 0, 1], [38, 2.4, -6, 0, -1]], bulb: [[-7, 1, 11], [38, 1, -12]], tower: [6.5, 6.5, 20], power: [] },
  valley: { yards: true, wall: [[6, 2.7, -140, 0, -1], [20, 2.7, -151, 1, 0], [-30, 3, -128, 0, -1], [-36, 1.8, -96, 0, -1], [-11, 1.8, -96, 0, -1], [24, 2.2, -124, 0, -1]], bulb: [[6, 1, -155], [34, 1, -151]], tower: [6, -108, 200], towers: [[-690, -182, 200], [698, -42, 0]] },
  ship: { wall: [[-5, 5.6, -30, 0, -1], [5, 5.6, -30, 0, -1], [0, 2.7, -31, 0, -1], [-4, 2.9, -58, 0, 1], [5, 6, -58, 0, 1], [-15, 2.6, -46, 1, 0], [15, 2.6, -46, -1, 0], [-3, 1.7, 40, 0, 1], [3, 1.7, 40, 0, 1], [0, 8, 24, 0, -1], [0, 8, 4, 0, 1]] },
  metro: { street: true },
  // the hunters brought their own lamps, and sleep in the nearest flat
  ghost: { rooms: true, towers: [[69, -74, 180], [-11, 26, 120], [256, -439, 150], [647, -70, 210], [75, 308, 30], [-104, 461, 150], [659, 296, 120], [-654, 111, 150], [956, 39, 330]], power: [] },
  estate: { wall: [[-13.6, 2.9, 6, 0, -1], [13.6, 2.9, 6, 0, -1], [19.5, 2.95, 6, 0, -1], [-22, 2.9, -14.4, 1, 0], [-6.4, 2.9, -26, 0, 1], [6.4, 2.9, -26, 0, 1], [14, 2.9, -26, 0, 1], [30, 2.6, -5, -1, 0], [-3.5, 2.6, 30, 0, 1], [3.5, 2.6, 30, 0, 1], [30, 2, 30, 0, 1], [-30, 2, 30, 0, 1]], bulb: [[-3.5, 1, 1.5], [3.5, 1, 1.5], [12.4, 1, -32.6], [12.4, 1, -37.4]], glow: [[-4, -0.5, -32, 7, 4], [4, -0.5, -32, 7, 4]] },
};
// the huge maps: a lamp on the front of the buildings in every place where people still live, and one inside each house
const EMPTY = /Crash|Ruins|Scrapyard|Bunker|Campsite/, FRONT = { house: 9, barn: 12, shack: 7, hangar: 17 };
const yards = (map, id) => map.places.flatMap(([name, x, z, r], i) => EMPTY.test(name) || !i && id !== 'island' ? [] : map.props.filter(p => FRONT[p[0]] && Math.hypot(p[1] - x, p[2] - z) < r + 6).slice(0, 7).map(([kind, X, Z]) => { const wide = Math.abs(x - X) > Math.abs(z - Z), dx = wide ? Math.sign(x - X) : 0, dz = wide ? 0 : Math.sign(z - Z) || 1, d = FRONT[kind]; return [X + dx * d, kind === 'shack' ? 2.1 : 2.7, Z + dz * d, -dx, -dz, undefined, kind === 'house' && id !== 'island' ? [X, 1, Z] : null]; }));
const rooms = (map, S) => S.towers.flatMap(([x, z]) => { const b = map.props.filter(p => /town_(five|fivb|nine)/.test(p[0])).map(p => [Math.hypot(p[1] - x, p[2] - z), p]).sort((a, c) => a[0] - c[0])[0]; if (b[0] > 75) return []; const [, X, Z, turn] = b[1], t = turn * Math.PI / 180; return [[5, 1], [-5, 3]].map(([u, floor]) => [X + u * Math.cos(t) + 3.5 * Math.sin(t), 1.2 + floor * 3, Z - u * Math.sin(t) + 3.5 * Math.cos(t)]); });
const HEAD = [0.3, 5.9]; // where the lamp of a street light sits
const LIT = new THREE.Color(0xffd9a0).multiplyScalar(9), DARK = new THREE.Color(0x3a3630); // a bulb that is on, and one that is off
const m = new THREE.Matrix4(), v = new THREE.Vector3(), w = new THREE.Vector3(), warm = new THREE.Color(1, 0.86, 0.62);
let halo;
const glare = () => halo ??= (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.12, 'rgba(255,255,255,.55)'); q.addColorStop(0.4, 'rgba(255,255,255,.1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();

export class Lights {
  constructor(game) { this.game = game; this.lamps = []; this.power = []; }
  async build(group) {
    const S = this.game.world.night && SPOTS[this.game.world.id], W = this.game.world; this.lamps = []; this.power = []; if (!S) { if (this.lit) lampLevels(); this.lit = false; return; } this.lit = true; const more = S.yards ? yards(W.map, W.id) : [], inside = S.rooms ? rooms(W.map, S) : []; if (S.rooms) for (const [x, z] of S.towers) openSky(x, W.map.height(x, z) - 0.5, z, 150, 21, 1.5);
    const [flood, tower] = await Promise.all([load('props/floodlight'), load('props/lighttower')]), mains = -1;
    const add = (at, dir, power, size, reach, strength) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glare(), color: warm.clone().multiplyScalar(2.4), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); s.position.copy(at); if (dir.y > -0.99) s.position.addScaledVector(dir, 0.12); s.scale.setScalar(size); s.renderOrder = 4; if (size > 0.1) s.onBeforeRender = (r, sc, cam) => { const k = Math.max(size, cam.position.distanceTo(s.position) * 0.011); if (s.scale.x !== k) { s.scale.setScalar(k); } }; // a lamp far away is still a bright point
      group.add(s); this.lamps.push({ s, at: at.clone(), dir: dir.clone(), power, reach, strength, alive: true, cells: null }); };
    const shine = new THREE.MeshBasicMaterial(), many = async (list, spots, most) => { // every copy of the same lamp goes out in one go
      if (!spots.length) return; for (const { geometry, material, matrix } of list) { const n = new THREE.InstancedMesh(geometry, material, spots.length); spots.forEach((o, i) => n.setMatrixAt(i, m.multiplyMatrices(o, matrix))); n.most = most; if (material === shine) n.setColorAt(0, warm); group.add(n); await W.herds.add(n); if (material === shine) this.bulbs = W.herds.list.find(h => h.inst === n); }
    };
    const o = new THREE.Object3D(), floods = [], bulbs = [], parts = []; flood.scene.updateMatrixWorld(true); flood.scene.traverse(o => { if (o.isMesh) parts.push({ geometry: o.geometry, material: o.material, matrix: o.matrixWorld.clone() }); });
    for (const [x, y, z, dx, dz, p] of [...S.wall ?? [], ...more]) {
      const h = W.hit(v.set(x, y + W.map.height(x, z), z), w.set(dx, 0, dz), 16); if (!h) continue; const out = new THREE.Vector3(-dx, 0, -dz); o.position.copy(h.point).addScaledVector(out, 0.15); o.lookAt(v.copy(o.position).add(out)); o.scale.setScalar(1.25); o.updateMatrix(); floods.push(o.matrix.clone());
      add(o.position.clone().addScaledVector(out, 0.1).add(w.set(0, -0.04, 0)), out.setY(-0.75).normalize(), p ?? mains, 1.7, 17, 5.2);
    }
    await many(parts, floods, 260); // too far to see the lamp itself, only its light
    const wire = new THREE.MeshStandardMaterial({ color: 0x15130f, roughness: 0.8 }), cord = mergeGeometries([new THREE.CylinderGeometry(0.004, 0.004, 0.32, 5).translate(0, 0.21, 0), new THREE.CylinderGeometry(0.016, 0.018, 0.05, 10).translate(0, 0.045, 0)]);
    for (const [x, y, z, p] of [...S.bulb ?? [], ...inside, ...more.flatMap(l => l[6] ? [l[6]] : [])]) {
      const h = W.hit(v.set(x, y + W.map.height(x, z), z), w.set(0, 1, 0), 4); if (!h) continue; h.point.y -= 0.37; bulbs.push(new THREE.Matrix4().setPosition(h.point));
      add(h.point, new THREE.Vector3(0, -1, 0), p ?? mains, 0.6, 12, 4.5); Object.assign(this.lamps[this.lamps.length - 1], { round: true, bulb: bulbs.length - 1 });
    }
    const here = new THREE.Matrix4(); this.bulbs = null; await many([{ geometry: cord, material: wire, matrix: here }, { geometry: new THREE.SphereGeometry(0.032, 14, 10), material: shine, matrix: here }], bulbs, 70);
    for (const [x, z] of S.power ?? []) this.power.push({ at: new THREE.Vector3(x, W.map.height(x, z) + 0.6, z), on: true, hurt: 0 });
    for (const [x, z, turn] of [...S.tower ? [S.tower] : [], ...S.towers ?? []]) { // four big lamps on a mast with its own engine
      const o = tower.scene.clone(true), y = W.floor(x, 20, z) ?? 0, t = turn * Math.PI / 180; o.position.set(x, y, z); o.rotation.y = t; group.add(o); o.updateMatrixWorld(true); await W.herds.addOne(o); const out = new THREE.Vector3(0, 0, -1).applyQuaternion(o.quaternion);
      this.power.push({ at: new THREE.Vector3(x, y + 0.7, z), on: true, hurt: 0, tower: true }); W.movers.push(new Mover(new THREE.Box3(new THREE.Vector3(-0.7, 0, -1.1), new THREE.Vector3(0.7, 1.5, 1.1)), o.matrixWorld));
      for (const s of [-0.45, 0.45]) add(new THREE.Vector3(s, 4.95, -0.35).applyMatrix4(o.matrixWorld), out.clone().setY(-0.45).normalize(), this.power.length - 1, 2.4, 30, 15);
    }
    if (S.street) for (const [name, x, z, turn] of W.map.props) if (name === 'streetlight') { const t = turn * Math.PI / 180; add(new THREE.Vector3(x + HEAD[0] * Math.cos(t), (W.map.bed ?? W.map.height)(x, z) + HEAD[1], z - HEAD[0] * Math.sin(t)), new THREE.Vector3(0, -1, 0), mains, 1.5, 15, 9); }
    for (const [x, y, z, reach, strength] of S.glow ?? []) { add(new THREE.Vector3(x, y, z), new THREE.Vector3(0, 1, 0), mains, 0.001, reach, strength); Object.assign(this.lamps[this.lamps.length - 1], { round: true, deep: true }); } // lamps under the water
    await this.measure(); this.refresh();
  }
  on(l) { return l.alive && (l.power < 0 || this.power[l.power].on); }
  async measure() { // which spots each lamp reaches, worked out once
    const W = this.game.world;
    for (const l of this.lamps) {
      await breathe(); const f = l.field = cells(l.at); l.cells = []; if (!f) continue;
      const r = l.reach, i0 = Math.max(0, Math.floor((l.at.x - r - f.x) / f.step)), i1 = Math.min(f.nx - 1, Math.floor((l.at.x + r - f.x) / f.step)), k0 = Math.max(0, Math.floor((l.at.z - r - f.z) / f.step)), k1 = Math.min(f.nz - 1, Math.floor((l.at.z + r - f.z) / f.step));
      const from = v.copy(l.at).addScaledVector(l.dir, 0.15).clone(), J = Math.min(f.ny - 1, Math.floor((l.at.y + 1.5 - f.y) / f.up)), skip = r > 10 ? 2 : 1;
      for (let j = 0; j <= J; j++) for (let k = k0; k <= k1; k += skip) for (let i = i0; i <= i1; i += skip) {
        w.set(f.x + (i + skip / 2) * f.step, f.y + (j + 0.5) * f.up, f.z + (k + skip / 2) * f.step); const d = w.distanceTo(from); if (d > r) continue;
        const c = l.round ? 0.75 : Math.max(0, w.clone().sub(from).dot(l.dir) / d); const e = l.strength * (l.round ? c : Math.min(1, c * 1.7)) / (1 + d * d * 0.35) * (1 - (d / r) ** 4); if (e < 0.004 || !W.clear(from, w)) continue;
        for (let a = 0; a < skip; a++) for (let b = 0; b < skip; b++) if (i + a < f.nx && k + b < f.nz) l.cells.push(i + a + f.nx * (j + f.ny * (k + b)), e);
      }
    }
  }
  refresh(only) { // only: the one place where something changed
    const sums = new Map();
    for (const l of this.lamps) { const on = this.on(l), f = l.field; l.s.visible = on; if (f && (only === undefined || only === f) && !sums.has(f)) sums.set(f, new Float32Array(f.nx * f.ny * f.nz)); const sum = sums.get(f); if (l.bulb >= 0) (on ? LIT : DARK).toArray(this.bulbs.color, l.bulb * 3), this.bulbs.now[l.bulb] = 9; if (on && sum) for (let i = 0; i < l.cells.length; i += 2) sum[l.cells[i]] += l.cells[i + 1]; }
    for (const [f, sum] of sums) lampLevels(f, sum);
  }
  // your bullet passed here: did it break a lamp?
  shot(from, dir, max) {
    for (const l of this.lamps) { if (!l.alive || l.deep) continue; const t = v.subVectors(l.at, from).dot(dir); if (t < 0 || t > max + 0.25 || w.copy(from).addScaledVector(dir, t).distanceTo(l.at) > (l.round ? 0.07 : 0.2)) continue; this.smash(l); }
  }
  smash(l) { const g = this.game; l.alive = false; play('glass', { at: l.at, volume: 1, far: 9 }); g.fx.burst(l.at, l.dir, 14, 0xe8e2d0, 0.025, 2, g.world.floor(l.at.x, l.at.y, l.at.z, 20) ?? 0); g.fx.glow.add(l.at, { life: 0.12, size: 0.7, color: [3, 4, 6] }); if (l.power < 0 || this.power[l.power].on) flare(l.at, 6); this.refresh(l.field); }
  hitPower(p, hurt) { for (const e of this.power) if (e.on && !e.broken && e.at.distanceTo(p) < 1.2 && (e.hurt += hurt) >= 3) { e.broken = true; this.cut(e); this.game.fx.smoke.add(e.at, { life: 5, size: 0.4, grow: 2.4, color: [0.05, 0.05, 0.05], alpha: 0.7, v: new THREE.Vector3(0, 1.4, 0) }); } }
  cut(e) { e.on = false; e.wait = 3; play('winddown', { at: e.at, volume: 1, far: 8 }); this.refresh(); }
  flip(e) { if (e.broken) { this.game.ui.say('Broken', '', 1.4); return; } play('latch', { at: e.at, volume: 0.8 }); if (e.on) this.cut(e); else { e.on = true; this.refresh(); play('motor', { at: e.at, volume: 1, far: 6 }); } }
  blast(p, tnt) { for (const l of this.lamps) if (l.alive && !l.deep && l.at.distanceTo(p) < 7 * Math.cbrt(tnt)) this.smash(l); this.hitPower(p, 3); }
  reach(h, near) { for (const e of this.power) near(h.pos.distanceTo(e.at), 0.9, () => { this.flip(e); h.buzz?.(0.6, 60); }); }
  update(dt) { for (const e of this.power) if (e.wait > 0 && (e.wait -= dt) <= 0 && !e.on) this.game.dark(e); if ((this.next = (this.next ?? 0) - dt) > 0) return; this.next = 0.9; for (const e of this.power) if (!e.on && !e.broken && !e.tower && this.game.squad.list.some(x => !x.dead && !x.mate && !x.body.down && x.pos.distanceTo(e.at) < 3.4)) this.flip(e); // a guard got there and started it again
    for (const e of this.power) if (e.on && e.at.distanceTo(this.game.player.head) < 45) play('motor', { at: e.at, volume: e.tower ? 0.5 : 0.4, far: 5 }); }
}

// ---------- Night vision goggles ----------
// While they are down, every colour in the picture first goes through the tube: brighter by thousands, one colour, with grain
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 ACESFilmicToneMapping( vec3 color ) {', `vec3 nightTube( vec3 c ) {
  float gain = - toneMappingExposure, white = step( 1000.0, gain ); gain -= white * 1000.0;
  float v = dot( c, vec3( 0.46, 0.38, 0.16 ) ) * gain, dots = fract( sin( dot( floor( gl_FragCoord.xy * 0.5 ), vec2( 12.9898, 78.233 ) ) + fract( gain * 37.0 ) * 91.7 ) * 43758.5453 ) - 0.5;
  v = 1.0 - exp( - v ); v = max( 0.0, v + dots * ( 0.012 + 0.17 * sqrt( v ) * ( 1.0 - v * 0.7 ) ) ) + 0.006;
  return mix( vec3( 0.16, 1.0, 0.25 ) * v + vec3( 0.5, 0.0, 0.4 ) * v * v * v, vec3( 0.66, 0.9, 1.0 ) * v + vec3( 0.12, 0.05, 0.0 ) * v * v * v, white ) * 0.9;
}
vec3 ACESFilmicToneMapping( vec3 color ) { if ( toneMappingExposure < 0.0 ) return nightTube( color );`);

// where each tube looks, in degrees to the side. Every tube shows a circle 40 degrees wide
const TUBES = { duo: [0, 0, 0, 0], thermal: [-28.5, -11, 11, 28.5], quad: [-28.5, -11, 11, 28.5] };
export class Goggles {
  constructor(game) {
    this.game = game; this.want = false; this.k = 0; this.on = false;
    this.mask = new THREE.Mesh(new THREE.SphereGeometry(1.6, 48, 32), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.BackSide, uniforms: { tubes: { value: new THREE.Vector4() }, lift: { value: 0 } }, vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform vec4 tubes; uniform float lift; varying vec3 vP; void main(){ vec3 d=normalize(vP); float y=degrees(asin(clamp(d.y,-1.,1.)))-lift, r=99.; for(int i=0;i<4;i++){ float t=radians(tubes[i]); vec3 q=vec3(d.x*cos(t)+d.z*sin(t),d.y,d.z*cos(t)-d.x*sin(t)); r=min(r,length(vec2(degrees(atan(q.x,-q.z)),y))); } float edge=smoothstep(18.6,20.6,r), rim=smoothstep(11.,20.,r)*.3; gl_FragColor=vec4(0.,0.,0.,mix(rim,.97,edge)); }' }));
    this.mask.renderOrder = 14; this.mask.frustumCulled = false; this.mask.visible = false; game.scene.add(this.mask);
  }
  get kind() { const w = this.game.player.wear; return w && w.helmet !== 'none' && TUBES[w.nvg] ? w.nvg : null; }
  get heat() { return this.on && this.kind === 'thermal'; }
  at(out) { const p = this.game.player; return out.set(0, 0.075, -0.13).applyQuaternion(p.eyes.getWorldQuaternion(turn)).add(p.head); }
  reach(h, near) { if (this.kind) near(h.pos.distanceTo(this.at(v)), 0.17, () => { this.want = !this.want; play('latch', { volume: 0.5, rate: 1.3 }); if (this.want) play('whine', { volume: 0.35 }); h.buzz?.(0.5, 50); }); }
  reset() { this.want = false; this.k = 0; this.on = false; }
  // how bright the picture is: your own eyes, or the tube with its automatic gain
  update(dt, eyes) {
    const g = this.game, p = g.player; if (!this.kind || p.dead) this.want = false;
    this.k = Math.max(0, Math.min(1, this.k + (this.want ? dt : -dt) * 5)); this.on = this.k > 0.55; const M = this.mask; M.visible = !g.ui.flat && this.on;
    const fog = g.scene.fog; if (fog && fog !== this.fog) { this.fog = fog; this.haze = fog.color.clone(); }
    if (!this.on) { fog?.color.copy(this.haze); return eyes; }
    M.position.copy(p.head); p.eyes.getWorldQuaternion(M.quaternion); M.material.uniforms.tubes.value.fromArray(TUBES[this.kind]); M.material.uniforms.lift.value = (1 - this.k) * 90;
    if (this.kind === 'thermal') { fog?.color.copy(this.haze); return HEAT.eyes - gain(g.world) * (0.99 + Math.random() * 0.02); }
    const want = this.strength(p.head) / (1 + burning() * 0.5); this.gain ??= want; this.gain = want < this.gain ? want : this.gain + (want - this.gain) * Math.min(1, dt * 3);
    const far = Math.pow((1 - Math.exp(-this.gain * (g.world.night ? 0.017 : 0.6))) * 0.55, 0.4545); if (this.kind === 'quad') fog.color.setRGB(far * 0.84, far * 0.96, far); else fog.color.setRGB(far * 0.45, far, far * 0.55); // haze far away glows too
    return -(this.gain * (0.99 + Math.random() * 0.02) + (this.kind === 'quad' ? 1000 : 0));
  }
  strength(at) { return this.game.world.night ? 15 / (1 + 7 * lampAt(at)) : 7; }
}
const turn = new THREE.Quaternion();
