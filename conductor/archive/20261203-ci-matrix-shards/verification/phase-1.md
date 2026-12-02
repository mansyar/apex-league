# Phase 1 verification — Tier selector and filter lists

| Field  | Value |
| --- | --- |
| Track  | `20261203-ci-matrix-shards` |
| Phase  | 1 — Tier selector and filter lists |
| Date   | 2026-12-03 |
| Branch | `chore/20261203-ci-matrix-shards` |
| Base   | `a737f4da902b49f4c21d8a73c7781108ff6a5df6` |
| Head   | `f525fa55` (implementation commit; this evidence file is committed after it) |
| Result | **verified** |

## Summary

`scripts/ui-regression/run.ts` now selects cells from one exported tier table
plus optional comma-separated filters:

- `TIERS` holds `smoke` (3 cells), `pr` (12 cells, every scenario except
  `mature-ranch`) and `mature` (3 cells, `mature-ranch` × three viewports).
  `all` is not a table: it means no tier restriction, so `test:ui` keeps the
  full 15-cell cartesian product (NFR-3).
- `parseTierArgv(process.argv.slice(2))` reads `--tier smoke|pr|mature|all`,
  defaulting to `all`. Unknown values and a missing value fail naming the
  accepted tiers.
- `UI_SCENARIO` and `UI_VIEWPORT` split on `,`, trim each entry and
  de-duplicate while preserving order. An empty entry is an error naming the
  raw value; all unknown tokens are reported together with the accepted values.
- `resolveSelection(onlyScenario, onlyViewport, forceFail, tier)` intersects
  the tier cells with both filters in matrix order (scenario-major, then
  `VIEWPORTS` order). A zero-cell result throws naming the tier and both
  filters; a `UI_FORCE_FAIL` target outside the final selection keeps the
  existing error message.
- `package.json` gains `test:ui:smoke`, `test:ui:pr` and `test:ui:mature`
  (build once, then run the harness with the tier); `test:ui` is unchanged.
- The README replaces "Narrowing a run" with "Tiers and filters": the tier
  table, list syntax, intersection semantics, the failure cases, and the fact
  that the smoke is three cells and not a release gate.

The selection is now a list of cells rather than a `scenarios` × `viewports`
pair. That is required by the binding design: the smoke tier spans three
scenarios and two viewports but contains only three cells, which no cross
product can express without silently widening coverage.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit (red) | `bun test --check --parallel=4 --timeout 120000 scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts` | 1 | 36 typecheck errors: missing `TIERS`/`parseTierArgv`, old 3-argument signature, no `Selection.cells` |
| unit (green) | `bun test --check --parallel=4 --timeout 120000 scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts` | 0 | 62 pass, 0 fail, 111 `expect()` calls, 220 ms |

### Red run (tests written first)

Run against `a737f4da` with the new tests in place:

```text
bun test v1.4.5 (a7733435c) 4x PARALLEL
<error file="scripts/ui-regression/run.test.ts" line="12" column="3" code="TS2305">
Module '"./run"' has no exported member 'parseTierArgv'.
...
<error file="scripts/ui-regression/run.test.ts" line="17" column="3" code="TS2305">
Module '"./run"' has no exported member 'TIERS'.
...
Expected 3 arguments, but got 4.
Property 'cells' does not exist on type 'Selection'.
Found 36 errors in 1 file, checked 9 files [828.57ms]
Exit code: 1
```

### Green run

```text
bun test v1.4.5 (a7733435c) 4x PARALLEL

62 pass
0 fail
111 expect() calls
Ran 62 tests across 2 files. [220.00ms]
```

## Acceptance criteria

| AC | Evidence |
| --- | --- |
| AC-3 | The new test "runs the six cells AC-3 names from a two-scenario list" calls `resolveSelection("ranch-accordion,modal-focus", undefined, null, "all")` and pins exactly `ranch-accordion/{desktop,phone-portrait,phone-landscape}` then `modal-focus/{desktop,phone-portrait,phone-landscape}`. The new test "reports every unknown scenario token" passes `"modal-focus,modal-focusx,nope"` and asserts one error naming both unknown tokens and all five accepted scenarios; `main()` still turns any selection error into one failing result per matrix cell, so `buildReport` is red and `exitCode` is 1 (existing path, unchanged). The browser invocation itself is not re-run in this phase; the selection contract is what changed. |
| AC-7 | `TIERS.smoke` and `resolveSelection(..., "smoke")` are pinned to exactly `starter-ranch/desktop`, `ranch-accordion/phone-portrait` and `spar-arena/phone-portrait`, in that order; the tier-table test also pins `pr` at 12 cells with no `mature-ranch`, and `mature` at the three `mature-ranch` cells. This phase claims the **cell set only**: the ≤3-minute wall-clock budget (NFR-5) is measured by the primary in Phase 3, not invented here. |

Requirement coverage:

| Requirement | Where |
| --- | --- |
| FR-3 | list parsing, de-duplication, all-unknown-token error, and the existing fail-all selection-error path |
| FR-7 | `--tier` flag, `TIERS`, three `package.json` scripts, README tier table |
| NFR-3 | `test:ui` unchanged; default tier `all` pins 15 cells; no assertion, cell, viewport or report-schema change |
| AC-3 | six-cell two-scenario list; unknown token in a list throws |
| AC-7 | smoke cell set (timing deferred to Phase 3) |

## Evidence paths

- Implementation commit: `f525fa55`
- `scripts/ui-regression/run.ts` — `TIERS`, `TierName`, `parseTierArgv`,
  `parseList`, `rejectUnknown`, `resolveSelection`, `main`
- `scripts/ui-regression/run.test.ts` — tier table, tier flag, list filter,
  intersection and forced-target suites
- `scripts/ui-regression/README.md` — "Tiers and filters"
- `package.json` — `test:ui:smoke`, `test:ui:pr`, `test:ui:mature`

## Deviations

None. Only the four `Touches` files were modified.

## Notes

- `resolveSelection` keeps its parameter shape and gained a fourth
  `tier: TierName` parameter, as specified. Its return type moved from
  `{ scenarios, viewports }` to `{ cells }` because the smoke tier is not a
  rectangle; this is recorded here because the brief fixed only the parameter
  shape and existing call sites in `run.test.ts` were updated.
- The README tier table intentionally has no measured timings yet; Phase 3 owns
  the wall-clock numbers and the tech-stack update.
- Retries: none required. The red run is the mandated failing-first run, not a
  failed verification attempt; the green run passed on the first implementation.

## Primary verification

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Phase | un test --check --parallel=4 --timeout 120000 scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts | 0 | 62 pass / 0 fail / 111 expects |
| Full gate | un run verify | 0 | 4879 pass / 1 skip / 0 fail / 686279 expects, 4880 tests across 453 files; Biome 1086 files clean |
| Build | un run build | 0 | 444 modules, pre-existing >500 kB advisory only |

The first gate attempt failed on a Biome formatter diff in un.test.ts
(the `.toThrow(...)` wrap); it was fixed mechanically with
`bunx biome check --write` and the gate re-ran green at d0ce8cf6.
Logs: `.conductor/evidence/20261203-ci-matrix-shards/phase-1-verify.log`
(the red attempt) and `phase-1-verify2.log` (green).

Squash guard: the range `a737f4da..HEAD` holds the reported task commit
`f525fa55`, the evidence commit `9dbe40ce` and the mechanical formatting
commit `d0ce8cf6`; no merge commit and no user commit, so the commits were
kept rather than squashed.
