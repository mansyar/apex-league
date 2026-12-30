# Review: Redesign Draft Day starter screen as an in-world 3D clearing ceremony

- **Track:** `20261230-draft-day-ceremony`
- **Type:** `feature`
- **Branch:** `feat/20261230-draft-day-ceremony`
- **Range:** `fa3d3e5cbb0a67e44787e6b93f67c6d66f63ac05..455f648984352b7d962ae55b5aa323c80d81cea5`
- **Date:** `2026-12-30T04:07:04Z`
- **Verdict:** `PASS`

## Summary

The Draft Day redesign cleanly transforms the first-run starter screen into an unobstructed golden-hour 3D clearing ceremony across desktop (`1280×720`), phone portrait (`393×852`), and phone landscape (`852×393`). Visually inspected screenshots confirm zero HUD bleed, crisp scrim legibility, zero duplicate species names, `≥11px` typography, `≥44px` interactive targets, and a live Ember Drake → Bramble Ox voxel swap; `starter.css` scopes every selector cleanly with zero hardcoded hexes, `.graduation-overlay` and `.nursery-overlay` remain untouched, all touched files stay under the 16 KB cap, and parallel-track files (`camera/rig.ts`, `dense-*.ts`, `staging.ts`, `audio/**`, `app/runtime.ts`) are untouched. All six Round 1 findings (`F1`–`F3`, `L1`–`L3`) were fixed in Phase R1 (`d75880d0`) and verified resolved in Round 2 delta re-review with zero new findings.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| typecheck | `bun run check` (via `bun run verify`) | pass | `verification/integrated.md` (reused from `89f2240a`) |
| unit | `bun test --parallel --timeout 120000` (via `bun run verify`) | pass | `verification/integrated.md` (reused from `89f2240a`) |
| lint & format | `biome check` (via `bun run verify`) | pass | `verification/integrated.md` (reused from `89f2240a`) |
| determinism | `bun run gate:determinism` (via `bun run verify`) | pass | `verification/integrated.md` (reused from `89f2240a`) |
| build | `bun run build` | pass | `verification/integrated.md` (reused from `89f2240a`) |
| visual | `UI_SCENARIO=starter-ranch UI_VIEWPORT=desktop bun scripts/ui-regression/run.ts` | pass | `verification/integrated.md` (`RESULT pass 1/1`, 30 a11y pairs) |
| visual | 3-viewport Draft Day Playwright capture | pass | `verification/integrated.md` (4 screenshots clean) |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 / AC-1 | P1.T2, P2.T2 | `starter.css`, 3-viewport Playwright capture | covered |
| FR-2 / AC-2 | P1.T1, P2.T1 | `scene-sync.test.ts`, Drake→Ox screenshots (see `F2`) | covered |
| FR-3 / AC-3 | P1.T1, P1.T2, P1.T3 | `starter.test.ts`, DOM measurements (see `F1`) | partial |
| FR-4 / AC-4 | P2.T1 | `main.ts`, `scene-sync.test.ts` (see `F3`) | partial |
| NFR-1 | P1–P2 | `module-size.test.ts`, `css-size.test.ts` (all ≤ 16 KB) | covered |
| NFR-2 | P1–P2 | `git diff --name-only` (parallel-track files untouched) | covered |
| NFR-3 | P1.T1 | `starter.test.ts`, `resolveMotionPref`, `body.is-reduced` (see `L2`, `L3`) | covered |
| NFR-4 | P2.T2 | `starter-ranch/desktop` (`RESULT pass 1/1`) | covered |

## Findings

### Critical

- None.

### High

- None.

### Medium

- **F1 — `pointerenter` silently changes the committed starter selection and CTA target**
  - **File:** `apps/client/src/starter.ts:94`
  - **What:** `pointerenter` calls `onSelect(species)`, overwriting `selected`, `aria-pressed`, `.is-selected`, and the CTA label (`Begin with <Species>`).
  - **Why:** On desktop `1280×720`, moving the mouse diagonally from `Ember Drake` or `Bramble Ox` toward the right-aligned CTA sweeps across `Tide Axolotl`, silently changing the starter the CTA commits right before clicking.
  - **Fix:** Decouple hover preview from committed selection: on `pointerenter`, call `handlers.onPreview?.(species.id)` without mutating `selected`, `aria-pressed`, or the CTA label; revert preview to `selected.id` on `pointerleave` from the grid. Keep `selected` owned by `click`, `focus`, and arrow keys. Update `starter.test.ts`.
  - **Requirement:** FR-3, AC-2, AC-3
  - **Test gap:** Verify `pointerenter` previews without changing committed selection/CTA label and `pointerleave` reverts preview to `selected.id`.

- **F2 — `mountWithProps` unconditionally forces `setRanchCreatureVisible(true)` during non-preview syncs**
  - **File:** `apps/client/src/app/scene-sync.ts:92`
  - **What:** `mountWithProps` calls `scene.setRanchCreatureVisible(true)` after `scene.setCreature(...)` resolves, even on normal `syncScene()` calls.
  - **Why:** If a player enters Spar/Cup while a post-confirm `syncScene()` is still in flight or `cloud.sync.adoptWith` fires mid-battle, completing `mountWithProps` can show the ranch creature while `app-in-arena` is active.
  - **Fix:** Pass an explicit `showCreature` boolean into `mountWithProps` and accept `isInArena?: () => boolean` on `SceneSyncOptions`; call `setRanchCreatureVisible(true)` only for `previewStarter` or when replacing an active preview outside the arena. Wire `isInArena: () => app.classList.contains("app-in-arena")` in `main.ts`.
  - **Requirement:** FR-2, FR-4
  - **Test gap:** Test that a `syncScene()` completing while `isInArena()` is true (or without an active preview) does not call `setRanchCreatureVisible(true)`.

- **F3 — Post-confirm arrival ceremony fires even when sync is superseded, fails, or player enters the arena**
  - **File:** `apps/client/src/main.ts:321-328`
  - **What:** `void synced.then(...)` calls `scene.startPlayCeremony()` even when `syncScene()` was superseded by a newer `syncToken`, rejected in `setCreature`, or completed after entering Spar/Cup.
  - **Why:** `mountWithProps` swallows rejections and early-returns when `token !== syncToken`, so `synced` always fulfills.
  - **Fix:** Add an optional `onMounted?: () => void` callback on `syncScene()` that fires only when `creatureWork` resolves and `token === syncToken`; in `main.ts`, guard `store.get().creature === chosenCreature`, `!app.classList.contains("app-in-arena")`, and `!resolveMotionPref(store.get().settings.reducedMotion)` before calling `scene.startPlayCeremony()`.
  - **Requirement:** FR-4, AC-4
  - **Test gap:** Test that superseded and rejected `syncScene()` calls do not invoke `onMounted`.

### Low

- **L1 — `.starter-overlay:not(.graduation-overlay)` matches `.is-hidden` specificity**
  - **File:** `apps/client/src/starter.css:20-32`
  - **What:** Base rule shares specificity `(0, 2, 0)` with `.starter-overlay.is-hidden` and loads after `kit-controls.css`.
  - **Why:** Defensive risk if a non-graduation `.starter-overlay` ever toggles `.is-hidden`.
  - **Fix:** Add `.starter-overlay:not(.graduation-overlay).is-hidden { display: none; }` right after the base rule.
  - **Requirement:** defensive CSS
  - **Test gap:** none.

- **L2 — Mobile `.starter-detail` readout lacks `aria-live`**
  - **File:** `apps/client/src/starter.ts:144-163`
  - **What:** `.starter-detail` dynamically swaps partner flavor, temperament, and moves without `aria-live`.
  - **Why:** Screen-reader users cycling starters on mobile won't automatically hear updated descriptions.
  - **Fix:** Set `aria-live="polite"` and `aria-atomic="true"` on `.starter-detail`.
  - **Requirement:** NFR-3
  - **Test gap:** Assert live-region attributes in `starter.test.ts`.

- **L3 — Redundant local `@media (prefers-reduced-motion: reduce)` block**
  - **File:** `apps/client/src/starter.css:529-538`
  - **What:** Duplicates the global reduced-motion rule in `kit-meters.css:262-270` without mentioning `body.is-reduced`.
  - **Why:** Minor redundancy and potential reader confusion.
  - **Fix:** Remove the duplicate block (relying on `kit-meters.css` global rules for both `body.is-reduced` and `prefers-reduced-motion`).
  - **Requirement:** NFR-3
  - **Test gap:** none.

## Overrides

- None.

## Plan compliance

Both phases (`40c095f2`, `89f2240a`) are verified with checkpoints and evidence; all tasks and accepted deviations match the plan contract.

## Out of scope

- Concurrent SwiftShader timeout on `spar-arena/phone-portrait` in `bun run test:ui:smoke` (unrelated to Draft Day).
- WebGL boot failure path (`main.ts:81-87` throws before mounting `starter`).
- Staging all 3 starters simultaneously on the ranch (explicitly deferred out of scope).

## Debt

- None. All Round 1 findings (`F1`–`F3`, `L1`–`L3`) were resolved in Phase R1 (`d75880d0`) and verified in Round 2.

## Doc sync

`none` — no save-schema, dependency, server/API, module-boundary, or product-policy changes; Draft Day implements existing Espresso Trailkeeper and mobile-bar guidelines.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 3 | 3 | 0 |
| 2 | PASS | 0 | 0 | 0 | 0 | 6 |
