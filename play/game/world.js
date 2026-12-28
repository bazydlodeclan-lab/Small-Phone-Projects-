// Builds each map: sky, ground, buildings, collision and the walking grid used by enemies
import { MOON, nightSky, moonDisc, stars } from './night.js';
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshBVH } from 'three-mesh-bvh';
import { load, tex, forget, clamp, lerp, smooth } from './core.js';
import { daylight, lit, rough } from './light.js';
import { Herds } from './lod.js';
import { makeSea } from './sea.js';
import { makeBuilding, OFFICE } from './building.js';
import { ESTATE } from './estate.js';
import { VALLEY } from './valley.js';
import { DESERT } from './desert.js';
import { METRO, makeMetro } from './metro.js';
import { SHIP, makeShip, shutbox } from './ship.js';
import { AIRPORT, makeAirport } from './airport.js';
import { FIELD, pave } from './field.js';
import { STRIP } from './strip.js';
import { BOWL } from './bowl.js';
import { ISLAND } from './island.js';
import { MeshoptSimplifier } from '../vendor/addons/libs/meshopt_simplifier.module.js';
import { WOODS } from './woods.js';
import { TOWN, town, streets } from './town.js';
import { tiles, paths, wood, lawn, Along } from './wide.js';

// ---------- Smooth random hills ----------
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
const hills = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1, y * 2.1) * 0.28 + noise(x * 4.3, y * 4.3) * 0.17;

// ---------- The three maps. Each prop is [name, x, z, turn in degrees, size] ----------
const row = (name, x, z, dx, dz, n, turn, size) => Array.from({ length: n }, (_, i) => [name, x + dx * i, z + dz * i, turn, size]);
// a pile of wooden boxes: two on the ground, one on top
const stack = (x, z, turn) => { const a = turn * Math.PI / 180, at = (u, v) => [x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a)]; return [['woodbox', ...at(0, 0), turn], ['woodbox', ...at(1.08, 0.1), turn + 96, 0.86], ['woodbox', ...at(0.2, 0.04), turn + 14, 0.72, 0.99], ['milbox', ...at(0.1, 1.1), turn + 4]]; };
// things inside a building, placed from its middle: [name, right, forward, turn, size, floor height]
const inside = (x, z, turn, list) => { const a = turn * Math.PI / 180; return list.map(([n, u, v, t = 0, size = 1, y = 0.3]) => [n, x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a), turn + t, size, y]); };
const FLATS = [
  [['dtable', 7.6, -1.8, 90], ['couch', -5.5, 2.6, 90], ['cabinet', 3.3, 3.3, 270], ['cabinet', 3.3, 2.8, 270], ['fridge', -5.7, -5.6, 0], ['trash', 2.6, -5.3, 40], ['mattress', 2.7, -5.2, 0, 1, 3.6], ['mattress', 2.7, -3.9, 4, 1, 3.6], ['milbox', 9.3, -3.2, 90, 1, 3.6], ['woodbox', -5.6, 3.2, 8, 0.9, 3.6], ['couch', 7, 0.2, 180, 1, 3.6], ['woodbox', 2.9, 3, 20, 1, 6.9], ['milbox', -4.9, -5.6, 5, 1, 6.9]],
  [['woodbox', 9.2, -0.1, 12], ['woodbox', 8, 0, 80, 0.8], ['pallet', 6.4, -3, 30], ['milbox', 3.1, 3.3, 100], ['couch', 1.9, -5.4, 0], ['fridge', -5.7, 3.5, 90], ['trash', -5.4, 1.9, 0], ['dtable', -3.6, -4.2, 0, 1, 3.6], ['cabinet', 9.5, 0.1, 180, 1, 3.6], ['mattress', 8.6, -3.1, 90, 1, 3.6], ['mattress', 0, 5.6, 90, 1, 6.9], ['woodbox', 9.2, -3, 0, 1, 6.9]],
];
const NEST = [['sandbags', 0, 1.9, 90, 1, 0], ['sandbags', 1.95, 0.35, 0, 1, 0], ['sandbags', -1.95, 0.35, 180, 1, 0]]; // open at the back
const DUG = [[-19, 16, 3.55, 3.4], [19, 16, 3.65, 3.4], [-8, 15, 3.3, 2.6], [9.5, 14.5, 3.3, 2.6], [-30, 14, 3.4, 2.6], [29.5, 13, 3.4, 2.6]];
const HOUSE = [['dtable', 1.3, -0.6, 0, 1, 0.45], ['cabinet', 3.1, -2.1, 0, 1, 0.45], ['couch', 1.4, 1.9, 180, 1, 0.45], ['mattress', -4.9, 0, 90, 1, 0.45], ['fridge', -5.1, -1.9, 0, 1, 0.45]];
const big = {};
const MAPS = {
  range: {
    height(x, z) {
      const lane = smooth(-z, 60, 400) * (hills(x * 0.006, z * 0.006) - 0.4) * 26;
      const side = smooth(Math.abs(x), 45, 260) * hills(x * 0.008, z * 0.008) * 70;
      const level = 1 - (1 - smooth(Math.abs(x - STRIP.x), 17, 36)) * (1 - smooth(-z, 350, 430)); // the runway is flat
      return (lane * smooth(Math.abs(x), 6 + Math.abs(z) * 0.02, 60 + Math.abs(z) * 0.05) + side) * level * smooth(Math.hypot(x, Math.max(z, 0)), 14, 60) + smooth(-z, 1650, 1950) * 90 + smooth(z, 60, 300) * 40;
    },
    inner: 70, reach: [-1700, 1700, -2600, 1700], nav: 45, track: 420, air: 1500, gravel: [0, 2, 22, 12], spawn: [0, 4, 0], walls: [[0.16, 2.5, 10.2, -4.36, 1.25, 3.35], [1.9, 0.76, 0.9, 4.3, 0.39, -4.2], [1.9, 0.76, 0.9, 7, 0.39, -5.4]],
    sun: [44, 62], light: 7, env: 0.3, back: 0.62, plants: 420, sky: { cover: 0.35, density: 0.35 }, fog: [0x9db4c8, 0.0002],
    props: [
      ...row('hesco', -21, -4.5, 1.55, 0, 7, 0), ...row('hesco', 11.7, -4.5, 1.55, 0, 7, 0),
      ['truck', -15, 10, 70], ['shack', -7, 11, 180], ['generator', -3, 11, 20], ['ammobox', -3.2, -3.4, 90], ['ammobox', 3.4, 1, 90], ['ammobox', 3.4, 2.2, 88],
      ['container', 32, -8, 0], ['container', 32, -16, 90], ['container', 40, -20, 0], ['container', 46, -9, 90], ['shack', 38, -12, 90], ['jersey', 27, -12, 0], ...stack(36, -5, 30), ['barrel', 29.5, -13, 0], ['barrel', 30, -13.7, 40],
      ...row('jersey', -9, -10.5, 6, 0, 4, 90),
    ],
  },
  compound: {
    height(x, z) {
      const r = Math.max(Math.abs(x) * 0.92, Math.abs(z));
      const ridge = 30 * Math.exp(-(((z - 195) / 45) ** 2)) * (0.75 + 0.35 * hills(x * 0.02, z * 0.02));
      return smooth(r, 66, 170) * (hills(x * 0.012, z * 0.012) * 26 - 4) + ridge * smooth(r, 80, 170) + smooth(r, 300, 760) * hills(x * 0.004, z * 0.004) * 190 + (r < 66 ? 0 : (noise(x * 0.2, z * 0.2) - 0.5) * 0.5 * smooth(r, 66, 90));
    },
    inner: 130, reach: [-950, 950, -950, 950], nav: 88, track: 420, gravel: [0, 0, 50, 44], spawn: [6, 178, 0],
    sun: [26, 238], light: 8.5, env: 0.3, back: 0.6, plants: 650, warm: 1, sky: { cover: 0.3, density: 0.3 }, fog: [0xb9a88c, 0.0009],
    roads: [[0, 72, 7, 90, 0]],
    props: [
      // outer wall with a gate in the south and gaps to sneak in through
      ...row('hesco', -50, 44, 1.55, 0, 29, 0), ...row('hesco', 6, 44, 1.55, 0, 29, 0), ...row('hesco', -50, -44, 1.55, 0, 22, 0), ...row('hesco', -11, -44, 1.55, 0, 40, 0),
      ...row('hesco', -51, -42, 0, 1.55, 24, 0), ...row('hesco', -51, 0, 0, 1.55, 28, 0), ...row('hesco', 51, -42, 0, 1.55, 36, 0), ...row('hesco', 51, 18, 0, 1.55, 17, 0),
      ['plaster', 8, -22, 0], ['house', -30, -26, 90], ['house', 34, 12, 0], ['house', -32, 16, 180], ['shack', 22, 34, 180], ['shack', -14, 32, 0], ['shack', -44, -4, 90], ['shack', 40, -30, 270],
      ['container', -12, 12, 0], ['container', -12, 15.4, 0], ['container', 14, 8, 90], ['container', 42, -8, 90], ['container', -20, -6, 60],
      ['truck', 4, 22, 200], ['truck', -38, 34, 90], ['pickup', -4, -4, 30], ['pickup', 26, -8, 100], ['pickup', 20, 22, 160],
      ...inside(8, -22, 0, FLATS[0]), ...inside(-30, -26, 90, HOUSE), ...inside(34, 12, 0, HOUSE), ...inside(-32, 16, 180, HOUSE), ['wreck1', -13, 60, 50], ['wreck2', 34, 68, 100], ['trash', 39, -26.5, 0], ['dumpster', -37.5, -30, 90], ['pole', -30, 66.5, 0], ['pole', 12, 77, 0], ['pole', 54, 66.5, 0],
      ['sandbagpile', 3.2, 35, 20], ['sandbagpile', -1, -9, 70], ['mattress', -14, 32.6, 0, 1, 0.05], ['mattress', -44.6, -4, 90, 1, 0.05],
      ...inside(0, 36, 0, NEST), ...inside(-4, -10, 180, NEST), ...inside(30, -20, 90, NEST), ['jersey', -3, 50, 70], ['jersey', 3, 54, 110], ['jersey', -3, 60, 80],
      ...stack(-22, 4, 0), ...stack(12, 32, 40), ['woodbox', 26, 2, 90, 1.2], ['pallet', 26 + 1.4, 2 + 0.3, 90 + 20], ['woodbox', -8, -34, 0, 1.2], ['pallet', -8 + 1.4, -34 + 0.3, 0 + 20], ...stack(44, 30, 10), ['generator', -25, -14, 0], ['generator', 20, -6, 90],
      ...[[-24, 5], [-23.3, 5.4], [-24.2, 6], [13, 14], [13.8, 14.3], [38, -4], [2, -9], [-9, 20]].map(([x, z]) => ['barrel', x, z, x * 40]), ['ammobox', 1, 33, 10], ['ammobox', -16, 30, 80], ['ammobox', 24, 32, 0],
      ...[[-20, 24], [16, 16], [-40, 6], [30, 28], [-6, -36], [44, -38], [-46, 40], [60, 60], [-66, 50], [20, 70], [-30, 82], [72, -20]].map(([x, z], i) => ['palm', x, z, i * 67, 0.85 + (i % 4) * 0.12]),
      ['fence', -20, -38, 0], ['fence', 30, 38, 0],
    ],
    posts: [[2, -20], [14, -24], [8, -17]], targetSpots: [[6, -21], [-30, -20], [34, 19], [12, -14]],
    exit: [4, 62], exitProp: ['truck', 8, 66, 180],
  },
  city: {
    height(x, z) { const r = Math.max(Math.abs(x), Math.abs(z)); return smooth(r, 120, 420) * hills(x * 0.006, z * 0.006) * 60; },
    inner: 90, reach: [-700, 700, -700, 700], nav: 70, gravel: [0, 0, 70, 70], yard: 'paving', plants: 130, spawn: [9, 61, 20],
    sun: [34, 128], light: 5.5, env: 0.42, back: 0.6, sky: { cover: 0.55, density: 0.5 }, fog: [0x9fa9b3, 0.0032],
    roads: [[0, 0, 9, 132, 0], [0, -30, 9, 132, 90], [0, 30, 9, 132, 90]],
    props: [
      // tall buildings close the district in on all four sides
      ...row('tower', -61, -72, 13.6, 0, 10, 270), ...row('tower', -61, 73, 13.6, 0, 10, 90), ...row('tower', -72, -61, 0, 13.6, 10, 0), ...row('tower', 72, -61, 0, 13.6, 10, 180),
      ['plaster', -20, -15, 0], ['plaster', -20, 15.5, 180], ['plaster', 20, -15, 0], ['plaster', 21, 44, 180], ['plaster', -46, 44, 0], ['plaster', -20, -45, 180],
      ['house', 22, 14, 0], ['house', -47, -14, 90], ['house', 20, -45, 0], ['house', -18, 46, 180], ['shack', -44, 10, 90], ['shack', 44, -44, 180], ['shack', 40, 10, 270], ['tower', 48, 48, 90], ['tower', -48, -47, 270],
      ['container', 43, -14, 90], ['container', 47, -14, 90], ['container', 51.5, -12, 90], ['container', 45, -6, 0], ['container', 54, 2, 0], ['container', 38, 20, 20], ['container', -52, 20, 90], ['container', -35, 2, 0], ['container', 10, 0, 90], ['container', -10, 0, 0], ['container', -8, -62, 0], ['container', 34, -60, 0],
      ['pickup', 2.6, 40, 92], ['pickup', -2.8, 8, 270], ['pickup', 24, -32.5, 3], ['pickup', -34, 28, 184], ['pickup', 44, 32.5, 356], ['truck', -24, -28, 94], ['truck', 3, -14, 12], ['truck', 54, -27, 80],
      ...row('jersey', -3.6, 48, 2.4, 0.3, 3, 90), ...row('jersey', -1, 22, 2.4, 0.2, 3, 90), ...row('jersey', -4, -22, 2.4, -0.3, 3, 90), ...row('jersey', -3, -50, 2.4, 0, 4, 90), ...row('jersey', 14, -33, 0, 2, 3, 0), ...row('jersey', -13, 27, 0, 2, 3, 0), ...row('jersey', 34, 27, 0, 2, 3, 0), ...row('jersey', -38, -33, 0, 2, 3, 0),
      ...inside(-20, -15, 0, FLATS[0]), ...inside(-20, 15.5, 180, FLATS[1]), ...inside(20, -15, 0, FLATS[1]), ...inside(21, 44, 180, FLATS[0]), ...inside(-46, 44, 0, FLATS[1]), ...inside(-20, -45, 180, FLATS[0]), ...inside(22, 14, 0, HOUSE), ...inside(-47, -14, 90, HOUSE), ...inside(20, -45, 0, HOUSE), ...inside(-18, 46, 180, HOUSE),
      ['streetlight', -5.4, -52, 0], ['streetlight', 5.4, -37, 180], ['streetlight', -5.4, -18, 0], ['streetlight', 5.4, -5, 180], ['streetlight', -5.4, 11, 0], ['streetlight', 5.4, 23, 180], ['streetlight', -5.4, 38, 0], ['streetlight', 5.4, 52, 180], ['streetlight', -50, 24.8, 270], ['streetlight', -27, -24.8, 90], ['streetlight', 27, 24.8, 270], ['streetlight', 50, -24.8, 90],
      ['pole', -40, -35.6, 90], ['pole', 14, -35.6, 90], ['pole', -14, 35.6, 90], ['pole', 40, 35.6, 90], ['wreck1', 1.9, -40, 24], ['wreck2', 32, 29, 82], ['wreck1', -31, -31.5, 100], ['wreck2', -2.2, 57, 200], ['dumpster', -13.6, -20.3, 0], ['trash', -11.6, -20.4, 0], ['dumpster', 26.4, -20.3, 0], ['trash', 28.3, -20.2, 60], ['dumpster', 14.6, 49.4, 180], ['dumpster', -39.6, 38.6, 0], ['trash', -37.8, 38.7, 120], ['trash', -26, 21, 0], ['trash', 40.5, 14.6, 20], ['sandbagpile', 8.4, 25.2, 0], ['sandbagpile', -10.2, -35, 50],
      ...inside(7, 27, 90, NEST), ...inside(-8, -34, 180, NEST), ...inside(32, -26, 0, NEST), ...stack(11, 8, 0), ...stack(-9, -24, 70), ...stack(40, -20, 30), ['woodbox', 34, 2, 0, 1.2], ['pallet', 34 + 1.4, 2 + 0.3, 0 + 20], ['woodbox', -36, 8, 90, 1.2], ['pallet', -36 + 1.4, 8 + 0.3, 90 + 20], ['woodbox', 8, 56, 20, 1.2], ['pallet', 8 + 1.4, 56 + 0.3, 20 + 20], ['generator', 13, 5, 0], ['generator', -34, -8, 90], ['generator', 36, 14, 40],
      ...[[7, 20], [7.7, 20.3], [-7, -20], [-8, 22], [34, -24], [-36, 14], [9, -9], [31, 4], [-6, 55], [48, 12]].map(([x, z]) => ['barrel', x, z, x * 50]), ['fence', 30, 24, 0], ['fence', -44, 0, 0], ['fence', 34, -34, 0], ['ammobox', 8, 29, 30], ['ammobox', -10, -33, 5],
    ],
    posts: [[-20, -12], [20, -13], [-20, 13], [21, 42]],
  },
  beach: {
    height(x, z) {
      const d = 60 + 5 * Math.sin(x * 0.03) + 1.6 * Math.sin(x * 0.11 + 1) - z; // metres inland from the water's edge
      if (d < 0) return Math.max(-9, d * 0.055);
      const gap = [-38, 1, 37].reduce((k, g) => k * (1 - Math.exp(-(((x - g) / 4.5) ** 2))), 1), rough = noise(x * 0.09, z * 0.09);
      const dune = 2.6 * Math.exp(-(((d - 45) / 7.5) ** 2)) * gap * (0.62 + 0.6 * rough) + (noise(x * 0.35, z * 0.35) - 0.5) * 0.22 * smooth(d, 10, 30) * (1 - smooth(d, 52, 60));
      const land = smooth(d, 118, 230) * hills(x * 0.007, z * 0.007) * 95 + smooth(Math.abs(x), 76, 170) * smooth(d, 6, 46) * (6 + hills(x * 0.01 + 5, z * 0.01) * 44);
      let y = 0.055 * Math.min(d, 36) + dune + land;
      for (const [px, pz, py, r] of DUG) { const l = Math.hypot(x - px, z - pz); if (l < r + 3.5) y = lerp(py, y, smooth(l, r, r + 3.5)); } // level spots under the bunkers and sandbag nests
      return y;
    },
    sea: true, tint: { palm: [0.5, 0.52, 0.36], pillbox: [1.12, 1.02, 0.86], palmtall: [1.1, 1.1, 0.9], hedgehog: [0.75, 0.62, 0.52] }, inner: 90, reach: [-900, 900, -900, 1500], nav: 72, gravel: [0, -28, 54, 24], spawn: [2, 56, 0],
    sun: [40, 52], light: 7.6, env: 0.34, back: 0.66, plants: 2600, sky: { cover: 0.38, density: 0.3 }, fog: [0xb4c6d2, 0.0006],
    roads: [[0, -14, 7, 128, 90], [1, 9, 5, 40, 0]],
    props: [
      // down on the sand
      ['zodiac', 5.5, 59.5, 172], ['zodiac', -8, 60.5, 190], ...[[-34, 47], [-26, 50], [-19, 46], [-13, 49], [-6, 45], [10.5, 47.5], [16, 50], [24, 47], [30, 49], [38, 45], [-30, 40], [-19, 39], [5.5, 37], [19, 40], [34, 38]].map(([x, z], i) => ['hedgehog', x, z, i * 67, 1 + (i % 3) * 0.12]),
      ['rowboat', -22, 41, 40], ['fishboat', 13.5, 43, 70], ['rowboat', 29, 34, 200], ['fishboat', -40, 52, 15], ['guardtower', -29, 32, 270], ['container', -2.2, 51.4, 7, 1, -0.35], ['container', 5.2, 51, -9, 1, -0.55], ['container', -13.5, 41.5, 55, 1, -0.4], ['container', 24.5, 40, -48, 1, -0.5], ...stack(1.5, 40.5, 35), ['bchair', -24, 37, 160], ['bchair', -22.3, 36.6, 185], ['bchair', 21, 36, 170], ['trash', -26.5, 28.4, 0],
      ...row('pier', 47, 50, 0, 6.05, 7, 0, 1).map(p => [...p, 0.15, true]), ['rowboat', 51, 76, 30, 1, -0.25, true], ['pallet', 47, 46, 10], ['barrel', 45.2, 46.5, 0], ['barrel', 44.7, 47.2, 50], ...stack(50, 43, 20),
      ...stack(-9, 34, 25), ...stack(10, 30, 80), ['jersey', -3.5, 31, 80], ['jersey', 6, 26, 100], ['sandbagpile', -17, 30, 0], ['sandbagpile', 22, 29, 40],
      // the line of bunkers on the dunes
      ['pillbox', -19, 16, 0, 1, -0.42], ['pillbox', 19, 16, 0, 1, -0.42], ...inside(-8, 15, 180, NEST), ...inside(9.5, 14.5, 180, NEST), ...inside(-30, 14, 180, NEST), ...inside(29.5, 13, 180, NEST), ['sandbagpile', -13, 17.2, 90], ['sandbagpile', 14, 17, 80],
      ...row('wirefence', -60, 21, 4.55, 0, 4, 0), ...row('wirefence', 45, 20, 4.55, 0, 4, 0), ['watchtower', -47, 4, 45], ['watchtower', 48, 6, 45],
      // the base behind them
      ['plaster', -26, -33, 0], ['plaster', 25, -36, 180], ['house', -6, -31, 0], ['house', 48, -28, 90], ['house', -50, -30, 270], ['shack', -30, -3, 180], ['shack', 24, -2, 180], ['shack', 8, -48, 0],
      ['container', -13, -5, 0], ['container', -13, -2.2, 0], ['container', 12, -4, 90], ['container', 40, -6, 30], ['container', -44, -10, 90], ['container', -8, -46, 90],
      ['truck', -18, -13.5, 96], ['truck', 32, -15, 272], ['pickup', 6, -11.5, 88], ['pickup', -36, -20, 10], ['wreck1', 14, -17, 60], ['wreck2', -52, -14.5, 95],
      ...row('hesco', -20, -52, 1.55, 0, 27, 0), ...row('hesco', -60, 9, 1.55, 0, 7, 0), ...row('hesco', 52, 9, 1.55, 0, 7, 0), ...row('jersey', -5, 1, 2.4, 0.2, 2, 90), ...row('jersey', 5.4, -21, 2.4, 0, 3, 90),
      ...inside(-26, -33, 0, FLATS[0]), ...inside(25, -36, 180, FLATS[1]), ...inside(-6, -31, 0, HOUSE), ...inside(48, -28, 90, HOUSE), ...inside(-50, -30, 270, HOUSE),
      ...inside(1, -20, 0, NEST), ...stack(18, -10, 15), ...stack(-34, -9, 60), ...stack(36, -24, 0), ['milcrate', -4, -6, 20], ['milcrate', 27, -8, 200], ['milcrate', -20, -47, 90], ['rifleboxes', 5, -7, 10], ['generator', -22, -4, 90], ['generator', 14, -44, 0],
      ['dumpster', -36, -34.5, 90], ['trash', -36, -32, 0], ['pole', -55, -18.8, 90], ['pole', -12, -18.8, 90], ['pole', 34, -18.8, 90], ['fence', -52, -2, 0], ['fence', 14, 3, 0], ...[[-24, 3], [-23.2, 3.4], [16, -1], [30, -21], [31, -21.4], [-2, -36]].map(([x, z]) => ['barrel', x, z, x * 40]), ['ammobox', -8, 13.4, 10], ['ammobox', 9.5, 13, 80], ['ammobox', 1, -19, 0],
      ...[[-55, 34], [-44, 26], [-33, 24], [-14, 27], [15, 25], [27, 24], [42, 28], [56, 32], [-40, 6], [38, 5], [-12, -20], [18, -22], [-58, -44], [58, -44], [-38, -48], [44, -46], [0, -58]].map(([x, z], i) => [i % 3 ? 'palmtall' : 'palm', x, z, i * 67, 0.8 + (i % 4) * 0.1]),
    ],
    posts: [[-18.8, 16.3, 0.3, 0], [19.2, 16.3, 0.3, 0], [-47, 4, 9.4, 0.4], [48, 6, 9.4, -0.4], [-26, -30], [25, -39]],
    caches: [[-33, -26, 20], [34, -30, 100], [3, -45.5, 60]], exit: [2, 56],
  },
  breach: {
    height(x, z) { const r = Math.max(Math.abs(x), Math.abs(z + 8)); return smooth(r, 48, 240) * hills(x * 0.007 + 3, z * 0.007) * 46 + smooth(r, 30, 60) * (noise(x * 0.15, z * 0.15) - 0.5) * 0.7; },
    inner: 50, reach: [-700, 700, -700, 700], nav: 40, gravel: [0, -6, 27, 25], spawn: [1, 14, 0], building: OFFICE,
    sun: [30, 118], light: 6.4, env: 0.34, back: 0.6, plants: 700, sky: { cover: 0.5, density: 0.45 }, fog: [0xa3adb6, 0.0014],
    roads: [[0, 19, 7, 110, 90]],
    props: [
      // the yard
      ...row('hesco', -26, 12.2, 1.55, 0, 13, 0), ...row('hesco', 7, 12.2, 1.55, 0, 13, 0), ...row('hesco', -27, -31, 1.55, 0, 36, 0), ...row('hesco', -27.4, -30, 0, 1.55, 28, 0), ...row('hesco', 27.4, -30, 0, 1.55, 28, 0),
      ['truck', -9, 6.6, 82], ['pickup', 9.5, 5.4, 100], ['pickup', 5.5, 18.2, 88], ['wreck2', 21, -6, 12], ['container', -20.5, -6, 90], ['container', -20.5, -14.5, 84], ['container', 20, -18, 90], ['container', 6, -26, 0], ['generator', 16, -4, 90], ['dumpster', -15.4, -12.5, 90], ['trash', -15.3, -14.4, 20], ['jersey', -3.4, 8, 80], ['jersey', 3.2, 8.6, 100], ['container', 1, 10.6, 0], ...stack(17, 2, 20), ...stack(-17, 1, 60), ['pallet', 15.6, -16.5, 10], ['barrel', 15.2, -18, 0], ['barrel', 15.4, -18.7, 40], ['sandbagpile', -4, 2.4, 0], ['pole', -18, 15, 90], ['pole', 14, 15, 90],
      ...[[-23, 6], [23, 7], [-22, -26], [22, -27], [-40, 24], [36, 30], [-44, -10], [42, -24]].map(([x, z], i) => ['palm', x, z, i * 67, 0.85 + (i % 4) * 0.1]),
      // lobby
      ['desk', 1.7, -5.7, 180, 1.1, 0.06], ['cabinet', 3.55, -1.4, 0, 1, 0.06], ['couch', -2.6, -1.1, 0, 1, 0.06], ['radio', 1.4, -5.7, 200, 0.8, 0.9], ['trash', -3.3, -7.3, 30, 0.8, 0.06],
      // offices
      ['desk', -7.4, -1.6, 0, 1, 0.06], ['bookcase', -8.66, -5.6, 90, 1, 0.06], ['bookcase', -8.66, -6.55, 90, 1, 0.06], ['cabinet', -4.5, -7.1, 180, 1, 0.06], ['desk', -12.6, -2.2, 270, 1, 0.06], ['lounge', -10.7, -1.6, 0, 1, 0.06], ['cabinet', -13.6, -6.9, 0, 1, 0.06],
      // store and workshop
      ['woodbox', 5, -6.9, 4, 1, 0.06], ['woodbox', 6.1, -7, 80, 0.86, 0.06], ['woodbox', 5.2, -6.9, 30, 0.7, 1.06], ['pallet', 7.8, -6.6, 0, 1, 0.06], ['barrel', 8.4, -0.8, 0, 1, 0.06], ['barrel', 7.7, -0.7, 50, 1, 0.06], ['workbench', 13.4, -4.4, 270, 1, 0.06], ['milbox', 10, -7.2, 0, 1, 0.06], ['generator', 12.6, -1.1, 0, 0.8, 0.06],
      // bunk room, washroom
      ['mattress', -12.9, -18.9, 0, 1, 0.06], ['mattress', -12.9, -16.6, 0, 1, 0.06], ['mattress', -12.9, -13.6, 3, 1, 0.06], ['mattress', -8.2, -19, 0, 1, 0.06], ['cabinet', -7.4, -17.4, 180, 1, 0.06], ['fridge', -13.4, -11.7, 0, 1, 0.06],
      ['toilet', -6.5, -19, 0, 1, 0.06], ['toilet', -6.5, -17.6, 0, 1, 0.06], ...[-14, -15.2, -16.4].map(z => ['sink', -2.45, z, 180, 1, 0.62]),
      // hall and armory
      ['couch', 0.4, -18.9, 0, 1, 0.06], ['dtable', 2.4, -15, 0, 1, 0.06], ['cabinet', 6.6, -12.4, 180, 1, 0.06], ['bookcase', -1.66, -14, 90, 1, 0.06], ['radio', 2.1, -15, 0, 0.8, 0.84],
      ['rifleboxes', 13.2, -19.2, 0, 1, 0.06], ['rifleboxes', 11.8, -19.3, 3, 1, 0.06], ['milcrate', 13.2, -12.2, 80, 1, 0.06], ['ammobox', 8, -11.6, 0, 1, 0.06], ['ammobox', 7.6, -19.6, 0, 1, 0.06], ['workbench', 9.6, -19.5, 0, 1, 0.06], ['milbox', 13.3, -16, 90, 1, 0.06],
    ],
    posts: [],
  },
  ship: SHIP,
  metro: METRO(hills),
  airport: AIRPORT(hills),
  bowl: BOWL(hills, noise),
  get ghost() { return big.ghost ??= TOWN({ hills, noise, smooth, lerp, stack }); },
  get field() { return big.field ??= FIELD({ hills, noise, smooth, lerp, row, stack }); },
  get woods() { return big.woods ??= WOODS({ hills, noise, smooth, lerp, row, stack, inside, NEST, HOUSE }); }, // worked out only when you go there
  get island() { return big.island ??= ISLAND({ hills, noise, smooth, lerp, row, stack, inside, NEST, HOUSE, FLATS }); },
  estate: ESTATE(hills),
  get desert() { return big.desert ??= DESERT({ hills, noise, smooth, lerp, stack, inside, NEST, HOUSE, base: this.compound }); },
  get valley() { return big.valley ??= VALLEY({ hills, noise, smooth, lerp, row, stack, inside, NEST, HOUSE }); },
};
const BOXES = new Set(['container', 'shutbox', 'hesco', 'jersey', 'generator', 'ammobox', 'barrel', 'woodbox', 'milbox', 'pallet', 'fridge', 'cabinet', 'mattress', 'couch', 'dumpster', 'trash', 'rifleboxes', 'milcrate', 'sink', 'toilet', 'desk', 'workbench', 'bookcase', 'soda1', 'soda2', 'ticketer', 'paperbox', 'bagcart']), SOFT = new Set(['wirefence', 'bchair', 'jetseat']);

// how hard it is to shoot through one side of a thing, counted in centimetres of pine wood
const STUFF = [
  [1000, /^(hesco|jersey|sandbag|crag|pillbox|hedgehog|lion|fountain|safe|pier)/], [40, /^(generator|town_(five|fivb|nine|hall|shop|shob|stack))/], [9, /^town_hom/], [20, /^plaster/], [10, /^(container|shutbox|dumpster)/], [7, /^barrel/], [4, /^(toilet|sink|bathtub|tower|guardtower|watchtower|piano)/], [3.5, /^(truck|pickup|sedan|coupe|sports|taxi|police|ambulance|catering|wreck|huey|forklift|fridge|soda|ticketer|bagcart|desk|billiard)/],
  [2.5, /^(woodbox|pallet|cabinet|dtable|bookcase|milcrate|rifleboxes|ammobox|milbox|workbench|fence|house|barn|mattress|couch|sofa|trash|paperbox|rowboat|fishboat|bigbed|dineset|chair|stool|poker)/], [1.8, /^(jet|airstairs|terminal|hangar)/], [1.5, /^(shack|gate)/], [0.3, /^(tent|sunbed|lounge|zodiac)/],
], ENGINE = { // the engine block: solid iron that stops every bullet. Middle x, y, z, then width, height, length
  truck: [0, 1.2, 2, 0.75, 0.7, 1.1], pickup: [-1.4, 0.75, 0, 0.75, 0.6, 0.65], sedan: [1.45, 0.62, 0, 0.75, 0.5, 0.65], coupe: [-1.5, 0.62, 0, 0.75, 0.5, 0.65], sports: [-1.5, 0.5, 0, 0.6, 0.4, 0.7], taxi: [0, 0.65, 1.55, 0.65, 0.5, 0.75], police: [0, 0.65, 1.5, 0.65, 0.5, 0.75],
  ambulance: [0, 0.8, 1.75, 0.65, 0.6, 0.75], catering: [0, 0.95, -3.2, 0.8, 0.7, 1.1], wreck1: [0, 0.6, -1.6, 0.7, 0.45, 0.6], wreck2: [0, 0.6, 1.5, 0.7, 0.45, 0.6], forklift: [0, 0.7, 1.35, 1.1, 0.8, 0.6],
}, stuffOf = name => STUFF.find(s => s[1].test(name))?.[0] ?? 6, made = (g, stuff) => Object.assign(g, { stuff });

// tints so copies of the same building or container do not look identical
const COLORS = {
  container: [[1, 1, 1], [2.6, 0.95, 0.6], [0.7, 1.3, 2.2], [1.1, 1.8, 1.1], [2.4, 1.9, 1.1]],
  plaster: [[2.1, 1.95, 1.65], [1.5, 1.6, 1.7], [2.3, 1.8, 1.4], [1.7, 1.7, 1.5]],
  tower: [[1.35, 1.2, 1.05], [1.1, 1.1, 1.1], [1.5, 1.35, 1.1], [0.9, 0.95, 1]],
  house: [[1, 1, 1], [0.85, 0.95, 0.9]], hesco: [[1.15, 1.05, 0.9], [1, 0.95, 0.82], [1.25, 1.12, 0.95]], pickup: [[1, 1, 1]],
};
COLORS.shutbox = COLORS.container; COLORS.town_five = COLORS.town_fivb = COLORS.town_nine = [[1, 1, 1], [1.08, 1, 0.88], [0.9, 0.96, 1], [1.05, 1.05, 1], [0.92, 0.88, 0.82]];
const tone = new THREE.Color();
const dn = new THREE.Vector3(0, -1, 0), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v3 = new THREE.Vector3();

export class World {
  constructor(renderer, scene) {
    this.renderer = renderer; this.scene = scene; this.group = null; this.herds = new Herds(renderer, scene);
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.035;
    scene.add(this.sun, this.sun.target);
    this.ray0 = new THREE.Ray();
  }

  async build(id, start, night = false) {
    for (const k in big) if (k !== id) delete big[k]; const map = this.map = MAPS[id];
    this.id = id; this.night = night;
    this.dispose();
    const group = this.group = new THREE.Group();
    this.scene.add(group);
    this.makeSky(map);
    const sky = group.children.length, solid = [await this.makeGround(map, group)], tops = map.hide ? group.children.slice(sky) : [];
    await daylight(id, this.grain ??= await tex('grain'), map.street, night);
    const list = map.exitProp ? [...map.props, map.exitProp] : map.props;
    const by = Map.groupBy(list, p => p[0]); this.movers = []; this.folk = this.soft = null; await forget(new Set([...by.keys(), ...(map.ship ? ['container'] : []), ...(map.building ? ['fluor', ...map.building.doors.map(d => d.kind)] : [])].map(n => `props/${n}`)));
    const files = await Promise.all([...by.keys()].map(n => n === 'shutbox' ? shutbox() : n.startsWith('town_') ? town(n) : load(`props/${n}`)));
    if (map.wide) await MeshoptSimplifier.ready; const herd = [], prints = []; this.seats = []; this.crates = []; this.ways = (map.ways ?? []).map(w => w.map(p => new THREE.Vector3(...p)));
    [...by].forEach(([name, places], k) => {
      const meshes = [];
      files[k].scene.traverse(o => o.isMesh && meshes.push(o));
      const spots = places.map(([, x, z, turn = 0, size = 1, y = 0, flat]) => new THREE.Matrix4().compose(new THREE.Vector3(x, (flat ? 0 : map.height(x, z) - 0.02) + y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn * Math.PI / 180, 0)), Array.isArray(size) ? new THREE.Vector3(...size) : new THREE.Vector3(size, size, size)));
      for (const s of spots) for (const way of STAIRS[name] ?? []) this.ways.push(way.map(p => new THREE.Vector3(...p).applyMatrix4(s)));
      const box = new THREE.Box3();
      for (const o of meshes) {
        const inst = new THREE.InstancedMesh(o.geometry, o.material, spots.length);
        spots.forEach((s, i) => inst.setMatrixAt(i, m4.multiplyMatrices(s, o.matrixWorld)));
        if (COLORS[name] || map.tint?.[name]) spots.forEach((_, i) => inst.setColorAt(i, tone.setRGB(...(map.tint?.[name] ? map.tint[name] : COLORS[name][i % COLORS[name].length]))));
        if (!o.material.transparent && !o.material.alphaTest && !/^(palm|pine|jet|airstairs|terminal|ambulance)/.test(name)) rough(o.material); if (/^palm|^pine/.test(name) && o.material.transparent) Object.assign(o.material, { transparent: false, alphaTest: 0.42, depthWrite: true, roughness: 0.75 }); o.material.shadowSide = THREE.DoubleSide; inst.castShadow = !o.material.transparent && name !== 'fluor'; inst.receiveShadow = true;
        inst.computeBoundingSphere(); if ((map.town || map.isle) && /^(bookcase|couch|cabinet|mattress|fridge|dtable|desk|trash|woodbox|milbox)$/.test(name)) inst.most = 48; // furniture stands behind walls
        group.add(inst); herd.push(inst);
        box.expandByObject(o);
        if (!BOXES.has(name) && !SOFT.has(name) && !/^palm|^pine/.test(name)) { const g = map.wide ? light(o) : plain(o); for (const s of spots) solid.push(made(g.clone().applyMatrix4(s), stuffOf(name))); }
      }
      if (/^(chair|stool|poker|billiard|sofa|dineset|sunbed|lounge|bigbed|bathtub|bchair|sedan|coupe|sports|piano|lion|taxi|police|platbench|ambulance|catering|forklift|bagcart)$/.test(name)) for (const s of spots) this.seats.push(box.clone().applyMatrix4(s)); // nobody walks over the furniture
      if (name === 'wirefence') for (const s of spots) this.movers.push(new Mover(box, s, { net: true })); // stops people, not bullets
      if (!/^town_|fence|plaster|house|shack|tower|streetlight|pier|zodiac|bchair|pillbox|hedgehog|boat|huey|barn|tent|crag|fountain|chandelier|gate|lamp|subcar|subdoor|cctv|phone|jet|airstairs|terminal|hangar|atc/.test(name)) for (const s of spots) prints.push([/^palm|^pine/.test(name) || name === 'pole' ? { min: { x: -0.25, z: -0.25 }, max: { x: 0.25, z: 0.25 } } : box, s]);
      if (ENGINE[name]) { const [x, y, z, w, h, d] = ENGINE[name], g = new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed(); g.deleteAttribute('uv'); g.deleteAttribute('normal'); for (const s of spots) solid.push(made(g.clone().applyMatrix4(s), 1000)); }
      if (BOXES.has(name) || /^palm|^pine/.test(name)) {
        const size = box.getSize(v3.clone()), c = box.getCenter(new THREE.Vector3());
        if (/^palm|^pine/.test(name)) { size.x = size.z = 0.4; c.x = c.z = 0; }
        const g = new THREE.BoxGeometry(size.x, size.y, size.z).translate(c.x, c.y, c.z).toNonIndexed();
        g.deleteAttribute('uv'); g.deleteAttribute('normal');
        for (const s of spots) { solid.push(made(g.clone().applyMatrix4(s), /^palm|^pine/.test(name) ? 18 : stuffOf(name))); if (size.x > 0.8 && size.z > 0.8) this.crates.push([box, s.clone().invert()]); }
      }
    });
    for (const o of herd) await this.herds.add(o); Object.assign(this.herds, { hide: map.hide, tops, tiny: map.wide ? 0.009 : 0, window: map.wide ? 170 : 0 });
    this.makeContact(map, group, prints); if (map.cypress) await this.makeCypress(map, group, solid); this.woods = map.forest ? await this.makeForest(map, group, solid) : null; this.glass = null;
    if (map.alp) (await load('props/crag3')).scene.traverse(o => { if (o.isMesh) this.crag = o.material; }); if (id !== 'city' && !map.ship && !map.metro && !map.airport && !map.town) await this.makeRocks(map, group, solid);
    this.lawns = []; if (map.wide) await this.makePlants(map, group, true); if (map.plants) await this.makePlants(map, group, map.sea, map.wide ? 900 : map.plants);
    for (const [w, h, d, x, y, z] of map.walls ?? []) { const g = new THREE.BoxGeometry(w, h, d).translate(x, map.height(x, z) + y, z).toNonIndexed(); g.deleteAttribute('uv'); g.deleteAttribute('normal'); solid.push(g); }
    this.sea = map.sea || map.isle ? await makeSea(map, group, this.herds) : null; if (map.pool) await this.makePool(map, group);
    if (map.building) { const { nets, glass } = await makeBuilding(map.building, group, solid); this.glass = glass; if (map.ship) nets.push(...await makeShip(map, group, solid)); if (map.metro) await makeMetro(map, group, solid); for (const [w, h, d, x, y, z, turn] of nets) this.movers.push(new Mover(new THREE.Box3(new THREE.Vector3(-w / 2, -h / 2, -d / 2), new THREE.Vector3(w / 2, h / 2, d / 2)), new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z), { net: true })); }
    if (map.airport) await makeAirport(this, group, solid); if (map.paving) await pave(group, this.night);
    const st = map.step ?? 1; this.busy = new Uint8Array((map.nav * 2 / st + 1) ** 2); for (let i = 1; i < solid.length; i++) { solid[i].computeBoundingBox(); const b = solid[i].boundingBox, h = map.nav, n = h * 2 / st + 1; if (map.wide && b.max.x - b.min.x > h) continue; for (let z = Math.max(0, Math.floor((b.min.z - 1 + h) / st)); z <= Math.min(n - 1, Math.ceil((b.max.z + 1 + h) / st)); z++) for (let x = Math.max(0, Math.floor((b.min.x - 1 + h) / st)); x <= Math.min(n - 1, Math.ceil((b.max.x + 1 + h) / st)); x++) this.busy[z * n + x] = 1; } // squares with something on them
    await breathe(); this.bvh = await sorted(mergeGeometries(solid)); let corner = 0; solid[0].stuff = 1000; this.stuff = solid.map(g => [corner += g.attributes.position.count, g.stuff ?? 40]);
    await this.makeNav(map);
    this.sun.target.position.set(0, 0, 0); this.sun.target.updateMatrixWorld(); const trees = this.woods; this.trees = map.wide ? trees : null; if (map.wide) { const along = new Along(this, trees, this.lawns); this.woods = p => along.update(p); }
    // the shadow picture is drawn once because buildings never move
    const s = this.sun.shadow.camera, half = map.nav + 12;
    if (!map.wide) { s.left = s.bottom = -half; s.right = s.top = half; s.near = 1; s.far = 500; s.updateProjectionMatrix(); }
    this.renderer.shadowMap.needsUpdate = true;
    const [sx, sz, turn] = start ?? map.spawn;
    this.spawn = { x: sx, z: sz, y: this.floor(sx, 200, sz) ?? 0, turn };
  }

  dispose() {
    if (!this.group) return;
    this.scene.remove(this.group); this.herds.clear();
    this.group.traverse(o => { if (o.isInstancedMesh) { if (o.geometry.userData.reach) { o.geometry.userData.far.dispose(); o.geometry.dispose(); } o.dispose(); } else if (o.isBatchedMesh) o.dispose(); else if (o.isMesh) o.geometry.dispose(); });
  }

  makeSky(map) {
    const night = this.night, sky = night ? null : new Sky();
    const [up, side] = (night ? MOON : map.sun).map(a => a * Math.PI / 180);
    const dir = new THREE.Vector3(Math.sin(side) * Math.cos(up), Math.sin(up), Math.cos(side) * Math.cos(up));
    const s = new THREE.Scene();
    if (night) { s.add(nightSky(dir)); this.group.add(moonDisc(dir), stars()); } else {
    sky.scale.setScalar(1000); const U = sky.material.uniforms;
    U.sunPosition.value.copy(dir); U.rayleigh.value = map.warm ? 2 : 1.2; U.mieCoefficient.value = 0.004; U.mieDirectionalG.value = 0.8;
    U.cloudCoverage.value = map.sky.cover; U.cloudDensity.value = map.sky.density;
    U.showSunDisc.value = false; s.add(sky); }
    this.background?.dispose(); this.env?.dispose();
    const target = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType });
    const cam = new THREE.CubeCamera(1, 5000, target);
    const mapping = this.renderer.toneMapping; this.renderer.toneMapping = THREE.NoToneMapping;
    cam.update(this.renderer, s);
    this.renderer.toneMapping = mapping;
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.env = pm.fromCubemap(target.texture); pm.dispose();
    this.background = target;
    this.scene.background = target.texture;
    this.scene.environment = this.env.texture;
    this.scene.fog = night ? new THREE.FogExp2(0x0a0f18, map.alp ? 0.0011 : 0.0035) : new THREE.FogExp2(map.fog[0], map.fog[1]);
    this.sun.color.set(night ? 0xa9bfe6 : map.warm ? 0xffd7a3 : 0xfff3e2);
    this.sun.intensity = night ? 0.62 : map.light;
    this.scene.environmentIntensity = night ? 1.7 : map.env; this.scene.backgroundIntensity = night ? 1 : map.back;
    this.sun.position.copy(dir).multiplyScalar(220);
  }

  async makeGround(map, group) {
    const axis = (a, b, step) => { // fine squares near the middle, big ones far away
      const c = [0];
      for (let x = 0, s = step; x < b; ) { x += s; if (x > map.inner) s *= 1.1; c.push(Math.min(x, b)); }
      for (let x = 0, s = step; x > a; ) { x -= s; if (x < -map.inner) s *= 1.1; c.unshift(Math.max(x, a)); }
      return c;
    };
    const [x0, x1, z0, z1] = map.reach, X = axis(x0, x1, map.wide ? 8 : 4), Z = axis(z0, z1, map.wide ? 8 : 4), P = [], U = [], I = [];
    for (const z of Z) for (const x of X) { P.push(x, (map.bed ?? map.height)(x, z), z); U.push(x / 3.2, z / 3.2); }
    for (let j = 0; j < Z.length - 1; j++) for (let i = 0; i < X.length - 1; i++) { const a = j * X.length + i, b = a + X.length, q = map.holes ?? (map.hole ? [map.hole] : []); if (q.some(q => X[i] >= q[0] && X[i + 1] <= q[1] && Z[j] >= q[2] && Z[j + 1] <= q[3])) continue; I.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    const [dirt, dirtN, stone, road, roadN] = await Promise.all([tex(map.sea ? 'sand' : map.lawn ? 'lawn' : 'dirt', 1), tex(map.sea ? 'sand_n' : map.lawn ? 'lawn_n' : 'dirt_n'), tex(map.yard ?? 'gravel', 1), tex('road', 1), tex('road_n')]);
    const sand = map.isle ? await tex('sand', 1) : null, mat = new THREE.MeshStandardMaterial({ map: dirt, normalMap: dirtN, roughness: 0.96, normalScale: new THREE.Vector2(1.1, 1.1) });
    const tint = new THREE.Color(...(map.sea ? [0.76, 0.74, 0.71] : map.warm ? [1.55, 1.42, 1.2] : map.lawn ? [1.05, 1, 0.95] : id2tint(this.id)));
    mat.onBeforeCompile = s => { lit(s); // mixes dirt and gravel and breaks up the repeating pattern
      Object.assign(s.uniforms, { uStone: { value: stone }, uTint: { value: tint }, uYard: { value: new THREE.Vector4(...map.gravel) }, uSand: { value: sand } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;\nvarying vec3 vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position; vUp = normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;\nvarying vec3 vUp;\nuniform sampler2D uStone;\nuniform sampler2D uSand;\nuniform vec3 uTint;\nuniform vec4 uYard;')
        .replace('#include <map_fragment>', `
          vec3 near = texture2D(map, vMapUv).rgb;
          vec3 wide = texture2D(map, vMapUv * 0.083 + 0.37).rgb;${map.alp || map.wide ? ' near = mix(near, wide, smoothstep(25.0, 140.0, length(vViewPosition)) * 0.85);' : ''}
          vec3 huge = texture2D(map, vMapUv.yx * 0.0131).rgb;
          float patchy = dot(wide, vec3(0.9)) + dot(huge, vec3(0.7));
          vec3 ground = near * uTint * ${map.sea ? 'mix(0.8, 1.16, clamp((patchy - 1.9) * 1.4 + 0.5, 0.0, 1.0))' : 'clamp(0.45 + patchy, 0.65, 1.5)'};
          ${map.alp ? 'ground = mix(ground * 0.92, dot(ground, vec3(0.5, 0.6, 0.3)) * vec3(1.2, 1.08, 0.6), smoothstep(0.42, 0.66, patchy) * 0.75);' : map.lawn ? 'float wild = smoothstep(46.0, 74.0, max(abs(vSpot.x), abs(vSpot.z)) + (patchy - 0.5) * 60.0); ground = mix(ground, dot(ground, vec3(0.5, 0.6, 0.3)) * mix(vec3(1.5, 1.22, 0.62), vec3(0.8, 0.86, 0.42), smoothstep(0.38, 0.62, patchy)), wild * 0.9);' : ''}
          vec3 stones = texture2D(uStone, vMapUv * ${map.yard ? '0.8' : '1.3'}).rgb * vec3(0.86, 0.82, 0.76) * clamp(0.6 + patchy * ${map.sea ? '0.2' : '0.7'}, 0.7, 1.25);
          vec2 e = abs(vSpot.xz - uYard.xy) - uYard.zw;${map.alp ? ' stones *= vec3(0.78, 0.68, 0.54); e = vec2(length(max(e + 22.0, 0.0)) - 22.0 + (patchy - 0.6) * 34.0);' : ''}
          float yard = (1.0 - smoothstep(-5.0, 3.0, max(e.x, e.y) + (wide.r - 0.3) * 22.0)) * 0.8;
          ${map.alp ? 'float tall = vSpot.y + (patchy - 0.5) * 60.0; float bare = max(smoothstep(0.2, 0.36, 1.0 - normalize(vUp).y + (wide.g - 0.25) * 0.2), smoothstep(125.0, 175.0, tall)); vec3 rock = vec3(0.2, 0.2, 0.205) * (0.35 + 1.9 * texture2D(uStone, vMapUv * 0.011).g) * (0.45 + 1.7 * texture2D(uStone, vec2((vSpot.x + vSpot.z) * 0.021, vSpot.y * 0.004)).g); ground = mix(ground, rock, bare); ground = mix(ground, vec3(0.86, 0.9, 0.96), smoothstep(210.0, 250.0, tall) * smoothstep(0.62, 0.8, normalize(vUp).y));' : ''}
          diffuseColor.rgb *= mix(ground, stones, clamp(yard${map.yard || map.sea || map.lawn ? '' : ' + smoothstep(0.62, 0.75, patchy * 1.1) * 0.35'}, 0.0, 1.0));
          ${map.sea ? 'float up = smoothstep(3.6, 9.0, vSpot.y + (patchy - 1.9) * 3.0); vec3 scrub = texture2D(uStone, vMapUv * 0.37).rgb * mix(vec3(0.62, 0.55, 0.4), vec3(0.3, 0.36, 0.17), smoothstep(1.7, 2.1, patchy + dot(texture2D(map, vMapUv.yx * 0.031).rgb, vec3(0.5)) - 0.9)) * 1.1; diffuseColor.rgb = mix(diffuseColor.rgb, scrub, up);\n float wet = 1.0 - smoothstep(0.1, 0.42, vSpot.y + (wide.r - 0.6) * 0.5); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.4, 0.38, 0.36), wet);' : ''}${map.isle ? 'float shore = smoothstep(1.75, 1.2, vSpot.y + (patchy - 0.6) * 0.9); vec3 beach = mix(texture2D(uSand, vMapUv).rgb, texture2D(uSand, vMapUv * 0.083).rgb, 0.4) * vec3(0.76, 0.74, 0.71) * mix(vec3(0.42, 0.4, 0.38), vec3(1.0), smoothstep(0.1, 0.42, vSpot.y + (wide.r - 0.3) * 0.4)); diffuseColor.rgb = mix(diffuseColor.rgb, beach, shore);' : ''}`);
      if (map.sea) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.24, wet);').replace('#include <normal_fragment_maps>', 'vec3 smoothSand = normal;\n#include <normal_fragment_maps>\nnormal = normalize(mix(normal, smoothSand, wet * 0.75));'); // wet sand is dark, flat and shiny
    };
    mat.customProgramCacheKey = () => `ground ${this.id}`; // every map has its own ground
    const mesh = new THREE.Mesh(g, mat); this.soil = mat; if (map.wide) { this.land = tiles(mesh, map, group, this.herds); if (map.town) await streets(map, group); else if (map.trails) paths(map, group, { map: dirt === stone ? dirt : await tex('dirt', 1), normalMap: await tex('dirt_n') }); } else { if (map.street) { mesh.castShadow = true; mat.shadowSide = THREE.DoubleSide; } // no sun in the rooms below
    mesh.receiveShadow = true; group.add(mesh); }
    if (map.roads) {
      const rm = new THREE.MeshStandardMaterial({ map: road, normalMap: roadN, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      map.roads.forEach(([x, z, w, len, turn], k) => {
        const n = Math.ceil(len / 4), rg = new THREE.PlaneGeometry(w, len, 1, n).rotateX(-Math.PI / 2), uv = rg.attributes.uv, p = rg.attributes.position;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * len / w, uv.getX(i));
        rg.rotateY(turn * Math.PI / 180).translate(x, 0, z);
        for (let i = 0; i < p.count; i++) p.setY(i, (map.bed ?? map.height)(p.getX(i), p.getZ(i)) + 0.025 + k * 0.004);
        rg.computeVertexNormals();
        const r = new THREE.Mesh(rg, rm); r.receiveShadow = true; group.add(r);
      });
    }
    return plain(mesh);
  }

  async makePlants(map, group, reeds = map.sea, many = map.plants) { // dry grass and weeds as crossed cut-out pictures
    const t = await tex(reeds ? 'reeds' : 'plants', 1), P = [], U = [], N = [], I = [];
    const quad = (turn, w, h) => { const k = P.length / 3, c = Math.cos(turn) * w / 2, s = Math.sin(turn) * w / 2; P.push(-c, -0.03, -s, c, -0.03, s, c, h, s, -c, h, -s); N.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0); I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    for (const [u0, u1, v1, w, h, n] of reeds ? [[0, 1, 0, 0.95, 0.8, 0.72], [1, 0, 0, 0.8, 0.55, 0.86]] : [[0.6, 0.97, 0.5, 0.62, 0.42, 0.72], [0, 0.29, 0.65, 0.36, 0.62, 0.86], [0.29, 0.55, 0.62, 0.36, 0.6, 1]]) {
      P.length = U.length = N.length = I.length = 0;
      quad(0.3, w, h); quad(1.35, w, h); quad(2.4, w, h);
      for (let i = 0; i < 3; i++) U.push(...(reeds ? [u0, 0.996, u1, 0.996, u1, 0.01, u0, 0.01] : [u0, 0.004, u1, 0.004, u1, v1, u0, v1]));
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([...P], 3)).setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex([...I]);
      const count = Math.floor(many * (n === 0.72 ? 0.7 : 0.15)), inst = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.6, side: THREE.DoubleSide, roughness: 1 }), count);
      if (map.wide) { inst.setColorAt(0, tone.setRGB(1, 1, 1)); inst.frustumCulled = false; inst.receiveShadow = true; group.add(inst); this.lawns.push(lawn(inst, map, count, n + (reeds ? 20 : 0))); continue; }
      let made = 0;
      for (let i = 0; made < count && i < count * 30; i++) {
        const [sx, sz] = map.spawn, near = i % 3 === 0, x = near ? sx + (hash(i, n) - 0.5) * 60 : (hash(i, n) - 0.5) * 2.5 * map.nav, z = near ? sz + (hash(n, i) - 0.7) * 60 : (hash(n, i) - 0.5) * 2.5 * map.nav;
        if (map.clean && x > map.clean[0] && x < map.clean[1] && z > map.clean[2] && z < map.clean[3]) continue; if (noise(x * 0.13 + 40, z * 0.13) < 0.42) continue; if (map.sea && z > -8 && hash(i, 12) > smooth(map.height(x, z), 1.75, 2.9) + 0.06) continue;
        if (Math.abs(x - map.gravel[0]) < map.gravel[2] - 4 && Math.abs(z - map.gravel[1]) < map.gravel[3] - 4 && (map.sea || map.building && x > -15 && x < 15 && z > -21 && z < 1 || hash(i, 9) < 0.86)) continue;
        const y = map.height(x, z); if (map.sea && (y < 1.7 || y > 9) || map.pool && y < map.pool[4] + 0.2) continue;
        const s = (0.6 + hash(i, 3) * 0.9) * (map.sea ? 1.35 : 1); m4.compose(new THREE.Vector3(x, y, z), q4.setFromEuler(new THREE.Euler(0, i, 0)), v3.setScalar(s));
        inst.setMatrixAt(made, m4); const k = 0.75 + hash(i, 4) * 0.5; inst.setColorAt(made++, map.sea ? tone.setRGB(0.85 * k, 0.84 * k, 0.72 * k) : map.warm ? tone.setRGB(0.95 * k, 0.6 * k, 0.36 * k) : tone.setRGB(0.72 * k, 0.55 * k, 0.32 * k));
      }
      inst.count = made; inst.receiveShadow = true; inst.computeBoundingSphere(); group.add(inst);
    }
  }

  makeContact(map, group, prints) { // the soft dark edge where something heavy stands on the ground
    const P = [], C = [], I = [], w = 0.42;
    for (const [b, s] of prints) {
      v3.setFromMatrixPosition(s); if (v3.y + (b.min.y ?? 0) * s.elements[5] - (map.metro ? [-1.15, 0, 4.5, 9].findLast(y => y < v3.y + 0.1) + 0.12 : map.height(v3.x, v3.z)) > (map.metro ? 0 : 0.25)) continue; const deck = map.metro ? v3.y : null; // hangs on a wall or stands on something else
      const at = P.length / 3, x0 = b.min.x + 0.08, x1 = b.max.x - 0.08, z0 = b.min.z + 0.08, z1 = b.max.z - 0.08;
      for (const [o, dark] of [[0, 0.62], [w * 0.4, 0.24], [w, 0]]) for (const [x, z] of [[x0 - o, z0 - o], [x1 + o, z0 - o], [x1 + o, z1 + o], [x0 - o, z1 + o]]) { v3.set(x, 0, z).applyMatrix4(s); P.push(v3.x, (deck ?? map.height(v3.x, v3.z)) + (deck === null ? 0.05 : 0.01), v3.z); C.push(0, 0, 0, dark); }
      I.push(at, at + 2, at + 1, at, at + 3, at + 2);
      for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) { const a = at + r * 4 + i, b = at + r * 4 + (i + 1) % 4; I.push(a, b, a + 4, b, b + 4, a + 4); }
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)).setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.renderOrder = 1; group.add(m);
  }

  async makeCypress(map, group, solid) { // tall narrow garden trees
    const pts = Array.from({ length: 15 }, (_, i) => { const k = i / 14; return new THREE.Vector2(0.62 * Math.sin(Math.PI * Math.min(1, 0.1 + k * 0.9) ** 0.72) ** 0.8 * (1 - k * 0.25), 0.12 + k * 0.88); }), g = new THREE.LatheGeometry(pts, 14), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.86 + noise(x * 5 + 20, y * 16 + z * 5) * 0.34; p.setXYZ(i, x * k, y, z * k); uv.setXY(i, uv.getX(i) * 2, y * 4); } g.computeVertexNormals();
    const [m, n] = await Promise.all([tex('leaf', 1), tex('leaf_n')]), inst = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ map: m, normalMap: n, roughness: 0.95, color: 0xb9c4a8, side: THREE.DoubleSide }), map.cypress.length), low = new THREE.CylinderGeometry(0.1, 0.5, 0.86, 7).translate(0, 0.55, 0).toNonIndexed(); low.deleteAttribute('uv'); low.deleteAttribute('normal');
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.09, 0.3, 8), new THREE.MeshStandardMaterial({ color: 0x4a3b2c, roughness: 1 }), map.cypress.length);
    map.cypress.forEach(([x, z, h], i) => { m4.compose(new THREE.Vector3(x, map.height(x, z), z), q4.setFromEuler(new THREE.Euler(0, i * 1.7, 0)), v3.set(1.15 + i % 3 * 0.12, h * (0.92 + i % 4 * 0.05), 1.15 + i % 3 * 0.12)); inst.setMatrixAt(i, m4); trunk.setMatrixAt(i, m4); solid.push(made(low.clone().applyMatrix4(m4), 12)); });
    for (const o of [inst, trunk]) { o.castShadow = o.receiveShadow = true; o.computeBoundingSphere(); group.add(o); }
  }
  // pines: real ones around you, pictures of them further away
  async makeForest(map, group, solid) {
    const src = (await load('props/pine')).scene, near = [], n = map.forest.length, R = this.renderer, xr = R.xr.enabled, was = R.getRenderTarget(), clear = R.getClearColor(new THREE.Color()), alpha = R.getClearAlpha();
    src.updateMatrixWorld(true); src.traverse(o => { if (!o.isMesh) return; const m = o.material; if (m.transparent) Object.assign(m, { transparent: false, alphaTest: 0.42, depthWrite: true, side: THREE.DoubleSide }); m.roughness = 0.9; m.metalness = 0; const flat = new THREE.MeshBasicMaterial({ map: m.map, alphaTest: m.alphaTest, side: THREE.DoubleSide }); near.push({ o, m, flat }); });
    const s = new THREE.Scene(), rt = this.pineShot ??= new THREE.WebGLRenderTarget(256, 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cam = new THREE.OrthographicCamera(-3.8, 3.8, 10.1, 0, 0.1, 40); cam.position.set(0, 0, 15);
    for (const { o, flat } of near) { const c = new THREE.Mesh(o.geometry, flat); c.matrixAutoUpdate = false; c.matrix.copy(o.matrixWorld); s.add(c); }
    R.xr.enabled = false; R.setRenderTarget(rt); R.setClearColor(0x141c0c, 0); R.clear(); R.render(s, cam); R.setRenderTarget(was); R.setClearColor(clear, alpha); R.xr.enabled = xr;
    const P = [], U = [], N = [], I = []; for (let q = 0; q < 3; q++) { const c = Math.cos(q * 1.047) * 3.8, z = Math.sin(q * 1.047) * 3.8, k = q * 4; P.push(-c, 0, -z, c, 0, z, c, 10.1, z, -c, 10.1, -z); U.push(0, 0, 1, 0, 1, 1, 0, 1); for (let i = 0; i < 4; i++) N.push(0, 1, 0); I.push(k, k + 1, k + 2, k, k + 2, k + 3, k, k + 2, k + 1, k, k + 3, k + 2); } // both ways round, so each side is lit from above
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
    if (map.wide) return wood(this, map, group, solid, near, g, new THREE.MeshLambertMaterial({ map: rt.texture, alphaTest: 0.35, color: 0xb4cce6 }), new THREE.MeshBasicMaterial({ map: rt.texture, alphaTest: 0.35, side: THREE.DoubleSide, colorWrite: false, depthWrite: false }));
    const all = map.forest.map(([x, z, k, turn], i) => { const y = map.height(x, z) - 0.25, c = 0.8 + hash(i, 8) * 0.4; const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), new THREE.Vector3(k, k * (0.95 + hash(i, 6) * 0.25), k)), b = new THREE.BoxGeometry(0.36 * k, 7 * k, 0.36 * k).translate(x, y + 3.5 * k, z).toNonIndexed(); b.deleteAttribute('uv'); b.deleteAttribute('normal'); solid.push(made(b, 18)); return { x, z, m, c: new THREE.Color(0.7 * c, 1.02 * c, 0.9 * c) }; });
    const make = (geo, mat, max) => { const o = new THREE.InstancedMesh(geo, mat, max); o.setColorAt(0, all[0].c); o.count = 0; o.frustumCulled = false; o.receiveShadow = true; group.add(o); return o; };
    const far = make(g, new THREE.MeshLambertMaterial({ map: rt.texture, alphaTest: 0.35, color: 0xb4cce6 }), n), full = near.map(({ o, m }) => Object.assign(make(o.geometry, m, 90), { at: o.matrixWorld.clone() }));
    const shade = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: rt.texture, alphaTest: 0.35, side: THREE.DoubleSide, colorWrite: false, depthWrite: false }), n); all.forEach((t, i) => shade.setMatrixAt(i, t.m)); shade.castShadow = true; shade.computeBoundingSphere(); group.add(shade); let frames = 0; // only there for the shadow picture, which is drawn once
    const last = new THREE.Vector3(1e9, 0, 0), most = 90, reach = 48;
    return p => { // called every frame, does something only when you have walked a few metres
      if (shade.parent && ++frames > 3) { shade.removeFromParent(); shade.dispose(); } if (Math.hypot(p.x - last.x, p.z - last.z) < 5) return; last.copy(p); all.forEach(t => { t.d = Math.hypot(t.x - p.x, t.z - p.z); }); const by = [...all].sort((x, y) => x.d - y.d); let k = 0, f = 0;
      for (const t of by) if (k < most && t.d < reach) { for (const o of full) { o.setMatrixAt(k, m4.multiplyMatrices(t.m, o.at)); o.setColorAt(k, o.material.transparent || o.material.alphaTest ? t.c : tone.setRGB(1, 1, 1)); } k++; } else { far.setMatrixAt(f, t.m); far.setColorAt(f++, t.c); }
      far.count = f; for (const o of full) o.count = k; for (const o of [far, ...full]) { o.instanceMatrix.needsUpdate = true; o.instanceColor.needsUpdate = true; }
    };
  }
  async makePool(map, group) { // still blue water with small ripples
    const [x0, x1, z0, z1, y, color = 0x2fa6b8, thick = 0.42] = map.pool, g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2), n = (await tex('sea_n')).clone(); n.wrapS = n.wrapT = THREE.RepeatWrapping; n.repeat.set((x1 - x0) / 3.2, (z1 - z0) / 3.1);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, normalMap: n, normalScale: new THREE.Vector2(0.22, 0.22), roughness: 0.04, transparent: true, opacity: thick, depthWrite: false, emissive: 0x0b6f86, emissiveIntensity: this.night && thick < 0.5 ? 0.55 : 0 })); m.renderOrder = 1; m.onBeforeRender = () => { const t = performance.now() / 1000; n.offset.set(t * 0.012, Math.sin(t * 0.3) * 0.02); }; m.receiveShadow = true; group.add(m);
  }

  async makeRocks(map, group, solid) {
    const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, n = map.wide ? 700 : 70;
    for (let i = 0; i < p.count; i++) { v3.fromBufferAttribute(p, i); const k = 0.62 + noise(v3.x * 1.7 + 9, v3.y * 1.7 + v3.z * 2.3) * 0.62; p.setXYZ(i, v3.x * k, v3.y * k * 0.75, v3.z * k * 0.85); }
    g.computeVertexNormals();
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) * 0.7 + p.getY(i) * 0.5, p.getZ(i) * 0.7 + p.getY(i) * 0.5);
    const mat = map.alp ? this.crag : this.soil;
    const inst = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ map: mat.map, normalMap: mat.normalMap, roughness: 0.95, color: map.warm ? 0xfff0d8 : 0xd8d8d8 }), n); if (map.alp) inst.material.color.setRGB(2, 2, 1.95);
    const low = new THREE.IcosahedronGeometry(0.85, 1); low.deleteAttribute('uv'); low.deleteAttribute('normal');
    let count = 0;
    for (let i = 0; i < n; i++) {
      const a = hash(i, 1) * 6.28, r = map.nav * 0.72 + hash(i, 2) * 150, [sx, sz] = map.spawn;
      let x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (map.wide) { x = (hash(i, 1) - 0.5) * 2.1 * map.nav; z = (hash(i, 2) - 0.5) * 2.1 * map.nav; if (map.bare?.(x, z) || map.trails?.on(x, z)) continue; } else if (i < 9) { x = sx + (hash(i, 5) - 0.5) * 34; z = sz - 5 - hash(i, 6) * 14; }
      if (this.id === 'range' && x > STRIP.x - 20 && x < 60 || Math.hypot(x - sx, z - sz) < 3 || map.building && Math.abs(x) < 32 && Math.abs(z + 8) < 32 || map.sea && (i < 9 || Math.abs(x) < 70 && z > -62) || map.clean && Math.abs(x) < 52 && Math.abs(z) < 60) continue;
      const s = 0.3 + hash(i, 3) ** 3 * 2.4 + (i < 9 ? 0.25 : 0);
      m4.compose(new THREE.Vector3(x, map.height(x, z) + s * 0.12, z), q4.setFromEuler(new THREE.Euler(hash(i, 7) - 0.5, a * 5, 0)), v3.setScalar(s));
      inst.setMatrixAt(count++, m4);
      if (s > 0.5) solid.push(made(low.clone().applyMatrix4(m4), 1000));
    }
    inst.count = count;
    inst.castShadow = inst.receiveShadow = true; inst.computeBoundingSphere();
    group.add(inst); await this.herds.add(inst);
  }

  // ---------- Collision questions ----------
  hit(from, dir, max) { // first solid thing along a line
    this.ray0.origin.copy(from); this.ray0.direction.copy(dir);
    let best = this.bvh.raycastFirst(this.ray0, THREE.DoubleSide, 0, max);
    for (const m of this.movers) if (!m.net) best = m.ray(from, dir, best ? best.distance : max ?? Infinity) ?? best;
    return best;
  }
  thick(hit) { // how much the surface a bullet just met takes out of it
    if (hit.face?.a === undefined || hit.mover) return hit.mover?.thick ?? 40; let lo = 0, hi = this.stuff.length - 1; while (lo < hi) { const m = lo + hi >> 1; if (hit.face.a < this.stuff[m][0]) hi = m; else lo = m + 1; } return this.stuff[lo][1];
  }
  clear(a, b) { const d = v3.subVectors(b, a), len = d.length(); return !this.hit(a, d.divideScalar(len), len - 0.05); }
  floor(x, y, z, max = 400) { const h = this.hit(new THREE.Vector3(x, y, z), dn, max); return h ? h.point.y : null; }
  // pushes a standing person out of walls. p = feet position
  push(p, height, radius) {
    let moved = false;
    for (let pass = 0; pass < 3; pass++) {
      seg.start.set(p.x, p.y + 0.55 + radius, p.z); seg.end.set(p.x, p.y + Math.max(height - 0.05, 0.6 + radius), p.z);
      bounds.makeEmpty().expandByPoint(seg.start).expandByPoint(seg.end).expandByScalar(radius);
      let best = radius, found = false;
      this.bvh.shapecast({
        intersectsBounds: b => b.intersectsBox(bounds),
        intersectsTriangle: tri => {
          const d = tri.closestPointToSegment(seg, onTri, onSeg);
          if (d < best) { best = d; found = true; away.subVectors(onSeg, onTri); }
        },
      });
      if (!found) break;
      away.y = 0;
      const len = away.length();
      if (len < 1e-5) break;
      p.addScaledVector(away, (radius - best) / len + 0.0001);
      moved = true;
    }
    for (const m of this.movers) if (m.push(p, height, radius)) moved = true;
    return moved;
  }

  // ---------- Walking grid: one square per metre on every floor of a building, NaN = blocked ----------
  async makeNav(map) {
    const st = this.step = map.step ?? 1, n = this.n = map.nav * 2 / st + 1, half = map.nav, S = this.flat = n * n, F = map.wide ? 1 : 4, g = this.grid = new Float32Array(S * F).fill(NaN); this.tall = new Uint8Array(S);
    const box = new THREE.Box3(), id = new THREE.Matrix4();
    for (let j = 0; j < n; j++, await breathe()) for (let i = 0; i < n; i++) {
      const x = i * st - half, z = j * st - half, low = map.height(x, z), k = j * n + i, busy = this.busy[k], top = busy ? this.floor(x, low + 40, z, 60) ?? low : low; if (map.wide && !busy) { if (low > (map.pool ? map.pool[4] - 0.23 : map.isle ? -0.35 : -1e4)) g[k] = low; continue; } this.tall[k] = top > low + 2.6 ? 1 : 0;
      for (let f = 0; f < (this.tall[k] ? F : 1); f++) {
        const y = this.floor(x, low + 1.3 + f * 3.45 + (f ? 0.15 : 0), z, f ? 3.58 : 3);
        if (y === null || y < (map.pool ? map.pool[4] - 0.23 : map.sea || map.isle ? -0.35 : -1e4) || f && y < low + 1.31 || map.caches?.some(c => Math.hypot(x - c[0], z - c[1]) < 1.6) || this.movers.some(m => m.net && m.near(x, y, z, 0.35))) continue;
        if (f && !(Math.abs(g[k + (f - 1) * S] - y) > 1.7) && !Number.isNaN(g[k + (f - 1) * S])) continue;
        if (busy && this.crates.some(([b, inv]) => b.containsPoint(v3.set(x, y + 0.8, z).applyMatrix4(inv)))) continue; // inside a container
        if (busy && this.seats.some(b => y > b.min.y + 0.2 && y < b.max.y + 0.1 && x > b.min.x - 0.1 && x < b.max.x + 0.1 && z > b.min.z - 0.1 && z < b.max.z + 0.1)) continue;
        box.min.set(x - 0.32, y + 0.45, z - 0.32); box.max.set(x + 0.32, y + 1.75, z + 0.32);
        if (!busy || !this.bvh.intersectsBox(box, id)) g[k + f * S] = y;
      }
    }
    if (map.wide) for (const [x, z] of map.forest ?? []) { const i = Math.round((x + half) / st), j = Math.round((z + half) / st), k = j * n + i; if (i >= 0 && j >= 0 && i < n && j < n && Math.hypot(i * st - half - x, j * st - half - z) < 0.7) g[k] = NaN; } // a tree stands on it
    this.steep = new Set(); // stairs: steeper than a step between two squares, but with steps in between
    for (let k = 0; k < (map.wide ? 0 : g.length); k++) { if (!(k & 1023)) await breathe(); if (!this.tall[k % S] || Number.isNaN(g[k])) continue; const c = k % S, x = c % n - half, z = Math.floor(c / n) - half;
      for (const [a, b] of [[1, 0], [0, 1]]) for (let f = 0; f < F; f++) {
        const m = c + a + b * n + f * S, up = g[m] - g[k]; if (!(Math.abs(up) >= 0.55 && Math.abs(up) < 1.05)) continue;
        const h = [0.25, 0.5, 0.75].map(t => this.floor(x + a * t, Math.max(g[m], g[k]) + 0.4, z + b * t, 2)); h.unshift(g[k]); h.push(g[m]); if (h.every((y, i) => !i || y !== null && (y - h[i - 1]) * Math.sign(up) > -0.05 && Math.abs(y - h[i - 1]) < 0.45)) { this.steep.add(k * 65536 + m % 65536); this.steep.add(m * 65536 + k % 65536); }
      } }
    this.cut = new Set(); // no stepping from one square to the next through a handrail
    if (map.wide) for (let k = 0; k < S; k += k & 1023 ? 1 : (await breathe(), 1)) if (this.busy[k] && !Number.isNaN(g[k])) for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { // squares are far apart here: no stepping through a wall that stands in between
      const m = k + a + b * n; if (m < 0 || m >= S || Number.isNaN(g[m])) continue; const x = (k % n + a / 2) * st - half, z = (Math.floor(k / n) + b / 2) * st - half, y = Math.max(g[k], g[m]);
      box.min.set(x - 0.3, y + 0.45, z - 0.3); box.max.set(x + 0.3, y + 1.75, z + 0.3); if (this.bvh.intersectsBox(box, id)) { this.cut.add(k * 65536 + m); this.cut.add(m * 65536 + k); }
    }
    const side = (ax, az, bx, bz, x, z) => (bx - ax) * (z - az) - (bz - az) * (x - ax);
    for (const [x0, y0, z0, x1, y1, z1] of map.building?.rails ?? []) for (let z = Math.floor(Math.min(z0, z1)) - 1; z <= Math.max(z0, z1) + 1; z++) for (let x = Math.floor(Math.min(x0, x1)) - 1; x <= Math.max(x0, x1) + 1; x++) for (let f = 0; f < F; f++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const k = (z + half) * n + x + half + f * S, p = side(x0, z0, x1, z1, x, z), q = side(x0, z0, x1, z1, x + a, z + b); if (!(p * q < 0) || side(x, z, x + a, z + b, x0, z0) * side(x, z, x + a, z + b, x1, z1) > 0) continue;
      const t = p / (p - q), l = Math.hypot(x1 - x0, z1 - z0), u = ((x + a * t - x0) * (x1 - x0) + (z + b * t - z0) * (z1 - z0)) / (l * l), up = g[k] - y0 - (y1 - y0) * u; if (up > -0.9 && up < 0.9) this.cut.add(k * 65536 + (z + b + half) * n + x + a + half);
    }
    // narrow stairs fall between the squares, so they are given as a line to walk along from one floor to the next
    this.links = new Map(); const end = p => { let best = -1, far = 1.6; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = Math.round(p.x + a), z = Math.round(p.z + b), c = (z + half) * n + x + half; for (let f = 0; f < F; f++) { const d = Math.hypot(x - p.x, z - p.z); if (Math.abs(g[c + f * S] - p.y) < 0.4 && d < far) { far = d; best = c + f * S; } } } return best; };
    for (const way of map.wide ? [] : this.ways) { const a = end(way[0]), b = end(way.at(-1)); if (a < 0 || b < 0) continue; const cost = way.reduce((s, p, i) => s + (i ? p.distanceTo(way[i - 1]) : 1), 0); for (const [k, to, via] of [[a, b, way], [b, a, [...way].reverse()]]) this.links.set(k, [...this.links.get(k) ?? [], { to, cost, via }]); }
    this.cost = new Float32Array(S * F); this.from = new Int32Array(S * F); this.seen = new Int32Array(S * F); this.done = new Int32Array(S * F); this.stamp = 0;
    // squares reachable from the middle of the map, so nobody spawns in a sealed room
    this.open = new Uint8Array(S * F);
    let start = -1, best = 1e9;
    for (let k = 0; k < S; k++) if (!Number.isNaN(g[k])) { const d = Math.hypot(k % n * st - half - (map.core?.[0] ?? 3), Math.floor(k / n) * st - half - (map.core?.[1] ?? 1)); if (d < best) { best = d; start = k; } }
    const todo = [start]; this.open[start] = 1; this.free = [];
    while (todo.length) { const k = todo.pop(); if (!(this.free.push(k) & 1023)) await breathe(); this.near(k, m => { if (!this.open[m]) { this.open[m] = 1; todo.push(m); } }); }
  }
  at(c, y, k) { // the square in this column you can step to from height y
    const S = this.flat, g = this.grid; for (let m = c; m < g.length; m += S) { if (Math.abs(g[m] - y) < 0.55 * this.step || k >= 0 && this.steep.has(k * 65536 + m % 65536)) return m; if (!this.tall[c]) break; } return -1;
  }
  near(k, f) {
    const n = this.n, c = k % this.flat, i = c % n, j = (c - i) / n, y = this.grid[k], stairs = this.tall[c] ? k : -1;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      if (!a && !b || i + a < 0 || i + a >= n || j + b < 0 || j + b >= n) continue;
      const m = this.at(c + a + b * n, y, a && b ? -1 : stairs); if (m < 0 || this.cut.has(k * 65536 + c + a + b * n)) continue;
      if (a && b && (this.at(c + a, y, -1) < 0 || this.at(c + b * n, y, -1) < 0)) continue;
      f(m, a && b ? 1.414 : 1);
    }
    for (const l of this.links.get(k) ?? []) f(l.to, l.cost);
  }
  cell(p) { // closest walkable square to a position, on the same floor when there is one
    const n = this.n, S = this.flat, h = this.map.nav, i = clamp(Math.round((p.x + h) / this.step), 0, n - 1), j = clamp(Math.round((p.z + h) / this.step), 0, n - 1); let other = -1;
    for (let r = 0; r < 7; r++) { for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
      if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
      const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= n || y >= n) continue;
      const c = y * n + x; if (!this.tall[c]) { if (this.open[c]) return c; continue; }
      let best = -1, far = 1e9; for (let m = c; m < this.grid.length; m += S) if (this.open[m]) { const d = Math.abs(this.grid[m] - p.y); if (d < far) { far = d; best = m; } }
      if (best >= 0) { if (far < 1.7) return best; if (other < 0) other = best; }
    } if (other >= 0 && r > 2) return other; }
    return other;
  }
  spot(k, out = new THREE.Vector3()) { const c = k % this.flat; return out.set(c % this.n * this.step - this.map.nav, this.grid[k], Math.floor(c / this.n) * this.step - this.map.nav); }
  path(a, b) { // shortest walk between two positions
    const s = this.cell(a), e = this.cell(b), n = this.n;
    if (s < 0 || e < 0) return [];
    const S = this.flat, id = ++this.stamp, ex = e % S % n, ez = Math.floor(e % S / n), heap = [];
    const add = (k, c) => { let i = heap.push([c, k]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const take = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (let i = 0; ;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return top[1]; };
    this.cost[s] = 0; this.seen[s] = id; this.from[s] = -1; add(s, 0);
    for (let guard = 0; heap.length && guard < 60000; guard++) {
      const k = take();
      if (k === e) break;
      if (this.done[k] === id) continue; this.done[k] = id;
      this.near(k, (m, d) => {
        const c = this.cost[k] + d;
        if (this.seen[m] === id && this.cost[m] <= c) return;
        this.seen[m] = id; this.cost[m] = c; this.from[m] = k;
        add(m, c + Math.hypot(m % S % n - ex, Math.floor(m % S / n) - ez));
      });
    }
    if (this.seen[e] !== id) return [];
    const list = [];
    for (let k = e; k >= 0 && k !== s; k = this.from[k]) { list.push(this.spot(k)); const l = this.links.get(this.from[k])?.find(l => l.to === k); if (l) for (const p of [...l.via].reverse()) list.push(Object.assign(p.clone(), { stair: true })); }
    return list.reverse();
  }
}
const STAIRS = { plaster: [[[-7.6, 0.3, -3], [-8.5, 0.6, -3], [-9.6, 1.26, -3.2], [-9.7, 1.4, -2.6], [-9.7, 3.6, 0.3]], [[-8, 3.6, 0.3], [-8, 6.9, -3.5]]] }; // where the middle of each flight runs, seen from the middle of the building
const seg = new THREE.Line3(), bounds = new THREE.Box3(), onTri = new THREE.Vector3(), onSeg = new THREE.Vector3(), away = new THREE.Vector3();
const id2tint = id => id === 'range' ? [1.15, 1.12, 0.98] : [0.85, 0.86, 0.86];

// ---------- Solid boxes that can move or vanish: doors, stockpiles. Also wire fences, which stop people but not bullets ----------
const lo = new THREE.Vector3(), ld = new THREE.Vector3();
export class Mover {
  constructor(box, matrix, o = {}) { this.box = box.clone(); this.m = new THREE.Matrix4(); this.inv = new THREE.Matrix4(); this.mid = new THREE.Vector3(); this.r = box.getSize(ld).length() / 2; Object.assign(this, o); this.set(matrix); }
  set(matrix) { this.m.copy(matrix); this.inv.copy(matrix).invert(); this.box.getCenter(this.mid).applyMatrix4(matrix); }
  ray(from, dir, max) {
    if (this.off) return null; lo.subVectors(this.mid, from); const t = lo.dot(dir); if (t < -this.r || t > max + this.r || lo.lengthSq() - t * t > this.r * this.r) return null;
    lo.copy(from).applyMatrix4(this.inv); ld.copy(dir).transformDirection(this.inv); let near = 0, far = max, face = -1, sign = 1;
    for (let i = 0; i < 3; i++) {
      const o = lo.getComponent(i), v = ld.getComponent(i), a = this.box.min.getComponent(i), b = this.box.max.getComponent(i);
      if (Math.abs(v) < 1e-7) { if (o < a || o > b) return null; continue; }
      let t0 = (a - o) / v, t1 = (b - o) / v; if (t0 > t1) [t0, t1] = [t1, t0]; if (t0 > near) { near = t0; face = i; sign = v > 0 ? -1 : 1; } if (t1 < far) far = t1; if (near > far) return null;
    }
    if (face < 0) return null; // started inside
    return { distance: near, point: new THREE.Vector3().copy(dir).multiplyScalar(near).add(from), face: { normal: new THREE.Vector3().setComponent(face, sign).transformDirection(this.m) }, mover: this };
  }
  gap(x, y, z, tall) { // how far a spot is from the box, seen from above. lo ends up as the way out
    lo.set(x, y, z).applyMatrix4(this.inv); if (lo.y > this.box.max.y || lo.y + tall < this.box.min.y) return 9;
    const cx = clamp(lo.x, this.box.min.x, this.box.max.x), cz = clamp(lo.z, this.box.min.z, this.box.max.z); ld.set(lo.x - cx, 0, lo.z - cz); return ld.length();
  }
  near(x, y, z, r) { return this.gap(x, y, z, 1.7) < r; }
  push(p, height, radius) {
    if (this.off || Math.abs(p.x - this.mid.x) > this.r + 1 || Math.abs(p.z - this.mid.z) > this.r + 1) return false;
    const d = this.gap(p.x, p.y + 0.3, p.z, height - 0.3); if (d >= radius) return false;
    if (d < 1e-4) { const x = lo.x - (this.box.min.x + this.box.max.x) / 2, z = lo.z - (this.box.min.z + this.box.max.z) / 2, sx = (this.box.max.x - this.box.min.x) / 2 - Math.abs(x), sz = (this.box.max.z - this.box.min.z) / 2 - Math.abs(z); if (sx < sz) ld.set(Math.sign(x) || 1, 0, 0).multiplyScalar(sx + radius); else ld.set(0, 0, Math.sign(z) || 1).multiplyScalar(sz + radius); } else ld.multiplyScalar((radius - d) / d);
    const len = ld.length(); if (this.yield?.(p, ld, len)) return false; ld.transformDirection(this.m); p.addScaledVector(ld, len + 1e-4); return true;
  }
}

// lets the headset draw a picture in the middle of long work
const chan = new MessageChannel(); let lung = 0, slice = 10; // where drawing is slow, loading gets just as much time as the pictures
export const breathe = async () => { const t = performance.now(); if (t - lung < slice) return; await new Promise(go => { chan.port1.onmessage = go; chan.port2.postMessage(0); }); lung = performance.now(); slice = Math.min(2000, Math.max(10, lung - t)); };
// everything you can bump into or shoot, sorted so it can be searched fast. The big maps do that beside the game, so the picture keeps moving
async function sorted(g) {
  if (g.attributes.position.count > 400000) try {
    const at = f => new URL(`../vendor/${f}`, import.meta.url).href, code = (await (await fetch(at('three-mesh-bvh.js'))).text()).replace("from 'three'", `from '${at('three.module.js')}'`);
    const url = URL.createObjectURL(new Blob([code, '\nonmessage = e => { const b = MeshBVH.serialize(new MeshBVH(new BufferGeometry().setAttribute("position", new BufferAttribute(e.data, 3))), { cloneBuffers: false }); postMessage(b, [...b.roots, b.index.buffer]); };'], { type: 'text/javascript' })), side = new Worker(url, { type: 'module' });
    const data = await new Promise((good, bad) => { side.onmessage = e => good(e.data); side.onerror = bad; side.postMessage(g.attributes.position.array); }).finally(() => { side.terminate(); URL.revokeObjectURL(url); });
    return MeshBVH.deserialize(data, g);
  } catch (e) { console.warn('built the slow way', e.message); }
  return new MeshBVH(g);
}
// the same for the huge maps, with small details left out, to save memory
function light(mesh) {
  const G = mesh.geometry, p = G.attributes.position, pos = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) v3.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).toArray(pos, i * 3);
  let index = new Uint32Array(G.index.array); if (G.userData.solid !== undefined) index = index.subarray(0, G.userData.solid); // a town building says itself which part you can bump into
  else { [index] = MeshoptSimplifier.simplify(index, pos, 3, 0, 0.02, ['ErrorAbsolute']); if (index.length > 900) [index] = MeshoptSimplifier.simplifySloppy(index, pos, 3, null, 900, 0.12 / MeshoptSimplifier.getScale(pos, 3)); }
  const out = new Float32Array(index.length * 3); index.forEach((k, i) => { for (let a = 0; a < 3; a++) out[i * 3 + a] = pos[k * 3 + a]; });
  return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(out, 3));
}
// a copy of a shape with nothing but its corner positions, used for collision
function plain(mesh) {
  const src = mesh.geometry, p = src.attributes.position, idx = src.index, out = new Float32Array(idx.count * 3);
  for (let i = 0; i < idx.count; i++) { v3.fromBufferAttribute(p, idx.getX(i)).applyMatrix4(mesh.matrixWorld); v3.toArray(out, i * 3); }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(out, 3));
}
