// Change 16, the last-edited line on a printed page. Spec page-print-header.
// Manual test plan section "Printed page", steps P1 to P6.
//
// Each step renders under the print media type and saves a PDF render. No step opens a print dialog.
// The after hook puts back "Last Edited By", "Print QR Code", and the page property as it found them.
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { checkContext, getPage, ok } from '../lib/api.mjs'
import { launch, needBrowser, openAs, printRender } from '../lib/browser.mjs'
import { sleep } from '../lib/wait.mjs'

const ctx = checkContext()
const { sid } = ctx
const admin = ctx.as('admin')
const print = ctx.page('print')
const pagePath = `/sites/${sid}/pages/${print.id}`
let browser = null
let found = null

async function features() {
  return ok(await admin.get('/bootstrap'), 'Reading the bootstrap').json.site.features ?? {}
}

function setFeatures(values) {
  return admin.put(`/sites/${sid}`, { features: values })
}

/** The print-only header parts, read under the print media type. */
function printParts(page) {
  return page.evaluate(() => {
    const meta = document.querySelector('.page-header-print-meta')
    const qr = document.querySelector('.page-header-print-qr')
    const metaStyle = meta ? getComputedStyle(meta) : null
    return {
      meta: meta && metaStyle.display !== 'none' ? meta.innerText.trim() : null,
      metaColor: metaStyle?.color ?? null,
      qr: !!qr && getComputedStyle(qr).display !== 'none' && !!qr.querySelector('svg')
    }
  })
}

async function renderAs(client, name, urlPath = `/${print.path}`, appearance = 'light') {
  const view = await openAs(browser, client, urlPath, { appearance })
  try {
    await sleep(1000)
    await printRender(view.page, import.meta.filename, name)
    return await printParts(view.page)
  } finally {
    await view.close()
  }
}

before(async () => {
  browser = await launch()
  const f = await features()
  const page = await getPage(admin, sid, print.id)
  found = {
    lastEditedBy: f.lastEditedBy,
    printQrCode: f.printQrCode,
    showLastEditedBy: page.showLastEditedBy
  }
})

after(async () => {
  if (found) {
    await setFeatures({
      lastEditedBy: found.lastEditedBy ?? true,
      printQrCode: found.printQrCode ?? false
    })
    await admin.patch(pagePath, { showLastEditedBy: found.showLastEditedBy ?? true })
  }
  await admin.put('/users/profile', { appearance: 'site' })
  await browser?.close()
})

describe('16 page print header', () => {
  test('P1 the printed header shows "Last edited by" with the editor and the date in dark text', async (t) => {
    if (!needBrowser(t, browser)) return
    const parts = await renderAs(ctx.as('reader'), 'p1-reader')
    assert.match(parts.meta ?? '', /^Last edited by .+ on .+/)
    assert.equal(parts.metaColor, 'rgb(51, 51, 51)')
  })

  test('P2 the line prints with Allow Last Edited By turned off', async (t) => {
    ok(await setFeatures({ lastEditedBy: false }), 'Turning Last Edited By off')
    if (!needBrowser(t, browser)) return
    const parts = await renderAs(ctx.as('reader'), 'p2-site-switch-off')
    assert.match(parts.meta ?? '', /^Last edited by /)
  })

  test('P3 the line prints with the page property Show Last Edited By turned off', async (t) => {
    ok(await setFeatures({ lastEditedBy: true }), 'Turning Last Edited By on')
    ok(await admin.patch(pagePath, { showLastEditedBy: false }), 'Turning the page property off')
    if (!needBrowser(t, browser)) return
    const parts = await renderAs(ctx.as('reader'), 'p3-page-property-off')
    assert.match(parts.meta ?? '', /^Last edited by /)
  })

  test('P4 the line prints in dark text from the dark theme', async (t) => {
    if (!needBrowser(t, browser)) return
    const parts = await renderAs(admin, 'p4-dark', `/${print.path}`, 'dark')
    assert.match(parts.meta ?? '', /^Last edited by /)
    assert.equal(parts.metaColor, 'rgb(51, 51, 51)')
  })

  test('P5 the line does not print while the editor is open', async (t) => {
    if (!needBrowser(t, browser)) return
    const parts = await renderAs(admin, 'p5-editor', `/_edit/${print.path}`)
    assert.equal(parts.meta, null)
  })

  test('P6 Print QR Code adds a QR code beside the line, and off prints none', async (t) => {
    ok(await setFeatures({ printQrCode: true }), 'Turning Print QR Code on')
    const on = await getPage(admin, sid, print.id)
    assert.ok(on.printQrCode, 'the page carries no printQrCode with the setting on')
    ok(await setFeatures({ printQrCode: false }), 'Turning Print QR Code off')
    const off = await getPage(admin, sid, print.id)
    assert.equal(off.printQrCode ?? null, null)
    if (!needBrowser(t, browser)) return
    ok(await setFeatures({ printQrCode: true }), 'Turning Print QR Code on')
    const withQr = await renderAs(ctx.as('reader'), 'p6-qr-on')
    assert.equal(withQr.qr, true)
    assert.match(withQr.meta ?? '', /^Last edited by /)
    ok(await setFeatures({ printQrCode: false }), 'Turning Print QR Code off')
    const withoutQr = await renderAs(ctx.as('reader'), 'p6-qr-off')
    assert.equal(withoutQr.qr, false)
  })
})
