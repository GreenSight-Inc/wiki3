// The rendered Compose file: the project name, the published ports, and the pinned tags.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { REPO_ROOT, composeArgs } from '../lib/stack.mjs'

function render(t) {
  const res = spawnSync(
    'docker',
    [...composeArgs(), '--profile', 'source', '--profile', 'release', 'config', '--format', 'json'],
    { cwd: REPO_ROOT, encoding: 'utf8' }
  )
  if (res.error?.code === 'ENOENT') {
    t.skip('docker is missing')
    return null
  }
  assert.equal(res.status, 0, res.stderr)
  return JSON.parse(res.stdout)
}

test('the project name is wiki3-e2e', (t) => {
  const cfg = render(t)
  if (!cfg) return
  assert.equal(cfg.name, 'wiki3-e2e')
})

test('no service sets container_name', (t) => {
  const cfg = render(t)
  if (!cfg) return
  for (const [name, svc] of Object.entries(cfg.services)) {
    assert.equal(svc.container_name, undefined, `${name} sets container_name`)
  }
})

test('only 127.0.0.1:3010 and 127.0.0.1:8125 are published', (t) => {
  const cfg = render(t)
  if (!cfg) return
  const published = new Set()
  for (const svc of Object.values(cfg.services)) {
    for (const port of svc.ports ?? []) {
      assert.equal(port.host_ip, '127.0.0.1', `port ${port.published} is not on the loopback`)
      published.add(`${port.host_ip}:${port.published}`)
    }
  }
  assert.deepEqual([...published].sort(), ['127.0.0.1:3010', '127.0.0.1:8125'])
})

test('every image carries an exact tag', (t) => {
  const cfg = render(t)
  if (!cfg) return
  for (const [name, svc] of Object.entries(cfg.services)) {
    const tag = svc.image.split(':').at(-1)
    assert.ok(svc.image.includes(':'), `${name} has no tag`)
    assert.notEqual(tag, 'latest', `${name} uses latest`)
    assert.doesNotMatch(tag, /^v?\d+$/, `${name} uses a bare major tag`)
  }
})

test('the FROM tag of the stack image matches .node-version', () => {
  const version = readFileSync(new URL('../../../.node-version', import.meta.url), 'utf8').trim()
  const dockerfile = readFileSync(new URL('../stack/Dockerfile', import.meta.url), 'utf8')
  const from = dockerfile.match(/^FROM node:(\S+)-trixie$/m)
  assert.ok(from, 'the Dockerfile has no FROM node:<version>-trixie line')
  assert.equal(from[1], version)
})
