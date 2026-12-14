## MODIFIED Requirements

### Requirement: Properties panel section
The page properties panel SHALL show a Sign-off section with the mode and the approver pickers to a person with `manage:pages` on the page. A person with `write:pages` but not `manage:pages` SHALL see the mode and the approvers read-only. The section SHALL be hidden in suggest mode and from a person who holds neither permission. The approver list SHALL show its staged edits as the capability `staged-people-lists` defines: a "new" mark on an added approver, a crossed-out "removing" entry with an Undo control for a removed one, and Apply changes and Discard buttons. Apply changes SHALL send the sign-off route alone and SHALL record no version. The header Save SHALL still send a staged sign-off edit after the page save, as the owners do.

#### Scenario: Manager edits the section
- **WHEN** a person with `manage:pages` changes the mode in the panel and saves the page
- **THEN** the mode and the approvers save and the page records one version for the page save only

#### Scenario: Writer without manage:pages
- **WHEN** a person with `write:pages` but not `manage:pages` opens the panel
- **THEN** the section shows the mode and the approvers as text with no control

#### Scenario: Manager stages a removal
- **WHEN** a person with `manage:pages` removes a saved approver
- **THEN** the approver stays in the list, crossed out and marked "removing", with an Undo control, and the server still holds the approver

#### Scenario: Manager applies the staged edit
- **WHEN** that person activates Apply changes
- **THEN** one `PUT` to the sign-off route saves the mode and the approvers. The page records no version, and the list shows the saved approvers with no mark
