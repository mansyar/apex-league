# Phase 3 verification — Measured proof and documentation

| Field  | Value |
| --- | --- |
| Track  | `20261203-ci-matrix-shards` |
| Phase  | 3 — Measured proof and documentation |
| Date   | 2026-12-03 |
| Branch | `chore/20261203-ci-matrix-shards` |
| Base   | `c1e31229` |
| Head   | `609e9be0` (README docs commits; this evidence file is committed after it) |
| Result | **partial — README and evidence written, `conductor/tech-stack.md` blocked** (see Blockers) |

## Summary

The tiering is documented with measured numbers rather than estimates:

- `scripts/ui-regression/README.md` — the "Tiers and filters" section now carries
  the three local wall clocks, the three-line CI shape (four scenario shards on
  a pull request, three viewport shards on `push: main` and nightly, the
  `UI regression (browser matrix)` aggregator), and the docs-only skip rule. The
  tier table and the "not a release gate" honesty are unchanged. The "Runtime"
  section's claim that CI runs "its own `ui-regression` job" was corrected to
  describe the tier split and to say the recorded all-cells run does not meet a
  ten-minute target, which is why the split exists.
- `conductor/tech-stack.md` — **not changed**: every write to that path returned
  `Permission denied: edit` from this subagent's tool allow-list (Blockers). The
  intended adjacent `2026-12-03` entry and the two sentence corrections are
  given verbatim below so the primary can apply them without re-deriving them.
- This file records the measurements, the per-shard ceilings against the
  ten-minute and sixty-minute bounds, and the NFR-1 / NFR-2 / NFR-5 / AC-7
  acceptance table.

## Measurements

Taken by the primary on this branch at `c8b293f5` (workstation: 20 logical
cores, 32 GB) after killing stale Playwright processes. Wall clock is the whole
command, including the client build.

| Measurement | Command | Exit | Wall clock | Cells |
| --- | --- | --- | --- | --- |
| Local smoke, cold build included | `bun run test:ui:smoke` | 0 | `147.9 s (2 min 28 s)` | 3/3 |
| One PR shard (`modal-focus`) | `UI_SCENARIO=modal-focus bun run test:ui:pr` | 0 | `179.8 s (3 min 0 s)` | 3/3 |
| One mature viewport (`desktop`) | `UI_VIEWPORT=desktop bun run test:ui:mature` | 0 | `710.5 s (11 min 51 s)` | 1/1 |

Per-cell times from the same three runs, for the record: smoke
`starter-ranch/desktop 30.2 s`, `ranch-accordion/phone-portrait 34.6 s`,
`spar-arena/phone-portrait 79.5 s`; PR shard `modal-focus/desktop 56.9 s`,
`phone-portrait 60.2 s`, `phone-landscape 60.5 s`; mature
`mature-ranch/desktop 708.6 s`.

Provenance: the figures are copied verbatim from
`.conductor/runs/20261203-ci-matrix-shards/phase-3-brief.md` ("Measurements
already taken by the primary"). The raw harness logs are **not** in this
subagent's tree — `.conductor/evidence/20261203-ci-matrix-shards/` does not
exist at base `c1e31229` — so no log path is fabricated here. The primary owns
attaching the logs; the numbers above are the primary's own measurement.

## Per-shard ceilings

Recorded cell times from CI run `46849768013` (the last green run of the old
single 15-cell job; viewport order `desktop`, `phone-portrait`,
`phone-landscape`). `CELL_CONCURRENCY` is 1, so a scenario shard's cell time is
the sum of its three viewports.

| PR shard (`--tier pr` + `UI_SCENARIO`) | Recorded cells (s) | Sum | Bound | Headroom |
| --- | --- | --- | --- | --- |
| `starter-ranch` | 44.0 + 53.5 + 52.0 | 149.5 s ≈ 2.5 min | ≤ 600 s | 450.5 s |
| `ranch-accordion` | 69.9 + 200.4 + 187.9 | 458.2 s ≈ 7.6 min | ≤ 600 s | 141.8 s |
| `modal-focus` | 63.3 + 88.2 + 87.1 | 238.6 s ≈ 4.0 min | ≤ 600 s | 361.4 s |
| `spar-arena` | 89.8 + 151.2 + 152.2 | 393.2 s ≈ 6.6 min | ≤ 600 s | 206.8 s |
| **Worst shard** | | **458.2 s ≈ 7.6 min** | **NFR-1 ≤ 10 min** | **141.8 s** |

The old job's fixed overhead was ~25 s build plus ~40 s setup. Charging both to
the worst shard gives `458.2 + 65 = 523.2 s ≈ 8.7 min`, still under the
ten-minute bound. The measured local `modal-focus` shard was 179.8 s end to end,
consistent with its 238.6 s runner cell sum being conservative.

| Mature job (`--tier mature` + `UI_VIEWPORT`) | Cell | Recorded | Bound | Headroom |
| --- | --- | --- | --- | --- |
| `desktop` | `mature-ranch/desktop` | 1488.9 s ≈ 24.8 min | ≤ 3600 s | 2111.1 s |
| `phone-portrait` | `mature-ranch/phone-portrait` | 3006.8 s ≈ 50.1 min | ≤ 3600 s | 593.2 s |
| `phone-landscape` | `mature-ranch/phone-landscape` | 2733.0 s ≈ 45.6 min | ≤ 3600 s | 867.0 s |
| **Worst job** | | **3006.8 s ≈ 50.1 min** | **NFR-2 ≤ 60 min** | **593.2 s** |

One viewport per job is what keeps the worst job under an hour; all three
viewports still cover the mature tier within a single run. Charging the ~65 s of
fixed overhead to the worst job gives `3006.8 + 65 = 3071.8 s ≈ 51.2 min`, still
under the bound. The local mature `desktop` run (710.5 s) is faster than the
runner's 1488.9 s, so the ceiling argument uses the less favourable runner
numbers.

## Acceptance criteria

| Requirement | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| NFR-5 | `bun run test:ui:smoke` completes in ≤ 3 min on the 20-core / 32 GB workstation from a cold build. | Measured `147.9 s (2 min 28 s)`, exit 0, 3/3 cells, with the client build inside the timed command. 32.1 s of headroom. | **Met** |
| AC-7 | `bun run test:ui:smoke` runs exactly the three named cells, exits 0, and finishes within 3 minutes locally. | Cell set pinned in Phase 1 (`TIERS.smoke` = `starter-ranch/desktop`, `ranch-accordion/phone-portrait`, `spar-arena/phone-portrait`); the timed run reported 3/3 cells, exit 0, 147.9 s. | **Met** |
| NFR-1 | Slowest pull-request browser job ≤ 10 min on the standard runner, from measured cell costs. | `ranch-accordion` shard: 458.2 s cell sum ≈ 7.6 min; 8.7 min including the old job's ~65 s build+setup. No other shard exceeds 6.6 min. Measured `modal-focus` shard was 179.8 s end to end. | **Met** |
| NFR-2 | Mature trio wall clock ≤ 60 min on `main`, every viewport covered per run. | Worst viewport `phone-portrait` 3006.8 s ≈ 50.1 min; 51.2 min with overhead. The three viewport jobs together cover exactly `TIERS.mature` (pinned in Phase 2). | **Met** |

The NFR-1 and NFR-2 figures are ceilings derived from recorded runner cells;
the first real sharded Actions run is still the primary's to observe, so these
are measured-cost arguments, not a green CI run.

## Gate

Both commands run in this phase, after the README change:

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Full gate | `bun run verify` | 0 | 4896 pass / 1 skip / 0 fail / 686336 `expect()` calls, 4897 tests across 453 files; Biome checked 1086 files with 6 pre-existing `noTemplateCurlyInString` warnings; determinism gate OK for all 21 species and 5 props |
| Build | `bun run build` | 0 | 445 modules; `dist/assets/index-*.js` 1,118.99 kB with the pre-existing >500 kB chunk-size advisory |

## Evidence paths

- README commits: `9bf5a9dd` (costs, CI shape, skip rule, Runtime correction) and
  `609e9be0` (per-shard failure-artifact names) — `scripts/ui-regression/README.md`
- Timings: `.conductor/runs/20261203-ci-matrix-shards/phase-3-brief.md`
  (primary-run log paths are the primary's to attach)
- Recorded runner cells: CI run `46849768013`, as tabulated in
  `conductor/tracks/20261203-ci-matrix-shards/verification/phase-2.md`
- Workflow shape: `.github/workflows/ci.yml` (unchanged by this phase)

## Proposed `conductor/tech-stack.md` edit (blocked here, for the primary)

1. Correct the two present-tense claims in the `2026-12-01` entry that the
   tiering made untrue, without deleting its dated measurements. Replace:

   ```text
     `Bun.spawnSync`), and CI runs it as its own `ui-regression` job with a
     job-local conductor-only scope decision and failure-artifact upload, so the
     long matrix never delays the fast `Verify` gate. Consecutive in-game days and
   ```

   with:

   ```text
     `Bun.spawnSync`), and CI runs it separately from the fast `Verify` gate with a
     job-local conductor-only scope decision and failure-artifact upload. The
     single `ui-regression` job described here was tiered and sharded on
     `2026-12-03`; that entry supersedes this job shape. Consecutive in-game days and
   ```

   (This keeps the file inside the repository's 80-column style.)

2. Add this adjacent entry immediately after the `2026-12-01` entry:

   ```markdown
   - `2026-12-03` - **Tiered, sharded UI regression matrix**
     (`20261203-ci-matrix-shards`): the 15-cell matrix is now selected by
     `--tier smoke|pr|mature|all` (default `all`; `test:ui` still runs all 15),
     and `UI_SCENARIO`/`UI_VIEWPORT` take comma-separated lists that intersect
     the tier rather than widening it; `package.json` exposes `test:ui:smoke`,
     `test:ui:pr` and `test:ui:mature`. The smoke tier is exactly
     `starter-ranch/desktop`, `ranch-accordion/phone-portrait` and
     `spar-arena/phone-portrait`. CI shards the 12 non-mature cells into four
     scenario jobs, not three: the recorded runner cell times put
     `starter-ranch` at 149.5 s and `ranch-accordion` at 458.2 s, so a three-way
     split that merged them would sit on the edge of the 10-minute target, while
     four shards keep the worst at ~7.6 min of cell time. The 3 mature cells run
     one job per viewport on `push: main` and the nightly `23 3 * * *` schedule,
     never on a pull request (worst recorded viewport 3006.8 s ~ 50.1 min, under
     the 60-minute bound). `UI regression (browser matrix)` stays the
     branch-protection context via the `ui-regression-summary` aggregator,
     because a bare matrix reports numbered jobs and would leave the required
     check unsatisfied. Browser jobs are skipped only when every changed path is
     `conductor/**`, `docs/**` or a top-level `*.md`; there is no `paths-ignore`,
     so the check is always created and `Verify` always runs. Measured locally on
     a 20-core / 32 GB workstation at `c8b293f5`: smoke 147.9 s with a cold build
     (NFR-5 <= 3 min), one PR shard (`modal-focus`) 179.8 s, one mature viewport
     (`desktop`) 710.5 s.
   ```

## Deviations

- `conductor/tech-stack.md` is untouched because the edit tool returned
  `Permission denied: edit` for that path. The exact replacement text is above;
  this is the only Touches file this phase did not change.

## Blockers

- Editing `conductor/tech-stack.md` — the tool rejected the write with
  `Permission denied: edit`, on the file the brief lists under Touches. Needed to
  fulfil P3.T3. Expected: the two text replacements in "Proposed
  `conductor/tech-stack.md` edit" applied and `bun run verify` still clean (it
  does not lint Markdown).

## Notes

- No `bun run test:ui*` command was run by this subagent; the brief forbids it
  and supplies the timings. Only the gate and the build were executed.
- The docs-only skip rule documented in the README is the job-local
  `grep -v -e '^conductor/' -e '^docs/' -e '^[^/]*\.md$'` decision from
  `ci.yml`, not a `paths-ignore`. It is stricter than the spec's FR-4 wording,
  which is the Phase 2 note carried forward.
- Per-shard ceilings use the runner's recorded cells, not the workstation's
  faster local run, so the NFR-1/NFR-2 argument is the conservative one.

## Primary verification

The one blocked Touches file was applied by the primary, since `edit` on
`conductor/tech-stack.md` was denied to the subagent: the `2026-12-01` entry now
says CI runs the harness separately from `Verify` with a documentation-only
scope decision and names this track as superseding its single-job shape, and a
new `2026-12-03` entry records the tiers, the 4-shard split and its reason, the
mature placement, the aggregator's required-name role, the docs-only skip rule
and the measured local costs (`8f1d1dec`).

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Full gate | `bun run verify` | 0 | 4896 pass / 1 skip / 0 fail / 686336 expect(), 4897 tests across 453 files, Biome `Checked 1086 files ... No fixes applied.`, determinism OK |
| Build | `bun run build` | 0 | 445 modules, pre-existing >500 kB advisory only |

Timings quoted in this report and in the README are the primary's measured runs
(`phase-3-timings.log`, `p3-smoke.log`, `p3-pr-shard.log`,
`p3-mature-desktop.log`), not the subagent's. Phase checkpoint: `8f1d1dec`.
