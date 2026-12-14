// Smoke check: the bootstrap, a session for every fixture account, a test mail, and one screenshot.
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { checkContext, needMail } from '../lib/api.mjs'
import { launch, needBrowser, openAs, screenshot } from '../lib/browser.mjs'
import { clearMessages, waitForMessage } from '../lib/mail.mjs'

const ctx = checkContext()
let browser = null

before(async () => {
  browser = await launch()
})
after(async () => {
  await browser?.close()
})

describe('smoke', () => {
  test('the bootstrap answers with the seeded site', async () => {
    const res = await ctx.as('admin').get('/bootstrap')
    assert.equal(res.status, 200)
    assert.equal(res.json.site.id, ctx.sid)
  })

  for (const key of ['admin', 'manager', 'editor', 'reader']) {
    test(`${key} holds a session`, async () => {
      const res = await ctx.as(key).get('/users/whoami')
      assert.equal(res.status, 200)
      assert.equal(res.json.authenticated, true)
      assert.equal(res.json.id, ctx.account(key).id)
    })
  }

  test('a test mail reaches Mailpit', async (t) => {
    if (!needMail(t)) return
    await clearMessages()
    const since = Date.now() - 1000
    const res = await ctx.as('admin').post('/mail/test', { recipient: 'e2e-smoke@example.com' })
    assert.equal(res.status, 200, JSON.stringify(res.json))
    const mail = await waitForMessage('e2e-smoke@example.com', { since })
    assert.ok(mail.Subject, 'the test mail has no subject')
  })

  test('test/plain renders in the browser', async (t) => {
    if (!needBrowser(t, browser)) return
    const { page, close } = await openAs(browser, ctx.as('reader'), `/${ctx.page('plain').path}`)
    try {
      const text = await page.evaluate(() => document.body.innerText)
      assert.match(text, /Line one\./)
      await screenshot(page, import.meta.filename, 'plain-reader')
      assert.deepEqual(page.errors, [])
    } finally {
      await close()
    }
  })
})
