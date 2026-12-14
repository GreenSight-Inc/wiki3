// The guards of the fallback without Docker, and the config.test.yml it writes.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GuardError } from '../lib/target.mjs'
import { assertFallbackDatabase, readConfig, testConfigText } from '../lib/fallback.mjs'

const db = { host: 'db', port: 5432, user: 'postgres', pass: '', db: 'wiki', ssl: false }

test('the fallback refuses database port 5433', () => {
  assert.throws(() => assertFallbackDatabase({ ...db, port: 5433 }), GuardError)
})

test('the fallback refuses the host wiki3-db', () => {
  assert.throws(() => assertFallbackDatabase({ ...db, host: 'wiki3-db' }), GuardError)
})

test('the fallback refuses a configured database named wikitest', () => {
  assert.throws(() => assertFallbackDatabase({ ...db, db: 'wikitest' }), /wikitest/)
})

test('the fallback accepts the dev container database', () => {
  assert.doesNotThrow(() => assertFallbackDatabase(db))
})

test('config.test.yml points at wikitest on port 3010 with its own data folder', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'wiki3-e2e-'))
  try {
    const file = path.join(dir, 'config.test.yml')
    writeFileSync(file, testConfigText({ db }))
    const written = readConfig(file)
    assert.equal(written.port, 3010)
    assert.equal(written.bindIP, '127.0.0.1')
    assert.equal(written.db.db, 'wikitest')
    assert.equal(written.db.host, 'db')
    assert.equal(written.db.port, 5432)
    assert.equal(written.db.schema, 'wiki')
    assert.equal(written.dataPath, './data-test')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
