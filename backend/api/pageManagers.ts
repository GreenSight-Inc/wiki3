import { audit } from '../helpers/audit.ts'
import { LIST_GROUPS_PERMISSIONS, LIST_USERS_PERMISSIONS } from '../models/groups.ts'
import { MAX_PAGE_MANAGERS } from '../models/pageManagers.ts'
import { actorFrom, mayOnPage, unpublishedFor, userRequired } from './pages.ts'
import type { FastifyInstance } from 'fastify'

/**
 * Page Managers API Routes
 *
 * Whether a page is managed, and who manages it. See `models/pageManagers.ts` for what that means for
 * every write to the page.
 */
async function routes(app: FastifyInstance) {
  /**
   * SET PAGE MANAGERS
   */
  app.put<{
    Params: { siteId: string; pageId: string }
    Body: { isManaged: boolean; users?: string[]; groups?: string[] }
  }>(
    '/sites/:siteId/pages/:pageId/managers',
    {
      config: {
        scope: 'pages'
      },
      /*
        No route-level permissions: who may change a page's managers is whoever may manage the page,
        or one of its managers who may edit it. Both are page rules, which the group-wide list that
        hook reads cannot answer, so `pageManagers.mayChangeManagers` asks them below.
      */
      schema: {
        summary: 'Set whether a page is managed, and who manages it',
        description:
          'Replaces the managed switch of a page and its managers: users and groups, together at most 50. A group stands for every one of its members at the time of each check. On a managed page only a publisher saves, converts or deletes it directly: somebody holding `write:pages` on it who is one of its managers or holds `manage:pages` on it. Everybody else who can edit it sends an edit suggestion. Turning the switch off keeps the list.\n\nNeeds `manage:pages` on the page, or being one of its managers and holding `write:pages` on it, regardless of whether the page is managed now. A manager may remove themselves, and then loses the right at once unless they hold `manage:pages`. Naming a user who is not a manager yet needs `list:users` (or `read:users`, `write:users`, `manage:users`) as well, and naming a new group `list:groups` (or `read:groups`, `write:groups`, `manage:groups`). Keeping or removing a manager needs neither.\n\nA manager must be an active user, or a group other than Guests. Refused with 423 while the page is locked against edits, for a manager too, and with 400 for an idea on a feedback board, which cannot be managed. Records no page version.',
        tags: ['Pages'],
        params: {
          type: 'object',
          properties: {
            siteId: { type: 'string', format: 'uuid' },
            pageId: { type: 'string', format: 'uuid' }
          },
          required: ['siteId', 'pageId']
        },
        body: {
          type: 'object',
          required: ['isManaged'],
          properties: {
            isManaged: { type: 'boolean' },
            users: {
              type: 'array',
              maxItems: MAX_PAGE_MANAGERS,
              items: { type: 'string', format: 'uuid' }
            },
            groups: {
              type: 'array',
              maxItems: MAX_PAGE_MANAGERS,
              items: { type: 'string', format: 'uuid' }
            }
          }
        },
        response: {
          200: {
            description: 'Whether the page is managed, and its managers, as they now stand',
            type: 'object',
            properties: {
              ok: { type: 'boolean' },
              isManaged: { type: 'boolean' },
              managers: { $ref: 'PageManagers#' }
            }
          }
        }
      }
    },
    async (req, reply) => {
      const actor = actorFrom(req)
      if (!actor) {
        return reply.unauthorized(userRequired(req, 'Changing the managers of a page'))
      }
      const page = await WIKI.models.pages.getPage({
        siteId: req.params.siteId,
        id: req.params.pageId,
        unpublished: unpublishedFor(req)
      })
      if (!page || !mayOnPage(req, 'read:pages', page)) {
        return reply.notFound('This page does not exist.')
      }
      if (!(await WIKI.models.pageManagers.mayChangeManagers(page, actor))) {
        return reply.forbidden('You are not allowed to change the managers of this page.')
      }
      // -> Who manages it is among its properties, which a lock holds as it holds the page itself
      WIKI.models.pages.assertEditable(page)
      // -> An idea is edited through the feedback routes, which a managed page would refuse
      if (
        WIKI.models.feedback.boardOfIdea(req.params.siteId, page.locale, page.path, page.editor)
      ) {
        return reply.badRequest('An idea on a feedback board cannot be managed.')
      }

      const users = [...new Set(req.body.users ?? [])]
      const groups = [...new Set(req.body.groups ?? [])]
      if (users.length + groups.length > MAX_PAGE_MANAGERS) {
        return reply.badRequest(`A page can have at most ${MAX_PAGE_MANAGERS} managers.`)
      }
      /*
        Naming somebody takes being able to find them. Compared against the managers the page has,
        per kind, so that somebody who cannot look users up can still keep or remove the ones there.
      */
      const current = await WIKI.models.pageManagers.managersOf(page.id)
      const mayList = (needed: string[]) =>
        ['manage:system', ...needed].some((permission) => actor.permissions.includes(permission))
      const heldUsers = new Set(current.users.map((user) => user.id))
      const heldGroups = new Set(current.groups.map((group) => group.id))
      if (users.some((id) => !heldUsers.has(id)) && !mayList(LIST_USERS_PERMISSIONS)) {
        return reply.forbidden(
          'You are not allowed to look up users, so you cannot name them as managers.'
        )
      }
      if (groups.some((id) => !heldGroups.has(id)) && !mayList(LIST_GROUPS_PERMISSIONS)) {
        return reply.forbidden(
          'You are not allowed to look up groups, so you cannot name them as managers.'
        )
      }

      const saved = await WIKI.models.pageManagers.setManagers(page.id, {
        isManaged: req.body.isManaged,
        users,
        groups
      })

      await audit(req, 'page', 'updatePageManagers', {
        pageId: page.id,
        siteId: req.params.siteId,
        locale: page.locale,
        path: page.path,
        isManaged: saved.isManaged,
        users: saved.managers.users.length,
        groups: saved.managers.groups.length
      })

      return { ok: true, isManaged: saved.isManaged, managers: saved.managers }
    }
  )
}

export default routes
