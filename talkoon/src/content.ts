import type { Course, Lang, LangData, Unit } from './types'

export function buildCourse(base: Lang, target: Lang, units: Unit[], b: LangData, t: LangData): Course {
  const emoji: Course['emoji'] = {}, unitOf: Course['unitOf'] = {}
  for (const u of units) {
    for (const [i, e] of [...u.words, ...u.extra]) { emoji[i] = e; unitOf[i] = u }
    for (const i of u.sents) unitOf[i] = u
    for (const [i] of u.lines) unitOf[i] = u
  }
  return { base, target, units, b, t, emoji, unitOf }
}
const cache = new Map<string, Promise<unknown>>()
function get<T>(path: string): Promise<T> {
  let p = cache.get(path)
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}content/${path}?v=${__DATA__}`).then(r => { if (!r.ok) throw new Error(`${path}: ${r.status}`); return r.json() })
    p.catch(() => cache.delete(path))
    cache.set(path, p)
  }
  return p as Promise<T>
}
export async function loadCourse(base: Lang, target: Lang): Promise<Course> {
  const [c, b, t] = await Promise.all([get<{ units: Unit[] }>('course.json'), get<LangData>(`${base}.json`), get<LangData>(`${target}.json`)])
  return buildCourse(base, target, c.units, b, t)
}
