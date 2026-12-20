# Phase 4 Verification — Docs Sync and Integrated Parity Verification

- **Track:** `20261221-ui-harness-structure`
- **Phase:** 4 — Docs Sync and Integrated Parity Verification
- **Date:** 2026-12-21
- **Branch:** `chore/20261221-ui-harness-structure`
- **Phase base:** `21b394fd` (which includes Phase 3 checkpoint `d3f6979e`; Phase 4 docs commit `406e2555` and cascade correction `2d8348fd` sit on top)
- **Base branch:** `main` @ `620d5f3fce0cc1dd8e9022850c1067a0b8d447d3`
- **Result:** verified (all required layers pass)

## Tasks Completed

| Task | Result |
| --- | --- |
| P4.T1 | Docs updated in `conductor/workflow.md`, `conductor/tech-stack.md`, and `scripts/ui-regression/README.md` (16 KB client/sim/harness/CSS caps, 24 KB voxel, test + `vite-env.d.ts` exemptions, five guard paths, split layout + callout hardening) in `406e2555`. |
| P4.T2.1 | Ran `bun run verify` (exit 0), `bun run build` (exit 0), and the full 15-cell `bun run test:ui` matrix (exit 0, 15/15). Recorded full-suite and targeted guard/token/contrast results and raw-byte cap inventory below. |
| P4.T2.2 | Classified `git diff --name-only 620d5f3f...HEAD` (no gameplay/save/sim/voxel/server/dependency changes; only CSS/module-layout/harness/docs/tests), confirmed `ui/tokens.css` untouched, and captured screenshot/console/request/overflow/a11y parity data. |

## Correction During Phase 4 Verification

The first full-matrix run during Phase 4 failed 10/15 and exposed a deterministic cascade regression from the Phase 3 ranch stylesheet split:

- Original `ranch.css` order placed `.compass-wrap > * { pointer-events: auto; }` before `.hud-whisper { pointer-events: none; }`.
- The split initially loaded `ranch-overlays.css` (`.hud-whisper`) before `ranch.css` (`.compass-wrap > *`), so the invisible whisper node intercepted pointer events and caused the `mature-ranch` and phone-portrait cell failures.
- Fixed in `2d8348fd`: `main.ts` now loads `ranch-topbar.css` → `ranch.css` → `ranch-overlays.css` → `ranch-responsive.css`, and the base `.picker,.train-picker` rule moved from `ranch-overlays.css` to `ranch.css` before the phone `@media` overrides. Raw-source assertions in `hud/shell.test.ts`, `gift.test.ts`, `spar/panel.test.ts`, and `ui/kit-tokens.test.ts` remain intact (89 tests pass).
- Isolated re-checks after the fix: `mature-ranch/desktop` 1/1 pass, `mature-ranch/phone-portrait` 1/1 pass.
- The final full matrix then passed 15/15 with zero failures.

Failure detail retained for provenance:

| First-run failed cell | Violation |
| --- | --- |
| `mature-ranch/desktop` | enter cup control never settled; `.cup-button` inert/aria-hidden with `.cup-close` inside `.cup-overlay` intercepting pointer events (bracket open). |
| `mature-ranch/phone-portrait` | `.train-entry[data-program="ring"]` click timeout; `.hud-whisper` intercepted pointer events. |
| `mature-ranch/phone-landscape` | "Back to the ranch" control never visible; cup/bracket overlay state. |
| `ranch-accordion/phone-portrait` | `waitForFunction: Timeout 3000ms exceeded.` |
| `modal-focus/phone-portrait` | `waitForFunction: Timeout 3000ms exceeded.` |

## Commands (final run, synchronous)

| Layer | Command | Exit | Summary |
| --- | --- | ---: | --- |
| Verification suite | `bun run verify` | 0 | `check` clean (1,948 files / 6 projects); full test suite 5509 pass, 2 skip, 0 fail, 733,753 expect() calls across 499 files (80.01 s) including `kit-tokens.test.ts` and `contrast.test.ts`; `biome check` 0 errors / 25 warnings across 1240 files; `gate:determinism` OK (all 64 species triples + 5 props byte-identical). |
| Build | `bun run build` | 0 | Client production build succeeded (484 modules, built in 461 ms; CSS bundle `dist/assets/index-BmJaL5m2.css` 175.42 kB, JS `index-0mcRKvKI.js` 1,177.37 kB). |
| Visual (full matrix) | `bun run test:ui` | 0 | RESULT pass 15/15; a11y 15 cells, 1206 pairs; 0 console errors, 0 failed requests, no overflow in every cell. |
| Targeted guards/token/contrast | `bun test apps/client/src/ui/kit-tokens.test.ts scripts/ui-regression/contrast.test.ts apps/client/src/css-size.test.ts apps/client/src/module-size.test.ts packages/sim/src/module-size.test.ts packages/voxel/src/module-size.test.ts scripts/ui-regression/module-size.test.ts` | 0 | 59 pass, 0 fail, 1226 expect() calls across 7 files (359 ms). |
| Targeted raw-source suites | `bun test apps/client/src/hud/shell.test.ts apps/client/src/gift.test.ts apps/client/src/spar/panel.test.ts apps/client/src/ui/kit-tokens.test.ts apps/client/src/css-size.test.ts` | 0 | 89 pass, 0 fail, 1387 expect() calls across 5 files. |
| Cap scan | Recursive raw `statSync` scan replicating each guard's file filter | 0 | 0 offenders over cap in all five guarded scopes (details below). |

### Full UI matrix cell lines (final run)

```text
ui: starter-ranch/desktop: pass 14.9s
ui: starter-ranch/phone-portrait: pass 14.9s
ui: starter-ranch/phone-landscape: pass 12.5s
ui: mature-ranch/phone-portrait: pass 93.8s
ui: mature-ranch/desktop: pass 119.7s
ui: ranch-accordion/desktop: pass 29.4s
ui: ranch-accordion/phone-portrait: pass 64.9s
ui: mature-ranch/phone-landscape: pass 112.5s
ui: modal-focus/desktop: pass 42.6s
ui: ranch-accordion/phone-landscape: pass 66.4s
ui: modal-focus/phone-portrait: pass 28.6s
ui: modal-focus/phone-landscape: pass 25.0s
ui: spar-arena/desktop: pass 34.2s
ui: spar-arena/phone-portrait: pass 33.8s
ui: spar-arena/phone-landscape: pass 24.8s
ui: a11y 15 cells, 1206 pairs
ui: target http://127.0.0.1:59377
ui: RESULT pass 15/15
```

Console/request detail: 0 console errors and 0 failed requests in all 15 cells; 4 noise warnings (2 each on `starter-ranch` desktop and phone-portrait, 0 app warnings); 1 aborted request in `mature-ranch/phone-portrait` (cell still passed, no failed requests); `overflow: false` in all cells.

## Cap Inventory (raw bytes, current HEAD)

| Scope | Files | Cap (B) | Largest file | Max (B) | Offenders > cap |
| --- | ---: | ---: | --- | ---: | ---: |
| Client non-test TS (`apps/client/src`, excl. `*.test.*`, `vite-env.d.ts`) | 294 | 16,384 | `app/hud-screen.ts` | 12,240 | 0 |
| Sim non-test TS (`packages/sim/src`, excl. `*.test.*`) | 135 | 16,384 | `battle/continuous/advance.ts` | 12,261 | 0 |
| Harness non-test TS (`scripts/ui-regression`, excl. `*.test.*`) | 39 | 16,384 | `cloud-error.ts` | 13,619 | 0 |
| Client non-test CSS (`apps/client/src`, excl. `*.test.css`) | 34 | 16,384 | `base.css` | 14,188 | 0 |
| Voxel non-test TS (`packages/voxel/src`, excl. `*.test.*`) | 42 | 24,576 | `face.ts` | 22,275 | 0 |

Top-5 raw byte counts per scope:

- Client TS: `app/hud-screen.ts` 12,240; `hud/copy-care.ts` 12,216; `spar.ts` 12,214; `cup.ts` 12,205; `main.ts` 12,129.
- Sim TS: `battle/continuous/advance.ts` 12,261; `battle/continuous/controller-profile.ts` 12,260; `battle/continuous/contact.ts` 12,234; `battle/moves.ts` 11,974; `battle/continuous/controller-moves.ts` 11,928.
- Harness TS: `cloud-error.ts` 13,619; `action-cup.ts` 12,566; `ranch.ts` 12,230; `run-cell-drive.ts` 12,167; `a11y-probe-helpers.ts` 12,102.
- Client CSS: `base.css` 14,188; `battle-hud.css` 13,516; `ranch.css` 13,452; `mock.css` 11,343; `graduation-details.css` 11,064.
- Voxel TS: `face.ts` 22,275; `axolotl.ts` 20,598; `drake.ts` 16,310; `storm_hound.ts` 16,101; `fox.ts` 16,072.

Split file inventory from prior phases remains current (raw sizes above match): see Phase 2 verification for the `run.ts`/`actions.ts`/`cloud-error.ts`/`a11y-probe.ts` split tables and Phase 3 verification for the `ranch`/`graduation`/`cup`/`ui/kit`/`spar` CSS split tables. New guard/test files: `apps/client/src/css-size.test.ts` (6,574 B), `apps/client/src/ui/kit-tokens.test.ts` (13,206 B), `scripts/ui-regression/module-size.test.ts` (5,992 B), `scripts/ui-regression/callout.test.ts` (new), and updated `a11y-probe.test.ts`, `ranch.test.ts`, `spar.test.ts`.

`apps/client/src/ui/tokens.css` (4,175 B) is byte-identical to `620d5f3f` (`git diff 620d5f3f -- apps/client/src/ui/tokens.css` empty) and remains the single token source.

## Behavior-Parity Diff Classification

`git diff --name-only 620d5f3f...HEAD` (excluding conductor state/docs/evidence):

| Group | Paths | Classification |
| --- | --- | --- |
| Client CSS layout | `apps/client/src/{ranch*,graduation*,cup*,spar*,mock}.css`, `apps/client/src/ui/{kit*,tokens}.css` (tokens unchanged) | Stylesheet split plus ranch cascade-order correction in `2d8348fd`; no selector/declaration loss. |
| Client module layout | `apps/client/src/main.ts` | Only added/ordered CSS imports (`ranch-topbar.css`, `ranch.css`, `ranch-overlays.css`, `ranch-responsive.css`, `spar-setup.css`); no gameplay/runtime logic changed. |
| Client tests | `apps/client/src/css-size.test.ts` (new), `apps/client/src/module-size.test.ts`, `apps/client/src/ui/kit-tokens.test.ts` | Test/guard changes only. |
| Sim | `packages/sim/src/module-size.test.ts` | Test/guard only; no sim runtime modules changed. |
| Harness | `scripts/ui-regression/*.ts` | Callout hardening + module splits/guards/tests/README only; exported APIs, CLI entry, scenario wiring covered by unit tests. |
| Docs/evidence | `conductor/workflow.md`, `conductor/tech-stack.md`, `scripts/ui-regression/README.md`, `conductor/tracks/**`, `conductor/tracks.md` | Docs and phase evidence. |

Explicitly unchanged vs `620d5f3f`: `bun.lock`, `package.json`, `apps/server/**`, `packages/voxel/**`, all `packages/sim/**` except `packages/sim/src/module-size.test.ts`, and runtime gameplay/save modules. No dependencies added.

## Acceptance Criteria Evidence

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-5 | Docs updated and `verify && build && test:ui` exits 0. | Docs in `406e2555`; `verify` exit 0 (5509 pass / 0 fail), `build` exit 0, final `test:ui` exit 0 (15/15). | pass |
| AC-4 | Splits behavior-identical: 15/15 UI, tokens/contrast green, clean console/overflow, desktop/phone visual evidence. | `kit-tokens.test.ts` + `contrast.test.ts` and guards pass; final matrix 15/15, a11y 1206 pairs, 0 console errors, 0 failed requests, overflow false, screenshots regenerated under `.conductor/evidence/20261130-responsive-ui-regression/`; cascade order restored and verified. | pass |
| AC-5 | Docs updated in `workflow.md`, `tech-stack.md`, `scripts/ui-regression/README.md`; `verify && build && test:ui` exits 0. | Docs commit `406e2555`; final `verify`, `build`, and `test:ui` all exit 0. | pass |

## Deviations

- Phase 4 initially stopped on the source-side CSS cascade regression exposed by the full matrix. The correction landed in `2d8348fd` on the same branch with raw-source and targeted test re-verification before the full matrix re-run; Phase 4 then passed.
- Minor wording observation only (left for pre-review doc sync): `scripts/ui-regression/README.md` says the harness cap exempts "tests and `vite-env.d.ts`"; the harness tree has no `vite-env.d.ts`, while the exemption is accurate for the client guard.

## Evidence Paths

- `.conductor/evidence/20261130-responsive-ui-regression/report.json` (status pass, 15/15)
- `.conductor/evidence/20261130-responsive-ui-regression/a11y.json` (15 cells, 1206 pairs)
- `.conductor/evidence/20261130-responsive-ui-regression/*__*.png` (all 15 cell screenshots from final run)
- `apps/client/src/main.ts`, `apps/client/src/ranch.css`, `apps/client/src/ranch-overlays.css` (cascade correction)
- `conductor/tracks/20261221-ui-harness-structure/verification/phase-2.md` (harness split inventory)
- `conductor/tracks/20261221-ui-harness-structure/verification/phase-3.md` (CSS split inventory)

## Primary verification

- **Command:** `bun run verify`
- **Exit code:** 0
- **Result:** typecheck clean (1,948 files / 6 projects); full test suite 5509 pass / 2 skip / 0 fail across 499 files (733,753 expect() calls, 80.01 s); `biome check` 0 errors / 25 warnings; determinism gate OK.
- **Command:** `bun run build`
- **Exit code:** 0
- **Result:** client production build succeeded (484 modules, 461 ms, `index-BmJaL5m2.css` 175.42 kB).
- **Command:** `bun run test:ui` (full 15-cell matrix, foreground; completed in background)
- **Exit code:** 0
- **Result:** RESULT pass 15/15; a11y 15 cells / 1206 pairs; 0 console errors, 0 failed requests, no overflow. Earlier failing run (10/15) was traced to ranch cascade ordering and fixed in `2d8348fd`; isolated `mature-ranch/desktop` and `mature-ranch/phone-portrait` re-checks passed before the final full run.
- **Targeted checks:** 7 guard/token/contrast files 59 pass / 0 fail; 5 raw-source suites 89 pass / 0 fail.
- **Status:** verified; no blockers.
