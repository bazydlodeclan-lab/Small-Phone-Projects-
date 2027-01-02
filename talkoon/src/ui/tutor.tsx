import { useEffect, useRef, useState } from 'preact/hooks'
import { checkout, errText, pass, portal, setPass, status, tutor, type Msg, type Status } from '../api'
import { shine } from '../engine/memory'
import { num, t } from '../i18n'
import { PLANS } from '../plans'
import { get } from '../store'
import type { Course } from '../types'
import { Btn, Icon, Rac } from './bits'
import { PlanCard } from './you'

const go = async (f: () => Promise<{ url: string }>, bad: (s: string) => void) => { try { const { url } = await f(); location.href = url } catch (e) { bad(errText(e)) } }

export function Membership({ buyable }: { buyable: boolean }) {
  const [s, setS] = useState<Status | null>(null), [err, setErr] = useState(''), [key, setKey] = useState('')
  const load = () => status().then(setS, e => setErr(errText(e)))
  useEffect(() => { load() }, [])
  const cur = s?.plan ?? 'free'
  return <><div class="plans">{PLANS.map(p => <PlanCard key={p.id} id={p.id} current={cur === p.id} onBuy={buyable && cur === 'free' ? () => go(() => checkout(p.id), setErr) : undefined} />)}</div>
    {err && <p role="alert">{err}</p>}
    {pass() && <div class="card"><p>{t('pass_text')}</p><code class="pass">{pass()}</code>{buyable && cur !== 'free' && <Btn kind="soft" onClick={() => go(portal, setErr)}>{t('manage')}</Btn>}</div>}
    {!pass() && <form class="row wrap" onSubmit={e => { e.preventDefault(); setPass(key.trim()); setErr(''); status().then(x => { setS(x); if (x.plan === 'free') { setPass(''); setErr(t('pass_bad')) } }, x => { setPass(''); setErr(errText(x)) }) }}><input class="field" value={key} onInput={e => setKey(e.currentTarget.value)} aria-label={t('have_pass')} placeholder={t('have_pass')} /><Btn kind="soft" type="submit" disabled={!key.trim()}>{t('use')}</Btn></form>}</>
}
/** Free conversation with the AI tutor. Only reachable when the server is switched on. */
export function Tutor({ c, go: nav }: { c: Course; go: (h: string) => void }) {
  const p = get().courses[c.target]!
  const words = Object.keys(p.mem).filter(i => /\.[wx]\d/.test(i)).sort((a, b) => shine(p.mem[a]) - shine(p.mem[b])).slice(0, 60).map(i => c.t.items[i].v[0])
  const [ms, setMs] = useState<Msg[]>([]), [text, setText] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [used, setUsed] = useState<number | null>(null), [plan, setPlan] = useState('')
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { status().then(s => { setPlan(s.plan); setUsed(s.used) }, e => setErr(errText(e))) }, [])
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [ms, busy])
  const send = async (mode: 'chat' | 'story', say: string) => {
    const next: Msg[] = [...ms, { role: 'user', content: say }]
    setMs(next); setText(''); setBusy(true); setErr('')
    try { const r = await tutor({ mode, base: c.base, target: c.target, words, messages: next.slice(-12) }); setMs([...next, { role: 'assistant', content: r.text }]); setUsed(r.used) } catch (e) { setErr(errText(e)); setMs(ms); setText(say) }
    setBusy(false)
  }
  return <div class="page story"><h1>{t('tutor')}</h1><p class="muted">{t('tutor_text')}</p>
    {plan === 'free' ? <div class="card center"><Rac mood="think" /><p>{t('err_plan')}</p><Btn onClick={() => nav('you')}>{t('plans')}</Btn></div> : <>
      <div class="chat" aria-live="polite">{ms.map((m, i) => <div key={i} class={`bubble ${m.role === 'user' ? 'B' : 'A'}`} dir="auto">{m.content}</div>)}{busy && <div class="bubble A muted">…</div>}<div ref={end} /></div>
      {!ms.length && <div class="row wrap"><Btn kind="soft" disabled={busy} onClick={() => send('chat', t('tutor_hi'))}>{t('tutor_hi')}</Btn>{['pro', 'max'].includes(plan) && <Btn kind="soft" disabled={busy} onClick={() => send('story', t('tutor_story'))}>{t('tutor_story')}</Btn>}</div>}
      {err && <p role="alert">{err}</p>}
      <form class="foot stick send" onSubmit={e => { e.preventDefault(); if (text.trim() && !busy) send('chat', text.trim()) }}><input class="field" value={text} maxLength={500} onInput={e => setText(e.currentTarget.value)} dir="auto" aria-label={t('write_msg')} placeholder={t('write_msg')} /><button class="btn main" disabled={busy || !text.trim()} aria-label={t('send')}><Icon n="next" /></button></form>
      <p class="muted small">{used !== null && t('used', { n: num(used) })} {t('ai_note')}</p></>}
  </div>
}
