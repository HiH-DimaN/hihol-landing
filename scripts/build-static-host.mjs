// Builds the site for a host without the intake database: no lead forms, Telegram and email instead.
// Usage: node scripts/build-static-host.mjs   → out/
import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const LLMS = [
  [
    /^Собственная анкета AI-диагностики собирает .*$/m,
    'Для предварительного разбора посетитель описывает один процесс в Telegram или по почте. Результат — предварительная сценарная карта процесса, возможные точки автоматизации, границы пилота и диапазон бюджета; это не гарантия ROI.',
  ],
  [
    /^- Короткая заявка на главной странице и форма [\s\S]*?^- Telegram получает только техническое уведомление.*$/m,
    '- Форм заявки на сайте нет, данные посетителей сайт не сохраняет. Страницы размещены на сервере в Германии.\n- Посетитель может сам выбрать Telegram, WhatsApp или email.',
  ],
]

export function llmsWithoutForms(text) {
  return LLMS.reduce((result, [from, to]) => {
    if (!from.test(result)) throw new Error(`public/llms.txt: не найден фрагмент ${from}`)
    return result.replace(from, () => to)
  }, text)
}

// What must not reach a page on a host abroad: a form, a call to the lead API, or the promise that data stays in Russia.
// The unused form code stays in the JS bundle: no page renders it, and the host has no /api.
const FORBIDDEN = [
  ['.html', /<form\b/i, 'форма'],
  ['.html', /\/api\/leads/, 'адрес приёма заявок'],
  ['.txt', /\/api\/leads|same-origin API|PostgreSQL на сервере в Российской Федерации/, 'описание форм'],
  ['.html', /на\s+территории Российской Федерации\. Яндекс|данные сохраняются в базе на\s+российском сервере/, 'обещание хранить заявки в России'],
]

export function leftovers(files) {
  return files.flatMap(([name, text]) => FORBIDDEN
    .filter(([ext, pattern]) => name.endsWith(ext) && pattern.test(text))
    .map(([, , what]) => `${name}: ${what}`))
}

function main() {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const build = spawnSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit', env: { ...process.env, NEXT_PUBLIC_LEAD_FORMS: 'off' } })
  if (build.status !== 0) process.exit(build.status ?? 1)
  const out = join(root, 'out')
  const llms = join(out, 'llms.txt')
  writeFileSync(llms, llmsWithoutForms(readFileSync(llms, 'utf8')))
  const names = readdirSync(out, { recursive: true }).filter((name) => /\.(html|txt)$/.test(name))
  const found = leftovers(names.map((name) => [name, readFileSync(join(out, name), 'utf8')]))
  if (found.length > 0) {
    console.error(`Сборка без форм содержит лишнее:\n${found.join('\n')}`)
    process.exit(1)
  }
  console.log(`Сборка без форм готова: ${names.length} файлов проверено`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
