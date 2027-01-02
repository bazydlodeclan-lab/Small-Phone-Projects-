import type { Course, Exercise, ExType, Mistake, Progress, Skill } from '../types'
import { review, type Result } from './memory'

export const SKILLS: Skill[] = ['read', 'listen', 'write', 'speak']
/** Which skill each exercise trains, and how hard it is compared with an average one. */
export const KIND: Record<ExType, { skill: Skill | null; hard: number }> = {
  intro: { skill: null, hard: 0 }, note: { skill: null, hard: 0 }, match: { skill: 'read', hard: -1.5 }, char: { skill: 'read', hard: -0.8 },
  meaning: { skill: 'read', hard: -1.2 }, word: { skill: 'read', hard: -0.8 }, drill: { skill: 'write', hard: -0.4 },
  hearMeaning: { skill: 'listen', hard: -1 }, hearBuild: { skill: 'listen', hard: -0.2 }, hearType: { skill: 'listen', hard: 0.6 },
  build: { skill: 'write', hard: -0.3 }, type: { skill: 'write', hard: 0.7 }, speak: { skill: 'speak', hard: 0.2 },
}

export function emptyProgress(): Progress {
  return {
    mem: {}, grammar: {}, mistakes: {}, days: {}, seenNotes: [], stories: {}, talks: {}, chars: {}, recent: [], likes: {}, saved: [], road: { tale: {}, chat: {}, tell: {}, tasks: [], tests: {}, verbs: {} },
    skills: { read: { r: 0, n: 0 }, listen: { r: 0, n: 0 }, write: { r: 0, n: 0 }, speak: { r: 0, n: 0 } },
  }
}
const sig = (x: number) => 1 / (1 + Math.exp(-x))
/** A skill as a percentage: how often you'd get an average exercise right. */
export function skillPercent(p: Progress, s: Skill): number { return Math.round(sig(p.skills[s].r) * 100) }

/** Local calendar day, so practice at 11pm counts for today wherever you live. */
export function dayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export interface Outcome { ex: Exercise; ok: boolean; mistake?: Mistake; seconds: number; hinted?: boolean }

/** Folds one finished exercise into everything we know about the learner. */
export function record(p: Progress, c: Course, o: Outcome, now = new Date()): Progress {
  const { ex, ok } = o
  const secs = Math.min(90, Math.max(1, o.seconds))
  const day = p.days[dayKey(now)] ?? [0, 0, 0]
  const { skill, hard } = KIND[ex.type]
  const scored = skill !== null
  const next: Progress = { ...p, days: { ...p.days, [dayKey(now)]: [day[0] + secs, day[1] + (scored ? 1 : 0), day[2] + (scored && ok ? 1 : 0)] } }

  if (ex.type === 'note') { next.seenNotes = [...new Set([...p.seenNotes, ex.id])]; return next }
  if (ex.type === 'char') { next.chars = { ...p.chars, [ex.id]: Math.max(0, (p.chars[ex.id] ?? 0) + (ok ? 1 : -1)) }; return next }
  if (ex.type === 'intro') { if (!p.mem[ex.id]) next.mem = { ...p.mem, [ex.id]: review(undefined, 'good', now) }; return next }

  if (ex.why !== 'again') {
    const level = (c.unitOf[ex.id]?.level ?? 2) - 2
    const st = p.skills[skill!]
    const step = Math.max(0.12, 0.6 / (1 + st.n / 8))
    next.skills = { ...p.skills, [skill!]: { r: st.r + step * ((ok ? 1 : 0) - sig(st.r - hard - level * 0.4)), n: st.n + 1 } }
    next.recent = [...p.recent, ok ? 1 : 0].slice(-30)
  }
  if (ex.type === 'drill') {
    const id = ex.id.split('/')[0]
    next.grammar = { ...p.grammar, [id]: [...(p.grammar[id] ?? []), ok ? 1 : 0].slice(-8) }
    return next
  }
  if (o.mistake) next.mistakes = { ...p.mistakes, [o.mistake]: (p.mistakes[o.mistake] ?? 0) + 1 }
  else if (ok) next.mistakes = Object.fromEntries(Object.entries(p.mistakes).map(([k, v]) => [k, v! * 0.97]).filter(([, v]) => (v as number) > 0.2))

  const mem = { ...p.mem }
  const rate = (id: string, r: Result) => { mem[id] = review(mem[id], r, now) }
  if (ex.type === 'match') { next.mem = mem; return next }
  // Repeating a missed item minutes later helps you now, but it says little about next week, so it never counts as an easy win.
  const result: Result = !ok ? 'again' : ex.why === 'again' || o.hinted || o.mistake || secs > 40 ? 'hard' : hard > 0.5 && secs < 8 ? 'easy' : 'good'
  if (!(ex.why === 'again' && ok)) rate(ex.id, result)
  next.mem = mem
  return next
}

/** Practice days in the current week (Monday start) and how many weeks in a row met the goal. A missed week pauses the count once instead of wiping it. */
export function rhythm(p: Progress, daysPerWeek: number, now = new Date()): { thisWeek: number; weeks: number; days: boolean[] } {
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7))
  const week = (back: number) => Array.from({ length: 7 }, (_, i) => {
    const d = p.days[dayKey(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - back * 7 + i))]
    return !!d && d[1] >= 5
  })
  const days = week(0), thisWeek = days.filter(Boolean).length
  let weeks = thisWeek >= daysPerWeek ? 1 : 0, misses = 0
  for (let b = 1; b < 260; b++) {
    if (week(b).filter(Boolean).length >= daysPerWeek) { weeks++; misses = 0 }
    else if (++misses > 1) break
  }
  return { thisWeek, weeks, days }
}
