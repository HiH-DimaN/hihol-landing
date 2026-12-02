// Serves the static export (out/) on a free port and runs every browser check against it.
// Run after `npm run build`. Screenshots go to EVIDENCE_ROOT (default browser-evidence/).
const { spawn } = require('node:child_process')
const { existsSync } = require('node:fs')
const { createServer } = require('node:net')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
const outDir = path.join(root, 'out')
const evidenceRoot = path.resolve(process.env.EVIDENCE_ROOT || path.join(root, 'browser-evidence'))
const checks = [
  { script: 'browser-check.cjs', route: '/' },
  { script: 'ai-browser-check.cjs', route: '/ai' },
  { script: 'ai-intake-browser-check.cjs', route: '/ai-diagnostika?src=browser&ctx=ai-crm' },
]

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address()
      probe.close(() => resolve(port))
    })
  })
}

function startServer(port) {
  return new Promise((resolve, reject) => {
    const server = spawn(process.execPath, [path.join(__dirname, 'static-server.cjs')], {
      cwd: root,
      env: { ...process.env, PORT: String(port), STATIC_ROOT: outDir },
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    const timer = setTimeout(() => {
      server.kill()
      reject(new Error('static server did not start within 15 s'))
    }, 15000)
    let output = ''
    server.once('error', reject)
    server.once('exit', (code) => reject(new Error(`static server exited with ${code}`)))
    server.stdout.on('data', (chunk) => {
      process.stdout.write(chunk)
      output += chunk
      if (output.includes('Static test server')) {
        clearTimeout(timer)
        resolve(server)
      }
    })
  })
}

function runCheck(script, env) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(__dirname, script)], { cwd: root, env, stdio: 'inherit' })
    child.once('exit', (code) => resolve(code ?? 2))
  })
}

async function main() {
  if (!existsSync(path.join(outDir, 'index.html'))) {
    console.error('out/index.html not found: run `npm run build` first')
    return 2
  }
  const port = await freePort()
  const server = await startServer(port)
  const failed = []
  try {
    for (const { script, route } of checks) {
      const name = script.replace(/\.cjs$/, '')
      console.log(`\n=== ${script} → ${route}`)
      const code = await runCheck(script, {
        ...process.env,
        TARGET_URL: `http://127.0.0.1:${port}${route}`,
        EVIDENCE_DIR: path.join(evidenceRoot, name),
      })
      if (code !== 0) failed.push(`${script} (exit ${code})`)
    }
  } finally {
    server.removeAllListeners('exit')
    server.kill()
  }
  if (failed.length) console.error(`\nBrowser checks failed: ${failed.join(', ')}`)
  else console.log('\nAll browser checks passed')
  return failed.length ? 1 : 0
}

module.exports = { checks }

if (require.main === module) {
  main().then((code) => process.exit(code), (error) => {
    console.error(error.stack || error)
    process.exit(2)
  })
}
