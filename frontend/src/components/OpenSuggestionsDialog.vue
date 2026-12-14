<template>
  <w-dialog v-model="dialogVisible" @hide="onDialogHide">
    <w-card class="w-[550px] max-w-full">
      <w-card-section class="card-header">
        <w-icon name="img:/_assets/icons/fluent-inspection.svg" size="sm" class="mr-2" />
        <span>{{ t('editor.openSuggestions.title') }}</span>
      </w-card-section>
      <w-card-section>
        <div class="text-body2">
          {{
            mode === 'edit'
              ? t('editor.openSuggestions.bodyEdit')
              : t('editor.openSuggestions.bodySuggest')
          }}
        </div>
      </w-card-section>
      <w-card-section class="max-h-[50vh] overflow-y-auto py-0">
        <w-list>
          <w-item v-for="(entry, idx) of entries" :key="entry.id ?? `own-${idx}`">
            <w-item-section class="items-center" avatar>
              <w-icon class="text-deep-orange-9" name="la:file-alt" size="sm" />
            </w-item-section>
            <w-item-section>
              <w-item-label>
                {{ entryTitle(entry) }}
                <w-badge v-if="entry.isGuest" class="ml-1" color="grey" rounded>
                  {{ t('inbox.reviewGuest') }}
                </w-badge>
                <!-- -> On a phone the stale badge sits by the name: beside the Review button it left
                      the name and the date a column a word wide -->
                <w-badge v-if="entry.isStale" class="ml-1 sm:hidden" color="warning" rounded>
                  {{ t('inbox.reviewStale') }}
                </w-badge>
              </w-item-label>
              <w-item-label caption>{{ entryCaption(entry) }}</w-item-label>
            </w-item-section>
            <w-item-section v-if="entry.isStale" class="max-sm:hidden" side>
              <w-badge color="warning" rounded>{{ t('inbox.reviewStale') }}</w-badge>
            </w-item-section>
            <!-- -> Not on the reader's own entry: what they do with that is carry on writing it -->
            <w-item-section v-if="canReviewEntries && entry.id && !entry.isOwn" side>
              <w-btn
                flat
                dense
                color="primary"
                padding="xs sm"
                :label="t('editor.openSuggestions.review')"
                @click="reviewEntry(entry)" />
            </w-item-section>
          </w-item>
        </w-list>
      </w-card-section>
      <w-card-actions class="card-actions flex-wrap">
        <w-btn
          class="acrylic-btn"
          flat
          :label="t('editor.openSuggestions.back')"
          color="cancel"
          padding="xs md"
          @click="onDialogCancel" />
        <w-space />
        <w-btn
          v-if="showContinue"
          unelevated
          :label="t('common.actions.continueSuggestion')"
          color="primary"
          padding="xs md"
          @click="continueSuggestion" />
        <w-btn unelevated :label="proceedLabel" color="positive" padding="xs md" @click="proceed" />
      </w-card-actions>
    </w-card>
  </w-dialog>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { dialogComponentEmits, useDialogComponent } from '@/composables/dialog'

import { useUserStore } from '@/stores/user'

/**
 * The open suggestions on a managed page, shown before the editor opens on it.
 *
 * Opened by `pageOpenSuggestionsGate` in the page store, which every way into the editor passes
 * through. The entries are `openSuggestionEntries`: what the review menu already shows this reader,
 * plus their own suggestion. Answers with `{ action }` -- `proceed`, `continue`, or `review` with a
 * `submissionId`. Closing it any other way is a "Go back".
 */

// PROPS

const props = defineProps({
  /** `{ id, authorName, isGuest, createdAt, isStale, isOwn }`, as `openSuggestionEntries` builds them */
  entries: {
    type: Array,
    required: true
  },
  /** `edit` or `suggest`: which editor the reader was about to open */
  mode: {
    type: String,
    required: true
  },
  /** Whether the page still takes this reader's suggestion, which is what Continue Suggestion needs */
  canContinue: {
    type: Boolean,
    default: false
  },
  /** Whether this reader reviews this page, which is what the Review button of an entry opens */
  canReviewEntries: {
    type: Boolean,
    default: false
  }
})

// EMITS

defineEmits([...dialogComponentEmits])

// DIALOG

const { dialogVisible, onDialogHide, onDialogOK, onDialogCancel } = useDialogComponent()

// STORES

const userStore = useUserStore()

// I18N

const { t } = useI18n()

// COMPUTED

const hasOwn = computed(() => props.entries.some((entry) => entry.isOwn))

/** In suggest mode the proceed button already carries on with the reader's own suggestion */
const showContinue = computed(() => props.mode === 'edit' && props.canContinue && hasOwn.value)

const proceedLabel = computed(() => {
  if (props.mode === 'edit') {
    return t('editor.openSuggestions.editAnyway')
  }
  return hasOwn.value
    ? t('common.actions.continueSuggestion')
    : t('editor.openSuggestions.suggestAnyway')
})

// METHODS

function entryTitle(entry) {
  if (entry.isOwn) {
    return t('editor.openSuggestions.own')
  }
  return entry.authorName || t('inbox.reviewUnknownAuthor')
}

/** The date, or for the reader's own entry -- which the payload gives no date for -- the hint */
function entryCaption(entry) {
  if (entry.isOwn && !entry.createdAt) {
    return t('editor.openSuggestions.ownHint')
  }
  return userStore.formatDateTime(t, entry.createdAt)
}

function reviewEntry(entry) {
  onDialogOK({ action: 'review', submissionId: entry.id })
}

function continueSuggestion() {
  onDialogOK({ action: 'continue' })
}

function proceed() {
  onDialogOK({ action: 'proceed' })
}
</script>
