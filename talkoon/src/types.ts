import type { Card } from 'ts-fsrs'

export type Lang = 'en' | 'es' | 'fr' | 'de' | 'it' | 'pt' | 'ja' | 'ko' | 'zh' | 'ar' | 'hi'
export type Skill = 'read' | 'listen' | 'write' | 'speak'

/** One word or sentence in one language. */
export interface Item {
  /** Accepted ways to say it. The first is the one we show and voice. */
  v: string[]
  /** Pronunciation guide, one entry per token (non-Latin scripts only). */
  r?: string[]
  /** Tokens, for languages written without spaces. */
  t?: string[]
  /** [token index, word id] links to course words. */
  k?: [number, string][]
}
export interface Unit {
  id: string; e: string; tags: string[]; level: number
  words: [string, string][]; extra: [string, string][]; sents: string[]; lines: [string, 'A' | 'B'][]
}
export interface Drill { q: string; a: string; w: string[]; m?: string; r?: string }
export interface GrammarNote { id: string; unit: string; t: Record<string, string>; x: Record<string, string>; ex: string[][]; drills: Drill[] }
export interface ScriptGroup { t: string; n: string; c: [string, string, string][] }
export interface LangData {
  units: Record<string, { t: string; g: string; d: string; yes: string; no: string }>
  items: Record<string, Item>
  grammar: GrammarNote[]
  script?: ScriptGroup[]
}
/** A loaded course: what you learn (target) seen from what you speak (base). */
export interface Course { base: Lang; target: Lang; units: Unit[]; b: LangData; t: LangData; emoji: Record<string, string>; unitOf: Record<string, Unit> }

export type Mistake = 'accent' | 'gender' | 'order' | 'missing' | 'form' | 'typo' | 'word'

export interface SkillStat { r: number; n: number }
export interface Progress {
  mem: Record<string, Card>
  skills: Record<Skill, SkillStat>
  /** Last eight results per grammar note, newest last. */
  grammar: Record<string, number[]>
  mistakes: Partial<Record<Mistake, number>>
  /** Per day: seconds, exercises, first-try correct. */
  days: Record<string, [number, number, number]>
  seenNotes: string[]
  stories: Record<string, number>
  talks: Record<string, number>
  chars: Record<string, number>
  /** Recent first-try results, newest last. */
  recent: number[]
  likes: Record<string, number>
  /** Phrases the learner starred, taught before anything else. */
  saved: string[]
  /** The skill check, saved after every answer. */
  check?: Check
}
export interface Check {
  /** Topic being checked. Past the last one means finished. */
  unit: number
  /** Asked and answered right in this topic. */
  asked: string[]
  ok: string[]
  /** Weak topics in a row before this one. */
  weak: number
  /** Right answers in the whole check. */
  total: number
}
export interface Settings {
  base: Lang
  active: Lang | null
  minutes: number
  daysPerWeek: number
  interests: string[]
  theme: 'auto' | 'light' | 'dark'
  sounds: boolean
  roman: boolean
  slow: boolean
  /** Time until which speaking / listening exercises are paused. */
  noSpeakUntil: number
  noListenUntil: number
}
export interface State { v: 1; settings: Settings; courses: Partial<Record<Lang, Progress>> }

export type ExType = 'intro' | 'meaning' | 'word' | 'hearMeaning' | 'hearType' | 'hearBuild' | 'build' | 'type' | 'speak' | 'drill' | 'note' | 'match' | 'char'
export interface Exercise {
  type: ExType
  /** Item id, grammar drill key or character key. */
  id: string
  opts?: string[]
  ids?: string[]
  /** Which block of the session this belongs to. */
  why?: 'review' | 'new' | 'grammar' | 'skill' | 'again' | 'script' | 'fluency' | 'test'
}
