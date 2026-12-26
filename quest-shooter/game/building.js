// Builds a real walk-through building out of rooms: walls you can put holes in, floors, ceilings, windows, lamps and door frames
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { load, tex } from './core.js';
import { rough } from './light.js';

const T = 0.08, DOOR = [1.0, 2.09]; // half a wall's thickness, and the size of a doorway
// how each surface looks: [picture, metres per repeat, tint, roughness]
const LOOK = {
  outside: ['plaster', 3.1, [0.8, 0.69, 0.53], 0.95], foot: ['concrete', 2.6, [1.3, 1.2, 1.05], 0.95], greenLow: ['paint', 2.4, [0.2, 0.33, 0.27], 0.5], creamLow: ['paint', 2.4, [0.42, 0.33, 0.22], 0.5], blueLow: ['paint', 2.4, [0.2, 0.28, 0.37], 0.5], skirt: ['paint', 2.6, [0.2, 0.17, 0.14], 0.6], cream: ['paint', 2.4, [0.86, 0.8, 0.66], 0.9], green: ['paint', 2.4, [0.55, 0.66, 0.56], 0.9], blue: ['paint', 2.4, [0.56, 0.64, 0.7], 0.9], bare: ['concrete', 2.2, [1, 0.98, 0.94], 0.95],
  white: ['paint', 2.4, [0.88, 0.88, 0.85], 0.92], planks: ['planks', 2.2, [0.8, 0.76, 0.72], 0.62], tiles: ['floortile', 2.4, [0.92, 0.88, 0.8], 0.4], slab: ['concrete', 3, [0.72, 0.71, 0.69], 0.85], roof: ['concrete', 3, [0.5, 0.49, 0.47], 1], wash: ['walltile', 1.2, [0.92, 0.94, 0.93], 0.3],
};

export async function makeBuilding(B, group, solid) {
  const { rooms, walls, doors, windows, tall, floor } = B, parts = {}, blocks = [];
  const quad = (look, p, n, uv, dark) => { // p = 4 corners, dark = how much light each corner gets
    const o = parts[look] ??= { P: [], N: [], U: [], C: [], I: [] }, k = o.P.length / 3, s = LOOK[look][1];
    for (let i = 0; i < 4; i++) { o.P.push(...p[i]); o.N.push(...n); o.U.push(uv[i][0] / s, uv[i][1] / s); o.C.push(dark[i], dark[i], dark[i]); }
    const a = new THREE.Vector3(...p[1]).sub(new THREE.Vector3(...p[0])), b = new THREE.Vector3(...p[2]).sub(new THREE.Vector3(...p[0]));
    a.cross(b).dot(new THREE.Vector3(...n)) > 0 ? o.I.push(k, k + 1, k + 2, k, k + 2, k + 3) : o.I.push(k, k + 2, k + 1, k, k + 3, k + 2);
  };
  // a flat piece split so that corners get darker, like real rooms
  const face = (look, at, n, u0, u1, v0, v1, [ul, uh, vl, vh], soft) => {
    const cut = (a, b, l, h) => [...new Set([a, ...[l + 0.12, l + 0.55, h - 0.55, h - 0.12].filter(x => x > a + 0.01 && x < b - 0.01), b])].sort((x, y) => x - y);
    const U = cut(u0, u1, ul, uh), W = cut(v0, v1, vl, vh), near = d => 1 - soft * Math.max(0, 1 - d / 0.55) ** 1.6, shade = (u, v) => near(Math.min(u - ul, uh - u)) * near(Math.min(v - vl, vh - v));
    for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < W.length - 1; j++) { const c = [[U[i], W[j]], [U[i + 1], W[j]], [U[i + 1], W[j + 1]], [U[i], W[j + 1]]]; quad(look, c.map(q => at(...q)), n, c, c.map(q => shade(...q))); }
  };
  const roomAt = (x, z) => rooms.find(r => x > r.x[0] && x < r.x[1] && z > r.z[0] && z < r.z[1]);
  const holes = [...doors.map(d => ({ x: d.x, z: d.z, w: DOOR[0], y0: floor, y1: floor + DOOR[1] })), ...windows.map(([x, z, w, y0, y1]) => ({ x, z, w, y0: floor + y0, y1: floor + y1 }))];
  for (const [axis, c, from, to] of walls) { // axis x: the wall runs left to right at depth c
    const X = axis === 'x', mine = holes.filter(h => Math.abs((X ? h.z : h.x) - c) < 0.01 && (X ? h.x : h.z) > from && (X ? h.x : h.z) < to).map(h => ({ ...h, a: (X ? h.x : h.z) - h.w / 2, b: (X ? h.x : h.z) + h.w / 2 }));
    const outer = X ? !roomAt((from + to) / 2, c - 0.5) || !roomAt((from + to) / 2, c + 0.5) : !roomAt(c - 0.5, (from + to) / 2) || !roomAt(c + 0.5, (from + to) / 2), top = outer ? B.roof : tall;
    const cuts = [...new Set([from - T, to + T, ...mine.flatMap(h => [h.a, h.b]), ...rooms.flatMap(r => X ? r.x : r.z).filter(v => v > from && v < to)])].sort((a, b) => a - b), pt = (s, u, v) => X ? [u, v, c + s * T] : [c + s * T, v, u];
    for (let i = 0; i < cuts.length - 1; i++) {
      const u0 = cuts[i], u1 = cuts[i + 1], mid = (u0 + u1) / 2, h = mine.find(k => mid > k.a && mid < k.b), spans = h ? [[0, h.y0], [h.y1, top]].filter(([a, b]) => b - a > 0.06) : [[0, top]];
      for (const [v0, v1] of spans) {
        for (const s of [-1, 1]) { const r = X ? roomAt(mid, c + s * 0.5) : roomAt(c + s * 0.5, mid), n = X ? [0, 0, s] : [s, 0, 0]; if (r) { const low = LOOK[`${r.wall}Low`] ? 1.25 : 0; for (const [look, a, b] of [['skirt', floor, floor + 0.09], [low ? `${r.wall}Low` : r.wall, floor + 0.09, floor + low], [r.wall, floor + Math.max(low, 0.09), tall]]) { const p = Math.max(v0, a), q = Math.min(v1, b); if (q - p > 0.004) face(look, (u, v) => pt(s, u, v), n, u0, u1, p, q, [...(X ? r.x : r.z), floor, tall], 0.34); } } // skirting board, darker washable paint up to the waist, then the wall colour
          else for (const [look, a, b] of [['foot', 0, 0.5], ['outside', 0.5, top - 0.35], ['foot', top - 0.35, top]]) { const p = Math.max(v0, a), q = Math.min(v1, b); if (q - p > 0.004) face(look, (u, v) => pt(s * (look === 'foot' ? 1.35 : 1), u, v), n, u0, u1, p, q, [from - 9, to + 9, 0, 99], 0.35); } }
        blocks.push(new THREE.BoxGeometry(X ? u1 - u0 : T * 2, v1 - v0, X ? T * 2 : u1 - u0).translate(X ? mid : c, (v0 + v1) / 2, X ? c : mid));
      }
      if (h) for (const [n, a, b, d, e] of [[X ? [1, 0, 0] : [0, 0, 1], u0, u0, h.y0, h.y1], [X ? [-1, 0, 0] : [0, 0, -1], u1, u1, h.y0, h.y1], [[0, -1, 0], u0, u1, h.y1, h.y1], [[0, 1, 0], u0, u1, h.y0, h.y0]]) quad(outer ? 'bare' : 'white', [pt(-1, a, d), a === b ? pt(-1, a, e) : pt(-1, b, d), a === b ? pt(1, a, e) : pt(1, b, d), pt(1, a, d)], n, [[0, 0], [1, 0], [1, 0.16], [0, 0.16]], [0.8, 0.8, 0.8, 0.8]); // the inside edges of the opening
    }
    if (outer) quad('roof', [pt(-1, from - T, top), pt(-1, to + T, top), pt(1, to + T, top), pt(1, from - T, top)], [0, 1, 0], [[0, 0], [9, 0], [9, 0.2], [0, 0.2]], [1, 1, 1, 1]);
  }
  for (const r of rooms) { const [x0, x1] = r.x, [z0, z1] = r.z, lim = [x0, x1, z0, z1]; face(r.floor, (u, v) => [u, floor, v], [0, 1, 0], x0, x1, z0, z1, lim, 0.3); face('white', (u, v) => [u, tall, v], [0, -1, 0], x0, x1, z0, z1, lim, 0.3); }
  const [x0, x1, z0, z1] = B.size; quad('roof', [[x0, tall + 0.25, z0], [x1, tall + 0.25, z0], [x1, tall + 0.25, z1], [x0, tall + 0.25, z1]], [0, 1, 0], [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], [1, 1, 1, 1]);
  blocks.push(new THREE.BoxGeometry(x1 - x0, 0.25, z1 - z0).translate((x0 + x1) / 2, tall + 0.125, (z0 + z1) / 2), new THREE.BoxGeometry(x1 - x0, 0.3, z1 - z0).translate((x0 + x1) / 2, floor - 0.15, (z0 + z1) / 2));

  for (const [look, o] of Object.entries(parts)) {
    const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', o.P, 3], ['normal', o.N, 3], ['uv', o.U, 2], ['color', o.C, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); g.setIndex(o.I);
    const [name, , tint, roughness] = LOOK[look], mat = new THREE.MeshStandardMaterial({ map: await tex(name, 1), normalMap: name === 'concrete' ? null : await tex(name === 'paint' ? 'plaster_n' : `${name}_n`), color: new THREE.Color(...tint), roughness, vertexColors: true, shadowSide: THREE.DoubleSide }); if (name === 'concrete') rough(mat); if (mat.normalMap) mat.normalScale.setScalar(/plaster|paint/.test(name) ? 1.2 : 1);
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; group.add(m);
  }
  // steel bars in the windows, and dirty glass long gone
  const bars = windows.flatMap(([x, z, w, y0, y1]) => { const X = walls.some(k => k[0] === 'x' && Math.abs(k[1] - z) < 0.01 && x > k[2] && x < k[3]), n = Math.round(w / 0.24); return [...Array.from({ length: n - 1 }, (_, i) => { const u = (i + 1) * w / n - w / 2; return new THREE.CylinderGeometry(0.009, 0.009, y1 - y0, 6).translate(X ? x + u : x, floor + (y0 + y1) / 2, X ? z : z + u); }), new THREE.BoxGeometry(X ? w : 0.03, 0.02, X ? 0.03 : w).translate(x, floor + (y0 + y1) / 2, z)]; });
  const iron = new THREE.Mesh(mergeGeometries(bars.map(g => g.index ? g.toNonIndexed() : g)), new THREE.MeshStandardMaterial({ color: 0x2f2b27, roughness: 0.7, metalness: 0.6 })); iron.castShadow = iron.receiveShadow = true; group.add(iron);
  // ceiling lamps: some work, some do not
  const lamp = (await load('props/fluor')).scene; for (const on of [1, 0]) { const list = B.lamps.filter(l => !!l[3] === !!on); if (!list.length) continue; lamp.traverse(o => { if (!o.isMesh) return; const mat = o.material.clone(); if (on && /tube|lamp|light|emis|glass/i.test(mat.name)) { mat.emissive = new THREE.Color(1, 1, 0.94); mat.emissiveIntensity = 5; } const i = new THREE.InstancedMesh(o.geometry, mat, list.length), m = new THREE.Matrix4(); list.forEach(([x, z, turn], k) => i.setMatrixAt(k, m.makeRotationY(turn * Math.PI / 180).setPosition(x, tall, z).multiply(new THREE.Matrix4().makeRotationZ(Math.PI)).multiply(o.matrixWorld))); i.computeBoundingSphere(); group.add(i); }); }
  for (const b of blocks) { const g = b.toNonIndexed(); g.deleteAttribute('uv'); g.deleteAttribute('normal'); solid.push(g); }
}

// ---------- The office block for Breach. Walls sit on whole metres so the walking grid lines up with the doorways ----------
const room = (name, x, z, wall, floor) => ({ name, x, z, wall, floor });
export const OFFICE = {
  size: [-14, 14, -20, 0], tall: 2.8, roof: 3.55, floor: 0.04,
  rooms: [
    room('lobby', [-4, 4], [-8, 0], 'cream', 'tiles'), room('office', [-9, -4], [-8, 0], 'blue', 'planks'), room('back office', [-14, -9], [-8, 0], 'cream', 'planks'), room('store', [4, 9], [-8, 0], 'bare', 'slab'), room('workshop', [9, 14], [-8, 0], 'bare', 'slab'),
    room('corridor', [-14, 14], [-11, -8], 'green', 'tiles'),
    room('bunk room', [-14, -7], [-20, -11], 'cream', 'planks'), room('washroom', [-7, -2], [-20, -11], 'wash', 'tiles'), room('hall', [-2, 7], [-20, -11], 'blue', 'planks'), room('armory', [7, 14], [-20, -11], 'bare', 'slab'),
  ],
  walls: [['x', 0, -14, 14], ['x', -20, -14, 14], ['z', -14, -20, 0], ['z', 14, -20, 0], ['x', -8, -14, 14], ['x', -11, -14, 14], ['z', -9, -8, 0], ['z', -4, -8, 0], ['z', 4, -8, 0], ['z', 9, -8, 0], ['z', -7, -20, -11], ['z', -2, -20, -11], ['z', 7, -20, -11]],
  doors: [ // [x, z, wall runs along, kind, opens toward (1 = smaller numbers), hinge]
    [0, 0, 'x', 'doorsteel', 1, 1], [0, -8, 'x', 'doorwhite', 1, -1], [-4, -4, 'z', 'doorwood', 1, 1], [-9, -5, 'z', 'doorwood', 1, -1], [-12, -8, 'x', 'doorwhite', -1, 1], [4, -4, 'z', 'doorwood', -1, 1], [9, -2, 'z', 'doorwhite', -1, 1], [12, -8, 'x', 'doorwood', -1, -1],
    [-11, -11, 'x', 'doorwood', 1, 1], [-7, -15, 'z', 'doorwhite', -1, 1], [-4, -11, 'x', 'doorwhite', 1, -1], [3, -11, 'x', 'doorwood', 1, 1], [7, -17, 'z', 'doorwood', -1, -1], [11, -11, 'x', 'doorsteel', 1, 1], [-14, -9, 'z', 'doorsteel', -1, 1], [14, -10, 'z', 'doorsteel', 1, 1], [4, -20, 'x', 'doorsteel', -1, 1],
  ].map(([x, z, along, kind, open, hinge]) => ({ x, z, along, kind, open, hinge })),
  windows: [[-11.5, 0, 1.4, 1, 2.1], [-6.5, 0, 1.4, 1, 2.1], [6.5, 0, 1.2, 1.5, 2.1], [11.5, 0, 1.2, 1.5, 2.1], [-14, -4, 1.4, 1, 2.1], [14, -5, 1.2, 1.5, 2.1], [-14, -15.5, 1.4, 1, 2.1], [-10.5, -20, 1.4, 1, 2.1], [-4.5, -20, 0.8, 1.6, 2.1], [0.5, -20, 1.6, 1, 2.1], [14, -15.5, 1, 1.6, 2.1]],
  lamps: [[0, -4, 90, 1], [-9.5, -9.5, 90, 1], [0, -9.5, 90, 1], [9.5, -9.5, 90, 0], [-6.5, -4, 0, 1], [-11.5, -4, 0, 0], [6.5, -4, 0, 1], [11.5, -4, 0, 0], [-10.5, -13.5, 90, 1], [-10.5, -17.5, 90, 0], [-4.5, -15.5, 0, 1], [0.5, -15.5, 0, 1], [4.5, -15.5, 0, 1], [10.5, -15.5, 90, 0]],
};
