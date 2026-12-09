<template>
  <w-dialog v-model="dialogVisible" @hide="onDialogHide">
    <w-card style="min-width: 550px">
      <w-card-section class="card-header">
        <w-icon name="la:times-circle" size="sm" class="mr-2" />
        <span>{{ t(`inbox.reviewDecline`) }}</span>
      </w-card-section>
      <w-card-section>
        <div class="text-body2">{{ t('inbox.reviewDeclineConfirm') }}</div>
      </w-card-section>
      <w-form ref="declineForm" class="px-4 pb-2" @submit="submit">
        <w-input
          ref="iptComment"
          v-model="state.comment"
          type="textarea"
          autogrow
          :rules="commentValidation"
          :label="t(`inbox.reviewDeclineComment`)"
          :hint="t(`inbox.reviewDeclineCommentHint`)"
          lazy-rules="ondemand" />
      </w-form>
      <w-card-actions class="card-actions">
        <w-space />
        <w-btn
          class="acrylic-btn"
          flat
          :label="t(`common.actions.cancel`)"
          color="cancel"
          padding="xs md"
          @click="onDialogCancel" />
        <w-btn
          unelevated
          :label="t(`inbox.reviewDecline`)"
          color="negative"
          padding="xs md"
          @click="submit" />
      </w-card-actions>
    </w-card>
  </w-dialog>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { reactive, ref } from 'vue'

import { dialogComponentEmits, useDialogComponent } from '@/composables/dialog'

/**
 * Declining an edit suggestion, with an optional comment for its author.
 *
 * The suggestion is deleted either way. The comment goes to the author with the notice that it was
 * declined, and to the decline webhook, and never into the audit log.
 */

/** The longest comment the decline route takes. */
const MAX_COMMENT = 1000

// EMITS

defineEmits([...dialogComponentEmits])

// DIALOG

const { dialogVisible, onDialogHide, onDialogOK, onDialogCancel } = useDialogComponent({
  autofocus: () => iptComment.value
})

// I18N

const { t } = useI18n()

// DATA

const state = reactive({
  comment: ''
})

// REFS

const declineForm = ref(null)
const iptComment = ref(null)

// VALIDATION RULES

const commentValidation = [
  (val) =>
    (val ?? '').trim().length <= MAX_COMMENT || `${(val ?? '').trim().length} / ${MAX_COMMENT}`
]

// METHODS

async function submit() {
  if (!(await declineForm.value.validate(true))) {
    return
  }
  onDialogOK({ comment: state.comment.trim() })
}
</script>
