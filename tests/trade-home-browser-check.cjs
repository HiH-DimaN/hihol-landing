// Browser check of the home page `/` (issue #42): first screen on 360 and 1440 px,
// both hero buttons, prices, Metrika only after consent, the four goals, and the
// short form against a stubbed /api/leads (success and an API failure).
const { mkdirSync } = require('node:fs')
const path = require('node:path')
const { chromium } = require('playwright')

const target = process.env.TARGET_URL || 'http://127.0.0.1:3100/'
const evidenceDir = path.resolve(process.env.EVIDENCE_DIR || '.itd-memory/evidence/browser-trade-home')
const viewports = [
  { name: 'mobile-360', width: 360, height: 800 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'desktop-1440', width: 1440, height: 1000 },
]
const transparentPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64')
const PRICES = ['Бесплатно', '60–90 тыс. ₽', '150–200 тыс. ₽/мес', '120–180 тыс. ₽']
const GOALS = ['trade_tg_hero', 'trade_tg_footer', 'trade_form_submit', 'trade_pdf_download']

function observe(page) {
  const result = { consoleErrors: [], pageErrors: [], metrikaRequests: [], failedResponses: [] }
  page.on('console', (message) => { if (message.type() === 'error') result.consoleErrors.push(message.text()) })
  page.on('pageerror', (error) => result.pageErrors.push(error.message))
  page.on('request', (request) => { if (/mc\.yandex\.(ru|com)/.test(request.url())) result.metrikaRequests.push(request.url()) })
  page.on('response', (response) => {
    if (response.status() >= 400 && !response.url().includes('/api/leads')) result.failedResponses.push(`${response.status()} ${response.url()}`)
  })
  return result
}

async function stub(page, leadsStatus) {
  let payload = null
  await page.route('**/icon?*', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: transparentPng }))
  await page.route(/https:\/\/mc\.yandex\.(?:ru|com)\//, (route) => route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }))
  await page.route('**/api/leads', async (route) => {
    payload = route.request().postDataJSON()
    await route.fulfill(leadsStatus === 200
      ? { status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, id: 202 }) }
      : { status: leadsStatus, contentType: 'application/json', body: '{"detail":"unavailable"}' })
  })
  return () => payload
}

async function inFirstScreen(page, locator) {
  const box = await locator.boundingBox()
  const height = page.viewportSize().height
  return Boolean(box) && box.y >= 0 && box.y + box.height <= height
}

async function clickWithoutNavigation(locator) {
  await locator.evaluate((element) => element.addEventListener('click', (event) => event.preventDefault(), { once: true }))
  await locator.click()
}

async function fillForm(page) {
  await page.locator('#trade-process').fill('Бухгалтер вручную переносит счета поставщиков из почты в 1С и сверяет с заказами.')
  await page.locator('#trade-desired_result').fill('Счета попадают в учёт сами, человек смотрит только расхождения.')
  await page.locator('#trade-name').fill('Ольга')
  await page.locator('#trade-contact').fill('@olga_trade')
  await page.locator('input[name="consent_personal_ui"]').check()
}

async function checkViewport(browser, viewport) {
  const context = await browser.newContext({ viewport })
  const page = await context.newPage()
  const observed = observe(page)
  const submitted = await stub(page, 200)
  const response = await page.goto(target, { waitUntil: 'networkidle', timeout: 60000 })
  const hero = page.locator('#hero')
  const result = {
    viewport: viewport.name,
    status: response?.status() ?? null,
    h1InFirstScreen: await inFirstScreen(page, page.locator('h1')),
    figuresInFirstScreen: await inFirstScreen(page, hero.locator('dl')),
    telegramHref: await hero.locator('a[href*="t.me/dmitry_hihol?text="]').getAttribute('href'),
    pdfHref: await hero.locator('a[href$=".pdf"]').getAttribute('href'),
    metrikaBeforeConsent: observed.metrikaRequests.length,
    ymBeforeConsent: await page.evaluate(() => typeof window.ym),
    horizontalOverflow: await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1),
  }
  const howText = await page.locator('#how').innerText()
  result.pricesVisible = PRICES.every((price) => howText.includes(price))
  const pdf = await page.request.get(new URL(result.pdfHref, target).href)
  result.pdfStatus = pdf.status()
  result.pdfIsPdf = (await pdf.body()).subarray(0, 5).toString() === '%PDF-'

  mkdirSync(evidenceDir, { recursive: true })
  result.screenshot = path.join(evidenceDir, `trade-home-${viewport.name}.png`)
  await page.screenshot({ path: result.screenshot })

  await page.getByRole('button', { name: /принять/i }).click()
  await page.waitForTimeout(1200)
  result.metrikaAfterConsent = observed.metrikaRequests.length
  await page.evaluate(() => {
    window.__goals = []
    window.ym = (...args) => window.__goals.push(args[2])
  })
  await clickWithoutNavigation(hero.locator('a[href*="t.me"]'))
  await clickWithoutNavigation(hero.locator('a[href$=".pdf"]'))
  await clickWithoutNavigation(page.locator('#contact a[href*="t.me"]').first())
  await fillForm(page)
  await page.getByRole('button', { name: 'Отправить заявку' }).click()
  await page.getByText('заявка №202').waitFor({ timeout: 10000 })
  result.goals = await page.evaluate(() => window.__goals)
  result.missingGoals = GOALS.filter((goal) => !result.goals.includes(goal))
  result.payload = submitted()
  await context.close()
  return { ...result, ...observed }
}

async function checkFailure(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await context.newPage()
  const observed = observe(page)
  await stub(page, 503)
  await page.goto(target, { waitUntil: 'networkidle', timeout: 60000 })
  await page.getByRole('button', { name: 'Только необходимые' }).click()
  await fillForm(page)
  await page.getByRole('button', { name: 'Отправить заявку' }).click()
  const alert = page.locator('#contact div[role="alert"]')
  await alert.waitFor({ timeout: 10000 })
  const result = {
    alert: await alert.innerText(),
    telegramFallback: await alert.locator('a[href*="t.me/dmitry_hihol"]').count(),
    keptProcess: await page.locator('#trade-process').inputValue(),
    metrikaRequests: observed.metrikaRequests.length,
    pageErrors: observed.pageErrors,
  }
  await context.close()
  return result
}

// A throwing analytics call after a saved lead must still show the lead number, not an error.
async function checkAnalyticsFailure(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await context.newPage()
  const observed = observe(page)
  await stub(page, 200)
  await page.goto(target, { waitUntil: 'networkidle', timeout: 60000 })
  await page.getByRole('button', { name: 'Только необходимые' }).click()
  await page.evaluate(() => {
    window.ym = () => {
      throw new Error('ym is broken')
    }
  })
  await fillForm(page)
  await page.getByRole('button', { name: 'Отправить заявку' }).click()
  const success = await page.getByText('заявка №202').waitFor({ timeout: 10000 }).then(() => true, () => false)
  const result = {
    success,
    alerts: await page.locator('#contact div[role="alert"]').count(),
    pageErrors: observed.pageErrors,
  }
  await context.close()
  return result
}

function viewportBlocked(item) {
  const payload = item.payload || {}
  return [
    item.status !== 200,
    !item.h1InFirstScreen,
    !item.figuresInFirstScreen,
    !item.telegramHref,
    item.pdfHref !== '/case_trade_automation_hihol.pdf',
    item.pdfStatus !== 200 || !item.pdfIsPdf,
    !item.pricesVisible,
    item.metrikaBeforeConsent !== 0,
    item.ymBeforeConsent !== 'undefined',
    item.metrikaAfterConsent < 1,
    item.missingGoals.length > 0,
    payload.source !== 'trade-home',
    payload.frequency !== 'пока не знаю' || payload.time_spent !== 'пока не знаю' || payload.budget !== 'пока не знаю',
    payload.consent_personal !== true,
    item.horizontalOverflow,
    item.pageErrors.length > 0,
    item.consoleErrors.length > 0,
    item.failedResponses.length > 0,
  ].some(Boolean)
}

function failureBlocked(item) {
  return [
    !item.alert.includes('Ответы остались в форме'),
    item.telegramFallback !== 1,
    !item.keptProcess.startsWith('Бухгалтер вручную'),
    item.metrikaRequests !== 0,
    item.pageErrors.length > 0,
  ].some(Boolean)
}

async function run() {
  const browser = await chromium.launch({ headless: true, ...(process.env.PW_EXECUTABLE_PATH ? { executablePath: process.env.PW_EXECUTABLE_PATH } : {}) })
  const results = []
  for (const viewport of viewports) results.push(await checkViewport(browser, viewport))
  const failure = await checkFailure(browser)
  const analyticsFailure = await checkAnalyticsFailure(browser)
  await browser.close()
  console.log(JSON.stringify({ target, results, failure, analyticsFailure }, null, 2))
  const analyticsBlocked = !analyticsFailure.success || analyticsFailure.alerts !== 0 || analyticsFailure.pageErrors.length > 0
  process.exit(results.some(viewportBlocked) || failureBlocked(failure) || analyticsBlocked ? 1 : 0)
}

run().catch((error) => {
  console.error(error.stack || error)
  process.exit(2)
})
