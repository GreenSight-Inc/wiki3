# Tasks

## 1. Decision gate

- [x] 1.1 user-run: on the legacy wiki host, against the wiki database, run the read-only queries `SELECT count(*) FILTER (WHERE "watchNotifyDelayMins" IS NOT NULL) AS pages_with_delay, min("watchNotifyDelayMins") AS smallest, max("watchNotifyDelayMins") AS largest FROM pages;` and `SELECT "watchNotifyDelayMins", count(*) FROM pages WHERE "watchNotifyDelayMins" IS NOT NULL GROUP BY 1 ORDER BY 1;` and `SELECT value->'watchNotifyDelayDefault' FROM settings WHERE key = 'workflow';`. Report the output. Expected: three result sets, and no write.
- [x] 1.2 The user decides go or no-go and confirms or changes the defaults in design.md section Open Questions. If `pages_with_delay` is 0, the user can drop the change. If `largest` is above 60, the user decides the cap. Verify: the answers are written into design.md section Open Questions and proposal.md section Open Questions before task 2.1 starts.

## 2. Stored shape and migration

- [x] 2.1 In `backend/db/schema.ts`, add `notifyDelay: varchar({ length: 8 })` to `pages` after `isTemplate`, with the doc comment of design.md D7. Verify: `cd backend && npm run typecheck` exits 0.
- [x] 2.2 Run `cd backend && npm run db-generate -- --name=page-notify-delay`. Verify: `git status --porcelain -- backend/db/migrations/` prints one new directory that ends in `_page-notify-delay`. Its timestamp sorts after the newest existing directory, which was `20261204230233_unique-folder-paths` on 2026-12-08.
- [x] 2.3 Read the generated `migration.sql`. Verify: it holds one `ALTER TABLE "pages" ADD COLUMN "notifyDelay" varchar(8)` and no other statement.

## 3. Fan-out

- [x] 3.1 In `backend/models/notifications.ts`, add the exported `isValidEmailDelay(value)` of design.md D6 and make `validate()` call it, with the same error text as today. Verify: `cd backend && npm run typecheck` exits 0.
- [x] 3.2 In `backend/notifications/types.ts`, add the optional flag `usesPageEmailDelay` to `NotificationCategory` with a doc comment. In `backend/notifications/categories/watchedPage.ts`, set it to true. Verify: `cd backend && npm run typecheck` exits 0 and `git grep -n 'usesPageEmailDelay' -- backend` prints the type and exactly one category.
- [x] 3.3 In `backend/notifications/fanout.ts`, apply design.md D3 and D4: read `pages.notifyDelay` once per event in `processEvent` for an event with a flagged category, pass the seconds to `deliverBatch`, extend `emailAfterFor(ctx, pageDelaySeconds?)`, add `RunContext.earliestEmailAfter`, and queue `sendNotificationMail` for it in `dispatchPending`. Update the doc comment of `emailAfterFor`. Verify: `cd backend && npm run typecheck` exits 0 and `git grep -n 'emailAfterFor' -- backend/notifications` prints only the definition and calls that go through it.
- [x] 3.4 Read the changed `deliverBatch` and the insert. Verify by reading that the `onConflictDoUpdate` block is unchanged, that a category without the flag still gets the instance delay, and that a page row that is missing gives the instance delay. Record the result in the delivery report.

## 4. Page model, API, and history

- [x] 4.1 In `backend/models/pages.ts`, add `notifyDelay` to the page type and the row mapper, and to the create and patch inputs. Add `notifyDelayFor` beside `templateFlagFor`. Call it in `createPage` and `updatePage`, and answer 400 with the text of `editor.props.notifyDelayInvalid` when `isValidEmailDelay` fails. Verify: `cd backend && npm run typecheck` exits 0.
- [x] 4.2 In `backend/models/pageHistory.ts`, add `notifyDelay` to `EXCLUDED_FROM_META` with a comment, beside `isTemplate`. Verify: `git grep -n "'notifyDelay'" -- backend/models/pageHistory.ts` prints one line.
- [x] 4.3 In `backend/api/schemas/page.ts`, add `notifyDelay` to the input schema and `notifyDelay` and `notifyDelayDefault` to the answer schema, as design.md D8 says. Verify: `cd backend && npm run typecheck` exits 0.
- [x] 4.4 In `backend/api/pages.ts`, set both answer fields from `mayOnPage(req, 'manage:pages', page)` and null otherwise. Verify: `cd backend && npm run typecheck` exits 0 and `cd backend && npx oxlint` exits 0.
- [x] 4.5 Search for storage code that exports every page column. Verify: `git grep -n 'notifyDelay' -- backend` prints no line under a storage directory or a storage model. If it does, stop and ask the user.

## 5. Page properties panel

- [x] 5.1 In `frontend/src/stores/page.js`, add `notifyDelay` to `SAVED_PAGE_FIELDS`, `notifyDelay: null` to the state beside `isTemplate`, and the default to the new-page path. Do not add it to `DUPLICATED_PAGE_PROPS` or `TEMPLATE_PAGE_PROPS`. Verify: `cd frontend && npx oxlint` exits 0.
- [x] 5.2 In `frontend/src/components/PagePropertiesDialog.vue`, add the field of design.md D9 to the Visibility card under the template toggle, with `v-if="mayManagePage"`. Verify: `cd frontend && npm run build` exits 0.
- [x] 5.3 In `backend/locales/en.json`, add the four `editor.props.notifyDelay*` keys of design.md D10 next to `editor.props.isTemplate`, and add the sentence to `admin.notifications.emailDelayHint`. Verify: `node -e 'JSON.parse(require("fs").readFileSync("backend/locales/en.json","utf8"))'` exits 0 with no output.

## 6. Documentation

- [x] 6.1 In `.claude/rules/notifications.md`, add the bullet of design.md D14. In `dev/specs/notifications.md`, add the paragraph to section 10.2 and the page override to the `notifications.emailDelay` row. Verify: `git grep -n 'usesPageEmailDelay' -- .claude/rules/notifications.md dev/specs/notifications.md` prints at least one line per file.

## 7. Local check set

- [x] 7.1 ts-typecheck: `cd backend && npm run typecheck`. Expected: exit 0 and no error line after the tsc banner.
- [x] 7.2 oxlint-backend: `cd backend && npx oxlint`. Expected: exit 0.
- [x] 7.3 oxlint-frontend: `cd frontend && npx oxlint`. Expected: exit 0.
- [x] 7.4 oxfmt-check: from the root, `backend/node_modules/.bin/oxfmt --check $(git diff --name-only --diff-filter=d HEAD -- '*.ts' '*.js' '*.mjs' '*.vue') $(git ls-files --others --exclude-standard -- '*.ts' '*.js' '*.mjs' '*.vue')`. Expected: exit 0. Skipped when both commands print nothing. Never pass an untouched file.
- [x] 7.5 frontend-build: `cd frontend && npm run build`. Expected: exit 0.
- [x] 7.6 blocks-build: skipped. The change touches nothing under `blocks/`.
- [x] 7.7 schema-migration: `git diff --name-only HEAD -- backend/db/schema.ts` prints the file, then `git status --porcelain -- backend/db/migrations/` prints the new `_page-notify-delay` directory. Expected: the name does not end in `_scarlett`.
- [x] 7.8 locale-json: `node -e 'JSON.parse(require("fs").readFileSync("backend/locales/en.json","utf8"))'`. Expected: exit 0 and no output.
- [x] 7.9 secret-scan: `git grep -nE 'AKIA[0-9A-Z]{16}|BEGIN [A-Z ]*PRIVATE KEY' -- ':!package-lock.json'`. Expected: no output and exit 1.
- [x] 7.10 untracked-config: `git ls-files config.yml config.test.yml data-test build.json`. Expected: no output.
- [x] 7.11 openspec-validate: `openspec validate --all`. Expected: exit 0.

## 8. Delivery

- [ ] 8.1 The user reviews the diff and commits it. Assumption: the check set alone is enough under working rule C (design.md D12). If the user asks for a throwaway instance, add the boot, check, and teardown steps of `.claude/skills/throwaway-instance/` here before 8.2. That test needs Node.js 26 and so the dev container.
- [ ] 8.2 user-run: `git push` of the branch `feat/greensight-visual`. Expected: the remote accepts the push.
- [ ] 8.3 user-run: after the cutover, on the deployed Wiki.js 3, a page manager sets the delay of a page that had a legacy value, in Page Properties under Visibility. Expected: the field shows the value and the next watcher email for that page follows it.
