import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve(new URL('..', import.meta.url).pathname)
const doc = readFileSync(path.join(root, 'CLAUDE.md'), 'utf8')
const siteMap = doc.split('## Карта сайта')[1]?.split('\n## ')[0] ?? ''

function routes(dir = 'app', prefix = '') {
  return readdirSync(path.join(root, dir), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => {
      const route = `${prefix}/${entry.name}`
      const own = existsSync(path.join(root, dir, entry.name, 'page.tsx')) ? [route] : []
      return [...own, ...routes(`${dir}/${entry.name}`, route)]
    })
}

test('CLAUDE.md maps every route under app/', () => {
  assert.ok(existsSync(path.join(root, 'app/page.tsx')))
  for (const route of routes()) {
    assert.ok(siteMap.includes(`\`${route}\``), `CLAUDE.md must mention route ${route}`)
  }
})

test('every file path CLAUDE.md points to exists', () => {
  const paths = [...siteMap.matchAll(/`((?:app|tests|backend|public|docs|deploy)\/[^`*\s]+)`/g)].map((m) => m[1])
  assert.ok(paths.length > 10, 'CLAUDE.md should point to concrete files')
  for (const p of paths) {
    assert.ok(existsSync(path.join(root, p)), `CLAUDE.md points to missing path ${p}`)
  }
})

test('CLAUDE.md drops the stale status table and session log', () => {
  assert.doesNotMatch(doc, /## Статус реализации/)
  assert.doesNotMatch(doc, /## Лог сессий/)
})
