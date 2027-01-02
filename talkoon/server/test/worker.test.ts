import { createHmac } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { beforeEach, describe, expect, it } from 'vitest'
import { handle, instructions, passFor, type Env } from '../src/worker'

/** Cloudflare's database is SQLite, so tests run the real queries on SQLite. */
function d1(): D1Database {
  const db = new DatabaseSync(':memory:'); db.exec(readFileSync('schema.sql').toString())
  const prepare = (q: string) => { let v: any[] = []; const o: any = { bind: (...a: any[]) => { v = a; return o }, run: async () => db.prepare(q).run(...v), first: async () => db.prepare(q).get(...v) ?? null }; return o }
  return { prepare } as unknown as D1Database
}
let env: Env, sub: any, calls: { url: string; body: string }[], reply: () => Response
const usage = { input_tokens: 1000, output_tokens: 200, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }
const msg = (o = {}) => Response.json({ id: 'm', type: 'message', role: 'assistant', model: 'x', content: [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'text', text: '¡Hola! ¿Cómo estás?' }], stop_reason: 'end_turn', usage, ...o })
const net: typeof fetch = async (u, i) => {
  const url = String(u instanceof Request ? u.url : u); calls.push({ url, body: String(i?.body ?? '') })
  if (url.includes('anthropic')) return reply()
  if (url.includes('/checkout/sessions/')) return Response.json({ id: 'cs', object: 'checkout.session', status: 'complete', subscription: 'sub_1' })
  if (url.includes('/checkout/sessions')) return Response.json({ id: 'cs', url: 'https://checkout.stripe.com/x' })
  if (url.includes('/subscriptions/')) return Response.json(sub)
  if (url.includes('/billing_portal/')) return Response.json({ url: 'https://billing.stripe.com/x' })
  throw new Error('unexpected ' + url)
}
const web = 'https://talk.example'
const post = async (path: string, body: unknown = {}, pass = '', origin = web) => { const r = await handle(new Request('https://api.example' + path, { method: 'POST', headers: { origin, 'content-type': 'application/json', ...(pass ? { authorization: `Bearer ${pass}` } : {}) }, body: JSON.stringify(body) }), env, net); return { status: r.status, h: r.headers, j: (await r.json().catch(() => null)) as any } }
const ask = (o = {}) => ({ mode: 'chat', base: 'en', target: 'es', words: ['café'], messages: [{ role: 'user', content: 'hola' }], ...o })
const buy = async (price = 'p5') => { sub = { id: 'sub_1', status: 'active', customer: 'cus_1', items: { data: [{ price: { id: price } }] } }; return (await post('/claim', { session: 'cs_test_1234567890' })).j.pass as string }
const row = (q: string) => (env.DB.prepare(q) as any).first()
beforeEach(() => { calls = []; reply = () => msg(); env = { DB: d1(), WEB_URL: web + '/', MODEL: 'claude-opus-5-6', MONTHLY_LIMIT_USD: '50', PRICE_PLUS: 'p5', PRICE_PRO: 'p10', PRICE_MAX: 'p20', ANTHROPIC_API_KEY: 'k', STRIPE_KEY: 'sk', STRIPE_WEBHOOK_SECRET: 'whsec_x', PASS_SECRET: 'secret' } })

describe('paying', () => {
  it('sends buyers to checkout with the right price', async () => { const r = await post('/checkout', { plan: 'pro' }); expect(r.j.url).toContain('stripe.com'); expect(decodeURIComponent(calls[0].body)).toContain('price]=p10') })
  it('refuses unknown plans', async () => { for (const plan of ['free', 'toString', 1]) expect((await post('/checkout', { plan })).status).toBe(400) })
  it('gives the same pass each time it is claimed, and stores only a fingerprint', async () => { const a = await buy(), b = await buy(); expect(a).toBe(b); expect(a).toBe(await passFor('sub_1', 'secret')); expect((await row('SELECT pass FROM passes')).pass).not.toContain('talk-') })
  it('gives nothing when the subscription is not active', async () => { sub = { id: 'sub_1', status: 'incomplete', customer: 'c', items: { data: [{ price: { id: 'p5' } }] } }; expect((await post('/claim', { session: 'cs_test_1234567890' })).status).toBe(409) })
  const hook = async (sig?: string) => { const body = JSON.stringify({ id: 'e', object: 'event', type: 'customer.subscription.deleted', data: { object: { id: 'sub_1' } } }), t = Math.floor(Date.now() / 1000); return handle(new Request('https://api.example/stripe', { method: 'POST', body, headers: { 'stripe-signature': sig ?? `t=${t},v1=${createHmac('sha256', 'whsec_x').update(`${t}.${body}`).digest('hex')}` } }), env, net) }
  it('ends the plan when Stripe says it was cancelled', async () => { const p = await buy(); expect((await post('/status', {}, p)).j.plan).toBe('plus'); sub.status = 'canceled'; expect((await hook()).status).toBe(200); expect((await post('/status', {}, p)).j.plan).toBe('free'); expect((await post('/tutor', ask(), p)).j.error).toBe('plan') })
  it('ignores forged Stripe messages', async () => { const p = await buy(); sub.status = 'canceled'; expect((await hook('t=1,v1=bad')).status).toBe(400); expect((await post('/status', {}, p)).j.plan).toBe('plus') })
  it('a changed plan changes the pass', async () => { const p = await buy(); await buy('p20'); expect((await post('/status', {}, p)).j.plan).toBe('max') })
})
describe('tutor', () => {
  it('answers, and records the true cost', async () => { const p = await buy(), r = await post('/tutor', ask(), p); expect(r.j.text).toBe('¡Hola! ¿Cómo estás?'); expect(await row("SELECT msgs, micros FROM usage WHERE pass != 'all'")).toEqual({ msgs: 1, micros: 8000 }); expect(r.j.used).toBe(1); const b = JSON.parse(calls.at(-1)!.body); expect(b).toMatchObject({ model: 'claude-opus-5-6', fallbacks: 'default', output_config: { effort: 'low' } }) })
  it('needs a paid pass', async () => { for (const p of ['', 'talk-' + '0'.repeat(40), "' OR 1=1"]) expect((await post('/tutor', ask(), p)).status).toBe(402); expect(calls).toEqual([]) })
  it('keeps stories for Pro and Max', async () => { const p = await buy(); expect((await post('/tutor', ask({ mode: 'story' }), p)).status).toBe(402); await buy('p10'); expect((await post('/tutor', ask({ mode: 'story' }), p)).status).toBe(200) })
  it('rejects malformed or oversized requests before spending anything', async () => {
    const p = await buy(); calls = []
    for (const bad of [{ target: 'xx' }, { target: 'constructor' }, { mode: 'x' }, { messages: [] }, { messages: [{ role: 'system', content: 'x' }] }, { messages: [{ role: 'user', content: 'x'.repeat(1001) }] }, { messages: [{ role: 'assistant', content: 'x' }] }, { words: Array(61).fill('a') }]) expect((await post('/tutor', ask(bad), p)).status).toBe(400)
    expect(calls).toEqual([])
  })
  it('stops at the monthly allowance', async () => { const p = await buy(); await post('/tutor', ask(), p); await (env.DB.prepare("UPDATE usage SET msgs = 150 WHERE pass != 'all'") as any).run(); expect((await post('/tutor', ask(), p)).j.error).toBe('limit') })
  it('stops at the money cap, for one person and for everyone', async () => {
    const p = await buy(); await post('/tutor', ask(), p)
    await (env.DB.prepare("UPDATE usage SET micros = 2990000 WHERE pass != 'all'") as any).run(); expect((await post('/tutor', ask(), p)).j.error).toBe('limit')
    await (env.DB.prepare("UPDATE usage SET micros = 0 WHERE pass != 'all'") as any).run(); await (env.DB.prepare("UPDATE usage SET micros = 49999000 WHERE pass = 'all'") as any).run(); calls = []; expect((await post('/tutor', ask(), p)).status).toBe(503); expect(calls).toEqual([])
  })
  it('many requests at once cannot slip past the limit', async () => { const p = await buy(); await post('/tutor', ask(), p); await (env.DB.prepare("UPDATE usage SET msgs = 147 WHERE pass != 'all'") as any).run(); const r = await Promise.all(Array.from({ length: 8 }, () => post('/tutor', ask(), p))); expect(r.filter(x => x.status === 200).length).toBe(3) })
  it('slows down floods', async () => { const p = await buy(); const r = []; for (let i = 0; i < 12; i++) r.push((await post('/tutor', ask(), p)).j.error); expect(r.slice(10)).toEqual(['busy', 'busy']) })
  it('does not charge a message when the AI fails or declines', async () => {
    const p = await buy(); reply = () => Response.json({ type: 'error', error: { type: 'invalid_request_error', message: 'x' } }, { status: 400 }); expect((await post('/tutor', ask(), p)).j.error).toBe('server')
    expect(await row("SELECT msgs, micros FROM usage WHERE pass != 'all'")).toEqual({ msgs: 0, micros: 0 })
    reply = () => msg({ stop_reason: 'refusal', content: [] }); expect((await post('/tutor', ask(), p)).j.error).toBe('refused'); expect((await row("SELECT msgs FROM usage WHERE pass != 'all'")).msgs).toBe(0)
  })
  it('works with the cheaper model', async () => { env.MODEL = 'claude-haiku-5-5'; const p = await buy(); expect((await post('/tutor', ask(), p)).status).toBe(200); expect(JSON.parse(calls.at(-1)!.body).fallbacks).toBeUndefined(); expect((await row("SELECT micros FROM usage WHERE pass != 'all'")).micros).toBe(200) })
  it('instructions fit the learner', () => { expect(instructions(ask({ base: 'hi', target: 'ko' }) as never)).toMatch(/tutors Korean[\s\S]*speaks Hindi[\s\S]*13/) })
})
describe('who may call', () => {
  it('only our own apps', async () => { for (const o of [web, 'https://localhost', 'app://talkoon']) expect((await post('/status', {}, '', o)).h.get('access-control-allow-origin')).toBe(o); const r = await post('/status', {}, '', 'https://evil.example'); expect(r.status).toBe(404); expect(r.h.get('access-control-allow-origin')).toBeNull() })
  it('managing a plan needs its pass', async () => { expect((await post('/portal')).status).toBe(402); expect((await post('/portal', {}, await buy())).j.url).toContain('billing') })
})
