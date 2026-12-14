---
paths:
  - "backend/models/pageManagers.ts"
  - "backend/api/pageManagers.ts"
  - "backend/models/approvals.ts"
  - "backend/api/approvals.ts"
  - "backend/api/schemas/approval.ts"
  - "frontend/src/pages/InboxReview.vue"
  - "frontend/src/components/OpenSuggestionsDialog.vue"
  - "backend/notifications/categories/suggestionReviewed.ts"
---

# Managed pages

A page can be managed: only a publisher saves it directly, and everybody else who can edit it sends
an edit suggestion, which a reviewer accepts or declines in the review queue (`InboxReview.vue`).
Set in the **Managed** section of the properties panel. `models/pageManagers.ts`,
`api/pageManagers.ts`. Built on the upstream edit suggestions (`models/approvals.ts`), not on a draft
store of its own.

- **The stored shape.** `pages.isManaged` (default false) and `pageManagers` (users and groups, mixed
  on one page, at most 50, the shape of `pageSignOffApprovers`). Added by the migration
  `managed-pages`. The switch is apart from the list, so turning it off keeps the list for later.
  Group membership is read at each check from `userGroups`, never from the session.
- **Not page content.** `isManaged` is in `EXCLUDED_FROM_META` and `NOT_REPORTED_AS_CHANGED`
  (`models/pageHistory.ts`). A restore never changes it. A duplicate, a template start and a page back
  from the recycle bin start unmanaged with no managers. Storage export leaves it out.
- **`pageEditSubmissionProps` is a fork-owned side table**, keyed on the suggestion id with
  `on delete cascade`: a nullable title, description and tag set that a suggestion on a managed page
  proposes. It is not three columns on `pageEditSubmissions` because upstream owns that table, and a
  later upstream migration of it would then meet the fork's columns. Accept, decline, withdraw and a
  page delete remove the row through the cascade. A resubmission keeps its id, so the row stays keyed.

## Who publishes

A **publisher** holds `write:pages` on the page and is one of its managers or holds `manage:pages`
on it (`manage:system` answers that itself). `pageManagers.mayPublish` is the one definition, and a
page that is not managed answers yes with no query. `write:pages` stays the caller's question.

- **`assertMayPublish` runs in the page model** right after `assertEditable`, in `updatePage`,
  `convertPage`, `movePage` and `deletePage`, so every caller meets it and the edit lock answers
  first (423 before 403 `pageManaged`). A new page write path meets it without knowing.
- **Two async scopes let a write through**: `storage.isImporting()`, as for the edit lock, and
  `pageManagers.publishingSuggestion`, which only `approvals.approveSubmission` opens. No parameter
  can ask for either. The other importers (Wiki.js 2, Confluence, XWiki, DokuWiki) run outside both
  and meet the check, so a re-import onto a managed page fails for that page.
- **Routes refuse early where that reads better**: `PATCH`, `PUT …/editor` and `DELETE` of a page,
  the ownership and lifecycle rules routes, the folder delete (`unpublishableIn`), the collaboration
  room (4403), the MCP `update_page` (a `ToolError` pointing at `suggest_edit`), a lifecycle tag
  action (skipped) and the relink after a move (skipped as `forbidden`).

## Who sets the switch and the list

`pageManagers.mayChangeManagers`: `manage:pages` on the page, or one of its managers who holds
`write:pages` on it, regardless of the switch. Only `PUT …/managers` writes `isManaged`. A manager
may remove themselves and loses the right at once. The last manager leaving keeps the page managed,
and then only holders of `manage:pages` publish. Adding a user needs a `LIST_USERS_PERMISSIONS` rung,
adding a group a `LIST_GROUPS_PERMISSIONS` rung, removing neither. 423 while the page is locked, 400
for an idea on a feedback board.

- **The Managed section stages its edit** through `StagedPeopleList.vue`, as the sign-off approvers
  do (see [Page sign-off](page-sign-off.md)). The switch is staged with the list and enables Apply
  changes. Apply calls `pageApplyStaged('managers')`, which sends `PUT …/managers` alone.
  `pageSaveManagers` clears its own pending field and never calls `settleChanges`. The empty-list
  warning reads the staged list.

## Suggestions on a managed page

- **`approvals.submitPathFor`** decides: `allowContributions` off is no path at all (the veto comes
  first, on a managed page as on any other), then an approval rule (`rule`), then the managed path
  (`managed`): a signed-in account with `write:pages` that is not a publisher, with no rule needed.
  A guest and a reader without `write:pages` suggest only through a rule.
- **The contributions veto.** A managed page with `allowContributions` off takes no suggestion from
  anybody: the `PUT` answers 403 `pageManagedClosed`, and the page is read-only for a non-publisher.
  Open suggestions stay in the queue, reviewers still decide them, and their authors still withdraw
  them (`DELETE …/suggestions/self` ignores the path), but cannot replace them.
- **The property rule.** A suggestion on a managed page may carry a title, a description and tags,
  on either path; any other page answers 400 `suggestionPropsNotManaged`. Only values that differ
  from the page are stored, and a tag named twice counts once. A tag change is held to `retagRefusal` for the author at submit and for
  the reviewer at accept. The reviewer cannot override a property; they decline with a comment.
- **Reviewers.** The managers of the page and holders of `manage:pages` on it review it with no rule
  (`reviewsUnder`, `managedPageIds` read once per queue), beside the reviewers a covering rule makes.
  `reviewersOf` notifies the managers too.
- **Authorship.** An accepted suggestion from an account records that account as the version's author
  (`updatePage`'s `authorId`); the reviewer stays the actor for the render, the audit entry (which
  names the `versionId`) and the webhook. A guest suggestion records the reviewer.
- **Decline and withdraw.** Decline deletes the suggestion and tells its author through
  `suggestionReviewed`, with the comment (at most 1000 characters) as the excerpt. The comment goes to
  the webhook too, never into the audit log. Withdraw sends no webhook and no notification.
- **The open suggestions warning.** `pageOpenSuggestionsGate` in `frontend/src/stores/page.js`
  runs in `pageEdit` and in `pageSuggest`, before the editor opens, so every way into the editor
  meets it. It shows `OpenSuggestionsDialog.vue` on a managed page only. Its list is the page
  payload and nothing more: `pendingSubmissions`, which a reviewer alone receives, and
  `hasOpenSuggestion`. It makes no request and adds no test of its own.
- **Attachments.** In suggest mode a signed-in author holding `write:assets` at the page attaches
  files, which go up with the submit as ordinary assets and stay when the suggestion is declined.
