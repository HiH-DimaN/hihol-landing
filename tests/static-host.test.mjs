// The build without lead forms and the config of the host that serves it.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { leftovers, llmsWithoutForms } from '../scripts/build-static-host.mjs'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('llms.txt without forms names the host country and drops the form promises', () => {
  const text = llmsWithoutForms(read('public/llms.txt'))
  assert.match(text, /Форм заявки и базы заявок на сайте нет/)
  assert.match(text, /на сервере в Германии/)
  assert.doesNotMatch(text, /анкета AI-диагностики|same-origin API|Российской Федерации не более 12 месяцев/)
  assert.match(text, /Яндекс\.Метрика загружается только после выбора/)
})

test('a changed llms.txt stops the build instead of keeping the old promise', () => {
  assert.throws(() => llmsWithoutForms('другой текст'), /не найден фрагмент/)
})

test('a form, the lead API or the Russian storage promise is reported', () => {
  assert.deepEqual(leftovers([['index.html', '<p>ok</p>'], ['robots.txt', 'User-agent: *']]), [])
  for (const page of ['<form>', 'fetch /api/leads', 'размещённые на территории Российской Федерации. Яндекс']) {
    assert.equal(leftovers([['a.html', page]]).length, 1, page)
  }
})

test('the static host keeps the container routes and headers, without the API', () => {
  const container = read('deploy/Caddyfile')
  const host = read('deploy/static-host.Caddyfile')
  const lines = host.split('\n').map((line) => line.trim())
  const kept = container.split('\n').map((line) => line.trim())
    .filter((line) => /^(X-|Strict-|Referrer-|Permissions-|redir \/|@metadata_image|header @|try_files|handle \/healthz|rewrite)/.test(line))
  assert.ok(kept.length >= 10)
  for (const line of kept) assert.ok(lines.includes(line), `static host lost: ${line}`)
  assert.doesNotMatch(host, /reverse_proxy|\/api/)
  assert.match(host, /^\tadmin off$/m)
})
