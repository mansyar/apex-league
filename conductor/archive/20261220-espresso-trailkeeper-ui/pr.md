## Summary

Replaces the legacy broadcast-kit presentation layer with the **Espresso Trailkeeper** visual system across every player-facing screen: Espresso tokens and locally bundled Gloock/Karla typography, shared UI primitives, a Trailkeeper top bar (identity, sun-path day/AP meter, Book/Stable/Gear rail) and bottom Compass Ribbon on the ranch, Espresso overlays for Stable/Partner details/Handbook/Gift/Hall/Legacy/Nursery, Starter/Cup/Battle/Spar/Live invite, Settings/cloud/boards/recovery/reset/import dialogs, and boot/failure plates. All gameplay, save data, offline behaviour and production capabilities are preserved; sim, save schema v26, server and Three.js scene/atmosphere are untouched.

## Track

- **ID:** `20261220-espresso-trailkeeper-ui`
- **Type:** `feature`
- **Spec:** [`conductor/archive/20261220-espresso-trailkeeper-ui/spec.md`](conductor/archive/20261220-espresso-trailkeeper-ui/spec.md)
- **Plan:** [`conductor/archive/20261220-espresso-trailkeeper-ui/plan.md`](conductor/archive/20261220-espresso-trailkeeper-ui/plan.md)
- **Review:** [`conductor/archive/20261220-espresso-trailkeeper-ui/review.md`](conductor/archive/20261220-espresso-trailkeeper-ui/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Espresso Foundation, Fonts and Shared Primitives | Tokens, bundled fonts, shared primitives, boot/failure plates, legacy bridge aliases + cleanup map | verified | `ea649ebb` | Local woff2 Gloock/Karla with `font-display: swap`; `ui/kit-tokens.test.ts` pins palette, fonts, no frame/vignette, element-hue contract |
| 2: Ranch Shell and Compass Ribbon | Top bar, sun-path day/AP meter, Book/Stable/Gear rail, unified Compass Ribbon, folio + training picker, whispers/focus | verified | `20b41823` | Legacy `ranch.css` blocks deferred to Phase 6; Compass Ribbon always visible per approved mockup |
| 3: Creature, Legacy and Handbook Overlays | Stable, Gift, Partner details tabs, Handbook tabs, Hall/Retire/Legacy, Nursery | verified | `e41295ee` | Shared `detail/sheet.ts` frame; modules split under 12 KB |
| 4: Onboarding, Cup Day, Spar and Battle | Starter, Cup bracket/coach/forfeit/results, Battle HUD, Spar setup, Live invite | verified | `2789fb16` | `battleHudParts.ts` extracted to keep the 12 KB cap; Live invite exercised against local API |
| 5: Account, Boards and Recovery Surfaces | Settings, Trainer cloud states, Leaderboards + ghosts, Recovery, Import confirm, Reset confirm | verified | `2de130e1` | `settings-modal-parts.ts` extracted; import summaries read real save/file data |
| 6: Responsive, A11y, Legacy CSS Cleanup and UI Regression Migration | 3-viewport sweep, a11y/contrast/focus audit, legacy broadcast CSS + alias removal, harness migration | verified | `1becae3d` | 126/126 states pass, 713 a11y pairs 0 failures, 28/28 focus checks; PR 12/12, smoke 3/3, mature 3/3 |
| 7: Integrated Evidence and Documentation Sync | Docs sync (product-guidelines, tech-stack, README, UI regression README), final evidence + parity | verified | `bbe031fd` | Freshness-reused full gate; parity diff empty for sim/voxel/server/save/scene/atmosphere |
| R1: Review Fixes | Resolve round 1 findings F1–F4 (strict policy) | verified | `77720802` | F1 recorded Tower-authorized agent-config intent; F2 Live invite optionality copy + test; F3 dead seams removed + docblocks refreshed; F4 battle context line exposed to assistive tech |

## Requirements

- [x] `FR-1` — Espresso tokens drive every surface; Gloock headings + Karla body bundled locally with `font-display: swap` and fallbacks; shared primitives; no inset hairline frame/vignette (tests: `apps/client/src/ui/kit-tokens.test.ts`; `apps/client/src/ui/tokens.css`, `ui/fonts.css`)
- [x] `FR-2` — Ranch HUD renders Trailkeeper top bar and unified Compass Ribbon with folio, training picker, care, rename, graduate, advance day, hints, whispers and toasts working (tests: `hud/shell.test.ts`, `hud/plates.test.ts`, `hud/panel-accordion.test.ts`, `hud/whisper.test.ts`, `hud/dock.test.ts`)
- [x] `FR-3` — Stable, Partner details tabs, Handbook tabs, Gift, Hall of Fame, Retire confirm, Legacy and Nursery in Espresso with data/actions/tabs/copy preserved (tests: `stable.test.ts`, `creature-detail.test.ts`, `handbook.test.ts`, `gift.test.ts`, `graduation/*.test.ts`, `detail/training-tab.test.ts`)
- [x] `FR-4` — Starter, Cup bracket/coaching/forfeit/results, Battle HUD, Spar setup and Live invite in Espresso with playback/pause/speed/kit/doctrine/notes/room/forfeit behaviours preserved (tests: `starter.test.ts`, `battleHud.test.ts`, `spar/panel.test.ts`, `live/panel.test.ts`, `cup/screens/giveup.test.ts`)
- [x] `FR-5` — Settings, Trainer cloud states, Leaderboards + ghosts, Recovery, Import confirm, Reset confirm and boot/failure plates in Espresso with offline/queue/blocking/confirm behaviour preserved (tests: `settings-modal.test.ts`, `hud/settings.test.ts`, `cloud/panel.test.ts`, `board/*.test.ts`, `recovery.test.ts`, `save-transfer.test.ts`, `ui/modal.test.ts`)
- [x] `FR-6` — Real capabilities, state feedback and truthful facts win over mockup-only behaviour; no mockup demo controls ship (copy/contract suites, `live/panel.test.ts`, sweep evidence)
- [x] `FR-7` — Every surface works at 1280×800, 393×852 and 852×393 with no horizontal scroll, no occlusion, readable type, keyboard/Escape/focus/ARIA/reduced-motion and clean console (`p6-sweep.json` 126 states, `p6-focus-audit.json` 28/28, `p6-a11y.json` 713 pairs)
- [x] `FR-8` — Superseded broadcast-kit CSS, bridge aliases and dead selectors removed; one Espresso system remains; element hues/glyphs single-sourced from `apps/client/src/ui/element.ts` (`ui/kit-tokens.test.ts`, phase-6 legacy audit)
- [x] `FR-9` — UI regression harness probes/actions/fixtures migrated to Espresso DOM; PR 12/12, smoke 3/3, mature 3/3 (`scripts/ui-regression/**`)
- [x] `FR-10` — `conductor/product-guidelines.md`, `conductor/tech-stack.md`, `README.md` and `scripts/ui-regression/README.md` describe the Espresso system, bundled fonts and harness seams (`bbe031fd`)
- [x] `NFR-1` — No change to `packages/sim`, save schema v26, server or scene/atmosphere code; parity diff empty
- [x] `NFR-2` — No new runtime dependency; local woff2 assets, no remote font requests, fallback stacks (`kit-tokens.test.ts`, package/lockfile unchanged)
- [x] `NFR-3` — Every typed non-test client module ≤ 12 KB (`module-size.test.ts`)
- [x] `NFR-4` — Visible `:focus-visible`, keyboard/Escape return, ARIA labels, no colour-only meaning, reduced motion, contrast gates met (`p6-focus-audit.json`, `p6-a11y.json`, `scripts/ui-regression/contrast.test.ts`)
- [x] `NFR-5` — Clean build and runtime: no new console errors, no horizontal scroll, stable focus/scroll at all viewports (`bun run build`, sweep console checks)
- [x] `NFR-6` — Tokens, fonts and element colours each single-sourced; no duplicate theme hexes outside `ui/tokens.css` (`kit-tokens.test.ts`)
- [x] `NFR-7` — No mockup-only controls or preview tooling in production; dev gallery/Move Lab remain out of scope
- [x] `AC-1` — Computed styles resolve to Espresso tokens/fonts; no frame/vignette; boot/failure plates and primitives in Espresso (`ui/kit-tokens.test.ts`, `p6-boot-*`, `p6-failure-*`)
- [x] `AC-2` — Ranch shows top bar, sun-path meter, rail, Compass Ribbon; folio/picker/care/training/rename/graduate/hints/whispers/toasts/advance work (`hud/*.test.ts`, p2/p6 shots)
- [x] `AC-3` — Stable/Partner details/Handbook/Gift/Hall/Retire/Legacy/Nursery Espresso + flows/tests passing incl. empty/disabled states
- [x] `AC-4` — Starter/Cup/Battle/Spar/Live invite Espresso; pause/speed, kit/doctrine/notes, start/forfeit and real room flows work
- [x] `AC-5` — Settings/Cloud/Boards/Recovery/Import/Reset/boot/failure Espresso with offline, error, blocking and confirm behaviour
- [x] `AC-6` — Capability parity confirmed; truthful copy facts remain; mockup-only tooling absent
- [x] `AC-7` — Required viewports show no horizontal scroll, no interactive occlusion, readable text, clean console for every screen family (`p6-sweep.json`)
- [x] `AC-8` — Automated a11y/contrast checks pass and recorded keyboard/focus/Escape/reduced-motion checks cover every modal, tab set, picker and ranch HUD (`p6-a11y.json`, `p6-focus-audit.json`)
- [x] `AC-9` — Legacy broadcast styles removed/audited, no dead selectors, element hue/glyph tests confirm `ui/element.ts` single source
- [x] `AC-10` — Updated UI regression scenarios/probes pass; fresh desktop/phone/landscape evidence for every screen family (126 `p6-*` screenshots)
- [x] `AC-11` — Docs describe Espresso tokens/fonts, shell/surface structure and updated harness seams
- [x] `AC-12` — `bun run verify && bun run build` passes with sim/save/server/scene/atmosphere unchanged

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| types | `bun run check` (inside `bun run verify`) | pass — 1,923 files at `77720802` | `conductor/archive/20261220-espresso-trailkeeper-ui/verification/integrated.md` |
| unit | `bun test --parallel --timeout 120000` (inside `bun run verify`) | pass — 5,494 pass / 2 skip / 0 fail, 496 files | `conductor/archive/20261220-espresso-trailkeeper-ui/verification/phase-R1.md` |
| lint | `biome check` (inside `bun run verify`) | pass — 1,196 files, 0 errors, 27 pre-existing style warnings | `conductor/archive/20261220-espresso-trailkeeper-ui/verification/phase-R1.md` |
| determinism | `bun run gate:determinism` | pass — 66 species + 5 props byte-identical | `conductor/archive/20261220-espresso-trailkeeper-ui/verification/integrated.md` |
| build | `bun run build` | pass — Vite 8.3.4, 480 modules, bundled Karla/Gloock woff2 emitted | `conductor/archive/20261220-espresso-trailkeeper-ui/verification/phase-R1.md` |
| UI regression (PR tier) | `bun run test:ui:pr` | pass — 12/12 cells, a11y 12 cells / 1,029 pairs | `conductor/archive/20261220-espresso-trailkeeper-ui/verification/phase-R1.md` |
| UI regression (smoke / mature) | `bun run test:ui:smoke` / `bun run test:ui:mature` | pass — 3/3 (162 pairs) / 3/3 (175 pairs) | `conductor/archive/20261220-espresso-trailkeeper-ui/verification/phase-6.md` |
| responsive sweep + a11y + focus audit | `p6-sweep.mjs` / `p6-focus-audit.mjs` | pass — 126/126 states, 713 a11y pairs 0 failures, 28/28 focus checks, clean console | `conductor/archive/20261220-espresso-trailkeeper-ui/verification/phase-6.md` |
| parity | `git diff --name-only 78930218..HEAD -- <sim/voxel/server/save/scene/atmosphere paths>` | pass — no files | `conductor/archive/20261220-espresso-trailkeeper-ui/verification/integrated.md` |

## Media

Captured from the track's 126-state responsive sweep at Phase 6 checkpoint `1becae3d` (client visuals unchanged by the R1 review-fix commit `77720802`, which only changed Live invite copy, removed dead seams and exposed the battle context line to assistive tech):

![Espresso ranch desktop — Trailkeeper top bar, day/AP sun-path meter, Book/Stable/Gear rail and Compass Ribbon](https://github.com/user-attachments/assets/73dc1891-463f-4b4e-9966-6bfb202e6a14)

![Espresso ranch phone — stacked Compass Ribbon and compact top bar](https://github.com/user-attachments/assets/c010dbec-d5df-4607-b868-4adf9574b581)

![Partner details sheet in Espresso — Stats tab](https://github.com/user-attachments/assets/9cc3eb7c-5600-488b-8f65-2fe05c16f154)

![Cup bracket in Espresso](https://github.com/user-attachments/assets/8f2c8a5e-a2c6-44ac-a341-047ad8466ff5)

![Settings sheet in Espresso — phone width](https://github.com/user-attachments/assets/9559255e-20c1-40d6-80c3-92bc95aa8a98)

## Review

- **Verdict:** `PASS`
- **Rounds:** 2 (round 1 `PASS WITH FINDINGS`, 4 Low; round 2 delta re-review `PASS`, 0 findings)
- **Fixed:** 4 findings
- **Accepted/deferred:** 0

## Deviations and risks

- Phase 3: updated root tests `stable.test.ts`, `creature-detail.test.ts`, `handbook.test.ts` (outside the `Touches` globs) as required by P3.T5.2.
- Phase 4: new `apps/client/src/battleHudParts.ts` pure-helper split to keep `battleHud.ts` under the 12 KB cap (re-exported unchanged); root tests `battleHud.test.ts` and new `starter.test.ts` per P4.T5.2.
- Phase 5: new `settings-modal-parts.ts` split for the 12 KB cap; `save-transfer.ts` (owns the save import confirm dialog required by P5.T2.2); root tests added/updated per P5.T4.2.
- Phase 6: small follow-on edits outside the CSS/harness globs — `hud/plates-creature.ts` and `mock/showcase.ts` (condition bars to `--condition-*`), `spar/setup.ts` (`--hue` from `ui/element.ts`), `cup/results.ts` (`preventScroll` focus fix for short landscape), and `biome.json` adding `!docs/mockups/**` so pre-existing reference-mockup HTML lint errors do not fail repo-wide `biome check` (precedent `f1004b43`; no mockup files edited).
- Phase R1 / agent config: commit `992d26fc` removed the pinned `model: opencode-go/deepseek-v4.1-flash` line from `.opencode/agents/conductor-phase.md` so the subagent inherits the active session model — recorded as a Tower-authorized direct instruction in `verification/phase-R1.md` (F1) and listed in Phase R1 `Touches`.
- Risk: none to gameplay/save/server/scene code — parity diff is empty. `biome check` retains 27 pre-existing style-only warnings (exit 0). Dev-only `/mock.html` gallery styling remains under `.mock` and is not player-facing.

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

No migration or data rollback required: save schema v26 unchanged, server untouched, and the previous broadcast-kit CSS is fully replaced in-tree (revert the track commit(s) to restore it).
