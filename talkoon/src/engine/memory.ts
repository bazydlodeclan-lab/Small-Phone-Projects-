import { createEmptyCard, fsrs, generatorParameters, Rating, type Card, type Grade } from 'ts-fsrs'

/** FSRS-6, the open spaced-repetition model Anki uses. We aim for 90% recall at each review. */
const f = fsrs(generatorParameters({ request_retention: 0.9, maximum_interval: 365, enable_fuzz: true, enable_short_term: true }))
const DAY = 86400000

export type Result = 'again' | 'hard' | 'good' | 'easy'
const RATE: Record<Result, Grade> = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy }

/** Dates become strings when saved, so rebuild them on the way in. */
export function revive(c: Card): Card {
  return { ...c, due: new Date(c.due), last_review: c.last_review ? new Date(c.last_review) : undefined }
}
export function review(card: Card | undefined, result: Result, now = new Date()): Card {
  return f.next(card ? revive(card) : createEmptyCard(now), now, RATE[result]).card
}
/** Chance you'd still remember it right now, 0 to 1. This is the "shine" of a word in the stash. */
export function shine(card: Card | undefined, now = new Date()): number {
  if (!card) return 0
  return f.get_retrievability(revive(card), now, false)
}
export function isDue(card: Card, now = new Date()): boolean { return +new Date(card.due) <= +now }

/** A card for something the placement check says you already know. It comes back within two weeks so we can confirm it. */
export function assumeKnown(now: Date, spread: number): Card {
  const c = review(undefined, 'easy', now)
  const days = 2 + Math.floor(spread * 12)
  return { ...c, stability: Math.max(c.stability, 14), scheduled_days: days, due: new Date(+now + days * DAY) }
}
