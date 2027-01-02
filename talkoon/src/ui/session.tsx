import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { chime, warm } from '../audio'
import { coach, testType, wordCount } from '../engine/coach'
import { assumeKnown } from '../engine/memory'
import { dayKey, record, rhythm } from '../engine/profile'
import { tick } from '../engine/road'
import { num, t } from '../i18n'
import { get, setProgress, setSettings } from '../store'
import type { Course, Exercise } from '../types'
import { Bar, Btn, Icon, Rac, Sheet } from './bits'
import { ExerciseView, type Done } from './exercise'
import { NextStep } from './road'
import { TipCard } from './today'
import { Row } from './explore'

/** Rewrites what's left when the learner says they can't speak or listen right now. */
export function without(list: Exercise[], skill: 'speak' | 'listen'): Exercise[] {
  return list.map(e => skill === 'speak' ? (e.type === 'speak' ? { ...e, type: /\.[wx]\d/.test(e.id) ? 'type' as const : 'build' as const } : e)
    : e.type === 'hearMeaning' ? { ...e, type: 'meaning' as const } : e.type === 'hearBuild' ? { ...e, type: 'build' as const } : e.type === 'hearType' ? { ...e, type: 'type' as const } : e)
}

export function SessionView({ c, list, onExit, onTip, go }: { c: Course; list: Exercise[]; onExit: () => void; go: (h: string) => void; onTip: (t: ReturnType<typeof coach>[number]) => void }) {
  const [queue, setQueue] = useState(list), [i, setI] = useState(0), [menu, setMenu] = useState(false), [leave, setLeave] = useState(false)
  const began = useRef(performance.now()), stats = useRef({ secs: 0, right: 0, n: 0, fresh: 0, polished: new Set<string>(), said: new Set<string>(), misses: {} as Record<string, number> })
  const before = useMemo(() => wordCount(get().courses[c.target]!), [])
  useEffect(() => { warm(c.target, list.map(e => e.id)) }, [])
  useEffect(() => { began.current = performance.now(); scrollTo(0, 0) }, [i])
  const ex = queue[i]
  if (!ex) return <Summary c={c} s={stats.current} before={before} onExit={onExit} onTip={onTip} go={go} />

  const done = (d: Done) => {
    const seconds = (performance.now() - began.current) / 1000, s = stats.current
    s.secs += Math.min(90, seconds)
    if (d.skip) { setI(i + 1); return }
    let rest = queue
    // Saying you know it isn't enough: the next question asks you to prove it.
    if (d.known) rest = [...queue.slice(0, i + 1), { type: testType(c, ex.id), id: ex.id, why: 'test' as const }, ...queue.slice(i + 1)]
    else if (ex.why === 'test' && !d.ok) { s.fresh++; setProgress(p => record(p, c, { ex: { ...ex, type: 'intro' }, ok: true, seconds })) }
    else if (ex.why === 'test') {
      setProgress(p => ({ ...p, mem: { ...p.mem, [ex.id]: assumeKnown(new Date(), Math.random()) } }))
      rest = queue.filter((e, k) => k <= i || e.id !== ex.id)
    } else {
      setProgress(p => record(p, c, { ex, ok: d.ok, mistake: d.mistake, hinted: d.hinted, seconds }))
      const scored = !['intro', 'note', 'match'].includes(ex.type) && !(ex.type === 'char' && !ex.opts)
      if (ex.type === 'intro') s.fresh++
      if (scored && ex.why !== 'again') { s.n++; if (d.ok) { s.right++; if (ex.why === 'review') s.polished.add(ex.id); if (['build', 'type', 'speak'].includes(ex.type)) s.said.add(ex.id) } }
      if (scored && !d.ok) {
        const m = (s.misses[ex.id] ?? 0) + 1; s.misses[ex.id] = m
        // Comes back a few questions later, so you get it right before you leave.
        if (m < 3) rest = [...queue.slice(0, i + 4), { ...ex, why: 'again' as const }, ...queue.slice(i + 4)]
        const recent = get().courses[c.target]!.recent.slice(-4)
        // A rough patch: save the remaining new words for another day.
        if (recent.length === 4 && !recent.some(Boolean)) { const skip = new Set(rest.slice(i + 1).filter(e => e.type === 'intro').map(e => e.id)); rest = rest.filter((e, k) => k <= i || !skip.has(e.id)).map(e => e.type === 'match' ? { ...e, ids: e.ids!.filter(x => !skip.has(x)) } : e) }
      }
    }
    setQueue(rest); setI(i + 1)
  }
  const pause = (k: 'speak' | 'listen') => {
    setSettings(k === 'speak' ? { noSpeakUntil: Date.now() + 3600e3 } : { noListenUntil: Date.now() + 3600e3 })
    setQueue([...queue.slice(0, i), ...without(queue.slice(i), k)]); setMenu(false)
  }
  return <main class="session">
    <header class="sbar"><button type="button" class="round small" aria-label={t('close')} onClick={() => (i > 2 ? setLeave(true) : onExit())}><Icon n="close" size={20} /></button>
      <Bar value={i / queue.length} label={t('session_progress')} />
      <button type="button" class="btn text" onClick={() => setMenu(true)}>{t('cant_now')}</button></header>
    <div class="stage" key={`${i}-${ex.type}`}><ExerciseView c={c} ex={ex} onDone={done} /></div>
    {menu && <Sheet title={t('cant_now')} onClose={() => setMenu(false)}><p>{t('cant_text')}</p><div class="stack"><Btn kind="soft" onClick={() => pause('speak')}>{t('cant_speak')}</Btn><Btn kind="soft" onClick={() => pause('listen')}>{t('cant_listen')}</Btn></div></Sheet>}
    {leave && <Sheet title={t('leave_title')} onClose={() => setLeave(false)}><p>{t('leave_text')}</p><div class="stack"><Btn onClick={() => setLeave(false)}>{t('keep_going')}</Btn><Btn kind="soft" onClick={onExit}>{t('leave')}</Btn></div></Sheet>}
  </main>
}

function Summary({ c, s, before, onExit, onTip, go }: { go: (h: string) => void; c: Course; s: { secs: number; right: number; n: number; fresh: number; polished: Set<string>; said: Set<string> }; before: number; onExit: () => void; onTip: (t: ReturnType<typeof coach>[number]) => void }) {
  const st = get(), p = st.courses[c.target]!, r = rhythm(p, st.settings.daysPerWeek)
  const [felt, setFelt] = useState(0)
  const tip = useMemo(() => coach(c, p, st.settings)[0], [])
  const h = useRef<HTMLHeadingElement>(null)
  useEffect(() => { h.current?.focus(); if (st.settings.sounds) chime('done'); if (c.road) setProgress(q => tick(q, 'lesson')) }, [])
  const feel = (d: number) => { setFelt(d || 9); setProgress(q => ({ ...q, likes: { ...q.likes, pace: Math.max(-2, Math.min(2, (q.likes.pace ?? 0) + d)) } })) }
  const acc = s.n ? Math.round((s.right / s.n) * 100) : 100
  const can = [...s.said].sort((a, b) => c.t.items[b].v[0].length - c.t.items[a].v[0].length).slice(0, 3)
  const hitGoal = r.thisWeek === st.settings.daysPerWeek && Object.keys(p.days).at(-1) === dayKey()
  return <main class="summary"><Rac mood="yay" size={120} /><h1 ref={h} tabIndex={-1}>{t(hitGoal ? 'week_done' : acc >= 85 ? 'sum_great' : acc >= 60 ? 'sum_good' : 'sum_tough')}</h1>
    <dl class="stats"><div><dt>{t('st_new')}</dt><dd>{num(Math.max(0, wordCount(p) - before))}</dd></div><div><dt>{t('st_polished')}</dt><dd>{num(s.polished.size)}</dd></div><div><dt>{t('st_right')}</dt><dd>{num(acc)}%</dd></div><div><dt>{t('minutes')}</dt><dd>{num(Math.max(1, Math.round(s.secs / 60)))}</dd></div></dl>
    {can.length > 0 && <section class="card can"><h2>{t('say_now')}</h2><ul class="list">{can.map(id => <Row key={id} c={c} id={id} />)}</ul></section>}
    <Week />
    <section class="card feel"><p>{t('felt_q')}</p>{felt ? <p role="status"><b>{t('felt_thanks')}</b></p> : <div class="row"><Btn kind="soft" onClick={() => feel(1)}>{t('felt_easy')}</Btn><Btn kind="soft" onClick={() => feel(0)}>{t('felt_right')}</Btn><Btn kind="soft" onClick={() => feel(-1)}>{t('felt_hard')}</Btn></div>}</section>
    {!c.road && tip && <section><h2>{t('next_up')}</h2><TipCard c={c} tip={tip} onGo={() => onTip(tip)} /></section>}
    {c.road ? <NextStep c={c} go={go} /> : <Btn onClick={onExit}>{t('done')}</Btn>}</main>
}
export function Week() {
  const st = get(), p = st.courses[st.settings.active!]!, r = rhythm(p, st.settings.daysPerWeek), today = (new Date().getDay() + 6) % 7
  const name = (i: number) => new Date(2024, 0, 1 + i).toLocaleDateString(st.settings.base, { weekday: 'narrow' })
  return <div class="week"><ol aria-label={t('week_label', { a: r.thisWeek, b: st.settings.daysPerWeek })}>{r.days.map((d, i) => <li key={i} class={`${d ? 'on' : ''} ${i === today ? 'today' : ''}`}><span aria-hidden="true">{name(i)}</span><i>{d && <Icon n="check" size={16} />}</i></li>)}</ol>
    <p class="muted">{t('week_text', { a: num(r.thisWeek), b: num(st.settings.daysPerWeek) })}{r.weeks > 1 ? ` · ${t('weeks_run', { n: num(r.weeks) })}` : ''}</p></div>
}
