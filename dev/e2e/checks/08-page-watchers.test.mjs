// Change 08, assigned and group watchers. Specs page-watcher-assignment and page-watch-audience.
// Manual test plan section "Watchers and the email delay of a page", steps W1 to W5 and W9.
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { checkContext, getPage, inboxFor, markRead, ok, savePage } from '../lib/api.mjs'
import {
  launch,
  needBrowser,
  openAs,
  openProperties,
  screenshot,
  sectionState
} from '../lib/browser.mjs'
import { sleep, waitFor } from '../lib/wait.mjs'

const ctx = checkContext()
const { sid } = ctx
const plain = ctx.page('plain')
const admin = ctx.as('admin')
const watchersPath = `/sites/${sid}/pages/${plain.id}/watchers`
let browser = null
let original = null
let saveNo = 0

const ids = (list) => (list ?? []).map((x) => x.id).sort()

async function save(label) {
  saveNo += 1
  ok(
    await savePage(admin, sid, plain.id, ['# Plain', '', `Watchers check, ${label} ${saveNo}.`]),
    'Saving the page'
  )
}

async function readAll() {
  for (const key of ['manager', 'editor', 'reader']) {
    await markRead(ctx.as(key), sid, plain.id, ['watchedPage'])
  }
}

before(async () => {
  browser = await launch()
  const page = await getPage(admin, sid, plain.id)
  original = { users: ids(page.watchers?.users), groups: ids(page.watchers?.groups) }
  ok(await admin.put(watchersPath, { users: [], groups: [] }), 'Clearing the watchers')
  await readAll()
})

after(async () => {
  await admin.put(watchersPath, original ?? { users: [], groups: [] })
  await browser?.close()
})

describe('08 page watchers', () => {
  test('W1 the Watchers section shows both pickers with Apply changes and Discard disabled', async (t) => {
    if (!needBrowser(t, browser)) return
    const { page, close } = await openAs(browser, admin, `/${plain.path}`, { appearance: 'light' })
    try {
      await openProperties(page)
      const s = await sectionState(page, 'refCardWatchers')
      assert.match(s.text, /Watching users/)
      assert.match(s.text, /Watching groups/)
      assert.equal(s.apply, 'disabled')
      assert.equal(s.discard, 'disabled')
      await screenshot(page, import.meta.filename, 'w1-watchers-section')
    } finally {
      await close()
    }
  })

  test('W2 Reader and Test Editors become watchers and stay in the page payload', async () => {
    const reader = ctx.account('reader')
    const res = ok(
      await admin.put(watchersPath, { users: [reader.id], groups: [ctx.state.groupId] }),
      'Setting the watchers'
    )
    assert.deepEqual(ids(res.json.watchers.users), [reader.id])
    assert.deepEqual(ids(res.json.watchers.groups), [ctx.state.groupId])
    const page = await getPage(admin, sid, plain.id)
    assert.deepEqual(ids(page.watchers.users), [reader.id])
    assert.deepEqual(ids(page.watchers.groups), [ctx.state.groupId])
  })

  test('W3 a save gives Reader, Manager, and Editor one new inbox entry each', async () => {
    await readAll()
    await save('W3')
    for (const key of ['reader', 'manager', 'editor']) {
      const entries = await waitFor(
        async () => {
          const list = await inboxFor(ctx.as(key), sid, plain.id, { unread: true })
          return list.length > 0 ? list : null
        },
        { message: `an inbox entry for ${key}` }
      )
      assert.equal(entries.length, 1, `${key} holds ${entries.length} unread entries`)
    }
  })

  test('W4 Editor sees the watcher lists read-only', async (t) => {
    if (!needBrowser(t, browser)) return
    const { page, close } = await openAs(browser, ctx.as('editor'), `/${plain.path}`, {
      appearance: 'light'
    })
    try {
      await openProperties(page)
      const s = await sectionState(page, 'refCardWatchers')
      assert.match(s.text, /Only somebody who can manage this page can change its watchers\./)
      assert.equal(s.inputs, 0, 'Editor has an enabled picker')
      await screenshot(page, import.meta.filename, 'w4-editor-read-only')
    } finally {
      await close()
    }
  })

  test('W4 Editor gets 403 on the watchers route', async () => {
    const res = await ctx.as('editor').put(watchersPath, { users: [], groups: [] })
    assert.equal(res.status, 403)
  })

  test('W5 the audit log holds "Changed the watchers of a page"', async () => {
    const res = ok(
      await admin.get('/audit?action=updatePageWatchers&limit=10'),
      'Reading the audit log'
    )
    assert.ok(
      res.json.entries.some((e) => e.meta?.pageId === plain.id),
      'no updatePageWatchers entry names test/plain'
    )
  })

  test('W9 a removed watcher gets no entry for the next change', async () => {
    ok(await admin.put(watchersPath, { users: [], groups: [ctx.state.groupId] }), 'Removing Reader')
    await readAll()
    await save('W9')
    // -> Manager still watches through the group, so its entry marks the moment the change went out
    await waitFor(
      async () => (await inboxFor(ctx.as('manager'), sid, plain.id, { unread: true })).length > 0,
      {
        message: 'the entry of Manager'
      }
    )
    await sleep(2000)
    const reader = await inboxFor(ctx.as('reader'), sid, plain.id, { unread: true })
    assert.equal(reader.length, 0, 'Reader got an entry after it was removed')
  })
})
