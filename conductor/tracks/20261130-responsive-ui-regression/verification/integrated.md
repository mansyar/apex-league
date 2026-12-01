# Integrated verification — responsive UI regression

Cumulative record across the track. Per-phase detail lives in `phase-1.md`
through `phase-4.md`; this file only states what is integrated and what is
still open.

## Phase status

| Phase | Evidence | Integrated state |
| ----- | -------- | ---------------- |
| 1 | `phase-1.md` | Harness skeleton, production-build server, starter-ranch cells |
| 2 | `phase-2.md` | Accordion, modal-focus and mature-ranch cells |
| 3 | `phase-3.md` | Spar arena plus the full matrix: `ui: RESULT pass 15/15`, ~47.9 min of cell time, ~25 s build; scoped suite 106 pass / 0 fail |
| 4 | `phase-4.md` | Separate `ui-regression` CI job, job-aware workflow contract, harness README |

## End-to-end wiring proven this phase

- The CI job runs the same command the docs and phases use: `bun run test:ui`.
- The uploaded artifact path (`.conductor/evidence/20261130-responsive-ui-regression`)
  is exactly the directory the harness writes (`report.json`, per-cell
  `<scenario>__<viewport>.png`, mid-flow stills), and it is gitignored.
- The job's scope decision is job-local and drains the pipe
  (`grep -v '^conductor/'`), so a conductor-only PR skips the matrix while the
  check still reports success; a code PR runs it.
- Verify keeps one `bun run verify` step, its scope step first, and its name and
  telemetry gate. The workflow still has no `paths-ignore`, still triggers on
  `pull_request` to `main` and `workflow_dispatch`, and still has no `push`
  trigger.
- The README's matrix (five scenarios × three viewports), env filters
  (`UI_SCENARIO`, `UI_VIEWPORT`, `UI_FORCE_FAIL`), failure-reading steps and
  runtime expectation match the committed harness source.

## Phase-4 numbers measured here

```text
$ bun test --check --parallel=4 --timeout 120000 scripts/deploy/workflow.test.ts scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts scripts/ui-regression/spar.test.ts scripts/ui-regression/ranch.test.ts
 105 pass
 0 fail
 510 expect() calls
Ran 105 tests across 5 files. [1050.00ms]

$ bun run verify
 4828 pass
 1 skip
 0 fail
 686134 expect() calls
Ran 4829 tests across 453 files. [123.02s]
Checked 1084 files in 1804ms. No fixes applied.
determinism gate OK: ...

$ bun run build
@apex/client build: ✓ 444 modules transformed.
@apex/client build: ✓ built in 579ms
@apex/client build: Exited with code 0
```

Diff against the phase base is exactly `.github/workflows/ci.yml`,
`scripts/deploy/workflow.test.ts` and `scripts/ui-regression/README.md`.

## Open — not verified in phase 4

1. **Full matrix re-run.** `bun run test:ui` is denied by the executor's shell
   policy (`Permission denied: shell`), so phase 4 did not re-run the 15 cells.
   The last measured pass is phase 3 (`15/15`, ~47.9 min). The primary must run
   it on this branch and record the result; until then the matrix at the phase-4
   tree is unproven locally.
2. **Scoped Biome.** `bunx biome check …` is denied by the same policy. The
   project-wide `biome check` inside `bun run verify` passed over 1084 files,
   including `workflow.test.ts`.
3. **Real CI run.** No GitHub run of the new job has been observed. A real PR
   run should confirm: the check appears on every PR, a conductor-only PR skips
   the heavy steps, a code PR runs the matrix, and a forced failure uploads
   `ui-regression-failure`.
4. **Runtime deviation.** NFR-4's ten-minute target is still not met (~48 min
   measured). Recorded, not hidden; no assertion or cell was weakened.
