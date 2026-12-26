// The Valley: a mountain camp to watch and shoot into from a ridge almost 300 metres away
const C = -125; // the middle of the camp lies this far north of the middle of the map
export const VALLEY = ({ hills, noise, smooth, lerp, row, stack, inside, NEST, HOUSE }) => {
  const FLAT = [[6, 166.6, 6.4], [104, 176, 8], [-62, 118, 4], [66, 84, 4]]; // level spots: where you start, the pickup, two good places to shoot from
  const land = (x, z) => {
    const d = z - C, r = Math.hypot(x, d), far = Math.hypot(x, z), wet = Math.hypot((x + 112) / 46, (d - 8) / 34) + (noise(x * 0.05, z * 0.05 + 9) - 0.5) * 0.45, up = (d - 85) / 205, open = 1 - 0.85 * smooth(d, 60, 110) * Math.exp(-((x / 26) ** 2)); // open: a clear view down to the camp
    return (up < 0 ? 0 : up < 1 ? 49 * up ** 1.55 : 49 + (d - 290) * 0.06) + smooth(d, 330, 800) * 110 * hills(x * 0.005 + 4, z * 0.005) * 2 + smooth(-d, 72, 420) * 175 * (0.55 + 0.9 * hills(x * 0.007, z * 0.007)) + smooth(Math.abs(x), 120, 520) * hills(x * 0.005 + 8, z * 0.005) * 90
      + smooth(far, 420, 1150) * hills(x * 0.0026 + 2, z * 0.0026) * 560 + smooth(r, 66, 130) * smooth(wet, 1.1, 2) * open * ((noise(x * 0.045 + 7, z * 0.045) - 0.5) * 7 + (noise(x * 0.19, z * 0.19) - 0.5) * 1.1)
      - 4 * (1 - smooth(wet, 0.55, 1.15)); // the lake
  };
  const camp = (list) => list.map(([n, x, z, ...o]) => [n, x, z + C, ...o]);
  const height = (x, z) => { let y = land(x, z); for (const [px, pz, r] of FLAT) { const l = Math.hypot(x - px, z - pz); const w = r > 6 && r < 7 ? 1.9 : 2.6; if (l < r * w) y = lerp(land(px, pz), y, smooth(l, r, r * w)); } return y; };
  // pines grow in patches, never in the camp, the lake, on the road, or right in front of where you start
  const forest = [];
  for (let i = 0; forest.length < 1150 && i < 9000; i++) {
    const h = k => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); }, x = (h(1) - 0.5) * 760, z = (h(2) - 0.5) * 760, d = z - C;
    if (noise(x * 0.022 + 3, z * 0.022 + 5) < 0.4 + 0.12 * h(3) || Math.hypot(x, d) < 76 || Math.hypot((x + 112) / 54, (d - 8) / 42) < 1 || Math.abs(d - 56) < 8) continue;
    if (FLAT.some(([a, b, r]) => Math.hypot(x - a, z - b) < r + 3 || z < b && z > C + 100 && Math.abs(x - a * (z - C) / (b - C)) < 9 + (b - z) * 0.13) || height(x, z) > 170) continue;
    forest.push([x, z, 0.75 + h(4) * 0.75, h(5) * 6.28]);
  }
  return {
    height, forest, alp: true, tint: { tent: [2.3, 2.2, 1.7], crag: [2.1, 2.1, 2.05], crag3: [2.3, 2.3, 2.2] }, lawn: true, plants: 2600, inner: 210, reach: [-1500, 1500, -1500, 1500], nav: 190, field: [-58, 58, C - 52, C + 58], gravel: [0, C, 40, 34], spawn: [6, 160, 0], pool: [-172, -52, C - 38, C + 54, -1.15, 0x23464a, 0.86],
    sun: [38, 236], light: 7.6, env: 0.34, back: 0.64, sky: { cover: 0.42, density: 0.36 }, fog: [0xa9bccd, 0.00075],
    roads: [[0, C + 56, 6, 560, 90]],
    props: [
      ...camp([
        ['barn', -30, -22, 90], ['house', 6, -30, 180], ['house', 34, -26, 90], ...[-36, -23.5, -11].map(x => ['tent', x, 17, 0]), ['tent', 16, 20, 90], ['huey', 38, 14, 205], ['watchtower', -48, 36, 45], ['watchtower', 50, -40, 45], ['watchtower', 50, 38, 45],
        ...row('hesco', -34, 47, 1.55, 0, 18, 0), ...row('hesco', 8, 47, 1.55, 0, 18, 0), ...row('wirefence', -56, -44, 0, 4.55, 9, 90), ...row('wirefence', 56, -34, 0, 4.55, 8, 90),
        ['truck', 2, 6, 100], ['truck', -14, -34, 84], ['pickup', 14, -6, 30], ['pickup', -42, 2, 170], ['pickup', 20, 40, 95], ['container', 24, -8, 0], ['container', 24, -11.2, 0], ['container', -10, -12, 70], ['generator', -4, -20, 0], ['generator', 42, -10, 90],
        ['dtable', 0, -14, 0], ['radio', 0.1, -14, 170, 0.8, 0.78], ['barrel', 30, 24, 0], ['barrel', 30.8, 24.4, 40], ['barrel', 30.2, 25.2, 80], ['barrel', -22, -8, 0], ['milcrate', 10, 8, 20], ['milcrate', -18, 8, 100], ['rifleboxes', -28, 6, 0], ['rifleboxes', 8, 26, 90], ['ammobox', 1, 38, 0], ['woodbox', -40, -8, 20], ['pallet', -6, 26, 40],
        ...stack(18, 8, 20), ...stack(-34, -4, 60), ...stack(-2, 30, 10), ...inside(0, 40, 0, NEST), ...inside(-26, 32, 0, NEST), ...inside(28, 33, 0, NEST), ...inside(6, -30, 180, HOUSE), ...inside(34, -26, 90, HOUSE), ['jersey', -3, 52, 80], ['jersey', 3, 60, 100], ['sandbagpile', 14, 34, 0], ['pole', -30, 52, 0], ['pole', 34, 52, 0], ['fence', -20, -44, 0], ['fence', 18, -46, 0],
      ]),
      ['crag', -28, 150, 40, 1, -1.6], ['crag', 122, 120, 200, 1, -2], ['crag', -110, 60, 110, 1.1, -2], ['crag2', 44, 166, 60, 1, -1.5], ['crag3', -70, 124, 250, 0.7, -1], ['crag3', 75, 89, 130, 0.6, -0.8], ['crag', 30, 20, 300, 0.7, -1.4], ['crag', -56, -10, 20, 0.8, -1.6], ['crag2', 150, -60, 0, 1.4, -3], ['crag2', -20, -262, 0, 1.8, -5], ['crag', 70, -240, 80, 1.5, -4], ['crag', -90, -220, 10, 1.4, -4],
    ],
    posts: [[-48, C + 36, 9.4, 0.4], [50, C - 40, 9.4, 0], [50, C + 38, 9.4, 0]],
    heart: [0, C], // the middle of the camp
    stops: [[0, C - 11], [6, C - 22], [33, C + 6], [-20, C + 10], [12, C + 14], [1, C + 34]], // where the target goes during the day
    exit: [104, 176], exitProp: ['pickup', 109, 180, 40],
  };
};
