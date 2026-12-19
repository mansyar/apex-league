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

## Review fix round 1

Mandatory-review round 1 (PASS WITH FINDINGS) — all three findings fixed; production behavior changes limited to the findings.

### F1 (Medium, FR-5/AC-6) — worker payload identity cross-check

- Commit: `eda3e9af` `fix(client): reject mismatched worker geometry payloads`
- `apps/client/src/voxel/broker.ts`: `handleWorkerMessage` now cross-checks a success payload against the in-flight request on `seed` (`payload.seed === request.seed`), resolved `stage` (`request.stage ?? "baby"` for creatures, `null` for props), and resolved `grid` (explicit `request.grid` else the asset default from `archetypes`/`props`, matching `geometryCacheKey` in `protocol.ts`). Any mismatch calls `failWorker()` exactly like the assetId mismatch (terminates worker, one fallback warning, synchronous fallback geometry).
- Test: `apps/client/src/voxel/broker.test.ts` — new test "worker success with a mismatched seed, stage, or grid triggers fallback" replies `ok: true` with `computeGeometry` of a same-asset request with a different seed and stage; asserts worker termination, exactly one `GEOMETRY_FALLBACK_WARNING`, and `expectPayloadEqual` against the synchronous `computeGeometry(request)` for the requested seed. Existing `echoPayload` helper now reports the request's resolved grid, and fake unknown prop ids in the LRU/coalescing fixtures were replaced with real prop registry ids (fixtures only; assertions unchanged).

### F2 (Low, FR-3) — same-seed `setProps` waits for in-flight scatter

- Commit: `178c7c8d` `fix(client): await in-flight scenery scatter on same-seed setProps`
- `apps/client/src/scene/dressing.ts`: tracks `pendingScenery: { seed, promise } | null`; when `scenerySeed === visualSeed`, returns the pending scatter promise if that seed is still in flight, otherwise `Promise.resolve()` as before. Cleared on settlement (guarded by seed + token) and on `dispose()`.
- Test: `apps/client/src/roster.test.ts` — new test "a repeated same-seed call while its scatter is in flight waits for the mount": `setProps(101)` twice against the deferred broker, the second call creates no new requests (26 total), its promise has not resolved after a microtask, and it resolves only after the scatter requests are answered and `ranch-scenery` mounts.

### F3 (Low, NFR-6) — catch `bootPreview` setup failures

- Commit: `954047bc` `fix(client): catch bootPreview setup failures at call site`
- `apps/client/src/preview.ts`: `bootPreview().catch((error: unknown) => { console.error(error) })` at the single call site; loader build failures are still handled inside `createPreviewLoader`.
- Test: `apps/client/src/preview.test.ts` — source audit asserts the call-site `.catch` handler exists.

### Module sizes (12 KB cap)

| Module | Bytes | Cap |
| --- | ---: | ---: |
| `apps/client/src/voxel/broker.ts` | 10,918 | 12,288 |
| `apps/client/src/scene/dressing.ts` | 7,603 | 12,288 |
| `apps/client/src/preview.ts` | 10,964 | 12,288 |

### Verification (synchronous foreground, all exit 0)

| # | Command | Exit | Summary |
| --- | --- | --- | --- |
| 1 | `bun test --timeout 120000 apps/client/src/voxel/broker.test.ts apps/client/src/roster.test.ts apps/client/src/preview.test.ts` | 0 | 44 pass, 0 fail (397 expects; 3 files) |
| 2 | `bun run test:fast` | 0 | 5008 pass, 2 skip, 0 fail (5010 tests / 335 files) |
| 3 | `bun run check` | 0 | no type errors (1,873 files / 6 projects) |
| 4 | `bun run verify` | 0 | typecheck clean; parallel 5373 pass, 2 skip, 0 fail (5375 tests / 484 files); biome 15 pre-existing warnings, 0 errors; determinism gate OK |
| 5 | `bun run build` | 0 | `@apex/client` Vite production build (460 modules) |

### Deviations

None affecting production scope. Test-fixture updates in `broker.test.ts` (resolved grid in `echoPayload`; real prop ids instead of arbitrary strings in cache/coalescing fixtures) were required because the new grid identity check rejects payloads for unknown props, which cannot occur in production.
