# managed-page-publishing Specification

## Purpose
Only a publisher changes a managed page directly. This capability defines who a publisher is and what every path that writes a page does for a person who is not one.

## Requirements

### Requirement: A publisher of a managed page is defined once
A publisher of a managed page SHALL hold `write:pages` on the page. The word publisher in this capability means that person. A signed-in person qualifies, and so does a personal access token that acts as its owner. The person SHALL also be a manager of the page, or hold `manage:pages` on it. `manage:system` SHALL pass, as it passes every page check. Being a manager SHALL grant no right by itself: no read right and no direct save.

#### Scenario: A manager with edit rights
- **WHEN** a manager of a managed page who holds `write:pages` on it saves the page
- **THEN** the save publishes at once

#### Scenario: A manager without edit rights
- **WHEN** a manager of a managed page without `write:pages` on it sends a direct save
- **THEN** the system answers 403 as it does for any person without `write:pages`

#### Scenario: A holder of manage rights who is not listed
- **WHEN** a person with `write:pages` and `manage:pages` on a managed page saves it
- **THEN** the save publishes at once

### Requirement: Pages that are not managed keep their behavior
On a page that is not managed, every write path SHALL behave as before this change. A listed manager of a page with the switch off SHALL publish as any editor does.

#### Scenario: A page that is not managed
- **WHEN** a person with `write:pages` saves a page that is not managed
- **THEN** the save publishes at once, as before

### Requirement: A direct save by a person who is not a publisher is refused
On a managed page, a direct save SHALL answer 403 with the code `pageManaged` to a person who holds `write:pages` but is not a publisher. The refusal SHALL cover a content change, a property change (title, description, tags, publish state, schedule, and the other page fields), and a version restore. The system SHALL change nothing. The message SHALL say that the change has to go through a suggestion. The refusal SHALL stand regardless of what the contributions switch of the page says.

#### Scenario: An editor sends a direct save
- **WHEN** an editor who is not a publisher sends `PATCH /sites/:siteId/pages/:pageId` with new content
- **THEN** the system answers 403 with the code `pageManaged` and the page is unchanged

#### Scenario: An editor restores a version
- **WHEN** an editor who is not a publisher restores an old version from the history
- **THEN** the system answers 403 with the code `pageManaged` and the page is unchanged

#### Scenario: An editor changes only the tags
- **WHEN** an editor who is not a publisher sends a save that changes only the tags
- **THEN** the system answers 403 with the code `pageManaged`

#### Scenario: Contributions turned off
- **WHEN** an editor who is not a publisher sends a direct save to a managed page whose contributions switch is off
- **THEN** the system answers 403 with the code `pageManaged` and the page is unchanged

#### Scenario: A publisher on a page closed to suggestions
- **WHEN** a manager with `write:pages` saves a managed page whose contributions switch is off
- **THEN** the save publishes at once

### Requirement: Every other write path refuses a person who is not a publisher
Each path keeps its own permission check. On a managed page, it SHALL then refuse a person who is neither a manager nor a holder of `manage:pages`. The refusal SHALL be 403 with the code `pageManaged`. The paths are a change of editor, a move or rename, and a delete. A change of the page owners or the lifecycle rules is refused too. For a folder that holds a managed page on which the caller is not a publisher, a folder delete SHALL answer 403.

#### Scenario: Converting the editor
- **WHEN** an editor who is not a publisher asks to convert a managed page to another editor
- **THEN** the system answers 403 with the code `pageManaged` and the page keeps its editor

#### Scenario: Deleting a managed page
- **WHEN** a person with `delete:pages` who is neither a manager nor a holder of `manage:pages` deletes a managed page
- **THEN** the system answers 403 with the code `pageManaged` and the page stays

#### Scenario: Deleting a folder that holds a managed page
- **WHEN** a person who passes the folder delete checks deletes a folder, and is not a publisher on one managed page under it
- **THEN** the system answers 403 and deletes nothing

#### Scenario: Changing the owners
- **WHEN** an editor who is not a publisher changes the owners of a managed page
- **THEN** the system answers 403 with the code `pageManaged` and the owners stay

### Requirement: Paths that need manage rights stay as they are
The sign-off settings, the edit lock, and the assigned watchers SHALL keep needing `manage:pages`. The managed settings SHALL need `manage:pages` on the page, or a place on the list together with `write:pages`. So only publishers and holders of `manage:pages` reach them. A folder move or rename SHALL keep needing `manage:pages` on every page under the folder. A request to render a page again from its stored source SHALL work as before, since it changes no content.

#### Scenario: A manager clears the edit lock
- **WHEN** a manager with `write:pages` and no `manage:pages` asks to clear the edit lock of a managed page
- **THEN** the system answers 403 as it does today

#### Scenario: Rendering a managed page again
- **WHEN** an editor who is not a publisher asks to render a managed page again from its source
- **THEN** the system queues the render as before and records no version

### Requirement: The edit lock comes before the managed check
A managed page that is locked against edits SHALL answer 423 to every write, a publisher included. A suggestion SHALL be refused on a locked page, as today.

#### Scenario: A publisher saves a locked managed page
- **WHEN** a manager with `write:pages` saves a managed page locked against edits
- **THEN** the system answers 423 and the page is unchanged

### Requirement: A collaboration room admits publishers only
On a managed page, the collaboration room SHALL refuse a person who is not a publisher. It SHALL use the close code it uses for a person without `write:pages`. A person who is not a publisher SHALL never add text to the shared document that a publisher then saves.

#### Scenario: An editor who is not a publisher opens a room
- **WHEN** an editor who is not a publisher connects to the room of a managed page
- **THEN** the system closes the connection as refused

### Requirement: The MCP edit tools meet the managed check
For a token owner who is not a publisher, the MCP tool that updates a page SHALL refuse a managed page. The refusal SHALL tell the assistant to use the suggest tool instead. The MCP move and delete tools SHALL answer as their routes do. The MCP suggest tool SHALL accept a suggestion on a managed page from an owner who holds `write:pages` and is not a publisher. On a managed page whose contributions switch is off, it SHALL answer as the suggestion route does.

#### Scenario: An assistant updates a managed page
- **WHEN** an assistant holding the token of an editor who is not a publisher calls the update tool on a managed page
- **THEN** the tool answers with an error that names the suggest tool, and the page is unchanged

#### Scenario: An assistant suggests on a managed page
- **WHEN** the same assistant calls the suggest tool on that page
- **THEN** the suggestion is stored and waits for the reviewers

### Requirement: Automated writes meet the managed check
A lifecycle rule whose author is not a publisher SHALL skip a managed page. The rule run SHALL record a reason, as it does for a locked page. Rewriting the links of pages after a move SHALL skip a managed page on which the mover is not a publisher. It SHALL report that page as `forbidden`. Check and Fix Content SHALL pass, since it runs with `manage:system`. A request acting as no user, a system API key included, SHALL never write a page, as today.

#### Scenario: A lifecycle rule adds tags
- **WHEN** a lifecycle rule written by an editor who is not a publisher adds tags, and one matching page is managed
- **THEN** the rule run skips that page with a reason and the page is unchanged

#### Scenario: Links are rewritten after a move
- **WHEN** a mover rewrites links and one linking page is managed while the mover is not a publisher on it
- **THEN** that page is left as it is and is reported under `skipped` with the reason `forbidden`

### Requirement: A storage import is the one exception
A storage import SHALL write a managed page regardless of what the managed settings say. A storage import is a git or SFTP sync, or a restore from a folder. This matches the edit lock. The page SHALL stay managed after the import. The importers of other wikis (Wiki.js 2, Confluence, XWiki, DokuWiki) SHALL meet the check, as they meet the edit lock.

#### Scenario: A git sync updates a managed page
- **WHEN** a git sync takes in a change to the file of a managed page
- **THEN** the page takes the change and stays managed with the same managers

#### Scenario: An importer meets a managed page
- **WHEN** a Wiki.js 2 import reaches an existing managed page
- **THEN** the import does not change that page and reports it as failed

### Requirement: The refusal leaks nothing
The `pageManaged` refusal SHALL name no manager. A caller without `write:pages` on the page SHALL get the refusal that it gets today, before any managed check. No API response, log line, or tracked file that this change produces SHALL contain a secret.

#### Scenario: A caller without read rights
- **WHEN** a caller without `write:pages` sends a direct save to a managed page
- **THEN** the system answers 403 with the message it gives today, and says nothing about managers
