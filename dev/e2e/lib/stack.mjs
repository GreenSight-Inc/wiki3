// The Compose wrapper of the test stack: preflight, volume, start, stop, logs, and SQL in `db`.
//
// It acts on the project wiki3-e2e only, and passes `-p wiki3-e2e -f dev/e2e/compose.yml` on every
// call. It never pulls or builds an image: the start runs with --no-build and --pull never, and a
// missing image is an advisory result that names the user-run command (stack/user-steps.mjs).
import { spawn, spawnSync } from 'node:child_process'
import path from 'node:path'
import { SUITE_ROOT } from './state.mjs'
import { assertSqlAllowed, getTarget } from './target.mjs'
import { stepsFor } from '../stack/user-steps.mjs'

export const REPO_ROOT = path.resolve(SUITE_ROOT, '..', '..')
export const PROJECT = 'wiki3-e2e'
export const COMPOSE_FILE = 'dev/e2e/compose.yml'
export const PACKAGE_VOLUME = 'wiki3-e2e-backend-modules'

// -> Raise together with the label in stack/Dockerfile
export const STACK_VERSION = '1'
const STACK_IMAGE = 'wiki3-e2e/node:26.15.0'

const IMAGES = {
  source: [STACK_IMAGE, 'postgres:18.7', 'axllent/mailpit:v1.34.1'],
  release: ['wiki3-e2e/wiki-release:local', STACK_IMAGE, 'postgres:18.7', 'axllent/mailpit:v1.34.1']
}

export function composeArgs() {
  return ['compose', '-p', PROJECT, '-f', COMPOSE_FILE]
}

function docker(args, { input, capture = true } = {}) {
  const res = spawnSync('docker', args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    input,
    stdio: capture ? ['pipe', 'pipe', 'pipe'] : ['ignore', 'inherit', 'inherit']
  })
  if (res.error) throw res.error
  return res
}

export function hasDocker() {
  const res = spawnSync('docker', ['version', '--format', '{{.Server.Version}}'], {
    encoding: 'utf8'
  })
  return !res.error && res.status === 0
}

/**
 * Checks that every image of the profile is on the machine, and that the stack image matches this
 * suite. Returns null when the stack can start, or `{ reason, fix }` for an advisory result.
 */
export function preflightImages(profile) {
  for (const image of IMAGES[profile]) {
    const res = docker(['image', 'inspect', image, '--format', '{{json .Config.Labels}}'])
    if (res.status !== 0) {
      return { reason: `The image ${image} is missing.`, fix: stepsFor(image) }
    }
    if (image === STACK_IMAGE) {
      const labels = JSON.parse(res.stdout.trim() || 'null') ?? {}
      const version = labels['wiki3.e2e.stack-version']
      if (version !== STACK_VERSION) {
        return {
          reason: `The image ${image} is stack version ${version ?? 'none'}, and the suite needs ${STACK_VERSION}. Rebuild it.`,
          fix: stepsFor(image).slice(-1)
        }
      }
    }
  }
  return null
}

/** Creates the external package volume. A local command that needs no registry. */
export function ensureVolume() {
  const res = docker(['volume', 'create', PACKAGE_VOLUME])
  if (res.status !== 0) throw new Error(`docker volume create failed: ${res.stderr.trim()}`)
}

/** Starts the stack and waits for every service to report healthy. Resolves to the exit code. */
export function up(profile) {
  ensureVolume()
  const args = [
    ...composeArgs(),
    '--profile',
    profile,
    'up',
    '--detach',
    '--wait',
    '--wait-timeout',
    '600',
    '--no-build',
    '--pull',
    'never'
  ]
  return new Promise((resolve) => {
    const child = spawn('docker', args, { cwd: REPO_ROOT, stdio: ['ignore', 'inherit', 'inherit'] })
    child.on('exit', (code) => resolve(code ?? 1))
    child.on('error', () => resolve(1))
  })
}

/** Removes the containers, the network, and the scratch volumes. Keeps the package volume. */
export function down() {
  const res = docker(
    [
      ...composeArgs(),
      '--profile',
      'source',
      '--profile',
      'release',
      'down',
      '--volumes',
      '--remove-orphans'
    ],
    { capture: false }
  )
  return res.status ?? 1
}

/** The service ids of the project, running or not. */
export function containerIds() {
  const res = docker([...composeArgs(), 'ps', '--all', '--quiet'])
  return res.status === 0 ? res.stdout.trim().split('\n').filter(Boolean) : []
}

export function logs(service) {
  const res = docker([...composeArgs(), 'logs', '--no-color', service])
  return `${res.stdout}${res.stderr}`
}

function psql(text) {
  const res = docker(
    [
      ...composeArgs(),
      'exec',
      '-T',
      'db',
      'psql',
      '-U',
      'wikitest',
      '-d',
      'wikitest',
      '-v',
      'ON_ERROR_STOP=1',
      '-A',
      '-t',
      '-q',
      '-f',
      '-'
    ],
    { input: text }
  )
  if (res.status !== 0) throw new Error(`SQL failed: ${res.stderr.trim()}`)
  return res.stdout
}

/**
 * Runs SQL in the scratch database of the stack target and returns the rows as objects. Refused on
 * the laptop target. In the fallback without Docker, it goes through the scratch database `wikitest`.
 */
export async function sql(text) {
  assertSqlAllowed(getTarget(process.env.E2E_TARGET || 'stack'))
  if (process.env.E2E_MODE === 'fallback') {
    const { fallbackSql } = await import('./fallback.mjs')
    return fallbackSql(text)
  }
  const trimmed = text.trim().replace(/;$/, '')
  if (/^select|^with/i.test(trimmed)) {
    const out = psql(`SELECT coalesce(json_agg(t), '[]'::json) FROM (${trimmed}) t;`)
    return JSON.parse(out.trim() || '[]')
  }
  psql(`${trimmed};`)
  return []
}
