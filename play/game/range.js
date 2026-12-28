// The training range: moving targets, clays, things that break or blow up, practice soldiers, the button box and the wall of weapons
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { load, play, rand, clamp, pick } from './core.js';
import { GUNS, BOMBS } from './data.js';
import { hold, rod } from './hands.js';
import { fewer, HARD } from './lod.js';
import { breathe } from './world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), c = V(), m = new THREE.Matrix4(), m2 = new THREE.Matrix4(), q = new THREE.Quaternion(), ONE = V(1, 1, 1), glow = new THREE.Color(), HID = new THREE.Matrix4().makeScale(0, 0, 0);
const box = (w, h, d, x, y, z, turn = 0) => new THREE.BoxGeometry(w, h, d).rotateY(turn).translate(x, y, z).toNonIndexed(), FONT = 'system-ui, sans-serif';
const WALL = { x: -4.3, z0: -1.75, z1: 9.51 }; // it stands on your left, facing you
const SECTIONS = [ // from left to right as you look at it: heading, width, guns in each column
  ['Rifles', 2.2, [['hk416', 'm4a1', 'm16', 'scarl', 'scarh'], ['akm', 'ak74m', 'ar15', 'aug']]], ['SMGs', 1.62, [['mp5', 'mp5sd', 'mp7', 'mpx'], ['p90', 'vector', 'uzi']]], ['Shotguns, machine gun', 2.2, [['benelli', 'spas12', 'saiga12'], ['r870', 'm590', 'm249']]],
  ['Snipers', 1.6, [['awm', 'm24', 'm82', 'svd', 'mk14']]], ['Pistols', 0.86, [['m1911', 'glock', 'm9', 'usp'], ['mk23', 'cz75', 'fn502', 'deagle']]], ['Explosives', 1.46, [['rpg', 'mgl']], ['c4']], ['Grenades', 0.72, [], ['frag', 'smoke', 'flash']]];
const DRILLS = ['off', 'standing', 'walking', 'shooting back'], SHOOT = 5; // so many of them shoot at once. When one drops, the next joins in

// the outline of an army pop-up target, bent like the real plastic ones
function dummy() {
  const s = new THREE.Shape(); s.moveTo(-0.23, 0); s.lineTo(-0.25, 0.5); s.quadraticCurveTo(-0.24, 0.66, -0.1, 0.7); s.lineTo(-0.075, 0.75); s.quadraticCurveTo(-0.13, 0.82, -0.11, 0.92); s.quadraticCurveTo(-0.08, 1.02, 0, 1.02); s.quadraticCurveTo(0.08, 1.02, 0.11, 0.92); s.quadraticCurveTo(0.13, 0.82, 0.075, 0.75); s.lineTo(0.1, 0.7); s.quadraticCurveTo(0.24, 0.66, 0.25, 0.5); s.lineTo(0.23, 0); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 5 }), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - p.getX(i) ** 2 * 1.4); g.computeVertexNormals(); return g;
}
const inDummy = (x, y) => y > 0 && y < 0.7 && Math.abs(x) < 0.245 || Math.hypot(x, y - 0.88) < 0.125;

export class Range {
  constructor(game) { this.game = game; }
  async build() {
    const g = this.game, root = this.root = new THREE.Group(); g.scene.add(root); this.h = g.world.map.height; this.flats = []; this.clays = []; this.things = []; this.marks = []; this.men = []; this.drill = 0; this.auto = false; this.nextClay = 0; this.score = { clays: 0, thrown: 0 }; this.eye = V(0, 1.4, 4);
    const steel = new THREE.MeshStandardMaterial({ color: 0x33363a, roughness: 0.62, metalness: 0.55 }), dark = [], wood = [], lay = (mat, list) => { const o = new THREE.Mesh(mergeGeometries(list), mat); o.receiveShadow = true; root.add(o); return o; };
    const inst = (geo, mat, n, color) => { const o = new THREE.InstancedMesh(geo, mat, n); o.frustumCulled = false; o.receiveShadow = true; if (color) for (let i = 0; i < n; i++) o.setColorAt(i, color); root.add(o); return o; };
    // ---------- Figures: they fall and stand up again, pop up and hide, or run side to side ----------
    const figure = (x, z, mode, more = {}) => { const y = this.h(x, z), yaw = Math.atan2(this.eye.x - x, this.eye.z - z); this.flats.push({ man: true, mode, x, y, z, yaw, up: mode === 'rise' ? 0 : 1, wait: rand(1, 4), v: 0, M: new THREE.Matrix4(), name: `${Math.round(Math.hypot(x - this.eye.x, z - this.eye.z))} m`, ...more }); if (mode !== 'move') dark.push(box(0.5, 0.16, 0.24, x, y + 0.06, z, yaw)); };
    [[-6.5, -12], [-8.5, -17], [-10.5, -22], [-8, -29], [-12, -36]].forEach(([x, z]) => figure(x, z, 'fall')); [[-3.6, -21], [3.8, -23], [-5, -40], [5.5, -44], [0, -62]].forEach(([x, z]) => figure(x, z, 'rise'));
    for (const [z, x0, x1, v] of [[-15, 7, 14, 1.4], [-28, 6, 18, 2.4], [-52, -9, 9, 3.4]]) { figure(x0, z, 'move', { x0, x1, speed: v, way: 1, yaw: 0 }); const n = Math.round((x1 - x0) / 2); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; dark.push(box(0.05, 0.18, 0.3, x, this.h(x, z) + 0.05, z)); } for (const k of [-0.09, 0.09]) dark.push(box(x1 - x0 + 0.8, 0.04, 0.03, (x0 + x1) / 2, this.h((x0 + x1) / 2, z) + 0.16, z + k)); }
    const men = this.flats.filter(t => t.man); this.manMesh = inst(dummy(), new THREE.MeshStandardMaterial({ roughness: 0.78, side: THREE.DoubleSide }), men.length, new THREE.Color(0x46542f)); men.forEach((t, i) => { t.mesh = this.manMesh; t.i = i; if (t.mode === 'move') this.manMesh.setColorAt(i, new THREE.Color(0x8a3324)); if (t.mode === 'rise') this.manMesh.setColorAt(i, new THREE.Color(0x2c2f31)); });
    // ---------- Plate rack: six steel plates that fall over ----------
    const rz = -7.6, rx = -3.4, ry = this.h(rx, rz); dark.push(box(2.1, 0.08, 0.06, rx, ry + 0.98, rz - 0.03), box(0.07, 1, 0.07, rx - 0.95, ry + 0.5, rz - 0.05), box(0.07, 1, 0.07, rx + 0.95, ry + 0.5, rz - 0.05), box(0.07, 0.06, 0.9, rx - 0.95, ry + 0.03, rz - 0.1), box(0.07, 0.06, 0.9, rx + 0.95, ry + 0.03, rz - 0.1));
    this.plateMesh = inst(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 26).rotateX(Math.PI / 2).translate(0, 0.1, 0), new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.5, metalness: 0.3 }), 6);
    for (let i = 0; i < 6; i++) this.flats.push({ mode: 'rack', r: 0.1, x: rx - 0.8 + i * 0.32, y: ry + 1.03, z: rz, yaw: 0, up: 1, v: 0, M: new THREE.Matrix4(), mesh: this.plateMesh, i, name: 'plate' });
    // ---------- Things that break ----------
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x2f6b34, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.72 }), bottle = new THREE.LatheGeometry([[0, 0], [0.034, 0], [0.036, 0.02], [0.036, 0.17], [0.03, 0.205], [0.015, 0.235], [0.0135, 0.29], [0.016, 0.292], [0.016, 0.305], [0.012, 0.305]].map(p => new THREE.Vector2(...p)), 16), can = new THREE.LatheGeometry([[0, 0.004], [0.026, 0], [0.033, 0.01], [0.033, 0.112], [0.027, 0.122], [0.026, 0.119], [0, 0.119]].map(p => new THREE.Vector2(...p)), 16);
    const files = await Promise.all(['table', 'melon', 'propane', 'barrel'].map(n => load(`props/${n}`))), part = k => { let o; files[k].scene.updateMatrixWorld(true); files[k].scene.traverse(x => { if (x.isMesh) o ??= x; }); return [o.geometry.clone().applyMatrix4(o.matrixWorld), o.material]; };
    const spots = [[4.3, -4.2], [7, -5.4]], tables = inst(...part(0), 2); spots.forEach(([x, z], i) => tables.setMatrixAt(i, m.makeRotationY(Math.PI / 2).setPosition(x, this.h(x, z), z)));
    const kinds = { bottle: [bottle, glass, 7, 0.037, 0.3], can: [can, new THREE.MeshStandardMaterial({ color: 0xc3c7cb, roughness: 0.3, metalness: 0.9 }), 6, 0.034, 0.12], melon: [...part(1), 3, 0.1, 0.28], gas: [...part(2), 2, 0.15, 0.44], barrel: [part(3)[0], Object.assign(part(3)[1].clone(), { color: new THREE.Color(1.5, 0.3, 0.22) }), 2, 0.3, 0.9] }; this.kinds = {};
    for (const k in kinds) { const [geo, mat, n, r, tall] = kinds[k]; this.kinds[k] = { mesh: inst(geo, mat, n), n: 0, r, tall }; }
    const put = (kind, x, y, z) => { const K = this.kinds[kind], t = { kind, home: V(x, y, z), p: V(x, y, z), v: V(), e: new THREE.Euler(0, rand(6), 0), w: V(), i: K.n++, back: 0, on: true }; this.things.push(t); }, top = this.h(4.3, -4.2) + 0.784, top2 = this.h(7, -5.4) + 0.784;
    for (let i = 0; i < 7; i++) put('bottle', 3.5 + i * 0.26, top, -4.35 + (i % 2) * 0.12); for (let i = 0; i < 6; i++) put('can', i < 3 ? 6.3 + i * 0.075 : i < 5 ? 6.3375 + (i - 3) * 0.075 : 6.375, top2 + (i < 3 ? 0 : i < 5 ? 0.123 : 0.246), -5.4); for (let i = 0; i < 3; i++) put('melon', 6.85 + i * 0.4, top2, -5.4);
    put('gas', 9.5, this.h(9.5, -19), -19); put('gas', -5.6, this.h(-5.6, -31), -31); put('barrel', 11, this.h(11, -34), -34); put('barrel', 11.9, this.h(11.9, -34.4), -34.4); this.flares = [V(9.8, 0, -18.7), V(-5.3, 0, -30.7), V(11.4, 0, -33.4)]; for (const f of this.flares) f.y = this.h(f.x, f.z) + 0.05;
    // ---------- Clay throwers ----------
    this.houses = [V(0, 0, -9), V(-11, 0, -10.5), V(11, 0, -10.5)]; for (const p of this.houses) { p.y = this.h(p.x, p.z); dark.push(box(0.75, 0.42, 0.75, p.x, p.y + 0.2, p.z)); p.y += 0.5; }
    this.clayMesh = inst(new THREE.LatheGeometry([[0, 0.014], [0.026, 0.014], [0.034, 0.01], [0.045, 0.006], [0.054, -0.013], [0.05, -0.013], [0.04, 0.003], [0, 0.009]].map(p => new THREE.Vector2(...p)), 22), new THREE.MeshStandardMaterial({ color: 0xff5a12, roughness: 0.7, side: THREE.DoubleSide, emissive: 0x401000 }), 10); this.clayMesh.count = 0;
    this.markMesh = inst(new THREE.CircleGeometry(0.012, 9), new THREE.MeshStandardMaterial({ color: 0x9a9c9e, roughness: 0.4, metalness: 0.6, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide }), 90); this.markMesh.count = 0;
    // ---------- Button box, right in front of you ----------
    const P = this.panel = new THREE.Group(); P.position.set(1.05, this.h(1.05, 3) + 1, 3); P.rotation.set(-0.6, -0.55, 0, 'YXZ'); root.add(P); dark.push(box(0.07, 1, 0.07, 1.05, P.position.y - 0.52, 2.97), box(0.4, 0.03, 0.4, 1.05, P.position.y - 0.99, 2.97));
    P.add(new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.34, 0.06).translate(0, 0, -0.032), steel)); const cv = this.panelCanvas = document.createElement('canvas'); cv.width = 832; cv.height = 544; this.panelMap = new THREE.CanvasTexture(cv); this.panelMap.colorSpace = THREE.SRGBColorSpace; this.panelMap.anisotropy = 4;
    P.add(new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.327).translate(0, 0, 0.0005), new THREE.MeshStandardMaterial({ map: this.panelMap, roughness: 0.7 })));
    this.knobs = [['Clay', 0xff5a12, () => this.throwClay()], ['Clays nonstop', 0xe0a020, () => { this.auto = !this.auto; this.nextClay = 1.2; }], ['Soldiers', 0xb02a20, () => this.setDrill((this.drill + 1) % 4)], ['Reset', 0x2f7f3a, () => this.reset()]].map(([name, color, act], i) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.033, 0.024, 24).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color, roughness: 0.35 })); o.position.set(-0.18 + (i % 2) * 0.25, 0.055 - (i >> 1) * 0.14, 0.012); P.add(o); return { o, name, act, in: 0 }; }); this.drawPanel(); P.updateMatrixWorld(true);
    lay(steel, dark); await this.buildWall(root); this.sync(true); this.update(0.001);
  }
  clear() { if (!this.root) return; for (const x of this.men) x.root.removeFromParent(); this.root.removeFromParent(); this.root.traverse(o => { if (o.isInstancedMesh || o.isBatchedMesh) o.dispose(); }); this.panelMap.dispose(); this.root = null; }

  // ---------- The wall of weapons ----------
  async buildWall(root) {
    const all = (await load('wall')).scene, y0 = this.h(WALL.x, 3), mid = (WALL.z0 + WALL.z1) / 2, long = WALL.z1 - WALL.z0; all.updateMatrixWorld(true); this.wallY = y0; this.wall = {}; this.shelf = []; this.flying = [];
    const board = new THREE.Mesh(mergeGeometries([box(0.05, 2.2, long, WALL.x, y0 + 1.32, mid), ...[0, 1, 2, 3, 4].map(i => box(0.09, 2.45, 0.09, WALL.x - 0.07, y0 + 1.2, WALL.z0 + 0.05 + i * (long - 0.1) / 4))]), new THREE.MeshStandardMaterial({ color: 0x5c6166, roughness: 0.75, metalness: 0.1 })); board.castShadow = board.receiveShadow = true; root.add(board);
    const slats = []; for (let i = 0; i < 21; i++) slats.push(box(0.012, 0.012, long, WALL.x + 0.027, y0 + 0.3 + i * 0.1, mid)); const grooves = new THREE.Mesh(mergeGeometries(slats), new THREE.MeshStandardMaterial({ color: 0x24272a, roughness: 0.9 })); root.add(grooves);
    const cv = document.createElement('canvas'); cv.width = 2048; cv.height = 1024; const g = cv.getContext('2d'), quads = []; g.textAlign = 'center'; g.textBaseline = 'middle'; let n = 0; // every label shares one picture
    const label = (text, z, y, big, wide = big ? 1.15 : 0.46) => { const k = n++, u = (k % 4) * 512, v = Math.floor(k / 4) * 85, w = wide, h = w * 85 / 512; g.fillStyle = big ? '#f0a23a' : '#15181a'; g.fillRect(u, v, 512, 85); g.fillStyle = big ? '#14170f' : '#f1efe6'; g.font = `${big ? 800 : 600} ${big ? 46 : 52}px ${FONT}`; g.fillText(text, u + 256, v + 45, 490); const geo = new THREE.PlaneGeometry(w, h).rotateY(Math.PI / 2).translate(WALL.x + (big ? 0.036 : 0.116), y, z), t = geo.attributes.uv; for (let i = 0; i < 4; i++) t.setXY(i, (u + 2 + t.getX(i) * 508) / 2048, 1 - (v + 2 + (1 - t.getY(i)) * 81) / 1024); quads.push(geo); };
    let verts = 0, index = 0, count = 0; for (const o of all.children) { verts += o.geometry.attributes.position.count; index += o.geometry.index.count; count++; }
    const lite = {}; for (const o of all.children) { const s = o.getWorldScale(a).x; lite[o.name] = [await fewer(o.geometry, s, 0.0015, HARD), await fewer(o.geometry, s, 0.004, HARD)]; await breathe(); for (const g of lite[o.name]) if (g) { verts += g.attributes.position.count; index += g.index.count; } }
    let mesh = null, z = WALL.z1 - 0.15; const pegs = [];
    for (const [title, wide, cols, extra] of SECTIONS) {
      label(title, z - wide / 2, y0 + 2.34, true, Math.min(wide - 0.05, 1.15));
      cols.forEach((ids, ci) => ids.forEach((id, row) => {
        const o = all.getObjectByName(id), cz = z - wide / cols.length * (ci + 0.5), y = y0 + 1.86 - row * 0.345; o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld), M = new THREE.Matrix4().makeTranslation(WALL.x + 0.075 - Math.min(bb.min.x, -0.03) - 0.03, y - bb.max.y + 0.12, cz - (bb.min.z + bb.max.z) / 2);
        if (!mesh) { mesh = this.wallMesh = new THREE.BatchedMesh(count, verts, index, o.material); mesh.perObjectFrustumCulled = false; mesh.sortObjects = false; mesh.receiveShadow = true; root.add(mesh); }
        const looks = [mesh.addGeometry(o.geometry)], slot = mesh.addInstance(looks[0]); for (const [i, g] of lite[id].entries()) looks.push(g ? mesh.addGeometry(g) : looks[i]); mesh.setMatrixAt(slot, m.multiplyMatrices(M, o.matrixWorld)); const grip = V(0, GUNS[id].g[1] / 100, -GUNS[id].g[0] / 100).applyMatrix4(M);
        this.wall[id] = { slot, looks, look: 0, on: true, rest: new THREE.Matrix4().multiplyMatrices(M, o.matrixWorld), out: 0, spot: V().setFromMatrixPosition(M), grip, from: V(0, grip.y, bb.max.z + M.elements[14] - 0.05).setX(grip.x), to: V(grip.x, grip.y, bb.min.z + M.elements[14] + 0.05), src: o }; let low = 99, back = 99; const P = o.geometry.attributes.position, front = bb.min.z; for (let i = 0; i < P.count; i += 2) { c.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); if (c.z < front + 0.28) low = Math.min(low, c.y); if (c.z > bb.max.z - 0.12) back = Math.min(back, c.y); } label(GUNS[id].name, front + M.elements[14] + 0.14, low + M.elements[13] - 0.035, false, 0.29); // the name goes under the front of the barrel, where nothing hides it
        for (const [h, at] of [[low, front + 0.1], [back, bb.max.z - 0.05]]) pegs.push(box(0.1, 0.012, 0.012, WALL.x + 0.065, h + M.elements[13] - 0.004, at + M.elements[14]));
      }));
      for (const [i, k] of (extra ?? []).entries()) { const y = y0 + (cols.length ? 1.0 : 1.72 - i * 0.36), cz = z - wide / 2; pegs.push(box(0.24, 0.02, wide - 0.1, WALL.x + 0.14, y, cz)); label(BOMBS[k].name, cz, y - 0.055, false); for (let j = 0; j < 4; j++) { const o = this.game.player.bombModels[k].clone(true), bb = new THREE.Box3().setFromObject(o); o.position.set(WALL.x + 0.15, y + 0.011 - bb.min.y, cz + (j - 1.5) * (wide - 0.2) / 4.2); o.rotation.y = 1.3 + j * 0.3; root.add(o); await this.game.world.herds.addOne(o, [[1.5, 0.0007], [4, 0.002], [14, 0.01]]); this.shelf.push({ kind: k, o, x: o.position.x, out: 0, at: o.position.clone().add(a.set(0, (bb.max.y - bb.min.y) / 2, 0)) }); } }
      z -= wide + 0.05;
    }
    mesh.computeBoundingSphere(); root.add(new THREE.Mesh(mergeGeometries(pegs), new THREE.MeshStandardMaterial({ color: 0x2a2d30, roughness: 0.5, metalness: 0.7 }))); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; root.add(new THREE.Mesh(mergeGeometries(quads), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 })));
  }
  sync(force) { // guns you carry are missing from the wall
    const has = Object.values(this.game.kit).map(k => k?.id).join(); if (has === this.has && !force) return; this.has = has; for (const id in this.wall) { const w = this.wall[id]; w.on = !has.split(',').includes(id); this.wallMesh.setVisibleAt(w.slot, w.on); }
  }
  reach(h, near) {
    if (!this.root) return; const p = h.pos;
    if (h.eyed) near(0.55, 1, () => this.call(h, h.eyed)); // pointed at: it comes flying
    if (Math.abs(p.x - WALL.x) > 0.6) return;
    for (const id in this.wall) { const w = this.wall[id]; if (!w.on || this.busy) continue; a.subVectors(w.to, w.from); const t = clamp(b.subVectors(p, w.from).dot(a) / a.lengthSq(), 0, 1); near(p.distanceTo(a.multiplyScalar(t).add(w.from)), 0.19, () => this.take(h, id)); }
    for (const s of this.shelf) near(p.distanceTo(s.at), 0.13, () => { const shape = this.game.player.bombModels[s.kind].clone(true); this.game.scene.add(shape); this.gotBomb(h, s.kind, shape); });
  }
  gotBomb(h, kind, shape) { h.item = { type: 'bomb', kind, slot: 'bomb1', shape }; play('click', { volume: 0.4 }); if (kind === 'c4') this.game.player.wear.bombs.bomb1Kind = 'c4'; this.game.ui.say(BOMBS[kind].name, BOMBS[kind].text, 3); }

  // Point an empty hand at something on the wall and it slides out a little. Squeeze and it flies into your hand
  look(h) {
    if (!h.live || h.item || this.busy || this.game.ui.open || h.pos.x - WALL.x < 0.45) return null; const d = b.set(0, 0, -1).applyQuaternion(h.aimQ), t = (WALL.x + 0.08 - h.pos.x) / d.x; if (!(d.x < -0.15 && t < 9)) return null;
    const y = h.pos.y + d.y * t, z = h.pos.z + d.z * t; let best = 1, what = null;
    for (const id in this.wall) { const w = this.wall[id]; if (!w.on) continue; const k = Math.max(0, w.to.z - z, z - w.from.z), s = Math.hypot(k, y - w.grip.y - 0.04) / (h.eyed === w ? 0.2 : 0.16); if (s < best) { best = s; what = w; w.id = id; } }
    for (const s of this.shelf) { const k = Math.hypot(s.at.z - z, s.at.y - y) / (h.eyed === s ? 0.13 : 0.1); if (k < best) { best = k; what = s; } }
    return what;
  }
  call(h, w) {
    h.buzz(0.5, 40); if (w.id) return this.take(h, w.id, w.spot);
    const shape = this.game.player.bombModels[w.kind].clone(true); this.game.scene.add(shape); play('switch', { at: w.at, volume: 0.5, rate: 0.8 }); this.flying.push({ h, shape, kind: w.kind, from: w.at.clone(), t: 0, time: 0.16 + w.at.distanceTo(h.pos) * 0.07 });
  }
  fetch(dt) {
    for (const id in this.wall) { const w = this.wall[id], d = w.spot.distanceTo(this.game.player.feet), k = d > 12 ? 2 : d > 3.5 ? 1 : 0; if (k !== w.look) this.wallMesh.setGeometryIdAt(w.slot, w.looks[w.look = k]); } // simpler shapes from further away
    const hands = Object.values(this.game.player.hands), C = this.coming; if (C && !hands.some(h => h.item === C)) { C.fly?.done(); this.coming = null; } // let go halfway
    for (const h of hands) { const e = this.look(h); if (e && e !== h.eyed) h.buzz(0.15, 12); h.eyed = e; }
    const eyed = hands.map(h => h.eyed);
    for (const w of [...Object.values(this.wall), ...this.shelf]) { const to = eyed.includes(w) ? 1 : 0; if (w.out === to) continue; w.out = to > w.out ? Math.min(1, w.out + dt * 9) : Math.max(0, w.out - dt * 6); if (w.o) w.o.position.x = w.x + w.out * 0.05; else { this.wallMesh.setMatrixAt(w.slot, m.copy(w.rest).premultiply(m2.makeTranslation(w.out * 0.08, 0, 0))); this.wallMesh.setColorAt(w.slot, glow.setRGB(1 + w.out * 0.9, 1 + w.out * 0.55, 1 + w.out * 0.1)); } }
    this.flying = this.flying.filter(f => {
      f.t += dt; const k = Math.min(1, f.t / f.time); f.shape.position.lerpVectors(f.from, f.h.pos, k * k * (3 - 2 * k)); f.shape.position.y += Math.sin(k * Math.PI) * 0.08; f.shape.rotation.x += dt * 4; if (k < 1 && f.h.buttons[1] && !f.h.item) return true;
      if (k === 1 && f.h.buttons[1] && !f.h.item) { this.gotBomb(f.h, f.kind, f.shape); f.h.buzz(0.7, 40); } else f.shape.removeFromParent(); return false;
    });
  }
  async take(h, id, from) { // a light copy comes off the wall at once, the full gun replaces it as soon as it has loaded
    const g = this.game, P = g.player, G = GUNS[id], slot = G.cat === 'pistol' ? 'side' : P.guns.primary?.held ? 'back' : 'primary', w = this.wall[id], o = new THREE.Group(), copy = w.src.clone(); o.add(copy); g.scene.add(o); if (P.guns[slot]?.held) return void o.removeFromParent();
    const it = h.item = { type: 'carry', id, shape: o }; if (from) { it.fly = { from: from.clone(), t: 0, time: 0.18 + from.distanceTo(h.pos) * 0.07 }; it.landed = new Promise(r => { it.fly.done = r; }); this.coming = it; } this.busy = true; play('switch', { volume: 0.6, rate: 0.7 }); g.kit[slot] = { id, optic: G.builtin ? 'builtin' : 'irons' }; g.wear.mags[slot] ||= { primary: 6, back: 2, side: 3 }[slot]; g.saveKit(); this.sync();
    try { await g.equip(slot); if (h.item === it) await it.landed; } finally { o.removeFromParent(); this.busy = false; }
    const gun = P.guns[slot]; if (h.item === it) { h.item = null; if (gun) { gun.held = true; h.item = { type: 'grip', gun }; h.smooth = null; P.lastLong = G.cat === 'pistol' ? P.lastLong : gun; } }
  }
  letGoGun(gun, h) { // let go close to the wall and it hangs itself back up
    if (!this.root || Math.abs(h.pos.x - WALL.x) > 0.42 || h.pos.z < WALL.z0 - 0.2 || h.pos.z > WALL.z1 + 0.2) return false; const g = this.game; g.kit[gun.slot] = null; g.saveKit(); gun.remove(); delete g.player.guns[gun.slot]; g.player.lastLong = null; g.player.fill(gun.slot); this.sync(); play('magIn', { volume: 0.5 }); g.ui.say('Hung up', gun.name, 1.5); return true;
  }

  // ---------- Buttons ----------
  drawPanel() {
    const g = this.panelCanvas.getContext('2d'); g.fillStyle = '#1b2023'; g.fillRect(0, 0, 832, 544); g.fillStyle = '#f0a23a'; g.font = `800 40px ${FONT}`; g.textAlign = 'left'; g.fillText('RANGE', 40, 66); g.fillStyle = '#9aa39a'; g.font = `500 28px ${FONT}`; g.fillText('Push with your hand', 200, 64);
    [['CLAY', 'Throw one'], ['NONSTOP', this.auto ? 'On' : 'Off'], ['SOLDIERS', DRILLS[this.drill]], ['RESET', 'Stand all up']].forEach(([t, s], i) => { const x = 160 + (i % 2) * 416, y = 170 + (i >> 1) * 233; g.fillStyle = '#f1efe6'; g.font = `700 36px ${FONT}`; g.fillText(t, x + 24, y, 230); g.fillStyle = i === 1 && this.auto || i === 2 && this.drill ? '#f0a23a' : '#9aa39a'; g.font = `500 28px ${FONT}`; g.fillText(s, x + 24, y + 42, 230); });
    this.panelMap.needsUpdate = true;
  }
  press(dt) {
    for (const k of this.knobs) {
      let deep = 0, who = null; for (const h of Object.values(this.game.player.hands)) { if (!h.live) continue; this.panel.worldToLocal(a.copy(h.pos).addScaledVector(b.set(0, 0, -1).applyQuaternion(h.aimQ), 0.07)); if (Math.hypot(a.x - k.o.position.x, a.y - k.o.position.y) < 0.062 && a.z < 0.05 && a.z > -0.12) { deep = 1; who = h; } }
      if (deep && !k.in) { k.in = 1; play('click', { at: k.o.getWorldPosition(b), volume: 1 }); who.buzz(0.6, 40); k.act(); k.done = true; this.drawPanel(); } else if (!deep) k.in = 0; k.o.position.z += ((k.in ? 0.004 : 0.012) - k.o.position.z) * Math.min(1, dt * 25);
    }
  }
  setDrill(n) { this.drill = n; for (const x of this.men) { this.game.squad.list = this.game.squad.list.filter(y => y !== x); x.root.removeFromParent(); } this.men = []; if (n) this.posts().forEach(p => this.soldier(p)); this.drawPanel?.(); }
  posts() { // 50 places to stand, in loose rows from 9 to 80 m, not on top of the targets
    const all = [[-1.6, -9], [2.2, -13], [-6, -18], [6.5, -24], [0.5, -33]], used = [...this.flats, ...this.things.map(t => t.home), ...this.houses];
    for (let row = 0; all.length < 50; row++) for (let x = -18 + row % 2 * 2.6; x < 21 && all.length < 50; x += 5.2) { const p = [x + rand(-0.8, 0.8), -14 - row * 5.5 + rand(-1, 1)]; if (!used.some(t => Math.hypot(t.x - p[0], t.z - p[1]) < 1.1) && !all.some(t => Math.hypot(t[0] - p[0], t[1] - p[1]) < 2)) all.push(p); }
    return all;
  }
  soldier([x, z], still) { const how = still ? 'standing' : this.drill === 3 && this.men.filter(m => !m.dead && !m.calm).length >= SHOOT ? 'walking' : DRILLS[this.drill], y = this.h(x, z), s = this.game.squad.add(pick(['thug', 'militia', 'fsb', 'swat']), a.set(x, y, z), { drill: how }); s.spot = [x, z]; s.yaw = Math.atan2(this.eye.x - x, this.eye.z - z); this.men.push(s); return s; }
  reset() { this.game.yard?.reset(); for (const t of this.flats) { t.back = 0; if (t.mode !== 'rise') t.want = 1; } for (const t of this.things) this.stand(t); this.marks = []; if (this.drill) this.setDrill(this.drill); }
  stand(t) { t.on = true; t.back = 0; t.p.copy(t.home); t.v.set(0, 0, 0); t.w.set(0, 0, 0); t.e.set(0, rand(6), 0); t.loose = false; }

  // ---------- Clays: 108 mm discs, thrown at about 45 mph like in trap and skeet ----------
  throwClay(kind = pick([0, 0, 1, 2])) {
    if (this.clays.length > 9) return; const p = this.houses[kind], turn = kind === 0 ? rand(-0.45, 0.45) : (kind === 1 ? 1 : -1) * rand(1.05, 1.3), rise = kind === 0 ? rand(0.32, 0.48) : rand(0.38, 0.5), v = rand(19, 22);
    this.clays.push({ p: p.clone(), v: V(Math.sin(turn) * Math.cos(rise), Math.sin(rise), -Math.cos(turn) * Math.cos(rise)).multiplyScalar(v), age: 0, spin: 0 }); this.score.thrown++; play('thrower', { at: p, volume: 1, far: 8, delay: p.distanceTo(this.eye) / 343 });
  }

  // ---------- Getting shot. True = the bullet stops here ----------
  hit(bullet, from, dir, max) {
    if (!this.root) return false; let best = max, what = null, P = V();
    for (const t of this.flats) { // turn the bullet's path into the target's own space, where it is a flat shape
      a.copy(from).sub(b.set(t.x, t.y + 0.6, t.z)); const s0 = clamp(-a.dot(dir), 0, max); if (a.addScaledVector(dir, s0).lengthSq() > 2.4) continue;
      m.copy(t.M).invert(); a.copy(from).applyMatrix4(m); c.copy(dir).transformDirection(m); const s = -a.z / c.z; if (!(s >= 0 && s < best)) continue; a.addScaledVector(c, s); if (t.man ? inDummy(a.x, a.y) : Math.hypot(a.x, a.y - t.r) < t.r) { best = s; what = t; P.copy(a); }
    }
    for (const t of this.clays) { a.subVectors(t.p, from); const s = a.dot(dir); if (s < 0 || s > best || a.addScaledVector(dir, -s).lengthSq() > (0.062 + (bullet.cal.wide ?? 0)) ** 2) continue; best = s; what = t; t.clay = true; }
    for (const t of this.things) { if (!t.on) continue; const K = this.kinds[t.kind]; a.subVectors(t.p, from).setY(0); const flat = Math.hypot(dir.x, dir.z), s = (a.x * dir.x + a.z * dir.z) / (flat * flat || 1); if (s < 0 || s > best + K.r) continue; const gap = Math.hypot(from.x + dir.x * s - t.p.x, from.z + dir.z * s - t.p.z), y = from.y + dir.y * s - t.p.y; if (gap < K.r && y > -0.01 && y < K.tall) { best = Math.max(0, s - K.r * 0.8); what = t; } }
    if (!what) return false; const g = this.game, at = from.clone().addScaledVector(dir, best), far = at.distanceTo(g.player.head), sound = (n, o = {}) => play(n, { at, volume: 1, far: 9, delay: far / 343, ...o });
    if (bullet.cal.boom) { g.arrived(bullet, at); return true; }
    if (!bullet.counted) { bullet.counted = true; g.stats.hits++; }
    if (what.clay) { this.breakClay(what, dir); return false; }
    if (what.M) {
      g.lastRing = `Hit ${what.name}`; this.marks.push({ t: what, x: P.x, y: P.y, z: (what.man ? 0.026 - P.x * P.x * 1.4 : 0.008) }); if (this.marks.length > 90) this.marks.shift(); g.fx.smoke.add(at, { life: 0.4, size: 0.04, grow: 0.35, color: [0.55, 0.55, 0.5], alpha: 0.5 });
      if (what.man) sound('dirt', { rate: 1.6, far: 12 }); else { sound('steel', { far: 16 }); g.fx.spark(at, dir); }
      if (what.mode === 'move') { what.hits = (what.hits ?? 0) + 1; what.want = 0; what.back = 1.6; } else { what.want = 0; what.back = what.mode === 'fall' ? 2.6 : what.mode === 'rise' ? 0 : 9e9; } if (what.mode === 'rise') what.wait = rand(2, 4);
      return !what.man; // plastic doesn't stop a bullet
    }
    this.smash(what, dir, 0.0005 * bullet.cal.g * bullet.v.lengthSq()); return what.kind !== 'bottle' && what.kind !== 'can';
  }
  breakClay(t, dir) { t.gone = true; this.score.clays++; this.game.fx.burst(t.p, t.v.clone().add(a.copy(dir).multiplyScalar(6)), 14, 0xff5a12, 0.035, 2.5, this.h(t.p.x, t.p.z)); this.game.fx.smoke.add(t.p, { life: 0.7, size: 0.1, grow: 0.9, color: [0.12, 0.11, 0.1], alpha: 0.5 }); play('clay', { at: t.p, volume: 1, far: 10, delay: t.p.distanceTo(this.eye) / 343 }); this.game.lastRing = `Clays: ${this.score.clays} of ${this.score.thrown}`; }
  smash(t, dir, energy = 800) {
    const K = this.kinds[t.kind], fx = this.game.fx, p = t.p.clone().add(a.set(0, K.tall / 2, 0)), floor = this.h(p.x, p.z), push = dir.clone().multiplyScalar(4);
    if (t.kind === 'can') { t.loose = true; t.v.copy(dir).multiplyScalar(clamp(energy / 180, 1.5, 6)).add(a.set(0, rand(1.5, 3), 0)); t.w.set(rand(-20, 20), rand(-9, 9), rand(-20, 20)); t.back = 9; play('can', { at: p, volume: 1, far: 5 }); return; }
    t.on = false; t.back = 10;
    if (t.kind === 'bottle') { fx.burst(p, push, 16, 0x3f8a45, 0.03, 2, floor); play('glass', { at: p, volume: 1, far: 5 }); }
    if (t.kind === 'melon') { fx.burst(p, push, 12, 0xc5231f, 0.075, 3.4, floor); fx.burst(p, push, 9, 0x2f6b2a, 0.085, 2.8, floor); for (let i = 0; i < 9; i++) fx.smoke.add(p, { life: rand(0.3, 0.7), size: 0.08, grow: rand(0.3, 0.8), color: [0.55, 0.06, 0.05], alpha: 0.6, v: V(rand(-3, 3), rand(-1, 3), rand(-3, 3)).add(push) }); play('flesh', { at: p, volume: 1, far: 6, rate: 0.8 }); }
    if (t.kind === 'gas' || t.kind === 'barrel') { t.back = 14; this.game.blast(t.kind, p); }
  }
  blast(at, tnt) {
    if (!this.root) return; const R = 9 * Math.cbrt(tnt), way = p => a.subVectors(p, at).normalize().clone();
    for (const t of this.flats) if (b.set(t.x, t.y, t.z).distanceTo(at) < R && t.up > 0.4) { t.want = 0; t.back = t.mode === 'rack' ? 9e9 : 3; }
    for (const t of this.things) { const d = t.p.distanceTo(at); if (t.on && d < (t.kind === 'gas' || t.kind === 'barrel' ? R * 0.4 : R * 0.8)) { if (t.kind === 'gas' || t.kind === 'barrel') setTimeout(() => t.on && this.root && this.smash(t, way(t.p)), rand(60, 260)); else this.smash(t, way(t.p), 900); } }
    for (const t of this.clays) if (t.p.distanceTo(at) < R) this.breakClay(t, way(t.p));
  }

  // ---------- Every frame ----------
  update(dt) {
    if (!this.root) return; const g = this.game; this.sync(); this.press(dt);
    for (const h of Object.values(g.player.hands)) if (h.item?.type === 'carry' && !h.item.loot) { const o = h.item.shape; o.quaternion.copy(h.turn); o.position.copy(h.pos).sub(a.copy(rod(hold(`${h.item.id}.grip`, h.side), h.side)).applyQuaternion(o.quaternion));
      const f = h.item.fly; if (f) { f.t += dt; const k = Math.min(1, f.t / f.time), s = k * k * (3 - 2 * k); o.position.lerp(f.from, 1 - s); o.position.y += Math.sin(k * Math.PI) * 0.1; o.quaternion.slerp(q.identity(), 1 - s); if (k === 1) { h.item.fly = null; h.buzz(0.7, 40); play('magIn', { volume: 0.5, rate: 0.8 }); f.done(); } } }
    this.fetch(dt);
    if (this.auto && (this.nextClay -= dt) < 0) { this.throwClay(); this.nextClay = rand(3.2, 4.6); }
    for (const t of this.flats) {
      if (t.back > 0 && t.back < 1e9 && (t.back -= dt) <= 0) t.want = 1;
      if (t.mode === 'rise' && (t.wait -= dt) < 0) { t.want = t.want ? 0 : 1; t.wait = t.want ? rand(2.5, 4.5) : rand(1.5, 5); if (t.want) play('switch', { at: a.set(t.x, t.y, t.z), volume: 0.8, far: 6, rate: 0.6 }); }
      if (t.mode === 'move') { t.x += t.way * t.speed * dt; if (t.x > t.x1) t.way = -1; if (t.x < t.x0) t.way = 1; t.y = this.h(t.x, t.z); }
      const want = t.want ?? 1; if (want < t.up) { t.v += 14 * dt * (1.3 - t.up); t.up = Math.max(0, t.up - t.v * dt * 2); } else { t.v = 0; t.up = Math.min(1, t.up + dt * (t.mode === 'rise' ? 4.5 : 2.2)); }
      t.M.compose(a.set(t.x, t.y + (t.man ? 0.12 : 0), t.z), q.setFromEuler(new THREE.Euler(-(1 - t.up) * 1.5, t.yaw, 0, 'YXZ')), ONE); t.mesh.setMatrixAt(t.i, t.M);
    }
    const rack = this.flats.filter(t => t.mode === 'rack'); if (rack.every(t => t.up < 0.1) && !this.rackUp) this.rackUp = 2.5; if (this.rackUp && (this.rackUp -= dt) <= 0) { this.rackUp = 0; for (const t of rack) { t.want = 1; t.back = 0; } }
    this.manMesh.instanceMatrix.needsUpdate = this.plateMesh.instanceMatrix.needsUpdate = true;
    this.marks.forEach((k, i) => this.markMesh.setMatrixAt(i, m.multiplyMatrices(k.t.M, m2.makeTranslation(k.x, k.y, k.z)))); this.markMesh.count = this.marks.length; this.markMesh.instanceMatrix.needsUpdate = true;
    let n = 0; this.clays = this.clays.filter(t => { // a spinning disc sails: air lifts it as well as slowing it down
      if (t.gone || (t.age += dt) > 8) return false; const v = t.v.length(); t.v.multiplyScalar(1 - 0.0155 * v * dt); t.v.y += (Math.min(8.2, 0.021 * (t.v.x ** 2 + t.v.z ** 2)) - 9.81) * dt; t.p.addScaledVector(t.v, dt); t.spin += dt * 40; if (t.p.y < this.h(t.p.x, t.p.z) + 0.02) { g.fx.burst(t.p, a.set(0, 1, 0), 6, 0xff5a12, 0.03, 1, t.p.y); return false; }
      this.clayMesh.setMatrixAt(n++, m.compose(t.p, q.setFromUnitVectors(a.set(0, 1, 0), b.set(-t.v.x * 0.012, 1, -t.v.z * 0.012).normalize()), ONE)); return true;
    }); this.clayMesh.count = n; this.clayMesh.instanceMatrix.needsUpdate = true;
    for (const t of this.things) {
      if (t.back > 0 && (t.back -= dt) <= 0) this.stand(t);
      if (t.loose && t.on) { t.v.y -= 9.8 * dt; t.p.addScaledVector(t.v, dt); t.e.x += t.w.x * dt; t.e.z += t.w.z * dt; const f = this.h(t.p.x, t.p.z) + 0.035; if (t.p.y < f) { t.p.y = f; t.v.multiplyScalar(0.45); t.v.y *= -1; t.w.multiplyScalar(0.4); if (Math.abs(t.v.y) < 0.5) { t.loose = false; t.e.x = Math.PI / 2; t.e.z = 0; } } }
      const K = this.kinds[t.kind]; K.mesh.setMatrixAt(t.i, t.on ? m.compose(t.p, q.setFromEuler(t.e), ONE) : HID); K.mesh.instanceMatrix.needsUpdate = true;
    }
    if ((this.burn = (this.burn ?? 0) - dt) < 0) { this.burn = 0.07; for (const f of this.flares) g.fx.glow.add(f, { life: 0.12, size: rand(0.1, 0.22), color: [4, 0.8, 0.5] }); } // a lit flare by every tank sets off the leaking gas
    if (this.drill === 3) { const up = this.men.filter(m => !m.dead), next = up.find(m => m.calm); if (next && up.filter(m => !m.calm).length < SHOOT) { next.calm = false; next.drill = DRILLS[3]; next.path = []; } }
    for (const x of [...this.men]) if (x.dead && (x.gone = (x.gone ?? 0) + dt) > 9) { this.men = this.men.filter(y => y !== x); g.squad.list = g.squad.list.filter(y => y !== x); x.root.removeFromParent(); if (this.drill) this.soldier(x.spot); }
  }
}
