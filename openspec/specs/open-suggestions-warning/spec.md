# open-suggestions-warning Specification

## Purpose
A page can hold open edit suggestions. This capability covers the warning that the editor shows before it opens on such a page. It covers who sees which entries, the actions in the warning, and the ways into the editor that meet it.

## Requirements

### Requirement: A warning lists the open suggestions before the editor opens
Before the editor opens on an existing managed page, the app SHALL list the open suggestions that the person has the right to see. The editor SHALL stay closed until the person picks an action. The app SHALL show no warning for a person with no entry to list.

#### Scenario: A reviewer opens the editor on a page with open suggestions
- **WHEN** a reviewer of a managed page with two open suggestions clicks "Edit"
- **THEN** a dialog lists both suggestions and the editor stays closed until the reviewer picks an action

#### Scenario: A page with no open suggestions
- **WHEN** a reviewer clicks "Edit" on a managed page that has no open suggestion
- **THEN** the editor opens at once and no dialog appears

#### Scenario: An ordinary page with an open suggestion
- **WHEN** a reviewer clicks "Edit" on a page that is not managed and that has an open suggestion
- **THEN** the editor opens at once and no dialog appears

#### Scenario: A person with nothing to list
- **WHEN** a writer with `write:pages` clicks "Edit" on a managed page with open suggestions, and is no reviewer and has no suggestion
- **THEN** the editor opens at once and no dialog appears

### Requirement: A reviewer sees every open suggestion on the page
The warning SHALL list every open suggestion that the page payload returns in `viewer.pendingSubmissions`. The server returns that list only to a person who reviews the page, as `viewer.canReview` says. Each entry SHALL show the author name and the date. A guest author SHALL show as "Guest" with the guest name. A stale suggestion SHALL carry the "Page changed" badge. An entry SHALL show no suggestion text and no email address.

#### Scenario: A rule reviewer
- **WHEN** a member of a reviewer group of an enabled approval rule that covers the page opens the editor
- **THEN** the warning lists each open suggestion on the page with its author name and its date

#### Scenario: A manager of a managed page
- **WHEN** a manager of a managed page opens the editor and the page has open suggestions
- **THEN** the warning lists them, since a manager is a reviewer of that page

#### Scenario: A guest suggestion
- **WHEN** the page holds an open suggestion from a guest named "Ada"
- **THEN** the entry shows "Guest" with the name "Ada" and the date

#### Scenario: A stale suggestion
- **WHEN** the page changed after an open suggestion was written
- **THEN** its entry carries the "Page changed" badge

#### Scenario: A writer who does not review the page
- **WHEN** a person with `write:pages` on a managed page, who is not a reviewer or a manager of it, opens the editor
- **THEN** the warning does not list the suggestions of other people, since the server never returned them

### Requirement: An author sees their own open suggestion
The warning SHALL show one entry marked "Your suggestion" for a signed-in person whose payload says `viewer.hasOpenSuggestion`. If the same person also appears in `viewer.pendingSubmissions`, the warning SHALL show one entry for that suggestion, not two. A guest SHALL see no own entry, since the payload never reports one.

#### Scenario: A suggester opens suggest mode with a suggestion waiting
- **WHEN** a signed-in author with an open suggestion on the page clicks "Continue Suggestion"
- **THEN** the editor opens in suggest mode on the stored suggestion and no dialog appears, since the only entry is the author's own

#### Scenario: An author opens edit mode with a suggestion waiting
- **WHEN** a signed-in author who also reaches edit mode on the page has an open suggestion there and clicks "Edit"
- **THEN** the dialog shows the entry "Your suggestion" with the action "Continue Suggestion"

#### Scenario: A reviewer who authored a suggestion
- **WHEN** a reviewer who wrote one of the open suggestions opens the editor
- **THEN** the dialog shows that suggestion once, marked "Your suggestion"

### Requirement: The warning offers actions that leave the editor closed
"Review" on an entry SHALL open the existing review screen for that suggestion. "Go back" SHALL close the warning and leave the person on the page view. Neither action SHALL open the editor.

#### Scenario: Review a suggestion
- **WHEN** a reviewer picks "Review" on an entry
- **THEN** the app opens the review screen for that suggestion and the editor does not open

#### Scenario: Go back
- **WHEN** a person picks "Go back"
- **THEN** the dialog closes, the editor stays closed, and the page view stays as it was

### Requirement: The warning offers actions that open the editor
"Continue Suggestion" SHALL open suggest mode on the person's own suggestion. It SHALL appear only while the page accepts suggestions from that person. "Edit the live page anyway" SHALL open edit mode and SHALL appear only for a person who is about to enter edit mode. In suggest mode, the proceed action SHALL read "Write my own suggestion".

#### Scenario: Edit the live page anyway
- **WHEN** a publisher picks "Edit the live page anyway"
- **THEN** the editor opens in edit mode on the live page and nothing about the suggestions changes

#### Scenario: A person who can only suggest
- **WHEN** a reviewer without a path to edit mode opens suggest mode and others have open suggestions
- **THEN** the dialog offers "Write my own suggestion" and does not offer "Edit the live page anyway"

#### Scenario: A page closed to suggestions
- **WHEN** an author with an open suggestion opens the editor on a page that no longer accepts suggestions from them
- **THEN** the dialog does not offer "Continue Suggestion"

### Requirement: Every way into the editor meets the warning
The warning SHALL appear for each way into edit mode and suggest mode. These are the Edit button and the Suggest Edits button. They also include the Continue Suggestion button and any typed, reloaded, or shared edit address. The File Manager edit action and the Edit button on a redirection page count too. On a managed page, a person who is not a publisher meets the warning in suggest mode, as the edit address routes that person there.

#### Scenario: A reloaded edit address
- **WHEN** a reviewer reloads the browser on the edit address of a page that has open suggestions
- **THEN** the page loads and the dialog appears before the editor opens

#### Scenario: The File Manager
- **WHEN** a reviewer picks the edit action of a page in the File Manager and the page has open suggestions
- **THEN** the dialog appears before the editor opens

#### Scenario: Go back from an edit address
- **WHEN** a reviewer reached the editor through the edit address and picks "Go back"
- **THEN** the app shows the page view at its normal address and the browser history holds no edit address for it

#### Scenario: A new page
- **WHEN** a person starts a new page
- **THEN** no dialog appears, since a new page has no suggestions

### Requirement: The warning reveals nothing new
The warning SHALL appear on a managed page only. It SHALL use only data that the page payload already gave the person. It SHALL add no request that lists suggestions and SHALL add no field to any API response. A person SHALL see in the warning no suggestion that the page view did not already show to that person. The change SHALL add no permission name and SHALL add no migration.

#### Scenario: Reviewer list equals the header list
- **WHEN** a reviewer opens the warning
- **THEN** the entries equal the entries in the review menu of the page header at that moment

#### Scenario: Denied page rule
- **WHEN** a page rule denies a person `read:pages` on the page
- **THEN** the person gets no page payload, so no warning and no entry appears

#### Scenario: Earlier commit after the upgrade
- **WHEN** an installation on the earlier commit upgrades
- **THEN** the warning works with the existing stored suggestions and no data step runs

### Requirement: The warning follows the language and the theme
Every string in the warning SHALL come from the locale file. The dialog SHALL use the existing dialog and chip styles, so it reads correctly in light mode and in dark mode. The change SHALL produce no secret in an API response, a log line, or a tracked file.

#### Scenario: Dark theme
- **WHEN** a reviewer with the dark theme opens the warning
- **THEN** the text, the badges, and the action buttons stay readable

#### Scenario: Narrow screen
- **WHEN** a reviewer opens the warning on a phone-width screen
- **THEN** the list scrolls inside the dialog and every action stays reachable
