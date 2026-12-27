// Weapon data. Positions are [forward from the butt, height, side] in centimetres.
// s iron sight height, g grip, m muzzle, r optic rail, u under-rail, l laser spot, f support hand, c charging handle, lens [d, y, radius], dot [d, y]
export const CAL = {
  '.22':    { v: 330, k: .0022, dmg: 12, pen: .1,  noise: 65,  quiet: 6,  kick: .2,  pitch: 1.6 },
  '9mm':    { v: 370, k: .0016, dmg: 34, pen: .25, noise: 90,  quiet: 14, kick: .55, pitch: 1.25 },
  '.45':    { v: 260, k: .0013, dmg: 42, pen: .22, noise: 90,  quiet: 11, kick: .75, pitch: 1.05 },
  '.44':    { v: 450, k: .0015, dmg: 62, pen: .4,  noise: 120, quiet: 35, kick: 1.7, pitch: .85 },
  '4.6':    { v: 690, k: .0016, dmg: 32, pen: .75, noise: 95,  quiet: 22, kick: .4,  pitch: 1.35 },
  '5.7':    { v: 715, k: .0015, dmg: 32, pen: .75, noise: 95,  quiet: 22, kick: .4,  pitch: 1.35 },
  '5.56':   { v: 900, k: .0011, dmg: 50, pen: .85, noise: 150, quiet: 38, kick: .7,  pitch: 1.1 },
  '5.45':   { v: 880, k: .0010, dmg: 48, pen: .85, noise: 150, quiet: 38, kick: .65, pitch: 1.1 },
  '7.62x39':{ v: 715, k: .0012, dmg: 60, pen: .8,  noise: 150, quiet: 40, kick: 1,   pitch: .95 },
  '7.62':   { v: 820, k: .0008, dmg: 82, pen: .95, noise: 170, quiet: 48, kick: 1.4, pitch: .85 },
  '.338':   { v: 900, k: .0005, dmg: 130, pen: 1,  noise: 200, quiet: 60, kick: 2.3, pitch: .72 },
  '.50':    { v: 860, k: .0004, dmg: 220, pen: 1,  noise: 260, quiet: 95, kick: 3.2, pitch: .55 },
  '12ga':   { v: 400, k: .004,  dmg: 24, pen: .2,  noise: 150, quiet: 60, kick: 2.4, pitch: .7, pellets: 9 },
  '40mm':   { v: 76, k: .0003, dmg: 300, pen: 1, noise: 120, quiet: 60, kick: 1.6, pitch: .6, boom: 'he40' },
  '30mm': { v: 805, k: .0007, dmg: 500, pen: 1, noise: 300, quiet: 300, kick: 5, pitch: .45, boom: 'he30' }, // attack helicopter shells
  '2.75in': { v: 380, k: .0001, dmg: 1200, pen: 1, noise: 260, quiet: 260, kick: 4, pitch: .5, boom: 'pod' }, // helicopter rockets
  '120mm':  { v: 1410, k: .00006, dmg: 3000, pen: 1, noise: 500, quiet: 500, kick: 9, pitch: .4, boom: 't120' },
  '125mm':  { v: 905, k: .00006, dmg: 3000, pen: 1, noise: 500, quiet: 500, kick: 9, pitch: .4, boom: 't125' },
  'PG-7':   { v: 180, k: .0002, dmg: 900, pen: 1, noise: 260, quiet: 260, kick: 4, pitch: .5, boom: 'pg7' },
};
// Real cartridge facts: g bullet grams, pw powder grams, rd whole cartridge grams, th how much armor it takes to stop it
const FACTS = {
  '.22': [2.6, .1, 3.4, 1], '9mm': [8, .4, 12, 2], '.45': [14.9, .4, 21, 1.8], '.44': [15.6, 1.5, 24, 3], '4.6': [2.6, .45, 6.5, 3.6], '5.7': [2, .4, 6, 3.6],
  '5.56': [4, 1.7, 12.3, 4.8], '5.45': [3.4, 1.45, 10.8, 4.7], '7.62x39': [7.9, 1.6, 16.5, 4.6], '7.62': [9.5, 3, 25, 5.2], '.338': [16.2, 6.2, 43, 7.2], '.50': [42, 15, 117, 9.5], '12ga': [3.5, 2, 48, 1.6], '40mm': [230, 1, 230, 1], 'PG-7': [2200, 5, 2200, 1], '2.75in': [6200, 5, 6200, 1], '30mm': [237, 40, 350, 1], '120mm': [11400, 8000, 24000, 1], '125mm': [19000, 6000, 33000, 1],
};
const WIDE = { '.22': .56, '9mm': .9, '.45': 1.14, '.44': 1.09, '4.6': .46, '5.7': .57, '5.56': .557, '5.45': .545, '7.62x39': .79, '7.62': .78, '.338': .86, '.50': 1.29, '12ga': .84 }; // bullet width in centimetres
for (const k in FACTS) { CAL[k].cm = WIDE[k] ?? 4; const [g, pw, rd, th] = FACTS[k]; Object.assign(CAL[k], { g, pw, rd, th, exp: 1, hole: 1, crack: CAL[k].v > 343, small: k === '.22' }); }

// Bullet types. exp = how hard it hits a body, hole = how much it bleeds
export const AMMO = {
  fmj: { name: 'FMJ', text: 'Standard' },
  hp: { name: 'Hollow point', text: 'Big wounds, bad on armor', on: c => ({ th: c.th * .6, exp: 1.45, hole: 1.7 }) },
  ap: { name: 'Armor piercing', text: 'Small wounds', on: c => ({ th: c.th * 1.1 + .9, exp: .8, hole: .7, v: c.v * 1.02 }) },
  sub: { name: 'Subsonic', text: 'Very quiet, slow, drops fast', on: c => ({ v: Math.min(c.v, 315), g: c.g * (c.v > 600 ? 1.4 : 1.1), k: c.k * .75, th: c.v > 600 ? 2.4 : c.th * .9, pw: c.pw * .4, quiet: c.quiet * .4, noise: c.noise * .7, crack: false }) },
  tracer: { name: 'Tracer', text: 'See every shot fly', on: () => ({ tracer: 3 }) },
  he: { name: 'High explosive', text: 'Blows up where it hits' },
  buck: { name: 'Buckshot', text: '9 pellets' },
  bird: { name: 'Birdshot', text: 'Wide cloud, for clays', on: () => ({ pellets: 28, g: 1, v: 400, k: .02, th: .25, pw: 1.6, spread: .018, wide: .07, dmg: 5, exp: .7, hole: .6, fine: true }) },
  slug: { name: 'Slug', text: 'One heavy bullet', on: () => ({ pellets: undefined, g: 28, v: 475, k: .0022, th: 2.95, cm: 1.85, dmg: 110, pen: .5 }) },
};
const TYPES = { '40mm': 'he', 'PG-7': 'he', '.22': 'fmj hp sub', '9mm': 'fmj hp ap sub', '.45': 'fmj hp ap', '.44': 'fmj hp', '4.6': 'fmj hp ap', '5.7': 'fmj hp ap', '5.56': 'fmj hp ap tracer', '5.45': 'fmj hp ap tracer', '7.62x39': 'fmj hp ap tracer sub', '7.62': 'fmj hp ap tracer sub', '.338': 'fmj ap sub', '.50': 'fmj ap tracer', '12ga': 'buck bird slug' };
export const ammoFor = cal => TYPES[cal].split(' ');
for (const c in TYPES) for (const t of ammoFor(c)) CAL[`${c}/${t}`] = { ...CAL[c], ...AMMO[t].on?.(CAL[c]) };

const G = (name, cat, cal, rpm, cap, modes, o) => ({ name, cat, cal, rpm, cap, modes, ...o });
const SA = ['safe', 'semi', 'auto'], S1 = ['safe', 'semi'], B3 = ['safe', 'semi', 'burst'];
export const GUNS = {
  hk416: G('HK416', 'rifle', '5.56', 850, 30, SA, { s:27.1, g:[31,11.5], m:[94,19.7], r:[38,23.4], u:[60,16], l:[66,23.4], f:[60,17], c:[29.2,21.8] }),
  ar15:  G('AR-15', 'rifle', '5.56', 800, 30, SA, { s:28.8, g:[28.5,12.5], m:[84,23], r:[37,27], u:[60,20.3], l:[66,26.4], f:[60,21], c:[27,26.5], lens:[28.6,31.2,1.15], zoom:[4,4], builtin:'ACOG 4x' }),
  m4a1:  G('M4A1', 'rifle', '5.56', 850, 30, SA, { s:27.2, g:[23,10.5], m:[84,20], r:[30,23], u:[53,17], l:[56,23], f:[53,18], c:[21,22.5] }),
  m16:   G('M16', 'rifle', '5.56', 800, 20, B3, { s:24.2, g:[36,7.5], m:[100,16.8], r:[44,24.4], u:[66,14], l:[74,21], f:[66,15], c:[34.7,19.5] }),
  scarl: G('SCAR-L', 'rifle', '5.56', 600, 30, SA, { s:29.3, g:[26,10.5], m:[89,20], r:[40,24.3], u:[54,16.6], l:[60,24.3], f:[54,17.5], c:[51,22.9,-2.4] }),
  scarh: G('SCAR-H', 'rifle', '7.62', 600, 20, SA, { s:26, g:[9.5,8.5], m:[75,16.8], r:[25,21.3], u:[41,14.8], l:[43,21.3], f:[41,15.5], c:[33.8,20.2,-4] }),
  akm:   G('AKM', 'rifle', '7.62x39', 600, 30, SA, { s:27.8, g:[28,14.5], m:[88,22.3], r:[36,26.2], f:[57,21.5], c:[41,23.6,3], open:1 }),
  ak74m: G('AK-74M', 'rifle', '5.45', 650, 30, SA, { s:26, g:[28,12.5], m:[94,20.7], r:[36,24.6], f:[58,19.5], c:[40.5,22.5,3.6], open:1 }),
  aug:   G('Steyr AUG', 'rifle', '5.56', 700, 30, SA, { s:28.4, g:[37.5,12.5], m:[79,20.6], r:[49,24.9], f:[62.5,12], c:[58,22.2,4.6], dot:[49,26.9], builtin:'Red dot' }),
  mp5:   G('MP5', 'smg', '9mm', 800, 30, SA, { s:30.4, g:[33.5,12], m:[68,22.5], r:[44,27.9], f:[60,20], c:[58,25.5,-2], dot:[39.4,30.4], builtin:'Holographic' }),
  mp5sd: G('MP5SD', 'smg', '9mm', 750, 30, SA, { s:27.4, g:[30,12], m:[78,20.7], r:[37,25.4], f:[56,19], brass:[41.0,21.7], c:[56,23.7,-2.4], dot:[38.5,28], builtin:'Red dot', quiet:1 }),
  mp7:   G('MP7', 'smg', '4.6', 950, 40, SA, { s:30, g:[38.5,17], m:[62,22], r:[38,27], f:[53.5,16], c:[24,25.8], dot:[43,30.6], builtin:'Red dot' }),
  mpx:   G('SIG MPX', 'smg', '9mm', 850, 30, SA, { s:29, g:[24.5,11], m:[66,20.8], r:[38,25], u:[50,17.2], l:[55,25], f:[50,17.5], c:[21.6,24.1] }),
  p90:   G('FN P90', 'smg', '5.7', 900, 50, SA, { s:19.8, g:[28.5,6.5], m:[62,8.7], r:[37,16.3], f:[44,3], c:[39.2,8.6,-1.8], dot:[35.5,20.1], builtin:'Red dot', quiet:1 }),
  vector:G('KRISS Vector', 'smg', '.45', 1200, 25, SA, { s:31.9, g:[25,18.5], m:[62,22], r:[36,27.4], u:[51,20], l:[47,27.4], f:[48,20], c:[46,23.8,-2.6] }),
  uzi:   G('Uzi', 'smg', '9mm', 600, 32, SA, { s:29, g:[22.8,12.5], m:[62,22.6], r:[30,27.2], f:[44,20], c:[37.4,28.3] }),
  awm:   G('AWM', 'sniper', '.338', 50, 5, S1, { s:21.5, g:[29.5,9], m:[123,17.3], r:[45,20], f:[62,13.5], c:[36.5,17.6,5.5], lens:[27.2,23.6,1.8], zoom:[5,25], builtin:'5-25x scope', bolt:1 }),
  m24:   G('M24', 'sniper', '7.62', 50, 5, S1, { s:18.5, g:[31,9.5], m:[132,15.8], r:[48,17], f:[66,12.5], c:[37.7,12.4,3.6], lens:[31.9,20.2,1.9], zoom:[4,16], builtin:'4-16x scope', bolt:1, quiet:1 }),
  m82:   G('Barrett M82', 'sniper', '.50', 100, 10, S1, { s:22.5, g:[33,8.5], m:[144,16.2], r:[48,20.5], f:[76,13.5], c:[60,18.5,4.4], lens:[31.5,24,1.9], zoom:[5,25], builtin:'5-25x scope' }),
  svd:   G('SVD Dragunov', 'sniper', '7.62', 200, 10, S1, { s:20.4, g:[26,8.5], m:[138,14.4], r:[42,18], f:[70,13], c:[44,14.7,2.6], quiet:1, open:1 }),
  mk14:  G('Mk 14 EBR', 'sniper', '7.62', 300, 20, S1, { s:18.9, g:[23,7.5], m:[98,16.3], r:[46,18.2], u:[60,11], l:[68,18.3], f:[60,12], c:[41.5,16.2,4.2] }),
  r870:  G('Remington 870', 'shotgun', '12ga', 80, 7, S1, { s:17.6, g:[29,10.5], m:[102,16], r:[44,17], f:[74,12.5], c:[74,12.5], pump:1 }),
  benelli: G('Benelli M4', 'shotgun', '12ga', 260, 7, S1, { s:18.6, g:[29.5,8.5], m:[101,15.7], r:[43,18.3], l:[46.5,18.2], f:[65,13], c:[51.2,15.4,2.4], gate:[47,11], tubed:1 }),
  spas12: G('SPAS-12', 'shotgun', '12ga', 220, 8, S1, { s:19.7, g:[27.7,8.5], m:[104.1,16.3], r:[42,18.1], f:[72,12.9], c:[48.1,15.5,2.3], gate:[47,11.6], tubed:1 }),
  m590:  G('Mossberg 590', 'shotgun', '12ga', 80, 8, S1, { s:20, g:[26,11], m:[98,18.3], r:[40,20.1], l:[62,19.5], f:[71,15.7], c:[71,15.7], dot:[38.5,22.7], builtin:'Red dot', gate:[43.5,14], pump:1 }),
  saiga12: G('Saiga-12', 'shotgun', '12ga', 300, 10, S1, { s:37.4, g:[34.8,24], m:[87,30], r:[64,35.8], u:[77,25.3], l:[72,35.7], f:[72,28], c:[56.6,31.2,3.6], dot:[69.2,39.2,1.6], builtin:'Red dot', full:20, open:1 }),
  m249:  G('M249 SAW', 'lmg', '5.56', 800, 200, ['safe', 'auto'], { s:30.5, g:[31,9], m:[104,21.6], r:[43,27.1], f:[69,14.5], c:[41,20.2,3], lens:[24.4,32.3,1.5], zoom:[3.4,3.4], builtin:'ELCAN 3.4x', belt:1 }),
  mgl:   G('Milkor MGL', 'launcher', '40mm', 160, 5, S1, { s:19.6, g:[2,4], m:[54.6,11], r:[20,16.4], f:[39,4], c:[20,7], dot:[21,19.4,1.1], builtin:'Red dot', drum:1, open:1, still:1 }),
  rpg:   G('RPG-7', 'launcher', 'PG-7', 30, 0, ['semi'], { s:21.6, g:[80.5,6], m:[95,14.3], r:[67,20], f:[56,11.2], c:[60,14], drum:1, open:1, still:1 }),
  m1911: G('Colt M1911', 'pistol', '.45', 450, 7, S1, { g:[4.4,7.6], m:[22,12.4], r:[4.2,13.5], l:[15.5,9.6], s:14, c:[3.6,12.4] }),
  glock: G('Glock 17', 'pistol', '9mm', 500, 17, ['semi'], { g:[4.6,10.4], m:[19.9,15], r:[4.4,16.7], l:[15.5,13], s:17.2, c:[3.5,15.7], full:33, flush:5.2 }), // the model came with the long 33 round magazine
  m9:    G('Beretta M9', 'pistol', '9mm', 500, 15, S1, { g:[3.8,7], m:[21.8,12.7], r:[5,13.6], l:[16,9.8], s:14, c:[4,12.6] }),
  usp:   G('H&K USP Compact', 'pistol', '9mm', 500, 13, S1, { g:[4.6,7.4], m:[19.4,12.7], r:[4.5,14.4], l:[15.5,10], s:14.7, c:[3,12.8] }),
  mk23:  G('H&K Mk 23', 'pistol', '.45', 450, 12, S1, { g:[4.4,7.2], m:[24.6,12.4], r:[4.5,13.8], s:14.2, c:[3,12.5], dbal:1 }),
  cz75:  G('CZ 75 Czechmate', 'pistol', '9mm', 550, 20, S1, { g:[4.4,7.5], m:[26,12.7], r:[5,14.4], l:[17,10.3], s:14.6, c:[4,12.8] }),
  fn502: G('FN 502 .22', 'pistol', '.22', 600, 15, S1, { g:[4,7.6], m:[19.2,12.9], r:[2.8,14.1], l:[14.8,10.7], s:15, c:[2.5,12.8] }),
  deagle:G('Desert Eagle', 'pistol', '.44', 350, 8, S1, { g:[5.6,7.3], m:[27,13], r:[7,14.6], l:[19,9.9], s:15.2, c:[5,12.8] }),
};
// Fire switch: where it turns [forward, height], what it does and how far it turns in each mode (degrees; 'push' slides through the gun)
for (const [k, sel] of Object.entries({
  hk416: [34.7, 15.8, 90, 180], ar15: [32.4, 18.9, 90, 180], m4a1: [25, 16.4, 90, 180], m16: [39.5, 12.8, 90, 180], mpx: [27.5, 16.9, 90, 180], scarl: [29.8, 16.4, 45, 90], scarh: [14.6, 14.6, 45, 90],
  akm: [30.4, 21.4, -25, -12], ak74m: [30, 20.2, -25, -12], mp5: [38.3, 18.6, 30, 60], mp5sd: [33.5, 17.4, 30, 60], mp7: [40.8, 20.4, 40, 80], p90: [31.4, 4.3, 45, 90, 'flat'], vector: [27.5, 26, 40, 80], uzi: [24.2, 20.3, 0.5, 1, 'push'],
  aug: [40, 17.3, 0.5, 1, 'push'], awm: [32.6, 18.4, 50, 50], m24: [34.6, 14.4, 40, 40], m82: [36.4, 12.7, 90, 90], svd: [34.1, 12.3, -15, -15], mk14: [28.7, 13.9, 50, 50], r870: [35.6, 11.4, 1, 1, 'push'], benelli: [33.6, 11.6, 1, 1, 'push'], spas12: [31.8, 12.4, 1, 1, 'push'], m590: [29, 18.4, 1, 1, 'push'], saiga12: [36.3, 28.2, -14, -14], m249: [34.4, 13.4, 1, 1, 'push'],
  m1911: [3, 10.3, -18, -18], usp: [1.8, 11.1, -20, -20], mk23: [1.6, 10.2, -20, -20], cz75: [6, 11.2, 15, 15], fn502: [3.7, 11.3, 20, 20], m9: [3.8, 12.3, 30, 30], deagle: [5.4, 13.2, 30, 30],
})) GUNS[k].sel = sel;
// Openings painted shut on the model: a steel bolt is drawn there so you see it move [from, to, bottom, top]
for (const [k, port] of Object.entries({ m4a1: [30.2, 40, 19.3, 21.9], scarl: [34.4, 43.2, 18.8, 20.4], scarh: [18.6, 28, 16.2, 18], mp5: [47, 53, 22, 23.6] })) GUNS[k].port = port;
for (const k of ['saiga12', 'akm', 'ak74m', 'svd', 'mk14', 'm82', 'scarl', 'scarh']) GUNS[k].rides = true; // the handle flies back and forth with every shot
// Folding legs: where they hang from and how long they are
for (const [k, legs] of Object.entries({ awm: [80, 14.5, 14.5], m24: [88, 11, 23], m82: [94, 12.5, 24], svd: [84, 11.5, 24], mk14: [71, 11.5, 22], m249: [86, 12.5, 24] })) GUNS[k].legs = legs;
// Whole cartridges, length and width in cm
export const ROUND = { '.22': [2.5, .57], '9mm': [2.95, .98], '.45': [3.2, 1.2], '.44': [4.1, 1.3], '4.6': [3.85, .8], '5.7': [4.05, .79], '5.56': [5.74, .96], '5.45': [5.7, 1], '7.62x39': [5.6, 1.13], '7.62': [7.1, 1.19], '40mm': [9.9, 4], 'PG-7': [60, 8], '.338': [9.35, 1.49], '.50': [13.8, 2.04], '12ga': [7, 2.05] };
// Real weights in kilograms with no magazine. brake = share of the kick left by a muzzle brake
for (const [k, kg, brake = 1] of [['mgl', 5.3, .75], ['rpg', 6.3, .012], ['hk416', 3.5], ['ar15', 3.2], ['m4a1', 3.1], ['m16', 3.4], ['scarl', 3.5], ['scarh', 3.9, .85], ['akm', 3.3], ['ak74m', 3.4, .6], ['aug', 3.6], ['mp5', 2.9], ['mp5sd', 3.1], ['mp7', 1.9], ['mpx', 2.7], ['p90', 2.6], ['vector', 2.7, .7], ['uzi', 3.5], ['awm', 6.9, .7], ['m24', 5.5], ['m82', 14, .45], ['svd', 4.3, .85], ['mk14', 5.1, .85], ['r870', 3.2], ['benelli', 3.8, .85], ['spas12', 4.4, .9], ['m590', 3.4], ['saiga12', 3.6, .85], ['m249', 7.5], ['m1911', 1.1], ['glock', .63], ['m9', .95], ['usp', .67], ['mk23', 1.2], ['cz75', 1.3, .7], ['deagle', 2], ['fn502', .68]]) Object.assign(GUNS[k], { kg, brake });

// Magazines you can pick, by rounds. A 'd' means a drum
const M = (list, ...ids) => { for (const i of ids) GUNS[i].mags = list.split(' ').map(x => ({ cap: parseInt(x), drum: x.endsWith('d') })); };
M('10 20 30 40 60d 100d', 'hk416', 'ar15', 'm4a1', 'm16', 'scarl'); M('10 30 42', 'aug'); M('10 20 25 50d', 'scarh', 'mk14'); M('10 30 40 75d', 'akm'); M('10 30 45 95d', 'ak74m');
M('15 30 40 50d', 'mp5', 'mp5sd', 'mpx'); M('20 40', 'mp7'); M('30 50', 'p90'); M('13 25 30 40', 'vector'); M('20 25 32 40', 'uzi'); M('5 10', 'awm'); M('5', 'm24'); M('5 10', 'm82'); M('10 20', 'svd'); M('7', 'r870', 'benelli'); M('8', 'spas12', 'm590'); M('5 10 20', 'saiga12'); M('100 200', 'm249'); M('5', 'mgl'); M('0', 'rpg');
M('7 8 10 15', 'm1911'); M('10 17 24 33 50d', 'glock'); M('10 15 20 30', 'm9'); M('10 13', 'usp'); M('10 12', 'mk23'); M('10 20 26', 'cz75'); M('8 10', 'deagle'); M('10 15 20', 'fn502');
export const magKg = (g, cap) => CAL[g.cal].rd * cap * (g.pump || g.tubed || g.bolt ? 1.05 : 1.35) / 1000;
export const gunKg = kit => { if (!kit) return 0; const g = GUNS[kit.id]; return g.kg + (kit.optic && kit.optic !== 'irons' ? 0.35 : 0) + (kit.supp ? g.cat === 'pistol' ? 0.25 : 0.45 : 0) + (kit.grip ? 0.1 : 0) + (kit.laser ? 0.2 : 0) + magKg(g, kit.mag ?? g.cap); };

export const OPTICS = {
  irons:  { name: 'Iron sights' },
  dot:    { name: 'Micro red dot', dot: [4.2, 2.5, 1.0] },
  eotech: { name: 'EOTech holographic', dot: [3.6, 4.9, 1.55], ring: 1, big: 1 },
  acog:   { name: 'ACOG 4x', lens: [-.05, 4.1, 1.25], zoom: [4, 4], big: 1 },
  vudu:   { name: 'Vudu 1-6x', lens: [-.05, 4.2, 1.85], zoom: [1, 6], big: 1 },
  thermal: { name: 'Thermal 2-12x', lens: [-.05, 4.43, 1.58], zoom: [2, 12], big: 1, heat: true },
};
export const CATS = { primary: ['rifle', 'smg', 'shotgun', 'lmg', 'sniper', 'launcher'], back: ['sniper', 'rifle', 'smg', 'shotgun', 'lmg', 'launcher'], side: ['pistol'] };
export const DEFAULT = { // Delta Force style carry
  primary: { id: 'hk416', optic: 'eotech', supp: true, grip: true, laser: true },
  back: { id: 'm24', optic: 'builtin' },
  side: { id: 'm1911', optic: 'irons', laser: true },
};
// What you wear. stop = the toughest bullet it can stop (see th above)
export const GEAR = {
  clothes: { tshirt: { name: 'Light shirt, shorts', kg: 0.5 }, uniform: { name: 'Combat uniform', kg: 1.9 } },
  shoes: { tennis: { name: 'Tennis shoes', kg: 0.7, quick: 1, loud: 0.75 }, boots: { name: 'Combat boots', kg: 1.8, quick: 0.96, loud: 1 } },
  helmet: { none: { name: 'None', kg: 0 }, light: { name: 'Combat helmet', kg: 1.4, stop: 3.05, text: 'Stops pistols' }, heavy: { name: 'Rifle helmet', kg: 2.1, stop: 5, text: 'Stops AK and AR. Face is open' } },
  nvg: { none: { name: 'None', kg: 0 }, duo: { name: 'Two tubes, green', kg: 0.6, text: 'Sees 40° wide' }, quad: { name: 'Four tubes, white', kg: 0.8, text: 'Sees 97° wide' }, thermal: { name: 'Thermal goggles', kg: 0.7, text: 'Shows heat, 97° wide' } },
  viewer: { none: { name: 'None', kg: 0 }, thermal: { name: 'Thermal viewer', kg: 0.6, text: 'On your belt, 3-12x' } },
  vest: { none: { name: 'None', kg: 0 }, soft: { name: 'Soft vest', kg: 2.6, soft: 3.05, text: 'Stops pistols' }, iii: { name: 'Plates level 3', kg: 8, plate: 5.5, text: 'Stops most rifles' }, iv: { name: 'Plates level 4', kg: 10.5, plate: 6.9, text: 'Stops AP rifles' }, full: { name: 'Full armor', kg: 17.5, plate: 6.9, soft: 3.05, all: true, text: 'Also neck, arms, hips' } },
  cloak: { none: { name: 'None', kg: 0 }, ghillie: { name: 'Ghillie suit', kg: 2.7, text: 'Hides you when you lie still' } },
  gloves: { none: { name: 'Bare hands', kg: 0 }, gloves: { name: 'Combat gloves', kg: 0.15 } },
  med: { none: { name: 'None', kg: 0, n: 0 }, basic: { name: 'First aid pouch', kg: 1, n: 1 }, medic: { name: 'Medic bag', kg: 3.5, n: 3 } },
};
export const WEAR = { clothes: 'uniform', shoes: 'boots', helmet: 'light', nvg: 'quad', viewer: 'thermal', vest: 'iv', med: 'basic', cloak: 'none', gloves: 'gloves', mags: { primary: 6, back: 2, side: 3 }, bombs: { bomb1: 2, bomb2: 2, bomb1Kind: 'flash', bomb2Kind: 'frag' } };
export const LIGHT = { clothes: 'tshirt', shoes: 'tennis', helmet: 'none', nvg: 'none', viewer: 'none', vest: 'none', med: 'none', cloak: 'none', gloves: 'none', mags: { primary: 0, back: 0, side: 3 }, bombs: { bomb1: 0, bomb2: 0, bomb1Kind: 'none', bomb2Kind: 'none' } };
export const wearKg = w => Object.keys(GEAR).reduce((s, k) => s + (GEAR[k][w[k]]?.kg ?? 0), 0);
export const pace = kg => Math.max(0.18, 1 - 0.0104 * kg); // measured: 21.6 kg of fighting gear made male soldiers' sprints take 29% longer. how fast you are with this much weight, 1 = empty handed

// Things you throw or place. fuse in seconds, from the moment you let go
export const BOMBS = {
  none: { name: 'Empty' },
  frag: { name: 'Frag grenade', file: 'frag', fuse: 4.5, kg: 0.4, text: 'Trigger pulls the pin, let go to throw' },
  flash: { name: 'Flashbang', file: 'flash', fuse: 1.7, kg: 0.24, text: 'Trigger pulls the pin, let go to throw' },
  smoke: { name: 'Smoke grenade', file: 'smoke', fuse: 1.5, kg: 0.54, text: 'Trigger pulls the pin, let go to throw' },
  c4: { name: 'Breaching charge', file: 'c4', kg: 0.57, text: 'Let go to stick it, then take the clicker from the same spot' },
  clicker: { name: 'Clicker', file: 'clicker', text: 'Trigger sets off every charge' },
};
export const MAPS = {
  fast:     { name: 'Fast Match', text: 'One press: a random map, a few minutes, bots on both sides', map: 'bowl' },
  range:    { name: 'Training Range', text: 'Targets out to one mile, turrets, cars, tanks, helicopters, planes' },
  aim:      { name: 'Aim Trainer', text: 'Seven drills and a coach who tells you what to fix', map: 'range' },
  compound: { name: 'Desert Compound', text: 'Take out the warlord, then reach the truck' },
  city:     { name: 'Industrial District', text: 'A gang with pistols and shotguns. Clear them all' },
  breach:   { name: 'Breach', text: 'Kick or blow the doors, free 2 hostages, clear all rooms' },
  house:    { name: 'Shoot House', text: 'Against the clock. 12 armed targets, spare the hostages', map: 'breach' },
  ship:     { name: 'Hijacked Ship', text: 'Pirates hold a cargo ship. Free the crew, clear it' },
  beach:    { name: 'Beach Landing', text: 'Blow up 3 ammo stockpiles, then get back to the boat' },
  estate:   { name: 'The Estate', text: 'Take out the mob boss, then reach your car' },
  valley:   { name: 'Overwatch', text: 'A 550 m shot at an arms dealer. Bring a sniper rifle' },
  duel:     { name: 'Sniper Duel', text: 'One enemy sniper is hunting you. Watch for the glint', map: 'valley' },
  ghost:    { name: 'Ghost Town', text: 'An empty city, 2 square miles. 14 hunters, snipers on the roofs' },
  woods:    { name: 'The Big Woods', text: '12 hunters in 2 square miles of forest. Half are snipers' },
  night:    { name: 'Night Raid', text: 'Trained soldiers in full armor. Steal the laptop upstairs, get out', map: 'compound', spawn: [100, 18, 90], night: true },
  hold:     { name: 'Hold Out', text: 'Defend the gate. Every wave is bigger than the last', map: 'compound', spawn: [0, 35.4, 180] },
  tanks:    { name: 'Tank Battle', text: 'Your Abrams against enemy tanks hunting you in 2 square miles of desert', map: 'desert', alone: true },
  drive:    { name: 'Test Drive', text: 'Jeeps, a motorcycle, a tank and a .50 cal. 2 square miles to drive', map: 'desert', alone: true },
  dogfight: { name: 'Dogfight', text: 'You in a P-40 fighter against enemy fighters over the forest', map: 'woods', alone: true },
  gunship:  { name: 'Gunship', text: 'An Apache: its huge gun shoots where you look. Against the tanks holding Ghost Town', map: 'ghost', alone: true },
  field:    { name: 'Airfield', text: 'Every vehicle: jeeps, bikes, tank, turrets, helicopters, planes. Nobody shoots back', alone: true },
  metro:    { name: 'Subway Escort', text: 'Find the witness on the train and walk them out alive' },
  airport:  { name: 'Hijacked Airliner', text: 'Storm the plane. The passengers are still in their seats' },
  bomb:     { name: 'Bomb Threat', text: 'Follow the beeping and pull 3 detonators in time', map: 'city' },
  royale:   { name: 'Battle Royale', text: '40 people on a big island. Be the last one alive', map: 'island' },
  versus:   { name: 'Versus', text: 'Team Deathmatch, 1v1, 2v2 and 3v3 against bots' },
  battle:   { name: 'Custom Battle', text: 'You pick the map, how many enemies and how good they are' },
};
// Custom Battle: what you can pick
export const FOES = { Gang: ['Pistols and shotguns, no armor', 'thug'], Militia: ['Old AKs, little armor', 'militia'], Soldiers: ['Rifles, plates, grenades', 'fsb'], Elite: ['The best aim, gear and nerves', 'swat'], Mixed: ['Some of everyone', 'thug', 'militia', 'fsb', 'swat'] };
export const BATTLE = { map: 'city', count: 15, foes: 'Gang', ...JSON.parse(globalThis.localStorage?.getItem('shooter-battle') ?? '{}') };
MAPS.battle.map = BATTLE.map;
// Versus: how many on each side, and how good the bots are (what they wear, and how wide they shoot)
export const MODES = { '1v1': ['1 v 1', 1], '2v2': ['2 v 2', 2], '3v3': ['3 v 3', 3], tdm: ['Team Deathmatch', 5] };
export const SKILL = { Easy: ['militia', 1.5], Normal: ['fsb', 1], Hard: ['swat', 0.65] };
export const VERSUS = { mode: '2v2', map: 'bowl', skill: 'Normal', rounds: 5, kills: 25, ...JSON.parse(globalThis.localStorage?.getItem('shooter-versus') ?? '{}') };
MAPS.versus.map = VERSUS.map;
export const ARENAS = ['bowl', 'city', 'metro', 'compound', 'breach', 'ship', 'beach', 'estate']; // where friends can fight each other
export const TOGETHER = { city: 'City', compound: 'Compound', estate: 'Estate', breach: 'Breach', ship: 'Ship', airport: 'Airliner', valley: 'Overwatch', beach: 'Beach', night: 'Night Raid', metro: 'Subway', bomb: 'Bomb', hold: 'Hold Out', battle: 'Custom' }; // missions you can play together with a friend
export const BATTLES = ['city', 'metro', 'compound', 'breach', 'ship', 'airport', 'beach', 'estate', 'valley', 'island'];
export const FIELDS = ['valley', 'woods', 'ghost']; // the huge maps, where two friends hunt each other with sniper rifles
MAPS.friends = { name: 'Friend match', text: 'You against a friend', map: 'bowl', hidden: true };

// ---------- How the game plays: everyone can set it up the way they like ----------
export const CHOICES = {
  level: ['Enemies', [[0, 'Easy'], [1, 'Normal'], [2, 'Hard'], [3, 'Insane']]],
  health: ['Health', [['points', 'Health points'], ['body', 'Real body']]],
  heal: ['Healing', [[true, 'By itself'], [false, 'Medical kit']]],
  endless: ['Magazines', [[true, 'Never run out'], [false, 'What you carry']]],
  recoil: ['Recoil', [[0.35, 'Low'], [0.65, 'Medium'], [1, 'Real']]],
  jams: ['Gun jams', [[0, 'Never'], [1, 'Real'], [2, 'Often']]],
  tired: ['Weight and breath', [[false, 'Off'], [true, 'Real']]],
  straight: ['Bullet drop and wind', [[true, 'Off'], [false, 'Real']]],
  marks: ['Hit marker', [[0, 'Off'], [1, 'On'], [2, 'With damage']]],
  pace: ['Running speed', [[1, 'Real'], [1.15, 'Faster'], [1.35, 'Very fast']]],
  look: ['Looks', [['real', 'Realistic'], ['cartoon', 'Cartoon'], ['blocky', 'Blocky']]],
};
export const STYLES = {
  arcade: { name: 'Arcade', text: 'Fast, light recoil, endless ammo', set: { health: 'points', heal: true, endless: true, recoil: 0.35, jams: 0, tired: false, straight: true, marks: 2, pace: 1.35 } },
  action: { name: 'Action', text: 'Health points, some recoil', set: { health: 'points', heal: true, endless: false, recoil: 0.65, jams: 0, tired: false, straight: true, marks: 1, pace: 1.15 } },
  tactical: { name: 'Tactical', text: 'Every hit is real, guns are easier', set: { health: 'body', heal: false, endless: false, recoil: 0.65, jams: 0, tired: false, straight: false, marks: 0, pace: 1 } },
  real: { name: 'Real life', text: 'Nothing is made easier', set: { health: 'body', heal: false, endless: false, recoil: 1, jams: 1, tired: true, straight: false, marks: 0, pace: 1 } },
};
export const LEVELS = { wide: [1.7, 1, 0.7, 0.5], slow: [1.6, 1, 0.75, 0.55], harm: [0.4, 0.65, 0.9, 1.2] }; // how far enemies miss, how long they need to react, and how much a hit takes from your health points
const store = globalThis.localStorage, fair = o => Object.fromEntries(Object.keys(CHOICES).filter(k => CHOICES[k][1].some(([v]) => v === o?.[k])).map(k => [k, o[k]])); // only settings that exist
const first = () => { const old = store && Object.keys(store).some(k => k.startsWith('shooter-')); let jams; try { jams = JSON.parse(store?.getItem('shooter-settings') ?? '{}').jams; } catch { } return { level: 1, look: 'real', ...STYLES[old ? 'real' : 'action'].set, ...(old && { jams: jams ?? 1 }) }; }; // who played before keeps the game as it was, new players start with what most people like
const mine = { ...first(), ...fair(JSON.parse(store?.getItem('shooter-rules') ?? 'null')) }; store?.setItem('shooter-rules', JSON.stringify(mine));
export const RULES = { ...mine }; let lent = false;
export const myRules = () => mine;
export function setRules(o) { Object.assign(mine, fair(o)); store?.setItem('shooter-rules', JSON.stringify(mine)); if (!lent) Object.assign(RULES, mine); }
export function useRules(o) { lent = !!o; Object.assign(RULES, mine, o && { ...fair(o), level: -1, look: mine.look }); } // a match with a friend is played by the rules of whoever challenged, the same for both
export const styleNow = () => Object.keys(STYLES).find(k => Object.entries(STYLES[k].set).every(([n, v]) => mine[n] === v));
