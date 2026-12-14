# End-to-end suite

This folder holds the end-to-end suite of the GreenSight fork. The suite starts a disposable wiki and seeds a fixed set of accounts and pages. Then it drives the wiki API and a real browser, and stops the wiki again.

The suite is not a workspace of the wiki. It has its own `package.json`, `package-lock.json`, and `node_modules`. The backend, the frontend, and the blocks never list its packages.

The durable facts of the suite are in `.claude/rules/e2e-harness.md`. The procedure for an agent is in `.claude/skills/e2e-harness/SKILL.md`.

## Requirements

- Node.js 22.12 or later on the host. The suite and the browser run on the host. Only the wiki needs Node.js 26, and the stack image brings it.
- Docker with Compose. Without Docker, the suite uses the fallback. See the section Fallback without Docker.
- Google Chrome or Chromium on the host. Without a browser, every browser check skips with the reason "no browser".
- The host builds of the frontend and the blocks. The stack serves them.

## First setup

Run these commands once, from the repository root, in this order. The pulls and the build are user steps, because an agent session cannot read the Docker keychain.

```sh
cd dev/e2e && npm ci
docker pull node:26.15.0-trixie
docker pull axllent/mailpit:v1.34.1
docker compose -p wiki3-e2e -f dev/e2e/compose.yml --profile source build wiki
cd frontend && npm run build
cd blocks && npm run build
```

The image `postgres:18.7` is already on the GreenSight laptop. On another machine, run `docker pull postgres:18.7` first.

Rebuild the stack image after a change to `dev/e2e/stack/Dockerfile`. The run refuses an image with an older stack version.

## Commands

Every command runs from the repository root.

| Command                                                                            | What it does                                                                                                         |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `node dev/e2e/bin/run.mjs`                                                         | Starts the stack, seeds it, runs every check file, and stops the stack                                               |
| `node dev/e2e/bin/run.mjs --only 00`                                               | Runs only the check files whose number prefix is listed, such as `00` or `08,09,10`                                  |
| `node dev/e2e/bin/run.mjs --keep`                                                  | Leaves the stack running after the run                                                                               |
| `node dev/e2e/bin/run.mjs --help`                                                  | Prints the options and the exit codes                                                                                |
| `node dev/e2e/bin/up.mjs`                                                          | Starts and seeds the stack, then leaves it running                                                                   |
| `node dev/e2e/bin/seed.mjs`                                                        | Seeds a running target again. The seed can run any number of times                                                   |
| `node --test dev/e2e/checks/00-smoke.test.mjs`                                     | Runs one check file against a running target, after `up.mjs`                                                         |
| `node --test --test-concurrency=1 dev/e2e/checks/10-*.mjs dev/e2e/checks/11-*.mjs` | Runs several check files one after the other. The check files share the fixture pages, so they never run in parallel |
| `node dev/e2e/bin/down.mjs`                                                        | Stops the stack and deletes the run state                                                                            |
| `cd dev/e2e && npm run test:unit`                                                  | Runs the unit tests of the guards and the Compose file                                                               |

The last line of a run is `E2E-RESULT: pass=<n> fail=<n> skip=<n> target=<t> profile=<p> seconds=<s>`.

## Exit codes

| Code | Meaning                                                                                                                        |
| ---- | ------------------------------------------------------------------------------------------------------------------------------ |
| 0    | No check failed, and at least one check passed                                                                                 |
| 1    | A check failed, the start failed, a guard refused the setup, or the run reached its limit of 15 minutes                        |
| 3    | Advisory. A tool, an image, a build, or a credential is missing, or every check skipped. The line `E2E-ADVISORY` names the fix |

## Targets

| Target               | Address                 | SQL | Mailpit | Starts and stops |
| -------------------- | ----------------------- | --- | ------- | ---------------- |
| `stack`, the default | `http://localhost:3010` | yes | yes     | yes              |
| `laptop`             | `http://127.0.0.1:3380` | no  | no      | no               |

The laptop target is the laptop stack of the sibling repository `greensight-wiki`. The user starts it with `cd ../greensight-wiki && docker compose -f docker/compose.yml up -d`. The suite never starts, stops, or pulls it. The admin login comes from `E2E_ADMIN_EMAIL` and `E2E_ADMIN_PASSWORD`, or from the file `dev/e2e/out/laptop-admin.env`, which Git ignores:

```sh
node dev/e2e/bin/run.mjs --target laptop
```

On the laptop target, the checks that need SQL or Mailpit skip with their reason.

The suite refuses every other address. Port 3000, a remote host, a database on port 5433, and the database host `wiki3-db` are refused in every mode. No setting lifts a refusal.

## Profiles

The Compose project is `wiki3-e2e`. The profile `source` runs the working tree:

| Service  | Image                                                   | Published        |
| -------- | ------------------------------------------------------- | ---------------- |
| `wiki`   | `wiki3-e2e/node:26.15.0`, built from `stack/Dockerfile` | `127.0.0.1:3010` |
| `db`     | `postgres:18.7`                                         | nothing          |
| `mail`   | `axllent/mailpit:v1.34.1`                               | `127.0.0.1:8125` |
| `silent` | `wiki3-e2e/node:26.15.0`                                | nothing          |

The profile `release` runs the production image in place of `wiki`. The user builds it once, then the same check files run against it:

```sh
docker compose -p wiki3-e2e -f dev/e2e/compose.yml --profile release build wiki-release
node dev/e2e/bin/run.mjs --release
```

The stop removes the containers, the network, the database, the mail, and the wiki data. It keeps the volume `wiki3-e2e-backend-modules`, which holds the Linux builds of the backend packages. A change to `backend/package-lock.json` reinstalls them at the next start.

## Fixture

| Item    | Name                  | Email or path                                                                                            |
| ------- | --------------------- | -------------------------------------------------------------------------------------------------------- |
| Account | Admin                 | `admin@example.com` on the stack                                                                         |
| Account | Manager               | `e2e-manager@example.com`                                                                                |
| Account | Editor                | `e2e-editor@example.com`                                                                                 |
| Account | Reader                | `e2e-reader@example.com`                                                                                 |
| Group   | Test Editors          | a rule over `test` with `read:pages`, `write:pages`, `read:history`, and `write:tags`, plus `list:users` |
| Page    | Plain, Managed, Print | `test/plain`, `test/managed`, `test/print`                                                               |

The passwords come from `E2E_MANAGER_PASSWORD`, `E2E_EDITOR_PASSWORD`, and `E2E_READER_PASSWORD`, or the seed generates them. They live only in `dev/e2e/out/state.json`, and the stop deletes that file.

## Environment variables

| Variable                                                             | Use                                                |
| -------------------------------------------------------------------- | -------------------------------------------------- |
| `E2E_CHROME`                                                         | The path of the browser. The lookup tries it first |
| `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD`                              | The admin login of the laptop target               |
| `E2E_MANAGER_PASSWORD`, `E2E_EDITOR_PASSWORD`, `E2E_READER_PASSWORD` | Fixed fixture passwords instead of generated ones  |

The runner sets `E2E_STATE`, `E2E_BASE_URL`, `E2E_TARGET`, `E2E_MODE`, and `E2E_MAIL_API` for the check files. None of them can move a target to another address.

## Fallback without Docker

On a machine without Docker, such as the upstream dev container, the stack target boots the backend from source. It reads `config.yml`, creates the scratch database `wikitest` on the same server, writes `config.test.yml`, and starts the backend on port 3010. It uses the Mailpit of the dev container on `localhost:8025`. The stop ends only its own process, drops `wikitest`, and deletes `config.test.yml` and `data-test/`. The fallback needs Node.js 26 on the host.

## Output

`dev/e2e/out/` holds the run state, the screenshots and PDF renders under `shots/`, and the JUnit report `report.xml`. Git ignores the folder.
