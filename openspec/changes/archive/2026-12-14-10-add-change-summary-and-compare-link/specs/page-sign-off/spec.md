# Spec Delta

## ADDED Requirements

### Requirement: Delta request for an approver who signed before
A sign-off request SHALL show what changed since the version the approver last signed, when that approver signed an earlier version of the page. The approver SHALL also hold `read:history` on it. The request SHALL carry a stats line and a compare link from that version to the current version. The same SHALL hold for the in-app entry, except that it SHALL carry the link and no stats line. The requirement Sign-off request notification SHALL still apply in full.

#### Scenario: Approver who signed an earlier version
- **WHEN** a page in approve mode gets a new version and an approver signed an earlier one and holds `read:history`
- **THEN** that approver receives the request with a stats line and a link that compares the signed version with the new version

#### Scenario: First-time approver
- **WHEN** a page gets a new version and an approver has never signed any version of it
- **THEN** that approver receives the plain request with the link to the page and no stats line

#### Scenario: Approver without history access
- **WHEN** an approver signed an earlier version but lacks `read:history` on the page
- **THEN** that approver receives the plain request, as before this change

### Requirement: Which version counts as the last signed
The last signed version of an approver SHALL be the newest version of the page that the approver signed and that is older than the version now requested. A verdict of `changesRequested` SHALL NOT count. A signed version that the history purge deleted SHALL NOT count, and the next older signed version that still exists SHALL count instead.

#### Scenario: Signed twice
- **WHEN** an approver signed versions 2 and 4 of a page and version 6 is now requested
- **THEN** the comparison runs from version 4 to version 6

#### Scenario: Changes requested only
- **WHEN** an approver only requested changes on version 2 and version 3 is now requested
- **THEN** the approver gets the plain request

#### Scenario: Signed version purged
- **WHEN** the only version an approver signed was deleted by the history purge
- **THEN** the approver gets the plain request

### Requirement: Several publishes before the approver looks
When several versions are published before the approver looks, the entry SHALL be recomputed for each. The comparison SHALL always run from the last signed version to the latest version.

#### Scenario: Two publishes in a row
- **WHEN** versions 5 and 6 are published and the approver signed version 4
- **THEN** the single entry compares version 4 with version 6

#### Scenario: Approver signs between two publishes
- **WHEN** an approver signs version 5 while an older request entry is unread and version 6 is then published
- **THEN** the entry compares version 5 with version 6

### Requirement: Summary of a request follows the same limits
The stats of a delta request SHALL follow the requirements Stats line and Cost of the stats is bounded of the capability page-change-summary. The compare link SHALL open as the requirement Opening the history view from a link says.

#### Scenario: Large page
- **WHEN** a delta request covers a page too large to count exactly
- **THEN** the request carries an approximate stats line and the compare link
