/**
 * Money switches. While API is empty Talkoon is in its free beta: everything that exists is open to everyone
 * and nothing can be bought. Set VITE_API_URL (see docs/LAUNCH.md) to turn on the tutor and paid plans.
 */
export const API = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')
export const FEEDBACK = import.meta.env.VITE_FEEDBACK_URL ?? ''
export const PRIVACY = import.meta.env.VITE_PRIVACY_URL ?? './privacy.html'
export type PlanId = 'free' | 'plus' | 'pro' | 'max'
export const PLANS: { id: PlanId; price: number; perks: string[] }[] = [
  { id: 'free', price: 0, perks: ['perk_all', 'perk_coach', 'perk_noads'] },
  { id: 'plus', price: 5, perks: ['perk_free', 'perk_tutor_150', 'perk_explain'] },
  { id: 'pro', price: 10, perks: ['perk_free', 'perk_tutor_350', 'perk_explain', 'perk_stories'] },
  { id: 'max', price: 20, perks: ['perk_free', 'perk_tutor_800', 'perk_explain', 'perk_stories'] },
]
