import assert from 'node:assert/strict'
import test from 'node:test'

import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

// CI runs Node 20 (the Dockerfile's major), which cannot import .ts: transpile the module first.
const ts = createRequire(import.meta.url)('typescript')
const source = readFileSync(new URL('../app/lib/faqToc.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
const compiled = join(mkdtempSync(join(tmpdir(), 'faq-toc-')), 'faqToc.mjs')
writeFileSync(compiled, outputText)
const { currentTopicSlug } = await import(pathToFileURL(compiled).href)

// Section tops in px relative to the viewport, as getBoundingClientRect().top reports them.
const at = (...tops) => ['ceny', 'dogovor', 'ai-rag', 'crm'].map((slug, i) => ({ slug, top: tops[i] }))
const LINE = 120

test('nothing is current while the reader is still above the first topic', () => {
  assert.equal(currentTopicSlug(at(400, 1400, 2400, 3400), LINE, false), null)
})

test('the current topic is the last one whose heading has passed the reading line', () => {
  assert.equal(currentTopicSlug(at(96, 1100, 2100, 3100), LINE, false), 'ceny')
  assert.equal(currentTopicSlug(at(-900, 300, 1300, 2300), LINE, false), 'ceny')
  assert.equal(currentTopicSlug(at(-1900, -600, 110, 1100), LINE, false), 'ai-rag')
})

test('a topic reached by its anchor link is current right away', () => {
  // scroll-mt-24 puts an anchored section 96px below the top.
  assert.equal(currentTopicSlug(at(-2900, -1900, -900, 96), LINE, false), 'crm')
})

test('at the bottom of the page the last topic is current even if it cannot reach the line', () => {
  assert.equal(currentTopicSlug(at(-2900, -1900, -900, 400), LINE, true), 'crm')
})
