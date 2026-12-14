// The two targets of the suite and the guards that keep every request on them.
//
// No setting and no environment value changes these addresses or lifts a refusal. The dev instance on
// port 3000, its database container wiki3-db on port 5433, a remote host, the dev host, and production
// are out of reach on purpose. See .claude/rules/e2e-harness.md.
import { readFileSync } from 'node:fs'

export const TARGETS = {
  stack: {
    name: 'stack',
    baseUrl: 'http://localhost:3010',
    origins: ['http://localhost:3010', 'http://127.0.0.1:3010'],
    sql: true,
    mail: true,
    managed: true
  },
  laptop: {
    name: 'laptop',
    baseUrl: 'http://127.0.0.1:3380',
    origins: ['http://127.0.0.1:3380', 'http://localhost:3380'],
    sql: false,
    mail: false,
    managed: false
  }
}

// -> The Mailpit API of the Compose stack, and the one of the dev container in the fallback
const MAIL_ORIGINS = [
  'http://127.0.0.1:8125',
  'http://localhost:8125',
  'http://127.0.0.1:8025',
  'http://localhost:8025'
]

const REFUSED_DB_PORT = 5433
const REFUSED_DB_HOST = 'wiki3-db'

export class GuardError extends Error {
  constructor(message) {
    super(message)
    this.name = 'GuardError'
  }
}

export function getTarget(name = 'stack') {
  const target = TARGETS[name]
  if (!target) {
    throw new GuardError(`Unknown target "${name}". The targets are stack and laptop.`)
  }
  return target
}

function originOf(url) {
  let parsed
  try {
    parsed = new URL(url)
  } catch {
    throw new GuardError(`Refused the address "${url}": it is not a valid URL.`)
  }
  return parsed
}

/** Throws unless the URL belongs to the target. Every request of the suite goes through this. */
export function assertTargetUrl(url, target) {
  const parsed = originOf(url)
  if (parsed.port === '3000') {
    throw new GuardError(`Refused ${parsed.origin}: port 3000 is the dev instance.`)
  }
  if (!target.origins.includes(parsed.origin)) {
    throw new GuardError(
      `Refused ${parsed.origin}: the ${target.name} target allows ${target.origins.join(' and ')} only.`
    )
  }
  return parsed
}

/** Throws unless the URL is the Mailpit API of the stack or of the fallback. */
export function assertMailUrl(url) {
  const parsed = originOf(url)
  if (!MAIL_ORIGINS.includes(parsed.origin)) {
    throw new GuardError(
      `Refused the mail API ${parsed.origin}: it is not the Mailpit of the stack.`
    )
  }
  return parsed
}

/** Throws for the dev database, in every mode. */
export function assertSafeDatabase({ host, port }) {
  if (Number(port) === REFUSED_DB_PORT) {
    throw new GuardError(`Refused the database on port ${REFUSED_DB_PORT}: it is the dev database.`)
  }
  if (String(host).trim().toLowerCase() === REFUSED_DB_HOST) {
    throw new GuardError(`Refused the database host ${REFUSED_DB_HOST}: it is the dev database.`)
  }
}

/** Throws on a target that has no scratch database. */
export function assertSqlAllowed(target) {
  if (!target.sql) {
    throw new GuardError(`Refused SQL on the ${target.name} target: it has no scratch database.`)
  }
}

/**
 * The admin credentials of the laptop target: E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD, or the user's
 * gitignored file dev/e2e/out/laptop-admin.env. Returns null when neither is there.
 */
export function laptopCredentials() {
  let email = process.env.E2E_ADMIN_EMAIL
  let password = process.env.E2E_ADMIN_PASSWORD
  if (!email || !password) {
    try {
      const text = readFileSync(new URL('../out/laptop-admin.env', import.meta.url), 'utf8')
      for (const line of text.split('\n')) {
        const match = line.match(/^\s*(E2E_ADMIN_EMAIL|E2E_ADMIN_PASSWORD)\s*=\s*(.*?)\s*$/)
        if (match?.[1] === 'E2E_ADMIN_EMAIL') email ||= match[2]
        if (match?.[1] === 'E2E_ADMIN_PASSWORD') password ||= match[2]
      }
    } catch {
      // -> No file is the common case, and the caller reports it
    }
  }
  return email && password ? { email, password } : null
}
