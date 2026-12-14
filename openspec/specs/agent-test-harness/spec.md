# agent-test-harness Specification

## Purpose

Gives an agent or a developer one end-to-end suite. The suite starts a disposable wiki, seeds it, drives its API and a real browser, and stops it. The suite keeps the tests of each fork feature in the repository so later changes reuse them.

## Requirements

### Requirement: Suite home and install

The suite SHALL live in its own folder with its own package manifest, lock file, and installed packages. Installing or running it SHALL change nothing in the backend, frontend, or blocks workspaces. No workspace manifest SHALL list a browser automation package.

#### Scenario: Developer installs the suite

- **WHEN** a developer runs a clean install in the suite folder
- **THEN** the packages land in the suite folder only
- **AND** the manifests of the backend, frontend, and blocks workspaces stay unchanged

#### Scenario: Suite runs before its install

- **WHEN** an agent starts a run while the suite packages are missing
- **THEN** the run reports the result advisory, names the install command, and runs no check

### Requirement: Suite runs on the host Node.js

The suite and its browser SHALL run on the host under Node.js 22.12 or later. Only the wiki needs Node.js 26, and the stack image brings it. An older host Node.js SHALL make the run advisory.

#### Scenario: Laptop with Node.js 24.19

- **WHEN** an agent starts a run on the laptop with Node.js 24.19
- **THEN** the suite runs on Node.js 24.19 and the wiki runs on Node.js 26 inside the stack

### Requirement: One entry point per action

The suite SHALL offer four commands: a full run, a start with seed, a seed of a target, and a stop. A full run SHALL start the target, seed it, run the checks, and stop it in that order. The stop SHALL run after a failed check, a timeout, and an interrupt too.

#### Scenario: Full run with a failing check

- **WHEN** an agent starts a full run and one check fails
- **THEN** the run still stops the stack and removes its scratch state
- **AND** the run exits with a failure code and names the failed check

#### Scenario: Agent interrupts a run

- **WHEN** the agent interrupts a full run while the stack starts
- **THEN** the suite stops the stack before it exits

### Requirement: Two named targets

The suite SHALL test against one of two targets. The stack target SHALL be the Compose stack on `http://localhost:3010`, or the source boot of the fallback on the same address. The laptop target SHALL be the laptop stack of the sibling deployment repository on `http://127.0.0.1:3380`. The stack target SHALL be the default.

#### Scenario: Agent picks no target

- **WHEN** an agent starts a full run with no target named
- **THEN** the suite starts and tests the Compose stack

#### Scenario: Agent picks the laptop target

- **WHEN** an agent starts a run against the laptop target and the laptop stack answers on port 3380
- **THEN** the suite seeds and tests that stack and starts nothing of its own

#### Scenario: Laptop stack is down

- **WHEN** an agent starts a run against the laptop target and nothing answers on port 3380
- **THEN** the run reports the result advisory and names the command the user runs to start the stack
- **AND** the suite starts, stops, and pulls nothing for the laptop stack

### Requirement: Forbidden addresses

The suite SHALL refuse to send a request to any wiki other than the two targets. In every mode it SHALL refuse a database on port 5433 or in the container `wiki3-db`. It SHALL refuse port 3000. No setting or environment value SHALL lift these refusals.

#### Scenario: Base address points at the dev instance

- **WHEN** an agent sets the base address of a run to port 3000 or to a remote host
- **THEN** the suite stops before the first request with a message that names the refused address

#### Scenario: Fallback finds the dev database

- **WHEN** the fallback without Docker finds the configured database server on port 5433 or at the host `wiki3-db`
- **THEN** the suite stops with a message and creates no database

### Requirement: Fallback without Docker

On a machine without Docker, such as the upstream dev container, the suite SHALL boot the backend from source on port 3010. It SHALL use a scratch database named `wikitest` in the configured server and the Mailpit already there. Its stop SHALL end only its own process and drop only `wikitest`.

#### Scenario: Dev container run

- **WHEN** an agent runs the suite in the dev container, which has Node.js 26 and no Docker
- **THEN** the suite creates `wikitest`, boots the backend against it, and runs the checks
- **AND** the stop ends its own backend process, drops `wikitest`, and deletes the test configuration and data folder

#### Scenario: Dev instance runs at the same time

- **WHEN** a dev instance runs on port 3000 in the dev container and the suite stops its own instance
- **THEN** the dev instance keeps running and its database stays untouched

### Requirement: Login with the known traps

The suite SHALL log in through the local strategy with the site id from the bootstrap route. It SHALL try the changed admin password before the seeded default. It SHALL complete a forced password change. It SHALL read a login as good from the authenticated flag alone.

#### Scenario: Fresh stack

- **WHEN** the suite logs in as the seeded admin on a fresh stack
- **THEN** it completes the forced password change and holds a session

#### Scenario: Rate limit on the stack target

- **WHEN** a run on the stack target meets the login rate limit
- **THEN** the suite clears the rate limit rows in the scratch database and retries once

#### Scenario: Rate limit on the laptop target

- **WHEN** a run targets the laptop stack
- **THEN** the suite logs in each fixture account at most once and reuses the session

### Requirement: Browser on the host

Browser checks SHALL drive a Chrome or Chromium binary already on the host, in headless mode, against the target address. They SHALL find it on macOS and in the dev container. With no browser, each browser check SHALL report skipped with the reason.

#### Scenario: macOS laptop with Chrome

- **WHEN** a browser check runs on a macOS laptop with Google Chrome in the Applications folder
- **THEN** the suite drives that Chrome headless and downloads no browser

#### Scenario: Machine without a browser

- **WHEN** a browser check runs and no browser binary is found
- **THEN** the check reports skipped with the reason "no browser"
- **AND** the run does not count it as passed

### Requirement: Print checks without a dialog

A check of print output SHALL render the page with the print media type in headless Chrome, or render it to a PDF file. No check SHALL open a print dialog.

#### Scenario: Print header check

- **WHEN** the print check of the last-edited line runs
- **THEN** the suite reads the line from the page under the print media type
- **AND** it saves a PDF render as evidence

### Requirement: One check file per feature

The suite SHALL hold one check file for each feature of the archived changes 08 to 16. Each check SHALL name the requirement or the manual test plan step it covers. A check that needs SQL or Mailpit SHALL report skipped on the laptop target.

#### Scenario: Run on the laptop target

- **WHEN** an agent runs the suite against the laptop stack
- **THEN** the checks that need SQL or email report skipped with their reason

#### Scenario: Same checks on the release image

- **WHEN** an agent runs the suite on the release profile of the stack
- **THEN** the same check files run with no change

### Requirement: Checks restore what they change

A check file SHALL return each site setting and each fixture page property that it changes to the value it found. It SHALL do so after a failure too.

#### Scenario: Print check turns a switch off

- **WHEN** the print check turns off the site switch "Last Edited By" and then fails
- **THEN** the switch is on again after the check file ends

### Requirement: Run result and time limit

A full run SHALL report the counts of passed, failed, and skipped checks. A pass SHALL need zero failed checks and at least one passed check. A run where every check skipped SHALL report advisory. A full run on the stack target SHALL take at most 10 minutes with warm images and SHALL stop at 15 minutes.

#### Scenario: Run exceeds the hard limit

- **WHEN** a full run reaches 15 minutes
- **THEN** the suite stops the checks, stops the stack, and reports a failure that names the timeout

#### Scenario: Every check skipped

- **WHEN** every check of a run reports skipped
- **THEN** the run reports advisory and never passed

### Requirement: No secret in suite output or tracked files

No tracked file of the suite SHALL hold a password, a token, a session cookie, or a private key. Generated passwords and sessions SHALL live only in a gitignored output folder, and the stop SHALL delete them. No log line or report of the suite SHALL print a password or a session cookie.

#### Scenario: Developer inspects the tree after a run

- **WHEN** a developer runs `git status --short` after a full run
- **THEN** no file with a password or a session appears outside the gitignored folders

#### Scenario: Agent reads the run report

- **WHEN** an agent reads the report of a run
- **THEN** the report names the accounts by their fixture names and holds no password
