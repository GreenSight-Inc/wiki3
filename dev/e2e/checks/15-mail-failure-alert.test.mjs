// Change 15, the mail failure alert. Spec mail-failure-alert.
// Manual test plan section "Mail failure banner", steps B1 to B9, plus the timeout through the silent
// server on port 2600 and the connection failure through the closed port 2599.
//
// The whole file needs Mailpit and SQL, so it skips on the laptop target. The reason of a failure is
// read from the settings row mailFailure through the SQL helper. The after hook points mail back at
// Mailpit and dismisses the alert.
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { checkContext, ok } from '../lib/api.mjs'
import { clickText, launch, needBrowser, openAs, screenshot } from '../lib/browser.mjs'
import { clearMessages, waitForMessage } from '../lib/mail.mjs'
import { sql } from '../lib/stack.mjs'
import { sleep } from '../lib/wait.mjs'
import { mailpitConfig } from '../bin/seed.mjs'

const ctx = checkContext()
const skip =
  ctx.target.name === 'laptop'
    ? 'needs Mailpit and SQL, which the laptop target does not have'
    : false
const { sid } = ctx
const admin = ctx.as('admin')
const plain = ctx.page('plain')
const silentHost = process.env.E2E_SILENT_HOST || 'silent'
const created = []
let browser = null

async function alert() {
  return ok(await admin.get('/system/notifications/mail-alert'), 'Reading the mail alert').json
}

async function lastReason() {
  const rows = await sql(
    `SELECT value->'failed'->>'lastReason' AS reason FROM wiki.settings WHERE key = 'mailFailure'`
  )
  return rows[0]?.reason ?? null
}

function pointMailAt(port) {
  return admin.put('/mail/config', {
    host: silentHost,
    port,
    secure: false,
    senderEmail: 'wiki@example.com'
  })
}

/** Creates an account with a welcome mail, which the broken mail settings make fail. */
async function welcomeMail(tag) {
  const email = `e2e-mail-${tag}-${Date.now()}@example.com`
  const res = await admin.post('/users', {
    name: `Mail ${tag}`,
    email,
    password: `${Date.now()}-${tag}-not-a-login`,
    sendWelcomeEmail: true,
    sendWelcomeEmailFromSiteId: sid
  })
  if (res.json?.id) created.push(res.json.id)
  return res
}

/** The banner as the page shows it. */
function banner(page) {
  return page.evaluate(() => {
    const b = document.querySelector('.mail-alert-banner')
    return {
      count: document.querySelectorAll('.mail-alert-banner').length,
      text: b?.innerText.replace(/\s+/g, ' ').trim() ?? null,
      buttons: b
        ? [...b.querySelectorAll('button, a')].map((x) => x.innerText.trim()).filter(Boolean)
        : [],
      textBox:
        b?.querySelector('.mail-alert-banner__text, p, div')?.getBoundingClientRect().toJSON() ??
        null,
      buttonBoxes: b
        ? [...b.querySelectorAll('button, a')].map((x) => x.getBoundingClientRect().toJSON())
        : [],
      docWidth: document.documentElement.scrollWidth,
      viewport: window.innerWidth
    }
  })
}

before(async () => {
  if (skip) return
  browser = await launch()
  ok(await admin.post('/system/notifications/mail-alert/dismiss'), 'Dismissing the alert')
})

after(async () => {
  if (skip) return
  await admin.put('/mail/config', mailpitConfig(process.env.E2E_MODE))
  await admin.post('/system/notifications/mail-alert/dismiss')
  for (const id of created) {
    await admin.del(`/users/${id}`)
  }
  await admin.put('/users/profile', { appearance: 'site' })
  await browser?.close()
})

describe('15 mail failure alert', { skip }, () => {
  test('B1 no banner while mail works', async (t) => {
    assert.equal((await alert()).failedCount, 0)
    if (!needBrowser(t, browser)) return
    const { page, close } = await openAs(browser, admin, `/${plain.path}`, { appearance: 'light' })
    try {
      assert.equal((await banner(page)).count, 0)
    } finally {
      await close()
    }
  })

  test('B2 B3 a welcome mail to the closed port fails and is reported, with the reason connection', async () => {
    ok(await pointMailAt(2599), 'Pointing mail at the closed port')
    const res = ok(await welcomeMail('closed'), 'Creating the account')
    assert.ok(res.json.welcomeEmailError, 'the reply carries no warning')
    assert.equal(await lastReason(), 'connection')
  })

  test('B4 the banner counts one other failed email', async (t) => {
    const a = await alert()
    assert.equal(a.otherMailCount, 1)
    if (!needBrowser(t, browser)) return
    const { page, close } = await openAs(browser, admin, `/${plain.path}`, { appearance: 'light' })
    try {
      const b = await banner(page)
      assert.equal(b.count, 1)
      assert.match(b.text, /Email is failing/)
      assert.match(b.text, /1 other email failed to send recently/)
      assert.match(b.text, /Send a test email to see the cause/)
      for (const label of ['Mail Settings', 'Dismiss']) {
        assert.ok(b.buttons.includes(label), `no ${label} button: ${b.buttons.join(', ')}`)
      }
      // -> No notification failed, so the banner offers no way to Notification Settings
      assert.equal(b.buttons.includes('Notification Settings'), false)
      await screenshot(page, import.meta.filename, 'b4-banner')
    } finally {
      await close()
    }
  })

  test('B5 a failed test mail does not grow the count', async () => {
    const before = (await alert()).otherMailCount
    const res = await admin.post('/mail/test', { recipient: 'e2e-test@example.com' })
    assert.notEqual(res.status, 200)
    assert.equal((await alert()).otherMailCount, before)
  })

  test('B9 at 390 pixels the banner text runs across and the buttons sit below it', async (t) => {
    if (!needBrowser(t, browser)) return
    const { page, close } = await openAs(browser, admin, `/${plain.path}`, {
      width: 390,
      height: 844
    })
    try {
      const b = await banner(page)
      assert.equal(b.count, 1)
      assert.ok(b.docWidth <= b.viewport, `scrollWidth ${b.docWidth} > ${b.viewport}`)
      const textBottom = b.textBox ? b.textBox.top + 1 : 0
      assert.ok(
        b.buttonBoxes.every((box) => box.top >= textBottom),
        'a button sits beside the text'
      )
      await screenshot(page, import.meta.filename, 'b9-phone')
    } finally {
      await close()
    }
  })

  test(
    'timeout a welcome mail to the silent server fails with the reason timeout',
    { timeout: 150_000 },
    async () => {
      ok(await pointMailAt(2600), 'Pointing mail at the silent server')
      // -> One count per template and kind each second, so the throttle of the last count is over
      await sleep(1500)
      const res = ok(await welcomeMail('silent'), 'Creating the account')
      assert.ok(res.json.welcomeEmailError, 'the reply carries no warning')
      assert.equal(await lastReason(), 'timeout')
    }
  )

  test('B6 Editor sees no banner and may not read the alert', async (t) => {
    const res = await ctx.as('editor').get('/system/notifications/mail-alert')
    assert.equal(res.status, 403)
    if (!needBrowser(t, browser)) return
    const { page, close } = await openAs(browser, ctx.as('editor'), `/${plain.path}`, {
      appearance: 'light'
    })
    try {
      assert.equal((await banner(page)).count, 0)
    } finally {
      await close()
    }
  })

  test('B7 Dismiss hides the banner for good and writes the audit entry', async (t) => {
    if (needBrowser(t, browser)) {
      const { page, close } = await openAs(browser, admin, `/${plain.path}`, {
        appearance: 'light'
      })
      try {
        assert.equal(await clickText(page, /^Dismiss$/i, { scope: '.mail-alert-banner' }), true)
        await sleep(1500)
        await page.reload({ waitUntil: 'networkidle0' })
        await sleep(1000)
        assert.equal((await banner(page)).count, 0)
      } finally {
        await close()
      }
    } else {
      ok(await admin.post('/system/notifications/mail-alert/dismiss'), 'Dismissing')
    }
    assert.equal((await alert()).failedCount, 0)
    const audit = ok(
      await admin.get('/audit?action=dismissMailAlert&limit=5'),
      'Reading the audit log'
    )
    assert.ok(audit.json.entries.length > 0, 'no dismissMailAlert entry')
  })

  test('B8 mail back at Mailpit delivers the test mail and shows no banner', async () => {
    ok(
      await admin.put('/mail/config', mailpitConfig(process.env.E2E_MODE)),
      'Restoring the mail settings'
    )
    await clearMessages()
    const since = Date.now() - 1000
    ok(
      await admin.post('/mail/test', { recipient: 'e2e-back@example.com' }),
      'Sending the test mail'
    )
    assert.ok(await waitForMessage('e2e-back@example.com', { since }))
    assert.equal((await alert()).failedCount, 0)
  })
})
