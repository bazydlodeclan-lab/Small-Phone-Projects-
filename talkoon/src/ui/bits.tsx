import { Fragment, type ComponentChildren, type JSX } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { say } from '../audio'
import { SPACELESS, tokens } from '../engine/text'
import { t } from '../i18n'
import { isRtl } from '../langs'
import { get } from '../store'
import type { Course, Lang } from '../types'

const PATHS: Record<string, string> = {
  play: 'M4 9.5v5h3.5L12 19V5L7.5 9.5zM15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12', slow: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', mic: 'M12 4a3 3 0 0 0-3 3v4a3 3 0 0 0 6 0V7a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4',
  close: 'M6 6l12 12M18 6L6 18', check: 'M5 12.5l4.5 4.5L19 7.5', back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', home: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z',
  map: 'M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2zM9 4v14M15 6v14', chart: 'M5 20v-7M12 20V5M19 20v-10', user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 20c1-4 4-6 8-6s7 2 8 6', stop: 'M7 7h10v10H7z', star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z',
}
export function Icon({ n, size = 24 }: { n: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class={n === 'back' || n === 'next' ? 'flip' : ''}><path d={PATHS[n]} /></svg>
}

/** Rac the raccoon. */
export function Rac({ mood = 'happy', size = 96 }: { mood?: 'happy' | 'yay' | 'think'; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" class={`rac ${mood}`}>
    <path d="M22 44C14 28 16 12 24 10c9-1 20 8 25 17z" fill="#59647F" /><path d="M98 44c8-16 6-32-2-34-9-1-20 8-25 17z" fill="#59647F" />
    <path d="M26 35c-4-9-3-15 0-16 5 0 11 5 14 10z" fill="#FFB627" /><path d="M94 35c4-9 3-15 0-16-5 0-11 5-14 10z" fill="#FFB627" />
    <path d="M60 22c30 0 48 20 48 44 0 26-22 44-48 44S12 92 12 66c0-24 18-44 48-44z" fill="#8B96B2" />
    <path d="M60 24c7 8 8 20 7 30H53c-1-10 0-22 7-30z" fill="#59647F" />
    <path d="M12 68c6-16 24-22 38-14 6 4 5 18-2 26-10 11-30 8-36-3z" fill="#17203A" /><path d="M108 68c-6-16-24-22-38-14-6 4-5 18 2 26 10 11 30 8 36-3z" fill="#17203A" />
    <path d="M60 70c16 0 27 9 27 20 0 12-13 20-27 20s-27-8-27-20c0-11 11-20 27-20z" fill="#F4F6FB" />
    {mood === 'yay'
      ? <g stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none"><path d="M30 68c3-7 11-7 14 0" /><path d="M76 68c3-7 11-7 14 0" /></g>
      : <g class="eyes"><circle cx="37" cy="66" r="8" fill="#fff" /><circle cx="83" cy="66" r="8" fill="#fff" /><circle cx={mood === 'think' ? 40 : 38.5} cy={mood === 'think' ? 62 : 67} r="4.6" fill="#17203A" /><circle cx={mood === 'think' ? 86 : 81.5} cy={mood === 'think' ? 62 : 67} r="4.6" fill="#17203A" /></g>}
    <path d="M60 86c-5 0-9-4-9-7s4-5 9-5 9 2 9 5-4 7-9 7z" fill="#17203A" />
    {mood === 'think' ? <path d="M53 96h12" stroke="#17203A" stroke-width="3.5" stroke-linecap="round" /> : mood === 'yay' ? <path d="M48 91c4 13 20 13 24 0z" fill="#C8372D" /> : <path d="M60 86v5m-10 1c3 6 17 6 20 0" stroke="#17203A" stroke-width="3.5" stroke-linecap="round" fill="none" />}
  </svg>
}

export function Btn({ kind = 'main', ...p }: { kind?: 'main' | 'soft' | 'text' } & JSX.IntrinsicElements['button']) {
  return <button type="button" {...p} class={`btn ${kind} ${p.class ?? ''}`} />
}
export function Bar({ value, label }: { value: number; label: string }) {
  const v = Math.round(Math.max(0, Math.min(1, value)) * 100)
  return <div class="bar" role="progressbar" aria-label={label} aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${v}%` }} /></div>
}

export function Say({ c, clip, big, slow = true }: { c: Course; clip: string; big?: boolean; slow?: boolean }) {
  const [bad, setBad] = useState(false)
  const go = async (s: boolean) => setBad(!(await say(c.target, clip, s || get().settings.slow)))
  return <span class={`say ${big ? 'big' : ''}`}>
    <button type="button" class="round" onClick={e => { e.stopPropagation(); go(false) }} aria-label={t('play')}><Icon n="play" size={big ? 40 : 22} /></button>
    {slow && <button type="button" class="round small" onClick={e => { e.stopPropagation(); go(true) }} aria-label={t('play_slow')}><Icon n="slow" size={18} /></button>}
    {bad && <small role="status" class="muted">{t('no_audio')}</small>}
  </span>
}

const RUBY: Lang[] = ['ja', 'ko', 'zh', 'ar', 'hi']
/** A word or sentence in the language being learned. Tap a word you've met to see what it means. */
export function Target({ c, id, size = 'mid', tap = true, roman }: { c: Course; id: string; size?: 'big' | 'mid' | 'small'; tap?: boolean; roman?: boolean }) {
  const [open, setOpen] = useState<number | null>(null)
  const item = c.t.items[id], toks = tokens(item, c.target)
  const showR = (roman ?? get().settings.roman) && !!item.r && RUBY.includes(c.target)
  const link = (i: number) => item.k?.find(k => k[0] === i)?.[1]
  useEffect(() => setOpen(null), [id])
  return <span class={`target ${size}`} lang={c.target} dir={isRtl(c.target) ? 'rtl' : 'ltr'}>
    {toks.map((w, i) => {
      const w2 = link(i), body = <>{w}{showR && <span class="roman" lang="en" dir="ltr">{item.r![i] ?? ''}</span>}</>
      return <Fragment key={i}><span class="tok">
        {w2 && tap && w2 !== id
          ? <button type="button" class="tapword" aria-expanded={open === i} onClick={() => { setOpen(open === i ? null : i); say(c.target, w2) }}>{body}</button>
          : <span class="plainword">{body}</span>}
        {open === i && w2 && <span class="gloss" role="status" lang={c.base} dir="auto">{c.b.items[w2].v[0]}</span>}
      </span>{!SPACELESS.includes(c.target) && i < toks.length - 1 ? ' ' : ''}</Fragment>
    })}
  </span>
}
export function Base({ c, id }: { c: Course; id: string }) { return <span lang={c.base} dir="auto">{c.b.items[id].v[0]}</span> }

/** A modal that traps focus using the browser's own dialog. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ComponentChildren }) {
  const r = useRef<HTMLDialogElement>(null)
  useEffect(() => { r.current?.showModal() }, [])
  return <dialog ref={r} class="sheet" aria-label={title} onCancel={e => { e.preventDefault(); onClose() }} onClick={e => { if (e.target === r.current) onClose() }}>
    <div class="sheet-in"><header><h2>{title}</h2><button type="button" class="round small" onClick={onClose} aria-label={t('close')}><Icon n="close" size={18} /></button></header>{children}</div>
  </dialog>
}
