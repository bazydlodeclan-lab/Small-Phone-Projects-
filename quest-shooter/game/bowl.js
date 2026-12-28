// Sand Bowl: a small arena dug into the desert. Both halves are the same, turned around the middle, so neither side has an advantage
const LONG = 28, WIDE = 19, BANK = 10; // the flat floor is an oval, with a sand bank all around it
const smooth = t => t * t * (3 - 2 * t), clamp = t => Math.min(1, Math.max(0, t));
const up = (x, z) => { const r = Math.hypot(x, z); if (r < 1) return 0; const c = x / r, s = z / r, edge = 1 / Math.hypot(c / LONG, s / WIDE); return r - edge; }; // metres past the edge of the floor

const HALF = [ // one half, the other is made from it
  ['container', 18.5, -3.4, 90], ['container', 18.8, 8.6, 78], ['hesco', 20.2, 3.4, 90], ['woodbox', 17, 2.2, 12], ['woodbox', 17.1, 2.15, 30, 0.84, 0.99],
  ['shack', 7.5, 13.4, 180], ['jersey', 12.4, 3.4, 90], ['jersey', 12.5, 0.9, 84], ['barrel', 13.4, 5.2, 0], ['barrel', 14, 5.6, 40], ['barrel', 13.3, 6, 80],
  ['hesco', 9.6, -5.4, 0], ['hesco', 11.15, -5.4, 0], ['hesco', 11.15, -7, 0], ['woodbox', 5.4, -10.6, 20], ['woodbox', 6.5, -10.4, 100, 0.86], ['milbox', 5.5, -9.5, 24],
  ['sandbags', 6.2, 1.6, 0], ['sandbags', 5.9, 5.6, 20], ['sandbags', 2.8, -6.2, 90], ['container', 1.6, 9.4, 14], ['pallet', 14.6, -11.4, 30], ['woodbox', 14.6, -11.4, 32, 0.9, 0.14], ['generator', 13.6, -14.2, 70],
  ['trash', 9.8, 12.6, 40], ['hedgehog', 22.4, -11.4, 30], ['hedgehog', 20.6, 13.4, 80], ['sandbagpile', 15.2, 11.6, 60],
];
const ring = () => { // a wire fence on top of the bank, made of straight pieces 4.55 m long
  const at = t => { const c = Math.cos(t), s = Math.sin(t), r = 1 / Math.hypot(c / LONG, s / WIDE) + BANK; return [c * r, s * r]; }, N = 46, list = [], pts = []; let all = 0; const fine = Array.from({ length: 2001 }, (_, i) => at(i / 2000 * Math.PI * 2));
  const far = fine.map((p, i) => all += i ? Math.hypot(p[0] - fine[i - 1][0], p[1] - fine[i - 1][1]) : 0); for (let i = 0, k = 0; i <= N; i++) { while (k < 2000 && far[k] < all * i / N) k++; pts.push(fine[k]); }
  for (let i = 0; i < N; i++) { const [a, b] = pts[i], [c, d] = pts[i + 1]; list.push(['wirefence', (a + c) / 2, (b + d) / 2, Math.atan2(-(d - b), c - a) * 180 / Math.PI, [Math.hypot(c - a, d - b) / 4.55 * 1.01, 1, 1]]); }
  return list;
};

export const BOWL = (hills, noise) => ({
  height(x, z) { const d = up(x, z); return 3.6 * smooth(clamp(d / BANK)) + (noise(x * 0.3, z * 0.3) - 0.5) * 0.12 + smooth(clamp((d - BANK) / 60)) * ((hills(x * 0.02, z * 0.02) - 0.4) * 9) + smooth(clamp((d - 120) / 500)) * hills(x * 0.004, z * 0.004) * 150; },
  inner: 60, reach: [-900, 900, -900, 900], nav: 40, gravel: [0, 0, 0, 0], plants: 160, warm: 1, clean: [-34, 34, -25, 25], spawn: [25, -4, 90], ends: [[25, -4], [-25, 4]], stand: [0, 26.5, 0], // stand: from where you watch the rest of a round
  sun: [38, 205], light: 8, env: 0.32, back: 0.62, sky: { cover: 0.28, density: 0.3 }, fog: [0xc2ae8c, 0.0011], roads: [],
  props: [['wreck1', 0, 0, 38], ...HALF, ...HALF.map(([n, x, z, t = 0, ...rest]) => [n, -x, -z, t + 180, ...rest]), ...ring(), ...[[44, 20], [-46, -14], [-30, 38], [36, -34], [52, -6], [-55, 22]].map(([x, z], i) => ['palm', x, z, i * 67, 0.85 + (i % 4) * 0.12])],
  posts: [],
});
