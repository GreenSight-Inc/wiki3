---
paths:
  - "backend/notifications/**"
  - "backend/models/notifications.ts"
  - "backend/models/mailFailures.ts"
  - "backend/models/mail.ts"
  - "backend/api/notifications.ts"
  - "backend/api/watching.ts"
  - "backend/models/pageWatching.ts"
  - "backend/tasks/workers/dispatch-notifications.ts"
  - "backend/tasks/workers/send-notification-mail.ts"
  - "backend/tasks/simple/purge-notifications.ts"
  - "dev/specs/notifications.md"
  - "frontend/src/pages/AdminNotifications.vue"
  - "frontend/src/pages/ProfileNotifications.vue"
  - "frontend/src/pages/Unsubscribe.vue"
  - "frontend/src/stores/notifications.js"
  - "frontend/src/components/MailAlertBanner.vue"
  - "frontend/src/pages/InboxMessages.vue"
  - "frontend/src/helpers/compareUrl.js"
---

# Notifications

Telling a person about something that happened: a change to a page they watch, a comment or a reply,
a mention, a suggestion to review, and — opt-in — every page created or deleted. In-app (the inbox
and the header badge) and by email, chosen per person and per category under **Profile →
Notifications**. **`dev/specs/notifications.md` is the design**, and says why each part is the shape
it is; what follows is what is easy to get wrong.

- **`notifications.emit()` is one INSERT and never throws**, called from the models (so imports and
  git pulls emit too) after the action succeeded, like `hooks.emit`. Nothing is resolved on the request
  path. Events go into an outbox (`notificationEvents`) that a worker fans out in batches — not one
  scheduler job per event, nor per recipient.
- **A category is a file** under `notifications/categories/` plus a key in `NOTIFICATION_CATEGORIES`
  and its strings (`notifications.categories.<key>.*`, `notifications.messages.<key>.<variant>`,
  `mail.notification.actions.<key>`). Leaving the actor out, the access check, preferences,
  deduplication and coalescing are the fan-out's, done once for every category.
- **Access is checked per group set**, against the rows the worker reads — `rulesAllow` on the pooled
  rules of a set of groups, memoized — which is what makes an audience of every account affordable.
- **A page that is not live is told only to its editors**, like everywhere else a reader is shown a
  page: on top of the category's `access`, `write:pages` or `manage:pages` on it. Whether it was live
  is `page.isLive` on the event, which `emit` reads from the page row in its INSERT with
  `liveCondition` — not from what the caller hands in, and not by the worker later, since a deletion's
  row is gone by then.
- **Origins.** `notifications.withOrigin('bulk' | 'import', work)` marks the events emitted inside it,
  and `storage.importingFrom` counts as `import` on its own. A category's `origins` decides whether it
  fires: `watchedPage` fires for all of them, `pageCreated` / `pageDeleted` only for `user`.
- **A deletion captures its watchers in the event**, before the page row goes and the watch rows with
  it (`watchersOf` on `emit`). Any new path that deletes page rows has to emit the same way first.
- **A page's watchers are three sources, not one.** `watchersOf` reads each person's own watch
  (`pageWatching`), the users a page manager assigned, and every current member of an assigned group
  (`pageAssignedWatchers`), in one `UNION` that yields each id once. Membership is read when the
  notification goes out. The deletion capture in `emit` uses the same union. Replacing the assigned
  list (`PUT …/watchers`, `manage:pages`) never touches `pageWatching`, and the bell shows only the
  personal watch.
- **The Watchers section of the properties panel stages its edit** through `StagedPeopleList.vue`,
  as the sign-off approvers do (see [Page sign-off](page-sign-off.md)). Apply calls
  `pageApplyStaged('watchers')`, which sends `PUT …/watchers` alone and records no version.
  `pageSaveWatchers` clears its own pending field and never calls `settleChanges`.
- **One unread entry per person per `groupKey`** (a partial unique index), so forty saves are one entry
  counting to forty, and a replayed event changes nothing (`lastEventId`).
- **Email is a window, then quiet until read.** `emailAfter` is the only thing the drain looks at, and
  `emailAfterFor` in the fan-out the only place it is set — the seam a digest schedule would use.
  Opening a page or its Talk tab marks its entries read (`viewer.unreadNotifications`, `markSeen`),
  which is what lets the next change email again.
- **A page can set its own email delay** (`pages.notifyDelay`, `manage:pages`, not part of a
  version). The fan-out reads it once per event, and only for a category with `usesPageEmailDelay`
  (today `watchedPage` alone), then hands it to `emailAfterFor`, which stays the only place a due time
  is made. A missing page row means the instance delay. The mail run is queued for the soonest
  `emailAfter` the run wrote (`RunContext.earliestEmailAfter`), not for the instance delay.
- **The drain claims rows with a lease** (`emailState = 'sending'`, `emailAfter` as the expiry) rather
  than a transaction held across the send — see the note on worker connections under `tasks/workers/`.
- **Every mail carries RFC 8058 one-click unsubscribe.** The token is an HMAC with
  `notifications.unsubscribeSecret`, generated by a startup check wherever it is missing, and
  deliberately not `auth.secret` (which rotating the sessions replaces). A GET of the link only redirects to `/_unsubscribe`, which asks.
- **The site switch is `features.notifications`**; the instance settings (retention, email delay, mail
  batch size) are **Admin → Notifications**, `GET`/`PUT /system/notifications`, behind `manage:system`.
- **The mail failure banner** (`MailAlertBanner.vue` in `MainLayout.vue`) shows a `manage:system`
  session three sources since `alertSince()`, from `GET /system/notifications/mail-alert`: the failed
  entries, the failed sends of other mail, and the mails wanted while mail is not configured.
  `alertSince()` is the one start of the window, the later of 24 hours ago and the last dismissal.
  `failedSinceCondition` is the one definition of a failed entry, shared with `emailsFailed24h`.
  Change it there, not in either caller. The other two are the settings row `mailFailure`, raised by
  one atomic upsert in `models/mailFailures.ts` and never read through `WIKI.config` or saved with
  `saveToDb`. The dismissal is instance-wide (`notifications.mailAlertDismissedAt`, default in
  `base.yml`), stays out of `NOTIFICATION_SETTINGS_FIELDS`, and deletes the `mailFailure` row. See
  [Emails](./emails.md) for what `send()` counts.
- **Sign-off** has two `reviews` categories: `signOffRequested` (`page:signOffRequest`, to the
  current approvers, emitted by `pageSignOff.versionRecorded` only for a live page) and
  `signOffChangesRequested` (`page:signOffChanges`, to the version's author and the page owners). See
  [Page sign-off](./page-sign-off.md).
- **`reviewRequested` reaches the managers of a managed page** as well as the reviewer groups of the
  covering rules: `reviewersOf` runs one keyset over a union, with no early return on an empty rule
  set. **`suggestionReviewed`** (`submission:approve` and `submission:reject`, origin `user`) tells
  the account that suggested an edit, carried as `data.submissionAuthorId`, that it was accepted or
  declined, with the decline comment as the excerpt. A guest suggestion tells nobody. Emitted by
  `approvals.approveSubmission` and `rejectSubmission`. See [Managed pages](./managed-pages.md).
- **A change summary rides on `data.versionId`, `data.fromVersionId` and `data.canCompare`**, in the
  mail (a stats line and a compare link) and the inbox (the link alone). The fan-out writes the three
  only for a recipient who holds every permission of the category's `holds` (`read:history` on
  `watchedPage` and `signOffRequested`), checked per group set like `access`, when the event carries
  a `versionId` and the category's `baseline` answers for that person. Everybody else gets the entry
  as it always was. `keepFirst` keeps a key from the first event an unread entry absorbed, which is
  how a watcher's `fromVersionId` stays the version before the first unread change. The mail drain
  counts the stats at send time with fixed limits (`notifications/changeStats.ts`), never the request
  path or the fan-out, and skips the summary for a page behind a password or a purged version. The
  link is `/i/<pageId>?compare=<from>,<to>`, an empty `from` being the empty page, which
  `MainOverlayDialog.vue` turns into the history overlay for a reader with `read:history` there.
- **A section can be narrowed instance-wide** — `notifications.sections`, each `off` / `inApp` /
  `email` — as a master switch that never touches `userNotificationPrefs`. Anything new that acts on a
  person's choice asks `deliveryFor(section)` as well, as the Profile screen, `emit()`, the fan-out and
  the mail drain do.
