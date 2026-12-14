// Change 14, the loading animation of a site. Spec site-loading-animation.
// Manual test plan section "Loading animation", steps L1, L3, and L6 to L10. The after hook puts the
// three theme values back to what this file found.
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { checkContext, ok } from '../lib/api.mjs'
import { clickText, launch, needBrowser, openAs, screenshot, store } from '../lib/browser.mjs'
import { sleep } from '../lib/wait.mjs'

const PRESETS = [
  'ring',
  'atom',
  'orbit',
  'radar',
  'half-circle',
  'hollow-dots',
  'scaling-squares',
  'swapping-squares',
  'fulfilling-square',
  'semipolar',
  'flower',
  'trinity-rings'
]
const PINK = '#E91E63'
const PINK_RGB = 'rgb(233, 30, 99)'

const ctx = checkContext()
const { sid } = ctx
const admin = ctx.as('admin')
const plain = ctx.page('plain')
let browser = null
let found = null

async function theme() {
  const res = ok(await admin.get('/bootstrap'), 'Reading the bootstrap')
  const t = res.json.site.theme ?? {}
  return {
    loadingAnimation: t.loadingAnimation,
    loadingColor: t.loadingColor,
    loadingSpeed: t.loadingSpeed
  }
}

function setTheme(values) {
  return admin.put(`/sites/${sid}/theme`, values)
}

/** The class, the color, and the longest animation duration in seconds of the first animation under `root`. */
function animation(page, root) {
  return page.$eval(root, (r) => {
    const el = r.matches('.w-loading-animation') ? r : r.querySelector('.w-loading-animation')
    if (!el) return null
    let longest = 0
    for (const box of [el, ...el.querySelectorAll('.w-loading-animation__part')]) {
      for (const pseudo of [null, '::before']) {
        const cs = getComputedStyle(box, pseudo)
        if (cs.animationName && cs.animationName !== 'none') {
          const seconds = cs.animationDuration
            .split(',')
            .map((d) => (d.endsWith('ms') ? parseFloat(d) / 1000 : parseFloat(d)))
          longest = Math.max(longest, ...seconds)
        }
      }
    }
    return {
      cls: el.className,
      color: getComputedStyle(el).color,
      inlineColor: el.style.color,
      seconds: longest
    }
  })
}

/** Opens test/plain and holds the header load indicator on screen. */
async function headerIndicator(options = {}) {
  const view = await openAs(browser, admin, `/${plain.path}`, { appearance: 'light', ...options })
  await store(view.page, 'common', 's.routerLoading = true')
  await sleep(500)
  return view
}

before(async () => {
  browser = await launch()
  found = await theme()
})

after(async () => {
  if (found) await setTheme(found)
  await browser?.close()
})

describe('14 site loading animation', () => {
  test('L1 the Theme card shows the stored animation, color, and speed with a preview', async (t) => {
    const current = await theme()
    if (ctx.target.name === 'stack') {
      assert.deepEqual(current, { loadingAnimation: 'ring', loadingColor: '', loadingSpeed: 100 })
    }
    if (!needBrowser(t, browser)) return
    const { page, close } = await openAs(browser, admin, `/_admin/${sid}/theme`, {
      appearance: 'light'
    })
    try {
      await page.waitForSelector('[role="figure"][aria-label="Preview"]', {
        visible: true,
        timeout: 15_000
      })
      const text = await page.evaluate(() => document.body.innerText)
      assert.match(text, /Loading and Saving Animation/)
      const a = await animation(page, '[role="figure"][aria-label="Preview"]')
      assert.match(a.cls, new RegExp(`w-loading-animation--${current.loadingAnimation}\\b`))
    } finally {
      await close()
    }
  })

  test('L3 Orbit in pink at 200% stays after a reload of the admin page', async (t) => {
    ok(
      await setTheme({ loadingAnimation: 'orbit', loadingColor: PINK, loadingSpeed: 200 }),
      'Writing the theme'
    )
    assert.deepEqual(await theme(), {
      loadingAnimation: 'orbit',
      loadingColor: PINK,
      loadingSpeed: 200
    })
    if (!needBrowser(t, browser)) return
    const { page, close } = await openAs(browser, admin, `/_admin/${sid}/theme`)
    try {
      await page.waitForSelector('[role="figure"][aria-label="Preview"]', {
        visible: true,
        timeout: 15_000
      })
      const a = await animation(page, '[role="figure"][aria-label="Preview"]')
      assert.match(a.cls, /w-loading-animation--orbit\b/)
      assert.equal(a.color, PINK_RGB)
    } finally {
      await close()
    }
  })

  test('L2 one screenshot of the header indicator per preset', async (t) => {
    if (!needBrowser(t, browser)) return
    for (const preset of PRESETS) {
      ok(
        await setTheme({ loadingAnimation: preset, loadingColor: '', loadingSpeed: 100 }),
        `Writing ${preset}`
      )
      const { page, close } = await headerIndicator()
      try {
        const handle = await page.$('header .w-loading-animation')
        assert.ok(handle, `no header indicator for ${preset}`)
        const box = await handle.boundingBox()
        assert.ok(box && box.width > 0, `the ${preset} indicator is not visible`)
        assert.match((await animation(page, 'header')).cls, new RegExp(`--${preset}\\b`))
        await screenshot(page, import.meta.filename, `preset-${preset}`, {
          clip: {
            x: Math.max(box.x - 30, 0),
            y: Math.max(box.y - 20, 0),
            width: box.width + 60,
            height: box.height + 40
          }
        })
      } finally {
        await close()
      }
    }
  })

  test('L6 Automatic color uses the theme accent again', async (t) => {
    ok(
      await setTheme({ loadingAnimation: 'orbit', loadingColor: '', loadingSpeed: 100 }),
      'Writing the theme'
    )
    if (!needBrowser(t, browser)) return
    const { page, close } = await headerIndicator()
    try {
      const a = await animation(page, 'header')
      assert.equal(a.inlineColor, '')
      assert.notEqual(a.color, PINK_RGB)
    } finally {
      await close()
    }
  })

  test('L7 the animation at 50% runs slower than at 200%', async (t) => {
    if (!needBrowser(t, browser)) return
    const measure = async (speed) => {
      ok(
        await setTheme({ loadingAnimation: 'orbit', loadingColor: '', loadingSpeed: speed }),
        `Speed ${speed}`
      )
      const { page, close } = await headerIndicator()
      try {
        return (await animation(page, 'header')).seconds
      } finally {
        await close()
      }
    }
    const fast = await measure(200)
    const slow = await measure(50)
    assert.ok(slow > fast, `50% lasts ${slow}s and 200% lasts ${fast}s`)
  })

  test('L8 the admin header spinner keeps its own look', async (t) => {
    ok(
      await setTheme({ loadingAnimation: 'orbit', loadingColor: PINK, loadingSpeed: 100 }),
      'Writing the theme'
    )
    if (!needBrowser(t, browser)) return
    const { page, close } = await openAs(browser, admin, `/_admin/${sid}/theme`)
    try {
      await store(page, 'common', 's.routerLoading = true')
      await sleep(700)
      const spinner = await page.evaluate(() => {
        const sp = document.querySelector('.w-toolbar .w-spinner')
        return sp
          ? { color: getComputedStyle(sp).color, picked: !!sp.closest('.w-loading-animation') }
          : null
      })
      assert.ok(spinner, 'no fixed spinner in the admin header')
      assert.equal(spinner.picked, false)
      assert.notEqual(spinner.color, PINK_RGB)
    } finally {
      await close()
    }
  })

  test('L9 reduced motion slows the animation to one cycle in 2 seconds or more', async (t) => {
    ok(
      await setTheme({ loadingAnimation: 'orbit', loadingColor: '', loadingSpeed: 200 }),
      'Writing the theme'
    )
    if (!needBrowser(t, browser)) return
    const context = await browser.createBrowserContext()
    const page = await context.newPage()
    try {
      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
      await page.setViewport({ width: 1440, height: 900 })
      await page.setCookie(...admin.browserCookies())
      await page.goto(`${admin.baseUrl}/${plain.path}`, { waitUntil: 'networkidle0' })
      await store(page, 'common', 's.routerLoading = true')
      await sleep(500)
      const a = await animation(page, 'header')
      assert.ok(a.seconds >= 2, `one cycle lasts ${a.seconds}s`)
    } finally {
      await context.close()
    }
  })

  test('L10 Reset Defaults brings back Ring, Automatic, and 100%', async (t) => {
    if (!needBrowser(t, browser)) return
    ok(
      await setTheme({ loadingAnimation: 'radar', loadingColor: PINK, loadingSpeed: 150 }),
      'Writing the theme'
    )
    const { page, close } = await openAs(browser, admin, `/_admin/${sid}/theme`)
    try {
      await page.waitForSelector('[role="figure"][aria-label="Preview"]', {
        visible: true,
        timeout: 15_000
      })
      // -> The button of the animation card, not the one of another card on the Theme screen
      const reset = await page.evaluate(() => {
        const card = [...document.querySelectorAll('.w-card')].find((c) =>
          c.innerText.includes('Loading and Saving Animation')
        )
        const button = [...(card?.querySelectorAll('button') ?? [])].find((b) =>
          /^Reset Defaults$/i.test(b.innerText.trim())
        )
        button?.click()
        return !!button
      })
      assert.equal(reset, true, 'no Reset Defaults in the animation card')
      await sleep(500)
      assert.equal(await clickText(page, /^Apply$/i, { selector: 'button' }), true, 'no Apply')
      await sleep(2000)
      assert.deepEqual(await theme(), {
        loadingAnimation: 'ring',
        loadingColor: '',
        loadingSpeed: 100
      })
    } finally {
      await close()
    }
  })
})
