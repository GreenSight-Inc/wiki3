## Context

See proposal.md section Why for the motivation. This section was read against the working copy on 2026-12-08, on top of upstream 3.8.1 (merge commit `807d5065`). The working tree holds only the untracked folders of changes 08 to 16 and no code.

- **The three lists save through one whole-list `PUT`.** Sign-off exists: `PUT /sites/:siteId/pages/:pageId/sign-off` with `{ mode, users, groups }`, called by `pageSaveSignOff` in `frontend/src/stores/page.js`. Change 08 adds `PUT …/watchers` with `{ users, groups }` and the action `pageSaveWatchers`. Change 11 adds `PUT …/managers` with `{ isManaged, users, groups }` and the action `pageSaveManagers`. Each route replaces the whole list. So the staged edit is a full list, and one `PUT` applies it.
- **The lists are already pending edits.** `stores/editor.js` holds `signOff` as a pending edit. Changes 08 and 11 add `watchers` and `managers` the same way. `hasPendingChanges` counts them. `hasPendingPageChanges` does not, so a save of a list alone records no version. `pageSave` sends each pending list after the page. If a request fails, it puts the unsent list back as pending.
- **The panel has the pickers and the lookups.** `PagePropertiesDialog.vue` has the section `refCardSignOff`. It has the computed values `mayListUsers`, `mayListGroups`, `mayManagePage`, and `signOff`. It has the functions `updateSignOff`, `removeSignOffUser`, and `removeSignOffGroup`. The shared lookups are `lookupUsers`, `lookupGroups`, `state.userOptions`, and `state.groupOptions`. Once the list matches the saved list again, `updateSignOff` clears the pending edit. Change 08 adds `refCardWatchers` and change 11 adds `refCardManaged`, both copied from this section.
- **No staged display exists.** `removeSignOffUser` drops the entry from the list at once. The `w-select` chips show the pending list only. Nothing marks an added entry and nothing shows a removed one.
- **The sign-off dialog is not the list editor.** `frontend/src/components/PageSignOffDialog.vue` is the verdict dialog that the header badge opens. It lists approvers with their verdicts and holds no edit control. The approver list is edited in `PagePropertiesDialog.vue`. This differs from the brief of this change, which pointed at the dialog.
- **Save actions settle the whole editor.** `pageSaveSignOff` ends with `editorStore.settleChanges()`. That call sets `lastChangeTimestamp` and `lastSaveTimestamp` equal and clears every pending list. `pageSave` calls `settleChanges` before it sends the lists, so there the call is harmless. A standalone Apply uses the same action, so it hides unsaved page text. Decision D4 fixes this.
- **The leave guard skips list edits.** In `composables/editorBuffer.js`, `confirmDiscardUnsaved` returns true for an editor that is not active or has no unsaved edits. `hasUnsavedEdits` reads only the two timestamps. So a staged list edit alone never triggers the question today.
- **The panel opens without the editor.** `PageHeader.vue` shows Save and Discard for `editorStore.isActive || editorStore.hasPendingChanges`. So a person who stages a list edit with no editor open still sees both buttons. `discardChanges` calls `settleChanges` and then `pageStore.cancelPageEdit()`.
- **Components.** `WChip` has `removable`, `removeLabel`, `size`, and `color`. `WBtn` has `flat`, `unelevated`, `disable`, `loading`, `icon`, and `label`. `WSelect` has `multiple`, `use-input`, `remote-filter`, `use-chips`, `display-value`, and `option-value`. Notices go through `notify` in `composables/notify.js` and messages through `apiErrorMessage` in `helpers/apiError.js`.
- **The old fork.** It staged every list edit in its Workflow tab. A green "new" chip marked an add. A crossed-out "removing" chip with undo marked a removal. A caption counted the edits, and Apply changes and Discard buttons ended them. Single values saved at once. This change keeps the list behavior and decides the single values in D5.

## Goals / Non-Goals

**Goals:**

- One component and one helper show the staged state of all three lists, so the lists cannot drift apart.
- Apply and Discard act on one list. The header Save and Discard keep acting on everything.
- No backend, schema, migration, or permission change.

**Non-Goals:** the items in proposal.md section Non-goals.

## Decisions

### D1. Frontend only

No backend change is needed. The three `PUT` routes already replace a whole list, and Apply sends the body that the header Save sends. No route, schema, response shape, permission, or stored value changes. The change adds locale strings to `backend/locales/en.json`, which are data. A stored shape that a committed version holds does not change, so no migration is added and the schema-migration check is skipped.

The rejected alternative is a delta route with `add` and `remove` lists. It detects a concurrent change and merges two edits. It needs a backend route, a schema, and a permission design in three changes. See Open Questions.

### D2. One component and one helper

- `frontend/src/helpers/stagedList.js` (new) holds pure functions.
  - `stagedEntries(saved, staged)` returns the rows to show. A row is `{ kind, id, name, state }` with `kind` of `user` or `group` and `state` of `saved`, `added`, or `removed`. The saved entries come first in their saved order, with `removed` for each one that the staged list lacks. The entries that only the staged list holds follow, with `added`.
  - `stagedCounts(saved, staged)` returns `{ added, removed }`.
  - `undoRemoval(staged, row)` and `removeEntry(staged, row)` return a new staged list. Undo puts a removed row back. Remove drops a saved or an added row from the list.
- `frontend/src/components/StagedPeopleList.vue` (new) draws one list. It is a controlled component.
  - Props: `saved` and `modelValue`, both `{ users, groups }`. `canEdit`, `canAddUsers`, `canAddGroups`, `busy`, and `otherChanged` are booleans. `userOptions` and `groupOptions` are arrays. `lookupLoading` is a boolean. Label props are `usersLabel`, `groupsLabel`, `noListUsers`, `noListGroups`, and `readOnlyNote`, all strings that the parent passes through `t()`.
  - Emits: `update:modelValue`, `filter-users`, `filter-groups`, `apply`, and `discard`.
  - It holds no pending state of its own. The parent writes the staged list to the editor store through the same `updateX` function it has today.
  - The apply task added the boolean prop `showList`, default true. The approvers pass false while the mode is `off`, so the list hides and Apply changes and Discard stay for a staged mode.
  - The real names match this design: `refCardSignOff`, `refCardWatchers`, `refCardManaged`, `editorStore.signOff`, `editorStore.watchers`, `editorStore.managers`, `pageSaveSignOff`, `pageSaveWatchers`, and `pageSaveManagers`.

The section markup stays in the three parents. The component draws the pickers, the rows, the caption, and the two buttons. It does not draw the mode toggle or the managed switch.

### D3. The rows

- A `saved` row is a `w-chip` with the name and a remove control. The remove control has the label `editor.props.staged.remove` with the name.
- An `added` row is a `w-chip` with `color="positive"` and a second chip or text mark `editor.props.staged.new`. Its remove control drops the row with no mark left behind.
- A `removed` row is a `w-chip` with the classes `line-through` and `opacity-70`. It carries the mark `editor.props.staged.removing`. A flat `w-btn` follows with the label `editor.props.staged.undo` and the `aria-label` `editor.props.staged.undoLabel`.
- Each row has an accessible name. A row that is added reads `editor.props.staged.entryNew` and a removed row reads `editor.props.staged.entryRemoving`. The mark is text, so color and crossing out are never the only signs.
- The rows sit in a `ul` with one `li` each. The caption sits under it with `aria-live="polite"`. It reads `editor.props.staged.summary` with the two counts and shows only while the staged edit differs from the saved list. A staged single value shows no caption.
- The component reuses `w-chip`, `w-btn`, `w-select`, and Tailwind utilities. It adds no CSS rule, so no dark-mode rule and no `.w-dark-surface` twin is needed. The classes `text-positive`, `line-through`, and `opacity-70` already exist in Tailwind or in the theme. The throwaway instance shows that on the built page.
- The pickers are add-only. Each `w-select` takes `multiple`, `use-input`, and `remote-filter`. Its own chips stay hidden through an empty `display-value`, since the rows show the staged list. A pick adds the entry to the staged list. Picking a removed entry again acts as Undo through `undoRemoval`. Assumption: `WSelect` allows an empty `display-value` with `multiple`. If it does not, the apply task falls back to a select that holds no value and emits the picked option.
- Result of task 2.3: a `WSelect` with `use-input` never reads `display-value`, and it draws no selection unless `use-chips` is set. So the pickers drop `use-chips` and need no `display-value`. Each picker keeps the staged list as its value, so the staged options show a tick. A pick adds the entry, and a pick of a removed entry puts it back, as Undo does.
- A kind without a lookup rung gets no picker and the hint from the parent. Remove and Undo still work.
- With `canEdit` false the component draws plain chips and `readOnlyNote`, and no mark, Undo, or button.

### D4. Apply and Discard

- `stores/editor.js` gains a getter `hasStagedPeople`. It is true while `signOff`, `watchers`, or `managers` is not null. It also gains an action `discardStaged(kind)` that sets one of those three fields to null. `kind` is `signOff`, `watchers`, or `managers`.
- `stores/page.js` gains an action `pageApplyStaged(kind)`. It reads `editorStore[kind]`, calls `pageSaveSignOff`, `pageSaveWatchers`, or `pageSaveManagers`, and returns. The save action clears its own pending field and nothing else.
- The three save actions must stop calling `editorStore.settleChanges()`. `pageSaveSignOff` loses its last line. Changes 08 and 11 write `pageSaveWatchers` and `pageSaveManagers` without it. Each one ends with `editorStore.discardStaged(kind)` instead. `pageSave` already calls `settleChanges` before its first list request, so a save with the header button behaves as before. The catch block of `pageSave` still puts an unsent list back.
- Apply, in the parent: `async function applyStaged() { … }` sets `state.stagedBusy`, awaits `pageStore.pageApplyStaged('signOff')`, and calls `notify` with `editor.props.staged.applied`. On an error it calls `notify` with `apiErrorMessage(err)` and leaves the staged edit alone, since the failed save action clears nothing. A 409 or a 423 shows the server text.
- Discard, in the parent: `function discardStaged() { editorStore.discardStaged('signOff') }`. After it, `signOff` computes back to `pageStore.signOffSettings`, so the rows show the saved list.
- Apply and Discard are disabled while `hasStaged` is false, where `hasStaged` is the staged list differing from the saved list or `otherChanged`. Both are disabled while `busy`. Apply shows `loading` while `busy`.
- After Apply, the section reads the answer that the save action patched into the store, so it shows the server list and no marks.
- The pages store function `pageLoadSignOff` and the page payload already supply the saved list. No new request is added.

The named handlers keep each template attribute to one call, as CLAUDE.md section Conventions requires.

### D5. The single values

The sign-off mode and the managed switch are not list entries. Today they join the same pending object, so they save with the list. This change keeps that. They stay one-click choices in the pending edit. A change of the mode or the switch makes `otherChanged` true, which enables Apply changes and Discard. The caption counts entries only. Apply sends the whole pending object, mode and switch included. Discard reverts them with the list. Change 08 has no single value.

This differs from the old fork, where the switch and the mode saved at once. The new wiki never saved them at once, so the behavior stays as it is. The user decided this on 2026-12-09.

### D6. Leaving with a staged edit

- `confirmDiscardUnsaved` in `composables/editorBuffer.js` asks while `editorStore.hasStagedPeople` is true, regardless of the editor state. Its early return resolves true only for an inactive editor or one with no unsaved edits, with `hasStagedPeople` false. The body and title strings stay `editor.unsaved.body` and `editor.unsaved.title`.
- A yes calls `settleChanges`, which clears the staged edits. The router guard in `pages/Index.vue` is the usual caller and needs no change.
- Closing the properties panel never asks. The staged edit lives in the editor store. It survives the panel and shows its marks on reopening.
- Out of scope: the browser `beforeunload` question for a full page unload. It stays as it is, tied to the editor buffer.

### D7. How each list adopts the component

| List | Where it lives | Pending field | Apply calls | Notes |
| --- | --- | --- | --- | --- |
| Sign-off approvers | `refCardSignOff` in `PagePropertiesDialog.vue` | `editorStore.signOff` | `pageSaveSignOff` | Replaces the two `w-select` blocks and the two read-only chip blocks. Mode toggle stays above. |
| Assigned watchers (change 08) | `refCardWatchers`, after `refCardSignOff` | `editorStore.watchers` | `pageSaveWatchers` | No single value. `otherChanged` is false. |
| Page managers (change 11) | `refCardManaged`, after `refCardWatchers` | `editorStore.managers` | `pageSaveManagers` | `otherChanged` follows the switch. The empty-list warning of change 11 stays and reads the staged list. |

Change 08 requires that the Watchers section shows chips in two pickers, and change 11 requires the same for the Managed section. Neither requirement is in `openspec/specs/`, because neither change is archived. So no MODIFIED block is possible for them. This change applies after both, and its tasks edit the finished sections. The `page-sign-off` capability exists in `openspec/specs/`, so its requirement "Properties panel section" is modified in specs/page-sign-off/spec.md. The text of that requirement is copied whole with the staged display added.

Neither 08 nor 11 specifies immediate save. Both save with the page save, as sign-off does. So no requirement of theirs changes in meaning. They gain the staged display and the Apply button.

### D8. Behavior details

- **Add then remove.** The staged list ends equal to the saved list, so `updateX` sets the pending field to null. The rows show no mark and both buttons are disabled.
- **Remove then add again.** The same result through `undoRemoval`.
- **Failed Apply.** The pending field stays, the marks stay, and `busy` ends. The header Save is still enabled, so the editor retries either way.
- **Concurrent change.** The routes replace the whole list. An Apply overwrites what another person saved after the panel loaded. The answer then shows the stored list. No merge is attempted. This matches today's header Save.
- **Permission lost.** After a 403 answer, the section shows the message and the staged edit stays. The editor discards it by hand.
- **Keyboard.** The remove, Undo, Apply, and Discard controls are buttons, so Tab and Enter work. The picker keeps the keyboard behavior of `WSelect`. After Undo or Remove, focus moves to the list container (`tabindex="-1"`). It never falls to the document body as the row vanishes.
- **Screen reader.** The accessible names of D3 and the live caption announce each staged edit.
- **No secret.** Rows show the name only. The user entries come from `UserLookup`, which holds no email address, and nothing new is logged.

### D9. Locale keys

In `backend/locales/en.json`, next to the `editor.props.signOff*` keys:

| Key | English string |
| --- | --- |
| `editor.props.staged.new` | new |
| `editor.props.staged.removing` | removing |
| `editor.props.staged.undo` | Undo |
| `editor.props.staged.undoLabel` | Keep {name} |
| `editor.props.staged.remove` | Remove {name} |
| `editor.props.staged.entryNew` | {name}, new |
| `editor.props.staged.entryRemoving` | {name}, removing |
| `editor.props.staged.summary` | {added} to add, {removed} to remove. Not applied yet. |
| `editor.props.staged.apply` | Apply changes |
| `editor.props.staged.applied` | The changes are applied. |
| `editor.props.staged.empty` | Nobody is listed yet. |

The Discard button reuses `common.actions.discard`. The existing key `editor.props.signOffRemoveApprover` stays until the sign-off section adopts the component. The apply task then removes it, unless another file reads it.

### D10. Documentation

`.claude/rules/page-sign-off.md` gets one bullet: the approver list shows staged edits through `StagedPeopleList.vue`. Apply saves the sign-off route alone. The save actions clear their own pending field and never call `settleChanges`. The component joins its `paths:` list. The rule file of change 11, `.claude/rules/managed-pages.md`, gets the same bullet for the managers once change 11 is applied. Change 08 creates no rule file for watchers, so the bullet goes into `.claude/rules/notifications.md` under the assigned watchers bullet of change 08. No design under `dev/specs/` covers the panel.

### Files by workspace

- frontend: `src/helpers/stagedList.js` (new), `src/components/StagedPeopleList.vue` (new), `src/components/PagePropertiesDialog.vue`, `src/stores/editor.js`, `src/stores/page.js`, `src/composables/editorBuffer.js`.
- backend: `locales/en.json` only.
- docs: `.claude/rules/page-sign-off.md`, `.claude/rules/managed-pages.md` (after change 11), `.claude/rules/notifications.md` (after change 08).

### Permissions

No permission is added. The section keeps the rule of its list.

| Act | Permission | Kind | Where checked |
| --- | --- | --- | --- |
| Stage and apply approvers | `manage:pages` on the page | page rule | the route handler, as today. The panel hides the controls through `mayManagePage` |
| Stage and apply watchers | `manage:pages` on the page | page rule | the route handler of change 08 |
| Stage and apply managers | `manage:pages`, or a manager with `write:pages` | page rule | `mayChangeManagers` of change 11 |
| Add a user or a group | a `LIST_USERS_PERMISSIONS` or `LIST_GROUPS_PERMISSIONS` rung | global | the route handler. The panel hides the picker through `mayListUsers` and `mayListGroups` |

The frontend controls are only a hint. The server decides. The API client call is the `API_CLIENT.put` that each save action already makes. The routes return no module configuration, so no prop masking applies. No `config.scope` changes.

## Risks / Trade-offs

- [A concurrent edit is overwritten] → The routes replace whole lists. The answer shows the stored list after Apply. A delta route is the cure and is out of scope.
- [Two Apply buttons and one Save in one panel confuse the editor] → The caption says "Not applied yet". The header Save still applies everything. The tasks read the panel in the throwaway instance.
- [A save action that stops calling `settleChanges` leaves the editor timestamps unchanged] → Intended. A standalone Apply must not hide unsaved page text. `pageSave` settles first.
- [The `hasStagedPeople` question fires on a page the person never edited] → It fires only for a non-null pending list, which only an edit creates.
- [A full page unload loses a staged edit with no question] → The state is not in the editor buffer. The change leaves that as it is.
- [The apply order with 08 and 11] → The tasks start with a read of both changes. If either is archived with a different name, the task reads the real name from the code.

## Migration Plan

1. No stored data changes, so no migration exists. An installation on the earlier commit reads the same lists after the upgrade.
2. Rollback is `git revert` of the commit. It leaves no data behind.

## Open Questions

- Apply and Discard per list, beside the header Save. Answered on 2026-12-09: yes, each list section has its own buttons, as D4 says.
- Single values (sign-off mode, managed switch). Answered on 2026-12-09: they are staged with their list and wait for Apply changes, as D5 says.
- Concurrent edits. Answered on 2026-12-09: the last save wins, with no warning and no merge, as D8 says.
- Leave warning outside an open editor. Answered on 2026-12-09: the warning always appears with staged edits, also outside an open editor, as D6 says.
- Verification tier: default applied, the check set plus a throwaway instance (proposal.md). The alternative is the check set alone, which cannot show the marks, the crossed-out rows, or the focus after Undo.
- The name of the component, `StagedPeopleList.vue`: default applied. A maintainer who prefers another name changes one file name.
- The `empty` string shows for a saved list and a staged list that are both empty. Default applied: it shows in muted text.
