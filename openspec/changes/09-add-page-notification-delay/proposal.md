# Proposal

## Why

In the Wiki.js 2 fork, a page has its own waiting time before the change email goes to its watchers. The column is `pages.watchNotifyDelayMins`. A null value means the site default of 30 minutes. Page managers and administrators set it in Page Properties, under Workflow, as "Notification delay".

Wiki.js 3 has one delay for the whole instance: `notifications.emailDelay`, default `3m`, set under Admin → Notifications. A busy page and a quiet page wait the same time. Management decided on 2026-12-08 that the new wiki needs every feature of the old wiki. This change ports the per-page delay.

The legacy value is minutes and the wiki3 instance value is a duration such as `3m`. The two defaults differ, 30 minutes against 3 minutes. This change does not carry the old 30 minute default over. A page without a value uses the delay of the instance.

## What Changes

- A page gets an optional email delay. Empty means the delay of the instance. A value is a duration such as `30s`, `10m` or `1h`, with the same form and the same limit as the instance setting (1 second to 1 hour).
- The delay applies to the `watchedPage` notification category only. That category tells watchers that a page was edited, moved, published, unpublished or deleted. No other category reads the page delay.
- The delay sets when the email of a new unread `watchedPage` entry is due. The entry is the one unread entry per person per page. The existing cadence stays: one window, then quiet until the entry is read.
- Only a caller with `manage:pages` on the page changes the value. Any other save carries the value unchanged and the server ignores it, as it ignores `isTemplate`.
- A new "Change email delay" field in the page properties panel sets the value. It shows the instance delay as the placeholder and the fallback. Only `manage:pages` holders see it.
- The page answer carries the value and the instance delay for `manage:pages` holders only. The panel needs both. Other readers get neither.
- The fan-out reads the page value once per event. The mail task is queued for the earliest due time the run wrote, so a delay shorter than the instance delay is not sent late.
- The value is not part of a page version. A restore of an old version leaves it as it is.
- A new nullable column on `pages` holds the value. One Drizzle migration adds it.

## Capabilities

### New Capabilities

- `page-notification-delay`: the per-page email delay for watcher notifications, who sets it, how it falls back to the instance delay, and which categories it covers.

### Modified Capabilities

None. `openspec/specs/` holds no notification capability.

## Non-goals

- No assigned watchers and no group watchers. Change 08 owns them.
- No change summary and no compare link in the email. Change 10 owns them.
- No managed pages. Change 11 owns them. This change does not depend on change 11.
- No debounce. The old fork pushed the send time forward on every edit, so a quiet period had to pass. Wiki.js 3 keeps one window from the first unread change, then quiet until read (`dev/specs/notifications.md` section 10.2). This change does not alter that cadence.
- No per-page delay for comments, replies, mentions, sign-off, lifecycle, feedback or page creation alerts. See design.md decision D1.
- No change to the instance setting, its range, or its screen, except one hint sentence.
- No new global permission and no new page permission.
- No change to entries that are already pending when the value changes. Their due time stays.
- No copy of the value into a duplicated page and no carry into a page started from a template.
- No import of the legacy `watchNotifyDelayMins` values. The cutover in the sibling repository greensight-wiki owns that step. This change only defines the shape it fills.
- No audit-log action for the value. The page save is the record, as for `isTemplate`.

## Impact

- Workspaces: backend and frontend. Not blocks.
- Rule file: `.claude/rules/notifications.md` covers the fan-out and the cadence and gets one bullet. `.claude/rules/page-lifecycle.md` names `EXCLUDED_FROM_META` and is not edited. Design: `dev/specs/notifications.md` section 10.2 and the settings table get one paragraph (working rule D). No other rule file or design covers the area.
- Stored shape: the change adds the nullable column `pages.notifyDelay`. The `pages` table is committed, so the change adds the migration `page-notify-delay`. It converts no rows. Every existing page reads as null, which means the instance delay, so behavior after the upgrade is unchanged.
- Permissions, from CLAUDE.md section Permissions:
  - `manage:pages`, a page rule permission, to set the value. It is checked in the page save handler path (`models/pages.ts`) against the page, as `isTemplate` is. `manage:system` passes every check.
  - No route-level permission. The fan-out adds no check.
- API: no new route. `PUT /sites/:siteId/pages/:pageId` and the page create route accept `notifyDelay`. The single-page answer returns `notifyDelay` and `notifyDelayDefault` for `manage:pages` holders only. A page locked against edits refuses the save with 423, as today.
- Locale keys added to `backend/locales/en.json`, with strings in design.md section Locale keys: `editor.props.notifyDelay`, `editor.props.notifyDelayHint`, `editor.props.notifyDelayPlaceholder`, `editor.props.notifyDelayInvalid`. One existing key changes: `admin.notifications.emailDelayHint`.
- New dependencies: none.
- Verification tier: the check set alone (working rule C). The panel field reuses an existing text input in an existing card, and no stylesheet written elsewhere is met. The fan-out change is one function and one query. Design.md decision D9 gives the reason and the cost of a throwaway instance if the user wants one.
- The working tree was clean on 2026-12-08, so no uncommitted work implements part of this change. Changes 08 and 10 are written at the same time. Change 08 changes the watcher query and change 10 changes the mail. Whichever lands second regenerates its migration on top of the first and re-reads `backend/notifications/fanout.ts`.

## Open Questions

- Does the legacy wiki use the per-page delay today? Default applied: task 1.1 is a read-only user-run query that counts pages with a value and lists the distinct values. The change goes ahead regardless, because management asked for every feature. A count of 0 lets the user drop it.
- Which categories does the delay cover? Default applied: `watchedPage` only, as in the old fork. A comment category on the same page keeps the instance delay. The alternative adds `watchedPageComment`, one more flag and one more spec scenario.
- Do legacy values above one hour exist? Default applied: the page value has the instance limit of one hour. The gate query in task 1.1 shows the largest legacy value. A larger cap changes `validate()` and the page check together, and the instance cap too if the user wants one rule. Answered on 2026-12-08: the user confirmed the limit of one hour. Task 1.1 still reports the largest legacy value.
- Does a page delay longer than the instance delay lengthen the wait of a watcher who already has a pending entry? Default applied: no. A pending entry keeps its due time. Only a new or revived entry takes the current page value.
- Is `manage:pages` the right permission? Default applied: yes, it matches the old managers and administrators. `write:pages` would let any author of a page lengthen the wait of its watchers. Answered on 2026-12-08: yes, by the same decision as change 08.
- Is the field in the Visibility card acceptable? Default applied: yes, under the "Use as Template" toggle, which has the same permission and the same save path. A new card is more discoverable but is more markup.
- How does the cutover convert the legacy minutes? Not settled here. This is a question for the sibling repository greensight-wiki. The shape is a duration string, so 45 legacy minutes become `45m`.
- Does the page delay use the fixed window of wiki3 or the quiet period of the old fork? Answered on 2026-12-08: the fixed window after the first change. The page value sets only its length.
- Answered on 2026-12-09: the decision gate of task 1.1. Go. Management decided that the new wiki needs every feature of the old wiki. The user did not run the count on the legacy wiki, and the cap stays at 1 hour.
