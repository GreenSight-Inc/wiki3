// Stops the stack target and deletes the run state.
//
//   node dev/e2e/bin/down.mjs
//
// It removes the containers, the network, and the scratch volumes of the project wiki3-e2e, and keeps
// the package volume. In the fallback it stops its own backend and drops `wikitest`. On the laptop
// target it stops nothing. Exit 0 on success, 1 when the Compose stop failed.
import { rmSync } from 'node:fs'
import path from 'node:path'
import { down, hasDocker } from '../lib/stack.mjs'
import { OUT_DIR, clearState, readState } from '../lib/state.mjs'
import { stopFallback } from '../lib/fallback.mjs'

/** Stops what the run started. `mode` comes from the run, or from the state of a kept run. */
export async function stop({ mode } = {}) {
  const runMode = mode ?? readState()?.mode ?? (hasDocker() ? 'compose' : 'fallback')
  let code = 0
  if (runMode === 'compose') {
    code = down()
  } else if (runMode === 'fallback') {
    await stopFallback()
  }
  clearState()
  rmSync(path.join(OUT_DIR, 'fallback.json'), { force: true })
  return code
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exit(await stop())
}
