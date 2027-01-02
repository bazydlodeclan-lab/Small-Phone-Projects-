import type { Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
const cache: Record<string, any> = {}
const file = (f: string) => JSON.parse(readFileSync(`public/content/${f}.json`, 'utf8'))
export const road = () => (cache.road ??= file('es-road'))
/** Course text. Spanish and English include the full path. */
export const lang = (l: string) => (cache[l] ??= (d => (l === 'es' || l === 'en' ? { ...d, items: { ...d.items, ...road()[l === 'es' ? 't' : 'b'].items } } : d))(file(l)))

/** Starts the app as a new learner with the welcome steps done. */
export async function begin(p: Page, base = 'en', target = 'es', extra: object = {}) {
  await p.addInitScript(([base, target, extra]) => {
    if (localStorage.getItem('talkoon')) return
    const s = { r: 0, n: 0 }
    localStorage.setItem('talkoon', JSON.stringify({ v: 1, settings: { base, active: target, minutes: 5, daysPerWeek: 4, interests: ['travel'], sounds: false, ...(extra as object) }, courses: { [target as string]: { mem: {}, days: {}, skills: { read: s, listen: s, write: s, speak: s } } } }))
  }, [base, target, extra] as const)
  await noSpeech(p); await p.goto('./#/today')
}
/** Headless browsers have a speech service that never answers, so tests use the record-and-compare path. */
export const noSpeech = (p: Page) => p.addInitScript(() => { if (!(window as any).hears) { delete (window as any).webkitSpeechRecognition; delete (window as any).SpeechRecognition } })
/** A pretend speech service that hears whatever the exercise asked for, or nonsense. */
export const fakeSpeech = (p: Page, mode: 'right' | 'wrong' | 'denied') => p.addInitScript(mode => {
  (window as any).hears = mode
  ;(window as any).SpeechRecognition = class { onresult: any; onerror: any; onend: any
    start() { setTimeout(() => { if (mode === 'denied') return this.onerror({ error: 'not-allowed' })
      const el = document.querySelector('.stage .ask .target')!
      const said = [...el.querySelectorAll('.tapword, .plainword')].map(x => x.firstChild!.textContent).join(' ')
      this.onresult({ results: [[{ transcript: mode === 'right' ? said : 'blah blah blah' }]] }) }, 60) } stop() {} abort() {} }
}, mode)
/** Answers whatever exercise is on screen, the way a person would. `right` false gives a wrong answer. Returns the exercise's kind. */
export async function answer(p: Page, target: string, right = true, test = false): Promise<string> {
  await p.waitForSelector('.stage .ex')
  const next = async () => { const v = p.locator('.verdict .btn.main'); await v.waitFor(); await v.click() }
  const has = (s: string) => p.locator(`.stage ${s}`).count()
  if (await has('.match')) {
    const ids = await p.locator('.match > div:first-child .opt').evaluateAll(b => b.map(x => (x as HTMLElement).dataset.id!))
    for (const id of ids) { await p.locator(`.match > div:first-child [data-id="${id}"]`).click(); await p.locator(`.match > div:last-child [data-id="${id}"]`).click() }
    await p.locator('.foot .btn.main').click(); return 'match'
  }
  if (await has('.opts')) { await p.locator(right ? '.stage .opt[data-right]' : '.stage .opt:not([data-right])').first().click(); await next(); return 'choice' }
  if (await has('.speak')) {
    if (await p.evaluate(() => (window as any).hears)) { await p.locator('.mic').click(); await next(); return 'speak' }
    const ok = p.locator('.compare .btn.main'), done = p.locator('.compare .btn')
    await p.locator('.mic').click(); await p.waitForSelector('.mic.on, .compare'); await p.waitForTimeout(250); await p.locator('.mic').click()
    await (right ? ok : done.nth(2)).click(); await next(); return 'speak'
  }
  if (await has('input.field')) {
    // Not knowing is always possible: two taps show the answer.
    if (!right) { await p.locator('.foot .text').click(); if (!test) await p.locator('.foot .text').click() }
    else {
      const d = lang(target), base = lang(await p.evaluate(() => document.documentElement.lang)), shown = await p.locator('.stage .ask .target').textContent().catch(() => null)
      const ids = Object.keys(d.items).filter(i => base.items[i].v[0] === shown)
      await p.locator('input.field').fill(d.items[ids[0]].v[0]); await p.locator('.foot .btn.main').click()
    }
    await next(); return 'type'
  }
  if (await has('.pool')) {
    if (!right) await p.locator('.foot .text').click()
    else {
      const d = lang(target), base = lang(await p.evaluate(() => document.documentElement.lang)), ask = p.locator('.stage .ask .target')
      if (await ask.count()) {
        const shown = await ask.textContent()
        const id = Object.keys(d.items).find(i => base.items[i].v[0] === shown)!, it = d.items[id]
        const words: string[] = (it.t ?? it.v[0].split(' ')).map((w: string) => w.replace(/^[¿¡"“«(]+|[?!.,;:。、，？！；：…"”»)।؟،؛]+$/g, '')).filter(Boolean)
        for (const w of words) await p.locator('.pool').evaluate((box, w) => { const x = [...box.querySelectorAll('button')].find(e => (e.firstChild as Text).data === w); if (!x) throw new Error('no tile ' + w); x.click() }, w)
        await p.locator('.foot .btn.main').click()
      } else await p.locator('.foot .text').click()
    }
    await next(); return 'build'
  }
  await p.locator('.foot .btn.main').click(); return 'card'
}
export async function playSession(p: Page, target: string, wrong: (i: number) => boolean = () => false) {
  const kinds: string[] = []
  for (let i = 0; i < 150; i++) {
    if (await p.locator('.summary').count()) return kinds
    // A missed question can come straight back looking identical, so mark this one rather than compare its text.
    await p.locator('.stage').evaluate(e => { e.id = 'answered' })
    kinds.push(await answer(p, target, !wrong(i)))
    await p.waitForFunction(() => !document.getElementById('answered') && document.querySelector('.summary, .stage'), null, { timeout: 5000 })
  }
  throw new Error('session never ended')
}
