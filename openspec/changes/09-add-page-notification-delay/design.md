# Design

## Context

See proposal.md section Why for the motivation. This section names the code that shapes the approach. Every name below was checked against the working copy on 2026-12-08, on top of upstream 3.8.1 (the working tree was clean).

- **One delay today.** `notifications.emailDelay` has the default `3m` in `backend/base.yml` and in `backend/models/settings.ts`. `notificationsModel.validate()` in `backend/models/notifications.ts` accepts `^\d+[smh]$` from 1 second to 3600 seconds. The admin screen is `frontend/src/pages/AdminNotifications.vue`, behind `manage:system`.
- **Where the due time is set.** `emailAfterFor(ctx)` in `backend/notifications/fanout.ts` returns now plus `ctx.emailDelaySeconds`. `deliverBatch` calls it once per batch and writes the same `emailAfter` to every recipient of the batch. `dispatchPending` calls it again at the end, to queue `sendNotificationMail` with `enqueueOnce('sendNotificationMail', emailAfterFor(ctx))`. The comment on the function calls it the seam for a digest schedule.
- **How an entry coalesces.** The insert in `deliverBatch` has `onConflictDoUpdate` on the unique index `(userId, groupKey)` where `readAt IS NULL`. While an entry is `pending` or `sent`, a new event keeps its `emailState` and its `emailAfter`. Only an entry in `none`, `failed` or `skipped` takes the new `emailAfter`. So the delay counts once, from the first unread event.
- **The mail drain.** `backend/notifications/mailer.ts` sends rows whose `emailAfter` has passed. At its end it queues itself for the minimum `emailAfter` of the `pending` and `sending` rows. So a longer page delay is picked up without help.
- **The categories.** `watchedPage` (section `watching`, events `page:edit`, `page:rename`, `page:delete`, group key `watchedPage:<pageId>`) and `watchedPageComment` (section `discussions`, group key `watchedComment:<pageId>`) both read `watchersOf`. The category type is `NotificationCategory` in `backend/notifications/types.ts`.
- **A page setting outside versions.** `pages.isTemplate` is the precedent. It is a column on `pages`, saved with the page, set only by `manage:pages` through `templateFlagFor` in `backend/models/pages.ts`, ignored for anyone else, and listed in `EXCLUDED_FROM_META` in `backend/models/pageHistory.ts`. `createPage` and `updatePage` both call it. The page properties panel shows it with `:disable="!mayManagePage"` in the Visibility card.
- **The old fork.** `server/helpers/workflow.js` resolves `watchNotifyDelayMins` first and the site default `watchNotifyDelayDefault` (30 minutes) second. The job `dispatch-watch-notifications` sends a digest when `now - lastChangeAt >= delay`. Every edit moves `lastChangeAt`, so it is a debounce. The column was added by migration 2.5.129 together with the watcher tables.

## Goals / Non-Goals

**Goals:**

- One nullable value on the page, one fallback to the instance setting, one place in the fan-out that reads it.
- The same permission and the same save path as the closest existing page setting.

**Non-Goals:**

- No change to the cadence, the coalescing, or the unique index.
- No new route, no new permission, no new category, no new event kind.
- The scope list in proposal.md section Non-goals applies.

## Decisions

### D1. The delay applies to `watchedPage` only

Default applied: the category type gets an optional flag `usesPageEmailDelay`, set to true in `backend/notifications/categories/watchedPage.ts` and absent everywhere else. The fan-out reads the page value only for a category with the flag.

Reasons. The old fork applied the delay to the watch digest only, and the request is a port. The delay answers one problem: a page that is edited in bursts needs a longer window to merge them. A comment thread has its own group key, and a comment, a reply or a mention is a person talking to a person, so a longer wait helps no one. The flag keeps `fanout.ts` free of category names.

Cost of the alternative. Adding the flag to `watchedPageComment` is one line and one spec scenario. The user decides (see Open Questions).

### D2. How the delay meets one unread entry per person per group key

The window opens when a new entry is written and does not move. So the page delay is the length of that window, and it replaces the instance delay for entries of the flagged category on that page. Four consequences, each also in the spec:

- A burst inside the window is one entry and one email. This is the goal of the old debounce, reached by a fixed window and not a quiet period. A page edited every minute for an hour sends its email at the end of the first window, then nothing until read. The old fork waited for a quiet period instead. This is the one behavioral difference from the old fork. It is the wiki3 cadence, and this change keeps it.
- A change to the page delay does not move a pending entry. An entry that is `sent` stays `sent`. A revived entry (`none`, `failed`, `skipped`) takes the value now in force, because the insert already replaces `emailAfter` for it.
- A watcher who reads the page inside the window gives up the entry. The next change opens a new window with the value then in force.
- A delay longer than the instance delay needs no change to the drain. It reschedules itself for the minimum `emailAfter`.

### D3. Where the page value is read

In the worker, once per event, in `processEvent`, after `stillHappened` and before the category loop. The query is `SELECT notifyDelay FROM pages WHERE id = <event.data.page.id>`. The result goes into a field on the per-event run state, so every batch of every flagged category of that event uses it. No query runs when no flagged category applies to the event.

Why in the worker and not in the event: `emit()` stays one INSERT and the request path does no extra work. The cost is that a value changed between the save and the fan-out, a matter of seconds, uses the new value. This is accepted.

A deleted page: the row is gone when the worker runs, so the query finds nothing and the instance delay applies. The spec says so. Recording the value in the event for a deletion would add a field to every event for a small gain, and is left out.

A page value that does not parse falls back to the instance delay with `durationToSeconds(value, ctx.emailDelaySeconds)`. This is not a fallback for an old format. The save already refuses an invalid value, so the case cannot occur. The function is the one already used for the instance value.

### D4. Changes to `emailAfterFor` and the mail queueing

`emailAfterFor(ctx)` becomes `emailAfterFor(ctx, pageDelaySeconds?)`. With a number it returns now plus that number of seconds. Otherwise it returns now plus `ctx.emailDelaySeconds`, as today. `deliverBatch` passes the page delay only when `category.usesPageEmailDelay` is true. It remains the only place a due time is made.

`dispatchPending` currently queues the mail task at the instance delay. With a short page delay the mail run would be queued later than the entry is due, and a pending job that runs no later than the wanted time is enough for `enqueueOnce`. So `RunContext` gets `earliestEmailAfter`, and `deliverBatch` lowers it each time it writes an entry with email. At the end of the run, `enqueueOnce('sendNotificationMail', ctx.earliestEmailAfter)` replaces the call that uses the instance delay. A run that wrote no email still queues nothing, as today.

### D5. Who sets it

`manage:pages` on the page. It is a page rule permission, so no `config.permissions` hook can check it. The check lives in the model, as for `isTemplate`: a function `notifyDelayFor(actor, page, input)` beside `templateFlagFor` in `backend/models/pages.ts` returns the input value when `groups.checkAccess(actor, 'manage:pages', page)` is true, and `undefined` for anyone else. `undefined` leaves an existing page as it is and a new page null. A null value from a manager clears the field. The routes need no new check, and no route declares a permission for this field (the existing comment `No route-level permissions:` in `api/pages.ts` stays true).

Why `manage:pages` and not `write:pages`: the old fork let managers and administrators set it. `write:pages` would let any author lengthen the wait of every watcher. No new permission is proposed.

A page locked against edits answers 423 at `assertEditable` in `updatePage` before any field is read, so the value cannot change on a locked page.

### D6. Limits, unit, and the fallback in the panel

The value is a string in the form of the instance setting: whole digits and one of `s`, `m`, `h`. The limit is 1 second to 3600 seconds, the same as the instance value. One reason: one rule, and one helper that both checks use.

The validation of the instance setting moves into an exported function `isValidEmailDelay(value)` in `backend/models/notifications.ts`. It returns true for a string that matches `^\d+[smh]$` with a duration of 1 to 3600 seconds. `validate()` calls it, and so does `updatePage`. The error text of `validate()` does not change. The page route reports a bad value through the request schema where it can (type `string`, `maxLength: 8`, and `nullable`) and through a `400` from the model for a value of the right shape and the wrong size. The `400` text is the English string in D10.

The panel shows the instance delay as the placeholder of the field and in the hint, from `notifyDelayDefault` in the page answer. The answer carries that value for `manage:pages` holders only. For anyone else both values are null and the field is not shown. The instance delay is read from `WIKI.config.notifications.emailDelay` in the request process.

### D7. Stored shape and migration

`backend/db/schema.ts`, table `pages`, next to `isTemplate`:

```
notifyDelay: varchar({ length: 8 })
```

Nullable, no default. A doc comment says what null means, who sets it, and that it is not part of a version. `pages` is a committed table, so the change adds a migration. The command is `cd backend && npm run db-generate -- --name=page-notify-delay`. The SQL is one `ALTER TABLE "pages" ADD COLUMN "notifyDelay" varchar(8)`. It converts no rows. After the migration the code reads one shape, with no fallback: null means the instance delay.

`notifyDelay` goes into `EXCLUDED_FROM_META` in `backend/models/pageHistory.ts`, beside `isTemplate`, so a version does not record it and a restore does not change it. It does not go into `NOT_REPORTED_AS_CHANGED`, because an excluded key never reaches the changed-field comparison (`isTemplate` is not there either).

### D8. Page payload and save path

- `backend/models/pages.ts`: `notifyDelay: string | null` on the page type and the row mapper, and `notifyDelay?: string | null` on the create and patch inputs, with the doc comment `Ignored unless the author holds manage:pages on the page`. `createPage` and `updatePage` call `notifyDelayFor`, and `updatePage` writes the value only when it is defined.
- `backend/api/schemas/page.ts`: `notifyDelay` in the input schema beside `isTemplate`, `type: ['string', 'null']`, `maxLength: 8`, with a description that names `manage:pages`. In the answer schema, `notifyDelay` and `notifyDelayDefault` with descriptions that say they are null for a caller without `manage:pages`.
- `backend/api/pages.ts`: the single-page answer sets both from the viewer's `mayOnPage(req, 'manage:pages', page)`, as `ownership` is set from `mayWrite`. A page that is locked by a password and not unlocked still answers null for both, because the answer for a locked page withholds page fields.
- Duplicate and template: `notifyDelay` is not added to `DUPLICATED_PAGE_PROPS` or `TEMPLATE_PAGE_PROPS` in `frontend/src/stores/page.js`. A copy starts null.
- Storage export: the value is a page setting of the wiki and not page content. It is not written to a storage target. A search of `backend/` found no storage code that names `isBrowsable` or `isTemplate`, so the export carries page content fields only. Task 4.5 repeats the search for `notifyDelay` after the edit.

### D9. Frontend

- `frontend/src/stores/page.js`: add `notifyDelay` to `SAVED_PAGE_FIELDS`, with the default `null` in the state beside `isTemplate`, and the default in the new-page path (`isTemplate: props.isTemplate ?? false` is the neighbor). No new action. Saving goes through the existing `pageSave`, so no new API_CLIENT call.
- `frontend/src/components/PagePropertiesDialog.vue`: in the Visibility card, under the template toggle, a `v-if="mayManagePage"` block with one `w-input` bound to `pageStore.notifyDelay` through a handler that stores null for an empty string and trims. The placeholder is `editor.props.notifyDelayPlaceholder`. The hint is `editor.props.notifyDelayHint`. The field uses the `rules` prop of `w-input`, one function that returns true or the string of `editor.props.notifyDelayInvalid`. The check is a plain regex and a seconds bound in the dialog script, because the frontend cannot import a backend module. The `hint` prop shows `editor.props.notifyDelayHint`. While the text fails the rule, the value is not written to the store, so the save sends the last valid value.
- No new dark-mode rule, so no `.w-dark-surface` twin. The field is an existing shared control in an existing card.
- Frontend files use `API_CLIENT`, `EVENT_BUS` and Pinia only through the existing store.

### D10. Locale keys

New keys in `backend/locales/en.json`, next to `editor.props.isTemplate`:

| Key | English string |
| --- | --- |
| `editor.props.notifyDelay` | `Change Email Delay` |
| `editor.props.notifyDelayHint` | `How long watchers wait before the email about a change to this page is sent, for example 10m. Leave it empty to use the delay of the wiki, which is {delay}.` |
| `editor.props.notifyDelayPlaceholder` | `{delay} (wiki default)` |
| `editor.props.notifyDelayInvalid` | `Enter a duration such as 30s, 10m or 1h, of at most an hour.` |

The backend `400` uses the same English text as `notifyDelayInvalid`, as a plain string in the route error, like the validator text in `validate()`.

One existing key changes: `admin.notifications.emailDelayHint` gets one added sentence at the end: `A page can set its own delay under Page Properties.` The rest of the string stays as it is.

### D11. Permissions summary

| Permission | Kind | Where checked |
| --- | --- | --- |
| `manage:pages` | page rule | `notifyDelayFor` in `models/pages.ts`, asked of the page as it stands, through `groups.checkAccess` |
| `manage:system` | global | passes `checkAccess` as everywhere |

The fan-out adds no permission check. A watcher without `read:pages` is already dropped by the category access list.

### D12. Verification tier

The check set alone. The change is one column, one function in the fan-out, and one text field in an existing card, so working rule C does not earn a throwaway instance. The fan-out rule is the one with real state, a due time computed from two settings. Task 3.4 covers it by a read of the code path and a unit-sized review, since the backend has no test runner. If the user wants the proof, the throwaway-instance skill sets a page delay of `20s` and an instance delay of `5m`, saves the page as a second account, and reads `notifications.emailAfter` for the watcher. That needs Node.js 26 and so the dev container.

### D13. Rollback

For the code, `git revert` of the commit. For the migration, a revert leaves the nullable column `pages.notifyDelay` in the database. Nothing reads it after the revert. No reverse migration is needed, and a later change can reuse the column. Values already set are lost to behavior (the instance delay applies again) and stay in the column.

### D14. Files by workspace

Backend:

- `backend/db/schema.ts`: the column.
- `backend/db/migrations/<timestamp>_page-notify-delay/`: generated, never hand-edited.
- `backend/models/pages.ts`: type, mapper, inputs, `notifyDelayFor`, the writes in `createPage` and `updatePage`.
- `backend/models/pageHistory.ts`: `EXCLUDED_FROM_META`.
- `backend/models/notifications.ts`: `isValidEmailDelay`, used by `validate()`.
- `backend/notifications/types.ts`: the `usesPageEmailDelay` flag on `NotificationCategory`.
- `backend/notifications/categories/watchedPage.ts`: the flag.
- `backend/notifications/fanout.ts`: the page value in `processEvent`, `emailAfterFor`, `deliverBatch`, `RunContext.earliestEmailAfter`, `dispatchPending`.
- `backend/api/schemas/page.ts`, `backend/api/pages.ts`: input and answer.
- `backend/locales/en.json`: four new keys and one changed string.

Frontend:

- `frontend/src/stores/page.js`: `notifyDelay` in the saved fields and the defaults.
- `frontend/src/components/PagePropertiesDialog.vue`: the field.

Documentation (working rule D):

- `.claude/rules/notifications.md`: one bullet. The page value is read once per event for categories with `usesPageEmailDelay`, and `emailAfterFor` is still the only place a due time is made.
- `dev/specs/notifications.md`: one paragraph in section 10.2, and the settings table row for `notifications.emailDelay` names the page override.

### D15. Claims checked against the code

- `emailAfterFor` is called in two places in `fanout.ts`, in `deliverBatch` and in `dispatchPending`.
- The insert keeps `emailAfter` of a `pending` or `sent` entry and replaces it only for `none`, `failed` and `skipped`.
- `isTemplate` is in `EXCLUDED_FROM_META` and not in `NOT_REPORTED_AS_CHANGED`. `signOffMode` is in both.
- `notifications.emailDelay` is validated to 1 to 3600 seconds with the form `^\d+[smh]$`.
- The Visibility card `refCardVisibility` holds the template toggle with `:disable="!mayManagePage"`.
- `watchedPageComment` has the group key `watchedComment:<pageId>`, so its entries never share a unique slot with `watchedPage`.

### Assumptions

- The value is not copied by a duplicate or a template (D8).
- A deleted page uses the instance delay (D3).
- The value is not exported to a storage target (D8).
- A page of any site and locale uses the same instance delay. The instance setting has no per-site form.

## Risks / Trade-offs

- A long page delay hides an edit from the inbox email for up to an hour. The in-app entry is written at once, so the cost is email latency only.
- The fixed window differs from the old debounce for a page that is edited without a pause. Mitigation: the spec and D2 say so, and the user confirms.
- Changes 08 and 10 edit `fanout.ts`, `recipients.ts`, `mailer.ts` and the page payload at the same time. Whichever lands second merges by hand, and the migration of the second is generated after the first.

## Migration Plan

1. Edit `backend/db/schema.ts`.
2. Run `cd backend && npm run db-generate -- --name=page-notify-delay`.
3. Read the generated SQL and check it holds only the one `ALTER TABLE`.
4. Roll back by `git revert`. See D13.

## Open Questions

- Which categories does the delay cover? Default applied: `watchedPage` only (D1). Impact: the alternative adds `watchedPageComment`, one line and one scenario. The stored shape and the permission surface do not change.
- Is one hour the right cap for a page? Default applied: yes, the instance cap (D6). Impact: a legacy value above one hour needs a higher cap, which changes `isValidEmailDelay` for both settings and the spec. Task 1.1 reads the largest legacy value. Answered on 2026-12-08: yes, one hour.
- Does a pending entry keep its due time when the page delay changes? Default applied: yes (D2). Impact: the alternative rewrites `emailAfter` of pending rows on save, one more query and one more rule in the mail window.
- Is `manage:pages` the right permission? Default applied: yes (D5). Impact: `write:pages` widens the surface to every author. No new permission either way. Answered on 2026-12-08: yes, by the same decision as change 08.
- Is the field in the Visibility card acceptable? Default applied: yes (D9). Impact: a new card costs more markup and one more quick-access entry.
- Does the fixed window satisfy the users of the old debounce? Default applied: yes, the wiki3 cadence stays (D2). Impact: a debounce needs a different mail model and is out of scope. Answered on 2026-12-08: yes. The user chose the fixed window after the first change, and the page value sets only its length.
- A page deletion uses the instance delay. Default applied: yes (D3). Impact: keeping the page value needs a field in the event.
- Does the storage export of a page carry the value? Default applied: no (D8). Impact: task 4.5 reads the export code. If it exports every column, the value moves into the export and the import, with one more task.
- How does the cutover convert legacy minutes into durations? Not settled here. It is a question for the sibling repository greensight-wiki. Default: `45` becomes `45m`, and a value above 60 needs the decision on the cap.
- Answered on 2026-12-09: the decision gate of task 1.1. Go. Management decided that the new wiki needs every feature of the old wiki. The user did not run the count on the legacy wiki, and the cap stays at 1 hour.
