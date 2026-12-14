// Poll helpers with a timeout.

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** The default limit of a poll, from design.md D16 of change 17. */
export const POLL_TIMEOUT = 45_000

/**
 * Calls `fn` until it returns a value other than undefined, null, or false, and returns that value.
 * Throws with `message` once `timeout` milliseconds have passed.
 */
export async function waitFor(
  fn,
  { timeout = POLL_TIMEOUT, interval = 500, message = 'condition' } = {}
) {
  const start = Date.now()
  let lastError = null
  while (Date.now() - start < timeout) {
    try {
      const value = await fn()
      if (value !== undefined && value !== null && value !== false) return value
    } catch (err) {
      lastError = err
    }
    await sleep(interval)
  }
  const detail = lastError ? ` Last error: ${lastError.message}` : ''
  throw new Error(`Timed out after ${Math.round(timeout / 1000)}s waiting for ${message}.${detail}`)
}
