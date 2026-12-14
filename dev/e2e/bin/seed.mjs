// Seeds the fixture into a running target and writes dev/e2e/out/state.json.
//
//   node dev/e2e/bin/seed.mjs [--target stack|laptop]
//
// It can run any number of times: it looks every item up first and creates only what is missing, then
// writes the fixture values again. The log names the accounts by their fixture names and holds no
// password. See design.md D14 of change 17.
import { parseArgs } from 'node:util'
import { Client, USERS_GROUP, adminLogin, generatePassword, login, siteId } from '../lib/api.mjs'
import {
  ACCOUNTS,
  GROUP_NAME,
  GROUP_PERMISSIONS,
  GROUP_RULE,
  PAGES,
  pageBody,
  pathHash
} from '../lib/fixture.mjs'
import { readState, writeState } from '../lib/state.mjs'
import { getTarget, laptopCredentials } from '../lib/target.mjs'

const log = (line) => console.info(`[seed] ${line}`)

function expectOk(res, what) {
  if (res.status < 200 || res.status >= 300) {
    const detail = typeof res.json === 'object' ? (res.json?.message ?? res.json?.error ?? '') : ''
    throw new Error(`${what} answered ${res.status}. ${detail}`.trim())
  }
  return res
}

async function seedGroup(admin) {
  const list = expectOk(await admin.get('/groups'), 'Listing the groups')
  let group = list.json.find((g) => g.name === GROUP_NAME)
  let action = 'exists'
  if (!group) {
    const created = expectOk(
      await admin.post('/groups', { name: GROUP_NAME }),
      'Creating the group'
    )
    group = { id: created.json.id }
    action = 'created'
  }
  expectOk(
    await admin.put(`/groups/${group.id}`, { permissions: GROUP_PERMISSIONS, rules: [GROUP_RULE] }),
    'Writing the group rule'
  )
  log(`group ${GROUP_NAME}: ${action}, rule and permissions written`)
  return group.id
}

async function findUser(admin, email) {
  const res = expectOk(
    await admin.get(`/users?filter=${encodeURIComponent(email)}&limit=100`),
    'Listing the users'
  )
  return res.json.users.find((u) => u.email.toLowerCase() === email.toLowerCase()) ?? null
}

async function seedAccount(admin, key, account, groupId, previous) {
  const password = process.env[account.env] || previous?.password || generatePassword()
  const groups = account.inGroup ? [USERS_GROUP, groupId] : [USERS_GROUP]
  let user = await findUser(admin, account.email)
  let action = 'exists'
  if (!user) {
    const created = expectOk(
      await admin.post('/users', { name: account.name, email: account.email, password, groups }),
      `Creating the account ${account.name}`
    )
    user = { id: created.json.id }
    action = 'created'
  }
  expectOk(
    await admin.put(`/users/${user.id}`, {
      name: account.name,
      isActive: true,
      isVerified: true,
      groups
    }),
    `Writing the groups of ${account.name}`
  )
  expectOk(
    await admin.put(`/users/${user.id}/password`, { newPassword: password }),
    `Setting the password of ${account.name}`
  )
  log(`account ${account.name}: ${action}, groups and password written`)
  return { id: user.id, name: account.name, email: account.email, password }
}

async function seedPage(admin, sid, key, page) {
  const res = await admin.get(
    `/sites/${sid}/pages/${pathHash(page.path)}?path=${encodeURIComponent(page.path)}`
  )
  if (res.status === 200 && res.json?.id) {
    log(`page ${page.path}: exists`)
    return { id: res.json.id, path: page.path, title: page.title }
  }
  const created = expectOk(
    await admin.post(`/sites/${sid}/pages`, {
      path: page.path,
      title: page.title,
      description: '',
      tags: [],
      editor: 'markdown',
      ...pageBody(page.title),
      publishState: 'published',
      locale: 'en'
    }),
    `Creating the page ${page.path}`
  )
  log(`page ${page.path}: created`)
  return { id: created.json.page.id, path: page.path, title: page.title }
}

/** The mail settings that point the wiki at the Mailpit of the target. */
export function mailpitConfig(mode) {
  return {
    senderName: 'Wiki e2e',
    senderEmail: 'wiki@example.com',
    defaultBaseURL: 'http://localhost:3010',
    host: mode === 'fallback' ? 'localhost' : 'mail',
    port: 1025,
    name: 'localhost',
    secure: false,
    verifySSL: false,
    authType: 'basic',
    user: '',
    pass: ''
  }
}

/**
 * Seeds the target and returns the new run state. `credentials` holds the admin email and password
 * on the laptop target.
 */
export async function seed({
  target = getTarget(process.env.E2E_TARGET || 'stack'),
  mode,
  profile,
  credentials
} = {}) {
  const previous = readState() ?? {}
  const probe = new Client({ target })
  const sid = await siteId(probe)

  const adminCreds =
    target.name === 'laptop'
      ? credentials
      : { email: 'admin@example.com', password: previous.admin?.password }
  const {
    client: admin,
    email: adminEmail,
    password: adminPassword
  } = await adminLogin(adminCreds ?? {})
  log('account Admin: logged in')

  const groupId = await seedGroup(admin)
  const accounts = {}
  for (const [key, account] of Object.entries(ACCOUNTS)) {
    accounts[key] = await seedAccount(admin, key, account, groupId, previous.accounts?.[key])
  }
  const pages = {}
  for (const [key, page] of Object.entries(PAGES)) {
    pages[key] = await seedPage(admin, sid, key, page)
  }

  if (target.mail) {
    expectOk(await admin.put('/mail/config', mailpitConfig(mode)), 'Writing the mail settings')
    expectOk(
      await admin.put('/system/notifications', { emailDelay: '15s' }),
      'Setting the email delay'
    )
    log('mail: pointed at Mailpit, email delay 15s')
  }

  const adminUser = await findUser(admin, adminEmail)
  const sessions = { admin: admin.cookieObject() }
  for (const [key, account] of Object.entries(accounts)) {
    const client = new Client({ target })
    const res = await login(client, account.email, account.password)
    if (!res.ok) throw new Error(`The login of ${account.name} failed (${res.status}).`)
    sessions[key] = client.cookieObject()
    log(`account ${account.name}: session stored`)
  }

  const state = {
    target: target.name,
    mode: mode ?? previous.mode ?? 'compose',
    profile: profile ?? previous.profile ?? 'source',
    baseUrl: probe.baseUrl,
    siteId: sid,
    admin: { id: adminUser?.id ?? null, name: 'Admin', email: adminEmail, password: adminPassword },
    groupId,
    accounts,
    pages,
    sessions,
    seededAt: new Date().toISOString()
  }
  writeState(state)
  log('state written to dev/e2e/out/state.json')
  return state
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({
    options: { target: { type: 'string', default: process.env.E2E_TARGET || 'stack' } }
  })
  process.env.E2E_TARGET = values.target
  const target = getTarget(values.target)
  let credentials
  if (target.name === 'laptop') {
    credentials = laptopCredentials()
    if (!credentials) {
      console.error(
        '[seed] Set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD, or write dev/e2e/out/laptop-admin.env.'
      )
      process.exit(3)
    }
  }
  try {
    await seed({ target, mode: process.env.E2E_MODE || readState()?.mode, credentials })
  } catch (err) {
    console.error(`[seed] ${err.message}`)
    process.exit(1)
  }
}
