// How smooth every mission ran on this device, kept until the next version. Settings shows it, so nobody has to watch numbers while playing
import { MAPS } from './data.js';

const KEY = 'shooter-speed', version = document.querySelector('#version')?.textContent ?? '', old = JSON.parse(localStorage.getItem(KEY) ?? '{}');
const all = old.version === version ? old.all : {}; let unsaved = 0;

export function clock(game, fps, goal) { // once a second while you play
  if (!game.mission || game.over || game.ui.open || fps < 5) return; // under 5: the headset was taken off
  const e = all[game.mission + (game.world.night ? ' at night' : '')] ??= { seconds: 0, pictures: 0, smooth: 0 }; e.seconds++; e.pictures += fps; if (fps >= goal - 4) e.smooth++;
  if (++unsaved >= 5) { unsaved = 0; localStorage.setItem(KEY, JSON.stringify({ version, all })); }
}
export const slowest = n => Object.entries(all).filter(([, e]) => e.seconds >= 20).sort((a, b) => a[1].smooth / a[1].seconds - b[1].smooth / b[1].seconds).slice(0, n) // the worst first
  .map(([id, e]) => { const [map, night] = id.split(' at '); return `${MAPS[map]?.name ?? map}${night ? ' at night' : ''}: ${Math.round(e.pictures / e.seconds)} a second, smooth ${Math.round(e.smooth / e.seconds * 100)}% of the time`; });
