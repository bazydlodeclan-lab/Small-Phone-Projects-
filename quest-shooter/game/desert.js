// The Desert: 2 square miles of open sand and rock around the compound, for tanks and cars. Villages, an oil depot, an airstrip and ruins far apart
import { HALF, NAV, lattice, trails } from './wide.js';

const SITES = [['Compound', 0, 0, 96], ['Oasis village', -640, -150, 62], ['Oil depot', 580, -520, 54], ['Airstrip', 640, 430, 70], ['Ruins', -500, 640, 48], ['North checkpoint', 60, -690, 24], ['Scrapyard', -760, -760, 40], ['Radar station', 930, -40, 26], ['Trading post', 90, 860, 36], ['Camp', -920, 260, 30]]; // name, x, z, how wide
const WAYS = [[0, 1, 24], [0, 2, -30], [0, 3, 34], [0, 4, 26], [5, 0, 16], [5, 2, 20], [5, 6, -34], [6, 1, 22], [2, 7, -20], [7, 3, 18], [3, 8, 30], [8, 4, -24], [4, 9, 20], [9, 1, 18], [0, 8, -60]]; // which places a track joins, and how much it bends

export const DESERT = ({ hills, noise, smooth, lerp, stack, inside, NEST, HOUSE, base }) => {
  const land = (x, z) => { // near the compound the same ground as in Desert Compound
    const r = Math.max(Math.abs(x) * 0.92, Math.abs(z)), far = Math.hypot(x, z), k = smooth(r, 260, 420);
    const old = k < 1 ? base.height(x, z) : 0, dunes = hills(x * 0.0125, z * 0.0125) * 15 + hills(x * 0.0031 + 6, z * 0.0031 + 2) * 62 - 16 + Math.abs(noise(x * 0.0085 + 3, z * 0.0085 + 8) - 0.5) * 22; // long dunes with ridges to hide a tank behind
    return lerp(old, dunes, k) + smooth(far, 1120, 2300) * hills(x * 0.0024 + 5, z * 0.0024) * 520;
  };
  const flat = SITES.slice(1).map(([, x, z, r]) => [x, z, r, land(x, z)]);
  const height = lattice((x, z) => { let y = land(x, z); for (const [px, pz, r, h] of flat) { const l = Math.hypot(x - px, z - pz), edge = r * 2.1; if (l < edge) y = lerp(h, y, smooth(l, r + 4, edge)); } return y; });
  const ways = trails(WAYS.map(([a, b, bend]) => { const [p, q] = [SITES[a], SITES[b]], end = (s, o) => { if (s[1] || s[2]) return [s[1], s[2]]; const l = Math.hypot(o[1], o[2]); return [o[1] / l * 92, o[2] / l * 92]; }; return [end(p, q), end(q, p), bend]; })); // the tracks stop outside the walls of the compound
  const bare = (x, z) => flat.some(([a, b, r]) => Math.hypot(a - x, b - z) < r * 0.8) || Math.hypot(x, z) < 60;
  const at = (n, list) => { const [, sx, sz] = SITES[n]; return list.map(([p, x, z, ...o]) => [p, x + sx, z + sz, ...o]); }, homes = l => l.flatMap(([x, z, t]) => [['house', x, z, t], ...inside(x, z, t, HOUSE)]);
  const spots = []; for (let i = 0; spots.length < 90 && i < 2000; i++) { const h = k => { const v = Math.sin(i * 12.9898 + k * 78.233 + 90) * 43758.5453; return v - Math.floor(v); }, x = (h(1) - 0.5) * 2140, z = (h(2) - 0.5) * 2140; if (Math.max(Math.abs(x), Math.abs(z)) < 170 || ways.on(x, z) || flat.some(([a, b, r]) => Math.hypot(a - x, b - z) < r + 40) || spots.some(([a, b]) => Math.hypot(a - x, b - z) < 105)) continue; spots.push([x, z, Math.floor(h(3) * 360), Math.floor(h(4) * 7), h(5)]); }
  const hides = spots.flatMap(([x, z, t, k, s]) => k < 2 ? [['crag', x, z, t, 1.1 + s * 0.8, -1.8], ['crag3', x + 7, z + 5, t + 90, 0.8, -1]] : k === 2 ? [['crag2', x, z, t, 1.4 + s, -3]] : k === 3 ? [['palm', x, z, t, 0.9 + s * 0.3], ['palm', x + 3.4, z + 2, t + 80, 0.8 + s * 0.3], ['palm', x - 2, z + 4.2, t + 200, 1]] : k === 4 ? inside(x, z, t, NEST) : k === 5 ? [['wreck1', x, z, t], ['barrel', x + 3, z + 1, 0]] : [['crag', x, z, t, 0.9, -1.6], ['crag', x + 5, z - 6, t + 130, 1.3, -1.8]]);
  const palms = (n, list) => at(n, list.map(([x, z], i) => ['palm', x, z, i * 67, 0.85 + (i % 4) * 0.12]));
  return {
    height, trails: ways, places: SITES, wide: true, step: 2, warm: 1, plants: 1500, inner: HALF, reach: [-HALF, HALF, -HALF, HALF], nav: NAV, gravel: base.gravel, spawn: [2, 128, 0], heart: [0, 0], core: [2, 128], bare: (x, z) => bare(x, z) || noise(x * 0.021 + 4, z * 0.021) < 0.52, grass: (x, z) => bare(x, z) || ways.on(x, z) ? 0 : 0.5,
    sun: base.sun, light: base.light, env: base.env, back: base.back, sky: base.sky, fog: [0xb9a88c, 0.0007],
    props: [
      ...base.props,
      ...homes([[-28, 14, 90], [-20, -20, 180], [10, -30, 180], [32, -8, 270], [24, 24, 0]].map(([x, z, t]) => [x + SITES[1][1], z + SITES[1][2], t])),
      ...at(1, [['shack', -6, 28, 0], ['shack', 38, 12, 270], ['pickup', -8, -8, 30], ['pickup', 14, 12, 160], ['truck', -36, -6, 80], ['fence', -34, 32, 0], ['fence', -22, 32, 0], ['dtable', 4, 2, 20], ['propane', -14, 8, 0], ['generator', 20, -20, 90], ['woodbox', 6, 16, 30], ['barrel', 0, -14, 0], ...stack(-12, -30, 30), ...inside(0, 46, 0, NEST)]),
      ...palms(1, [[-10, 4], [-4, 8], [4, 10], [10, 4], [-14, 12], [2, -8], [-38, 24], [40, -20], [36, 34], [-44, -14], [16, -40], [-30, 42]]),
      ...at(2, [['town_tank', -18, -14, 0], ['town_tank', 12, -20, 0], ['container', 22, 8, 0], ['container', 22, 11.4, 0], ['container', 22, 9.5, 0, 1, 2.6], ['container', -8, 18, 90], ['container', -30, 14, 30], ['truck', 2, 6, 60], ['truck', 10, 24, 100], ['pickup', -14, 4, 200], ['shack', -36, -6, 90], ['shack', 36, -10, 270], ['generator', 4, -4, 0], ['generator', -26, 28, 90], ['barrel', 16, -2, 0], ['barrel', 16.9, -1.4, 40], ['barrel', 15.6, -0.8, 80], ['barrel', -4, 26, 0], ['forklift', 14, 14, 120], ['watchtower', 42, 30, 45], ['watchtower', -42, -34, 45], ...stack(-20, 22, 20), ...stack(30, -28, 60), ['jersey', 0, 44, 80], ['jersey', 6, 47, 100], ...inside(-6, 40, 0, NEST)]),
      ...at(3, [['hangar', -28, -20, 90], ['atc', 26, -34, 0], ...[-30, -18, -6].map(x => ['tent', x, 34, 0]), ['huey', 18, 2, 205], ['truck', 0, -34, 90], ['truck', 38, 12, 20], ['pickup', 6, 24, 60], ['container', 40, -10, 90], ['container', 36, 30, 0], ['generator', 30, -22, 0], ['rifleboxes', -2, 18, 0], ['ammobox', 8, 14, 30], ['milcrate', -10, 18, 40], ['forklift', -8, -6, 40], ['watchtower', 54, 44, 45], ...stack(24, 40, 20), ...inside(0, 52, 0, NEST), ...inside(-44, 40, 0, NEST)]),
      ...at(4, [['plaster', -8, -10, 0], ['plaster', 18, 14, 90], ['wreck1', 4, 4, 40], ['wreck2', -20, 16, 120], ['crag', -30, -18, 30, 1, -1.6], ['crag2', 32, -20, 90, 1.2, -2.6], ['dumpster', 0, 24, 20], ['trash', -14, 4, 0], ...stack(-4, 18, 40), ...stack(28, 0, 10), ...inside(6, -26, 180, NEST), ['mattress', 10, 0, 40, 1, 0.05]]), ...palms(4, [[-26, 6], [8, 30], [36, 26], [-12, -30]]),
      ...at(5, [['shack', 9, 6, 180], ['jersey', -8, 0, 70], ['jersey', -8, 4, 70], ['jersey', 6, -6, 110], ['pickup', 5, -12, 95], ...inside(-10, 9, 0, NEST), ['watchtower', 16, -10, 45], ['hedgehog', -3, -11, 0], ['hedgehog', 1, -13, 40], ['barrel', 4, 3, 0]]),
      ...at(6, [['wreck1', -14, -10, 20], ['wreck2', 4, -16, 80], ['wreck1', 16, -4, 140], ['wreck2', -18, 8, 200], ['wreck1', -4, 4, 260], ['wreck2', 10, 14, 30], ['wreck1', 26, 18, 70], ['wreck2', -30, -20, 310], ['container', -8, 24, 0], ['container', 28, -14, 90], ['shack', -26, -4, 90], ['forklift', 2, 9, 40], ['truck', -8, -28, 100], ...stack(12, -26, 20), ['dumpster', -14, 16, 60], ['barrel', 0, -6, 0]]),
      ...at(7, [['atc', 0, 0, 0], ['shack', -10, 5, 90], ['generator', 7, 5, 0], ['container', 9, -8, 30], ['pickup', -6, -10, 60], ...inside(0, 14, 0, NEST), ['crag', 16, -14, 200, 1.1, -1.8]]),
      ...homes([[-14, -8, 90], [12, -12, 180]].map(([x, z, t]) => [x + SITES[8][1], z + SITES[8][2], t])), ...at(8, [['shack', 14, 10, 270], ['pickup', -4, 8, 20], ['pickup', 2, -2, 100], ['truck', -18, 14, 60], ['propane', 6, 8, 0], ['generator', 20, -2, 0], ['woodbox', -4, -16, 10], ...stack(4, 20, 30)]), ...palms(8, [[-22, 2], [8, 22], [-8, -24], [24, 16]]),
      ...at(9, [['tent', -8, -6, 30], ['tent', 8, -8, 100], ['tent', 0, 10, 200], ['truck', -16, 8, 20], ['pickup', 14, 6, 80], ['rifleboxes', 0, 0, 30], ['milcrate', 3, 2, 80], ['generator', -4, -14, 0], ...inside(12, 16, 0, NEST), ...stack(-14, -12, 10)]), ...palms(9, [[-20, -4], [18, -14]]),
      ...hides,
    ],
    posts: [],
  };
};
