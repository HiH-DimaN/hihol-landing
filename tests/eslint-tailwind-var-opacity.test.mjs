import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { createRequire } from 'node:module'

const root = fileURLToPath(new URL('../', import.meta.url))
const { ESLint } = createRequire(import.meta.url)('eslint')
const eslint = new ESLint({ cwd: root })
const filePath = path.join(root, 'app/components/__lint_probe__.tsx')

async function lintClassName(source) {
  const [result] = await eslint.lintText(`export const X = () => ${source}\n`, { filePath })
  return result.messages.filter((m) => m.ruleId === 'no-restricted-syntax')
}

test('opacity on a CSS-variable colour is a lint error that names the replacement', async () => {
  for (const source of [
    '<div className="bg-[var(--bg)]/95" />',
    '<div className="p-2 border-[var(--accent)]/40" />',
    '<div className={`p-2 ${1 ? "a" : "b"} bg-[var(--danger)]/15`} />',
    '<div className={1 ? "bg-[color:var(--bg)]/50" : ""} />',
  ]) {
    const messages = await lintClassName(source)
    assert.equal(messages.length, 1, `expected an error for ${source}`)
    assert.equal(messages[0].severity, 2)
    assert.match(messages[0].message, /color-mix/)
  }
})

test('a CSS-variable colour without opacity, or opacity on a palette colour, passes', async () => {
  for (const source of [
    '<div className="bg-[var(--bg)]" />',
    '<div className="bg-cyan-500/40 border-[#fff]/10" />',
    '<div className="bg-[color:color-mix(in_srgb,var(--bg)_95%,transparent)]" />',
  ]) {
    assert.deepEqual(await lintClassName(source), [], `unexpected error for ${source}`)
  }
})

test('the rule also catches the class string kept in a constant', async () => {
  const [result] = await eslint.lintText(
    'const panel = "rounded bg-[var(--bg)]/95"\nexport const X = () => <div className={panel} />\n',
    { filePath },
  )
  assert.equal(result.messages.filter((m) => m.ruleId === 'no-restricted-syntax').length, 1)
})
