// Вызывается из .githooks/pre-commit. Проверяет содержимое индекса, а не рабочей копии:
// ESLint читает подготовленную версию каждого файла (git show :path), так что исправление
// без повторного `git add` не протащит ошибку в коммит.
import { execFileSync, spawn } from 'node:child_process'
import { ESLint } from 'eslint'

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 << 20 })

// -z: имена без кавычек и экранирования (кириллица, пробелы).
const staged = git('diff', '--cached', '--name-only', '-z', '--diff-filter=ACMR').split('\0').filter(Boolean)

// Те же папки, что проверяет `npm run lint` (next lint): tests/ содержит фикстуры с запрещёнными строками.
const lintable = staged.filter((f) => /^(app|pages|components|lib|src)\//.test(f) && /\.(js|jsx|ts|tsx|mjs|cjs)$/.test(f))
// Проверка типов — на любой TypeScript в коммите, включая корневые конфиги вроде tailwind.config.ts.
const hasTs = staged.some((f) => /\.tsx?$/.test(f))

if (lintable.length === 0 && !hasTs) process.exit(0)

// tsc проверяет проект целиком (типы межфайловые) и идёт параллельно с ESLint.
const tsc = hasTs
  ? new Promise((resolve) => {
      const p = spawn('node_modules/.bin/tsc', ['--noEmit', '-p', '.'], { stdio: ['ignore', 'pipe', 'pipe'] })
      let out = ''
      p.stdout.on('data', (d) => (out += d))
      p.stderr.on('data', (d) => (out += d))
      p.on('close', (code) => resolve({ ok: code === 0, out }))
    })
  : Promise.resolve({ ok: true, out: '' })

let lintFailed = false
let lintOut = ''
if (lintable.length > 0) {
  const eslint = new ESLint()
  const results = []
  for (const filePath of lintable) {
    const source = git('show', `:${filePath}`)
    results.push(...(await eslint.lintText(source, { filePath })))
  }
  lintFailed = results.some((r) => r.errorCount > 0)
  lintOut = (await eslint.loadFormatter('stylish')).format(results)
}

const types = await tsc
if (lintFailed) {
  console.error('pre-commit: ESLint нашёл ошибки в подготовленных файлах:')
  console.error(lintOut)
}
if (!types.ok) {
  console.error('pre-commit: проверка типов (tsc --noEmit) не прошла:')
  console.error(types.out)
}
if (lintFailed || !types.ok) {
  console.error('pre-commit: коммит отклонён. Исправьте ошибки выше или, если нужно, git commit --no-verify.')
  process.exit(1)
}
