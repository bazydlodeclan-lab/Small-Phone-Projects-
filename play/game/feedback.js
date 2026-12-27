// "Give feedback": what players like and don't like, sent to the owner's Google Form. No name, no account.
import { slowest } from './speed.js';
export const FORM = { url: '', field: '' }; // the form's address and the name of its one question. While empty, the button stays hidden
export const TOPICS = ['Guns', 'Graphics', 'Enemies', 'Maps', 'Missions', 'Reloading', 'Recoil', 'Hits and damage', 'Moving', 'Controls', 'Sound', 'Smoothness'];
export const note = { stars: 0, says: {}, text: '', state: '' };

export const summary = game => {
  const of = v => TOPICS.filter(t => note.says[t] === v).join(', ') || '-', f = game.fps;
  return [document.querySelector('#version')?.textContent ?? '', game.phone ? 'phone' : 'headset', `${note.stars || '-'}/5`, `Like: ${of(1)}`, `Don't like: ${of(-1)}`, `Last mission: ${game.mission ?? '-'}`, `Speed ${f.now}, slowest ${f.low}`, ...slowest(3), note.text.trim() || '-'].join(' | ');
};
export async function send(game) {
  note.state = 'Sending...'; game.ui.draw();
  try {
    await fetch(FORM.url, { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ [FORM.field]: summary(game) }) });
    Object.assign(note, { stars: 0, says: {}, text: '', state: 'Sent. Thank you!' });
  } catch { note.state = 'Not sent. Check the internet and press Send again'; }
  game.ui.draw();
}
// the headset's own keyboard in VR, a text box on the phone
export function type(game) {
  const box = document.createElement('textarea'), wrap = document.createElement('div'), done = document.createElement('button'); box.value = note.text; box.maxLength = 1000; box.placeholder = 'What should we fix or add?'; done.textContent = 'Done';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:99;background:#1d2420;padding:12px;display:flex;gap:12px'; box.style.cssText = 'flex:1;min-width:0;font:18px system-ui;padding:12px;border-radius:8px;border:0;background:#2c352f;color:#f1efe6;resize:none'; done.style.cssText = 'flex:none;width:auto;margin:0;font:600 18px system-ui;padding:0 24px;border:0;border-radius:8px;background:#f0a23a;color:#191d1a';
  let over = false; const close = () => { if (over) return; over = true; note.text = box.value; wrap.remove(); game.ui.draw(); };
  box.oninput = () => { note.text = box.value; game.ui.draw(); }; done.onclick = close; if (!game.phone) box.onblur = close;
  wrap.append(box, done); document.body.append(wrap); box.focus();
}
