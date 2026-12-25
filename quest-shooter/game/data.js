// Weapon data. Positions are [forward from the butt, height, side] in centimetres.
// s iron sight height, g grip, m muzzle, r optic rail, u under-rail, l laser spot, f support hand, c charging handle, lens [d, y, radius], dot [d, y]
export const CAL = {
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
  glock: G('Glock 17', 'pistol', '9mm', 500, 17, ['semi'], { g:[4.6,10.4], m:[19.9,15], r:[4.4,16.7], l:[15.5,13], s:17.2, c:[3.5,15.7] }),
  m9:    G('Beretta M9', 'pistol', '9mm', 500, 15, S1, { g:[3.8,7], m:[21.8,12.7], r:[5,13.6], l:[16,9.8], s:14, c:[4,12.6] }),
  usp:   G('H&K USP Compact', 'pistol', '9mm', 500, 13, S1, { g:[4.6,7.4], m:[19.4,12.7], r:[4.5,14.4], l:[15.5,10], s:14.7, c:[3,12.8] }),
  mk23:  G('H&K Mk 23', 'pistol', '.45', 450, 12, S1, { g:[4.4,7.2], m:[24.6,12.4], r:[4.5,13.8], s:14.2, c:[3,12.5], dbal:1 }),
  cz75:  G('CZ 75 Czechmate', 'pistol', '9mm', 550, 20, S1, { g:[4.4,7.5], m:[26,12.7], r:[5,14.4], l:[17,10.3], s:14.6, c:[4,12.8] }),
  deagle:G('Desert Eagle', 'pistol', '.44', 350, 8, S1, { g:[5.6,7.3], m:[27,13], r:[7,14.6], l:[19,9.9], s:15.2, c:[5,12.8] }),
};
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
export const MAPS = {
  range:    { name: 'Training Range', text: 'Steel targets from 10 m to one mile' },
  compound: { name: 'Desert Compound', text: 'Eliminate the commander, then reach the truck' },
  city:     { name: 'Industrial District', text: 'Clear every hostile from the streets' },
};
