// Home page `/` sells automation to trade companies (issue #42); 152-FZ lives at /audit-152-fz.
// Tests on out/ need `npm run build` first.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { extractText } from 'unpdf'

const root = process.cwd()
const read = (p) => readFileSync(path.join(root, p), 'utf8')
const out = (p) => {
  const file = path.join(root, 'out', p)
  assert.ok(existsSync(file), `missing build artifact out/${p}: run npm run build`)
  return readFileSync(file, 'utf8')
}

function jsonLd(html) {
  return [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)]
    .map((match) => JSON.parse(match[1]))
    .flatMap((schema) => (Array.isArray(schema['@graph']) ? schema['@graph'] : [schema]))
}

const canonical = (html) => html.match(/<link rel="canonical" href="([^"]*)"/)?.[1]

// Visible text plus attribute values, without scripts' JSON payload noise from Next.
const pageText = (html) => html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, (tag) => (tag.includes('application/ld+json') ? tag : ''))

test('home page sells automation for trade companies with open prices', () => {
  const html = out('index.html')
  const hero = html.match(/<section[^>]*id="hero"[^>]*>(.*?)<\/section>/s)?.[1]
  assert.ok(hero)
  for (const text of [
    'Сокращаю ручной ввод счетов и заказов. Сам внедряю ИИ и проверяю результат с вашей командой. Пилот на одном процессе за 2 недели.',
    '29,5 тыс.',
    '32,0%',
    '62,9%',
    'Торговая группа: закупка за рубежом, несколько юрлиц, продажи на маркетплейсах, более 20 тыс. заказов в месяц',
  ]) assert.ok(hero.includes(text), `hero misses: ${text}`)
  assert.match(hero, /<a [^>]*href="https:\/\/t\.me\/dmitry_hihol\?text=[^"]+"[^>]*>(?:<[^>]+>)*Разобрать мой процесс в Telegram(?:<\/span>)?<\/a>/)
  assert.match(hero, /<a [^>]*href="\/case_trade_automation_hihol\.pdf"[^>]*>Скачать кейс \(PDF\)<\/a>/)
  assert.match(hero, /<h1[^>]*>Автоматизация закупок и учёта для торговых компаний<\/h1>/)
  for (const text of [
    'Разбор процесса',
    'Бесплатно',
    '30 минут',
    '60–90 тыс. ₽',
    '150–200 тыс. ₽/мес',
    'помесячно, минимум 3 месяца',
    '120–180 тыс. ₽',
    'Что входит в постоянную разработку',
    'каждый месяц — следующий процесс в работу или доработка сделанного',
    'реакция на сбой — в течение рабочего дня',
    'после первых 3 месяцев можно выйти с уведомлением за 30 дней',
  ]) assert.ok(html.includes(text), `home page misses: ${text}`)
  assert.match(html, /href="https:\/\/t\.me\/dmitry_hihol\?text=[^"]+"/)
  assert.match(html, /href="\/case_trade_automation_hihol\.pdf"/)
  assert.equal(canonical(html), 'https://hihol.ru')
})

test('home sections follow the agreed order', () => {
  const html = out('index.html')
  const ids = ['hero', 'pains', 'case', 'how', 'retainer', 'author', 'faq', 'contact']
  const positions = ids.map((id) => html.indexOf(`id="${id}"`))
  positions.forEach((pos, i) => assert.ok(pos > 0, `section #${ids[i]} missing`))
  assert.deepEqual([...positions].sort((a, b) => a - b), positions)
})

test('home main menu no longer links AI and niche pages; the footer does', () => {
  const html = out('index.html')
  const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'))
  assert.doesNotMatch(header, /href="\/ai/)
  assert.doesNotMatch(header, /href="\/b2b-automation"/)
  const footer = html.slice(html.indexOf('<footer'), html.indexOf('</footer>'))
  assert.match(footer, /Другие услуги/)
  for (const href of ['/ai', '/audit-152-fz', '/b2b-automation', '/voice-bot']) {
    assert.match(footer, new RegExp(`href="${href}"`), `footer misses ${href}`)
  }
})

test('home JSON-LD offers every step with its price range', () => {
  const services = jsonLd(out('index.html')).filter((s) => s['@type'] === 'Service')
  assert.equal(services.length, 1)
  const offers = Object.fromEntries(services[0].offers.map((o) => [o.name, o]))
  assert.equal(offers['Разбор процесса'].price, '0')
  const range = (name) => [offers[name].priceSpecification.minPrice, offers[name].priceSpecification.maxPrice]
  assert.deepEqual(range('Пилот на одном процессе'), [60000, 90000])
  assert.deepEqual(range('Постоянная разработка'), [150000, 200000])
  assert.deepEqual(range('Разовый проект'), [120000, 180000])
})

test('152-FZ audit moved to /audit-152-fz with its metadata and schema', () => {
  const html = out('audit-152-fz.html')
  assert.equal(canonical(html), 'https://hihol.ru/audit-152-fz')
  const services = jsonLd(html).filter((s) => s['@type'] === 'Service')
  assert.equal(services.length, 1)
  assert.equal(services[0].serviceType, 'Аудит сайта на соответствие 152-ФЗ')
  assert.equal(services[0]['@id'], 'https://hihol.ru/audit-152-fz#service-152fz')
})

test('every "Проверка 152-ФЗ" link points to /audit-152-fz', () => {
  const pages = readdirSync(path.join(root, 'out'), { recursive: true }).filter((n) => n.endsWith('.html'))
  for (const page of pages) {
    const html = out(page)
    for (const match of html.matchAll(/<a [^>]*href="([^"]*)"[^>]*>(?:(?!<\/a>).)*?(?:Проверка 152-ФЗ|>152-ФЗ<)/g)) {
      assert.equal(match[1], '/audit-152-fz', `${page}: 152-ФЗ link goes to ${match[1]}`)
    }
  }
})

test('/avtomatizaciya-ucheta stays but points its canonical to / and leaves the sitemap', () => {
  assert.equal(canonical(out('avtomatizaciya-ucheta.html')), 'https://hihol.ru')
  const sitemap = out('sitemap.xml')
  assert.doesNotMatch(sitemap, /avtomatizaciya-ucheta/)
  assert.match(sitemap, /<loc>https:\/\/hihol\.ru\/audit-152-fz<\/loc>/)
  assert.match(sitemap, /<loc>https:\/\/hihol\.ru<\/loc>|<loc>https:\/\/hihol\.ru\/<\/loc>/)
})

test('no page names the case client region, buy-out wording or exact volumes', () => {
  const banned = [/Европ/i, /европейск/i, /выкуп/i, /22 тыс/i, /27 тыс/i, /22 тысяч/i, /27 тысяч/i]
  const files = readdirSync(path.join(root, 'out'), { recursive: true }).filter((n) => /\.(html|txt|xml)$/.test(n))
  assert.ok(files.length > 10)
  for (const file of files) {
    const text = pageText(out(file))
    for (const word of banned) assert.doesNotMatch(text, word, `out/${file} contains ${word}`)
  }
  for (const source of ['app/lib/nichePages.ts', 'app/lib/aiData.ts', 'app/lib/tradeHomeData.ts', 'scripts/generate_trade_case_pdf.py', 'public/llms.txt']) {
    for (const word of banned) assert.doesNotMatch(read(source), word, `${source} contains ${word}`)
  }
})

test('the niche proof block repeats the agreed case wording and figures', () => {
  const niche = read('app/lib/nichePages.ts')
  assert.match(niche, /TRADE_CASE/)
  const html = out('avtomatizaciya-ucheta.html')
  const start = html.indexOf('Кейс: торговая группа</h2>')
  assert.ok(start > 0, 'proof block heading missing')
  const proof = html.slice(start, html.indexOf('</dl>', start))
  const pairs = [...proof.matchAll(/<dt[^>]*>([^<]*)<\/dt><dd[^>]*>([^<]*)<\/dd>/g)].map((m) => [m[1], m[2]])
  assert.deepEqual(pairs, [
    ['29,5 тыс.', 'счетов распознано за ноябрь'],
    ['32,0%', 'счетов передано в учёт без ручной проверки 1–17 декабря'],
    ['62,9%', 'закупок оформил робот 1–17 декабря'],
  ])
})

test('the downloadable case includes results, implementation and terms on three pages', async () => {
  const pdf = readFileSync(path.join(root, 'public/case_trade_automation_hihol.pdf'))
  const { text } = await extractText(new Uint8Array(pdf))
  assert.equal(text.length, 3)
  const [results, method, offer] = text.map((page) => page.replace(/\s+/g, ' '))
  const { client, figures, note } = agreedCase()
  assert.ok(results.includes(client), 'PDF results miss the client wording')
  assert.ok(results.includes(note), 'PDF results miss the note')
  // The note repeats the percentages, so the cards are checked in their own block.
  const cards = results.slice(results.indexOf('Цифры'), results.indexOf(note))
  for (const [value, label] of figures) assert.ok(cards.includes(`${value} ${label}`), `PDF card misses: ${value} ${label}`)
  assert.ok(method.includes('Поэтому долю таких счетов считаем только среди переданных в учёт.'), 'PDF method misses the base of the share')
  assert.doesNotMatch(results + method, /выкуп|29 473|28 505|15 382/i)
  assert.match(method, /Языковая модель.*Оператор.*Через 14 дней/)
  for (const price of ['60–90 тыс. ₽', 'Аванс 50%', '150–200 тыс. ₽/мес', '120–180 тыс. ₽']) {
    assert.ok(offer.includes(price), `PDF terms miss: ${price}`)
  }
})

test('short form posts to /api/leads with the agreed defaults and goals', () => {
  const form = read('app/components/trade/TradeLeadForm.tsx')
  const data = read('app/lib/tradeHomeData.ts')
  assert.match(form, /fetch\('\/api\/leads'/)
  assert.match(data, /TRADE_LEAD_SOURCE = 'trade-home'/)
  assert.match(data, /TRADE_LEAD_UNKNOWN = 'пока не знаю'/)
  for (const field of ['frequency', 'time_spent', 'budget']) assert.match(form, new RegExp(`${field}: TRADE_LEAD_UNKNOWN`))
  for (const goal of ['trade_tg_hero', 'trade_tg_footer', 'trade_form_submit', 'trade_pdf_download']) assert.match(data, new RegExp(`'${goal}'`))
  // backend accepts the defaults without a schema change: each of the three
  // Literal ranges lists «пока не знаю» (backend/tests/test_leads.py posts the real body)
  const schemas = read('backend/app/schemas.py')
  for (const name of ['Frequency', 'TimeSpent', 'Budget']) {
    const block = schemas.match(new RegExp(`^${name} = Literal\\[([\\s\\S]*?)^\\]`, 'm'))?.[1]
    assert.ok(block, `${name} Literal not found`)
    assert.match(block, /^\s*"пока не знаю",/m, `${name} does not accept «пока не знаю»`)
  }
})

test('llms.txt and the policy describe the new home page', () => {
  const llms = read('public/llms.txt')
  assert.match(llms, /Автоматизация закупок и учёта для торговых компаний: https:\/\/hihol\.ru\//)
  assert.match(llms, /Проверка сайта по 152-ФЗ: https:\/\/hihol\.ru\/audit-152-fz/)
  const policy = read('app/components/PrivacyPolicy.tsx')
  assert.doesNotMatch(policy, /На главной странице аудита форм/)
})

// The case wording is agreed with the client: every surface repeats it verbatim, never a paraphrase.
// Source of truth is TRADE_CASE in app/lib/tradeHomeData.ts.
function agreedCase() {
  const source = read('app/lib/tradeHomeData.ts')
  const client = source.match(/^\s*client: '([^']+)'/m)?.[1]
  const note = source.match(/^\s*note: '([^']+)'/m)?.[1]
  assert.ok(note, 'TRADE_CASE.note not found')
  const figures = [...source.matchAll(/\{ value: '([^']+)', label: '([^']+)' \}/g)].map((m) => [m[1], m[2]])
  assert.ok(client, 'TRADE_CASE.client not found')
  assert.equal(figures.length, 3, 'TRADE_CASE.figures not found')
  return { client, figures, note }
}

const visibleText = (html) => pageText(html).replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&')

test('every surface that shows the case repeats the agreed wording verbatim', () => {
  const { client, figures, note } = agreedCase()
  const surfaces = {
    'public/llms.txt': read('public/llms.txt'),
    'scripts/generate_trade_case_pdf.py': read('scripts/generate_trade_case_pdf.py'),
    'out/index.html': visibleText(out('index.html')),
    'out/avtomatizaciya-ucheta.html': visibleText(out('avtomatizaciya-ucheta.html')),
  }
  for (const [name, text] of Object.entries(surfaces)) {
    assert.ok(text.includes(client), `${name}: client wording differs from TRADE_CASE.client`)
    assert.ok(text.includes(note), `${name}: missing TRADE_CASE.note`)
    for (const [value, label] of figures) {
      assert.ok(text.includes(value), `${name}: missing figure ${value}`)
      assert.ok(text.includes(label), `${name}: missing label «${label}» for ${value}`)
    }
  }
})

// llms.txt: the header, the short description and the trade section; other offers keep their own wording.
const tradeSections = (llms) => [llms.slice(0, llms.indexOf('## Основные страницы')), llms.slice(llms.indexOf('## Автоматизация для торговых компаний'), llms.indexOf('## Аудит сайта по 152-ФЗ'))].join('\n')

// Issue #44: the third step is «Постоянная разработка», sold without hours.
test('trade offer surfaces drop «сопровождение», hours and the old figures', () => {
  const banned = [/сопровожд(?!ение после аудита)/i, /8–10 ч/, /53%/, /август/i]
  const surfaces = {
    'out/index.html': pageText(out('index.html')),
    'out/avtomatizaciya-ucheta.html': pageText(out('avtomatizaciya-ucheta.html')),
    'public/llms.txt (trade sections)': tradeSections(read('public/llms.txt')),
    'scripts/generate_trade_case_pdf.py': read('scripts/generate_trade_case_pdf.py'),
    'app/layout.tsx': read('app/layout.tsx'),
  }
  for (const [name, text] of Object.entries(surfaces)) {
    for (const word of banned) assert.doesNotMatch(text, word, `${name} contains ${word}`)
  }
  assert.match(read('scripts/generate_trade_case_pdf.py'), /Постоянная разработка/)
  const html = out('index.html')
  const caseBlock = html.slice(html.indexOf('id="case"'), html.indexOf('id="how"'))
  assert.ok(caseBlock.includes('Доля автозакупки выросла с 28,3% в сентябре до 54,3% в ноябре и 62,9% за 1–17 декабря 2026 года. За сопоставимый период 1–17 ноября она составляла 54,3%. Без ручной проверки в учёт передано 24,2% счетов в ноябре и 32,0% за 1–17 декабря, остальные проверил человек.'), 'measurement note must sit in #case')
  assert.match(read('public/llms.txt'), /Постоянная разработка — 150–200 тыс\. ₽ в месяц/)
})
