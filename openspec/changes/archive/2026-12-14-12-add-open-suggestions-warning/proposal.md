## Why

In the Wiki.js 2 fork, the editor showed a warning for a page that already had open drafts. The warning listed the drafts. The person then reviewed a draft, continued their own draft, went back, or edited the live page. The warning covered every way into the editor. Management decided on 2026-12-08 that the new wiki needs this feature.

In Wiki.js 3, the "draft" of the old fork is an edit suggestion: a row in `pageEditSubmissions`, extended by change 11. A reviewer who edits the live page while suggestions wait can make those suggestions stale. A suggester can also start a second edit and forget the first. Nothing warns either person today.

The data for the warning already reaches the browser. The page payload carries `viewer.pendingSubmissions` for a reviewer and `viewer.hasOpenSuggestion` for an author. So this change is a frontend gate with new locale strings. It adds no route, no stored shape, and no permission.

This change is not conditional. The management decision is the go, so the change has no `user-run:` gate task.

## What Changes

- Before the editor opens on a managed page, in either mode, the app reads the open suggestions that this person already sees. If one entry or more is there, a dialog lists them first. The `isManaged` flag of change 11 marks a managed page. An ordinary page opens the editor with no dialog, regardless of what suggestions it holds.
- The list holds one entry per open suggestion that the person has the right to see:
  - A reviewer of the page sees every open suggestion on it, with author name and date. This is `viewer.pendingSubmissions`. The server fills it for a reviewer only, as `viewer.canReview` says. On a managed page, a manager and a holder of `manage:pages` are reviewers (change 11).
  - An author sees their own open suggestion, as one entry marked "Your suggestion". This is `viewer.hasOpenSuggestion`.
  - A person who is neither sees nothing, so a `write:pages` holder who is not a reviewer or a manager gets no dialog and no count.
- The dialog offers these actions:
  - Review a suggestion. It opens the existing review screen at `/_inbox/review/:submissionId`.
  - Continue my suggestion. It opens suggest mode, which loads the stored suggestion.
  - Go back. It closes the dialog and leaves the person on the page view.
  - Edit the live page anyway. It appears only for a person who is about to enter edit mode. It opens the editor as before.
  - In suggest mode, the proceed action reads "Write my own suggestion". It opens suggest mode as before.
- Every way into the editor meets the gate, because every way ends in one of two store actions, `pageEdit` and `pageSuggest`. These are the entries. One is the Edit button. One is the Suggest Edits and Continue Suggestion button. One is a typed or reloaded `/_edit/...` address. The last two are the File Manager edit action and the redirection page Edit button. A version restore does not open the editor, so it is out of scope.
- The dialog shows no suggestion text and no email address. It shows the author name, the date, and the existing "Page changed" badge for a stale suggestion.

## Capabilities

### New Capabilities

- `open-suggestions-warning`: the dialog before the editor opens on a page with open suggestions. It covers who sees which entries, the actions, and the entry points.

### Modified Capabilities

None. No capability under `openspec/specs/` covers the editor entry or edit suggestions. Change 11 adds the capabilities that this change builds on.

## Non-goals

- No new route, no new field on the page payload, and no new stored shape. The existing `viewer` fields carry the data.
- No warning on a page that is not managed.
- No count or hint of another person's suggestion for a person who is not a reviewer. Such a person has no right to see it today.
- No withdraw action in the dialog. The page header owns withdraw (change 11).
- No warning on a version restore, since a restore does not open the editor.
- No shared draft, no per-page draft list, and no use of the upstream drafts plan (`dev/specs/drafts.md`). See design.md D7.
- No new global permission, no new page permission, and no new permission name.
- No change to the review screen, the approval rules screen, or the review notifications.
- No warning for a page create. A new page has no suggestions.

## Impact

- Workspaces: frontend only, plus `backend/locales/en.json`. Not `backend/` code and not `blocks/`.
- Stored shape: none. No migration and no `db-generate` run. An installation on the earlier commit needs no data step.
- Permissions, all from the code and unchanged. The change tests none of them itself.
  - `read:pages` on the page, a page rule permission. The page payload and the review routes already ask it.
  - `review:pages` on a page covered by an approval rule, a page rule permission, and the reviewer groups of the rule. Together they make a reviewer through `canReview`.
  - `manage:pages` on a managed page and the manager list make a reviewer there (change 11, D9).
  - `write:pages` decides only whether the person reaches edit mode or suggest mode. It adds nothing to the list.
- API: none added. The page `GET` already answers `viewer.pendingSubmissions`, `viewer.hasOpenSuggestion`, `viewer.canReview`, and `viewer.canSuggestEdits`.
- Locale keys added to `backend/locales/en.json`, all under `editor`:
  - `editor.openSuggestions.title`
  - `editor.openSuggestions.bodyEdit`
  - `editor.openSuggestions.bodySuggest`
  - `editor.openSuggestions.own`
  - `editor.openSuggestions.ownHint`
  - `editor.openSuggestions.review`
  - `editor.openSuggestions.back`
  - `editor.openSuggestions.editAnyway`
  - `editor.openSuggestions.suggestAnyway`
- Reused keys: `common.actions.continueSuggestion`, `inbox.reviewUnknownAuthor`, `inbox.reviewStale`, and `inbox.reviewGuest`.
- New dependencies: none.
- Verification tier, per working rule C: the check set plus a throwaway instance. The dialog is new UI. It also gates a flow with real state, which is the open editor. Design.md section Verification says what the run exercises.
- Apply order: this change applies after change 11. It reads `viewer.canPublish`, the managed routing in `pageEdit`, and the widened `hasOpenSuggestion` that change 11 adds. It also edits `frontend/src/stores/page.js` and `PageHeader.vue`, which changes 08 to 11 edit too. Assumption: they merge first.
- On 2026-12-08, the working tree held only untracked change folders. No uncommitted code implements part of this change.

## Open Questions

- Answered on 2026-12-09: the scope. The warning appears on managed pages only. An ordinary page with open suggestions opens the editor with no dialog.
- Answered on 2026-12-09: a person who edits directly but is no reviewer or manager. That person sees nothing and gets no count.
- Answered on 2026-12-09: a withdraw action in the dialog. None. Withdraw stays in the page header (change 11).
- Answered on 2026-12-09: the freshness of the lists. They come from the page load, with no re-read at the gate.
- Brief versus code. The brief says a `write:pages` holder on an ordinary page with a matching approval rule sees every suggestion. The code does not do that today. Only a reviewer sees them. Default applied: follow the code, so a writer who is not a reviewer sees nothing. The alternative needs a wider list, which reveals suggestions to people who have no right to see them today.
- The date of an author's own entry. Default applied: none, because the payload carries no date for it. The alternative adds a field to the page payload, which is a backend change.
