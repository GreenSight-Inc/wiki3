// Change 13, staged edits of the people lists. Spec staged-people-lists.
// Manual test plan section "Staged edits of the people lists", steps S1 to S11.
//
// Every test starts from the same saved state, written through the routes of the three lists:
// Manager is the one watcher, the one manager, and the one sign-off approver of test/plain.
import { after, before, beforeEach, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { checkContext, getPage, ok } from '../lib/api.mjs'
import {
  clickInSection,
  launch,
  needBrowser,
  notices,
  openAs,
  openProperties,
  pickInSection,
  removeInSection,
  screenshot,
  sectionState,
  store
} from '../lib/browser.mjs'
import { sleep } from '../lib/wait.mjs'

const ctx = checkContext()
const { sid } = ctx
const plain = ctx.page('plain')
const admin = ctx.as('admin')
const pagePath = `/sites/${sid}/pages/${plain.id}`
const SECTIONS = ['refCardWatchers', 'refCardManaged', 'refCardSignOff']
let browser = null

async function savedState() {
  const managerId = ctx.account('manager').id
  ok(
    await admin.put(`${pagePath}/watchers`, { users: [managerId], groups: [] }),
    'Saving the watchers'
  )
  ok(
    await admin.put(`${pagePath}/managers`, { isManaged: true, users: [managerId], groups: [] }),
    'Saving the managers'
  )
  ok(
    await admin.put(`${pagePath}/sign-off`, { mode: 'approve', users: [managerId], groups: [] }),
    'Saving the approvers'
  )
}

async function openPanel(appearance = 'light', width = 1440) {
  const view = await openAs(browser, admin, `/${plain.path}`, { appearance, width, height: 1000 })
  await openProperties(view.page)
  return view
}

const row = (s, name) => s.rows.find((r) => r.text.startsWith(name))

async function stageAddAndRemove(page, id) {
  assert.equal(
    await pickInSection(page, id, 0, 'Editor', 'Editor'),
    true,
    `Editor not picked in ${id}`
  )
  assert.equal(await removeInSection(page, id, 'Manager'), true, `Manager not removed in ${id}`)
  return sectionState(page, id)
}

function assertStaged(s) {
  const editor = row(s, 'Editor')
  const manager = row(s, 'Manager')
  assert.ok(
    editor && /new/.test(editor.text) && !editor.struck,
    `Editor row: ${JSON.stringify(editor)}`
  )
  assert.ok(
    manager && manager.struck && /removing/.test(manager.text) && manager.undo,
    `Manager row: ${JSON.stringify(manager)}`
  )
  assert.equal(s.caption, '1 to add, 1 to remove. Not applied yet.')
  assert.equal(s.apply, 'enabled')
  assert.equal(s.discard, 'enabled')
}

before(async () => {
  browser = await launch()
})

beforeEach(async () => {
  await savedState()
})

after(async () => {
  await admin.put(`${pagePath}/watchers`, { users: [], groups: [] })
  await admin.put(`${pagePath}/managers`, { isManaged: false, users: [], groups: [] })
  await admin.put(`${pagePath}/sign-off`, { mode: 'off', users: [], groups: [] })
  await admin.put('/users/profile', { appearance: 'site' })
  await browser?.close()
})

describe('13 staged people lists', () => {
  test('S1 to S4 the Watchers list stages, undoes, and discards', async (t) => {
    if (!needBrowser(t, browser)) return
    const { page, close } = await openPanel()
    const id = 'refCardWatchers'
    try {
      let s = await sectionState(page, id)
      assert.equal(s.apply, 'disabled', 'S1')
      assert.equal(s.discard, 'disabled', 'S1')
      s = await stageAddAndRemove(page, id)
      assertStaged(s)
      await screenshot(page, import.meta.filename, 'staged-light')
      assert.equal(await clickInSection(page, id, /^Undo$/), true, 'S3 no Undo')
      s = await sectionState(page, id)
      assert.equal(row(s, 'Manager').struck, false, 'S3')
      assert.match(s.caption ?? '', /1 to add/, 'S3')
      assert.doesNotMatch(s.caption ?? '', /1 to remove/, 'S3')
      assert.equal(await clickInSection(page, id, /^Discard$/), true, 'S4 no Discard')
      s = await sectionState(page, id)
      assert.deepEqual(
        s.rows.map((r) => r.text),
        ['Manager'],
        'S4'
      )
      assert.equal(s.apply, 'disabled', 'S4')
      assert.equal(s.discard, 'disabled', 'S4')
    } finally {
      await close()
    }
  })

  test('S5 adding and removing the same entry leaves no mark', async (t) => {
    if (!needBrowser(t, browser)) return
    const { page, close } = await openPanel()
    const id = 'refCardWatchers'
    try {
      await pickInSection(page, id, 0, 'Editor', 'Editor')
      await removeInSection(page, id, 'Editor')
      const s = await sectionState(page, id)
      assert.equal(s.caption, null)
      assert.equal(s.apply, 'disabled')
      assert.equal(s.discard, 'disabled')
    } finally {
      await close()
    }
  })

  test('S6 Apply changes stores the staged entry', async (t) => {
    if (!needBrowser(t, browser)) return
    const { page, close } = await openPanel()
    const id = 'refCardWatchers'
    try {
      await pickInSection(page, id, 0, 'Editor', 'Editor')
      assert.equal(await clickInSection(page, id, /^Apply changes$/), true)
      await sleep(1000)
      assert.ok((await notices(page)).some((n) => n.includes('The changes are applied.')))
      const s = await sectionState(page, id)
      assert.equal(s.caption, null)
      const stored = await getPage(admin, sid, plain.id)
      assert.ok(stored.watchers.users.some((u) => u.id === ctx.account('editor').id))
    } finally {
      await close()
    }
  })

  test('S7 S8 a staged entry asks before leaving, and survives closing the panel', async (t) => {
    if (!needBrowser(t, browser)) return
    const { page, close } = await openPanel()
    const id = 'refCardWatchers'
    try {
      await pickInSection(page, id, 0, 'Reader', 'Reader')
      await store(page, 'site', 's.sideDialogShown = false')
      await sleep(800)
      // -> A navigation inside the app, as a sidebar link makes it
      await page.evaluate(
        (target) => {
          document.querySelector('#app').__vue_app__.config.globalProperties.$router.push(target)
        },
        `/${ctx.page('print').path}`
      )
      await sleep(1500)
      const asked = await page.evaluate(() =>
        [...document.querySelectorAll('.w-card')].some((c) =>
          /Discard Unsaved Changes/.test(c.innerText)
        )
      )
      assert.equal(asked, true, 'S7 no question')
      assert.equal(
        await page.evaluate(() => location.pathname),
        `/${plain.path}`,
        'S7 the page changed'
      )
      for (const button of await page.$$('.w-card button')) {
        if ((await button.evaluate((e) => e.innerText.trim().toLowerCase())) === 'cancel') {
          await button.click()
          break
        }
      }
      await sleep(800)
      await openProperties(page)
      const s = await sectionState(page, id)
      const reader = row(s, 'Reader')
      assert.ok(reader && /new/.test(reader.text), `S8 Reader row: ${JSON.stringify(reader)}`)
    } finally {
      await close()
    }
  })

  test('S9 Undo works from the keyboard and the focus stays in the list', async (t) => {
    if (!needBrowser(t, browser)) return
    const { page, close } = await openPanel()
    const id = 'refCardWatchers'
    try {
      await removeInSection(page, id, 'Manager')
      const inputs = await page.$$(`#${id} .w-select input`)
      await inputs[inputs.length - 1].focus()
      let found = false
      for (let i = 0; i < 12 && !found; i++) {
        await page.keyboard.press('Tab')
        await sleep(150)
        found = await page.evaluate(
          () => document.activeElement?.getAttribute('aria-label') === 'Keep Manager'
        )
      }
      assert.equal(found, true, 'Tab never reached Undo')
      await page.keyboard.press('Enter')
      await sleep(600)
      const inSection = await page.evaluate(
        (sectionId) => !!document.activeElement?.closest(`#${sectionId}`),
        id
      )
      assert.equal(inSection, true)
      const s = await sectionState(page, id)
      assert.equal(row(s, 'Manager').struck, false)
    } finally {
      await close()
    }
  })

  for (const id of SECTIONS.slice(1)) {
    test(`S10 ${id} stages, discards, and applies on its own`, async (t) => {
      if (!needBrowser(t, browser)) return
      const { page, close } = await openPanel()
      try {
        assertStaged(await stageAddAndRemove(page, id))
        await clickInSection(page, id, /^Discard$/)
        let s = await sectionState(page, id)
        assert.equal(s.apply, 'disabled')
        await pickInSection(page, id, 0, 'Editor', 'Editor')
        await clickInSection(page, id, /^Apply changes$/)
        await sleep(1000)
        s = await sectionState(page, id)
        assert.equal(s.caption, null)
        // -> The other two lists kept nothing staged
        for (const other of SECTIONS.filter((x) => x !== id)) {
          assert.equal(
            (await sectionState(page, other)).apply,
            'disabled',
            `${other} has a staged edit`
          )
        }
      } finally {
        await close()
      }
    })
  }

  test('S11 the marks read in the dark theme', async (t) => {
    if (!needBrowser(t, browser)) return
    const { page, close } = await openPanel('dark')
    try {
      assert.equal(await page.evaluate(() => document.body.classList.contains('body--dark')), true)
      assertStaged(await stageAddAndRemove(page, 'refCardWatchers'))
      await screenshot(page, import.meta.filename, 'staged-dark')
    } finally {
      await close()
    }
  })
})
