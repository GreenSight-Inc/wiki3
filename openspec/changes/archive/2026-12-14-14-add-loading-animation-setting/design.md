## Context

See proposal.md section Why for the motivation. Every name below was checked against the working copy on 2026-12-08, on top of upstream 3.8.1 (merge commit `807d5065`). The working tree holds only the untracked changes 08, 09, and 10, so no uncommitted work overlaps these files.

- **Old fork.** One setting stored three values in the theming config: `loadingAnimation` (default `atom`), `loadingColor` (default `#1976d2`), and `loadingSpeed` (default 1000). A registry mapped 20 `epic-spinners` keys to components. The header and the save dialog read it. The package does not work with Vue 3.
- **Theme is per site.** `PUT /sites/:siteId/theme` in `backend/api/sites.ts` takes `manage:theme` alone and merges the body onto the stored theme. It has no `GET`, because the theme is served with the site. The schema is `Site#/properties/theme` in `backend/api/schemas/site.ts`. The theme object has no `additionalProperties` flag, so a new key needs a schema entry.
- **Today's indicators.**
  - The page load indicator is `<w-spinner v-show="commonStore.routerLoading" size="20px" class="text-accent" />` in `frontend/src/components/HeaderNav.vue`. `App.vue` sets `routerLoading` in the router hooks. `frontend/src/layouts/AdminLayout.vue` has a twin for the admin header.
  - The save indicator is the full-screen `frontend/src/components/shared/WLoadingOverlay.vue`. `PageHeader.vue` `saveChangesCommit` calls `loading.show()` and `loading.hide()`. The overlay has a white `w-spinner` of 32px on a `bg-black/75` backdrop. Login, the welcome screen, navigation edits, and others use the same overlay, through `frontend/src/composables/loading.js`.
  - `PageProgressBar.vue` has its own switch `showPageProgress`. `LoadingGeneric.vue` has its own spinner. `WSpinner.vue` is used in about 47 places.
- **Defaults precedent.** `frontend/src/stores/site.js` holds a `theme` default block. `applySiteInfo` spreads the served theme over it. `AdminTheme.vue` `defaultConfig()` holds a second block, and `load()` merges the response into it with `toMerged`. Two earlier theme settings used a data migration: `20261017023116_theme-animations` and `20261128222212_theme-underline-links`. `frontend/CLAUDE.md` says a feature flag needs no migration when absence can mean the default. That rule names `features.*`, not the theme.
- **Reduced motion.** `WSpinner.vue` slows to 2s under `@media (prefers-reduced-motion: reduce)` and has a twin under `.body--reduce-motion`. `css/_animation.scss` explains that spinners slow and never stop.
- **Dark mode.** The class is `body--dark`. The overlay backdrop is `bg-black/75` in both themes.
- **Accessible colors.** `App.vue` writes `--q-primary`, `--q-accent` and `--color-*` variables through `userStore.getAccessibleColor`. The header spinner reads the accent through the `text-accent` class.

## Goals / Non-Goals

**Goals:**

- One setting per site that replaces the header load indicator and the save overlay spinner.
- A site that never saved the setting looks exactly as it does today.
- No new dependency and no new permission.

**Non-Goals:** the items in proposal.md section Non-goals.

## Decisions

### D1. Presets: 12 CSS-only presets written in the repo

The presets are CSS animations on a few plain elements. No package and no image. The old package is Vue 2 only, and each preset is about 15 lines of CSS.

The change ships 12, not 20. Reason: the 12 give a real choice of shapes (rings, dots, squares, orbits, bars of light) at a reviewable size, and each needs a visual check in light and dark mode. The user confirms the count (open question). The 12 reuse the old keys where the shape exists, so the migration in `greensight-wiki` maps most old values to the same name:

| Key | Shape |
| --- | --- |
| `ring` | One rotating arc. The current spinner and the default |
| `atom` | Three tilted ellipses around a core |
| `orbit` | A dot circling a ring |
| `radar` | A sweeping wedge in a circle |
| `half-circle` | Two counter-rotating half rings |
| `hollow-dots` | Three dots that grow and shrink in turn |
| `scaling-squares` | A grid of squares that scale in a wave |
| `swapping-squares` | Four squares that swap places |
| `fulfilling-square` | A square that fills from a rotating frame |
| `semipolar` | Concentric half rings with a lag |
| `flower` | Petal dots that scale around a center |
| `trinity-rings` | Three rings rotating on different axes |

Assumption: the shapes are close to the old ones, not pixel copies. The old package is the source of the names only.

### D2. Scope and stored shape: per site, in the theme, no migration

The values live in the site theme, under the `config` JSONB column of `sites`:

- `theme.loadingAnimation`: one of the 12 keys. Default `ring`.
- `theme.loadingColor`: a six-digit hex color, or the empty string for automatic. Default `''`.
- `theme.loadingSpeed`: an integer from 50 to 200, a percentage of the preset's own pace. Default 100.

Reason for per site: the theme is per site, `manage:theme` is per site, and one wiki can host sites with different looks. An instance-wide switch needs a new storage place and a new permission story.

Reason for no migration: every reader has a default. The site store spreads the served theme over its defaults, so an absent key reads as `ring`, automatic, 100, which is today's look. The Theme screen merges the response into `defaultConfig()`, so it shows the same. The three keys reach the stored row on the first save of the Theme screen, which sends the whole patch. No reader lacks a default, so no fallback for an old format exists, because there is no old format. The two earlier theme migrations wrote the defaults into every stored site. That is the alternative. It costs one custom migration (`cd backend && npm run db-generate -- --custom --name=theme-loading-animation`, with the dev server stopped) and gives a stored row that always holds the keys. The code as built takes no migration, as section Open Questions records.

The default theme blocks in `backend/models/sites.ts` gain the three keys, so a new site stores explicit values. One block is in `createSite`, and the other is in `init` for the first site of a new installation. The change touches no table, so the schema-migration check is skipped under the no-migration default.

Rollback: `git revert` of the commit. The three keys stay in the JSONB of sites that saved them. A later version ignores them, and the schema has no `additionalProperties` check on read, so nothing fails. No reverse migration is needed.

### D3. What the setting covers

Covered:

- The header load indicator in `HeaderNav.vue`.
- The full-screen overlay in `WLoadingOverlay.vue`. This is the save indicator, because `saveChangesCommit` uses it. The same overlay shows for login, the welcome screen, and navigation edits, so those follow the setting too. The old fork did the same for its one save dialog. Open question.

Fixed:

- The progress bar, which has its own switch.
- Every `w-spinner` inside a button, table, dialog, or side panel, and `LoadingGeneric.vue`.
- The admin header spinner in `AdminLayout.vue`. The admin area keeps fixed admin colors (`ADMIN_COLORS` in `App.vue`), so a site color choice does not belong there. The overlay inside the admin area follows the host site setting. Assumption: the host site is the site the app was loaded for, as `siteStore` holds it. Open question.

### D4. Color

Automatic keeps today's colors. The header uses the accent through its `text-accent` class, and the overlay uses white through `text-white`. A fixed color replaces both. The component takes a `color` prop of a CSS color or empty. A non-empty prop becomes an inline `color` on the root element. An empty prop sets no inline color, so the class at the call site decides. Today's classes stay on the two call sites, so automatic is today's look with no extra code.

Readability: the overlay backdrop is `bg-black/75` in light and dark mode, so a light or mid color reads there. The header color is set by the site, so a fixed color can clash with it. The preview shows both backgrounds so the administrator sees the clash before saving. No automatic contrast fix is applied (open question). Assumption: the old fork also let an administrator pick any color.

Dark mode: every preset draws only with `currentColor` and has no surface of its own. So the presets need no `body--dark` rule and no `.w-dark-surface` twin. The preview has two backdrops. The first is a `bg-black/75` box with the animation in `text-white`, as in the overlay. The second box has the draft header color as its background and the draft accent color as its text color, as in the header. Neither backdrop depends on `body--dark`.

### D5. Speed and reduced motion

The root rule of the component defines two custom properties. `--sp-base` is the length of one cycle at the speed 100, with a default of 1s. `--sp-dur` is `calc(var(--sp-base) * 100 / var(--sp-speed))`. The root gets `--sp-speed` from the `speed` prop as an inline style. A preset with another pace sets its own `--sp-base`. The presets `orbit`, `half-circle` and `hollow-dots` keep the default of 1s. Every animation of a preset uses `var(--sp-dur)` as its duration. A staggered delay is a fraction of `var(--sp-dur)`, so the speed moves the whole figure together.

Reduced motion follows `WSpinner.vue`. Two rules redefine `--sp-dur` as `max(calc(var(--sp-base) * 100 / var(--sp-speed)), 2s)`. The first rule is under `@media (prefers-reduced-motion: reduce)`. The second rule is under `.body--reduce-motion`, which the profile setting Reduce Motion puts on the body. The result is no cycle faster than 2s, never frozen, regardless of the stored speed. A preset whose cycle is already longer than 2s keeps its own pace. Each rule keeps its twin, as `css/_animation.scss` requires, because CSS cannot join the media query and the class in one rule. The shadow root of a block is not involved, since the component lives in the app.

### D6. Files by workspace

Backend:

- `backend/api/schemas/site.ts`: add `loadingAnimation` (string enum of the 12 keys), `loadingColor` (string, pattern `^(#[0-9a-fA-F]{6})?$`, max length 7), and `loadingSpeed` (integer, minimum 50, maximum 200) to the `theme` properties, each with a description.
- `backend/models/sites.ts`: add the three defaults to both default theme blocks. One block is in `createSite`, which every new site goes through. The other block is in `init`, which creates the first site of a new installation.
- `backend/api/sites.ts`: no change. The route already takes the body as `Site#/properties/theme`, with `manage:theme` in `config.permissions`. The general update `PUT /sites/:siteId` has no `theme` property in its body schema, so the validator drops a `theme` key and nothing is stored.
- `backend/locales/en.json`: the keys of D7.
- No new schema in `backend/api/schemas/` and no `config.scope`, because the route is an admin route.
- No module configuration is returned, so no masking applies.

Frontend:

- `frontend/src/components/shared/WLoadingAnimation.vue` (new): props `preset`, `size`, `color`, and `speed`. It renders one root `<span>` with the class `w-loading-animation--<preset>`. Inside it, the root holds the number of plain `<i>` parts that the preset needs, from none for `ring` to eight for `flower`. Each part gets its index as `--i`. Scoped styles hold the 12 presets and the two reduced-motion rules. A second, plain `<script>` block exports `LOADING_PRESETS`, the list of keys in the order of the picker. The component is registered in `frontend/src/components/shared/index.js`.
- `frontend/src/components/HeaderNav.vue`: replace the `w-spinner` inside the `syncing` transition with `w-loading-animation` of 20px, fed from `siteStore.theme`. Keep the `v-show` on `commonStore.routerLoading` and the `text-accent` class.
- `frontend/src/components/shared/WLoadingOverlay.vue`: replace the `w-spinner` with `w-loading-animation` of 32px, fed from the site store. Keep `class="text-white"` for the automatic color.
- `frontend/src/stores/site.js`: add the three defaults to the `theme` block.
- `frontend/src/pages/AdminTheme.vue`: add the card, the three defaults in `defaultConfig()`, and the three keys in `patchTheme` of the save. The save keeps using `API_CLIENT.put('sites/<id>/theme')`.
- `frontend/CLAUDE.md`: add the durable facts of D8.

The card holds these controls:

- A "Reset Defaults" button in the card header. It sets the three draft values back to `ring`, automatic, and 100.
- The preset picker. It is a `w-select` with the options built from `LOADING_PRESETS` and the label keys, as the code theme picker does.
- The color control. An "Automatic" button sets the empty string. A "Pick" button opens a `w-menu` with `w-color-picker`, the same pair as the theme colors.
- The speed control. It is a `w-slider` from 50 to 200 in steps of 10, with markers and a percent label.
- The preview. It shows the two backdrops of D4, fed from `state.config`. Each animation in the preview has a key that holds the preset, so a new pick restarts the animation.

The state: the Pinia site store holds the served theme. The overlay and the header read `siteStore.theme`. Events go through no bus.

### D7. Locale keys and English strings

| Key | English string |
| --- | --- |
| `admin.theme.loadingAnimation` | Loading and Saving Animation |
| `admin.theme.loadingAnimationHint` | The animation shown in the header while a page loads and on the screen while a page saves. |
| `admin.theme.loadingPreset` | Animation |
| `admin.theme.loadingColor` | Animation Color |
| `admin.theme.loadingColorAuto` | Automatic |
| `admin.theme.loadingSpeed` | Animation Speed |
| `admin.theme.loadingSpeedHint` | A percentage of the normal pace. Readers who ask for reduced motion always see a slow animation. |
| `admin.theme.loadingPreview` | Preview |
| `admin.theme.loadingPreset.ring` | Ring |
| `admin.theme.loadingPreset.atom` | Atom |
| `admin.theme.loadingPreset.orbit` | Orbit |
| `admin.theme.loadingPreset.radar` | Radar |
| `admin.theme.loadingPreset.half-circle` | Half Circle |
| `admin.theme.loadingPreset.hollow-dots` | Hollow Dots |
| `admin.theme.loadingPreset.scaling-squares` | Scaling Squares |
| `admin.theme.loadingPreset.swapping-squares` | Swapping Squares |
| `admin.theme.loadingPreset.fulfilling-square` | Fulfilling Square |
| `admin.theme.loadingPreset.semipolar` | Semipolar |
| `admin.theme.loadingPreset.flower` | Flower |
| `admin.theme.loadingPreset.trinity-rings` | Trinity Rings |

Place the keys next to `admin.theme.pageTransitionsHint`. The file is not fully sorted.

Check before apply: the key `admin.theme.loadingPreset` and the keys `admin.theme.loadingPreset.<key>` must not clash in the JSON reader. The file is a flat object with dotted names, so both are plain strings. If the i18n loader nests dotted names, rename the label keys to `admin.theme.loadingPresetRing` and so on.

### D8. Durable facts for working rule D

`frontend/CLAUDE.md` gets one bullet under Frontend patterns: the loading animation is a per-site theme setting with three keys, `WLoadingAnimation` is the only component that draws it, which indicators it covers and which stay fixed, and that a new preset needs its key in the schema enum, a label key, and a reduced-motion check. The subsystem has no rule file, so the bullet goes there.

### D9. Permissions

`manage:theme` is a global permission. The check lives on the route as `config.permissions: ['manage:theme']` in `backend/api/sites.ts`, and the change leaves it as it is. The general update `PUT /sites/:siteId` keeps refusing a `theme` key. The Theme screen is already gated on the same permission in the admin area. No permission is added.

### D10. Verification tier

The check set plus a throwaway instance, under working rule C. Reason: the presets are new markup that meets the header, the overlay, and the dark mode rules written elsewhere, and a save shows the overlay with real state. The throwaway test runs in the dev container because it needs Node.js 26. It is not user-run. It boots a scratch database, sets each of the 12 presets by API, and screenshots the header indicator and the overlay in light and dark mode, plus the Theme card with its preview. A forced slow load (a held route) keeps the indicator on screen for the shot. The instance and its database are removed at the end.

## Risks / Trade-offs

- A fixed color can clash with the site header color. The preview shows it. No automatic fix.
- Twelve presets are a smaller set than the old twenty. The names match where the shape exists.
- Without a migration, the Theme screen is the only thing that writes the keys to a stored site. Readers do not need them stored.

## Migration Plan

Under the default there is no migration. Deploy the commit. Every site reads `ring`, automatic, 100 until an administrator saves another choice. Rollback is `git revert`, as D2 says. If the user picks the migration alternative, add a custom data migration that writes the three defaults into each stored theme only where `loadingAnimation` is absent, as `20261128222212_theme-underline-links` does for its key, and add the db-generate and read-the-SQL tasks.

## Open Questions

- Migration or not. Default applied: none. Confirm. Answered on 2026-12-14: no migration, as built in commit `af55cfac`. The site store and `AdminTheme.vue` `defaultConfig()` hold the defaults for a stored site without the keys. `createSite` and `init` in `backend/models/sites.ts` write the three keys into every new site.
- Preset count. Default applied: 12. Confirm. Answered on 2026-12-08: the user confirmed 12 presets.
- Overlay scope. Default applied: the whole overlay, so login and other overlay uses follow the setting. Confirm. Answered on 2026-12-08: the user confirmed the whole overlay and the header indicator.
- Contrast of a fixed color. Default applied: preview only, no automatic fix. Confirm.
- Admin area. Default applied: the admin header spinner stays fixed, the overlay follows the host site. Confirm.
- Old values of the 8 dropped presets. A question for `greensight-wiki`, not for this repository.
- Is the setting per site or for the whole installation? Answered on 2026-12-08: per site, with the other theme keys.
