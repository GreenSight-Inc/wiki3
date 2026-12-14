# page-managers Specification

## Purpose
A page can be managed. This capability covers the managed switch, the list of managers (users and groups), who sets them, and how readers and editors see them.

## Requirements

### Requirement: The managers route stores the switch and the list
The system SHALL offer `PUT /sites/:siteId/pages/:pageId/managers` with a required boolean `isManaged` and two optional lists, `users` and `groups`. The two lists together SHALL hold at most 50 ids. The route SHALL store the switch and replace the manager list with those lists, users and groups mixed. It SHALL answer `{ ok: true, isManaged, managers }` with the list as it now stands. Repeated ids SHALL be stored once. The change SHALL record no page version.

#### Scenario: Repeated ids
- **WHEN** a caller who passes the rule sends the same user id twice
- **THEN** the system answers 200 and the user appears once in `managers`

### Requirement: A person with manage rights or a manager sets the managed switch and the managers
Two kinds of caller SHALL pass the managers route: a holder of `manage:pages` on the page, and a manager of the page who holds `write:pages` on it. The switch SHALL not matter for this rule.

#### Scenario: A person with manage rights makes a page managed
- **WHEN** a signed-in caller with `manage:pages` on the page, `list:users`, and `list:groups` sends `isManaged: true` with one user id and one group id
- **THEN** the system answers 200 with `isManaged: true` and both entries in `managers`

#### Scenario: A manager turns the switch off
- **WHEN** a listed manager with `write:pages` on the page sends `isManaged: false` and keeps the lists
- **THEN** the system answers 200, the page is no longer managed, and the list stays stored for a later switch on

#### Scenario: A manager turns the switch back on
- **WHEN** the same manager later sends `isManaged: true` on the page with the switch off
- **THEN** the system answers 200 and the page is managed again with the stored list

#### Scenario: A manager adds another manager
- **WHEN** a listed manager with `write:pages` and `list:users` adds a user who is not on the list
- **THEN** the system answers 200 and the new user counts as a manager

#### Scenario: A member of a manager group changes the list
- **WHEN** a member of a group on the list, with `write:pages` on the page, removes a user from the list
- **THEN** the system answers 200 and the removed user no longer counts as a manager

#### Scenario: A personal access token
- **WHEN** a personal access token with the `pages` scope calls the route as a user who passes the rule
- **THEN** the system treats the call as that user

### Requirement: A manager removes themselves, the last manager included
A manager SHALL be able to remove themselves from the list. Removing the last entry while the switch is on SHALL leave the page managed with an empty list. The caller SHALL lose the managed rights at once, unless they hold `manage:pages` on the page. On a managed page with an empty list, only holders of `manage:pages` SHALL publish directly and change the managed settings.

#### Scenario: The only manager removes themselves
- **WHEN** the only listed manager, without `manage:pages`, sends the switch on and an empty list
- **THEN** the system answers 200 and the page stays managed with no managers

#### Scenario: The former manager tries again
- **WHEN** that person then calls the route again
- **THEN** the system answers 403 and changes nothing

### Requirement: The managers answer carries no email address
A user in the answer of the managers route SHALL carry an id, a name, a handle, and an avatar flag. It SHALL never carry an email address.

#### Scenario: The answer lists a user
- **WHEN** a caller sets one user as a manager
- **THEN** the user entry in the answer has no email field

### Requirement: The managers route refuses a caller without the rights
The route SHALL answer 401 to a request without an account, a system API key included. It SHALL answer 404 to a page that does not exist or that the caller cannot read. A page that is not live SHALL be missing to a caller who cannot edit it. It SHALL answer 403 with the message `You are not allowed to change the managers of this page.` to every caller who fails the rule. A manager without `write:pages` on the page fails it.

#### Scenario: A guest calls the route
- **WHEN** a request without an account calls the route
- **THEN** the system answers 401 and changes nothing

#### Scenario: An editor who is not a manager calls the route
- **WHEN** a signed-in caller with `write:pages`, no `manage:pages`, and no place on the list calls the route
- **THEN** the system answers 403 with the message `You are not allowed to change the managers of this page.` and changes nothing

#### Scenario: A manager with read rights only calls the route
- **WHEN** a listed manager with `read:pages` but no `write:pages` on the page calls the route
- **THEN** the system answers 403 and changes nothing

### Requirement: The managers route refuses a locked page and a feedback idea
For a page locked against edits, the route SHALL answer 423 to every caller, managers included. It SHALL answer 400 for a page that is an idea on a feedback board.

#### Scenario: A locked page
- **WHEN** a listed manager with `write:pages` calls the route on a page locked against edits
- **THEN** the system answers 423 and changes nothing

#### Scenario: A feedback idea
- **WHEN** a caller with `manage:pages` calls the route for an idea on a feedback board
- **THEN** the system answers 400 and changes nothing

### Requirement: Naming a new manager takes a lookup permission
A caller who adds a user not yet on the list SHALL also hold `list:users`, `read:users`, `write:users`, `manage:users`, or `manage:system`. Otherwise the route SHALL answer 403. A caller who adds a group not yet on the list SHALL hold `list:groups`, `read:groups`, `write:groups`, `manage:groups`, or `manage:system`. Otherwise the route SHALL answer 403. Keeping or removing a manager SHALL need none of those. The rule SHALL apply to managers and holders of `manage:pages` alike.

#### Scenario: A manager without user lookup adds a user
- **WHEN** a listed manager with `write:pages` but no user lookup permission sends a user id that is not on the list
- **THEN** the system answers 403 and changes nothing

#### Scenario: A caller without lookup removes a manager
- **WHEN** the same caller sends the current lists less one entry
- **THEN** the system answers 200 and the removed entry is no longer a manager

#### Scenario: The Guests group
- **WHEN** a caller sends the id of the Guests group
- **THEN** the system answers 400 and changes nothing

#### Scenario: Too many entries
- **WHEN** a caller sends 51 ids in total
- **THEN** the system answers 400 and changes nothing

### Requirement: The managers route refuses an invalid list
The route SHALL answer 400 for more than 50 entries. It SHALL also answer 400 for an id that is not an active user, not a group, or the Guests group.

#### Scenario: A disabled account
- **WHEN** a caller sends the id of a disabled account
- **THEN** the system answers 400 and changes nothing

### Requirement: Group membership is read at each check
A manager group SHALL stand for its members at the moment of each check. The system SHALL never copy the membership. A user who joins a manager group SHALL count as a manager at once. A user who leaves it SHALL stop counting at once, regardless of what their open session holds. A disabled account SHALL not count as a manager. A request without an account SHALL never count as a manager.

#### Scenario: A user joins a manager group
- **WHEN** an administrator adds a user to a group that manages a page
- **THEN** that user counts as a manager of the page on their next request

#### Scenario: A user leaves a manager group
- **WHEN** an administrator removes a user from that group while the user is signed in
- **THEN** that user no longer counts as a manager on their next request, for publishing and for the managers route

### Requirement: The managed settings are not page content
The managed switch and the manager list SHALL not be part of a page version. Restoring a version SHALL not change them. A storage target SHALL not receive them. These pages SHALL start as not managed, with no managers: a duplicate of a page, a page started from a template, and a page restored from the recycle bin. Deleting a page SHALL remove its manager list.

#### Scenario: Restoring an old version
- **WHEN** an editor restores a version from before the page was managed
- **THEN** the page stays managed with the same managers

#### Scenario: Duplicating a managed page
- **WHEN** an editor duplicates a managed page
- **THEN** the copy is not managed and has no managers

#### Scenario: Restoring a deleted managed page
- **WHEN** a caller restores a managed page from the recycle bin
- **THEN** the restored page is not managed and has no managers

### Requirement: A deleted account or group leaves the list
Deleting a user account SHALL remove it from every manager list. Deleting a group SHALL remove it from every manager list. A managed page with no managers left SHALL stay managed. On such a page, only people with `manage:pages` on it SHALL publish directly.

#### Scenario: The only manager account is deleted
- **WHEN** an administrator deletes the only user on the manager list of a managed page
- **THEN** the page stays managed with an empty list, and the properties panel warns that the page has no managers

### Requirement: The page payload says whether a page is managed
The single-page answer SHALL carry `isManaged` for every reader who can read the page. It SHALL carry `managers` with the users and groups to a holder of `write:pages` or `manage:pages` on the page. It SHALL carry null to everybody else. The `viewer` object SHALL carry `isManager`, `canPublish`, and `canChangeManagers`. They say whether the requester is a manager, whether the requester saves directly, and whether the requester changes the managed settings.

#### Scenario: A reader without edit rights
- **WHEN** a reader with `read:pages` only opens a managed page
- **THEN** the answer carries `isManaged: true`, `managers: null`, `viewer.canPublish: false`, and `viewer.canChangeManagers: false`

#### Scenario: An editor who is not a manager
- **WHEN** a reader with `write:pages` who is not a manager opens a managed page
- **THEN** the answer carries the manager list, `viewer.isManager: false`, `viewer.canPublish: false`, and `viewer.canChangeManagers: false`

#### Scenario: A manager with edit rights
- **WHEN** a listed manager with `write:pages` opens the page, with the switch on or off
- **THEN** the answer carries `viewer.isManager: true` and `viewer.canChangeManagers: true`

### Requirement: The page header shows a managed label
The page header SHALL show a "Managed page" label on a managed page to every reader who can read it. For a requester who receives the manager list, the label SHALL name the managers in its tooltip. The label SHALL be hidden while the editor is open and on a page that is not managed. It SHALL be readable in the light and the dark theme.

#### Scenario: A reader without edit rights hovers the label
- **WHEN** a reader with `read:pages` only hovers the label
- **THEN** the tooltip says that the page is managed and names nobody

#### Scenario: An editor hovers the label
- **WHEN** a reader with `write:pages` hovers the label
- **THEN** the tooltip names the users and groups that manage the page

### Requirement: The properties panel offers the managed settings
The page properties panel SHALL show a Managed section to a requester with `write:pages` or `manage:pages` on the page, outside suggest mode. For a requester who changes the managed settings, the section SHALL offer the switch, a user picker, and a group picker. Without a lookup permission, it SHALL let the requester remove entries but not add them. For every other requester, it SHALL show the switch and the list read-only, with a note that says who changes them.

#### Scenario: A person with manage rights edits the section
- **WHEN** a requester with `manage:pages` and both lookup permissions turns the switch on, adds a group, and saves the page
- **THEN** the page becomes managed by that group and no new version is recorded for this change

#### Scenario: A manager edits the section
- **WHEN** a listed manager with `write:pages` and no `manage:pages` opens the panel
- **THEN** the section offers the switch and the pickers

#### Scenario: An editor who is not a manager opens the panel
- **WHEN** a requester with `write:pages` only, who is not a manager, opens the panel of a managed page
- **THEN** the section shows the switch and the managers read-only, with the note

#### Scenario: Suggest mode
- **WHEN** a requester opens the panel in suggest mode
- **THEN** the panel shows no Managed section

### Requirement: The properties panel warns about an empty list
With the switch on and an empty list, the Managed section SHALL show a warning before the save.

#### Scenario: A manager removes the last entry
- **WHEN** a manager removes the last entry from the list while the switch is on
- **THEN** the section shows the empty list warning before the save

### Requirement: The managed section saves with the page
A change in the Managed section SHALL save with the page save, through the managers route. A change of the managed settings alone SHALL record no page version.

#### Scenario: Only the managers change
- **WHEN** a manager with `write:pages` changes only the manager list and saves
- **THEN** the page history has no new version

### Requirement: Each change of the managed settings is audited
A successful change through the managers route SHALL record one audit entry `updatePageManagers`. It SHALL hold the page id, the site id, the locale, the path, the switch, and the counts of users and groups. The entry SHALL hold no names and no member lists. A refused request SHALL record no entry. No API response, log line, or tracked file that this change produces SHALL contain a secret.

#### Scenario: A successful change
- **WHEN** a manager changes the manager list
- **THEN** the audit log holds one `updatePageManagers` entry with that manager as the actor, counts, and no names

### Requirement: An upgraded installation reads every page as not managed
After the upgrade, an installation on the earlier commit SHALL read every existing page as not managed, with no managers. Every editor who saved a page directly before the upgrade SHALL still save it directly. Every suggestion stored before the upgrade SHALL read as a suggestion that changes the text only.

#### Scenario: The first boot after the upgrade
- **WHEN** an installation on the earlier commit boots the new code
- **THEN** the migration runs, every page reads `isManaged: false`, and saves work as before

#### Scenario: A suggestion from before the upgrade
- **WHEN** a reviewer opens a suggestion stored before the upgrade
- **THEN** the review screen shows the text diff and no property changes
