// Runs tests/run-browser-checks.cjs against stand-in checks: each one fetches its
// TARGET_URL from the static server and records what it saw.
import { test } from 'node:test'
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'

const require = createRequire(import.meta.url)
const { main } = require('./run-browser-checks.cjs')

const fakeCheck = `
const fs = require('node:fs')
const path = require('node:path')
const name = path.basename(__filename, '.cjs')
fetch(process.env.TARGET_URL).then(async (res) => {
  fs.writeFileSync(path.join(process.env.RECORD_DIR, name + '.json'), JSON.stringify({
    url: process.env.TARGET_URL, status: res.status, body: await res.text(), evidence: process.env.EVIDENCE_DIR,
  }))
  process.exit(process.env.FAIL_CHECK === name ? 3 : 0)
}, () => process.exit(4))
`

function fixture() {
  const dir = mkdtempSync(path.join(tmpdir(), 'run-browser-checks-'))
  const outDir = path.join(dir, 'out')
  const checksDir = path.join(dir, 'checks')
  const recordDir = path.join(dir, 'records')
  for (const d of [outDir, checksDir, recordDir]) mkdirSync(d)
  writeFileSync(path.join(outDir, 'index.html'), 'home page')
  writeFileSync(path.join(outDir, 'ai.html'), 'ai page')
  const checks = [
    { script: 'first-browser-check.cjs', route: '/' },
    { script: 'second-browser-check.cjs', route: '/ai?src=x' },
  ]
  for (const { script } of checks) writeFileSync(path.join(checksDir, script), fakeCheck)
  const record = (name) => {
    const file = path.join(recordDir, `${name}.json`)
    return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null
  }
  return { dir, outDir, checksDir, recordDir, checks, record }
}

const run = (f, env = {}, extra = {}) => main({
  checks: f.checks,
  checksDir: f.checksDir,
  outDir: f.outDir,
  evidenceRoot: path.join(f.dir, 'evidence'),
  env: { ...process.env, RECORD_DIR: f.recordDir, ...env },
  ...extra,
})

test('every check runs against out/ served at its own TARGET_URL, and the runner passes', async () => {
  const f = fixture()
  assert.equal(await run(f), 0)
  const first = f.record('first-browser-check')
  const second = f.record('second-browser-check')
  assert.match(first.url, /^http:\/\/127\.0\.0\.1:\d+\/$/)
  assert.deepEqual([first.status, first.body], [200, 'home page'])
  assert.match(second.url, /^http:\/\/127\.0\.0\.1:\d+\/ai\?src=x$/)
  assert.deepEqual([second.status, second.body], [200, 'ai page'])
  assert.equal(second.evidence, path.join(f.dir, 'evidence', 'second-browser-check'))
})

for (const failing of ['first-browser-check', 'second-browser-check']) {
  test(`a failing ${failing} fails the runner, and the other checks still run`, async () => {
    const f = fixture()
    assert.equal(await run(f, { FAIL_CHECK: failing }), 1)
    assert.ok(f.record('first-browser-check'))
    assert.ok(f.record('second-browser-check'))
  })
}

test('a check that cannot be spawned fails the runner and the static server is stopped', () => {
  const f = fixture()
  const opts = {
    checks: f.checks,
    checksDir: f.checksDir,
    outDir: f.outDir,
    evidenceRoot: path.join(f.dir, 'evidence'),
    execPath: path.join(f.dir, 'no-such-node'),
  }
  // In a child process: a static server left running would keep it alive past the timeout.
  const script = `require(${JSON.stringify(require.resolve('./run-browser-checks.cjs'))})
    .main(${JSON.stringify(opts)}).then((code) => { process.exitCode = code })`
  const result = spawnSync(process.execPath, ['-e', script], { encoding: 'utf8', timeout: 20000 })
  assert.equal(result.error, undefined, 'runner did not exit: static server left running?')
  assert.equal(result.status, 1, result.stderr)
  assert.match(result.stderr, /could not start .*first-browser-check\.cjs/)
})

test('a missing build is reported instead of starting the checks', async () => {
  const f = fixture()
  assert.equal(await run(f, {}, { outDir: path.join(f.dir, 'missing') }), 2)
  assert.equal(f.record('first-browser-check'), null)
})
