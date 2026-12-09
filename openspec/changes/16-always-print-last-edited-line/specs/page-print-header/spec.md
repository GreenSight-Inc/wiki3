## RENAMED Requirements

- FROM: `### Requirement: Last-edited line follows the existing switches`
- TO: `### Requirement: Last-edited line ignores the last-editor switches`

## MODIFIED Requirements

### Requirement: Last-edited line ignores the last-editor switches

The printed last-edited line SHALL print regardless of the site switch "Last Edited By" and of the page property "show last edited by". Both switches SHALL keep their effect on screen only. While the page is open in the editor, the line SHALL NOT print. For a page with no recorded author or no update date, the line SHALL NOT print. Every reader who may read the page, a guest included, SHALL get the line.

#### Scenario: Site hides the last editor

- **WHEN** an administrator turns off "Last Edited By" under Admin, General, and a reader prints a page that has an author
- **THEN** the printed header shows the last-edited line, and the sidebar on screen shows no last editor

#### Scenario: Page hides the last editor

- **WHEN** a page has its "show last edited by" property off and a reader prints it
- **THEN** the printed header shows the last-edited line, and the sidebar on screen shows no last editor

#### Scenario: Both switches off

- **WHEN** the site switch and the page property are both off and a reader prints the page
- **THEN** the printed header shows "Last edited by" with the author name and the update date

#### Scenario: Guest prints

- **WHEN** a reader with no session prints a page that the guests group may read
- **THEN** the printed header shows the last-edited line

#### Scenario: Switch turned off while the page is open

- **WHEN** an administrator turns off "Last Edited By" and a reader prints a page that was loaded before
- **THEN** the printed header still shows the line, with no reload

#### Scenario: Page with no recorded author

- **WHEN** a reader prints a page with no recorded author
- **THEN** the printed header shows no last-edited line

#### Scenario: Author prints from the editor

- **WHEN** an author prints while the page is open in the editor
- **THEN** the printed header shows no last-edited line and no QR code

## ADDED Requirements

### Requirement: Page fetch carries the last editor regardless of the switches

A fetch of a single page SHALL return `authorName` and `updatedAt` while the site switch "Last Edited By" or the page property "show last edited by" is off. The fetch SHALL keep its existing permission, `read:pages` on the page. The change SHALL add no field to the response and no permission to the route. No secret SHALL appear in an API response, a log line, or a tracked file that the change produces.

#### Scenario: Reader fetches a page with the switches off

- **WHEN** a reader with `read:pages` fetches a single page whose switches are off
- **THEN** the response holds `authorName` and `updatedAt`, as it did before the change

#### Scenario: Reader without read access

- **WHEN** a reader without `read:pages` on the page fetches it
- **THEN** the server answers 404 or 403 as it does today, and returns no author name

#### Scenario: Installation on the earlier commit after the upgrade

- **WHEN** an installation upgrades from the commit that follows the switches in print, with no migration
- **THEN** the stored settings and page properties keep their values, and printed pages carry the line from the first load
