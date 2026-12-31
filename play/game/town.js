// The Ghost Town: a whole city people left forty years ago. About 1 square mile of streets, with woods and fields around it
import * as THREE from 'three';
import { tex } from './core.js';
import { HALF, NAV, lattice } from './wide.js';

const chance = (i, k) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
const FLOOR = 3, BASE = 0.16; // metres from one floor to the next, and how high the ground floor lies

// ---------- Building shapes. Every wall lies on an even metre, because the walking squares are 2 metres wide ----------
const LOOKS = ['concrete', 'plaster', 'planks', 'clay'], SCALE = { concrete: 4.2, plaster: 3, planks: 2.2, clay: 2.6 };
function shape() {
  const parts = Object.fromEntries(LOOKS.map(l => [l, { P: [], N: [], U: [], C: [], I: [], J: [] }])); let fine = false; // fine: details you only see, so bullets and feet do not have to be checked against them
  const quad = (look, p, n, color, shade = 1) => { // p: 4 corners in order, n: the side it faces
    const o = parts[look], k = o.P.length / 3, s = SCALE[look], a = Math.abs(n[0]) > 0.7 ? 2 : 0, b = Math.abs(n[1]) > 0.7 ? 2 : 1;
    p.forEach((q, i) => { o.P.push(...q); o.N.push(...n); o.U.push(q[a] / s, q[b] / s); const f = typeof shade === 'function' ? shade(q) : shade; o.C.push(color[0] * f, color[1] * f, color[2] * f); });
    const [A, B, D] = p, cx = (B[1] - A[1]) * (D[2] - A[2]) - (B[2] - A[2]) * (D[1] - A[1]), cy = (B[2] - A[2]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[2] - A[2]), cz = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]);
    (fine ? o.J : o.I).push(...cx * n[0] + cy * n[1] + cz * n[2] > 0 ? [k, k + 1, k + 2, k, k + 2, k + 3] : [k, k + 2, k + 1, k, k + 3, k + 2]);
  };
  const box = (look, x0, x1, y0, y1, z0, z1, color, shade = 1, skip = '') => { // skip: sides nobody sees, like 'd' for the bottom
    if (!skip.includes('f')) quad(look, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], color, shade); if (!skip.includes('b')) quad(look, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], color, shade);
    if (!skip.includes('r')) quad(look, [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0], color, shade); if (!skip.includes('l')) quad(look, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], color, shade);
    if (!skip.includes('u')) quad(look, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], color, shade); if (!skip.includes('d')) quad(look, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], color, shade);
  };
  // a wall along x (axis 'x', at depth c) or along z, from u0 to u1, with openings [middle, width, from height, to height]
  // sides: how each side looks, [look, color, shade], first the one that faces plus
  const wall = (axis, c, u0, u1, y0, y1, thick, holes, plus, minus, edge = plus) => {
    const X = axis === 'x', at = (u, y, s) => X ? [u, y, c + s * thick / 2] : [c + s * thick / 2, y, u], n = s => X ? [0, 0, s] : [s, 0, 0];
    const cuts = [...new Set([u0, u1, ...holes.flatMap(([m, w]) => [m - w / 2, m + w / 2])])].sort((a, b) => a - b);
    for (let i = 0; i < cuts.length - 1; i++) {
      const a = cuts[i], b = cuts[i + 1], h = holes.find(([m, w]) => Math.abs((a + b) / 2 - m) < w / 2);
      for (const [lo, hi] of h ? [[y0, y0 + h[2]], [y0 + h[3], y1]] : [[y0, y1]]) if (hi - lo > 0.02) for (const [s, look] of [[1, plus], [-1, minus]]) if (look) quad(look[0], [at(a, lo, s), at(b, lo, s), at(b, hi, s), at(a, hi, s)], n(s), look[1], look[2]);
      if (!h) continue; fine = true; const lo = y0 + h[2], hi = y0 + h[3], r = [edge[0], edge[1], 0.8]; // the inside edges of the opening
      for (const [u, d] of [[a, 1], [b, -1]]) quad(r[0], [at(u, lo, -1), at(u, lo, 1), at(u, hi, 1), at(u, hi, -1)], X ? [d, 0, 0] : [0, 0, d], r[1], r[2]);
      if (h[2] > 0.02) quad(r[0], [at(a, lo, -1), at(b, lo, -1), at(b, lo, 1), at(a, lo, 1)], [0, 1, 0], r[1], r[2]); quad(r[0], [at(a, hi, -1), at(b, hi, -1), at(b, hi, 1), at(a, hi, 1)], [0, -1, 0], r[1], 0.6);
      if (h[4] === 2) fine = false; if (h[4]) { const w = X ? (u, v, y, z) => box('planks', u, v, y, z, c - 0.03, c + 0.03, [1.5, 1.45, 1.35], 1) : (u, v, y, z) => box('planks', c - 0.03, c + 0.03, y, z, u, v, [1.5, 1.45, 1.35], 1); if (h[4] === 2) w(a, b, lo, hi); else { w((a + b) / 2 - 0.03, (a + b) / 2 + 0.03, lo, hi); if (h[4] === 3) w(a, b, lo + (hi - lo) * 0.68, lo + (hi - lo) * 0.68 + 0.05); } } // what is left of the window: 1 a bar, 3 two bars, 2 boarded up
      fine = false;
    }
  };
  const done = far => { // one mesh per look. far: the same building from far away, everything in concrete
    const make = o => { const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(o.P, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(o.N, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(o.U, 2)).setAttribute('color', new THREE.Float32BufferAttribute(o.C, 3)); g.setIndex([...o.I, ...o.J]); g.userData.solid = o.I.length; return g; };
    const list = []; for (const l of LOOKS) if (parts[l].P.length) { const g = make(parts[l]); g.computeBoundingSphere(); list.push([l, g]); }
    if (far) { const F = far.parts; for (const [l, g] of list) { const e = make(F[l]); g.userData.far = e; g.userData.reach = 95; } let r = 0; const c = new THREE.Vector3(); const b = new THREE.Box3(); for (const [, g] of list) { g.computeBoundingBox(); b.union(g.boundingBox); } b.getCenter(c); r = b.getSize(new THREE.Vector3()).length() / 2; for (const [, g] of list) g.boundingSphere = new THREE.Sphere(c.clone(), r); } // all parts change over at the same distance
    return list;
  };
  return { parts, quad, box, wall, done, only(f) { fine = true; f(); fine = false; } };
}
const PANEL = [1.55, 1.5, 1.4], WHITE = [0.86, 0.85, 0.8], DARK = [0.05, 0.055, 0.06], WALLPAPER = [[0.74, 0.7, 0.52], [0.5, 0.62, 0.52], [0.7, 0.55, 0.47], [0.52, 0.6, 0.68], [0.78, 0.76, 0.7]];
const inner = (z0, z1) => q => 0.24 + 0.42 * Math.exp(-Math.min(Math.abs(q[2] - z0), Math.abs(q[2] - z1)) / 2.6); // rooms get their light from the windows at the front and the back

// two flights with a landing in between, in a shaft 4 metres wide and 6 deep. (x, z) is the middle of its open side, y the floor it starts on
function stairs(s, x, z, y) {
  const n = 9, up = FLOOR / 2 / n, run = 3.3 / n, c = [1.1, 1.08, 1], k = 0.5;
  for (const [f, a, b, dir, y0] of [[0, -1.88, -0.08, -1, y], [1, 0.08, 1.88, 1, y + FLOOR / 2]]) {
    const start = f ? z - 4.2 : z - 0.9; for (let i = 0; i < n; i++) { const z0 = start + dir * run * i, z1 = z0 + dir * run, h = y0 + up * (i + 1); s.quad('concrete', [[x + a, h - up, z0], [x + b, h - up, z0], [x + b, h, z0], [x + a, h, z0]], [0, 0, -dir], c, k * 0.8); s.quad('concrete', [[x + a, h, z0], [x + b, h, z0], [x + b, h, z1], [x + a, h, z1]], [0, 1, 0], c, k); }
    const end = start + dir * 3.3, u = x + (f ? a : b); s.quad('concrete', [[x + a, y0 - 0.16, start], [x + b, y0 - 0.16, start], [x + b, y0 + FLOOR / 2 - 0.16, end], [x + a, y0 + FLOOR / 2 - 0.16, end]], [0, -0.91, dir * 0.41], c, k * 0.7);
    s.quad('concrete', [[u, y0 - 0.16, start], [u, y0 + up, start], [u, y0 + FLOOR / 2, end], [u, y0 + FLOOR / 2 - 0.16, end]], [f ? -1 : 1, 0, 0], c, k * 0.8);
  }
  s.box('concrete', x - 1.88, x + 1.88, y + FLOOR / 2 - 0.16, y + FLOOR / 2, z - 5.88, z - 4.2, c, k, 'blr');
}
// a floor or ceiling plate from (x0, z0) to (x1, z1) with a hole [x0, x1, z0, z1] for the stairs
function plate(s, x0, x1, z0, z1, y, hole, top, under, thick = 0.2) {
  const list = hole ? [[x0, x1, z0, hole[2]], [x0, x1, hole[3], z1], [x0, hole[0], hole[2], hole[3]], [hole[1], x1, hole[2], hole[3]]] : [[x0, x1, z0, z1]];
  for (const [a, b, c, d] of list) { if (b - a < 0.02 || d - c < 0.02) continue; if (top) s.quad(top[0], [[a, y, c], [b, y, c], [b, y, d], [a, y, d]], [0, 1, 0], top[1], top[2]); if (under) s.quad(under[0], [[a, y - thick, c], [b, y - thick, c], [b, y - thick, d], [a, y - thick, d]], [0, -1, 0], under[1], under[2]); }
  if (hole) { const [a, b, c, d] = hole; for (const [p, q, n] of [[[a, d], [b, d], [0, 0, -1]], [[a, c], [b, c], [0, 0, 1]], [[a, c], [a, d], [1, 0, 0]], [[b, c], [b, d], [-1, 0, 0]]]) s.quad('concrete', [[p[0], y - thick, p[1]], [q[0], y - thick, q[1]], [q[0], y, q[1]], [p[0], y, p[1]]], n, PANEL, 0.4); }
}
const left = (i, k) => { const c = chance(i, k); return c < 0.34 ? 1 : c < 0.56 ? 3 : c < 0.66 ? 2 : 0; }; // what is left of a window
const dirt = (y0, y1, k) => q => (0.9 + 0.2 * chance(k, 3)) * (0.72 + 0.28 * Math.min(1, (q[1] - y0) / 1.2)) * (q[1] > y1 - 0.5 ? 0.9 : 1);

// a piece of an apartment building: 16 metres wide, 12 deep, one staircase, two homes on every floor and a door to the roof
function flats(floors, seed) {
  const s = shape(), f = shape(), top = BASE + floors * FLOOR, light = inner(-6, 6), hall = [0.42, 0.56, 0.5], hole = [-1.88, 1.88, -5.88, -0.9]; let k = seed * 100;
  for (let i = 0; i < floors; i++) {
    const y = BASE + i * FLOOR, y1 = y + FLOOR, out = () => ['concrete', PANEL, dirt(i ? y - 9 : 0, top, k++)], home = j => ['plaster', WALLPAPER[Math.floor(chance(seed * 31 + i * 7 + j, 2) * 5)], light], stair = ['plaster', hall, light];
    for (const w of [-1, 1]) { // the two homes, left and right of the stairs
      const a = w < 0 ? -8 : 2, b = w < 0 ? -2 : 8, [p, q] = [home(w + 1), home(w + 5)];
      s.wall('x', 6, a, b, y - (i ? 0 : BASE), y1, 0.26, i ? [[w * 3.6, 1.5, 0.85, 2.3, left(k, 1)], [w * 6, 0.9, 0.04, 2.2, 0]] : [[w * 3.6, 1.5, 1.01, 2.46, left(k, 1)], [w * 6.2, 1.5, 1.01, 2.46, left(k, 2)]], out(), q);
      s.wall('x', -6, a, b, y - (i ? 0 : BASE), y1, 0.26, [[w * 5, 1.9, i ? 0.85 : 1.01, i ? 2.3 : 2.46, left(k, 4)]], p, out(), ['concrete', PANEL]);
      s.wall('z', w * 8, -6.13, 6.13, y - (i ? 0 : BASE), y1, 0.26, [], w > 0 ? out() : p, w > 0 ? p : out());
      s.wall('z', w * 2, -6, 6, y, y1 - 0.2, 0.16, [[2, 1.2, 0, 2.15]], w > 0 ? q : stair, w > 0 ? stair : q, ['plaster', WHITE]);
      s.wall('x', 0, a, b, y, y1 - 0.2, 0.14, [[w * 4, 1.2, 0, 2.15]], q, p, ['plaster', WHITE]);
      if (i) { // a balcony
        const x0 = w * 4.8 - 2.1, x1 = w * 4.8 + 2.1; s.box('concrete', x0, x1, y - 0.16, y, 6.1, 7.3, PANEL, 0.75, 'b'); for (const [S, F] of [[s, 0], [f, 1]]) { S.box('concrete', x0, x1, y, y + 0.98, 7.22, 7.3, PANEL, 0.98 + 0.14 * chance(k, 6), F ? 'bu' : ''); S.box('concrete', x0, x0 + 0.08, y, y + 0.98, 6.1, 7.22, PANEL, 0.85, F ? 'rbf' : 'bf'); S.box('concrete', x1 - 0.08, x1, y, y + 0.98, 6.1, 7.22, PANEL, 0.85, F ? 'lbf' : 'bf'); }
        if (chance(k, 9) < 0.22) s.box('planks', x0 + 0.1, x1 - 0.1, y + 0.98, y + 2.7, 7.23, 7.28, [1.5, 1.6, 1.7], 0.9); // closed in with old boards
        f.quad('concrete', [[x0, y - 0.16, 7.3], [x1, y - 0.16, 7.3], [x1, y - 0.16, 6], [x0, y - 0.16, 6]], [0, -1, 0], PANEL, 0.5);
      }
      for (const [m, W, lo, hi, z] of i ? [[w * 3.6, 1.5, 0.85, 2.3, 6], [w * 6, 0.9, 0.04, 2.2, 6], [w * 5, 1.9, 0.85, 2.3, -6]] : [[w * 3.6, 1.5, 0.85, 2.3, 6], [w * 6.2, 1.5, 0.85, 2.3, 6], [w * 5, 1.9, 0.85, 2.3, -6]]) { const Z = z + Math.sign(z) * 0.16; f.quad('concrete', [[m - W / 2, y + lo, Z], [m + W / 2, y + lo, Z], [m + W / 2, y + hi, Z], [m - W / 2, y + hi, Z]], [0, 0, Math.sign(z)], DARK, 0.6 + chance(k, m) * 1.6); }
    }
    s.wall('x', 6, -2, 2, y - (i ? 0 : BASE), y1, 0.26, i ? [[0, 1.3, 0.9, 2.2, left(k, 7)]] : [[0, 1.4, BASE, 2.4]], out(), stair); s.wall('x', -6, -2, 2, y - (i ? 0 : BASE), y1, 0.26, [[0, 1.4, 1.9 + (i ? 0 : BASE), 2.85 + (i ? 0 : BASE), 1]], stair, out(), ['concrete', PANEL]);
    f.quad('concrete', [[-0.7, y + (i ? 0.9 : 0), 6.16], [0.7, y + (i ? 0.9 : 0), 6.16], [0.7, y + 2.2, 6.16], [-0.7, y + 2.2, 6.16]], [0, 0, 1], DARK); f.quad('concrete', [[-0.7, y + 1.9, -6.16], [0.7, y + 1.9, -6.16], [0.7, y + 2.85, -6.16], [-0.7, y + 2.85, -6.16]], [0, 0, -1], DARK);
    for (const [a, b] of [[-8, -2], [2, 8]]) plate(s, a, b, -6, 6, y, null, ['planks', [0.9, 0.9, 0.9], light], i ? ['plaster', WHITE, q => light(q) * 0.75] : null); plate(s, -2, 2, -6, 6, y, i ? hole : null, ['concrete', [1.2, 1.2, 1.15], light], i ? ['plaster', WHITE, light] : null);
    stairs(s, 0, 0, y);
  }
  // the roof, with a little house over the stairs
  plate(s, -8, 8, -6, 6, top, hole, ['concrete', [0.62, 0.62, 0.62], 1], ['plaster', WHITE, light]);
  for (const S of [s, f]) for (const [x0, x1, z0, z1] of [[-8, 8, 5.85, 6.13], [-8, 8, -6.13, -5.85]]) S.box('concrete', x0, x1, top, top + 0.55, z0, z1, PANEL, 0.95, 'dlr');
  s.wall('z', -2, -5.9, 0.08, top, top + 2.5, 0.16, [], ['plaster', WHITE, 0.4], ['concrete', PANEL, 0.95]); s.wall('z', 2, -5.9, 0.08, top, top + 2.5, 0.16, [], ['concrete', PANEL, 0.95], ['plaster', WHITE, 0.4]); s.wall('x', -5.9, -2, 2, top, top + 2.5, 0.16, [], ['plaster', WHITE, 0.4], ['concrete', PANEL, 0.95]); s.wall('x', 0, -2, 2, top, top + 2.5, 0.16, [[1, 1.3, 0, 2.05]], ['concrete', PANEL, 0.95], ['plaster', WHITE, 0.4]);
  s.box('concrete', -2.2, 2.2, top + 2.5, top + 2.66, -6.05, 0.4, PANEL, 0.8); f.box('concrete', -2.08, 2.08, top, top + 2.6, -5.98, 0.08, PANEL, 0.92, 'd');
  s.box('concrete', -2.2, 2.2, 2.62, 2.78, 6.1, 7.7, PANEL, 0.8, 'b'); s.box('concrete', -1.4, 1.4, 0, BASE, 6.1, 7.3, PANEL, 0.8, 'bd'); f.box('concrete', -2.2, 2.2, 2.62, 2.78, 6.1, 7.7, PANEL, 0.8, 'b'); // the entrance
  s.only(() => { const S = s; for (let i = 1; i <= floors; i++) for (const [z, n] of [[6.14, 1], [-6.14, -1]]) S.quad('concrete', [[-8, BASE + i * FLOOR - 0.05, z], [8, BASE + i * FLOOR - 0.05, z], [8, BASE + i * FLOOR, z], [-8, BASE + i * FLOOR, z]], [0, 0, n], DARK, 5); for (const x of [-8, -2, 2, 8]) for (const [z, n] of [[6.14, 1], [-6.14, -1]]) S.quad('concrete', [[Math.max(-8, x - 0.03), 0, z], [Math.min(8, x + 0.03), 0, z], [Math.min(8, x + 0.03), top, z], [Math.max(-8, x - 0.03), top, z]], [0, 0, n], DARK, 5); }); // the joints between the concrete panels
  f.box('concrete', -8.13, 8.13, 0, top, -6.13, 6.13, PANEL, 0.98, 'd'); return s.done(f);
}
// a school or hospital: 48 metres long, 16 deep, a corridor in the middle and rooms on both sides
function hall(floors, seed) {
  const s = shape(), f = shape(), top = BASE + floors * FLOOR, light = inner(-8, 8), hole = [-23.88, -20.12, -7.88, -2.9], tiles = [0.5, 0.64, 0.66]; let k = seed * 100;
  for (let i = 0; i < floors; i++) {
    const y = BASE + i * FLOOR, y1 = y + FLOOR, d = i ? 0 : BASE, out = () => ['concrete', [1.75, 1.66, 1.45], dirt(i ? y - 9 : 0, top, k++)], room = j => ['plaster', WALLPAPER[Math.floor(chance(seed * 17 + i * 11 + j, 5) * 5)], light], pass = ['plaster', tiles, q => 0.3];
    for (const z of [-8, 8]) for (let c = 0; c < 6; c++) {
      const a = -24 + c * 8, b = a + 8, r = room(c + z), o = out(), door = z > 0 && !i && c === 3, holes = door ? [[a + 4, 2.4, BASE, 2.6]] : c === 0 && z < 0 ? [[a + 6, 2, 0.8 + d, 2.4 + d, left(k, 1)]] : [[a + 2.2, 2.6, 0.8 + d, 2.4 + d, left(k, 1)], [a + 5.8, 2.6, 0.8 + d, 2.4 + d, left(k, 2)]];
      s.wall('x', z, a, b, y - d, y1, 0.3, holes, z > 0 ? o : r, z > 0 ? r : o, ['concrete', PANEL]); for (const [m, w, lo, hi] of holes) { const Z = z * 1.023; f.quad('concrete', [[m - w / 2, y - d + lo, Z], [m + w / 2, y - d + lo, Z], [m + w / 2, y - d + hi, Z], [m - w / 2, y - d + hi, Z]], [0, 0, Math.sign(z)], DARK, 0.6 + chance(k, m) * 1.6); }
      const w = Math.sign(z) * 2; s.wall('x', w, a, b, y, y1 - 0.2, 0.16, c === 0 && z < 0 ? [[-22, 2.4, 0, 2.3]] : [[a + 4, 1.3, 0, 2.15]], z > 0 ? r : pass, z > 0 ? pass : r, ['plaster', WHITE]);
      if (c) s.wall('z', a, Math.min(w, z), Math.max(w, z), y, y1 - 0.2, 0.16, [], r, room(c - 1 + z));
    }
    s.wall('z', -20, -8, -2, y, y1 - 0.2, 0.16, [], room(-8), pass); // the stairs
    for (const x of [-24, 24]) s.wall('z', x, -8.15, 8.15, y - d, y1, 0.3, [[0, 1.6, 0.8 + d, 2.4 + d, 1]], x > 0 ? out() : pass, x > 0 ? pass : out(), ['concrete', PANEL]);
    plate(s, -24, 24, -8, 8, y, i ? hole : null, ['planks', [0.7, 0.75, 0.7], light], i ? ['plaster', WHITE, q => light(q) * 0.75] : null); stairs(s, -22, -2, y);
  }
  plate(s, -24, 24, -8, 8, top, hole, ['concrete', [0.62, 0.62, 0.62], 1], ['plaster', WHITE, light]);
  for (const S of [s, f]) for (const b of [[-24, 24, 7.87, 8.15], [-24, 24, -8.15, -7.87], [-24.15, -23.87, -8.15, 8.15], [23.87, 24.15, -8.15, 8.15]]) S.box('concrete', b[0], b[1], top, top + 0.8, b[2], b[3], PANEL, 1, 'd');
  s.wall('z', -20, -7.9, -1.92, top, top + 2.5, 0.16, [], ['concrete', PANEL, 0.95], ['plaster', WHITE, 0.4]); s.wall('z', -23.8, -7.9, -1.92, top, top + 2.5, 0.16, [], ['plaster', WHITE, 0.4], ['concrete', PANEL, 0.95]); s.wall('x', -7.8, -24, -20, top, top + 2.5, 0.16, [], ['plaster', WHITE, 0.4], ['concrete', PANEL, 0.95]); s.wall('x', -2, -24, -20, top, top + 2.5, 0.16, [[-21, 1.3, 0, 2.05]], ['concrete', PANEL, 0.95], ['plaster', WHITE, 0.4]); for (const S of [s, f]) S.box('concrete', -24, -19.8, top + 2.5, top + 2.66, -8, -1.6, PANEL, 0.8);
  f.box('concrete', -23.9, -19.92, top, top + 2.5, -7.9, -1.92, PANEL, 0.95, 'd'); for (const S of [s, f]) { S.box('concrete', 0.6, 7.4, 2.9, 3.1, 8.1, 11, PANEL, 0.85, 'b'); for (const x of [1, 7]) S.box('concrete', x - 0.15, x + 0.15, 0, 2.9, 10.5, 10.8, PANEL, 0.9, 'ud'); } s.box('concrete', 0.6, 7.4, 0, BASE, 8.1, 11, PANEL, 0.8, 'bd');
  f.box('concrete', -24.15, 24.15, 0, top, -8.15, 8.15, [1.75, 1.66, 1.45], 0.95, 'd'); return s.done(f);
}
// a shop with big front windows
function shop(seed) {
  const s = shape(), f = shape(), H = 4.2, light = inner(-9, 6), o = () => ['concrete', PANEL, dirt(0, H, seed + k++)], r = ['plaster', WALLPAPER[seed % 5], light]; let k = 0;
  const front = [[0, 2.2, BASE, 2.7], ...[-8, -4, 4, 8].map(x => [x, 3.3, 0.6, 3.1, x % 8 ? 1 : 0])]; s.wall('x', 6, -12, 12, 0, H, 0.26, front, o(), r); s.wall('x', -6, -12, 12, 0, H, 0.26, [[-6, 1.3, BASE, 2.3], [6, 1.4, 2, 2.9, 1]], ['plaster', WHITE, light], o(), ['concrete', PANEL]);
  for (const x of [-12, 12]) s.wall('z', x, -6.13, 6.13, 0, H, 0.26, [], x > 0 ? o() : r, x > 0 ? r : o()); s.wall('x', -2, -12, 12, BASE, H - 0.3, 0.16, [[4, 1.3, 0, 2.15], [-6, 1.3, 0, 2.15]], r, ['plaster', WHITE, light]); s.wall('z', 0, -6, -2, BASE, H - 0.3, 0.16, [], ['plaster', WHITE, light], ['plaster', WHITE, light]);
  plate(s, -12, 12, -6, 6, BASE, null, ['concrete', [1.1, 1.05, 0.95], light], null); plate(s, -12, 12, -6, 6, H, null, ['concrete', [0.62, 0.62, 0.62], 1], ['plaster', WHITE, light], 0.3);
  for (const S of [s, f]) { S.box('concrete', -12.13, 12.13, H, H + 0.5, 5.87, 6.13, PANEL, 1, 'd'); S.box('concrete', -12.13, 12.13, H, H + 0.3, -6.13, -5.87, PANEL, 1, 'd'); S.box('concrete', -12.4, 12.4, 3.25, 3.45, 6.1, 8.1, PANEL, 0.9, 'b'); S.box('plaster', -7, 7, 3.45, 4.5, 6.2, 6.4, [0.5 + (seed % 3) * 0.12, 0.2 + (seed % 2) * 0.2, 0.16 + (seed % 4) * 0.08], 1, 'b'); }
  for (const [m, w, lo, hi] of front) f.quad('concrete', [[m - w / 2, lo, 6.17], [m + w / 2, lo, 6.17], [m + w / 2, hi, 6.17], [m - w / 2, hi, 6.17]], [0, 0, 1], DARK); f.box('concrete', -12.13, 12.13, 0, H, -6.13, 6.13, PANEL, 0.95, 'd'); return s.done(f);
}
// a small wooden or brick house with two rooms and a porch
function home(seed) {
  const s = shape(), f = shape(), H = 2.9, W = [[1.9, 2.1, 2.2], [2.6, 2.3, 1.5], [1.7, 2.2, 1.7], [0.85, 0.8, 0.74]][seed % 4], look = seed % 4 === 3 ? 'plaster' : 'planks', light = inner(-4, 4); let k = seed * 50; const o = () => [look, W, dirt(-0.4, H, k++)], r = j => ['plaster', WALLPAPER[(seed + j) % 5], light];
  const holes = { f: [[-2, 1.2, BASE, 2.3], [-4.3, 1.3, 1, 2.2, left(k, 1)], [2, 1.3, 1, 2.2, left(k, 2)], [4.4, 1.3, 1, 2.2, left(k, 3)]], b: [[-3.4, 1.3, 1, 2.2, left(k, 4)], [2, 1.2, BASE, 2.3], [4.4, 1.3, 1, 2.2, left(k, 5)]] };
  for (const [a, b, j] of [[-6, 0, 0], [0, 6, 1]]) { const mine = l => l.filter(h => h[0] > a && h[0] < b); s.wall('x', 4, a, b, 0, H, 0.22, mine(holes.f), o(), r(j)); s.wall('x', -4, a, b, 0, H, 0.22, mine(holes.b), r(j), o(), [look, W]); s.wall('z', j ? 6 : -6, -4.11, 4.11, 0, H, 0.22, [[0, 1.3, 1, 2.2, left(k, 6 + j)]], j ? o() : r(0), j ? r(1) : o(), [look, W]); }
  s.wall('z', 0, -4, 4, BASE, H - 0.1, 0.14, [[0, 1.2, 0, 2.1]], r(1), r(0), ['plaster', WHITE]); plate(s, -6, 6, -4, 4, BASE, null, ['planks', [0.9, 0.9, 0.9], light], null); plate(s, -6, 6, -4, 4, H, null, null, ['plaster', WHITE, light], 0.1);
  const top = H + 2.3, dn = 0.32; for (const S of [s, f]) {
    for (const z of [1, -1]) { S.quad('clay', [[-6.5, H - dn, z * 4.6], [6.5, H - dn, z * 4.6], [6.5, top, 0], [-6.5, top, 0]], [0, 0.87, z * 0.5], [0.8, 0.78, 0.75], 0.85 + 0.2 * chance(seed, z)); if (S === s) S.quad('planks', [[-6.5, H - dn - 0.05, z * 4.6], [6.5, H - dn - 0.05, z * 4.6], [6.5, top - 0.05, 0], [-6.5, top - 0.05, 0]], [0, -0.87, -z * 0.5], [1, 1, 1], 0.4); }
    for (const x of [-6.05, 6.05]) S.quad(look, [[x, H - 0.05, 4.1], [x, H - 0.05, -4.1], [x, top - 0.02, 0], [x, top - 0.02, 0]], [Math.sign(x), 0, 0], W, 0.9); S.box('clay', 2.6, 3.2, H + 0.6, top + 0.7, -1.4, -0.8, [0.7, 0.7, 0.7], 0.8, 'd');
  }
  s.box('planks', -3.6, -0.4, 0, BASE, 4.1, 6.2, [1.3, 1.3, 1.3], 0.8, 'bd'); for (const x of [-3.5, -0.5]) s.box('planks', x - 0.06, x + 0.06, BASE, 2.5, 6, 6.12, W, 0.9, 'ud'); for (const S of [s, f]) S.quad('clay', [[-3.9, 2.45, 6.5], [-0.1, 2.45, 6.5], [-0.1, 3, 4.1], [-3.9, 3, 4.1]], [0, 0.97, 0.23], [0.8, 0.78, 0.75], 0.9); s.quad('planks', [[-3.9, 2.41, 6.5], [-0.1, 2.41, 6.5], [-0.1, 2.96, 4.1], [-3.9, 2.96, 4.1]], [0, -0.97, -0.23], [1, 1, 1], 0.4);
  f.box(look, -6.11, 6.11, 0, H, -4.11, 4.11, W, 0.92, 'du'); for (const [l, z] of [[holes.f, 4.14], [holes.b, -4.14]]) for (const [m, w, lo, hi] of l) f.quad(look, [[m - w / 2, lo, z], [m + w / 2, lo, z], [m + w / 2, hi, z], [m - w / 2, hi, z]], [0, 0, Math.sign(z)], DARK); return s.done(f);
}
// a round thing standing up: chimney, tank, leg
function tube(s, look, x, z, y0, y1, r0, r1, n, color, cap) { const at = (i, r, y) => [x + Math.cos(i / n * 6.2832) * r, y, z + Math.sin(i / n * 6.2832) * r]; for (let i = 0; i < n; i++) { const m = (i + 0.5) / n * 6.2832; s.quad(look, [at(i, r0, y0), at(i + 1, r0, y0), at(i + 1, r1, y1), at(i, r1, y1)], [Math.cos(m), 0, Math.sin(m)], color); if (cap) s.quad(look, [[x, y1 + cap, z], at(i, r1, y1), at(i + 1, r1, y1), [x, y1 + cap, z]], [0, 1, 0], color, 0.9); } }
function bar(s, a, b, w, color) { // a beam from a to b
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A).normalize(), u = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize(), v = new THREE.Vector3().crossVectors(d, u), c = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => u.clone().multiplyScalar(i * w).addScaledVector(v, j * w));
  for (let i = 0; i < 4; i++) { const p = c[i], q = c[(i + 1) % 4], n = p.clone().add(q).normalize(); s.quad('plaster', [A.clone().add(p), A.clone().add(q), B.clone().add(q), B.clone().add(p)].map(e => e.toArray()), n.toArray(), color); }
}
function wheel() { // the Ferris wheel in the park: 28 metres high, yellow cabins, it never opened again
  const s = shape(), R = 12, cy = 15.5, steel = [0.5, 0.5, 0.48], yellow = [0.95, 0.62, 0.08], N = 16;
  for (const z of [-1.3, 1.3]) { for (let i = 0; i < N; i++) { const a = i / N * 6.2832, b = (i + 1) / N * 6.2832, p = [Math.cos(a) * R, cy + Math.sin(a) * R, z]; bar(s, p, [Math.cos(b) * R, cy + Math.sin(b) * R, z], 0.09, steel); bar(s, [0, cy, z], p, 0.05, steel); } for (const x of [-7, 7]) bar(s, [x, 0, z * 3], [0, cy, z * 1.3], 0.2, steel); }
  bar(s, [0, cy, -2], [0, cy, 2], 0.35, steel); for (let i = 0; i < N; i++) { const a = i / N * 6.2832, x = Math.cos(a) * R, y = cy + Math.sin(a) * R; bar(s, [x, y, -1.3], [x, y, 1.3], 0.05, steel); s.box('plaster', x - 0.85, x + 0.85, y - 2, y - 1.15, -0.85, 0.85, yellow, 0.9); s.box('plaster', x - 1, x + 1, y - 0.25, y - 0.15, -1, 1, yellow, 0.95); for (const [u, v] of [[-0.8, -0.8], [0.8, 0.8]]) bar(s, [x + u, y - 1.15, v], [x + u, y - 0.2, v], 0.03, steel); }
  s.box('concrete', -9, 9, 0, 0.3, -5, 5, PANEL, 0.8, 'd'); return s.done();
}
function tank() { const s = shape(), rust = [0.62, 0.42, 0.3]; for (const [x, z] of [[-3.4, -3.4], [3.4, -3.4], [3.4, 3.4], [-3.4, 3.4]]) bar(s, [x * 1.35, 0, z * 1.35], [x, 22, z], 0.18, rust); for (const y of [7, 14]) for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) { const r = 4.6 - y * 0.055; bar(s, [a[0] * r, y, a[1] * r], [b[0] * r, y, b[1] * r], 0.09, rust); } tube(s, 'plaster', 0, 0, 22, 29, 5.2, 5.2, 18, [0.62, 0.6, 0.55], 1.8); s.quad('plaster', [[-5, 22, -5], [5, 22, -5], [5, 22, 5], [-5, 22, 5]], [0, -1, 0], rust, 0.6); return s.done(); }
function stack_() { const s = shape(); for (let i = 0; i < 8; i++) tube(s, i > 5 ? 'plaster' : 'concrete', 0, 0, i * 7.5, i * 7.5 + 7.5, 3.4 - i * 0.2, 3.2 - i * 0.2, 18, i > 5 && i % 2 ? [0.6, 0.16, 0.1] : [1.5, 1.45, 1.35]); return s.done(); }

const MAKE = { town_five: () => flats(5, 1), town_fivb: () => flats(5, 2), town_nine: () => flats(9, 3), town_hall: () => hall(3, 1), town_shop: () => shop(1), town_shob: () => shop(4), town_home: () => home(0), town_homb: () => home(1), town_homc: () => home(2), town_homd: () => home(3), town_wheel: wheel, town_tank: tank, town_stack: stack_ };
let paint = null;
export async function town(name) { // made once per visit to the map, in the same form as a downloaded model
  paint ??= Object.fromEntries(await Promise.all(LOOKS.map(async l => [l, new THREE.MeshStandardMaterial({ name: `town ${l}`, map: await tex(l, 1), normalMap: ['plaster', 'planks', 'clay'].includes(l) ? await tex(`${l}_n`) : null, vertexColors: true, roughness: 0.93 })])));
  const scene = new THREE.Group(); for (const [l, g] of MAKE[name]()) scene.add(new THREE.Mesh(g, paint[l])); scene.updateMatrixWorld(true); return { scene };
}

// ---------- The plan of the town ----------
const XS = [-760, -560, -380, -200, -20, 160, 340, 540, 760], ZS = [-720, -520, -330, -150, 30, 210, 390, 560, 720], WIDE = 9, WALK = 2.6; // where the streets run, how wide they are, and the pavement beside them
const MAIN = { x: -20, z: 30 };
const PLAN = [ // one letter per block: h homes, a apartments, t tall apartments, s shops, p park, c school, m hospital, f factory, w woods, d depot
  'whhhhhhw',
  'hhhacahh',
  'haaststh',
  'hatspasf',
  'hhastaff',
  'hcaamahd',
  'hhhaahhh',
  'whhhhhww'];
export const TOWN_PLACES = [['Ferris wheel', 70, -60, 34], ['Main crossing', -20, 30, 26], ['North flats', 70, -430, 40], ['School', 250, -430, 30], ['Factory', 650, -60, 40], ['Hospital', 70, 300, 30], ['West flats', -290, -60, 40], ['Old school', -470, 300, 32], ['South flats', -110, 470, 40], ['Depot', 650, 300, 36], ['Water tower', -700, -640, 24], ['East road', 960, 30, 24], ['North road', -20, -930, 24], ['South road', -20, 930, 24], ['Cottages', -660, 120, 36], ['Garden homes', 440, 640, 36]]; // name, x, z, how wide

export const TOWN = ({ hills, noise, smooth, lerp, stack }) => {
  const LEVEL = 12, height = lattice((x, z) => { const r = Math.max(Math.abs(x) - 800, Math.abs(z) - 760), road = Math.min(Math.abs(x - MAIN.x), Math.abs(z - MAIN.z)), rise = hills(x * 0.0042 + 3, z * 0.0042 + 9) * 46 + smooth(Math.hypot(x, z), 1300, 2700) * hills(x * 0.0019 + 6, z * 0.0019) * 380; return LEVEL + smooth(r, 0, 330) * rise * (r < 480 ? lerp(0.12, 1, smooth(road, 14, 120)) : 1); });
  const props = [], S = 2, n = HALF * 2 / S, foot = new Uint8Array(n * n); // foot: 1 under a building, 2 right next to one
  const even = v => Math.round(v / 2) * 2, mark = (x, z, w, d) => { for (let j = Math.floor((z - d - 4 + HALF) / S); j <= (z + d + 4 + HALF) / S; j++) for (let i = Math.floor((x - w - 4 + HALF) / S); i <= (x + w + 4 + HALF) / S; i++) { const X = i * S - HALF + 1, Z = j * S - HALF + 1, k = j * n + i; if (Math.abs(X - x) < w + 0.6 && Math.abs(Z - z) < d + 0.6) foot[k] = 1; else if (!foot[k]) foot[k] = 2; } };
  const SIZE = { town_five: [8, 6], town_fivb: [8, 6], town_nine: [8, 6], town_hall: [24, 8], town_shop: [12, 6], town_shob: [12, 6], town_home: [6, 4], town_homb: [6, 4], town_homc: [6, 4], town_homd: [6, 4], town_wheel: [9, 5], town_tank: [5, 5], town_stack: [3.5, 3.5], hangar: [9, 13] };
  const put = (name, x, z, turn = 0) => { x = even(x); z = even(z); const [w, d] = SIZE[name]; turn % 180 ? mark(x, z, d, w) : mark(x, z, w, d); props.push([name, x, z, turn]); return [x, z]; };
  const things = (x, z, turn, list) => { const a = turn * Math.PI / 180; for (const [p, u, v, t = 0, y = BASE, size = 1] of list) props.push([p, x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a), turn + t, size, y]); };
  const STUFF = [['couch', 5.4, 4.9, 180], ['cabinet', 7.4, 2, 180], ['mattress', 6.6, -4.4, 90], ['fridge', 2.7, -5.4, 0], ['dtable', -5.2, 3.2, 20], ['bookcase', -7.5, -3, 90], ['mattress', -4, -4.6, 0], ['trash', -3, 5, 50], ['cabinet', -7.4, 4, 0], ['woodbox', 3, 1, 15], ['couch', -5, 5, 180]];
  const roofs = [], flat = (name, x, z, turn, seed) => { const at = put(name, x, z, turn), floors = name === 'town_nine' ? 9 : 5, a = turn * Math.PI / 180, e = chance(seed, 30) < 0.5 ? 5 : -5; roofs.push([at[0] + 4 * Math.cos(a) + e * Math.sin(a), at[1] - 4 * Math.sin(a) + e * Math.cos(a)]); for (let i = 0; i < 4; i++) { const [p, u, v, t] = STUFF[Math.floor(chance(seed, i) * STUFF.length)]; things(...at, turn, [[p, u, v, t, BASE + FLOOR * (i ? Math.floor(chance(seed, i + 9) * floors) : 0)]]); } };
  let seed = 1; const cars = ['wreck1', 'wreck2', 'wreck1', 'truck', 'pickup'], car = (x, z, turn) => props.push([cars[Math.floor(chance(seed++, 1) * 5)], x, z, turn]);
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    const x0 = XS[i] + 8, x1 = XS[i + 1] - 8, z0 = ZS[j] + 8, z1 = ZS[j + 1] - 8, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, kind = PLAN[j][i], id = j * 8 + i;
    if (kind === 'h') for (const [z, turn] of [[z0 + 16, 180], [z1 - 16, 0]]) { const m = Math.floor((x1 - x0 - 10) / 27); for (let k = 0; k < m; k++) { if (chance(id * 40 + k, turn + 1) < 0.14) continue; const [x, y] = put(['town_home', 'town_homb', 'town_homc', 'town_homd'][Math.floor(chance(id * 40 + k, turn + 2) * 4)], x0 + 19 + k * 27, z + (chance(k, id) - 0.5) * 8, turn); if (chance(id * 40 + k, 7) < 0.4) things(x, y, turn, [STUFF[Math.floor(chance(id + k, 8) * 3)].map((v, q) => q === 1 ? 3.6 : q === 2 ? -1.6 : v)]); if (chance(id * 40 + k, 9) < 0.3) props.push(['shack', x + 9, cz + (turn ? -12 : 12), turn]); if (chance(id * 40 + k, 4) < 0.3) car(x + 10.5, z + (turn ? -6 : 6), 4); if (chance(id * 40 + k, 5) < 0.5) props.push(['fence', x - 9, z + (turn ? -11 : 11), 0]); } }
    if (kind === 'a' || kind === 't') { const low = id % 2 ? 'town_five' : 'town_fivb', w = Math.floor((x1 - x0 - 34) / 16), h = Math.floor((z1 - z0 - 62) / 16);
      for (let k = 0; k < w; k++) { flat(kind === 't' ? 'town_nine' : low, cx + (k - (w - 1) / 2) * 16, z0 + 14, 0, id * 90 + k); if (kind === 'a' || k < 3) flat(low, cx + (k - (w - 1) / 2) * 16, z1 - 14, 180, id * 90 + k + 20); }
      for (let k = 0; k < h; k++) if (id % 3) flat(low, x0 + 14, cz + (k - (h - 1) / 2) * 16, 90, id * 90 + k + 40); else flat(low, x1 - 14, cz + (k - (h - 1) / 2) * 16, 270, id * 90 + k + 60);
      props.push(['dumpster', cx + 20, z1 - 26, 10], ['trash', cx + 23, z1 - 26, 60], ...stack(cx - 14, cz + 6, 30), ...stack(cx + 24, cz - 12, 70), ['container', cx + 2, cz + 14, 40]); car(cx - 26, z0 + 27, 88); car(cx + 8, z1 - 28, 95); }
    if (kind === 's') { for (const [x, z, turn] of [[cx - 40, z0 + 14, 180], [cx - 10, z0 + 14, 180], [cx + 34, z0 + 14, 180], [cx - 34, z1 - 14, 0], [cx + 10, z1 - 14, 0], [cx + 42, z1 - 14, 0]]) { const at = put(chance(x, z) < 0.5 ? 'town_shop' : 'town_shob', x, z, turn); things(...at, turn, [['bookcase', -9, 1, 90], ['bookcase', -5, 0.4, 90], ['desk', 6, 3, 180], ['cabinet', 9, -5.4, 0], ['trash', 2, -4.6, 30], ['woodbox', -8, -4.6, 20]]); }
      for (let k = 0; k < 3; k++) flat('town_five', x0 + 16, cz + (k - 1) * 16, 90, id * 90 + k); for (let k = 0; k < 5; k++) car(cx - 10 + k * 13, cz + (k % 2 ? 12 : -10), 90 * (k % 2) + k * 7); props.push(['dumpster', cx + 44, z0 + 24, 0], ['container', cx + 50, cz, 90], ...stack(cx + 30, cz + 4, 20)); }
    if (kind === 'p') { put('town_wheel', cx, cz, 0); for (const [x, z, t] of [[-40, -30, 40], [44, -34, 100], [38, 40, 10], [-44, 36, 70]]) props.push(...stack(cx + x, cz + z, t)); props.push(['fountain', cx, cz + 44, 0], ['jersey', cx - 20, cz - 40, 20], ['jersey', cx + 22, cz + 24, 80], ['wreck2', cx - 30, cz + 10, 60]); }
    if (kind === 'c' || kind === 'm') { const at = put('town_hall', cx, z0 + 24, 0); things(...at, 0, [[-14, 5], [-12, 5.5], [10, 4], [14, 6], [-6, -6], [18, -5]].flatMap(([u, v], k) => [['desk', u, v, k * 80, BASE + FLOOR * (k % 3)], [k % 2 ? 'mattress' : 'bookcase', u + 3, v * 0.95, 0, BASE + FLOOR * (k % 3)]])); put('town_hall', cx, z1 - 24, 180); if (kind === 'm') put('town_hall', x0 + 20, cz, 90); car(cx + 30, cz + 6, 20); car(cx + 12, cz - 8, 75); props.push(...stack(cx + 40, cz, 30), ['container', cx - 14, cz + 8, 20], ['jersey', cx, cz + 2, 70]); }
    if (kind === 'f') { put('hangar', cx - 40, cz - 36, 0); put('hangar', cx - 14, cz - 36, 0); put('hangar', cx + 40, cz + 34, 90); if (id % 2) put('town_stack', cx + 40, cz - 40, 0); for (let k = 0; k < 7; k++) props.push(['container', cx - 50 + (k % 4) * 14, cz + 16 + Math.floor(k / 4) * 22, k * 47]); props.push(['truck', cx + 12, cz, 60], ['forklift', cx - 8, cz + 6, 130], ['generator', cx + 20, cz - 40, 0], ...stack(cx + 24, cz - 16, 20), ...stack(cx - 30, cz + 4, 60), ['wreck1', cx + 2, cz + 44, 30]); }
    if (kind === 'd') { for (let k = 0; k < 8; k++) props.push(['truck', cx - 48 + k * 13, cz - 20 + (k % 3) * 2, 2 + k]); for (let k = 0; k < 6; k++) props.push(['container', cx - 44 + k * 16, cz + 30, k * 30]); put('hangar', cx + 44, cz + 48, 90); props.push(['watchtower', cx - 60, cz - 50, 45], ...stack(cx, cz + 8, 10)); }
  }
  put('town_tank', -700, -640, 0); props.push(['watchtower', 940, 20, 45], ['jersey', 960, 27, 10], ['jersey', 960, 33, 170], ['jersey', -23, -930, 80], ['jersey', -17, -934, 100], ['jersey', -24, 930, 95], ['jersey', -16, 927, 85], ['shack', 972, 42, 180], ['shack', -6, 942, 270], ['shack', -36, -944, 90]);
  // cars left in the streets, and dead street lamps
  const free = (x, z) => foot[Math.floor((z + HALF) / S) * n + Math.floor((x + HALF) / S)] !== 1;
  for (let i = 0; i < 70; i++) { const along = chance(i, 21) < 0.5, line = along ? XS[1 + Math.floor(chance(i, 22) * 7)] : ZS[1 + Math.floor(chance(i, 22) * 7)], t = (chance(i, 23) - 0.5) * 1400, o = chance(i, 24) < 0.5 ? -2.6 : 2.6; along ? car(line + o, t, 90 + (chance(i, 25) - 0.5) * 40) : car(t, line + o, (chance(i, 25) - 0.5) * 40); }
  for (let z = -700; z < 720; z += 46) props.push(['streetlight', MAIN.x - WIDE / 2 - 1.2, z, 0], ['streetlight', 160 + WIDE / 2 + 1.2, z + 20, 180]); for (let x = -740; x < 760; x += 46) props.push(['streetlight', x, MAIN.z + WIDE / 2 + 1.2, 270], ['streetlight', x + 20, -150 - WIDE / 2 - 1.2, 90]);
  // where the streets are
  const inTown = (x, z) => Math.abs(x) < 764 && Math.abs(z) < 724, street = (x, z, w) => Math.abs(x - MAIN.x) < w && Math.abs(z) < NAV || Math.abs(z - MAIN.z) < w && Math.abs(x) < NAV || inTown(x, z) && (XS.some(a => Math.abs(a - x) < w) || ZS.some(a => Math.abs(a - z) < w));
  const wild = (x, z) => smooth(Math.max(Math.abs(x) - 740, Math.abs(z) - 700), 0, 130), cover = (x, z) => { const i = XS.findIndex((a, k) => x >= a && x < XS[k + 1]), j = ZS.findIndex((a, k) => z >= a && z < ZS[k + 1]), w = i >= 0 && j >= 0 && PLAN[j][i] === 'w' ? 1 : wild(x, z); return lerp(0.16, smooth(noise(x * 0.006 + 3, z * 0.006 + 7) * 0.7 + noise(x * 0.02, z * 0.02) * 0.3, 0.34, 0.54), w); };
  const forest = [], GAP = 8.4, m = Math.floor((HALF - 6) / GAP);
  for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) {
    const s = (i + 400) * 811 + (j + 400) * 13, h = k => chance(s, k), x = (i + (h(1) - 0.5) * 0.86) * GAP, z = (j + (h(2) - 0.5) * 0.86) * GAP, c = cover(x, z);
    if (h(3) > c * 0.6 || street(x, z, 6.5) && h(6) > 0.02 || foot[Math.floor((z + HALF) / S) * n + Math.floor((x + HALF) / S)] || TOWN_PLACES.some(p => Math.hypot(p[1] - x, p[2] - z) < 14)) continue; forest.push([x, z, (c < 0.2 ? 0.42 : 0.6) + h(4) * 0.5 + c * 0.3, h(5) * 6.28, h(6)]);
  }
  forest.sort((a, b) => a[4] - b[4]);
  return {
    height, forest, cover, props: props.filter(p => !/^(wreck|truck|pickup|streetlight|fence|shack|container)/.test(p[0]) || free(p[1], p[2])), places: TOWN_PLACES, roofs, trails: { lines: [], on: (x, z) => street(x, z, WIDE / 2) }, town: { XS, ZS, MAIN, WIDE, WALK }, poles: [], wide: true, step: 2, alp: true, lawn: true, plants: 5200, inner: HALF, reach: [-HALF, HALF, -HALF, HALF], nav: NAV, gravel: [650, -60, 60, 60], spawn: [-20, 960, 0], heart: [70, -60], core: MAIN && [-20, 60], field: [-NAV, NAV, -NAV, NAV],
    bare: (x, z) => foot[Math.floor((z + HALF) / S) * n + Math.floor((x + HALF) / S)] === 1, grass: (x, z) => !free(x, z) || street(x, z, 7) ? 0 : 0.9,
    sun: [28, 238], light: 6.6, env: 0.4, back: 0.6, sky: { cover: 0.56, density: 0.44 }, fog: [0xa7b2ba, 0.00105],
  };
};

export async function streets(map, group) { // asphalt with kerbs, a pavement on both sides, and crossings
  const { XS, ZS, MAIN, WIDE, WALK } = map.town, sets = {}, set = n => sets[n] ??= { P: [], U: [], C: [], I: [] }, h = map.height;
  const strip = (name, x0, x1, z0, z1, along, uv, lift, shade = 1) => { const o = set(name), k = o.P.length / 3; for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) { o.P.push(x, h(x, z) + lift, z); o.U.push(...uv(x, z)); o.C.push(shade, shade, shade); } o.I.push(k, k + 2, k + 1, k, k + 3, k + 2); };
  const way = (c, a, b, X, lift) => { for (let t = a; t < b; t += 8) { const e = Math.min(b, t + 8), s = 0.86 + 0.22 * chance(t, c), W = WIDE / 2, uv = X ? (x, z) => [x / WIDE, (z - c + W) / WIDE] : (x, z) => [z / WIDE, (x - c + W) / WIDE], U = (x, z) => [x / 2.4, z / 2.4];
    for (const [i, j] of [[-W, 0], [0, W]]) X ? strip('road', t, e, c + i, c + j, X, uv, lift, s) : strip('road', c + i, c + j, t, e, X, uv, lift, s); if (Math.max(Math.abs(X ? t : c), 0) > 764 || Math.abs(X ? c : t) > 724) continue;
    for (const i of [-W - WALK, W]) X ? strip('paving', t, e, c + i, c + i + WALK, X, U, lift + 0.03, s) : strip('paving', c + i, c + i + WALK, t, e, X, U, lift + 0.03, s); } };
  for (const x of XS) x === MAIN.x ? way(x, -NAV - 100, NAV + 100, false, 0.05) : way(x, ZS[0], ZS.at(-1), false, 0.05); for (const z of ZS) z === MAIN.z ? way(z, -NAV - 100, NAV + 100, true, 0.058) : way(z, XS[0], XS.at(-1), true, 0.058);
  for (const x of XS) for (const z of ZS) { const W = WIDE / 2; strip('road', x - W, x + W, z - W, z + W, true, (a, b) => [a / WIDE, 0.3 + (b - z + W) / WIDE * 0.4], 0.072); }
  for (const [name, o] of Object.entries(sets)) { const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(o.P, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(o.U, 2)).setAttribute('color', new THREE.Float32BufferAttribute(o.C, 3)); g.setIndex(o.I); g.computeVertexNormals(); const q = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: await tex(name, 1), normalMap: await tex(`${name}_n`), vertexColors: true, roughness: 0.93, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); q.receiveShadow = true; group.add(q); }
}
