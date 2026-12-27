import { useState } from 'preact/hooks'
import { answerPlacement, applyPlacement, placementQuestion, startPlacement } from '../engine/placement'
import { emptyProgress } from '../engine/profile'
import { loadCourse } from '../content'
import { t } from '../i18n'
import { INFO, LANGS, langName } from '../langs'
import { get, set, setProgress, setSettings, useStore } from '../store'
import type { Course, Lang } from '../types'
import { Bar, Btn, Icon, Rac } from './bits'
import { ExerciseView } from './exercise'
import { Restore } from './restore'

export const TAGS = ['everyday', 'travel', 'friends', 'food', 'work', 'culture']
export function LangGrid({ skip, value, onPick, label }: { skip?: Lang; value?: Lang | null; onPick: (l: Lang) => void; label: string }) {
  const ui = get().settings.base
  return <div class="langs" role="group" aria-label={label}>{LANGS.filter(l => l !== skip).map(l => <button key={l} type="button" class="lang" aria-pressed={value === l} style={{ '--hue': INFO[l].hue }} onClick={() => onPick(l)}>
    <span class="hi" lang={l} dir="auto" aria-hidden="true">{INFO[l].hi}</span><strong>{langName(l, ui)}</strong><span class="muted" lang={l} aria-hidden="true">{INFO[l].name}</span></button>)}</div>
}
export function Onboard({ onReady, adding, onCancel }: { onReady: () => void; adding?: boolean; onCancel?: () => void }) {
  const st = useStore().settings
  const [step, setStep] = useState(adding ? 1 : 0), [target, setTarget] = useState<Lang | null>(null), [course, setCourse] = useState<Course | null>(null), [err, setErr] = useState(false)
  const begin = (l: Lang) => { const s = get(); set({ ...s, settings: { ...s.settings, active: l }, courses: { ...s.courses, [l]: s.courses[l] ?? emptyProgress() } }) }
  const pickLang = (l: Lang) => { if (get().courses[l]) { setSettings({ active: l }); onReady(); return } setTarget(l); setStep(adding ? 4 : 2) }
  const toggle = (x: string) => setSettings({ interests: st.interests.includes(x) ? st.interests.filter(i => i !== x) : [...st.interests, x] })
  const check = async () => { setErr(false); try { setCourse(await loadCourse(st.base, target!)); setStep(5) } catch { setErr(true) } }
  const Head = ({ k }: { k: string }) => <h1 tabIndex={-1} ref={e => { e?.focus({ preventScroll: true }) }}>{t(k)}</h1>
  const back = step > 0 && step < 5 && !(adding && step === 1)
  if (step === 5 && course) return <Placement c={course} onDone={(p) => { begin(target!); setProgress(() => p); onReady() }} />
  return <main class="onboard"><header class="sbar">{back ? <button type="button" class="round small" aria-label={t('back')} onClick={() => setStep(adding ? 1 : step - 1)}><Icon n="back" size={20} /></button> : adding ? <button type="button" class="round small" aria-label={t('close')} onClick={onCancel}><Icon n="close" size={20} /></button> : <span />}{!adding && step > 0 && <Bar value={step / 5} label={t('setup_progress')} />}</header>
    {step === 0 && <div class="center welcome"><Rac mood="yay" size={150} /><Head k="welcome" /><p class="lead">{t('welcome_text')}</p>
      <label class="pick">{t('i_speak')}<select value={st.base} onChange={e => setSettings({ base: e.currentTarget.value as Lang })}>{LANGS.map(l => <option key={l} value={l} lang={l}>{INFO[l].name}</option>)}</select></label><Btn onClick={() => setStep(1)}>{t('lets_go')}</Btn><Restore /></div>}
    {step === 1 && <><Head k="ob_lang" /><LangGrid skip={st.base} value={target} onPick={pickLang} label={t('ob_lang')} /></>}
    {step === 2 && <><Head k="ob_why" /><p class="muted">{t('ob_why_text')}</p><div class="chips big">{TAGS.map(x => <button key={x} type="button" class="chip" aria-pressed={st.interests.includes(x)} onClick={() => toggle(x)}>{t(`tag_${x}`)}</button>)}</div><div class="foot"><Btn onClick={() => setStep(3)}>{t(st.interests.length ? 'continue' : 'skip')}</Btn></div></>}
    {step === 3 && <><Head k="ob_time" /><Time /><div class="foot"><Btn onClick={() => setStep(4)}>{t('continue')}</Btn></div></>}
    {step === 4 && <><Head k="ob_know" /><div class="stack"><button type="button" class="tip" onClick={() => { begin(target!); onReady() }}><span class="temo" aria-hidden="true">🌱</span><span><strong>{t('im_new')}</strong><span class="muted">{t('im_new_text')}</span></span></button>
      <button type="button" class="tip" onClick={check}><span class="temo" aria-hidden="true">🧭</span><span><strong>{t('know_some')}</strong><span class="muted">{t('know_some_text')}</span></span></button></div>{err && <p role="alert">{t('load_error')}</p>}</>}
  </main>
}
export function Time() {
  const st = useStore().settings
  return <><h2>{t('mins_day')}</h2><div class="chips big">{[5, 10, 15, 20, 30].map(m => <button key={m} type="button" class="chip" aria-pressed={st.minutes === m} onClick={() => setSettings({ minutes: m })}>{t('n_min', { n: m })}</button>)}</div>
    <h2>{t('days_week')}</h2><div class="chips big">{[2, 3, 4, 5, 6, 7].map(d => <button key={d} type="button" class="chip" aria-pressed={st.daysPerWeek === d} onClick={() => setSettings({ daysPerWeek: d })}>{d}</button>)}</div><p class="muted">{t('days_text')}</p></>
}
function Placement({ c, onDone }: { c: Course; onDone: (p: ReturnType<typeof emptyProgress>) => void }) {
  const [s, setS] = useState(() => startPlacement(c)), [ex, setEx] = useState(() => placementQuestion(c, startPlacement(c), Math.random)), [key, setKey] = useState(0)
  const go = (ok: boolean) => { const n = answerPlacement(s, ok); setS(n); if (!n.done) { let q = placementQuestion(c, n, Math.random); if (q.id === ex.id) q = placementQuestion(c, n, Math.random); setEx(q); setKey(key + 1) } }
  if (s.done) return <main class="onboard center"><Rac mood="yay" size={130} /><h1>{t(s.lo ? 'place_done' : 'place_new')}</h1><p class="lead">{t(s.lo ? 'place_done_text' : 'place_new_text', { n: s.lo })}</p><Btn onClick={() => onDone(applyPlacement(c, emptyProgress(), s))}>{t('lets_go')}</Btn></main>
  return <main class="session"><header class="sbar"><span class="muted">{t('quick_check')}</span><Bar value={s.asked / 14} label={t('session_progress')} /></header><div class="stage" key={key}><ExerciseView c={c} ex={ex} onDone={d => go(d.ok)} /></div></main>
}
