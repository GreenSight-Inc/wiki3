import { sql, type SQL } from 'drizzle-orm'
import type { MailTemplate } from './mail.ts'

/**
 * The counter of mail that failed, or was wanted while mail is not configured, outside the
 * notification mails — what the mail failure banner adds to the failed notification entries.
 *
 * A plain module rather than a registered model: `models/mail.ts` imports it, and the mail model is
 * also loaded in a worker thread, which has `WIKI.db` and no `WIKI.models`.
 *
 * **One settings row of its own, `mailFailure`, raised by one statement.** The upsert computes the
 * new value from the stored row, so two processes failing at once both count, and no process reads
 * the count before it writes. The row is never read through `WIKI.config` and never saved with
 * `saveToDb`, which writes a whole key from a process's own copy and would overwrite the count.
 * `loadFromDb` still copies it into `WIKI.config.mailFailure`; nothing reads that copy.
 *
 * **No error text is stored or logged.** An SMTP error can name a recipient, a host or a tenant, so
 * the counter keeps a reason class (`reasonOf`) and the template name. The test mail on Admin → Mail
 * is where an administrator reads the full error.
 */

/** The key of the settings row. */
const MAIL_FAILURE_KEY = 'mailFailure'

/** The least time between two counts of the same template and kind in one process, in milliseconds. */
const COUNT_THROTTLE_MS = 1000

/** What a stored part of the counter is about. */
type MailFailureKind = 'failed' | 'notConfigured'

/** Why a send failed, as far as the counter keeps it. */
export type MailFailureReason = 'timeout' | 'connection' | 'auth' | 'rejected' | 'other'

/** The nodemailer error codes of each reason, as `nodemailer/dist/esm/errors.js` spells them. */
const REASON_CODES: Record<Exclude<MailFailureReason, 'other'>, string[]> = {
  timeout: ['ETIMEDOUT'],
  connection: ['ECONNECTION', 'ESOCKET', 'EDNS', 'ETLS', 'EREQUIRETLS', 'EPROXY'],
  auth: ['EAUTH', 'ENOAUTH', 'EOAUTH2'],
  rejected: ['EENVELOPE', 'EMESSAGE', 'EPROTOCOL', 'EMAXLIMIT', 'EMAXRECIPIENTS']
}

/** When this process last counted each `template:kind`, as `Date.now()`. */
const lastCountedAt = new Map<string, number>()

/**
 * The reason class of a failed send, from its nodemailer code. A token request that fails in the
 * `provisionCallback` reaches here as `EAUTH`, and one in nodemailer's own flow as `EOAUTH2`.
 */
export function reasonOf(err: any): MailFailureReason {
  const code = typeof err?.code === 'string' ? err.code : ''
  for (const [reason, codes] of Object.entries(REASON_CODES)) {
    if (codes.includes(code)) {
      return reason as MailFailureReason
    }
  }
  return 'other'
}

/**
 * Whether this process counted the same template and kind within the last second, and if not, mark
 * it as counted now. A password reset request is open to anybody, so this keeps a loop of refused
 * requests from becoming a loop of writes on one row.
 */
function isThrottled(template: MailTemplate, kind: MailFailureKind): boolean {
  const key = `${template}:${kind}`
  const now = Date.now()
  const last = lastCountedAt.get(key)
  if (last !== undefined && now - last < COUNT_THROTTLE_MS) {
    return true
  }
  lastCountedAt.set(key, now)
  return false
}

/**
 * Raise one part of the counter in one statement.
 *
 * The part starts again at 1 when it is missing or its last failure is over 24 hours old, and
 * otherwise counts on from its first failure. The other part is left as it is. The times are the
 * database's, so every process agrees on them.
 *
 * `"settings"` rather than `excluded` reads the row AS IT WAS, which is what the count is built on.
 */
async function raise(kind: MailFailureKind, fields: Record<string, string>): Promise<void> {
  const nowIso = sql`to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`
  const extra = sql`${JSON.stringify(fields)}::jsonb`
  const fresh = sql`jsonb_build_object('count', 1, 'firstAt', ${nowIso}, 'lastAt', ${nowIso}) || ${extra}`
  const stored = sql`("settings"."value" -> ${kind}::text)`
  await WIKI.db.execute(sql`
    insert into "settings" ("key", "value")
    values (${MAIL_FAILURE_KEY}, jsonb_build_object(${kind}::text, ${fresh}))
    on conflict ("key") do update set
      "value" = jsonb_set(
        "settings"."value",
        array[${kind}::text],
        case
          when ${stored} ->> 'lastAt' is null
            or (${stored} ->> 'lastAt')::timestamptz < now() - interval '24 hours'
          then ${fresh}
          else ${stored} || jsonb_build_object(
            'count', coalesce((${stored} ->> 'count')::int, 0) + 1,
            'lastAt', ${nowIso}
          ) || ${extra}
        end,
        true
      )
  `)
}

/**
 * Count a send that was attempted and failed. Never throws, so a database fault cannot change what
 * the caller of the send sees.
 */
export async function countMailFailure(template: MailTemplate, err: any): Promise<void> {
  if (isThrottled(template, 'failed')) {
    return
  }
  const reason = reasonOf(err)
  try {
    await raise('failed', { lastTemplate: template, lastReason: reason })
    WIKI.logger.info(`Counted a mail failure: template ${template}, reason ${reason}.`)
  } catch (countErr: any) {
    WIKI.logger.warn(`Could not count a mail failure of template ${template}: ${countErr.message}`)
  }
}

/**
 * Count a mail that was wanted while mail is not configured. Never throws, like `countMailFailure`.
 */
export async function countMailNotConfigured(template: MailTemplate): Promise<void> {
  if (isThrottled(template, 'notConfigured')) {
    return
  }
  try {
    await raise('notConfigured', { lastTemplate: template })
    WIKI.logger.info(`Counted a mail wanted while mail is not configured: template ${template}.`)
  } catch (countErr: any) {
    WIKI.logger.warn(
      `Could not count a mail wanted while mail is not configured, template ${template}: ${countErr.message}`
    )
  }
}

/**
 * Both counts as the banner shows them: a part's whole count while its last failure is at or after
 * `since`, and 0 otherwise. No row means no failures.
 *
 * @param since The start of the window, as `notifications.alertSince()` builds it
 */
export async function readMailFailureCounts(
  since: SQL
): Promise<{ otherMailCount: number; notConfiguredCount: number }> {
  const countOf = (kind: MailFailureKind) => sql`case
    when ("value" -> ${kind}::text ->> 'lastAt')::timestamptz >= ${since}
    then coalesce(("value" -> ${kind}::text ->> 'count')::int, 0)
    else 0
  end`
  const rows = await WIKI.db.execute(sql`
    select ${countOf('failed')} as "otherMailCount", ${countOf('notConfigured')} as "notConfiguredCount"
    from "settings"
    where "key" = ${MAIL_FAILURE_KEY}
  `)
  const row = (rows as any).rows?.[0] ?? (rows as any)[0]
  return {
    otherMailCount: Number(row?.otherMailCount ?? 0),
    notConfiguredCount: Number(row?.notConfiguredCount ?? 0)
  }
}

/**
 * Delete the counter, which is what a dismissal does to it. A later failure starts its part at 1.
 *
 * @throws When the database refuses the delete
 */
export async function clearMailFailures(): Promise<void> {
  await WIKI.db.execute(sql`delete from "settings" where "key" = ${MAIL_FAILURE_KEY}`)
}
