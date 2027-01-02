import { readFileSync } from 'node:fs'
import { addRoad, buildCourse } from '../src/content'
import type { Lang, Settings } from '../src/types'
const read = (f: string) => JSON.parse(readFileSync(new URL(`../public/content/${f}.json`, import.meta.url), 'utf8'))
export const LANGS: Lang[] = ['en', 'es', 'fr', 'de', 'it', 'pt', 'ja', 'ko', 'zh', 'ar', 'hi']
export const course = (b: Lang, t: Lang) => buildCourse(b, t, read('course').units, read(b), read(t))
export const settings: Settings = { base: 'en', active: 'es', minutes: 10, daysPerWeek: 4, interests: [], theme: 'auto', sounds: true, roman: true, slow: false, noSpeakUntil: 0, noListenUntil: 0 }
export function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 } }
/** Spanish for English speakers with the full path joined on, as the app loads it. */
export const full = () => addRoad(course('en', 'es'), read('es-road'))
