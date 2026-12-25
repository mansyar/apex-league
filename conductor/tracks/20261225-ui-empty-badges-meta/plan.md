# Empty States, Badge Consistency & Technical Metadata Polish — Implementation Plan

> **Branch:** `feat/20261225-ui-empty-badges-meta`
> **Base:** `main` @ `95c609739a70364337295a73fb191f6dede8b84c`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Shared primitives, badge/empty-state migration, and metadata humanization

- **Goal:** Add `kit-badge` and `kit-empty` to `ui/kit.ts` + `ui/kit.css` using `tokens.css` variables only, migrate all audited static badges and sparse empty states across Boards, Ghosts, Hall, Nursery, Stable, Cup, and HUD, and humanize all audited player-facing technical metadata (including `ghostPreviewLine` via `getMove().displayName`), with unit tests and `bun run verify && bun run build` green.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, FR-5, NFR-1, NFR-2, NFR-4, AC-1, AC-2, AC-3, AC-4, AC-5
- **Touches:** `apps/client/src/ui/**`, `apps/client/src/board/**`, `apps/client/src/graduation/**`, `apps/client/src/hud/**`, `apps/client/src/cup/**`, `apps/client/src/cloud/**`, `apps/client/src/stable*.ts`, `apps/client/src/spar/**`, `apps/client/src/detail/**`, `apps/client/src/handbook/**`, `apps/client/src/**/*.css`, `apps/client/src/**/*.test.ts`, `conductor/tracks/20261225-ui-empty-badges-meta/verification/phase-1.md`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **P1.T1: Add shared `kit-badge` and `kit-empty` primitives** — covers: FR-1, NFR-2
  - [x] **P1.T1.1: Export `badge()` and `emptyState()` from `apps/client/src/ui/kit.ts` with semantic tones (`neutral`, `outline`, `accent`, `gold`) and optional eyebrow/hint support**
  - [x] **P1.T1.2: Style `.kit-badge` and `.kit-empty` in `apps/client/src/ui/kit.css` using `tokens.css` variables only (zero raw hexes, no interactive hover/focus styling on static badges, both files <= 16 KB) and add co-located unit tests**
- [x] **P1.T2: Migrate static badges and sparse empty states** — covers: FR-2, FR-3, FR-5, NFR-4
  - [x] **P1.T2.1: Audit and migrate all static read-only badges away from `kit-tab` / ad-hoc tag classes (`board-ghost-badge`, `graduation-perk`, `nursery-trait`, affinity pill, `hall-entry-side`, `cup-you-tag`, read-only HUD stage/phase pills) to `kit-badge`, leaving interactive tabs on `kit-tab` and `mock/` untouched**
  - [x] **P1.T2.2: Migrate sparse empty states across Boards, Ghosts, Hall (Champions + Scalps), Nursery placeholder, Stable, and any additional audited list to `kit-empty` with warm coach-voice next-step copy and updated unit tests**
- [x] **P1.T3: Humanize player-facing technical metadata** — covers: FR-4, FR-5, NFR-1
  - [x] **P1.T3.1: Update `ghostPreviewLine` (via `getMove(id)?.displayName`, title-cased graceful fallback for unknown future IDs, clean capitalization/separators) and audit/humanize any other raw IDs or snake_case strings across Boards, Ghosts, Stable, Hall, Nursery, and Cloud**
  - [x] **P1.T3.2: Add/update unit tests pinning humanized metadata formatting, unknown-move fallback, empty/missing fields, and zero raw snake_case leaks; record the full audit inventory in `verification/phase-1.md` and run `bun run verify && bun run build`**

**Result:** verified
**Checkpoint:** 7ba09197
**Evidence:** conductor/tracks/20261225-ui-empty-badges-meta/verification/phase-1.md

## Phase 2: Visual evidence, UI regression verification, and scope proof

- **Goal:** Verify migrated empty states, badges, and humanized metadata visually at `1440×900`, `393×852`, and `852×393` with zero console errors/warnings and no horizontal scroll, pass UI regression smoke/relevant PR tiers (updating only selectors intentionally changed by the migration), and confirm final invariants & scope proof.
- **Depends on:** Phase 1
- **Covers:** FR-6, NFR-1, NFR-2, NFR-3, NFR-4, NFR-5, AC-6
- **Touches:** `scripts/ui-regression/**` (only if an existing selector/assertion tracks a migrated class or copy), `conductor/tracks/20261225-ui-empty-badges-meta/verification/phase-2.md`, `.conductor/evidence/20261225-ui-empty-badges-meta/**`
- **Verification:** `bun run verify && bun run build && bun run test:ui:smoke` (plus relevant PR UI tiers covering migrated screens) and Playwright desktop/portrait/landscape screenshot + console + overflow check
- **Status:** verified

- [x] **P2.T1: Align UI regression checks if needed and run smoke** — covers: FR-6, NFR-4
  - [x] **P2.T1.1: Check `scripts/ui-regression/` for selectors/assertions tied to migrated classes or copy (updating only what moved) and run `bun run test:ui:smoke`**
  - [x] **P2.T1.2: Run any relevant UI regression tier covering migrated modal/empty/badge surfaces**
- [x] **P2.T2: Capture visual evidence across desktop and mobile** — covers: FR-6, NFR-3, NFR-5
  - [x] **P2.T2.1: Capture `1440×900`, `393×852`, and `852×393` screenshots of key migrated empty states, badges, and ghost metadata rows with zero console errors/warnings, contrast checks, and `scrollWidth == clientWidth`**
  - [x] **P2.T2.2: Record screenshot paths, console output, and layout/contrast observations in `verification/phase-2.md`**
- [x] **P2.T3: Confirm final invariants and scope proof** — covers: FR-6, NFR-1, NFR-2, NFR-5, AC-6
  - [x] **P2.T3.1: Verify zero changes outside client/UI-regression/docs/evidence paths, confirm `SAVE_VERSION = 27` / `SIM_VERSION = 4` / zero new hexes outside `tokens.css` / all module caps green, and run `bun run verify && bun run build` if any selector changed**

**Result:** verified
**Checkpoint:** b5160e6c
**Evidence:** conductor/tracks/20261225-ui-empty-badges-meta/verification/phase-2.md

## Phase R1: Review Fixes

- **Goal:** Resolve Round 1 review findings F1, F2, F3, and F4.
- **Depends on:** Phase 2
- **Covers:** F1, F2, F3, F4
- **Touches:** `apps/client/src/graduation-ceremony.css`, `apps/client/src/nursery.css`, `apps/client/src/ranch-topbar.css`, `apps/client/src/graduation/**/*.test.ts`, `apps/client/src/ui/kit.test.ts`, `conductor/tracks/20261225-ui-empty-badges-meta/verification/phase-R1.md`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **R1.T1: Resolve F1 — restore dashed border & radius on `.hall-entry.is-empty`** — covers: F1
- [x] **R1.T2: Resolve F2 — raise `.nursery-trait` selector specificity to `.kit-badge.is-outline.nursery-trait`** — covers: F2
- [x] **R1.T3: Resolve F3 — add unit tests for Hall (Champions + Scalps) and Nursery `.kit-empty` transitions + CSS guards for F1/F2** — covers: F3
- [x] **R1.T4: Resolve F4 — update `.day-sub .phase-tab:not(.is-outline)` to `.day-sub .phase-tab.is-gold` with comment** — covers: F4

**Result:** verified
**Checkpoint:** 826392d7
**Evidence:** conductor/tracks/20261225-ui-empty-badges-meta/verification/phase-R1.md
