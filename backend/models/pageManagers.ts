import { AsyncLocalStorage } from 'node:async_hooks'
import { and, eq, inArray, sql } from 'drizzle-orm'
import {
  groups as groupsTable,
  pageManagers as managersTable,
  pages as pagesTable,
  users as usersTable
} from '../db/schema.ts'
import { CustomError } from '../helpers/common.ts'
import type { RulePageRef } from '../helpers/pageRules.ts'
import type { AccessActor, GroupLookup } from './groups.ts'
import type { UserLookup } from './users.ts'

/** The most managers, users and groups together, one page may name. */
export const MAX_PAGE_MANAGERS = 50

/** The users and groups a page names as its managers, as the properties panel draws them. */
export interface PageManagers {
  users: UserLookup[]
  groups: GroupLookup[]
}

/** A page as the managed check needs it: what a page rule addresses, plus its id and switch. */
export interface ManagedPageRef extends RulePageRef {
  id: string
  isManaged: boolean
}

/** Who is asking: the groups and permissions the page rules are asked about, and the account. */
export interface ManagerActor extends AccessActor {
  /** The account, or null for a request that acts as no user (a guest, a system API key). */
  id?: string | null
}

/**
 * Set while an accepted suggestion is written. See `PageManagers.publishingSuggestion`.
 */
const suggestionScope = new AsyncLocalStorage<true>()

/**
 * Page managers model
 *
 * Who publishes directly on a managed page. A page is managed while `pages.isManaged` is on, and then
 * only a publisher saves it: somebody who holds `write:pages` on it (the caller's question, since
 * every route asks it already) and who is one of its managers or holds `manage:pages` on it. Everybody
 * else who can edit it sends an edit suggestion (`models/approvals.ts`).
 *
 * The managers are users and groups, read live: a member added to a manager group is a manager on
 * the next request, and one removed is not, regardless of what their session holds. Not page content:
 * the switch is a column `pageHistory` leaves out, and the list is a table of its own.
 *
 * The model says nothing about the request. The routes decide who calls it.
 */
class PageManagersModel {
  /**
   * The users and groups a page names, with what a picker shows of each.
   *
   * A manager who can no longer be offered (an account since disabled) is left out, as
   * `pageSignOff.settingsOf` leaves one out. The row stays.
   */
  async managersOf(pageId: string): Promise<PageManagers> {
    const rows = await WIKI.db
      .select({
        userId: usersTable.id,
        userName: usersTable.name,
        userHandle: usersTable.handle,
        userHasAvatar: usersTable.hasAvatar,
        groupId: groupsTable.id,
        groupName: groupsTable.name
      })
      .from(managersTable)
      .leftJoin(
        usersTable,
        and(
          eq(usersTable.id, managersTable.userId),
          eq(usersTable.isActive, true),
          eq(usersTable.isSystem, false)
        )
      )
      .leftJoin(groupsTable, eq(groupsTable.id, managersTable.groupId))
      .where(eq(managersTable.pageId, pageId))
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
   * Replace a page's switch and managers, in one transaction.
   *
   * Each id has to be somebody `users.lookup` or `groups.lookup` would offer, so a manager is never a
   * disabled account, a system account or the guests group. Only the flag on `pages` changes, so
   * `updatedAt` stays and no version is recorded: none of this is page content.
   *
   * Says nothing about whether the CALLER may change these: that is the route's question.
   */
  async setManagers(
    pageId: string,
    { isManaged, users, groups }: { isManaged: boolean; users: string[]; groups: string[] }
  ): Promise<{ isManaged: boolean; managers: PageManagers }> {
    const userIds = [...new Set(users)]
    const groupIds = [...new Set(groups)]
    if (userIds.length + groupIds.length > MAX_PAGE_MANAGERS) {
      throw new CustomError(
        'pageManagersTooMany',
        `A page can have at most ${MAX_PAGE_MANAGERS} managers.`
      )
    }
    if (userIds.length > 0) {
      const found = await WIKI.models.users.lookup({ ids: userIds, limit: userIds.length })
      if (found.length !== userIds.length) {
        throw new CustomError(
          'pageManagerInvalid',
          'Every manager must be an active user or a group other than Guests.'
        )
      }
    }
    if (groupIds.length > 0) {
      const found = await WIKI.models.groups.lookup({ ids: groupIds, limit: groupIds.length })
      if (found.length !== groupIds.length) {
        throw new CustomError(
          'pageManagerInvalid',
          'Every manager must be an active user or a group other than Guests.'
        )
      }
    }

    await WIKI.db.transaction(async (tx) => {
      // -> The page row is what two saves of the same page's managers queue on
      await tx
        .select({ id: pagesTable.id })
        .from(pagesTable)
        .where(eq(pagesTable.id, pageId))
        .for('update')
      await tx.update(pagesTable).set({ isManaged }).where(eq(pagesTable.id, pageId))
      await tx.delete(managersTable).where(eq(managersTable.pageId, pageId))
      const rows = [
        ...userIds.map((userId) => ({ pageId, userId })),
        ...groupIds.map((groupId) => ({ pageId, groupId }))
      ]
      if (rows.length > 0) {
        await tx.insert(managersTable).values(rows)
      }
    })
    return { isManaged, managers: await this.managersOf(pageId) }
  }

  /**
   * Whether an account is a manager of a page: named itself, or a member of a group named, read at
   * the time of asking. Regardless of the switch, so a listed manager stays one while it is off.
   */
  async isManager(pageId: string, userId: string | null | undefined): Promise<boolean> {
    if (!userId) {
      return false
    }
    const result = await WIKI.db.execute(sql`
      SELECT 1 FROM "pageManagers" m
      WHERE m."pageId" = ${pageId}
        AND (m."userId" = ${userId}
             OR m."groupId" IN (SELECT "groupId" FROM "userGroups" WHERE "userId" = ${userId}))
      LIMIT 1
    `)
    return result.rows.length > 0
  }

  /**
   * The managed pages of a site an account manages, for the review queue, which asks once per request
   * rather than once per suggestion.
   */
  async managedPageIdsOf(siteId: string, userId: string | null | undefined): Promise<Set<string>> {
    if (!userId) {
      return new Set()
    }
    const result = await WIKI.db.execute(sql`
      SELECT DISTINCT m."pageId" FROM "pageManagers" m
      JOIN "pages" p ON p."id" = m."pageId"
      WHERE p."siteId" = ${siteId}
        AND p."isManaged" = true
        AND (m."userId" = ${userId}
             OR m."groupId" IN (SELECT "groupId" FROM "userGroups" WHERE "userId" = ${userId}))
    `)
    return new Set((result.rows as { pageId: string }[]).map((row) => row.pageId))
  }

  /**
   * Whether an actor publishes directly on a page, beyond `write:pages`, which stays the caller's
   * question. A page that is not managed answers yes with no query. A managed one answers yes for
   * `manage:pages` on it (which `manage:system` answers itself) or for one of its managers.
   */
  async mayPublish(page: ManagedPageRef, actor: ManagerActor): Promise<boolean> {
    if (!page.isManaged) {
      return true
    }
    if (WIKI.models.groups.checkAccess(actor, 'manage:pages', page)) {
      return true
    }
    return this.isManager(page.id, actor.id)
  }

  /**
   * Whether an actor changes the switch and the managers of a page: `manage:pages` on it, or one of
   * its managers who holds `write:pages` on it. Regardless of the switch. An actor with no account
   * answers no before any query.
   */
  async mayChangeManagers(page: ManagedPageRef, actor: ManagerActor): Promise<boolean> {
    if (!actor.id) {
      return false
    }
    if (WIKI.models.groups.checkAccess(actor, 'manage:pages', page)) {
      return true
    }
    if (!WIKI.models.groups.checkAccess(actor, 'write:pages', page)) {
      return false
    }
    return this.isManager(page.id, actor.id)
  }

  /**
   * Refuse a write to a managed page by somebody who is not a publisher. Called by every write path
   * in `models/pages.ts` right after `assertEditable`, so the edit lock answers first.
   *
   * Lets everything through during a storage import, for the reason `assertEditable` does, and while
   * an accepted suggestion is written (`publishingSuggestion`). Both are async scopes, so nothing
   * outside one can ask to be let through.
   */
  async assertMayPublish(page: ManagedPageRef, actor: ManagerActor): Promise<void> {
    if (!page.isManaged || WIKI.models.storage.isImporting() || this.isPublishingSuggestion()) {
      return
    }
    if (!(await this.mayPublish(page, actor))) {
      throw new CustomError(
        'pageManaged',
        'This page is managed. Send your change as a suggestion for its managers to review.',
        403
      )
    }
  }

  /**
   * The managed pages among `pageIds` on which the actor is not a publisher, for the folder delete.
   */
  async unpublishableIn(siteId: string, pageIds: string[], actor: ManagerActor): Promise<string[]> {
    if (pageIds.length === 0) {
      return []
    }
    const managed = await WIKI.db
      .select({
        id: pagesTable.id,
        siteId: pagesTable.siteId,
        locale: pagesTable.locale,
        path: pagesTable.path,
        tags: pagesTable.tags
      })
      .from(pagesTable)
      .where(
        and(
          eq(pagesTable.siteId, siteId),
          inArray(pagesTable.id, pageIds),
          eq(pagesTable.isManaged, true)
        )
      )
    const refused: string[] = []
    for (const page of managed) {
      const ref = { ...page, tags: page.tags ?? [], isManaged: true }
      if (!(await this.mayPublish(ref, actor))) {
        refused.push(page.id)
      }
    }
    return refused
  }

  /**
   * Run the write of an accepted suggestion. A reviewer of a managed page need not be one of its
   * managers (a matching approval rule makes one too), and the page model refuses a write by somebody
   * who is not a publisher. Only `approvals.approveSubmission` opens this scope, so no caller can ask
   * for the bypass through a parameter.
   */
  publishingSuggestion<T>(work: () => Promise<T>): Promise<T> {
    return suggestionScope.run(true, work)
  }

  /** Whether an accepted suggestion is being written in the current call chain. */
  isPublishingSuggestion(): boolean {
    return suggestionScope.getStore() === true
  }
}

export const pageManagers = new PageManagersModel()
