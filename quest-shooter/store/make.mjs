// Makes the copy of the game that may be sold: no brand names in the menus and no brand marks on the guns.
// Run: node store/make.mjs <empty folder>   (needs sharp, @gltf-transform and basisu: TOOLS=their folder BASISU=the program). The normal game is never changed
import fs from 'fs'; import os from 'os'; import { execFileSync } from 'child_process'; import path from 'path'; import { fileURLToPath } from 'url'; import { createRequire } from 'module';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.resolve(process.argv[2] ?? ''), need = createRequire(path.join(process.env.TOOLS ?? root, 'x.js'));
if (!process.argv[2] || fs.existsSync(out) && fs.readdirSync(out).length) throw Error('give an empty folder');
const NAME = 'VR Shooter', SHORT = 'Shooter'; // the name in the store

const SWAP = { 'props/sports': 'props/sedan', 'props/coupe': 'props/sedan' }; // cars that are plainly one real make

// what the menus say, old and new
const WORDS = {
  'game/data.js': {
    "'HK416'": "'M27 rifle'", "'AR-15'": "'Patrol carbine'", "'SCAR-L'": "'Mk 16'", "'SCAR-H'": "'Mk 17'", "'Steyr AUG'": "'Bullpup 5.56'", "'MP5'": "'Roller SMG'", "'MP5SD'": "'Roller SMG, quiet'", "'MP7'": "'PDW 4.6'", "'SIG MPX'": "'Carbine 9 mm'", "'FN P90'": "'PDW 5.7'", "'KRISS Vector'": "'Low recoil .45'", "'Uzi'": "'Box SMG'",
    "'AWM'": "'L115A3'", "'Barrett M82'": "'M82'", "'SVD Dragunov'": "'SVD'", "'Remington 870'": "'Pump 12 gauge'", "'Benelli M4'": "'M1014'", "'SPAS-12'": "'Dual mode 12 gauge'", "'Mossberg 590'": "'Trench 12 gauge'", "'Saiga-12'": "'Magazine 12 gauge'", "'ELCAN 3.4x'": "'Scope 3.4x'", "'Milkor MGL'": "'M32'",
    "'Colt M1911'": "'M1911'", "'Glock 17'": "'L131A1'", "'Beretta M9'": "'M9'", "'H&K USP Compact'": "'Compact pistol'", "'H&K Mk 23'": "'Mk 23'", "'CZ 75 Czechmate'": "'Race pistol'", "'FN 502 .22'": "'Quiet pistol .22'", "'Desert Eagle'": "'Magnum pistol'",
    "'EOTech holographic'": "'Holographic'", "'ACOG 4x'": "'Scope 4x'", "'Vudu 1-6x'": "'Scope 1-6x'",
    'Your Abrams against': 'Your tank against', "'Jeeps, a motorcycle": "'4x4s, a motorcycle", 'An Apache: its': 'An attack helicopter: its', 'Every vehicle: jeeps': 'Every vehicle: 4x4s',
  },
  'game/fly.js': { "'Huey helicopter'": "'UH-1 helicopter'", "'Apache attack helicopter'": "'Attack helicopter'", "'Fly the Apache'": "'Fly the attack helicopter'" },
  'game/rides.js': { "'Jeep'": "'4x4'", "'M1 Abrams'": "'M1 tank'" },
  'game/ui.js': { "'Delta'": "'Special forces'" },
};
const BRANDS = /HK ?416|AR-15|SCAR|Steyr|MP5|MP7|MPX|P90|KRISS|\bUzi|\bAWM|Barrett|Dragunov|Remington|Benelli|SPAS|Mossberg|Saiga|ELCAN|Milkor|\bColt\b|Glock|Beretta|H&K|Heckler|Czechmate|\bFN \d|Desert Eagle|EOTech|ACOG|Vudu|DBAL|Trijicon|Apache|Abrams|Huey|\bJeep/;

// brand marks: file, which colour picture, [x, y, width, height, brush] in 800ths of the picture. A colour in place of the brush fills the spot with it, 'clear' makes it see-through. 'green' swaps red for green (a red cross may only be used by the Red Cross). A last number: only in the colour (0), the relief (1) or the shine (2)
const MARKS = {
  'acc/eotech': { 0: [[134, 336, 46, 48, 81], [374, 336, 46, 48, 81], [488, 380, 36, 70, 91]] }, 'acc/dot': { 0: [[118, 295, 66, 46], [152, 400, 32, 66], [292, 346, 20, 66], [272, 474, 40, 56], [750, 544, 18, 30], [750, 716, 20, 72]] },
  'acc/dbal': { 0: [[288, 144, 30, 100], [334, 72, 48, 42], [396, 78, 18, 42], [464, 204, 58, 60]] }, 'acc/vudu': { 0: [[421, 45, 58, 50, 61], [134, 564, 66, 68, 91], [192, 712, 46, 48]], 1: [[605, 81, 54, 58, 61], [450, 542, 60, 50, 61], [418, 226, 18, 90], [669, 290, 18, 84]] },
  'acc/acog': { 0: [[504, 654, 78, 74], [264, 374, 50, 74, 61], [264, 374, 50, 74, '#8080ff', 1]] }, 'acc/flash': { 0: [[733, 398, 26, 54, 71], [742, 660, 28, 58, 71], [742, 728, 28, 52, 71], [229, 706, 30, 66, 71]] }, 'acc/pmag': { 1: [[12, 556, 150, 36, 61], [12, 575, 38, 85, 61]] },
  'gear/pouch': { 0: [[655, 670, 94, 90, 'green', 0]] }, 'gear/helmet2': { 0: [[290, 308, 34, 14, 41]] }, 'ride/huey': { 0: [[196, 427, 126, 45, 31], [201, 529, 124, 38, 31]] }, 'ride/t90': { 0: [[348, 735, 122, 62, '#484b3c', 0]] }, 'acc/thermal': { 0: [[494, 4, 70, 20], [736, 310, 58, 62, 71], [44, 110, 24, 24]] }, 'ride/bike': { 0: [[0, 0, 800, 800, 'clear']] },
  'props/subcar': { 5: [[272, 94, 263, 77, '#e4dfd2'], [0, 272, 262, 78, '#e4dfd2'], [272, 272, 262, 78, '#8e2f28'], [272, 540, 262, 77, '#e4dfd2'], [748, 64, 46, 16], [748, 576, 46, 16], [228, 690, 34, 14]] },
  'props/container': { 0: [[316, 408, 134, 230, 141]] }, 'props/taxi': { 0: [[394, 148, 66, 46, 121], [420, 238, 66, 46, 121], [476, 150, 74, 28], [328, 241, 70, 30]], 5: [[610, 399, 80, 42, '#3a3a3a', 0], [767, 172, 24, 116, '#333333', 0]] }, 'props/generator': { 0: [[370, 250, 212, 32, '#2c2c2c', 0], [70, 330, 60, 21, '#343434', 0]] }, 'props/fridge': { 1: [[52, 494, 84, 76, '#bebebe', 0], [52, 494, 84, 76, 21, 1]] }, 'props/ticketer': { 3: [[0, 0, 800, 800, '#111184']] },
  ar15: { 0: [[394, 452, 28, 64, 71]], 2: [[124, 44, 58, 64, 75]] }, aug: { 1: [[244, 338, 112, 18], [40, 404, 130, 18]], 3: [[180, 8, 94, 18]] },
  deagle: { 0: [[194, 212, 34, 150], [234, 142, 34, 146], [640, 36, 58, 78]], 1: [[98, 166, 20, 78], [613, 314, 27, 29, '#ff5afc', 2], [618, 310, 16, 37, '#ff5afc', 2], [612, 522, 27, 29, '#ff5afc', 2], [617, 518, 16, 37, '#ff5afc', 2], [613, 314, 27, 29, '#80662a'], [613, 314, 27, 29, '#8080ff', 1], [618, 310, 16, 37, '#80662a'], [618, 310, 16, 37, '#8080ff', 1], [612, 522, 27, 29, '#80662a'], [612, 522, 27, 29, '#8080ff', 1], [617, 518, 16, 37, '#80662a'], [617, 518, 16, 37, '#8080ff', 1]] },
  fn502: { 0: [[8, 72, 48, 40], [168, 72, 54, 40], [628, 200, 28, 54], [672, 396, 22, 42], [396, 524, 52, 26], [276, 636, 20, 52], [308, 434, 36, 38], [342, 288, 28, 44], [494, 236, 16, 24], [409, 591, 48, 41, 91, 1], [418, 649, 32, 15, 41, 1], [76, 598, 13, 84, 41], [96, 598, 11, 84, 31, 1], [313, 435, 36, 46, 61], [628, 203, 24, 46, 61], [347, 299, 14, 30, 41], [273, 641, 13, 38, 41]] },
  hk416: { 0: [[356, 282, 44, 26], [350, 316, 34, 16], [62, 430, 80, 18]] }, m16: { 0: [[472, 566, 62, 34, 51], [582, 396, 32, 44], [608, 578, 56, 44], [368, 196, 24, 44]] },
  m1911: { 0: [[310, 404, 62, 30], [450, 44, 62, 20], [33, 476, 23, 138, 71], [131, 474, 13, 98, 41], [161, 213, 38, 12, 31], [345, 717, 22, 24, 61, 1], [605, 721, 23, 25, 61, 1]] }, m82: { 0: [[94, 200, 50, 18]] }, m9: { 0: [[560, 644, 136, 32], [326, 692, 220, 34], [372, 128, 62, 62], [699, 650, 50, 22, 61]] }, m590: { 1: [[484, 191, 10, 24, 41], [529, 169, 16, 46, 41]] }, benelli: { 1: [[681, 546, 6, 46, 41], [37, 398, 10, 138, 31], [247, 148, 12, 95, 41], [230, 101, 9, 39, 41], [523, 579, 11, 27, 41]] },
  mk23: { 0: [[24, 40, 24, 138, 41], [92, 22, 26, 152, 41], [18, 260, 18, 44], [108, 254, 18, 44], [168, 598, 24, 16], [164, 670, 24, 16], [650, 303, 20, 7, 41], [650, 313, 20, 11, 41], [646, 41, 28, 12, 41], [646, 57, 24, 7, 41]] }, mp5: { 0: [[168, 116, 18, 40]] }, p90: { 6: [[522, 354, 32, 34, 61], [636, 768, 112, 18]] },
  scarh: { 0: [[86, 94, 104, 18], [20, 372, 20, 86, 91], [36, 396, 24, 34, 41], [764, 494, 24, 26], [36, 254, 20, 30]] }, scarl: { 0: [[292, 46, 26, 26], [292, 144, 26, 46], [252, 334, 22, 20]] },
  vector: { 0: [[358, 334, 36, 96, 91]], 4: [[536, 472, 32, 70, 121]] }, uzi: { 1: [[36, 0, 25, 54, 91]] }, m4a1: { 1: [[290, 333, 25, 42, 151]] },
  usp: { 0: [[36, 382, 20, 74, 61]], 2: [[53, 182, 20, 58, 31], [448, 182, 20, 58, 31]] },
};

const { NodeIO } = need('@gltf-transform/core'), { ALL_EXTENSIONS } = need('@gltf-transform/extensions'), { MeshoptDecoder, MeshoptEncoder } = need('meshoptimizer'), sharp = need('sharp');
for (const f of ['game', 'vendor', 'index.html', 'manifest.webmanifest', 'sw.js', 'icon-180.png', 'icon-192.png', 'icon-512.png']) fs.cpSync(path.join(root, f), path.join(out, f), { recursive: true });
for (const [f, words] of Object.entries(WORDS)) { const at = path.join(out, f); let s = fs.readFileSync(at, 'utf8'); for (const [a, b] of Object.entries(words)) { if (!s.includes(a)) throw Error(`${f}: ${a} is not there any more`); s = s.replaceAll(a, b); } fs.writeFileSync(at, s); }
for (const f of ['index.html', 'game/index.html']) { const at = path.join(out, f); fs.writeFileSync(at, fs.readFileSync(at, 'utf8').replaceAll('VR Shooter', NAME)); }
const man = path.join(out, 'manifest.webmanifest'); fs.writeFileSync(man, JSON.stringify({ ...JSON.parse(fs.readFileSync(man)), name: NAME, short_name: SHORT, ovr_package_name: undefined, description: 'A realistic VR shooter', start_url: './game/index.html?app', horizonOSAppMode: 'immersive' }, null, 2));

// the compressed pictures headsets read directly, to a normal picture and back
const tool = (args, name, data) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'k')); fs.writeFileSync(path.join(d, name), data); execFileSync(process.env.BASISU, args, { cwd: d, stdio: 'ignore' }); return d; };
const unpack = async b => { const d = tool(['-unpack', '-no_ktx', 'a.ktx2'], 'a.ktx2', b), f = k => path.join(d, `a_unpacked_${k}_BC7_RGBA_0_0_0000.png`), rgb = sharp(f('rgb')).removeAlpha(); if (!fs.existsSync(f('a'))) return rgb.png().toBuffer();
  const see = await sharp(f('a')).extractChannel(0).toBuffer({ resolveWithObject: true }); return (await sharp(see.data).stats()).channels[0].min > 250 ? rgb.png().toBuffer() : rgb.joinChannel(see.data).png().toBuffer(); };
const pack = (b, color) => fs.readFileSync(path.join(tool(['-ktx2', '-q', color ? '170' : '150', ...(color ? [] : color === null ? ['-linear'] : ['-linear', '-normal_map']), '-mipmap', 'a.png', '-output_file', 'a.ktx2'], 'a.png', b), 'a.ktx2'));
for (const [to, from] of Object.entries(SWAP)) fs.copyFileSync(path.join(out, `game/assets/${from}.glb`), path.join(out, `game/assets/${to}.glb`));
await MeshoptDecoder.ready; await MeshoptEncoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
for (const [gun, sheets] of Object.entries(MARKS)) { // paint the marks over with what is around them
  const at = path.join(out, `game/assets/${gun.includes('/') ? gun : 'guns/' + gun}.glb`), doc = await io.read(at), all = []; for (const m of doc.getRoot().listMaterials()) if (m.getBaseColorTexture() && !all.some(a => a[0] === m.getBaseColorTexture())) all.push([...new Set([m.getBaseColorTexture(), m.getNormalTexture(), m.getMetallicRoughnessTexture(), m.getOcclusionTexture(), m.getExtension('KHR_materials_specular')?.getSpecularTexture(), m.getExtension('KHR_materials_specular')?.getSpecularColorTexture()])]); // colour, relief, shine, shade, reflections
  for (const [n, spots] of Object.entries(sheets)) for (const t of all[n].filter(Boolean)) {
    const plain = t === all[n][0] || t === all[n][1]; const mine = spots.filter(s => s[5] >= 0 ? t === all[n][s[5]] : plain || !s[4]?.[0]); if (!mine.length) continue;
    const ktx = t.getMimeType() === 'image/ktx2', pic = sharp(ktx ? await unpack(t.getImage()) : t.getImage()), { width: W, height: H } = await pic.metadata(), png = await pic.png().toBuffer(), tops = [];
    for (const [x, y, w, h, brush = 21] of mine) { const X = Math.round(x * W / 800), Y = Math.round(y * H / 800), w1 = Math.round(w * W / 800), h1 = Math.round(h * H / 800), m = brush >> 1, L = Math.max(0, X - m), T = Math.max(0, Y - m), full = { left: L, top: T, width: Math.min(W, X + w1 + m) - L, height: Math.min(H, Y + h1 + m) - T };
      const soft = brush === 'green' ? await sharp(png).extract({ left: X, top: Y, width: w1, height: h1 }).removeAlpha().recomb([[0, 1, 0], [1, 0, 0], [0, 0, 1]]).png().toBuffer() : brush[0] ? await sharp({ create: { width: w1, height: h1, channels: 3, background: brush === 'clear' ? '#000' : brush } }).png().toBuffer() : await sharp(await sharp(png).extract(full).median(brush).png().toBuffer()).extract({ left: X - L, top: Y - T, width: w1, height: h1 }).png().toBuffer(); tops.push({ input: soft, left: X, top: Y, blend: brush === 'clear' ? 'dest-out' : 'over' }); }
    const done = sharp(png).composite(tops), color = t === all[n][0];
    if (ktx) t.setImage(pack(await done.png().toBuffer(), plain ? color : null)); else t.setImage(await done.webp({ quality: color ? 86 : 90 }).toBuffer()).setMimeType('image/webp');
  }
  if (gun === 'vector') { // the maker's mark on both sides is part of the shape: close the hole in it, so a plain badge is left
    const node = doc.getRoot().listNodes().find(n => n.getName() === 'body'), p = node.getMesh().listPrimitives().find(p => p.getMaterial().getName() === 'body'), M = node.getWorldMatrix(), P = p.getAttribute('POSITION'), U = p.getAttribute('TEXCOORD_0'), I = [...p.getIndices().getArray()], had = P.getCount(), W = [], uv = [];
    const world = i => { const e = P.getElement(i, []); return [0, 1, 2].map(k => M[k] * e[0] + M[4 + k] * e[1] + M[8 + k] * e[2] + M[12 + k]); }, all = Array.from({ length: had }, (_, i) => world(i)), size = Math.hypot(M[0], M[1], M[2]); if (M[1] || M[2] || M[4] || M[6]) throw Error('vector: the body is turned');
    for (const [s, x] of [[1, 0.01496], [-1, -0.01466]]) for (const [y, z] of [[0.2, -0.3525], [0.2, -0.3793], [0.17875, -0.3631]]) { // three corners on the raised part, with the colour that is already there
      let best = null; for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [all[I[i]], all[I[i + 1]], all[I[i + 2]]], d = (b[1] - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (b[2] - a[2]); if (Math.abs(d) < 1e-12 || [a, b, c].some(q => s * q[0] < 0.0144)) continue; const u = ((y - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (z - a[2])) / d, v = ((b[1] - a[1]) * (z - a[2]) - (y - a[1]) * (b[2] - a[2])) / d; if (u < -1e-6 || v < -1e-6 || u + v > 1.000001) continue; const [A, B, C] = [0, 1, 2].map(k => U.getElement(I[i + k], [])); best = [0, 1].map(k => A[k] * (1 - u - v) + B[k] * u + C[k] * v); break; }
      if (!best) throw Error('vector: the badge moved'); W.push([x, y, z, s]); const first = uv[s > 0 ? 0 : 3] ?? best; uv.push(best.map((v, k) => first[k] + (v - first[k]) * 0.08));
    }
    for (const name of p.listSemantics()) { const a = p.getAttribute(name).clone(), n = a.getElementSize(), old = a.getArray(), arr = new old.constructor(old.length + 6 * n); arr.set(old); a.setArray(arr); W.forEach(([x, y, z, s], i) => a.setElement(had + i, name === 'POSITION' ? [x, y, z].map((v, k) => (v - M[12 + k]) / size) : name === 'NORMAL' ? [s, 0, 0] : name === 'TEXCOORD_0' ? uv[i] : a.getElement(0, []))); p.setAttribute(name, a); }
    const turn = (a, b, c) => { const [p1, p2, p3] = [W[a], W[b], W[c]]; return ((p2[1] - p1[1]) * (p3[2] - p1[2]) - (p2[2] - p1[2]) * (p3[1] - p1[1])) * W[a][3] > 0 ? [a, b, c] : [a, c, b]; }; I.push(...[...turn(0, 1, 2), ...turn(3, 4, 5)].map(i => i + had)); p.setIndices(p.getIndices().clone().setArray(had + 6 > 65535 ? new Uint32Array(I) : new Uint16Array(I)));
  }
  await io.write(at, doc);
}
// anything left?
let bad = 0; for (const f of fs.readdirSync(path.join(out, 'game')).filter(f => /\.(js|html)$/.test(f) && f !== 'credits.html')) fs.readFileSync(path.join(out, 'game', f), 'utf8').split('\n').forEach((l, i) => { const m = l.replace(/\/\/ .*$/, '').match(BRANDS); if (m) { bad++; console.log(`left: ${f}:${i + 1} ${m[0]}`); } });
console.log(`done: ${out}, ${bad} brand words left`);
