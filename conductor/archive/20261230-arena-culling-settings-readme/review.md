# Review: Arena Culling, Settings Chrome Polish, and README Roadmap Sync

- **Track:** `20261230-arena-culling-settings-readme`
- **Type:** `chore`
- **Branch:** `chore/20261230-arena-culling-settings-readme`
- **Range:** `9c764faadd64b6ad38b1ccfd1f1d9677fef1ddee..f4e23e1c08798253eabfb5b1da2105fe00d0359b`
- **Date:** `2026-12-29T20:39:25.537Z`
- **Verdict:** `PASS`

## Summary

All functional requirements, module-size caps (`arena.ts` 8,618 B, `types.ts` 7,839 B, `frame.ts` 8,336 B, `base.css` 14,307 B), visual checks (desktop `1280×720`, phone portrait `393×852`, phone landscape `852×393`), determinism gate, and `README.md` roadmap updates match `spec.md` and `plan.md` cleanly with zero regressions. Round 1 surfaced one Medium test-gap finding (`F1`), resolved via the Trivial-Fix Fast Path in `apps/client/src/scene/frame.test.ts` (`verification/phase-R1.md`). All configured checks pass; ready for PR.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static | `bun run check`, `bun run lint`, `bun run build` | pass | Reused from `verification/integrated.md` (`6229da96`) |
| unit | Targeted (43/43) + full `bun test --parallel --timeout 120000` (6254 pass / 0 fail) | pass | Reused from `verification/integrated.md` (`6229da96`) |
| determinism | `bun run gate:determinism` | pass | Reused from `verification/integrated.md` (`6229da96`) |
| visual | Playwright Chromium (`1280×720`, `393×852`, `852×393`) | pass | Reused from `verification/integrated.md` (`6229da96`) |
| coverage | `none` | n/a | Not configured |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1 (`arena.ts`, `scene/types.ts`, `scene/frame.ts`) | `frame.test.ts` (incl. `F1` fix), `arena-build.test.ts`, `arena-timing.test.ts`, `arena-hardening.test.ts` | covered |
| FR-2 | P1.T2 (`base.css`) | `css-size.test.ts`, Playwright visual checks (`1280×720`, `393×852`, `852×393`) | covered |
| FR-3 | P1.T3 (`README.md`) | `scripts/doc-truth.test.ts` | covered |
| NFR-1 | P1.T1, P1.T2 | `module-size.test.ts` / `css-size.test.ts` (all ≤ 16,384 B) | covered |
| NFR-2 | P1.T1 | Code inspection (`lastTime = null`, boolean check, zero allocations) | covered |
| NFR-3 | P1.T1–P1.T3 | Empty diff on `packages/sim`, `packages/voxel`, `apps/server`; `gate:determinism` pass | covered |
| AC-1 | P1.T1 | `frame.test.ts`, `arena-build.test.ts` | covered |
| AC-2 | P1.T2 | `css-size.test.ts`, visual PNGs + assertions | covered |
| AC-3 | P1.T3 | `README.md` diff + `scripts/doc-truth.test.ts` | covered |
| AC-4 | P1.T1–P1.T3 | `bun run verify && bun run build` exit 0, empty frozen-boundary diff | covered |

## Findings

### Critical

- none

### High

- none

### Medium

- **F1 — Missing unit test for hidden-arena `pulseEnergy()` and grade energy gating** *(resolved in `verification/phase-R1.md`)*
  - **File:** `apps/client/src/scene/frame.ts:140`
  - **What:** The diff adds an `arenaVisible` guard to the `grade?.current` branch (`arenaVisible && arenaSink?.pulseEnergy ? arenaSink.pulseEnergy() : 0`), but `apps/client/src/scene/frame.test.ts` never passes a `grade` host field or a `pulseEnergy` stub, leaving the new branch untested.
  - **Why:** If `arenaVisible &&` were later dropped from `frame.ts:141`, no test in `frame.test.ts` would catch stale `pulseEnergy()` reads or non-zero energy passed to `grade.current.update()` while hidden. Under `strict: true`, missing coverage on a newly introduced branch should be fixed before PR.
  - **Fix:** Extend `createHost` in `apps/client/src/scene/frame.test.ts` to accept an optional `grade?: { current: ArenaGrade | null }` stub and assert that while `group.visible === false`, `pulseEnergy()` is not called and `grade.current.update` receives `energy === 0`, then resumes reading `pulseEnergy()` when `group.visible === true`.
  - **Requirement:** FR-1
  - **Test gap:** `apps/client/src/scene/frame.test.ts` does not assert `pulseEnergy()` skipping or `grade.current.update(time, reduced, 0)` when `arenaSink.group.visible === false`.

### Low

- none

## Overrides

- none

## Plan compliance

Matches `plan.md` and `spec.md` across `P1.T1`–`P1.T3` (`FR-1`..`FR-3`, `NFR-1`..`NFR-3`, `AC-1`..`AC-4`). Two minor outside-`Touches` test updates (`apps/client/src/arena/arena-timing.test.ts`, `apps/client/src/arena/arena-hardening.test.ts`) are minimal `handle.setBlend(1)` / hidden-update expectation adjustments explicitly anticipated by `spec.md` Edge Cases and accepted in `verification/phase-1.md`.

## Out of scope

- Pre-existing visual observation: modal footer `DONE` button text sits slightly left of center inside its pill on desktop (untouched by this diff).
- Pre-existing `.failure-eyebrow` font-size `9px` in `apps/client/src/base.css:93` (outside Settings modal scope).
- Pre-existing `apps/client/src/arena.ts:206` `pulse()` still updates `pulseState` when called while hidden (`applyPulse()` scales by `blendValue` so glows remain 0; outside `update()` culling scope).

## Debt

- none

## Doc sync

`none` — Round 1 fix (`F1`) is test-only; no spec, tech-stack, product, or guideline contracts changed.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 1 | 0 | 1 |
| 1 (post-fix) | PASS | 0 | 0 | 0 | 0 | 1 |
