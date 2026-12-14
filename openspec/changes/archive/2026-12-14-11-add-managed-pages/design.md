## Context

See proposal.md section Why for the motivation. Every name below was checked against the working copy on 2026-12-08, on top of upstream 3.8.1 (merge commit `807d5065`). The user answered the six open questions on 2026-12-08. D5, D8, D11, D12, D21, and D22 carry the answers.

- **Edit suggestions today.** `pageEditSubmissions` in `backend/db/schema.ts` holds `content`, `patch`, `baseHash`, `guestName`, `guestEmail`, `pageId`, `siteId`, and `authorId`. A partial unique index allows one row per account per page. The table is committed, and upstream owns it. `backend/models/approvals.ts` holds the rules cache and these methods: `findSubmitRule`, `reviewerScope`, `reviewsUnder`, `canReviewPage`, and `pageViewerState`. It also holds `getOwnSubmission`, `saveSubmission`, `getReviewableSubmissions`, `getSubmissionForReview`, `approveSubmission`, and `rejectSubmission`.
- **The suggestion routes.** `backend/api/approvals.ts` holds them. `GET` and `PUT /sites/:siteId/pages/:pageId/suggestions/self` read and submit. The `PUT` body is `{ content, guestName?, guestEmail? }`. `GET /sites/:siteId/approvals/submissions` is the queue. `GET …/approvals/submissions/:submissionId` answers the shared schema `PageEditSubmissionDetail` from `backend/api/schemas/approval.ts`. `POST …/submissions/:id/approve` and `…/reject` decide. `GET /sites/:siteId/pages/:pageId/submissions` is the per-page list. All carry `config.scope: 'approvals'`.
- **A suggestion carries the text only today.** `saveSubmission` stores `content` and a patch against the page text. `pageSubmitSuggestion` in `frontend/src/stores/page.js` sends `content` only. `PageHeader.vue` makes the title and the description editable only for `isEditing`, which excludes suggest mode.
- **A suggestion needs an approval rule today.** `findSubmitRule` returns null in two cases. No enabled rule names one of the caller's groups, or the page switch `allowContributions` is off. For a page that no enabled rule covers, `reviewsUnder` returns false. So `review:pages` makes a reviewer only on a covered page. For a site with no enabled rule, `getReviewableSubmissions` returns an empty list.
- **The contributions switch is a page switch.** `allowContributions` is a page field, labeled `editor.props.allowContributions` ("Allow Contributions") in `PagePropertiesDialog.vue`. A save through `PATCH` changes it. No site-wide switch for suggestions exists in `backend/models/sites.ts` or `backend/api/schemas/site.ts`. An open suggestion stays in the queue after the switch goes off, by the comment in `getReviewableSubmissions`.
- **Accepting today.** `approveSubmission` calls `pages.updatePage` with `{ content, render }` and the reviewer as the actor. So the reviewer becomes the author of the version. It returns a boolean, so the audit entry `approvePageEdit` names no version. `rejectSubmission` deletes the row. The reject route takes no body. Neither sends a notification. Only the webhooks `submission:approve` and `submission:reject` tell the outside.
- **Tags.** `write:tags` is a page rule permission in `PAGE_PERMISSIONS` of `backend/models/groups.ts`. `retagRefusal(req, target, tags)` in `backend/api/pages.ts` asks `write:tags` on both sides of a retag and `write:pages` on the retagged page. It answers null for an unchanged set. `assertValidTags` in `backend/helpers/tags.ts` refuses a malformed new tag with 400 `tagInvalid`. `updatePage` calls `assertValidTags` and leaves `retagRefusal` to its callers. `PagePropertiesDialog.vue` offers the tag field only for `write:tags` at the path (`mayWriteTags`).
- **No submitter notification exists.** `NOTIFICATION_EVENT_KINDS` in `backend/notifications/types.ts` has `submission:new` and nothing for the outcome. `reviewRequested` sends `submission:new` to `reviewersOf` in `backend/notifications/recipients.ts`, which reads only the reviewer groups of covering rules.
- **No withdraw exists.** The suggestion routes have no `DELETE`. Discarding in the editor leaves the stored suggestion as it is.
- **Suggest mode on the frontend.** `stores/page.js` has `pageSuggest` and `pageSubmitSuggestion`. `PageHeader.vue` shows Edit to a holder of `write:pages` (`userStore.can`). Otherwise, for a true `pageStore.canSuggestEdits`, it shows "Suggest Edits". `PageActionsCol.vue` opens the properties panel for any holder of `write:pages`, suggest mode included. `PagePropertiesDialog.vue` hides its owner, sign-off, lifecycle, and edit lock parts in suggest mode. The three editors refuse a pasted file in suggest mode with `editor.pendingAssetsNotInSuggestions`.
- **The review screen.** `frontend/src/pages/InboxReview.vue` shows a Monaco diff: the page on the left and the editable suggestion on the right. Decline is a yes or no dialog with no comment field. It shows no title, description, or tags.
- **The write paths.** `pages.updatePage`, `convertPage`, `movePage`, and `deletePage` in `backend/models/pages.ts` call `assertEditable` first. Their callers are these:
  - the page routes in `backend/api/pages.ts`, and `approveSubmission`
  - the MCP tool `update_page` (`backend/mcp/tools/edit.ts`)
  - the lifecycle runner (`backend/models/pageLifecycle.ts`) and `relinkMovedPage`
  - Check and Fix Content (`backend/models/contentFixes.ts`) and the feedback routes (`backend/api/feedback.ts`)
  - `adoptStoredPage`, for storage imports and the importers, and the deletes of the git target
  - `deletePagesByTag`, and `deleteOrphaned` after a folder delete

   A version restore in `PageHistoryOverlay.vue` is a plain `PATCH`. The collaboration room (`backend/controllers/collab.ts`) admits a session with `write:pages`.
- **Route permissions today.** `PATCH`, `PUT …/editor`, and `POST …/render` check `write:pages`. `PUT …/path` checks `manage:pages` at the source and the destination. `DELETE` checks `delete:pages`. `PUT …/ownership` (`backend/api/pageOwners.ts`) and the lifecycle rules route (`backend/api/pageLifecycle.ts`) check `write:pages`. `PUT …/sign-off` and `PUT …/edit-lock` check `manage:pages`. A folder rename or move checks `manage:pages` on every page of the branch (`mayOnBranch` in `backend/api/tree.ts`). A folder delete checks `delete:pages` on each page.
- **The storage exception.** `assertEditable` lets a write through while `storage.isImporting()` holds. That scope is opened only by `storage.importingFrom`. The other importers run under `notifications.withOrigin('import')`, not under it, and pass an actor with no groups and no permissions.
- **Two precedents for a user-or-group list.** `pageOwners` and `pageSignOffApprovers` hold a nullable `userId` and `groupId` with a `num_nonnulls` check. `pageSignOffApprovers` mixes both kinds on one page. Change 08 copies it for `pageAssignedWatchers`.
- **Session groups are not live.** `groups.groupIdsForRequest` returns `req.session.groups`, set at login. Sign-off reads approvers live from `userGroups` (`currentApproverIds`).
- **The old fork.** `server/graph/resolvers/pageWorkflow.js` in `../wiki` has `canManagePage`: `manage:pages` on the page, or `pageManagers.isManager`. `setManaged` and `setManagers` both ask it, with no `write:pages` question and regardless of the switch. `server/models/pages.js` refused a direct `updatePage` on a managed page unless the user held `manage:pages` or was a manager. Its drafts carried title and description. A rejected draft went back to `open`.
- **The upstream drafts plan.** `dev/specs/drafts.md` plans `pageDrafts`, `features.drafts`, `drafts.mayPublish(actor, page)`, and accepting a suggestion into the draft (section 8.3).
- The working tree held only the untracked change folders 08, 09, 10, 14, 15, and 16 on 2026-12-08. No uncommitted code overlaps these files.

## Goals / Non-Goals

**Goals:**

- One check, in the page model, decides whether a write to a managed page goes through. Every caller meets it, as every caller meets the edit lock.
- A person who is not a publisher reaches the existing suggestion flow with no approval rule to write.
- A suggestion on a managed page carries the text, the title, the description, and the tags.
- The committed tables `pageEditSubmissions`, `approvalRules`, and `pageHistory` keep their shape.
- Being a manager grants the review and the managed settings, and nothing else.

**Non-Goals:** the items in proposal.md section Non-goals.

## Decisions

### D1. Stored shape: `pages.isManaged` and the table `pageManagers`

`pages` gains `isManaged: boolean().notNull().default(false)`, next to `isEditLocked`, with a comment that it is not page content.

`pageManagers` copies `pageSignOffApprovers`: `id` uuid primary key. `pageId` uuid not null, references `pages.id`, on delete cascade. `userId` uuid, references `users.id`, on delete cascade. `groupId` uuid, references `groups.id`, on delete cascade. Check `pageManagers_manager_check`: `num_nonnulls("userId", "groupId") = 1`. Unique indexes `pageManagers_page_user_idx` on `(pageId, userId)` and `pageManagers_page_group_idx` on `(pageId, groupId)`. Indexes `pageManagers_userId_idx` and `pageManagers_groupId_idx`. No `siteId`, as for owners and approvers. A doc comment says why it is a table and not page content.

The switch is separate from the list. Turning the switch off keeps the list for a later switch on. That is the old fork's shape, and it lets a manager suspend the rule without losing the list.

Alternative rejected: a managed flag implied by a non-empty list. After a deleted account, it cannot express a managed page with an empty list. A deleted group then changes the meaning of the page.

The third new table, `pageEditSubmissionProps`, is D21.

### D2. The migration `managed-pages`

Edit `backend/db/schema.ts` for D1 and D21 together, then run `cd backend && npm run db-generate -- --name=managed-pages`. One migration covers the change. Expected SQL:

- one `ALTER TABLE "pages" ADD COLUMN "isManaged" boolean DEFAULT false NOT NULL`
- one `CREATE TABLE "pageManagers"`, its check, four indexes, and three foreign keys with `ON DELETE cascade`
- one `CREATE TABLE "pageEditSubmissionProps"` and one foreign key to `pageEditSubmissions` with `ON DELETE cascade`

No statement alters `pageEditSubmissions` or any other table. The migration converts no rows. No installation holds managed pages, and the default makes every page unmanaged. No existing suggestion has a property row, which reads as a suggestion that changes no property. After it, the code reads one shape with no fallback.

Rollback: `git revert` of the commit removes the code. The column and the two tables stay in the database and nothing reads them. No reverse migration is needed. If the feature goes for good, a later forward migration drops them.

### D3. Not page content

`isManaged` joins `EXCLUDED_FROM_META` and `NOT_REPORTED_AS_CHANGED` in `backend/models/pageHistory.ts`, beside `signOffMode`. No version records it and a restore never changes it. `toStoragePage` writes no new field, so no storage target receives it. `createPage` and `restorePage` write explicit columns. So these pages start unmanaged with no rows: a duplicate, a template start, a restored page, and a folder duplicate. `tree.duplicateFolder` calls `createPage`. A deleted page loses its rows by the cascade.

Assumption: a restored page that starts unmanaged is acceptable, because only a publisher deletes a managed page (D6). The restorer still needs `delete:pages`.

### D4. The model `backend/models/pageManagers.ts`

A new model, registered in `backend/models/index.ts` as `WIKI.models.pageManagers`. Constants and types: `MAX_PAGE_MANAGERS = 50`, `interface PageManagers { users: UserLookup[]; groups: GroupLookup[] }`.

- `managersOf(pageId): Promise<PageManagers>` with the query of `pageSignOff.settingsOf`: left joins to `users` with `isActive` and `NOT isSystem`, and to `groups`, ordered by `coalesce(users.name, groups.name)`.
- `setManagers(pageId, { isManaged, users, groups }): Promise<{ isManaged: boolean; managers: PageManagers }>` deduplicates, refuses more than 50 with `CustomError('pageManagersTooMany', 'A page can have at most 50 managers.')`, and looks the ids up through `users.lookup` and `groups.lookup` (which never returns the guests group). A missing id throws `CustomError('pageManagerInvalid', 'Every manager must be an active user or a group other than Guests.')`. In one transaction it locks the page row `FOR UPDATE`, writes `isManaged`, deletes the rows of the page, and inserts the new ones. Only the flag on `pages` changes, so `updatedAt` does not move and no version is recorded.
- `isManager(pageId, userId): Promise<boolean>` reads membership live. It ignores the switch, so a listed manager stays a manager while the switch is off.

```sql
SELECT 1 FROM "pageManagers" m
WHERE m."pageId" = $page
  AND (m."userId" = $user
       OR m."groupId" IN (SELECT "groupId" FROM "userGroups" WHERE "userId" = $user))
LIMIT 1
```

- `managedPageIdsOf(siteId, userId): Promise<Set<string>>` is the same predicate joined to `pages` on `siteId` and `isManaged = true`. The review queue asks it once per request.
- `mayPublish(page, actor): Promise<boolean>` is the one definition of a publisher beyond `write:pages`. A page with `isManaged` false answers true. Otherwise it answers `groups.checkAccess(actor, 'manage:pages', page)` (which answers `manage:system` itself), or `isManager(page.id, actor.id)`. `write:pages` stays the caller's question, since every route asks it already.
- `mayChangeManagers(page, actor): Promise<boolean>` is the rule of D5: `checkAccess(actor, 'manage:pages', page)`, or `checkAccess(actor, 'write:pages', page)` and `isManager(page.id, actor.id)`. An actor with no account answers false before any query.
- `assertMayPublish(page, actor): Promise<void>` throws `CustomError('pageManaged', 'This page is managed. Send your change as a suggestion for its managers to review.', 403)` for a false `mayPublish`. It lets everything through while `storage.isImporting()` holds or while `publishingSuggestion` (D9) holds.
- `unpublishableIn(siteId, pageIds, actor): Promise<string[]>` returns the managed pages among `pageIds` on which the actor is not a publisher. The folder delete asks it.

The model says nothing about the request. The routes decide who calls it.

### D5. Who sets the switch and the list

Answered on 2026-12-08: a holder of `manage:pages` on the page, and each manager of the page, as in the old fork. The rule is `pageManagers.mayChangeManagers` (D4), asked in the handler of D7. The consequences, from the code:

- **One route sets both.** `isManaged` is written only by `PUT …/managers`. No other route sets it, so the rule has one place.
- **A manager needs `write:pages` on the page.** Being a manager grants nothing by itself (D4). A manager with `read:pages` only is not a publisher, so they do not decide who publishes. The old fork asked no `write:pages`. See Open Questions.
- **So only publishers change the managed settings.** A manager with `write:pages` is a publisher, and so is a holder of `manage:pages` with `write:pages`. A holder of `manage:pages` without `write:pages` also passes, as for sign-off.
- **The switch does not matter for this rule.** A listed manager with `write:pages` turns the switch back on after somebody turns it off.
- **A manager adds and removes managers, themselves included.** Adding a user takes a `list:users` rung, as in D7. Adding a group takes a `list:groups` rung. Removing takes neither.
- **The last manager leaves.** The route stores an empty list and keeps `isManaged` true. The caller loses the right at once, unless they hold `manage:pages`. Only holders of `manage:pages` then publish and change the settings. The properties panel shows `editor.props.managedEmpty` before the save.
- **Group managers count live.** A member of a manager group with `write:pages` passes, through `isManager` on `userGroups`. A member removed from the group fails on the next request, regardless of what their session holds.
- **A guest never qualifies.** The route answers 401 to a request without an account. The guests group is never a manager, since `groups.lookup` never returns it.
- **The edit lock holds for everybody.** The route calls `assertEditable` after the permission question and answers 423, managers included. Only a holder of `manage:pages` clears the lock through `PUT …/edit-lock`.
- **No new permission.** The rule uses `manage:pages`, `write:pages`, the manager rows, and the existing lookup rungs.

### D6. Every write path

The check runs in the model, right after `assertEditable`, so the edit lock answers first (423 before 403). The model asks only for a manager or `manage:pages`. Each route keeps asking its own permission first: `write:pages` for a save, `manage:pages` for a move, and `delete:pages` for a delete. The routes also ask `mayPublish` early where a route-level refusal reads better, and to keep their refusal before any side effect.

| Path | Code | What a non-publisher gets on a managed page |
| --- | --- | --- |
| Direct save, any field | `PATCH …/pages/:pageId` → `updatePage` | 403 `pageManaged` |
| Version restore | `PageHistoryOverlay.vue` → `PATCH` | 403 `pageManaged`. The overlay hides Restore for a reader whose `viewer.canPublish` is false |
| Change of editor | `PUT …/editor` → `convertPage` | 403 `pageManaged`. The model asks before it writes the editor column |
| Move or rename | `PUT …/path` → `movePage` | Needs `manage:pages` today, so the model check always passes here. It stays as a backstop for the lifecycle move |
| Delete | `DELETE …/pages/:pageId` → `deletePage` | 403 `pageManaged`, a new refusal on top of `delete:pages` |
| Folder delete | `DELETE …/tree/folders/:id` | 403 for a branch page that `unpublishableIn` names. Message: `You are not allowed to delete this folder: it holds a managed page you cannot change.` |
| Folder rename, move, duplicate | `api/tree.ts` | Rename and move need `manage:pages` on every page, so only publishers pass. A duplicate writes new unmanaged pages and leaves the source alone |
| Restore from the recycle bin | `POST …/restore` | Unchanged. The page comes back unmanaged (D3) |
| Duplicate, template start | `POST …/pages` → `createPage` | Unchanged. A new page is never managed |
| Owners | `PUT …/ownership` | 403 `pageManaged`, after `assertEditable` |
| Lifecycle rules | `PUT` route in `api/pageLifecycle.ts` | 403 `pageManaged`, after `assertEditable` |
| Sign-off settings, edit lock, assigned watchers | `manage:pages` routes | Unchanged |
| Managed settings | `PUT …/managers` (D7) | 403 unless `mayChangeManagers` holds (D5) |
| Re-render from source | `POST …/render` | Unchanged. It changes no content and records no version |
| Collaboration room | `controllers/collab.ts` | Closed with 4403 `You are not allowed to edit this page`, the code a non-writer gets |
| MCP `update_page` | `mcp/tools/edit.ts` → `updatePage` | A `ToolError`: `This page is managed. Use suggest_edit to send your change to its managers.` The tool asks `mayPublish` before it writes |
| MCP `move_page`, `delete_page` | `callApi` to the routes | As the routes |
| MCP `suggest_edit` | `callApi` to `PUT …/suggestions/self` | Accepted on the managed path (D8), refused on a page closed to suggestions (D22) |
| Lifecycle rule actions | `pageLifecycle.ts` | Tag action: skipped with `Tags not applied: the page is managed and the rule author cannot publish to it.` Move action: needs `manage:pages` already |
| Relink after a move | `relinkMovedPage` | Skipped as `forbidden`, asked next to the `locked` skip |
| Check and Fix Content | `contentFixes.ts` | Runs with `manage:system`, so it passes |
| Feedback idea edits | `api/feedback.ts` | Never managed: the managers route refuses an idea (D7) |
| Storage import, git sync, restore from a folder | `adoptStoredPage` under `importingFrom`, git deletes | Passes, as for the edit lock. The page stays managed |
| Importers (Wiki.js 2, Confluence, XWiki, DokuWiki) | `adoptStoredPage` under `withOrigin('import')` | Meets the check and fails for that page, as for the edit lock |
| Personal access token | any route | Acts as its owner, so the owner's standing decides |
| System API key | any write route | 401, as today. It acts as no user |
| Comments, ratings, watching, page password unlock | their routes | Unchanged. Not a change to the page |

A redirection page can be managed. Nobody suggests on a redirection, so a non-publisher sees no Edit and no Suggest button there.

### D7. The managers route

`PUT /sites/:siteId/pages/:pageId/managers` in a new file `backend/api/pageManagers.ts`, registered in `backend/api/index.ts`.

- `config.scope: 'pages'`, as the ownership and sign-off routes. A `No route-level permissions:` comment.
- Body: `{ isManaged: boolean, users?: string[], groups?: string[] }`, ids `format: 'uuid'`, `maxItems: 50`.
- Response 200: `{ ok: boolean, isManaged: boolean, managers: PageManagers# }`. A new shared schema `PageManagers` goes in `backend/api/schemas/page.ts` next to `PageOwnership`, with `UserLookup#` and `GroupLookup#` items.
- Order of checks:
  1. `actorFrom(req)` or 401 with `userRequired(req, 'Changing the managers of a page')`.
  2. The page through `getPage` with `unpublishedFor(req)`, and `read:pages`, or 404.
  3. `pageManagers.mayChangeManagers(page, actor)` or 403 `You are not allowed to change the managers of this page.`
  4. `assertEditable(page)` or 423.
  5. `feedback.boardOfIdea(...)` or 400 `An idea on a feedback board cannot be managed.`
  6. The count or 400.
  7. The lookup rungs against `managersOf(page.id)` per kind, or 403 with the messages of the sign-off route reworded for managers.
  8. Then `setManagers`.
- After success: `audit(req, 'page', 'updatePageManagers', { pageId, siteId, locale, path, isManaged, users: n, groups: n })`.
- `invalidateAppShellCache()` is not needed: the app shell describes no managed state.

### D8. The managed suggestion path

`approvals.ts` gains `submitPathFor(req, siteId, page): Promise<'rule' | 'managed' | null>`, used by both `…/suggestions/self` routes and by `pageViewerState`:

1. `allowContributions` is off: null. On a managed page, this is D22.
2. `findSubmitRule` matches: `'rule'`, as today.
3. The page is managed, the request has an account (`requestUserId`), `mayOnPage(req, 'write:pages', page)` holds, and `pageManagers.mayPublish` is false: `'managed'`. No rule is needed.
4. Else null.

Answered on 2026-12-08: the managed path follows the contributions switch. The earlier default skipped the veto on the managed path. `findSubmitRule` keeps its own veto, so step 1 only moves it to the front.

`ApprovalPageRef` gains `isManaged`. The `PUT` keeps its other checks: the password lock, `assertEditable`, and the guest name and email (only reachable on the rule path). The property fields of D21 are accepted on a managed page only.

Answered on 2026-12-08: no separate Submit for review step (D11). A saved suggestion goes to the reviewers at once.

A publisher on a managed page with no rule gets `canSubmit: false`. A publisher who also matches a rule keeps the rule path, as today.

### D9. Reviewers

Answered on 2026-12-08: the managers of the page and the reviewers of a matching approval rule both accept or decline a suggestion on a managed page.

`reviewerScope(req, siteId)` becomes async and gains two members:

- `managedPageIds: Set<string>` from `pageManagers.managedPageIdsOf(siteId, userId)`, empty for a guest.
- `managesPage(page)`: `checkAccess(actor, 'manage:pages', page)`.

`reviewsUnder(rules, page, scope)` takes `id` and `isManaged` on the page. For a managed page, it answers true for an id in `managedPageIds`, or for a true `managesPage`. Otherwise, and on a page that is not managed, the existing rule logic applies unchanged. `getReviewableSubmissions` selects `pages.isManaged` and drops its early return on a site with no enabled rule. It keeps the per-row `visible` filter, so `read:pages` and the rule for pages that are not live still hold. Every caller of `reviewerScope` in `backend/api/approvals.ts` and `pageViewerState` awaits it.

Accepting runs its write inside `pageManagers.publishingSuggestion(work)`, an `AsyncLocalStorage` scope in the style of `storage.importingFrom`. Only `approveSubmission` opens it. So a reviewer who is not a manager accepts on a managed page. No caller can ask for the bypass through a parameter.

Change 12 reads the open suggestions of a page through `GET /sites/:siteId/pages/:pageId/submissions` and `viewer.pendingSubmissions`. Both already exist and now include managers.

### D10. Accepting: authorship and the record

`updatePage` gains `options.authorId`: the account that the version records as its author, in place of the actor. When given, it replaces `actor.id` in `values.authorId`, `pageHistory.record`, `toStoragePage`, the `page:edit` webhook, the `page:edit` notification `actorId`, and `pageSignOff.versionRecorded`. The actor stays for `renderPermissionsFor`, `templateFlagFor`, and `applyLocaleRelations`. So the render is sanitized against the reviewer, as today.

For a suggestion with an author account, `approveSubmission` passes `authorId`. A guest suggestion keeps the reviewer. It returns `{ versionId } | null` instead of a boolean. The approve route adds `versionId` to the `approvePageEdit` audit meta. The `submission:approve` webhook keeps `reviewerId`. The watchers hear a normal `page:edit`, named for the author. A reviewer who watches the page hears it too. Sign-off asks the approvers again through `versionRecorded`, as for any version.

The patch that `approveSubmission` hands to `updatePage` also carries the property changes of D21.

The history timeline shows the author only. Who accepted lives in the audit entry. See Open Questions.

### D11. No separate Submit for review step

Answered on 2026-12-08: no separate step. Today the editor holds the work until Submit, and Submit stores and sends it at once. Resubmitting replaces it and bumps the reviewers' entry. The change keeps that.

The rejected alternative needed a `status` column on the committed upstream table `pageEditSubmissions` and a migration. It also needed a Save draft button and a second state for the author. The browser buffer (`dev/specs/drafts.md` section 11) already keeps unsaved suggest-mode work per page.

### D12. Decline with a comment

Answered on 2026-12-08: a declined suggestion is deleted, and the author gets a notice with the comment.

The reject route takes `{ comment?: string }` with `maxLength: 1000`. `rejectSubmission(siteId, submissionId, { page, author, comment, actor })` deletes the row as today and then emits `submission:reject` (D13). The cascade removes its property row (D21). The audit meta stays without the comment, per `.claude/rules/audit-log.md`. The `submission:reject` webhook gains `comment` in its extra fields. `InboxReview.vue` replaces the yes or no dialog of a decline with a new dialog. It has a `w-input` textarea with the label `inbox.reviewDeclineComment` and the hint `inbox.reviewDeclineCommentHint`.

### D13. Notifications

- `NOTIFICATION_EVENT_KINDS` gains `submission:approve` and `submission:reject`. `NotificationEventData` gains `submissionAuthorId?: string | null`. The docs of `submissionId` and `excerpt` name the new events. The excerpt of a decline is the whole comment, at most 1000 characters.
- A new category in `backend/notifications/categories/suggestionReviewed.ts`, with these fields:
  - `key: 'suggestionReviewed'`, `section: 'reviews'`, `scope: 'site'`, `origins: ['user']`, `priority: 32`
  - `events: ['submission:approve', 'submission:reject']`
  - `defaults: { inApp: true, email: true }`
  - `recipients: submissionAuthorOf` and `access: ['read:pages']`
  - a `groupKey` of `suggestionReviewed:` and the submission id
  - the variant `accepted` or `declined`

  It joins `NOTIFICATION_CATEGORIES` after `signOffChangesRequested`.
- `submissionAuthorOf` in `recipients.ts` yields `[event.data.submissionAuthorId]`. For a guest suggestion it yields nothing. The fan-out drops the actor (the reviewer).
- `approveSubmission` and `rejectSubmission` emit from the model, after the work, as `.claude/rules/notifications.md` asks.
- `reviewersOf` adds the managers. After the rule groups are collected, it runs one keyset query over a union, in the style of change 08 D3:

```sql
SELECT id FROM (
  SELECT ug."userId" AS id FROM "userGroups" ug WHERE ug."groupId" = ANY($ruleGroups)
  UNION
  SELECT m."userId" AS id FROM "pageManagers" m
  JOIN "pages" p ON p.id = m."pageId"
  WHERE m."pageId" = $page AND p."isManaged" AND m."userId" IS NOT NULL
  UNION
  SELECT ug."userId" AS id FROM "pageManagers" m
  JOIN "pages" p ON p.id = m."pageId"
  JOIN "userGroups" ug ON ug."groupId" = m."groupId"
  WHERE m."pageId" = $page AND p."isManaged"
) audience
WHERE id > $cursor::uuid
ORDER BY id
LIMIT $limit
```

The `WHERE` on the cursor appears only with a cursor. The early return on an empty rule set goes, since a managed page has reviewers without a rule. Holders of `manage:pages` and `review:pages` are not notified, as `review:pages` holders are not today.

### D14. Withdraw

`DELETE /sites/:siteId/pages/:pageId/suggestions/self` in `backend/api/approvals.ts`, `config.scope: 'approvals'`. `actorFrom(req)` or 401. `loadSuggestablePage` or 404. `approvals.withdrawSubmission(pageId, authorId)` deletes the caller's row and returns whether one existed, else 404 `You have no open suggestion on this page.` 204 on success. The cascade removes the property row. `audit(req, 'page', 'withdrawPageEdit', { submissionId, pageId, siteId, locale, path })`. No webhook and no notification. Assumption: a webhook subscriber sees the suggestion end without an event, which matches a deleted page today.

The route ignores `submitPathFor`, so an author withdraws after the page closes to suggestions (D22). It works on a locked page, since it changes nothing the lock holds.

### D15. Attachments

In suggest mode, the editors stop refusing for a signed-in author (`userStore.authenticated`) whose `userStore.pagePermissions` include `write:assets`. Otherwise they keep the refusal and the reworded `editor.pendingAssetsNotInSuggestions`. `submitSuggestionCommit` in `PageHeader.vue` awaits `processPendingAssets()` before `pageSubmitSuggestion`, as a save does. The upload route checks `write:assets` at the real folder. A pasted-asset folder that points elsewhere answers 403 there, and the dialog reports it.

The files are ordinary assets from the upload on. They live where a save puts them (`pastedAssetFolder`). Anybody with `read:assets` there reads them. A declined or withdrawn suggestion leaves them. No new permission surface: the author can already upload to that folder. See Open Questions.

Assumption: `userStore.pagePermissions` at the page path stands for the upload folder in the default case, where pasted files go to the page's own folder.

### D16. The page payload

The single-page `GET` in `backend/api/pages.ts`:

- `isManaged` comes with the page fields. The `Page` interface in `backend/models/pages.ts` and the `Page` schema in `backend/api/schemas/page.ts` gain it.
- `managers`: `mayWrite || mayManage ? pageManagers.managersOf(page.id) : null`, added to the existing `Promise.all`, with `managers: { anyOf: [null, PageManagers#] }` in the schema. A manager without `write:pages` gets null, since D5 gives them no say.
- `viewer.isManager`, `viewer.canPublish`, and `viewer.canChangeManagers` join the `viewer` schema.
  - `isManager` is asked for a signed-in reader with `write:pages` and without `manage:pages`. That is one indexed lookup, on any page, so a listed manager of a page with the switch off sees the section.
  - `canPublish` is `mayWrite && await pageManagers.mayPublish(page, actor)`. A page that is not managed costs no query.
  - `canChangeManagers` is `mayManage || (mayWrite && isManager)`, the rule of D5.
- `viewer.canSuggestEdits` comes from `submitPathFor`, so it covers the managed path and the veto of D22.
- `viewer.hasOpenSuggestion` is asked for any signed-in reader of a managed page, regardless of the path. So an author still sees and withdraws a suggestion after the page closes (D22). On a page that is not managed, it stays as today.

### D17. The frontend

- `stores/page.js`: state `isManaged: false`, `managers: null`, `canPublish: false`, `isManager: false`, and `canChangeManagers: false`. The payload sets them where it sets `ownership` and the viewer fields, and they reset with them.
  - For a reader with `isManaged && !canPublish`, `pageEdit` calls `pageSuggest` instead. When `pageSuggest` throws `ERR_SUGGESTIONS_NOT_ALLOWED` there, the page notifies `common.page.managedClosed` and stays in read mode.
  - A new `pageSaveManagers({ isManaged, users, groups })` calls `API_CLIENT.put(\`sites/${siteStore.id}/pages/${this.id}/managers\`, { json })` and patches the answer. `pageSave` sends `editorStore.managers` with the owners and the sign-off, and puts it back as pending on failure.
  - A new `pageWithdrawSuggestion()` calls `API_CLIENT.delete` on `…/suggestions/self` and settles the editor.
  - The property part of suggest mode is D21.
- `stores/editor.js`: `managers: null` as a pending edit, counted in `hasPendingChanges` and not in `hasPendingPageChanges`, reset in `settleChanges`.
- `PageHeader.vue`:
  - The Edit branch adds `&& !(pageStore.isManaged && !pageStore.canPublish)`, so the existing Suggest branch takes over.
  - A label sits beside the sign-off badge: a `w-chip` with icon `la:user-shield` and text `common.page.managed`. Its `w-tooltip` reads `common.page.managedBy` with the names. For a null `managers` it reads `common.page.managedHint`.
  - A `w-banner` under the title row while `isSuggesting && pageStore.isManaged`, with `editor.managedBanner` and the classes `bg-orange-1 text-orange-9 dark:bg-orange-9/30 dark:text-orange-2` that `PagePropertiesDialog.vue` already uses.
  - A "Withdraw Suggestion" `w-btn` beside Submit while `pageStore.hasOpenSuggestion`, with a named handler and a `confirm` call.
  - The closed state of D22.
- `PagePropertiesDialog.vue`: a section `refCardManaged` after `refCardWatchers` (change 08), without `alt-card`, like the sign-off section.
  - A `w-toggle` holds the switch. Two `w-select` pickers take `multiple`, `use-input`, `use-chips`, and `remote-filter`. The existing `lookupUsers`, `lookupGroups`, `state.userOptions`, and `state.groupOptions` feed them.
  - The section is editable for `pageStore.canChangeManagers`. Otherwise it is read-only with `editor.props.managedReadOnly`.
  - A warning `w-banner` shows for the switch on with an empty list, so a manager who removes the last entry sees it before the save.
  - A `quickaccess` entry with icon `la:user-shield`. The section shows outside suggest mode, for a non-null `pageStore.managers`.
- `PageHistoryOverlay.vue` and `PageVersionHeader.vue`: Restore is hidden for a reader with `pageStore.isManaged && !pageStore.canPublish`.
- `InboxReview.vue`: the decline dialog of D12 and the property panel of D21.
- `EditorMarkdown.vue`, `EditorVisual.vue`, `EditorAsciidoc.vue`: the condition of D15.
- No new stylesheet rule and no new dark-mode rule, so no `.w-dark-surface` twin is needed. Every handler is a named function.

### D18. Permissions

| Act | Permission | Kind | Where checked |
| --- | --- | --- | --- |
| Set the switch and the list | `manage:pages` on the page, or manager plus `write:pages` on it | page rule | handler, `pageManagers.mayChangeManagers` |
| Add a user to the list | a `LIST_USERS_PERMISSIONS` rung or `manage:system` | global | handler, `actor.permissions` |
| Add a group to the list | a `LIST_GROUPS_PERMISSIONS` rung or `manage:system` | global | handler, `actor.permissions` |
| Save directly on a managed page | `write:pages`, plus manager or `manage:pages` | page rule | route `mayOnPage`, then `pageManagers.assertMayPublish` in the model |
| Propose on a managed page | `write:pages`, an account, and contributions on | page rule | handler, `submitPathFor` |
| Propose a tag change | `write:tags` on both sides, `write:pages` on the retagged page | page rule | suggestion `PUT`, `retagRefusal` for the author |
| Accept a tag change | the same, for the reviewer | page rule | approve route, `retagRefusal` for the reviewer |
| Review a managed page's suggestions | manager or `manage:pages`, plus `read:pages` | page rule | `reviewsUnder`, `visible` |
| Delete a managed page | `delete:pages`, plus manager or `manage:pages` | page rule | handler, then the model |
| Attach a file to a suggestion | `write:assets` at the folder | page rule | the upload route |
| See the manager names | `write:pages` or `manage:pages` | page rule | page `GET` handler |
| Receive a notification | `read:pages` | page rule | fan-out, category `access` |

No route declares `config.permissions` for these. No new global permission and no new page permission. `write:tags` is already in `PAGE_PERMISSIONS`.

### D19. Audit and documentation

`AUDIT_ACTIONS` in `backend/models/auditLog.ts` gains `updatePageManagers` after `updatePageSignOff` and `withdrawPageEdit` after `submitPageEdit`. Each gets its `admin.audit.actions.*` string.

A new fork rule file `.claude/rules/managed-pages.md` holds the durable facts:

- the shape, including the fork-owned table `pageEditSubmissionProps` and why it is not columns on `pageEditSubmissions`
- the publisher rule, and the rule of D5 for the managed settings
- the write path table of D6 and the import exception
- the contributions veto of D22 and the fate of open suggestions
- the authorship rule, the reviewer rule, and the property rule of D21

Its `paths:` names `backend/models/pageManagers.ts`, `backend/api/pageManagers.ts`, `backend/models/approvals.ts`, `backend/api/approvals.ts`, `backend/api/schemas/approval.ts`, `frontend/src/pages/InboxReview.vue`, and `backend/notifications/categories/suggestionReviewed.ts`. The GreenSight section of `CLAUDE.md` names it with the other fork rule files. `.claude/rules/notifications.md` gets a bullet for `suggestionReviewed` and for the managers in `reviewersOf`. `.claude/rules/storage.md` gets one line: the import passes the managed check as it passes the lock. `.claude/rules/mcp.md` gets one line on `update_page`. `dev/specs/drafts.md` section 8.3 gets the note of D20.

### D20. Coexistence with the upstream drafts plan

No name collides: `pageManagers`, `isManaged`, `pageEditSubmissionProps`, and `publishingSuggestion` against `pageDrafts`, `features.drafts`, and `drafts.mayPublish`. When the drafts plan lands, `pageManagers.mayPublish` becomes one input of `drafts.mayPublish`. A non-publisher then edits the shared draft of a managed page but cannot publish it, which is close to the old fork. Accepting a suggestion into a draft (section 8.3) keeps working, since the acceptance scope of D9 covers the write. Nothing in this change refuses a write because a draft exists.

### D21. Property changes in a suggestion

Answered on 2026-12-08: a suggestion on a managed page carries the text, the title, the description, and the tags.

**Scope.** The extension applies to a suggestion on a managed page, on either path of D8. The page state at submit time decides. Suggestions on other pages carry the text only, as today. That is the smaller risk: the upstream rule path and its screens stay as they are. It changes nothing that users of pages that are not managed see.

**Stored shape.** A fork-owned side table `pageEditSubmissionProps`:

- `submissionId` uuid primary key, references `pageEditSubmissions.id`, on delete cascade
- `title` varchar(255), nullable
- `description` varchar(255), nullable
- `tags` text array, nullable

A null field means no change to that property. At submit time, a row exists only for a suggestion with at least one field that differs from the page. The lengths match the `pages` columns. The migration is `managed-pages` (D2).

Alternative rejected: three columns on `pageEditSubmissions`. Upstream owns that table. A later upstream migration on it, or the drafts plan reshaping suggestions, then conflicts with the fork in `schema.ts` and in the migration journal. The side table adds one foreign key into the upstream table and changes nothing in it. The merge risk is a rename of `pageEditSubmissions` upstream, which breaks one reference. The cascade removes the row on accept, decline, withdraw, and page delete. An author replaces a suggestion with an upsert that keeps its id, so the row stays keyed correctly.

**Model.** `approvals.ts` gains `SuggestedProps { title: string | null; description: string | null; tags: string[] | null }`.

- `saveSubmission` takes `props?: SuggestedProps`. Inside the same transaction, it upserts the row for a non-null field. With every field null, it deletes the row.
- `getOwnSubmission` and `getSubmissionForReview` read the row with a left join.
- `approveSubmission` adds each non-null field to the patch it hands to `updatePage`. One version records all four changes. `updatePage` trims the title and refuses an empty one with `pageTitleMissing`, and runs `assertValidTags`.

**API.**

- `PUT …/suggestions/self` gains optional `title` (string, `minLength: 1`, `maxLength: 255`), `description` (string, `maxLength: 255`), and `tags` (array of strings, `maxLength: 255` each). The handler compares each with the page and keeps only real changes.
  - On a page that is not managed, any of the three answers 400 `CustomError('suggestionPropsNotManaged', 'Only a suggestion on a managed page carries a title, a description, or tags.')`.
  - A changed tag set runs `assertValidTags`, then `retagRefusal(req, page, tags)` for the author. A refusal answers 403 with its message and stores nothing. `backend/api/approvals.ts` imports `retagRefusal` from `backend/api/pages.ts`, as `api/pageLifecycle.ts` and `mcp/tools/edit.ts` already do.
- `GET …/suggestions/self` with `withContent` gains `proposed: { title, description, tags } | null` for the author's open suggestion.
- `PageEditSubmissionDetail` in `backend/api/schemas/approval.ts` gains `proposed`, of the same shape, and `current: { title, description, tags }` from the page.
- The approve route asks `retagRefusal(req, page, proposed.tags)` for the reviewer before the write. A refusal answers 403 and the suggestion stays. The body of the approve route takes no property override. A reviewer who disagrees with a property declines with a comment.
- The webhooks `submission:new`, `submission:edit`, and `submission:approve` keep their payload. Assumption: a subscriber that needs the properties reads the page after `page:edit`.

**Suggestion editor.** In `PageHeader.vue`, a computed `isEditingText` is `isEditing || (isSuggesting && pageStore.isManaged)`. It drives the editable title and description. The icon stays read-only in suggest mode.

- In suggest mode on a managed page, `PagePropertiesDialog.vue` keeps the tag field, editable for `mayWriteTags` as today. A `w-banner` with `editor.props.suggestCarries` sits at the top of the panel. The other fields stay visible and are not sent, as today.
- `pageSuggest` stores the live title, description, and tags as `suggestBase`. For a non-null `proposed`, it then patches the store from it.
- `pageSubmitSuggestion` sends `title`, `description`, and `tags` on a managed page.
- After submit and after discard, the store takes `suggestBase` back, so the page view shows the live values.

**Review screen.** For a non-null `proposed`, `InboxReview.vue` shows a `w-card` above the diff, headed `inbox.reviewProps`.

- A changed title and a changed description each show one row: the label (`inbox.reviewPropTitle`, `inbox.reviewPropDescription`), then the current text and the proposed text, labeled `inbox.reviewPropCurrent` and `inbox.reviewPropProposed`.
- Tags show as chips under `inbox.reviewPropTags`: added tags under `inbox.reviewTagsAdded`, removed tags under `inbox.reviewTagsRemoved`.
- The card uses existing `w-card`, `w-chip`, and Tailwind utility classes only.

### D22. A managed page closed to suggestions

Answered on 2026-12-08: the managed flow follows the contributions switch. The switch is the page field `allowContributions` (Context). With it off on a managed page, a non-publisher neither publishes nor suggests. The page is read-only for that person.

- **Refusal.** `PUT …/suggestions/self` answers 403 with `CustomError('pageManagedClosed', 'This page is managed and takes no suggestions. Only its managers change it.', 403)`. For a managed page with `allowContributions` off, the handler uses this message. Other refusals keep `This page does not accept edit suggestions from you.` `GET …/suggestions/self` answers `canSubmit: false`. A direct save keeps 403 `pageManaged`.
- **Page view.** In `PageHeader.vue`, the closed state applies to a reader with `write:pages` in `pageStore.pagePermissions` on a managed page. It also needs a false `canPublish` and a false `canSuggestEdits`. That reader sees no Edit and no Suggest button. In its place sits a `w-chip` with icon `la:lock` and text `common.page.managedClosedLabel`. Its `w-tooltip` reads `common.page.managedClosed`. A reader with `read:pages` only sees the plain managed label, as before.
- **Publishers keep working.** `mayPublish` ignores the switch, so a manager or a holder of `manage:pages` saves directly. The managers route ignores the switch too. A publisher turns the switch back on through a page save, which a non-publisher cannot send.
- **Open suggestions stay.** `getReviewableSubmissions` ignores the switch, so reviewers still accept or decline them. The author cannot replace one, since the `PUT` refuses. The author still withdraws one: the header shows "Withdraw Suggestion" beside the closed chip while `pageStore.hasOpenSuggestion` (D16). A rule-path suggestion on a page that is not managed behaves as today.

### Files by workspace

- backend:
  - `db/schema.ts`, and the new migration under `db/migrations/`
  - `models/pageManagers.ts` (new), `models/index.ts`, `models/pages.ts`, `models/pageHistory.ts`
  - `models/approvals.ts`, `models/pageLifecycle.ts`, `models/auditLog.ts`
  - `api/pageManagers.ts` (new), `api/index.ts`, `api/pages.ts`, `api/approvals.ts`
  - `api/pageOwners.ts`, `api/pageLifecycle.ts`, `api/tree.ts`
  - `api/schemas/page.ts`, `api/schemas/approval.ts`
  - `controllers/collab.ts`, `mcp/tools/edit.ts`
  - `notifications/types.ts`, `notifications/recipients.ts`, `notifications/index.ts`
  - `notifications/categories/suggestionReviewed.ts` (new)
  - `locales/en.json`
  - `models/tree.ts` needs no edit, since the folder delete check lives in `api/tree.ts`.
- frontend:
  - `src/stores/page.js`, `src/stores/editor.js`
  - `src/components/PageHeader.vue`, `src/components/PagePropertiesDialog.vue`
  - `src/components/PageHistoryOverlay.vue`, `src/components/PageVersionHeader.vue`
  - `src/components/EditorMarkdown.vue`, `src/components/EditorVisual.vue`, `src/components/EditorAsciidoc.vue`
  - `src/pages/InboxReview.vue`
- docs: `.claude/rules/managed-pages.md` (new), `CLAUDE.md` (GreenSight section only), `.claude/rules/notifications.md`, `.claude/rules/storage.md`, `.claude/rules/mcp.md`, `dev/specs/drafts.md`.

### Locale keys

In `backend/locales/en.json`, each next to its neighbors:

| Key | English string |
| --- | --- |
| `common.page.managed` | `Managed page` |
| `common.page.managedBy` | `Managed by {names}` |
| `common.page.managedHint` | `Only its managers publish changes to this page directly.` |
| `common.page.managedClosedLabel` | `Closed to suggestions` |
| `common.page.managedClosed` | `This page is managed and takes no suggestions. Only its managers change it.` |
| `common.actions.withdrawSuggestion` | `Withdraw Suggestion` |
| `common.page.suggestWithdrawConfirm` | `Withdraw your suggested edits? Reviewers no longer see them, and they cannot be recovered.` |
| `common.page.suggestWithdrawn` | `Your suggested edits were withdrawn.` |
| `common.page.suggestWithdrawFailed` | `Failed to withdraw your suggested edits.` |
| `editor.managedBanner` | `This page is managed. Your changes go to its managers as a suggestion, and the page stays as it is until one of them accepts it.` |
| `editor.props.managed` | `Managed` |
| `editor.props.managedHint` | `On a managed page, only its managers and people who can manage the page publish changes directly. Everybody else who can edit it sends a suggestion for review.` |
| `editor.props.managedToggle` | `Managed page` |
| `editor.props.managedUsers` | `Managing users` |
| `editor.props.managedGroups` | `Managing groups` |
| `editor.props.managedNoListUsers` | `You are not allowed to look up users, so you can remove a manager but not add one.` |
| `editor.props.managedNoListGroups` | `You are not allowed to look up groups, so you can remove a managing group but not add one.` |
| `editor.props.managedRemove` | `Remove {name}` |
| `editor.props.managedReadOnly` | `Only a manager of this page who can edit it, or somebody who can manage it, changes whether it is managed and who manages it.` |
| `editor.props.managedEmpty` | `This page has no managers. Only people who can manage it publish changes directly.` |
| `editor.props.suggestCarries` | `Your suggestion carries the text, the title, the description and the tags. Other properties stay as they are.` |
| `editor.pendingAssetsNotInSuggestions` (reworded) | `You are not allowed to attach images or files to this suggested edit.` |
| `inbox.reviewDeclineComment` | `Comment for the author` |
| `inbox.reviewDeclineCommentHint` | `Optional. The author receives it with the notice that the suggestion was declined.` |
| `inbox.reviewProps` | `Proposed property changes` |
| `inbox.reviewPropTitle` | `Title` |
| `inbox.reviewPropDescription` | `Description` |
| `inbox.reviewPropTags` | `Tags` |
| `inbox.reviewPropCurrent` | `Now` |
| `inbox.reviewPropProposed` | `Proposed` |
| `inbox.reviewTagsAdded` | `Added` |
| `inbox.reviewTagsRemoved` | `Removed` |
| `notifications.categories.suggestionReviewed.title` | `Suggestion reviewed` |
| `notifications.categories.suggestionReviewed.description` | `A reviewer accepts or declines an edit you suggested.` |
| `notifications.messages.suggestionReviewed.accepted` | `{actor} accepted your suggested edit to {page}` |
| `notifications.messages.suggestionReviewed.declined` | `{actor} declined your suggested edit to {page}` |
| `mail.notification.actions.suggestionReviewed` | `View the page` |
| `admin.audit.actions.updatePageManagers` | `Changed the managers of a page` |
| `admin.audit.actions.withdrawPageEdit` | `Withdrew an edit suggestion` |

The route messages are server strings, not locale keys, as for the sign-off route.

## Risks / Trade-offs

- [A write path outside the table of D6] → The check lives in the four write methods of the page model. So a new caller meets it without knowing. Task 4.9 greps every caller again.
- [A rule reviewer who is not a manager accepts on a managed page] → The user chose this on 2026-12-08.
- [A manager hands the page to anybody] → The user chose the old fork rule on 2026-12-08. The lookup rungs still gate adding, and the audit entry records each change.
- [A manager removes the last manager] → The page stays managed, and holders of `manage:pages` still publish. The panel warns before the save.
- [The manager check costs a query per save of a managed page] → One indexed lookup, and none for a page that is not managed. The payload asks `isManager` once for an editor without `manage:pages`.
- [`reviewerScope` becomes async] → Every caller is in `backend/api/approvals.ts` and `approvals.ts`. The type check finds a missed `await`.
- [A foreign key into an upstream table] → A rename of `pageEditSubmissions` upstream breaks one reference in `schema.ts`. The type check and the generated SQL show it at merge time.
- [A reviewer without `write:tags` cannot accept a tag change] → The approve route answers 403 and the suggestion stays. Another reviewer with `write:tags` accepts, or the reviewer declines with a comment.
- [Attached files outlive a declined suggestion] → They are ordinary assets that the author already had the right to upload. Open Questions offers tracking.
- [The author override changes upstream behavior for rule suggestions] → A guest suggestion keeps the reviewer. Open Questions offers managed pages only.
- [Session groups lag behind membership] → The manager check reads `userGroups` live, so a removed member loses the right at once.

## Migration Plan

1. The schema edit and `npm run db-generate -- --name=managed-pages` create the migration. It runs on the next boot.
2. After the cutover, an administrator marks pages managed by hand, or change 17 imports the old rows.
3. Rollback is `git revert`. The column and the two tables stay and nothing reads them.

## Verification

The check set plus a throwaway instance, under working rule C. The change adds UI and flows with real state. The run uses the steps of `.claude/skills/throwaway-instance/` in the dev container with Node.js 26, scripts the API, and screenshots five views. It exercises:

1. As the admin: create a page and a group `Editors`. Give the group a page rule with `read:pages`, `write:pages`, `write:tags`, and `write:assets` on the site. Add the users `editor` and `manager` to it. Set the page managed by `manager` through `PUT …/managers`. Expect 200.
2. As `editor`: `PATCH` the page. Expect 403 with `pageManaged`. `GET …/suggestions/self`. Expect `canSubmit: true` with no approval rule on the site. `PUT …/suggestions/self` with new content, a new title, a new description, and one added tag. Expect 200.
3. As `manager`: `GET /sites/:siteId/approvals/submissions`. Expect the suggestion. `GET` its detail. Expect `proposed` with the three changes. Decline with a comment. Expect 200 and one `suggestionReviewed` entry for `editor` in `GET /notifications`, variant `declined`.
4. As `editor`: submit again, then withdraw. Expect 204. Submit again with the same four changes.
5. As `manager`: accept. Expect 200. `GET` the page. Expect the new text, title, description, and tags. `GET …/history`. Expect one new version authored by `editor`. `GET /audit` as the admin. Expect `approvePageEdit` by `manager` with the `versionId`.
6. As `editor`: `DELETE` the page. Expect 403 with `pageManaged`. `PUT …/managers`. Expect 403.
7. As `manager`: `PUT …/managers` that adds `editor` and removes `manager`. Expect 200. Then `PUT …/managers` again as `manager`. Expect 403.
8. As the admin: turn `allowContributions` off on the page and remove `editor` from the managers. As `editor`: `PUT …/suggestions/self`. Expect 403 with `pageManagedClosed`.
9. Take five screenshots: the header label with its tooltip for `editor`, and the editor in suggest mode with the banner and an edited title. Add the Managed section for the admin, the review screen with the property card, and the closed chip. Look at each in the light and the dark theme.
10. Paste an image as `editor` in suggest mode on a page open to suggestions and submit. Expect an upload request and a stored suggestion that links to the file.

Then tear down: kill the instance by its PID, `DROP DATABASE wikitest`, and delete `config.test.yml` and `data-test/`.

## Open Questions

- Answered on 2026-12-08: who sets the switch and the list. A holder of `manage:pages` on the page, and each manager of the page, as in the old fork (D5).
- Answered on 2026-12-08: a separate Submit for review step. None. A saved suggestion goes to the managers at once (D11).
- Answered on 2026-12-08: what a suggestion carries. On a managed page, the text, the title, the description, and the tags (D21).
- Answered on 2026-12-08: a declined suggestion. Decline deletes it, and the author gets a notice with the comment (D12).
- Answered on 2026-12-08: who accepts on a managed page. Its managers and the reviewers of a matching approval rule (D9).
- Answered on 2026-12-08: the contributions switch. The managed flow follows it, so a page with it off is read-only for a non-publisher (D22).
- Answered on 2026-12-08: a manager without `write:pages` and the managed settings. Refused (D5). The old fork let any manager change them.
- Answered on 2026-12-08: the page property `allowContributions` on a managed page. The managed flow follows it (D22). The property belongs to one page, and no switch for a whole site exists.
- Files of a declined or withdrawn suggestion: default applied, they stay as ordinary assets (D15). The alternative records asset ids beside the suggestion.
- Who accepted, in the history timeline: default applied, the audit entry only (D10). The alternative adds a column to `pageHistory`.
- The author override for every accepted suggestion: default applied, yes for an account author (D10). The alternative limits it to managed pages.
- Importers on a managed page: default applied, they meet the check (D6). The alternative adds an import scope to the exception.
- A webhook for a withdraw: default applied, none (D14). The alternative adds `submission:withdraw` to `HOOK_EVENTS` and the webhook screen.
- Placement of the section without `alt-card`: default applied, as the sign-off and watchers sections. The alternative rebalances untouched markup.
