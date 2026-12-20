# Phase 4 Verification — Docs Sync and Integrated Parity Verification

- **Track:** `20261221-ui-harness-structure`
- **Phase:** 4 — Docs Sync and Integrated Parity Verification
- **Date:** 2026-12-21
- **Branch:** `chore/20261221-ui-harness-structure`
- **Phase base:** `21b394fd` (docs commit `406e2555` on HEAD)
- **Base branch:** `main` @ `620d5f3fce0cc1dd8e9022850c1067a0b8d447d3`
- **Result:** failed (full UI matrix 10/15; source-side CSS cascade regression found)

## Tasks Completed

| Task | Result |
| --- | --- |
| P4.T1 (verification side) | Confirmed docs commit `406e2555` covers `conductor/workflow.md`, `conductor/tech-stack.md`, and `scripts/ui-regression/README.md` (16 KB client/sim/harness/CSS caps, 24 KB voxel, test + `vite-env.d.ts` exemptions, five guard paths, split layout + callout hardening). Docs left untouched. |
| P4.T2.1 | Ran `bun run verify` (exit 0), `bun run build` (exit 0), and full `bun run test:ui` (exit 1, 10/15 cells). Recorded full-suite and targeted guard/token/contrast results and raw-byte cap inventory below. |
| P4.T2.2 | Classified `git diff --name-only 620d5f3f...HEAD` (no gameplay/save/sim/voxel/server/dependency changes; only CSS/module-layout/harness/docs/tests), confirmed `ui/tokens.css` untouched, and captured screenshot/console/request/overflow/a11y parity data. The full matrix failed 5/15 cells; see failure analysis. |

## Commands (run synchronously)

| Layer | Command | Exit | Summary |
| --- | --- | ---: | --- |
| Verification suite | `bun run verify` | 0 | `check` clean (1,948 files / 6 projects); full test suite 5509 pass, 2 skip, 0 fail, 733,753 expect() calls across 499 files (127.33 s) including `kit-tokens.test.ts` and `contrast.test.ts`; `biome check` 0 errors / 25 warnings across 1240 files; `gate:determinism` OK (all 64 species triples + 5 props byte-identical). |
| Build | `bun run build` | 0 | Client production build succeeded (484 modules, built in 1.17 s; CSS bundle `dist/assets/index-BD8NJMof.css` 175.42 kB, JS `index-D6mKxjjL.js` 1,177.37 kB). |
| Visual (full matrix) | `bun run test:ui` | 1 | RESULT fail 10/15. Pass: `starter-ranch` desktop/phone-portrait/phone-landscape; `ranch-accordion` desktop/phone-landscape; `modal-focus` desktop/phone-landscape; `spar-arena` desktop/phone-portrait/phone-landscape. Fail: `mature-ranch` desktop/phone-portrait/phone-landscape; `ranch-accordion` phone-portrait; `modal-focus` phone-portrait. a11y 15 cells, 931 pairs. |
| Targeted guards/token/contrast | `bun test apps/client/src/ui/kit-tokens.test.ts scripts/ui-regression/contrast.test.ts apps/client/src/css-size.test.ts apps/client/src/module-size.test.ts packages/sim/src/module-size.test.ts packages/voxel/src/module-size.test.ts scripts/ui-regression/module-size.test.ts` | 0 | 59 pass, 0 fail, 1226 expect() calls across 7 files (359 ms). |
| Cap scan | Recursive raw `statSync` scan replicating each guard's file filter | 0 | 0 offenders over cap in all five guarded scopes (details below). |

### Full UI matrix cell lines (run 1)

```text
ui: starter-ranch/phone-portrait: pass 28.2s
ui: starter-ranch/desktop: pass 29.2s
ui: starter-ranch/phone-landscape: pass 25.0s
ui: mature-ranch/desktop: fail 79.3s
ui: mature-ranch/phone-portrait: fail 58.2s
ui: ranch-accordion/desktop: pass 51.4s
ui: mature-ranch/phone-landscape: fail 109.0s
ui: ranch-accordion/phone-portrait: fail 136.8s
ui: modal-focus/desktop: pass 151.7s
ui: ranch-accordion/phone-landscape: pass 271.0s
ui: modal-focus/phone-portrait: fail 87.7s
ui: modal-focus/phone-landscape: pass 98.9s
ui: spar-arena/desktop: pass 94.6s
ui: spar-arena/phone-portrait: pass 79.1s
ui: spar-arena/phone-landscape: pass 63.8s
ui: a11y 15 cells, 931 pairs
ui: RESULT fail 10/15
```

### Full UI matrix failures (run 1)

| Cell | Violation |
| --- | --- |
| `mature-ranch/desktop` | scenario blocker: enter cup control never settled; `.cup-button` resolved with `inert="" aria-hidden="true"`, `<button class="cup-close kit-line">` inside `.cup-overlay` intercepts pointer events (screenshot shows Silver Cup bracket open). |
| `mature-ranch/phone-portrait` | `click: Timeout 30000ms exceeded` on `.train-entry[data-program="ring"]:not([disabled])`; `<div role="status" aria-live="polite" aria-atomic="true" class="hud-whisper whisper"></div>` intercepts pointer events. |
| `mature-ranch/phone-landscape` | scenario blocker: "Back to the ranch" control never became visible (`207x38 "Step into the arena" \| 0x0 "Step into the arena" \| 0x0 "Back to the ranch" \| 0x0 "Give up"`). |
| `ranch-accordion/phone-portrait` | `waitForFunction: Timeout 3000ms exceeded.` |
| `modal-focus/phone-portrait` | `waitForFunction: Timeout 3000ms exceeded.` |

All 15 cells reported 0 console errors, 0 failed requests, 0 aborted requests, and `overflow: false`. Console warnings were only noise warnings on `starter-ranch` desktop/phone-portrait (2 warnings, 0 app warnings) and zero elsewhere.

## Confirmed failure root cause (source-side, outside Phase 4 allowed paths)

- The Phase 3 ranch split changed CSS cascade order:
  - Original `620d5f3f:apps/client/src/ranch.css` order: top bar → Compass Ribbon → Partner folio → Training picker → Whisper/callout → launchers → media.
  - Current `apps/client/src/main.ts` order: `ranch-topbar.css` → `ranch-overlays.css` (folio remainder, picker, whisper/callout) → `ranch.css` (Compass Ribbon, folio base, launchers, partial phone media) → `ranch-responsive.css`.
- `.hud-whisper { pointer-events: none; }` (in `ranch-overlays.css`, line 489) is now emitted **before** `.compass-wrap > * { pointer-events: auto; }` (in `ranch.css`, line 36). Both have specificity `(0,1,0)`, so the later `.compass-wrap > *` wins.
- `hud/shell.ts:177` appends `whisper.root` as a direct child of `.compass-wrap`, so the whisper (even when transparent) now intercepts pointer events. Built CSS confirms reversed order: `.hud-whisper{z-index:20...}` at offset 51,818 vs `.compass-wrap>*{pointer-events:auto}` at offset 53,440. In the original single `ranch.css`, `.compass-wrap > *` was at line 484 and `.hud-whisper` at line 1432, so `pointer-events: none` won.
- This directly explains `mature-ranch/phone-portrait` (whisper intercepts `.train-entry`), and is the likely cause of the two other phone-portrait `waitForFunction` timeouts (clicks on compass/ribbon controls intercepted by the invisible whisper). The `mature-ranch` desktop/landscape cup/bracket failures also need re-checking after the cascade order is restored; the desktop failure shows a cup overlay covering the inert ranch cup chip.

Phase 4 did not modify source per the brief. Recommended follow-up in Phase 3 scope: restore original cascade order for the ranch split (e.g., ensure `.hud-whisper`'s `pointer-events: none` wins over `.compass-wrap > *`, by loading the Compass Ribbon rules before `ranch-overlays.css` or otherwise preserving original order), then rerun `bun run verify && bun run build && bun run test:ui`.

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
- Client CSS: `base.css` 14,188; `battle-hud.css` 13,516; `ranch.css` 12,368; `mock.css` 11,343; `ranch-overlays.css` 11,133.
- Voxel TS: `face.ts` 22,275; `axolotl.ts` 20,598; `drake.ts` 16,310; `storm_hound.ts` 16,101; `fox.ts` 16,072.

Split file inventory from prior phases remains current (raw sizes above match): see Phase 2 verification for the `run.ts`/`actions.ts`/`cloud-error.ts`/`a11y-probe.ts` split tables and Phase 3 verification for the `ranch`/`graduation`/`cup`/`ui/kit`/`spar` CSS split tables. New guard/test files: `apps/client/src/css-size.test.ts` (6,574 B), `apps/client/src/ui/kit-tokens.test.ts` (13,206 B), `scripts/ui-regression/module-size.test.ts` (5,992 B), `scripts/ui-regression/callout.test.ts` (new), and updated `a11y-probe.test.ts` (1,452 B), `ranch.test.ts` (23,336 B), `spar.test.ts` (11,417 B).

`apps/client/src/ui/tokens.css` (4,175 B) is byte-identical to `620d5f3f` (`git diff 620d5f3f -- apps/client/src/ui/tokens.css` empty) and remains the single token source.

## Behavior-Parity Diff Classification

`git diff --name-only 620d5f3f...HEAD` (excluding conductor state/docs/evidence):

| Group | Paths | Classification |
| --- | --- | --- |
| Client CSS layout | `apps/client/src/{ranch*,graduation*,cup*,spar*,mock}.css`, `apps/client/src/ui/{kit*,tokens}.css` (tokens unchanged) | Stylesheet split only; `main.ts`/`mock.css` diffs are CSS `@import` order only. Contains the cascade-order regression above. |
| Client module layout | `apps/client/src/main.ts` | Only added/ordered CSS imports (`ranch-topbar.css`, `ranch-overlays.css`, `ranch-responsive.css`, `spar-setup.css`); no gameplay/runtime logic changed. |
| Client tests | `apps/client/src/css-size.test.ts` (new), `apps/client/src/module-size.test.ts`, `apps/client/src/ui/kit-tokens.test.ts` | Test/guard changes only. |
| Sim | `packages/sim/src/module-size.test.ts` | Test/guard only; no sim runtime modules changed. |
| Harness | `scripts/ui-regression/*.ts` | Callout hardening + module splits/guards/tests/README only; exported APIs, CLI entry, scenario wiring covered by unit tests. |
| Docs/evidence | `conductor/workflow.md`, `conductor/tech-stack.md`, `scripts/ui-regression/README.md`, `conductor/tracks/**`, `conductor/tracks.md` | Already-updated docs and phase evidence. |

Explicitly unchanged vs `620d5f3f`: `bun.lock`, `package.json`, `apps/server/**`, `packages/voxel/**`, all `packages/sim/**` except `packages/sim/src/module-size.test.ts`, and runtime gameplay/save modules. No dependencies added.

## Acceptance Criteria Evidence

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-5 | Docs updated and `verify && build && test:ui` exits 0. | Docs present in `406e2555`; `verify` exit 0, `build` exit 0, `test:ui` exit 1 (10/15). | fail (matrix) |
| AC-4 | Splits behavior-identical: 15/15 UI, tokens/contrast green, clean console/overflow, desktop/phone visual evidence. | `kit-tokens.test.ts` + `contrast.test.ts` and guards pass (59/59 targeted); `verify` 5509 pass / 0 fail; console/overflow/requests clean; BUT full matrix is 10/15 with a confirmed CSS cascade regression (`.hud-whisper` pointer-events) and 5 failed cells. Visual evidence regenerated under `.conductor/evidence/20261130-responsive-ui-regression/` reflects the failing run. | fail |
| AC-5 | Docs updated in `workflow.md`, `tech-stack.md`, `scripts/ui-regression/README.md`; `verify && build && test:ui` exits 0. | Docs updated (not edited here); verification chain fails only at `test:ui` (exit 1). | fail |

## Deviations

- Full `bun run test:ui` was not retried: 5 of 15 cells failed (not a single transient cell timeout), and a deterministic CSS cascade regression was identified in built output. Per brief, stopped without editing source.
- Docs were not modified. Minor wording observation only (not edited): `scripts/ui-regression/README.md` says the harness cap exempts "tests and `vite-env.d.ts`"; the harness tree has no `vite-env.d.ts`, while the exemption is accurate for the client guard. Docs commit otherwise matches current guard paths and caps.

## Evidence Paths

- `.conductor/evidence/20261130-responsive-ui-regression/report.json`
- `.conductor/evidence/20261130-responsive-ui-regression/a11y.json`
- `.conductor/evidence/20261130-responsive-ui-regression/starter-ranch__desktop.png` (+ phone portrait/landscape)
- `.conductor/evidence/20261130-responsive-ui-regression/mature-ranch__desktop.png` (failing, cup bracket open)
- `.conductor/evidence/20261130-responsive-ui-regression/mature-ranch__phone-portrait.png` (failing, training sheet + whisper)
- `.conductor/evidence/20261130-responsive-ui-regression/mature-ranch__phone-landscape.png` (failing, cup bracket)
- `.conductor/evidence/20261130-responsive-ui-regression/ranch-accordion__phone-portrait.png` (failing cell screenshot)
- `.conductor/evidence/20261130-responsive-ui-regression/modal-focus__phone-portrait.png` (failing cell screenshot)
- `apps/client/src/ranch-overlays.css` (`.hud-whisper` at line 471, `pointer-events: none` at 489)
- `apps/client/src/ranch.css` (`.compass-wrap > *` at line 36)
- `apps/client/src/main.ts` (stylesheet import order)
- `apps/client/src/hud/shell.ts` (whisper appended to `.compass-wrap` at line 177)
- `conductor/tracks/20261221-ui-harness-structure/verification/phase-2.md` (harness split inventory)
- `conductor/tracks/20261221-ui-harness-structure/verification/phase-3.md` (CSS split inventory)

## Notes

- Full verification numbers: `verify` exit 0 (5509 pass / 2 skip / 0 fail, 499 files, 127.33 s; biome 25 warnings; determinism gate OK); `build` exit 0 (484 modules, 1.17 s); `test:ui` exit 1 (10/15, a11y 931 pairs).
- All five guarded scopes currently have 0 offenders over cap, so AC-2/AC-3 guard results remain green; the blocker is behavior parity (AC-4/NFR-1).

## Primary verification

- **Command:** `bun run verify` (run synchronously in foreground)
- **Exit code:** 0
- **Result:** typecheck clean (1,948 files / 6 projects); full test suite 5509 pass / 2 skip / 0 fail across 499 files (733,753 expect() calls, 127.33 s); `biome check` 0 errors / 25 warnings; determinism gate OK.
- **Command:** `bun run build`
- **Exit code:** 0
- **Result:** client production build succeeded (484 modules, 1.17 s, `index-BD8NJMof.css` 175.42 kB).
- **Command:** `bun run test:ui` (full 15-cell matrix, foreground; exceeded 10 min tool limit and moved to background, waited for completion notification before continuing)
- **Exit code:** 1
- **Result:** RESULT fail 10/15; failed cells: `mature-ranch/desktop`, `mature-ranch/phone-portrait`, `mature-ranch/phone-landscape`, `ranch-accordion/phone-portrait`, `modal-focus/phone-portrait`; a11y 15 cells / 931 pairs; 0 console errors, 0 failed requests, no overflow in all cells. No retry performed.
- **Targeted checks:** `bun test` over 7 guard/token/contrast files: 59 pass / 0 fail.
- **Blocker:** source-side CSS cascade regression introduced by Phase 3 ranch split ordering (`.hud-whisper` `pointer-events: none` emitted before `.compass-wrap > *` `pointer-events: auto`); Phase 4 stopped without editing source per brief.
