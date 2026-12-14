# Tasks

Run every command from the repository root unless the command says `cd`. The working tree held only the untracked changes 08, 09, and 10 on 2026-12-08, so no uncommitted work overlaps these files. No code of this change exists yet. Change 14 is not conditional, so it has no data gate.

Each group from 2 to 4 ends with a lint or a build that proves the group alone. Group 5 runs the full local check set. Group 6 is the throwaway instance test. A check whose tool is missing is advisory. A check whose target does not exist is skipped. Neither counts as passed.

Assumption: the defaults in design.md section Open Questions stand, so the change adds no migration. If the user picks the migration, add the `db-generate -- --custom` step and a step that reads the SQL before group 5, and run `schema-migration` instead of skipping it.

## 1. Decisions

- [x] 1.1 The user confirms or changes the defaults in design.md section Open Questions. Fold each answer into proposal.md, the spec, design.md, and this file with the openspec-update-change skill. Verify with `openspec validate 14-add-loading-animation-setting`, which exits 0.

## 2. Backend

- [x] 2.1 In `backend/api/schemas/site.ts`, add `loadingAnimation`, `loadingColor`, and `loadingSpeed` to the `theme` properties as design.md D6 says, each with a description. Verify with `cd backend && npm run typecheck`, which exits 0.
- [x] 2.2 In `backend/models/sites.ts`, add `loadingAnimation: 'ring'`, `loadingColor: ''`, and `loadingSpeed: 100` to both default theme blocks. Verify with `grep -n "loadingAnimation" backend/models/sites.ts`, which prints two lines.
- [x] 2.3 In `backend/locales/en.json`, add the keys and strings of design.md D7 next to `admin.theme.pageTransitionsHint`. Verify with `node -e 'JSON.parse(require("fs").readFileSync("backend/locales/en.json","utf8"))'`, which exits 0 with no output.
- [x] 2.4 Confirm that `backend/api/sites.ts` needs no edit: `grep -n "manage:theme" backend/api/sites.ts` still prints the route permission, and `PUT /sites/:siteId` still refuses a `theme` key. Verify with `cd backend && npx oxlint`, which exits 0.

## 3. The component and the two indicators

- [x] 3.1 Create `frontend/src/components/shared/WLoadingAnimation.vue` with the 12 presets of design.md D1, the color rule of D4, and the speed and reduced-motion rules of D5. Register it in `frontend/src/components/shared/index.js`. Verify with `cd frontend && npx oxlint`, which exits 0.
- [x] 3.2 In `frontend/src/stores/site.js`, add the three defaults to the `theme` block. Verify with `cd frontend && npx oxlint`, which exits 0.
- [x] 3.3 In `frontend/src/components/HeaderNav.vue`, replace the `w-spinner` in the `syncing` transition with `w-loading-animation` fed from `siteStore.theme`. Keep the `v-show` and the `text-accent` class. In `frontend/src/components/shared/WLoadingOverlay.vue`, do the same and keep `text-white`. Leave `AdminLayout.vue` and `LoadingGeneric.vue` alone. Verify with `cd frontend && npm run build`, which exits 0.

## 4. Admin screen and documentation

- [x] 4.1 In `frontend/src/pages/AdminTheme.vue`, add the card of design.md D6 with the preset picker, the color control with an Automatic option, the speed range, the two-backdrop preview, and a reset link. Add the three keys to `defaultConfig()` and to `patchTheme`. Put no two statements in one template attribute. Verify with `cd frontend && npm run build`, which exits 0.
- [x] 4.2 In `frontend/CLAUDE.md`, add the bullet of design.md D8. Verify with `grep -n "WLoadingAnimation" frontend/CLAUDE.md`, which prints at least one line.
- [x] 4.3 Read the card against the spec requirements Administrator chooses the animation and The preview shows the draft. Check the caller without `manage:theme` and a site that never saved the keys. Record any gap as a fix in this group.

## 5. Local check set

- [x] 5.1 ts-typecheck: `cd backend && npm run typecheck`. Expected: exit 0 and no error line after the tsc banner.
- [x] 5.2 oxlint-backend: `cd backend && npx oxlint`. Expected: exit 0.
- [x] 5.3 oxlint-frontend: `cd frontend && npx oxlint`. Expected: exit 0.
- [x] 5.4 oxfmt-check: from the root, run `git diff --name-only --diff-filter=d HEAD -- '*.ts' '*.js' '*.mjs' '*.vue'` and `git ls-files --others --exclude-standard -- '*.ts' '*.js' '*.mjs' '*.vue'`, then `backend/node_modules/.bin/oxfmt --check <those files>`. Expected: exit 0. Skip the check if both commands print nothing. Never pass an untouched file.
- [x] 5.5 frontend-build: `cd frontend && npm run build`. Expected: exit 0.
- [x] 5.6 blocks-build: skipped. The change touches nothing under `blocks/`.
- [x] 5.7 schema-migration: skipped under the default, because `git diff --name-only HEAD -- backend/db/schema.ts` prints nothing.
- [x] 5.8 locale-json: `node -e 'JSON.parse(require("fs").readFileSync("backend/locales/en.json","utf8"))'`. Expected: exit 0 and no output.
- [x] 5.9 secret-scan: `git grep -nE 'AKIA[0-9A-Z]{16}|BEGIN [A-Z ]*PRIVATE KEY' -- ':!package-lock.json'`. Expected: no output and exit 1.
- [x] 5.10 untracked-config: `git ls-files config.yml config.test.yml data-test build.json`. Expected: no output.
- [x] 5.11 openspec-validate: `openspec validate --all`. Expected: exit 0.

## 6. Throwaway instance test

This test runs in the dev container, because it needs Node.js 26. It is not user-run. It follows the `throwaway-instance` skill and never touches the dev instance or its database.

- [x] 6.1 Boot: copy `config.yml` to `config.test.yml` with `port: 3010`, `db.db: wikitest`, and `dataPath: ./data-test`. Create the database `wikitest`. Build the frontend with `cd frontend && npm run build`. Start with `CONFIG_FILE=config.test.yml node --no-experimental-webstorage backend` from the root. Verify that `curl -s -o /dev/null -w '%{http_code}' http://localhost:3010/` prints 200 after the setup finishes.
- [x] 6.2 Check the stored shape: read the theme of the fresh site and confirm the three keys read `ring`, empty, and 100. Then confirm an API call with `loadingAnimation` set to `nope` and one with `loadingSpeed` set to 300 each return 400.
- [x] 6.3 Check the permission: a token holding `manage:sites` without `manage:theme` gets 403 from `PUT /sites/<id>/theme`. A caller with `manage:theme` gets 200.
- [x] 6.4 Check each of the 12 presets: set the preset by API, open the Theme card, and screenshot the preview in light and dark mode. Check the header indicator and the overlay of a page save with a screenshot each. Check one fixed color and the speed 50 and 200.
- [x] 6.5 Check reduced motion: emulate `prefers-reduced-motion: reduce` and confirm every preset still moves and no cycle runs faster than 2s. Turn on the profile Reduce Motion setting and repeat for one preset.
- [x] 6.6 Check that the progress bar, a button spinner, and the admin header spinner still show the ring after a non-default preset is set.
- [x] 6.7 Teardown: stop the server, drop the database `wikitest`, and delete `config.test.yml` and `data-test`. Verify with `git status --short`, which lists none of the three, and with `git ls-files config.test.yml data-test`, which prints nothing.

Result on 2026-12-14: 6.1 to 6.6 passed on a throwaway instance on port 3010 with Node.js 26.15.0 and the scratch database `wikitest`. The site was a seeded site with unrelated test data from the changes 10 to 13. Nobody had changed its theme before this test.

- 6.2: the anonymous bootstrap and the stored row held `ring`, an empty color, and 100. The stored row already held the three keys. The presets `nope`, the speeds 300 and 49, and the color `red` each returned 400, and the stored row stayed the same.
- 6.3: an account with `manage:sites` and without `manage:theme` got 403. An account with `manage:theme` got 200, `radar` was stored, and the other theme keys stayed the same. The general update returned 200 with a `theme` key, because its body schema drops the key, and nothing was stored.
- 6.4: all 12 presets showed in the card preview and in the header in light and dark mode. A held navigation showed `orbit` in the header. A real page save showed `orbit` in white in the overlay. `#E91E63` showed in the header and in the overlay. A new accent changed the automatic color. The durations at 50 and 200 were twice and half the durations at 100 for every preset. The measured period of `ring` was 1400 ms, 703 ms, and 353 ms.
- 6.5: under `prefers-reduced-motion: reduce`, every preset at 50, 100, and 200 had no duration below 2s and kept moving. The measured period of `ring` at 200 was 1995 ms. The profile setting Reduce Motion gave `orbit` at 200 a measured period of 2000 ms.
- 6.6: with `orbit` and a fixed color set, the progress bar stayed the plain bar. The Apply button showed the `WSpinner` ring. The admin header showed the `WSpinner` ring in the accent color.
- No test found a defect, so no code changed.

## 7. Delivery

- [x] 7.1 Re-run group 5 on the final tree. Every check passes or is marked skipped or advisory.
  Result on 2026-12-14: ts-typecheck, oxlint-backend, oxlint-frontend, frontend-build, locale-json, untracked-config, and openspec-validate passed. oxfmt-check, blocks-build, and schema-migration were skipped, because the final diff holds only Markdown files. secret-scan printed one line, the upstream locale string `tools.certificate.privateKeyHint`, which holds no key.
- [x] 7.2 user-run: `git push origin feat/greensight-visual`. Expected: the push succeeds. The agent prepares the command and the user runs it after every local check passes.
  On 2026-12-14 the user pushed the branch and asked for the archive.
