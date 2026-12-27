import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { answer, begin, fakeSpeech, noSpeech, playSession } from './play'

const problems = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => { const l: string[] = []; problems.set(page, l); page.on('pageerror', e => l.push(e.message)) })
test.afterEach(({ page }) => { expect(problems.get(page)).toEqual([]) })
const saved = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem('talkoon')!))
const axe = async (p: Page, what: string) => {
  await p.waitForTimeout(350) // let the entrance fade finish, or colours read as too faint
  const r = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  expect(r.violations.map(v => `${what}: ${v.id} ${v.nodes.map(n => n.target).join(' | ')}`)).toEqual([])
}

test('a newcomer goes from the welcome screen to a finished first session @wide', async ({ page }) => {
  await noSpeech(page)
  await page.goto('./')
  await page.getByRole('button', { name: "Let's go" }).click()
  await page.getByRole('button', { name: 'Spanish' }).click()
  await page.getByRole('button', { name: 'Travel' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: '5 min', exact: true }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: /I'm new to it/ }).click()
  await page.getByRole('button', { name: /^Start/ }).click()
  const kinds = await playSession(page, 'es')
  expect(kinds.length).toBeGreaterThan(8)
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await expect(page.locator('.can li').first()).toBeVisible()
  await page.getByRole('button', { name: 'Too easy' }).click()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByText('1 of 4 days this week')).toBeVisible()
  const s = await saved(page)
  expect(Object.keys(s.courses.es.mem).length).toBeGreaterThanOrEqual(3); expect(s.courses.es.likes.pace).toBe(1)
})
test('the skill check needs real answers, saves your place, and counts only what you got right', async ({ page }) => {
  await noSpeech(page)
  await page.goto('./')
  await page.getByRole('button', { name: "Let's go" }).click(); await page.getByRole('button', { name: 'French' }).click()
  await page.getByRole('button', { name: 'Skip' }).click(); await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: /I know some/ }).click()
  await axe(page, 'check intro'); await page.getByRole('button', { name: 'Start', exact: true }).click()
  const known = async () => Object.keys((await saved(page)).courses.fr.mem).length
  for (let i = 0; i < 4; i++) { await expect(page.locator('.opts')).toHaveCount(0); await answer(page, 'fr', i !== 1, true) }
  expect(await known()).toBe(3)
  await axe(page, 'check question'); await page.getByRole('button', { name: 'Save and exit' }).click()
  await page.reload(); await page.getByRole('button', { name: /Skill check/ }).click(); await page.getByRole('button', { name: 'Continue' }).click()
  for (let i = 0; i < 5; i++) await answer(page, 'fr', false, true)
  await expect(page.getByText(/You know 3 of \d+ here/)).toBeVisible(); await axe(page, 'check topic'); expect(await known()).toBe(3)
  await page.getByRole('button', { name: 'Next topic' }).click()
  for (let i = 0; i < 5; i++) await answer(page, 'fr', false, true)
  await page.getByRole('button', { name: 'Start learning' }).click()
  await page.locator('.start').click(); await expect(page.locator('.stage')).toBeVisible()
})
test('saying "I know this" asks you to prove it', async ({ page }) => {
  await begin(page); await page.locator('.start').click()
  const word = async () => { while (!(await page.locator('.intro').count())) await answer(page, 'es'); await page.getByRole('button', { name: 'I know this' }).click(); await expect(page.locator('.field, .pool')).toBeVisible() }
  await word(); await answer(page, 'es', true, true)
  const mem = Object.values((await saved(page)).courses.es.mem) as any[]
  expect(mem.filter(m => m.stability === 30).length).toBe(1)
  await word(); await answer(page, 'es', false, true)
  expect((Object.values((await saved(page)).courses.es.mem) as any[]).filter(m => m.stability === 30).length).toBe(1)
})
for (const [base, target] of [['en', 'ja'], ['es', 'en'], ['en', 'ar'], ['ar', 'fr'], ['hi', 'ko'], ['zh', 'de'], ['de', 'zh'], ['pt', 'hi'], ['ja', 'it'], ['ko', 'pt'], ['fr', 'es']]) {
  test(`two full sessions work, ${base} to ${target}`, async ({ page }) => {
    await begin(page, base, target)
    for (let k = 0; k < 2; k++) { await page.locator('.start').click(); await playSession(page, target, i => i % 5 === 2); await page.locator('.summary > .btn').click() }
    expect(await page.evaluate(() => document.documentElement.dir)).toBe(base === 'ar' ? 'rtl' : 'ltr')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  })
}
test('a struggling learner gets a session that still ends', async ({ page }) => { await begin(page); await page.locator('.start').click(); await playSession(page, 'es', () => true); await expect(page.locator('.summary h1')).toHaveText(/Tough one/) })
test('"I can\'t speak now" removes speaking for the rest of the session', async ({ page }) => {
  await begin(page, 'en', 'es', { minutes: 10 }); await page.locator('.start').click()
  await page.getByRole('button', { name: "Can't talk?" }).click(); await page.getByRole('button', { name: "I can't speak now" }).click()
  expect(await playSession(page, 'es')).not.toContain('speak')
})
/** A learner whose speaking is so weak that the coach nearly always picks it. */
const speaking = async (page: Page) => {
  await begin(page); await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('talkoon')!); s.courses.es.skills.speak = { r: -8, n: 9 }; localStorage.setItem('talkoon', JSON.stringify(s)) }); await page.reload()
  await page.locator('.start').click(); for (let i = 0; i < 40; i++) { if (await page.locator('.stage .speak').count()) return; if (await page.locator('.summary').count()) { await page.locator('.summary > .btn').click(); await page.locator('.start').click() } await answer(page, 'es'); await page.waitForTimeout(60) } throw new Error('no speaking came up')
}
test('speech checking: a right answer passes', async ({ page }) => { await fakeSpeech(page, 'right'); await speaking(page); await page.locator('.mic').click(); await expect(page.locator('.verdict.ok')).toBeVisible() })
test('speech checking: wrong words are shown and you can move on', async ({ page }) => { await fakeSpeech(page, 'wrong'); await speaking(page); for (let i = 0; i < 2; i++) { await page.locator('.mic').click(); await expect(page.locator('.heard .miss').first()).toBeVisible(); await page.waitForTimeout(120) } await page.getByRole('button', { name: 'I said it right' }).click(); await expect(page.locator('.verdict.ok')).toBeVisible() })
test('speech checking: a blocked microphone is explained and skippable', async ({ page }) => { await fakeSpeech(page, 'denied'); await speaking(page); await page.locator('.mic').click(); await expect(page.getByText(/can't use your microphone/)).toBeVisible(); await page.getByRole('button', { name: 'Practise later' }).click(); await expect(page.locator('.stage .mic.on')).toHaveCount(0) })
test('follow a conversation, then take part in it', async ({ page }) => {
  await begin(page); await page.goto('./#/story/cafe')
  while (!(await page.getByRole('button', { name: 'True' }).count())) await page.locator('.foot .btn.main').click()
  await page.getByRole('button', { name: 'True' }).click(); await page.getByRole('button', { name: 'False' }).click()
  await page.getByRole('button', { name: 'Role play' }).click()
  for (let i = 0; i < 20 && !(await page.getByRole('button', { name: 'Done' }).count()); i++) {
    if (await page.locator('.turn').count()) { const tap = page.getByRole('button', { name: 'Tap instead' }); if (await tap.count()) await tap.click(); await page.locator('.turn .opt').first().click(); await page.locator('.turn .btn.main').click() } else await page.locator('.foot .btn.main').click()
  }
  await page.getByRole('button', { name: 'Done' }).click()
  const c = (await saved(page)).courses.es; expect(c.stories.cafe).toBeGreaterThan(0); expect(c.talks.cafe).toBeGreaterThan(0)
})
test('learn letters, open a unit, and use the coach\'s suggestion', async ({ page }) => {
  await begin(page, 'en', 'ko'); await page.locator('.tip[data-kind="script"]').click(); await playSession(page, 'ko'); await page.locator('.summary > .btn').click()
  await page.goto('./#/unit/food'); await page.getByRole('button', { name: 'Learn this' }).click(); await playSession(page, 'ko')
  expect(Object.keys((await saved(page)).courses.ko.mem).some(k => k.startsWith('food.'))).toBe(true)
})
test('switching language keeps both, backup and restore round-trips, erase clears', async ({ page }) => {
  await begin(page); await page.locator('.start').click(); await playSession(page, 'es'); await page.goto('./#/you')
  const dl = page.waitForEvent('download'); await page.getByRole('button', { name: 'Save a backup' }).click(); const file = await (await dl).path()
  const before = Object.keys((await saved(page)).courses.es.mem).length
  await page.getByRole('button', { name: /Add a language/ }).click(); await page.getByRole('button', { name: 'Italian' }).click(); await page.getByRole('button', { name: /I'm new/ }).click(); await expect(page.locator('.page.today')).toBeVisible()
  expect(Object.keys((await saved(page)).courses)).toEqual(['es', 'it'])
  await page.goto('./#/you'); await page.getByRole('button', { name: 'Erase everything' }).click(); await page.locator('dialog .danger').click(); await expect(page.locator('.welcome')).toBeVisible()
  await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"nope":1}') }); await expect(page.getByText("isn't a Talkoon backup")).toBeVisible()
  await page.locator('input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: readFileSync(file) }); await expect(page.locator('.page.today')).toBeVisible()
  await expect.poll(async () => Object.keys((await saved(page)).courses.es?.mem ?? {}).length).toBe(before)
})
test('a damaged save never crashes the app', async ({ page }) => { await page.addInitScript(() => localStorage.setItem('talkoon', '{"v":1,"settings":')); await page.goto('./'); await expect(page.locator('.welcome')).toBeVisible(); expect(await page.evaluate(() => localStorage.getItem('talkoon-unreadable'))).toContain('settings') })
test('works with the keyboard alone @wide', async ({ page }) => {
  await begin(page); await page.locator('.start').focus(); await page.keyboard.press('Enter')
  // Two new words in a row: each screen must put the focus on its own button.
  for (let i = 0; i < 2; i++) {
    await page.waitForSelector('.stage:not(#pressed) .intro'); await expect(page.locator('.foot .btn.main')).toBeFocused()
    await page.locator('.stage').evaluate(e => { e.id = 'pressed' }); await page.keyboard.press('Enter')
  }
  await page.waitForSelector('.stage .opts'); await page.waitForTimeout(150); await page.keyboard.press('1'); await expect(page.locator('.verdict .btn.main')).toBeFocused()
})
test('works with no internet after the first visit', async ({ page, context }) => {
  await begin(page); await page.evaluate(async () => { await navigator.serviceWorker.ready }); await page.waitForTimeout(1500); await page.reload(); await page.waitForSelector('.page.today')
  await context.setOffline(true); await page.reload(); await expect(page.locator('.page.today')).toBeVisible()
  await page.locator('.start').click(); await playSession(page, 'es')
})
for (const theme of ['light', 'dark']) test(`accessible in ${theme} @wide`, async ({ page }) => {
  await page.goto('./'); await axe(page, 'welcome')
  await begin(page, 'en', 'ja', { theme }); await page.reload()
  for (const h of ['today', 'explore', 'unit/cafe', 'story/cafe', 'talk/cafe', 'progress', 'you', 'add']) { await page.goto(`./#/${h}`); await axe(page, h) }
  await page.goto('./#/today'); await page.locator('.start').click()
  const seen = new Set<string>()
  for (let i = 0; i < 40 && !(await page.locator('.summary').count()); i++) {
    const what = await page.locator('.stage .prompt').textContent()
    if (!seen.has(what!)) { seen.add(what!); await axe(page, what!) }
    const opt = page.locator(`.stage .opt${i % 2 ? '[data-right]' : ':not([data-right])'}`)
    if (!seen.has(`v${i % 2}`) && (await page.locator('.stage > .ex .opts').count())) { seen.add(`v${i % 2}`); await opt.first().click(); await axe(page, 'verdict'); await page.locator('.verdict .btn.main').click() } else await answer(page, 'ja')
    await page.waitForTimeout(60)
  }
  await page.waitForSelector('.summary'); await axe(page, 'summary')
})
test('restoring over existing progress asks first', async ({ page }) => {
  await begin(page); await page.goto('./#/you')
  await page.locator('input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ v: 1, settings: { base: 'en', active: 'it', minutes: 15 }, courses: { it: { mem: {}, days: {}, skills: {} } } })) })
  await page.locator('dialog .btn').first().click(); expect((await saved(page)).settings.active).toBe('es')
  await page.locator('input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ v: 1, settings: { base: 'en', active: 'it', minutes: 15 }, courses: { it: { mem: {}, days: {}, skills: {} } } })) })
  await page.locator('dialog .danger').click(); expect((await saved(page)).settings.active).toBe('it')
})
test('sentences keep the spaces between their words', async ({ page }) => {
  await begin(page); await page.goto('./#/unit/greet'); await page.waitForSelector('.list .target')
  const gaps = await page.locator('.list .target').evaluateAll(els => els.flatMap(e => { const t = [...e.querySelectorAll('.tok')]; return t.slice(1).map((x, i) => { const a = t[i].getBoundingClientRect(), b = x.getBoundingClientRect(); return Math.abs(a.top - b.top) < 2 ? b.left - a.right : 9 }) }))
  expect(gaps.length).toBeGreaterThan(5); expect(Math.min(...gaps)).toBeGreaterThan(2)
})
test('voices play, at both speeds, in every language', async ({ page }) => {
  await page.addInitScript(() => { const w = window as any, play = HTMLMediaElement.prototype.play; w.heard = []; HTMLMediaElement.prototype.play = function () { this.addEventListener('ended', () => w.heard.push([this.duration, this.playbackRate])); return play.call(this) } })
  for (const l of ['en', 'es', 'fr', 'de', 'it', 'pt', 'ja', 'ko', 'zh', 'ar', 'hi']) {
    await begin(page, l === 'en' ? 'es' : 'en', l); await page.evaluate(([b, l]) => { const s = JSON.parse(localStorage.getItem('talkoon')!); s.settings.base = b; s.settings.active = l; s.settings.slow = false; s.courses[l] = Object.values(s.courses)[0]; localStorage.setItem('talkoon', JSON.stringify(s)) }, [l === 'en' ? 'es' : 'en', l])
    await page.reload(); await page.evaluate(() => { location.hash = '/unit/greet' }); await page.waitForSelector('.list .target')
    await page.evaluate(() => { (window as any).heard = [] })
    await page.getByRole('button', { name: l === 'en' ? 'Escuchar' : 'Play', exact: true }).first().click()
    await page.waitForFunction(() => (window as any).heard.some((h: number[]) => h[0] > 0.2 && h[1] === 1), null, { timeout: 8000 })
    await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('talkoon')!); s.settings.slow = true; localStorage.setItem('talkoon', JSON.stringify(s)) }); await page.reload(); await page.locator('.start').or(page.locator('.list .target')).first().waitFor()
    await page.evaluate(() => { location.hash = '/today' }); await page.locator('.start').click(); await page.waitForSelector('.intro')
    await page.waitForFunction(() => (window as any).heard.some((h: number[]) => h[1] === 0.7), null, { timeout: 8000 })
  }
})
test('you can search for a phrase, star it, and your next session teaches it', async ({ page }) => {
  await noSpeech(page); await begin(page); await page.goto('./#/explore'); await page.getByRole('searchbox').fill('water')
  const star = page.locator('.star').first(); await star.click(); await expect(star).toHaveAttribute('aria-pressed', 'true')
  await axe(page, 'search'); const id = (await saved(page)).courses.es.saved[0]; expect(id).toBeTruthy()
  await page.getByRole('searchbox').fill('zzqx'); await expect(page.getByText('Nothing found')).toBeVisible()
  await page.getByRole('searchbox').fill(''); await expect(page.locator('details summary')).toContainText('1')
  await page.goto('./#/today'); await page.locator('.start').click(); await expect(page.locator('.intro .target.big')).toContainText(/agua/i)
})
test('hands-free practice asks, waits, answers and moves on by itself', async ({ page }) => {
  await begin(page); await page.goto('./#/today'); await page.getByRole('button', { name: /Hands-free/ }).click()
  await page.getByRole('button', { name: 'Start', exact: true }).click(); await expect(page.getByText('Your turn')).toBeVisible()
  await expect(page.locator('.listen .answer .target')).toBeVisible({ timeout: 9000 }); await axe(page, 'hands-free')
  await expect(page.locator('.listen .bar')).not.toHaveAttribute('aria-valuenow', '0', { timeout: 12000 })
  await page.getByRole('button', { name: 'Pause' }).click()
  expect(Object.values((await saved(page)).courses.es.days as Record<string, number[]>)[0][1]).toBeGreaterThan(0)
})
test('voices saved for offline are enough for hands-free practice', async ({ page, context }) => {
  await begin(page); await page.goto('./#/you'); await page.evaluate(() => navigator.serviceWorker.ready); await page.reload()
  await page.getByRole('button', { name: 'Download voices' }).click(); await expect(page.getByText('Ready offline')).toBeVisible({ timeout: 20000 })
  await context.setOffline(true); await page.reload(); await page.goto('./#/listen')
  await page.getByRole('button', { name: 'Start', exact: true }).click(); await expect(page.locator('.listen .answer .target')).toBeVisible({ timeout: 9000 })
  await context.setOffline(false)
})
