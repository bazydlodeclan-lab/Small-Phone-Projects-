// The Big Woods: about 2 square miles of hills and pines, with a lake, meadows, a power line and a dozen places people left behind
import { HALF, NAV, lattice, trails } from './wide.js';

const WATER = 6, LAKE = [-560, -150];
export const PLACES = [['Radio hill', 130, 90, 13], ['Logging camp', -610, 520, 36], ['Old farm', 560, 620, 44], ['Fishing huts', -392, -96, 22], ['Quarry', 700, -360, 36], ['Army camp', 40, -700, 40], ['Hunting cabin', -800, -760, 18], ['Ranger house', 880, 190, 20], ['Crash site', -190, 660, 22], ['Checkpoint', 330, -110, 20], ['Scrapyard', 460, -860, 30], ['Campsite', -900, 170, 22], ['South gate', -60, 1010, 18], ['Bunker', -210, -400, 18]]; // name, x, z, how wide
const WAYS = [[12, 8, 20], [8, 1, -30], [8, 2, 26], [1, 11, 34], [1, 3, -26], [3, 13, 30], [13, 5, -22], [0, 9, 18], [9, 4, 28], [9, 7, -34], [4, 10, 24], [5, 10, -20], [5, 6, 40], [6, 3, -26], [0, 13, 24], [2, 7, 22], [8, 0, -36], [11, 3, 22], [2, 12, -44]]; // which places a path joins, and how much it bends
const LINE = { from: [-1150, -560], to: [1150, 350], wide: 17 }; // the power line: a straight cut through the trees from one side to the other

export const WOODS = ({ hills, noise, smooth, lerp, row, stack, inside, NEST, HOUSE }) => {
  const lake = (x, z) => Math.hypot((x - LAKE[0]) / 158, (z - LAKE[1]) / 104) + (noise(x * 0.016, z * 0.016 + 9) - 0.5) * 0.5;
  const land = (x, z) => {
    const r = Math.hypot(x, z), y = 15 + hills(x * 0.0029 + 11, z * 0.0029 + 5) * 58 + hills(x * 0.0115 + 2, z * 0.0115) * 9 + 34 * Math.exp(-(((x - 130) / 150) ** 2) - ((z - 90) / 130) ** 2) + smooth(r, 1300, 2700) * hills(x * 0.0019 + 6, z * 0.0019) * 420;
    return lerp(WATER - 4, y, smooth(lake(x, z), 0.72, 1.75));
  };
  const flat = PLACES.map(([, x, z, r]) => [x, z, r, land(x, z)]);
  const height = lattice((x, z) => { let y = land(x, z); for (const [px, pz, r, h] of flat) { const l = Math.hypot(x - px, z - pz), edge = r * (r < 14 ? 3.4 : 2.1); if (l < edge) y = lerp(h, y, smooth(l, r + 4, edge)); } return y; });
  const ways = trails(WAYS.map(([a, b, bend]) => [PLACES[a].slice(1, 3), PLACES[b].slice(1, 3), bend]));
  const [ux, uz] = [LINE.to[0] - LINE.from[0], LINE.to[1] - LINE.from[1]], len = Math.hypot(ux, uz), wire = (x, z) => Math.abs((x - LINE.from[0]) * uz - (z - LINE.from[1]) * ux) / len; // metres from the power line
  // how thick the trees stand: 0 none, 1 a dark wood. Big meadows in between, for the long shots
  const cover = (x, z) => {
    let k = smooth(noise(x * 0.0056 + 3, z * 0.0056 + 7) * 0.72 + noise(x * 0.021 + 1, z * 0.021) * 0.28, 0.36, 0.56);
    k = Math.min(k, smooth(wire(x, z), LINE.wide, LINE.wide + 9), smooth(lake(x, z), 1.08, 1.4)); for (const [px, pz, r] of flat) { const l = Math.hypot(x - px, z - pz); if (l < r * 1.6 + 30) k = Math.min(k, smooth(l, r + 3, r * 1.25 + 16)); } return k;
  };
  const bare = (x, z) => flat.some(([a, b, r]) => Math.hypot(a - x, b - z) < r * 0.8);
  const forest = [], GAP = 7.6, m = Math.floor((HALF - 6) / GAP);
  for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) {
    const s = (i + 400) * 811 + (j + 400) * 13, h = k => { const v = Math.sin(s * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); }, x = (i + (h(1) - 0.5) * 0.86) * GAP, z = (j + (h(2) - 0.5) * 0.86) * GAP, c = cover(x, z);
    if (h(3) > c * 0.6 + (c > 0 ? 0.015 : 0) || ways.on(x, z)) continue; forest.push([x, z, 0.62 + h(4) * 0.5 + c * 0.42, h(5) * 6.28, h(6)]);
  }
  forest.sort((a, b) => a[4] - b[4]); // in no order, so far away a part of them can stand for all
  const at = (n, list) => { const [, sx, sz] = PLACES[n]; return list.map(([p, x, z, ...o]) => [p, x + sx, z + sz, ...o]); };
  // small things to hide behind in between
  const spots = []; for (let i = 0; spots.length < 46 && i < 900; i++) { const h = k => { const v = Math.sin(i * 12.9898 + k * 78.233 + 40) * 43758.5453; return v - Math.floor(v); }, x = (h(1) - 0.5) * 2100, z = (h(2) - 0.5) * 2100; if (lake(x, z) < 1.4 || ways.on(x, z) || flat.some(([a, b, r]) => Math.hypot(a - x, b - z) < r + 45) || spots.some(([a, b]) => Math.hypot(a - x, b - z) < 130)) continue; spots.push([x, z, Math.floor(h(3) * 360), Math.floor(h(4) * 6)]); }
  const hides = spots.flatMap(([x, z, t, k]) => k < 2 ? [['crag', x, z, t, 0.8 + k * 0.2, -1.5], ['crag3', x + 6, z + 4, t + 90, 0.6, -0.8]] : k === 2 ? [['crag2', x, z, t, 0.9, -2.2]] : k === 3 ? [...stack(x, z, t), ['pallet', x + 2.4, z, t]] : k === 4 ? inside(x, z, t, NEST) : [['wreck1', x, z, t]]);
  const poles = []; for (let d = 24; d < len; d += 48) poles.push([LINE.from[0] + ux * d / len, LINE.from[1] + uz * d / len]);
  return {
    height, forest, cover, trails: ways, places: PLACES, poles, wide: true, step: 2, alp: true, lawn: true, plants: 6500, inner: HALF, reach: [-HALF, HALF, -HALF, HALF], nav: NAV, gravel: [-610, 520, 26, 22], spawn: [-60, 1030, 0], heart: [130, 90], core: [-60, 1000], field: [-NAV, NAV, -NAV, NAV], pool: [LAKE[0] - 300, LAKE[0] + 300, LAKE[1] - 230, LAKE[1] + 230, WATER, 0x23464a, 0.86],
    bare, grass: (x, z) => bare(x, z) || ways.on(x, z) ? 0 : 1 - cover(x, z) * 0.6,
    tint: { tent: [2.3, 2.2, 1.7], crag: [2.1, 2.1, 2.05], crag3: [2.3, 2.3, 2.2] }, sun: [34, 222], light: 7.4, env: 0.35, back: 0.64, sky: { cover: 0.44, density: 0.36 }, fog: [0xa9bccd, 0.00082],
    props: [
      ...at(0, [['guardtower', 0, 0, 0], ['crag', -12, 6, 40, 0.7, -1.4], ['crag', 12, -9, 200, 0.7, -1.4], ['generator', 5, 4, 0], ...inside(-2, -10, 180, NEST), ['milbox', 3, -5, 20]]),
      ...at(1, [['barn', -16, -12, 0], ['shack', 14, -14, 180], ['shack', 20, 4, 270], ['truck', 2, 2, 60], ['truck', -6, 16, 110], ['forklift', 8, 12, 130], ['container', -20, 14, 0], ['container', 14, 20, 40], ['generator', -4, -14, 0], ...stack(4, -8, 20), ...stack(-10, 6, 70), ...stack(10, 4, 10), ['pallet', 0, 10, 20], ['pallet', 6, -16, 60], ['workbench', 9, -10, 180], ['barrel', -7, -6, 0], ['barrel', -6.3, -5.5, 40], ['wreck1', 24, 24, 30]]),
      ...at(2, [['barn', -18, -14, 0], ['barn', 18, -18, 90], ['house', 2, 18, 180], ...inside(2, 18, 180, HOUSE), ['shack', -22, 14, 90], ['truck', -2, -10, 30], ['pickup', 20, 8, 80], ['fence', -32, -22, 90], ['fence', -32, -10, 90], ['fence', 14, 34, 0], ['fence', 2, 34, 0], ['fence', -10, 34, 0], ['generator', -7, 5, 0], ['propane', -7, 11, 0], ...stack(4, -22, 30), ...stack(-25, 1, 50), ['pallet', 7, -3, 40], ['barrel', 10, -5, 0], ['wreck1', 30, 20, 30], ...inside(-6, -34, 180, NEST)]),
      ...at(3, [['shack', 6, -8, 90], ['shack', 10, 6, 180], ['house', -2, 12, 0], ...inside(-2, 12, 0, HOUSE), ['rowboat', -9, -6, 30], ['rowboat', -11, 2, 80], ['barrel', 2, -4, 0], ...stack(12, -1, 40), ['pallet', -3, -1, 0], ['pickup', 15, 14, 200]]),
      ...at(4, [['shack', -12, 10, 0], ['shack', 16, 14, 180], ['container', -6, -16, 30], ['container', 8, -18, 0], ['container', -20, -5, 90], ['crag', -28, 16, 40, 1.1, -1.4], ['crag', 30, -18, 200, 1, -1.4], ['crag2', -18, -28, 60, 1, -2], ['crag3', 26, 22, 250, 0.9, -0.8], ['crag2', 8, 32, 140, 1, -2.4], ['truck', 3, 3, 100], ['wreck1', -9, -4, 60], ['generator', 11, 6, 0], ['hedgehog', 0, 20, 20], ...stack(-14, 1, 10), ...stack(12, -7, 80), ['barrel', 2, -10, 0], ['pallet', -3, 10, 10]]),
      ...at(5, [...[-16, -3, 10].map(x => ['tent', x, -18, 0]), ['tent', -20, 10, 90], ['huey', 12, 10, 205], ['watchtower', -30, -26, 45], ['watchtower', 28, 26, 45], ...row('hesco', -10, 33, 1.55, 0, 13, 0), ...row('hesco', 32, -14, 0, 1.55, 11, 90), ['truck', -5, 4, 100], ['truck', -5, 9.4, 96], ['pickup', 21, -4, 30], ['container', -9, 21, 0], ['container', 2, 22, 10], ['rifleboxes', -12, -8, 0], ['ammobox', 6, -8, 30], ['generator', 18, -20, 0], ['jersey', 33, 8, 0], ...stack(-26, -6, 20), ...inside(0, -34, 180, NEST), ...inside(20, 16, 90, NEST), ['dtable', -11, 4, 0], ['radio', -10.9, 4, 170, 0.8, 0.78]]),
      ...at(6, [['house', 0, 0, 200], ...inside(0, 0, 200, HOUSE), ['shack', 12, 7, 90], ...stack(-9, 5, 40), ['pickup', 5, 12, 120], ['barrel', 9, -5, 0]]),
      ...at(7, [['house', 0, 0, 90], ...inside(0, 0, 90, HOUSE), ['shack', -12, 8, 270], ['pickup', 7, 11, 60], ['truck', -9, -11, 20], ['generator', -7, 3, 0], ['fence', 4, -13, 0], ...stack(12, -4, 70)]),
      ...at(8, [['huey', 0, 0, 310], ['wreck1', 15, 8, 40], ['milcrate', 6, -6, 20], ['milcrate', -7, 5, 100], ['rifleboxes', -4, -8, 30], ...stack(8, 9, 60), ['crag', -15, -9, 90, 0.8, -1.4], ...inside(-6, 15, 20, NEST)]),
      ...at(9, [['shack', 8, 6, 180], ...row('jersey', -8, 0, 3.2, 0, 3, 70), ['pickup', 4, -8, 95], ...inside(-9, 8, 0, NEST), ...inside(2, 14, 180, NEST), ['watchtower', 14, -8, 45], ['hedgehog', -5, -10, 0], ['hedgehog', -1, -11, 40], ['barrel', 6, 1, 0]]),
      ...at(10, [['wreck1', -14, -10, 20], ['wreck2', 4, -16, 80], ['wreck1', 16, -4, 140], ['wreck2', -18, 8, 200], ['wreck1', -4, 4, 260], ['wreck2', 10, 14, 30], ['container', -8, 20, 0], ['container', 20, 10, 90], ['shack', -20, -20, 90], ['forklift', 2, 8, 40], ['truck', -6, -22, 100], ...stack(12, -14, 20), ['dumpster', -12, 14, 60], ['barrel', 0, -6, 0], ['barrel', 0.8, -5.4, 0]]),
      ...at(11, [['tent', -6, -6, 30], ['tent', 8, -4, 100], ['tent', 0, 10, 200], ['pickup', -13, 6, 20], ['woodbox', 1, 0, 30], ['milbox', -2, 2, 80], ['dtable', 4, 4, 20], ...stack(12, 8, 10)]),
      ...at(12, [['shack', -9, -4, 90], ['gate', 0, 6, 0], ['truck', 8, -6, 10], ['pickup', -7, 7, 190], ['jersey', 6, 12, 90], ['ammobox', -4, -6, 20], ...stack(11, 4, 40)]),
      ...at(13, [['pillbox', 0, 0, 180], ...inside(-10, 6, 200, NEST), ['hedgehog', 9, 9, 0], ['hedgehog', 12, 6, 40], ['milcrate', 5, -7, 20], ['crag', -13, -9, 20, 0.8, -1.5]]),
      ...poles.map(([x, z]) => ['pole', x, z, Math.atan2(ux, uz) * 180 / Math.PI]), ...hides,
    ],
  };
};
