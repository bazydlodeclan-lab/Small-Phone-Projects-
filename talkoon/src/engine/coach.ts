import type { Course, Exercise, ExType, Progress, Settings, Skill, Unit } from '../types'
import { isDue, shine } from './memory'
import { KIND, SKILLS, skillPercent } from './profile'
import { NON_LATIN, clean, plain } from './text'

export type Tip =
  | { kind: 'review'; n: number }
  | { kind: 'skill'; skill: Skill; pct: number; best: Skill; bestPct: number }
  | { kind: 'grammar'; note: string; wrong: number; of: number }
  | { kind: 'mistake'; mistake: 'gender' | 'accent' | 'order' | 'form'; n: number }
  | { kind: 'unit'; unit: string; started: boolean }
  | { kind: 'story'; unit: string }
  | { kind: 'talk'; unit: string }
  | { kind: 'script'; group: number }

export type Rng = () => number
export function shuffle<T>(a: T[], rnd: Rng): T[] {
  const x = [...a]
  for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [x[i], x[j]] = [x[j], x[i]] }
  return x
}
const isWord = (id: string) => /\.[wx]\d/.test(id)
export const wordCount = (p: Progress) => Object.keys(p.mem).filter(isWord).length
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)

/** Core things a unit teaches, words first and sentences once their words are likely known. */
export function unitItems(u: Unit): string[] {
  const words = u.words.map(w => w[0]), out: string[] = []
  const gap = Math.max(1, Math.round(words.length / (u.sents.length + 1)))
  let s = 0
  words.forEach((w, i) => { out.push(w); if ((i + 1) % gap === 0 && i > 1 && s < u.sents.length) out.push(u.sents[s++]) })
  return [...out, ...u.sents.slice(s)]
}
export function unitProgress(p: Progress, u: Unit): number {
  const all = unitItems(u)
  return all.filter(i => p.mem[i]).length / all.length
}
export function due(p: Progress, now = new Date()): string[] {
  return Object.keys(p.mem).filter(i => isDue(p.mem[i], now)).sort((a, b) => shine(p.mem[a], now) - shine(p.mem[b], now))
}

/** The next unit: finish what's started, then the lowest level, then whatever fits the learner's interests. */
export function nextUnit(c: Course, p: Progress, interests: string[]): Unit | undefined {
  const open = c.units.filter(u => unitProgress(p, u) < 1)
  const score = (u: Unit) => {
    const g = unitProgress(p, u)
    return (g > 0 ? 100 : 0) + g * 10 - u.level * 20 + u.tags.filter(t => interests.includes(t)).length * 4 - c.units.indexOf(u) * 0.5
  }
  return open.sort((a, b) => score(b) - score(a))[0]
}

export function scriptGroupLeft(c: Course, p: Progress): number {
  return (c.t.script ?? []).findIndex((g, gi) => g.c.some((_, i) => (p.chars[`${gi}.${i}`] ?? 0) < 2))
}
export const hasNote = (c: Course, id: string) => !!c.t.grammar.find(g => g.id === id)?.x[c.base]

/** How many brand-new items suit this learner in this session. Struggling or behind on reviews means fewer. */
export function newQuota(p: Progress, minutes: number, dueCount: number): number {
  const acc = p.recent.length >= 10 ? mean(p.recent) : 0.85
  const pace = acc < 0.65 ? 0.25 : acc < 0.78 ? 0.6 : acc > 0.93 ? 1.3 : 1
  const load = Math.max(0, 1 - dueCount / Math.max(12, minutes * 5))
  return Math.min(18, Math.round(minutes * 0.7 * pace * load * (1 + 0.2 * (p.likes.pace ?? 0))))
}

/** What would help most right now, best first. Every tip carries the numbers behind it so the app can explain itself. */
export function coach(c: Course, p: Progress, s: Settings, now = new Date()): Tip[] {
  const out: [number, Tip][] = []
  const d = due(p, now).length
  if (d >= 4) out.push([40 + Math.min(50, d * 1.5), { kind: 'review', n: d }])

  for (const [id, r] of Object.entries(p.grammar)) {
    const wrong = r.filter(x => !x).length
    if (r.length >= 3 && wrong / r.length >= 0.34) out.push([50 + (wrong / r.length) * 40, { kind: 'grammar', note: id, wrong, of: r.length }])
  }
  const muted = (k: Skill) => (k === 'speak' && s.noSpeakUntil > +now) || (k === 'listen' && s.noListenUntil > +now)
  const known = SKILLS.filter(k => p.skills[k].n >= 6 && !muted(k)).sort((a, b) => p.skills[a].r - p.skills[b].r)
  if (known.length >= 2) {
    const low = known[0], high = known[known.length - 1]
    const gap = p.skills[high].r - p.skills[low].r
    if (gap > 0.7) out.push([42 + gap * 14, { kind: 'skill', skill: low, pct: skillPercent(p, low), best: high, bestPct: skillPercent(p, high) }])
  }
  for (const m of ['gender', 'form', 'order', 'accent'] as const) {
    const n = Math.round(p.mistakes[m] ?? 0)
    if (n >= 3) out.push([(m === 'accent' ? 38 : 48) + n * 2, { kind: 'mistake', mistake: m, n }])
  }
  const g = scriptGroupLeft(c, p)
  if (g >= 0) out.push([wordCount(p) < 40 ? 72 : 52, { kind: 'script', group: g }])
  for (const u of c.units) {
    if (unitProgress(p, u) < 0.7) continue
    if (!p.stories[u.id]) out.push([58, { kind: 'story', unit: u.id }])
    else if (!p.talks[u.id] && !muted('speak')) out.push([56, { kind: 'talk', unit: u.id }])
  }
  const u = nextUnit(c, p, s.interests)
  if (u) out.push([d > 40 ? 30 : 60, { kind: 'unit', unit: u.id, started: unitProgress(p, u) > 0 }])

  const seen = new Set<string>()
  return out.sort((a, b) => b[0] - a[0]).map(x => x[1]).filter(t => {
    const k = t.kind
    if (seen.has(k)) return false
    seen.add(k); return true
  })
}

// ---------- building exercises ----------
const usable = (t: ExType, s: Settings, now: Date) => {
  const k = KIND[t].skill
  return !(k === 'speak' && s.noSpeakUntil > +now) && !(k === 'listen' && s.noListenUntil > +now)
}
/** Can this be typed fairly? Long sentences in another script are better built from tiles. */
const typeable = (c: Course, id: string) => !NON_LATIN.includes(c.target) || isWord(id)
const tileCount = (c: Course, id: string) => (c.t.items[id].t ?? c.t.items[id].v[0].split(' ')).length

/** How to prove you know something without help: type it, or build it when it's a full sentence whose words you typed already. */
export const testType = (c: Course, id: string): ExType => (isWord(id) || (typeable(c, id) && tileCount(c, id) < 4) ? 'type' : 'build')

/** Picks how to practise an item: easier recognition while it's fresh, harder recall as it settles, leaning towards weak skills. */
export function pickType(c: Course, p: Progress, s: Settings, id: string, rnd: Rng, now = new Date(), only?: Skill): ExType {
  const card = p.mem[id], stab = card?.stability ?? 0, reps = card?.reps ?? 0
  const short = tileCount(c, id) < 2
  let opts: ExType[]
  if (isWord(id)) {
    opts = reps < 2 || stab < 1.5 ? ['meaning', 'hearMeaning', 'word'] : stab < 8 ? ['word', 'hearMeaning', 'type', 'speak'] : ['type', 'speak', 'hearType']
  } else if (short) opts = reps < 3 ? ['meaning', 'hearMeaning'] : ['type', 'speak', 'hearType']
  else opts = reps < 2 || stab < 1.5 ? ['build', 'hearBuild', 'speak'] : stab < 8 ? ['build', 'hearBuild', 'speak', 'type'] : ['type', 'speak', 'hearType']
  if (only) {
    const by: Record<Skill, ExType[]> = {
      read: ['meaning', 'word'], speak: ['speak'],
      listen: isWord(id) || short ? ['hearMeaning', 'hearType'] : ['hearBuild', 'hearType'],
      write: isWord(id) || short ? ['type'] : ['build', 'type'],
    }
    const pick = by[only].filter(t => stab > 4 || KIND[t].hard < 0.5 || by[only].length === 1)
    if (pick.length) opts = pick
  }
  opts = opts.map(t => (t === 'type' && !typeable(c, id) ? 'build' : t === 'hearType' && !typeable(c, id) ? 'hearBuild' : t))
  const ok = opts.filter(t => usable(t, s, now))
  if (!ok.length) return isWord(id) || short ? 'word' : 'build'
  // Weaker skills get picked more often.
  const w = ok.map(t => { const k = KIND[t].skill!; return Math.exp(-0.5 * p.skills[k].r) })
  let x = rnd() * w.reduce((a, b) => a + b, 0)
  for (let i = 0; i < ok.length; i++) if ((x -= w[i]) <= 0) return ok[i]
  return ok[0]
}

/** Three believable wrong answers from the same kind of item, never one that would also be right. */
export function choices(c: Course, id: string, rnd: Rng, count = 3): string[] {
  const kind = isWord(id)
  const me = [c.b.items[id], c.t.items[id]]
  const clash = (o: string) => {
    const a = c.b.items[o].v.map(clean), b = c.t.items[o].v.map(clean)
    return me[0].v.some(v => a.includes(clean(v))) || me[1].v.some(v => b.includes(clean(v)))
  }
  const u = c.unitOf[id]
  const near = kind ? [...u.words, ...u.extra].map(w => w[0]) : u.sents
  const far = kind ? c.units.filter(x => x.level <= u.level).flatMap(x => x.words.map(w => w[0])) : c.units.flatMap(x => x.sents)
  const out: string[] = []
  const taken = new Set<string>()
  for (const o of [...shuffle(near, rnd), ...shuffle(far, rnd)]) {
    const label = clean(c.b.items[o].v[0]) + '|' + clean(c.t.items[o].v[0])
    if (o === id || taken.has(label) || clash(o) || out.some(x => clean(c.b.items[x].v[0]) === clean(c.b.items[o].v[0]) || clean(c.t.items[x].v[0]) === clean(c.t.items[o].v[0]))) continue
    taken.add(label); out.push(o)
    if (out.length === count) break
  }
  return out
}
export function make(c: Course, p: Progress, s: Settings, id: string, why: Exercise['why'], rnd: Rng, now: Date, only?: Skill): Exercise {
  const type = pickType(c, p, s, id, rnd, now, only)
  const ex: Exercise = { type, id, why }
  if (type === 'meaning' || type === 'word' || type === 'hearMeaning') ex.opts = shuffle([id, ...choices(c, id, rnd)], rnd)
  return ex
}
export function drills(c: Course, noteId: string, rnd: Rng, n: number): Exercise[] {
  const g = c.t.grammar.find(x => x.id === noteId)
  if (!g) return []
  return shuffle(g.drills.map((d, i) => ({ d, i })), rnd).slice(0, n)
    .map(({ d, i }) => ({ type: 'drill' as const, id: `${noteId}/${i}`, why: 'grammar' as const, opts: shuffle([d.a, ...d.w], rnd) }))
}
export function scriptExercises(c: Course, group: number, rnd: Rng): Exercise[] {
  const g = c.t.script?.[group]
  if (!g) return []
  const ids = g.c.map((_, i) => `${group}.${i}`), out: Exercise[] = []
  const quiz = (id: string): Exercise => {
    const [, i] = id.split('.').map(Number)
    const others = shuffle(ids.filter(x => x !== id && g.c[+x.split('.')[1]][1] !== g.c[i][1]), rnd).slice(0, 3)
    return { type: 'char', id, why: 'script', opts: shuffle([id, ...others], rnd) }
  }
  // Teach a few, quiz those, then mix them all.
  for (let i = 0; i < ids.length; i += 3) {
    const some = ids.slice(i, i + 3)
    out.push(...some.map(id => ({ type: 'char' as const, id, why: 'script' as const })), ...shuffle(some, rnd).map(quiz))
  }
  return [...out, ...shuffle(ids, rnd).map(quiz)]
}

export interface Plan { list: Exercise[]; mix: { review: number; new: number; grammar: number } }
/** Seconds an exercise usually takes, from the learner's own history. */
export function paceOf(p: Progress): number {
  const d = Object.values(p.days).slice(-14)
  const n = d.reduce((a, x) => a + x[1], 0)
  return n >= 30 ? Math.min(20, Math.max(6, d.reduce((a, x) => a + x[0], 0) / n)) : 11
}

/**
 * Today's session: reviews that are about to fade, a weak spot, then new material, all mixed.
 * It is rebuilt from what we know every time, so there is no fixed path.
 */
export function buildSession(c: Course, p: Progress, s: Settings, rnd: Rng = Math.random, now = new Date(), unitId?: string): Plan {
  const total = Math.max(8, Math.round((Math.min(60, s.minutes) * 60) / paceOf(p)))
  const d = due(p, now)
  const unit = unitId ? c.units.find(u => u.id === unitId) : nextUnit(c, p, s.interests)
  // The very first days are easy words, so even a short lesson teaches four.
  const quota = Math.max(unitId ? 5 : wordCount(p) < 12 && d.length < 5 ? 4 : 0, newQuota(p, s.minutes, d.length))

  // New things: from the current unit, then the next one if there is room, then bonus words.
  // Starred phrases come first, and at least two get in even when new material is on hold.
  const wanted = unitId ? [] : p.saved.filter(i => c.unitOf[i] && !p.mem[i])
  const fresh: string[] = wanted.slice(0, Math.max(2, quota))
  const pool = unitId && unit ? [unit] : [...(unit ? [unit] : []), ...c.units.filter(u => u !== unit).sort((a, b) => a.level - b.level)]
  for (const u of pool) for (const i of unitItems(u)) if (!p.mem[i] && !fresh.includes(i) && fresh.length < quota) fresh.push(i)
  for (const u of pool) if (unitProgress(p, u) > 0.5) for (const [i] of u.extra) if (!p.mem[i] && !fresh.includes(i) && fresh.length < quota) fresh.push(i)

  // Grammar: a shaky note first, otherwise the note that belongs to the unit being learned.
  let grammar: Exercise[] = []
  const shaky = Object.entries(p.grammar).filter(([, r]) => r.length >= 3 && r.filter(x => !x).length / r.length >= 0.34).map(([k]) => k)
  const unseen = c.t.grammar.find(g => !p.seenNotes.includes(g.id) && !p.grammar[g.id] && unitProgress(p, c.units.find(u => u.id === g.unit)!) >= 0.4)
  const seen = c.t.grammar.filter(g => p.grammar[g.id])
  const note = shaky.length ? shaky[Math.floor(rnd() * shaky.length)] : unseen?.id
  if (note) grammar = [...(hasNote(c, note) ? [{ type: 'note' as const, id: note, why: 'grammar' as const }] : []), ...drills(c, note, rnd, total < 15 ? 2 : 4)]
  // Interleave: one question from an older note keeps grammar points distinct.
  if (seen.length && total > 15) grammar.push(...drills(c, seen[Math.floor(rnd() * seen.length)].id, rnd, 1).filter(e => !grammar.some(g => g.id === e.id)))

  // Each new item is introduced and met about twice more, so it costs roughly three slots.
  const room = Math.max(3, total - fresh.length * 3 - grammar.length)
  const extra = total - fresh.length * 3 - grammar.length - Math.min(d.length, room) > fresh.length
  const review: Exercise[] = d.slice(0, room).map(i => make(c, p, s, i, 'review', rnd, now))

  const out: Exercise[] = []
  const queue: { at: number; ex: () => Exercise }[] = []
  const newLeft = [...fresh], revLeft = [...review], gramLeft = [...grammar]
  const push = (e: Exercise) => { out.push(e); for (const q of queue.filter(q => q.at <= out.length)) { queue.splice(queue.indexOf(q), 1); push(q.ex()) } }
  while (newLeft.length || revLeft.length || gramLeft.length || queue.length) {
    for (const e of revLeft.splice(0, out.length === 0 ? 3 : 2)) push(e)
    for (const id of newLeft.splice(0, 2)) {
      push({ type: 'intro', id, why: 'new' })
      const after: Progress = { ...p, mem: { ...p.mem, [id]: { reps: 1, stability: 1 } as never } }
      const again = () => make(c, after, s, id, 'new', rnd, now)
      queue.push({ at: out.length + 1, ex: again }, { at: out.length + 7, ex: again })
      if (extra) queue.push({ at: out.length + 16, ex: again }) // time to spare: one more spaced recall
    }
    if (gramLeft.length && (out.length > total * 0.35 || !newLeft.length)) push(gramLeft.shift()!)
    if (!newLeft.length && !revLeft.length && !gramLeft.length && queue.length) { const q = queue.shift()!; push(q.ex()) }
  }
  // Time left over: practise the dullest words anyway.
  const full = Math.round(total * 0.8)
  if (out.length < full) {
    const old = Object.keys(p.mem).filter(i => !out.some(e => e.id === i)).sort((a, b) => shine(p.mem[a], now) - shine(p.mem[b], now)).slice(0, full - out.length)
    out.push(...old.map(i => make(c, p, s, i, 'review', rnd, now)))
  }
  // Always make at least one sentence yourself, so you leave with something you can say.
  const only = out.filter(e => e.type === 'hearBuild').pop() ?? out.filter(e => e.type === 'meaning' || e.type === 'word' || e.type === 'hearMeaning').pop()
  if (only && !out.some(e => ['build', 'type', 'speak'].includes(e.type))) { only.type = testType(c, only.id); delete only.opts }
  // End on something quick and winnable.
  const words = [...new Set([...fresh, ...d, ...Object.keys(p.mem)])].filter(isWord)
  const picked: string[] = []
  for (const w of words) if (picked.length < 5 && !picked.some(x => clean(c.b.items[x].v[0]) === clean(c.b.items[w].v[0]) || clean(c.t.items[x].v[0]) === clean(c.t.items[w].v[0]))) picked.push(w)
  if (picked.length === 5) out.push({ type: 'match', id: 'match', ids: picked, why: 'fluency' })
  return { list: dedupe(out), mix: { review: review.length, new: fresh.length, grammar: grammar.length } }
}
/** The same item twice in a row teaches nothing, so swap it forward. */
function dedupe(l: Exercise[]): Exercise[] {
  const x = [...l]
  for (let i = 1; i < x.length - 2; i++) if (x[i].id === x[i - 1].id && x[i].type !== 'intro' && x[i + 1].id !== x[i - 1].id && x[i + 1].type !== 'intro') [x[i], x[i + 1]] = [x[i + 1], x[i]]
  return x
}

/** Phrases for hands-free practice: fading ones, starred ones, the rest you know, then what comes next. */
export function handsFree(c: Course, p: Progress, s: Settings, now = new Date()): string[] {
  const known = Object.keys(p.mem).filter(i => c.unitOf[i]).sort((a, b) => shine(p.mem[a], now) - shine(p.mem[b], now)), u = nextUnit(c, p, s.interests)
  const all = [...new Set([...due(p, now).filter(i => c.unitOf[i]), ...p.saved.filter(i => c.unitOf[i]), ...known, ...(u ? unitItems(u) : [])])]
  return all.slice(0, Math.max(6, Math.min(60, s.minutes) * 5))
}
/** Finds words and sentences by either language or by pronunciation. */
export function find(c: Course, text: string): string[] {
  const q = plain(text), seen = new Set<string>()
  if (!q) return []
  const rank = (id: string) => {
    const it = c.t.items[id], all = [...c.b.items[id].v, ...it.v, it.r?.join(' ') ?? ''].map(plain)
    return all.includes(q) ? 0 : all.some(v => v.startsWith(q)) ? 1 : all.some(v => v.includes(' ' + q)) ? 2 : all.some(v => v.includes(q)) ? 3 : 9
  }
  return Object.keys(c.unitOf).map(id => [rank(id), id] as const).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0] || c.b.items[a[1]].v[0].length - c.b.items[b[1]].v[0].length).map(x => x[1])
    .filter(id => { const k = c.b.items[id].v[0] + '|' + c.t.items[id].v[0]; return !seen.has(k) && !!seen.add(k) }).slice(0, 30)
}

/** A focused set for one coach tip. */
export function buildFocus(c: Course, p: Progress, s: Settings, tip: Tip, rnd: Rng = Math.random, now = new Date()): Exercise[] {
  const n = Math.max(8, Math.min(20, Math.round((s.minutes * 60) / paceOf(p) / 1.5)))
  const known = Object.keys(p.mem).sort((a, b) => shine(p.mem[a], now) - shine(p.mem[b], now))
  switch (tip.kind) {
    case 'review': return shuffle(due(p, now).slice(0, n + 6), rnd).map(i => make(c, p, s, i, 'review', rnd, now))
    case 'skill': return known.slice(0, n).map(i => make(c, p, s, i, 'skill', rnd, now, tip.skill))
    case 'grammar': return [...(hasNote(c, tip.note) ? [{ type: 'note' as const, id: tip.note, why: 'grammar' as const }] : []), ...drills(c, tip.note, rnd, 8)]
    case 'mistake': {
      if (tip.mistake === 'gender') return known.filter(i => isWord(i) && c.t.items[i].v[0].includes(' ')).slice(0, n).map(i => ({ type: 'type', id: i, why: 'skill' }))
      const sent = known.filter(i => !isWord(i))
      const pool = tip.mistake === 'accent' ? known.filter(i => /[^\x00-\x7f¿¡’]/.test(c.t.items[i].v[0])) : sent.length >= 4 ? sent : known
      return pool.slice(0, n).map(i => make(c, p, s, i, 'skill', rnd, now, 'write'))
    }
    case 'script': return scriptExercises(c, tip.group, rnd)
    case 'unit': return buildSession(c, p, s, rnd, now, tip.unit).list
    default: return []
  }
}
