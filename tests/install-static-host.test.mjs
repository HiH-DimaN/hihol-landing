// The installer run against a stand-in root folder: system commands are stubs that log their calls.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const project = fileURLToPath(new URL('../', import.meta.url))

// curl answers from the published folder, like Caddy would, unless the case breaks the server.
const CURL = `#!/bin/bash
out=; url=
while [ $# -gt 0 ]; do case "$1" in -o) out=$2; shift;; -m) shift;; http*) url=$1;; esac; shift; done
case "$url" in
  *8480/) f="$HIHOL_TEST_ROOT/srv/hihol-landing/index.html";;
  *8480/ai) f="$HIHOL_TEST_ROOT/srv/hihol-landing/ai.html";;
  http://127.0.0.1/) echo 'hihol.ru: server is reachable'; exit 0;;
  *) [ -z "$out" ] || : > "$out"; exit 0;;
esac
[ -z "$BROKEN" ] || ! grep -q "$BROKEN" "$f" || exit 22
cat "$f" > "\${out:-/dev/stdout}"
`

function machine(t, { caddy = false, owned = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'install-static-host-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const root = join(dir, 'root')
  const bin = join(dir, 'bin')
  const repo = join(dir, 'repo')
  for (const path of [bin, join(root, 'srv'), join(root, 'etc/caddy'), join(root, 'etc/apt/sources.list.d'), join(root, 'usr/share/keyrings'), join(repo, 'out')]) mkdirSync(path, { recursive: true })
  cpSync(join(project, 'deploy'), join(repo, 'deploy'), { recursive: true })
  const stub = (name, body) => { writeFileSync(join(bin, name), body); chmodSync(join(bin, name), 0o755) }
  const log = (name, more = '') => `#!/bin/bash\necho "${name} $*" >> "${dir}/log"\n${more}`
  const caddyStub = log('caddy', '[ -z "$BAD_CONFIG" ] || exit 1')
  stub('id', '#!/bin/bash\necho 0\n')
  stub('curl', CURL)
  stub('ss', '#!/bin/bash\necho "$PORTS"\n')
  stub('gpg', '#!/bin/bash\ncat >/dev/null\nwhile [ "$1" != -o ]; do shift; done\n: > "$2"\n')
  stub('sleep', '#!/bin/bash\n')
  stub('ufw', log('ufw', '[ "$1" != status ] || echo "Status: active"'))
  for (const name of ['systemctl', 'journalctl', 'chown']) stub(name, log(name))
  writeFileSync(join(dir, 'caddy-stub'), caddyStub)
  stub('apt-get', log('apt-get', `[[ "$*" != *" caddy" ]] || install -m 755 "${dir}/caddy-stub" "${bin}/caddy"`))
  if (caddy) stub('caddy', caddyStub)
  if (owned) writeFileSync(join(root, 'etc/caddy/.hihol-landing'), '')
  const site = join(root, 'srv/hihol-landing')
  return {
    root, repo, site,
    config: join(root, 'etc/caddy/Caddyfile'),
    build: (text) => { for (const name of ['index', 'ai']) writeFileSync(join(repo, `out/${name}.html`), text) },
    shown: (folder = site) => readFileSync(join(folder, 'index.html'), 'utf8'),
    calls: () => (existsSync(join(dir, 'log')) ? readFileSync(join(dir, 'log'), 'utf8') : ''),
    run: (args = [], env = {}) => spawnSync('/bin/bash', [join(repo, 'deploy/install-static-host.sh'), ...args], {
      encoding: 'utf8',
      env: { PATH: `${bin}:/usr/bin:/bin`, HIHOL_TEST_ROOT: root, PORTS: '', BROKEN: '', BAD_CONFIG: '', ...env },
    }),
  }
}

test('first run installs Caddy, publishes the site and opens only 80 and 443', (t) => {
  const m = machine(t)
  m.build('A')
  const r = m.run()
  assert.equal(r.status, 0, r.stderr)
  assert.equal(m.shown(), 'A')
  assert.match(r.stdout, /http:\/\/82\.23\.250\.23\//)
  assert.deepEqual(m.calls().match(/^ufw allow .*$/gm), ['ufw allow 80/tcp', 'ufw allow 443/tcp'])
  assert.match(readFileSync(join(m.root, 'etc/systemd/system/caddy.service.d/hihol-landing.conf'), 'utf8'), /ProtectHome=yes/)
})

test('an update keeps the previous version and --rollback swaps them', (t) => {
  const m = machine(t)
  for (const text of ['A', 'B']) { m.build(text); assert.equal(m.run().status, 0) }
  assert.equal(m.shown(), 'B')
  assert.equal(m.shown(`${m.site}.previous`), 'A')
  assert.equal(m.run(['--rollback']).status, 0)
  assert.equal(m.shown(), 'A')
  assert.equal(m.shown(`${m.site}.previous`), 'B')
})

test('a version Caddy cannot serve is replaced by the working one, twice in a row', (t) => {
  const m = machine(t)
  m.build('A')
  assert.equal(m.run().status, 0)
  writeFileSync(m.config, 'old config')
  m.build('B')
  for (let i = 0; i < 2; i += 1) {
    const r = m.run([], { BROKEN: 'B' })
    assert.equal(r.status, 1)
    assert.doesNotMatch(r.stdout, /ГОТОВО/)
    assert.equal(m.shown(), 'A')
    assert.equal(readFileSync(m.config, 'utf8'), 'old config')
  }
})

test('refusals leave everything as it was', (t) => {
  const foreign = machine(t, { caddy: true })
  writeFileSync(foreign.config, 'another site')
  foreign.build('A')
  assert.match(foreign.run().stderr, /поставленный не для hihol\.ru/)
  assert.equal(readFileSync(foreign.config, 'utf8'), 'another site')
  assert.equal(foreign.calls(), '')

  const m = machine(t, { caddy: true, owned: true })
  m.build('A')
  assert.equal(m.run().status, 0)
  m.build('B')
  assert.match(m.run([], { PORTS: 'LISTEN 0.0.0.0:80 users:(("nginx",pid=1))' }).stderr, /заняты другой программой/)
  assert.match(m.run([], { BAD_CONFIG: '1' }).stderr, /настройки Caddy с ошибкой/)
  assert.match(m.run(['--rollback']).stderr, /предыдущей версии нет/)
  m.build('<form>')
  assert.match(m.run().stderr, /есть форма/)
  m.build('B')
  symlinkSync('/etc/hostname', join(m.repo, 'out/link'))
  assert.match(m.run().stderr, /только обычные файлы/)
  assert.equal(m.shown(), 'A')
})
