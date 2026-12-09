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

- [ ] 6.1 Boot: copy `config.yml` to `config.test.yml` with `port: 3010`, `db.db: wikitest`, and `dataPath: ./data-test`. Create the database `wikitest`. Build the frontend with `cd frontend && npm run build`. Start with `CONFIG_FILE=config.test.yml node --no-experimental-webstorage backend` from the root. Verify that `curl -s -o /dev/null -w '%{http_code}' http://localhost:3010/` prints 200 after the setup finishes.
- [ ] 6.2 Check the stored shape: read the theme of the fresh site and confirm the three keys read `ring`, empty, and 100. Then confirm an API call with `loadingAnimation` set to `nope` and one with `loadingSpeed` set to 300 each return 400.
- [ ] 6.3 Check the permission: a token holding `manage:sites` without `manage:theme` gets 403 from `PUT /sites/<id>/theme`. A caller with `manage:theme` gets 200.
- [ ] 6.4 Check each of the 12 presets: set the preset by API, open the Theme card, and screenshot the preview in light and dark mode. Check the header indicator and the overlay of a page save with a screenshot each. Check one fixed color and the speed 50 and 200.
- [ ] 6.5 Check reduced motion: emulate `prefers-reduced-motion: reduce` and confirm every preset still moves and no cycle runs faster than 2s. Turn on the profile Reduce Motion setting and repeat for one preset.
- [ ] 6.6 Check that the progress bar, a button spinner, and the admin header spinner still show the ring after a non-default preset is set.
- [ ] 6.7 Teardown: stop the server, drop the database `wikitest`, and delete `config.test.yml` and `data-test`. Verify with `git status --short`, which lists none of the three, and with `git ls-files config.test.yml data-test`, which prints nothing.

## 7. Delivery

- [ ] 7.1 Re-run group 5 on the final tree. Every check passes or is marked skipped or advisory.
- [ ] 7.2 user-run: `git push origin feat/greensight-visual`. Expected: the push succeeds. The agent prepares the command and the user runs it after every local check passes.
