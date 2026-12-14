// The run state in dev/e2e/out/state.json: ids, generated passwords, and sessions.
//
// The file is gitignored, written with the mode 0600, and deleted by the stop. Nothing in it is ever
// printed to a log or a report.
import { chmodSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const SUITE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const OUT_DIR = path.join(SUITE_ROOT, 'out')
export const DEFAULT_STATE_FILE = path.join(OUT_DIR, 'state.json')

export function stateFile() {
  return process.env.E2E_STATE || DEFAULT_STATE_FILE
}

export function readState() {
  try {
    return JSON.parse(readFileSync(stateFile(), 'utf8'))
  } catch (err) {
    if (err.code === 'ENOENT') return null
    throw err
  }
}

export function writeState(state) {
  const file = stateFile()
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 })
  chmodSync(file, 0o600)
}

export function updateState(patch) {
  const next = { ...readState(), ...patch }
  writeState(next)
  return next
}

export function clearState() {
  rmSync(stateFile(), { force: true })
}

/** The state of a running target, or an error that says how to get one. */
export function requireState() {
  const state = readState()
  if (!state) {
    throw new Error(
      `No run state at ${stateFile()}. Start a target with node dev/e2e/bin/up.mjs, or run node dev/e2e/bin/run.mjs.`
    )
  }
  return state
}
