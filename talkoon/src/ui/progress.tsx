import { unitProgress, wordCount } from '../engine/coach'
import { shine } from '../engine/memory'
import { SKILLS, dayKey, skillPercent } from '../engine/profile'
import { say } from '../audio'
import { num, t } from '../i18n'
import { get } from '../store'
import type { Course } from '../types'
import { Bar, Icon } from './bits'
import { Week } from './session'
import { Shine } from './explore'

export function ProgressView({ c, go }: { c: Course; go: (h: string) => void }) {
  const p = get().courses[c.target]!, now = new Date()
  const words = Object.keys(p.mem).filter(i => /\.[wx]\d/.test(i)).map(i => ({ i, v: shine(p.mem[i], now) })).sort((a, b) => a.v - b.v)
  const strong = words.filter(w => (p.mem[w.i].stability ?? 0) >= 14 && w.v > 0.8).length
  const can = c.units.filter(u => unitProgress(p, u) >= 0.8), days = Array.from({ length: 28 }, (_, k) => dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 27 + k)))
  const mins = days.map(d => Math.round((p.days[d]?.[0] ?? 0) / 60)), top = Math.max(10, ...mins)
  const total = Math.round(Object.values(p.days).reduce((a, d) => a + d[0], 0) / 60)
  return <div class="page"><h1>{t('progress')}</h1>
    <dl class="stats"><div><dt>{t('words_met')}</dt><dd>{num(wordCount(p))}</dd></div><div><dt>{t('words_strong')}</dt><dd>{num(strong)}</dd></div><div><dt>{t('goals_done')}</dt><dd>{num(can.length)}</dd></div><div><dt>{t('minutes')}</dt><dd>{num(total)}</dd></div></dl>
    <Week />
    <section><h2>{t('skills')}</h2><div class="card skills">{SKILLS.map(s => { const n = p.skills[s].n, v = skillPercent(p, s); return <div key={s}><span>{t(`sk_${s}`)}</span>{n < 5 ? <span class="muted">{t('not_enough')}</span> : <><Bar value={v / 100} label={t(`sk_${s}`)} /><b>{num(v)}</b></>}</div> })}</div><p class="muted small">{t('skills_text')}</p></section>
    <section><h2>{t('stash')}</h2><p class="muted">{t('stash_text')}</p>{words.length ? <ul class="stash">{words.slice(0, 60).map(({ i, v }) => <li key={i}><button type="button" onClick={() => say(c.target, i)} title={c.b.items[i].v[0]}><Shine v={v} known /><span lang={c.target} dir="auto">{c.t.items[i].v[0]}</span></button></li>)}</ul> : <p class="card">{t('stash_empty')}</p>}{words.length > 60 && <p class="muted small">{t('stash_more', { n: num(words.length - 60) })}</p>}</section>
    <section><h2>{t('can_do')}</h2>{can.length ? <ul class="can">{can.map(u => <li key={u.id}><Icon n="check" size={20} /><button type="button" class="btn text" dir="auto" onClick={() => go(`unit/${u.id}`)}>{c.b.units[u.id].g}</button></li>)}</ul> : <p class="card">{t('can_empty')}</p>}</section>
    <section><h2>{t('last_weeks')}</h2><div class="card"><div class="graph" role="img" aria-label={t('graph_label', { n: num(mins.reduce((a, b) => a + b, 0)) })}>{mins.map((m, i) => <i key={i} style={{ height: `${Math.max(3, (m / top) * 100)}%` }} class={m ? 'on' : ''} title={`${days[i]}: ${m}`} />)}</div></div></section>
  </div>
}
