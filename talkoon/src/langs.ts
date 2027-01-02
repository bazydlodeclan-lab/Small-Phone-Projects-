import type { Lang } from './types'
export const LANGS: Lang[] = ['en', 'es', 'fr', 'de', 'it', 'pt', 'ja', 'ko', 'zh', 'ar', 'hi']
/** Each language's own name, how it says hello, its speech code, and a colour for its badge. */
export const INFO: Record<Lang, { name: string; hi: string; code: string; hue: string }> = {
  en: { name: 'English', hi: 'Hello', code: 'en-US', hue: '#2F6FDE' }, es: { name: 'Español', hi: 'Hola', code: 'es-ES', hue: '#C4431C' },
  fr: { name: 'Français', hi: 'Bonjour', code: 'fr-FR', hue: '#4453C9' }, de: { name: 'Deutsch', hi: 'Hallo', code: 'de-DE', hue: '#6B5A10' },
  it: { name: 'Italiano', hi: 'Ciao', code: 'it-IT', hue: '#17804A' }, pt: { name: 'Português', hi: 'Olá', code: 'pt-BR', hue: '#0E7C6B' },
  ja: { name: '日本語', hi: 'こんにちは', code: 'ja-JP', hue: '#BE2F57' }, ko: { name: '한국어', hi: '안녕하세요', code: 'ko-KR', hue: '#2A66A8' },
  zh: { name: '中文', hi: '你好', code: 'zh-CN', hue: '#B3261E' }, ar: { name: 'العربية', hi: 'مرحبًا', code: 'ar-SA', hue: '#1C6E3D' },
  hi: { name: 'हिन्दी', hi: 'नमस्ते', code: 'hi-IN', hue: '#A84A00' },
}
export const isRtl = (l: Lang) => l === 'ar'
/** Language names in the reader's own language. */
export function langName(l: Lang, ui: Lang): string {
  try { const n = new Intl.DisplayNames([ui], { type: 'language' }).of(l); if (n) return n[0].toLocaleUpperCase(ui) + n.slice(1) } catch { /* old browser */ }
  return INFO[l].name
}
