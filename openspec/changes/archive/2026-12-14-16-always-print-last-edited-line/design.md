# Design

## Context

See proposal.md, section Why. The spec delta is `specs/page-print-header/spec.md`.

The current state comes from the code of the fork base, upstream 3.8.1:

- `printLastEditedBy` in `frontend/src/components/PageHeader.vue` builds the printed line. It returns an empty string in six cases.
- The six cases are `editorStore.isActive`, `!siteStore.features.lastEditedBy`, `!pageStore.showLastEditedBy`, `!pageStore.authorId`, `!pageStore.authorName`, and `!pageStore.updatedAt`.
- In every other case, it returns `t('common.page.printLastEditedBy', { name, date })`. The date comes from `userStore.formatDate`.
- The template shows the line in `.page-header-print-meta` (`v-if="printLastEditedBy"`). The scoped style of the same file hides that class on screen and shows it under `@media print`.
- The sidebar block in `frontend/src/pages/Index.vue` (computed `showLastEditedBy`) keeps both switches. It is the place of the last editor on screen.
- The old fork printed `common:page.printMeta` with `authorName` and `updatedAt` and no switch. The file is `client/themes/default/components/page.vue` in the repository `../wiki`, commit `741b54ad`.

## Goals / Non-Goals

**Goals:**

- The printed line prints regardless of what the two switches say.
- The screen keeps both switches.

**Non-Goals:**

- Any change to the backend, to a schema, to the sidebar, or to `PageVersionHeader.vue`.

## Decisions

### D1. The backend already returns the editor, so the change is frontend only

The single-page handler in `backend/api/pages.ts` builds `{ ...pageFields, printQrCode, ... }`. It spreads the whole page row.

`authorName` comes from the join on the users table in `backend/models/pages.ts` (`authorName: usersTable.name`). The page schema in `backend/api/schemas/page.ts` declares `authorName` and `updatedAt`.

No backend code reads `features.lastEditedBy` for this fetch, and none filters on `showLastEditedBy`. The backend stores `showLastEditedBy` and uses it in two other places. `backend/mcp/tools/pages.ts` is the MCP tool, and it hides `lastEditedBy`. `backend/models/tree.ts` copies the property.

So the response is the same before and after the change. It carries `authorName` and `updatedAt` for every fetched page, to every caller who passes `read:pages` on the page. That includes a guest on a page that the guests group reads.

The browser already holds the name for a page whose editors hid it on screen. The hiding is a rendering choice of `Index.vue`. The change adds no field, no permission, and no route.

The privacy consequence is a point that the user accepts or rejects. After the change, the name of the last editor appears on paper for pages where the editors turned the property off. A reader of such a page already receives the name in the API response. The default applied is "the name prints, as decided".

### D2. Remove the two switch tests from `printLastEditedBy`

In `frontend/src/components/PageHeader.vue`, delete `!siteStore.features.lastEditedBy` and `!pageStore.showLastEditedBy` from the condition of `printLastEditedBy`. Keep `editorStore.isActive`, `!pageStore.authorId`, `!pageStore.authorName`, and `!pageStore.updatedAt`.

Rewrite the comment above the computed value. The new comment says that the line stands in for the sidebar block on paper. It also says that the line prints regardless of what the screen switches say, because a printed sheet names its last editor.

Keep the `authorId` test. It is the "no recorded author" case of the spec.

The computed value reads `pageStore` and `siteStore` reactively, so the change needs no reload. The `siteStore` import stays in the file because `printQrCode` uses it.

### D3. Rule file

`.claude/rules/print.md` has a bullet that starts with "The last-edited line follows the screen switches". Rewrite that bullet. The new text says that the line ignores both switches. It also names the cases that still print nothing: an open editor, and a page with no author, no name, or no date. Keep the QR sentence unchanged.

This is working rule D: the durable fact lives in the rule file. No design under `dev/specs/` covers this subsystem.

### D4. Stored shape, permissions, locale

- No stored key, column, or setting changes. The change adds no migration and no startup check. The `schema-migration` step is skipped because `backend/db/schema.ts` does not change.
- No permission is added or changed. The fetch tests `read:pages` in the handler, as before.
- No locale key is added or changed. `common.page.printLastEditedBy` reads "Last edited by {name} on {date}" in `backend/locales/en.json`.
- The site setting "Last Edited By" and the page property keep their labels. The admin hint describes the sidebar and does not claim to hide the printed line, so it stays.
- A note that print ignores the switch is a question for the user. See Open Questions.

### D5. Verification tier

The change removes two conditions from one computed value. The print markup, the CSS, and the color already exist, and change 03 tested them on a throwaway instance.

CLAUDE.md, section `How far to go verifying a change`, and working rule C apply. A removed condition does not earn a throwaway instance. The local check set is enough, plus a read of the condition in the file.

### D6. Rollback

Restore the two tests in `printLastEditedBy` and the bullet in `.claude/rules/print.md`. The change stores nothing, so a rollback has nothing else to undo.

## Risks / Trade-offs

- A page whose editors hid their name now prints it. Mitigation: the decision is explicit, and the name was already in the response. A site that wants the old behavior needs a new setting, and this change does not add one.
- The label of the page property "show last edited by" now covers the screen only. Some editors expect it to cover paper too. See Open Questions.

## Migration Plan

None. The change ships with the next frontend build. An installation on the earlier commit gets the new print behavior at the next page load, with no data change.

## Assumptions

- Every claim in D1 comes from a read of the current code on 2026-12-08. Before any edit, the implementer repeats the searches of task 1.1.

## Open Questions

- Does the user accept the privacy consequence of D1? Default applied: yes, the name prints, as decided.
- Does the label or the hint of the page property say that print ignores it? Default applied: no, and this change adds no locale change.
