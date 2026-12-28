// The Island: about 1.7 kilometres across, with sea on every side. Seventeen places worth searching, pine woods and meadows in between
import { HALF, lattice, trails } from './wide.js';

const coast = a => 836 + 72 * Math.sin(a * 2 + 0.6) + 38 * Math.sin(a * 5 + 1.3) + 16 * Math.sin(a * 11); // how far the beach is from the middle
const shore = (name, turn, inland, r) => { const a = turn * Math.PI / 180, d = coast(a) - inland; return [name, Math.round(Math.cos(a) * d / 2) * 2, Math.round(Math.sin(a) * d / 2) * 2, r]; }; // a place by the sea
export const SITES = [['Radio hill', 40, -70, 14], ['Town', 10, 330, 96], shore('Harbour', 8, 50, 44), ['Farm', 440, -340, 46], ['Quarry', -340, -440, 40], ['Army camp', -520, 140, 48], shore('Fishing huts', 58, 46, 28), shore('Beach hotel', 146, 64, 46), ['Airfield', 110, -610, 52], ['Sawmill', 420, 90, 34], ['Scrapyard', -250, -130, 32], ['Campsite', -690, -210, 22], shore('Bunker', 232, 90, 22), ['Checkpoint', -190, 130, 20], ['Water tower', 660, -250, 24], ['Apartments', -230, 590, 46], shore('Lookout', 292, 70, 20)]; // name, x, z, how wide
const WAYS = [[1, 9, 24], [9, 2, -20], [2, 14, 30], [14, 3, -18], [3, 8, 34], [8, 4, -30], [4, 12, 22], [12, 11, -26], [11, 5, 24], [5, 7, 30], [7, 15, -26], [15, 1, 20], [1, 13, -24], [13, 5, 18], [13, 10, 26], [10, 0, -20], [0, 9, 30], [10, 4, 24], [0, 8, -34], [6, 1, 26], [6, 2, -30], [16, 8, 22], [16, 14, 28]]; // which places a path joins, and how much it bends
const LOW = 3.2;

// houses with more floors: name, x, z from the middle of the place, turn. Walls on even metres
const BLOCKS = { 1: [['town_five', -16, -54, 90], ['town_fivb', -58, 16, 180]], 7: [['town_fivb', -16, -14, 0], ['town_five', 0, -14, 0], ['town_fivb', 16, -14, 0]], 15: [['town_five', -24, -20, 0], ['town_fivb', -8, -20, 0], ['town_fivb', 22, -4, 270], ['town_five', 22, 12, 270], ['town_five', -26, 22, 180], ['town_fivb', -10, 22, 180]] };
export const FLOORS = Object.entries(BLOCKS).flatMap(([k, l]) => l.map(([, x, z, t]) => [SITES[k][1] + x, SITES[k][2] + z, t]));
const FLAT = [['couch', 5.4, 4.7, 180], ['mattress', 6.4, -4.2, 90], ['fridge', 2.7, -5.3, 0], ['dtable', -5.2, 3.2, 20], ['bookcase', -7.4, -3, 90], ['cabinet', -7.3, 4, 0]].map(([n, x, z, t]) => [n, x, z, t, 1, 0.16]);
const HOME = [['couch', 4.6, 2.6, 180], ['mattress', -4.8, -2, 90], ['cabinet', 5.3, -2.4, 0], ['dtable', -3.6, 1.8, 10]].map(([n, x, z, t]) => [n, x, z, t, 1, 0.16]);
export const LAMPS = [[1, 17, -18], [1, -16, 18], [1, -29, -18], [1, -29, 18], [1, 30, -16], [1, 31, 16], [3, 2, 14], [3, -14, -10], [3, 14, -14], [5, -16, -16], [5, -3, -16], [5, 10, -16], [6, -2, 8]].map(([k, x, z]) => [SITES[k][1] + x, 1, SITES[k][2] + z]); // one lamp in every house you can walk into

export const ISLAND = ({ hills, noise, smooth, lerp, row, stack, inside, NEST, HOUSE, FLATS }) => {
  const land = (x, z) => {
    const d = coast(Math.atan2(z, x)) - Math.hypot(x, z); if (d < 0) return Math.max(-9, d * 0.07);
    return 0.075 * Math.min(d, 34) + smooth(d, 24, 240) * (hills(x * 0.0042 + 3, z * 0.0042 + 8) * 50 - 7 + (noise(x * 0.02 + 5, z * 0.02) - 0.5) * 6) + 44 * Math.exp(-(((x - 40) / 120) ** 2) - ((z + 70) / 105) ** 2);
  };
  const flat = SITES.map(([, x, z, r]) => [x, z, r, Math.max(LOW, land(x, z))]);
  const height = lattice((x, z) => { let y = land(x, z); for (const [px, pz, r, h] of flat) { const l = Math.hypot(x - px, z - pz), edge = r * (r < 15 ? 3.4 : 1.9); if (l < edge) y = lerp(h, y, smooth(l, r + 4, edge)); } return y; });
  const ways = trails(WAYS.map(([a, b, bend]) => [SITES[a].slice(1, 3), SITES[b].slice(1, 3), bend])), [, tx, tz] = SITES[1];
  const roads = [[tx, tz, 5, 172, 90], [tx, tz, 5, 168, 0]], onRoad = (x, z) => Math.abs(z - tz) < 3.4 && Math.abs(x - tx) < 88 || Math.abs(x - tx) < 3.4 && Math.abs(z - tz) < 86;
  const cover = (x, z) => { // how thick the trees stand: 0 none, 1 a dark wood
    const d = coast(Math.atan2(z, x)) - Math.hypot(x, z); if (d < 26) return 0;
    let k = smooth(noise(x * 0.0085 + 3, z * 0.0085 + 5) * 0.7 + noise(x * 0.03 + 1, z * 0.03) * 0.3, 0.4, 0.6) * smooth(d, 26, 70); for (const [px, pz, r] of flat) { const l = Math.hypot(x - px, z - pz); if (l < r * 1.5 + 24) k = Math.min(k, smooth(l, r + 3, r * 1.2 + 14)); } return k;
  };
  const bare = (x, z) => height(x, z) < 2 || onRoad(x, z) || flat.some(([a, b, r]) => Math.hypot(a - x, b - z) < r * 0.7);
  const forest = [], GAP = 7.6, m = Math.floor(960 / GAP);
  for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) {
    const s = (i + 400) * 811 + (j + 400) * 13 + 9, h = k => { const v = Math.sin(s * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); }, x = (i + (h(1) - 0.5) * 0.86) * GAP, z = (j + (h(2) - 0.5) * 0.86) * GAP, c = cover(x, z);
    if (!c || h(3) > c * 0.6 + 0.015 || ways.on(x, z)) continue; forest.push([x, z, 0.62 + h(4) * 0.5 + c * 0.4, h(5) * 6.28, h(6)]);
  }
  forest.sort((a, b) => a[4] - b[4]); // in no order, so far away a part of them can stand for all
  const at = (n, list) => { const [, sx, sz] = SITES[n]; return list.map(([p, x, z, ...o]) => [p, x + sx, z + sz, ...o]); }, block = k => BLOCKS[k].flatMap(([p, x, z, t]) => [[p, x, z, t], ...inside(x, z, t, FLAT)]), homes = l => l.flatMap(([p, x, z, t]) => [[p, x, z, t], ...inside(x, z, t, HOME)]);
  // small things to hide behind in the open country
  const spots = []; for (let i = 0; spots.length < 60 && i < 1500; i++) { const h = k => { const v = Math.sin(i * 12.9898 + k * 78.233 + 40) * 43758.5453; return v - Math.floor(v); }, x = (h(1) - 0.5) * 1700, z = (h(2) - 0.5) * 1700; if (height(x, z) < 2.4 || ways.on(x, z) || flat.some(([a, b, r]) => Math.hypot(a - x, b - z) < r + 24) || spots.some(([a, b]) => Math.hypot(a - x, b - z) < 90)) continue; spots.push([x, z, Math.floor(h(3) * 360), Math.floor(h(4) * 7)]); }
  const hides = spots.flatMap(([x, z, t, k]) => k < 2 ? [['crag', x, z, t, 0.8 + k * 0.15, -1.5], ['crag3', x + 6, z + 4, t + 90, 0.6, -0.8]] : k === 2 ? [['crag2', x, z, t, 0.9, -2.2]] : k === 3 ? [...stack(x, z, t), ['pallet', x + 2.4, z, t]] : k === 4 ? inside(x, z, t, NEST) : k === 5 ? [['wreck1', x, z, t]] : [['shack', x, z, t], ...stack(x + 4, z + 3, t)]);
  const homesOld = [[-29, -18, 90], [-29, 18, 90], [30, -16, 270], [31, 16, 270], [-12, 35, 180]], flats = [[17, -18, 0, 0], [-16, 18, 180, 1]];
  return {
    height, forest, cover, trails: ways, places: SITES, bare, grass: (x, z) => bare(x, z) || ways.on(x, z) ? 0 : 1 - cover(x, z) * 0.6,
    wide: true, step: 2, alp: true, lawn: true, isle: true, sea: null, plants: 6500, inner: HALF, reach: [-HALF, HALF, -HALF, HALF], nav: 960, gravel: [SITES[4][1], SITES[4][2], 24, 24], spawn: [tx, tz, 0], heart: [tx, tz], core: [tx, tz], field: [-960, 960, -960, 960],
    tint: { tent: [2.3, 2.2, 1.7], crag: [2.1, 2.1, 2.05], crag3: [2.3, 2.3, 2.2] }, sun: [36, 214], light: 7.4, env: 0.36, back: 0.64, sky: { cover: 0.4, density: 0.36 }, fog: [0xa9c0cf, 0.0008], roads,
    props: [
      // the town: two rows of shops and houses around a crossroads, a school and apartments
      ...at(1, [
        ...flats.flatMap(([x, z, t, k]) => [['plaster', x, z, t], ...inside(x, z, t, FLATS[k])]), ...homesOld.flatMap(([x, z, t]) => [['house', x, z, t], ...inside(x, z, t, HOUSE)]), ...block(1),
        ...[['town_shop', 60, -14, 0], ['town_shob', -58, -14, 0], ['town_shob', 60, 14, 180]].flatMap(([p, x, z, t]) => [[p, x, z, t], ...inside(x, z, t, [['bookcase', -9, 1, 90, 1, 0.16], ['bookcase', -5, 0.4, 90, 1, 0.16], ['desk', 6, 3, 180, 1, 0.16], ['cabinet', 9, -5.3, 0, 1, 0.16], ['woodbox', -8, -4.6, 20, 1, 0.16]])]),
        ...homes([['town_home', 14, -46, 270], ['town_homb', 14, -66, 270], ['town_homc', -14, -74, 90], ['town_homd', 14, 52, 270], ['town_home', -14, 58, 90], ['town_homb', -38, 60, 90]]), ['town_hall', 42, 78, 180], ...inside(42, 78, 180, [['desk', -14, 5, 0, 1, 0.16], ['desk', 10, 4, 160, 1, 0.16], ['mattress', 18, -5, 0, 1, 0.16], ['bookcase', -6, -6, 0, 1, 0.16]]),
        ['shack', 14, 24, 180], ['shack', -38, -1, 90], ['pickup', 3, 18, 92], ['sedan', -2.6, -16, 90], ['wreck1', 20, 3, 80], ['truck', 36, 0, 95], ['wreck2', -46, 1, 80], ['wreck1', 2, -56, 100], ['sedan', 72, 2, 0], ['dumpster', 23, -8, 0], ['dumpster', -8, 9, 180], ['trash', 25, -8, 40], ['generator', 11, 20, 0], ['barrel', 17, 24, 0], ['barrel', 17.7, 24.4, 30], ['fence', -20, -28, 0], ['fence', 24, 28, 0], ...stack(10, 6, 20), ...stack(-14, -6, 60), ...stack(46, 26, 30), ...stack(-34, -46, 50), ...inside(-4, 1, 90, NEST), ['jersey', 6, -6, 20], ['jersey', 6.4, -3.6, 5], ['jersey', -6, 5, 200], ['jersey', 48, -4, 80], ['jersey', 4, 44, 10], ['container', -40, -34, 20], ['pallet', 30, 40, 20],
        ...[[-5, -30, 0], [5, -12, 180], [-5, 12, 0], [5, 32, 180], [-5, -66, 0], [5, 66, 180]].map(([x, z, t]) => ['streetlight', x, z, t])]),
      // the harbour: a yard full of containers
      ...at(2, [['container', -14, -12, 0], ['container', -14, -8.6, 0], ['container', -6, -14, 90], ['container', 3, -10, 20], ['container', 10, -14, 90], ['container', -16, 4, 90], ['container', -8, 6, 0], ['container', 0, 2, 90], ['container', 8, 4, 70], ['container', -10, 16, 10], ['container', 2, 16, 90], ['container', -28, -22, 90], ['container', -31.4, -22, 90], ['container', -26, 24, 30], ['container', 18, 24, 0], ['hangar', -8, -32, 0], ['shack', 14, 14, 270], ['shack', -32, 6, 90], ['truck', -3, -4, 20], ['truck', -24, -4, 10], ['forklift', 5, 10, 130], ['forklift', -12, -1, 40], ['generator', 13, -6, 0], ['pallet', -4, 10, 20], ['pallet', 6, -4, 60], ['barrel', -18, 12, 0], ['barrel', -17.4, 12.6, 60], ['barrel', 12, 6, 20], ...stack(-2, -18, 10), ...stack(16, 2, 70), ...stack(-22, 14, 40), ['fence', -14, 34, 0], ['fence', -3, 35, 4], ['fishboat', 58, -14, 70], ['fishboat', 60, 12, 100], ['fishboat', 56, 32, 60]]),
      // the farm
      ...at(3, [['barn', -14, -10, 0], ['barn', 14, -14, 90], ['house', 2, 14, 180], ...inside(2, 14, 180, HOUSE), ['shack', -18, 12, 90], ['truck', -2, -8, 30], ['pickup', 17, 6, 80], ['fence', -26, -18, 90], ['fence', -26, -6, 90], ['fence', 14, 28, 0], ['fence', 2, 28, 0], ['generator', -5, 4, 0], ['propane', -5, 9, 0], ...stack(4, -18, 30), ...stack(-20, 1, 50), ['pallet', 6, -2, 40], ['barrel', 8, -4, 0], ['barrel', 8.8, -3.5, 40], ['workbench', -11, 14, 180], ['wreck1', 24, 16, 30], ['barn', -30, -30, 40], ['shack', 34, -2, 270], ...inside(30, 24, 140, NEST)]),
      // the quarry
      ...at(4, [['shack', -10, 8, 0], ['shack', 12, 12, 180], ['shack', 16, -6, 270], ['container', -4, -14, 30], ['container', 6, -16, 0], ['container', -18, -4, 90], ['crag', -24, 14, 40, 1, -1.4], ['crag', 28, -18, 200, 0.9, -1.4], ['crag2', -18, -26, 60, 0.9, -2], ['crag3', 24, 20, 250, 0.8, -0.8], ['crag2', 6, 32, 140, 1, -2.4], ['truck', 3, 3, 100], ['wreck1', -8, -4, 60], ['generator', 9, 6, 0], ['hedgehog', 0, 18, 20], ...stack(-13, 1, 10), ...stack(10, -6, 80), ['barrel', 2, -9, 0], ['barrel', 2.7, -9.4, 0], ['pallet', -3, 9, 10], ['workbench', 14, 3, 90], ['sandbagpile', -2, 24, 0]]),
      // the army camp
      ...at(5, [...[-16, -3, 10].map(x => ['tent', x, -16, 0]), ['tent', -18, 10, 90], ['huey', 10, 10, 205], ['watchtower', -30, -26, 45], ['watchtower', 28, 26, 45], ...row('hesco', -10, 31, 1.55, 0, 13, 0), ...row('hesco', 30, -14, 0, 1.55, 11, 90), ['truck', -4, 4, 100], ['truck', -4, 9, 96], ['pickup', 18, -4, 30], ['container', -8, 21, 0], ['container', 2, 22, 10], ['rifleboxes', -12, -6, 0], ['ammobox', 6, -6, 30], ['generator', 16, -20, 0], ['jersey', 33, 6, 0], ['jersey', 33.4, 9, 10], ...stack(-24, -6, 20), ...inside(0, -32, 180, NEST), ...inside(20, 16, 90, NEST), ['barrel', -12, 2, 0], ['barrel', -11.3, 2.4, 0], ['dtable', -10, 4, 0], ['radio', -9.9, 4, 170, 0.8, 0.78]]),
      // the fishing huts
      ...at(6, [['shack', -8, -6, 90], ['shack', 6, -8, 180], ['shack', -18, 8, 90], ['house', -2, 8, 0], ...inside(-2, 8, 0, HOUSE), ['rowboat', 14, 10, 30], ['rowboat', 17, 3, 80], ['fence', -12, 4, 90], ['barrel', 1, -4, 0], ...stack(8, -1, 40), ['pallet', -8, 1, 0], ['wreck1', -14, -14, 40]]),
      // the hotel by the beach
      ...at(7, [...block(7), ['town_shop', 0, 18, 180], ...homes([['town_home', -34, -14, 0], ['town_homc', 34, -14, 0]]), ['sedan', 20, 6, 80], ['wreck1', -20, 6, 20], ['pickup', -8, 6, 95], ['dumpster', 26, -24, 0], ...stack(-24, 20, 10), ...stack(24, 22, 60), ['jersey', 10, 4, 30], ['jersey', -30, 8, 80], ['streetlight', -10, 2, 90], ['streetlight', 14, 2, 90]]),
      // the airfield
      ...at(8, [['hangar2', -14, -22, 0], ['hangar2', 12, -22, 0], ['hangar', 34, 4, 270], ['atc', -36, 8, 0], ['generator', -26, -14, 0], ['container', -30, 26, 90], ['container', 24, 28, 0], ['truck', 0, 0, 40], ['pickup', -18, 6, 100], ['forklift', 14, -4, 200], ...row('jersey', -12, 34, 3.4, 0, 7, 0), ['wreck2', 30, 18, 50], ...stack(-10, 14, 20), ...stack(16, 16, 70), ...inside(0, 24, 0, NEST), ['barrel', 6, -8, 0], ['barrel', 6.8, -7.5, 30], ['pallet', -6, -6, 20], ['rifleboxes', -14, -16, 0]]),
      // the sawmill
      ...at(9, [['barn', -12, -10, 0], ['shack', 12, -12, 180], ['shack', 18, 4, 270], ['truck', 2, 2, 60], ['truck', -6, 16, 110], ['forklift', 8, 12, 130], ['container', -20, 12, 0], ['generator', -2, -14, 0], ...stack(4, -8, 20), ...stack(-10, 6, 70), ...stack(12, 4, 10), ['pallet', 0, 10, 20], ['pallet', 6, -16, 60], ['workbench', 9, -8, 180], ['barrel', -5, -4, 0], ['wreck1', 20, 20, 30]]),
      // the scrapyard
      ...at(10, [['wreck1', -14, -10, 20], ['wreck2', 4, -16, 80], ['wreck1', 16, -4, 140], ['wreck2', -18, 8, 200], ['wreck1', -4, 4, 260], ['wreck2', 10, 14, 30], ['container', -8, 20, 0], ['container', 20, 10, 90], ['shack', -20, -20, 90], ['forklift', 2, 8, 40], ['truck', -6, -22, 100], ...stack(12, -14, 20), ['dumpster', -12, 14, 60], ['barrel', 0, -6, 0], ['barrel', 0.8, -5.4, 0]]),
      ...at(11, [['tent', -6, -6, 30], ['tent', 8, -4, 100], ['tent', 0, 10, 200], ['pickup', -13, 6, 20], ['woodbox', 1, 0, 30], ['milbox', -2, 2, 80], ['dtable', 4, 4, 20], ...stack(12, 8, 10)]),
      ...at(12, [['pillbox', 0, 0, 90], ...inside(-10, 8, 200, NEST), ['hedgehog', 9, 9, 0], ['hedgehog', 12, 6, 40], ['milcrate', 7, -7, 20], ['crag', -13, -9, 20, 0.8, -1.5], ['tent', 6, 14, 60]]),
      ...at(13, [['shack', 8, 6, 180], ...row('jersey', -8, 0, 3.2, 0, 3, 70), ['pickup', 4, -8, 95], ...inside(-9, 8, 0, NEST), ...inside(2, 14, 180, NEST), ['watchtower', 14, -8, 45], ['hedgehog', -5, -10, 0], ['hedgehog', -1, -11, 40], ['barrel', 6, 1, 0]]),
      ...at(14, [['town_tank', 0, 0, 0], ['shack', 12, 6, 270], ['generator', 6, -6, 0], ['pickup', -9, 8, 40], ...stack(-8, -8, 30), ['fence', 0, 16, 0], ['container', -14, 0, 90]]),
      // apartments
      ...at(15, [...block(15), ['wreck1', 2, 0, 80], ['wreck2', -22, 2, 100], ['sedan', -12, -4, 0], ['dumpster', 8, -14, 90], ['jersey', 6, 14, 30], ...stack(-2, 8, 20), ...stack(10, 26, 60), ['container', 32, -26, 20], ['streetlight', -4, 1, 90], ['streetlight', -28, 1, 90]]),
      ...at(16, [['guardtower', 0, 0, 0], ['crag', -13, 6, 40, 0.7, -1.4], ['crag', 12, -9, 200, 0.7, -1.4], ['shack', 8, 10, 180], ['generator', 4, 3, 0], ...inside(-2, -10, 180, NEST), ['milbox', 3, -4, 20]]),
      // the hill
      ...at(0, [['guardtower', 0, 0, 0], ['crag', -13, 6, 40, 0.7, -1.4], ['crag', 12, -9, 200, 0.7, -1.4], ['crag3', 9, 9, 80, 0.6, -0.8], ['generator', 4, 3, 0], ...inside(-2, -9, 180, NEST), ['milbox', 3, -4, 20]]),
      ...hides,
    ],
  };
};
