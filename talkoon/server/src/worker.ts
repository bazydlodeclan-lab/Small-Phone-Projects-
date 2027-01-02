/**
 * The only online part of Talkoon: payments and the AI tutor. No accounts and no names.
 * A buyer gets a pass (a long random-looking code). Conversations are never stored here.
 */
import Anthropic from '@anthropic-ai/sdk'
import Stripe from 'stripe'

export interface Env {
  DB: D1Database; WEB_URL: string; MODEL: string; MONTHLY_LIMIT_USD: string
  PRICE_PLUS: string; PRICE_PRO: string; PRICE_MAX: string
  ANTHROPIC_API_KEY: string; STRIPE_KEY: string; STRIPE_WEBHOOK_SECRET: string; PASS_SECRET: string
}
type Paid = 'plus' | 'pro' | 'max'
/** msgs is what we promise. micros is a safety stop (millionths of a dollar) kept below what the plan earns. */
const LIMITS: Record<Paid, { msgs: number; micros: number }> = { plus: { msgs: 150, micros: 3_000_000 }, pro: { msgs: 350, micros: 7_000_000 }, max: { msgs: 800, micros: 15_000_000 } }
/** Dollars per million tokens: [in, out]. */
const COST: Record<string, [number, number]> = { 'claude-opus-5-6': [4, 20], 'claude-sonnet-5-6': [2, 10], 'claude-haiku-5-5': [0.1, 0.5] }
const MAX_OUT = 2000, PER_MINUTE = 10
const LANG: Record<string, string> = { en: 'English', es: 'Spanish', fr: 'French', de: 'German', it: 'Italian', pt: 'Brazilian Portuguese', ja: 'Japanese', ko: 'Korean', zh: 'Mandarin Chinese (simplified characters)', ar: 'Modern Standard Arabic', hi: 'Hindi' }

class Fail extends Error { constructor(public code: string, public status: number) { super(code) } }
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('')
const enc = new TextEncoder()
export const fingerprint = async (s: string) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)))
/** The same subscription always gives the same pass, so reloading the thank-you page is harmless. */
export async function passFor(sub: string, secret: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return `talk-${hex(await crypto.subtle.sign('HMAC', k, enc.encode(sub))).slice(0, 40)}`
}
const stripeOf = (env: Env, f: typeof fetch) => new Stripe(env.STRIPE_KEY, { httpClient: Stripe.createFetchHttpClient(f) })
const planOf = (env: Env, price?: string): Paid | null => (price === env.PRICE_PLUS ? 'plus' : price === env.PRICE_PRO ? 'pro' : price === env.PRICE_MAX ? 'max' : null)
const month = () => new Date().toISOString().slice(0, 7)

/** Copies the truth from Stripe. Called after paying and on every webhook, so late or repeated messages can't do harm. */
async function sync(env: Env, stripe: Stripe, id: string): Promise<{ pass: string; plan: Paid } | null> {
  const s = await stripe.subscriptions.retrieve(id)
  const pass = await passFor(id, env.PASS_SECRET), fp = await fingerprint(pass)
  const plan = planOf(env, s.items.data[0]?.price.id)
  // past_due keeps working while Stripe retries the card.
  if (!plan || !['active', 'trialing', 'past_due'].includes(s.status)) { await env.DB.prepare('DELETE FROM passes WHERE pass = ?').bind(fp).run(); return null }
  const customer = typeof s.customer === 'string' ? s.customer : s.customer.id
  await env.DB.prepare('INSERT INTO passes (pass, sub, customer, plan) VALUES (?, ?, ?, ?) ON CONFLICT (pass) DO UPDATE SET plan = excluded.plan').bind(fp, id, customer, plan).run()
  return { pass, plan }
}
async function holder(req: Request, env: Env) {
  const m = /^Bearer (talk-[0-9a-f]{40})$/.exec(req.headers.get('authorization') ?? '')
  if (!m) return null
  const fp = await fingerprint(m[1])
  const row = await env.DB.prepare('SELECT customer, plan FROM passes WHERE pass = ?').bind(fp).first<{ customer: string; plan: Paid }>()
  return row && { ...row, fp }
}
async function usedPercent(env: Env, fp: string, plan: Paid): Promise<number> {
  const u = await env.DB.prepare('SELECT msgs, micros FROM usage WHERE pass = ? AND month = ?').bind(fp, month()).first<{ msgs: number; micros: number }>()
  return u ? Math.min(100, Math.round(Math.max(u.msgs / LIMITS[plan].msgs, u.micros / LIMITS[plan].micros) * 100)) : 0
}
/** Sets money aside before asking the AI, in one step, so many requests at once can't slip past a limit. */
async function reserve(env: Env, who: string, micros: number, maxMsgs: number, maxMicros: number): Promise<boolean> {
  if (micros > maxMicros) return false
  const r = await env.DB.prepare('INSERT INTO usage (pass, month, msgs, micros) VALUES (?1, ?2, 1, ?3) ON CONFLICT (pass, month) DO UPDATE SET msgs = msgs + 1, micros = micros + ?3 WHERE msgs < ?4 AND micros + ?3 <= ?5 RETURNING msgs').bind(who, month(), micros, maxMsgs, maxMicros).first()
  return !!r
}
const settle = (env: Env, who: string, diff: number, msgs: number) => env.DB.prepare('UPDATE usage SET micros = MAX(0, micros + ?), msgs = MAX(0, msgs + ?) WHERE pass = ? AND month = ?').bind(diff, msgs, who, month()).run()
async function pace(env: Env, who: string, max: number) {
  const now = Math.floor(Date.now() / 60000)
  const r = await env.DB.prepare('INSERT INTO pace (who, minute, n) VALUES (?1, ?2, 1) ON CONFLICT (who) DO UPDATE SET n = CASE WHEN minute = ?2 THEN n + 1 ELSE 1 END, minute = ?2 RETURNING n').bind(who, now).first<{ n: number }>()
  if (Math.random() < 0.01) await env.DB.prepare('DELETE FROM pace WHERE minute < ?').bind(now - 60).run()
  if ((r?.n ?? 0) > max) throw new Fail('busy', 429)
}

interface Ask { mode: 'chat' | 'explain' | 'story'; base: string; target: string; words: string[]; messages: { role: 'user' | 'assistant'; content: string }[] }
function readAsk(x: any): Ask {
  const text = (v: unknown, n: number) => typeof v === 'string' && v.length > 0 && v.length <= n
  const ok = x && ['chat', 'explain', 'story'].includes(x.mode) && Object.hasOwn(LANG, x.base) && Object.hasOwn(LANG, x.target) && Array.isArray(x.words) && x.words.length <= 60 && x.words.every((w: unknown) => text(w, 60))
    && Array.isArray(x.messages) && x.messages.length > 0 && x.messages.length <= 12 && x.messages.every((m: any) => m && ((m.role === 'user' && text(m.content, 1000)) || (m.role === 'assistant' && text(m.content, 4000)))) && x.messages.at(-1).role === 'user'
  if (!ok) throw new Fail('bad_request', 400)
  // A trimmed history can begin mid-exchange. The first message has to be the learner's.
  const messages = x.messages.slice(x.messages.findIndex((m: any) => m.role === 'user')).map((m: any) => ({ role: m.role, content: m.content }))
  return { mode: x.mode, base: x.base, target: x.target, words: x.words, messages }
}
export function instructions(a: Ask): string {
  const T = LANG[a.target], B = LANG[a.base]
  const who = `You are Rac, a warm raccoon who tutors ${T} inside the app Talkoon. The learner speaks ${B} and is a beginner. Learners can be as young as 13: keep everything suitable for that age, never ask for personal details, and if someone seems to be in danger or distress, reply kindly in ${B} and suggest talking to a trusted adult or local emergency services. Write plain text without markdown.`
  if (a.mode === 'explain') return `${who}\n\nThe learner's message is JSON with the answer they gave and the correct answer. In ${B}, explain in at most three short sentences what differs and the rule behind it. If their answer is in fact also correct, say so.`
  const known = a.words.length ? `\n\nWords the learner is studying, the ones they're closest to forgetting first: ${a.words.join(', ')}. Use several of them naturally.` : ''
  if (a.mode === 'story') return `${who}${known}\n\nTell a story of six to eight short sentences in ${T}, using mostly those words and very common ones. Then add a blank line and one simple question about the story in ${T}. If the learner has already answered such a question, react to the answer first.`
  return `${who}${known}\n\nChat in very simple ${T}. Reply in one to three short sentences and end with an easy question. If their last message has a mistake that matters, begin with one short line in ${B} giving the corrected sentence and why. If they write in ${B} or are lost, help briefly in ${B}, then go back to ${T}.`
}
async function tutor(req: Request, env: Env, f: typeof fetch) {
  const me = await holder(req, env)
  if (!me) throw new Fail('plan', 402)
  const a = readAsk(await req.json().catch(() => null))
  if (a.mode === 'story' && me.plan === 'plus') throw new Fail('plan', 402)
  await pace(env, me.fp, PER_MINUTE)
  const model = env.MODEL, [cin, cout] = COST[model] ?? [10, 50], system = instructions(a)
  // The most this could cost: three tokens per character covers every script we teach.
  const chars = system.length + a.messages.reduce((n, m) => n + m.content.length, 0)
  const hold = Math.ceil(chars * 3 * cin + MAX_OUT * cout), L = LIMITS[me.plan]
  if (!(await reserve(env, 'all', hold, 1e9, Number(env.MONTHLY_LIMIT_USD) * 1e6))) throw new Fail('server', 503)
  if (!(await reserve(env, me.fp, hold, L.msgs, L.micros))) { await settle(env, 'all', -hold, -1); throw new Fail('limit', 429) }
  let real = 0, counted = 0
  try {
    const ai = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, fetch: f, maxRetries: 1, timeout: 45_000 })
    // If a safety check declines by mistake, a second model gets a try. Haiku doesn't offer this.
    const second = model.startsWith('claude-haiku') ? {} : { betas: ['server-side-fallback-2026-07-01' as const], fallbacks: 'default' as const }
    const r = await ai.beta.messages.create({ model, max_tokens: MAX_OUT, output_config: { effort: 'low' }, system, messages: a.messages, ...second })
    real = Math.ceil((r.usage.input_tokens + (r.usage.cache_creation_input_tokens ?? 0) * 1.25 + (r.usage.cache_read_input_tokens ?? 0) * 0.1) * cin + r.usage.output_tokens * cout)
    if (r.stop_reason === 'refusal') throw new Fail('refused', 422)
    const text = r.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('').trim().slice(0, 4000)
    if (!text) throw new Fail('server', 502)
    counted = 1
    return { text }
  } catch (e) {
    if (e instanceof Fail) throw e
    if (e instanceof Anthropic.RateLimitError) throw new Fail('busy', 429)
    if (e instanceof Anthropic.APIError) console.error('tutor', e.status, e.name) // never the conversation
    throw new Fail('server', 502)
  } finally {
    await settle(env, me.fp, real - hold, counted - 1); await settle(env, 'all', real - hold, counted - 1)
  }
}

const APPS = ['https://localhost', 'app://talkoon'] // the Android and desktop apps
export async function handle(req: Request, env: Env, f: typeof fetch = (...a) => fetch(...a)): Promise<Response> {
  const path = new URL(req.url).pathname, web = new URL(env.WEB_URL), origin = req.headers.get('origin') ?? ''
  if (path === '/stripe' && req.method === 'POST') {
    const stripe = stripeOf(env, f)
    let e: Stripe.Event
    try { e = await stripe.webhooks.constructEventAsync(await req.text(), req.headers.get('stripe-signature') ?? '', env.STRIPE_WEBHOOK_SECRET) } catch { return new Response('bad signature', { status: 400 }) }
    if (e.type.startsWith('customer.subscription.')) await sync(env, stripe, (e.data.object as Stripe.Subscription).id)
    return new Response('ok')
  }
  const allowed = origin === web.origin || APPS.includes(origin)
  const headers = { 'content-type': 'application/json', vary: 'origin', 'cache-control': 'no-store', ...(allowed ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'POST' } : {}) }
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  const out = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers })
  try {
    if (req.method !== 'POST' || !allowed) throw new Fail('not_found', 404)
    if (Number(req.headers.get('content-length') ?? 0) > 80_000) throw new Fail('bad_request', 413)
    if (path === '/tutor') { const r = await tutor(req, env, f), me = (await holder(req, env))!; return out({ ...r, used: await usedPercent(env, me.fp, me.plan) }) }
    // Everything below is cheap but touches the payment system, so slow down anyone hammering it.
    await pace(env, `ip:${await fingerprint(env.PASS_SECRET + (req.headers.get('cf-connecting-ip') ?? ''))}`, 30)
    if (path === '/status') { const me = await holder(req, env); return out(me ? { plan: me.plan, used: await usedPercent(env, me.fp, me.plan) } : { plan: 'free', used: 0 }) }
    const body = (await req.json().catch(() => ({}))) as { plan?: string; session?: string }, stripe = stripeOf(env, f)
    if (path === '/checkout') {
      const price = body.plan === 'plus' ? env.PRICE_PLUS : body.plan === 'pro' ? env.PRICE_PRO : body.plan === 'max' ? env.PRICE_MAX : ''
      if (!price) throw new Fail('bad_request', 400)
      const s = await stripe.checkout.sessions.create({ mode: 'subscription', line_items: [{ price, quantity: 1 }], success_url: `${web.href}?paid={CHECKOUT_SESSION_ID}`, cancel_url: `${web.href}#/you` })
      return out({ url: s.url })
    }
    if (path === '/claim') {
      if (!/^cs_[A-Za-z0-9_]{10,200}$/.test(body.session ?? '')) throw new Fail('bad_request', 400)
      const s = await stripe.checkout.sessions.retrieve(body.session!)
      if (s.status !== 'complete' || !s.subscription) throw new Fail('unpaid', 409)
      const got = await sync(env, stripe, typeof s.subscription === 'string' ? s.subscription : s.subscription.id)
      if (!got) throw new Fail('unpaid', 409)
      return out(got)
    }
    if (path === '/portal') {
      const me = await holder(req, env)
      if (!me) throw new Fail('plan', 402)
      return out({ url: (await stripe.billingPortal.sessions.create({ customer: me.customer, return_url: `${web.href}#/you` })).url })
    }
    throw new Fail('not_found', 404)
  } catch (e) {
    if (e instanceof Fail) return out({ error: e.code }, e.status)
    console.error(path, e instanceof Error ? e.name : 'error')
    return out({ error: 'server' }, 500)
  }
}
export default { fetch: (req: Request, env: Env) => handle(req, env) }
