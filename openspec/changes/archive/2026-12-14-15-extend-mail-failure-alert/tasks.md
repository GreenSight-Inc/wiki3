# Tasks

## 1. Open questions

- [x] 1.1 Ask the user the two open questions in design.md: whether a failed admin welcome mail raises the banner, and whether the command line reset notice counts. Record each answer in design.md and proposal.md. Verify: `grep -n "^- Open:" openspec/changes/15-extend-mail-failure-alert/design.md` prints nothing once both are answered.

## 2. Backend

- [x] 2.1 Read `backend/node_modules/nodemailer/dist/esm/errors.js` and `xoauth2/index.js`. Confirm that a failed `provisionCallback` ends a send with the code `EOAUTH2` or `EAUTH`. Adjust the reason table of design.md D3 if it differs. Verify: `grep -n "EOAUTH2\|EREQUIRETLS" backend/node_modules/nodemailer/dist/esm/errors.js` prints both constants.
- [x] 2.2 Create `backend/models/mailFailures.ts` with `reasonOf`, `countMailFailure`, `countMailNotConfigured`, `readMailFailureCounts`, and `clearMailFailures`. The count functions run the one upsert of design.md D1 on `WIKI.db`, on the settings row with the key `mailFailure`, and skip a count within one second of the last for the same template and kind in the process. They catch their own error, log one warning line without an address, and never throw. The row is never read through `WIKI.config` and never saved with `saveToDb`. Verify: `cd backend && npm run typecheck` prints no error line.
- [x] 2.3 In `backend/models/mail.ts`, add the three timeout constants and pass them to `createTransport`. Add `UNCOUNTED_TEMPLATES`. Call `countMailNotConfigured` in the guard of `send()`. Wrap `sendMail` so the catch calls `countMailFailure` and rethrows the same error. Skip both calls for the three uncounted templates. Verify: `grep -n "connectionTimeout\|greetingTimeout\|socketTimeout" backend/models/mail.ts` prints three lines.
- [x] 2.4 In `backend/models/users.ts`, call `countMailNotConfigured('welcome')` where registration is refused for lack of mail. Call `countMailNotConfigured('resetPwd')` where the password reset request is refused. Leave the optional welcome mail alone. Verify: `grep -n "countMailNotConfigured" backend/models/users.ts` prints two call lines.
- [x] 2.5 In `backend/models/notifications.ts`, add `alertSince()`. Change `mailAlert()` to return `{ failedCount, dismissedAt, notificationCount, otherMailCount, notConfiguredCount }`, with each count of other mail shown only when its `lastAt` is at or after `since`. Change `dismissMailAlert()` to call `clearMailFailures()` after it saves the time, and to restore the earlier time and return false when the clear fails. Leave `failedSinceCondition` and `status()` unchanged. Verify: `cd backend && npm run typecheck` prints no error line.
- [x] 2.6 In `backend/api/schemas/notifications.ts`, add `notificationCount`, `otherMailCount`, and `notConfiguredCount` (integers) to `NotificationMailAlert`. Reword the `failedCount` text as the sum. In `backend/api/notifications.ts`, update the summary and description text of the two routes. Keep `config.permissions: ['manage:system']` and add no `config.scope`. Verify: `grep -n "notConfiguredCount" backend/api/schemas/notifications.ts` prints one line.
- [x] 2.7 In `backend/locales/en.json`, add the six keys of design.md D11 and remove `admin.notifications.mailAlert.message`. Keep the uncommitted keys of other changes as they are. Verify: `node -e 'JSON.parse(require("fs").readFileSync("backend/locales/en.json","utf8"))'` prints nothing and exits 0.
- [x] 2.8 Update the banner bullet of `.claude/rules/notifications.md`: three sources, one `alertSince`, the settings row `mailFailure`, the atomic upsert, and the clear on dismissal. Update `.claude/rules/emails.md`: what `send()` counts, the uncounted templates, the time limits, and the rule that no error text is stored. Add `backend/models/mailFailures.ts` and `backend/models/mail.ts` to the `paths:` list of the first file if missing. Update `dev/specs/notifications.md` section 12.2. Verify: `grep -n "mailFailure" .claude/rules/notifications.md .claude/rules/emails.md dev/specs/notifications.md` prints at least three lines.

## 3. Frontend

- [x] 3.1 In `frontend/src/components/MailAlertBanner.vue`, hold the three counts in the state and build one line for each count above zero. Show the `hint` line and the `openMail` button when `otherMailCount` or `notConfiguredCount` is above zero. Show the `openSettings` button when `notificationCount` is above zero. Use a named handler for the buttons. Verify: `cd frontend && npx oxlint` exits 0.

## 4. Local checks

Run each from the repository root. Run every check before the first user-run step.

- [x] 4.1 ts-typecheck: `cd backend && npm run typecheck`. Expected: exit 0 and no error line after the `tsc` banner.
- [x] 4.2 oxlint-backend: `cd backend && npx oxlint`. Expected: exit 0.
- [x] 4.3 oxlint-frontend: `cd frontend && npx oxlint`. Expected: exit 0.
- [x] 4.4 oxfmt-check: `backend/node_modules/.bin/oxfmt --check $(git diff --name-only --diff-filter=d HEAD -- '*.ts' '*.js' '*.mjs' '*.vue') $(git ls-files --others --exclude-standard -- '*.ts' '*.js' '*.mjs' '*.vue')`. Expected: exit 0. Skip the check when both commands print nothing. Report a file from another change as outside this change and never reformat it.
- [x] 4.5 frontend-build: `cd frontend && npm run build`. Expected: exit 0.
- [x] 4.6 blocks-build: skipped, because the change does not touch `blocks/`.
- [x] 4.7 schema-migration: skipped, because the change adds no migration. Verify: `git diff --name-only HEAD -- backend/db/schema.ts` prints nothing for this change.
- [x] 4.8 locale-json: `node -e 'JSON.parse(require("fs").readFileSync("backend/locales/en.json","utf8"))'`. Expected: exit 0 and no output.
- [x] 4.9 secret-scan: `git grep -nE 'AKIA[0-9A-Z]{16}|BEGIN [A-Z ]*PRIVATE KEY' -- ':!package-lock.json'`. Expected: no output and exit 1.
- [x] 4.10 untracked-config: `git ls-files config.yml config.test.yml data-test build.json`. Expected: no output.
- [x] 4.11 openspec-validate: `openspec validate --all`. Expected: exit 0.

## 5. Throwaway instance

This test needs Node.js 26, so it runs in the dev container. It is not a user-run step. Follow the `throwaway-instance` skill and never touch the dev instance or its database.

- [x] 5.1 Boot: copy `config.yml` to `config.test.yml` with `port: 3010`, `db.db: wikitest`, and `dataPath: ./data-test`. Create the database `wikitest` with `pg` from `backend/node_modules`. From the repository root run `CONFIG_FILE=config.test.yml node --no-experimental-webstorage backend`. Verify: the log prints the listening line on port 3010 within about 25 seconds, and no migration for this change exists.
- [x] 5.2 Check the upgrade: sign in as the seeded admin and script `GET /_api/system/notifications/mail-alert`. Expected: `failedCount` 0 and the three parts 0.
- [x] 5.3 Check not configured: with mail unset, script a password reset request on a strategy that allows it. Expected: the request fails as before and the route answers `notConfiguredCount` 1. Repeat the request ten times in one second. Expected: `notConfiguredCount` stays 1. Wait over a second and repeat. Expected: it reads 2.
- [x] 5.4 Check the time limits: set the mail host through the API, first to a closed port on 127.0.0.1. Then set it to a scratch `node` server that accepts and never writes. Send a password reset request each time. Expected: the first fails fast and the second fails after about 15 seconds, and each adds 1 to `otherMailCount`. Read the row `mailFailure` of the `settings` table in `wikitest`. Expect `lastReason` `connection` then `timeout`, and no address and no error text in the value.
- [x] 5.5 Check the test mail: call `POST /_api/mail/test` against the silent server. Expected: it answers 400 with the timeout text within about 20 seconds and `otherMailCount` does not grow. Dismiss the alert and expect the `mailFailure` row to be gone and every count 0.
- [x] 5.6 Check the banner: insert three failed `notifications` rows with `emailState = 'failed'` and `updatedAt = now()`. Open a page as the administrator in the installed Chrome headless. Screenshot it in light mode, in dark mode, and at 390 px width, into a scratch directory. Expected: one red banner with a line for each part above zero, the hint, and the buttons, with the page view intact below. Click Dismiss and reload. Expected: no banner and every count 0. Sign in as a user without `manage:system`. Expected: no banner and no request to the route.

Result on 2026-12-14, on the throwaway instance on port 3010:

- 5.2: no mail had failed on the instance, so every count read 0 and the `mailFailure` row did not exist.
- 5.3: the counts read 1, then 1 after ten requests in 12 milliseconds, then 2 after 1.3 seconds.
- 5.4: the closed port failed in 13 milliseconds with the reason `connection`. The silent server failed after 15.0 seconds with the reason `timeout`. The row held no address and no error text.
- 5.5: the test mail answered 400 "Greeting never received" after 15.0 seconds. The count did not change. The dismissal deleted the row.
- 5.6: at 390 pixels the three buttons squeezed the lines to one word each. The fix is the new `stackNarrow` prop of `WBanner.vue`, set by `MailAlertBanner.vue`. After the fix, light, dark and 390 pixels passed.
- Extra: a failed admin welcome mail raised `otherMailCount`. A failed command line reset notice counted. The command line case with no mail setup did not count.
- Extra: a dismissal whose delete failed answered 500, kept the earlier dismissal time and the row, and wrote no audit entry.
- Extra: a part aged to 25 hours read 0 and restarted at 1 on the next failure.

- [x] 5.7 Teardown: kill your own process, matched on `CONFIG_FILE` and not on the name. Stop the scratch `node` server. Run `DROP DATABASE wikitest`. Delete `config.test.yml` and `data-test/`. Verify: `git ls-files --others --exclude-standard config.test.yml data-test` prints nothing.

## 6. Hand-off

- [x] 6.1 user-run: after the user asks for a commit and it exists, run `git push origin feat/greensight-visual`. Expected: the push succeeds. The deployment of the wiki is a question for the `greensight-wiki` repository and not a task here.
  On 2026-12-14 the user pushed the branch and asked for the archive.
