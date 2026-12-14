// Change 11, managed pages. Specs page-managers, managed-page-publishing, and managed-page-suggestions.
// Manual test plan section "Managed pages", steps M1 to M14.
//
// Known product note, see design.md D16 of change 17: Editor still sees the Page Properties button on
// a managed page. No spec decides the button, so this file asserts only what the spec says: a direct
// save by Editor answers 403 with pageManaged.
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { checkContext, getPage, inboxFor, markRead, ok, savePage } from '../lib/api.mjs'
import { clickText, hasText, launch, needBrowser, openAs, screenshot } from '../lib/browser.mjs'
import { sleep, waitFor } from '../lib/wait.mjs'

const ctx = checkContext()
const { sid } = ctx
const managed = ctx.page('managed')
const admin = ctx.as('admin')
const editor = ctx.as('editor')
const manager = ctx.as('manager')
const pagePath = `/sites/${sid}/pages/${managed.id}`
const suggestionPath = `${pagePath}/suggestions/self`
let browser = null

const SUGGESTION = {
  content: '# Managed\n\nSuggested text.\n',
  title: 'Managed, retitled',
  description: 'Suggested description',
  tags: ['e2e-added']
}

function body(page) {
  return page.evaluate(() => document.body.innerText)
}

async function buttons(page) {
  return page.$$eval('button', (els) => els.map((b) => b.innerText.trim()).filter(Boolean))
}

async function submissionOfPage(client = manager) {
  const res = ok(await client.get(`/sites/${sid}/approvals/submissions`), 'Listing the suggestions')
  return res.json.find((s) => (s.pageId ?? s.page?.id) === managed.id) ?? null
}

async function makeManaged(on = true) {
  return ok(
    await admin.put(`${pagePath}/managers`, {
      isManaged: on,
      users: on ? [ctx.account('manager').id] : [],
      groups: []
    }),
    'Writing the managers'
  )
}

before(async () => {
  browser = await launch()
  await editor.del(suggestionPath)
  await markRead(editor, sid, managed.id, ['suggestionReviewed'])
})

after(async () => {
  await editor.del(suggestionPath)
  await admin.patch(pagePath, { allowContributions: true })
  await admin.put(`${pagePath}/managers`, { isManaged: false, users: [], groups: [] })
  await browser?.close()
})

describe('11 managed pages', () => {
  test('M1 the page becomes managed with Manager as its manager', async (t) => {
    const res = await makeManaged(true)
    assert.equal(res.json.isManaged, true)
    assert.deepEqual(
      res.json.managers.users.map((u) => u.id),
      [ctx.account('manager').id]
    )
    if (!needBrowser(t, browser)) return
    const { page, close } = await openAs(browser, admin, `/${managed.path}`, {
      appearance: 'light'
    })
    try {
      assert.equal(await hasText(page, 'Managed page'), true)
      await screenshot(page, import.meta.filename, 'm1-managed-label')
    } finally {
      await close()
    }
  })

  /** Hovers over the label "Managed page" and returns the text of the page with the tooltip. */
  async function managedTooltip(client) {
    const view = await openAs(browser, client, `/${managed.path}`, { appearance: 'light' })
    try {
      for (const handle of await view.page.$$('span, .w-chip, [data-tooltip-anchor]')) {
        const text = await handle.evaluate((e) => e.innerText?.trim())
        if (text === 'Managed page' && (await handle.boundingBox())) {
          await handle.hover()
          break
        }
      }
      await sleep(800)
      return await body(view.page)
    } finally {
      await view.close()
    }
  }

  // -> The server names the managers only to a holder of write:pages or manage:pages (spec
  //    page-managers). Reader holds read:pages only, so the tooltip of Reader is the plain hint.
  test('M2 Reader sees the label with the hint and no manager names', async (t) => {
    const page = await getPage(ctx.as('reader'), sid, managed.id)
    assert.equal(page.isManaged, true)
    assert.equal(page.managers ?? null, null)
    if (!needBrowser(t, browser)) return
    const text = await managedTooltip(ctx.as('reader'))
    assert.match(text, /Only its managers publish changes to this page directly\./)
    assert.doesNotMatch(text, /Managed by/)
  })

  test('M2 Editor sees who manages the page', async (t) => {
    const page = await getPage(editor, sid, managed.id)
    assert.deepEqual(
      page.managers.users.map((u) => u.id),
      [ctx.account('manager').id]
    )
    if (!needBrowser(t, browser)) return
    assert.match(await managedTooltip(editor), /Managed by Manager/)
  })

  test('M3 Editor sees Suggest Edits and no Edit button', async (t) => {
    if (!needBrowser(t, browser)) return
    const { page, close } = await openAs(browser, editor, `/${managed.path}`, {
      appearance: 'light'
    })
    try {
      const labels = await buttons(page)
      assert.ok(labels.includes('Suggest Edits'), `buttons: ${labels.join(', ')}`)
      assert.equal(labels.includes('Edit'), false)
    } finally {
      await close()
    }
  })

  test('M4 Suggest Edits opens the editor under the managed banner', async (t) => {
    if (!needBrowser(t, browser)) return
    const { page, close } = await openAs(browser, editor, `/${managed.path}`, {
      appearance: 'light'
    })
    try {
      assert.equal(await clickText(page, /^Suggest Edits$/), true)
      await sleep(2500)
      assert.match(await body(page), /This page is managed\./)
      await screenshot(page, import.meta.filename, 'm4-suggest-banner')
    } finally {
      await close()
    }
  })

  test('M3 a direct save by Editor answers 403 with pageManaged', async () => {
    const res = await savePage(editor, sid, managed.id, ['# Managed', '', 'Direct save.'])
    assert.equal(res.status, 403)
    assert.match(JSON.stringify(res.json), /pageManaged/)
  })

  test('M5 the suggestion is sent and the live page keeps its text, title, and tags', async () => {
    const before = await getPage(admin, sid, managed.id, { withContent: true })
    ok(await editor.put(suggestionPath, SUGGESTION), 'Sending the suggestion')
    const after = await getPage(admin, sid, managed.id, { withContent: true })
    assert.equal(after.content, before.content)
    assert.equal(after.title, before.title)
    assert.deepEqual(after.tags, before.tags)
  })

  test('M6 Editor sees Continue Suggestion', async (t) => {
    const page = await getPage(editor, sid, managed.id)
    assert.equal(page.viewer?.hasOpenSuggestion, true)
    if (!needBrowser(t, browser)) return
    const view = await openAs(browser, editor, `/${managed.path}`, { appearance: 'light' })
    try {
      assert.ok((await buttons(view.page)).includes('Continue Suggestion'))
    } finally {
      await view.close()
    }
  })

  test('M7 Manager sees the suggestion of Editor waiting for review', async () => {
    const page = await getPage(manager, sid, managed.id)
    const pending = page.viewer?.pendingSubmissions ?? []
    assert.equal(pending.length, 1)
    assert.equal(pending[0].author?.name, 'Editor')
  })

  test('M8 the review shows the proposed title and the added tag', async (t) => {
    const sub = await submissionOfPage()
    assert.ok(sub, 'Manager does not see the suggestion')
    const detail = ok(
      await manager.get(`/sites/${sid}/approvals/submissions/${sub.id}`),
      'Reading the suggestion'
    )
    assert.equal(detail.json.proposed?.title, SUGGESTION.title)
    assert.deepEqual(detail.json.proposed?.tags, SUGGESTION.tags)
    if (!needBrowser(t, browser)) return
    const view = await openAs(browser, manager, `/_inbox/review/${sub.id}?from=page`, {
      appearance: 'light'
    })
    try {
      await sleep(1500)
      const text = await body(view.page)
      assert.match(text, /Proposed property changes/)
      assert.match(text, /Managed, retitled/)
      assert.match(text, /e2e-added/)
      await screenshot(view.page, import.meta.filename, 'm8-review-card')
    } finally {
      await view.close()
    }
  })

  test('M9 a declined suggestion notifies Editor and leaves the page unchanged', async () => {
    const before = await getPage(admin, sid, managed.id, { withContent: true })
    const sub = await submissionOfPage()
    ok(
      await manager.post(`/sites/${sid}/approvals/submissions/${sub.id}/reject`, {
        comment: 'Please cite a source.'
      }),
      'Declining'
    )
    const entry = await waitFor(
      async () =>
        (
          await inboxFor(editor, sid, managed.id, { category: 'suggestionReviewed', unread: true })
        )[0],
      { message: 'the decline entry of Editor' }
    )
    assert.match(JSON.stringify(entry), /declined/)
    const after = await getPage(admin, sid, managed.id, { withContent: true })
    assert.equal(after.content, before.content)
  })

  test('M10 an accepted suggestion goes live with Editor as the author', async () => {
    await markRead(editor, sid, managed.id, ['suggestionReviewed'])
    const content = '# Managed\n\nAccepted text.\n'
    ok(await editor.put(suggestionPath, { content }), 'Sending the second suggestion')
    const sub = await submissionOfPage()
    ok(
      await manager.post(`/sites/${sid}/approvals/submissions/${sub.id}/approve`, {
        content,
        render: '<h1>Managed</h1><p>Accepted text.</p>'
      }),
      'Accepting'
    )
    const page = await getPage(admin, sid, managed.id, { withContent: true })
    assert.equal(page.content, content)
    const history = ok(await admin.get(`${pagePath}/history`), 'Reading the history').json
    const newest = [...history].sort(
      (a, b) => Date.parse(b.versionDate) - Date.parse(a.versionDate)
    )[0]
    assert.equal(newest.author?.id, ctx.account('editor').id)
    const entry = await waitFor(
      async () =>
        (
          await inboxFor(editor, sid, managed.id, { category: 'suggestionReviewed', unread: true })
        )[0],
      { message: 'the accept entry of Editor' }
    )
    assert.match(JSON.stringify(entry), /accepted|approved/)
  })

  test('M11 Manager saves the managed page directly', async () => {
    ok(
      await savePage(manager, sid, managed.id, ['# Managed', '', 'Saved by Manager.']),
      'Saving as Manager'
    )
  })

  test('M12 a withdrawn suggestion leaves the review list', async () => {
    ok(await editor.put(suggestionPath, { content: '# Managed\n\nTo withdraw.\n' }), 'Sending')
    assert.ok(await submissionOfPage(), 'the suggestion is not in the list')
    const res = await editor.del(suggestionPath)
    assert.equal(res.status, 204)
    assert.equal(await submissionOfPage(), null)
  })

  test('M13 closed to suggestions refuses Editor and shows the label', async (t) => {
    ok(await admin.patch(pagePath, { allowContributions: false }), 'Closing suggestions')
    const res = await editor.put(suggestionPath, { content: 'closed?' })
    assert.equal(res.status, 403)
    assert.match(JSON.stringify(res.json), /pageManagedClosed/)
    if (!needBrowser(t, browser)) return
    const view = await openAs(browser, editor, `/${managed.path}`, { appearance: 'light' })
    try {
      assert.equal(await hasText(view.page, 'Closed to suggestions'), true)
      assert.equal((await buttons(view.page)).includes('Suggest Edits'), false)
    } finally {
      await view.close()
    }
  })

  test('M14 suggestions open again and the page is no longer managed', async (t) => {
    ok(await admin.patch(pagePath, { allowContributions: true }), 'Opening suggestions')
    const res = await makeManaged(false)
    assert.equal(res.json.isManaged, false)
    if (!needBrowser(t, browser)) return
    const view = await openAs(browser, editor, `/${managed.path}`, { appearance: 'light' })
    try {
      assert.equal(await hasText(view.page, 'Managed page'), false)
      assert.ok((await buttons(view.page)).includes('Edit'))
    } finally {
      await view.close()
    }
  })
})
