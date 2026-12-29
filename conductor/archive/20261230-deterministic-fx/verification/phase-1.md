# Phase 1 Verification Report — Deterministic Bursts, Shake & Roster Idle Phase

- **Track:** `20261230-deterministic-fx` — Deterministic FX, Trail Ribbons, and Wave-6 Move FX Completeness
- **Phase:** `1` — Deterministic Bursts, Shake & Roster Idle Phase
- **Date:** `2026-12-29`
- **Branch:** `chore/20261230-deterministic-fx`
- **Base commit:** `f4e671dff116604fad41460311d2be765c0438d4`
- **Head commit:** `d256d0b1af8334c8328c9e6752272f238c3618f0`
- **Result:** `verified`

## Task Commits

| Task | Description | Commit |
| --- | --- | --- |
| `P1.T1` | Replace `Math.random()` in `apps/client/src/fx/bursts.ts` with pure deterministic hash/counter reset on `disposeAll()`, with determinism & audit tests | `309df1b0` |
| `P1.T2` | Replace `Math.random()` in `apps/client/src/camera/shake.ts` with pure golden-angle phase counter reset on `clear()`, with `shake.test.ts` | `7948ab08` |
| `P1.T3` | Replace `Math.random()` in `apps/client/src/roster.ts` with `phaseHash(HOME_X * away, 0, info.seed)`, with determinism & audit tests | `d256d0b1` |

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| setup | `bun install --frozen-lockfile` | `0` | Installed 83 workspace packages in clean worktree (8.21s) |
| unit (TDD red) | `bun test apps/client/src/fx/bursts.test.ts apps/client/src/camera/shake.test.ts apps/client/src/roster.test.ts` | `1` | 24 pass, 11 fail — all 9 new determinism/no-`Math.random` assertions failed before implementation (plus 2 `roster.test.ts` voxel Box3 tests hit default 5s timeout under contention) |
| unit (targeted) | `bun test apps/client/src/fx/bursts.test.ts apps/client/src/camera/shake.test.ts apps/client/src/roster.test.ts` | `0` | 35 pass, 0 fail, 249 expect() calls across 3 files (7.78s) |
| static (typecheck) | `bun run check` (inside `bun run verify`) | `0` | No type errors in 2,232 files across 6 projects (1016.44ms) |
| unit (full suite) | `bun test --parallel --timeout 120000` (inside `bun run verify`) | `0` | 6,244 pass, 2 skip, 0 fail across 613 files (135.84s) |
| static (lint/format) | `biome check` (inside `bun run verify`) | `0` | Checked 1,434 files in 1,303ms; 0 errors, 25 pre-existing warnings |
| determinism | `bun run gate:determinism` (inside `bun run verify`) | `0` | 91 `determinism gate OK` checks (90 creature GLBs + 5-prop seed-42 digest manifest byte-identical) |
| static (build) | `bun run build` | `0` | Vite production client build succeeded (523 modules, 1.61s) |

Full verification command executed verbatim:

```sh
bun test apps/client/src/fx/bursts.test.ts apps/client/src/camera/shake.test.ts apps/client/src/roster.test.ts && bun run verify && bun run build
```

Exit code: `0`.

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| `AC-1` | Two fresh `createBurstLayer` instances given identical `spawn()` sequences produce bit-identical fragment velocities and `swayPhase` values (and reset identically after `disposeAll()`); `bursts.ts` contains no `Math.random`. | `apps/client/src/fx/bursts.test.ts` (`deterministic burst scatter (FR-1, AC-1)`: identical trajectories/sway, `disposeAll()` reset, key variance across element/ring/position, raw `/Math\.random/` source audit) | `pass` |
| `AC-2` | Two fresh `createCameraShake` instances kicked with identical strengths produce identical camera positions across identical `(t, dt, "arena")` updates (and reset identically after `clear()`); `shake.ts` contains no `Math.random`. | `apps/client/src/camera/shake.test.ts` (`deterministic camera shake (FR-2, AC-2)`: identical replay, `clear()` reset, anchor settle & `"ranch"` mode guard, advancing phase per kick, raw `/Math\.random/` source audit) | `pass` |
| `AC-3` | Calling `buildSpot` with the same `CastInfo` and `away` returns identical `phase` values; `roster.ts` contains no `Math.random`. | `apps/client/src/roster.test.ts` (`deterministic combatant idle phase (FR-3, AC-3)`: exact match to `phaseHash(HOME_X * away, 0, info.seed)`, distinct across `away` and `seed`, raw `/Math\.random/` source audit) | `pass` |
| `NFR-1` | Touched non-test client modules stay ≤ 16 KB raw bytes. | `bursts.ts` = 11,144 B, `shake.ts` = 2,848 B, `roster.ts` = 8,691 B (also enforced by `apps/client/src/module-size.test.ts` inside `bun run verify`) | `pass` |
| `NFR-2` | Zero per-frame heap allocations added inside `bursts.ts` or `shake.ts`. | `unitHash`/`elementSalt` execute only in `spawn()` (not `burstStep()`); `shake.ts` uses scalar `shakeSeq`/`shakePhase` with zero allocations in `update()` | `pass` |
| `NFR-3` | Frozen boundaries (`packages/sim/**`, `packages/voxel/**`, `apps/server/**`) remain untouched; `bun run gate:determinism` passes byte-identically. | `git diff --stat -- packages/sim packages/voxel apps/server apps/client/src/live/invite.ts` returned empty; `bun run gate:determinism` passed 91/91 checks | `pass` |

## Evidence Paths

- Verification report: `conductor/tracks/20261230-deterministic-fx/verification/phase-1.md`
- Tests:
  - `apps/client/src/fx/bursts.test.ts`
  - `apps/client/src/camera/shake.test.ts`
  - `apps/client/src/roster.test.ts`

## Deviations

- None. All edits stayed strictly within `Touches`.

## Notes

- First verification attempt failed `bun run check` on a test-only type literal (`"orbit"` → `"ranch"` in `apps/client/src/camera/shake.test.ts`); second attempt passed `check` and all 6,244 tests but failed `biome check` on one wrapped line in `apps/client/src/fx/bursts.ts`. Both were fixed within the 2-retry policy and the final verbatim verification command exited `0`.
- `apps/client/src/roster.ts` imports `phaseHash` via the `./scene-logic` barrel, matching `scene-setup.ts` and the barrel contract tested by `apps/client/src/scene-logic.test.ts`.
- `apps/client/src/fx/bursts.ts`, `apps/client/src/camera/shake.ts`, and `apps/client/src/roster.ts` contain zero occurrences of `Math.random` (even in comments).
- `apps/client/src/live/invite.ts` remains intentionally untouched per spec.
- This phase has no user-facing layout or visual-change layer (pure determinism replacement); visual checks are assigned to Phase 2.

## Primary verification

- **Targeted tests:** `bun test apps/client/src/fx/bursts.test.ts apps/client/src/camera/shake.test.ts apps/client/src/roster.test.ts` — exit `0` (35 pass, 0 fail, 249 expect() calls, 6.52s)
- **Typecheck:** `bun run check` — exit `0` (0 type errors in 2,232 files across 6 projects)
- **Lint/format:** `bun run lint` — exit `0` (1,434 files checked, 0 errors, 25 pre-existing warnings)
- **Build:** `bun run build` — exit `0` (523 modules transformed, 518ms)
- **Frozen boundaries:** `git diff f4e671df..HEAD -- packages/sim packages/voxel apps/server apps/client/src/live/invite.ts` — empty
- **Result:** accepted (diff reviewed: clean pure hash/counter math, zero per-frame allocations, zero `Math.random` occurrences)
