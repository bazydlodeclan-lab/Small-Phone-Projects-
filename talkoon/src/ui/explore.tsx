import { useState } from 'preact/hooks'
import { say } from '../audio'
import { find, unitProgress } from '../engine/coach'
import { shine } from '../engine/memory'
import { LOOK, STAGES } from '../engine/road'
import { t } from '../i18n'
import { get, setProgress } from '../store'
import type { Course, Unit } from '../types'
import { Bar, Base, Btn, Icon, Rac, Target } from './bits'

/** One word or sentence: hear it, read it, star it. */
export function Row({ c, id }: { c: Course; id: string }) {
  const p = get().courses[c.target]!, on = p.saved.includes(id)
  return <li><button type="button" class="round small" aria-label={t('play')} onClick={() => say(c.target, id, get().settings.slow)}><Icon n="play" size={18} /></button><span class="grow"><Target c={c} id={id} size="small" /><span class="muted"><Base c={c} id={id} /></span></span><Shine v={shine(p.mem[id])} known={!!p.mem[id]} />
    <button type="button" class="round small star" aria-pressed={on} aria-label={`${t('save')}: ${c.b.items[id].v[0]}`} onClick={() => setProgress(q => ({ ...q, saved: on ? q.saved.filter(x => x !== id) : [...q.saved, id] }))}><Icon n="star" size={18} /></button></li>
}
export function Explore({ c, go }: { c: Course; go: (h: string) => void }) {
  const p = get().courses[c.target]!, [q, setQ] = useState(''), hits = find(c, q), saved = p.saved.filter(i => c.unitOf[i])
  return <div class="page"><h1>{t('explore')}</h1><p class="muted">{t('explore_text')}</p>
    <input class="find" type="search" dir="auto" autocomplete="off" aria-label={t('find')} placeholder={t('find')} value={q} onInput={e => setQ(e.currentTarget.value)} />
    <div aria-live="polite">{q.trim() && !hits.length && <p>{t('find_none')}</p>}</div>
    {q.trim() ? <ul class="list">{hits.map(id => <Row key={id} c={c} id={id} />)}</ul> : saved.length > 0 && <details class="card"><summary>{t('saved')} · {saved.length}</summary><p class="muted">{t('saved_text')}</p><ul class="list">{saved.map(id => <Row key={id} c={c} id={id} />)}</ul></details>}
    {!!c.t.script?.length && <section><h2>{t('reading_signs')}</h2><div class="chips">{c.t.script.map((g, i) => { const n = g.c.filter((_, k) => (p.chars[`${i}.${k}`] ?? 0) > 1).length; return <button key={i} type="button" class="chip" onClick={() => go(`script/${i}`)}><b lang={c.target}>{g.c.slice(0, 3).map(x => x[0]).join(' ')}</b><small>{g.t} · {n}/{g.c.length}</small></button> })}</div></section>}
    {[1, 2, 3, 4, 5, 6, 7].map(l => { const us = c.units.filter(u => u.level === l); return us.length > 0 && <section key={l}><h2>{l > 4 ? STAGES[l - 4].t : t(`level_${l}`)}</h2><div class="units">{us.map(u => <button key={u.id} type="button" class="unit" onClick={() => go(`unit/${u.id}`)}><span class="uemo" aria-hidden="true">{u.e}</span><strong dir="auto">{c.b.units[u.id].t}</strong><span class="muted" dir="auto">{c.b.units[u.id].g}</span><Bar value={unitProgress(p, u)} label={t('learned')} /></button>)}</div></section> })}
  </div>
}
export function UnitView({ c, u, go }: { c: Course; u: Unit; go: (h: string) => void }) {
  const p = get().courses[c.target]!, b = c.b.units[u.id], pr = unitProgress(p, u)
  const notes = c.t.grammar.filter(g => g.unit === u.id && g.x[c.base])
  return <div class="page"><button type="button" class="btn text backlink" onClick={() => go('explore')}><Icon n="back" size={20} />{t('explore')}</button>
    <header class="uhead"><span class="uemo" aria-hidden="true">{u.e}</span><div><h1 dir="auto">{b.t}</h1><p dir="auto">{b.g}</p></div></header><Bar value={pr} label={t('learned')} />
    <div class="row wrap"><Btn onClick={() => go(`learn/${u.id}`)}>{t(pr > 0 ? 'keep_learning' : 'start_unit')}</Btn><Btn kind="soft" onClick={() => go(`story/${u.id}`)}>{t('listen_story')}</Btn><Btn kind="soft" onClick={() => go(`talk/${u.id}`)}>{t('role_play')}</Btn>
      {c.road && (['chat', 'tale', 'tell'] as const).map(k => <Btn key={k} kind="soft" onClick={() => go(`${k}/${u.id}`)}>{LOOK[k].t}</Btn>)}</div>
    {notes.map(g => <details key={g.id} class="card"><summary dir="auto">{g.t[c.base] ?? g.t.en}</summary><p dir="auto">{g.x[c.base]}</p></details>)}
    <h2>{t('words')}</h2><ul class="list">{u.words.map(w => <Row key={w[0]} c={c} id={w[0]} />)}</ul><h2>{t('sentences')}</h2><ul class="list">{u.sents.map(i => <Row key={i} c={c} id={i} />)}</ul>
    {u.extra.length > 0 && <><h2>{t('bonus')}</h2><ul class="list">{u.extra.map(w => <Row key={w[0]} c={c} id={w[0]} />)}</ul></>}
  </div>
}
export function Shine({ v, known }: { v: number; known: boolean }) {
  const k = !known ? 0 : v > 0.9 ? 3 : v > 0.7 ? 2 : 1
  return <span class={`shine s${k}`}><i aria-hidden="true" /><span class="sr">{t(`shine_${k}`)}</span></span>
}

/** Listen to a short conversation, then answer two quick questions about it. */
export function Story({ c, u, onDone, onTalk }: { c: Course; u: Unit; onDone: (score: number) => void; onTalk: () => void }) {
  const [n, setN] = useState(0), [open, setOpen] = useState<string[]>([]), [q, setQ] = useState<number>(-1), [ans, setAns] = useState<boolean[]>([])
  const [order] = useState(() => (Math.random() < 0.5 ? [true, false] : [false, true]))
  const b = c.b.units[u.id], shown = u.lines.slice(0, n)
  const next = () => { if (n < u.lines.length) { say(c.target, u.lines[n][0], get().settings.slow); setN(n + 1); setTimeout(() => document.querySelector('.bubble:last-of-type')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 30) } else setQ(0) }
  const answer = (v: boolean) => { const a = [...ans, v === order[q]]; setAns(a); setQ(q + 1); if (a.length === 2) onDone(a.filter(Boolean).length) }
  return <div class="page story"><a class="btn text backlink" href={`#/unit/${u.id}`}><Icon n="back" size={20} />{c.b.units[u.id].t}</a><h1 dir="auto">{b.d}</h1><p class="muted">{t('story_text')}</p>
    <div class="chat">{shown.map(([id, who]) => <div key={id} class={`bubble ${who}`}><div class="btop"><button type="button" class="round small" aria-label={t('play')} onClick={() => say(c.target, id, get().settings.slow)}><Icon n="play" size={18} /></button><Target c={c} id={id} size="small" /></div>
      {open.includes(id) ? <p class="muted"><Base c={c} id={id} /></p> : <button type="button" class="btn text tiny" onClick={() => setOpen([...open, id])}>{t('translate')}</button>}</div>)}</div>
    {q < 0 && <div class="foot stick"><Btn onClick={next}>{t(n === 0 ? 'start' : n < u.lines.length ? 'next_line' : 'check_story')}</Btn></div>}
    {q >= 0 && <section class="card" aria-live="polite">{ans.map((a, i) => <p key={i}>{a ? '✅' : '❌'} <span dir="auto">{order[i] ? b.yes : b.no}</span> <b>({t(order[i] ? 'true' : 'false')})</b></p>)}
      {q < 2 ? <><h2 dir="auto">{order[q] ? b.yes : b.no}</h2><div class="row"><Btn kind="soft" onClick={() => answer(true)}>{t('true')}</Btn><Btn kind="soft" onClick={() => answer(false)}>{t('false')}</Btn></div></>
        : <div class="center"><Rac mood="yay" size={80} /><p>{t('story_done')}</p><Btn onClick={onTalk}>{t('role_play')}</Btn></div>}</section>}
  </div>
}
