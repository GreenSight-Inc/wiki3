# Design

## Context

See proposal.md, section Why, for the gaps. These facts come from the tree at `c28d44a0` on 2026-12-14. On the same day the user chose a Docker Compose test stack over a Node.js download on the laptop.

Source material in `tmp/e2e-scripts/` (gitignored, 72 files):

- `c10/lib.mjs` is the shared core. It holds the base address `http://localhost:3010`, the local strategy id, and a `pg` pool to `127.0.0.1:5439` as `wikitest`. It also holds a cookie `Client`, a `login()` that clears `wiki."rateLimits"` first, `admin()`, and `drainOutbox()`.
- `c13/lib13.mjs`, `c14/lib14.mjs`, and `c15/lib15.mjs` re-export it. Each repeats `launch()`, `check()`, `sleep()`, and a `shots/` folder.
- Eleven files hard-code `executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'`.
- The scripts hold the fixed passwords `Wikitest-12345678` and `Usertest-12345678`. The copies in `tmp/` hold no absolute scratchpad path.
- `c10/smtp.mjs` is an SMTP sink and `c15/silent.mjs` is the silent server on `127.0.0.1:2600`.

Upstream container files, read only:

- `.devcontainer/docker-compose.yml` runs `postgres:18`, `axllent/mailpit:latest` with `MP_SMTP_AUTH_ACCEPT_ANY` and `MP_SMTP_AUTH_ALLOW_INSECURE`, and `dpage/pgadmin4:latest`. The app shares the network of `db`. The tags are not pinned, and the file serves VS Code. The stack copies neither file.
- `.devcontainer/Dockerfile` starts `FROM node:${VARIANT}` with `VARIANT=26`.
- `dev/build/Dockerfile` starts `FROM node:26`. It copies `assets/`, `blocks/compiled/`, and `backend/`, runs `npm ci --omit=dev`, and installs a Puppeteer headless shell. It reads `dev/build/config.yml`, which takes the database from `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASS`, `DB_NAME`, and `DB_SSL`. It runs as the user `node` under `tini`.

The machine, read on 2026-12-14:

- `node` on the laptop is `/opt/homebrew/bin/node`, version 24.19.0. `backend/package.json` declares `"node": ">=26.0"`.
- Docker Compose is v5.5.1. Local images include `postgres:18.7` and `public.ecr.aws/supabase/mailpit:v1.30.2`. No `node:26` tag and no `axllent/mailpit` image are present.
- Running projects include `Greenvi-AI-Python-Backend` (Supabase), `personal-agent`, `wiki-export-test`, and `wikispike`. The sibling stack uses the project name `greensight-wiki`. The dev database container is `wiki3-db`.
- Docker Hub lists `node:26.15.0-trixie` (2026-12-09) and `axllent/mailpit:v1.34.1` (2026-11-30) and `v1.35.1` (2026-12-13).
- An agent session cannot read the Docker keychain. `docker pull` fails for it, while `docker run` of a present image works.
- `backend/node_modules` holds native packages such as `sharp` and `@img`, built for darwin.
- Google Chrome is in `/Applications`.

Backend facts the stack relies on:

- `backend/core/config.ts` merges `base.yml` defaults under the settings file. `CONFIG_FILE` resolves against the repository root.
- `backend/helpers/config.ts`, `parseConfigValue`, replaces `$(NAME)` and `$(NAME:default)` with environment values.
- `GET /_api/bootstrap` gives the site id. `PUT /_api/sites/:siteId/auth/login` and `PUT .../auth/changePassword` log in. `systemIds.localAuthId` is `5a528c4c-0a82-4ad2-96a5-2b23811e6588`.
- `POST /_api/users` adds every account to the Users group. `PUT /_api/users/:userId/password` needs `manage:users`.
- `PUT /_api/mail/config`, `POST /_api/mail/test`, and `PUT /_api/system/notifications` write the mail settings, send a test, and set the instance email delay.
- `GET /_api/system/notifications/mail-alert` answers counts only. The failure reason lives in the settings row `mailFailure`, so the timeout check reads it with SQL.
- The frontend build writes `assets/index.html` and the hashed bundles. The blocks build writes `blocks/compiled/`, which `blocks/.gitignore` ignores.

The check commands and their copies:

- `secret-scan` prints `backend/locales/en.json:5367`, the upstream hint `tools.certificate.privateKeyHint`. The check fails on every run.
- `git grep -nE 'AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----' -- ':!package-lock.json'` prints nothing and exits 1 on the same tree.
- The command appears in nine places outside the archive. They are `openspec/config.yaml` line 88 and five agents. The agents are `spec-creator.md` line 108, `code-implementer.md` line 116, `code-reviewer.md` line 115, `feature-builder.md` line 53, and `spec-finalizer.md` line 69. The other places are `feature-delivery-verification-gated.js` line 106, `verification-repair.js` line 97, and `.claude/workflows/README.md` line 33.

Other facts:

- `.claude/skills/throwaway-instance/SKILL.md` is upstream text. Its skill text says `config.test.yml` is not gitignored, but the upstream line `/config.test.yml` ignores it. `data-test/` is not ignored.
- `write:tags` is in `PAGE_PERMISSIONS` in `backend/models/groups.ts`. The upstream list in `CLAUDE.md` omits it. The code is the authority.
- The main specs `site-loading-animation` and `staged-people-lists` carry the archive placeholder Purpose. `openspec validate --all` warns about both. OpenSpec offers no command to set a Purpose. Its own warning says to edit the main spec directly.

## Goals / Non-Goals

**Goals:**

- One command that starts, seeds, checks, and stops, with an honest pass, fail, skipped, or advisory result.
- Nothing installed on the laptop. Node.js 26 comes with the stack image.
- No hard-coded browser path, password, or scratchpad path in a tracked file.
- No reach into the dev instance, its database, another Compose project, the dev host, or production.

**Non-Goals:**

- Parallel tracks. The files run one at a time.
- A browser inside the stack.
- A replacement for the manual test plan.

## Decisions

### D1. Home and layout

The suite lives in `dev/e2e/`, a fourth independently installed folder. The Do not add list keeps `puppeteer-core` out of every workspace manifest.

```
dev/e2e/
  package.json          private, "type": "module", exact versions, "engines": { "node": ">=22.12" }
  package-lock.json
  .gitignore            out/
  .oxlintrc.json        node env, correctness category as error
  README.md             commands, targets, profiles, environment variables
  compose.yml           the stack (D4)
  stack/
    Dockerfile          the stack image (D5)
    entry.mjs           package stamp, clean install, backend start (D6)
    silent.mjs          silent server on 2600, nothing on 2599 (D9)
    wiki.yml            backend config file for the source profile
  bin/
    run.mjs             full run (D3)
    up.mjs              start and seed, then leave the stack running
    down.mjs            stop
    seed.mjs            seed against a running target
  lib/
    target.mjs          targets and the address guard (D10)
    stack.mjs           Compose wrapper: preflight, up, down, SQL in db (D4)
    fallback.mjs        source boot without Docker (D11)
    api.mjs             cookie client, login, session cache (D12)
    browser.mjs         browser lookup on the host, contexts, screenshots, print (D13)
    mail.mjs            Mailpit API client (D9)
    fixture.mjs         fixture names, emails, and paths (D14)
    state.mjs           read and write of out/state.json
    wait.mjs            poll helpers with a timeout
  unit/
    target.test.mjs     the address and database guards
    compose.test.mjs    the rendered Compose file: ports, tags, project name
    fallback.test.mjs   the fallback guards and its config file
  checks/
    00-smoke.test.mjs
    08-page-watchers.test.mjs
    09-page-notification-delay.test.mjs
    10-page-change-summary.test.mjs
    11-managed-pages.test.mjs
    12-open-suggestions-warning.test.mjs
    13-staged-people-lists.test.mjs
    14-site-loading-animation.test.mjs
    15-mail-failure-alert.test.mjs
    16-page-print-header.test.mjs
```

`dev/e2e/out/` holds the run state, the logs, screenshots, PDF renders, and the test report. A new fork file `dev/e2e/.gitignore` ignores it. The root `node_modules` pattern ignores `dev/e2e/node_modules/`. Each check file carries the number prefix of its change. A later change adds a file or extends the file of the feature it touches.

### D2. Runner and host Node.js

The checks run on the host under `node --test`. It ships with Node.js, so the suite adds no test framework. It gives `describe`, `test`, `before`, `after`, per-test timeouts, `t.skip(reason)`, and a skipped count. It runs each file in its own process. Vitest, Mocha, and the Playwright runner each add a dependency tree, and Playwright downloads its own browsers.

The minimum host version is Node.js 22.12, the floor of `puppeteer-core` 26.1.0. The laptop runs 24.19. Only the backend needs Node.js 26, and the stack image brings it.

`run.mjs` calls `node --test --test-concurrency=1 --test-timeout=180000 --test-reporter=spec --test-reporter-destination=stdout --test-reporter=junit --test-reporter-destination=out/report.xml`.

### D3. Orchestration and exit codes

`node dev/e2e/bin/run.mjs [--target stack|laptop] [--release] [--only <prefix>[,<prefix>]] [--keep]` does this:

1. Preflight: the host Node.js version, the suite packages, Docker, the images, `backend/node_modules`, `assets/index.html`, `blocks/compiled/`, and the browser. A missing browser does not stop the run. It makes each browser check skip.
2. Start the target (D4, or D11 without Docker). The laptop target starts nothing.
3. Seed (D14) and write `out/state.json`.
4. Run `node --test` on `checks/*.test.mjs`, or on the files whose prefix `--only` names. The child gets `E2E_STATE`, `E2E_BASE_URL`, `E2E_TARGET`, and `E2E_MAIL_API`.
5. Stop in a `finally` block and on `SIGINT` and `SIGTERM`, unless `--keep` is set. `down.mjs` stops a kept stack later.
6. Print the last line `E2E-RESULT: pass=<n> fail=<n> skip=<n> target=<t> profile=<p> seconds=<s>`.

| Code | Meaning | Gate outcome |
|---|---|---|
| 0 | No check failed and at least one passed | pass |
| 1 | A check failed, the start failed, or the run reached the hard limit | fail |
| 3 | A tool or an image is missing, or every check skipped | advisory |

Code 3 prints `E2E-ADVISORY: <reason>` and the command that fixes it. A guard refusal exits 1, because it means a wrong setup.

A check file reads `out/state.json` by default. After `bin/up.mjs`, a developer runs one file with `node --test dev/e2e/checks/<file>`.

### D4. The Compose stack

`dev/e2e/compose.yml` sets `name: wiki3-e2e`. The suite also passes `-p wiki3-e2e -f dev/e2e/compose.yml` on every call. No service sets `container_name`, so no name can collide with `wiki3-db`, the Supabase containers, or `greensight-wiki`.

| Service | Profile | Image | Published | Health check |
|---|---|---|---|---|
| `wiki` | `source` | `wiki3-e2e/node:26.15.0`, built from `stack/Dockerfile` | `127.0.0.1:3010:3000` | `fetch` of `/_api/bootstrap` inside the container |
| `wiki-release` | `release` | `wiki3-e2e/wiki-release:local`, built from `dev/build/Dockerfile` | `127.0.0.1:3010:3000` | the same |
| `db` | none | `postgres:18.7` | nothing | `pg_isready -U wikitest` |
| `mail` | none | `axllent/mailpit:v1.34.1` | `127.0.0.1:8125:8025` | `/mailpit readyz` |
| `silent` | none | `wiki3-e2e/node:26.15.0` | nothing | a TCP connect to 2600 |

- `db` sets `POSTGRES_USER=wikitest`, `POSTGRES_DB=wikitest`, and `POSTGRES_HOST_AUTH_METHOD=trust`. It publishes no port, so only the stack network reaches it, and no password exists. A check that needs SQL runs `docker compose -p wiki3-e2e -f dev/e2e/compose.yml exec -T db psql -U wikitest -d wikitest -c <sql>` through `lib/stack.mjs`. The port 5439 stays unused.
- `mail` sets `MP_SMTP_AUTH_ACCEPT_ANY=true` and `MP_SMTP_AUTH_ALLOW_INSECURE=true`, as the upstream dev container does. Its SMTP port 1025 is not published. The wiki reaches it as `mail:1025`.
- `wiki` mounts the repository read-only at `/repo` and runs with `CONFIG_FILE=dev/e2e/stack/wiki.yml`. The settings file holds `port: 3000`, `bindIP: 0.0.0.0`, the database at `db:5432` as `wikitest` with an empty password, `schema: wiki`, `ssl: false`, and `dataPath: /wiki-data`. The bind address is inside the container. The host sees the wiki on `127.0.0.1` only.
- `wiki` mounts the named volume `wiki-data` at `/wiki-data`, and the external volume `wiki3-e2e-backend-modules` at `/repo/backend/node_modules` (D6).
- `wiki-release` takes `DB_HOST=db`, `DB_USER=wikitest`, `DB_PASS=`, `DB_NAME=wikitest`, and `DB_SSL=false`, which `dev/build/config.yml` reads.
- The ports differ from the dev container Mailpit on 8025 and the Supabase inbucket on 54324.

Start: `docker compose -p wiki3-e2e -f dev/e2e/compose.yml --profile source up -d --wait --wait-timeout 600 --no-build --pull never`. `--release` swaps the profile. `--no-build` and `--pull never` keep every pull and build with the user.

Stop: `docker compose -p wiki3-e2e -f dev/e2e/compose.yml --profile source --profile release down -v --remove-orphans`. It removes the containers, the network, `wiki-data`, and the anonymous volume of `db`. It keeps the external package volume.

Preflight runs `docker image inspect` on each image of the chosen profile. A missing image exits 3 and prints the user-run command from D15. The stack image carries `LABEL wiki3.e2e.stack-version=<n>`. `lib/stack.mjs` holds the same number. A mismatch exits 3 and asks for a rebuild, so a Dockerfile change cannot run on an old image.

### D5. The stack image

`dev/e2e/stack/Dockerfile`:

- `FROM node:26.15.0-trixie`. The full Debian image brings `python3`, `make`, and `g++` for a native package build during the clean install. The exact tag follows the habit of the fork: never `latest`, never a bare major.
- Installs `tini` with `apt-get` and nothing else.
- Sets `LABEL wiki3.e2e.stack-version=1` and `WORKDIR /repo`.
- `ENTRYPOINT ["tini", "--"]` and `CMD ["node", "dev/e2e/stack/entry.mjs"]`.
- Runs as `root`. The repository mount is read-only, so the container cannot write into the tree. The package volume and the data volume are its only writable places. See Q4.

The root `.node-version` holds `26.15.0`. A unit test reads it and the `FROM` line. Two different versions fail the test. The file stays as a hint for fnm, mise, nodenv, and asdf. It no longer drives any download.

### D6. The package volume and the stale check

The laptop packages are darwin builds, so the container needs its own Linux packages. They live in the external volume `wiki3-e2e-backend-modules`, mounted over `/repo/backend/node_modules`. External means `down -v` keeps it, so a run does not install from scratch each time. `lib/stack.mjs` runs `docker volume create wiki3-e2e-backend-modules` before the first start. That is a local command and needs no registry.

`stack/entry.mjs` runs at each start of `wiki`:

1. Compute SHA-256 of `backend/package-lock.json` plus `process.version`.
2. Read `/repo/backend/node_modules/.e2e-stamp`.
3. On a missing or different stamp, run `npm ci` in `/repo/backend` with the cache in `/tmp`, then write the stamp. `npm ci` writes only inside `node_modules`, which is the volume.
4. Start `node --no-experimental-webstorage backend` in `/repo` and forward signals.

So the first start after a lock file change reinstalls by itself. The health check has a start period of 600 seconds to cover the install. The frontend and blocks need no volume, because the host builds them (D7). The mount point `backend/node_modules` exists on the host, because the type check needs it there. Preflight refuses a tree without it.

### D7. Frontend and blocks builds

The host builds both: `cd frontend && npm run build` writes `assets/`, and `cd blocks && npm run build` writes `blocks/compiled/`. The read-only mount carries them into `wiki`. Reasons:

- The check `frontend-build` already runs that build on the host in every gate. Vite and Rollup run on Node.js 24.
- An in-container build needs two more Linux package volumes and adds minutes to each start.
- `dev/build/Dockerfile` copies the host-built `assets/` and `blocks/compiled/` too, so both profiles serve the same build.

A missing `assets/index.html` or `blocks/compiled/` makes preflight exit 3 with the build command.

### D8. The release profile

`wiki-release` builds from `dev/build/Dockerfile` with the repository root as the context. It is the real production image, so it checks a release before the tag. It is off by default and slower: the build installs the production packages and a headless shell. The build is user-run. `dev/build/Dockerfile` starts `FROM node:26`, which the fork cannot pin without an edit of an upstream file. See Q5. `run.mjs --release` uses the same seed and check files.

### D9. Mail: Mailpit and the silent service

Mailpit is the catcher, as the user decided. The image is `axllent/mailpit:v1.34.1`, the newest release that is two weeks old. See Q6. `lib/mail.mjs` uses three Mailpit routes: `GET /api/v1/messages`, `GET /api/v1/message/:id`, and `DELETE /api/v1/messages`.

The silent server and the closed port live in a fourth service, `silent`, rather than on the host through `host.docker.internal`. Reasons:

- `host.docker.internal` needs an `extra_hosts` entry on Linux. A service name works the same on every Docker engine.
- The traffic stays inside the stack network, and no host port can collide.
- The service reuses the stack image, so it needs no other image.
- Port 2599 on the same service has no listener, so the kernel refuses a connection at once. That is the closed port of change 15.

`stack/silent.mjs` is the script of `c15/silent.mjs` with no log of addresses. The mail checks point the wiki at `silent:2600` and `silent:2599`.

### D10. Targets and the address guard

| Target | Base address | SQL | Mailpit | Starts and stops |
|---|---|---|---|---|
| `stack` (default) | `http://localhost:3010` | yes, in `db` or the fallback database | yes | yes |
| `laptop` | `http://127.0.0.1:3380` | no | no | no |

Every request goes through one function that compares the origin with the base address. `localhost:3010` and `127.0.0.1:3010` both count as the stack. Any other origin throws before the request. No variable changes the addresses. In every mode, `lib/fallback.mjs` refuses a database on port 5433 or at the host `wiki3-db`. `lib/stack.mjs` acts on the project `wiki3-e2e` only.

The laptop target preflight calls `GET /_api/bootstrap` on port 3380. With no answer, the run exits 3 and prints the start command for the user. The admin credentials come from `E2E_ADMIN_EMAIL` and `E2E_ADMIN_PASSWORD`, or from the gitignored file `dev/e2e/out/laptop-admin.env`. Without either, the run exits 3.

### D11. Fallback without Docker

When `docker` is missing, as in the upstream dev container, the suite boots from source as the upstream skill describes. The dev container brings Node.js 26, PostgreSQL, and Mailpit.

1. Read `config.yml` with `js-yaml` from `backend/node_modules` through `createRequire`.
2. Refuse a `db.port` of 5433, a `db.host` of `wiki3-db`, or a `db.db` of `wikitest`.
3. Run `CREATE DATABASE wikitest` through `pg`. The schema stays `wiki`.
4. Write `config.test.yml` with port 3010, the same server, `db: wikitest`, and `dataPath: ./data-test`.
5. Start the silent server in the suite process on `127.0.0.1:2600`, with 2599 left closed.
6. Spawn `node --no-experimental-webstorage backend` with `CONFIG_FILE=config.test.yml`, in its own process group. Record the process id and its start time from `ps -o lstart=`.
7. The mail settings point at `localhost:1025`, and the API is `http://localhost:8025`.

The stop compares the start time before it signals the process group. It drops `wikitest` and deletes `config.test.yml` and `data-test/`. It never matches a process by name.

### D12. Login and sessions

`lib/api.mjs` keeps the shape of `c10/lib.mjs` and fixes its traps:

- The site id comes from `GET /_api/bootstrap`.
- Admin tries the generated password from `out/state.json` first, then the seeded `12345678`. The seeded default answers `nextAction: changePassword`. The client then calls `PUT .../auth/changePassword` with `strategyId`, `continuationToken`, and a new generated password.
- A login is good only on `authenticated: true`. A `nextAction: 'redirect'` is not a failure.
- On the stack target, a 429 answer runs `DELETE FROM wiki."rateLimits"` in the scratch database and retries once.
- The runner logs in each fixture account once and stores the cookies in `out/state.json`. On the laptop target, a run makes at most four login attempts, under the limit of ten in five minutes.

### D13. Browser and print

The browser runs on the host and opens `http://localhost:3010`, as on 2026-12-14. `lib/browser.mjs` looks in this order. First is `E2E_CHROME`, then the Chrome and Chromium apps in `/Applications`. Next are `google-chrome`, `chromium`, and `chromium-browser` on the `PATH`. Last is the headless shell under `~/.cache/puppeteer/chrome-headless-shell/` of the dev container.

- A full Chrome launches with `headless: true`, `--no-first-run`, and `--no-default-browser-check`. The headless shell launches with `headless: 'shell'`. `--no-sandbox` is added only on Linux under root.
- Each account gets its own browser context with its session cookie. The profile appearance is set through `PUT /_api/users/profile` for light and dark runs.
- Screenshots go to `out/shots/<check file>/<name>.png`.
- Print checks call `page.emulateMediaType('print')` and read computed styles and text. They save a `page.pdf()` render as evidence. No check opens a print dialog.
- With no browser, each browser test calls `t.skip('no browser')`.

### D14. Seed

| Item | Name | Email or path |
|---|---|---|
| Account | Admin | `admin@example.com` on the stack, `E2E_ADMIN_EMAIL` on the laptop |
| Account | Manager | `e2e-manager@example.com` |
| Account | Editor | `e2e-editor@example.com` |
| Account | Reader | `e2e-reader@example.com` |
| Group | Test Editors | rule `test`: match `START`, mode `ALLOW`, path `test`, roles `read:pages`, `write:pages`, `read:history`, `write:tags`. Permissions `list:users` |
| Page | Plain | `test/plain` |
| Page | Managed | `test/managed` |
| Page | Print | `test/print` |

`bin/seed.mjs` runs as Admin:

1. Look up the group by name through `GET /_api/groups`. Create a missing group. Then write the fixture rule and permissions with `PUT /_api/groups/:id`, every run.
2. Look up each account by email. Create a missing account. Manager and Editor join Test Editors. Reader joins no extra group. Then set each group list to the fixture value.
3. Set each password through `PUT /_api/users/:userId/password`. The value comes from `E2E_MANAGER_PASSWORD`, `E2E_EDITOR_PASSWORD`, or `E2E_READER_PASSWORD`, or from `crypto.randomBytes(18).toString('base64url')`.
4. Look up each page by path. Create a missing page as published Markdown.
5. Stack target only: point the mail settings at Mailpit, `mail:1025` or `localhost:1025` in the fallback. Set the instance email delay to `15s`.
6. Write the ids, the passwords, and the sessions to `out/state.json` with the mode `0600`.

### D15. User-run setup

The first setup on the laptop is these user-run commands, in this order:

1. `docker pull node:26.15.0-trixie`
2. `docker pull axllent/mailpit:v1.34.1`
3. `docker compose -p wiki3-e2e -f dev/e2e/compose.yml --profile source build wiki`

`postgres:18.7` is already on the laptop. On another machine, `docker pull postgres:18.7` comes first. After step 3, an agent starts and stops the stack. The release image is `docker compose -p wiki3-e2e -f dev/e2e/compose.yml --profile release build wiki-release`, and it is user-run too.

These steps sit in a group `User prerequisites` before the first task that starts the stack. See D17.

### D16. Check files

Each test name starts with the step id of the manual test plan or the requirement name. Each file restores what it changes in an `after` hook. "SQL" marks a test that needs the scratch database. "Mail" marks a test that needs Mailpit. Both skip on the laptop target.

| File | Specs | What it checks |
|---|---|---|
| `00-smoke` | none | The bootstrap answers. Admin and each fixture account hold a session. A test mail reaches Mailpit (Mail). One screenshot of `test/plain` |
| `08-page-watchers` | `page-watcher-assignment`, `page-watch-audience` | W1 and W4 in the browser. W2 and W9 through the watchers route and the page payload. W3 by polling the inbox of Reader, Manager, and Editor. W5 through the audit log. Editor on the watchers route gets 403 |
| `09-page-notification-delay` | `page-notification-delay` | W6 refuses `2h` with 400. W7 stores `1m`, and a save by Editor keeps it. W8 (Mail) sets the instance delay to `10m` and the page delay to `15s`, then expects the email within 45 seconds |
| `10-page-change-summary` | `page-change-summary` | C1 to C3 and C8 through the inbox API. C4 to C7 in the browser. C9 and C10 (Mail) read the stats line and the compare link of Manager, and their absence for Reader |
| `11-managed-pages` | `page-managers`, `managed-page-publishing`, `managed-page-suggestions` | M1 to M14. Labels, banner, and review card in the browser. Saves, suggestions, decline, accept, withdraw, and the closed switch through the API |
| `12-open-suggestions-warning` | `open-suggestions-warning` | O1 to O7 in the browser. O8 at 390 pixels with no horizontal scroll |
| `13-staged-people-lists` | `staged-people-lists` | S1 to S9 in Watchers. S10 in Managed and the sign-off approvers. S11 in dark with a screenshot |
| `14-site-loading-animation` | `site-loading-animation` | L1, L3, L6 to L10, with reduced motion emulated for L9. One screenshot per preset |
| `15-mail-failure-alert` | `mail-failure-alert` | The whole file is Mail and SQL. B1 to B9, the timeout through `silent:2600`, and the connection failure through `silent:2599`. The reason comes from the row `mailFailure`. The `after` hook points mail back at Mailpit |
| `16-page-print-header` | `page-print-header` | P1 to P6 under the print media type, with a PDF render each. P6 also reads `printQrCode` |

The checks poll the inbox API instead of a table, so they work on the laptop target. Polls stop after 45 seconds.

Known open product notes:

- Page Properties shown to a non-publisher Editor on a managed page. `11-managed-pages` asserts what the spec says: a direct save from Editor answers 403 with `pageManaged`. It asserts nothing about the button, because no spec decides it.
- A compare link to a purged version, and the inbox link for a page with a password lock. Both are left out, because no spec states the outcome. They stay in the manual test plan section Known gaps.

### D17. Task template rule

`openspec/config.yaml`, `rules.tasks`, loses two items. The first starts "Place every local check before the first user-run step". The second starts "For a change that earns a throwaway instance". The section gains these items, as double-quoted strings:

- "End tasks.md with a last group headed `## <n>. User steps`. Put every `user-run:` task in that group and nothing else, except for the two cases of the next rule."
- "Two kinds of user-run task stay ahead of the agent tasks that need them. The go or no-go gate of a conditional change is the first task. A pull, a build, or another user step that a later agent task needs sits in its own group. That group is headed `User prerequisites` and comes directly before the first group that needs it."
- "Never add a task for a review of the diff or for a commit. The user commits outside the task list."
- "Place every local check, and every run of e2e-suite, in a group before the group User steps."
- "For a change that earns a throwaway instance under working rule C, add or extend a check file under dev/e2e/checks/ and run the check e2e-suite. Never add a scratch script outside dev/e2e/. Never add a step against a running dev instance."

`operations.archive.guidance` gains this item:

- "Every unticked task sits in the group User steps before an archive. Name each unticked user step in the archive summary as left to the user. An unticked gate or an unticked task in a group User prerequisites blocks the archive."

The matching text changes in these places:

- `spec-creator.md`: the quality bar for tasks and the conventions for checks name the last group, the prerequisite group, and the suite.
- `feature-builder.md` and `feature-delivery-verification-gated.js`: an unticked task in a group User prerequisites stops the run, as a first `user-run:` gate does today, and hands its commands to the user. A change whose only unticked tasks sit in User steps counts as built. Neither ticks or runs a user-run task.
- `spec-finalizer.md`: a finished change has all artifacts done and every unticked task in the group User steps. The archive summary lists those tasks.
- `.claude/workflows/README.md`: the status `needs-input` covers an unticked prerequisite and a change with only user steps left.

The archive of unticked user steps is an orchestrator default that the user has not yet approved in words. See Q8.

### D18. Secret scan pattern

The new command is `git grep -nE 'AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----' -- ':!package-lock.json'`. In a Markdown table cell, the `|` stays escaped as `\|`. The pattern is stricter, not an exclusion. It matches every PEM private key header. The hint in `en.json` has no dashes. The regex text itself does not match, because `[A-Z ]*` cannot cross the bracket characters.

All nine copies, listed in Context, change in one task group. The positive test builds the header at run time, so no tracked file holds it:

```
printf -- '-----BEGIN %s PRIVATE KEY-----\n' RSA > secret-scan-probe.txt
git grep -nE --untracked 'AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----' -- secret-scan-probe.txt
rm secret-scan-probe.txt
```

The second command prints `secret-scan-probe.txt:1:` with the header and exits 0. After the `rm`, the real check prints nothing and exits 1.

### D19. The check `e2e-suite`

`openspec/config.yaml`, section Local checks, gains a line after `openspec-validate`:

- "e2e-suite: node dev/e2e/bin/run.mjs, expected exit 0 and a last line E2E-RESULT with fail=0. Two cases make it run: tasks.md of the change asks for an instance test, or the change touches dev/e2e/. Otherwise it is skipped. Exit 3 is advisory: a missing image, Docker, browser, or dev/e2e/node_modules, with the fix named."

The tasks rule that lists the ids gains `e2e-suite` after `openspec-validate`. The check tables in the five agents and the workflow guide gain this row:

| id | command | expected |
|---|---|---|
| e2e-suite | `node dev/e2e/bin/run.mjs` | exit 0 and `E2E-RESULT` with `fail=0`. Two cases make it run: tasks.md asks for an instance test, or the change touches `dev/e2e/`. Exit 3 is advisory |

`feature-delivery-verification-gated.js` gains a `CHECKS` entry. Its target is "tasks.md asks for an instance test, or the changed files include dev/e2e/". Its tool is `dev/e2e/node_modules/.bin`, Docker, and the stack images. Its install step is "cd dev/e2e && npm ci, and the user-run setup of design D15". `verification-repair.js` gains the same entry, always skipped with the reason "no change, the repair never starts the stack". A documentation-only scope skips it.

A full run with warm images is designed for at most 10 minutes: start 40 seconds, seed 10 seconds, files 08 to 14 about 6 minutes, file 15 about 90 seconds, and file 16 about 30 seconds. A clean install after a lock file change adds up to 5 minutes to the start, inside the start timeout of 600 seconds. The 15-minute hard limit counts from a healthy stack.

### D20. Delivery wiring

- `feature-delivery-verification-gated.js`, gate step 5, replaces "Follow .claude/skills/throwaway-instance/SKILL.md" with "Run the check e2e-suite: node dev/e2e/bin/run.mjs". Exit 3 maps to advisory under `e2e-suite`. A failed check maps to the reason `instance-failure`. The implementer prompt says to start the wiki only through `dev/e2e/bin/up.mjs` or `run.mjs`. It says to add or extend a check file instead of a scratch script.
- The same prompt drops "When node --version is older and no dev container is available, leave that task unticked". The stack brings Node.js 26. A missing image still leaves the task unticked and names the user-run command.
- `feature-builder.md`, step 6, says the same in prose.
- The safety rules of both scripts gain these sentences: "Never start the wiki except through dev/e2e/. Never act on a Compose project other than wiki3-e2e. Never pull or build an image. Never send a request to a wiki other than localhost:3010 or 127.0.0.1:3380."
- The rule "A script never installs a tool or a dependency" gains one exception: the start of the stack can run `npm ci` inside the package volume of the stack. See Q3.

### D21. Skill, rule file, project instructions, and two Purpose lines

- New fork skill `.claude/skills/e2e-harness/SKILL.md`, as the orchestrator decided. Its body covers the targets, the commands, the profiles, the first setup, and the browser paths on macOS and in the dev container. It also covers the fallback, the print lesson, and the ignore facts: `config.test.yml` is ignored by the upstream line, and `data-test/` is not. It points at the upstream `throwaway-instance` skill for the API traps. The upstream skill stays untouched.
- New rule file `.claude/rules/e2e-harness.md` with `paths:` `dev/e2e/**`, `.node-version`, and `.claude/skills/e2e-harness/**`. It holds the durable facts: the targets, the guards, the project name, the ports, and the images with their tags. It also holds the exit codes, the fixture, and the rule that a new change extends the suite.
- `CLAUDE.md`, GreenSight fork section only:
  - A new paragraph "**Test targets.**": "An agent tests against two wikis only: the Compose test stack that `dev/e2e/` starts on port 3010, and the laptop stack of `../greensight-wiki` on `http://127.0.0.1:3380`. Every command against the dev host or production stays user-run."
  - The paragraph "Fork rule files" gains `e2e-harness`. The paragraph "Agents" names the skill `e2e-harness`.
  - The paragraph "The local check set" gains `e2e-suite`.
  - The paragraph "Node.js" gains: "The test stack in `dev/e2e/` runs the backend under Node.js 26 in a container, so a laptop with an older Node.js still runs instance tests."
- `openspec/config.yaml`, other sections: Layout names `dev/e2e/` and the fork skill. Technology facts name the stack. The Do not add item about Puppeteer says the suite under `dev/e2e/` is not a workspace. The Do not add item about tracked copies and rule F add `dev/e2e/out/`. The apply guidance about a throwaway instance names the suite. The baseline line records the 2026-12-14 failure of `secret-scan` and its fix.
- `openspec/specs/site-loading-animation/spec.md` gets this Purpose:
  "Lets an administrator choose the loading animation of a site, with its color and its speed."
- `openspec/specs/staged-people-lists/spec.md` gets this Purpose:
  "Lets an editor collect additions and removals in the people lists of Page Properties. The editor applies or discards them together, before anything is stored."

### D22. Files the change leaves alone

- Upstream-owned: `.devcontainer/`, `dev/build/Dockerfile`, `dev/build/config.yml`, `.claude/skills/throwaway-instance/SKILL.md`, the root `.gitignore`, and every section of `CLAUDE.md` above the fork section.
- Every file under `backend/`, `frontend/`, `blocks/`, and `dev/helm/`.
- Every file in `../greensight-wiki`.
- The archived task lists that quote the old `secret-scan` command.

## Files by area

- Workspaces `backend/`, `frontend/`, `blocks/`: none.
- `dev/e2e/`: every file in the tree of D1. New.
- Root: `.node-version`. New.
- `.claude/rules/e2e-harness.md` and `.claude/skills/e2e-harness/SKILL.md`. New.
- `.claude/agents/`: `spec-creator.md`, `feature-builder.md`, `spec-finalizer.md`, `code-implementer.md`, `code-reviewer.md`. Edited.
- `.claude/workflows/`: `feature-delivery-verification-gated.js`, `verification-repair.js`, `README.md`. Edited.
- `openspec/config.yaml`, the GreenSight fork section of `CLAUDE.md`, and the Purpose lines of two main specs. Edited.

## Permissions

The change checks no permission and adds none. The seed writes a group with existing names only. The page rule permissions `read:pages`, `write:pages`, `read:history`, and `write:tags` go into the rule `roles`. The global permission `list:users` goes into the group `permissions`. The seed calls admin routes as the root admin, who holds `manage:system`.

## Stored shape and migration

The change alters no stored shape that a committed version can hold. It adds no migration and runs no `db-generate`. The suite writes rows only into the scratch database or the laptop stack, through the public API. The SQL of D12 and D16 touches the scratch database only.

## Sensitive values

The change adds no route, so no new surface returns module settings. The suite reads the mail settings through the existing route, where upstream masks sensitive props. The scratch database has no password, because it trusts its own network and publishes no port. Generated passwords and session cookies live only in `dev/e2e/out/state.json`, mode `0600`, and the stop deletes it. The default `12345678` is the public development default of a fresh instance.

## Locale keys

None.

## Rollback

`git revert` of the commit removes the suite, the stack files, the skill, the rule file, the rule edits, and the Purpose lines. The revert brings back the failing `secret-scan` pattern. Three things stay on the machine and hold nothing tracked: `dev/e2e/node_modules/`, the volume `wiki3-e2e-backend-modules`, and the images. Remove them with `rm -rf dev/e2e/node_modules`, `docker volume rm wiki3-e2e-backend-modules`, and `docker image rm wiki3-e2e/node:26.15.0`. No database outside the stack holds anything from this change.

## Risks / Trade-offs

- [The check files depend on UI text and classes that change with the product] → Each check names its spec requirement. A UI change updates the check file in the same change.
- [A released image on the laptop stack lacks unreleased features] → A failure there answers "is feature X in this image". The report names the target.
- [The backend writes into its own tree at runtime] → The mount is read-only, so such a write fails loudly at the first run. See Q4.
- [A Linux package install in the volume differs from the laptop] → That is the point: the container gets Linux builds. The stamp ties the volume to the lock file and the Node.js version.
- [The release profile builds on the unpinned `node:26` of the upstream Dockerfile] → The build is user-run, and the run report names the image id. See Q5.
- [The fallback connects to the configured database server] → It runs only without Docker. It refuses port 5433 and the host `wiki3-db`. It creates and drops only `wikitest`.
- [A full run takes minutes] → `e2e-suite` runs for two cases only. `--only` narrows a manual run.

## Open Questions

Each item carries the default that these artifacts apply.

- Q1. `data-test/` is not gitignored, and only the fallback writes it now. Default: leave the upstream-owned root `.gitignore` alone. The fallback deletes `data-test/`, and `untracked-config` catches a tracked copy. Alternative: add `/data-test` to the fork lines.
- Q2. Default for `e2e-suite`: it runs for two cases only. Either tasks.md asks for an instance test, or the change touches `dev/e2e/`. Alternative: run it on every change that touches `backend/` or `frontend/`. That adds up to 10 minutes to most gates.
- Q3. Default for packages: the implementer runs `npm install` in `dev/e2e/` once, in task group 1. The first start of the stack runs `npm ci` in the package volume, and a changed stamp runs it again. The workflows never run `npm ci` on the host. Alternative: make every reinstall of the volume a user step.
- Q4. Default: the stack container runs as `root` over a read-only mount of the tree. Alternative: run as the user `node` with a writable mount. That needs matching user ids on Linux hosts and lets the container write into the tree.
- Q5. Default: the release profile builds from the upstream `dev/build/Dockerfile` as it stands, on the unpinned `node:26`. Alternative: a fork-owned copy of that Dockerfile with a pinned base, which then drifts from upstream.
- Q6. Default: `axllent/mailpit:v1.34.1`, two weeks old. Alternatives: `v1.35.1`, the newest, from 2026-12-13. Or `public.ecr.aws/supabase/mailpit:v1.30.2`, which is already on the laptop and needs no pull, but belongs to another project.
- Q7. The prerequisite group of D17 extends the task rule beyond what the brief named. The stack image cannot be built before its Dockerfile exists, so a user step sits between agent groups. Default: adopt the group `User prerequisites`. Alternative: the agent builds the stack image itself once the base image is present. That works only for a build that never asks the keychain.
- Q8. Default, set by the orchestrator and not yet approved by the user in words: the archive goes ahead with unticked tasks in User steps, and the summary names them. Alternative: the finalizer asks the user about each one first.
- Q9. Default for the laptop target: the suite runs the API and browser checks that need no SQL and no email. It restores every setting it changes. It never starts, stops, or pulls the stack. Alternative: keep the suite off the laptop stack until the user names which settings it can change there.
- Q10. Default for the three product notes: assert the server refusal of a non-publisher save, and leave out the purged version and the password lock. Alternative: record today's behavior for all three as expected-current-behavior.
- Q11. The sibling repository `../greensight-wiki` gets no edit here. A matching sentence there, which names the laptop stack as an agent test target, is a follow-up for the user.
