// The Valley: 2 square miles of mountains with three camps along the bottom. You watch and shoot from the ridge, half a kilometre away
import { HALF, NAV, lattice, trails } from './wide.js';

const WATER = -1.15, LAKE = [-340, -150];
export const CAMPS = [['Camp', 0, -125, 72], ['Mine', -690, -178, 50], ['Village', 700, -44, 62]]; // name, x, z, how wide
const SITES = [...CAMPS, ['Radio station', 240, -640, 20], ['Crash site', -330, -560, 24], ['Fishing huts', -330, -62, 20], ['Checkpoint', 380, -72, 22], ['Logging camp', 460, 790, 34], ['Farm', -540, 850, 42], ['Campsite', 40, 860, 22], ['Hunting cabin', 900, 560, 18], ['Bunker', -960, 260, 18]];
const POSTS = [[40, 400, 0], [-150, 345, 0], [-570, 420, 1], [-800, 350, 1], [570, 470, 2], [810, 480, 2]]; // where you can start: x, z, and the camp you look at
const CARS = [[108, 452], [-660, 470], [690, 540]]; // a pickup truck behind the ridge, one for each camp
const WAYS = [[1, 5, 14], [5, 0, -18], [0, 6, 20], [6, 2, -16], [0, 3, 40], [3, 4, -30], [4, 1, 34], [9, 7, 26], [9, 8, -30], [7, 10, 22], [8, 11, 36], [11, 1, -24], [10, 2, 40], [9, 0, 90]]; // which places a path joins, and how much it bends

export const VALLEY = ({ hills, noise, smooth, lerp, row, stack, inside, NEST, HOUSE }) => {
  const lake = (x, z) => Math.hypot((x - LAKE[0]) / 92, (z - LAKE[1]) / 46) + (noise(x * 0.03, z * 0.03 + 9) - 0.5) * 0.45, floor = x => -110 + 70 * Math.sin(x / 380); // floor: how far north the bottom of the valley runs
  // the strips you look through from the ridge down to a camp: no trees, no bumps
  const strips = POSTS.map(([x, z, c]) => { const [, cx, cz] = CAMPS[c], len = Math.hypot(cx - x, cz - z); return [x, z, (cx - x) / len, (cz - z) / len, len]; });
  const strip = (x, z) => { let k = 1; for (const [sx, sz, dx, dz, len] of strips) { const s = (x - sx) * dx + (z - sz) * dz; if (s < -40 || s > len) continue; const off = Math.abs((x - sx) * dz - (z - sz) * dx), w = 7 + Math.max(0, s) * 0.09; k = Math.min(k, smooth(off, w, w * 1.5 + 14)); } return k; }; // 0 in a strip, 1 away from it
  const land = (x, z) => {
    const d = z - floor(x), up = (d - 115) / 430, r = Math.hypot(x, z), wet = lake(x, z), far = smooth(r, 1150, 2400);
    const y = 1.6 + (up < 0 ? 0 : up < 1 ? 92 * up ** 1.5 : 92 + (hills(x * 0.0042 + 4, z * 0.0042) - 0.42) * 70 * smooth(up, 1.05, 1.9)) // the long slope up to the ridge, and the high country behind it
      + smooth(-d, 115, 760) * 250 * (0.35 + 0.95 * hills(x * 0.0055, z * 0.0055)) + far * hills(x * 0.0021 + 2, z * 0.0021) * 640
      + smooth(Math.abs(d), 70, 190) * strip(x, z) * ((noise(x * 0.03 + 7, z * 0.03) - 0.35) * 9 + (noise(x * 0.09, z * 0.09) - 0.4) * 2.4) + (noise(x * 0.02 + 5, z * 0.02 + 2) - 0.5) * 1.6;
    return lerp(WATER - 2.6, y, smooth(wet, 0.72, 1.6));
  };
  const flat = [...SITES.map(([, x, z, r]) => [x, z, r, land(x, z)]), ...CARS.map(([x, z]) => [x, z, 7, land(x, z)])];
  const height = lattice((x, z) => { let y = land(x, z); for (const [px, pz, r, h] of flat) { const l = Math.hypot(x - px, z - pz), edge = r * (r < 14 ? 3.2 : 1.9); if (l < edge) y = lerp(h, y, smooth(l, r + 4, edge)); } return y; });
  const ways = trails(WAYS.map(([a, b, bend]) => [SITES[a].slice(1, 3), SITES[b].slice(1, 3), bend]));
  // how thick the trees stand: 0 none, 1 a dark wood
  const cover = (x, z) => {
    const d = z - floor(x), y = height(x, z); let k = smooth(noise(x * 0.0066 + 3, z * 0.0066 + 7) * 0.7 + noise(x * 0.023 + 1, z * 0.023) * 0.3, 0.36, 0.56) * (0.25 + 0.75 * smooth(Math.abs(d), 60, 190)) * (1 - smooth(y, 150, 205));
    k = Math.min(k, strip(x, z), smooth(lake(x, z), 1.05, 1.4)); for (const [px, pz, r] of flat) { const l = Math.hypot(x - px, z - pz); if (l < r * 1.6 + 30) k = Math.min(k, smooth(l, r + 3, r * 1.25 + 14)); } return k;
  };
  const bare = (x, z) => flat.some(([a, b, r]) => r > 7 && Math.hypot(a - x, b - z) < r * 0.8);
  const forest = [], GAP = 7.8, m = Math.floor((HALF - 6) / GAP);
  for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) {
    const s = (i + 400) * 811 + (j + 400) * 13, h = k => { const v = Math.sin(s * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); }, x = (i + (h(1) - 0.5) * 0.86) * GAP, z = (j + (h(2) - 0.5) * 0.86) * GAP, c = cover(x, z);
    if (h(3) > c * 0.6 + (c > 0.02 ? 0.012 : 0) || ways.on(x, z)) continue; forest.push([x, z, 0.62 + h(4) * 0.5 + c * 0.42, h(5) * 6.28, h(6)]);
  }
  forest.sort((a, b) => a[4] - b[4]); // in no order, so far away a part of them can stand for all
  // you start lying at the very edge, where the slope drops away and the camp comes into view
  const starts = POSTS.map(([x, z, c], i) => { const [, , dx, dz, len] = strips[i], [, cx, cz] = CAMPS[c], to = height(cx, cz) + 1.4; for (let s = -30; s < 120; s += 2) { const X = x + dx * s, Z = z + dz * s, eye = height(X, Z) + 0.34, L = len - s; let open = true; for (let t = 3; t < L - 60; t += 4) if (height(X + dx * t, Z + dz * t) + 0.22 > eye + (to - eye) * t / L) { open = false; break; } if (open) return [X, Z, c]; } return [x, z, c]; });
  const lane = (x, z) => starts.some(([sx, sz], i) => { const [, , dx, dz] = strips[i], s = (x - sx) * dx + (z - sz) * dz; return s > -3 && s < 34 && Math.abs((x - sx) * dz - (z - sz) * dx) < 1.6 + Math.max(0, s) * 0.12; }); // no tall grass right in front of your barrel
  const at = (n, list) => { const [, sx, sz] = SITES[n]; return list.map(([p, x, z, ...o]) => [p, x + sx, z + sz, ...o]); };
  // small things to hide behind in between
  const spots = []; for (let i = 0; spots.length < 52 && i < 1200; i++) { const h = k => { const v = Math.sin(i * 12.9898 + k * 78.233 + 40) * 43758.5453; return v - Math.floor(v); }, x = (h(1) - 0.5) * 2100, z = (h(2) - 0.5) * 2100; if (lake(x, z) < 1.4 || ways.on(x, z) || strip(x, z) < 1 || height(x, z) > 190 || flat.some(([a, b, r]) => Math.hypot(a - x, b - z) < r + 45) || spots.some(([a, b]) => Math.hypot(a - x, b - z) < 120)) continue; spots.push([x, z, Math.floor(h(3) * 360), Math.floor(h(4) * 6)]); }
  const hides = spots.flatMap(([x, z, t, k]) => k < 3 ? [['crag', x, z, t, 0.8 + k * 0.2, -1.8], ['crag3', x + 6, z + 4, t + 90, 0.6, -1]] : k === 3 ? [['crag2', x, z, t, 1.1, -2.6]] : k === 4 ? inside(x, z, t, NEST) : [...stack(x, z, t), ['pallet', x + 2.4, z, t]]);
  const rocks = starts.flatMap(([x, z], i) => { const [, , dx, dz] = strips[i]; return [['crag', x + dz * 9, z - dx * 9, i * 70, 0.8, -1.6], ['crag3', x - dz * 8 - dx * 3, z + dx * 8 - dz * 3, i * 50, 0.6, -0.9]]; }); // one on each side of where you lie
  const stops = [[[0, -11], [6, -22], [33, 6], [-20, 10], [12, 14], [1, 34]], [[4, 2], [-14, -8], [16, -10], [-6, 18], [20, 14]], [[0, 0], [-16, 10], [18, 6], [6, -20], [-22, -18]]].map((l, i) => l.map(([x, z]) => [x + CAMPS[i][1], z + CAMPS[i][2]])); // where the target goes during the day, camp by camp
  const near = (n, list) => list.map(([x, z, ...o]) => [x + SITES[n][1], z + SITES[n][2], ...o]);
  return {
    height, forest, cover, trails: ways, places: SITES, camps: CAMPS, starts, cars: CARS, stops, strip, wide: true, step: 2, alp: true, lawn: true, plants: 6500, inner: HALF, reach: [-HALF, HALF, -HALF, HALF], nav: NAV, gravel: [0, -125, 40, 34], spawn: [starts[0][0], starts[0][1], 4], heart: [0, -125], core: [40, 400], pool: [LAKE[0] - 170, LAKE[0] + 170, LAKE[1] - 90, LAKE[1] + 90, WATER, 0x23464a, 0.86],
    bare: (x, z) => bare(x, z) || lane(x, z), grass: (x, z) => bare(x, z) || ways.on(x, z) ? 0 : 1 - cover(x, z) * 0.6,
    tint: { tent: [2.3, 2.2, 1.7], crag: [2.1, 2.1, 2.05], crag3: [2.3, 2.3, 2.2] }, sun: [38, 236], light: 7.6, env: 0.34, back: 0.64, sky: { cover: 0.42, density: 0.36 }, fog: [0xa9bccd, 0.00068],
    props: [
      ...at(0, [
        ['barn', -30, -22, 90], ['house', 6, -30, 180], ['house', 34, -26, 90], ...[-36, -23.5, -11].map(x => ['tent', x, 17, 0]), ['tent', 16, 20, 90], ['huey', 38, 14, 205], ['watchtower', -48, 36, 45], ['watchtower', 50, -40, 45], ['watchtower', 50, 38, 45],
        ...row('hesco', -34, 47, 1.55, 0, 18, 0), ...row('hesco', 8, 47, 1.55, 0, 18, 0), ...row('wirefence', -56, -44, 0, 4.55, 9, 90), ...row('wirefence', 56, -34, 0, 4.55, 8, 90),
        ['truck', 2, 6, 100], ['truck', -14, -34, 84], ['pickup', 14, -6, 30], ['pickup', -42, 2, 170], ['pickup', 20, 40, 95], ['container', 24, -8, 0], ['container', 24, -11.2, 0], ['container', -10, -12, 70], ['generator', -4, -20, 0], ['generator', 42, -10, 90],
        ['dtable', 0, -14, 0], ['radio', 0.1, -14, 170, 0.8, 0.78], ['barrel', 30, 24, 0], ['barrel', 30.8, 24.4, 40], ['barrel', 30.2, 25.2, 80], ['barrel', -22, -8, 0], ['milcrate', 10, 8, 20], ['milcrate', -18, 8, 100], ['rifleboxes', -28, 6, 0], ['rifleboxes', 8, 26, 90], ['ammobox', 1, 38, 0], ['woodbox', -40, -8, 20], ['pallet', -6, 26, 40],
        ...stack(18, 8, 20), ...stack(-34, -4, 60), ...stack(-2, 30, 10), ...inside(0, 40, 0, NEST), ...inside(-26, 32, 0, NEST), ...inside(28, 33, 0, NEST), ...inside(6, -30, 180, HOUSE), ...inside(34, -26, 90, HOUSE), ['jersey', -3, 52, 80], ['jersey', 3, 60, 100], ['sandbagpile', 14, 34, 0], ['pole', -30, 52, 0], ['pole', 34, 52, 0], ['fence', -20, -44, 0], ['fence', 18, -46, 0],
      ]),
      ...at(1, [ // the mine
        ['shack', -22, 8, 90], ['shack', -24, -4, 90], ['shack', 26, 4, 270], ['container', -8, -20, 0], ['container', 6, -21, 8], ['container', 24, -14, 90], ['container', -20, 24, 30], ['truck', 8, 6, 100], ['truck', -4, 10, 60], ['truck', 14, 24, 20], ['forklift', -10, -13, 130], ['pickup', 22, 14, 200], ['generator', -16, -12, 0], ['generator', 14, -18, 90],
        ['crag', -36, -26, 40, 1.4, -1.6], ['crag', 34, -30, 200, 1.4, -1.6], ['crag2', 4, -40, 60, 1.5, -2.4], ['crag', -16, -38, 110, 1.2, -1.6], ['crag2', 44, -6, 140, 1, -2.4], ['crag3', -42, 14, 250, 0.9, -0.8], ['watchtower', 36, 30, 45], ['watchtower', -34, 34, 45],
        ['workbench', -17, 2, 90], ['rifleboxes', 0, -14, 30], ['ammobox', 10, -12, 0], ['barrel', 16, 2, 0], ['barrel', 16.8, 2.5, 50], ['barrel', -12, 22, 0], ['propane', 20, -4, 0], ...stack(-2, 24, 20), ...stack(12, -4, 70), ...stack(-14, 14, 10), ['pallet', 2, 14, 40], ['pallet', -8, 2, 10], ['tent', 4, 34, 90], ...inside(-8, 40, 0, NEST), ...inside(22, 38, 0, NEST), ['jersey', 6, 46, 80], ['jersey', 12, 50, 100], ['pole', -30, -14, 0], ['pole', 30, -20, 0],
      ]),
      ...at(2, [ // the village
        ['house', -30, 12, 90], ['house', -26, -12, 90], ['house', 4, -34, 180], ['house', 32, -12, 270], ['house', 30, 20, 270], ['house', -4, 34, 0], ...[[-30, 12, 90], [-26, -12, 90], [4, -34, 180], [32, -12, 270], [30, 20, 270], [-4, 34, 0]].flatMap(([x, z, t]) => inside(x, z, t, HOUSE)), ['barn', 38, 44, 0], ['barn', -44, -36, 90], ['shack', 18, -28, 180], ['shack', -18, 28, 0],
        ['truck', 8, 10, 20], ['pickup', -8, -8, 110], ['pickup', 20, 4, 180], ['pickup', -14, 20, 40], ['fence', -40, 24, 90], ['fence', -40, 0, 90], ['fence', 16, 40, 0], ['fence', -18, 42, 0], ['fence', 42, 4, 90], ['fence', 16, -42, 0], ['well', 0, 6, 0], ['dtable', 5, -5, 20], ['generator', 12, -20, 0], ['propane', -20, -2, 0], ['barrel', 24, 28, 0], ['barrel', -34, -24, 0], ['woodbox', 10, 24, 30], ['rifleboxes', -10, -20, 0], ['milcrate', 14, -10, 50],
        ...stack(-10, 8, 30), ...stack(22, -20, 60), ...stack(8, 40, 10), ['pallet', -2, -16, 20], ['watchtower', 52, 30, 45], ['watchtower', -52, 32, 45], ...inside(4, 50, 0, NEST), ...inside(-26, 48, 0, NEST), ['jersey', 10, 56, 80], ['pole', -10, -26, 0], ['pole', 20, 32, 0],
      ].filter(p => p[0] !== 'well')),
      ...at(3, [['atc', 0, 0, 0], ['shack', -9, 4, 90], ['generator', 6, 5, 0], ['crag', 13, -9, 200, 0.8, -1.6], ...inside(2, 12, 0, NEST), ['milbox', 5, -5, 20]]),
      ...at(4, [['huey', 0, 0, 310], ['wreck1', 15, 8, 40], ['milcrate', 6, -6, 20], ['milcrate', -7, 5, 100], ['rifleboxes', -4, -8, 30], ...stack(8, 9, 60), ['crag', -15, -9, 90, 0.8, -1.6]]),
      ...at(5, [['shack', 6, 4, 180], ['shack', -7, 7, 150], ['rowboat', 2, -15, 30], ['rowboat', -6, -14, 80], ['barrel', 1, 0, 0], ['pallet', -3, -3, 0], ['pickup', 13, 10, 200], ...stack(-13, 1, 40)]),
      ...at(6, [['shack', 9, 7, 180], ...row('jersey', -9, 3, 3.2, 0, 3, 70), ['pickup', 5, -10, 95], ...inside(-10, 10, 0, NEST), ...inside(-10, -9, 180, NEST), ['hedgehog', 10, -4, 0], ['hedgehog', 13, -6, 40], ['barrel', 6, 2, 0]]),
      ...at(7, [['barn', -14, -12, 0], ['shack', 14, -14, 180], ['shack', 18, 6, 270], ['truck', 2, 2, 60], ['truck', -6, 16, 110], ['forklift', 8, 12, 130], ['container', -20, 14, 0], ['generator', -2, -14, 0], ...stack(4, -8, 20), ...stack(-10, 6, 70), ...stack(10, 4, 10), ['pallet', 0, 10, 20], ['workbench', 9, -9, 180], ['barrel', -7, -4, 0]]),
      ...at(8, [['barn', -18, -14, 0], ['barn', 18, -18, 90], ['house', 2, 18, 180], ...inside(2, 18, 180, HOUSE), ['shack', -22, 14, 90], ['truck', -2, -10, 30], ['pickup', 20, 8, 80], ['fence', -32, -22, 90], ['fence', -32, -10, 90], ['fence', 14, 34, 0], ['fence', 2, 34, 0], ['generator', -7, 5, 0], ...stack(4, -22, 30), ...stack(-25, 1, 50), ['wreck1', 30, 20, 30]]),
      ...at(9, [['tent', -6, -6, 30], ['tent', 8, -4, 100], ['tent', 0, 10, 200], ['pickup', -13, 6, 20], ['woodbox', 1, 0, 30], ['milbox', -2, 2, 80], ...stack(12, 8, 10)]),
      ...at(10, [['house', 0, 0, 200], ...inside(0, 0, 200, HOUSE), ['shack', 12, 7, 90], ...stack(-9, 5, 40), ['pickup', 5, 12, 120]]),
      ...at(11, [['pillbox', 0, 0, 90], ...inside(-10, 6, 200, NEST), ['hedgehog', 9, 9, 0], ['milcrate', 5, -7, 20], ['crag', -13, -9, 20, 0.8, -1.6]]),
      ...CARS.map(([x, z], i) => ['pickup', x + 5, z + 3, 40 + i * 60]), ...rocks, ...hides,
    ],
    posts: [...near(0, [[-48, 36, 9.4, 0.4], [50, -40, 9.4, 0], [50, 38, 9.4, 0]]), ...near(1, [[36, 30, 9.4, 0], [-34, 34, 9.4, 0]]), ...near(2, [[52, 30, 9.4, 0], [-52, 32, 9.4, 0]])],
  };
};
