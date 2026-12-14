# Design

## Context

See proposal.md, section Why, for the gaps. The code, as read on 2026-12-08 on the fork base of upstream 3.8.1:

- `backend/models/mail.ts` is the only place that uses nodemailer (version 10.4.0). `Mail.send()` throws `ERR_MAIL_NOT_CONFIGURED` when `isConfigured` is false. It awaits `sendMail` and records nothing on failure. `getTransporter()` calls `createTransport` with no timeout option.
- Nodemailer 10.4.0 defaults, read in `smtp-connection/index.js`: connection 2 minutes, greeting 30 seconds, socket silence 10 minutes, DNS 30 seconds. The DNS wait is capped by the connection wait.
- Upstream 3.8.1 added `authOptions()`. The Microsoft path fetches a token with `AbortSignal.timeout(30_000)`. The failure reaches nodemailer through `provisionCallback`. The Google path uses nodemailer's own `serviceClient` flow. Its `serviceRequestTimeout` option is the lifetime of the signed assertion, not a request limit. The token fetch of nodemailer uses a 60 second default. A token failure therefore ends a send with an error of code `EOAUTH2` or `EAUTH`.
- Callers of `mail.send`: `models/users.ts` (welcome, reset), `api/mail.ts` (test), `cli/commands/resetPassword.ts` (admin reset notice), and `notifications/mailer.ts` (the two notification templates, from a worker thread).
- Callers guard with `isConfigured` first. `users.ts` refuses a registration that must be confirmed and refuses a password reset request, each with `ERR_MAIL_NOT_CONFIGURED`. It skips the optional registration welcome mail. `api/users.ts` and the test route refuse with a message the administrator reads. `sendPendingMail` returns early and no notification mail is written while mail is off.
- Settings storage, read in `core/config.ts` and `models/settings.ts`. The table `settings` has `key` (primary key) and `value` (jsonb). `loadFromDb()` reads every row into `WIKI.config` at boot and again on each `reloadConfig` event. `saveToDb(keys)` writes only the named keys, each from the memory of the calling process, and then emits `reloadConfig` to the other instances. A worker thread reads the settings once and never hears the event.
- The banner count is `mailAlert()` in `models/notifications.ts`. It uses `failedSinceCondition(since)` and the window `greatest(now() - interval '24 hours', dismissedAt)`. The dismissal time is `notifications.mailAlertDismissedAt`, default null in `base.yml`, written by `dismissMailAlert()` with `saveToDb(['notifications'])`.
- `MailAlertBanner.vue` reads `failedCount` and shows `admin.notifications.mailAlert.message`.

Old fork, read only: `server/helpers/mailStatus.js` keeps count, first time, last time, last error, and last template in the settings row `mailFailure`. It reads the row, changes it, and writes it back. `server/core/mail.js` records on a send failure and on a not-configured send. A dismissal deletes the row. Its transport uses 15 seconds, 15 seconds, and 30 seconds.

## Goals / Non-Goals

**Goals:**

- One definition of a failure since the last dismissal, shared by the route and the banner.
- A counter that stays correct with several processes and several instances, as far as a counter can.
- No secret and no address in anything this change stores, returns, or logs.
- A bound on SMTP waiting.

**Non-Goals:**

- A screen that lists failures.
- The old fork's record of the last error text. See D3.

## Decisions

### D1. One settings row, raised by one atomic statement

The user chose one stored counter in the settings, as in the old fork (answered 2026-12-08). The change adds no table and no migration.

Two risks of a counter in the settings:

1. A read-modify-write loses counts. Two processes read 4, and both write 5.
2. `saveToDb` rewrites a whole key from process memory. A counter inside the `notifications` blob, or any key a process saves from a stale copy, is overwritten.

The design settles both:

- The counter has a settings row of its own, with the key `mailFailure`. It is outside `notifications` and outside `WIKI.config`. No code calls `saveToDb` for it. `saveToDb(['notifications'])` and every other save write other keys only.
- A failure runs one SQL statement, an upsert. `INSERT ... ON CONFLICT (key) DO UPDATE` computes the new value from the stored row in the database. Postgres locks the row and re-reads its latest version, so two concurrent upserts both count. No process reads the count before it writes.
- `loadFromDb()` also copies this row into `WIKI.config.mailFailure` at boot and on `reloadConfig`. That copy is stale and nothing reads it. Every read of the counter is a query on the table.

Stored value, one object with a part for each kind:

```
{ "failed":        { "count", "firstAt", "lastAt", "lastTemplate", "lastReason" },
  "notConfigured": { "count", "firstAt", "lastAt", "lastTemplate" } }
```

`count` is an integer. The times are ISO 8601 strings from the database clock (`now()`), so every process agrees on them. `lastTemplate` is a name from the closed template list. `lastReason` is one of the classes of D3.

The upsert for one kind, in words:

- The part restarts when the row or the kind part is missing. It also restarts when its `lastAt` is over 24 hours ago. A restart sets `count` 1, and `firstAt` and `lastAt` to now.
- Otherwise `count` rises by 1, `firstAt` stays, and `lastAt`, `lastTemplate`, and `lastReason` take the new values.

It uses `jsonb_set` on the one kind path of `settings.value`, so the other kind is untouched.

The code reads one shape. The row does not exist on any installation before this change. Nothing falls back on an older shape. The default is "no row", which means zero. CLAUDE.md first section puts a fixed default in `base.yml`, but the code never reads this row through `WIKI.config`, so nothing reads a `base.yml` key for it. No startup check is needed, because no value must exist before the first failure.

Rollback is `git revert` of the commit. The row stays in the `settings` table and nothing reads it. It has no effect and needs no reverse step.

### D2. What "a failure since the last dismissal" means

The existing definition for entries is: updated at or after `since`, where `since` is the later of 24 hours ago and the last dismissal. This change keeps that one definition and applies it to a counter part by its `lastAt`:

- A part counts when its `lastAt` is at or after `since`. Then its whole `count` shows. Otherwise it shows 0.
- The dismiss route deletes the row, so a later failure starts a part at 1. The old fork did the same.
- A part also restarts by itself after 24 hours with no failure of its kind (D1).

`alertSince()` in `models/notifications.ts` builds `since` once. Failed entries use `failedSinceCondition(since)` as today. The counter parts use `lastAt >= since`.

**The counter cannot follow the 24-hour window exactly.** A row has no per-failure times. A part is a run of failures where no two are more than 24 hours apart. The run can be longer than 24 hours. Take failures at hour 0, hour 20, and hour 40. They show as one part with count 3 at hour 40. The first is 40 hours old. The banner therefore says "recently" for other mail, and says "in the last 24 hours" only for notifications. The run ends when 24 hours pass with no failure, or when an administrator dismisses.

### D3. What is stored and what is shown

An SMTP error text can carry a host name, an address, a tenant, or a client id. Microsoft's `error_description` names the tenant. A rejected recipient names the address. So the counter stores no error text.

`reasonOf(err)` in `models/mailFailures.ts` maps the nodemailer `code` to a class. It is stored as `lastReason` of the `failed` part only:

| Reason | Nodemailer codes |
| ------ | ---------------- |
| `timeout` | `ETIMEDOUT` |
| `connection` | `ECONNECTION`, `ESOCKET`, `EDNS`, `ETLS`, `EREQUIRETLS`, `EPROXY` |
| `auth` | `EAUTH`, `ENOAUTH`, `EOAUTH2` |
| `rejected` | `EENVELOPE`, `EMESSAGE`, `EPROTOCOL`, `EMAXLIMIT`, `EMAXRECIPIENTS` |
| `other` | any other code, or none |

The codes come from `nodemailer/dist/esm/errors.js` in 10.4.0. Task 2.1 checks the spelling of each. The recorder writes one log line: `Counted a mail failure: template welcome, reason timeout.` It carries no address and no error text. The existing log lines of the callers keep their addresses. This change does not touch them.

The status route returns counts and the dismissal time only. The banner tells the administrator to send a test mail on Admin, Mail, which shows the full error to a `manage:system` reader. The old fork stored `lastError` for the same purpose. That text is the part that holds addresses, so this design drops it. The stored `lastReason` and `lastTemplate` are not returned today. A later screen can use them.

### D4. Where the counter is raised

`backend/models/mailFailures.ts` is a plain module and not a registered model. It exports `countMailFailure(template, err)`, `countMailNotConfigured(template)`, `readMailFailureCounts(since)`, `clearMailFailures()`, and `reasonOf`. `models/mail.ts` imports it directly, the way it imports `locales.ts`. The module reads `WIKI.db` and never `WIKI.models`, so it loads in a worker thread.

`Mail.send()` changes in three places:

- The not-configured guard calls `countMailNotConfigured(template)` before it throws.
- The `sendMail` call sits in a try block. The catch calls `countMailFailure(template, err)` and rethrows the same error.
- Both calls skip `test`, `notification`, and `notificationDigest`. The constant `UNCOUNTED_TEMPLATES` holds the three names in `models/mail.ts`.

Both count functions catch their own errors and log one warning line. They never throw, so a database fault cannot change what the caller sees. Each does one statement and nothing else.

`models/users.ts` calls `countMailNotConfigured('welcome')` where registration is refused for lack of mail, and `countMailNotConfigured('resetPwd')` where the password reset request is refused. Both sites already log a warning and throw `ERR_MAIL_NOT_CONFIGURED`. These are the two flows where a person waits on a mail that cannot come. The optional welcome mail, the `api/users.ts` refusals, the test route, and the command line stay uncounted.

**Is a bound still needed?** Storage cannot grow: the row has a fixed size. The cost per failure is one small upsert on one row. A password reset request is open to anonymous visitors. The refused case does no other write. A loop of requests then becomes a loop of upserts on one hot row. Each process therefore keeps a small map from `template:kind` to the last time it wrote. It skips a count within one second of the last. The map needs no database read. The count then reads as recorded failures, at most one a second for each template and kind in each process. The spec says so.

### D5. Dismissal clears the counter

`dismissMailAlert()` keeps its steps. It sets `mailAlertDismissedAt` and saves the `notifications` key. It then calls `clearMailFailures()`, which deletes the `mailFailure` row. When the delete fails, it restores the earlier dismissal time as the code does today for a failed save, and returns false. The route then answers 500 as today.

A failure that lands between the time stamp and the delete is cleared with the rest. It is at most a few milliseconds old, so it counts as dismissed.

### D6. Test mail does not raise the banner

Answered on 2026-12-08: no. A failed test mail returns its error to the administrator on the screen. The test is how an administrator sets mail up. A banner during setup is noise. `api/mail.ts` is unchanged, because `send()` skips the `test` template itself.

### D7. What counts as "mail is not configured"

Answered on 2026-12-08: only steps that cannot work without mail. An attempt is a moment when the wiki needed to send a mail and had no way to. D4 lists the three sites: the `send()` guard, a registration refused for lack of mail, and a refused password reset request. The `send()` guard is a safety net. Every caller checks `isConfigured` first today. The optional welcome mail raises nothing.

The banner words the count as an email that was wanted while mail is not configured. It does not say who asked. A wiki that runs without mail on purpose, with no address checks and no password reset, sees no banner.

### D8. SMTP time limits are fixed constants

Answered on 2026-12-08: fixed, with no admin setting. `getTransporter()` passes `connectionTimeout: 15_000`, `greetingTimeout: 15_000`, and `socketTimeout: 30_000` to `createTransport`. They are constants named `SMTP_CONNECTION_TIMEOUT_MS`, `SMTP_GREETING_TIMEOUT_MS`, and `SMTP_SOCKET_TIMEOUT_MS` at the top of `models/mail.ts`. They are the values of the old fork. The default DNS wait of 30 seconds is already capped by the connection wait, so `dnsTimeout` stays unset.

The limits are not part of `configFingerprint()`, because they never change at run time. The Microsoft token request keeps its own 30 second limit. The Google assertion flow keeps nodemailer's 60 second fetch limit. `serviceRequestTimeout` is not a request limit and the change leaves it alone. The limits apply in the worker thread too, so a stalled relay no longer holds a notification mail run for minutes.

### D9. Permissions

`manage:system`, a global permission, as before. Both routes keep `config.permissions: ['manage:system']` and declare no `config.scope`. The banner keeps `userStore.can('manage:system')`. The counter has no route of its own. No new permission is proposed.

### D10. Route response and frontend

The route answers `{ failedCount, dismissedAt, notificationCount, otherMailCount, notConfiguredCount }`. `otherMailCount` is the `failed` part, `notConfiguredCount` is the `notConfigured` part, and `failedCount` is the sum of the three. The schema `NotificationMailAlert` in `backend/api/schemas/notifications.ts` gains the three fields.

`MailAlertBanner.vue` keeps its store, its `API_CLIENT.get('system/notifications/mail-alert')` call, and `w-banner`. The state holds the three counts. A `computed` list holds one entry for each count above zero. The template shows the `title` string, then one line per entry, then the `hint` line when `otherMailCount` or `notConfiguredCount` is above zero. Buttons: `openMail` to `/_admin/mail` when either of those is above zero, `openSettings` to `/_admin/notifications` when `notificationCount` is above zero, and Dismiss. No new dark-mode rule is added, so no `.w-dark-surface` twin is needed. The banner keeps `bg-negative text-white`. It passes `stack-narrow`, a `WBanner` prop that puts the buttons on their own row below the `sm` breakpoint. The test at 390 pixels showed the need.

### D11. Locale keys

| Key | English string |
| --- | -------------- |
| `admin.notifications.mailAlert.title` | Email is failing. |
| `admin.notifications.mailAlert.notifications` | {count} notification was not emailed in the last 24 hours. \| {count} notifications were not emailed in the last 24 hours. |
| `admin.notifications.mailAlert.otherMail` | {count} other email failed to send recently. \| {count} other emails failed to send recently. |
| `admin.notifications.mailAlert.notConfigured` | An email was needed {count} time while mail is not configured. \| An email was needed {count} times while mail is not configured. |
| `admin.notifications.mailAlert.hint` | Send a test email to see the cause. |
| `admin.notifications.mailAlert.openMail` | Mail Settings |

The change removes `admin.notifications.mailAlert.message`. `openSettings`, `dismiss`, and `dismissFailed` stay. New keys sit next to their neighbors. `backend/locales/en.json` holds uncommitted keys of other changes, so the edit leaves those alone.

### D12. Files by workspace

Backend:

- `backend/models/mailFailures.ts`: new. The functions of D4.
- `backend/models/mail.ts`: the three timeout constants, the options in `createTransport`, the guard and catch in `send()`, `UNCOUNTED_TEMPLATES`.
- `backend/models/notifications.ts`: `alertSince()`, the three counts in `mailAlert()`, and the clear in `dismissMailAlert()`.
- `backend/models/users.ts`: two `countMailNotConfigured` calls.
- `backend/api/schemas/notifications.ts`: `NotificationMailAlert` gains three integer fields, reused by the existing route.
- `backend/api/notifications.ts`: the route summary and description text. No new route.
- `backend/locales/en.json`: D11.
- `.claude/rules/notifications.md`, `.claude/rules/emails.md`, `dev/specs/notifications.md`: durable facts, working rule D.

No file under `backend/db/` changes.

Frontend: `frontend/src/components/MailAlertBanner.vue`.

Blocks: none.

### D13. Secrets, masking, and tokens

No route returns module configuration, so no sensitive prop needs masking. The counter stores and logs no secret (D3). The routes have no token scope, so a personal access token is refused as before. The change adds no secret to a tracked file.

## Risks / Trade-offs

Precision limits of the counter, stated plainly:

- **The run can outlast 24 hours.** See D2. A steady trickle of failures shows as one growing count until a quiet day or a dismissal.
- **The count is not a mail count.** One failed digest mail covers up to 50 entries. The throttle drops failures of one kind within a second in one process. The banner says "notifications" for the first part and "emails" for the second.
- **Increments are exact across processes.** The database does the addition. Three kinds of failure go uncounted. One falls inside the one-second throttle. One has an upsert that fails. One lands in the milliseconds before a dismissal delete.
- **The throttle is per process.** Two instances can each count one failure in the same second.
- **The dismissal time is in process memory.** It reaches the other instances through the existing `reloadConfig` event, as in change 05. The counter clear is a database delete and is seen at once.
- **A timeout cuts off a slow but healthy relay.** A relay that needs over 15 seconds to greet already hurts the people who wait. The test mail shows the timeout error to the administrator.
- **Token failure text is lost.** The administrator gets the reason class stored and the full text on the test button. This is on purpose.

## Migration Plan

None. The change adds no table, column, or migration. The first failure creates the `mailFailure` row. An installation on the earlier commit boots on this change and reads zero for both counts. Rollback is `git revert`. See D1.

## Open Questions

- Answered on 2026-12-08: one stored counter in the settings, no new table, no migration. See D1.
- Answered on 2026-12-08: a failed test mail does not raise the banner. See D6.
- Answered on 2026-12-08: only steps that cannot work without mail raise the not-configured count. The optional welcome mail raises nothing. See D7.
- Answered on 2026-12-08: the SMTP limits are fixed at 15, 15, and 30 seconds. See D8.
- Answered on 2026-12-09: a failed welcome mail that an administrator triggers. It raises the banner.
- Answered on 2026-12-09: the reset notice from the command line. A failed send counts toward the banner. The case with no mail setup is not counted, because the console already tells the operator.
