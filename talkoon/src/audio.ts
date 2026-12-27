import type { Lang } from './types'

type Index = Record<string, [string, number, number]>
const url = (p: string) => `${import.meta.env.BASE_URL}audio/${p}?v=${__DATA__}`
const store = new Map<string, Promise<unknown>>()
function once<T>(key: string, f: () => Promise<T>): Promise<T> {
  let p = store.get(key) as Promise<T> | undefined
  if (!p) { p = f(); p.catch(() => store.delete(key)); store.set(key, p) }
  return p
}
async function grab(p: string): Promise<Response> { const r = await fetch(url(p)); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r }
const index = (l: Lang) => once<Index>(`${l}/i`, async () => (await grab(`${l}/index.json`)).json())
const pack = (l: Lang, n: string) => once<ArrayBuffer>(`${l}/${n}`, async () => (await grab(`${l}/${n}.bin`)).arrayBuffer())

let now: HTMLAudioElement | null = null
let ticket = 0
export function stop() { ticket++; if (now) { now.pause(); now.dispatchEvent(new Event('ended')); now = null } }

/** Plays a blob and resolves when it finishes. False means it could not play. */
export function playBlob(b: Blob, rate = 1): Promise<boolean> {
  stop()
  const u = URL.createObjectURL(b), a = new Audio(u)
  a.preservesPitch = true; a.playbackRate = rate; now = a
  return new Promise(res => {
    const end = (ok: boolean) => { URL.revokeObjectURL(u); res(ok) }
    a.addEventListener('ended', () => end(true), { once: true }); a.addEventListener('error', () => end(false), { once: true })
    a.play().catch(() => end(false))
  })
}
export async function say(l: Lang, clip: string, slow = false): Promise<boolean> {
  stop()
  const mine = ticket
  try {
    const i = await index(l), hit = i[clip] ?? i[clip.replace('#2', '')]
    if (!hit) return false
    const buf = await pack(l, hit[0])
    if (mine !== ticket) return true // something newer started meanwhile
    return await playBlob(new Blob([buf.slice(hit[1], hit[1] + hit[2])], { type: 'audio/mpeg' }), slow ? 0.7 : 1)
  } catch { return false }
}
/** Fetches ahead of time so the first tap plays instantly. */
export function warm(l: Lang, clips: string[]) {
  index(l).then(i => { for (const p of new Set(clips.map(c => i[c]?.[0]).filter(Boolean))) pack(l, p).catch(() => {}) }).catch(() => {})
}
/** Saves every voice file of a course for use without internet. */
export async function downloadAll(l: Lang, tick: (done: number) => void) {
  const i = await index(l), packs = [...new Set(Object.values(i).map(x => x[0]))]
  let n = 0
  for (const p of packs) { await (await grab(`${l}/${p}.bin`)).arrayBuffer(); tick(++n / packs.length) }
}

let ctx: AudioContext | null = null
/** Two soft notes for right, one low one for not yet. */
export function chime(kind: 'yes' | 'no' | 'done') {
  try {
    ctx ??= new AudioContext()
    ctx.resume()
    const notes = kind === 'yes' ? [660, 880] : kind === 'done' ? [523, 659, 784, 1047] : [262]
    notes.forEach((f, i) => {
      const o = ctx!.createOscillator(), g = ctx!.createGain(), t = ctx!.currentTime + i * 0.09
      o.type = 'triangle'; o.frequency.value = f
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.28)
      o.connect(g).connect(ctx!.destination); o.start(t); o.stop(t + 0.3)
    })
  } catch { /* no sound is fine */ }
}
