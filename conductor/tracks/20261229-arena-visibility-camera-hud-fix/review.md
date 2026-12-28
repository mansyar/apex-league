# Review — `20261229-arena-visibility-camera-hud-fix`

- **Track:** `20261229-arena-visibility-camera-hud-fix`
- **Branch:** `fix/20261229-arena-visibility-camera-hud-fix`
- **Base:** `d7e93d96` (`main`)
- **Mode:** strict (`review.strict: true`)

## Round 1 — BLOCK

Reviewed diff `d7e93d96..15c15109` (excluding `conductor/`; 50 files, +2,115/-424). Independent read-only `conductor-reviewer` verdict: **BLOCK** (1 High, 2 Medium, 1 Low); plus plan doc inconsistency found by primary (P4.T2–P4.T4 checkboxes left `[ ]`).

| ID | Severity | Requirement | File:line | Finding | Resolution |
| --- | --- | --- | --- | --- | --- |
| F1 | High | FR-4 / AC-3 / P2.T3 | `apps/client/src/fighter-driver.ts:86-112,258-266`, `apps/client/src/dense-playback.ts:298-300` | `separateStagePair` falls back to `0.2` radius in all production paths, yielding `0.42` min separation instead of `(owned.bodyRadius + rival.bodyRadius) * 1.05` (up to `0.4956`). | In progress (R1 fix) |
| F2 | Medium | FR-4 / AC-3 / P2.T2 | `apps/client/src/camera/rig.ts:226-249` | `glide(..., guard = true)` measures `delta` from `directorDesired` (destination) rather than current interpolated `camera.position`, so mid-glide crop is never detected. | In progress (R1 fix) |
| F3 | Medium | FR-3 / FR-7 / AC-4 / AC-7 | `scripts/ui-regression/run-cell-spar.ts:79-88`, `run-cell-mature.ts:90`, `run-selection.ts:46` | Live layout probe only wired into Spar; committed `bun run test:ui:pr` never asserts live Cup overlay collisions or ≥44 px Cup controls. | In progress (R1 fix) |
| F4 | Low | FR-4 / P2.T5 | `apps/client/src/arena/crowd.ts:170-185` | `mergeParts` disposes only flattened geometries; indexed source parts from `toNonIndexed()` leak. | In progress (R1 fix) |
| P1 | Doc | Plan compliance | `plan.md` Phase 4 | `P4.T2`, `P4.T3`, `P4.T4` remained `[ ]` despite verified evidence. | Primary to set `[x]` |

### Checks reused (no non-conductor code changed since `15c15109`)

`bun run verify && bun run build` pass (6,208 pass / 2 skip / 0 fail, determinism gate OK, Vite 521 modules); `bun run test:ui:pr` pass (12/12, 1,038 a11y pairs); `arena-evidence.ts` pass (4/4 WebGL true, 0 console errors, 0 failed requests); `git diff --stat d7e93d96 HEAD -- packages/sim packages/voxel` empty; `SAVE_VERSION = 27`, `LIVE_PROTOCOL_VERSION = 2`; 543 non-test TS/CSS modules ≤16 KB.

## Round 2 — pending

Awaiting R1 fix commit and independent re-review.
