# Design

## Context

See proposal.md section Why for the motivation. This section names only the code that shapes the approach. Every name below was checked against the working copy on 2026-12-08, on top of upstream 3.8.1.

- **Versions.** `pageHistory` holds one full row per change. `record()` in `backend/models/pageHistory.ts` snapshots the page row after the change. So a version is the page as it stood after that save. The change a save made is the version before it against the version it made. The id is a random uuid and is not monotonic. `latestVersionId` orders by `versionDate` descending, then `id` descending. The same order is used here wherever "older than" is needed. The old fork used a monotonic id and compared ids. That does not carry over.
- **Events.** `updatePage` and `movePage` in `backend/models/pages.ts` already hold `versionId` when they call `WIKI.models.notifications.emit('page:edit' | 'page:rename', ...)`. The emit data has no version today. `emit()` stays one INSERT.
- **Fan-out.** `backend/notifications/fanout.ts` reads a batch of events. It filters recipients with the category `access` per group set through `RunContext.mayAccess`. It writes entries with one upsert on `(userId, groupKey)` where `readAt IS NULL`. The upsert sets `data` to `excluded.data` plus a merged `variants` list. So a key that only the old entry holds is dropped on coalescing, and a key the new event holds wins.
- **Entries.** `snapshotOf` in `backend/notifications/snapshot.ts` builds the `data` of an entry. The inbox list route returns `data` as stored.
- **Mail drain.** `backend/notifications/mailer.ts` runs in a worker thread. `claim` takes the due entries of one person on one site. `entryOf` builds a `MailNotificationEntry`. `renderNotification` in `backend/models/mail.ts` draws one entry or a digest of up to `DIGEST_MAX_ENTRIES` (50). `isProtected` is read at send time.
- **Coalescing and the email window.** One unread entry per person per page. An entry that was sent stays sent until the person reads, so a page edited all afternoon is one email. Reading the page marks the entry read.
- **Sign-off.** `pageSignOff.versionRecorded` emits `page:signOffRequest` with `versionId`. `pageSignOffs` rows hold `versionId` with no foreign key, `userId`, and `verdict`. `signOffRequested` coalesces on `signOff:<pageId>`.
- **History view.** It is an overlay, `PageHistoryOverlay.vue`, opened with `siteStore.$patch({ overlay: 'PageHistory' })`. There is no history route and no `/h/` address. The overlay loads `GET /sites/:siteId/pages/:pageId/history` and sets side A and side B in `load()`. Side A null means the empty page. `MainOverlayDialog.vue` already opens the glossary from `?glossary=` and is the precedent for a query that opens an overlay.
- **Page by id.** The route `/i/:pageId` in `frontend/src/router/routes.js` redirects to the page and keeps only the hash. The query is lost today.
- **Access.** `GET …/history` and `GET …/history/:versionId` check `read:history` on the page with `mayOnPage`, after `loadReadablePage`. A locked page answers 403. `userStore.can('read:history')` gates the history button in `PageActionsCol.vue`.
- **The `diff` package** is a dependency of the backend at 9.0.0 and `backend/mcp/tools/history.ts` and `backend/models/approvals.ts` import it.

## Goals / Non-Goals

**Goals:**

- One summary, made once per pair of versions, shown in the mail and in the inbox.
- No work on the request path beyond the one INSERT that exists today.
- No reach to content for a person without the right to read history.

**Non-Goals:**

- No change to the pipeline for other categories.
- No stats in the inbox, and no stats stored in an entry.
- No change to the history routes, the purge, or the sign-off tables.

## Decisions

### 1. Stored shape and migration

No table or column changes. The migration list stays as it is, so there is no `db-generate` step and `schema-migration` is skipped.

JSONB keys that change:

- Event `data` gains `versionId` for `page:edit` and `page:rename`. Nothing reads an event after the fan-out has processed it. An event that was written before the upgrade and not yet fanned out has no `versionId`. The fan-out reads that as "no summary for this event". That is the true state of that event and not a fallback for an old format.
- Entry `data` gains `versionId` (the latest version the entry absorbed), `fromVersionId` (a version id, or `null` for the empty page), and `canCompare` (true). The three are written only when the recipient holds `read:history` and the event has a version.
- An entry written before the upgrade has none of the three keys and shows no summary. This follows CLAUDE.md section one. The code reads one shape. An absent key means that no summary was computed. No row is rewritten.

Alternative considered: store the stats in the entry. Rejected. It moves the diff to the fan-out, which runs per event for every recipient group. It also stores page-derived numbers for people who never get a mail.

### 2. Which two versions (open question 1)

Default: the window of the unread entry.

- `versionId` is the version of the latest absorbed event. Each event overwrites it, because `data` takes `excluded.data` on conflict.
- `fromVersionId` is the version before the first absorbed event. The fan-out finds it with one query per event: the newest `pageHistory` row of the page that sorts before the event version by `(versionDate, id)`. No row means the page arrived with this version and `fromVersionId` is `null`. The result is memoized in `RunContext` per event.
- On coalescing, the upsert keeps the existing `fromVersionId` when the entry already has the key. The fan-out adds the keys listed in the new category field `keepFirst` to the `SET data` expression with `CASE WHEN notifications.data ? 'fromVersionId' THEN notifications.data -> 'fromVersionId' ELSE excluded.data -> 'fromVersionId' END`. Only `watchedPage` lists `fromVersionId`.
- Reading the page marks the entry read. The next event then creates a new entry. Its `fromVersionId` is the version before that event, which is the version the person read or later. So "since the person last read" holds without a stored read pointer.

Edge: an entry that was written while the recipient lacked `read:history` has no `fromVersionId`. If the permission arrives, the next event writes the predecessor of that event as `fromVersionId`, not of the first. The summary then covers the last event only. Record this as a known limit.

Alternatives considered: the version at the last sent mail (needs a new stored pointer and a migration), and the page's whole history (unbounded). Both rejected.

### 3. Where the stats are computed (open question 5)

At mail time, in `mailer.ts`, inside the worker thread.

- The fan-out stores only ids, so it does no diff.
- A new helper `changeStats(fromVersionId, toVersionId)` in a new file `backend/notifications/changeStats.ts` reads the two `content` values and counts lines. It keeps a `Map` keyed by `from|to` for one run, so 200 recipients of one pair cost one count. The run creates the map in `sendPendingMail`.
- Limits, as constants in that file: `STATS_EXACT_MAX_LINES = 1500` combined lines, `STATS_MAX_CONTENT_CHARS = 1_000_000` per version, and `STATS_MAX_PER_MAIL = 10` entries per mail. Above the line limit the helper uses the linear line-multiset count of the old fork and sets `approximate`. Above the character limit it returns `tooLarge` and reads no text. The old fork measured about five seconds for jsdiff at 6,000 combined lines and minutes at 8,000 lines with heavy change. At 1,500 lines the exact count stays far below a second.
- The helper reads the length first: `SELECT id, length(content) AS size, CASE WHEN length(content) <= <limit> THEN content END AS content`. A version of an oversized page never reaches memory.
- The exact count uses `diffLines` from `diff` and counts parts as `+added / -removed / sections`. A section is a run of added and removed parts with no unchanged part between them. So a replaced line counts as one section, not two.
- A missing version (the purge) returns no stats. The mail then shows the link only if both ids exist, and no link otherwise. The helper answers `missing` and the entry shows nothing.
- A page behind a password at send time gets no stats and no link. The drain already has `isProtected`.

### 4. Access (open question 2)

- A new optional category field `holds: readonly string[]` lists page permissions that a recipient does not need but that unlock more of the entry. `watchedPage` and `signOffRequested` set `holds: ['read:history']`.
- The fan-out calls `ctx.mayAccess(event, permission, groupIds)` for each held permission per recipient, which memoizes per group set. For each recipient who holds `read:history` and when the event has a version, it writes `canCompare`, `versionId`, and `fromVersionId` into that recipient's row `data`. The check lives in `fanout.ts`, in the `values` map that builds the rows. The check for a page that is not live is the one `mayAccess` already makes.
- The mail drain and the inbox read `canCompare`. They never decide access. The history routes decide again at click time, with `mayOnPage` as today.
- The permission is `read:history`, a page rule permission. No route-level `permissions` applies, as CLAUDE.md section Permissions says. No new permission is introduced.
- A watcher with `read:pages` only gets today's mail. A guest is never a recipient.
- Gap between the fan-out and the mail: the mail drain does not re-check `read:history`. The window is the email delay. The default is a few minutes. A permission removed inside it still sends one stats line with counts and no text. Record this as an assumption. The history routes still refuse the link.

### 5. The approver baseline (open questions 3 and 4)

`signOffRequested` gets an `enrich` hook, called once per batch of recipients that hold `read:history`. It returns a map from user id to `fromVersionId`.

The query is one statement per batch:

- Join `pageSignOffs` to `pageHistory` on `versionId = pageHistory.id`.
- Filter `pageSignOffs.pageId = <page>`, `userId` in the batch, and `verdict = 'signed'`.
- Keep rows whose version sorts before the event version by `(versionDate, id)`.
- `DISTINCT ON (userId)` ordered by `userId`, `versionDate DESC`, `id DESC`.

The inner join drops a signed version that the purge deleted, so the next older signed version that still exists counts. A user with no row is first-time and gets no keys, so no summary. `changesRequested` verdicts are filtered out.

`signOffRequested` does not list `keepFirst`. The hook runs for every event, so each event rewrites `fromVersionId` with the approver's current last signed version. That handles an approver who signs between two publishes.

For `watchedPage`, `enrich` is not needed. The fan-out sets `fromVersionId` from the per-event memo of decision 2. To keep one path, the category field is `baseline: (event, userIds, ctx) => Promise<Map<string, string | null>>`, and `watchedPage` returns the same value for every id. The fan-out reads `baseline` for the recipients who hold `read:history`.

### 6. The compare link and the overlay (open question 6)

Format: `<baseUrl>/i/<pageId>?compare=<fromVersionId>,<toVersionId>`. An empty first part is the empty page. The two ids are lowercase uuids. The existing `urlOf` in `mailer.ts` already builds `<baseUrl>/i/<pageId>`.

Frontend:

- `routes.js`: the `beforeEnter` of `/i/:pageId` returns `{ path, hash, query: to.query }`.
- A new helper `frontend/src/helpers/compareUrl.js`, beside `glossaryUrl.js`, with `compareFromRoute(route)` that returns `{ from, to }` or null. It accepts only `^[0-9a-f-]{36}$` or empty for `from` and a uuid for `to`.
- `MainOverlayDialog.vue` gets a watcher like the glossary one. It waits until the page store holds a page id and the page permissions have loaded. The gate is `read:history` at the page in `userStore.pagePermissions`, as CLAUDE.md section Permissions says for a page control. If the reader holds it, the watcher patches `siteStore` with `overlay: 'PageHistory'` and `overlayOpts: { compare: { from, to } }`. If not, it shows a `notify` with `history.compareNoAccess`. Either way it removes `compare` with `router.replace`, so a reload or Back does not reopen it.
- `PageHistoryOverlay.vue` `load()` reads `siteStore.overlayOpts.compare`. If `to` is in the loaded list and `from` is empty or in the list, it sets `bId` and `aId`. Otherwise it keeps the default pair and notifies with `history.compareNotFound`. The list is the page's own list from the existing route, so a version of another page is never found and nothing leaks.
- `PageActionsCol.vue` still opens the overlay with `overlayOpts: {}`. The overlay clears `overlayOpts` once it has read them, as `PageSourceOverlay.vue` does.

Known limit, found by task 4.5: the id lookup behind `/i/<pageId>` answers 404 to a visitor who cannot read the page. A signed-out visitor then sees the not-found screen and loses the query. A visitor who reaches the page and is refused keeps the query through sign-in, because the unauthorized redirect keeps the full path. The change adds no workaround.

The watcher waits for a page load that finished at the current route. A link that the inbox opens can name another page than the one in the store, and the old page id and permissions do not count.

A visitor without the permission: the page renders as for any visitor. The overlay never opens, the history routes are never called, and one notice appears. A visitor who is not signed in and cannot read the page goes through the existing login flow. Whether the query survives that flow is task 4.5 and open question 6.

### 7. The inbox entry

`frontend/src/pages/InboxMessages.vue` has `targetOf(entry)`, which builds the route of an entry. Add a second small link, "See what changed", shown only when `entry.data.canCompare` and `entry.data.versionId` are set. It points to `/i/<pageId>` with the `compare` query. The text uses `notifications.changes.compare`. The `signOffRequested` entry uses `notifications.changes.compareSinceSigned`. No stats line is drawn. The reason is that the inbox list is a request path and the stats cost a diff.

### 8. Mail rendering

`MailNotificationEntry` gets `changes?: { stats: ChangeStats | null, compareUrl: string, since: 'update' | 'signed' }`. `ChangeStats` is `{ added, removed, sections, approximate } | 'none' | 'tooLarge'`.

`renderNotification` in `models/mail.ts`:

- For one entry, a body paragraph holds the stats text. A second action `{ label, url }` for the compare link follows the main action. `MailContent` gets an optional `secondary` field of the same shape as `action`. The HTML and text bodies draw it under the main button. For a sign-off delta, one body paragraph `notifications.changes.sinceSigned` comes first.
- For a digest, an item gets the stats text in `detail` and an optional `compareUrl` with `compareLabel`. The HTML and text bodies draw it as a second link on the item.

The sentence of the entry stays `notifications.messages.<category>.<variant>`. It already names the actor, so the "who changed it" part exists today. The change adds the stats and the link only.

### 9. Files by workspace

Backend:

- `backend/models/pages.ts`: add `versionId` to the `page:edit` and `page:rename` emits.
- `backend/notifications/types.ts`: `versionId` on `NotificationEventData` already exists and its comment widens to the page events. Add `baseline`, `holds`, and `keepFirst` to `NotificationCategory`.
- `backend/notifications/snapshot.ts`: no change. The fan-out writes `versionId` per recipient with the other two keys. A copy in the shared snapshot reaches a recipient without `read:history`, and the spec says that entry reads as before.
- `backend/notifications/fanout.ts`: the `holds` check, the `baseline` call, per-recipient `data`, and the `keepFirst` merge in the upsert.
- `backend/notifications/categories/watchedPage.ts` and `signOffRequested.ts`: the new fields.
- `backend/notifications/changeStats.ts`: new, the bounded count.
- `backend/notifications/mailer.ts`: `DueRow` carries the three keys, `entryOf` builds `changes`, and the run holds the stats map.
- `backend/models/mail.ts`: the entry type, `secondary`, the two bodies.
- `backend/locales/en.json`: the keys below.
- `.claude/rules/notifications.md` and `.claude/rules/page-sign-off.md`: the durable facts. `dev/specs/notifications.md` section Email: one paragraph on the summary.

Frontend:

- `frontend/src/router/routes.js`, `frontend/src/helpers/compareUrl.js`, `frontend/src/components/MainOverlayDialog.vue`, `frontend/src/components/PageHistoryOverlay.vue`, `frontend/src/pages/InboxMessages.vue`.

Blocks: none.

### 10. Locale keys

The file is flat, so each key sits next to its neighbors.

| Key | English string |
| --- | --- |
| `notifications.changes.stats` | `+{added} / -{removed} lines (changed sections: {sections})` |
| `notifications.changes.statsApproximate` | `+{added} / -{removed} lines (large page, approximate)` |
| `notifications.changes.statsNone` | `The text of the page did not change.` |
| `notifications.changes.statsTooLarge` | `The page is too large to count the changes.` |
| `notifications.changes.sinceSigned` | `These are the changes since the version you signed.` |
| `notifications.changes.compare` | `See what changed` |
| `notifications.changes.compareSinceSigned` | `See what changed since you signed` |
| `mail.notification.compare` | `See what changed` |
| `mail.notification.compareSinceSigned` | `See what changed since you signed` |
| `history.compareNoAccess` | `You do not have permission to compare versions of this page.` |
| `history.compareNotFound` | `The versions in this link are not available. Showing the latest change instead.` |

The first four keys and the two `mail.notification.*` keys are used by the mail. The `notifications.changes.compare*` keys are used by the inbox. The mail keys stay separate, as `mail.notification.actions.*` is separate from `notifications.messages.*`.

### 11. Masking and secrets

No module prop is touched, so there is no `SENSITIVE_MASK` work. The entry `data` and the mail carry counts and uuids and no page text. The compare link carries no token. The unsubscribe token logic is not changed. No log line names a version id with page text. The drain logs at `debug` that stats were skipped, with the pair ids only.

### 12. Rollback

Revert the commit. Entries that already hold `canCompare`, `versionId`, and `fromVersionId` keep them as unread JSON that no code reads. They disappear with the retention purge. No schema step is needed in either direction.

## Risks / Trade-offs

- **A diff of a large page in the worker.** Mitigation: the limits in decision 3 and the memo per pair. The worst case blocks one mail run for under a second, not the HTTP server.
- **Stats counts are source lines, not rendered text.** A change to a table row or to front matter counts as lines. This is the same unit the old fork used.
- **A page with many versions between `from` and `to`.** The stats cover the net change between the two ends. They are not the sum of each save. A line added and removed again in between counts for nothing. This matches a side-by-side compare.
- **Merge with changes 08 and 09.** Change 08 adds recipients to `watchedPage`. They pass the same `holds` check. Change 09 changes `emailAfterFor`. Neither touches the keys here.
- **A coalesced entry that saw two different actors** names the last one. The window often spans authors. Listing them is a non-goal.

## Migration Plan

No migration. Deploy the backend and the frontend together. The frontend part that opens the overlay is harmless without the backend part. The mail part is harmless without the frontend part, except that the link then opens the plain page.

## Open Questions

- Window of the watcher summary. Default applied: the unread entry window, as decision 2 says. Impact: no stored shape change, one extra query per event in the fan-out. Alternative: the last mailed version, which needs a stored pointer and a migration.
- Gate of the summary. Default applied: `read:history` alone. Impact: the permission surface is unchanged, since the routes already gate the full source on it. Alternative: also `read:source`. That hides the summary from some people who still fetch the text. Answered on 2026-12-08: the user confirmed `read:history` alone, for the count and for the link.
- Baseline of an approver. Default applied: `signed` verdicts only. Alternative: any verdict.
- First-time approver. Default applied: the plain request. Alternative: a link to the whole history, as the old fork did. Answered on 2026-12-08: the plain request.
- Limits. Default applied: 1,500 lines, 1,000,000 characters, 10 entries per mail.
- Login redirect keeps the query. Default applied: yes, task 4.5 confirms by reading the code.
- Mail drain does not re-check `read:history`. Default applied: the check at fan-out is enough, because the window is minutes and the stats carry no text. Alternative: re-check at send time, which needs the group rules in the worker run.
