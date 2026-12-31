// Friends: who they are, whether they are online, and the direct line to each of them.
// No accounts and no list of players anywhere: your friends are saved on this device only. A free meeting service (PeerJS) only helps two devices find each other, the rest goes straight between them
import { MAPS, ARENAS, FIELDS, TOGETHER, BATTLES, BATTLE, VERSUS, myRules } from './data.js';
import { pick, play } from './core.js';

export const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', LONG = 8, MOST = 12; // no 0, O, 1 or I: they look the same
const FRONT = 'vr-shooter-friend-', NAMES = ['Falcon', 'Badger', 'Cobra', 'Raven', 'Wolf', 'Hawk', 'Tiger', 'Viper', 'Bison', 'Otter', 'Lynx', 'Moose'];
const luck = n => [...crypto.getRandomValues(new Uint8Array(n))], secret = () => luck(16).map(x => x.toString(16).padStart(2, '0')).join('');
export const clean = t => String(t ?? '').replace(/[^A-Za-z0-9 ]/g, '').trim().slice(0, 12), nice = code => code.replace(/(.{4})(?=.)/, '$1-');
const proof = async (...parts) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(parts.join('|'))))].map(x => x.toString(16).padStart(2, '0')).join('');

export class Friends {
  constructor(game) {
    this.game = game; const s = JSON.parse(localStorage.getItem('shooter-friends') ?? 'null');
    this.id = s?.id ?? luck(LONG).map(x => LETTERS[x % 32]).join(''); this.token = s?.token ?? secret(); this.name = s?.name ?? `${pick(NAMES)} ${2 + luck(1)[0] % 97}`; this.list = s?.list ?? []; this.no = s?.no ?? [];
    this.links = new Map(); this.all = new Set(); this.asks = new Map(); this.dare = this.sent = null; this.state = ''; this.run = secret();
    if (this.list.length) setTimeout(() => this.start(), 0); setInterval(() => this.beat(), 1000); addEventListener('pagehide', () => this.peer?.destroy());
  }
  save() { localStorage.setItem('shooter-friends', JSON.stringify({ id: this.id, token: this.token, name: this.name, list: this.list, no: this.no })); }
  get now() { return performance.now() / 1000; }
  friend(id) { return this.list.find(f => f.id === id); }
  link(id) { const l = this.links.get(id); return l?.ok ? l : null; } // only when they proved who they are
  get online() { return this.list.filter(f => this.link(f.id)); }
  redraw() { const ui = this.game.ui; if (ui?.open && /friends|missions/.test(ui.page)) ui.draw(); }

  // ---------- The meeting service ----------
  async start() {
    if (this.on) return; this.on = true; this.state = 'Connecting...';
    try { if (!window.Peer) await import('../vendor/peerjs.min.js'); this.meet(); } catch { this.on = false; this.state = 'No internet'; this.redraw(); }
  }
  meet() {
    const peer = this.peer = new window.Peer(FRONT + this.id, { token: this.token, debug: 0, ...globalThis.BROKER }); this.upAt = this.now;
    peer.on('open', () => { this.state = ''; for (const f of this.list) this.dial(f); this.redraw(); });
    peer.on('connection', c => this.take(c, c.peer.slice(FRONT.length)));
    peer.on('error', e => { if (e.type === 'peer-unavailable') return; this.state = 'No connection. Trying again...'; this.redraw(); });
  }
  dial(f) { if (!this.peer?.open || this.link(f.id)) return; f.tried = this.now; const c = this.peer.connect(FRONT + f.id, { reliable: true, serialization: 'json' }); if (c) this.take(c, f.id, true); }
  take(c, id, mine) {
    if (id.length !== LONG || this.all.size > 60) return c.close(); const l = { c, id, mine, nonce: secret(), quiet: 0, since: this.now, ok: false };
    c.on('open', () => { l.quiet = 0; c.send(['hi', l.nonce, this.run]); });
    c.on('data', d => { l.quiet = 0; if (Array.isArray(d) && typeof d[0] === 'string') this.got(l, ...d).catch(e => console.error(e)); });
    c.on('close', () => this.drop(l)); c.on('error', () => this.drop(l)); this.all.add(l);
  }
  drop(l) {
    this.all.delete(l); try { l.c.close(); } catch { } if (this.links.get(l.id) !== l) return; this.links.delete(l.id); if (this.dare?.from === l.id) this.dare = null; if (this.sent?.to === l.id) this.sent = null;
    if (l.ok) this.game.match?.gone?.(l.id); this.redraw();
  }
  beat() { // once a second: say what you are doing, notice who went quiet, look again for friends who are away
    const t = this.now, g = this.game; if (!this.peer) return;
    for (const l of [...this.all]) { if (++l.quiet > (g.match?.live && !g.match.round || g.loading ? 90 : 18) || !this.friend(l.id) && !this.asks.has(l.id) && t - l.since > 90) { this.drop(l); continue; } if (l.c.open && t - (l.sent ?? 0) > 4) { l.sent = t; l.c.send(['st', this.doing]); } }
    if (this.doing !== this.did) { this.did = this.doing; for (const l of this.links.values()) if (l.ok) l.c.send(['st', this.doing]); }
    if (this.peer.destroyed && t - this.upAt > 8) this.meet(); else if (this.peer.disconnected && !this.peer.destroyed && t - (this.again ?? 0) > 5) { this.again = t; this.peer.reconnect(); }
    for (const f of this.list) if (!this.link(f.id) && !(f.asked && this.links.has(f.id)) && t - (f.tried ?? 0) > (g.ui.open && g.ui.page === 'friends' ? 8 : 25)) this.dial(f);
    for (const k of ['dare', 'sent']) if (this[k] && t > this[k].till) { this[k] = null; this.redraw(); }
  }
  get doing() { const g = this.game; return g.ui.flat ? 'On the start page' : g.match?.live ? 'In a match' : g.over || g.ui.open || !g.mission ? 'In the menu' : `Playing ${MAPS[g.mission].name}`; }
  send(id, ...m) { const l = this.link(id); if (l?.c.open) l.c.send(m); }

  // ---------- What arrives. Everything in it is checked: it comes from another device ----------
  async got(l, what, ...m) {
    const f = this.friend(l.id);
    if (what === 'hi') {
      const old = this.links.get(l.id), first = x => x.mine ? this.id : l.id; l.run = m[1];
      if (old && old !== l) { if (old.run === l.run && first(old) < first(l)) return this.drop(l); this.links.set(l.id, l); this.all.delete(old); old.c.close(); l.ok = false; } // both called at once: keep the same one on both sides. A restarted game always gets a new line
      this.links.set(l.id, l); if (f?.asked) l.c.send(['ask', this.name, f.key]); else if (f) l.c.send(['me', this.name, await proof(f.key, String(m[0]), this.id), this.doing]);
    } else if (what === 'me') { if (f && !f.asked && m[1] === await proof(f.key, l.nonce, l.id)) { l.ok = true; l.doing = String(m[2] ?? '').slice(0, 40); const n = clean(m[0]); if (n && n !== f.name) { f.name = n; this.save(); } this.redraw(); } }
    else if (what === 'ask') {
      const name = clean(m[0]) || 'Someone', key = String(m[1]); if (!/^[0-9a-f]{32}$/.test(key) || this.no.includes(l.id)) return;
      if (f?.asked) { f.key = key < f.key ? key : f.key; this.agreed(l, f, name); } // you both asked each other
      else if (f?.key === key) { l.ok = true; l.c.send(['yes', this.name]); l.c.send(['st', this.doing]); this.redraw(); } // you said yes while they were away
      else if (this.asks.size < 6) { const known = this.asks.has(l.id); this.asks.set(l.id, { name, key }); if (!known) this.tell(`${name} wants to be friends`, 'Open the menu, then Friends'); this.redraw(); }
    } else if (what === 'yes') { if (f?.asked) this.agreed(l, f, clean(m[0]) || 'Friend'); }
    if (!l.ok) return;
    if (what === 'st') { l.doing = String(m[0]).slice(0, 40); this.redraw(); }
    else if (what === 'dare') { const o = m[0] ?? {}; const team = typeof o.mission === 'string' && Object.hasOwn(TOGETHER, o.mission) ? o.mission : null; if (!(team === 'battle' ? BATTLES : team ? [team] : [...ARENAS, ...FIELDS]).includes(o.map) || ![3, 5, 7].includes(o.rounds)) return; if (this.game.match?.live) return this.send(l.id, 'no'); this.dare = { from: l.id, mission: team, map: o.map, rounds: o.rounds, night: !!o.night, rules: { ...(typeof o.rules === 'object' && o.rules) }, till: this.now + 45 }; this.tell(`${f.name} ${team ? 'invites you to a mission' : 'challenges you'}`, 'Open the menu to answer'); this.redraw(); }
    else if (what === 'no') { if (this.sent?.to === l.id) { this.sent = null; this.tell(`${f.name} can't play now`, ''); this.redraw(); } }
    else if (what === 'go') { if (this.sent?.to === l.id) { const s = this.sent; this.sent = null; this.begin(l.id, s, true); } }
    else if (what === 'off') { if (this.dare?.from === l.id) { this.dare = null; this.redraw(); } }
    else if (what === 'g') { const D = this.game.match; if (D?.live && D.id === l.id) D.got(l.id, ...m); else if (m[0] === 'here' && !this.starting) this.send(l.id, 'g', 'bye'); } // they started, but you had just cancelled
  }
  agreed(l, f, name) { delete f.asked; f.name = name; l.ok = true; this.asks.delete(f.id); this.save(); l.c.send(['yes', this.name]); l.c.send(['st', this.doing]); this.tell(`${name} is your friend now`, 'They are online'); this.redraw(); }
  tell(text, sub) { if (this.game.ui.flat) return; this.game.ui.say(text, sub, 6); play('beep', { volume: 0.5 }); }

  // ---------- What you do ----------
  add(code) { // returns what went wrong, or nothing
    code = code.toUpperCase(); if (code.length !== LONG) return `A code has ${LONG} letters and numbers`; if (code === this.id) return 'That is your own code'; if (this.friend(code)) return 'Already on your list'; if (this.list.length >= MOST) return `Your list is full (${MOST})`;
    this.no = this.no.filter(x => x !== code); if (this.asks.has(code)) return this.accept(code); const f = { id: code, name: nice(code), key: secret(), asked: true }; this.list.push(f); this.save(); this.start(); const l = this.links.get(code); if (l?.c.open) l.c.send(['ask', this.name, f.key]); else this.dial(f);
  }
  accept(id) { const a = this.asks.get(id), l = this.links.get(id); if (!a || this.list.length >= MOST) return; this.asks.delete(id); this.list = [...this.list.filter(f => f.id !== id), { id, name: a.name, key: a.key }]; this.save(); if (l?.c.open) { l.ok = true; l.c.send(['yes', this.name]); l.c.send(['st', this.doing]); } this.redraw(); }
  refuse(id) { this.asks.delete(id); this.no = [...this.no, id].slice(-50); this.save(); }
  remove(id) { this.list = this.list.filter(f => f.id !== id); this.save(); const l = this.links.get(id); if (l) this.drop(l); }
  rename(name) { this.name = clean(name) || this.name; this.save(); }
  challenge(id) { if (this.sent) this.send(this.sent.to, 'off'); const mission = VERSUS.team ? VERSUS.job ?? 'city' : null; this.sent = { to: id, mission, map: mission === 'battle' ? BATTLE.map : mission ?? VERSUS.with ?? 'bowl', rounds: VERSUS.first ?? 3, night: this.game.late, rules: { ...myRules() }, till: this.now + 45 }; const { map, rounds, night, rules } = this.sent; this.send(id, 'dare', { mission, map, rounds, night, rules }); }
  cancel() { if (this.sent) this.send(this.sent.to, 'off'); this.sent = null; }
  answer(yes) { const d = this.dare; this.dare = null; if (!d) return; this.send(d.from, yes ? 'go' : 'no'); if (yes) this.begin(d.from, d, false); }
  async begin(id, { mission, map, rounds, night, rules }, host) {
    const g = this.game, late = g.late; this.starting = true; while (g.loading) await new Promise(go => setTimeout(go, 200));
    this.duel = { id, name: this.friend(id)?.name ?? 'Friend', host, rounds, rules }; if (mission) { g.pair = { host }; if (mission === 'battle') MAPS.battle.map = map; } else MAPS.friends.map = map; g.late = night; await g.start(mission ?? 'friends'); g.late = late; MAPS.battle.map = BATTLE.map; this.starting = false;
  }
}
