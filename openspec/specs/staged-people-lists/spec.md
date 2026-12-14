# staged-people-lists Specification

## Purpose
Lets an editor collect additions and removals in the people lists of Page Properties. The editor applies or discards them together, before anything is stored.

## Requirements

### Requirement: An added entry shows as new
When an editor adds a user or a group to a people list, the list SHALL show the entry at once with a "new" mark. The mark SHALL be text, so that color is not the only sign. The wiki SHALL send nothing to the server at that moment.

#### Scenario: A manager adds an approver
- **WHEN** a person with `manage:pages` picks a user in the Approvers picker
- **THEN** the list shows that user with the mark "new" and the server holds the old list until Apply or Save

#### Scenario: The same rule on every list
- **WHEN** an editor adds a person to the sign-off approvers, the assigned watchers, or the page managers
- **THEN** the entry looks and behaves the same in all three lists

### Requirement: A removed entry stays visible with an undo
When an editor removes a saved entry, the list SHALL keep the entry visible and crossed out. The entry SHALL carry the mark "removing" and an Undo control. Undo SHALL put the entry back with no mark. The removed entry SHALL stay out of the list sent to the server.

#### Scenario: A manager removes a saved approver
- **WHEN** a person with `manage:pages` removes an approver who is already saved
- **THEN** the entry stays in the list, crossed out and marked "removing", with an Undo control

#### Scenario: Undo
- **WHEN** the editor activates Undo on that entry
- **THEN** the entry shows as a normal saved entry and the staged edit no longer lists it

#### Scenario: Remove and add again
- **WHEN** the editor removes a saved entry and then picks the same user or group in the picker
- **THEN** the entry shows as a normal saved entry, the same result as Undo

### Requirement: An entry added and removed before Apply leaves no trace
When an editor removes an entry that was added in the same staged edit, the entry SHALL vanish from the list with no "removing" mark. The staged edit SHALL no longer count it.

#### Scenario: Add then remove
- **WHEN** an editor adds a user and removes the same user before Apply
- **THEN** the list shows no entry for that user and the pending counts drop by one

#### Scenario: Back to the saved list
- **WHEN** a staged edit ends with the same entries as the saved list
- **THEN** the list shows no mark, Apply changes and Discard are disabled, and no unsaved edit remains

### Requirement: A caption counts the staged edits
While a list holds a staged edit, a caption under the list SHALL count the entries to add and the entries to remove. It SHALL say that they are not applied yet. The caption SHALL be a polite live region for screen readers. While nothing is staged, the caption SHALL be absent.

#### Scenario: Two adds and one remove
- **WHEN** an editor adds two entries and removes one saved entry
- **THEN** the caption reads "2 to add, 1 to remove. Not applied yet."

### Requirement: Apply changes and Discard follow the staged state
Each list SHALL show an Apply changes button and a Discard button. While the list holds no staged edit, both SHALL be disabled. While it holds one, both SHALL be enabled, except while an Apply is in flight. A staged change to a single value of the section SHALL count as a staged edit. The sign-off mode and the managed switch are examples.

#### Scenario: Nothing staged
- **WHEN** an editor opens a section with no staged edit
- **THEN** Apply changes and Discard are disabled

#### Scenario: Only the mode changed
- **WHEN** an editor changes the sign-off mode and no entry
- **THEN** Apply changes and Discard are enabled and the caption shows no entry counts

### Requirement: Apply sends one request for the list
When an editor activates Apply changes, the wiki SHALL send one whole-list `PUT` to the route of that list. The body SHALL be the staged list. It SHALL send nothing for the other lists, the page text, or the page fields, and it SHALL record no page version. While the request runs, the button SHALL show a loading state. When the server answers, the list SHALL show the answer as the saved list, with no marks, and the staged edit SHALL clear.

#### Scenario: Apply on the watchers
- **WHEN** an editor with `manage:pages` stages two adds and one remove in the Watchers section and activates Apply changes
- **THEN** one `PUT` to the watchers route carries the final list, the section shows the list the server returned, and the page records no version

#### Scenario: Another list stays staged
- **WHEN** an editor stages edits in the Approvers and the Watchers sections and applies only the Approvers
- **THEN** the Watchers section still shows its staged edit

#### Scenario: Page text stays unsaved
- **WHEN** an editor with unsaved page text applies a people list
- **THEN** the page text stays unsaved and the header still offers Save

### Requirement: A failed Apply keeps the staged edit
When the server refuses an Apply or the request fails, the section SHALL show the server message. The staged edit SHALL stay in place, with its marks, so that the editor corrects it or tries again.

#### Scenario: A page locked against edits
- **WHEN** an editor applies a list on a page that another person locked, and the server answers 423
- **THEN** the section shows the server message and the marks, and the staged edit is unchanged

#### Scenario: A network failure
- **WHEN** the request fails with no answer
- **THEN** the staged edit stays and Apply changes is enabled again

### Requirement: Discard reverts the list
When an editor activates Discard, the list SHALL return to the saved list, with no marks and no caption. Discard SHALL send nothing to the server. It SHALL leave the other lists and the page text as they are.

#### Scenario: Discard after edits
- **WHEN** an editor stages an add and a remove and activates Discard
- **THEN** the list shows the saved entries only and Apply changes and Discard are disabled

### Requirement: The header Save applies every staged list
When an editor uses the header Save, the wiki SHALL send each staged list with the page, as before. After a successful save, no list SHALL show a mark. When the header Discard runs, every staged list SHALL revert.

#### Scenario: Save with a staged list
- **WHEN** an editor stages a removal in the Approvers section and uses the header Save
- **THEN** the removal reaches the server and the entry leaves the list

### Requirement: Leaving with staged edits asks first
When a person leaves the page with a staged list edit, the wiki SHALL ask whether to discard it. The question SHALL come before the page changes. Closing the page properties panel SHALL keep the staged edit and SHALL NOT ask. When the panel reopens, it SHALL show the marks again.

#### Scenario: Navigating away
- **WHEN** an editor has a staged removal and follows a link to another page
- **THEN** the wiki asks whether to discard the unsaved changes. If the editor declines, the page stays open

#### Scenario: Closing the panel
- **WHEN** an editor closes the panel with a staged add
- **THEN** no question appears. When the panel opens again, the add shows as "new"

### Requirement: A concurrent change is overwritten by the last Apply
The routes replace the whole list. So an Apply SHALL replace the saved list with the staged list, regardless of what another person saved in between. After the Apply, the section SHALL show the list that the server returned, so the editor sees the result. The wiki SHALL NOT merge the two edits.

#### Scenario: Two managers
- **WHEN** a second manager saved a new approver after the first manager opened the panel, and the first manager then applies a different edit
- **THEN** the server stores the first manager's list and the section shows it

### Requirement: Entries the editor may not add
A person without the lookup permission for a kind SHALL see no picker for that kind. That person SHALL still remove and undo entries of that kind. A person who lacks the edit permission of the list SHALL see it read-only. That view SHALL have no mark, no Undo control, and no Apply or Discard button.

#### Scenario: No user lookup
- **WHEN** a person with `manage:pages` and no user lookup permission opens the Approvers section
- **THEN** the section offers no user picker, still lets the person remove and undo approvers, and shows the hint that adding needs the lookup permission

#### Scenario: A writer without manage rights
- **WHEN** a person with `write:pages` and no `manage:pages` opens the Approvers section
- **THEN** the section shows plain entries and the read-only note, with no buttons

### Requirement: Keyboard and screen reader support
Every control of a staged list SHALL work from the keyboard. The Undo control and the remove control of each entry SHALL carry an accessible name that includes the name of the entry. The mark of an entry SHALL be part of its accessible name, so that a screen reader says "Ada Lovelace, new" or "Ada Lovelace, removing". Crossing out SHALL NOT be the only sign of a removal.

#### Scenario: A screen reader reads a removed entry
- **WHEN** a screen reader reaches a removed entry
- **THEN** it reads the name with "removing" and offers an Undo control named "Keep Ada Lovelace"

### Requirement: The component stores nothing and adds no secret
The staged edit SHALL live in the editor session only. It SHALL NOT change any stored shape, so an installation on the earlier commit needs no migration and reads the same data after the upgrade. No email address, secret, or token SHALL appear in any label, caption, request, or log line that the change produces.

#### Scenario: After the upgrade
- **WHEN** an installation on the earlier commit upgrades and opens the panel
- **THEN** the lists show their saved entries with no mark and no data is converted
