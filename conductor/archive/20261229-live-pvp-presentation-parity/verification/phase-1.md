# Phase 1 Verification — Live PvP Presentation Parity

- **Track:** `20261229-live-pvp-presentation-parity` — Live PvP Presentation Parity
- **Phase:** 1 — Pure stream-to-step adapter & `duplicate_code` room-entry fix
- **Date:** 2026-12-29
- **Branch:** `feat/20261229-live-pvp-presentation-parity`
- **Base commit:** `4cd27a3311312766396cda2a262b286a4d7198e5`
- **Head commit:** `17d822f6` (`c4c77241` P1.T1, `17d822f6` P1.T2)
- **Result:** `verified`

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| setup | `bun install --frozen-lockfile` | 0 | Installed workspace dependencies in fresh worktree (83 packages, 3.03 s). |
| unit (red) | `bun test apps/client/src/live/step-adapter.test.ts apps/client/src/live/state.test.ts` | 1 | Expected TDD failures before implementation (`duplicate_code` unclassified/unmapped; `./step-adapter` missing). |
| unit + static | `bun test apps/client/src/live/step-adapter.test.ts apps/client/src/live/state.test.ts && bun run check && bun run lint` | 0 | 19 pass, 0 fail (96 expects, 66 ms); 0 type errors across 2,231 files; Biome checked 1,431 files with 0 errors (25 pre-existing unrelated warnings). |
| module-size | `bun test apps/client/src/module-size.test.ts` | 0 | 5 pass, 0 fail (`step-adapter.ts` 10,737 B, `state.ts` 4,110 B; both ≤ 16,384 B cap). |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | `apps/client/src/live/step-adapter.test.ts` verifies opening `maxHp` capture, deduplicated `projectile` launch emission (`startup`/`active` with `STREAM_MOVE_IDS[moveIdx - 1]` and legacy `moveIdx === 0` fallback), HP-drop → `melee`/`impact` steps with accurate `damage` and mirror-safe `trainerId` keys, legacy/empty/stale/out-of-order/zero-HP snapshots, and terminal `verdict` steps (`ko`/`forfeit`/`draw`). | `apps/client/src/live/step-adapter.ts`, `apps/client/src/live/step-adapter.test.ts` (10/10 tests pass) | verified |
| AC-6 (Phase 1 slice) | `apps/client/src/live/state.test.ts` proves `isRoomEntryError("duplicate_code") === true` and `errorCopy("duplicate_code")` returns coach copy without echoing the raw code. (Invite modal unlock/retry wiring is covered in Phase 2.) | `apps/client/src/live/state.ts`, `apps/client/src/live/state.test.ts` (9/9 tests pass) | verified |

## Evidence Paths

- `apps/client/src/live/step-adapter.ts` (10,737 bytes, DOM-free, zero I/O)
- `apps/client/src/live/step-adapter.test.ts`
- `apps/client/src/live/state.ts` (4,110 bytes)
- `apps/client/src/live/state.test.ts`
- `conductor/tracks/20261229-live-pvp-presentation-parity/verification/phase-1.md`

## Deviations

- None. All edits stayed strictly within Phase 1 `Touches` (`packages/sim/**`, `packages/voxel/**`, `apps/server/**`, and Conductor state files untouched).

## Notes

- Ran `bun install --frozen-lockfile` because `node_modules` was absent in the fresh worktree (leaving `bun.lock` untouched).
- `step-adapter.ts` reads `readFrame` with the monotonic `step` argument so it works seamlessly with both 1-step server live snapshots (`createLiveFight().snapshot()` returns `steps: 1` with caller-supplied `step`) and multi-step streams.
- Zero-HP opening snapshots return `null` without latching `maxHp: 0`, allowing Phase 2 to safely skip `BattleHud.show` when a bout ends before its first valid frame.
- Both `projectile` and `impact` steps carry `moveId`, `element`, `actorKey` (`trainerId`), and progressive `hpAfter` keyed by `trainerId`, matching `BattleHud.update`, `staging.applyStep(step, false)` (`denseMode`), `shouldTriggerArenaKoPulse`, and `audio.playStepCue`.
- Ran `bunx biome format --write` on `step-adapter.ts` and `step-adapter.test.ts` only; pre-existing Biome warnings in unrelated files were left untouched.

## Primary verification

- **Targeted command:** `bun test apps/client/src/live/step-adapter.test.ts apps/client/src/live/state.test.ts && bun run check && bun run lint` — exit `0` (19 pass, 0 fail, 96 expects, 0 type errors across 2,231 files, Biome 0 errors / 25 pre-existing warnings).
- **Full phase gate:** `bun run verify && bun run build` — exit `0` (typecheck, full parallel suite, Biome, voxel determinism gate, and Vite production build).
- **Scope & state checks:** Clean working tree, all implementation files inside `Touches`, zero `conductor/**` or `.env*` violations, zero edits to `packages/sim`, `packages/voxel`, or `apps/server`.
- **Squashed checkpoint:** `432f2d48`
- **Result:** `verified`
