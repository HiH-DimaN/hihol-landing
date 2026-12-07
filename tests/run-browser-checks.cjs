// Serves the static export (out/) on a free port and runs every browser check against it.
// Run after `npm run build`. Screenshots go to EVIDENCE_ROOT (default browser-evidence/).
const { spawn } = require('node:child_process')
const { existsSync } = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
const checks = [
  { script: 'trade-home-browser-check.cjs', route: '/' },
  { script: 'browser-check.cjs', route: '/audit-152-fz' },
  { script: 'ai-browser-check.cjs', route: '/ai' },
  { script: 'ai-intake-browser-check.cjs', route: '/ai-diagnostika?src=browser&ctx=ai-crm' },
]

// The server binds PORT=0 itself, so no other process can take the port between
// picking it and listening on it; the bound port is read from its startup line.
function startServer(outDir, env) {
  return new Promise((resolve, reject) => {
    const server = spawn(process.execPath, [path.join(__dirname, 'static-server.cjs')], {
      cwd: root,
      env: { ...env, PORT: '0', STATIC_ROOT: outDir },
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
      const match = output.match(/Static test server: http:\/\/[^\s:]+:(\d+)/)
      if (match) {
        clearTimeout(timer)
        resolve({ server, port: Number(match[1]) })
      }
    })
  })
}

function runCheck(execPath, file, env) {
  return new Promise((resolve) => {
    const child = spawn(execPath, [file], { cwd: root, env, stdio: 'inherit' })
    // A check that cannot even start (ENOENT, EAGAIN…) is a failure, not a crash
    // that would skip stopping the static server.
    child.once('error', (error) => {
      console.error(`could not start ${file}: ${error.message}`)
      resolve(`error ${error.code || error.message}`)
    })
    child.once('exit', (code, signal) => resolve(code ?? signal ?? 2))
  })
}

async function main({
  checks: list = checks,
  checksDir = __dirname,
  outDir = path.join(root, 'out'),
  evidenceRoot = path.resolve(process.env.EVIDENCE_ROOT || path.join(root, 'browser-evidence')),
  env = process.env,
  execPath = process.execPath,
} = {}) {
  if (!existsSync(path.join(outDir, 'index.html'))) {
    console.error('out/index.html not found: run `npm run build` first')
    return 2
  }
  const { server, port } = await startServer(outDir, env)
  const failed = []
  try {
    for (const { script, route } of list) {
      const name = script.replace(/\.cjs$/, '')
      console.log(`\n=== ${script} → ${route}`)
      const code = await runCheck(execPath, path.join(checksDir, script), {
        ...env,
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

module.exports = { checks, main }

if (require.main === module) {
  main().then((code) => process.exit(code), (error) => {
    console.error(error.stack || error)
    process.exit(2)
  })
}
