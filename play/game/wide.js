// Everything a map of about 2 square miles needs: ground in tiles, tens of thousands of trees, and grass and shadows that move along with you
import * as THREE from 'three';

export const HALF = 1280, NAV = 1150; // the ground reaches this far from the middle, and you can walk this far
const STEP = 8, N = HALF * 2 / STEP, TILE = 32, SHADE = 120; // metres per ground square, squares along one side, squares per tile, how far around you things have a shadow
const V = () => new THREE.Vector3(), m4 = new THREE.Matrix4(), v = V(), q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const chance = (i, k) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// ---------- The land: worked out once on a grid, so feet, trees and bullets all meet the same ground you see ----------
export function lattice(raw) {
  let H = null; const row = N + 1;
  const make = () => { H = new Float32Array(row * row); for (let j = 0; j < row; j++) for (let i = 0; i < row; i++) H[j * row + i] = raw(i * STEP - HALF, j * STEP - HALF); };
  return (x, z) => {
    if (Math.abs(x) >= HALF || Math.abs(z) >= HALF) return raw(x, z); if (!H) make();
    const u = (x + HALF) / STEP, w = (z + HALF) / STEP, i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, k = j * row + i, p = H[k + 1], r = H[k + row];
    return a + b <= 1 ? H[k] + (p - H[k]) * a + (r - H[k]) * b : H[k + row + 1] + (r - H[k + row + 1]) * (1 - a) + (p - H[k + row + 1]) * (1 - b);
  };
}
// a map of things drawn on the land in squares of 4 metres: how close the nearest path is
export function trails(list) {
  const S = 4, n = HALF * 2 / S, near = new Uint8Array(n * n), lines = list.map(([a, b, bend], k) => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = Math.ceil(d / 3), sx = -(b[1] - a[1]) / d, sz = (b[0] - a[0]) / d;
    return Array.from({ length: steps + 1 }, (_, i) => { const t = i / steps, w = Math.sin(Math.PI * t) * (bend + 9 * Math.sin(t * d / 34 + k) + 5 * Math.sin(t * d / 15 + k * 2)); return [a[0] + (b[0] - a[0]) * t + sx * w, a[1] + (b[1] - a[1]) * t + sz * w]; });
  });
  for (const l of lines) for (const [x, z] of l) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const i = Math.floor((x + HALF) / S) + a, j = Math.floor((z + HALF) / S) + b; if (i >= 0 && j >= 0 && i < n && j < n) near[j * n + i] = 1; }
  return { lines, on: (x, z) => near[Math.floor((z + HALF) / S) * n + Math.floor((x + HALF) / S)] === 1 };
}

// ---------- Ground tiles ----------
export function tiles(mesh, map, group, herds) { // the same ground in pieces, so the headset only draws what you look at
  const g = mesh.geometry, row = N + 1, shade = new Float32Array(row * row * 3), P = g.attributes.position;
  for (let i = 0; i < row * row; i++) { const c = map.cover?.(P.getX(i), P.getZ(i)) ?? 0, k = 1 - 0.24 * c, dry = 0.3 * (1 - c); shade.set([k * (1 + dry), k * (1 + dry * 0.55), k * (1 - dry * 0.9)], i * 3); } // darker under the trees, dry grass in the open
  g.setAttribute('color', new THREE.BufferAttribute(shade, 3)); mesh.material.vertexColors = true;
  const list = []; for (let b = 0; b < N / TILE; b++) for (let a = 0; a < N / TILE; a++) {
    const I = []; for (let j = b * TILE; j < (b + 1) * TILE; j++) for (let i = a * TILE; i < (a + 1) * TILE; i++) { const k = j * row + i, l = k + row; I.push(k, l, k + 1, l, l + 1, k + 1); }
    const J = [], S = 4, id = (i, j) => (b * TILE + j) * row + a * TILE + i; // far away: big squares, with all the small steps kept along the edges so no gaps show
    for (let j = 0; j < TILE; j += S) for (let i = 0; i < TILE; i += S) {
      const ring = [], side = (x, y, dx, dy, edge) => { for (let s = 0; s < S; s += edge ? 1 : S) ring.push(id(x + dx * s, y + dy * s)); };
      side(i, j, 0, 1, i === 0); side(i, j + S, 1, 0, j + S === TILE); side(i + S, j + S, 0, -1, i + S === TILE); side(i + S, j, -1, 0, j === 0); const mid = id(i + S / 2, j + S / 2);
      if (ring.length === 4) J.push(ring[0], ring[1], ring[3], ring[1], ring[2], ring[3]); else ring.forEach((k, n) => J.push(mid, k, ring[(n + 1) % ring.length]));
    }
    const [t, rough] = [I, J].map(I => { const t = new THREE.BufferGeometry(), own = [...new Set(I)], at = new Map(own.map((k, i) => [k, i])); for (const n in g.attributes) { const { array, itemSize: s } = g.attributes[n], to = new Float32Array(own.length * s); own.forEach((k, i) => { for (let c = 0; c < s; c++) to[i * s + c] = array[k * s + c]; }); t.setAttribute(n, new THREE.BufferAttribute(to, s)); } t.setIndex(I.map(k => at.get(k))); return t; });
    const half = TILE * STEP / 2, x = -HALF + half + a * half * 2, z = -HALF + half + b * half * 2; let lo = 1e9, hi = -1e9; for (const k of I) { const y = P.getY(k); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    list.push({ t, rough, x, z, ball: new THREE.Sphere(new THREE.Vector3(x, (lo + hi) / 2, z), Math.hypot(half, half, (hi - lo) / 2)) });
  }
  const total = f => list.reduce((s, e) => s + f(e.t) + f(e.rough), 0), land = new THREE.BatchedMesh(list.length, total(g => g.attributes.position.count), total(g => g.index.count), mesh.material); // all pieces go out in one go
  for (const e of list) { e.t = land.addGeometry(e.t); e.rough = land.addGeometry(e.rough); e.slot = land.addInstance(e.now = e.rough); } land.perObjectFrustumCulled = land.sortObjects = land.frustumCulled = false; land.receiveShadow = true; group.add(land); herds.lands.push({ land, list });
  // the country beyond, only to look at
  const F = [], U = [], C = [], K = [], S = 160, n = 50, at = i => (i - n / 2) * S; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = at(i), z = at(j), in_ = Math.max(Math.abs(x), Math.abs(z)) < HALF + 1; F.push(x, map.height(x, z) - (in_ ? 4 : 0), z); U.push(x / 3.2, z / 3.2); C.push(0.62, 0.62, 0.62); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { if ([at(i), at(i + 1)].every(x => Math.abs(x) <= HALF) && [at(j), at(j + 1)].every(z => Math.abs(z) <= HALF)) continue; const k = j * (n + 1) + i, l = k + n + 1; K.push(k, l, k + 1, l, l + 1, k + 1); }
  const f = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(F, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)).setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); f.setIndex(K); f.computeVertexNormals(); group.add(new THREE.Mesh(f, mesh.material));
  // a strip along the seam closes every gap between the fine ground here and the coarse ground beyond
  const E = [], EU = [], EC = [], EI = [], rim = (x, z) => map.height(x, z) - 4; for (const [ax, az, bx, bz] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) for (let i = 0; i <= N; i++) {
    const at = t => [(ax + (bx - ax) * t) * HALF, (az + (bz - az) * t) * HALF], [x, z] = at(i / N), c = HALF * 2 / S, u = i / N * c, k = Math.min(Math.floor(u), c - 1), p = rim(...at(k / c)), q = rim(...at((k + 1) / c)), e = E.length / 3;
    E.push(x, map.height(x, z), z, x, p + (q - p) * (u - k), z); EU.push(x / 3.2, z / 3.2, x / 3.2, z / 3.2); EC.push(0.62, 0.62, 0.62, 0.62, 0.62, 0.62); if (i) EI.push(e - 2, e - 1, e, e - 1, e + 1, e, e - 2, e, e - 1, e - 1, e, e + 1);
  }
  const s = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(E, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(EU, 2)).setAttribute('color', new THREE.Float32BufferAttribute(EC, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(E.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); s.setIndex(EI); group.add(new THREE.Mesh(s, mesh.material));
  return p => { for (const e of list) { const g = Math.hypot(e.x - p.x, e.z - p.z) < 480 ? e.t : e.rough; if (g !== e.now) land.setGeometryIdAt(e.slot, e.now = g); } };
}
export function paths(map, group, look) { // trodden dirt with soft edges
  const P = [], U = [], C = [], I = []; let far = 0;
  for (const l of map.trails.lines) l.forEach(([x, z], i) => {
    const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, sx = -(b[1] - a[1]) / d, sz = (b[0] - a[0]) / d, k = P.length / 3; far += 3;
    for (const [o, alpha] of [[-2.1, 0], [-1.1, 0.92], [0, 0.8], [1.1, 0.92], [2.1, 0]]) { const X = x + sx * o, Z = z + sz * o; P.push(X, map.height(X, Z) + 0.04, Z); U.push(o / 3, far / 3); C.push(1, 1, 1, alpha); }
    if (i) for (let j = 0; j < 4; j++) I.push(k + j - 5, k + j - 4, k + j, k + j - 4, k + j + 1, k + j);
  });
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)).setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I); g.computeVertexNormals();
  const N = g.attributes.normal; for (let i = 0; i < N.count; i++) if (N.getY(i) < 0) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i));
  const o = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ ...look, color: map.warm ? 0xffd9a8 : 0x8c9a94, roughness: 1, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); o.receiveShadow = true; group.add(o);
}

// ---------- Trees ----------
// near: the real tree's parts, card: crossed pictures of it. Returns what has to happen when you walk
export function wood(world, map, group, solid, near, card, look, shadeLook) {
  const T = map.forest, n = T.length, size = TILE * STEP, side = N / TILE, bins = Array.from({ length: side * side }, () => []), body = new Float32Array(n * 72);
  const all = T.map(([x, z, k, turn], i) => {
    const y = map.height(x, z) - 0.25, c = 0.78 + chance(i, 8) * 0.44, r = 0.18 * k, h = 7 * k, C = [[-r, -r], [r, -r], [r, r], [-r, r]]; let o = i * 72;
    for (let s = 0; s < 4; s++) { const [ax, az] = C[s], [bx, bz] = C[(s + 1) % 4]; for (const [px, py, pz] of [[ax, 0, az], [bx, 0, bz], [bx, h, bz], [ax, 0, az], [bx, h, bz], [ax, h, az]]) { body[o++] = x + px; body[o++] = y + py; body[o++] = z + pz; } }
    const t = { x, z, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, turn), new THREE.Vector3(k, k * (0.95 + chance(i, 6) * 0.25), k)), c: new THREE.Color(0.7 * c, 1.02 * c, 0.9 * c) };
    const bin = bins[clamp(Math.floor((z + HALF) / size), 0, side - 1) * side + clamp(Math.floor((x + HALF) / size), 0, side - 1)]; t.bin = bin; t.at = bin.push(t) - 1; return t;
  });
  solid.push(Object.assign(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(body, 3)), { stuff: 18 }));
  const two = new THREE.BufferGeometry(); for (const k in card.attributes) two.setAttribute(k, card.attributes[k]); two.setIndex([...card.index.array].slice(0, 24)); // two crossed pictures are enough far away
  const tilesOf = bins.map((bin, k) => { if (!bin.length) return null; const o = new THREE.InstancedMesh(card, look, bin.length); bin.forEach((t, i) => { o.setMatrixAt(i, t.m); o.setColorAt(i, t.c); }); o.receiveShadow = false; o.computeBoundingSphere(); o.mid = [(k % side + 0.5) * size - HALF, (Math.floor(k / side) + 0.5) * size - HALF]; bin.mesh = o; group.add(o); return o; }).filter(Boolean);
  const MOST = 50, REACH = 34, full = near.map(({ o, m }) => { const f = new THREE.InstancedMesh(o.geometry, m, MOST); f.setColorAt(0, all[0].c); f.count = 0; f.frustumCulled = false; f.receiveShadow = true; f.at = o.matrixWorld.clone(); group.add(f); return f; });
  const cast = new THREE.InstancedMesh(card, shadeLook, 2600); cast.castShadow = true; cast.frustumCulled = false; cast.count = 0; group.add(cast);
  const around = (p, r) => { const out = [], c = x => clamp(Math.floor((x + HALF) / size), 0, side - 1); for (let j = c(p.z - r); j <= c(p.z + r); j++) for (let i = c(p.x - r); i <= c(p.x + r); i++) for (const t of bins[j * side + i]) { const d = Math.hypot(t.x - p.x, t.z - p.z); if (d < r) out.push([d, t]); } return out; };
  const gone = new THREE.Matrix4().makeScale(0, 0, 0), white = new THREE.Color(1, 1, 1); let shown = [];
  return {
    near: (x, z, r) => around({ x, z }, r).length > 0,
    walk(p) { // the closest trees are real, all others are pictures
      const now = around(p, REACH).sort((a, b) => a[0] - b[0]).slice(0, MOST).map(e => e[1]), touched = new Set(), set = new Set(now);
      for (const t of shown) if (!set.has(t)) { t.bin.mesh.setMatrixAt(t.at, t.m); touched.add(t.bin.mesh); } const was = new Set(shown);
      now.forEach((t, k) => { if (!was.has(t)) { t.bin.mesh.setMatrixAt(t.at, gone); touched.add(t.bin.mesh); } for (const f of full) { f.setMatrixAt(k, m4.multiplyMatrices(t.m, f.at)); f.setColorAt(k, f.material.alphaTest ? t.c : white); } });
      for (const f of full) { f.count = now.length; f.instanceMatrix.needsUpdate = f.instanceColor.needsUpdate = true; } for (const o of touched) o.instanceMatrix.needsUpdate = true; shown = now;
      for (const o of tilesOf) { const d = Math.hypot(o.mid[0] - p.x, o.mid[1] - p.z), all = o.instanceMatrix.count; o.geometry = d < 330 ? card : two; o.count = d < 430 ? all : Math.ceil(all * (d < 700 ? 0.7 : d < 1100 ? 0.45 : 0.25)); }
    },
    shade(p) { const l = around(p, SHADE * 1.35).slice(0, 2600); l.forEach(([, t], i) => cast.setMatrixAt(i, t.m)); cast.count = l.length; cast.instanceMatrix.needsUpdate = true; },
  };
}

// ---------- Grass: a square of it that travels with you ----------
export function lawn(inst, map, count, kind) {
  const W = 72, tone = new THREE.Color(), wrap = (a, c) => c + ((a - c) % W + W * 1.5) % W - W / 2;
  return p => {
    let made = 0; for (let i = 0; i < count; i++) {
      const x = wrap(chance(i, kind) * W, p.x), z = wrap(chance(i, kind + 5) * W, p.z), cover = map.cover?.(x, z) ?? 0; if (chance(i, 11) < cover * 0.55 || map.trails?.on(x, z) && chance(i, 12) < 0.8 || map.bare?.(x, z)) continue;
      const y = map.height(x, z); if (map.pool && y < map.pool[4] + 0.1) continue; const edge = clamp((W / 2 - Math.hypot(x - p.x, z - p.z)) / 9, 0, 1); if (!edge) continue; const s = edge * (0.75 + chance(i, 3) * 0.6) * (1.2 - cover * 0.55), k = 0.75 + chance(i, 4) * 0.5, dry = chance(i, 9) ** 1.5 * (1 - cover * 0.7);
      inst.setMatrixAt(made, m4.compose(v.set(x, y, z), q.setFromAxisAngle(UP, i), new THREE.Vector3(s, s, s))); inst.setColorAt(made++, tone.setRGB((0.5 + dry * 0.55) * k, (0.62 + dry * 0.22) * k, (0.26 + dry * 0.12) * k));
    }
    inst.count = made; inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  };
}

// ---------- What travels with you ----------
export class Along {
  constructor(world, trees, lawns) { this.world = world; this.land = world.land; this.trees = trees; this.lawns = lawns; this.at = new THREE.Vector3(1e9, 0, 0); this.sun = new THREE.Vector3(1e9, 0, 0); this.way = world.sun.position.clone().normalize(); const s = world.sun.shadow.camera; s.left = s.bottom = -SHADE; s.right = s.top = SHADE; s.near = 1; s.far = 520; s.updateProjectionMatrix(); }
  update(p) {
    const up = Math.max(0, p.y - this.world.map.height(p.x, p.z) - 12); if (Math.hypot(p.x - this.at.x, p.z - this.at.z) > 5 + up * 0.4) /* flying: less often */ { this.at.copy(p); this.land(p); this.trees?.walk(p); for (const l of this.lawns) l(p); }
    if (Math.hypot(p.x - this.sun.x, p.z - this.sun.z) < 34 + up * 0.5) return; // the shadows are drawn again after a stretch of walking
    const w = this.world, S = w.sun, texel = SHADE * 2 / S.shadow.mapSize.x; this.sun.copy(p); const right = v.crossVectors(UP, this.way).normalize().clone(), top = V().crossVectors(this.way, right), c = p.clone();
    for (const a of [right, top]) { const d = c.dot(a); c.addScaledVector(a, Math.round(d / texel) * texel - d); } // whole dots only, or the edges would crawl
    S.target.position.copy(c); S.position.copy(c).addScaledVector(this.way, 260); S.target.updateMatrixWorld(); S.updateMatrixWorld(); this.trees?.shade(p); w.renderer.shadowMap.needsUpdate = true;
  }
}
