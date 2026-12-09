# page-watch-audience Specification

## Purpose
Defines who counts as a watcher of a page beyond personal watching: assigned users and the members of assigned groups. It sets the audience, the one-entry rule, the checks, and the effect of a deletion.

## Requirements

### Requirement: Assigned users and group members are watchers
The system SHALL treat every user assigned to a page as a watcher of that page. The system SHALL treat every current member of every assigned group the same way. The system SHALL read group membership when the notification goes out, never when the group was assigned. An assigned watcher SHALL reach the same notifications as a personal watcher: changes to watched pages and comments on watched pages.

#### Scenario: An assigned user hears about an edit
- **WHEN** a page manager assigns the user Ana to page `procedures/harvest` and an editor other than Ana saves the page
- **THEN** Ana receives a "Changes to watched pages" entry if she holds `read:pages` on the page

#### Scenario: A group member hears about a comment
- **WHEN** the group Field Team is assigned to a page and somebody comments on it
- **THEN** every active member of Field Team who holds `read:pages` and `read:comments` on the page receives a "Comments on watched pages" entry

#### Scenario: A person who joins the group later is told
- **WHEN** a person joins Field Team after the group was assigned and the page then changes
- **THEN** that person receives the entry

#### Scenario: A person who left the group is not told
- **WHEN** a person leaves Field Team and the page then changes
- **THEN** that person receives no entry through the group, and still receives one through any other way of watching

### Requirement: One entry per person
The system SHALL give a person one entry per event, regardless of how many ways the person watches the page: personally, by assignment, or through any number of assigned groups. The person who caused the event SHALL receive no entry.

#### Scenario: Every way at once
- **WHEN** a person watches a page personally, is assigned to it, and belongs to two assigned groups, and the page changes
- **THEN** the person receives one entry for the change

#### Scenario: The editor is an assigned watcher
- **WHEN** a user assigned to the page edits it
- **THEN** that editor receives no entry and the other watchers receive one each

#### Scenario: Repeated saves coalesce
- **WHEN** a page with assigned watchers is saved five times before a watcher reads the entry
- **THEN** the watcher holds one unread entry for the page that counts five changes

### Requirement: Access, account state, and preferences still apply
The system SHALL check each assigned watcher against the page rules of their own groups, as it checks a personal watcher. A watcher who fails the check SHALL receive no entry and SHALL learn nothing about the page. A disabled account and a system account SHALL receive no entry.

#### Scenario: A watcher without read access
- **WHEN** an assigned user holds no `read:pages` on the page and the page changes
- **THEN** that user receives no entry

#### Scenario: A disabled member
- **WHEN** a member of an assigned group has a disabled account and the page changes
- **THEN** that member receives no entry

### Requirement: A page that is not live reaches only its editors
A page that is not live SHALL reach only watchers who also hold `write:pages` or `manage:pages` on it. Each watcher's own preferences for the category SHALL decide the channel. The section switches in Admin, Notifications SHALL apply.

#### Scenario: A watcher without read access
- **WHEN** an assigned user holds no `read:pages` on the page and the page changes
- **THEN** that user receives no entry

#### Scenario: A disabled member
- **WHEN** a member of an assigned group has a disabled account and the page changes
- **THEN** that member receives no entry

#### Scenario: A page that is not live
- **WHEN** a group is assigned to a draft page and a member holds only `read:pages` on it
- **THEN** the member receives no entry for a change to the draft

#### Scenario: A watcher turned email off
- **WHEN** an assigned user has email off and in-app on for "Changes to watched pages" and the page changes
- **THEN** the user receives an in-app entry and no email

#### Scenario: A watcher turned the category off
- **WHEN** an assigned user has both channels off for "Changes to watched pages" and the page changes
- **THEN** the user receives nothing

### Requirement: A deleted page tells its assigned watchers
The system SHALL notify the assigned users and the members of the assigned groups when a page is deleted. The audience SHALL be the people at the moment of the deletion, with the same checks as for an edit. This SHALL hold for a single page, for a folder, and for a deletion by tag.

#### Scenario: Deletion of a page with assigned watchers
- **WHEN** a page that the group Field Team and the user Ana are assigned to is deleted
- **THEN** every active member of Field Team and Ana, each who held `read:pages` on the page as it was, receive one "deleted" entry

### Requirement: Personal watching is unchanged
The bell on the page header and the personal Watching list SHALL keep showing the personal watch only. Watching a page and unwatching it SHALL change only the caller's own personal watch. A change to the assigned list SHALL never remove a personal watch.

#### Scenario: An assigned user opens the page
- **WHEN** an assigned user without a personal watch opens the page
- **THEN** the bell shows "Watch Page" and the Watching list in the inbox does not list the page

#### Scenario: A manager replaces the list
- **WHEN** a manager replaces the assigned list of a page that Ben watches personally
- **THEN** Ben still watches the page personally and still receives its entries

#### Scenario: Unwatching beside an assignment
- **WHEN** an assigned user who also watches personally presses the bell to unwatch
- **THEN** the personal watch is removed and the assignment stays

### Requirement: An upgraded installation starts with no assigned watchers
After the upgrade, an installation on the earlier commit SHALL hold no assigned watchers. Every existing personal watch SHALL read and notify as before.

#### Scenario: Upgrade from the earlier commit
- **WHEN** an installation on the earlier commit runs the migration
- **THEN** no page has an assigned watcher and every personal watcher receives the same entries as before

### Requirement: No secret in the output
The entries, the audit rows, and the log lines that this capability produces SHALL hold no secret. They SHALL carry ids, names, and counts only, never an email address, a token, or a member list.

#### Scenario: The audit row
- **WHEN** the assigned list of a page changes
- **THEN** the audit row names the page and the number of users and groups and holds no member name or email address
