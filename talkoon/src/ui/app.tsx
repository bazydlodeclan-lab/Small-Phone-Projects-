import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { ApiError, claim, setPass } from '../api'
import { loadCourse } from '../content'
import { buildFocus, buildSession, scriptExercises, type Tip } from '../engine/coach'
import { dayKey } from '../engine/profile'
import { setUi, t } from '../i18n'
import { isRtl } from '../langs'
import { API } from '../plans'
import { get, setProgress, useStore } from '../store'
import type { Course, Exercise } from '../types'
import { Btn, Icon, Rac } from './bits'
import { Check } from './check'
import { Explore, Story, UnitView } from './explore'
import { Listen } from './listen'
import { Onboard } from './onboard'
import { ProgressView } from './progress'
import { SessionView } from './session'
import { Talk } from './talk'
import { Today } from './today'
import { Tutor } from './tutor'
import { You } from './you'

const go = (h: string) => { location.hash = `/${h}` }
const TABS = [['today', 'home'], ['explore', 'map'], ['progress', 'chart'], ['you', 'user']]
export function App() {
  const st = useStore(), s = st.settings
  const [hash, setHash] = useState(location.hash), [c, setC] = useState<Course | null>(null), [err, setErr] = useState(false), [list, setList] = useState<Exercise[] | null>(null), [note, setNote] = useState('')
  const view = useRef<HTMLDivElement>(null)
  setUi(s.base)
  useEffect(() => { const f = () => setHash(location.hash); addEventListener('hashchange', f); f(); return () => removeEventListener('hashchange', f) }, [])
  useLayoutEffect(() => {
    const h = document.documentElement; h.lang = s.base; h.dir = isRtl(s.base) ? 'rtl' : 'ltr'
    if (s.theme === 'auto') delete h.dataset.theme; else h.dataset.theme = s.theme
    // Keeps the clock and battery readable when the app's colours differ from the phone's.
    if (Capacitor.isNativePlatform()) SystemBars.setStyle({ style: { auto: SystemBarsStyle.Default, light: SystemBarsStyle.Light, dark: SystemBarsStyle.Dark }[s.theme] }).catch(() => {})
  }, [s.base, s.theme])
  const load = () => { if (!s.active) return; setErr(false); loadCourse(s.base, s.active).then(x => { if (x.base === get().settings.base && x.target === get().settings.active) setC(x) }, () => setErr(true)) }
  useEffect(load, [s.base, s.active])
  // Coming back from paying: swap the receipt for a pass.
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('paid')
    if (!API || !id) return
    claim(id).then(r => { setPass(r.pass); history.replaceState(null, '', location.pathname + '#/you'); setHash('#/you'); setNote(t('paid_ok')) }, e => setNote(t(e instanceof ApiError && e.code === 'offline' ? 'err_offline' : 'paid_wait')))
  }, [])
  const [page, arg] = hash.replace(/^#\/?/, '').split('/')
  useEffect(() => { scrollTo(0, 0); if (hash) view.current?.focus({ preventScroll: true }) }, [hash])

  if (!s.active) return <Onboard onReady={() => go('today')} />
  if (page === 'add') return <Onboard adding onReady={() => go('today')} onCancel={() => go('you')} />
  if (err && !(c && c.target === s.active)) return <main class="onboard center"><Rac mood="think" size={120} /><h1>{t('load_error')}</h1><Btn onClick={load}>{t('retry')}</Btn></main>
  if (!c || c.target !== s.active || c.base !== s.base) return <main class="onboard center" aria-busy="true"><Rac size={120} /><p role="status">{t('loading')}</p></main>

  const start = (l: Exercise[]) => { if (l.length) { setList(l); go('session') } }
  const tip = (x: Tip) => { if (x.kind === 'story' || x.kind === 'talk') go(`${x.kind}/${x.unit}`); else start(buildFocus(c, get().courses[c.target]!, get().settings, x)) }
  const u = c.units.find(x => x.id === arg)
  if (page === 'session' && list) return <SessionView key={list.length + list[0].id + c.target} c={c} list={list} onExit={() => { setList(null); go('today') }} onTip={x => { setList(null); setTimeout(() => tip(x)) }} />
  if (page === 'check') return <Check key={c.target} c={c} onExit={() => go('today')} />
  if (page === 'learn' && u) { const l = buildSession(c, get().courses[c.target]!, get().settings, Math.random, new Date(), u.id).list; return <Launch run={() => start(l)} /> }
  if (page === 'script' && c.t.script?.[+arg]) return <Launch run={() => start(scriptExercises(c, +arg, Math.random))} />
  const practised = (n: number, secs: number) => setProgress(p => { const k = dayKey(), d = p.days[k] ?? [0, 0, 0]; return { ...p, days: { ...p.days, [k]: [d[0] + secs, d[1] + n, d[2] + n] } } })
  const body = page === 'unit' && u ? <UnitView c={c} u={u} go={go} />
    : page === 'story' && u ? <Story key={u.id} c={c} u={u} onDone={n => { setProgress(p => ({ ...p, stories: { ...p.stories, [u.id]: 1 + n } })); practised(5, 90) }} onTalk={() => go(`talk/${u.id}`)} />
    : page === 'talk' && u ? <Talk key={u.id} c={c} u={u} onDone={n => { setProgress(p => ({ ...p, talks: { ...p.talks, [u.id]: 1 + n } })); practised(5, 90) }} onExit={() => go('today')} />
    : page === 'listen' ? <Listen key={c.target} c={c} onPhrase={s => practised(1, s)} onExit={() => go('today')} />
    : page === 'explore' ? <Explore c={c} go={go} /> : page === 'progress' ? <ProgressView c={c} go={go} /> : page === 'you' ? <You c={c} go={go} /> : page === 'tutor' && API ? <Tutor c={c} go={go} />
    : <><Today c={c} onCheck={() => go('check')} onStart={p => start(p.list)} onTip={tip} onListen={() => go('listen')} />{API && <div class="page"><button type="button" class="tip" onClick={() => go('tutor')}><span class="temo" aria-hidden="true">🦝</span><span><strong>{t('tutor')}</strong><span class="muted">{t('tutor_text')}</span></span></button></div>}</>
  const tab = ['unit', 'story', 'talk'].includes(page) ? 'explore' : TABS.some(x => x[0] === page) ? page : 'today'
  return <div class="shell"><a class="skiplink" href="#main" onClick={e => { e.preventDefault(); view.current?.focus() }}>{t('skip_nav')}</a>
    <nav aria-label={t('main_nav')}><span class="brand"><Rac size={36} />Talkoon</span>{TABS.map(([k, i]) => <a key={k} href={`#/${k}`} aria-current={tab === k ? 'page' : undefined}><Icon n={i} /><span>{t(k)}</span></a>)}</nav>
    <main ref={view} tabIndex={-1} id="main">{note && <p class="card" role="status">{note}</p>}{body}</main></div>
}
/** Runs once, then the session screen takes over. */
function Launch({ run }: { run: () => void }) { useEffect(() => { history.replaceState(null, '', '#/explore'); run() }, []); return null }
