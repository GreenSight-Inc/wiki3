import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import { pageHistory as pageHistoryTable, pageSignOffs as signOffsTable } from '../../db/schema.ts'
import { approversOf } from '../recipients.ts'
import { snapshotOf } from '../snapshot.ts'
import type { NotificationCategory } from '../types.ts'

/**
 * A page the recipient signs off has a new version, saved, moved or imported while the page is live.
 *
 * Coalesced per page, so several publishes before the approver looks are one entry. The approver
 * still has to hold `read:pages` on the page: one who cannot read it cannot sign it either, and is
 * told nothing. Whoever made the change is left out by the fan-out, as for every category.
 */
export const signOffRequested: NotificationCategory = {
  key: 'signOffRequested',
  section: 'reviews',
  events: ['page:signOffRequest'],
  scope: 'site',
  origins: ['user', 'import'],
  defaults: { inApp: true, email: true },
  priority: 32,
  recipients: approversOf,
  access: ['read:pages'],
  groupKey: (event) => `signOff:${event.data.page!.id}`,
  entry: (event) => ({
    variant: event.data.variant,
    pageId: event.data.page!.id,
    data: snapshotOf(event)
  }),
  holds: ['read:history'],
  /*
    The newest version each approver signed that is older than the one now asked for. Read for every
    event rather than kept from the first, so an approver who signs between two publishes is compared
    from what they signed. A verdict asking for changes is not a signature, and the inner join drops a
    version the history purge deleted, so the next older signature counts. Nobody left: a first-time
    approver, who gets the plain request.
  */
  baseline: async (event, userIds) => {
    const pageId = event.data.page?.id
    const versionId = event.data.versionId
    if (!pageId || !versionId) {
      return new Map()
    }
    const rows = await WIKI.db
      .selectDistinctOn([signOffsTable.userId], {
        userId: signOffsTable.userId,
        versionId: pageHistoryTable.id
      })
      .from(signOffsTable)
      .innerJoin(pageHistoryTable, eq(pageHistoryTable.id, signOffsTable.versionId))
      .where(
        and(
          eq(signOffsTable.pageId, pageId),
          inArray(signOffsTable.userId, userIds),
          eq(signOffsTable.verdict, 'signed'),
          eq(pageHistoryTable.pageId, pageId),
          sql`(${pageHistoryTable.versionDate}, ${pageHistoryTable.id}) < (
            SELECT ev."versionDate", ev.id FROM ${pageHistoryTable} ev WHERE ev.id = ${versionId}
          )`
        )
      )
      .orderBy(signOffsTable.userId, desc(pageHistoryTable.versionDate), desc(pageHistoryTable.id))
    return new Map<string, string | null>(rows.map((row) => [row.userId, row.versionId]))
  }
}
