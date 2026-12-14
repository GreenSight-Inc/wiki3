// The browser on the host: lookup, launch, one context per account, screenshots, and print renders.
//
// The suite downloads no browser. It drives a Chrome or Chromium that is already there, headless, and
// a browser check skips with the reason "no browser" when none is found. Print checks use the print
// media type and a PDF render. No check ever opens a print dialog.
import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { OUT_DIR } from './state.mjs'
import { sleep } from './wait.mjs'

const MAC_APPS = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium'
]
const PATH_NAMES = ['google-chrome', 'chromium', 'chromium-browser']

function onPath(name) {
  const res = spawnSync('which', [name], { encoding: 'utf8' })
  return res.status === 0 ? res.stdout.trim() : null
}

/** The headless shell that Puppeteer installs in the dev container, newest first. */
function headlessShell() {
  const root = path.join(homedir(), '.cache', 'puppeteer', 'chrome-headless-shell')
  if (!existsSync(root)) return null
  for (const version of readdirSync(root).sort().reverse()) {
    for (const dir of readdirSync(path.join(root, version))) {
      const file = path.join(root, version, dir, 'chrome-headless-shell')
      if (existsSync(file)) return file
    }
  }
  return null
}

/** Returns `{ executablePath, shell }`, or null when the host has no browser. */
export function findBrowser() {
  if (process.env.E2E_CHROME) {
    return existsSync(process.env.E2E_CHROME)
      ? { executablePath: process.env.E2E_CHROME, shell: false }
      : null
  }
  for (const file of MAC_APPS) {
    if (existsSync(file)) return { executablePath: file, shell: false }
  }
  for (const name of PATH_NAMES) {
    const file = onPath(name)
    if (file) return { executablePath: file, shell: false }
  }
  const shell = headlessShell()
  return shell ? { executablePath: shell, shell: true } : null
}

export async function launch() {
  const found = findBrowser()
  if (!found) return null
  const { default: puppeteer } = await import('puppeteer-core')
  const args = ['--no-first-run', '--no-default-browser-check']
  if (process.platform === 'linux' && process.getuid?.() === 0) args.push('--no-sandbox')
  return puppeteer.launch({
    executablePath: found.executablePath,
    headless: found.shell ? 'shell' : true,
    args
  })
}

/**
 * Launches the browser once for a test file. In a `before` hook, call it and keep the result. A test
 * calls `needBrowser(t, browser)` first, which skips it with the reason "no browser".
 */
export function needBrowser(t, browser) {
  if (!browser) {
    t.skip('no browser')
    return false
  }
  return true
}

/**
 * Opens a page in a new browser context that carries the session of `client`. The profile appearance
 * is set through the API first when `appearance` is given ('light', 'dark', or 'site').
 */
export async function openAs(
  browser,
  client,
  urlPath,
  { width = 1440, height = 900, appearance } = {}
) {
  if (appearance) {
    const res = await client.put('/users/profile', { appearance })
    if (res.status !== 200) throw new Error(`Setting the appearance answered ${res.status}.`)
  }
  const context = await browser.createBrowserContext()
  const page = await context.newPage()
  await page.setViewport({ width, height })
  if (client.cookies.size) await page.setCookie(...client.browserCookies())
  page.errors = []
  page.on('pageerror', (err) => page.errors.push(err.message))
  await page.goto(`${client.baseUrl}${urlPath}`, { waitUntil: 'networkidle0' })
  return { page, context, close: () => context.close() }
}

/** The folder of the screenshots and renders of one check file. */
export function shotsDir(checkFile) {
  const dir = path.join(OUT_DIR, 'shots', path.basename(checkFile).replace(/\.test\.mjs$/, ''))
  mkdirSync(dir, { recursive: true })
  return dir
}

export async function screenshot(page, checkFile, name, options = {}) {
  const file = path.join(shotsDir(checkFile), `${name}.png`)
  await page.screenshot({ path: file, ...options })
  return file
}

/** Switches the page to the print media type and saves a PDF render as evidence. */
export async function printRender(page, checkFile, name) {
  await page.emulateMediaType('print')
  const file = path.join(shotsDir(checkFile), `${name}.pdf`)
  await page.pdf({ path: file, format: 'A4', printBackground: true })
  return file
}

/** The visible text of the first element that matches, or null. */
export function textOf(page, selector) {
  return page.$eval(selector, (el) => el.innerText.replace(/\s+/g, ' ').trim()).catch(() => null)
}

/** Clicks the first visible element under `scope` whose text or aria-label matches `re`. */
export async function clickText(
  page,
  re,
  { scope = 'body', selector = 'button, a, [role="button"]' } = {}
) {
  for (const handle of await page.$$(`${scope} ${selector}`)) {
    const label = await handle.evaluate((el) =>
      (el.innerText || el.getAttribute('aria-label') || '').trim()
    )
    if (re.test(label) && (await handle.boundingBox())) {
      await handle.click()
      return true
    }
  }
  return false
}

/** Whether the page text holds `text`. */
export function hasText(page, text) {
  return page.evaluate((needle) => document.body.innerText.includes(needle), text)
}

// -> The Page Properties panel and its people lists (changes 08, 11, 13). The section ids are
//    refCardWatchers, refCardManaged, and refCardSignOff.

export async function openProperties(page) {
  await page.click('button[aria-label="Page Properties"]')
  await page.waitForSelector('#refCardWatchers, #refCardManaged, #refCardSignOff', {
    visible: true,
    timeout: 15_000
  })
  await sleep(800)
}

/** The rows, the caption, and the state of Apply changes and Discard in one people list section. */
export function sectionState(page, id) {
  return page.$eval(`#${id}`, (sec) => {
    const rows = [...sec.querySelectorAll('ul > li')].map((li) => ({
      text: li.innerText.replace(/\s+/g, ' ').trim(),
      sr: [...li.querySelectorAll('.sr-only')].map((e) => e.textContent.trim()).join(''),
      struck: !!li.querySelector('.line-through'),
      undo: [...li.querySelectorAll('button')].some((b) => b.innerText.trim() === 'Undo')
    }))
    const caption = sec.querySelector('[aria-live="polite"]')?.innerText.trim() || null
    const button = (label) => {
      const b = [...sec.querySelectorAll('button')].find((x) => x.innerText.trim() === label)
      if (!b) return 'absent'
      return b.disabled || b.getAttribute('aria-disabled') === 'true' ? 'disabled' : 'enabled'
    }
    return {
      text: sec.innerText.replace(/\s+/g, ' ').trim(),
      rows,
      caption,
      apply: button('Apply changes'),
      discard: button('Discard'),
      inputs: sec.querySelectorAll('.w-select input:not([disabled])').length
    }
  })
}

async function clickBeside(page, id) {
  const header = await page.$(`#${id} .w-section-header`)
  const box = header ? await header.boundingBox() : null
  if (box) await page.mouse.click(box.x + box.width - 5, box.y + box.height / 2)
}

/** Picks `name` in the n-th picker of a section: 0 is users, 1 is groups. */
export async function pickInSection(page, id, n, query, name) {
  const inputs = await page.$$(`#${id} .w-select input`)
  if (!inputs[n]) return false
  await inputs[n].click()
  await inputs[n].type(query, { delay: 30 })
  await sleep(1500)
  for (const option of await page.$$('.w-select-option')) {
    const text = await option.evaluate((e) => e.innerText)
    if (text.includes(name) && (await option.boundingBox())) {
      await option.click()
      await sleep(500)
      // -> Escape would close the side panel as well, so the menu closes by a click beside it
      await clickBeside(page, id)
      await sleep(500)
      return true
    }
  }
  await clickBeside(page, id)
  return false
}

/** Clicks the first visible control in a section whose text or aria-label matches `re`. */
export async function clickInSection(page, id, re, selector = 'button') {
  const ok = await clickText(page, re, { scope: `#${id}`, selector })
  await sleep(700)
  return ok
}

export function removeInSection(page, id, name) {
  return clickInSection(page, id, new RegExp(`^Remove ${name}$`), 'button[aria-label]')
}

/** The notices on screen, such as "The changes are applied." */
export function notices(page) {
  return page.$$eval('.w-notification, [role="alert"], [role="status"]', (els) =>
    els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean)
  )
}

/** Runs `src`, the body of a function of `s`, against one Pinia store of the app. */
export function store(page, name, src) {
  return page.evaluate(
    (storeName, body) => {
      const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
      return new Function('s', body)(pinia._s.get(storeName))
    },
    name,
    src
  )
}
