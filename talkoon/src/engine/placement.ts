import type { Course, Exercise, Progress } from '../types'
import { choices, shuffle, unitItems, type Rng } from './coach'
import { assumeKnown } from './memory'

/**
 * A short check that finds roughly where you are. It searches the units like a guessing game:
 * right answers jump forward, wrong ones jump back. Several questions per stop, so one lucky guess doesn't fool it.
 */
export interface Placement { lo: number; hi: number; at: number; asked: number; ok: number[]; done: boolean }

export function startPlacement(c: Course): Placement {
  return { lo: 0, hi: c.units.length, at: Math.floor(c.units.length / 4), asked: 0, ok: [], done: false }
}
export function placementQuestion(c: Course, s: Placement, rnd: Rng): Exercise {
  const u = c.units[s.at]
  // First a word, then a sentence.
  const pool = s.ok.length % 2 === 0 ? u.words.map(w => w[0]) : u.sents
  const id = shuffle(pool, rnd)[0]
  const type = s.ok.length % 2 === 0 ? 'word' : 'meaning'
  return { type, id, opts: shuffle([id, ...choices(c, id, rnd)], rnd) }
}
export function answerPlacement(s: Placement, right: boolean): Placement {
  const ok = [...s.ok, right ? 1 : 0], asked = s.asked + 1
  // Two right passes, two wrong fails, a split needs two more right answers.
  const split = ok.length >= 2 && ok[0] !== ok[1]
  if (ok.length === 1 || (split && ok.length === 2) || (split && ok.length === 3 && right)) return { ...s, ok, asked }
  const passed = split ? ok.length === 4 && right : ok[0] === 1
  const lo = passed ? s.at + 1 : s.lo, hi = passed ? s.hi : s.at
  const done = lo >= hi || asked >= 14
  return { lo, hi, at: Math.min(Math.floor((lo + hi) / 2), hi - 1 < 0 ? 0 : hi - 1), asked, ok: [], done }
}
/** Marks everything below the found level as probably known. Those items come back within two weeks to be confirmed. */
export function applyPlacement(c: Course, p: Progress, s: Placement, now = new Date(), rnd: Rng = Math.random): Progress {
  const mem = { ...p.mem }
  for (const u of c.units.slice(0, s.lo)) for (const i of unitItems(u)) if (!mem[i]) mem[i] = assumeKnown(now, rnd())
  const lift = Math.min(1.2, s.lo / 12)
  const skills = Object.fromEntries(Object.entries(p.skills).map(([k, v]) => [k, { ...v, r: v.r + lift }])) as Progress['skills']
  return { ...p, mem, skills, seenNotes: [...p.seenNotes] }
}
