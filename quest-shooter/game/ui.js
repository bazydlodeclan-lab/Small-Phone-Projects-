// The menu board, your wrist display and messages
import * as THREE from 'three';
import { GUNS, OPTICS, CATS, MAPS, ARENAS, FIELDS, TOGETHER, BATTLES, FOES, BATTLE, VERSUS, MODES, SKILL, AMMO, GEAR, LIGHT, BOMBS, ammoFor, gunKg, magKg, wearKg, pace, CHOICES, STYLES, myRules, setRules, styleNow } from './data.js';
import { FIT } from './body.js';
import { BodyView } from './bodyview.js';
import { play } from './core.js';
import { FORM, TOPICS, note, send, type } from './feedback.js';
import { slowest } from './speed.js';
import { LETTERS, LONG, nice } from './net.js';
import { DRILLS, SAVED, levelOf, setLevel, rating, plan, overall } from './aim.js';
import { STOPS } from './yard.js';

const W = 1280, H = 860, FONT = 'system-ui, sans-serif', AMBER = '#f0a23a', INK = '#f1efe6', DIM = '#9aa39a', PANEL = '#1d2420', CARD = '#2c352f';
const CATNAME = { rifle: 'Rifles', smg: 'SMGs', shotgun: 'Shotgun', lmg: 'MG', sniper: 'Snipers', pistol: 'Pistols', launcher: 'Launchers' };
const SLOTNAME = { primary: 'Chest', back: 'Back', side: 'Hip' };
const a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion();
// the wrist screen faces out from the back of the hand
const FACE = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, -1, 0), new THREE.Vector3(-1, 0, 0)));

const board = (w, h, metres) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(metres, metres * h / w), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, fog: false, depthTest: false }));
  mesh.renderOrder = 20; mesh.visible = false; mesh.frustumCulled = false;
  return { mesh, g: c.getContext('2d'), t };
};

export class UI {
  constructor(game) {
    this.game = game; this.flat = true; this.open = false; this.page = 'missions'; this.slot = 'primary'; this.cat = 'rifle'; this.buttons = [];
    this.main = board(W, H, 1.35); this.wrist = board(256, 200, 0.085); this.note = board(1024, 200, 0.95);
    this.wrist.mesh.material.depthTest = true; this.wrist.mesh.renderOrder = 13; this.med = board(640, 420, 0.3); this.body = new BodyView(game);
    game.scene.add(this.med.mesh, this.main.mesh, this.wrist.mesh, this.note.mesh);
    this.pointer = new THREE.Mesh(new THREE.SphereGeometry(0.007, 10, 8), new THREE.MeshBasicMaterial({ color: 0xf0a23a, depthTest: false, transparent: true, toneMapped: false })); this.pointer.renderOrder = 22;
    this.rays = {}; for (const s of ['left', 'right']) { const l = this.rays[s] = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 1, 6).rotateX(Math.PI / 2).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ color: 0xf0a23a, transparent: true, opacity: 0.6, toneMapped: false })); l.visible = false; game.scene.add(l); }
    game.scene.add(this.pointer); this.pointer.visible = false;
    this.preview = new THREE.Group(); game.scene.add(this.preview);
  }
  ready() { return this.body.ready(); }
  show(page) {
    if (page) this.page = page;
    this.open = true; this.since = this.game.frame; const p = this.game.player, yaw = new THREE.Euler().setFromQuaternion(p.eyes.getWorldQuaternion(q), 'YXZ').y, m = this.main.mesh;
    for (const h of Object.values(p.hands)) if (h.item) p.letGo(h);
    m.position.copy(p.head).add(a.set(-Math.sin(yaw) * 1.25, -0.1, -Math.cos(yaw) * 1.25)); m.rotation.set(0, yaw, 0); m.visible = true; m.updateMatrixWorld();
    this.showGun(); this.draw(); play('switch', { volume: 0.5 });
  }
  hide() { this.open = false; this.main.mesh.visible = this.pointer.visible = false; this.preview.clear(); for (const s in this.rays) this.rays[s].visible = false; }
  say(text, sub = '', seconds = 5) {
    const { g, t, mesh } = this.note; g.clearRect(0, 0, 1024, 200); g.textAlign = 'center'; g.shadowColor = '#000'; g.shadowBlur = 12; g.fillStyle = INK; g.font = `700 62px ${FONT}`; g.fillText(text, 512, 84, 1000); g.fillStyle = '#e4d9bd'; g.font = `500 38px ${FONT}`; g.fillText(sub, 512, 146, 1000);
    t.needsUpdate = true; mesh.visible = !this.flat; this.noteLeft = seconds;
  }

  // ---------- Drawing ----------
  button(x, y, w, h, text, act, { on, small, off, sub } = {}) {
    const g = this.main.g, hot = this.over === this.buttons.length;
    g.fillStyle = on ? AMBER : hot && !off ? '#475349' : CARD; g.beginPath(); g.roundRect(x, y, w, h, 10); g.fill();
    if (hot && !off) { g.strokeStyle = AMBER; g.lineWidth = 3; g.stroke(); }
    g.fillStyle = off ? '#5e675f' : on ? '#191d1a' : INK; g.textAlign = 'center'; g.font = `600 ${small ? 24 : 30}px ${FONT}`; const two = sub?.length > 34 && h > 74 && h < 95 && w < 450; g.fillText(text, x + w / 2, y + h / 2 + (two ? -12 : sub ? (h < 70 ? -3 : -4) : small ? 9 : 11), w - 16);
    if (sub) { g.fillStyle = on ? '#3a3320' : DIM; g.font = `400 ${h < 70 ? 18 : two ? 19 : 21}px ${FONT}`; const cut = two ? sub.indexOf(' ', sub.length / 2 - 3) : 0; (two ? [sub.slice(0, cut), sub.slice(cut + 1)] : [sub]).forEach((line, i) => g.fillText(line, x + w / 2, y + h / 2 + (two ? 12 + i * 21 : h < 70 ? 20 : 28), w - 16)); }
    this.buttons.push({ x, y, w, h, t: text, act: off ? null : act });
  }
  label(text, x, y, size = 24, color = DIM, weight = 500) { const g = this.main.g; g.textAlign = 'left'; g.fillStyle = color; g.font = `${weight} ${size}px ${FONT}`; g.fillText(text, x, y); }
  draw() {
    const { g, t } = this.main, game = this.game; this.buttons = [];
    g.clearRect(0, 0, W, H); g.fillStyle = PANEL + 'f2'; g.beginPath(); g.roundRect(0, 0, W, H, 26); g.fill();
    ['missions', 'style', 'guns', 'gear', ...(game.range ? ['range'] : []), 'settings', 'controls'].forEach((p, i) => this.button(30 + i * 148, 28, 140, 64, p[0].toUpperCase() + p.slice(1), () => { this.page = p; this.showGun(); }, { on: this.page === p || p === 'missions' && /battle|versus|feedback|friends|keys|aim/.test(this.page) }));
    if (this.page === 'range' && !game.range) this.page = 'missions'; if (game.mission && !game.over) this.button(W - 200, 28, 170, 64, 'Resume', () => this.hide());
    this[this.page](); t.needsUpdate = true;
  }
  missions() {
    const game = this.game; let y = 130;
    if (game.over) {
      const s = game.stats, acc = s.shots ? Math.round(s.hits / s.shots * 100) : 0;
      this.label(s.versus ?? (s.course ? `${s.course.total.toFixed(1)} seconds. ${s.course.record ? 'Your best so far' : `Best ${s.course.best.toFixed(1)}`}` : (s.wave ? `Wave ${s.wave}, best ${localStorage.getItem('shooter-best') ?? s.wave}. ` : '') + (game.over === 'won' ? 'Mission complete' : game.player.cause ?? 'You were killed')), 40, 172, 48, game.over === 'won' ? AMBER : '#e0604c', 700);
      this.label(s.course ? `Time ${s.course.time.toFixed(1)}    bad or missing hits +${s.course.points}    hostages +${s.course.bad}    ${acc}% accuracy` : `${s.kills} kills    ${s.heads} headshots    ${acc}% accuracy    ${Math.floor(s.time / 60)}:${String(Math.floor(s.time % 60)).padStart(2, '0')}`, 40, 222, 30, INK); y = 262;
    }
    [['Day', false], ['Night', true]].forEach(([n, on], i) => this.button(W - 400 + i * 185, y - 14, 175, 56, n, () => { game.late = on; localStorage.setItem('shooter-late', on ? '1' : '0'); }, { on: game.late === on, small: true })); this.label('Teammates', 40, y + 26, 30, INK);
    ['None', '1', '2', '3'].forEach((n, i) => this.button(210 + i * 108, y - 14, 98, 56, n, () => { game.mates = i; localStorage.setItem('shooter-mates', i); }, { on: game.mates === i, small: true })); { const n = game.net, on = n.online.length, ask = n.dare || n.asks.size; this.button(650, y - 14, 215, 56, n.dare ? 'Challenge!' : n.asks.size ? 'Friend request' : on ? `Friends: ${on} online` : 'Friends', () => { n.start(); this.page = 'friends'; }, { small: true, on: !!ask }); } y += 62;
    const fresh = !localStorage.getItem('shooter-tutorial'), list = [...game.phone || game.over ? [] : [['tutorial', { name: 'Tutorial', text: fresh ? 'Start here. Learn every control' : 'Every control, step by step' }]], ...Object.entries(MAPS).filter(([, m]) => !m.hidden)], tall = Math.min(170, (H - 50 - y) / Math.ceil(list.length / 3)), wide = (W - 80) / 3 - 10;
    list.forEach(([id, m], i) => this.button(40 + (i % 3) * (wide + 15), y + Math.floor(i / 3) * tall, wide, tall - (tall < 90 ? 9 : 14), m.name, () => id === 'tutorial' ? game.start('range', true) : id === 'battle' || id === 'versus' || id === 'aim' ? this.page = id : game.start(id), { sub: m.text, on: game.over ? game.mission === id : fresh && !i }));
    if (game.loading) this.label('Loading...', 40, H - 30, 30, AMBER); else if (game.failed) this.label('That mission did not load. Check the internet and try again', 40, H - 30, 30, AMBER);
  }
  feedback() { // what players like and don't like
    this.label('How is it?', 40, 170, 30, INK, 600); [1, 2, 3, 4, 5].forEach(n => this.button(230 + (n - 1) * 94, 124, 84, 68, `${n}`, () => { note.stars = n; }, { on: note.stars === n })); this.label('1 is bad, 5 is great', 720, 170, 26);
    TOPICS.forEach((t, i) => { const x = 40 + (i % 2) * 610, y = 216 + (i >> 1) * 68, says = v => () => { note.says[t] = note.says[t] === v ? 0 : v; }; this.label(t, x, y + 38, 27, INK); this.button(x + 230, y, 130, 58, 'Like', says(1), { on: note.says[t] === 1, small: true }); this.button(x + 370, y, 180, 58, "Don't like", says(-1), { on: note.says[t] === -1, small: true }); });
    const can = this.game.phone || this.game.renderer.xr.getSession()?.isSystemKeyboardSupported; if (can) this.button(40, 636, 1160, 68, note.text ? note.text.length > 80 ? '...' + note.text.slice(-77) : note.text : 'Write a comment', () => type(this.game), { small: true });
    this.button(230, 722, 500, 84, note.state === 'Sending...' ? note.state : 'Send', () => send(this.game), { on: true, off: note.state === 'Sending...' || !(note.stars || note.text || Object.values(note.says).some(Boolean)) }); this.button(750, 722, 270, 84, 'Back', () => { this.page = 'missions'; });
    this.label(note.state && note.state !== 'Sending...' ? note.state : "Sent without your name. Please don't write names or anything personal", 40, 842, 26, note.state ? AMBER : DIM);
  }
  friends() { // who is online, and challenge them
    const game = this.game, n = game.net, V = VERSUS, name = id => ({ bowl: 'Sand Bowl', valley: 'Mountain Valley', woods: 'Big Woods' })[id] ?? MAPS[id].name, busy = game.match?.live, keep = (k, v) => () => { V[k] = v; localStorage.setItem('shooter-versus', JSON.stringify(V)); };
    this.label('Your code', 40, 152, 26); this.label(nice(n.id), 40, 200, 46, AMBER, 700); this.label('Your name', 400, 152, 26); this.label(n.name, 400, 198, 38, INK, 600);
    this.button(680, 132, 190, 72, 'Change name', () => this.typing('name'), { small: true }); this.button(890, 132, 170, 72, 'Add friend', () => this.typing('code'), { on: !n.list.length, small: true }); this.button(1080, 132, 160, 72, 'Back', () => { this.page = 'missions'; }, { small: true });
    let y = 226; const bar = (text, yes, no, on, off) => { const g = this.main.g; g.fillStyle = '#4a3a1c'; g.beginPath(); g.roundRect(30, y, W - 60, 68, 10); g.fill(); this.label(text, 50, y + 44, 28, INK, 600); this.button(850, y + 6, 190, 56, yes, on, { on: true, small: true }); this.button(1050, y + 6, 180, 56, no, off, { small: true }); y += 76; };
    if (n.dare) bar(`${n.friend(n.dare.from)?.name} ${n.dare.mission ? `invites you: ${MAPS[n.dare.mission].name}, as a team` : `challenges you: ${name(n.dare.map)}, first to ${n.dare.rounds}`}${n.dare.night ? ', night' : ''}`, 'Play', 'Not now', () => n.answer(true), () => n.answer(false));
    for (const [id, a] of [...n.asks].slice(0, 2)) bar(`${a.name} (${nice(id)}) wants to be friends`, 'Accept', 'No', () => n.accept(id), () => n.refuse(id));
    if (!n.list.length) { ['Give your code to a friend, or press Add friend and type theirs.', 'You only do this once. After that you see here when they are online', 'and can challenge them to a fight.'].forEach((t, i) => this.label(t, 40, y + 60 + i * 44, 30, INK)); }
    const tall = Math.min(66, (610 - y) / Math.max(1, Math.ceil(n.list.length / 2))), two = n.list.length > 6, wide = two ? 600 : 1200;
    n.list.forEach((f, i) => {
      const x = 40 + (two ? (i % 2) * 610 : 0), t = y + 4 + (two ? i >> 1 : i) * tall, l = n.link(f.id), g = this.main.g, sent = n.sent?.to === f.id, right = x + wide; g.fillStyle = l ? '#5fd35f' : '#59625a'; g.beginPath(); g.arc(x + 14, t + tall / 2 - 4, 10, 0, 7); g.fill();
      this.label(f.name, x + 40, t + tall / 2 + 5, 28, INK, 600); this.label(f.asked ? 'Waiting for their yes' : l ? l.doing || 'Online' : 'Offline', x + (two ? 200 : 330), t + tall / 2 + 5, two ? 20 : 26, l ? '#8fe08f' : DIM);
      if (!f.asked) this.button(right - (two ? 225 : 370), t, two ? 135 : 220, tall - 8, sent ? 'Cancel' : V.team ? 'Invite' : 'Challenge', () => sent ? n.cancel() : n.challenge(f.id), { on: sent, off: !l || busy || l.doing === 'On the start page', small: true });
      this.button(right - (two ? 82 : 140), t, two ? 82 : 140, tall - 8, this.sure === f.id ? 'Sure?' : two ? 'X' : 'Remove', () => { if (this.sure === f.id) { n.remove(f.id); this.sure = null; } else this.sure = f.id; }, { small: true });
    });
    if (V.team) { this.label('Mission', 40, 660, 26, INK, 600); Object.keys(TOGETHER).forEach((id, i) => this.button(170 + (i % 7) * 153, 628 + Math.floor(i / 7) * 62, 146, 52, TOGETHER[id], keep('job', id), { on: (V.job ?? 'city') === id, small: true })); }
    else { this.label('Where', 40, 660, 26, INK, 600); ARENAS.forEach((id, i) => this.button(130 + i * 140, 628, 132, 52, name(id).replace('Industrial District', 'City').replace(/^(Desert|Subway|Hijacked|The|Beach) ?(Compound|Escort|Ship|Estate|Landing)$/, (m, p, q) => ({ Escort: 'Subway', Landing: 'Beach' })[q] ?? q), keep('with', id), { on: (V.with ?? 'bowl') === id, small: true }));
    this.label('Sniper hunt, 2 square miles', 40, 722, 26, INK, 600); FIELDS.forEach((id, i) => this.button(410 + i * 230, 690, 220, 52, name(id), keep('with', id), { on: V.with === id, small: true })); }
    [['Fight each other', false], ['Team up', true]].forEach(([t, on], i) => this.button(40 + i * 210, 756, 200, 52, t, keep('team', on), { on: !!V.team === on, small: true })); if (!V.team) { this.label('Rounds', 480, 788, 26, INK, 600); [3, 5, 7].forEach((r, i) => this.button(590 + i * 80, 756, 72, 52, `${r}`, keep('first', r), { on: (V.first ?? 3) === r, small: true })); } [['Day', false], ['Night', true]].forEach(([t, on], i) => this.button(1000 + i * 120, 756, 110, 52, t, () => { game.late = on; localStorage.setItem('shooter-late', on ? '1' : '0'); }, { on: game.late === on, small: true }));
    this.label(n.sent ? `Waiting for ${n.friend(n.sent.to)?.name} to answer` : n.state || 'Only add people you know. Friends can see your internet address', 40, 842, 24, n.sent || n.state ? AMBER : DIM);
  }
  typing(what) { this.page = 'keys'; this.typed = { what, text: what === 'name' ? this.game.net.name : '', wrong: '' }; }
  keys() { // letters on the board itself, the same in the headset and on the phone
    const T = this.typed, n = this.game.net, code = T.what === 'code', most = code ? LONG : 12, put = c => () => { if (T.text.length < most) T.text += T.text && !T.text.endsWith(' ') && !code ? c.toLowerCase() : c; T.wrong = ''; };
    this.label(code ? "Type your friend's code" : 'Your name in the game (not your real name)', 40, 160, 32, INK, 600); this.label((code ? nice(T.text.padEnd(LONG, '_')) : `${T.text}_`), 40, 240, 60, AMBER, 700); if (T.wrong) this.label(T.wrong, 560, 236, 30, '#e0604c', 600);
    const keys = code ? [...LETTERS] : [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789']; keys.forEach((c, i) => this.button(40 + (i % 9) * 134, 276 + Math.floor(i / 9) * 104, 126, 94, c, put(c)));
    this.button(40, 712, 260, 96, 'Delete', () => { T.text = T.text.slice(0, -1); T.wrong = ''; }); if (!code) this.button(310, 712, 260, 96, 'Space', put(' '));
    this.button(660, 712, 330, 96, code ? 'Add' : 'Save', () => { if (code) { T.wrong = n.add(T.text) ?? ''; if (T.wrong) return; } else n.rename(T.text); this.page = 'friends'; }, { on: true, off: !T.text.trim() }); this.button(1000, 712, 240, 96, 'Back', () => { this.page = 'friends'; });
  }
  versus() { // you and bots against bots
    const game = this.game, V = VERSUS, set = (k, v) => () => { V[k] = v; MAPS.versus.map = V.map; localStorage.setItem('shooter-versus', JSON.stringify(V)); }, maps = ['bowl', 'city', 'metro', 'compound', 'breach', 'ship', 'beach', 'estate'], tdm = V.mode === 'tdm', goal = tdm ? 'kills' : 'rounds';
    this.label('Mode', 40, 168, 30, INK, 600); Object.entries(MODES).forEach(([k, [name]], i) => this.button(230 + i * 204, 124, 194, 68, name, set('mode', k), { on: V.mode === k, small: i === 3 }));
    this.label('Where', 40, 260, 30, INK, 600); maps.forEach((id, i) => this.button(230 + (i % 4) * 255, 216 + (i >> 2) * 78, 245, 68, id === 'bowl' ? 'Sand Bowl' : MAPS[id].name, set('map', id), { on: V.map === id, small: true }));
    this.label('Bots', 40, 430, 30, INK, 600); Object.keys(SKILL).forEach((n, i) => this.button(230 + i * 204, 386, 194, 68, n, set('skill', n), { on: V.skill === n }));
    this.label(tdm ? 'Kills to win' : 'Rounds to win', 40, 522, 28, INK, 600); (tdm ? [15, 25, 40] : [3, 5, 7]).forEach((n, i) => this.button(230 + i * 204, 478, 194, 68, `${n}`, set(goal, n), { on: V[goal] === n }));
    this.label('Light', 40, 614, 30, INK, 600); [['Day', false], ['Night', true]].forEach(([n, on], i) => this.button(230 + i * 204, 570, 194, 68, n, () => { game.late = on; localStorage.setItem('shooter-late', on ? '1' : '0'); }, { on: game.late === on }));
    this.label(tdm ? '5 against 5. You come back after a few seconds. Blue bands are your team, red bands are the enemy' : 'No coming back until the next round. Blue bands are your team, red bands are the enemy', 40, 684, 24);
    this.button(230, 716, 500, 92, game.loading ? 'Loading...' : 'Start', () => game.start('versus'), { on: true }); this.button(750, 716, 270, 92, 'Back', () => { this.page = 'missions'; });
  }
  async drill(id, queue) { // opens the training wall first if you are somewhere else
    const g = this.game; if (!g.trainer) { await g.start('aim'); if (!g.trainer) return; } g.trainer.begin(id, queue);
  }
  aim() { // your rating in every drill, and what the coach saw
    const game = this.game, T = game.trainer, R = T?.result, all = rating(), g = this.main.g, log = SAVED.log.map(x => x.all);
    this.label(all ?? '-', 40, 188, 76, AMBER, 700); this.label('Aim rating', 200, 150, 28, INK, 600); this.label(all === null ? 'Do a drill to get one' : `${log.length} run${log.length === 1 ? '' : 's'} so far`, 200, 186, 24);
    if (log.length > 1) { const L = log.slice(-40), lo = Math.min(...L), hi = Math.max(...L, lo + 40); g.strokeStyle = AMBER; g.lineWidth = 4; g.lineJoin = 'round'; g.beginPath(); L.forEach((v, i) => g.lineTo(450 + i * 300 / (L.length - 1), 188 - (v - lo) / (hi - lo) * 58)); g.stroke(); }
    const weak = Object.keys(DRILLS).filter(id => SAVED.d[id]?.r !== undefined).sort((a, b) => SAVED.d[a].r - SAVED.d[b].r)[0];
    Object.entries(DRILLS).forEach(([id, d], i) => { const y = 212 + i * 72, s = SAVED.d[id], l = levelOf(id), on = R?.id === id; this.button(40, y, 380, 64, d.name, () => this.drill(id), { on, small: true, sub: d.text }); this.button(430, y, 50, 64, '-', () => setLevel(id, l - 1), { off: l < 2, small: true }); this.label(`Level ${l}`, 490, y + 40, 24, INK, 600); this.button(580, y, 50, 64, '+', () => setLevel(id, l + 1), { off: l > 9, small: true });
      g.fillStyle = CARD; g.fillRect(642, y + 40, 128, 10); if (s?.r !== undefined) { g.fillStyle = id === weak && log.length > 2 ? '#e0604c' : AMBER; g.fillRect(642, y + 40, 128 * Math.min(1, s.r / 2000), 10); } this.label(s?.r ?? 'New', 642, y + 30, 26, s?.r === undefined ? DIM : INK, 600); });
    g.fillStyle = CARD; g.beginPath(); g.roundRect(790, 112, 450, 604, 14); g.fill(); const x = 812; let y = 156; const wrap = (text, size, color, weight) => { g.font = `${weight ?? 500} ${size}px ${FONT}`; let line = ''; for (const w of text.split(' ')) { if (line && g.measureText(`${line} ${w}`).width > 408) { this.label(line, x, y, size, color, weight); y += size * 1.25; line = w; } else line = line ? `${line} ${w}` : w; } this.label(line, x, y, size, color, weight); y += size * 1.25; };
    if (R) {
      this.label(`${R.score}`, x, 196, 70, AMBER, 700); this.label('of 100', x + (R.score > 99 ? 130 : 92), 196, 24); this.label(`${DRILLS[R.id].name}, level ${R.l}`, x + 190, 156, 24, INK, 600); this.label(R.change === null ? 'First run' : `Rating ${R.change < 0 ? '' : '+'}${R.change}${R.record ? '. Best yet' : ''}`, x + 190, 192, 24, R.change < 0 ? '#e0604c' : '#8fe08f'); y = 236; for (const f of R.facts) wrap(f, 23, DIM);
      y += 12; for (const t of R.tips) { wrap(t.a, 26, INK, 600); wrap(t.b, 25, AMBER); y += 8; } if (R.step) wrap(R.step > 0 ? `Next time level ${R.l + R.step}.` : 'Next time one level lower.', 24, '#8fe08f');
      if (R.dots.length) { const r = Math.min(76, (704 - y) / 2 - 4), cx = 1015, cy = 706 - r, k = r / (R.size * 1.6); if (r > 34) { g.fillStyle = '#1d2420'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); g.fillStyle = '#7a4a1c'; g.beginPath(); g.arc(cx, cy, R.size / 2 * k, 0, 7); g.fill(); for (const [ex, ey, hit] of R.dots) { const m = Math.min(1, r / k / Math.hypot(ex, ey)); g.fillStyle = hit ? '#8fe08f' : '#ff6a50'; g.beginPath(); g.arc(cx + ex * m * k, cy - ey * m * k, 3.5, 0, 7); g.fill(); } this.label('Your shots', x, cy, 22); } }
    } else { this.label('Coach', x, y, 32, INK, 700); y += 46; for (const t of overall()) { wrap(t, 26, INK); y += 6; } }
    const q = T?.queue ?? [], today = plan(); this.button(40, 732, 500, 92, game.loading ? 'Loading...' : q.length ? `Next: ${DRILLS[q[0]].name}` : "Today's training", () => q.length ? this.drill(q[0], q.slice(1)) : this.drill(today[0], today.slice(1)), { on: true, sub: q.length ? `${q.length} to go` : today.map(id => DRILLS[id].name).join(', ').slice(0, 60) });
    this.button(560, 732, 210, 92, 'My gun', () => { this.page = 'guns'; this.showGun(); }); if (R) this.button(790, 732, 220, 92, 'Again', () => this.drill(R.id, q)); this.button(1030, 732, 210, 92, R ? 'Coach' : 'Back', () => { if (R) T.result = null; else this.page = 'missions'; });
  }
  battle() { // pick your own fight
    const game = this.game, set = (k, v) => () => { BATTLE[k] = v; MAPS.battle.map = BATTLE.map; localStorage.setItem('shooter-battle', JSON.stringify(BATTLE)); }, maps = BATTLES;
    this.label('Where', 40, 168, 30, INK, 600); maps.forEach((id, i) => this.button(230 + (i % 5) * 204, 124 + Math.floor(i / 5) * 78, 194, 68, id === 'island' ? 'Island' : MAPS[id].name, set('map', id), { on: BATTLE.map === id, small: true }));
    this.label('Enemies', 40, 338, 30, INK, 600); [5, 10, 15, 20, 25].forEach((n, i) => this.button(230 + i * 204, 294, 194, 68, `${n}`, set('count', n), { on: BATTLE.count === n }));
    this.label('Who', 40, 430, 30, INK, 600); Object.entries(FOES).forEach(([n], i) => this.button(230 + i * 204, 386, 194, 68, n, set('foes', n), { on: BATTLE.foes === n })); this.label(FOES[BATTLE.foes][0], 230, 490, 26);
    this.label('Light', 40, 562, 30, INK, 600); [['Day', false], ['Night', true]].forEach(([n, on], i) => this.button(230 + i * 204, 518, 194, 68, n, () => { game.late = on; localStorage.setItem('shooter-late', on ? '1' : '0'); }, { on: game.late === on }));
    this.label('Teammates', 40, 654, 30, INK, 600); ['None', '1', '2', '3'].forEach((n, i) => this.button(230 + i * 204, 610, 194, 68, n, () => { game.mates = i; localStorage.setItem('shooter-mates', i); }, { on: game.mates === i }));
    this.button(230, 716, 500, 92, game.loading ? 'Loading...' : 'Start', () => game.start('battle'), { on: true }); this.button(750, 716, 270, 92, 'Back', () => { this.page = 'missions'; });
  }
  guns() {
    const game = this.game, kit = game.kit[this.slot], wear = game.wear;
    Object.keys(SLOTNAME).forEach((s, i) => this.button(40, 116 + i * 94, 210, 82, SLOTNAME[s], () => { this.slot = s; this.cat = game.kit[s] ? GUNS[game.kit[s].id].cat : CATS[s][0]; this.showGun(); }, { on: this.slot === s, sub: game.kit[s] ? GUNS[game.kit[s].id].name : 'Empty' }));
    this.button(40, 398, 210, 58, 'No gun here', () => { game.kit[this.slot] = null; this.apply(); }, { on: !kit, small: true });
    CATS[this.slot].forEach((c, i) => this.button(280 + i * 163, 116, 153, 54, CATNAME[c], () => { this.cat = c; }, { on: this.cat === c, small: true }));
    Object.entries(GUNS).filter(([, g]) => g.cat === this.cat).forEach(([id, g], i) => this.button(280 + (i % 3) * 327, 186 + Math.floor(i / 3) * 91, 313, 82, g.name, () => { game.kit[this.slot] = { id, optic: g.builtin ? 'builtin' : ['pistol', 'shotgun', 'launcher'].includes(g.cat) ? 'irons' : 'eotech' }; wear.mags[this.slot] ||= { primary: 6, back: 2, side: 3 }[this.slot]; this.apply(); }, { on: kit?.id === id, sub: `${g.cal}${g.cal[0] === '.' || /ga|mm/.test(g.cal) ? '' : ' mm'}, ${(g.kg * 2.205).toFixed(1)} lb` }));
    this.totals(40, 838);
    if (!kit) return;
    const g = GUNS[kit.id], row = (i, name) => { this.label(name, 40, 474 + i * 66 + 38, 26, INK); return 474 + i * 66; };
    let y = row(0, 'Sight'); [...(g.builtin ? [['builtin', g.builtin]] : []), ...Object.entries(OPTICS).filter(([k, o]) => !(g.cat === 'pistol' && o.big)).map(([k, o]) => [k, o.name])].forEach(([k, name], i) => this.button(200 + i * 150, y, 143, 58, name, () => { kit.optic = k; this.apply(); }, { on: (kit.optic ?? 'irons') === k, small: true }));
    y = row(1, 'Attachments'); const toggle = (i, k, name, can) => this.button(200 + i * 265, y, 250, 58, name, () => { kit[k] = !kit[k]; this.apply(); }, { on: can && kit[k], off: !can, small: true });
    toggle(0, 'supp', g.quiet ? 'Suppressor (built in)' : 'Suppressor', !g.quiet); toggle(1, 'grip', 'Foregrip', !!g.u); toggle(2, 'laser', g.dbal ? 'Laser + light (built in)' : 'Laser + light', !!g.l && !g.dbal);
    y = row(2, 'Bullets'); const types = ammoFor(g.cal), now = types.includes(kit.ammo) ? kit.ammo : types[0]; types.forEach((k, i) => this.button(200 + i * 212, y, 202, 58, AMMO[k].name, () => { kit.ammo = k; this.apply(); }, { on: now === k, small: true, sub: AMMO[k].text }));
    y = row(3, 'Magazine'); const cap = kit.mag ?? g.cap; g.mags.forEach((m, i) => this.button(200 + i * 175, y, 165, 58, `${m.cap}${m.drum ? ' drum' : ''}`, () => { kit.mag = m.cap; this.apply(); }, { on: cap === m.cap, small: true, sub: m.cap === g.cap ? 'Standard' : m.drum ? '' : m.cap < g.cap ? 'Short' : 'Long' }));
    y = row(4, 'Spare mags'); const set = n => { wear.mags[this.slot] = Math.max(0, Math.min(20, wear.mags[this.slot] + n)); this.wearNow(); }; this.button(200, y, 80, 58, '-', () => set(-1)); this.label(`${wear.mags[this.slot]}`, 305, y + 41, 34, AMBER, 700); this.button(370, y, 80, 58, '+', () => set(1));
    this.label(`${Math.round(magKg(g, cap) * wear.mags[this.slot] * 2.205 * 10) / 10} lb`, 475, y + 40, 26);
  }
  style() { // how real it is, how hard it is
    const now = myRules(), on = styleNow(), pick = (k, x, y, wide) => { const [name, list] = CHOICES[k]; this.label(name, x, y, 25, INK, 600); list.forEach(([v, t], i) => this.button(x + i * (wide + 8), y + 12, wide, 54, t, () => setRules({ [k]: v }), { on: now[k] === v, small: true })); };
    Object.entries(STYLES).forEach(([k, s], i) => this.button(40 + i * 303, 116, 293, 92, s.name, () => setRules(s.set), { on: on === k, sub: s.text }));
    pick('level', 40, 246, 140); pick('look', 660, 246, 188);
    ['health', 'heal', 'endless', 'recoil', 'jams'].forEach((k, i) => pick(k, 40, 344 + i * 98, 188)); ['tired', 'straight', 'marks', 'pace'].forEach((k, i) => pick(k, 660, 344 + i * 98, 188));
    this.label(on ? 'Pick a style, then change anything you like.' : 'This is your own mix. Press a style to go back.', 660, 748, 24, on ? DIM : AMBER); this.label('Health and magazines change with the next mission.', 660, 782, 24); if (this.game.match?.duel) this.label("This match uses the challenger's style.", 660, 816, 24, AMBER);
  }
  settings() {
    const s = this.game.player.settings, p = this.game.player, row = (y, name, value, less, more) => { this.label(name, 60, y + 46, 32, INK); this.button(620, y, 90, 70, '-', less); this.label(value, 750, y + 46, 32, AMBER); this.button(950, y, 90, 70, '+', more); };
    row(140, 'Gun angle in your hand', s.aim ? `${s.aim > 0 ? '+' : ''}${s.aim}°` : 'Natural', () => { s.aim -= 1; p.save(); }, () => { s.aim += 1; p.save(); });
    row(240, 'Turning speed', `${s.turn}°/s`, () => { s.turn = Math.max(40, s.turn - 15); p.save(); }, () => { s.turn = Math.min(240, s.turn + 15); p.save(); });
    row(340, 'Your height', `${(p.head.y - p.feet.y).toFixed(2)} m`, () => { p.boost -= 0.05; }, () => { p.boost += 0.05; });
    const f = this.game.fps; this.label(`Speed: ${f.now} pictures a second (72 is smooth), slowest ${f.low}, sharpness ${Math.round((this.game.sharp?.now ?? 1) * 100)}%${this.game.sharp?.stuck ? ' (S)' : ''}`, 60, 480, 30, INK);
    const slow = slowest(4); this.label(FORM.url ? 'If the game feels jumpy, press Give feedback below. These lines are sent with it.' : slow.length ? 'Tell Claude these lines, slowest first:' : 'Play a few missions, then look here: it lists the slowest ones.', 60, 526, 26); slow.forEach((t, i) => this.label(t, 60, 566 + i * 34, 26, INK)); if (FORM.url) this.button(60, 690, 330, 70, 'Give feedback', () => { note.state = ''; this.page = 'feedback'; }, { small: true });
    this.label('Model credits are on the web page you started from.', 60, H - 60, 24);
  }
  range() {
    const r = this.game.range, row = (y, name, sub) => { this.label(name, 50, y + 38, 32, INK, 600); this.label(sub, 50, y + 72, 23); };
    row(130, 'Practice soldiers', '50 of them, 5 shoot at a time'); ['Off', 'Standing', 'Walking', 'Shoot back'].forEach((t, i) => this.button(560 + i * 170, 130, 160, 78, t, () => r.setDrill(i), { on: r.drill === i, small: true }));
    row(250, 'Clays', `Hit ${r.score.clays} of ${r.score.thrown}`); ['One by one', 'Nonstop'].forEach((t, i) => this.button(560 + i * 170, 250, 160, 78, t, () => { r.auto = !!i; r.drawPanel(); }, { on: r.auto === !!i, small: true })); this.button(900, 250, 330, 78, 'New score', () => { r.score = { clays: 0, thrown: 0 }; }, { small: true });
    row(370, 'Targets', 'Falling, popping up, sliding, plates, bottles, melons, gas tanks'); this.button(900, 370, 330, 78, 'Stand everything up', () => { r.reset(); this.hide(); }, { small: true }); if (this.game.yard) { this.label('Take me to', 50, 758, 32, INK, 600); STOPS.forEach(([t], i) => this.button(330 + i * 228, 720, 218, 78, t, () => { this.hide(); this.game.yard.visit(i); }, { small: true })); }
    if (this.game.phone) row(490, 'Your guns', 'Pick them on the Guns page, attachments and ammunition too'); else { row(490, 'Buttons on the range', 'The box on your right does all of this without the menu. Push it with your hand'); row(590, 'Wall of weapons', 'On your left. Point at anything and squeeze grip: it flies to your hand. Let go close to the wall to hang it back'); }
  }
  controls() {
    (this.game.phone ? [['Left thumb', 'Move. Push far forward to run'], ['Right thumb', 'Look around. You can also look while holding Fire'], ['Aim', 'Look through the sight. Again to stop'], ['Fire', 'Shoot. When the gun is empty it reloads'], ['Reload', 'Swaps the magazine, or loads shell by shell. Fire stops it'], ['Semi / Auto / Safe', 'Turns the fire switch on the gun'], ['Light', 'Laser, light, both, off'], ['Night vision, Thermal', 'Flips the goggles down or up'], ['Viewer', 'Holds the thermal viewer to your eye. Again to put it away'], ['Zoom in, Zoom out', 'With a scope or the viewer'], ['Pistol, Sniper, Rifle', 'Changes guns'], ['Frag, Flash', 'Tap to throw. Hold to wait with the pin out'], ['Knife', 'Go close. From behind it is silent'], ['Heal', 'Hold it until the wound is treated. Let go to pause'], ['Crouch', 'Crouch, lie down, stand up'], ['Team', 'Tap: wait or follow. Hold and look: they go there'], ['Orange button', 'Doors, hostages, guns on the ground: whatever is in reach']] : [['Three-line button, left', 'This menu. Or A or X with an empty hand'], ['Grip button', 'Hold guns, magazines, bolts, grenades. Works on the ground too'], ['Trigger', 'Shoot. Pull the pin of a grenade. Attack with the knife'], ['Trigger, support hand', 'Laser, light, both, off'], ['A or X, gun hand', 'Drop the magazine'], ['B or Y, gun hand', 'Fire switch: safe, semi, auto'], ['A/B or X/Y, support hand', 'Scoped guns: set target distance'], ['Reload', 'New magazine from chest or belt, push it in, pull the bolt'], ['Rest the gun', 'Lower it onto the ground, a wall or a box. Legs fold out alone'], ['Crouch, lie down', 'Do it for real. Lying down, your chest gun is on your right'], ['Left stick', 'Move. Press it down to sprint. At a door: kick it'], ['Right stick', 'Turn. Through a scope: up and down zooms'], ['Press the right stick', 'Team waits or follows. Hold it and point: they go there'], ['B or Y, empty hand', 'Tap: see your wounds. Hold: treat them. Trigger: next wound'], ['Grip at your forehead', 'Night vision or thermal goggles down or up'], ['On your body', 'Rifle: chest. Second gun: right shoulder. Pistol: right hip'], ['', 'Knife: left hip. Grenades: chest. Thermal viewer: belt, trigger zooms'], ['Knife, B or Y', 'Flip it. Point up slashes, point down stabs']])
      .forEach(([k, v], i) => { this.label(k, 50, 134 + i * 40.6, 25, AMBER, 600); this.label(v, 440, 134 + i * 40.6, 25, INK); });
  }
  weight() { // everything on you with full magazines, in kilograms
    const { kit, wear } = this.game; let kg = wearKg(wear) + 1.2; for (const s in kit) if (kit[s]) { const g = GUNS[kit[s].id], cap = kit[s].mag ?? g.cap; kg += gunKg(kit[s]) + magKg(g, cap) * wear.mags[s]; } return kg;
  }
  totals(x, y) { const kg = this.weight(), top = FIT.top * pace(kg) * GEAR.shoes[this.game.wear.shoes].quick; this.label(`${Math.round(kg * 2.205)} lb (${Math.round(kg)} kg)`, x, y, 34, AMBER, 700); this.label(`Sprint ${(top * 2.237).toFixed(1)} mph, all-day pace ${(FIT.steady * pace(kg) ** 1.2 * 2.237).toFixed(1)} mph`, x + 260, y, 26, INK); }
  gear() {
    const w = this.game.wear, names = { clothes: 'Clothes', shoes: 'Shoes', helmet: 'Helmet', nvg: 'Goggles', viewer: 'Viewer', vest: 'Armor', cloak: 'Camouflage', gloves: 'Hands', med: 'First aid' };
    Object.entries(GEAR).forEach(([k, list], i) => {
      const y = 108 + i * 61; this.label(names[k], 40, y + 36, 25, INK);
      Object.entries(list).forEach(([id, o], j) => this.button(180 + j * 176, y, 168, 55, o.name, () => { w[k] = id; this.wearNow(); }, { on: w[k] === id, small: true, sub: [o.kg ? `${Math.round(o.kg * 2.205)} lb` : '', o.text].filter(Boolean).join('. ') }));
    });
    [['bomb1', 'Right chest'], ['bomb2', 'Left chest']].forEach(([k, name], i) => {
      const y = 108 + (Object.keys(GEAR).length + i) * 61; this.label(name, 40, y + 36, 25, INK); ['none', 'frag', 'flash', 'smoke', 'c4'].forEach((id, j) => this.button(180 + j * 143, y, 135, 55, id === 'c4' ? 'Charge' : id === 'none' ? 'Empty' : BOMBS[id].name.split(' ')[0], () => { w.bombs[k + 'Kind'] = id; w.bombs[k] = id === 'none' ? 0 : w.bombs[k] || 2; this.wearNow(); }, { on: (w.bombs[k + 'Kind'] ?? 'none') === id, small: true }));
      const add = n => { w.bombs[k] = Math.max(0, Math.min(6, w.bombs[k] + n)); this.wearNow(); }; this.button(900, y, 50, 55, '-', () => add(-1)); this.label(`${w.bombs[k]}`, 966, y + 38, 30, AMBER, 700); this.button(1000, y, 50, 55, '+', () => add(1));
    });
    this.totals(40, 806);
    const preset = (i, name, sub, set) => this.button(1066, 554 + i * 73, 190, 65, name, () => { set(); this.wearNow(true); }, { sub, small: true }), g = this.game;
    preset(0, 'Light', 'Pistol, shirt', () => { g.wear = JSON.parse(JSON.stringify(LIGHT)); g.kit.primary = g.kit.back = null; }); preset(1, 'Delta', 'Plates, rifle', () => g.resetKit());
    preset(2, 'Everything', 'About 100 lb', () => { g.resetKit(); g.wear = { ...g.wear, helmet: 'heavy', vest: 'full', med: 'medic', mags: { primary: 8, back: 4, side: 4 }, bombs: { bomb1: 4, bomb2: 4, bomb1Kind: 'smoke', bomb2Kind: 'frag' } }; });
    this.label('In a mission, gear changes at the next start.', 40, 838, 22);
  }
  async wearNow(guns) { const g = this.game; g.saveKit(); if (guns) for (const s in g.kit) await g.equip(s); if (g.mapId === 'range') g.player.renew(); this.draw(); }
  async apply() { this.game.saveKit(); await this.game.equip(this.slot); this.showGun(); this.draw(); }
  showGun() {
    this.preview.clear();
    if (this.page !== 'guns' || !this.open) return;
    const gun = this.game.player.guns[this.slot]; if (!gun) return;
    const c = gun.group.clone(true); c.position.set(0, 0, 0); c.quaternion.identity(); c.updateMatrixWorld(true);
    c.traverse(o => { if (o.material?.isShaderMaterial) o.visible = false; });
    const box = new THREE.Box3().setFromObject(c), size = box.getSize(a), k = Math.min(1, 0.95 / size.z); c.position.copy(box.getCenter(b)).negate();
    this.preview.add(c); this.preview.scale.setScalar(k);
    this.preview.position.set(0, 0.62, 0.1).applyMatrix4(this.main.mesh.matrixWorld); this.preview.rotation.set(0, this.main.mesh.rotation.y + Math.PI / 2, 0);
  }

  // ---------- Every frame ----------
  update(dt) {
    const p = this.game.player;
    if (this.note.mesh.visible) {
      this.noteLeft -= dt; const n = this.note.mesh; n.material.opacity = Math.min(1, Math.max(0, this.noteLeft)); if (this.noteLeft <= 0) n.visible = false;
      p.eyes.getWorldQuaternion(q); a.set(0, 0.2, -1.6).applyQuaternion(q).add(p.head); if (n.userData.on) n.position.lerp(a, Math.min(1, dt * 5)); else n.position.copy(a); n.userData.on = n.visible; n.quaternion.slerp(q, Math.min(1, dt * 6));
    } else this.note.mesh.userData.on = false;
    // wrist display on the back of the left hand
    const L = p.hands.left, w = this.wrist.mesh; w.visible = L.live && !this.flat && !this.open;
    if (w.visible) { w.quaternion.copy(L.model.quaternion).multiply(FACE); w.position.copy(a.set(-0.052, 0, 0.06).applyQuaternion(L.model.quaternion)).add(L.model.position); if ((this.tick = (this.tick ?? 0) - dt) < 0) { this.tick = 0.25; this.drawWrist(); } }
    // the turning model of you: small beside your view when hurt, large above the gear page
    const V3 = this.body, busy = Object.values(p.hands).find(h => h.treat), med = this.med.mesh; V3.turn += dt * 0.8; V3.group.visible = false; med.visible = !this.flat && !this.open && !p.dead && (p.view || !!busy);
    if (med.visible) {
      const yaw = new THREE.Euler().setFromQuaternion(p.eyes.getWorldQuaternion(q), 'YXZ').y; let t = yaw - (this.medYaw ?? yaw); t = Math.atan2(Math.sin(t), Math.cos(t)); this.medYaw = (this.medYaw ?? yaw) + t * Math.min(1, dt * 4);
      const at = (x, y, z) => a.set(x, y, z).applyAxisAngle(b.set(0, 1, 0), this.medYaw).add(p.head); med.position.copy(at(-0.36, -0.22, -0.62)); med.rotation.set(-0.25, this.medYaw + 0.4, 0, 'YXZ');
      const jobs = p.life.jobs(), job = busy ? jobs.find(j => j.key === busy.treat.job.key) : jobs[p.pick % Math.max(1, jobs.length)]; V3.show(0.19, p.wear, at(-0.13, -0.4, -0.6)); V3.mark(p.life, job, this.game.time);
      if ((this.medAt = (this.medAt ?? 0) - dt) < 0) { this.medAt = 0.2; V3.text(this.med.g, 640, 420, p, job); this.med.t.needsUpdate = true; }
    } else this.medYaw = undefined;
    if (!this.open) return;
    if (this.page === 'gear') { V3.show(0.72, this.game.wear, a.set(1.02, -0.62, 0.12).applyMatrix4(this.main.mesh.matrixWorld)); V3.mark(null); }
    this.preview.rotation.y += dt * 0.35;
    let over = null, hot = -1;
    for (const h of Object.values(p.hands)) {
      const ray = this.rays[h.side]; ray.visible = h.live; if (!h.live) continue;
      const m = this.main.mesh, n = a.set(0, 0, 1).applyQuaternion(m.quaternion), d = b.set(0, 0, -1).applyQuaternion(h.aimQ), t = m.position.clone().sub(h.pos).dot(n) / d.dot(n);
      ray.position.copy(h.pos); ray.quaternion.copy(h.aimQ); ray.scale.z = t > 0 && t < 4 ? t : 1;
      if (!(t > 0 && t < 5)) continue;
      const hit = d.clone().multiplyScalar(t).add(h.pos), l = m.worldToLocal(hit.clone()), x = (l.x / 1.35 + 0.5) * W, y = (0.5 - l.y / (1.35 * H / W)) * H;
      const i = this.buttons.findIndex(k => x > k.x && x < k.x + k.w && y > k.y && y < k.y + k.h);
      if (i >= 0 || !over) { over = hit; if (i >= 0) hot = i; }
      if (h.pressed(0) && i >= 0 && this.buttons[i].act) { play('click', { volume: 0.6 }); h.buzz(0.4, 20); this.buttons[i].act(); if (this.open) this.draw(); return; }
      if (h.pressed(4) && this.game.frame > this.since && this.game.mission && !this.game.over) { this.hide(); return; }
    }
    this.pointer.visible = !!over; if (over) this.pointer.position.copy(over);
    if (hot !== this.over) { this.over = hot; this.draw(); } else if (this.page === 'settings' && (this.tick2 = (this.tick2 ?? 0) - dt) < 0) { this.tick2 = 0.5; this.draw(); }
  }
  drawWrist() {
    const clampBar = x => Math.max(0, Math.min(1, x));
    const { g, t } = this.wrist, game = this.game, p = game.player, gun = Object.values(p.hands).find(h => h.item?.type === 'grip')?.item.gun;
    g.fillStyle = '#0b0f0c'; g.beginPath(); g.roundRect(0, 0, 256, 200, 22); g.fill(); g.textAlign = 'left';
    const say = (s, y, size, color) => { g.fillStyle = color; g.font = `600 ${size}px ${FONT}`; g.fillText(s, 14, y, map && y < 100 ? 118 : 230); }, map = game.match?.map;
    if (gun) { say(`${(gun.mag ?? 0) + (gun.chamber === 'live' ? 1 : 0)}  ${gun.modeName}`, 48, gun.lens ? 32 : 42, gun.mag === null || gun.chamber !== 'live' ? '#ff7a5a' : '#c9f2c0'); say(`${gun.lens ? `${Math.round(gun.zero)} m  ${gun.zoom.toFixed(gun.zoom < 10 ? 1 : 0)}x` : gun.name}${p.endless ? '' : `  +${(p.ammo[gun.slot] ?? []).length}`}`, 84, 26, '#93a896'); } else say(game.clock(), 48, 42, '#c9f2c0'); if (map) game.match.map(g, 142, 6, 104);
    if (gun?.lens && game.wind.base && !map) { // wind meter: the arrow is where the wind pushes, up = away from you
      a.set(0, 0, -1).applyQuaternion(p.eyes.getWorldQuaternion(q)); const side = game.wind.across(a), on = (game.wind.v.x * a.x + game.wind.v.z * a.z) / (Math.hypot(a.x, a.z) || 1);
      g.save(); g.translate(218, 30); g.rotate(Math.atan2(side, on)); g.fillStyle = '#8fc7ff'; g.beginPath(); g.moveTo(0, -19); g.lineTo(12, 2); g.lineTo(4, 0); g.lineTo(4, 18); g.lineTo(-4, 18); g.lineTo(-4, 0); g.lineTo(-12, 2); g.fill(); g.restore();
      g.fillStyle = '#8fc7ff'; g.textAlign = 'right'; g.font = `600 24px ${FONT}`; g.fillText(Math.round(game.wind.mph), 196, 32); g.font = `600 17px ${FONT}`; g.fillText('mph', 197, 51); g.textAlign = 'left';
    }
    const [goal, pal] = (game.objective?.() ?? '').split('\n'); if (pal) { say(goal, 111, 24, AMBER); say(pal, 134, 21, '#7fb2ff'); } else say(goal, 128, 26, AMBER); // your friend's line under what there is to do
    const L = p.life, points = L.hp !== undefined, full = points ? L.hp / 100 : clampBar(1 - L.loss / 0.5); say(points ? `${Math.ceil(L.hp)} health  ${Math.ceil(L.shield)} armor` : `${Math.round(100 - L.loss * 100)}%  ${Math.round(L.pulse)} bpm${L.flow > 1 ? '  BLEEDING' : ''}`, 154, 22, L.flow > 1 ? '#ff7a5a' : '#93a896');
    g.fillStyle = '#26302a'; g.fillRect(14, 163, 228, 12); g.fillRect(14, 180, 228, 8); g.fillStyle = full > 0.6 ? '#c2412f' : '#ff5a40'; g.fillRect(14, 163, 228 * full, 12); g.fillStyle = '#6fa8d0'; g.fillRect(14, 180, 228 * (points ? L.shield / Math.max(1, L.most) : L.energy), 8); t.needsUpdate = true;
  }
}
