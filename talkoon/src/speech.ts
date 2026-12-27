import { Capacitor } from '@capacitor/core'
import { INFO } from './langs'
import type { Lang } from './types'

export type Heard = { ok: true; texts: string[] } | { ok: false; why: 'denied' | 'nothing' | 'offline' | 'unsupported' }
export interface Listening { result: Promise<Heard>; stop: () => void }

interface Rec extends EventTarget { lang: string; maxAlternatives: number; interimResults: boolean; start(): void; stop(): void; abort(): void; onresult: ((e: any) => void) | null; onerror: ((e: any) => void) | null; onend: (() => void) | null }
const Web = (): (new () => Rec) | undefined => (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition
const isElectron = () => navigator.userAgent.includes('Electron')

/** Can this device turn speech into text? If not, the learner records themselves and compares. */
export async function canListen(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try { const { SpeechRecognition } = await import('@capacitor-community/speech-recognition'); return (await SpeechRecognition.available()).available } catch { return false }
  }
  return !!Web() && !isElectron()
}
/** What an Android speech error means. Anything but silence or noise means checking can't work now, so the learner records and compares instead. */
export function androidError(m = ''): 'denied' | 'nothing' | 'offline' | 'unsupported' {
  if (/permission/i.test(m)) return 'denied'
  if (/no match|no speech|busy|client side/i.test(m)) return 'nothing'
  return /network|server/i.test(m) ? 'offline' : 'unsupported'
}
export function listen(l: Lang): Listening {
  if (Capacitor.isNativePlatform()) {
    const mod = import('@capacitor-community/speech-recognition')
    return {
      stop: () => { mod.then(m => m.SpeechRecognition.stop()).catch(() => {}) },
      result: (async (): Promise<Heard> => {
        try {
          const { SpeechRecognition } = await mod
          const p = await SpeechRecognition.requestPermissions()
          if (p.speechRecognition !== 'granted') return { ok: false, why: 'denied' }
          const r = await SpeechRecognition.start({ language: INFO[l].code, maxResults: 5, partialResults: false, popup: false })
          return r.matches?.length ? { ok: true, texts: r.matches } : { ok: false, why: 'nothing' }
        } catch (e) { return { ok: false, why: androidError((e as Error).message) } }
      })(),
    }
  }
  const R = Web()
  if (!R) return { stop() {}, result: Promise.resolve({ ok: false, why: 'unsupported' }) }
  const r = new R()
  r.lang = INFO[l].code; r.maxAlternatives = 5; r.interimResults = false
  const result = new Promise<Heard>(res => {
    const limit = setTimeout(() => r.stop(), 12000)
    const end = (h: Heard) => { clearTimeout(limit); res(h) }
    r.onresult = e => end({ ok: true, texts: Array.from(e.results[0] as ArrayLike<{ transcript: string }>).map(a => a.transcript) })
    r.onerror = e => end({ ok: false, why: e.error === 'not-allowed' ? 'denied' : e.error === 'network' ? 'offline' : ['service-not-allowed', 'language-not-supported'].includes(e.error) ? 'unsupported' : 'nothing' })
    r.onend = () => end({ ok: false, why: 'nothing' })
    try { r.start() } catch { end({ ok: false, why: 'nothing' }) }
  })
  return { result, stop: () => r.stop() }
}

/** Records the learner's own voice, for listening back only. It never leaves the device. */
export async function record(): Promise<{ stop: () => Promise<Blob> } | null> {
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true })
    const m = new MediaRecorder(s), parts: Blob[] = []
    m.ondataavailable = e => parts.push(e.data)
    m.start()
    return { stop: () => new Promise(res => {
      m.onstop = () => { s.getTracks().forEach(t => t.stop()); res(new Blob(parts, { type: m.mimeType })) }
      if (m.state === 'recording') m.stop(); else res(new Blob(parts, { type: m.mimeType }))
    }) }
  } catch { return null }
}
