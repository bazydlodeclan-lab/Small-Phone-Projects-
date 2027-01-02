import type { Course, Exercise, Progress, RoadUnit, Settings, Step, StepKind, Tense, Unit, Verb } from '../types'
import { choices, drills, nextUnit, shuffle, testType, unitProgress, wordCount, type Rng } from './coach'
import { dayKey } from './profile'
import { plain } from './text'

export interface Stage { n: number; t: string; can: string; level: string; hours: number; rounds: number[] }
/** Hours are running totals. They follow published estimates for English speakers and real learners vary a lot. */
export const STAGES: Stage[] = [
  { n: 1, t: 'First words', can: 'Introduce yourself, order food, ask the way.', level: 'A1', hours: 80, rounds: [60, 40, 30] },
  { n: 2, t: 'Get by', can: 'Tell people about your day, your past and your plans.', level: 'A2', hours: 200, rounds: [90, 60, 45] },
  { n: 3, t: 'Hold a conversation', can: 'Talk with Spanish speakers about most everyday things.', level: 'B1', hours: 400, rounds: [120, 90, 60] },
  { n: 4, t: 'Speak freely', can: 'Argue, joke, and follow fast, natural Spanish.', level: 'B2', hours: 700, rounds: [180, 120, 60] },
]
export const LOOK: Record<StepKind, { e: string; t: string; why: string }> = {
  lesson: { e: '🧠', t: 'Lesson', why: 'New words and grammar, plus the old ones just before you forget them.' },
  tale: { e: '🎧', t: 'Listening story', why: 'Understand a real story with your ears first.' },
  chat: { e: '💬', t: 'Chat with Rac', why: 'Answer in your own words. Nothing to pick from.' },
  verbs: { e: '⚡', t: 'Verb speed round', why: 'Get the forms out fast, so they are there when you talk.' },
  tell: { e: '⏱️', t: 'Talk three times', why: 'Say the same thing with less time each round. It makes speech flow.' },
  talk: { e: '🎭', t: 'Role play', why: 'Take one part of a conversation and say it out loud.' },
  watch: { e: '📺', t: 'Real Spanish', why: 'Videos or podcasts at your level. This is where fast speech starts to make sense.' },
}
export const roadHours = (p: Progress) => Object.values(p.days).reduce((n, d) => n + d[0], 0) / 3600
export const unitsIn = (c: Course, stage: number): Unit[] => c.units.filter(u => c.road!.units[u.id].stage === stage)
/** How far through a stage you are: half is words and sentences, half is using them. */
export function stageDone(c: Course, p: Progress, stage: number): number {
  const us = unitsIn(c, stage), r = p.road
  return us.reduce((n, u) => n + unitProgress(p, u) * 0.5 + ((r.tale[u.id] ? 1 : 0) + (r.chat[u.id] ? 1 : 0) + (r.tell[u.id] ? 1 : 0) + (p.talks[u.id] ? 1 : 0)) / 8, 0) / us.length
}
export function stageNow(c: Course, p: Progress): number {
  const u = nextUnit(c, p, [])
  return u ? c.road!.units[u.id].stage : 4
}
/** When you would reach a number of hours, at the pace you chose. */
export function forecast(p: Progress, s: Settings, hours: number, now = new Date()): { weeks: number; date: Date } {
  const weeks = Math.max(0, hours - roadHours(p)) / ((s.minutes * s.daysPerWeek) / 60)
  return { weeks: Math.ceil(weeks), date: new Date(+now + weeks * 7 * 86400000) }
}

// ---------- verbs ----------
export const TENSES: { k: Tense; t: string; unit?: string; cue: string; tip: string }[] = [
  { k: 'pres', t: 'Now and usually', cue: 'Todos los días', tip: 'Every day…' },
  { k: 'pret', t: 'Finished past', unit: 'past', cue: 'Ayer', tip: 'Yesterday…' },
  { k: 'impf', t: 'How it used to be', unit: 'child', cue: 'De niños, siempre', tip: 'As children, always…' },
  { k: 'perf', t: 'Have done', unit: 'done', cue: 'Esta semana ya', tip: 'This week already…' },
  { k: 'fut', t: 'Will', unit: 'future', cue: 'Mañana', tip: 'Tomorrow…' },
  { k: 'cond', t: 'Would', unit: 'polite', cue: 'Con más tiempo,', tip: 'With more time…' },
  { k: 'subj', t: 'Wishes', unit: 'wishes', cue: 'Ojalá que', tip: 'I hope that…' },
  { k: 'past', t: 'Imaginary', unit: 'ifonly', cue: 'Sería mejor si', tip: 'It would be better if…' },
]
export const WHO = ['yo', 'tú', 'ella', 'nosotros', 'ellos']
export const openTenses = (c: Course, p: Progress) => TENSES.filter(x => !x.unit || unitProgress(p, c.units.find(u => u.id === x.unit)!) >= 0.4)
export interface VerbAsk { verb: Verb; tense: Tense; who: number; answer: string }
/** Ten prompts, leaning towards the tense you miss most. Common verbs come first. */
export function verbRound(c: Course, p: Progress, rnd: Rng, n = 10): VerbAsk[] {
  const open = openTenses(c, p), miss = (k: Tense) => { const r = p.road.verbs[k] ?? []; return r.length < 5 ? 0.6 : 0.1 + r.filter(x => !x).length / r.length }
  const tries = open.reduce((a, x) => a + (p.road.verbs[x.k]?.length ?? 0), 0), pool = c.road!.verbs.slice(0, Math.min(60, 12 + tries))
  const out: VerbAsk[] = []
  while (out.length < n) {
    let x = rnd() * open.reduce((a, t) => a + miss(t.k), 0), tense = open[0].k
    for (const t of open) if ((x -= miss(t.k)) <= 0) { tense = t.k; break }
    const verb = pool[Math.floor(rnd() * pool.length)], who = Math.floor(rnd() * 5)
    if (!out.some(o => o.verb === verb && o.tense === tense)) out.push({ verb, tense, who, answer: verb[tense][who] })
  }
  return out
}
/** Right, right but missing its accent, or wrong. An accent that makes a different form (hablo, habló) is wrong. */
export function markVerb(a: VerbAsk, said: string): 'yes' | 'accent' | 'no' {
  const drop = (s: string) => s.toLowerCase().trim().replace(/[.!?]/g, '').replace(/^(yo|tú|tu|él|ella|nosotros|ellos)\s+/, '').normalize('NFC')
  const x = drop(said), all = TENSES.flatMap(t => a.verb[t.k])
  if (x === a.answer) return 'yes'
  return plain(x) === plain(a.answer) && !all.includes(x) ? 'accent' : 'no'
}
export const logVerb = (p: Progress, k: Tense, ok: boolean): Progress => ({ ...p, road: { ...p.road, verbs: { ...p.road.verbs, [k]: [...(p.road.verbs[k] ?? []), ok ? 1 : 0].slice(-20) } } })

// ---------- chat ----------
const WHOLE = new Set(['no', 'si', 'sol', 'mar', 'mal', 'casa', 'cara', 'cada', 'pie', 'tres', 'seis', 'diez', 'once', 'doce', 'dos', 'solo', 'sola'])
/** Rac's reply to what you said: the first line whose keyword you used, or a neutral one. */
export function reply(c: Course, turn: RoadUnit['chat']['turns'][number], said: string, rnd: Rng): string {
  const clauses = said.split(/[.,;!?]+/).map(s => plain(s).split(' ').filter(Boolean)).filter(x => x.length)
  const hit = (k: string) => {
    if (k === '*') return clauses.length > 0
    const key = plain(k.replace('*', '')).split(' '), loose = k.endsWith('*') || (key.at(-1)!.length > 3 && !WHOLE.has(k))
    return clauses.some(w => w.some((_, i) => key.every((x, j) => (j === key.length - 1 && loose ? w[i + j]?.startsWith(x) : w[i + j] === x))
      && (key[0] === 'no' || !w.slice(Math.max(0, i - 3), i).some(x => x === 'no' || x === 'nunca'))))
  }
  return turn.re.find(([keys]) => keys.some(hit))?.[1] ?? c.road!.acks[Math.floor(rnd() * c.road!.acks.length)]
}

// ---------- the daily plan ----------
const USUAL: Record<Exclude<StepKind, 'lesson' | 'watch'>, number> = { chat: 5, tale: 4, tell: 5, verbs: 4, talk: 4 }
const ORDER = ['tale', 'chat', 'verbs', 'talk', 'tell'] as const
const count = (p: Progress, k: 'chat' | 'tale' | 'tell' | 'talk') => (k === 'talk' ? p.talks : p.road[k])
/** The topic to use next: one you are learning and have not done, otherwise the one you did least. */
export function pickUnit(c: Course, p: Progress, s: Settings, k: 'chat' | 'tale' | 'tell' | 'talk', skip: string[] = []): string {
  const now = nextUnit(c, p, s.interests) ?? c.units.at(-1)!, ready = c.units.filter(u => unitProgress(p, u) >= 0.4 && !skip.includes(u.id)), n = count(p, k)
  if (!ready.length) return now.id
  return ready.find(u => !n[u.id])?.id ?? [...ready].sort((a, b) => n[a.id] - n[b.id])[0].id
}
/** Exactly what to do today. New words take under half the time; the rest is listening, speaking and talking. */
export function dayPlan(c: Course, p: Progress, s: Settings, now = new Date()): Step[] {
  const day = Math.floor((+now - now.getTimezoneOffset() * 60000) / 86400000), M = s.minutes, early = wordCount(p) < 20
  const steps: Step[] = [], add = (kind: StepKind, arg: string, min: number) => steps.push({ kind, arg, min, done: false })
  // Once every topic is learned, lessons only keep words fresh and real Spanish takes over.
  const over = !nextUnit(c, p, [])
  let lesson = M < 8 ? 3 : over ? Math.min(15, Math.round(M * 0.3)) : Math.min(25, Math.round(M * 0.45)), rest = M - lesson
  const quiet = s.noSpeakUntil > +now, turn = ORDER.map((_, i) => ORDER[(i + (M < 20 ? day : 0)) % ORDER.length]).filter(k => !(early && (k === 'tell' || k === 'verbs')) && !(quiet && (k === 'tell' || k === 'talk')))
  for (const k of turn) if (steps.length === 0 || rest >= USUAL[k]) { add(k, k === 'verbs' ? '' : pickUnit(c, p, s, k), Math.max(2, Math.min(USUAL[k], Math.max(rest, 2)))); rest -= USUAL[k] }
  if (rest >= 35 && !over) { const m = Math.min(25, Math.round(rest * 0.4)); add('lesson', '', m); rest -= m }
  if (rest >= 25) for (const k of ['tale', 'chat'] as const) { add(k, pickUnit(c, p, s, k, steps.filter(x => x.kind === k).map(x => x.arg)), USUAL[k]); rest -= USUAL[k] }
  if (rest >= 8) { add('watch', '', rest); rest = 0 }
  lesson = Math.min(25, lesson + Math.max(0, rest))
  return [{ kind: 'lesson', arg: '', min: lesson, done: false }, ...steps]
}
/** Today's plan as saved, or a new one. Steps already finished stay finished when you change your minutes. */
export function withPlan(c: Course, p: Progress, s: Settings, now = new Date()): Progress {
  const old = p.road.plan, day = dayKey(now)
  if (old?.day === day && old.minutes === s.minutes) return p
  const done = old?.day === day ? old.steps.filter(x => x.done).map(x => x.kind) : []
  const steps = dayPlan(c, p, s, now).map(x => { const i = done.indexOf(x.kind); if (i < 0) return x; done.splice(i, 1); return { ...x, done: true } })
  return { ...p, road: { ...p.road, plan: { day, minutes: s.minutes, steps } } }
}
export function tick(p: Progress, kind: StepKind, now = new Date()): Progress {
  const plan = p.road.plan, i = plan?.day === dayKey(now) ? plan.steps.findIndex(x => x.kind === kind && !x.done) : -1
  return i < 0 ? p : { ...p, road: { ...p.road, plan: { ...plan!, steps: plan!.steps.map((x, j) => (j === i ? { ...x, done: true } : x)) } } }
}
/** Counts a finished story, chat or talk. */
export const didIt = (p: Progress, k: 'tale' | 'chat' | 'tell', unit: string): Progress => tick({ ...p, road: { ...p.road, [k]: { ...p.road[k], [unit]: (p.road[k][unit] ?? 0) + 1 } } }, k)
/** Adds practice time. The exercise count is what that time usually holds, so the lesson pace stays true. */
export function addTime(p: Progress, secs: number, now = new Date(), least = 5): Progress {
  const k = dayKey(now), d = p.days[k] ?? [0, 0, 0], n = Math.max(least, Math.round(secs / 11))
  return { ...p, days: { ...p.days, [k]: [d[0] + secs, d[1] + n, d[2] + n] } }
}

// ---------- checkpoints ----------
export const PASS = 80
/** A mixed test over one stage: words, sentences, listening and grammar, all from memory. */
export function stageTest(c: Course, stage: number, rnd: Rng, n = 24): Exercise[] {
  const us = unitsIn(c, stage), pick = (ids: string[], k: number) => shuffle(ids, rnd).slice(0, k)
  const words = pick(us.flatMap(u => u.words.map(w => w[0])), n / 3), sents = pick(us.flatMap(u => u.sents), n / 2)
  const notes = shuffle(c.t.grammar.filter(g => us.some(u => u.id === g.unit)), rnd).slice(0, n / 6)
  return shuffle([
    ...words.map((id): Exercise => ({ type: testType(c, id), id, why: 'test' })),
    ...sents.map((id, i): Exercise => (i % 2 ? { type: 'build', id, why: 'test' } : { type: 'hearMeaning', id, why: 'test', opts: shuffle([id, ...choices(c, id, rnd)], rnd) })),
    ...notes.flatMap(g => drills(c, g.id, rnd, 1)),
  ], rnd)
}
