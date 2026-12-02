import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, copyFileSync, cpSync, symlinkSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
const tempDir = (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'hihol-hook-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

// A throwaway repo with the project's lint/type configs, node_modules and the hook installed via prepare.
const fixtureRepo = (t) => {
  const dir = tempDir(t)
  git(dir, 'init', '-q')
  for (const f of ['.eslintrc.json', 'tsconfig.json']) copyFileSync(join(root, f), join(dir, f))
  symlinkSync(join(root, 'node_modules'), join(dir, 'node_modules'), 'dir')
  cpSync(join(root, '.githooks'), join(dir, '.githooks'), { recursive: true })
  execFileSync('sh', ['-c', pkg.scripts.prepare], { cwd: dir })
  mkdirSync(join(dir, 'app'))
  return dir
}
const runCommit = (dir) =>
  spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'x'], { cwd: dir, encoding: 'utf8' })
const commit = (dir, file, source) => {
  writeFileSync(join(dir, file), source)
  git(dir, 'add', file)
  return runCommit(dir)
}
const BAD_LINT = 'export const Bad = () => <div className="bg-[var(--x)]/50" />\n'

test('npm install points git at the hooks folder, and does not fail outside a git checkout (Docker deps stage)', (t) => {
  const repo = fixtureRepo(t)
  assert.equal(git(repo, 'config', 'core.hooksPath'), '.githooks')
  const plain = tempDir(t)
  assert.equal(spawnSync('sh', ['-c', pkg.scripts.prepare], { cwd: plain }).status, 0)
})

test('npm install warns but does not fail when git cannot set the hooks path', (t) => {
  const repo = fixtureRepo(t)
  git(repo, 'config', '--unset', 'core.hooksPath')
  writeFileSync(join(repo, '.git/config.lock'), '')
  const result = spawnSync('sh', ['-c', pkg.scripts.prepare], { cwd: repo, encoding: 'utf8' })
  assert.equal(result.status, 0)
  assert.match(result.stderr, /core\.hooksPath/)
})

test('the hook rejects a commit with a lint error in a changed file and explains why', (t) => {
  const repo = fixtureRepo(t)
  const res = commit(repo, 'app/Bad.tsx', BAD_LINT)
  assert.notEqual(res.status, 0)
  assert.match(res.stderr, /ESLint/)
  assert.match(res.stderr, /app\/Bad\.tsx/)
  assert.match(res.stderr, /--no-verify/)
  assert.throws(() => git(repo, 'rev-parse', 'HEAD'), 'nothing must be committed')
})

test('the hook lints files with non-ASCII names', (t) => {
  const repo = fixtureRepo(t)
  const res = commit(repo, 'app/цена.tsx', BAD_LINT)
  assert.notEqual(res.status, 0)
  assert.match(res.stderr, /app\/цена\.tsx/)
})

test('the hook lints the staged content, not the working copy', (t) => {
  const repo = fixtureRepo(t)
  writeFileSync(join(repo, 'app/Bad.tsx'), BAD_LINT)
  git(repo, 'add', 'app/Bad.tsx')
  writeFileSync(join(repo, 'app/Bad.tsx'), 'export const Bad = () => <div />\n')
  const res = runCommit(repo)
  assert.notEqual(res.status, 0)
  assert.match(res.stderr, /ESLint/)
})

test('a TypeScript config outside the lint folders still triggers the type check', (t) => {
  const repo = fixtureRepo(t)
  const res = commit(repo, 'tailwind.config.ts', 'const n: number = "строка"\nexport default n\n')
  assert.notEqual(res.status, 0)
  assert.match(res.stderr, /TS2322/)
})

test('the hook rejects a commit with a type error', (t) => {
  const repo = fixtureRepo(t)
  const res = commit(repo, 'app/types.ts', 'export const n: number = "строка"\n')
  assert.notEqual(res.status, 0)
  assert.match(res.stderr, /tsc/)
  assert.match(res.stderr, /TS2322/)
})

test('a clean commit passes, and --no-verify skips the hook', (t) => {
  const repo = fixtureRepo(t)
  assert.equal(commit(repo, 'app/ok.ts', 'export const ok = 1\n').status, 0)
  writeFileSync(join(repo, 'app/types.ts'), 'export const n: number = "строка"\n')
  git(repo, 'add', 'app/types.ts')
  git(repo, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--no-verify', '-m', 'y')
})

test('CLAUDE.md says what the pre-commit hook does', () => {
  const line = readFileSync(join(root, 'CLAUDE.md'), 'utf8').split('\n').find((l) => l.includes('.githooks/pre-commit'))
  assert.ok(line, 'CLAUDE.md mentions .githooks/pre-commit')
  const sentence = line.slice(line.indexOf('.githooks/pre-commit')).split(/\.\s/)[0]
  for (const check of [/ESLint/, /tsc/, /--no-verify/]) assert.match(sentence, check)
})
