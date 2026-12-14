// The full run of the end-to-end suite: preflight, start, seed, checks, stop.
//
//   node dev/e2e/bin/run.mjs [--target stack|laptop] [--release] [--only <prefix>[,<prefix>]] [--keep]
//
// The last line is always `E2E-RESULT: pass=<n> fail=<n> skip=<n> target=<t> profile=<p> seconds=<s>`.
// Exit 0: no check failed and at least one passed. Exit 1: a check failed, the start failed, a guard
// refused the setup, or the run reached its hard limit. Exit 3: advisory, a tool, an image, a build, or
// a credential is missing, or every check skipped. See design.md D3 of change 17.
import { spawn } from 'node:child_process'
import { mkdirSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { OUT_DIR, SUITE_ROOT, stateFile } from '../lib/state.mjs'
import { GuardError } from '../lib/target.mjs'
import { Advisory, printAdvisory, runEnv, start } from './up.mjs'
import { stop } from './down.mjs'

const HELP = `Usage: node dev/e2e/bin/run.mjs [options]

Starts the target, seeds the fixture, runs the check files, and stops the target.

Options:
  --target stack|laptop   stack (default) is the Compose stack on http://localhost:3010.
                          laptop is the laptop stack on http://127.0.0.1:3380, started by the user.
  --release               Run the release profile, the production image, instead of the source profile.
  --only <prefix>[,...]   Run only the check files whose number prefix is listed, such as 00 or 08,09.
  --keep                  Leave the stack running after the run. Stop it with node dev/e2e/bin/down.mjs.
  --help                  Print this text.

Exit codes: 0 pass, 1 fail, 3 advisory.`

// -> 15 minutes, counted from a healthy and seeded target
const HARD_LIMIT_MS = 15 * 60 * 1000

function checkFiles(only) {
  const dir = path.join(SUITE_ROOT, 'checks')
  const all = readdirSync(dir)
    .filter((f) => f.endsWith('.test.mjs'))
    .sort()
  if (!only) return all.map((f) => path.join('checks', f))
  const prefixes = only
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
  return all
    .filter((f) => prefixes.some((p) => f.startsWith(`${p}-`)))
    .map((f) => path.join('checks', f))
}

function parseCounts(text) {
  const count = (name) => Number(text.match(new RegExp(`^ℹ ${name} (\\d+)$`, 'm'))?.[1] ?? 0)
  return {
    pass: count('pass'),
    fail: count('fail') + count('cancelled'),
    skip: count('skipped') + count('todo')
  }
}

function runChecks(files, env, signalBox) {
  mkdirSync(OUT_DIR, { recursive: true })
  const args = [
    '--test',
    '--test-concurrency=1',
    '--test-timeout=180000',
    '--test-reporter=spec',
    '--test-reporter-destination=stdout',
    '--test-reporter=junit',
    `--test-reporter-destination=${path.join(OUT_DIR, 'report.xml')}`,
    ...files
  ]
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, {
      cwd: SUITE_ROOT,
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'inherit']
    })
    signalBox.child = child
    let output = ''
    child.stdout.on('data', (chunk) => {
      output += chunk
      process.stdout.write(chunk)
    })
    const timer = setTimeout(() => {
      signalBox.timedOut = true
      child.kill('SIGTERM')
    }, HARD_LIMIT_MS)
    child.on('exit', (code) => {
      clearTimeout(timer)
      signalBox.child = null
      resolve({ code, output })
    })
  })
}

const { values } = parseArgs({
  options: {
    target: { type: 'string', default: 'stack' },
    release: { type: 'boolean', default: false },
    only: { type: 'string' },
    keep: { type: 'boolean', default: false },
    help: { type: 'boolean', default: false }
  }
})

if (values.help) {
  console.log(HELP)
  process.exit(0)
}

const t0 = Date.now()
const profileName = values.target === 'laptop' ? 'none' : values.release ? 'release' : 'source'
let counts = { pass: 0, fail: 0, skip: 0 }
let ctx = null
let started = null
let stopping = null
const signalBox = { child: null, timedOut: false }

function result() {
  const seconds = Math.round((Date.now() - t0) / 1000)
  console.log(
    `E2E-RESULT: pass=${counts.pass} fail=${counts.fail} skip=${counts.skip} target=${values.target} profile=${profileName} seconds=${seconds}`
  )
}

/** Stops the target once. A second caller, such as a signal during the stop, waits for the first. */
function stopOnce() {
  if (values.keep) return Promise.resolve()
  stopping ??= (async () => {
    const mode = (ctx ?? started)?.mode
    if (!mode || mode === 'laptop') return
    console.info('[e2e] Stopping the target.')
    await stop({ mode })
  })()
  return stopping
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    console.error(`[e2e] ${signal} received.`)
    signalBox.child?.kill('SIGTERM')
    await stopOnce()
    counts.fail = Math.max(counts.fail, 1)
    result()
    process.exit(1)
  })
}

const files = checkFiles(values.only)
if (files.length === 0) {
  console.log(`E2E-ADVISORY: No check file matches --only ${values.only}.`)
  result()
  process.exit(3)
}

let exitCode = 1
try {
  ctx = await start({
    targetName: values.target,
    release: values.release,
    onStarted: (c) => {
      started = c
    }
  })
  const env = { ...runEnv(ctx), E2E_STATE: stateFile() }
  const { output } = await runChecks(files, env, signalBox)
  counts = parseCounts(output)
  if (signalBox.timedOut) {
    console.error(`[e2e] The run reached the hard limit of ${HARD_LIMIT_MS / 60000} minutes.`)
    counts.fail = Math.max(counts.fail, 1)
    exitCode = 1
  } else if (counts.fail > 0) {
    exitCode = 1
  } else if (counts.pass === 0) {
    console.log('E2E-ADVISORY: Every check skipped, so the run proves nothing.')
    exitCode = 3
  } else {
    exitCode = 0
  }
} catch (err) {
  if (err instanceof Advisory) {
    printAdvisory(err)
    exitCode = 3
  } else {
    console.error(`[e2e] ${err instanceof GuardError ? 'Guard refusal: ' : ''}${err.message}`)
    counts.fail = Math.max(counts.fail, 1)
    exitCode = 1
  }
} finally {
  await stopOnce()
  if (values.keep && (ctx ?? started)?.started) {
    console.info('[e2e] The stack keeps running. Stop it with node dev/e2e/bin/down.mjs.')
  }
}
result()
process.exit(exitCode)
