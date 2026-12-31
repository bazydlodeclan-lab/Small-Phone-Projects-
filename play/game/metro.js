// The subway station: a street on top, the ticket hall below it, and two platforms with a stopped train at the bottom.
// Platforms are at height 0, the tracks lie 1.15 m lower, the ticket hall is at 4.5 and the street at 9. The tracks run along x
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tex } from './core.js';
import { rough } from './light.js';

const PIT = -1.15, HALL = 4.5, STREET = 9, EDGE = 4.66, RISE = 4.5 / 26, RUN = 0.28, DOWN = 26 * RUN; // DOWN = how long a flight of stairs is
const room = (name, x, z, wall, floor) => ({ name, x, z, wall, floor });
const door = (x, z, along, kind, open, hinge) => ({ x, z, along, kind, open, hinge });
const grid = (xs, zs, f) => xs.flatMap(x => zs.map(z => f(x, z)));
const lamps = (xs, zs, turn = 0) => grid(xs, zs, (x, z) => [x, z, turn, 1]);

// stairs down to the platforms: [where the top is, which way they go down, edge nearest the tracks]
const DOWNS = [[-14, 1, 7.4], [16, -1, 7.4], [-14, 1, -9.8], [16, -1, -9.8]], WIDE = 2.4;
const TREES = [[-30, 12], [-18, 12], [-6, 14], [18, 14], [30, 14], [-28, -14], [-4, -14], [10, -14], [28, -14], [-20, 0], [26, 2], [0, 2]]; // trees on the square
const WELL = [-4, 6, -4, 4]; // the opening in the ticket hall above the tracks
const shafts = DOWNS.map(([x, d, z]) => [Math.min(x, x + d * 7.6), Math.max(x, x + d * 7.6), z, z + WIDE]), STAFF = [-15.6, -8.3, 14.6, 16.9], EXITS = [[-44, -36, 0, 4], [36, 44, -4, 0]];

export const STATION = {
  glass: true, outside: 'bare', foot: 'bare', size: [-62, 62, -20, 20], tall: 4.2, floor: 0, tubes: true,
  levels: [
    { base: PIT, floor: PIT, tall: -0.02, roof: -0.01, open: [-60, 60, 0.08 - EDGE, EDGE - 0.08], rects: [[-44, 44, -12, 12, true], [-60, -44, -5, 5, true], [44, 60, -5, 5, true], [-20, 6, 12, 17, true], [8, 20, -17, -12, true]],
      rooms: [room('tracks', [-60, 60], [-EDGE, EDGE], 'soot', 'ballast')], walls: [['x', -EDGE, -60, 60], ['x', EDGE, -60, 60], ['z', -60, -EDGE, EDGE], ['z', 60, -EDGE, EDGE]], doors: [], windows: [], lamps: [] },
    { base: 0, floor: 0, tall: 4.2, roof: HALL, open: [...shafts, STAFF, WELL], rects: [[-44, 44, -12, 12, true], [-60, -44, -5, 5, true], [44, 60, -5, 5, true], [-20, 28, 12, 20, true], [-20, 20, -18, -12, true]],
      rooms: [room('platforms', [-44, 44], [-12, 12], 'station', 'terrazzo'), room('tunnel', [-60, -44], [-5, 5], 'soot', 'slab'), room('tunnel', [44, 60], [-5, 5], 'soot', 'slab'), room('staff stairs', [-20, -6], [12, 17], 'green', 'slab'), room('electrical room', [-6, 6], [12, 17], 'bare', 'slab'), room('workshop', [8, 20], [-17, -12], 'bare', 'slab')],
      walls: [['x', -12, -44, 44], ['x', 12, -44, 44], ['z', -44, -12, 12], ['z', 44, -12, 12], ...[[-60, -44], [44, 60]].flatMap(([a, b]) => [['x', -5, a, b], ['x', 5, a, b]]), ['z', -60, -5, 5], ['z', 60, -5, 5], ['x', 17, -20, 6], ['z', -20, 12, 17], ['z', -6, 12, 17], ['z', 6, 12, 17], ['x', -17, 8, 20], ['z', 8, -17, -12], ['z', 20, -17, -12]],
      doors: [door(-18, 12, 'x', 'doorsteel', -1, 1), door(-6, 13, 'z', 'doorsteel', -1, 1), door(3, 12, 'x', 'doorsteel', -1, 1), door(14, -12, 'x', 'doorsteel', 1, 1)],
      windows: [[-44, 0, 9.5, 0, 3.9, 'open'], [44, 0, 9.5, 0, 3.9, 'open']],
      lamps: [...lamps([-40, -32, -24, -16, 20, 28, 36], [-6.2, 6.2]), ...lamps([-8, 0, 8], [-6.2, 6.2]), ...lamps([-38, -26, 24, 38], [-10.4, 10.4]), [-18, 14, 0, 1], [-10, 13.4, 0, 1], [0, 14.5, 0, 1], [14, -14.5, 0, 1], [-52, 0, 0, 0], [52, 0, 0, 0]] },
    { base: HALL, floor: HALL, tall: 7.5, roof: STREET, open: EXITS, rects: [[-30, 30, -12, 12, true], [-36, -30, -4, 4, true], [30, 36, -4, 4, true], [-44, -36, 0, 4, true], [36, 44, -4, 0, true], [-20, 28, 12, 20, true], [-20, 20, -18, -12, true]],
      rooms: [room('ticket hall', [-30, 30], [-12, 12], 'station', 'terrazzo'), room('west passage', [-36, -30], [-4, 4], 'station', 'terrazzo'), room('east passage', [30, 36], [-4, 4], 'station', 'terrazzo'), room('west exit', [-44, -36], [0, 4], 'station', 'terrazzo'), room('east exit', [36, 44], [-4, 0], 'station', 'terrazzo'),
        room('staff hall', [-20, -4], [12, 20], 'cream', 'lino'), room('control room', [-4, 8], [12, 20], 'blue', 'lino'), room('office', [8, 18], [12, 20], 'cream', 'lino'), room('washroom', [18, 28], [12, 20], 'wash', 'tiles'), room('newsstand', [-20, -8], [-18, -12], 'cream', 'tiles'), room('cafe', [-8, 8], [-18, -12], 'wine', 'tiles'), room('store', [8, 20], [-18, -12], 'bare', 'slab')],
      walls: [['x', -12, -30, 30], ['x', 12, -30, 30], ['z', -30, -12, 12], ['z', 30, -12, 12], ['x', -4, -36, -30], ['x', 4, -36, -30], ['z', -36, -4, 4], ['x', -4, 30, 36], ['x', 4, 30, 36], ['z', 36, -4, 4], ['x', 0, -44, -36], ['x', 4, -44, -36], ['z', -44, 0, 4], ['x', 0, 36, 44], ['x', -4, 36, 44], ['z', 44, -4, 0],
        ['x', 20, -20, 28], ['z', -20, 12, 20], ['z', -4, 12, 20], ['z', 8, 12, 20], ['z', 18, 12, 20], ['z', 28, 12, 20], ['x', -18, -20, 20], ['z', -20, -18, -12], ['z', -8, -18, -12], ['z', 8, -18, -12], ['z', 20, -18, -12]],
      doors: [door(-18, 12, 'x', 'doorsteel', -1, 1), door(-4, 18, 'z', 'doorwhite', -1, 1), door(8, 18, 'z', 'doorwhite', -1, 1), door(10, 12, 'x', 'doorwhite', -1, 1), door(20, 12, 'x', 'doorwhite', -1, 1), door(-8, -15, 'z', 'doorwhite', -1, 1), door(8, -15, 'z', 'doorwhite', -1, 1), door(18, -12, 'x', 'doorsteel', 1, 1)],
      windows: [[-30, 0, 7.6, 0, 2.7, 'open'], [30, 0, 7.6, 0, 2.7, 'open'], [-36, 2, 3.8, 0, 2.96, 'open'], [36, -2, 3.8, 0, 2.96, 'open'], [2, 12, 6.4, 0.95, 2.3], [-14, -12, 7, 0, 2.5, 'open'], [0, -12, 11, 0, 2.5, 'open']],
      lamps: [...lamps([-26, -18, -10, 10, 18, 26], [-9, -3, 3, 9]), ...lamps([-3, 4], [-9, 9]), [-33, 0, 0, 1], [33, 0, 0, 1], [-17, 15, 0, 1], [-8, 16, 0, 1], [2, 16, 0, 1], [13, 16, 0, 1], [23, 16, 0, 1], [-14, -15, 0, 1], [0, -15, 0, 1], [14, -15, 0, 1]] },
  ],
  stairs: [
    ...DOWNS.map(([x, d, z]) => ({ at: [x + d * DOWN, z], along: 'x', y0: 0, n: 26, rise: RISE, run: RUN, w: WIDE, way: -d, look: 'granite', side: 'station' })), { at: [-8.4 - DOWN, 14.7], along: 'x', y0: 0, n: 26, rise: RISE, run: RUN, w: 2.1, way: 1, look: 'steel' },
    { at: [-36, 0.08], along: 'x', y0: HALL, n: 26, rise: RISE, run: RUN, w: 3.84, way: -1, look: 'granite' }, { at: [36, -3.92], along: 'x', y0: HALL, n: 26, rise: RISE, run: RUN, w: 3.84, way: 1, look: 'granite' },
    ...[-43.6, 42.4].map(x => ({ at: [x, 1.5 - EDGE], y0: PIT, n: 5, rise: -PIT / 5, run: 0.3, w: 1.2, way: -1, look: 'steel' })), // out of the track bed, at both ends
  ],
  rails: [
    ...DOWNS.flatMap(([x, d, z]) => { const e = x + d * 7.6; return [[x, HALL, z, e, HALL, z], [x, HALL, z + WIDE, e, HALL, z + WIDE], [e, HALL, z, e, HALL, z + WIDE], [x, HALL, z, x + d * DOWN, 0, z], [x, HALL, z + WIDE, x + d * DOWN, 0, z + WIDE]]; }),
    [-4, HALL, -4, 6, HALL, -4], [-4, HALL, 4, 6, HALL, 4], [-4, HALL, -4, -4, HALL, 4], [6, HALL, -4, 6, HALL, 4], [-15.6, HALL, 14.6, -8.3, HALL, 14.6], [-15.6, HALL, 14.6, -15.6, HALL, 16.9], [-15.6, 0, 14.6, -8.3, HALL, 14.6],
    // the ticket line on both sides: fences with gaps between them
    ...[-21, 21].flatMap(x => [[-12, -10.7], [-5.3, -2.7], [2.7, 5.3], [10.7, 12]].map(([a, b]) => [x, HALL, a, x, HALL, b])),
  ],
  columns: [...grid([-40, -32, -24, 24, 32, 40], [-6, 6], (x, z) => [x, z, 0, 4.2, 0.26]), ...grid([-36, -28, -20, -12, 12, 20, 28, 36], [0], (x, z) => [x, z, PIT, 4.2, 0.24]), ...grid([-26, -16, 11, 26], [-6, 6], (x, z) => [x, z, HALL, 7.5, 0.28])],
  boxes: [
    ...[-21, 0, 21].map(x => ['steel', x - 0.35, x + 0.35, -0.06, 0.02, 2.55, 3.45]), // a plate between the cars
    ...TREES.map(([x, z]) => ['granite', x - 1.1, x + 1.1, STREET, STREET + 0.62, z - 1.1, z + 1.1]),
    ...Array.from({ length: 11 }, (_, i) => ['bare', -40.2 + i * 8, -39.8 + i * 8, 3.86, 4.2, -12, 12, false]).filter(b => b[1] < -14.5 || b[1] > 16.5), // beams under the platform ceiling
    ...[-1, 1].flatMap(s => [['white', -44, 44, 0, 0.012, s > 0 ? EDGE - 0.08 : -EDGE - 0.02, s > 0 ? EDGE + 0.02 : 0.08 - EDGE, false]]), // white line on the edge
    // street level: low walls around both entrances
    ...EXITS.flatMap(([a, b, c, d]) => { const w = a < 0; return [['granite', a, b + 0.35, STREET, STREET + 1.05, c - 0.35, c], ['granite', a, b + 0.35, STREET, STREET + 1.05, d, d + 0.35], ...(w ? [['granite', b, b + 0.35, STREET, STREET + 1.05, c, d]] : [])].map(q => w ? q : [q[0], a - 0.35, q[1] === a ? b : q[2], ...q.slice(3)]).concat(w ? [] : [['granite', a - 0.35, a, STREET, STREET + 1.05, c, d]]); }),
    // counters: newsstand, cafe, ticket window, control room
    ['walnut', -17, -11, HALL, HALL + 0.95, -12.9, -12.3], ['marble', -17.1, -10.9, HALL + 0.95, HALL + 1, -13, -12.2], ['trim', -4.5, 3.5, HALL, HALL + 1, -15.6, -14.9], ['marble', -4.6, 3.6, HALL + 1, HALL + 1.05, -15.7, -14.8], ['trim', -5, 4, HALL, HALL + 0.9, -17.9, -17.3], ['steel', -5, 4, HALL + 0.9, HALL + 0.94, -17.9, -17.25],
    ['console', -1.4, 5.4, HALL, HALL + 0.8, 12.5, 13.3], ['console', -1.4, 5.4, HALL + 0.8, HALL + 0.92, 12.5, 12.75],
    ['console', -4.6, 4.6, 0, 1.9, 16.2, 16.9], ['steel', -5.8, -5.2, 0, 2.1, 14.6, 16.8], // switchboards
  ],
};
STATION.doors = STATION.levels.flatMap(l => l.doors.map(d => ({ ...d, floor: l.floor }))); STATION.rooms = STATION.levels.flatMap(l => l.rooms.map(r => ({ ...r, floorY: l.floor })));
const CARS = [-31.5, -10.5, 10.5, 31.5]; STATION.bulbs = CARS.flatMap(x => [-8, -4.8, -1.6, 1.6, 4.8, 8].map(d => [x + d, 2.35, 3])); // the lamps inside the train

const under = STATION.levels.flatMap(l => l.rects), inside = (x, z) => under.some(([a, b, c, d]) => x >= a && x <= b && z >= c && z <= d);
const put = (y, list) => list.map(([n, x, z, turn = 0, size = 1, up = 0]) => [n, x, z, turn, size, y + 0.02 + up, true]);
const row = (name, x, z, dx, dz, n, turn) => Array.from({ length: n }, (_, i) => [name, x + dx * i, z + dz * i, turn]);
const zone = y => y > 8.6 ? 2 : y > 4.3 ? 1 : 0; // street, ticket hall, platforms
const hide = (eye, at) => { // from one floor you only see parts of the others: don't draw the rest
  const a = zone(eye.y), b = zone(at.y), x = Math.abs(eye.x); if (a === b) return false;
  if (a === 2) return b === 0 || Math.hypot(x - 40, eye.z + Math.sign(eye.x) * 2) > 26; if (a === 1) return b === 2 ? x < 29 : x > 36; return b === 2 || Math.abs(at.x) > 22;
};
export const METRO = hills => {
  const land = (x, z) => { const r = Math.max(Math.abs(x), Math.abs(z)), t = Math.min(1, Math.max(0, (r - 120) / 300)); return STREET + t * t * (3 - 2 * t) * hills(x * 0.006, z * 0.006) * 60; };
  return {
    height: (x, z) => inside(x, z) ? 0 : land(x, z), bed: land, metro: true, street: STREET, holes: EXITS, building: STATION, hide,
    inner: 90, reach: [-700, 700, -700, 700], nav: 62, gravel: [0, 0, 70, 70], yard: 'paving', plants: 0, spawn: [-20, 19, 60], core: [-20, 19], field: [-61, 61, -28, 28],
    sun: [38, 128], light: 5.8, env: 0.42, back: 0.6, sky: { cover: 0.5, density: 0.46 }, fog: [0x9fa9b3, 0.0032],
    roads: [[0, 24, 9, 150, 90], [0, -24, 9, 150, 90]],
    props: [
      ...CARS.map(x => ['subcar', x, 3, 90, 1, 0, true]), ['subdoor', 31.5, 3, 90, 1, 0, true], ['subdoor', -31.5, 3, 270, 1, 0, true],
      // platforms
      ...put(0, [['platbench', -36, 11.2], ['platbench', -28, 11.2], ['platbench', 26, 11.2], ['platbench', 36, 11.2], ['platbench', -34, -11.2, 180], ['platbench', -26, -11.2, 180], ['platbench', 28, -11.2, 180], ['platbench', 38, -11.2, 180],
        ['soda1', -22.4, 11.3], ['soda2', -21.2, 11.3], ['soda2', 23.4, -11.3, 180], ['trash', -31.4, 11.4], ['trash', 32, -11.4, 90], ['trash', 21.4, 11.3, 40], ['woodbox', 40, 10.8, 10], ['woodbox', 41.1, 10.9, 80, 0.86], ['pallet', -40.6, -10.8, 20], ['barrel', 41.6, -10.9], ['cabinet', 22.5, 11.6, 90],
        ['generator', 0.5, 14.4, 90, 0.9], ['workbench', 17.4, -16.3, 0], ['cabinet', 9, -13.4, 0], ['cabinet', 9, -14.4, 0], ['pallet', 12, -16, 10], ['barrel', 19.2, -13], ['milcrate', 11.8, -15.8, 90, 1, 0.14], ['barrel', -19.2, 16.2], ['pallet', -13.8, 13.2, 90, 0.8]]),
      ...put(PIT, [['barrel', 24, -1.2], ['pallet', -24, -3.6, 80], ['trash', 9, -4, 30]]),
      // ticket hall
      ...put(HALL, [...[-21, 21].flatMap(x => [-10, -8, -6, 6, 8, 10].map(z => ['turnstile', x, z, x < 0 ? 90 : 270])), ['ticketer', -29.4, 6.2, 90], ['ticketer', -29.4, 7.4, 90], ['ticketer', -29.4, 8.6, 90], ['ticketer', 29.4, -6.2, 270], ['ticketer', 29.4, -7.4, 270], ['payphone', -27, 11.72, 180, 1, 1.05], ['payphone', -26, 11.72, 180, 1, 1.05], ['payphone', 25, -11.72, 0, 1, 1.05],
        ['cctv', -29.6, 5, 0, 1, 2.45], ['cctv', 29.6, -5, 180, 1, 2.45], ['cctv', -7, 11.6, 90, 1, 2.45], ['cctv', 12, -11.6, 270, 1, 2.45], ['soda1', -24.6, -11.3, 180], ['soda2', -23.2, -11.3, 180], ['platbench', -12, 1.4, 0], ['platbench', -12, -1.4, 180], ['platbench', 13, 1.4, 0], ['platbench', 13, -1.4, 180], ['trash', -28.8, -10.9], ['trash', 28.9, 10.9, 60], ['trash', 9.4, 11.4], ['paperbox', -10.4, -12.7, 0], ['paperbox', -29.5, -5.4, 90],
        ['fridge', -19.4, -17.4], ['bookcase', -15, -17.6], ['bookcase', -13.6, -17.6], ['bookcase', -12.2, -17.6], ['cabinet', -9, -17.2, 90], ['fridge', 5.4, -17.4], ['fridge', 6.6, -17.4], ['dtable', -6.9, -13.3], ['dtable', 5.8, -13.2, 20], ['stool', -2.8, -14.3, 180], ['stool', -1, -14.3, 170], ['stool', 1, -14.3, 190],
        ['woodbox', 10, -17, 10], ['woodbox', 11.1, -17.1, 80, 0.86], ['woodbox', 10.2, -17, 40, 0.7, 1], ['pallet', 14, -17, 5], ['cabinet', 19.3, -16.6, 180], ['cabinet', 19.3, -15.6, 180],
        ['cabinet', -19.4, 18.6, 0], ['cabinet', -19.4, 17.6, 0], ['couch', -8, 19.2, 180], ['dtable', -5.6, 14.4, 90], ['chair', 0.8, 14.2, 180], ['chair', 3.4, 14.2, 160], ['cabinet', 7.4, 14, 180], ['radio', 4.6, 12.9, 180, 0.8, 0.8], ['desk', 12, 16, 0], ['desk', 15.4, 18.6, 180], ['bookcase', 17.5, 15, 270], ['chair', 12, 17.2, 180], ['safe', 8.8, 13.4, 0, 0.9], ['toilet', 27.4, 14, 180], ['toilet', 27.4, 16, 180], ['toilet', 27.4, 18, 180], ...[15, 16.2, 17.4].map(z => ['sink', 18.45, z, 0, 1, 0.56])]),
      // the street
      ...[...row('tower', -61, 41, 13.6, 0, 10, 90), ...row('tower', -61, -41, 13.6, 0, 10, 270), ...row('tower', -72, -28, 0, 13.6, 5, 0), ...row('tower', 72, -28, 0, 13.6, 5, 180),
        ['sedan', -24, 21.6, 90], ['taxi', -10, 21.6, 90], ['taxi', 6, 26.4, 270], ['police', -48, 13, 60], ['police', 20, 21.5, 82], ['wreck1', 34, 25.6, 100], ['taxi', 30, -21.7, 90], ['pickup', -26, -26.2, 92], ['wreck2', 4, -22, 70], ['truck', -46, -22, 86], ['police', 48, -13.5, 200],
        ...row('jersey', -52, 21, 0, 2.4, 3, 0), ...row('jersey', 55, 21, 0, 2.4, 3, 0), ...row('jersey', 56, -26.6, 0, 2.4, 3, 0), ['container', 10, 5, 90], ['container', 12.8, 6, 84], ['generator', 14, -3, 0], ['trash', -34.8, -1.4], ['trash', 34.6, 1.2, 40], ['paperbox', -35, 5.6, 0], ['paperbox', -34.3, 5.6, 0], ['paperbox', 35, -5.7, 180], ['dumpster', -14, -12, 0], ['sandbagpile', -30, -8, 30], ['sandbagpile', 26, 9, 100], ['woodbox', 24, -8, 20], ['woodbox', 25.1, -8.2, 100, 0.86], ...TREES.map(([x, z], i) => ['pine', x, z, i * 70, 0.42 + (i * 7 % 5) * 0.035]), ...[[-24, 12.4, 180], [-12, 13.4, 180], [24, 14, 180], [-16, -14.4, 0], [3, -14.4, 0], [19, -14, 0], [-20, 2.2, 0], [0, 4.2, 0]].map(([x, z, t]) => ['platbench', x, z, t]), ['jersey', -30, 4, 0], ['jersey', -30, 1.6, 8], ['jersey', 31, -5, 0], ['jersey', 31, -2.6, 350], ['woodbox', -14, 5, 20], ['sandbagpile', 16, -8, 70], ['barrel', -24.6, -5], ['pallet', 4, -9, 40], ['barrel', 15.5, -4.4], ['barrel', 15.9, -3.6],
        ['streetlight', -40, 18.6, 90], ['streetlight', -16, 18.6, 90], ['streetlight', 16, 21, 90], ['streetlight', 40, 18.6, 90], ['streetlight', -40, -18.6, 270], ['streetlight', -24, -18.8, 270], ['streetlight', 24, -18.8, 270], ['streetlight', 40, -18.6, 270], ['pole', -56, 29.6, 0], ['pole', 28, 29.6, 0], ['pole', -20, -29.6, 0]].map(([n, x, z, turn = 0, size = 1]) => [n, x, z, turn, size, land(x, z), true]),
    ],
    posts: [], heart: [0, 0], exit: [-24, 21.6],
  };
};

// ---------- Everything only a station has: rails, signs, posters, light tubes ----------
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const write = (g, text, x, y, size, color, align = 'center', weight = 700) => { g.fillStyle = color; g.font = `${weight} ${size}px Helvetica, Arial, sans-serif`; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(text, x, y); };
const TILES = 4; // the picture with all signs and posters is cut into 4 x 4 squares
const ART = [
  g => { g.fillStyle = '#12306b'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#fff'; g.fillRect(0, 60, 512, 6); g.fillRect(0, 190, 512, 6); write(g, 'Harbor Street', 256, 128, 74, '#fff'); }, // 0: station name (top 256 rows are used)
  g => { g.fillStyle = '#111'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#f6c419'; g.fillRect(24, 40, 92, 92); write(g, '↑', 70, 88, 84, '#111'); write(g, 'Exit A', 140, 66, 50, '#fff', 'left'); write(g, 'Harbor St, Dock Rd', 140, 112, 32, '#cfd3d6', 'left', 500); }, // 1
  g => { g.fillStyle = '#111'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#f6c419'; g.fillRect(396, 40, 92, 92); write(g, '↑', 442, 88, 84, '#111'); write(g, 'Exit B', 372, 66, 50, '#fff', 'right'); write(g, 'Market Square', 372, 112, 32, '#cfd3d6', 'right', 500); }, // 2
  g => { g.fillStyle = '#111'; g.fillRect(0, 0, 512, 512); for (const [x, c, n] of [[76, '#c8382c', '4'], [186, '#2c7ac8', 'C']]) { g.fillStyle = c; g.beginPath(); g.arc(x, 86, 46, 0, 7); g.fill(); write(g, n, x, 90, 62, '#fff'); } write(g, 'To trains ↓', 250, 88, 46, '#fff', 'left'); }, // 3
  g => { g.fillStyle = '#e9e4d8'; g.fillRect(0, 0, 512, 512); const L = [['#c8382c', [[40, 90], [180, 90], [270, 200], [470, 200]]], ['#2c7ac8', [[60, 420], [160, 300], [300, 300], [440, 120]]], ['#2f9a52', [[250, 40], [250, 470]]], ['#e2992a', [[40, 240], [200, 380], [470, 400]]]]; g.lineWidth = 12; g.lineJoin = 'round'; for (const [c, p] of L) { g.strokeStyle = c; g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); for (const [x, y] of p) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill(); g.lineWidth = 4; g.strokeStyle = '#222'; g.stroke(); g.lineWidth = 12; g.strokeStyle = c; } } write(g, 'City Transit Map', 256, 494, 30, '#222'); }, // 4
  g => { const s = g.createLinearGradient(0, 0, 0, 512); s.addColorStop(0, '#0b2742'); s.addColorStop(1, '#d96f32'); g.fillStyle = s; g.fillRect(0, 0, 512, 512); g.fillStyle = '#f7d9a0'; g.beginPath(); g.arc(256, 330, 90, 0, 7); g.fill(); g.fillStyle = '#081726'; g.beginPath(); g.moveTo(0, 400); g.lineTo(140, 300); g.lineTo(230, 390); g.lineTo(360, 260); g.lineTo(512, 410); g.lineTo(512, 512); g.lineTo(0, 512); g.fill(); write(g, 'GO FURTHER', 256, 90, 66, '#fff'); write(g, 'Northline sleeper trains', 256, 146, 30, '#ffe9c8', 'center', 500); }, // 5
  g => { g.fillStyle = '#efe9dc'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#5a2d18'; g.beginPath(); g.ellipse(256, 300, 130, 44, 0, 0, 7); g.fill(); g.fillStyle = '#f8f5ee'; g.fillRect(126, 300, 260, 110); g.beginPath(); g.ellipse(256, 410, 130, 44, 0, 0, 7); g.fill(); g.fillStyle = '#3c1c0e'; g.beginPath(); g.ellipse(256, 300, 112, 34, 0, 0, 7); g.fill(); write(g, 'Mill & Ember', 256, 90, 62, '#5a2d18'); write(g, 'coffee roasted on Dock Road', 256, 146, 28, '#7c4a2e', 'center', 500); }, // 6
  g => { g.fillStyle = '#c9252b'; g.fillRect(0, 0, 512, 512); write(g, 'STAND', 256, 110, 96, '#fff'); write(g, 'BEHIND', 256, 220, 96, '#fff'); write(g, 'THE LINE', 256, 330, 96, '#fff'); g.fillStyle = '#ffd31a'; g.fillRect(0, 420, 512, 40); }, // 7
  g => { g.fillStyle = '#0f3d3a'; g.fillRect(0, 0, 512, 512); g.strokeStyle = '#8fe0c8'; g.lineWidth = 5; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(256, 340, 30 + i * 22, Math.PI, 0); g.stroke(); } write(g, 'NIGHT ORCHESTRA', 256, 84, 50, '#e9fff7'); write(g, 'Harbor Hall, every Friday', 256, 440, 32, '#8fe0c8', 'center', 500); }, // 8
  g => { g.fillStyle = '#f2b81f'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#141414'; for (let i = -1; i < 9; i++) { g.beginPath(); g.moveTo(i * 80, 380); g.lineTo(i * 80 + 40, 380); g.lineTo(i * 80 + 90, 512); g.lineTo(i * 80 + 50, 512); g.fill(); } write(g, 'DANGER', 256, 130, 104, '#141414'); write(g, 'Live rail. Keep off the tracks', 256, 250, 34, '#141414'); }, // 9
];
export async function makeMetro(map, group, solid) {
  const dark = new THREE.MeshStandardMaterial({ color: 0x3a342e, roughness: 0.55, metalness: 0.7 }), add = (g, m, shade = true) => { const o = new THREE.Mesh(g, m); o.castShadow = shade; o.receiveShadow = true; group.add(o); return o; }, box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  // rails with shiny tops, the power rail and wooden ties
  const lines = [-3, 3].flatMap(z => [-0.75, 0.75].map(o => z + o)); add(mergeGeometries([...lines.map(z => box(119.6, 0.13, 0.07, 0, PIT + 0.17, z)), ...lines.map(z => box(119.6, 0.02, 0.15, 0, PIT + 0.11, z)), ...[-4.35, 4.35].map(z => box(119.6, 0.1, 0.12, 0, PIT + 0.22, z))]), dark);
  add(mergeGeometries(lines.map(z => new THREE.PlaneGeometry(119.6, 0.045).rotateX(-Math.PI / 2).translate(0, PIT + 0.2365, z))), new THREE.MeshStandardMaterial({ color: 0xb9bcc0, roughness: 0.22, metalness: 1 }), false);
  const wood = new THREE.MeshStandardMaterial({ map: await tex('planks', 1), normalMap: await tex('planks_n'), color: 0x5b5048, roughness: 0.95 }), ties = new THREE.InstancedMesh(box(0.24, 0.12, 2.5, 0, PIT + 0.05, 0), wood, 320), m = new THREE.Matrix4(); for (let i = 0; i < 320; i++) ties.setMatrixAt(i, m.makeTranslation((i % 160) * 0.75 - 59.6, 0, i < 160 ? -3 : 3)); ties.receiveShadow = true; ties.computeBoundingSphere(); group.add(ties);
  // yellow strip with bumps along the platform edge
  const bumps = canvas(64, 64, g => { g.fillStyle = '#d3a31c'; g.fillRect(0, 0, 64, 64); for (const [x, y] of [[16, 16], [48, 16], [16, 48], [48, 48]]) { const s = g.createRadialGradient(x - 3, y - 3, 1, x, y, 11); s.addColorStop(0, '#ffdd62'); s.addColorStop(0.7, '#d9a81f'); s.addColorStop(1, '#7c5c0c'); g.fillStyle = s; g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill(); } }); bumps.wrapS = bumps.wrapT = THREE.RepeatWrapping; bumps.repeat.set(88 / 0.12, 4); const strip = new THREE.MeshStandardMaterial({ map: bumps, roughness: 0.75 }); rough(strip);
  add(mergeGeometries([-1, 1].map(s => new THREE.PlaneGeometry(88, 0.48).rotateX(-Math.PI / 2).translate(0, 0.008, s * (EDGE + 0.27)))), strip, false);
  // light tubes under the ceilings: a tin housing and two glowing tubes
  const spots = map.building.levels.flatMap(L => L.lamps.map(l => [...l, L.tall])), tin = new THREE.InstancedMesh(box(1.9, 0.07, 0.34, 0, -0.035, 0), new THREE.MeshStandardMaterial({ color: 0xbfc3c2, roughness: 0.5 }), spots.length), lit = spots.filter(s => s[3]), glow = new THREE.InstancedMesh(mergeGeometries([-0.08, 0.08].map(z => new THREE.CylinderGeometry(0.018, 0.018, 1.76, 8).rotateZ(Math.PI / 2).translate(0, -0.085, z))), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf4fbff, emissiveIntensity: 5 }), lit.length);
  spots.forEach(([x, z, , , y], i) => tin.setMatrixAt(i, m.makeTranslation(x, y, z))); lit.forEach(([x, z, , , y], i) => glow.setMatrixAt(i, m.makeTranslation(x, y, z))); for (const o of [tin, glow]) { o.computeBoundingSphere(); group.add(o); }
  for (const z of [3 - 0.86, 3 + 0.86]) add(mergeGeometries(CARS.map(x => box(18.6, 0.02, 0.09, x, 2.42, z))), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf4fbff, emissiveIntensity: 3.2 }), false);
  // signs and posters: one picture, many flat pieces
  const art = canvas(2048, 2048, g => ART.forEach((f, i) => { g.save(); g.translate((i % TILES) * 512, Math.floor(i / TILES) * 512); g.beginPath(); g.rect(0, 0, 512, 512); g.clip(); f(g); g.restore(); })), flat = [], frames = [];
  const sign = (n, w, h, x, y, z, turn, part = 1) => { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv, u0 = (n % TILES) / TILES, v0 = 1 - Math.floor(n / TILES) / TILES; for (let i = 0; i < 4; i++) uv.setXY(i, u0 + uv.getX(i) / TILES, v0 - (1 - uv.getY(i)) * part / TILES); flat.push(g.rotateY(turn * Math.PI / 180).translate(x, y, z)); };
  const back = (w, h, d, x, y, z) => frames.push(box(w, h, d, x, y, z)), wall = 11.9;
  for (const s of [-1, 1]) { const t = s > 0 ? 180 : 0, z = s * wall; for (const x of [-38, -23, 24, 38]) { if (s > 0 && x === -23) continue; sign(0, 3.2, 1.6, x, 2.7, z, t, 0.5); back(3.26, 1.66, 0.03, x, 2.7, z + s * 0.02); } [[-42, 7], [-33.5, 5], [-30.6, 4], [31, 6], [34, 8], [42, 9], [28.4, 4], [-13, 6], [-2, 5], [7, 8]].forEach(([x, n]) => { if (s < 0 && x === 7 || s > 0 && (x === -2 || x === -13)) x += s < 0 ? -2 : 1.5; sign(s < 0 ? [7, 6, 5, 8, 4, 9][n - 4] ?? n : n, 1.3, 1.3, x, 1.95, z, t); back(1.38, 1.38, 0.03, x, 1.95, z + s * 0.02); }); }
  for (const [x, z, y, n] of [[-26, 0, HALL + 2.6, 1], [-17, 0, HALL + 2.6, 1], [26, 0, HALL + 2.6, 2], [17, 0, HALL + 2.6, 2], [-24.4, 0, HALL + 2.6, 3], [24.4, 0, HALL + 2.6, 3]]) { const out = n === 3 ? Math.sign(x) : -Math.sign(x); sign(n, 2.2, 0.75, x + out * 0.035, y, z, out > 0 ? 90 : 270, 0.34); sign(n === 3 ? x > 0 ? 2 : 1 : 3, 2.2, 0.75, x - out * 0.035, y, z, out > 0 ? 270 : 90, 0.34); back(0.06, 0.8, 2.26, x, y, z); }
  for (const [x, , z] of [[-14, 1, 8.6], [16, -1, 8.6], [-14, 1, -8.6], [16, -1, -8.6]]) { const o = Math.sign(x); sign(3, 1.9, 0.65, x + o * 0.3, HALL + 2.55, z, o > 0 ? 90 : 270, 0.34); back(0.06, 0.7, 1.96, x + o * 0.265, HALL + 2.55, z); }
  for (const [x, z, t, n] of [[-24, 11.9, 180, 4], [-22.4, 11.9, 180, 6], [24, 11.9, 180, 8], [26, 11.9, 180, 4], [-26.4, -11.9, 0, 5], [23, -11.9, 0, 4], [27, -11.9, 0, 7]]) { sign(n, 1.4, 1.4, x, HALL + 1.7, z, t); back(1.48, 1.48, 0.03, x, HALL + 1.7, z + (t ? 0.02 : -0.02)); }
  add(mergeGeometries(flat), new THREE.MeshStandardMaterial({ map: art, roughness: 0.4, emissive: 0xffffff, emissiveMap: art, emissiveIntensity: 0.12 }), false); add(mergeGeometries(frames), new THREE.MeshStandardMaterial({ color: 0x1d2023, roughness: 0.4, metalness: 0.7 }));
  // the red lamps deep in the tunnels, and a green globe on a post at each street entrance
  add(mergeGeometries([-59.7, 59.7].map(x => new THREE.SphereGeometry(0.09, 14, 10).translate(x, 1.6, -4.2))), new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff1a08, emissiveIntensity: 6 }), false);
  const posts = [[-44.3, -0.6], [-44.3, 4.6], [44.3, 0.6], [44.3, -4.6]]; add(mergeGeometries(posts.map(([x, z]) => new THREE.CylinderGeometry(0.05, 0.07, 2.5, 12).translate(x, STREET + 1.25, z))), new THREE.MeshStandardMaterial({ color: 0x14372a, roughness: 0.5, metalness: 0.4 })); add(mergeGeometries(posts.map(([x, z]) => new THREE.SphereGeometry(0.19, 20, 14).translate(x, STREET + 2.65, z))), new THREE.MeshStandardMaterial({ color: 0x1d8f56, roughness: 0.25, emissive: 0x1a9a58, emissiveIntensity: 0.9 }));
  for (const [x, z] of posts) solid.push(plain(new THREE.CylinderGeometry(0.09, 0.09, 2.7, 6).translate(x, STREET + 1.35, z))); for (const z of lines) solid.push(plain(box(119.6, 0.24, 0.1, 0, PIT + 0.12, z)));
  return [];
}
const plain = g => { const o = g.toNonIndexed(); o.deleteAttribute('uv'); o.deleteAttribute('normal'); return o; };
