import type { FastifyInstance } from 'fastify'

export async function registerSchemas(app: FastifyInstance): Promise<void> {
  /**
   * NOTIFICATION - One entry in somebody's inbox
   */
  app.addSchema({
    $id: 'Notification',
    type: 'object',
    properties: {
      id: { type: 'string', format: 'uuid' },
      category: {
        type: 'string',
        description:
          'What kind of notification this is: `watchedPage`, `watchedPageComment`, `commentReply`, `mention`, `reviewRequested`, `pageCreated` or `pageDeleted`.'
      },
      variant: {
        type: 'string',
        description:
          'What happened, within the category — `edited`, `moved`, `published`, `unpublished`, `scheduled`, `deleted`, `new`, `updated`, `created`, `restored`. The latest one, for an entry that absorbed several events.'
      },
      count: {
        type: 'integer',
        description:
          'How many events this entry stands for. A page saved ten times while nobody looked is one entry with a count of ten.'
      },
      pageId: {
        type: 'string',
        format: 'uuid',
        nullable: true,
        description: 'The page it is about, while that page exists.'
      },
      commentId: {
        type: 'string',
        format: 'uuid',
        nullable: true,
        description: 'The comment it is about, while that comment exists.'
      },
      actorId: {
        type: 'string',
        format: 'uuid',
        nullable: true,
        description:
          'Who did it, while their account exists. Null for a guest, whose name is in `data.actorName`.'
      },
      data: {
        type: 'object',
        additionalProperties: true,
        description:
          'A snapshot of what the entry is about, taken when it happened, so that it can still be drawn after the page has moved or gone: `page` (`id`, `title`, `path`, `locale`), `actorName`, `variants` (every variant absorbed), `previousPath`, `submissionId`, `origin` (`import` or `bulk` when nobody did it by hand), and `excerpt` — a comment’s first lines, present only while the comment exists. A comment on a password-protected page this session has not unlocked carries `excerptWithheld: true` instead of `excerpt`. An entry about a page change whose recipient held `read:history` on the page when it was written carries a change summary: `canCompare: true`, `versionId` (the latest version the entry absorbed) and `fromVersionId` (the version to compare it with, null for the empty page).'
      },
      isRead: { type: 'boolean' },
      createdAt: { type: 'string', format: 'date-time' },
      updatedAt: {
        type: 'string',
        format: 'date-time',
        description: 'When the entry last absorbed an event, which is what the inbox sorts by.'
      }
    }
  })

  /**
   * NOTIFICATION PREFERENCE - One category, as Profile → Notifications offers it
   */
  app.addSchema({
    $id: 'NotificationPreference',
    type: 'object',
    properties: {
      key: { type: 'string' },
      section: {
        type: 'string',
        enum: ['watching', 'discussions', 'reviews', 'everything'],
        description: 'The heading the Profile screen lists it under.'
      },
      inApp: { type: 'boolean' },
      email: {
        type: 'boolean',
        description: 'The choice as stored, which has no effect while `emailAllowed` is false.'
      },
      emailAllowed: {
        type: 'boolean',
        description:
          'Whether the administrator lets this category be emailed. False while its section is in-app only; the screen hides the email choice then, and a change to it is ignored.'
      },
      defaults: {
        type: 'object',
        properties: {
          inApp: { type: 'boolean' },
          email: { type: 'boolean' }
        }
      }
    }
  })

  /**
   * NOTIFICATION SETTINGS - The instance-wide settings, used both ways
   */
  app.addSchema({
    $id: 'NotificationSettings',
    type: 'object',
    properties: {
      retentionDays: {
        type: 'integer',
        minimum: 1,
        maximum: 3650,
        description: 'How many days a notification is kept, read or not.'
      },
      emailDelay: {
        type: 'string',
        maxLength: 16,
        description:
          'How long a notification waits before it is emailed, e.g. `3m`. Whatever else happens to the same thing in the meantime goes into the same email; once emailed, an entry is not emailed about again until it has been read. At most an hour.'
      },
      mailBatchSize: {
        type: 'integer',
        minimum: 1,
        maximum: 1000,
        description: 'How many people one run of the mail task sends to.'
      },
      sections: {
        type: 'object',
        additionalProperties: false,
        description:
          "What each section of Profile → Notifications may deliver: `off` (not offered, nothing sent), `inApp` (no email regardless of what anybody chose) or `email` (both). A master switch over the users' own choices, which it never changes.",
        properties: Object.fromEntries(
          ['watching', 'discussions', 'reviews', 'everything'].map((section) => [
            section,
            { type: 'string', enum: ['off', 'inApp', 'email'] }
          ])
        )
      }
    }
  })

  /**
   * NOTIFICATION STATUS - How delivery is doing, for the admin screen
   */
  app.addSchema({
    $id: 'NotificationStatus',
    type: 'object',
    properties: {
      pendingEvents: {
        type: 'integer',
        description:
          'Events not yet turned into notifications. Anything beyond a handful for long means the fan-out is falling behind.'
      },
      oldestPendingEventAt: { type: 'string', format: 'date-time', nullable: true },
      emailsPending: { type: 'integer', description: 'Emails waiting to be sent.' },
      emailsSent24h: { type: 'integer' },
      emailsFailed24h: {
        type: 'integer',
        description: 'Emails given up on after repeated failures to hand them to the relay.'
      },
      isMailConfigured: { type: 'boolean' },
      warnings: {
        type: 'array',
        items: { type: 'string', enum: ['plainHttp', 'wildcardHostname'] },
        description:
          '`plainHttp`: the base URL links are built with is not HTTPS, which one-click unsubscribe needs to be honoured by Gmail. `wildcardHostname`: a site answers to any hostname and no base URL is set, so its emails have no address to link to and are not sent.'
      }
    }
  })

  /**
   * NOTIFICATION MAIL ALERT - What the mail failure banner shows administrators
   */
  app.addSchema({
    $id: 'NotificationMailAlert',
    type: 'object',
    properties: {
      failedCount: {
        type: 'integer',
        description:
          'The sum of `notificationCount`, `otherMailCount` and `notConfiguredCount`. The banner shows when it is above zero.'
      },
      notificationCount: {
        type: 'integer',
        description:
          'Notifications given up on after repeated failures to email them, in the last 24 hours and since the last dismissal. Counted as `emailsFailed24h` is, per notification rather than per email.'
      },
      otherMailCount: {
        type: 'integer',
        description:
          'Failed sends of mail other than the notification mails and the test mail, counted at most once a second per template in each process. Shown while the last failure is in the last 24 hours and since the last dismissal, and 0 otherwise.'
      },
      notConfiguredCount: {
        type: 'integer',
        description:
          'Mails wanted while mail is not configured, from a refused registration that needs a confirmation, a refused password reset request, or a send with no SMTP server. Shown by the same rule as `otherMailCount`.'
      },
      dismissedAt: {
        type: 'string',
        format: 'date-time',
        nullable: true,
        description: 'When an administrator last dismissed the alert, for every administrator.'
      }
    }
  })
}
