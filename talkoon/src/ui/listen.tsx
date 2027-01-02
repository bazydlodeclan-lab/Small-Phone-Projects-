import { Capacitor } from '@capacitor/core'
import { useEffect, useRef, useState } from 'preact/hooks'
import { say, stop, warm } from '../audio'
import { handsFree } from '../engine/coach'
import { num, t } from '../i18n'
import { get } from '../store'
import type { Course } from '../types'
import { Bar, Base, Btn, Rac, Target } from './bits'

const wait = (ms: number) => new Promise(r => setTimeout(r, ms))

/** Keeps the screen on, and returns how to let it sleep again. */
function stayAwake(): () => void {
  if (Capacitor.isNativePlatform()) {
    const mod = import('@capacitor-community/keep-awake')
    mod.then(m => m.KeepAwake.keepAwake()).catch(() => {})
    return () => { mod.then(m => m.KeepAwake.allowSleep()).catch(() => {}) }
  }
  const lock = navigator.wakeLock?.request('screen')
  lock?.catch(() => {})
  return () => { lock?.then(w => w.release()).catch(() => {}) }
}
/** Hands-free practice: hear it in your language, say it in the new one, hear the answer twice. */
export function Listen({ c, onPhrase, onExit }: { c: Course; onPhrase: (secs: number) => void; onExit: () => void }) {
  const [list] = useState(() => handsFree(c, get().courses[c.target]!, get().settings))
  const [n, setN] = useState(0), [on, setOn] = useState(false), [shown, setShown] = useState(false), [bad, setBad] = useState(false)
  const heard = useRef(0), id = list[n]
  useEffect(() => { warm(c.base, list); warm(c.target, list) }, [])
  useEffect(() => {
    if (!on || !id) return
    let live = true
    const began = Date.now(), slow = get().settings.slow
    const run = async () => {
      // Longer phrases get a longer pause to say them in.
      const words = (c.t.items[id].t ?? c.t.items[id].v[0].split(' ')).length, steps = [() => say(c.base, id), () => wait(1800 + words * 500), () => { setShown(true); return say(c.target, id, slow) }, () => wait(1200 + words * 300), () => say(c.target, id, slow), () => wait(1200)]
      for (const s of steps) { const ok = await s(); if (!live) return; if (ok === false) { setBad(true); setOn(false); return } }
      heard.current++; onPhrase(Math.round((Date.now() - began) / 1000)); setShown(false); setN(n + 1)
    }
    run()
    return () => { live = false; stop() }
  }, [on, n])
  useEffect(() => on && id ? stayAwake() : undefined, [on, !id])
  if (!id) return <div class="page center"><Rac mood="yay" size={120} /><h1>{t('hf_done', { n: num(heard.current) })}</h1><Btn onClick={onExit}>{t('done')}</Btn></div>
  return <div class="page listen center"><h1>{t('hf')}</h1><p class="muted">{t('hf_text')}</p><Bar value={n / list.length} label={t('session_progress')} />
    <section class="card"><Rac mood={shown ? 'yay' : 'happy'} size={104} /><p class="ask"><Base c={c} id={id} /></p><div class="answer">{shown ? <Target c={c} id={id} size="big" tap={false} /> : on && <span class="muted">{t('your_turn')}</span>}</div></section>
    {bad && <p role="alert">{t('no_audio')}</p>}
    <div class="row"><Btn onClick={() => { setBad(false); setShown(false); setOn(!on) }}>{t(on ? 'pause' : 'start')}</Btn><Btn kind="soft" onClick={() => { setShown(false); setN(n + 1) }}>{t('next')}</Btn></div></div>
}
