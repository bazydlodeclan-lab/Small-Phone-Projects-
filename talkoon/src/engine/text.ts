import type { Item, Lang, Mistake } from '../types'

const PUNCT = /[¿¡?!.,;:。、，？！；：…"“”«»()।؟،؛‘’'´`\-–—~]/g
const ARTICLES: Partial<Record<Lang, string[]>> = {
  en: ['a', 'an', 'the'], es: ['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas'], fr: ['le', 'la', 'les', 'l', 'un', 'une', 'des', 'du', 'de'],
  de: ['der', 'die', 'das', 'den', 'dem', 'ein', 'eine', 'einen', 'einem', 'einer'], it: ['il', 'lo', 'la', 'i', 'gli', 'le', 'l', 'un', 'una', 'uno'],
  pt: ['o', 'a', 'os', 'as', 'um', 'uma'],
}
/** Subject pronouns these languages usually leave out. */
const DROP: Partial<Record<Lang, string[]>> = { es: ['yo', 'tú', 'nosotros', 'nosotras', 'usted'], it: ['io', 'tu', 'noi'], pt: ['eu', 'nós', 'você'] }
export const SPACELESS: Lang[] = ['ja', 'zh']
export const NON_LATIN: Lang[] = ['ja', 'ko', 'zh', 'ar', 'hi']

/** Lower-case, no punctuation, single spaces. Apostrophes split words so "I'm" and "I’m" match. */
export function clean(s: string): string {
  return s.normalize('NFC').toLowerCase().replace(/[\u064b-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(PUNCT, ' ').replace(/\s+/g, ' ').trim()
}
/** Same, with accents removed: é → e, ü → u, ß → ss, ā → a. */
export function plain(s: string): string {
  return clean(s).replace(/ß/g, 'ss').replace(/œ/g, 'oe').replace(/[ʿʾʼ]/g, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC')
}
const EN_SHORT: [RegExp, string][] = [
  [/\bi m\b/g, 'i am'], [/\b(you|we|they) re\b/g, '$1 are'], [/\b(it|he|she|that|there|what|where|who) s\b/g, '$1 is'], [/\bdon t\b/g, 'do not'], [/\bdoesn t\b/g, 'does not'],
  [/\bcan t\b/g, 'can not'], [/\bcannot\b/g, 'can not'], [/\b(\w+) ll\b/g, '$1 will'], [/\bi d\b/g, 'i would'], [/\bisn t\b/g, 'is not'], [/\bdidn t\b/g, 'did not'],
]
function canon(s: string, lang: Lang): string {
  let c = clean(s)
  if (lang === 'en') for (const [a, b] of EN_SHORT) c = c.replace(a, b)
  if (SPACELESS.includes(lang)) c = c.replace(/ /g, '')
  return c
}

export function distance(a: string, b: string): number {
  const m = [...a], n = [...b]
  let row = n.map((_, i) => i + 1); row.unshift(0)
  for (let i = 1; i <= m.length; i++) {
    const next = [i]
    for (let j = 1; j <= n.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (m[i - 1] === n[j - 1] ? 0 : 1))
    row = next
  }
  return row[n.length]
}

export interface Grade { ok: boolean; mistake?: Mistake; best: string }

/** Every spelling that counts as fully right, including pronunciation-guide spelling for other scripts. */
function targets(item: Item): string[] {
  const out = [...item.v]
  if (item.r) out.push(item.r.join(' '))
  return out
}
function dropPronoun(s: string, lang: Lang): string {
  const [first, ...rest] = s.split(' ')
  return rest.length && DROP[lang]?.includes(first) ? rest.join(' ') : s
}

/**
 * Marks a typed answer. Small slips (an accent, one wrong letter in a long word) still count,
 * but we say what slipped. Real errors get a label the coach can act on.
 */
export function grade(answer: string, item: Item, lang: Lang): Grade {
  const a = canon(answer, lang)
  const best = [...item.v].sort((x, y) => distance(a, canon(x, lang)) - distance(a, canon(y, lang)))[0]
  if (!a) return { ok: false, mistake: 'word', best }
  const cands = targets(item)
  if (cands.some(v => canon(v, lang) === a || dropPronoun(canon(v, lang), lang) === dropPronoun(a, lang))) return { ok: true, best }
  if (NON_LATIN.includes(lang)) {
    const squash = (s: string) => plain(s).replace(/ /g, '')
    // Typing "konnichiwa" or "ni hao" is a fair answer when you have no Japanese or Chinese keyboard.
    if (cands.some(v => squash(v) === squash(a))) return { ok: true, best }
    const near = cands.some(v => { const t = squash(v); return t.length > 5 && distance(t, squash(a)) <= Math.max(1, t.length * 0.1) })
    return near ? { ok: true, mistake: 'typo', best } : { ok: false, mistake: 'word', best }
  }
  if (cands.some(v => plain(canon(v, lang)) === plain(a))) return { ok: true, mistake: 'accent', best }
  const t = canon(best, lang)
  const aw = a.split(' '), tw = t.split(' ')
  if (aw.length === tw.length) {
    const diff = tw.map((w, i) => [w, aw[i]] as const).filter(([x, y]) => x !== y)
    const art = ARTICLES[lang]
    if (diff.length === 1) {
      const [w, g] = diff[0]
      if (art?.includes(w) && art.includes(g)) return { ok: false, mistake: 'gender', best }
      // One slipped letter inside a longer word is a typo. A different ending is grammar, unless the word stands alone.
      const d = distance(plain(w), plain(g))
      const sameEnd = plain(w).slice(-1) === plain(g).slice(-1)
      if (d === 1 && w.length >= 4 && (sameEnd || tw.length === 1)) return { ok: true, mistake: 'typo', best }
      const head = Math.max(2, Math.floor(w.length * 0.5))
      if (w.slice(0, head) === g.slice(0, head)) return { ok: false, mistake: 'form', best }
      return { ok: false, mistake: 'word', best }
    }
    if ([...aw].sort().join(' ') === [...tw].sort().join(' ')) return { ok: false, mistake: 'order', best }
  }
  if (aw.length < tw.length && aw.every(w => tw.includes(w))) return { ok: false, mistake: 'missing', best }
  return { ok: false, mistake: 'word', best }
}

/** How much of the sentence was heard, 0 to 1, with a flag for each word. Speech recognisers drop accents and little words, so this is lenient. */
export function gradeSpeech(heardOptions: string[], item: Item, lang: Lang): { score: number; words: [string, boolean][] } {
  let best = { score: 0, words: [] as [string, boolean][] }
  for (const v of item.v) {
    const shown = tokens({ ...item, v: [v], t: v === item.v[0] ? item.t : undefined }, lang)
    for (const h of heardOptions) {
      if (SPACELESS.includes(lang)) {
        const x = canon(h, lang), y = canon(v, lang)
        const score = Math.max(0, 1 - distance(x, y) / Math.max(1, [...y].length))
        if (score >= best.score) best = { score, words: shown.map(w => [w, x.includes(canon(w, lang))]) }
        continue
      }
      const heard = plain(canon(h, lang)).split(' ')
      const words = shown.map(w => {
        const parts = plain(canon(w, lang)).split(' ')
        return [w, parts.every(p => heard.some(q => q === p || (p.length > 3 && distance(p, q) <= Math.ceil(p.length / 5))))] as [string, boolean]
      })
      const len = (w: string) => Math.max(1, clean(w).length)
      const all = words.reduce((s, [w]) => s + len(w), 0)
      const perWord = words.reduce((s, [w, ok]) => s + (ok ? len(w) : 0), 0) / Math.max(1, all)
      const x = heard.join(''), y = plain(canon(v, lang)).replace(/ /g, '')
      const chars = Math.max(0, 1 - distance(x, y) / Math.max(1, y.length))
      const score = chars > 0.96 ? 1 : (perWord + chars) / 2
      if (score > best.score || !best.words.length) best = { score, words }
    }
  }
  return best
}

/** Sentence split into tappable pieces, punctuation kept. */
export function tokens(item: Item, _lang: Lang): string[] {
  return item.t ?? item.v[0].split(' ')
}
/** Word tiles: the pieces without punctuation. */
export function tiles(item: Item, lang: Lang): string[] {
  return tokens(item, lang).map(w => w.replace(/^[¿¡"“«(]+|[?!.,;:。、，？！；：…"”»)।؟،؛]+$/g, '')).filter(Boolean)
}
export function joinTiles(ts: string[], lang: Lang): string {
  return ts.join(SPACELESS.includes(lang) ? '' : ' ')
}
