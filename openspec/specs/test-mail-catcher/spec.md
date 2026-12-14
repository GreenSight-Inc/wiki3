# test-mail-catcher Specification

## Purpose

Lets the suite check email unattended. Mailpit catches every message from the test wiki and hands it to the checks over HTTP. A silent server stands in for a mail host that never answers.

## Requirements

### Requirement: Mailpit catches every message

On the stack, the wiki SHALL send its email to the Mailpit service over SMTP inside the stack network. Mailpit SHALL keep every message and deliver none. The mailbox SHALL start empty with each stack.

#### Scenario: Wiki sends a watcher email

- **WHEN** the test wiki sends a watcher email
- **THEN** Mailpit keeps it with its recipients, subject, text, and HTML
- **AND** no message leaves the machine

### Requirement: Checks read mail through the Mailpit API only

A check SHALL read mail only through three Mailpit routes. The routes list the messages, read one message with its text and HTML, and delete all messages. On the stack the API SHALL answer on `127.0.0.1:8125`.

#### Scenario: Check lists the messages for one recipient

- **WHEN** a check lists the messages and filters them by the address of Reader
- **THEN** it receives each message for Reader with its id, recipients, subject, and time

#### Scenario: Check reads one message

- **WHEN** a check reads a message by its id
- **THEN** it receives the plain text and the HTML of that message

#### Scenario: Check clears the mailbox

- **WHEN** a check deletes all messages
- **THEN** the next list answers with no message

### Requirement: Same checks on the dev container Mailpit

Without Docker, the suite SHALL use the Mailpit that the dev container already runs, on its SMTP port 1025 and its API port 8025. The check files SHALL need no change for it.

#### Scenario: Run in the dev container

- **WHEN** an agent runs the mail checks inside the upstream dev container
- **THEN** the checks read their messages from the Mailpit on port 8025

### Requirement: Silent server and closed port

The suite SHALL offer a silent server that accepts each TCP connection and never sends a byte. It SHALL offer a closed port next to it, where a connection fails at once. On the stack both SHALL live in the service `silent`, on ports 2600 and 2599.

#### Scenario: Mail timeout check

- **WHEN** a check points the wiki mail settings at the silent server and triggers an email
- **THEN** the wiki gives up after its greeting timeout and records the reason `timeout`

#### Scenario: Mail connection check

- **WHEN** a check points the wiki mail settings at the closed port and triggers an email
- **THEN** the send fails at once and the wiki records the reason `connection`

### Requirement: Laptop target leaves mail alone

On the laptop target, the suite SHALL change no mail setting of the laptop stack. Checks that need email SHALL report skipped there.

#### Scenario: Mail check on the laptop target

- **WHEN** the change summary email check runs against the laptop stack
- **THEN** it reports skipped with the reason "needs the mail catcher"

### Requirement: No secret in caught mail output

No caught message SHALL reach a tracked file. A run report SHALL quote no password reset link or login link from a caught message.

#### Scenario: Password reset email in a check

- **WHEN** a check triggers a password reset email
- **THEN** the run report names the subject and the recipient and omits the reset link
