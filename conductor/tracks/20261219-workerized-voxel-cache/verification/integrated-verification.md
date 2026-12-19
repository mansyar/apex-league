# Integrated Verification — Voxel broker fallback warning test isolation

- **Track:** 20261219-workerized-voxel-cache
- **Date:** 2026-12-19
- **Base commit:** 2510312a (before fix)
- **Fix commit:** 88a0a95d `fix(client): inject fallback warning latch for test isolation`
- **Result:** PASS — serial full suite, fast suite, and `bun run verify` all exit 0.

## Failure and root cause

Serial `bun test --timeout 120000` failed one test:

`apps/client/src/voxel/broker.test.ts` — "falls back on unavailable, constructor,
runtime error, and malformed workers with one warning and identical geometry":
expected `warnings == [GEOMETRY_FALLBACK_WARNING]`, received `[]`.

Root cause: `apps/client/src/voxel/broker.ts` held a module-global
`let fallbackWarned = false` latch. In serial `bun test`, all test files share
one Bun process/module registry, so an earlier test file that triggered broker
fallback consumed the once-per-session warning. `broker.test.ts` then observed
zero warnings. Parallel mode shards files into separate processes, masking the
leak.

## Reproduction before fix

| Command | Exit | Result |
| --- | --- | --- |
| `bun test --timeout 120000 apps/client/src/voxel/` | 0 | 16 pass, 0 fail — did not reproduce: the directory contains only the 3 voxel test files, so broker.test.ts runs before any other consumer of the latch |
| `bun test --timeout 120000 apps/client/src/prop.test.ts apps/client/src/voxel/broker.test.ts` | 1 | 13 pass, 1 fail: `broker.test.ts:504` expected `[GEOMETRY_FALLBACK_WARNING]`, received `[]` |
| full serial run log `.conductor/evidence/20261219-workerized-voxel-cache/full-test-integrated.log` | 1 | same single failure at lines ~61 and 504 as recorded on 2510312a |

Note: the brief's suggested repro (`bun test --timeout 120000 apps/client/src/voxel/`)
did not reproduce on this worktree because the failure requires a prior file in
the same process to consume the shared latch. Reproducing with
`prop.test.ts` (which triggers broker fallback) immediately before the voxel
directory produced the exact reported failure. See `deviations`/`notes`.

## Fix

- `apps/client/src/voxel/broker.ts`: added exported `FallbackWarningState`
  (`{ warned: boolean }`) and optional `GeometryBrokerOptions.fallbackWarningState`.
  Default remains the existing module-global singleton
  (`sessionFallbackWarningState`), so production callers are unchanged and keep
  exactly one warning per session. `warnFallbackOnce(logger, state)` uses the
  resolved latch. Broker file size 10,303 B, within the 12 KB cap. No change to
  fallback geometry, cache, coalescing, or disposal.
- `apps/client/src/voxel/broker.test.ts`: the single-warning test now creates
  `fallbackWarningState = { warned: false }` and passes it to all four failing
  brokers (unavailable, constructor, runtime error, malformed). The assertion
  `expect(warnings).toEqual([GEOMETRY_FALLBACK_WARNING])` is unchanged.

## Verification after fix

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Serial repro (prop + broker) | `bun test --timeout 120000 apps/client/src/prop.test.ts apps/client/src/voxel/broker.test.ts` | 0 | 14 pass, 0 fail (309 expects) |
| Serial voxel dir | `bun test --timeout 120000 apps/client/src/voxel/` | 0 | 16 pass, 0 fail (981 expects, 3 files) |
| Fast suite | `bun run test:fast` | 0 | 5006 pass, 2 skip, 0 fail (5008 tests / 335 files) |
| Full serial suite (§5 gate) | `bun test --timeout 120000` | 0 | 5370 pass, 2 skip, 0 fail (5372 tests / 484 files) |
| Verify | `bun run verify` | 0 | typecheck clean (1,873 files / 6 projects); parallel 5370 pass, 2 skip, 0 fail; biome 15 pre-existing warnings, 0 errors; determinism gate OK |

## Acceptance note

- AC-6 test isolation: fixed. `broker.test.ts` injects a fresh latch and no
  longer depends on cross-file execution order; serial full suite passes.
- Production semantics unchanged: default broker construction uses the
  module-global singleton latch, preserving one warning per session.
- No new dependencies; no changes to production callers.

## Deviations

None. Only `apps/client/src/voxel/broker.ts` and
`apps/client/src/voxel/broker.test.ts` changed. `creature.test.ts` and
`prop.test.ts` were audited: they assert `warnings.every(...)` and
`warnings.length <= 1`, not an exact count, and pass in serial mode without
isolation changes; they are outside the allowed test paths anyway.

## Notes

- The suggested repro command scoped only to `apps/client/src/voxel/` is
  order-dependent and did not fail standalone; the cross-file serial repro with
  `prop.test.ts` before `broker.test.ts` reproduced the exact failure.
- The module cap test (`module-cap.test.ts`) passes; broker.ts is 10,303 bytes
  (cap 12,288).

## Primary integrated verification

Primary (conductor-implement orchestrator) independent runs on head 713c5663 (after INT-FIX commits 88a0a95d, 713c5663):

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| test (serial full) | \un test --timeout 120000\ | 0 | 5370 pass / 2 skip / 0 fail, 484 files (692,357 expect calls) |
| check | \un run check\ (via verify) | 0 | Typecheck clean |
| verify_phase | \un run verify && bun run build\ | 0 | verify 0 (parallel suite + Biome + determinism gate OK); build 0 |
| lint | \un run lint\ | 0 | Biome 15 pre-existing warnings in untouched files, no errors |

Logs: .conductor/evidence/20261219-workerized-voxel-cache/{full-test,verify,build,lint}-after-fix.log. Pre-fix serial failures (2 runs, same single broker-latch test) documented above; parallel verify was green throughout, confirming the process-shared latch root cause.
