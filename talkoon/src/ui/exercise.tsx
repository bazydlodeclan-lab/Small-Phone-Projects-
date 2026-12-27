import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { errText, tutor } from '../api'
import { chime, playBlob, say, stop } from '../audio'
import { shuffle } from '../engine/coach'
import { fair } from '../engine/placement'
import { NON_LATIN, grade, gradeSpeech, joinTiles, tiles, type Grade } from '../engine/text'
import { t } from '../i18n'
import { isRtl } from '../langs'
import { API } from '../plans'
import { canListen, listen, record, type Listening } from '../speech'
import { get } from '../store'
import type { Course, Exercise, Mistake } from '../types'
import { Base, Btn, Icon, Say, Target } from './bits'

export interface Done { ok: boolean; mistake?: Mistake; hinted?: boolean; known?: boolean; skip?: boolean }
interface P { c: Course; ex: Exercise; onDone: (d: Done) => void }

let listenable: boolean | null = null
canListen().then(v => { listenable = v })
const voice = (id: string) => (Math.random() < 0.5 ? id : `${id}#2`)
const inField = (e: KeyboardEvent) => ['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName)
function useKeys(f: (k: string) => boolean | void) {
  const r = useRef(f); r.current = f
  useEffect(() => { const h = (e: KeyboardEvent) => { if (!inField(e) && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && r.current(e.key)) e.preventDefault() }; addEventListener('keydown', h); return () => removeEventListener('keydown', h) }, [])
}

/** The strip under every answer: what was right, why, and a way to disagree. */
function Verdict({ c, ok, mistake, answer, right, clip, onNext, canOverride, given }: { c: Course; ok: boolean; mistake?: Mistake; answer: string; right?: string; clip?: string; onNext: (override: boolean) => void; canOverride?: boolean; given?: string }) {
  const b = useRef<HTMLButtonElement>(null)
  useEffect(() => { b.current?.focus({ preventScroll: true }); if (get().settings.sounds) chime(ok ? 'yes' : 'no') }, [])
  return <div class={`verdict ${ok ? 'ok' : 'no'}`} role="status">
    <div class="vtext">
      <strong>{ok ? (mistake ? t('almost') : t('right')) : t('not_yet')}</strong>
      {mistake && <span>{t(`mk_${mistake}`)}</span>}
      {(!ok || mistake) && <span class="answer"><span lang={c.target} dir="auto">{answer}</span>{right && <span class="muted" lang={c.base} dir="auto">{right}</span>}</span>}
    </div>
    <div class="vbtns">
      {clip && <Say c={c} clip={clip} />}
      {API && !ok && given && <Why c={c} given={given} answer={answer} />}
      {!ok && canOverride && <Btn kind="text" onClick={() => onNext(true)}>{t('override')}</Btn>}
      <button ref={b} type="button" class="btn main" onClick={() => onNext(false)}>{t('continue')}</button>
    </div>
  </div>
}

/** Paid extra: the tutor explains one mistake. */
function Why({ c, given, answer }: { c: Course; given: string; answer: string }) {
  const [out, setOut] = useState(''), [busy, setBusy] = useState(false)
  const ask = async () => { setBusy(true); try { setOut((await tutor({ mode: 'explain', base: c.base, target: c.target, words: [], messages: [{ role: 'user', content: JSON.stringify({ given, answer }) }] })).text) } catch (e) { setOut(errText(e)) } setBusy(false) }
  return out ? <p class="whytext" role="status" dir="auto">{out}</p> : <Btn kind="text" disabled={busy} onClick={ask}>{t('ask_why')}</Btn>
}

export function ExerciseView(p: P) {
  useEffect(() => () => stop(), [])
  switch (p.ex.type) {
    case 'intro': return <Intro {...p} />
    case 'note': return <Note {...p} />
    case 'drill': return <Drill {...p} />
    case 'char': return p.ex.opts ? <CharQuiz {...p} /> : <CharTeach {...p} />
    case 'match': return <Match {...p} />
    case 'speak': return <Speak {...p} />
    case 'type': case 'hearType': return <Type {...p} />
    case 'build': case 'hearBuild': return <Build {...p} />
    default: return <Choose {...p} />
  }
}

function Intro({ c, ex, onDone }: P) {
  const u = c.unitOf[ex.id]
  const sent = useMemo(() => u.sents.find(s => c.t.items[s].k?.some(k => k[1] === ex.id)), [ex.id])
  useEffect(() => { say(c.target, ex.id, get().settings.slow) }, [])
  const b = useRef<HTMLButtonElement>(null)
  useEffect(() => b.current?.focus({ preventScroll: true }), [])
  return <><div class="ex"><p class="prompt">{t('new_one')}</p>
    <div class="card intro">{c.emoji[ex.id] && <div class="emoji" aria-hidden="true">{c.emoji[ex.id]}</div>}
      <Target c={c} id={ex.id} size={c.emoji[ex.id] ? 'big' : 'mid'} roman />
      <p class="meaning"><Base c={c} id={ex.id} /></p>
      <div class="row"><Say c={c} clip={ex.id} /><Say c={c} clip={`${ex.id}#2`} slow={false} /></div>
      {sent && <div class="example"><Target c={c} id={sent} size="small" /><Say c={c} clip={sent} slow={false} /><p class="muted"><Base c={c} id={sent} /></p></div>}
    </div></div>
    <div class="foot"><Btn kind="text" onClick={() => onDone({ ok: true, known: true })}>{t('know_already')}</Btn><button ref={b} type="button" class="btn main" onClick={() => onDone({ ok: true })}>{t('got_it')}</button></div></>
}

function Options({ c, opts, right, picked, onPick, render, lang }: { c: Course; opts: string[]; right: string; picked: string | null; onPick: (o: string) => void; render: (o: string) => preact.ComponentChildren; lang: string }) {
  useKeys(k => { const i = +k - 1; if (picked === null && opts[i]) { onPick(opts[i]); return true } })
  return <div class="opts" role="group" aria-label={t('choices')} lang={lang} dir={isRtl(lang as never) ? 'rtl' : 'ltr'} data-target={c.target}>
    {opts.map((o, i) => <button key={o} type="button" disabled={picked !== null} data-right={o === right ? '' : undefined}
      class={`opt ${picked !== null ? (o === right ? 'good' : o === picked ? 'bad' : 'dim') : ''}`} onClick={() => onPick(o)}>
      <kbd aria-hidden="true">{i + 1}</kbd><span>{render(o)}</span>{picked !== null && o === right && <Icon n="check" size={20} />}{picked === o && o !== right && <Icon n="close" size={20} />}</button>)}
  </div>
}

function Choose({ c, ex, onDone }: P) {
  const [pick, setPick] = useState<string | null>(null)
  const clip = useMemo(() => voice(ex.id), [])
  const hear = ex.type === 'hearMeaning', toBase = ex.type !== 'word'
  useEffect(() => { if (toBase) say(c.target, clip, get().settings.slow) }, [])
  const choose = (o: string) => { setPick(o); if (!toBase) say(c.target, o) }
  return <><div class="ex"><p class="prompt">{t(hear ? 'q_hear' : toBase ? 'q_meaning' : 'q_word')}</p>
    <div class="ask">{hear ? <><Say c={c} clip={clip} big />{pick && <Target c={c} id={ex.id} />}</> : toBase ? <><Say c={c} clip={clip} /><Target c={c} id={ex.id} size="big" tap={pick !== null} /></>
      : <>{c.emoji[ex.id] && <span class="emoji" aria-hidden="true">{c.emoji[ex.id]}</span>}<span class="target big"><Base c={c} id={ex.id} /></span></>}</div>
    <Options c={c} opts={ex.opts!} right={ex.id} picked={pick} onPick={choose} lang={toBase ? c.base : c.target} render={o => (toBase ? c.b.items[o].v[0] : <Target c={c} id={o} size="small" tap={false} />)} /></div>
    {pick ? <Verdict c={c} ok={pick === ex.id} answer={c.t.items[ex.id].v[0]} right={c.b.items[ex.id].v[0]} clip={ex.id} onNext={() => onDone({ ok: pick === ex.id })} />
      : <div class="foot"><Btn kind="text" onClick={() => setPick('?')}>{t('dont_know')}</Btn></div>}</>
}

function Type({ c, ex, onDone }: P) {
  const [text, setText] = useState(''), [g, setG] = useState<Grade | null>(null), [hint, setHint] = useState(false)
  const box = useRef<HTMLInputElement>(null)
  const hear = ex.type === 'hearType', test = ex.why === 'test', item = useMemo(() => (test ? fair(c, ex.id) : c.t.items[ex.id]), [])
  const clip = useMemo(() => voice(ex.id), [])
  useEffect(() => { box.current?.focus(); if (hear) say(c.target, clip, get().settings.slow) }, [])
  const check = (v = text) => { if (!g) { setG(grade(v, item, c.target)); if (!hear) say(c.target, ex.id) } }
  const keys = useMemo(() => [...new Set(item.v.join('').toLowerCase().match(/[à-ÿœß]/g) ?? [])], [ex.id])
  const add = (k: string) => { const b = box.current!; const a = b.selectionStart ?? text.length; setText(text.slice(0, a) + k + text.slice(b.selectionEnd ?? a)); b.focus() }
  return <><div class="ex"><p class="prompt">{t(hear ? 'q_type_heard' : 'q_type')}</p>
    <div class="ask">{hear ? <Say c={c} clip={clip} big /> : <>{c.emoji[ex.id] && <span class="emoji" aria-hidden="true">{c.emoji[ex.id]}</span>}<span class="target mid"><Base c={c} id={ex.id} /></span></>}
      {hint && <p class="muted">{t('starts_with')} <b lang={c.target} dir="auto">{NON_LATIN.includes(c.target) ? item.r?.join(' ').slice(0, 2) ?? [...item.v[0]][0] : [...item.v[0].replace(/^[¿¡]/, '')].slice(0, 3).join('')}…</b></p>}</div>
    <form onSubmit={e => { e.preventDefault(); if (text.trim()) check() }}>
      <input ref={box} class="field" value={text} onInput={e => setText(e.currentTarget.value)} readOnly={!!g} lang={c.target} dir={NON_LATIN.includes(c.target) ? 'auto' : 'ltr'} aria-label={t('your_answer')} placeholder={t('your_answer')} autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck={false} enterkeyhint="done" />
      {!g && keys.length > 0 && <div class="keys">{keys.map(k => <button key={k} type="button" onClick={() => add(k)} lang={c.target}>{k}</button>)}</div>}
      {!g && NON_LATIN.includes(c.target) && <p class="muted small">{t('roman_ok')}</p>}
    </form></div>
    {g ? <Verdict c={c} ok={g.ok} mistake={g.ok || text.trim() ? g.mistake : undefined} answer={g.best} right={c.b.items[ex.id].v[0]} clip={ex.id} canOverride={!test && !!text.trim()} given={text.trim()} onNext={o => onDone({ ok: g.ok || o, mistake: o ? undefined : g.mistake, hinted: hint })} />
      : <div class="foot"><Btn kind="text" onClick={() => (test || hint ? check('') : setHint(true))}>{t(test ? 'dont_know' : hint ? 'show_answer' : 'hint')}</Btn><Btn disabled={!text.trim()} onClick={() => check()}>{t('check')}</Btn></div>}</>
}

function Build({ c, ex, onDone }: P) {
  const item = c.t.items[ex.id], hear = ex.type === 'hearBuild'
  const right = useMemo(() => tiles(item, c.target), [])
  // Every tile shows its reading, the wrong ones too, so the reading never gives the answer away.
  const pool = useMemo(() => {
    const cut = (id: string) => { const it = c.t.items[id], ws = tiles(it, c.target); return ws.map((w, i) => ({ w, r: it.r?.length === ws.length ? it.r[i] : undefined })) }
    const u = c.unitOf[ex.id], have = new Set(right.map(x => x.toLowerCase()))
    const extra = shuffle(u.sents.filter(s => s !== ex.id).flatMap(cut), Math.random).filter(x => !have.has(x.w.toLowerCase()) && have.add(x.w.toLowerCase())).slice(0, right.length > 5 ? 2 : 3)
    return shuffle([...cut(ex.id), ...extra], Math.random).map((x, i) => ({ ...x, i }))
  }, [])
  const roman = get().settings.roman
  const [picked, setPicked] = useState<number[]>([]), [g, setG] = useState<Grade | null>(null)
  const clip = useMemo(() => voice(ex.id), [])
  useEffect(() => { if (hear) say(c.target, clip, get().settings.slow) }, [])
  const check = (gave = picked) => { const s = joinTiles(gave.map(i => pool.find(p => p.i === i)!.w), c.target); setG(grade(s, item, c.target)); if (!hear) say(c.target, ex.id) }
  useKeys(k => { if (!g && k === 'Enter' && picked.length && !(document.activeElement instanceof HTMLButtonElement)) { check(); return true } if (!g && k === 'Backspace') { setPicked(picked.slice(0, -1)); return true } })
  const tile = (i: number, on: boolean) => { const { w, r } = pool.find(p => p.i === i)!; return <button key={i} type="button" class="tile" disabled={!!g} data-i={i} onClick={() => setPicked(on ? picked.filter(x => x !== i) : [...picked, i])}>{w}{roman && r && <span class="roman" lang="en" dir="ltr">{r}</span>}</button> }
  return <><div class="ex"><p class="prompt">{t(hear ? 'q_build_heard' : 'q_build')}</p>
    <div class="ask">{hear ? <Say c={c} clip={clip} big /> : <span class="target mid"><Base c={c} id={ex.id} /></span>}</div>
    <div class="line" lang={c.target} dir={isRtl(c.target) ? 'rtl' : 'ltr'} aria-label={t('your_answer')} role="group">{picked.map(i => tile(i, true))}</div>
    <div class="pool" lang={c.target} dir={isRtl(c.target) ? 'rtl' : 'ltr'} role="group" aria-label={t('word_tiles')}>{pool.map(p => (picked.includes(p.i) ? <span key={p.i} class="tile gone" aria-hidden="true">{p.w}{roman && p.r && <span class="roman">{p.r}</span>}</span> : tile(p.i, false)))}</div></div>
    {g ? <Verdict c={c} ok={g.ok} mistake={picked.length ? g.mistake : undefined} answer={g.best} right={c.b.items[ex.id].v[0]} clip={ex.id} canOverride={ex.why !== 'test' && picked.length > 0} given={joinTiles(picked.map(i => pool.find(p => p.i === i)!.w), c.target)} onNext={o => onDone({ ok: g.ok || o, mistake: o ? undefined : g.mistake })} />
      : <div class="foot"><Btn kind="text" onClick={() => { setPicked([]); check([]) }}>{t('dont_know')}</Btn><Btn disabled={!picked.length} onClick={() => check()}>{t('check')}</Btn></div>}</>
}

/** Say it aloud. Shared by sessions and role play. */
export function SpeakPad({ c, id, onResult }: { c: Course; id: string; onResult: (ok: boolean) => void }) {
  const [st, setSt] = useState<'idle' | 'on' | 'mine'>('idle')
  const [rec, setRec] = useState(listenable === false), [msg, setMsg] = useState(''), [tries, setTries] = useState(0)
  const [heard, setHeard] = useState<{ score: number; words: [string, boolean][] } | null>(null)
  const live = useRef<Listening | null>(null), tape = useRef<Awaited<ReturnType<typeof record>>>(null), mine = useRef<Blob | null>(null)
  const gone = useRef(false)
  useEffect(() => () => { gone.current = true; live.current?.stop(); tape.current?.stop() }, [])
  const start = async () => {
    stop(); setMsg('')
    if (rec) {
      if (st === 'on') { mine.current = await tape.current!.stop(); tape.current = null; setSt('mine'); playBlob(mine.current); return }
      tape.current = await record()
      if (gone.current) { tape.current?.stop(); return }
      if (!tape.current) { setMsg(t('mic_denied')); setTries(2); return }
      setSt('on'); return
    }
    if (st === 'on') { live.current?.stop(); return }
    live.current = listen(c.target); setSt('on')
    const h = await live.current.result
    if (gone.current) return
    setSt('idle')
    if (h.ok) { const s = gradeSpeech(h.texts, c.t.items[id], c.target); setHeard(s); setTries(tries + 1); if (s.score >= 0.7) onResult(true); else setMsg(t('say_again')) }
    else if (h.why === 'nothing') { setMsg(t('heard_nothing')); setTries(tries + 1) }
    else if (h.why === 'denied') { setMsg(t('mic_denied')); setTries(2) }
    else { setRec(true); setMsg(t('compare_instead')) }
  }
  return <div class="speak">
    {heard && <p class="heard" lang={c.target} dir={isRtl(c.target) ? 'rtl' : 'ltr'}>{heard.words.map(([w, ok], i) => <span key={i} class={ok ? 'hit' : 'miss'}>{w}{ok ? '' : <span class="sr"> ({t('missed')})</span>} </span>)}</p>}
    <button type="button" class={`mic ${st === 'on' ? 'on' : ''}`} onClick={start} aria-label={t(st === 'on' ? 'mic_stop' : 'mic_start')}><Icon n={st === 'on' ? 'stop' : 'mic'} size={40} /></button>
    <p class="muted" role="status">{msg || t(st === 'on' ? 'listening' : rec ? 'tap_record' : 'tap_speak')}</p>
    {st === 'mine' && <div class="compare"><Btn kind="soft" onClick={() => mine.current && playBlob(mine.current)}>{t('hear_me')}</Btn><Btn kind="soft" onClick={() => say(c.target, id)}>{t('hear_them')}</Btn>
      <p>{t('how_close')}</p><Btn kind="soft" onClick={() => onResult(false)}>{t('not_close')}</Btn><Btn onClick={() => onResult(true)}>{t('close_enough')}</Btn></div>}
    {tries >= 2 && st === 'idle' && <Btn kind="soft" onClick={() => onResult(true)}>{t('said_right')}</Btn>}
  </div>
}
function Speak({ c, ex, onDone }: P) {
  const [r, setR] = useState<boolean | null>(null)
  // Once a sentence is familiar, say it from memory; before that, read it aloud.
  const known = (get().courses[c.target]?.mem[ex.id]?.stability ?? 0) > 8, [show, setShow] = useState(!known)
  useEffect(() => { if (show) say(c.target, ex.id, get().settings.slow) }, [show])
  return <><div class="ex"><p class="prompt">{t(show ? 'q_speak' : 'q_speak_memory')}</p>
    <div class="ask">{show ? <><Target c={c} id={ex.id} roman /><Say c={c} clip={ex.id} /></> : <Btn kind="text" onClick={() => setShow(true)}>{t('show_words')}</Btn>}<p class="meaning"><Base c={c} id={ex.id} /></p></div>
    {r === null && <SpeakPad c={c} id={ex.id} onResult={setR} />}</div>
    {r !== null ? <Verdict c={c} ok={r} answer={c.t.items[ex.id].v[0]} clip={ex.id} onNext={() => onDone({ ok: r, hinted: known && show })} />
      : <div class="foot"><Btn kind="text" onClick={() => onDone({ ok: false, skip: true })}>{t('practice_later')}</Btn></div>}</>
}

function Note({ c, ex, onDone }: P) {
  const g = c.t.grammar.find(x => x.id === ex.id)!
  return <><div class="ex"><p class="prompt">{t('grammar_tip')}</p><div class="card note"><h2 dir="auto">{g.t[c.base] ?? g.t.en}</h2><p lang={c.base} dir="auto">{g.x[c.base]}</p>
    <ul class="examples">{g.ex.map((e, i) => <li key={i}><Say c={c} clip={`g.${g.id}.e${i}`} slow={false} /><span><b lang={c.target} dir="auto">{e[0]}</b>{get().settings.roman && e[2] && <span class="roman inline">{e[2]}</span>}{c.base === 'en' && <span class="muted">{e[1]}</span>}</span></li>)}</ul></div></div>
    <div class="foot"><Btn onClick={() => onDone({ ok: true })}>{t('got_it')}</Btn></div></>
}
function Drill({ c, ex, onDone }: P) {
  const [nid, i] = ex.id.split('/'), g = c.t.grammar.find(x => x.id === nid)!, d = g.drills[+i]
  const [pick, setPick] = useState<string | null>(null)
  const [a, b] = d.q.split('___')
  return <><div class="ex"><p class="prompt">{t('q_gap')}</p>
    <div class="ask"><p class="target mid" lang={c.target} dir={isRtl(c.target) ? 'rtl' : 'ltr'}>{a}<span class={`gap ${pick ? 'full' : ''}`}>{pick ? d.a : <span class="sr">{t('blank')}</span>}</span>{b}</p>
      {get().settings.roman && d.r && <p class="roman inline">{d.r}</p>}{d.m && c.base === 'en' && <p class="muted">{d.m}</p>}</div>
    <Options c={c} opts={ex.opts!} right={d.a} picked={pick} onPick={o => { setPick(o); say(c.target, `g.${nid}.q${i}`) }} lang={c.target} render={o => o} /></div>
    {pick && <Verdict c={c} ok={pick === d.a} given={d.q.replace('___', pick)} answer={d.q.replace('___', d.a)} right={c.base === 'en' ? d.m : undefined} clip={`g.${nid}.q${i}`} onNext={() => onDone({ ok: pick === d.a })} />}</>
}

const char = (c: Course, id: string) => { const [g, i] = id.split('.').map(Number); return c.t.script![g].c[i] }
function CharTeach({ c, ex, onDone }: P) {
  const [ch, r, tip] = char(c, ex.id)
  useEffect(() => { say(c.target, `c.${ex.id}`) }, [])
  return <><div class="ex"><p class="prompt">{t('new_char')}</p><div class="card intro"><div class="glyph" lang={c.target}>{ch}</div><p class="meaning">{r}</p>{tip && c.base === 'en' && <p class="muted">{tip}</p>}<Say c={c} clip={`c.${ex.id}`} slow={false} /></div></div>
    <div class="foot"><Btn onClick={() => onDone({ ok: true })}>{t('got_it')}</Btn></div></>
}
function CharQuiz({ c, ex, onDone }: P) {
  const [pick, setPick] = useState<string | null>(null)
  return <><div class="ex"><p class="prompt">{t('q_char')}</p><div class="ask"><div class="glyph" lang={c.target}>{char(c, ex.id)[0]}</div></div>
    <Options c={c} opts={ex.opts!} right={ex.id} picked={pick} onPick={o => { setPick(o); say(c.target, `c.${ex.id}`) }} lang="en" render={o => char(c, o)[1]} /></div>
    {pick && <Verdict c={c} ok={pick === ex.id} answer={`${char(c, ex.id)[0]} = ${char(c, ex.id)[1]}`} clip={`c.${ex.id}`} onNext={() => onDone({ ok: pick === ex.id })} />}</>
}

function Match({ c, ex, onDone }: P) {
  const left = useMemo(() => shuffle(ex.ids!, Math.random), []), right = useMemo(() => shuffle(ex.ids!, Math.random), [])
  const [a, setA] = useState<string | null>(null), [b, setB] = useState<string | null>(null), [ok, setOk] = useState<string[]>([]), [bad, setBad] = useState(false)
  useEffect(() => {
    if (!a || !b) return
    if (a === b) { setOk([...ok, a]); setA(null); setB(null); return }
    setBad(true)
    const h = setTimeout(() => { setBad(false); setA(null); setB(null) }, 500)
    return () => clearTimeout(h)
  }, [a, b])
  const cell = (id: string, side: 'a' | 'b') => { const on = (side === 'a' ? a : b) === id, gone = ok.includes(id); return <button key={id} type="button" class={`opt ${gone ? 'good' : on ? (bad ? 'bad' : 'sel') : ''}`} aria-pressed={on} disabled={gone || bad} data-id={id} onClick={() => { if (side === 'a') { setA(id); say(c.target, id) } else setB(id) }}>{side === 'a' ? <Target c={c} id={id} size="small" tap={false} /> : <Base c={c} id={id} />}</button> }
  return <><div class="ex"><p class="prompt">{t('q_match')}</p><div class="match"><div role="group" aria-label={t('words')}>{left.map(i => cell(i, 'a'))}</div><div role="group" aria-label={t('meanings')}>{right.map(i => cell(i, 'b'))}</div></div></div>
    <div class="foot"><Btn disabled={ok.length < left.length} onClick={() => onDone({ ok: true })}>{t('continue')}</Btn></div></>
}
