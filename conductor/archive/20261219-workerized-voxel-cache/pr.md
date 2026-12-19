## Summary

Moves runtime voxelization and meshing off the main thread into a Web Worker behind an LRU geometry broker (default capacity 64, in-flight coalescing, latest-wins stale disposal, one-warning synchronous fallback). Creature/prop builders gain async siblings over the broker, and the ranch, arena/staging, dressing/scene-sync, gallery, and preview paths all migrate to stale-safe async builds with byte-identical geometry parity; committed GLBs remain determinism baselines only.

## Track

- **ID:** `20261219-workerized-voxel-cache`
- **Type:** `refactor`
- **Spec:** [`conductor/archive/20261219-workerized-voxel-cache/spec.md`](conductor/archive/20261219-workerized-voxel-cache/spec.md)
- **Plan:** [`conductor/archive/20261219-workerized-voxel-cache/plan.md`](conductor/archive/20261219-workerized-voxel-cache/plan.md)
- **Review:** [`conductor/archive/20261219-workerized-voxel-cache/review.md`](conductor/archive/20261219-workerized-voxel-cache/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Worker pipeline, broker, fallback | Transferable worker payload, LRU broker, coalescing, stale-safe fallback | verified | `c2cf9284` | Pure `handleGeometryMessage` seam + injectable transport tested; real Worker via build chunk + UI smoke |
| 2: Async creature and prop builders | `buildCreatureGroupAsync`/`buildPropGroupAsync` over the broker, per-object buffer clones | verified | `96d21264` | Sync builders preserved |
| 3: Ranch, arena, and props migration | Roster/staging/scene/dressing/scene-sync on async builders, latest-wins | verified | `c55c9875` | Two test files outside Touches updated to await async `buildSpot` |
| 4: Dev tools, docs, evidence | Gallery/preview migration, UI smoke, timing evidence, docs sync | verified | `69396d99` (+ docs `80a5614a`) | P4.T2/T3 primary-executed per plan; champion sync compute ~283 ms median now off-thread |

Integrated-verification fix: injectable fallback-warning latch (`88a0a95d`) — serial full-suite runs exposed cross-file latch leakage; production one-warning-per-session semantics unchanged.

## Requirements

- [x] `FR-1` — Worker-backed geometry pipeline with transferable payloads (test: `apps/client/src/voxel/compute.test.ts`, `broker.test.ts`)
- [x] `FR-2` — All runtime builders migrated; no direct main-thread generation outside fallback (test: `roster.test.ts`, `gallery.test.ts` audits)
- [x] `FR-3` — Latest-wins stale-safe async mounting/disposal at every call site (test: `ranch/mount.test.ts`, `preview.test.ts`)
- [x] `FR-4` — LRU geometry cache (default 64) keyed by kind+id+seed+stage+grid, in-flight coalescing (test: `broker.test.ts`)
- [x] `FR-5` — One-warning synchronous fallback on unavailable/constructor/runtime/malformed workers (test: `broker.test.ts` incl. seed/stage/grid mismatch)
- [x] `FR-6` — Sync builders and URL/render behavior preserved (parity suites; UI smoke 3/3)
- [x] `FR-7` — Measured before/after evidence recorded, no brittle threshold (`verification/phase-4.md`)
- [x] `FR-8` — Docs synced for worker/cache architecture and GLB baseline role (`80a5614a`)
- [x] `NFR-1` — Long voxel compute off the main thread; cache hits ~0.02 ms
- [x] `NFR-2` — Byte-identical geometry parity worker vs sync
- [x] `NFR-3` — Headless-testable via injectable broker transport/fake workers
- [x] `NFR-4` — Buffer ownership per mounted object; disposal never invalidates mounted geometry
- [x] `NFR-5` — 12 KB module cap enforced (`voxel/module-cap.test.ts`); no new dependency (empty `package.json`/`bun.lock` diff)
- [x] `NFR-6` — One fallback warning per session; clean error paths (injectable latch, preview boot catch)
- [x] `AC-1`…`AC-10` — covered per `review.md` requirements table

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| unit (serial full) | `bun test --timeout 120000` | pass — 5373 pass / 2 skip / 0 fail | `conductor/archive/20261219-workerized-voxel-cache/verification/integrated-verification.md` |
| fast | `bun run test:fast` | pass — 5008 pass / 2 skip | phase evidence |
| typecheck | `bun run check` | pass | — |
| lint | `bun run lint` | pass (15 pre-existing warnings, untouched files) | — |
| verify_phase | `bun run verify && bun run build` | pass (determinism gate OK; worker chunk emitted) | integrated evidence |
| UI smoke | `bun run test:ui:smoke` | pass 3/3 (desktop + phone-portrait) | `verification/phase-4.md` |

## Review

- **Verdict:** `PASS` (round 1 PASS WITH FINDINGS)
- **Rounds:** 1
- **Fixed:** 3 findings (F1 Medium broker payload identity; F2 Low dressing same-seed promise; F3 Low preview boot catch) + integrated latch fix
- **Accepted/deferred:** 0

## Deviations and risks

- P3: `apps/client/src/face-arena.test.ts` and `apps/client/src/scene-logic/framing.test.ts` (outside Touches) updated only to await the now-async `buildSpot` so the fast suite stays valid.
- P4: plan assigns P4.T2/T3 to primary execution; gallery/preview migration (P4.T1) was subagent-executed with one typecheck rework round.
- Risk: broker payload identity validation now rejects seed/stage/grid mismatches even from the shipped worker if its contract drifts — intentional (failWorker → identical sync fallback), covered by regression tests.

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

No migrations, flags, or data changes: reverting restores the synchronous builders as the only runtime path. Committed GLB baselines are untouched.
