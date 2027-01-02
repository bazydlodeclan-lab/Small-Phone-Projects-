import { useEffect, useMemo, useState } from 'preact/hooks'
import { say } from '../audio'
import { shuffle } from '../engine/coach'
import { t } from '../i18n'
import { get } from '../store'
import type { Course, Unit } from '../types'
import { Base, Btn, Icon, Rac, Target } from './bits'
import { SpeakPad } from './exercise'
import { NextStep } from './road'

/** Role play: Rac says one part, you say the other. */
export function Talk({ c, u, onDone, onExit, go }: { c: Course; u: Unit; onDone: (right: number) => void; onExit: () => void; go: (h: string) => void }) {
  const [n, setN] = useState(0), [score, setScore] = useState(0), [show, setShow] = useState(false), [tapped, setTapped] = useState<string | null>(null)
  const quiet = get().settings.noSpeakUntil > Date.now(), [tap, setTap] = useState(quiet)
  const cur = u.lines[n], mine = cur?.[1] === 'B'
  useEffect(() => { if (cur && !mine) say(c.target, cur[0], get().settings.slow) }, [n])
  useEffect(() => { if (!cur) onDone(score) }, [n])
  const step = (ok: boolean) => { if (ok) setScore(score + 1); setShow(false); setTapped(null); setN(n + 1) }
  const opts = useMemo(() => (mine ? shuffle([cur[0], ...shuffle(u.lines.filter(l => l[1] === 'B' && l[0] !== cur[0]).map(l => l[0]), Math.random).slice(0, 2)], Math.random) : []), [n])
  return <div class="page story"><a class="btn text backlink" href={`#/unit/${u.id}`}><Icon n="back" size={20} />{c.b.units[u.id].t}</a><h1 dir="auto">{c.b.units[u.id].d}</h1><p class="muted">{t('talk_text')}</p>
    <div class="chat">{u.lines.slice(0, mine ? n : n + 1).map(([id, who]) => <div key={id} class={`bubble ${who}`}><div class="btop"><button type="button" class="round small" aria-label={t('play')} onClick={() => say(c.target, id)}><Icon n="play" size={18} /></button><Target c={c} id={id} size="small" /></div></div>)}</div>
    {!cur ? <div class="card center"><Rac mood="yay" size={80} /><p>{t('talk_done')}</p>{c.road ? <NextStep c={c} go={go} /> : <Btn onClick={onExit}>{t('done')}</Btn>}</div>
      : !mine ? <div class="foot stick"><Btn onClick={() => setN(n + 1)}>{t(u.lines[n + 1] ? 'my_turn' : 'continue')}</Btn></div>
      : <section class="card turn"><p class="prompt">{t('your_turn')}</p><p class="target mid"><Base c={c} id={cur[0]} /></p>
        {tap ? <><div class="opts">{opts.map(o => <button key={o} type="button" class={`opt ${tapped ? (o === cur[0] ? 'good' : o === tapped ? 'bad' : 'dim') : ''}`} disabled={!!tapped} onClick={() => { setTapped(o); say(c.target, cur[0]) }}><Target c={c} id={o} size="small" tap={false} /></button>)}</div>{tapped && <Btn onClick={() => step(tapped === cur[0])}>{t('continue')}</Btn>}</>
          : <>{show ? <p><Target c={c} id={cur[0]} size="mid" roman /></p> : <Btn kind="text" onClick={() => { setShow(true); say(c.target, cur[0], get().settings.slow) }}>{t('show_words')}</Btn>}<SpeakPad key={cur[0]} c={c} id={cur[0]} onResult={step} /><Btn kind="text" onClick={() => setTap(true)}>{t('tap_instead')}</Btn></>}</section>}
  </div>
}
