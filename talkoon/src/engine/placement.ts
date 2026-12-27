import type { Check, Course, Exercise, Item, Progress, Unit } from '../types'
import { testType } from './coach'
import { assumeKnown } from './memory'
import { record, type Outcome } from './profile'
import { clean } from './text'

/**
 * The skill check. It goes through every topic, and you type or build each answer yourself.
 * Only what you got right counts as known. Nothing is assumed from a neighbouring answer.
 */
export const startCheck = (): Check => ({ unit: 0, asked: [], ok: [], weak: 0, total: 0 })
export const checkItems = (u: Unit): string[] => [...u.words.map(w => w[0]), ...u.extra.map(w => w[0]), ...u.sents]
export const checkSize = (c: Course): number => c.units.reduce((n, u) => n + checkItems(u).length, 0)
/** How far through the whole check you are, 0 to 1. */
export const checkDone = (c: Course, k: Check): number => (c.units.slice(0, k.unit).reduce((n, u) => n + checkItems(u).length, 0) + k.asked.length) / checkSize(c)

/** The next question, or nothing when this topic is finished. */
export function checkQuestion(c: Course, k: Check): Exercise | null {
  const u = c.units[k.unit]
  // Five misses in a row: the rest of this topic is new to you, so stop asking.
  if (!u || (k.asked.length >= 5 && !k.asked.slice(-5).some(i => k.ok.includes(i)))) return null
  const missed = (i: string) => k.asked.includes(i) && !k.ok.includes(i)
  // A sentence built on a word you just missed can't be one you know yet.
  const id = checkItems(u).find(i => !k.asked.includes(i) && !c.t.items[i].k?.some(x => missed(x[1])))
  return id ? { type: testType(c, id), id, why: 'test' } : null
}
/** Saves one answer. Right: known, and it comes back in a few weeks to be sure. Wrong: it will be taught. */
export function answerCheck(p: Progress, c: Course, o: Outcome, now = new Date(), rnd = Math.random): Progress {
  const { id } = o.ex, k = p.check ?? startCheck(), had = p.mem[id], practised = (had?.reps ?? 0) > 1
  // A run of misses here is normal, so it must not slow down your lessons.
  const next = { ...record(p, c, o, now), recent: p.recent }
  if (!practised) { next.mem = { ...p.mem }; if (o.ok) next.mem[id] = assumeKnown(now, rnd()); else delete next.mem[id] }
  return { ...next, check: { ...k, asked: [...k.asked, id], ok: o.ok ? [...k.ok, id] : k.ok, total: k.total + (o.ok ? 1 : 0) } }
}
/** Moves on to the next topic, counting how many weak ones came in a row. */
export function nextTopic(c: Course, k: Check): Check {
  return { unit: k.unit + 1, asked: [], ok: [], total: k.total, weak: isWeak(c, k) ? k.weak + 1 : 0 }
}
export const isWeak = (c: Course, k: Check): boolean => k.ok.length < checkItems(c.units[k.unit]).length * 0.4
/** Accepts every word with the same meaning in your language, because the question can't tell them apart. */
export function fair(c: Course, id: string): Item {
  const mine = clean(c.b.items[id].v[0]), same = c.units.flatMap(checkItems).filter(i => i !== id && clean(c.b.items[i].v[0]) === mine)
  return { ...c.t.items[id], v: [...c.t.items[id].v, ...same.flatMap(i => c.t.items[i].v)] }
}
