import { and, desc, eq, sql } from 'drizzle-orm'
import {
  groups as groupsTable,
  pageAssignedWatchers as assignedTable,
  pageWatching as watchingTable,
  pages as pagesTable,
  users as usersTable
} from '../db/schema.ts'
import { CustomError } from '../helpers/common.ts'
import { liveCondition } from '../helpers/publishing.ts'
import type { GroupLookup } from './groups.ts'
import type { UserLookup } from './users.ts'

/** The most watchers, users and groups together, a page manager may assign to one page. */
export const MAX_PAGE_ASSIGNED_WATCHERS = 50

/** The users and groups assigned to watch a page, as the properties panel draws them. */
export interface PageAssignedWatchers {
  users: UserLookup[]
  groups: GroupLookup[]
}

/** A watched page, as the inbox lists it. */
export interface WatchedPage {
  pageId: string
  path: string
  locale: string
  title: string
  description: string | null
  icon: string | null
  /** When the page itself last changed, which is what a watcher is watching FOR. */
  updatedAt: Date
  /** When this person started watching, i.e. how long they have been asking to be told. */
  watchedAt: Date
}

/** A watched page with what deciding whether the caller may still be shown it takes. */
export type WatchedPageRow = WatchedPage & { tags: string[]; isLive: boolean }

/**
 * Page watching model
 *
 * Who has asked to be told about which pages. Nothing is sent yet — notifications are not built — so
 * this is the list and nothing more: the bell on a page reads it, the inbox lists it, and whatever
 * delivers the news later has one place to ask who wants it.
 */
class PageWatching {
  /**
   * Whether this user is watching this page.
   *
   * Answered for the page view, which asks about every page it draws, so it is a single indexed lookup
   * on the pair — and not asked at all for a guest, who cannot watch anything.
   */
  async isWatching(pageId: string, userId: string | null): Promise<boolean> {
    if (!userId) {
      return false
    }
    const rows = await WIKI.db
      .select({ id: watchingTable.id })
      .from(watchingTable)
      .where(and(eq(watchingTable.pageId, pageId), eq(watchingTable.userId, userId)))
      .limit(1)
    return rows.length > 0
  }

  /**
   * Start watching a page.
   *
   * Idempotent: watching a page one is already watching is what the reader asked for, and the unique
   * index turns the second row into nothing rather than into an error.
   */
  async watch({
    siteId,
    pageId,
    userId
  }: {
    siteId: string
    pageId: string
    userId: string
  }): Promise<void> {
    await WIKI.db
      .insert(watchingTable)
      .values({ siteId, pageId, userId })
      .onConflictDoNothing({ target: [watchingTable.pageId, watchingTable.userId] })
  }

  /**
   * Stop watching a page. Also idempotent, for the same reason: the outcome asked for is that no row
   * exists, and it does not.
   */
  async unwatch({ pageId, userId }: { pageId: string; userId: string }): Promise<void> {
    await WIKI.db
      .delete(watchingTable)
      .where(and(eq(watchingTable.pageId, pageId), eq(watchingTable.userId, userId)))
  }

  /**
   * The pages this user watches on a site, most recently watched first.
   *
   * Joined to the pages rather than storing a copy of the title and the path, so a page that is
   * renamed or moved is listed where it is now — which is the point of watching it. A deleted page
   * takes its rows with it through the foreign key, so nothing here can point at one that is gone.
   *
   * Every row the user has, whether or not they may still read its page: the list route decides that
   * per page (`mayKnowOfPage`), from the tags and the live state answered alongside.
   */
  async listForUser(siteId: string, userId: string): Promise<WatchedPageRow[]> {
    const rows = await WIKI.db
      .select({
        pageId: pagesTable.id,
        path: pagesTable.path,
        locale: pagesTable.locale,
        title: pagesTable.title,
        description: pagesTable.description,
        icon: pagesTable.icon,
        updatedAt: pagesTable.updatedAt,
        watchedAt: watchingTable.createdAt,
        tags: pagesTable.tags,
        isLive: sql<boolean>`${liveCondition(pagesTable)}`.mapWith(Boolean)
      })
      .from(watchingTable)
      .innerJoin(pagesTable, eq(pagesTable.id, watchingTable.pageId))
      .where(and(eq(watchingTable.userId, userId), eq(watchingTable.siteId, siteId)))
      .orderBy(desc(watchingTable.createdAt))
    return rows as WatchedPageRow[]
  }

  /**
   * The users and groups a page manager assigned to watch a page, with what a picker shows of each.
   *
   * A user who can no longer be offered (an account since disabled) is left out, as
   * `pageSignOff.settingsOf` leaves one out. The row stays, so the user is back if the account is.
   */
  async assignedOf(pageId: string): Promise<PageAssignedWatchers> {
    const rows = await WIKI.db
      .select({
        userId: usersTable.id,
        userName: usersTable.name,
        userHandle: usersTable.handle,
        userHasAvatar: usersTable.hasAvatar,
        groupId: groupsTable.id,
        groupName: groupsTable.name
      })
      .from(assignedTable)
      .leftJoin(
        usersTable,
        and(
          eq(usersTable.id, assignedTable.userId),
          eq(usersTable.isActive, true),
          eq(usersTable.isSystem, false)
        )
      )
      .leftJoin(groupsTable, eq(groupsTable.id, assignedTable.groupId))
      .where(eq(assignedTable.pageId, pageId))
      .orderBy(sql`coalesce(${usersTable.name}, ${groupsTable.name})`)

    const users: UserLookup[] = []
    const groups: GroupLookup[] = []
    for (const row of rows) {
      if (row.userId) {
        users.push({
          id: row.userId,
          name: row.userName ?? '',
          handle: row.userHandle ?? '',
          hasAvatar: row.userHasAvatar ?? false
        })
      } else if (row.groupId) {
        groups.push({ id: row.groupId, name: row.groupName ?? '' })
      }
    }
    return { users, groups }
  }

  /**
   * Replace the users and groups assigned to watch a page, in one transaction.
   *
   * Each id has to be somebody `users.lookup` or `groups.lookup` would offer, so a watcher is never a
   * disabled account, a system account or the guests group. Only the assigned rows are replaced: a
   * watch somebody set for themselves in `pageWatching` is never touched.
   *
   * Says nothing about whether the CALLER may assign these watchers: that is the route's question.
   */
  async setAssigned(
    pageId: string,
    { users, groups }: { users: string[]; groups: string[] }
  ): Promise<PageAssignedWatchers> {
    const userIds = [...new Set(users)]
    const groupIds = [...new Set(groups)]
    if (userIds.length + groupIds.length > MAX_PAGE_ASSIGNED_WATCHERS) {
      throw new CustomError(
        'pageWatchersTooMany',
        `A page can have at most ${MAX_PAGE_ASSIGNED_WATCHERS} watchers.`
      )
    }
    const invalid = new CustomError(
      'pageWatcherInvalid',
      'Every watcher must be an active user or a group other than Guests.'
    )
    if (userIds.length > 0) {
      const found = await WIKI.models.users.lookup({ ids: userIds, limit: userIds.length })
      if (found.length !== userIds.length) {
        throw invalid
      }
    }
    if (groupIds.length > 0) {
      const found = await WIKI.models.groups.lookup({ ids: groupIds, limit: groupIds.length })
      if (found.length !== groupIds.length) {
        throw invalid
      }
    }

    await WIKI.db.transaction(async (tx) => {
      // -> Two saves of the same page's watchers at once would otherwise both delete, then both
      //    insert and collide on the unique index; the page row is what they queue on
      await tx
        .select({ id: pagesTable.id })
        .from(pagesTable)
        .where(eq(pagesTable.id, pageId))
        .for('update')
      await tx.delete(assignedTable).where(eq(assignedTable.pageId, pageId))
      const rows = [
        ...userIds.map((userId) => ({ pageId, userId })),
        ...groupIds.map((groupId) => ({ pageId, groupId }))
      ]
      if (rows.length > 0) {
        await tx.insert(assignedTable).values(rows)
      }
    })
    return this.assignedOf(pageId)
  }
}

export const pageWatching = new PageWatching()
