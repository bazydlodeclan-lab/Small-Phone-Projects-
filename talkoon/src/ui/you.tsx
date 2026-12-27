import { useState } from 'preact/hooks'
import { Capacitor } from '@capacitor/core'
import { downloadAll } from '../audio'
import { dayKey } from '../engine/profile'
import { num, t } from '../i18n'
import { INFO, LANGS, langName } from '../langs'
import { API, FEEDBACK, PLANS, PRIVACY } from '../plans'
import { canSave, get, parseState, reset, set, setSettings, useStore } from '../store'
import type { Course, Lang, Settings } from '../types'
import { Btn, Icon, Rac, Sheet } from './bits'
import { TAGS, Time } from './onboard'
import { Membership } from './tutor'

function Toggle({ k, label, hint }: { k: 'sounds' | 'roman' | 'slow'; label: string; hint?: string }) {
  const s = useStore().settings
  return <label class="toggle"><span>{label}{hint && <small class="muted">{hint}</small>}</span><input type="checkbox" role="switch" checked={s[k]} onChange={e => setSettings({ [k]: e.currentTarget.checked } as Partial<Settings>)} /></label>
}
export function You({ c, go }: { c: Course; go: (h: string) => void }) {
  const st = useStore(), s = st.settings
  const [dl, setDl] = useState<number | null>(null), [msg, setMsg] = useState(''), [ask, setAsk] = useState<'reset' | { state: NonNullable<ReturnType<typeof parseState>> } | null>(null)
  const save = async () => {
    const name = `talkoon-${dayKey()}.json`, f = new Blob([JSON.stringify(get())], { type: 'application/json' })
    // Android can't download from inside an app, so offer the share menu (Drive, Files, email and so on).
    if (Capacitor.isNativePlatform()) {
      const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')])
      try {
        const { uri } = await Filesystem.writeFile({ path: name, data: JSON.stringify(get()), directory: Directory.Cache, encoding: Encoding.UTF8 })
        await Share.share({ files: [uri] })
      } catch { /* the learner closed the share menu */ }
      return
    }
    const a = document.createElement('a'), u = URL.createObjectURL(f); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000)
  }
  const restore = async (f?: File) => { if (!f) return; const x = parseState(await f.text()); if (x) setAsk({ state: x }); else setMsg(t('restore_bad')) }
  return <div class="page you"><h1>{t('you')}</h1>{!canSave() && <p class="card warn" role="alert">{t('cant_save')}</p>}
    <section><h2>{t('my_langs')}</h2><div class="chips big">{(Object.keys(st.courses) as Lang[]).map(l => <button key={l} type="button" class="chip" aria-pressed={s.active === l} onClick={() => setSettings({ active: l })}>{langName(l, s.base)}</button>)}<button type="button" class="chip add" onClick={() => go('add')}>+ {t('add_lang')}</button></div>
      <label class="pick">{t('i_speak')}<select value={s.base} onChange={e => setSettings({ base: e.currentTarget.value as Lang })}>{LANGS.filter(l => l !== s.active).map(l => <option key={l} value={l} lang={l}>{INFO[l].name}</option>)}</select></label></section>
    <section><Time /></section>
    <section><h2>{t('interests')}</h2><div class="chips big">{TAGS.map(x => <button key={x} type="button" class="chip" aria-pressed={s.interests.includes(x)} onClick={() => setSettings({ interests: s.interests.includes(x) ? s.interests.filter(i => i !== x) : [...s.interests, x] })}>{t(`tag_${x}`)}</button>)}</div></section>
    <section><h2>{t('comfort')}</h2><div class="card list-card"><Toggle k="slow" label={t('set_slow')} /><Toggle k="sounds" label={t('set_sounds')} />{c.t.script && <Toggle k="roman" label={t('set_roman')} hint={t('set_roman_hint')} />}
      <label class="toggle"><span>{t('theme')}</span><select value={s.theme} onChange={e => setSettings({ theme: e.currentTarget.value as Settings['theme'] })}><option value="auto">{t('th_auto')}</option><option value="light">{t('th_light')}</option><option value="dark">{t('th_dark')}</option></select></label></div></section>
    <Plans />
    <section><h2>{t('your_data')}</h2><p class="muted">{t('data_text')}</p><div class="row wrap">
      {!Capacitor.isNativePlatform() && !navigator.userAgent.includes('Electron') && <Btn kind="soft" disabled={dl !== null && dl < 1} onClick={async () => { setMsg(''); setDl(0); try { await downloadAll(c.target, setDl) } catch { setDl(null); setMsg(t('load_error')) } }}>{dl === null ? t('download') : dl < 1 ? `${num(Math.round(dl * 100))}%` : t('downloaded')}</Btn>}
      <Btn kind="soft" onClick={save}>{t('backup')}</Btn><label class="btn soft file">{t('restore')}<input type="file" accept="application/json,.json" onChange={e => { restore(e.currentTarget.files?.[0]); e.currentTarget.value = '' }} /></label><Btn kind="text" class="danger" onClick={() => setAsk('reset')}>{t('erase')}</Btn></div>{msg && <p role="alert">{msg}</p>}</section>
    <section class="card about"><Rac size={56} /><div><p>{t('voices_note')}</p><p>{t('content_note')}</p><p><a href={PRIVACY} target="_blank" rel="noopener">{t('privacy')}</a> · <a href="./licenses.txt" target="_blank" rel="noopener">{t('licenses')}</a>{FEEDBACK && <> · <a href={FEEDBACK} target="_blank" rel="noopener">{t('feedback')}</a></>} · {__VERSION__}</p></div></section>
    {ask && <Sheet title={t(ask === 'reset' ? 'erase' : 'restore')} onClose={() => setAsk(null)}><p>{t(ask === 'reset' ? 'erase_text' : 'restore_text')}</p><div class="stack"><Btn kind="soft" onClick={() => setAsk(null)}>{t('cancel')}</Btn><Btn class="danger" onClick={() => { if (ask === 'reset') { reset(); location.hash = '' } else set(ask.state); setAsk(null) }}>{t(ask === 'reset' ? 'erase' : 'restore')}</Btn></div></Sheet>}
  </div>
}
function Plans() {
  // Google Play only allows its own payment system for this, so buying stays off in the Android app until that is connected.
  const buyable = !!API && !Capacitor.isNativePlatform()
  return <section><h2>{t('plans')}</h2><p class="muted">{t(API ? 'plans_text' : 'plans_beta')}</p>{API ? <Membership buyable={buyable} /> : <div class="plans">{PLANS.map(p => <PlanCard key={p.id} id={p.id} />)}</div>}</section>
}
export function PlanCard({ id, current, onBuy }: { id: string; current?: boolean; onBuy?: () => void }) {
  const p = PLANS.find(x => x.id === id)!
  return <article class={`card plan ${current ? 'cur' : ''}`}><h3>{t(`plan_${p.id}`)}</h3><p class="price">{p.price ? t('per_month', { p: `$${p.price}` }) : t('free_forever')}</p><ul>{p.perks.map(k => <li key={k}><Icon n="check" size={16} />{t(k)}</li>)}</ul>
    {current ? <b>{t('your_plan')}</b> : p.price > 0 && (onBuy ? <Btn onClick={onBuy}>{t('choose')}</Btn> : <span class="soon">{t('coming')}</span>)}</article>
}
