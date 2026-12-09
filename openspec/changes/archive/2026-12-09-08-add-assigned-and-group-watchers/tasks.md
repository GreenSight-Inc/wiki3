# Tasks

Run every command from the repository root unless the command says `cd`. The working tree was clean on 2026-12-08, so no uncommitted work overlaps these files. No code of this change exists yet. Change 08 is not conditional, so it has no data gate.

Each group from 2 to 6 ends with a type check or a build that proves the group alone. Group 7 runs the full local check set. A check whose tool is missing is advisory. A check whose target does not exist is skipped. Neither counts as passed.

Assumption: changes 09 and 10 are written beside this one and edit the notification code too. If either merges first, rebase on it and generate the migration of this change after theirs.

## 1. Decisions

- [x] 1.1 The user confirms or changes the defaults in design.md section Open Questions. Fold each answer into proposal.md, the specs, design.md, and this file with the openspec-update-change skill. Verify with `openspec validate 08-add-assigned-and-group-watchers`, which exits 0.

## 2. Stored shape and migration

- [x] 2.1 In `backend/db/schema.ts`, add the table `pageAssignedWatchers` after `pageWatching`, as design.md D1 describes, with a doc comment. Verify with `grep -n "pageAssignedWatchers" backend/db/schema.ts`, which prints the table and its index names.
- [x] 2.2 Run `cd backend && npm run db-generate -- --name=page-assigned-watchers`. Verify with `git status --porcelain -- backend/db/migrations/`, which prints one new directory ending in `_page-assigned-watchers`. Its timestamp sorts after `20261204230233_unique-folder-paths`.
- [x] 2.3 Read the generated SQL with `cat backend/db/migrations/*_page-assigned-watchers/migration.sql`. Expect one `CREATE TABLE "pageAssignedWatchers"`, the check `num_nonnulls`, the two unique indexes, the two plain indexes, and three foreign keys with `ON DELETE cascade` on `pageId`, `userId`, and `groupId`. Expect no statement on `pageWatching` or any other table. Never edit the generated file by hand.

## 3. Recipients and the deletion capture

- [x] 3.1 In `backend/notifications/recipients.ts`, change `watchersOf` to the union query of design.md D3, with the `::uuid` cursor cast that `ownersOf` uses. Keep the `page:delete` branch. Update the doc comment to name assigned watchers. Verify with `cd backend && npm run typecheck`, which exits 0.
- [x] 3.2 In `backend/models/notifications.ts`, change the `recipients` expression of `emit` to the union of design.md D4 and update the `watchersOf` parameter comment. Verify with `cd backend && npm run typecheck`, which exits 0, and `grep -n "pageAssignedWatchers" backend/models/notifications.ts backend/notifications/recipients.ts`, which prints at least one line per file.
- [x] 3.3 Confirm that every path which passes `watchersOf` to `emit` is unchanged. Run `grep -n "watchersOf" backend/models/pages.ts`, which prints the two call sites for the single delete and the folder delete.
- [x] 3.4 Read both queries against the table and column names in the generated migration. Check the quoting of `"pageAssignedWatchers"`, `"userId"`, `"groupId"`, and `"userGroups"`. Check that the `WHERE` on the cursor sits outside the union. Record any gap as a fix in this group.

## 4. Model, route, payload, and audit

- [x] 4.1 In `backend/models/pageWatching.ts`, add `MAX_PAGE_ASSIGNED_WATCHERS`, `PageAssignedWatchers`, `assignedOf`, and `setAssigned` as design.md D5 describes. Use `es-toolkit` subpath imports only. Verify with `cd backend && npm run typecheck`, which exits 0.
- [x] 4.2 In `backend/models/auditLog.ts`, add `updatePageWatchers` to the `page` list after `unwatchPage`. In `backend/locales/en.json`, add `admin.audit.actions.updatePageWatchers` next to `admin.audit.actions.updatePageOwnership`. Verify with `cd backend && npm run typecheck`, which exits 0.
- [x] 4.3 In `backend/api/schemas/page.ts`, add the shared schema `PageAssignedWatchers` next to `PageOwnership`. Add the `watchers` property next to `ownership` in the page schema. Design.md D7 and D8 say how. Verify with `cd backend && npm run typecheck`, which exits 0.
- [x] 4.4 In `backend/api/watching.ts`, add `PUT /sites/:siteId/pages/:pageId/watchers` as design.md D7 describes. Give it a summary, tags `['Pages']`, `config.scope: 'pages'`, and a `No route-level permissions:` comment. Add a description that names the permissions and the 423. Add the body schema and the 200 schema with `PageAssignedWatchers#`. Call `WIKI.models.pages.assertEditable(page)` after the `manage:pages` check. Verify with `cd backend && npm run typecheck`, which exits 0, and `cd backend && npx oxlint`, which exits 0.
- [x] 4.5 In `backend/api/pages.ts`, add `watchers` to the single-page answer as design.md D8 describes. Verify with `cd backend && npm run typecheck`, which exits 0, and `grep -n "assignedOf" backend/api/pages.ts`, which prints one line.
- [x] 4.6 Review the route against the specs. Check 401, 404, 403 with the exact message, and 423. Check 400 for too many ids and for an invalid id. Check 200 with no ids. Check the two lookup refusals, compared per kind against the held list. Read each branch. Record any gap as a fix in this group.

## 5. Page properties panel

- [x] 5.1 In `frontend/src/stores/editor.js`, add `watchers: null`, count it in `hasPendingChanges` only, and reset it in `settleChanges`. Verify with `cd frontend && npx oxlint`, which exits 0.
- [x] 5.2 In `frontend/src/stores/page.js`, add `watchers: null` beside `ownership` in the state and in each reset and load. Add `pageSaveWatchers`. Extend `pageSave` as design.md D9 says. Verify with `cd frontend && npx oxlint`, which exits 0.
- [x] 5.3 In `frontend/src/components/PagePropertiesDialog.vue`, add the section `refCardWatchers` and its `quickaccess` entry as design.md D9 says. Use named handlers. Put no two statements in one attribute. In `backend/locales/en.json`, add the eight `editor.props.watchers*` keys of design.md D10 next to `editor.props.signOff*`. Verify with `cd frontend && npm run build`, which exits 0.
- [x] 5.4 Read the section against the spec requirement The properties panel offers the watchers. Check the manager with lookup and the manager without a user lookup. Check the editor who cannot manage and suggest mode. Check a save that changes only the watchers. Record any gap as a fix in this group.

## 6. Documentation

- [x] 6.1 Update `.claude/rules/notifications.md` and `dev/specs/notifications.md` as design.md D11 says, including the two new `paths:` entries. Verify with `grep -n "pageAssignedWatchers" .claude/rules/notifications.md dev/specs/notifications.md`, which prints at least one line per file, and `grep -n "pageWatching.ts\|watching.ts" .claude/rules/notifications.md`, which prints the two path lines.

## 7. Local check set

- [x] 7.1 ts-typecheck: `cd backend && npm run typecheck`. Expected: exit 0 and no error line after the tsc banner.
- [x] 7.2 oxlint-backend: `cd backend && npx oxlint`. Expected: exit 0.
- [x] 7.3 oxlint-frontend: `cd frontend && npx oxlint`. Expected: exit 0.
- [x] 7.4 oxfmt-check: from the root, run `git diff --name-only --diff-filter=d HEAD -- '*.ts' '*.js' '*.mjs' '*.vue'` and `git ls-files --others --exclude-standard -- '*.ts' '*.js' '*.mjs' '*.vue'`, then `backend/node_modules/.bin/oxfmt --check <those files>`. Expected: exit 0. Skip the check if both commands print nothing. Never pass an untouched file.
- [x] 7.5 frontend-build: `cd frontend && npm run build`. Expected: exit 0.
- [x] 7.6 blocks-build: skipped. The change touches nothing under `blocks/`.
- [x] 7.7 schema-migration: `git diff --name-only HEAD -- backend/db/schema.ts` prints the file, then `git status --porcelain -- backend/db/migrations/` prints the new `_page-assigned-watchers` directory. Expected: the directory name does not end in `_scarlett`.
- [x] 7.8 locale-json: `node -e 'JSON.parse(require("fs").readFileSync("backend/locales/en.json","utf8"))'`. Expected: exit 0 and no output.
- [x] 7.9 secret-scan: `git grep -nE 'AKIA[0-9A-Z]{16}|BEGIN [A-Z ]*PRIVATE KEY' -- ':!package-lock.json'`. Expected: no output and exit 1.
- [x] 7.10 untracked-config: `git ls-files config.yml config.test.yml data-test build.json`. Expected: no output.
- [x] 7.11 openspec-validate: `openspec validate --all`. Expected: exit 0.

## 8. Delivery

- [x] 8.1 The user reviews the diff and commits it. Assumption: the check set alone is enough under working rule C, because the section reuses the Sign-off pickers. If the user asks for a throwaway instance, add its steps here before 8.2. Use the boot, check, and teardown steps of `.claude/skills/throwaway-instance/`. Run them in the dev container with Node.js 26.
- [ ] 8.2 user-run: `git push` of the branch `feat/greensight-visual`. Expected: the remote accepts the push.
