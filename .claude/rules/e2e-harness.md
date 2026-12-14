---
paths:
  - "dev/e2e/**"
  - ".node-version"
  - ".claude/skills/e2e-harness/**"
---

# End-to-end suite

`dev/e2e/` is the end-to-end suite of the fork, a fourth independently installed folder with its own `package.json`, `package-lock.json`, and `node_modules`. It is not a workspace. `puppeteer-core` and `pg` live in its manifest and in no workspace manifest. The procedure is the skill `.claude/skills/e2e-harness/SKILL.md`, and `dev/e2e/README.md` lists the commands.

- **Two targets, and nothing else.** `stack` is `http://localhost:3010` (also `127.0.0.1:3010`), the default. `laptop` is `http://127.0.0.1:3380`, the laptop stack of `../greensight-wiki`, which the user starts. Every request goes through `assertTargetUrl` in `lib/target.mjs`. Port 3000 and any other origin throw before the request. No variable changes the addresses or lifts a refusal.
- **The dev database is refused in every mode**: port 5433 and the host `wiki3-db` (`assertSafeDatabase`). SQL runs only on the stack target (`assertSqlAllowed`), inside the `db` service or the fallback database `wikitest`.
- **The Compose project is `wiki3-e2e`.** Every call passes `-p wiki3-e2e -f dev/e2e/compose.yml`. No service sets `container_name`. The suite never acts on another project.
- **Ports.** The wiki is published on `127.0.0.1:3010` and the Mailpit API on `127.0.0.1:8125`. The database and SMTP ports are never published. `unit/compose.test.mjs` holds these to the rendered Compose file.
- **Images, with exact tags only.** `wiki3-e2e/node:26.15.0` built from `stack/Dockerfile` on `node:26.15.0-trixie`, `postgres:18.7`, `axllent/mailpit:v1.34.1`, and the release image `wiki3-e2e/wiki-release:local` built from `dev/build/Dockerfile`. `.node-version` holds the same Node.js version as the `FROM` line. A unit test compares the two.
- **The stack never pulls or builds.** The start runs with `--no-build` and `--pull never`. Every pull and build is a user step, because an agent session cannot read the Docker keychain. `stack/user-steps.mjs` holds the commands the runner prints, and `lib/` and `bin/` never spell them.
- **The stack version.** `stack/Dockerfile` carries `LABEL wiki3.e2e.stack-version`, and `STACK_VERSION` in `lib/stack.mjs` holds the same number. Raise both on a Dockerfile change. A mismatch is advisory and asks for a rebuild.
- **The package volume.** `wiki3-e2e-backend-modules` is external, mounted over `/repo/backend/node_modules`, and survives `down -v`. `stack/entry.mjs` compares SHA-256 of `backend/package-lock.json` plus the Node.js version with `.e2e-stamp` in the volume, and runs `npm ci` on a mismatch. The tree itself is mounted read-only.
- **The host builds the frontend and the blocks.** The stack serves `assets/` and `blocks/compiled/` from the read-only mount. A missing build is advisory and names the build command.
- **Exit codes.** 0 is a pass: no check failed and one passed. 1 is a fail: a failed check, a failed start, a guard refusal, or the 15-minute hard limit. 3 is advisory: a missing tool, image, build, or credential, or every check skipped. The last line is always `E2E-RESULT: pass= fail= skip= target= profile= seconds=`.
- **The fixture.** Admin (`admin@example.com` on the stack), Manager, Editor, and Reader (`e2e-<name>@example.com`). The group Test Editors has the rule `test` (`START`, `ALLOW`) with `read:pages`, `write:pages`, `read:history`, and `write:tags`. It also holds `list:users`. The pages are `test/plain`, `test/managed`, and `test/print`. The seed runs any number of times. Passwords come from `E2E_*_PASSWORD` or are generated, and live only in `dev/e2e/out/state.json` (mode 0600), which the stop deletes. No tracked file holds a password.
- **Mail.** Mailpit is the catcher, read only through `GET /api/v1/messages`, `GET /api/v1/message/:id`, and `DELETE /api/v1/messages`. The service `silent` accepts on port 2600 and never answers, for a timeout. Port 2599 on it has no listener, for a refused connection. The reason of a mail failure is read from the settings row `mailFailure` with SQL.
- **The fallback without Docker** boots from source with `config.test.yml` and the database `wikitest`, and refuses a `config.yml` whose database is already `wikitest`. It stops only the process group it started, after it compares the start time. It never matches a process by name. `data-test/` is not gitignored, so the stop deletes it.
- **A new change extends the suite.** An instance test is a check file under `dev/e2e/checks/`, named `<nn>-<feature>.test.mjs` after the change that owns the feature. Never add a scratch script outside `dev/e2e/`. Each test name starts with the step id of the manual test plan or the requirement name. Each file restores what it changes in an `after` hook. A check that needs SQL or Mailpit skips on the laptop target.
- **Print checks** use `page.emulateMediaType('print')` and a `page.pdf()` render. No check opens a print dialog.
