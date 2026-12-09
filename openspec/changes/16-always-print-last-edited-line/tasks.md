# Tasks

Run every command from the repository root `/Users/sviatoslavchetyrkin/greensight/wiki3` unless the command starts with `cd`. This change touches the frontend only. No code of this change exists in the working tree yet.

## 1. Confirm the facts

- [x] 1.1 Confirm that the backend filters nothing on the switches. Run `grep -rn "lastEditedBy\|showLastEditedBy" backend --include='*.ts' --exclude-dir=node_modules`. Pass: no hit in `backend/api/pages.ts`, and the only reading hit is `backend/mcp/tools/pages.ts`. If another hit filters `authorName` for the page fetch, stop and report, because the design D1 then fails.

## 2. Frontend

- [x] 2.1 In `frontend/src/components/PageHeader.vue`, remove `!siteStore.features.lastEditedBy` and `!pageStore.showLastEditedBy` from the computed value `printLastEditedBy`, and rewrite its comment as design D2 says. Check with `grep -n "lastEditedBy\|showLastEditedBy" frontend/src/components/PageHeader.vue`. Pass: no line names `features.lastEditedBy` or `pageStore.showLastEditedBy`.
- [x] 2.2 Check that `siteStore` is still used in the file. Run `grep -n "siteStore" frontend/src/components/PageHeader.vue`. Pass: at least one use remains (the QR code computed value).

## 3. Rule file

- [x] 3.1 In `.claude/rules/print.md`, rewrite the bullet that starts "The last-edited line follows the screen switches" as design D3 says. Check with `grep -n "follows the screen switches" .claude/rules/print.md`. Pass: no output, exit 1.

## 4. Local check set

Run in this order. A check whose tool is missing is advisory. A check whose target does not exist is skipped. Neither counts as passed.

- [x] 4.1 `oxlint-frontend`: `cd frontend && npx oxlint`. Expected exit 0.
- [x] 4.2 `oxfmt-check`: `backend/node_modules/.bin/oxfmt --check $( { git diff --name-only --diff-filter=d HEAD -- '*.ts' '*.js' '*.mjs' '*.vue'; git ls-files --others --exclude-standard -- '*.ts' '*.js' '*.mjs' '*.vue'; } )`. Expected exit 0. Skipped when both commands print nothing. Never pass an untouched file.
- [x] 4.3 `frontend-build`: `cd frontend && npm run build`. Expected exit 0.
- [x] 4.4 `ts-typecheck`: `cd backend && npm run typecheck`. Expected exit 0 with no error line after the tsc banner. It runs as a regression guard, though no backend file changes.
- [x] 4.5 `oxlint-backend`: skipped, because no backend file changes.
- [x] 4.6 `blocks-build`: skipped, because the change does not touch `blocks/`.
- [x] 4.7 `schema-migration`: skipped, because `git diff --name-only HEAD -- backend/db/schema.ts` prints nothing.
- [x] 4.8 `locale-json`: `node -e 'JSON.parse(require("fs").readFileSync("backend/locales/en.json","utf8"))'`. Expected exit 0 and no output.
- [x] 4.9 `secret-scan`: `git grep -nE 'AKIA[0-9A-Z]{16}|BEGIN [A-Z ]*PRIVATE KEY' -- ':!package-lock.json'`. Expected no output and exit 1.
- [x] 4.10 `untracked-config`: `git ls-files config.yml config.test.yml data-test build.json`. Expected no output.
- [x] 4.11 `openspec-validate`: `openspec validate --all`. Expected exit 0.
