// The vehicle yard at the training range: turrets by the firing line, a parking row, two helipads and a runway. Everything comes back after you wreck it
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { play, rand } from './core.js';
import { flat, painted, slabs } from './airport.js';
import { dash } from './field.js';
import { STRIP } from './strip.js';
import { park } from './rides.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), PADS = [[24, 34], [44, 34]], ROW = [21, 7, 26, 30]; // helipads, and the concrete under the parked cars: middle x, z, width, depth
const HERE = [ // what stands where, which way it faces, and its respawn button: x, z, and the side you read it from
  ['quad', 6.6, 0.2, 0, 8.7, 2.1, 0], ['post', 9.45, -4.3, 0, 10.4, -2.9, 0], ['jeep', 14, -0.6, -90, 11.6, 0.6, -90], ['gunjeep', 14, 2.8, -90, 11.6, 4, -90], ['bike', 13, 6, -90, 11.6, 6.6, -90], ['bike', 13, 8, -90, 11.6, 8.6, -90], ['tank', 16, 12.2, -90, 11.4, 12.2, -90], ['t90', 16, 17.4, -90, 11.4, 17.4, -90],
  ['huey', ...PADS[0], 0, PADS[0][0] + 3.4, PADS[0][1] - 4.6, 180], ['apache', ...PADS[1], 0, PADS[1][0] + 3.4, PADS[1][1] - 4.6, 180], ['p40', STRIP.x + 6.6, STRIP.z1 - 14, 0, STRIP.x + 13.4, STRIP.z1 - 12, 90], ['bf109', STRIP.x - 6.6, STRIP.z1 - 14, 0, STRIP.x - 0.1, STRIP.z1 - 8, 0]];
const HULKS = [['jeep', -13, -95], ['jeep', 17, -150], ['jeep', -20, -240], ['t90', 40, -170], ['t90', -52, -190], ['t90', 30, -290]]; // empty, to shoot at
export const STOPS = [['Turrets', 7.9, 3.6, 20], ['Cars and tank', 9.5, 5.5, -90], ['Helicopters', 32, 26, 180], ['Planes', STRIP.x + 1, STRIP.z1 - 5, 0]]; // where the menu can put you, and which way you look

export class Yard {
  constructor(game) { this.game = game; this.list = []; this.group = new THREE.Group(); }
  async build() {
    const g = this.game, G = this.group, H = g.world.map.height, { x, z0, z1, wide } = STRIP; g.scene.add(G);
    await slabs(G, wide, z1 - z0, x, (z0 + z1) / 2, 0.03); await slabs(G, ROW[2], ROW[3], ROW[0], ROW[1], 0.03); for (const [px, pz] of PADS) await slabs(G, 17, 17, px, pz, 0.03);
    const white = [], y = 0.045; for (let z = z0 + 30; z < z1 - 40; z += 24) white.push(flat(0.45, 12, x, z, y)); for (const s of [-1, 1]) white.push(flat(0.45, z1 - z0, x + s * (wide / 2 - 0.8), (z0 + z1) / 2, y)); for (const z of [z0 + 12, z1 - 28]) for (let i = 0; i < 6; i++) white.push(flat(1.2, 12, x + (i - 2.5) * 2.4, z, y));
    for (const [px, pz] of PADS) white.push(new THREE.RingGeometry(6.2, 6.6, 56).rotateX(-Math.PI / 2).translate(px, y, pz), flat(0.6, 4.4, px - 1.4, pz, y), flat(0.6, 4.4, px + 1.4, pz, y), flat(2.4, 0.6, px, pz, y));
    painted(G, mergeGeometries(white), { color: 0xd6d6cf });
    this.sign('TURRETS', 'Sit down or grab the handles', 9.2, -1.9, -40); this.sign('VEHICLES', 'Grab one to get in', 19.6, -2.6, -62); this.sign('HELICOPTERS', 'Grab the door to get in', 15.5, 25.5, 205); this.sign('RUNWAY', 'Full power, pull up at 90 mph', x + 17.5, z1 - 6, 120);
    this.buttons(); for (const [kind, px, pz, turn, bx, bz] of HERE) await this.put({ kind, x: px, z: pz, turn, button: V(bx, H(bx, bz) + 1.02, bz) }); for (const [kind, px, pz] of HULKS) await this.put({ kind, x: px, z: pz, hulk: true });
  }
  async put(h) { h.r = await park(this.game, h.kind, h.x, h.z, h.turn ?? rand(360)); h.t = 0; if (!this.list.includes(h)) this.list.push(h); }
  async again(h) { const g = this.game, r = h.r; h.r = null; r.part.turret?.removeFromParent(); r.ring?.removeFromParent(); r.remove(); g.rides = g.rides.filter(k => k !== r); if (g.yard === this) await this.put(h); }
  buttons() { // a red button on a post next to everything: push it and yours is replaced by a new one
    const steel = [], red = [], word = [], c = document.createElement('canvas'); c.width = 256; c.height = 64; const k = c.getContext('2d'); k.fillStyle = '#1b2023'; k.fillRect(0, 0, 256, 64); k.fillStyle = '#f3efe0'; k.font = '700 46px system-ui, sans-serif'; k.textAlign = 'center'; k.fillText('RESPAWN', 128, 49, 240); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    for (const [, , , , x, z, turn] of HERE) { const y = this.game.world.map.height(x, z), set = (list, g, bend = 1) => { if (bend) g.rotateX(0.6).translate(0, 1, 0); list.push(g.rotateY(turn * Math.PI / 180).translate(x, y, z)); }; set(steel, new THREE.BoxGeometry(0.07, 1, 0.07).translate(0, 0.49, -0.02), 0); set(steel, new THREE.BoxGeometry(0.3, 0.04, 0.26).translate(0, -0.022, 0)); set(red, new THREE.CylinderGeometry(0.05, 0.055, 0.035, 24).translate(0, 0.017, -0.035)); set(word, new THREE.PlaneGeometry(0.26, 0.065).rotateX(-Math.PI / 2).translate(0, 0.002, 0.075)); }
    for (const [list, o] of [[steel, { color: 0x3a3b3a, metalness: 0.4 }], [red, { color: 0xc22a1c }], [word, { map: t }]]) { const m = new THREE.Mesh(mergeGeometries(list), new THREE.MeshStandardMaterial({ roughness: 0.6, ...o })); m.receiveShadow = true; this.group.add(m); }
  }
  press(h, who) { if (h.r && !h.r.mine) { play('click', { at: h.button, volume: 1 }); who?.buzz(0.7, 50); this.again(h); } }
  close(add) { for (const h of this.list) if (h.button && h.r && !h.r.mine) add('Respawn', h.button, 1.5, () => this.press(h), { now: true }); } // the phone's button
  update(dt) {
    for (const h of this.list) if (h.button) { const who = Object.values(this.game.player.hands).find(k => k.live && k.pos.distanceTo(h.button) < 0.13); if (who && !h.in) this.press(h, who); h.in = !!who; }
    for (const h of this.list) if (h.r?.wreck && (h.t += dt) > 12 && (h.button || this.game.player.feet.distanceTo(h.r.pos) > 15)) this.again(h);
  } // a new one comes a while after you wreck it
  reset() { for (const h of this.list) if (h.r && !h.r.mine && (h.r.wreck || !h.hulk && Math.hypot(h.r.pos.x - h.x, h.r.pos.z - h.z) > 1)) this.again(h); }
  visit(i) { const g = this.game, p = g.player, [, x, z, turn] = STOPS[i]; p.ride?.leave(true); p.chute = false; p.spawnAt({ x, y: g.world.map.height(x, z), z, turn }); }
  objective() { return this.game.player.ride || this.game.player.chute ? dash(this.game) : null; }
  sign(big, small, x, z, turn) { // a board on two posts, turned towards the firing line
    const c = document.createElement('canvas'); c.width = 1024; c.height = 384; const k = c.getContext('2d'); k.fillStyle = '#20301f'; k.fillRect(0, 0, 1024, 384); k.strokeStyle = '#e9e6d8'; k.lineWidth = 10; k.strokeRect(20, 20, 984, 344); k.textAlign = 'center'; k.fillStyle = '#f3efe0'; k.font = '800 138px system-ui, sans-serif'; k.fillText(big, 512, 190, 930); k.fillStyle = '#f0a23a'; k.font = '600 62px system-ui, sans-serif'; k.fillText(small, 512, 300, 930);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const o = new THREE.Group(), post = new THREE.MeshStandardMaterial({ color: 0x3a3b3a, roughness: 0.7, metalness: 0.4 });
    const back = new THREE.Mesh(mergeGeometries([new THREE.BoxGeometry(2.4, 0.9, 0.04).translate(0, 2.35, -0.025), ...[-1, 1].map(s => new THREE.BoxGeometry(0.08, 2.8, 0.08).translate(s * 0.95, 1.4, -0.09))]), post), face = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.9).translate(0, 2.35, 0), new THREE.MeshStandardMaterial({ map: t, roughness: 0.75 })); back.castShadow = true; o.add(back, face); o.position.set(x, this.game.world.map.height(x, z), z); o.rotation.y = turn * Math.PI / 180; this.group.add(o);
  }
  clear() { this.group.removeFromParent(); this.group.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); } }); }
}
