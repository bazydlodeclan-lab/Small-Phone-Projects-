// The Island: about 330 metres across, with sea on every side. Seven places worth searching, pine woods in between
export const SITES = [['Radio hill', 4, -36, 12], ['Village', 0, 42, 46], ['Harbour', 122, 26, 32], ['Farm', 82, -82, 36], ['Quarry', -66, -92, 32], ['Army camp', -108, 42, 36], ['Fishing huts', 34, 134, 22]];
const LOW = 3.2, HILL = 17; // how high the places lie, and the hill in the middle
export const ISLAND = ({ hills, noise, smooth, lerp, row, stack, inside, NEST, HOUSE, FLATS }) => {
  const coast = (x, z) => { const a = Math.atan2(z, x); return 166 + 15 * Math.sin(a * 2 + 0.6) + 8 * Math.sin(a * 5 + 1.3) + 4 * Math.sin(a * 11); }; // how far the beach is from the middle
  const land = (x, z) => {
    const r = Math.hypot(x, z), d = coast(x, z) - r; if (d < 0) return Math.max(-9, d * 0.075);
    const peak = Math.exp(-(((x - 4) / 34) ** 2) - ((z + 38) / 30) ** 2);
    return 0.075 * Math.min(d, 34) + smooth(d, 22, 80) * (hills(x * 0.013 + 3, z * 0.013 + 8) * 19 - 3.4) + peak * 11 + (noise(x * 0.16, z * 0.16) - 0.5) * 0.5 * smooth(d, 14, 40);
  };
  const height = (x, z) => { let y = land(x, z); for (const [name, sx, sz, r] of SITES) { const l = Math.hypot(x - sx, z - sz), hill = name === 'Radio hill', edge = r * (hill ? 3.6 : 1.75); if (l < edge) y = lerp(hill ? HILL : LOW, y, smooth(l, r, edge)); } return y; };
  const roads = [[0, 42, 5, 86, 90], [0, 42, 5, 84, 0]], onRoad = (x, z) => Math.abs(z - 42) < 5 && Math.abs(x) < 46 || Math.abs(x) < 5 && Math.abs(z - 42) < 44;
  const forest = [];
  for (let i = 0; forest.length < 760 && i < 9000; i++) {
    const h = k => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); }, x = (h(1) - 0.5) * 340, z = (h(2) - 0.5) * 340;
    if (noise(x * 0.03 + 3, z * 0.03 + 5) < 0.42 + 0.14 * h(3) || Math.hypot(x, z) > coast(x, z) - 26 || onRoad(x, z) || SITES.some(([, a, b, r]) => Math.hypot(x - a, z - b) < r + 2)) continue;
    forest.push([x, z, 0.7 + h(4) * 0.7, h(5) * 6.28]);
  }
  const at = (sx, sz, list) => list.map(([n, x, z, ...o]) => [n, x + sx, z + sz, ...o]), homes = [[-29, 24, 90], [-29, 60, 90], [30, 26, 270], [31, 58, 270], [-12, 77, 180]], flats = [[17, 24, 0, 0], [-16, 60, 180, 1]];
  return {
    height, forest, alp: true, lawn: true, isle: true, sea: null, plants: 2300, inner: 192, reach: [-900, 900, -900, 900], nav: 182, gravel: [82, -82, 20, 20], spawn: [0, 42, 0], heart: [0, 42], core: [0, 42], field: [-165, 165, -165, 165],
    tint: { tent: [2.3, 2.2, 1.7], crag: [2.1, 2.1, 2.05], crag3: [2.3, 2.3, 2.2] }, sun: [36, 214], light: 7.4, env: 0.36, back: 0.64, sky: { cover: 0.4, density: 0.36 }, fog: [0xa9c0cf, 0.0011], roads,
    props: [
      // the village: two blocks of flats and five houses around a crossroads
      ...flats.flatMap(([x, z, t, k]) => [['plaster', x, z, t], ...inside(x, z, t, FLATS[k])]), ...homes.flatMap(([x, z, t]) => [['house', x, z, t], ...inside(x, z, t, HOUSE)]),
      ['shack', 14, 66, 180], ['shack', -36, 41, 90], ['pickup', 3, 60, 92], ['sedan', -2.6, 26, 90], ['wreck1', 20, 45, 80], ['truck', 36, 42, 95], ['dumpster', 23, 34, 0], ['dumpster', -8, 51, 180], ['trash', 25, 34, 40], ['generator', 11, 62, 0], ['barrel', 17, 66, 0], ['barrel', 17.7, 66.4, 30], ['fence', -20, 14, 0], ['fence', 24, 70, 0], ...stack(10, 48, 20), ...stack(-14, 36, 60), ...inside(-4, 43, 90, NEST), ['jersey', 6, 36, 20], ['jersey', 6.4, 38.4, 5], ['jersey', -6, 47, 200],
      ...[[-5, 12, 0], [5, 30, 180], [-5, 54, 0], [5, 74, 180]].map(([x, z, t]) => ['streetlight', x, z, t]),
      // the harbour: a yard full of containers and a jetty
      ...at(122, 26, [['container', -14, -12, 0], ['container', -14, -8.6, 0], ['container', -6, -14, 90], ['container', 3, -10, 20], ['container', 10, -14, 90], ['container', -16, 4, 90], ['container', -8, 6, 0], ['container', 0, 2, 90], ['container', 8, 4, 70], ['container', -10, 16, 10], ['container', 2, 16, 90], ['shack', 14, 14, 270], ['truck', -3, -4, 20], ['forklift', 5, 10, 130], ['forklift', -12, -1, 40], ['generator', 13, -6, 0], ['pallet', -4, 10, 20], ['pallet', 6, -4, 60], ['barrel', -18, 12, 0], ['barrel', -17.4, 12.6, 60], ['barrel', 12, 6, 20], ...stack(-2, -18, 10), ...stack(16, 2, 70), ['fence', -14, 24, 0], ['fence', -3, 25, 4], ['fishboat', 36, -14, 70], ['fishboat', 38, 12, 100]]),
      // the farm
      ...at(82, -82, [['barn', -14, -10, 0], ['barn', 14, -14, 90], ['house', 2, 14, 180], ...inside(2, 14, 180, HOUSE), ['shack', -18, 12, 90], ['truck', -2, -8, 30], ['pickup', 17, 6, 80], ['fence', -26, -18, 90], ['fence', -26, -6, 90], ['fence', 14, 28, 0], ['fence', 2, 28, 0], ['generator', -5, 4, 0], ['propane', -5, 9, 0], ...stack(4, -18, 30), ...stack(-20, 1, 50), ['pallet', 6, -2, 40], ['barrel', 8, -4, 0], ['barrel', 8.8, -3.5, 40], ['workbench', -11, 14, 180], ['wreck1', 24, 16, 30]]),
      // the quarry
      ...at(-66, -92, [['shack', -10, 8, 0], ['shack', 12, 12, 180], ['shack', 16, -6, 270], ['container', -4, -14, 30], ['container', 6, -16, 0], ['container', -18, -4, 90], ['crag', -24, 14, 40, 0.9, -1.4], ['crag', 26, -16, 200, 0.8, -1.4], ['crag2', -16, -22, 60, 0.8, -2], ['crag3', 22, 18, 250, 0.7, -0.8], ['truck', 3, 3, 100], ['wreck1', -8, -4, 60], ['generator', 9, 6, 0], ['hedgehog', 0, 18, 20], ...stack(-13, 1, 10), ...stack(10, -6, 80), ['barrel', 2, -9, 0], ['barrel', 2.7, -9.4, 0], ['pallet', -3, 9, 10], ['workbench', 14, 3, 90], ['sandbagpile', -2, 24, 0]]),
      // the army camp
      ...at(-108, 42, [...[-16, -3, 10].map(x => ['tent', x, -16, 0]), ['tent', -18, 10, 90], ['huey', 10, 10, 205], ['watchtower', -26, -22, 45], ['watchtower', 24, 22, 45], ...row('hesco', -8, 27, 1.55, 0, 12, 0), ...row('hesco', 25, -14, 0, 1.55, 9, 90), ['truck', -4, 4, 100], ['truck', -4, 9, 96], ['pickup', 18, -4, 30], ['container', -8, 19, 0], ['container', 2, 20, 10], ['rifleboxes', -12, -6, 0], ['ammobox', 6, -6, 30], ['generator', 16, -20, 0], ['jersey', 28, 6, 0], ['jersey', 28.4, 9, 10], ...stack(-24, -6, 20), ...inside(0, -28, 180, NEST), ...inside(18, 14, 90, NEST), ['barrel', -12, 2, 0], ['barrel', -11.3, 2.4, 0], ['dtable', -10, 4, 0], ['radio', -9.9, 4, 170, 0.8, 0.78]]),
      // the fishing huts
      ...at(34, 134, [['shack', -8, -6, 90], ['shack', 6, -8, 180], ['house', -2, 8, 0], ...inside(-2, 8, 0, HOUSE), ['rowboat', 12, 8, 30], ['rowboat', 14, 2, 80], ['fence', -12, 4, 90], ['barrel', 1, -4, 0], ...stack(8, -1, 40), ['pallet', -8, 1, 0], ['wreck1', -14, -12, 40]]),
      // the hill
      ...at(4, -36, [['guardtower', 0, 0, 0], ['crag', -13, 6, 40, 0.7, -1.4], ['crag', 12, -9, 200, 0.7, -1.4], ['crag3', 9, 9, 80, 0.6, -0.8], ['generator', 4, 3, 0], ...inside(-2, -9, 180, NEST), ['milbox', 3, -4, 20]]),
      // cover in the open country
      ['crag', -52, -30, 20, 0.9, -1.6], ['crag', 60, -20, 110, 0.8, -1.5], ['crag2', -20, -104, 0, 1, -2.5], ['crag', 118, -34, 260, 0.7, -1.4], ['crag', -60, 100, 60, 0.9, -1.6], ['crag2', 78, 92, 90, 0.9, -2.2], ['crag3', 46, -120, 10, 0.7, -0.8], ['crag', -124, -36, 330, 0.8, -1.5], ['crag3', -20, 116, 160, 0.7, -0.9], ['wreck1', 62, 20, 60], ['wreck1', -60, 30, 130], ['wreck1', 40, -40, 20], ['pickup', -36, -60, 60], ['shack', 74, 60, 200], ['shack', -86, -20, 40], ['shack', 30, -140, 0], ...stack(76, 66, 20), ...stack(-82, -16, 40),
    ],
    crates: [[-20, 26], [22, 58], [8, 40], [-20, 80], [118, 34], [130, 14], [106, 20], [70, -78], [96, -90], [88, -62], [-72, -82], [-52, -96], [-112, 30], [-96, 54], [-124, 48], [30, 128], [40, 140], [2, -40], [70, 58], [-90, -24], [34, -136], [-62, 96]], // boxes with armor, first aid and grenades
  };
};
