import { expect, test } from 'vitest'
import { buildSession, due, nextUnit, unitItems, unitProgress } from '../src/engine/coach'
import { assumeKnown, shine } from '../src/engine/memory'
import { dayKey, emptyProgress, record } from '../src/engine/profile'
import { PASS, STAGES, TENSES, addTime, dayPlan, didIt, forecast, logVerb, markVerb, openTenses, pickUnit, reply, roadHours, stageDone, stageNow, stageTest, tick, unitsIn, verbRound, withPlan } from '../src/engine/road'
import { isEnglish, slips } from '../src/engine/slips'
import { parseState } from '../src/store'
import { full, rng, settings } from './helpers'

const c = full(), noon = new Date(2027, 0, 4, 12)
const knowing = (n: number) => { const p = emptyProgress(); for (const u of c.units.slice(0, n)) for (const i of unitItems(u)) p.mem[i] = assumeKnown(noon, 0.5); return p }

test('the path runs from zero to fluent in order, and every topic is complete', () => {
  expect(STAGES.map(s => unitsIn(c, s.n).length)).toEqual([22, 14, 18, 15])
  for (const u of c.units) {
    const r = c.road!.units[u.id], ids = [...r.story, ...r.chat.turns.flatMap(t => [t.id, t.m, ...t.re.map(x => x[1])]), r.chat.end]
    for (const i of ids) { expect(c.t.items[i]?.v[0], i).toBeTruthy(); expect(c.b.items[i]?.v[0], i).toBeTruthy() }
    for (const [, w] of ids.flatMap(i => c.t.items[i].k ?? [])) expect(c.b.items[w], w).toBeTruthy()
  }
  let p = emptyProgress(); const seen: number[] = []
  for (let i = 0; i < c.units.length; i++) { const u = nextUnit(c, p, [])!; seen.push(c.road!.units[u.id].stage); for (const x of unitItems(u)) p.mem[x] = assumeKnown(noon, 0.5) }
  expect(seen).toEqual([...seen].sort()); expect(nextUnit(c, p, [])).toBeUndefined(); expect(stageNow(c, p)).toBe(4)
})
test('every topic has its grammar note, met while learning that topic', () => {
  for (const u of c.units.filter(u => u.level > 4)) expect(c.t.grammar.filter(g => g.unit === u.id).length, u.id).toBe(1)
})
test('the plan fits the time, is never only questions, and always starts with the lesson', () => {
  for (const minutes of [5, 10, 15, 20, 30, 45, 60, 90, 120]) for (const known of [0, 3, 30]) for (let d = 0; d < 7; d++) {
    const steps = dayPlan(c, knowing(known), { ...settings, minutes }, new Date(2027, 0, 4 + d, 12)), total = steps.reduce((n, s) => n + s.min, 0), at = `${minutes} min, ${known} topics, day ${d}`
    expect(steps[0].kind, at).toBe('lesson'); expect(steps.some(s => ['chat', 'tale', 'tell', 'talk'].includes(s.kind) || (minutes < 20 && s.kind === 'verbs')), at).toBe(true)
    expect(total, at).toBeGreaterThanOrEqual(Math.min(minutes, 40) - 4); expect(total, at).toBeLessThanOrEqual(minutes + 2)
    for (const s of steps) { expect(s.min, at).toBeGreaterThan(1); expect(s.min, at).toBeLessThanOrEqual(s.kind === 'watch' ? 60 : 25); if (!['lesson', 'verbs', 'watch'].includes(s.kind)) expect(c.road!.units[s.arg], at).toBeTruthy() }
  }
})
test('at ten minutes a day, every kind of practice comes round within a week', () => {
  const kinds = new Set(Array.from({ length: 7 }, (_, d) => dayPlan(c, knowing(5), { ...settings, minutes: 10 }, new Date(2027, 0, 4 + d, 12))).flat().map(s => s.kind))
  expect([...kinds].sort()).toEqual(['chat', 'lesson', 'tale', 'talk', 'tell', 'verbs'])
})
test('when you cannot speak, the plan has no speaking-only steps', () => {
  const kinds = dayPlan(c, knowing(5), { ...settings, minutes: 60, noSpeakUntil: +noon + 1e6 }, noon).map(s => s.kind)
  expect(kinds).not.toContain('tell'); expect(kinds).not.toContain('talk'); expect(kinds).toContain('chat')
})
test('finishing a step ticks it once, and changing your minutes keeps what you did', () => {
  let p = withPlan(c, knowing(5), { ...settings, minutes: 30 }, noon)
  p = tick(p, 'lesson', noon); expect(p.road.plan!.steps.filter(s => s.done).map(s => s.kind)).toEqual(['lesson'])
  expect(tick(p, 'lesson', noon)).toBe(p)
  const q = withPlan(c, p, { ...settings, minutes: 60 }, noon); expect(q.road.plan!.steps.filter(s => s.done).map(s => s.kind)).toEqual(['lesson'])
  expect(withPlan(c, q, { ...settings, minutes: 60 }, noon)).toBe(q)
  const next = withPlan(c, q, { ...settings, minutes: 60 }, new Date(2027, 0, 5, 9)); expect(next.road.plan!.steps.some(s => s.done)).toBe(false)
})
test('each day brings a topic you have not done yet, then the one done least', () => {
  let p = knowing(3); const ids = c.units.slice(0, 3).map(u => u.id)
  for (const id of ids) { expect(pickUnit(c, p, settings, 'chat')).toBe(id); p = didIt(p, 'chat', id) }
  p = didIt(p, 'chat', ids[0]); expect(pickUnit(c, p, settings, 'chat')).toBe(ids[1])
})
test('progress through a stage needs words and real use', () => {
  let p = knowing(22); expect(stageDone(c, p, 1)).toBeCloseTo(0.5)
  for (const u of unitsIn(c, 1)) { for (const k of ['tale', 'chat', 'tell'] as const) p = didIt(p, k, u.id); p = { ...p, talks: { ...p.talks, [u.id]: 1 } } }
  expect(stageDone(c, p, 1)).toBeCloseTo(1); expect(stageDone(c, p, 2)).toBe(0)
})
test('the forecast follows your own pace, and time adds up', () => {
  const p = emptyProgress()
  expect(forecast(p, { ...settings, minutes: 60, daysPerWeek: 7 }, 700, noon).weeks).toBe(100)
  expect(forecast(p, { ...settings, minutes: 120, daysPerWeek: 7 }, 700, noon).weeks).toBe(50)
  const q = addTime(p, 1800, noon); expect(roadHours(q)).toBe(0.5); expect(q.days[dayKey(noon)][1]).toBeGreaterThan(100)
})
test('verb rounds only use forms you have met, and accents that change the meaning count', () => {
  expect(openTenses(c, emptyProgress()).map(t => t.k)).toEqual(['pres']); expect(openTenses(c, knowing(69)).length).toBe(TENSES.length)
  let p = knowing(69); const r = verbRound(c, p, rng(3)); expect(r.length).toBe(10)
  for (const t of TENSES) for (let i = 0; i < 10; i++) p = logVerb(p, t.k, t.k !== 'subj')
  const n = Array.from({ length: 20 }, (_, i) => verbRound(c, p, rng(i + 1))).flat(); expect(n.filter(a => a.tense === 'subj').length).toBeGreaterThan(n.length * 0.35)
  const hablar = c.road!.verbs.find(v => v.v === 'hablar')!, pret = { verb: hablar, tense: 'pret' as const, who: 2, answer: 'habló' }
  expect(markVerb(pret, ' Ella habló. ')).toBe('yes'); expect(markVerb(pret, 'hablo')).toBe('no'); expect(markVerb({ ...pret, tense: 'impf', who: 3, answer: 'hablábamos' }, 'hablabamos')).toBe('accent')
})
test('Rac answers what you said', () => {
  const turn = { id: 'x', m: 'm', re: [[['perro', 'gato'], 'pet'], [['no'], 'none'], [['si'], 'yes'], [['dos hermanos'], 'two']] as [string[], string][] }
  const say = (s: string) => reply(c, turn, s, rng(1))
  expect(say('Sí, tengo dos gatos')).toBe('pet'); expect(say('No tengo perro')).toBe('none'); expect(say('Sí, claro')).toBe('yes'); expect(say('Tengo dos hermanos.')).toBe('two')
  expect(c.road!.acks).toContain(say('Siempre')); expect(c.road!.acks).toContain(say(''))
})
test('in every chat, the example answer gets a fitting reply, not a neutral one', () => {
  const miss = c.units.flatMap(u => c.road!.units[u.id].chat.turns.filter(t => c.road!.acks.includes(reply(c, t, c.t.items[t.m].v[0], rng(1)))).map(t => `${t.id}: ${c.t.items[t.m].v[0]}`))
  expect(miss).toEqual([])
})
test('mistake spotting never flags correct Spanish', () => {
  const ok = [...Object.values(c.t.items).flatMap(i => i.v), ...c.t.grammar.flatMap(g => [...g.ex.map(e => e[0]), ...g.drills.map(d => d.q.replace('___', d.a))])]
  expect(ok.flatMap(s => slips(s).map(x => `${s} → ${x.bad} → ${x.good}`))).toEqual([])
})
test.each([
  ['Yo es estudiante', 'yo soy'], ['Soy 14 años', 'tengo 14 años'], ['Me gusta los perros', 'me gustan los perros'], ['Estoy hambre', 'tengo hambre'], ['Es calor hoy', 'hace calor'], ['Es muy mucho', 'mucho'],
  ['Es más bueno', 'mejor'], ['La problema es grande', 'el problema'], ['Quiero un otro café', 'otro'], ['Voy a el cine', 'al'], ['La casa de el hombre', 'del'], ['Voy comer pizza', 'voy a comer'], ['Quiero que vienes', 'quiero que vengas'],
  ['Ojalá tienes suerte', 'ojalá tengas'], ['La gente son amables', 'la gente es'], ['Soy muy cansado', 'estoy muy cansado'], ['Mi padres viven aquí', 'mis padres'], ['Juego en lunes', 'el lunes'], ['Si tendría dinero', 'si tuviera'],
  ['Depende en el día', 'depende de'], ['Estoy excitado', 'estoy emocionado/a'], ['Soy de México y estoy estudiante', 'soy estudiante'], ['Tengo estudiar', 'tengo que estudiar'], ['Hay el banco aquí', 'hay un banco'], ['Busco por mi llave', 'busco'], ['Yo gusto pizza', 'me gusta'], ['Escucho a música', 'escucho'], ['Espero por el autobús', 'espero'],
])('spots: %s', (bad, good) => { expect(slips(bad).map(s => s.good)).toContain(good) })
test('English answers are noticed, Spanish ones are not', () => {
  expect(isEnglish('I like to play football')).toBe(true); expect(isEnglish('my name is Sam')).toBe(true); expect(isEnglish('Me llamo Sam')).toBe(false); expect(isEnglish('no')).toBe(false)
  const wrong = Object.keys(c.t.items).filter(i => /\.c\d+m$/.test(i) && isEnglish(c.t.items[i].v[0])); expect(wrong).toEqual([])
})
test('a checkpoint is fair: 24 mixed questions from its own stage', () => {
  for (const s of STAGES) { const l = stageTest(c, s.n, rng(s.n)), us = new Set(unitsIn(c, s.n).map(u => u.id)); expect(l.length).toBe(24); expect(new Set(l.map(e => e.type)).size).toBeGreaterThanOrEqual(4)
    for (const e of l) { expect(us.has(e.type === 'drill' ? c.t.grammar.find(g => g.id === e.id.split('/')[0])!.unit : c.unitOf[e.id].id)).toBe(true); if (e.opts && e.type !== 'drill')  expect(e.opts.length).toBe(4) } }
  expect(PASS).toBe(80)
})
test('an old save gains an empty path log, and long days are allowed', () => {
  const p = emptyProgress() as Partial<ReturnType<typeof emptyProgress>>; delete p.road
  const s = parseState(JSON.stringify({ v: 1, settings: { ...settings, minutes: 120 }, courses: { es: p } }))!
  expect(s.courses.es!.road.tale).toEqual({}); expect(s.settings.minutes).toBe(120)
})
test('a lesson in a late topic still builds', () => {
  const p = knowing(40), l = buildSession(c, p, { ...settings, minutes: 25 }, rng(5), noon).list
  expect(l.some(e => e.type === 'intro' && e.id.startsWith(c.units[40].id))).toBe(true); expect(unitProgress(p, c.units[39])).toBe(1)
})
test('following the plan finishes every topic in about 200 hours, with no pile of reviews, then turns to real Spanish', () => {
  const r = rng(5), s = { ...settings, minutes: 120, daysPerWeek: 7 }; let p = emptyProgress(), d = 0
  for (; d < 140 && nextUnit(c, p, []); d++) {
    const now = new Date(2027, 0, 4 + d, 17)
    p = withPlan(c, p, s, now)
    for (const x of p.road.plan!.steps) {
      if (x.kind === 'lesson') {
        for (const ex of buildSession(c, p, { ...s, minutes: x.min }, r, now).list) { const m = p.mem[ex.id]; p = record(p, c, { ex, ok: r() < (m ? shine(m, now) : 0.7) * 0.95 + 0.03, seconds: 11 }, now) }
        p = tick(p, 'lesson', now)
      } else {
        p = addTime(p, x.min * 60, now)
        p = x.kind === 'chat' || x.kind === 'tale' || x.kind === 'tell' ? didIt(p, x.kind, x.arg) : x.kind === 'talk' ? tick({ ...p, talks: { ...p.talks, [x.arg]: 1 } }, 'talk', now) : tick(p, x.kind, now)
      }
    }
    expect(due(p, now).length).toBeLessThan(80)
  }
  expect(nextUnit(c, p, [])).toBeUndefined(); expect(roadHours(p)).toBeGreaterThan(120); expect(roadHours(p)).toBeLessThan(260)
  for (const u of c.units.slice(0, -4)) expect(p.road.chat[u.id], u.id).toBeGreaterThan(0)
  const before = dayPlan(c, emptyProgress(), s, noon), after = dayPlan(c, p, s, noon), watch = (l: typeof after) => l.filter(x => x.kind === 'watch').reduce((n, x) => n + x.min, 0)
  expect(watch(after)).toBeGreaterThan(watch(before)); expect(watch(after)).toBeGreaterThan(55); expect(after.reduce((n, x) => n + x.min, 0)).toBe(120)
}, 60000)
