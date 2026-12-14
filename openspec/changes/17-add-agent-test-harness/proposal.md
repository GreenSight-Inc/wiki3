# Proposal

## Why

On 2026-12-14, subagents tested the changes 10 to 15 on throwaway instances. The run worked, but it exposed six gaps in how an agent tests this fork.

- The working test scripts lived in a session scratchpad. They repeat helpers, hold fixed test passwords, and hard-code the Chrome path.
- The laptop default `node` is 24.19. The backend needs Node.js 26, and the delivery workflow had no way to boot it.
- No document names the wikis an agent can test against.
- Checks that need email or a fixed set of accounts needed hand setup.
- User-run tasks sat among agent tasks and blocked the archive until the user spoke.
- The `secret-scan` check fails on every run. It matches an upstream locale hint that only mentions a key header.

The user asked on 2026-12-14 for one change that fixes these gaps. On the same day the user chose a Docker Compose test stack as the way to boot the wiki. The user dropped item 5, the `data-testid` attributes, so this change touches no wiki application code.

## What Changes

- Add an end-to-end suite under `dev/e2e/`. It is a fourth independently installed folder with its own `package.json`, `package-lock.json`, and `node_modules`. It is not part of `backend/`, `frontend/`, or `blocks/`.
- The suite runs on the host under the built-in Node.js test runner, `node --test`, on Node.js 22.12 or later. It drives the Chrome already on the host through `puppeteer-core`. It holds one check file for each feature of the archived changes 08 to 16.
- Add a fork-owned Compose file, `dev/e2e/compose.yml`, with the project name `wiki3-e2e`. Its default profile `source` runs four services:
  - `wiki` runs the working tree from an image built on `node:26.15.0-trixie`, with the repository mounted read-only.
  - `db` is a scratch `postgres:18.7` that lives and dies with the stack.
  - `mail` is Mailpit, `axllent/mailpit:v1.34.1`.
  - `silent` is a tiny helper for the mail timeout checks.
- The wiki is published on `127.0.0.1:3010` and the Mailpit API on `127.0.0.1:8125`. The database port is never published.
- Add an optional Compose profile `release`. It runs the production image built from `dev/build/Dockerfile` in place of `wiki`, for a check before a release tag. The same check files run against it.
- Boot is `docker compose up -d --wait`. Teardown is `docker compose down -v`.
- Image pulls and image builds are user-run, because an agent session cannot read the Docker keychain. After that, an agent starts and stops the stack itself.
- Keep a short fallback for a machine without Docker, such as the upstream dev container. There the suite boots the backend from source against a scratch database, as the upstream skill describes. Every mode refuses port 5433 and the name `wiki3-db`.
- Keep the laptop stack of the sibling repository on `http://127.0.0.1:3380` as the second target, for a check of a released image. The suite refuses every other address.
- Add a re-runnable seed for the fixture of the manual test plan. The fixture is the accounts Admin, Manager, Editor, and Reader, the group Test Editors, and the pages `test/plain`, `test/managed`, and `test/print`. Passwords come from the environment or are generated for each run.
- Add a `.node-version` file at the root with `26.15.0`. It is a hint for the user's own version manager. The Compose image pins the same version.
- Change the tasks rules in `openspec/config.yaml` and the matching text in the agents and the workflow. A change ends with a separate last group of user steps. The finalizer archives a change whose only unticked tasks sit in that group.
- Tighten the `secret-scan` pattern from `BEGIN [A-Z ]*PRIVATE KEY` to a real PEM header, `-----BEGIN [A-Z ]*PRIVATE KEY-----`. All nine copies of the command change together.
- Add the check id `e2e-suite` to the local check set. When the tasks of a change ask for an instance test, or the change touches `dev/e2e/`, the check runs. Otherwise it is skipped. A missing image, Docker, browser, or suite install makes it advisory.
- Wire the suite into `feature-delivery-verification-gated.js` and the `feature-builder` agent. A new change adds or extends a check file instead of writing scratch scripts.
- Add a fork skill, `e2e-harness`, and a fork rule file, `.claude/rules/e2e-harness.md`. The skill records the print lesson: `emulateMediaType('print')` or a PDF render in headless Chrome, with no print dialog.
- Add sentences to the GreenSight fork section of the root `CLAUDE.md`. They name the two test targets, the rule file, the skill, and the new check id. The dev host and production stay user-run.
- Replace the placeholder Purpose of the main specs `site-loading-animation` and `staged-people-lists` with a real one.

## Capabilities

### New Capabilities

- `agent-test-harness`: the suite under `dev/e2e/`. It covers the runner, the entry points, the two targets and their boundaries, and login. It also covers screenshots, print renders, the check files, the fallback without Docker, and the run time limit.
- `e2e-test-stack`: the Compose stack. It covers the services, the pinned images, the ports, the project name, the volumes, the two profiles, and the user-run pulls and builds.
- `test-mail-catcher`: Mailpit as the catcher, with its API as the only way a check reads mail. It also covers the silent server and the closed port for mail failure checks.
- `test-fixture-seed`: the fixed test fixture and the re-runnable seed against either target, with its password rules.
- `change-delivery-workflow`: the shape of a task list, the archive rule for unticked tasks, and the `secret-scan` pattern. It also covers the `e2e-suite` check and how the delivery workflow runs instance tests.

### Modified Capabilities

- None. No requirement of an existing spec changes. The check files test those specs as they stand. The Purpose fix of two main specs is an edit of their overview, not of a requirement.

## Impact

- Workspaces: none of `backend/`, `frontend/`, or `blocks/` changes. The host builds `assets/` and `blocks/compiled/` with the existing build commands, and the stack serves them.
- New files: `dev/e2e/` with its own `package.json`, its Compose file, and its stack Dockerfile. Also the root `.node-version`, `.claude/rules/e2e-harness.md`, and `.claude/skills/e2e-harness/SKILL.md`.
- Edited files: `openspec/config.yaml` and the five agents under `.claude/agents/`. Also the two workflow scripts, `.claude/workflows/README.md`, and the GreenSight fork section of `CLAUDE.md`. Also the Purpose lines of `openspec/specs/site-loading-animation/spec.md` and `openspec/specs/staged-people-lists/spec.md`.
- Rule file and design: no rule file or design under `dev/specs/` covers end-to-end tests today. This change adds `.claude/rules/e2e-harness.md`.
- Upstream-owned files stay untouched. These include `.devcontainer/`, `dev/build/Dockerfile`, `.claude/skills/throwaway-instance/SKILL.md`, and the root `.gitignore`.
- Stored shape: the change alters no stored shape that a committed version can hold. It adds no migration.
- Permissions: the change checks no permission and adds none. The seed grants the existing page rule permissions `read:pages`, `write:pages`, `read:history`, and `write:tags` and the existing global permission `list:users`.
- Locale keys: none.
- New npm dependencies, all in `dev/e2e/package.json` from the npm registry:
  - `puppeteer-core` 26.1.0 drives the browser on the host. The Do not add list in `openspec/config.yaml` keeps it out of every workspace.
  - `pg` 8.23.1 serves the fallback without Docker only. It is the version the backend uses.
  - es-toolkit and Temporal cover neither need.
- New container images, all from Docker Hub with exact tags: `node:26.15.0-trixie` as the base of the stack image, and `axllent/mailpit:v1.34.1`. The image `postgres:18.7` is already on the laptop.
- Sibling repository: nothing in `../greensight-wiki` changes. A matching sentence there is a follow-up for the user.
- Verification tier: the check set plus one full run of the suite on the Compose stack. The suite itself is the deliverable, so its run is the proof. The runs of 2026-12-14 were flows with real state under working rule C.

## Non-goals

- No `data-testid` attributes in Vue templates, and no other change to wiki application code under `backend/`, `frontend/src`, or `blocks/`.
- No edit of `.devcontainer/` or `dev/build/Dockerfile`, which are upstream-owned. The stack reads `dev/build/Dockerfile` for the `release` profile only.
- No change to any file in `../greensight-wiki`.
- No start, stop, or image pull of the laptop stack by the suite. The user runs those.
- No test against the dev instance on port 3000, the dev database container `wiki3-db` on port 5433, the dev host, or production.
- No Node.js download onto the laptop. Node.js 26 comes with the stack image.
- No browser inside the stack. The browser stays on the host.
- No check file for change 07, the revision sign-off.
- No parallel run of the check files in this change.
- No continuous integration job in `.github/workflows/` for the suite.

## Open Questions

- See design.md, section Open Questions. Each item there carries the default that these artifacts apply.
