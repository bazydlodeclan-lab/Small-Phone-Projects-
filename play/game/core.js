// Shared helpers: loading files, random numbers and all sounds
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { lit } from './light.js';

const textures = new KTX2Loader().setTranscoderPath('../vendor/addons/libs/basis/');
// the website now and then fails to hand over a file: ask again, up to three more times
const ask = globalThis.fetch.bind(globalThis);
globalThis.fetch = async (what, how) => {
  const own = (how?.method ?? what.method ?? 'GET') === 'GET' && new URL(what.url ?? what, location).origin === location.origin;
  for (let n = 1; ; n++) {
    try { const r = await ask(what, how); if (r.status < 500 || !own || n > 3) return r; } catch (e) { if (!own || n > 3) throw e; }
    await new Promise(go => setTimeout(go, 400 * n));
  }
};
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(textures);
export const setup = renderer => textures.detectSupport(renderer);
const cache = new Map();
const fetched = (kept, k, job) => { kept.set(k, job); job.catch(() => kept.delete(k)); }; // a download that failed may be tried again

// The headset has far less graphics memory than a PC, so there everything except guns and hands gets half-size pictures
const HEADSET = /OculusBrowser/.test(navigator.userAgent), LIMIT = 512;
async function shrink(textures) {
  if (!HEADSET) return;
  await Promise.all([...new Set([...textures].map(t => t.source))].map(async s => {
    const p = s.data; if (p?.width && !(p instanceof ImageBitmap)) return; const k = LIMIT / Math.max(p?.width ?? 0, p?.height ?? 0); if (!(k < 1)) return;
    s.data = await createImageBitmap(p, { resizeWidth: Math.round(p.width * k), resizeHeight: Math.round(p.height * k), resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); p.close?.(); s.needsUpdate = true;
  }));
}

export function load(path) {
  if (!cache.has(path)) fetched(cache, path, loader.loadAsync(`./assets/${path}.glb`).then(async gltf => {
    const pictures = new Set();
    gltf.scene.traverse(o => {
      if (!o.isMesh) return;
      const m = o.material;
      if (m.transmission) { // real glass would draw the whole scene twice, so windows become plain see-through holes
        const glass = m.transmissionMap; m.transmission = 0; m.transmissionMap = null;
        if (glass) m.onBeforeCompile = x => { lit(x); x.uniforms.tGlass = { value: glass }; x.fragmentShader = x.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tGlass;').replace('#include <map_fragment>', '#include <map_fragment>\nif (texture2D(tGlass, vMapUv).r > 0.5) discard;'); };
        else { m.transparent = true; m.opacity = 0.25; m.depthWrite = false; }
      }
      // a solid part marked see-through because of one small window: its inside got painted over its outside
      if (m.transparent && m.map && m.opacity > 0.95 && o.geometry.index?.count > 1200) Object.assign(m, { depthWrite: true }, /^(guns|acc)\//.test(path) ? { alphaTest: 0.1 } : { alphaTest: 0.42, transparent: false });
      m.forceSinglePass = true; // see-through things seen from both sides would be drawn twice
      for (const k of ['map', 'normalMap']) if (m[k]) m[k].anisotropy = 4;
      for (const v of Object.values(m)) if (v?.isTexture && !v.name.startsWith('sheet')) pictures.add(v); // a sheet holds many small pictures and stays as it is
    });
    if (!/^(guns|acc)\//.test(path)) await shrink(pictures);
    gltf.scene.updateMatrixWorld(true);
    return gltf;
  }));
  return cache.get(path);
}
const pictures = new Map();
export function tex(name, color) {
  if (!pictures.has(name)) fetched(pictures, name, textures.loadAsync(`./assets/tex/${name}.ktx2`).then(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (color) t.colorSpace = THREE.SRGBColorSpace; return t; }));
  return pictures.get(name);
}
// frees the graphics memory of things the new map does not use
export async function forget(keep) {
  for (const [k, v] of [...cache]) {
    if (!k.startsWith('props/') || keep.has(k)) continue; cache.delete(k);
    (await v).scene.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); for (const m of [o.material].flat()) { for (const t of Object.values(m)) if (t?.isTexture) t.dispose(); m.dispose(); } });
  }
}
export const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const pick = list => list[Math.floor(Math.random() * list.length)];
export const shuffle = list => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rand(i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };

// ---------- Sound: every sound is made from maths, so there are no sound files ----------
let ctx, out, echo;
const sounds = {};
export const hush = on => { if (ctx) on ? ctx.suspend() : ctx.resume(); }; // no sound while the headset is off or the phone shows something else
export function startAudio() {
  if (ctx) { ctx.resume(); return; }
  ctx = new AudioContext();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10; limiter.ratio.value = 12; limiter.attack.value = 0.001; limiter.release.value = 0.12;
  out = ctx.createGain(); out.gain.value = 0.9;
  out.connect(limiter).connect(ctx.destination);
  const make = (seconds, f) => {
    const n = Math.floor(seconds * ctx.sampleRate), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    let low = 0, low2 = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      low += (w - low) * 0.12; low2 += (low - low2) * 0.05;
      d[i] = Math.max(-1, Math.min(1, f(i / ctx.sampleRate, w, low, low2)));
    }
    return b;
  };
  const e = Math.exp, sin = Math.sin, click = (t, at, tone, len = 90) => t < at ? 0 : e(-(t - at) * len) * sin((t - at) * tone);
  sounds.shot = make(1.6, (t, w, l, l2) => w * e(-t * 55) * 1.3 + l * 3.2 * e(-t * 16) + sin(6.28 * (38 * t + 5 * (1 - e(-t * 25)))) * e(-t * 13) * 1.1 + l2 * 7 * e(-t * 3.6) * 0.5);
  sounds.quiet = make(0.5, (t, w, l) => (w * 0.5 + l) * e(-t * 42) * 0.8 + click(t, 0.012, 9000, 110) * 0.35 + click(t, 0.05, 5200, 80) * 0.3 * (0.6 + w * 0.4) + l * e(-t * 11) * 0.3);
  sounds.crack = make(0.35, (t, w, l) => w * e(-t * 160) * 1.1 + l * e(-t * 22) * 0.9);
  sounds.whiz = make(0.3, (t, w, l) => (l * 2.2 + w * 0.2) * sin(Math.PI * Math.min(t / 0.3, 1)) ** 4 * 0.7);
  sounds.beep = make(0.35, t => Math.sign(sin(6.28 * 2900 * t)) * 0.22 * Math.min(1, (0.35 - t) * 60)); // a shot timer
  sounds.click = make(0.08, (t, w) => click(t, 0, 14000, 160) * 0.5 + w * e(-t * 220) * 0.4);
  sounds.switch = make(0.06, (t, w) => click(t, 0, 19000, 220) * 0.4 + w * e(-t * 300) * 0.3);
  sounds.magOut = make(0.25, (t, w, l) => w * e(-t * 90) * 0.4 + l * e(-t * 18) * 0.6 + click(t, 0.05, 7000, 70) * 0.25);
  sounds.magIn = make(0.25, (t, w, l) => l * e(-t * 30) * 0.8 + (t > 0.05 ? w * e(-(t - 0.05) * 110) * 0.7 : 0) + click(t, 0.05, 5200, 60) * 0.4);
  sounds.boltBack = make(0.2, (t, w, l) => (l * 0.9 + w * 0.12) * e(-t * 14) + (t > 0.09 ? w * e(-(t - 0.09) * 120) * 0.5 : 0) + click(t, 0.09, 8000, 80) * 0.3);
  sounds.boltHome = make(0.22, (t, w, l) => w * e(-t * 75) * 0.7 + click(t, 0, 4600, 45) * 0.45 + l * e(-t * 22) * 0.7);
  sounds.steel = make(1.4, (t, w) => (sin(t * 6900) * e(-t * 5) + sin(t * 11300) * e(-t * 8) * 0.6 + sin(t * 17100) * e(-t * 14) * 0.4) * 0.35 + w * e(-t * 160) * 0.6);
  sounds.dirt = make(0.35, (t, w, l) => l * 2.6 * e(-t * 22) + w * e(-t * 90) * 0.35);
  sounds.flesh = make(0.25, (t, w, l) => l * 3 * e(-t * 26) + sin(t * 520) * e(-t * 34) * 0.5);
  sounds.step = make(0.22, (t, w, l) => (l * 1.5 + w * 0.12) * e(-t * 24) * (1 - e(-t * 220)));
  sounds.shell = make(0.4, (t) => (click(t, 0, 27000, 40) + click(t, 0.11, 25000, 45) * 0.6 + click(t, 0.17, 28000, 50) * 0.4) * 0.25);
  sounds.knife = make(0.25, (t, w, l) => (w - l) * e(-t * 26) * 0.45 * (1 - e(-t * 90)));
  sounds.heart = make(0.5, (t, w, l) => sin(6.28 * 52 * t) * e(-t * 22) + (t > 0.17 ? sin(6.28 * 44 * (t - 0.17)) * e(-(t - 0.17) * 24) * 0.8 : 0));
  sounds.breath = make(1.1, (t, w, l) => (w * 0.10 + l * 0.5) * (sin(Math.PI * Math.min(t / 0.45, 1)) ** 2 + (t > 0.5 ? sin(Math.PI * (t - 0.5) / 0.6) ** 2 * 0.75 : 0)) * 0.6);
  sounds.ring = make(3.5, (t) => (sin(t * 31400) + sin(t * 26100) * 0.5) * e(-t * 1.3) * 0.12 * Math.min(1, t * 20));
  sounds.armor = make(0.4, (t, w, l) => w * e(-t * 130) * 1.1 + l * 3 * e(-t * 24) + sin(t * 4100) * e(-t * 32) * 0.25);
  sounds.velcro = make(0.5, (t, w) => w * (0.3 + 0.7 * Math.abs(sin(t * 190))) * sin(Math.PI * t / 0.5) * 0.4);
  sounds.body = make(0.5, (t, w, l, l2) => l2 * 9 * e(-t * 11) + l * e(-t * 26));
  sounds.wind = make(6, (t, w, l, l2) => l2 * 1.2 * (0.6 + 0.4 * sin(t * 1.047)) * Math.min(1, t * 2, (6 - t) * 2));
  sounds.surf = make(5, (t, w, l, l2) => (w * 0.1 + l * 0.9 + l2 * 2.2) * (Math.min(1, t / 1.3) ** 2.2) * e(-Math.max(0, t - 1.3) * 0.95) * 0.75);
  sounds.splash = make(0.45, (t, w, l) => (w * 0.35 + l * 1.1) * e(-t * 13) * Math.min(1, t * 70) * (0.75 + 0.25 * sin(t * 260)));
  sounds.creak = make(0.9, (t, w, l) => { const f = 210 + 90 * sin(t * 7) + 60 * sin(t * 17), p = (t * f) % 1; return (p < 0.25 ? 1 - p * 4 : 0) * (0.5 + 0.5 * sin(t * 61)) * sin(Math.PI * t / 0.9) * 0.22 + l * 0.05; });
  sounds.latch = make(0.25, (t, w, l) => click(t, 0, 5200, 70) * 0.45 + click(t, 0.06, 3700, 60) * 0.5 + w * e(-t * 130) * 0.25 + l * e(-t * 30) * 0.4);
  sounds.rattle = make(0.45, (t, w, l) => [0, 0.09, 0.2, 0.28].reduce((s, d, i) => s + click(t, d, 4300 + i * 500, 65) * 0.4 + (t > d ? l * e(-(t - d) * 40) * 0.5 : 0), 0));
  sounds.kick = make(0.6, (t, w, l, l2) => l2 * 12 * e(-t * 15) + l * 2.4 * e(-t * 30) + w * e(-t * 120) * 0.6 + sin(t * 420) * e(-t * 26) * 0.5);
  sounds.crackwood = make(0.7, (t, w, l) => (w * 0.9 + l * 1.6) * e(-t * 26) + [0.02, 0.05, 0.11, 0.16, 0.25].reduce((s, d) => s + (t > d ? w * e(-(t - d) * 150) * 0.8 : 0), 0) + l * e(-t * 9) * 0.7);
  sounds.blast = make(3, (t, w, l, l2) => w * e(-t * 34) * 2 + l * 7 * e(-t * 7) + l2 * 14 * e(-t * 1.9) + l2 * 6 * e(-t * 0.9) * (0.5 + 0.5 * sin(t * 23)));
  sounds.pin = make(0.3, (t, w) => click(t, 0, 9200, 40) * 0.4 + click(t, 0.07, 12600, 70) * 0.35 + w * e(-t * 60) * 0.12);
  sounds.lever = make(0.35, (t, w) => click(t, 0, 7400, 30) * 0.55 + click(t, 0.12, 11000, 45) * 0.3 + w * e(-t * 90) * 0.25);
  sounds.legs = make(0.3, (t, w, l) => click(t, 0, 3900, 45) * 0.4 + click(t, 0.13, 5200, 50) * 0.5 + l * e(-t * 30) * 0.4 + (t > 0.13 ? w * e(-(t - 0.13) * 120) * 0.4 : 0));
  sounds.glass = make(0.7, (t, w) => w * e(-t * 55) * 0.8 + [0.01, 0.04, 0.09, 0.15, 0.24, 0.33].reduce((s, d, i) => s + click(t, d, 21000 + i * 3300, 26 + i * 4) * 0.22, 0));
  sounds.clay = make(0.35, (t, w, l) => (w * 0.6 + l * 1.2) * e(-t * 45) + click(t, 0.02, 6100, 60) * 0.25);
  sounds.can = make(0.4, (t, w) => (sin(t * 8800) + sin(t * 13900) * 0.7) * e(-t * 24) * 0.3 + w * e(-t * 90) * 0.5);
  sounds.hiss = make(1.6, (t, w, l) => (w - l) * 0.35 * Math.min(1, t * 12) * Math.min(1, (1.6 - t) * 2));
  sounds.thrower = make(0.4, (t, w, l) => l * 2 * e(-t * 20) + click(t, 0, 2300, 22) * 0.4 + sin(t * 900 * (1 + t)) * e(-t * 14) * 0.2);
  sounds.motor = make(1.1, (t, w, l, l2) => (sin(t * 330) * 0.35 + sin(t * 660 + 1) * 0.2 + l * 0.7 + l2 * 1.5) * (0.65 + 0.35 * Math.abs(sin(t * 82))) * Math.min(1, t * 8, (1.1 - t) * 8) * 0.5);
  sounds.winddown = make(2.2, (t, w, l, l2) => { const f = 1 - t / 2.4; return (sin(330 * (t - t * t / 4.8)) * 0.4 + l * 0.8) * (0.5 + 0.5 * Math.abs(sin(82 * (t - t * t / 4.6)))) * f * 0.6; });
  sounds.whine = make(0.9, t => sin(t * (9000 + 34000 * (1 - e(-t * 3.5)))) * 0.06 * Math.min(1, t * 9) * e(-t * 2.4));
  sounds.boom = make(2, (t, w, l, l2) => w * e(-t * 26) * 1.6 + l * 5 * e(-t * 8) + l2 * 9 * e(-t * 2.6));
  sounds.engine = make(2, (t, w, l, l2) => { let s = 0; for (let i = 0; i < 4; i++) { const p = (t * 24 + i * 0.25 + 0.03 * sin(6.2832 * t * (i + 1))) % 1; s += e(-p * 9) * sin(p * 21 + i) * [1, 0.8, 0.95, 0.75][i]; } return s * 0.45 + l * 0.35 + l2 * 1.2; }); // four cylinders going round
  sounds.blades = make(2, (t, w, l, l2) => { const p = (t * 11) % 1, k = (t * 11 + 0.5) % 1; return l2 * 11 * e(-p * 6) + sin(p * 9) * e(-p * 7) * 0.5 + l * 0.5 * e(-k * 5) + sin(6.2832 * 640 * t) * 0.018 + sin(6.2832 * 1290 * t) * 0.012 + w * 0.015; }); // two big blades slapping the air, and the turbine
  // outdoor echo
  echo = ctx.createConvolver();
  echo.buffer = make(1.8, (t, w, l) => (l * 1.4 + w * 0.15) * e(-t * 3.4) * (t < 0.03 ? 0 : 0.5) + (Math.abs(t - 0.31) < 0.02 ? l * 0.7 : 0));
  const wet = ctx.createGain(); wet.gain.value = 0.32;
  echo.connect(wet).connect(out);
  const wind = ctx.createBufferSource(); wind.buffer = sounds.wind; wind.loop = true;
  const g = ctx.createGain(); g.gain.value = 0.1; wind.connect(g).connect(out); wind.start();
}
// at = world position (leave out for sounds on the player). far = metres at which it is half as loud
export function play(name, { at, volume = 1, rate = 1, far = 4, reverb = 0, delay = 0 } = {}) {
  if (!ctx) return;
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = sounds[name]; s.playbackRate.value = rate * rand(0.96, 1.04); g.gain.value = volume;
  s.connect(g);
  let end = g;
  if (at) {
    end = new PannerNode(ctx, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: far, maxDistance: 2000, positionX: at.x, positionY: at.y, positionZ: at.z });
    g.connect(end);
  }
  end.connect(out);
  if (reverb) { const r = ctx.createGain(); r.gain.value = reverb; end.connect(r).connect(echo); }
  s.start(ctx.currentTime + delay);
}
export function hum(name) { // a sound that keeps going, such as an engine. set(where, volume, speed)
  if (!ctx) return { set() {}, stop() {} }; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = sounds[name]; s.loop = true; g.gain.value = 0; const pan = new PannerNode(ctx, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 10, maxDistance: 2000 }); s.connect(g).connect(pan).connect(out); s.start();
  const to = (p, v) => p.setTargetAtTime(v, ctx.currentTime, 0.08);
  return { set(at, volume, rate, far = 10) { const L = ctx.listener; to(g.gain, volume); to(s.playbackRate, rate); pan.refDistance = at ? far : 1e4; pan.positionX.value = at ? at.x : L.positionX.value; pan.positionY.value = at ? at.y : L.positionY.value - 1; pan.positionZ.value = at ? at.z : L.positionZ.value; }, stop() { to(g.gain, 0); s.stop(ctx.currentTime + 0.5); } };
}
const f = new THREE.Vector3(), u = new THREE.Vector3();
export function setEars(object) {
  if (!ctx) return;
  const L = ctx.listener, e = object.matrixWorld.elements;
  f.set(-e[8], -e[9], -e[10]).normalize(); u.set(e[4], e[5], e[6]).normalize();
  L.positionX.value = e[12]; L.positionY.value = e[13]; L.positionZ.value = e[14];
  L.forwardX.value = f.x; L.forwardY.value = f.y; L.forwardZ.value = f.z;
  L.upX.value = u.x; L.upY.value = u.y; L.upZ.value = u.z;
}
