/**
 * A people list as the properties panel stages it: the saved list as the server last answered, and
 * the staged list the editor is building, both `{ users, groups }` of `{ id, name }` entries. Pure
 * functions, so that the sign-off approvers, the assigned watchers and the page managers show their
 * staged edits the same way. See `components/StagedPeopleList.vue`.
 */

const KINDS = [
  ['user', 'users'],
  ['group', 'groups']
]

function listOf(people, key) {
  return people?.[key] ?? []
}

function keyOf(kind) {
  return kind === 'group' ? 'groups' : 'users'
}

/**
 * The rows to show: every saved entry in its saved order, `removed` when the staged list lacks it,
 * then every entry only the staged list holds, `added`.
 *
 * @returns {Array<{ kind: 'user' | 'group', id: *, name: string, state: 'saved' | 'added' | 'removed', entry: object }>}
 */
export function stagedEntries(saved, staged) {
  const savedRows = []
  const addedRows = []
  for (const [kind, key] of KINDS) {
    const savedIds = new Set(listOf(saved, key).map((entry) => entry.id))
    const stagedIds = new Set(listOf(staged, key).map((entry) => entry.id))
    for (const entry of listOf(saved, key)) {
      savedRows.push({
        kind,
        id: entry.id,
        name: entry.name,
        state: stagedIds.has(entry.id) ? 'saved' : 'removed',
        entry
      })
    }
    for (const entry of listOf(staged, key)) {
      if (!savedIds.has(entry.id)) {
        addedRows.push({ kind, id: entry.id, name: entry.name, state: 'added', entry })
      }
    }
  }
  return [...savedRows, ...addedRows]
}

/**
 * How many entries the staged list adds and removes against the saved list.
 *
 * @returns {{ added: number, removed: number }}
 */
export function stagedCounts(saved, staged) {
  let added = 0
  let removed = 0
  for (const row of stagedEntries(saved, staged)) {
    if (row.state === 'added') {
      added++
    } else if (row.state === 'removed') {
      removed++
    }
  }
  return { added, removed }
}

/**
 * Put a removed row back into the staged list. A row the staged list already holds leaves it as it is.
 *
 * @returns {{ users: Array, groups: Array }} A new staged list
 */
export function undoRemoval(staged, row) {
  const key = keyOf(row.kind)
  const list = listOf(staged, key)
  if (list.some((entry) => entry.id === row.id)) {
    return { users: listOf(staged, 'users'), groups: listOf(staged, 'groups') }
  }
  return {
    users: listOf(staged, 'users'),
    groups: listOf(staged, 'groups'),
    [key]: [...list, row.entry ?? { id: row.id, name: row.name }]
  }
}

/**
 * Drop a saved or an added row from the staged list.
 *
 * @returns {{ users: Array, groups: Array }} A new staged list
 */
export function removeEntry(staged, row) {
  const key = keyOf(row.kind)
  return {
    users: listOf(staged, 'users'),
    groups: listOf(staged, 'groups'),
    [key]: listOf(staged, key).filter((entry) => entry.id !== row.id)
  }
}
