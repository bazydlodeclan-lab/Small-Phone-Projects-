import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { playBlob, say, stop } from '../audio'
import { shuffle } from '../engine/coach'
import { STAGES, TENSES, WHO, addTime, didIt, logVerb, markVerb, reply, tick, verbRound } from '../engine/road'
import { isEnglish, slips, type Slip } from '../engine/slips'
import { clean } from '../engine/text'
import { t } from '../i18n'
import { canListen, listen, record, type Listening } from '../speech'
import { get, setProgress } from '../store'
import type { Course, Unit } from '../types'
import { Bar, Base, Btn, Icon, Rac, Target } from './bits'
import { Back, NextStep } from './road'

type P = { c: Course; u: Unit; go: (h: string) => void }
/** Seconds since this screen opened, up to a sensible limit. */
function useClock(max: number) { const a = useRef(performance.now()); return () => Math.min(max, Math.round((performance.now() - a.current) / 1000)) }
const slow = () => get().settings.slow
/** One line of Spanish you can hear, tap and translate. `hidden` keeps the words back until you ask. */
function Line({ c, id, hidden }: { c: Course; id: string; hidden?: boolean }) {
  const [en, setEn] = useState(false), [show, setShow] = useState(!hidden)
  return <><div class="btop"><button type="button" class="round small" aria-label={t('play')} onClick={() => say(c.target, id, slow())}><Icon n="play" size={18} /></button>{show ? <Target c={c} id={id} size="small" /> : <button type="button" class="btn text tiny" onClick={() => setShow(true)}>Show the words</button>}</div>
    {show && (en ? <p class="muted"><Base c={c} id={id} /></p> : <button type="button" class="btn text tiny" onClick={() => setEn(true)}>{t('translate')}</button>)}</>
}

type Said = { rac: string } | { me: string; slips: Slip[]; model: string }
/** A conversation with Rac. You answer in your own words; he reacts, and you see how to say it better. */
export function Chat({ c, u, go }: P) {
  const r = c.road!.units[u.id], turns = r.chat.turns, [again] = useState(() => (get().courses[c.target]!.road.chat[u.id] ?? 0) > 0)
  const [n, setN] = useState(-1), [log, setLog] = useState<Said[]>([]), [text, setText] = useState(''), [hint, setHint] = useState(0), [msg, setMsg] = useState(''), [mic, setMic] = useState<boolean | null>(null), [on, setOn] = useState(false), nudged = useRef(-1)
  const live = useRef<Listening | null>(null), gone = useRef(false), clock = useClock(900), box = useRef<HTMLInputElement>(null)
  useEffect(() => { canListen().then(setMic); return () => { gone.current = true; live.current?.stop(); stop() } }, [])
  useEffect(() => { document.querySelector('.chat .bubble:last-of-type')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [log])
  const turn = turns[n], over = n >= turns.length
  const begin = () => { setN(0); setLog([{ rac: turns[0].id }]); say(c.target, turns[0].id, slow()) }
  const send = () => {
    const mine = text.trim()
    if (!clean(mine)) { setMsg('Say or write something first. Short is fine.'); return }
    if (nudged.current !== n) {
      const push = isEnglish(mine) ? 'That looks like English. Try it in Spanish, even with mistakes. Help me gives you a start.' : r.stage > 1 && clean(mine).split(' ').length < 3 ? 'Good. Now say it in a full sentence.' : ''
      if (push) { nudged.current = n; setMsg(push); box.current?.focus(); return }
    }
    const back = reply(c, turn, mine, Math.random), next = turns[n + 1]?.id ?? r.chat.end
    setLog([...log, { me: mine, slips: slips(mine), model: turn.m }, { rac: back }, { rac: next }]); setText(''); setHint(0); setMsg(''); setN(n + 1)
    say(c.target, back, slow()).then(async () => { await new Promise(z => setTimeout(z, 350)); if (!gone.current) say(c.target, next, slow()) })
    if (n + 1 >= turns.length) setProgress(p => didIt(addTime(p, clock()), 'chat', u.id)); else box.current?.focus()
  }
  const hear = async () => {
    if (on) { live.current?.stop(); return }
    stop(); setMsg(''); live.current = listen(c.target); setOn(true)
    const h = await live.current.result
    if (gone.current) return
    setOn(false)
    if (h.ok) { setText(h.texts[0]); setMsg('Check it, then tap Send.') } else if (h.why === 'nothing') setMsg(t('heard_nothing')); else { setMic(false); setMsg(h.why === 'denied' ? t('mic_denied') : 'Speech typing does not work here. Say it out loud, then write it.') }
  }
  const model = turn && c.t.items[turn.m].v[0], fixes = log.flatMap(x => ('me' in x ? x.slips : []))
  return <div class="page story"><Back to="today">My plan</Back><h1>{r.chat.t}</h1><p>{r.chat.s}</p>
    {n < 0 && <div class="card center"><Rac size={96} /><p>Rac asks, you answer however you like. There is no wrong topic. Say it out loud{mic ? ' with the microphone' : ''}, or write it.{again && ' You did this one before, so this time the words stay hidden until you ask.'}</p><Btn onClick={begin}>{t('start')}</Btn></div>}
    <div class="chat" aria-live="polite">{log.map((x, i) => 'rac' in x ? <div key={i} class="bubble A"><Line c={c} id={x.rac} hidden={again} /></div>
      : <div key={i} class="bubble B"><p class="target small" lang={c.target}>{x.me}</p>{x.slips.map((s, k) => <p key={k} class="slip"><s lang={c.target}>{s.bad}</s> → <b lang={c.target}>{s.good}</b><br /><span class="muted">{s.why}</span></p>)}<details><summary>Another way to say it</summary><Line c={c} id={x.model} /></details></div>)}</div>
    {turn && <form class="reply card" onSubmit={e => { e.preventDefault(); send() }}>
      <label for="say">{t('your_answer')}</label><div class="row"><input id="say" ref={box} class="field" lang={c.target} autocomplete="off" autocapitalize="off" value={text} onInput={e => setText(e.currentTarget.value)} />
        {mic && <button type="button" class={`round micsmall ${on ? 'on' : ''}`} aria-label={t(on ? 'mic_stop' : 'mic_start')} onClick={hear}><Icon n={on ? 'stop' : 'mic'} /></button>}</div>
      <div class="keys">{[...'áéíóúñ¿¡'].map(k => <button key={k} type="button" onClick={() => { setText(text + k); box.current?.focus() }}>{k}</button>)}</div>
      <p role="status" class="muted">{on ? t('listening') : msg}</p>
      {hint === 1 && <p>Start like this: <b lang={c.target}>{model!.split(' ').slice(0, Math.max(1, Math.min(3, Math.floor(model!.split(' ').length / 2)))).join(' ')} …</b></p>}
      {hint === 2 && <div class="card"><p class="muted">One possible answer. Say it, or change it to fit you:</p><Line c={c} id={turn.m} /></div>}
      <div class="foot">{hint < 2 && <Btn kind="text" onClick={() => setHint(hint + 1)}>{hint ? 'Show me an answer' : 'Help me'}</Btn>}<Btn type="submit">Send</Btn></div></form>}
    {over && <><section class="card center"><Rac mood="yay" size={80} /><p><b>You held a whole conversation.</b></p>{fixes.length ? <><p>Take these with you:</p><ul class="plain">{fixes.map((s, i) => <li key={i}><s lang={c.target}>{s.bad}</s> → <b lang={c.target}>{s.good}</b></li>)}</ul></> : <p class="muted">No common mistakes spotted. Compare your answers with the other ways to say them above, because Rac can't catch everything.</p>}</section><NextStep c={c} go={go} /></>}
  </div>
}

/** A story for your ears first. The text appears only after you answered two questions. */
export function Tale({ c, u, go }: P) {
  const r = c.road!.units[u.id], [step, setStep] = useState<'start' | 'hear' | 'ask' | 'read'>('start'), [at, setAt] = useState(-1), [q, setQ] = useState(0), [pick, setPick] = useState(''), [right, setRight] = useState(0), [all, setAll] = useState(false)
  const run = useRef(0), clock = useClock(900), opts = useMemo(() => r.qs.map(x => shuffle([x.a, ...x.w], Math.random)), [])
  useEffect(() => () => { run.current++; stop() }, [])
  const play = async (s = false) => { const me = ++run.current; for (let i = 0; i < r.story.length; i++) { if (me !== run.current) return; setAt(i); await say(c.target, r.story[i], s || slow()); await new Promise(z => setTimeout(z, 250)) } if (me === run.current) { setAt(-1); if (step === 'start' || step === 'hear') setStep('hear') } }
  const halt = () => { run.current++; stop(); setAt(-1) }
  const answer = (o: string) => { if (pick) return; setPick(o); if (o === r.qs[q].a) setRight(right + 1) }
  const on = () => { setPick(''); if (q + 1 < r.qs.length) setQ(q + 1); else { setStep('read'); setProgress(p => didIt(addTime(p, clock()), 'tale', u.id)) } }
  return <div class="page story"><Back to="today">My plan</Back><h1 lang={c.target}>{r.title[0]}</h1><p class="muted">{r.title[1]}</p>
    {step !== 'read' && <section class="card center"><Rac mood={at >= 0 ? 'happy' : 'think'} size={96} /><p>{step === 'start' ? 'Listen first, without the words. You only need the main idea.' : step === 'hear' ? 'How was it? Listen as often as you like.' : ''}</p>
      {at >= 0 && <Bar value={(at + 1) / r.story.length} label="Story" />}
      {at >= 0 ? <Btn kind="soft" onClick={halt}>Stop</Btn> : <div class="row wrap mid"><Btn kind={step === 'start' ? 'main' : 'soft'} onClick={() => play()}>{step === 'start' ? 'Listen' : 'Listen again'}</Btn><Btn kind="soft" onClick={() => play(true)}>Slower</Btn></div>}
      {step !== 'ask' && <Btn kind={step === 'hear' ? 'main' : 'text'} onClick={() => { halt(); setStep('ask') }}>I'm ready for the questions</Btn>}</section>}
    {step === 'ask' && <section class="card"><h2>{r.qs[q].q}</h2><div class="opts">{opts[q].map(o => <button key={o} type="button" class={`opt ${pick ? (o === r.qs[q].a ? 'good' : o === pick ? 'bad' : 'dim') : ''}`} disabled={!!pick} onClick={() => answer(o)}>{o}</button>)}</div><div aria-live="polite">{pick && <p>{pick === r.qs[q].a ? '✅ Right.' : `❌ It was: ${r.qs[q].a}.`}</p>}</div>{pick && <Btn onClick={on}>{t('continue')}</Btn>}</section>}
    {step === 'read' && <><p><b>{right} of {r.qs.length} right.</b> Now listen again and read along. Tap a word to see what it means.</p><div class="row wrap">{at >= 0 ? <Btn kind="soft" onClick={halt}>Stop</Btn> : <Btn kind="soft" onClick={() => play()}>Listen and read</Btn>}<Btn kind="text" aria-pressed={all} onClick={() => setAll(!all)}>{all ? 'Hide the English' : 'Show the English'}</Btn></div>
      <div class="tale">{r.story.map((id, i) => <p key={id} class={i === at ? 'now' : ''}><Target c={c} id={id} size="small" />{all && <span class="muted"><Base c={c} id={id} /></span>}</p>)}</div><NextStep c={c} go={go} /></>}
  </div>
}

/** The same talk three times, with less time each round. */
export function Tell({ c, u, go }: P) {
  const r = c.road!.units[u.id], rounds = STAGES[r.stage - 1].rounds, [n, setN] = useState(0), [left, setLeft] = useState(-1), [mine, setMine] = useState<Blob[]>([]), [note, setNote] = useState('')
  const tape = useRef<Awaited<ReturnType<typeof record>>>(null), clock = useClock(1200), gone = useRef(false), help = [...u.sents, ...u.lines.map(l => l[0])].slice(0, 5)
  useEffect(() => () => { gone.current = true; tape.current?.stop(); stop() }, [])
  useEffect(() => { if (left < 0) return; if (left === 0) { finish(); return } const h = setTimeout(() => setLeft(left - 1), 1000); return () => clearTimeout(h) }, [left])
  const start = async () => { stop(); tape.current = await record(); if (gone.current) { tape.current?.stop(); return } setNote(tape.current ? '' : 'The microphone is off, so you can\'t listen back. Speaking out loud still works.'); setLeft(rounds[n]) }
  const finish = async () => { setLeft(-1); const b = tape.current; tape.current = null; if (b) { const x = await b.stop(); if (gone.current) return; setMine(m => [...m, x]) } setN(n + 1); if (n + 1 === rounds.length) setProgress(p => didIt(addTime(p, clock()), 'tell', u.id)) }
  const time = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  return <div class="page story"><Back to="today">My plan</Back><h1>Talk three times</h1><section class="card"><p class="target mid">{r.say}</p></section>
    {n < rounds.length ? <section class="card center"><p><b>Round {n + 1} of 3</b></p>{left >= 0 ? <><p class="timer" role="timer">{time(left)}</p><p class="muted">Keep talking. Pauses and mistakes are fine.</p><Btn kind="soft" onClick={finish}>I'm finished</Btn></>
      : <><p class="timer">{time(rounds[n])}</p><p>{n === 0 ? 'Say as much as you can in Spanish. No notes, no stopping.' : 'Say the same things again, a bit faster. Fix anything that bothered you.'}</p><Btn onClick={start}>Start talking</Btn></>}<p role="status" class="muted">{note}</p></section>
      : <section class="card center"><Rac mood="yay" size={80} /><p><b>Three rounds done.</b> The last one usually flows best.</p>{mine.length > 1 && <div class="row wrap mid"><Btn kind="soft" onClick={() => playBlob(mine[0])}>Hear the first</Btn><Btn kind="soft" onClick={() => playBlob(mine.at(-1)!)}>Hear the last</Btn></div>}<p class="muted small">Your recordings stay on this device and disappear when you leave this page.</p></section>}
    {left < 0 && n < rounds.length && (u.sents.length > 0) && <details class="card"><summary>I need ideas</summary><p class="muted">Use any of these. Hide them before you start.</p>{help.map(id => <div key={id} class="bubble A"><Line c={c} id={id} /></div>)}</details>}
    {n >= rounds.length && <NextStep c={c} go={go} />}
  </div>
}

/** Ten quick verb forms in tiny sentences. */
export function Verbs({ c, go }: Omit<P, 'u'>) {
  const [round, setRound] = useState(0), list = useMemo(() => verbRound(c, get().courses[c.target]!, Math.random), [round]), [i, setI] = useState(0), [text, setText] = useState(''), [mark, setMark] = useState<'yes' | 'accent' | 'no' | null>(null), [right, setRight] = useState(0)
  const clock = useClock(600), box = useRef<HTMLInputElement>(null), nextBtn = useRef<HTMLButtonElement>(null), a = list[i]
  useEffect(() => { box.current?.focus({ preventScroll: true }) }, [i, round])
  useEffect(() => { if (mark) nextBtn.current?.focus({ preventScroll: true }) }, [mark])
  const check = (v = text) => { const m = markVerb(a, v); setMark(m); if (m !== 'no') setRight(right + 1); setProgress(p => logVerb(p, a.tense, m !== 'no')) }
  const next = () => { setMark(null); setText(''); setI(i + 1); if (i + 1 === list.length) setProgress(p => tick(addTime(p, clock()), 'verbs')) }
  if (!a) return <div class="page story"><Back to="today">My plan</Back><section class="card center"><Rac mood="yay" size={96} /><h1>{right} of {list.length}</h1><p>Forms you miss come back more often.</p><Btn kind="soft" onClick={() => { setRound(round + 1); setI(0); setRight(0) }}>One more round</Btn></section><NextStep c={c} go={go} /></div>
  const x = TENSES.find(z => z.k === a.tense)!
  return <div class="page story"><Back to="today">My plan</Back><h1>Verb speed round</h1><Bar value={i / list.length} label={t('session_progress')} />
    <form class="card verb" onSubmit={e => { e.preventDefault(); if (!mark) check() }}><p class="muted">{x.t} · {x.tip}</p><p class="target mid" lang={c.target}>{x.cue} {WHO[a.who]} <span class="gap full">{mark ? a.answer : '…'}</span></p><p><b lang={c.target}>{a.verb.v}</b> = {a.verb.en}</p>
      <input ref={box} class="field" lang={c.target} aria-label="The right form" autocomplete="off" autocapitalize="off" value={text} disabled={!!mark} onInput={e => setText(e.currentTarget.value)} />
      {!mark && <><div class="keys">{[...'áéíóúñ'].map(k => <button key={k} type="button" onClick={() => { setText(text + k); box.current?.focus() }}>{k}</button>)}</div><div class="foot"><Btn kind="text" onClick={() => check('')}>{t('dont_know')}</Btn><Btn type="submit" disabled={!text.trim()}>{t('check')}</Btn></div></>}
      {mark && <div class={`verdict ${mark === 'no' ? 'no' : 'ok'}`} role="status"><strong>{mark === 'yes' ? '¡Eso es!' : mark === 'accent' ? `Right. Mind the accent: ${a.answer}` : `It's ${a.answer}`}</strong>{mark === 'no' && <p lang={c.target}>{a.verb[a.tense].map((f, k) => <span key={k}>{k ? ' · ' : ''}{WHO[k]} <b>{f}</b></span>)}</p>}<button ref={nextBtn} type="button" class="btn main" onClick={next}>{t('continue')}</button></div>}</form>
  </div>
}
