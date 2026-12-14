// The address and database guards of lib/target.mjs.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  GuardError,
  assertMailUrl,
  assertSafeDatabase,
  assertSqlAllowed,
  assertTargetUrl,
  getTarget
} from '../lib/target.mjs'

const stack = getTarget('stack')
const laptop = getTarget('laptop')

test('the stack target allows localhost:3010 and 127.0.0.1:3010', () => {
  assert.doesNotThrow(() => assertTargetUrl('http://localhost:3010/_api/bootstrap', stack))
  assert.doesNotThrow(() => assertTargetUrl('http://127.0.0.1:3010/_api/bootstrap', stack))
})

test('the laptop target allows 127.0.0.1:3380 only', () => {
  assert.doesNotThrow(() => assertTargetUrl('http://127.0.0.1:3380/_api/bootstrap', laptop))
  assert.throws(() => assertTargetUrl('http://localhost:3010/_api/bootstrap', laptop), GuardError)
})

test('port 3000 is refused on both targets', () => {
  assert.throws(() => assertTargetUrl('http://localhost:3000/_api/bootstrap', stack), /port 3000/)
  assert.throws(() => assertTargetUrl('http://127.0.0.1:3000/', laptop), /port 3000/)
})

test('a remote host is refused', () => {
  assert.throws(() => assertTargetUrl('https://wiki.example.com/_api/bootstrap', stack), GuardError)
  assert.throws(() => assertTargetUrl('http://10.0.0.5:3010/', stack), GuardError)
})

test('an unknown target is refused', () => {
  assert.throws(() => getTarget('dev'), GuardError)
})

test('database port 5433 is refused', () => {
  assert.throws(() => assertSafeDatabase({ host: 'localhost', port: 5433 }), /5433/)
  assert.throws(() => assertSafeDatabase({ host: 'localhost', port: '5433' }), /5433/)
})

test('the database host wiki3-db is refused', () => {
  assert.throws(() => assertSafeDatabase({ host: 'wiki3-db', port: 5432 }), /wiki3-db/)
  assert.throws(() => assertSafeDatabase({ host: ' WIKI3-DB ', port: 5432 }), /wiki3-db/)
})

test('a scratch database server passes', () => {
  assert.doesNotThrow(() => assertSafeDatabase({ host: 'db', port: 5432 }))
})

test('SQL on the laptop target is refused', () => {
  assert.throws(() => assertSqlAllowed(laptop), /laptop/)
  assert.doesNotThrow(() => assertSqlAllowed(stack))
})

test('the mail API must be a Mailpit of the stack', () => {
  assert.doesNotThrow(() => assertMailUrl('http://127.0.0.1:8125/api/v1/messages'))
  assert.throws(() => assertMailUrl('http://127.0.0.1:54324/api/v1/messages'), GuardError)
})
