// Builds a real walk-through building out of rooms: walls you can put holes in, floors, ceilings, windows, lamps and door frames
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { load, tex, play, lerp } from './core.js';
import { rough } from './light.js';

const T = 0.08, DOOR = [1.0, 2.09]; // half a wall's thickness, and the size of a doorway
// how each surface looks: [picture, metres per repeat, tint, roughness]
const LOOK = {
  outside: ['plaster', 3.1, [0.8, 0.69, 0.53], 0.95], foot: ['concrete', 2.6, [1.3, 1.2, 1.05], 0.95], greenLow: ['paint', 2.4, [0.2, 0.33, 0.27], 0.5], creamLow: ['paint', 2.4, [0.42, 0.33, 0.22], 0.5], blueLow: ['paint', 2.4, [0.2, 0.28, 0.37], 0.5], skirt: ['paint', 2.6, [0.2, 0.17, 0.14], 0.6], cream: ['paint', 2.4, [0.86, 0.8, 0.66], 0.9], green: ['paint', 2.4, [0.55, 0.66, 0.56], 0.9], blue: ['paint', 2.4, [0.56, 0.64, 0.7], 0.9], bare: ['concrete', 2.2, [1, 0.98, 0.94], 0.95],
  white: ['paint', 2.4, [0.88, 0.88, 0.85], 0.92], planks: ['planks', 2.2, [0.8, 0.76, 0.72], 0.62], tiles: ['floortile', 2.4, [0.92, 0.88, 0.8], 0.4], slab: ['concrete', 3, [0.72, 0.71, 0.69], 0.85], roof: ['concrete', 3, [0.5, 0.49, 0.47], 1], wash: ['walltile', 1.2, [0.92, 0.94, 0.93], 0.3],
  stucco: ['plaster', 3.1, [1.02, 0.9, 0.7], 0.92], trim: ['paint', 2.4, [0.86, 0.82, 0.74], 0.7], ivory: ['paint', 2.4, [0.86, 0.82, 0.72], 0.85], wine: ['paint', 2.4, [0.3, 0.09, 0.08], 0.7], pine: ['paint', 2.4, [0.13, 0.2, 0.16], 0.7], marble: ['floortile', 3.2, [1.25, 1.22, 1.14], 0.16], oak: ['planks', 2.6, [0.62, 0.42, 0.28], 0.34], walnut: ['planks', 1.7, [0.34, 0.2, 0.13], 0.4],
  shipwhite: ['plates', 4, [0.8, 0.81, 0.78], 0.5], navy: ['plates', 4, [0.045, 0.085, 0.17], 0.5], steel: ['concrete', 2.2, [0.5, 0.53, 0.54], 0.6], console: ['concrete', 2, [0.2, 0.22, 0.23], 0.5], lino: ['concrete', 3, [0.5, 0.58, 0.6], 0.38],
  station: ['walltile', 1.2, [0.95, 0.94, 0.88], 0.28], stationLow: ['walltile', 1.2, [0.07, 0.2, 0.15], 0.25], terrazzo: ['floortile', 2.4, [0.62, 0.6, 0.57], 0.36], granite: ['concrete', 2, [0.42, 0.42, 0.44], 0.7], soot: ['concrete', 3, [0.24, 0.225, 0.21], 0.95], ballast: ['gravel', 1.7, [0.5, 0.47, 0.44], 1],
  clay: ['clay', 2.2, [1, 1, 1], 0.9], paving: ['paving', 2.6, [1.15, 1.1, 1], 0.9], pool: ['walltile', 1.6, [0.35, 0.78, 0.85], 0.25], hedge: ['leaf', 1.5, [0.9, 0.95, 0.85], 0.95],
};

export async function makeBuilding(B, group, solid) {
  const parts = {}, blocks = [], bars = [], trims = [], panes = [], nets = [], levels = B.levels ?? [B], outside = B.outside ?? 'outside', foot = B.foot ?? 'foot';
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
  // a rectangle [x0, x1, z0, z1] with a hole cut out of it
  const less = ([a, b, c, d], h) => h[0] >= b || h[1] <= a || h[2] >= d || h[3] <= c ? [[a, b, c, d]] : [[a, b, c, h[2]], [a, b, h[3], d], [a, h[0], Math.max(c, h[2]), Math.min(d, h[3])], [h[1], b, Math.max(c, h[2]), Math.min(d, h[3])]].filter(q => q[1] - q[0] > 0.01 && q[3] - q[2] > 0.01);
  const holesIn = o => !o ? [] : Array.isArray(o[0]) ? o : [o], minus = (rect, open) => holesIn(open).reduce((list, h) => list.flatMap(q => less(q, h)), [rect]); // open = one hole or a list of them
  // a solid box: [look, x0, x1, y0, y1, z0, z1]
  const box = (look, x0, x1, y0, y1, z0, z1, solid = true) => {
    const one = [1, 1, 1, 1], low = [0.72, 0.72, 1, 1];
    for (const [z, s] of [[z0, -1], [z1, 1]]) quad(look, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, s], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], low);
    for (const [x, s] of [[x0, -1], [x1, 1]]) quad(look, [[x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]], [s, 0, 0], [[z0, y0], [z1, y0], [z1, y1], [z0, y1]], low);
    for (const [y, s] of [[y0, -1], [y1, 1]]) if (s > 0 || y0 > 0.1) quad(look, [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [0, s, 0], [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], one);
    if (solid) blocks.push(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
  };
  for (const [li, L] of levels.entries()) {
  const { rooms, walls, doors, windows, tall, floor } = L, base = L.base ?? 0, over = levels[li + 1] ?? { floor: L.roof }, under = levels[li - 1];
  const roomAt = (x, z) => rooms.find(r => x > r.x[0] && x < r.x[1] && z > r.z[0] && z < r.z[1]);
  const holes = [...doors.map(d => ({ x: d.x, z: d.z, w: DOOR[0], y0: floor, y1: floor + DOOR[1] })), ...windows.map(([x, z, w, y0, y1]) => ({ x, z, w, y0: floor + y0, y1: floor + y1 }))];
  for (const [axis, c, from, to] of walls) { // axis x: the wall runs left to right at depth c
    const X = axis === 'x', mine = holes.filter(h => Math.abs((X ? h.z : h.x) - c) < 0.01 && (X ? h.x : h.z) > from && (X ? h.x : h.z) < to).map(h => ({ ...h, a: (X ? h.x : h.z) - h.w / 2, b: (X ? h.x : h.z) + h.w / 2 }));
    const outer = X ? !roomAt((from + to) / 2, c - 0.5) || !roomAt((from + to) / 2, c + 0.5) : !roomAt(c - 0.5, (from + to) / 2) || !roomAt(c + 0.5, (from + to) / 2), top = outer ? L.roof : tall;
    const cuts = [...new Set([from - T, to + T, ...mine.flatMap(h => [h.a, h.b]), ...rooms.flatMap(r => X ? r.x : r.z).filter(v => v > from && v < to)])].sort((a, b) => a - b), pt = (s, u, v) => X ? [u, v, c + s * T] : [c + s * T, v, u];
    for (let i = 0; i < cuts.length - 1; i++) {
      const u0 = cuts[i], u1 = cuts[i + 1], mid = (u0 + u1) / 2, h = mine.find(k => mid > k.a && mid < k.b), spans = h ? [[base, h.y0], [h.y1, top]].filter(([a, b]) => b - a > 0.06) : [[base, top]];
      for (const [v0, v1] of spans) {
        for (const s of [-1, 1]) { const r = X ? roomAt(mid, c + s * 0.5) : roomAt(c + s * 0.5, mid), n = X ? [0, 0, s] : [s, 0, 0]; if (r) { const low = LOOK[`${r.wall}Low`] ? 1.25 : 0; for (const [look, a, b] of [['skirt', floor, floor + 0.09], [low ? `${r.wall}Low` : r.wall, floor + 0.09, floor + low], [r.wall, floor + Math.max(low, 0.09), tall]]) { const p = Math.max(v0, a), q = Math.min(v1, b); if (q - p > 0.004) face(look, (u, v) => pt(s, u, v), n, u0, u1, p, q, [...(X ? r.x : r.z), floor, tall], 0.34); } } // skirting board, darker washable paint up to the waist, then the wall colour
          else for (const [look, a, b] of [[foot, base, base + (li ? 0 : 0.5)], [outside, base + (li ? 0 : 0.5), top - 0.35], [foot, top - 0.35, top]]) { const p = Math.max(v0, a), q = Math.min(v1, b); if (q - p > 0.004) face(look, (u, v) => pt(s * (look === foot ? 1.35 : 1), u, v), n, u0, u1, p, q, [from - 9, to + 9, 0, 99], 0.35); } }
        blocks.push(new THREE.BoxGeometry(X ? u1 - u0 : T * 2, v1 - v0, X ? T * 2 : u1 - u0).translate(X ? mid : c, (v0 + v1) / 2, X ? c : mid)); blocks.at(-1).stuff = outer ? 24 : B.inner ?? 1.8; // inside walls are two plaster boards
      }
      if (h) for (const [n, a, b, d, e] of [[X ? [1, 0, 0] : [0, 0, 1], u0, u0, h.y0, h.y1], [X ? [-1, 0, 0] : [0, 0, -1], u1, u1, h.y0, h.y1], [[0, -1, 0], u0, u1, h.y1, h.y1], [[0, 1, 0], u0, u1, h.y0, h.y0]]) quad(outer ? 'bare' : 'white', [pt(-1, a, d), a === b ? pt(-1, a, e) : pt(-1, b, d), a === b ? pt(1, a, e) : pt(1, b, d), pt(1, a, d)], n, [[0, 0], [1, 0], [1, 0.16], [0, 0.16]], [0.8, 0.8, 0.8, 0.8]); // the inside edges of the opening
    }
    if (outer) quad('roof', [pt(-1, from - T, top), pt(-1, to + T, top), pt(1, to + T, top), pt(1, from - T, top)], [0, 1, 0], [[0, 0], [9, 0], [9, 0.2], [0, 0.2]], [1, 1, 1, 1]);
  }
  for (const r of rooms) {
    const [x0, x1] = r.x, [z0, z1] = r.z, lim = [x0, x1, z0, z1];
    for (const q of minus(lim, under?.open)) face(r.floor, (u, v) => [u, floor, v], [0, 1, 0], ...q, lim, 0.3); for (const q of minus(lim, L.open)) face('white', (u, v) => [u, tall, v], [0, -1, 0], ...q, lim, 0.3);
  }
  for (const [x0, x1, z0, z1, covered] of L.rects ?? [B.size]) { // the slab above, with a hole where the stairs go up, and the one below
    const y = covered ? over.floor : tall + 0.25; if (!covered) quad('roof', [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [0, 1, 0], [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], [1, 1, 1, 1]);
    for (const [a, b, c, d] of minus([x0, x1, z0, z1], L.open)) blocks.push(new THREE.BoxGeometry(b - a, y - tall, d - c).translate((a + b) / 2, (y + tall) / 2, (c + d) / 2));
    if (!li) blocks.push(new THREE.BoxGeometry(x1 - x0, 0.3, z1 - z0).translate((x0 + x1) / 2, floor - 0.15, (z0 + z1) / 2));
  }
  for (const [a, b, c, d] of holesIn(L.open)) { const y = [tall, over.floor], w = [1, 1, 1, 1]; for (const [p0, p1, n] of [[[a, d], [b, d], [0, 0, -1]], [[a, c], [b, c], [0, 0, 1]], [[a, c], [a, d], [1, 0, 0]], [[b, c], [b, d], [-1, 0, 0]]]) quad('trim', [[p0[0], y[0], p0[1]], [p1[0], y[0], p1[1]], [p1[0], y[1], p1[1]], [p0[0], y[1], p0[1]]], n, [[0, 0], [5, 0], [5, 0.3], [0, 0.3]], w); } // the edge of the hole
  for (const [x, z, w, y0, y1, kind] of windows) {
    const X = walls.some(k => k[0] === 'x' && Math.abs(k[1] - z) < 0.01 && x > k[2] && x < k[3]), n = Math.round(w / 0.24), mid = floor + (y0 + y1) / 2, put = (g, u, v) => g.translate(X ? x + u : x, v, X ? z : z + u), bar = (len, up, thick = 0.05) => new THREE.BoxGeometry(X ? len : thick, up, X ? thick : len); if (kind === 'open') continue;
    if (B.glass) { // white frames with panes that break
      trims.push(put(bar(w, 0.06), 0, floor + y0 + 0.03), put(bar(w, 0.06), 0, floor + y1 - 0.03), put(bar(0.06, y1 - y0), -w / 2 + 0.03, mid), put(bar(0.06, y1 - y0), w / 2 - 0.03, mid), put(bar(w + 0.16, 0.05, T * 2 + 0.16), 0, floor + y0 - 0.02)); const m = Math.max(1, Math.round(w / 0.8));
      for (let i = 0; i < m; i++) { if (i) trims.push(put(bar(0.04, y1 - y0, 0.04), i * w / m - w / 2, mid)); panes.push({ x: X ? x + (i + 0.5) * w / m - w / 2 : x, y: mid, z: X ? z : z + (i + 0.5) * w / m - w / 2, w: w / m - 0.06, h: y1 - y0 - 0.12, X }); }
    } else { for (let i = 1; i < n; i++) bars.push(put(new THREE.CylinderGeometry(0.009, 0.009, y1 - y0, 6), i * w / n - w / 2, mid)); bars.push(put(bar(w, 0.02, 0.03), 0, mid)); } // steel bars, and dirty glass long gone
  }
  }
  for (const b of B.boxes ?? []) box(...b);
  for (const [x, z, y0, y1, radius] of B.columns ?? []) { const n = 16; for (let i = 0; i < n; i++) { const p = [i, i + 1].map(k => [Math.cos(k / n * 6.2832), Math.sin(k / n * 6.2832)]), m = Math.cos((i + 0.5) / n * 6.2832), o = Math.sin((i + 0.5) / n * 6.2832), u = radius * 6.28 / n; quad('trim', [[x + p[0][0] * radius, y0, z + p[0][1] * radius], [x + p[1][0] * radius, y0, z + p[1][1] * radius], [x + p[1][0] * radius * 0.88, y1, z + p[1][1] * radius * 0.88], [x + p[0][0] * radius * 0.88, y1, z + p[0][1] * radius * 0.88]], [m, 0, o], [[i * u, y0], [i * u + u, y0], [i * u + u, y1], [i * u, y1]], [0.8, 0.8, 1, 1]); } blocks.push(new THREE.CylinderGeometry(radius, radius, y1 - y0, 8).translate(x, (y0 + y1) / 2, z)); }
  for (const { at: [x, z], n, rise, run, w, way, look = 'marble', side = look, y0 = levels[0].floor, along } of B.stairs ?? []) for (let i = 0; i < n; i++) { const y = y0 + (i + 1) * rise; if (along) { const a = x + way * i * run, b = x + way * (i + 1) * run; box(look, Math.min(a, b), Math.max(a, b), side === look ? y0 : y - rise, y, z, z + w); if (side !== look && i) box(side, Math.min(a, b), Math.max(a, b), y0, y - rise, z, z + w); continue; } const a = z + way * i * run, b = z + way * (i + 1) * run; box(look, x, x + w, look === 'marble' ? 0 : y0, y, Math.min(a, b), Math.max(a, b)); }
  for (const [x0, y0, z0, x1, y1, z1] of B.rails ?? []) { // iron railing: you can shoot through it but not walk through it
    const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 0.14)), at = k => [lerp(x0, x1, k), lerp(y0, y1, k), lerp(z0, z1, k)], turn = Math.atan2(x1 - x0, z1 - z0), tilt = -Math.atan2(y1 - y0, l);
    for (let i = 0; i <= n; i++) { const [x, y, z] = at(i / n); bars.push(new THREE.CylinderGeometry(i % 8 ? 0.008 : 0.018, i % 8 ? 0.008 : 0.018, 0.95, 6).translate(x, y + 0.475, z)); }
    for (const [h, t] of [[0.95, 0.06], [0.12, 0.025]]) bars.push(new THREE.BoxGeometry(t, t * 0.7, Math.hypot(l, y1 - y0) + t).rotateX(tilt).rotateY(turn).translate((x0 + x1) / 2, (y0 + y1) / 2 + h, (z0 + z1) / 2));
    const m = Math.ceil(l / 1.2); for (let i = 0; i < m; i++) { const [x, y, z] = at((i + 0.5) / m); nets.push([0.04, 1, l / m, x, y + 0.5, z, turn]); }
  }
  if (B.hip) { // a tiled roof that slopes to all four sides
    const [a, b, c, d, y, up] = B.hip, k = (d - c) / 2, m = (c + d) / 2, len = Math.hypot(k, up), w = [1, 1, 1, 1], side = up ? k / len : 0, rise = up / len, tri = [];
    for (const [p, n, uv] of [
      [[[a, y, d], [b, y, d], [b - k, y + up, m], [a + k, y + up, m]], [0, side, rise], [[a, 0], [b, 0], [b - k, len], [a + k, len]]], [[[b, y, c], [a, y, c], [a + k, y + up, m], [b - k, y + up, m]], [0, side, -rise], [[b, 0], [a, 0], [a + k, len], [b - k, len]]],
      [[[b, y, d], [b, y, c], [b - k, y + up, m], [b - k, y + up, m]], [rise, side, 0], [[d, 0], [c, 0], [m, len], [m, len]]], [[[a, y, c], [a, y, d], [a + k, y + up, m], [a + k, y + up, m]], [-rise, side, 0], [[c, 0], [d, 0], [m, len], [m, len]]],
    ]) { quad('clay', p, n, uv.map(([u, v]) => [u, -v]), w); tri.push(...p[0], ...p[1], ...p[2], ...p[0], ...p[2], ...p[3]); }
    box('trim', a, b, y - 0.16, y, c, d, false); solid.push(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(tri, 3)));
  }

  for (const [look, o] of Object.entries(parts)) {
    const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', o.P, 3], ['normal', o.N, 3], ['uv', o.U, 2], ['color', o.C, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); g.setIndex(o.I);
    const [name, , tint0, roughness] = LOOK[look], clean = B.glass && name === 'paint', tint = clean ? tint0.map(c => c * 0.72) : tint0, mat = new THREE.MeshStandardMaterial({ map: clean ? null : await tex(name, 1), normalMap: name === 'concrete' ? null : await tex(name === 'paint' ? 'plaster_n' : `${name}_n`), color: new THREE.Color(...tint), roughness, vertexColors: true, shadowSide: THREE.DoubleSide }); if (name === 'concrete') rough(mat); if (mat.normalMap) mat.normalScale.setScalar(clean ? 0.35 : /plaster|paint/.test(name) ? 1.2 : 1);
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; group.add(m);
  }
  const join = list => mergeGeometries(list.map(g => g.index ? g.toNonIndexed() : g));
  if (trims.length) { const m = new THREE.Mesh(join(trims), new THREE.MeshStandardMaterial({ color: 0xe9e6dd, roughness: 0.5 })); m.castShadow = m.receiveShadow = true; group.add(m); }
  const iron = new THREE.Mesh(join(bars), new THREE.MeshStandardMaterial({ color: 0x2f2b27, roughness: 0.7, metalness: 0.6 })); iron.castShadow = iron.receiveShadow = true; group.add(iron);
  if (B.tubes) ; else if (B.glass) for (const L of levels) { // round lamps set into the ceiling
    const list = L.lamps.filter(l => l[3]), i = new THREE.InstancedMesh(new THREE.CircleGeometry(0.075, 20).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0d2, emissiveIntensity: 5 }), list.length * 4), r = new THREE.InstancedMesh(new THREE.RingGeometry(0.075, 0.1, 20).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.3, metalness: 0.8 }), list.length * 4), m = new THREE.Matrix4();
    list.forEach(([x, z], k) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v], j) => { m.makeTranslation(x + u * 0.9, L.tall - 0.004, z + v * 0.9); i.setMatrixAt(k * 4 + j, m); r.setMatrixAt(k * 4 + j, m); })); for (const o of [i, r]) { o.computeBoundingSphere(); group.add(o); }
  }
  // ceiling lamps: some work, some do not
  else { const lamp = (await load('props/fluor')).scene; for (const on of [1, 0]) { const list = B.lamps.filter(l => !!l[3] === !!on); if (!list.length) continue; lamp.traverse(o => { if (!o.isMesh) return; const mat = o.material.clone(); if (on && /tube|lamp|light|emis|glass/i.test(mat.name)) { mat.emissive = new THREE.Color(1, 1, 0.94); mat.emissiveIntensity = 5; } const i = new THREE.InstancedMesh(o.geometry, mat, list.length), m = new THREE.Matrix4(); list.forEach(([x, z, turn], k) => i.setMatrixAt(k, m.makeRotationY(turn * Math.PI / 180).setPosition(x, levels[0].tall, z).multiply(new THREE.Matrix4().makeRotationZ(Math.PI)).multiply(o.matrixWorld))); i.computeBoundingSphere(); group.add(i); }); } }
  for (const b of blocks) { const g = b.toNonIndexed(); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g.stuff = b.stuff; solid.push(g); }
  return { nets, glass: panes.length ? new Glass(panes, group) : null };
}

// ---------- Window glass that breaks when something goes through it ----------
class Glass {
  constructor(panes, group) {
    this.panes = panes; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0x9fb4b4, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.2, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false }), panes.length); this.mesh.renderOrder = 2;
    panes.forEach((p, i) => this.mesh.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromAxisAngle(up, p.X ? 0 : Math.PI / 2), new THREE.Vector3(p.w, p.h, 1)))); this.mesh.computeBoundingSphere(); group.add(this.mesh);
  }
  shot(game, from, dir, max) {
    for (const [i, p] of this.panes.entries()) {
      if (p.gone) continue; const t = p.X ? (p.z - from.z) / dir.z : (p.x - from.x) / dir.x; if (!(t >= 0 && t <= max)) continue;
      const u = p.X ? from.x + dir.x * t - p.x : from.z + dir.z * t - p.z, v = from.y + dir.y * t - p.y; if (Math.abs(u) < p.w / 2 && Math.abs(v) < p.h / 2) this.smash(game, i, dir);
    }
  }
  blast(game, at, tnt) { this.panes.forEach((p, i) => { const d = Math.hypot(p.x - at.x, p.y - at.y, p.z - at.z); if (!p.gone && d < 14 * Math.cbrt(tnt)) this.smash(game, i, new THREE.Vector3(p.x - at.x, p.y - at.y, p.z - at.z).normalize()); }); }
  smash(game, i, dir) {
    const p = this.panes[i], at = new THREE.Vector3(); p.gone = true; this.mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); this.mesh.instanceMatrix.needsUpdate = true; play('glass', { at: at.set(p.x, p.y, p.z), volume: 1.2, far: 12 });
    const low = game.world.floor(p.x + dir.x * 0.4, p.y, p.z + dir.z * 0.4, 12) ?? 0; for (let k = 0; k < 6; k++) { const u = (Math.random() - 0.5) * p.w, v = (Math.random() - 0.5) * p.h; game.fx.burst(at.set(p.x + (p.X ? u : 0), p.y + v, p.z + (p.X ? 0 : u)), dir.clone().multiplyScalar(1.2), 5, 0xcfdcda, 0.03, 1.2, low); }
  }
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
