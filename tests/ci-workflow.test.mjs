import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const yaml = createRequire(import.meta.url)('js-yaml')
const workflow = yaml.load(read('.github/workflows/ci.yml'))
const steps = Object.values(workflow.jobs).flatMap((job) => job.steps)

test('CI runs on every pull request and on pushes to main', () => {
  assert.ok('pull_request' in workflow.on)
  assert.equal(workflow.on.pull_request?.branches, undefined, 'PRs into any branch must be checked')
  assert.deepEqual(workflow.on.push.branches, ['main'])
})

test('a failing step fails the job, and pushes to main are never cancelled', () => {
  for (const [name, job] of Object.entries(workflow.jobs)) {
    assert.ok(!job['continue-on-error'], `${name}: continue-on-error hides failures`)
    for (const s of job.steps) assert.ok(!s['continue-on-error'], `${name}: step ${s.run ?? s.uses} has continue-on-error`)
  }
  assert.match(String(workflow.concurrency['cancel-in-progress']), /github\.event_name == 'pull_request'/)
})

test('CI uses the Node major from the Dockerfile and caches npm', () => {
  const dockerMajor = read('Dockerfile').match(/FROM node:(\d+)/)[1]
  const setup = steps.find((s) => s.uses?.startsWith('actions/setup-node'))
  assert.equal(String(setup.with['node-version']), dockerMajor)
  assert.equal(setup.with.cache, 'npm')
})

test('CI installs, lints, builds, runs the node tests and then the browser checks against out/', () => {
  const commands = steps.filter((s) => s.run).map((s) => s.run.trim())
  const order = [
    /^npm ci\b/,
    /^npm run lint$/,
    /^npm run build$/,
    /^node --test tests\/\*\.test\.mjs$/,
    /^npx playwright install --with-deps chromium$/,
    /^node tests\/run-browser-checks\.cjs$/,
  ].map((re) => commands.findIndex((c) => re.test(c)))
  assert.ok(order.every((i) => i >= 0), `missing step in ${JSON.stringify(commands)}`)
  assert.deepEqual([...order].sort((a, b) => a - b), order)
})

test('the browser check runner serves out/ and runs every browser check', () => {
  const runner = read('tests/run-browser-checks.cjs')
  assert.match(runner, /static-server\.cjs/)
  assert.match(runner, /TARGET_URL/)
  const checks = readdirSync(new URL('../tests/', import.meta.url)).filter((f) => /(^|-)browser-check\.cjs$/.test(f))
  assert.equal(checks.length, 3)
  for (const check of checks) assert.match(runner, new RegExp(check.replaceAll('.', '\\.')), `${check} is not run`)
})

test('CLAUDE.md names the CI workflow next to the tests', () => {
  assert.match(read('CLAUDE.md').split('## Карта сайта')[1].split('\n## ')[0], /`\.github\/workflows\/ci\.yml`/)
})
