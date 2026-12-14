## Why

In the Wiki.js 2 fork, an administrator picks the animation shown while a page loads and while a page saves. The old fork offered 20 spinner presets, a color, and a speed, with a live preview under Admin > Theme. One setting covered the load indicator and the save dialog. Wiki.js 3 has one fixed spinner. Management decided on 2026-12-08 that the new wiki needs every feature of the old wiki.

This change is not conditional. The management decision replaces any data gate, so it has no `user-run:` gate task.

## What Changes

- Admin > Theme gets a card "Loading and Saving Animation" with a preset picker, a color, a speed, and a live preview.
- The change ships 12 CSS-only presets written in the repo. The default preset `ring` is the spinner every site shows today.
- The chosen animation replaces the spinner in two places: the page load indicator in the reader header, and the full-screen loading overlay that the page editor shows while a page saves.
- The color defaults to "automatic", which keeps today's colors. An administrator can pick a fixed color instead.
- The speed is a percentage of each preset's own pace. 100 is the default.
- The setting is stored per site, inside the site theme, as three keys: `loadingAnimation`, `loadingColor`, and `loadingSpeed`.
- Every preset obeys the operating system setting `prefers-reduced-motion` and the reader's own Reduce Motion setting. It slows down and never stops.

## Capabilities

### New Capabilities

- `site-loading-animation`: the animation a site shows for page loads and saves, the admin controls and preview, the stored shape, and the behavior for an earlier installation and for a caller without `manage:theme`.

### Modified Capabilities

None. No capability under `openspec/specs/` covers the theme or loading indicators.

## Impact

- Workspaces touched: `backend` and `frontend`. `blocks` is untouched, so `blocks-build` is skipped.
- Backend: the theme part of the site schema accepts and returns three keys, and the two default theme blocks in the site model carry them.
- Frontend: one new shared component, the header indicator, the loading overlay, the site store, and the Admin > Theme screen.
- Rule file and design: no rule file under `.claude/rules/` covers the theme and no design under `dev/specs/` covers it. The durable facts go into `frontend/CLAUDE.md` (working rule D).
- Stored shape: the change adds keys to the `theme` object in the `config` JSONB column of `sites`. A committed version can hold that object, so the question is whether a migration is needed. The proposal adds none, because every reader of the keys has a default and an absent key reads as today's look. See design.md D2 and the first open question.
- Permissions: the existing global permission `manage:theme` guards the write through `PUT /sites/:siteId/theme`. The theme is public and has no read route of its own, so the keys are served to every reader with the site. No new permission is added.
- Locale keys, all in `backend/locales/en.json`: `admin.theme.loadingAnimation`, `admin.theme.loadingAnimationHint`, `admin.theme.loadingPreset`, `admin.theme.loadingColor`, `admin.theme.loadingColorAuto`, `admin.theme.loadingSpeed`, `admin.theme.loadingSpeedHint`, `admin.theme.loadingPreview`, and the 12 labels `admin.theme.loadingPreset.<key>`. Design.md D7 lists the strings.
- New dependency: none. The presets are CSS written in the repo. The old fork used the Vue 2 package `epic-spinners`, which does not work with Vue 3.
- No secret appears in an API response, a log line, or a tracked file that this change produces.
- Verification tier: the check set plus a throwaway instance. The presets are new markup that meets stylesheets written elsewhere (the header, the overlay, the dark mode rules), and a save shows the overlay with real state. See working rule C.

## Non-goals

- No instance-wide setting. The theme is per site and so is this setting.
- No new global permission and no new permission name.
- No change to the progress bar along the top edge. It keeps its own switch.
- No change to the small spinners inside buttons, tables, dialogs, side panels, and the admin header. They stay the fixed ring.
- No upload of a custom animation, no image or GIF, and no per-user choice.
- No new npm dependency and no port of `epic-spinners`.
- No change to the login screen or to the wording of the overlay messages.
- No migration of the Wiki.js 2 values. That belongs to the sibling repository `greensight-wiki`.

## Open Questions

- Migration or not. Default applied: no migration. The site store and the Theme screen already hold defaults and spread the stored theme over them, so an absent key reads as today's look, and the keys reach the stored row on the first save. The alternative is a data migration like `20261128222212_theme-underline-links`, which writes the defaults into every stored site. It costs one custom migration and gives one stored shape from day one. Confirm.
- Preset count. Default applied: 12, not 20. See design.md D1. Matching all 20 costs about 8 more presets with a visual review of each. Confirm. Answered on 2026-12-08: the user confirmed 12 presets.
- Scope of the overlay. Default applied: the setting replaces the spinner in the whole full-screen overlay, which also shows for login, the welcome screen, and navigation edits. The old fork did the same for its save dialog. The alternative is to cover the save of a page only. Confirm. Answered on 2026-12-08: the user confirmed the whole overlay and the header indicator.
- Contrast of a fixed color. Default applied: no automatic contrast fix. The preview shows the spinner on the overlay backdrop and on the header color so the administrator sees both. Confirm.
- Admin area. Default applied: the admin header spinner stays fixed, and the overlay follows the host site setting even inside the admin area. Confirm.
- Old preset keys. Eight of the 20 old keys ship in no form here. The mapping of old stored values belongs to `greensight-wiki`. That repository must decide what an old value like `fingerprint` becomes. This repository stores only the 12 keys of design.md D1.
- Is the setting per site or for the whole installation? Answered on 2026-12-08: per site, with the other theme keys.
