// The tutorial: teaches every feature on the range, one step at a time, and waits until you have done it
import * as THREE from 'three';
import { DEFAULT, WEAR, myRules, useRules } from './data.js';
import { play, clamp } from './core.js';
import { rod } from './hands.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), q = new THREE.Quaternion(), copy = o => JSON.parse(JSON.stringify(o));
const W = 1024, H = 700, SIZE = 0.66, FONT = 'system-ui, sans-serif', AMBER = '#f0a23a', INK = '#f1efe6', DIM = '#a7b0a6';

export class Tutorial {
  constructor(game) {
    this.game = game; this.kept = { kit: game.kit, wear: game.wear }; game.kit = copy(DEFAULT); game.wear = copy(WEAR); this.i = 0; this.buttons = [];
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; this.g = cv.getContext('2d'); this.map = new THREE.CanvasTexture(cv); this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 4;
    this.board = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE * H / W), new THREE.MeshBasicMaterial({ map: this.map, transparent: true, toneMapped: false, fog: false })); this.board.renderOrder = 12; this.board.frustumCulled = false; this.board.visible = false;
    this.arrow = new THREE.Mesh(mergeArrow(), new THREE.MeshBasicMaterial({ color: 0xffb02e, toneMapped: false, depthTest: false, transparent: true, opacity: 0.92 })); this.arrow.renderOrder = 18; this.arrow.visible = false; this.arrow.frustumCulled = false; game.scene.add(this.board, this.arrow);
    this.steps = this.lessons(); if (myRules().health === 'points') this.steps = this.steps.filter(x => x.s !== 'First aid'); // nothing to bandage when health comes in points
  }
  stop() { this.board.removeFromParent(); this.arrow.removeFromParent(); this.map.dispose(); Object.assign(this.game, this.kept); this.game.tutorial = null; useRules(null); }
  begin() { this.i = 0; this.enter(); }

  lessons() {
    const g = this.game, p = g.player, H2 = () => Object.values(p.hands), item = (type, f) => H2().find(h => h.item?.type === type && (!f || f(h.item)))?.item, gun = f => item('grip', i => !f || f(i.gun))?.gun, long = x => x.cat !== 'pistol', slot = n => () => p.slotPoint(n, V());
    const S = this, inGun = (part, f = long) => () => { const u = gun(f); return u && (part === 'mag' ? u.world(u.home, V()) : part === 'front' ? rod(p.supportAt(u, 'left'), 'left').applyMatrix4(u.group.matrixWorld) : u.point('c').clone()); };
    const shots = n => ({ on: () => { S.from = g.stats.shots; }, ok: () => g.stats.shots - S.from >= n }), hits = n => ({ on: () => { S.from = g.stats.hits; }, ok: () => g.stats.hits - S.from >= n, count: () => `${Math.min(n, g.stats.hits - S.from)} of ${n}` });
    const say = (s, t, d, key, o) => ({ s, t, d, key, ...o });
    return [
      say('Moving', 'Turn around', 'Push the right stick left or right. Turning your real body works too.', 'right.stick', { on: () => { S.turned = 0; S.yaw = p.bodyYaw; }, ok: () => { const d = p.bodyYaw - S.yaw; S.turned += Math.min(0.3, Math.abs(Math.atan2(Math.sin(d), Math.cos(d)))); S.yaw = p.bodyYaw; return S.turned > 1.2; } }),
      say('Moving', 'Walk', 'Push the left stick. You go the way you look.', 'left.stick', { on: () => { S.start = p.feet.clone(); }, ok: () => p.feet.distanceTo(S.start) > 1.6 }),
      say('Moving', 'Sprint', 'Push the left stick forward and click it in. Heavy gear and wounds slow you down.', 'left.stick', { on: () => { S.t = 0; }, ok: dt => (S.t += p.sprint ? dt : 0) > 0.6 }),
      say('Moving', 'Crouch for real', 'Bend your own knees until your head is below chest height. No button: your body is the control.', '', { ok: () => p.stance > 0 }),
      say('Rifle', 'Grab your rifle', 'It hangs on your chest. Reach your right hand to the arrow and hold the grip button.', 'right.grip', { on: () => S.home(), at: slot('primary'), ok: () => gun(long) }),
      say('Rifle', 'Second hand on the front', 'Put your left hand on the front of the rifle and hold its grip button. Two hands aim much steadier.', 'left.grip', { at: inGun('front'), ok: () => item('support') }),
      say('Rifle', 'Shoot the steel', 'Push the stock into your shoulder, look through the sight, squeeze the trigger. Hit any 2 targets.', 'right.trigger', hits(2)),
      say('Rifle', 'Fire switch: full auto', 'Press B on the gun hand. Watch the lever on the gun turn. Stop on AUTO.', 'right.b', { ok: () => gun(u => u.modeName === 'auto'), count: () => gun()?.modeName.toUpperCase() ?? '' }),
      say('Rifle', 'Fire a burst', 'Hold the trigger and feel it climb. Pull down and lean in.', 'right.trigger', shots(5)),
      say('Rifle', 'Safety on', 'Press B until it says SAFE. The trigger does nothing now.', 'right.b', { ok: () => gun(u => u.modeName === 'safe'), count: () => gun()?.modeName.toUpperCase() ?? '' }),
      say('Rifle', 'Laser and light', 'With your left hand on the front, pull the LEFT trigger. Again: light, both, off.', 'left.trigger', { ok: () => gun(u => u.lamp > 0) }),
      say('Reload', 'Drop the magazine', 'Press A on the gun hand.', 'right.a', { on: () => { const u = gun(long); if (u) { u.mode = 1; } }, ok: () => gun(u => u.mag === null) }),
      say('Reload', 'Take a full one', 'Left hand to your chest pouch, hold grip. Look at it: you can see the rounds. An empty one has none.', 'left.grip', { at: slot('rifleMag'), ok: () => item('mag') }),
      say('Reload', 'Push it in', 'Bring it up into the gun until it clicks.', '', { at: inGun('mag'), ok: () => gun(u => long(u) && u.mag > 0) }),
      say('Reload', 'Pull the bolt back', 'The gun is empty now. Grab the charging handle with your left hand, pull it all the way back and let go.', 'left.grip', { on: () => { const u = gun(long); if (u) { u.chamber = null; u.locked = true; } }, at: inGun('bolt'), ok: () => gun(u => long(u) && u.chamber === 'live') }),
      say('Jam', 'Clear a stuck shell', 'Sometimes a shell gets stuck or a round is bad: you pull the trigger and nothing happens. Same cure: pull the bolt all the way back and let go.', 'left.grip', { on: () => { const u = gun(long); if (u) { u.chamber = null; u.stuck = true; } }, at: inGun('bolt'), ok: () => gun(u => long(u) && u.chamber === 'live') }),
      say('Pistol', 'Let go of the rifle, draw the pistol', 'Let go of the grip buttons. The rifle swings back to your chest. The pistol is on your right hip.', 'right.grip', { at: slot('side'), ok: () => gun(u => !long(u)) }),
      say('Pistol', 'Hit the falling plates', 'Six white plates, left of the middle. Hit 2 of anything.', 'right.trigger', { ...hits(2), at: () => V(-3.4, 1.7, -7.6) }),
      say('Pistol', 'Reload it', 'A drops the magazine. New ones are on the left of your belt.', 'right.a', { on: () => { S.did = false; }, at: () => gun(u => !long(u))?.mag === null ? item('mag') ? inGun('mag', u => !long(u))() : p.slotPoint('pistolMag', V()) : null, ok: () => { const u = gun(x => !long(x)); if (u?.mag === null) S.did = true; return S.did && u?.mag > 0; } }),
      say('Pistol', 'Pull the slide', 'Grab the back of the slide with your left hand, pull it back, let go.', 'left.grip', { on: () => { const u = gun(x => !long(x)); if (u) { u.chamber = null; u.locked = true; } }, at: inGun('bolt', u => !long(u)), ok: () => gun(u => !long(u) && u.chamber === 'live') }),
      say('Sniper', 'Take the sniper rifle', 'Let go of the pistol. Reach over your right shoulder and hold grip.', 'right.grip', { at: slot('back'), ok: () => gun(u => u.lens) }),
      say('Sniper', 'Look through the scope', 'Bring it to your eye. Right stick up and down zooms.', 'right.stick', { ok: () => p.scoping }),
      say('Sniper', 'Lie down and use the legs', 'Really lie down, or use a box or the ammo crate. Set the front of the gun on it: the legs fold out and the gun turns around them.', '', { ok: () => gun(u => u.rest) }),
      say('Sniper', 'Shoot, then work the bolt', 'Fire. Then grab the bolt handle: up, back, forward. Every shot needs it.', 'right.trigger', { on: () => { S.did = false; }, at: () => S.did ? inGun('bolt')() : null, ok: () => { const u = gun(x => x.lens); if (u?.chamber === 'spent' || u && !u.chamber) S.did = true; return S.did && u?.chamber === 'live'; } }),
      say('Sniper', 'Set the distance', 'Far targets need it. With the left hand on the gun, press X or Y: 100 m less or more. Your wrist shows it. The blue arrow is the wind: it pushes the bullet that way.', 'left.b', { on: () => { S.zero = gun(u => u.lens)?.zero; }, ok: () => { const z = gun(u => u.lens)?.zero; return z !== undefined && S.zero !== undefined && z !== S.zero; } }),
      say('Grenades', 'Take a grenade', 'Let go of the gun. A frag hangs on the left of your chest. Hold grip.', 'left.grip', { on: () => { p.wear.bombs.bomb2Kind = 'frag'; }, at: slot('bomb2'), ok: () => item('bomb') }),
      say('Grenades', 'Pull the pin and throw', 'Trigger pulls the pin. Swing your arm and let go of grip. It goes off 4 to 5 seconds later. Throw it far and get low.', 'right.trigger', { on: () => { S.did = false; }, ok: () => { if (p.loose.some(e => e.bomb && e.fuse)) S.did = true; return S.did && !p.loose.some(e => e.bomb && e.fuse); } }),
      say('Grenades', 'Breaching charge', 'Take a breaching charge from the wall of weapons on your left. Stick it on something and let go.', 'right.grip', { on: () => { p.wear.bombs.bomb1Kind = 'c4'; }, at: () => item('bomb', i => i.kind === 'c4') ? null : g.range?.shelf.find(s => s.kind === 'c4')?.at.clone(), ok: () => p.charges > 0 }),
      say('Grenades', 'Set it off', 'Step back. Take the clicker from the right of your chest and pull the trigger.', 'right.trigger', { at: () => item('bomb', i => i.kind === 'clicker') ? null : p.slotPoint('bomb1', V()), ok: () => !p.charges }),
      say('Knife', 'Draw the knife', 'Left hip. Hold grip.', 'left.grip', { on: () => { p.wear.bombs.bomb1Kind = 'flash'; }, at: slot('knife'), ok: () => item('knife') }),
      say('Knife', 'Flip it', 'Press B or Y. Point up: slash. Point down: stab.', 'left.b', { ok: () => item('knife', i => i.reverse) }),
      say('Knife', 'Use it', 'Walk up to the soldier and pull the trigger, or swing your real arm. From behind on someone who has not seen you, it is one silent kill.', 'left.trigger', { on: () => { if (!S.man || S.man.dead) S.man = g.range?.soldier([1.6, -2.4], true); }, at: () => S.man && !S.man.dead ? S.man.pos.clone().setY(S.man.pos.y + 2.2) : null, ok: () => S.man?.dead || S.man?.body.wounds.length }),
      say('Their guns', 'Pick up his rifle', 'Bend down, reach for it and hold grip. It works with any gun on the ground.', 'right.grip', { on: () => { S.home(); if (!S.man) S.man = g.range?.soldier([1.6, -2.4], true); S.man?.dropGun(); }, at: () => S.man?.gunFall && !S.man.gunTaken ? S.man.gunFall.p.clone().setY(S.man.gunFall.p.y + 0.15) : null, ok: () => gun(u => u.slot.startsWith('hand')) }),
      say('Their guns', 'Sling it', 'Let go at your chest or your right shoulder. The gun that was there falls. Let go anywhere else and you drop this one. Spare magazines are on his belt.', 'right.grip', { at: slot('primary'), ok: () => S.man?.gunTaken && !Object.keys(p.guns).some(k => k.startsWith('hand')) }),
      say('First aid', 'You are hit', 'A bullet in your left thigh. Let go of everything and tap Y or B to see your body.', 'right.b', { on: () => { p.view = false; p.life.limbs.leftLeg.hurt = 0.4; p.life.add({ part: 'thigh', side: 'left', bleed: 9, start: 9 }, 0.2, {}); p.jolt = 0.5; play('flesh', { volume: 1 }); }, ok: () => p.view }),
      say('First aid', 'Stop the bleeding', 'Hold Y or B. Your hands do the work. Let go to pause, hold again to carry on.', 'right.b', { ok: dt => { const w = p.life.wounds, h = H2().find(x => x.treat); if (h) h.treat.t += dt * 2, p.life.progress[h.treat.job.key] = (p.life.progress[h.treat.job.key] ?? 0) + dt * 2; return !w.some(x => !x.treated); } }), // three times faster than real here
      say('Weapon wall', 'Pick any gun', 'They hang on the wall to your left. Point at one, squeeze the grip button and it flies to your hand. Or walk up and grab it.', 'right.grip', { on: () => { p.view = false; p.life = new p.life.constructor(p.wear, 1.25); S.had = Object.values(g.kit).map(k => k?.id).join(); }, at: () => { const w = g.range?.wall.akm; return w && V(w.grip.x + 0.1, w.grip.y + 0.25, w.grip.z); }, ok: () => Object.values(g.kit).map(k => k?.id).join() !== S.had && gun() }),
      say('Weapon wall', 'Hang it back', 'Hold it close to the wall and let go. Guns you let go of anywhere else go back on your body.', 'right.grip', { on: () => { S.n = Object.values(g.kit).filter(Boolean).length; }, ok: () => Object.values(g.kit).filter(Boolean).length < S.n }),
      say('Night vision', 'Goggles down', 'They sit on your helmet. Put an empty hand on your forehead and squeeze grip. By day they are blinding. In the dark they show everything.', 'right.grip', { on: () => S.home(), at: () => g.goggles.at(V()), ok: () => g.goggles.on }),
      say('Night vision', 'Goggles up', 'Same again. While they are down, your light and laser are infrared: only you can see them.', 'right.grip', { at: () => g.goggles.at(V()), ok: () => !g.goggles.on }),
      say('Range', 'Throw a clay', 'Push the orange button on the box with your hand. Then try them with a shotgun.', '', { on: () => { S.n = g.range?.score.thrown; }, at: () => g.range?.knobs[0].o.getWorldPosition(V()).add(a.set(0, 0.06, 0)), ok: () => g.range?.score.thrown > S.n }),
      say('Menu', 'Open the menu', 'Press the button with three lines on the left controller. If your headset keeps that button for itself, press A or X with empty hands. Then pick Resume.', 'left.menu', { on: () => { S.did = false; }, ok: () => { if (g.ui.open) S.did = true; return S.did && !g.ui.open; } }),
    ];
  }
  home() { const p = this.game.player; for (const h of Object.values(p.hands)) if (h.item) p.letGo(h); }
  get step() { return this.steps[this.i]; }
  enter() { this.doneAt = 0; this.step.on?.(); this.draw(); }
  next(skipSection) {
    const s = this.step.s; do this.i++; while (skipSection && this.step?.s === s);
    if (!this.step) { localStorage.setItem('shooter-tutorial', 'done'); const g = this.game; g.ui.say('Tutorial complete', 'You know everything. Pick a mission', 4); this.i = this.steps.length - 1; this.over = true; this.board.visible = this.arrow.visible = false; setTimeout(() => g.tutorial === this && g.ui.show('missions'), 1500); return; }
    this.enter();
  }
  draw() {
    const g = this.g, s = this.step, all = [...new Set(this.steps.map(x => x.s))], done = !!this.doneAt; this.buttons = []; g.clearRect(0, 0, W, H); g.fillStyle = '#1d2420f5'; g.beginPath(); g.roundRect(0, 0, W, H, 30); g.fill(); g.textAlign = 'left';
    all.forEach((n, k) => { const w = (W - 80) / all.length, at = all.indexOf(s.s); g.fillStyle = k < at ? '#6b7a6d' : k === at ? AMBER : '#38433b'; g.fillRect(40 + k * w, 34, w - 8, 10); });
    const mine = this.steps.filter(x => x.s === s.s); g.fillStyle = AMBER; g.font = `700 32px ${FONT}`; g.fillText(`${s.s}  ${mine.indexOf(s) + 1}/${mine.length}`, 40, 92); g.fillStyle = done ? '#7fd08a' : INK; g.font = `700 54px ${FONT}`; g.fillText(done ? 'Good' : s.t, 40, 164, 900);
    g.fillStyle = INK; g.font = `400 35px ${FONT}`; const wide = s.key ? 600 : 920; let line = '', y = 226; for (const w of s.d.split(' ')) { if (g.measureText(line + w).width > wide) { g.fillText(line, 40, y); line = ''; y += 46; } line += w + ' '; } g.fillText(line, 40, y);
    if (s.count) { g.fillStyle = AMBER; g.font = `700 44px ${FONT}`; g.fillText(this.shown = s.count(), 40, y + 70); }
    if (s.key) this.pad(g, 800, 370, ...s.key.split('.'));
    [['Skip step', () => this.next()], [`Skip ${s.s.toLowerCase()}`, () => this.next(true)], ['Quit', () => { this.game.ui.show('missions'); }]].forEach(([t, act], k) => { const x = 40 + k * 318, w = 302, yy = 580; g.fillStyle = this.over_ === k ? '#5a685d' : '#38433b'; g.beginPath(); g.roundRect(x, yy, w, 84, 14); g.fill(); g.fillStyle = INK; g.textAlign = 'center'; g.font = `600 33px ${FONT}`; g.fillText(t, x + w / 2, yy + 54, w - 20); g.textAlign = 'left'; this.buttons.push({ x, y: yy, w, h: 84, act }); });
    this.map.needsUpdate = true;
  }
  pad(g, x, y, side, key) { // a drawing of the controller with the right button lit up
    const k = side === 'left' ? -1 : 1, on = n => key === n ? AMBER : '#4a574d', dot = (dx, dy, r, n, t) => { g.fillStyle = on(n); g.beginPath(); g.arc(x + dx * k, y + dy, r, 0, 7); g.fill(); if (t) { g.fillStyle = key === n ? '#191d1a' : INK; g.font = `700 24px ${FONT}`; g.textAlign = 'center'; g.fillText(t, x + dx * k, y + dy + 9); } };
    g.fillStyle = on('trigger'); g.beginPath(); g.roundRect(x - 34 - 18 * k, y - 172, 68, 52, 18); g.fill(); g.fillStyle = on('grip'); g.beginPath(); g.roundRect(x - 104 * k - 17, y - 8, 34, 88, 14); g.fill();
    g.fillStyle = '#2f3932'; g.beginPath(); g.roundRect(x - 92, y - 134, 184, 170, 74); g.fill(); g.beginPath(); g.roundRect(x - 44, y - 20, 88, 170, 38); g.fill();
    dot(-34, -52, 32, 'stick'); dot(34, -78, 21, 'b', k > 0 ? 'B' : 'Y'); dot(38, -24, 21, 'a', k > 0 ? 'A' : 'X'); if (k < 0) dot(-2, 12, 15, 'menu', '≡');
    g.fillStyle = AMBER; g.font = `700 29px ${FONT}`; g.textAlign = 'center'; const names = { trigger: 'trigger', grip: 'grip button', stick: 'stick', a: k > 0 ? 'A' : 'X', b: k > 0 ? 'B' : 'Y', menu: 'menu button' }; g.fillText(`${side === 'left' ? 'Left' : 'Right'} ${names[key]}`, x, y + 188); g.textAlign = 'left';
  }
  update(dt) {
    const g = this.game, p = g.player, B = this.board; if (this.over) return; const s = this.step;
    B.visible = !g.ui.flat && !g.ui.open; if (!B.visible) { this.arrow.visible = false; }
    if (this.doneAt) { if (g.time > this.doneAt) this.next(); } else if (s.ok(dt)) { this.doneAt = g.time + 0.9; play('magIn', { volume: 0.7, rate: 1.4 }); for (const h of Object.values(p.hands)) h.buzz(0.3, 60); this.draw(); } else if (s.count && s.count() !== this.shown) this.draw();
    if (!B.visible) return;
    // the board waits ahead of you, a little to the left, and only moves when you turn or walk away from it
    this.base ??= V(99); const yaw = new THREE.Euler().setFromQuaternion(p.eyes.getWorldQuaternion(q), 'YXZ').y, off = this.yawAt === undefined ? 9 : Math.abs(Math.atan2(Math.sin(yaw - this.yawAt), Math.cos(yaw - this.yawAt))); if (off > 0.9 || this.move > 0 && off > 0.06 || this.base.distanceTo(p.head) > 0.45) { this.yawAt = yaw; this.base.copy(p.head); this.move = 1; } else if (off <= 0.06) this.move = 0;
    const side = this.yawAt + 0.62; a.set(-Math.sin(side) * 0.74, -0.16, -Math.cos(side) * 0.74).add(this.base); if (B.userData.on) B.position.lerp(a, Math.min(1, dt * 5)); else B.position.copy(a); B.userData.on = true; B.rotation.set(-0.16, Math.atan2(p.head.x - B.position.x, p.head.z - B.position.z), 0, 'YXZ'); B.updateMatrixWorld(true);
    const at = !this.doneAt && s.at?.(); this.arrow.visible = !!at; if (at) { this.arrow.position.copy(at); this.arrow.position.y += 0.05 + Math.abs(Math.sin(g.time * 4)) * 0.04; this.arrow.scale.setScalar(clamp(at.distanceTo(p.head) * 0.9, 0.55, 6)); this.arrow.rotation.y = g.time * 2; }
    // press a button by touching it, or point an empty hand at it and pull the trigger
    let hot = -1; for (const h of Object.values(p.hands)) {
      if (!h.live) continue; const find = v => this.buttons.findIndex(k => { const x = (v.x / SIZE + 0.5) * W, y = (0.5 - v.y / (SIZE * H / W)) * H; return x > k.x && x < k.x + k.w && y > k.y && y < k.y + k.h; });
      B.worldToLocal(a.copy(h.pos).addScaledVector(b.set(0, 0, -1).applyQuaternion(h.aimQ), 0.08)); const touch = a.z < 0.02 && a.z > -0.12 ? find(a) : -1;
      if (touch >= 0 && h.poke !== touch) { h.poke = touch; h.buzz(0.6, 40); play('click', { volume: 0.7 }); this.buttons[touch].act(); return; } if (touch < 0) h.poke = -1;
      if (h.item) continue; const o = B.worldToLocal(h.pos.clone()), d = B.worldToLocal(h.pos.clone().add(b.set(0, 0, -1).applyQuaternion(h.aimQ))).sub(o), t = -o.z / d.z; if (t > 0 && t < 3) { const i = find(o.addScaledVector(d, t)); if (i >= 0) { hot = i; if (h.pressed(0)) { play('click', { volume: 0.7 }); this.buttons[i].act(); return; } } }
    }
    if (hot !== this.over_) { this.over_ = hot; this.draw(); }
  }
}
function mergeArrow() { return new THREE.LatheGeometry([[0, 0], [0.035, 0.05], [0.014, 0.05], [0.014, 0.12], [0, 0.12]].map(p => new THREE.Vector2(...p)), 12); }
