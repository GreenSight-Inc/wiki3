<template>
  <!--
    A people list of the properties panel with its staged edit: the sign-off approvers, the assigned
    watchers and the page managers. Controlled -- it holds no pending state of its own.

    Props: `saved` and `modelValue`, both `{ users, groups }` (the list as the server last answered,
    and the staged list); `canEdit`, `canAddUsers`, `canAddGroups`, `busy`, `otherChanged` (a staged
    single value of the section, such as the sign-off mode or the managed switch) and `showList`;
    `userOptions`, `groupOptions` and `lookupLoading` for the pickers; and the labels `usersLabel`,
    `groupsLabel`, `noListUsers`, `noListGroups` and `readOnlyNote`, already translated.

    Emits: `update:modelValue` with `{ users, groups }`, `filter-users` and `filter-groups` with the
    query, `apply` and `discard`.
  -->
  <div class="flex flex-col gap-4">
    <template v-if="showList">
      <template v-if="canEdit">
        <!--
          Add-only pickers. Without `use-chips` a filtering select draws no selection of its own, so
          the rows below are the one place the staged list shows. Bound to the staged list so that the
          options it holds are ticked; picking a removed entry again puts it back, as Undo does.
        -->
        <w-select
          v-if="canAddUsers"
          :model-value="modelValue.users"
          :options="userOptions"
          :label="usersLabel"
          :no-options-label="t(`editor.props.ownersNoResults`)"
          :loading="lookupLoading"
          :disable="busy"
          option-value="id"
          option-label="name"
          multiple
          use-input
          remote-filter
          outlined
          dense
          @filter="filterUsers"
          @update:model-value="updateUsers" />
        <div v-else class="text-caption text-black/54 dark:text-white/60">
          {{ noListUsers }}
        </div>
        <w-select
          v-if="canAddGroups"
          :model-value="modelValue.groups"
          :options="groupOptions"
          :label="groupsLabel"
          :no-options-label="t(`editor.props.ownersNoResults`)"
          :loading="lookupLoading"
          :disable="busy"
          option-value="id"
          option-label="name"
          multiple
          use-input
          remote-filter
          outlined
          dense
          @filter="filterGroups"
          @update:model-value="updateGroups" />
        <div v-else class="text-caption text-black/54 dark:text-white/60">
          {{ noListGroups }}
        </div>
      </template>
      <!-- -> Focus lands here after Undo or Remove, never on the document body as the row vanishes -->
      <div ref="rowsEl" tabindex="-1" class="outline-none">
        <ul v-if="rows.length > 0" class="m-0 flex list-none flex-wrap items-center gap-2 p-0">
          <li
            v-for="row of rows"
            :key="`${row.kind}:${row.id}`"
            class="inline-flex items-center gap-1">
            <template v-if="!canEdit">
              <w-chip :label="row.name" size="sm" />
            </template>
            <template v-else-if="row.state === `removed`">
              <w-chip size="sm" class="line-through opacity-70">
                <span aria-hidden="true">{{ row.name }}</span>
                <span class="sr-only">{{
                  t('editor.props.staged.entryRemoving', { name: row.name })
                }}</span>
              </w-chip>
              <span class="text-caption text-black/54 dark:text-white/60" aria-hidden="true">{{
                t('editor.props.staged.removing')
              }}</span>
              <w-btn
                flat
                dense
                no-caps
                size="sm"
                color="primary"
                :label="t(`editor.props.staged.undo`)"
                :aria-label="t(`editor.props.staged.undoLabel`, { name: row.name })"
                :disable="busy"
                @click="undo(row)" />
            </template>
            <template v-else-if="row.state === `added`">
              <w-chip
                size="sm"
                color="positive"
                text-color="white"
                :removable="!busy"
                :remove-label="t(`editor.props.staged.remove`, { name: row.name })"
                @remove="remove(row)">
                <span aria-hidden="true">{{ row.name }}</span>
                <span class="sr-only">{{
                  t('editor.props.staged.entryNew', { name: row.name })
                }}</span>
              </w-chip>
              <span class="text-caption text-positive" aria-hidden="true">{{
                t('editor.props.staged.new')
              }}</span>
            </template>
            <template v-else>
              <w-chip
                :label="row.name"
                size="sm"
                :removable="!busy"
                :remove-label="t(`editor.props.staged.remove`, { name: row.name })"
                @remove="remove(row)" />
            </template>
          </li>
        </ul>
        <div v-else class="text-caption text-black/54 dark:text-white/60">
          {{ t('editor.props.staged.empty') }}
        </div>
      </div>
      <div v-if="canEdit" class="text-caption" aria-live="polite">
        <template v-if="counts.added + counts.removed > 0">{{
          t('editor.props.staged.summary', counts)
        }}</template>
      </div>
    </template>
    <div v-if="!canEdit" class="text-caption text-black/54 dark:text-white/60">
      {{ readOnlyNote }}
    </div>
    <div v-else class="flex flex-wrap gap-2">
      <w-btn
        unelevated
        no-caps
        size="sm"
        color="primary"
        :label="t(`editor.props.staged.apply`)"
        :disable="!hasStaged || busy"
        :loading="busy"
        @click="apply" />
      <w-btn
        flat
        no-caps
        size="sm"
        :label="t(`common.actions.discard`)"
        :disable="!hasStaged || busy"
        @click="discard" />
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { removeEntry, stagedCounts, stagedEntries, undoRemoval } from '@/helpers/stagedList'

const props = defineProps({
  /** The list as the server last answered, `{ users, groups }`. */
  saved: {
    type: Object,
    required: true
  },
  /** The staged list, `{ users, groups }`; the same as `saved` while nothing is staged. */
  modelValue: {
    type: Object,
    required: true
  },
  canEdit: {
    type: Boolean,
    default: false
  },
  canAddUsers: {
    type: Boolean,
    default: false
  },
  canAddGroups: {
    type: Boolean,
    default: false
  },
  /** An Apply is in flight. */
  busy: {
    type: Boolean,
    default: false
  },
  /** A single value of the section is staged too, which Apply and Discard act on with the list. */
  otherChanged: {
    type: Boolean,
    default: false
  },
  /**
   * Whether the list itself shows. Off for the approvers while sign-off is off: the mode can still be
   * staged and applied, so the buttons stay.
   */
  showList: {
    type: Boolean,
    default: true
  },
  userOptions: {
    type: Array,
    default: () => []
  },
  groupOptions: {
    type: Array,
    default: () => []
  },
  lookupLoading: {
    type: Boolean,
    default: false
  },
  usersLabel: {
    type: String,
    default: ''
  },
  groupsLabel: {
    type: String,
    default: ''
  },
  noListUsers: {
    type: String,
    default: ''
  },
  noListGroups: {
    type: String,
    default: ''
  },
  readOnlyNote: {
    type: String,
    default: ''
  }
})

const emit = defineEmits(['update:modelValue', 'filter-users', 'filter-groups', 'apply', 'discard'])

const { t } = useI18n()

const rowsEl = ref(null)

// -> Read-only shows the saved list alone, with no mark
const rows = computed(() =>
  props.canEdit
    ? stagedEntries(props.saved, props.modelValue)
    : stagedEntries(props.saved, props.saved)
)
const counts = computed(() => stagedCounts(props.saved, props.modelValue))
const hasStaged = computed(
  () => counts.value.added + counts.value.removed > 0 || props.otherChanged
)

function staged() {
  return { users: props.modelValue.users ?? [], groups: props.modelValue.groups ?? [] }
}
function updateUsers(users) {
  emit('update:modelValue', { ...staged(), users })
}
function updateGroups(groups) {
  emit('update:modelValue', { ...staged(), groups })
}
function filterUsers(query) {
  emit('filter-users', query)
}
function filterGroups(query) {
  emit('filter-groups', query)
}
async function focusRows() {
  await nextTick()
  rowsEl.value?.focus()
}
function undo(row) {
  emit('update:modelValue', undoRemoval(staged(), row))
  focusRows()
}
function remove(row) {
  emit('update:modelValue', removeEntry(staged(), row))
  focusRows()
}
function apply() {
  emit('apply')
}
function discard() {
  emit('discard')
}
</script>
