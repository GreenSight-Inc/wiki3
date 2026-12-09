import { omit } from 'es-toolkit/object'
import { audit } from '../helpers/audit.ts'
import { LIST_GROUPS_PERMISSIONS, LIST_USERS_PERMISSIONS } from '../models/groups.ts'
import { MAX_PAGE_ASSIGNED_WATCHERS } from '../models/pageWatching.ts'
import {
  actorFrom,
  mayKnowOfPage,
  mayOnPage,
  unlockedFor,
  unpublishedFor,
  userRequired
} from './pages.ts'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

/**
 * The page being watched, as this requester is allowed to see it.
 *
 * Watching a page is a thing done TO a page, so it goes through the same gate as reading one: an
 * anonymous requester never gets here at all, and a page somebody may not read — or may not see
 * before it is live — is answered as though it were not there. A password is not part of it — the watcher is asking to be told when the page
 * changes, not to read what it says.
 */
async function loadWatchablePage(req: FastifyRequest, siteId: string, pageId: string) {
  const page = await WIKI.models.pages.getPage({
    siteId,
    id: pageId,
    unpublished: unpublishedFor(req),
    unlocked: (target) => unlockedFor(req, target)
  })
  if (!page || !mayOnPage(req, 'read:pages', page)) {
    return null
  }
  return page
}

/**
 * The user doing the watching, or a refusal.
 *
 * Watching belongs to an account: it is a list somebody comes back to, and a row has to point at a
 * person for a notification to ever have a recipient. There is no permission for it beyond being
 * logged in — anybody who may read a page may ask to hear about it.
 */
function watcherOf(req: FastifyRequest, reply: FastifyReply): string | null {
  const actor = actorFrom(req)
  if (!actor) {
    reply.unauthorized(userRequired(req, 'Watching a page'))
    return null
  }
  return actor.id
}

const pageParams = {
  type: 'object',
  properties: {
    siteId: { type: 'string', format: 'uuid' },
    pageId: { type: 'string', format: 'uuid' }
  },
  required: ['siteId', 'pageId']
}

/**
 * Page Watching API Routes
 *
 * Who has asked to be told when a page changes. Nothing is sent yet — notifications are not built —
 * so these keep the list: the bell on a page writes to it, and the inbox reads it back.
 */
async function routes(app: FastifyInstance) {
  /**
   * WATCH A PAGE
   */
  app.put<{ Params: { siteId: string; pageId: string } }>(
    '/sites/:siteId/pages/:pageId/watch',
    {
      config: {
        scope: 'profile'
      },
      /*
        No route-level `permissions`: this is decided per page, by whether the caller may read it —
        which comes from a group's rules and not from the group-wide list that hook consults.
      */
      schema: {
        summary: 'Watch a page',
        description:
          'Records that the caller wants to hear about changes to this page. Watching a page already watched changes nothing and still answers 200, so the button can be pressed twice without it meaning anything different.',
        tags: ['Pages'],
        params: pageParams,
        response: {
          200: {
            description: 'The page is being watched',
            type: 'object',
            properties: {
              ok: { type: 'boolean' },
              isWatching: { type: 'boolean' }
            }
          }
        }
      }
    },
    async (req, reply) => {
      const userId = watcherOf(req, reply)
      if (!userId) {
        return reply
      }
      const page = await loadWatchablePage(req, req.params.siteId, req.params.pageId)
      if (!page) {
        return reply.notFound('This page does not exist.')
      }
      await WIKI.models.pageWatching.watch({
        siteId: req.params.siteId,
        pageId: page.id,
        userId
      })

      await audit(req, 'page', 'watchPage', {
        pageId: page.id,
        siteId: req.params.siteId,
        locale: page.locale,
        path: page.path
      })

      return { ok: true, isWatching: true }
    }
  )

  /**
   * UNWATCH A PAGE
   */
  app.delete<{ Params: { siteId: string; pageId: string } }>(
    '/sites/:siteId/pages/:pageId/watch',
    {
      config: {
        scope: 'profile'
      },
      // -> Same as above: readable is the test, and it is per page
      schema: {
        summary: 'Stop watching a page',
        description:
          'Forgets that the caller wanted to hear about this page. A page that was not being watched answers the same way, since the outcome asked for — no longer watching it — already holds.',
        tags: ['Pages'],
        params: pageParams,
        response: {
          200: {
            description: 'The page is no longer being watched',
            type: 'object',
            properties: {
              ok: { type: 'boolean' },
              isWatching: { type: 'boolean' }
            }
          }
        }
      }
    },
    async (req, reply) => {
      const userId = watcherOf(req, reply)
      if (!userId) {
        return reply
      }
      /*
        The page is NOT loaded first. Unwatching has to keep working for a page that has since been
        made unreadable, or the row would be stuck there with nothing in the interface able to remove
        it — and there is nothing to protect anyway: this only ever deletes the caller's own row.
      */
      await WIKI.models.pageWatching.unwatch({ pageId: req.params.pageId, userId })

      // -> No path or locale: the page was deliberately not loaded above, so the id is all this
      //    request ever knew about it
      await audit(req, 'page', 'unwatchPage', {
        pageId: req.params.pageId,
        siteId: req.params.siteId
      })

      return { ok: true, isWatching: false }
    }
  )

  /**
   * SET THE ASSIGNED WATCHERS OF A PAGE
   */
  app.put<{
    Params: { siteId: string; pageId: string }
    Body: { users?: string[]; groups?: string[] }
  }>(
    '/sites/:siteId/pages/:pageId/watchers',
    {
      // -> Changes something about the page for other people, so the scope of ownership and sign-off
      config: {
        scope: 'pages'
      },
      /*
        No route-level `permissions`: who may assign watchers is whoever may manage the page, which is
        a page rule and not something the group-wide list that hook reads can answer.
      */
      schema: {
        summary: 'Set the assigned watchers of a page',
        description:
          'Replaces the users and groups assigned to watch a page, together at most 50. A group stands for every one of its members at the time a notification goes out. Personal watches, set with `PUT …/watch`, are never touched.\n\nNeeds `read:pages` and `manage:pages` on the page; a page that is not live is answered as missing to whoever may not edit it. Naming a user who is not a watcher yet needs `list:users` (or `read:users`, `write:users`, `manage:users`) as well, and naming a new group `list:groups` (or `read:groups`, `write:groups`, `manage:groups`). Keeping or removing a watcher needs neither.\n\nA watcher must be an active user, or a group other than Guests. Refused with 423 while the page is locked against edits. Records no page version.',
        tags: ['Pages'],
        params: pageParams,
        body: {
          type: 'object',
          properties: {
            users: {
              type: 'array',
              maxItems: MAX_PAGE_ASSIGNED_WATCHERS,
              items: { type: 'string', format: 'uuid' }
            },
            groups: {
              type: 'array',
              maxItems: MAX_PAGE_ASSIGNED_WATCHERS,
              items: { type: 'string', format: 'uuid' }
            }
          }
        },
        response: {
          200: {
            description: 'The assigned watchers of the page as they now stand',
            type: 'object',
            properties: {
              ok: { type: 'boolean' },
              watchers: { $ref: 'PageAssignedWatchers#' }
            }
          }
        }
      }
    },
    async (req, reply) => {
      const actor = actorFrom(req)
      if (!actor) {
        return reply.unauthorized(userRequired(req, 'Changing the watchers of a page'))
      }
      const page = await loadWatchablePage(req, req.params.siteId, req.params.pageId)
      if (!page) {
        return reply.notFound('This page does not exist.')
      }
      if (!mayOnPage(req, 'manage:pages', page)) {
        return reply.forbidden('You are not allowed to manage this page.')
      }
      // -> Who watches it is among its properties, which a lock holds as it holds the page itself
      WIKI.models.pages.assertEditable(page)

      const users = [...new Set(req.body?.users ?? [])]
      const groups = [...new Set(req.body?.groups ?? [])]
      if (users.length + groups.length > MAX_PAGE_ASSIGNED_WATCHERS) {
        return reply.badRequest(`A page can have at most ${MAX_PAGE_ASSIGNED_WATCHERS} watchers.`)
      }
      /*
        Naming somebody takes being able to find them. Compared against the watchers the page has,
        per kind, so that somebody who cannot look users up can still keep or remove the ones there.
      */
      const current = await WIKI.models.pageWatching.assignedOf(page.id)
      const mayList = (needed: string[]) =>
        ['manage:system', ...needed].some((permission) => actor.permissions.includes(permission))
      const heldUsers = new Set(current.users.map((user) => user.id))
      const heldGroups = new Set(current.groups.map((group) => group.id))
      if (users.some((id) => !heldUsers.has(id)) && !mayList(LIST_USERS_PERMISSIONS)) {
        return reply.forbidden(
          'You are not allowed to look up users, so you cannot add them as watchers.'
        )
      }
      if (groups.some((id) => !heldGroups.has(id)) && !mayList(LIST_GROUPS_PERMISSIONS)) {
        return reply.forbidden(
          'You are not allowed to look up groups, so you cannot add them as watchers.'
        )
      }

      const watchers = await WIKI.models.pageWatching.setAssigned(page.id, { users, groups })

      // -> Counts, never names or members: `meta` carries identity, not content
      await audit(req, 'page', 'updatePageWatchers', {
        pageId: page.id,
        siteId: req.params.siteId,
        locale: page.locale,
        path: page.path,
        users: watchers.users.length,
        groups: watchers.groups.length
      })

      return { ok: true, watchers }
    }
  )

  /**
   * LIST WATCHED PAGES
   */
  app.get<{ Params: { siteId: string } }>(
    '/sites/:siteId/watching',
    {
      config: {
        scope: 'profile'
      },
      /*
        No route-level `permissions`. The rows are the caller's own, but the titles and paths in them
        are the pages', read as they are NOW: a page the caller may no longer read, or may not see
        while it is not live, drops out of the list, as it would be refused to them by the watch route.
        Its row is kept, so the page comes back if access does.
      */
      schema: {
        summary: 'List the pages the caller is watching',
        description:
          'The watch list of the caller on this site, most recently watched first. Titles and paths come from the pages themselves, so a page that has been renamed or moved is listed where it is now. A page the caller may no longer read, or may not see while it is not live, is left out.',
        tags: ['Pages'],
        params: {
          type: 'object',
          properties: {
            siteId: { type: 'string', format: 'uuid' }
          },
          required: ['siteId']
        },
        response: {
          200: {
            description: 'Watched pages',
            type: 'array',
            items: { $ref: 'WatchedPage#' }
          }
        }
      }
    },
    async (req, reply) => {
      const userId = watcherOf(req, reply)
      if (!userId) {
        return reply
      }
      const rows = await WIKI.models.pageWatching.listForUser(req.params.siteId, userId)
      return rows
        .filter((row) =>
          mayKnowOfPage(req, {
            siteId: req.params.siteId,
            locale: row.locale,
            path: row.path,
            tags: row.tags,
            isLive: row.isLive
          })
        )
        .map((row) => omit(row, ['tags', 'isLive']))
    }
  )
}

export default routes
