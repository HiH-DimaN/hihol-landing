import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const doc = readFileSync(path.join(root, 'CLAUDE.md'), 'utf8')
const siteMap = doc.split('## Карта сайта')[1]?.split('\n## ')[0] ?? ''

function pageRoutes(dir = 'app', route = '/') {
  const own = existsSync(path.join(root, dir, 'page.tsx')) ? [route] : []
  const nested = readdirSync(path.join(root, dir), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => pageRoutes(`${dir}/${entry.name}`, path.posix.join(route, entry.name)))
  return [...own, ...nested]
}

// Rows of the site-map table: route cell, description, component cell, data cell.
const rows = siteMap
  .split('\n')
  .filter((line) => line.startsWith('| `'))
  .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()))
const filePaths = (cell) => [...cell.matchAll(/`((?:app|tests|backend|public|docs|deploy|\.github)\/[^`*\s]+)`/g)].map((m) => m[1])

test('the site-map table lists exactly the routes under app/', () => {
  const mapped = rows.flatMap(([routeCell]) => [...routeCell.matchAll(/`(\/[^`]*)`/g)].map((m) => m[1]))
  assert.deepEqual([...mapped].sort(), pageRoutes().sort())
})

test('every site-map row points to an existing component and data module', () => {
  assert.ok(rows.length > 0, 'site-map table not found')
  for (const [route, , component, data] of rows) {
    for (const [name, cell] of [['component', component], ['data', data]]) {
      const paths = filePaths(cell ?? '')
      assert.ok(paths.length > 0, `${route}: ${name} cell names no file`)
      for (const p of paths) assert.ok(existsSync(path.join(root, p)), `${route}: missing path ${p}`)
    }
  }
})

test('every file path in the site map exists', () => {
  for (const p of filePaths(siteMap)) {
    assert.ok(existsSync(path.join(root, p)), `CLAUDE.md points to missing path ${p}`)
  }
})

test('CLAUDE.md drops the stale status table and session log', () => {
  assert.doesNotMatch(doc, /## Статус реализации/)
  assert.doesNotMatch(doc, /## Лог сессий/)
})
