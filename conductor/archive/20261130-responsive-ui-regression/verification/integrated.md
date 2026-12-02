# Integrated verification — responsive UI regression

Cumulative record across the track. Per-phase detail lives in `phase-1.md`
through `phase-4.md`; this file only states what is integrated and what is
still open.

## Phase status

| Phase | Evidence | Integrated state |
| ----- | -------- | ---------------- |
| 1 | `phase-1.md` | Harness skeleton, production-build server, starter-ranch cells |
| 2 | `phase-2.md` | Accordion, modal-focus and mature-ranch cells |
| 3 | `phase-3.md`, `phase-R3.md` | Spar arena plus the full matrix: `ui: RESULT pass 15/15` at `76b8e15b`, 36.2 min of cell time, ~25 s build; scoped suite 124 pass / 0 fail |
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

## Primary verification on the phase-4 tree

```text
$ bun run test:ui
ui: starter-ranch/desktop: pass 27.9s        ui: starter-ranch/phone-portrait: pass 30.5s
ui: starter-ranch/phone-landscape: pass 31.7s
ui: mature-ranch/desktop: pass 700.1s        ui: mature-ranch/phone-portrait: pass 631.7s
ui: mature-ranch/phone-landscape: pass 637.6s
ui: ranch-accordion/desktop: pass 45.3s      ui: ranch-accordion/phone-portrait: pass 27.6s
ui: ranch-accordion/phone-landscape: pass 24.4s
ui: modal-focus/desktop: pass 51.9s          ui: modal-focus/phone-portrait: pass 53.9s
ui: modal-focus/phone-landscape: pass 52.6s
ui: spar-arena/desktop: pass 55.5s           ui: spar-arena/phone-portrait: pass 53.2s
ui: spar-arena/phone-landscape: pass 58.3s
ui: RESULT pass 15/15
ui-exit=0

$ bunx biome check scripts/deploy/workflow.test.ts scripts/ui-regression/README.md
Checked 1 file in 37ms. No fixes applied.
```

Logs: `phase-4-primary-ui.log`, `phase-4-acceptance-verify.log`.

## Review-fix rounds

Round 1 (`a8e4ff80`, BLOCK) closed five findings: an unknown/empty selection is
now a hard failure, the forced cup click became a named occlusion violation, the
hidden-control focus clause was made falsifiable, the stable-hatch delta reads a
real baseline, and the two misleading comments were corrected. Evidence:
`phase-R1.md`, gate `4838 pass / 1 skip / 0 fail`.

Round 2 (`4802fc08`, BLOCK) found the round-1 focus clause still
unfalsifiable and two Lows. All three are closed in Phase R2:

- a dedicated `focus-swap` action proves focus was inside More *before* the
  dock-head click (the old path let `CLOSE_OTHERS` close More first), and the
  desktop cell now shrinks to 393 and grows back so a live tier change runs;
- the non-empty-report invariant moved to `buildReport`, which throws on zero
  cells, and the unreachable guard in `resolveSelection` is gone;
- SVG occluders report their real class through `getAttribute("class")`.

Post-fix proof at `4802fc08`:

```text
$ bun run test:ui
ui: RESULT pass 15/15          ui-exit=0    (cell time 2472.8s ≈ 41.2 min)
```

Evidence: `phase-R2.md`, `phase-R2-full-matrix.log`.

## Round 3 - owner-authorised third fix round

Round 3 of review blocked on one Medium finding: the phone focus-swap clauses
could not fail, because the swap's own `click()` on the focusable `.dock-head`
moved focus before the app's rescue ran, and the desktop tier round trip
resized while focus sat on a control both tiers keep visible. The owner asked
for a third fix round, which is Phase R3.

What changed at `330daa3a`:

- `focus-swap` dispatches a bubbled `MouseEvent` instead of clicking, so the
  harness never decides the observed focus; the app's `keepFocusVisible` is the
  only thing that can satisfy the assertions;
- `focusSwapViolations` also fails focus on `document.body` and a non-focusable
  survivor, and now consumes `dockOpen` (round-3 F2);
- a new `focus-hidden-control` action focuses the plate's rename button, and the
  desktop cell proves the phone tier folded that plate before judging focus, so
  AC-5's hidden-control case is exercised rather than assumed;
- `ranch-probe.js` reports `focusOnBody`, `focusVisible` and `focusFocusable`.

The full matrix then exposed a harness readiness gap, not a product bug:
`mature-ranch/desktop` stopped at `the step into the arena control has no box`
because the bracket screen paints before its CTA is laid out. `6e010316` and
`5fe9f403` wait up to 10 s for a labelled node with a real box, retry a
re-rendered handle, and stop appending ranch-soundness rules while a cup owns
the screen.

Post-fix proof at `5fe9f403`:

```text
$ bun run test:ui
ui: RESULT pass 15/15          ui-exit=0    (cell time 3322.5s ~ 55.4 min)

$ bun run verify && bun run build
 4851 pass / 1 skip / 0 fail / 686230 expect() / 4852 tests / 453 files
 Checked 1084 files ... No fixes applied.       verify-exit=0  build-exit=0
```

Evidence: `phase-R3.md`, `phase-R3-full-matrix2.log`, `phase-R3-verify.log`,
`r3-accordion-*.log`, `r3-mature-desktop2.log`.

## Round 4 fixes and the final head

Round 4 returned PASS WITH FINDINGS (three Lows) and the owner authorised one
more round. `bd0107c6` made the fold guard read layout (`foldViolations` fails a
plate that is folded but still laid out) and kept console/request evidence on the
cup-open failure path (`transportViolations`). `6f415cad` raised the league
budget to 16 cycles because weekly cups only pay on a win and eight cycles made
`mature-ranch` a coin flip; the loop still fails when no gift appears.

Final proof at `76b8e15b`:

```text
$ bun run test:ui
 starter-ranch:   30.3 / 34.3 / 34.6 s
 mature-ranch:   547.4 / 542.9 / 558.0 s
 ranch-accordion: 48.4 / 27.7 / 25.3 s
 modal-focus:     50.1 / 52.9 / 51.7 s
 spar-arena:      52.3 / 56.5 / 57.0 s
ui: RESULT pass 15/15          ui-exit=0    (cell time 2169.4s ~ 36.2 min)

$ bun run verify && bun run build
 4857 pass / 1 skip / 0 fail / 686236 expect() / 4858 tests / 453 files
 Checked 1084 files ... No fixes applied.       verify-exit=0  build-exit=0
```

Targeted proofs at the same head: `ranch-accordion/desktop` pass 70.3 s (the
plate is folded *and* not laid out at 393 px, so the hidden-focus case is
exercised) and `mature-ranch/desktop` pass 628.2 s after the budget change.

One intermediate full pass at `80e149b6` was 14/15: `mature-ranch/desktop` ran
out of league cycles with no Silver gift. That is the failure the budget change
addresses; it is recorded in `phase-R3.md` rather than discarded.

## Open - only a real GitHub run remains

1. **Real CI run.** No GitHub run of the new job has been observed from this
   branch yet. The track's own pull request exercises it: the check appears on
   every PR, a conductor-only diff skips the heavy steps, a code PR runs the
   matrix, and the forced-failure path uploads `ui-regression-failure`. Recorded
   in `review.md`/`pr.md` after the PR exists.
2. **NFR-4.** Measured 36.2 min per full matrix at the final head (up to ~55 min
   when the weekly cups go badly) against a ten-minute target; recorded as a
   deviation in `phase-2.md`/`phase-3.md`/`phase-4.md` and in the README: not
   met, and not weakened.
3. **CI-scale findings after the PR existed.** The first real run of the new job
   (46703156298) proved the job works and lost five cells to runner scale, not
   to a product defect: a batched `run-code` exceeded the 120 s CLI budget
   (reported as `(no output)`), and the cosmetic `.cup-speed` tap used
   Playwright's default 30 s timeout. The repair was itself reviewed (round 6):
   the tap is now idempotent (`.cup-speed` is a two-way toggle, so it converges
   on `aria-pressed === "true"` instead of counting taps), the wait that governs
   that path is the named `CUP_RESULT_TIMEOUT_MS = 120_000`, a killed CLI is
   reported as `timed out after 300000 ms` rather than `(no output)`, and the
   pins moved to the live `play-full-cup` source. At `379d6614` the full matrix
   is 15/15 again (2168.1 s) and the gate is `4859 pass / 1 skip / 0 fail`, so
   the runner-scale gap is closed without relaxing any assertion.
