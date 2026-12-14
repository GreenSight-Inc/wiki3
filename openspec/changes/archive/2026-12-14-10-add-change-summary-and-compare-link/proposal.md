# Proposal

## Why

In the Wiki.js 2 fork, the email to a page watcher says who changed the page. It shows a short count of the changes. It links to a side-by-side comparison of two versions. The email to a sign-off approver who signed an earlier version shows what changed since that version. Wiki.js 3 has neither. The watch email links to the page only, and the history view cannot open on a given pair of versions from a link. Management decided on 2026-12-08 that the new wiki needs every feature of the old wiki. The archived change 07 named the delta email as a non-goal. It is now in scope.

## What Changes

- A watch notification for an edit or a move carries a change summary: a stats line and a compare link. The stats line reads like `+42 / -7 lines (changed sections: 3)`. The compare link opens the history view on a side-by-side comparison of two versions.
- A sign-off request to an approver who signed an earlier version carries the same summary. It runs from the version that approver last signed to the current version. A first-time approver gets the plain request as today.
- The in-app inbox entry of both categories carries the compare link. It carries no stats line.
- The link has the shape `/i/<pageId>?compare=<fromVersionId>,<toVersionId>`. An empty `fromVersionId` means the empty page, as the history view shows for the first version. The page address `/i/<pageId>` now keeps its query string when it redirects to the page.
- The history overlay opens on the pair named in `compare`. A visitor without `read:history` on the page sees the page and a notice, never the versions.
- The fan-out resolves the two versions and records them in the entry. The mail drain computes the stats at send time with a bounded line count. The request that saves the page still does one INSERT.
- The summary appears only to a recipient who holds `read:history` on the page. Any other recipient gets the mail and the inbox entry exactly as today.
- A new rule section in `.claude/rules/notifications.md` and `.claude/rules/page-sign-off.md` records the durable facts (working rule D).

## Capabilities

### New Capabilities

- `page-change-summary`: the change summary and the compare link in watch notifications and in the inbox. It also covers the deep link into the history view and who sees them.

### Modified Capabilities

- `page-sign-off`: adds the delta request for an approver who signed an earlier version. The requirement Sign-off request notification stays as it is. The new requirement adds to it.

## Non-goals

- No assigned watchers and no group watchers. Change 08 owns them.
- No notification delay per page. Change 09 owns it. The email window and `emailAfterFor` stay as they are.
- No managed pages and no draft emails. Change 11 owns them.
- No compare link for a deleted page or for the recycle bin. The history view of a deleted page stays as it is.
- No summary in the comment, reply, mention, review, lifecycle, or page-created notifications.
- No stats line in the inbox. The inbox shows the link only.
- No new permission, global or page. The summary follows `read:history`.
- No change to the rule for reading history, and no new history route. The compare link opens the history view that exists today.
- No list of every author in a coalesced window. The mail names the last actor, as it does today.
- No manual "request sign-off again" action, and no sign-off change for a version that is not live.
- No new dependency.

## Impact

- Workspaces: backend and frontend. Not blocks.
- Rule files: `.claude/rules/notifications.md` covers the notification pipeline. `.claude/rules/page-sign-off.md` covers the sign-off request. The notifications design is `dev/specs/notifications.md`, section Email and section Coalescing. No rule file covers the history overlay, and the notifications rule file takes the deep link.
- Stored shape: no table and no column changes. Two things change in stored JSON. The `data` column of `notifications` entries gains the keys `versionId`, `fromVersionId`, and `canCompare` for new entries only. An entry written before the upgrade has none of them, so it shows no summary. That is the correct reading, not a fallback, because no summary was ever computed for it. The event `data` JSON gains `versionId` for `page:edit` and `page:rename`. Both shapes sit in JSONB that no migration owns, and no committed reader depends on a missing key. So the change adds no migration. Design.md decision 1 gives the reasoning, and `schema-migration` is skipped.
- Permissions, all from CLAUDE.md section Permissions:
  - `read:history` on the page, a page rule permission, decides whether a recipient gets the summary and the link. The fan-out checks it per group set, as it checks `read:pages`.
  - `read:pages` on the page stays the grant for the notification itself.
  - `read:history` and `read:pages` on the page decide what the history overlay shows when it opens from a link. The existing history routes already enforce both.
- API: no route is added or changed. The inbox list route already returns the entry `data`, which now carries the three keys.
- Locale keys in `backend/locales/en.json`. Design.md section Locale keys lists each with its string. They are `notifications.changes.stats`, `notifications.changes.statsApproximate`, `notifications.changes.statsNone`, `notifications.changes.statsTooLarge`, `notifications.changes.sinceSigned`, `notifications.changes.compare`, `notifications.changes.compareSinceSigned`, `mail.notification.compare`, `mail.notification.compareSinceSigned`, `history.compareNoAccess`, `history.compareNotFound`.
- New dependencies: none. The line counts use `diff` 9.0.0, which `backend/package.json` already lists and `backend/models/approvals.ts` already imports.
- Verification tier: the check set plus a throwaway instance (working rule C). The deep link is a flow with real state. A save makes versions, and a link opens the overlay on them. The overlay also meets existing stylesheet rules. No browser shows the mail body. The instance test covers the link and the overlay. A read of the rendered text covers the mail. The backend boots only on Node.js 26, so the instance runs in the dev container.
- Related changes: change 08 changes who counts as a watcher, and change 09 changes when a mail is due. Neither changes the entry keys this change adds. Whichever change lands second rebases over `backend/notifications/fanout.ts`.

## Open Questions

- Which two versions does a watcher summary cover? Default applied: from the version before the first version the unread entry absorbed, to the latest version it absorbed. That is "since you last read the page". The user confirms.
- Which permission gates the summary? Default applied: `read:history` alone, because the history routes gate the full source on it. Requiring `read:source` too hides the summary from a recipient who already fetches the whole text. The user confirms. Answered on 2026-12-08: the user confirmed `read:history` alone, for the count and for the link.
- Does a `changesRequested` verdict count as the baseline for an approver? Default applied: only a `signed` verdict does. The user confirms.
- What does a first-time approver get? Default applied: the plain request with the link to the page, as today. The old fork linked to the history view. The user confirms. Answered on 2026-12-08: the plain request.
- Are the size limits right? Default applied: exact line diff up to 1,500 combined lines, 1,000,000 characters per version, and stats for the first 10 entries of one mail. The user confirms or gives other numbers.
- Does the login redirect keep the query string? Default applied: yes, and task 4.5 reads the code to confirm it. If the redirect drops it, a signed-out visitor lands on the page without the comparison, and the user decides whether that is acceptable. Checked on 2026-12-09 by task 4.5. The unauthorized redirect keeps the full path with the query. The id lookup behind `/i/<pageId>` answers 404 to a visitor who cannot read the page. That visitor lands on the not-found screen, and the query is lost. Every notification link has this limit today. The change records it as a known limit and adds no workaround.
