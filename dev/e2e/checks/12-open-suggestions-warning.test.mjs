// Change 12, the warning about open suggestions. Spec open-suggestions-warning.
// Manual test plan section "Warning about open suggestions", steps O1 to O8.
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { checkContext, ok } from '../lib/api.mjs'
import { clickText, launch, needBrowser, openAs, screenshot } from '../lib/browser.mjs'
import { sleep } from '../lib/wait.mjs'

const ctx = checkContext()
const { sid } = ctx
const managed = ctx.page('managed')
const plain = ctx.page('plain')
const admin = ctx.as('admin')
const editor = ctx.as('editor')
const manager = ctx.as('manager')
const pagePath = `/sites/${sid}/pages/${managed.id}`
const suggestionPath = `${pagePath}/suggestions/self`
let browser = null

/** The dialog, its entries and buttons, the editor mode, and the address. */
function seen(page) {
  return page.evaluate(() => {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const editorStore = pinia._s.get('editor')
    const title = [...document.querySelectorAll('.card-header')].find((e) =>
      /open suggestions/.test(e.innerText)
    )
    const card = title?.closest('.w-card')
    const visible = !!card && card.getBoundingClientRect().width > 0
    return {
      url: location.pathname + location.search,
      title: visible ? title.innerText.trim() : null,
      dialog: visible,
      entries: visible
        ? [...card.querySelectorAll('.w-list .w-item')].map((i) =>
            i.innerText.replace(/\s+/g, ' ').trim()
          )
        : [],
      editor: editorStore?.isActive ? editorStore.mode : null
    }
  })
}

async function clickEdit(page) {
  const clicked = await clickText(page, /^Edit$/, { selector: 'button' })
  await sleep(2500)
  return clicked
}

async function clickDialog(page, re) {
  const clicked = await clickText(page, re, { scope: '.w-card', selector: 'button' })
  await sleep(1500)
  return clicked
}

before(async () => {
  browser = await launch()
  ok(
    await admin.put(`${pagePath}/managers`, {
      isManaged: true,
      users: [ctx.account('manager').id],
      groups: []
    }),
    'Making the page managed'
  )
  await editor.del(suggestionPath)
  ok(
    await editor.put(suggestionPath, { content: '# Managed\n\nOpen suggestion of Editor.\n' }),
    'Sending the suggestion'
  )
})

after(async () => {
  await editor.del(suggestionPath)
  await admin.put(`${pagePath}/managers`, { isManaged: false, users: [], groups: [] })
  await browser?.close()
})

describe('12 open suggestions warning', () => {
  test('O1 O2 Edit shows the dialog first, and Go back returns to reading mode', async (t) => {
    if (!needBrowser(t, browser)) return
    const { page, close } = await openAs(browser, manager, `/${managed.path}`, {
      appearance: 'light'
    })
    try {
      assert.equal(await clickEdit(page), true, 'no Edit button')
      let s = await seen(page)
      assert.equal(s.dialog, true)
      assert.match(s.title, /This page has open suggestions/)
      assert.equal(s.entries.length, 1)
      assert.match(s.entries[0], /Editor/)
      assert.equal(s.editor, null)
      await screenshot(page, import.meta.filename, 'o1-dialog')
      await clickDialog(page, /^Go back$/i)
      s = await seen(page)
      assert.equal(s.dialog, false)
      assert.equal(s.editor, null)
      assert.equal(s.url, `/${managed.path}`)
      await page.goBack({ waitUntil: 'networkidle0' }).catch(() => null)
      await sleep(1500)
      s = await seen(page)
      assert.equal(s.editor, null, 'Back opened the editor')
    } finally {
      await close()
    }
  })

  test('O3 Review opens the review screen of that suggestion', async (t) => {
    if (!needBrowser(t, browser)) return
    const { page, close } = await openAs(browser, manager, `/${managed.path}`)
    try {
      await clickEdit(page)
      assert.equal(await clickDialog(page, /^Review$/i), true)
      await sleep(1500)
      const s = await seen(page)
      assert.match(s.url, /^\/_inbox\/review\/[0-9a-f-]+/)
      assert.equal(s.editor, null)
    } finally {
      await close()
    }
  })

  test('O4 "Edit the live page anyway" opens the editor in edit mode', async (t) => {
    if (!needBrowser(t, browser)) return
    const { page, close } = await openAs(browser, manager, `/${managed.path}`)
    try {
      await clickEdit(page)
      assert.equal((await seen(page)).dialog, true)
      await clickDialog(page, /^Edit the live page anyway$/i)
      const s = await seen(page)
      assert.equal(s.dialog, false)
      assert.equal(s.editor, 'edit')
    } finally {
      await close()
    }
  })

  test('O5 the edit address shows the same dialog before the editor', async (t) => {
    if (!needBrowser(t, browser)) return
    const { page, close } = await openAs(browser, manager, `/_edit/${managed.path}`)
    try {
      await sleep(1500)
      const s = await seen(page)
      assert.equal(s.dialog, true)
      assert.equal(s.editor, null)
    } finally {
      await close()
    }
  })

  test('O6 Edit on a page that is not managed opens the editor at once', async (t) => {
    if (!needBrowser(t, browser)) return
    const { page, close } = await openAs(browser, manager, `/${plain.path}`)
    try {
      await clickEdit(page)
      const s = await seen(page)
      assert.equal(s.dialog, false)
      assert.equal(s.editor, 'edit')
    } finally {
      await close()
    }
  })

  test('O7 Continue Suggestion opens suggest mode with no dialog', async (t) => {
    if (!needBrowser(t, browser)) return
    const { page, close } = await openAs(browser, editor, `/${managed.path}`, {
      appearance: 'light'
    })
    try {
      assert.equal(await clickText(page, /^Continue Suggestion$/, { selector: 'button' }), true)
      await sleep(2500)
      const s = await seen(page)
      assert.equal(s.dialog, false)
      assert.equal(s.editor, 'suggest')
    } finally {
      await close()
    }
  })

  test('O8 at 390 pixels the dialog fits with no sideways scroll', async (t) => {
    if (!needBrowser(t, browser)) return
    // -> At this width the header has no text button Edit, so the check opens the edit address
    const { page, close } = await openAs(browser, manager, `/_edit/${managed.path}`, {
      width: 390,
      height: 844
    })
    try {
      await sleep(1500)
      const s = await seen(page)
      assert.equal(s.dialog, true)
      const widths = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        viewport: window.innerWidth
      }))
      assert.ok(
        widths.scroll <= widths.viewport,
        `scrollWidth ${widths.scroll} > ${widths.viewport}`
      )
      await screenshot(page, import.meta.filename, 'o8-phone')
    } finally {
      await close()
    }
  })
})
