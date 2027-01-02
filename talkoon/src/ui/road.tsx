import { useEffect, useMemo, useState } from 'preact/hooks'
import { coach, unitProgress, wordCount, type Tip } from '../engine/coach'
import { record } from '../engine/profile'
import { LOOK, PASS, STAGES, addTime, forecast, roadHours, stageDone, stageNow, stageTest, tick, unitsIn, withPlan, type Stage } from '../engine/road'
import { num, t } from '../i18n'
import { get, setProgress, setSettings, useStore } from '../store'
import type { Course, Exercise, Step } from '../types'
import { Bar, Btn, Icon, Rac } from './bits'
import { ExerciseView } from './exercise'
import { Week } from './session'
import { TipCard } from './today'

type Go = (h: string) => void
const log = (c: Course) => get().courses[c.target]!
export const Back = ({ to, children }: { to: string; children: string }) => <a class="btn text backlink" href={`#/${to}`}><Icon n="back" size={20} />{children}</a>
/** Today's plan, made once in the morning so it doesn't shift under you. */
function usePlan(c: Course): Step[] {
  const st = useStore(), p = withPlan(c, log(c), st.settings)
  useEffect(() => { if (p !== log(c)) setProgress(q => withPlan(c, q, get().settings)) })
  return p.road.plan!.steps
}
const name = (c: Course, s: Step) => LOOK[s.kind].t + (c.b.units[s.arg] ? `: ${s.kind === 'tale' ? c.road!.units[s.arg].title[1] : s.kind === 'chat' ? c.road!.units[s.arg].chat.t : s.kind === 'talk' ? c.b.units[s.arg].d : c.b.units[s.arg].t}` : '')
const path = (s: Step) => (s.arg ? `${s.kind}/${s.arg}` : s.kind)

/** What to do now. Shown after every activity, so there is always exactly one next thing. */
export function NextStep({ c, go, lesson }: { c: Course; go: Go; lesson?: () => void }) {
  const steps = usePlan(c), s = steps.find(x => !x.done), left = steps.filter(x => !x.done).length
  if (!s) return <div class="nextstep card center"><h2>That's everything for today!</h2><p>Your plan is done. Rest helps it stick.</p><Btn onClick={() => go('today')}>{t('done')}</Btn></div>
  return <div class="nextstep card center"><p class="muted">{left === 1 ? 'One thing left today' : `${left} things left today`}</p><Btn onClick={() => (s.kind === 'lesson' && lesson ? lesson() : go(path(s)))}><span>Next: {name(c, s)} · {s.min} min</span></Btn><Btn kind="text" onClick={() => go('today')}>Back to my plan</Btn></div>
}

export function RoadToday({ c, go, onLesson, onCheck, onTip }: { c: Course; go: Go; onLesson: () => void; onCheck: () => void; onTip: (t: Tip) => void }) {
  const weak = useMemo(() => coach(c, log(c), get().settings).filter(x => ['skill', 'grammar', 'mistake'].includes(x.kind)).slice(0, 2), [log(c)])
  const steps = usePlan(c), p = log(c), s = get().settings, at = steps.findIndex(x => !x.done), now = steps[at], run = (x: Step) => (x.kind === 'lesson' ? onLesson() : go(path(x)))
  const stage = STAGES[stageNow(c, p) - 1], u = c.units.find(x => unitProgress(p, x) >= 0.4 && !p.road.tasks.includes(x.id))
  const ready = STAGES.find(x => stageDone(c, p, x.n) >= 0.75 && (p.road.tests[x.n] ?? 0) < PASS)
  return <div class="page today">
    <section class="hero"><Rac mood={now ? 'happy' : 'yay'} size={104} /><div><h1>{!now ? 'You finished today!' : !wordCount(p) ? 'Hi! Here is your first day.' : at === 0 ? 'Here is your plan for today.' : `Step ${at + 1} of ${steps.length}`}</h1>
      <p class="why">{now ? LOOK[now.kind].why : 'Come back tomorrow for a fresh plan, or do any step again.'}</p>
      {now && <Btn class="start" onClick={() => run(now)}><span>Start: {name(c, now)} · {now.min} min</span></Btn>}</div></section>
    <ol class="plan-list">{steps.map((x, i) => <li key={i}><button type="button" class={`tip ${i === at ? 'now' : ''}`} data-step={x.kind} onClick={() => run(x)}><span class="temo" aria-hidden="true">{x.done ? '✅' : LOOK[x.kind].e}</span><span><strong>{name(c, x)}</strong><span class="muted">{x.done ? 'Done' : `${x.min} min`}</span></span></button></li>)}</ol>
    {ready && <button type="button" class="tip" onClick={() => go(`test/${ready.n}`)}><span class="temo" aria-hidden="true">🏁</span><span><strong>Checkpoint: {ready.t}</strong><span class="muted">You look ready. 24 questions, no hints.</span></span></button>}
    {u && <section class="card task"><h2>In real life</h2><p>{c.road!.units[u.id].task}</p><Btn kind="soft" onClick={() => setProgress(q => ({ ...q, road: { ...q.road, tasks: [...q.road.tasks, u.id] } }))}>I did it</Btn></section>}
    {p.check && p.check.unit < c.units.length && <button type="button" class="tip" onClick={onCheck}><span class="temo" aria-hidden="true">🧭</span><span><strong>{t('quick_check')}</strong><span class="muted">{t('chk_at', { n: num(p.check.unit + 1), m: num(c.units.length) })}</span></span></button>}
    <button type="button" class="tip" onClick={() => go('road')}><span class="temo" aria-hidden="true">🛣️</span><span class="grow"><strong>Stage {stage.n} of 4: {stage.t}</strong><span class="muted">{stage.can}</span><Bar value={stageDone(c, p, stage.n)} label="Progress in this stage" /></span></button>
    <Week />
    <section><h2>More practice</h2><div class="tips">{weak.map(x => <TipCard key={x.kind} c={c} tip={x} onGo={() => onTip(x)} />)}{([['partner', '🗣️', 'Talk with an AI partner', 'Free, open conversation about anything, with a ready-made prompt.'], ['watch', LOOK.watch.e, LOOK.watch.t, LOOK.watch.why], ['listen', '🎧', t('hf'), t('hf_text')]]).filter(x => x[0] !== 'watch' || !steps.some(y => y.kind === 'watch')).map(([k, e, a, b]) => <button key={k} type="button" class="tip" onClick={() => go(k)}><span class="temo" aria-hidden="true">{e}</span><span><strong>{a}</strong><span class="muted">{b}</span></span></button>)}</div></section>
    {s.minutes < 30 && <p class="muted small">At {s.minutes} minutes a day the whole path takes years. The <a href="#/road">road</a> shows what more time would do.</p>}
  </div>
}

const when = (d: Date) => d.toLocaleDateString('en', { month: 'long', year: 'numeric' })
/** The whole way from zero to fluent, with an honest date. */
export function RoadView({ c, go }: { c: Course; go: Go }) {
  const st = useStore(), p = log(c), s = st.settings, now = stageNow(c, p), h = roadHours(p), end = forecast(p, s, 700)
  return <div class="page"><Back to="today">{t('today')}</Back><h1>Your road to fluent Spanish</h1>
    <section class="card"><p><strong>{num(Math.round(h * 10) / 10)} of about 700 hours done.</strong></p><Bar value={h / 700} label="Hours done" /><p>At {s.minutes} minutes, {s.daysPerWeek} days a week, you would get there around <strong>{when(end.date)}</strong>.</p>
      <div class="chips">{[30, 60, 120].map(m => <button key={m} type="button" class="chip" aria-pressed={s.minutes === m} onClick={() => { setSettings({ minutes: m }) }}><b>{m} min a day</b><small>{when(forecast(p, { ...s, minutes: m }, 700).date)}</small></button>)}</div>
      <p>The {c.units.length} topics take about 200 hours. The rest is listening to real Spanish and talking with people or an AI partner. Once the topics are done, your plan moves over to that.</p>
      <p class="muted small">This is an estimate. The US Foreign Service plans about 600 to 750 class hours for Spanish, and people differ a lot. No app can promise a date. Time spent listening to and speaking with real people counts just as much as time here.</p></section>
    {STAGES.map(x => <StageCard key={x.n} c={c} x={x} now={now} go={go} />)}
    <section class="card"><h2>What works, and why it is here</h2><ul class="plain"><li><b>Time is split four ways:</b> listening and reading, speaking and writing, studying words and grammar, and getting faster with what you know.</li><li><b>Reviews come just before you forget.</b></li><li><b>You speak from day one</b>, in your own words, and get your mistakes back at once.</li><li><b>You say the same thing three times</b>, faster each round.</li><li><b>From 45 minutes a day, real Spanish is part of the plan</b>, because fast speech only becomes clear with many hours of it.</li></ul></section>
  </div>
}
function StageCard({ c, x, now, go }: { c: Course; x: Stage; now: number; go: Go }) {
  const p = log(c), best = p.road.tests[x.n], us = unitsIn(c, x.n)
  return <section class={`card stagecard ${x.n === now ? 'now' : ''}`}><h2>{best >= PASS ? '✅' : `${x.n}.`} {x.t}</h2><p>{x.can}</p><p class="muted">Around level {x.level} · by about {x.hours} hours</p><Bar value={stageDone(c, p, x.n)} label={`Progress in stage ${x.n}`} />
    <details open={x.n === now}><summary>{us.length} topics</summary><div class="topics">{us.map(u => <button key={u.id} type="button" class="chip topic" onClick={() => go(`unit/${u.id}`)}><span>{u.e} {c.b.units[u.id].t}</span><small>{Math.round(unitProgress(p, u) * 100)}%</small></button>)}</div></details>
    <Btn kind="soft" onClick={() => go(`test/${x.n}`)}>{best === undefined ? 'Take the checkpoint' : `Checkpoint again (best ${best}%)`}</Btn></section>
}

/** A test over one stage. Misses go back into your lessons. */
export function StageTest({ c, n, go }: { c: Course; n: number; go: Go }) {
  const x = STAGES[n - 1], [on, setOn] = useState(false), [round, setRound] = useState(0), list = useMemo(() => stageTest(c, n, Math.random), [round]), [i, setI] = useState(0), [right, setRight] = useState(0)
  const ex: Exercise | undefined = list[i], pct = Math.round((right / list.length) * 100)
  useEffect(() => { scrollTo(0, 0); if (on && !ex) setProgress(p => ({ ...p, road: { ...p.road, tests: { ...p.road.tests, [n]: Math.max(p.road.tests[n] ?? 0, pct) } } })) }, [i])
  const Page = ({ h, children }: { h: string; children: preact.ComponentChildren }) => <main class="onboard center"><Rac mood="yay" size={120} /><h1 tabIndex={-1} ref={e => { e?.focus({ preventScroll: true }) }}>{h}</h1>{children}</main>
  if (!on) return <Page h={`Checkpoint: ${x.t}`}><p class="lead">{list.length} questions from this stage: words, sentences, listening and grammar. No hints. {PASS}% passes.</p><Btn onClick={() => setOn(true)}>{t('start')}</Btn><Btn kind="text" onClick={() => go('road')}>{t('not_now')}</Btn></Page>
  if (!ex) return <Page h={pct >= PASS ? 'You passed!' : 'Not yet, and now you know what to work on.'}><p class="lead">{right} of {list.length} right ({pct}%). What you missed will come back in your lessons.</p><Btn onClick={() => go('road')}>{t('continue')}</Btn><Btn kind="text" onClick={() => { setRound(round + 1); setI(0); setRight(0) }}>Try a new one</Btn></Page>
  return <main class="session"><header class="sbar"><button type="button" class="round small" aria-label={t('close')} onClick={() => go('road')}><Icon n="close" size={20} /></button><Bar value={i / list.length} label={t('session_progress')} /></header>
    <div class="stage" key={`${round}-${i}`}><ExerciseView c={c} ex={ex} onDone={d => { setProgress(p => ({ ...record(p, c, { ex, ok: d.ok, mistake: d.mistake, seconds: 10 }), recent: p.recent })); if (d.ok) setRight(right + 1); setI(i + 1) }} /></div></main>
}

const OUTSIDE: [number, string, string, string][] = [
  [1, 'Dreaming Spanish', 'https://www.youtube.com/@DreamingSpanish', 'Start with the Superbeginner videos. Drawings and gestures make them clear from zero.'],
  [2, 'Dreaming Spanish', 'https://www.youtube.com/@DreamingSpanish', 'Move up to the Beginner videos, then Intermediate.'],
  [2, 'Easy Spanish', 'https://www.youtube.com/@EasySpanish', 'Real people in the street, with Spanish and English subtitles.'],
  [3, 'Easy Spanish', 'https://www.youtube.com/@EasySpanish', 'Street interviews. Cover the English subtitles.'],
  [3, 'Español con Juan', 'https://www.youtube.com/@EspanolconJuan', 'Stories and talks entirely in clear Spanish.'],
  [4, 'BBC News Mundo', 'https://www.youtube.com/@bbcmundo', 'World news and explainers made for Spanish speakers.'],
  [4, 'Radio Ambulante', 'https://radioambulante.org', 'True stories from all over Latin America, with transcripts.'],
]
/** Real Spanish outside the app, counted towards your hours. */
export function Watch({ c, go }: { c: Course; go: Go }) {
  const p = log(c), stage = stageNow(c, p), step = p.road.plan?.steps.find(x => x.kind === 'watch' && !x.done), [done, setDone] = useState(0)
  const mins = [...new Set([10, 15, 20, 30, 45, 60, ...(step ? [step.min] : [])])].sort((a, b) => a - b)
  return <div class="page"><Back to="today">{t('today')}</Back><h1>Real Spanish</h1><p>Pick one you would enjoy. Aim to follow most of it: if you are lost, choose something easier. Don't stop to look up words.</p>
    <ul class="list">{OUTSIDE.filter(x => x[0] === stage).map(x => <li key={x[1]}><span class="grow"><a href={x[2]} target="_blank" rel="noopener noreferrer"><strong>{x[1]}</strong></a><span class="muted">{x[3]}</span></span></li>)}</ul>
    <p class="muted small">These open outside Talkoon. They are free to use, belong to other people, and may show ads.</p>
    <section class="card"><h2>How long did you listen?</h2>{done ? <><p role="status"><strong>{done} minutes added to your road.</strong></p></> : <div class="chips">{mins.map(m => <button key={m} type="button" class="chip" onClick={() => { setDone(m); setProgress(q => tick(addTime(q, m * 60), 'watch')) }}>{m} min</button>)}</div>}</section>
    {done > 0 && <NextStep c={c} go={go} />}
  </div>
}

/** A ready-made message that turns any AI chat app into a patient partner at your level. */
export function partnerPrompt(stage: number, topic: string): string {
  const how = ['very short, simple sentences in the present tense, and give the English after anything I may not know', 'short sentences, using the present, the past and "ir a" for the future', 'normal everyday Spanish at a calm pace', 'natural, fast Spanish with everyday expressions, as with a friend'][stage - 1]
  return `You are my friendly Spanish conversation partner. My level is about ${STAGES[stage - 1].level}. Use ${how}. Use neutral Latin American Spanish.

Talk with me about: ${topic}.

Rules:
1. Ask one question at a time and wait for my answer. I should talk more than you.
2. If I get stuck, give me the first few words, not the whole answer.
3. When I make a mistake, first answer what I meant, then show the corrected sentence in one short line.
4. If I use English, tell me how to say it in Spanish and ask me to repeat it.
5. After about ten turns, stop and list my three most important mistakes with the correct versions, and three useful phrases to learn.
6. Never ask for my full name, address, school or other private details.

Start now with a greeting and your first question.`
}
export function Partner({ c, go }: { c: Course; go: Go }) {
  const p = log(c), now = stageNow(c, p), us = unitsIn(c, now), [id, setId] = useState((us.find(u => unitProgress(p, u) < 1) ?? us[0]).id), [ok, setOk] = useState(''), text = partnerPrompt(now, `${c.b.units[id].t.toLowerCase()} (${c.b.units[id].g.toLowerCase()})`)
  const copy = async () => { try { await navigator.clipboard.writeText(text); setOk('Copied. Now paste it into your AI app.') } catch { setOk('Copying is blocked here. Press and hold the text to copy it yourself.') } }
  return <div class="page"><Back to="today">{t('today')}</Back><h1>Talk with an AI partner</h1>
    <ol class="plain"><li>Pick a topic below and tap Copy.</li><li>Open an AI chat app you already use. The free version of most is enough.</li><li>Paste the text and send it. Then tap its microphone or voice button and talk.</li><li>Talk for ten minutes, then come back and tap the time.</li></ol>
    <label class="pick">Topic<select value={id} onChange={e => { setId(e.currentTarget.value); setOk('') }}>{us.map(u => <option key={u.id} value={u.id}>{c.b.units[u.id].t}</option>)}</select></label>
    <textarea class="field promptbox" readOnly rows={9} aria-label="Text to copy" value={text} /><Btn onClick={copy}>Copy</Btn><p role="status">{ok}</p>
    <section class="card"><h2>Stay safe</h2><p>What you say there goes to that company, not to Talkoon. Don't share your full name, address, school or photos. Most of these apps require you to be at least 13 with a parent's permission, and some 18. AI partners can also be wrong, so trust your lessons over them.</p></section>
    <section class="card"><h2>I talked for…</h2><div class="chips">{[5, 10, 15, 20].map(m => <button key={m} type="button" class="chip" onClick={() => { setProgress(q => addTime(q, m * 60)); go('today') }}>{m} min</button>)}</div></section>
  </div>
}
