// The Airfield: a kilometre of runway, a flight line with every vehicle there is, and a target field north of it. Nobody shoots back
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HALF, NAV, lattice } from './wide.js';
import { tex } from './core.js';
import { lit } from './light.js';
import { flat, painted, slabs } from './airport.js';
import { park } from './rides.js';
import { dummies } from './tanks.js';

const Y = 20, RUN = [-560, 520], APRON = [52, 232, 296, 470]; // height of the field, where the runway starts and ends (it runs along z, 46 m wide), the apron from x to x and z to z
const paved = (x, z, m = 0) => Math.abs(x) < 24 + m && z > RUN[0] - m && z < RUN[1] + m || x > APRON[0] - m && x < APRON[1] + m && z > APRON[2] - m && z < APRON[3] + m || x > 20 && x < 56 + m && (z > 340 - m && z < 364 + m || z > -500 - m && z < -480 + m) || x > 48 - m && x < 62 + m && z > -500 && z < 300;

export const FIELD = ({ hills, noise, smooth, lerp, row, stack }) => {
  const land = (x, z) => { const r = Math.max(Math.abs(x - 60) * 1.15, Math.abs(z)); return lerp(Y, Y + hills(x * 0.0026 + 4, z * 0.0026 + 8) * 60 + hills(x * 0.011, z * 0.011 + 3) * 7 + smooth(r, 1200, 2600) * (0.25 + hills(x * 0.0017 + 2, z * 0.0017)) * 380, smooth(r, 640, 980)); };
  const height = lattice(land), cover = (x, z) => { const k = smooth(noise(x * 0.006 + 13, z * 0.006 + 2) * 0.72 + noise(x * 0.022, z * 0.022 + 5) * 0.28, 0.3, 0.52), r = Math.max(Math.abs(x - 60) * 1.05, Math.abs(z) * 0.92); return k * smooth(r, 590, 700); };
  const forest = [], GAP = 8.4, m = Math.floor((HALF - 6) / GAP);
  for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) {
    const s = (i + 400) * 811 + (j + 400) * 13 + 5, h = k => { const v = Math.sin(s * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); }, x = (i + (h(1) - 0.5) * 0.86) * GAP, z = (j + (h(2) - 0.5) * 0.86) * GAP, c = cover(x, z);
    if (h(3) > c * 0.58 || !c) continue; forest.push([x, z, 0.62 + h(4) * 0.5 + c * 0.42, h(5) * 6.28, h(6)]);
  }
  forest.sort((a, b) => a[4] - b[4]);
  const N = [100, 335]; // the middle of the front of the flight line
  return {
    height, forest, cover, places: [['Flight line', ...N, 60]], wide: true, step: 2, alp: true, lawn: true, plants: 6500, inner: HALF, reach: [-HALF, HALF, -HALF, HALF], nav: NAV, gravel: [0, 0, 0, 0], spawn: [118, 416, 0], heart: [0, 0], core: [118, 400], field: [-NAV, NAV, -NAV, NAV],
    bare: paved, grass: (x, z) => paved(x, z, 1) ? 0 : 1 - cover(x, z) * 0.6, paving: true,
    sun: [36, 214], light: 7.4, env: 0.35, back: 0.64, sky: { cover: 0.4, density: 0.36 }, fog: [0xa9bccd, 0.00072],
    props: [
      ['hangar2', 206, 440, 0], ['hangar2', 184, 440, 0], ['hangar3', 214, 392, 270], ['hangar3', 214, 366, 270], ['atc', 250, 330, 200], ['generator', 243, 322, 0], ['generator', 226, 412, 90],
      ...[258, 266, 274].flatMap(x => [['tent', x, 372, 0], ['tent', x, 392, 0]]), ['tent', 262, 414, 90], ['guardtower', 292, 300, 0], ['guardtower', 292, 470, 0], ['gate', 292, 382, 90],
      ...row('hesco', 58, 284, 1.55, 0, 14, 0), ...row('hesco', 186, 284, 1.55, 0, 14, 0), ...row('jersey', 64, 474, 3.4, 0, 14, 0),
      ['truck', 184, 446, 180], ['truck', 206, 436, 176], ['truck', 246, 400, 90], ['truck', 246, 406, 92], ['pickup', 238, 350, 20], ['forklift', 196, 418, 200], ['bagcart', 168, 414, 80], ['container', 64, 452, 90], ['container', 67.2, 452, 90], ['container', 232, 456, 90], ['container', 80, 462, 0],
      ['rifleboxes', 112, 332, 0], ['ammobox', 142, 336, 30], ['milcrate', 146, 335, 80], ['milcrate', 147.6, 336.4, 10], ['milbox', 151, 338, 40], ['barrel', 172, 402, 0], ['barrel', 172.8, 402.6, 30], ['barrel', 172.2, 403.4, 60], ['pallet', 176, 406, 20], ...stack(178, 412, 10), ['workbench', 199, 428, 180], ['dtable', 256, 384, 0],
      // the target field: wrecks, walls and boxes among the empty tanks
      ['wreck1', 96, 190, 40], ['wreck2', 176, 150, 110], ['wreck1', 240, 60, 200], ['wreck2', 60 + 40, 10, 300], ['wreck1', 300, -90, 20], ['wreck2', 180, -170, 80], ['container', 140, 170, 30], ['container', 220, 130, 80], ['container', 160, 40, 0], ['container', 280, -20, 60], ['container', 120, -90, 100], ['pillbox', 200, -40, 180], ['pillbox', 330, 90, 210], ['shack', 260, 160, 200], ['shack', 320, -180, 160], ['watchtower', 350, 0, 0],
      ...row('jersey', 110, 100, 3.4, 0, 5, 0), ...row('hesco', 190, 0, 1.55, 0, 8, 0), ['hedgehog', 150, 110, 0], ['hedgehog', 158, 112, 40], ['hedgehog', 166, 109, 80], ['crag', 380, 180, 40, 1, -1.4], ['crag', 400, -60, 200, 1.1, -1.4], ['crag', 90, -240, 80, 0.9, -1.4],
    ],
  };
};

// ---------- Runway, taxiway and apron, with their paint and lamps ----------
export async function pave(group, night) {
  const [a, b, c, d] = APRON, [z0, z1] = RUN, L = z1 - z0, mid = (z0 + z1) / 2, road = (await tex('road', 1)).clone(); road.wrapS = road.wrapT = THREE.RepeatWrapping; road.repeat.set(1, 1); road.needsUpdate = true;
  const strips = [[46, L, 0, mid], [12, 800, 55, -100], [32, 20, 38, 352], [32, 20, 38, -490]].map(([w, l, x, z]) => { const g = flat(w, l, x, z, Y + 0.02), u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) / 9, p.getZ(i) / 9); return g; });
  painted(group, mergeGeometries(strips), { map: road, color: 0x8f9294, onBeforeCompile: s => { lit(s); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
    vec3 near = texture2D(map, vec2(0.27 + 0.16 * sin(vMapUv.x * 1.7), 0.0) + vMapUv * vec2(0.05, 0.9)).rgb, far = texture2D(map, vMapUv * vec2(0.011, 0.043) + vec2(0.3, 0.1)).rgb; // the plain middle of a lane, so no road paint shows
    diffuseColor.rgb *= dot(near, vec3(0.333)) * (0.7 + dot(far, vec3(0.6)));
    diffuseColor.rgb *= 1.0 - 0.35 * exp(-pow(abs(vMapUv.x) * 9.0 - 3.2, 2.0) * 0.3) * smoothstep(20.0, 46.0, abs(vMapUv.y));`); }, customProgramCacheKey: () => 'runway' }); // black rubber where the wheels touch down
  await slabs(group, b - a, d - c, (a + b) / 2, (c + d) / 2, Y + 0.022);
  const y = Y + 0.05, white = [], gold = [];
  for (let z = z0 + 110; z < z1 - 100; z += 60) white.push(flat(0.9, 30, 0, z, y)); for (const s of [-1, 1]) white.push(flat(0.9, L, s * 22, mid, y)); // the middle and the edges
  for (const z of [z0 + 22, z1 - 22]) for (let i = 0; i < 12; i++) white.push(flat(1.8, 30, (i - 5.5) * 3.45, z, y)); for (const z of [z0 + 190, z1 - 190]) for (const s of [-1, 1]) white.push(flat(6, 45, s * 9, z, y));
  const digit = (n, x, z, turn) => { const c = document.createElement('canvas'); c.width = c.height = 256; const h = c.getContext('2d'); h.fillStyle = '#d6d6cf'; h.font = 'bold 230px sans-serif'; h.textAlign = 'center'; h.textBaseline = 'middle'; h.fillText(n, 128, 138); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; painted(group, flat(16, 18, x, z, y, 0).translate(-x, 0, -z).rotateY(turn).translate(x, 0, z), { map: t, transparent: true, depthWrite: false }); };
  digit('36', 0, z1 - 56, 0); digit('18', 0, z0 + 56, Math.PI);
  painted(group, mergeGeometries(white), { color: 0xd6d6cf });
  gold.push(flat(0.16, 800, 55, -100, y), flat(34, 0.16, 38, 352, y), flat(34, 0.16, 38, -490, y), flat(b - a - 4, 0.16, (a + b) / 2, 352, y), flat(b - a, 0.3, (a + b) / 2, c + 3, y));
  painted(group, mergeGeometries(gold), { color: 0xc99a1c });
  const lamps = (color, spots) => group.add(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(spots.flatMap(([x, z]) => [x, Y + 0.4, z]), 3)), new THREE.PointsMaterial({ color, size: 3.5, sizeAttenuation: false, fog: false })));
  if (night) { const line = (x, from, to, step) => { const l = []; for (let z = from; z <= to; z += step) l.push([x, z]); return l; }; lamps(0xfff0c8, [...line(-24, z0, z1, 54), ...line(24, z0, z1, 54)]); lamps(0x3a6bff, [...line(48, -480, 290, 35), ...line(62, -480, 290, 35)]); const end = z => Array.from({ length: 10 }, (_, i) => [(i - 4.5) * 4.6, z]); lamps(0x35ff6a, end(z1 + 3)); lamps(0xff3a28, end(z0 - 3)); }
}

export async function field(g) { // the mission: get in anything, shoot at anything
  const Z = 402; for (const [kind, x, z = Z] of [['jeep', 98], ['gunjeep', 105], ['bike', 110.5], ['bike', 113], ['post', 122], ['quad', 126.5], ['tank', 133], ['huey', 150, 384], ['apache', 174, 380], ['p40', 74, 380], ['p40', 0, 440]]) await park(g, kind, x, z, 0);
  g.everyFrame = await dummies(g, [['jeep', 112, 208], ['t90', 150, 196], ['jeep', 196, 176], ['t90', 210, 96], ['jeep', 128, 60], ['t90', 250, 10], ['t90', 150, -40], ['jeep', 210, -100], ['t90', 290, -130], ['t90', 140, -200]]);
  g.touched = () => {}; g.objective = () => dash(g);
}
export const dash = g => { // what the line of text says while you drive or fly
    const r = g.player.ride, K = r?.K; if (!r) return g.player.chute ? '' : 'Get in anything';
    if (K.air === 'plane') return r.landed ? r.power < 0.9 ? 'Runway, then full power' : r.v < 40 ? `${Math.round(r.v * 2.237)} mph. Pull up at 90` : 'Pull up' : `${Math.round(r.v * 2.237)} mph`;
    return K.air ? `${g.rides.filter(t => t.kind === 't90' && !t.wreck).length} empty tanks` : K.cannon || K.fixed ? 'Targets straight ahead' : `${Math.round(Math.abs(r.v) * 2.237)} mph`;
};
