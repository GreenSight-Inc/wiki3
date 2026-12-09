# Proposal

## Why

The mail failure banner of the Wiki.js 2 fork covers every mail the wiki sends. It also shows when something tried to send a mail and mail was not configured. The old fork also limits its SMTP timeouts, after a publish stalled on an unreachable mail host.

The banner of this wiki is narrower. Archived change 05 left two gaps out on purpose (its Non-goals): mail that is not a notification email, and mail that is not configured. A third gap is new. The mailer sets no SMTP time limit. Nodemailer 10.4.0 then waits 2 minutes to connect, 30 seconds for the greeting, and 10 minutes of socket silence.

Management decided on 2026-12-08 that the new wiki needs every feature of the old wiki. This change closes the three gaps.

## What Changes

- The mailer counts a failure of every mail except the notification mails and the admin test mail. It counts the welcome mail, the password reset, the admin password reset notice, and any later template.
- The mailer also counts a send that was wanted while mail is not configured. That is a registration that needs a confirmation mail, a password reset request, and any call of the send function with no SMTP host.
- Both counts live in one settings row of their own, as in the old fork. One atomic SQL statement raises a count in the database. The row holds counts, times, the last template, and the last reason class. It holds no message text and no address.
- The status route `GET /_api/system/notifications/mail-alert` adds the two counts to the total. It answers the three parts next to the total. One dismissal covers all of them.
- The dismiss route also deletes the counter row.
- The banner words each part that is above zero. It links to Admin, Mail for the new parts and to Admin, Notifications for the failed notifications.
- The mailer sets fixed SMTP time limits: 15 seconds to connect, 15 seconds for the greeting, and 30 seconds of socket silence. These are the values of the old fork.

## Non-goals

- A failed test mail from Admin, Mail. The administrator reads that error on the screen. The test mail never raises the banner.
- A failed notification mail is not counted a second time. Its entries already raise the banner.
- A new table, a new column, or a migration.
- A new key inside the `notifications` settings blob.
- An exact 24-hour window for the other-mail counts. See design.md, D2.
- A time limit setting in Admin, Mail or `base.yml`. The limits are fixed constants.
- A limit on the total time of one send. Only the three nodemailer limits are set.
- A change to the Google service account token request. Nodemailer bounds it at 60 seconds already.
- Bounces after the relay accepted a mail. That needs provider webhooks.
- Per-administrator dismissal. The dismissal stays instance-wide.
- A new global permission.
- Removing the address from the log lines that callers already write. Those lines predate this change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mail-failure-alert`: The count and the banner also cover other mail and the not-configured case. A new requirement bounds SMTP time. Four existing requirements change and five requirements are added.

## Impact

- Workspaces: backend and frontend. The change does not touch blocks.
- Rule files: `.claude/rules/notifications.md` (the banner bullet) and `.claude/rules/emails.md` (counting and time limits). Design: `dev/specs/notifications.md`, section 12.2. The change updates each, as working rule D asks.
- Backend files: a new `backend/models/mailFailures.ts`, `backend/models/mail.ts`, `backend/models/notifications.ts`, `backend/models/users.ts`, `backend/api/notifications.ts`, `backend/api/schemas/notifications.ts`, `backend/locales/en.json`.
- Frontend files: `frontend/src/components/MailAlertBanner.vue`.
- Stored shape: the change alters a stored setting only. It adds one row to the `settings` table, with the key `mailFailure`. The first failure creates it. No committed version holds it, so no installation holds old data. The change adds no migration, no table, no column, and no startup check. The change adds no `base.yml` key. Absence of the row means no failures. The code reads the row straight from the database and never through `WIKI.config`, so nothing reads a `base.yml` default for it. The setting `notifications.mailAlertDismissedAt` keeps its shape.
- Permissions: `manage:system`, a global permission, on both routes, as today. The banner keeps `userStore.can('manage:system')`. No new permission.
- Locale keys added to `backend/locales/en.json`: `admin.notifications.mailAlert.title`, `admin.notifications.mailAlert.notifications`, `admin.notifications.mailAlert.otherMail`, `admin.notifications.mailAlert.notConfigured`, `admin.notifications.mailAlert.hint`, and `admin.notifications.mailAlert.openMail`. The change removes `admin.notifications.mailAlert.message`, which the new keys replace. The keys `openSettings`, `dismiss`, and `dismissFailed` stay.
- New dependencies: none. Nodemailer 10.4.0 already takes the three time options.
- Verification tier: the check set plus a throwaway instance (working rule C). A real send against a dead host and a silent host is a flow with real state. The banner text is longer and sits in the shared layout shell. The throwaway instance needs Node.js 26 and runs in the dev container.
- Upstream: the fork base is upstream 3.8.1 since 2026-12-08. That release added OAuth2 mail sign-in. A token failure now surfaces as a failed send with the nodemailer code `EOAUTH2`. The change counts it with the reason `auth`.

## Assumptions

- Mail that the wiki sends from a worker thread is only the two notification templates. The recorder reads `WIKI.db` and not `WIKI.models`. It is safe in a worker anyway.
- A not-configured attempt is a flow that cannot go on without mail. The optional welcome mail on registration is not an attempt.
- A refusal that the administrator already reads in the admin area is not an attempt. That covers the test button, the admin welcome mail routes, and the command line.
- Each process counts at most one failure a second for the same template and kind. A password reset request is open to anonymous visitors, so the throttle keeps the write rate low.
- Token failures from OAuth2 carry the nodemailer code `EOAUTH2` or `EAUTH`. Task 2.1 checks this against nodemailer 10.4.0 before the reason mapping is final.
- The settings row is read from the database on each status request, so every process and instance agrees at once.

## Open Questions

- Answered on 2026-12-08: the failures of other mail are kept in one stored counter in the settings, as in the old fork. There is no new table and no migration.
- Answered on 2026-12-08: a failed test mail does not raise the banner.
- Answered on 2026-12-08: only steps that cannot work without mail raise the not-configured count. They are a password reset request and a sign-up that must be confirmed. The optional welcome mail raises nothing.
- Answered on 2026-12-08: the time limits are fixed at 15, 15, and 30 seconds, with no admin setting.
- Answered on 2026-12-09: a failed welcome mail that an administrator triggers. It raises the banner.
- Answered on 2026-12-09: the reset notice from the command line. A failed send counts toward the banner. The case with no mail setup is not counted, because the console already tells the operator.
