import { useEffect, useRef, useState } from 'preact/hooks'
import { answerCheck, checkDone, checkItems, checkQuestion, checkSize, isWeak, nextTopic, startCheck } from '../engine/placement'
import { num, t } from '../i18n'
import { get, setProgress, useStore } from '../store'
import type { Course } from '../types'
import { Bar, Btn, Rac } from './bits'
import { ExerciseView } from './exercise'

/** The skill check. Every answer is saved at once, so leaving loses nothing. */
export function Check({ c, onExit }: { c: Course; onExit: () => void }) {
  useStore()
  const p = get().courses[c.target]!, k = p.check, [on, setOn] = useState(false), began = useRef(0)
  const ex = k && on ? checkQuestion(c, k) : null
  useEffect(() => { began.current = performance.now(); scrollTo(0, 0) }, [ex?.id])
  const save = (check = startCheck()) => { setProgress(p => ({ ...p, check })); setOn(true) }
  const Page = ({ h, children }: { h: string; children: preact.ComponentChildren }) => <main class="onboard center"><Rac mood="yay" size={120} /><h1 tabIndex={-1} ref={e => { e?.focus({ preventScroll: true }) }}>{h}</h1>{children}</main>
  const exit = <Btn kind="text" onClick={onExit}>{t('chk_exit')}</Btn>

  if (k && k.unit >= c.units.length) return <Page h={t('chk_done')}><p class="lead">{t('chk_total', { a: num(k.total), b: num(checkSize(c)) })} {t('chk_rest')}</p><Btn onClick={onExit}>{t('lets_go')}</Btn><Btn kind="text" onClick={() => save()}>{t('chk_again')}</Btn></Page>
  if (!on) return <Page h={t('quick_check')}><p class="lead">{t('chk_text')}</p><p>{t('chk_long', { n: num(checkSize(c)) })}</p>{k && <p class="muted">{t('chk_at', { n: num(k.unit + 1), m: num(c.units.length) })}</p>}
    <Btn onClick={() => (k ? setOn(true) : save())}>{t(k ? 'continue' : 'start')}</Btn>{k && <Btn kind="text" onClick={() => save()}>{t('chk_restart')}</Btn>}<Btn kind="text" onClick={onExit}>{t('not_now')}</Btn></Page>
  if (!k) return null
  if (!ex) {
    const u = c.units[k.unit], stop = isWeak(c, k) && k.weak >= 1, last = k.unit === c.units.length - 1
    const more = () => save(nextTopic(c, k))
    return <Page h={c.b.units[u.id].t}><p class="lead">{t('chk_topic', { a: num(k.ok.length), b: num(checkItems(u).length) })} {k.ok.length < checkItems(u).length && t('chk_rest')}</p><div class="wide"><Bar value={checkDone(c, nextTopic(c, k))} label={t('session_progress')} /></div>
      {last ? <Btn onClick={more}>{t('continue')}</Btn> : stop ? <><p>{t('chk_weak')}</p><Btn onClick={() => { more(); onExit() }}>{t('chk_learn')}</Btn><Btn kind="text" onClick={more}>{t('chk_more')}</Btn></> : <><Btn onClick={more}>{t('chk_next')}</Btn>{exit}</>}</Page>
  }
  return <main class="session"><header class="sbar"><Bar value={checkDone(c, k)} label={t('session_progress')} />{exit}</header>
    <div class="stage" key={ex.id}><ExerciseView c={c} ex={ex} onDone={d => setProgress(p => answerCheck(p, c, { ex, ok: d.ok, mistake: d.mistake, seconds: (performance.now() - began.current) / 1000 }))} /></div></main>
}
