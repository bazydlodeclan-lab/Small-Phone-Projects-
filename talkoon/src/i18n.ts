import raw from './strings.txt?raw'
import { LANGS } from './langs'
import type { Lang } from './types'

/** strings.txt: one line per phrase, "key|en|es|fr|de|it|pt|ja|ko|zh|ar|hi". */
export function parse(text: string): Record<Lang, Record<string, string>> {
  const out = Object.fromEntries(LANGS.map(l => [l, {}])) as Record<Lang, Record<string, string>>
  for (const line of text.split('\n')) {
    if (!line || line.startsWith('#')) continue
    const [k, ...v] = line.split('|')
    LANGS.forEach((l, i) => { out[l][k] = v[i] })
  }
  return out
}
const table = parse(raw)
let ui: Lang = 'en'
export const setUi = (l: Lang) => { ui = l }
export const uiLang = () => ui
export function t(key: string, vars: Record<string, string | number> = {}): string {
  const s = table[ui][key] ?? table.en[key] ?? key
  return s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''))
}
export const num = (n: number) => { try { return n.toLocaleString(ui) } catch { return String(n) } }
