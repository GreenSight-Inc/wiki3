# page-notification-delay Specification

## Purpose
Lets a page set its own waiting time before the change email goes to its watchers. A page without a value uses the email delay of the instance.

## Requirements

### Requirement: Optional email delay per page

Every page SHALL have an optional email delay. The value SHALL be empty or a duration written as whole digits and one unit letter: `s` for seconds, `m` for minutes, or `h` for hours, such as `30s`, `10m` or `1h`. The value SHALL be at least 1 second and at most 1 hour. A new page SHALL start with no value.

#### Scenario: New page starts empty

- **WHEN** an editor creates a page and sends no email delay
- **THEN** the page answer for a caller with `manage:pages` reports no email delay

#### Scenario: Value outside the limits is refused

- **WHEN** a caller saves a page with the email delay `2h`, `0m`, `1.5m` or `soon`
- **THEN** the API answers 400 and saves nothing of that request

#### Scenario: Empty value clears the delay

- **WHEN** a caller with `manage:pages` on the page saves it with the email delay set to null
- **THEN** the page answer reports no email delay and the page uses the delay of the instance

### Requirement: Who sets the email delay

Only a caller with `manage:pages` on the page SHALL change the email delay. A save from any other caller SHALL succeed and SHALL leave the stored value as it was. A new page created by a caller without `manage:pages` SHALL start with no value. No new permission SHALL be added.

#### Scenario: Page manager sets a value

- **WHEN** a caller with `manage:pages` on the page saves it with the email delay `10m`
- **THEN** the page answer for that caller reports `10m` and later reads return `10m`

#### Scenario: Author without manage:pages saves the page

- **WHEN** a caller with `write:pages` and without `manage:pages` saves the page and sends a different email delay
- **THEN** the save succeeds and the stored email delay is unchanged

#### Scenario: Page locked against edits

- **WHEN** a caller with `manage:pages` saves a page that is locked against edits
- **THEN** the API answers 423 and the stored email delay is unchanged

### Requirement: The delay sets when a watcher email is due

When a change creates a new unread `watchedPage` entry for a watcher, the email of that entry SHALL be due after the email delay of the page. When the page has no value, the email SHALL be due after the email delay of the instance. The delay SHALL count from the time the entry is written. The existing cadence SHALL stay: one email per window, then no further email until the entry is read.

#### Scenario: Page with a longer delay

- **WHEN** the instance delay is 3 minutes, the page delay is `20m`, and a watcher has no unread entry for the page and the page is saved
- **THEN** the watcher gets one in-app entry at once and the email goes about 20 minutes later

#### Scenario: Page with a shorter delay

- **WHEN** the instance delay is 3 minutes, the page delay is `30s`, and a watcher has no unread entry for the page and the page is saved
- **THEN** the email goes about 30 seconds later and not after 3 minutes

#### Scenario: Page without a value

- **WHEN** the instance delay is 3 minutes, the page has no delay, and a watcher has no unread entry for the page and the page is saved
- **THEN** the email goes about 3 minutes later

#### Scenario: Burst of edits inside the window

- **WHEN** the page is saved five times inside the page delay
- **THEN** the watcher gets one entry that counts five and one email that covers all five

#### Scenario: Entry already emailed

- **WHEN** the watcher was emailed about the page and has not read the entry, and the page is saved again
- **THEN** the entry counts the new change and no further email is sent

#### Scenario: Delay changed while an entry waits

- **WHEN** a watcher has a pending entry for the page and a manager then changes the page delay
- **THEN** the email of that entry keeps its due time, and the next new entry takes the new value

#### Scenario: Watcher reads the page inside the window

- **WHEN** a watcher opens the page before the email is due
- **THEN** the entry is marked read and the next change creates a new entry that takes the delay then in force

#### Scenario: Deleted page

- **WHEN** a watched page is deleted
- **THEN** the email of the deletion entry is due after the delay of the instance, because the page and its value are gone

### Requirement: Other categories keep the instance delay

The page email delay SHALL NOT change when any notification category other than `watchedPage` is emailed. This covers `watchedPageComment`, `commentReply`, `mention`, `pageCreated`, `pageDeleted`, `pageLifecycle`, `reviewRequested`, `signOffRequested`, `signOffChangesRequested` and `feedbackStatus`.

#### Scenario: Comment on a page with its own delay

- **WHEN** a page has the delay `20m` and a commenter posts on it and a watcher has no unread comment entry
- **THEN** the `watchedPageComment` email is due after the delay of the instance

### Requirement: Fallback is shown to the manager

The page properties panel SHALL show an email delay field to a caller with `manage:pages` on the page. The field SHALL show the delay of the instance as its placeholder and in its hint while the page has no value. The panel SHALL NOT show the field to any other caller. An invalid entry SHALL show an error and SHALL NOT save.

#### Scenario: Manager opens a page without a value

- **WHEN** a manager opens the page properties of a page with no email delay and the instance delay is `3m`
- **THEN** the field is empty and shows `3m` as the wiki default

#### Scenario: Manager enters an invalid value

- **WHEN** a manager types `2h` in the field
- **THEN** the field shows an error that names the limit and the save of the panel does not send the value

#### Scenario: Author without manage:pages opens the panel

- **WHEN** a caller with `write:pages` and without `manage:pages` opens the page properties
- **THEN** the panel shows no email delay field

### Requirement: The delay is not part of a version

The email delay SHALL NOT be recorded in a page version. Restoring a version SHALL leave the email delay as it is. A duplicated page and a page started from a template SHALL start with no value.

#### Scenario: Restore an old version

- **WHEN** a manager sets `10m` and later restores a version recorded before that
- **THEN** the email delay is still `10m`

#### Scenario: Duplicate a page

- **WHEN** an author duplicates a page whose email delay is `10m`
- **THEN** the copy has no email delay

### Requirement: Existing pages after the upgrade

After the upgrade from the earlier commit, every existing page SHALL have no email delay. Watcher email timing SHALL be the same as before the upgrade for every page until a manager sets a value.

#### Scenario: Installation on the earlier commit upgrades

- **WHEN** an installation on the earlier commit runs the migration
- **THEN** every page reads with no email delay and a watcher email is due after the delay of the instance

### Requirement: No secret is exposed

The change SHALL NOT place a secret in an API response, a log line, or a tracked file. The email delay and the instance delay are not secrets. The page answer SHALL carry them only for a caller with `manage:pages` on the page.

#### Scenario: Page answer for a reader

- **WHEN** a caller with `read:pages` and without `manage:pages` reads the page
- **THEN** the answer carries neither the page email delay nor the instance delay
