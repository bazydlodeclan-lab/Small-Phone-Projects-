import { describe, expect, it } from 'vitest'
import { buildFocus, buildSession, choices, coach, due, find, handsFree, newQuota, nextUnit, pickType, unitItems, unitProgress, wordCount } from '../src/engine/coach'
import { review, shine } from '../src/engine/memory'
import { answerPlacement, applyPlacement, placementQuestion, startPlacement } from '../src/engine/placement'
import { dayKey, emptyProgress, record, rhythm, skillPercent, KIND } from '../src/engine/profile'
import { clean } from '../src/engine/text'
import type { Exercise, Progress, Skill } from '../src/types'
import { LANGS, course, rng, settings } from './helpers'

const es = course('en', 'es'), DAY = 86400000
const T0 = new Date('2027-01-04T10:00:00')
const at = (d: number) => new Date(+T0 + d * DAY)

/** A pretend learner who practises daily. `good` gives their chance of a right answer. */
function live(days: number, good: (e: Exercise, now: Date, p: Progress) => number, c = es, seed = 1, s = settings) {
  const rnd = rng(seed)
  let p = emptyProgress()
  const sizes: number[] = [], news: number[] = []
  for (let d = 0; d < days; d++) {
    const now = at(d), plan = buildSession(c, p, s, rnd, now)
    sizes.push(plan.list.length); news.push(plan.mix.new)
    for (const ex of plan.list) p = record(p, c, { ex, ok: rnd() < good(ex, now, p), seconds: 9 }, now)
  }
  return { p, sizes, news }
}

describe('memory', () => {
  it('spaces reviews further apart as you keep getting them right', () => {
    let c = review(undefined, 'good', T0); const gaps: number[] = []
    for (let i = 0; i < 6; i++) { const t = new Date(c.due); const n = review(c, 'good', t); gaps.push((+n.due - +t) / DAY); c = n }
    expect(gaps[5]).toBeGreaterThan(gaps[2]); expect(gaps[5]).toBeGreaterThan(20)
  })
  it('words lose shine over time and regain it on review', () => {
    let c = review(undefined, 'good', T0); c = review(c, 'good', at(1))
    expect(shine(c, at(30))).toBeLessThan(shine(c, at(2)))
    expect(shine(review(c, 'good', at(30)), at(30))).toBeGreaterThan(0.99)
  })
  it('survives being saved as JSON', () => {
    const c = JSON.parse(JSON.stringify(review(undefined, 'good', T0)))
    expect(() => review(c, 'good', at(3))).not.toThrow(); expect(shine(c, at(3))).toBeGreaterThan(0)
  })
})
describe('sessions', () => {
  it('the first ever session starts by teaching, not testing', () => {
    const l = buildSession(es, emptyProgress(), settings, rng(1), T0).list
    expect(l[0].type).toBe('intro')
    const seen = new Set<string>()
    for (const e of l) { if (e.type === 'intro') seen.add(e.id); else if (e.type === 'match') e.ids!.forEach(i => expect(seen).toContain(i)); else if (e.type !== 'drill' && e.type !== 'note') expect(seen).toContain(e.id) }
  })
  it('fits the time the learner has', () => {
    for (const m of [5, 10, 20, 30]) {
      const n = buildSession(es, emptyProgress(), { ...settings, minutes: m }, rng(2), T0).list.length
      expect(n * 11 / 60, `${m} minutes`).toBeGreaterThan(m * 0.4); expect(n * 11 / 60, `${m} minutes`).toBeLessThan(m * 1.5)
    }
  })
  it('respects "can\'t speak" and "can\'t listen"', () => {
    const { p } = live(12, () => 0.9)
    const l = buildSession(es, p, { ...settings, noSpeakUntil: +at(99), noListenUntil: +at(99) }, rng(3), at(12)).list
    expect(l.filter(e => ['speak', 'listen'].includes(KIND[e.type].skill as string))).toEqual([])
  })
  it('gives fewer new words to someone who is struggling', () => {
    const p = emptyProgress()
    expect(newQuota({ ...p, recent: Array(20).fill(0) }, 10, 0)).toBeLessThan(newQuota({ ...p, recent: Array(20).fill(1) }, 10, 0))
    expect(newQuota(p, 10, 60)).toBe(0)
  })
  it('builds a valid session for every one of the 110 language pairs', () => {
    for (const b of LANGS) for (const t of LANGS) if (b !== t) {
      const c = course(b, t), { p } = live(4, () => 0.85, c, 7)
      for (const e of buildSession(c, p, settings, rng(5), at(4)).list) {
        if (e.opts && e.type !== 'drill') { expect(new Set(e.opts).size).toBe(e.opts.length); expect(e.opts).toContain(e.id); expect(e.opts.length).toBeGreaterThanOrEqual(3) }
        if (e.type === 'drill') expect(e.opts!.length).toBe(3)
      }
    }
  })
  it('never offers a wrong option that is also right', () => {
    for (const t of LANGS.slice(1)) { const c = course('en', t); for (const u of c.units) for (const [id] of u.words) for (const o of choices(c, id, rng(4))) {
      expect(c.b.items[o].v.map(clean)).not.toContain(clean(c.b.items[id].v[0])); expect(c.t.items[o].v.map(clean)).not.toContain(clean(c.t.items[id].v[0]))
    } }
  })
})
describe('adapting to the learner', () => {
  const weakAt = (k: Skill) => live(16, e => (KIND[e.type].skill === k ? 0.35 : 0.95), es, 11).p
  it('notices the weak skill and says so', () => {
    for (const k of ['listen', 'write', 'speak'] as Skill[]) {
      const p = weakAt(k), tip = coach(es, p, settings, at(16)).find(t => t.kind === 'skill')
      expect(tip, k).toMatchObject({ skill: k }); expect(skillPercent(p, k)).toBeLessThan(65)
      const drill = buildFocus(es, p, settings, tip!, rng(1), at(16))
      expect(drill.length).toBeGreaterThan(5); expect(drill.every(e => KIND[e.type].skill === k)).toBe(true)
    }
  })
  it('gives the weak skill more practice than an even learner gets', () => {
    const share = (p: Progress) => { const r = rng(9); let n = 0; const ids = Object.keys(p.mem); for (let i = 0; i < 1500; i++) if (KIND[pickType(es, p, settings, ids[i % ids.length], r, at(16))].skill === 'listen') n++; return n / 1500 }
    const even = live(16, () => 0.9, es, 11).p
    const p = { ...even, skills: { ...even.skills, listen: { r: -1, n: 50 } } }
    expect(share(p)).toBeGreaterThan(share(even) * 1.2)
  })
  it('spots a shaky grammar point', () => {
    const { p } = live(25, e => (e.type === 'drill' && e.id.startsWith('ser-estar') ? 0.1 : 0.95))
    expect(coach(es, p, settings, at(25)).find(t => t.kind === 'grammar')).toMatchObject({ note: 'ser-estar' })
  })
  it('puts reviews first after a long break, and does not pile on new words', () => {
    const { p } = live(25, () => 0.92)
    const back = at(70)
    expect(coach(es, p, settings, back)[0].kind).toBe('review'); expect(buildSession(es, p, settings, rng(1), back).mix.new).toBeLessThanOrEqual(1)
  })
  it('a struggling learner still gets the practice time they asked for', () => {
    const l = live(21, e => (KIND[e.type]?.skill === 'listen' ? 0.6 : 0.85))
    expect(Math.min(...l.sizes.slice(10))).toBeGreaterThanOrEqual(40) // ten minutes at nine seconds each is 66
  })
  it('two different learners get different advice', () => {
    expect(coach(es, weakAt('listen'), settings, at(16))).not.toEqual(coach(es, weakAt('write'), settings, at(16)))
  })
  it('interests change which unit comes next', () => {
    const p = applyPlacement(es, emptyProgress(), { lo: 4, hi: 4, at: 4, asked: 9, ok: [], done: true }, T0, rng(1))
    expect(nextUnit(es, p, ['travel'])!.tags).toContain('travel')
  })
})
describe('over months', () => {
  const forget = (e: Exercise, now: Date, p: Progress) => (e.type === 'intro' || !p.mem[e.id] ? 0.9 : 0.35 + 0.63 * shine(p.mem[e.id], now))
  it('a steady learner finishes the core course, keeps it, and is never buried in reviews', () => {
    const { p, sizes } = live(150, forget, es, 21)
    const core = es.units.flatMap(unitItems)
    expect(core.filter(i => p.mem[i]).length / core.length).toBeGreaterThan(0.95)
    const now = at(150), avg = Object.values(p.mem).reduce((a, m) => a + shine(m, now), 0) / Object.keys(p.mem).length
    expect(avg).toBeGreaterThan(0.85); expect(Math.max(...sizes)).toBeLessThan(110)
    expect(due(p, now).length).toBeLessThan(80)
  })
  it('sessions never run dry', () => {
    const { sizes } = live(150, () => 1, es, 22)
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(8)
  })
  it('new words keep coming in the first two weeks', () => {
    const { p, news } = live(14, () => 0.9); expect(news.slice(0, 5).every(n => n >= 3)).toBe(true); expect(wordCount(p)).toBeGreaterThan(45)
  })
})
describe('placement', () => {
  const run = (level: number, seed: number) => {
    const r = rng(seed); let s = startPlacement(es)
    while (!s.done) { const q = placementQuestion(es, s, r), u = es.units.indexOf(es.unitOf[q.id]); s = answerPlacement(s, u < level ? r() < 0.97 : r() < 0.25) }
    return s
  }
  it('lands near the real level within 14 questions', () => {
    for (const level of [0, 5, 11, 17, 22]) {
      const got = Array.from({ length: 40 }, (_, i) => run(level, i * 77 + 5))
      const err = got.reduce((a, s) => a + Math.abs(s.lo - level), 0) / got.length
      expect(err, `level ${level}`).toBeLessThan(3); expect(Math.max(...got.map(s => s.asked))).toBeLessThanOrEqual(16)
    }
  })
  it('does not flood the next day with reviews', () => {
    const p = applyPlacement(es, emptyProgress(), { lo: 22, hi: 22, at: 21, asked: 9, ok: [], done: true }, T0, rng(1))
    expect(due(p, at(1)).length).toBe(0); expect(due(p, at(15)).length).toBe(Object.keys(p.mem).length); expect(unitProgress(p, es.units[21])).toBe(1)
  })
})
describe('rhythm', () => {
  const on = (...ds: number[]): Progress => ({ ...emptyProgress(), days: Object.fromEntries(ds.map(d => [dayKey(at(d)), [300, 20, 18] as [number, number, number]])) })
  it('counts weeks that met the goal', () => expect(rhythm(on(0, 1, 2, 7, 8, 9), 3, at(10))).toMatchObject({ thisWeek: 3, weeks: 2 }))
  it('forgives one missed week', () => expect(rhythm(on(0, 1, 2, 14, 15, 16), 3, at(17)).weeks).toBe(2))
  it('two missed weeks start a new run', () => expect(rhythm(on(0, 1, 2, 21, 22, 23), 3, at(24)).weeks).toBe(1))
})

describe('phrases you choose', () => {
  const words = es.units[8].words.map(w => w[0])
  it('starred phrases are taught first, even while struggling', () => {
    const p = { ...emptyProgress(), saved: [words[0], es.units[9].sents[0]] }
    const intro = (q: Progress) => buildSession(es, q, settings, rng(1), T0).list.filter(e => e.type === 'intro').map(e => e.id)
    expect(intro(p).slice(0, 2)).toEqual(p.saved); expect(new Set(intro(p)).size).toBe(intro(p).length)
    expect(intro({ ...p, saved: words.slice(0, 5), recent: Array(20).fill(0) }).length).toBeGreaterThanOrEqual(2)
    const done = record(p, es, { ex: { type: 'intro', id: words[0], why: 'new' }, ok: true, seconds: 5 }, T0)
    expect(intro(done)).not.toContain(words[0])
  })
  it('finds a phrase from either side, accents or not, in every language', () => {
    for (const l of LANGS) { const c = l === 'en' ? course('es', 'en') : course('en', l); for (const id of Object.keys(c.unitOf).slice(0, 60)) for (const side of [c.b, c.t]) { const v = side.items[id].v[0], hits = find(c, v).map(h => side.items[h].v[0]); expect(hits, `${l} ${id}`).toContain(v) } }
    expect(find(es, 'adios').map(i => es.t.items[i].v[0]).join()).toMatch(/adiós/i)
    expect(es.t.items[find(es, 'water')[0]].v[0]).toBe('el agua')
    expect(find(es, '   ')).toEqual([]); expect(find(es, 'zzqx')).toEqual([])
  })
  it('hands-free practice has something for a beginner and starts with fading words for others', () => {
    expect(handsFree(es, emptyProgress(), settings, T0).length).toBeGreaterThan(5)
    const { p } = live(6, () => 0.9); const now = at(20)
    expect(handsFree(es, p, settings, now)[0]).toBe(due(p, now)[0])
  })
})
