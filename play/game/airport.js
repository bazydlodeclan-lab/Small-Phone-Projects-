// The airport: a hijacked airliner on the apron with its doors open, stairs at both ends, and everything around it. The nose points to -x, the open doors are on the +z side
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { load, tex } from './core.js';
import { lit } from './light.js';
import { warmAll } from './thermal.js';

const FLOOR = 2.72, ROWS = Array.from({ length: 25 }, (_, i) => -10.2 + i * 0.81), SEATS = [-0.447, 0, 0.447], TRIP = 1.17; // height of the cabin floor, the rows, three seats and how far their middle is from the aisle
const smooth = t => t * t * (3 - 2 * t), some = i => { const s = Math.sin(i * 127.1) * 43758.5453; return s - Math.floor(s); };
const aboard = (p, m = 0) => p.x > -13 - m && p.x < 13.5 + m && Math.abs(p.z) < 1.95 + m && p.y > 2.4 && p.y < 5.2;

export const AIRPORT = hills => {
  const land = (x, z) => { const r = Math.max(Math.abs(x), Math.abs(z) * 1.1), t = Math.min(1, Math.max(0, (r - 260) / 440)); return smooth(t) * Math.max(0, hills(x * 0.004, z * 0.004) + 0.25) * 70; };
  return {
    height: land, airport: true, inner: 120, reach: [-900, 900, -900, 900], nav: 66, gravel: [0, 0, 0, 0], lawn: true, plants: 0, spawn: [58, 9, 90], core: [57, 8],
    // for working out the light in the cabin
    cabin: { size: [-13.5, 14, -2.2, 2.2], levels: [{ base: 0, floor: FLOOR, tall: 4.97, roof: 5.2, walls: [], rects: [[-12.75, 13.2, -1.95, 1.95]], lamps: [-12, -9.5, -7, -4.5, -2, 0.5, 3, 5.5, 8, 12].map(x => [x, 0, 1, 1]) }], doors: [] },
    sun: [32, 40], light: 5.6, env: 0.5, back: 0.7, sky: { cover: 0.42, density: 0.4 }, fog: [0xaab6c0, 0.0016],
    roads: [[0, 140, 46, 1700, 90], [0, 92, 18, 1500, 90]],
    ways: [[[-12, FLOOR, 1], [-12, FLOOR, 3.08], [-12, 0.21, 6.72], [-12, 0, 8]], [[12, FLOOR, 1], [12, FLOOR, 2.6], [12, 0.21, 6.24], [12, 0, 8]]], // up the stairs
    hide: (eye, at, size) => aboard(at) && !(size > 16) && !aboard(eye, 1) && Math.hypot(at.x - eye.x, at.z - eye.z) > 34, // nothing in the cabin can be made out from far away. The plane itself (size over 16) always shows
    props: [
      ['jet', 0, 0, 0, 1, 0, true], ['jetcabin', 0, 0, 0, 1, 0, true], ['airstairs', -12, 1.73, 0, 1, 0.02, true], ['airstairs2', 12, 1.25, 0, 1, 0.02, true],
      ...ROWS.flatMap(x => [-TRIP, TRIP].map(z => ['jetseat', x, z, 0, 1, FLOOR, true])),
      ...[-72, -24, 24, 72].map(x => ['terminal', x, -92, 0, 1, 0, true]), ['jet', -57.4, -59, 270, 1, 0, true], ['jet', 38.6, -59, 270, 1, 0, true], ['hangar', -112, 6, 90, 1, 0, true], ['hangar', -112, 52, 90, 1, 0, true], ['atc', 112, -112, 200, 1, 0, true],
      // work around the planes
      ['catering', -7.5, -11, 8], ['bagcart', 24, 13, 78], ['bagcart', 29, 14, 82], ['bagcart', 34, 14.6, 86], ['bagcart', 26, -13, 20], ['forklift', 20, 15.5, 200], ['generator', -17, -6, 20], ['pallet', 21.5, 18.4, 30], ['woodbox', 21.5, 18.4, 30, 0.9, 0.14], ['woodbox', 23, 18.8, 80, 0.86], ['bagcart', -24, 12, 10], ['bagcart', -25, 17.2, 14],
      ['container', 40, -14, 96], ['container', -34, -16, 20], ['truck', -30, 26, 60], ['bagcart', 44, 25, 60], ['pickup', 4, 24, 100], ['jersey', 36, 4, 12], ['jersey', 36.4, 1.4, 4], ['jersey', 30, -4, 80], ['woodbox', 16, -20, 10], ['woodbox', 17.1, -20.2, 85, 0.86], ['pallet', 12, -22, 0], ['forklift', 8, -24, 120], ['catering', 46, -30, 40], ['bagcart', 52, -40, 0], ['bagcart', 52, -45, 4], ['bagcart', -40, -36, 60], ['pickup', -44, 6, 30], ['jersey', -22, 26, 90], ['jersey', -19.4, 26, 92],
      // the police line behind the tail
      ['police', 50, 1, 25], ['police', 54, 18, 155], ['police', 62, 20, 80], ['ambulance', 63, 1, 270], ['ambulance', 60, -7, 290], ['catering', 48, 9, 176], ['jersey', 48, 16, 4], ['jersey', 48, 18.6, 0], ['pickup', 64, 13, 180],
    ],
    posts: [],
  };
};

// ---------- What is painted on the ground ----------
export const flat = (w, d, x, z, y, turn = 0) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).rotateY(turn * Math.PI / 180).translate(x, y, z);
export const painted = (group, g, o) => { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, ...o })); m.receiveShadow = true; group.add(m); return m; };
export async function slabs(group, w, d, x, z, y) { // a field of concrete
  const stone = (await tex('concrete', 1)).clone(); stone.wrapS = stone.wrapT = THREE.RepeatWrapping; stone.repeat.set(w / 4, d / 4); stone.needsUpdate = true;
  painted(group, flat(w, d, x, z, y), { map: stone, color: 0xa9aaa5, onBeforeCompile: s => { lit(s); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
    vec2 turned = mat2(0.82, 0.57, -0.57, 0.82) * vMapUv; vec3 far = texture2D(map, turned * 0.137 + 0.4).rgb, near = mix(texture2D(map, vMapUv * 1.3).rgb, texture2D(map, turned * 0.71 + 0.2).rgb, 0.5); vec2 slab = floor(vMapUv * vec2(0.5333, 0.5333)); // two copies turned against each other, so no pattern shows
    diffuseColor.rgb *= mix(vec3(dot(near, vec3(0.333))), near, 0.6) * (0.62 + dot(far, vec3(0.5))) * (0.93 + 0.14 * fract(sin(dot(slab, vec2(12.9, 78.2))) * 43758.5));`); }, customProgramCacheKey: () => 'apron' });
}
async function paint(group, night) {
  if (night) for (const [color, spots] of [[0x3a6bff, Array.from({ length: 80 }, (_, i) => [-780 + (i >> 1) * 40, i % 2 ? 82 : 102])], [0xfff0c8, Array.from({ length: 58 }, (_, i) => [-840 + (i >> 1) * 60, i % 2 ? 116 : 164])]]) group.add(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(spots.flatMap(([x, z]) => [x, 0.4, z]), 3)), new THREE.PointsMaterial({ color, size: 3.5, sizeAttenuation: false, fog: false }))); // blue lamps along the taxiway, white ones along the runway
  await slabs(group, 280, 148, -10, -18, 0.012); const add = (g, o) => painted(group, g, o);
  const X = Array.from({ length: 37 }, (_, i) => -145 + i * 7.5), Z = Array.from({ length: 20 }, (_, i) => -90 + i * 7.5);
  add(mergeGeometries([...X.map(x => flat(0.05, 148, x, -18, 0.016)), ...Z.map(z => flat(280, 0.05, -10, z, 0.016))]), { color: 0x3d3f3d }); // joints between the slabs
  const arc = (x, z, r, a, b, w, y) => new THREE.RingGeometry(r - w / 2, r + w / 2, 40, 1, a, b - a).rotateX(-Math.PI / 2).translate(x, y, z);
  add(mergeGeometries([flat(150, 0.16, 62, 0, 0.02), arc(-15, 0, 0.6, 0, 6.283, 0.16, 0.02), flat(280, 0.16, -10, 41, 0.02), ...[-57.4, 38.6].map(x => flat(0.16, 104, x, -11, 0.02)), flat(0.16, 90, -78, 45, 0.02), flat(0.16, 90, 94, 45, 0.02), flat(1500, 0.16, 0, 92, 0.06)]), { color: 0xc99a1c });
  const box = (x0, x1, z0, z1) => [flat(x1 - x0, 0.14, (x0 + x1) / 2, z0, 0.02), flat(x1 - x0, 0.14, (x0 + x1) / 2, z1, 0.02), flat(0.14, z1 - z0, x0, (z0 + z1) / 2, 0.02), flat(0.14, z1 - z0, x1, (z0 + z1) / 2, 0.02)];
  add(mergeGeometries(box(-23, 23, -20, 20)), { color: 0xa3261d });
  add(mergeGeometries([...Array.from({ length: 28 }, (_, i) => flat(30, 0.9, -810 + i * 60, 140, 0.06)), ...[-1, 1].map(s => flat(1700, 0.9, 0, 140 + s * 21.5, 0.06)), ...[-600, 600].flatMap(x => Array.from({ length: 12 }, (_, i) => flat(30, 1.8, x, 121 + i * 3.45, 0.062))), ...[-86, -84.5].map(z => flat(280, 0.14, -10, z, 0.02))]), { color: 0xd6d6cf });
}

// ---------- The people in the seats: held down with their hands on their heads ----------
const PEOPLE = ['andrew', 'jessica', 'gordon', 'andrew2', 'jessica2', 'gordon2'], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
const PARTS = { a: [[-0.02, 0.12, 0, 0.17], [0.02, 0.32, 0, 0.17], [0.1, 0.5, 0, 0.17], [0.23, 0.72, 0, 0.13], [0.3, 0.06, 0.1, 0.09], [0.3, 0.06, -0.1, 0.09]], b: [[-0.02, 0.12, 0, 0.17], [-0.04, 0.32, 0, 0.17], [-0.06, 0.5, 0, 0.17], [0, 0.8, 0, 0.13], [0.3, 0.06, 0.1, 0.09], [0.3, 0.06, -0.1, 0.09]] }; // round spots of a body: forward, up, sideways, size
export class Folk {
  constructor() { this.list = []; let n = 0; for (const [r, x] of ROWS.entries()) for (const s of [-1, 1]) for (const [k, o] of SEATS.entries()) { const i = r * 6 + (s > 0 ? 3 : 0) + k; if (some(i + 3) < 0.27) this.list.push({ x: x + 0.02, z: s * TRIP + o, look: PEOPLE[n++ % 6], pose: some(i + 90) < 0.6 ? 'a' : 'b' }); } }
  async build(world, group) {
    for (const [look, of] of Map.groupBy(this.list, p => p.look)) { const src = (await load(`props/pax_${look}`)).scene; warmAll(src, 'body');
      for (const [pose, list] of Map.groupBy(of, p => p.pose)) { const o = src.getObjectByName(pose), m = o.isMesh ? o : o.children.find(q => q.isMesh), inst = new THREE.InstancedMesh(m.geometry, m.material, list.length), t = new THREE.Matrix4(); list.forEach((p, i) => inst.setMatrixAt(i, t.makeRotationY(-Math.PI / 2).setPosition(p.x, FLOOR + 0.47, p.z).multiply(m.matrixWorld))); inst.castShadow = false; inst.receiveShadow = true; inst.computeBoundingSphere(); group.add(inst); await world.herds.add(inst); } }
  }
  test(from, dir, max) { // the nearest passenger this bullet reaches
    a.copy(from).addScaledVector(dir, max); if (Math.min(from.y, a.y) > 4.5 || Math.max(from.y, a.y) < 2.8 || Math.min(from.x, a.x) > 12 || Math.max(from.x, a.x) < -12) return null; let best = null;
    for (const p of this.list) for (const [f, u, s, r] of PARTS[p.pose]) { b.set(p.x - f, FLOOR + 0.47 + u, p.z + s); c.subVectors(b, from); const t = c.dot(dir), q = c.lengthSq() - t * t; if (t < 0 || q > r * r) continue; const at = t - Math.sqrt(r * r - q); if (at < max && !(best?.at <= at)) best = { at, who: p, point: from.clone().addScaledVector(dir, at) }; }
    return best;
  }
}

export async function makeAirport(world, group, solid) {
  await paint(group, world.night); (await load('props/terminal')).scene.traverse(o => { if (o.isMesh) { o.material.emissiveMap = o.material.map; o.material.emissive.setHex(world.night ? 0x8a7450 : 0); } }); // the terminal has its lights on at night
  world.folk = new Folk(); await world.folk.build(world, group);
  const plain = g => { const o = g.toNonIndexed(); o.deleteAttribute('uv'); o.deleteAttribute('normal'); return o; }, seat = plain(mergeGeometries([new THREE.BoxGeometry(0.5, 0.46, 1.3).translate(-0.06, 0.24, 0), new THREE.BoxGeometry(0.1, 0.8, 1.32).rotateZ(-0.2).translate(0.33, 0.82, 0)]));
  for (const x of ROWS) for (const z of [-TRIP, TRIP]) solid.push(seat.clone().translate(x, FLOOR, z));
  world.soft = p => aboard(p) && p.x > ROWS[0] - 0.4 && p.x < ROWS.at(-1) + 0.6 && Math.abs(p.z) > 0.46 && Math.abs(p.z) < 1.86 && p.y < FLOOR + 1.3 && p.y > FLOOR + 0.02; // seats hide you, but foam and thin metal do not stop a bullet
}
