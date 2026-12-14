## Why

In the Wiki.js 2 fork, a page can be managed. Only its managers and administrators publish a change to it directly. Everybody else proposes a change, and a manager reads it side by side, then publishes or rejects it. Management decided on 2026-12-08 that the new wiki needs every feature of the old wiki, so managed pages are in scope.

The user chose on 2026-12-08 to build managed pages on top of the edit suggestion feature that Wiki.js 3 already has. An edit suggestion is a row in `pageEditSubmissions` that a reviewer accepts or declines in the review queue (`frontend/src/pages/InboxReview.vue`). This change adds no second draft store, no second review screen, and no second set of review mails. The user accepted two losses against the old fork: one open suggestion per person per page, and no editing of another author's suggestion.

This change is not conditional. The management decision is the go, so the change has no `user-run:` gate task.

## What Changes

- A page gets a managed switch and a list of managers. A manager is a single user or a whole group. Group membership is read at each check, never copied.
- A holder of `manage:pages` on the page sets the switch and the list. So does each manager of the page who holds `write:pages` on it, as in the old fork. A manager adds and removes managers, themselves included. A new route and a new Managed section of the page properties panel do this.
- On a managed page, only a publisher saves directly. A publisher is a person who holds `write:pages` on the page and who is a manager of it or holds `manage:pages` on it. `manage:system` counts, as it does everywhere.
- Every write path that changes a managed page meets one check in the page model, as every write path meets the edit lock today. These paths all meet it: a direct save, a conversion, a move, a delete, and a version restore. An MCP edit, a lifecycle rule, a relink after a move, and a collaboration room meet it too. A storage import is the one exception, as for the edit lock.
- A person who can edit the page but is not a publisher opens the editor in suggest mode. A banner says that the page is managed. Submitting stores an edit suggestion and sends it to the reviewers at once. No approval rule is needed for this path.
- A suggestion on a managed page carries the page text, the title, the description, and the tags. The author edits the title and the description in the page header, and the tags in the properties panel. A tag change needs `write:tags`, as a direct save does. The properties live in a new fork-owned table beside the upstream suggestion table.
- The managed flow follows the page switch "Allow Contributions" (`allowContributions`). With it off, a managed page takes no suggestion, and a non-publisher reads it only. The page header explains why in place of the Edit button.
- The managers of a page review its suggestions, beside whoever the approval rules and `review:pages` already make a reviewer. A person with `manage:pages` on a managed page reviews its suggestions too. Each of them accepts or declines.
- The review screen shows the proposed title, description, and tag changes above the text diff. Accepting writes all four in one version.
- The managers receive the existing "Suggestions to review" notification.
- A reviewer can decline with an optional comment. Decline deletes the suggestion, as today. A new notification category tells the author that their suggestion was accepted or declined, with the comment.
- An author can withdraw their own open suggestion, also after the page closes to suggestions.
- An accepted suggestion from an account records that account as the author of the new version. The reviewer stays the actor in the audit entry and the webhook. The audit entry for the acceptance now names the version it produced.
- An author who can upload files to the page folder can attach new images and files to a suggestion. Today the editors refuse every attachment in suggest mode.
- The reader sees a "Managed page" label in the page header. A person who can edit the page also sees the names of the managers.
- New audit actions record a change of the managed settings and a withdrawn suggestion.

## Capabilities

### New Capabilities

- `page-managers`: the managed switch and the manager list, and who sets them. It also covers the route, the page payload, the properties panel section, the header label, and the audit entry.
- `managed-page-publishing`: who publishes directly on a managed page, and what every write path does for a person who is not a publisher.
- `managed-page-suggestions`: how a save by a person who is not a publisher becomes an edit suggestion, what it carries, and who reviews it. It also covers accepting, declining, the withdraw, attachments, the notifications, and a managed page closed to suggestions.

### Modified Capabilities

None. No capability under `openspec/specs/` covers edit suggestions, approval rules, or page writes. The `page-sign-off` capability keeps its requirements: a version from an accepted suggestion is a new version like any other, and its author is the account the version records.

## Non-goals

- No warning dialog about open suggestions before a manager edits the live page. Change 12 owns it. This change gives change 12 what it needs: the managers become reviewers, so the existing `GET /sites/:siteId/pages/:pageId/submissions` route and `viewer.pendingSubmissions` on the page payload already list the open suggestions of a page for them.
- No staged list editing with Apply changes and Discard. Change 13 owns it. The new section saves with the page save, as Ownership and Sign-off do.
- No import of the old fork's `pageManagers` and `pageDrafts` rows. Change 17 owns it.
- No upstream drafts feature (`dev/specs/drafts.md`). This change uses neither the name `pageDrafts` nor the switch `features.drafts`, and adds no refusal that the drafts plan describes.
- No shared drafts, no editing of another author's suggestion, and no list of several open suggestions per person per page. The user accepted these losses.
- No separate Submit for review step. The user decided on 2026-12-08 that a saved suggestion goes to the managers at once.
- No declined suggestion kept for the author to rework. The user decided on 2026-12-08 that decline deletes it.
- No property change in a suggestion on a page that is not managed. Those suggestions carry the text only, as today.
- No property other than the title, the description, and the tags in a suggestion. No icon, publish state, schedule, script, or style.
- No property override by the reviewer. The reviewer edits the text before accepting, as today, and declines with a comment to reject a property.
- No change to `pageEditSubmissions`, `approvalRules`, or `pageHistory`.
- No site-wide suggestion switch. The managed flow follows the existing page switch.
- No new global permission, no new page permission, and no change to the approval rules screen.
- No staging area for the files of a suggestion. An attached file is an ordinary asset from the moment it is uploaded. See Open Questions.

## Impact

- Workspaces: backend and frontend. Not blocks.
- Rule files and designs: no rule file covers edit suggestions or approval rules today, and no design under `dev/specs/` covers them. The change adds a fork rule file `.claude/rules/managed-pages.md` (working rule D) and names it in the GreenSight section of `CLAUDE.md`. `.claude/rules/notifications.md` covers the new category and the wider review audience. `.claude/rules/audit-log.md` covers the new audit actions. `.claude/rules/mcp.md` covers the MCP edit tools. `.claude/rules/storage.md` covers the storage import exception. `.claude/rules/page-sign-off.md` covers the sign-off hook after a version. `dev/specs/drafts.md` section 8.3 gets a note on how suggestions on managed pages meet a future draft.
- Stored shape: the change adds three new shapes on top of committed tables, all in the one migration `managed-pages`.
  - the column `pages.isManaged` (boolean, not null, default false)
  - the table `pageManagers`
  - the fork-owned table `pageEditSubmissionProps`, keyed on the suggestion id, with a nullable title, description, and tag set
- After the upgrade, an installation on the earlier commit reads every page as not managed, with no manager rows. Every existing suggestion reads as a text-only suggestion. The committed tables `pageEditSubmissions`, `approvalRules`, and `pageHistory` keep their shape.
- Permissions, all from the code. Each page rule permission below is in `PAGE_PERMISSIONS` of `backend/models/groups.ts`.
  - `manage:pages` on the page, a page rule permission, to set the switch and the list, and to publish directly on a managed page.
  - `write:pages` on the page, a page rule permission. A person needs it to save directly, together with being a manager or `manage:pages`. A manager needs it to set the switch and the list. It also lets a person propose on a managed page and see the manager names.
  - `write:tags` on the page as it stands and as the tags leave it, a page rule permission. The author needs it to propose a tag change, and the reviewer needs it to accept one. It is in the code but missing from the list in CLAUDE.md section Permissions.
  - `read:pages` on the page, a page rule permission, to reach the routes and to receive the notifications.
  - `delete:pages` on the page, a page rule permission, unchanged, plus being a publisher on a managed page.
  - `write:assets` on the upload folder, a page rule permission, to attach a file to a suggestion. The existing upload route checks it.
  - `review:pages` on the page, a page rule permission, unchanged. It makes a reviewer only where an enabled approval rule covers the page, as today.
  - `manage:system`, a global permission, which passes every check as today.
  - To add a user to the manager list, a `list:users` rung (`list:users`, `read:users`, `write:users`, `manage:users`) or `manage:system`. To add a group, a `list:groups` rung (`list:groups`, `read:groups`, `write:groups`, `manage:groups`) or `manage:system`. These are global permissions. Removing a manager needs none of them.
- API:
  - A new route `PUT /sites/:siteId/pages/:pageId/managers` and a new route `DELETE /sites/:siteId/pages/:pageId/suggestions/self`, both with `config.scope` set.
  - `PUT …/suggestions/self` takes optional `title`, `description`, and `tags`, on a managed page only. On a managed page with contributions off, it answers 403 with the code `pageManagedClosed`.
  - `GET …/suggestions/self` with `withContent` returns `proposed`. The review detail schema `PageEditSubmissionDetail` gains `proposed` and `current`.
  - The decline route takes an optional `comment`.
  - The page payload gains `isManaged`, `managers`, `viewer.isManager`, `viewer.canPublish`, and `viewer.canChangeManagers`.
  - On a managed page, these routes answer 403 with the code `pageManaged` after their own checks: `PATCH`, `PUT …/editor`, `PUT …/path`, and `DELETE` of a page. The ownership route, the lifecycle rules route, and the folder delete answer the same.
- Notifications: a new category `suggestionReviewed` with the new event kinds `submission:approve` and `submission:reject`. The category `reviewRequested` also reaches the managers of the page.
- Locale keys added to `backend/locales/en.json`. The change also rewords the existing `editor.pendingAssetsNotInSuggestions`.
  - `common.page.managed`
  - `common.page.managedBy`
  - `common.page.managedHint`
  - `common.page.managedClosedLabel`
  - `common.page.managedClosed`
  - `common.actions.withdrawSuggestion`
  - `common.page.suggestWithdrawConfirm`
  - `common.page.suggestWithdrawn`
  - `common.page.suggestWithdrawFailed`
  - `editor.managedBanner`
  - `editor.props.managed`
  - `editor.props.managedHint`
  - `editor.props.managedToggle`
  - `editor.props.managedUsers`
  - `editor.props.managedGroups`
  - `editor.props.managedNoListUsers`
  - `editor.props.managedNoListGroups`
  - `editor.props.managedRemove`
  - `editor.props.managedReadOnly`
  - `editor.props.managedEmpty`
  - `editor.props.suggestCarries`
  - `inbox.reviewDeclineComment`
  - `inbox.reviewDeclineCommentHint`
  - `inbox.reviewProps`
  - `inbox.reviewPropTitle`
  - `inbox.reviewPropDescription`
  - `inbox.reviewPropTags`
  - `inbox.reviewPropCurrent`
  - `inbox.reviewPropProposed`
  - `inbox.reviewTagsAdded`
  - `inbox.reviewTagsRemoved`
  - `notifications.categories.suggestionReviewed.title`
  - `notifications.categories.suggestionReviewed.description`
  - `notifications.messages.suggestionReviewed.accepted`
  - `notifications.messages.suggestionReviewed.declined`
  - `mail.notification.actions.suggestionReviewed`
  - `admin.audit.actions.updatePageManagers`
  - `admin.audit.actions.withdrawPageEdit`
- New dependencies: none.
- Verification tier, per working rule C: the check set plus a throwaway instance. The change adds new UI, and it changes flows with real state. These are a save that turns into a suggestion, an acceptance that writes a version, and an upload. Design.md section Verification says what the run exercises.
- Apply order: changes 08 to 10 are written before this one and edit `backend/api/pages.ts`, `backend/models/notifications.ts`, `PagePropertiesDialog.vue`, and the stores. Assumption: they merge first. This change then rebases on them and generates its migration after theirs.
- On 2026-12-08, the working tree held only the untracked change folders 08, 09, 10, 14, 15, and 16. No uncommitted code implements part of it.

## Open Questions

- Answered on 2026-12-08: who sets the managed switch and the list. A holder of `manage:pages` on the page, and each manager of the page, as in the old fork. A manager turns the mode on or off and adds or removes managers, themselves included.
- Answered on 2026-12-08: a separate Submit for review step. None. A saved suggestion goes to the managers at once.
- Answered on 2026-12-08: what a suggestion carries. On a managed page, the text, the title, the description, and the tags.
- Answered on 2026-12-08: a declined suggestion. Decline deletes it, and the author gets a notice with the comment.
- Answered on 2026-12-08: who accepts on a managed page. Its managers and the reviewers of a matching approval rule both accept or decline.
- Answered on 2026-12-08: the contributions switch. The managed flow follows it. With it off, a non-publisher cannot suggest or publish, and the page is read-only for that person.
- Answered on 2026-12-08: a manager without `write:pages` and the managed settings. Refused. Such a manager is not a publisher, so they do not decide who publishes. The old fork let any manager change them.
- Answered on 2026-12-08: the page property `allowContributions` on a managed page. The managed flow follows it. The property belongs to one page, and no switch for a whole site exists.
- What happens to the files attached to a declined or withdrawn suggestion? Default applied: they stay as ordinary assets in the page folder. A manager deletes them in the File Manager. The alternative records the asset ids beside the suggestion and offers their deletion.
- Does the history timeline show who accepted a version? Default applied: no. The audit entry `approvePageEdit` records the reviewer and now the version id. The alternative adds a column to the committed table `pageHistory`.
- Does the author override apply to every accepted suggestion, or to managed pages only? Default applied: every accepted suggestion from an account, so one rule covers both paths. A guest suggestion still records the reviewer, as today. The alternative keeps the upstream behavior on pages that are not managed.
- Does an importer (Wiki.js 2, Confluence, XWiki, DokuWiki) bypass the managed check, as a storage import does? Default applied: no. An importer meets the check as it meets the edit lock today, so a re-import onto a managed page fails for that page. The alternative adds an import scope to the exception.
