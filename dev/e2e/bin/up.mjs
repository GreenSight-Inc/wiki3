// Starts and seeds a target, then leaves it running.
//
//   node dev/e2e/bin/up.mjs [--target stack|laptop] [--release]
//
// After it, one check file runs with `node --test dev/e2e/checks/<file>`, and node dev/e2e/bin/down.mjs
// stops the stack. On the laptop target it starts nothing and only seeds. Exit 0 on a running seeded
// target, 1 on a failed start or a guard refusal, 3 for an advisory result.
import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { REPO_ROOT, hasDocker, logs, preflightImages, up } from '../lib/stack.mjs'
import { SUITE_ROOT } from '../lib/state.mjs'
import { GuardError, assertTargetUrl, getTarget, laptopCredentials } from '../lib/target.mjs'
import { findBrowser } from '../lib/browser.mjs'
import { FALLBACK_MAIL_API, startFallback } from '../lib/fallback.mjs'
import { waitFor } from '../lib/wait.mjs'
import { LAPTOP_START } from '../stack/user-steps.mjs'
import { seed } from './seed.mjs'

export class Advisory extends Error {
  constructor(reason, fix = []) {
    super(reason)
    this.name = 'Advisory'
    this.fix = fix
  }
}

function versionAtLeast(version, [major, minor]) {
  const [a, b] = version.replace(/^v/, '').split('.').map(Number)
  return a > major || (a === major && b >= minor)
}

function preflightSuite() {
  if (!versionAtLeast(process.version, [22, 12])) {
    throw new Advisory(
      `The suite needs Node.js 22.12 or later on the host, and this is ${process.version}.`
    )
  }
  if (!existsSync(path.join(SUITE_ROOT, 'node_modules', 'puppeteer-core'))) {
    throw new Advisory('The suite packages are missing.', ['cd dev/e2e && npm ci'])
  }
}

function preflightTree() {
  if (!existsSync(path.join(REPO_ROOT, 'backend', 'node_modules'))) {
    throw new Advisory('backend/node_modules is missing.', ['cd backend && npm ci'])
  }
  if (!existsSync(path.join(REPO_ROOT, 'assets', 'index.html'))) {
    throw new Advisory('The frontend build is missing.', ['cd frontend && npm run build'])
  }
  const compiled = path.join(REPO_ROOT, 'blocks', 'compiled')
  if (!existsSync(compiled) || readdirSync(compiled).length === 0) {
    throw new Advisory('The blocks build is missing.', ['cd blocks && npm run build'])
  }
}

async function answers(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) })
    return res.ok
  } catch {
    return false
  }
}

/** The environment that the seed and the check files read. */
export function runEnv({ target, mode, profile }) {
  return {
    E2E_TARGET: target.name,
    E2E_BASE_URL: target.baseUrl,
    E2E_MODE: mode,
    E2E_PROFILE: profile,
    E2E_MAIL_API: mode === 'fallback' ? FALLBACK_MAIL_API : 'http://127.0.0.1:8125',
    E2E_SILENT_HOST: mode === 'fallback' ? '127.0.0.1' : 'silent',
    E2E_MAIL_HOST: mode === 'fallback' ? 'localhost' : 'mail'
  }
}

/**
 * Runs the preflight of the target, starts it, and seeds it. Throws an Advisory for a missing tool,
 * image, build, or credential, and a GuardError for a refused setup. Returns the run context.
 */
export async function start({ targetName = 'stack', release = false, onStarted = () => {} } = {}) {
  const target = getTarget(targetName)
  assertTargetUrl(target.baseUrl, target)
  preflightSuite()
  if (!findBrowser()) {
    console.warn(
      '[e2e] No browser found on the host. Every browser check will skip with the reason "no browser".'
    )
  }

  if (target.name === 'laptop') {
    if (!(await answers(`${target.baseUrl}/_api/bootstrap`))) {
      throw new Advisory(
        `Nothing answers on ${target.baseUrl}. The user starts the laptop stack.`,
        [LAPTOP_START]
      )
    }
    const credentials = laptopCredentials()
    if (!credentials) {
      throw new Advisory(
        'The laptop target needs the admin credentials in E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD, or in dev/e2e/out/laptop-admin.env.'
      )
    }
    const ctx = { target, mode: 'laptop', profile: 'none', started: false }
    Object.assign(process.env, runEnv(ctx))
    console.info(`[e2e] mode: laptop stack on ${target.baseUrl}, started by the user`)
    ctx.state = await seed({ target, mode: 'laptop', profile: 'none', credentials })
    return ctx
  }

  const profile = release ? 'release' : 'source'
  const mode = hasDocker() ? 'compose' : 'fallback'
  const ctx = { target, mode, profile, started: false }
  Object.assign(process.env, runEnv(ctx))
  preflightTree()

  if (mode === 'compose') {
    const missing = preflightImages(profile)
    if (missing) throw new Advisory(missing.reason, missing.fix)
    console.info(`[e2e] mode: Compose stack, project wiki3-e2e, profile ${profile}`)
    ctx.started = true
    onStarted(ctx)
    const code = await up(profile)
    if (code !== 0) {
      console.error(
        logs(profile === 'release' ? 'wiki-release' : 'wiki')
          .split('\n')
          .slice(-40)
          .join('\n')
      )
      throw new Error(`The stack did not become healthy (docker compose exit code ${code}).`)
    }
  } else {
    if (release) throw new Advisory('The release profile needs Docker.')
    if (!versionAtLeast(process.version, [26, 0])) {
      throw new Advisory(
        `Docker is missing, and the fallback boots the backend on the host, which needs Node.js 26. This is ${process.version}.`
      )
    }
    console.info('[e2e] mode: fallback without Docker, source boot on port 3010')
    ctx.started = true
    onStarted(ctx)
    await startFallback()
    await waitFor(() => answers(`${target.baseUrl}/_api/bootstrap`), {
      timeout: 600_000,
      interval: 2000,
      message: 'the scratch backend to answer'
    })
  }

  ctx.state = await seed({ target, mode, profile })
  return ctx
}

export function printAdvisory(err) {
  console.log(
    `E2E-ADVISORY: ${err.message}${err.fix.length ? ` Fix: ${err.fix.join(' && ')}` : ''}`
  )
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({
    options: {
      target: { type: 'string', default: 'stack' },
      release: { type: 'boolean', default: false }
    }
  })
  try {
    const ctx = await start({ targetName: values.target, release: values.release })
    console.info(
      `[e2e] The ${ctx.target.name} target runs on ${ctx.target.baseUrl}. Stop it with node dev/e2e/bin/down.mjs.`
    )
  } catch (err) {
    if (err instanceof Advisory) {
      printAdvisory(err)
      process.exit(3)
    }
    console.error(`[e2e] ${err instanceof GuardError ? 'Guard refusal: ' : ''}${err.message}`)
    console.error(
      '[e2e] Anything already started stays up. Stop it with node dev/e2e/bin/down.mjs.'
    )
    process.exit(1)
  }
}
