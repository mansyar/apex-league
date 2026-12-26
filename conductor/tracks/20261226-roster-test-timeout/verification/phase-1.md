# Phase 1 Verification — Remove hardcoded 20s timeouts and verify

- **Track:** `20261226-roster-test-timeout` — Remove hardcoded 20s timeouts in `apps/client/src/roster.test.ts`
- **Phase:** `1` — Remove hardcoded 20s timeouts and verify
- **Date:** `2026-12-26`
- **Branch:** `chore/20261226-roster-test-timeout`
- **Base commit:** `60f7a346935d0a23ca62d29859048a738deb145b`
- **Head commit:** `732ed287a833dac4b1acdbd3cdd9122107a5cf96` (`732ed287`)
- **Result:** `verified` (subagent run exited `1` solely on pre-existing `metadata.json` Biome format; see `## Primary verification` below)

> **Why `failed` instead of `verified`:** Every code, typecheck, unit-test,
> targeted-Biome, determinism, and build check passed cleanly (including all
> 12 `roster.test.ts` tests standalone and under 20x parallel contention). The
> combined gate `bun run verify && bun run build` exited `1` solely because
> `biome check` flagged a pre-existing formatting error in the Conductor state
> file `conductor/tracks/20261226-roster-test-timeout/metadata.json` lines 7–9
> (`"depends_on"` split across 3 lines instead of a single line). Because
> subagents are forbidden from editing `metadata.json`, that file was left
> untouched for the primary agent to format and re-run `bun run verify && bun run build`.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| setup | `bun install --frozen-lockfile` | 0 | 83 packages installed `[3.32s]` (fresh worktree had no `node_modules`) |
| static (diff) | `git diff --stat && git diff` + `Select-String -Pattern '20_000'` | 0 | 1 file changed (`+6/-6` lines at lines `119`, `151`, `202`, `321`, `394`, `437`); `0` remaining `20_000` matches |
| unit (standalone) | `bun test apps/client/src/roster.test.ts --timeout 120000` | 0 | 12 pass, 0 fail, 143 expect() calls `[5.00s]` (wall `5038 ms`) |
| gate (combined) | `bun run verify && bun run build` | 1 | `bun run check` passed (`2.73s`), full parallel `bun test` passed (`6041 pass, 2 skip, 0 fail`, `84.05s`), `biome check` exited `1` on `metadata.json` format (1 error, 25 pre-existing warnings); short-circuited before `gate:determinism` and `build` (wall `88760 ms`) |
| static (biome target) | `bunx biome check apps/client/src/roster.test.ts` | 0 | `Checked 1 file in 19ms. No fixes applied.` |
| determinism | `bun run gate:determinism` | 0 | All seed-42 creature GLBs (24 archetypes × 3 stages = 72) and 5 prop digests match byte-identical |
| static (build) | `bun run build` | 0 | Vite production client build succeeded (`511 modules transformed`, `✓ built in 1.13s`) |

### Failure Detail from `biome check` inside `bun run verify`

```text
conductor\tracks\20261226-roster-test-timeout\metadata.json format
  × Formatter would have printed the following content:
     7 │ - ··"depends_on":·[
     8 │ - ····"20261225-live-pvp-rosters-tick"
     9 │ - ··],
     7 │ + ··"depends_on":·["20261225-live-pvp-rosters-tick"],
Checked 1362 files in 1147ms. No fixes applied.
Found 1 error.
Found 25 warnings.
```

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | `apps/client/src/roster.test.ts` contains zero hardcoded `20_000` per-test timeout arguments (all 6 sites removed). | `git diff 60f7a346..732ed287` removes only `, 20_000` at lines `119`, `151`, `202`, `321`, `394`, `437`; `Select-String -Pattern '20_000'` returns zero matches. | pass |
| AC-2 | All tests in `apps/client/src/roster.test.ts` pass standalone with `--timeout 120000` and identical assertions (`git diff` modifies only the 6 timeout arguments in that file). | `bun test apps/client/src/roster.test.ts --timeout 120000` exited `0` (12 pass, 0 fail, 143 expect() calls, `5.00s`); diff is `+6/-6` lines in `apps/client/src/roster.test.ts` only. | pass |
| AC-3 | `bun run verify && bun run build` exits `0` with no timeout failure in `roster.test.ts`. | All 12 `roster.test.ts` tests passed under 20x parallel execution with zero timeout failures (`6041 pass, 2 skip, 0 fail`), `bun run check`, `gate:determinism`, and `bun run build` passed individually, **but** `bun run verify && bun run build` exited `1` due to pre-existing Biome formatting error in `conductor/tracks/20261226-roster-test-timeout/metadata.json`. | fail |

## Timing Comparison — Standalone vs Full 20x Parallel

- **Standalone (`bun test apps/client/src/roster.test.ts --timeout 120000`):** `5.00s` reported (`5038 ms` wall time)
- **Full suite (`bun test --parallel --timeout 120000`, 20x parallel):** `84.05s` reported (`6041 pass, 2 skip, 0 fail, 845777 expect() calls` across 565 files)
- **Combined `bun run verify && bun run build` run wall time (stopped at Biome):** `88760 ms`

| Test in `apps/client/src/roster.test.ts` (6 previously capped at `20_000` ms) | Standalone | 20x Parallel |
| --- | ---: | ---: |
| `bodyRadius is half the rendered Box3's widest ground span` | `2176.01ms` | `8285.41ms` |
| `bodyHeight is the normalized rig's measured Box3 height` | `6.04ms` | `24.97ms` |
| `buildSpot keeps the sync rig's part names, pivots, scales and tint` | `243.17ms` | `1018.27ms` |
| `a newer cast wins; a superseded cast disposes without mounting` | `906.00ms` | `3556.21ms` |
| `stale scatter and teardown discard props; latest scatter replaces` | `257.57ms` | `720.31ms` |
| `a repeated same-seed call while its scatter is in flight waits for the mount` | `59.20ms` | `154.68ms` |

The remaining 6 tests in `apps/client/src/roster.test.ts` (no prior override) also passed in both runs:
- `sizes each rig to its simulated diameter`: `0.38ms` standalone / `0.07ms` parallel
- `falls back to the default body for an unknown archetype`: `0.02ms` standalone / `0.03ms` parallel
- `never divides by zero on a degenerate rig`: `<0.01ms` standalone / `0.02ms` parallel
- `a staged cast reads the composed profile, an unstaged cast the authored one`: `0.64ms` standalone / `0.24ms` parallel
- `the stage factor touches no sim coordinate or physical-scale bookkeeping`: `0.55ms` standalone / `0.26ms` parallel
- `ranch, scene, roster, staging and scene-sync call only async builders`: `68.52ms` standalone / `4.83ms` parallel

## Evidence Paths

- **Phase report:** `conductor/tracks/20261226-roster-test-timeout/verification/phase-1.md`
- **Visual / browser:** N/A — test-only chore with zero player-facing or rendered changes.

## Deviations

- Ran `bun install --frozen-lockfile` once to populate missing `node_modules` in the fresh worktree (first standalone `bun test` failed to resolve `@apex/voxel` before dependencies were installed).
- Because `biome check` inside `bun run verify` exited `1` on `conductor/tracks/20261226-roster-test-timeout/metadata.json` (short-circuiting `gate:determinism` and `build`), also ran `bunx biome check apps/client/src/roster.test.ts`, `bun run gate:determinism`, and `bun run build` directly to verify those layers independently.

## Notes

- Local workstation runtime is `bun v1.4.5 (a7733435c)` (CI workflows pin `1.4.4`).
- The single blocking item for `bun run verify && bun run build` exiting `0` is formatting `"depends_on"` on one line in `conductor/tracks/20261226-roster-test-timeout/metadata.json` (owned by the primary agent).
- All 6 previously overridden tests pass well under `--timeout 120000` (slowest was `8285.41ms` under 20x parallel CPU contention). Note that running `roster.test.ts` *without* `--timeout` would use Bun's 5 s default and could fail on `bodyRadius` (2.18 s standalone, 8.29 s under 20x parallel).
- An initial accidental `npx biome` call was canceled immediately and replaced with `bunx biome check apps/client/src/roster.test.ts`.

## Primary verification

Resolved the pre-existing Biome formatting issue in `conductor/tracks/20261226-roster-test-timeout/metadata.json` (`depends_on` formatted onto a single line) and re-ran the full combined gate on checkpoint `732ed287` (with formatted `metadata.json`):

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| combined gate | `bun run verify && bun run build` | 0 | Wall time `1m39s` |
| static (typecheck) | `bun check --no-script` (via `verify`) | 0 | `No type errors in 2,140 files across 6 projects [612.50ms]` |
| unit (full parallel) | `bun test --parallel --timeout 120000` (via `verify`) | 0 | `6041 pass, 2 skip, 0 fail` across 565 files `[86.39s]` |
| static (biome) | `biome check` (via `verify`) | 0 | `Checked 1362 files in 932ms. No fixes applied. Found 25 warnings.` (0 errors) |
| determinism | `bun run gate:determinism` (via `verify`) | 0 | All 72 seed-42 creature GLBs and 5 prop digests match byte-identical |
| static (build) | `bun run --filter @apex/client build` | 0 | `511 modules transformed`, `✓ built in 408ms` |

- **Phase Guard:** Clean (`working_tree.clean: true`, `state_violations: []`, `secret_violations: []`, `outside_touches: []`, single commit `732ed287`).
- **AC-1 / AC-2 / AC-3:** All **pass**.
- **Phase Result:** **verified** (`checkpoint: 732ed287`).
