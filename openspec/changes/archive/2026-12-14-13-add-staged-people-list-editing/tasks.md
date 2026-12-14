# Tasks

Run every command from the repository root unless the command starts with `cd`. This change applies after changes 08 and 11. Group 1 stops the work until both exist in the code.

## 1. Read the inputs

- [x] 1.1 Read `openspec/changes/08-add-assigned-and-group-watchers/design.md` section D9 and `openspec/changes/11-add-managed-pages/design.md` section D17. Read `.claude/rules/page-sign-off.md` and `frontend/CLAUDE.md`. Run `grep -n "refCardWatchers\|refCardManaged\|pageSaveWatchers\|pageSaveManagers" frontend/src/components/PagePropertiesDialog.vue frontend/src/stores/page.js`. Expect four or more lines. If it prints nothing, stop. Changes 08 and 11 are not applied, so this change waits.
- [x] 1.2 Read the real names that group 1 found. Any section id, store field, or save action with another name goes into the tasks below and into design.md. Write the real name before any edit.
- [x] 1.3 Run `git status --short`. Note any uncommitted work in `frontend/src/components/PagePropertiesDialog.vue`, `frontend/src/stores/page.js`, or `frontend/src/stores/editor.js`. Write what exists and what remains into the matching task below.
  - Note: on 2026-12-09 the three files held no uncommitted work. Changes 08 and 11 are committed, so every task below starts from the committed code.

## 2. The helper and the component

- [x] 2.1 Create `frontend/src/helpers/stagedList.js` with `stagedEntries`, `stagedCounts`, `undoRemoval`, and `removeEntry`, as design.md D2 says. Use es-toolkit subpath imports only. Format it with `backend/node_modules/.bin/oxfmt frontend/src/helpers/stagedList.js`.
- [x] 2.2 Create `frontend/src/components/StagedPeopleList.vue` as design.md D2 to D4 say. Use `w-chip`, `w-btn`, `w-select`, and Tailwind classes only. Add a header comment that names the props and the emits. Keep each template attribute to one statement and write named handlers.
- [x] 2.3 Read `frontend/src/components/shared/WSelect.vue` for the `display-value` prop with `multiple`. If a blank display value works, keep the design. If it does not, change the pickers to hold no value and emit the picked option. Record the result in design.md D3.
  - Note: a `WSelect` with `use-input` never reads `display-value`. The pickers drop `use-chips` instead. design.md D3 records the result.
- [x] 2.4 Give each row its accessible name, the live caption, and the focus move of design.md D8. Run `cd frontend && npx oxlint`. Expect exit 0.

## 3. The stores

- [x] 3.1 In `frontend/src/stores/editor.js`, add the getter `hasStagedPeople` and the action `discardStaged(kind)`, as design.md D4 says. Keep `hasPendingChanges` and `hasPendingPageChanges` as they are.
- [x] 3.2 In `frontend/src/stores/page.js`, remove the `editorStore.settleChanges()` call from `pageSaveSignOff`, and from `pageSaveWatchers` and `pageSaveManagers`. End each save action with `editorStore.discardStaged(kind)`. Run `grep -n "settleChanges" frontend/src/stores/page.js`. Expect no line inside the three save actions.
- [x] 3.3 In the same file, add `pageApplyStaged(kind)` as design.md D4 says. Run `cd frontend && npx oxlint`. Expect exit 0.
- [x] 3.4 Read `pageSave` once more. It calls `settleChanges` before the first list request, so the header Save needs no other change. Record that in the task notes.
  - Note: `pageSave` calls `settleChanges` before it sends the first list, and each save action then clears its own field. The header Save needs no other change.

## 4. The three sections adopt the component

- [x] 4.1 In `frontend/src/components/PagePropertiesDialog.vue`, replace the approver pickers and read-only chips of `refCardSignOff` with `StagedPeopleList`. Keep the mode toggle above it. Write the handlers `applyStagedSignOff` and `discardStagedSignOff`. Pass `otherChanged` for a pending mode that differs from the saved mode. Remove `removeSignOffUser` and `removeSignOffGroup` once nothing reads them.
- [x] 4.2 Do the same for `refCardWatchers` with `pageApplyStaged('watchers')`. Pass `otherChanged` as false.
- [x] 4.3 Do the same for `refCardManaged` with `pageApplyStaged('managers')`. Pass `otherChanged` from the switch. Keep the empty-list warning of change 11 and read it from the staged list.
- [x] 4.4 Keep the permission gates as they are: `mayManagePage` and the manager rule for the edit, `mayListUsers` and `mayListGroups` for the pickers. Add no permission name. Run `cd frontend && npx oxlint`. Expect exit 0.

## 5. The leave warning

- [x] 5.1 In `frontend/src/composables/editorBuffer.js`, change `confirmDiscardUnsaved` as design.md D6 says. Keep the title and the body strings.
- [x] 5.2 Read `frontend/src/pages/Index.vue` around `guardUnsavedEdits`. It needs no change. Record that in the task notes.
  - Note: `guardUnsavedEdits` returns the answer of `confirmDiscardUnsaved`, so it needs no change.

## 6. Locale strings

- [x] 6.1 Add the eleven keys of design.md D9 to `backend/locales/en.json`, next to `editor.props.signOff*`. Run `grep -rn "signOffRemoveApprover" frontend/src`. Remove `editor.props.signOffRemoveApprover` once that prints nothing.
- [x] 6.2 Run `grep -rn "editor.props.staged" frontend/src`. Expect every key of D9 in at least one line.

## 7. Documentation

- [x] 7.1 Add the bullet of design.md D10 to `.claude/rules/page-sign-off.md` and add `frontend/src/components/StagedPeopleList.vue` to its `paths:` list.
- [x] 7.2 Add the matching bullet to `.claude/rules/managed-pages.md` and to `.claude/rules/notifications.md`, as design.md D10 says.

## 8. Local check set

Run these in order. A check whose target does not exist is skipped. A check whose tool is missing is advisory.

- [x] 8.1 ts-typecheck: `cd backend && npm run typecheck`. Expect exit 0 and no error line after the `tsc` banner. The change touches no backend code, so this is a regression guard.
- [x] 8.2 oxlint-backend: `cd backend && npx oxlint`. Expect exit 0.
- [x] 8.3 oxlint-frontend: `cd frontend && npx oxlint`. Expect exit 0.
- [x] 8.4 oxfmt-check: build the file list with `git diff --name-only --diff-filter=d HEAD -- '*.ts' '*.js' '*.mjs' '*.vue'` and `git ls-files --others --exclude-standard -- '*.ts' '*.js' '*.mjs' '*.vue'`. Run `backend/node_modules/.bin/oxfmt --check <those files>` from the root. Expect exit 0. Both commands printing nothing skips the check. Never pass an untouched file.
- [x] 8.5 frontend-build: `cd frontend && npm run build`. Expect exit 0.
- [x] 8.6 blocks-build: skipped, because the change does not touch `blocks/`.
- [x] 8.7 schema-migration: skipped, because the change does not edit `backend/db/schema.ts`. Run `git diff --name-only HEAD -- backend/db/schema.ts`. Expect no output. A printed file belongs to change 08 or 11, and that change owns its migration.
- [x] 8.8 locale-json: `node -e 'JSON.parse(require("fs").readFileSync("backend/locales/en.json","utf8"))'`. Expect exit 0 and no output.
- [x] 8.9 secret-scan: `git grep -nE 'AKIA[0-9A-Z]{16}|BEGIN [A-Z ]*PRIVATE KEY' -- ':!package-lock.json'`. Expect no output and exit 1.
- [x] 8.10 untracked-config: `git ls-files config.yml config.test.yml data-test build.json`. Expect no output.
- [x] 8.11 `openspec-validate`: `openspec validate --all`. Expect exit 0.

## 9. Throwaway instance

This step is not user-run. It needs Node.js 26, so run it in the dev container. Follow `.claude/skills/throwaway-instance/SKILL.md`. Never touch the dev instance or its database.

- [x] 9.1 Boot: copy `config.yml` to `config.test.yml` with `port: 3010`, `db.db: wikitest`, and `dataPath: ./data-test`. Create the database `wikitest`. Run `cd frontend && npm run build`, then `CONFIG_FILE=config.test.yml node --no-experimental-webstorage backend` from the root. Wait for the listening line.
- [x] 9.2 Seed: script the API as the skill describes. Log in as the seeded admin and change the password. Create a page, two groups, and three users. Give one group a page rule with `read:pages` and `write:pages` on the site.
- [x] 9.3 Browser check on the Approvers section, with the screenshot method of the skill and a scratch `puppeteer-core` install. Expect these results. An added approver shows "new". A removed saved approver shows crossed out with "removing" and an Undo control. The caption reads "1 to add, 1 to remove. Not applied yet." Apply changes and Discard are disabled before any edit.
- [x] 9.4 Browser check of Apply and Discard. Apply sends one `PUT` to `…/sign-off` and no page `PATCH`. After it, the rows show no mark. Discard returns the saved rows. An add followed by a remove of the same entry clears the marks and disables both buttons.
- [x] 9.5 Browser check of a failure. Lock the page against edits through the API, then apply a staged edit. Expect the 423 message, the marks, and the staged edit unchanged.
- [x] 9.6 Browser check of the leave warning. Stage an edit and follow a sidebar link. Expect the unsaved-changes question. Close and reopen the panel with a staged edit and expect no question and the marks.
- [x] 9.7 Browser check of keyboard and dark mode. Tab to Undo and activate it with Enter. Expect focus to stay in the list. Repeat the staged display with the `body--dark` class and expect legible marks.
- [x] 9.8 Repeat 9.3 on the Watchers and Managed sections, which exist after changes 08 and 11. Expect the same behavior. Expect the managed switch to enable Apply changes with no entry counts in the caption.
  - Result on 2026-12-14: 9.1 to 9.8 passed in headless Chrome against the throwaway instance on port 3010. The page `c13/staged`, the groups "C13 Writers" and "C13 Reviewers", and three users were seeded. The writer group got `read:pages` and `write:pages` on the site.
  - 9.3 and 9.8: the approvers, watchers, and managers each showed "new", a crossed-out "removing" row with Undo, and the caption "1 to add, 1 to remove. Not applied yet." Apply changes and Discard were disabled before any edit. The managed switch alone enabled both buttons with no caption.
  - 9.4: Apply sent one `PUT …/sign-off` and no other write. The stored approvers matched. Discard sent nothing. An add and a remove of the same entry disabled both buttons.
  - 9.5: Apply on an edit-locked page got 423 and the notice "This page is locked and cannot be edited." The marks and the staged edit stayed.
  - 9.6: a sidebar link asked "Discard Unsaved Changes?". Cancel kept the staged edit, and Discard left the page and cleared it. Closing and reopening the panel asked nothing and kept the marks.
  - 9.7: one Tab from the groups picker reached Undo. Enter put the entry back, and focus moved to the list container. The dark screenshot showed legible marks.
  - No defect was found, so no code changed.
- [x] 9.9 Teardown: stop the backend through its own PID. Run `DROP DATABASE wikitest` with the `pg` module from `backend/node_modules`. Delete `config.test.yml`, `data-test/`, and the scratch directory. Run `git ls-files config.test.yml data-test`. Expect no output.

## 10. Delivery

- [x] 10.1 The user reviews the diff and commits it.
- [x] 10.2 user-run: `git push` of the branch `feat/greensight-visual`. Expect the remote to accept the push.
  On 2026-12-14 the user pushed the branch and asked for the archive.
