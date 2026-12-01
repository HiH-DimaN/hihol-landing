import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const root = new URL('../', import.meta.url)
const read = (path) => readFile(new URL(path, root), 'utf8')

const TOPICS = [
  ['ceny', 5],
  ['dogovor', 5],
  ['ai-rag', 13],
  ['crm', 6],
  ['mini-app', 4],
  ['golos', 4],
  ['dannye', 4],
  ['start', 5],
]

const text = (html) => html.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim()

function sections(html) {
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'))
  return [...main.matchAll(/<section[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/section>/g)]
    .map(([, id, body]) => ({
      id,
      heading: text(body.match(/<h2[^>]*>([\s\S]*?)<\/h2>/)?.[1] ?? ''),
      questions: [...body.matchAll(/<details[^>]*>\s*<summary[^>]*>([\s\S]*?)<\/summary>/g)].map(
        ([, summary]) => text(summary.replace(/<span[^>]*aria-hidden[^>]*>[\s\S]*?<\/span>/g, '')),
      ),
      answers: [...body.matchAll(/<\/summary>([\s\S]*?)<\/details>/g)].map(([, answer]) => text(answer)),
    }))
}

test('/ai/faq ships 46 questions in 8 topic sections in the agreed order', async () => {
  const found = sections(await read('out/ai/faq.html')).filter((s) => s.questions.length > 0)

  assert.deepEqual(
    found.map((s) => [s.id, s.questions.length]),
    TOPICS,
  )
  for (const s of found) assert.ok(s.heading, `${s.id}: section needs an h2 heading`)

  const all = found.flatMap((s) => s.questions)
  assert.equal(all.length, 46)
  assert.equal(new Set(all).size, 46, 'questions must not repeat')
  for (const q of all) assert.ok(q.length > 5, `empty question summary: ${JSON.stringify(q)}`)
  for (const s of found) {
    s.answers.forEach((a, i) => assert.ok(a.length > 20, `${s.id}: empty answer to ${JSON.stringify(s.questions[i])}`))
  }
})

test('/ai/faq links every topic from both the desktop TOC and the phone chip row', async () => {
  const html = await read('out/ai/faq.html')
  const navs = Object.fromEntries(
    [...html.matchAll(/<nav[^>]*aria-label="([^"]+)"[^>]*>([\s\S]*?)<\/nav>/g)].map(([, label, body]) => [label, body]),
  )
  for (const label of ['Темы вопросов', 'Оглавление']) {
    assert.ok(navs[label], `missing nav "${label}"`)
    for (const [slug] of TOPICS) {
      assert.match(navs[label], new RegExp(`href="#${slug}"`), `${label}: no link to #${slug}`)
    }
  }
  const counts = [...navs['Оглавление'].matchAll(/href="#([^"]+)"[\s\S]*?<\/span>\s*<span[^>]*>(\d+)<\/span>/g)].map(
    ([, slug, n]) => [slug, Number(n)],
  )
  assert.deepEqual(counts, TOPICS, 'desktop TOC counts must match the sections')
})

test('/ai/faq drops retired tariff questions and the one already on /ai', async () => {
  const questions = sections(await read('out/ai/faq.html')).flatMap((s) => s.questions)
  for (const q of questions) {
    assert.doesNotMatch(q, /\b(Start|Plus|Pro)\b/, `retired tariff question: ${q}`)
    assert.notEqual(q, 'Кому принадлежит код?')
  }
})

test('/ai/faq has its own SEO metadata modelled on /ai', async () => {
  const html = await read('out/ai/faq.html')
  const title = text(html.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '')
  const aiTitle = text((await read('out/ai.html')).match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '')
  assert.match(title, /Вопросы об AI-автоматизации/)
  assert.notEqual(title, aiTitle)
  assert.match(html, /<link rel="canonical" href="https:\/\/hihol\.ru\/ai\/faq"/)
  assert.match(html, /<meta property="og:url" content="https:\/\/hihol\.ru\/ai\/faq"/)
  assert.match(html, /<meta name="description" content="[^"]{50,}"/)
  assert.match(html, /<h1[^>]*>Вопросы об AI-автоматизации<\/h1>/)
})

test('/ai/faq ends with the same intake CTA as /ai', async () => {
  const html = await read('out/ai/faq.html')
  const cta = html.match(/<section[^>]*id="contacts-ai"[^>]*>([\s\S]*?)<\/section>/)?.[1]
  assert.ok(cta, 'missing the final CTA section #contacts-ai')
  assert.match(cta, /href="\/ai-diagnostika[^"]*"/, 'the final CTA must link to the intake form')
})

const PRICE = /(?:от\s+\d+|\d+\s*[–-]\s*\d+)\s+тыс\.\s*₽/gi
const prices = (s) =>
  [...s.replace(/\s+/g, ' ').matchAll(PRICE)].map(([p]) => p.toLowerCase().replace(/\s*[–-]\s*/, '–'))

test('/ai/faq answers quote only prices from the offer cards on /ai', async () => {
  // The reference is the price cards (#solutions, #pricing-ai), not the whole page:
  // the short FAQ on /ai could otherwise vouch for a stale price.
  const ai = await read('out/ai.html')
  const cards = ['solutions', 'pricing-ai'].map((id) => {
    const body = ai.match(new RegExp(`<section[^>]*\\bid="${id}"[^>]*>([\\s\\S]*?)<\\/section>`))?.[1]
    assert.ok(body, `missing section #${id} on /ai`)
    return text(body)
  })
  const aiPrices = new Set(prices(cards.join(' ')))
  assert.ok(aiPrices.size > 0, 'no prices found in the /ai offer cards')

  const found = sections(await read('out/ai/faq.html'))
  const ceny = found.find((s) => s.id === 'ceny')
  assert.ok(ceny && prices(ceny.answers.join(' ')).length > 0, 'the ceny topic must quote prices')
  for (const s of found) {
    s.answers.forEach((a, i) => {
      for (const p of prices(a)) {
        assert.ok(aiPrices.has(p), `${s.id}: «${s.questions[i]}» quotes ${p}, not on /ai (${[...aiPrices].join(', ')})`)
      }
    })
  }
})

test('/ai/faq answers do not mention the retired Start / Plus / Pro tariffs', async () => {
  for (const s of sections(await read('out/ai/faq.html'))) {
    s.answers.forEach((a, i) => {
      assert.doesNotMatch(a, /\b(Start|Plus|Pro)\b/, `${s.id}: «${s.questions[i]}» mentions a retired tariff`)
    })
  }
})

test('/ai/faq prices topic points to the Mini App and voice bot price questions', async () => {
  const html = await read('out/ai/faq.html')
  const ceny = html.match(/<section[^>]*\bid="ceny"[^>]*>([\s\S]*?)<\/section>/)?.[1]
  assert.ok(ceny, 'missing section #ceny')
  const outsideAnswers = ceny.replace(/<details[\s\S]*?<\/details>/g, '')
  assert.match(outsideAnswers, /href="#mini-app"/, 'ceny: no link to #mini-app')
  assert.match(outsideAnswers, /href="#golos"/, 'ceny: no link to #golos')
})

const jsonLd = (html) =>
  [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map(([, body]) => JSON.parse(body))
    .flatMap((schema) => (Array.isArray(schema['@graph']) ? schema['@graph'] : [schema]))

test('/ai links from its FAQ block to /ai/faq', async () => {
  const html = await read('out/ai.html')
  const faqBlock = html.match(/<section[^>]*id="faq-ai"[^>]*>([\s\S]*?)<\/section>/)?.[1]
  assert.ok(faqBlock, 'missing the FAQ block #faq-ai on /ai')
  assert.match(faqBlock, /<a[^>]*href="\/ai\/faq"[^>]*>Все вопросы →<\/a>/)
})

const contentPages = async () => {
  const { readdir } = await import('node:fs/promises')
  return (await readdir(new URL('out/', root), { recursive: true }))
    .filter((name) => name.endsWith('.html') && name !== '404.html' && !name.startsWith('_next/') && !name.startsWith('404/') && !/^google[0-9a-f]+\.html$/.test(name))
    .map((name) => `out/${name}`)
}

test('the shared footer links to /ai/faq as «FAQ» on every content page', async () => {
  const pages = await contentPages()
  assert.ok(pages.length > 10, `expected the whole export, got ${pages.length} pages`)
  for (const page of pages) {
    const footer = (await read(page)).match(/<footer[^>]*>([\s\S]*?)<\/footer>/)?.[1]
    assert.ok(footer, `${page}: no footer`)
    assert.match(footer, /<a[^>]*href="\/ai\/faq"[^>]*>FAQ<\/a>/, `${page}: footer has no FAQ link`)
  }
})

test('/ai/faq FAQPage JSON-LD lists exactly the visible questions, once each', async () => {
  const html = await read('out/ai/faq.html')
  const visible = sections(html).flatMap((s) => s.questions)
  const faqPages = jsonLd(html).filter((schema) => schema['@type'] === 'FAQPage')
  assert.equal(faqPages.length, 1, 'expected exactly one FAQPage schema')
  const names = faqPages[0].mainEntity.map((entity) => entity.name)
  assert.deepEqual(names, visible)
  assert.equal(new Set(names).size, names.length, 'FAQPage questions must not repeat')
  // Each schema answer is the one shown under the same question.
  const squash = (s) => s.replace(/\s+/g, ' ').trim()
  const shown = sections(html).flatMap((s) => s.questions.map((q, i) => [q, squash(s.answers[i])]))
  assert.deepEqual(faqPages[0].mainEntity.map((e) => [e.name, squash(e.acceptedAnswer?.text ?? '')]), shown)
})

test('/ai/faq has a BreadcrumbList AI-решения → FAQ', async () => {
  const crumbs = jsonLd(await read('out/ai/faq.html')).filter((schema) => schema['@type'] === 'BreadcrumbList')
  assert.equal(crumbs.length, 1)
  assert.deepEqual(
    crumbs[0].itemListElement.map((item) => [item.position, item.name, item.item]),
    [
      [1, 'AI-решения', 'https://hihol.ru/ai'],
      [2, 'FAQ', 'https://hihol.ru/ai/faq'],
    ],
  )
})

test('sitemap lists /ai/faq', async () => {
  const sitemap = await read('out/sitemap.xml')
  assert.match(sitemap, /<loc>https:\/\/hihol\.ru\/ai\/faq<\/loc>/)
})
