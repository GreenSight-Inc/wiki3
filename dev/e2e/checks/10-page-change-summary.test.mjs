// Change 10, the change summary and the compare link. Spec page-change-summary.
// Manual test plan section "Change summary and compare link", steps C1 to C10.
//
// Left out on purpose, see design.md D16 of change 17: a compare link to a version that history
// already purged, and the inbox link of a page with a password lock. No spec states their outcome,
// so they stay in the manual test plan section Known gaps.
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { checkContext, getPage, inboxFor, markRead, needMail, ok, savePage } from '../lib/api.mjs'
import { hasText, launch, needBrowser, openAs, screenshot } from '../lib/browser.mjs'
import { clearMessages, waitForMessage } from '../lib/mail.mjs'
import { sleep, waitFor } from '../lib/wait.mjs'

const ctx = checkContext()
const { sid } = ctx
const plain = ctx.page('plain')
const admin = ctx.as('admin')
const watchPath = `/sites/${sid}/pages/${plain.id}/watch`
let browser = null
const entries = {}
let compareQuery = null

async function save(text) {
  ok(await savePage(admin, sid, plain.id, ['# Plain', '', 'Line one.', text]), 'Saving the page')
}

async function unreadEntry(key, { count = 1 } = {}) {
  return waitFor(
    async () => {
      const [entry] = await inboxFor(ctx.as(key), sid, plain.id, { unread: true })
      return entry && entry.count >= count ? entry : null
    },
    { message: `an entry for ${key} that counts ${count}` }
  )
}

/** The compare state the page view shows: the history overlay and the two picked versions. */
function compareState(page) {
  return page.evaluate(() => ({
    overlay: !!document.querySelector('.page-history'),
    picked: document.querySelectorAll('.page-history-item.is-picked').length,
    url: location.pathname + location.search
  }))
}

before(async () => {
  browser = await launch()
  for (const key of ['manager', 'reader']) {
    ok(await ctx.as(key).put(watchPath), `Watching as ${key}`)
    ok(await markRead(ctx.as(key), sid, plain.id, ['watchedPage']), `Marking read as ${key}`)
  }
})

after(async () => {
  for (const key of ['manager', 'reader']) {
    await ctx.as(key).del(watchPath)
  }
  await browser?.close()
})

describe('10 page change summary', () => {
  test('C1 three saves make one entry that counts 3 for Manager and Reader', async () => {
    for (let i = 1; i <= 3; i++) {
      await save(`C1 save ${i}.`)
    }
    for (const key of ['manager', 'reader']) {
      entries[key] = await unreadEntry(key, { count: 3 })
      assert.equal(entries[key].count, 3)
    }
  })

  test('C2 the entry of Manager carries the compare data', async () => {
    const entry = entries.manager
    assert.equal(entry.data.canCompare, true)
    assert.ok(entry.data.versionId, 'no versionId')
    assert.ok('fromVersionId' in entry.data, 'no fromVersionId')
    compareQuery = `${entry.data.fromVersionId ?? ''},${entry.data.versionId}`
  })

  test('C2 the inbox of Manager shows "See what changed"', async (t) => {
    if (!needBrowser(t, browser)) return
    const { page, close } = await openAs(browser, ctx.as('manager'), '/_inbox/messages', {
      appearance: 'light'
    })
    try {
      await sleep(1000)
      assert.equal(await hasText(page, 'See what changed'), true)
      await screenshot(page, import.meta.filename, 'c2-manager-inbox')
    } finally {
      await close()
    }
  })

  test('C3 the entry of Reader carries no compare data and no link', async (t) => {
    const entry = entries.reader
    assert.notEqual(entry.data.canCompare, true)
    assert.equal('versionId' in entry.data, false)
    if (!needBrowser(t, browser)) return
    const { page, close } = await openAs(browser, ctx.as('reader'), '/_inbox/messages', {
      appearance: 'light'
    })
    try {
      await sleep(1000)
      assert.equal(await hasText(page, 'See what changed'), false)
    } finally {
      await close()
    }
  })

  test('C4 C5 the compare link opens two versions side by side and leaves no compare in the address', async (t) => {
    if (!needBrowser(t, browser)) return
    const { page, close } = await openAs(
      browser,
      ctx.as('manager'),
      `/i/${plain.id}?compare=${compareQuery}`,
      {
        appearance: 'light'
      }
    )
    try {
      await sleep(2500)
      const s = await compareState(page)
      assert.equal(s.overlay, true, 'the history view did not open')
      assert.equal(s.picked, 2, `${s.picked} versions are picked`)
      assert.doesNotMatch(s.url, /compare/)
      await screenshot(page, import.meta.filename, 'c4-compare')
      await page.reload({ waitUntil: 'networkidle0' })
      await sleep(1500)
      const reloaded = await compareState(page)
      assert.equal(reloaded.overlay, false, 'the reload opened the history view again')
    } finally {
      await close()
    }
  })

  test('C6 the copied compare address opens the comparison in a new tab', async (t) => {
    if (!needBrowser(t, browser)) return
    const { page, close } = await openAs(
      browser,
      ctx.as('manager'),
      `/i/${plain.id}?compare=${compareQuery}`
    )
    try {
      await sleep(2500)
      const s = await compareState(page)
      assert.equal(s.overlay, true)
      assert.equal(s.picked, 2)
    } finally {
      await close()
    }
  })

  test('C7 Reader on the compare address gets the permission notice and no comparison', async (t) => {
    if (!needBrowser(t, browser)) return
    const { page, close } = await openAs(
      browser,
      ctx.as('reader'),
      `/i/${plain.id}?compare=${compareQuery}`
    )
    try {
      await sleep(2500)
      assert.equal(
        await hasText(page, 'You do not have permission to compare versions of this page.'),
        true
      )
      const s = await compareState(page)
      assert.equal(s.picked, 0)
      await screenshot(page, import.meta.filename, 'c7-reader-refused')
    } finally {
      await close()
    }
  })

  test('C8 after Manager reads the page, the next entry compares from the version Manager read', async () => {
    const manager = ctx.as('manager')
    await getPage(manager, sid, plain.id)
    ok(await markRead(manager, sid, plain.id, ['watchedPage']), 'Marking the entry read')
    const readVersion = entries.manager.data.versionId
    await save('C8 save.')
    const entry = await unreadEntry('manager')
    assert.equal(entry.data.fromVersionId, readVersion)
    assert.notEqual(entry.data.versionId, readVersion)
  })

  test('C9 C10 the email of Manager has the stats line and the link, and the email of Reader has neither', async (t) => {
    if (!needMail(t)) return
    for (const key of ['manager', 'reader']) {
      await markRead(ctx.as(key), sid, plain.id, ['watchedPage'])
    }
    await clearMessages()
    const since = Date.now() - 1000
    const marker = `C9 marker ${since}`
    ok(
      await savePage(admin, sid, plain.id, ['# Plain', '', 'Line one.', marker, 'Another line.']),
      'Saving the page'
    )
    const manager = await waitForMessage(ctx.account('manager').email, { since })
    const reader = await waitForMessage(ctx.account('reader').email, { since })
    const managerText = `${manager.Text}\n${manager.HTML}`
    const readerText = `${reader.Text}\n${reader.HTML}`
    assert.match(managerText, /\+\d+ \/ -\d+ lines \(changed sections: \d+\)/)
    assert.match(managerText, /See what changed/)
    assert.equal(managerText.includes(marker), false, 'the email of Manager holds page text')
    assert.doesNotMatch(readerText, /lines \(changed sections/)
    assert.doesNotMatch(readerText, /See what changed/)
  })
})
