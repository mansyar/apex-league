# Review: Workerized voxel cache

- **Track:** `20261219-workerized-voxel-cache`
- **Type:** `refactor`
- **Branch:** `refactor/20261219-workerized-voxel-cache`
- **Range:** `820a222c1e1640a5a0b23d6824e50ae1556b75bb..86ca38f8` (review round 1 at `9230b624`; fix round 1 commits `eda3e9af`, `178c7c8d`, `954047bc`, evidence `86ca38f8`)
- **Date:** `2026-12-19T23:07:27+11:00`
- **Verdict:** `PASS` (round 1: PASS WITH FINDINGS — all findings fixed and primary re-verified)

## Summary

Phases 1–4 move runtime voxelization/meshing into a Web Worker (`apps/client/src/voxel/`: protocol, pure `computeGeometry` seam, worker entry/handler, LRU broker with coalescing, latest-wins stale disposal, and one-warning synchronous fallback), add async creature/prop builders, migrate ranch/arena/staging/dressing/scene-sync and gallery/preview to stale-safe async paths, and record measured evidence (sync champion-creature compute ~225–283 ms medians now off the main thread; broker cache hits ~0.02 ms) plus UI-smoke parity. §5 integrated verification caught one real defect the parallel suite hid — a module-global fallback-warning latch leaking across test files in serial runs — fixed by an injectable latch (`88a0a95d`) with production semantics unchanged. Round-1 review (conductor-reviewer) returned **PASS WITH FINDINGS**: F1 Medium + F2/F3 Low, all fixed in round 1 and primary re-verified (targeted 44/0, serial full 5373/0, verify/build/lint 0 on `86ca38f8`). No Critical/High findings; no debt recorded.

## Gates (completion checklist)

| Gate | Verdict | Evidence |
| --- | --- | --- |
| A. Verification evidence | pass | All 4 phases verified (`verification/phase-1.md`…`phase-4.md`, each with primary re-runs); integrated evidence `verification/integrated-verification.md` incl. primary serial/verify/build/lint runs on final head |
| B. Review findings resolved | pass | F1/F2/F3 fixed (`eda3e9af`, `178c7c8d`, `954047bc`), primary re-verified; INT-FIX latch isolation (`88a0a95d`) |
| C. Documentation sync | pass | README creatures row, `conductor/tech-stack.md` 2026-12-19 entry, `conductor/workflow.md` verification section (P4.T3, `80a5614a`); `conductor/index.md` checked — no track list to update; `tracks.md` updated at archive |
| D. State consistency | pass | plan.md 12/12 tasks `[x]` with checkpoint/evidence; metadata progress 4/4 phases, 12/12 tasks; checkpoints P1 `c2cf9284`, P2 `96d21264`, P3 `c55c9875`, P4 `69396d99` |
| E. Open debt tracked | pass | No open debt (all findings fixed in-scope); nothing deferred to issues |

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test (serial full) | `bun test --timeout 120000` | pass | 5373 pass / 2 skip / 0 fail, 484 files (primary, final head `86ca38f8`) |
| test (fast) | `bun run test:fast` | pass | 5008 pass / 2 skip / 0 fail (review-fix round) |
| targeted | broker + roster + preview suites | pass | 44 pass / 0 fail (primary re-verification); callee suites 85 pass (reviewer) |
| typecheck | `bun run check` | pass | 1,873 files, 0 errors |
| lint | `bun run lint` | pass | exit 0; 15 pre-existing Biome warnings in untouched files |
| verify | `bun run verify` | pass | check clean; parallel 5373 pass; determinism gate OK |
| build | `bun run build` | pass | Vite build OK; worker chunk emitted (`dist/assets/worker-*.js`) |
| e2e/browser | `bun run test:ui:smoke` | pass | 3/3 (desktop + phone-portrait tiers, clean console), P4 primary |

Plus: runtime direct-generation audit (sync builders/`computeGeometry` reachable only from sync definitions, broker fallback, and shared `compute.ts` — no runtime caller violations); no `package.json`/`bun.lock` diff; all touched modules ≤ 12,288 B (largest: staging.ts 12,114 B; broker.ts 10,918 B after F1 fix).

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1, P1.T2, P2.T1, P2.T2 | `voxel/compute.test.ts`, `voxel/broker.test.ts`, `creature.test.ts`, `prop.test.ts` | covered |
| FR-2 | P3.T1, P3.T2, P4.T1 | `roster.test.ts`, `gallery.test.ts` audits; reviewer grep audit | covered |
| FR-3 | P1.T2, P3.T1, P3.T2, P4.T1 | `ranch/mount.test.ts`, `roster.test.ts`, `preview.test.ts`, `gallery.test.ts`; F2 fix + test | covered |
| FR-4 | P1.T2, P1.T3 | `broker.test.ts` coalescing/LRU; `geometryCacheKey` protocol tests | covered |
| FR-5 | P1.T2, P1.T3 | `broker.test.ts` fallback suites incl. F1 seed/stage/grid mismatch test | covered (F1 fixed) |
| FR-6 | P2.T1, P2.T2, P3.T1, P3.T2, P4.T1 | parity suites; UI smoke 3/3 | covered |
| FR-7 | P4.T2 | `verification/phase-4.md`, `verification/integrated-verification.md` | covered |
| FR-8 | P4.T3 | tech-stack 2026-12-19 entry; workflow.md; README | covered |
| NFR-1 | P1.T2, P4.T2 | cache-hit zero-worker-work test; phase-4 timing medians | covered |
| NFR-2 | P1.T1, P1.T3, P2.T3 | compute/creature/prop parity (byte-identical) | covered |
| NFR-3 | P1.T2, P1.T3 | fake-worker seams; UI smoke | covered |
| NFR-4 | P1.T2, P2.T1, P2.T2, P3.T3 | dispose lifecycle, buffer-copy isolation tests | covered |
| NFR-5 | P4.T3 | `voxel/module-cap.test.ts`; empty package/lockfile diff | covered |
| NFR-6 | P1.T2, P3.T3 | one-warning latch (+ injectable state); F3 boot catch | covered (F3 fixed) |
| AC-1..AC-10 | phases 1–4 | per-phase + integrated evidence tables | covered (AC-6 via F1 fix) |

## Findings

### Critical

- <none>

### High

- <none>

### Medium

- **F1 — Broker accepted well-shaped but seed/stage/grid-mismatched worker payloads instead of falling back** — **fixed** (`eda3e9af`)
  - **File:** `apps/client/src/voxel/broker.ts:250-259`
  - **What:** Identity check covered id/kind/assetId only; a same-asset payload with wrong seed/stage/grid was cached under the requested key and served to all identical future requests, violating FR-5/AC-6 (malformed → identical sync fallback). Unreachable with the shipped worker-handler (echoes the request), but the broker contract must not trust it.
  - **Fix:** Compare `payload.seed`, resolved stage, and resolved grid against the flight request; any mismatch calls `failWorker()` exactly like the assetId mismatch. Regression test added (different-seed/different-stage fake worker → termination, one warning, byte-identical sync geometry).

### Low

- **F2 — Same-seed dressing `setProps` resolved before the in-flight scatter landed** — **fixed** (`178c7c8d`)
  - **File:** `apps/client/src/scene/dressing.ts:117-118`
  - **Fix:** Track the in-flight scatter promise per seed and return it on same-seed calls until settled; regression test in `roster.test.ts` dressing coverage.
- **F3 — Preview boot setup failures became unhandled rejections** — **fixed** (`954047bc`)
  - **File:** `apps/client/src/preview.ts:344`
  - **Fix:** Single `.catch` at the `bootPreview()` call site logging once (NFR-6 clean error paths); loader-internal build-failure handling unchanged.

## Overrides

- <none>

## Plan compliance

All 4 phases and 12 tasks are marked verified with per-phase primary re-runs (`verification/phase-1.md` … `phase-4.md`, each with a `## Primary verification` section) and integrated verification (`verification/integrated-verification.md`, incl. INT-FIX and review-fix rounds). Accepted deviations: P3 two test files outside Touches (`face-arena.test.ts`, `scene-logic/framing.test.ts`) updated only to await the now-async `buildSpot`; P4.T2/T3 primary-executed per plan. No task is marked complete without verification.

## Out of scope

- Real-browser Worker exercised only via UI smoke (starter ranch/arena/gallery paths) plus injectable-transport unit seams; no dedicated worker-timing harness beyond the recorded timing script (`.conductor/evidence/20261219-workerized-voxel-cache/timing.ts`).

## Debt

- <none recorded; F1–F3 and the INT-FIX latch isolation were fixed in-scope, not deferred>

## Doc sync

Done in P4.T3 (`80a5614a`): README creatures row; `conductor/tech-stack.md` dated 2026-12-19 entry (supersedes the 2026-11-25 "no cache or worker" note for the client runtime; generator/`@apex/voxel` unchanged); `conductor/workflow.md` determinism/verification section (worker parity, cache semantics, stale disposal, fallback, GLBs as baselines only). `conductor/index.md` carries no per-track list requiring update. `conductor/tracks.md` updated at archive.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 1 | 2 | 3 (F1 `eda3e9af`, F2 `178c7c8d`, F3 `954047bc`; primary re-verified on `86ca38f8`) |

## Integration state

- Branch `refactor/20261219-workerized-voxel-cache`, base `main` @ `820a222c`; checkpoints P1 `c2cf9284`, P2 `96d21264`, P3 `c55c9875`, P4 `69396d99`; integrated fix `88a0a95d`; review fixes `eda3e9af`/`178c7c8d`/`954047bc`.
- All configured commands pass on final head (see Verification). Ready for archive and PR.
- **Ready for archive:** `true`
