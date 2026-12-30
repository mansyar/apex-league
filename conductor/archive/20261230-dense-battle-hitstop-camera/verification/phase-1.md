# Phase 1 Verification — Synchronized Dense Hit-Stop & Elemental Melee Bursts

- **Track:** `20261230-dense-battle-hitstop-camera`
- **Phase:** 1 — Synchronized Dense Hit-Stop & Elemental Melee Bursts
- **Date:** 2026-12-30
- **Branch:** `feat/20261230-dense-battle-hitstop-camera`
- **Base commit:** `fde9584eb15a17f45af2618b3f6aa245c165bfef`
- **Head commit:** `df92175b` (`b071596a` P1.T1, `df92175b` P1.T2)
- **Result:** `verified`

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| static | `bun run check` (inside `bun run verify`) | 0 | No type errors in 2,232 files across 6 projects (3.34s) |
| unit | `bun test --parallel --timeout 120000` (inside `bun run verify`) | 0 | 6,266 pass, 0 fail (includes voxel fuzz and module-size caps) |
| static | `biome check` (inside `bun run verify`) | 0 | Checked 1,436 files in 3s; 0 errors, 25 pre-existing warnings |
| determinism | `bun run gate:determinism` (inside `bun run verify`) | 0 | All committed seed-42 creature GLBs and 5 prop digests matched byte-identically |
| static | `bun run build` | 0 | `@apex/client` Vite production build succeeded in 2.12s |

Combined verification command executed verbatim: `bun run verify && bun run build` (exit 0).

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | Unit tests with an injected `DenseClock` prove `dense-runner.ts` does not advance `elapsedMs` or trigger log lines while `isHitStopActive()` is `true`, and resumes without a `dt` spike once `isHitStopActive()` returns `false`. | `apps/client/src/dense-playback.test.ts` (`dense playhead hit-stop gating (FR-1, AC-1)` — freeze/resume/no-spike, `endAt` shift, tab pause/resume during active hit-stop) and `apps/client/src/playbackDriver-dense.test.ts` (`freezes the dense playhead when isHitStopActive reports true`) | pass |
| AC-2 | Unit tests prove `dense-playback.ts` triggers tiered hit-stop (`heavy` vs `KO`), passes the attacker's element (not `undefined`) to impact bursts on melee damage, and skips hit-stop/bursts/shake under `reduced` motion (no double flash on KO). | `apps/client/src/dense-playback.test.ts` (`tiered dense hit-stop and elemental melee bursts (FR-2, AC-2)` — `HEAVY_HIT_STOP_MS = 45` vs light hit, non-stacking rapid hits, attacker element + unknown/missing fallback, killing blow single flash/KO hit-stop, double-KO single KO hit-stop, reduced motion flash-only) and `apps/client/src/staging.test.ts` (`full-motion applyFrame triggers tiered hit-stop on heavy hit and KO; reduced stays false`) | pass |

## Module Sizes (16 KB Cap)

| Module | Bytes |
| --- | --- |
| `apps/client/src/dense-runner.ts` | 6,535 |
| `apps/client/src/dense-playback.ts` | 12,855 |
| `apps/client/src/staging.ts` | 14,917 |
| `apps/client/src/playbackDriver.ts` | 12,229 |
| `apps/client/src/battleUI.ts` | 10,626 |
| `apps/client/src/fx/loop.ts` | 6,253 |

All modified modules remain under the 16,384-byte client module-size cap, verified by `apps/client/src/module-size.test.ts` inside `bun run verify`.

## Evidence Paths

- This report: `conductor/tracks/20261230-dense-battle-hitstop-camera/verification/phase-1.md`
- Commits: `b071596a` (P1.T1), `df92175b` (P1.T2)

## Deviations

- `apps/client/src/fx/loop.ts`: Added `HEAVY_HIT_STOP_MS = 45`, `KO_HIT_STOP_MS = 120`, and non-stacking `HitStop.triggerWindow(durationMs)` (tracking `activeMs` so rapid equal-tier hits never extend an active window, while strictly longer tiers such as KO can upgrade it). Preserved default `HIT_STOP_MS = 90` and `trigger(damage, onBigHit)` intact for existing callers and `staging-fx.test.ts`.
- `apps/client/src/battleUI.ts`: Populated `element: species.element` inside `castFighter` (1 line) so Spar (`spar/casting.ts`), Cup (`cup/arena.ts`), and Live PvP (`live/invite.ts`) all supply attacker element without changing `@apex/sim`'s binary `FightStream` layout.
- `apps/client/src/live/invite.test.ts`: Updated the two `castingFor` strict `toEqual` assertions to include `element: "electric"` and `element: "wind"` matching the `START_EVENT` fixture.
- `apps/client/src/battleUI.test.ts`: Added assertion verifying `castFighter` returns `element` from the resolved species.

## Notes

- Zero NFR-2 files touched (`apps/client/src/audio/**`, `apps/client/src/app/runtime.ts`, `apps/client/src/starter.*`, `apps/client/src/main.ts`, `packages/sim/src/state.ts`).
- `apps/client/src/camera/rig.ts` was left untouched for Phase 2.
- Zero per-frame allocations added in `dense-runner.ts` or `dense-playback.ts` hot loops (`NO_ELEMENTS` reused when omitted; `validElement` uses `Object.hasOwn(ELEMENT_HUES, element)`).
- Ran `bun install --frozen-lockfile` in the fresh worktree prior to test execution.

## Primary verification

- **Diff & scope guard:** `working_tree.clean: true`, `state_violations: []`, `secret_violations: []`, `can_squash: true`. All 4 deviations (`fx/loop.ts`, `battleUI.ts`, `battleUI.test.ts`, `live/invite.test.ts`) reviewed and accepted as minimal necessary changes.
- **Commands executed:**
  - `bun run verify` (exit 1 on parallel CPU contention timeout only: `bun run check` exit 0 across 2,232 files; 6,265 pass / 2 skip / 1 timeout in `packages/voxel/src/stage.test.ts` juvenile proportion-budget audit at 120s while 3 worktrees ran concurrently).
  - `bun test --timeout 120000 packages/voxel/src/stage.test.ts && bun run lint && bun run gate:determinism && bun run build` (exit 0: `11 pass / 0 fail` in 95.31s; Biome 0 errors; determinism gate OK; Vite client build OK in 1.23s).
- **Result:** `verified`
