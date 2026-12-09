## Why

In the Wiki.js 2 fork, a page manager or an administrator can name other users and whole groups as watchers of a page. Wiki.js 3 only lets each person watch a page for themselves, through the bell on the page header. Management decided on 2026-12-08 that the new wiki needs every feature of the old wiki, so both kinds of assigned watcher are in scope.

This change is not conditional. The earlier change for group watchers only (`openspec/changes/archive/2026-11-13-06-add-group-watchers-dropped/`) waited on a legacy data gate and was dropped when the gate found no group rows. The management decision replaces that gate, so this change has no `user-run:` gate task.

## What Changes

- A page gets a list of assigned watchers: single users and whole groups, mixed on one page. A person with the right permission on the page edits the list.
- An assigned user counts as a watcher of the page. Every current member of an assigned group counts as a watcher. Membership is read when the notification goes out, never copied when the group is added.
- Assigned watchers receive the same notifications as personal watchers: the watched-page notification (edit, move, delete) and the watched-page comment notification.
- A person reachable personally, by assignment, and through one or more groups gets one entry per event, not several. The person who caused the event gets nothing.
- Each assigned watcher still passes the access check, the account check, the rule for pages that are not live, and their own notification preferences. A watcher who cannot read the page receives nothing.
- A deleted page captures its assigned watchers in the deletion event, as it does for personal watchers today. That includes the members of its assigned groups.
- A new route replaces the assigned watchers of a page. The page payload returns the list to a requester who holds `write:pages` or `manage:pages` on the page.
- The page properties panel gets a Watchers section with a user picker and a group picker.
- A new audit action records each change of the list.
- A new table holds the assigned watcher rows, added by a Drizzle migration. The committed table `pageWatching` is not touched.

## Capabilities

### New Capabilities

- `page-watcher-assignment`: who assigns users and groups as watchers of a page, the route, the payload, the properties panel, and the audit entry.
- `page-watch-audience`: who is told about a watched page, how assigned users and group members join the audience, and how duplicates, access, and preferences apply.

### Modified Capabilities

None. No capability under `openspec/specs/` covers page watching or notifications.

## Non-goals

- No notification delay per page. Change 09 owns it. The instance-wide email delay stays the only delay.
- No change summary and no compare link in the email. Change 10 owns them.
- No managed pages and no page manager list. Change 11 owns them. This change does not depend on it and decides the assigning permission with the page permissions that exist today.
- No staged list editing with Apply changes and Discard. Change 13 owns it. The new section saves with the page save, as Ownership and Sign-off do.
- No import of legacy watch rows. Change 17 owns it.
- No notification that tells a person they were assigned as a watcher.
- No per-person opt-out of one assignment. A person turns the category off in Profile, Notifications, or asks to leave the group.
- The bell on the page header and the personal Watching list in the inbox keep showing the personal watch only.
- No new notification category, no new global permission, and no change to `pageWatching`.

## Impact

- Workspaces: backend and frontend. Not blocks.
- Rule file and design: `.claude/rules/notifications.md` covers the recipients and the fan-out. `.claude/rules/audit-log.md` covers the new audit action. `dev/specs/notifications.md` is the design. The rule file and the design get a short note on assigned watchers (working rule D).
- Stored shape: the change adds the table `pageAssignedWatchers`. The table `pageWatching` is committed, so the change leaves it alone. The migration is `page-assigned-watchers`. It creates the table, its check, and its indexes, and it converts no rows, because no installation holds assigned watchers yet. An installation on the earlier commit reads every personal watch as before.
- Permissions, all from the lists in CLAUDE.md section Permissions:
  - `manage:pages` on the page, a page rule permission, to change the list. Default applied. See Open Questions.
  - `write:pages` on the page, a page rule permission, to read the list on the page payload, read-only.
  - `read:pages` on the page, a page rule permission, to reach the route at all.
  - To add a user who is not on the list yet, a `list:users` rung (`list:users`, `read:users`, `write:users`, `manage:users`) or `manage:system`. To add a group, a `list:groups` rung (`list:groups`, `read:groups`, `write:groups`, `manage:groups`) or `manage:system`. These are global permissions. Removing a watcher needs none of them.
  - The fan-out keeps checking `read:pages` for the watched-page notification and `read:comments` for the comment notification, per recipient.
- API: a new route `PUT /sites/:siteId/pages/:pageId/watchers` with `config.scope: 'pages'`. A new field `watchers` on the page payload.
- Locale keys in `backend/locales/en.json`: `editor.props.watchers`, `editor.props.watchersHint`, `editor.props.watchersUsers`, `editor.props.watchersGroups`, `editor.props.watchersNoListUsers`, `editor.props.watchersNoListGroups`, `editor.props.watchersRemove`, `editor.props.watchersReadOnly`, and `admin.audit.actions.updatePageWatchers`.
- New dependencies: none.
- Verification tier, per working rule C: the check set alone. The new section reuses the markup, the classes, and the pickers of the Sign-off section, so no new stylesheet meets new markup. Assumption: the type check and a read of the generated SQL cover the recipient union query well enough. The user confirms this or asks for a throwaway instance. See Open Questions.
- The working tree was clean when this change was written (2026-12-08), so no uncommitted work already implements part of it.

## Open Questions

- Which page permission lets a person assign watchers? Default applied: `manage:pages` on the page. Reason: an assignment sends mail to other people, as a sign-off approver list does, and `PUT …/sign-off` takes `manage:pages`. The old fork limited it to page managers and administrators, which is closest to `manage:pages` until change 11 exists. Holders of `write:pages` see the list read-only. The alternative is `write:pages`, as page ownership uses. It lets every editor mail other people. The choice changes the permission surface only, not the stored shape. Answered on 2026-12-08: the user confirmed `manage:pages`.
- Does an assigned watcher hear about comments as well as edits? Default applied: yes, as for a personal watcher. The alternative is edits only. Answered on 2026-12-08: yes, edits and comments.
- Can an assigned person remove their own assignment? Default applied: no. The bell shows the personal watch only, and pressing it adds a personal watch beside the assignment. The person lowers the noise through Profile, Notifications. The alternative lets the bell remove an assignment, which needs a second code path and a decision on audit. Answered on 2026-12-08: no. The profile setting is the only way.
- Is the check set alone enough, or does the recipient query earn a throwaway instance? Default applied: the check set alone. The alternative adds the boot, check, and teardown steps of the `throwaway-instance` skill.
- Does a page locked against edits refuse a change to the list? Default applied: yes, with 423, as the ownership and sign-off routes do. Personal watching stays open on a locked page.
- Is the limit of 50 users and groups together right? Default applied: 50, as for sign-off approvers.
