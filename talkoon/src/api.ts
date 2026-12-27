import { t } from './i18n'
import { API, type PlanId } from './plans'

const KEY = 'talkoon-pass'
export interface Status { plan: PlanId; used: number }
export const pass = () => { try { return localStorage.getItem(KEY) ?? '' } catch { return '' } }
export const setPass = (k: string) => { try { k ? localStorage.setItem(KEY, k) : localStorage.removeItem(KEY) } catch { /* private mode */ } }
export class ApiError extends Error { constructor(public code: string) { super(code) } }
const KNOWN = ['limit', 'plan', 'offline', 'busy', 'refused']
export const errText = (e: unknown) => t(`err_${e instanceof ApiError && KNOWN.includes(e.code) ? e.code : 'server'}`)
async function call<T>(path: string, body: unknown): Promise<T> {
  let r: Response
  try { r = await fetch(API + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(pass() ? { authorization: `Bearer ${pass()}` } : {}) }, body: JSON.stringify(body) }) } catch { throw new ApiError('offline') }
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new ApiError(j.error ?? 'server')
  return j
}
export const status = () => call<Status>('/status', {})
export const checkout = (plan: PlanId) => call<{ url: string }>('/checkout', { plan, back: location.href.split('#')[0].split('?')[0] })
export const claim = (session: string) => call<{ pass: string }>('/claim', { session })
export const portal = () => call<{ url: string }>('/portal', { back: location.href.split('#')[0].split('?')[0] })
export interface Msg { role: 'user' | 'assistant'; content: string }
export const tutor = (b: { mode: 'chat' | 'explain' | 'story'; base: string; target: string; words: string[]; messages: Msg[] }) => call<{ text: string; used: number }>('/tutor', b)
