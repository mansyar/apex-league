# Redesign Draft Day starter screen as an in-world 3D clearing ceremony — Implementation Plan

> **Branch:** `feat/20261230-draft-day-ceremony`
> **Base:** `main` @ `fa3d3e5cbb0a67e44787e6b93f67c6d66f63ac05`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Open Clearing Layout, Select-vs-Commit UX & Typography

- **Goal:** Rebuild `starter.ts` and `starter.css` into a transparent top-title + bottom-docked selection ribbon with live preview hook, no duplicate names, `≥11px` type, `≥44px` tap targets, and explicit CTA commit.
- **Depends on:** none
- **Covers:** FR-1, FR-3, NFR-1, NFR-2, NFR-3, AC-1, AC-3
- **Touches:** `apps/client/src/starter.ts`, `apps/client/src/starter.css`, `apps/client/src/starter*.test.ts`, `scripts/ui-regression/**` (only if starter-ranch cell clicks a card expecting instant commit)
- **Verification:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 40c095f2
- **Evidence:** conductor/tracks/20261230-draft-day-ceremony/verification/phase-1.md

- [x] **P1.T1: Fix duplicate name, add `onPreview` hook, and separate select from commit** — covers: FR-2, FR-3, AC-3
  - [x] **P1.T1.1: Update `starter.ts` so card `click`/`pointerenter`/`focus` select & call `onPreview(speciesId)` while `Begin with <Species>` commits `onChoose(selectedId)`.**
  - [x] **P1.T1.2: Remove duplicate species name stacking and add `aria-pressed` / keyboard semantics.**
- [x] **P1.T2: Redesign `starter.css` into transparent clearing view + responsive bottom dock** — covers: FR-1, FR-3, NFR-1, NFR-3, AC-1, AC-3
  - [x] **P1.T2.1: Keep center 3D ranch open across `1280×720`, `393×852`, and `852×393`; leave `.graduation-overlay` untouched.**
  - [x] **P1.T2.2: Enforce `≥11px` font sizes and `≥44px` interactive control heights.**
- [x] **P1.T3: Add/update unit tests for starter select-vs-commit and preview callback** — covers: FR-2, FR-3, AC-2, AC-3

## Phase 2: Live 3D Starter Preview, Arrival Ceremony & Visual Verification

- **Goal:** Render the focused starter live on the ranch clearing via `sceneSync` (zero `camera/rig.ts` edits), play arrival ceremony + dawn chime on confirm, and verify across desktop & mobile viewports.
- **Depends on:** Phase 1
- **Covers:** FR-2, FR-4, NFR-1, NFR-2, NFR-4, AC-1, AC-2, AC-4
- **Touches:** `apps/client/src/main.ts` (starter block & cloud-adopt dismissal only), `apps/client/src/app/scene-sync.ts` (if preview seam lives there), `apps/client/src/scene-sync*.test.ts`, `scripts/ui-regression/**` (if needed for `starter-ranch` commit button)
- **Verification:** `bun run verify && bun run build` plus Playwright `starter-ranch` screenshots at `1280×720`, `393×852`, and `852×393`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 89f2240a
- **Evidence:** conductor/tracks/20261230-draft-day-ceremony/verification/phase-2.md

- [x] **P2.T1: Wire live starter preview through `sceneSync` and handle cloud-adopt / rapid-switch cleanup** — covers: FR-2, AC-2
  - [x] **P2.T1.1: Show focused starter baby creature using deterministic seed while Draft Day is open; clear preview on choose or cloud adoption.**
  - [x] **P2.T1.2: Trigger `scene.startPlayCeremony()` (full motion only) and existing `dawn` care chime (unmuted) on confirm.**
- [x] **P2.T2: Verify `starter-ranch` UI regression and capture 3-viewport screenshots** — covers: FR-1, FR-2, NFR-4, AC-1, AC-2, AC-4

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F1, F2, F3, L1, L2, and L3.
- **Depends on:** Phase 2
- **Covers:** F1, F2, F3, L1, L2, L3
- **Touches:** `apps/client/src/starter.ts`, `apps/client/src/starter.css`, `apps/client/src/starter.test.ts`, `apps/client/src/app/scene-sync.ts`, `apps/client/src/app/scene-sync.test.ts`, `apps/client/src/main.ts`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** d75880d0
- **Evidence:** conductor/tracks/20261230-draft-day-ceremony/verification/phase-R1.md

- [x] **R1.T1: Decouple hover preview from committed selection and add `aria-live` readout** — covers: F1, L2
- [x] **R1.T2: Guard ranch creature visibility and post-confirm arrival ceremony** — covers: F2, F3
- [x] **R1.T3: Add `.is-hidden` selector guard and remove redundant reduced-motion CSS** — covers: L1, L3
