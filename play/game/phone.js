// Playing on a phone. Thumbs on the glass move the same two hands the headset does, so guns, reloads, recoil and wounds are the same game
import * as THREE from 'three';
import { clamp, startAudio, hush } from './core.js';
import { BOMBS } from './data.js';
import { rod, hold } from './hands.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = (x = 0, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
const TALL = [1.65, 1.02, 0.42]; // eye height standing, crouching, lying
// Where the gun hand goes, seen from your eyes: right, up, back (metres), and how the gun is turned
const LOW = {
  long: { hip: [V(0.13, -0.2, -0.34), Q(0.01, 0.005, 0)], run: [V(0.12, -0.27, -0.32), Q(-0.55, 0.75, 0)], load: [V(0.1, -0.19, -0.38), Q(0.28, 0.12, -0.35)] },
  pistol: { hip: [V(0.085, -0.15, -0.44), Q(0, 0.003, 0)], run: [V(0.13, -0.27, -0.3), Q(-0.6, 0.2, 0)], load: [V(0.06, -0.12, -0.36), Q(0.35, 0.15, -0.3)] },
};
const REST = { left: V(-0.24, -0.5, -0.2), right: V(0.24, -0.5, -0.2) }, EMPTY = Q(-0.5, 0, 0), REACH = Q(0.5, 0, 0); // reaching like that keeps your elbow low, out of your view

const PAGE = `
<style>
  #pad { position: fixed; inset: 0; z-index: 2; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; font: 600 14px system-ui, sans-serif; color: #f1efe6; --l: env(safe-area-inset-left, 0px); --r: env(safe-area-inset-right, 0px); --b: env(safe-area-inset-bottom, 0px); }
  #pad button { all: unset; position: absolute; box-sizing: border-box; width: 56px; height: 56px; border-radius: 50%; background: #1d2420a6; border: 2px solid #f1efe64d; text-align: center; line-height: 1.1; display: grid; place-items: center; font: inherit; font-size: 13px; touch-action: none; }
  #pad button.on { background: #f0a23a; color: #191d1a; border-color: #f0a23a; } #pad button[hidden] { display: none; }
  #pad .fire { width: 84px; height: 84px; font-size: 16px; } #pad .aim { width: 68px; height: 68px; font-size: 15px; }
  #pad .use { width: auto; height: 48px; padding: 0 20px; border-radius: 24px; left: 50%; transform: translateX(-50%); bottom: calc(20% + var(--b)); font-size: 16px; background: #f0a23a; color: #191d1a; border: 0; white-space: nowrap; }
  #stick { position: absolute; width: 124px; height: 124px; margin: -62px; border-radius: 50%; border: 2px solid #f1efe64d; background: #1d242066; pointer-events: none; } #stick i { position: absolute; inset: 36px; border-radius: 50%; background: #f1efe6b3; } #stick.run { border-color: #f0a23a; }
  #dot { position: absolute; left: 50%; top: 50%; width: 5px; height: 5px; margin: -2.5px; border-radius: 50%; background: #f1efe6; box-shadow: 0 0 2px #000; pointer-events: none; }
  #pad canvas { position: absolute; left: calc(12px + var(--l)); top: 10px; width: 154px; height: 120px; opacity: .85; pointer-events: none; }
  #pad.menu > :not(#turn) { display: none; }
  #turn { display: none; position: absolute; inset: 0; background: #1d2420; place-items: center; font-size: 24px; text-align: center; padding: 24px; } @media (orientation: portrait) { #pad #turn { display: grid; } }
</style>
<div id="stick"><i></i></div><div id="dot"></div>
<button data-do="menu" style="top:10px;right:calc(12px + var(--r))">Menu</button>
<button data-do="light" style="top:10px;right:calc(76px + var(--r))">Light</button>
<button data-do="mode" style="top:10px;right:calc(140px + var(--r))">Semi</button>
<button data-do="goggles" style="top:10px;right:calc(204px + var(--r))">Night vision</button>
<button data-do="viewer" style="top:74px;right:calc(12px + var(--r))">Viewer</button>
<button data-do="near" style="top:10px;right:calc(332px + var(--r))">Zoom out</button>
<button data-do="far" style="top:10px;right:calc(268px + var(--r))">Zoom in</button>
<button data-do="fire" class="fire" style="right:calc(86px + var(--r));bottom:calc(60px + var(--b))">Fire</button>
<button data-do="aim" class="aim" style="right:calc(12px + var(--r));bottom:calc(136px + var(--b))">Aim</button>
<button data-do="load" style="right:calc(12px + var(--r));bottom:calc(68px + var(--b))">Reload</button>
<button data-do="low" style="right:calc(22px + var(--r));bottom:calc(6px + var(--b))">Crouch</button>
<button data-do="swap" style="right:calc(178px + var(--r));bottom:calc(20px + var(--b))">Pistol</button>
<button data-do="bomb1" style="right:calc(178px + var(--r));bottom:calc(84px + var(--b))">Flash</button>
<button data-do="bomb2" style="right:calc(150px + var(--r));bottom:calc(144px + var(--b))">Frag</button>
<button data-do="knife" style="right:calc(86px + var(--r));bottom:calc(152px + var(--b))">Knife</button>
<button data-do="heal" style="left:calc(12px + var(--l));top:138px">Heal</button>
<button data-do="team" style="left:calc(12px + var(--l));top:192px" hidden>Team</button>
<button data-do="use" class="use" hidden></button>
<div id="turn">Turn your phone sideways</div>`;

export class Phone {
  constructor(game) {
    this.game = game; this.yaw = this.pitch = 0; this.aiming = 0; this.tall = TALL[0]; this.low = 0; this.want = 'primary'; this.moveBy = [0, 0]; this.touch = {}; this.down = {}; this.job = null; this.rest = 0; this.kick = 0;
    this.base = Q(); this.side = {};
    const X = game.renderer.xr;
    ['left', 'right'].forEach((side, i) => {
      const pad = { buttons: Array.from({ length: 8 }, () => ({ pressed: false, touched: false, value: 0 })), axes: [0, 0, 0, 0], hapticActuators: [{ pulse: (k, ms) => { if (k > 0.45) navigator.vibrate?.(Math.min(ms, 40)); } }] };
      const ray = X.getController(i), grip = X.getControllerGrip(i); ray.matrixAutoUpdate = grip.matrixAutoUpdate = true;
      this.side[side] = { pad, ray, grip, p: REST[side].clone(), q: EMPTY.clone(), go: null, pull: 0 }; ray.dispatchEvent({ type: 'connected', data: { handedness: side, gamepad: pad } });
    });
    game.player.told = Object.fromEntries(Object.keys(BOMBS).map(k => [k, true])); // those hints are about headset buttons
    this.page();
    addEventListener('resize', () => this.fit()); this.fit();
    document.addEventListener('visibilitychange', () => { hush(document.hidden); if (document.hidden && !game.ui.open && !game.loading) game.ui.show('missions'); });
  }
  fit() { const c = this.game.camera; c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); this.game.renderer.setSize(innerWidth, innerHeight); }

  // ---------- Thumbs ----------
  page() {
    const el = this.el = document.createElement('div'); el.id = 'pad'; el.innerHTML = PAGE; el.append(this.game.ui.wrist.g.canvas); document.body.append(el);
    this.b = Object.fromEntries([...el.querySelectorAll('button')].map(b => [b.dataset.do, b])); this.stick = el.querySelector('#stick'); this.dot = el.querySelector('#dot');
    addEventListener('pointerdown', e => {
      if (!el.contains(e.target) && e.target !== this.game.renderer.domElement) return; e.preventDefault(); const game = this.game;
      if (game.ui.open) return this.tap(e.clientX, e.clientY);
      const does = e.target.closest?.('button')?.dataset.do, t = this.touch[e.pointerId] = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, does };
      if (does) { this.b[does].classList.add('on'); this.down[does] = true; this[`do_${does}`]?.(); } else t.move = e.clientX < innerWidth * 0.42 && !Object.values(this.touch).some(o => o.move);
    }, { passive: false });
    addEventListener('pointermove', e => {
      const t = this.touch[e.pointerId]; if (!t) return; const dx = e.clientX - t.x, dy = e.clientY - t.y; t.x = e.clientX; t.y = e.clientY;
      if (t.move) { // the stick follows your thumb. Push it far forward to run
        let x = (t.x - t.x0) / 52, y = (t.y - t.y0) / 52; const l = Math.hypot(x, y), k = l > 1 ? 1 / l : 1; this.moveBy = [x * k, y * k]; this.run = y < -1.35 && Math.abs(x) < -y;
      } else if (!t.does || t.does === 'fire' || t.does === 'aim') { const s = 0.0042 * (this.game.player.settings.turn / 110) * this.game.camera.fov / 62 / (this.scoped ? 0.5 * this.game.player.scoping.zoom : 1); this.yaw -= dx * s; this.pitch = clamp(this.pitch - dy * s, -1.45, 1.45); }
    });
    const up = e => { const t = this.touch[e.pointerId]; if (!t) return; delete this.touch[e.pointerId]; if (t.move) { this.moveBy = [0, 0]; this.run = false; } if (t.does) { this.down[t.does] = false; if (t.does !== 'aim') this.b[t.does].classList.remove('on'); } };
    addEventListener('pointerup', up); addEventListener('pointercancel', up); for (const k of ['contextmenu', 'gesturestart', 'dblclick']) addEventListener(k, e => e.preventDefault());
  }
  tap(x, y) { // a finger on the menu
    const ui = this.game.ui, m = ui.main.mesh, g = m.geometry.parameters, c = ui.main.g.canvas, ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), this.game.camera);
    const hit = ray.intersectObject(m)[0]; if (!hit) return; const l = m.worldToLocal(hit.point), u = (l.x / g.width + 0.5) * c.width, v = (0.5 - l.y / g.height) * c.height, b = ui.buttons.find(k => u > k.x && u < k.x + k.w && v > k.y && v < k.y + k.h);
    if (b?.act) { startAudio(); b.act(); if (ui.open) ui.draw(); }
  }
  do_menu() { this.game.ui.show('missions'); }
  do_aim() { if (this.game.player.ride) return; this.aim = !this.aim; this.b.aim.classList.toggle('on', this.aim); }
  do_low() { const r = this.game.player.ride; if (r) { if (!r.K.air) this.near = !this.near; return; } this.low = (this.low + 1) % 3; }
  do_load() { if (this.gun?.needsMag() || this.gun && this.gun.mag < this.gun.cap) this.start(this.reload()); }
  do_mode() { if (this.gun) this.tapButton('right', 5); }
  do_light() { if (this.game.player.hands.left.item?.type === 'support') this.tapButton('left', 0); }
  do_viewer() { if (!this.spy && this.job) return; this.spy = !this.spy; if (this.spy) { this.aim = false; this.start(this.viewer()); } }
  do_goggles() { this.start(this.goggles()); }
  do_swap() { const r = this.game.player.ride; if (r) { if (r.K.file && r.K.gun) r.mount(r.seat === 'gun' ? 'drive' : 'gun'); return; } const s = ['primary', 'side', 'back'].filter(k => this.game.player.guns[k]); this.want = s[(s.indexOf(this.want) + 1) % s.length]; this.aim = false; }
  do_bomb1() { this.start(this.bomb('bomb1')); }
  do_bomb2() { this.start(this.bomb('bomb2')); }
  do_knife() { this.start(this.knife()); }
  do_heal() { this.start(this.heal()); }
  do_use() { if (this.close) this.start(this.use(this.close)); }

  // ---------- Things the hands do, one after the other ----------
  start(job) { if (!this.job && !this.game.player.dead) this.job = { it: job, wait: 0 }; }
  press(side, i, on) { const b = this.side[side].pad.buttons[i]; b.pressed = b.touched = on; b.value = +on; }
  tapButton(side, i) { this.press(side, i, true); this.taps = [...this.taps ?? [], [side, i, 2]]; }
  step(dt) {
    this.taps = (this.taps ?? []).filter(t => { if (--t[2]) return true; this.press(t[0], t[1], false); return false; });
    const J = this.job; if (!J) return; J.t = (J.t ?? 0) + dt;
    if (typeof J.until === 'function' ? !J.until() && J.t < 1.6 : J.t < (J.until ?? 0)) return; // wait for a time or for something to happen
    const n = J.it.next(); J.t = 0; J.until = n.value; if (n.done) this.job = null;
  }
  *to(side, spot, near = 0.02) { this.side[side].go = spot; yield () => this.off(side) < near; }
  *grab(side, spot) { yield* this.to(side, spot); this.press(side, 1, true); yield 0.03; }
  *drop(side) { this.press(side, 1, false); this.side[side].go = null; this.side[side].pull = 0; yield 0.03; }
  off(side) { const s = this.side[side]; return s.go ? s.grip.getWorldPosition(V()).distanceTo(s.go()) : 0; }
  get gun() { const it = this.game.player.hands.right.item; return it?.type === 'grip' ? it.gun : null; }
  slot(name) { const p = this.game.player, o = V(); return () => p.slotPoint(name, o); }
  ahead(x, y, z) { const o = V(); return () => this.eye(o.set(x, y, z)); } // a spot in front of your eyes
  eye(o) { return o.applyQuaternion(this.base).add(this.game.camera.position).applyMatrix4(this.game.player.rig.matrixWorld); }

  *draw(slot) {
    yield* this.grab('right', this.slot(slot)); if (!this.gun) { yield* this.drop('right'); this.rest = 0.6; return; } this.side.right.go = null; yield 0.12;
  }
  *stow() { const s = this.gun.slot, G = this.game.player.guns; this.press('left', 1, false); this.side.left.go = null; if (/hand/.test(s)) yield* this.to('right', this.slot(this.gun.cat === 'pistol' ? 'side' : G.primary && !G.back ? 'back' : 'primary'), 0.06); // on your back when the front is taken
    else yield* this.to('right', this.slot(s), 0.12); yield* this.drop('right'); }
  *support() {
    const g = this.gun, p = this.game.player, o = V(); yield* this.grab('left', () => g.world(rod(p.supportAt(g, 'left', 0), 'left', o)));
    this.side.left.go = null; if (p.hands.left.item?.type !== 'support') { yield* this.drop('left'); this.rest = 0.6; }
  }
  *reload() {
    const g = this.gun, p = this.game.player, L = p.hands.left, o = V(); this.loading = true;
    if (!g.tube) { if (g.mag !== null) { this.press('right', 4, true); yield 0.03; this.press('right', 4, false); } }
    do {
      yield* this.drop('left'); yield* this.grab('left', this.slot(g.cat === 'pistol' ? 'pistolMag' : 'rifleMag')); if (L.item?.type !== 'mag') break; yield g.tube ? 0.06 : 0.18;
      this.side.left.go = () => L.item?.type === 'mag' ? g.world(g.home, o).sub(L.item.shape.position).add(L.pos) : o; yield () => L.item?.type !== 'mag'; yield g.tube ? 0.06 : 0.22;
    } while (g.tube && g.needsMag() && this.gun === g && !this.down.fire);
    yield* this.drop('left'); this.loading = false;
  }
  *rack() { // work the bolt, pump or slide by hand
    const g = this.gun, p = this.game.player, S = this.side.left, L = p.hands.left, o = V();
    if (g.pump) { if (L.item?.type !== 'support') yield* this.support(); if (L.item?.type !== 'support') return; }
    else { this.racking = true; yield* this.drop('left'); yield* this.grab('left', () => { o.fromArray([(g.c[2] ?? 0) / 100, g.c[1] / 100, -g.c[0] / 100 + S.pull]); return g.world(o); }); if (L.item?.type !== 'bolt') { yield* this.drop('left'); this.rest = 0.5; this.racking = false; return; } }
    const far = g.stroke * 1.25 + 0.01; for (let i = 1; i <= 6; i++) { S.pull = far * i / 6; yield 0.012; } yield 0.07; for (let i = 5; i >= 0; i--) { S.pull = far * i / 6; yield 0.012; } yield 0.05; S.pull = 0;
    if (!g.pump) yield* this.drop('left'); this.racking = false;
  }
  *bomb(slot) {
    const p = this.game.player, L = p.hands.left; yield* this.drop('left'); yield* this.grab('left', this.slot(slot)); const it = L.item; if (it?.type !== 'bomb') { yield* this.drop('left'); return; }
    if (it.kind === 'c4') { // press it onto whatever you look at
      const from = this.eye(V()), way = V(0, 0, -1).applyQuaternion(p.eyes.getWorldQuaternion(new THREE.Quaternion())), hit = this.game.world.hit(from, way, 1.3), at = from.clone().addScaledVector(way, hit ? hit.distance - 0.05 : 0.7); yield* this.to('left', () => at, 0.05); yield* this.drop('left'); return;
    }
    if (it.kind === 'clicker') { yield* this.to('left', this.ahead(-0.12, -0.16, -0.42)); this.press('left', 0, true); yield 0.15; this.press('left', 0, false); yield* this.drop('left'); return; }
    this.press('left', 0, true); yield 0.05; this.press('left', 0, false); yield* this.to('left', this.ahead(-0.3, 0.06, 0.05)); yield () => !this.down[slot]; // hold the button to keep it in your hand
    this.fast = 7; yield* this.to('left', this.ahead(-0.12, 0.08, -0.5), 0.12); this.fast = null;
    if (L.item === it) { L.vel.set(0, 0.32, -1).normalize().multiplyScalar(13.5).applyQuaternion(p.eyes.getWorldQuaternion(new THREE.Quaternion())).add(p.go); p.letGo(L); } yield* this.drop('left');
  }
  *knife() {
    const L = this.game.player.hands.left; yield* this.drop('left'); yield* this.grab('left', this.slot('knife')); if (L.item?.type !== 'knife') { yield* this.drop('left'); return; }
    yield* this.to('left', this.ahead(-0.1, -0.14, -0.4)); this.press('left', 0, true); yield 0.03; this.press('left', 0, false); yield 0.05; yield () => !L.strike; yield* this.to('left', this.slot('knife'), 0.08); yield* this.drop('left');
  }
  get medic() { const j = this.game.player.life.jobs()[0]; return j && /Arm/.test(j.part ?? '') && j.side === 'left' ? 'right' : 'left'; } // the hand that is not hurt does the work
  *heal() {
    const p = this.game.player, side = this.medic; if (side === 'right' && this.gun) yield* this.stow(); yield* this.drop(side);
    this.press(side, 5, true); yield 0.32; while (this.down.heal && !p.dead && this.medic === side) yield 0.02; this.press(side, 5, false); yield 0.03;
  }
  *viewer() {
    const p = this.game.player, L = p.hands.left; yield* this.drop('left'); yield* this.grab('left', this.slot('viewer')); if (L.item?.type !== 'viewer') { this.spy = false; yield* this.drop('left'); return; }
    yield* this.to('left', this.ahead(0, -0.0943, -0.175)); while (this.spy && !p.dead && !p.ride && !this.down.fire && !this.aim) yield 0.02; this.spy = false; yield* this.to('left', this.slot('viewer'), 0.06); yield* this.drop('left');
  }
  *goggles() { const G = this.game.goggles, o = V(); if (!G.kind) return this.game.ui.say('No night vision goggles', 'Put them on in the menu, under Gear', 2.5); yield* this.drop('left'); yield* this.grab('left', () => G.at(o)); yield* this.drop('left'); }
  *use(c) {
    if (c.now) { c.act(); return; }
    const side = c.gun ? 'right' : 'left', h = this.game.player.hands[side], at = c.at.clone(); if (c.kick) { if (!this.game.player.bootDoor()) return; this.game.player.booted = this.game.time; yield 0.3; return; }
    if (c.gun && this.gun) yield* this.stow(); yield* this.drop(side); yield* this.to(side, () => at, 0.25); c.act(h); if (!c.gun) { if (h.item?.type === 'mag') yield* this.to('left', this.slot(h.item.gun.cat === 'pistol' ? 'pistolMag' : 'rifleMag'), 0.06); this.game.player.letGo(h); yield* this.drop(side); return; }
    this.press(side, 1, true); do yield () => h.item?.type === 'grip'; while (h.item?.loot && !this.game.player.dead); const g = this.gun; if (!g) { yield* this.drop(side); return; } yield* this.stow(); this.want = g.slot; // slung on your chest, then up again
  }
  nearby() { // what your hands could reach from here
    if (this.game.player.ride) return { text: this.game.player.ride.above > 5 ? 'Bail out' : 'Get out', now: true, act: () => this.game.player.ride?.leave() };
    const g = this.game, p = g.player, look = V(0, 0, -1).applyQuaternion(p.eyes.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize(), found = [], at = V();
    const add = (text, spot, reach, act, more) => { const d = V().subVectors(spot, p.head), up = Math.abs(d.y); d.y = 0; const l = d.length(); if (l < reach && up < 2 && (l < 0.5 || d.normalize().dot(look) > 0.35)) found.push({ text, at: spot.clone(), l, act, ...more }); };
    for (const r of g.rides) r.close(add);
    for (const d of g.doors) if (!d.gone && d.angle < 1.2) { d.handle(at); if (d.shut && d.locked) add(d.steel ? 'Locked' : 'Kick door', at, 1.35, () => d.grab(p.hands.left), { kick: !d.steel }); else add(d.shut ? 'Open door' : 'Push door', at, 1.35, () => d.swing(p.head, 4.4)); }
    for (const x of g.squad.list) if (x.tied && !x.dead) add('Free hostage', x.wrists, 1.5, h => x.free(h));
    if (g.loot?.visible) add('Take laptop', g.loot.position, 1.6, h => { g.steal({ side: 'left', pos: g.loot.position, buzz: h.buzz }, (d, r, f) => f()); });
    for (const w of g.wires ?? []) if (!w.out) add('Pull detonator', w.at, 1.5, h => w.pull(h));
    g.match?.close?.(add); g.yard?.close(add);
    if (g.crate) add('Restock', g.crate, 1.8, h => g.restock(h));
    if (g.lights.lit) for (const e of g.lights.power) if (!e.broken) add(e.on ? 'Switch off' : 'Switch on', e.at, 2, () => g.lights.flip(e));
    const probe = { side: 'right', pos: V(p.feet.x + look.x * 0.7, p.feet.y + 0.1, p.feet.z + look.z * 0.7) }; let best = null, k = 1.2; g.ground.reach(probe, (d, r, f) => { if (d < k) { k = d; best = f; } });
    if (best) found.push({ text: 'Pick up', at: probe.pos, l: 1.2, gun: true, act: h => { const was = h.pos.clone(); let f = null, m = 1.2; h.pos.copy(probe.pos); g.ground.reach(h, (d, r, y) => { if (d < m) { m = d; f = y; } }); f?.(); h.pos.copy(was); } });
    return found.sort((x, y) => x.l - y.l)[0] ?? null;
  }

  // ---------- Every frame, before the game itself ----------
  update(dt) {
    const g = this.game, p = g.player, cam = g.camera, ui = g.ui, open = ui.open || g.loading;
    this.el.classList.toggle('menu', open);
    if (open !== this.was) { // the menu is out: put everything down
      this.was = open; this.job = null; this.loading = this.racking = false; this.aim = false; this.touch = {}; this.down = {}; this.moveBy = [0, 0]; this.run = false; for (const b of Object.values(this.b)) b.classList.remove('on');
      for (const s of ['left', 'right']) { for (let i = 0; i < 8; i++) this.press(s, i, false); this.side[s].go = null; this.side[s].pull = 0; } if (!p.guns[this.want]) this.want = ['primary', 'side', 'back'].find(k => p.guns[k]); this.slotWas = null;
    }
    for (const h of Object.values(p.hands)) h.live = !open;
    // a slow phone: 4 seconds under 40 pictures a second makes the picture a little less sharp, until it is smooth
    this.slow = !open && g.fps.now && g.fps.now < 40 ? (this.slow ?? 0) + dt : 0; if (this.slow > 4) { this.slow = 0; const r = g.renderer.getPixelRatio(); if (r > 1) g.renderer.setPixelRatio(Math.max(1, r - 0.25)); }
    if (g.mission !== this.mission || this.start0 !== g.world.spawn || g.stats !== this.stats) { this.mission = g.mission; this.start0 = g.world.spawn; this.stats = g.stats; this.pitch = 0; this.want = p.guns.primary ? 'primary' : 'side'; this.tall = TALL[0]; this.low = 0; p.rig.position.x += 0.011; p.rig.position.z += 0.013; }
    const gun = this.gun, dead = p.dead || p.life?.sleep > 0;
    if (!open && !dead) {
      this.step(dt); this.rest = Math.max(0, this.rest - dt);
      if (!this.job && !this.rest) { // left alone, the hands keep a gun ready
        if (this.down.heal && p.life.jobs().length) this.start(this.heal());
        else if (p.ride) { if (gun) this.start(this.stow()); }
        else if (!gun) { if (p.guns[this.want]) this.start(this.draw(this.want)); else this.want = ['primary', 'side', 'back'].find(k => p.guns[k]) ?? this.want; }
        else if (gun.slot !== this.want) this.start(this.stow());
        else if (gun.chamber !== 'live' && gun.mag > 0 && !gun.still && gun.cycle === undefined && !(gun.pump && this.down.fire && this.shot > g.time - 0.12)) this.start(this.rack());
        else if (gun.chamber !== 'live' && !(gun.mag > 0) && this.down.fire && !this.dry) { this.dry = true; this.start(this.reload()); }
        else if (p.hands.left.item?.type !== 'support' && p.life.arm('left') < 2) this.start(this.support());
      }
      if (!this.down.fire) this.dry = false;
    } else if (dead && this.job) { this.job = null; this.loading = this.racking = false; for (const s of ['left', 'right']) { this.side[s].go = null; this.press(s, 1, false); } }

    const ride = p.ride, hands = ride && !ride.K.cannon; if (!ride) this.near = false; for (const h of Object.values(p.hands)) if (hands && !gun && !this.job) h.item ??= { type: ride.seat === 'gun' ? 'spade' : 'wheel', ride }; else if (h.item?.ride) h.item = null;

    // eyes
    this.tall += clamp(TALL[this.low] - this.tall, -dt * 2.4, dt * 2.4); const zoomed = this.aim && gun && !this.loading && !this.racking && !open && !(this.run && p.sprint); this.aiming += clamp((zoomed ? 1 : 0) - this.aiming, -dt * 6, dt * 6); const k = this.aiming * this.aiming * (3 - 2 * this.aiming);
    this.scoped = k > 0.6 && !!p.scoping; const spying = p.scoping === p.viewer; if (spying) this.scoped = true; const fov = open ? 45 : this.near ? 16 : spying ? 36 : 62 + ((gun?.lens ? 44 : gun?.cat === 'pistol' ? 50 : 46) - 62) * k; if (Math.abs(fov - cam.fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    this.kick = gun ? (gun.up + gun.climb) * 0.55 * k : 0; // your cheek is on the stock, so your eye goes up with it
    this.base.copy(Q(open ? -0.08 : this.pitch, this.yaw)); cam.position.set(0, this.tall, 0); cam.quaternion.copy(Q(open ? -0.08 : this.pitch + this.kick, this.yaw));

    // sticks and buttons
    const L = this.side.left.pad, R = this.side.right.pad; [L.axes[2], L.axes[3]] = this.moveBy; const run = !!this.run && !p.sprint; if (run !== this.ran) { this.ran = run; this.press('left', 3, run); } else if (run && (this.again = (this.again ?? 0) + dt) > 0.8) { this.again = 0; this.press('left', 3, false); this.ran = false; }
    this.press('right', 3, !!this.down.team && !open); R.axes[3] = this.scoped ? (this.down.near ? 1 : 0) - (this.down.far ? 1 : 0) : 0; const fire = !!this.down.fire && !!gun && !this.loading; if (fire && !R.buttons[0].pressed) this.shot = g.time; this.press('right', 0, fire && !(p.sprint && this.run));

    // hands
    const way = gun?.cat === 'pistol' ? LOW.pistol : LOW.long, held = V(), turn = Q(); let G = null;
    if (gun) {
      G = rod(hold(`${gun.id}.grip`, 'right'), 'right'); const mix = (o, w) => { held.lerp(o[0], w); turn.slerp(o[1], w); }; held.copy(way.hip[0]); turn.copy(way.hip[1]);
      this.running = (this.running ?? 0) + clamp((p.sprint ? 1 : 0) - (this.running ?? 0), -dt * 5, dt * 5); this.tilt = (this.tilt ?? 0) + clamp((this.loading ? 1 : 0) - (this.tilt ?? 0), -dt * 6, dt * 6); mix(way.run, this.running); mix(way.load, this.tilt);
      const glass = gun.lens ?? gun.window, back = gun.lens ? gun.lens.position.z + 0.085 : gun.cat === 'pistol' ? 0.42 : glass ? Math.max(glass.position.z + 0.16, G.z + 0.02) : G.z + 0.06; mix([G.clone().sub(V(0, gun.m[1] / 100 + gun.sightHeight, back)), Q()], k); // the sight in line with your eye
    }
    p.rig.updateMatrixWorld(true);
    for (const side of ['right', 'left']) {
      const S = this.side[side], h = p.hands[side], to = V(), q = Q(); let quick = 16;
      if (h.item?.ride) { to.copy(p.rig.worldToLocal(ride.handle(side === 'left' ? 0 : 1, V()))).sub(cam.position).applyQuaternion(this.base.clone().invert()); q.copy(EMPTY); quick = 1e3; }
      else if (S.go) { to.copy(p.rig.worldToLocal(S.go().clone())).sub(cam.position).applyQuaternion(this.base.clone().invert()); q.copy(h.item?.type === 'viewer' ? Q() : h.item?.type === 'knife' ? Q(-0.35, 0.1) : h.item?.type === 'bolt' && gun ? turn : side === 'left' && !h.item ? REACH : EMPTY); }
      else if (side === 'right' && gun) { to.copy(held); q.copy(turn); quick = 30; }
      else if (side === 'left' && gun && h.item?.type === 'support') { to.copy(rod(p.supportAt(gun, 'left', h.item.slide), 'left')); if (gun.pump) to.z += S.pull - (gun.slid ?? 0); to.sub(G).applyQuaternion(turn).add(held); q.copy(turn); quick = 1e3; }
      else { to.copy(REST[side]); q.copy(EMPTY); }
      // a hand on its way somewhere moves at the speed of a trained one
      const d = to.distanceTo(S.p), m = d < 1e-4 ? 1 : Math.min(1, S.go ? dt * clamp(d * 12, 0.25, this.fast ?? 1.7) / d : Math.max(1 - Math.exp(-dt * quick), dt * 0.9 / d)); if (side === 'right' && gun && !S.go && k > 0.98) { S.p.copy(to); S.q.copy(q); } else { S.p.lerp(to, m); S.q.slerp(q, m); }
      for (const o of [S.ray, S.grip]) { o.position.copy(S.p).applyQuaternion(this.base).add(cam.position); o.quaternion.copy(this.base).multiply(S.q); }
    }

    this.thumb();

    // what the buttons say
    if (open || (this.next = (this.next ?? 0) - dt) > 0) return; this.next = 0.12; const B = this.b, say = (b, t) => { if (b.textContent !== t) b.textContent = t; }, cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';
    this.close = this.job || dead ? null : this.nearby(); B.use.hidden = !this.close; if (this.close) say(B.use, this.close.text);
    B.fire.hidden = B.aim.hidden = B.load.hidden = dead; say(B.mode, cap(gun?.modeName)); B.mode.hidden = !gun; B.light.hidden = !gun?.canLaser; B.goggles.hidden = !g.goggles.kind; say(B.goggles, g.goggles.kind === 'thermal' ? 'Thermal' : 'Night vision'); B.viewer.hidden = dead || !p.viewer.have || !!ride; B.viewer.classList.toggle('on', !!this.spy); B.goggles.classList.toggle('on', g.goggles.want); B.near.hidden = B.far.hidden = !this.scoped; B.aim.classList.toggle('on', !!this.aim);
    say(B.low, ['Crouch', 'Lie down', 'Stand up'][this.low]); const s = ['primary', 'side', 'back'].filter(x => p.guns[x]), nextGun = s[(s.indexOf(this.want) + 1) % s.length]; B.swap.hidden = s.length < 2; if (nextGun) say(B.swap, nextGun === 'side' ? 'Pistol' : cap(p.guns[nextGun].cat));
    for (const x of ['bomb1', 'bomb2']) { const kind = p.wear?.bombs?.[x + 'Kind'], n = p.wear?.bombs?.[x], out = kind === 'c4' && p.charges > 0; B[x].hidden = !kind || kind === 'none' || !(p.endless || n > 0 || out); if (BOMBS[kind]) say(B[x], out ? 'Set it off' : `${kind === 'c4' ? 'Charge' : BOMBS[kind].name.split(' ')[0].replace('bang', '')}${p.endless ? '' : ` ${n}`}`); }
    B.use.style.bottom = ride ? '8px' : ''; if (ride) { const big = !!ride.K.cannon; B.load.hidden = B.mode.hidden = B.light.hidden = B.bomb1.hidden = B.bomb2.hidden = B.knife.hidden = true; B.fire.hidden = dead || !big && ride.seat !== 'gun'; B.aim.hidden = dead || !big; say(B.aim, 'MG'); say(B.low, this.near ? 'Zoom out' : 'Zoom in'); B.low.hidden = !big && ride.seat !== 'gun'; B.swap.hidden = !(ride.K.file && ride.K.gun); say(B.swap, ride.seat === 'gun' ? 'Drive' : 'Gunner'); if (ride.K.air) { const heli = ride.K.air === 'heli'; B.fire.hidden = dead; B.aim.hidden = B.low.hidden = B.swap.hidden = dead || !heli; say(B.aim, 'Rockets'); say(B.low, 'Down'); say(B.swap, 'Up'); } } else { B.knife.hidden = B.low.hidden = false; say(B.aim, 'Aim'); }
    B.team.hidden = !g.team.all.length; const who = g.team.men.length || !g.vip ? 'Team' : 'Witness'; say(B.team, g.team.order === 'follow' ? `${who}: wait` : `${who}: come`);
    B.heal.hidden = !p.life.jobs().length; this.dot.hidden = this.aiming > 0.5 || !gun || p.sprint; this.dot.style.display = this.dot.hidden ? 'none' : '';
    this.stick.classList.toggle('run', !!p.sprint);
  }
  thumb() { const m = Object.values(this.touch).find(t => t.move); this.stick.style.cssText = m ? `left:${m.x0}px;top:${m.y0}px` : 'left:calc(92px + var(--l));bottom:calc(92px + var(--b))'; this.stick.firstElementChild.style.transform = `translate(${this.moveBy[0] * 40}px,${this.moveBy[1] * 40}px)`; }
}
