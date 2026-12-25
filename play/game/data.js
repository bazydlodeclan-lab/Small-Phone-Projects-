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
};
// Real cartridge facts: g bullet grams, pw powder grams, rd whole cartridge grams, th how much armor it takes to stop it
const FACTS = {
  '.22': [2.6, .1, 3.4, 1], '9mm': [8, .4, 12, 2], '.45': [14.9, .4, 21, 1.8], '.44': [15.6, 1.5, 24, 3], '4.6': [2.6, .45, 6.5, 3.6], '5.7': [2, .4, 6, 3.6],
  '5.56': [4, 1.7, 12.3, 4.8], '5.45': [3.4, 1.45, 10.8, 4.7], '7.62x39': [7.9, 1.6, 16.5, 4.6], '7.62': [9.5, 3, 25, 5.2], '.338': [16.2, 6.2, 43, 7.2], '.50': [42, 15, 117, 9.5], '12ga': [3.5, 2, 48, 1.6],
};
for (const k in FACTS) { const [g, pw, rd, th] = FACTS[k]; Object.assign(CAL[k], { g, pw, rd, th, exp: 1, hole: 1, crack: CAL[k].v > 343, small: k === '.22' }); }

// Bullet types. exp = how hard it hits a body, hole = how much it bleeds
export const AMMO = {
  fmj: { name: 'FMJ', text: 'Standard' },
  hp: { name: 'Hollow point', text: 'Big wounds, bad on armor', on: c => ({ th: c.th * .6, exp: 1.45, hole: 1.7 }) },
  ap: { name: 'Armor piercing', text: 'Small wounds', on: c => ({ th: c.th * 1.1 + .9, exp: .8, hole: .7, v: c.v * 1.02 }) },
  sub: { name: 'Subsonic', text: 'Very quiet, slow, drops fast', on: c => ({ v: Math.min(c.v, 315), g: c.g * (c.v > 600 ? 1.4 : 1.1), k: c.k * .75, th: c.v > 600 ? 2.4 : c.th * .9, pw: c.pw * .4, quiet: c.quiet * .4, noise: c.noise * .7, crack: false }) },
  tracer: { name: 'Tracer', text: 'See every shot fly', on: () => ({ tracer: 3 }) },
  buck: { name: 'Buckshot', text: '9 pellets' },
  slug: { name: 'Slug', text: 'One heavy bullet', on: () => ({ pellets: undefined, g: 28, v: 475, k: .0022, th: 3.4, dmg: 110, pen: .5 }) },
};
const TYPES = { '.22': 'fmj hp sub', '9mm': 'fmj hp ap sub', '.45': 'fmj hp ap', '.44': 'fmj hp', '4.6': 'fmj hp ap', '5.7': 'fmj hp ap', '5.56': 'fmj hp ap tracer', '5.45': 'fmj hp ap tracer', '7.62x39': 'fmj hp ap tracer sub', '7.62': 'fmj hp ap tracer sub', '.338': 'fmj ap sub', '.50': 'fmj ap tracer', '12ga': 'buck slug' };
export const ammoFor = cal => TYPES[cal].split(' ');
for (const c in TYPES) for (const t of ammoFor(c)) CAL[`${c}/${t}`] = { ...CAL[c], ...AMMO[t].on?.(CAL[c]) };

const G = (name, cat, cal, rpm, cap, modes, o) => ({ name, cat, cal, rpm, cap, modes, ...o });
const SA = ['safe', 'semi', 'auto'], S1 = ['safe', 'semi'], B3 = ['safe', 'semi', 'burst'];
export const GUNS = {
  hk416: G('HK416', 'rifle', '5.56', 850, 30, SA, { s:27.1, g:[31,11.5], m:[94,19.7], r:[38,23.4], u:[60,16], l:[66,23.4], f:[60,17], c:[27,20.5] }),
  ar15:  G('AR-15', 'rifle', '5.56', 800, 30, SA, { s:28.8, g:[28.5,12.5], m:[84,23], r:[37,27], u:[60,20.3], l:[66,26.4], f:[60,21], c:[27,25.5], lens:[28.6,31.2,1.15], zoom:[4,4], builtin:'ACOG 4x' }),
  m4a1:  G('M4A1', 'rifle', '5.56', 850, 30, SA, { s:27.2, g:[23,10.5], m:[84,20], r:[30,23], u:[53,17], l:[56,23], f:[53,18], c:[20,21.5] }),
  m16:   G('M16', 'rifle', '5.56', 800, 20, B3, { s:24.2, g:[36,7.5], m:[100,16.8], r:[44,24.4], u:[66,14], l:[74,21], f:[66,15], c:[35,18.5] }),
  scarl: G('SCAR-L', 'rifle', '5.56', 600, 30, SA, { s:29.3, g:[26,10.5], m:[89,20], r:[40,24.3], u:[54,16.6], l:[60,24.3], f:[54,17.5], c:[46,22,-3] }),
  scarh: G('SCAR-H', 'rifle', '7.62', 600, 20, SA, { s:26, g:[9.5,8.5], m:[75,16.8], r:[25,21.3], u:[41,14.8], l:[43,21.3], f:[41,15.5], c:[33,18,-3] }),
  akm:   G('AKM', 'rifle', '7.62x39', 600, 30, SA, { s:27.8, g:[28,14.5], m:[88,22.3], r:[36,26.2], f:[57,21.5], c:[42,23,3], open:1 }),
  ak74m: G('AK-74M', 'rifle', '5.45', 650, 30, SA, { s:26, g:[28,12.5], m:[94,20.7], r:[36,24.6], f:[58,19.5], c:[42,22,3], open:1 }),
  aug:   G('Steyr AUG', 'rifle', '5.56', 700, 30, SA, { s:28.4, g:[37.5,12.5], m:[79,20.6], r:[49,24.9], f:[62.5,12], c:[45,22,-3], dot:[49,26.9], builtin:'Red dot' }),
  mp5:   G('MP5', 'smg', '9mm', 800, 30, SA, { s:30.4, g:[33.5,12], m:[68,22.5], r:[44,27.9], f:[60,20], c:[57,25.5,-2], dot:[41,30.4], builtin:'Holographic' }),
  mp5sd: G('MP5SD', 'smg', '9mm', 750, 30, SA, { s:27.4, g:[30,12], m:[78,20.7], r:[37,25.4], f:[56,19], c:[58,23.5,-2], dot:[38.5,28], builtin:'Red dot', quiet:1 }),
  mp7:   G('MP7', 'smg', '4.6', 950, 40, SA, { s:30, g:[38.5,17], m:[62,22], r:[38,27], f:[53.5,16], c:[25,25], dot:[43,30.6], builtin:'Red dot' }),
  mpx:   G('SIG MPX', 'smg', '9mm', 850, 30, SA, { s:29, g:[24.5,11], m:[66,20.8], r:[38,25], u:[50,17.2], l:[55,25], f:[50,17.5], c:[22,23.5] }),
  p90:   G('FN P90', 'smg', '5.7', 900, 50, SA, { s:19.8, g:[28.5,6.5], m:[62,8.7], r:[37,16.3], f:[40,3], c:[40,10,-2.5], dot:[35.5,20.1], builtin:'Red dot', quiet:1 }),
  vector:G('KRISS Vector', 'smg', '.45', 1200, 25, SA, { s:31.9, g:[25,18.5], m:[62,22], r:[36,27.4], u:[51,20], l:[47,27.4], f:[48,20], c:[47,24.5,-2.5] }),
  uzi:   G('Uzi', 'smg', '9mm', 600, 32, SA, { s:29, g:[22.8,12.5], m:[62,22.6], r:[30,27.2], f:[44,20], c:[38,28] }),
  awm:   G('AWM', 'sniper', '.338', 50, 5, S1, { s:21.5, g:[29.5,9], m:[123,17.3], r:[45,20], f:[62,13.5], c:[36,17,3], lens:[27.2,23.6,1.8], zoom:[5,25], builtin:'5-25x scope', bolt:1 }),
  m24:   G('M24', 'sniper', '7.62', 50, 5, S1, { s:18.5, g:[31,9.5], m:[132,15.8], r:[48,17], f:[66,12.5], c:[38,14,3], lens:[31.9,20.2,1.9], zoom:[4,16], builtin:'4-16x scope', bolt:1, quiet:1 }),
  m82:   G('Barrett M82', 'sniper', '.50', 100, 10, S1, { s:22.5, g:[33,8.5], m:[144,16.2], r:[48,20.5], f:[76,13.5], c:[40,18,3], lens:[31.5,24,1.9], zoom:[5,25], builtin:'5-25x scope' }),
  svd:   G('SVD Dragunov', 'sniper', '7.62', 200, 10, S1, { s:20.4, g:[26,8.5], m:[138,14.4], r:[42,18], f:[70,13], c:[41,12,2.5], quiet:1, open:1 }),
  mk14:  G('Mk 14 EBR', 'sniper', '7.62', 300, 20, S1, { s:18.9, g:[23,7.5], m:[98,16.3], r:[46,18.2], u:[60,11], l:[68,18.3], f:[60,12], c:[45,14.5,3] }),
  r870:  G('Remington 870', 'shotgun', '12ga', 80, 7, S1, { s:17.6, g:[29,10.5], m:[102,16], r:[44,17], f:[74,12.5], c:[74,12.5], pump:1 }),
  m249:  G('M249 SAW', 'lmg', '5.56', 800, 200, ['safe', 'auto'], { s:30.5, g:[31,9], m:[104,21.6], r:[43,28.3], f:[62,14.5], c:[40,20,3], lens:[24.4,32.3,1.5], zoom:[3.4,3.4], builtin:'ELCAN 3.4x', belt:1 }),
  m1911: G('Colt M1911', 'pistol', '.45', 450, 7, S1, { g:[4.4,7.6], m:[22,12.4], r:[4.2,13.5], l:[15.5,9.6], s:14, c:[3.6,12.4] }),
  glock: G('Glock 17', 'pistol', '9mm', 500, 17, ['semi'], { g:[4.6,10.4], m:[19.9,15], r:[4.4,16.7], l:[15.5,13], s:17.2, c:[3.5,15.7], full:33, flush:5.2 }), // the model came with the long 33 round magazine
  m9:    G('Beretta M9', 'pistol', '9mm', 500, 15, S1, { g:[3.8,7], m:[21.8,12.7], r:[5,13.6], l:[16,9.8], s:14, c:[4,12.6] }),
  usp:   G('H&K USP Compact', 'pistol', '9mm', 500, 13, S1, { g:[4.6,7.4], m:[19.4,12.7], r:[4.5,14.4], l:[15.5,10], s:14.7, c:[3,12.8] }),
  mk23:  G('H&K Mk 23', 'pistol', '.45', 450, 12, S1, { g:[4.4,7.2], m:[24.6,12.4], r:[4.5,13.8], s:14.2, c:[3,12.5], dbal:1 }),
  cz75:  G('CZ 75 Czechmate', 'pistol', '9mm', 550, 20, S1, { g:[4.4,7.5], m:[26,12.7], r:[5,14.4], l:[17,10.3], s:14.6, c:[4,12.8] }),
  fn502: G('FN 502 .22', 'pistol', '.22', 600, 15, S1, { g:[4,7.6], m:[19.2,12.9], r:[2.8,14.1], l:[14.8,10.7], s:15, c:[2.5,12.8] }),
  deagle:G('Desert Eagle', 'pistol', '.44', 350, 8, S1, { g:[5.6,7.3], m:[27,13], r:[7,14.6], l:[19,9.9], s:15.2, c:[5,12.8] }),
};
// Real weights in kilograms with no magazine. brake = share of the kick left by a muzzle brake
for (const [k, kg, brake = 1] of [['hk416', 3.5], ['ar15', 3.2], ['m4a1', 3.1], ['m16', 3.4], ['scarl', 3.5], ['scarh', 3.9, .85], ['akm', 3.3], ['ak74m', 3.4, .6], ['aug', 3.6], ['mp5', 2.9], ['mp5sd', 3.1], ['mp7', 1.9], ['mpx', 2.7], ['p90', 2.6], ['vector', 2.7, .7], ['uzi', 3.5], ['awm', 6.9, .7], ['m24', 5.5], ['m82', 14, .45], ['svd', 4.3, .85], ['mk14', 5.1, .85], ['r870', 3.2], ['m249', 7.5], ['m1911', 1.1], ['glock', .63], ['m9', .95], ['usp', .67], ['mk23', 1.2], ['cz75', 1.3, .7], ['deagle', 2], ['fn502', .68]]) Object.assign(GUNS[k], { kg, brake });

// Magazines you can pick, by rounds. A 'd' means a drum
const M = (list, ...ids) => { for (const i of ids) GUNS[i].mags = list.split(' ').map(x => ({ cap: parseInt(x), drum: x.endsWith('d') })); };
M('10 20 30 40 60d 100d', 'hk416', 'ar15', 'm4a1', 'm16', 'scarl'); M('10 30 42', 'aug'); M('10 20 25 50d', 'scarh', 'mk14'); M('10 30 40 75d', 'akm'); M('10 30 45 95d', 'ak74m');
M('15 30 40 50d', 'mp5', 'mp5sd', 'mpx'); M('20 40', 'mp7'); M('30 50', 'p90'); M('13 25 30 40', 'vector'); M('20 25 32 40', 'uzi'); M('5 10', 'awm'); M('5', 'm24'); M('5 10', 'm82'); M('10 20', 'svd'); M('7', 'r870'); M('100 200', 'm249');
M('7 8 10 15', 'm1911'); M('10 17 24 33 50d', 'glock'); M('10 15 20 30', 'm9'); M('10 13', 'usp'); M('10 12', 'mk23'); M('10 20 26', 'cz75'); M('8 10', 'deagle'); M('10 15 20', 'fn502');
export const magKg = (g, cap) => CAL[g.cal].rd * cap * (g.pump || g.bolt ? 1.05 : 1.35) / 1000;
export const gunKg = kit => { if (!kit) return 0; const g = GUNS[kit.id]; return g.kg + (kit.optic && kit.optic !== 'irons' ? 0.35 : 0) + (kit.supp ? g.cat === 'pistol' ? 0.25 : 0.45 : 0) + (kit.grip ? 0.1 : 0) + (kit.laser ? 0.2 : 0) + magKg(g, kit.mag ?? g.cap); };

export const OPTICS = {
  irons:  { name: 'Iron sights' },
  dot:    { name: 'Micro red dot', dot: [4.2, 2.5, 1.0] },
  eotech: { name: 'EOTech holographic', dot: [3.6, 4.9, 1.55], ring: 1, big: 1 },
  acog:   { name: 'ACOG 4x', lens: [-.05, 4.1, 1.25], zoom: [4, 4], big: 1 },
  vudu:   { name: 'Vudu 1-6x', lens: [-.05, 4.2, 1.85], zoom: [1, 6], big: 1 },
};
export const CATS = { primary: ['rifle', 'smg', 'shotgun', 'lmg', 'sniper'], back: ['sniper', 'rifle', 'smg', 'shotgun', 'lmg'], side: ['pistol'] };
export const DEFAULT = { // Delta Force style carry
  primary: { id: 'hk416', optic: 'eotech', supp: true, grip: true, laser: true },
  back: { id: 'm24', optic: 'builtin' },
  side: { id: 'm1911', optic: 'irons', laser: true },
};
// What you wear. stop = the toughest bullet it can stop (see th above)
export const GEAR = {
  clothes: { tshirt: { name: 'T-shirt and shorts', kg: 0.5 }, uniform: { name: 'Combat uniform', kg: 1.9 } },
  shoes: { tennis: { name: 'Tennis shoes', kg: 0.7, quick: 1, loud: 0.75 }, boots: { name: 'Combat boots', kg: 1.8, quick: 0.96, loud: 1 } },
  helmet: { none: { name: 'None', kg: 0 }, light: { name: 'Combat helmet', kg: 1.4, stop: 3.05, text: 'Stops pistols' }, heavy: { name: 'Rifle helmet', kg: 2.1, stop: 4.65, text: 'Stops AK rounds' } },
  vest: { none: { name: 'None', kg: 0 }, soft: { name: 'Soft vest', kg: 2.6, soft: 3.05, text: 'Stops pistols' }, iii: { name: 'Plates level 3', kg: 8, plate: 5.5, text: 'Stops most rifles' }, iv: { name: 'Plates level 4', kg: 10.5, plate: 6.9, text: 'Stops AP rifles' }, full: { name: 'Full armor', kg: 17.5, plate: 6.9, soft: 3.05, all: true, text: 'Also neck, arms, hips' } },
  pack: { none: { name: 'None', kg: 0 }, day: { name: 'Small pack', kg: 10 }, ruck: { name: 'Full rucksack', kg: 30 }, giant: { name: 'Overloaded', kg: 45 } },
  med: { none: { name: 'None', kg: 0, n: 0 }, basic: { name: 'First aid pouch', kg: 1, n: 1 }, medic: { name: 'Medic bag', kg: 3.5, n: 3 } },
};
export const WEAR = { clothes: 'uniform', shoes: 'boots', helmet: 'light', vest: 'iv', pack: 'none', med: 'basic', mags: { primary: 6, back: 2, side: 3 } };
export const LIGHT = { clothes: 'tshirt', shoes: 'tennis', helmet: 'none', vest: 'none', pack: 'none', med: 'none', mags: { primary: 0, back: 0, side: 3 } };
export const wearKg = w => Object.keys(GEAR).reduce((s, k) => s + GEAR[k][w[k]].kg, 0);
export const pace = kg => Math.max(0.18, 1 - 0.0104 * kg); // measured: 21.6 kg of fighting gear made male soldiers' sprints take 29% longer. how fast you are with this much weight, 1 = empty handed

export const MAPS = {
  range:    { name: 'Training Range', text: 'Steel targets from 10 m to one mile' },
  compound: { name: 'Desert Compound', text: 'Eliminate the commander, then reach the truck' },
  city:     { name: 'Industrial District', text: 'Clear every hostile from the streets' },
};
