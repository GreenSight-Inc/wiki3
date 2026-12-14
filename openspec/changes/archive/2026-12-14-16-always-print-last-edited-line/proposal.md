# Proposal

## Why

The printed page carries the line "Last edited by NAME on DATE" under the title. Change `03-add-print-header-and-qr-code` made the line follow two switches that hide the last editor on screen: the site switch `features.lastEditedBy` and the page property "show last edited by". The Wiki.js 2 fork always printed the line (commit `741b54ad`). GreenSight prints procedures and wants every sheet to name its last editor.

The user decided on 2026-12-08: the printed line always prints, regardless of what the two switches say. The switches keep their effect on screen. This is a settled decision.

## What Changes

- The printed last-edited line no longer reads `features.lastEditedBy` or the page property `showLastEditedBy`. It prints for every page that has a recorded author and an update date, except while the page is open in the editor.
- The sidebar block on screen keeps both switches, as before.
- The requirement "Last-edited line follows the existing switches" of the capability `page-print-header` is renamed and rewritten.
- The rule file `.claude/rules/print.md` loses the sentence that says the line follows the screen switches (working rule D).
- No backend change. The page fetch already returns `authorName` and `updatedAt` regardless of the two switches (see design D1).

## Non-goals

- A change to the switches on screen, to the admin screens, or to the page properties dialog.
- The version view, `PageVersionHeader.vue`. It gets no line, as in change 03.
- The QR code and its switch `features.printQrCode`.
- The MCP tool `backend/mcp/tools/pages.ts`, which keeps hiding `lastEditedBy` while the page property is off.
- A new setting that lets an administrator hide the printed line again.
- A change to the deployment in `greensight-wiki`.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `page-print-header`: the printed last-edited line ignores the site and page switches.

## Impact

- Workspaces: frontend only. Backend and blocks are not touched.
- Frontend file: `frontend/src/components/PageHeader.vue` (the computed value `printLastEditedBy`). Also its comment.
- Rule file: `.claude/rules/print.md`, one bullet.
- API: none changes. `GET /_api/sites/:siteId/pages/:pageIdOrHash` returns the same fields before and after.
- Stored shape: none changes. No migration, no startup check, no new key.
- Permissions: none new, none changed. The page fetch keeps `read:pages` on the page, checked in the handler.
- Locale keys: none new. `common.page.printLastEditedBy` stays.
- Dependencies: none.
- Privacy: the name of the last editor already reaches every reader of the page in the page fetch, with the switches off. The change adds nothing to a response. It only makes the browser print what it already holds. Confirm this (see Open Questions).
- Secrets: the change puts no secret in an API response, a log line, or a tracked file.
- Verification tier: the check set, with no throwaway instance. Reason in design D5.

## Assumptions

- The user's decision covers every reader who may read the page, a guest included. A guest holds `read:pages` only where an administrator granted it, and then already gets `authorName` in the fetch.
- The page without a recorded author still prints no line, as before. The decision is about the switches only.

## Open Questions

- Does the user confirm that a page whose editors hid the last editor on screen now prints the editor's name? The default applied is yes, as decided. The name is already in the fetch response for that page, so the effort and the stored shape do not change.
