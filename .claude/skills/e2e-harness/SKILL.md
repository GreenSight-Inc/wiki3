---
name: e2e-harness
description: Start, seed, check, and stop a disposable wiki with the end-to-end suite in dev/e2e/. The targets are the Compose test stack (port 3010) and the laptop stack (port 3380). Use it for an instance test that a change earns under working rule C, and to add or extend a check file. Never use it against the dev instance on port 3000.
---

# The end-to-end suite

The suite in `dev/e2e/` is how an agent tests a running wiki in this fork. It replaces scratch scripts. The durable facts are in `.claude/rules/e2e-harness.md`, and `dev/e2e/README.md` lists every command.

## When to use it

- A change earns an instance test under working rule C: new UI that meets a stylesheet written elsewhere, or a flow with real state such as a login, an upload, or a save.
- A change touches `dev/e2e/`.
- tasks.md asks for an instance test. Then the check `e2e-suite` runs in the gate.

A small change does not earn it. The check set is the right check for nearly everything.

## Commands

Every command runs from the repository root.

```sh
node dev/e2e/bin/run.mjs                 # start, seed, run every check file, stop
node dev/e2e/bin/run.mjs --only 08,09    # only the files with these number prefixes
node dev/e2e/bin/run.mjs --keep          # leave the stack running after the run
node dev/e2e/bin/up.mjs                  # start and seed, leave it running
node --test dev/e2e/checks/08-page-watchers.test.mjs   # one file against a running stack
node dev/e2e/bin/seed.mjs                # seed a running target again
node dev/e2e/bin/down.mjs                # stop the stack and delete the run state
cd dev/e2e && npm run test:unit          # the guard and Compose unit tests
```

Read the last line of a run, `E2E-RESULT: pass=<n> fail=<n> skip=<n> ...`. Exit 0 is a pass. Exit 1 is a fail. Exit 3 is advisory: the line `E2E-ADVISORY` names what is missing and the fix. Report exit 3 as advisory, never as passed.

## Targets

- `stack`, the default: the Compose project `wiki3-e2e` on `http://localhost:3010`, with a scratch database and Mailpit. The suite starts and stops it.
- `laptop`: the laptop stack of `../greensight-wiki` on `http://127.0.0.1:3380`, with `--target laptop`. The user starts it. The suite never starts, stops, or pulls it. The admin login comes from `E2E_ADMIN_EMAIL` and `E2E_ADMIN_PASSWORD`, or from `dev/e2e/out/laptop-admin.env`. The checks that need SQL or Mailpit skip there.

Every other address is refused, port 3000 included. The dev host and production stay user-run.

## Profiles

- `source`, the default, runs the working tree from the image `wiki3-e2e/node:26.15.0` with the tree mounted read-only.
- `release`, with `--release`, runs the production image `wiki3-e2e/wiki-release:local` built from `dev/build/Dockerfile`. The same check files run against it.

## First setup

The pulls and the builds are user steps, because an agent session cannot read the Docker keychain. Hand these commands to the user, in this order:

```sh
docker pull node:26.15.0-trixie
docker pull axllent/mailpit:v1.34.1
docker compose -p wiki3-e2e -f dev/e2e/compose.yml --profile source build wiki
```

The release image is `docker compose -p wiki3-e2e -f dev/e2e/compose.yml --profile release build wiki-release`, and it is user-run too. After the images exist, the agent starts and stops the stack itself. The agent runs `cd dev/e2e && npm ci`, `cd frontend && npm run build`, and `cd blocks && npm run build` on the laptop.

## Browser paths

The browser runs on the host. The lookup tries `E2E_CHROME`, then `/Applications/Google Chrome.app` and `/Applications/Chromium.app` on macOS. Next it tries `google-chrome`, `chromium`, and `chromium-browser` on the `PATH`. Last it tries the headless shell under `~/.cache/puppeteer/chrome-headless-shell/` in the dev container. With no browser, each browser check skips with the reason "no browser".

## The print lesson

Never open a print dialog. A print check calls `page.emulateMediaType('print')`, reads the computed styles and the text, and saves a `page.pdf()` render as evidence. `printRender` in `dev/e2e/lib/browser.mjs` does both.

## Fallback without Docker

On a machine without Docker, such as the upstream dev container, the stack target boots the backend from source on port 3010. It creates the scratch database `wikitest` on the server of `config.yml`, writes `config.test.yml`, and uses the Mailpit of the dev container. It refuses port 5433, the host `wiki3-db`, and a configured database already named `wikitest`. The stop drops `wikitest` and deletes `config.test.yml` and `data-test/`. The fallback needs Node.js 26 on the host.

The upstream line `/config.test.yml` in the root `.gitignore` ignores `config.test.yml`, although the upstream skill says otherwise. `data-test/` is not ignored, so the stop deletes it, and the check `untracked-config` catches a tracked copy.

## Writing a check file

- Name the file after the change that owns the feature: `checks/<nn>-<feature>.test.mjs`. A later change extends the file of the feature it touches.
- Start each test name with the step id of the manual test plan or the requirement name.
- Read the run with `checkContext()` from `lib/api.mjs`. It gives the site id, the fixture pages, and one client per fixture account: `admin`, `manager`, `editor`, and `reader`.
- Call `needSql(t)` before SQL and `needMail(t)` before Mailpit, so the test skips on the laptop target. Call `needBrowser(t, browser)` before a browser step.
- Restore every setting and page property the file changes in an `after` hook, so the next file starts clean.
- Poll the inbox API instead of a table, with `waitFor` from `lib/wait.mjs`. A poll stops after 45 seconds.

## The API traps

The upstream `throwaway-instance` skill names four login traps. The site id comes from `GET /_api/bootstrap`. The seeded admin must change its password. Only `authenticated: true` means a good login. The rate limit counts every attempt. `lib/api.mjs` handles all four. Read that skill for the other traps of the API.
