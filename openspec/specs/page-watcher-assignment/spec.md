# page-watcher-assignment Specification

## Purpose
Lets a page manager assign users and groups as watchers of a page. It covers the route, the lookup permissions, the page payload, the properties panel, and the audit entry.

## Requirements

### Requirement: A manager assigns users and groups as watchers
The system SHALL offer `PUT /sites/:siteId/pages/:pageId/watchers` with two optional lists, `users` and `groups`, of up to 50 ids together. The route SHALL replace the assigned watchers of the page with those lists, mixed on one page. It SHALL answer `{ ok: true, watchers }` with the users and groups as they now stand. Two empty lists, or no lists, SHALL remove every assigned watcher. The change SHALL record no page version.

#### Scenario: A manager assigns a user and a group
- **WHEN** a signed-in caller with `manage:pages` on the page, `list:users`, and `list:groups` sends one user id and one group id
- **THEN** the system answers 200 with both in `watchers` and they count as watchers from then on

#### Scenario: A manager removes everyone
- **WHEN** a caller with `manage:pages` on the page sends no ids
- **THEN** the system answers 200 with empty lists and no assigned watcher remains

#### Scenario: Personal watches survive
- **WHEN** a caller replaces the list on a page that other people watch personally
- **THEN** those personal watches are unchanged

#### Scenario: A personal access token
- **WHEN** a personal access token with the `pages` scope calls the route as a user who holds the permissions
- **THEN** the system treats the call as that user

#### Scenario: Repeated ids
- **WHEN** a caller sends the same user id twice
- **THEN** the system stores that user once

### Requirement: The route refuses a caller without the permission
The route SHALL answer 401 to a request without an account. It SHALL answer 404 to a page that does not exist or that the caller cannot read. A page that is not live is missing to a caller who cannot edit it. It SHALL answer 403 to a caller without `manage:pages` on the page. It SHALL answer 423 when the page is locked against edits.

#### Scenario: A guest calls the route
- **WHEN** a request without an account calls the route
- **THEN** the system answers 401 and changes nothing

#### Scenario: An editor without manage rights calls the route
- **WHEN** a signed-in caller with `write:pages` but no `manage:pages` on the page calls the route
- **THEN** the system answers 403 "You are not allowed to manage this page." and changes nothing

#### Scenario: A caller who cannot read the page
- **WHEN** a caller without `read:pages` on the page calls the route
- **THEN** the system answers 404 and changes nothing

#### Scenario: A page locked against edits
- **WHEN** a caller with `manage:pages` on a locked page calls the route
- **THEN** the system answers 423 "This page is locked and cannot be edited." and changes nothing

### Requirement: Naming a new watcher takes a lookup permission
A caller who adds a user not yet on the list SHALL also hold `list:users`, `read:users`, `write:users`, `manage:users`, or `manage:system`. Otherwise the route SHALL answer 403. A caller who adds a group not yet on the list SHALL hold `list:groups`, `read:groups`, `write:groups`, `manage:groups`, or `manage:system`. Otherwise the route SHALL answer 403. Keeping or removing a watcher SHALL need none of those.

#### Scenario: A manager without user lookup adds a user
- **WHEN** a caller with `manage:pages` but no user lookup permission sends a user id that is not on the list
- **THEN** the system answers 403 "You are not allowed to look up users, so you cannot add them as watchers." and changes nothing

#### Scenario: A manager without group lookup adds a group
- **WHEN** a caller with `manage:pages` but no group lookup permission sends a group id that is not on the list
- **THEN** the system answers 403 "You are not allowed to look up groups, so you cannot add them as watchers." and changes nothing

#### Scenario: A manager without lookup removes one
- **WHEN** the same caller sends the current lists less one entry
- **THEN** the system answers 200 and the removed entry no longer watches the page

#### Scenario: An invalid user or group
- **WHEN** a caller sends the id of a disabled user, a system user, the guests group, or an id that does not exist
- **THEN** the system answers 400 "Every watcher must be an active user or a group other than Guests." and changes nothing

#### Scenario: Too many entries
- **WHEN** a caller sends more than 50 ids together
- **THEN** the system answers 400 and changes nothing

### Requirement: The page payload names the assigned watchers to editors
The system SHALL return the assigned users and groups of a page on the page payload. The requester SHALL hold `write:pages` or `manage:pages` on the page. Each entry carries its id and name.

Users carry the same fields as in a user lookup and never an email address. Every other requester SHALL receive null in that field. A user disabled since the assignment SHALL be left out of the list. Saving the list from the panel then removes the row of that user, as it does for sign-off approvers and page owners.

#### Scenario: An editor opens the page
- **WHEN** a requester with `write:pages` on the page fetches it
- **THEN** the payload lists the assigned users and groups, ordered by name

#### Scenario: A reader opens the page
- **WHEN** a requester with only `read:pages` on the page fetches it
- **THEN** the watchers field is null and no name is shown

#### Scenario: An assigned user is disabled
- **WHEN** an assigned user is disabled and an editor fetches the page
- **THEN** that user is not in the list, and the next save of the list from the panel removes the row of that user

### Requirement: The properties panel offers the watchers
The page properties panel SHALL show a Watchers section to a requester with `write:pages` or `manage:pages` on the page, outside suggest mode. A requester with `manage:pages` SHALL see a user picker and a group picker that search as the person types. A requester with `write:pages` and no `manage:pages` SHALL see the list read-only with a note. A change SHALL be saved with the page save, by its own request. Every other reader and suggest mode SHALL see no section.

#### Scenario: A manager with lookup
- **WHEN** a manager with `list:users` and `list:groups` opens the page properties
- **THEN** the Watchers section shows the current users and groups as chips in two pickers that search

#### Scenario: A manager without lookup
- **WHEN** a manager without a user lookup permission opens the page properties
- **THEN** the section lists the assigned users as removable chips and says that adding a user needs the user lookup permission

#### Scenario: An editor who cannot manage
- **WHEN** an editor with `write:pages` and no `manage:pages` opens the page properties
- **THEN** the section shows plain chips with no picker and says that only a page manager can change the list

#### Scenario: Suggest mode
- **WHEN** a person opens the editor in suggest mode
- **THEN** the Watchers section is not shown

#### Scenario: Only the watchers changed
- **WHEN** a manager changes only the watchers and saves
- **THEN** the system sends the watchers request and no page update, and no page version is recorded

### Requirement: The change is audited
The system SHALL write one audit entry, "Changed the watchers of a page", for each successful change of the assigned list. The entry SHALL name the page and the number of users and groups. It SHALL hold no member name and no email address.

#### Scenario: The audit log records the change
- **WHEN** a manager changes the assigned list
- **THEN** the audit log holds one entry with the page and the two counts

### Requirement: The assigned list is not page content
The assigned watchers SHALL NOT be part of any page version. A version restore SHALL NOT change them. A page duplicate SHALL NOT copy them. A deleted group or a deleted user SHALL leave the list without leaving a broken row.

#### Scenario: A group is deleted
- **WHEN** an administrator deletes an assigned group
- **THEN** the group disappears from the list of every page and the other watchers are unchanged

### Requirement: No secret in the output
The route response, the page payload, the audit entry, and the log lines of this capability SHALL hold no secret. They SHALL carry ids and names only, never an email address, a token, or a member list of a group.

#### Scenario: The route response
- **WHEN** a manager sets the assigned watchers
- **THEN** the response holds ids, names, handles, and avatar flags, and no email address or token
