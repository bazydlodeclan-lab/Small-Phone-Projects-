// The cargo ship: a 120 m container carrier at anchor. The main deck is at height 0, the water lies 5.5 m below it, and the bow points to +z
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tex, load } from './core.js';
import { rough } from './light.js';

const WIDE = 10, STERN = -60, FORE = 47, UP = 2.2, WATER = -5.5; // half the width, the back end, where the raised bow deck starts, how high it is
const edge = z => z < 42 ? WIDE : WIDE * Math.max(0, 1 - ((z - 42) / 20) ** 2) ** 0.45; // the shape of the deck seen from above

// ---------- The crew tower: four floors with one staircase inside, and a second way up at the back ----------
const room = (name, x, z, wall, floor) => ({ name, x, z, wall, floor });
const door = (x, z, along, kind, open, hinge) => ({ x, z, along, kind, open, hinge });
const F = [0.04, 3.5, 6.96, 10.4], A = [-1.92, -0.62, -47.75, -43], B = [-0.54, 0.52, -47.75, -43], ALL = [[-8, 8, -52, -36, true]]; // floor heights, and the two halves of the stairwell, with a passage beside them
const L = [-8, -2], M = [-2, 2], R = [2, 8], across = z => [['x', z, -8, -2], ['x', z, 2, 8]], shell = [['x', -36, -8, 8], ['x', -52, -8, 8], ['z', -8, -52, -36], ['z', 8, -52, -36], ['z', -2, -52, -36], ['z', 2, -52, -36]];
const side = (z, y0 = 0.95, y1 = 2) => [[-8, z, 1.1, y0, y1], [8, z, 1.1, y0, y1]], front = (...xs) => xs.map(x => [x, -36, 1.1, 0.95, 2]);
export const TOWER = {
  glass: true, outside: 'shipwhite', foot: 'shipwhite', size: [-8, 8, -52, -36], tall: 2.95, floor: F[0],
  levels: [
    { base: 0, floor: F[0], tall: 2.95, roof: F[1], open: A, rects: ALL,
      rooms: [room('hall', M, [-52, -36], 'cream', 'lino'), room('mess', L, [-44, -36], 'cream', 'lino'), room('galley', L, [-52, -44], 'wash', 'tiles'), room('store', R, [-44, -36], 'bare', 'slab'), room('engine control', R, [-52, -44], 'green', 'slab')],
      walls: [...shell, ...across(-44)],
      doors: [door(0, -36, 'x', 'doorsteel', 1, 1), door(0, -52, 'x', 'doorsteel', -1, 1), door(-2, -39, 'z', 'doorwhite', 1, 1), door(-2, -50, 'z', 'doorwhite', 1, 1), door(-5, -44, 'x', 'doorwhite', 1, 1), door(2, -39, 'z', 'doorsteel', -1, 1), door(2, -46, 'z', 'doorsteel', -1, 1), door(8, -41, 'z', 'doorsteel', 1, 1)],
      windows: [...front(-6, -4), ...side(-38).slice(0, 1), ...side(-42).slice(0, 1), ...side(-48)], lamps: [[-5, -40, 0, 1], [-5, -48, 0, 1], [5, -40, 0, 1], [5, -48, 0, 1], [0, -39, 0, 1], [1, -50, 0, 1]] },
    { base: F[1], floor: F[1], tall: 6.4, roof: F[2], open: B, rects: ALL,
      rooms: [room('landing', M, [-52, -36], 'cream', 'lino'), room('cabin', L, [-41, -36], 'cream', 'lino'), room('cabin', L, [-47, -41], 'blue', 'lino'), room('cabin', L, [-52, -47], 'cream', 'lino'), room('cabin', R, [-41, -36], 'blue', 'lino'), room('washroom', R, [-47, -41], 'wash', 'tiles'), room('cabin', R, [-52, -47], 'cream', 'lino')],
      walls: [...shell, ...across(-41), ...across(-47)],
      doors: [door(-2, -38, 'z', 'doorwhite', 1, 1), door(-2, -42, 'z', 'doorwhite', 1, 1), door(-2, -50, 'z', 'doorwhite', 1, 1), door(2, -38, 'z', 'doorwhite', -1, 1), door(2, -42, 'z', 'doorwhite', -1, 1), door(2, -50, 'z', 'doorwhite', -1, 1), door(0, -52, 'x', 'doorsteel', 1, 1)],
      windows: [...front(-5, 0, 5), ...side(-39), ...side(-44), ...side(-50)], lamps: [[-5, -38.5, 0, 1], [-5, -44, 0, 1], [-5, -49.5, 0, 1], [5, -38.5, 0, 1], [5, -44, 0, 1], [5, -49.5, 0, 1], [0, -39, 0, 1], [0, -50, 0, 1]] },
    { base: F[2], floor: F[2], tall: 9.86, roof: F[3], open: A, rects: ALL,
      rooms: [room('landing', M, [-52, -36], 'cream', 'lino'), room("captain's cabin", L, [-44, -36], 'pine', 'oak'), room('ship office', R, [-44, -36], 'cream', 'lino'), room("officer's cabin", L, [-52, -44], 'blue', 'lino'), room("officer's cabin", R, [-52, -44], 'cream', 'lino')],
      walls: [...shell, ...across(-44)],
      doors: [door(-2, -40, 'z', 'doorwood', 1, 1), door(2, -40, 'z', 'doorwhite', -1, 1), door(-2, -50, 'z', 'doorwhite', 1, 1), door(2, -50, 'z', 'doorwhite', -1, 1), door(7, -52, 'x', 'doorsteel', 1, 1)],
      windows: [...front(-5, 0, 5), ...side(-40), ...side(-48)], lamps: [[-5, -40, 0, 1], [-5, -48, 0, 1], [5, -40, 0, 1], [5, -48, 0, 1], [0, -39, 0, 1], [0, -50, 0, 1]] },
    { base: F[3], floor: F[3], tall: 13.2, roof: 13.5, rects: [[-8, 8, -52, -36]],
      rooms: [room('bridge', [-8, 8], [-43, -36], 'cream', 'lino'), room('landing', M, [-52, -43], 'cream', 'lino'), room('radio room', L, [-52, -43], 'cream', 'lino'), room('chart room', R, [-52, -43], 'cream', 'lino')],
      walls: [...shell.slice(0, 4), ['x', -43, -8, 8], ['z', -2, -52, -43], ['z', 2, -52, -43]],
      doors: [door(1, -43, 'x', 'doorwhite', -1, 1), door(-2, -50, 'z', 'doorwhite', 1, 1), door(2, -46, 'z', 'doorwhite', -1, 1), door(-8, -40, 'z', 'doorsteel', 1, 1), door(8, -40, 'z', 'doorsteel', -1, 1)],
      windows: [...[-6.3, -3.8, -1.27, 1.27, 3.8, 6.3].map(x => [x, -36, 2.2, 0.95, 2.35]), ...side(-37.7, 0.95, 2.35), ...side(-48)], lamps: [[-5, -39.5, 0, 1], [0, -39.5, 0, 1], [5, -39.5, 0, 1], [-5, -48, 0, 1], [5, -48, 0, 1], [0, -50, 0, 1]] },
  ],
  stairs: [{ at: [-1.92, -43], y0: F[0], n: 19, rise: 3.46 / 19, run: 0.25, w: 1.3, way: -1, look: 'steel' }, { at: [-0.54, -47.75], y0: F[1], n: 19, rise: 3.46 / 19, run: 0.25, w: 1.06, way: 1, look: 'steel' }, { at: [-1.92, -43], y0: F[2], n: 19, rise: 3.44 / 19, run: 0.25, w: 1.3, way: -1, look: 'steel' }],
  rails: [
    [-0.58, F[0], -43, -0.58, F[1], -47.75], [-0.58, F[1], -43, -0.58, F[1], -47.75], [-1.92, F[1], -42.95, -0.58, F[1], -42.95], [0.56, F[1], -47.75, 0.56, F[2], -43],
    [-0.58, F[2], -43, -0.58, F[2], -47.75], [0.56, F[2], -43, 0.56, F[2], -47.75], [-0.54, F[2], -47.8, 0.56, F[2], -47.8], [-0.58, F[2], -43, -0.58, F[3], -47.75], [-0.58, F[3], -43, -0.58, F[3], -47.75],
  ],
  boxes: [
    ['shipwhite', -8.4, 8.4, 13.5, 13.62, -52.3, -35.5], ['navy', -2.2, 2.2, 13.6, 17.2, -51, -47], ['shipwhite', -2.25, 2.25, 15, 15.9, -51.05, -46.95], ['steel', -1.4, 1.4, 17.2, 17.7, -50.4, -47.6], // roof and funnel
    ...[-1, 1].flatMap(s => { const [a, b] = s < 0 ? [-10.6, -8.08] : [8.08, 10.6]; return [['steel', a, b, 10.16, F[3], -43, -36.6]]; }), // the open wings beside the bridge
    // bridge: consoles under the windows, the wheel, the chart table
    ['console', -6.6, 6.6, F[3], F[3] + 0.86, -37.3, -36.12], ['console', -0.4, 0.4, F[3], F[3] + 1.05, -39.2, -38.7], ['walnut', -7.6, -5.2, F[3], F[3] + 0.92, -42.7, -41.4], ['console', 5, 7.4, F[3], F[3] + 1.5, -42.8, -42.2],
    ['console', 7, 7.86, F[0], 1.9, -51.4, -45], ['console', 3.6, 5.8, F[0], 0.95, -49.2, -48.4], // engine control
    ['trim', -7.86, -7.2, F[0], 0.94, -51.6, -45.4], ['steel', -7.9, -7.15, 0.94, 0.98, -51.65, -45.35], ['trim', -5.9, -4.1, F[0], 0.92, -49.4, -48], ['steel', -6, -4, 0.92, 0.96, -49.5, -47.9], // galley
  ],
};
TOWER.doors = TOWER.levels.flatMap(l => l.doors.map(d => ({ ...d, floor: l.floor }))); TOWER.rooms = TOWER.levels.flatMap(l => l.rooms.map(r => ({ ...r, floorY: l.floor })));

// ---------- Containers: seven stacks across. Each number is how many stand on top of each other, 0 leaves a gap to walk through ----------
const BAYS = [[42.4, '3202312', '2302130'], [27.8, '2130322', '3120213'], [11.2, '1302203', '2302203'], [-3.4, '3120321', '2310230'], [-18, '2023102', '1023202']];
const boxes = BAYS.flatMap(([z, ...rows], k) => rows.flatMap((row, r) => [...row].flatMap((n, i) => Array.from({ length: +n }, (_, up) => ['shutbox', (i - 3) * 2.46, z - 3.05 - r * 6.1, (i + r + up + k) % 2 ? 90 : 270, [0.932, 0.996, 0.744], 0.02 + up * 2.6]))));
const D = 0.02, at = (y, list) => list.map(([n, x, z, turn = 0, size = 1, up = 0]) => [n, x, z, turn, size, y + 0.02 + up]);

const flights = [ // steps of steel grating outside: from and to, seen along x or z
  { x: [6.3, 7.3], z: [44.25, 47], y: [0, UP], n: 11, along: 'z' }, { x: [-7.3, -6.3], z: [44.25, 47], y: [0, UP], n: 11, along: 'z' },
  { x: [-6.95, -2.2], z: [-53.8, -52.8], y: [0, F[1]], n: 19, along: 'x' }, { x: [1.2, 5.95], z: [-53.8, -52.8], y: [F[1], F[2]], n: 19, along: 'x' },
];
export const SHIP = {
  height: (x, z) => z > STERN && Math.abs(x) < edge(z) ? z > FORE ? UP : 0 : -20, bed: () => -20, ship: true, sea: { level: WATER, open: true },
  inner: 8, reach: [-900, 900, -900, 900], nav: 63, gravel: [0, 900, 0, 0], spawn: [0, 55, 0], building: TOWER, plants: 0, field: [-11, 11, -61, 62], outer: 9,
  sun: [36, 62], light: 7.6, env: 0.36, back: 0.66, sky: { cover: 0.42, density: 0.34 }, fog: [0xb1c3d1, 0.0008],
  ways: flights.map(({ x, z, y, along }) => { const mx = (x[0] + x[1]) / 2, mz = (z[0] + z[1]) / 2, p = along === 'z' ? t => [mx, 0, z[0] + (z[1] - z[0]) * t] : t => [x[0] + (x[1] - x[0]) * t, 0, mz], len = along === 'z' ? z[1] - z[0] : x[1] - x[0], q = (t, h) => { const v = p(t); v[1] = h; return v; }; return [q(-0.5 / len, y[0]), q(0, y[0] + 0.1), q(1, y[1]), q(1 + 0.5 / len, y[1])]; }),
  props: [
    ...boxes, ['zodiac', 11.6, 50, 180, 1, WATER + 20 - 0.25],
    ...at(D, [['barrel', -8, 45.4], ['barrel', 3.4, 45.9, 40], ['pallet', 1, 45.8, 10], ['milcrate', -2.6, 45.7, 30], ['woodbox', -4.6, 13.2, 10], ['woodbox', -4.5, 13.2, 40, 0.8, 1], ['barrel', 5.8, 12.5, 70], ['barrel', 6.5, 13, 10], ['pallet', 5, 14.6, 80], ['ammobox', -7, 14.8, 20], ['woodbox', 3, 29, 15], ['barrel', -6.2, 29.3, 0], ['milbox', 4.6, -2.2, 90], ['rifleboxes', -3.4, -16.8, 90], ['barrel', 0.4, -17.2, 30],
      ['woodbox', -5.6, -32.6, 20], ['woodbox', -4.5, -32.8, 95, 0.86], ['woodbox', -5.4, -32.7, 50, 0.7, 1.0], ['barrel', 5.4, -31.9, 0], ['barrel', 6.1, -32.3, 50], ['generator', 3.6, -34.8, 0], ['pallet', -7.4, -34.6, 5], ['milcrate', 1.6, -31.6, 60], ['barrel', 8.9, -55.5, 0], ['barrel', 8.2, -55.9, 80], ['pallet', -8.6, -56, 20]]),
    ...at(F[0], [['table', -5.9, -39.6, 0, 1], ['table', -4, -41.6, 90, 1], ['couch', -5, -36.7, 180], ['fridge', -2.6, -45, 270], ['fridge', -3.4, -44.5, 0], ['workbench', 7.4, -38.6, 270], ['bookcase', 2.5, -37, 90], ['barrel', 7.3, -43, 0], ['barrel', 6.6, -43.3, 60], ['milcrate', 4.4, -43.3, 0], ['woodbox', 3, -43.3, 5, 0.8], ['generator', 5.6, -46.4, 90, 0.9], ]),
    ...at(F[1], [...[[-7.2, -40], [-7.2, -46], [-7.2, -51], [7.2, -40], [7.2, -51]].map(([x, z]) => ['mattress', x, z, 90, 1, 0.34]), ['cabinet', -2.6, -36.6, 180], ['desk', -5, -36.7, 0, 0.8], ['cabinet', -2.6, -46.4, 180], ['desk', -4.6, -46.5, 0, 0.8], ['cabinet', -2.6, -47.6, 180], ['cabinet', 2.6, -36.6, 0], ['desk', 5, -36.7, 0, 0.8], ['cabinet', 2.6, -47.6, 0], ['toilet', 7.3, -45.8, 180], ['toilet', 7.3, -44.4, 180], ['sink', 2.5, -44.4, 0, 1, 0.58], ['sink', 2.5, -45.6, 0, 1, 0.58]]),
    ...at(F[2], [['bigbed', -6.4, -38, 90, 0.8], ['desk', -5.6, -43.2, 0, 1], ['bookcase', -3.2, -36.4, 180], ['safe', -7.4, -43.3, 90, 0.9], ['desk', 5.4, -37.2, 0, 1], ['cabinet', 7.5, -43, 180], ['cabinet', 7.5, -42, 180], ['desk', 7.3, -40, 90, 1], ['laptop', 5.2, -37.2, 180, 1, 0.76], ['mattress', -7.2, -51, 90, 1, 0.34], ['cabinet', -2.6, -44.6, 180], ['mattress', 3.4, -44.8, 0, 1, 0.34], ['cabinet', 7.4, -44.6, 180]]),
    ...at(F[3], [['radio', -6.2, -42, 90, 0.9, 0.9], ['desk', -7.3, -48, 90, 1], ['radio', -7.3, -48, 90, 1, 0.76], ['cabinet', -2.6, -44, 180], ['desk', 5, -48, 0, 1.2], ['bookcase', 7.4, -44, 270], ['couch', 5, -51.2, 180]]),
  ],
  posts: [],
};

// a container with all its doors closed: the open one swings back on its hinge
let closed;
export async function shutbox() {
  if (closed) return closed;
  const scene = (await load('props/container')).scene.clone(true), v = new THREE.Vector3(), turn = new THREE.Matrix4().makeTranslation(2.6, 0, 0.74).multiply(new THREE.Matrix4().makeRotationY(2.55)).multiply(new THREE.Matrix4().makeTranslation(-2.6, 0, -0.74));
  scene.updateMatrixWorld(true); scene.traverse(o => {
    if (!o.isMesh) return; const g = o.geometry = plainer(o), p = g.attributes.position, n = p.count, up = Array.from({ length: n }, (_, i) => i), top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, seen = {}, far = {}; o.position.set(0, 0, 0); o.scale.set(1, 1, 1); o.quaternion.identity();
    for (let i = 0; i < n; i++) { const k = v.fromBufferAttribute(p, i).toArray().map(q => Math.round(q * 1000)).join(); if (k in seen) up[top(i)] = top(seen[k]); else seen[k] = i; if (i % 3) up[top(i)] = top(i - 1); } // which points hang together
    for (let i = 0; i < n; i++) { const k = top(i); far[k] = Math.max(far[k] ?? 0, p.getX(i) > 2 ? Math.max(p.getX(i) - 2.66, p.getZ(i) - 0.86) : 0); }
    for (let i = 0; i < n; i++) if (far[top(i)] > 0) { v.fromBufferAttribute(p, i).applyMatrix4(turn); p.setXYZ(i, v.x, v.y, v.z); v.fromBufferAttribute(g.attributes.normal, i).transformDirection(turn); g.attributes.normal.setXYZ(i, v.x, v.y, v.z); }
  });
  scene.updateMatrixWorld(true); return closed = { scene };
}
// every corner written out in plain numbers, in metres
function plainer(o) {
  const src = o.geometry.toNonIndexed(), g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(src.attributes)) { const out = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(i, c); g.setAttribute(k, new THREE.BufferAttribute(out, a.itemSize)); }
  g.applyMatrix4(o.matrixWorld); return g;
}

export async function makeShip(map, group, solid) {
  const nets = [], hit = [], shell = () => ({ P: [], U: [], C: [], I: [] }), hull = shell(), deck = shell();
  const strip = (rows, tint, up) => { const { P, U, C, I } = up ? deck : hull, k = P.length / 3, w = rows[0].length; for (const row of rows) { let run = 0; row.forEach((p, i) => { if (i) run += Math.hypot(p[0] - row[i - 1][0], p[2] - row[i - 1][2]); P.push(...p); U.push(...(up ? [p[0] / 3, p[2] / 3] : [run / 4, p[1] / 4])); C.push(...tint); }); }
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < w - 1; i++) { const q = k + j * w + i; I.push(q, q + w, q + 1, q + w, q + w + 1, q + 1); } };
  const bow = (s, y, tip, from, a0 = 0) => Array.from({ length: 19 }, (_, i) => { const a = a0 + (Math.PI / 2 - a0) * i / 18; return [s * WIDE * Math.cos(a) ** 0.9, y, from + (tip - from) * Math.sin(a)]; }), a0 = Math.asin((FORE - 42) / 20);
  const NAVY = [0.045, 0.085, 0.17], RED = [0.36, 0.06, 0.04], DECK = [0.62, 0.21, 0.14], SAFE = [0.2, 0.36, 0.28];
  const at = (s, y) => { const k = Math.min(1, -y / 9); return [[s * WIDE, y, STERN + 0.001], ...bow(s, y, 62 - k * 5, 42 - k * 12)]; };
  for (const s of [-1, 1]) { strip([at(s, 0.12), at(s, -2.2), at(s, -4.3)], NAVY); strip([at(s, -4.3), at(s, -6), at(s, -9)], RED); strip([bow(s, UP + 1.15, 62.7, 42.3, a0), bow(s, UP, 62, 42, a0), bow(s, 0, 62, 42, a0)], NAVY); }
  for (const [y0, y1, t] of [[0.12, -4.3, NAVY], [-4.3, -9, RED]]) strip([[[-WIDE, y0, STERN], [WIDE, y0, STERN]], [[-WIDE, y1, STERN], [WIDE, y1, STERN]]], t); // the flat stern
  const zs = [STERN, 42, 43, 44, 45, 46, FORE], zf = Array.from({ length: 25 }, (_, i) => FORE + (62 - FORE) * Math.sin(i / 24 * Math.PI / 2));
  strip(zs.map(z => [[-edge(z), 0, z], [edge(z), 0, z]]), DECK, true); strip(zf.map(z => [[-edge(z), UP, z], [edge(z), UP, z]]), SAFE, true); strip([[[-edge(FORE), UP, FORE], [edge(FORE), UP, FORE]], [[-edge(FORE), 0, FORE], [edge(FORE), 0, FORE]]], [0.8, 0.81, 0.78]);
  for (const [o, name] of [[hull, 'plates'], [deck, 'concrete']]) {
    const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', o.P, 3], ['uv', o.U, 2], ['color', o.C, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); g.setIndex(o.I); g.computeVertexNormals(); hit.push(g);
    const mat = new THREE.MeshStandardMaterial({ map: await tex(name, 1), normalMap: name === 'plates' ? await tex('plates_n') : null, vertexColors: true, roughness: 0.6, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }); rough(mat); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; group.add(m);
  }

  // ---------- Everything of painted steel: steps, rails, crane, winches, lifeboats ----------
  const parts = [], thin = [], c = new THREE.Color(), add = (list, g, color, blocks = true) => { c.set(color); const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); q.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: q.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3)); list.push(q); if (blocks) hit.push(q); };
  const box = (x0, x1, y0, y1, z0, z1) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), tube = (r, h, x, y, z, n = 16, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n).translate(x, y + h / 2, z), lying = (r, len, x, y, z, n = 18) => new THREE.CylinderGeometry(r, r, len, n).rotateZ(Math.PI / 2).translate(x, y, z);
  const WHITE = 0xd9dcd8, GREY = 0x6d7273, DARK = 0x2a2d2f, YELLOW = 0xd9a520, ORANGE = 0xd8480f;
  const rail = (x0, y0, z0, x1, y1, z1, h = 1.1) => { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 1.6)), turn = Math.atan2(x1 - x0, z1 - z0), tilt = -Math.atan2(y1 - y0, l);
    for (let i = 0; i <= n; i++) add(thin, tube(0.024, h, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, z0 + (z1 - z0) * i / n, 6), WHITE, false);
    for (const k of [1, 0.66, 0.33]) add(thin, new THREE.CylinderGeometry(k === 1 ? 0.024 : 0.014, k === 1 ? 0.024 : 0.014, Math.hypot(l, y1 - y0), 6, Math.ceil(l / 5)).rotateX(Math.PI / 2 + tilt).rotateY(turn).translate((x0 + x1) / 2, (y0 + y1) / 2 + h * k, (z0 + z1) / 2), WHITE, false);
    const m = y0 === y1 ? 1 : Math.ceil(l / 1.2); for (let i = 0; i < m; i++) { const t = (i + 0.5) / m; nets.push([0.05, h, l / m, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + h / 2, z0 + (z1 - z0) * t, turn]); } };
  for (const s of [-1, 1]) { rail(s * 9.85, 0.05, -59.85, s * 9.85, 0.05, 42); rail(s * 9.85, 0.05, 42, s * 9.64, 0.05, 46.9); }
  rail(-9.85, 0.05, -59.85, 9.85, 0.05, -59.85); rail(-6.2, UP, 47.05, 6.2, UP, 47.05); for (const s of [-1, 1]) rail(s * 7.4, UP, 47.05, s * 9.6, UP, 47.05);
  for (const { x, z, y, n, along } of flights) { // treads and side plates
    const X = along === 'x', [u0, u1] = X ? x : z, [w0, w1] = X ? z : x, run = (u1 - u0) / n, rise = (y[1] - y[0]) / n, len = Math.hypot(u1 - u0, y[1] - y[0]), a = Math.atan2(y[1] - y[0], u1 - u0);
    for (let i = 0; i < n; i++) { const a0 = u0 + i * run - 0.02, a1 = a0 + run + 0.04, h = y[0] + (i + 1) * rise; add(parts, X ? box(a0, a1, h - 0.03, h, w0, w1) : box(w0, w1, h - 0.03, h, a0, a1), GREY); }
    for (const w of [w0, w1]) { const g = X ? new THREE.BoxGeometry(len, 0.2, 0.025).rotateZ(a).translate((u0 + u1) / 2, (y[0] + y[1]) / 2, w) : new THREE.BoxGeometry(0.025, 0.2, len).rotateX(-a).translate(w, (y[0] + y[1]) / 2, (u0 + u1) / 2); add(parts, g, YELLOW, false); X ? rail(u0, y[0] + 0.1, w, u1, y[1], w, 1) : rail(w, y[0] + 0.1, u0, w, y[1], u1, 1); }
  }
  add(parts, box(-2.2, 1.2, F[1] - 0.08, F[1], -54, -52.05), GREY); add(parts, box(5.95, 8, F[2] - 0.08, F[2], -54, -52.05), GREY); // the two landings at the back
  rail(-2.2, F[1], -53.95, 1.2, F[1], -53.95); rail(5.95, F[2], -53.95, 8, F[2], -53.95); rail(8, F[2], -53.95, 8, F[2], -52.1); rail(-2.2, F[1], -52.75, -2.2, F[1], -52.1); rail(1.2, F[1], -52.75, 1.2, F[1], -52.1); for (const [x, y] of [[-2.1, F[1]], [1.1, F[1]], [6.05, F[2]], [7.9, F[2]]]) add(parts, tube(0.06, y, x, 0, -53.9, 8), WHITE);
  for (const s of [-1, 1]) { rail(s * 10.55, F[3], -43, s * 10.55, F[3], -36.65); rail(s * 8.1, F[3], -43, s * 10.55, F[3], -43); rail(s * 8.1, F[3], -36.65, s * 10.55, F[3], -36.65); add(parts, tube(0.07, F[3] - 0.24, s * 9.78, 0, -36.8, 10), WHITE); add(parts, tube(0.07, F[3] - 0.24, s * 9.78, 0, -42.8, 10), WHITE);
    // a lifeboat on each side, hanging in its arms
    const boat = new THREE.CapsuleGeometry(1.05, 3.9, 10, 20).rotateX(Math.PI / 2); boat.scale(0.95, 1, 1); add(parts, boat.translate(s * 9.3, 5.35, -47.5), ORANGE); add(parts, box(s * 9.3 - 0.55, s * 9.3 + 0.55, 6.2, 6.75, -46.9, -45.6), ORANGE); add(parts, box(s * 9.3 - 0.08, s * 9.3 + 0.08, 4.1, 4.4, -50, -45), DARK, false);
    for (const z of [-49.4, -45.6]) { add(parts, box(s * 8.2 - 0.12, s * 8.2 + 0.12, 3.6, 7.4, z - 0.1, z + 0.1), WHITE); add(parts, box(Math.min(s * 8.2, s * 9.4), Math.max(s * 8.2, s * 9.4), 7.2, 7.4, z - 0.1, z + 0.1), WHITE); add(parts, tube(0.015, 0.9, s * 9.3, 6.35, z, 5), DARK, false); } }
  // the deck crane, laid down toward the bow
  // the crane. The inside of its foot is solid too, so nobody can stand in it
  add(parts, tube(1.1, 11.6, 0, 0, 13.4, 28), YELLOW); for (const r of [0.75, 0.4, 0.1]) hit.push(tube(r, 2.5, 0, 0, 13.4, 8)); add(parts, tube(1.5, 0.35, 0, 11.6, 13.4, 28), DARK); add(parts, box(-1.5, 1.5, 11.95, 14.3, 12, 14.9), YELLOW); add(parts, box(-1.52, -0.3, 12.9, 13.9, 14.7, 14.93), DARK, false);
  for (const s of [-1, 1]) add(parts, box(s * 0.75 - 0.14, s * 0.75 + 0.14, 13.3, 13.95, 14.9, 40), YELLOW); for (let i = 0; i < 13; i++) add(parts, box(-0.75, 0.75, 13.5, 13.7, 15.6 + i * 2, 15.75 + i * 2), YELLOW, false); add(parts, box(-0.9, 0.9, 13.25, 14.05, 39.6, 40.4), DARK); for (const x of [-0.12, 0.12]) add(parts, tube(0.012, 1.6, x, 11.7, 39.8, 5), DARK, false); add(parts, box(-0.25, 0.25, 11, 11.7, 39.6, 40), YELLOW);
  // on the bow: anchor winch, mast, air vents, mooring posts, rope
  for (const x of [-2.6, 2.6]) { add(parts, lying(0.5, 1.5, x, UP + 0.75, 57), GREY); for (const o of [-0.8, 0.8]) add(parts, lying(0.72, 0.08, x + o, UP + 0.75, 57), DARK); add(parts, box(x - 1.1, x + 1.1, UP, UP + 0.22, 56.3, 57.7), DARK); add(parts, box(x + (x > 0 ? 0.95 : -1.45), x + (x > 0 ? 1.45 : -0.95), UP, UP + 1.05, 56.5, 57.5), GREY); }
  add(parts, tube(0.16, 9, 0, UP, 58.8, 12, 0.09), WHITE); add(parts, box(-0.9, 0.9, 9.4, 9.5, 58.75, 58.85), WHITE, false);
  for (const [x, z] of [[-6.4, 50.4], [6.4, 50.4], [0, 50.2]]) { add(parts, tube(0.28, 0.75, x, UP, z), WHITE); add(parts, new THREE.SphereGeometry(0.52, 18, 8, 0, 6.3, 0, 1.57).scale(1, 0.55, 1).translate(x, UP + 0.72, z), WHITE); }
  const posts = (x, y, z, turn) => { for (const o of [-0.38, 0.38]) { const u = turn ? 0 : o, v = turn ? o : 0; add(parts, tube(0.15, 0.55, x + u, y, z + v), DARK); add(parts, tube(0.19, 0.06, x + u, y + 0.55, z + v), DARK, false); } };
  posts(-6.6, UP, 53.8, 1); posts(6.6, UP, 53.8, 1); posts(-9, 0, -57, 1); posts(9, 0, -57.6, 1); posts(-3.4, 0, -58.9); posts(3.4, 0, -58.9);
  for (const [x, y, z] of [[-4.6, UP, 53], [4.4, UP, 54.4], [-6.4, 0, -57.6], [2, 0, -57]]) for (let i = 0; i < 4; i++) add(parts, new THREE.TorusGeometry(0.42 - (i % 2) * 0.05, 0.045, 6, 22).rotateX(Math.PI / 2).translate(x + (i % 3) * 0.02, y + 0.05 + i * 0.08, z), 0xa8966c, false);
  add(parts, lying(0.55, 2.4, 0, 0.8, -56.4), GREY); for (const o of [-1.25, 1.25]) add(parts, lying(0.78, 0.08, o, 0.8, -56.4), DARK); add(parts, box(-1.6, 1.6, 0, 0.24, -57.1, -55.7), DARK); add(parts, box(1.35, 2, 0, 1.1, -57, -55.8), GREY);
  add(parts, tube(0.13, 5.2, 0, 13.6, -39, 12, 0.08), WHITE); add(parts, box(-1.5, 1.5, 17, 17.12, -39.06, -38.94), WHITE, false); add(parts, box(-1.3, 1.3, 18.2, 18.42, -39.3, -39.1), WHITE, false); add(parts, new THREE.SphereGeometry(0.55, 20, 14).translate(5, 14.7, -41), WHITE); add(parts, tube(0.09, 0.7, 5, 13.6, -41, 8), WHITE); // radar mast and satellite dome
  for (const [x, z] of [[-8.68, 0], [8.68, 0]]) for (const [z0] of BAYS) add(parts, box(x - 0.04, x + 0.04, 0.002, 0.008, z0 - 12.2, z0), YELLOW, false); // the painted edge of the walkways
  for (const [x, f, z, turn] of [[-3, 3, -38.5, 180], [3, 3, -38.5, 180], [-6.2, 3, -48, 270], [5, 3, -47, 180], [5.4, 2, -38.4, 180], [-5.6, 2, -42.2, 0], [-5, 1, -47.7, 0], [4.6, 0, -47.4, 180], [-6.9, 0, -39.6, 90], [-4.9, 0, -39.4, 270], [-4, 0, -42.8, 0], [-4, 0, -40.4, 180]]) { // swivel chairs. Turn 0 looks toward the bow
    const put = g => g.rotateY(turn * Math.PI / 180).translate(x, F[f], z); for (let i = 0; i < 5; i++) add(parts, put(box(-0.025, 0.025, 0.05, 0.1, 0, 0.3).rotateY(i * 1.257)), DARK, false);
    add(parts, put(tube(0.035, 0.4, 0, 0.07, 0, 10)), GREY, false); add(parts, put(new THREE.CapsuleGeometry(0.05, 0.4, 4, 10).rotateZ(Math.PI / 2).scale(1, 1, 4.6).translate(0, 0.48, 0)), 0x23282c); add(parts, put(new THREE.CapsuleGeometry(0.045, 0.38, 4, 10).rotateZ(Math.PI / 2).scale(1, 6.4, 1).rotateX(-0.14).translate(0, 0.86, -0.25)), 0x23282c);
  }
  const steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1 }); rough(steel); steel.shadowSide = THREE.DoubleSide;
  for (const [list, mat] of [[parts, steel], [thin, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 })]]) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = m.receiveShadow = true; group.add(m); }

  // ---------- Painted words, and the screens on the bridge ----------
  const sheet = (w, h, draw) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d')); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const words = new THREE.Mesh(new THREE.PlaneGeometry(11, 0.69).translate(0, 10.74, -35.86), new THREE.MeshStandardMaterial({ map: sheet(1024, 64, g => { g.fillStyle = '#a3170f'; g.font = 'bold 54px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SAFETY FIRST      NO SMOKING', 512, 35, 1000); }), transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 })); group.add(words);
  const screens = sheet(768, 192, g => {
    g.fillStyle = '#04110a'; g.fillRect(0, 0, 256, 192); g.strokeStyle = '#1f7a3e'; for (const r of [28, 56, 84]) { g.beginPath(); g.arc(128, 96, r, 0, 7); g.stroke(); } g.beginPath(); g.moveTo(128, 96); g.lineTo(196, 46); g.strokeStyle = '#57e08a'; g.stroke(); g.fillStyle = '#7dffac'; for (const [x, y] of [[90, 60], [170, 130], [150, 40], [66, 120]]) g.fillRect(x, y, 5, 4); g.font = '13px monospace'; g.fillText('RNG 6 NM', 8, 18); g.fillText('SPD 0.0 KT', 8, 184);
    g.fillStyle = '#0d2c44'; g.fillRect(256, 0, 256, 192); g.fillStyle = '#c9b27a'; g.beginPath(); g.moveTo(256, 0); g.lineTo(360, 0); g.lineTo(330, 44); g.lineTo(290, 60); g.lineTo(256, 96); g.fill(); g.strokeStyle = '#6fa6c9'; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(256, 120 + i * 18); g.bezierCurveTo(330, 90 + i * 20, 420, 60 + i * 26, 512, 20 + i * 30); g.stroke(); } g.fillStyle = '#ff5a4a'; g.fillRect(400, 110, 8, 8); g.fillStyle = '#e8f1f5'; g.fillText('AT ANCHOR', 420, 118);
    g.fillStyle = '#0a0d10'; g.fillRect(512, 0, 256, 192); for (let i = 0; i < 8; i++) { g.fillStyle = '#2b3a40'; g.fillRect(536 + i * 27, 30, 14, 110); g.fillStyle = i === 5 ? '#e0532f' : '#3fae6a'; const h = 26 + (i * 37 % 60); g.fillRect(536 + i * 27, 140 - h, 14, h); } g.fillStyle = '#9fb4b8'; g.fillText('MAIN ENGINE  STOP', 536, 168);
  });
  const plates = [[-5.2, 0], [-3.4, 1], [-1.4, 2], [1.4, 0], [3.4, 1], [5.2, 2]].map(([x, k]) => { const g = new THREE.PlaneGeometry(0.62, 0.42).rotateY(Math.PI).rotateX(0.5).translate(x, F[3] + 1.08, -36.95), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setX(i, (k + uv.getX(i)) / 3); return g; });
  group.add(new THREE.Mesh(mergeGeometries(plates), new THREE.MeshStandardMaterial({ color: 0x050505, emissive: 0xffffff, emissiveMap: screens, emissiveIntensity: 0.9, roughness: 0.25 }))); const backs = new THREE.Mesh(mergeGeometries(plates.map(g => { const b = new THREE.BoxGeometry(0.7, 0.5, 0.05).rotateX(0.5); g.computeBoundingBox(); const m = g.boundingBox.getCenter(new THREE.Vector3()); return b.translate(m.x, m.y - 0.015, m.z + 0.028); })), new THREE.MeshStandardMaterial({ color: 0x1b1e20, roughness: 0.5 })); group.add(backs);

  for (const g of hit) { const q = (g.index ? g.toNonIndexed() : g).clone(); for (const k of Object.keys(q.attributes)) if (k !== 'position') q.deleteAttribute(k); solid.push(q); }
  return nets;
}
