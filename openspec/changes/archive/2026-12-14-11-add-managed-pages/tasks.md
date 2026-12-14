# Tasks

Run every command from the repository root unless the command says `cd`. On 2026-12-08 no uncommitted code overlapped this change. No code of this change exists yet. The change is not conditional, so it has no data gate.

Each group from 2 to 9 ends with a type check or a build that proves the group alone. Group 10 runs the full local check set. Group 11 runs the throwaway instance. A check whose tool is missing is advisory. A check whose target does not exist is skipped. Neither counts as passed.

Assumption: changes 08, 09, and 10 merge first. They edit `backend/api/pages.ts`, `backend/models/notifications.ts`, `backend/notifications/recipients.ts`, `PagePropertiesDialog.vue`, and the stores. Rebase on them before group 2, and generate the migration of this change after theirs.

## 1. Decisions

- [x] 1.1 The user answered the six open questions on 2026-12-08. The answers are in proposal.md, the three specs, design.md, and this file. Check with `openspec validate 11-add-managed-pages`, which exits 0.

## 2. Stored shape and migration

- [x] 2.1 In `backend/db/schema.ts`, add `isManaged` to `pages` next to `isEditLocked`. Add the table `pageManagers` after `pageSignOffApprovers`, as design.md D1 says. Add the table `pageEditSubmissionProps` after `pageEditSubmissions`, as design.md D21 says. Check with `grep -n "isManaged\|pageManagers\|pageEditSubmissionProps" backend/db/schema.ts`, which prints the column, both tables, and their index and check names.
- [x] 2.2 Run `cd backend && npm run db-generate -- --name=managed-pages`. Check with `git status --porcelain -- backend/db/migrations/`, which prints one new directory ending in `_managed-pages`. Its timestamp sorts after every migration of changes 08 to 10.
- [x] 2.3 Read the generated SQL with `cat backend/db/migrations/*_managed-pages/migration.sql`. Expect the statements of design.md D2: one `ALTER TABLE "pages"`, one `CREATE TABLE "pageManagers"`, and one `CREATE TABLE "pageEditSubmissionProps"`. Expect no `ALTER TABLE "pageEditSubmissions"` and nothing on any other table. Never edit the generated file by hand.
- [x] 2.4 In `backend/models/pageHistory.ts`, add `isManaged` to `EXCLUDED_FROM_META` and `NOT_REPORTED_AS_CHANGED`, next to `signOffMode`. Add `isManaged` to the `Page` interface in `backend/models/pages.ts`. Check with `cd backend && npm run typecheck`, which exits 0.

## 3. The managers model and the model check

- [x] 3.1 Create `backend/models/pageManagers.ts` with the members of design.md D4. They are `MAX_PAGE_MANAGERS`, `PageManagers`, `managersOf`, `setManagers`, `isManager`, and `managedPageIdsOf`. They also include `mayPublish`, `mayChangeManagers`, `assertMayPublish`, `unpublishableIn`, and the `publishingSuggestion` scope on `AsyncLocalStorage`. Register it in `backend/models/index.ts`. Use `es-toolkit` subpath imports only. Check with `cd backend && npm run typecheck`, which exits 0.
- [x] 3.2 In `backend/models/pages.ts`, call `await WIKI.models.pageManagers.assertMayPublish(…)` right after `assertEditable`. Do it in `updatePage`, `convertPage`, `movePage`, and `deletePage`. In `convertPage`, call it before the editor column is written. Select `isManaged` where `convertPage` reads the row. Check with `grep -n "assertMayPublish" backend/models/pages.ts`, which prints four lines, and `cd backend && npm run typecheck`, which exits 0.
- [x] 3.3 In `updatePage`, add `options.authorId` as design.md D10 says. Use it in `values.authorId`, `pageHistory.record`, `toStoragePage`, the `page:edit` webhook, the `page:edit` notification, and `pageSignOff.versionRecorded`. Keep `actor` for the render, template, and locale relation checks. Check with `cd backend && npm run typecheck`, which exits 0.

## 4. Every other write path

- [x] 4.1 In `backend/api/pages.ts`, answer 403 with `pageManaged` before the model call in `PATCH`, `PUT …/editor`, and `DELETE`, through `mayPublish`. Leave `POST …/render` as it is. Check with `cd backend && npm run typecheck`, which exits 0.
- [x] 4.2 In `backend/api/pageOwners.ts` and `backend/api/pageLifecycle.ts`, call `assertMayPublish` after `assertEditable`. Check with `grep -n "assertMayPublish" backend/api/pageOwners.ts backend/api/pageLifecycle.ts`, which prints one line per file.
- [x] 4.3 In `backend/api/tree.ts`, after `mayOnBranch` in the folder delete, ask `pageManagers.unpublishableIn` for the page ids of the branch. For a page it names, answer 403 with the message of design.md D6. Check with `cd backend && npm run typecheck`, which exits 0.
- [x] 4.4 In `backend/controllers/collab.ts`, after the `write:pages` check, close the socket with 4403 for a false `mayPublish`. Check with `grep -n "mayPublish" backend/controllers/collab.ts`, which prints one line.
- [x] 4.5 In `backend/mcp/tools/edit.ts`, before the write, refuse `update_page` with the `ToolError` of design.md D6 for a false `mayPublish`. Check with `cd backend && npx oxlint`, which exits 0.
- [x] 4.6 In `backend/models/pageLifecycle.ts`, skip the tag action on a managed page whose rule author is not a publisher. Use the reason of design.md D6, next to the locked skip. Check with `cd backend && npm run typecheck`, which exits 0.
- [x] 4.7 In `relinkMovedPage` of `backend/models/pages.ts`, skip a managed page on which the mover is not a publisher. Report it as `forbidden`, next to the `locked` skip. Check with `cd backend && npm run typecheck`, which exits 0.
- [x] 4.8 In `backend/api/pages.ts`, add `isManaged` to the page fields and `managers` to the `Promise.all`. Add `isManager`, `canPublish`, and `canChangeManagers` to `viewer`, and widen `hasOpenSuggestion` on a managed page, as design.md D16 says. Check with `cd backend && npm run typecheck`, which exits 0.
- [x] 4.9 Grep every caller again with `grep -rnE "pages\.(updatePage|convertPage|movePage|deletePage)\(|this\.(updatePage|deletePage|movePage)\(" backend --include='*.ts' --exclude-dir=node_modules`. Expect only the callers named in design.md section Context. Record any new caller as a row of design.md D6 and as a fix in this group.

## 5. Suggestions: submit, properties, review, accept, decline, withdraw

- [x] 5.1 In `backend/models/approvals.ts`, add `isManaged` to `ApprovalPageRef`. Add `submitPathFor` with the contributions veto first, as design.md D8 says. In `backend/api/approvals.ts`, use it in `GET` and `PUT …/suggestions/self`. Make `pageViewerState` use it for `canSuggestEdits`. Check with `cd backend && npm run typecheck`, which exits 0.
- [x] 5.2 In the `PUT …/suggestions/self` handler, answer 403 `pageManagedClosed` for a managed page with `allowContributions` off, as design.md D22 says. Keep the existing message for every other refusal. Check with `grep -n "pageManagedClosed" backend/api/approvals.ts`, which prints at least one line.
- [x] 5.3 In `backend/api/approvals.ts`, import `retagRefusal` from `backend/api/pages.ts`, as `backend/api/pageLifecycle.ts` and `backend/mcp/tools/edit.ts` already do. Check with `grep -n "retagRefusal" backend/api/approvals.ts`, which prints the import and two calls.
- [x] 5.4 Add `SuggestedProps` and the property part of design.md D21 to `backend/models/approvals.ts`: `saveSubmission` takes `props`, and `getOwnSubmission` and `getSubmissionForReview` read the row. Add `title`, `description`, and `tags` to the `PUT …/suggestions/self` body with the limits of D21. Refuse them on a page that is not managed with 400 `suggestionPropsNotManaged`. Run `assertValidTags` and `retagRefusal` for the author on a changed tag set. Return `proposed` from `GET …/suggestions/self`. Check with `cd backend && npm run typecheck`, which exits 0.
- [x] 5.5 Make `reviewerScope` async with `managedPageIds` and `managesPage`. Extend `reviewsUnder`, `canReviewPage`, and `getReviewableSubmissions` as design.md D9 says. Await it at every caller. Check with `cd backend && npm run typecheck`, which exits 0.
- [x] 5.6 Change `approveSubmission` to run its write inside `publishingSuggestion` and to pass `authorId` for an account author. Add the proposed properties to the patch. Return `{ versionId } | null`, and emit `submission:approve`. In the approve route, ask `retagRefusal` for the reviewer before the write, and add `versionId` to the `approvePageEdit` audit meta. Check with `cd backend && npm run typecheck`, which exits 0.
- [x] 5.7 Add the optional `comment` (at most 1000 characters) to the reject route body in `backend/api/approvals.ts`. Pass it to `rejectSubmission`, which emits `submission:reject`. Add it to the `submission:reject` webhook extra. Keep it out of the audit meta. Check with `cd backend && npm run typecheck`, which exits 0.
- [x] 5.8 Add `DELETE /sites/:siteId/pages/:pageId/suggestions/self` and `approvals.withdrawSubmission` as design.md D14 says, with a summary, tags `['Approvals']`, `config.scope: 'approvals'`, and a 204 response. The route ignores `submitPathFor`. Check with `cd backend && npm run typecheck`, which exits 0, and `cd backend && npx oxlint`, which exits 0.
- [x] 5.9 Review the suggestion routes against the spec `managed-page-suggestions`. Read each branch. Cover these cases, and record any gap as a fix in this group:
  - the managed path with no rule, the publisher refusal, and the guest path
  - the contributions veto on both paths, with its two messages
  - the property fields: unchanged values, an empty title, a page that is not managed, and the tag refusals for the author and the reviewer
  - the reviewer set with and without a covering rule
  - the authorship of an accepted version, the decline comment limit, and the withdraw answers on a closed page

## 6. Notifications

- [x] 6.1 In `backend/notifications/types.ts`, add `submission:approve` and `submission:reject` to `NOTIFICATION_EVENT_KINDS` and `submissionAuthorId` to `NotificationEventData`, with the docs of design.md D13. Check with `cd backend && npm run typecheck`, which exits 0.
- [x] 6.2 In `backend/notifications/recipients.ts`, add `submissionAuthorOf` and extend `reviewersOf` with the union of design.md D13, with the `::uuid` cursor cast. Check with `cd backend && npm run typecheck`, which exits 0, and `grep -n "pageManagers" backend/notifications/recipients.ts`, which prints at least one line.
- [x] 6.3 Create `backend/notifications/categories/suggestionReviewed.ts` and register it in `backend/notifications/index.ts` after `signOffChangesRequested`. Check with `cd backend && npm run typecheck`, which exits 0.
- [x] 6.4 Read the `reviewersOf` query against the table and column names in the generated migration. Look at the quoting of `"pageManagers"`, `"userGroups"`, `"userId"`, `"groupId"`, and `"isManaged"`. The cursor `WHERE` sits outside the union. Record any gap as a fix in this group.

## 7. The managers route, schemas, and audit

- [x] 7.1 In `backend/api/schemas/page.ts`, add the shared schema `PageManagers` next to `PageOwnership`. Add `isManaged`, `managers`, `viewer.isManager`, `viewer.canPublish`, and `viewer.canChangeManagers` to the page schema. In `backend/api/schemas/approval.ts`, add `proposed` and `current` to `PageEditSubmissionDetail`, as design.md D21 says. The reject body stays inline in `backend/api/approvals.ts`, as today. Check with `cd backend && npm run typecheck`, which exits 0.
- [x] 7.2 Create `backend/api/pageManagers.ts` with `PUT /sites/:siteId/pages/:pageId/managers` as design.md D7 says, and register it in `backend/api/index.ts`. Ask `pageManagers.mayChangeManagers` at step 3. Add a `No route-level permissions:` comment and a description that names the rule of D5, the 423, and the idea refusal. Check with `cd backend && npm run typecheck`, which exits 0, and `cd backend && npx oxlint`, which exits 0.
- [x] 7.3 In `backend/models/auditLog.ts`, add `updatePageManagers` after `updatePageSignOff` and `withdrawPageEdit` after `submitPageEdit`. Add both `admin.audit.actions.*` strings to `backend/locales/en.json`. Check with `cd backend && npm run typecheck`, which exits 0.
- [x] 7.4 Add the notification strings of design.md section Locale keys to `backend/locales/en.json`, next to the `reviewRequested` and `signOffChangesRequested` keys. Check with `node -e 'JSON.parse(require("fs").readFileSync("backend/locales/en.json","utf8"))'`, which prints nothing and exits 0.
- [x] 7.5 Review the managers route against the spec `page-managers`. Read each branch. Cover these cases, and record any gap as a fix in this group:
  - 401, 404, and 423, the last one for a manager too
  - 200 for a holder of `manage:pages` and for a manager with `write:pages`, the switch on or off
  - 403 for an editor who is not a manager and for a manager with `read:pages` only
  - a manager who removes themselves, and the 403 on their next call
  - 400 for an idea, too many ids, an invalid id, and the Guests group
  - the two lookup refusals per kind

## 8. Frontend

- [x] 8.1 In `frontend/src/stores/editor.js`, add `managers: null`, count it in `hasPendingChanges` only, and reset it in `settleChanges`. Check with `cd frontend && npx oxlint`, which exits 0.
- [x] 8.2 In `frontend/src/stores/page.js`, add the state, `pageSaveManagers`, and the `pageSave` part. Add the `pageEdit` switch to `pageSuggest` with the closed notice, and `pageWithdrawSuggestion`, as design.md D17 says. Add `suggestBase`, the `proposed` patch in `pageSuggest`, and the three fields in `pageSubmitSuggestion`. Add the restore after submit and discard, as design.md D21 says. Check with `cd frontend && npx oxlint`, which exits 0.
- [x] 8.3 In `frontend/src/components/PageHeader.vue`, add the Edit condition, the managed label and tooltip, the managed banner, and the Withdraw button. Add `isEditingText` for the title and the description. Add the closed chip of design.md D22 with Withdraw beside it. Await `processPendingAssets()` before `pageSubmitSuggestion`. Use named handlers only. Check with `cd frontend && npm run build`, which exits 0.
- [x] 8.4 In `frontend/src/components/PagePropertiesDialog.vue`, add `refCardManaged` and its `quickaccess` entry as design.md D17 says, editable for `pageStore.canChangeManagers`. Add the `editor.props.suggestCarries` banner in suggest mode on a managed page. Check with `cd frontend && npm run build`, which exits 0.
- [x] 8.5 In `PageHistoryOverlay.vue` and `PageVersionHeader.vue`, hide Restore for a reader who cannot publish on a managed page. In `EditorMarkdown.vue`, `EditorVisual.vue`, and `EditorAsciidoc.vue`, apply the attachment condition of design.md D15. Check with `cd frontend && npx oxlint`, which exits 0.
- [x] 8.6 In `frontend/src/pages/InboxReview.vue`, replace the decline dialog with the comment dialog of design.md D12. Add the property card of design.md D21 above the diff. Check with `cd frontend && npm run build`, which exits 0.
- [x] 8.7 Add the remaining `common.*`, `editor.*`, and `inbox.*` keys of design.md section Locale keys to `backend/locales/en.json`, and reword `editor.pendingAssetsNotInSuggestions`. Check with `grep -c "managed" backend/locales/en.json`, which prints a count above zero, and the `locale-json` command of task 10.8.

## 9. Documentation

- [x] 9.1 Create `.claude/rules/managed-pages.md` with the content and `paths:` of design.md D19. It names the side table and its reason, the rule of D5, the contributions veto of D22, and the property rule of D21. Name it in the GreenSight section of `CLAUDE.md` with the other fork rule files. Check with `grep -n "managed-pages" CLAUDE.md`, which prints one line, and `grep -c "pageEditSubmissionProps\|allowContributions\|mayChangeManagers" .claude/rules/managed-pages.md`, which prints 3 or more.
- [x] 9.2 Update `.claude/rules/notifications.md`, `.claude/rules/storage.md`, `.claude/rules/mcp.md`, and `dev/specs/drafts.md` section 8.3 as design.md D19 and D20 say. Check with `grep -ln "managed" .claude/rules/notifications.md .claude/rules/storage.md .claude/rules/mcp.md dev/specs/drafts.md`, which prints all four files.

## 10. Local check set

- [x] 10.1 `ts-typecheck`: `cd backend && npm run typecheck`. Expected: exit 0 and no error line after the tsc banner.
- [x] 10.2 `oxlint-backend`: `cd backend && npx oxlint`. Expected: exit 0.
- [x] 10.3 `oxlint-frontend`: `cd frontend && npx oxlint`. Expected: exit 0.
- [x] 10.4 `oxfmt-check`: from the root, run `git diff --name-only --diff-filter=d HEAD -- '*.ts' '*.js' '*.mjs' '*.vue'` and `git ls-files --others --exclude-standard -- '*.ts' '*.js' '*.mjs' '*.vue'`, then `backend/node_modules/.bin/oxfmt --check <those files>`. Expected: exit 0. If both commands print nothing, skip the check. Never pass an untouched file.
- [x] 10.5 `frontend-build`: `cd frontend && npm run build`. Expected: exit 0.
- [x] 10.6 `blocks-build`: skipped. The change touches nothing under `blocks/`.
- [x] 10.7 `schema-migration`: `git diff --name-only HEAD -- backend/db/schema.ts` prints the file, then `git status --porcelain -- backend/db/migrations/` prints the new `_managed-pages` directory. Expected: the directory name does not end in `_scarlett`.
- [x] 10.8 `locale-json`: `node -e 'JSON.parse(require("fs").readFileSync("backend/locales/en.json","utf8"))'`. Expected: exit 0 and no output.
- [x] 10.9 `secret-scan`: `git grep -nE 'AKIA[0-9A-Z]{16}|BEGIN [A-Z ]*PRIVATE KEY' -- ':!package-lock.json'`. Expected: no output and exit 1.
- [x] 10.10 `untracked-config`: `git ls-files config.yml config.test.yml data-test build.json`. Expected: no output.
- [x] 10.11 `openspec-validate`: `openspec validate --all`. Expected: exit 0.

## 11. Throwaway instance

Run in the dev container with Node.js 26, never against the dev instance or its database. Follow `.claude/skills/throwaway-instance/SKILL.md`. This group is not user-run.

- [x] 11.1 Boot: copy `config.yml` to `config.test.yml` with `port: 3010`, `db.db: wikitest`, and `dataPath: ./data-test`. Create the database `wikitest` with `pg` from `backend/node_modules`. Run `CONFIG_FILE=config.test.yml node --no-experimental-webstorage backend` from the root. Check with `curl -s http://localhost:3010/_api/bootstrap`, which prints JSON with a site id.
- [x] 11.2 Check: script steps 1 to 8 and step 10 of design.md section Verification against `http://localhost:3010/_api`, with the login of the skill. Each step prints the expected status code and field.
- [x] 11.3 Check: take the five screenshots of design.md section Verification step 9 with `puppeteer-core` from a scratch directory, in the light and the dark theme. Read each screenshot. Record any visible fault as a fix in group 8 and repeat this task.
- [x] 11.4 Teardown: kill the instance by its PID, matched by `CONFIG_FILE` in its environment. Run `DROP DATABASE wikitest` with `pg`. Delete `config.test.yml` and `data-test/`. Check with `git status --porcelain -- config.test.yml data-test`, which prints nothing.

Result of 11.1 to 11.3, on 2026-12-14:

- 11.1: the user booted the instance on port 3010 with Node.js 26. `GET /_api/bootstrap` answers 200 with a site id.
- Step 1 passes. `PUT …/managers` answers 200 with `isManaged: true` and the manager.
- Step 2 passes. `PATCH` answers 403 `pageManaged`. `canSubmit` is true with no approval rule. The suggestion `PUT` answers 200.
- Step 3 passes. The queue lists the suggestion. The detail carries `proposed` with the three changes. Decline answers 200. The editor has one `suggestionReviewed` entry with the variant `declined`.
- Step 4 passes. Withdraw answers 204 and removes the row. The next submit answers 200.
- Step 5 passes. Accept sends `content` and `render`, as `InboxReview.vue` does, since the instance has no Puppeteer extension. Accept answers 200. The page carries the new text, title, description, and tags. The new version is authored by the editor. The audit entry names the manager and the `versionId`.
- Step 6 passes with one note. The group of step 1 lacks `delete:pages`, so `DELETE` first answers the permission 403. With `delete:pages` added, it answers 403 `pageManaged`. `PUT …/managers` answers 403.
- Step 7 passes. The manager swaps in the editor with 200, and the next call answers 403.
- Step 8 passes. The closed page answers 403 `pageManagedClosed`.
- Step 10 passes. A pasted image goes up with the submit as an asset of the editor. The stored suggestion links to `/c11/paste-….png`.
- 11.3: the five views and the review list of a manager were read in the light and the dark theme. One fault was found and fixed. The managed banner of suggest mode hung under the editor, because the header had a fixed height of 95px. `.page-header.has-banner` in `frontend/src/css/_page-chrome.scss` now lets the header grow.
- 10.4: after these fixes, `oxfmt --check` passes on the two changed files, `backend/api/approvals.ts` and `frontend/src/components/PageHeader.vue`.
- A review note was fixed in `backend/api/approvals.ts`. A repeated tag in a suggestion is now counted once before the compare and the store.

## 12. Delivery

- [x] 12.1 The user reviews the diff and commits it.
- [x] 12.2 user-run: `git push` of the branch `feat/greensight-visual`. Expected: the remote accepts the push.
  On 2026-12-14 the user pushed the branch and asked for the archive.
