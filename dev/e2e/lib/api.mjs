// The cookie client of the wiki API, the login with its known traps, and the session cache.
//
// Every request goes through assertTargetUrl, so a client can reach the target of the run and nothing
// else. The traps the login handles are in design.md D12 of change 17 and in the upstream
// throwaway-instance skill: the site id comes from the bootstrap route, the seeded admin password
// forces a change, and a login is good only on `authenticated: true`.
import { randomBytes } from 'node:crypto'
import { assertTargetUrl, getTarget } from './target.mjs'
import { readState } from './state.mjs'

export const LOCAL_STRATEGY = '5a528c4c-0a82-4ad2-96a5-2b23811e6588'
export const USERS_GROUP = '20000000-0000-4000-8000-000000000002'
// -> The public development default of a fresh instance, not a secret
export const SEEDED_ADMIN_PASSWORD = '12345678'

export function currentTarget() {
  return getTarget(process.env.E2E_TARGET || 'stack')
}

export function generatePassword() {
  return randomBytes(18).toString('base64url')
}

export class Client {
  constructor({ target = currentTarget(), cookies = {} } = {}) {
    this.target = target
    this.baseUrl = process.env.E2E_BASE_URL || target.baseUrl
    assertTargetUrl(this.baseUrl, target)
    this.cookies = new Map(Object.entries(cookies))
  }

  /** The cookies as a plain object, for out/state.json. */
  cookieObject() {
    return Object.fromEntries(this.cookies)
  }

  /** The cookies in the shape puppeteer's setCookie takes. */
  browserCookies() {
    return [...this.cookies].map(([name, value]) => ({ name, value, url: this.baseUrl }))
  }

  async req(method, apiPath, body) {
    const url = `${this.baseUrl}/_api${apiPath}`
    assertTargetUrl(url, this.target)
    const headers = { accept: 'application/json' }
    if (body !== undefined) headers['content-type'] = 'application/json'
    if (this.cookies.size) {
      headers.cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ')
    }
    const res = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'manual'
    })
    for (const cookie of res.headers.getSetCookie()) {
      const [pair] = cookie.split(';')
      const i = pair.indexOf('=')
      const value = pair.slice(i + 1)
      if (value === '' || /max-age=0|expires=thu, 01 jan 1970/i.test(cookie)) {
        this.cookies.delete(pair.slice(0, i))
      } else {
        this.cookies.set(pair.slice(0, i), value)
      }
    }
    const text = await res.text()
    let json
    try {
      json = JSON.parse(text)
    } catch {
      json = text
    }
    return { status: res.status, json }
  }

  get(apiPath) {
    return this.req('GET', apiPath)
  }
  put(apiPath, body) {
    return this.req('PUT', apiPath, body ?? {})
  }
  post(apiPath, body) {
    return this.req('POST', apiPath, body ?? {})
  }
  patch(apiPath, body) {
    return this.req('PATCH', apiPath, body ?? {})
  }
  del(apiPath, body) {
    return this.req('DELETE', apiPath, body)
  }
}

let siteIdCache = null

export async function siteId(client = new Client()) {
  if (!siteIdCache) {
    const res = await client.get('/bootstrap')
    if (res.status !== 200 || !res.json?.site?.id) {
      throw new Error(`The bootstrap route answered ${res.status} with no site id.`)
    }
    siteIdCache = res.json.site.id
  }
  return siteIdCache
}

async function clearRateLimits() {
  const { sql } = await import('./stack.mjs')
  await sql('DELETE FROM wiki."rateLimits"')
}

async function loginOnce(client, sid, email, password) {
  return client.put(`/sites/${sid}/auth/login`, {
    strategyId: LOCAL_STRATEGY,
    username: email,
    password
  })
}

/**
 * Logs the client in. Completes a forced password change with `newPassword` when the wiki asks for
 * one. On the stack target, a 429 clears the rate limit rows of the scratch database and retries once.
 * Returns `{ ok, changedPassword, status, error }` and never the password itself.
 */
export async function login(client, email, password, { newPassword } = {}) {
  const sid = await siteId(client)
  let res = await loginOnce(client, sid, email, password)
  if (res.status === 429 && client.target.sql) {
    await clearRateLimits()
    res = await loginOnce(client, sid, email, password)
  }
  if (res.json?.nextAction === 'changePassword') {
    if (!newPassword) {
      return { ok: false, status: res.status, error: 'The wiki asks for a password change.' }
    }
    const change = await client.put(`/sites/${sid}/auth/changePassword`, {
      strategyId: LOCAL_STRATEGY,
      continuationToken: res.json.continuationToken,
      newPassword
    })
    return {
      ok: change.json?.authenticated === true,
      changedPassword: change.json?.authenticated === true,
      status: change.status,
      error: change.json?.authenticated
        ? null
        : String(change.json?.message ?? change.json?.error ?? '')
    }
  }
  // -> A `nextAction: 'redirect'` comes with a good login too, so only the flag decides
  return {
    ok: res.json?.authenticated === true,
    changedPassword: false,
    status: res.status,
    error: res.json?.authenticated ? null : String(res.json?.message ?? res.json?.error ?? '')
  }
}

/**
 * Logs in the admin. On the stack target it tries the generated password of the run first, then the
 * seeded default, which forces a change to a new generated password. On the laptop target it uses the
 * credentials the user gave. Returns `{ client, email, password }`.
 */
export async function adminLogin({ email, password } = {}) {
  const target = currentTarget()
  const client = new Client({ target })
  if (target.name === 'laptop') {
    const res = await login(client, email, password)
    if (!res.ok) throw new Error(`The admin login on the laptop target failed (${res.status}).`)
    return { client, email, password }
  }
  const stateEmail = email ?? 'admin@example.com'
  if (password) {
    const res = await login(client, stateEmail, password)
    if (res.ok) return { client, email: stateEmail, password }
  }
  const next = generatePassword()
  const res = await login(client, stateEmail, SEEDED_ADMIN_PASSWORD, { newPassword: next })
  if (!res.ok) throw new Error(`The admin login failed (${res.status}): ${res.error}`)
  return { client, email: stateEmail, password: res.changedPassword ? next : SEEDED_ADMIN_PASSWORD }
}

/** A client that carries the stored session of a fixture account, by its fixture key. */
export function sessionFor(key, state = readState()) {
  const cookies = state?.sessions?.[key]
  if (!cookies) throw new Error(`No session for the fixture account ${key} in the run state.`)
  return new Client({ cookies })
}

/**
 * What a check file needs: the run state, the site id, the target, and one client per fixture key
 * (admin, manager, editor, reader), each carrying its stored session.
 */
export function checkContext() {
  const state = readState()
  if (!state) {
    throw new Error(
      'No run state. Start a target with node dev/e2e/bin/up.mjs, or use node dev/e2e/bin/run.mjs.'
    )
  }
  const target = currentTarget()
  return {
    state,
    target,
    sid: state.siteId,
    as: (key) => sessionFor(key, state),
    page: (key) => state.pages[key],
    account: (key) => (key === 'admin' ? state.admin : state.accounts[key])
  }
}

/** Skips a test that needs the scratch database. Returns false when it skipped. */
export function needSql(t) {
  if (!currentTarget().sql) {
    t.skip('needs SQL, which the laptop target does not have')
    return false
  }
  return true
}

/** Skips a test that needs Mailpit. Returns false when it skipped. */
export function needMail(t) {
  if (!currentTarget().mail) {
    t.skip('needs Mailpit, which the laptop target does not have')
    return false
  }
  return true
}

/** Throws with the status and message unless the answer is a 2xx. Returns the answer. */
export function ok(res, what) {
  if (res.status < 200 || res.status >= 300) {
    const detail = typeof res.json === 'object' ? JSON.stringify(res.json) : String(res.json)
    throw new Error(`${what} answered ${res.status}: ${detail.slice(0, 300)}`)
  }
  return res
}

/** The page as `client` sees it. */
export async function getPage(client, sid, pageId, { withContent = false } = {}) {
  return ok(
    await client.get(`/sites/${sid}/pages/${pageId}${withContent ? '?withContent=true' : ''}`),
    'Reading the page'
  ).json
}

/** Saves new Markdown content, with a plain render. */
export function savePage(client, sid, pageId, lines, extra = {}) {
  const content = `${lines.join('\n')}\n`
  const render = `<p>${lines.map((l) => l.replace(/[<>&]/g, '')).join('<br>')}</p>`
  return client.patch(`/sites/${sid}/pages/${pageId}`, { content, render, ...extra })
}

/** The inbox entries of `client` about one page, newest first. */
export async function inboxFor(
  client,
  sid,
  pageId,
  { category = 'watchedPage', unread = false } = {}
) {
  const res = ok(
    await client.get(`/sites/${sid}/notifications${unread ? '?unread=true' : ''}`),
    'Reading the inbox'
  )
  return (res.json.entries ?? []).filter(
    (e) =>
      (category === null || e.category === category) && (e.pageId ?? e.data?.page?.id) === pageId
  )
}

/** Marks what the inbox of `client` says about one page as read. */
export function markRead(client, sid, pageId, categories = ['watchedPage']) {
  return client.put(`/sites/${sid}/notifications/read`, { pageId, categories })
}
