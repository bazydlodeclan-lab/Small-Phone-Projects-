import type { Course, Item, Lang, LangData, Road, Unit } from './types'

export function buildCourse(base: Lang, target: Lang, units: Unit[], b: LangData, t: LangData): Course {
  const emoji: Course['emoji'] = {}, unitOf: Course['unitOf'] = {}
  for (const u of units) {
    for (const [i, e] of [...u.words, ...u.extra]) { emoji[i] = e; unitOf[i] = u }
    for (const i of u.sents) unitOf[i] = u
    for (const [i] of u.lines) unitOf[i] = u
  }
  return { base, target, units, b, t, emoji, unitOf }
}
export interface RoadFile { units: Unit[]; b: { units: LangData['units']; items: Record<string, Item> }; t: LangData; road: Road['units']; acks: string[]; verbs: Road['verbs'] }
/** Joins the full path onto the beginner course. */
export function addRoad(c: Course, r: RoadFile): Course {
  const join = (a: LangData, b: RoadFile['b'], grammar: LangData['grammar']): LangData => ({ ...a, units: { ...a.units, ...b.units }, items: { ...a.items, ...b.items }, grammar })
  const units = [...c.units, ...r.units], at = (id: string) => units.findIndex(u => u.id === id)
  const notes = [...c.t.grammar, ...r.t.grammar].sort((a, b) => at(a.unit) - at(b.unit))
  return { ...buildCourse(c.base, c.target, units, join(c.b, r.b, c.b.grammar), join(c.t, r.t, notes)), road: { units: r.road, acks: r.acks, verbs: r.verbs } }
}
export const hasRoad = (base: Lang, target: Lang | null) => base === 'en' && target === 'es'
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
  const course = buildCourse(base, target, c.units, b, t)
  return hasRoad(base, target) ? addRoad(course, await get<RoadFile>('es-road.json')) : course
}
