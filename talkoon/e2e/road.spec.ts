import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { answer, begin, lang, playSession, road } from './play'

const problems = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => { const l: string[] = []; problems.set(page, l); page.on('pageerror', e => l.push(e.message)) })
test.afterEach(({ page }) => { expect(problems.get(page)).toEqual([]) })
const saved = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem('talkoon')!).courses.es)
const axe = async (p: Page, what: string) => { await p.waitForTimeout(350); const r = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze(); expect(r.violations.map(v => `${what}: ${v.id} ${v.nodes.map(n => n.target).join(' | ')}`)).toEqual([]) }
/** Ends every recording at once, so tests don't wait for stories to finish. */
const hush = (p: Page) => p.addInitScript(() => { HTMLMediaElement.prototype.play = function () { setTimeout(() => this.dispatchEvent(new Event('ended')), 5); return Promise.resolve() } })
const steps = (p: Page) => p.locator('.plan-list .tip').evaluateAll(b => b.map(x => [(x as HTMLElement).dataset.step, x.textContent!.includes('Done')]))

test('a whole first day: the app names each next step until the plan is done', async ({ page }) => {
  await hush(page); await begin(page, 'en', 'es', { minutes: 15 }); await axe(page, 'plan')
  const plan = await steps(page); expect(plan[0]).toEqual(['lesson', false]); expect(plan.length).toBeGreaterThan(1)
  await page.locator('.start').click(); await playSession(page, 'es')
  for (const [kind] of plan.slice(1)) {
    await expect(page.locator('.nextstep')).toContainText('left today'); await page.locator('.nextstep .main').click(); await expect(page.locator('.nextstep')).toHaveCount(0)
    if (kind === 'chat') await chat(page); else if (kind === 'tale') await tale(page); else if (kind === 'talk') await talk(page); else throw new Error(`unplanned ${kind}`)
  }
  await expect(page.getByText("That's everything for today!")).toBeVisible(); await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByRole('heading', { name: 'You finished today!' })).toBeVisible(); expect((await steps(page)).every(s => s[1])).toBe(true)
  await page.reload(); await expect(page.getByRole('heading', { name: 'You finished today!' })).toBeVisible()
})
async function talk(page: Page) {
  for (let i = 0; i < 12 && !(await page.locator('.nextstep').count()); i++) {
    if (await page.locator('.turn').count()) { if (!(await page.locator('.turn .opts').count())) await page.getByRole('button', { name: 'tap' }).click(); await page.locator('.turn .opt').first().click(); await page.locator('.turn .btn.main').click() } else await page.locator('.foot .btn.main').click()
  }
}
async function chat(page: Page) {
  const id = page.url().split('/').pop()!, turns = road().road[id].chat.turns
  await page.getByRole('button', { name: 'Start' }).click()
  for (const t of turns) { await page.locator('#say').fill(lang('es').items[t.m].v[0]); await page.getByRole('button', { name: 'Send' }).click(); await expect(page.locator('#say')).toHaveCount(t === turns.at(-1) ? 0 : 1); if (t !== turns.at(-1)) await expect(page.locator('#say')).toHaveValue(''); else break; if (await page.getByText('full sentence').count()) await page.getByRole('button', { name: 'Send' }).click() }
  await expect(page.getByText('You held a whole conversation.')).toBeVisible(); await expect(page.getByRole('button', { name: 'Show the words' })).toHaveCount(0)
}
async function tale(page: Page) {
  const id = page.url().split('/').pop()!, r = road().road[id]
  await page.getByRole('button', { name: 'Listen', exact: true }).click(); await expect(page.getByText('How was it?')).toBeVisible({ timeout: 15000 })
  await page.getByRole('button', { name: /ready for the questions/ }).click()
  for (const q of r.qs) { await page.locator('.opt').filter({ hasText: new RegExp(`^${q.a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }).click(); await expect(page.getByText('✅ Right.')).toBeVisible(); await page.getByRole('button', { name: 'Continue' }).click() }
  await expect(page.getByText('2 of 2 right.')).toBeVisible()
}
test('chatting: help, English, short answers and mistakes are all handled', async ({ page }) => {
  await hush(page); await begin(page); await page.goto('./#/chat/people'); await axe(page, 'chat start'); await page.getByRole('button', { name: 'Start' }).click()
  const send = async (s: string) => { await page.locator('#say').fill(s); await page.locator('#say').press('Enter') }
  await send(''); await expect(page.getByText('Short is fine')).toBeVisible()
  await send('I like my friend'); await expect(page.getByText('looks like English')).toBeVisible(); await expect(page.locator('.bubble.B')).toHaveCount(0)
  await page.getByRole('button', { name: 'Help me' }).click(); await expect(page.getByText('Start like this')).toBeVisible(); await page.getByRole('button', { name: 'Show me an answer' }).click(); await axe(page, 'chat with help')
  await send('Mi padres son muy amables'); await expect(page.locator('.slip')).toContainText('mis padres'); await expect(page.locator('.bubble.A')).toHaveCount(3); await axe(page, 'chat with a fix')
  await send('Alta'); await expect(page.getByText('full sentence')).toBeVisible(); await send('Alta'); await expect(page.locator('.bubble.B')).toHaveCount(2)
  await send('Vamos al cine juntos los sábados'); await expect(page.getByText('Take these with you')).toBeVisible(); await axe(page, 'chat end')
  expect((await saved(page)).road.chat.people).toBe(1)
  await page.goto('./#/today'); await page.goto('./#/chat/people'); await page.getByRole('button', { name: 'Start' }).click(); await expect(page.getByRole('button', { name: 'Show the words' })).toBeVisible()
})
test('chatting by voice puts what you said in the box to check', async ({ page }) => {
  await hush(page); await page.addInitScript(() => { (window as any).hears = 1; (window as any).SpeechRecognition = class { onresult: any; start() { setTimeout(() => this.onresult({ results: [[{ transcript: 'me llamo sam' }]] }), 50) } stop() {} abort() {} } })
  await begin(page); await page.goto('./#/chat/intro'); await page.getByRole('button', { name: 'Start' }).click(); await page.locator('.micsmall').click()
  await expect(page.locator('#say')).toHaveValue('me llamo sam'); await page.getByRole('button', { name: 'Send' }).click(); await expect(page.locator('.bubble.B')).toContainText('me llamo sam')
})
test('a story hides its words until you answer, then reads along', async ({ page }) => {
  await hush(page); await begin(page); await page.goto('./#/tale/trips'); await axe(page, 'story start'); const first = lang('es').items[road().road.trips.story[0]].v[0]
  await expect(page.locator('.tale')).toHaveCount(0); await tale(page); await expect(page.locator('.tale .target').first()).toHaveText(first); await page.getByRole('button', { name: 'Show the English' }).click(); await axe(page, 'story read')
})
test('talking three times counts down and plays back', async ({ page }) => {
  await hush(page); await begin(page); await page.goto('./#/tell/past'); await axe(page, 'tell'); await expect(page.locator('.timer')).toHaveText('1:00')
  for (const s of ['1:00', '0:40', '0:30']) { await expect(page.locator('.timer')).toHaveText(s); await page.getByRole('button', { name: 'Start talking' }).click(); await expect(page.locator('.timer')).not.toHaveText(s, { timeout: 4000 }); await page.getByRole('button', { name: "I'm finished" }).click() }
  await expect(page.getByText('Three rounds done.')).toBeVisible(); await expect(page.getByRole('button', { name: 'Hear the last' })).toBeVisible(); expect((await saved(page)).road.tell.past).toBe(1)
})
test('a verb round marks forms, shows the full set after a miss, and ends', async ({ page }) => {
  await begin(page); await page.goto('./#/verbs'); await axe(page, 'verbs')
  for (let i = 0; i < 10; i++) {
    const [v, line] = [await page.locator('.verb p b').first().textContent(), await page.locator('.verb .target').textContent()], who = ['yo', 'tú', 'ella', 'nosotros', 'ellos'].findIndex(w => line!.includes(` ${w} `))
    await page.locator('.verb input').fill(i === 0 ? 'mal' : road().verbs.find((x: any) => x.v === v).pres[who]); await page.locator('.verb input').press('Enter')
    if (i === 0) { await expect(page.locator('.verdict.no')).toContainText('nosotros'); await axe(page, 'verb miss') } else await expect(page.locator('.verdict.ok')).toBeVisible()
    await page.locator('.verdict .main').click()
  }
  await expect(page.getByRole('heading', { name: '9 of 10' })).toBeVisible(); expect((await saved(page)).road.verbs.pres.length).toBe(10)
})
test('the checkpoint can be passed, and the road shows it', async ({ page }) => {
  test.setTimeout(90000); await hush(page); await begin(page); await page.goto('./#/road'); await axe(page, 'road'); await page.getByRole('button', { name: 'Take the checkpoint' }).first().click(); await page.getByRole('button', { name: 'Start' }).click()
  for (let i = 0; i < 24; i++) { await page.locator('.stage').evaluate(e => { e.id = 'answered' }); await answer(page, 'es', true, true); await page.waitForFunction(() => !document.getElementById('answered')) }
  await expect(page.getByRole('heading', { name: 'You passed!' })).toBeVisible(); await page.getByRole('button', { name: 'Continue' }).click(); await expect(page.getByText(/best (8|9|10)\d?0?%/)).toBeVisible()
  await page.getByRole('button', { name: /^120 min/ }).click(); await page.goto('./#/today'); expect((await steps(page)).map(s => s[0])).toContain('watch')
})
test('outside Spanish adds to your hours, and the AI partner text copies', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']); await begin(page, 'en', 'es', { minutes: 60 }); await page.goto('./#/watch'); await axe(page, 'watch')
  await page.getByRole('button', { name: '30 min' }).click(); await expect(page.getByText('30 minutes added')).toBeVisible(); expect((Object.values((await saved(page)).days)[0] as number[])[0]).toBe(1800)
  await page.goto('./#/partner'); await axe(page, 'partner'); await page.getByRole('button', { name: 'Copy' }).click(); await expect(page.getByText('Copied.')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Spanish conversation partner')
})
test('every story, chat and talk opens', async ({ page }) => {
  await hush(page); await begin(page)
  for (const u of Object.keys(road().road)) for (const k of ['unit', 'tale', 'chat', 'tell']) { await page.evaluate(h => { location.hash = h }, `/${k}/${u}`); await expect(page.locator('main h1')).toHaveCount(1); await expect(page.locator('main h1')).not.toBeEmpty() }
})
test('other courses stay as they were', async ({ page }) => { await begin(page, 'es', 'fr'); await expect(page.locator('.plan-list')).toHaveCount(0); await page.goto('./#/road'); await expect(page.locator('.page.today')).toBeVisible() })
