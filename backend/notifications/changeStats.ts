import { diffLines } from 'diff'
import { sql } from 'drizzle-orm'
import { pageHistory as pageHistoryTable } from '../db/schema.ts'

/**
 * The stats line of a change summary: how many lines of the page source two versions differ by.
 *
 * Counted by the mail drain at send time, in its worker thread, and never on the request path or in
 * the fan-out, which store only the two version ids. Every count stops at a fixed limit, so a huge
 * page costs a mail run a bounded moment rather than minutes: the old fork measured jsdiff at about
 * five seconds for 6,000 combined lines, and minutes at 8,000 with heavy change.
 */

/** Combined lines of the two versions up to which the count is exact. Above it, it is approximate. */
export const STATS_EXACT_MAX_LINES = 1500

/** Characters of either version above which nothing is counted, and its text is never read. */
export const STATS_MAX_CONTENT_CHARS = 1_000_000

/** Entries of one mail that carry stats. The rest of a digest carries the compare link only. */
export const STATS_MAX_PER_MAIL = 10

/**
 * What the stats line says: the counts, that the source did not change (`none`), or that a version
 * is too large to count (`tooLarge`). `sections` is how many separate places changed, and is 0 for an
 * approximate count, which cannot tell.
 */
export type ChangeStats =
  | { added: number; removed: number; sections: number; approximate: boolean }
  | 'none'
  | 'tooLarge'

/** `missing`: a version no longer exists (the history purge), and the entry shows no summary. */
export type ChangeStatsResult = ChangeStats | 'missing'

/** One mail run's counts, keyed `from|to`, so a pair shared by many recipients is counted once. */
export type ChangeStatsMemo = Map<string, Promise<ChangeStatsResult>>

/**
 * The stats between two versions of one page, from the run's memo when that pair was counted already.
 *
 * @param from The older version, or null for the empty page
 * @param to The newer version
 */
export function changeStats(
  from: string | null,
  to: string,
  memo: ChangeStatsMemo
): Promise<ChangeStatsResult> {
  const key = `${from ?? ''}|${to}`
  const known = memo.get(key)
  if (known) {
    return known
  }
  const pending = countBetween(from, to)
  memo.set(key, pending)
  return pending
}

async function countBetween(from: string | null, to: string): Promise<ChangeStatsResult> {
  const ids = from ? [from, to] : [to]
  // -> The length first, and the text only under the limit, so an oversized version never reaches
  //    memory at all
  const result = await WIKI.db.execute(sql`
    SELECT id, length(coalesce(content, '')) AS size,
      CASE WHEN length(coalesce(content, '')) <= ${STATS_MAX_CONTENT_CHARS}
        THEN coalesce(content, '') END AS content
    FROM ${pageHistoryTable}
    WHERE id IN (${sql.join(
      ids.map((id) => sql`${id}::uuid`),
      sql`, `
    )})
  `)
  const rows = result.rows as { id: string; size: number | string; content: string | null }[]
  const byId = new Map(rows.map((row) => [row.id, row]))
  const older = from ? byId.get(from) : { id: '', size: 0, content: '' }
  const newer = byId.get(to)
  if (!older || !newer) {
    return 'missing'
  }
  if (older.content === null || newer.content === null) {
    return 'tooLarge'
  }
  if (older.content === newer.content) {
    return 'none'
  }
  const olderLines = linesOf(older.content)
  const newerLines = linesOf(newer.content)
  if (olderLines.length + newerLines.length > STATS_EXACT_MAX_LINES) {
    return multisetCount(olderLines, newerLines)
  }
  return exactCount(older.content, newer.content)
}

function linesOf(text: string): string[] {
  return text.length > 0 ? text.replace(/\r\n/g, '\n').split('\n') : []
}

/** jsdiff's line diff: a section is a run of added and removed parts with nothing unchanged between. */
function exactCount(older: string, newer: string): ChangeStats {
  let added = 0
  let removed = 0
  let sections = 0
  let inSection = false
  for (const part of diffLines(older, newer)) {
    if (part.added || part.removed) {
      if (part.added) {
        added += part.count ?? 0
      } else {
        removed += part.count ?? 0
      }
      if (!inSection) {
        sections++
        inSection = true
      }
    } else {
      inSection = false
    }
  }
  return added + removed > 0 ? { added, removed, sections, approximate: false } : 'none'
}

/**
 * Linear in the lines, for a page too long for the exact diff: each distinct line counted on both
 * sides, the surplus of one side being what it added or removed. A line that only moved counts for
 * nothing, which is the approximation.
 */
function multisetCount(older: string[], newer: string[]): ChangeStats {
  const balance = new Map<string, number>()
  for (const line of newer) {
    balance.set(line, (balance.get(line) ?? 0) + 1)
  }
  for (const line of older) {
    balance.set(line, (balance.get(line) ?? 0) - 1)
  }
  let added = 0
  let removed = 0
  for (const count of balance.values()) {
    if (count > 0) {
      added += count
    } else {
      removed -= count
    }
  }
  return { added, removed, sections: 0, approximate: true }
}
