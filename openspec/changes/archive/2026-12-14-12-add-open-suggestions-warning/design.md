## Context

See proposal.md section Why for the motivation. Every name below was checked against the working copy on 2026-12-08, on top of upstream 3.8.1 (merge commit `807d5065`). Change 11 is written but not applied, so its names are marked as change 11 names.

- **The data is already in the page payload.** The single-page `GET` in `backend/api/pages.ts` calls `approvals.pageViewerState` and puts the answer in `viewer`. The answer holds `canSuggestEdits`, `hasOpenSuggestion`, `canReview`, and `pendingSubmissions`. The schema is in `backend/api/schemas/page.ts`. The store takes it in through `applyViewerState` in `frontend/src/stores/page.js`.
- **Who gets `pendingSubmissions`.** `pageViewerState` fills the list for a reviewer only. It asks `canReviewPage`, then calls `getReviewableSubmissions` with a `visible` that always answers true. The page route has already read the page through `getPage`, which asks the same questions. So the list holds only suggestions on pages that the person can read. A person with `write:pages` who is not a reviewer gets an empty list.
- **Who is a reviewer today.** `reviewsUnder` answers true in one case. An enabled approval rule covers the page, and the person is in a reviewer group of the rule or holds `review:pages` on the page. A page that no enabled rule covers has no reviewer. A guest reviews nothing (`reviewerScope`, `isReviewerSession`).
- **Reviewers after change 11.** On a managed page, `reviewsUnder` also answers true for a manager and for a holder of `manage:pages` (change 11, D9). So a publisher of a managed page gets the list with no new route.
- **Each list entry** is a `PageEditSubmission` from `toReviewable`. It holds `id`, `createdAt`, `updatedAt`, `isStale`, `page`, and `author` with `id`, `name`, `email`, and `isGuest`. The header review menu in `PageHeader.vue` shows `author.name` and the date, with the `inbox.reviewStale` badge. This change shows no more than that menu shows.
- **`hasOpenSuggestion` today.** It is true only for a signed-in person with a matching submit rule and a stored suggestion. A guest never gets true. Change 11 D16 widens it on a managed page to any signed-in reader. So an author still sees a suggestion after the page closes to suggestions.
- **The payload carries no date for the author's own suggestion.** Only a boolean. The own entry therefore has no date.
- **Every way into the editor ends in two store actions.** In `frontend/src/stores/page.js`, `pageEdit` opens edit mode and `pageSuggest` opens suggest mode. The routes into them are these:
  - The Edit button in `PageHeader.vue` calls `router.push(pageStore.editPath)`. The route watcher in `frontend/src/pages/Index.vue` handles `/_edit` and calls `pageEdit` with `fromNavigate: true`. It is the only caller of `pageEdit` besides the store itself.
  - A typed, reloaded, or shared `/_edit/...` address arrives at the same watcher.
  - The File Manager `editItem` pushes `/_edit/<path>` with the locale in the query.
  - The Edit button of `PageRedirect.vue` pushes `/_edit/<path>`.
  - The Suggest Edits and Continue Suggestion button in `PageHeader.vue` calls `suggestEdits`, which calls `pageSuggest`.
  - Change 11 D17 makes `pageEdit` call `pageSuggest` for a reader with `isManaged && !canPublish`. So the edit address opens suggest mode for a non-publisher.
- **Entries that do not open the editor.** The page properties panel edits the store without an editor. A version restore in `PageHistoryOverlay.vue` is a plain `PATCH`. The new-page route `/_create` calls no `pageEdit`. No keyboard shortcut opens the editor: the only global key handler found, in `HeaderNav.vue`, opens the search row.
- **The dialog host.** `dialog({ component, componentProps })` in `frontend/src/composables/dialog.js` returns a chain with `onOk`, `onCancel`, and `onDismiss`. A dialog component uses `useDialogComponent()` and `dialogComponentEmits`, as `SuggestionGuestDialog.vue` does. A store action can import `dialog`, since `PageHeader.vue` is not the only caller.
- **`pageSuggest` patches the store before the editor opens.** It writes `content` and `hasOpenSuggestion` with `$patch` and only then marks the editor active. The comment on `leaveEditorForHome` in `HeaderNav.vue` explains the hazard: the page view draws the store, so a suggestion text left in the store looks like the page. The gate must run before that `$patch`.
- **The review screen** is `/_inbox/review/:submissionId`. `reviewSubmission` in `PageHeader.vue` pushes it with `query: { from: 'page' }`, which sends the reviewer back to the page after the review.
- **The browser buffer** (`dev/specs/drafts.md` section 11, implemented) offers a restore once the editor is ready, keyed per user, site, mode, and page. The warning runs before the editor opens, so the restore prompt follows it. Going back writes nothing, since the buffer writes only while the editor is active.
- **No upstream drafts feature exists yet.** Only phase 1 of `dev/specs/drafts.md` is implemented. No `pageDrafts` table, no `features.drafts` switch.
- **The old fork.** `client/components/editor/editor-modal-drafts.vue` at commit `4f874bfb` in `../wiki` showed the drafts of a page before the editor opened. This change reads the old file for its flow only and copies no code.
- The working tree held only untracked change folders on 2026-12-08. No uncommitted code overlaps these files.

## Goals / Non-Goals

**Goals:**

- A person who opens the editor on a page with open suggestions sees them first and picks an action.
- Every way into the editor meets the same gate.
- The warning reveals no suggestion that the person cannot already see.
- No backend code, no stored shape, no new permission.

**Non-Goals:** the items in proposal.md section Non-goals.

## Decisions

### D1. No new data path

The gate reads `pageStore.pendingSubmissions` and `pageStore.hasOpenSuggestion`, which `applyViewerState` fills from the page payload. It calls no endpoint. The brief asked for an existing payload field before a new route, and the fields exist.

The existing route `GET /sites/:siteId/pages/:pageId/submissions` lists the same suggestions for a reviewer. It is not used. It adds a request, and it does not cover an author.

Alternative rejected: a count on the payload for every writer. It tells a person who is not a reviewer that a suggestion exists. See D3.

### D2. Where the gate sits

One store method, `pageOpenSuggestionsGate(mode)`, in `frontend/src/stores/page.js`. It takes `mode` as `'edit'` or `'suggest'`. It returns a promise of a decision, and it throws a coded `Error` for a decision that leaves the editor closed.

- In `pageEdit`, the gate runs after the load and after the edit lock refusal, and before `editorStore.$patch({ isActive: true, mode: 'edit' })`. Change 11 makes `pageEdit` hand a non-publisher to `pageSuggest`. That branch returns before this gate, and `pageSuggest` runs its own, so no entry meets the dialog twice.
- In `pageSuggest`, the gate runs after the `canSubmit` answer and the edit lock refusal, and before the `$patch` of `content`. This order keeps a suggestion text out of the store after a "Go back" (see Context).
- Decisions the gate returns or throws:

| Decision | Source | What the caller does |
| --- | --- | --- |
| `proceed` | no entry, or the proceed action | The caller opens the editor as before |
| `continue` | "Continue Suggestion" | `pageEdit` calls `pageSuggest` with `{ skipGate: true }` and returns. `pageSuggest` treats it as `proceed` |
| `review` | "Review" | The gate pushes the review route, then throws `ERR_OPEN_SUGGESTIONS_LEFT` |
| `back` | "Go back", Escape, or a click outside | The gate throws `ERR_OPEN_SUGGESTIONS_BACK` |

- `pageSuggest` gains an options object `{ skipGate = false }`. Nothing else calls it with the option.
- No gate in `PageHeader.vue`, `Index.vue`, the File Manager, or `PageRedirect.vue`. Each of them ends in `pageEdit` or `pageSuggest`, so a new entry point meets the gate with no further work.

Alternative rejected: a gate in the Edit button and in `suggestEdits`. It misses the edit address, the File Manager, and the redirection page.

### D3. Who sees which entries

The entry list is a store getter `openSuggestionEntries`. It reads only the two payload fields and the signed-in user id.

1. Each item of `pendingSubmissions` becomes an entry with `id`, `authorName`, `isGuest`, `createdAt`, `isStale`, and `isOwn`. `isOwn` is true for a signed-in person whose id equals `author.id`.
2. If `hasOpenSuggestion` is true and no entry has `isOwn`, the getter adds one entry with `isOwn: true`, no `id`, and no date. It goes first.
3. A guest gets `pendingSubmissions: []` and `hasOpenSuggestion: false` from the server, so a guest gets no entry.

The existing test behind each entry:

| Entry | Existing test | Where it runs |
| --- | --- | --- |
| A suggestion of another person | `canReviewPage`: an enabled approval rule covers the page and the person is in a reviewer group or holds `review:pages` on it. On a managed page, also a manager or `manage:pages` (change 11) | `pageViewerState` in `backend/models/approvals.ts`, called by the page `GET` |
| The same entry, for a page that the person cannot read | `read:pages` on the page through `getPage` and `mayOnPage`, and the publish rule for a page that is not live (`unpublishedFor`) | the page `GET`, before `pageViewerState` runs |
| The person's own suggestion | a signed-in account, a matching submit rule, and a stored row for that account and page. On a managed page after change 11, the account and the stored row | `pageViewerState` |

The gate adds no test of its own. A person who is not a reviewer and has no suggestion gets an empty list, so the gate answers `proceed` at once. This is the default for the first open question: it follows the code, not the brief, which names a `write:pages` holder with a matching rule as a reader of the list.

Scope decision, answered on 2026-12-09: the warning appears on managed pages only. The gate answers `proceed` at once for a page whose `pageStore.isManaged` is false (change 11). The data and the disclosure risk are the same as before. Only the condition is new. An ordinary page with open suggestions opens the editor with no dialog.

### D4. The gate answers `proceed` with no dialog when

- the page is not managed, or
- the entry list is empty, or
- the mode is `'suggest'` and every entry has `isOwn`. The button already reads "Continue Suggestion", so the person knows.

In every other case the dialog opens. In `'edit'` mode, an own entry alone opens the dialog. The person is about to edit the live page while a suggestion of theirs waits.

### D5. The dialog

A new component `frontend/src/components/OpenSuggestionsDialog.vue`, opened with `dialog({ component, componentProps })` from the store. Props: `entries`, `mode`, `canContinue`, and `canReviewEntries`.

- The structure copies `SuggestionGuestDialog.vue`: `w-dialog`, `w-card`, a `card-header` with an icon, a `w-list` in a scrolling `w-card-section`, and `w-card-actions` at the bottom. The list has `max-height` set with a Tailwind class and `overflow-y-auto`, so a long list scrolls on a phone.
- The body text is `editor.openSuggestions.bodyEdit` for mode `'edit'` and `editor.openSuggestions.bodySuggest` for mode `'suggest'`.
- Each entry is a `w-item`:
  - The title is `entry.authorName`, or `inbox.reviewUnknownAuthor` for an empty name. A guest also shows a `w-badge` with `inbox.reviewGuest`. An own entry shows `editor.openSuggestions.own` with `editor.openSuggestions.ownHint` as the caption.
  - The caption is the date, from `userStore.formatDateTime(t, createdAt)`. This is what `humanizeDate` does in `PageHeader.vue`. An own entry with no date shows the hint only.
  - A stale entry shows the `inbox.reviewStale` badge on its far side. On a phone-width screen the badge sits next to the title instead, so the name and the date keep their width.
  - An entry with an `id` that is not the person's own shows a flat "Review" button, label `editor.openSuggestions.review`, with a named handler `reviewEntry(entry)`. It emits `ok` with `{ action: 'review', submissionId }`.
- The actions row, from left to right:
  - "Go back" (`editor.openSuggestions.back`), `flat`, with `onDialogCancel`.
  - "Continue Suggestion" (`common.actions.continueSuggestion`). It shows for a true `canContinue` and an own entry. It emits `{ action: 'continue' }`.
  - The proceed button. In mode `'edit'` it reads `editor.openSuggestions.editAnyway`. In mode `'suggest'` it reads `editor.openSuggestions.suggestAnyway`, and an own entry in suggest mode makes it read `common.actions.continueSuggestion` instead, with no second button. It emits `{ action: 'proceed' }`.
- `canContinue` is `pageStore.canSuggestEdits` at the time of the gate. After change 11, that value already follows the page switch `allowContributions` and the managed rules, so a closed page offers no "Continue Suggestion".
- The mode `'edit'` is reached only by a person who already passed the server and store rules for edit mode. So "Edit the live page anyway" needs no extra test and is not shown in mode `'suggest'`. Publishers only reach edit mode on a managed page, since change 11 routes everybody else to suggest mode.
- Every handler is a named function. No inline statement pair appears in a template attribute, as `CLAUDE.md` section Conventions requires.
- Styling uses only existing components and Tailwind palette classes with their dark twins, as `PageHeader.vue` does for the review menu: `text-deep-orange-9` for the file icon. No new stylesheet rule and no `.w-dark-surface` twin is needed.

### D6. How the callers handle the outcome

- `frontend/src/pages/Index.vue`, in the `/_edit` catch block:
  - `ERR_OPEN_SUGGESTIONS_BACK`: close the editor, send no notification, and call `router.replace` to the page address. The address is `pageStore.editorExitPath`, which keeps the locale prefix of a page in another locale. This is the replace that the existing catch already makes, so the history holds no edit address.
  - `ERR_OPEN_SUGGESTIONS_LEFT`: close the editor and do nothing else. The gate has already opened the review screen.
  - Every other code keeps its current branch.
- `frontend/src/components/PageHeader.vue`, in `suggestEdits`: both codes end quietly, with no notification. The page view stays, since `suggestEdits` never left it. The `loading.hide()` after the try block still runs.
- The `/_edit` handler shows the loading overlay while `pageEdit` runs, and the dialog opens inside that call. The gate hides the overlay while the dialog is open and shows it again after a `proceed`. Assumption: `loading.hide()` and `loading.show()` nest as a counter or tolerate a repeat. The task reads `frontend/src/composables/loading.js` first.

### D7. Coexistence with the upstream drafts plan

`dev/specs/drafts.md` plans one shared server draft per page. Only phase 1 exists. No name collides: this change adds `OpenSuggestionsDialog`, `openSuggestionEntries`, `pageOpenSuggestionsGate`, and the keys `editor.openSuggestions.*`. The plan uses `pageDrafts`, `features.drafts`, and `drafts.mayPublish`. Change 11 also avoids them.

When the drafts plan lands, its section 8.1 says Edit always opens the draft. The gate then still sits before `pageEdit` opens the editor. A draft by another person becomes one more kind of entry in the same getter, with its own "Open the draft" action. Section 8.3 keeps suggestions as they are, so the entries of this change stay valid. This change adds no refusal that the drafts plan describes and writes nothing about drafts in `dev/specs/drafts.md`.

### D8. No backend change

No file under `backend/` except `backend/locales/en.json` changes. No schema edit, so no migration and no `db-generate` run. No route, so no `config.scope` and no `No route-level permissions:` comment. No audit action, notification, or webhook. A new permission name is not needed.

Rollback: `git revert` of the commit. Nothing is stored, so nothing stays behind.

### Files by workspace

- frontend:
  - `src/stores/page.js`: the getter, `pageOpenSuggestionsGate`, and the call sites in `pageEdit` and `pageSuggest`
  - `src/components/OpenSuggestionsDialog.vue` (new)
  - `src/pages/Index.vue`: the catch block of the `/_edit` branch
  - `src/components/PageHeader.vue`: the catch block of `suggestEdits`
- backend: `locales/en.json` only.
- docs: no rule file covers suggestions today. Change 11 adds `.claude/rules/managed-pages.md` (working rule D). If it exists at apply time, add one bullet there. The bullet names the gate, its two call sites, and the rule that the list is the payload and nothing more. Otherwise skip the bullet and say so in the delivery notes.

### Locale keys

In `backend/locales/en.json`, in the `editor` block next to `editor.editLocked`:

| Key | English string |
| --- | --- |
| `editor.openSuggestions.title` | `This page has open suggestions` |
| `editor.openSuggestions.bodyEdit` | `These suggestions wait for review. A change that you save to the live page can make a suggestion out of date.` |
| `editor.openSuggestions.bodySuggest` | `These suggestions wait for review on this page. Review one, or write your own suggestion.` |
| `editor.openSuggestions.own` | `Your suggestion` |
| `editor.openSuggestions.ownHint` | `You wrote it. It waits for a reviewer.` |
| `editor.openSuggestions.review` | `Review` |
| `editor.openSuggestions.back` | `Go back` |
| `editor.openSuggestions.editAnyway` | `Edit the live page anyway` |
| `editor.openSuggestions.suggestAnyway` | `Write my own suggestion` |

Reused keys: `common.actions.continueSuggestion` ("Continue Suggestion"), `inbox.reviewUnknownAuthor`, `inbox.reviewStale`, and `inbox.reviewGuest`.

## Risks / Trade-offs

- [The list is as old as the page load] → A suggestion sent after the load does not appear. The reviewer still sees the new entry in the header menu after the next load. The user accepted this on 2026-12-09.
- [A second dialog for a reviewer who edits often] → A reviewer sees the dialog on each entry while suggestions wait. The one-click "Edit the live page anyway" keeps the cost low. A per-session "do not ask again" is not added, since the old fork had none.
- [A store action opens a dialog] → The store gains a UI import. `pageSuggest` and `pageEdit` already push routes from the store. The alternative, a gate in each caller, misses entries.
- [`/_edit` replaced by the page address on "Go back"] → The history keeps the page view twice. This matches the existing error path.
- [Change 11 renames a field] → The names `viewer.canPublish`, `canSuggestEdits`, and the `pageSuggest` handoff come from change 11. The type check cannot see them in the frontend, so the build and the throwaway run catch a rename.

## Migration Plan

None. No stored shape changes. Rollback is `git revert`.

## Verification

The check set plus a throwaway instance, under working rule C. The dialog is new UI, and the gate sits on a flow with real state. The run follows `.claude/skills/throwaway-instance/SKILL.md` in the dev container with Node.js 26. It scripts the API for setup and uses a headless browser for the dialog. It exercises:

1. As the admin: create two pages, `managed` and `ordinary`. Make `managed` managed by `reviewer` through `PUT …/managers` (change 11). Create an approval rule that covers both pages, and a group `Reviewers` that is its reviewer group. Add the users `reviewer` and `author` to the right groups. Give the group of `author` the submit side of the rule. Give both users `read:pages` and `write:pages` on the page.
2. As `author`: `PUT /sites/:siteId/pages/:pageId/suggestions/self` with new content, on each of the two pages. Expect 200.
3. As `reviewer`: `GET /sites/:siteId/pages/:pageId`. Expect `viewer.pendingSubmissions` with one entry that has the author name, for the page `managed`.
4. In the browser as `reviewer`: open the page and click Edit. Expect the dialog with one entry. Pick "Go back". Expect the page view and no edit address in the URL. Click Edit again and pick "Edit the live page anyway". Expect the editor. Open the page `ordinary` and click Edit. Expect the editor at once and no dialog.
5. As `reviewer`: open the edit address directly. Expect the dialog before the editor. Open the File Manager edit action for the page. Expect the same dialog.
6. As `reviewer`: pick "Review". Expect the review screen for that suggestion.
7. In the browser as `author`: open the page. Expect the button "Continue Suggestion" and no dialog on click. Add a second user `writer` with `write:pages` who is in no reviewer group. As `writer`, click Edit. Expect no dialog.
8. Take three screenshots in the light and the dark theme: the dialog with one entry, the dialog with a stale entry and a guest entry, and the dialog on a phone-width window. Read each screenshot.

Then tear down: kill the instance by its PID, drop the scratch database, and delete `config.test.yml` and `data-test/`.

## Open Questions

- Answered on 2026-12-09: the scope. The warning appears on managed pages only (D3).
- Answered on 2026-12-09: a person who edits directly but is no reviewer or manager. That person sees nothing and gets no count (D3).
- Answered on 2026-12-09: a withdraw action in the dialog. None. Withdraw stays in the page header (change 11).
- Answered on 2026-12-09: the freshness of the lists. They come from the page load, with no re-read at the gate (D1).
- Brief versus code: the brief lets a `write:pages` holder with a matching approval rule see every suggestion. The code lists them for reviewers only. Default applied: follow the code (D3). The alternative needs a new list for writers and reveals suggestions to people who cannot see them today.
- A date for the author's own entry. Default applied: none (Context). The alternative adds `viewer.ownSuggestionAt` to the page payload and its schema, which is a backend change.
