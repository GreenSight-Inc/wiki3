# Tasks

Run every command from the repository root unless the command says `cd`. On 2026-12-08 no uncommitted code overlapped this change, and no code of this change exists yet. The change is not conditional, so it has no data gate. The change adds no stored shape, so it has no migration and no `db-generate` step.

Each group from 2 to 4 ends with a build or a lint run that proves the group alone. Group 5 runs the full local check set. Group 6 runs the throwaway instance. A check whose tool is missing is advisory. A check whose target does not exist is skipped. Neither counts as passed.

Assumption: changes 08 to 11 merge first. Change 11 adds `viewer.canPublish`, the managed hand-off from `pageEdit` to `pageSuggest`, and the wider `hasOpenSuggestion`. Rebase on them before group 2. If change 11 is not merged, stop and report, since the gate reads its names.

## 1. Read before writing

- [x] 1.1 Read `frontend/src/composables/loading.js`. Record whether a `loading.hide()` followed by a `loading.show()` inside one `pageEdit` call works. Design.md D6 assumes it does. Check with `grep -n "hide\|show" frontend/src/composables/loading.js`, which prints both functions.
- [x] 1.2 Read `pageEdit` and `pageSuggest` in `frontend/src/stores/page.js` as change 11 left them. Check with `grep -n "async pageEdit\|async pageSuggest\|canPublish" frontend/src/stores/page.js`, which prints the two actions and at least one `canPublish` line.

## 2. The gate in the page store

- [x] 2.1 In `frontend/src/stores/page.js`, add the getter `openSuggestionEntries` as design.md D3 says. It reads `pendingSubmissions`, `hasOpenSuggestion`, and the signed-in user id from `useUserStore`. It adds no request. Check with `grep -n "openSuggestionEntries" frontend/src/stores/page.js`, which prints one line.
- [x] 2.2 Add the action `pageOpenSuggestionsGate(mode)` as design.md D2 and D4 say. It answers `proceed` with no dialog for a page with `isManaged` false, for an empty list, and for suggest mode with own entries only. Otherwise it opens `OpenSuggestionsDialog` through `dialog()` and returns the decision. It pushes `/_inbox/review/<id>` with `query: { from: 'page' }` for `review`. It throws `ERR_OPEN_SUGGESTIONS_LEFT` after that push and `ERR_OPEN_SUGGESTIONS_BACK` for a back, a cancel, or a dismiss. It hides the loading overlay while the dialog is open and shows it again after `proceed`, as task 1.1 decided. Check with `cd frontend && npx oxlint`, which exits 0.
- [x] 2.3 In `pageEdit`, call the gate with `'edit'` after the edit lock refusal and before the editor `$patch`. Handle `continue` by calling `this.pageSuggest({ skipGate: true })` and returning. Keep the hand-off of change 11 ahead of this call, so a non-publisher meets one gate only. Check with `grep -n "pageOpenSuggestionsGate" frontend/src/stores/page.js`, which prints two lines, one in each action.
- [x] 2.4 In `pageSuggest`, add the option `{ skipGate = false }`. Call the gate with `'suggest'` after the `canSubmit` answer and the edit lock refusal, and before the `$patch` of `content`. Check with `grep -n "skipGate" frontend/src/stores/page.js`, which prints at least two lines.

## 3. The dialog

- [x] 3.1 Create `frontend/src/components/OpenSuggestionsDialog.vue` as design.md D5 says. Copy the shell of `SuggestionGuestDialog.vue`, with `useDialogComponent()` and `dialogComponentEmits`. Use named handlers only. Use existing `W*` components and Tailwind palette classes with their dark twins. Add no stylesheet rule. Check with `cd frontend && npx oxlint`, which exits 0.
- [x] 3.2 Format the date with `userStore.formatDateTime(t, createdAt)`. Reuse `inbox.reviewUnknownAuthor`, `inbox.reviewStale`, `inbox.reviewGuest`, and `common.actions.continueSuggestion`. Check with `grep -c "openSuggestions\.\|inbox.review\|continueSuggestion" frontend/src/components/OpenSuggestionsDialog.vue`, which prints 8 or more.
- [x] 3.3 Add the nine locale keys of design.md section Locale keys to `backend/locales/en.json`, in the `editor` block next to `editor.editLocked`. Use the English strings of that table. Check with `node -e 'JSON.parse(require("fs").readFileSync("backend/locales/en.json","utf8"))'`, which exits 0 with no output.
- [x] 3.4 Check every `t()` key in the new component against `backend/locales/en.json`. Check with `grep -o "t(\`[a-zA-Z.]*\`\|t('[a-zA-Z.]*'" frontend/src/components/OpenSuggestionsDialog.vue`, and look up each key with `grep -c '"<key>"' backend/locales/en.json`. Each key prints 1.
- [x] 3.5 Fixes from task 6.4 and the review notes, on 2026-12-14. On a phone, the stale badge sits by the author name, since beside the Review button it squeezed the name and the date into a narrow column. The side badge stays on wider screens. The reader's own entry shows no Review button. "Go back" in `Index.vue` returns to `pageStore.editorExitPath`, so the locale of a `?locale=` query is kept. Check with `cd frontend && npx oxlint && npm run build`, which exits 0.

## 4. The callers

- [x] 4.1 In `frontend/src/pages/Index.vue`, in the catch block of the `/_edit` branch, handle the two codes of design.md D6. For `ERR_OPEN_SUGGESTIONS_BACK`, close the editor, send no notification, and `router.replace` to the page address. For `ERR_OPEN_SUGGESTIONS_LEFT`, close the editor and do nothing else. Keep the other branches. Check with `cd frontend && npx oxlint`, which exits 0.
- [x] 4.2 In `frontend/src/components/PageHeader.vue`, in `suggestEdits`, end quietly on both codes. Check with `grep -n "ERR_OPEN_SUGGESTIONS" frontend/src/components/PageHeader.vue frontend/src/pages/Index.vue`, which prints a line for each code in `Index.vue` and in `PageHeader.vue`.
- [x] 4.3 Run `cd frontend && npm run build`. It exits 0.
- [x] 4.4 Search for any further caller of `pageEdit` or `pageSuggest`. Check with `grep -rn "pageEdit(\|pageSuggest(" frontend/src --include='*.vue' --include='*.js'`. Expect only the store, `Index.vue`, and `PageHeader.vue`. A new caller meets the gate through the store, so add no code for it. Record it in the delivery notes.
- [x] 4.5 Add one bullet to `.claude/rules/managed-pages.md`, as design.md section Files by workspace says. Skip this task and say so, unless change 11 created that file. Check with `grep -n "pageOpenSuggestionsGate" .claude/rules/managed-pages.md`, which prints one line, or skip.

## 5. Local check set

- [x] 5.1 `ts-typecheck`: `cd backend && npm run typecheck`. Expected: exit 0 and no error line after the tsc banner. The change touches no backend code, so this is a regression run.
- [x] 5.2 `oxlint-backend`: `cd backend && npx oxlint`. Expected: exit 0.
- [x] 5.3 `oxlint-frontend`: `cd frontend && npx oxlint`. Expected: exit 0.
- [x] 5.4 `oxfmt-check`: from the root, run `git diff --name-only --diff-filter=d HEAD -- '*.ts' '*.js' '*.mjs' '*.vue'` and `git ls-files --others --exclude-standard -- '*.ts' '*.js' '*.mjs' '*.vue'`, then `backend/node_modules/.bin/oxfmt --check <those files>`. Expected: exit 0. If both commands print nothing, skip the check. Never pass an untouched file.
- [x] 5.5 `frontend-build`: `cd frontend && npm run build`. Expected: exit 0.
- [x] 5.6 `blocks-build`: skipped. The change touches nothing under `blocks/`.
- [x] 5.7 `schema-migration`: skipped. `git diff --name-only HEAD -- backend/db/schema.ts` prints nothing, so no migration is due. If it prints the file, stop and report.
- [x] 5.8 `locale-json`: `node -e 'JSON.parse(require("fs").readFileSync("backend/locales/en.json","utf8"))'`. Expected: exit 0 and no output.
- [x] 5.9 `secret-scan`: `git grep -nE 'AKIA[0-9A-Z]{16}|BEGIN [A-Z ]*PRIVATE KEY' -- ':!package-lock.json'`. Expected: no output and exit 1.
- [x] 5.10 `untracked-config`: `git ls-files config.yml config.test.yml data-test build.json`. Expected: no output.
- [x] 5.11 `openspec-validate`: `openspec validate --all`. Expected: exit 0.

## 6. Throwaway instance

Run in the dev container with Node.js 26, never against the dev instance or its database. Follow `.claude/skills/throwaway-instance/SKILL.md`. This group is not user-run.

- [x] 6.1 Boot: copy `config.yml` to `config.test.yml` with `port: 3010`, `db.db: wikitest`, and `dataPath: ./data-test`. Create the database `wikitest` with `pg` from `backend/node_modules`. Run `CONFIG_FILE=config.test.yml node --no-experimental-webstorage backend` from the root. Check with `curl -s http://localhost:3010/_api/bootstrap`, which prints JSON with a site id.
- [x] 6.2 Check the API: script steps 1 to 3 of design.md section Verification against `http://localhost:3010/_api`, with the login of the skill. Each step prints the expected status code and field.
- [x] 6.3 Check the browser: run steps 4 to 7 of design.md section Verification with `puppeteer-core` from a scratch directory. Each step prints what it saw: the dialog, the editor, the review screen, or neither.
- [x] 6.4 Take the three screenshots of step 8, in the light and the dark theme. Read each screenshot. Record any visible fault as a fix in group 3 and repeat this task.

Result on 2026-12-14, on the instance at port 3010 with Node.js 26. The scripts are in the scratchpad folder `c12`.

- 6.2: steps 1 to 3 pass. Both suggestions answer 200. The reviewer gets one `pendingSubmissions` entry by "Arno Author" on `c12/managed`. The author and the writer get an empty list.
- 6.3: steps 4 to 7 pass, 13 checks. The dialog shows for the Edit button, the edit address, and the File Manager. "Go back" leaves no edit address. "Review" opens `/_inbox/review/<id>?from=page`. No dialog appears on `c12/ordinary`, for the author, or for the writer.
- 6.4: six screenshots read, light and dark. The phone view squeezed a stale entry. Task 3.5 fixed it, and the retake reads correctly.
- Review note (a) was real: the own entry offered "Review". Fixed in task 3.5 and retested on `c12/own`.
- Review note (b) was real by reading the code: "Go back" replaced the address with an unprefixed path. The site has one locale, so the browser run cannot show it. Fixed in task 3.5.

- [x] 6.5 Teardown: kill the instance by its PID, matched by `CONFIG_FILE` in its environment. Run `DROP DATABASE wikitest` with `pg`. Delete `config.test.yml` and `data-test/`. Check with `git status --porcelain -- config.test.yml data-test`, which prints nothing.

## 7. Delivery

- [x] 7.1 The user reviews the diff and commits it.
- [x] 7.2 user-run: `git push` of the branch `feat/greensight-visual`. Expected: the remote accepts the push.
  On 2026-12-14 the user pushed the branch and asked for the archive.
