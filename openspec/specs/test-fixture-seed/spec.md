# test-fixture-seed Specification

## Purpose

Gives every check and every manual tester the same starting wiki. The seed creates the fixture of the manual test plan on either target and can run again with no harm.

## Requirements

### Requirement: Fixture accounts

The seed SHALL provide four accounts. Admin SHALL be the root administrator of the target. Manager and Editor SHALL be members of the group Test Editors. Reader SHALL belong to no group besides Users.

#### Scenario: Fresh stack

- **WHEN** the seed runs on a fresh test stack
- **THEN** the accounts Manager, Editor, and Reader exist and can log in
- **AND** Admin is the seeded root administrator with a changed password

### Requirement: Fixture group

The seed SHALL provide the group Test Editors. Its one page rule SHALL allow `read:pages`, `write:pages`, `read:history`, and `write:tags` on the path `test` and every path under it. The group SHALL hold the global permission `list:users` and no other global permission.

#### Scenario: Editor opens a fixture page

- **WHEN** Editor opens `test/plain`
- **THEN** Editor reads the page, edits it, and opens its history

#### Scenario: Editor opens a page outside the fixture

- **WHEN** Editor opens a page outside the path `test`
- **THEN** Editor holds no write right on it from the group Test Editors

### Requirement: Fixture pages

The seed SHALL provide the published pages `test/plain`, `test/managed`, and `test/print`. Each page SHALL hold a few lines of Markdown text.

#### Scenario: Reader opens the fixture pages

- **WHEN** Reader opens each of the three fixture pages
- **THEN** each page shows its text

### Requirement: Re-runnable seed

The seed SHALL look up each account, the group, and each page before it creates one. A second run SHALL create no duplicate. It SHALL reset the rule and the permissions of the group and the group membership of each fixture account to the fixture values.

#### Scenario: Seed runs twice

- **WHEN** the seed runs twice on the same target
- **THEN** the target holds one account per fixture name, one group Test Editors, and one page per fixture path

#### Scenario: A previous check changed the group

- **WHEN** the group Test Editors lost a role in an earlier run and the seed runs again
- **THEN** the group holds the fixture roles again

### Requirement: Passwords from the environment or generated

A set environment variable SHALL give the password of its account. Otherwise it SHALL generate a new random password for each fixture account in each run and set it through the admin API. No password SHALL come from a tracked file.

#### Scenario: No password variables are set

- **WHEN** the seed runs with no password variables set
- **THEN** it generates a password for Manager, Editor, and Reader and sets each one
- **AND** it writes them only to the gitignored output folder of the run

#### Scenario: Laptop target without admin credentials

- **WHEN** the seed targets the laptop stack and no admin email or password variable is set
- **THEN** it stops with an advisory message that names the two variables
- **AND** it sends no login attempt

### Requirement: Seed on the stack target configures mail

On the stack target, the seed SHALL point the wiki mail settings at Mailpit. It SHALL set the instance email delay to a short value for the checks. On the laptop target, it SHALL change no mail setting and no instance setting.

#### Scenario: Stack seed

- **WHEN** the seed runs on the test stack
- **THEN** the wiki sends its email to the Mailpit service of the stack

#### Scenario: Laptop seed

- **WHEN** the seed runs on the laptop stack
- **THEN** the mail settings of the laptop stack stay as they were

### Requirement: Seed output for the checks

The seed SHALL write the site id, the account ids, the group id, and the page ids to the output folder of the run. Checks SHALL read the fixture from there instead of looking it up again.

#### Scenario: Check needs the page id of test/plain

- **WHEN** a check starts after the seed
- **THEN** it reads the page id of `test/plain` from the seed output

### Requirement: No secret in seed output or tracked files

The seed SHALL print no password and no session cookie. Its output file SHALL live in the gitignored output folder, and the teardown SHALL delete it.

#### Scenario: Agent reads the seed log

- **WHEN** an agent reads the log of a seed run
- **THEN** the log names each account by its fixture name and email and holds no password
