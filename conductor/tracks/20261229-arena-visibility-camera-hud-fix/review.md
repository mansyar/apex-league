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

## Round 2 — PASS

Fix commit: `1487b2bf` (`fix(client): address strict review findings (F1-F4)`). Independent strict re-review over `d7e93d96..1487b2bf` verdict: **PASS WITH FINDINGS** (all F1–F4 resolved with genuine regression tests; one Low plan-doc sync item F5, resolved by primary below). Zero Critical/High/Medium findings.

| ID | Severity | Resolution |
| --- | --- | --- |
| F1 | High | **Resolved.** `separateStagePair` takes explicit `radiusA`/`radiusB` (defaulting from vectors); `fighter-driver.ts:263-264` and `dense-playback.ts:300-305` pass live `bodyRadius`; production-path clinch tests assert ≥`0.4956` XZ separation for `0.236`/`0.236` radii. |
| F2 | Medium | **Resolved.** `rig.ts:227` computes `delta` from interpolated `camera.position`; `camera/rig.test.ts` asserts mid-glide crop snap. |
| F3 | Medium | **Resolved.** `spar-probe.ts:158-227` adds live Cup layout probes wired into PR-tier `run-cell-accordion.ts` and `run-cell-mature.ts`; violations and zero-sample failures propagate into `scenarioFound`; `arena-evidence.test.ts:293-348` proves collision and touch-target propagation. Deviation: `run-selection.ts` tier pinned at 12 cells by `run.test.ts`/`harness.test.ts`/`workflow.test.ts`, so Cup assertions were added to the PR-tier accordion scenario instead of changing the shard contract. |
| F4 | Low | **Resolved.** `crowd.ts:171-177` disposes indexed originals immediately after `toNonIndexed()`; flattened parts disposed once at `crowd.ts:192`. |
| F5 (Round 2 Low) | Low | **Resolved.** `plan.md` P4.T2–P4.T4 marked `[x]`, Phase R1 Review Fixes block recorded as verified at `1487b2bf`; `conductor/product-guidelines.md` synced with the arena visibility / battle HUD contract. |

### Round 2 checks (all exit 0)

`bun run verify` — 6,212 pass / 2 skip / 0 fail, tsc 2,228 files clean, Biome 0 errors (25 pre-existing warnings), determinism gate OK; `bun run build` — 521 modules; `bun run test:ui:pr` — 12/12 cells, 1,029 a11y pairs, live Cup probe passing in PR tier; `bun scripts/ui-regression/arena-evidence.ts --out .conductor/evidence/review-r1/arena-evidence` — 4/4 cells `webgl: true`, 0 console errors, 0 failed requests; focused regression tests 77 pass / 0 fail; module-size/css-size 16 pass / 0 fail; `git diff --stat d7e93d96 HEAD -- packages/sim packages/voxel` empty; `SAVE_VERSION = 27`, `LIVE_PROTOCOL_VERSION = 2`; all non-test TS/CSS modules ≤16 KB.

**Final verdict: PASS (strict).**
