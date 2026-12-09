/**
 * The history overlay's half of the URL: `?compare=<from>,<to>` opens it on two versions side by
 * side, over the page. What the change summary of a notification links to, as `/i/<pageId>?compare=…`.
 * An empty `from` is the empty page, as the overlay shows before a page's first version.
 *
 * Only ever read, then taken out of the address (`MainOverlayDialog.vue`), so a reload or Back does
 * not open the overlay again.
 */

/** The query parameter carrying the pair. */
export const COMPARE_PARAM = 'compare'

const VERSION_ID = /^[0-9a-f-]{36}$/

/**
 * The pair a route asks to compare.
 *
 * @param {{ query: object }} route
 * @returns {{ from: ?string, to: string } | null} Null when the route does not mention it or the
 *          value is not two version ids around a comma; `from` is null for the empty page.
 */
export function compareFromRoute(route) {
  let value = route?.query?.[COMPARE_PARAM]
  // -> `?compare=a&compare=b` reads as an array
  if (Array.isArray(value)) {
    value = value[0]
  }
  if (typeof value !== 'string') {
    return null
  }
  const parts = value.toLowerCase().split(',')
  if (parts.length !== 2) {
    return null
  }
  const [from, to] = parts
  if (!VERSION_ID.test(to) || (from !== '' && !VERSION_ID.test(from))) {
    return null
  }
  return { from: from || null, to }
}

/** A query with the compare parameter taken out. */
export function withoutCompare(query) {
  const next = { ...query }
  delete next[COMPARE_PARAM]
  return next
}

/**
 * The link that opens a page on the history overlay comparing two versions.
 *
 * @param {string} pageId
 * @param {?string} from The older version, null for the empty page
 * @param {string} to The newer version
 */
export function compareLink(pageId, from, to) {
  return { path: `/i/${pageId}`, query: { [COMPARE_PARAM]: `${from ?? ''},${to}` } }
}
