## Why

In the Wiki.js 2 fork, an edit to a list of people was not saved at once. A new entry showed a "new" mark. A removed entry stayed visible, crossed out, with an undo control. An Apply changes button saved the list and a Discard button reverted it. Management decided on 2026-12-08 that the new wiki needs this for three lists: the sign-off approvers, the assigned watchers (change 08), and the page managers (change 11).

Today the sign-off section of the page properties panel already holds an edit as pending and sends it with the page save. But the section shows no mark for an added or a removed entry. A removed entry disappears at once, with no way to put it back. The editor sees no sign of what the next save changes.

## What Changes

- One shared component shows a people list with its staged edits. It marks an added entry "new". It keeps a removed entry visible, crossed out and marked "removing", with an Undo control on that entry. A caption counts the pending adds and removes.
- The component offers Apply changes and Discard for its list. While nothing is staged, both stay disabled. Apply sends the one whole-list `PUT` that the list already uses. Discard drops the staged edit.
- The three lists adopt the component: the sign-off approvers (built), the assigned watchers (change 08, not built), and the page managers (change 11, not built). This change applies after 08 and 11 and reuses their route names, store fields, and section names.
- Apply saves one list and nothing else. It does not touch the page text or the other lists. The header Save still sends every staged list with the page, as it does today.
- The question that asks whether to throw away unsaved work now counts a staged list edit. When a person leaves the page with a staged list edit, the wiki asks first.
- A failed Apply keeps the staged edit and shows the server message.
- The change is frontend only. No route, schema, migration, or permission changes.

## Capabilities

### New Capabilities

- `staged-people-lists`: how a people list in the page properties panel shows, applies, and discards staged edits. It covers the sign-off approvers, the assigned watchers, and the page managers.

### Modified Capabilities

- `page-sign-off`: the requirement "Properties panel section" gains the staged display and the Apply and Discard buttons.

## Impact

- Workspaces touched: frontend only. The backend gains locale strings in `backend/locales/en.json`, which is data and not backend code. Blocks stay untouched.
- Rule file: `.claude/rules/page-sign-off.md` covers the sign-off section. The change adds a bullet there. No design under `dev/specs/` covers the panel.
- Stored shape: none changes. Every list already saves through one whole-list `PUT` route, and Apply sends the same body as the header Save does. No migration is added. No data changes shape.
- Permissions: none new. The section keeps the permission of its list: `manage:pages` on the page for the approvers and the watchers, and `manage:pages` or a manager with `write:pages` for the managers (change 11, rule D5). The lookup rungs from `LIST_USERS_PERMISSIONS` and `LIST_GROUPS_PERMISSIONS` still gate the adding of a user or a group.
- Locale keys added to `backend/locales/en.json`: `editor.props.staged.new`, `editor.props.staged.removing`, `editor.props.staged.undo`, `editor.props.staged.undoLabel`, `editor.props.staged.remove`, `editor.props.staged.entryNew`, `editor.props.staged.entryRemoving`, `editor.props.staged.summary`, `editor.props.staged.apply`, `editor.props.staged.applied`, and `editor.props.staged.empty`. The Discard button reuses `common.actions.discard`.
- New dependencies: none.
- Dependencies on other changes: 08 and 11 apply first. Their panel sections, store fields, and save actions are the inputs here.
- Verification tier (working rule C): the check set plus one throwaway instance. The component is new UI that meets existing styles, and Apply is a flow with real state. The instance runs in the dev container because it needs Node.js 26.

## Non-goals

- No backend route, no delta route, and no version number for a list. A concurrent change by another person is not detected. The last save wins, as the answers under Open Questions say.
- No staged editing for the owners, the lifecycle rules, the tags, or any list outside these three.
- No staging for a single value. The sign-off mode and the managed switch stay one-click choices that join the staged edit of their section. Section 4 of design.md explains how.
- No new permission and no change to who edits a list.
- No change to the notification rules of the watchers, the publish rules of the managers, or the verdicts of the approvers.
- No port of the Vue 2 code of the old fork. Only its behavior is the source.

## Open Questions

- Apply changes and Discard sit per list section. Answered on 2026-12-09: yes.
- The sign-off mode and the managed switch. Answered on 2026-12-09: they are staged with their list and wait for Apply changes.
- A concurrent edit. Answered on 2026-12-09: the last save wins, with no warning.
- The leave warning. Answered on 2026-12-09: it always appears with staged edits, also outside an open editor.

The remaining questions are in design.md section Open Questions, each with its default.
