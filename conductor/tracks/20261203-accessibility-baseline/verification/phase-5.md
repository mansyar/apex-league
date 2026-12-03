# Phase 5 — Guard

- **Track:** `20261203-accessibility-baseline` — Accessibility Baseline
- **Phase:** 5 — Guard (FR-6, AC-7)
- **Branch:** `refactor/20261203-accessibility-baseline`
- **Base:** `98e602b1`
- **Head:** `72af04ff` (plus this evidence commit)
- **Result:** pass — unit tests, `verify` and `build` are green.

## Commands

| Command | Exit | Result |
| --- | --- | --- |
| `bun test scripts/ui-regression --timeout 120000` | 0 | 143 pass, 0 fail, 615 expect() calls, 6 files |
| `bun run verify` | 0 | type checks, 5043 tests (5042 pass, 1 skip), biome (7 pre-existing warnings, 0 errors), determinism gate |
| `bun run build` | 0 | client build, 448 modules, built in 1.90 s |

The first `bun run verify` run after the edit failed on two harness-local checks:
biome formatting in `a11y-report.test.ts` and import ordering in `run.ts`. Both
were fixed in the harness files and the command was re-run green.

Primary-owned, not run here: `bun run test:ui:smoke` and the live CSS-seeded
falsification. `bun run test:ui` / `test:ui:smoke` are outside this phase's
permissions.

## Assertion

`a11yViolations(pairs)` in `scripts/ui-regression/a11y-report.ts` returns one
message per pair that is measurable (`!disabled`, finite ratio, ratio > 0) and
below `large ? AA_LARGE : AA_BODY`:

```text
<selector> [<state>] <ratio>:1 < <threshold>:1
```

Examples from the unit tests:

```text
.hud-cost [default] 3.90:1 < 4.5:1
.hud-name [default] 2.90:1 < 3.0:1
.hud-seeded [default] 3.00:1 < 4.5:1
```

Messages are collected in a `Set`, sorted, so a report is deterministic and
duplicate pairs collapse. Disabled rows keep the WCAG 1.4.3 exemption; non-finite
or zero ratios are `unmeasured` (the collector also skips them) and produce no
message.

`run.ts` merges the messages after `driveCell`:

```ts
const a11yFound = a11yViolations(cellRun.a11y.pairs)
const withA11y =
  a11yFound.length === 0
    ? cellRun.result
    : {
        ...cellRun.result,
        pass: false,
        violations: [...cellRun.result.violations, ...a11yFound],
      }
const result = applyForcedFailure(withA11y, forceFail)
```

The cell keeps its screenshot and report; the `a11y.json` write stays beside the
report write, unchanged. A forced failure is applied after the contrast check so
`UI_FORCE_FAIL` cannot mask a real violation.

## Seeded falsification (unit level)

`a11y-report.test.ts` — `seeded 3.0 on a 4.5 threshold is a failure` asserts
`pairStatus` is `fail` and:

```text
.hud-seeded [default] 3.00:1 < 4.5:1
```

Also covered: failing body pair, passing pair (at and above threshold), disabled
pair exempt, large text (3.2 passes at 3:1, 2.9 fails), unmeasured NaN/zero rows,
and determinism/de-duplication across input order.

The live seeded token check (edit one token → `bun run test:ui:smoke` → read the
cell failure → revert) is primary-owned; the exact procedure is documented in
`scripts/ui-regression/README.md` under "Seed a contrast failure".

## Dialog guard

`modalOpenViolations` in `ranch.ts` still covers the contract without change:

- modal is open and has a non-empty accessible label;
- `aria-modal` is set;
- focus entered the modal and is not on a CSS-hidden control;
- the scrim intercepts the background hit test;
- at least one real background sibling exists, and every one is both `inert`
  and `aria-hidden`.

`modalCloseViolations` still covers background restoration, no hidden focus after
close, and focus returning to the invoking control with the label normalised.
`ranch.test.ts` already asserts each failure branch, so no test was added. Per-root
naming remains covered by the app unit tests (`hud/settings.test.ts`,
`graduation/modal.test.ts`, `cup/screens/giveup.test.ts`, `live/panel.test.ts`).

## Deviations

None. Only the Touches files changed: `a11y-report.ts`, `a11y-report.test.ts`,
`run.ts`, `README.md`. `probe.js` needed no change: it already excludes
visually-hidden text and marks disabled rows.

## Notes

- The visually-hidden rule is a collection-time exclusion in `a11y-probe.js`
  (absolute ≤ 1 px box, `overflow: hidden`, clip/clip-path), not an assertion
  exemption; the README records it beside the disabled exemption.
- Threshold boundaries are pass-inclusive: ratio exactly 4.5 or 3.0 passes.
- The assertion names no surface: it runs per cell, and the cell's scenario and
  viewport already scope the selector.

## Primary verification

| Check | Result |
| --- | --- |
| Files in range vs Touches | harness only (`a11y-report.ts`, `run.ts`, tests, README) + evidence |
| `bun test scripts/ui-regression` | exit 0 — 143 pass / 0 fail |
| `bun run verify` | exit 0 — 5,042 pass / 1 skip / 0 fail |
| `bun run build` | exit 0 |
| Seeded live failure | `--ink-dim` lowered to `#3a342c` → `bun run test:ui:smoke` **fail 0/3**, e.g. `span.kit-chip-label [default] 1.49:1 < 4.5:1`, `span.stat-label [default] 1.21:1 < 4.5:1` |
| Clean pass | token restored byte-for-byte → same smoke tier **pass 3/3**, 106 pairs |
| Tree | clean after the revert; no CSS change remains |
