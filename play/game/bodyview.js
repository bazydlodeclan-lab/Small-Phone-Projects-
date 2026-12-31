// The turning 3D model of you: shows your gear, wounds, blood and what to treat next
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { load, clamp } from './core.js';
import { RULES } from './data.js';
import { ITEMS, NAMES } from './body.js';
import { setTurn } from './enemies.js';

const V = () => new THREE.Vector3(), a = V(), b = V(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), junk = V(), AMBER = '#f0a23a', INK = '#f1efe6', DIM = '#9aa39a', FONT = 'system-ui, sans-serif';
const SPOT = { head: ['Head', 'HeadTop_End', 0.4], ear: ['Head', 'HeadTop_End', 0.4], jaw: ['Head', 'HeadTop_End', 0.1], face: ['Head', 'HeadTop_End', 0.4], scalp: ['Head', 'HeadTop_End', 0.85], side: ['Hips', 'Neck', 0.5], neck: ['Neck', 'Head', 0.4], heart: ['Spine1', 'Neck', 0.45], chest: ['Spine1', 'Neck', 0.5], belly: ['Hips', 'Spine1', 0.7], spine: ['Hips', 'Spine1', 0.7], pelvis: ['Hips', 'Spine', 0.1], thigh: ['UpLeg', 'Leg', 0.5], shin: ['Leg', 'Foot', 0.5], upperArm: ['Arm', 'ForeArm', 0.5], foreArm: ['ForeArm', 'Hand', 0.5] };

export class BodyView {
  constructor(game) { this.game = game; this.group = new THREE.Group(); this.group.visible = false; game.scene.add(this.group); this.marks = []; this.turn = 0; }
  async ready() {
    this.root = SkeletonUtils.clone((await load('enemy/you')).scene); this.bones = {};
    this.root.traverse(o => { if (o.isBone) this.bones[o.name] = o; if (o.isMesh) { o.frustumCulled = false; if (o.name === 'lod1') o.visible = false; } });
    this.root.updateMatrixWorld(true); const B = this.bones;
    for (const [s, k] of [['Left', 1], ['Right', -1]]) { B[s + 'Arm'].matrixWorld.decompose(junk, q2, b); setTurn(B[s + 'Arm'], q.setFromAxisAngle(a.set(0, 0, 1), -1.05 * k).multiply(q2)); }
    this.group.add(this.root); this.root.updateMatrixWorld(true);
    const wear = async (name, bone, y, z, scale) => { const o = (await load(`gear/${name}`)).scene.clone(true); o.scale.set(...scale); B[bone].getWorldPosition(o.position); o.position.x = 0; o.position.y += y; o.position.z += z; this.root.add(o); return o; };
    this.light = await wear('helmet', 'Head', 0.105, 0.045, [1.24, 1.12, 1.2]); this.heavy = await wear('helmet2', 'Head', 0.105, 0.05, [1.2, 1.12, 1.2]); this.duo = await wear('nvg2', 'Head', 0.17, 0.2, [1, 1, 1]); this.quad = await wear('nvg4', 'Head', 0.17, 0.2, [1, 1, 1]); this.vest = await wear('vest', 'Spine1', 0.1, -0.018, [1.24, 1, 1.28]); this.plates = await wear('plates', 'Spine1', 0.12, -0.02, [1.08, 1, 1.05]);
  }
  show(size, wear, place) {
    this.group.visible = true; this.group.scale.setScalar(size); this.group.position.copy(place); this.group.rotation.y = this.turn;
    this.light.visible = wear.helmet === 'light'; this.heavy.visible = wear.helmet === 'heavy'; this.duo.visible = wear.helmet !== 'none' && (wear.nvg === 'duo' || wear.nvg === 'thermal'); this.quad.visible = wear.helmet !== 'none' && wear.nvg === 'quad'; this.vest.visible = wear.vest === 'soft'; this.plates.visible = !/none|soft/.test(wear.vest);
  }
  mark(life, job, time) { // glowing dots where you are hit
    const list = life ? [...life.wounds.map(w => ({ ...w, hot: job?.w === w })), ...Object.entries(life.limbs).filter(([, l]) => l.broken).map(([k, l]) => ({ part: l.broken, side: k.startsWith('left') ? 'left' : 'right', bone: true, ok: l.splint, hot: job?.item === 'splint' }))] : [];
    while (this.marks.length < list.length) { const o = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, toneMapped: false })); o.renderOrder = 21; this.root.add(o); this.marks.push(o); }
    this.marks.forEach((o, i) => {
      const w = list[i]; o.visible = !!w; if (!w) return;
      const [n1, n2, t] = SPOT[w.part], S = w.side && w.part !== 'ear' && w.part !== 'neck' ? w.side[0].toUpperCase() + w.side.slice(1) : '', p = this.bones[S + n1].getWorldPosition(a).lerp(this.bones[S + n2].getWorldPosition(b), t); this.root.worldToLocal(p); if (w.part === 'ear') p.x += w.side === 'left' ? 0.09 : -0.09; if (w.part === 'face' || w.part === 'jaw') p.z += 0.09; if (w.part === 'side') p.x += 0.13; if (w.bone) p.y -= 0.06; o.position.copy(p);
      o.material.color.set(w.bone ? w.ok ? '#d8d2b0' : '#ffd23a' : w.treated ? '#6fd08a' : w.bleed > 0.35 ? '#ff2a1a' : '#b98a7a'); o.scale.setScalar((0.022 + Math.min(0.03, (w.bleed ?? 0) * 0.0012)) * (w.hot ? 1.35 + 0.3 * Math.sin(time * 7) : 1)); o.material.opacity = w.treated ? 0.75 : 0.9;
    });
  }
  text(g, W, H, p, job) {
    const L = p.life, line = (s, x, y, size, color, weight = 600) => { g.fillStyle = color; g.font = `${weight} ${size}px ${FONT}`; g.fillText(s, x, y, W - x - 16); };
    g.clearRect(0, 0, W, H); g.fillStyle = '#10150fd9'; g.beginPath(); g.roundRect(0, 0, W, H, 22); g.fill(); g.textAlign = 'left';
    if (L.hp !== undefined) { line(`Health ${Math.ceil(L.hp)}`, 24, 50, 36, L.hp > 50 ? '#c9f2c0' : L.hp > 25 ? AMBER : '#ff6a50'); line(`Armor ${Math.ceil(L.shield)}`, 300, 50, 32, INK); g.fillStyle = '#2b352d'; g.fillRect(24, 64, W - 48, 14); g.fillStyle = '#c2412f'; g.fillRect(24, 64, (W - 48) * L.hp / 100, 14); line(RULES.heal ? 'Stay out of the fire for 5 seconds and it comes back' : 'Dressings give back 50', 24, 116, 26, DIM); }
    const left = Math.round((1 - L.loss) * 100), secs = L.flow > 0.5 ? Math.max(0, (0.4 - L.loss) * 5800 / L.flow) : Infinity, air = L.wounds.some(w => w.open) ? (L.air - 0.35) * 240 / L.wounds.reduce((n, w) => n + (w.open ? w.leak : 0), 0) : Infinity, neck = L.wounds.some(w => w.part === 'neck' && w.bleed > 30 && !(w.pressed > 0)) ? 14 - L.starved : Infinity, end = Math.max(0, Math.min(secs, air, neck));
    if (L.hp === undefined) { line(`Blood ${left}%`, 24, 50, 36, left > 85 ? '#c9f2c0' : left > 70 ? AMBER : '#ff6a50'); line(`Pulse ${Math.round(L.pulse)}`, 300, 50, 32, INK); }
    if (L.hp === undefined) { g.fillStyle = '#2b352d'; g.fillRect(24, 64, W - 48, 14); g.fillStyle = left > 70 ? '#c2412f' : '#ff5a40'; g.fillRect(24, 64, (W - 48) * clamp((1 - L.loss - 0.5) * 2, 0, 1), 14); }
    if (L.hp === undefined) { line(end < 1200 ? `You pass out in ${Math.floor(end / 60)}:${String(Math.floor(end % 60)).padStart(2, '0')}` : L.wounds.length ? 'Bleeding is under control' : 'No wounds', 24, 116, 28, end < 90 ? '#ff6a50' : end < 1200 ? AMBER : '#c9f2c0'); }
    const jobs = L.jobs(); if (jobs.length) line(p.game.phone ? 'Hold Heal to treat' : 'Hold Y or B to treat. Trigger: next one', 24, 152, 22, DIM, 500);
    const start = Math.max(0, Math.min(jobs.indexOf(job), jobs.length - 3));
    jobs.slice(start, start + 3).forEach((j, i) => {
      const y = 170 + i * 66, on = j === job, k = L.done(j); g.fillStyle = on ? '#3b463c' : '#1b221c'; g.beginPath(); g.roundRect(18, y, W - 36, 58, 10); g.fill();
      if (k) { g.fillStyle = '#7a5a1f'; g.beginPath(); g.roundRect(18, y, (W - 36) * k, 58, 10); g.fill(); }
      line(`${ITEMS[j.item].name}${j.part ? ', ' + (j.side ? j.side + ' ' : '') + NAMES[j.part] : ''}`, 34, y + 37, 26, on ? INK : DIM); g.textAlign = 'right'; line2(g, k ? `${Math.round(k * 100)}%` : `${ITEMS[j.item].sec} s`, W - 34, y + 37, on ? AMBER : DIM); g.textAlign = 'left';
    });
    line(Object.keys(ITEMS).map(k => `${({ tourniquet: 'Tourniquet', seal: 'Seal', gauze: 'Gauze', bandage: 'Bandage', splint: 'Splint', pain: 'Painkiller' })[k]} ${L.supplies[k]}`).join('   '), 24, H - 18, 19, DIM, 500);
  }
}
const line2 = (g, s, x, y, c) => { g.fillStyle = c; g.font = `600 24px ${FONT}`; g.fillText(s, x, y); };
