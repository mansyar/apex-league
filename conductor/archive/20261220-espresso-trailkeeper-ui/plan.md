# Implement the Espresso Trailkeeper UI overhaul across all screens - Implementation Plan

> **Branch:** `t3/espresso-trailkeeper-ui`
> **Base:** `main` @ `78930218b186dfe078b1121ec77a3ccf02aa5576`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Espresso Foundation, Fonts and Shared Primitives

- **Goal:** The Espresso token layer, locally bundled Gloock/Karla typography and shared UI primitives are in place, boot/failure plates render in Espresso, and unmigrated surfaces remain bridge-compatible.
- **Depends on:** none
- **Covers:** FR-1, FR-5, FR-8; NFR-2, NFR-3, NFR-6; AC-1, AC-12
- **Touches:** `apps/client/src/ui/**`, `apps/client/src/base.css`, `apps/client/src/failure-plate.ts`, `apps/client/index.html`, `apps/client/src/assets/fonts/**`
- **Verification:** `bun run test:fast && bun run build` plus desktop/phone visual evidence for boot/failure plates and primitive gallery/demo state
- **Status:** verified
- **Result:** verified
- **Checkpoint:** ea649ebb
- **Evidence:** conductor/tracks/20261220-espresso-trailkeeper-ui/verification/phase-1.md

- [x] **P1.T1: Bundle Gloock + Karla woff2 assets and wire `@font-face` with fallback stacks** - covers: FR-1
  - [x] **P1.T1.1: Copy approved woff2 files under client assets and add font loading/preload with `font-display: swap`**
  - [x] **P1.T1.2: Add font-family tokens and fallback stacks; verify no remote font request**
- [x] **P1.T2: Ship Espresso token layer and shared UI primitives with contract tests** - covers: FR-1, FR-8
  - [x] **P1.T2.1: Define single-source Espresso colour/surface/typography/radius/shadow tokens and bridge mappings for unmigrated surfaces**
  - [x] **P1.T2.2: Implement/restyle shared panel, button, chip, tab, field, modal shell, slider, icon button, focus and scrollbar primitives**
  - [x] **P1.T2.3: Add tests pinning Espresso token values, no hairline frame/vignette, and unchanged element-hue contract**
- [x] **P1.T3: Restyle boot plate and WebGL failure plate in Espresso** - covers: FR-1, FR-5
  - [x] **P1.T3.1: Update `index.html` boot/no-script/favicon/theme-color and `failure-plate.ts` styling to Espresso**
  - [x] **P1.T3.2: Verify boot and failure states render correctly at desktop and phone widths**
- [x] **P1.T4: Keep legacy surface imports bridge-compatible during migration and audit token usage** - covers: FR-8
  - [x] **P1.T4.1: Provide compatibility aliases/classes needed by not-yet-migrated surfaces without duplicating theme hexes**
  - [x] **P1.T4.2: Record the legacy-to-Espresso selector/class map used for Phase 6 cleanup**

## Phase 2: Ranch Shell and Compass Ribbon

- **Goal:** The ranch renders the Espresso top bar, sun-path day/AP meter, right-hand rail and bottom Compass Ribbon, with all ranch interactions and responsive/focus behaviour working on desktop and phone.
- **Depends on:** Phase 1
- **Covers:** FR-2, FR-6, FR-7; NFR-4, NFR-5; AC-2, AC-6, AC-7
- **Touches:** `apps/client/src/hud/**`, `apps/client/src/hud.ts`, `apps/client/src/ranch.css`, `apps/client/src/app/hud-screen.ts`, `apps/client/src/main.ts`, `apps/client/src/settings-modal.ts`
- **Verification:** `bun run test:fast && bun run build` plus desktop + phone ranch visual evidence (folio, picker, care, advance day, rail entry points) and console check
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 20b41823
- **Evidence:** conductor/tracks/20261220-espresso-trailkeeper-ui/verification/phase-2.md

- [x] **P2.T1: Rebuild the ranch top bar (identity, day/AP sun-path, slim Book/Stable/Gear rail)** - covers: FR-2
  - [x] **P2.T1.1: Restructure identity/lineage, day/AP and rail DOM in `hud/**` and style in `ranch.css`**
  - [x] **P2.T1.2: Wire Book/Stable/Gear (plus existing cloud/live/gift entries) to the real open handlers**
- [x] **P2.T2: Implement the unified bottom Compass Ribbon** - covers: FR-2
  - [x] **P2.T2.1: Build partner plate, care actions, tonight's training summary and Advance Day layout**
  - [x] **P2.T2.2: Preserve AP/day/care/training readouts, disabled reasons, advance summary and graduation entry**
- [x] **P2.T3: Implement partner folio popover and training picker interactions** - covers: FR-2, FR-6
  - [x] **P2.T3.1: Add folio toggle/close with rename, stats/condition readouts and focus return**
  - [x] **P2.T3.2: Add training picker program selection, clear behavior, whisper confirmation and keyboard handling**
- [x] **P2.T4: Preserve hints, whispers, toasts, panel accordion and Escape/focus behaviour** - covers: FR-2, FR-7
  - [x] **P2.T4.1: Adapt phone/landscape mutual-exclusion, dock collapse, overflow and focus rescue to the new shell**
  - [x] **P2.T4.2: Restyle hints, callouts, whisper/toast and save-failure notices in Espresso**
- [x] **P2.T5: Update HUD unit tests and capture ranch evidence** - covers: FR-2, FR-7
  - [x] **P2.T5.1: Update shell/dock/plates/accordion tests for the Espresso DOM and keep behavior coverage**
  - [x] **P2.T5.2: Capture desktop + phone ranch screenshots and confirm clean console**

## Phase 3: Creature, Legacy and Handbook Overlays

- **Goal:** Stable, Partner details, Handbook, Gift, Hall of Fame, Retire confirm, Legacy and Nursery render in Espresso with all tabs, data and real actions working.
- **Depends on:** Phase 2
- **Covers:** FR-3, FR-6, FR-7; AC-3, AC-6, AC-7
- **Touches:** `apps/client/src/stable.ts`, `apps/client/src/creature-detail.ts`, `apps/client/src/growth-panel.ts`, `apps/client/src/detail/**`, `apps/client/src/handbook.ts`, `apps/client/src/handbook/**`, `apps/client/src/gift.ts`, `apps/client/src/graduation/**`, `apps/client/src/graduation.css`, `apps/client/src/nursery.css`
- **Verification:** `bun run test:fast && bun run build` plus desktop + phone visual evidence for Stable, Partner details tabs, Handbook tabs, Gift, Hall, Retire confirm, Legacy and Nursery
- **Status:** verified
- **Result:** verified
- **Checkpoint:** e41295ee
- **Evidence:** conductor/tracks/20261220-espresso-trailkeeper-ui/verification/phase-3.md

- [x] **P3.T1: Restyle Stable and Gift overlays in Espresso** - covers: FR-3
  - [x] **P3.T1.1: Convert Stable rows/actions (bring to ranch, rename, empty state) to Espresso layout and styles**
  - [x] **P3.T1.2: Convert Gift modal to Espresso and preserve hatch flow**
- [x] **P3.T2: Restyle Partner details tabs (Stats, Moves, Growth, Training)** - covers: FR-3
  - [x] **P3.T2.1: Rebuild detail sheet header, tabs and Stats/Moves panels in Espresso**
  - [x] **P3.T2.2: Rebuild Growth gates/path preview and Training panels including picker/feedback states**
- [x] **P3.T3: Restyle Coach's Handbook tabs (Chart, Ladder, Moves, Raising, Paths)** - covers: FR-3
  - [x] **P3.T3.1: Convert handbook shell and tab navigation to Espresso**
  - [x] **P3.T3.2: Convert type chart, ladder rules, move lists, raising guidance and path previews while preserving truthful copy**
- [x] **P3.T4: Restyle Hall of Fame, Retire confirm and Legacy flow** - covers: FR-3
  - [x] **P3.T4.1: Convert Hall (champions, scalps, empty states, pair action) and Retire confirm dialog**
  - [x] **P3.T4.2: Convert Legacy choice flow (stable choice, new hatch, perks, continue to Nursery)**
- [x] **P3.T5: Restyle Nursery pairing/preview and update tests/evidence** - covers: FR-3, FR-7
  - [x] **P3.T5.1: Convert Nursery parent cards, species chips, hatch preview and actions to Espresso**
  - [x] **P3.T5.2: Update detail/handbook/graduation/stable tests for Espresso DOM and capture desktop + phone evidence**

## Phase 4: Onboarding, Cup Day, Spar and Battle

- **Goal:** Starter, Cup bracket/coaching/forfeit/results, Battle HUD, Spar setup and Live spar invite render in Espresso with playback, pause/speed, kit/doctrine/notes, start/forfeit and real room flows preserved.
- **Depends on:** Phase 3
- **Covers:** FR-4, FR-6, FR-7; AC-4, AC-6, AC-7
- **Touches:** `apps/client/src/starter.ts`, `apps/client/src/starter.css`, `apps/client/src/cup.ts`, `apps/client/src/cup/**`, `apps/client/src/cup.css`, `apps/client/src/spar.ts`, `apps/client/src/spar/**`, `apps/client/src/spar.css`, `apps/client/src/battleHud.ts`, `apps/client/src/battleUI.ts`, `apps/client/src/battle-hud.css`, `apps/client/src/live/**`, `apps/client/src/app/screens.ts`, `apps/client/src/cup-screens.ts`
- **Verification:** `bun run test:fast && bun run build` plus desktop + phone visual evidence for Starter, Cup bracket/coaching/forfeit/results, Battle HUD, Spar setup and Live invite
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 2789fb16
- **Evidence:** conductor/tracks/20261220-espresso-trailkeeper-ui/verification/phase-4.md

- [x] **P4.T1: Restyle the Starter draft screen in Espresso** - covers: FR-4
  - [x] **P4.T1.1: Convert starter cards, selection state and confirm CTA to Espresso**
  - [x] **P4.T1.2: Preserve starter pick behavior and tests**
- [x] **P4.T2: Restyle Cup bracket, coaching room, forfeit confirm and results** - covers: FR-4
  - [x] **P4.T2.1: Convert bracket board, progression, scouting/entry controls and coach room**
  - [x] **P4.T2.2: Convert forfeit dialog and results/placement/reward surfaces in Espresso**
- [x] **P4.T3: Restyle Battle HUD with pause/speed and playback states** - covers: FR-4
  - [x] **P4.T3.1: Convert fighter plates, HP/range/pips, context bar, verdict banner and control dock to Espresso**
  - [x] **P4.T3.2: Preserve pause/resume, speed toggle, log/replay and reduced-motion states**
- [x] **P4.T4: Restyle Spar setup with kit, doctrine and notes** - covers: FR-4
  - [x] **P4.T4.1: Convert spar sheet, kit picker, doctrine cards, note chips and start action**
  - [x] **P4.T4.2: Preserve loadout gates, kit guard, reset and start/resolve behavior and tests**
- [x] **P4.T5: Restyle Live spar invite real flow and capture evidence** - covers: FR-4, FR-7
  - [x] **P4.T5.1: Convert Live invite create/join/ready/status states to Espresso while keeping real transport/flag gating**
  - [x] **P4.T5.2: Update cup/spar/battle/starter/live tests and capture desktop + phone evidence**

## Phase 5: Account, Boards and Recovery Surfaces

- **Goal:** Settings, Trainer cloud, Leaderboards/ghosts, Recovery, Import confirm, Reset confirm and failure/boot surfaces render in Espresso and preserve offline, error, queue, blocking and confirm behaviour.
- **Depends on:** Phase 4
- **Covers:** FR-5, FR-6, FR-7; AC-5, AC-6, AC-7
- **Touches:** `apps/client/src/settings-modal.ts`, `apps/client/src/hud/settings.ts`, `apps/client/src/cloud/**`, `apps/client/src/board/**`, `apps/client/src/recovery.ts`, `apps/client/src/ui/modal.ts`, `apps/client/src/base.css`
- **Verification:** `bun run test:fast && bun run build` plus desktop + phone visual evidence for Settings, Cloud synced/error/queue, Boards + ghosts, Recovery offer/confirm, Import confirm and Reset confirm
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 2de130e1
- **Evidence:** conductor/tracks/20261220-espresso-trailkeeper-ui/verification/phase-5.md

- [x] **P5.T1: Restyle Settings modal in Espresso** - covers: FR-5
  - [x] **P5.T1.1: Convert motion/camera/sound segments, volume sliders, save tools and new-game section**
  - [x] **P5.T1.2: Preserve reduced-motion, arena camera, mute, volume commit, export/import and reset wiring**
- [x] **P5.T2: Restyle Trainer cloud states and save import confirmation** - covers: FR-5
  - [x] **P5.T2.1: Convert synced/error cards, pending queue, fields/actions and notice copy to Espresso**
  - [x] **P5.T2.2: Convert save import confirm dialog with truthful imported/current summaries and blocking rules**
- [x] **P5.T3: Restyle Leaderboards and ghost section** - covers: FR-5
  - [x] **P5.T3.1: Convert board tabs, rows, status messages and loading/error/empty states**
  - [x] **P5.T3.2: Convert ghost section and spar ghost row while preserving fetch/snapshot behavior**
- [x] **P5.T4: Restyle Recovery offer/confirm and Reset confirm, then update tests/evidence** - covers: FR-5, FR-7
  - [x] **P5.T4.1: Convert corrupt-save recovery dialogs and reset confirm to Espresso with download/reset behavior intact**
  - [x] **P5.T4.2: Update settings/cloud/board/recovery/modal tests and capture desktop + phone evidence**

## Phase 6: Responsive, Accessibility, Legacy CSS Cleanup and UI Regression Migration

- **Goal:** Every screen passes desktop, phone portrait and landscape checks; accessibility and contrast gates pass; superseded broadcast-kit styles are removed; the updated UI regression harness is green.
- **Depends on:** Phase 5
- **Covers:** FR-7, FR-8, FR-9; NFR-3, NFR-4, NFR-5, NFR-6, NFR-7; AC-7, AC-8, AC-9, AC-10
- **Touches:** `apps/client/src/**/*.css`, `apps/client/src/ui/**`, `apps/client/src/base.css`, `scripts/ui-regression/**`, `apps/client/src/**/*.test.ts`
- **Verification:** `bun run verify && bun run build && bun run test:ui:pr`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 1becae3d
- **Evidence:** conductor/tracks/20261220-espresso-trailkeeper-ui/verification/phase-6.md

- [x] **P6.T1: Responsive sweep at 1280x800, 393x852 and 852x393 across every screen family** - covers: FR-7
  - [x] **P6.T1.1: Fix overflow, clipping, occlusion, readable type and short-landscape issues found across surfaces**
  - [x] **P6.T1.2: Confirm modals/popovers/ribbon do not cover interactive controls or the 3D action area on phone**
- [x] **P6.T2: Accessibility, contrast, focus and reduced-motion pass** - covers: FR-7
  - [x] **P6.T2.1: Audit focus-visible, keyboard/Escape return, labels/ARIA and reduced-motion on all restyled surfaces**
  - [x] **P6.T2.2: Update contrast/a11y probes thresholds/selectors for Espresso and record pass evidence**
- [x] **P6.T3: Remove superseded broadcast-kit CSS and dead selectors** - covers: FR-8
  - [x] **P6.T3.1: Delete legacy chamfer/slanted-tab/hex/skew/old-palette rules superseded by Espresso and verify no selector collisions**
  - [x] **P6.T3.2: Add/retain audit tests for single token source and element-hue single source**
- [x] **P6.T4: Migrate UI regression harness to Espresso DOM and pass PR tier** - covers: FR-9
  - [x] **P6.T4.1: Update probes, actions, scenario selectors and screenshots in `scripts/ui-regression/**`**
  - [x] **P6.T4.2: Run `bun run test:ui:pr` and `bun run test:ui:smoke`; capture evidence and fix any failures**

## Phase 7: Integrated Evidence and Documentation Sync

- **Goal:** Final quality gate is green, every screen has fresh responsive screenshot evidence with a clean console, docs describe Espresso and bundled fonts, and no sim/save/scene changes exist.
- **Depends on:** Phase 6
- **Covers:** FR-9, FR-10; AC-10, AC-11, AC-12
- **Touches:** `conductor/product-guidelines.md`, `conductor/tech-stack.md`, `README.md`, `scripts/ui-regression/README.md`, `conductor/tracks/20261220-espresso-trailkeeper-ui/verification/**` (docs primary-executed; phase policy denies `conductor/**` except verification evidence)
- **Verification:** `bun run verify && bun run build && bun run test:ui:pr`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** bbe031fd
- **Evidence:** conductor/tracks/20261220-espresso-trailkeeper-ui/verification/phase-7.md

- [x] **P7.T1: Sync docs for Espresso visual system and bundled fonts** - covers: FR-10
  - [x] **P7.T1.1: Update product-guidelines visual language amendment (Espresso replaces broadcast-kit)**
  - [x] **P7.T1.2: Update tech-stack client UI section, root README and UI regression README**
- [x] **P7.T2: Capture final screenshot and console evidence for every screen** - covers: FR-9, FR-10
  - [x] **P7.T2.1: Capture desktop + phone portrait + landscape stills for all screen families and key states**
  - [x] **P7.T2.2: Record console-clean results and no-overflow checks in phase evidence**
- [x] **P7.T3: Run final gate and record parity/no-diff evidence** - covers: FR-8, FR-9, FR-10
  - [x] **P7.T3.1: Run `bun run verify && bun run build && bun run test:ui:pr`, confirm module caps and one Espresso system remain**
  - [x] **P7.T3.2: Confirm `packages/sim`, save schema, server and scene/atmosphere files unchanged and summarize evidence**

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F1, F2, F3, F4.
- **Depends on:** Phase 7
- **Covers:** F1, F2, F3, F4
- **Touches:** `.opencode/agents/conductor-phase.md`, `apps/client/src/live/**`, `apps/client/src/hud/**`, `apps/client/src/hud.ts`, `apps/client/src/ui/**`, `apps/client/src/mock/showcase.ts`, `apps/client/src/mock.css`, `apps/client/src/battleHudParts.ts`, `apps/client/src/battleHud.ts`, `apps/client/src/battleHud.test.ts`, `conductor/tracks/20261220-espresso-trailkeeper-ui/**`
- **Verification:** `bun run verify && bun run build && bun run test:ui:pr`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 77720802
- **Evidence:** conductor/tracks/20261220-espresso-trailkeeper-ui/verification/phase-R1.md

- [x] **R1.T1: Resolve F1 — record Tower-authorized agent config change in track scope** — covers: F1
- [x] **R1.T2: Resolve F2 — replace stale Live invite gate note with player-facing optionality copy + test** — covers: F2
- [x] **R1.T3: Resolve F3 — remove dead migration seams and stale broadcast docblocks** — covers: F3
- [x] **R1.T4: Resolve F4 — expose battle context line to assistive tech** — covers: F4
