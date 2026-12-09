## Context

See proposal.md section Why for the motivation. Every name below was checked against the working copy on 2026-12-08, on top of upstream 3.8.1 (merge commit `807d5065`).

- **Personal watching.** `pageWatching` holds one row per person and page. `userId` is NOT NULL and a unique index covers `(pageId, userId)`. It is in a committed migration. `backend/api/watching.ts` holds the bell routes with `config.scope: 'profile'` and the helper `loadWatchablePage`. `backend/models/pageWatching.ts` holds `isWatching`, `watch`, `unwatch`, and `listForUser`.
- **The audience.** `watchersOf` in `backend/notifications/recipients.ts` yields watcher ids in ascending order, 1,000 at a time, by keyset. `watchedPage` and `watchedPageComment` both use it. For `page:delete` it reads `event.recipients`, which `notifications.emit` in `backend/models/notifications.ts` fills with `ARRAY(SELECT "userId" FROM "pageWatching" WHERE "pageId" = …)` in the INSERT itself. `pages.deletePage` and the folder delete in `backend/models/pages.ts` pass `watchersOf` to `emit`.
- **The fan-out.** `recipientsAmong` in `backend/notifications/fanout.ts` drops the actor and keeps active accounts that are not system accounts. `RunContext.mayAccess` checks the category `access` list per group set, and for a page that was not live it also needs `write:pages` or `manage:pages`. This is a change from the version the dropped proposal read (3.3.1). The category field `access` is now a list, and `NotificationEvent.data.page.isLive` replaced the publish state. The old open question about pages that are not live is therefore closed by the code: assigned watchers get the same rule as personal ones.
- **Two precedents for user-or-group rows.** `pageOwners` and `pageSignOffApprovers` in `backend/db/schema.ts` hold a nullable `userId` and a nullable `groupId`. A check says that exactly one is set. Two unique indexes cover each kind. Each column has an index. `pageSignOffApprovers` mixes users and groups on one page. Both cascade from the page. `pageSignOffApprovers` is the template. It sets the list in one transaction that locks the page row, and it names no `siteId`.
- **The sign-off route is the template for the route.** `PUT /sites/:siteId/pages/:pageId/sign-off` takes `manage:pages`. It calls `WIKI.models.pages.assertEditable(page)` after the check. It compares the requested ids with the held ones to decide whether a lookup rung is needed. It writes an audit action. `backend/api/pageOwners.ts` does the same with `write:pages`.
- **Frontend.** `PagePropertiesDialog.vue` has the section `refCardSignOff` with two `w-select` pickers. They are fed by `lookupUsers`, `lookupGroups`, `state.userOptions`, and `state.groupOptions`. The section has a `mayListUsers` and a `mayListGroups` computed and a read-only branch for a writer. `stores/page.js` holds `signOffSettings` (the server copy), `pageSaveSignOff`, and a `pageSave` that sends each pending part by its own request. `stores/editor.js` holds the pending `signOff` and counts it in `hasPendingChanges` and not in `hasPendingPageChanges`.
- **Site delete.** `backend/models/sites.ts` removes `pageWatching` rows by `siteId` because that column has no cascade. A table with no `siteId` that cascades from `pages` needs no line there.
- **Audit.** `AUDIT_ACTIONS` in `backend/models/auditLog.ts` is a closed list. `watchPage` and `unwatchPage` sit in the `page` list. Each key is also a locale key `admin.audit.actions.<action>`.
- **Old fork.** Its `setWatchers` replaced all rows of a page, personal ones included. A manager who saved the list removed everyone who had watched on their own. This change keeps the two kinds apart. The fork stored user or group in one table and expanded groups to live membership when mail went out. This change keeps both of those behaviors.
- The working tree was clean on 2026-12-08, so no uncommitted work overlaps these files.

## Goals / Non-Goals

**Goals:**

- One recipient query covers personal watchers, assigned users, and group members. The fan-out steps stay the only place for exclusion, access, and preferences.
- No change to the committed `pageWatching` shape and no change to personal watching.
- A replace of the assigned list never touches a personal watch.

**Non-Goals:** the items in proposal.md section Non-goals.

## Decisions

### D1. A new table `pageAssignedWatchers`

Columns: `id` uuid primary key. `createdAt` timestamp, not null, default now. `pageId` uuid not null, references `pages.id`, on delete cascade. `userId` uuid, references `users.id`, on delete cascade. `groupId` uuid, references `groups.id`, on delete cascade. Check `pageAssignedWatchers_watcher_check`: `num_nonnulls("userId", "groupId") = 1`. Indexes: unique `pageAssignedWatchers_page_user_idx` on `(pageId, userId)`, unique `pageAssignedWatchers_page_group_idx` on `(pageId, groupId)`, `pageAssignedWatchers_userId_idx`, and `pageAssignedWatchers_groupId_idx`. The shape copies `pageSignOffApprovers`, so users and groups mix on one page. A doc comment says the table is not page content, for the reason `pageOwners` is a table.

No `siteId` column, as for owners and approvers. A deleted site removes its pages and the rows go with them.

Alternative rejected: reuse `pageWatching` with a nullable `groupId` and a flag for assigned rows. It changes a committed shape, makes `userId` nullable, and forces a guard into `isWatching`, `watch`, `unwatch`, `listForUser`, and the deletion capture. Then a replace of the assigned list deletes the rows of people who watch for themselves. That is the old fork's flaw. A table of its own leaves every personal-watch path as it is.

### D2. The migration `page-assigned-watchers`

Edit `backend/db/schema.ts` to add the table after `pageWatching`. Then run `cd backend && npm run db-generate -- --name=page-assigned-watchers`. The migration creates the table, the check, the four indexes, and the three foreign keys. It converts no rows, because no installation holds assigned watchers. After it, the code reads one shape and carries no fallback.

Rollback: `git revert` of the commit removes the code. The table stays in the database, empty or holding rows that nothing reads. No reverse migration is needed. A later forward migration drops the table if the feature is removed for good.

### D3. `watchersOf` reads three sources in one ordered query

`watchersOf` keeps its signature and its keyset contract. For an edit or a comment it runs one query in the style of `ownersOf`:

```sql
SELECT id FROM (
  SELECT "userId" AS id FROM "pageWatching" WHERE "pageId" = $page
  UNION
  SELECT a."userId" AS id FROM "pageAssignedWatchers" a
  WHERE a."pageId" = $page AND a."userId" IS NOT NULL
  UNION
  SELECT ug."userId" AS id FROM "pageAssignedWatchers" a
  JOIN "userGroups" ug ON ug."groupId" = a."groupId"
  WHERE a."pageId" = $page
) audience
WHERE id > $cursor::uuid
ORDER BY id
LIMIT $limit
```

The `WHERE` line appears only when a cursor exists. `UNION` removes duplicates, so a person reachable several ways appears once. That matters twice. The keyset contract asks for strictly ascending ids, and the multi-row upsert in the fan-out fails if one INSERT holds the same `(userId, groupKey)` twice.

Group membership is read from `userGroups` at fan-out time, never copied. `recipientsAmong` then drops the actor, disabled accounts, and system accounts, so the query does not filter them. The guest account is a system account.

Both `watchedPage` and `watchedPageComment` use `watchersOf`, so both reach assigned watchers. Assumption: an assigned watcher means the same as a personal one, so comments count. See Open Questions.

### D4. The deletion capture includes assigned watchers

`notifications.emit` builds `recipients` with the same union in the same statement:

```sql
ARRAY(
  SELECT "userId" FROM "pageWatching" WHERE "pageId" = $page
  UNION
  SELECT "userId" FROM "pageAssignedWatchers" WHERE "pageId" = $page AND "userId" IS NOT NULL
  UNION
  SELECT ug."userId" FROM "pageAssignedWatchers" a
  JOIN "userGroups" ug ON ug."groupId" = a."groupId"
  WHERE a."pageId" = $page
)
```

Membership is frozen at the moment of the deletion, the last moment the rows exist. `fromList` already deduplicates and sorts. The callers do not change: `deletePage` and the folder delete already pass `watchersOf`. A deletion by tag goes through the same bulk loop. The rule in `.claude/rules/notifications.md` holds: every path that deletes page rows still emits through `emit` first.

### D5. The model lives in `backend/models/pageWatching.ts`

Constants and types: `MAX_PAGE_ASSIGNED_WATCHERS = 50`, and `interface PageAssignedWatchers { users: UserLookup[]; groups: GroupLookup[] }`. Two methods join the `PageWatching` class.

- `assignedOf(pageId): Promise<PageAssignedWatchers>` has the query of `pageSignOff.settingsOf`: left joins to `users` with `isActive` and `NOT isSystem`, and to `groups`, ordered by `coalesce(users.name, groups.name)`. A user disabled after the assignment is left out. The next save of the list drops the row, as it does for sign-off approvers and page owners.
- `setAssigned(pageId, { users, groups }): Promise<PageAssignedWatchers>` deduplicates the ids. It refuses more than the limit with `CustomError('pageWatchersTooMany', 'A page can have at most 50 watchers.')`. It checks users through `WIKI.models.users.lookup({ ids, limit })` and groups through `WIKI.models.groups.lookup({ ids, limit })`, which never returns the guests group. A missing id throws `CustomError('pageWatcherInvalid', 'Every watcher must be an active user or a group other than Guests.')`. `CustomError` answers 400. In one transaction it locks the page row with `FOR UPDATE`, deletes the assigned rows of the page, and inserts the new ones. It returns `assignedOf(pageId)`.

The model says nothing about the caller. The route decides who calls it. `watch`, `unwatch`, `isWatching`, and `listForUser` stay as they are.

### D6. Permissions

| Act | Permission | Kind | Where checked |
| --- | --- | --- | --- |
| Reach the route | `read:pages` on the page, with `unpublishedFor(req)` | page rule | handler, through `loadWatchablePage` |
| Change the list | `manage:pages` on the page | page rule | handler, `mayOnPage` |
| Add a user not on the list | a `LIST_USERS_PERMISSIONS` rung or `manage:system` | global | handler, `actor.permissions` |
| Add a group not on the list | a `LIST_GROUPS_PERMISSIONS` rung or `manage:system` | global | handler, `actor.permissions` |
| See the list in the payload | `write:pages` or `manage:pages` on the page | page rule | `GET` page handler in `api/pages.ts` |
| Receive a notification | `read:pages`, and `read:comments` for a comment | page rule | fan-out, category `access` |

The route declares no `config.permissions` and says so in a `No route-level permissions:` comment, as `api/pageSignOff.ts` does. A page rule permission cannot go through that hook. No new global permission is proposed.

Why `manage:pages`: an assignment makes the wiki mail other people who did not ask for it. Sign-off approver lists have the same effect and take `manage:pages`. The old fork limited assignment to page managers and administrators, and `manage:pages` is the nearest permission that exists before change 11. With `write:pages`, every editor could mail any user. Holders of `write:pages` still see the list read-only, which matches sign-off. The user confirms the choice (Open Questions).

### D7. The route

`PUT /sites/:siteId/pages/:pageId/watchers` joins `backend/api/watching.ts`, after the personal routes.

- `config.scope: 'pages'`, the scope of the ownership and sign-off routes, since the call changes something about a page for other people. The personal routes keep `scope: 'profile'`.
- Params: the existing `pageParams` of the file. Body: `{ users?: string[], groups?: string[] }`, each `format: 'uuid'`, `maxItems: 50`.
- Response 200: `{ ok: boolean, watchers: PageAssignedWatchers# }`. A new shared schema `PageAssignedWatchers` goes in `backend/api/schemas/page.ts` next to `PageOwnership`, with `users` as `UserLookup#` items and `groups` as `GroupLookup#` items.
- Order of checks. `actorFrom(req)` or 401 through `userRequired(req, 'Changing the watchers of a page')`. Then `loadWatchablePage`, or 404 "This page does not exist.". Then `mayOnPage(req, 'manage:pages', page)`, or 403 "You are not allowed to manage this page.". Then `WIKI.models.pages.assertEditable(page)`, or 423. Then the count check, or 400. Then the lookup rungs, compared against `assignedOf(page.id)` per kind, or 403 with the two messages in the spec. Then `setAssigned`.
- After success: `audit(req, 'page', 'updatePageWatchers', { pageId, siteId, locale, path, users: n, groups: n })`. The action joins the `page` list of `AUDIT_ACTIONS` after `unwatchPage`. The meta holds no names and no members, per `.claude/rules/audit-log.md`.
- The route returns no module configuration, so no prop masking applies. The user entries are `UserLookup` objects (id, name, handle, avatar flag) and carry no email address.

### D8. The page payload

`GET` of a single page in `backend/api/pages.ts` adds `mayWrite || mayOnPage(req, 'manage:pages', page) ? WIKI.models.pageWatching.assignedOf(page.id) : null` to the existing `Promise.all`, next to `ownership`. The field `watchers` joins the page response schema in `backend/api/schemas/page.ts` as `anyOf: [null, PageAssignedWatchers#]` with a description that names both permissions. The name of the field is `watchers`. It does not clash with `isWatching`, which stays the personal flag.

### D9. The frontend

- `frontend/src/stores/page.js`: a state field `watchers: null`, set where the page payload sets `ownership` and reset where `ownership` is reset. A new action `pageSaveWatchers({ users, groups })` calls `API_CLIENT.put(\`sites/${siteStore.id}/pages/${this.id}/watchers\`, { json: { users: ids, groups: ids } })`, patches `watchers` from the answer, and calls `editorStore.settleChanges()`. `pageSave` takes `editorStore.watchers` with the owners, the lifecycle rules, and the sign-off. It sends the page fields only when something about the page itself changed, and puts the unsent part back as pending on failure.
- `frontend/src/stores/editor.js`: a state field `watchers: null`, the pending edit. `hasPendingChanges` counts it. `hasPendingPageChanges` does not, so a change of watchers alone records no version. `settleChanges` resets it.
- `frontend/src/components/PagePropertiesDialog.vue`: a new section `refCardWatchers` after `refCardSignOff` and before `refCardPublishState`. Like the sign-off section it carries no `alt-card`, so the alternation of the other sections stays as it is. It shows when the editor mode is not `suggest`, `pageStore.watchers !== null`, and the person holds `write:pages` or `manage:pages` on the page. With `manage:pages` it uses two `w-select` pickers with `multiple`, `use-input`, `use-chips`, and `remote-filter`, fed by the existing `lookupUsers`, `lookupGroups`, `state.userOptions`, and `state.groupOptions`. Without a lookup rung it shows `w-chip` items with a remove control and the matching hint. With `write:pages` only it shows plain chips and the read-only note. A `quickaccess` entry with icon `la:bell` joins the list. The handlers are named functions, never two statements in one attribute.
- The section reuses existing classes and components only. It adds no dark-mode rule, so no `.w-dark-surface` twin is needed.

### D10. Locale keys

In `backend/locales/en.json`, next to their neighbors (`editor.props.signOff*` for the panel keys and `admin.audit.actions.updatePageOwnership` for the audit key):

| Key | English string |
| --- | --- |
| `editor.props.watchers` | Watchers |
| `editor.props.watchersHint` | People and groups named here are told about changes and comments on this page, by their own notification settings. Anybody can also watch the page for themselves. |
| `editor.props.watchersUsers` | Watching users |
| `editor.props.watchersGroups` | Watching groups |
| `editor.props.watchersNoListUsers` | You are not allowed to look up users, so you can remove a watcher but not add one. |
| `editor.props.watchersNoListGroups` | You are not allowed to look up groups, so you can remove a watching group but not add one. |
| `editor.props.watchersRemove` | Remove {name} |
| `editor.props.watchersReadOnly` | Only somebody who can manage this page can change its watchers. |
| `admin.audit.actions.updatePageWatchers` | Changed the watchers of a page |

The pickers reuse `editor.props.ownersNoResults` for an empty search. The route messages are server strings and are not locale keys, as for the sign-off route.

### D11. Documentation

`.claude/rules/notifications.md` gets one bullet: `watchersOf` covers assigned users and assigned groups through `pageAssignedWatchers`, the deletion capture uses the same union, and a replace never touches `pageWatching`. Its `paths:` list gains `backend/models/pageWatching.ts` and `backend/api/watching.ts`, since a change there now needs the rule. `dev/specs/notifications.md` sections 4.2 and 6.3 name assigned watchers as candidates and show the new union. `.claude/rules/audit-log.md` needs no edit because it lists no action names.

### Files by workspace

- backend: `db/schema.ts`, the new migration directory under `db/migrations/`, `models/pageWatching.ts`, `notifications/recipients.ts`, `models/notifications.ts`, `api/watching.ts`, `api/pages.ts`, `api/schemas/page.ts`, `models/auditLog.ts`, `locales/en.json`.
- frontend: `src/stores/page.js`, `src/stores/editor.js`, `src/components/PagePropertiesDialog.vue`.
- docs: `.claude/rules/notifications.md`, `dev/specs/notifications.md`.

## Risks / Trade-offs

- [A large group such as Users is assigned to a busy page] → Many inboxes fill. Coalescing keeps one unread entry per person per page. The email delay groups a burst into one mail. Access and preferences still apply. Only `manage:pages` holders can assign.
- [A person cannot leave one assignment alone] → The person turns the category off in Profile, Notifications, or asks to leave the group. A per-person opt-out is a non-goal.
- [The bell shows "Watch Page" to a person who already hears through an assignment] → Accepted. The bell reports the personal watch, and a personal watch beside an assignment still yields one entry.
- [The recipient query joins `userGroups` per batch] → `userGroups_groupId_idx` and the new indexes cover the join. A page lists at most 50 entries.
- [Typecheck does not run the SQL] → Task 3.4 reads the query against the schema. The check set alone is the tier. See Open Questions.
- [A deleted user leaves an assignment row] → The foreign key cascades, so no row survives its user or its group.

## Migration Plan

1. The schema edit and `npm run db-generate -- --name=page-assigned-watchers` create the migration. It runs on the next boot.
2. After the cutover, a manager assigns watchers by hand. Change 17 owns any import of legacy rows.
3. Rollback is `git revert`. The empty table stays and nothing reads it.

## Open Questions

- Assigning permission: default applied, `manage:pages` on the page. The alternative is `write:pages`. See D6. Answered on 2026-12-08: the user confirmed `manage:pages`.
- Assigned watchers hear about comments too: default applied, yes, through `watchersOf` for both categories. The alternative adds a second function for the comment category. Answered on 2026-12-08: yes, edits and comments.
- An assigned person cannot remove their own assignment: default applied, no removal from the bell. The alternative adds a second code path and an audit action. Answered on 2026-12-08: confirmed. The profile setting is the only way.
- Verification tier: default applied, the check set alone. The alternative is a throwaway instance for the fan-out.
- Locked pages: default applied, the route answers 423. Personal watching stays open.
- Limit of 50 users and groups together: default applied, 50.
- Placement of the section without `alt-card`: default applied, as the sign-off section does. The alternative is to rebalance the alternation, which edits untouched markup.
