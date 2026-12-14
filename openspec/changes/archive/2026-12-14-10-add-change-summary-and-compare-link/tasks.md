# Tasks

Run every command from the repository root unless the command says `cd`. No code of this change exists yet. Work on top of upstream 3.8.1. Read `git status --short` first and keep any uncommitted work of other changes intact.

This change is not conditional. Management decided on 2026-12-08 that the new wiki needs every feature of the old wiki, so there is no go or no-go gate. The change adds no stored column, so there is no `db-generate` step.

Each of groups 2 to 5 ends with the check set. The work stops after any group and leaves a consistent tree. A check whose tool is missing is advisory. A check whose target does not exist is skipped. Neither counts as passed.

Changes 08 and 09 edit `backend/notifications/fanout.ts` and the watcher recipients too. If either has landed, rebase on it before group 3.

## 1. Settle the open questions

- [x] 1.1 Read the open questions in proposal.md and design.md with the user. Fold each answer into proposal.md, the specs, design.md, and this file with the openspec-update-change skill. Verify with `openspec validate 10-add-change-summary-and-compare-link --type change --strict`, which exits 0.
- [x] 1.2 Confirm each claim of design.md section Context against the code with `grep -n "versionId" backend/models/pages.ts`, `grep -n "versionId" backend/notifications/types.ts`, and `grep -n "overlay" frontend/src/components/PageActionsCol.vue`. Fix design.md where the code differs.

## 2. Backend: versions in events and entries

- [x] 2.1 In `backend/models/pages.ts`, add `versionId` to the data of the `page:edit` emit in `updatePage` and of the `page:rename` emit in `movePage`. The emit stays one INSERT. Verify with `grep -n "versionId" backend/models/pages.ts`, which shows the two emit sites.
- [x] 2.2 In `backend/notifications/types.ts`, widen the comment of `versionId` on `NotificationEventData` to the page events. Add the optional members `holds`, `baseline`, and `keepFirst` to `NotificationCategory`, with doc comments from design.md decisions 2, 4, and 5.
- [x] 2.3 In `backend/notifications/snapshot.ts`, copy `versionId` into the entry data when the event has one. Done in `fanout.ts` instead, beside `canCompare` and `fromVersionId`. A copy in the shared snapshot reaches a recipient without `read:history`, and task 7.2 expects that entry to carry no `versionId`.
- [x] 2.4 In `backend/notifications/fanout.ts`, build the per-recipient `data`. Take each recipient who holds every permission of `category.holds` through `ctx.mayAccess`. If the event has a `versionId`, add `canCompare: true` and `versionId` to the row data. Add `fromVersionId` from the `baseline` map. A recipient without the permission gets today's data. Verify with task 2.9.
- [x] 2.5 In the same file, extend the `SET data` expression of the upsert. Each key in `category.keepFirst` keeps the value of the existing row when the row has the key. Use `CASE WHEN notifications.data ? '<key>' THEN notifications.data -> '<key>' ELSE excluded.data -> '<key>' END` and merge it into the object that already merges `variants`. Verify with task 2.9.
- [x] 2.6 Add the helper that finds the version before an event version. It reads the newest `pageHistory` row of the page that sorts before the event version by `(versionDate, id)`. Memoize it per event in `RunContext`. A missing event version or a missing row returns null. Verify with task 2.9.
- [x] 2.7 In `backend/notifications/categories/watchedPage.ts`, set `holds: ['read:history']`, `keepFirst: ['fromVersionId']`, and a `baseline` that returns the memoized predecessor for every id. In `signOffRequested.ts`, set `holds: ['read:history']` and a `baseline` with the one-statement query of design.md decision 5. The query joins `pageSignOffs` to `pageHistory`. It keeps `verdict = 'signed'` rows older than the event version, with `DISTINCT ON (userId)`.
- [x] 2.8 Add `backend/notifications/changeStats.ts` with `STATS_EXACT_MAX_LINES = 1500`, `STATS_MAX_CONTENT_CHARS = 1_000_000`, `STATS_MAX_PER_MAIL = 10`, and `changeStats(from, to, memo)`. Read the sizes first and the text only under the limit. Use `diffLines` from `diff` for the exact count and the line-multiset count above the limit. Return `none`, `tooLarge`, `missing`, or the counts. Use `es-toolkit` subpath imports only. Verify with task 2.9.
- [x] 2.9 Review tasks 2.4 to 2.8 against the specs. Read each branch. Cover no version, a null `fromVersionId`, no `read:history`, and a page that is not live. Cover a purged version and an entry that coalesces with and without the key. Record any gap as a fix in this group.

- [x] 2.10 ts-typecheck: `cd backend && npm run typecheck`. Expect exit 0 and no error line after the tsc banner.
- [x] 2.11 oxlint-backend: `cd backend && npx oxlint`. Expect exit 0.
- [x] 2.12 oxfmt-check: `backend/node_modules/.bin/oxfmt --check $(git diff --name-only --diff-filter=d HEAD -- '*.ts' '*.js' '*.mjs' '*.vue') $(git ls-files --others --exclude-standard -- '*.ts' '*.js' '*.mjs' '*.vue')`. Expect exit 0. Skip when both commands print nothing.

## 3. Backend: the mail

- [x] 3.1 In `backend/models/mail.ts`, add `changes` to `MailNotificationEntry` and the optional `secondary` action to `MailContent`. Draw `secondary` under the main action in the HTML body and in the text body.
- [x] 3.2 In `renderNotification`, add the stats paragraph and the compare link for a single entry. For a digest item, add the stats `detail` and the second link. For a sign-off delta, add the paragraph `notifications.changes.sinceSigned` first. Keep `notifications.messages.<category>.<variant>` as the sentence.
- [x] 3.3 In `backend/notifications/mailer.ts`, return `canCompare`, `versionId`, and `fromVersionId` from `claim` in `DueRow`. In `entryOf`, build `changes` for a row with `canCompare` and a `versionId`. Leave it out for a page behind a password (`isProtected`). Compute stats for the first `STATS_MAX_PER_MAIL` entries of a mail and give the rest the link only. Create the memo map once per run in `sendPendingMail`.
- [x] 3.4 Build the link as `${baseUrl}/i/${pageId}?compare=${fromVersionId ?? ''},${versionId}`. Skip the link and the stats when `changeStats` answers `missing`. Log a skip at `debug` with the two ids and no page text.
- [x] 3.5 Add the eleven locale keys of design.md section Locale keys to `backend/locales/en.json`, each next to its neighbors. Verify with `grep -c "notifications.changes\.\|mail.notification.compare\|history.compare" backend/locales/en.json`, which prints 11.
- [x] 3.6 Read the rendered text of a single mail and of a digest. Cover a delta request, a plain request, and a watch entry with and without a stats line. Expect no page source in any body.

- [x] 3.7 ts-typecheck: `cd backend && npm run typecheck`. Expect exit 0 and no error line after the tsc banner.
- [x] 3.8 oxlint-backend: `cd backend && npx oxlint`. Expect exit 0.

## 4. Frontend: the deep link and the inbox link

- [x] 4.1 In `frontend/src/router/routes.js`, return `{ path, hash: to.hash, query: to.query }` from the `beforeEnter` of `/i/:pageId`, and update its comment. Verify with `grep -n "query: to.query" frontend/src/router/routes.js`, which prints one line.
- [x] 4.2 Add `frontend/src/helpers/compareUrl.js` with `compareFromRoute(route)` and a builder for the link, with the checks of design.md decision 6. A malformed value returns null.
- [x] 4.3 In `frontend/src/components/MainOverlayDialog.vue`, add the watcher of design.md decision 6. It waits for the page id and the page permissions. It opens the history overlay with `overlayOpts: { compare }` for a reader with `read:history`, notifies with `history.compareNoAccess` otherwise, and removes `compare` with `router.replace` in both cases. Use a named handler for any template event.
- [x] 4.4 In `frontend/src/components/PageHistoryOverlay.vue`, read `siteStore.overlayOpts.compare` in `load()`. Set `bId` and `aId` when the ids are in the loaded list. Otherwise notify with `history.compareNotFound`. Clear `overlayOpts` after reading. An empty `from` sets `aId` to null.
- [x] 4.5 Read the sign-in redirect code with `grep -rn "redirect" frontend/src/router frontend/src/stores/user.js frontend/src/pages`. Confirm that a signed-out visitor keeps the query after sign-in. If the query is lost, record that in proposal.md and design.md as a known limit and add no workaround.
- [x] 4.6 In `frontend/src/pages/InboxMessages.vue`, add the "See what changed" link for an entry whose `data.canCompare` and `data.versionId` are set. Use `notifications.changes.compareSinceSigned` for `signOffRequested`. Draw no stats line. Add a `.w-dark-surface` twin to any new dark-mode rule.

- [x] 4.7 oxlint-frontend: `cd frontend && npx oxlint`. Expect exit 0.
- [x] 4.8 frontend-build: `cd frontend && npm run build`. Expect exit 0.
- [x] 4.9 oxfmt-check: run the command of task 2.12 again. Expect exit 0.

## 5. Rule files and the design

- [x] 5.1 In `.claude/rules/notifications.md`, add a bullet that says the mail and the inbox carry a change summary from `data.versionId`, `data.fromVersionId`, and `data.canCompare`. State that `holds` decides it per group set at fan-out. State that `keepFirst` keeps the first baseline. Say that the mail drain computes the stats with fixed limits. Give the link as `/i/<pageId>?compare=<from>,<to>`. Verify with `grep -n "canCompare" .claude/rules/notifications.md`, which prints one line.
- [x] 5.2 In `.claude/rules/page-sign-off.md`, add a bullet on the delta request. The baseline is the newest signed version that still exists. A `changesRequested` verdict does not count. A first-time approver gets the plain request. Verify with `grep -n "baseline" .claude/rules/page-sign-off.md`, which prints one line.
- [x] 5.3 In `dev/specs/notifications.md`, add one paragraph to the section on email with the same facts and a pointer to the rule file. Verify with `grep -n "compare" dev/specs/notifications.md`, which prints at least one line.

## 6. Local check set

- [x] 6.1 ts-typecheck: `cd backend && npm run typecheck`. Expect exit 0 and no error line after the tsc banner.
- [x] 6.2 oxlint-backend: `cd backend && npx oxlint`. Expect exit 0.
- [x] 6.3 oxlint-frontend: `cd frontend && npx oxlint`. Expect exit 0.
- [x] 6.4 oxfmt-check: run the command of task 2.12. Expect exit 0.
- [x] 6.5 frontend-build: `cd frontend && npm run build`. Expect exit 0.
- [x] 6.6 blocks-build: skipped, because the change does not touch `blocks/`.
- [x] 6.7 schema-migration: skipped, because `git diff --name-only HEAD -- backend/db/schema.ts` prints nothing.
- [x] 6.8 locale-json: `node -e 'JSON.parse(require("fs").readFileSync("backend/locales/en.json","utf8"))'`. Expect exit 0 and no output.
- [x] 6.9 secret-scan: `git grep -nE 'AKIA[0-9A-Z]{16}|BEGIN [A-Z ]*PRIVATE KEY' -- ':!package-lock.json'`. Expect no output and exit 1.
- [x] 6.10 untracked-config: `git ls-files config.yml config.test.yml data-test build.json`. Expect no output.
- [x] 6.11 openspec-validate: `openspec validate --all`. Expect exit 0.

## 7. Throwaway instance check

This change earns a throwaway instance under working rule C. The deep link is a flow with real state: saves make versions, and a link opens the overlay on them. The backend boots only on Node.js 26, so this group runs in the dev container. It never touches the dev instance or its database. Follow the throwaway-instance skill.

- [x] 7.1 Boot. Create the scratch database `wikitest`. Copy `config.yml` to `config.test.yml` with `port: 3010`, `db.db: wikitest`, and `dataPath: ./data-test`. Run `CONFIG_FILE=config.test.yml node --no-experimental-webstorage backend` from the repository root in the background. Expect a listening line on port 3010.
- [x] 7.2 Script the API from a scratch directory. Create a group with `read:pages` and `read:history` rules, a second group with `read:pages` only, and one user in each. Both watch one published page. Save the page three times as the admin. Expect each user to hold one `watchedPage` entry with `count` 3. Expect the first user entry data to carry `canCompare: true`, a `versionId`, and a `fromVersionId` equal to the version before the first save. Expect the second user entry data to carry none of the three keys.
- [x] 7.3 As the first user, open the page. That marks the entry read. Save again as the admin. Expect a new entry whose `fromVersionId` is the version the user read.
- [x] 7.4 Set sign-off mode `approve` with an approver who holds `read:history`. The approver signs the current version. Save the page. Expect the approver `signOffRequested` entry to carry `fromVersionId` equal to the signed version. Add a second approver who never signed. Expect no summary keys in that entry.
- [x] 7.5 With `puppeteer-core` installed in a scratch directory, never in a workspace, sign in as the first user and open `/i/<pageId>?compare=<from>,<to>`. Expect the history overlay with the two versions side by side and no `compare` in the address afterward. Capture it in light mode and in dark mode. Open the same link as the second user. Expect the page, a no-permission notice, and no call to the history routes. Open a link with an unknown version id. Expect the default pair and the not-available notice. Open a link with an empty `from`. Expect side A to show the empty page.
  Result: the first run failed. A link opened in a new tab never opened the overlay, because the page view starts its load before `MainOverlayDialog.vue` subscribes to `pageLoad`. The fix records the route of each load in the page store as `loadedForPath`. After the fix every case passed.
- [x] 7.6 When the dev container runs Mailpit, point Admin, Mail of the throwaway instance at host `localhost`, port 1025, TLS off. Repeat the saves and read the mails from `http://localhost:8025/api/v1/messages`. Expect the first user mail to name the editor and to carry the stats line and the compare link. Expect the second user mail to carry neither. Expect the approver mail to carry the since-signed paragraph. Skip this task, and say so, when Mailpit is not reachable.
  Result: no Mailpit ran, so a scratch SMTP sink in the scratch directory took the mail. The checks of this task ran against it.
- [x] 7.7 Save a page with more than 1,500 lines changed in many places. Expect the stats line to say approximate, and expect the mail run to finish within a second. Expect the save request time to match the time of a save on the earlier commit.
  Result: the stats line read approximate and the mail run took 0.38 seconds. The request path changes only by one key in the event INSERT. The earlier commit was not booted for a timing.
- [x] 7.8 Tear down. Kill the PID of the throwaway backend, matched on `CONFIG_FILE` in its environment. Drop the database `wikitest`. Delete `config.test.yml` and `data-test/`. Verify with `git status --porcelain -- config.test.yml data-test`, which prints nothing.
- [x] 7.9 Run the whole check set of group 6 again after any fix from this group.

## 8. Hand-off

- [x] 8.1 Report the result to the user. Name the check ids that passed and the ones skipped with the reason. Add the throwaway instance findings. Commit only when the user asks.
- [x] 8.2 user-run: no step. The change has no deployment part, no tag, and no push. The user decides when to push.
  On 2026-12-14 the user pushed the branch and asked for the archive.
