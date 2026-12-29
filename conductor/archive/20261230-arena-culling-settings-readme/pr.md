## Summary

Skips wasted per-frame arena uniform, haze, and glow updates while the arena is hidden in ranch mode (re-anchoring `lastTime` cleanly on show so pulse decay never spikes), polishes Settings modal typography (`≥11 px`), right-aligned slider rows, and card radii/padding in `apps/client/src/base.css`, and syncs stale Phase 2 and Phase 4 roadmap rows in `README.md`.

## Track

- **ID:** `20261230-arena-culling-settings-readme`
- **Type:** `chore`
- **Spec:** [`conductor/archive/20261230-arena-culling-settings-readme/spec.md`](conductor/archive/20261230-arena-culling-settings-readme/spec.md)
- **Plan:** [`conductor/archive/20261230-arena-culling-settings-readme/plan.md`](conductor/archive/20261230-arena-culling-settings-readme/plan.md)
- **Review:** [`conductor/archive/20261230-arena-culling-settings-readme/review.md`](conductor/archive/20261230-arena-culling-settings-readme/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Arena Culling, Settings Chrome Polish & README Sync | Skip hidden arena updates in ranch mode, polish Settings modal chrome in `base.css`, refresh Phase 2 / Phase 4 rows in `README.md` | verified | `6229da96` | Two minimal outside-`Touches` test updates (`arena-timing.test.ts`, `arena-hardening.test.ts`) to opt into `setBlend(1)` before testing visible updates |
| R1: Review Fixes (`F1`) | Add unit test covering hidden-arena `pulseEnergy()` and `grade.current.update()` gating | verified | `4d9fb8c1` | Trivial-Fix Fast Path (Medium test-only finding, 1 file) |

## Requirements

- [x] `FR-1` — Skip hidden `arenaSink.update()` / `arena.update()` calls at `blend <= 0.001` and re-anchor `lastTime` cleanly on show (tests: `apps/client/src/scene/frame.test.ts`, `apps/client/src/arena/arena-build.test.ts`)
- [x] `FR-2` — Raise `.setting-copy span`, `.settings-box .kit-chip.settings-seg`, and `.settings-save-meta` to `≥11px`, right-align `.settings-slider-row` on desktop, normalize `16px` radii/padding across Settings cards (test: `apps/client/src/css-size.test.ts` + visual captures)
- [x] `FR-3` — Mark Phase 2 `Done` and record PR #137 / PR #138 in Phase 4 inside `README.md` (test: `scripts/doc-truth.test.ts`)
- [x] `NFR-1` — All touched non-test client modules and `base.css` (`14,307 B`) stay ≤ `16,384 B`
- [x] `NFR-2` — Zero per-frame allocations introduced in `scene/frame.ts` or `arena.ts`
- [x] `NFR-3` — Frozen boundaries (`packages/sim`, `packages/voxel`, `apps/server`) untouched; `gate:determinism` byte-identical
- [x] `AC-1`–`AC-4` — All acceptance criteria verified across unit, static, determinism, build, and visual layers

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| unit | `bun test apps/client/src/scene/frame.test.ts apps/client/src/arena/arena-build.test.ts apps/client/src/css-size.test.ts scripts/doc-truth.test.ts` + full `bun test --parallel --timeout 120000` (6254 pass / 0 fail; post-R1 `frame.test.ts` 9 pass / 0 fail) | pass | `conductor/archive/20261230-arena-culling-settings-readme/verification/integrated.md` |
| lint | `bun run lint` (Biome checked 1435 files, 0 errors) | pass | `conductor/archive/20261230-arena-culling-settings-readme/verification/phase-R1.md` |
| typecheck | `bun run check` (0 errors in 2,232 files) | pass | `conductor/archive/20261230-arena-culling-settings-readme/verification/phase-R1.md` |
| determinism | `bun run gate:determinism` (byte-identical across all creature GLBs and 5 props seed 42) | pass | `conductor/archive/20261230-arena-culling-settings-readme/verification/integrated.md` |
| build | `bun run build` (`@apex/client` built in 492 ms) | pass | `conductor/archive/20261230-arena-culling-settings-readme/verification/phase-R1.md` |
| visual | Playwright Chromium (`1280×720`, `393×852`, `852×393`, 0 console errors, 0 overflow, ≥11 px fonts) | pass | `conductor/archive/20261230-arena-culling-settings-readme/verification/phase-1.md` |

## Media

Captured from `apps/client/dist` at commit `6229da96` (no CSS or app code changed after `6229da96`):

- Settings modal — desktop (`1280×720`):
  ![Settings modal desktop](https://github.com/user-attachments/assets/71e768d4-a4b3-405e-9f30-540851b4ccf1)
- Settings modal — phone portrait (`393×852`):
  ![Settings modal phone portrait](https://github.com/user-attachments/assets/ea998fed-d71f-43e8-9c6d-b0d7a827c179)
- Settings modal — phone landscape (`852×393`):
  ![Settings modal phone landscape](https://github.com/user-attachments/assets/edf6a64e-5aff-4bcf-808e-173bdf5f30ac)

## Review

- **Verdict:** `PASS`
- **Rounds:** 1 (post-fix `PASS`)
- **Fixed:** 1 finding (`F1` — Medium test gap for hidden-arena `pulseEnergy()` / `grade.current.update()` gating)
- **Accepted/deferred:** 0

## Deviations and risks

- `apps/client/src/arena/arena-timing.test.ts`: added `handle.setBlend(1)` to four visible-update tests and updated the hidden-update assertion (`uArenaTime.value === 2.25`).
- `apps/client/src/arena/arena-hardening.test.ts`: added `handle.setBlend(1)` to the hidden-tab resume test.
- Both deviations are minimal updates explicitly anticipated by `spec.md` Edge Cases.

## Follow-ups

- none (pre-existing out-of-scope observations noted in `review.md`: modal footer `DONE` button text alignment, `.failure-eyebrow` `9px` outside Settings, `arena.ts` `pulse()` updating `pulseState` while hidden).

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>
```

No save-schema, Live protocol, server, or voxel artifact changes.
