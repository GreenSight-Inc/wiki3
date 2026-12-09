import { submissionAuthorOf } from '../recipients.ts'
import { snapshotOf } from '../snapshot.ts'
import type { NotificationCategory } from '../types.ts'

/**
 * A reviewer accepted or declined an edit the recipient suggested. The variant says which, and a
 * decline carries the reviewer's comment as the excerpt.
 *
 * Told only to an account author: a guest suggestion names nobody to tell. The reviewer is the actor,
 * whom the fan-out leaves out. One entry per suggestion, since a suggestion is decided once.
 */
export const suggestionReviewed: NotificationCategory = {
  key: 'suggestionReviewed',
  section: 'reviews',
  events: ['submission:approve', 'submission:reject'],
  scope: 'site',
  origins: ['user'],
  defaults: { inApp: true, email: true },
  priority: 32,
  recipients: submissionAuthorOf,
  access: ['read:pages'],
  groupKey: (event) => `suggestionReviewed:${event.data.submissionId}`,
  entry: (event) => ({
    variant: event.data.variant,
    pageId: event.data.page?.id ?? null,
    data: snapshotOf(event)
  })
}
