// The fixture of the manual test plan: four accounts, one group, three pages.
//
// Passwords never appear here. Each comes from its environment variable or is generated for the run,
// and lives only in dev/e2e/out/state.json.

export const GROUP_NAME = 'Test Editors'
export const GROUP_RULE = {
  id: 'e2e00000-0000-4000-8000-000000000001',
  name: 'test',
  roles: ['read:pages', 'write:pages', 'read:history', 'write:tags'],
  match: 'START',
  mode: 'ALLOW',
  path: 'test',
  tags: [],
  locales: [],
  sites: []
}
export const GROUP_PERMISSIONS = ['list:users']

/** The accounts other than Admin, by fixture key. */
export const ACCOUNTS = {
  manager: {
    name: 'Manager',
    email: 'e2e-manager@example.com',
    inGroup: true,
    env: 'E2E_MANAGER_PASSWORD'
  },
  editor: {
    name: 'Editor',
    email: 'e2e-editor@example.com',
    inGroup: true,
    env: 'E2E_EDITOR_PASSWORD'
  },
  reader: {
    name: 'Reader',
    email: 'e2e-reader@example.com',
    inGroup: false,
    env: 'E2E_READER_PASSWORD'
  }
}

export const PAGES = {
  plain: { path: 'test/plain', title: 'Plain' },
  managed: { path: 'test/managed', title: 'Managed' },
  print: { path: 'test/print', title: 'Print' }
}

/** The Markdown source and render of a fixture page. */
export function pageBody(title) {
  return {
    content: `# ${title}\n\nLine one.\nLine two.\nLine three.\n`,
    render: `<h1>${title}</h1><p>Line one.<br>Line two.<br>Line three.</p>`
  }
}

/**
 * The hash a page is addressed by, from its path. A copy of generatePathHash in
 * backend/helpers/common.ts, which frontend/src/stores/page.js mirrors too.
 */
export function pathHash(str, seed = 0) {
  let h1 = 0xdeadbeef ^ seed
  let h2 = 0x41c6ce57 ^ seed
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507)
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507)
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16)
}
