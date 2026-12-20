# Phase 2 Verification — 16 KB TS Guards and Harness Module Splits

- **Track:** `20261221-ui-harness-structure`
- **Phase:** 2 — 16 KB TS Guards and Harness Module Splits
- **Date:** 2026-12-21
- **Branch:** `chore/20261221-ui-harness-structure`
- **Phase base:** `4df7628dd9d2cc45aa63b12b901df44d701acd77`
- **Code head:** `0b193bf9280e0c208da718fb3afc516b4c1f1407`
- **Result:** verified

## Tasks Completed

| Task | Result |
| --- | --- |
| P2.T1.1 | Raised `CAP_BYTES` to `16 * 1024` in `apps/client/src/module-size.test.ts` and `packages/sim/src/module-size.test.ts`, updated comments/title, kept boundary (`CAP_BYTES` passes / `CAP_BYTES + 1` fails), negative control, client test + `vite-env.d.ts` exemptions, and sim script 64 KB cap + no-`src`-imports-`scripts/` rule. Left `packages/voxel/src/module-size.test.ts` at 24 KB unchanged. |
| P2.T1.2 | Added `scripts/ui-regression/module-size.test.ts`: recursive raw-`statSync(...).size` 16 KB guard for non-test TS (`.ts`/`.tsx`/`.mts`), largest-first path/size/overage report, exact-cap and cap+1 boundary tests, nested-directory negative control with oversized `*.test.ts` exemption, and self-exemption as `module-size.test.ts`. |
| P2.T2 | Split `run.ts` into `run-matrix.ts`, `run-selection.ts`, `run-violations.ts`, `run-cell-support.ts`, `run-cell-a11y.ts`, `run-cell-drive.ts`, `run-cell-mature.ts`, `run-cell-accordion.ts`, `run-cell-modal.ts`, `run-cell-spar.ts`, with `run.ts` retaining CLI entry, `main`, `HarnessDeps`, and all prior re-exported test API (`main`, `driveCell`, `parseConcurrency`, `parseTierArgv`, `resolveSelection`, `VIEWPORTS`, `TIERS`, `FORCED_VIOLATION`, etc.). |
| P2.T3 | Split `actions.ts` into `action-outcome.ts`, `callout.ts`, `action-panels.ts`, `action-daily.ts`, `action-accordion.ts`, `action-cup.ts`, `action-misc.ts`, with `actions.ts` owning the action map/types and re-exporting `ActionOutcome`, `CALLOUT_MAX_DISMISSALS`, `CALLOUT_SETTLE_TIMEOUT_MS`, `dismissCallout`, `HintObservation`, `RanchObservation`. Split `cloud-error.ts` into `cloud-error-support.ts`, `cloud-error-api.ts`, `cloud-error-report.ts`, keeping the entry point and scenario wiring intact. |
| P2.T4 | Split `a11y-probe.ts` into `a11y-probe.ts` + `a11y-probe-helpers.ts` + `a11y-probe-styles.ts` (helpers installed into the page, then one DOM-snapshot evaluate expression) preserving `a11yProbePage` result shape and all violation rules; updated `a11y-probe.test.ts` to read all three probe sources. |

## Commands (run synchronously)

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Targeted unit | `bun test scripts/ui-regression apps/client/src/module-size.test.ts packages/sim/src/module-size.test.ts packages/voxel/src/module-size.test.ts` | 0 | 238 pass, 0 fail, 1953 expect() calls across 18 files (7.62s) |
| Unit (phase lane) | `bun run test:fast` | 0 | 5138 pass, 2 skip, 0 fail across 349 files (21.42s) |
| Static (types) | `bun run check` | 0 | No type errors in 1,947 files across 6 projects (2.52s) |
| Static (lint) | `bun run lint` | 0 | 27 pre-existing warnings, 0 errors (1221 files, 2s) |
| Build | `bun run build` | 0 | Client production build succeeded (480 modules, built in 908ms) |
| Visual (smoke matrix) | `bun run test:ui:smoke` | 0 | 3/3 pass: starter-ranch/desktop 28.1s, spar-arena/phone-portrait 54.9s, ranch-accordion/phone-portrait 121.4s; a11y 3 cells, 162 pairs |
| Verification suite | `bun run test:fast && bun run build && bun run test:ui:smoke` | 0 | Combined phase verification passed sequentially in PowerShell |
| Import/no-cycle sanity | `bun -e "await import('./scripts/ui-regression/cloud-error.ts')"`; dependency walk over 39 non-test harness modules | 0 | Both entry modules import; local dependency graph has 0 cycles |

## Split File Inventory (raw bytes, largest first per group)

All paths under `scripts/ui-regression/`.

### Runner split (from 63,950 B `run.ts`)

| File | Raw bytes |
| --- | ---: |
| `run-cell-drive.ts` | 12,167 |
| `run.ts` | 10,274 |
| `run-cell-mature.ts` | 7,521 |
| `run-selection.ts` | 7,431 |
| `run-violations.ts` | 5,444 |
| `run-cell-support.ts` | 5,469 |
| `run-cell-accordion.ts` | 4,917 |
| `run-cell-modal.ts` | 4,911 |
| `run-cell-a11y.ts` | 4,163 |
| `run-cell-spar.ts` | 3,186 |
| `run-matrix.ts` | 2,976 |

### Actions split (from 48,148 B `actions.ts`)

| File | Raw bytes |
| --- | ---: |
| `action-cup.ts` | 12,566 |
| `action-panels.ts` | 8,449 |
| `action-daily.ts` | 8,447 |
| `action-accordion.ts` | 7,752 |
| `actions.ts` | 5,808 |
| `action-misc.ts` | 4,231 |
| `callout.ts` | 1,718 |
| `action-outcome.ts` | 938 |

### Cloud-error split (from 19,871 B `cloud-error.ts`)

| File | Raw bytes |
| --- | ---: |
| `cloud-error.ts` | 13,619 |
| `cloud-error-support.ts` | 4,557 |
| `cloud-error-api.ts` | 2,134 |
| `cloud-error-report.ts` | 1,560 |

### Accessibility probe split (from 25,750 B `a11y-probe.ts`)

| File | Raw bytes |
| --- | ---: |
| `a11y-probe-helpers.ts` | 12,102 |
| `a11y-probe.ts` | 10,710 |
| `a11y-probe-styles.ts` | 7,445 |

### Guard and updated test files

| File | Raw bytes | Note |
| --- | ---: | --- |
| `module-size.test.ts` | 5,992 | New guard; exempt as `*.test.ts` |
| `a11y-probe.test.ts` | 1,452 | Reads all three probe sources |
| `ranch.test.ts` | 23,336 | Test (exempt); aggregates split action sources for preserved assertions |
| `spar.test.ts` | 11,417 | Test (exempt); reads `callout.ts` for `.hud-callout button` assertion |

## Acceptance Criteria Evidence

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-2 | Size guards enforce 16 KB for client TS, sim TS, harness non-test TS, and client CSS, with boundary/negative controls (16 KB passes, 16 KB + 1 B fails); voxel 24 KB and test exemptions are preserved. | Client and sim `CAP_BYTES = 16 * 1024` with existing exact-cap/pass, +1 B/fail, largest-first and temp-dir negative-control tests; client `vite-env.d.ts` + `*.test.*` exemptions kept, sim script cap/no-src-import rule kept. New harness guard `scripts/ui-regression/module-size.test.ts` walks recursively with raw `statSync(...).size`, has exact-cap/pass, +1 B/fail, largest-first, nested temp-dir negative control, oversized `*.test.ts` exemption, and self-exemption. Voxel guard unchanged at 24 KB and its test passed in the targeted run. (CSS scope is Phase 3.) | pass |
| AC-3 | No non-test offender over 16 KB remains in those scopes; the split file inventory is recorded in phase evidence. | Raw-byte scan: client max non-test 12,240 (`src/app/hud-screen.ts`), sim max non-test 12,261 (`battle/continuous/advance.ts`), harness max non-test 13,619 (`cloud-error.ts`), all ≤ 16,384; voxel max non-test 22,275 (`face.ts`) ≤ 24,576. All split files are in the inventory above; large test files stay exempt. | pass |

## Acceptance Criteria Mapping

- **FR-2:** client/sim 16 KB caps with boundary and negative controls, voxel 24 KB retained, test and `vite-env.d.ts` exemptions retained.
- **FR-4:** non-test `scripts/ui-regression` 16 KB guard added; `run.ts`, `actions.ts`, `a11y-probe.ts`, `cloud-error.ts` split under the cap with exported APIs, CLI entry, source assertions, and scenario wiring preserved.
- **NFR-2:** guard tests are deterministic, use temp dirs only for negative controls, and add no sleeps/timers/network or dependencies.
- **NFR-3:** `run.ts` re-exports all prior exports; `actions.ts` re-exports prior API; `a11yProbePage` result shape unchanged; `cloud-error.ts` direct entry preserved.
- **NFR-5:** raw `statSync`/`File.Length` byte counts used (Windows/CRLF-safe); test files exempt.

## Notes and Deviations

- `a11y-probe.ts` installs its self-contained base and style helpers into page globals before the single DOM-snapshot evaluate expression, then removes those globals inside the probe. This preserves the one-frame snapshot semantics and result shape while keeping each module under 16 KB.
- `a11y-probe.test.ts` now reads the three probe source files as one combined source; all original structural assertions remain.
- `ranch.test.ts` aggregates all split action modules when checking action source assertions; `spar.test.ts` reads `callout.ts` for `.hud-callout button`. Assertions are preserved, not weakened.
- `cloud-error.ts` was verified by typecheck, lint, build, import sanity, and graph inspection; it is not a smoke-tier scenario and has no dedicated unit test in the repo.
- `packages/voxel/src/module-size.test.ts` was left byte-for-byte unchanged because its comments already describe the 24 KB cap.
- Commit grouping note: `5dc798d4` contains both the P2.T1 guard updates and the P2.T3 action split (staged concurrently); the remaining splits landed in `3c220ba3`, `4cfdabf8`, and `0b193bf9`.
- No new dependencies or lockfile changes. No player-facing/runtime/gameplay/save/sim/voxel/server behavior changes.

## Evidence Paths

- `scripts/ui-regression/module-size.test.ts`
- `apps/client/src/module-size.test.ts`
- `packages/sim/src/module-size.test.ts`
- `packages/voxel/src/module-size.test.ts`
- `.conductor/evidence/20261130-responsive-ui-regression/report.json`
- `.conductor/evidence/20261130-responsive-ui-regression/a11y.json`

## Primary verification

- **Command:** `bun run test:fast && bun run build && bun run test:ui:smoke` (run sequentially in PowerShell)
- **Exit code:** 0
- **Result:** `test:fast` 5138 pass / 2 skip / 0 fail across 349 files; `build` succeeded (480 modules); `test:ui:smoke` 3/3 cells pass (starter-ranch/desktop 23.8s, spar-arena/phone-portrait 49.3s, ranch-accordion/phone-portrait 148.9s), 162 a11y pairs.
- **Additional checks:** targeted `bun test scripts/ui-regression apps/client/src/module-size.test.ts packages/sim/src/module-size.test.ts packages/voxel/src/module-size.test.ts` 238 pass / 0 fail; `bun run check` clean; `bun run lint` 0 errors (27 pre-existing warnings).
- **Guard:** `phase_guard.py --phase 2` reported `ok: true`, clean tree, no state/secret violations, no outside touches, `can_squash: true`.
- **Review:** Diff inspected — 16 KB raw-byte guards with boundary/negative controls in client/sim/harness, voxel unchanged at 24 KB, split modules all under cap, re-exports preserved in `run.ts`/`actions.ts`, callout logic moved intact to `callout.ts`, and source assertions in `a11y-probe.test.ts`/`ranch.test.ts`/`spar.test.ts` now aggregate split sources without weakening checks.
