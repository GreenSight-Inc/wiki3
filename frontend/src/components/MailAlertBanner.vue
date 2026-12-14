<template>
  <w-banner
    v-if="state.failedCount > 0"
    class="mail-alert-banner rounded-none bg-negative text-white"
    dense
    inline-actions
    stack-narrow
    role="alert">
    <template #avatar>
      <w-icon name="mdi:alert" size="sm" />
    </template>
    <div class="font-medium">{{ t('admin.notifications.mailAlert.title') }}</div>
    <div v-for="line of lines" :key="line.key">
      {{ t(`admin.notifications.mailAlert.${line.key}`, { count: line.count }, line.count) }}
    </div>
    <div v-if="needsMailSettings">{{ t('admin.notifications.mailAlert.hint') }}</div>
    <template #action>
      <w-btn
        v-if="needsMailSettings"
        flat
        dense
        no-caps
        color="white"
        to="/_admin/mail"
        :label="t('admin.notifications.mailAlert.openMail')" />
      <w-btn
        v-if="state.notificationCount > 0"
        flat
        dense
        no-caps
        color="white"
        to="/_admin/notifications"
        :label="t('admin.notifications.mailAlert.openSettings')" />
      <w-btn
        flat
        dense
        no-caps
        color="white"
        :loading="state.isDismissing"
        :label="t('admin.notifications.mailAlert.dismiss')"
        @click="dismiss" />
    </template>
  </w-banner>
</template>

<script setup>
/**
 * Tells an administrator that email is failing, on every page of the main layout: notifications
 * given up on, other mail that failed to send, and mail wanted while mail is not configured, one
 * line for each part above zero.
 *
 * Shown only to a session holding `manage:system`, which is what both routes behind it take, and
 * asked once per app load rather than per route change. One administrator's dismissal hides it for
 * all of them until something fails again.
 */
import { computed, reactive, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { notify } from '@/composables/notify'
import { apiErrorMessage } from '@/helpers/apiError'

import { useUserStore } from '@/stores/user'

const { t } = useI18n()
const userStore = useUserStore()

const state = reactive({
  failedCount: 0,
  notificationCount: 0,
  otherMailCount: 0,
  notConfiguredCount: 0,
  isChecked: false,
  isDismissing: false
})

const isAdmin = computed(() => userStore.can('manage:system'))

/** One line for each part above zero, keyed by its string under `admin.notifications.mailAlert`. */
const lines = computed(() =>
  [
    { key: 'notifications', count: state.notificationCount },
    { key: 'otherMail', count: state.otherMailCount },
    { key: 'notConfigured', count: state.notConfiguredCount }
  ].filter((line) => line.count > 0)
)

/** Whether a part is one that Admin → Mail is where to look into. */
const needsMailSettings = computed(() => state.otherMailCount > 0 || state.notConfiguredCount > 0)

/** Set every count from a status response, or to zero without one. */
function applyCounts(resp) {
  state.failedCount = resp?.failedCount ?? 0
  state.notificationCount = resp?.notificationCount ?? 0
  state.otherMailCount = resp?.otherMailCount ?? 0
  state.notConfiguredCount = resp?.notConfiguredCount ?? 0
}

async function check() {
  state.isChecked = true
  try {
    applyCounts(await API_CLIENT.get('system/notifications/mail-alert').json())
  } catch {
    // -> The banner is a convenience, so a failed check shows nothing rather than an error
    applyCounts(null)
  }
}

async function dismiss() {
  state.isDismissing = true
  try {
    await API_CLIENT.post('system/notifications/mail-alert/dismiss').json()
    applyCounts(null)
  } catch (err) {
    notify({
      type: 'negative',
      message: t('admin.notifications.mailAlert.dismissFailed'),
      caption: apiErrorMessage(err)
    })
  }
  state.isDismissing = false
}

// -> Watched rather than read once, so that signing in without a full reload still asks
watch(
  isAdmin,
  (newValue) => {
    if (newValue && !state.isChecked) {
      check()
    }
  },
  { immediate: true }
)
</script>
