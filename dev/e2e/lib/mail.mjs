// The Mailpit API client. A check reads mail through these three routes and nothing else:
// GET /api/v1/messages, GET /api/v1/message/:id, and DELETE /api/v1/messages.
import { assertMailUrl } from './target.mjs'
import { waitFor } from './wait.mjs'

export function mailApi() {
  return process.env.E2E_MAIL_API || 'http://127.0.0.1:8125'
}

async function call(method, apiPath) {
  const url = `${mailApi()}${apiPath}`
  assertMailUrl(url)
  const res = await fetch(url, { method, headers: { accept: 'application/json' } })
  if (!res.ok) throw new Error(`Mailpit ${method} ${apiPath} answered ${res.status}.`)
  // -> DELETE answers the plain text "ok", so only a JSON reply is parsed
  const text = await res.text()
  const isJson = (res.headers.get('content-type') ?? '').includes('json')
  return text && isJson ? JSON.parse(text) : null
}

/** The message summaries, newest first. */
export async function listMessages() {
  const body = await call('GET', '/api/v1/messages?limit=200')
  return body?.messages ?? []
}

/** One message with its text and HTML bodies. */
export function getMessage(id) {
  return call('GET', `/api/v1/message/${encodeURIComponent(id)}`)
}

export function clearMessages() {
  return call('DELETE', '/api/v1/messages')
}

function recipients(summary) {
  return (summary.To ?? []).map((to) => String(to.Address).toLowerCase())
}

/** The summaries addressed to `email`. */
export async function messagesTo(email) {
  const needle = email.toLowerCase()
  return (await listMessages()).filter((m) => recipients(m).includes(needle))
}

/**
 * Waits until a message to `email` arrives that `match` accepts, and returns it in full.
 * `match` gets the summary. The poll stops after `timeout` milliseconds.
 */
export async function waitForMessage(email, { match = () => true, timeout, since = 0 } = {}) {
  return waitFor(
    async () => {
      for (const summary of await messagesTo(email)) {
        if (Date.parse(summary.Created) < since) continue
        if (match(summary)) return getMessage(summary.ID)
      }
      return null
    },
    { timeout, interval: 1000, message: `a mail to ${email}` }
  )
}
