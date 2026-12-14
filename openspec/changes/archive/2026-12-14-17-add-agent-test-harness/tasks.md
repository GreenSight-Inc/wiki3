# Tasks

Nothing of this change exists in the tree at `c28d44a0`. The source material is in `tmp/e2e-scripts/c10` to `c15`, which Git ignores. Read it, and copy no password, absolute path, or browser path from it.

Every command runs from the repository root. The `cd` in a command applies to that command only. `COMPOSE` below stands for `docker compose -p wiki3-e2e -f dev/e2e/compose.yml`. Write it out in full in every command you run.

The order is the skeleton and the stack files, then the user prerequisites, then the start and the smoke check. Mail and the seed come next, then the check files, then the rules and the skill. The check files come after the seed, because none passes without the fixture and Mailpit. See design.md, D16. The group 2 of user prerequisites follows the rule of design.md, D17: the stack image cannot be built before its Dockerfile exists.

## 1. Suite skeleton and stack files

- [x] 1.1 Create `.node-version` at the root with the single line `26.15.0`. Expected: `cat .node-version` prints `26.15.0`.
- [x] 1.2 Create `dev/e2e/package.json` as in design.md D1: `"private": true`, `"type": "module"`, `"engines": { "node": ">=22.12" }`, and the exact versions `puppeteer-core` 26.1.0 and `pg` 8.23.1. Add the scripts `test` (`node bin/run.mjs`) and `test:unit` (`node --test unit/`). Run `cd dev/e2e && npm install`. Expected: `dev/e2e/package-lock.json` exists, and `git diff --name-only -- backend/package.json frontend/package.json blocks/package.json` prints nothing.
- [x] 1.3 Create `dev/e2e/.gitignore` with `out/`, and `dev/e2e/.oxlintrc.json` with the node env. Expected: `git check-ignore dev/e2e/out/x dev/e2e/node_modules/x` prints both paths.
- [x] 1.4 Write `dev/e2e/stack/Dockerfile` as in design.md D5, `dev/e2e/stack/entry.mjs` as in design.md D6, `dev/e2e/stack/silent.mjs` as in design.md D9, and `dev/e2e/stack/wiki.yml` as in design.md D4. Expected: `grep -n "^FROM" dev/e2e/stack/Dockerfile` prints `FROM node:26.15.0-trixie`, and `wiki.yml` holds no password value.
- [x] 1.5 Write `dev/e2e/compose.yml` with the five services, the two profiles, the volumes, and the health checks of design.md D4. Expected: `docker compose -p wiki3-e2e -f dev/e2e/compose.yml --profile source --profile release config --quiet` exits 0.
- [x] 1.6 Write `dev/e2e/unit/compose.test.mjs`. It reads the output of `docker compose ... config --format json`. It asserts the project name `wiki3-e2e`, no `container_name`, only the published ports `127.0.0.1:3010` and `127.0.0.1:8125`, and no `latest` or bare major tag. It also asserts that the `FROM` tag matches `.node-version`. Expected: `cd dev/e2e && npm run test:unit` exits 0.
- [x] 1.7 Write `dev/e2e/lib/target.mjs` with the guards of design.md D10 and `dev/e2e/unit/target.test.mjs`. It covers a refusal of port 3000, a remote host, database port 5433, the host `wiki3-db`, and SQL on the laptop target. Expected: `cd dev/e2e && npm run test:unit` exits 0.
- [x] 1.8 Lint and format. Expected: `backend/node_modules/.bin/oxlint -c dev/e2e/.oxlintrc.json dev/e2e` exits 0. `backend/node_modules/.bin/oxfmt --check $(git ls-files --others --exclude-standard -- 'dev/e2e/*.mjs')` exits 0.

## 2. User prerequisites

- [x] 2.1 user-run: `docker pull node:26.15.0-trixie`. Expected: `docker image inspect node:26.15.0-trixie --format '{{.Id}}'` prints an id.
- [x] 2.2 user-run: `docker pull axllent/mailpit:v1.34.1`. Expected: `docker image inspect axllent/mailpit:v1.34.1 --format '{{.Id}}'` prints an id.
- [x] 2.3 user-run: `docker compose -p wiki3-e2e -f dev/e2e/compose.yml --profile source build wiki`. Expected: `docker image inspect wiki3-e2e/node:26.15.0 --format '{{index .Config.Labels "wiki3.e2e.stack-version"}}'` prints `1`.

## 3. Stack start, login, and smoke check

- [x] 3.1 Write `dev/e2e/lib/stack.mjs` with the preflight, the volume creation, the start, the stop, and the SQL helper of design.md D4 and D6. Write `dev/e2e/lib/state.mjs` and `dev/e2e/lib/wait.mjs`. Expected: `grep -rn "docker pull\|compose.* build\|--pull always" dev/e2e/lib dev/e2e/bin` prints nothing.
- [x] 3.2 Write `dev/e2e/lib/api.mjs` with the login of design.md D12, and `dev/e2e/lib/browser.mjs` with the browser lookup and print helpers of design.md D13. Expected: `grep -rn "Usertest-\|Wikitest-" dev/e2e` prints nothing.
- [x] 3.3 Write `dev/e2e/bin/up.mjs`, `dev/e2e/bin/down.mjs`, and `dev/e2e/bin/run.mjs` with the flow, the exit codes, and the `E2E-RESULT` line of design.md D3. Write `dev/e2e/checks/00-smoke.test.mjs` with the bootstrap, the admin login, and one screenshot. Expected: `cd frontend && npm run build` and `cd blocks && npm run build` exit 0. Then `node dev/e2e/bin/run.mjs --only 00` exits 0 with `fail=0`.
- [x] 3.4 Check the backend version and the read-only tree during a kept run. Run `node dev/e2e/bin/run.mjs --only 00 --keep`. Expected: `docker compose -p wiki3-e2e -f dev/e2e/compose.yml exec -T wiki node --version` prints `v26.15.0`, and `git status --short` shows no new file outside `dev/e2e/`. Then `node dev/e2e/bin/down.mjs` exits 0.
- [x] 3.5 Check the stop. Expected: `docker compose -p wiki3-e2e -f dev/e2e/compose.yml ps -a -q` prints nothing. `docker volume ls -q --filter name=wiki3-e2e` prints only `wiki3-e2e-backend-modules`. `docker ps --filter name=wiki3-db --format '{{.Status}}'` prints the same status as before the run. `ls dev/e2e/out/state.json` reports the file missing.
- [x] 3.6 Check the stale stamp. Run `node dev/e2e/bin/run.mjs --only 00` again. Expected: the `wiki` log shows the stamp match and no install. Then run `docker run --rm -v wiki3-e2e-backend-modules:/m --entrypoint rm wiki3-e2e/node:26.15.0 /m/.e2e-stamp` and run the smoke file once more. Expected: the `wiki` log shows `npm ci` and a new stamp.
- [x] 3.7 Check the interrupt path. Start `node dev/e2e/bin/run.mjs --only 00`, send `SIGINT` once the log shows the start, and wait for exit. Expected: the commands of task 3.5 print the same results.
- [x] 3.8 Check a missing image. Run `node dev/e2e/bin/run.mjs --release --only 00` while `wiki3-e2e/wiki-release:local` is absent. Expected: exit 3 and an `E2E-ADVISORY` line that names the user-run build command of design.md D15.
- [x] 3.9 Write `dev/e2e/README.md` with the commands, the targets, the profiles, the first setup, and the exit codes. Expected: each command in the README runs as written, `node dev/e2e/bin/run.mjs --help` included.
- [x] 3.10 Lint and format. Expected: the two commands of task 1.8 exit 0.

## 4. Mail and seed

- [x] 4.1 Write `dev/e2e/lib/mail.mjs`, the client of the three Mailpit routes of design.md D9. Add the mail test to `00-smoke.test.mjs` through `POST /_api/mail/test`. Expected: `node dev/e2e/bin/run.mjs --only 00` exits 0 with `fail=0`, and the mail test passed.
- [x] 4.2 Check the silent service during a kept run. Expected: `docker compose -p wiki3-e2e -f dev/e2e/compose.yml exec -T wiki node -e "const s=require('net').connect(2599,'silent');s.on('error',e=>{console.log(e.code);process.exit(0)})"` prints `ECONNREFUSED`. A connect to `silent:2600` receives no byte within 3 seconds.
- [x] 4.3 Write `dev/e2e/lib/fixture.mjs` and `dev/e2e/bin/seed.mjs` as in design.md D14. Expected: `grep -rnE "password: '[^']+'" dev/e2e/lib dev/e2e/bin` prints nothing.
- [x] 4.4 Check that the seed runs twice with no duplicate. Run `node dev/e2e/bin/up.mjs`, then `node dev/e2e/bin/seed.mjs` twice, then `node --test dev/e2e/checks/00-smoke.test.mjs`, then `node dev/e2e/bin/down.mjs`. Expected: each seed run logs one account per fixture name, one group Test Editors, and one page per fixture path. The smoke test exits 0. The seed log holds no password.
- [x] 4.5 Check the laptop target without credentials. Run `env -u E2E_ADMIN_EMAIL -u E2E_ADMIN_PASSWORD node dev/e2e/bin/run.mjs --target laptop` with no `dev/e2e/out/laptop-admin.env`. Expected: exit 3 and an `E2E-ADVISORY` line. With nothing on port 3380, the line names the start command. With the stack up, it names the two variables.
- [x] 4.6 Lint and format. Expected: the two commands of task 1.8 exit 0.

## 5. Check files for the changes 08 to 10

- [x] 5.1 Write `dev/e2e/checks/08-page-watchers.test.mjs` with the tests of design.md D16 for W1 to W5 and W9, plus the 403 for Editor. Expected: `node dev/e2e/bin/run.mjs --only 08` exits 0 with `fail=0`. Result on 2026-12-14 for the tasks 5.1 to 8.2: the files ran in the full run of task 8.3 and in ordered runs with `node --test --test-concurrency=1`, not once each with `--only`.
- [x] 5.2 Write `dev/e2e/checks/09-page-notification-delay.test.mjs` for W6 to W8. The `after` hook restores the instance delay to `15s` and clears the page delay. Expected: `node dev/e2e/bin/run.mjs --only 09` exits 0 with `fail=0`.
- [x] 5.3 Write `dev/e2e/checks/10-page-change-summary.test.mjs` for C1 to C10. Leave out the purged version and the password lock, with a comment that names design.md D16. Expected: `node dev/e2e/bin/run.mjs --only 10` exits 0 with `fail=0`.
- [x] 5.4 Run the three files together. Expected: `node dev/e2e/bin/run.mjs --only 08,09,10` exits 0 with `fail=0`.
- [x] 5.5 Lint and format. Expected: the two commands of task 1.8 exit 0.

## 6. Check files for the changes 11 and 12

- [x] 6.1 Write `dev/e2e/checks/11-managed-pages.test.mjs` for M1 to M14. It asserts the 403 `pageManaged` for a direct save by Editor and nothing about the Page Properties button. The `after` hook turns the managed switch off and reopens suggestions. Expected: `node dev/e2e/bin/run.mjs --only 11` exits 0 with `fail=0`.
- [x] 6.2 Write `dev/e2e/checks/12-open-suggestions-warning.test.mjs` for O1 to O8. O8 runs at 390 pixels and asserts that `document.documentElement.scrollWidth` is at most the viewport width. Expected: `node dev/e2e/bin/run.mjs --only 12` exits 0 with `fail=0`.
- [x] 6.3 Lint and format. Expected: the two commands of task 1.8 exit 0.

## 7. Check files for the changes 13 and 14

- [x] 7.1 Write `dev/e2e/checks/13-staged-people-lists.test.mjs` for S1 to S11. Each test starts from the saved state through the routes of the three lists. Expected: `node dev/e2e/bin/run.mjs --only 13` exits 0 with `fail=0`, and `dev/e2e/out/shots/13-staged-people-lists/` holds the light and dark screenshots.
- [x] 7.2 Write `dev/e2e/checks/14-site-loading-animation.test.mjs` for L1, L3, and L6 to L10. Emulate reduced motion for L9 with `page.emulateMediaFeatures`. The `after` hook resets the theme to the values it found. Expected: `node dev/e2e/bin/run.mjs --only 14` exits 0 with `fail=0`, and the shots folder holds one screenshot per preset.
- [x] 7.3 Lint and format. Expected: the two commands of task 1.8 exit 0.

## 8. Check files for the changes 15 and 16

- [x] 8.1 Write `dev/e2e/checks/15-mail-failure-alert.test.mjs` for B1 to B9, the timeout through `silent:2600`, and the connection failure through `silent:2599`. It reads the reason from the row `mailFailure` through the SQL helper. The whole file skips on the laptop target. The `after` hook points mail back at Mailpit. Expected: `node dev/e2e/bin/run.mjs --only 15` exits 0 with `fail=0`.
- [x] 8.2 Write `dev/e2e/checks/16-page-print-header.test.mjs` for P1 to P6 under `page.emulateMediaType('print')`, with one `page.pdf()` render per step. The `after` hook restores "Last Edited By", "Print QR Code", and the page property. Expected: `node dev/e2e/bin/run.mjs --only 16` exits 0 with `fail=0`, and the shots folder holds the PDF files.
- [x] 8.3 Run the full suite. Expected: `node dev/e2e/bin/run.mjs` exits 0, the last line shows `fail=0`, and `seconds=` is at most 600.
- [x] 8.4 Lint and format. Expected: the two commands of task 1.8 exit 0.

## 9. Fallback without Docker

- [x] 9.1 Write `dev/e2e/lib/fallback.mjs` as in design.md D11, and wire it into `run.mjs`, `up.mjs`, and `down.mjs` for a machine without `docker`. Write `dev/e2e/unit/fallback.test.mjs`. It covers the refusal of port 5433, the host `wiki3-db`, and a configured database named `wikitest`. It also covers the written `config.test.yml`. Expected: `cd dev/e2e && npm run test:unit` exits 0.
- [x] 9.2 Check that the fallback never starts on the laptop. Expected: `node dev/e2e/bin/run.mjs --only 00` on the laptop logs the Compose stack as its mode, and `ls config.test.yml data-test` reports both missing after the run.
- [x] 9.3 Lint and format. Expected: the two commands of task 1.8 exit 0.

## 10. Secret scan pattern

- [x] 10.1 Replace `BEGIN [A-Z ]*PRIVATE KEY` with `-----BEGIN [A-Z ]*PRIVATE KEY-----` in every copy of the `secret-scan` command, as in design.md D18. The copies are `openspec/config.yaml` and `.claude/agents/spec-creator.md`, `code-implementer.md`, `code-reviewer.md`, `feature-builder.md`, and `spec-finalizer.md`. They also include `.claude/workflows/feature-delivery-verification-gated.js`, `verification-repair.js`, and `README.md`. Leave the archive alone. Expected: `git grep -n 'BEGIN \[A-Z \]\*PRIVATE KEY' -- ':!openspec/changes'` lists nine lines, and each holds the five dashes.
- [x] 10.2 Run the positive test of design.md D18. Build the sample with `printf -- '-----BEGIN %s PRIVATE KEY-----\n' RSA > secret-scan-probe.txt`. Run `git grep -nE --untracked 'AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----' -- secret-scan-probe.txt`. It prints one line `secret-scan-probe.txt:1:` and exits 0. Then run `rm secret-scan-probe.txt`. Expected: `ls secret-scan-probe.txt` reports the file missing.
- [x] 10.3 `secret-scan`: `git grep -nE 'AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----' -- ':!package-lock.json'`. Expected: no output and exit 1. The hint at `backend/locales/en.json:5367` no longer matches.

## 11. Task template and archive rule

- [x] 11.1 Edit `openspec/config.yaml`, `rules.tasks` and `operations.archive.guidance`, with the exact items of design.md D17. Keep every item a double-quoted string. Expected: `openspec validate --all` exits 0, and `grep -c "User prerequisites\|User steps" openspec/config.yaml` prints at least 3.
- [x] 11.2 Edit `.claude/agents/spec-creator.md`, `feature-builder.md`, and `spec-finalizer.md` with the matching text of design.md D17. Expected: `grep -n "User steps" .claude/agents/spec-creator.md .claude/agents/feature-builder.md .claude/agents/spec-finalizer.md` prints at least one line per file.
- [x] 11.3 Edit `.claude/workflows/feature-delivery-verification-gated.js` and `.claude/workflows/README.md`. An unticked prerequisite stops the run. A change with only user steps unticked counts as built. Expected: `node --check .claude/workflows/feature-delivery-verification-gated.js` exits 0. `grep -n "User prerequisites" .claude/workflows/feature-delivery-verification-gated.js .claude/workflows/README.md` prints at least one line per file.

## 12. The check `e2e-suite` and the delivery wiring

- [x] 12.1 Add `e2e-suite` to `openspec/config.yaml`, section Local checks, and to the id list of `rules.tasks`, as in design.md D19. Edit the sections Layout, Technology facts, Do not add, rule F, and the apply guidance as in design.md D21. Add a baseline line for 2026-12-14. Expected: `openspec validate --all` exits 0.
- [x] 12.2 Add the `e2e-suite` row to the check tables of the five agents and of `.claude/workflows/README.md`. Expected: `grep -c "e2e-suite" .claude/agents/*.md .claude/workflows/README.md` prints at least 1 for each file.
- [x] 12.3 Edit `.claude/workflows/feature-delivery-verification-gated.js` as in design.md D19 and D20. Add the `CHECKS` entry, replace the throwaway step, and update the implementer prompt and the safety rules. Expected: `node --check .claude/workflows/feature-delivery-verification-gated.js` exits 0, and `grep -n "throwaway-instance/SKILL.md" .claude/workflows/feature-delivery-verification-gated.js` prints nothing.
- [x] 12.4 Edit `.claude/workflows/verification-repair.js` with the `e2e-suite` entry, always skipped with its reason. Expected: `node --check .claude/workflows/verification-repair.js` exits 0.
- [x] 12.5 Edit `.claude/agents/feature-builder.md`, step 6, to match task 12.3 in prose. Expected: `grep -n "dev/e2e/bin/run.mjs" .claude/agents/feature-builder.md .claude/workflows/feature-delivery-verification-gated.js` prints at least one line per file.

## 13. Skill, rule file, project instructions, and Purpose lines

- [x] 13.1 Write `.claude/skills/e2e-harness/SKILL.md` as in design.md D21, with a `name` and a `description` in its front matter. Leave `.claude/skills/throwaway-instance/SKILL.md` untouched. Expected: `git diff --name-only -- .claude/skills/throwaway-instance` prints nothing, and the new skill names `emulateMediaType('print')` and the commands of design.md D15.
- [x] 13.2 Write `.claude/rules/e2e-harness.md` with the `paths:` of design.md D21 and the durable facts of the suite. Expected: its front matter lists `dev/e2e/**`.
- [x] 13.3 Edit the GreenSight fork section of `CLAUDE.md` with the text of design.md D21. Expected: `git diff -U0 CLAUDE.md | grep '^@@'` shows hunks only after the line `## GreenSight fork`.
- [x] 13.4 Replace the placeholder Purpose of `openspec/specs/site-loading-animation/spec.md` and `openspec/specs/staged-people-lists/spec.md` with the sentences of design.md D21. OpenSpec has no command for it, so edit the two files directly. Expected: `grep -c "TBD" openspec/specs/site-loading-animation/spec.md openspec/specs/staged-people-lists/spec.md` prints 0 for each, and `openspec validate --all` prints no Purpose warning.
- [x] 13.5 Read every Markdown file this change wrote outside `openspec/changes/`. Expected: no file holds a contraction, a semicolon in prose, or an em-dash.

## 14. Local check set and full run

- [x] 14.1 `ts-typecheck`: `cd backend && npm run typecheck`. Expected: exit 0, no error line after the `tsc` banner.
- [x] 14.2 `oxlint-backend`: `cd backend && npx oxlint`. Expected: exit 0.
- [x] 14.3 `oxlint-frontend`: `cd frontend && npx oxlint`. Expected: exit 0.
- [x] 14.4 `oxfmt-check`: `backend/node_modules/.bin/oxfmt --check` on the output of `git diff --name-only --diff-filter=d HEAD -- '*.ts' '*.js' '*.mjs' '*.vue'` and `git ls-files --others --exclude-standard -- '*.ts' '*.js' '*.mjs' '*.vue'`. Expected: exit 0. The list holds the files under `dev/e2e/` and the two workflow scripts.
- [x] 14.5 `frontend-build`: `cd frontend && npm run build`. Expected: exit 0. The stack serves this build.
- [x] 14.6 `blocks-build`: skipped by the rule, because the change touches nothing under `blocks/`. Task 3.3 built `blocks/compiled/` for the stack.
- [x] 14.7 `schema-migration`: skipped, because `git diff --name-only HEAD -- backend/db/schema.ts` prints nothing.
- [x] 14.8 `locale-json`: `node -e 'JSON.parse(require("fs").readFileSync("backend/locales/en.json","utf8"))'`. Expected: exit 0 and no output.
- [x] 14.9 `secret-scan`: `git grep -nE 'AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----' -- ':!package-lock.json'`. Expected: no output and exit 1.
- [x] 14.10 `untracked-config`: `git ls-files config.yml config.test.yml data-test build.json`. Expected: no output. Also `git ls-files dev/e2e/out` prints nothing.
- [x] 14.11 `openspec-validate`: `openspec validate --all`. Expected: exit 0.
- [x] 14.12 `e2e-suite`: `node dev/e2e/bin/run.mjs`. Expected: exit 0 and a last line `E2E-RESULT` with `fail=0` and `seconds=` at most 600. Record the counts here. Exit 3 is advisory and is recorded as advisory, never as passed. Result on 2026-12-14: exit 0, `E2E-RESULT: pass=81 fail=0 skip=0 target=stack profile=source seconds=319`.
- [x] 14.13 Check the tree after the run. Expected: `git status --short` lists no `config.test.yml`, no `data-test/`, and nothing under `dev/e2e/out/`. `docker compose -p wiki3-e2e -f dev/e2e/compose.yml ps -a -q` prints nothing.

## 15. User steps

Note on 2026-12-14: the user chose to archive with tasks 15.1 to 15.4 open. They stay available as the commands in `dev/e2e/README.md`.

- [ ] 15.1 user-run: `docker compose -p wiki3-e2e -f dev/e2e/compose.yml --profile release build wiki-release`. Expected: `docker image inspect wiki3-e2e/wiki-release:local --format '{{.Id}}'` prints an id.
- [ ] 15.2 user-run: `docker pull ghcr.io/greensight-inc/wiki3:<WIKI_IMAGE_TAG>` with the tag from `../greensight-wiki/docker/.env`. Expected: the image is on the laptop.
- [ ] 15.3 user-run: `cd ../greensight-wiki && docker compose -f docker/compose.yml up -d`. Expected: `curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3380/_api/bootstrap` prints `200`.
- [ ] 15.4 user-run: write `dev/e2e/out/laptop-admin.env` with `E2E_ADMIN_EMAIL=<email>` and `E2E_ADMIN_PASSWORD=<password>` of the laptop stack admin, then run `chmod 600 dev/e2e/out/laptop-admin.env`. Expected: `git check-ignore dev/e2e/out/laptop-admin.env` prints the path.
- [x] 15.5 user-run: after the user asks for a commit and it exists, run `git push origin feat/greensight-visual`. Expected: the push succeeds. Done by the user on 2026-12-14, commit b285399e.

## Workflow follow-up

- After task 15.1, an agent runs `node dev/e2e/bin/run.mjs --release` and records the counts.
- After tasks 15.2 to 15.4, an agent runs `node dev/e2e/bin/run.mjs --target laptop` and records the counts. A failure there means the released image lacks a feature, not that the suite is wrong.
- In the upstream dev container, an agent runs `node dev/e2e/bin/run.mjs` once to prove the fallback of design.md D11.
- Add a matching sentence to `../greensight-wiki` that names the laptop stack as an agent test target. That repository has its own OpenSpec root, so the user starts that change there.
