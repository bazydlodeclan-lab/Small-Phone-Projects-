import { useMemo } from 'preact/hooks'
import { buildSession, coach, wordCount, type Plan, type Tip } from '../engine/coach'
import { num, t } from '../i18n'
import { get } from '../store'
import type { Course } from '../types'
import { Btn, Rac } from './bits'
import { Week } from './session'

const EMO: Record<Tip['kind'], string> = { review: '✨', skill: '🎯', grammar: '🧩', mistake: '🔎', unit: '🧭', story: '💬', talk: '🎭', script: '✍️' }
/** The tip in words: what to do, and the evidence behind it. */
export function tipText(c: Course, tip: Tip): [string, string] {
  const unit = (id: string) => c.b.units[id].t
  switch (tip.kind) {
    case 'review': return [t('tip_review'), t('tip_review_why', { n: num(tip.n) })]
    case 'skill': return [t(`tip_${tip.skill}`), t('tip_skill_why', { a: t(`sk_${tip.skill}`), x: num(tip.pct), b: t(`sk_${tip.best}`), y: num(tip.bestPct) })]
    case 'grammar': { const g = c.t.grammar.find(x => x.id === tip.note)!; return [t('tip_grammar', { t: g.t[c.base] ?? g.t.en }), t('tip_grammar_why', { a: num(tip.wrong), b: num(tip.of) })] }
    case 'mistake': return [t(`tip_m_${tip.mistake}`), t('tip_m_why', { n: num(tip.n) })]
    case 'unit': return [unit(tip.unit), t(tip.started ? 'tip_unit_go' : 'tip_unit_new', { g: c.b.units[tip.unit].g })]
    case 'story': return [t('tip_story', { t: c.b.units[tip.unit].d }), t('tip_story_why')]
    case 'talk': return [t('tip_talk', { t: c.b.units[tip.unit].d }), t('tip_talk_why')]
    case 'script': return [t('tip_script', { t: c.t.script![tip.group].t }), t('tip_script_why')]
  }
}
export function TipCard({ c, tip, onGo }: { c: Course; tip: Tip; onGo: () => void }) {
  const [a, b] = tipText(c, tip)
  return <button type="button" class="tip" data-kind={tip.kind} onClick={onGo}><span class="temo" aria-hidden="true">{tip.kind === 'unit' ? c.units.find(u => u.id === tip.unit)!.e : EMO[tip.kind]}</span><span><strong dir="auto">{a}</strong><span class="muted" dir="auto">{b}</span></span></button>
}
export function Today({ c, onCheck, onStart, onTip, onListen }: { c: Course; onCheck: () => void; onStart: (p: Plan) => void; onTip: (t: Tip) => void; onListen: () => void }) {
  const st = get(), p = st.courses[c.target]!
  const plan = useMemo(() => buildSession(c, p, st.settings), [p, st.settings])
  const tips = useMemo(() => coach(c, p, st.settings), [p, st.settings])
  const first = !wordCount(p)
  const mix = [plan.mix.review && t('mix_review', { n: num(plan.mix.review) }), plan.mix.new && t('mix_new', { n: num(plan.mix.new) }), plan.mix.grammar && t('mix_grammar')].filter(Boolean) as string[]
  return <div class="page today">
    <section class="hero"><Rac mood={first ? 'yay' : 'happy'} size={104} /><div><h1>{t(first ? 'hello_first' : plan.mix.review > 15 ? 'hello_review' : 'hello')}</h1>
      <p class="why">{t('today_has')} {mix.join(' · ')}</p>
      <Btn class="start" onClick={() => onStart(plan)}>{t('start_session', { n: num(st.settings.minutes) })}</Btn></div></section>
    {p.check && p.check.unit < c.units.length && <section><button type="button" class="tip" onClick={onCheck}><span class="temo" aria-hidden="true">🧭</span><span><strong>{t('quick_check')}</strong><span class="muted">{t('chk_at', { n: num(p.check.unit + 1), m: num(c.units.length) })}</span></span></button></section>}
    <Week />
    <section><h2>{t('or_pick')}</h2><p class="muted">{t('or_pick_text')}</p><div class="tips">{tips.slice(0, 4).map(x => <TipCard key={x.kind} c={c} tip={x} onGo={() => onTip(x)} />)}
      <button type="button" class="tip" onClick={onListen}><span class="temo" aria-hidden="true">🎧</span><span><strong>{t('hf')}</strong><span class="muted">{t('hf_text')}</span></span></button></div></section>
  </div>
}
