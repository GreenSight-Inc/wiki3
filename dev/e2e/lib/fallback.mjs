// The source boot of the stack target on a machine without Docker, such as the upstream dev container.
//
// It reads config.yml, refuses the dev database, creates the scratch database `wikitest` on the same
// server, writes config.test.yml, and starts the backend on port 3010 in its own process group. The
// stop checks the start time of that process before it signals the group, drops `wikitest`, and
// deletes config.test.yml and data-test/. It never matches a process by name. See design.md D11 of
// change 17.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import pg from 'pg'
import { OUT_DIR } from './state.mjs'
import { GuardError, assertSafeDatabase } from './target.mjs'

export const SCRATCH_DB = 'wikitest'
export const FALLBACK_PORT = 3010
export const FALLBACK_MAIL_API = 'http://localhost:8025'

function repoRoot() {
  return path.resolve(OUT_DIR, '..', '..', '..')
}

const PROCESS_FILE = path.join(OUT_DIR, 'fallback.json')

function yaml() {
  const require = createRequire(path.join(repoRoot(), 'backend', 'package.json'))
  return require('js-yaml')
}

/** The db section of config.yml. */
export function readConfig(file = path.join(repoRoot(), 'config.yml')) {
  if (!existsSync(file)) {
    throw new Error(
      'The fallback needs config.yml at the repository root, as the dev container has.'
    )
  }
  return yaml().load(readFileSync(file, 'utf8'))
}

/** Throws for the dev database and for a configured database that is the scratch one itself. */
export function assertFallbackDatabase(db) {
  assertSafeDatabase({ host: db?.host, port: db?.port })
  if (String(db?.db).trim() === SCRATCH_DB) {
    throw new GuardError(`Refused config.yml: its database is already named ${SCRATCH_DB}.`)
  }
}

/** The text of config.test.yml for the scratch instance. */
export function testConfigText(config) {
  return yaml().dump({
    port: FALLBACK_PORT,
    bindIP: '127.0.0.1',
    db: {
      host: config.db.host,
      port: config.db.port,
      user: config.db.user,
      pass: config.db.pass,
      db: SCRATCH_DB,
      schema: 'wiki',
      ssl: config.db.ssl ?? false
    },
    dataPath: './data-test'
  })
}

function serverClient(config, database) {
  return new pg.Client({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.pass,
    database,
    ssl: config.db.ssl ? { rejectUnauthorized: false } : false
  })
}

async function onServer(config, text) {
  const client = serverClient(config, config.db.db)
  await client.connect()
  try {
    await client.query(text)
  } finally {
    await client.end()
  }
}

function startTime(pid) {
  const res = spawnSync('ps', ['-o', 'lstart=', '-p', String(pid)], { encoding: 'utf8' })
  return res.status === 0 ? res.stdout.trim() : null
}

function spawnDetached(args, env) {
  const child = spawn(process.execPath, args, {
    cwd: repoRoot(),
    env: { ...process.env, ...env },
    detached: true,
    stdio: 'ignore'
  })
  child.unref()
  return { pid: child.pid, started: startTime(child.pid) }
}

/** Boots the scratch instance. Resolves once the process runs. The caller waits for the bootstrap. */
export async function startFallback() {
  const config = readConfig()
  assertFallbackDatabase(config.db)
  await onServer(config, `DROP DATABASE IF EXISTS ${SCRATCH_DB} WITH (FORCE)`)
  await onServer(config, `CREATE DATABASE ${SCRATCH_DB}`)
  writeFileSync(path.join(repoRoot(), 'config.test.yml'), testConfigText(config), { mode: 0o600 })

  const silent = spawnDetached(['dev/e2e/stack/silent.mjs', '127.0.0.1'])
  const backend = spawnDetached(['--no-experimental-webstorage', 'backend'], {
    CONFIG_FILE: 'config.test.yml'
  })
  writeFileSync(PROCESS_FILE, JSON.stringify({ silent, backend }, null, 2), { mode: 0o600 })
}

function stopGroup(entry) {
  if (!entry?.pid) return
  // -> Only the process this suite started: a reused process id has another start time
  if (!entry.started || startTime(entry.pid) !== entry.started) return
  try {
    process.kill(-entry.pid, 'SIGTERM')
  } catch {
    // -> Already gone
  }
}

/** Stops the scratch instance, drops `wikitest`, and deletes the test config and data folder. */
export async function stopFallback() {
  let processes = null
  try {
    processes = JSON.parse(readFileSync(PROCESS_FILE, 'utf8'))
  } catch {
    processes = null
  }
  stopGroup(processes?.backend)
  stopGroup(processes?.silent)
  await new Promise((resolve) => setTimeout(resolve, 2000))
  try {
    const config = readConfig()
    assertFallbackDatabase(config.db)
    await onServer(config, `DROP DATABASE IF EXISTS ${SCRATCH_DB} WITH (FORCE)`)
  } catch (err) {
    console.error(`[e2e] Dropping ${SCRATCH_DB} failed: ${err.message}`)
  }
  rmSync(path.join(repoRoot(), 'config.test.yml'), { force: true })
  rmSync(path.join(repoRoot(), 'data-test'), { recursive: true, force: true })
  rmSync(PROCESS_FILE, { force: true })
}

let pool = null

/** SQL in the scratch database of the fallback, as rows. */
export async function fallbackSql(text) {
  if (!pool) {
    const config = readConfig()
    assertFallbackDatabase(config.db)
    pool = new pg.Pool({
      host: config.db.host,
      port: config.db.port,
      user: config.db.user,
      password: config.db.pass,
      database: SCRATCH_DB,
      max: 2,
      idleTimeoutMillis: 1000,
      allowExitOnIdle: true
    })
  }
  return (await pool.query(text)).rows
}
