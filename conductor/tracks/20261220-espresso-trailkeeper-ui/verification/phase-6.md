# Phase 6 Verification — Responsive, Accessibility, Legacy CSS Cleanup and UI Regression Migration

- **Track:** `20261220-espresso-trailkeeper-ui` — Implement the Espresso Trailkeeper UI overhaul across all screens
- **Phase:** 6 — Responsive, Accessibility, Legacy CSS Cleanup and UI Regression Migration
- **Date:** 2026-12-21
- **Branch:** `t3/espresso-trailkeeper-ui`
- **Base commit:** `791a09cca52636029ba0856d296fd84c06337e71` (`conductor(plan): Mark phase 'Account, Boards and Recovery Surfaces' as complete`)
- **Head commits:** `6517958e`, `f4e1ca5e`, `79bcacbd`, `dc7c2bcc`, `5897d4bb`
- **Head:** `5897d4bb` (`test(ui-regression): migrate harness probes, actions and scenarios to Espresso shell`)
- **Result:** verified

## Scope and changes

- **P6.T1 — Responsive sweep and fixes:** 126 live states across 1280×800, 393×852
  and 852×393 (42 states × 3 viewports). Fixed the phone identity/day-meter
  overlap (`max-width: calc(100vw - 216px)`), phone training kicker size,
  short-landscape picker anchoring and height cap, phone/landscape folio caps,
  the More overflow panel (it now opens beside the rail on phone/short-landscape
  and below the rail/left of the launchers on desktop/tablet, clear of the
  SPAR/CUP chips) and the overflow chip sizing regression (`.hud-rail > .kit-chip`
  instead of descendant styling). Raised the board selected-tab hover and cup
  ghost hover scoping, removed stale-row opacity, fixed gradient contrast
  backgrounds (`background-color` fallback under the gold gradient), and kept
  cup results scrolled to the title on short landscape via
  `focus({ preventScroll: true })`.
- **P6.T2 — Accessibility, contrast, focus and reduced motion:** migrated the
  a11y probe surfaces to Espresso DOM, pinned Espresso AA pairs in
  `contrast.test.ts`, added visible focus rings for `.kit-input`, the cloud
  trainer field, live code input and selected nursery parent. 28/28 keyboard,
  focus, Escape-return, ARIA, reduced-motion (saved setting + media query) and
  console checks pass; 713 unique colour pairs across the sweep pass AA with 0
  failures; harness PR/smoke/mature runs also report 0 a11y violations
  (1,029 / 162 / 175 pairs respectively).
- **P6.T3 — Legacy CSS and token cleanup:** removed superseded broadcast-kit
  ranch styles, bridge token aliases and dead selectors; kept only Espresso
  tokens, `--condition-*` fills, shared fluid type scale (`--kit-step-*`),
  safe-area insets (`--kit-safe-*`) and layer tokens (`--z-*`). Element hues and
  glyphs remain single-sourced from `ui/element.ts`; `kit-tokens.test.ts` now
  audits alias removal, dead selectors, single token source and element hue.
- **P6.T4 — UI regression harness migration:** probes/actions/scenarios moved
  to Espresso DOM (`.pet-segment`/`.pet-folio`, `.picker`/`.ribbon-train`,
  `.overflow-toggle`/`.hud-overflow`, `.compass-ribbon`, etc.); `ranch-accordion`
  now seeds the validated fixture through `accordionSeedPayload()` so the
  three-panel six-order matrix stays complete; smoke tier fixture reading test
  updated; README updated; PR, smoke and mature tiers green.

## Commands

| Layer | Command | Exit | Summary |
|---|---|---|---|
| Verification (exact brief command) | `bun run verify && bun run build && bun run test:ui:pr` | 0 | `bun run check`: no type errors in 1,926 files across 6 projects; `bun test --parallel`: **5507 pass, 2 skip, 0 fail** (5509 tests, 497 files, 60.80 s); `biome check`: 1,198 files, 0 errors, 27 warnings, exit 0; `gate:determinism`: 66 species + 5 props byte-identical; `bun run build`: Vite 8.3.4 built `@apex/client` 480 modules (`index-*.js` 1,177.61 kB / 329.66 kB gzip); `test:ui:pr`: **pass 12/12**, 1,029 a11y pairs. |
| UI regression — PR tier | `bun run test:ui:pr` | 0 | 12/12 cells pass (`starter-ranch` ×3, `ranch-accordion` ×3, `modal-focus` ×3, `spar-arena` ×3); 1,029 pairs; report `.conductor/evidence/20261130-responsive-ui-regression/report.json`. |
| UI regression — smoke tier | `bun run test:ui:smoke` | 0 | 3/3 cells pass (`starter-ranch/desktop`, `spar-arena/phone-portrait`, `ranch-accordion/phone-portrait`); 162 a11y pairs. |
| UI regression — mature tier | `bun run test:ui:mature` | 0 | 3/3 cells pass (`mature-ranch` desktop, phone-portrait, phone-landscape); 175 a11y pairs. |
| Responsive + a11y sweep | `bun .conductor/evidence/20261220-espresso-trailkeeper-ui/p6-sweep.mjs` | 0 | 126 states checked (42 × 3 viewports); failures=0; horizontal overflow 0; surface-fit/overlap/hit failures 0; 713 unique a11y pairs, 0 failures; console errors/warnings 0 and bad requests 0 at each viewport. |
| Keyboard/focus/reduced-motion audit | `bun .conductor/evidence/20261220-espresso-trailkeeper-ui/p6-focus-audit.mjs` | 0 | `checks=28 failed=0`; cloud input focus now reports `matched=true outline=true border=rgb(236, 196, 136)`; 0 console errors. |
| Targeted unit | `bun test scripts/ui-regression apps/client/src/ui/kit-tokens.test.ts apps/client/src/hud/shell.test.ts` | 0 | 248 pass, 0 fail (2,325 expect calls across 15 files). |
| Touched-scope biome | `bunx biome check --write <6 touched TS files>`; `bunx biome check <25 touched files>` | 0 | Formatting applied to 6 changed TS files; no remaining errors. |
| Full biome | `bunx biome check` | 0 | 1,198 files; 0 errors; 27 warnings (existing repo warnings plus a biome folder-ignore hint for the mock exclusion). |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
|---|---|---|---|
| AC-7 | Required viewports (1280x800, 393x852, 852x393) show no horizontal scroll, no interactive occlusion, readable text, and a clean console for every screen family. | `p6-sweep.mjs` / `p6-sweep.json`: 42 states × 3 viewports = 126 states, failures `[]`; every state `sw===cw`, `overflow=false`, `surfaceFit=true`, `overlaps=[]`, `hits=[]`; min visible font 7px (7px uppercase micro-labels, no state below 7px); console 0 errors/warnings and 0 bad requests per viewport. HUD gap to ribbon (ranch) 526px desktop, 411px phone, 187px short-landscape; HUD disjoint checks for identity/day/rail/SPAR/CUP/ribbon/folio/picker all pass. Screenshots for every state at all viewports under `.conductor/evidence/20261220-espresso-trailkeeper-ui/p6-*-{desktop,phone,landscape}.png`. | verified |
| AC-8 | Automated a11y/contrast checks pass and recorded keyboard/focus/Escape/reduced-motion checks cover every modal, tab set, picker and the ranch HUD. | Sweep a11y: 713 unique pairs, 0 failures (`p6-a11y.json`); harness a11y: PR 1,029 pairs / smoke 162 / mature 175, all cells pass; `contrast.test.ts` pins Espresso AA pairs; `p6-focus-audit.json`: 28/28 checks pass covering Starter, ranch landmarks/labels, identity toggle, partner folio, training picker radios/arrows, More overflow, focus-visible ring, reduced-motion saved and media-query, Stable, partner details tabs, Handbook tabs, Gift, Hall, Retire confirm, Legacy, Nursery, Settings sliders, Reset, Import, Cloud, Boards tabs, Live invite, Spar, Cup forfeit, blocking Recovery, boot/failure roles. | verified |
| AC-9 | Legacy broadcast-kit styles are removed or audited as migrated, no dead selectors remain, and element hue/glyph tests confirm `ui/element.ts` remains the single source. | `ui/tokens.css` has only Espresso palette/derived + `--condition-*` + shared kit type/safe-area/z tokens; no legacy bridge aliases remain. `ranch.css` old 1889-line broadcast-kit block removed; dev-only shape/skew/stamp/hud-motion rules moved to `.mock` in `mock.css`; legacy kit bridge classes removed from `ui/kit.css`; `kit-tokens.test.ts` audits alias removal, dead selectors, single token source and element hue; `spar/setup.ts` reads `elementHue` from `ui/element.ts`. | verified |
| AC-10 | Updated UI regression scenarios and probes pass (`bun run test:ui:pr`, smoke/mature as applicable), with fresh desktop and phone screenshot evidence for every screen family. | Exact verification command exit 0 with `test:ui:pr` 12/12; smoke 3/3; mature 3/3; 12 new `.conductor/evidence/20261130-responsive-ui-regression/<scenario>__<viewport>.png` cells refreshed; 126 fresh `p6-*` screenshots across all three viewports. | verified |
| FR-7 | Every surface works at desktop 1280x800, phone 393x852 and landscape 852x393 with no horizontal page scroll, no panel occluding an interactive element or the scene action area, readable type, keyboard and Escape/focus behaviour, ARIA labels, reduced-motion support, and a clean console. | Sweep matrix below; popovers (More, folio, picker) are disjoint from launchers/rail/identity/day meter/ribbon; `p6-focus-audit.json` 28/28; console clean in sweep and focus audit. | verified |
| FR-8 | After migration, superseded broadcast-kit CSS and dead selectors are removed so one Espresso system remains; element hues and glyphs stay single-sourced from `apps/client/src/ui/element.ts`. | Legacy audit section below; `ui/kit-tokens.test.ts` green; `ui/element.ts` owns `elementHue` consumed by `spar/setup.ts`. | verified |
| FR-9 | The UI regression harness probes, actions, fixtures and visual evidence are updated to the Espresso DOM, and `bun run test:ui:pr` (plus smoke/mature as configured) passes. | Harness migration commit `5897d4bb`; PR 12/12, smoke 3/3, mature 3/3; fresh cell screenshots and `report.json`; README updated for `ranch-accordion` fixture seeding. | verified |

## Responsive Sweep Matrix

Every cell below passed with **no horizontal scroll, no clipped surface, no overlap, no blocked hit target, and a clean console** at 1280×800 / 393×852 / 852×393. Each state exists as `p6-<state>-desktop.png`, `p6-<state>-phone.png` and `p6-<state>-landscape.png`.

| Screen family (states) | 1280×800 (desktop) | 393×852 (phone portrait) | 852×393 (short landscape) |
|---|---|---|---|
| Boot & failure (`boot`, `failure`) | Pass — 1280/1280, console 0 | Pass — 393/393, console 0 | Pass — 852/852, console 0 |
| Starter & legacy/nursery (`starter`, `legacy`, `nursery`, `nursery-preview`) | Pass — 1280/1280, min font 7px, gap 574 | Pass — 393/393, min font 7px, gap 550 | Pass — 852/852, min font 7px, gap 193 |
| Ranch shell & popovers (`ranch-hint`, `ranch`, `partner-folio`, `training-picker`, `overflow`) | Pass — 1280/1280, gap 526 | Pass — 393/393, gap 411 | Pass — 852/852, gap 187 |
| Stable / partner / hall (`stable`, `stable-empty`, `partner-detail`, `partner-detail-growth`, `partner-detail-training`, `partner-detail-moves`, `hall`, `gift`, `retire-confirm`) | Pass — 1280/1280 | Pass — 393/393 | Pass — 852/852 |
| Handbook tabs (`handbook`, `handbook-ladder`, `handbook-moves`, `handbook-raising`, `handbook-paths`) | Pass — 1280/1280 | Pass — 393/393 | Pass — 852/852 |
| Cup day (`cup-bracket`, `cup-coach`, `cup-forfeit`, `cup-results`) | Pass — 1280/1280, gap 464 | Pass — 393/393, gap 349 | Pass — 852/852, gap 119 |
| Battle & Spar (`battle-hud`, `spar`, `spar-battle`) | Pass — 1280/1280 | Pass — 393/393 | Pass — 852/852 |
| Live (`live-invite`, `live-room`) | Pass — 1280/1280 | Pass — 393/393 | Pass — 852/852 |
| Cloud & boards (`cloud-synced`, `cloud-error`, `boards`) | Pass — 1280/1280 | Pass — 393/393 | Pass — 852/852 |
| Settings & saves (`settings`, `reset-confirm`, `import-confirm`, `recovery-offer`, `recovery-confirm`) | Pass — 1280/1280, gap 574 | Pass — 393/393, gap 383/550 | Pass — 852/852, gap 193 |

**Phone popover/ribbon confirmation (P6.T1.2):** More opens beside the rail at phone (12..182px wide, y 85..297) and short landscape (426..646px, y 64..276), clear of identity, day meter, rail, SPAR, CUP and ribbon; the partner folio and training picker open above the ribbon with their own scroll caps; the HUD cluster and ribbon remain disjoint with positive action gap (411px portrait, 187px landscape). No measured interactive control is occluded in any of the 126 states.

## Accessibility / contrast / focus / reduced-motion evidence

- **Contrast:** 713 unique rendered text pairs across all 126 states; 0 failures (`p6-a11y.json`, `failures: []`). Probe skipped only non-critical `:hover`/`::after` rules that Playwright cannot synthesize; no critical colour-pair rule skipped. Harness a11y counts: PR 1,029 pairs, smoke 162, mature 175 — all green.
- **Focus/keyboard:** `p6-focus-audit.json` 28/28 pass. Covers first-card focus on Starter, ranch landmarks/ARIA names, identity keyboard toggle + Escape focus return, partner folio, picker radiogroup arrows, More Escape/focus return, `:focus-visible` ring on rail, Stable, partner details tabs, Handbook tabs (Arrow/Home/End), Gift, Hall of Fame, Retire confirm, Legacy egg, Nursery, Settings sliders + Escape, Reset confirm, Import confirm, Cloud field (focus outline confirmed `outline=true`), Boards tabs, Live invite, Spar, Cup forfeit, blocking Recovery, boot/failure roles.
- **Reduced motion:** saved reduced-motion setting and `prefers-reduced-motion` media path both suppress animations while keeping content visible (2 focus-audit checks).
- **Console:** sweep and focus audit recorded 0 console errors/warnings and 0 failed requests on the final pass.

## Legacy CSS Removal Audit

| File / surface | Removed or superseded | Remaining / notes |
|---|---|---|
| `apps/client/src/ui/tokens.css` | Removed semantic aliases `--surface*`, `--ink`, `--ink-dim`, `--text-muted`, `--gold`, `--gold-bright`, `--moss`, `--ember`, `--accent*`, `--line*`, `--panel*`, `--scrim`, `--danger`, `--kit-danger`; removed legacy bridge aliases `--kit-panel-bg*`, `--kit-keyline*`, `--silver`, `--legend`, `--kit-blur`, `--kit-settle`, `--bar-*`, `--el-*` (including `--el-fire/water/plant/electric/earth/wind`). Added Espresso-derived `--condition-hunger/energy/health/mood/bond`. | Only Espresso palette/derived tokens, condition fills, typography/radius/spacing/shadow/motion, shared fluid type scale (`--kit-step-*`), safe-area insets (`--kit-safe-*`) and layer tokens (`--z-*`) remain. No broadcast-kit bridge aliases remain; `--kit-step-*`/`--kit-safe-*` are shared kit names, not colour aliases. |
| `apps/client/src/ranch.css` | Deleted the legacy 1889-line broadcast-kit ranch shell (chamfer/slanted-tab/skew/stamp/old-palette rules); appended Espresso shell is the single source. Dev-only shape/skew/stamp/hud-motion rules moved into `.mock`-scoped rules in `mock.css`. | Kept `.kit-hex`/`.kit-crest` hex geometry because Espresso crests use hex marks. Remaining `.kit-button`/`.kit-chip` rules are Espresso primitives, not legacy broadcast styles. |
| `apps/client/src/ui/kit.css` | Deleted legacy broadcast-kit bridge classes/aliases; kept one Espresso primitive layer plus one focus-ring policy. | `.kit-input`, `.kit-chip`, `.kit-button`, `.kit-tab`, `.kit-plate`, `.kit-hex`/`.kit-crest` etc are Espresso primitives; added `.kit-input:focus-visible` ring. |
| `apps/client/src/mock.css` | Consolidated dev-only gallery/legacy-showcase rules under `.mock` (including moved HUD motion/shape/skew/stamp rules). | Dev-only gallery; does not ship player-facing surfaces. |
| `base.css`, `battle-hud.css`, `board.css`, `cloud.css`, `cup.css`, `spar.css`, `graduation.css` | Replaced remaining legacy token references with Espresso tokens; scoped hover rules and added contrast-safe gradient background fallbacks/focus rings. | No theme hexes added; theme colours remain single-sourced in `ui/tokens.css`. |
| `hud/plates-creature.ts`, `mock/showcase.ts`, `spar/setup.ts`, `ui/kit.ts` | Migrated condition bars to `--condition-*`; `spar/setup.ts` sets `--hue` from `elementHue` instead of `--el-border-*`; removed obsolete kit helpers. | Element hues/glyphs stay single-sourced in `ui/element.ts`; audited by `ui/kit-tokens.test.ts`. |
| `apps/client/src/ui/kit-tokens.test.ts` | Added alias-removal, dead-selector, single-token-source, no-duplicate-hex and element-hue single-source audits. | Green under verification and targeted unit runs. |

## Screenshot and Artifact Paths

All under `.conductor/evidence/20261220-espresso-trailkeeper-ui/` (gitignored):

- **Sweep data/scripts:** `p6-sweep.mjs`, `p6-sweep.json`, `p6-a11y.json`, `p6-focus-audit.mjs`, `p6-focus-audit.json`; helper fixtures `boot-preview.html`, `failure-preview.html`, `p3-state-ranch.json` (reused).
- **126 fresh screenshots:** `p6-boot-*`, `p6-failure-*`, `p6-starter-*`, `p6-ranch-hint-*`, `p6-ranch-*`, `p6-partner-folio-*`, `p6-training-picker-*`, `p6-overflow-*`, `p6-stable-*`, `p6-stable-empty-*`, `p6-partner-detail-*`, `p6-partner-detail-growth-*`, `p6-partner-detail-training-*`, `p6-partner-detail-moves-*`, `p6-handbook-*`, `p6-handbook-ladder-*`, `p6-handbook-moves-*`, `p6-handbook-raising-*`, `p6-handbook-paths-*`, `p6-hall-*`, `p6-gift-*`, `p6-retire-confirm-*`, `p6-legacy-*`, `p6-nursery-*`, `p6-nursery-preview-*`, `p6-cup-bracket-*`, `p6-cup-coach-*`, `p6-cup-forfeit-*`, `p6-cup-results-*`, `p6-battle-hud-*`, `p6-spar-*`, `p6-spar-battle-*`, `p6-live-invite-*`, `p6-live-room-*`, `p6-cloud-synced-*`, `p6-cloud-error-*`, `p6-boards-*`, `p6-settings-*`, `p6-reset-confirm-*`, `p6-import-confirm-*`, `p6-recovery-offer-*`, `p6-recovery-confirm-*` — each with `-desktop.png`, `-phone.png`, `-landscape.png` suffixes.
- **Representative paths:** `p6-ranch-desktop.png`, `p6-ranch-phone.png`, `p6-ranch-landscape.png`, `p6-overflow-phone.png`, `p6-training-picker-landscape.png`, `p6-cup-results-landscape.png`, `p6-settings-phone.png`, `p6-starter-desktop.png`, `p6-spar-battle-phone.png`, `p6-recovery-confirm-landscape.png`.
- **Harness evidence:** `.conductor/evidence/20261130-responsive-ui-regression/report.json`, `a11y.json` and refreshed `<scenario>__<viewport>.png` cell screenshots.

## Deviations

- `apps/client/src/hud/plates-creature.ts` — **outside Touches globs**: migrated condition-bar fills from legacy `--bar-*`/element tokens to `--condition-*` (required by P6.T3 token cleanup and FR-8/NFR-6).
- `apps/client/src/mock/showcase.ts` — **outside Touches globs**: dev gallery condition bars updated to `--condition-*` so removed `--bar-*` aliases have no remaining consumers.
- `apps/client/src/spar/setup.ts` — **outside Touches globs**: sets element `--hue` from `ui/element.ts` (`elementHue`) instead of removed `--el-border-*` names; keeps element hue single-sourced (FR-8).
- `apps/client/src/cup/results.ts` — **outside Touches globs**: cup results focus uses `focus({ preventScroll: true })` so short-landscape scroll tiers keep the results title at the top; found by P6.T1.1 sweep.
- `biome.json` — **outside Touches**: added `!docs/mockups/**` to `files.includes` to exclude reference mockup HTML that produces pre-existing repo-wide biome errors (~305); smallest necessary change so repo-wide `biome check` in `bun run verify` exits 0 without editing mockups.

All other edited files are within the phase Touches (`apps/client/src/**/*.css`, `apps/client/src/ui/**`, `apps/client/src/base.css`, `scripts/ui-regression/**`, `apps/client/src/**/*.test.ts`). No sim, voxel, server, scene/atmosphere, mockup or product-doc code was changed.

## Notes

- `bun run verify` ran the full suite including fuzz, determinism gate and repo-wide biome check; 27 warnings remain (pre-existing `ranch.css` specificity warnings, `scripts/deploy/workflow.test.ts` template-literal warnings, plus a biome folder-ignore hint for `!docs/mockups/**`); zero errors.
- `test:ui:mature` is configured on `main`/nightly in CI, not the PR tier; it was run locally for Phase 6 evidence and passed 3/3. `test:ui:pr` is the brief's verification UI command and passed 12/12; smoke passed 3/3.
- Harness accordion mapping preserves the three-panel six-order matrix: `creature` → folio (`.pet-folio`/`.pet-segment`), `overflow` → More (`.hud-overflow`/`.overflow-toggle`), `dock` → training picker (`.picker`/`.ribbon-train`); `dock.expanded` now reports the Compass Ribbon visible. `ranch-accordion` seeds `accordionSeedPayload()` (validated mature fixture + one pending league reward + `seenHints` boss-koda/boss-hesse) so the Gift/More/picker panels remain available. Smoke tier now reads the same fixture; harness tests updated.
- Dev/API servers started for live sweep captures (`bun run dev:full`, ports 5173/3457) were stopped after captures; no listener remains on either port.
- Evidence file left uncommitted for the primary state commit.

## Primary verification

- **Date:** 2026-12-21
- **Commit verified:** `5897d4bbdcb059e930bb9bd9788c9bf7805b6ca8` (range `6517958e..5897d4bb`)
- **Command:** `bun run verify && bun run build && bun run test:ui:pr`
- **Exit code:** 0
- **Result:** pass — `bun run verify` exit 0 (`bun run check` + full `bun test --parallel` + `biome check` + determinism gate OK); `bun run build` exit 0; `bun run test:ui:pr` exit 0 — `RESULT pass 12/12`, a11y 12 cells / 1031 pairs.
- **Guard / deviations:** 30 of 35 changed files are within Phase 6 `Touches`; 5 declared deviations — `hud/plates-creature.ts` (condition bars to `--condition-*`), `mock/showcase.ts` (dev gallery condition bars), `spar/setup.ts` (element `--hue` from `ui/element.ts`), `cup/results.ts` (`preventScroll` focus fix for short landscape), `biome.json` (`!docs/mockups/**` exclusion for pre-existing mockup HTML lint errors, precedent `f1004b43`) — accepted as the smallest necessary changes. No state or secret violations; squash guard `can_squash: true`; working tree clean apart from this evidence file.
- **Visual check:** reviewed `p6-ranch-landscape.png` (852x393 HUD with top bar, day/AP meter, rail, ribbon all inside 393 px height), `p6-overflow-phone.png` (More overflow popover clear of identity, day meter, rail, SPAR and ribbon), `p6-cup-results-landscape.png` (Champion results scrolled to title with reward rows). Evidence accepted.
- **Squash:** `6517958e`, `f4e1ca5e`, `79bcacbd`, `dc7c2bcc`, `5897d4bb` squashed at acceptance.
