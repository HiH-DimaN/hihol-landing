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
})

test('/ai/faq links every topic from the table of contents', async () => {
  const html = await read('out/ai/faq.html')
  for (const [slug] of TOPICS) {
    assert.match(html, new RegExp(`href="#${slug}"`), `no TOC link to #${slug}`)
  }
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
  assert.match(html, /id="contacts-ai"/)
  assert.match(html, /href="\/ai-diagnostika[^"]*"/)
})
