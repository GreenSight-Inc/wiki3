// Change 09, the email delay of a page. Spec page-notification-delay.
// Manual test plan section "Watchers and the email delay of a page", steps W6 to W8.
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { checkContext, getPage, markRead, needMail, ok, savePage } from '../lib/api.mjs'
import { clearMessages, waitForMessage } from '../lib/mail.mjs'

const ctx = checkContext()
const { sid } = ctx
const plain = ctx.page('plain')
const admin = ctx.as('admin')
const pagePath = `/sites/${sid}/pages/${plain.id}`
const watchersPath = `${pagePath}/watchers`
let originalWatchers = null

const ids = (list) => (list ?? []).map((x) => x.id).sort()

before(async () => {
  const page = await getPage(admin, sid, plain.id)
  originalWatchers = { users: ids(page.watchers?.users), groups: ids(page.watchers?.groups) }
})

after(async () => {
  // -> The seeded instance delay, no page delay, and the watchers this file found
  await admin.put('/system/notifications', { emailDelay: '15s' })
  await admin.patch(pagePath, { notifyDelay: null })
  await admin.put(watchersPath, originalWatchers ?? { users: [], groups: [] })
})

describe('09 page notification delay', () => {
  test('W6 a page delay of 2h is refused with 400', async () => {
    const res = await admin.patch(pagePath, { notifyDelay: '2h' })
    assert.equal(res.status, 400)
    const page = await getPage(admin, sid, plain.id)
    assert.notEqual(page.notifyDelay, '2h')
  })

  test('W7 a page delay of 1m is stored and the instance delay is offered beside it', async () => {
    ok(await admin.patch(pagePath, { notifyDelay: '1m' }), 'Setting the page delay')
    const page = await getPage(admin, sid, plain.id)
    assert.equal(page.notifyDelay, '1m')
    assert.equal(page.notifyDelayDefault, '15s')
  })

  test('W7 a save by Editor keeps the page delay', async () => {
    const editor = ctx.as('editor')
    ok(
      await savePage(editor, sid, plain.id, ['# Plain', '', 'Saved by Editor.'], {
        notifyDelay: '5m'
      }),
      'Saving as Editor'
    )
    const page = await getPage(admin, sid, plain.id)
    assert.equal(page.notifyDelay, '1m', 'a save without manage:pages changed the page delay')
  })

  test('W8 the email follows the page delay and not the longer instance delay', async (t) => {
    if (!needMail(t)) return
    const reader = ctx.account('reader')
    ok(
      await admin.put('/system/notifications', { emailDelay: '10m' }),
      'Setting the instance delay'
    )
    ok(await admin.patch(pagePath, { notifyDelay: '15s' }), 'Setting the page delay')
    ok(
      await admin.put(watchersPath, { users: [reader.id], groups: [] }),
      'Setting Reader as watcher'
    )
    await markRead(ctx.as('reader'), sid, plain.id, ['watchedPage'])
    await clearMessages()
    const since = Date.now() - 1000
    ok(
      await savePage(admin, sid, plain.id, ['# Plain', '', `Delay check ${since}.`]),
      'Saving the page'
    )
    const mail = await waitForMessage(reader.email, { since, timeout: 45_000 })
    assert.ok(mail, 'no email reached Reader within 45 seconds')
  })
})
