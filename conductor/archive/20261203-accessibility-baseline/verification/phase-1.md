# Phase 1 — Measure

- Track: `20261203-accessibility-baseline`
- Phase: 1 — Measure
- Date: 2026-12-03
- Branch: `refactor/20261203-accessibility-baseline`
- Base: `b60b746e`
- Head: `516230a3`
- Result: **passed**

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Target tests | `bun test scripts/ui-regression --timeout 120000` | 0 | 136 passed, 0 failed |
| Full gate | `bun run verify` | 0 | 5012 pass, 1 skip, 0 fail; Biome clean; determinism gate passed |
| Build | `bun run build` | 0 | Client bundle built (448 modules); chunk-size warning only |
| Rendered harness | `bun run test:ui` | — | **Not run by this agent.** It is outside the phase allowlist; the primary must run it. |

## Acceptance criteria

| AC | Tooling evidence |
| --- | --- |
| AC-1 — every player-facing text style listed with pair, ratio, state and viewport | `a11y-probe.js` walks rendered text nodes and returns aggregated rows carrying `selector`, `surface`, `text`, `color`, `background`, `ratio`, `fontSize`, `fontWeight`, `large`, `disabled`, `state`, `count`. `run.ts` runs it after each cell's existing probe and writes `{ schema: "ui-regression/a11y/v1", results: [{ scenario, viewport, pairs }] }` to `.conductor/evidence/20261130-responsive-ui-regression/a11y.json` for all five scenarios × three viewports. `a11y-report.ts` renders one row per `surface\|selector\|state` with the worst ratio, failing viewports and node counts. The audit artifact itself is primary-owned and is generated from this data. |
| AC-3 — no unmeasured surface; each exemption named with its WCAG reason | Rows carry a `disabled` flag from `[disabled]`, `[aria-disabled="true"]` or `.is-disabled`; `pairStatus` classifies these as `exempt` (WCAG 1.4.3) before ratio, and any non-finite or non-positive ratio as `unmeasured`. `summarizeAudit` counts both, so the primary can confirm no surface remains unmeasured and list exemptions. Pseudo-state overrides that cannot be resolved are returned in a sorted `skippedRules` list rather than being silently dropped. |

## Evidence paths

- `scripts/ui-regression/contrast.ts`, `scripts/ui-regression/contrast.test.ts` — pure contrast math and tests.
- `scripts/ui-regression/a11y-probe.js` — rendered collector.
- `scripts/ui-regression/a11y-report.ts`, `scripts/ui-regression/a11y-report.test.ts` — Markdown audit renderer and tests.
- `scripts/ui-regression/run.ts` — per-cell collection and `a11y.json` write.
- `.conductor/evidence/20261130-responsive-ui-regression/a11y.json` — produced when the primary runs `bun run test:ui`.
- Commits: `e2f86daa`, `3cc5170a`, `ea459459`, `516230a3`.

## Deviations

None. All changes are within `scripts/ui-regression/**`; no dependency, scenario, tier, shard, colour or ARIA change.

## Notes

- The contrast math is canonicalised (integer channels, 3-decimal alpha) so ratios in `a11y.json` are reproducible.
- Effective backgrounds composite the full ancestor chain. A background that remains translucent or reaches the scene is measured over both black and white, keeping the lower ratio.
- Pseudo-state overrides are resolved from `document.styleSheets` without sampling animation; unsupported rules are reported, not guessed.
- Collection runs only on a cell's successful path, so a failed cell contributes no pairs. A probe failure is logged and does not fail the cell: a11y data does not affect `pass`/`fail` in this phase.
- The probe's runtime behaviour is unexercised until the primary runs `bun run test:ui`; its unit-tested maths and the report tests are green.
- `a11y-audit.md` was **not** created by this agent; it is primary-owned.

## Primary verification

| Check | Result |
| --- | --- |
| Files in range vs Touches | 6 script/test files + evidence; no app code |
| `bun test scripts/ui-regression --timeout 120000` | exit 0 — 136 passed, 0 failed |
| `bun run test:ui` | exit 0 — 15/15 cells, 558 rendered pairs, 0 console/overflow failures |
| Manual pass | 8 surfaces, 605 pairs, 0 skipped rules |
| Merged audit | 1,163 pairs: 1,097 pass, 1 failure (`.ui-announcer`, 3 cells), 63 exempt, 0 unmeasured |
| Audit approval | owner approved A11Y-1…7 on 2026-12-03 |
