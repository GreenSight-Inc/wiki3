# managed-page-suggestions Specification

## Purpose
On a managed page, a person who is not a publisher proposes a change through the existing edit suggestions. This capability covers how that proposal is made, what it carries, who reviews it, and what accepting, declining, and withdrawing it do. It also covers a managed page that takes no suggestions.

## Requirements

### Requirement: An editor who is not a publisher proposes through suggest mode
On a managed page that takes suggestions, the page header SHALL offer "Suggest Edits" to a person who holds `write:pages` but is not a publisher. It SHALL offer "Continue Suggestion" while that person has an open suggestion. Opening the editor address directly SHALL open suggest mode for that person. Suggest mode SHALL show the managed banner. A publisher SHALL see "Edit" and no banner.

#### Scenario: An editor who is not a publisher clicks the header button
- **WHEN** an editor who is not a publisher opens a managed page and clicks "Suggest Edits"
- **THEN** the editor opens in suggest mode with the managed banner

#### Scenario: An editor follows a link into the editor
- **WHEN** the same editor opens the edit address of the managed page directly
- **THEN** the editor opens in suggest mode with the managed banner, not in edit mode

#### Scenario: A publisher opens the editor
- **WHEN** a manager with `write:pages` clicks "Edit" on the managed page
- **THEN** the editor opens in edit mode with no managed banner

### Requirement: A suggestion on a managed page needs no approval rule
The suggestion routes SHALL accept a suggestion on a managed page from a signed-in person who holds `write:pages` and is not a publisher. No approval rule SHALL be needed for this path. A person SHALL have one open suggestion per page, and submitting again SHALL replace it. Submitting SHALL send the suggestion to its reviewers at once, with no separate step.

#### Scenario: A managed page with no approval rule
- **WHEN** an editor who is not a publisher submits a suggestion on a managed page that no approval rule covers
- **THEN** the system stores the suggestion, answers 200, and the reviewers see it in their queue

#### Scenario: A reader without edit rights and no rule
- **WHEN** a reader with `read:pages` only asks to suggest on a managed page that no rule opens to them
- **THEN** the system answers that this reader cannot submit, as today

#### Scenario: A publisher calls the suggestion route
- **WHEN** a publisher of a managed page with no matching approval rule asks to suggest an edit
- **THEN** the system answers that this person cannot submit, since a publisher saves directly

### Requirement: A suggestion on a managed page carries the text, the title, the description, and the tags
A suggestion on a managed page SHALL carry the page text and, optionally, a new title, a new description, and a new tag set. The system SHALL store only the properties that differ from the page at submit time. A title SHALL hold 1 to 255 characters, and a description at most 255. The author SHALL reopen an open suggestion with its proposed properties in place.

#### Scenario: An editor proposes a new title and description
- **WHEN** an editor who is not a publisher submits a suggestion on a managed page with new text, a new title, and a new description
- **THEN** the system stores all three and answers 200, and the page is unchanged

#### Scenario: An editor sends the same title
- **WHEN** an editor submits a suggestion whose title equals the page title
- **THEN** the system stores no title change

#### Scenario: An empty title
- **WHEN** an editor sends an empty title for a managed page
- **THEN** the system answers 400 and stores nothing

#### Scenario: The author continues a suggestion
- **WHEN** the author opens "Continue Suggestion" on a suggestion with a proposed title
- **THEN** the editor shows the proposed title in the page header

### Requirement: A suggestion on a page that is not managed carries the text only
A suggestion on a page that is not managed SHALL carry the text only, as today. A title, a description, or tags sent for such a page SHALL be refused with 400.

#### Scenario: A property on a page that is not managed
- **WHEN** an author on the approval rule path sends a title for a page that is not managed
- **THEN** the system answers 400 and stores nothing

### Requirement: A proposed tag change needs the tag rights of the author
An author needs `write:tags` on the page as it stands and as the tags leave it. Without it, a suggestion that changes the tags SHALL be refused with 403. It SHALL also be refused with 403 for an author without `write:pages` on the page as the tags leave it. A new tag with characters outside the tag rules SHALL be refused with 400. A suggestion that sends the tags the page already carries SHALL need none of this.

#### Scenario: An author without tag rights proposes a tag
- **WHEN** an editor who is not a publisher, without `write:tags` on the page, submits a suggestion that adds a tag
- **THEN** the system answers 403 with the message `You are not allowed to change the tags on this page.` and stores nothing

#### Scenario: An author with tag rights proposes a tag
- **WHEN** an editor who is not a publisher, with `write:tags` on the page, submits a suggestion that adds a tag
- **THEN** the system stores the new tag set and answers 200

#### Scenario: A malformed tag
- **WHEN** an author with `write:tags` proposes a tag that holds a character outside the tag rules
- **THEN** the system answers 400 and stores nothing

### Requirement: The suggestion editor offers the properties on a managed page
In suggest mode on a managed page, the page header SHALL let the author edit the title and the description in place. The properties panel SHALL let an author with `write:tags` edit the tags. The panel SHALL say which properties a suggestion carries. After a submit or a discard, the page view SHALL show the live title, description, and tags again. On a page that is not managed, suggest mode SHALL behave as today.

#### Scenario: An author edits the title in suggest mode
- **WHEN** an editor who is not a publisher opens suggest mode on a managed page and types a new title in the header
- **THEN** the header shows the new title, and the submitted suggestion carries it

#### Scenario: The author discards
- **WHEN** the author discards a suggestion with a new title
- **THEN** the page header shows the live title again

#### Scenario: Suggest mode on a page that is not managed
- **WHEN** an author opens suggest mode through an approval rule on a page that is not managed
- **THEN** the title and the description stay read-only, as today

### Requirement: Other people suggest only through an approval rule
A person without `write:pages` on a managed page SHALL suggest only where an approval rule opens the page to them, as today. A guest SHALL suggest only through an approval rule, as today.

#### Scenario: A guest on a managed page with no rule
- **WHEN** a guest asks to suggest on a managed page that no approval rule opens to the guests group
- **THEN** the system answers that the guest cannot submit

### Requirement: A managed page follows the contributions switch
A managed page whose contributions switch is off SHALL take no suggestion from anybody. The suggestion route SHALL answer 403 with the code `pageManagedClosed`. The message SHALL be `This page is managed and takes no suggestions. Only its managers change it.` For a person who is not a publisher, the page SHALL then be read-only. The managers, the holders of `manage:pages`, and the managers route SHALL keep working. Turning the switch on again SHALL reopen the page to suggestions.

#### Scenario: An editor submits on a closed managed page
- **WHEN** an editor who is not a publisher submits a suggestion on a managed page whose contributions switch is off
- **THEN** the system answers 403 with the code `pageManagedClosed` and stores nothing

#### Scenario: An editor asks whether they can suggest
- **WHEN** the same editor asks the suggestion route whether they can submit
- **THEN** the system answers that they cannot submit

#### Scenario: A manager changes the managers of a closed page
- **WHEN** a manager with `write:pages` changes the manager list of a managed page whose contributions switch is off
- **THEN** the system answers 200

### Requirement: The page view explains a closed managed page
On a managed page with contributions off, the header SHALL show a "Closed to suggestions" label to an editor who is not a publisher. The label SHALL take the place of the Edit and Suggest buttons. Its tooltip SHALL explain that only the managers change the page. Opening the editor address directly SHALL show the same explanation and keep the page in read mode. A reader with `read:pages` only SHALL see the plain managed label.

#### Scenario: An editor opens a closed managed page
- **WHEN** an editor who is not a publisher opens a managed page whose contributions switch is off
- **THEN** the header shows the "Closed to suggestions" label with its explanation, and no Edit or Suggest button

#### Scenario: An editor follows a link into the editor of a closed page
- **WHEN** the same editor opens the edit address of that page directly
- **THEN** the page shows the explanation and stays in read mode

### Requirement: Open suggestions survive the contributions switch
Turning the contributions switch off SHALL leave every open suggestion on the page in place. Its reviewers SHALL still accept or decline it. Its author SHALL not replace it while the switch is off. Its author SHALL still withdraw it, and the page header SHALL offer "Withdraw Suggestion" beside the closed label while one is open.

#### Scenario: A manager accepts after the switch goes off
- **WHEN** a manager accepts a suggestion that was submitted before the contributions switch went off
- **THEN** the system writes it to the page as a new version

#### Scenario: The author withdraws on a closed page
- **WHEN** the author of an open suggestion opens the closed managed page and clicks "Withdraw Suggestion"
- **THEN** the system deletes the suggestion and it leaves every review queue

### Requirement: The managers review the suggestions of their page
A suggestion on a managed page SHALL be reviewed by its managers and by holders of `manage:pages` on the page. Where an enabled approval rule covers the page, the reviewer groups of the rule and holders of `review:pages` SHALL also review it, as today. Each of these reviewers SHALL accept or decline it. Where no rule covers the page, holders of `review:pages` alone SHALL not review it, as today. A guest SHALL review nothing.

#### Scenario: A manager opens the review queue
- **WHEN** a manager with `read:pages` on a managed page opens the review queue
- **THEN** the queue lists the open suggestions of that page

#### Scenario: A rule reviewer accepts on a managed page
- **WHEN** a member of a reviewer group of an approval rule that covers a managed page accepts a suggestion on it
- **THEN** the system writes the suggestion to the page as a new version

#### Scenario: A manager opens the page
- **WHEN** a manager opens a managed page that has open suggestions
- **THEN** the page offers the review button and the per-page list of suggestions

#### Scenario: A manager who cannot read the page
- **WHEN** a manager without `read:pages` on the page opens the review queue
- **THEN** the queue does not list the suggestions of that page

#### Scenario: A holder of review rights with no rule
- **WHEN** a holder of `review:pages` who is not a manager opens the queue, and no approval rule covers the managed page
- **THEN** the queue does not list the suggestions of that page

### Requirement: A reviewer still needs to see the page
A reviewer of a managed page SHALL still need `read:pages` on it. On a page that is not live, a reviewer SHALL also need `write:pages` or `manage:pages`.

#### Scenario: A manager and a page that is not live
- **WHEN** a manager with `read:pages` only opens the queue while the managed page is a draft
- **THEN** the queue does not list the suggestions of that page

### Requirement: The review screen shows the proposed properties
The suggestion that a reviewer opens SHALL carry the proposed title, description, and tags, or null for a suggestion that proposes none. It SHALL also carry the current title, description, and tags of the page. The review screen SHALL show each changed property above the text diff, with the current value and the proposed value. It SHALL show added tags and removed tags apart. A suggestion with no property change SHALL show the text diff alone.

#### Scenario: A manager opens a suggestion with a new title and a tag
- **WHEN** a manager opens a suggestion that proposes a new title and adds one tag
- **THEN** the review screen shows the current and the proposed title, the added tag, and the text diff below them

#### Scenario: A suggestion with the text only
- **WHEN** a reviewer opens a suggestion that changes the text only
- **THEN** the review screen shows the text diff and no property panel

### Requirement: Accepting a suggestion records its author
Accepting a suggestion SHALL write it to the page as one new version, with the text and every proposed property. For a suggestion from an account, the version SHALL record that account as its author. For a guest suggestion, the version SHALL record the reviewer, as today. The audit entry for the acceptance SHALL record the reviewer as the actor and SHALL name the new version. The acceptance webhook SHALL carry the reviewer id, as today.

#### Scenario: A manager accepts an editor's suggestion
- **WHEN** a manager accepts a suggestion from an editor that proposes new text, a new title, a new description, and a new tag
- **THEN** the page shows all four, and the history names the editor as the author of one new version. The audit entry names the manager and the version

#### Scenario: A guest suggestion is accepted
- **WHEN** a reviewer accepts a suggestion from a guest
- **THEN** the history names the reviewer as the author of the new version

### Requirement: Accepting a tag change needs the tag rights of the reviewer
A reviewer needs `write:tags` on the page as it stands and as the tags leave it. Without it, accepting a suggestion that changes the tags SHALL be refused with 403. It SHALL also be refused for a reviewer without `write:pages` on the page as the tags leave it. The suggestion SHALL then stay open and the page SHALL stay unchanged.

#### Scenario: A manager without tag rights accepts a tag change
- **WHEN** a manager without `write:tags` on the page accepts a suggestion that adds a tag
- **THEN** the system answers 403 with the message `You are not allowed to change the tags on this page.`, the suggestion stays, and the page is unchanged

### Requirement: An accepted suggestion publishes like any other version
After an acceptance, the page watchers SHALL be told as for any publish. On a page with sign-off, the approvers SHALL be asked to sign the new version. The render SHALL be sanitized against what the reviewer can embed, as today.

#### Scenario: A page with sign-off
- **WHEN** a manager accepts a suggestion on a live page whose sign-off mode is on
- **THEN** the approvers are asked to sign the new version

### Requirement: A reviewer declines with an optional comment
The decline route SHALL take an optional `comment` of up to 1000 characters. Declining SHALL delete the suggestion with its proposed properties and leave the page unchanged. The author SHALL not reopen a declined suggestion. The review screen SHALL offer a comment field in the decline dialog. The audit entry SHALL not hold the comment. The decline webhook SHALL carry the comment.

#### Scenario: A manager declines with a comment
- **WHEN** a manager declines a suggestion with a comment
- **THEN** the system answers 200, the suggestion is gone, and the page is unchanged

#### Scenario: A comment that is too long
- **WHEN** a reviewer sends a comment of 1001 characters
- **THEN** the system answers 400 and the suggestion stays

### Requirement: The author hears the result
A new notification category, "Suggestion reviewed", SHALL tell the author of a suggestion from an account that a reviewer accepted or declined it. A declined entry SHALL carry the comment. The category SHALL check `read:pages` on the page and follow the rule for pages that are not live. A guest author SHALL get no notification. The reviewer SHALL not be told of their own decision.

#### Scenario: The author's suggestion is accepted
- **WHEN** a reviewer accepts a suggestion from an editor
- **THEN** the editor gets one "Suggestion reviewed" entry that says it was accepted

#### Scenario: The author's suggestion is declined
- **WHEN** a reviewer declines it with a comment
- **THEN** the editor gets one entry that says it was declined, with the comment

### Requirement: The author controls the result notification
The "Suggestion reviewed" category SHALL be on for the inbox and email by default. The author SHALL be able to turn it off in Profile, Notifications.

#### Scenario: The author turns the category off
- **WHEN** an author turns off "Suggestion reviewed" for both channels and a reviewer then declines their suggestion
- **THEN** the author gets no entry and no mail

### Requirement: The managers are told of a new suggestion
The "Suggestions to review" notification SHALL reach the managers of the page: each listed user and each current member of each listed group, once each. It SHALL also reach the reviewer groups of a covering approval rule, as today. Each recipient SHALL still pass the read check, the rule for pages that are not live, and their own preferences. The author SHALL not be told of their own suggestion.

#### Scenario: A group manages the page
- **WHEN** an editor submits a suggestion on a page managed by a group of three members
- **THEN** each of the three members who can read the page gets one entry, and the author gets none

### Requirement: The open suggestions of a page are readable for later warnings
The per-page suggestion list and the page payload SHALL list the open suggestions of a managed page to each of its reviewers, managers included. Each entry SHALL carry the author name, the dates, and whether the page changed since. Change 12 builds its warning on this list.

#### Scenario: A manager reads the per-page list
- **WHEN** a manager calls `GET /sites/:siteId/pages/:pageId/submissions` for a managed page with two open suggestions
- **THEN** the system answers `canReview: true` with both suggestions, oldest first

### Requirement: An author withdraws their open suggestion
The system SHALL offer `DELETE /sites/:siteId/pages/:pageId/suggestions/self`. It SHALL delete the open suggestion of the signed-in caller on that page, with its proposed properties, and answer 204. It SHALL answer 401 to a request without an account. It SHALL answer 404 for a page the caller cannot read, and for a caller with no open suggestion. The route SHALL work regardless of what the contributions switch says.

#### Scenario: An author withdraws
- **WHEN** an author with an open suggestion calls the route
- **THEN** the system answers 204 and the suggestion leaves every review queue

#### Scenario: Nothing to withdraw
- **WHEN** a signed-in caller with no open suggestion on the page calls the route
- **THEN** the system answers 404

### Requirement: The editor offers the withdraw, and the withdraw is audited
The editor in suggest mode SHALL offer "Withdraw Suggestion" while the author has an open suggestion. A successful withdraw SHALL record one audit entry `withdrawPageEdit`.

#### Scenario: An author withdraws from the editor
- **WHEN** an author with an open suggestion clicks "Withdraw Suggestion" in suggest mode and accepts the prompt
- **THEN** the suggestion is gone and the audit log holds one `withdrawPageEdit` entry

### Requirement: An author with upload rights attaches files to a suggestion
A signed-in author who holds `write:assets` at the page folder SHALL be able to attach new images and files in suggest mode. On submit, the files SHALL upload through the same upload dialog as a save. They SHALL land in the folder a save uses. An author without that permission, and every guest, SHALL get the existing refusal note, and nothing SHALL be inserted.

#### Scenario: An author with upload rights pastes an image
- **WHEN** an author with `write:assets` at the page folder pastes an image in suggest mode and submits
- **THEN** the image uploads, and the stored suggestion links to it

#### Scenario: An author without upload rights pastes an image
- **WHEN** an author without `write:assets` at the page folder pastes an image in suggest mode
- **THEN** the editor shows the refusal note and inserts nothing

### Requirement: An attached file is an ordinary asset
From the upload on, each file attached to a suggestion SHALL be an ordinary asset that anybody with `read:assets` there can read. A declined or withdrawn suggestion SHALL leave its files in place.

#### Scenario: A suggestion with a file is declined
- **WHEN** a reviewer declines a suggestion whose author attached an image
- **THEN** the image stays in the folder as an asset

### Requirement: The new controls are readable in both themes
The closed label, the managed banner, and the property panel of the review screen SHALL be readable in the light and the dark theme.

#### Scenario: The dark theme
- **WHEN** a reviewer opens a suggestion with property changes in the dark theme
- **THEN** the property panel shows its labels and values with readable contrast

### Requirement: The suggestion flow leaks nothing
The change SHALL add no email address to any response. Reviewers keep seeing what they see today, plus the proposed and current properties. The review queue SHALL list no suggestion on a page that the reviewer cannot read. No API response, log line, or tracked file that this change produces SHALL contain a secret.

#### Scenario: A reviewer reads a suggestion from an account
- **WHEN** a manager opens a suggestion from an account in the review screen
- **THEN** the answer carries the same author fields as today, and no new author field
