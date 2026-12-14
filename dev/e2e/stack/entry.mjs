// Start of the `wiki` service of the test stack.
//
// The backend packages of the laptop are darwin builds, so the container keeps Linux builds of its own
// in the volume mounted over /repo/backend/node_modules. A stamp in that volume ties it to the lock file
// and to the Node.js version: a missing or different stamp runs `npm ci` before the backend boots.
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

const backend = '/repo/backend'
const stampFile = `${backend}/node_modules/.e2e-stamp`

const stamp = createHash('sha256')
  .update(readFileSync(`${backend}/package-lock.json`))
  .update(process.version)
  .digest('hex')

let current = ''
try {
  current = readFileSync(stampFile, 'utf8').trim()
} catch {
  current = ''
}

if (current === stamp) {
  console.info(`[e2e] The package stamp matches (${stamp.slice(0, 12)}). No install.`)
} else {
  console.info(
    `[e2e] The package stamp is missing or stale. Running npm ci for ${process.version}.`
  )
  const install = spawnSync('npm', ['ci', '--no-audit', '--no-fund', '--cache', '/tmp/npm-cache'], {
    cwd: backend,
    stdio: 'inherit'
  })
  if (install.status !== 0) {
    console.error(`[e2e] npm ci failed with exit code ${install.status}.`)
    process.exit(1)
  }
  writeFileSync(stampFile, `${stamp}\n`)
  console.info(`[e2e] Wrote the new package stamp (${stamp.slice(0, 12)}).`)
}

console.info(`[e2e] Starting the backend on Node.js ${process.version}.`)
const child = spawn('node', ['--no-experimental-webstorage', 'backend'], {
  cwd: '/repo',
  stdio: 'inherit'
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal))
}
child.on('exit', (code, signal) => {
  process.exit(code ?? (signal ? 1 : 0))
})
