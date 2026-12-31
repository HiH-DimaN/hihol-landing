// The site built without lead forms: contacts instead of forms on every page that had one.
// Run after `node scripts/build-static-host.mjs`; run-browser-checks.cjs covers the normal build.
const { main } = require('./run-browser-checks.cjs')

const PAGES = ['/', '/ai-diagnostika', '/ai', '/politika-obrabotki-personalnyh-dannyh']
const WITH_CONTACT_CARD = ['/', '/ai-diagnostika']
const WIDTHS = [360, 1280]

async function check() {
  const { chromium } = require('playwright')
  const { mkdirSync } = require('node:fs')
  const dir = process.env.EVIDENCE_DIR
  mkdirSync(dir, { recursive: true })
  const browser = await chromium.launch()
  const problems = []
  for (const width of WIDTHS) {
    for (const route of PAGES) {
      const page = await browser.newPage({ viewport: { width, height: 900 } })
      const say = (text) => problems.push(`${route} ${width}px: ${text}`)
      page.on('pageerror', (error) => say(`ошибка страницы: ${error.message}`))
      page.on('console', (message) => { if (message.type() === 'error') say(`ошибка консоли: ${message.text()}`) })
      await page.goto(new URL(route, process.env.TARGET_URL).href, { waitUntil: 'load' })
      if (await page.locator('form').count()) say('есть форма')
      if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) say('горизонтальная прокрутка')
      if (WITH_CONTACT_CARD.includes(route)) {
        const card = page.locator('div', { has: page.locator('> h2', { hasText: 'Напишите напрямую' }) }).last()
        await card.waitFor({ timeout: 5000 }).catch(() => say('нет карточки с контактами'))
        if (!(await card.locator('a[href^="https://t.me/dmitry_hihol"]').count())) say('нет ссылки на Telegram')
        if (!(await card.locator('a[href^="mailto:"]').count())) say('нет почты')
      }
      await page.screenshot({ path: `${dir}/${width}${route.replace(/\//g, '-')}.png`, fullPage: true })
      await page.close()
    }
  }
  await browser.close()
  if (problems.length) console.error(problems.join('\n'))
  return problems.length ? 1 : 0
}

const run = process.env.TARGET_URL ? check() : main({ checks: [{ script: 'static-host-browser.cjs', route: '/' }] })
run.then((code) => process.exit(code), (error) => {
  console.error(error.stack || error)
  process.exit(2)
})
