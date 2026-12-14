# page-change-summary Specification

## Purpose
Tells a watcher what changed in a page, and lets the watcher open the two versions side by side from a link in the notification.

## Requirements

### Requirement: Summary in a watch notification
A watch notification for an edit or a move SHALL carry a change summary when the recipient holds `read:history` on the page. The summary SHALL be a stats line and a compare link. The notification SHALL still name the person who made the change. The same SHALL hold for the email and for the in-app entry, except that the in-app entry SHALL carry the link and no stats line.

#### Scenario: Watcher who reads history
- **WHEN** an editor saves a watched page and the watcher holds `read:history` on it
- **THEN** the watcher email names the editor, shows a stats line, and links to a comparison of the version before the save and the version the save made

#### Scenario: Watcher who reads the page only
- **WHEN** an editor saves a watched page and the watcher holds `read:pages` but not `read:history`
- **THEN** the email and the inbox entry read exactly as they did before this change
- **AND** neither carries a stats line or a compare link

#### Scenario: Move of a page
- **WHEN** an editor moves a watched page and the watcher holds `read:history`
- **THEN** the email carries a compare link and the stats line reads that the text did not change

### Requirement: Versions the summary covers
For a watcher, the summary SHALL cover the changes since the watcher last read the page. It SHALL run from the version before the first version that the unread entry absorbed to the latest version that entry absorbed. When the first absorbed version is the first version of the page, the comparison SHALL start from the empty page. A summary SHALL never cover a version that the watcher already read.

#### Scenario: Several saves before the watcher reads
- **WHEN** a page is saved three times and the watcher reads none of them
- **THEN** one entry counts three updates and its summary runs from the version before the first save to the version of the third save

#### Scenario: Watcher reads, then the page changes again
- **WHEN** the watcher opens the page and a new save follows
- **THEN** the new entry summary starts at the version the watcher read

### Requirement: Stats line
The stats line SHALL show the lines added, the lines removed, and the number of changed sections between the two versions of the page source. When the source did not change, the line SHALL say so. When a version is too large to count, the line SHALL say so and the compare link SHALL still appear. When the line count is only approximate, the line SHALL say that it is approximate.

#### Scenario: Small edit
- **WHEN** a save adds 42 lines and removes 7 lines in 3 places
- **THEN** the stats line reads `+42 / -7 lines (changed sections: 3)`

#### Scenario: Large page
- **WHEN** the two versions together have more lines than the exact count allows
- **THEN** the stats line shows added and removed totals marked as approximate
- **AND** the save request is not slowed, because nothing is counted on the request path

### Requirement: Cost of the stats is bounded
A save SHALL write one event and compute no stats. The stats SHALL be computed once for each pair of versions in one mail run, no matter how many recipients share the pair. The count SHALL stop at fixed limits of line count and text size. A mail with many entries SHALL carry stats for a fixed number of entries and links for the rest.

#### Scenario: Many watchers
- **WHEN** 200 watchers hold `read:history` and one page is saved
- **THEN** the stats for that pair of versions are computed once

#### Scenario: Digest of many entries
- **WHEN** one digest lists 50 page changes
- **THEN** only the first 10 entries carry a stats line, and every entry with a right to compare carries a link

### Requirement: Compare link
The compare link SHALL be the page address of the notification with a `compare` query that names two version ids, written `compare=<from>,<to>`. An empty `from` SHALL mean the empty page. A link SHALL be absent when the page has no recorded version for the event, when the page is deleted, and when the page is behind a password. The link SHALL not carry a secret.

#### Scenario: Link for an edit
- **WHEN** a watcher with `read:history` receives the email for an edit
- **THEN** the link opens the page and then the history view on the named pair

#### Scenario: Password-protected page
- **WHEN** a page is behind a password at the time the mail is sent
- **THEN** the email carries no stats line and no compare link

#### Scenario: Deleted page
- **WHEN** a watcher is told that a page was deleted
- **THEN** the entry carries no compare link

### Requirement: Opening the history view from a link
The page address `/i/<pageId>` SHALL keep its query when it redirects to the page. A page opened with a valid `compare` query SHALL open the history view with side A on the first version and side B on the second. The view SHALL show the two versions side by side, as it does when a reader picks them by hand. The `compare` query SHALL be removed from the address after it is used.

#### Scenario: Reader with the permission
- **WHEN** a reader with `read:history` on the page opens a valid compare link
- **THEN** the history view opens with the named versions in the two sides

#### Scenario: Reader without the permission
- **WHEN** a reader without `read:history` on the page opens a compare link
- **THEN** the page opens and the history view does not
- **AND** a notice says that the reader has no permission to compare versions
- **AND** no version content reaches the reader

#### Scenario: Empty from side
- **WHEN** a reader opens a link whose `from` is empty
- **THEN** side A shows the empty page and side B shows the named version

#### Scenario: Version no longer exists
- **WHEN** a link names a version that the history purge deleted or that belongs to another page
- **THEN** the history view opens on its default pair
- **AND** a notice says that the versions of the link are not available

#### Scenario: Malformed query
- **WHEN** the `compare` query is not two ids separated by a comma
- **THEN** the page opens and the query is ignored

### Requirement: Access is checked when the person is told
The right to the summary SHALL be decided when the notification is written, for the groups of the recipient, as the right to read the page is. A recipient who loses `read:history` later SHALL still be refused by the history routes when the link is opened.

#### Scenario: Permission removed after the mail
- **WHEN** a watcher receives a compare link and an administrator then removes `read:history`
- **THEN** opening the link shows the page and the no-permission notice

### Requirement: Entries before the upgrade
An installation on the earlier commit SHALL need no migration for this change. An inbox entry that was written before the upgrade SHALL read as an entry with no summary. A new event on the same page SHALL start the summary from that event.

#### Scenario: Unread entry across the upgrade
- **WHEN** an installation upgrades with an unread watch entry and a new save follows
- **THEN** the entry keeps counting, shows no stats line for the old part, and the email shows the summary only if the new event produced one

### Requirement: No secret in the summary
No API response, log line, mail, or tracked file from this change SHALL contain a secret. A secret is a password, an API key, a personal access token, an OAuth client secret, or a private key. The summary SHALL carry counts and version ids only, and no text of the page.

#### Scenario: Mail body
- **WHEN** a summary mail is rendered
- **THEN** it holds counts, a link, and the existing sentence, and no line of the page source
