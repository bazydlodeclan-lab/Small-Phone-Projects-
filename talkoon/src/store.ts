import { useEffect, useState } from 'preact/hooks'
import { startCheck } from './engine/placement'
import { emptyProgress } from './engine/profile'
import { LANGS } from './langs'
import type { Lang, Progress, Settings, State } from './types'

const KEY = 'talkoon'
function guessBase(): Lang {
  for (const l of navigator.languages ?? []) { const c = l.slice(0, 2) as Lang; if (LANGS.includes(c)) return c }
  return 'en'
}
const freshSettings = (): Settings => ({ base: guessBase(), active: null, minutes: 10, daysPerWeek: 4, interests: [], theme: 'auto', sounds: true, roman: true, slow: false, noSpeakUntil: 0, noListenUntil: 0 })
const fresh = (): State => ({ v: 1, settings: freshSettings(), courses: {} })

/** Version 1.0.0 marked whole topics as known after a few lucky guesses. Those marks are the only ones with exactly this shape, so take them back and offer the new check. */
function dropGuesses(p: Progress): Progress {
  const mem = Object.fromEntries(Object.entries(p.mem).filter(([, m]) => !(m.reps === 1 && m.stability === 14)))
  return Object.keys(mem).length === Object.keys(p.mem).length ? p : { ...p, mem, check: p.check ?? startCheck() }
}
/** Accepts only something shaped like our own save file, and fills in anything missing. */
export function parseState(text: string): State | null {
  try {
    const x = JSON.parse(text)
    if (x?.v !== 1 || typeof x.settings !== 'object' || typeof x.courses !== 'object' || !x.settings || !x.courses) return null
    const courses: State['courses'] = {}
    for (const l of LANGS) {
      const c = x.courses[l]
      if (!c) continue
      if (typeof c.mem !== 'object' || typeof c.skills !== 'object' || typeof c.days !== 'object') return null
      const e = emptyProgress()
      courses[l] = dropGuesses({ ...e, ...c, skills: { ...e.skills, ...c.skills }, saved: Array.isArray(c.saved) ? c.saved : [], road: { ...e.road, ...c.road } })
    }
    const s: Settings = { ...freshSettings(), ...x.settings }
    if (!LANGS.includes(s.base)) s.base = 'en'
    if (!s.active || !courses[s.active] || s.active === s.base) s.active = (Object.keys(courses) as Lang[]).find(l => l !== s.base) ?? null
    s.minutes = Math.min(120, Math.max(3, Number(s.minutes) || 10)); s.daysPerWeek = Math.min(7, Math.max(1, Number(s.daysPerWeek) || 4))
    return { v: 1, settings: s, courses }
  } catch { return null }
}

let state: State = fresh()
let saveFailed = false
const subs = new Set<() => void>()
export function load() {
  let raw: string | null = null
  try { raw = localStorage.getItem(KEY) } catch { saveFailed = true }
  if (!raw) return
  const s = parseState(raw)
  if (s) state = s
  // Never throw away a save we can't read: keep a copy aside.
  else try { localStorage.setItem(`${KEY}-unreadable`, raw) } catch { /* full */ }
}
export const get = () => state
export const canSave = () => !saveFailed
export function set(next: State) {
  state = next
  try { localStorage.setItem(KEY, JSON.stringify(state)); saveFailed = false } catch { saveFailed = true }
  subs.forEach(f => f())
}
export const setSettings = (s: Partial<Settings>) => set({ ...state, settings: { ...state.settings, ...s } })
export function setProgress(f: (p: Progress) => Progress) {
  const l = state.settings.active!
  set({ ...state, courses: { ...state.courses, [l]: f(state.courses[l] ?? emptyProgress()) } })
}
export const reset = () => set(fresh())
export function useStore(): State {
  const [, bump] = useState(0)
  useEffect(() => { const f = () => bump(n => n + 1); subs.add(f); return () => { subs.delete(f) } }, [])
  return state
}
if (typeof window !== 'undefined') window.addEventListener('storage', e => { if (e.key === KEY && e.newValue) { const s = parseState(e.newValue); if (s) { state = s; subs.forEach(f => f()) } } })
