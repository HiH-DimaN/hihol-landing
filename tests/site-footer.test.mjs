import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

test('footer copyright uses the current year from getFullYear(), not a literal', async () => {
  const footer = await read('app/components/SiteFooter.tsx')

  assert.match(footer, /new Date\(\)\.getFullYear\(\)/)
  assert.match(footer, /©\s*\{[^}]*\}\s*HIHOL/)
  assert.doesNotMatch(footer, /©\s*20\d\d/)
  assert.doesNotMatch(footer, /\b20\d\d\b/)
})

test('footer copyright is rendered in the shared muted block for every variant and direction', async () => {
  const footer = await read('app/components/SiteFooter.tsx')
  const bottom = footer.slice(footer.indexOf('{copy.note}') - 200)

  assert.match(bottom, /\$\{s\.muted\}/)
  assert.match(bottom, /©/)
  assert.doesNotMatch(footer, /variant === '(?:light|dark)'[^\n]*©/)
  assert.doesNotMatch(footer, /direction === '\w+'[^\n]*©/)
})
